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
  const mnSeen = new Set(), subs = { gone: [], peer: [], placed: [] }, kinds = {}, limits = new Map(), seenPl = new Map(), guests = new Map();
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
      if (same) { const h = list === 'g' ? holder(o.i) : null; if (has(o.i, list) || (h && h !== pid && alive(h)) || !cellNear(pid, o.i)) ok = 0; else { add(o.i, list); unhold(o.i); takers.set(list + o.i, pid); push(); if (list === 'g') remember([o.i]); fire('gone', list === 'g' ? [o.i] : [], list === 'b' ? [o.i] : []); } }   /* another stock than mine (the clock just turned for one of us): theirs to take, not mine to record */
      NET.event('tr', ok ? { i: o.i, n: o.n, to: pid, ok, l: o.l ? 1 : 0 } : { i: o.i, n: o.n, to: pid, ok, l: o.l ? 1 : 0, by: takers.get(list + o.i) || holder(o.i) || myId() }); return; }
    if (kind === 'tr') { if (!o) return; if (pid === NET.hostId() && okId(o.i)) { const who = o.ok ? o.to : o.by; if (typeof who === 'string' && who.length < 80) takers.set((o.l ? 'b' : 'g') + o.i, who); if (takers.size > 200) takers.delete(takers.keys().next().value); } if (pid === NET.hostId() || !NET.hostId()) answer(o); return; }
    if (kind === 'hd') { if (!host() || !o || !okId(o.i) || !Number.isInteger(o.n) || !allow(pid, 'hd', 10, 10000)) return; roll(); let ok = 1, by = null;
      if (o.k === S.k) { const h = holder(o.i); by = h; if (has(o.i, 'g') || (h && h !== pid && alive(h)) || !cellNear(pid, o.i)) ok = 0; else { unhold(o.i); S.h = S.h.filter(q => q[1] !== pid); S.h.push([o.i, pid, now()]); while (S.h.length > H_MAX) S.h.shift(); push(); } }
      NET.event('hr', ok ? { n: o.n, to: pid, ok } : { n: o.n, to: pid, ok, by: by || myId() }); return; }
    if (kind === 'hr') { if (o && (pid === NET.hostId() || !NET.hostId())) answer(o); return; }
    if (kind === 'hx') { if (host() && o && okId(o.i) && allow(pid, 'hx', 10, 10000) && unhold(o.i, pid)) push(); return; }
    if (kind === 'mn') { if (!host() || !o || !Array.isArray(o.g) || !Array.isArray(o.b) || !allow(pid, 'mn', 3, 60000)) return; roll(); let ch = false; const fresh = [], freshB = [];
      { const once = pid + '|' + S.k + '|' + S.d; if (mnSeen.has(once)) return; mnSeen.add(once); if (mnSeen.size > 200) mnSeen.clear(); }   /* once from each player for each stock: it is only for what they took before we met */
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

  /* ---------------- shared fish shadows: everyone sees the same fish, first to hook it gets it ----------------
     A shadow belongs to the player whose game made it (their walking, bait, lantern, fly or a fish run: their rod, luck
     and weather decided what it is). That player is its JUDGE. Once anybody else is on the island, each of my ordinary
     shadows is entered in `fish` and told to family ONCE, as a cause: kind, golden or not, place, heading, speed, a seed
     and the moment (`fb`, several in one message). From then on every screen plays out the same wander from that seed in
     fixed tenth-of-a-second steps (stepFish: the same sums as the game's own wander), so no positions are ever sent.
     The judge repeats its whole list every F_RESYNC seconds (one message), which also mends any drift and tells a
     newcomer; it is sent at once when somebody arrives or comes back.
     Each screen draws a fish only when it is near enough (a VIEW: an ordinary game shadow with `sid` and `sw`), so the
     game's own casting, nibbling, hooking and fighting work on it untouched.
       HOOK   the first hook to reach the judge wins (`fh` -> the judge's `fx hook by`, which is the answer and the news
              in one). The fight starts at once on the hooker's screen; a hooker who was second sees it dart away with a
              kind line and the float stays in the water. No answer in WAIT ms = the judge has gone: it is yours.
       FLOAT  a fish nibbling at my float is named in my position state (`ft`), so family see it swim to my float
              instead of wandering on. It is still anybody's until it is hooked.
       SCARE  a runner's own game decides its fish bolt (as before); that is told once (`fs`): a common fish is gone
              for everyone, a rare one hides and is back at its spot RUN.back seconds later for everyone.
       AWAY   a fish that swam off from somebody's float, or a missed bite, is gone for everyone (`fx flee`).
       LIFE   judged by the judge with EVERY player in mind: it does not time out while anyone is within 14 of a rare
              one, and it is only let go when nobody at all is within 48 (95 for a rare one). So a fish whose finder
              walks away stays for the player standing beside it.
       LEAVE  when a judge leaves or locks their phone, the lowest id still here adopts its fish (and says so with a
              full list); anything whose judge stays silent for 8 s fades quietly. Nothing can hang.
     Stay personal: the one that got away, tagged fish, a sign's surprises, ice-hole fish, Open Sea shapes, the Big One
     (its own shared rules). A fish that needs a better rod than mine is shown but will not take my bait (`noBite`).
     Untrusted: a known fish that is out now on the shared clock, in its own water, near its sender, caps per player
     and in all, rates per kind; only a judge may move, end or award its fish; nothing is ever put in a bag except by
     my own hook and fight. */
  const H = .1, F_NEAR = [42, 88], F_OWN = 10, F_ALL = 28, F_RESYNC = 45, F_LOST = 8, KEY_RX = /^[a-z0-9]{1,8}\.\d{1,6}$/;
  const fish = new Map(), claims = new Map(), ended = new Map(), offs = new Map(); let calmUntil = 0, metAt = 0, fishN = Math.floor(Math.random() * 9000) * 10, fbQ = [], fullAt = 0, hadFish = false, forceGold = null, hidAt = 0;
  const h36 = t => { let h = 7; for (let i = 0; i < t.length; i++) h = Math.imul(h, 31) + t.charCodeAt(i) | 0; return (h >>> 0).toString(36); };
  /* a fish's key starts with its maker's mark, so anyone can tell whether a message about it comes from its maker; makerHere = that player is still on the island */
  const madeBy = (key, pid) => !!pid && key.slice(0, key.indexOf('.')) === h36(pid);
  function makerHere(key) { if (madeBy(key, myId())) return true; try { for (const pid of NET.peers().keys()) if (madeBy(key, pid)) return true; } catch (err) {} return false; }
  const FL = () => window.NN_FISH || [], isRare = e => e.f.rarity >= 3, $ = id => document.getElementById(id);
  const shareable = v => !!v.f && v.state === 'swim' && !v.sid && !v.sign && !v.grudge && !v.tag && !v.cm && !v.hard && !v.onLand && !v.ice && !v.deep && !v.noShare && v.f.id !== X.BIG_ID && v.water !== 'open' && v.water === v.f.water;
  const outNow = f => { const c = G.clock; return !!c && f.seasons.includes(c.season) && (f.parts === 'any' || f.parts.includes(c.part)) && (!f.weather || f.weather.includes(c.weather)); };
  /* one tenth of a second of wander: the game's own sums (a little turn, home to its patch, keep to its own water), with the dice from the seed */
  function stepFish(e) {
    let a = e.a | 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; e.a = a; const r = ((t ^ t >>> 14) >>> 0) / 4294967296;
    e.dir += (r - .5) * .1;
    if (Math.hypot(e.x - e.ox, e.z - e.oz) > e.roam) e.dir += X.angTo(e.dir, Math.atan2(e.oz - e.z, e.ox - e.x)) * Math.min(1, H * 1.6);
    const c = Math.cos(e.dir), sn = Math.sin(e.dir), nx = e.x + c * e.sp * H, nz = e.z + sn * e.sp * H, look = Wd.waterAt(e.x + c * 1.1, e.z + sn * 1.1), w = Wd.waterAt(nx, nz);
    if (look && look.type === e.water && look.depth > .4 && w) { e.x = nx; e.z = nz; e.wy = w.y; } else e.dir += H * 3.2;
  }
  /* bring a fish up to the moment t (at most 24 s of it at a time: a long catch-up is spread over a few calls); true = it is up to date */
  function advance(e, t) { if (e.T > t) return true; const n = Math.floor((t - e.T) / H), m = Math.min(n, 240); for (let i = 0; i < m; i++) stepFish(e); e.T += m * H; return n <= 240; }
  /* game.js calls this each frame for a view that is swimming */
  function swim(v, dt) {
    const e = fish.get(v.sid); if (!e) { v.sw = null; v.sid = null; v.noShare = 1; if (v.life > 1e6) v.life = 1.4; return; }
    const t = now(), ok = advance(e, t), B = e.eng;
    if (B) { const dx = B[0] - v.x, dz = B[2] - v.z, d = Math.hypot(dx, dz); v.dir = Math.atan2(dz, dx); if (d > .8) { v.x += dx / d * dt * 1.1; v.z += dz / d * dt * 1.1; } return; }   /* it is nibbling at a family member's float */
    const fr = e.T > t ? 0 : Math.min(H, t - e.T), tx = e.x + Math.cos(e.dir) * e.sp * fr, tz = e.z + Math.sin(e.dir) * e.sp * fr;
    if (Math.hypot(tx - v.x, tz - v.z) > 7) { v.x = tx; v.z = tz; } else { const k = Math.min(1, dt * 6); v.x += (tx - v.x) * k; v.z += (tz - v.z) * k; }
    v.dir = e.dir; v.wy = e.wy; if (!ok) v.a = 0;
    if ((v.rise -= dt) < 0) { v.rise = 7 + Math.random() * 14; try { X.surfaceRing(v.x, v.wy, v.z, .8 + (X.SIZE[v.f.shadow - 1] || 1) * .5); } catch (err) {} }
  }
  const packFish = e => [e.key, e.fi, e.gold ? 1 : 0, e.x, e.z, e.dir, e.sp, e.a, e.T, e.ox, e.oz, e.roam, e.lan ? 1 : 0, Math.round(Math.max(0, Math.min(700, e.life)))];
  function readFish(a, pid, off) {
    if (!Array.isArray(a) || a.length !== 14 || typeof a[0] !== 'string' || !KEY_RX.test(a[0]) || !Number.isInteger(a[1])) return null; const f = FL()[a[1]];
    if (!f || f.id === X.BIG_ID || f.water === 'open' || !outNow(f)) return null;
    for (let i = 3; i < 14; i++) if (!fin(a[i], i === 7 ? 3e9 : i === 8 ? 1e11 : 1e4)) return null;
    if (a[6] < .2 || a[6] > 1.2 || a[11] < 1 || a[11] > 8 || a[13] < 0 || a[13] > 700 || Math.hypot(a[3] - a[9], a[4] - a[10]) > 16) return null;
    const w = Wd.waterAt(a[9], a[10]), w2 = Wd.waterAt(a[3], a[4]); if (!w || w.type !== f.water || !w2 || !peerNear(pid, a[9], a[10], 125)) return null;
    const t = now(); let T = a[8] + off; if (T > t + 20 || T < t - 30) T = t;
    return { key: a[0], fi: a[1], f, gold: !!a[2], water: f.water, x: a[3], z: a[4], dir: a[5], wy: w2.y, sp: a[6], a: a[7] | 0, T, ox: a[9], oz: a[10], roam: a[11], lan: a[12] ? 1 : 0, life: a[13] };
  }
  const fishOf = pid => { let n = 0, big = 0; for (const e of fish.values()) if (e.j === pid) { n++; if (e.f.rarity >= 4) big++; } return [n, big]; };
  /* one of my own shadows becomes a shared fish (its own life is kept here; the view's is set aside so the game never times it out itself) */
  function adopt(v) {
    const fi = FL().indexOf(v.f); if (fi < 0) return; const e = { key: h36(myId() || 'me') + '.' + (++fishN), j: myId(), fi, f: v.f, gold: !!v.gold, water: v.water, x: v.x, z: v.z, dir: v.dir, wy: v.wy, sp: v.sp, a: (Math.random() * 4294967296) | 0, T: now(), ox: v.ox, oz: v.oz, roam: X.CALM ? X.CALM.roam : 5, lan: v.lan ? 1 : 0, life: Math.min(700, v.life), view: v, last: 'swim', born: now() };
    if (v.lan) try { const L = window.NNWays && NNWays.lanAt && NNWays.lanAt(); if (L) { e.ox = L.x; e.oz = L.z; e.roam = 2.6; } } catch (err) {}   /* a lantern's fish keeps to the pool of light */
    v.life = 1e9; v.sid = e.key; v.sw = swim; fish.set(e.key, e); fbQ.push(e);
  }
  function makeView(e) {
    let v = null; forceGold = e.gold; try { v = X.makeShadow(e.x, e.z, { type: e.water, y: e.wy }, e.f); } catch (err) { v = null; } forceGold = null; if (!v) return;
    v.life = 1e9; v.sid = e.key; v.sw = swim; v.dir = v.face = e.dir; v.sp = e.sp; v.ox = e.ox; v.oz = e.oz; if (e.lan) v.lan = 1; if (e.f.rod > X.save.rod) v.noBite = 1;   /* it wants a better rod than mine: seen, never hooked */
    G.shadows.push(v); e.view = v; e.last = 'swim';
  }
  /* my fight or my nibbling fish is over because somebody else has it: it darts off, the float stays in the water */
  function letGo(v, msg) {
    if (!v) return; const F = G.fish; v.sw = null; v.sid = null; v.noShare = 1;
    if (F && F.target === v) { if (F.state === 'reel') { try { X.AU.reel(false); } catch (err) {} const el = $('reel'); if (el) el.classList.remove('on', 'tell', 'surge', 'slack', 'tired', 'hot'); } F.target = null; F.plan = null; F.state = 'wait'; F.wait = 0; F.idle = 0; if (msg) { try { X.AU.sfx('escape'); } catch (err) {} X.toast(msg, 3400); } }
    if (G.shadows.indexOf(v) >= 0) { try { X.surfaceRing(v.x, v.wy, v.z, 1.2); } catch (err) {} v.state = 'flee'; v.dart = 1; v.tm = 0; v.dir = Math.random() * 6.28; }
  }
  function endFish(e, why, tell) {
    if (!fish.delete(e.key)) return; claims.delete(e.key); if (e.j === myId()) { ended.set(e.key, {}); if (ended.size > 80) ended.delete(ended.keys().next().value); }
    const v = e.view; e.view = null; if (v && G.shadows.indexOf(v) >= 0 && v.state === 'swim') { v.sw = null; v.sid = null; v.noShare = 1; v.life = 1.4; }   /* it fades where it is */
    if (tell && others()) NET.event('fx', { i: e.key, k: why });
  }
  /* it is hooked (by = who): gone from the list for everyone; told by its judge, or by the hooker when the judge has gone silent */
  function hooked(e, by, q) {
    fish.delete(e.key); claims.delete(e.key); ended.set(e.key, { by, x: r1(e.x), z: r1(e.z) }); if (ended.size > 80) ended.delete(ended.keys().next().value); const v = e.view; e.view = null;
    if (others()) NET.event('fx', { i: e.key, k: 'hook', by, q: q | 0, x: r1(e.x), z: r1(e.z) });
    if (by !== myId()) { try { X.spentAdd(e.x, e.z); } catch (err) {} letGo(v, `${nameOf(by)} hooked it a moment before you. It darted away; another will come.`); }
  }
  function dropAllFish() { for (const e of Array.from(fish.values())) { const v = e.view; fish.delete(e.key); if (v && G.shadows.indexOf(v) >= 0 && v.state === 'swim') { try { X.removeShadow(v); } catch (err) {} } else if (v) { v.sw = null; v.sid = null; v.noShare = 1; } } claims.clear(); }
  function fishFrame() {
    if (G.area !== 'island' || !NET.countAll()) { metAt = 0; return; }
    if (!metAt) { metAt = pnow(); calmUntil = metAt + 4000; }
    let mine = 0; for (const e of fish.values()) if (e.j === myId()) mine++;
    for (const v of G.shadows) if (!v.sid && mine < F_OWN && shareable(v)) { adopt(v); mine++; }
  }
  function fishTick() {
    if (!G.clock || (!fish.size && !fbQ.length && !claims.size)) { hadFish = false; return; }
    const t = now(), me = myId(), on = G.area === 'island', eng = new Map(); let P = null; try { P = NET.peers(); } catch (err) { return; }
    for (const p of P.values()) { const st = p.state; if (!p.away && st && st.a === 'island' && typeof st.ft === 'string' && st.ft.length < 20 && Array.isArray(st.b) && fin(st.b[0]) && fin(st.b[2])) eng.set(st.ft, st.b); }
    const heirMe = NNShared.heir() === me;
    for (const e of Array.from(fish.values())) {
      if (e.view) { if (G.shadows.indexOf(e.view) < 0) { const was = e.last; e.view = null; if (was === 'flee') { endFish(e, 'flee', true); continue; } } else e.last = e.view.state; }   /* it swam off from my float for good: gone for everyone */
      const b = eng.get(e.key); e.eng = b && Math.hypot(b[0] - e.x, b[2] - e.z) < 9 ? b : null;
      const dMe = on ? Math.hypot(e.ox - G.px, e.oz - G.pz) : 1e9, R = isRare(e);
      if (e.j === me && !madeBy(e.key, me)) { let mk = null; for (const [pid, p] of P) if (!p.away && madeBy(e.key, pid)) mk = pid; if (mk) e.j = mk; }   /* I adopted it, and its maker is here after all: it is theirs to judge */
      if (e.j !== me && !alive(e.j)) { if (heirMe && (e.lost || 0) >= 2) { e.j = me; e.life = Math.min(e.life, R ? 300 : 60); fullAt = 0; } else if ((e.lost = (e.lost || 0) + .25) > F_LOST) { endFish(e, 'gone', false); continue; } } else e.lost = 0;   /* a judge gone for two seconds: the next in line adopts (not at once: a blink in the connection is not a goodbye) */
      if (e.j === me) { let near = dMe; for (const p of P.values()) { const st = p.state; if (!p.away && st && st.a === 'island' && fin(st.x) && fin(st.z)) near = Math.min(near, Math.hypot(st.x - e.ox, st.z - e.oz)); }
        if (!(R && near < 14)) e.life -= .25; if (near > (R ? 95 : 48) || e.life <= 0) { endFish(e, 'gone', true); continue; } }
      else if (t - (e.seen || e.born || t) > F_RESYNC * 2.6) { endFish(e, 'gone', false); continue; }   /* its judge has not listed it for a long while: it is no longer there */
      let iced = false; try { iced = (e.water === 'pond' || e.water === 'lake') && !!(window.NNWays && NNWays.frozen && NNWays.frozen()); } catch (err) {}
      if (!e.view && on && !iced && e.T <= t + .3 && dMe < F_NEAR[R ? 1 : 0] && advance(e, t)) makeView(e);
    }
    for (const [key, c] of claims) if (pnow() - c.t > WAIT) { const e = fish.get(key);   /* no answer. The judge has gone: the fish is mine, and I say so. The judge is still here: ask once more; silent again, the fish is let go (never two catches of one fish) */
      if (e && !alive(e.j)) { claims.delete(key); hooked(e, me, c.q); } else if (!c.again) { c.again = 1; c.t = pnow(); NET.event('fh', { i: key, q: c.q }); } else { claims.delete(key); if (e) fish.delete(key); letGo(c.v, 'It slipped the hook and swam off.'); } }
    const any = others() > 0;
    if (fbQ.length) { const L = fbQ.filter(e => fish.has(e.key)).slice(0, 12); fbQ = []; if (any && L.length) { for (const e of L) advance(e, t); NET.event('fb', { t, L: L.map(packFish) }); } }
    if (any && t - fullAt > F_RESYNC) { fullAt = t; const L = []; for (const e of fish.values()) if (e.j === me && L.length < 12) { advance(e, t); L.push(packFish(e)); } if (L.length || hadFish) NET.event('fb', { t, L, all: 1 }); hadFish = L.length > 0; }
    /* a fish that wants a better rod than mine is sitting by my float: say why nothing happens, once */
    { const F = G.fish; if (F && F.state === 'wait' && F.wait > 2.5 && X.once) for (const v of G.shadows) if (v.noBite && v.state === 'swim' && Math.hypot(v.x - F.tg.x, v.z - F.tg.z) < 3.4) { X.once('shrod', 'That fish wants a stronger rod than yours, so it will not take your bait. Whoever found it can catch it.', 5200); break; } }
  }
  function fishInit() {
    X.addMod('gold', v => forceGold == null ? v : forceGold ? 1 : 0);
    /* just arrived among family (or somebody just arrived by me): no new fish of my own for a few seconds, until I have been told what is already swimming here (otherwise every arrival adds a fish and the water crowds) */
    X.addMod('cap', v => NET.countAll() > 0 && pnow() < calmUntil ? 0 : v);
    X.addMod('state', st => { const F = G.fish, v = F && F.target; if (v && v.sid && fish.has(v.sid) && (F.state === 'approach' || F.state === 'nibble' || F.state === 'bite')) st.ft = v.sid; });
    X.on('hooked', v => { if (!v || !v.sid) return; const key = v.sid, e = fish.get(key), me = myId(); v.sw = null; v.sid = null; v.noShare = 1; v.life = 90;
      if (!e) { if (ended.has(key) || others()) letGo(v, 'Somebody hooked it a moment before you. It darted away; another will come.'); return; }
      if (!NET.countAll()) { fish.delete(key); return; }   /* truly alone now: it is simply mine */
      { const jp = peer(e.j); if (e.j !== me && (!jp || jp.away) && NNShared.heir() === me) e.j = me; }   /* its judge has left or locked their phone and I am next in line: I judge it */
      e.view = null; if (e.j === me) { hooked(e, me, 0); return; }
      const q = 1 + Math.floor(Math.random() * 1e6); claims.set(key, { q, t: pnow(), v }); NET.event('fh', { i: key, q }); });
    X.on('scared', v => { if (!v || !v.sid) return; const e = fish.get(v.sid); if (!e) return;
      if (v.state === 'hide') { e.x = fin(v.hx) ? v.hx : e.x; e.z = fin(v.hz) ? v.hz : e.z; e.T = now() + (X.RUN ? X.RUN.back : 16); e.a = (Math.random() * 4294967296) | 0; e.dir = Math.random() * 6.28; if (others()) NET.event('fs', { i: e.key, h: [e.x, e.z, e.a, e.dir] }); }
      else { v.sw = null; v.sid = null; v.noShare = 1; e.view = null; fish.delete(e.key); claims.delete(e.key); if (e.j === myId()) ended.set(e.key, {}); if (others()) NET.event('fs', { i: e.key }); } });
    const okKey = d => !!d && typeof d.i === 'string' && KEY_RX.test(d.i);
    NNShared.def('fb', d => !!d && fin(d.t, 1e11) && Array.isArray(d.L) && d.L.length <= 12, 12, 10000);
    NNShared.on('fb', (pid, d) => { const t = now(); let off = t - d.t; const was = offs.get(pid); if (was != null && Math.abs(was - off) < 30) off = Math.min(was, off); offs.set(pid, off);   /* their clock against mine (the smallest gap seen is the truest: it has the least travelling time in it) */
      const seen = new Set(), me = myId();
      for (const a of d.L) { const r = readFish(a, pid, off); if (!r) continue; seen.add(r.key); const e = fish.get(r.key);
        if (e) { if (!madeBy(r.key, pid) && e.j !== pid && alive(e.j)) continue; e.j = pid; e.lost = 0; e.seen = t; if (e.T <= t + .3 || r.T > t) { e.x = r.x; e.z = r.z; e.dir = r.dir; e.a = r.a; e.T = r.T; e.wy = r.wy; } e.ox = r.ox; e.oz = r.oz; e.roam = r.roam; e.sp = r.sp; e.life = r.life; continue; }   /* only its judge (or whoever adopts it once the judge has gone) may move a fish I know */
        if (!madeBy(r.key, pid) && makerHere(r.key)) continue;   /* while its maker is here, only its maker may tell me of a fish I do not know */
        const n = fishOf(pid); if (n[0] >= F_OWN || fish.size >= F_ALL || (r.f.rarity >= 4 && n[1] >= 2) || ended.has(r.key)) continue;
        r.j = pid; r.view = null; r.last = 'swim'; r.born = r.seen = t; fish.set(r.key, r); }
      if (d.all) for (const e of Array.from(fish.values())) if ((e.j === pid || madeBy(e.key, pid)) && !madeBy(e.key, me) && !seen.has(e.key) && t - (e.born || 0) > 3) endFish(e, 'gone', false); });
    NNShared.def('fh', d => okKey(d) && Number.isInteger(d.q), 8, 10000);
    NNShared.on('fh', (pid, d) => { const e = fish.get(d.i), me = myId(); if (!e) { const w = ended.get(d.i); if (w && w.by === pid) NET.event('fx', { i: d.i, k: 'hook', by: pid, q: d.q, x: w.x, z: w.z }); else if (w) NET.event('fy', { to: pid, i: d.i, q: d.q }); return; } if (e.j !== me) return;   /* asked again about a fish that is already theirs: say so again */
      if (e.taken || !peerNear(pid, e.x, e.z, 45)) { NET.event('fy', { to: pid, i: d.i, q: d.q }); return; } e.taken = pid; hooked(e, pid, d.q); });
    NNShared.def('fy', d => okKey(d) && Number.isInteger(d.q) && typeof d.to === 'string', 8, 10000);
    NNShared.on('fy', (pid, d) => { const c = claims.get(d.i); if (d.to !== myId() || !c || c.q !== d.q) return; claims.delete(d.i); const e = fish.get(d.i); if (e) { if (e.j !== pid && alive(e.j)) { claims.set(d.i, c); return; } fish.delete(d.i); } letGo(c.v, 'Somebody hooked it a moment before you. It darted away; another will come.'); });
    NNShared.def('fx', d => okKey(d) && (d.k === 'hook' || d.k === 'flee' || d.k === 'gone'), 24, 10000);
    NNShared.on('fx', (pid, d) => { const e = fish.get(d.i), me = myId(), c = claims.get(d.i); if (!e) return; const judge = pid === e.j || madeBy(d.i, pid);
      if (d.k === 'gone') { if (judge) endFish(e, 'gone', false); return; }
      if (d.k === 'flee') { if (!judge && !peerNear(pid, e.x, e.z, 30)) return; const v = e.view; fish.delete(d.i); claims.delete(d.i); e.view = null; letGo(v || (c && c.v), c ? 'It slipped the hook and swam off.' : ''); return; }
      if (typeof d.by !== 'string' || !(judge || (d.by === pid && !alive(e.j) && peerNear(pid, e.x, e.z, 45)))) return;
      if (d.by === me) { if (c && c.q === d.q) { claims.delete(d.i); fish.delete(d.i); } return; }   /* it is mine: the fight I already started goes on */
      if (!alive(d.by)) return; const v = e.view || (c && c.v); fish.delete(d.i); claims.delete(d.i); e.view = null; try { X.spentAdd(e.x, e.z); } catch (err) {}
      letGo(v, `${nameOf(d.by)} hooked it a moment before you. It darted away; another will come.`); });
    NNShared.def('fs', d => okKey(d) && (d.h === undefined || (Array.isArray(d.h) && d.h.length === 4 && fin(d.h[0]) && fin(d.h[1]) && fin(d.h[2], 3e9) && fin(d.h[3]))), 8, 10000);
    NNShared.on('fs', (pid, d, p) => { const e = fish.get(d.i); if (!e || !peerNear(pid, e.x, e.z, 18)) return; const v = e.view, st = p.state, F = G.fish, mineV = v && F && F.target === v, live = v && G.shadows.indexOf(v) >= 0;
      if (d.h && isRare(e)) { const hx = Math.hypot(d.h[0] - e.x, d.h[1] - e.z) < 5 && Wd.waterAt(d.h[0], d.h[1]) ? d.h[0] : e.x, hz = hx === d.h[0] ? d.h[1] : e.z; e.x = hx; e.z = hz; e.a = d.h[2] | 0; e.dir = d.h[3]; e.T = now() + (X.RUN ? X.RUN.back : 16);
        if (mineV) { letGo(v, 'Splash! Somebody ran by and it darted off. It will be back.'); e.view = null; } else if (live && v.state === 'swim') { v.hx = hx; v.hz = hz; v.state = 'hide'; v.dart = 1; v.tm = 0; v.dir = Math.atan2(v.z - st.z, v.x - st.x); try { X.surfaceRing(v.x, v.wy, v.z, 1.5); } catch (err) {} } return; }
      fish.delete(d.i); claims.delete(d.i); e.view = null; if (mineV) letGo(v, 'Splash! Somebody ran by and it darted off.'); else if (live && v.state === 'swim') { v.sw = null; v.sid = null; v.noShare = 1; v.state = 'flee'; v.dart = 1; v.tm = 0; v.dir = Math.atan2(v.z - st.z, v.x - st.x); try { X.surfaceRing(v.x, v.wy, v.z, 1.5); } catch (err) {} } });
    subs.peer.push((kind, pid) => { if (kind === 'join') calmUntil = Math.max(calmUntil, pnow() + 3000); if (kind === 'join' || kind === 'back') setTimeout(() => { fullAt = 0; hadFish = hadFish || fish.size > 0; }, 300 + Math.random() * 500); if (kind === 'leave') offs.delete(pid); });
    /* back from a locked phone: what I knew is stale (my fish were adopted meanwhile), so I start clean and family tell me theirs */
    document.addEventListener('visibilitychange', () => { if (document.hidden) hidAt = pnow(); else if (hidAt && pnow() - hidAt > 3000) { try { dropAllFish(); } catch (err) {} } });
  }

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
      try { fishInit(); } catch (e) { if (window.NNSafe && NNSafe.oops) NNSafe.oops(e, 'shared fish'); }
      X.hooks.update.push(dt => { baitTick(dt); flush(); fishFrame(); });
      /* the housekeeping runs on a timer of its own, not on the picture: a host who is still on the title screen, or whose
         phone draws slowly, must still keep the list and answer for it */
      setInterval(() => { try {
        roll(); flush();
        const t = pnow(); for (const [n, p] of pend) if (t > p.t) { pend.delete(n); if (!p.hold) add(p.id, p.list); p.cb(true); }   /* no answer: the host has gone quiet, and nobody should lose a shell to that */
        if ((plT -= .25) <= 0) { plT = .5; placedTick(); if (host() && pruneHolds()) push(); }
        fishTick();
      } catch (e) { if (window.NNSafe && NNSafe.oops) NNSafe.oops(e, 'shared world'); } }, 250);
    },
    dbg: () => ({ fish, claims, ended, offs, stepFish, advance, endFish, S, pend, guests, baits, takers, limits, kinds, host: host(), others: others(), id: myId() })
  };
})();
