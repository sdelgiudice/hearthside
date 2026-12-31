'use strict';
/* ============ Pandora's Deck <-> Hearthside bridge ============
   Cloud saves, leaderboards, activity feed and "online now" status. Without the hub this file does nothing
   and the game saves to localStorage only. The game only calls window.ONLINE if it exists. */
(function () {
  if (typeof window.Hub === 'undefined') return;           // standalone: no hub
  const GAME = 'pandorasdeck', NAME = "Pandora's Deck", HUB_URL = '../../index.html';
  const uid = localStorage.getItem('hub-uid');
  if (!uid && Hub.mode !== 'down') { location.replace(HUB_URL); return; }
  const KEY = GAME + '-save-' + (uid || 'offline');
  let ready = false, timer = null, pending = null, status = 'Playing ' + NAME;
  document.addEventListener('DOMContentLoaded', () => document.body.classList.add('online'));

  /* Two copies of a save (this device and the cloud) become one: always keep the most progress. */
  const maxMap = (a, b) => { const r = { ...(a || {}) }; for (const k in b || {}) r[k] = Math.max(r[k] || 0, b[k] || 0); return r; };
  function merge(a, b) {
    if (!a || !b) return a || b || null;
    const r = (b.runAt || 0) > (a.runAt || 0) ? b : a, gone = [...new Set([...(a.gone || []), ...(b.gone || [])])], decks = {};
    for (const d of [...(a.decks || []), ...(b.decks || [])]) if (!gone.includes(d.id) && (!decks[d.id] || (d.at || 0) > (decks[d.id].at || 0))) decks[d.id] = d;
    return { ...a, ...b, learned: Math.max(a.learned || 0, b.learned || 0), skipped: !!(a.skipped || b.skipped), started: !!(a.started || b.started), coll: maxMap(a.coll, b.coll), wins: maxMap(a.wins, b.wins), clever: maxMap(a.clever, b.clever), camp: maxMap(a.camp, b.camp), seen: maxMap(a.seen, b.seen),
      decks: Object.values(decks), gone, active: r.active, level: r.level, mute: r.mute, music: r.music, run: r.run || null, runAt: r.runAt || 0 };
  }
  async function push() {
    clearTimeout(timer); timer = null; if (!pending) return; const d = pending; pending = null;
    try { await Hub.putSave(GAME, d); } catch (e) { pending = pending || d; timer = setTimeout(push, 20000); }
  }
  const beat = () => Hub.heartbeat(status).catch(() => {});

  window.ONLINE = {
    merge,
    async boot() {
      try { await Hub.init(); } catch (e) {}
      const me = Hub.me();
      if (!me) { if (Hub.mode === 'down') return readLocal(); location.replace(HUB_URL); return new Promise(() => {}); }
      if (me.id !== uid) { localStorage.setItem('hub-uid', me.id); location.reload(); return new Promise(() => {}); }
      let cloud = null; try { cloud = await Hub.loadSave(GAME); } catch (e) { /* offline: play from the local copy */ }
      ready = true; beat(); setInterval(beat, 45000);
      return merge(readLocal(), cloud);
    },
    save(data) {
      try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* storage full or blocked: the cloud copy still saves */ }
      if (!ready) return; pending = JSON.parse(JSON.stringify(data)); if (!timer) timer = setTimeout(push, 3000);
    },
    event(kind, d) {
      if (!ready) return; const me = Hub.me();
      const feed = (k, text) => Hub.postActivity({ game: GAME, kind: k, text }).catch(() => {});
      if (kind === 'win') {
        Hub.postScore({ game: GAME, board: 'wins', heroId: me.id, hero: me.display, value: d.wins, diff: d.level }).catch(() => {});
        Hub.postScore({ game: GAME, board: 'cards', heroId: me.id, hero: me.display, value: d.cards }).catch(() => {});
        if (d.firstClever) feed('boss', `beat ${d.rival} at their cleverest in ${NAME}.`);
        if (d.complete) feed('loot', `collected all ${d.of} cards in ${NAME}!`);
        if (d.stops) Hub.postScore({ game: GAME, board: 'journey', heroId: me.id, hero: me.display, value: d.stops }).catch(() => {});
        if (d.guardian) feed('boss', d.guardian.last ? `reached the bottom of the box and won Hope in ${NAME}!` : `beat ${d.guardian.name}, guardian of ${d.guardian.land}, in ${NAME}.`);
      }
      if (kind === 'graduate') feed('level', `finished all six lessons in ${NAME}.`);
    },
    setStatus(s) { status = s; if (ready) beat(); },
    async beforeReload() { if (typeof window.writeSave === 'function') window.writeSave(); return push(); },
    flush() { return push(); },
    async exit() { try { await push(); } catch (e) {} location.href = HUB_URL; }
  };
  function readLocal() { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } }
  addEventListener('visibilitychange', () => { if (document.hidden) push(); });
  addEventListener('pagehide', () => push());
})();
