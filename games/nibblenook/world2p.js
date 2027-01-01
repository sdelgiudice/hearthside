'use strict';
/* ============ Nibble Nook · one shared world ============
   (owner: "I am seeing different fish silhouettes than my partners and they can[not] see things like my lanterns,
   this should be one integrated world". Chosen: finds and bugs are ONE FOR ALL, family see and may use your lantern
   and ice holes, and see your pot floats, your bait on the water and how you are fishing.)

   This file is the plumbing; finds.js, ways.js, actors.js and game.js use it. Exposes window.NNShared; game.js calls
   init(X). Alone on the island it sends nothing and answers every question at once, so solo play is exactly as before.

   WHO DECIDES WHAT
     Things lying on the island (shells, driftwood, star pieces, creatures, heaps, bottles): the room's HOST keeps the
       list of what has been taken since the beaches were last re-stocked (`g`, keyed by the stock number `k`; bottles
       by the island day `d` in `b`) in the room's shared object. Taking = ask the host (`tk`); the first request to
       reach the host wins and the host answers once (`tr`). The thing vanishes from my screen the moment I reach for
       it; the reward waits for the answer (at once when I am alone or the host myself; granted after WAIT ms of
       silence, so a dropped host never costs anybody a shell). Everyone else learns from the shared object.
     A creature being coaxed out (hand line, gentle hands): the first to start HOLDS it (`hd` / `hr` / `hx`, also judged
       by the host, list `h`); anyone else is told kindly. A hold ends with the game, when its holder leaves, or after
       HOLD_S seconds.
     A bug: belongs to the player whose walking brought it out. It rides in that player's own position state (finds.js
       `bu`), so its place costs no messages of its own; a swing by anyone else is a claim sent to the owner (`bn`),
       who answers once (`br`); running at it, a missed swing or a nudge is sent once as a cause (`bs`).
     Placed things (lantern, ice holes, pot floats, bait on the water): each player's own facts, carried in their room
       info (NNNet.setPlaced), so a newcomer sees them on arrival and they cost a message only when they change.
     Poses (fly casting, cutting a hole, jigging, kneeling with a hand line, cupped hands): a short flag `po` in the
       position state.
   WHEN THE HOST CHANGES the new host carries on from the last shared object joined with everything it knows itself.
   WHEN THE ISLAND EMPTIES the shared list goes with the last player; each player's own save still remembers what was
     gone while they were there (save.picked), so nobody can leave and come back to re-take the same shell.
   EVERYTHING RECEIVED IS UNTRUSTED: types, ranges, known ids, a plausible place near the sender, a rate limit per player
     and kind, and caps on every list. Nothing received ever changes a save: only my own pick-up or catch does.

   FOR LATER (shared fish shadows): def() / on() / send() are a small validated "cause" channel, heir() names who adopts
   a leaver's things, onPeer() tells when somebody leaves, steps away or comes back, rng() is the seeded dice and
   now() the shared clock in seconds. Fish births, claims and ends will ride on those without changes here. */
(function () {
  /* THE MASTER SWITCH: OFF BY DEFAULT. Off, init() does nothing at all (no listener, no timer, no state flag, no message),
     ready() is false, and every place that asks (finds.js SH(), ways.js SHW()) carries on exactly as the game did before.
     On for one device: localStorage['nibblenook-shared'] = '1' (or ?shared=1), then reload. net.js reads the same switch. */
  const ON = !!(window.NNNet && NNNet.SHARED);
  const WAIT = 2500, HOLD_S = 90, G_MAX = 600, B_MAX = 80, H_MAX = 40, MINE_MAX = 40, ID_MAX = (192 * 128 + 192) * 64 + 64, NEAR_CELL = 40;
  let X = null, G = null, Wd = null, NET = null, started = false, nonce = 0, dirty = false, plT = 0, plKey = '', plAt = -1e9, mineKey = '', baitWas = 0, myBait = null;
  const S = { k: -1, g: [], h: [], d: -1, b: [] }, gset = new Set(), bset = new Set(), pend = new Map(), takers = new Map();
  const subs = { gone: [], peer: [], placed: [] }, kinds = {}, limits = new Map(), seenPl = new Map(), guests = new Map();
  const now = () => Date.now() / 1000, pnow = () => performance.now();
  const others = () => { try { return NET && NET.live() ? NET.count() : 0; } catch (e) { return 0; } };
  const myId = () => { try { return NET ? NET.id() : null; } catch (e) { return null; } };
  const host = () => { try { return !!(NET && NET.isHost()); } catch (e) { return false; } };
  const okId = v => Number.isInteger(v) && v >= 0 && v < ID_MAX;
  const fin = (v, m) => typeof v === 'number' && isFinite(v) && Math.abs(v) < (m || 1e4);
  const peer = pid => { try { return NET.peers().get(pid) || null; } catch (e) { return null; } };
  const alive = pid => pid === myId() || !!peer(pid);   /* still in the room (I am not in my own list of peers) */
  const nameOf = pid => { const p = peer(pid); return p && typeof p.name === 'string' && p.name ? p.name : 'Someone'; };
  const fire = (k, ...a) => { for (const f of subs[k]) try { f(...a); } catch (e) { if (window.NNSafe && NNSafe.oops) NNSafe.oops(e, 'shared world'); else console.error(e); } };
  /* a seeded dice (mulberry32): the same numbers on every screen from the same seed */
  const rng = seed => { let a = (seed >>> 0) || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  /* at most n of one kind from one player in ms: the rest are dropped without a word */
  function allow(pid, kind, n, ms) { const key = pid + '|' + kind, t = pnow(); let L = limits.get(key); if (!L) limits.set(key, L = []); while (L.length && t - L[0] > ms) L.shift(); if (L.length >= n) return false; L.push(t); return true; }
  /* is that player standing (on the island) within r of a point? Unknown place = no */
  function peerNear(pid, x, z, r) { const p = peer(pid), st = p && p.state; return !!(st && st.a === 'island' && fin(st.x) && fin(st.z) && Math.hypot(st.x - x, st.z - z) < r); }
  function cellNear(pid, id) { let c = null; try { c = window.NNFinds && NNFinds.cellXZ ? NNFinds.cellXZ(id) : null; } catch (e) {} return !c || peerNear(pid, c[0], c[1], NEAR_CELL); }

  /* ---------------- the lists ---------------- */
  const has = (id, list) => (list === 'b' ? bset : gset).has(id);
  function add(id, list) { const set = list === 'b' ? bset : gset, arr = list === 'b' ? S.b : S.g, max = list === 'b' ? B_MAX : G_MAX; if (set.has(id)) return false; set.add(id); arr.push(id); while (arr.length > max) set.delete(arr.shift()); return true; }
  const holder = id => { const t = now(); for (const h of S.h) if (h[0] === id && t - h[2] < HOLD_S) return h[1]; return null; };
  function unhold(id, pid) { const n = S.h.length; S.h = S.h.filter(h => !(h[0] === id && (pid == null || h[1] === pid))); return S.h.length !== n; }
  function pruneHolds() { const t = now(), me = myId(), n = S.h.length; S.h = S.h.filter(h => t - h[2] < HOLD_S && (h[1] === me || !!peer(h[1]))); return S.h.length !== n; }
  const pack = () => ({ v: 1, k: S.k, g: S.g.slice(), h: S.h.map(h => h.slice()), d: S.d, b: S.b.slice() });
  function flush() { if (!dirty) return; dirty = false; if (host()) try { NET.share(pack()); } catch (e) {} }
  function push() { dirty = true; flush(); }   /* said at once, so the list and the answer to whoever asked leave in one message */
  /* the stock number (finds.js: the beaches are re-stocked twice in each part of the day) and the island day: a new one empties the list */
  function roll() {
    let k = 0, d = -1; try { k = window.NNFinds && NNFinds.stock ? NNFinds.stock() : 0; d = G && G.clock ? G.clock.day : -1; } catch (e) {}
    if (k && k !== S.k) { S.k = k; S.g = []; gset.clear(); S.h = []; takers.clear(); mineKey = '';
      const own = X.save && X.save.picked; if (own && own.k === k && Array.isArray(own.ids)) for (const id of own.ids) if (okId(id)) add(id, 'g');
      if (host() && others()) push(); }
    if (d >= 0 && d !== S.d) { S.d = d; S.b = []; bset.clear(); if (host() && others()) push(); }
  }
  /* what the host (or the last host) says: checked, then joined with what I know; nothing is ever un-taken within a stock */
  function readShared(o) {
    if (!o || typeof o !== 'object' || o.v !== 1 || !Number.isInteger(o.k) || !Array.isArray(o.g) || o.g.length > G_MAX) return null;
    const out = { k: o.k, g: o.g.filter(okId), d: Number.isInteger(o.d) ? o.d : -1, b: Array.isArray(o.b) ? o.b.slice(0, B_MAX).filter(okId) : [], h: [] };
    if (Array.isArray(o.h)) for (const h of o.h.slice(0, H_MAX)) if (Array.isArray(h) && okId(h[0]) && typeof h[1] === 'string' && h[1].length < 80 && fin(h[2], 1e11)) out.h.push([h[0], h[1], h[2]]);
    return out;
  }
  function onShared(raw) {
    roll(); const o = readShared(raw); if (!o) return; const fresh = [], freshB = [];
    if (o.k === S.k) { for (const id of o.g) if (add(id, 'g')) fresh.push(id); if (!host()) S.h = o.h; }
    if (o.d === S.d) for (const id of o.b) if (add(id, 'b')) freshB.push(id);
    remember(fresh);
    if (fresh.length || freshB.length) fire('gone', fresh, freshB);
    if (host() && (S.g.length > o.g.length || S.b.length > o.b.length)) push();   /* I know more than the last host told: say so */
    mineSoon();
  }
  /* what I saw go is written in my own save too (with my next save), so it is still gone for me if I come back alone */
  function remember(ids) { const p = X.save && X.save.picked; if (!p || p.k !== S.k || !Array.isArray(p.ids)) return; for (const id of ids) if (p.ids.length < G_MAX && !p.ids.includes(id)) p.ids.push(id); }
  /* things I took before anyone was here (or that the host has not heard of): told once to each host for each stock */
  let mineT = 0;
  function mineSoon() { if (!mineT) mineT = setTimeout(() => { mineT = 0; try { mine(); } catch (e) {} }, 1200); }
  function mine() {
    if (!started || host() || !others() || S.k < 0) return; const hid = NET.hostId(); if (!hid) return; const key = hid + '|' + S.k + '|' + S.d; if (key === mineKey) return;
    const sh = readShared(NET.shared()), known = new Set(sh && sh.k === S.k ? sh.g : []), knownB = new Set(sh && sh.d === S.d ? sh.b : []);
    const g = S.g.filter(id => !known.has(id)).slice(-MINE_MAX), b = S.b.filter(id => !knownB.has(id)).slice(-8); mineKey = key;
    if (g.length || b.length) NET.event('mn', { k: S.k, d: S.d, g, b });
  }

  /* ---------------- taking and holding ---------------- */
  /* take(id, cb, list): cb(true) = it is yours, cb(false) = somebody else had it first. list 'b' = a bottle. */
  function take(id, cb, list) {
    list = list === 'b' ? 'b' : 'g'; roll();
    if (!started || !okId(id)) { cb(true); return; }
    if (has(id, list)) { cb(false); return; }
    const h = list === 'g' ? holder(id) : null; if (h && h !== myId() && peer(h)) { cb(false); return; }
    if (!others() || host()) { add(id, list); unhold(id); takers.set(list + id, myId()); if (others()) { push(); NET.event('tr', { i: id, to: myId(), ok: 1, l: list === 'b' ? 1 : 0 }); } cb(true); return; }
    const n = ++nonce; pend.set(n, { id, cb, list, t: pnow() + WAIT }); NET.event('tk', { i: id, n, l: list === 'b' ? 1 : 0, k: list === 'b' ? S.d : S.k });
  }
  /* hold(id, cb): cb(true) = go ahead, cb(false) = somebody else is already at it */
  function hold(id, cb) {
    roll(); if (!started || !okId(id) || !others()) { cb(true); return; }
    if (has(id, 'g')) { cb(false); return; } const h = holder(id); if (h && h !== myId() && peer(h)) { cb(false); return; }
    if (host()) { unhold(id); S.h.push([id, myId(), now()]); push(); cb(true); return; }
    const n = ++nonce; pend.set(n, { id, cb, hold: 1, t: pnow() + WAIT }); NET.event('hd', { i: id, n, k: S.k });
  }
  function release(id) { if (!started || !okId(id)) return; const me = myId(); if (host()) { if (unhold(id, me) && others()) push(); } else { unhold(id, me); if (others()) NET.event('hx', { i: id }); } }
  const heldBy = id => { const h = holder(id); return h && h !== myId() && peer(h) ? nameOf(h) : null; };
  function answer(d) { if (!d || typeof d !== 'object' || !Number.isInteger(d.n)) return; const p = pend.get(d.n); if (!p || d.to !== myId()) return; pend.delete(d.n); if (d.ok && !p.hold) add(p.id, p.list); p.cb(!!d.ok, typeof d.by === 'string' && d.by !== myId() && peer(d.by) ? nameOf(d.by) : null); }

  /* ---------------- messages ---------------- */
  function onNet(kind, pid, d) {
    if (kind === 'shared') { onShared(d); return; }
    if (kind === 'host') { roll(); pruneHolds(); if (d === true) { const sh = readShared(NET.shared()); if (sh) onShared(sh); if (others()) push(); } else mineSoon(); return; }
    if (kind === 'away' || kind === 'back') { fire('peer', kind, pid); return; }
    if (kind === 'join' || kind === 'leave') { limits.forEach((v, k) => { if (k.indexOf(pid + '|') === 0) limits.delete(k); });
      if (kind === 'leave') { seenPl.delete(pid); if (guests.delete(pid)) fire('placed'); if (host() && pruneHolds()) push(); } else if (host() && (S.g.length || S.b.length || S.h.length)) push(); else mineSoon();
      fire('peer', kind, pid); return; }
    if (typeof pid !== 'string' || !peer(pid)) return;
    const o = d && typeof d === 'object' ? d : null;
    if (kind === 'tk') { if (!host() || !o || !okId(o.i) || !Number.isInteger(o.n) || !allow(pid, 'tk', 16, 10000)) return; roll();
      const list = o.l ? 'b' : 'g', same = o.k === (list === 'b' ? S.d : S.k); let ok = 1;
      if (same) { const h = list === 'g' ? holder(o.i) : null; if (has(o.i, list) || (h && h !== pid && alive(h)) || !cellNear(pid, o.i)) ok = 0; else { add(o.i, list); unhold(o.i); takers.set(list + o.i, pid); push(); } }   /* another stock than mine (the clock just turned for one of us): theirs to take, not mine to record */
      NET.event('tr', ok ? { i: o.i, n: o.n, to: pid, ok, l: o.l ? 1 : 0 } : { i: o.i, n: o.n, to: pid, ok, l: o.l ? 1 : 0, by: takers.get(list + o.i) || holder(o.i) || myId() }); return; }
    if (kind === 'tr') { if (!o) return; if (pid === NET.hostId() && okId(o.i)) { const who = o.ok ? o.to : o.by; if (typeof who === 'string' && who.length < 80) takers.set((o.l ? 'b' : 'g') + o.i, who); if (takers.size > 200) takers.delete(takers.keys().next().value); } if (pid === NET.hostId() || !NET.hostId()) answer(o); return; }
    if (kind === 'hd') { if (!host() || !o || !okId(o.i) || !Number.isInteger(o.n) || !allow(pid, 'hd', 10, 10000)) return; roll(); let ok = 1, by = null;
      if (o.k === S.k) { const h = holder(o.i); by = h; if (has(o.i, 'g') || (h && h !== pid && alive(h)) || !cellNear(pid, o.i)) ok = 0; else { unhold(o.i); S.h = S.h.filter(q => q[1] !== pid); S.h.push([o.i, pid, now()]); while (S.h.length > H_MAX) S.h.shift(); push(); } }
      NET.event('hr', ok ? { n: o.n, to: pid, ok } : { n: o.n, to: pid, ok, by: by || myId() }); return; }
    if (kind === 'hr') { if (o && (pid === NET.hostId() || !NET.hostId())) answer(o); return; }
    if (kind === 'hx') { if (host() && o && okId(o.i) && allow(pid, 'hx', 10, 10000) && unhold(o.i, pid)) push(); return; }
    if (kind === 'mn') { if (!host() || !o || !Array.isArray(o.g) || !Array.isArray(o.b) || !allow(pid, 'mn', 3, 60000)) return; roll(); let ch = false; const fresh = [], freshB = [];
      if (o.k === S.k) for (const id of o.g.slice(0, MINE_MAX)) if (okId(id) && add(id, 'g')) { fresh.push(id); ch = true; }
      if (o.d === S.d) for (const id of o.b.slice(0, 8)) if (okId(id) && add(id, 'b')) { freshB.push(id); ch = true; }
      if (ch) { remember(fresh); fire('gone', fresh, freshB); push(); } return; }
    const K = kinds[kind]; if (!K) return;   /* the cause channel: a registered kind, within its rate, passing its own check */
    if (!allow(pid, kind, K.n, K.ms)) return; let good = false; try { good = !K.check || !!K.check(d, pid, peer(pid)); } catch (e) {} if (!good) return;
    for (const f of K.fns) try { f(pid, d, peer(pid)); } catch (e) { if (window.NNSafe && NNSafe.oops) NNSafe.oops(e, 'shared world'); else console.error(e); }
  }

  /* ---------------- placed things: mine go out in my room info, theirs come in checked ---------------- */
  const r1 = v => Math.round(v * 10) / 10;
  function myPlaced() {
    const o = {}; let any = false;
    try { const W = window.NNWays, L = W && W.lantern && W.lantern(); if (L && G.clock && G.clock.part === 'night') { o.l = [r1(L.px), r1(L.pz), r1(L.x), r1(L.z)]; any = true; }
      const H = W && W.holes ? W.holes().filter(h => !h.guest && h.life > 2) : []; if (H.length) { o.h = H.slice(0, 2).map(h => [r1(h.x), r1(h.z), Math.round(h.until || now() + h.life)]); any = true; } } catch (e) {}
    try { const P = X.save.pots; if (Array.isArray(P) && P.length) { o.p = P.slice(0, 5).map(p => [r1(p.x), r1(p.z)]); any = true; } } catch (e) {}
    if (myBait && myBait.until > now() + 1) { o.b = [r1(myBait.x), r1(myBait.z), Math.round(myBait.until)]; any = true; }
    return any ? o : null;
  }
  function readPlaced(raw) {
    const o = {}, B = Wd && Wd.BOUNDS, inb = (x, z) => fin(x) && fin(z) && (!B || (x > B.x0 - 60 && x < B.x1 + 60 && z > B.z0 - 60 && z < B.z1 + 160)), t = now();
    if (!raw || typeof raw !== 'object') return o;
    if (Array.isArray(raw.l) && raw.l.length === 4 && inb(raw.l[0], raw.l[1]) && inb(raw.l[2], raw.l[3]) && Math.hypot(raw.l[0] - raw.l[2], raw.l[1] - raw.l[3]) < 9) o.l = { px: raw.l[0], pz: raw.l[1], x: raw.l[2], z: raw.l[3] };
    if (Array.isArray(raw.h)) o.h = raw.h.slice(0, 2).filter(h => Array.isArray(h) && inb(h[0], h[1]) && fin(h[2], 1e11) && h[2] > t && h[2] < t + 400).map(h => ({ x: h[0], z: h[1], until: h[2] }));
    if (Array.isArray(raw.p)) o.p = raw.p.slice(0, 5).filter(p => Array.isArray(p) && inb(p[0], p[1])).map(p => ({ x: p[0], z: p[1] }));
    if (Array.isArray(raw.b) && inb(raw.b[0], raw.b[1]) && fin(raw.b[2], 1e11) && raw.b[2] > t && raw.b[2] < t + 75) o.b = { x: raw.b[0], z: raw.b[1], until: raw.b[2] };
    return o;
  }
  function placedTick() {
    /* mine: only while somebody is there to see, and never more often than every 2.5 s */
    if (NET.countAll() > 0) { const o = myPlaced(), key = JSON.stringify(o); if (key !== plKey && pnow() - plAt > 2500) { plKey = key; plAt = pnow(); NET.setPlaced(o); } }
    else if (plKey && plKey !== 'null') { plKey = 'null'; NET.setPlaced(null); }
    /* theirs */
    let ch = false; for (const [pid, p] of NET.peers()) { if (seenPl.get(pid) === p.pl) continue; seenPl.set(pid, p.pl); guests.set(pid, readPlaced(p.pl)); ch = true; }
    for (const pid of Array.from(guests.keys())) if (!peer(pid)) { guests.delete(pid); seenPl.delete(pid); ch = true; }
    const t = now(); for (const o of guests.values()) { if (o.h && o.h.some(h => h.until <= t)) { o.h = o.h.filter(h => h.until > t); ch = true; } if (o.b && o.b.until <= t) { o.b = null; ch = true; } }
    if (ch) fire('placed');
  }
  /* everything family have standing on the island, as [{ pid, name, pal, l, h, p, b }] */
  function placed() { const out = []; for (const [pid, o] of guests) { const p = peer(pid); if (p) out.push({ pid, name: nameOf(pid), pal: p.pal || null, l: o.l || null, h: o.h || [], p: o.p || [], b: o.b || null }); } return out; }

  /* ---------------- bait on the water: the scatter and the ripples, mine and theirs ---------------- */
  const baits = new Map(); let crumbMat = null;
  function baitShow(key, b) {
    let v = baits.get(key); if (v && Math.hypot(v.x - b.x, v.z - b.z) < .3) { v.until = b.until; return; } if (v) baitDrop(key);
    const w = Wd.waterAt(b.x, b.z); if (!w) return; const T = window.THREE, r = rng(Math.round(b.x * 31 + b.z * 17) + 5), n = 14, pos = new Float32Array(n * 3), at = [];
    for (let i = 0; i < n; i++) { const a = r() * 6.283, d = .4 + r() * 2.3; at.push([b.x + Math.cos(a) * d, b.z + Math.sin(a) * d, r() * 6.283]); pos[i * 3] = at[i][0]; pos[i * 3 + 1] = w.y + .05; pos[i * 3 + 2] = at[i][1]; }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3));
    crumbMat = crumbMat || new T.PointsMaterial({ color: '#f3dfae', size: .17, transparent: true, opacity: .95, depthWrite: false });
    const m = new T.Points(g, crumbMat.clone()); m.frustumCulled = false; m.renderOrder = 3; X.island.add(m);
    v = { x: b.x, z: b.z, y: w.y, until: b.until, m, at, t: 0, next: 0, burst: 4, r }; baits.set(key, v);
  }
  function baitDrop(key) { const v = baits.get(key); if (!v) return; baits.delete(key); X.island.remove(v.m); v.m.geometry.dispose(); v.m.material.dispose(); }
  function baitTick(dt) {
    /* my own scatter: game.js sets G.baitT to 60 when bait goes on the water (it is not mine to change, so I watch for the jump) */
    const bt = G.baitT || 0; if (bt > baitWas + .5 && G.area === 'island') { let tg = null; try { tg = G.fish && G.fish.tg ? G.fish.tg : X.castTarget(); } catch (e) {} if (tg && fin(tg.x) && fin(tg.z)) { myBait = { x: tg.x, z: tg.z, until: now() + bt }; plAt = -1e9; } } baitWas = bt;
    if (myBait && (myBait.until <= now() || !(bt > 0))) myBait = null;
    const want = new Map(); if (myBait) want.set('me', myBait); for (const [pid, o] of guests) if (o.b) want.set(pid, o.b);
    for (const key of Array.from(baits.keys())) if (!want.has(key)) baitDrop(key);
    if (G.area !== 'island') return;
    for (const [key, b] of want) { if (Math.hypot(b.x - G.px, b.z - G.pz) < 70) baitShow(key, b); else baitDrop(key); }
    const t = now();
    for (const v of baits.values()) { v.t += dt; const left = v.until - t, a = v.m.geometry.attributes.position; v.m.material.opacity = Math.max(0, Math.min(.95, left / 6));
      for (let i = 0; i < v.at.length; i++) a.setY(i, v.y + .05 + Math.sin(v.t * 2.1 + v.at[i][2]) * .025); a.needsUpdate = true;
      if ((v.next -= dt) <= 0 && left > 1) { v.next = v.burst > 0 ? .28 : 2.2 + v.r() * 1.6; if (v.burst > 0) v.burst--; const p = v.at[Math.floor(v.r() * v.at.length)]; try { X.surfaceRing(p[0], v.y, p[1], v.burst > 0 ? .9 : .6); } catch (e) {} } }
  }

  /* ---------------- poses and who is where ---------------- */
  const POSES = { fly: 1, cut: 1, jig: 1, kn: 1, cu: 1 };
  function myPose() { try { const tp = window.NNFinds && NNFinds.tp && NNFinds.tp.now && NNFinds.tp.now(); if (tp) return tp.S && tp.S.kind === 'line' ? 'kn' : 'cu'; const w = window.NNWays && NNWays.pose ? NNWays.pose() : ''; return POSES[w] ? w : ''; } catch (e) { return ''; } }
  /* is a family member at that spot in that pose? Their name, or null. before = only those whose id sorts before mine (a tie-break for two starting at the same instant) */
  function busyAt(x, z, pose, r, before) { const me = myId(); try { for (const [pid, p] of NET.peers()) { const st = p.state; if (p.away || !st || st.a !== 'island' || st.po !== pose || (before && !(pid < me))) continue; if (Math.hypot(st.x - x, st.z - z) < (r || 2.6)) return nameOf(pid); } } catch (e) {} return null; }

  const NNShared = window.NNShared = {
    ON, ready: () => started && ON, others, myId, isHost: host, now, rng, nameOf, peerNear, busyAt, placed, POSES,
    has, take, hold, release, heldBy, stock: () => S.k,
    /* who took a thing (their name), if the host said so a moment ago */
    takenBy(id, list) { const pid = takers.get((list === 'b' ? 'b' : 'g') + id); return pid && pid !== myId() ? nameOf(pid) : null; },
    /* fn(ids, bottleIds): things that have just gone from the island because somebody else took them */
    onGone(fn) { subs.gone.push(fn); }, onPeer(fn) { subs.peer.push(fn); }, onPlaced(fn) { subs.placed.push(fn); },
    /* the cause channel. def(kind, check(data, pid, peer), n, ms): a kind of message others may send me, at most n in ms from
       one player, accepted only when check says so; on(kind, fn(pid, data, peer)); send(kind, data) (nothing when alone). */
    def(kind, check, n, ms) { kinds[kind] = kinds[kind] || { fns: [] }; kinds[kind].check = check || null; kinds[kind].n = n || 8; kinds[kind].ms = ms || 10000; },
    on(kind, fn) { if (!kinds[kind]) NNShared.def(kind); kinds[kind].fns.push(fn); },
    send(kind, data) { if (!started || !others()) return false; try { NET.event(kind, data); } catch (e) { return false; } return true; },
    /* who takes over what a leaver owned: the lowest id among everyone still here (me included) */
    heir() { let h = myId(); try { for (const [pid, p] of NET.peers()) if (!p.away && (h == null || pid < h)) h = pid; } catch (e) {} return h; },
    init(x) {
      if (!ON) return;
      X = x; G = X.G; Wd = X.Wd; NET = X.NET || window.NNNet; if (!NET || !NET.on || !NET.isHost || !NET.share) return;
      NET.on(onNet); started = true;
      X.addMod('state', st => { const po = myPose(); if (po) st.po = po; try { const bu = window.NNFinds && NNFinds.bugState ? NNFinds.bugState() : null; if (bu) st.bu = bu; } catch (e) {} });
      X.hooks.update.push(dt => { baitTick(dt); flush(); });
      /* the housekeeping runs on a timer of its own, not on the picture: a host who is still on the title screen, or whose
         phone draws slowly, must still keep the list and answer for it */
      setInterval(() => { try {
        roll(); flush();
        const t = pnow(); for (const [n, p] of pend) if (t > p.t) { pend.delete(n); if (!p.hold) add(p.id, p.list); p.cb(true); }   /* no answer: the host has gone quiet, and nobody should lose a shell to that */
        if ((plT -= .25) <= 0) { plT = .5; placedTick(); if (host() && pruneHolds()) push(); }
      } catch (e) { if (window.NNSafe && NNSafe.oops) NNSafe.oops(e, 'shared world'); } }, 250);
    },
    dbg: () => ({ S, pend, guests, baits, takers, limits, kinds, host: host(), others: others(), id: myId() })
  };
})();
