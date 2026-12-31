'use strict';
/* ============ Castleworks ↔ Hearthside bridge ============
   Cloud saves, leaderboards, activity feed and "online now" status.
   When the game runs on its own (no hub files), window.Hub is missing, this file does nothing,
   and the game saves to localStorage only. The game only calls window.ONLINE if it exists. */
(function(){
  if (typeof window.Hub === 'undefined') return;           // standalone: no hub
  const GAME = 'castleworks', NAME = 'Castleworks', HUB_URL = '../../index.html';
  const uid = localStorage.getItem('hub-uid');
  if (!uid && Hub.mode !== 'down') { location.replace(HUB_URL); return; }
  const KEY = GAME + '-save-' + (uid || 'offline');
  let ready = false, timer = null, pending = null, status = 'Playing ' + NAME;
  document.addEventListener('DOMContentLoaded', () => document.body.classList.add('online'));

  /* ---- game-specific: how two copies of a save combine (this device vs. the cloud) ----
     Keep whichever has more progress, per field. Never just take the newest blob. */
  function merge(a, b) {
    a = a || {}; b = b || {}; const o = {}, slot = k => { const x = a[k] || {}, y = b[k] || {}; return (y.at || 0) > (x.at || 0) ? y : x; };
    /* each castle and mission: whichever device touched it last. Stars and best times: the better of the two. */
    for (const k of ['run', 'runOld', 'free', 'freeOld']) { const s = slot(k); o[k] = { S: s.S || null, at: s.at || 0 }; }
    o.set = Object.assign({ snd: 1, mus: 1, slow: 1, at: 0 }, slot('set')); o.stars = Object.assign({}, a.stars); for (const k in b.stars || {}) o.stars[k] = Math.max(o.stars[k] || 0, b.stars[k]);
    o.best = Object.assign({}, a.best); for (const k in b.best || {}) o.best[k] = Math.min(o.best[k] || 1e9, b.best[k]); o.got = [...new Set([...(a.got || []), ...(b.got || [])])].slice(-60); o.seen = Math.max(a.seen || 0, b.seen || 0); o.v = 1; return o;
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
      try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* storage full or blocked: the cloud copy still saves */ }
      if (!ready) return; pending = data; if (!timer) timer = setTimeout(push, 3000);
    },
    /* Call on notable moments. Game-specific: decide what goes on boards and in the feed. */
    event(kind, d) {
      if (!ready) return; const me = Hub.me(), quiet = () => {};
      if (kind === 'won') { Hub.postScore({ game: GAME, board: 'stars', heroId: me.id, hero: me.display, value: d.total }).catch(quiet); if (d.id === 'm6') Hub.postScore({ game: GAME, board: 'hoarder', heroId: me.id, hero: me.display, value: d.months, lowerBetter: true }).catch(quiet); if (d.first) Hub.postActivity({ game: GAME, kind: d.id === 'm5' || d.id === 'm6' ? 'boss' : 'level', text: `won "${d.name}" in Castleworks with ${d.stars} star${d.stars > 1 ? 's' : ''}.` }).catch(quiet); }
      /* 'force' keeps the newest castle, so visitors see it as it stands today */
      if (kind === 'castle') Hub.postScore({ game: GAME, board: 'castle', heroId: me.id, hero: me.display, value: d.pop, meta: { force: 1, snap: d.snap } }).catch(quiet);
      if (kind === 'rank') Hub.postActivity({ game: GAME, kind: 'level', text: `raised their castle to a ${d.n}.` }).catch(quiet);
    },
    me: () => (Hub.me() || {}).id,
    /* the guide's AI helper; only offered when this hub has it */
    canAsk: () => ready && typeof Hub.askGuide === 'function',
    ask: (q, guide, state) => Hub.askGuide({ game: NAME, q, guide, state }),
    async castles() { const L = await Hub.board(GAME, 'castle', false, 30); return L.filter(r => r.meta && r.meta.snap).map(r => ({ uid: r.user_id, name: (r.profiles && r.profiles.display) || r.hero, snap: r.meta.snap })); },
    async note(to, name, note, gift) { const me = Hub.me(); if (!me) throw new Error('offline'); await Hub.postActivity({ game: GAME, kind: 'visit', text: `left a note at ${name}'s castle.`, meta: { to, note, gift: gift || '' } }); },
    async notes() { const me = Hub.me(); if (!me) return []; const L = await Hub.feed(200); return L.filter(r => r.game === GAME && r.kind === 'visit' && r.meta && r.meta.to === me.id && r.user_id !== me.id).map(r => ({ id: r.id, from: r.profiles && r.profiles.display, note: r.meta.note, gift: r.meta.gift })); },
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
