'use strict';
/* ============ Tank Assault ↔ Hearthside bridge ============
   Cloud saves, leaderboards, activity feed and "online now" status.
   When the game runs on its own (no hub files), window.Hub is missing, this file does nothing,
   and the game saves to localStorage only. The game only calls window.ONLINE if it exists. */
(function(){
  if (typeof window.Hub === 'undefined') return;           // standalone: no hub
  const GAME = 'tankassault', NAME = 'Tank Assault', HUB_URL = '../../index.html';
  const uid = localStorage.getItem('hub-uid');
  if (!uid && Hub.mode !== 'down') { location.replace(HUB_URL); return; }
  const KEY = GAME + '-save-' + (uid || 'offline');
  let ready = false, timer = null, pending = null, status = 'Playing ' + NAME;
  document.addEventListener('DOMContentLoaded', () => document.body.classList.add('online'));

  /* ---- game-specific: how two copies of a save combine (this device vs. the cloud) ----
     Keep whichever has more progress, item by item. Never just take the newest blob. */
  function merge(a, b) {
    if (!a || !a.v) return b && b.v ? b : null;
    if (!b || !b.v) return a;
    const r = (b.battleAt || 0) > (a.battleAt || 0) ? b : a, o = r === a ? b : a;   // r = whichever device was used last: its battle, squad, looks and settings win
    const out = { v: Math.max(a.v, b.v), earned: Math.max(a.earned || 0, b.earned || 0), kills: Math.max(a.kills || 0, b.kills || 0), tut: Math.max(a.tut || 0, b.tut || 0), tanks: {}, missions: {}, weekly: {},
      vet: (() => { const v = {}; for (const k of new Set([...Object.keys(a.vet || {}), ...Object.keys(b.vet || {})])) v[k] = Math.max((a.vet || {})[k] || 0, (b.vet || {})[k] || 0); return v; })(),
      bought: Object.assign({}, a.bought, b.bought), gift: Object.assign({}, a.gift, b.gift), looks: Object.assign({}, o.looks, r.looks), squad: r.squad || o.squad || [], calls: r.calls || o.calls || [],
      set: r.set || {}, battle: r.battle || null, battleAt: r.battleAt || 0 };
    const worth = t => t ? (t.era || 1) * 3 + (t.a || 0) + (t.b || 0) + (t.c || 0) : -1;
    for (const k of new Set([...Object.keys(a.tanks || {}), ...Object.keys(b.tanks || {})])) { const x = (a.tanks || {})[k], y = (b.tanks || {})[k]; out.tanks[k] = worth(y) > worth(x) ? y : x; }
    for (const k of new Set([...Object.keys(a.missions || {}), ...Object.keys(b.missions || {})])) { const x = (a.missions || {})[k] || {}, y = (b.missions || {})[k] || {}; out.missions[k] = { s: Math.max(x.s || 0, y.s || 0), d: Math.max(x.d || 0, y.d || 0), b: Math.max(x.b || 0, y.b || 0) }; }
    for (const k of new Set([...Object.keys(a.weekly || {}), ...Object.keys(b.weekly || {})])) out.weekly[k] = Math.max((a.weekly || {})[k] || 0, (b.weekly || {})[k] || 0);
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
      localStorage.setItem(KEY, JSON.stringify(data));
      if (!ready) return; pending = data; if (!timer) timer = setTimeout(push, 3000);
    },
    /* Call on notable moments. Game-specific: decide what goes on boards and in the feed. */
    event(kind, d) {
      if (!ready) return; const me = Hub.me();
      if (kind !== 'result') return;
      const post = (board, value) => { if (value > 0) Hub.postScore({ game: GAME, board, heroId: me.id, hero: me.display, value }).catch(() => {}); };
      post('stars', d.stars); post('kills', d.kills);
      if (d.weekly) post('wk' + d.weekly.week, d.weekly.score);
      if (d.boss) Hub.postActivity({ game: GAME, kind: 'boss', text: `defeated ${d.boss.name} on ${d.boss.diff}.` }).catch(() => {});
    },
    setStatus(s) { status = s; if (ready) beat(); },
    /* Called by the hub's "Update available → Refresh" button: save now, then wait for the cloud write.
       If your game holds unsaved progress in memory, call your own save function here first. */
    async beforeReload() { if (typeof window.writeSave === 'function') window.writeSave(); return push(); },
    flush() { return push(); },
    pause() { if (typeof window.pauseBattle === 'function') window.pauseBattle(); },   // the hub calls this when someone starts a house chat reply
    async exit() { try { await push(); } catch (e) {} location.href = HUB_URL; }
  };
  function readLocal() { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } }
  addEventListener('visibilitychange', () => { if (document.hidden) push(); });
  addEventListener('pagehide', () => push());
})();
