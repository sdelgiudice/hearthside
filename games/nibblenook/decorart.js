'use strict';
/* ============ Nibble Nook · decor art ============
   Models and painted textures for everything in decordata.js: tanks, tank ornaments, furniture, wall things,
   tank backdrops and floors, wallpaper and flooring. Exposes window.NNDecorArt. All designs are original.

   How it stays cheap: each item is described once with a little "kit" of primitives. The kit bakes them into
   a few merged vertex-coloured geometries (one per texture / glow bucket), cached per id. build(id) then only
   makes a Group with a handful of meshes sharing those geometries and materials.

   Kit colour strings:  '#hex' plain colour · '@wood' / '@wood#tint' a NNWorld.TX texture (optionally tinted)
                        prefix '=' double-sided · prefix '*' goes into the item's glowing (emissive) mesh.
   Directions: +Z is the front. rad(a) = (cos a, -sin a) is "outward at angle a"; a kit frame or stalk with
   ry = a and a negative tilt leans outward that way, a positive tilt leans inward. */
(function(){
  const PI = Math.PI, TAU = PI * 2;
  const W = () => window.NNWorld || {};
  const TXW = n => (W().TX || {})[n] || null;
  const lam = o => new THREE.MeshLambertMaterial(o);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const reseed = s => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } seed = (h >>> 0) % 2147483646 + 1; };
  const pick = a => a[Math.floor(rnd() * a.length) % a.length];

  /* ---------------- shared geometry ---------------- */
  const GC = {};
  const geo = (k, f) => GC[k] || (GC[k] = f());
  const gBox = (w, h, d) => geo('b' + [w, h, d], () => new THREE.BoxGeometry(w, h, d));
  const gCyl = (rt, rb, h, seg, open, ts, tl) => geo('c' + [rt, rb, h, seg, open ? 1 : 0, ts || 0, tl == null ? TAU : tl], () => new THREE.CylinderGeometry(rt, rb, h, seg || 12, 1, !!open, ts || 0, tl == null ? TAU : tl));
  const gTor = (R, t, arc) => geo('t' + [R, t, arc == null ? TAU : arc], () => new THREE.TorusGeometry(R, t, t < .03 ? 6 : 8, Math.max(6, Math.round((R > .8 ? 40 : R > .25 ? 26 : 16) * (arc == null ? 1 : Math.max(.3, arc / TAU)))), arc == null ? TAU : arc));
  const UBOX = () => gBox(1, 1, 1);
  const SPH_LO = () => geo('slo', () => new THREE.SphereGeometry(1, 12, 8));
  const SPH_HI = () => geo('shi', () => new THREE.SphereGeometry(1, 20, 14));
  const DOME = () => geo('dome', () => new THREE.SphereGeometry(1, 18, 8, 0, TAU, 0, PI / 2));
  const STAR = () => geo('star', () => { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i * PI / 5 + PI / 2, r = i % 2 ? .48 : 1; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: .22, bevelEnabled: true, bevelSize: .06, bevelThickness: .06, bevelSegments: 1, steps: 1 }); g.translate(0, 0, -.11); return g; });
  const FLAG = () => geo('flag', () => { const g = new THREE.CylinderGeometry(.17, 0, .3, 4, 1); g.rotateY(PI / 4); return g; });
  const halfCyl = (r, len) => gCyl(r, r, len, 10, false, 0, PI);   // use with rz = PI/2: a dome-up half pipe along X

  const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _c = new THREE.Color();
  function mat4(x, y, z, rx, ry, rz, sx, sy, sz) {
    if (sx == null) sx = 1; if (sy == null) sy = sx; if (sz == null) sz = sx;
    _q.setFromEuler(_e.set(rx || 0, ry || 0, rz || 0));
    return new THREE.Matrix4().compose(new THREE.Vector3(x || 0, y || 0, z || 0), _q, new THREE.Vector3(sx, sy, sz));
  }

  /* ---------------- the kit ---------------- */
  const SPEC = {};
  function spec(col) {
    if (SPEC[col]) return SPEC[col];
    let ds = false, glow = false, tex = '', c = '#ffffff', s = col;
    for (;;) { if (s[0] === '=') { ds = true; s = s.slice(1); } else if (s[0] === '*') { glow = true; s = s.slice(1); } else break; }
    if (s[0] === '@') { const h = s.indexOf('#'); tex = h < 0 ? s.slice(1) : s.slice(1, h); if (h >= 0) c = s.slice(h); } else c = s;
    return SPEC[col] = { key: (glow ? 'G' : 'L') + '|' + tex + '|' + (ds ? 1 : 0), glow, tex, ds, c };
  }
  function Kit() { this.parts = []; this.stack = [new THREE.Matrix4()]; }
  const K = Kit.prototype;
  K.push = function (x, y, z, rx, ry, rz, s) { this.stack.push(this.stack[this.stack.length - 1].clone().multiply(mat4(x, y, z, rx, ry, rz, s))); return this; };
  K.pop = function () { this.stack.pop(); return this; };
  K.g = function (col, g, x, y, z, rx, ry, rz, sx, sy, sz) { this.parts.push({ col, geo: g, m: this.stack[this.stack.length - 1].clone().multiply(mat4(x, y, z, rx, ry, rz, sx, sy, sz)) }); return this; };
  K.b = function (col, w, h, d, x, y, z, rx, ry, rz) { return this.g(col, UBOX(), x, y, z, rx, ry, rz, w, h, d); };
  K.c = function (col, rt, rb, h, x, y, z, seg, rx, ry, rz, open) { return this.g(col, gCyl(rt, rb, h, seg || 12, open), x, y, z, rx, ry, rz); };
  K.n = function (col, r, h, x, y, z, seg, rx, ry, rz) { return this.g(col, gCyl(0, r, h, seg || 10), x, y, z, rx, ry, rz); };
  K.s = function (col, r, x, y, z, sx, sy, sz, rx, ry, rz) { if (sx == null) sx = 1; if (sy == null) sy = sx; if (sz == null) sz = sx;
    return this.g(col, r * Math.max(sx, sy, sz) < .16 ? SPH_LO() : SPH_HI(), x, y, z, rx, ry, rz, r * sx, r * sy, r * sz); };
  K.hs = function (col, r, x, y, z, sx, sy, sz, rx, ry, rz) { if (sx == null) sx = 1; if (sy == null) sy = sx; if (sz == null) sz = sx; return this.g(col, DOME(), x, y, z, rx, ry, rz, r * sx, r * sy, r * sz); };
  K.t = function (col, R, tube, x, y, z, rx, ry, rz, arc) { return this.g(col, gTor(R, tube, arc), x, y, z, rx, ry, rz); };
  // a cone ('n') or cylinder ('c') whose BASE sits at (bx,by,bz), turned by ry and leaning by tilt
  K.st = function (col, kind, r, h, bx, by, bz, ry, tilt, sx, sz, seg, rt) {
    ry = ry || 0; tilt = tilt || 0; const dx = -Math.sin(tilt) * Math.cos(ry), dy = Math.cos(tilt), dz = Math.sin(tilt) * Math.sin(ry);
    return this.g(col, gCyl(kind === 'n' ? 0 : (rt == null ? r : rt), r, h, seg || 8), bx + dx * h / 2, by + dy * h / 2, bz + dz * h / 2, 0, ry, tilt, sx == null ? 1 : sx, 1, sz == null ? 1 : sz);
  };
  // a thin rod between two points in an XY plane (strings, wires)
  K.seg = function (col, x0, y0, x1, y1, z, r) { const dx = x1 - x0, dy = y1 - y0; return this.c(col, r, r, Math.hypot(dx, dy), (x0 + x1) / 2, (y0 + y1) / 2, z, 5, 0, 0, Math.atan2(-dx, dy)); };
  K.bake = function () {
    const B = {}, out = [];
    for (const p of this.parts) {
      const sp = spec(p.col); let b = B[sp.key]; if (!b) { b = B[sp.key] = { sp, pos: [], nor: [], uv: [], col: [] }; out.push(b); }
      const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone(); g.applyMatrix4(p.m);
      const P = g.attributes.position.array, N = g.attributes.normal.array, U = g.attributes.uv ? g.attributes.uv.array : null; _c.set(sp.c);
      for (let i = 0, n = P.length / 3; i < n; i++) { b.pos.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); b.nor.push(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]); b.uv.push(U ? U[i * 2] : 0, U ? U[i * 2 + 1] : 0); b.col.push(_c.r, _c.g, _c.b); }
      g.dispose();
    }
    return out.map(b => { const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(b.pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(b.nor), 3));
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(b.uv), 2)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(b.col), 3));
      g.computeBoundingSphere(); g.computeBoundingBox(); return { sp: b.sp, geo: g }; });
  };

  /* ---------------- shared materials ---------------- */
  const MC = {};
  const bakeMat = sp => MC[sp.key] || (MC[sp.key] = lam({ vertexColors: true, map: sp.tex ? TXW(sp.tex) : null, side: sp.ds ? THREE.DoubleSide : THREE.FrontSide }));
  const glowMat = (cfg, sp) => { cfg = cfg || ['#ffcf8a', .7]; const k = 'G' + cfg[0] + cfg[1] + sp.tex; return MC[k] || (MC[k] = lam({ vertexColors: true, emissive: cfg[0], emissiveIntensity: cfg[1], side: THREE.DoubleSide })); };
  const mapMat = (key, tex, o) => MC['M' + key] || (MC['M' + key] = lam(Object.assign({ map: tex }, o || {})));
  const glassMat = () => MC.glass || (MC.glass = new THREE.MeshPhongMaterial({ color: '#cfeef6', transparent: true, opacity: .2, shininess: 90, depthWrite: false, side: THREE.DoubleSide }));
  function mesh(g, geom, material, x, y, z, name) { const m = new THREE.Mesh(geom, material); m.position.set(x || 0, y || 0, z || 0); if (name) m.name = name; g.add(m); return m; }

  /* ---------------- painted textures ---------------- */
  const TC = {};
  function canvas(w, h, paint) { const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h); return c; }
  function art(key, w, h, paint) { if (TC[key]) return TC[key]; reseed(key); const t = new THREE.CanvasTexture(canvas(w, h, paint)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return TC[key] = t; }
  function tile(key, size, paint) { const t = art(key, size, size, (g, w) => paint(g, w)); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
  function grad(g, x0, y0, x1, y1, stops) { const gr = g.createLinearGradient(x0, y0, x1, y1); stops.forEach((c, i) => gr.addColorStop(i / (stops.length - 1), c)); return gr; }
  function glowDot(g, x, y, r, c0, c1) { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, c0); gr.addColorStop(1, c1); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
  function blob(g, x, y, rx, ry, rot) { g.beginPath(); g.ellipse(x, y, rx, ry, rot || 0, 0, TAU); g.fill(); }
  // a blob drawn so it wraps round the edges of a tiling texture
  function wblob(g, s, x, y, rx, ry, rot) { for (const ox of [0, -s, s]) for (const oy of [0, -s, s]) { if (x + ox + rx + ry < 0 || x + ox - rx - ry > s || y + oy + rx + ry < 0 || y + oy - rx - ry > s) continue; blob(g, x + ox, y + oy, rx, ry, rot); } }
  function specks(g, s, n, cols, rmin, rmax, a0, a1) { for (let i = 0; i < n; i++) { g.fillStyle = cols[i % cols.length]; g.globalAlpha = a0 + rnd() * (a1 - a0); const r = rmin + rnd() * (rmax - rmin); wblob(g, s, rnd() * s, rnd() * s, r, r * (.6 + rnd() * .4), rnd() * 3); } g.globalAlpha = 1; }
  function woodClone() { const t = TXW('wood'); if (!t || !t.clone) return null; const c = t.clone(); c.wrapS = c.wrapT = THREE.RepeatWrapping; c.repeat.set(1, 1); c.needsUpdate = true; return c; }
  function planks(g, s, base, line, grain, rowH) {
    g.fillStyle = base; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 90; i++) { g.strokeStyle = grain; g.globalAlpha = .12 + rnd() * .25; g.lineWidth = 1 + rnd(); const y = rnd() * s, x = rnd() * s, l = 30 + rnd() * 80; g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y + rnd() * 2 - 1); g.stroke(); if (x + l > s) { g.beginPath(); g.moveTo(x - s, y); g.lineTo(x + l - s, y); g.stroke(); } }
    g.globalAlpha = 1; g.fillStyle = line;
    for (let y = 0, r = 0; y < s; y += rowH, r++) { g.fillRect(0, y, s, 2); const x = (r * 97 + 40) % s; g.fillRect(x, y, 2, rowH); g.fillRect((x + s / 2 + r * 13) % s, y, 2, rowH); }
  }

  const BACK = {
    b_deep(g, w, h) { g.fillStyle = grad(g, 0, 0, 0, h, ['#4f9ad8', '#2a6aa8', '#123a6e', '#0b2550']); g.fillRect(0, 0, w, h);
      for (let i = 0; i < 6; i++) { const x = 20 + i * 44 + rnd() * 16; g.fillStyle = 'rgba(200,235,255,' + (.07 + rnd() * .07) + ')'; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 18, 0); g.lineTo(x - 22 + rnd() * 10, h); g.lineTo(x - 52, h); g.fill(); }
      g.fillStyle = 'rgba(8,24,52,.5)'; for (let i = 0; i < 7; i++) blob(g, i * 42 + rnd() * 20, h + 4, 34 + rnd() * 20, 12 + rnd() * 10);
      for (let i = 0; i < 16; i++) { g.strokeStyle = 'rgba(220,245,255,.4)'; g.lineWidth = 1; g.beginPath(); g.arc(rnd() * w, rnd() * h, 1 + rnd() * 2.5, 0, TAU); g.stroke(); } },
    b_kelp(g, w, h) { g.fillStyle = grad(g, 0, 0, 0, h, ['#8fd8c0', '#4fae9a', '#2a7a72', '#17504e']); g.fillRect(0, 0, w, h);
      for (let i = 0; i < 4; i++) { g.fillStyle = 'rgba(230,255,235,.08)'; const x = 30 + i * 62; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 22, 0); g.lineTo(x - 18, h); g.lineTo(x - 50, h); g.fill(); }
      ['#3f9a86', '#2a7868', '#17544a', '#0d3a34'].forEach((col, L) => { const n = 5 + L * 2;
        for (let i = 0; i < n; i++) { const x0 = (i + rnd()) * w / n, top = h * (.5 - L * .1) * rnd() + 4 + L * 6, ph = rnd() * 6, lw = 3 + L * 1.6;
          g.strokeStyle = col; g.fillStyle = col; g.lineWidth = lw; g.lineCap = 'round'; g.beginPath();
          for (let y = h; y >= top; y -= 4) { const x = x0 + Math.sin(y * .07 + ph) * (5 + L * 2); if (y === h) g.moveTo(x, y); else g.lineTo(x, y); } g.stroke();
          for (let y = h - 8; y >= top; y -= 11) { const x = x0 + Math.sin(y * .07 + ph) * (5 + L * 2), sd = (y / 11 | 0) % 2 ? 1 : -1; blob(g, x + sd * (5 + L), y - 2, 6 + L * 1.5, 2.4 + L * .5, sd * -.6); } } }); },
    b_reef(g, w, h) { g.fillStyle = grad(g, 0, 0, 0, h, ['#7fd4f0', '#49a8dc', '#2a78b8']); g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(30,80,140,.45)'; for (let i = 0; i < 6; i++) blob(g, i * 50 + rnd() * 20, h * .72, 40, 24 + rnd() * 14);
      const cols = ['#f08aa8', '#f6a24a', '#b47ad8', '#f6d060', '#5ad0b8', '#ee6a5a'];
      for (let i = 0; i < 13; i++) { const x = (i + .2 + rnd() * .6) * w / 13, c = cols[i % 6], y = h - 6 - rnd() * 10, k = i % 3; g.fillStyle = c; g.strokeStyle = c; g.lineCap = 'round';
        if (k === 0) { for (let j = 0; j < 5; j++) blob(g, x + (j - 2) * 6, y - rnd() * 8, 9, 9 + rnd() * 5); }
        else if (k === 1) { for (let j = -2; j <= 2; j++) { g.lineWidth = 4; g.beginPath(); g.moveTo(x, y + 6); g.quadraticCurveTo(x + j * 5, y - 14, x + j * 11, y - 26 - rnd() * 16); g.stroke(); blob(g, x + j * 11, y - 28 - rnd() * 12, 3.5, 3.5); } }
        else { g.globalAlpha = .9; g.beginPath(); g.moveTo(x, y + 8); g.arc(x, y + 8, 30 + rnd() * 10, PI * 1.2, PI * 1.8); g.fill(); g.globalAlpha = 1; g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1; for (let j = 0; j < 6; j++) { const a = PI * (1.23 + j * .108); g.beginPath(); g.moveTo(x, y + 8); g.lineTo(x + Math.cos(a) * 30, y + 8 + Math.sin(a) * 30); g.stroke(); } } }
      g.fillStyle = '#e8d8a8'; for (let i = 0; i < 9; i++) blob(g, i * 32 + rnd() * 10, h + 3, 26, 8);
      for (let i = 0; i < 9; i++) { const x = rnd() * w, y = 10 + rnd() * h * .45; g.fillStyle = i % 2 ? '#ffe070' : '#fff4f0'; blob(g, x, y, 4, 2); g.beginPath(); g.moveTo(x - 3, y); g.lineTo(x - 7, y - 3); g.lineTo(x - 7, y + 3); g.fill(); } },
    b_sunset(g, w, h) { g.fillStyle = grad(g, 0, 0, 0, h, ['#ffd27a', '#ff9a62', '#e8647a', '#8a4a8c', '#3d3270']); g.fillRect(0, 0, w, h);
      glowDot(g, w * .5, -6, 80, 'rgba(255,250,210,.95)', 'rgba(255,220,140,0)');
      for (let i = 0; i < 9; i++) { const a = PI * (.12 + i * .095); g.fillStyle = 'rgba(255,235,170,' + (.1 + (i % 2) * .08) + ')'; g.beginPath(); g.moveTo(w * .5, -6); g.lineTo(w * .5 + Math.cos(a) * 320, Math.sin(a) * 320); g.lineTo(w * .5 + Math.cos(a + .045) * 320, Math.sin(a + .045) * 320); g.fill(); }
      for (let y = h * .55; y < h; y += 9) { g.strokeStyle = 'rgba(255,200,150,.22)'; g.lineWidth = 2; g.beginPath(); for (let x = 0; x <= w; x += 8) g.lineTo(x, y + Math.sin(x * .09 + y) * 2.5); g.stroke(); }
      g.fillStyle = '#3a2452'; blob(g, 30, h + 6, 60, 26); blob(g, w - 40, h + 8, 70, 30); g.fillStyle = '#4c2f62'; blob(g, 120, h + 8, 50, 14);
      g.strokeStyle = '#3a2452'; g.lineWidth = 3; g.lineCap = 'round'; for (const x of [22, 40, w - 30, w - 58]) { g.beginPath(); g.moveTo(x, h - 12); g.quadraticCurveTo(x + 8, h - 40, x - 4 + rnd() * 8, h - 58 - rnd() * 14); g.stroke(); } },
    b_night(g, w, h) { g.fillStyle = grad(g, 0, 0, 0, h, ['#1b2a66', '#111c4a', '#090f2e', '#050818']); g.fillRect(0, 0, w, h);
      glowDot(g, w * .78, 26, 70, 'rgba(200,220,255,.55)', 'rgba(120,150,255,0)'); g.fillStyle = '#f4f6ff'; blob(g, w * .78, 26, 13, 13); g.fillStyle = 'rgba(190,200,235,.7)'; blob(g, w * .78 - 4, 23, 3, 3); blob(g, w * .78 + 5, 31, 2, 2);
      for (let i = 0; i < 70; i++) { g.fillStyle = 'rgba(255,250,220,' + (.35 + rnd() * .65) + ')'; const r = rnd() < .15 ? 1.6 : .8; blob(g, rnd() * w, rnd() * h * .85, r, r); }
      for (let i = 0; i < 5; i++) { const x = rnd() * w, y = rnd() * h * .6; g.strokeStyle = 'rgba(255,255,240,.8)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x - 4, y); g.lineTo(x + 4, y); g.moveTo(x, y - 4); g.lineTo(x, y + 4); g.stroke(); }
      g.fillStyle = 'rgba(160,190,255,.12)'; g.beginPath(); g.moveTo(w * .78 - 10, 40); g.lineTo(w * .78 + 10, 40); g.lineTo(w * .78 + 36, h); g.lineTo(w * .78 - 46, h); g.fill();
      g.fillStyle = '#04060f'; for (let i = 0; i < 8; i++) blob(g, i * 36 + rnd() * 14, h + 4, 30, 9 + rnd() * 9); },
    b_cave(g, w, h) { g.fillStyle = grad(g, 0, 0, 0, h, ['#2a1c4a', '#1c1238', '#0e0a22']); g.fillRect(0, 0, w, h);
      glowDot(g, w * .5, h * .55, 120, 'rgba(90,200,230,.28)', 'rgba(60,80,200,0)');
      g.fillStyle = '#120c26'; g.beginPath(); g.moveTo(0, 0); g.lineTo(w, 0); g.lineTo(w, h); g.lineTo(w - 26, h); g.quadraticCurveTo(w - 50, h * .4, w - 90, 22); g.quadraticCurveTo(w * .5, 4, 86, 24); g.quadraticCurveTo(44, h * .45, 30, h); g.lineTo(0, h); g.fill();
      for (let i = 0; i < 9; i++) { const x = 70 + i * 15 + rnd() * 6, l = 10 + rnd() * 22; g.beginPath(); g.moveTo(x - 6, 14); g.lineTo(x + 6, 14); g.lineTo(x, 14 + l); g.fill(); }
      const cc = [['#6ff0ff', 'rgba(90,230,255,.5)'], ['#e08aff', 'rgba(220,120,255,.5)'], ['#8affc0', 'rgba(110,255,180,.45)']];
      for (let i = 0; i < 12; i++) { const x = 14 + rnd() * (w - 28), y = h - 2 - rnd() * 8, c = cc[i % 3], hh = 14 + rnd() * 26, lean = rnd() * 12 - 6;
        glowDot(g, x, y - hh * .5, hh * 1.1, c[1], 'rgba(0,0,0,0)'); g.fillStyle = c[0]; g.beginPath(); g.moveTo(x - 5, y + 4); g.lineTo(x + 5, y + 4); g.lineTo(x + lean + 2, y - hh * .8); g.lineTo(x + lean, y - hh); g.lineTo(x + lean - 3, y - hh * .75); g.fill();
        g.fillStyle = 'rgba(255,255,255,.45)'; g.beginPath(); g.moveTo(x - 4, y + 4); g.lineTo(x - 1, y + 4); g.lineTo(x + lean - 1, y - hh * .8); g.fill(); }
      for (let i = 0; i < 26; i++) { g.fillStyle = cc[i % 3][0]; g.globalAlpha = .3 + rnd() * .6; blob(g, rnd() * w, rnd() * h, 1, 1); } g.globalAlpha = 1; }
  };
  function backdrop(id) { return BACK[id] ? art(id, 256, 128, BACK[id]) : null; }

  const PAPER = {
    p_wood(g, s) { planks(g, s, '#a8784a', '#7a5030', '#8a5e38', 32); },
    p_cream(g, s) { g.fillStyle = '#f4e8cc'; g.fillRect(0, 0, s, s); specks(g, s, 46, ['#fbf3de', '#ead9b4', '#fff8e8', '#efe0c0'], 16, 44, .12, .3);
      for (let y = 6; y < s; y += 16) { g.strokeStyle = 'rgba(190,165,120,.13)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, y); g.lineTo(s, y); g.stroke(); } },
    p_seafoam(g, s) { g.fillStyle = '#f6f4e6'; g.fillRect(0, 0, s, s); for (let x = 0; x < s; x += 64) { g.fillStyle = '#bfe3d2'; g.fillRect(x, 0, 32, s); g.fillStyle = '#9fd0bc'; g.fillRect(x, 0, 2, s); g.fillRect(x + 30, 0, 2, s); g.fillStyle = '#d8eee0'; g.fillRect(x + 46, 0, 4, s); }
      specks(g, s, 60, ['#ffffff', '#a8d4c0'], 1, 4, .1, .25); },
    p_rose(g, s) { g.fillStyle = '#f6cfd4'; g.fillRect(0, 0, s, s); specks(g, s, 30, ['#fadde0', '#f0c0c8'], 14, 34, .12, .25);
      for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const x = i * 32 + (j % 2 ? 16 : 0) + 8, y = j * 32 + 16; g.fillStyle = '#fff6f2'; blob(g, x, y, 5, 5); g.fillStyle = '#e88aa0'; blob(g, x, y, 2, 2); if ((i + j) % 4 === 0) { g.fillStyle = '#8fc8a0'; blob(g, x + 7, y + 3, 3.5, 1.6, .6); } } },
    p_navy(g, s) { g.fillStyle = '#22305a'; g.fillRect(0, 0, s, s); specks(g, s, 22, ['#2a3a6c', '#1c2850', '#30407a'], 18, 46, .15, .3);
      for (let i = 0; i < 70; i++) { g.fillStyle = 'rgba(255,246,200,' + (.4 + rnd() * .6) + ')'; const r = rnd() < .2 ? 1.8 : 1; wblob(g, s, rnd() * s, rnd() * s, r, r); }
      for (let i = 0; i < 7; i++) { const x = 14 + rnd() * (s - 28), y = 14 + rnd() * (s - 28), r = 5 + rnd() * 3; g.fillStyle = '#ffe9a0'; g.beginPath(); for (let k = 0; k < 8; k++) { const a = k * PI / 4, rr = k % 2 ? r * .32 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.fill(); }
      g.fillStyle = '#f6f0d0'; g.beginPath(); g.arc(196, 60, 13, 0, TAU); g.fill(); g.fillStyle = '#22305a'; g.beginPath(); g.arc(202, 56, 11, 0, TAU); g.fill(); },
    p_coral(g, s) { g.fillStyle = '#fbeedd'; g.fillRect(0, 0, s, s); specks(g, s, 24, ['#fff8ee', '#f4e0c8'], 14, 36, .12, .25);
      g.strokeStyle = '#f08a70'; g.lineWidth = 5; for (let k = -s; k <= 2 * s; k += 64) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + s, s); g.stroke(); g.beginPath(); g.moveTo(k, 0); g.lineTo(k - s, s); g.stroke(); }
      for (let j = 0; j <= 8; j++) for (let i = 0; i <= 8; i++) { if ((i + j) % 2) continue; g.fillStyle = '#ffd8c0'; blob(g, i * 32, j * 32, 5, 5); g.fillStyle = '#e8705a'; blob(g, i * 32, j * 32, 2, 2); } }
  };
  const FLOOR = {
    r_planks(g, s) { planks(g, s, '#b88a58', '#8a6038', '#9a6e42', 32); },
    r_tiles(g, s) { g.fillStyle = '#d8d2c2'; g.fillRect(0, 0, s, s);
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const x = i * 64, y = j * 64, blue = (i + j) % 2; g.fillStyle = blue ? pick(['#7fb0cc', '#74a6c4', '#88b8d2']) : pick(['#f4f1e6', '#eeeadc', '#f8f6ee']); g.fillRect(x + 2, y + 2, 60, 60);
        g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(x + 2, y + 2, 60, 5); g.fillStyle = 'rgba(40,60,80,.1)'; g.fillRect(x + 2, y + 56, 60, 6);
        g.fillStyle = blue ? '#f4f1e6' : '#7fb0cc'; g.beginPath(); g.moveTo(x + 32, y + 20); g.lineTo(x + 44, y + 32); g.lineTo(x + 32, y + 44); g.lineTo(x + 20, y + 32); g.fill(); } },
    r_sandstone(g, s) { g.fillStyle = '#e6c890'; g.fillRect(0, 0, s, s); specks(g, s, 60, ['#f0d8a8', '#d8b678', '#f6e2b8', '#cfae70'], 8, 30, .12, .3); specks(g, s, 160, ['#c09a60', '#fff0c8'], 1, 2.5, .2, .5);
      g.fillStyle = '#b8945a'; for (let y = 0, r = 0; y < s; y += 64, r++) { g.fillRect(0, y, s, 3); for (let x = (r % 2) * 64; x < s; x += 128) g.fillRect(x, y, 3, 64); }
      g.fillStyle = 'rgba(255,245,215,.35)'; for (let y = 3; y < s; y += 64) g.fillRect(0, y, s, 2); },
    r_mat(g, s) { g.fillStyle = '#b89850'; g.fillRect(0, 0, s, s);
      for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const x = i * 32, y = j * 32, hz = (i + j) % 2;
        for (let k = 0; k < 4; k++) { g.fillStyle = ['#d8c080', '#c9ae68', '#dcc88c', '#c4a862'][(k + i * 3 + j) % 4]; if (hz) g.fillRect(x + 1, y + k * 8 + 1, 30, 6); else g.fillRect(x + k * 8 + 1, y + 1, 6, 30); }
        g.fillStyle = 'rgba(90,70,30,.18)'; if (hz) { g.fillRect(x, y, 2, 32); g.fillRect(x + 30, y, 2, 32); } else { g.fillRect(x, y, 32, 2); g.fillRect(x, y + 30, 32, 2); } } },
    r_dark(g, s) { planks(g, s, '#5e3c26', '#38220f', '#7a5236', 32); }
  };
  function wallTex(id) { if (!PAPER[id]) return null; if (TC[id]) return TC[id]; if (id === 'p_wood') { const c = woodClone(); if (c) return TC[id] = c; } return tile(id, 256, PAPER[id]); }
  function floorTex(id) { if (!FLOOR[id]) return null; if (TC[id]) return TC[id]; if (id === 'r_planks') { const c = woodClone(); if (c) return TC[id] = c; } return tile(id, 256, FLOOR[id]); }

  const SUBC = { s_sand: ['#e8d29c', '#cdb07a'], s_gravel: ['#a89c8a', '#6f6658'], s_pebble: ['#f0e4d0', '#e8708a'], s_white: ['#f6f4ee', '#d4dde6'], s_black: ['#34323c', '#5a5868'], s_coral: ['#f4c8b8', '#f08a78'], s_moss: ['#5f9a52', '#3f7a3e'] };
  function subTex(id) {
    if (!SUBC[id]) return null;
    const row = (window.NN_DECORINFO && window.NN_DECORINFO.byId[id]) || {}, c1 = row.c1 || SUBC[id][0], c2 = row.c2 || SUBC[id][1];
    return tile(id, 64, (g, s) => { g.fillStyle = c1; g.fillRect(0, 0, s, s);
      if (id === 's_pebble') specks(g, s, 70, ['#e8708a', '#6ab8e0', '#f6d060', '#7ac88a', '#b88ae0', '#f6a25a', '#ffffff'], 2.5, 4.5, .85, 1);
      else if (id === 's_gravel') { specks(g, s, 80, [c2, '#c4baa8', '#8a8072', '#d8d0c0'], 2, 4.5, .6, .95); }
      else if (id === 's_moss') { specks(g, s, 50, [c2, '#7ab868', '#4f8a48', '#8fcc78'], 3, 8, .3, .6); specks(g, s, 60, ['#a8dc88', '#2f6a34'], .8, 1.6, .4, .8); }
      else if (id === 's_coral') { specks(g, s, 70, [c2, '#ffe4d8', '#f6a898', '#ffffff'], 1.5, 3.5, .5, .9); }
      else if (id === 's_black') { specks(g, s, 90, [c2, '#24222c', '#44424e'], 1, 2.5, .4, .8); specks(g, s, 26, ['#e8e4ff', '#b8c8ff'], .6, 1, .6, 1); }
      else specks(g, s, 150, [c2, '#ffffff', c2, '#fff4d0'], .8, 2.2, .3, .7); });
  }

  /* pictures for paintings, rugs, the net, the map and the porthole view */
  const PIC = {
    sea(g, w, h) { g.fillStyle = grad(g, 0, 0, 0, h * .55, ['#8fd0f0', '#d8f0f4', '#ffe9c0']); g.fillRect(0, 0, w, h); glowDot(g, w * .72, h * .3, 46, 'rgba(255,250,210,1)', 'rgba(255,240,180,0)'); g.fillStyle = '#fff8d8'; blob(g, w * .72, h * .3, 13, 13);
      g.fillStyle = 'rgba(255,255,255,.85)'; for (const [x, y, r] of [[40, 30, 16], [58, 26, 20], [78, 32, 14], [176, 18, 12], [192, 20, 15]]) blob(g, x, y, r, r * .55);
      g.fillStyle = grad(g, 0, h * .55, 0, h, ['#4fb0d8', '#3a8ec4', '#2a6ea8']); g.fillRect(0, h * .55, w, h);
      for (let i = 0; i < 26; i++) { g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 1.5; const x = rnd() * w, y = h * .58 + rnd() * h * .3; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 6, y - 3, x + 12, y); g.stroke(); }
      g.fillStyle = 'rgba(255,245,200,.5)'; for (let i = 0; i < 8; i++) g.fillRect(w * .72 - 16 + rnd() * 32, h * .57 + i * 5, 10 + rnd() * 8, 2);
      const bx = 96, by = h * .66; g.fillStyle = '#8a4a30'; g.beginPath(); g.moveTo(bx - 24, by); g.lineTo(bx + 26, by); g.lineTo(bx + 18, by + 11); g.lineTo(bx - 16, by + 11); g.fill(); g.fillStyle = '#5a3a22'; g.fillRect(bx - 1, by - 46, 2.5, 46);
      g.fillStyle = '#fff8ec'; g.beginPath(); g.moveTo(bx + 3, by - 44); g.lineTo(bx + 26, by - 4); g.lineTo(bx + 3, by - 4); g.fill(); g.fillStyle = '#f08a6a'; g.beginPath(); g.moveTo(bx - 3, by - 38); g.lineTo(bx - 20, by - 4); g.lineTo(bx - 3, by - 4); g.fill();
      g.fillStyle = '#f0dca8'; g.beginPath(); g.moveTo(0, h); g.lineTo(0, h * .8); g.quadraticCurveTo(50, h * .78, 86, h); g.fill(); g.fillStyle = '#6ab85a'; blob(g, 12, h * .8, 16, 7);
      g.strokeStyle = '#4a4a5a'; g.lineWidth = 1.5; for (const [x, y] of [[150, 44], [166, 52], [136, 56]]) { g.beginPath(); g.moveTo(x - 6, y); g.quadraticCurveTo(x - 3, y - 4, x, y); g.quadraticCurveTo(x + 3, y - 4, x + 6, y); g.stroke(); } },
    isle(g, w, h) { g.fillStyle = '#9fd4e4'; g.fillRect(0, 0, w, h); for (let i = 0; i < 30; i++) { g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 1.2; const x = rnd() * w, y = rnd() * h; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 5, y - 3, x + 10, y); g.stroke(); }
      const isl = (c, k) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * TAU, r = k * (1 + .16 * Math.sin(a * 3 + 1) + .09 * Math.sin(a * 5 + 2) + .05 * Math.sin(a * 9)); g.lineTo(w * .5 + Math.cos(a) * r * 1.45, h * .5 + Math.sin(a) * r); } g.fill(); };
      isl('#f4e4b0', 56); isl('#9ccd60', 48); isl('#7fb84e', 30); g.fillStyle = '#a89c88'; blob(g, w * .58, h * .38, 22, 14, .3); g.fillStyle = '#c8bca8'; blob(g, w * .6, h * .35, 12, 7, .3);
      g.strokeStyle = '#5ab0d8'; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(w * .58, h * .4); g.quadraticCurveTo(w * .46, h * .5, w * .5, h * .66); g.quadraticCurveTo(w * .52, h * .78, w * .44, h * .92); g.stroke();
      g.fillStyle = '#5ab0d8'; blob(g, w * .34, h * .5, 10, 7); g.fillStyle = '#8a5a3a'; g.fillRect(w * .78, h * .56, 30, 4);
      g.fillStyle = '#c8443a'; for (const [x, y] of [[w * .4, h * .34], [w * .64, h * .6], [w * .3, h * .62]]) { g.fillRect(x - 4, y, 8, 5); g.beginPath(); g.moveTo(x - 6, y); g.lineTo(x, y - 6); g.lineTo(x + 6, y); g.fill(); }
      g.fillStyle = '#3f8a48'; for (let i = 0; i < 14; i++) { const a = rnd() * TAU, r = rnd() * 34; blob(g, w * .5 + Math.cos(a) * r * 1.4, h * .5 + Math.sin(a) * r, 4, 4); }
      const cx = 34, cy = 34; g.strokeStyle = '#4a3526'; g.lineWidth = 1.5; g.beginPath(); g.arc(cx, cy, 15, 0, TAU); g.stroke(); g.fillStyle = '#c8443a'; g.beginPath(); g.moveTo(cx, cy - 20); g.lineTo(cx + 4, cy); g.lineTo(cx - 4, cy); g.fill(); g.fillStyle = '#4a3526'; g.beginPath(); g.moveTo(cx, cy + 20); g.lineTo(cx + 4, cy); g.lineTo(cx - 4, cy); g.fill(); },
    rug_lily(g, w) { const c = w / 2; g.clearRect(0, 0, w, w);
      const pad = r => { g.beginPath(); g.moveTo(c + r * .28, c); g.arc(c, c, r, .2, TAU - .2); g.closePath(); g.fill(); };
      g.fillStyle = '#3f8a4a'; pad(c - 2); g.fillStyle = '#5aa858'; pad(c - 11); g.fillStyle = 'rgba(140,210,120,.35)'; pad(c * .55);
      g.strokeStyle = '#86c878'; g.lineWidth = 4; g.lineCap = 'round'; for (let i = 0; i < 11; i++) { const a = .5 + i * (TAU - 1) / 10; g.beginPath(); g.moveTo(c + Math.cos(a) * 16, c + Math.sin(a) * 16); g.lineTo(c + Math.cos(a) * (c - 20), c + Math.sin(a) * (c - 20)); g.stroke(); }
      const fx = c - c * .34, fy = c + c * .3;
      for (const [n, r, col, off] of [[9, 30, '#f08aa8', 0], [8, 21, '#f8b8cc', .35], [6, 12, '#fde0e8', .1]]) { g.fillStyle = col; for (let i = 0; i < n; i++) { const a = i * TAU / n + off; blob(g, fx + Math.cos(a) * r * .55, fy + Math.sin(a) * r * .55, r * .55, r * .26, a); } }
      g.fillStyle = '#f6d060'; blob(g, fx, fy, 6, 6);
      g.fillStyle = 'rgba(225,245,255,.75)'; for (const [x, y, r] of [[.62, .3, 6], [.7, .36, 3.5], [.36, .2, 4.5], [.66, .74, 5], [.2, .52, 3]]) blob(g, w * x, w * y, r, r); },
    rug_picnic(g, w, h) { g.fillStyle = '#fff6dc'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(244,190,40,.5)';
      for (let x = 8; x < w; x += 32) g.fillRect(x, 0, 16, h); for (let y = 6; y < h; y += 32) g.fillRect(0, y, w, 16);
      g.strokeStyle = '#f08a3a'; g.lineWidth = 7; g.strokeRect(3.5, 3.5, w - 7, h - 7); g.fillStyle = '#fff6dc'; for (let x = 10; x < w - 8; x += 12) { g.fillRect(x, 2.5, 5, 2); g.fillRect(x, h - 4.5, 5, 2); } for (let y = 10; y < h - 8; y += 12) { g.fillRect(2.5, y, 2, 5); g.fillRect(w - 4.5, y, 2, 5); }
      const px = w * .68, py = h * .6; g.fillStyle = 'rgba(120,80,20,.18)'; blob(g, px + 2, py + 3, 31, 31); g.fillStyle = '#fffdf6'; blob(g, px, py, 30, 30); g.strokeStyle = '#8fc0e8'; g.lineWidth = 2.5; g.beginPath(); g.arc(px, py, 23, 0, TAU); g.stroke();
      for (const [dx, dy] of [[-8, -4], [7, 5]]) { g.fillStyle = '#e8c078'; g.beginPath(); g.moveTo(px + dx - 11, py + dy + 8); g.lineTo(px + dx + 11, py + dy + 8); g.lineTo(px + dx, py + dy - 10); g.fill(); g.strokeStyle = '#7ab86a'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(px + dx - 8, py + dy + 4); g.lineTo(px + dx + 8, py + dy + 4); g.stroke(); }
      g.fillStyle = '#e8504a'; blob(g, w * .3, h * .3, 12, 11); g.fillStyle = 'rgba(255,255,255,.5)'; blob(g, w * .3 - 4, h * .3 - 4, 3, 2.2); g.fillStyle = '#5a9a50'; blob(g, w * .3 + 5, h * .3 - 12, 6, 2.6, -.6);
      for (const [x, y] of [[.14, .78], [.44, .16], [.86, .2]]) { g.fillStyle = '#f08a3a'; for (let i = 0; i < 7; i++) { const a = i * TAU / 7; blob(g, w * x + Math.cos(a) * 6, h * y + Math.sin(a) * 6, 5, 2.6, a); } g.fillStyle = '#8a5a2a'; blob(g, w * x, h * y, 3, 3); } },
    rug_round(g, w) { const c = w / 2; g.fillStyle = '#4f86c0'; g.fillRect(0, 0, w, w); g.fillStyle = '#5a8fc8'; blob(g, c, c, c, c); g.strokeStyle = '#f6e6b4'; g.lineWidth = 9; g.beginPath(); g.arc(c, c, c * .84, 0, TAU); g.stroke();
      g.fillStyle = '#f6e6b4'; for (let i = 0; i < 20; i++) { const a = i / 20 * TAU; blob(g, c + Math.cos(a) * c * .93, c + Math.sin(a) * c * .93, 4, 4); }
      g.strokeStyle = '#8fc0e8'; g.lineWidth = 5; for (const r of [.66, .5]) { g.beginPath(); for (let i = 0; i <= 96; i++) { const a = i / 96 * TAU, rr = c * r + Math.sin(a * 12) * 5; g.lineTo(c + Math.cos(a) * rr, c + Math.sin(a) * rr); } g.stroke(); }
      g.fillStyle = '#f0a83a'; g.beginPath(); for (let k = 0; k < 16; k++) { const a = k * PI / 8, rr = k % 2 ? c * .14 : c * .34; g.lineTo(c + Math.cos(a) * rr, c + Math.sin(a) * rr); } g.fill(); g.fillStyle = '#f6e6b4'; blob(g, c, c, c * .1, c * .1); },
    rug_stripe(g, w, h) { g.clearRect(0, 0, w, h); const cols = ['#d8584a', '#f6e6b4', '#4f9a8c', '#f6e6b4', '#f0a83a', '#f6e6b4', '#3f6fb0', '#f6e6b4'];
      for (let y = 4; y < h - 4; y += 6) { g.strokeStyle = '#f6e6b4'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, y); g.lineTo(14, y); g.moveTo(w - 14, y); g.lineTo(w, y); g.stroke(); }
      for (let x = 12, i = 0; x < w - 12; x += 16, i++) { g.fillStyle = cols[i % 8]; g.fillRect(x, 2, Math.min(16, w - 12 - x), h - 4); }
      g.fillStyle = 'rgba(74,53,38,.35)'; for (let x = 20; x < w - 12; x += 32) for (let y = 10; y < h; y += 12) g.fillRect(x - 1.5, y, 3, 5); g.strokeStyle = '#8a4a3a'; g.lineWidth = 3; g.strokeRect(12, 2, w - 24, h - 4); },
    rug_fish(g, w, h) { g.clearRect(0, 0, w, h); const cy = h / 2; g.fillStyle = '#f08a5a'; g.beginPath(); g.moveTo(w - 4, 8); g.quadraticCurveTo(w - 40, cy, w - 4, h - 8); g.lineTo(w - 78, cy + 8); g.lineTo(w - 78, cy - 8); g.fill();
      g.beginPath(); g.moveTo(110, 16); g.lineTo(150, 2); g.lineTo(170, 22); g.fill(); g.beginPath(); g.moveTo(120, h - 16); g.lineTo(150, h - 3); g.lineTo(160, h - 22); g.fill();
      g.fillStyle = '#f6a24a'; blob(g, 100, cy, 96, cy - 8); g.fillStyle = '#ffe0b0'; g.beginPath(); g.ellipse(100, cy + 12, 84, cy - 22, 0, 0, PI); g.fill();
      g.strokeStyle = '#e8703a'; g.lineWidth = 3; for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const x = 84 + i * 24 + (j % 2) * 12, y = cy - 22 + j * 16; g.beginPath(); g.arc(x, y, 9, -.9, .9); g.stroke(); }
      g.beginPath(); g.arc(62, cy, 34, -1, 1); g.stroke(); g.fillStyle = '#ffffff'; blob(g, 38, cy - 12, 9, 9); g.fillStyle = '#3a2a20'; blob(g, 36, cy - 12, 4.5, 4.5); g.strokeStyle = '#8a3a30'; g.lineWidth = 3; g.beginPath(); g.arc(22, cy + 6, 12, .2, 1.4); g.stroke();
      g.fillStyle = '#f6c890'; blob(g, w - 30, cy - 22, 5, 5); blob(g, w - 30, cy + 22, 5, 5); },
    net(g, w, h) { g.clearRect(0, 0, w, h); const top = x => 10 + 22 * Math.sin(PI * ((x / w * 2) % 1)), bot = x => h - 30 + 22 * Math.sin(x * .045 + 1) - 14 * Math.abs(x / w - .5);
      g.save(); g.beginPath(); g.moveTo(2, top(2)); for (let x = 2; x <= w - 2; x += 6) g.lineTo(x, top(x)); for (let x = w - 2; x >= 2; x -= 6) g.lineTo(x, bot(x)); g.closePath(); g.clip();
      g.strokeStyle = '#c8a868'; g.lineWidth = 2.6; for (let k = -h; k < w + h; k += 16) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + h, h); g.stroke(); g.beginPath(); g.moveTo(k, 0); g.lineTo(k - h, h); g.stroke(); } g.restore();
      g.strokeStyle = '#a88848'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); for (let x = 2; x <= w - 2; x += 4) g.lineTo(x, top(x)); g.stroke(); g.lineWidth = 3; g.beginPath(); for (let x = 2; x <= w - 2; x += 4) g.lineTo(x, bot(x)); g.stroke(); },
    map(g, w, h) { g.fillStyle = '#ecd8a0'; g.fillRect(0, 0, w, h); for (let i = 0; i < 26; i++) { g.fillStyle = i % 2 ? 'rgba(180,140,80,.14)' : 'rgba(255,245,210,.3)'; blob(g, rnd() * w, rnd() * h, 10 + rnd() * 26, 8 + rnd() * 16, rnd() * 3); }
      g.strokeStyle = 'rgba(120,85,45,.55)'; g.lineWidth = 5; g.strokeRect(2, 2, w - 4, h - 4);
      g.fillStyle = 'rgba(150,180,110,.55)'; g.strokeStyle = '#6a4a2a'; g.lineWidth = 2.5; g.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * TAU, r = 44 * (1 + .2 * Math.sin(a * 3) + .1 * Math.sin(a * 7 + 1)); g.lineTo(w * .48 + Math.cos(a) * r * 1.5, h * .52 + Math.sin(a) * r); } g.closePath(); g.fill(); g.stroke();
      g.strokeStyle = '#6a4a2a'; g.lineWidth = 2; for (const [x, y] of [[w * .4, h * .42], [w * .47, h * .4], [w * .44, h * .34]]) { g.beginPath(); g.moveTo(x - 8, y + 6); g.lineTo(x, y - 6); g.lineTo(x + 8, y + 6); g.stroke(); }
      g.setLineDash([6, 5]); g.strokeStyle = '#8a3a2a'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(w * .22, h * .8); g.quadraticCurveTo(w * .34, h * .5, w * .5, h * .64); g.quadraticCurveTo(w * .62, h * .74, w * .68, h * .46); g.stroke(); g.setLineDash([]);
      g.strokeStyle = '#c8281e'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(w * .68 - 8, h * .42 - 8); g.lineTo(w * .68 + 8, h * .42 + 8); g.moveTo(w * .68 + 8, h * .42 - 8); g.lineTo(w * .68 - 8, h * .42 + 8); g.stroke();
      const cx = w - 34, cy = h - 34; g.strokeStyle = '#6a4a2a'; g.lineWidth = 1.5; g.beginPath(); g.arc(cx, cy, 14, 0, TAU); g.stroke(); g.fillStyle = '#6a4a2a'; g.beginPath(); for (let k = 0; k < 8; k++) { const a = k * PI / 4 - PI / 2, rr = k % 2 ? 4 : 20; g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } g.fill();
      g.strokeStyle = 'rgba(90,120,150,.6)'; g.lineWidth = 1.5; for (const [x, y] of [[26, 30], [50, 44], [w - 60, 26], [30, h - 30], [w * .5, h - 16]]) { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 5, y - 4, x + 10, y); g.quadraticCurveTo(x + 15, y + 4, x + 20, y); g.stroke(); } },
    port(g, w) { g.fillStyle = grad(g, 0, 0, 0, w * .56, ['#7cc4f0', '#c8ecf8', '#fff0cc']); g.fillRect(0, 0, w, w); glowDot(g, w * .68, w * .34, 40, 'rgba(255,252,220,1)', 'rgba(255,240,180,0)');
      g.fillStyle = 'rgba(255,255,255,.9)'; for (const [x, y, r] of [[36, 40, 14], [52, 36, 18], [70, 42, 12], [96, 24, 10]]) blob(g, x, y, r, r * .55);
      g.fillStyle = '#7ab86a'; blob(g, 28, w * .57, 22, 8); g.fillStyle = '#f0dca8'; blob(g, 28, w * .585, 26, 4);
      g.fillStyle = grad(g, 0, w * .57, 0, w, ['#58b8dc', '#3a8ec4', '#2a6aa0']); g.fillRect(0, w * .58, w, w);
      for (let i = 0; i < 18; i++) { g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1.5; const x = rnd() * w, y = w * .62 + rnd() * w * .34; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 5, y - 3, x + 10, y); g.stroke(); }
      g.fillStyle = 'rgba(255,255,255,.22)'; g.beginPath(); g.moveTo(0, w * .3); g.lineTo(w * .3, 0); g.lineTo(w * .46, 0); g.lineTo(0, w * .46); g.fill(); }
  };
  const pic = (name, w, h) => art('pic_' + name, w, h, PIC[name]);

  /* ---------------- tanks ---------------- */
  const DK = '#5a4030', WD = '@wood#8a6a4a', BRASS = '#d9a441', IRON = '#3d3a3c', STONE = '#b9b0a0', STONE2 = '#d2c9b8', CREAM = '#f6ecd6';
  const waterMat = () => new THREE.MeshPhongMaterial({ color: '#5ab0d0', transparent: true, opacity: .32, shininess: 80, depthWrite: false, side: THREE.DoubleSide });
  const subMat = () => lam({ color: '#ffffff', map: subTex('s_sand') });
  const backMat = () => new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide });
  const lampMat = () => lam({ color: '#fff8e8', emissive: '#fff2d0', emissiveIntensity: .9 });
  // adds the four restylable children (each with its own material) and userData.tank
  function tankKids(g, T, gWater, gSub, gBack, gLamp, wy, sy, bp, lp) {
    const sub = mesh(g, gSub, subMat(), 0, sy, 0, 'substrate'); sub.castShadow = false;
    const back = mesh(g, gBack, backMat(), bp[0], bp[1], bp[2], 'backdrop'); back.visible = false;
    mesh(g, gLamp, lampMat(), lp[0], lp[1], lp[2], 'lamp');
    const water = mesh(g, gWater, waterMat(), 0, wy, 0, 'water'); water.renderOrder = 5;
    g.userData.tank = T;
  }
  function rectTank(k, Wf, Df, sh, h) {
    const w = Wf - .2, d = Df - .2, top = sh + h;
    k.b(DK, Wf - .02, .1, Df - .02, 0, .05, 0).b('@wood', Wf - .1, sh - .16, Df - .1, 0, .1 + (sh - .16) / 2, 0).b(DK, Wf - .02, .06, Df - .02, 0, sh - .03, 0);
    const n = Math.max(1, Math.round(Wf / 1.25)), pw = (Wf - .1) / n;
    for (let i = 0; i < n; i++) { const x = -(Wf - .1) / 2 + pw * (i + .5); k.b('@wood#d8b888', pw - .14, sh - .34, .03, x, sh / 2, (Df - .1) / 2 + .012).s(BRASS, .035, x + (i % 2 ? -1 : 1) * (pw / 2 - .16), sh / 2 + .04, (Df - .1) / 2 + .04); }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.b(DK, .06, h, .06, sx * (w / 2 + .01), sh + h / 2, sz * (d / 2 + .01));
    for (const y of [sh + .04, top + .01]) { for (const sz of [-1, 1]) k.b(DK, w + .1, .08, .07, 0, y, sz * (d / 2 + .012)); for (const sx of [-1, 1]) k.b(DK, .07, .08, d + .1, sx * (w / 2 + .012), y, 0); }
    k.b('#4a3a30', w * .6, .07, .3, 0, top + .145, 0); for (const sx of [-1, 1]) k.b('#4a3a30', .05, .12, .3, sx * w * .29, top + .1, 0);
    const T = { w, h, d, y0: sh, round: false, floor: sh + .12 };
    return { fin: g => tankKids(g, Object.assign({}, T), gBox(w, h, d), gBox(w - .02, .12, d - .02), geo('pl' + [w, h], () => new THREE.PlaneGeometry(w - .02, h - .02)), gBox(w * .55, .05, .22), sh + h / 2, sh + .06, [0, sh + h / 2, -d / 2 + .015], [0, top + .085, 0]) };
  }
  function roundTank(k, Df, sh, h, big) {
    const r = Df / 2 - .15, top = sh + h, sg = big ? 36 : 24;
    k.c(DK, r + .13, r + .14, .1, 0, .05, 0, sg).c('@wood', r + .09, r + .09, sh - .16, 0, .1 + (sh - .16) / 2, 0, sg).c(DK, r + .12, r + .12, .06, 0, sh - .03, 0, sg);
    for (let i = 0; i < (big ? 12 : 6); i++) { const a = i / (big ? 12 : 6) * TAU; k.s(BRASS, .04, Math.cos(a) * (r + .1), sh * .5, Math.sin(a) * (r + .1), 1, 1, .6, 0, -a + PI / 2, 0); }
    k.t(DK, r + .02, .05, 0, sh + .04, 0, PI / 2).t(DK, r + .02, .06, 0, top, 0, PI / 2);
    if (big) { k.b(DK, 2 * r + .06, .06, .12, 0, top + .06, 0).b(DK, .12, .06, 2 * r + .06, 0, top + .06, 0).c('#4a3a30', .5, .62, .12, 0, top + .15, 0, 16).s(BRASS, .09, 0, top + .24, 0); }
    else { k.c('@wood', r + .05, r + .08, .12, 0, top + .1, 0, sg).c(DK, .2, .3, .08, 0, top + .2, 0, 12).s(BRASS, .07, 0, top + .28, 0); }
    const T = { w: 2 * r, h, d: 2 * r, y0: sh, round: true, floor: sh + .12 }, lr = big ? .5 : r * .7;
    return { fin: g => tankKids(g, Object.assign({}, T), gCyl(r, r, h, 32), gCyl(r - .01, r - .01, .12, 32), gCyl(r - .02, r - .02, h - .02, 20, true, PI / 2, PI), gCyl(lr, lr, .04, 20), sh + h / 2, sh + .06, [0, sh + h / 2, 0], [0, top + .01, 0]) };
  }

  const DEF = {};
  DEF.t_small = k => rectTank(k, 1.5, 1, .9, 1.0);
  DEF.t_medium = k => rectTank(k, 2.5, 1, .9, 1.2);
  DEF.t_large = k => rectTank(k, 4, 1.5, .8, 1.5);
  DEF.t_wall = k => rectTank(k, 6, 1.5, .7, 2.0);
  DEF.t_tall = k => roundTank(k, 1.5, .5, 2.2, false);
  DEF.t_reef = k => roundTank(k, 4, .5, 2.4, true);
  DEF.t_bowl = k => {
    k.c('@wood', .34, .32, .08, 0, .7, 0, 16).t(DK, .17, .04, 0, .765, 0, PI / 2);
    for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + PI / 2; k.st(WD, 'c', .05, .7, Math.cos(a) * .36, 0, -Math.sin(a) * .36, a, .2, 1, 1, 8, .04); }
    k.t(WD, .2, .02, 0, .34, 0, PI / 2).t('#cfe8f0', .2, .028, 0, 1.51, 0, PI / 2);
    k.c(DK, .025, .03, 1.82, 0, .91, -.45, 6).b(DK, .05, .05, .4, 0, 1.82, -.27).c(DK, .07, .15, .1, 0, 1.79, -.08, 10);
    const T = { w: .6, h: .52, d: .6, y0: .82, round: true, floor: .92 };
    return { fin: g => tankKids(g, Object.assign({}, T), geo('bowl', () => new THREE.SphereGeometry(.42, 22, 14, 0, TAU, .5, PI - .5)), gCyl(.33, .24, .1, 18), gCyl(.3, .3, .4, 14, true, PI / 2, PI), gCyl(.11, .11, .03, 12), 1.14, .87, [0, 1.16, 0], [0, 1.73, -.08]) };
  };
  DEF.t_pond = k => {
    k.c(STONE, 1.44, 1.49, .34, 0, .17, 0, 30, 0, 0, 0, true).t(STONE2, 1.3, .19, 0, .3, 0, PI / 2);
    const cs = ['#a89f90', '#c9c0b0', '#958c7e', '#d6cdbc'];
    for (let i = 0; i < 11; i++) { const a = i / 11 * TAU + .2, r = .11 + rnd() * .05; k.s(cs[i % 4], r, Math.cos(a) * 1.31, .47, Math.sin(a) * 1.31, 1.2, .55, 1, 0, rnd() * 3, 0); }
    k.c(STONE, .08, .1, .44, 0, .7, -1.3, 8).c(STONE2, .15, .12, .05, 0, .945, -1.3, 8).n('#7a6a5a', .2, .14, 0, 1.22, -1.3, 6).s(STONE2, .035, 0, 1.3, -1.3);
    const T = { w: 2.2, h: .41, d: 2.2, y0: .04, round: true, floor: .16 };
    return { fin: g => tankKids(g, Object.assign({}, T), gCyl(1.14, 1.14, .41, 32), gCyl(1.13, 1.13, .12, 32), gCyl(1.12, 1.12, .36, 20, true, PI / 2, PI), gBox(.2, .18, .2), .245, .1, [0, .25, 0], [0, 1.06, -1.3]) };
  };

  /* ---------------- tank ornaments (bottom centre at the origin) ---------------- */
  DEF.o_kelp = k => { const cs = ['#3f9a58', '#58b86a', '#2f8050', '#6ac878'];
    k.s('#8a8272', .1, 0, .02, 0, 1.5, .4, 1.2);
    for (let i = 0; i < 7; i++) { const a = i * 1.05 + .3, R = .04 + (i % 3) * .07, h = .4 + (i * 37 % 5) * .06; k.st('=' + cs[i % 4], 'n', .055, h, Math.cos(a) * R, 0, -Math.sin(a) * R, a, i % 2 ? -.1 : .09, .3, 1.1, 4);
      k.s(cs[(i + 1) % 4], .035, Math.cos(a) * R * 1.3, h * .45, -Math.sin(a) * R * 1.3, .4, 1.6, 1, 0, a, .5); } };
  DEF.o_fern = k => { k.s('#8a8272', .07, 0, .015, 0, 1.3, .4, 1);
    for (let i = -3; i <= 3; i++) { const t = i * .25; k.st(i % 2 ? '=#58b86a' : '=#3f9a58', 'n', .04, .31 - Math.abs(t) * .13, 0, .025, i % 2 ? .02 : -.02, 0, t, 1, .3, 5); } };
  DEF.o_redleaf = k => { k.s('#8a8272', .06, 0, .012, 0, 1.3, .4, 1);
    for (let i = 0; i < 6; i++) { const a = i * TAU / 5, t = i === 5 ? 0 : .46; k.push(0, 0, 0, 0, a, -t).c('#8a3a40', .01, .014, .2, 0, .1, 0, 5).s(i % 2 ? '#d8404a' : '#b82a3c', .1, 0, i === 5 ? .24 : .21, 0, .22, .9, .62).pop(); } };
  DEF.o_grass = k => { k.c('#4f9a4a', .14, .16, .025, 0, .0125, 0, 10);
    for (let i = 0; i < 14; i++) { const a = rnd() * TAU, R = rnd() * .11; k.st(i % 2 ? '=#6ac86a' : '=#58b05a', 'n', .022, .08 + rnd() * .07, Math.cos(a) * R, .02, -Math.sin(a) * R, a, -rnd() * .3, 1, .5, 4); } };
  DEF.o_coral_pink = k => { k.s('#c86a88', .09, 0, .02, 0, 1.2, .4, 1.1).c('#f08aa8', .05, .07, .2, 0, .1, 0, 8);
    for (let i = 0; i < 6; i++) { const a = i * TAU / 5 + .3, t = i === 5 ? 0 : .5 + (i % 2) * .25, L = i === 5 ? .38 : .2 + (i % 3) * .04;
      k.push(0, .15, 0, 0, a, -t).c('#f08aa8', .034, .046, L, 0, L / 2, 0, 7).s('#ffc4d4', .06, 0, L, 0).s('#ffe0e8', .02, .03, L + .04, .02).pop(); } };
  DEF.o_coral_blue = k => { k.s('#3a6aa8', .09, 0, .02, 0, 1.2, .4, 1.1);
    for (let i = 0; i < 5; i++) { const a = i * TAU / 5, t = .22 + (i % 2) * .16;
      k.push(0, .02, 0, 0, a, -t).c('#4a90d8', .028, .045, .36, 0, .18, 0, 7).s('#bfe4ff', .03, 0, .36, 0)
        .push(0, .2, 0, 0, 1.2, -.7).c('#4a90d8', .02, .03, .17, 0, .085, 0, 6).s('#bfe4ff', .024, 0, .17, 0).pop()
        .push(0, .29, 0, 0, -1.5, -.65).c('#5a9ee0', .018, .026, .12, 0, .06, 0, 6).s('#bfe4ff', .022, 0, .12, 0).pop().pop(); }
    k.c('#4a90d8', .03, .045, .5, 0, .25, 0, 7).s('#bfe4ff', .034, 0, .5, 0); };
  DEF.o_braincoral = k => { k.hs('#e8a070', .165, 0, 0, 0, 1, .85, 1);
    for (const z of [-.11, -.055, 0, .055, .11]) { const R = Math.sqrt(.165 * .165 - z * z) + .003; k.g('#c87850', gTor(R, .013, PI), 0, 0, z, 0, 0, 0, 1, .85, 1); k.g('#f4b890', gTor(R * .98, .009, PI), 0, 0, z + .027, 0, 0, 0, 1, .86, 1); } };
  DEF.o_anemone = k => { k.c('#e86a8a', .07, .09, .13, 0, .065, 0, 10).s('#f08aa0', .085, 0, .13, 0, 1, .5, 1);
    for (let i = 0; i < 14; i++) { const inner = i >= 9, a = i * (inner ? TAU / 5 : TAU / 9) + (inner ? .3 : 0), t = inner ? .22 : .62, R = inner ? .02 : .05;
      k.push(Math.cos(a) * R, .14, -Math.sin(a) * R, 0, a, -t).c('#ffb0c0', .012, .02, .15, 0, .075, 0, 6).s('#fff4c0', .023, 0, .155, 0).pop(); } };
  DEF.o_rocks = k => { k.s('#9a9488', .1, -.05, .055, .02, 1.1, .58, 1).s('#b5ad9c', .08, .07, .048, -.04, 1, .62, 1.1).s('#857f74', .06, .04, .036, .09, 1.1, .6, 1).s('#c4bcaa', .066, .0, .13, -.01, 1, .6, 1).s('#6aa85a', .03, -.06, .11, .05, 1.2, .4, 1); };
  DEF.o_arch = k => { k.t('#a8a090', .2, .075, 0, .03, 0, 0, 0, 0, PI).s('#958c7e', .09, -.2, .035, .01, 1, .5, 1.2).s('#b5ad9c', .09, .2, .035, -.01, 1, .5, 1.2)
    .s('#c4bcaa', .05, 0, .3, 0, 1.2, .5, 1.7).s('#6aa85a', .07, -.09, .275, 0, 1.2, .4, 1.15).s('#7ab86a', .05, .15, .2, .02, 1, .5, 1.6).s('#958c7e', .05, .12, .03, .1, 1, .6, 1); };
  DEF.o_driftwood = k => { const B = '@bark#d8b898';
    k.c(B, .045, .07, .5, 0, .125, 0, 8, 0, .3, 1.35).st(B, 'c', .035, .3, -.08, .1, .02, .6, .45, 1, 1, 7, .018).st(B, 'c', .03, .2, .08, .08, -.02, -1, -.65, 1, 1, 7, .015)
      .st(B, 'c', .022, .16, -.16, .16, .05, 2, -.5, 1, 1, 6, .01).s('#c8a888', .05, .02, .1, 0, 1, .8, 1).s('#6aa85a', .04, .12, .11, -.03, 1.2, .4, 1); };
  DEF.o_chest = k => { const Wd = '@wood#b08050';
    k.b(Wd, .26, .13, .17, 0, .065, 0); for (const s of [-1, 1]) k.b(BRASS, .03, .134, .176, s * .09, .066, 0);
    k.s('#f2c14e', .1, 0, .125, .01, 1.15, .42, .7).s('#ffe08a', .02, .05, .165, .03).s('#e84a5a', .022, -.05, .16, .04).b(BRASS, .045, .05, .012, 0, .09, .088);
    k.push(0, .13, -.085, -.5, 0, 0).g('=' + Wd, halfCyl(.085, .26), 0, 0, .085, 0, 0, PI / 2); for (const s of [-1, 1]) k.g('=' + BRASS, halfCyl(.088, .03), s * .09, 0, .085, 0, 0, PI / 2); k.pop();
    k.c('#f2c14e', .024, .024, .008, .1, .004, .13, 8).c('#f2c14e', .024, .024, .008, .13, .004, .09, 8); };
  DEF.o_ship = k => { const H = '@wood#8a6040';
    k.s('#8a8272', .08, -.1, .02, .05, 1.4, .4, 1).push(0, .06, 0, 0, .3, .2);
    k.hs('=' + H, .1, 0, .1, 0, 2.4, 1.1, .9, PI).s('#c8a070', .1, 0, .1, 0, 2.35, .08, .85).b('@wood#9a7050', .1, .06, .12, -.14, .14, 0)
      .c('#6a4a30', .012, .016, .36, .02, .28, 0, 6).c('#6a4a30', .009, .009, .22, .02, .37, 0, 5, PI / 2).b('=#f0e6d0', .006, .17, .1, .026, .275, -.055).b('=#e4d8c0', .006, .1, .08, .026, .31, .06)
      .c('#6a4a30', .008, .012, .12, .22, .14, 0, 5, 0, 0, -1.2).s('#2a2018', .035, .08, .06, .08, 1, 1, .3).b('#d8584a', .06, .03, .005, .05, .45, 0);
    k.pop(); };
  DEF.o_castle = k => { const S = '@sand', S2 = '@sand#f0dcb0', S3 = '@sand#e0c090';
    k.c(S, .27, .29, .06, 0, .03, 0, 14).c(S2, .13, .15, .3, 0, .21, -.02, 12);
    for (let i = 0; i < 6; i++) { const a = i * TAU / 6; k.b(S2, .05, .05, .05, Math.cos(a) * .115, .385, -.02 + Math.sin(a) * .115, 0, -a, 0); }
    for (const s of [-1, 1]) k.c(S2, .075, .085, .24, s * .18, .18, .07, 10).n(S3, .1, .13, s * .18, .365, .07, 10).s('#5a4630', .02, s * .18, .22, .147, 1, 1.5, .3);
    k.s('#5a4630', .05, 0, .1, .127, 1, 1.3, .3).c('#6a4a30', .008, .008, .16, 0, .46, -.02, 5).b('#e8604c', .08, .05, .006, .045, .51, -.02).s('#ffd0d8', .03, .08, .07, .22, 1, .6, 1).s(S3, .05, -.12, .07, .2, 1, .7, 1); };
  DEF.o_helmet = k => { k.c('#c98a3a', .13, .15, .05, 0, .025, 0, 12).s(BRASS, .135, 0, .17, 0).t('#f2c86a', .055, .016, 0, .18, .125).c('#3a5a6a', .05, .05, .012, 0, .18, .128, 12, PI / 2);
    for (const s of [-1, 1]) k.t('#f2c86a', .04, .012, s * .125, .19, 0, 0, PI / 2, 0).c('#3a5a6a', .036, .036, .012, s * .126, .19, 0, 10, 0, 0, PI / 2);
    k.c('#c98a3a', .03, .04, .04, 0, .315, 0, 8); for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + .5; k.s('#f2c86a', .014, Math.cos(a) * .14, .055, Math.sin(a) * .14); } };
  DEF.o_urn = k => { k.push(.03, .095, 0, 0, .4, PI / 2 - .12)
    .s('#c87850', .09, 0, 0, 0, 1, 1.25, 1).c('#c87850', .05, .06, .06, 0, .13, 0, 10).t('#b06840', .055, .014, 0, .165, 0, PI / 2).c('#2a1a14', .042, .042, .006, 0, .168, 0, 10)
    .t('#f0dcb0', .089, .008, 0, 0, 0, PI / 2).t('#f0dcb0', .08, .007, 0, .05, 0, PI / 2).t('#b06840', .03, .01, 0, .1, .075, 0, PI / 2, 0).t('#b06840', .03, .01, 0, .1, -.075, 0, PI / 2, 0).pop();
    k.s('#e8d29c', .04, -.11, .012, .08, 1.2, .35, 1); };
  DEF.o_clam = k => { k.hs('=#c8a8e0', .16, 0, .07, 0, 1, .42, .9, PI).s('#ffd8e8', .15, 0, .068, 0, 1, .12, .88).s('#ffffff', .045, 0, .11, .02).s('#f0f4ff', .014, .015, .13, .045);
    k.push(0, .07, -.13, -.75, 0, 0).hs('=#b898d8', .16, 0, 0, .14, 1, .42, .9); for (let i = -2; i <= 2; i++) k.s('#d8c0ec', .025, i * .055, .012, .14 + Math.sqrt(1 - i * i * .12) * .135, 1, .8, 1); k.pop(); };
  DEF.o_bubbler = k => { k.s('#8a9aa8', .12, 0, .06, 0, 1.15, .55, 1).c('#6a7884', .03, .04, .04, 0, .135, 0, 8).c('#2a3238', .02, .02, .006, 0, .157, 0, 8);
    for (let i = 0; i < 7; i++) { const a = i * .9; k.s('#56646e', .016, Math.cos(a) * .07, .115 - (i % 2) * .02, Math.sin(a) * .07, 1, .5, 1); }
    k.s('#dfe8ee', .02, .1, .03, .06).s('#dfe8ee', .016, -.09, .03, -.07).s('#6aa85a', .03, -.08, .09, .05, 1.2, .4, 1); };
  DEF.o_cave = k => { k.c(CREAM, .2, .22, .28, 0, .14, 0, 14).n('@roof', .29, .3, 0, .43, 0, 14).b(STONE, .06, .14, .06, .12, .5, -.05).b('#958c7e', .08, .025, .08, .12, .575, -.05)
    .s('#3a2a20', .075, 0, .1, .2, 1, 1.25, .25).t('#c8443a', .08, .016, 0, .1, .205, 0, 0, 0, PI).s('#3a2a20', .04, .143, .18, .139, 1, 1, .3, 0, .8, 0).s('#3a2a20', .04, -.143, .18, .139, 1, 1, .3, 0, -.8, 0)
    .s(STONE, .07, 0, .008, .25, 1, .2, .5).s('#f08a6a', .03, -.1, .5, .13, 1, .5, 1).s(BRASS, .012, .04, .1, .222); };
  DEF.o_lighthouse = k => { k.hs('#8a8272', .2, 0, 0, 0, 1.2, .5, 1.1).s('#9a9488', .09, .14, .05, .09, 1, .6, 1)
    .c('#f6f0e0', .1, .115, .15, 0, .14, 0, 12).c('#d8584a', .085, .1, .15, 0, .29, 0, 12).c('#f6f0e0', .07, .085, .12, 0, .425, 0, 12).c(IRON, .11, .11, .025, 0, .495, 0, 12)
    .c('*#ffe890', .055, .055, .08, 0, .548, 0, 10).n('#d8584a', .085, .09, 0, .633, 0, 10).s(BRASS, .015, 0, .68, 0).s('#3a2a20', .03, 0, .12, .108, 1, 1.5, .3).s('#3a2a20', .016, 0, .3, .092, 1, 1.4, .3);
    return { glow: ['#ffcf60', .9] }; };
  DEF.o_anchor = k => { const I = '#4a4a52';
    k.s('#8a8272', .07, .1, .02, .06, 1.3, .4, 1).push(0, .02, 0, 0, .4, .26)
      .c(I, .022, .028, .44, 0, .25, 0, 8).t(I, .045, .014, 0, .51, 0).c('#6a4a30', .02, .02, .26, 0, .41, 0, 8, PI / 2).t(I, .15, .024, 0, .19, 0, 0, 0, PI, PI).s(I, .035, 0, .04, 0);
    for (const s of [-1, 1]) k.g('#5a5a62', gCyl(0, .05, .1, 4), s * .15, .22, 0, 0, 0, 0, 1, 1, .5);
    k.s('#dfe8ee', .014, .02, .3, .02).pop(); };
  DEF.o_stonehead = k => { const D = '#5a5448';
    k.b('#8f8878', .34, .06, .3, 0, .03, 0).s('#a8a090', .17, 0, .345, 0, 1, 1.72, .9).b('#9a9282', .3, .05, .1, 0, .435, .115).b('#b0a898', .06, .2, .07, 0, .33, .155, -.12)
      .b(D, .09, .012, .02, 0, .2, .14);
    for (const s of [-1, 1]) k.t(D, .035, .008, s * .085, .395, .135, 0, 0, PI, PI).b('#9a9282', .03, .17, .07, s * .168, .33, 0);
    k.s('#6aa85a', .08, -.06, .61, 0, 1.2, .4, 1).s('#7ab86a', .05, .12, .08, .11, 1.2, .5, 1).s('#6aa85a', .04, .1, .52, .06, 1.2, .5, 1); };
  DEF.o_star = k => { k.hs('#8a8272', .13, 0, 0, 0, 1.2, .5, 1.1).g('*#ffe070', STAR(), 0, .2, 0, -.25, .3, .2, .125)
    .s('*#fff8d0', .014, .12, .3, .05).s('*#fff8d0', .012, -.13, .22, .06).s('*#fff8d0', .01, .05, .06, .14);
    return { glow: ['#ffc830', .8] }; };
  DEF.o_crystal = k => { k.hs('#5a5468', .14, 0, 0, 0, 1.1, .42, 1);
    for (const [x, z, h, r, ry, t, c] of [[0, 0, .3, .05, 0, 0, '#8ae8ff'], [-.06, .03, .2, .04, 0, .42, '#c8a0ff'], [.06, -.02, .22, .04, 0, -.4, '#a0f0e0'], [.02, .06, .15, .035, PI / 2, .4, '#8ae8ff'], [-.02, -.06, .17, .035, PI / 2, -.4, '#c8a0ff']])
      k.st('*' + c, 'c', r, h * .8, x, .02, z, ry, t, 1, 1, 6, r * .8).st('*' + c, 'n', r * .8, h * .2, x - Math.sin(t) * Math.cos(ry) * h * .8, .02 + Math.cos(t) * h * .8, z + Math.sin(t) * Math.sin(ry) * h * .8, ry, t, 1, 1, 6);
    return { glow: ['#58c8ff', .7] }; };
  DEF.o_goldfish = k => { k.b('#4a4652', .2, .05, .14, 0, .025, 0).b('#5a5662', .15, .04, .1, 0, .07, 0).c(BRASS, .012, .012, .07, 0, .12, 0, 6)
    .s('*#f6c840', .07, .01, .21, 0, 1.5, 1.05, .7).g('*#f0b030', gCyl(0, .06, .08, 4), -.125, .21, 0, 0, 0, -PI / 2, 1, 1, .35).g('*#f0b030', gCyl(0, .035, .06, 4), 0, .295, 0, 0, 0, .5, 1, 1, .3)
    .s('#2a1a14', .012, .075, .225, .034).s('#2a1a14', .012, .075, .225, -.034);
    return { glow: ['#e8a020', .55] }; };

  /* ---------------- furniture (floor centre of the footprint at the origin) ---------------- */
  const rug = (name, tw, th, make, o) => () => ({ fin: g => { const m = mesh(g, make(), mapMat('rug_' + name, pic('rug_' + name, tw, th), o), 0, .02, 0); m.rotation.x = -PI / 2; m.receiveShadow = true; } });
  DEF.f_rug_round = rug('round', 256, 256, () => geo('rugc', () => new THREE.CircleGeometry(1.22, 32)));
  DEF.f_rug_stripe = rug('stripe', 256, 128, () => geo('rugs', () => new THREE.PlaneGeometry(2.94, 1.4)), { alphaTest: .5 });
  DEF.f_rug_fish = rug('fish', 256, 128, () => geo('rugf', () => new THREE.PlaneGeometry(2.94, 1.44)), { alphaTest: .5 });
  DEF.f_plant_palm = k => { k.c('#c8643a', .3, .22, .42, 0, .21, 0, 14).t('#d87a4a', .3, .04, 0, .42, 0, PI / 2).c('#5a4030', .27, .27, .02, 0, .435, 0, 12);
    k.push(0, .42, 0, 0, 0, .06).c('@bark', .07, .1, .7, 0, .35, 0, 8).push(0, .68, 0, 0, 0, -.12).c('@bark', .055, .07, .65, 0, .32, 0, 8).s('#7a5434', .06, .05, .6, .04).s('#6a4628', .055, -.04, .58, -.04);
    for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + .2, t = 1.0 + (i % 2) * .32; k.push(0, .64, 0, 0, a, -t).g(i % 2 ? '=#4fa858' : '=#62bc66', gCyl(0, .13, .46, 5), 0, .23, 0, 0, 0, 0, .25, 1, 1).pop(); }
    k.g('=#62bc66', gCyl(0, .1, .36, 5), 0, .8, 0, 0, .5, .12, .25, 1, 1).pop().pop(); };
  DEF.f_plant_fern = k => { k.b(WD, .7, .06, .6, 0, .03, -.08).c(WD, .045, .055, 2.0, 0, 1.03, -.32, 8).b(WD, .06, .06, .42, 0, 2.0, -.13).b(WD, .04, .34, .04, 0, 1.86, -.21, -.8).s(BRASS, .03, 0, 1.96, .05)
    .c('#e8d8b0', .012, .012, .34, 0, 1.8, .05, 5).hs('=#c8643a', .2, 0, 1.62, .05, 1, .9, 1, PI).t('#d87a4a', .2, .025, 0, 1.62, .05, PI / 2).c('#5a4030', .19, .19, .02, 0, 1.61, .05, 12);
    for (let i = 0; i < 13; i++) { const up = i >= 9, a = i * (up ? TAU / 4 : TAU / 9) + (up ? .4 : 0), t = up ? .5 : 1.25 + (i % 3) * .32, L = up ? .26 : .3 + (i % 2) * .08;
      k.push(0, 1.62, .05, 0, a, -t).g(i % 2 ? '=#58b060' : '=#6cc470', gCyl(0, .075, L, 5), 0, L / 2, 0, 0, 0, 0, .3, 1, 1).pop(); } };
  DEF.f_lamp = k => { k.c(IRON, .3, .34, .06, 0, .03, 0, 16).c(IRON, .035, .035, 1.75, 0, .9, 0, 8).c('@wood', .3, .3, .05, 0, .85, 0, 16)
    .b('#c8443a', .26, .05, .19, .04, .9, .03, 0, .4, 0).b('#f6f0e0', .245, .034, .18, .045, .9, .033, 0, .4, 0).b('#3f6fb0', .2, .04, .15, .03, .945, .02, 0, -.3, 0)
    .c('=*#ffe0a0', .2, .38, .42, 0, 1.92, 0, 16, 0, 0, 0, true).s('*#fff4d0', .09, 0, 1.85, 0).s(BRASS, .04, 0, 2.15, 0).c(BRASS, .006, .006, .22, .12, 1.62, .1, 4).s(BRASS, .02, .12, 1.5, .1);
    return { glow: ['#ffb050', .7] }; };
  DEF.f_lantern = k => { k.c(WD, .17, .2, .05, 0, .025, 0, 10).s('*#ffe8b8', .2, 0, .33, 0, 1, 1.25, 1).t('#8a5a3a', .2, .012, 0, .33, 0, PI / 2).t('#8a5a3a', .167, .012, 0, .47, 0, PI / 2).t('#8a5a3a', .167, .012, 0, .19, 0, PI / 2)
    .c(WD, .1, .13, .05, 0, .59, 0, 10).t(IRON, .09, .012, 0, .61, 0, 0, 0, 0, PI);
    return { glow: ['#ffa840', .75] }; };
  DEF.f_armchair = k => { const A = '#5f9a8c', A2 = '#4f877a';
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.c(WD, .06, .045, .12, sx * .52, .06, sz * .5, 8);
    k.b(A2, 1.3, .38, 1.2, 0, .31, 0).s(A, .5, 0, .55, .12, 1.0, .26, .95).b(A2, 1.3, .9, .3, 0, .95, -.5).c(A2, .15, .15, 1.3, 0, 1.4, -.5, 12, 0, 0, PI / 2).s(A, .5, 0, 1.02, -.34, 1.0, .78, .25);
    for (const s of [-1, 1]) k.b(A2, .26, .5, 1.0, s * .57, .62, .05).c(A, .17, .17, 1.04, s * .57, .88, .05, 12, PI / 2).s('#f6e6b4', .03, s * .57, .88, .575);
    k.s('#f6e6b4', .22, .16, .82, -.08, 1, .9, .5, .35, .4, 0).s('#e8604c', .03, .2, .84, .02).b('#f0a83a', .5, .03, .7, -.57, 1.055, .05); };
  DEF.f_stool = k => { k.c('@wood', .36, .33, .14, 0, .68, 0, 12).t('#8a6a4a', .22, .012, 0, .748, 0, PI / 2).t('#8a6a4a', .1, .012, 0, .748, 0, PI / 2);
    for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + .5; k.st('@bark', 'c', .06, .66, Math.cos(a) * .36, 0, -Math.sin(a) * .36, a, .24, 1, 1, 8, .045); }
    k.t(WD, .24, .022, 0, .3, 0, PI / 2); };
  DEF.f_table = k => { k.c(WD, .4, .46, .07, 0, .035, 0, 16).c(WD, .09, .14, .85, 0, .49, 0, 10).s(WD, .16, 0, .5, 0, 1, .7, 1).c('@wood', .7, .68, .08, 0, .95, 0, 24).c(CREAM, .36, .36, .012, 0, .996, 0, 16);
    k.s('#6fa8d8', .17, -.05, 1.13, 0, 1, .85, 1).t('#f6f0e0', .169, .014, -.05, 1.13, 0, PI / 2).s('#5a90c0', .1, -.05, 1.26, 0, 1, .35, 1).s('#f6c840', .03, -.05, 1.31, 0)
      .st('#6fa8d8', 'c', .035, .2, .08, 1.1, 0, 0, -.9, 1, 1, 8, .02).t('#5a90c0', .08, .02, -.22, 1.14, 0);
    for (const [x, z] of [[.34, .32], [-.22, -.42]]) k.c('#f6f0e0', .11, .08, .015, x, 1.007, z, 12).c('#f6f0e0', .07, .05, .08, x, 1.055, z, 10).c('#b8703a', .06, .06, .006, x, 1.097, z, 10).t('#f6f0e0', .03, .01, x + .08, 1.055, z);
    k.c('#f6f0e0', .13, .1, .015, -.36, 1.007, .3, 12).s('#d8a060', .045, -.38, 1.03, .28, 1, .4, 1).s('#c89050', .045, -.33, 1.03, .33, 1, .4, 1); };
  DEF.f_bookshelf = k => { const cols = ['#c8443a', '#3f6fb0', '#4a8a4a', '#f0a83a', '#8a5aa8', '#2f7f8a', '#e8c070', '#d9822e', '#6a4a3a', '#e88aa0'];
    for (const s of [-1, 1]) k.b('@wood', .08, 2.5, .7, s * .91, 1.25, 0); k.b(WD, 1.86, 2.5, .05, 0, 1.25, -.32).b(WD, 2.0, .08, .78, 0, 2.54, 0);
    for (const y of [.1, .7, 1.3, 1.9]) k.b('@wood', 1.78, .07, .66, 0, y, 0);
    [.1, .7, 1.3, 1.9].forEach((y, r) => { let x = -.84; const stop = r === 1 ? .3 : .82;
      while (x < stop) { const w = .07 + rnd() * .07, h = .34 + rnd() * .15, c = pick(cols); if (x + w > stop) break;
        if (rnd() < .12 && x + w + .12 < stop) { k.b(c, w, h, .42, x + w / 2 + .07, y + .035 + h / 2 - .01, 0, 0, 0, -.3); x += w + .16; continue; }
        k.b(c, w, h, .42, x + w / 2, y + .035 + h / 2, rnd() * .05); if (rnd() < .6) k.b(CREAM, w + .004, .035, .02, x + w / 2, y + .035 + h * .75, .22); x += w + .008; }
      if (r === 1) { k.b('#3f6fb0', .4, .07, .3, .58, y + .07, .05).b('#f0a83a', .36, .06, .28, .6, y + .135, .05, 0, .15, 0).s('#ffd0d8', .09, .6, y + .22, .05, 1, .7, 1); } });
    k.s('#6ac8b8', .13, .62, 2.7, 0).t('#d8c090', .08, .02, .62, 2.6, 0, PI / 2).c('#c8643a', .1, .08, .14, -.6, 2.65, 0, 10).s('#58b060', .12, -.6, 2.78, 0, 1, .7, 1); };
  DEF.f_bed = k => { const Q = ['#d8584a', '#f6e6b4', '#4f9a8c', '#f0a83a', '#3f6fb0', '#e88aa0', '#8fc878', '#f6f0e0'];
    k.b('@wood', 2.3, .42, 3.2, 0, .29, 0).b('@wood', 2.4, 1.4, .16, 0, .7, -1.62).b(WD, 2.44, .1, .2, 0, 1.42, -1.62).b('@wood', 2.4, .72, .14, 0, .36, 1.63).b(WD, 2.44, .08, .18, 0, .74, 1.63);
    for (const s of [-1, 1]) { k.s(WD, .12, s * 1.13, 1.54, -1.62).s(WD, .1, s * 1.13, .84, 1.63); for (const z of [-1.5, 1.5]) k.c(WD, .07, .06, .1, s * 1.05, .05, z, 8); }
    k.b('#f6f0e0', 2.2, .26, 3.05, 0, .62, 0).b('#fffaf0', 2.26, .13, .34, 0, .79, -.5).b('#c8483c', 2.28, .2, 2.0, 0, .74, .52);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) k.b(Q[(i * 3 + j * 5 + (i * j) % 3) % 8], .53, .03, .46, -.84 + i * .56, .845, -.22 + j * .49);
    for (const s of [-1, 1]) k.s('#ffffff', .5, s * .55, .82, -1.1, 1, .26, .62); k.s('#f0a83a', .2, 0, .9, -.8, 1, .5, .8, .3, 0, 0); };
  DEF.f_stove = k => { for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + PI / 2; k.st(IRON, 'c', .045, .36, Math.cos(a) * .32, 0, -Math.sin(a) * .32, a, .28, 1, 1, 6, .035); }
    k.s(IRON, .36, 0, .62, 0, 1, 1.05, 1).t('#55504e', .362, .03, 0, .62, 0, PI / 2).c('#4a4644', .26, .3, .08, 0, .98, 0, 14).c('#4a4644', .09, .09, 1.5, 0, 1.75, -.16, 10).c('#55504e', .11, .11, .06, 0, 1.6, -.16, 10).n(IRON, .16, .12, 0, 2.56, -.16, 10)
      .t('#6a6462', .15, .03, 0, .6, .34).c('*#ffb050', .135, .135, .02, 0, .6, .348, 12, PI / 2).s(BRASS, .03, .19, .6, .35);
    for (const x of [-.06, 0, .06]) k.b(IRON, .018, .25, .02, x, .6, .366);
    k.s('#c8443a', .11, .06, 1.1, .08, 1, .8, 1).st('#c8443a', 'c', .025, .12, .14, 1.08, .08, 0, -.8, 1, 1, 6, .015).t(IRON, .07, .01, .06, 1.17, .08, 0, 0, 0, PI).s(BRASS, .02, .06, 1.2, .08);
    return { glow: ['#ff7a20', .9] }; };
  function crate(k, x, y, z, s, ry, tint) { k.push(x, y, z, 0, ry, 0).b('@wood' + tint, s, s, s, 0, s / 2, 0).b(DK, s + .03, .07, s + .03, 0, .035, 0).b(DK, s + .03, .07, s + .03, 0, s - .035, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.b(DK, .07, s, .07, sx * (s / 2 - .02), s / 2, sz * (s / 2 - .02)); k.b(DK, .06, s * 1.1, .02, 0, s / 2, s / 2 + .008, 0, 0, .78).pop(); }
  DEF.f_crates = k => { crate(k, -.37, 0, -.05, .66, 0, '#d8b080'); crate(k, .38, 0, .05, .56, .15, '#c8a070'); crate(k, -.3, .66, -.05, .48, .35, '#e0c090');
    k.s('#6ac8b8', .15, .38, .7, .05).t('#d8c090', .1, .02, .38, .59, .05, PI / 2).t('#d8c090', .152, .012, .38, .7, .05).t('#d8c090', .152, .012, .38, .7, .05, 0, PI / 2, 0); };
  DEF.f_barrel = k => { k.c('@wood', .4, .34, .5, 0, .25, 0, 14).c('@wood', .34, .4, .5, 0, .75, 0, 14).t(IRON, .355, .022, 0, .12, 0, PI / 2).t(IRON, .405, .022, 0, .5, 0, PI / 2).t(IRON, .355, .022, 0, .88, 0, PI / 2)
    .c('#6ec6e0', .3, .3, .01, 0, 1.004, 0, 14).s('#6ab85a', .06, .1, 1.012, .05, 1, .08, .6, 0, .5, 0).c(WD, .015, .015, .5, .14, 1.12, -.1, 6, 0, .3, -.7).s(WD, .05, -.02, 1.0, -.14, 1, .6, 1)
    .c(BRASS, .03, .03, .1, 0, .3, .41, 8, PI / 2).b(BRASS, .1, .02, .02, 0, .34, .45); };
  DEF.f_wheel = k => { const Wc = '@wood#c89868';
    k.b(WD, 1.0, .08, .46, 0, .04, 0).b('@wood', .16, 1.24, .14, 0, .7, -.08).b(WD, .24, .06, .2, 0, .11, -.08).t(Wc, .48, .055, 0, 1.3, .08).t(WD, .16, .04, 0, 1.3, .08);
    for (let i = 0; i < 4; i++) k.c(Wc, .03, .03, 1.36, 0, 1.3, .08, 6, 0, 0, i * PI / 4);
    for (let i = 0; i < 8; i++) { const a = i * PI / 4; k.s(WD, .045, Math.sin(a) * .68, 1.3 + Math.cos(a) * .68, .08, 1, 1, 1); }
    k.c(BRASS, .08, .08, .14, 0, 1.3, .08, 10, PI / 2).s('#f2d078', .04, 0, 1.3, .16, 1, 1, .5); };
  DEF.f_pedestal = k => { k.b(STONE, .8, .12, .8, 0, .06, 0).b('#c9c0b0', .66, .08, .66, 0, .16, 0).c(STONE2, .24, .28, .66, 0, .53, 0, 12).b('#c9c0b0', .62, .08, .62, 0, .9, 0).b(STONE, .72, .08, .72, 0, .98, 0)
    .s('#a83a4a', .27, 0, 1.045, 0, 1, .28, 1).b(BRASS, .3, .07, .012, 0, .16, .334);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.s('#f2c14e', .035, sx * .2, 1.05, sz * .2);
    return { show: { x: 0, y: 1.12, z: 0, s: .5 } }; };
  DEF.f_terrarium = k => { const G = '#3d5a48';
    k.b('@wood', .84, .07, .84, 0, .765, 0).b(WD, .7, .04, .7, 0, .25, 0); for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.b(WD, .08, .73, .08, sx * .34, .365, sz * .34).b(G, .04, .54, .04, sx * .34, 1.12, sz * .28);
    k.b('#4a7a5a', .74, .06, .62, 0, .83, 0).b('#6a4a30', .66, .06, .54, 0, .87, 0).s('#6aa85a', .18, -.16, .9, .06, 1, .3, 1).s('#7ab86a', .1, .2, .9, -.12, 1, .4, 1)
      .st('@bark', 'c', .025, .36, -.2, .9, -.1, .5, -.5, 1, 1, 6, .012).s('#58b060', .07, -.02, 1.2, -.2, 1, .3, .6).s('#a89f90', .06, .22, .92, .14, 1, .6, 1)
      .b(G, .76, .05, .64, 0, 1.41, 0).t(BRASS, .06, .015, 0, 1.43, 0, 0, 0, 0, PI);
    return { show: { x: .06, y: .92, z: .06, s: .3 }, fin: g => { const m = mesh(g, gBox(.68, .52, .56), glassMat(), 0, 1.13, 0); m.renderOrder = 5; } }; };
  DEF.f_bench = k => { for (const sx of [-1, 1]) { for (const sz of [-1, 1]) k.c('@bark', .09, .1, .5, sx * .8, .25, sz * .28, 8); k.b(WD, .09, .72, .09, sx * .8, .9, -.38).t('#e8d8b0', .1, .02, sx * .8, .36, .28, PI / 2).t('#e8d8b0', .1, .02, sx * .8, .32, .28, PI / 2); }
    for (const z of [-.26, 0, .26]) k.b('@wood', 1.9, .08, .24, 0, .54, z); for (const y of [.85, 1.12]) k.b('@wood', 1.9, .2, .06, 0, y, -.36);
    k.b('#c8443a', .62, .08, .52, -.5, .62, .0).b('#f6e6b4', .62, .085, .08, -.5, .62, .1).b('#f6e6b4', .62, .085, .08, -.5, .62, -.1)
      .c('#9aa8b0', .14, .1, .22, .58, .69, .04, 10).t('#7a8890', .14, .012, .58, .8, .04, PI / 2).t('#7a8890', .12, .01, .58, .8, .04, 0, 0, 0, PI); };
  DEF.f_rodrack = k => { for (const s of [-1, 1]) k.b(WD, .1, .08, .46, s * .6, .04, 0).b('@wood', .09, 1.5, .09, s * .6, .8, -.1); k.b('@wood', 1.3, .1, .2, 0, .25, .02).b('@wood', 1.3, .08, .12, 0, 1.4, -.1);
    [['#8a5a3a', -.36], ['#3f6fb0', 0], ['#4a8a4a', .36]].forEach(([c, x], i) => { k.push(x, .3, .08, -.085, 0, 0).c(c, .012, .022, 2.05 - i * .15, 0, (2.05 - i * .15) / 2, 0, 6).c('#c8a070', .035, .035, .32, 0, .16, 0, 8).c(BRASS, .06, .06, .04, .05, .42, 0, 8, 0, 0, PI / 2).s(IRON, .02, .1, .42, 0).pop(); });
    k.c('#f6f0e0', .006, .006, .2, -.18, 1.26, -.02, 4).s('#e8504a', .06, -.18, 1.12, -.02).s('#f6f0e0', .061, -.18, 1.1, -.02, 1, .6, 1).b('#4a8a4a', .3, .14, .16, .42, .37, .02).b(BRASS, .06, .03, .02, .42, .4, .105); };
  DEF.f_globe = k => { k.c(WD, .3, .36, .08, 0, .04, 0, 14).c(WD, .05, .08, .72, 0, .44, 0, 8).s(WD, .09, 0, .45, 0, 1, 1.3, 1).t(BRASS, .39, .022, 0, 1.2, 0, 0, 0, PI + .4, PI).s(BRASS, .05, 0, .82, 0);
    k.push(0, 1.2, 0, 0, 0, -.4).s('#4f9ad0', .33, 0, 0, 0).c(BRASS, .015, .015, .82, 0, 0, 0, 6).s(BRASS, .035, 0, .41, 0);
    for (let i = 0; i < 9; i++) { const u = rnd() * 2 - 1, a = rnd() * TAU, q = Math.sqrt(1 - u * u * .8), r = .06 + rnd() * .06, R = .33 - r * .62;
      k.s(i % 3 ? '#7ab86a' : '#8fc878', r, Math.cos(a) * q * R, u * .9 * R, Math.sin(a) * q * R).s('#f0dca8', r * .7, Math.cos(a + .25) * q * (.33 - r * .5), u * .9 * (.33 - r * .5), Math.sin(a + .25) * q * (.33 - r * .5)); }
    k.pop(); };
  DEF.f_telescope = k => { const L = '@wood#8a6a4a';
    for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + PI / 2; k.st(L, 'c', .035, 1.23, Math.cos(a) * .42, 0, -Math.sin(a) * .42, a, .35, 1, 1, 6, .03); }
    k.s(BRASS, .08, 0, 1.17, 0).c(BRASS, .03, .03, .14, 0, 1.26, 0, 6).t(BRASS, .24, .012, 0, .62, 0, PI / 2);
    k.push(0, 1.36, 0, .87, 0, 0).c('#2f4f8a', .085, .07, .8, 0, 0, 0, 12).c(BRASS, .09, .09, .05, 0, .38, 0, 12).c(BRASS, .08, .08, .04, 0, -.1, 0, 12).c(BRASS, .04, .05, .18, 0, -.48, 0, 8).c('#bfe8ff', .075, .075, .012, 0, .406, 0, 12)
      .c(BRASS, .02, .02, .3, .1, .05, 0, 6).g('#f6c840', STAR(), -.083, .15, 0, 0, -PI / 2, 0, .035).g('#f6c840', STAR(), -.08, -.02, 0, 0, -PI / 2, .5, .022).pop(); };
  DEF.f_fountain = k => { const Wc = '#7fd0e8';
    k.c('#c9c0b0', .95, .98, .38, 0, .19, 0, 28).t(STONE2, .92, .07, 0, .4, 0, PI / 2).c(Wc, .86, .86, .02, 0, .386, 0, 24).c(STONE2, .1, .16, .75, 0, .75, 0, 10).c(STONE, .2, .24, .1, 0, .44, 0, 10)
      .hs('=#f4c8c0', .5, 0, 1.0, 0, 1, .45, 1, PI).c(Wc, .46, .46, .012, 0, .97, 0, 18).c(STONE2, .06, .09, .4, 0, 1.2, 0, 8).hs('=#f8d8d0', .22, 0, 1.44, 0, 1, .5, 1, PI).c(Wc, .19, .19, .012, 0, 1.42, 0, 12).s('#ffffff', .08, 0, 1.5, 0);
    for (let i = 0; i < 12; i++) { const a = i * TAU / 12; k.s('#ffe4dc', .07, Math.cos(a) * .5, 1.0, Math.sin(a) * .5, 1, .6, 1); }
    for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + .4; k.c('#c8eef8', .018, .03, .6, Math.cos(a) * .47, .69, Math.sin(a) * .47, 5).t('#e8f8fc', .07, .012, Math.cos(a) * .47, .4, Math.sin(a) * .47, PI / 2); }
    k.n('#f6e6b4', .07, .16, .7, .5, .58, 6, 0, .4, -1.2).s('#ffd0d8', .07, -.75, .49, .5, 1, .5, .9).g('#f08a6a', STAR(), -.2, .48, -.88, -PI / 2, 0, .4, .09); };
  function trophyStand(k, metal) { k.b(WD, .7, .08, .7, 0, .04, 0).b('@wood', .5, .66, .5, 0, .41, 0).b(WD, .66, .08, .66, 0, .78, 0).b(metal, .28, .1, .012, 0, .45, .256); }
  function cup(k, M, M2) { trophyStand(k, M);
    k.c(M, .16, .2, .06, 0, .85, 0, 12).c(M, .04, .05, .18, 0, .97, 0, 8).s(M2, .06, 0, 1.0, 0).c(M, .25, .1, .34, 0, 1.25, 0, 16).t(M2, .25, .022, 0, 1.42, 0, PI / 2).c('#3a2a20', .22, .22, .008, 0, 1.422, 0, 14);
    for (const s of [-1, 1]) k.t(M2, .1, .024, s * .28, 1.27, 0);
    k.s(M2, .1, 0, 1.56, 0, 1.3, .7, .45).g(M2, gCyl(0, .07, .1, 4), -.17, 1.56, 0, 0, 0, -PI / 2, 1, 1, .35).c(M, .012, .012, .1, 0, 1.47, 0, 5); }
  DEF.f_trophy_gold = k => cup(k, '#f2c14e', '#ffe08a');
  DEF.f_trophy_silver = k => cup(k, '#c4ccd4', '#eef2f6');
  DEF.f_trophy_bronze = k => { const Bz = '#c9803f', R = '#3f6fb0'; trophyStand(k, Bz);
    k.c(IRON, .14, .17, .05, 0, .845, 0, 10).c(IRON, .02, .02, .6, 0, 1.15, -.05, 6);
    for (let i = 0; i < 10; i++) { const a = i * TAU / 10; k.s(R, .075, Math.cos(a) * .2, 1.45 + Math.sin(a) * .2, 0, 1, 1, .4); }
    k.c(Bz, .2, .2, .06, 0, 1.45, 0, 16, PI / 2).c(CREAM, .13, .13, .07, 0, 1.45, 0, 14, PI / 2).g(Bz, STAR(), 0, 1.45, .04, 0, 0, 0, .085)
      .b(R, .11, .36, .02, -.09, 1.12, .01, 0, 0, -.22).b(R, .11, .36, .02, .09, 1.12, .01, 0, 0, .22).b('#5a8fc8', .11, .3, .02, 0, 1.14, .0); };
  DEF.f_statue_fish = k => { const B = '#c98a3a', B2 = '#e0a850';
    k.b(STONE, 1.3, .14, 1.3, 0, .07, 0).b('#c9c0b0', 1.05, .4, 1.05, 0, .34, 0).b(STONE, 1.15, .08, 1.15, 0, .58, 0).b('#f2c14e', .5, .16, .012, 0, .34, .53);
    for (let i = 0; i < 8; i++) { const a = i * TAU / 8; k.st(i % 2 ? '#bfe8f4' : '#9ad8e8', 'n', .1, .3 + (i % 3) * .08, Math.cos(a) * .26 + .1, .62, -Math.sin(a) * .26, a, -.3); }
    k.c('#9ad8e8', .14, .24, .5, .12, .87, 0, 8);
    k.push(-.08, 1.55, 0, 0, 0, .5).s(B, .3, 0, 0, 0, .7, 1.5, .5).s(B2, .27, -.05, -.02, 0, .6, 1.35, .46).s(B2, .07, 0, .44, 0, 1.1, .6, 1);
    for (const s of [-1, 1]) k.s('#3a2a20', .04, -.04, .28, s * .125).g(B2, gCyl(0, .08, .22, 4), -.06, .06, s * .17, s * 1.9, 0, 0, 1, 1, .3).g(B2, gCyl(0, .15, .32, 4), s * .1, -.58, 0, 0, 0, PI + s * .45, 1, 1, .3);
    k.g(B2, gCyl(0, .13, .26, 4), .24, .02, 0, 0, 0, -1.25, 1, 1, .3).pop(); };
  DEF.f_chest_big = k => { const D = '@wood#9a6a40';
    k.b(DK, 1.36, .06, .82, 0, .03, 0).b(D, 1.3, .58, .76, 0, .33, 0).b(BRASS, .16, .2, .03, 0, .5, .392).s('#3a2a20', .025, 0, .48, .41, 1, 1.5, .4);
    for (const s of [-1, 1]) k.b(BRASS, .09, .6, .8, s * .45, .33, 0);
    k.s('#f2c14e', .5, 0, .6, 0, 1.15, .3, .62).s('#e84a5a', .06, .2, .73, .1).s('#4ac8e8', .05, -.25, .71, .15).s('#8ae89a', .045, -.02, .75, -.05).c('#ffe08a', .06, .06, .012, .38, .7, .05, 10, .4).c('#ffe08a', .06, .06, .012, -.42, .69, -.05, 10, -.3);
    for (let i = 0; i < 6; i++) k.s('#fff8f0', .028, -.1 + i * .045, .74 - Math.abs(i - 2.5) * .012, .22);
    k.push(0, .62, -.38, -.55, 0, 0).g('=' + D, halfCyl(.38, 1.3), 0, 0, .38, 0, 0, PI / 2); for (const s of [-1, 1]) k.g('=' + BRASS, halfCyl(.39, .09), s * .45, 0, .38, 0, 0, PI / 2); k.pop();
    k.c('#f2c14e', .05, .05, .012, .3, .066, .44, 10).c('#f2c14e', .05, .05, .012, .4, .066, .45, 10); };
  DEF.f_museum_bust = k => { const V = '#6fa898', V2 = '#8fc0b0';
    k.b(STONE, .7, .1, .7, 0, .05, 0).b(STONE2, .52, .7, .52, 0, .45, 0).b(STONE, .62, .08, .62, 0, .84, 0).b(BRASS, .3, .12, .012, 0, .5, .266).c(V, .2, .22, .04, 0, .9, 0, 12);
    for (const s of [-1, 1]) k.c(V, .015, .015, .28, s * .04, 1.06, 0, 5).s(V2, .14, s * .1, 1.3, -.05, .3, .8, 1.1).s('#2a1a14', .015, s * .06, 1.89, .15).t(BRASS, .03, .006, s * .045, 1.885, .185);
    k.s(V, .16, 0, 1.3, -.02, .8, .95, 1.15, -.4).g(V2, gCyl(0, .06, .18, 4), 0, 1.2, -.22, -2.2, 0, 0, 1, 1, .5)
      .st(V, 'c', .045, .27, 0, 1.4, .08, PI / 2, .5, 1, 1, 8, .04).st(V, 'c', .04, .26, 0, 1.62, .2, PI / 2, -.45, 1, 1, 8, .035).s(V, .075, 0, 1.87, .11, 1, .9, 1.15)
      .g(BRASS, gCyl(0, .03, .26, 6), 0, 1.85, .3, PI / 2 + .15, 0, 0).g(V2, gCyl(0, .02, .16, 4), 0, 1.93, .02, -1.9, 0, 0); };

  /* ---- gift sets from the islanders: Pip's Lily Pond, Marigold's Sunny Garden, Tuck's Old Mariner ---- */
  const REED = '#6aa858', REED2 = '#8fc070', CATT = '#7a4a2a', ROPE = '#e0c890', NAVY = '#2f4a78', NAVY2 = '#3d5c90', PINK = '#f6a8c0', PINK2 = '#fbd0dc';
  function cattail(k, x, y, z, ry, tilt, h, col) { k.push(x, y, z, 0, ry, tilt).c(col, .012, .016, h, 0, h / 2, 0, 5).c(CATT, .04, .04, .2, 0, h - .2, 0, 8).s(CATT, .04, 0, h - .1, 0).s(CATT, .04, 0, h - .3, 0).c(col, .007, .01, .1, 0, h - .02, 0, 4).pop(); }
  function blade(k, x, y, z, ry, tilt, L, col) { k.push(x, y, z, 0, ry, tilt).g('=' + col, gCyl(0, .05, L, 5), 0, L / 2, 0, 0, 0, 0, .3, 1, 1).pop(); }
  function lilyFlower(k, x, y, z, rx, s) { k.push(x, y, z, rx, 0, 0, s);
    for (let i = 0; i < 6; i++) { const a = i * TAU / 6; k.st(PINK, 'n', .035, .12, Math.cos(a) * .035, 0, -Math.sin(a) * .035, a, -.8); }
    for (let i = 0; i < 5; i++) { const a = i * TAU / 5 + .5; k.st(PINK2, 'n', .028, .1, Math.cos(a) * .012, .012, -Math.sin(a) * .012, a, -.32); }
    k.s('#f6d060', .03, 0, .04, 0).pop(); }

  DEF.f_pip_lilyrug = rug('lily', 256, 256, () => geo('rugc', () => new THREE.CircleGeometry(1.22, 32)), { alphaTest: .5 });
  DEF.f_pip_toadstool = k => { const S = '#f6ecd6';
    k.s(S, .25, 0, .08, 0, 1, .32, 1).c(S, .17, .23, .46, 0, .25, 0, 12).t('#e8dcc0', .19, .03, 0, .4, 0, PI / 2).c('#f4e4c8', .44, .18, .1, 0, .5, 0, 16)
      .hs(PINK, .46, 0, .54, 0, 1, .52, 1).t(PINK2, .45, .03, 0, .545, 0, PI / 2);
    for (const [a, e, r] of [[.4, .9, .08], [1.9, .55, .07], [3.3, .75, .09], [4.6, .5, .07], [5.6, 1.1, .06], [2.6, 1.25, .055]]) k.s(S, r, Math.cos(e) * Math.cos(a) * .45, .54 + Math.sin(e) * .232, Math.cos(e) * Math.sin(a) * .45, 1, .4, 1);
    k.c(S, .035, .045, .16, .34, .08, .3, 8).hs(PINK, .11, .34, .15, .3, 1, .75, 1).s(S, .025, .36, .215, .33, 1, .4, 1);
    blade(k, -.32, 0, .3, .8, -.5, .22, REED); blade(k, -.36, 0, .27, 2.4, -.4, .26, REED2); blade(k, -.3, 0, .34, 4.6, -.6, .18, REED2); };
  DEF.f_pip_reedlamp = k => {
    k.c(STONE, .3, .36, .14, 0, .07, 0, 12).s('#a89f90', .12, .22, .13, .16, 1, .6, 1).s(STONE2, .1, -.24, .12, .1, 1, .6, 1).s('#6aa85a', .14, -.05, .14, -.2, 1, .3, 1);
    for (let i = 0; i < 5; i++) { const a = i * TAU / 5; k.c(i % 2 ? REED : REED2, .028, .034, 1.5, Math.cos(a) * .04, .86, Math.sin(a) * .04, 6); }
    k.t(ROPE, .075, .018, 0, .5, 0, PI / 2).t(ROPE, .075, .018, 0, 1.2, 0, PI / 2).c(REED, .1, .13, .06, 0, 1.56, 0, 10)
      .s('*#f4f8b8', .24, 0, 1.86, 0, 1, 1.3, 1).t(REED, .245, .014, 0, 1.86, 0, PI / 2).t(REED, .19, .014, 0, 2.06, 0, PI / 2).t(REED, .19, .014, 0, 1.66, 0, PI / 2);
    for (let i = 0; i < 3; i++) k.g(REED2, gTor(.245, .012), 0, 1.86, 0, 0, i * PI / 3, 0, 1, 1.3, 1);
    k.n(REED, .11, .16, 0, 2.23, 0, 8);
    cattail(k, .1, .12, -.06, .6, -.2, 1.2, REED); cattail(k, -.1, .12, -.04, 2.7, -.16, 1.0, REED2); cattail(k, 0, .12, .1, 4.5, -.24, .8, REED);
    blade(k, .12, .12, .06, 5.6, -.5, .5, REED2); blade(k, -.12, .12, .08, 3.6, -.45, .6, REED);
    return { glow: ['#d8e860', .75] }; };
  DEF.f_pip_fountain = k => { const Wc = '#7fd0e8', cs = ['#a89f90', '#c9c0b0', '#958c7e', '#d6cdbc'];
    k.c(STONE, .64, .68, .26, 0, .13, 0, 22).t(STONE2, .6, .07, 0, .27, 0, PI / 2).c(Wc, .56, .56, .02, 0, .262, 0, 20);
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + .3, r = .07 + rnd() * .035; k.s(cs[i % 4], r, Math.cos(a) * .6, .34, Math.sin(a) * .6, 1.2, .6, 1, 0, rnd() * 3, 0); }
    k.s(cs[0], .3, -.05, .36, -.08, 1, .55, .9).s(cs[1], .23, -.02, .6, -.06, 1, .55, 1).s(cs[2], .17, -.06, .79, -.1, 1, .55, 1).s(cs[3], .11, -.04, .93, -.08, 1, .6, 1)
      .s('#6aa85a', .09, -.2, .5, .08, 1, .35, 1).s('#e8f8fc', .06, -.04, 1.0, -.08, 1, .6, 1).c('#c8eef8', .018, .03, .74, -.03, .62, .15, 5, -.33).t('#e8f8fc', .07, .012, -.03, .276, .28, PI / 2);
    k.c('#5aa858', .13, .13, .012, .36, .278, .16, 10).c('#4f9a50', .1, .1, .012, .22, .278, -.4, 10).c('#5aa858', .08, .08, .012, -.4, .278, .22, 10);
    lilyFlower(k, .37, .285, .15, 0, .9);
    cattail(k, -.36, .26, -.32, 2.4, -.12, .9, REED); cattail(k, -.28, .26, -.4, 1.2, -.1, .7, REED2); blade(k, -.4, .26, -.26, 3.4, -.4, .4, REED2); };
  DEF.f_pip_fireflies = k => {
    k.c('@bark', .33, .38, .6, 0, .3, 0, 12).c('@wood', .32, .32, .03, 0, .612, 0, 12).t('#8a6a4a', .2, .012, 0, .628, 0, PI / 2).t('#8a6a4a', .09, .012, 0, .628, 0, PI / 2);
    for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + .7; k.st('@bark', 'c', .09, .2, Math.cos(a) * .3, .085, -Math.sin(a) * .3, a, -1.1, 1, 1, 6, .04); }
    k.s('#6aa85a', .13, -.2, .62, .14, 1, .28, 1).s('#7ab86a', .08, .22, .62, -.16, 1, .3, 1).c('#f6ecd6', .02, .025, .1, .25, .68, .1, 6).hs(PINK, .06, .25, .72, .1, 1, .8, 1);
    k.c('#cfe8f0', .17, .17, .012, 0, .64, 0, 12).t('#cfe8f0', .13, .02, 0, .99, 0, PI / 2).c('#c8a070', .12, .12, .05, 0, 1.02, 0, 10).t(ROPE, .135, .014, 0, .975, 0, PI / 2).s(ROPE, .025, .13, .95, .05)
      .st('@bark', 'c', .012, .26, -.06, .646, .02, 1.0, -.45, 1, 1, 5).s(REED2, .04, .03, .86, -.06, 1, .3, .6);
    for (const [x, y, z] of [[-.06, .74, .05], [.07, .8, -.04], [-.02, .88, -.07], [.05, .7, .07], [-.09, .84, .0], [.02, .93, .04], [.1, .9, .06]]) k.s('*#f4ff9a', .026, x, y, z);
    return { glow: ['#d8ff50', 1], fin: g => { const m = mesh(g, gCyl(.17, .17, .34, 14), glassMat(), 0, .81, 0); m.renderOrder = 5; } }; };

  DEF.f_mar_cart = k => { const P = '@wood#f0cc68', G = '#5a9a58', cols = ['#f6c840', '#f08a3a', '#fff6dc', '#f6a8c0', '#f0a830'];
    k.push(-.1, 0, 0).b(P, 1.3, .08, .7, -.1, .62, 0).b('#6a4a30', 1.2, .04, .6, -.1, .85, 0); for (const s of [-1, 1]) k.b(P, 1.3, .26, .06, -.1, .77, s * .33).b(P, .06, .26, .7, -.1 + s * .65, .77, 0);
    for (const s of [-1, 1]) { k.t(WD, .3, .045, -.3, .345, s * .42).c(BRASS, .05, .05, .08, -.3, .345, s * .42, 8, PI / 2).b(WD, .08, .28, .08, -.3, .46, s * .3)
      .b(WD, .52, .05, .05, .78, .68, s * .28, 0, 0, .12).s(WD, .04, 1.03, .71, s * .28).b(WD, .06, .6, .06, .42, .3, s * .28);
      for (let i = 0; i < 4; i++) k.c(WD, .02, .02, .6, -.3, .345, s * .42, 6, 0, 0, i * PI / 4); }
    k.c(WD, .03, .03, .84, -.3, .345, 0, 6, PI / 2).b('#3d5a48', .34, .2, .02, -.1, .76, .365).b(CREAM, .22, .02, .012, -.1, .79, .378).b(CREAM, .14, .02, .012, -.1, .74, .378);
    for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) { const x = -.62 + i * .26 + (rnd() - .5) * .07, z = -.2 + j * .2 + (rnd() - .5) * .05, h = .14 + rnd() * .2, c = cols[(i * 2 + j) % 5];
      k.c(G, .012, .012, h, x, .87 + h / 2, z, 5).s(c, .085, x, .87 + h, z, 1, .65, 1).c(c === '#fff6dc' ? '#f6c840' : '#8a5a2a', .03, .035, .03, x, .92 + h, z, 6); }
    for (let i = 0; i < 7; i++) k.s(i % 2 ? '#6ab860' : G, .1, -.66 + i * .19, .88, (i % 2 ? .18 : -.16) + (rnd() - .5) * .1, 1, .4, .8, 0, rnd() * 3, 0);
    k.pop(); };
  DEF.f_mar_sunflower = k => { const G = '#4f9a50', G2 = '#6ab860';
    k.c('#c8643a', .3, .22, .42, 0, .21, 0, 14).t('#d87a4a', .3, .04, 0, .42, 0, PI / 2).t('#f6c840', .262, .02, 0, .22, 0, PI / 2).c('#5a4030', .27, .27, .02, 0, .435, 0, 12).c(G, .035, .045, 1.3, 0, 1.08, 0, 8);
    for (const [y, a, t, L] of [[.8, .3, -1.15, .36], [1.05, 3.3, -1.05, .34], [1.3, 1.8, -.9, .26]]) k.push(0, y, 0, 0, a, t).g('=' + G2, gCyl(0, .13, L, 5), 0, L / 2, 0, 0, 0, 0, .25, 1, 1).pop();
    k.push(0, 1.74, .06, -.25, 0, 0).s(G, .16, 0, 0, -.04, 1, 1, .3).c('#6a4424', .17, .17, .06, 0, 0, 0, 14, PI / 2).s('#7a5230', .15, 0, 0, .03, 1, 1, .3);
    for (let i = 0; i < 14; i++) { const a = i * TAU / 14; k.push(0, 0, 0, 0, 0, a).g('#f6c840', gCyl(0, .06, .22, 5), 0, .26, 0, 0, 0, 0, 1, 1, .3).pop().push(0, 0, -.02, 0, 0, a + TAU / 28).g('#f0a830', gCyl(0, .06, .2, 5), 0, .24, 0, 0, 0, 0, 1, 1, .3).pop(); }
    k.pop(); };
  DEF.f_mar_bench = k => { const Wt = '#f6f0e0', Gn = '#5a9a70';
    for (const s of [-1, 1]) k.b(Gn, .07, .5, .07, s * .86, .25, .3).b(Gn, .07, 1.2, .07, s * .86, .6, -.35).b(Gn, .06, .06, .6, s * .86, .12, -.02).b(Gn, .06, .3, .06, s * .86, .65, .3).b(Gn, .1, .06, .74, s * .86, .82, -.02).t(Gn, .1, .02, s * .86, .64, 0, 0, PI / 2, 0);
    for (const z of [-.2, 0, .2]) k.b(Wt, 1.8, .06, .17, 0, .52, z);
    for (let i = 0; i < 7; i++) k.b(Wt, .14, .5, .04, -.72 + i * .24, .9, -.35);
    k.b(Gn, 1.72, .06, .05, 0, .64, -.35).b(Gn, 1.72, .08, .06, 0, 1.17, -.35).g('#f6c840', gCyl(.26, .26, .05, 14, false, -PI / 2, PI), 0, 1.2, -.35, -PI / 2);
    for (let i = 0; i < 5; i++) { const a = PI * (i + .5) / 5; k.push(0, 1.2, -.35, 0, 0, a - PI / 2).n('#f0a830', .045, .12, 0, .35, 0, 4).pop(); }
    k.b('#f6c840', .72, .09, .5, -.45, .595, 0).b('#fff6dc', .08, .095, .5, -.63, .595, 0).b('#fff6dc', .08, .095, .5, -.27, .595, 0)
      .c('#e8cf88', .23, .23, .02, .48, .56, .02, 14).hs('#e8cf88', .12, .48, .57, .02, 1, .85, 1).t('#f08a3a', .122, .016, .48, .585, .02, PI / 2); };
  DEF.f_mar_blanket = rug('picnic', 256, 204, () => geo('rugp', () => new THREE.PlaneGeometry(2.44, 1.94)));
  function wcan(k, x, y, z, ry, col, s) { k.push(x, y, z, 0, ry, 0, s).c(col, .13, .15, .26, 0, .13, 0, 12).t(col, .13, .012, 0, .26, 0, PI / 2).c('#5a6a70', .115, .115, .01, 0, .255, 0, 10)
    .st(col, 'c', .03, .3, .12, .06, 0, 0, -.75, 1, 1, 6, .02).c(col, .055, .03, .05, .335, .29, 0, 8, 0, 0, -.75).t(col, .1, .014, -.14, .15, 0, 0, 0, PI / 2, PI).t(col, .09, .012, 0, .26, 0, 0, 0, 0, PI).pop(); }
  DEF.f_mar_cans = k => {
    for (const s of [-1, 1]) k.b(WD, .06, .74, .36, s * .42, .37, -.26).b(WD, .06, .38, .4, s * .42, .19, .14);
    k.b('@wood', .9, .05, .4, 0, .74, -.26).b('@wood', .9, .05, .42, 0, .38, .16).b(WD, .84, .06, .04, 0, .2, -.42);
    wcan(k, -.16, .765, -.26, .3, '#f6c840', 1); wcan(k, .08, .405, .16, -.35, '#f08a3a', .9); wcan(k, -.2, .405, .2, 2.7, '#6ab860', .7);
    k.c('#c8643a', .09, .07, .12, .28, .825, -.26, 10).c('#5a4030', .08, .08, .01, .28, .885, -.26, 8).c('#4f9a50', .01, .01, .12, .28, .94, -.26, 5).s('#6ab860', .05, .32, .93, -.26, 1, .4, .6).s('#6ab860', .05, .24, .95, -.25, 1, .4, .6).s('#f6c840', .04, .28, 1.01, -.26, 1, .7, 1); };

  DEF.f_tuck_chest = k => {
    k.b(DK, 1.36, .06, .82, 0, .03, 0).b(NAVY, 1.3, .5, .76, 0, .31, 0).b('#f6f0e0', 1.31, .05, .77, 0, .2, 0).b(WD, 1.36, .04, .82, 0, .56, 0).b(NAVY2, 1.34, .14, .8, 0, .65, 0)
      .b(BRASS, .16, .2, .03, 0, .52, .4).s('#3a2a20', .025, 0, .5, .418, 1, 1.5, .4);
    for (const s of [-1, 1]) { k.b(BRASS, .07, .7, .83, s * .38, .385, 0).t(ROPE, .11, .025, s * .665, .44, 0, 0, PI / 2, PI, PI);
      for (const e of [-1, 1]) k.s(BRASS, .035, s * .655, .44, e * .11).b(BRASS, .1, .12, .1, s * .63, .12, e * .36).b(BRASS, .1, .1, .1, s * .635, .68, e * .365); }
    k.push(-.22, .765, .1, 0, .4, 0).c('#e8d8b0', .045, .045, .46, 0, 0, 0, 8, 0, 0, PI / 2).c('#c8443a', .048, .048, .05, 0, 0, 0, 8, 0, 0, PI / 2).pop()
      .c(BRASS, .1, .1, .04, .16, .74, -.08, 14).c(CREAM, .08, .08, .01, .16, .763, -.08, 12).b('#c8443a', .02, .012, .12, .16, .772, -.08, 0, .6, 0); };
  DEF.f_tuck_scope = k => { const L = '@wood#6a4a34', B2 = '#f2d078';
    for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + PI / 2; k.st(L, 'c', .04, 1.12, Math.cos(a) * .4, 0, -Math.sin(a) * .4, a, .34, 1, 1, 6, .03).s(BRASS, .05, Math.cos(a) * .4, .035, -Math.sin(a) * .4, 1, .6, 1); }
    k.t(IRON, .22, .01, 0, .5, 0, PI / 2).c(BRASS, .09, .11, .08, 0, 1.08, 0, 10).c(BRASS, .03, .03, .16, 0, 1.2, 0, 6).s(BRASS, .06, 0, 1.3, .02);
    k.push(0, 1.3, .05, 1.0, 0, 0).c(BRASS, .085, .08, .4, 0, .25, 0, 12).c('#5a3a28', .07, .07, .34, 0, -.1, 0, 12).c(BRASS, .05, .055, .3, 0, -.4, 0, 10).c(IRON, .04, .045, .06, 0, -.57, 0, 8)
      .c(B2, .095, .095, .04, 0, .45, 0, 12).c('#bfe8ff', .08, .08, .012, 0, .472, 0, 12).c(B2, .078, .078, .03, 0, .06, 0, 12).c(B2, .062, .062, .03, 0, -.26, 0, 10).pop(); };
  DEF.f_tuck_bottle = k => {
    k.c(WD, .3, .34, .06, 0, .03, 0, 14).c(WD, .06, .09, .7, 0, .4, 0, 8).s(WD, .1, 0, .4, 0, 1, 1.2, 1).c('@wood', .44, .42, .06, 0, .78, 0, 18).c(NAVY, .3, .3, .012, 0, .816, 0, 16).t(CREAM, .29, .012, 0, .82, 0, PI / 2);
    for (const s of [-1, 1]) k.b(WD, .04, .1, .26, -.05 + s * .17, .87, 0);
    k.c('#cfe8f0', .05, .08, .14, .29, 1.02, 0, 10, 0, 0, -PI / 2).c('#c8a070', .045, .045, .08, .39, 1.02, 0, 8, 0, 0, PI / 2).t(ROPE, .055, .012, .33, 1.02, 0, 0, PI / 2, 0)
      .b('#6ab8e0', .4, .02, .2, -.05, .915, 0).b('#8a4a30', .24, .05, .08, -.07, .945, 0).n('#8a4a30', .04, .08, .09, .945, 0, 4, 0, 0, -PI / 2).b(NAVY, .24, .012, .084, -.07, .96, 0);
    for (const [x, h] of [[-.13, .15], [-.01, .18]]) k.c(DK, .006, .006, h, x, .97 + h / 2, 0, 4).b(CREAM, .012, h * .5, .1, x + .012, .99 + h * .5, 0).b('#c8443a', .03, .015, .004, x - .015, .97 + h - .01, 0);
    return { fin: g => { const m = mesh(g, gCyl(.15, .15, .5, 14), glassMat(), -.03, 1.02, 0); m.rotation.z = PI / 2; m.renderOrder = 5; } }; };
  DEF.f_tuck_barrel = k => { const Bw = '@wood#9a7250';
    k.c(Bw, .38, .32, .42, 0, .21, 0, 14).c(Bw, .32, .38, .42, 0, .63, 0, 14).t(BRASS, .335, .02, 0, .1, 0, PI / 2).t(BRASS, .385, .02, 0, .42, 0, PI / 2).t(BRASS, .335, .02, 0, .74, 0, PI / 2)
      .c('@wood', .48, .46, .06, 0, .87, 0, 20).t(ROPE, .46, .018, 0, .85, 0, PI / 2).c(BRASS, .03, .03, .06, 0, .42, .39, 8, PI / 2)
      .c('#9aa8b0', .07, .06, .12, .24, .96, .12, 10).t('#7a8890', .04, .01, .32, .96, .12).c('#6a4a30', .06, .06, .008, .24, 1.012, .12, 8);
    k.push(-.1, .905, .04, 0, .3, 0).b('#e8d8b0', .42, .008, .3, 0, 0, 0).b('#6ab8d8', .14, .01, .1, -.08, 0, -.04).b('#c8443a', .07, .012, .016, .1, 0, .06, 0, .78, 0).b('#c8443a', .07, .012, .016, .1, 0, .06, 0, -.78, 0).pop()
      .push(-.12, .93, -.26, 0, .5, 0).c(BRASS, .032, .026, .3, 0, 0, 0, 8, 0, 0, PI / 2).c('#f2d078', .036, .036, .03, -.14, 0, 0, 8, 0, 0, PI / 2).pop(); };
  DEF.f_tuck_anchor = k => { const A = '#4a5560', A2 = '#6a7682';
    k.c('@bark', .13, .15, .78, -.28, .39, -.2, 10).c(WD, .155, .14, .05, -.28, .8, -.2, 10); for (const y of [.46, .52, .58]) k.t(ROPE, .15, .03, -.28, y, -.2, PI / 2);
    k.push(-.28, .03, .2, -.3, 0, 0).t(A, .3, .05, 0, .34, 0, 0, 0, PI, PI).s(A, .08, 0, .06, 0).c(A, .045, .055, 1.0, 0, .55, 0, 8).c(A, .035, .035, .5, 0, .95, 0, 8, 0, 0, PI / 2).t(BRASS, .09, .022, 0, 1.14, 0);
    for (const s of [-1, 1]) k.n(A2, .1, .22, s * .31, .43, 0, 4, 0, 0, -s * .25).s(A2, .05, s * .25, .95, 0);
    k.pop();
    k.t(ROPE, .24, .04, .42, .04, .12, PI / 2).t(ROPE, .22, .04, .42, .115, .12, PI / 2).t(ROPE, .2, .04, .42, .19, .12, PI / 2).c(ROPE, .04, .04, .3, .2, .04, .34, 6, 0, .5, PI / 2).s(NAVY, .045, .06, .04, .4)
      .g('#f08a6a', STAR(), .0, .03, -.3, -PI / 2, 0, .4, .07); };

  /* ---------------- wall things (centre at the origin, back flush at z = 0, reaching +Z) ---------------- */
  DEF.w_plaque = k => { k.b(WD, .84, .62, .06, 0, 0, .03).b('@wood', .8, .46, .02, 0, .02, .07).b(BRASS, .34, .08, .012, 0, -.2, .086);
    for (const s of [-1, 1]) k.c(WD, .31, .31, .06, s * .42, 0, .03, 18, PI / 2).c('@wood', .23, .23, .02, s * .4, .02, .07, 16, PI / 2).c(BRASS, .02, .02, .08, s * .2, .04, .11, 6, PI / 2);
    return { show: { x: 0, y: .06, z: .17, s: 1.0 } }; };
  function painting(k, frame, name, studs) { for (const s of [-1, 1]) k.b(frame, 1.9, .12, .1, 0, s * .59, .05).b(frame, .12, 1.3, .1, s * .89, 0, .05); k.b(CREAM, 1.7, 1.1, .02, 0, 0, .012);
    if (studs) for (const sx of [-1, 1]) for (const sy of [-1, 1]) k.s(BRASS, .04, sx * .89, sy * .59, .1, 1, 1, .5);
    return { fin: g => mesh(g, geo('canv', () => new THREE.PlaneGeometry(1.68, 1.08)), mapMat('pic_' + name, pic(name, 256, 160)), 0, 0, .03) }; }
  DEF.w_painting_sea = k => painting(k, '@wood#e0b868', 'sea', false);
  DEF.w_painting_isle = k => painting(k, '@wood#7a5434', 'isle', true);
  DEF.w_net = k => { for (const x of [-1.15, 0, 1.15]) k.c(WD, .03, .03, .1, x, .52, .05, 6, PI / 2);
    for (const [c, r, x, y] of [['#6ac8b8', .105, -.72, -.08], ['#f0a040', .085, .3, .12], ['#5a90d8', .095, .88, -.22]]) k.s(c, r, x, y, r + .02).t('#c8a868', r + .004, .012, x, y, r + .02).t('#c8a868', r + .004, .012, x, y, r + .02, 0, PI / 2, 0);
    for (const [x, y, rz] of [[-.95, .3, .5], [-.45, .22, -.2], [.5, .34, .4], [1.0, .26, -.5]]) k.c('#c8a070', .05, .05, .13, x, y, .07, 8, 0, 0, rz + PI / 2);
    k.g('#f08a6a', STAR(), -.2, -.36, .05, 0, 0, .3, .12).s('#ffd0d8', .06, .35, -.38, .05, 1, .8, .6);
    return { fin: g => mesh(g, geo('netp', () => new THREE.PlaneGeometry(2.44, 1.3)), mapMat('pic_net', pic('net', 256, 128), { alphaTest: .4, side: THREE.DoubleSide }), 0, 0, .02) }; };
  DEF.w_clock = k => { k.c(WD, .46, .48, .1, 0, 0, .05, 22, PI / 2).c(CREAM, .39, .39, .02, 0, 0, .104, 22, PI / 2).t(BRASS, .4, .03, 0, 0, .11)
    .g('#7fc4e0', gCyl(.27, .27, .012, 18, false, -PI / 2, PI), 0, -.03, .116, PI / 2).g('#a8dcf0', gCyl(.17, .17, .012, 14, false, -PI / 2, PI), .0, -.03, .12, PI / 2);
    for (let i = 0; i < 12; i++) { const a = i * TAU / 12; k.b('#4a3526', i % 3 ? .02 : .035, i % 3 ? .05 : .08, .012, Math.sin(a) * .33, Math.cos(a) * .33, .118, 0, 0, -a); }
    k.b('#c8443a', .035, .26, .012, Math.sin(.9) * .1, Math.cos(.9) * .1, .13, 0, 0, -.9).c(BRASS, .035, .035, .03, 0, 0, .135, 10, PI / 2).s('#f6c840', .04, 0, .2, .122, 1, 1, .3)
      .s('#ffd0d8', .08, 0, .46, .06, 1, .8, .5).s('#f6e6b4', .05, .09, .44, .05, 1, .8, .5).s('#f6e6b4', .05, -.09, .44, .05, 1, .8, .5); };
  DEF.w_shelf = k => { k.b('@wood', 1.9, .07, .23, 0, -.12, .12).b(WD, 1.9, .1, .03, 0, -.04, .015);
    for (const s of [-1, 1]) k.b(WD, .06, .26, .05, s * .7, -.28, .025).b(WD, .05, .22, .04, s * .7, -.25, .1, -.75);
    k.c('#7ac8a8', .05, .05, .16, -.74, -.005, .12, 8).c('#7ac8a8', .02, .03, .07, -.74, .11, .12, 6).c('#c8a070', .022, .022, .03, -.74, .155, .12, 6)
      .n('#f6d0c0', .06, .13, .72, -.03, .12, 8, 0, 0, -1.25).g('#f08a6a', STAR(), .48, -.07, .13, -PI / 2, 0, 0, .06);
    return { show: { x: 0, y: -.085, z: .12, s: .4 } }; };
  DEF.w_porthole = k => { k.t(BRASS, .58, .09, 0, 0, .09).t('#b88830', .5, .04, 0, 0, .1).b('#b88830', .12, .22, .08, -.68, 0, .06).b('#b88830', .12, .1, .08, .68, 0, .06).s('#f2d078', .04, .7, 0, .12);
    for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + PI / 8; k.s('#f2d078', .035, Math.cos(a) * .58, Math.sin(a) * .58, .17, 1, 1, .6); }
    k.c('#8a6a4a', .5, .5, .02, 0, 0, .012, 24, PI / 2);
    return { fin: g => mesh(g, geo('portg', () => new THREE.CircleGeometry(.5, 28)), MC.port || (MC.port = new THREE.MeshBasicMaterial({ map: pic('port', 128, 128) })), 0, 0, .05) }; };
  const sag1 = x => .15 - .3 * (1 - (x / 1.9) * (x / 1.9)), sag2 = x => .12 - .24 * Math.sin(PI * Math.min(1, Math.abs(x) / 1.93));
  function strand(k, col, f, x0, x1, n, z, r) { for (let i = 0; i < n; i++) { const a = x0 + (x1 - x0) * i / n, b = x0 + (x1 - x0) * (i + 1) / n; k.seg(col, a, f(a), b, f(b), z, r); } }
  DEF.w_bunting = k => { const cols = ['#e8604c', '#f6c840', '#5a8fc8', '#7ab86a', '#f2a35e', '#e88aa0'];
    strand(k, '#f6f0e0', sag1, -1.92, 1.92, 14, .04, .012); for (const s of [-1, 1]) k.s(WD, .045, s * 1.93, .15, .045);
    for (let i = 0; i < 11; i++) { const x = -1.7 + i * .34; k.g('=' + cols[i % 6], FLAG(), x, sag1(x) - .16, .04, 0, 0, (sag1(x + .1) - sag1(x - .1)) * 2.5, 1, 1, .08); } };
  DEF.w_lifering = k => { k.t('#f6f0e0', .3, .105, 0, 0, .105).t('#d8c090', .425, .018, 0, 0, .105).c(WD, .035, .035, .14, 0, .44, .07, 6, PI / 2);
    for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4; k.t('#d8483a', .3, .109, 0, 0, .105, 0, 0, a - .25, .5).b('#d8c090', .06, .06, .06, Math.cos(a) * .415, Math.sin(a) * .415, .105, 0, 0, a); } };
  DEF.w_map = k => { k.b('#d8c088', 1.3, .9, .02, 0, 0, .012).s(IRON, .03, 0, .6, .04).seg('#8a6a4a', 0, .6, -.66, .47, .03, .008).seg('#8a6a4a', 0, .6, .66, .47, .03, .008).c('#c8343a', .06, .06, .02, .5, -.3, .045, 10, PI / 2);
    for (const s of [-1, 1]) { k.c('#e0c890', .045, .045, 1.36, 0, s * .47, .05, 8, 0, 0, PI / 2); for (const e of [-1, 1]) k.s(WD, .05, e * .7, s * .47, .05); }
    return { fin: g => mesh(g, geo('mapp', () => new THREE.PlaneGeometry(1.28, .88)), mapMat('pic_map', pic('map', 256, 176)), 0, 0, .03) }; };
  DEF.w_lights = k => { const cols = ['#ff8a8a', '#ffd870', '#8ad8ff', '#a8f0a0', '#ffb0e0', '#ffc890'];
    strand(k, '#3d5a48', sag2, -1.93, 1.93, 20, .05, .01); for (const x of [-1.94, 0, 1.94]) k.s(WD, .04, x, .12, .045);
    for (let i = 0; i < 12; i++) { const x = -1.76 + i * .32; k.c('#3d5a48', .028, .028, .05, x, sag2(x) - .02, .06, 6).s('*' + cols[i % 6], .065, x, sag2(x) - .11, .07, 1, 1.25, 1); }
    return { glow: ['#ffc890', .55] }; };

  /* ---- gift set wall pieces ---- */
  DEF.w_pip_cattails = k => {
    k.t('#8aa860', .46, .055, 0, 0, .06).c(WD, .03, .03, .1, 0, .5, .05, 6, PI / 2);
    for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + .5; k.b(ROPE, .15, .04, .12, Math.cos(a) * .46, Math.sin(a) * .46, .06, 0, 0, a); }
    for (let i = 0; i < 14; i++) { const a = i * TAU / 14; k.push(Math.cos(a) * .46, Math.sin(a) * .46, .1, 0, 0, a - .5).g('=' + (i % 2 ? REED : REED2), gCyl(0, .05, .3, 5), 0, .15, 0, 0, 0, 0, 1, 1, .3).pop(); }
    cattail(k, 0, -.42, .14, 0, .45, .95, REED); cattail(k, 0, -.42, .15, 0, 0, 1.1, REED2); cattail(k, 0, -.42, .14, 0, -.45, .95, REED);
    k.b('#6ab8d8', .07, .28, .02, -.09, -.66, .1, 0, 0, -.3).b('#6ab8d8', .07, .28, .02, .09, -.66, .1, 0, 0, .3).c('#5aa858', .13, .13, .012, 0, -.46, .125, 10, PI / 2);
    lilyFlower(k, 0, -.46, .13, PI / 2, 1.2); };
  DEF.w_mar_pressed = k => { const Fr = '@wood#e8c070', St = '#6a9a58';
    for (const s of [-1, 1]) k.b(Fr, .84, .08, .07, 0, s * .5, .035).b(Fr, .08, 1.08, .07, s * .42, 0, .035);
    k.b('#fbf3de', .78, .94, .02, 0, 0, .012).c(WD, .025, .025, .08, 0, .6, .04, 6, PI / 2).b('#f6f0e0', .3, .07, .006, 0, -.38, .026);
    for (const [x, y0, h, lean, col, n, pr] of [[-.22, -.3, .42, .05, '#f6c840', 8, .055], [.02, -.3, .58, -.03, '#f08a3a', 10, .065], [.24, -.3, .36, -.06, '#f6a8c0', 6, .05]]) { const cx = x + lean, cy = y0 + h;
      k.seg(St, x, y0, cx, cy, .026, .008).s('#7ab86a', .06, x + .045, y0 + h * .4, .026, 1, .45, .1, 0, 0, .7).s('#7ab86a', .055, x - .04, y0 + h * .6, .026, 1, .45, .1, 0, 0, -.7).b('#f0d890', .1, .035, .006, x, y0 + .06, .034, 0, 0, .2);
      for (let i = 0; i < n; i++) { const a = i * TAU / n; k.s(col, pr, cx + Math.cos(a) * pr * 1.1, cy + Math.sin(a) * pr * 1.1, .03, 1.2, .55, .12, 0, 0, a); }
      k.s(col === '#f6c840' ? '#8a5a2a' : '#f6d060', pr * .55, cx, cy, .034, 1, 1, .25); } };
  DEF.w_tuck_wheel = k => { const Wc = '@wood#a87848', W2 = '@wood#6a4a34';
    k.c(WD, .05, .05, .06, 0, 0, .03, 8, PI / 2).t(Wc, .44, .055, 0, 0, .1).t(BRASS, .44, .02, 0, 0, .145).t(W2, .17, .04, 0, 0, .1);
    for (let i = 0; i < 4; i++) k.c(Wc, .03, .03, 1.2, 0, 0, .1, 6, 0, 0, i * PI / 4).t(NAVY, .44, .058, 0, 0, .1, 0, 0, i * PI / 2 + PI / 8 - .13, .26);
    for (let i = 0; i < 8; i++) k.push(0, 0, .1, 0, 0, i * PI / 4).c(W2, .045, .03, .14, 0, .6, 0, 8).s(W2, .045, 0, .67, 0).pop();
    k.c(BRASS, .1, .1, .14, 0, 0, .1, 12, PI / 2).s('#f2d078', .05, 0, 0, .17, 1, 1, .5); };

  /* ---------------- the starter home kit (yours from the start) ---------------- */
  PIC.rug_home = (g, w, h) => { const cx = w / 2, cy = h / 2, cols = ['#b8483e', '#f0dcae', '#4f9a8c', '#f0a83a', '#f6ead0', '#d8584a', '#3f6fb0', '#f0dcae'];
    cols.forEach((c, i) => { const k = 1 - i / cols.length * .92; g.fillStyle = c; g.beginPath(); g.ellipse(cx, cy, (cx - 4) * k, (cy - 4) * k, 0, 0, TAU); g.fill(); });
    g.strokeStyle = 'rgba(74,53,38,.28)'; g.lineWidth = 1.5; g.setLineDash([5, 4]); cols.forEach((c, i) => { const k = 1 - i / cols.length * .92; g.beginPath(); g.ellipse(cx, cy, (cx - 4) * k - 2, (cy - 4) * k - 2, 0, 0, TAU); g.stroke(); }); g.setLineDash([]); };
  DEF.f_rug_home = rug('home', 256, 176, () => geo('rugh', () => new THREE.PlaneGeometry(2.94, 1.94)), { alphaTest: .5 });
  DEF.f_lamp_home = k => { k.c('@bark', .17, .19, .46, 0, .23, 0, 10).c('#e8c890', .165, .165, .012, 0, .466, 0, 10).t('#c8a070', .09, .008, 0, .474, 0, PI / 2)
    .c('=*#ffe6a8', .115, .125, .27, 0, .61, 0, 12).c('=*#ffe6a8', .085, .115, .05, 0, .77, 0, 12).c(BRASS, .09, .09, .04, 0, .815, 0, 12).t(IRON, .08, .01, 0, .835, 0, 0, 0, 0, PI);
    return { glow: ['#ffa840', .85] }; };
  PIC.sky = (g, w, h) => { g.fillStyle = grad(g, 0, 0, 0, h, ['#e6e6e6', '#ffffff', '#fff6e4']); g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.55)'; for (const [x, y, r] of [[30, 30, 12], [44, 26, 16], [60, 31, 11], [92, 50, 9], [102, 47, 12]]) { g.beginPath(); g.ellipse(x, y, r, r * .5, 0, 0, TAU); g.fill(); }
    g.fillStyle = '#8fa68c'; g.beginPath(); g.moveTo(0, h); g.lineTo(0, h * .8); g.quadraticCurveTo(w * .25, h * .66, w * .5, h * .82); g.quadraticCurveTo(w * .78, h * .96, w, h * .74); g.lineTo(w, h); g.fill();
    g.fillStyle = '#6f8a70'; g.beginPath(); g.moveTo(w * .16, h * .76); g.lineTo(w * .2, h * .58); g.lineTo(w * .24, h * .76); g.fill(); };
  const skyMat = () => MC.sky || (MC.sky = new THREE.MeshBasicMaterial({ map: pic('sky', 128, 112), color: '#a8d4f0' }));
  DEF.w_window = k => { const Wd = '@wood#c89868';
    for (const s of [-1, 1]) k.b(Wd, 1.4, .1, .1, 0, s * .55, .05).b(Wd, .1, 1.2, .1, s * .65, 0, .05).b('#f6e6c8', .17, .98, .03, s * .5, .02, .09).b('#d8584a', .19, .05, .04, s * .5, -.2, .095);
    k.b(Wd, .05, 1.0, .05, 0, 0, .045).b(Wd, 1.2, .05, .05, 0, 0, .045).b(Wd, 1.56, .06, .2, 0, -.62, .1).c('#c8643a', .07, .055, .11, .42, -.535, .12, 8).s('#6ab86a', .075, .42, -.44, .12, 1, .8, 1).s('#ff9ab8', .03, .45, -.39, .15);
    return { fin: g => mesh(g, geo('wing', () => new THREE.PlaneGeometry(1.22, 1.02)), skyMat(), 0, 0, .02) }; };
  DEF.o_welcome = k => { k.c('@bark#d8b898', .012, .016, .2, 0, .1, 0, 6, 0, 0, .06).b('@wood#e8c890', .2, .1, .022, 0, .19, .004, 0, 0, .06).g('#e8604c', STAR(), 0, .19, .018, 0, 0, .06, .032)
    .s('#f6d8c0', .034, .075, .014, .03, 1, .5, 1).s('#9aa8b4', .04, -.07, .016, -.02, 1, .5, 1).s('#dfe8ee', .022, -.03, .01, .05, 1, .5, 1).n('=#6ab86a', .02, .12, .1, .06, -.03, 5).n('=#58a858', .018, .09, .12, .045, -.01, 5); };

  /* ---------------- build ---------------- */
  const BAKED = {};
  function build(id) {
    const def = DEF[id]; if (!def) return null;
    let r = BAKED[id];
    if (!r) { reseed(id); const k = new Kit(); const o = def(k) || {}; r = BAKED[id] = { parts: k.bake(), o }; }
    const g = new THREE.Group(), kind = id[0], cast = kind === 't' || (kind === 'f' && id.indexOf('f_rug') !== 0);
    for (const b of r.parts) { const m = new THREE.Mesh(b.geo, b.sp.glow ? glowMat(r.o.glow, b.sp) : bakeMat(b.sp)); m.castShadow = cast && !b.sp.glow; g.add(m); if (b.sp.glow) g.userData.glow = m; }
    if (r.o.fin) r.o.fin(g);
    if (r.o.show) g.userData.show = Object.assign({}, r.o.show);
    g.userData.decor = id;
    return g;
  }

  window.NNDecorArt = {
    build, backdrop, wallTex, floorTex, subTex,
    sky(mid, hor) { skyMat().color.copy(mid).lerp(hor, .3); },   // tints the Cabin Window's pane with the real sky colour
    ids: () => Object.keys(DEF),
    texIds: () => ['b_plain'].concat(Object.keys(BACK), Object.keys(PAPER), Object.keys(FLOOR), Object.keys(SUBC))
  };
})();
