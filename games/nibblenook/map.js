'use strict';
/* ============ Nibble Nook · map ============
   Paints the island from the real terrain (NNWorld.BOUNDS, H, waterAt, areaAt), a few rows at a time so the game never
   stalls, keeps the picture, and recolours it only when the season changes. Draws it as the small round corner map or as
   the large overlay, which can be zoomed and dragged. North is up. Exposes window.NNMap.
   No island coordinates live here: every position comes from NNWorld / NN_WORLDDATA. */
(function(){
  const PPU = 3;                    // painted pixels per world unit (the corner map needs about 3.2 on a sharp phone screen)
  const MINI_SPAN = 69, MINI_MARKS = 36;   // the corner map shows half as much again as it used to (46 and 24)
  const STRIP = 32, BUDGET = 5, TICK = 14; // rows painted at a time; milliseconds of work per slice; pause between slices
  const ZKEY = 'nibblenook-mapzoom';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const DATA = () => window.NN_WORLDDATA || {};

  /* ---------------- the painted picture ---------------- */
  let Bd = null, BW = 0, BH = 0, NX = 0, NZ = 0;
  let base = null, bg = null, cls = null, clsRows = 0, hA = null, hB = null, hRow = -1, strip = null, pal = null;
  const stat = { ms: 0, n: 0, max: 0 }; let season = -1, job = null, timer = 0, stepT = 0, coarse = false, roofList = null, treeList = null;
  const C = { SEA: 0, SHALLOW: 1, REEF: 2, CAVE1: 3, CAVE2: 4, DEEP: 5, FRESH: 6, FALL: 7, SAND: 8, GRASS: 9, HIGH: 10, PEAK: 11, ROCK: 12, ISLET: 13, MARSH: 14, MEADOW: 15, WOODS: 16, FIELD: 17, PINES: 18, CLIFF: 32 };
  const AREA = { woods: C.WOODS, pines: C.PINES, meadow: C.MEADOW, marsh: C.MARSH, field: C.FIELD, peak: C.PEAK, high: C.HIGH, beach: C.SAND, lawn: C.GRASS };
  function setup() {
    const W = NNWorld; Bd = W.BOUNDS; if (!Bd) Bd = { x0: -60, x1: 60, z0: -60, z1: 60 };
    BW = Bd.x1 - Bd.x0; BH = Bd.z1 - Bd.z0; NX = Math.round(BW * PPU); NZ = Math.round(BH * PPU);
    base = document.createElement('canvas'); base.width = NX; base.height = NZ; bg = base.getContext('2d');
    bg.fillStyle = '#5cb2d0'; bg.fillRect(0, 0, NX, NZ);
    cls = new Uint8Array(NX * NZ); hA = new Float32Array(NX); hB = new Float32Array(NX); strip = bg.createImageData(NX, STRIP);
  }
  function palette(s) {
    const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
    const grass = [[158, 208, 112], [134, 196, 92], [214, 180, 96], [232, 240, 244]][s], high = [[190, 224, 138], [166, 214, 116], [228, 200, 126], [246, 250, 252]][s], snow = s === 3;
    const p = [];
    p[C.SEA] = [92, 178, 208]; p[C.SHALLOW] = [128, 206, 222]; p[C.REEF] = [150, 226, 214]; p[C.CAVE1] = [176, 176, 240]; p[C.CAVE2] = [124, 150, 218]; p[C.DEEP] = [70, 150, 196];
    p[C.FRESH] = [96, 190, 224]; p[C.FALL] = [236, 250, 255]; p[C.SAND] = [242, 222, 168]; p[C.GRASS] = grass; p[C.HIGH] = high; p[C.PEAK] = mix(high, [255, 255, 255], .3);
    p[C.ROCK] = [170, 164, 180]; p[C.ISLET] = [226, 212, 176];
    p[C.MARSH] = snow ? [212, 226, 224] : mix(grass, [118, 140, 96], .5); p[C.MEADOW] = snow ? [240, 246, 246] : mix(grass, [226, 228, 110], .38);
    p[C.WOODS] = snow ? [218, 230, 232] : mix(grass, [70, 140, 70], .3); p[C.FIELD] = snow ? [238, 240, 236] : mix(grass, [232, 208, 120], .5); p[C.PINES] = snow ? [206, 222, 222] : mix(high, [70, 132, 96], .42);
    const t = new Uint8Array(64 * 3);
    for (let i = 0; i < 64; i++) { const c = p[i & 31] || p[C.SEA], k = i & C.CLIFF ? .62 : 1; t[i * 3] = c[0] * k; t[i * 3 + 1] = c[1] * k; t[i * 3 + 2] = c[2] * k; }
    return t;
  }
  function kind(x, z, h) {
    const W = NNWorld, w = W.waterAt(x, z);
    if (w) { const t = w.type; return t === 'reef' ? C.REEF : t === 'cave' ? (h > -1.9 ? C.CAVE1 : C.CAVE2) : t === 'deep' ? C.DEEP : t === 'sea' || t === 'pier' || t === 'open' ? (h > -1.4 ? C.SHALLOW : C.SEA) : t === 'fall' ? C.FALL : C.FRESH; }
    const V = W.CAVE; if (V && Math.hypot(x - V.x, z - V.z) < V.r + 2) return (h > .45 ? C.ROCK : C.ISLET) | 64;      // the sea cave islet: grey rock, pale beach
    if (h < .62) return C.SAND | 64;
    const a = W.areaAt ? W.areaAt(x, z) : null; return (AREA[a] || (h > 2.6 ? C.HIGH : C.GRASS)) | 64;
  }
  function heights(out, j, step) { const W = NNWorld, z = Bd.z0 + (Math.min(NZ - 1, j) + .5) / PPU; for (let i = 0; i < NX; i += step) out[i] = W.H(Bd.x0 + (i + .5) / PPU, z); }
  function classRow(j) {                       // works out what every pixel of one row is, once; kept in cls
    if (hRow !== j) heights(hA, j, 1); heights(hB, j + 1, 1);
    const z = Bd.z0 + (j + .5) / PPU, o = j * NX, lim = 1.07 / PPU;
    for (let i = 0; i < NX; i++) { const h = hA[i]; let c = kind(Bd.x0 + (i + .5) / PPU, z, h);
      if (c & 64) { c &= 63; if (Math.abs(h - hA[i + 1 < NX ? i + 1 : i]) + Math.abs(h - hB[i]) > lim) c |= C.CLIFF; }
      cls[o + i] = c; }
    const t = hA; hA = hB; hB = t; hRow = j + 1; clsRows = j + 1;
  }
  function paintStrip(j0, j1) {                // colours rows j0..j1 from cls and puts back whatever is drawn over the land there
    const d = strip.data; let k = 0;
    for (let j = j0; j < j1; j++) { const o = j * NX; for (let i = 0; i < NX; i++) { const c = cls[o + i] * 3; d[k] = pal[c]; d[k + 1] = pal[c + 1]; d[k + 2] = pal[c + 2]; d[k + 3] = 255; k += 4; } }
    bg.putImageData(strip, 0, j0, 0, 0, NX, j1 - j0); over(j0, j1);
  }
  function rough() {                           // a quick blurry first picture (one sample every 3 units), so the map is never blank for long
    const st = PPU * 3, cw = Math.ceil(NX / st), ch = Math.ceil(NZ / st), c = document.createElement('canvas'); c.width = cw; c.height = ch;
    const g = c.getContext('2d'), im = g.createImageData(cw, ch), d = im.data; let k = 0;
    for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) { const x = Bd.x0 + (i + .5) * st / PPU, z = Bd.z0 + (j + .5) * st / PPU, q = (kind(x, z, NNWorld.H(x, z)) & 31) * 3; d[k] = pal[q]; d[k + 1] = pal[q + 1]; d[k + 2] = pal[q + 2]; d[k + 3] = 255; k += 4; }
    g.putImageData(im, 0, 0); bg.imageSmoothingEnabled = true; bg.drawImage(c, 0, 0, cw, ch, 0, 0, cw * st, ch * st); c.width = c.height = 0; over(0, NZ);
  }
  const u = x => (x - Bd.x0) * PPU, v = z => (z - Bd.z0) * PPU;
  function lists() {
    const W = NNWorld, S = W.SPOTS, D = DATA(), ST = D.STANDINS || {}; roofList = [];
    for (const k in S) { const s = S[k]; if (s && typeof s.x === 'number' && s.w && s.d) roofList.push({ x: s.x, z: s.z, w: s.w, d: s.d, col: (ST[k] && ST[k].roof) || '#b8814e' }); }
    const sq = (s, col, k, a) => { if (s && typeof s.x === 'number') roofList.push({ x: s.x, z: s.z, w: (s.r || 3) * k, d: (s.r || 3) * k, col, a }); };
    sq(S.museum, '#b8604a', 1.7); sq(S.shop, '#d89a3c', 1.6); sq(S.nook, '#d84a3a', 1.35); for (const c of S.lane || []) sq(c, '#d8a05a', 1.35, .6);
    treeList = (W.trees || []).slice().sort((a, b) => a.z - b.z);
  }
  function over(j0, j1) {                      // paths, decks, roofs and trees, only inside rows j0..j1
    const W = NNWorld, D = DATA(), g = bg, S = W.SPOTS, snow = season === 3; if (!roofList) lists();
    g.save(); g.beginPath(); g.rect(0, j0, NX, j1 - j0); g.clip(); g.lineCap = g.lineJoin = 'round';
    g.fillStyle = snow ? '#e6e2da' : '#e2d6c0'; for (const P of D.PAVED || []) { g.beginPath(); g.arc(u(P.x), v(P.z), P.r * PPU, 0, 7); g.fill(); }
    const line = (p, wd, col) => { g.strokeStyle = col; g.lineWidth = wd * PPU; g.beginPath(); p.forEach((q, i) => { const x = q.x != null ? q.x : q[0], z = q.z != null ? q.z : q[1]; i ? g.lineTo(u(x), v(z)) : g.moveTo(u(x), v(z)); }); g.stroke(); };
    const roads = D.ROADS || [];
    for (const p of W.PATHS || []) if (!roads.includes(p)) line(p, 1.25, 'rgba(216,188,138,.85)');
    for (const p of W.AQUA_PATHS || []) line(p, 1.25, 'rgba(216,188,138,.85)');
    for (const p of W.PATHS || []) if (roads.includes(p)) line(p, 2.3, 'rgba(224,192,134,.97)');
    for (const q of W.DECKS || []) { if (q.proj === 'bridge' || q.proj === 'lift') continue; if (q.line && q.pts) line(q.pts, q.w || 2, '#a8703c'); else { g.fillStyle = '#a8703c'; g.fillRect(u(q.x0), v(q.z0), (q.x1 - q.x0) * PPU, (q.z1 - q.z0) * PPU); } }
    works(g, snow);
    g.lineWidth = 1.5; g.strokeStyle = 'rgba(74,53,38,.8)';
    for (const r of roofList) { const y = v(r.z - r.d / 2), hh = r.d * PPU; if (y > j1 + 2 || y + hh < j0 - 2) continue; g.globalAlpha = r.a || 1; g.fillStyle = snow ? '#eef3f6' : r.col; g.beginPath(); g.roundRect(u(r.x - r.w / 2), y, r.w * PPU, hh, 2.5); g.fill(); g.stroke(); } g.globalAlpha = 1;
    if (S.tank) { const T = S.tank; g.fillStyle = '#8fe6f2'; g.beginPath(); g.arc(u(T.x), v(T.z), (T.r || 3) * .7 * PPU, 0, 7); g.fill(); g.stroke(); }
    if (W.aquaHall) { const A = W.aquaHall;   // the aquarium hall: its roof, and the glass dome over the entrance
      g.fillStyle = snow ? '#eef3f6' : '#b8814e'; g.beginPath(); g.roundRect(u(A.x - A.hw - .5), v(A.z - A.hd - .5), (A.hw * 2 + 1) * PPU, (A.hd * 2 + 1) * PPU, 2.5); g.fill(); g.stroke();
      g.fillStyle = '#8fe6f2'; g.beginPath(); g.arc(u(A.domeX), v(A.z), 1.75 * PPU, 0, 7); g.fill(); g.stroke(); }
    const leaf = ['#5ea848', '#4a943c', '#cc7a34', '#a8bcb8'][season], pine = snow ? '#7fa094' : '#3f8458', z0 = Bd.z0 + j0 / PPU - 3, z1 = Bd.z0 + j1 / PPU + 3;
    for (const t of treeList) { if (t.z < z0) continue; if (t.z > z1) break; g.fillStyle = t.kind === 1 ? pine : leaf; g.beginPath(); g.arc(u(t.x), v(t.z), (t.kind === 1 ? 1.25 : 1.55) * (t.s || 1) * PPU, 0, 7); g.fill(); }
    g.restore();
  }
  /* the family's finished projects, drawn as the places they are: the bridge as a bridge, the lift as a marked way up the cliff,
     the boathouse, greenhouse, windmill and observatory as roofs (the jetty is a deck like any other; the lamp room is the lighthouse) */
  const built = id => { const W = NNWorld; return !!(W.projectState && W.projectState(id) === 'built'); };
  function works(g, snow) {
    const W = NNWorld, K = W.works ? W.works() : null; if (!K) return; const ink = 'rgba(74,53,38,.85)';
    if (built('bridge')) { const B = K.bridge, x0 = u(B.x0), x1 = u(B.x1), z = v(B.z), hw = B.hw * PPU, bay = 1.8 * PPU;
      g.fillStyle = '#c8935a'; g.strokeStyle = ink; g.lineWidth = 1.5; g.beginPath(); g.roundRect(x0, z - hw, x1 - x0, hw * 2, 2); g.fill(); g.stroke();
      g.beginPath(); g.rect(u(B.cx) - bay, z - hw - 1.4 * PPU, bay * 2, 1.4 * PPU); g.fill(); g.stroke(); g.fillStyle = '#c8935a'; g.fillRect(u(B.cx) - bay + 1, z - hw - 1, bay * 2 - 2, 3);
      g.strokeStyle = 'rgba(122,82,50,.7)'; g.lineWidth = 1; for (let x = x0 + 3; x < x1 - 1; x += 3) { g.beginPath(); g.moveTo(x, z - hw + 1.5); g.lineTo(x, z + hw - 1.5); g.stroke(); }
      g.fillStyle = '#f0c850'; for (const x of [x0, x1]) for (const sz of [-1, 1]) { g.beginPath(); g.arc(x, z + sz * hw, 1.8, 0, 7); g.fill(); } }
    if (built('lift')) { const F = K.lift, x = u(F.x), z0 = v(F.zt - 1.3), z1 = v(F.zc + 1.1), hw = 1.1 * PPU;
      g.fillStyle = '#c8935a'; g.strokeStyle = ink; g.lineWidth = 1.5; g.beginPath(); g.roundRect(x - hw, z0, hw * 2, z1 - z0, 2); g.fill(); g.stroke();
      g.strokeStyle = '#7a5232'; g.lineWidth = 1.2; for (let z = z0 + 2.5; z < z1 - 1; z += 3) { g.beginPath(); g.moveTo(x - hw + 1.5, z); g.lineTo(x + hw - 1.5, z); g.stroke(); }
      g.fillStyle = snow ? '#eef3f6' : '#a8583a'; g.strokeStyle = ink; g.lineWidth = 1.5; g.beginPath(); g.roundRect(x - 1.75 * PPU, v(F.zc - 1.75), 3.5 * PPU, 3.5 * PPU, 2); g.fill(); g.stroke(); }
    const at = id => W.works().at(id), roof = (id, w, d, col, round) => { if (!built(id)) return null; const p = at(id), dz = id === 'boathouse' ? -.4 : 0; g.fillStyle = snow ? '#eef3f6' : col; g.strokeStyle = ink; g.lineWidth = 1.5; g.beginPath();
      if (round) g.arc(u(p.x), v(p.z), w / 2 * PPU, 0, 7); else g.roundRect(u(p.x - w / 2), v(p.z + dz - d / 2), w * PPU, d * PPU, 2.5); g.fill(); g.stroke(); return p; };
    roof('boathouse', 5.9, 4.4, '#3f6fb0'); { const p = roof('greenhouse', 5.6, 4.1, '#bfe8e0'); if (p) { g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 1; g.beginPath(); g.moveTo(u(p.x - 2.8), v(p.z)); g.lineTo(u(p.x + 2.8), v(p.z)); for (let k = -2; k <= 2; k++) { g.moveTo(u(p.x + k * .9), v(p.z - 2)); g.lineTo(u(p.x + k * .9), v(p.z + 2)); } g.stroke(); } }
    { const p = roof('windmill', 4.4, 0, '#a8583a', 1); if (p) { g.strokeStyle = '#f6ecd2'; g.lineWidth = 2.2; g.lineCap = 'butt'; g.beginPath(); for (const [ax, az] of [[1, .45], [-.45, 1]]) { g.moveTo(u(p.x - ax * 3.6), v(p.z + 2.6 - az * 1.1)); g.lineTo(u(p.x + ax * 3.6), v(p.z + 2.6 + az * 1.1)); } g.stroke(); g.lineCap = 'round'; } }
    { const p = roof('observatory', 6, 0, '#d8d0c0', 1); if (p) { g.fillStyle = snow ? '#f4f8fa' : '#8fbcb4'; g.beginPath(); g.arc(u(p.x), v(p.z), 2.4 * PPU, 0, 7); g.fill(); g.stroke(); g.strokeStyle = '#27323e'; g.lineWidth = 2; g.beginPath(); g.moveTo(u(p.x), v(p.z)); g.lineTo(u(p.x), v(p.z + 2.3)); g.stroke(); } }
  }
  function step() {
    timer = 0; if (!job) return; const t0 = stepT = performance.now();
    try {
      if (!coarse) { coarse = true; if (!clsRows) rough(); }
      else do {
        if (job.c < Math.min(NZ, job.p + STRIP) && job.c >= clsRows) { classRow(job.c); job.c++; continue; }
        const j1 = Math.min(NZ, job.p + STRIP); if (clsRows < j1) { job.c = clsRows; continue; }
        paintStrip(job.p, j1); job.p = j1; job.c = Math.max(j1, clsRows); if (j1 >= NZ) { job = null; kick(); break; }
      } while (performance.now() - t0 < BUDGET);
    } catch (e) { job = null; if (window.NNSafe && NNSafe.errors) NNSafe.errors.push('map paint: ' + (e && e.message)); return; }
    { const d = performance.now() - t0; stat.ms += d; stat.n++; if (d > stat.max) stat.max = d; }
    if (job) timer = setTimeout(step, TICK);
  }
  function ensure(s) {                         // makes sure the picture for this season is painted, or on its way
    if (!Bd) setup(); s = s | 0; if (s === season) { if (job && performance.now() - stepT > 90) { clearTimeout(timer); step(); } return base; }   // the timer may be held back (a busy or hidden page): the map's own redraws keep the painting going
    season = s; pal = palette(s); roofList = null; job = { p: 0, c: 0 }; if (clsRows) coarse = true; if (!timer) timer = setTimeout(step, 0); return base;
  }

  /* ---------------- places, waters, districts ---------------- */
  /* The Open Sea (voyage.js) lies far south of the island, so the large map shows it as a small round inset in the south-east
     corner (not to scale) and folds anything out there into it. The corner map shows the real patch. */
  const inset = () => { const r = 11; return { x: Bd.x1 - r - 6, z: Bd.z1 - r - 5, r }; };
  const fold = p => { const O = NNWorld.OPEN; if (!O || Math.hypot(p.x - O.x, p.z - O.z) > O.r + 12) return p; const I = inset(), k = I.r / (O.r + 3); return Object.assign({}, p, { x: I.x + (p.x - O.x) * k, z: I.z + (p.z - O.z) * k }); };
  let placeList = null, districtList = null, plotList = null;
  function places() {
    if (placeList) return placeList; const S = NNWorld.SPOTS, ST = DATA().STANDINS || {}, L = [];
    const add = (k, i, n, pr, at) => { const s = at || S[k]; if (s && typeof s.x === 'number') L.push({ x: s.x, z: s.z, i, n: (ST[k] && ST[k].label) || n, pr }); };
    add('shop', '🐚', 'General Store', 1); add('museum', '🏛️', 'Museum', 1); add('nook', '🏠', 'Your nook', 1); add('point', '🗼', 'Lighthouse', 1);
    if (S.aqua) add('aqua', '🐟', 'Family Aquarium', 1, { x: S.aqua.door ? S.aqua.door.x : S.aqua.x, z: S.aqua.z });
    add('hall', '🏤', 'Town Hall', 1.2); add('board', '📌', 'Notices', 2); add('tackle', '🎣', 'Tackle Shop', 2); add('bank', '🏦', 'Bank', 2); add('inn', '☕', 'Inn & Café', 2); add('booth', 'ℹ️', 'Info Booth', 2);
    add('tailor', '🧵', 'Tailor', 2); add('workshop', '🪑', 'Workshop', 2); add('ferry', '⛴️', 'Ferry Dock', 2); add('teaHut', '🍵', 'Tea Hut', 3); add('projectBoard', '📋', 'Project Board', 3.4);
    add('green', '🎪', 'Festival Green', 3); add('gullsRest', '🐦', 'Gull\u2019s Rest', 3); add('summit', '⛰️', 'Summit', 3); add('hotSpring', '♨️', 'Hot Spring', 3); add('lookoutCave', '🔭', 'Cave Lookout', 3);
    { const W = NNWorld, K = W.works ? W.works() : null, P = S.plots || {};   // what the family has built
      if (K) for (const [id, i, pr] of [['bridge', '🌉', 1.6], ['lift', '🚠', 1.6], ['boathouse', '⛵', 2], ['greenhouse', '🌱', 2], ['windmill', '🌾', 2], ['observatory', '🌠', 2]]) if (built(id)) { const p = K.at(id); L.push({ x: p.x, z: p.z, i, n: (P[id] && P[id].label) || id, pr }); } }
    return placeList = L;
  }
  function plots() {                           // family projects and room-to-grow spots: marked only
    if (plotList) return plotList; const S = NNWorld.SPOTS, L = [];
    for (const k in S.plots || {}) { const p = S.plots[k], st = NNWorld.projectState ? NNWorld.projectState(k) : 'plot'; if (st === 'built') continue; L.push({ x: p.x, z: p.z, n: p.label || k, r: Math.max(p.w || 3, p.d || 3) / 2 + .6 }); }
    const G = S.grow || {}; for (const k in G) { const p = G[k]; if (p && typeof p.x === 'number') L.push({ x: p.x, z: p.z, n: p.label || k, r: p.r || 2.6, grow: 1 }); }
    if (G.lots && G.lots.length) { for (const p of G.lots) L.push({ x: p.x, z: p.z, r: 2.4, grow: 1 }); const m = G.lots[G.lots.length >> 1]; L.push({ x: m.x, z: m.z, n: 'Empty lots', r: 0, grow: 1 }); }
    return plotList = L;
  }
  function districts() {
    if (districtList) return districtList; const W = NNWorld, S = W.SPOTS, D = DATA();
    if (D.DISTRICTS) return districtList = D.DISTRICTS.map(d => ({ x: d.x, z: d.z, n: d.label || d.n }));
    const L = [], add = (n, p, dx, dz) => { if (p) L.push({ n, x: p.x + (dx || 0), z: p.z + (dz || 0) }); };
    const mid = (a, b) => a && b ? { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 } : a || b, xz = a => a ? { x: a[0], z: a[1] } : null;
    const area = t => (D.AREAS || []).filter(a => a.type === t).sort((a, b) => b.r - a.r)[0], land = f => xz((D.LAND || []).slice().sort((a, b) => f(b) - f(a))[0]);
    add('Old Plaza', S.plaza, 0, 9); add('Harbour Village', S.harbour, 0, -7); add('Makers\u2019 Row', mid(S.tailor, S.workshop), 0, 7); add('Lantern Court', S.court, 0, 14);
    if (S.nook) { const all = [S.nook].concat(S.lane || []); add('Nook Lane', { x: all.reduce((a, c) => a + c.x, 0) / all.length, z: Math.max(...all.map(c => c.z)) }, 0, 8); }
    add('Whisper Woods', area('woods')); add('Reedy Marsh', area('marsh'), 0, -12); add('Buttercup Meadow', area('meadow'), 0, -10);
    add('The Highlands', mid(S.lake, W.fall || (W.falls && W.falls[0])), 0, 14); add('Cloudtop', W.CLOUD, 0, -14);
    add('North Cape', land(a => a[0] - a[1]), -12, -6); add('West Point', land(a => -a[0]), 10, 10); add('Long Strand', xz((D.STRANDS || [])[0]), 0, 6);
    return districtList = L;
  }

  /* ---------------- the large map's view: zoom and pan ---------------- */
  const V = { x: 0, z: 0, s: 3, follow: true, user: 0 };   // centre (world), scale (CSS px per unit), following you, the zoom you last chose
  try { V.user = +localStorage.getItem(ZKEY) || 0; } catch (e) {}
  let last = null, raf = 0, needOpen = true, dom = null, ovBox = null, vw = 0, vh = 0;
  let pin = null;                              // NNMap.show(x, z, label): one pulsing pin, gone when the map closes
  const fit = () => Math.min(vw / BW, vh / BH) * .98, MAXS = 9;
  const comfy = () => clamp(vw / 170, 3, 4.6);
  function bound() {
    V.s = clamp(V.s, fit(), MAXS); const hx = vw / 2 / V.s, hz = vh / 2 / V.s, m = 6;
    V.x = hx * 2 >= BW + m * 2 ? (Bd.x0 + Bd.x1) / 2 : clamp(V.x, Bd.x0 - m + hx, Bd.x1 + m - hx); V.z = hz * 2 >= BH + m * 2 ? (Bd.z0 + Bd.z1) / 2 : clamp(V.z, Bd.z0 - m + hz, Bd.z1 + m - hz);
  }
  function zoomAt(k, px, py, keep) {
    const wx = V.x + (px - vw / 2) / V.s, wz = V.z + (py - vh / 2) / V.s; V.s = clamp(V.s * k, fit(), MAXS); V.x = wx - (px - vw / 2) / V.s; V.z = wz - (py - vh / 2) / V.s;
    V.user = V.s; try { localStorage.setItem(ZKEY, V.s.toFixed(2)); } catch (e) {} if (!keep) V.follow = false; kick();
  }
  function kick() { if (raf || !last || !document.body.classList.contains('mapbig')) return; raf = requestAnimationFrame(() => { raf = 0; if (last && document.body.classList.contains('mapbig')) draw(last.cv, last.o, true); }); }
  function wire(cv) {                          // buttons and gestures, made once
    const box = cv.parentNode, tools = document.createElement('div'); tools.id = 'mapTools'; dom = { cv, tools };
    const btn = (t, lab, fn) => { const b = document.createElement('button'); b.className = 'round'; b.type = 'button'; b.textContent = t; b.setAttribute('aria-label', lab); b.title = lab; b.onclick = e => { e.stopPropagation(); fn(); }; tools.appendChild(b); return b; };
    btn('+', 'Zoom in', () => zoomAt(1.5, vw / 2, vh / 2, V.follow)); btn('−', 'Zoom out', () => zoomAt(1 / 1.5, vw / 2, vh / 2, V.follow));
    dom.me = btn('◎', 'Find me', () => { V.follow = true; if (V.s < comfy() * .8) V.s = comfy(); kick(); }); box.appendChild(tools);
    const pts = new Map(); let moved = false, multi = false, sx = 0, sy = 0, pd = 0, pmx = 0, pmy = 0, block = false;
    const at = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left - cv.clientLeft, e.clientY - r.top - cv.clientTop]; };
    const two = () => { const [a, b] = [...pts.values()]; pd = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; pmx = (a[0] + b[0]) / 2; pmy = (a[1] + b[1]) / 2; };
    cv.addEventListener('pointerdown', e => { const p = at(e); pts.set(e.pointerId, p); try { cv.setPointerCapture(e.pointerId); } catch (_) {}
      if (pts.size === 1) { moved = multi = false; sx = p[0]; sy = p[1]; } else if (pts.size === 2) { multi = true; two(); } });
    cv.addEventListener('pointermove', e => { const o = pts.get(e.pointerId); if (!o) return; const p = at(e);
      if (pts.size === 1) { if (!moved && Math.hypot(p[0] - sx, p[1] - sy) < 7) return; if (!moved) { moved = true; o[0] = p[0]; o[1] = p[1]; cv.classList.add('drag'); return; }
        V.x -= (p[0] - o[0]) / V.s; V.z -= (p[1] - o[1]) / V.s; V.follow = false; o[0] = p[0]; o[1] = p[1]; kick(); }
      else if (pts.size === 2) { o[0] = p[0]; o[1] = p[1]; const d0 = pd, x0 = pmx, y0 = pmy; two(); V.x -= (pmx - x0) / V.s; V.z -= (pmy - y0) / V.s; zoomAt(pd / d0, pmx, pmy); } });
    const up = e => { if (!pts.delete(e.pointerId)) return; cv.classList.remove('drag'); if (pts.size === 1) { const p = [...pts.values()][0]; sx = p[0]; sy = p[1]; moved = true; }
      if (!pts.size) { block = moved || multi; if (!block && ovBox) { const p = at(e); if (p[0] > ovBox[0] && p[0] < ovBox[2] && p[1] > ovBox[1] && p[1] < ovBox[3]) { block = true; V.s = fit(); V.follow = false; kick(); } } } };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', e => { up(e); block = true; });
    cv.addEventListener('wheel', e => { e.preventDefault(); const p = at(e); zoomAt(Math.exp(-clamp(e.deltaY, -120, 120) * .0035), p[0], p[1]); }, { passive: false });
    /* game.js closes the map on any click on the canvas; a drag, a pinch or a tap on the little overview is not a "close" */
    box.addEventListener('click', e => { if (e.target === cv && block) { e.stopPropagation(); e.preventDefault(); } block = false; }, true);
    if (window.MutationObserver) { let was = document.body.classList.contains('mapbig'); new MutationObserver(() => { const on = document.body.classList.contains('mapbig'); if (on && !was) needOpen = true; if (!on && was) pin = null; was = on; }).observe(document.body, { attributes: true, attributeFilter: ['class'] }); }
  }

  /* ---------------- drawing ---------------- */
  function boat(g, x, y, ry, r) { g.save(); g.translate(x, y); g.rotate(-ry + Math.PI); g.fillStyle = '#e8483a'; g.strokeStyle = '#fff'; g.lineWidth = Math.max(2, r * .28); g.lineJoin = 'round';
    g.beginPath(); g.moveTo(0, -r * 1.5); g.quadraticCurveTo(r * .95, -r * .2, r * .6, r * 1.2); g.lineTo(-r * .6, r * 1.2); g.quadraticCurveTo(-r * .95, -r * .2, 0, -r * 1.5); g.closePath(); g.stroke(); g.fill();
    g.fillStyle = '#fff'; g.fillRect(-r * .5, r * .1, r, r * .28); g.restore(); }
  function person(g, x, y, r, col) { g.fillStyle = col; g.strokeStyle = '#fff'; g.lineWidth = Math.max(1.5, r * .4); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke(); }
  function arrow(g, x, y, ry, r) { g.save(); g.translate(x, y); g.rotate(-ry + Math.PI); g.fillStyle = '#e8483a'; g.strokeStyle = '#fff'; g.lineWidth = Math.max(2, r * .28); g.lineJoin = 'round';
    g.beginPath(); g.moveTo(0, -r * 1.35); g.lineTo(r, r); g.lineTo(0, r * .5); g.lineTo(-r, r); g.closePath(); g.stroke(); g.fill(); g.restore(); }
  const NUDGE = []; for (let j = -2; j <= 2; j++) for (let i = -1; i <= 1; i++) NUDGE.push([i, j]); NUDGE.sort((a, b) => (a[0] * a[0] * 3 + a[1] * a[1]) - (b[0] * b[0] * 3 + b[1] * b[1]));   // where a district name may shift to: nearest first
  const FONT = px => `600 ${px}px Fredoka,"Trebuchet MS",sans-serif`;
  /* o: { season, x, z, ry, peers:[{x,z,name}], folk:[{x,z,name}], marks:[{x,z,i,n,s,top}] } */
  function draw(cv, o, big) {
    const w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return; const dpr = Math.min(2, devicePixelRatio || 1), cw = Math.round(w * dpr), chh = Math.round(h * dpr);
    if (cv.width !== cw || cv.height !== chh) { cv.width = cw; cv.height = chh; } const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const img = ensure(o.season), W = NNWorld, sea = !!(window.NNVoyage && NNVoyage.atSea && NNVoyage.atSea());
    let s, cx, cz;
    if (big) {
      if (!dom) wire(cv); last = { cv, o }; vw = w; vh = h;
      if (W.OPEN) o = Object.assign(fold(o), { peers: (o.peers || []).map(fold), marks: (o.marks || []).map(fold) });
      if (needOpen) { needOpen = false; V.follow = true; V.s = Math.max(V.user || 0, comfy() * (V.user ? .75 : 1)); }   // your last zoom, but never so far out that nothing is named
      if (pin && pin.fresh) { pin.fresh = 0; V.follow = false; V.x = pin.x; V.z = pin.z; if (V.s < comfy() * .8) V.s = comfy(); }
      if (V.follow) { V.x = o.x; V.z = o.z; } bound(); s = V.s; cx = V.x; cz = V.z; dom.me.classList.toggle('on', V.follow);
    } else { s = w / MINI_SPAN; cx = o.x; cz = o.z; }
    const X = x => (x - cx) * s + w / 2, Y = z => (z - cz) * s + h / 2, seen = (x, y, m) => x > -m && y > -m && x < w + m && y < h + m;
    g.clearRect(0, 0, w, h); g.imageSmoothingEnabled = true; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.globalAlpha = big ? .78 : 1;                        // the large map lets the island show through; its labels stay solid
    g.fillStyle = '#5cb2d0'; g.fillRect(0, 0, w, h);
    { const ux0 = clamp((cx - w / 2 / s - Bd.x0) * PPU, 0, NX), uy0 = clamp((cz - h / 2 / s - Bd.z0) * PPU, 0, NZ), ux1 = clamp((cx + w / 2 / s - Bd.x0) * PPU, 0, NX), uy1 = clamp((cz + h / 2 / s - Bd.z0) * PPU, 0, NZ);   // only the part in view
      if (ux1 > ux0 && uy1 > uy0) { const dx = X(Bd.x0 + ux0 / PPU), dy = Y(Bd.z0 + uy0 / PPU), dw = (ux1 - ux0) / PPU * s, dh = (uy1 - uy0) / PPU * s;
        g.save(); g.beginPath(); g.rect(dx, dy, dw, dh); g.clip(); g.globalCompositeOperation = 'copy'; g.drawImage(img, ux0, uy0, ux1 - ux0, uy1 - uy0, dx, dy, dw, dh); g.restore(); } }   // 'copy', so the see-through sea is not laid on twice
    g.globalAlpha = 1;
    const I = big ? inset() : null;
    if (W.OPEN) { const O = W.OPEN, ox = X(big ? I.x : O.x), oy = Y(big ? I.z : O.z), rr = (big ? I.r : O.r) * s; if (seen(ox, oy, rr)) { g.save(); g.setLineDash([6, 5]); g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,.9)'; g.fillStyle = 'rgba(36,104,168,.5)';
      g.beginPath(); g.arc(ox, oy, rr, 0, 7); g.fill(); g.stroke(); g.restore(); } }
    const fs = big ? clamp(w / 30, 13, 15) : 13, low = big && s < 1.9;
    /* Labels on the large map: each sits on a solid rounded backing. They are placed most important first; one that
       would cover another (or a place's icon, a family member, or you) is nudged to a free side, and dropped if there
       is no room (its icon or dot still shows; zoom in to read it). Small things like butterflies and islanders' dots may be covered. */
    const labels = [], boxes = [], placed = []; let bar = null;
    const label = (t, x, y, px, fill, pr, gap, faint) => { if (seen(x, y, 30)) labels.push({ s: t, x, y, px, fill: fill || '#4a3526', pr, gap: gap || 0, faint }); };
    const icon = (i, x, y, px, solid) => { if (!seen(x, y, px)) return; g.font = `${px}px sans-serif`; g.fillStyle = '#000'; g.fillText(i, x, y); if (big && solid) boxes.push([x - px * .32, y - px * .32, x + px * .32, y + px * .32]); };
    const hits = b => b[0] < 2 || b[1] < 2 || b[2] > w - 2 || b[3] > h - 2 || boxes.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
    function put(L) {
      g.font = FONT(L.px); const tw = g.measureText(L.s).width, bw = tw + 12, bh = L.px + 7, d = L.gap + bh / 2 + 2, sx = bw / 2 + L.gap + 3;
      for (const [ox, oy] of [[0, -d], [0, d], [sx, 0], [-sx, 0], [bw * .4, -d], [-bw * .4, -d], [bw * .4, d], [-bw * .4, d], [0, -d - bh], [0, d + bh], [sx, -bh], [-sx, -bh], [sx, bh], [-sx, bh], [bw * .5, -d - bh], [-bw * .5, -d - bh], [bw * .5, d + bh], [-bw * .5, d + bh], [0, -d - bh * 2], [0, d + bh * 2], [sx + 12, -bh * 2], [-sx - 12, -bh * 2], [sx + 12, bh * 2], [-sx - 12, bh * 2]]) {
        const mx = clamp(L.x + ox, bw / 2 + 3, w - bw / 2 - 3), my = L.y + oy, b = [mx - bw / 2, my - bh / 2, mx + bw / 2, my + bh / 2]; if (hits(b)) continue; boxes.push(b); placed.push([L, b, mx, my, bw, bh]); return; }
    }
    function show([L, b, mx, my, bw, bh]) { {
        g.fillStyle = L.faint ? 'rgba(255,250,240,.86)' : 'rgba(255,250,240,.96)'; g.strokeStyle = L.faint ? 'rgba(122,90,224,.75)' : 'rgba(74,53,38,.55)'; g.lineWidth = 1.2; if (L.faint) g.setLineDash([3, 3]);
        g.beginPath(); g.roundRect(b[0], b[1], bw, bh, bh / 2); g.fill(); g.stroke(); g.setLineDash([]);
        g.font = FONT(L.px); g.fillStyle = L.fill; g.fillText(L.s, mx, my + .5); }
    }
    if (big) { boxes.push([w - 60, h - 154, w, h], [w - 36, 0, w, 36]);   // the zoom buttons and the close button sit over these corners
      ovBox = null; if (s > fit() * 1.3) { const ow = h < 300 ? 76 : 92, oh = ow * BH / BW; ovBox = [8, h - oh - 8, 8 + ow, h - 8]; boxes.push([0, ovBox[1] - 4, ovBox[2] + 4, h]); }
      const sp = W.SPEED || 5.2, n = [60, 30, 20, 10, 5].find(t => t * sp * s <= Math.min(120, w * .3)) || 5, len = n * sp * s, x0 = ovBox ? ovBox[2] + 10 : 10; bar = { n, len, x0, y: h - 14, b: [x0 - 6, h - 38, x0 + Math.max(len, 74) + 6, h] }; boxes.push(bar.b); }
    /* family projects and room to grow: faint dotted rings, named once you zoom in */
    g.save(); g.setLineDash([2.5, 3]); g.lineWidth = 1.6;
    for (const p of plots()) { const q = big ? fold(p) : p, x = X(q.x), y = Y(q.z); if (!seen(x, y, 40)) continue;
      if (p.r) { g.strokeStyle = p.grow ? 'rgba(122,90,224,.6)' : 'rgba(176,112,32,.7)'; g.fillStyle = p.grow ? 'rgba(200,188,255,.18)' : 'rgba(255,226,150,.2)'; g.beginPath(); g.arc(x, y, Math.max(big ? 5.5 : 4, p.r * s), 0, 7); g.fill(); g.stroke(); }
      if (big && !low && p.n) label(p.n, x, y, 13, p.grow ? '#6248b8' : '#8a5a14', 6, Math.max(4, p.r * s * .8), 1); }
    g.restore();
    const ip = big ? clamp(7 + s * 4.2, 13, fs * 1.6) : 15;
    for (const p of places()) { if (low && p.pr > 1.3) continue; icon(p.i, X(p.x), Y(p.z), ip, true); if (big && !low) label(p.n, X(p.x), Y(p.z), fs, null, p.pr, ip * .5); }
    for (const m of o.marks || []) { if (!big && Math.hypot(m.x - o.x, m.z - o.z) > MINI_MARKS) continue; const px = (big ? clamp(7 + s * 3.6, 13, fs * 1.4) : 14) * (m.s || 1); icon(m.i, X(m.x), Y(m.z), px, !!m.n); if (big && m.n && (!low || m.top)) label(m.n, X(m.x), Y(m.z), Math.max(13, fs * .9), null, m.top ? 0 : 4, px * .5); }
    for (const p of o.folk || []) { person(g, X(p.x), Y(p.z), big ? (low ? 3.5 : 4.5) : 3.5, '#10a898'); if (big && !low && p.name !== 'Barnaby' && p.name !== 'Odalie') label(p.name, X(p.x), Y(p.z), Math.max(13, fs * .85), '#0a6a60', 5, 5); }
    for (const p of o.peers || []) { person(g, X(p.x), Y(p.z), big ? 7 : 5, '#7a5ae0'); if (big) { boxes.push([X(p.x) - 8, Y(p.z) - 8, X(p.x) + 8, Y(p.z) + 8]); label(p.name, X(p.x), Y(p.z), fs, '#5a3ac0', .4, 8); } }
    if (sea) boat(g, X(o.x), Y(o.z), NNVoyage.heading(), big ? 8 : 7); else arrow(g, X(o.x), Y(o.z), o.ry, big ? 9 : 7);
    if (!big) return;
    boxes.push([X(o.x) - 11, Y(o.z) - 11, X(o.x) + 11, Y(o.z) + 11]);
    if (pin) {                                 // a clear pin with a slow, soft pulse (the game redraws the large map ten times a second)
      const q = fold(pin), x = X(q.x), y = Y(q.z), k = (performance.now() - pin.t0) / 1800 % 1;
      if (seen(x, y, 40)) { g.save(); g.lineWidth = 3; g.strokeStyle = `rgba(232,72,58,${(.8 * (1 - k)).toFixed(2)})`; g.beginPath(); g.arc(x, y, 9 + k * 16, 0, 7); g.stroke();
        g.fillStyle = 'rgba(232,72,58,.2)'; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill();
        g.fillStyle = '#e8483a'; g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.lineJoin = 'round'; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x - 4, y - 9, x - 10, y - 13, x - 10, y - 20); g.arc(x, y - 20, 10, Math.PI, 0); g.bezierCurveTo(x + 10, y - 13, x + 4, y - 9, x, y); g.closePath(); g.stroke(); g.fill();
        g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y - 20, 3.6, 0, 7); g.fill(); g.restore();
        boxes.push([x - 11, y - 31, x + 11, y + 3]); if (pin.label) label(pin.label, x, y - 16, fs + 1, '#b02a20', -1, 17); }
    }
    if (!low) { const names = (window.NN_FISHINFO && NN_FISHINFO.waters) || {}, WT = W.WATERS || {};
      for (const k in names) { const q = k === 'open' ? I : WT[k] && WT[k].label; if (q) label(names[k], X(q.x), Y(q.z), fs, '#1f5f86', 1.5, k === 'open' ? I.r * s * .5 : -fs * .6); } }
    labels.sort((a, b) => a.pr - b.pr); for (const L of labels) put(L);
    /* district names: soft large lettering, strongest when zoomed out. They take whatever room the labels and icons leave
       (nudged a little if need be); one with no room at all is drawn fainter where it belongs, under the labels. */
    { const a = clamp((7 - s) / 3, .5, 1), px = clamp(11.5 + s * 3.2, 15, 23), lh = px * 1.02, done = [], me = [X(o.x) - 14, Y(o.z) - 14, X(o.x) + 14, Y(o.z) + 14], cross = (b, q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1];
      g.font = FONT(px); if ('letterSpacing' in g) g.letterSpacing = '1px'; g.lineJoin = 'round';
      for (const d of districts()) { const x0 = X(d.x), y0 = Y(d.z); if (!seen(x0, y0, 40)) continue; const sp = d.n.lastIndexOf(' '), lines = s < 2.3 && sp > 0 ? [d.n.slice(0, sp), d.n.slice(sp + 1)] : [d.n];
        const tw = Math.max(...lines.map(t => g.measureText(t).width)), th = lines.length * lh, box = (x, y) => [x - tw / 2 - 3, y - th / 2, x + tw / 2 + 3, y + th / 2]; let at = null, k = a;
        for (const [ox, oy] of NUDGE.map(([i, j]) => [i * tw * .5, j * lh])) {
          const b = box(x0 + ox, y0 + oy); if (done.some(q => cross(b, q)) || boxes.some(q => cross(b, q))) continue; at = [x0 + ox, y0 + oy]; done.push(b); break; }
        if (!at) { const b = box(x0, y0); if (cross(b, me) || done.some(q => cross(b, q))) continue; at = [x0, y0]; k = a * .5; done.push(b); }
        lines.forEach((t, i) => { const yy = at[1] + (i - (lines.length - 1) / 2) * lh; g.lineWidth = 3.5; g.strokeStyle = `rgba(62,44,30,${(k * .5).toFixed(2)})`; g.strokeText(t, at[0], yy); g.fillStyle = `rgba(255,251,236,${(k * .96).toFixed(2)})`; g.fillText(t, at[0], yy); }); }
      if ('letterSpacing' in g) g.letterSpacing = '0px'; }
    placed.forEach(show);
    /* how far is it: a little bar in walking time */
    { const b = bar.b, x0 = bar.x0, y = bar.y; g.fillStyle = 'rgba(255,250,240,.9)'; g.beginPath(); g.roundRect(b[0] + 2, b[1] + 2, b[2] - b[0] - 4, b[3] - b[1] - 6, 7); g.fill();
      g.strokeStyle = '#4a3526'; g.lineWidth = 2.5; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0 + 2, y); g.lineTo(x0 + bar.len - 2, y); g.stroke(); g.font = FONT(13); g.fillStyle = '#4a3526'; g.textAlign = 'left'; g.fillText(`${bar.n} s walk`, x0, y - 11); g.textAlign = 'center'; }
    /* the whole island in a corner while you are zoomed in: where the view is, and where you are. Tap it to see everything. */
    if (ovBox) { const [x0, y0, x1, y1] = ovBox, k = (x1 - x0) / BW; g.fillStyle = '#5cb2d0'; g.strokeStyle = '#4a3526'; g.lineWidth = 2; g.beginPath(); g.roundRect(x0, y0, x1 - x0, y1 - y0, 8); g.fill(); g.save(); g.clip(); g.drawImage(img, x0, y0, x1 - x0, y1 - y0);
      g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.fillStyle = 'rgba(255,255,255,.22)'; const rx = x0 + (cx - w / 2 / s - Bd.x0) * k, ry = y0 + (cz - h / 2 / s - Bd.z0) * k; g.fillRect(rx, ry, w / s * k, h / s * k); g.strokeRect(rx, ry, w / s * k, h / s * k); g.restore();
      g.beginPath(); g.roundRect(x0, y0, x1 - x0, y1 - y0, 8); g.strokeStyle = '#4a3526'; g.lineWidth = 2; g.stroke(); person(g, clamp(x0 + (o.x - Bd.x0) * k, x0 + 3, x1 - 3), clamp(y0 + (o.z - Bd.z0) * k, y0 + 3, y1 - 3), 3, '#e8483a'); }
  }
  /* Open the large map centred on a spot, with a pin and a label. The caller closes its own panel first. False when the
     map cannot open just now (indoors, at sea in a room of its own). */
  function show(x, z, label) {
    if (!isFinite(x) || !isFinite(z)) return false; const B = document.body.classList;
    if (!B.contains('mapbig')) { const m = document.getElementById('mini'); if (m) m.click(); if (!B.contains('mapbig')) return false; }
    pin = { x: +x, z: +z, label: label ? String(label).slice(0, 40) : '', t0: performance.now(), fresh: 1 }; kick(); return true;
  }
  window.NNMap = { draw, show, pin: () => pin, warm: s => { ensure(s == null ? 0 : s); }, view: V,
    finish: () => { let n = 0; while (job && n++ < 5000) { clearTimeout(timer); step(); } clearTimeout(timer); timer = 0; },   // for tests: paint the rest now
    info: () => ({ px: NX + 'x' + NZ, season, painting: !!job, rows: clsRows, bytes: NX * NZ * 5, paintMs: Math.round(stat.ms), slices: stat.n, longestSlice: +stat.max.toFixed(1) }),
    reset: () => { placeList = districtList = plotList = roofList = null; if (Bd) { const s = season; season = -1; ensure(s); } } };
})();
