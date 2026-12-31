'use strict';
/* ============ Castleworks: the rules ============
   One plain state object, fixed steps, seeded random. No drawing, no input, no clock.
   The phone draws it; tools/bot.js plays it in node. Everything on S survives JSON except S._ (caches). */
(function (root) {
  const D = root.CWD || require('./data.js');
  const G = {}, TPS = D.TPS, MONTH = D.MONTH;
  const T = G.T = { GRASS: 0, FERT: 1, WATER: 2, ROCK: 3, IRON: 4, BRIDGE: 5 };
  const DIRS = [[1, 0, 2], [-1, 0, 2], [0, 1, 2], [0, -1, 2], [1, 1, 3], [1, -1, 3], [-1, 1, 3], [-1, -1, 3]];
  const INF = 65535;
  const rng = S => { S.rs = (S.rs * 16807) % 2147483647; return S.rs / 2147483647; };
  const pick = (S, a) => a[Math.floor(rng(S) * a.length)];
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const isFood = g => !!D.goods[g].food;

  /* ================= land ================= (rebuilt from the seed, never saved) */
  function makeLand(opt, N) {
    let s = opt.seed * 7919 + 13; const R = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 5; i++) R();
    const terr = new Uint8Array(N * N), tree = new Uint8Array(N * N), at = (x, z) => z * N + x, ok = (x, z) => x >= 0 && z >= 0 && x < N && z < N;
    const me = opt.rival ? [Math.round(N * .7), Math.round(N * .7)] : [Math.round(N * .5), Math.round(N * .56)], foe = opt.rival ? [Math.round(N * .28), Math.round(N * .28)] : null;
    const homes = foe ? [me, foe] : [me], far = (x, z, r) => homes.every(h => Math.max(Math.abs(x - h[0]), Math.abs(z - h[1])) > r);
    /* river: runs across the screen between the castles, or behind a lone one */
    const mid = foe ? (me[0] + me[1] + foe[0] + foe[1]) / 4 : (me[0] + me[1]) / 2 - 15, ph = R() * 6, amp = 2 + R() * 1.5;
    const riv = k => mid + Math.sin(k * .11 + ph) * amp, bridges = foe ? [-11 + R() * 4, 9 + R() * 4] : [-12 + R() * 5, 10 + R() * 5];
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) { const k = x - z, d = (x + z) / 2 - riv(k); if (Math.abs(d) < 1.55) terr[at(x, z)] = bridges.some(b => Math.abs(k - b) < 2.1) ? T.BRIDGE : T.WATER; }
    const blob = (cx, cz, r, t, keep) => { const a = R() * 6, b = R() * 6, w = Math.ceil(r) + 2; for (let z = -w; z <= w; z++) for (let x = -w; x <= w; x++) { const X = cx + x, Z = cz + z; if (!ok(X, Z) || X < 1 || Z < 1 || X > N - 2 || Z > N - 2) continue; const an = Math.atan2(z, x), q = r * (1 + .16 * Math.sin(an * 3 + a) + .1 * Math.sin(an * 5 + b)); if (Math.hypot(x, z) > q || terr[at(X, Z)] || (keep && !far(X, Z, keep))) continue; if (t === 'tree') tree[at(X, Z)] = 12; else terr[at(X, Z)] = t; } };
    for (const h of homes) { const dir = h === foe ? -1 : 1, flip = R() < .5 ? 1 : -1, P = (r, d) => [Math.round(h[0] + (r * flip + d * dir) * .7071), Math.round(h[1] + (d * dir - r * flip) * .7071)];
      const spots = opt.poor ? [[-13, 10, 5], [12, 12, 4.6]] : [[-12, 11, 5], [3, 17, 5], [14, 5, 4.4]]; if (opt.rich) spots.push([-19, 2, 4.6], [18, 15, 5]);
      for (const [r, d, q] of spots) { const p = P(r, d); blob(p[0], p[1], q, T.FERT, 6); }
      let p = P(-14, -6); blob(p[0], p[1], 3.4, T.ROCK, 9); p = P(16, -4); blob(p[0], p[1], 2.9, T.IRON, 9); if (opt.rich) { p = P(-22, 14); blob(p[0], p[1], 3.4, T.ROCK, 9); p = P(24, 8); blob(p[0], p[1], 2.8, T.IRON, 9); }
      for (const [r, d, q] of [[-20, 4, 4], [21, 13, 4.5], [-6, 24, 4], [9, 25, 3.6], [6, -14.5, 2.4], [-10, 20, 2.6], [13, -9, 2.6]]) { const p = P(r, d); blob(p[0], p[1], q, 'tree', 9); } }
    for (let i = 0; i < N * 1.1; i++) blob(Math.floor(R() * N), Math.floor(R() * N), .8 + R() * 2.4, 'tree', 13);
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) { const e = Math.min(x, z, N - 1 - x, N - 1 - z), i = at(x, z); if (e < 4 && !terr[i] && far(x, z, 9) && R() < .75 - e * .13) tree[i] = 12;
      if (tree[i] && R() < .16) tree[i] = 0; if (tree[i] && Math.abs((x + z) / 2 - riv(x - z)) < 3.2 && bridges.some(b => Math.abs(x - z - b) < 5)) tree[i] = 0; }
    return { terr, tree, me, foe, N, bridges, riv };
  }

  /* ================= new game ================= */
  const newSide = (id, who, m) => ({ id, who, alive: true, keep: 0, goods: Object.fromEntries(Object.keys(D.goods).map(g => [g, (m && m.start[g]) || 0])), gold: (m && m.start.gold) || 0, spirits: (m && m.spirits) || 60, tax: 0, ration: 2, factors: {}, made: {}, used: {}, lastMade: {}, lastUsed: {}, total: {}, eatAcc: 0, arrive: 0, next: 1, kills: 0, lost: 0 });
  G.create = function (def, o) {
    o = o || {}; const N = def.N || 64;
    const S = { v: 1, id: def.id, seed: def.seed, N, rs: def.seed * 31 + 7, t: 0, sides: [], b: [], people: [], units: [], shots: [], cut: {}, wood: {}, lad: {}, nid: 1, ev: [], phase: 'play', danger: o.danger == null ? 1 : o.danger, siegeAt: 0, wave: null, rank: 0, held: 0, mood: { maren: 0, oswin: 0 }, offer: null, nextOffer: MONTH * 5, nextRaid: MONTH * 9, lostB: 0, minSp: 100, groups: [] };
    link(S); const L = S._.land;
    S.sides.push(newSide(0, 'me', def)); let r = null;
    if (def.rival) { r = newSide(1, def.rival, def); r.gold = 260; r.goods.wood = 160; r.goods.stone = 160; r.ai = { next: 0, atk: MONTH * D.lords[def.rival].first, n: 0 }; } else { r = newSide(1, 'outlaws'); r.tax = 0; }
    S.sides.push(r);
    settle(S, 0, L.me, def.pop || 10); if (def.rival) settle(S, 1, L.foe, 12);
    if (o.bot) S.sides[0].ai = { next: 0, atk: 1e9, n: 0, bot: 1 };
    return S;
  };
  function settle(S, s, c, pop) {
    const k = place(S, s, 'keep', c[0] - 2, c[1] - 2, 0, true); S.sides[s].keep = k.id;
    place(S, s, 'stockpile', c[0] + 4, c[1] + 1, 0, true); place(S, s, 'granary', c[0] + 1, c[1] + 4, 0, true);
    for (let i = 0; i < pop; i++) addPerson(S, s);
  }
  /* caches that never get saved */
  function link(S) {
    const def = G.def(S.id), N = S.N, L = makeLand(Object.assign({}, def, { seed: S.seed }), N), occ = new Int32Array(N * N), high = new Uint8Array(N * N);
    Object.defineProperty(S, '_', { value: { land: L, terr: L.terr, tree: L.tree, occ, high, byId: new Map(), ver: 1, tver: 1, F: new Map(), C: {}, def }, enumerable: false, configurable: true });
    for (const c in S.wood) L.tree[c] = S.wood[c]; for (const c in S.cut) L.tree[c] = 0;
    for (const b of S.b) stamp(S, b); return S;
  }
  G.link = link; G.def = id => id === 'free' ? D.free : D.missions.find(m => m.id === id);
  G.save = S => JSON.parse(JSON.stringify(S, (k, v) => k[0] === '_' ? undefined : typeof v === 'number' && v % 1 ? Math.round(v * 100) / 100 : v));
  const can = (S, type) => S._.def.allow === 'all' || S._.def.allow.includes(type);
  G.can = can;

  /* ================= buildings ================= */
  const cellsOf = (S, b) => { const a = [], n = D.b[b.k].s; for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) a.push((b.z + z) * S.N + b.x + x); return a; };
  const laneCell = (b, x, z) => b.k === 'gate' && (b.r ? z === b.z + 1 : x === b.x + 1);     // r=0: road runs along z
  function stamp(S, b) { S._.byId.set(b.id, b); for (const c of cellsOf(S, b)) { S._.occ[c] = b.id; S._.high[c] = D.b[b.k].fort ? 1 : 0; } S._.ver++; }
  function unstamp(S, b) { S._.byId.delete(b.id); for (const c of cellsOf(S, b)) { S._.occ[c] = 0; S._.high[c] = 0; delete S.lad[c]; } S._.ver++; }
  G.get = (S, id) => S._.byId.get(id);
  G.at = (S, x, z) => { x = Math.floor(x); z = Math.floor(z); return x < 0 || z < 0 || x >= S.N || z >= S.N ? null : S._.byId.get(S._.occ[z * S.N + x]) || null; };
  /* why a spot is no good, or '' */
  G.why = function (S, s, k, x, z) {
    const d = D.b[k], N = S.N, _ = S._; let on = 0;
    if (x < 2 || z < 2 || x + d.s > N - 2 || z + d.s > N - 2) return 'Too close to the edge.';
    for (let j = 0; j < d.s; j++) for (let i = 0; i < d.s; i++) { const c = (z + j) * N + x + i, t = _.terr[c];
      if (t === T.WATER || t === T.BRIDGE) return 'Not on water or bridges.'; if (_.occ[c]) return 'Something is already here.'; if (_.tree[c]) return 'Trees are in the way.';
      if (d.on === 'fert' && t === T.FERT || d.on === 'rock' && t === T.ROCK || d.on === 'iron' && t === T.IRON) on++; }
    const need = d.s * d.s; if (d.on === 'fert' && on < need) return 'Needs dark soil under all of it.'; if (d.on === 'rock' && on < need * .55) return 'Needs rocky ground.'; if (d.on === 'iron' && on < need * .55) return 'Needs red, rusty ground.';
    const foes = S.units.some(u => u.s !== s && Math.abs(u.x - x - d.s / 2) < d.s / 2 + 4 && Math.abs(u.z - z - d.s / 2) < d.s / 2 + 4); if (foes) return 'Not while enemies are this close.';
    return '';
  };
  G.cost = (k, n) => { const c = {}; for (const g in D.b[k].cost) c[g] = D.b[k].cost[g] * (n || 1); return c; };
  G.short = (S, s, c) => { for (const g in c) if ((g === 'gold' ? S.sides[s].gold : S.sides[s].goods[g]) < c[g]) return g; return ''; };
  G.pay = (S, s, c, m) => { for (const g in c) if (g === 'gold') S.sides[s].gold -= c[g] * (m || 1); else { S.sides[s].goods[g] -= c[g] * (m || 1); if (!m || m > 0) S.sides[s].used[g] = (S.sides[s].used[g] || 0) + c[g]; } };
  function place(S, s, k, x, z, r, free) { const b = { id: S.nid++, s, k, x, z, r: r || 0, hp: D.b[k].hp, w: [], on: 1, g: 0, h: 0, st: 0, at: S.t }; if (free) for (const c of cellsOf(S, b)) S._.tree[c] = 0; S.b.push(b); stamp(S, b); return b; }
  G.build = function (S, s, k, x, z, r) { const w = G.why(S, s, k, x, z); if (w) return w; const c = G.cost(k), m = G.short(S, s, c); if (m) return `Not enough ${m}.`; G.pay(S, s, c); place(S, s, k, x, z, r); if (s === 0) S.ev.push({ k: 'built', b: k, x, z }); return ''; };
  /* give back all of a brand-new building, half of an old one */
  G.remove = function (S, id, quiet) { const b = G.get(S, id); if (!b || b.k === 'keep') return; const c = G.cost(b.k), f = S.t - b.at < 100 ? 1 : .5; for (const g in c) c[g] = Math.floor(c[g] * f * (b.hp / D.b[b.k].hp)); G.pay(S, b.s, c, -1); drop(S, b); if (!quiet) S.ev.push({ k: 'gone', b: b.k, x: b.x, z: b.z }); };
  function drop(S, b) { for (const p of S.people) if (p.j === b.id) { p.j = 0; p.st = 'idle'; p.c = ''; } unstamp(S, b); S.b.splice(S.b.indexOf(b), 1); for (const u of S.units) if (u.b === b.id) u.b = 0; }
  G.repairCost = b => { const d = D.b[b.k], miss = 1 - b.hp / d.hp, c = {}; for (const g in d.cost) { const n = Math.ceil(d.cost[g] * miss * .5); if (n) c[g] = n; } if (b.k === 'keep' && miss > 0) c.stone = Math.ceil(miss * 80); return c; };
  G.repair = function (S, b) { const c = G.repairCost(b), m = G.short(S, b.s, c); if (m) return `Not enough ${m}.`; G.pay(S, b.s, c); b.hp = D.b[b.k].hp; return ''; };
  function hurt(S, b, n, by) { b.hp -= n; b.hit = S.t; if (b.hp > 0) return;
    S.ev.push({ k: 'broken', b: b.k, s: b.s, x: b.x + D.b[b.k].s / 2, z: b.z + D.b[b.k].s / 2 }); if (b.s === 0) { S.lostB++; if (S.wave) S.wave.lostB = (S.wave.lostB || 0) + 1; }
    const keep = b.k === 'keep'; drop(S, b); if (keep) fall(S, b.s); }
  function fall(S, s) { const X = S.sides[s]; X.alive = false; X.keep = 0; S.people = S.people.filter(p => p.s !== s); S.units = S.units.filter(u => u.s !== s); S.ev.push({ k: 'fall', s }); if (s === 0) S.phase = 'lost'; }

  /* ================= finding the way =================
     flow(): distance to a goal for every tile, so any number of people can share one answer. */
  function costs(S, s, soldier) {
    const key = s + (soldier ? 'S' : 'P') + (soldier === 2 ? 'E' : ''), h = S._.C[key]; if (h && h.v === S._.ver) return h.a;
    const N = S.N, a = new Uint8Array(N * N), _ = S._;
    for (let i = 0; i < a.length; i++) { const t = _.terr[i]; let c = t === T.WATER ? 0 : t === T.ROCK || t === T.IRON ? 2 : _.tree[i] ? 2 : 1; const id = _.occ[i];
      if (id) { const b = _.byId.get(id), d = D.b[b.k], x = i % N, z = (i / N) | 0;
        if (b.k === 'stakes') c = b.s === s ? 2 : 4;
        else if (d.walk) c = 1;
        else if (b.s === s) c = laneCell(b, x, z) ? 1 : soldier && d.fort ? 1 : 0;
        else if (!soldier) c = 0;
        else if (d.fort) c = S.lad[i] ? 1 : b.k === 'tower' ? 60 : b.k === 'gate' ? (soldier === 2 ? 9 : 34) : (soldier === 2 ? 10 : 30) + Math.round(b.hp / 40);
        else c = 26; }
      a[i] = c; }
    S._.C[key] = { v: _.ver, a }; return a;
  }
  const solid = (S, i, s) => { const id = S._.occ[i]; if (!id) return null; const b = S._.byId.get(id), d = D.b[b.k]; return b.s !== s && !d.walk && !S.lad[i] ? b : null; };
  const Q = []; for (let i = 0; i < 256; i++) Q.push([]);
  function flow(S, src, s, soldier) {
    const N = S.N, C = costs(S, s, soldier), H = S._.high, F = new Uint16Array(N * N).fill(INF), occ = S._.occ; let left = 0;
    for (const c of src) { F[c] = 0; Q[0].push(c); left++; }
    for (let d = 0; left > 0; d++) { const q = Q[d & 255];
      while (q.length) { const c = q.pop(); left--; if (F[c] !== d) continue; const x = c % N, z = (c / N) | 0;
        for (let k = 0; k < 8; k++) { const D3 = DIRS[k], X = x + D3[0], Z = z + D3[1]; if (X < 0 || Z < 0 || X >= N || Z >= N) continue; const n = Z * N + X, w = C[n]; if (!w) continue;
          if (k > 3) { const a = C[z * N + X], b = C[Z * N + x]; if (!a || !b || a > 8 || b > 8 || w > 8 || H[n] || H[c] || H[z * N + X] || H[Z * N + x]) continue; }
          const climb = soldier && H[n] !== H[c] && !(lane(S, n) || lane(S, c)) ? 14 : 0, e = d + Math.min(250, (C[c] > 1 ? C[c] : 1) * D3[2] + climb); if (e < F[n]) { F[n] = e; Q[e & 255].push(n); left++; } } } }
    return F;
  }
  const lane = (S, c) => { const id = S._.occ[c]; if (!id) return false; const b = S._.byId.get(id); return b.k === 'gate' && laneCell(b, c % S.N, (c / S.N) | 0); };
  /* cached: key is stable for a goal; it is worked out again only when the map changed */
  function field(S, key, src, s, soldier, every) { const f = S._.F.get(key); if (f && (f.v === S._.ver || S.t - f.t < (every || 6)) ) return f.a; const L = src(); const a = L.length ? flow(S, L, s, soldier) : null; S._.F.set(key, { v: S._.ver, t: S.t, a }); if (S._.F.size > 240) S._.F.delete(S._.F.keys().next().value); return a; }
  const toB = (S, b, s, soldier) => field(S, 'b' + b.id + '/' + s + (soldier || ''), () => cellsOf(S, b), s, soldier, soldier ? 20 : 6);
  const toTrees = (S, s) => { const f = S._.F.get('tree' + s); if (f && f.tv === S._.tver && f.v === S._.ver || f && S.t - f.t < 40) return f.a; const L = []; for (let i = 0; i < S._.tree.length; i++) if (S._.tree[i]) L.push(i); const a = L.length ? flow(S, L, s, 0) : null; S._.F.set('tree' + s, { v: S._.ver, tv: S._.tver, t: S.t, a }); return a; };
  G.toB = toB;
  /* one step along a field. Returns 'there', 'stuck', 'on' or the building in the way. */
  function step(S, p, F, near, spd, s, soldier) {
    const N = S.N, x = Math.floor(p.x), z = Math.floor(p.z), c = z * N + x; if (!F) return 'stuck'; if (F[c] <= near) { p.nx = null; return 'there'; }
    if (p.nx == null || (Math.abs(p.x - p.nx) < .12 && Math.abs(p.z - p.nz) < .12)) {
      let best = F[c], to = -1; const C = costs(S, s, soldier), H = S._.high;
      for (let k = 0; k < 8; k++) { const X = x + DIRS[k][0], Z = z + DIRS[k][1]; if (X < 0 || Z < 0 || X >= N || Z >= N) continue; const n = Z * N + X; if (F[n] >= best) continue;
        if (k > 3) { const a = z * N + X, b = Z * N + x; if (!C[a] || !C[b] || C[a] > 8 || C[b] > 8 || H[n] || H[c] || H[a] || H[b]) continue; } best = F[n]; to = n; }
      if (to < 0) { if (!C[c] && F[c] === INF) escape(S, p, F); return 'stuck'; }
      if (soldier) { const b = solid(S, to, s); if (b) { p.nx = null; return b; } }
      const j = ((p.id * 37) % 7 - 3) * .07; p.nx = to % N + .5 + j; p.nz = ((to / N) | 0) + .5 + ((p.id * 53) % 7 - 3) * .07; }
    const dx = p.nx - p.x, dz = p.nz - p.z, d = Math.hypot(dx, dz) || 1, tc = c, slow = S._.tree[tc] ? .6 : 1, v = Math.min(d, spd * slow / TPS); p.x += dx / d * v; p.z += dz / d * v; p.f = Math.atan2(dx, dz); p.mv = S.t; return 'on';
  }
  /* someone built on top of a person: hop to the nearest open tile */
  function escape(S, p, F) { const N = S.N; for (let r = 1; r < 5; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const X = Math.floor(p.x) + i, Z = Math.floor(p.z) + j; if (X > 0 && Z > 0 && X < N && Z < N && F[Z * N + X] < INF) { p.x = X + .5; p.z = Z + .5; p.nx = null; return; } } }

  /* ================= people ================= */
  function addPerson(S, s) { const k = G.get(S, S.sides[s].keep), a = rng(S) * 6.28; S.people.push({ id: S.nid++, s, x: k.x + 2.5 + Math.cos(a) * 1.5, z: k.z + 5.6, j: 0, st: 'idle', tm: 0, c: '', n: 0, f: 0 }); }
  const sideB = (S, s, k) => S.b.filter(b => b.s === s && (!k || b.k === k));
  G.count = (S, s, k) => { let n = 0; for (const b of S.b) if (b.s === s && b.k === k) n++; return n; };
  G.pop = (S, s) => { let n = 0; for (const p of S.people) if (p.s === s) n++; return n; };
  G.idle = (S, s) => { let n = 0; for (const p of S.people) if (p.s === s && !p.j) n++; return n; };
  G.army = (S, s, k) => { let n = 0; for (const u of S.units) if (u.s === s && (!k || u.k === k)) n++; return n; };
  G.room = (S, s) => { let n = 0; for (const b of S.b) if (b.s === s) n += b.k === 'keep' ? D.KEEP_HOME : D.b[b.k].home || 0; return n; };
  G.held = (S, s, food) => { let n = 0; for (const g in D.goods) if (!!D.goods[g].food === !!food) n += S.sides[s].goods[g]; return n; };
  G.cap = (S, s, g) => G.count(S, s, isFood(g) ? 'granary' : 'stockpile') * (isFood(g) ? D.GRAN_CAP : D.STOCK_CAP);     // room for each good
  function gain(S, s, g, n) { const X = S.sides[s]; n = Math.min(n, Math.max(0, G.cap(S, s, g) - X.goods[g])); X.goods[g] += n; X.made[g] = (X.made[g] || 0) + n; X.total[g] = (X.total[g] || 0) + n; return n; }
  const nearest = (S, s, k, x, z) => { let b = null, q = 1e9; for (const o of S.b) if (o.s === s && o.k === k) { const d = Math.abs(o.x + 1.5 - x) + Math.abs(o.z + 1.5 - z); if (d < q) { q = d; b = o; } } return b; };
  const danger = (S, p) => { for (const u of S.units) if (u.s !== p.s && Math.abs(u.x - p.x) < 5 && Math.abs(u.z - p.z) < 5 && !S._.high[Math.floor(u.z) * S.N + Math.floor(u.x)]) return true; return false; };
  /* why a building is not working, in plain words. '' means all is well. */
  G.issue = function (S, b) {
    const d = D.b[b.k], X = S.sides[b.s]; if (!d.w) return ''; if (!b.on) return 'Closed. Its people do other work.'; if (b.w.length === 0) return G.pop(S, b.s) < 1 || !G.idle(S, b.s) ? 'Nobody is free to work here.' : 'A worker is on the way.';
    if (b.no) return b.no; return b.w.length < d.w ? 'Short of one worker.' : ''; };
  function person(S, p) {
    const X = S.sides[p.s], sp = 1.55 * (p.c ? .92 : 1), b = p.j ? G.get(S, p.j) : null;
    if (p.st === 'hide') { const k = G.get(S, X.keep); if (k) step(S, p, toB(S, k, p.s), 3, 2, p.s, 0); if (--p.tm <= 0) { p.st = b ? 'go' : 'idle'; p.nx = null; } return; }
    if ((S.t + p.id) % 10 === 0 && S.units.length && danger(S, p)) { p.st = 'hide'; p.tm = 60; p.nx = null; p.c = ''; return; }
    if (!b) { /* gather by the keep, strolling now and then */
      if (p.st !== 'idle') { p.st = 'idle'; p.nx = null; p.c = ''; } if (p.tm > 0) { p.tm--; return; }
      const k = G.get(S, X.keep); if (!k) return; const r = step(S, p, toB(S, k, p.s), 5, 1.1, p.s, 0); if (r !== 'on') { p.tm = 40 + Math.floor(rng(S) * 120); const N = S.N, x = p.x + (rng(S) - .5) * 1.6, z = p.z + (rng(S) - .5) * 1.6, c = Math.floor(z) * N + Math.floor(x); if (x > 1 && z > 1 && x < N - 1 && z < N - 1 && costs(S, p.s, 0)[c]) { p.x += (x - p.x) * .3; p.z += (z - p.z) * .3; } p.nx = null; } return; }
    const d = D.b[b.k], m = d.make, food = g => isFood(g) ? 'granary' : 'stockpile';
    const goB = (t, near, then) => { if (!t) return 'none'; const r = step(S, p, toB(S, t, p.s), near, sp, p.s, 0); if (r === 'there') { p.st = then; p.tm = 0; } else if (r === 'stuck') b.no = 'Walled off. Its worker cannot get through.'; else if (b.no && b.no[0] === 'W' && b.no[1] === 'a' && b.no[2] === 'l') b.no = ''; return r; };
    switch (p.st) {
      case 'idle': p.st = 'go'; p.nx = null; break;
      case 'go': goB(b, d.walk ? 0 : 3, 'at'); break;
      case 'at': p.nx = null;
        if (d.gather) { p.st = 'trees'; break; }
        if (d.grow) { p.st = 'tend'; break; }
        if (d.serve) { p.st = b.st < 12 ? 'fetch' : 'serve'; p.want = 'ale'; p.wn = 6; p.tm = 60; break; }
        if (m.inn && b.h < m.i) { p.st = 'fetch'; p.want = m.inn; p.wn = m.i; break; }
        p.st = 'work'; p.tm = m.t; break;
      case 'serve': if (--p.tm <= 0) p.st = 'at'; break;
      case 'fetch': { const g = p.want, sp1 = nearest(S, p.s, 'stockpile', b.x, b.z); if (X.goods[g] < Math.min(p.wn, 2)) { b.no = `Waiting for ${g}.`; if (goB(b, d.walk ? 0 : 3, 'fetch') !== 'on') p.nx = null; break; } if (b.no && b.no[2] === 'i') b.no = '';
        if (goB(sp1, 0, 'pick') === 'none') b.no = 'There is no stockpile.'; break; }
      case 'pick': { const g = p.want, n = Math.min(p.wn, X.goods[g]); if (n <= 0) { p.st = 'fetch'; break; } X.goods[g] -= n; X.used[g] = (X.used[g] || 0) + n; p.c = g; p.n = n; p.st = 'back'; p.nx = null; break; }
      case 'back': goB(b, 3, 'unload'); break;
      case 'unload': if (d.serve) b.st += p.n; else b.h += p.n; p.c = ''; p.n = 0; p.st = 'at'; break;
      case 'work': b.busy = S.t; if (--p.tm <= 0) { if (m.inn) { const k = Math.min(1, b.h / m.i); b.h = Math.max(0, b.h - m.i); p.n = Math.max(1, Math.round(m.o * k)); } else p.n = m.o; p.c = m.out; p.st = 'carry'; p.nx = null; } break;
      case 'carry': { const f = isFood(p.c); if (X.goods[p.c] >= G.cap(S, p.s, p.c)) { b.no = `No room for more ${p.c}.`; p.nx = null; break; } if (b.no && b.no.startsWith('No room')) b.no = '';
        if (goB(nearest(S, p.s, food(p.c), p.x, p.z), f ? 3 : 0, 'drop') === 'none') b.no = f ? 'There is no granary.' : 'There is no stockpile.'; break; }
      case 'drop': gain(S, p.s, p.c, p.n); p.c = ''; p.n = 0; p.nx = null; p.st = d.grow && b.left > 0 ? 'go' : 'go'; break;
      case 'trees': { const r = step(S, p, toTrees(S, p.s), 6, sp, p.s, 0); if (r === 'there') { p.st = 'chop'; p.tm = 45; } else if (r === 'stuck') b.no = 'No trees in reach.'; else if (b.no) b.no = ''; break; }
      case 'chop': b.busy = S.t; if (--p.tm > 0) break; { const N = S.N, x = Math.floor(p.x), z = Math.floor(p.z); let got = 0;
        for (let j = -2; j <= 2 && !got; j++) for (let i = -2; i <= 2 && !got; i++) { const X1 = x + i, Z1 = z + j; if (X1 < 0 || Z1 < 0 || X1 >= N || Z1 >= N) continue; const c = Z1 * N + X1; if (S._.tree[c]) { got = Math.min(4, S._.tree[c]); S._.tree[c] -= got; if (S._.tree[c]) S.wood[c] = S._.tree[c]; else { delete S.wood[c]; S.cut[c] = S.t + MONTH * 14; S._.tver++; S._.ver++; S.ev.push({ k: 'tree', c }); } } }
        if (got) { p.c = 'wood'; p.n = got; p.st = 'carry'; } else p.st = 'trees'; p.nx = null; break; }
      case 'tend': b.busy = S.t; if (b.left > 0) { p.st = 'pick2'; p.tm = 26; break; } b.g += d.grow === 'wheat' ? .27 : .62; if (b.g >= 100) { b.g = 100; b.left = d.grow === 'wheat' ? 3 : 1; }
        if (p.tm-- <= 0) { p.tm = 25 + Math.floor(rng(S) * 30); p.gx = b.x + .5 + rng(S) * 3; p.gz = b.z + .5 + rng(S) * 3; } { const dx = p.gx - p.x, dz = p.gz - p.z, q = Math.hypot(dx, dz); if (q > .15 && q < 9) { p.x += dx / q * .07; p.z += dz / q * .07; p.f = Math.atan2(dx, dz); p.mv = S.t; } } break;
      case 'pick2': b.busy = S.t; if (--p.tm <= 0) { b.left--; p.c = d.grow; p.n = d.grow === 'wheat' ? 5 : 5; if (b.left <= 0) b.g = 0; p.st = 'carry'; p.nx = null; } break;
      default: p.st = 'go';
    }
  }
  function assign(S) {
    for (const X of S.sides) { if (!X.alive || !X.keep) continue; const mine = sideB(S, X.id);
      for (const b of mine) { if (!D.b[b.k].w) continue; b.w = b.w.filter(id => { const p = S.people.find(p => p.id === id); return p && p.j === b.id; }); if (!b.on && b.w.length) { for (const id of b.w) { const p = S.people.find(p => p.id === id); p.j = 0; } b.w = []; } }
      let free = S.people.filter(p => p.s === X.id && !p.j);
      const want = mine.filter(b => b.on && D.b[b.k].w && b.w.length < D.b[b.k].w).sort((a, b) => (b.pri || 0) - (a.pri || 0) || a.w.length - b.w.length || a.id - b.id);
      for (const b of want) { let p = free.pop(); if (!p) { /* 'put first' takes a worker from the newest building that is not */ if (!b.pri || b.w.length) break; const from = mine.filter(o => !o.pri && o.w.length).pop(); if (!from) break; const id = from.w.pop(); p = S.people.find(q => q.id === id); if (!p) break; p.c = ''; } p.j = b.id; p.st = 'go'; p.nx = null; p.tm = 0; b.w.push(p.id); if (b.no) b.no = ''; } }
  }
  /* what moves Spirits this month, piece by piece, so the screen can show it */
  G.factors = function (S, s) {
    const X = S.sides[s], f = {}, pop = G.pop(S, s) + G.army(S, s), food = G.held(S, s, true);
    f.Taxes = D.tax[X.tax].sp; f.Food = food <= 0 && X.ration ? D.ration[0].sp : D.ration[X.ration].sp;
    f.Variety = X.goods.apples > 0 && X.goods.bread > 0 && X.ration ? 3 : 0;
    let inns = 0; for (const b of S.b) if (b.s === s && b.k === 'inn' && b.w.length && b.st > 0) inns++; X.ale = Math.min(1, inns * D.b.inn.serve / Math.max(1, G.pop(S, s))); f.Ale = Math.round(8 * X.ale);
    f['Town size'] = -Math.floor(Math.max(0, G.pop(S, s) - 30) / 14); f.Gardens = Math.min(D.GARDEN_MAX, G.count(S, s, 'garden')); const over = G.pop(S, s) - G.room(S, s); f.Crowding = over > 0 ? -Math.min(8, Math.ceil(over / 2)) : 0;
    f.Siege = S.wave && s === 0 && S.units.some(u => u.s !== 0) ? -2 : 0; return f; };
  function town(S, X) {
    const s = X.id, pop = G.pop(S, s), mouths = pop + G.army(S, s);
    X.eatAcc += mouths * D.EAT * D.ration[X.ration].k / (MONTH / TPS);
    while (X.eatAcc >= 1) { X.eatAcc -= 1; const g = X.goods.apples > X.goods.bread ? 'apples' : 'bread'; if (X.goods[g] > 0) { X.goods[g]--; X.used[g] = (X.used[g] || 0) + 1; } else if (s === 0 && X.ration && !(S.warnFood > S.t)) { S.warnFood = S.t + MONTH; S.ev.push({ k: 'hungry' }); } }
    X.arrive += 1; const room = G.room(S, s), sp = X.spirits, wait = sp >= 50 ? 9 - (sp - 50) * .11 : 0;
    if (sp >= 50 && pop < room && pop < D.POP_MAX && X.arrive >= wait) { X.arrive = 0; addPerson(S, s); }
    else if (sp < 35 && X.arrive >= 5 && pop > 4) { X.arrive = 0; const i = S.people.findIndex(p => p.s === s && !p.j), j = i >= 0 ? i : S.people.findIndex(p => p.s === s); S.people.splice(j, 1); if (s === 0 && !(S.warnLeave > S.t)) { S.warnLeave = S.t + MONTH; S.ev.push({ k: 'leaving' }); } }
  }
  function month(S) {
    for (const X of S.sides) { if (!X.alive || !X.keep) continue; const f = X.factors = G.factors(S, X.id); let d = 0; for (const k in f) d += f[k]; X.spirits = clamp(X.spirits + d, 0, 100); X.gold = Math.round((X.gold + G.pop(S, X.id) * D.tax[X.tax].g) * 10) / 10;
      let drink = Math.ceil(G.pop(S, X.id) / 9); for (const b of S.b) if (b.s === X.id && b.k === 'inn' && b.w.length) { const n = Math.min(b.st, 4, drink); b.st -= n; drink -= n; }
      X.lastMade = X.made; X.lastUsed = X.used; X.made = {}; X.used = {}; if (X.ai && !X.ai.bot) X.gold += 22 + Math.min(40, S.t / MONTH * 1.5); }
    S.minSp = Math.min(S.minSp, S.sides[0].spirits);
    for (const c in S.cut) if (S.cut[c] <= S.t) { if (!S._.occ[c]) { S._.tree[c] = 12; delete S.cut[c]; S._.tver++; S._.ver++; S.ev.push({ k: 'tree', c: +c }); } }
    S.ev.push({ k: 'month' });
  }
  G.trade = function (S, s, g, n) { /* n>0 buys, n<0 sells */ const X = S.sides[s], d = D.goods[g]; if (n > 0) { n = Math.min(n, Math.floor(X.gold / d.buy), G.cap(S, s, g) - X.goods[g]); if (n <= 0) return 0; X.gold -= n * d.buy; X.goods[g] += n; } else { n = -Math.min(-n, X.goods[g]); X.goods[g] += n; X.gold -= n * d.sell; } return n; };

  /* ================= soldiers ================= */
  G.recruit = function (S, s, k) {
    if (!G.count(S, s, 'barracks')) return 'Build a barracks first.'; if (G.army(S, s) >= D.ARMY_MAX) return 'Your army is as big as it can be.'; const m = G.short(S, s, D.u[k].cost); if (m) return m === 'gold' ? 'Not enough gold.' : `Not enough ${m}.`;
    let p = S.people.find(p => p.s === s && !p.j); if (!p) return 'Nobody is free. Everyone has a job.';
    G.pay(S, s, D.u[k].cost); S.people.splice(S.people.indexOf(p), 1); const b = nearest(S, s, 'barracks', p.x, p.z), u = addUnit(S, s, k, b.x + 1.5, b.z + 3.4); const N = S.N; if (!costs(S, s, 1)[Math.floor(u.z) * N + Math.floor(u.x)]) { u.x = p.x; u.z = p.z; }
    u.g = { archer: 0, spear: 1, knight: 2, engineer: 3 }[k]; const o = s === 0 && S.groups[u.g]; if (o) order(S, [u], o, true); else muster(S, u); return ''; };
  function addUnit(S, s, k, x, z) { const u = { id: S.nid++, s, k, x, z, hp: D.u[k].hp, cd: 0, o: 'hold', g: 0, f: 0, b: 0 }; S.units.push(u); return u; }
  function muster(S, u) { const k = G.get(S, S.sides[u.s].keep); if (!k) return; const a = (u.id % 12) / 12 * 6.28; u.o = 'go'; u.tx = Math.floor(k.x + 2.5 + Math.cos(a) * 4.6); u.tz = Math.floor(k.z + 2.5 + Math.sin(a) * 4.6); if (!costs(S, u.s, 1)[u.tz * S.N + u.tx]) { u.tx = Math.floor(u.x); u.tz = Math.floor(u.z); } }
  /* spread a group around a point, or along the wall if the point is on one */
  function slots(S, s, x, z, n) { const N = S.N, C = costs(S, s, 1), H = S._.high, start = z * N + x, up = H[start], seen = new Set([start]), q = [start], out = []; while (q.length && out.length < n) { const c = q.shift(), X = c % N, Z = (c / N) | 0, id = S._.occ[c], b = id && S._.byId.get(id); if (C[c] && C[c] < 8 && H[c] === up && (!b || b.s === s) && !(up && lane(S, c) && 0)) out.push(c); for (let k = 0; k < (up ? 4 : 8); k++) { const X1 = X + DIRS[k][0], Z1 = Z + DIRS[k][1], m = Z1 * N + X1; if (X1 < 1 || Z1 < 1 || X1 >= N - 1 || Z1 >= N - 1 || seen.has(m) || !C[m]) continue; if (up && !H[m]) continue; seen.add(m); q.push(m); } } return out.length ? out : [start]; }
  function order(S, us, o, quiet) {
    if (o.k === 'atk') { for (const u of us) { u.o = 'atk'; u.b = o.b; u.e = 0; u.nx = null; } return; }
    if (o.k === 'foe') { for (const u of us) { u.o = 'foe'; u.e = o.e; u.nx = null; } return; }
    const L = slots(S, us[0].s, o.x, o.z, Math.max(us.length, quiet ? 14 : 0)); us.forEach((u, i) => { const c = L[(quiet ? u.id : i) % L.length]; u.o = 'go'; u.tx = c % S.N; u.tz = (c / S.N) | 0; u.nx = null; u.e = 0; }); }
  /* tell one of your groups what to do. x,z is a tile. */
  G.order = function (S, g, x, z) { const us = S.units.filter(u => u.s === 0 && u.g === g); if (!us.length) return ''; x = Math.floor(x); z = Math.floor(z); let foe = null, q = 1.7; for (const u of S.units) if (u.s !== 0) { const d = Math.hypot(u.x - x - .5, u.z - z - .5); if (d < q) { q = d; foe = u; } }
    const b = G.at(S, x, z); let o; if (foe) o = { k: 'foe', e: foe.id }; else if (b && b.s !== 0 && S.sides[b.s].alive) o = { k: 'atk', b: b.id }; else o = { k: 'go', x, z }; if (o.k === 'go') { const c = costs(S, 0, 1)[z * S.N + x]; if (!c || c > 8) return ''; S.groups[g] = o; } order(S, us, o); return o.k === 'go' && S._.high[z * S.N + x] ? 'wall' : o.k; };
  G.regroup = (S, k, g) => { for (const u of S.units) if (u.s === 0 && u.k === k) u.g = g; };
  const lvl = (S, u) => { const c = Math.floor(u.z) * S.N + Math.floor(u.x); return S._.high[c] && !lane(S, c) ? 1 : 0; };
  function reach(S, u, up) { const d = D.u[u.k]; let r = d.rng; if (u.k === 'archer' && up) { const b = G.at(S, u.x, u.z); r += b && b.k === 'tower' ? 4 : 2; } return r; }
  function wound(S, u, n, by) { u.hp -= n; u.hit = S.t; if (u.hp <= 0 && !u.dead) { u.dead = 1; S.sides[u.s].lost++; if (by != null) S.sides[by].kills++; S.ev.push({ k: 'dead', x: u.x, z: u.z, u: u.k, s: u.s }); } }
  function unit(S, u) {
    const d = D.u[u.k], up = lvl(S, u); if (u.cd > 0) u.cd--; let r = reach(S, u, up);
    /* look for someone to fight */
    let foe = u.e ? S.units.find(v => v.id === u.e && !v.dead) : null; if (!foe) u.e = 0;
    if (!foe || (S.t + u.id) % 8 === 0) { const look = u.k === 'archer' ? r : u.o === 'go' ? 2 : u.k === 'engineer' ? 1.3 : 4.5; let q = look; let f2 = null; for (const v of S.units) { if (v.s === u.s || v.dead) continue; const e = Math.hypot(v.x - u.x, v.z - u.z); if (e < q && (u.k === 'archer' || lvl(S, v) === up)) { q = e; f2 = v; } } if (f2 && !(u.o === 'foe' && foe)) { foe = f2; } else if (u.o !== 'foe') foe = null; u.e = foe ? foe.id : 0; }
    if (foe) { const e = Math.hypot(foe.x - u.x, foe.z - u.z), same = u.k === 'archer' || lvl(S, foe) === up;
      if (e <= r && same) { u.f = Math.atan2(foe.x - u.x, foe.z - u.z); u.nx = null; if (u.cd <= 0) { u.cd = d.rate; u.sw = S.t; if (u.k === 'archer') S.shots.push({ x: u.x, z: u.z, h: up, e: foe.id, s: u.s, tx: foe.x, tz: foe.z, th: lvl(S, foe), t: S.t, a: S.t + Math.max(2, Math.round(e * 1.1)), d: d.dmg }); else wound(S, foe, d.dmg * (u.k === 'spear' && foe.k === 'knight' ? 1.7 : 1), u.s); } return; }
      if (u.k !== 'archer' && u.o !== 'go' && same && e < 7) { if (chase(S, u, foe, d.spd)) return; }
      if (u.o === 'foe') { const c = Math.floor(foe.z) * S.N + Math.floor(foe.x), F = field(S, 'u' + foe.id + '/' + u.s, () => [c], u.s, 1, 8); if ((S.t + u.id) % 15 === 0) S._.F.delete('u' + foe.id + '/' + u.s); const w = step(S, u, F, 0, d.spd, u.s, 1); if (typeof w === 'object') hit(S, u, w); return; } }
    else if (u.o === 'foe') u.o = 'hold';
    if (u.o === 'go') { const c = u.tz * S.N + u.tx, w = step(S, u, field(S, 'g' + c + '/' + u.s, () => [c], u.s, 1, 30), 0, d.spd, u.s, 1); if (w === 'there') { const dx = u.tx + .5 - u.x, dz = u.tz + .5 - u.z, q = Math.hypot(dx, dz); if (q > .08) { u.x += dx / q * Math.min(q, .12); u.z += dz / q * Math.min(q, .12); } else u.o = 'hold'; } else if (w === 'stuck') u.o = 'hold'; else if (typeof w === 'object') hit(S, u, w); return; }
    if (u.o === 'atk') { const b = G.get(S, u.b); if (!b) { u.o = 'hold'; u.b = 0; return; } const kind = u.k === 'engineer' || S.units.some(v => v.s === u.s && v.k === 'engineer') ? 2 : 1, F = toB(S, b, u.s, kind);
      if (u.k === 'archer') { const e = Math.hypot(b.x + 1 - u.x, b.z + 1 - u.z); if (F && F[Math.floor(u.z) * S.N + Math.floor(u.x)] < 12 || e < 4) return; const n = ahead(S, u, F, 4); if (n) return; }
      const w = step(S, u, F, 3, u.k === 'engineer' ? d.spd : Math.min(d.spd, u.pace || 9), u.s, kind); if (w === 'there') hit(S, u, b); else if (typeof w === 'object') hit(S, u, w); else if (w === 'stuck') { const e = Math.hypot(b.x + D.b[b.k].s / 2 - u.x, b.z + D.b[b.k].s / 2 - u.z); if (e < D.b[b.k].s / 2 + 1.6) hit(S, u, b); } }
  }
  /* is there an enemy wall within n steps on this path? archers stop short and shoot */
  function ahead(S, u, F, n) { if (!F) return true; const N = S.N; let c = Math.floor(u.z) * N + Math.floor(u.x); for (let i = 0; i < n; i++) { let best = F[c], to = -1; const x = c % N, z = (c / N) | 0; for (let k = 0; k < 8; k++) { const X = x + DIRS[k][0], Z = z + DIRS[k][1]; if (X < 0 || Z < 0 || X >= N || Z >= N) continue; const m = Z * N + X; if (F[m] < best) { best = F[m]; to = m; } } if (to < 0) return false; if (solid(S, to, u.s)) return true; c = to; } return false; }
  function chase(S, u, v, spd) { const dx = v.x - u.x, dz = v.z - u.z, q = Math.hypot(dx, dz) || 1, m = Math.min(q, spd / TPS), nx = u.x + dx / q * m, nz = u.z + dz / q * m, c = Math.floor(nz) * S.N + Math.floor(nx), a = Math.floor(u.z) * S.N + Math.floor(u.x), C = costs(S, u.s, 1); if (!C[c] || C[c] > 8 || (S._.high[c] !== S._.high[a] && !lane(S, c) && !lane(S, a))) return false; u.x = nx; u.z = nz; u.f = Math.atan2(dx, dz); u.mv = S.t; u.nx = null; return true; }
  function hit(S, u, b) {
    const d = D.u[u.k], cx = b.x + D.b[b.k].s / 2, cz = b.z + D.b[b.k].s / 2; u.f = Math.atan2(cx - u.x, cz - u.z); if (u.k === 'archer') return;
    if (u.k === 'engineer' && b.k === 'wall') { u.lad = (u.lad || 0) + 1; u.sw = S.t; if (u.lad > 45) { u.lad = 0; const c = b.z * S.N + b.x; S.lad[c] = S.t + 500; S._.ver++; S.ev.push({ k: 'ladder', s: b.s, x: b.x, z: b.z }); } return; }
    if (u.cd > 0) return; u.cd = u.k === 'engineer' ? 22 : d.rate; u.sw = S.t; hurt(S, b, d.sd * (b.k === 'tower' ? .5 : 1), u.s); if (b.k !== 'keep' || S.t % 3 === 0) S.ev.push({ k: 'hit', x: cx, z: cz, big: u.k === 'engineer' });
  }
  function battle(S) {
    for (const u of S.units) if (!u.dead) unit(S, u);
    /* keep people from standing inside each other */
    const cell = new Map(); for (const u of S.units) { const c = Math.floor(u.z) * S.N + Math.floor(u.x); const o = cell.get(c); if (o) { const dx = u.x - o.x || .01 * (u.id % 5 - 2), dz = u.z - o.z || .01, q = Math.hypot(dx, dz); if (q < .5) { const nx = u.x + dx / q * .03, nz = u.z + dz / q * .03; if (Math.floor(nx) === Math.floor(u.x) && Math.floor(nz) === Math.floor(u.z)) { u.x = nx; u.z = nz; } } } else cell.set(c, u); }
    for (const h of S.shots) if (h.a <= S.t) { h.done = 1; const v = S.units.find(v => v.id === h.e); if (v && !v.dead && Math.hypot(v.x - h.tx, v.z - h.tz) < 1.6) wound(S, v, h.d * (h.h ? 1.25 : 1) * D.u[v.k].arm * (lvl(S, v) ? .5 : 1), h.s); } S.shots = S.shots.filter(h => !h.done);
    if (S.t % 12 === 0) for (const X of S.sides) { const k = X.keep && G.get(S, X.keep); if (!k) continue; let q = 8, f = null; for (const v of S.units) if (v.s !== X.id) { const e = Math.hypot(v.x - k.x - 2.5, v.z - k.z - 2.5); if (e < q) { q = e; f = v; } } if (f) S.shots.push({ x: k.x + 2.5, z: k.z + 2.5, h: 2, e: f.id, s: X.id, tx: f.x, tz: f.z, th: 0, t: S.t, a: S.t + 7, d: 11 }); }
    if (S.t % 10 === 0) { for (const u of S.units) { const b = G.at(S, u.x, u.z); if (b && b.k === 'stakes' && b.s !== u.s) { wound(S, u, 9 * (u.k === 'knight' ? 1.6 : 1), b.s); hurt(S, b, 5); } else if (u.hp < D.u[u.k].hp && S.t - (u.hit || 0) > 150 && S.sides[u.s].keep) u.hp = Math.min(D.u[u.k].hp, u.hp + D.u[u.k].hp * .012); }
      for (const c in S.lad) { const x = c % S.N, z = (c / S.N) | 0, b = G.at(S, x, z); if (S.lad[c] < S.t || !b || S.units.some(u => u.s === b.s && Math.hypot(u.x - x - .5, u.z - z - .5) < 1.2) && !S.units.some(u => u.s !== b.s && Math.hypot(u.x - x - .5, u.z - z - .5) < 2)) { delete S.lad[c]; S._.ver++; } } }
    S.units = S.units.filter(u => !u.dead);
  }

  /* ================= attacks from beyond the map ================= */
  function wave(S, who, units, final) {
    const N = S.N, L = S._.land, h = L.me, k = L.bridges[Math.floor(rng(S) * 2)], front = rng(S) < .7; let x, z;
    if (front) { const m = L.riv(k) - 14; x = Math.round(m + k / 2); z = Math.round(m - k / 2); } else { const a = rng(S) < .5; x = a ? 3 : N - 4; z = a ? N - 6 - Math.floor(rng(S) * 8) : N - 20; }
    x = clamp(x, 3, N - 4); z = clamp(z, 3, N - 4); const L2 = slots(S, 1, x, z, 60), C = Object.keys(units); let i = 0; S.sides[1].who = who; const keep = S.sides[0].keep, slow = units.engineer ? 1.15 : 9; let n = 0;
    for (const u of C) for (let j = 0; j < units[u]; j++) { const c = L2[i++ % L2.length], v = addUnit(S, 1, u, c % N + .5, ((c / N) | 0) + .5); v.o = 'atk'; v.b = keep; v.pace = slow; n++; }
    S.wave = { who, n, final: !!final, t: S.t, x, z, lost0: S.sides[0].lost, kills0: S.sides[0].kills, lostB: 0 }; S.ev.push({ k: 'wave', who, n, x, z, line: pick(S, D.lords[who].march) });
  }
  G.callSiege = S => { if (S.siegeAt) S.siegeAt = S.t + 1; };
  function waveCheck(S) {
    if (!S.wave) return; const left = S.units.filter(u => u.s === 1); if (S.sides[1].keep) { if (!left.some(u => u.o === 'atk' || u.o === 'foe')) endWave(S); return; }
    if (left.length <= Math.floor(S.wave.n * .12) || S.t - S.wave.t > MONTH * 5 || !left.some(u => u.k !== 'archer')) { S.units = S.units.filter(u => u.s !== 1); endWave(S); }
    else for (const u of left) if (u.o === 'hold') { u.o = 'atk'; u.b = S.sides[0].keep; }
  }
  function endWave(S) { const w = S.wave; S.wave = null; S.held++; S.lad = {}; S._.ver++; S.ev.push({ k: 'held', who: w.who, n: w.n, final: w.final, lost: S.sides[0].lost - w.lost0, kills: S.sides[0].kills - w.kills0, broke: w.lostB || 0, line: pick(S, D.lords[w.who].lose) }); if (w.final) S.beat = 1; }
  function raids(S) { /* the free castle's own trouble */
    if (S.danger === 0) { S.nextRaid = Math.max(S.nextRaid, S.t + MONTH * 5); return; } if (S.wave || S.t < S.nextRaid) { if (!S.wave && S.nextRaid - S.t === MONTH) S.ev.push({ k: 'rumor' }); return; }
    const m = S.t / MONTH, pop = G.pop(S, 0), big = S.danger === 2, size = Math.min(big ? 55 : 26, (big ? 5 : 4) + pop * (big ? .19 : .09) + m * (big ? .1 : .04) + S.held * (big ? .6 : .2)), who = !big && rng(S) < .6 || m < 14 ? 'outlaws' : rng(S) < .5 ? 'maren' : 'oswin', u = {}, k = D.lords[who].taste, f = who === 'outlaws' ? 1 : 1 - clamp(S.mood[who], -3, 3) * .08;
    for (const t in k) { const n = Math.round(size * f * k[t] * (t === 'engineer' ? .8 : 1)); if (n && (big || t !== 'engineer')) u[t] = n; } if (G.before) G.before(S); wave(S, who, u); S.nextRaid = S.t + MONTH * (big ? 7 : 9) + Math.floor(rng(S) * MONTH * 3);
  }

  /* ================= bargaining ================= */
  function offers(S) {
    const who = S._.def.offers; if (!who) return; if (S.offer) { if (S.t > S.offer.end) S.offer = null; return; } if (S.t < S.nextOffer || S.wave) return; S.nextOffer = S.t + MONTH * (5 + Math.floor(rng(S) * 4)); const w = pick(S, who); if (S.sides[1].who === w && S.sides[1].keep && !S.sides[1].alive) return; if (S._.def.rival && !S.sides[1].alive) return;
    const X = S.sides[0], late = S.t > MONTH * 14 && (S._.def.rival || S.danger > 0 || S.id !== 'free');
    if (late && rng(S) < .35) { S.offer = { who: w, fee: Math.round((50 + X.gold * .15) / 10) * 10, end: S.t + MONTH }; S.ev.push({ k: 'offer' }); return; }
    const need = Object.keys(D.goods).filter(g => G.def(S.id).allow === 'all' || ['wood', 'stone', 'wheat', 'apples', 'bread', 'ale'].includes(g)).sort((a, b) => X.goods[a] * D.goods[a].buy - X.goods[b] * D.goods[b].buy), give = need[Math.floor(rng(S) * 4)], have = need.filter(g => X.goods[g] >= 24 && g !== give).pop(), v = (w === 'oswin' ? 1.15 : .95) + S.mood[w] * .06, n = Math.max(4, Math.round(160 / D.goods[give].buy));
    const o = { who: w, give, n, end: S.t + MONTH }; if (have && rng(S) < .7) { o.want = have; o.wn = Math.min(X.goods[have], Math.max(4, Math.round(n * D.goods[give].buy * .72 / D.goods[have].buy / v))); } else o.gold = Math.round(n * D.goods[give].buy * .8 / v); S.offer = o; S.ev.push({ k: 'offer' });
  }
  G.answer = function (S, yes) { const o = S.offer, X = S.sides[0]; if (!o) return ''; const L = D.lords[o.who];
    if (yes) { if (o.fee ? X.gold < o.fee : o.gold ? X.gold < o.gold : X.goods[o.want] < o.wn) return 'short'; if (o.fee) { X.gold -= o.fee; S.nextRaid += MONTH * 4; if (S.sides[1].ai) S.sides[1].ai.atk += MONTH * 4; } else { if (o.gold) X.gold -= o.gold; else X.goods[o.want] -= o.wn; X.goods[o.give] += o.n; } S.mood[o.who] = Math.min(3, S.mood[o.who] + 1); }
    else { S.mood[o.who] = Math.max(-3, S.mood[o.who] - (o.fee ? 1 : .5)); if (o.fee) { S.nextRaid -= MONTH; if (S.sides[1].ai) S.sides[1].ai.atk -= MONTH; } } S.offer = null; return pick(S, yes ? L.yes : L.no); };

  /* ================= goals ================= */
  G.goal = function (S, g) { const X = S.sides[0]; switch (g.k) {
    case 'build': { const n = G.count(S, 0, g.b); return { n: Math.min(n, g.n), of: g.n, t: `Build ${g.n} ${D.b[g.b].n.toLowerCase()}s` }; }
    case 'pop': { const n = G.pop(S, 0) + G.army(S, 0); return { n: Math.min(n, g.n), of: g.n, t: `Have ${g.n} people` }; }
    case 'have': { const n = Math.floor(g.made ? X.total[g.g] || 0 : X.goods[g.g]); return { n: Math.min(n, g.n), of: g.n, t: g.made ? `Dig ${g.n} ${g.g}` : `Store ${g.n} ${g.g}` }; }
    case 'army': { const n = G.army(S, 0, g.u); return { n: Math.min(n, g.n), of: g.n, t: `Train ${g.n} ${D.u[g.u].pl.toLowerCase()}` }; }
    case 'gold': return { n: Math.min(Math.floor(X.gold), g.n), of: g.n, t: `Have ${g.n} gold` };
    case 'spirits': return { n: Math.min(Math.round(X.spirits), g.n), of: g.n, t: `Raise Spirits to ${g.n}` };
    case 'siege': return { n: S.beat ? 1 : 0, of: 1, t: `Hold against ${g.who === 'outlaws' ? 'the raiders' : D.lords[g.who].n}` };
    case 'raze': return { n: S.sides[1].alive ? 0 : 1, of: 1, t: `Bring down ${D.lords[S._.def.rival].n}'s keep` }; } };
  function goals(S) { const L = S._.def.goals; S.done = S.done || []; if (!L.length) { rank(S); return; } let all = true; L.forEach((g, i) => { if (S.done[i]) return; const p = G.goal(S, g); if (p.n >= p.of) { S.done[i] = 1; S.ev.push({ k: 'goal', t: p.t, last: i === L.length - 1 }); } else if (g.k !== 'siege') all = false; });
    const sg = L.find(g => g.k === 'siege'); if (sg && all && !S.siegeAt && !S.beat) { S.siegeAt = S.t + 1500; S.ev.push({ k: 'ready', who: sg.who }); }
    if (sg && S.siegeAt && S.t >= S.siegeAt && !S.wave && !S.beat && S.siegeAt > 0) { S.siegeAt = -1; if (G.before) G.before(S); wave(S, sg.who, sg.units, true); }
    if (L.every((g, i) => S.done[i]) && S.phase === 'play') { S.phase = 'won'; S.ev.push({ k: 'won' }); } }
  G.stars = S => { const p = S._.def.par || 99, m = S.t / MONTH; return 1 + (S.minSp >= 40 ? 1 : 0) + (m <= p * 1.35 ? 1 : 0); };
  G.has = (S, k) => { const X = S.sides[0]; return k === 'pop' ? G.pop(S, 0) + G.army(S, 0) : k === 'forts' ? S.b.filter(b => b.s === 0 && D.b[b.k].fort).length : k === 'army' ? G.army(S, 0) : k === 'held' ? S.held : k === 'gold' ? Math.floor(X.gold) : k === 'spirits' ? Math.round(X.spirits) : Math.floor(X.goods[k]); };
  function rank(S) { const r = D.ranks[S.rank + 1]; if (!r) return; for (const k in r.need) if (G.has(S, k) < r.need[k]) return; S.rank++; S.sides[0].gold += r.gift; S.ev.push({ k: 'rank', n: r.n, gift: r.gift }); }

  /* ================= the computer's hand ================= (rival lords, and the practice bot) */
  function spot(S, s, k, inside, R) { const X = S.sides[s], K = G.get(S, X.keep), n = D.b[k].s, cx = K.x + 2, cz = K.z + 2; let best = null, q = 1e9; const near = k === 'woodcutter' ? toTrees(S, s) : null, V = D.b[k].on ? 26 : 17, st = nearest(S, s, D.b[k].make && !isFood(D.b[k].make.out) || k === 'woodcutter' ? 'stockpile' : 'granary', cx, cz) || K, reach1 = toB(S, K, s);
    for (let z = cz - V; z <= cz + V; z++) for (let x = cx - V; x <= cx + V; x++) { const m = Math.max(Math.abs(x + n / 2 - cx - .5), Math.abs(z + n / 2 - cz - .5)) + n / 2; if (inside ? m > R - 1 : m - n < R + 1.2 && !(D.b[k].on && m < R - .6)) continue; const e = near ? near[z * S.N + x] * 1.5 + Math.hypot(x - st.x, z - st.z) : Math.hypot(x - st.x, z - st.z); if (e >= q || G.why(S, s, k, x, z)) continue;
      let ok = true; if (!D.b[k].on) for (let j = -1; j <= n && ok; j++) for (let i = -1; i <= n; i++) { const c = (z + j) * S.N + x + i, id = S._.occ[c]; if (id && !(D.b[k].grow)) { ok = false; break; } } if (!ok || reach1[(z) * S.N + x] === INF) continue; q = e; best = [x, z]; } return best; }
  function ringPlan(S, s) { const L = S.sides[s].ai.bot ? { ring: 9, towers: 6 } : D.lords[S.sides[s].who], K = G.get(S, S.sides[s].keep), R = L.ring, cx = K.x + 2, cz = K.z + 2, T1 = [], dir = s === 0 ? -1 : 1, P = [];
    /* gates face the river and the fields */ P.push(['gate', cx - 1, cz + dir * R - 1, 0], ['gate', cx - dir * R - 1, cz - 1, 1]); const co = [[-R, -R], [R - 1, -R], [-R, R - 1], [R - 1, R - 1]]; if (L.towers > 4) co.push([-R, 3], [R - 1, -4], [4, dir > 0 ? -R : R - 1], [-5, dir * R - (dir > 0 ? 1 : 0)]); for (const [x, z] of co.slice(0, L.towers)) P.push(['tower', cx + x, cz + z, 0]);
    for (let i = -R; i <= R; i++) for (const [x, z] of [[i, dir * R], [-dir * R, i], [i, -dir * R], [dir * R, i]]) if (!P.slice(0, 2).some(q => cx + x >= q[1] && cx + x < q[1] + 3 && cz + z >= q[2] && cz + z < q[2] + 3)) P.push(['wall', cx + x, cz + z, 0]); return P; }
  function ai(S, X) {
    const A = X.ai, s = X.id, n = k => G.count(S, s, k), g = X.goods, m = S.t / MONTH, pop = G.pop(S, s), idle = G.idle(S, s), food = G.held(S, s, true), can1 = k => (s !== 0 || can(S, k)); const L = A.bot ? { ring: 9, taste: { archer: .45, spear: .3, knight: .15, engineer: .1 } } : D.lords[X.who];
    if (S.t % 40 === s * 7) {
      /* keep Spirits just high enough, tax the rest */ const f = G.factors(S, s); let sum = 0; for (const k in f) if (k !== 'Taxes') sum += f[k]; let t = 0; for (let i = 0; i < D.tax.length; i++) if (sum + D.tax[i].sp >= (X.spirits > 82 ? -4 : X.spirits > 70 ? 0 : 2)) t = i; X.tax = t; X.ration = food < pop * .4 ? 1 : food > pop * 5 ? 3 : 2;
      for (const b of S.b) if (b.s === s && D.b[b.k].w) b.pri = food < pop * 1.6 && ['orchard', 'wheat', 'mill', 'bakery'].includes(b.k) ? 1 : 0;
      const want = []; const W = (k, c, inside) => { if (can1(k) && n(k) < c) want.push([k, inside]); };
      const eat = pop + G.army(S, s); W('woodcutter', 2); W('orchard', can1('bakery') ? 1 : 2); if (g.flour > 24) W('bakery', Math.min(4, n('bakery') + 1), 1); if (food < pop * 2 && pop > 30 && g.flour < 10) W('wheat', Math.ceil(pop / 14)); W('woodcutter', 3); if (pop >= G.room(S, s) - 2 && food > pop) W('house', n('house') + 1, 1); if (idle > 0) { if (!can1('bakery')) W('orchard', Math.ceil(eat / 11)); W('quarry', 1); W('wheat', 1); if (n('wheat')) W('mill', 1, 1); if (n('mill')) W('bakery', 1, 1); W('orchard', 2); if (m > 3) { W('barracks', 1, 1); W('spearwright', 1, 1); W('bowyer', 1, 1); } W('woodcutter', 4); W('wheat', 2); W('market', 1, 1); if (m > 5) { W('quarry', 2); W('mine', 1); } W('wheat', 3); if (n('bakery') && n('wheat') > 2) { W('brewery', 1, 1); W('inn', Math.ceil(pop / 32), 1); } if (m > 4) { W('barracks', 1, 1); W('spearwright', 1, 1); W('bowyer', 1, 1); W('mine', 2); W('bakery', 2, 1); W('wheat', 4); W('bowyer', 2, 1); } }
      const thrift = A.bot && S._.def.goals.some((q, i) => q.k === 'gold' && !(S.done && S.done[i])); if (X.gold > 150 && !(thrift && n('garden') > 2)) W('garden', 5, 1);
      let saving = false; A.bad = A.bad || {}; for (const [k, inside] of want) { if (A.bad[k] > S.t) continue; const c = G.cost(k), sh = G.short(S, s, c); if (sh) { if (sh === 'wood' && n('woodcutter') < 1) X.goods.wood += 4; saving = true; break; } const p = spot(S, s, k, inside, L.ring) || (inside && spot(S, s, k, 0, L.ring)); if (!p) { A.bad[k] = S.t + MONTH * 2; continue; } G.build(S, s, k, p[0], p[1], 0); break; }
      if (m > 1.5) { let keepS = n('barracks') || !can1('barracks') ? 0 : 14, bn = 0; for (const [k, x, z, r] of ringPlan(S, s)) { if (!can1(k)) continue; if (g.stone < (D.b[k].cost.stone || 0) + keepS || (saving && k === 'gate')) break; const e = G.build(S, s, k, x, z, r); if (k === 'gate' && e.startsWith('Not enough')) break; if (!e && ++bn > 7) break; } }
      for (const b of S.b) if (b.s === s && b.hp < D.b[b.k].hp * .7 && !S.wave) G.repair(S, b);
      if (n('market')) { if (g.iron > 24) G.trade(S, s, 'iron', -(g.iron - 24)); if (g.stone > 90) G.trade(S, s, 'stone', -20); if (g.wood > 90) G.trade(S, s, 'wood', -30); if (g.ale > 60) G.trade(S, s, 'ale', -20); if (food < pop * .6 && X.gold > 60) G.trade(S, s, 'bread', 10); if (g.wood < 10 && X.gold > 100) G.trade(S, s, 'wood', 14); if (X.gold > 260 && !thrift) { const w = ['bows', 'spears', 'iron'].sort((a, b) => g[a] - g[b])[0]; G.trade(S, s, w, 4); } }
      if (n('barracks') && (food > pop || pop > 24)) { const cap = Math.min(A.bot ? S._.def.rival ? 52 : 34 : L.cap[0] + m * .6, A.bot ? 60 : L.cap[1]), tot = G.army(S, s); if (tot < (thrift ? Math.min(cap, 16) : cap) && pop > 14) { const ks = Object.keys(L.taste).filter(k => s !== 0 || S._.def.troops.includes(k)).sort((a, b) => G.army(S, s, a) / L.taste[a] - G.army(S, s, b) / L.taste[b]); for (const k of ks) { if (G.army(S, s, k) > 2 + (tot + 4) * L.taste[k] * 1.4) continue; if (!G.recruit(S, s, k)) break; } } }
      { /* everyone at home turns out when enemies get close */ const K = G.get(S, X.keep), near = S.units.filter(v => v.s !== s && !lvl(S, v) && Math.hypot(v.x - K.x - 2.5, v.z - K.z - 2.5) < L.ring + 5); if (near.length) for (const u of S.units) if (u.s === s && u.k !== 'archer' && u.k !== 'engineer' && u.o !== 'atk' && !u.e) { u.o = 'foe'; u.e = near[u.id % near.length].id; u.nx = null; } }
      if (A.bot) man(S, s);
      else { man(S, s, .5); const mine = S.units.filter(u => u.s === s), go = mine.filter(u => u.o !== 'atk'); if (S.t > A.atk && mine.length >= 8 && !S.wave && S.sides[0].keep) { const keepN = Math.floor(mine.length * (L.style === 'hoard' ? .35 : .4)), arr = go.sort((a, b) => lvl(S, a) - lvl(S, b) || a.id - b.id), send = arr.slice(0, Math.max(5, arr.length - keepN)); let goal = S.sides[0].keep; if (L.style === 'trade' && A.n % 2 === 0) { const T1 = S.b.filter(b => b.s === 0 && ['wheat', 'orchard', 'quarry', 'mine', 'woodcutter'].includes(b.k)); if (T1.length) goal = pick(S, T1).id; }
          if (G.before) G.before(S); for (const u of send) { u.o = 'atk'; u.b = goal; u.pace = 1.2; } A.n++; A.atk = S.t + MONTH * L.every; S.wave = { who: X.who, n: send.length, t: S.t, x: G.get(S, X.keep).x, z: G.get(S, X.keep).z, lost0: S.sides[0].lost, kills0: S.sides[0].kills, lostB: 0 }; S.ev.push({ k: 'wave', who: X.who, n: send.length, x: S.wave.x, z: S.wave.z, line: pick(S, L.march) }); }
        else if (!S.wave) { /* home again, defend */ const K = G.get(S, X.keep); for (const u of go) if (u.o === 'hold' && !lvl(S, u) && Math.hypot(u.x - K.x, u.z - K.z) > 14) muster(S, u); } }
    }
  }
  function man(S, s, part) { const spots = []; for (const b of S.b) if (b.s === s && (b.k === 'tower' || b.k === 'gate')) { const n = D.b[b.k].s; for (let i = 0; i < 4; i++) spots.push([b.x + (i % 2) * (n - 1), b.z + (i >> 1) * (n - 1)]); } if (!spots.length) return; let i = 0; for (const u of S.units) if (u.s === s && u.k === 'archer' && u.o !== 'atk') { const p = spots[(i * 5) % spots.length]; i++; if (part && i > spots.length) break; if ((u.tx !== p[0] || u.tz !== p[1]) && !u.set) { u.o = 'go'; u.tx = p[0]; u.tz = p[1]; u.set = 1; u.nx = null; } } }

  /* ================= one step ================= */
  G.tick = function (S) {
    if (S.phase === 'lost') return; S.t++; if (S.t % 10 === 0) { assign(S); for (const X of S.sides) if (X.alive && X.keep) town(S, X); goals(S); waveCheck(S); if (S.id === 'free') raids1(S); offers(S); if (S.phase === 'lost') return; }
    if (S.t % MONTH === 0) month(S);
    for (let i = 0; i < S.people.length; i++) person(S, S.people[i]);
    if (S.units.length || S.shots.length) battle(S); if (S.phase === 'lost') return;
    for (const X of S.sides) if (X.ai && X.alive) ai(S, X);
  };
  const raids1 = S => raids(S);

  /* ================= advice ================= the one thing most worth knowing now */
  G.advice = function (S) {
    const X = S.sides[0], f = G.factors(S, 0), food = G.held(S, 0, true), pop = G.pop(S, 0), mouths = pop + G.army(S, 0), n = k => G.count(S, 0, k), eat = mouths * D.EAT * D.ration[X.ration].k; let d = 0; for (const k in f) d += f[k];
    if (S.wave) return ''; const bak = S.b.find(b => b.s === 0 && b.k === 'bakery' && b.no), mil = S.b.find(b => b.s === 0 && b.k === 'mill' && b.no);
    if (food < eat * 1.5 && S.t > MONTH) { if (bak && mil) return 'Bread is running low: the mill has no wheat.'; if (bak) return 'Bread is running low: the bakery has no flour.'; return 'Food will run out soon. Grow more, or cut rations for a while.'; }
    if (S.b.some(b => b.s === 0 && b.no && b.no.startsWith('Walled'))) return 'Someone is walled off from their work. Add a gatehouse.';
    for (const b of S.b) if (b.s === 0 && b.no && b.no.startsWith('No room')) return `${b.no} Build another ${D.b[b.k].grow === 'apples' || b.k === 'bakery' ? 'granary, or give hearty rations' : 'stockpile, or spend some'}.`;
    if (!n('woodcutter')) return 'Build a woodcutter near the trees. Almost everything needs wood.'; if (!n('orchard') && !n('wheat')) return 'Your people need food. Plant an orchard on dark soil.';
    if (d < 0 && X.spirits < 55) { const w = Object.keys(f).sort((a, b) => f[a] - f[b])[0]; return { Taxes: 'Spirits are falling because of taxes.', Food: 'Spirits are falling because people are hungry.', Crowding: 'Spirits are falling because homes are crowded. Build a house.' }[w] || 'Spirits are falling.'; }
    if (pop >= G.room(S, 0) && pop < D.POP_MAX) return 'Every bed is taken. Build a house so more people can come.'; const nb = S.b.filter(b => b.s === 0 && b.on && D.b[b.k].w && !b.w.length).length; if (nb && !G.idle(S, 0)) return `${nb} building${nb > 1 ? 's have' : ' has'} nobody to work in ${nb > 1 ? 'them' : 'it'}.`;
    const wl = S.b.find(b => b.s === 0 && b.no && b.no.startsWith('Waiting')); if (wl) return `The ${D.b[wl.k].n.toLowerCase()} is ${wl.no.toLowerCase()}`; return ''; };

  root.CWG = G; if (typeof module !== 'undefined') module.exports = G;
})(typeof window !== 'undefined' ? window : globalThis);
