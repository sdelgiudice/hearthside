'use strict';
/* ============ Nibble Nook · live island ============
   Lets family members who are playing at the same time see each other, on any device.
   Transport: Hub.room('nibblenook') when the hub provides it (Supabase Realtime broadcast between devices;
   other tabs of this browser in the hub's test mode), otherwise a BroadcastChannel (standalone, same browser).
   Nothing is stored: it's only live positions, emotes, quick-chat and show-offs.
   Kept light on purpose, because the server has a monthly message allowance: alone you say hello three times when you arrive
   (and again if you come back to the page or lose someone), then stay silent and just listen; with company you send your position about 5 times a second while it changes.
   Exposes window.NNNet. The game works the same when nobody else is around. */
(function(){
  const PEER_TIMEOUT = 9000, HELLO_GAPS = [8000, 3000];   // waits before the 3rd and 2nd hello
  let me = null, room = null, last = 0, lastSent = '', lastHello = 0, hellos = 0, palKey = '', handlers = [], fast = 125, idle = 1000;
  const peers = new Map();

  function open() {
    try {
      if (window.Hub && typeof Hub.room === 'function') {
        const r = Hub.room('nibblenook');
        if (r) { fast = 200; idle = 2500; return { send: m => r.send(m), on: cb => r.onMessage(cb), open: cb => r.onOpen ? r.onOpen(cb) : cb(), close: () => r.leave() }; }
      }
    } catch (e) {}
    if (typeof BroadcastChannel === 'function') {
      const bc = new BroadcastChannel('nibblenook-live');
      return { send: m => bc.postMessage(m), on: cb => { bc.onmessage = e => cb(e.data); }, open: cb => cb(), close: () => bc.close() };
    }
    return null;
  }
  function emit(kind, id, data) { for (const h of handlers) try { h(kind, id, data); } catch (e) {} }

  function receive(m) {
    if (!m || typeof m !== 'object' || typeof m.id !== 'string' || !me || m.id === me.id) return;
    if (m.t === 'bye') { const p = peers.get(m.id); if (p) { peers.delete(m.id); if (p.said) emit('leave', m.id, p); } return; }
    let p = peers.get(m.id);
    if (!p) { p = { id: m.id, name: 'Friend', pal: null, state: null, seen: 0, said: false }; peers.set(m.id, p); hello(); last = 0; lastSent = ''; }
    p.seen = performance.now();
    if (typeof m.n === 'string' && m.n) p.name = m.n.slice(0, 24); if (m.p && typeof m.p === 'object') p.pal = m.p;
    if (!p.said && m.t === 'hello') { p.said = true; emit('join', m.id, p); }   // announce once we know their name
    if (m.t === 's' && m.s && typeof m.s === 'object' && isFinite(m.s.x) && isFinite(m.s.y) && isFinite(m.s.z) && isFinite(m.s.r)) p.state = m.s;
    else if (m.t === 'e' && typeof m.k === 'string') emit(m.k, m.id, m.d);
  }
  function hello() { if (!room || !me) return; lastHello = performance.now(); palKey = JSON.stringify(me.pal || 0); try { room.send({ t: 'hello', id: me.id, n: me.name, p: me.pal }); } catch (e) {} }
  /* say hello now and twice more shortly after (in case the first is lost), then go quiet */
  function knock() { hellos = 2; hello(); }
  function bye() { if (room && me) try { room.send({ t: 'bye', id: me.id }); } catch (e) {} }

  window.NNNet = {
    start(info) {
      me = info; room = open(); if (!room) return false;
      room.on(receive); room.open(knock);
      addEventListener('pagehide', bye);
      document.addEventListener('visibilitychange', () => { if (document.hidden) bye(); else { last = 0; lastSent = ''; knock(); } });
      return true;
    },
    /* call every frame. Alone: silent after the arrival hellos. With company: position while it changes, a slow beat otherwise. */
    send(state) {
      if (!room || !me) return; const now = performance.now();
      if (JSON.stringify(me.pal || 0) !== palKey) hello();
      if (!peers.size) { if (hellos > 0 && now - lastHello > HELLO_GAPS[hellos - 1]) { hellos--; hello(); } return; }   // alone: nothing after the last hello
      const key = JSON.stringify(state);
      const gap = key === lastSent ? idle : fast; if (now - last < gap) return;
      last = now; lastSent = key; room.send({ t: 's', id: me.id, s: state });
    },
    event(kind, data) { if (room && me && peers.size) room.send({ t: 'e', id: me.id, k: kind, d: data }); },
    on(fn) { handlers.push(fn); },
    /* drop peers we haven't heard from; if the last one vanished without a goodbye, ask once or twice if anyone is still there */
    tick() { const now = performance.now(); for (const [id, p] of peers) if (now - p.seen > PEER_TIMEOUT) { peers.delete(id); if (p.said) emit('leave', id, p); if (!peers.size) { hellos = 2; lastHello = now - HELLO_GAPS[1]; } } },
    peers() { return peers; },
    count(area) { let n = 0; for (const p of peers.values()) if (!area || (p.state && p.state.a === area)) n++; return n; },
    live() { return !!room; }
  };
})();
