'use strict';
/* ============ Nibble Nook · live island ============
   Lets family members who are playing at the same time see each other, on any device.
   Transport: the hub's shared live-play layer, Hub.room('nibblenook3', {...}) (ADDING_A_GAME.md section 9): one drop-in
   room for everyone. The hub does who's-here, reconnects, smoothing and the message allowance (alone, nothing is
   sent). Standalone, or when the hub has no room for us, it falls back to a BroadcastChannel between tabs of this
   browser with a tiny hello/state protocol of its own.
   Nothing is stored: it's only live positions, emotes, quick-chat, typed chat and show-offs.
   Exposes window.NNNet with the same shape either way. The game works the same when nobody else is around.
   Positions glide between samples, except when the state's `j` changes (game.js ticks it on a door, a boat trip or any
   sudden move), which makes the other side jump there instead of sliding across the island.
   Everything from other players is untrusted: names are cut short, states must have finite numbers. */
(function(){
  /* THE ONE SHARED WORLD IS OFF BY DEFAULT (world2p.js). Off, this file does exactly what the last published build did: room
     'nibblenook2', the same messages and events, nothing new sent. To try it on one device: localStorage['nibblenook-shared'] = '1'
     (or ?shared=1 on the address), then reload; every player testing together needs it on (they meet in room 'nibblenook3'). */
  const SHARED_ON = (() => { try { return !(localStorage.getItem('nibblenook-shared') === '0' || /[?&]shared=0(&|$)/.test(location.search)); } catch (e) { return true; } })();   /* ON for everyone since 2027-01-02 (owner: "Can we switch that on"); one device can turn it off with localStorage['nibblenook-shared'] = '0' or ?shared=0 */
  const PEER_TIMEOUT = 9000, HELLO_GAPS = [8000, 3000], RESERVED = SHARED_ON ? ['join', 'leave', 'status', 'shared', 'host', 'away', 'back'] : ['join', 'leave', 'status'];   // the room's own words: never accepted from a player
  /* The room for the bigger island. A page still open on the old island (room 'nibblenook') sends old positions, so the two
     never share a room: nobody sees a ghost standing in the wrong place, and the shared net and the Big One compare like with like. */
  /* 'nibblenook3' (the one shared world): things picked up are gone for everyone and the room's host keeps that list. A page
     still on the older build knows none of that (it would take its own copy of every shell and, as host, never answer a
     claim), so old and new pages never share a room either. */
  const ROOM = SHARED_ON ? 'nibblenook3' : 'nibblenook2';
  let me = null, room = null, hub = null, last = 0, lastSent = '', lastHello = 0, hellos = 0, palKey = '', handlers = [];
  /* the one shared world (world2p.js): `placed` = the few things I have standing on the island (lantern, ice holes, pot
     floats, bait), which ride in my room info so a newcomer sees them on arrival; lHost / lShared / lVer = the host and
     the shared object of the between-tabs fallback (the hub has its own). */
  let placed = null, lHost = null, lShared = null, lVer = 0;
  const infoKey = () => JSON.stringify([me && me.pal || 0, placed || 0]), myInfo = () => placed ? { look: me.pal || null, pl: placed } : { look: me.pal || null };
  const small = o => { try { return o && typeof o === 'object' && JSON.stringify(o).length < 900 ? o : null; } catch (e) { return null; } };
  const peers = new Map();
  function emit(kind, id, data) { for (const h of handlers) try { h(kind, id, data); } catch (e) {} }
  const BIG = 1e5, okState = s => s && typeof s === 'object' && isFinite(s.x) && isFinite(s.y) && isFinite(s.z) && isFinite(s.r) && Math.abs(s.x) < BIG && Math.abs(s.y) < BIG && Math.abs(s.z) < BIG && Math.abs(s.r) < 1000;   // numbers only, and none of them absurd: a huge facing angle or position is dropped, not drawn
  const cut = n => typeof n === 'string' && n ? n.slice(0, 24) : 'Friend';
  /* a typed line: plain text only, no control or direction-override characters, at most 90 characters (the hub does the same to its own) */
  const tidy = t => typeof t === 'string' ? t.replace(/[\u0000-\u001f\u007f\u200b\u200c\u200e\u200f\u2028-\u202e\u2060-\u2069]+/g, ' ').trim().slice(0, 90) : '';
  /* someone else's look: keep only the fields a look has, as short plain words, colours or small numbers */
  const LOOK = ['shirt', 'overalls', 'hat', 'skin', 'hair', 'hs', 'hatK', 'body', 'acc', 'accs'];
  function look(o) { if (!o || typeof o !== 'object') return null; const out = {}; for (const k of LOOK) { const v = o[k]; if (typeof v === 'number' && isFinite(v) && v >= 0 && v < 100) out[k] = Math.floor(v); else if (k === 'accs') { if (typeof v === 'string' && /^[A-Za-z0-9_.]{0,240}$/.test(v)) out[k] = v; } else if (typeof v === 'string' && /^#?[A-Za-z0-9_]{1,20}$/.test(v)) out[k] = v; }   /* accs: every accessory worn, one longer string with its own check */ return out; }

  /* ---------- the hub's room ---------- */
  function startHub() {
    let r = null;
    try { if (window.Hub && typeof Hub.room === 'function') r = Hub.room(ROOM, { info: myInfo(), smooth: { move: ['x', 'y', 'z'], turn: ['r'], same: 'j' }, chat: { over: true, max: 90, button: false } }); } catch (e) {}
    if (!r) return false; hub = r; palKey = infoKey();
    const put = pl => { if (!pl || pl.me || typeof pl.id !== 'string') return null; let p = peers.get(pl.id), fresh = !p;
      if (!p) { p = { id: pl.id, name: 'Friend', pal: null, state: null, seen: 0 }; peers.set(pl.id, p); }
      const was = !!p.away, raw = pl.info && pl.info.pl; if (raw !== p.plRaw) { p.plRaw = raw; p.pl = small(raw); }
      p.name = cut(pl.name); p.pal = look(pl.info && pl.info.look); p.away = !!pl.away; if (okState(pl.state)) p.state = pl.state;
      if (fresh) emit('join', pl.id, p); else if (SHARED_ON && was !== p.away) emit(p.away ? 'away' : 'back', pl.id, p); return p; };
    r.on('join', put); r.on('update', put); r.on('back', put); r.on('away', put); r.on('state', put);
    r.on('leave', pl => { const p = pl && peers.get(pl.id); if (p) { peers.delete(pl.id); emit('leave', pl.id, p); } });
    r.on('players', list => { const ids = new Set(); for (const pl of list || []) { if (pl && !pl.me) { ids.add(pl.id); put(pl); } } for (const [id, p] of peers) if (!ids.has(id)) { peers.delete(id); emit('leave', id, p); } });
    r.on('msg', (kind, data, pl) => { if (typeof kind === 'string' && !RESERVED.includes(kind) && pl && peers.has(pl.id)) emit(kind, pl.id, data); });   // the room's own words cannot be sent by a player
    r.on('chat', m => { try { if (NNNet.onChat) NNNet.onChat(m); } catch (e) {} return true; });   /* typed lines: chat.js keeps every one in its own history, so the hub is always told "seen" and never shows a box, a list or a pop-up of its own */
    r.on('status', s => { NNNet.status = s; emit('status', null, s); });
    if (SHARED_ON) { r.on('shared', g => emit('shared', null, g)); r.on('host', (h, mine) => emit('host', typeof h === 'string' ? h : null, !!mine)); }
    return true;
  }

  /* ---------- fallback: other tabs of this browser ---------- */
  function receive(m) {
    if (!m || typeof m !== 'object' || typeof m.id !== 'string' || !me || m.id === me.id) return;
    if (m.t === 'bye') { const p = peers.get(m.id); if (p) { peers.delete(m.id); if (p.said) emit('leave', m.id, p); pickHost(); } return; }
    let p = peers.get(m.id);
    if (!p) { p = { id: m.id, name: 'Friend', pal: null, state: null, seen: 0, said: false }; peers.set(m.id, p); hello(); last = 0; lastSent = ''; }
    p.seen = performance.now();
    if (typeof m.n === 'string' && m.n) p.name = cut(m.n); if (m.p && typeof m.p === 'object') p.pal = look(m.p); if (m.t === 'hello') p.pl = small(m.i);
    if (!p.said && m.t === 'hello') { p.said = true; emit('join', m.id, p); pickHost(true); }
    if (m.t === 'sh') { if (!SHARED_ON) return; const v = +m.v; if (p.said && isFinite(v) && v >= lVer && (v > lVer || m.id === lHost || lShared == null)) { lVer = v; lShared = m.g; emit('shared', null, lShared); } return; }   /* the shared object, from the host (or anything newer than what I hold) */
    if (m.t === 's' && okState(m.s)) p.state = m.s;
    else if (m.t === 'e' && typeof m.k === 'string' && !RESERVED.includes(m.k)) emit(m.k, m.id, m.d);
    else if (m.t === 'c' && p.said) { const t = tidy(m.x), now = performance.now(); p.cf = (p.cf || []).filter(x => now - x < 5000); if (t && p.cf.length < 6) { p.cf.push(now); try { if (NNNet.onChat) NNNet.onChat({ id: m.id, name: p.name, text: t, me: false }); } catch (e) {} } }   /* a typed line from another tab (standalone): plain text, cut short, at most six in five seconds */
  }
  function hello() { if (!room || !me) return; lastHello = performance.now(); palKey = infoKey(); try { room.postMessage(SHARED_ON ? { t: 'hello', id: me.id, n: me.name, p: me.pal, i: placed } : { t: 'hello', id: me.id, n: me.name, p: me.pal }); } catch (e) {} }
  /* between tabs there is no hub to choose a host: it is whoever has the lowest id among those who have said hello. A host
     that holds a shared object hands it to every newcomer (again = someone new arrived) and to everyone when it takes over. */
  function pickHost(again) { if (!SHARED_ON || !room || !me) return; let h = me.id; for (const [id, p] of peers) if (p.said && id < h) h = id; const was = lHost; lHost = h; if (h !== was) emit('host', h, h === me.id);
    if (h === me.id && lShared != null && (again || h !== was)) try { room.postMessage({ t: 'sh', id: me.id, v: lVer, g: lShared }); } catch (e) {} }
  function knock() { hellos = 2; hello(); }
  function bye() { if (room && me) try { room.postMessage({ t: 'bye', id: me.id }); } catch (e) {} }
  function startLocal() {
    if (typeof BroadcastChannel !== 'function') return false;
    room = new BroadcastChannel(ROOM + '-live'); room.onmessage = e => receive(e.data); knock(); pickHost();
    addEventListener('pagehide', bye);
    document.addEventListener('visibilitychange', () => { if (document.hidden) bye(); else { last = 0; lastSent = ''; knock(); } });
    return true;
  }

  const NNNet = window.NNNet = {
    status: 'off', onChat: null,
    /* Typed chat. The one chat is chat.js (NNChat): it calls say(), and every typed line, mine and other people's, comes back
       through onChat({ id, name, text, me }). With the hub the line travels by room.say; standalone it goes to the other tabs of
       this browser. True = it was sent to somebody. The hub's own chat box is never opened. */
    canSay() { return !!((hub && typeof hub.say === 'function') || room); },
    say(text) { const t = tidy(String(text == null ? '' : text)); if (!t || !me) return false;
      if (hub) { try { return typeof hub.say === 'function' && hub.say(t) === true; } catch (e) { return false; } }
      if (!room || !peers.size) return false; try { room.postMessage({ t: 'c', id: me.id, x: t }); } catch (e) { return false; }
      try { if (NNNet.onChat) NNNet.onChat({ id: me.id, name: 'You', text: t, me: true }); } catch (e) {} return true; },
    start(info) { me = info; return startHub() || startLocal(); },
    /* call every frame with where you are */
    send(state) {
      if (!me) return;
      if (hub) { const k = infoKey(); if (k !== palKey) { palKey = k; try { hub.setInfo(myInfo()); } catch (e) {} } hub.state(state); return; }
      if (!room) return; const now = performance.now();
      if (infoKey() !== palKey) hello();
      if (!peers.size) { if (hellos > 0 && now - lastHello > HELLO_GAPS[hellos - 1]) { hellos--; hello(); } return; }
      const key = JSON.stringify(state), gap = key === lastSent ? 1000 : 125; if (now - last < gap) return;
      last = now; lastSent = key; room.postMessage({ t: 's', id: me.id, s: state });
    },
    event(kind, data) { if (!me) return; if (hub) { try { hub.send(kind, data); } catch (e) {} } else if (room && peers.size) room.postMessage({ t: 'e', id: me.id, k: kind, d: data }); },
    on(fn) { handlers.push(fn); },
    /* call every frame: smooth positions from the hub, or drop silent tabs in the fallback */
    tick() {
      if (hub) { for (const [id, p] of peers) { let s = null; try { s = hub.at(id); } catch (e) {} if (okState(s)) p.state = s; } return; }
      const now = performance.now(); for (const [id, p] of peers) if (now - p.seen > PEER_TIMEOUT) { peers.delete(id); if (p.said) emit('leave', id, p); pickHost(); if (!peers.size) { hellos = 2; lastHello = now - HELLO_GAPS[1]; } }
    },
    peers() { return peers; },
    count(area) { let n = 0; for (const p of peers.values()) if (!p.away && (!area || (p.state && p.state.a === area))) n++; return n; },
    /* everyone in the room, family who have only stepped away (a locked phone) included: they can be back in a moment */
    countAll() { return peers.size; },
    live() { return !!(hub || room); }, viaHub: () => !!hub,
    /* ---- the one shared world (world2p.js, NNShared) ----
       id() = my id in the room. Exactly one player is host (the hub chooses; between tabs the lowest id): isHost(), hostId().
       share(obj) = host only: the one true shared object (a few KB); everyone gets the latest on arrival and a new host
       carries on from it: shared(). Events 'shared' (id null, the object) and 'host' (the host's id, true when it is me)
       come through on(); no player can send those two words. setPlaced(obj) = the few things I have standing on the
       island, carried in my room info (change it rarely); others read it as peer.pl (untrusted, under 900 characters). */
    SHARED: SHARED_ON,
    id() { return me ? me.id : null; },
    isHost() { if (hub) { try { return !!hub.isHost; } catch (e) { return false; } } return !!(room && me && lHost === me.id); },
    hostId() { if (hub) { try { return hub.host || null; } catch (e) { return null; } } return room ? lHost : null; },
    shared() { if (hub) { try { return hub.shared; } catch (e) { return null; } } return lShared; },
    share(g) { if (!me || !SHARED_ON) return false; if (hub) { try { return hub.share(g) === true; } catch (e) { return false; } }
      if (!room || lHost !== me.id) return false; lShared = g; lVer++; if (peers.size) try { room.postMessage({ t: 'sh', id: me.id, v: lVer, g }); } catch (e) {} return true; },
    setPlaced(o) { placed = SHARED_ON ? small(o) : null; },
    takeOver() { if (hub && hub.takeOver) hub.takeOver(); try { if (window.NN_SYNC) NN_SYNC.check(); } catch (e) {} }   // "Play here": first catch up with whatever the other device saved
  };
})();
