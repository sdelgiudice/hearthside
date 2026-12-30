'use strict';
/* ============ Creature Co ↔ Hearthside bridge ============
   Cloud saves, leaderboards, activity feed and "online now" status.
   When the game runs on its own (no hub files), window.Hub is missing, this file does nothing,
   and the game saves to localStorage only. The game only calls window.ONLINE if it exists. */
(function(){
  if (typeof window.Hub === 'undefined') return;           // standalone: no hub
  const GAME = 'creatureco', NAME = 'Creature Co', HUB_URL = '../../index.html';
  const uid = localStorage.getItem('hub-uid');
  if (!uid && Hub.mode !== 'down') { location.replace(HUB_URL); return; }
  const KEY = GAME + '-save-' + (uid || 'offline');
  let ready = false, timer = null, pending = null, status = 'Playing ' + NAME;
  document.addEventListener('DOMContentLoaded', () => document.body.classList.add('online'));

  /* How two copies of the save combine (this device vs. the cloud). Never just take the newest blob:
     - parks: per park, keep the copy with more play time; deleted parks stay deleted
     - dex (species ever owned): union; medals: best per map */
  function merge(a, b) {
    if (!a || !Array.isArray(a.parks)) return b && Array.isArray(b.parks) ? b : (a && Array.isArray(a.parks) ? a : null);
    if (!b || !Array.isArray(b.parks)) return a;
    const deleted = [...new Set([...(a.deleted || []), ...(b.deleted || [])])];
    const parks = new Map();
    for (const p of [...a.parks, ...b.parks]) {
      if (!p || !p.id || deleted.includes(p.id)) continue;
      const q = parks.get(p.id);
      if (!q || (p.play || 0) > (q.play || 0)) parks.set(p.id, p);
    }
    const medals = Object.assign({}, a.medals);
    for (const k in b.medals || {}) medals[k] = Math.max(medals[k] || 0, b.medals[k]);
    return { v: Math.max(a.v || 1, b.v || 1), parks: [...parks.values()], deleted, dex: [...new Set([...(a.dex || []), ...(b.dex || [])])], medals };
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
      try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {}
      if (!ready) return; pending = data;
      if (document.hidden) push();                    // page is going away: send now, not in 3 s
      else if (!timer) timer = setTimeout(push, 3000);
    },
    /* Notable moments.
       'scores' { park, mode, hard, rating, value, dex, medals }  → leaderboards (never for sandbox parks)
       'feed'   { kind, text }                                     → activity feed post */
    event(kind, d) {
      if (!ready) return; const me = Hub.me();
      if (kind === 'scores' && d.mode !== 'sandbox') {
        const base = { game: GAME, heroId: me.id, hero: String(d.park || me.display).slice(0, 24), cls: d.mode, diff: d.hard ? 1 : 0, hc: !!d.hard };
        for (const board of ['rating', 'value', 'dex', 'medals'])
          if (d[board] != null) Hub.postScore(Object.assign({ board: board === 'dex' ? 'zoodex' : board, value: Math.round(d[board]) }, base)).catch(() => {});
      }
      if (kind === 'feed') Hub.postActivity({ game: GAME, kind: d.kind || 'plain', text: String(d.text).slice(0, 200) }).catch(() => {});
    },
    setStatus(s) { s = String(s).slice(0, 80); if (s === status) return; status = s; if (ready) beat(); },
    async exit() { try { await push(); } catch (e) {} location.href = HUB_URL; }
  };
  function readLocal() { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } }
  addEventListener('visibilitychange', () => { if (document.hidden) push(); });
  addEventListener('pagehide', () => push());
})();
