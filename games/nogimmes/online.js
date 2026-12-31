'use strict';
/* ============ No Gimmes ↔ Hearthside bridge ============
   Cloud saves, leaderboards, activity feed and "online now" status.
   When the game runs on its own (no hub files), window.Hub is missing, this file does nothing,
   and the game saves to localStorage only. The game only calls window.ONLINE if it exists. */
(function(){
  if (typeof window.Hub === 'undefined') return;           // standalone: no hub
  const GAME = 'nogimmes', NAME = 'No Gimmes', HUB_URL = '../../index.html';
  const uid = localStorage.getItem('hub-uid');
  /* followed an invite link while signed out: remember it, so the game can open that match after signing in */
  const keepLink = () => { try { if (/[?&](m|join)=/.test(location.search)) sessionStorage.setItem('ng-link', location.search); } catch (e) {} };
  if (!uid && Hub.mode !== 'down') { keepLink(); location.replace(HUB_URL); return; }
  const KEY = GAME + '-save-' + (uid || 'offline');
  let ready = false, timer = null, pending = null, status = 'Playing ' + NAME;
  document.addEventListener('DOMContentLoaded', () => document.body.classList.add('online'));

  /* ---- game-specific: how two copies of a save combine (this device vs. the cloud) ----
     Keep whichever has more progress, per field. Never just take the newest blob. */
  function merge(a, b) {
    a = a || {}; b = b || {};
    const r = (b.runAt || 0) > (a.runAt || 0) ? b : a, low = k => { const o = {}; for (const s of [a[k], b[k]]) if (s && typeof s === 'object') for (const i in s) if (typeof s[i] === 'number' && !(o[i] <= s[i])) o[i] = s[i]; return o; };
    /* my side of each match: whichever copy has played more holes. The ledger of settled matches: every entry from both. */
    const mm = {}, led = Object.assign({}, b.led, a.led);
    for (const s of [a.mm, b.mm]) if (s && typeof s === 'object') for (const i in s) { const x = mm[i], y = s[i]; if (!y || !Array.isArray(y.sc)) continue; if (!x || y.sc.length > x.sc.length || y.sc.length === x.sc.length && (y.ts || 0) > (x.ts || 0)) mm[i] = y; }
    /* fewest strokes per hole and per course from either copy; the hole in progress and settings from whichever device played last */
    return { v: 2, run: r.run || null, runAt: r.runAt || 0, best: low('best'), cb: low('cb'), plays: Math.max(a.plays || 0, b.plays || 0), mute: !!r.mute, mm, led,
      loans: Math.max(a.loans || 0, b.loans || 0), earned: Math.max(a.earned || 0, b.earned || 0), chipsHi: Math.max(a.chipsHi || 500, b.chipsHi || 500), turns: r.turns || 0,
      look: r.look || a.look || b.look || null, music: r.music !== false, own: Object.assign({}, b.own, a.own), rv: Object.assign({}, b.rv, a.rv), tr: low('tr'),
      cups: [].concat(a.cups || [], b.cups || []).filter((c, i, A) => c && A.findIndex(x => x.id === c.id) === i).sort((x, y) => y.ts - x.ts).slice(0, 60),
      cbs: (() => { const o = {}; for (const s of [a.cbs, b.cbs]) if (s && typeof s === 'object') for (const i in s) if (s[i] && typeof s[i].t === 'number' && Array.isArray(s[i].sc) && !(o[i] && o[i].t <= s[i].t)) o[i] = s[i]; return o; })(), keep: [].concat(a.keep || [], b.keep || []).filter((c, i, A) => c && typeof c.id === 'string' && A.findIndex(x => x && x.id === c.id) === i).sort((x, y) => (y.ts || 0) - (x.ts || 0)).slice(0, 24), tro: [].concat(a.tro || [], b.tro || []).filter((c, i, A) => c && typeof c.id === 'string' && A.findIndex(x => x && x.id === c.id) === i).sort((x, y) => (y.ts || 0) - (x.ts || 0)).slice(0, 60),
      card: r.card || null, st: r.st || a.st || b.st || null, fav: [].concat(a.fav || [], b.fav || []).filter((f, i, A) => f && A.findIndex(x => x.ts === f.ts) === i).sort((x, y) => y.ts - x.ts).slice(0, 12) };   // things bought, rivals beaten: from both · fewest tries per trick
  }

  async function push() {
    clearTimeout(timer); timer = null; if (!pending) return; const d = pending; pending = null;
    try { await Hub.putSave(GAME, d); } catch (e) { pending = pending || d; timer = setTimeout(push, 20000); }
  }
  const beat = () => Hub.heartbeat(status).catch(() => {});

  window.ONLINE = {
    /* Returns the save the game should start from. */
    async boot() {
      try { await Hub.init(); } catch (e) {}
      const me = Hub.me();
      if (!me) { if (Hub.mode === 'down') return readLocal(); keepLink(); location.replace(HUB_URL); return new Promise(() => {}); }
      if (me.id !== uid) { localStorage.setItem('hub-uid', me.id); location.reload(); return new Promise(() => {}); }
      let cloud = null; try { cloud = await Hub.loadSave(GAME); } catch (e) { /* offline: play from the local copy */ }
      ready = true; beat(); setInterval(beat, 45000);
      return merge(readLocal(), cloud);
    },
    /* Call whenever the game saves. Writes locally now and to the cloud a few seconds later. */
    save(data) {
      try { localStorage.setItem(KEY, JSON.stringify(data)); this.localFailed = false; } catch (e) { this.localFailed = true; }   // storage full or blocked: carry on, the cloud copy below still saves
      if (!ready) return; pending = data; if (!timer) timer = setTimeout(push, 3000);
    },
    /* Call on notable moments. Game-specific: decide what goes on boards and in the feed. */
    event(kind, d) {
      if (!ready) return; const me = Hub.me();
      const score = (board, total) => Hub.postScore({ game: GAME, board, heroId: me.id, hero: me.display, value: total, lowerBetter: true });
      if (kind === 'round') (async () => {                    // a finished 9-hole round: course board, and a feed post if it beats everyone
        let top; try { top = (await Hub.board(GAME, d.board, true, 1))[0] || null; } catch (e) {}
        try { await score(d.board, d.total); } catch (e) { return; }
        if (top !== undefined && (!top || d.total < top.value)) Hub.postActivity({ game: GAME, kind: 'level', text: `set the family record at ${d.name}: ${d.total} strokes.` }).catch(() => {});
      })();
      if (kind === 'chips') { Hub.postScore({ game: GAME, board: 'bankroll', heroId: me.id, hero: me.display, value: d.hi }).catch(() => {}); if (d.losses) Hub.postScore({ game: GAME, board: 'losses', heroId: me.id, hero: me.display, value: d.losses }).catch(() => {}); if (d.wins) Hub.postScore({ game: GAME, board: 'wins', heroId: me.id, hero: me.display, value: d.wins }).catch(() => {}); }
      if (kind === 'cup') { if (d.human) Hub.postScore({ game: GAME, board: 'cups', heroId: me.id, hero: me.display, value: d.n }).catch(() => {}); Hub.postActivity({ game: GAME, kind: 'boss', text: String(d.text).slice(0, 200) }).catch(() => {}); }
      if (kind === 'trophy') { if (/^tz-[a-z]+$/.test(d.board)) Hub.postScore({ game: GAME, board: d.board, heroId: me.id, hero: me.display, value: Math.floor(Date.now() / 1000) }).catch(() => {}); Hub.postActivity({ game: GAME, kind: 'boss', text: String(d.text).slice(0, 200) }).catch(() => {}); }
      if (kind === 'matchwon') Hub.postActivity({ game: GAME, kind: 'boss', text: String(d.text).slice(0, 200) }).catch(() => {});
      if (kind === 'broke') Hub.postActivity({ game: GAME, kind: 'death', text: 'lost it all and needed a clubhouse loan.' }).catch(() => {});
      if (kind === 'sync') for (const r of d.rounds) score(r.board, r.total).catch(() => {});   // rounds finished while offline
    },
    /* ---- head to head (match.js explains the storage) ---- */
    me() { const m = ready && Hub.me(); return m ? { id: m.id, name: m.display } : null; },
    async members() { return (await Hub.members()).map(p => ({ id: p.id, name: p.display })); },
    async matchRows() { const id = Hub.me().id; return (await Hub.board(GAME, 'm', false, 400)).filter(r => r.user_id !== id && r.meta).map(r => ({ uid: r.user_id, meta: r.meta })); },
    postMatch(m) { const me = Hub.me(); return Hub.postScore({ game: GAME, board: 'm', heroId: 's' + m.slot, hero: me.display, value: Math.floor(Date.now() / 1000), meta: Object.assign({ force: true }, m) }); },
    /* the Champion's Cardigan: whoever posted to the 'cardigan' board most recently is wearing it */
    async cardigan() { const r = (await Hub.board(GAME, 'cardigan', false, 1))[0]; return r ? { id: r.user_id, name: String(r.profiles && r.profiles.display || r.hero || '?').slice(0, 16), ts: +r.value || 0, d: r.meta && Number.isInteger(r.meta.d) && r.meta.d > 0 ? Math.min(r.meta.d, 999) : 0 } : null; },
    /* the wearer won again: same row and time, with the count of defenses in its notes */
    async defendCardigan(ts, n, names) { const me = Hub.me(); await Hub.postScore({ game: GAME, board: 'cardigan', heroId: me.id, hero: me.display, value: ts, meta: { force: true, d: n } }); Hub.postActivity({ game: GAME, kind: 'loot', text: `defended the Champion's Cardigan against ${String(names).slice(0, 60)}. That is ${n} in a row.` }).catch(() => {}); },
    /* several boards at once, for the clubhouse board: [[boardId, lowerIsBetter], ...] */
    async boards(list) { const out = {}; await Promise.all(list.map(async b => { try { out[b[0]] = (await Hub.board(GAME, b[0], !!b[1], 50)).map(r => ({ uid: r.user_id, name: String(r.profiles && r.profiles.display || r.hero || '?').slice(0, 16), v: +r.value || 0 })); } catch (e) { out[b[0]] = null; } })); return out; },
    async claimCardigan(from) { const me = Hub.me(); await Hub.postScore({ game: GAME, board: 'cardigan', heroId: me.id, hero: me.display, value: Math.floor(Date.now() / 1000) }); Hub.postActivity({ game: GAME, kind: 'loot', text: `took the Champion's Cardigan${from ? ' off ' + String(from).slice(0, 16) : ''}. It is hideous. It is theirs now.` }).catch(() => {}); },
    /* "your turn" notices: handed to the hub if it can deliver them (see the game's CLAUDE.md for what we ask of it) */
    nudge(ids, text, mid) { try { if (ready && Hub.notify) { const p = Hub.notify({ game: GAME, to: ids, title: NAME, body: String(text).slice(0, 140), url: 'games/' + GAME + '/index.html?m=' + mid }); if (p && p.catch) p.catch(() => {}); } } catch (e) {} },
    setStatus(s) { status = s; if (ready) beat(); },
    /* Called by the hub's "Update available → Refresh" button: save now, then wait for the cloud write.
       If your game holds unsaved progress in memory, call your own save function here first. */
    async beforeReload() { if (typeof window.writeSave === 'function') window.writeSave(); return push(); },
    flush() { return push(); },
    async exit() { try { await push(); } catch (e) {} location.href = HUB_URL; }
  };
  function readLocal() { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } }
  addEventListener('visibilitychange', () => { if (document.hidden) push(); });
  addEventListener('pagehide', () => push());
})();
