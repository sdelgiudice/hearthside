'use strict';
/* ============ Castleworks: the picture ============ camera, land, sprites. Reads the state, never changes it. */
(function () {
  const D = CWD, G = CWG, A = window.CWART, T = G.T, Q = Math.SQRT1_2, SE = Math.sin(40 * Math.PI / 180), CE = Math.cos(40 * Math.PI / 180), K = 48;
  const V = window.CWV = { x: 0, z: 0, zoom: 17, W: 0, H: 0, dpr: 1, ghost: null, sel: 0, grp: -1, hint: null, fx: [], shake: 0 };
  const cv = document.getElementById('cv'), g = cv.getContext('2d', { alpha: false });
  V.img = []; let ready = 0;
  V.load = cb => { for (let i = 0; i < 3; i++) { const m = new Image(); m.onload = () => { if (++ready === 3) cb(); }; m.onerror = () => cb('art'); m.src = `art/s${i}.png` + (window.CWVER || ''); V.img.push(m); } };
  V.resize = () => { V.dpr = Math.min(2, devicePixelRatio || 1); const r = cv.getBoundingClientRect(); V.W = Math.round(r.width) || innerWidth; V.H = Math.round(r.height) || innerHeight; cv.width = Math.round(V.W * V.dpr); cv.height = Math.round(V.H * V.dpr); };
  /* world tile <-> screen (css px). y is height above the ground */
  V.sx = (x, z) => ((x - V.x) - (z - V.z)) * Q * V.zoom + V.W / 2;
  V.sy = (x, z, y) => ((x - V.x) + (z - V.z)) * Q * SE * V.zoom - (y || 0) * CE * V.zoom + V.H / 2;
  V.at = (sx, sy, y) => { const a = (sx - V.W / 2) / (Q * V.zoom), b = (sy - V.H / 2 + (y || 0) * CE * V.zoom) / (Q * SE * V.zoom); return [V.x + (a + b) / 2, V.z + (b - a) / 2]; };
  V.pan = (dx, dy) => { const a = -dx / (Q * V.zoom), b = -dy / (Q * SE * V.zoom); V.x += (a + b) / 2; V.z += (b - a) / 2; V.keep(); };
  V.keep = () => { if (!V.S) return; const N = V.S.N; V.x = Math.max(3, Math.min(N - 3, V.x)); V.z = Math.max(3, Math.min(N - 3, V.z)); };
  V.zoomAt = (k, sx, sy) => { const p = V.at(sx, sy); V.zoom = Math.max(6, Math.min(44, V.zoom * k)); const q = V.at(sx, sy); V.x += p[0] - q[0]; V.z += p[1] - q[1]; V.keep(); };
  V.go = (x, z, zoom) => { V.fly = { x, z, zoom: zoom || V.zoom }; };
  const HT = { keep: 4.6, tower: 3.4, gate: 3, wall: 1.75, mill: 3, granary: 2.6, inn: 2.4, barracks: 2, house: 1.8, bakery: 1.8, brewery: 1.7, bowyer: 1.7, spearwright: 1.7, woodcutter: 1.3, market: 1.2, orchard: .8 };
  V.top = b => ({ keep: 4.4, tower: 3.3, gate: 3, wall: 1.75 })[b.k] || 0;
  /* what is under a finger: the nearest thing the eye sees there */
  V.pick = (sx, sy) => { const S = V.S; for (let y = 5; y >= 0; y -= .25) { const p = V.at(sx, sy, y), b = G.at(S, p[0], p[1]); if (b && (HT[b.k] || .1) >= y) return { b, x: Math.floor(p[0]), z: Math.floor(p[1]) }; } const p = V.at(sx, sy); return { b: null, x: Math.floor(p[0]), z: Math.floor(p[1]) }; };
  V.unitAt = (sx, sy) => { let best = null, q = 20; for (const u of V.S.units) { const s = spot(u), d = Math.hypot(s[0] - sx, s[1] - 8 - sy); if (d < q) { q = d; best = u; } } return best; };

  /* ---------- the land, painted once per map ---------- */
  const MG = 8; let land = null, lg = 0, lseed = '';
  function paint(S) {
    const N = S.N, L = S._.land; let s = S.seed + 5; const R = () => (s = (s * 16807) % 2147483647) / 2147483647, rr = (a, b) => a + R() * (b - a), pick = a => a[Math.floor(R() * a.length)];
    const E = MG; lg = Math.min(30, Math.sqrt(9e6 / ((N + E) * (N + E) * 2 * SE))); const u = lg, c = document.createElement('canvas'), W = c.width = Math.ceil((N + E) * 2 * Q * u), H = c.height = Math.ceil((N + E) * 2 * Q * SE * u), p = c.getContext('2d'), X = (x, z) => (x - z + N + E) * Q * u, Y = (x, z) => (x + z + E) * Q * SE * u;
    p.fillStyle = '#7c8644'; p.fillRect(0, 0, W, H);
    const stamp = (x, y, r, rgb, a, flat) => { const q = p.createRadialGradient(0, 0, 0, 0, 0, r); q.addColorStop(0, `rgba(${rgb},${a})`); q.addColorStop(.55, `rgba(${rgb},${a * .75})`); q.addColorStop(1, `rgba(${rgb},0)`); p.save(); p.translate(x, y); p.scale(1, flat || SE); p.fillStyle = q; p.fillRect(-r, -r, 2 * r, 2 * r); p.restore(); };
    for (let i = 0; i < 240; i++) stamp(R() * W, R() * H, rr(3, 11) * u, pick(['126,140,66', '96,116,50', '158,148,84', '104,122,52', '142,142,76']), .5);
    const each = f => { for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) f(x, z, L.terr[z * N + x], S._.tree[z * N + x] || S.cut[z * N + x]); };
    each((x, z, t, tr) => { const a = X(x + .5, z + .5), b = Y(x + .5, z + .5); if (tr) stamp(a, b, 1.3 * u, '54,64,26', .5); else if (t === T.FERT) stamp(a, b, 1.25 * u, '88,60,34', .62); else if (t === T.ROCK) stamp(a, b, 1.25 * u, '158,150,132', .6); else if (t === T.IRON) stamp(a, b, 1.25 * u, '150,88,58', .6); });
    for (const h of [L.me, L.foe]) if (h) { for (let i = 0; i < 26; i++) { const a = R() * 6.28, d = R() * 7; stamp(X(h[0] + Math.cos(a) * d, h[1] + Math.sin(a) * d), Y(h[0] + Math.cos(a) * d, h[1] + Math.sin(a) * d), rr(2.4, 4) * u, '172,146,98', .3); } }
    p.lineWidth = Math.max(1, u * .045); const n = Math.round(W * H / 55); for (const col of ['rgba(52,66,24,.42)', 'rgba(164,172,94,.36)', 'rgba(100,118,50,.45)', 'rgba(204,190,122,.2)']) { p.strokeStyle = col; p.beginPath(); for (let i = 0; i < n / 4; i++) { const x = R() * W, y = R() * H; p.moveTo(x, y); p.lineTo(x + rr(-.07, .07) * u, y - rr(.06, .24) * u); } p.stroke(); }
    each((x, z, t) => { if (t === T.FERT) { p.fillStyle = pick(['rgba(52,33,16,.35)', 'rgba(124,90,54,.35)']); for (let i = 0; i < 5; i++) { const a = x + R(), b = z + R(); p.fillRect(X(a, b), Y(a, b), rr(.08, .22) * u, rr(.04, .1) * u); } } });
    /* river: bank, water, light on it */
    const line = (w, col) => { p.strokeStyle = col; p.lineWidth = w * u; p.lineCap = 'round'; p.lineJoin = 'round'; p.beginPath(); for (let k = -N - E; k <= N + E; k += 1.5) { const m = L.riv(k), x = m + k / 2, z = m - k / 2; k === -N - E ? p.moveTo(X(x, z), Y(x, z)) : p.lineTo(X(x, z), Y(x, z)); } p.stroke(); };
    line(4.1, 'rgba(120,104,62,.35)'); line(3.6, 'rgba(158,136,88,.55)'); line(3.1, '#6f6a48'); line(2.75, '#37585c'); line(2.1, '#41696c'); line(1.1, 'rgba(92,142,142,.35)');
    p.lineWidth = Math.max(1, u * .05); for (let i = 0; i < N * 9; i++) { const k = rr(-N, N), m = L.riv(k) + rr(-1, 1), x = m + k / 2, z = m - k / 2, e = rr(.2, .8); p.strokeStyle = `rgba(206,230,224,${rr(.06, .32)})`; p.beginPath(); p.moveTo(X(x, z), Y(x, z)); p.lineTo(X(x + e / 2, z - e / 2), Y(x + e / 2, z - e / 2)); p.stroke(); }
    for (const b of L.bridges) { const m = L.riv(b); for (let i = -9; i <= 9; i++) { const o = i * .235, half = 1.75, a = m + o, f = pick(['#8a6238', '#7a5530', '#946a3e']); p.fillStyle = f; p.beginPath(); const P1 = (k, d) => [X(d + k / 2, d - k / 2), Y(d + k / 2, d - k / 2)]; const q = [P1(b - half * 1.2, a - .1), P1(b + half * 1.2, a - .1), P1(b + half * 1.2, a + .1), P1(b - half * 1.2, a + .1)]; q.forEach((v, j) => j ? p.lineTo(v[0], v[1]) : p.moveTo(v[0], v[1])); p.closePath(); p.fill(); p.strokeStyle = 'rgba(30,18,8,.6)'; p.lineWidth = 1; p.stroke(); }
      p.strokeStyle = '#5a3d22'; p.lineWidth = u * .14; for (const s1 of [-1, 1]) { p.beginPath(); const k = b + s1 * 2.1; p.moveTo(X(m - 2.2 + k / 2, m - 2.2 - k / 2), Y(m - 2.2 + k / 2, m - 2.2 - k / 2) - u * .25); p.lineTo(X(m + 2.2 + k / 2, m + 2.2 - k / 2), Y(m + 2.2 + k / 2, m + 2.2 - k / 2) - u * .25); p.stroke(); }
      const e = L.me, f = L.foe || [m + b / 2 - 12, m - b / 2 - 12]; for (const [to, d] of [[e, 2.4], [f, -2.4]]) { const x0 = m + d + b / 2, z0 = m + d - b / 2; for (let i = 0; i <= 22; i++) { const q = i / 22, x = x0 + (to[0] - x0) * q, z = z0 + (to[1] - z0) * q; stamp(X(x, z), Y(x, z), rr(.9, 1.35) * u, '176,148,98', .3); } } }
    /* fade to dark woods at the rim so the world has no hard edge */
    for (const [x0, y0, x1, y1] of [[0, 0, 0, E * u], [0, H, 0, H - E * u], [0, 0, E * 1.6 * u, 0], [W, 0, W - E * 1.6 * u, 0]]) { const q = p.createLinearGradient(x0, y0, x1, y1); q.addColorStop(0, '#3a4722'); q.addColorStop(1, 'rgba(58,71,34,0)'); p.fillStyle = q; p.fillRect(0, 0, W, H); }
    land = c; lseed = S.id + S.seed + '/' + N;
  }
  /* bare earth under a farm, made once */
  let soil = null; function soilArt() { const s = 4, c = document.createElement('canvas'), W = c.width = Math.ceil(s * 2 * Q * K), H = c.height = Math.ceil(s * 2 * Q * SE * K), p = c.getContext('2d'); p.setTransform(Q * K, Q * SE * K, -Q * K, Q * SE * K, W / 2, 0); p.fillStyle = '#6e4d2c'; p.fillRect(.06, .06, s - .12, s - .12); for (let i = 0; i < 8; i++) { p.fillStyle = '#4e331b'; p.fillRect(.14 + i * .49, .1, .16, s - .2); p.fillStyle = 'rgba(150,112,68,.5)'; p.fillRect(.32 + i * .49, .1, .08, s - .2); } soil = c; }

  /* ---------- sprites ---------- */
  function put(n, x, y, k, alpha) { const a = A[n]; if (!a) return; const s = k; if (alpha != null) g.globalAlpha = alpha; g.drawImage(V.img[a[0]], a[1], a[2], a[3], a[4], x - a[5] * s, y - a[6] * s, a[3] * s, a[4] * s); if (alpha != null) g.globalAlpha = 1; }
  V.icon = (n, size) => { const a = A['i_' + n]; if (!a) return ''; const m = Math.max(a[3], a[4]), k = size / m; return `<i class="ic" style="width:${size}px;height:${size}px"><b style="width:${a[3] * k}px;height:${a[4] * k}px;background-size:${1024 * k}px auto;background-position:${-a[1] * k}px ${-a[2] * k}px"></b></i>`; };
  const team = (S, s) => s === 0 ? 0 : { maren: 1, oswin: 2, outlaws: 3 }[S.sides[s].who];
  const hash = i => ((i * 2654435761) >>> 0) % 997;
  function name(S, b, t) { switch (b.k) { case 'keep': case 'tower': case 'barracks': return b.k + Math.min(2, team(S, b.s)); case 'gate': return 'gate' + (b.r ? 1 : 0) + Math.min(2, team(S, b.s)); case 'house': return 'house' + hash(b.id) % 2; case 'mill': return 'mill' + (S.t - (b.busy || -99) < 5 ? Math.floor(t * 7) % 6 : 1); case 'wall': return 'wall' + mask(S, b.x, b.z); default: return b.k; } }
  const isW = (S, x, z) => { const b = G.at(S, x, z); return b && D.b[b.k].fort; };
  const mask = (S, x, z) => (isW(S, x + 1, z) ? 1 : 0) | (isW(S, x - 1, z) ? 2 : 0) | (isW(S, x, z + 1) ? 4 : 0) | (isW(S, x, z - 1) ? 8 : 0);
  let stat = [], flatB = [], sv = '';
  function statics(S) { /* sorted back to front; rebuilt only when the map changes */
    const key = S.id + S._.ver + '/' + S._.tver + '/' + S.b.length; if (key === sv && V.sS === S) return; sv = key; V.sS = S; stat = []; flatB = []; const N = S.N, Tt = S._.terr;
    for (let i = 0; i < N * N; i++) { const x = i % N, z = (i / N) | 0, h = hash(i); if (S._.tree[i]) stat.push({ k: x + z + 1, n: 'tree' + h % 6, x: x + .5 + (h % 5 - 2) * .1, z: z + .5 + (h % 7 - 3) * .08, tr: 1 }); else if (S.cut[i]) stat.push({ k: x + z + 1, n: 'stump', x: x + .5, z: z + .5 }); else if (!S._.occ[i] && (Tt[i] === T.ROCK || Tt[i] === T.IRON) && h % 3) stat.push({ k: x + z + 1, n: (Tt[i] === T.ROCK ? 'rock' : 'ore') + h % 3, x: x + .5, z: z + .5 }); }
    for (const b of S.b) { const s = D.b[b.k].s, c = s / 2; if (D.b[b.k].grow || b.k === 'stockpile') flatB.push(b); if (D.b[b.k].grow === 'wheat') { for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) stat.push({ k: b.x + i + b.z + j + 1, w: b, x: b.x + i + .5, z: b.z + j + .5 }); } else if (D.b[b.k].grow) { for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) stat.push({ k: b.x + i * 2 + b.z + j * 2 + 2, o: b, i: i * 2 + j, x: b.x + 1 + i * 2, z: b.z + 1 + j * 2 }); } else if (b.k !== 'stockpile') stat.push({ k: b.x + b.z + s, b, x: b.x + c, z: b.z + c }); }
    for (const c in S.lad) { const x = c % N, z = (c / N) | 0; stat.push({ k: x + z + 1.6, n: 'ladder', x: x + .5, z: z + .5 }); }
    for (const X of S.sides) if (X.keep) { const k = G.get(S, X.keep); if (k) stat.push({ k: k.x + k.z + 8.6, n: 'fire', fire: 1, x: k.x + 2.5, z: k.z + 6 }); }
    stat.sort((a, b) => a.k - b.k);
  }
  let lerp = 0; const px = p => p._x == null || Math.abs(p._x - p.x) > 2 ? p.x : p._x + (p.x - p._x) * lerp, pz = p => p._z == null || Math.abs(p._z - p.z) > 2 ? p.z : p._z + (p.z - p._z) * lerp;
  function lift(S, x, z) { const b = G.at(S, x, z); if (!b || !D.b[b.k].fort) return 0; if (b.k === 'gate' && (b.r ? Math.floor(z) === b.z + 1 : Math.floor(x) === b.x + 1)) return 0; return V.top(b); }
  const spot = p => { const x = px(p), z = pz(p); return [V.sx(x, z), V.sy(x, z, lift(V.S, x, z))]; };
  V.spot = spot;

  /* ---------- one frame ---------- */
  V.draw = function (S, time, frac, paused) {
    V.S = S; lerp = frac; const { dpr, W, H } = V; if (V.fly) { const f = V.fly, k = .16; V.x += (f.x - V.x) * k; V.z += (f.z - V.z) * k; V.zoom += (f.zoom - V.zoom) * k; if (Math.abs(f.x - V.x) + Math.abs(f.z - V.z) < .05) V.fly = null; }
    if (lseed !== S.id + S.seed + '/' + S.N) paint(S); if (!soil) soilArt(); statics(S);
    const shake = V.shake > 0 ? Math.sin(time * 60) * V.shake * 3 : 0; if (V.shake > 0) V.shake = Math.max(0, V.shake - .03);
    g.setTransform(dpr, 0, 0, dpr, 0, shake); g.fillStyle = '#3a4722'; g.fillRect(0, -4, W, H + 8); const k = V.zoom / lg, x0 = V.sx(-MG / 2, S.N + MG / 2), y0 = V.sy(-MG / 2, -MG / 2); g.imageSmoothingQuality = 'medium'; g.drawImage(land, x0, y0, land.width * k, land.height * k);
    const s = V.zoom / K, vis = (x, y, m) => x > -m && x < W + m && y > -m * .5 && y < H + m * 1.6, big = V.zoom * 5;
    /* water glints */ if (V.zoom > 9) { g.lineWidth = 1.5; for (let i = 0; i < 26; i++) { const kk = ((i * 7.3 + time * .5) % (S.N * 1.6)) - S.N * .8, m = S._.land.riv(kk) + Math.sin(i * 9) * .8, x = V.sx(m + kk / 2, m - kk / 2), y = V.sy(m + kk / 2, m - kk / 2); if (!vis(x, y, 10)) continue; const c = Math.floor(m - kk / 2) * S.N + Math.floor(m + kk / 2); if (S._.terr[c] !== T.WATER) continue; g.strokeStyle = `rgba(225,242,236,${.28 + .22 * Math.sin(time * 2 + i)})`; g.beginPath(); g.moveTo(x, y); g.lineTo(x + V.zoom * .5, y); g.stroke(); } }
    /* ground pieces */
    for (const b of flatB) { const x = V.sx(b.x + D.b[b.k].s / 2, b.z + D.b[b.k].s / 2), y = V.sy(b.x + D.b[b.k].s / 2, b.z + D.b[b.k].s / 2); if (!vis(x, y, big)) continue; if (b.k === 'stockpile') put('stockpile', x, y, s); else g.drawImage(soil, x - soil.width * s / 2, y - soil.height * s / 2, soil.width * s, soil.height * s); }
    if (V.ghost) overlay(S);
    /* shadows first, so they fall on the ground and never on a roof */
    const day = 1; for (const o of stat) { const n = o.b ? name(S, o.b, time) : o.o ? 'otree0' : o.n; if (!n) continue; const x = V.sx(o.x, o.z), y = V.sy(o.x, o.z); if (vis(x, y, big)) put(n + '~', x, y, s * 2); }
    const dyn = [], shadow = (x, y) => { g.beginPath(); g.ellipse(x + V.zoom * .12, y, V.zoom * .3, V.zoom * .14, 0, 0, 7); g.fill(); }; g.fillStyle = 'rgba(20,14,4,.32)';
    const push = (p, u) => { const x = px(p), z = pz(p), h = lift(S, x, z), X = V.sx(x, z), Y = V.sy(x, z, h); if (!vis(X, Y, 60)) return; if (!h && V.zoom > 9) shadow(X, Y); let kk = x + z; if (h) { const b = G.at(S, x, z); kk = Math.max(kk, b.x + b.z + D.b[b.k].s + .05); } dyn.push({ k: kk, p, u, X, Y }); };
    for (const p of S.people) push(p, 0); for (const u of S.units) push(u, 1);
    for (const b of flatB) if (b.k === 'stockpile') piles(S, b, dyn);
    dyn.sort((a, b) => a.k - b.k);
    let j = 0; for (const o of stat) { while (j < dyn.length && dyn[j].k < o.k) actor(S, dyn[j++], s, time); const x = V.sx(o.x, o.z), y = V.sy(o.x, o.z); if (!vis(x, y, big)) continue;
      if (o.w) { const f = o.w.g >= 100 ? (o.w.left > 0 ? 3 : 0) : o.w.g < 12 ? 0 : o.w.g < 40 ? 1 : o.w.g < 78 ? 2 : 3; if (f) put('wheat' + f, x, y, s); }
      else if (o.o) put('otree' + (o.o.g > 45 || o.o.left ? 1 : 0), x, y, s); else if (o.b) { const age = S.t - o.b.at, grow = age < 5 && age >= 0 && S.t > 20 ? .86 + (age + frac) * .028 : 1; put(name(S, o.b, time), x, y, s * grow, V.ghost && V.ghost.seen && D.b[o.b.k].s > 1 ? .8 : null); if (o.b.id === V.sel) mark(o.b); if (S.t - (o.b.busy || -99) < 6 && V.zoom > 10) smoke(S, o.b, time); }
      else { put(o.n, x, y, s); if (o.fire && V.zoom > 9) flame(x, y - V.zoom * .1, time); } }
    while (j < dyn.length) actor(S, dyn[j++], s, time);
    for (const b of S.b) if (b.hp < D.b[b.k].hp && (S.t - (b.hit || -999) < 80 || b.id === V.sel)) { const c = D.b[b.k].s / 2, x = V.sx(b.x + c, b.z + c), y = V.sy(b.x + c, b.z + c, (HT[b.k] || .5) + .8); bar(x, y, Math.max(18, V.zoom * D.b[b.k].s * .7), b.hp / D.b[b.k].hp, b.s); }
    /* arrows */ g.strokeStyle = '#2a1c0e'; g.lineWidth = Math.max(1, V.zoom * .06); for (const h of S.shots) { const q = Math.min(1, (S.t - h.t + frac) / (h.a - h.t)), q2 = Math.min(1, q + .12), e = Math.hypot(h.tx - h.x, h.tz - h.z), P = q => { const x = h.x + (h.tx - h.x) * q, z = h.z + (h.tz - h.z) * q, y0 = h.h === 2 ? 5 : h.h ? 2.6 : .7, y1 = h.th ? 2.2 : .5; return [V.sx(x, z), V.sy(x, z, y0 + (y1 - y0) * q + Math.sin(q * Math.PI) * e * .16)]; }, a = P(q), b = P(q2); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
    /* dust, splinters, sparkles */ for (const f of V.fx) { f.l -= .016; const x = V.sx(f.x, f.z), y = V.sy(f.x, f.z, f.y); f.x += f.vx; f.z += f.vz; f.y += f.vy; f.vy -= f.gr || .004; if (f.y < 0) { f.y = 0; f.vx *= .6; f.vz *= .6; } g.globalAlpha = Math.max(0, Math.min(1, f.l * 2)); g.fillStyle = f.c; const r = f.r * V.zoom * (f.grow ? 1 + (f.m - f.l) * 2 : 1); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } g.globalAlpha = 1; V.fx = V.fx.filter(f => f.l > 0);
    if (V.grp >= 0) orders(S, time); if (V.ghost) ghost(S, time); if (S.wave && !V.quiet) edge(S, time);
    if (paused && !V.ghost && !V.quiet) { g.strokeStyle = 'rgba(212,174,102,.55)'; g.lineWidth = 4; g.strokeRect(2, 2, W - 4, H - 4); }
  };
  function piles(S, b, dyn) { const X = S.sides[b.s], L = []; for (const n in D.goods) if (!D.goods[n].food) { const q = X.goods[n]; if (q >= 1) L.push([n, q]); } const spots = []; const all = S.b.filter(o => o.s === b.s && o.k === 'stockpile'), me = all.indexOf(b); for (const [n, q] of L) { const m = Math.min(all.length * 2, Math.ceil(q / 34)); for (let i = 0; i < m; i++) spots.push([n, q - i * 34 > 14 ? 1 : 0]); }
    for (let i = 0; i < 9; i++) { const o = spots[me * 9 + i]; if (!o) break; const x = b.x + .5 + i % 3, z = b.z + .5 + Math.floor(i / 3); dyn.push({ k: x + z - .1, pile: 'p_' + o[0] + o[1], X: V.sx(x, z), Y: V.sy(x, z) }); } }
  const WALK = [1, 2, 3, 2];
  function actor(S, o, s, time) {
    if (o.pile) { put(o.pile, o.X, o.Y - V.zoom * .06, s); return; } const p = o.p, u = o.u, d = ((Math.round((p.f || 0) / (Math.PI / 4)) % 8) + 8) % 8, mv = S.t - (p.mv || -9) < 2; let f = mv ? WALK[Math.floor(time * (u && p.k === 'knight' ? 9 : 7) + p.id) & 3] : 0; if (u && S.t - (p.sw || -99) < 5) f = 4; if (!u && (p.st === 'chop' || p.st === 'pick2')) f = Math.floor(time * 3 + p.id) % 2 ? 4 : 0; if (u && p.k === 'engineer' && f === 2) f = 0;
    let n = u ? p.k + team(S, p.s) + '_' + d + '_' + f : `peasant${p.id % 4}_${d}_${f}`; if (u && !A[n]) n = 'spear3_' + d + '_' + f; if (u && p.s === 0 && p.g === V.grp) { g.strokeStyle = '#ffe08a'; g.lineWidth = 2; g.beginPath(); g.ellipse(o.X, o.Y, V.zoom * .42, V.zoom * .24, 0, 0, 7); g.stroke(); }
    if (V.zoom < 9) { g.fillStyle = u ? ['#4f8be0', '#b061c0', '#5cae68', '#c0714c'][team(S, p.s)] : '#ead9b0'; const r = u ? 3 : 1.6; g.beginPath(); g.arc(o.X, o.Y - 2, r, 0, 7); g.fill(); return; }
    put(n, o.X, o.Y, s); if (p.c && A['i_' + p.c]) { const a = A['i_' + p.c], k = V.zoom * .5 / Math.max(a[3], a[4]); g.drawImage(V.img[2], a[1], a[2], a[3], a[4], o.X - a[3] * k / 2, o.Y - V.zoom * 1.28, a[3] * k, a[4] * k); }
    if (u && p.hp < D.u[p.k].hp) bar(o.X, o.Y - V.zoom * 1.25, V.zoom * .8, p.hp / D.u[p.k].hp, p.s);
  }
  function bar(x, y, w, q, side) { g.fillStyle = 'rgba(12,8,4,.8)'; g.fillRect(x - w / 2 - 1, y - 1, w + 2, 5); g.fillStyle = side === 0 ? (q > .4 ? '#7fc46a' : '#e0a040') : '#d6573f'; g.fillRect(x - w / 2, y, w * Math.max(0, q), 3); }
  function mark(b) { const s = D.b[b.k].s; g.strokeStyle = '#ffe08a'; g.lineWidth = 2; quad(b.x, b.z, s, s); g.stroke(); }
  function quad(x, z, w, d) { g.beginPath(); g.moveTo(V.sx(x, z), V.sy(x, z)); g.lineTo(V.sx(x + w, z), V.sy(x + w, z)); g.lineTo(V.sx(x + w, z + d), V.sy(x + w, z + d)); g.lineTo(V.sx(x, z + d), V.sy(x, z + d)); g.closePath(); }
  const CH = { house: [.95, 1.7, .7], bakery: [1.1, 1.9, .67], brewery: [1.42, 2.1, .44], inn: [1.43, 2.8, .68] };
  function smoke(S, b, time) { const c = CH[b.k]; if (!c) return; for (let i = 0; i < 5; i++) { const q = (time * .28 + i / 5 + b.id * .13) % 1, x = V.sx(b.x + c[0], b.z + c[2]) + q * V.zoom * .7, y = V.sy(b.x + c[0], b.z + c[2], c[1]) - q * V.zoom * 1.5; g.fillStyle = `rgba(226,220,208,${.34 * (1 - q)})`; g.beginPath(); g.arc(x, y, V.zoom * (.1 + q * .28), 0, 7); g.fill(); } }
  function flame(x, y, t) { for (let i = 0; i < 4; i++) { const h = V.zoom * (.3 + .12 * Math.sin(t * 11 + i * 2)); g.fillStyle = ['rgba(255,120,30,.75)', 'rgba(255,170,50,.8)', 'rgba(255,220,120,.85)', 'rgba(255,140,40,.7)'][i]; g.beginPath(); g.ellipse(x + (i - 1.5) * V.zoom * .08, y - h * .5, V.zoom * .08, h * .6, 0, 0, 7); g.fill(); } }
  function orders(S, time) { for (const u of S.units) if (u.s === 0 && u.g === V.grp && u.o === 'go') { const h = lift(S, u.tx, u.tz), x = V.sx(u.tx + .5, u.tz + .5), y = V.sy(u.tx + .5, u.tz + .5, h); g.fillStyle = 'rgba(255,224,138,.75)'; g.beginPath(); g.arc(x, y, 2.5 + Math.sin(time * 5) * .8, 0, 7); g.fill(); } }
  /* an arrow at the edge of the screen toward an army you cannot see */
  function edge(S, time) { let x = 0, z = 0, n = 0; for (const u of S.units) if (u.s !== 0 && (u.o === 'atk' || u.o === 'foe')) { x += u.x; z += u.z; n++; } if (!n) return; const X = V.sx(x / n, z / n), Y = V.sy(x / n, z / n); V.foe = [x / n, z / n]; if (X > 20 && X < V.W - 20 && Y > 120 && Y < V.H - 120) return; const a = Math.atan2(Y - V.H / 2, X - V.W / 2), cx = Math.max(30, Math.min(V.W - 30, V.W / 2 + Math.cos(a) * V.W)), cy = Math.max(170, Math.min(V.H - 190, V.H / 2 + Math.sin(a) * V.H)), r = 13 + Math.sin(time * 5) * 2; g.save(); g.translate(cx, cy); g.rotate(a); g.fillStyle = '#d6472f'; g.strokeStyle = '#fff2d0'; g.lineWidth = 2; g.beginPath(); g.moveTo(r, 0); g.lineTo(-r * .8, -r * .8); g.lineTo(-r * .4, 0); g.lineTo(-r * .8, r * .8); g.closePath(); g.fill(); g.stroke(); g.restore(); }
  /* where this kind of building may go */
  function overlay(S) { const on = D.b[V.ghost.k].on; if (!on) return; const t = { fert: T.FERT, rock: T.ROCK, iron: T.IRON }[on], N = S.N; g.fillStyle = 'rgba(255,232,150,.3)'; g.beginPath(); for (let i = 0; i < N * N; i++) if (S._.terr[i] === t && !S._.occ[i]) { const x = i % N, z = (i / N) | 0, X = V.sx(x, z), Y = V.sy(x, z); if (X < -40 || X > V.W + 40 || Y < -40 || Y > V.H + 40) continue; g.moveTo(X, Y); g.lineTo(V.sx(x + 1, z), V.sy(x + 1, z)); g.lineTo(V.sx(x + 1, z + 1), V.sy(x + 1, z + 1)); g.lineTo(V.sx(x, z + 1), V.sy(x, z + 1)); g.closePath(); } g.fill(); }
  /* the round handle that moves a ghost: just below its middle */
  V.grip = (h, raw) => { const d = D.b[h.k], cx = (h.a[0] + h.b[0]) / 2 + d.s / 2, cz = (h.a[1] + h.b[1]) / 2 + d.s / 2, x = V.sx(cx, cz), y = V.sy(cx, cz); if (raw) return [x, y]; const low = d.line ? Math.max(V.sy(h.a[0] + .5, h.a[1] + .5), V.sy(h.b[0] + .5, h.b[1] + .5)) + V.zoom * .6 : y + d.s * V.zoom * Q * SE; return [x, low + 34]; };
  function ghost(S, time) { const h = V.ghost, d = D.b[h.k], s = V.zoom / K; for (const c of h.cells) { g.fillStyle = c.bad ? 'rgba(214,71,47,.5)' : 'rgba(127,214,110,.42)'; quad(c.x, c.z, d.s, d.s); g.fill(); }
    const L = h.cells.slice().sort((a, b) => a.x + a.z - b.x - b.z), has = (x, z) => L.some(c => c.x === x && c.z === z) || isW(S, x, z); for (const c of L) { const x = V.sx(c.x + d.s / 2, c.z + d.s / 2), y = V.sy(c.x + d.s / 2, c.z + d.s / 2); const n = h.k === 'wall' ? 'wall' + ((has(c.x + 1, c.z) ? 1 : 0) | (has(c.x - 1, c.z) ? 2 : 0) | (has(c.x, c.z + 1) ? 4 : 0) | (has(c.x, c.z - 1) ? 8 : 0)) : name(S, { k: h.k, r: h.r, s: 0, id: 1, x: c.x, z: c.z }, time); g.globalAlpha = c.bad ? .45 : .82; if (d.grow) for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) put(d.grow === 'wheat' ? 'wheat3' : 'otree1', V.sx(c.x + 1 + i * 2, c.z + 1 + j * 2), V.sy(c.x + 1 + i * 2, c.z + 1 + j * 2), s); else put(n, x, y, s); g.globalAlpha = 1; }
    if (d.line) for (const e of [h.a, h.b]) { const x = V.sx(e[0] + .5, e[1] + .5), y = V.sy(e[0] + .5, e[1] + .5, h.k === 'wall' ? 2.4 : .8), r = 13 + Math.sin(time * 4) * 1.5; g.fillStyle = '#d4ae66'; g.strokeStyle = '#2a1a0a'; g.lineWidth = 2.5; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#2a1a0a'; for (const q of [-1, 1]) { g.beginPath(); g.moveTo(x + q * 9, y); g.lineTo(x + q * 3.5, y - 4.5); g.lineTo(x + q * 3.5, y + 4.5); g.fill(); } }
    if (!d.line) { g.strokeStyle = `rgba(255,224,138,${.55 + .35 * Math.sin(time * 5)})`; g.lineWidth = 2.5; quad(h.a[0], h.a[1], d.s, d.s); g.stroke(); }
    const c = V.grip(h, 1), p = V.grip(h); if (h.loose) { const y = c[1] - (d.s * .5 + 2.6) * V.zoom * .6 - 8 + Math.sin(time * 6) * 5; g.fillStyle = '#ffe08a'; g.strokeStyle = '#2a1a0a'; g.lineWidth = 2; g.beginPath(); g.moveTo(c[0], y + 14); g.lineTo(c[0] - 11, y); g.lineTo(c[0] + 11, y); g.closePath(); g.fill(); g.stroke(); return; }
    g.strokeStyle = 'rgba(42,26,10,.8)'; g.lineWidth = 3; g.beginPath(); g.moveTo(c[0], c[1]); g.lineTo(p[0], p[1]); g.stroke(); g.fillStyle = '#ffe08a'; g.strokeStyle = '#2a1a0a'; g.lineWidth = 2.5; g.beginPath(); g.arc(p[0], p[1], 17, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#2a1a0a'; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, ux = Math.cos(a), uy = Math.sin(a); g.beginPath(); g.moveTo(p[0] + ux * 13, p[1] + uy * 13); g.lineTo(p[0] + ux * 6 - uy * 5, p[1] + uy * 6 + ux * 5); g.lineTo(p[0] + ux * 6 + uy * 5, p[1] + uy * 6 - ux * 5); g.fill(); } g.fillRect(p[0] - 6, p[1] - 1.2, 12, 2.4); g.fillRect(p[0] - 1.2, p[1] - 6, 2.4, 12); }
  V.burst = (x, z, kind) => { if (V.fx.length > 160) return; const n = kind === 'crash' ? 26 : kind === 'hit' ? 5 : 9; for (let i = 0; i < n; i++) V.fx.push({ x: x + (Math.random() - .5) * (kind === 'crash' ? 1.4 : .4), z: z + (Math.random() - .5) * (kind === 'crash' ? 1.4 : .4), y: kind === 'gold' ? .6 : Math.random() * 1.2, vx: (Math.random() - .5) * .05, vz: (Math.random() - .5) * .05, vy: Math.random() * (kind === 'gold' ? .07 : .06), l: .5 + Math.random() * .5, m: 1, r: .05 + Math.random() * (kind === 'crash' ? .13 : .05), c: kind === 'gold' ? '#ffd968' : kind === 'down' ? '#a8402e' : ['#cbb68c', '#9c8a68', '#e0d2b0'][i % 3] }); if (kind === 'crash') V.shake = Math.min(1, V.shake + .5); };
})();
