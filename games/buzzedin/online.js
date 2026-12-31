'use strict';
/* ============ Buzzed In ↔ Hearthside bridge ============
   Cloud saves, leaderboards, activity feed and "online now" status.
   When the game runs on its own (no hub files), window.Hub is missing, this file does nothing,
   and the game saves to localStorage only. The game only calls window.ONLINE if it exists. */
(function(){
  if (typeof window.Hub === 'undefined') return;           // standalone: no hub
  const GAME = 'buzzedin', NAME = 'Buzzed In', HUB_URL = '../../index.html';
  const uid = localStorage.getItem('hub-uid');
  if (!uid && Hub.mode !== 'down') { location.replace(HUB_URL); return; }
  const KEY = GAME + '-save-' + (uid || 'offline');
  let ready = false, timer = null, pending = null, status = 'Playing ' + NAME;
  document.addEventListener('DOMContentLoaded', () => document.body.classList.add('online'));

  /* ---- game-specific: how two copies of a save combine (this device vs. the cloud) ----
     Keep whichever has more progress, per field. Never just take the newest blob. */
  function merge(a, b) {
    if (!a) return b || null; if (!b) return a;
    const newer = (b.runAt || 0) > (a.runAt || 0) ? b : a, setN = (b.setAt || 0) > (a.setAt || 0) ? b : a, out = Object.assign({}, newer);
    out.run = newer.run || null; out.drun = newer.drun || null; out.runAt = newer.runAt || 0; out.set = setN.set; out.setAt = setN.setAt || 0;
    out.plays = Math.max(a.plays || 0, b.plays || 0); out.wins = Math.max(a.wins || 0, b.wins || 0); out.dsum = Math.max(a.dsum || 0, b.dsum || 0);
    out.best = {}; for (const k of Object.keys(Object.assign({}, a.best, b.best))) out.best[k] = Math.max((a.best || {})[k] || 0, (b.best || {})[k] || 0);
    out.seen = {}; for (const k of Object.keys(Object.assign({}, a.seen, b.seen))) out.seen[k] = Array.from(new Set(((a.seen || {})[k] || []).concat((b.seen || {})[k] || [])));
    out.daily = Object.assign({}, a.daily, b.daily); for (const d in out.daily) { const x = (a.daily || {})[d], y = (b.daily || {})[d]; if (x && y) out.daily[d] = y.done && !x.done ? y : x; }
    out.posted = Array.from(new Set((a.posted || []).concat(b.posted || []))).slice(-30);
    // family packs: per pack, whichever copy was edited last; deleted ones stay deleted
    const del = Array.from(new Set((a.famDel || []).concat(b.famDel || []))), by = {};
    for (const f of (a.fam || []).concat(b.fam || [])) if (f && f.id && del.indexOf(f.id) < 0 && (!by[f.id] || (f.at || 0) > (by[f.id].at || 0))) by[f.id] = f;
    out.fam = Object.keys(by).map(k => by[k]); out.famDel = del;
    return out;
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
      if (!me) { if (Hub.mode === 'down') return readLocal(); location.replace(HUB_URL); return new Promise(() => {}); }
      if (me.id !== uid) { localStorage.setItem('hub-uid', me.id); location.reload(); return new Promise(() => {}); }
      let cloud = null; try { cloud = await Hub.loadSave(GAME); } catch (e) { /* offline: play from the local copy */ }
      ready = true; beat(); setInterval(beat, 45000);
      return merge(readLocal(), cloud);
    },
    /* Call whenever the game saves. Writes locally now and to the cloud a few seconds later. */
    save(data) {
      try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {}      // a full or blocked storage must never stop the game
      if (!ready) return; pending = data; if (!timer) timer = setTimeout(push, 3000);
    },
    /* Call on notable moments. Game-specific: decide what goes on boards and in the feed. */
    event(kind, d) {
      if (!ready) return; const me = Hub.me(), post = o => Hub.postScore(Object.assign({ game: GAME, heroId: me.id, hero: me.display }, o)).catch(() => {});
      if (kind === 'solo') {
        post({ board: 'solo', heroId: me.id + ':' + d.pack, value: d.score, cls: d.pack, diff: d.len === 2 ? 1 : 0 });
        if (d.newBest && d.score >= 5000) Hub.postActivity({ game: GAME, kind: 'level', text: `set a new ${NAME} solo best: ${d.score.toLocaleString()}.` }).catch(() => {});
      }
      if (kind === 'daily') {
        post({ board: 'd' + d.day, value: d.score }); post({ board: 'dsum', value: d.sum });
        if (d.right === 6) Hub.postActivity({ game: GAME, kind: 'loot', text: `got all six on today's ${NAME} daily board.` }).catch(() => {});
      }
      if (kind === 'live' && d.won) {
        post({ board: 'wins', value: d.wins });
        Hub.postActivity({ game: GAME, kind: 'boss', text: `${d.shared ? 'tied for the win at' : 'won'} a ${NAME} game night with ${d.score.toLocaleString()}.` }).catch(() => {});
      }
    },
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
