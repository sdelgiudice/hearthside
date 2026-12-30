'use strict';
/* ============ Nibble Nook · live island ============
   Lets family members who are playing at the same time see each other.
   Transport: Hub.room('nibblenook') when the hub provides it (Supabase Realtime broadcast),
   otherwise a BroadcastChannel (other tabs in this same browser, handy for local testing).
   Nothing is stored: it's only live positions, emotes, quick-chat and show-offs.
   Exposes window.NNNet. The game works the same when nobody else is around. */
(function(){
  const PEER_TIMEOUT = 7000;
  let me = null, room = null, last = 0, lastSent = '', handlers = [];
  const peers = new Map();

  function open() {
    try {
      if (window.Hub && typeof Hub.room === 'function') { const r = Hub.room('nibblenook'); if (r) return { send: m => r.send(m), on: cb => r.onMessage(cb), close: () => r.leave() }; }
    } catch (e) {}
    if (typeof BroadcastChannel === 'function') {
      const bc = new BroadcastChannel('nibblenook-live');
      return { send: m => bc.postMessage(m), on: cb => { bc.onmessage = e => cb(e.data); }, close: () => bc.close() };
    }
    return null;
  }
  function emit(kind, id, data) { for (const h of handlers) try { h(kind, id, data); } catch (e) {} }

  function receive(m) {
    if (!m || !m.id || !me || m.id === me.id) return;
    let p = peers.get(m.id);
    if (!p) { p = { id: m.id, name: m.n || 'Friend', pal: m.p || null, state: null, seen: 0 }; peers.set(m.id, p); emit('join', m.id, p); if (m.t !== 'hello') hello(); }
    p.seen = performance.now(); if (m.n) p.name = m.n; if (m.p) p.pal = m.p;
    if (m.t === 's' && m.s) p.state = m.s;
    else if (m.t === 'e') emit(m.k, m.id, m.d);
    else if (m.t === 'bye') { peers.delete(m.id); emit('leave', m.id, p); }
  }
  function hello() { if (room && me) room.send({ t: 'hello', id: me.id, n: me.name, p: me.pal }); }

  window.NNNet = {
    start(info) {
      me = info; room = open(); if (!room) return false;
      room.on(receive); hello();
      addEventListener('pagehide', () => { try { room.send({ t: 'bye', id: me.id }); } catch (e) {} });
      return true;
    },
    /* call every frame; sends ~8x/s while things change, ~1x/s otherwise */
    send(state) {
      if (!room || !me) return; const now = performance.now(); const key = JSON.stringify(state);
      const gap = key === lastSent ? 1000 : 125; if (now - last < gap) return;
      last = now; lastSent = key; room.send({ t: 's', id: me.id, n: me.name, p: me.pal, s: state });
    },
    event(kind, data) { if (room && me) room.send({ t: 'e', id: me.id, n: me.name, k: kind, d: data }); },
    on(fn) { handlers.push(fn); },
    /* drop peers we haven't heard from */
    tick() { const now = performance.now(); for (const [id, p] of peers) if (now - p.seen > PEER_TIMEOUT) { peers.delete(id); emit('leave', id, p); } },
    peers() { return peers; },
    count(area) { let n = 0; for (const p of peers.values()) if (!area || (p.state && p.state.a === area)) n++; return n; },
    live() { return !!room; }
  };
})();
