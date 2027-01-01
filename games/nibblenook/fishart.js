/* Nibble Nook: fish art. Exposes window.NNFishArt.
   model(fish) -> THREE.Group (~1 unit long along +X, head toward +X, tail child named 'tail')
   swim(group, t, speed) -> wiggles tail and body
   portrait(fish, px) -> side-view painted <canvas> (px x px*0.6), cached per (id, px)
   Geometry is built once per body type, materials and textures once per species. */
(function () {
  'use strict';

  var PI = Math.PI;
  var INK = '#4a3526';
  var CREAM = '#fff6e6';

  /* ---------- small helpers ---------- */
  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { var s = (seed % 2147483646) + 1; return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
  function rgb(h) { h = String(h || '#888888').replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&'); var n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function hex(c) { return '#' + c.map(function (v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? '0' : '') + v.toString(16); }).join(''); }
  function mix(a, b, t) { var A = rgb(a), B = rgb(b); return hex([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]); }
  function rgba(c, a) { var A = rgb(c); return 'rgba(' + A[0] + ',' + A[1] + ',' + A[2] + ',' + a + ')'; }
  function dark(c, t) { return mix(c, '#2a1a12', t); }
  function light(c, t) { return mix(c, CREAM, t); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function canvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

  /* ---------- body types ---------- */
  var DEF = {
    mode: 'side', bl: 0.76, H: 0.12, p: 0.65, a: 1.3, ped: 0.3, wr: 0.5, cf: 0,
    tail: 'fork', tl: 0.26, th: 1.0,
    dorsal: ['sail', 0.38, 0.7, 0.1], dorsal2: null, anal: ['sail', 0.15, 0.35, 0.05],
    pect: 0.08, eye: [0.85, 0.25], er: 0.042, split: 0
  };
  var TYPES = {
    darter: { H: 0.11, wr: 0.45, dorsal: ['sail', 0.3, 0.72, 0.13], anal: ['sail', 0.15, 0.32, 0.06], er: 0.048 },
    round: { bl: 0.8, H: 0.2, p: 0.6, a: 1.25, ped: 0.25, tail: 'fan', tl: 0.22, th: 1.35, dorsal: ['long', 0.28, 0.72, 0.08], anal: ['sail', 0.12, 0.36, 0.07], er: 0.05, eye: [0.84, 0.3] },
    carp: { H: 0.16, p: 0.62, ped: 0.32, wr: 0.55, tl: 0.25, th: 1.15, dorsal: ['long', 0.25, 0.62, 0.09], anal: ['sail', 0.12, 0.26, 0.06], barbels: 1, er: 0.042, eye: [0.86, 0.22] },
    pike: { bl: 0.84, H: 0.085, p: 0.95, a: 1.0, ped: 0.45, wr: 0.7, cf: 0.1, tl: 0.22, th: 1.05, dorsal: ['sail', 0.08, 0.28, 0.075], anal: ['sail', 0.08, 0.26, 0.055], er: 0.036, eye: [0.86, 0.4] },
    deep: { H: 0.19, p: 0.42, a: 1.5, ped: 0.33, wr: 0.62, tail: 'fan', tl: 0.22, th: 1.25, dorsal: ['spiny', 0.25, 0.75, 0.075], anal: ['sail', 0.15, 0.38, 0.07], er: 0.042, eye: [0.86, 0.4], bigMouth: 1 },
    sunfish: { bl: 0.78, H: 0.24, p: 0.6, a: 1.2, ped: 0.22, wr: 0.32, tail: 'fan', tl: 0.2, th: 1.4, dorsal: ['spiny', 0.25, 0.7, 0.085], anal: ['sail', 0.15, 0.45, 0.08], er: 0.048, eye: [0.85, 0.3], ear: 1 },
    catfish: { bl: 0.84, H: 0.1, p: 0.35, a: 1.6, ped: 0.35, wr: 1.0, cf: 0.2, tail: 'fan', tl: 0.22, th: 1.1, dorsal: ['sail', 0.55, 0.7, 0.09], anal: ['long', 0.08, 0.45, 0.04], whiskers: 1, er: 0.034, eye: [0.9, 0.5] },
    trout: { H: 0.12, p: 0.7, ped: 0.32, wr: 0.55, tail: 'square', tl: 0.24, dorsal: ['sail', 0.42, 0.62, 0.095], dorsal2: ['sail', 0.16, 0.21, 0.035], anal: ['sail', 0.17, 0.3, 0.055], er: 0.04 },
    shark: { bl: 0.8, H: 0.11, p: 0.9, a: 1.45, ped: 0.22, wr: 0.8, tail: 'shark', tl: 0.3, th: 1.15, dorsal: ['tri', 0.42, 0.62, 0.17], dorsal2: ['tri', 0.12, 0.18, 0.04], anal: ['tri', 0.12, 0.18, 0.035], pect: 0.17, er: 0.03, eye: [0.86, 0.2], gills: 1 },
    sword: { bl: 0.72, H: 0.11, p: 1.0, a: 1.4, ped: 0.2, wr: 0.6, tail: 'crescent', tl: 0.25, th: 1.35, dorsal: ['sail', 0.3, 0.86, 0.17], anal: ['tri', 0.12, 0.22, 0.05], bill: 0.3, er: 0.032, eye: [0.86, 0.25], pect: 0.1 },
    long: { bl: 0.88, H: 0.078, p: 0.9, a: 1.1, ped: 0.45, wr: 0.75, tail: 'fan', tl: 0.16, th: 1.2, dorsal: ['long', 0.08, 0.35, 0.05], anal: ['long', 0.08, 0.3, 0.04], split: 0.38, er: 0.032, eye: [0.88, 0.3], pect: 0.06 },
    eel: { bl: 0.92, H: 0.068, p: 0.45, a: 1.0, ped: 0.15, wr: 0.8, tail: 'point', tl: 0.12, th: 1.2, dorsal: ['long', 0.02, 0.62, 0.035], anal: ['long', 0.02, 0.5, 0.03], split: 0.45, er: 0.03, eye: [0.9, 0.3], pect: 0.05 },
    puffer: { bl: 0.8, H: 0.28, p: 0.5, a: 1.05, ped: 0.22, wr: 0.9, tail: 'fan', tl: 0.17, th: 1.3, dorsal: ['sail', 0.25, 0.42, 0.06], anal: ['sail', 0.25, 0.4, 0.05], spikes: 1, er: 0.055, eye: [0.8, 0.32], pect: 0.09 },
    flat: { mode: 'top', bl: 0.85, W: 0.26, p: 0.6, a: 1.1, ped: 0.25, hr: 0.18, tail: 'fan', tl: 0.17, th: 1.3, frill: 0.035, dorsal: null, anal: null, pect: 0, er: 0.034, eye: [0.84, 0.22] },
    ray: { mode: 'top', bl: 0.6, W: 0.46, hr: 0.12, tail: 'whip', tl: 0.5, th: 1, dorsal: null, anal: null, pect: 0, er: 0.034, eye: [0.78, 0.18], diamond: 1 },
    jelly: { mode: 'jelly', er: 0.034 },
    /* eighth pass: eight more bodies (see "more body types" further down for their profiles and extra parts) */
    box: { bl: 0.8, H: 0.17, wr: 0.85, sq: 0.5, prof: profBox, tail: 'fan', tl: 0.17, th: 0.95, dorsal: ['sail', 0.2, 0.36, 0.05], anal: ['sail', 0.2, 0.36, 0.045], pect: 0.075, eye: [0.82, 0.42], er: 0.05 },
    moon: { bl: 0.7, H: 0.23, p: 0.62, a: 1.1, ped: 0.14, wr: 0.2, tail: 'crescent', tl: 0.2, th: 1.2, dorsal: ['sickle', 0.3, 0.66, 0.19], anal: ['sickle', 0.3, 0.66, 0.19], pect: 0.07, eye: [0.86, 0.22], er: 0.045 },
    angler: { bl: 0.76, H: 0.25, p: 0.5, a: 2.1, ped: 0.16, wr: 0.8, tail: 'fan', tl: 0.2, th: 0.85, dorsal: ['spiny', 0.1, 0.36, 0.06], anal: ['sail', 0.1, 0.28, 0.05], pect: 0.1, eye: [0.78, 0.55], er: 0.03, jaw: 1 },
    ribbon: { bl: 0.95, H: 0.06, wr: 0.4, prof: profRibbon, tail: 'point', tl: 0.04, th: 1, dorsal: ['long', 0.03, 0.9, 0.04], anal: null, split: 0.45, pect: 0, eye: [0.955, 0.15], er: 0.024, noGill: 1 },
    squid: { bl: 0.58, H: 0.105, wr: 0.92, prof: profSquid, tail: 'arms', tl: 0.42, th: 0.4, dorsal: null, anal: null, pect: 0, eye: [0.17, 0.15], er: 0.04, noGill: 1, noMouth: 1 },
    lobster: { mode: 'top', bl: 0.6, W: 0.1, hr: 0.7, prof: profLobster, tail: 'fan', tl: 0.13, th: 2.0, dorsal: null, anal: null, pect: 0, eye: [0.93, 0.55], er: 0.026, segs: [0.12, 0.23, 0.34, 0.45, 0.56] },
    hammer: { mode: 'top', bl: 0.76, W: 0.21, prof: profHammer, hfn: highHammer, tail: 'shark', tl: 0.26, th: 1.0, vtail: 1, dorsal: null, anal: null, pect: 0, eye: [0.945, 0.88], er: 0.028 },
    horse: { mode: 'horse', er: 0.03 }
  };

  // tail fin outlines, joint at the origin, pointing toward -X (x in [-1, 0.1], y in [-1, 1])
  var TAILS = {
    fork: [[0.1, 0.22], [-0.55, 0.55], [-1, 1], [-0.82, 0.5], [-0.6, 0], [-0.82, -0.5], [-1, -1], [-0.55, -0.55], [0.1, -0.22]],
    fan: [[0.1, 0.25], [-0.5, 0.75], [-0.85, 0.8], [-1, 0.4], [-1.03, 0], [-1, -0.4], [-0.85, -0.8], [-0.5, -0.75], [0.1, -0.25]],
    square: [[0.1, 0.22], [-0.7, 0.85], [-1, 0.9], [-0.92, 0.3], [-0.9, 0], [-0.92, -0.3], [-1, -0.9], [-0.7, -0.85], [0.1, -0.22]],
    crescent: [[0.1, 0.18], [-0.5, 0.4], [-1, 1.05], [-0.75, 0.35], [-0.55, 0], [-0.75, -0.35], [-1, -1.05], [-0.5, -0.4], [0.1, -0.18]],
    shark: [[0.1, 0.25], [-0.45, 0.55], [-1, 1.1], [-0.8, 0.55], [-0.5, 0], [-0.6, -0.45], [-0.45, -0.6], [0.1, -0.25]],
    point: [[0.1, 0.6], [-0.5, 0.45], [-1, 0], [-0.5, -0.45], [0.1, -0.6]],
    whip: [[0.05, 0.03], [-1, 0], [0.05, -0.03]],
    arms: [[0.1, 0.95], [-0.4, 0.9], [-0.72, 0.8], [-0.4, 0.68], [-0.06, 0.6], [-0.5, 0.5], [-0.82, 0.5], [-0.95, 0.56], [-1, 0.44], [-0.9, 0.36], [-0.8, 0.4], [-0.5, 0.33], [-0.06, 0.2], [-0.45, 0.1], [-0.8, 0], [-0.45, -0.1], [-0.06, -0.2],
      [-0.5, -0.33], [-0.8, -0.4], [-0.9, -0.36], [-1, -0.44], [-0.95, -0.56], [-0.82, -0.5], [-0.5, -0.5], [-0.06, -0.6], [-0.4, -0.68], [-0.72, -0.8], [-0.4, -0.9], [0.1, -0.95]]
  };
  var PECT = [[0.05, 0.15], [-0.45, 0.4], [-0.9, 0.25], [-1, 0], [-0.75, -0.2], [-0.3, -0.2], [0.05, -0.12]];

  function params(body) {
    var t = TYPES[body] ? body : 'trout';
    var P = {}, k;
    for (k in DEF) P[k] = DEF[k];
    for (k in TYPES[t]) P[k] = TYPES[t][k];
    P.type = t;
    return P;
  }

  /* ---------- 2D layout shared by the 3D model and the portrait ---------- */
  var layouts = {};
  function layout(body) {
    var P = params(body);
    if (layouts[P.type]) return layouts[P.type];
    var L = { P: P, mode: P.mode };
    if (P.mode === 'jelly') { layoutJelly(L); return (layouts[P.type] = L); }
    if (P.mode === 'horse') { layoutHorse(L); return (layouts[P.type] = L); }

    var shape = function (t, A) { // A = max half size
      if (P.prof) return A * P.prof(t);
      var s = Math.pow(clamp(t, 0, 1), P.a), sn = Math.max(0, Math.sin(PI * s)), k = P.ped * (1 - t);
      return A * (k + (1 - k) * Math.pow(sn, P.p));
    };
    var diamond = function (t) {
      var m = 0.55, v = t < m ? (t + 0.06) / (m + 0.06) : (1 - t) / (1 - m);
      return P.W * Math.pow(clamp(v, 0, 1), 0.75);
    };
    L.X = function (t) { return 0.5 - P.bl + t * P.bl; };
    if (P.mode === 'side') {
      L.h = function (t) { return shape(t, P.H); };
      L.w = function (t) { return shape(t, P.H) * P.wr; };
      L.c = function (t) { return shape(t, P.H) * P.cf; };
    } else {
      L.w = P.diamond ? diamond : function (t) { return shape(t, P.W); };
      L.h = P.hfn || function (t) { return L.w(t) * P.hr + 0.006 * Math.sin(PI * t); };
      L.c = function () { return 0; };
    }
    // vertical extent used for texture mapping ("q" is y for side view, z for top view)
    var qmin = 1e9, qmax = -1e9;
    for (var i = 0; i <= 64; i++) {
      var t = i / 64;
      if (P.mode === 'side') { qmin = Math.min(qmin, L.c(t) - L.h(t)); qmax = Math.max(qmax, L.c(t) + L.h(t)); }
      else { qmax = Math.max(qmax, L.w(t)); }
    }
    if (P.mode !== 'side') qmin = -qmax;
    L.qmin = qmin; L.qmax = qmax;
    L.jx = L.X(0) + 0.015;
    L.split = P.split;
    L.jxs = P.split ? L.X(P.split) : L.jx; // pivot of the tail group

    // tail fin outline (model coords, side or top plane)
    var tw = P.tl * P.th * 0.5;
    if (P.tail === 'point') tw = Math.max(tw, L.h(0) * 1.4);
    L.tailPoly = TAILS[P.tail].map(function (p) { return [L.jx + p[0] * P.tl, p[1] * tw]; });

    // vertical fins
    L.fins = []; // {poly, base:[x,y], rear:bool}
    function addFin(spec, bottom) {
      if (!spec) return;
      if (P.split && spec[1] < P.split && spec[2] > P.split) {
        addFin([spec[0], spec[1], P.split, spec[3], spec[1], spec[2]], bottom);
        addFin([spec[0], P.split, spec[2], spec[3], spec[1], spec[2]], bottom);
        return;
      }
      var kind = spec[0], t0 = spec[1], t1 = spec[2], hg = spec[3], n = kind === 'spiny' ? 9 : 7, base = [], tops = [];
      for (var i = 0; i < n; i++) {
        var t = t0 + (t1 - t0) * (i / (n - 1)), u = spec[4] != null ? (t - spec[4]) / (spec[5] - spec[4]) : i / (n - 1), x = L.X(t), c = L.c(t), h = L.h(t), f;
        base.push([x, bottom ? c - h * 0.7 : c + h * 0.7]);
        if (kind === 'sail') f = hg * Math.pow(Math.max(0, Math.sin(PI * Math.pow(u, 1.4))), 0.6);
        else if (kind === 'long') f = hg * Math.pow(Math.max(0, Math.sin(PI * u)), 0.5);
        else if (kind === 'spiny') f = hg * Math.pow(Math.max(0, Math.sin(PI * Math.pow(u, 1.2))), 0.5) * (i % 2 ? 0.62 : 1);
        else if (kind === 'sickle') f = hg * Math.pow(Math.max(0, Math.sin(PI * Math.pow(u, 1.9))), 1.3);
        else f = hg * Math.pow(u < 0.7 ? u / 0.7 : (1 - u) / 0.3, 0.9);
        var sweep = kind === 'tri' ? 0.6 : kind === 'sickle' ? 1.25 : 0.35;
        tops.push([x - f * sweep, bottom ? c - h - f : c + h + f]);
      }
      var mid = base[Math.floor(n / 2)];
      L.fins.push({ poly: base.concat(tops.reverse()), base: mid, rear: !!(P.split && t1 <= P.split + 0.006) });
    }
    if (P.mode === 'side') { addFin(P.dorsal, false); addFin(P.dorsal2, false); addFin(P.anal, true); }

    // pectoral fin
    if (P.pect) {
      var tp = P.eye[0] - 0.13, ry = -0.25;
      L.pect = {
        x: L.X(tp), y: L.c(tp) - L.h(tp) * 0.3, z: L.w(tp) * Math.sqrt(1 - ry * ry) * 0.92,
        poly: PECT.map(function (p) { return [p[0] * P.pect, p[1] * P.pect * 0.6]; })
      };
    }
    // eyes
    var te = P.eye[0], r = P.er;
    if (P.mode === 'side') {
      var ey = P.eye[1], ez = L.w(te) * Math.sqrt(1 - ey * ey);
      L.eyes = [{ x: L.X(te), y: L.c(te) + L.h(te) * ey, z: ez - r * 0.3, r: r }];
    } else {
      var zq = L.w(te) * P.eye[1] / 0.22 * 0.22, yy = L.h(te) * Math.sqrt(Math.max(0, 1 - Math.pow(zq / L.w(te), 2)));
      L.eyes = [{ x: L.X(te), y: yy - r * 0.25, z: zq, q: zq, r: r }, { x: L.X(te), y: yy - r * 0.25, z: -zq, q: -zq, r: r }];
    }
    // whiskers (x, y, dz, length)
    L.whiskers = [];
    if (P.whiskers) {
      var tw0 = 0.965, wx = L.X(tw0), wy = L.c(tw0) - L.h(tw0) * 0.35, wz = L.w(tw0) * 0.45;
      [[0.45, -0.35, 0.8, 0.22], [0.8, -0.55, 0.3, 0.11], [0.6, 0.15, 0.7, 0.13]].forEach(function (d) {
        L.whiskers.push({ o: [wx, wy, wz], d: d });
      });
    }
    if (P.barbels) {
      var tb = 0.97;
      L.whiskers.push({ o: [L.X(tb), L.c(tb) - L.h(tb) * 0.3, L.w(tb) * 0.4], d: [0.6, -0.7, 0.35, 0.06] });
    }
    // extra flat parts some bodies carry (horns, a lure, feelers, legs, plumes)
    L.extras = EXTRA[P.type] ? EXTRA[P.type](L, P) : [];
    // extents
    var pts = [[0.5 + (P.bill || 0), 0], [L.X(0), 0]].concat(L.tailPoly);
    L.extras.forEach(function (e) { if (e.bulb) { pts.push([e.bulb[0] + e.bulb[2], e.bulb[1] + e.bulb[2]]); return; } if (e.v) return; pts = pts.concat(e.poly); if (e.m) e.poly.forEach(function (p) { pts.push([p[0], -p[1]]); }); });
    for (i = 0; i <= 32; i++) { t = i / 32; if (P.mode === 'side') { pts.push([L.X(t), L.c(t) + L.h(t)], [L.X(t), L.c(t) - L.h(t)]); } else { pts.push([L.X(t), L.w(t) + (P.frill || 0)], [L.X(t), -L.w(t) - (P.frill || 0)]); } }
    L.fins.forEach(function (f) { pts = pts.concat(f.poly); });
    L.whiskers.forEach(function (wk) { var d = wk.d, dl = Math.hypot(d[0], d[1], d[2]); pts.push([wk.o[0] + d[0] / dl * d[3], wk.o[1] + d[1] / dl * d[3]]); });
    L.box = bbox(pts);
    L.cx = (L.box[0] + L.box[2]) / 2;
    L.cy = P.mode === 'side' ? (L.qmin + L.qmax) / 2 : 0;
    L.scale = 1 / (L.box[2] - L.box[0]);
    return (layouts[P.type] = L);
  }

  function layoutJelly(L) {
    var br = 0.3, bh = 0.34, tilt = 0.35;
    L.br = br; L.bh = bh; L.tilt = tilt; L.rot = -(PI / 2 - tilt);
    var prof = [];
    for (var i = 0; i <= 6; i++) { var an = (i / 6) * (PI / 2); prof.push([br * Math.sin(an), bh * Math.cos(an)]); }
    prof.push([br * 1.03, -0.025], [br * 0.9, -0.035], [br * 0.78, 0.0]);
    L.prof = prof;
    var cr = Math.cos(L.rot), sr = Math.sin(L.rot);
    L.rotP = function (x, y) { return [x * cr - y * sr, x * sr + y * cr]; };
    var ct = Math.cos(tilt), st = Math.sin(tilt);
    L.rotT = function (x, y) { return [x * ct - y * st, x * st + y * ct]; };
    // tentacles: [rho, phi, length, width, phase]
    L.tent = [];
    for (i = 0; i < 6; i++) L.tent.push([br * 0.62, (i / 6) * PI * 2 + 0.3, 0.52 + (i % 3) * 0.06, 0.018, i * 1.3]);
    L.tent.push([0.05, PI / 2, 0.34, 0.045, 0.5], [0.05, -PI / 2, 0.3, 0.045, 2.1]);
    // eyes on the bell (local lathe coords -> model)
    var ea = 1.0, er = 0.034, rr = br * Math.sin(ea), yy = bh * Math.cos(ea);
    L.eyes = [0.62, PI - 0.62].map(function (ph) {
      var lx = rr * Math.sin(ph), lz = rr * Math.cos(ph), p = L.rotP(lx, yy);
      return { x: p[0], y: p[1], z: lz * 1.0, r: er, front: lz > 0 };
    });
    var pts = [];
    prof.forEach(function (p) { pts.push(L.rotP(p[0], p[1]), L.rotP(-p[0], p[1])); });
    L.tent.forEach(function (tn) { pts.push(L.rotT(-tn[2], tn[0] * Math.cos(tn[1]) + 0.03), L.rotT(-tn[2], tn[0] * Math.cos(tn[1]) - 0.03)); });
    L.box = bbox(pts);
    L.cx = (L.box[0] + L.box[2]) / 2;
    L.cy = (L.box[1] + L.box[3]) / 2;
    L.scale = 1 / (L.box[2] - L.box[0]);
  }

  function bbox(pts) {
    var b = [1e9, 1e9, -1e9, -1e9];
    pts.forEach(function (p) { b[0] = Math.min(b[0], p[0]); b[1] = Math.min(b[1], p[1]); b[2] = Math.max(b[2], p[0]); b[3] = Math.max(b[3], p[1]); });
    return b;
  }

  /* ---------- more body types (eighth pass) ----------
     box = a boxy trunkfish with two little horns · moon = a tall disc with long swept fins · angler = a wide-mouthed
     lump with a lit lure · ribbon = a very long ribbon with head plumes and streamers · squid = a pointed mantle with
     trailing arms · lobster = a clawless long-tailed crawler seen from above · hammer = a shark with a wide flat head,
     seen from above · horse = an upright curly-tailed sea pony (its own mode, a tube along a curved spine).
     prof*(t) give a body's half size along its length (t = 0 tail .. 1 nose) as a share of its biggest;
     EXTRA[type](L, P) lists flat parts: { poly, base } plus z (a pair at +-z), m (mirrored, top view), v (upright,
     3D only), front (painted over the body), or { bulb: [x, y, r] } for a lit lure. */
  function smooth(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }
  function capAt(t, e) { return t > 1 - e ? Math.sqrt(Math.max(0, 1 - Math.pow((t - (1 - e)) / e, 2))) : 1; }
  function profBox(t) { return (t < 0.2 ? 0.3 + 0.7 * smooth(t / 0.2) : t < 0.78 ? 1 : 1 - 0.4 * Math.pow((t - 0.78) / 0.22, 2)) * capAt(t, 0.07); }
  function profRibbon(t) { return (0.18 + 0.82 * Math.pow(clamp(t, 0, 1), 0.7)) * capAt(t, 0.09); }
  function profSquid(t) { return t < 0.26 ? 0.6 + 0.12 * Math.sin(PI * t / 0.26) : Math.pow(Math.max(0, 1 - Math.pow((t - 0.26) / 0.74, 1.7)), 0.65); }
  function profLobster(t) { var car = Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.74) / 0.26, 2))); return Math.max(car, t < 0.56 ? (0.46 + 0.22 * (t / 0.56)) * smooth(0.35 + t / 0.1) : 0); }
  function profHammer(t) { var b = 0.07 + 0.3 * Math.pow(Math.max(0, Math.sin(PI * clamp(t / 0.92, 0, 1))), 0.9); return t < 0.84 ? b : (b + (1 - b) * smooth((t - 0.84) / 0.04)) * capAt(t, 0.02); }
  function highHammer(t) { return 0.012 + 0.06 * Math.pow(Math.max(0, Math.sin(PI * Math.pow(clamp(t, 0, 1), 0.85))), 0.7); }
  var EXTRA = {
    box: function (L) {
      var x0 = L.X(0.85), h0 = L.h(0.85);
      return [{ poly: [[x0 - 0.03, h0 * 0.9], [x0 + 0.075, h0 + 0.075], [x0 + 0.035, h0 * 0.86]], base: [x0, h0], z: L.w(0.85) * 0.55 }];
    },
    angler: function (L, P) {
      var x0 = L.X(0.8), y0 = L.h(0.8) * 0.96, bx = L.X(0.985), by = P.H + 0.12;
      return [{ poly: [[x0 - 0.012, y0], [x0 + 0.03, by - 0.03], [bx - 0.05, by + 0.012], [bx, by + 0.004], [bx, by - 0.008], [bx - 0.05, by - 0.004], [x0 + 0.045, by - 0.05], [x0 + 0.014, y0]], base: [x0, y0] },
        { bulb: [bx + 0.012, by - 0.004, 0.034] }];
    },
    ribbon: function (L) {
      var x0 = L.X(0.9), y0 = L.h(0.9) * 0.9, x1 = L.X(0.86), y1 = -L.h(0.86) * 0.8, out = [];
      [[-0.16, 0.1], [-0.1, 0.16], [-0.03, 0.19]].forEach(function (d, i) {
        out.push({ poly: [[x0 - 0.03 + i * 0.014, y0], [x0 + d[0], y0 + d[1]], [x0 + 0.008 + i * 0.014, y0]], base: [x0, y0] });
      });
      out.push({ poly: [[x1, y1], [x1 - 0.2, y1 - 0.075], [x1 - 0.27, y1 - 0.07], [x1 - 0.285, y1 - 0.1], [x1 - 0.25, y1 - 0.115], [x1 - 0.2, y1 - 0.092], [x1 - 0.025, y1]], base: [x1, y1], z: 0.012 });
      return out;
    },
    squid: function (L) {
      var a = L.X(0.6), b = L.X(0.76), c = L.X(0.92), d = L.X(0.992), out = [];
      [1, -1].forEach(function (q) {
        out.push({ poly: [[a, q * L.h(0.6) * 0.7], [b, q * (L.h(0.76) + 0.085)], [c, q * (L.h(0.92) + 0.045)], [d, q * 0.012], [c, q * L.h(0.92) * 0.5], [a, q * L.h(0.6) * 0.4]], base: [b, q * L.h(0.76) * 0.8] });
      });
      return out;
    },
    lobster: function (L) {
      var out = [], hx = L.X(0.95);
      out.push({ poly: [[hx, 0.02], [hx + 0.14, 0.13], [hx + 0.34, 0.235], [hx + 0.145, 0.108], [hx + 0.01, 0.048]], base: [hx, 0.03], m: 1 });
      out.push({ poly: [[hx + 0.01, 0.01], [hx + 0.12, 0.05], [hx + 0.015, 0.03]], base: [hx, 0.02], m: 1 });
      [0.62, 0.7, 0.78, 0.86].forEach(function (t, i) {
        var x = L.X(t), w = L.w(t), k = (i - 1.5) * 0.03;
        out.push({ poly: [[x + 0.02, w * 0.8], [x + 0.016 + k * 0.5, w + 0.07], [x + k * 1.6, w + 0.12], [x - 0.012 + k * 0.5, w + 0.062], [x - 0.018, w * 0.8]], base: [x, w * 0.8], m: 1 });
      });
      return out;
    },
    hammer: function (L) {
      var x = L.X(0.66), w = L.w(0.66), dx = L.X(0.6);
      return [{ poly: [[x + 0.02, w * 0.7], [x - 0.11, w + 0.15], [x - 0.115, w + 0.1], [x - 0.07, w * 0.7]], base: [x - 0.02, w * 0.7], m: 1 },
        { poly: [[dx, 0.03], [dx - 0.1, 0.19], [dx - 0.12, 0.12], [dx - 0.14, 0.03]], base: [dx - 0.06, 0.03], v: 1 }];
    }
  };

  // the sea pony's spine: [x, y, radius] from the tip of its curled tail up to the end of its snout
  var HORSE = [[0.03, -0.39, 0.012], [0.09, -0.38, 0.018], [0.105, -0.455, 0.024], [0.03, -0.5, 0.03], [-0.055, -0.45, 0.038], [-0.085, -0.33, 0.05], [-0.06, -0.19, 0.07], [-0.005, -0.05, 0.098],
    [0.015, 0.09, 0.104], [-0.02, 0.21, 0.086], [-0.045, 0.31, 0.062], [-0.01, 0.4, 0.06], [0.065, 0.435, 0.062], [0.13, 0.415, 0.044], [0.22, 0.375, 0.023], [0.3, 0.345, 0.024]];
  function layoutHorse(L) {
    var P = L.P, sp = [], C = HORSE, n = C.length, i, k, d;
    for (i = 0; i < n - 1; i++) {
      var p0 = C[Math.max(0, i - 1)], p1 = C[i], p2 = C[i + 1], p3 = C[Math.min(n - 1, i + 2)];
      for (k = 0; k < 4; k++) {
        var u = k / 4, u2 = u * u, u3 = u2 * u, pt = [];
        for (d = 0; d < 3; d++) pt.push(0.5 * (2 * p1[d] + (p2[d] - p0[d]) * u + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * u2 + (3 * p1[d] - p0[d] - 3 * p2[d] + p3[d]) * u3));
        sp.push(pt);
      }
    }
    sp.push(C[n - 1].slice());
    L.spine = sp;
    L.jxs = -0.075; L.jys = 0.13; // the little back fin flutters round this point
    L.tailPoly = [[0.01, 0.1], [-0.07, 0.115], [-0.105, 0.06], [-0.115, 0], [-0.1, -0.06], [-0.06, -0.1], [0.01, -0.08]].map(function (p) { return [L.jxs + p[0], L.jys + p[1]]; });
    L.fins = []; L.whiskers = [];
    L.extras = [{ poly: [[-0.03, 0.445], [-0.045, 0.5], [-0.012, 0.475], [0.005, 0.525], [0.025, 0.482], [0.055, 0.515], [0.06, 0.46]], base: [0.015, 0.45] },
      { poly: [[0.045, 0.39], [0.0, 0.365], [-0.005, 0.33], [0.035, 0.345]], base: [0.04, 0.38], z: 0.05, front: 1 }];
    L.eyes = [{ x: 0.082, y: 0.447, z: 0.042, r: P.er }, { x: 0.082, y: 0.447, z: -0.042, r: P.er }];
    var pts = L.tailPoly.slice();
    sp.forEach(function (p) { pts.push([p[0] - p[2], p[1] - p[2]], [p[0] + p[2], p[1] + p[2]]); });
    L.extras.forEach(function (e) { pts = pts.concat(e.poly); });
    L.box = bbox(pts);
    L.cx = (L.box[0] + L.box[2]) / 2; L.cy = (L.box[1] + L.box[3]) / 2;
    L.scale = 1 / (L.box[3] - L.box[1]);
  }
  function horseGeo(L) {
    var sp = L.spine, n = sp.length, m = 8, pos = [], uv = [], idx = [], i, j;
    for (i = 0; i < n; i++) {
      var a = sp[Math.max(0, i - 1)], b = sp[Math.min(n - 1, i + 1)], tx = b[0] - a[0], ty = b[1] - a[1], tl = Math.hypot(tx, ty) || 1, r = sp[i][2];
      for (j = 0; j < m; j++) {
        var an = (j / m) * PI * 2, co = Math.cos(an) * r;
        pos.push(sp[i][0] - ty / tl * co, sp[i][1] + tx / tl * co, Math.sin(an) * r * 0.8);
        uv.push(i / (n - 1), 0.5 + 0.5 * Math.cos(an));
      }
    }
    for (i = 0; i < n - 1; i++) for (j = 0; j < m; j++) { var A = i * m + j, B = (i + 1) * m + j, D = i * m + (j + 1) % m, C = (i + 1) * m + (j + 1) % m; idx.push(A, D, B, B, D, C); }
    [0, n - 1].forEach(function (e) {
      var o = pos.length / 3; pos.push(sp[e][0], sp[e][1], 0); uv.push(e ? 1 : 0, 0.5);
      for (j = 0; j < m; j++) { if (e) idx.push(o, e * m + j, e * m + (j + 1) % m); else idx.push(o, (j + 1) % m, j); }
    });
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  /* ---------- painted skin (shared by texture and portrait) ---------- */
  var skins = {};
  function skin(fish) {
    if (skins[fish.id]) return skins[fish.id];
    var a = fish.art || {}, P = params(a.body), L = layout(a.body);
    var c1 = a.c1 || '#d8b48a', c2 = a.c2 || '#fff3e0', c3 = a.c3 || c1;
    var W = 256, H = 128, cv = canvas(W, H), g = cv.getContext('2d'), R = rng(hash(fish.id));
    g.fillStyle = c1; g.fillRect(0, 0, W, H);

    if (L.mode === 'jelly') {
      var jg = g.createLinearGradient(0, H, 0, 0);
      jg.addColorStop(0, light(c1, 0.45)); jg.addColorStop(0.7, c1); jg.addColorStop(1, dark(c1, 0.1));
      g.fillStyle = jg; g.fillRect(0, 0, W, H);
      for (var i = 0; i < 8; i++) {
        var x = (i + 0.5) / 8 * W;
        g.strokeStyle = rgba(c3, 0.55); g.lineWidth = 5;
        g.beginPath(); g.moveTo(x, H); g.lineTo(x, H * 0.12); g.stroke();
      }
      if (a.pattern !== 'none') for (i = 0; i < 22; i++) {
        g.fillStyle = rgba(c2, 0.7); g.beginPath(); g.arc(R() * W, H * (0.25 + R() * 0.5), 3 + R() * 5, 0, 7); g.fill();
      }
      g.fillStyle = rgba(c3, 0.9); g.fillRect(0, 0, W, H * 0.12);
      speckle(g, W, H, R);
      return (skins[fish.id] = cv);
    }

    var side = L.mode === 'side';
    var vOf = function (q) { return (1 - (q - L.qmin) / (L.qmax - L.qmin)) * H; }; // canvas y of a model q
    paintPattern(g, W, H, a.pattern, c1, c2, R, side);
    if (side) {
      // lighter belly and darker back
      var bg = g.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, rgba(dark(c1, 0.35), 0.55));
      bg.addColorStop(0.3, rgba(c1, 0));
      bg.addColorStop(0.6, rgba(CREAM, 0));
      bg.addColorStop(0.85, rgba(light(c1, 0.6), a.pattern === 'belly' ? 0.25 : 0.75));
      bg.addColorStop(1, rgba(light(c1, 0.7), a.pattern === 'belly' ? 0.3 : 0.85));
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      // gill line
      var gx = (P.eye[0] - 0.08) * W;
      if (P.gills) {
        g.strokeStyle = rgba(dark(c1, 0.5), 0.45); g.lineWidth = 2;
        for (i = 0; i < 3; i++) { g.beginPath(); g.moveTo(gx - i * 7, H * 0.38); g.quadraticCurveTo(gx - i * 7 - 3, H * 0.5, gx - i * 7, H * 0.62); g.stroke(); }
      } else if (P.type !== 'eel' && P.type !== 'long' && !P.noGill) {
        g.strokeStyle = rgba(dark(c1, 0.5), 0.35); g.lineWidth = 2.5;
        g.beginPath(); g.moveTo(gx, H * 0.22); g.quadraticCurveTo(gx - W * 0.05, H * 0.5, gx, H * 0.8); g.stroke();
      }
      if (P.ear) {
        g.fillStyle = rgba(c3, 0.9); g.beginPath(); g.ellipse(gx - 4, H * 0.45, 10, 7, 0, 0, 7); g.fill();
        g.fillStyle = '#2a2030'; g.beginPath(); g.ellipse(gx - 5, H * 0.45, 7, 5, 0, 0, 7); g.fill();
      }
      // mouth line at the nose
      var my = vOf(L.c(1) - L.h(0.97) * 0.15);
      g.strokeStyle = rgba(dark(c1, 0.6), 0.7); g.lineWidth = P.bigMouth ? 3 : 2;
      if (!P.noMouth) { g.beginPath(); g.moveTo(W * (P.bigMouth ? 0.92 : 0.96), my + 2); g.lineTo(W, my); g.stroke(); }
    } else {
      var eg = g.createLinearGradient(0, 0, 0, H);
      eg.addColorStop(0, rgba(dark(c1, 0.4), 0.45)); eg.addColorStop(0.3, rgba(c1, 0));
      eg.addColorStop(0.7, rgba(c1, 0)); eg.addColorStop(1, rgba(dark(c1, 0.4), 0.45));
      g.fillStyle = eg; g.fillRect(0, 0, W, H);
      var cg = g.createRadialGradient(W * 0.6, H / 2, 4, W * 0.6, H / 2, W * 0.45);
      cg.addColorStop(0, rgba(light(c1, 0.4), 0.45)); cg.addColorStop(1, rgba(c1, 0));
      g.fillStyle = cg; g.fillRect(0, 0, W, H);
    }
    if (P.segs) P.segs.forEach(function (u) { g.fillStyle = rgba(dark(c1, 0.5), 0.45); g.fillRect(u * W - 1.5, 0, 3, H); });
    speckle(g, W, H, R);
    return (skins[fish.id] = cv);
  }

  function speckle(g, W, H, R) {
    for (var i = 0; i < 260; i++) {
      g.fillStyle = i % 2 ? 'rgba(255,248,230,' + (0.05 + R() * 0.08) + ')' : 'rgba(60,35,20,' + (0.04 + R() * 0.07) + ')';
      g.beginPath(); g.arc(R() * W, R() * H, 0.6 + R() * 1.8, 0, 7); g.fill();
    }
  }

  function paintPattern(g, W, H, pat, c1, c2, R, side) {
    var i, x, y;
    switch (pat) {
      case 'stripes':
        g.strokeStyle = rgba(c2, 0.85); g.lineCap = 'round';
        [0.36, 0.52, 0.66].forEach(function (v, k) {
          g.lineWidth = H * (k === 1 ? 0.075 : 0.05);
          g.beginPath(); g.moveTo(0, H * v);
          for (var s = 1; s <= 8; s++) g.lineTo(W * s / 8, H * v + Math.sin(s * 1.3 + k) * H * 0.015);
          g.stroke();
        });
        break;
      case 'bands':
        g.fillStyle = rgba(c2, 0.82);
        for (i = 0; i < 5; i++) {
          x = W * (0.14 + i * 0.16); var bw = W * 0.045;
          g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x - bw * 1.2, H / 2, x, H);
          g.lineTo(x + bw, H); g.quadraticCurveTo(x - bw * 0.2, H / 2, x + bw, 0); g.closePath(); g.fill();
        }
        break;
      case 'spots':
        for (i = 0; i < 46; i++) {
          x = R() * W; y = H * (side ? 0.08 + R() * 0.62 : 0.1 + R() * 0.8); var r = 2.5 + R() * 5;
          g.fillStyle = rgba(dark(c2, 0.25), 0.35); g.beginPath(); g.arc(x + 0.8, y + 0.8, r, 0, 7); g.fill();
          g.fillStyle = rgba(c2, 0.92); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
        }
        break;
      case 'belly':
        g.fillStyle = c2; g.beginPath(); g.moveTo(0, H);
        for (i = 0; i <= 10; i++) g.lineTo(W * i / 10, H * (0.6 + Math.sin(i * 0.9) * 0.025));
        g.lineTo(W, H); g.closePath(); g.fill();
        var sg = g.createLinearGradient(0, H * 0.5, 0, H * 0.65);
        sg.addColorStop(0, rgba(c1, 0)); sg.addColorStop(1, rgba(c1, 0.0));
        break;
      case 'scales':
        g.strokeStyle = rgba(c2, 0.6); g.lineWidth = 1.6;
        for (y = 6, i = 0; y < H; y += 10, i++) for (x = (i % 2) * 7; x < W; x += 14) { g.beginPath(); g.arc(x, y, 7, 0.15 * PI, 0.85 * PI); g.stroke(); }
        g.fillStyle = rgba(c2, 0.18); g.fillRect(0, 0, W, H);
        break;
      case 'gradient':
        var gr = g.createLinearGradient(0, 0, W, 0);
        gr.addColorStop(0, rgba(c2, 0.95)); gr.addColorStop(0.55, rgba(c2, 0.35)); gr.addColorStop(1, rgba(c2, 0));
        g.fillStyle = gr; g.fillRect(0, 0, W, H);
        break;
      case 'mottled':
        for (i = 0; i < 34; i++) {
          g.fillStyle = rgba(c2, 0.3 + R() * 0.35);
          g.beginPath(); g.ellipse(R() * W, H * (side ? 0.05 + R() * 0.65 : R()), 6 + R() * 12, 4 + R() * 8, R() * 3, 0, 7); g.fill();
        }
        break;
      default:
        if (PAT2[pat]) PAT2[pat](g, W, H, c1, c2, R, side);
    }
  }

  /* Eighth pass: eight more painted patterns (fresh-water fish). Same canvas as above: x runs tail (0) to nose (W);
     on side-view bodies y runs back (0) to belly (H), on flat ones edge to edge. c2 is the pattern colour. */
  var PAT2 = {
    /* a net of crossing diagonal lines: fine diamond scales */
    lattice: function (g, W, H, c1, c2) {
      g.strokeStyle = rgba(c2, 0.78); g.lineWidth = 3; g.lineCap = 'butt';
      for (var x = -H; x < W + H; x += 24) {
        g.beginPath(); g.moveTo(x, 0); g.lineTo(x + H * 0.9, H); g.stroke();
        g.beginPath(); g.moveTo(x + H * 0.9, 0); g.lineTo(x, H); g.stroke();
      }
    },
    /* one line along the flank with beads strung on it */
    lateral: function (g, W, H, c1, c2, R, side) {
      var y = H * (side ? 0.47 : 0.5), dk = dark(c1, 0.55);
      g.strokeStyle = rgba(dk, 0.5); g.lineWidth = H * 0.075; g.beginPath(); g.moveTo(0, y + 2); g.lineTo(W, y + 2); g.stroke();
      g.strokeStyle = rgba(c2, 0.95); g.lineWidth = H * 0.045; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke();
      for (var x = 16; x < W * 0.84; x += 30) {
        g.fillStyle = rgba(dk, 0.55); g.beginPath(); g.ellipse(x + 1, y + 1.5, 8, 11, 0, 0, 7); g.fill();
        g.fillStyle = c2; g.beginPath(); g.ellipse(x, y, 6.5, 9.5, 0, 0, 7); g.fill();
      }
    },
    /* leopard rosettes: broken rings with a darker middle */
    rosettes: function (g, W, H, c1, c2, R, side) {
      var dk = dark(c1, 0.4), rows = side ? 2 : 3, y0 = side ? 0.2 : 0.2, dy = side ? 0.3 : 0.3;
      g.lineCap = 'round';
      for (var j = 0; j < rows; j++) for (var i = 0; i < 7; i++) {
        var x = W * (0.06 + (i + (j % 2) * 0.5) * 0.135) + (R() - 0.5) * 8, y = H * (y0 + j * dy) + (R() - 0.5) * 10, r = 9.5 + R() * 3.5, a0 = R() * 6.3;
        g.fillStyle = rgba(dk, 0.5); g.beginPath(); g.ellipse(x, y, r * 0.62, r * 0.8, 0, 0, 7); g.fill();
        g.strokeStyle = rgba(c2, 0.95); g.lineWidth = 4.2;
        for (var k = 0; k < 3; k++) { g.beginPath(); g.ellipse(x, y, r, r * 1.25, 0, a0 + k * 2.1, a0 + k * 2.1 + 1.45); g.stroke(); }
      }
    },
    /* saddles: wedges of colour hanging down over the back */
    saddle: function (g, W, H, c1, c2, R, side) {
      g.fillStyle = rgba(c2, 0.88);
      for (var i = 0; i < 5; i++) {
        var x = W * (0.1 + i * 0.175) + (R() - 0.5) * 6, hw = W * (0.05 + R() * 0.012), d = H * (0.5 + R() * 0.1);
        g.beginPath(); g.moveTo(x - hw, 0); g.quadraticCurveTo(x - hw * 0.7, d * 0.7, x, d); g.quadraticCurveTo(x + hw * 0.7, d * 0.7, x + hw, 0); g.closePath(); g.fill();
        if (!side) { g.beginPath(); g.moveTo(x - hw, H); g.quadraticCurveTo(x - hw * 0.7, H - d * 0.7, x, H - d); g.quadraticCurveTo(x + hw * 0.7, H - d * 0.7, x + hw, H); g.closePath(); g.fill(); }
      }
    },
    /* marbling: wandering worm-track lines */
    marble: function (g, W, H, c1, c2, R, side) {
      g.strokeStyle = rgba(c2, 0.82); g.lineWidth = 4.5; g.lineCap = 'round'; g.lineJoin = 'round';
      for (var i = 0; i < 11; i++) {
        var x = W * (0.04 + (i % 6) * 0.17 + R() * 0.06), y = H * (side ? 0.1 + R() * 0.55 : 0.1 + R() * 0.8), a = R() * 6.3;
        g.beginPath(); g.moveTo(x, y);
        for (var k = 0; k < 7; k++) { a += (R() - 0.5) * 2.6; x += Math.cos(a) * 11; y += Math.sin(a) * 9; y = clamp(y, H * 0.05, H * (side ? 0.74 : 0.95)); g.lineTo(x, y); }
        g.stroke();
      }
    },
    /* one big eye-spot near the tail, and a few freckles on the shoulder */
    eyespot: function (g, W, H, c1, c2, R, side) {
      var x = W * 0.25, y = H * 0.48, dk = dark(c1, 0.78);
      g.fillStyle = rgba(c2, 0.97); g.beginPath(); g.ellipse(x, y, 17, 25, 0, 0, 7); g.fill();
      g.fillStyle = dk; g.beginPath(); g.ellipse(x, y, 10.5, 15.5, 0, 0, 7); g.fill();
      g.fillStyle = rgba(c2, 0.9); g.beginPath(); g.ellipse(x + 3.5, y - 5, 2.6, 3.6, 0, 0, 7); g.fill();
      for (var i = 0; i < 7; i++) { g.fillStyle = rgba(c2, 0.75); g.beginPath(); g.ellipse(W * (0.45 + R() * 0.3), H * (side ? 0.14 + R() * 0.3 : 0.2 + R() * 0.6), 3, 4, 0, 0, 7); g.fill(); }
    },
    /* a pale lightning zigzag along the flank */
    zigzag: function (g, W, H, c1, c2, R, side) {
      var y = H * (side ? 0.43 : 0.5), amp = H * 0.15, step = 19;
      [[rgba(dark(c1, 0.6), 0.5), H * 0.11, 2], [rgba(c2, 0.96), H * 0.07, 0]].forEach(function (st) {
        g.strokeStyle = st[0]; g.lineWidth = st[1]; g.lineCap = 'round'; g.lineJoin = 'miter'; g.beginPath(); g.moveTo(-4, y + st[2]);
        for (var x = step, k = 0; x < W + step; x += step, k++) g.lineTo(x, y + st[2] + (k % 2 ? amp : -amp));
        g.stroke();
      });
    },
    /* a few big patches, like a patchwork coat */
    patches: function (g, W, H, c1, c2, R, side) {
      var at = [[0.12, 0.42], [0.33, 0.2], [0.52, 0.5], [0.69, 0.2], [0.95, 0.7]];   /* kept clear of the eye */
      g.fillStyle = rgba(c2, 0.93);
      at.forEach(function (p, n) {
        var x = W * (p[0] + (R() - 0.5) * 0.05), y = H * (side ? p[1] : p[1] + 0.12 + (n % 2) * 0.25), r = (17 + R() * 9) * (n === 4 ? 0.6 : 1), pts = [], i;
        for (i = 0; i < 8; i++) { var an = i / 8 * 6.2832, rr = r * (0.75 + R() * 0.5); pts.push([x + Math.cos(an) * rr, y + Math.sin(an) * rr * 1.15]); }
        g.beginPath(); g.moveTo((pts[7][0] + pts[0][0]) / 2, (pts[7][1] + pts[0][1]) / 2);
        for (i = 0; i < 8; i++) { var q = pts[(i + 1) % 8]; g.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + q[0]) / 2, (pts[i][1] + q[1]) / 2); }
        g.closePath(); g.fill();
      });
    }
  };

  /* ---------- three.js resources ---------- */
  var finTex = null, eyeMat = null, hlMat = null, eyeGeo = null, hlGeo = null;
  function shared() {
    if (finTex) return;
    var c = canvas(64, 64), g = c.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, 64, 64);
    g.strokeStyle = '#d2c8bc'; g.lineWidth = 2;
    for (var y = 4; y < 64; y += 8) { g.beginPath(); g.moveTo(0, y); g.lineTo(64, y); g.stroke(); }
    finTex = new THREE.CanvasTexture(c);
    finTex.wrapS = finTex.wrapT = THREE.RepeatWrapping; finTex.repeat.set(8, 8);
    finTex.colorSpace = THREE.SRGBColorSpace;
    eyeMat = new THREE.MeshLambertMaterial({ color: '#22160f' });
    hlMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    eyeGeo = new THREE.SphereGeometry(1, 7, 5);
    hlGeo = new THREE.SphereGeometry(1, 5, 4);
  }

  function merge(parts) {
    var pos = [], nor = [], uv = [];
    parts.forEach(function (p) {
      var g = p.g.index ? p.g.toNonIndexed() : p.g.clone();
      if (p.m) g.applyMatrix4(p.m);
      if (!g.attributes.normal) g.computeVertexNormals();
      var P = g.attributes.position.array, N = g.attributes.normal.array, U = g.attributes.uv ? g.attributes.uv.array : null;
      var n = P.length / 3, i;
      for (i = 0; i < P.length; i++) { pos.push(P[i]); nor.push(N[i]); }
      for (i = 0; i < n; i++) {
        if (p.uv) uv.push(p.uv[0], p.uv[1]);
        else if (U) uv.push(U[2 * i], U[2 * i + 1]);
        else uv.push(0, 0);
      }
    });
    var out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    return out;
  }

  function shapeGeo(poly, dx, dy) {
    var s = new THREE.Shape();
    poly.forEach(function (p, i) { if (i) s.lineTo(p[0] - (dx || 0), p[1] - (dy || 0)); else s.moveTo(p[0] - (dx || 0), p[1] - (dy || 0)); });
    s.closePath();
    var g = new THREE.ShapeGeometry(s);
    return g;
  }

  // body tube from t0..t1 (t=0 tail end, t=1 nose), x shifted by -ox
  function loft(L, t0, t1, n, m, ox, cap) {
    var side = L.mode === 'side', pos = [], uv = [], idx = [];
    for (var i = 0; i <= n; i++) {
      var k = i / n, t = t0 + (t1 - t0) * (t1 === 1 ? Math.sin(k * PI / 2) * 0.5 + k * 0.5 : k);
      var x = L.X(t) - ox, h = L.h(t), w = L.w(t), c = L.c(t);
      for (var j = 0; j < m; j++) {
        var an = (j / m) * PI * 2, y = c + h * Math.cos(an), z = w * Math.sin(an);
        if (L.P.sq) { y = c + h * (Math.cos(an) < 0 ? -1 : 1) * Math.pow(Math.abs(Math.cos(an)), L.P.sq); z = w * (Math.sin(an) < 0 ? -1 : 1) * Math.pow(Math.abs(Math.sin(an)), L.P.sq); }
        pos.push(x, y, z);
        var q = side ? y : z;
        uv.push(t, (q - L.qmin) / (L.qmax - L.qmin));
      }
    }
    for (i = 0; i < n; i++) for (j = 0; j < m; j++) {
      var A = i * m + j, B = (i + 1) * m + j, D = i * m + (j + 1) % m, C = (i + 1) * m + (j + 1) % m;
      idx.push(A, D, B, B, D, C);
    }
    if (cap) {
      var o = pos.length / 3, tc = t0;
      pos.push(L.X(tc) - ox - 0.004, L.c(tc), 0);
      uv.push(tc, side ? (L.c(tc) - L.qmin) / (L.qmax - L.qmin) : 0.5);
      for (j = 0; j < m; j++) idx.push(o, (j + 1) % m, j);
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  function mtx(x, y, z, rx, ry, rz, sx, sy, sz) {
    var m = new THREE.Matrix4();
    m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0)), new THREE.Vector3(sx || 1, sy || sx || 1, sz || sx || 1));
    return m;
  }
  function eyeParts(eyes, flat) {
    var e = [], h = [];
    eyes.forEach(function (E) {
      var sz = E.z >= 0 ? 1 : -1, r = E.r;
      if (flat) {
        e.push({ g: eyeGeo, m: mtx(E.x, E.y, E.z, 0, 0, 0, r, r * 0.8, r) });
        h.push({ g: hlGeo, m: mtx(E.x + r * 0.35, E.y + r * 0.6, E.z + sz * r * 0.3, 0, 0, 0, r * 0.32) });
      } else {
        e.push({ g: eyeGeo, m: mtx(E.x, E.y, E.z, 0, 0, 0, r, r, r * 0.75) });
        h.push({ g: hlGeo, m: mtx(E.x + r * 0.35, E.y + r * 0.4, E.z + sz * r * 0.55, 0, 0, 0, r * 0.32) });
      }
    });
    return { eyes: merge(e), hl: merge(h) };
  }
  function cone(r, len, from, dir, segs) {
    var g = new THREE.ConeGeometry(r, len, segs || 3, 1, true);
    g.translate(0, len / 2, 0);
    var q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dir[0], dir[1], dir[2]).normalize());
    var m = new THREE.Matrix4().compose(new THREE.Vector3(from[0], from[1], from[2]), q, new THREE.Vector3(1, 1, 1));
    return { g: g, m: m };
  }

  var geos = {};
  function geometry(body) {
    var L = layout(body), P = L.P;
    if (geos[P.type]) return geos[P.type];
    shared();
    var G = { L: L };
    if (L.mode === 'jelly') {
      G.bell = new THREE.LatheGeometry(L.prof.map(function (p) { return new THREE.Vector2(p[0], p[1]); }), 10);
      var tparts = [];
      L.tent.forEach(function (tn) {
        var rho = tn[0], phi = tn[1], len = tn[2], wd = tn[3], ph = tn[4], top = [], bot = [];
        for (var i = 0; i <= 7; i++) {
          var s = i / 7, x = -s * len, yy = Math.sin(s * 9 + ph) * 0.025 * s, ww = wd * (1 - 0.6 * s);
          top.push([x, yy + ww]); bot.push([x, yy - ww]);
        }
        tparts.push({ g: shapeGeo(top.concat(bot.reverse())), m: mtx(0, rho * Math.cos(phi), rho * Math.sin(phi), phi, 0, 0) });
      });
      G.tent = merge(tparts);
      var ep = eyeParts(L.eyes, false); G.eyes = ep.eyes; G.hl = ep.hl;
      return (geos[P.type] = G);
    }
    if (L.mode === 'horse') {
      G.body = horseGeo(L);
      G.tailFin = shapeGeo(L.tailPoly, L.jxs, L.jys);
      var hf = [];
      L.extras.forEach(function (e) { var hg = shapeGeo(e.poly); if (e.z) hf.push({ g: hg, m: mtx(0, 0, e.z) }, { g: hg, m: mtx(0, 0, -e.z) }); else hf.push({ g: hg }); });
      G.fins = merge(hf);
      var eh = eyeParts(L.eyes, false); G.eyes = eh.eyes; G.hl = eh.hl;
      return (geos[P.type] = G);
    }
    var side = L.mode === 'side', M = side ? 10 : 12;
    var bodyParts = [];
    if (L.split) {
      bodyParts.push({ g: loft(L, L.split, 1, 9, M, 0, false) });
      G.rear = loft(L, 0, L.split, 6, M, L.jxs, true);
    } else {
      bodyParts.push({ g: loft(L, 0, 1, 12, M, 0, true) });
    }
    if (P.bill) {
      var bg = new THREE.ConeGeometry(0.022, P.bill, 5, 1, true);
      bg.rotateZ(-PI / 2); bg.translate(L.X(1) - 0.01 + P.bill / 2, L.c(1), 0);
      bodyParts.push({ g: bg, uv: [0.98, (L.c(1) - L.qmin) / (L.qmax - L.qmin)] });
    }
    G.body = bodyParts.length > 1 ? merge(bodyParts) : bodyParts[0].g;

    // tail fin, local to the tail pivot
    var tparts2 = [];
    if (P.tail === 'whip') {
      var wg = new THREE.ConeGeometry(0.013, P.tl, 4, 1, true);
      wg.rotateZ(PI / 2); wg.translate(L.jx - L.jxs - P.tl / 2, 0, 0);
      tparts2.push({ g: wg });
      // two little pelvic flaps at the tail base
      var fl = shapeGeo([[0, 0], [-0.07, 0.06], [-0.1, 0.02], [-0.06, -0.01]]);
      tparts2.push({ g: fl, m: mtx(L.jx - L.jxs + 0.06, 0.005, 0.02, -PI / 2, 0, 0) });
      tparts2.push({ g: fl, m: mtx(L.jx - L.jxs + 0.06, 0.005, -0.02, PI / 2, 0, 0) });
    } else {
      var tg = shapeGeo(L.tailPoly, L.jxs, 0);
      if (!side && !P.vtail) tg.rotateX(-PI / 2);
      tparts2.push({ g: tg });
      if (P.tail === 'arms') tparts2.push({ g: tg, m: mtx(0, 0, 0, PI / 2, 0, 0) });
    }
    G.tailFin = merge(tparts2);

    // other fins
    var fins = [], rearFins = [];
    L.fins.forEach(function (f) {
      if (f.rear) rearFins.push({ g: shapeGeo(f.poly, L.jxs, 0) });
      else fins.push({ g: shapeGeo(f.poly) });
    });
    if (rearFins.length) G.rearFins = merge(rearFins);
    if (L.pect) {
      var pg = shapeGeo(L.pect.poly), pe = L.pect;
      fins.push({ g: pg, m: mtx(pe.x, pe.y, pe.z, 0, 0.55, -0.35) });
      fins.push({ g: pg, m: mtx(pe.x, pe.y, -pe.z, 0, -0.55, -0.35) });
    }
    if (P.frill) {
      var fr = [], fn = 24;
      for (var i = 0; i <= fn; i++) { var t = 0.04 + 0.9 * i / fn; fr.push([L.X(t), L.w(t) + P.frill * Math.sin(PI * t)]); }
      for (i = fn; i >= 0; i--) { t = 0.04 + 0.9 * i / fn; fr.push([L.X(t), -L.w(t) - P.frill * Math.sin(PI * t)]); }
      var fg = shapeGeo(fr); fg.rotateX(-PI / 2); fg.translate(0, -0.004, 0);
      fins.push({ g: fg });
    }
    if (P.spikes) {
      for (i = 0; i < 16; i++) {
        var st = 0.18 + 0.66 * ((i * 0.618) % 1), an = (i * 2.399) % (PI * 2);
        var h = L.h(st), w = L.w(st), cc = L.c(st);
        var o = [L.X(st), cc + h * Math.cos(an) * 0.92, w * Math.sin(an) * 0.92];
        var nrm = [0.15, Math.cos(an) / h, Math.sin(an) / w];
        fins.push(cone(0.016, 0.06, o, nrm, 4));
      }
    }
    L.whiskers.forEach(function (wk) {
      var o = wk.o, d = wk.d;
      fins.push(cone(0.0075, d[3], o, [d[0], d[1], d[2]], 3));
      fins.push(cone(0.0075, d[3], [o[0], o[1], -o[2]], [d[0], d[1], -d[2]], 3));
    });
    L.extras.forEach(function (e) {
      if (e.bulb) { G.bulb = new THREE.SphereGeometry(e.bulb[2], 7, 5); G.bulb.translate(e.bulb[0], e.bulb[1], 0); return; }
      var xg = shapeGeo(e.poly);
      if (!side && !e.v) { xg.rotateX(-PI / 2); fins.push({ g: xg }); if (e.m) fins.push({ g: xg, m: mtx(0, 0, 0, PI, 0, 0) }); }
      else if (e.z) fins.push({ g: xg, m: mtx(0, 0, e.z) }, { g: xg, m: mtx(0, 0, -e.z) });
      else fins.push({ g: xg });
    });
    G.fins = fins.length ? merge(fins) : null;
    var ep2 = eyeParts(L.eyes, !side); G.eyes = ep2.eyes; G.hl = ep2.hl;
    return (geos[P.type] = G);
  }

  var protos = {};
  function proto(fish) {
    if (protos[fish.id]) return protos[fish.id];
    var a = fish.art || {}, G = geometry(a.body), L = G.L, P = L.P;
    var c1 = a.c1 || '#d8b48a', c3 = a.c3 || c1;
    var tex = new THREE.CanvasTexture(skin(fish));
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    var bodyOpt = { map: tex };
    if (L.mode === 'jelly') bodyOpt.side = THREE.DoubleSide;
    if (a.glow) { bodyOpt.emissive = new THREE.Color('#ffffff'); bodyOpt.emissiveMap = tex; bodyOpt.emissiveIntensity = 0.45; }
    var bodyMat = new THREE.MeshLambertMaterial(bodyOpt);
    var finOpt = { color: c3, map: finTex, side: THREE.DoubleSide };
    if (a.glow) { finOpt.emissive = new THREE.Color(c3); finOpt.emissiveIntensity = 0.45; }
    var finMat = new THREE.MeshLambertMaterial(finOpt);

    var root = new THREE.Group(), inner = new THREE.Group(), tail = new THREE.Group();
    root.name = 'fish:' + fish.id; inner.name = 'fishBody'; tail.name = 'tail';
    root.add(inner);
    if (L.mode === 'jelly') {
      var bell = new THREE.Mesh(G.bell, bodyMat); bell.name = 'bell'; bell.rotation.z = L.rot;
      inner.add(bell);
      tail.rotation.z = L.tilt;
      tail.add(new THREE.Mesh(G.tent, finMat));
    } else {
      inner.add(new THREE.Mesh(G.body, bodyMat));
      if (G.fins) inner.add(new THREE.Mesh(G.fins, finMat));
      tail.position.set(L.jxs, L.split ? L.c(L.split) : (L.jys || 0), 0);
      if (G.bulb) inner.add(new THREE.Mesh(G.bulb, new THREE.MeshBasicMaterial({ color: light(a.c2 || '#fff3c4', 0.3) })));
      tail.add(new THREE.Mesh(G.tailFin, finMat));
      if (G.rear) tail.add(new THREE.Mesh(G.rear, bodyMat));
      if (G.rearFins) tail.add(new THREE.Mesh(G.rearFins, finMat));
      if (L.split) tail.children.forEach(function (ch) { ch.position.y = -L.c(L.split); });
    }
    inner.add(new THREE.Mesh(G.eyes, eyeMat));
    inner.add(new THREE.Mesh(G.hl, hlMat));
    inner.add(tail);
    inner.scale.setScalar(L.scale);
    inner.position.set(-L.cx * L.scale, -L.cy * L.scale, 0);
    root.userData.nnBody = P.type;
    root.userData.nnId = fish.id;
    return (protos[fish.id] = root);
  }

  function model(fish) {
    var g = proto(fish).clone();
    g.userData = { nnBody: g.userData.nnBody, nnId: g.userData.nnId };
    return g;
  }

  var AMP = { eel: 0.55, long: 0.45, ray: 0.5, flat: 0.3, puffer: 0.45, jelly: 0.12, shark: 0.3, sword: 0.25, ribbon: 0.5, squid: 0.3, horse: 0.75, hammer: 0.32, lobster: 0.2, box: 0.55, moon: 0.25, angler: 0.3 };
  function swim(group, t, speed) {
    if (!group) return;
    if (speed == null) speed = 1;
    var d = group._nn;
    if (!d) {
      d = group._nn = { inner: group.getObjectByName('fishBody'), tail: group.getObjectByName('tail'), bell: group.getObjectByName('bell'), kind: (group.userData && group.userData.nnBody) || 'trout' };
      d.x0 = d.inner ? d.inner.position.x : 0; d.y0 = d.inner ? d.inner.position.y : 0;
      d.tz = d.tail ? d.tail.rotation.z : 0;
    }
    var sp = clamp(speed, 0, 3), f = 2.4 + 4.5 * Math.min(sp, 2), ph = t * f;
    var amp = (AMP[d.kind] || 0.35) * (0.45 + 0.4 * Math.min(sp, 1.5));
    if (d.kind === 'jelly') {
      var pu = Math.sin(t * (2 + 1.5 * sp));
      if (d.bell) d.bell.scale.set(1 + 0.07 * pu, 1 - 0.08 * pu, 1 + 0.07 * pu);
      if (d.tail) d.tail.rotation.y = Math.sin(t * 1.7) * amp;
      if (d.inner) d.inner.position.y = d.y0 + Math.sin(t * (2 + 1.5 * sp) - 0.8) * 0.02;
      return;
    }
    if (d.tail) d.tail.rotation.y = Math.sin(ph) * amp;
    if (d.inner) {
      d.inner.rotation.y = -Math.sin(ph - 0.7) * amp * 0.16;
      d.inner.position.z = Math.sin(ph - 1.2) * 0.008 * Math.min(1, sp + 0.3);
      if (d.kind === 'ray' || d.kind === 'flat') { d.inner.rotation.x = Math.sin(ph * 0.5) * 0.07; d.inner.position.y = d.y0 + Math.sin(ph * 0.5 + 1) * 0.01; }
      else d.inner.rotation.z = Math.sin(ph * 0.5) * 0.02;
      if (d.kind === 'horse') { d.inner.rotation.y = 0; d.inner.position.z = 0; d.inner.rotation.z = Math.sin(t * 1.3) * 0.07; d.inner.position.y = d.y0 + Math.sin(t * 1.9) * 0.02; }
    }
  }

  /* ---------- 2D portrait ---------- */
  /* Portraits are kept in a small most-recently-used cache measured in bytes (an iPhone caps the total memory of all 2D
     canvases in a page). A picture that falls out is simply painted again when next asked for; nothing is ever emptied,
     so a caller still holding one keeps a good picture. */
  function Lru(maxBytes) { var m = new Map(), bytes = 0;
    return { get: function (k) { var v = m.get(k); if (v) { m.delete(k); m.set(k, v); } return v; },
      set: function (k, v) { m.set(k, v); bytes += v.width * v.height * 4; while (bytes > maxBytes && m.size > 8) { var k0 = m.keys().next().value, v0 = m.get(k0); m.delete(k0); bytes -= v0.width * v0.height * 4; } return v; },
      clear: function () { m.clear(); bytes = 0; }, size: function () { return m.size; }, bytes: function () { return bytes; } }; }
  var portraits = Lru(14 * 1048576);
  function portrait(fish, px) {
    px = Math.max(16, Math.round(px || 128));
    var key = fish.id + '@' + px, hit = portraits.get(key);
    if (hit) return hit;
    var ph = Math.round(px * 0.6), cv = canvas(px, ph), g = cv.getContext('2d');
    var a = fish.art || {}, L = layout(a.body), P = L.P;
    var c1 = a.c1 || '#d8b48a', c2 = a.c2 || '#fff3e0', c3 = a.c3 || c1;
    var b = L.box, bw = b[2] - b[0], bh = b[3] - b[1];
    var eyeR = (L.eyes && L.eyes[0] ? L.eyes[0].r : 0.04);
    bh += eyeR; bw += 0.02;
    var s = Math.min(px * 0.9 / bw, ph * 0.86 / bh);
    var ox = px / 2 - ((b[0] + b[2]) / 2) * s, oy = ph / 2 + ((b[1] + b[3]) / 2) * s;
    var T = function (x, q) { return [ox + x * s, oy - q * s]; };
    var lw = Math.max(1, px / 90);
    g.lineJoin = 'round'; g.lineCap = 'round';
    var skinCv = skin(fish);

    function path(poly) { g.beginPath(); poly.forEach(function (p, i) { var q = T(p[0], p[1]); if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); g.closePath(); }
    function outline(w) { g.strokeStyle = rgba(INK, 0.9); g.lineWidth = w || lw; g.stroke(); }
    function fin(poly, base, col) {
      col = col || c3;
      path(poly); g.fillStyle = col; g.fill();
      g.save(); path(poly); g.clip();
      var B = T(base[0], base[1]), far = 0;
      poly.forEach(function (p) { var q = T(p[0], p[1]); far = Math.max(far, Math.hypot(q[0] - B[0], q[1] - B[1])); });
      var gr = g.createRadialGradient(B[0], B[1], 0, B[0], B[1], far + 1);
      gr.addColorStop(0, rgba(dark(col, 0.25), 0.35)); gr.addColorStop(1, rgba(light(col, 0.5), 0.55));
      g.fillStyle = gr; g.fillRect(0, 0, px, ph);
      g.strokeStyle = rgba(dark(col, 0.45), 0.3); g.lineWidth = Math.max(0.6, lw * 0.6);
      poly.forEach(function (p) { var q = T(p[0], p[1]); g.beginPath(); g.moveTo(B[0], B[1]); g.lineTo(q[0], q[1]); g.stroke(); });
      g.restore();
      path(poly); outline();
    }
    function eye(E) {
      var e = T(E.x, E.q != null ? E.q : E.y), r = Math.max(1.5, E.r * s);
      g.fillStyle = '#22160f'; g.beginPath(); g.arc(e[0], e[1], r, 0, 7); g.fill();
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(e[0] + r * 0.32, e[1] - r * 0.32, r * 0.38, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.arc(e[0] - r * 0.3, e[1] + r * 0.35, r * 0.16, 0, 7); g.fill();
    }
    function glowOn() { if (a.glow) { g.shadowColor = rgba(light(c1, 0.5), 0.95); g.shadowBlur = px * 0.07; } }
    function glowOff() { g.shadowColor = 'rgba(0,0,0,0)'; g.shadowBlur = 0; }

    if (L.mode === 'jelly') {
      // tentacles behind the bell
      L.tent.forEach(function (tn, k) {
        if (tn[0] > 0.1 && Math.sin(tn[1]) < -0.2) return; // far side, hidden
        var pts = [];
        for (var i = 0; i <= 10; i++) {
          var u = i / 10, x = -u * tn[2], y = tn[0] * Math.cos(tn[1]) + Math.sin(u * 9 + tn[4]) * 0.025 * u;
          pts.push(L.rotT(x, y));
        }
        var wpx = Math.max(1.2, tn[3] * s * 1.6);
        [[INK, wpx + lw * 1.6, 0.85], [c3, wpx, 1]].forEach(function (st) {
          g.strokeStyle = rgba(st[0], st[2]); g.lineWidth = st[1];
          g.beginPath(); pts.forEach(function (p, i) { var q = T(p[0], p[1]); if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); g.stroke();
        });
      });
      var bellPoly = [];
      L.prof.slice(0, 8).forEach(function (p) { bellPoly.push(L.rotP(p[0], p[1])); });
      L.prof.slice(0, 8).reverse().forEach(function (p) { bellPoly.push(L.rotP(-p[0], p[1])); });
      glowOn(); path(bellPoly); g.fillStyle = c1; g.fill(); glowOff();
      g.save(); path(bellPoly); g.clip();
      var apex = T.apply(null, L.rotP(0, L.bh)), rim = T.apply(null, L.rotP(0, 0));
      var jg = g.createLinearGradient(apex[0], apex[1], rim[0], rim[1]);
      jg.addColorStop(0, rgba(light(c1, 0.55), 1)); jg.addColorStop(0.75, rgba(c1, 1)); jg.addColorStop(1, rgba(dark(c1, 0.12), 1));
      g.fillStyle = jg; g.fillRect(0, 0, px, ph);
      for (var k = -2; k <= 2; k++) {
        g.strokeStyle = rgba(c3, 0.6); g.lineWidth = Math.max(1, lw * 1.2); g.beginPath();
        L.prof.slice(0, 8).forEach(function (p, i) { var q = T.apply(null, L.rotP(p[0] * k / 2.4, p[1])); if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); });
        g.stroke();
      }
      if (a.pattern !== 'none') {
        var R = rng(hash(fish.id) + 7);
        for (k = 0; k < 7; k++) {
          var sp = L.rotP((R() - 0.5) * L.br * 1.3, L.bh * (0.25 + R() * 0.5)), q = T(sp[0], sp[1]);
          g.fillStyle = rgba(c2, 0.8); g.beginPath(); g.arc(q[0], q[1], Math.max(1, s * (0.012 + R() * 0.018)), 0, 7); g.fill();
        }
      }
      var hg = g.createRadialGradient(apex[0], apex[1] + s * 0.06, 0, apex[0], apex[1] + s * 0.06, s * 0.22);
      hg.addColorStop(0, 'rgba(255,255,255,.45)'); hg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = hg; g.fillRect(0, 0, px, ph);
      g.restore();
      // rim band
      var r0 = T.apply(null, L.rotP(L.br * 1.0, -0.01)), r1 = T.apply(null, L.rotP(-L.br * 1.0, -0.01));
      g.strokeStyle = c3; g.lineWidth = Math.max(1.5, s * 0.03); g.beginPath(); g.moveTo(r0[0], r0[1]); g.lineTo(r1[0], r1[1]); g.stroke();
      path(bellPoly); outline();
      L.eyes.forEach(function (E) { if (E.front) eye(E); });
      return portraits.set(key, cv);
    }

    if (L.mode === 'horse') {
      var hsp = L.spine, hi;
      var chain = function (grow) { g.beginPath(); for (var ci = 0; ci < hsp.length; ci++) { var c0 = T(hsp[ci][0], hsp[ci][1]), r0 = hsp[ci][2] * s + grow; g.moveTo(c0[0] + r0, c0[1]); g.arc(c0[0], c0[1], r0, 0, 7); } };
      fin(L.tailPoly, [L.jxs, L.jys]);
      L.extras.forEach(function (e) { if (!e.front) fin(e.poly, e.base); });
      glowOn(); chain(lw); g.fillStyle = rgba(INK, 0.9); g.fill(); glowOff();
      chain(0); g.fillStyle = c1; g.fill();
      g.save(); chain(0); g.clip();
      var h0 = T(L.box[0], L.box[3]), h1 = T(L.box[2], L.box[1]);
      g.save(); g.translate(h0[0], h1[1]); g.rotate(-PI / 2); g.drawImage(skinCv, 0, 0, h1[1] - h0[1], h1[0] - h0[0]); g.restore();
      var hb = T(0.03, 0.05), hg2 = g.createRadialGradient(hb[0], hb[1], 0, hb[0], hb[1], s * 0.22);
      hg2.addColorStop(0, 'rgba(255,255,255,.38)'); hg2.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = hg2; g.fillRect(0, 0, px, ph);
      g.strokeStyle = rgba(dark(c1, 0.5), 0.32); g.lineWidth = Math.max(0.6, lw * 0.6);
      for (hi = 14; hi < 44; hi += 3) {
        var ha = hsp[hi - 1], hc = hsp[hi + 1], hp = hsp[hi], hx = hc[0] - ha[0], hy = hc[1] - ha[1], hl2 = Math.hypot(hx, hy) || 1;
        var q0 = T(hp[0] - hy / hl2 * hp[2], hp[1] + hx / hl2 * hp[2]), q1 = T(hp[0] + hy / hl2 * hp[2], hp[1] - hx / hl2 * hp[2]);
        g.beginPath(); g.moveTo(q0[0], q0[1]); g.lineTo(q1[0], q1[1]); g.stroke();
      }
      g.restore();
      L.extras.forEach(function (e) { if (e.front) fin(e.poly, e.base, light(c3, 0.1)); });
      eye(L.eyes[0]);
      return portraits.set(key, cv);
    }

    var side = L.mode === 'side', n = 40, bodyPoly = [], top = [], bot = [];
    for (var i = 0; i <= n; i++) {
      var t = i / n;
      if (side) { top.push([L.X(t), L.c(t) + L.h(t)]); bot.push([L.X(t), L.c(t) - L.h(t)]); }
      else { top.push([L.X(t), L.w(t)]); bot.push([L.X(t), -L.w(t)]); }
    }
    if (P.bill) { top.pop(); bot.pop(); top.push([L.X(1) + P.bill, L.c(1)]); }
    bodyPoly = top.concat(bot.reverse());

    // fins behind the body
    if (P.frill) {
      var fr = [];
      for (i = 0; i <= 30; i++) { t = 0.04 + 0.9 * i / 30; fr.push([L.X(t), L.w(t) + P.frill * Math.sin(PI * t)]); }
      for (i = 30; i >= 0; i--) { t = 0.04 + 0.9 * i / 30; fr.push([L.X(t), -L.w(t) - P.frill * Math.sin(PI * t)]); }
      fin(fr, [L.X(0.5), 0]);
    }
    if (P.tail === 'whip') {
      var wl = [[L.jx + 0.02, 0.014], [L.jx - P.tl, 0], [L.jx + 0.02, -0.014]];
      path(wl); g.fillStyle = c3; g.fill(); outline(lw * 0.8);
      fin([[L.jx + 0.06, 0.02], [L.jx - 0.01, 0.075], [L.jx - 0.04, 0.035], [L.jx, 0.01]], [L.jx + 0.04, 0.02]);
      fin([[L.jx + 0.06, -0.02], [L.jx - 0.01, -0.075], [L.jx - 0.04, -0.035], [L.jx, -0.01]], [L.jx + 0.04, -0.02]);
    } else {
      fin(L.tailPoly, [L.jx + 0.02, 0]);
    }
    L.fins.forEach(function (f) { fin(f.poly, f.base); });
    L.extras.forEach(function (e) { if (e.bulb || e.v) return; fin(e.poly, e.base); if (e.m) fin(e.poly.map(function (p) { return [p[0], -p[1]]; }), [e.base[0], -e.base[1]]); });
    if (P.spikes) {
      for (i = 2; i < n - 3; i += 3) {
        [top[i], bodyPoly[bodyPoly.length - 1 - i]].forEach(function (pt, k) {
          var dir = k ? -1 : 1, sp2 = 0.045;
          fin([[pt[0] - 0.015, pt[1] - dir * 0.01], [pt[0] - 0.005, pt[1] + dir * sp2], [pt[0] + 0.012, pt[1] - dir * 0.01]], [pt[0], pt[1]]);
        });
      }
    }
    // whiskers (behind the body)
    L.whiskers.forEach(function (wk) {
      var o = wk.o, d = wk.d, len = d[3], dl = Math.hypot(d[0], d[1], d[2]);
      var e = [o[0] + d[0] / dl * len, o[1] + d[1] / dl * len];
      var A = T(o[0], o[1]), B = T(e[0], e[1]), C = T((o[0] + e[0]) / 2, (o[1] + e[1]) / 2 - len * 0.15);
      [[INK, lw * 2.4], [dark(c3, 0.1), lw * 1.1]].forEach(function (st) {
        g.strokeStyle = st[0]; g.lineWidth = st[1]; g.beginPath(); g.moveTo(A[0], A[1]); g.quadraticCurveTo(C[0], C[1], B[0], B[1]); g.stroke();
      });
    });

    // body
    glowOn(); path(bodyPoly); g.fillStyle = c1; g.fill(); glowOff();
    g.save(); path(bodyPoly); g.clip();
    var s0 = T(L.X(0), L.qmax), s1 = T(L.X(1), L.qmin);
    g.drawImage(skinCv, s0[0], s0[1], s1[0] - s0[0], s1[1] - s0[1]);
    var hl = T(L.X(0.68), side ? L.c(0.68) + L.h(0.68) * 0.45 : L.w(0.6) * 0.3);
    var hr = (side ? L.h(0.6) : L.w(0.6)) * s * 1.3;
    var hgr = g.createRadialGradient(hl[0], hl[1], 0, hl[0], hl[1], hr);
    hgr.addColorStop(0, 'rgba(255,255,255,.32)'); hgr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = hgr; g.fillRect(0, 0, px, ph);
    if (side) {
      var lo = T(0, L.qmin), mi = T(0, (L.qmin + L.qmax) / 2);
      var sg = g.createLinearGradient(0, mi[1], 0, lo[1]);
      sg.addColorStop(0, 'rgba(74,53,38,0)'); sg.addColorStop(1, 'rgba(74,53,38,.28)');
      g.fillStyle = sg; g.fillRect(0, 0, px, ph);
    }
    if (P.segs) {
      g.strokeStyle = rgba(dark(c1, 0.5), 0.55); g.lineWidth = lw;
      P.segs.forEach(function (u) { var sa = T(L.X(u), L.w(u)), sb = T(L.X(u), -L.w(u)); g.beginPath(); g.moveTo(sa[0], sa[1]); g.quadraticCurveTo(sa[0] - s * 0.03, (sa[1] + sb[1]) / 2, sb[0], sb[1]); g.stroke(); });
    }
    g.restore();
    path(bodyPoly); outline();

    // pectoral fin on top of the body
    if (L.pect) {
      var pe = L.pect, rot = -0.35, cr = Math.cos(rot), sr = Math.sin(rot);
      var pp = pe.poly.map(function (p) { var x = p[0] * 0.8, y = p[1]; return [pe.x + x * cr - y * sr, pe.y + x * sr + y * cr]; });
      fin(pp, [pe.x, pe.y], light(c3, 0.1));
    }
    // mouth
    if (side && !P.noMouth) {
      var mt = 0.985, mx = L.X(mt), my = L.c(mt) - L.h(mt) * 0.2, ml = P.bigMouth ? 0.06 : 0.032;
      var m0 = T(mx - ml, my - 0.008), m1 = T(L.X(1) - 0.004, L.c(1) - 0.004);
      g.strokeStyle = rgba(INK, 0.85); g.lineWidth = lw; g.beginPath(); g.moveTo(m0[0], m0[1]);
      g.quadraticCurveTo((m0[0] + m1[0]) / 2, m0[1] + lw, m1[0], m1[1]); g.stroke();
    }
    if (P.jaw) {
      var j0 = T(L.X(0.8), L.c(0.8) - L.h(0.8) * 0.5), jc = T(L.X(0.92), L.c(0.9) - L.h(0.9) * 0.2), j1 = T(L.X(0.994), L.c(1) + 0.04);
      g.fillStyle = CREAM; g.strokeStyle = rgba(INK, 0.9); g.lineWidth = lw * 0.7;
      for (i = 1; i <= 4; i++) {
        var ju = i / 5 + 0.04, jx = (1 - ju) * (1 - ju) * j0[0] + 2 * ju * (1 - ju) * jc[0] + ju * ju * j1[0], jy = (1 - ju) * (1 - ju) * j0[1] + 2 * ju * (1 - ju) * jc[1] + ju * ju * j1[1];
        g.beginPath(); g.moveTo(jx - s * 0.013, jy); g.lineTo(jx + s * 0.002, jy - s * 0.034); g.lineTo(jx + s * 0.013, jy); g.closePath(); g.fill(); g.stroke();
      }
      g.lineWidth = lw * 1.4; g.beginPath(); g.moveTo(j0[0], j0[1]); g.quadraticCurveTo(jc[0], jc[1], j1[0], j1[1]); g.stroke();
    }
    L.extras.forEach(function (e) {
      if (!e.bulb) return;
      var bq = T(e.bulb[0], e.bulb[1]), br2 = Math.max(1.5, e.bulb[2] * s);
      g.shadowColor = rgba(c2, 0.95); g.shadowBlur = px * 0.08; g.fillStyle = light(c2, 0.3);
      g.beginPath(); g.arc(bq[0], bq[1], br2, 0, 7); g.fill(); glowOff();
      g.strokeStyle = rgba(INK, 0.9); g.lineWidth = lw * 0.8; g.stroke();
    });
    L.eyes.forEach(eye);
    return portraits.set(key, cv);
  }

  /* ---- golden variants: the same painting recoloured through a gold ramp ---- */
  function goldify(src) {
    var cv = canvas(src.width, src.height), g = cv.getContext('2d'); g.drawImage(src, 0, 0);
    var im = g.getImageData(0, 0, cv.width, cv.height), d = im.data;
    for (var i = 0; i < d.length; i += 4) {
      var l = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255, r, gg, bb;
      if (l < 0.5) { var t = l / 0.5; r = 96 + (236 - 96) * t; gg = 52 + (168 - 52) * t; bb = 8 + (40 - 8) * t; }
      else { var t2 = (l - 0.5) / 0.5; r = 236 + (255 - 236) * t2; gg = 168 + (240 - 168) * t2; bb = 40 + (170 - 40) * t2; }
      d[i] = r; d[i + 1] = gg; d[i + 2] = bb;
    }
    g.putImageData(im, 0, 0); return cv;
  }
  var goldProtos = {}, goldPorts = Lru(4 * 1048576);
  function goldModel(fish) {
    if (!goldProtos[fish.id]) {
      var base = proto(fish), g = base.clone(), tex = new THREE.CanvasTexture(goldify(skin(fish))); tex.colorSpace = THREE.SRGBColorSpace;
      var mats = {};
      g.traverse(function (o) {
        if (!o.isMesh || o.material === eyeMat || o.material === hlMat) return;
        var k = o.material.uuid;
        if (!mats[k]) { var m = o.material.clone(); if (m.isMeshBasicMaterial) { m.color = new THREE.Color('#fff0a0'); } else if (m.map && m.map !== finTex) { m.map = tex; m.emissiveMap = tex; m.emissive = new THREE.Color('#ffffff'); m.emissiveIntensity = 0.35; } else { m.color = new THREE.Color('#ffcf48'); m.emissive = new THREE.Color('#a86a00'); m.emissiveIntensity = 0.5; } mats[k] = m; }
        o.material = mats[k];
      });
      goldProtos[fish.id] = g;
    }
    var c = goldProtos[fish.id].clone(); c.userData = { nnBody: fish.art && fish.art.body, nnId: fish.id, gold: true }; return c;
  }
  function goldPortrait(fish, px) {
    var key = fish.id + '@' + px, hit = goldPorts.get(key); if (hit) return hit;
    var cv = goldify(portrait(fish, px)), g = cv.getContext('2d'), R = rng(hash(fish.id) + 5);
    g.fillStyle = '#fffbe0';
    for (var i = 0; i < 5; i++) { var x = (0.15 + R() * 0.7) * cv.width, y = (0.15 + R() * 0.7) * cv.height, r = cv.width * (0.018 + R() * 0.02);
      g.beginPath(); g.moveTo(x, y - r * 2); g.lineTo(x + r * 0.5, y - r * 0.5); g.lineTo(x + r * 2, y); g.lineTo(x + r * 0.5, y + r * 0.5); g.lineTo(x, y + r * 2); g.lineTo(x - r * 0.5, y + r * 0.5); g.lineTo(x - r * 2, y); g.lineTo(x - r * 0.5, y - r * 0.5); g.closePath(); g.fill(); }
    return goldPorts.set(key, cv);
  }
  /* trim(): forget the model prototypes and painted skins (one 256 x 128 canvas per kind of fish ever shown). Fish already
     swimming keep their own; the next model of a kind paints its skin again. Called by the game when rooms are let go. */
  function trim(all) { var n = 0, k; for (k in protos) n++; if (!all && n < 40) return 0; protos = {}; skins = {}; goldProtos = {}; if (all) { portraits.clear(); goldPorts.clear(); } return n; }
  window.NNFishArt = { trim: trim, cached: function () { var n = 0, k; for (k in protos) n++; return { protos: n, portraits: portraits.size(), portraitMB: +(portraits.bytes() / 1048576).toFixed(1) }; }, model: function (f, gold) { return gold ? goldModel(f) : model(f); }, swim: swim, portrait: function (f, px, gold) { return gold ? goldPortrait(f, Math.max(16, Math.round(px || 128))) : portrait(f, px); } };
})();
