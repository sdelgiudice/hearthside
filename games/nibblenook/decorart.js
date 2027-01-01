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

  /* ---------------- keepsakes, plaques and trophies (family projects and collector's seals; never sold) ----------------
     A keepsake is a small model on its own little round table (ktable returns the table top's height). The eleven water
     plaques share one round frame and one painter; the six trophies share the derby cups' stand. */
  const GOLD = '#f2c14e', GOLD2 = '#ffe08a';
  function ktable(k, tint) { const Wt = '@wood' + (tint || '#b88a5a'); k.c(DK, .26, .3, .06, 0, .03, 0, 12).c(Wt, .05, .07, .5, 0, .31, 0, 8).s(Wt, .08, 0, .3, 0, 1, 1.2, 1).c(DK, .41, .41, .02, 0, .575, 0, 16).c(Wt, .4, .36, .07, 0, .6, 0, 16); return .635; }
  const glassDome = (r, y, h) => g => { const m = mesh(g, DOME(), glassMat(), 0, y, 0); m.scale.set(r, h || r, r); };
  const roof = (k, col, w, len, h, x, yb, z) => k.g(col, gCyl(1, 1, 1, 3), x, yb + h / 3, z, -PI / 2, 0, 0, w / 1.732, len, h / 1.5);   // a ridge roof along Z, its eaves at yb
  function fishFig(k, x, y, z, s, M, M2, rz) { k.push(x, y, z, 0, 0, rz || 0, s).s(M, .3, 0, 0, 0, 1.5, .8, .45).s(M2, .26, .05, -.02, 0, 1.3, .6, .4).g(M2, gCyl(0, .2, .3, 4), -.52, 0, 0, 0, 0, -PI / 2, 1, 1, .25).g(M2, gCyl(0, .1, .2, 4), 0, .26, 0, 0, 0, 0, 1, 1, .25);
    for (const sd of [-1, 1]) k.s('#3a2a20', .035, .28, .06, sd * .1).g(M2, gCyl(0, .07, .16, 4), .08, -.1, sd * .13, sd * 1.9, 0, 0, 1, 1, .3); k.pop(); }

  /* ---- the seven family projects ---- */
  DEF.k_bridge = k => { const y = ktable(k), Wc = '@wood#c89a64';
    k.c('#7ab86a', .38, .38, .03, 0, y + .015, 0, 16).b('#6ac0e0', .2, .012, .72, 0, y + .034, 0, 0, .25);
    for (let i = 0; i <= 8; i++) { const a = PI * (.1 + .8 * i / 8); k.b(Wc, .09, .025, .26, Math.cos(a) * .3, y + Math.sin(a) * .16 + .02, 0, 0, 0, a - PI / 2); }
    for (const s of [-1, 1]) { k.g(DK, gTor(.3, .014, PI), 0, y + .1, s * .12, 0, 0, 0, 1, .62, 1); for (const e of [-1, 1]) k.c(DK, .018, .018, .16, e * .29, y + .1, s * .12, 6).s(GOLD, .026, e * .29, y + .19, s * .12); }
    k.n('#4f9a4a', .07, .16, -.27, y + .1, -.25, 6).n('#4f9a4a', .06, .13, .26, y + .09, .26, 6); };
  DEF.k_lift = k => { const y = ktable(k, '#9a7a5a'), Wc = '@wood#b08050';
    k.b(DK, .6, .04, .36, 0, y + .02, 0);
    for (const s of [-1, 1]) k.b(Wc, .05, .56, .05, -.13, y + .3, s * .14, 0, 0, -.13).b(Wc, .05, .56, .05, .03, y + .3, s * .14, 0, 0, .13);
    k.c(IRON, .02, .02, .36, -.05, y + .55, 0, 6, PI / 2).t(Wc, .2, .03, -.05, y + .55, 0).t(BRASS, .2, .012, -.05, y + .55, .035);
    for (let i = 0; i < 4; i++) k.b(Wc, .38, .03, .03, -.05, y + .55, 0, 0, 0, i * PI / 4);
    k.c('#e0c890', .008, .008, .3, .15, y + .4, 0, 4).b('#c8443a', .16, .14, .16, .15, y + .12, 0).b(CREAM, .175, .03, .175, .15, y + .2, 0).n('#a8362e', .13, .08, .15, y + .255, 0, 4, 0, PI / 4); };
  DEF.k_boathouse = k => { const y = ktable(k, '#a8845a');
    k.c('#6ac0e0', .38, .38, .03, 0, y + .015, 0, 16).b('@wood#c8a070', .5, .03, .3, 0, y + .045, -.08).b('#f6ecd6', .4, .22, .26, 0, y + .17, -.08);
    for (let i = 0; i < 4; i++) k.b('#4a8ac0', .04, .22, .262, -.15 + i * .1, y + .17, -.08);
    roof(k, '#c8443a', .5, .32, .16, 0, y + .28, -.08); k.b('#3a2a20', .16, .14, .012, 0, y + .13, .052);
    k.s('@wood#b88a5a', .13, .12, y + .05, .22, 1.3, .35, .6).s('#6a4a34', .1, .12, y + .065, .22, 1.2, .2, .5).b('#f6ecd6', .012, .012, .2, .05, y + .09, .24, 0, .5, .5); };
  DEF.k_greenhouse = k => { const y = ktable(k, '#c8a070'), Fr = '#f6f4ee';
    k.b('#8a6a4a', .56, .05, .4, 0, y + .025, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.b(Fr, .025, .26, .025, sx * .26, y + .18, sz * .18);
    for (const sz of [-1, 1]) k.b(Fr, .545, .025, .025, 0, y + .31, sz * .18).b(Fr, .025, .26, .025, 0, y + .18, sz * .18);
    for (const sx of [-1, 1]) k.b(Fr, .025, .025, .385, sx * .26, y + .31, 0);
    k.b(Fr, .545, .025, .025, 0, y + .43, 0); for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) k.b(Fr, .02, .225, .02, sx * .26, y + .37, sz * .09, -sz * .98);
    for (const [x, z, c] of [[-.15, .04, '#ff9ab8'], [0, -.05, '#f6c840'], [.15, .05, '#e8604c']]) k.c('#c8643a', .045, .035, .07, x, y + .085, z, 8).s('#6ab86a', .06, x, y + .16, z, 1, .9, 1).s(c, .028, x + .02, y + .21, z + .02);
    return { fin: g => { const a = mesh(g, UBOX(), glassMat(), 0, y + .18, 0); a.scale.set(.52, .26, .36); } }; };
  DEF.k_lamp = k => { const y = ktable(k, '#8a6a4a');
    k.c('#b9b0a0', .3, .34, .05, 0, y + .025, 0, 14).c('#f6f4ee', .17, .22, .16, 0, y + .13, 0, 14).c('#d8584a', .145, .17, .12, 0, y + .27, 0, 14).c('#f6f4ee', .13, .145, .1, 0, y + .38, 0, 14)
      .c(IRON, .21, .21, .025, 0, y + .44, 0, 14).t(IRON, .2, .01, 0, y + .52, 0, PI / 2);
    for (let i = 0; i < 8; i++) { const a = i * TAU / 8; k.c(IRON, .008, .008, .08, Math.cos(a) * .2, y + .48, Math.sin(a) * .2, 4); }
    k.c('=*#ffe6a8', .11, .11, .16, 0, y + .53, 0, 10).s('*#fff6d0', .05, 0, y + .53, 0);
    for (let i = 0; i < 6; i++) { const a = i * TAU / 6; k.c(IRON, .008, .008, .16, Math.cos(a) * .112, y + .53, Math.sin(a) * .112, 4); }
    k.n('#d8584a', .15, .1, 0, y + .66, 0, 10).s(BRASS, .025, 0, y + .72, 0);
    return { glow: ['#ffb850', .9] }; };
  DEF.k_windmill = k => { const y = ktable(k);
    k.c('#8ab86a', .36, .38, .03, 0, y + .015, 0, 16).c(CREAM, .11, .17, .42, 0, y + .24, 0, 10).n('#b0563e', .14, .12, 0, y + .51, 0, 10).b('#7a4a28', .07, .11, .012, 0, y + .085, .165).b('#8ad0f0', .05, .05, .012, 0, y + .3, .135)
      .c(DK, .02, .02, .1, 0, y + .43, .13, 6, PI / 2).push(0, y + .43, .19, 0, 0, .5);
    for (let i = 0; i < 4; i++) k.push(0, 0, 0, 0, 0, i * PI / 2).b(DK, .016, .3, .012, 0, .15, 0).b('=#f6ecd6', .085, .22, .006, .05, .18, 0).pop();
    k.s(BRASS, .028, 0, 0, .012).pop();
    for (const [x, z] of [[-.25, .12], [.24, -.1], [.2, .2]]) k.s('#f6c840', .03, x, y + .05, z); };
  DEF.k_observatory = k => { const y = ktable(k, '#6a5a7a');
    k.c('#3d4a6a', .36, .38, .03, 0, y + .015, 0, 16);
    for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + .5; k.st('@wood#8a6a4a', 'c', .014, .39, Math.cos(a) * .2, y + .03, -Math.sin(a) * .2, a, .54, 1, 1, 6); }
    k.s(BRASS, .035, 0, y + .37, 0).push(0, y + .43, 0, 0, .6, .7).c(BRASS, .05, .04, .5, 0, 0, 0, 12).c(GOLD2, .056, .056, .04, 0, .25, 0, 12).c(IRON, .025, .03, .08, 0, -.28, 0, 8).c('#8ad0f0', .045, .045, .008, 0, .272, 0, 10).pop()
      .g(GOLD2, STAR(), .24, y + .05, .2, -PI / 2, 0, .3, .05).g('#fff6d0', STAR(), -.26, y + .045, .1, -PI / 2, 0, 0, .035); };

  /* ---- one keepsake per water (half its kinds found) ---- */
  DEF.k_w_pond = k => { const y = ktable(k); k.c(STONE2, .3, .22, .1, 0, y + .05, 0, 14).c('#6ac0d8', .27, .27, .012, 0, y + .1, 0, 14);
    for (const [x, z, r] of [[-.1, .05, .1], [.12, -.06, .085], [.03, .15, .06]]) k.c('#5aa04a', r, r, .012, x, y + .112, z, 10);
    lilyFlower(k, -.1, y + .125, .05, 0, .55); k.s('#6ab850', .045, .12, y + .14, -.06, 1.2, .8, 1).s('#2a1a14', .01, .15, y + .165, -.03).s('#2a1a14', .01, .15, y + .165, -.09); };
  DEF.k_w_river = k => { const y = ktable(k), cs = ['#8a8f94', '#b9b0a0', '#6f7a82', '#d2c9b8']; let yy = y;
    [.17, .13, .1, .07].forEach((r, i) => { k.s(cs[i], r, i % 2 ? .012 : -.01, yy + r * .5, 0, 1, .5, .9); yy += r * .95; });
    cattail(k, -.24, y, .08, .4, -.12, .42, REED); cattail(k, -.2, y, -.08, 2.2, -.1, .34, REED2); k.s('#6f7a82', .05, .22, y + .02, .14, 1, .5, 1).s('#d2c9b8', .04, .26, y + .018, -.05, 1, .5, 1); };
  DEF.k_w_sea = k => { const y = ktable(k), S = '#e8d29c', S2 = '#d8be84'; k.c(S2, .34, .37, .04, 0, y + .02, 0, 14).b(S, .3, .14, .22, 0, y + .11, 0);
    for (const [x, z, h] of [[-.15, .11, .22], [.15, .11, .22], [0, -.08, .34]]) { k.c(S, .07, .08, h, x, y + .04 + h / 2, z, 10); for (let i = 0; i < 4; i++) { const a = i * TAU / 4; k.b(S2, .035, .035, .035, x + Math.cos(a) * .05, y + .055 + h, z + Math.sin(a) * .05); } }
    k.c(DK, .006, .006, .16, 0, y + .47, -.08, 4).g('#e8604c', FLAG(), .045, y + .52, -.08, 0, 0, -PI / 2, .5).b('#7a5a3a', .07, .09, .012, 0, y + .09, .112).g('#f08a6a', STAR(), .26, y + .05, .18, -PI / 2, 0, .4, .045).s('#ffd0d8', .035, -.27, y + .05, .14, 1, .6, .9); };
  DEF.k_w_pier = k => { const y = ktable(k); for (let i = 0; i < 4; i++) k.b('@wood#b08a5a', .15, .03, .56, -.225 + i * .15, y + .015, 0);
    k.c('@bark', .09, .1, .36, 0, y + .21, 0, 10).c(DK, .095, .095, .02, 0, y + .39, 0, 10); for (let i = 0; i < 3; i++) k.t(ROPE, .105, .02, 0, y + .14 + i * .04, 0, PI / 2);
    k.s('#fbfbf8', .06, 0, y + .45, 0, 1.3, .9, .9).s('#fbfbf8', .038, .06, y + .5, 0).n('#f0b030', .012, .04, .11, y + .5, 0, 5, 0, 0, -PI / 2).s('#9aa4b0', .045, -.03, y + .46, 0, 1.3, .6, 1.05).s('#2a1a14', .007, .075, y + .51, .025).s('#2a1a14', .007, .075, y + .51, -.025)
      .t(ROPE, .07, .015, .2, y + .045, .12, PI / 2); };
  DEF.k_w_mouth = k => { const y = ktable(k); k.c('#7ac0d0', .36, .38, .03, 0, y + .015, 0, 16).s('#d8c070', .2, 0, y + .07, 0, 1.2, .3, .5).s('#b89a50', .15, 0, y + .09, 0, 1.2, .2, .42);
    for (const s of [-1, 1]) k.n('#d8c070', .035, .14, s * .25, y + .12, 0, 6, 0, 0, -s * .9).t('#8a6a3a', .05, .008, s * .12, y + .08, 0, 0, PI / 2);
    k.c(DK, .008, .008, .3, 0, y + .23, 0, 4).g('=#f6ecd6', gCyl(0, .12, .22, 3), 0, y + .26, 0, 0, 0, 0, 1, 1, .1); cattail(k, -.26, y, -.16, 1, -.1, .36, REED); cattail(k, .24, y, -.2, 2, -.14, .3, REED2); };
  DEF.k_w_cliff = k => { const y = ktable(k); k.c('#7ab86a', .36, .38, .03, 0, y + .015, 0, 16).b('#8a8f94', .3, .34, .2, -.04, y + .2, -.1, 0, .2).b('#a8a49c', .22, .2, .18, .14, y + .13, -.06, 0, -.3).b('#6f7a82', .16, .12, .14, -.2, y + .09, 0, 0, .5)
      .b('#bfe8f4', .09, .34, .02, -.02, y + .2, .012, 0, .2).b('#e8f8fc', .05, .34, .022, -.02, y + .2, .014, 0, .2).c('#6ac0e0', .13, .13, .012, .02, y + .036, .12, 12).s('#ffffff', .03, 0, y + .05, .06, 1, .5, 1).s('#ffffff', .022, .05, y + .05, .08, 1, .5, 1)
      .c('@bark', .015, .02, .08, .12, y + .27, -.08, 5).n('#3f7a4a', .07, .16, .12, y + .38, -.08, 7).n('#3f7a4a', .05, .12, .12, y + .46, -.08, 7); };
  DEF.k_w_lake = k => { const y = ktable(k); k.c(DK, .34, .36, .05, 0, y + .025, 0, 16).c('#6ab0d8', .3, .3, .012, 0, y + .055, 0, 16).n('#8a8f94', .17, .3, -.04, y + .2, -.06, 7).n('#f6f8fc', .075, .13, -.04, y + .29, -.06, 7).n('#a8a49c', .1, .16, .12, y + .13, -.1, 6);
    for (const [x, z, s] of [[.12, .1, 1], [-.18, .1, .8], [.2, 0, .7]]) k.c('@bark', .012, .014, .05, x, y + .08, z, 5).n('#3f7a4a', .05 * s, .14 * s, x, y + .1 + .07 * s, z, 6);
    return { fin: glassDome(.31, y + .05, .42) }; };
  DEF.k_w_reef = k => { const y = ktable(k), cs = ['#f08a78', '#f4a8c0', '#f0a040', '#e8604c', '#c080d0']; k.s('#d8c8a8', .2, 0, y + .04, 0, 1.2, .4, 1);
    for (let i = 0; i < 9; i++) { const a = i * 2.4, r = .03 + (i % 3) * .05, h = .16 + ((i * 7) % 5) * .04, t = .25 + (i % 3) * .12, R = r + Math.sin(t) * h;
      k.st(cs[i % 5], 'c', .022, h, Math.cos(a) * r, y + .08, -Math.sin(a) * r, a, -t, 1, 1, 6, .014).s(cs[i % 5], .026, Math.cos(a) * R, y + .08 + Math.cos(t) * h, -Math.sin(a) * R); }
    k.c(BRASS, .004, .004, .2, .2, y + .2, .12, 4).s('#f6c840', .035, .2, y + .3, .12, 1.4, .9, .5).g('#f6c840', gCyl(0, .035, .05, 4), .15, y + .3, .12, 0, 0, -PI / 2, 1, 1, .3); };
  DEF.k_w_deep = k => { const y = ktable(k); k.c('#3a6a9a', .36, .38, .03, 0, y + .015, 0, 16).s('#d8584a', .18, 0, y + .1, 0, 1, .55, 1).c('#f6f4ee', .182, .182, .04, 0, y + .1, 0, 14);
    for (let i = 0; i < 3; i++) { const a = i * TAU / 3; k.st(IRON, 'c', .012, .3, Math.cos(a) * .12, y + .18, -Math.sin(a) * .12, a, .32, 1, 1, 5); }
    k.c(IRON, .05, .05, .02, 0, y + .46, 0, 8).s('*#fff0b0', .04, 0, y + .5, 0).c(IRON, .03, .04, .02, 0, y + .54, 0, 8).t(ROPE, .08, .014, .22, y + .04, .14, PI / 2);
    return { glow: ['#ffd060', .9] }; };
  DEF.k_w_cave = k => { const y = ktable(k, '#6a5a6a'), cs = ['*#a8e8f8', '*#c8a8f8', '*#88d8e8']; k.s('#4a4458', .22, 0, y + .04, 0, 1.2, .4, 1);
    for (let i = 0; i < 7; i++) { const a = i * 2.4 + .3, r = i ? .05 + (i % 3) * .045 : 0, h = i ? .16 + ((i * 5) % 4) * .05 : .36; k.st(cs[i % 3], 'n', i ? .045 : .065, h, Math.cos(a) * r, y + .06, -Math.sin(a) * r, a, i ? -.3 - (i % 2) * .15 : 0, 1, 1, 5); }
    return { glow: ['#8ad8f8', .55] }; };
  DEF.k_w_open = k => { const y = ktable(k, '#8a6a4a'); for (const s of [-1, 1]) k.b(WD, .04, .1, .3, s * .16, y + .05, 0);
    k.s('#6ac0e0', .2, 0, y + .12, 0, 1.25, .12, .6).s('@wood#8a5a3a', .12, 0, y + .16, 0, 1.3, .3, .45).c(DK, .006, .006, .2, 0, y + .27, 0, 4).g('=#f6ecd6', gCyl(0, .08, .15, 3), .01, y + .29, 0, 0, 0, 0, 1, 1, .1).g('=#f6ecd6', gCyl(0, .05, .1, 3), -.1, y + .25, 0, 0, 0, 0, 1, 1, .1)
      .c('#c8a070', .045, .05, .07, .41, y + .22, 0, 8, 0, 0, PI / 2);
    return { fin: g => { const a = mesh(g, gCyl(.2, .2, .56, 14), glassMat(), 0, y + .22, 0); a.rotation.z = PI / 2; const b = mesh(g, gCyl(.06, .2, .12, 14, true), glassMat(), .34, y + .22, 0); b.rotation.z = -PI / 2; } }; };

  /* ---- one keepsake for each of the other six collections ---- */
  DEF.k_bugs = k => { const y = ktable(k); k.c(DK, .3, .32, .05, 0, y + .025, 0, 16).st('@bark', 'c', .016, .3, -.06, y + .05, 0, 0, .25, 1, 1, 5, .01).s('#6ab86a', .04, .05, y + .22, 0, 1.4, .3, .8)
      .push(0, y + .36, 0, .5, .3, 0).s('#3a2a20', .016, 0, 0, 0, 1, 1, 3.5);
    for (const s of [-1, 1]) k.s('#f0a040', .075, s * .075, 0, -.03, 1, .12, .8, 0, 0, s * .45).s('#f6c840', .05, s * .055, 0, .05, 1, .12, .8, 0, 0, s * .45).s('#3a2a20', .014, s * .1, .012, -.03);
    k.pop(); return { fin: glassDome(.28, y + .05, .46) }; };
  DEF.k_creatures = k => { const y = ktable(k); for (let i = 0; i < 9; i++) { const a = i * TAU / 9; k.s(i % 2 ? '#a89f90' : '#8a8f94', .085, Math.cos(a) * .25, y + .05, Math.sin(a) * .25, 1, .8, 1); }
    k.c('#e8d29c', .24, .24, .03, 0, y + .015, 0, 12).c('#7ad0e0', .23, .23, .012, 0, y + .07, 0, 12).g('#f08a6a', STAR(), -.08, y + .082, .05, -PI / 2, 0, .5, .07).s('#f4a8c0', .045, .1, y + .09, -.06, 1, .7, 1);
    for (let i = 0; i < 6; i++) { const a = i * TAU / 6; k.st('#f8c8d8', 'n', .012, .06, .1 + Math.cos(a) * .025, y + .1, -.06 - Math.sin(a) * .025, a, -.5, 1, 1, 4); }
    k.s('#e8604c', .04, .06, y + .09, .12, 1.3, .6, 1).s('#e8604c', .018, .1, y + .1, .15).s('#e8604c', .018, .02, y + .1, .15); };
  DEF.k_shells = k => { const y = ktable(k); k.c('#8ab8d0', .3, .2, .07, 0, y + .035, 0, 16).c('#f0e4c8', .27, .27, .012, 0, y + .072, 0, 16)
      .n('#f6d0c0', .07, .2, -.08, y + .13, .02, 8, 0, .4, -1.2).s('#f0b8a0', .07, -.14, y + .12, 0, 1, .9, 1).c('#fff4e0', .07, .07, .012, .1, y + .085, .1, 12).g('#e8b8a0', STAR(), .1, y + .093, .1, -PI / 2, 0, 0, .04)
      .g('#f4a8b8', gCyl(.11, .02, .03, 9, false, 0, PI), .08, y + .09, -.1, 0, .6, 0).s('#c8e0e8', .035, -.02, y + .1, .15, 1, .7, .8); };
  DEF.k_treasures = k => { const y = ktable(k, '#6a4a34'); k.c('#7a2f3a', .3, .3, .03, 0, y + .015, 0, 14);
    for (const [x, z, n] of [[-.1, 0, 6], [.06, .08, 4], [.08, -.1, 3]]) for (let i = 0; i < n; i++) k.c(i % 2 ? GOLD : GOLD2, .07, .07, .022, x + ((i * 7) % 3 - 1) * .006, y + .042 + i * .023, z, 12);
    k.c(GOLD, .07, .07, .022, -.2, y + .07, .14, 12, 1.2, .3).s('#e84a5a', .05, .2, y + .07, .02, 1, .8, 1).n('#e84a5a', .05, .06, .2, y + .13, .02, 6).s('#4ac8e8', .035, -.02, y + .06, .2).t(BRASS, .03, .008, -.18, y + .04, -.12, PI / 2).c(BRASS, .008, .008, .12, -.1, y + .04, -.12, 5, 0, 0, PI / 2); };
  DEF.k_golden = k => { const y = ktable(k, '#7a2f3a'); k.c(DK, .2, .24, .05, 0, y + .025, 0, 12).c(BRASS, .012, .012, .16, 0, y + .13, 0, 5); fishFig(k, 0, y + .3, 0, .55, '*#f2c14e', '*#ffe08a', .25); return { glow: ['#f0a020', .35] }; };
  DEF.k_records = k => { const y = ktable(k); k.b(DK, .6, .04, .16, 0, y + .02, 0).push(0, y + .04, -.02, -.2, 0, 0).b('@wood#e0c08a', .56, .3, .03, 0, .15, 0);
    for (let i = 0; i <= 10; i++) k.b('#4a3526', .008, i % 5 ? .04 : .07, .006, -.25 + i * .05, i % 5 ? .03 : .045, .018);
    k.s('#5a90d8', .09, -.02, .19, .02, 1.6, .7, .15).g('#5a90d8', gCyl(0, .06, .09, 4), -.2, .19, .02, 0, 0, -PI / 2, 1, 1, .15).pop().c(GOLD, .05, .05, .014, .22, y + .27, -.03, 12, PI / 2 - .2).b('#e8604c', .04, .09, .008, .22, y + .34, -.05, -.2); };

  /* ---- a trophy for each of those six, when every kind is found ---- */
  function topper(k, M) { trophyStand(k, M); k.c(M, .16, .2, .06, 0, .85, 0, 12).c(M, .035, .05, .2, 0, .98, 0, 8).s(M, .055, 0, 1.08, 0); return 1.12; }
  DEF.t_bugs = k => { const y = topper(k, GOLD); k.push(0, y + .16, 0, .25, .5, 0).s(GOLD, .03, 0, 0, 0, 1, 1, 4);
    for (const s of [-1, 1]) k.s(GOLD2, .15, s * .15, .02, -.05, 1, .1, .8, 0, 0, s * .5).s(GOLD, .1, s * .11, 0, .1, 1, .1, .8, 0, 0, s * .5).c(GOLD, .005, .005, .12, s * .03, .04, .16, 4, 1.1, 0, -s * .3); k.pop(); };
  DEF.t_creatures = k => { const y = topper(k, GOLD); k.g(GOLD2, STAR(), 0, y + .2, 0, 0, 0, .2, .2).s(GOLD, .05, 0, y + .2, .05, 1, 1, .5).s('#ffffff', .016, .07, y + .28, .06); };
  DEF.t_shells = k => { const y = topper(k, GOLD); k.push(0, y + .1, 0, 0, 0, .5); [.15, .12, .09, .06, .035].forEach((r, i) => k.s(i % 2 ? GOLD : GOLD2, r, 0, i * .085 + (i ? .03 : 0), 0, 1, .75, 1)); k.n(GOLD2, .03, .08, 0, .46, 0, 6).pop(); };
  DEF.t_treasures = k => { const y = topper(k, GOLD); k.c('=' + GOLD2, .17, .15, .12, 0, y + .08, 0, 12, 0, 0, 0, true).c('#7a2f3a', .15, .14, .1, 0, y + .07, 0, 12).s('#7a2f3a', .15, 0, y + .12, 0, 1, .5, 1);
    for (let i = 0; i < 6; i++) { const a = i * TAU / 6; k.n(GOLD2, .04, .1, Math.cos(a) * .16, y + .19, Math.sin(a) * .16, 5).s(['#e84a5a', '#4ac8e8', '#8ae89a'][i % 3], .025, Math.cos(a) * .165, y + .08, Math.sin(a) * .165); } };
  DEF.t_golden = k => { const y = topper(k, GOLD); for (let i = 0; i < 5; i++) { const a = i * TAU / 5; k.st('#bfe8f4', 'n', .04, .12 + (i % 2) * .04, Math.cos(a) * .07, y - .04, -Math.sin(a) * .07, a, -.4); } fishFig(k, 0, y + .26, 0, .5, GOLD, GOLD2, .9); };
  DEF.t_records = k => { cup(k, GOLD, GOLD2); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const a = -.5 + i * .42; k.s('#6ab86a', .05, s * Math.cos(a) * .36, 1.24 + Math.sin(a) * .3, 0, 1.5, .5, .3, 0, 0, s * (a + PI / 2)); }
    k.b('#e8604c', .1, .2, .014, 0, .5, .262).c(GOLD2, .06, .06, .016, 0, .6, .262, 12, PI / 2); };

  /* ---- a round plaque per water (every kind found): one frame, one painter, eleven little pictures ---- */
  const PLQ = { pond: ['#bfe8c8', '#5aa888', '#f0a040', 'lily'], river: ['#c8ecf4', '#4a9ac0', '#8ac070', 'reed'], sea: ['#bfe8f8', '#3f8ac8', '#f08a6a', 'wave'], pier: ['#ffe0b0', '#3a7ab0', '#c0c8d0', 'post'], mouth: ['#e8f0d0', '#6aa8a0', '#d8c070', 'reed'], cliff: ['#dce8f4', '#6a9ad0', '#f0b0a0', 'fall'],
    lake: ['#d8e4f8', '#3a6aa8', '#b8d0f0', 'peak'], reef: ['#c8f4ec', '#2fa0a8', '#f08a78', 'coral'], deep: ['#5a70a8', '#1a2a58', '#ffd060', 'star'], cave: ['#4a4468', '#1e1a34', '#a8e8f8', 'gem'], open: ['#ffd8a8', '#2a5a98', '#f6ecd6', 'sail'] };
  const MOTIF = {
    lily(g, w, h) { for (const [x, y, r] of [[.2, .8, .11], [.78, .82, .08]]) { g.fillStyle = '#4f9a4a'; g.beginPath(); g.moveTo(w * x, h * y); g.arc(w * x, h * y, w * r, .4, TAU - .2); g.fill(); } g.fillStyle = '#f6a8c0'; blob(g, w * .2, h * .78, 5, 4); },
    reed(g, w, h) { g.lineWidth = 2.5; for (const [x, t] of [[.14, .5], [.2, .42], [.84, .52], [.9, .6]]) { g.strokeStyle = '#3f7a3e'; g.beginPath(); g.moveTo(w * x, h); g.lineTo(w * x + 3, h * t); g.stroke(); g.fillStyle = '#7a4a2a'; blob(g, w * x + 3, h * t, 2.6, 7); } },
    wave(g, w, h) { g.fillStyle = 'rgba(255,255,255,.85)'; for (let i = 0; i < 6; i++) blob(g, w * (.08 + i * .17), h * .9, w * .1, h * .06); g.fillStyle = '#fff4d8'; blob(g, w * .2, h * .22, 9, 9); },
    post(g, w, h) { g.fillStyle = '#7a5a3a'; g.fillRect(w * .12, h * .46, w * .09, h * .6); g.fillRect(w * .8, h * .54, w * .08, h * .5); g.fillStyle = '#e0c890'; g.fillRect(w * .11, h * .6, w * .11, h * .05); },
    peak(g, w, h) { g.fillStyle = '#7a8088'; g.beginPath(); g.moveTo(w * .02, h * .5); g.lineTo(w * .24, h * .14); g.lineTo(w * .46, h * .5); g.fill(); g.fillStyle = '#f6f8fc'; g.beginPath(); g.moveTo(w * .17, h * .26); g.lineTo(w * .24, h * .14); g.lineTo(w * .31, h * .26); g.fill(); },
    fall(g, w, h) { g.fillStyle = '#7a8088'; g.fillRect(0, h * .12, w * .3, h * .5); g.fillStyle = '#9aa0a8'; g.fillRect(w * .3, h * .3, w * .1, h * .32); g.fillStyle = '#f4fbff'; g.fillRect(w * .12, h * .12, w * .08, h * .52); g.fillStyle = 'rgba(255,255,255,.8)'; blob(g, w * .16, h * .64, w * .1, h * .04); },
    coral(g, w, h) { g.lineWidth = 4; g.lineCap = 'round'; for (const [x, c] of [[.16, '#f08a78'], [.84, '#f4a8c0'], [.72, '#f0a040']]) { g.strokeStyle = c; g.beginPath(); g.moveTo(w * x, h); g.lineTo(w * x, h * .72); g.lineTo(w * x - 8, h * .6); g.moveTo(w * x, h * .78); g.lineTo(w * x + 8, h * .66); g.stroke(); } },
    star(g, w, h) { for (const [x, y, r] of [[.16, .2, 3], [.8, .16, 2.4], [.5, .12, 2], [.88, .7, 2.6], [.14, .74, 2.2]]) glowDot(g, w * x, h * y, r * 3, 'rgba(255,224,130,.95)', 'rgba(255,224,130,0)'); },
    gem(g, w, h) { for (const [x, y, s] of [[.16, .8, 12], [.26, .86, 8], [.84, .8, 11]]) { g.fillStyle = 'rgba(168,232,248,.9)'; g.beginPath(); g.moveTo(w * x, h * y - s * 1.4); g.lineTo(w * x + s * .6, h * y); g.lineTo(w * x, h * y + s * .5); g.lineTo(w * x - s * .6, h * y); g.fill(); } },
    sail(g, w, h) { g.fillStyle = '#fff8ea'; g.beginPath(); g.moveTo(w * .18, h * .16); g.lineTo(w * .18, h * .36); g.lineTo(w * .3, h * .36); g.fill(); g.fillStyle = '#8a5a3a'; g.fillRect(w * .12, h * .37, w * .2, h * .04); }
  };
  function plaquePic(wt) { const [c0, c1, ac, mo] = PLQ[wt]; return (g, w, h) => { g.fillStyle = grad(g, 0, 0, 0, h, [c0, c1]); g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2; for (let i = 0; i < 3; i++) { g.beginPath(); for (let x = 0; x <= w; x += 8) g.lineTo(x, h * (.52 + i * .15) + Math.sin(x * .09 + i * 2) * 3); g.stroke(); }
    MOTIF[mo](g, w, h);
    g.fillStyle = ac; g.strokeStyle = 'rgba(40,26,16,.6)'; g.lineWidth = 2.5; g.lineJoin = 'round'; g.beginPath(); g.moveTo(w * .4, h * .5); g.lineTo(w * .25, h * .37); g.lineTo(w * .28, h * .64); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.ellipse(w * .57, h * .49, w * .2, h * .13, -.1, 0, TAU); g.fill(); g.stroke(); g.fillStyle = '#2a1a14'; g.beginPath(); g.arc(w * .69, h * .45, 2.6, 0, TAU); g.fill(); }; }
  function sealPlaque(k, wt) { k.c('@wood#8a5a3a', .6, .62, .08, 0, 0, .04, 26, PI / 2).t(BRASS, .5, .028, 0, 0, .09).b('#7a4a28', .5, .15, .05, 0, -.57, .05).b(BRASS, .44, .1, .014, 0, -.57, .08);
    for (let i = 0; i < 5; i++) { const a = PI / 2 + (i - 2) * .26; k.s(GOLD2, .04, Math.cos(a) * .56, Math.sin(a) * .56, .09, 1, 1, .5); }
    return { fin: g => mesh(g, geo('plqc', () => new THREE.CircleGeometry(.485, 28)), mapMat('plq_' + wt, pic('plq_' + wt, 128, 128)), 0, 0, .086) }; }
  for (const wt in PLQ) { PIC['plq_' + wt] = plaquePic(wt); DEF['p_w_' + wt] = k => sealPlaque(k, wt); }

  /* ================= thirteenth pass: the Workshop's bigger catalogue =================
     About ninety more pieces for Oakley: six sets (Captain's Cabin, Potting Shed, Reading Nook, Seaside Kitchen, Stargazer,
     Woodland), everyday furniture, seasonal and festival pieces, rarer treasures, porch and loft things, and new papers and
     floors. Same kit as everything above. Spheres here are the 12 x 8 one wherever a piece can spare the detail (k.sl).
     A piece may move: its def returns { anim(g, t, dt, near) }, its moving bits are small baked parts added in fin (part()),
     and whoever shows the room calls NNDecorArt.tick(g, t, dt, near) once a frame (nook.js does). */
  K.sl = function (col, r, x, y, z, sx, sy, sz, rx, ry, rz) { if (sx == null) sx = 1; if (sy == null) sy = sx; if (sz == null) sz = sx; return this.g(col, SPH_LO(), x, y, z, rx, ry, rz, r * sx, r * sy, r * sz); };
  const SPH_XL = () => geo('sxl', () => new THREE.SphereGeometry(1, 8, 5)), DOME_LO = () => geo('domelo', () => new THREE.SphereGeometry(1, 8, 4, 0, TAU, 0, PI / 2));
  K.sx = function (col, r, x, y, z, sx, sy, sz, rx, ry, rz) { if (sx == null) sx = 1; if (sy == null) sy = sx; if (sz == null) sz = sx; return this.g(col, SPH_XL(), x, y, z, rx, ry, rz, r * sx, r * sy, r * sz); };   /* petals, berries, leaves: 64 triangles */
  K.hl = function (col, r, x, y, z, sx, sy, sz, rx, ry, rz) { if (sx == null) sx = 1; if (sy == null) sy = sx; if (sz == null) sz = sx; return this.g(col, DOME_LO(), x, y, z, rx, ry, rz, r * sx, r * sy, r * sz); };
  const PARTS = {};
  function part(g, key, fn, x, y, z) {
    let p = PARTS[key]; if (!p) { const q = new Kit(); fn(q); p = PARTS[key] = q.bake(); }
    const h = new THREE.Group(); for (const b of p) h.add(new THREE.Mesh(b.geo, b.sp.glow ? glowMat(null, b.sp) : bakeMat(b.sp))); h.position.set(x || 0, y || 0, z || 0); g.add(h); return h;
  }
  const TEAL = '#4f9a8c', MUST = '#e0a840', CORAL = '#e8604c', SKYB = '#8fc0d8', PLUM = '#8a5a7a', LEAF = '#5aa858', LEAF2 = '#7ac070', TERRA = '#c8643a', WHITE = '#f6f0e0', COPPER = '#c9803f', WAL = '@wood#7a5434', WAL2 = '@wood#5a3a22', PINE = '@wood#d8b888', SNOW = '#f8fafc', TIN = '#9aa8b0';
  const P4 = () => gCyl(0, 1, 1, 4);   // a pyramid: squashed flat it is a triangle (sails, kites, tails)
  const legs = (k, col, hx, hz, h, r, y0) => { for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.c(col, r, r * .75, h, sx * hx, (y0 || 0) + h / 2, sz * hz, 8); return k; };
  const pot = (k, x, y, z, r, h, col) => k.c(col || TERRA, r, r * .72, h, x, y + h / 2, z, 12).t('#d87a4a', r, r * .13, x, y + h, z, PI / 2).c('#5a4030', r * .88, r * .88, .02, x, y + h - .005, z, 10);
  const book = (k, col, w, h, d, x, y, z, ry) => k.b(col, w, h, d, x, y + h / 2, z, 0, ry || 0, 0).b(CREAM, w - .03, h * .6, d + .008, x, y + h / 2, z, 0, ry || 0, 0);
  const flower = (k, x, y, z, col, r) => { for (let i = 0; i < 5; i++) { const a = i * TAU / 5; k.sx(col, r, x + Math.cos(a) * r, y, z + Math.sin(a) * r, 1, .45, 1); } return k.sx('#f6d060', r * .6, x, y + r * .2, z); };
  function framed(k, frame, w, h, name, tw, th, o) { for (const s of [-1, 1]) k.b(frame, w, .1, .09, 0, s * (h / 2 - .05), .045).b(frame, .1, h, .09, s * (w / 2 - .05), 0, .045); k.b(CREAM, w - .1, h - .1, .02, 0, 0, .012);
    return { fin: g => mesh(g, geo('fp' + [w, h], () => new THREE.PlaneGeometry(w - .2, h - .2)), mapMat('pic_' + name, pic(name, tw, th), o), 0, 0, .03) }; }
  // runs fn(x, y) at every copy of a point that can show in a tiling picture of size s
  function wrap(s, x, y, r, fn) { for (const ox of [0, -s, s]) for (const oy of [0, -s, s]) { if (x + ox + r < 0 || x + ox - r > s || y + oy + r < 0 || y + oy - r > s) continue; fn(x + ox, y + oy); } }
  function star5(g, x, y, r, rot) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * PI / 5 - PI / 2 + (rot || 0), q = i % 2 ? r * .45 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fill(); }
  function fishShape(g, x, y, L, dir) { const d = dir || 1; g.beginPath(); g.ellipse(x, y, L * .5, L * .24, 0, 0, TAU); g.fill(); g.beginPath(); g.moveTo(x - d * L * .42, y); g.lineTo(x - d * L * .78, y - L * .24); g.lineTo(x - d * L * .78, y + L * .24); g.closePath(); g.fill(); }

  /* ---- papers and floors ---- */
  PAPER.p_library = (g, s) => { g.fillStyle = '#2f5a48'; g.fillRect(0, 0, s, s); specks(g, s, 26, ['#366853', '#284f3f'], 16, 40, .15, .3);
    for (let j = 0; j <= 4; j++) for (let i = 0; i <= 4; i++) { const cx = i * 64 + (j % 2 ? 32 : 0), cy = j * 64; g.strokeStyle = 'rgba(216,180,96,.5)'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx, cy - 26); g.quadraticCurveTo(cx + 8, cy - 8, cx + 22, cy); g.quadraticCurveTo(cx + 8, cy + 8, cx, cy + 26); g.quadraticCurveTo(cx - 8, cy + 8, cx - 22, cy); g.quadraticCurveTo(cx - 8, cy - 8, cx, cy - 26); g.stroke();
      g.fillStyle = '#d8b460'; blob(g, cx, cy, 3.5, 3.5); g.fillStyle = 'rgba(216,180,96,.7)'; blob(g, cx, cy - 11, 2, 5); blob(g, cx, cy + 11, 2, 5); blob(g, cx - 10, cy, 5, 2); blob(g, cx + 10, cy, 5, 2); if (j % 2 === 0) { blob(g, cx + 32, cy, 2, 2); blob(g, cx - 32, cy, 2, 2); } } };
  PAPER.p_birch = (g, s) => { g.fillStyle = '#dde8cc'; g.fillRect(0, 0, s, s); specks(g, s, 30, ['#e8f0d8', '#cfdcbc'], 14, 40, .2, .4);
    for (const [x, w] of [[14, 24], [92, 16], [150, 28], [218, 18]]) { g.fillStyle = '#f6f4ea'; g.fillRect(x, 0, w, s); g.fillStyle = 'rgba(120,130,110,.25)'; g.fillRect(x + w - 4, 0, 4, s); g.fillStyle = 'rgba(255,255,255,.6)'; g.fillRect(x + 2, 0, 3, s);
      for (let i = 0; i < 9; i++) { const y = rnd() * s, l = 4 + rnd() * (w - 8), x0 = x + rnd() * (w - l); g.fillStyle = '#4a4038'; g.globalAlpha = .55 + rnd() * .35; for (const oy of [0, -s, s]) g.fillRect(x0, y + oy, l, 2 + rnd() * 2); if (i % 4 === 0) { for (const oy of [0, -s, s]) blob(g, x + w / 2, y + oy + 12, 4, 2.5); } } g.globalAlpha = 1; }
    for (let i = 0; i < 26; i++) { g.fillStyle = ['#8fc070', '#b8d478', '#6aa858', '#e8d070'][i % 4]; g.globalAlpha = .85; wblob(g, s, rnd() * s, rnd() * s, 6, 3.4, rnd() * 3); } g.globalAlpha = 1; };
  PAPER.p_shiplap = (g, s) => { g.fillStyle = '#f2efe6'; g.fillRect(0, 0, s, s); specks(g, s, 30, ['#faf8f0', '#e6e2d6'], 20, 60, .2, .4);
    for (let y = 0, r = 0; y < s; y += 32, r++) { g.fillStyle = 'rgba(140,135,120,.6)'; g.fillRect(0, y, s, 2); g.fillStyle = 'rgba(255,255,255,.8)'; g.fillRect(0, y + 2, s, 2); g.fillStyle = 'rgba(150,145,130,.5)'; const x = (r * 91 + 30) % s; g.fillRect(x, y, 2, 32); blob(g, (x + 12) % s, y + 16, 1.6, 1.6); blob(g, (x + s - 12) % s, y + 16, 1.6, 1.6); if (r % 3 === 1) { g.fillStyle = 'rgba(170,150,120,.35)'; wblob(g, s, (x + 120) % s, y + 17, 5, 3); } } };
  PAPER.p_blossom = (g, s) => { g.fillStyle = '#cfe6f0'; g.fillRect(0, 0, s, s); specks(g, s, 24, ['#dcf0f6', '#c2dcea'], 16, 44, .2, .4);
    for (let i = 0; i < 9; i++) { const x = (i % 3) * 86 + 30 + rnd() * 26, y = Math.floor(i / 3) * 86 + 30 + rnd() * 26, a = rnd() * TAU;
      wrap(s, x, y, 40, (px, py) => { g.strokeStyle = '#8a6a50'; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(px - Math.cos(a) * 26, py - Math.sin(a) * 26); g.quadraticCurveTo(px + Math.sin(a) * 8, py - Math.cos(a) * 8, px + Math.cos(a) * 26, py + Math.sin(a) * 26); g.stroke();
        for (let j = -1; j <= 1; j++) { const bx = px + Math.cos(a) * 20 * j + Math.sin(a) * (j ? 7 : -9), by = py + Math.sin(a) * 20 * j - Math.cos(a) * (j ? 7 : -9); g.fillStyle = j ? '#f8b8cc' : '#fbd6e0'; for (let p = 0; p < 5; p++) { const q = p * TAU / 5 + a; blob(g, bx + Math.cos(q) * 5, by + Math.sin(q) * 5, 4.6, 3.4, q); } g.fillStyle = '#f6d060'; blob(g, bx, by, 2.2, 2.2); } }); }
    for (let i = 0; i < 16; i++) { g.fillStyle = '#fbd6e0'; g.globalAlpha = .8; wblob(g, s, rnd() * s, rnd() * s, 3, 2, rnd() * 3); } g.globalAlpha = 1; };
  PAPER.p_gilded = (g, s) => { g.fillStyle = '#1f4e58'; g.fillRect(0, 0, s, s); specks(g, s, 26, ['#25606a', '#19424c'], 18, 46, .2, .35);
    g.strokeStyle = 'rgba(232,196,104,.3)'; g.lineWidth = 1.5; for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const x = i * 32 + (j % 2 ? 16 : 0), y = j * 32; wrap(s, x, y, 16, (px, py) => { g.beginPath(); g.arc(px, py, 14, PI * 1.15, PI * 1.85); g.stroke(); }); }
    [[52, 60, 1], [180, 104, -1], [84, 190, -1], [214, 226, 1]].forEach(([x, y, d]) => wrap(s, x, y, 44, (px, py) => { g.fillStyle = '#e8c468'; fishShape(g, px, py, 46, d); g.fillStyle = '#1f4e58'; blob(g, px + d * 13, py - 3, 2.4, 2.4);
      g.strokeStyle = '#b8903a'; g.lineWidth = 1.6; for (let i = 0; i < 3; i++) for (let j = -1; j <= 1; j++) { g.beginPath(); g.arc(px - d * (4 + i * 7) + (j ? 3 : 0), py + j * 5, 4, -1, 1); g.stroke(); } g.fillStyle = '#f6dc90'; blob(g, px - d * 2, py - 9, 9, 3, -d * .3); })); };
  FLOOR.r_brick = (g, s) => { g.fillStyle = '#d8c8b0'; g.fillRect(0, 0, s, s); const cs = ['#b8603a', '#c8704a', '#a85434', '#d08058', '#bc6a44'];
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const x = i * 64, y = j * 64, hz = (i + j) % 2; for (let k2 = 0; k2 < 2; k2++) { g.fillStyle = pick(cs); if (hz) g.fillRect(x + 2, y + k2 * 32 + 2, 60, 28); else g.fillRect(x + k2 * 32 + 2, y + 2, 28, 60); g.fillStyle = 'rgba(255,220,190,.16)'; if (hz) g.fillRect(x + 2, y + k2 * 32 + 2, 60, 5); else g.fillRect(x + k2 * 32 + 2, y + 2, 5, 60); } }
    specks(g, s, 120, ['#8a4428', '#e8a078'], 1, 2.5, .2, .45); };
  FLOOR.r_check = (g, s) => { const cs = ['#fbf8ee', '#bcd8e8', '#7fb0cc']; for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) { g.fillStyle = cs[(i % 2) + (j % 2)]; g.fillRect(i * 16, j * 16, 16, 16); }
    g.fillStyle = 'rgba(255,255,255,.18)'; for (let j = 0; j < 16; j++) g.fillRect(0, j * 16, s, 2); specks(g, s, 40, ['#ffffff', '#6a9ab8'], 6, 18, .05, .12); };
  FLOOR.r_driftwood = (g, s) => { planks(g, s, '#c4bcaa', '#857c6a', '#a39a86', 32); specks(g, s, 60, ['#d8d2c2', '#a8a08c', '#b4bcc0'], 3, 9, .08, .2); specks(g, s, 14, ['#7a7260'], 2, 4, .3, .5); };
  FLOOR.r_mosaic = (g, s) => { g.fillStyle = '#d8d2c2'; g.fillRect(0, 0, s, s); const sea = ['#2f7fa8', '#4fa8c8', '#8fd0e0', '#e8f4f0'];
    for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) { const v = Math.sin(TAU * (i / 8 + Math.sin(TAU * j / 16) * .28) + j * TAU / 16) * .5 + .5; let c = sea[Math.min(3, Math.floor(v * 4))];
      const fx = (i - 7.5) / 3.3, fy = (j - 7.5) / 1.9; if (fx * fx + fy * fy < 1) c = (i + j) % 2 ? '#f2a03a' : '#f6c14e'; else if (i >= 11 && i <= 13 && Math.abs(j - 7.5) <= i - 10.2) c = '#f08a3a'; if (i === 6 && j === 7) c = '#3a2a20';
      g.fillStyle = c; g.fillRect(i * 16 + 1, j * 16 + 1, 14, 14); g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(i * 16 + 1, j * 16 + 1, 14, 3); } };
  BACK.b_lily = (g, w, h) => { g.fillStyle = grad(g, 0, 0, 0, h, ['#cfeeb0', '#7cc494', '#2f8070', '#184a48']); g.fillRect(0, 0, w, h);
    for (let i = 0; i < 5; i++) { const x = 16 + i * 54 + rnd() * 14; g.fillStyle = 'rgba(240,255,220,.1)'; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 20, 0); g.lineTo(x - 14, h); g.lineTo(x - 44, h); g.fill(); }
    for (let i = 0; i < 7; i++) { const x = 18 + i * 36 + rnd() * 12, y = 6 + rnd() * 10, r = 15 + rnd() * 8; g.strokeStyle = '#2f7a50'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (rnd() - .5) * 40, h * .6, x + (rnd() - .5) * 30, h); g.stroke(); g.fillStyle = '#2a6a44'; blob(g, x, y, r, 4.5); g.fillStyle = 'rgba(160,220,140,.45)'; blob(g, x - 3, y - 1, r * .7, 2); if (i % 3 === 1) { g.fillStyle = '#f8b8cc'; blob(g, x + 4, y - 4, 6, 3); } }
    g.fillStyle = '#143c3a'; for (let i = 0; i < 8; i++) blob(g, i * 36 + rnd() * 14, h + 4, 30, 8 + rnd() * 8);
    g.strokeStyle = '#1f5a4a'; g.lineWidth = 3; g.lineCap = 'round'; for (const x of [10, 22, w - 14, w - 30, w - 40]) { g.beginPath(); g.moveTo(x, h); g.quadraticCurveTo(x + 6, h * .5, x - 4 + rnd() * 10, h * .2 + rnd() * 16); g.stroke(); }
    for (let i = 0; i < 6; i++) { const x = 40 + rnd() * (w - 80), y = h * .45 + rnd() * h * .4; g.fillStyle = '#143030'; blob(g, x, y, 3.4, 2.4); g.strokeStyle = '#143030'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x - 3, y); g.quadraticCurveTo(x - 7, y - 3, x - 10, y + 1); g.stroke(); } };

  /* ---- pictures ---- */
  PIC.chart = (g, w, h) => { g.fillStyle = '#ecd8a0'; g.fillRect(0, 0, w, h); for (let i = 0; i < 24; i++) { g.fillStyle = i % 2 ? 'rgba(180,140,80,.13)' : 'rgba(255,245,210,.3)'; blob(g, rnd() * w, rnd() * h, 10 + rnd() * 26, 8 + rnd() * 16); }
    const cx = w * .72, cy = h * .36; g.strokeStyle = 'rgba(120,85,45,.3)'; g.lineWidth = 1; for (let i = 0; i < 16; i++) { const a = i * PI / 8; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * 300, cy + Math.sin(a) * 300); g.stroke(); }
    g.strokeStyle = '#6a4a2a'; g.lineWidth = 2; g.fillStyle = 'rgba(150,180,110,.5)'; for (const [x, y, r, p] of [[60, 56, 26, 1], [130, 112, 18, 3], [44, 126, 12, 5]]) { g.beginPath(); for (let i = 0; i <= 30; i++) { const a = i / 30 * TAU, q = r * (1 + .22 * Math.sin(a * 3 + p) + .1 * Math.sin(a * 5 + p * 2)); g.lineTo(x + Math.cos(a) * q * 1.3, y + Math.sin(a) * q); } g.fill(); g.stroke(); }
    g.fillStyle = '#6a4a2a'; g.beginPath(); for (let k2 = 0; k2 < 16; k2++) { const a = k2 * PI / 8 - PI / 2, q = k2 % 4 === 0 ? 22 : k2 % 2 ? 6 : 13; g.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); } g.fill(); g.fillStyle = '#c8443a'; g.beginPath(); g.moveTo(cx, cy - 22); g.lineTo(cx + 4, cy); g.lineTo(cx - 4, cy); g.fill(); g.strokeStyle = '#6a4a2a'; g.lineWidth = 1.5; g.beginPath(); g.arc(cx, cy, 26, 0, TAU); g.stroke();
    g.strokeStyle = '#3f7a8a'; g.lineWidth = 4; g.lineCap = 'round'; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(170 + i * 20, 128, 9, PI, TAU); g.stroke(); } g.beginPath(); g.moveTo(152, 128); g.quadraticCurveTo(146, 112, 138, 114); g.stroke(); g.fillStyle = '#3f7a8a'; blob(g, 137, 113, 5, 3.4);
    g.setLineDash([5, 4]); g.strokeStyle = '#8a3a2a'; g.lineWidth = 2; g.beginPath(); g.moveTo(80, 70); g.quadraticCurveTo(110, 40, 150, 70); g.quadraticCurveTo(170, 90, 128, 104); g.stroke(); g.setLineDash([]);
    g.strokeStyle = 'rgba(120,85,45,.7)'; g.lineWidth = 3; g.strokeRect(5, 5, w - 10, h - 10); g.lineWidth = 1; g.strokeRect(10, 10, w - 20, h - 20); };
  PIC.stars = (g, w, h) => { g.fillStyle = grad(g, 0, 0, 0, h, ['#1b2a66', '#141f52', '#0e1638']); g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(160,180,255,.22)'; g.lineWidth = 1; for (const r of [40, 76, 112, 150]) { g.beginPath(); g.arc(w * .5, h * 1.1, r, 0, TAU); g.stroke(); } for (let i = 0; i < 9; i++) { const a = PI + i * PI / 8; g.beginPath(); g.moveTo(w * .5, h * 1.1); g.lineTo(w * .5 + Math.cos(a) * 200, h * 1.1 + Math.sin(a) * 200); g.stroke(); }
    for (let i = 0; i < 60; i++) { g.fillStyle = 'rgba(255,250,220,' + (.3 + rnd() * .6) + ')'; const r = rnd() < .15 ? 1.5 : .8; blob(g, rnd() * w, rnd() * h, r, r); }
    const con = (pts, close) => { g.strokeStyle = 'rgba(255,236,170,.75)'; g.lineWidth = 1.4; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); if (close) g.closePath(); g.stroke(); g.fillStyle = '#fff2c0'; pts.forEach(([x, y], i) => star5(g, x, y, i % 3 ? 3.2 : 5, i)); };
    con([[52, 62], [74, 44], [104, 42], [128, 60], [104, 80], [74, 80]], true); con([[128, 60], [152, 42]], false); con([[128, 60], [152, 80]], false);
    con([[176, 30], [196, 52], [214, 86], [206, 110], [190, 104]], false); con([[40, 116], [58, 106], [76, 118]], false);
    g.fillStyle = '#f6f0d0'; for (let i = 0; i < 5; i++) { const x = 96 + i * 16, y = h - 18; g.beginPath(); g.arc(x, y, 5, 0, TAU); g.fill(); g.fillStyle = '#141f52'; g.beginPath(); g.arc(x + (i - 2) * 2.6, y, 5, 0, TAU); g.fill(); g.fillStyle = '#f6f0d0'; }
    g.strokeStyle = '#d8b460'; g.lineWidth = 3; g.strokeRect(4, 4, w - 8, h - 8); };
  PIC.light = (g, w, h) => { g.fillStyle = grad(g, 0, 0, 0, h * .62, ['#3d3270', '#8a4a8c', '#e8647a', '#ffb070']); g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) { g.fillStyle = 'rgba(255,250,220,' + (.3 + rnd() * .5) + ')'; blob(g, rnd() * w, rnd() * h * .3, .9, .9); }
    g.fillStyle = grad(g, 0, h * .62, 0, h, ['#3a5a9a', '#1f3468']); g.fillRect(0, h * .62, w, h); for (let i = 0; i < 20; i++) { g.strokeStyle = 'rgba(255,200,150,.35)'; g.lineWidth = 1.5; const x = rnd() * w, y = h * .65 + rnd() * h * .3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 10, y); g.stroke(); }
    const lx = 86, top = 30; g.fillStyle = 'rgba(255,240,170,.3)'; g.beginPath(); g.moveTo(lx, top + 6); g.lineTo(w, top - 22); g.lineTo(w, top + 44); g.fill();
    g.fillStyle = '#2a2440'; g.beginPath(); g.moveTo(20, h); g.quadraticCurveTo(50, h * .58, lx + 10, h * .6); g.quadraticCurveTo(140, h * .64, 160, h); g.fill();
    g.fillStyle = '#fbf6ea'; g.beginPath(); g.moveTo(lx - 13, h * .62); g.lineTo(lx - 8, top + 14); g.lineTo(lx + 8, top + 14); g.lineTo(lx + 13, h * .62); g.fill(); g.fillStyle = '#d8483a'; g.fillRect(lx - 11, top + 34, 22, 10); g.fillRect(lx - 12, top + 62, 24, 10);
    g.fillStyle = '#3a3050'; g.fillRect(lx - 11, top + 10, 22, 5); g.fillStyle = '#ffe890'; g.fillRect(lx - 7, top, 14, 10); g.fillStyle = '#d8483a'; g.beginPath(); g.moveTo(lx - 10, top); g.lineTo(lx, top - 10); g.lineTo(lx + 10, top); g.fill(); glowDot(g, lx, top + 5, 26, 'rgba(255,240,170,.7)', 'rgba(255,240,170,0)');
    g.strokeStyle = '#2a2440'; g.lineWidth = 1.5; for (const [x, y] of [[170, 60], [190, 50], [206, 66]]) { g.beginPath(); g.moveTo(x - 6, y); g.quadraticCurveTo(x - 3, y - 4, x, y); g.quadraticCurveTo(x + 3, y - 4, x + 6, y); g.stroke(); } };
  PIC.prints = (g, w, h) => { g.clearRect(0, 0, w, h); [['#2f4a78', 1], ['#e8604c', -1], ['#3f8a7c', 1]].forEach(([c, d], i) => { const x = i * 88 + 4, cx = x + 40; g.fillStyle = '#fbf6ea'; g.fillRect(x, 4, 80, h - 8); g.fillStyle = c;
      if (i === 0) { fishShape(g, cx, h * .46, 46, d); } else if (i === 1) { g.beginPath(); g.ellipse(cx, h * .46, 15, 20, 0, 0, TAU); g.fill(); g.beginPath(); g.moveTo(cx, h * .46 + 14); g.lineTo(cx - 12, h * .46 + 34); g.lineTo(cx + 12, h * .46 + 34); g.fill(); g.beginPath(); g.moveTo(cx - 12, h * .46 - 6); g.lineTo(cx - 26, h * .46 + 6); g.lineTo(cx - 12, h * .46 + 8); g.fill(); g.beginPath(); g.moveTo(cx + 12, h * .46 - 6); g.lineTo(cx + 26, h * .46 + 6); g.lineTo(cx + 12, h * .46 + 8); g.fill(); }
      else { g.lineWidth = 7; g.strokeStyle = c; g.lineCap = 'round'; g.beginPath(); g.moveTo(cx - 22, h * .3); g.bezierCurveTo(cx + 30, h * .2, cx - 30, h * .62, cx + 22, h * .56); g.stroke(); blob(g, cx - 24, h * .3, 7, 5); }
      g.fillStyle = '#fbf6ea'; blob(g, cx + (i === 0 ? 12 : i === 1 ? -5 : -25), h * (i === 1 ? .4 : i === 0 ? .43 : .29), 2.2, 2.2); g.fillStyle = c; g.fillRect(x + 22, h - 22, 36, 3); }); };
  PIC.glass = (g, w, h) => { g.clearRect(0, 0, w, h); const r = w / 2; g.save(); g.beginPath(); g.moveTo(0, h); g.lineTo(0, r); g.arc(r, r, r, PI, TAU); g.lineTo(w, h); g.closePath(); g.clip();
    g.fillStyle = '#6ab8f0'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffd860'; g.beginPath(); g.arc(r, r * .9, 24, 0, TAU); g.fill();
    for (let i = 0; i < 12; i++) { const a = i * PI / 6; g.fillStyle = i % 2 ? '#ffb850' : '#8fd0ff'; g.beginPath(); g.moveTo(r + Math.cos(a) * 26, r * .9 + Math.sin(a) * 26); g.lineTo(r + Math.cos(a - .26) * 120, r * .9 + Math.sin(a - .26) * 120); g.lineTo(r + Math.cos(a + .26) * 120, r * .9 + Math.sin(a + .26) * 120); g.fill(); }
    ['#3f8ad8', '#2fa890', '#2a68b8', '#3fb8a8'].forEach((c, i) => { const y = 112 + i * 16; g.fillStyle = c; g.beginPath(); g.moveTo(0, h); g.lineTo(0, y); for (let x = 0; x <= w; x += 8) g.lineTo(x, y + Math.sin(x * .1 + i * 1.7) * 6); g.lineTo(w, h); g.fill(); });
    g.save(); g.translate(r + 2, 94); g.rotate(-.7); g.fillStyle = '#ff8a40'; fishShape(g, 0, 0, 52, 1); g.fillStyle = '#ffc070'; blob(g, 2, 4, 16, 5); g.fillStyle = '#2a2422'; blob(g, 15, -3, 2.6, 2.6); g.restore();
    g.strokeStyle = '#2a2422'; g.lineWidth = 2.5; g.lineJoin = 'round'; g.beginPath(); g.arc(r, r * .9, 24, 0, TAU); g.stroke(); for (let i = 0; i < 12; i++) { const a = i * PI / 6 + .26; g.beginPath(); g.moveTo(r + Math.cos(a) * 24, r * .9 + Math.sin(a) * 24); g.lineTo(r + Math.cos(a) * 120, r * .9 + Math.sin(a) * 120); g.stroke(); }
    for (let i = 0; i < 4; i++) { const y = 112 + i * 16; g.beginPath(); for (let x = 0; x <= w; x += 8) g.lineTo(x, y + Math.sin(x * .1 + i * 1.7) * 6); g.stroke(); }
    g.save(); g.translate(r + 2, 94); g.rotate(-.7); g.beginPath(); g.ellipse(0, 0, 26, 12.5, 0, 0, TAU); g.stroke(); g.beginPath(); g.moveTo(-22, 0); g.lineTo(-40, -12); g.lineTo(-40, 12); g.closePath(); g.stroke(); g.restore(); g.restore();
    g.strokeStyle = '#2a2422'; g.lineWidth = 6; g.beginPath(); g.moveTo(0, h); g.lineTo(0, r); g.arc(r, r, r, PI, TAU); g.lineTo(w, h); g.closePath(); g.stroke(); };
  PIC.rug_star = (g, w) => { const c = w / 2; g.clearRect(0, 0, w, w); g.fillStyle = '#22305a'; blob(g, c, c, c - 2, c - 2); g.fillStyle = '#2c3d70'; blob(g, c, c, c - 18, c - 18);
    g.strokeStyle = '#e8c468'; g.lineWidth = 4; g.beginPath(); g.arc(c, c, c - 12, 0, TAU); g.stroke(); g.fillStyle = '#e8c468'; for (let i = 0; i < 24; i++) { const a = i * TAU / 24; blob(g, c + Math.cos(a) * (c - 6), c + Math.sin(a) * (c - 6), 2.6, 2.6); }
    g.fillStyle = '#f6f0d0'; blob(g, c - 22, c - 4, 44, 44); g.fillStyle = '#2c3d70'; blob(g, c - 4, c - 14, 40, 40);
    g.fillStyle = '#f6e6a8'; for (const [x, y, r] of [[.68, .3, 13], [.74, .62, 9], [.5, .78, 11], [.3, .2, 7], [.6, .46, 5], [.84, .44, 6], [.36, .84, 6], [.2, .64, 5]]) star5(g, w * x, w * y, r, x * 9);
    for (let i = 0; i < 30; i++) { const a = rnd() * TAU, q = rnd() * (c - 26); g.fillStyle = 'rgba(255,250,220,.7)'; blob(g, c + Math.cos(a) * q, c + Math.sin(a) * q, 1.3, 1.3); } };
  PIC.rug_leaf = (g, w, h) => { g.clearRect(0, 0, w, h); const cy = h / 2; g.fillStyle = '#7a5a34'; g.fillRect(2, cy - 3, 30, 6);
    const path = k2 => { g.beginPath(); g.moveTo(24, cy); for (let i = 0; i <= 24; i++) { const u = i / 24, x = 24 + u * (w - 30), y = cy - Math.pow(Math.sin(PI * Math.pow(u, .7)), .7) * (cy - 5) * k2 * (1 + (i % 2 ? .1 : 0)); g.lineTo(x, y); } for (let i = 24; i >= 0; i--) { const u = i / 24, x = 24 + u * (w - 30), y = cy + Math.pow(Math.sin(PI * Math.pow(u, .7)), .7) * (cy - 5) * k2 * (1 + (i % 2 ? .1 : 0)); g.lineTo(x, y); } g.closePath(); g.fill(); };
    g.fillStyle = '#3f7f44'; path(1); g.fillStyle = '#58a058'; path(.86); g.fillStyle = 'rgba(160,214,120,.4)'; path(.5);
    g.strokeStyle = '#c8e8a0'; g.lineCap = 'round'; g.lineWidth = 4; g.beginPath(); g.moveTo(20, cy); g.lineTo(w - 12, cy); g.stroke(); g.lineWidth = 2.5; for (let i = 1; i < 8; i++) { const x = 28 + i * 27, l = Math.sin(PI * i / 8.4) * (cy - 14); for (const s of [-1, 1]) { g.beginPath(); g.moveTo(x, cy); g.quadraticCurveTo(x + 14, cy + s * l * .5, x + 26, cy + s * l); g.stroke(); } } };
  PIC.rug_wave = (g, w, h) => { g.clearRect(0, 0, w, h); for (let y = 6; y < h - 4; y += 7) { g.strokeStyle = '#f6ead0'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, y); g.lineTo(12, y); g.moveTo(w - 12, y); g.lineTo(w, y); g.stroke(); }
    g.fillStyle = '#2f6aa8'; g.fillRect(10, 2, w - 20, h - 4); g.save(); g.beginPath(); g.rect(10, 2, w - 20, h - 4); g.clip();
    for (let j = 0; j < 9; j++) { const y = 14 + j * 21, off = j % 2 ? 16 : 0; g.fillStyle = ['#3f84c4', '#5a9ad0', '#8fc8e8'][j % 3]; for (let x = -16 + off; x < w + 32; x += 32) { g.beginPath(); g.arc(x, y + 12, 17, PI, TAU); g.fill(); } g.strokeStyle = '#f6f4ea'; g.lineWidth = 2.5; for (let x = -16 + off; x < w + 32; x += 32) { g.beginPath(); g.arc(x, y + 12, 17, PI * 1.08, PI * 1.92); g.stroke(); } }
    g.restore(); g.strokeStyle = '#f6ead0'; g.lineWidth = 4; g.strokeRect(12, 4, w - 24, h - 8); };

  /* ---- Captain's Cabin ---- */
  DEF.f_cap_desk = k => { k.b(WAL, 1.84, .09, .84, 0, .97, 0).b('#2f5f4a', 1.3, .012, .56, 0, 1.021, .02).b(WAL, .78, .1, .7, 0, .87, 0);
    for (const s of [-1, 1]) { k.b(WAL, .52, .92, .76, s * .64, .46, 0); for (const y of [.22, .52, .8]) k.b('@wood#9a7250', .42, .22, .02, s * .64, y, .385).s(BRASS, .035, s * .64, y, .4); }
    k.c(CREAM, .05, .05, .7, -.25, 1.08, -.12, 8, 0, .3, PI / 2).c('#c8343a', .053, .053, .06, -.25, 1.08, -.12, 8, 0, .3, PI / 2)
      .c(BRASS, .11, .11, .04, .42, 1.047, .12, 14).c(CREAM, .09, .09, .01, .42, 1.07, .12, 12).b('#c8343a', .02, .012, .14, .42, 1.08, .12, 0, .6, 0)
      .c('#2a3a5a', .06, .07, .1, .68, 1.077, -.2, 8).g('=#f6f0e0', P4(), .7, 1.3, -.2, 0, .4, -.3, .05, .36, .012)
      .b(CREAM, .4, .012, .3, 0, 1.03, .08, 0, -.15, 0).b(BRASS, .26, .016, .03, .02, 1.045, .12, 0, .5, 0); };
  DEF.f_cap_chair = k => { legs(k, WAL, .28, .28, .5, .045);
    k.c(WAL, .42, .4, .08, 0, .54, 0, 14).c(NAVY, .36, .38, .07, 0, .6, 0, 14).t(BRASS, .37, .012, 0, .625, 0, PI / 2).t(WAL, .4, .045, 0, 1.08, 0, -PI / 2, 0, 0, PI);
    for (let i = 0; i < 5; i++) { const a = PI * (i + .5) / 5; k.c(WAL, .022, .022, .5, Math.cos(a) * .4, .83, -Math.sin(a) * .4, 6); }
    for (const s of [-1, 1]) k.s(WAL, .065, s * .4, 1.08, 0).c(WAL, .025, .025, .5, s * .4, .83, .0, 6); k.s(BRASS, .04, 0, 1.14, -.4); };
  DEF.f_cap_hammock = k => { const yy = x => .62 + .62 * (x / 1.2) * (x / 1.2);
    for (const s of [-1, 1]) k.b(WD, .16, .08, .9, s * 1.36, .04, 0).c('@wood', .06, .07, 1.52, s * 1.36, .82, 0, 8).s(BRASS, .07, s * 1.36, 1.6, 0).seg(ROPE, s * 1.36, 1.52, s * 1.05, yy(1.05), 0, .015).b(WD, .1, .06, .5, s * 1.36, .3, .2, .7).b(WD, .1, .06, .5, s * 1.36, .3, -.2, -.7);
    for (let i = 0; i < 10; i++) { const x0 = -1.05 + i * .21, x1 = x0 + .21; k.b(i % 2 ? CREAM : NAVY2, .23, .035, .78, (x0 + x1) / 2, (yy(x0) + yy(x1)) / 2, 0, 0, 0, Math.atan2(yy(x1) - yy(x0), .21)); }
    k.sl(WHITE, .2, -.74, yy(.74) + .1, 0, 1, .45, 1.4, 0, 0, -.5).b(CORAL, .42, .06, .6, .5, yy(.5) + .05, 0, 0, 0, .42).b(CREAM, .43, .065, .08, .5, yy(.5) + .05, .1, 0, 0, .42); };
  DEF.f_cap_lantern = k => { k.c(IRON, .28, .32, .06, 0, .03, 0, 12).c(IRON, .03, .035, 1.7, -.2, .9, 0, 8).t(IRON, .2, .028, 0, 1.75, 0, 0, 0, 0, PI).s(IRON, .04, .2, 1.75, 0)
      .c(BRASS, .008, .008, .12, .2, 1.68, 0, 4).n(BRASS, .15, .1, .2, 1.58, 0, 10).c('=*#ffe8b0', .1, .1, .24, .2, 1.41, 0, 10).c(BRASS, .13, .15, .05, .2, 1.265, 0, 10).t(BRASS, .11, .012, .2, 1.41, 0, PI / 2);
    for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4; k.c(BRASS, .008, .008, .25, .2 + Math.cos(a) * .11, 1.41, Math.sin(a) * .11, 4); }
    k.t(ROPE, .13, .03, -.2, .09, 0, PI / 2).t(ROPE, .12, .03, -.2, .145, 0, PI / 2);
    return { glow: ['#ffb050', .85] }; };
  DEF.w_cap_chart = k => painting(k, WAL2, 'chart', true);
  DEF.f_cap_bottle = k => { k.b(WAL2, 1.3, .08, .7, 0, .04, 0).b(WAL, 1.2, .6, .6, 0, .38, 0).b(WAL2, 1.32, .06, .72, 0, .71, 0).b(BRASS, .4, .12, .012, 0, .4, .306);
    for (const s of [-1, 1]) k.b(WD, .06, .22, .5, -.1 + s * .32, .85, 0).s(BRASS, .035, s * .5, .4, .31);
    k.c('#c8a070', .085, .085, .12, .72, 1.16, 0, 8, 0, 0, PI / 2).t(ROPE, .1, .018, .6, 1.16, 0, 0, PI / 2, 0)
      .b('#6ab8e0', .66, .03, .32, -.14, .97, 0).b('#8a4a30', .44, .09, .13, -.14, 1.03, 0).n('#8a4a30', .065, .14, .15, 1.03, 0, 4, 0, 0, -PI / 2).b(NAVY, .44, .014, .135, -.14, 1.06, 0).b('#8a4a30', .1, .06, .12, -.33, 1.1, 0);
    for (const [x, h] of [[-.3, .24], [-.14, .3], [.02, .22]]) { k.c(DK, .008, .008, h, x, 1.07 + h / 2, 0, 4).b(CREAM, .014, h * .34, .17, x + .014, 1.1 + h * .28, 0).b(CREAM, .014, h * .26, .13, x + .014, 1.1 + h * .68, 0).b('#c8443a', .04, .018, .004, x - .02, 1.07 + h - .012, 0); }
    return { fin: g => { const m = mesh(g, geo('bigbottle', () => { const q = new THREE.LatheGeometry([[0, -.46], [.29, -.46], [.31, -.4], [.31, .26], [.11, .5], [.09, .74], [.11, .76]].map(p => new THREE.Vector2(p[0], p[1])), 18); q.rotateZ(-PI / 2); return q; }), glassMat(), -.1, 1.16, 0); m.renderOrder = 5; } }; };

  /* ---- Potting Shed ---- */
  DEF.f_pot_bench = k => { const G = '@wood#9ab88a';
    for (const sx of [-1, 1]) k.b(G, .09, .95, .09, sx * .86, .475, .32).b(G, .09, 1.9, .09, sx * .86, .95, -.36);
    k.b('@wood', 1.9, .07, .86, 0, .97, 0).b(G, 1.72, .1, .05, 0, .9, .34).b('@wood', 1.72, .05, .7, 0, .3, 0).b(G, 1.8, .5, .04, 0, 1.62, -.39).b('@wood', 1.84, .05, .26, 0, 1.5, -.27);
    for (const [x, y, z, r] of [[-.62, 1.005, .1, .1], [-.36, 1.005, .16, .08], [-.6, 1.525, -.27, .08], [-.38, 1.525, -.27, .07], [.2, 1.525, -.27, .075]]) { pot(k, x, y, z, r, r * 1.35); k.g('=' + LEAF2, P4(), x - .02, y + r * 1.35 + .06, z, 0, .4, .3, .04, .12, .012).g('=' + LEAF, P4(), x + .02, y + r * 1.35 + .05, z, 0, -.5, -.3, .04, .1, .012); }
    pot(k, -.55, .325, 0, .15, .2); pot(k, -.2, .325, .05, .12, .16); k.sl('#d8c8a0', .26, .45, .5, 0, 1.1, .75, .8).b('#8a9a5a', .22, .14, .01, .45, .52, .21);
    wcan(k, .5, 1.005, .02, -.6, CORAL, 1); k.s(TIN, .09, .05, 1.012, .2, .7, .12, 1.3, 0, .5, 0).c(WD, .022, .022, .16, .13, 1.02, .08, 6, PI / 2, .5, 0)
      .b(CREAM, .3, .2, .01, .55, 1.72, -.365).b(CORAL, .06, .06, .012, .55, 1.74, -.36); };
  DEF.f_pot_stack = k => { let y = 0; for (const [r, h] of [[.3, .34], [.25, .28], [.2, .22]]) { pot(k, -.1, y, -.08, r, h); y += h * .55; }
    k.sl(LEAF, .13, -.1, y + .12, -.08, 1, .7, 1).sl(LEAF2, .09, -.02, y + .16, -.04, 1, .7, 1); for (const [dx, dz, c] of [[-.16, 0, '#fff6dc'], [0, -.1, '#f6a8c0'], [.02, .08, '#fff6dc']]) flower(k, -.1 + dx, y + .22, -.08 + dz, c, .04);
    pot(k, .27, 0, .24, .16, .2, '#d8845a'); k.sl('#58a858', .12, .27, .25, .24, 1, .8, 1); flower(k, .27, .34, .24, '#f6c840', .045);
    k.push(-.3, .11, .32, 0, .6, PI / 2); pot(k, 0, 0, 0, .11, .16); k.pop(); k.s('#5a4030', .1, -.14, .01, .34, 1.3, .1, 1); };
  DEF.f_pot_barrow = k => { const G = '#5a9a70', fc = ['#f6c840', '#f08a3a', '#fff6dc', '#f6a8c0', CORAL];
    k.t(IRON, .2, .05, .48, .25, 0).c('#c8443a', .12, .12, .06, .48, .25, 0, 10, PI / 2).c(IRON, .02, .02, .56, .48, .25, 0, 5, PI / 2);
    k.push(-.08, .52, 0, 0, 0, .08).b(G, .8, .05, .56, 0, 0, 0).b(G, .8, .26, .05, 0, .13, .28).b(G, .8, .26, .05, 0, .13, -.28).b(G, .05, .26, .56, -.4, .13, 0).b(G, .05, .3, .56, .42, .15, 0, 0, 0, -.35).b('#5a4030', .74, .04, .5, 0, .22, 0);
    for (let i = 0; i < 9; i++) { const x = -.28 + (i % 3) * .28 + rnd() * .05, z = -.16 + Math.floor(i / 3) * .16; k.sx(i % 2 ? LEAF : LEAF2, .1, x, .26, z, 1, .6, 1); flower(k, x, .33 + rnd() * .06, z, fc[i % 5], .05); }
    k.pop();
    for (const sz of [-1, 1]) k.c('@wood', .025, .025, 1.2, -.15, .47, sz * .25, 6, 0, 0, PI / 2 + .08).c('@wood', .03, .03, .42, -.44, .21, sz * .25, 6).s('#c8443a', .045, -.75, .42, sz * .25); };
  DEF.w_pot_tools = k => { k.b('@wood#9ab88a', 1.4, .12, .05, 0, .42, .025); for (const x of [-.55, -.2, .15, .5]) k.c(WD, .02, .02, .1, x, .42, .08, 6, PI / 2);
    k.c(WD, .028, .028, .2, -.55, .26, .08, 6).c(IRON, .012, .012, .1, -.55, .12, .08, 5).s(TIN, .09, -.55, -.02, .08, .8, 1.3, .15)
      .c(WD, .028, .028, .2, -.2, .26, .08, 6).b(IRON, .12, .02, .02, -.2, .15, .08); for (const dx of [-.05, 0, .05]) k.c(TIN, .01, .008, .18, -.2 + dx, .06, .08, 4);
    k.sl('#d8c090', .1, .15, .27, .11).t('#c8a868', .1, .012, .15, .27, .11, .5, .3, 0).t('#c8a868', .1, .012, .15, .27, .11, 1.2, -.4, 0).c('#d8c090', .008, .008, .3, .2, .06, .1, 4, 0, 0, .15)
      .c('#e8d090', .27, .27, .02, .5, .2, .07, 16, PI / 2).hs('#e8d090', .14, .5, .2, .08, 1, .9, 1, PI / 2).t(CORAL, .14, .02, .5, .2, .1); };

  /* ---- Reading Nook ---- */
  DEF.f_read_chair = k => { const A = PLUM, A2 = '#74486a'; legs(k, DK, .5, .46, .14, .05);
    k.b(A2, 1.2, .36, 1.1, 0, .32, .02).sl(A, .48, 0, .55, .14, 1, .26, .95).b(A2, 1.2, 1.5, .26, 0, 1.2, -.5).sl(A, .5, 0, 1.25, -.38, 1, 1.15, .2).c(A2, .13, .13, 1.2, 0, 1.95, -.5, 10, 0, 0, PI / 2);
    for (const s of [-1, 1]) k.b(A2, .22, .5, .95, s * .56, .62, .05).c(A, .14, .14, .98, s * .56, .88, .05, 10, PI / 2).b(A2, .2, 1.0, .4, s * .56, 1.4, -.32).s(BRASS, .03, s * .56, .88, .545);
    k.b(MUST, .5, .04, .9, .5, 1.035, .0).b(MUST, .04, .34, .9, .69, .86, 0).b(CREAM, .04, .05, .9, .695, .7, 0)
      .b('#3f6fb0', .32, .02, .24, -.08, .69, .28, 0, .3, 0).b(CREAM, .3, .03, .22, -.08, .7, .28, 0, .3, 0); };
  DEF.f_read_table = k => { for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + .5; k.st(WAL, 'c', .04, .8, Math.cos(a) * .3, 0, -Math.sin(a) * .3, a, .16, 1, 1, 6, .03); }
    k.c(WAL, .42, .4, .06, 0, .8, 0, 18).c(CREAM, .2, .2, .01, -.1, .835, .1, 14)
      .c(CORAL, .09, .07, .14, -.1, .91, .1, 10).c('#6a4030', .075, .075, .01, -.1, .975, .1, 10).t(CORAL, .05, .015, -.21, .91, .1).s(WHITE, .03, -.08, .985, .09).s(WHITE, .028, -.12, .985, .12);
    book(k, '#3f6fb0', .3, .05, .22, .14, .83, -.14, .4); book(k, '#f0a83a', .26, .045, .2, .14, .88, -.14, -.2);
    k.c(WHITE, .1, .08, .012, .2, .836, .2, 10).s('#d8a060', .035, .18, .855, .2, 1, .5, 1).s('#c89050', .035, .23, .855, .22, 1, .5, 1); };
  DEF.f_read_lamp = k => { k.c(IRON, .3, .34, .08, -.15, .04, 0, 14).c(BRASS, .03, .03, 1.9, -.15, 1.0, 0, 8).t(BRASS, .3, .03, .15, 1.95, 0, 0, 0, 0, PI).s(BRASS, .045, -.15, 1.95, 0)
      .c(BRASS, .008, .008, .16, .45, 1.87, 0, 4).c('=*#ffe0a0', .08, .26, .26, .45, 1.68, 0, 14, 0, 0, 0, true).s('*#fff4d0', .07, .45, 1.62, 0).c(BRASS, .085, .085, .03, .45, 1.81, 0, 10);
    return { glow: ['#ffb050', .75] }; };
  DEF.f_read_stack = k => { const cols = ['#c8443a', '#3f6fb0', '#4a8a4a', '#f0a83a', '#8a5aa8', '#2f7f8a', '#e8c070', '#d9822e', '#6a4a3a', '#e88aa0']; let y = 0;
    for (let i = 0; i < 9; i++) { const w = .52 - rnd() * .14, h = .08 + rnd() * .05, d = .38 - rnd() * .08; book(k, cols[i % 10], w, h, d, -.08 + (rnd() - .5) * .08, y, (rnd() - .5) * .06, (rnd() - .5) * .7); y += h; }
    k.c(WHITE, .12, .09, .014, -.08, y + .007, 0, 10).c(SKYB, .07, .055, .08, -.08, y + .055, 0, 10).t(SKYB, .035, .012, .005, y + .055, 0);
    book(k, '#8a5aa8', .3, .06, .22, .3, 0, .3, .5); book(k, '#e8c070', .26, .05, .2, .3, .06, .3, .1); k.s('#d8443a', .06, .3, .17, .3).c('#6a4a2a', .006, .006, .05, .3, .235, .3, 4); };

  /* ---- Seaside Kitchen ---- */
  DEF.f_kit_range = k => { const E = SKYB, E2 = '#74a8c4'; legs(k, IRON, .56, .3, .12, .05);
    k.b(E, 1.3, .86, .76, 0, .55, 0).b(IRON, 1.36, .06, .82, 0, 1.01, 0).b(E2, 1.3, .3, .06, 0, 1.2, -.35).b(IRON, 1.36, .05, .1, 0, 1.37, -.35)
      .b(E2, .5, .46, .03, -.34, .56, .385).b('*#ffb050', .3, .16, .012, -.34, .6, .402).b(E2, .5, .46, .03, .34, .56, .385).c(BRASS, .015, .015, 1.2, 0, .9, .44, 6, 0, 0, PI / 2);
    for (const x of [-.34, .34]) k.c(BRASS, .02, .02, .3, x, .83, .41, 6, 0, 0, PI / 2); for (const x of [-.34, .3]) k.c('#55504e', .2, .2, .012, x, 1.045, .05, 14);
    k.c(COPPER, .18, .16, .2, -.34, 1.15, .05, 12).c(COPPER, .19, .19, .02, -.34, 1.26, .05, 12).s(IRON, .03, -.34, 1.29, .05).b(COPPER, .5, .025, .03, -.34, 1.22, .05)
      .sl(WHITE, .15, .3, 1.17, .05, 1, .85, 1).st(WHITE, 'c', .03, .16, .4, 1.16, .05, 0, -.9, 1, 1, 6, .018).t(IRON, .1, .012, .3, 1.28, .05, 0, 0, 0, PI).s(CORAL, .03, .3, 1.31, .05)
      .c('#4a4644', .08, .08, 1.3, .5, 2.05, -.3, 8).c('#55504e', .1, .1, .05, .5, 1.5, -.3, 8).b(CORAL, .22, .34, .012, .15, .75, .45).b(WHITE, .225, .04, .014, .15, .66, .45);
    return { glow: ['#ff7a20', .9] }; };
  DEF.f_kit_dresser = k => { const C = '@wood#f6ecd6', B = SKYB;
    k.b(C, 1.8, .9, .7, 0, .5, -.05).b('@wood', 1.9, .07, .8, 0, .985, -.05).b(DK, 1.7, .08, .6, 0, .04, -.05);
    for (const s of [-1, 1]) k.b(B, .76, .56, .03, s * .43, .42, .31).s(BRASS, .035, s * .1, .46, .34).b(B, .76, .14, .03, s * .43, .84, .31).s(BRASS, .03, s * .43, .84, .34).b(C, .07, 1.6, .34, s * .88, 1.8, -.28);
    k.b(C, 1.76, 1.6, .04, 0, 1.8, -.43).b(C, 1.9, .08, .4, 0, 2.63, -.27); for (const y of [1.5, 2.05]) k.b('@wood', 1.72, .05, .3, 0, y, -.28);
    for (let i = 0; i < 5; i++) { const x = -.66 + i * .33; k.c(i % 2 ? WHITE : B, .14, .14, .02, x, 2.22, -.36, 14, PI / 2 - .15).c(i % 2 ? B : WHITE, .08, .08, .006, x, 2.22, -.346, 10, PI / 2 - .15); }
    k.c(WHITE, .09, .11, .22, -.62, 1.635, -.26, 10).t(WHITE, .06, .015, -.74, 1.64, -.26).c(B, .095, .095, .03, -.62, 1.7, -.26, 10);
    [CORAL, MUST, TEAL].forEach((c, i) => { const x = -.25 + i * .2; k.c(c, .06, .05, .1, x, 1.575, -.26, 8).t(c, .035, .012, x + .07, 1.575, -.26); });
    k.c(B, .15, .08, .1, .6, 1.575, -.26, 12).c(WHITE, .16, .09, .03, .6, 1.64, -.26, 12)
      .sl(CORAL, .13, .5, 1.13, 0, 1, .85, 1).st(CORAL, 'c', .028, .15, .6, 1.12, 0, 0, -.9, 1, 1, 6, .016).t(CORAL, .07, .016, .38, 1.14, 0).s(WHITE, .035, .5, 1.25, 0)
      .c('@wood#e8c890', .12, .12, .2, -.5, 1.12, .02, 10).c(DK, .125, .125, .02, -.5, 1.23, .02, 10).c('@wood', .012, .012, .28, -.47, 1.3, .02, 5, 0, 0, .3).c('@wood', .012, .012, .26, -.53, 1.3, .0, 5, .2, 0, -.2); };
  DEF.f_kit_table = k => { legs(k, '@wood#f6ecd6', .82, .58, .9, .06); k.b('@wood#e8cfa0', 1.9, .08, 1.4, 0, .94, 0).b('@wood#f6ecd6', 1.76, .12, 1.26, 0, .85, 0);
    for (let i = 0; i < 8; i++) k.b(i % 2 ? SKYB : WHITE, .2, .012, .5, -.7 + i * .2, .986, 0);
    k.hs('=' + SKYB, .2, -.3, 1.13, 0, 1, .7, 1, PI).t(WHITE, .2, .014, -.3, 1.13, 0, PI / 2); for (const [x, z, y] of [[-.36, .04, 1.09], [-.24, -.06, 1.09], [-.26, .08, 1.1], [-.31, -.02, 1.17]]) k.s('#f6d040', .065, x, y, z, 1.25, 1, 1);
    k.b('@wood#c89868', .5, .03, .3, .42, 1.0, .12, 0, .3, 0).sl('#d8a060', .13, .42, 1.08, .12, 1.6, .8, 1, 0, .3, 0).b('#f6e0b0', .02, .16, .2, .56, 1.09, .08, 0, .3, 0).b(TIN, .22, .01, .03, .28, 1.02, .36, 0, .3, 0).b(WD, .1, .02, .035, .43, 1.02, .41, 0, .3, 0); };
  DEF.w_kit_pans = k => { k.c(IRON, .02, .02, 1.8, 0, .4, .1, 6, 0, 0, PI / 2); for (const s of [-1, 1]) k.b(IRON, .05, .14, .1, s * .88, .42, .05);
    [[-.62, .2, COPPER], [-.18, .16, COPPER], [.2, .13, TIN]].forEach(([x, r, c]) => { k.c(IRON, .008, .008, .08, x, .36, .1, 4).b(c, .035, .3, .02, x, .18, .09).c(c, r, r * .9, .07, x, -.02 - r * .2, .09, 14, PI / 2).c('#3a3634', r * .86, r * .86, .01, x, -.02 - r * .2, .128, 12, PI / 2); });
    k.c(TIN, .01, .01, .4, .5, .2, .1, 4).hs('=' + TIN, .06, .5, .02, .1, 1, 1, 1, PI);
    for (let i = 0; i < 3; i++) k.g('=' + (i % 2 ? LEAF2 : LEAF), gCyl(0, .05, .32, 5), .76 + (i - 1) * .05, .16, .1, PI, 0, (i - 1) * .22); k.b(ROPE, .1, .03, .04, .76, .33, .1); };

  /* ---- Stargazer ---- */
  DEF.f_star_scope = k => { const L = '@wood#8a6a4a';
    for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + PI / 2; k.st(L, 'c', .045, 1.7, Math.cos(a) * .55 - .1, 0, -Math.sin(a) * .55 - .1, a, .3, 1, 1, 6, .035); }
    k.s(BRASS, .1, -.1, 1.64, -.1).t(BRASS, .31, .014, -.1, .8, -.1, PI / 2).c(BRASS, .04, .04, .2, -.1, 1.76, -.1, 6);
    k.push(-.1, 1.9, -.1, 0, 0, -1.0).c(WHITE, .13, .11, 1.5, 0, .1, 0, 14).c(BRASS, .145, .145, .14, 0, .8, 0, 14).c('#bfe8ff', .12, .12, .012, 0, .872, 0, 12).c(BRASS, .135, .135, .05, 0, .2, 0, 14).c(BRASS, .125, .125, .05, 0, -.4, 0, 14)
      .c(BRASS, .05, .07, .2, 0, -.74, 0, 8).c(IRON, .035, .035, .18, .08, -.8, 0, 6, 0, 0, 1.0).c(BRASS, .035, .035, .42, -.01, .1, .18, 8).c(IRON, .02, .02, .06, 0, .0, .16, 5, PI / 2).s(BRASS, .1, 0, -.1, 0).pop();
    k.b(L, .4, .28, .3, .46, .14, .48).b('@wood', .46, .05, .34, .46, .3, .48).b(NAVY, .22, .03, .16, .46, .34, .48, 0, .3, 0).g(GOLD2, STAR(), .46, .358, .48, -PI / 2, 0, .3, .045); };
  DEF.f_star_orrery = k => { k.c(DK, .3, .36, .08, 0, .04, 0, 14).c(WAL, .06, .09, .7, 0, .43, 0, 8).s(WAL, .11, 0, .42, 0, 1, 1.2, 1).c(WAL, .46, .44, .06, 0, .81, 0, 18).t(BRASS, .44, .016, 0, .845, 0, PI / 2)
      .c(BRASS, .05, .08, .1, 0, .89, 0, 8).c(BRASS, .014, .014, .36, 0, 1.1, 0, 6).s('*#ffd870', .1, 0, 1.3, 0);
    for (let i = 0; i < 12; i++) { const a = i * TAU / 12; k.b(BRASS, .02, .012, .05, Math.cos(a) * .38, .846, Math.sin(a) * .38, 0, -a + PI / 2, 0); }
    return { glow: ['#ffb040', .9], fin: g => { g.userData.orb = [[.2, '#6ab8e0', .045, 1.0, 1.12], [.3, CORAL, .035, .62, 1.2], [.4, '#8fc878', .06, .38, 1.05]].map(([R, c, r, sp, y], i) => { const p = part(g, 'orr' + i, q => { q.c(BRASS, .008, .008, R, R / 2, 0, 0, 4, 0, 0, PI / 2).c(BRASS, .008, .008, .12, R, .06, 0, 4).s(c, r, R, .13, 0); if (i === 2) q.t(MUST, .09, .012, R, .13, 0, PI / 2 - .4); }, 0, y, 0); p.userData.sp = sp; p.userData.ph = i * 2.1; p.rotation.y = i * 2.1; return p; }); },
      anim: (g, t) => { for (const p of g.userData.orb) p.rotation.y = t * p.userData.sp + p.userData.ph; } }; };
  DEF.f_star_moonlamp = k => { k.c(DK, .26, .3, .07, 0, .035, 0, 14).c(WAL, .04, .05, .92, 0, .51, 0, 8).t(BRASS, .34, .028, 0, 1.32, 0, 0, 0, -.95 * PI, .9 * PI)
      .sl('*#fff4d0', .3, 0, 1.32, 0).s('*#e0d2a0', .07, .1, 1.4, .26, 1, 1, .3).s('*#e0d2a0', .05, -.12, 1.25, .27, 1, 1, .3).s('*#e0d2a0', .04, .02, 1.18, .29, 1, 1, .3);
    for (const [s, h, z] of [[1, .34, 0], [-1, .22, .04]]) k.c(BRASS, .006, .006, h, s * .335, 1.43 + h / 2, z, 4).g(GOLD2, STAR(), s * .335, 1.47 + h, z, 0, 0, s * .3, .05);
    return { glow: ['#ffe0a0', .8] }; };
  DEF.w_star_chart = k => painting(k, '@wood#2f3a5a', 'stars', true);
  DEF.f_rug_star = rug('star', 256, 256, () => geo('rugc', () => new THREE.CircleGeometry(1.22, 32)), { alphaTest: .5 });
  DEF.w_star_window = k => { k.t(WHITE, .7, .08, 0, 0, .07).b(WHITE, 1.36, .05, .05, 0, 0, .05).b(WHITE, .05, 1.36, .05, 0, 0, .05).b('@wood#c89868', 1.3, .06, .24, 0, -.78, .12).b('@wood#c89868', .06, .1, .2, -.5, -.86, .1).b('@wood#c89868', .06, .1, .2, .5, -.86, .1)
      .g(GOLD2, STAR(), .42, -.66, .14, 0, 0, .2, .08).c(PLUM, .03, .045, .26, -.32, -.7, .14, 6, 0, 0, 1.0).c(BRASS, .047, .047, .03, -.21, -.63, .14, 6, 0, 0, 1.0).c(WHITE, .004, .004, .3, 0, .53, .1, 3).g(GOLD2, STAR(), 0, .34, .1, 0, 0, 0, .06);
    return { fin: g => mesh(g, geo('attw', () => new THREE.CircleGeometry(.68, 28)), skyMat(), 0, 0, .02) }; };

  /* ---- Woodland ---- */
  const shroom = (k, x, y, z, s, c) => k.c(WHITE, .028 * s, .038 * s, .12 * s, x, y + .06 * s, z, 6).hl(c || CORAL, .085 * s, x, y + .1 * s, z, 1, .8, 1).sx(WHITE, .016 * s, x + .04 * s, y + .15 * s, z + .03 * s).sx(WHITE, .014 * s, x - .03 * s, y + .155 * s, z - .02 * s);
  const acorn = (k, x, y, z, s, rz) => k.push(x, y, z, 0, 0, rz || 0, s).sx('#b8823a', .045, 0, 0, 0, 1, 1.3, 1).hl('@bark', .05, 0, .01, 0, 1, .8, 1).c('@bark', .008, .008, .03, 0, .06, 0, 4).pop();
  DEF.f_wood_table = k => { k.c('@bark', .6, .68, .78, 0, .39, 0, 14).c('#e0c090', .58, .58, .03, 0, .795, 0, 18); for (const r of [.46, .32, .18, .07]) k.t('#c8a068', r, .008, 0, .812, 0, PI / 2);
    for (let i = 0; i < 5; i++) { const a = i * TAU / 5 + .3; k.sl('@bark', .2, Math.cos(a) * .6, .06, Math.sin(a) * .6, 1.2, .5, .7, 0, -a, 0); }
    k.sl(LEAF, .16, .3, .8, -.25, 1, .2, 1).s(LEAF2, .1, .4, .81, -.12, 1, .25, 1); shroom(k, .56, .3, .34, 1.1); shroom(k, .62, .42, .2, .8, '#f0a83a'); shroom(k, -.3, .81, -.3, .7);
    k.hs('=@wood#c89868', .17, -.16, .94, .12, 1, .6, 1, PI); acorn(k, -.2, .9, .1, 1, .3); acorn(k, -.12, .9, .16, 1, -.4); acorn(k, -.15, .93, .08, 1, 0); acorn(k, .2, .84, .3, 1, 1.4); };
  DEF.f_wood_bench = k => { for (const s of [-1, 1]) k.c('@bark', .2, .23, .36, s * .65, .18, 0, 10).c('#e0c090', .21, .21, .01, s * .955, .52, 0, 12, 0, 0, PI / 2).t('#c8a068', .12, .008, s * .962, .52, 0, 0, PI / 2, 0);
    k.c('@bark', .24, .24, 1.9, 0, .52, 0, 12, 0, 0, PI / 2).b('#e0c090', 1.9, .05, .42, 0, .74, 0).sl(LEAF, .12, -.6, .775, .05, 1.4, .12, .8, 0, .5, 0).s(CORAL, .04, .5, .785, .08, 1, .6, 1.2).s(IRON, .02, .5, .785, .125).s(IRON, .008, .49, .805, .07).s(IRON, .008, .52, .805, .09);
    shroom(k, .8, 0, .32, 1); shroom(k, .7, 0, .38, .7, '#f0a83a'); blade(k, -.85, 0, .3, .5, .3, .4, LEAF); blade(k, -.8, 0, .34, 2, .4, .34, LEAF2); blade(k, -.88, 0, .36, 3.4, .35, .3, LEAF); };
  DEF.f_wood_lamp = k => { k.c('@bark', .22, .28, .2, -.12, .1, 0, 10).c('#e0c090', .21, .21, .012, -.12, .203, 0, 10).c('@bark', .04, .055, 1.5, -.12, .95, 0, 6).t('@bark', .26, .035, .14, 1.7, 0, 0, 0, 0, PI * .9)
      .c(ROPE, .008, .008, .12, .4, 1.63, 0, 4).hs('@bark#a87848', .155, .4, 1.4, 0, 1, .95, 1).c('@bark', .015, .015, .05, .4, 1.56, 0, 5).g('*#ffd890', SPH_LO(), .4, 1.36, 0, 0, 0, 0, .135, .2, .135)
      .sl(LEAF, .12, .05, .23, .12, 1.3, .25, .8, 0, .6, 0).sl(LEAF2, .1, -.28, .23, -.1, 1.3, .25, .8, 0, 2, 0); acorn(k, .08, .05, .26, 1.2, 1.5); shroom(k, -.36, 0, .2, .8);
    return { glow: ['#ffa840', .8] }; };
  DEF.f_rug_leaf = rug('leaf', 256, 128, () => geo('rugf', () => new THREE.PlaneGeometry(2.94, 1.44)), { alphaTest: .5 });
  DEF.w_wood_owl = k => { const B = '@wood#a87848', B2 = '#7a5434';
    k.sl(B, .36, 0, 0, .1, 1, 1.15, .32).c(CREAM, .2, .2, .02, 0, -.1, .2, 16, PI / 2).t(B2, .2, .014, 0, -.1, .205);
    for (let i = 0; i < 12; i++) { const a = i * TAU / 12; k.b(B2, .015, .035, .01, Math.sin(a) * .16, -.1 + Math.cos(a) * .16, .212, 0, 0, -a); }
    k.b(B2, .02, .12, .01, .02, -.05, .216, 0, 0, -.4).b(B2, .02, .09, .01, -.035, -.11, .216, 0, 0, 1.3).s(BRASS, .02, 0, -.1, .22).n(MUST, .04, .1, 0, .13, .22, 4, 2.3);
    for (const s of [-1, 1]) k.c(WHITE, .1, .1, .02, s * .13, .24, .19, 14, PI / 2).s(IRON, .045, s * .13, .24, .2, 1, 1, .5).n(B2, .07, .16, s * .2, .44, .1, 5, 0, 0, -s * .3).sl(B2, .13, s * .33, -.05, .08, .5, 1.3, .3, 0, 0, s * .2).s(MUST, .04, s * .1, -.4, .14);
    return { fin: g => { g.userData.pend = part(g, 'owlp', q => { q.c(BRASS, .008, .008, .3, 0, -.15, 0, 4); acorn(q, 0, -.34, 0, 1.4); }, 0, -.4, .08); }, anim: (g, t) => { g.userData.pend.rotation.z = Math.sin(t * 3.1) * .32; } }; };

  /* ---- everyday furniture ---- */
  DEF.f_rocker = k => { const Wc = '@wood#c89868';
    for (const s of [-1, 1]) k.t(Wc, 1.3, .04, s * .42, 1.32, 0, 0, PI / 2, -PI / 2 - .5, 1.0).c(Wc, .035, .035, .5, s * .42, .3, .32, 6).c(Wc, .035, .035, 1.25, s * .42, .76, -.36, 6, .12).b(Wc, .07, .05, .7, s * .46, .84, 0).c(Wc, .03, .03, .5, s * .42, .3, -.3, 6);
    k.b(Wc, .86, .06, .7, 0, .55, 0); for (let i = 0; i < 5; i++) k.b(Wc, .1, .72, .03, -.3 + i * .15, 1.0, -.41, .12); k.b(Wc, .9, .1, .05, 0, 1.38, -.455, .12);
    k.b(CORAL, .8, .07, .62, 0, .61, 0).b(TEAL, .46, .62, .04, -.16, 1.1, -.39, .12).b(CREAM, .47, .05, .045, -.16, .9, -.365, .12).b(CREAM, .47, .05, .045, -.16, 1.1, -.39, .12); };
  DEF.f_sofa = k => { const A = MUST, A2 = '#c89030';
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.c(DK, .06, .045, .14, sx * 1.02, .07, sz * .48, 8);
    k.b(A2, 2.2, .34, 1.15, 0, .31, 0).b(A2, 2.3, .8, .28, 0, .88, -.5).c(A2, .14, .14, 2.3, 0, 1.28, -.5, 10, 0, 0, PI / 2);
    for (const s of [-1, 1]) k.sl(A, .5, s * .5, .54, .12, 1, .26, 1).sl(A, .5, s * .5, .98, -.36, 1, .68, .22).b(A2, .26, .5, 1.05, s * 1.07, .6, .02).c(A, .17, .17, 1.08, s * 1.07, .86, .02, 10, PI / 2).s(BRASS, .03, s * 1.07, .86, .565);
    k.sl(CORAL, .2, -.72, .84, -.1, 1, 1, .5, 0, .5, .2).sl(TEAL, .2, .7, .84, -.1, 1, 1, .5, 0, -.5, -.2).sl(WHITE, .14, .5, .8, .02, 1, 1, .5, 0, -.3, .3); };
  DEF.f_desk = k => { const P = PINE; for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.c(P, .05, .03, .9, sx * .84, .45, sz * .36, 8);
    k.b('@wood', 1.86, .07, .86, 0, .94, 0).b(P, 1.7, .14, .72, 0, .84, 0).s(BRASS, .03, 0, .84, .37).b(P, 1.8, .4, .26, 0, 1.18, -.28);
    for (let i = 0; i < 4; i++) k.b('#5a4030', .36, .28, .02, -.63 + i * .42, 1.17, -.145); k.b(WHITE, .2, .14, .02, -.63, 1.12, -.13, 0, 0, .2).b('#f6c8c0', .2, .13, .02, .21, 1.11, -.13, 0, 0, -.15).b(SKYB, .16, .2, .02, .63, 1.13, -.13, 0, 0, .1);
    k.b(WHITE, .34, .012, .24, -.15, .982, .14, 0, .2, 0).b(CORAL, .05, .014, .05, -.03, .984, .06, 0, .2, 0).c(NAVY, .012, .012, .2, .1, .99, .22, 5, PI / 2, .6, 0)
      .c('#3f6fb0', .05, .04, .1, .62, 1.025, .12, 8); for (const [dx, c] of [[-.02, MUST], [.02, CORAL], [0, LEAF]]) k.c(c, .008, .008, .16, .62 + dx, 1.1, .12 + dx, 4, dx * 6, 0, dx * 8);
    pot(k, .62, 1.38, -.28, .08, .1); k.sl(LEAF, .11, .62, 1.56, -.28, 1, .9, 1); };
  DEF.f_bunk = k => { const P = '@wood#c89868';
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.b(P, .14, 2.9, .14, sx * 1.1, 1.45, sz * 1.62).s(WD, .09, sx * 1.1, 2.95, sz * 1.62);
    for (const [y, q] of [[.42, '#c8483c'], [1.85, '#3f6fb0']]) { k.b('@wood', 2.2, .16, 3.2, 0, y, 0).b(WHITE, 2.06, .2, 3.05, 0, y + .17, 0).b(q, 2.1, .1, 1.9, 0, y + .29, .52).sl('#ffffff', .45, 0, y + .33, -1.1, 1.6, .26, .62); for (const sz of [-1, 1]) k.b(P, 2.2, .5, .08, 0, y + .28, sz * 1.62); }
    for (const sx of [-1, 1]) k.b(P, .07, .1, 3.2, sx * 1.1, 2.42, 0).b(P, .07, .1, 3.2, sx * 1.1, .98, 0);
    for (const z of [.6, 1.1]) k.b(P, .06, 1.95, .06, 1.2, .98, z); for (let i = 0; i < 5; i++) k.b(P, .05, .05, .5, 1.2, .3 + i * .38, .85);
    for (const [x, z] of [[-.5, .2], [.3, .8], [.5, -.1]]) k.g(GOLD2, STAR(), x, 2.205, z, -PI / 2, 0, x * 2, .13); k.sl('#c89050', .16, -.6, 2.3, -.55, 1, 1.1, .9).sl('#c89050', .12, -.6, 2.5, -.55).s('#c89050', .05, -.69, 2.6, -.55).s('#c89050', .05, -.51, 2.6, -.55).s(IRON, .02, -.6, 2.5, -.44); };
  DEF.f_wardrobe = k => { const T = '#7ab8b0', T2 = '#5a9a92';
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.s(DK, .08, sx * .78, .07, sz * .3, 1, .9, 1);
    k.b(T, 1.8, 2.4, .8, 0, 1.34, 0).b(T2, 1.9, .1, .88, 0, 2.59, 0).b(T2, 1.86, .08, .84, 0, .16, 0);
    for (const s of [-1, 1]) k.b(T2, .8, 2.0, .03, s * .43, 1.36, .405).b(T, .6, .8, .02, s * .43, 1.82, .42).b(T, .6, .8, .02, s * .43, .9, .42).s(BRASS, .04, s * .08, 1.36, .44).g(CREAM, STAR(), s * .43, 1.82, .43, 0, 0, 0, .1);
    k.c('#f6a8c0', .3, .3, .22, -.4, 2.75, 0, 14).c('#e88aa0', .32, .32, .05, -.4, 2.86, 0, 14).t(WHITE, .302, .012, -.4, 2.74, 0, PI / 2).b('#b8703a', .6, .2, .4, .42, 2.74, 0).b(DK, .05, .21, .41, .26, 2.74, 0).b(DK, .05, .21, .41, .58, 2.74, 0).t(DK, .06, .014, .42, 2.86, 0, 0, 0, 0, PI); };
  DEF.f_closet = k => { const P = '@wood#e2c08c', P2 = '#b88858';   /* the closet every home starts with (shops.js opens it) */
    k.b(P, 1.3, 2.2, .72, 0, 1.2, 0).b(P2, 1.4, .1, .8, 0, 2.35, 0).b(P2, 1.36, .1, .76, 0, .08, 0);
    for (const s of [-1, 1]) k.b('@wood#d8b584', .58, 1.86, .03, s * .31, 1.24, .37).s(BRASS, .04, s * .07, 1.24, .4);
    k.b('#e8604c', .05, .5, .03, 0, .6, .385).c('#f4e19a', .34, .36, .04, .2, 2.42, 0, 14).c('#f4e19a', .19, .21, .16, .2, 2.5, 0, 12).c('#c8443a', .215, .215, .04, .2, 2.45, 0, 12); };
  DEF.f_storechest = k => { const P = '@wood#c89858', P2 = '#8a6240';   /* the storage chest every home is given (bagui.js opens it) */
    k.b(P, 1.3, .56, .8, 0, .33, 0).b(P2, 1.36, .08, .86, 0, .05, 0).b('@wood#d8ac6c', 1.34, .2, .84, 0, .71, 0).b(P2, 1.36, .05, .86, 0, .6, 0);
    for (const s of [-1, 1]) k.b(BRASS, .1, .78, .83, s * .5, .42, 0).b(BRASS, .12, .12, .04, s * .6, .12, .4);
    k.b(BRASS, .16, .2, .04, 0, .56, .42).s('#4a3526', .03, 0, .52, .45); };
  DEF.f_drawers = k => { const cols = ['#f6c8c0', '#bfe3d2', '#f6e0a0']; legs(k, WD, .58, .32, .12, .05); k.b('@wood#f6ecd6', 1.3, .96, .8, 0, .6, 0).b('@wood', 1.4, .06, .88, 0, 1.11, 0);
    cols.forEach((c, i) => { const y = .28 + i * .3; k.b(c, 1.16, .26, .03, 0, y, .405); for (const s of [-1, 1]) k.s(BRASS, .035, s * .3, y, .43); });
    k.c(SKYB, .07, .1, .22, -.42, 1.25, 0, 10); for (const [dx, h, c] of [[-.04, .22, '#f6c840'], [.04, .3, CORAL], [0, .36, '#f6a8c0']]) { k.c(LEAF, .008, .008, h, -.42 + dx, 1.36 + h / 2, dx, 4); flower(k, -.42 + dx, 1.36 + h, dx, c, .04); }
    k.b(BRASS, .24, .3, .03, .35, 1.3, -.12, -.15, -.3, 0).b(SKYB, .18, .24, .012, .356, 1.3, -.105, -.15, -.3, 0).g('#f6d0c0', gCyl(0, .06, .14, 8), .0, 1.17, .2, 0, 0, -1.3).c(BRASS, .08, .06, .05, .05, 1.165, -.05, 10); };
  DEF.f_rug_wave = rug('wave', 256, 176, () => geo('rugh', () => new THREE.PlaneGeometry(2.94, 1.94)), { alphaTest: .5 });
  DEF.f_toy_horse = k => { const T = TEAL, T2 = '#8fd0c0', Y = '@wood#e8c070';
    for (const s of [-1, 1]) k.t(Y, .95, .04, 0, .97, s * .22, 0, 0, -PI / 2 - .7, 1.4); k.b(Y, .1, .04, .5, -.4, .13, 0).b(Y, .1, .04, .5, .4, .13, 0).b(Y, .1, .04, .5, 0, .05, 0).c(Y, .045, .045, .3, 0, .2, 0, 6).c(Y, .045, .045, .26, -.4, .27, 0, 6).b(CORAL, .38, .07, .42, -.4, .43, 0);
    [[-.1, .44, .13], [-.04, .62, .18], [.02, .82, .22], [.03, 1.04, .19], [0, 1.22, .15]].forEach(([x, y, r]) => k.sl(T, r, x, y, 0, 1, 1, .8));
    k.sl(T2, .17, .12, .84, 0, .55, 1.7, .62).t(T, .11, .05, -.2, .36, 0, 0, 0, -.3, PI * 1.5).sl(T, .17, .08, 1.38, 0, 1.15, .9, .8).c(T, .035, .055, .3, .31, 1.3, 0, 8, 0, 0, -PI / 2 - .3).c(T2, .05, .04, .04, .46, 1.255, 0, 8, 0, 0, -PI / 2 - .3);
    for (const s of [-1, 1]) k.s(WHITE, .04, .15, 1.44, s * .11).s(IRON, .02, .17, 1.45, s * .13).s(CORAL, .035, .03, 1.12, s * .26); for (let i = 0; i < 3; i++) k.g(MUST, P4(), -.02 - i * .08, 1.56 - i * .06, 0, 0, 0, .3 + i * .25, .06, .14, .02);
    k.g(MUST, P4(), -.22, .92, 0, 0, 0, 1.1, .13, .24, .02).c(Y, .02, .02, .52, .03, 1.12, 0, 6, PI / 2); };
  DEF.f_checkers = k => { k.c(WD, .3, .34, .05, 0, .025, 0, 12).c(WD, .1, .16, .4, 0, .22, 0, 8).b('@wood', .8, .06, .8, 0, .43, 0).b(CREAM, .7, .012, .7, 0, .462, 0);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) if ((i + j) % 2) k.b('#5a4030', .0875, .01, .0875, -.306 + i * .0875, .466, -.306 + j * .0875);
    for (const [j, c] of [[0, '#f6d0c0'], [1, '#f6d0c0'], [6, '#6a7884'], [7, '#6a7884']]) for (let m = 0; m < 3; m++) k.c(c, .03, .034, .022, -.306 + ((j % 2 ? 0 : 1) + m * 2 + (j > 5 ? 2 : 0)) * .0875, .482, -.306 + j * .0875, 8);
    k.sl(CORAL, .24, 0, .08, .5, 1, .33, .9).sl(TEAL, .24, 0, .08, -.5, 1, .33, .9).s(BRASS, .025, 0, .16, .5).s(BRASS, .025, 0, .16, -.5); };
  DEF.f_ukulele = k => { const U = '@wood#d8a058';
    k.b(WD, .5, .05, .42, 0, .025, 0).b(WD, .44, .05, .12, 0, .2, .06); for (const s of [-1, 1]) k.b(WD, .04, .74, .04, s * .18, .4, -.1, -.22).b(WD, .04, .2, .04, s * .18, .12, .06);
    k.push(0, .22, .04, -.22, 0, 0).c(U, .2, .2, .09, 0, .2, 0, 16, PI / 2).c(U, .15, .15, .09, 0, .46, 0, 14, PI / 2).c('#3a2a20', .055, .055, .01, 0, .38, .046, 10, PI / 2).b(WAL2, .07, .5, .03, 0, .82, .03).b(WAL2, .1, .14, .03, 0, 1.12, .03).b(WAL2, .12, .02, .02, 0, .14, .05);
    for (const s of [-1, 1]) k.c(CREAM, .012, .012, .05, s * .07, 1.1, .03, 5, 0, 0, PI / 2).c(CREAM, .012, .012, .05, s * .07, 1.15, .03, 5, 0, 0, PI / 2).c(WHITE, .003, .003, .98, s * .018, .63, .052, 3);
    k.pop(); book(k, CORAL, .2, .03, .14, .13, .05, -.12, .3); k.t(PINK, .09, .03, -.18, .78, -.14, .3, 0, 0).t('#f6c840', .09, .03, .18, .78, -.14, .3, 0, 0); };
  DEF.f_tacklechest = k => { const G = '#4a8a5a', G2 = '#3a7048';
    k.b(G, 1.1, .4, .6, 0, .2, 0).b(G2, 1.14, .05, .64, 0, .4, 0).push(0, .43, -.3, -1.85, 0, 0).b(G, 1.1, .06, .6, 0, 0, .3).b(G2, .3, .03, .1, 0, .04, .3).pop();
    for (const s of [-1, 1]) k.b(BRASS, .08, .1, .02, s * .35, .3, .31).b(TIN, .03, .34, .03, s * .5, .56, .0, .5);
    k.b(TIN, 1.0, .05, .26, 0, .5, .2).b(TIN, 1.0, .05, .26, 0, .66, -.02).b('#7a8890', .02, .06, .26, -.17, .52, .2).b('#7a8890', .02, .06, .26, .17, .52, .2).b('#7a8890', .02, .06, .26, 0, .68, -.02);
    k.s(CORAL, .05, -.36, .58, .2).s(WHITE, .05, -.36, .555, .2, 1, .5, 1).s('#f6c840', .045, -.26, .57, .22).g('#6ab8e0', P4(), 0, .55, .2, 0, 0, PI / 2, .03, .1, .01).g(PINK, P4(), .06, .55, .24, 0, .5, PI / 2, .03, .1, .01).s(MUST, .03, .32, .55, .2, 1.6, .6, 1).s('#8fc878', .03, .4, .55, .24, 1.6, .6, 1)
      .c(IRON, .09, .09, .06, -.28, .76, -.02, 12, PI / 2).c(MUST, .06, .06, .07, -.28, .76, -.02, 10, PI / 2).c(IRON, .008, .008, .1, -.22, .76, .04, 4, PI / 2).c(MUST, .07, .07, .1, .3, .74, -.02, 10).c(WHITE, .075, .075, .012, .3, .795, -.02, 10); };
  DEF.f_modelboat = k => { legs(k, WAL, .56, .26, .8, .04); k.b(WAL, 1.3, .06, .66, 0, .83, 0).b(WAL, 1.2, .1, .56, 0, .75, 0).s(BRASS, .03, 0, .75, .29);
    for (const s of [-1, 1]) k.b(WD, .05, .16, .28, s * .26, .94, 0);
    k.hs('#c8443a', .2, 0, 1.16, 0, 2.6, .9, .8, PI).g('@wood#e8c890', gCyl(1, 1, 1, 16), 0, 1.165, 0, 0, 0, 0, .52, .02, .16).b(WHITE, .2, .08, .12, -.14, 1.22, 0).b(NAVY, .22, .02, .14, -.14, 1.27, 0)
      .c(DK, .012, .012, .86, .05, 1.6, 0, 5).g('=#fff8ec', P4(), -.13, 1.62, 0, 0, 0, 0, .17, .62, .008).g('=#fff8ec', P4(), .22, 1.52, 0, 0, 0, 0, .13, .46, .008).b(CORAL, .1, .05, .006, .0, 2.0, 0).c(ROPE, .004, .004, .7, .28, 1.6, 0, 3, 0, 0, .62); };
  DEF.w_rods = k => { for (const s of [-1, 1]) { k.b(WD, .1, .7, .05, s * .7, 0, .025); for (const y of [.2, -.1]) k.b(WD, .06, .04, .14, s * .7, y - .03, .09).b(WD, .06, .08, .03, s * .7, y, .15); }
    k.c('#8a5a3a', .012, .02, 1.9, 0, .22, .1, 6, 0, 0, PI / 2).c('#c8a070', .03, .03, .3, .78, .22, .1, 8, 0, 0, PI / 2).c(BRASS, .05, .05, .04, .56, .17, .1, 8, PI / 2)
      .c('#3f6fb0', .012, .02, 1.8, 0, -.08, .1, 6, 0, 0, -PI / 2).c('#c8a070', .03, .03, .3, -.76, -.08, .1, 8, 0, 0, PI / 2).c(IRON, .05, .05, .04, -.54, -.13, .1, 8, PI / 2)
      .c(WHITE, .004, .004, .3, .3, -.23, .1, 3).s(CORAL, .05, .3, -.4, .1).s(WHITE, .05, .3, -.425, .1, 1, .5, 1).t('#8a6a4a', .15, .014, -.25, -.5, .08).c('#8a6a4a', .014, .014, .2, -.25, -.26, .08, 5).g('=#e0d8c0', gCyl(.15, 0, .26, 8, true), -.25, -.6, .08, 0, 0, 0, 1, 1, .3); };
  DEF.f_bucket = k => { k.c(TIN, .26, .2, .4, -.1, .2, .05, 14).t('#7a8890', .26, .016, -.1, .4, .05, PI / 2).c('#6ec6e0', .23, .23, .01, -.1, .36, .05, 12).t('#7a8890', .26, .012, -.1, .4, .05, 0, 0, 0, PI).c(WD, .025, .025, .12, -.1, .66, .05, 6, 0, 0, PI / 2)
      .g('=#f6a24a', P4(), -.06, .46, .0, PI, .3, 0, .1, .18, .025).g('=#8fc0d8', P4(), -.2, .44, .1, PI, -.5, 0, .08, .15, .02)
      .c('@wood', .018, .018, 1.3, .3, .64, -.22, 6, 0, 0, .22).t('#8a6a4a', .16, .014, .13, 1.4, -.22, 0, 0, .22).g('=#e0d8c0', gCyl(.16, 0, .3, 8, true), .16, 1.26, -.22, 0, 0, .22, 1, 1, .4)
      .c(CORAL, .09, .09, .08, .28, .04, .3, 10).c(MUST, .092, .092, .015, .28, .087, .3, 10).s(CORAL, .045, -.34, .045, .36).s(WHITE, .045, -.34, .025, .36, 1, .5, 1); };
  DEF.f_boots = k => { k.b('@wood', .9, .05, .4, 0, .16, 0); for (const s of [-1, 1]) k.b(WD, .06, .16, .4, s * .4, .08, 0);
    const boot = (x, z, c, ry) => k.push(x, .185, z, 0, ry, 0).c(c, .075, .07, .32, 0, .2, -.03, 10).s(c, .08, 0, .05, .04, .9, .6, 1.5).t(WHITE, .075, .014, 0, .36, -.03, PI / 2).pop();
    boot(-.3, 0, '#f6c840', .1); boot(-.13, 0, '#f6c840', -.1); boot(.1, 0, CORAL, .05); boot(.26, .02, CORAL, .3);
    k.st(NAVY2, 'n', .07, .85, .42, 0, -.3, PI / 2, .12, 1, 1, 8).c(MUST, .012, .012, .12, .42, .92, -.2, 5).t(MUST, .04, .012, .42, 1.0, -.16, 0, PI / 2, 0, PI).b('#c8443a', .8, .012, .3, 0, .006, .34).b(CREAM, .7, .013, .04, 0, .007, .34); };
  DEF.w_painting_light = k => painting(k, '@wood#f6f0e0', 'light', false);
  DEF.w_fishprint = k => { for (let i = 0; i < 3; i++) { const x = (i - 1) * .62; for (const s of [-1, 1]) k.b(DK, .6, .05, .06, x, s * .34, .03).b(DK, .05, .72, .06, x + s * .275, 0, .03); } k.c(WD, .02, .02, .06, 0, .44, .03, 5, PI / 2);
    return { fin: g => mesh(g, geo('prnt', () => new THREE.PlaneGeometry(1.8, .68)), mapMat('pic_prints', pic('prints', 256, 96), { alphaTest: .5 }), 0, 0, .02) }; };
  DEF.w_window_bay = k => { const Wd = '@wood#f6f0e0';
    k.b(Wd, 2.4, .1, .1, 0, .65, .05).b(Wd, 2.4, .1, .1, 0, -.65, .05).b(Wd, 2.2, .04, .05, 0, .22, .045).b('@wood#c89868', 2.5, .07, .3, 0, -.72, .15); for (const x of [-1.15, -.38, .38, 1.15]) k.b(Wd, .1, 1.3, .1, x, 0, .05);
    for (const s of [-1, 1]) { k.b(CORAL, .3, 1.22, .04, s * 1.06, 0, .13); for (const y of [.4, .1, -.2, -.5]) k.b(WHITE, .31, .05, .045, s * 1.06, y, .13); k.b(MUST, .34, .06, .06, s * 1.06, -.36, .14); }
    k.b(CORAL, 2.5, .16, .1, 0, .76, .11); for (let i = 0; i < 9; i++) k.sx(CORAL, .14, -1.12 + i * .28, .68, .12, 1, .5, .3);
    pot(k, -.6, -.685, .18, .08, .1); k.sl(LEAF, .1, -.6, -.5, .18, 1, .9, 1); flower(k, -.6, -.4, .18, '#f6a8c0', .04);
    k.sl('#f0a83a', .14, .25, -.6, .17, 1.5, .7, .9).s('#f0a83a', .09, .46, -.58, .19).n('#f0a83a', .035, .06, .42, -.5, .19, 4).n('#f0a83a', .035, .06, .5, -.5, .19, 4).t('#f0a83a', .1, .028, .1, -.64, .22, PI / 2, 0, 1.2, PI).s('#fff6dc', .05, .5, -.6, .25, 1, .7, .6);
    return { fin: g => mesh(g, geo('bayg', () => new THREE.PlaneGeometry(2.24, 1.24)), skyMat(), 0, 0, .02) }; };

  /* ---- seasonal ---- */
  DEF.f_sp_seedtray = k => { crate(k, 0, 0, -.05, .62, .1, '#d8b080'); k.push(0, .62, -.05, 0, .1, 0).b(DK, .6, .06, .44, 0, .03, 0).b('#6a4a30', .54, .02, .38, 0, .065, 0);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const x = -.2 + i * .135, z = -.13 + j * .13, h = .05 + rnd() * .07; k.c(LEAF2, .006, .006, h, x, .07 + h / 2, z, 4).sx(i % 2 ? LEAF : LEAF2, .03, x - .02, .07 + h, z, 1, .4, .7).sx(LEAF, .03, x + .02, .07 + h, z, 1, .4, .7); }
    for (let j = 0; j < 3; j++) k.b(CREAM, .03, .09, .006, .27, .1, -.13 + j * .13); k.pop(); wcan(k, .3, 0, .33, .8, SKYB, .7); k.b(MUST, .12, .006, .16, -.3, .004, .36, 0, .4, 0).b(CORAL, .12, .006, .16, -.2, .008, .4, 0, -.2, 0); };
  DEF.f_sp_blossom = k => { k.c(WHITE, .16, .2, .1, 0, .05, 0, 12).sl(SKYB, .26, 0, .38, 0, 1, 1.15, 1).c(SKYB, .12, .16, .2, 0, .72, 0, 12).t(WHITE, .125, .02, 0, .82, 0, PI / 2).t(WHITE, .262, .014, 0, .38, 0, PI / 2).t(WHITE, .2, .012, 0, .56, 0, PI / 2);
    for (let i = 0; i < 5; i++) { const a = i * TAU / 5 + .4, tl = .12 + rnd() * .22, L = .9 + rnd() * .45; k.push(0, .8, 0, 0, a, -tl).c('@bark', .012, .022, L, 0, L / 2, 0, 5).c('@bark', .008, .012, .3, .08, L * .6, 0, 4, 0, 0, -.6);
      for (let j = 0; j < 6; j++) { const y = L * (.3 + j * .14); k.sx(j % 2 ? PINK : PINK2, .055 + rnd() * .03, (rnd() - .5) * .12 + (j === 3 ? .16 : 0), y, (rnd() - .5) * .12); } k.pop(); } };
  DEF.f_sp_nestbox = k => { k.c('@bark', .05, .07, 1.5, 0, .75, 0, 8).sl(LEAF, .16, .1, .04, .08, 1.2, .3, 1).sl(LEAF2, .12, -.12, .04, -.05, 1, .3, 1).b('@wood', .5, .05, .44, 0, 1.52, 0).b(CREAM, .36, .4, .32, 0, 1.74, 0); roof(k, '#c8443a', .54, .46, .24, 0, 1.94, 0);
    k.c('#3a2a20', .07, .07, .02, 0, 1.78, .162, 10, PI / 2).c(WD, .015, .015, .12, 0, 1.64, .2, 5, PI / 2).s(MUST, .1, 0, 1.57, .12, 1.2, .3, .8)
      .s(SKYB, .07, .1, 2.24, 0, 1.2, 1, 1).s(SKYB, .05, .17, 2.3, 0).n(MUST, .02, .05, .23, 2.3, 0, 4, 0, 0, -PI / 2).g(SKYB, P4(), .0, 2.26, 0, 0, 0, 1.2, .03, .1, .01).s(IRON, .012, .19, 2.32, .04).s(IRON, .012, .19, 2.32, -.04);
    for (const [x, y, z] of [[.06, 1.1, .05], [-.05, .8, .04], [.05, .5, -.04]]) flower(k, x, y, z, PINK, .035); };
  DEF.f_su_deckchair = k => { const Wc = '@wood#c89868', pt = u => [1.25 - u * .83 - .13 * Math.sin(PI * u), -.5 + u * 1.05];
    for (const s of [-1, 1]) k.c(Wc, .03, .03, 1.224, s * .38, .21, -.025, 6, 1.22).c(Wc, .03, .03, 1.6, s * .38, .625, 0, 6, -.675);
    k.c(Wc, .028, .028, .8, 0, 1.25, -.5, 6, 0, 0, PI / 2).c(Wc, .028, .028, .8, 0, .42, .55, 6, 0, 0, PI / 2).c(Wc, .028, .028, .8, 0, .02, -.58, 6, 0, 0, PI / 2);
    for (let i = 0; i < 8; i++) { const [y0, z0] = pt(i / 8), [y1, z1] = pt((i + 1) / 8); k.b(i % 2 ? WHITE : CORAL, .66, .02, Math.hypot(y1 - y0, z1 - z0) + .01, 0, (y0 + y1) / 2, (z0 + z1) / 2, Math.atan2(-(y1 - y0), z1 - z0)); }
    k.sl(WHITE, .15, 0, 1.12, -.34, 1.7, .5, .8, -.7); };
  DEF.f_su_pool = k => { [['#f6c840', .1], ['#6ab8e0', .27], [CORAL, .44]].forEach(([c, y]) => k.t(c, .82, .1, 0, y, 0, PI / 2)); k.c('#8fd8f0', .82, .82, .02, 0, .4, 0, 24).c('#6ab8e0', .8, .8, .02, 0, .03, 0, 20);
    k.s('#f6d040', .13, .3, .5, .1, 1.2, .9, 1).s('#f6d040', .09, .4, .63, .1).n('#f08a3a', .035, .08, .5, .62, .1, 5, 0, 0, -PI / 2).s(IRON, .015, .44, .66, .17).s(IRON, .015, .44, .66, .03).g('#f6d040', P4(), .18, .55, .1, 0, 0, .9, .04, .1, .04)
      .sl(WHITE, .2, -.35, .58, -.2).sl(CORAL, .203, -.35, .58, -.2, 1, 1, .34).sl(SKYB, .203, -.35, .58, -.2, .34, 1, 1).t(WHITE, .22, .008, .32, .412, .12, PI / 2).t(WHITE, .3, .008, -.35, .412, -.2, PI / 2); };
  DEF.f_su_parasol = k => { k.c(WHITE, .3, .36, .06, 0, .03, 0, 14).c(WHITE, .035, .035, 2.5, 0, 1.28, 0, 8).c(WHITE, .6, .58, .05, 0, .92, 0, 20).s(BRASS, .05, 0, 2.64, 0);
    for (let i = 0; i < 8; i++) k.g('=' + (i % 2 ? CORAL : WHITE), gCyl(0, .74, .42, 8, true, i * TAU / 8, TAU / 8), 0, 2.4, 0);
    for (const [x, z] of [[.3, .2], [-.25, -.28]]) k.c('#f6e08a', .055, .045, .14, x, 1.02, z, 8).c(CORAL, .008, .008, .2, x + .02, 1.1, z, 4, 0, 0, .3).c('#f6d040', .04, .04, .008, x + .05, 1.09, z, 8, PI / 2);
    k.c('#f6e08a', .09, .08, .22, -.3, 1.06, .22, 10).t(WHITE, .06, .014, -.42, 1.08, .22).c(WHITE, .095, .095, .012, -.3, 1.175, .22, 10).s('#f6d040', .05, .2, .98, -.25, 1.2, 1, 1); };
  DEF.w_su_kite = k => { k.push(0, .2, .05, 0, 0, .25).g('=' + CORAL, P4(), 0, .2, 0, 0, 0, 0, .36, .4, .012).g('=' + MUST, P4(), 0, -.3, 0, PI, 0, 0, .36, .6, .012).b(WD, .02, 1.0, .02, 0, -.1, .012).b(WD, .72, .02, .02, 0, 0, .012).s(SKYB, .08, 0, 0, .02, 1, 1, .2).pop();
    for (let i = 0; i < 5; i++) { const x = .14 - i * .07 + Math.sin(i * 1.7) * .06, y = -.48 - i * .12; k.s([SKYB, CORAL, MUST, '#8fc878', PINK][i], .05, x, y, .05, 1.6, .6, .3, 0, 0, i * .9); if (i) k.seg(WHITE, x, y, .14 - (i - 1) * .07 + Math.sin((i - 1) * 1.7) * .06, y + .12, .04, .005); } k.c(WD, .02, .02, .06, 0, .64, .03, 5, PI / 2); };
  const pumpkin = (k, x, y, z, r, c, ry) => { k.push(x, y, z, 0, ry || 0, 0); for (let i = 0; i < 6; i++) { const a = i * PI / 3; k.sx(c, r * .62, Math.cos(a) * r * .42, r * .56, Math.sin(a) * r * .42, 1, .92, 1); } k.c('#6a8a3a', r * .08, r * .13, r * .34, 0, r * 1.18, 0, 5, 0, 0, .25).pop(); };
  DEF.f_au_pumpkins = k => { pumpkin(k, -.06, 0, -.08, .34, '#f08a2a', 0); pumpkin(k, -.04, .5, -.08, .24, '#f6a23a', .5); pumpkin(k, .28, 0, .26, .15, WHITE, 1); pumpkin(k, -.3, 0, .3, .13, '#d8742a', 2);
    for (const [x, z, c, r] of [[.1, .38, '#d8742a', .5], [.36, -.1, MUST, 2], [-.38, -.3, '#b8483a', 4]]) k.s(c, .09, x, .012, z, 1.3, .08, .7, 0, r, 0); };
  DEF.w_au_wreath = k => { k.t('@bark', .32, .05, 0, 0, .06).c(WD, .025, .025, .08, 0, .4, .04, 6, PI / 2); const cs = ['#d8742a', '#f0a83a', '#b8483a', '#e8c040', '#8a5a2a'];
    for (let i = 0; i < 16; i++) { const a = i * TAU / 16, r = .3 + (i % 2) * .06; k.sx(cs[i % 5], .09, Math.cos(a) * r, Math.sin(a) * r, .1 + (i % 3) * .015, 1.3, .6, .25, 0, 0, a + .6); }
    for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + .3; k.sx('#c8343a', .03, Math.cos(a) * .32, Math.sin(a) * .32, .15); } acorn(k, -.05, -.36, .15, 1.3, .3); acorn(k, .06, -.34, .15, 1.3, -.3);
    k.s(MUST, .08, -.07, .3, .16, 1, .6, .4, 0, 0, .4).s(MUST, .08, .07, .3, .16, 1, .6, .4, 0, 0, -.4).s(CORAL, .035, 0, .3, .18); };
  DEF.f_au_apples = k => { crate(k, -.1, 0, -.08, .6, .15, '#d8b080');
    for (let i = 0; i < 9; i++) { const x = -.28 + (i % 3) * .18 + rnd() * .03, z = -.26 + Math.floor(i / 3) * .18 + rnd() * .03; k.sx(i % 3 ? '#d8443a' : '#8fc050', .085, x, .62 + (i === 4 ? .1 : 0), z).c('#6a4a2a', .006, .006, .05, x, .71 + (i === 4 ? .1 : 0), z, 4); }
    k.s('#d8443a', .08, .34, .08, .3).c('#6a4a2a', .006, .006, .05, .34, .17, .3, 4).s(LEAF, .03, .36, .18, .3, 1.5, .3, .8)
      .c('#b8703a', .1, .13, .26, .33, .13, -.22, 10).c('#b8703a', .05, .09, .1, .33, .31, -.22, 8).t('#b8703a', .06, .018, .44, .24, -.22).c('#c8a070', .04, .04, .04, .33, .37, -.22, 6); };
  DEF.f_au_scarecrow = k => { pot(k, 0, 0, 0, .28, .3, '#b8703a'); k.sl(MUST, .22, 0, .32, 0, 1, .3, 1).c('@bark', .035, .04, 1.9, 0, 1.2, 0, 6).c('@bark', .03, .03, 1.3, 0, 1.65, 0, 6, 0, 0, PI / 2)
      .b('#c8483c', .5, .6, .26, 0, 1.5, 0).b('#3f6fb0', .14, .14, .01, .1, 1.4, .135).b(MUST, .12, .12, .01, -.12, 1.62, .135).b('#5a4030', .52, .05, .28, 0, 1.24, 0);
    for (const s of [-1, 1]) { k.c('#c8483c', .09, .09, .44, s * .45, 1.65, 0, 8, 0, 0, PI / 2); for (let i = 0; i < 3; i++) k.g(MUST, gCyl(0, .03, .2, 4), s * .74, 1.65 + (i - 1) * .03, (i - 1) * .04, 0, 0, -s * (PI / 2 + (i - 1) * .3)); for (let i = 0; i < 3; i++) k.g(MUST, gCyl(0, .03, .16, 4), s * .12 + (i - 1) * .05, 1.14, .05, PI, 0, (i - 1) * .2); }
    k.sl('#f0dcae', .22, 0, 2.05, 0).s(IRON, .03, -.08, 2.1, .2).s(IRON, .03, .08, 2.1, .2).n('#f08a3a', .03, .1, 0, 2.04, .24, 5, PI / 2).t(IRON, .08, .012, 0, 2.03, .2, -.15, 0, PI + .5, PI - 1)
      .c('#c8a050', .34, .34, .03, 0, 2.24, 0, 14).n('#c8a050', .2, .28, 0, 2.39, 0, 10).t(CORAL, .165, .02, 0, 2.27, 0, PI / 2)
      .s(NAVY2, .06, .5, 1.76, 0, 1.2, 1, 1).s(NAVY2, .045, .56, 1.81, 0).n(MUST, .018, .04, .61, 1.81, 0, 4, 0, 0, -PI / 2); };
  DEF.f_wi_fireplace = k => { const S1 = '#b9b0a0', S2 = '#d2c9b8', gr = ['#2f7a48', '#3f8a50'];
    k.b(S1, 2.3, .12, .9, 0, .06, 0).b(S2, 2.2, .4, .6, 0, 1.62, -.15).b(WAL, 2.4, .1, .74, 0, 1.87, -.1).b(S1, 1.5, 1.0, .5, 0, 2.42, -.2).b('#2a2422', 1.2, 1.3, .1, 0, .77, -.38).b('#2a2422', 1.2, .02, .5, 0, .13, -.12);
    for (const s of [-1, 1]) { k.b(S2, .5, 1.3, .6, s * .85, .77, -.15).b(S1, .3, .16, .02, s * .8, .5, .155).b(S1, .24, .14, .02, s * .92, .95, .155).b(S1, .26, .15, .02, s * .78, 1.2, .155).c(CREAM, .03, .03, .16, s * .95, 2.0, -.05, 6).s('*#ffe090', .028, s * .95, 2.11, -.05, 1, 1.4, 1); }
    k.c('@bark', .09, .09, .8, 0, .23, -.1, 8, 0, .2, PI / 2).c('@bark', .08, .08, .7, .05, .26, -.2, 8, 0, -.3, PI / 2).c('@bark', .07, .07, .6, -.02, .38, -.15, 8, 0, .1, PI / 2)
      .n('*#ffb040', .16, .42, -.1, .6, -.14, 6).n('*#ffd060', .1, .3, .12, .56, -.1, 6).n('*#ff8a30', .12, .36, .22, .56, -.16, 6).n('*#ffd060', .08, .24, -.26, .5, -.1, 6);
    for (let i = 0; i < 11; i++) { const x = -1.1 + i * .22; k.sx(gr[i % 2], .11, x, 1.95 - Math.abs(Math.sin(i * PI / 5)) * .05, .2, 1.2, .8, 1); if (i % 2) k.sx('#c8343a', .035, x, 1.97, .3); else k.sx('*#ffe090', .03, x + .05, 2.02, .27); }
    [[-.6, CORAL], [0, '#3f8a50'], [.6, CORAL]].forEach(([x, c]) => k.b(c, .14, .26, .05, x, 1.62, .2).s(c, .09, x + .05, 1.48, .2, 1.3, .8, .5).b(WHITE, .16, .07, .06, x, 1.77, .2));
    return { glow: ['#ff8a20', 1] }; };
  DEF.f_wi_sledge = k => { const Rd = '#c8443a';
    for (const s of [-1, 1]) { k.b(Rd, .05, .05, 1.4, s * .3, .03, -.1).t(Rd, .25, .028, s * .3, .28, .6, 0, PI / 2, -1.4 * PI, .9 * PI); for (const z of [-.6, 0, .45]) k.b(Rd, .04, .22, .04, s * .3, .15, z); }
    for (let i = 0; i < 4; i++) k.b('@wood', .16, .04, 1.3, -.27 + i * .18, .28, -.1); for (const z of [-.6, .3]) k.b(Rd, .7, .04, .06, 0, .25, z); k.c(Rd, .02, .02, .62, 0, .5, .72, 5, 0, 0, PI / 2).t(ROPE, .2, .015, 0, .3, .62, 1.2, 0, 0, PI);
    k.b('#5a9a70', .34, .26, .34, 0, .43, -.42).b(CORAL, .36, .27, .06, 0, .43, -.42).b(CORAL, .06, .27, .36, 0, .43, -.42).s(CORAL, .06, -.05, .59, -.42, 1.3, .7, .6).s(CORAL, .06, .05, .59, -.42, 1.3, .7, .6)
      .b(SKYB, .5, .1, .4, 0, .35, .12).b(WHITE, .51, .03, .41, 0, .37, .12).b(SKYB, .5, .08, .36, 0, .44, .12); };
  DEF.f_wi_snowman = k => { k.c(SKYB, .42, .44, .05, 0, .025, 0, 16).sl(SNOW, .36, 0, .36, 0, 1, .9, 1).sl(SNOW, .26, 0, .84, 0).sl(SNOW, .19, 0, 1.2, 0)
      .n('#f08a3a', .035, .16, 0, 1.2, .24, 5, PI / 2).s(IRON, .025, -.07, 1.27, .16).s(IRON, .025, .07, 1.27, .16).s(IRON, .03, 0, .9, .25).s(IRON, .03, 0, .76, .255);
    for (let i = 0; i < 5; i++) k.s(IRON, .014, -.06 + i * .03, 1.13 - Math.sin(i * PI / 4) * .025, .175);
    k.t(CORAL, .17, .05, 0, 1.05, 0, PI / 2).b(CORAL, .09, .3, .04, .12, .9, .2, 0, 0, -.2).b(WHITE, .092, .04, .042, .14, .8, .2, 0, 0, -.2).c(TIN, .13, .17, .2, .03, 1.45, 0, 10, 0, 0, -.15).t('#7a8890', .17, .012, .016, 1.36, 0, PI / 2, -.15, 0);
    k.st('@bark', 'c', .015, .46, .22, .9, 0, 0, -1.0, 1, 1, 5).st('@bark', 'c', .015, .46, -.22, .9, 0, PI, -1.0, 1, 1, 5).s(SNOW, .1, .3, .05, .3, 1, .5, 1); };
  DEF.f_wi_tree = k => { const bc = ['*#ff8a8a', '*#ffd870', '*#8ad8ff', '*#ffb0e0', '*#a8f0a0'];
    k.c('@wood#c8443a', .3, .24, .3, 0, .15, 0, 12).t(BRASS, .3, .015, 0, .3, 0, PI / 2).c('@bark', .07, .08, .4, 0, .45, 0, 6);
    [[.66, .8, .5], [.52, .7, 1.0], [.38, .6, 1.45], [.24, .5, 1.85]].forEach(([r, h, y], i) => k.n(i % 2 ? '#2f7a48' : '#3f8a50', r, h, 0, y + h / 2, 0, 10));
    for (let i = 0; i < 16; i++) { const u = i / 16, a = i * 2.4, y = .62 + u * 1.5, R = .6 * (1 - u * .78) * (1 - ((y - .5) % .45) * .5); k.sx(bc[i % 5], .05, Math.cos(a) * R, y, Math.sin(a) * R); }
    k.g('*#ffe070', STAR(), 0, 2.42, 0, 0, 0, 0, .13).b(CORAL, .26, .2, .26, .46, .1, .36, 0, .3, 0).b(WHITE, .27, .21, .05, .46, .1, .36, 0, .3, 0).b(SKYB, .2, .16, .2, -.48, .08, .3, 0, -.4, 0).b(MUST, .21, .17, .04, -.48, .08, .3, 0, -.4, 0).b('#8fc878', .18, .26, .18, .1, .13, .56, 0, .1, 0).b(CORAL, .19, .04, .19, .1, .2, .56, 0, .1, 0);
    return { glow: ['#ffc890', .6] }; };
  DEF.f_fest_lantern = k => { k.c(WD, .26, .3, .08, 0, .04, 0, 12).c('@wood', .04, .05, 2.4, 0, 1.25, 0, 8).b('@wood', .9, .05, .05, 0, 2.3, 0).b('@wood', .05, .05, .46, 0, 2.3, .2).s(BRASS, .06, 0, 2.5, 0);
    [[-.4, 0, '*#ff8a70', .26], [.4, 0, '*#ffd870', .34], [0, .4, '*#8ae0d0', .2]].forEach(([x, z, c, l]) => { const y = 2.28 - l - .17; k.c(ROPE, .006, .006, l, x, 2.28 - l / 2, z, 4).g(c, SPH_LO(), x, y, z, 0, 0, 0, .15, .17, .15).c(DK, .07, .07, .03, x, y + .16, z, 8).c(DK, .07, .07, .03, x, y - .16, z, 8).c(MUST, .008, .02, .14, x, y - .24, z, 5); });
    for (const [s, c] of [[-1, CORAL], [1, SKYB]]) k.b(c, .04, .7, .006, s * .12, 2.0, -.03, 0, 0, s * .22).b(MUST, .04, .5, .006, s * .07, 2.1, -.04, 0, 0, s * .1);
    return { glow: ['#ffb060', .8] }; };
  DEF.f_fest_cake = k => { k.c(WHITE, .62, .7, .9, 0, .45, 0, 20).c(CORAL, .64, .64, .04, 0, .92, 0, 20); for (let i = 0; i < 14; i++) { const a = i * TAU / 14; k.sx(MUST, .07, Math.cos(a) * .64, .88, Math.sin(a) * .64, 1, 1, .5, 0, -a + PI / 2, 0); }
    k.c(WHITE, .34, .34, .02, 0, .95, 0, 16).c('#f6c8c0', .28, .28, .16, 0, 1.04, 0, 16).c(CREAM, .2, .2, .14, 0, 1.19, 0, 14).c('#bfe3d2', .12, .12, .12, 0, 1.32, 0, 12).t(WHITE, .28, .022, 0, 1.12, 0, PI / 2).t(WHITE, .2, .02, 0, 1.26, 0, PI / 2).t(WHITE, .12, .018, 0, 1.38, 0, PI / 2);
    for (let i = 0; i < 6; i++) { const a = i * TAU / 6; k.sx(CORAL, .03, Math.cos(a) * .24, 1.14, Math.sin(a) * .24); if (i % 2) k.sx('#f6c840', .026, Math.cos(a) * .16, 1.28, Math.sin(a) * .16); }
    for (let i = 0; i < 3; i++) { const a = i * TAU / 3; k.c(MUST, .01, .01, .1, Math.cos(a) * .06, 1.43, Math.sin(a) * .06, 4).s('#ffd060', .018, Math.cos(a) * .06, 1.5, Math.sin(a) * .06, 1, 1.5, 1); }
    k.g(GOLD2, STAR(), 0, 1.5, 0, 0, 0, 0, .06).c(SKYB, .05, .04, .08, .44, .98, .2, 8).c(SKYB, .05, .04, .08, -.42, .98, -.22, 8).c(WHITE, .1, .08, .012, -.3, .946, .4, 10).c('#f6c8c0', .07, .07, .05, -.3, .975, .4, 3); };
  DEF.w_fest_banner = k => { k.c(WD, .03, .03, 2.9, 0, .3, .05, 6, 0, 0, PI / 2); for (const s of [-1, 1]) k.s(BRASS, .05, s * 1.45, .3, .05).c(MUST, .012, .025, .3, s * 1.4, .12, .05, 5);
    k.b(CORAL, 2.6, .5, .02, 0, .03, .04).b(MUST, 2.6, .05, .025, 0, .2, .042).b(MUST, 2.6, .03, .025, 0, -.17, .042);
    for (let i = 0; i < 7; i++) k.g('=' + (i % 2 ? MUST : CORAL), FLAG(), -1.11 + i * .37, -.37, .04, 0, 0, 0, 1.05, 1, .08);
    for (const x of [-.9, .9]) k.g(GOLD2, STAR(), x, .02, .06, 0, 0, .2, .12); fishFig(k, 0, .02, .08, .4, GOLD, GOLD2, 0); };

  /* ---- rarer pieces ---- */
  DEF.f_rare_clock = k => { const Wn = WAL, W2 = WAL2;
    k.b(W2, .8, .12, .56, 0, .06, 0).b(Wn, .7, .6, .48, 0, .42, 0).b(W2, .76, .06, .52, 0, .75, 0).b(Wn, .52, 1.2, .38, 0, 1.38, 0).b('#2a1c14', .34, 1.0, .02, 0, 1.38, .19).b(W2, .76, .06, .52, 0, 2.0, 0)
      .b(Wn, .72, .7, .46, 0, 2.38, 0).c(CREAM, .27, .27, .03, 0, 2.4, .235, 20, PI / 2).t(BRASS, .28, .025, 0, 2.4, .25).b(W2, .8, .07, .54, 0, 2.76, 0).t(W2, .18, .045, -.19, 2.8, .2, 0, 0, 0, PI).t(W2, .18, .045, .19, 2.8, .2, 0, 0, 0, PI).c(BRASS, .03, .04, .1, 0, 2.86, .2, 6).s(BRASS, .05, 0, 2.95, .2);
    for (let i = 0; i < 12; i++) { const a = i * TAU / 12; k.b('#4a3526', i % 3 ? .015 : .028, i % 3 ? .04 : .06, .01, Math.sin(a) * .22, 2.4 + Math.cos(a) * .22, .255, 0, 0, -a); }
    k.b('#4a3526', .025, .15, .01, .045, 2.445, .258, 0, 0, -.8).b('#4a3526', .03, .11, .01, -.04, 2.43, .258, 0, 0, .9).s(BRASS, .025, 0, 2.4, .265).s(BRASS, .02, .2, 1.38, .2).b(BRASS, .3, .04, .012, 0, .42, .246);
    return { fin: g => { g.userData.pend = part(g, 'gcp', q => q.c(BRASS, .01, .01, .7, 0, -.35, 0, 5).c(BRASS, .1, .1, .025, 0, -.72, 0, 14, PI / 2), 0, 1.86, .215); g.userData.hand = part(g, 'gch', q => q.b('#c8343a', .012, .2, .008, 0, .08, 0), 0, 2.4, .264); },
      anim: (g, t) => { g.userData.pend.rotation.z = Math.sin(t * PI) * .16; g.userData.hand.rotation.z = -Math.floor(t) * TAU / 60; } }; };
  DEF.f_rare_fountain = k => { const cs = ['#a89f90', '#c9c0b0', '#958c7e', '#d6cdbc'];
    for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + PI / 6; k.st(WAL, 'c', .04, .6, Math.cos(a) * .3, 0, -Math.sin(a) * .3, a, .15, 1, 1, 6, .03); }
    k.c(WAL, .36, .34, .05, 0, .6, 0, 14).hs('=#6aa8a0', .4, 0, .9, 0, 1, .65, 1, PI).t('#8fc8c0', .4, .025, 0, .9, 0, PI / 2).c('#8fd8f0', .37, .37, .01, 0, .86, 0, 18);
    [[.13, .9], [.1, .99], [.08, 1.06], [.055, 1.115]].forEach(([r, y], i) => k.sl(cs[i], r, -.05 + (i % 2) * .012, y, 0, 1.1, .55, 1));
    k.c('#9ab85a', .03, .03, .56, .22, 1.12, -.12, 6).c('#9ab85a', .025, .025, .32, .1, 1.3, -.06, 6, 0, .45, PI / 2 - .3).t('#7a9a48', .031, .008, .22, 1.2, -.12, PI / 2).c(LEAF, .07, .07, .008, .16, .868, .2, 8); flower(k, .16, .885, .2, PINK, .028);
    return { fin: g => { g.userData.drip = part(g, 'ftd', q => q.c('#c8eef8', .012, .016, .12, 0, -.06, 0, 5), -.04, 1.26, -.005); g.userData.rip = part(g, 'ftr', q => q.t('#e8f8fc', .1, .008, 0, 0, 0, PI / 2), .12, .872, -.12); },
      anim: (g, t) => { const u = (t * .8) % 1; g.userData.rip.scale.set(.4 + u * 1.4, 1, .4 + u * 1.4); g.userData.drip.scale.x = g.userData.drip.scale.z = .8 + Math.sin(t * 9) * .2; } }; };
  DEF.f_rare_musicbox = k => { const Rw = '@wood#9a4a4a';
    k.c(DK, .28, .32, .06, 0, .03, 0, 12).c(WAL, .05, .07, .62, 0, .37, 0, 8).s(WAL, .1, 0, .36, 0, 1, 1.2, 1).c(WAL, .42, .4, .06, 0, .71, 0, 18).c(CREAM, .3, .3, .01, 0, .745, 0, 14)
      .b(Rw, .5, .2, .36, 0, .85, 0).b(GOLD, .52, .02, .38, 0, .76, 0).b(GOLD, .52, .02, .38, 0, .95, 0).b('#f6c8c0', .44, .01, .3, 0, .958, 0)
      .push(0, .95, -.18, -1.9, 0, 0).b(Rw, .5, .04, .36, 0, 0, .18).b('#cfe8f0', .4, .01, .28, 0, -.022, .18).b(GOLD, .52, .042, .03, 0, 0, .35).pop()
      .c(BRASS, .012, .012, .12, .3, .85, .05, 5, 0, 0, PI / 2).c(BRASS, .01, .01, .08, .355, .82, .05, 5).s(GOLD2, .025, .355, .77, .05).c(GOLD, .1, .1, .015, 0, .968, 0, 12).g(GOLD2, STAR(), 0, .85, .182, 0, 0, 0, .05);
    return { fin: g => { g.userData.spin = part(g, 'mbx', q => { fishFig(q, 0, .17, 0, .24, GOLD, GOLD2, .5); q.c(GOLD, .008, .008, .1, 0, .05, 0, 4); }, 0, .975, 0); },
      anim: (g, t, dt, near) => { const u = g.userData, on = near < 2.6; if (on && !u.was && (!u.at || t - u.at > 12)) { u.at = t; try { if (window.NNAudio) NNAudio.sfx(NNAudio.musicbox ? 'musicbox' : 'chime'); } catch (e) {} } u.was = on; u.v = (u.v || 0) + ((on ? 1 : 0) - (u.v || 0)) * Math.min(1, (dt || 0) * 2); u.spin.rotation.y += (dt || 0) * 2.4 * u.v; } }; };
  DEF.f_piano = k => { const Wn = WAL, W2 = WAL2;
    k.b(Wn, 1.8, 1.3, .5, 0, .65, -.2).b(W2, 1.86, .06, .56, 0, 1.33, -.2).b(W2, 1.8, .16, .5, 0, .08, -.2).b(W2, 1.8, .08, .34, 0, .78, .2).b(WHITE, 1.6, .03, .24, 0, .835, .22).b(W2, .7, .03, .04, 0, 1.0, .06).b(CREAM, .5, .36, .012, 0, 1.2, .075, -.15);
    for (let i = 0; i < 20; i++) if (i % 7 !== 2 && i % 7 !== 6) k.b('#2a2422', .04, .03, .14, -.76 + i * .08, .86, .17); for (let i = 0; i < 3; i++) k.b('#4a3526', .4, .008, .014, 0, 1.3 - i * .09, .068 + i * .0136, -.15);
    for (const s of [-1, 1]) k.b(W2, .1, .7, .3, s * .85, .43, .18).c(BRASS, .06, .04, .03, s * .62, 1.375, -.2, 8).c(CREAM, .025, .025, .14, s * .62, 1.46, -.2, 6).s('#ffd060', .02, s * .62, 1.55, -.2, 1, 1.5, 1).b(BRASS, .05, .02, .14, s * .1, .03, .12);
    k.b(Wn, 1.7, .5, .02, 0, 1.02, .055).g(GOLD2, STAR(), 0, .4, .056, 0, 0, 0, .07); };
  DEF.f_rare_globe = k => { k.c(DK, .3, .34, .06, 0, .03, 0, 12).c(WAL, .06, .09, .5, 0, .31, 0, 8).c(WAL, .34, .3, .06, 0, .59, 0, 16).c('#7a2f3a', .34, .38, .16, 0, .7, 0, 18).t(GOLD, .345, .018, 0, .78, 0, PI / 2).b(GOLD, .2, .06, .01, 0, .7, .366)
      .hs(SNOW, .33, 0, .78, 0, 1, .3, 1).sl('#7ab86a', .14, -.06, .86, 0, 1.3, .6, 1).c(WHITE, .04, .055, .26, .08, .99, 0, 8).c(CORAL, .045, .05, .05, .08, .98, 0, 8).c(IRON, .05, .05, .02, .08, 1.13, 0, 8).s('#ffe090', .03, .08, 1.16, 0).n(CORAL, .05, .06, .08, 1.22, 0, 8)
      .n('#2f7a48', .08, .18, -.14, .96, .05, 6).n(SNOW, .05, .07, -.14, 1.06, .05, 6).b(CREAM, .09, .07, .08, -.04, .9, .16); roof(k, '#8a5a3a', .12, .1, .05, -.04, .935, .16);
    return { fin: g => { const m = mesh(g, SPH_HI(), glassMat(), 0, 1.06, 0); m.scale.setScalar(.4); m.renderOrder = 5; g.userData.snow = part(g, 'sgs', q => { for (let i = 0; i < 14; i++) { const a = i * 2.4, y = -.15 + (i * .37 % 1) * .4, r = .1 + (i * .53 % 1) * .16; q.s(WHITE, .012, Math.cos(a) * r, y, Math.sin(a) * r); } }, 0, 1.08, 0); },
      anim: (g, t) => { const s = g.userData.snow; s.rotation.y = t * .25; s.position.y = 1.08 + Math.sin(t * .6) * .03; } }; };
  DEF.f_rare_throne = k => { const Dw = '#d8cdb8', Dw2 = '#c2b6a0', SH = '#f6d0c0';
    k.b(Dw2, 1.0, .5, .9, 0, .25, .05).sl('#3f9a8c', .46, 0, .56, .1, 1, .25, .9).c(Dw, .1, .12, 1.3, 0, .1, .55, 8, 0, 0, PI / 2);
    for (let i = -3; i <= 3; i++) { const h = 2.45 - Math.abs(i) * .3 + rnd() * .15; k.b(i % 2 ? Dw : Dw2, .2, h, .1, i * .19, h / 2, -.45, 0, 0, (rnd() - .5) * .06).sx(WHITE, .035, i * .19, h * .62, -.39); }
    for (const s of [-1, 1]) { k.b(Dw, .2, .36, .9, s * .6, .68, .05).t(SH, .1, .05, s * .6, .92, .5, 0, PI / 2, 0).s(SH, .07, s * .6, .92, .5).st(PINK, 'c', .03, .34, s * .3, 2.0, -.45, s > 0 ? 0 : PI, -.4, 1, 1, 5, .02).s(PINK, .04, s * .44, 2.32, -.45).st(CORAL, 'c', .025, .26, s * .2, 2.2, -.44, s > 0 ? 0 : PI, -.25, 1, 1, 5, .016).s(CORAL, .035, s * .27, 2.46, -.44); }
    k.g(CORAL, STAR(), 0, 2.56, -.4, 0, 0, .2, .2).g('#f08a6a', STAR(), -.5, .12, .56, -PI / 2, 0, .4, .09).n(SH, .07, .16, .55, .08, .58, 6, 0, .4, -1.2).s(WHITE, .05, 0, 2.3, -.39).g(GOLD2, STAR(), 0, 1.5, -.39, 0, 0, 0, .1); };
  DEF.w_rare_glass = k => { const F = '#3a3634'; for (const s of [-1, 1]) k.b(F, .08, 1.06, .08, s * .6, -.25, .04); k.b(F, 1.34, .1, .14, 0, -.8, .07).t(F, .6, .045, 0, .27, .04, 0, 0, 0, PI);
    return { fin: g => mesh(g, geo('sglass', () => new THREE.PlaneGeometry(1.16, 1.6)), MC.sglass || (MC.sglass = new THREE.MeshBasicMaterial({ map: pic('glass', 128, 176), alphaTest: .5 })), 0, .03, .03) }; };
  DEF.f_rare_harp = k => { const top = x => 1.75 + (x + .34) / .62 * .3, bot = x => .14 + (.2 - x) / .331;
    k.b(WAL, .76, .08, .4, 0, .04, 0).b(GOLD, .64, .04, .3, 0, .1, 0).c(GOLD, .035, .045, 1.9, .3, 1.07, 0, 8).s(GOLD2, .07, .3, 2.06, 0).s(GOLD2, .06, .3, .16, 0)
      .b('@wood#e8c070', .1, 1.72, .2, -.07, .935, 0, 0, 0, .32).b(GOLD, .02, 1.72, .22, -.022, .95, 0, 0, 0, .32).seg(GOLD, -.36, 1.74, -.02, 1.84, 0, .035).seg(GOLD, -.02, 1.84, .3, 2.06, 0, .035).t(GOLD2, .07, .025, -.4, 1.8, 0).s(GOLD2, .04, -.4, 1.8, 0);
    for (let i = 0; i < 9; i++) { const x = -.27 + i * .058, y0 = bot(x), y1 = top(x); k.c(i % 3 ? WHITE : CORAL, .004, .004, y1 - y0, x, (y0 + y1) / 2, 0, 3); }
    k.n('#f6d0c0', .05, .1, -.22, .15, .13, 6, 0, .4, -1.2).s(WHITE, .03, -.12, .14, .14); };

  /* ---- for the tanks ---- */
  DEF.o_bridge = k => { for (const z of [-.07, .07]) k.t('#a8a090', .19, .035, 0, .02, z, 0, 0, 0, PI);
    for (let i = 0; i < 7; i++) { const a = PI * (i + .5) / 7; k.b(i % 2 ? '#b5ad9c' : '#958c7e', .09, .025, .2, Math.cos(a) * .22, .02 + Math.sin(a) * .22, 0, 0, 0, a + PI / 2); }
    for (const s of [-1, 1]) k.s('#958c7e', .08, s * .22, .03, 0, 1, .5, 1.6).s(LEAF, .05, s * .12, .22, .09, 1.2, .4, .6); };
  DEF.o_teapot = k => { k.s('#8a8272', .09, -.04, .015, .05, 1.3, .3, 1).push(.02, .11, 0, 0, .4, .4).s(WHITE, .11, 0, 0, 0, 1, .85, 1).t(SKYB, .105, .014, 0, 0, 0, PI / 2).c(WHITE, .02, .035, .13, .13, .03, 0, 6, 0, 0, -1.0).t(WHITE, .05, .014, -.13, 0, 0).s(SKYB, .05, 0, .09, 0, 1, .4, 1).s(WHITE, .018, 0, .115, 0).pop()
      .n('=#6ab86a', .02, .14, -.12, .07, -.04, 5).n('=#58a858', .018, .1, -.14, .05, .02, 5); };

  /* ---- for the loft ---- */
  DEF.f_loft_trunk = k => { const L = '#8a5a3a', L2 = '#6a4028';
    k.b(L, 1.2, .5, .7, 0, .27, 0).b(L2, 1.24, .05, .74, 0, .04, 0); for (const x of [-.4, .4]) k.b(L2, .08, .52, .72, x, .27, 0);
    k.push(0, .52, -.35, -.5, 0, 0).b(L, 1.2, .18, .7, 0, .09, .35).b(L2, .08, .2, .72, -.4, .09, .35).b(L2, .08, .2, .72, .4, .09, .35).b(BRASS, .12, .1, .02, 0, .04, .71).pop().sl('#e88aa0', .3, .1, .56, .12, 1.5, .4, .9).sl(WHITE, .2, -.3, .56, .16, 1.2, .4, .9);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.s(BRASS, .05, sx * .6, .06, sz * .35);
    k.b(MUST, .2, .14, .01, -.2, .3, .356).c(SKYB, .08, .08, .01, .2, .24, .356, 10, PI / 2).b(CORAL, .14, .1, .01, .12, .4, .356, 0, 0, .3).c(MUST, .06, .06, .9, -.68, .46, .1, 8, 0, 0, .08).c(CORAL, .062, .062, .06, -.69, .5, .1, 8, 0, 0, .08); };
  DEF.f_loft_easel = k => { const P = PINE;
    for (const s of [-1, 1]) k.st(P, 'c', .03, 1.9, s * .34, 0, .1, s > 0 ? 0 : PI, .17, 1, 1, 5); k.st(P, 'c', .03, 1.9, 0, 0, -.4, PI / 2, .26, 1, 1, 5);
    k.b(P, .8, .05, .14, 0, .85, .2).b(CREAM, .66, .8, .03, 0, 1.28, .2, -.06).s('#6ab8e0', .2, 0, 1.1, .235, 1.55, .5, .05).s('#f6d060', .08, .17, 1.5, .2, 1, 1, .1).s(CORAL, .11, -.04, 1.28, .225, 1.5, .8, .1).g(CORAL, P4(), -.24, 1.28, .225, 0, 0, -PI / 2, .08, .12, .01).s(WHITE, .02, .04, 1.3, .235)
      .c('@wood', .2, .2, .04, .28, .42, -.16, 12); for (let i = 0; i < 3; i++) { const a = i * TAU / 3; k.c(P, .02, .02, .4, .28 + Math.cos(a) * .13, .2, -.16 + Math.sin(a) * .13, 5); }
    k.c('@wood#e8c890', .13, .13, .012, .26, .446, -.14, 12); [CORAL, '#f6d060', '#6ab8e0', LEAF].forEach((c, i) => k.s(c, .025, .2 + i * .04, .456, -.2 + (i % 2) * .08, 1, .4, 1));
    k.c(SKYB, .045, .045, .12, .4, .5, -.22, 8).c(P, .006, .006, .2, .4, .62, -.22, 4, .2).c(P, .006, .006, .2, .41, .62, -.21, 4, -.2, 0, .2); };

  /* ================= fifteenth pass: what the visitors bring =================
     Furniture and wall pieces that only the travelling visitors carry (decordata.js rows with src 'visitor' and `from`;
     visitordata.js says who brings what). Same kit as everything above; ids start f_v_ / w_v_. Pieces that move return anim. */
  const vjar = (k, x, y, z, r, h, c, lid) => k.c(c || '#d8eef2', r, r, h, x, y + h / 2, z, 10).c(lid || BRASS, r * .82, r * .82, .04, x, y + h + .02, z, 10);
  const vwheel = (k, x, y, z, r, col) => { k.push(x, y, z).t(col || DK, r, r * .1, 0, 0, 0).c(col || DK, r * .16, r * .16, .08, 0, 0, 0, 8, PI / 2); for (let i = 0; i < 4; i++) k.c(col || DK, r * .05, r * .05, r * 2, 0, 0, 0, 4, 0, 0, i * PI / 4); return k.pop(); };
  const vheart = (k, x, y, z, s, col) => k.push(x, y, z, 0, 0, 0, s).sl(col, .44, -.3, .16, 0, 1, 1, .5).sl(col, .44, .3, .16, 0, 1, 1, .5).g(col, gCyl(.7, 0, .85, 8), 0, -.36, 0, 0, 0, 0, 1, 1, .45).pop();
  const vfish = (k, x, y, z, s, M, rz, ry) => k.push(x, y, z, 0, ry || 0, rz || 0, s).sl(M, .3, 0, 0, 0, 1.5, .75, .4).g(M, P4(), -.56, 0, 0, 0, 0, -PI / 2, .22, .3, .05).sx('#3a2a20', .03, .3, .05, .1).sx('#3a2a20', .03, .3, .05, -.1).pop();
  const vparcel = (k, x, y, z, w, h, d, col, rib, ry) => k.push(x, y, z, 0, ry || 0, 0).b(col, w, h, d, 0, h / 2, 0).b(rib, w + .012, h + .012, d * .16, 0, h / 2, 0).b(rib, w * .16, h + .012, d + .012, 0, h / 2, 0).sx(rib, .05, -.04, h + .03, 0, 1.4, .7, .7).sx(rib, .05, .04, h + .03, 0, 1.4, .7, .7).pop();
  const vcandle = (k, x, y, z, h) => k.c(BRASS, .05, .06, .03, x, y + .015, z, 8).c(CREAM, .025, .028, h, x, y + .03 + h / 2, z, 6).g('*#ffd870', SPH_XL(), x, y + .07 + h, z, 0, 0, 0, .025, .05, .025);

  /* ---- Marlowe, deep sea ---- */
  DEF.f_v_binnacle = k => { k.c(WAL, .3, .36, .1, 0, .05, 0, 8).c(WAL, .2, .26, .9, 0, .55, 0, 8).c(WAL2, .3, .22, .1, 0, 1.03, 0, 8).c(BRASS, .27, .29, .12, 0, 1.14, 0, 14).hs(BRASS, .27, 0, 1.2, 0, 1, .9, 1).c('*#fff0c0', .12, .12, .02, 0, 1.33, .19, 12, PI / 2 - .7).s(BRASS, .04, 0, 1.46, 0);
    for (const s of [-1, 1]) k.b(WAL2, .2, .05, .1, s * .3, 1.08, 0).s(s > 0 ? '#c8343a' : '#3a8a4a', .12, s * .38, 1.12, 0); k.t(ROPE, .3, .03, 0, .12, 0, PI / 2); return { glow: ['#ffd890', .6] }; };
  PIC.v_fathoms = (g, w, h) => { g.fillStyle = grad(g, 0, 0, 0, h, ['#bfe6f0', '#5aa8c8', '#2a5a88', '#14284a']); g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 1; g.font = 'bold 9px sans-serif';
    for (let i = 1; i < 5; i++) { const y = i * h / 5; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); g.fillStyle = '#fff'; g.fillText(i * 20 + ' f', 4, y - 3); } g.setLineDash([]);
    [[.3, .11, 12, '#f6d060'], [.7, .3, 18, '#f2a35e'], [.4, .5, 24, '#e8604c'], [.72, .68, 30, '#c8a8ff'], [.35, .88, 40, '#8fd8f0']].forEach(([x, y, L, c], i) => { g.fillStyle = c; fishShape(g, x * w, y * h, L, i % 2 ? -1 : 1); }); };
  DEF.w_v_fathoms = k => framed(k, WAL, 1.9, 1.5, 'v_fathoms', 128, 96);
  DEF.f_v_bell = k => { for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + .5; k.c(IRON, .05, .07, .34, Math.sin(a) * .56, .17, Math.cos(a) * .56, 6); }
    k.t(COPPER, .64, .06, 0, .36, 0, PI / 2).c(BRASS, .58, .64, 1.05, 0, .9, 0, 18).hs(BRASS, .58, 0, 1.42, 0, 1, .75, 1).t(COPPER, .59, .04, 0, 1.42, 0, PI / 2).c(COPPER, .1, .14, .1, 0, 1.88, 0, 8).t(IRON, .11, .03, 0, 2.02, 0);
    for (const a of [0, 2.1, -2.1]) k.push(0, 0, 0, 0, a, 0).c(COPPER, .2, .2, .08, 0, .98, .6, 14, PI / 2).c('*#c8f4ff', .15, .15, .09, 0, .98, .605, 12, PI / 2).pop();
    for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + .5; k.sx(COPPER, .035, Math.sin(a) * .625, .5, Math.cos(a) * .625); } k.b(COPPER, .3, .1, .02, 0, .62, .64, -.06); return { glow: ['#8fe0ff', .8] }; };

  /* ---- Juniper, river ---- */
  DEF.f_v_creel = k => { legs(k, PINE, .26, .26, .5, .035); k.b(PINE, .7, .05, .7, 0, .52, 0).sl('@wood#c8a060', .28, 0, .76, 0, 1.2, .8, .9).b('@wood#b08848', .6, .04, .46, 0, .97, 0).b(DK, .1, .12, .03, 0, .86, .26).t(DK, .3, .015, 0, .9, 0, 0, 0, 0, PI)
      .g('#b8c8d0', P4(), .2, 1.08, 0, 0, 0, 0, .1, .2, .03).sl(LEAF, .1, -.2, 1.0, .1, 1.5, .2, .7, 0, .5, 0).sl(LEAF2, .09, -.1, 1.0, -.12, 1.5, .2, .7, 0, 2.2, 0).c(PINE, .02, .02, 1.5, -.32, .75, -.3, 5, 0, 0, .1).c(CORAL, .04, .04, .08, -.27, .5, -.3, 6, 0, 0, PI / 2); };
  DEF.w_v_flies = k => { k.b(WAL, 1.4, 1.0, .08, 0, 0, .04).b(CREAM, 1.24, .84, .02, 0, 0, .085); const cs = [CORAL, MUST, SKYB, LEAF, PLUM, '#f2a35e'];
    for (let i = 0; i < 6; i++) { const x = -.4 + (i % 3) * .4, y = .2 - Math.floor(i / 3) * .4; k.sx(cs[i], .05, x, y, .12, 1.8, .8, .8).sx(IRON, .025, x + .09, y, .12).n(cs[(i + 2) % 6], .04, .14, x - .06, y + .07, .12, 4, 0, 0, .6).n(WHITE, .03, .12, x - .02, y + .07, .12, 4, 0, 0, .2).b(BRASS, .16, .03, .01, x, y - .13, .1); } };

  /* ---- Barty Moss, beetles and moths ---- */
  DEF.f_v_mothlamp = k => { k.push(-.16, 0, 0).c(IRON, .26, .3, .06, 0, .03, 0, 10).c(IRON, .03, .045, 1.7, 0, .9, 0, 6).t(IRON, .16, .02, .16, 1.75, 0, 0, 0, 0, PI).c(IRON, .1, .13, .05, .32, 1.72, 0, 8).g('*#fff0b0', SPH_LO(), .32, 1.56, 0, 0, 0, 0, .15, .17, .15).c(IRON, .06, .09, .04, .32, 1.4, 0, 8).pop();
    return { glow: ['#ffd070', .9], fin: g => { g.userData.moths = part(g, 'vmoth', q => { [[.3, 0, 0], [.24, .12, 2.2], [.36, -.1, 4.1]].forEach(([r, y, a]) => { const x = Math.cos(a) * r, z = Math.sin(a) * r; q.sx(WHITE, .03, x, y, z, 1, 1, 2, 0, -a, 0).g('=#e8dcc0', P4(), x, y + .02, z, 0, -a, 0, .09, .012, .06); }); }, .16, 1.56, 0); },
      anim: (g, t) => { const m = g.userData.moths; m.rotation.y = t * 1.7; m.position.y = 1.56 + Math.sin(t * 2.3) * .05; } }; };
  DEF.w_v_beetles = k => { k.b(WAL2, 1.4, 1.0, .1, 0, 0, .05).b('#f2ead8', 1.24, .84, .02, 0, 0, .105); const cs = ['#3a8a5a', '#c8343a', '#3a5a9a', '#d8a030', '#6a3a7a', '#2a2a30'];
    for (let i = 0; i < 6; i++) { const x = -.4 + (i % 3) * .4, y = .2 - Math.floor(i / 3) * .4, s = .8 + (i % 3) * .15; k.sx(cs[i], .08 * s, x, y, .14, .8, 1.15, .5).sx(IRON, .04 * s, x, y + .1 * s, .13).b(IRON, .005, .16 * s, .01, x, y, .185).b(WHITE, .18, .04, .01, x, y - .15, .12);
      if (i === 3 || i === 5) for (const sg of [-1, 1]) k.n(cs[i], .015, .1, x + sg * .04, y + .17, .13, 4, 0, 0, -sg * .5); } };

  /* ---- Coralie, shells and sea glass ---- */
  DEF.f_v_glassjars = k => { legs(k, PINE, .32, .2, .4, .03); k.b('@wood#d8c8a8', .84, .05, .6, 0, .42, 0); [[-.24, .13, .3, '*#7ad8c0'], [.04, .1, .22, '*#7ab8e8'], [.27, .12, .36, '*#c8e890']].forEach(([x, r, h, c]) => { k.c('#e8f4f4', r, r, .02, x, .46, 0, 10).c(c, r * .92, r * .92, h, x, .46 + h / 2, 0, 10).c('#e0c8a0', r * .6, r * .7, .05, x, .49 + h, 0, 8); });
    k.sx('#f4b8b0', .06, -.02, .47, .2, 1, .5, 1).sx(CREAM, .05, .16, .47, .22, 1, .6, 1.2); return { glow: ['#bff0e0', .55] }; };
  DEF.w_v_shellmirror = k => { k.c('#cfe8f0', .34, .34, .03, 0, 0, .03, 20, PI / 2).t(ROPE, .36, .04, 0, 0, .04); const cs = ['#f4b8b0', CREAM, '#f6d8a0', '#e8a890', WHITE];
    for (let i = 0; i < 12; i++) { const a = i * TAU / 12; k.sx(cs[i % 5], i % 2 ? .08 : .1, Math.cos(a) * .42, Math.sin(a) * .42, .07, 1, 1.15, .45, 0, 0, a - PI / 2); } k.sx('#e8604c', .07, 0, -.44, .1, 1.2, 1.2, .4).b('#ffffff', .2, .02, .005, -.08, .1, .05, 0, 0, .7); };
  DEF.f_v_glasstree = k => { const D2 = '@wood#c8b8a0'; k.push(.14, 0, 0); pot(k, 0, 0, 0, .28, .3, '#d8c8a8'); k.c('#e8d8a8', .25, .25, .02, 0, .3, 0, 10).st(D2, 'c', .06, 1.3, 0, .3, 0, 0, .1, 1, 1, 6, .04).st(D2, 'c', .04, .7, -.1, 1.3, 0, 0, .9, 1, 1, 5, .02).st(D2, 'c', .04, .6, -.06, 1.0, 0, PI, .8, 1, 1, 5, .02).st(D2, 'c', .035, .5, -.12, 1.5, 0, PI / 2, .5, 1, 1, 5, .016)
      .sx('#f4b8b0', .05, .1, .32, .1, 1, .5, 1).sx(WHITE, .04, -.1, .32, .06, 1, .6, 1.2).pop();
    return { glow: ['#c8fff0', .5], fin: g => { g.userData.hang = part(g, 'vgt', q => { [[-.6, 1.7, 0, '*#3ac8a8'], [-.36, 1.52, 0, '*#4a98e0'], [.34, 1.4, 0, '*#a8d850'], [.2, 1.24, 0, '*#e890c8'], [-.12, 1.9, .22, '*#50c8e8'], [-.12, 1.76, .1, '*#f0c050']].forEach(([x, y, z, c], i) => { q.c(ROPE, .005, .005, .26, x, y - .13, z, 3).sx(c, .085, x, y - .34, z, 1, 1.4, .5, 0, i); }); }, .14, 0, 0); },
      anim: (g, t) => { g.userData.hang.rotation.z = Math.sin(t * .9) * .03; g.userData.hang.rotation.x = Math.sin(t * .7 + 1) * .02; } }; };

  /* ---- Mina, sea creatures ---- */
  DEF.f_v_rockpool = k => { const cs = [STONE, STONE2, '#958c7e', '#a89f90']; k.push(0, 0, 0, 0, 0, 0, .86); for (let i = 0; i < 9; i++) { const a = i * TAU / 9, r = .5 + (i % 2) * .06; k.sl(cs[i % 4], .2 + (i % 3) * .04, Math.cos(a) * r, .1, Math.sin(a) * r, 1.1, .75, 1, 0, a, 0); }
    k.c('#d8c8a0', .5, .5, .06, 0, .03, 0, 14).c('#6ac0d8', .46, .46, .02, 0, .14, 0, 16); for (let i = 0; i < 5; i++) { const a = i * TAU / 5; k.sx('#f2a35e', .05, .14 + Math.cos(a) * .08, .16, .1 + Math.sin(a) * .08, 1.6, .5, .7, 0, -a, 0); } k.sx('#f2a35e', .05, .14, .165, .1, 1, .6, 1);
    k.c(PINK, .07, .08, .08, -.2, .18, -.12, 8); for (let i = 0; i < 6; i++) { const a = i * TAU / 6; k.st(PINK2, 'n', .02, .1, -.2 + Math.cos(a) * .05, .22, -.12 - Math.sin(a) * .05, a, -.4, 1, 1, 4); }
    k.sx(CORAL, .07, -.08, .18, .24, 1.3, .6, 1).sx(CORAL, .03, -.17, .2, .3).sx(CORAL, .03, .01, .2, .3).sx('#3a8a6a', .07, .26, .17, -.2, 1, .4, 1.6, 0, .6, 0).sx('#3a8a6a', .06, .2, .17, -.26, 1, .4, 1.5, 0, 1.5, 0).pop(); };
  DEF.f_v_crabpots = k => { const W1 = '@wood#b88a4a'; [[0, .16, 0, 0], [.05, .47, -.02, .5], [-.04, .78, .03, 1.1]].forEach(([x, y, z, r]) => { k.push(x, y, z, 0, r, 0).c(W1, .32, .34, .28, 0, 0, 0, 12).t(DK, .34, .025, 0, -.12, 0, PI / 2).t(DK, .33, .025, 0, .12, 0, PI / 2).c(IRON, .12, .12, .02, 0, .145, 0, 8);
      for (let i = 0; i < 6; i++) { const a = i * TAU / 6; k.c(DK, .015, .015, .28, Math.cos(a) * .335, 0, Math.sin(a) * .335, 4); } k.pop(); });
    k.t(ROPE, .1, .03, .34, .04, .34, PI / 2).sl(CORAL, .11, -.36, .11, .34).c(WHITE, .112, .112, .05, -.36, .11, .34, 10).sx(CORAL, .06, .1, .96, .06, 1.3, .6, 1).sx(CORAL, .03, .02, .99, .12).sx(CORAL, .03, .18, .99, .12); };

  /* ---- Grigg, records and big fish ---- */
  DEF.f_v_scales = k => { for (const s of [-1, 1]) k.st(PINE, 'c', .04, 1.98, s * .36, 0, .1, s > 0 ? 0 : PI, .18, 1, 1, 6); k.st(PINE, 'c', .04, 2.0, 0, 0, -.36, PI / 2, .22, 1, 1, 6).c(IRON, .012, .012, .2, 0, 1.82, .1, 4).c(BRASS, .16, .16, .08, 0, 1.6, .1, 14, PI / 2).c(CREAM, .135, .135, .09, 0, 1.6, .1, 14, PI / 2)
      .b(CORAL, .012, .12, .01, .02, 1.63, .15, 0, 0, -.5).c(IRON, .01, .01, .3, 0, 1.38, .1, 4).t(IRON, .04, .012, 0, 1.2, .1);
    return { fin: g => { g.userData.fish = part(g, 'vsf', q => { fishFig(q, 0, -.36, 0, .5, '#8fb8c8', '#d8e8ec', -PI / 2); }, 0, 1.2, .1); }, anim: (g, t) => { g.userData.fish.rotation.z = Math.sin(t * 1.3) * .08; } }; };
  PIC.v_records = (g, w, h) => { g.fillStyle = '#2f4a40'; g.fillRect(0, 0, w, h); specks(g, w, 30, ['#3a5a4e', '#28423a'], 6, 16, .2, .4); g.globalAlpha = 1; g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 1.6;
    [[.2, .26, 28], [.2, .52, 44], [.2, .8, 60]].forEach(([x, y, L]) => { const cx = w * .1 + L * .6, cy = y * h; g.beginPath(); g.ellipse(cx, cy, L * .5, L * .2, 0, 0, TAU); g.stroke(); g.beginPath(); g.moveTo(cx - L * .45, cy); g.lineTo(cx - L * .75, cy - L * .2); g.lineTo(cx - L * .75, cy + L * .2); g.closePath(); g.stroke();
      g.beginPath(); g.moveTo(w * .62, cy + 6); g.lineTo(w * .92, cy + 6); g.stroke(); for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(w * .62 + i * 9, cy - 8); g.lineTo(w * .62 + i * 9 + (i === 4 ? -40 : 0), cy + (i === 4 ? -2 : 2)); g.stroke(); } });
    g.fillStyle = '#f6d060'; star5(g, w * .9, h * .12, 7); };
  DEF.w_v_records = k => { const o = framed(k, PINE, 1.9, 1.3, 'v_records', 160, 112); k.b(PINE, 1.5, .05, .1, 0, -.7, .06).b(WHITE, .14, .03, .03, -.3, -.66, .08).b(CORAL, .1, .06, .05, .3, -.65, .08); return o; };
  DEF.w_v_giant = k => { const M = '#6a9ab0', M2 = '#d8e8ec', D3 = '#4a7a90'; k.b(WAL, 2.9, 1.0, .08, 0, 0, .04).b(WAL2, 2.7, .82, .02, 0, 0, .085).s(M, .44, .1, .04, .3, 2.5, .8, .5).s(M2, .4, .14, -.06, .3, 2.3, .62, .46)
      .g(D3, P4(), -1.14, .04, .3, 0, 0, -PI / 2, .42, .5, .06).g(D3, P4(), .1, .46, .3, 0, 0, -.3, .3, .3, .05).g(D3, P4(), .3, -.32, .34, 0, 0, PI + .4, .18, .24, .05).g(D3, P4(), -.4, -.3, .32, 0, 0, PI - .3, .14, .18, .05)
      .s('#ffffff', .07, .86, .12, .46).s(IRON, .04, .88, .12, .5).t('#3a5a6a', .12, .02, 1.08, -.04, .36, 0, PI / 2, 0, PI).b(BRASS, .7, .14, .02, 0, -.4, .1);
    for (let i = 0; i < 5; i++) k.sx(D3, .05, -.5 + i * .28, .26 - Math.abs(i - 2) * .03, .42, 1.6, .7, .4); };

  /* ---- Aurelio, golden fish ---- */
  DEF.f_v_mirror = k => { k.c(GOLD, .3, .34, .08, 0, .04, 0, 12).c(GOLD, .04, .05, .86, 0, .5, 0, 8).s(GOLD, .08, 0, .34, 0).s(GOLD, .06, 0, .7, 0).c(GOLD, .44, .44, .08, 0, 1.36, 0, 22, PI / 2, 0, 0).g('#d8eef4', gCyl(.38, .38, .09, 22), 0, 1.36, 0, PI / 2).t(GOLD2, .42, .04, 0, 1.36, .03);
    for (let i = 0; i < 8; i++) { const a = i * TAU / 8; k.sx(GOLD2, .05, Math.cos(a) * .46, 1.36 + Math.sin(a) * .46, .03); } k.b('#ffffff', .22, .025, .005, -.08, 1.46, .05, 0, 0, .7).g(GOLD2, STAR(), 0, 1.9, 0, 0, 0, 0, .08); };
  DEF.f_v_hoard = k => { for (let i = 0; i < 14; i++) k.push(0, 0, 0, 0, i * 2.4, 0).c('@bark', .025, .02, .66, .06, .1 + (i % 3) * .05, (i % 5 - 2) * .1, 4, 0, 0, PI / 2 - .2).pop(); k.c('@bark#8a6a4a', .34, .26, .14, 0, .1, 0, 10);
    for (let i = 0; i < 9; i++) { const a = i * 2.1, r = .08 + (i % 3) * .08; k.c(i % 2 ? GOLD : GOLD2, .06, .06, .015, Math.cos(a) * r, .19 + i * .006, Math.sin(a) * r, 8, (i % 3) * .3, 0, (i % 2) * .4); }
    k.t(GOLD, .06, .015, .16, .24, .1, 1.2, 0, 0).sx('*#bff4ff', .04, .16, .29, .1).c(TIN, .012, .012, .3, -.12, .24, .14, 4, 0, 0, 1.2).sx(TIN, .04, -.26, .29, .14, 1.4, .5, 1).t(BRASS, .05, .012, -.02, .22, -.2, PI / 2).b(BRASS, .02, .12, .012, .06, .22, -.2, 0, 0, 1.2).sx('*#ffd0e8', .035, -.04, .25, .02).sx('*#fff0a0', .03, .06, .27, -.06);
    return { glow: ['#fff0c0', .6] }; };

  /* ---- Vesper, night ---- */
  DEF.f_v_nightlamp = k => { k.c('@bark', .32, .4, .46, 0, .23, 0, 10).c('#e0c090', .31, .31, .012, 0, .464, 0, 12).t('#c8a068', .2, .008, 0, .472, 0, PI / 2).t('#c8a068', .1, .008, 0, .472, 0, PI / 2); for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + .4; k.sl('@bark', .16, Math.cos(a) * .36, .05, Math.sin(a) * .36, 1.2, .5, .7, 0, -a, 0); }
    k.c(IRON, .16, .18, .04, -.04, .49, 0, 8).g('*#bff8e0', gCyl(.13, .13, .32, 8), -.04, .67, 0).c(IRON, .17, .15, .04, -.04, .85, 0, 8).n(IRON, .14, .12, -.04, .93, 0, 8).t(IRON, .09, .014, -.04, 1.04, 0); for (let i = 0; i < 4; i++) { const a = i * PI / 2 + .4; k.c(IRON, .01, .01, .32, -.04 + Math.cos(a) * .135, .67, Math.sin(a) * .135, 3); }
    shroom(k, .22, .46, .12, .8, '*#8ad8ff'); shroom(k, .26, 0, .34, 1.1, '*#8ad8ff'); shroom(k, -.36, 0, .26, .8, '*#8ad8ff'); k.sl(LEAF, .12, .1, .47, -.2, 1.4, .2, .8, 0, .7, 0); return { glow: ['#8fffd0', .8] }; };
  PIC.v_moons = (g, w, h) => { g.fillStyle = grad(g, 0, 0, 0, h, ['#1a2248', '#2a3566']); g.fillRect(0, 0, w, h); for (let i = 0; i < 30; i++) { g.fillStyle = 'rgba(255,255,255,' + (.3 + rnd() * .6) + ')'; g.fillRect(rnd() * w, rnd() * h, 1.2, 1.2); }
    for (let i = 0; i < 7; i++) { const x = w * (i + .5) / 7, y = h * .5, r = h * .26, ph = (i - 3) / 3; g.fillStyle = '#3a4578'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.fillStyle = '#fff2c8'; g.beginPath(); g.arc(x, y, r, -PI / 2, PI / 2, ph > 0); g.ellipse(x, y, r * Math.abs(1 - Math.abs(ph) * 2), r, 0, PI / 2, -PI / 2, (Math.abs(ph) < .5) === (ph > 0)); g.fill(); } };
  DEF.w_v_moons = k => { k.b(NAVY, 2.4, .56, .06, 0, 0, .03).b(BRASS, 2.44, .04, .07, 0, .3, .035).b(BRASS, 2.44, .04, .07, 0, -.3, .035); return { fin: g => mesh(g, geo('vmoons', () => new THREE.PlaneGeometry(2.36, .52)), mapMat('pic_v_moons', pic('v_moons', 256, 56)), 0, 0, .065) }; };
  DEF.f_v_moonpool = k => { const cs = ['#4a4a5a', '#5a5a6c', '#3d3d4c']; for (let i = 0; i < 14; i++) { const a = i * TAU / 14; k.sl(cs[i % 3], .17 + (i % 2) * .03, Math.cos(a) * .8, .12, Math.sin(a) * .8, 1.2, .8, 1, 0, -a, 0); }
    k.c('#3d3d4c', .82, .86, .1, 0, .05, 0, 18).c('#141c3c', .74, .74, .02, 0, .16, 0, 22).g('*#fff6d0', gCyl(.26, .26, .012, 20), .12, .175, -.06); for (const [x, z] of [[-.4, .2], [-.2, -.42], [.46, .3], [-.5, -.14]]) k.g('*#ffffff', SPH_XL(), x, .175, z, 0, 0, 0, .025, .008, .025);
    k.sl('#3a6a5a', .16, -.3, .18, .46, 1, .08, .9).sl('#3a6a5a', .12, -.48, .18, .36, 1, .08, .9);
    return { glow: ['#cfe0ff', .9], fin: g => { g.userData.rip = part(g, 'vmp', q => q.t('#8a9ad0', .3, .008, 0, 0, 0, PI / 2), .12, .178, -.06); }, anim: (g, t) => { const u = (t * .35) % 1, s = .9 + u * 1.3; g.userData.rip.scale.set(s, 1, s); g.userData.rip.visible = u < .92; } }; };

  /* ---- Hamish, the highlands ---- */
  DEF.f_v_cairn = k => { const cs = [STONE, '#958c7e', STONE2, '#a89f90', '#8a8478']; [[0, .12, 0, .36, .3], [.04, .32, .02, .3, .28], [-.03, .5, -.02, .25, .3], [.02, .67, .02, .2, .32], [0, .82, 0, .15, .36], [.01, .94, 0, .1, .5]].forEach(([x, y, z, r, f], i) => k.sl(cs[i % 5], r, x, y, z, 1.1, f * 1.3, 1, 0, i * 1.1, 0));
    k.sl(cs[1], .14, .34, .08, .22, 1, .6, 1).sl(cs[3], .1, -.36, .06, .16, 1, .6, 1).c(PINE, .012, .012, .5, .06, 1.22, 0, 4).g(CORAL, P4(), .19, 1.38, 0, 0, 0, -PI / 2, .08, .26, .012).b(TIN, .16, .1, .12, -.26, .11, -.26, 0, .5, 0).sl('#7a9a5a', .1, .2, .04, -.3, 1.4, .3, 1); };
  DEF.f_v_campstove = k => { k.sl(STONE, .4, 0, .05, 0, 1, .16, .9).c(TIN, .14, .16, .14, -.1, .19, 0, 10).c(IRON, .15, .15, .02, -.1, .27, 0, 10).g('*#7ac8ff', gCyl(.09, .12, .03, 8), -.1, .29, 0);
    k.c(COPPER, .13, .15, .16, -.1, .39, 0, 12).hs(COPPER, .13, -.1, .47, 0, 1, .5, 1).s(IRON, .025, -.1, .545, 0).t(IRON, .1, .012, -.1, .5, 0, 0, 0, 0, PI).c(COPPER, .02, .03, .14, .06, .42, 0, 5, 0, 0, -1.0);
    k.c(TIN, .06, .05, .1, .24, .15, .12, 8).t(TIN, .035, .008, .3, .15, .12).b('@wood#8a6a4a', .3, .02, .16, .1, .12, -.24, 0, .4, 0).sx(MUST, .04, .08, .16, -.24).sx(CORAL, .035, .15, .16, -.2);
    return { glow: ['#7ac8ff', .8], fin: g => { g.userData.st = part(g, 'vcs', q => q.sx('#f4f4f4', .04, 0, 0, 0).sx('#f4f4f4', .03, .03, .08, 0).sx('#f4f4f4', .022, -.01, .15, .01), .14, .5, 0); }, anim: (g, t) => { const u = (t * .6) % 1, s = g.userData.st; s.position.y = .5 + u * .22; s.scale.setScalar(.7 + u * .9); s.visible = u < .85; } }; };

  /* ---- Clementine, photographs ---- */
  DEF.f_v_tripodcam = k => { for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + PI / 2; k.st(PINE, 'c', .028, 1.36, Math.cos(a) * .36, 0, -Math.sin(a) * .36, a, .27, 1, 1, 5); }
    k.c(BRASS, .08, .1, .06, 0, 1.3, 0, 8).b(WAL, .4, .34, .3, 0, 1.5, -.1).b('#3a3a44', .3, .26, .2, 0, 1.5, .14).b(WAL, .26, .24, .05, 0, 1.5, .26).c(BRASS, .08, .08, .1, 0, 1.5, .32, 12, PI / 2).c('#a8e0f0', .06, .06, .02, 0, 1.5, .375, 10, PI / 2)
      .sl('#2a2a34', .3, 0, 1.6, -.3, 1, .5, .9).sl('#2a2a34', .2, .06, 1.34, -.42, 1.2, 1.2, .3).c(IRON, .006, .006, .5, .26, 1.2, -.05, 3, 0, 0, .3).sx(CORAL, .03, .34, .96, -.05); };
  DEF.w_v_snapshots = k => { strand(k, ROPE, x => .34 - x * x * .08, -.95, .95, 8, .03, .008); const cs = [SKYB, MUST, '#8fd8b0', PINK, '#c8a8ff', '#f2a35e'];
    for (let i = 0; i < 6; i++) { const x = -.8 + i * .32, y = .34 - x * x * .08 - .17, rz = (i % 2 ? .08 : -.1) + (i % 3) * .03; k.push(x, y, .04, 0, 0, rz).b(WHITE, .24, .28, .012, 0, 0, 0).b(cs[i], .2, .19, .006, 0, .025, .008).b(i % 2 ? '#ffffff' : '#f6d060', .08, .05, .004, (i % 3 - 1) * .04, .0, .012).b(PINE, .03, .07, .02, 0, .15, .006).pop(); } };
  PIC.v_backdrop = (g, w, h) => { g.fillStyle = grad(g, 0, 0, 0, h, ['#7ab8e0', '#bfe0f0', '#f6e6c0']); g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; for (const [x, y, r] of [[.2, .22, 16], [.3, .2, 20], [.4, .24, 14], [.74, .36, 14], [.84, .34, 18]]) blob(g, x * w, y * h, r, r * .6);
    g.fillStyle = '#6aa8c8'; g.fillRect(0, h * .7, w, h * .3); g.fillStyle = '#e8d8a8'; g.beginPath(); g.moveTo(0, h); g.quadraticCurveTo(w * .5, h * .74, w, h); g.fill(); g.fillStyle = '#f6f0e0'; g.fillRect(w * .62, h * .46, 5, h * .28); g.fillStyle = '#c8343a'; g.fillRect(w * .62, h * .52, 5, 6); g.fillRect(w * .615, h * .44, 7, 5); };
  DEF.f_v_backdrop = k => { for (const s of [-1, 1]) k.c(PINE, .035, .035, 2.3, s * .92, 1.15, -.3, 6).b(PINE, .1, .05, .6, s * .92, .025, -.1); k.c(PINE, .03, .03, 1.9, 0, 2.3, -.3, 6, 0, 0, PI / 2).b(WHITE, 1.76, 1.9, .02, 0, 1.3, -.3).c(WHITE, .05, .05, 1.76, 0, .34, -.3, 8, 0, 0, PI / 2);
    k.c('@wood', .2, .2, .04, .3, .5, .16, 12); for (let i = 0; i < 3; i++) { const a = i * TAU / 3; k.c(PINE, .02, .02, .5, .3 + Math.cos(a) * .13, .25, .16 + Math.sin(a) * .13, 5); }
    return { fin: g => mesh(g, geo('vbd', () => new THREE.PlaneGeometry(1.7, 1.84)), mapMat('pic_v_backdrop', pic('v_backdrop', 128, 128)), 0, 1.3, -.288) }; };
  DEF.f_v_projector = k => { k.push(-.4, 0, .16, 0, .64, 0); legs(k, WAL, .2, .16, .7, .03); k.b(WAL, .56, .05, .46, 0, .72, 0).b(BRASS, .34, .28, .26, 0, .9, 0).c(BRASS, .08, .1, .16, .22, .9, 0, 10, 0, 0, PI / 2).c('*#fff6c8', .07, .07, .02, .305, .9, 0, 10, 0, 0, PI / 2).c(IRON, .05, .06, .2, -.04, 1.14, 0, 8).c(IRON, .07, .05, .04, -.04, 1.26, 0, 8).b(IRON, .05, .2, .2, -.19, .9, 0).pop();
    k.c(IRON, .2, .24, .05, .28, .025, -.4, 10).c(IRON, .02, .02, 1.5, .28, .75, -.4, 5).b(CREAM, .9, .8, .03, .28, 1.2, -.38).b(WAL2, .96, .05, .04, .28, 1.62, -.38).g('*#ffe8a0', gCyl(.3, .3, .012, 16), .28, 1.2, -.36, PI / 2);
    return { glow: ['#ffe8a0', .8], fin: g => { g.userData.pf = part(g, 'vpf', q => { vfish(q, 0, 0, 0, .34, '#e8804a', 0, 0); }, .28, 1.2, -.345); const m = mesh(g, geo('vbeam', () => { const c = new THREE.CylinderGeometry(.3, .05, .6, 10, 1, true); c.rotateZ(-PI / 2); return c; }), MC.vbeam || (MC.vbeam = new THREE.MeshBasicMaterial({ color: '#fff0b0', transparent: true, opacity: .16, depthWrite: false, side: THREE.DoubleSide })), .04, 1.05, -.19);
        m.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), new THREE.Vector3(.5, .3, -.36).normalize()); },
      anim: (g, t) => { const f = g.userData.pf; f.position.x = .28 + Math.sin(t * .8) * .16; f.rotation.z = Math.sin(t * 1.6) * .12; } }; };

  /* ---- Ferdinand, maps and treasure ---- */
  PIC.v_tmap = (g, w, h) => { g.fillStyle = '#ecd8a8'; g.fillRect(0, 0, w, h); specks(g, w, 24, ['#d8c088', '#f4e4bc'], 8, 22, .25, .5); g.globalAlpha = 1; g.fillStyle = '#9ac8a0'; g.beginPath(); g.moveTo(w * .2, h * .3); g.bezierCurveTo(w * .4, h * .05, w * .8, h * .2, w * .78, h * .5); g.bezierCurveTo(w * .8, h * .85, w * .4, h * .9, w * .24, h * .7); g.bezierCurveTo(w * .1, h * .55, w * .12, h * .4, w * .2, h * .3); g.fill();
    g.strokeStyle = '#7a5a34'; g.lineWidth = 1.5; g.stroke(); g.setLineDash([4, 4]); g.beginPath(); g.moveTo(w * .26, h * .66); g.bezierCurveTo(w * .4, h * .5, w * .5, h * .7, w * .64, h * .4); g.stroke(); g.setLineDash([]); g.strokeStyle = '#c8343a'; g.lineWidth = 3; const X = w * .66, Y = h * .36; g.beginPath(); g.moveTo(X - 6, Y - 6); g.lineTo(X + 6, Y + 6); g.moveTo(X + 6, Y - 6); g.lineTo(X - 6, Y + 6); g.stroke();
    g.fillStyle = '#5a8a5a'; for (const [x, y] of [[.36, .3], [.42, .34], [.5, .26]]) { g.beginPath(); g.moveTo(x * w, y * h - 8); g.lineTo(x * w - 5, y * h + 3); g.lineTo(x * w + 5, y * h + 3); g.fill(); } g.fillStyle = '#7a5a34'; star5(g, w * .12, h * .84, 9); g.fillStyle = '#5a8ab8'; g.font = 'italic 10px serif'; g.fillText('~ ~', w * .84, h * .8); g.fillText('~ ~', w * .04, h * .16); };
  DEF.w_v_treasuremap = k => framed(k, '@wood#8a5a3a', 1.9, 1.4, 'v_tmap', 160, 112);
  DEF.f_v_charttable = k => { legs(k, WAL, .82, .36, .86, .045); k.b(WAL, 1.86, .07, .9, 0, .9, 0).b(WAL2, 1.7, .1, .76, 0, .82, 0).c(CREAM, .05, .05, .6, -.7, .99, -.08, 8, PI / 2, 0, 0).c(CREAM, .04, .04, .5, -.58, .98, -.14, 8, PI / 2, 0, 0).c(CORAL, .052, .052, .06, -.7, .99, -.08, 8, PI / 2, 0, 0);
    k.c(BRASS, .1, .1, .03, .7, .95, -.24, 12).c(CREAM, .085, .085, .034, .7, .95, -.24, 12).b(CORAL, .012, .012, .14, .7, .972, -.24, 0, .7, 0).b(BRASS, .012, .012, .3, .5, .95, .26, 0, .5, 0).b(BRASS, .012, .012, .3, .56, .95, .24, 0, -.1, 0); vcandle(k, .78, .935, .22, .16);
    return { glow: ['#ffb040', .9], fin: g => { const m = mesh(g, geo('vct', () => new THREE.PlaneGeometry(1.1, .72)), mapMat('pic_v_tmap', pic('v_tmap', 160, 112)), -.05, .94, .04); m.rotation.x = -PI / 2; m.rotation.z = .06; } }; };
  DEF.f_v_hoardchest = k => { const Wc = '@wood#7a4a28'; k.push(0, 0, .16).b(Wc, 1.2, .5, .74, 0, .27, 0).b(DK, 1.24, .06, .78, 0, .04, 0); for (const x of [-.4, .4]) k.b(BRASS, .1, .52, .76, x, .27, 0); k.b(BRASS, .16, .18, .03, 0, .34, .385);
    k.push(0, .52, -.37, -1.75, 0, 0).g('=' + Wc, halfCyl(.37, 1.2), 0, 0, .37, 0, 0, PI / 2).b(Wc, 1.2, .03, .74, 0, 0, .37); for (const x of [-.4, .4]) k.t(BRASS, .375, .04, x, 0, .37, 0, PI / 2, 0, PI); for (const s of [-1, 1]) k.g(Wc, gCyl(.37, .37, .03, 10, false, 0, PI), s * .6, 0, .37, 0, 0, PI / 2); k.pop();
    k.g('*#f6c84a', SPH_LO(), 0, .5, 0, 0, 0, 0, .52, .16, .3); for (let i = 0; i < 12; i++) { const a = i * 2.4, r = .1 + (i % 4) * .1; k.g('*' + (i % 2 ? GOLD : GOLD2), gCyl(.06, .06, .015, 8), Math.cos(a) * r * 1.4, .6 + (i % 3) * .02, Math.sin(a) * r * .6, (i % 3) * .4, 0, (i % 2) * .5); }
    k.t('*#f6c84a', .09, .02, -.3, .66, .04, PI / 2 - .3).sx('*#e84a5a', .04, .2, .66, .1).sx('*#5ac8e8', .035, .32, .63, -.04).sx('*#ffffff', .03, -.1, .65, .16).sx('*#ffffff', .03, -.04, .655, .18).c('*#f6c84a', .05, .03, .1, .1, .68, -.1, 6).c(GOLD, .06, .06, .015, .56, .01, .44, 8).c(GOLD2, .06, .06, .015, .44, .01, .5, 8).pop();
    return { glow: ['#ffc840', .4] }; };

  /* ---- Meredith, the weather ---- */
  DEF.f_v_vane = k => { k.c(STONE, .26, .3, .1, 0, .05, 0, 10).c(IRON, .025, .035, 1.8, 0, 1.0, 0, 6).s(BRASS, .06, 0, 1.5, 0); for (let i = 0; i < 4; i++) { const a = i * PI / 2; k.c(IRON, .012, .012, .3, Math.cos(a) * .15, 1.5, Math.sin(a) * .15, 4, 0, -a, PI / 2).sx(i ? IRON : CORAL, .035, Math.cos(a) * .32, 1.5, Math.sin(a) * .32); }
    return { fin: g => { g.userData.vn = part(g, 'vvn', q => { q.c(IRON, .012, .012, .8, 0, 0, 0, 4, 0, 0, PI / 2).n(COPPER, .05, .14, .44, 0, 0, 4, 0, 0, -PI / 2); vfish(q, -.1, .16, 0, .42, COPPER, 0, 0); q.c(IRON, .01, .01, .12, -.1, .06, 0, 3); }, 0, 1.9, 0); }, anim: (g, t) => { g.userData.vn.rotation.y = Math.sin(t * .23) * 1.1 + Math.sin(t * .9) * .12; } }; };
  DEF.w_v_barometer = k => { k.sl(WAL, .2, 0, .5, .04, 1, 1, .25).b(WAL, .22, .8, .08, 0, .1, .04).c(WAL, .34, .34, .09, 0, -.36, .045, 18, PI / 2).c(CREAM, .27, .27, .1, 0, -.36, .05, 18, PI / 2).t(BRASS, .28, .025, 0, -.36, .1).s(BRASS, .03, 0, -.36, .11)
      .b(IRON, .014, .22, .008, .05, -.29, .106, 0, 0, -.6).b(CORAL, .01, .16, .008, -.05, -.32, .108, 0, 0, .9).b(CREAM, .06, .4, .02, 0, .2, .085).b(CORAL, .02, .22, .022, 0, .12, .087).s(BRASS, .03, 0, .54, .1);
    for (let i = 0; i < 9; i++) { const a = -1.9 + i * .47; k.b(IRON, .01, .04, .006, Math.sin(a) * .23, -.36 + Math.cos(a) * .23, .102, 0, 0, -a); } };

  /* ---- Madame Zinnia, festival days ---- */
  DEF.f_v_maypole = k => { k.c(STONE, .3, .34, .08, 0, .04, 0, 12).c(WHITE, .04, .05, 2.3, 0, 1.2, 0, 8).t(CORAL, .045, .02, 0, .7, 0, PI / 2).t(SKYB, .045, .02, 0, 1.3, 0, PI / 2).t(MUST, .045, .02, 0, 1.9, 0, PI / 2);
    return { fin: g => { g.userData.top = part(g, 'vmay', q => { const cs = [CORAL, MUST, SKYB, LEAF2, PINK, '#c8a8ff']; q.t(LEAF, .2, .04, 0, 0, 0, PI / 2).s(GOLD, .07, 0, .1, 0); for (let i = 0; i < 6; i++) { const a = i * TAU / 6; q.sx(cs[(i + 2) % 6], .05, Math.cos(a) * .2, .03, Math.sin(a) * .2).st('=' + cs[i], 'c', .02, 2.2, Math.cos(a) * .18, 0, -Math.sin(a) * .18, a, PI - .13, 1, 2.2, 4, .014); } }, 0, 2.32, 0); },
      anim: (g, t) => { g.userData.top.rotation.y = t * .35; } }; };
  DEF.f_v_carousel = k => { k.c('@wood#c8a068', .92, .94, .12, 0, .06, 0, 20).c(CORAL, .95, .95, .05, 0, .1, 0, 20).c(CREAM, .1, .12, 1.9, 0, 1.05, 0, 10).c(GOLD, .16, .16, .08, 0, .16, 0, 10);
    for (let i = 0; i < 10; i++) { const a = i * TAU / 10; k.push(0, 0, 0, 0, a, 0).g(i % 2 ? CORAL : CREAM, gCyl(0, .5, .6, 3), 0, 2.12, .52, -.62, 0, 0, 1, 1, .12).sx('*#ffe8a0', .035, 0, 1.86, .93).pop(); } k.c(GOLD, .98, .98, .05, 0, 1.84, 0, 20, 0, 0, 0, true).s(GOLD, .09, 0, 2.44, 0).n(CORAL, .1, .16, 0, 2.38, 0, 8);
    return { glow: ['#ffd070', .9], fin: g => { const u = g.userData; u.ride = []; const cs = ['#f2a35e', '#6ab8d8', '#f6d060', '#e87a9a']; for (let i = 0; i < 4; i++) { const p = part(g, 'vcar' + i, q => { q.c(GOLD, .018, .018, 1.6, 0, .2, 0, 5); vfish(q, 0, 0, 0, .56, cs[i], 0, PI / 2); q.b(CREAM, .1, .04, .2, 0, .1, 0); }, 0, 0, 0); const h = new THREE.Group(); g.add(h); h.add(p); p.position.set(.62, .86, 0); h.rotation.y = i * PI / 2; u.ride.push(h); } },
      anim: (g, t) => { g.userData.ride.forEach((h, i) => { h.rotation.y = i * PI / 2 - t * .5; h.children[0].position.y = .86 + Math.sin(t * 1.6 + i * 1.6) * .12; }); } }; };

  /* ---- Wallace, derby days ---- */
  DEF.f_v_startflags = k => { k.c('@wood', .3, .34, .12, 0, .06, 0, 12); for (const s of [-1, 1]) { k.push(s * .06, .1, 0, 0, 0, -s * .3).c(PINE, .02, .02, 1.4, 0, .7, 0, 5).s(BRASS, .035, 0, 1.42, 0); for (let i = 0; i < 9; i++) k.b((i % 3 + Math.floor(i / 3)) % 2 ? IRON : WHITE, .1, .1, .012, s * (.07 + (i % 3) * .1), 1.32 - Math.floor(i / 3) * .1, 0); k.pop(); }
    k.c(BRASS, .1, .14, .14, 0, .26, .16, 10).s(BRASS, .1, 0, .33, .16, 1, .6, 1).c(WAL, .02, .02, .1, 0, .42, .16, 5).s(IRON, .03, 0, .2, .16); };
  DEF.f_v_podium = k => { const Wp = WHITE; k.b(Wp, .74, .7, .8, 0, .35, 0).b(Wp, .74, .5, .8, -.76, .25, 0).b(Wp, .74, .32, .8, .76, .16, 0).b(CORAL, .76, .08, .82, 0, .7, 0).b(SKYB, .76, .08, .82, -.76, .5, 0).b(LEAF2, .76, .08, .82, .76, .32, 0);
    k.b(GOLD, .06, .26, .02, 0, .36, .405); for (const d of [-.06, .06]) k.b('#b8b8c4', .05, .2, .02, -.76 + d, .26, .405); for (const d of [-.1, 0, .1]) k.b(COPPER, .045, .14, .02, .76 + d, .15, .405);
    k.c(GOLD, .1, .13, .05, 0, .765, 0, 10).c(GOLD, .03, .04, .14, 0, .86, 0, 6).hs('=' + GOLD, .16, 0, 1.1, 0, 1, 1.1, 1, PI).t(GOLD, .16, .02, 0, 1.1, 0, PI / 2); for (const s of [-1, 1]) k.t(GOLD, .07, .015, s * .2, 1.02, 0, 0, 0, 0); k.g(GOLD2, STAR(), 0, 1.02, .16, 0, 0, 0, .05);
    for (let i = 0; i < 7; i++) { const a = -1.2 + i * .4; k.sx(LEAF, .05, Math.sin(a) * .3, .76, .3 + Math.cos(a) * .06, 1.5, .4, .8, 0, a, 0); } };

  /* ---- Cosimo, meteor nights ---- */
  DEF.f_v_starjar = k => { const y = ktable(k, '#3a4a78'); k.c(BRASS, .22, .24, .04, 0, y + .02, 0, 12).c(BRASS, .1, .1, .03, 0, y + .5, 0, 8).s(BRASS, .03, 0, y + .54, 0); [[0, .16, 0, .09, 0], [.08, .3, .04, .06, 1], [-.08, .26, -.05, .07, 2], [.02, .4, -.02, .05, .5], [-.05, .1, .08, .05, 1.5]].forEach(([x, dy, z, s, r]) => k.g('*#fff2a0', STAR(), x, y + dy, z, 0, r, r * .4, s));
    return { glow: ['#ffe070', 1], fin: g => { const m = mesh(g, gCyl(.2, .2, .44, 14), glassMat(), 0, y + .26, 0); m.castShadow = false; } }; };
  DEF.f_v_meteorite = k => { const D1 = '#7a6248', D2 = '#5a4632'; k.push(0, 0, 0, 0, 0, 0, .86); for (let i = 0; i < 11; i++) { const a = i * TAU / 11, r = .56 + (i % 2) * .06; k.sl(i % 2 ? D1 : D2, .18 + (i % 3) * .03, Math.cos(a) * r, .06, Math.sin(a) * r, 1.2, .6, 1, 0, -a, 0); } k.c(D2, .56, .6, .06, 0, .03, 0, 14);
    k.sl('#3a3440', .36, 0, .3, 0, 1.05, .85, .95, .2, .5, .1).sl('#4a4450', .2, .2, .46, .1, 1, .8, 1).sl('#2e2a34', .22, -.2, .36, -.1, 1, .9, 1); [[.1, .52, .26, .3, 1], [-.22, .4, .22, .26, 2.2], [.3, .3, .1, .22, .3], [-.05, .58, -.1, .2, 4], [.2, .2, .3, .18, 5], [-.32, .24, .0, .2, 3]].forEach(([x, y, z, L, r]) => k.g('*#ffb050', SPH_XL(), x, y, z, r * .3, r, r * .6, L * .5, .02, .035));
    for (const [x, z] of [[.5, .5], [-.6, .3], [.3, -.62]]) k.sx(D1, .06, x, .04, z, 1, .6, 1); k.pop();
    return { glow: ['#ff7030', 1], fin: g => { g.userData.core = part(g, 'vmet', q => q.g('*#ffd080', SPH_XL(), 0, 0, 0, 0, 0, 0, .1, .06, .1), .02, .52, .05); const s = mesh(g, SPH_LO(), MC.vsmoke || (MC.vsmoke = new THREE.MeshBasicMaterial({ color: '#f0e8e0', transparent: true, opacity: .22, depthWrite: false })), 0, .9, 0); s.scale.setScalar(.1); g.userData.smoke = s; },
      anim: (g, t) => { const c = g.userData.core, p = 1 + Math.sin(t * 2.2) * .18; c.scale.set(p, p, p); const u = (t * .25) % 1, s = g.userData.smoke; s.position.y = .7 + u * .7; s.scale.setScalar(.08 + u * .16); s.visible = u < .9; } }; };

  /* ---- Sorrel, golden hour ---- */
  PIC.v_sunset = (g, w, h) => { g.fillStyle = '#f6ecd6'; g.fillRect(0, 0, w, h); g.save(); g.beginPath(); g.moveTo(0, 0); g.lineTo(w * .86, 0); g.lineTo(w * .7, h); g.lineTo(0, h); g.clip(); g.fillStyle = grad(g, 0, 0, 0, h * .62, ['#f6a04a', '#ffc860', '#ffe8a0']); g.fillRect(0, 0, w, h * .62);
    glowDot(g, w * .4, h * .6, h * .5, 'rgba(255,250,220,.95)', 'rgba(255,220,140,0)'); g.fillStyle = '#fff6d0'; g.beginPath(); g.arc(w * .4, h * .6, h * .14, 0, TAU); g.fill(); g.fillStyle = grad(g, 0, h * .62, 0, h, ['#e8a850', '#b8703a']); g.fillRect(0, h * .62, w, h * .4);
    g.fillStyle = 'rgba(255,240,190,.8)'; for (let i = 0; i < 6; i++) g.fillRect(w * .4 - 22 + i * 3, h * (.66 + i * .05), 44 - i * 6, 2); g.fillStyle = '#6a3a2a'; g.beginPath(); g.moveTo(w * .1, h * .62); g.lineTo(w * .2, h * .5); g.lineTo(w * .3, h * .62); g.fill(); g.restore();
    g.strokeStyle = 'rgba(120,100,80,.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(w * .74, h * .62); g.lineTo(w, h * .62); g.moveTo(w * .86, h * .3); g.arc(w * .84, h * .3, 8, 0, TAU); g.stroke(); };
  DEF.w_v_sunset = k => { const o = framed(k, GOLD, 1.9, 1.3, 'v_sunset', 160, 108); k.b(PINE, .5, .03, .12, .5, -.72, .06).c(CORAL, .012, .012, .2, .4, -.69, .08, 4, 0, 0, PI / 2).c(SKYB, .012, .012, .2, .6, -.69, .1, 4, 0, .4, PI / 2); return o; };
  DEF.f_v_sunlamp = k => { k.c(BRASS, .28, .32, .06, 0, .03, 0, 14).c(BRASS, .03, .04, 1.3, 0, .7, 0, 8).s(BRASS, .06, 0, 1.36, 0).c(BRASS, .46, .46, .05, 0, 1.8, 0, 22, PI / 2).g('*#ffc860', gCyl(.4, .4, .07, 22), 0, 1.8, 0, PI / 2);
    for (let i = 0; i < 12; i++) { const a = i * TAU / 12, L = i % 2 ? .16 : .26; k.g(BRASS, P4(), Math.sin(a) * (.47 + L / 2), 1.8 + Math.cos(a) * (.47 + L / 2), 0, 0, 0, -a, .06, L, .02); } return { glow: ['#ff9a30', .9] }; };

  /* ---- Chinook, when the fish run ---- */
  DEF.f_v_smokerack = k => { for (const s of [-1, 1]) { k.st(PINE, 'c', .035, 1.7, s * .62, 0, .3, PI / 2, -.18, 1, 1, 5).st(PINE, 'c', .035, 1.7, s * .62, 0, -.3, PI / 2, .18, 1, 1, 5); } k.c(PINE, .03, .03, 1.5, 0, 1.62, 0, 6, 0, 0, PI / 2);
    const cs = ['#d88a6a', '#c8785a', '#e09a78', '#c8785a', '#d88a6a']; for (let i = 0; i < 5; i++) { const x = -.5 + i * .25; k.c(ROPE, .006, .006, .14, x, 1.54, 0, 3); vfish(k, x, 1.26, 0, .36 + (i % 2) * .05, cs[i], PI / 2, PI / 2); }
    k.c(STONE, .3, .34, .1, 0, .05, 0, 10).g('*#ff9040', gCyl(.24, .24, .03, 10), 0, .11, 0).c('@bark', .04, .04, .4, 0, .14, 0, 5, 0, .5, PI / 2).c('@bark', .04, .04, .4, 0, .14, 0, 5, 0, -.7, PI / 2); return { glow: ['#ff6020', .9] }; };
  PIC.v_run = (g, w, h) => { g.fillStyle = '#e8dcc0'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 3) { g.fillStyle = 'rgba(120,90,60,.08)'; g.fillRect(0, y, w, 1); } g.fillStyle = '#5a9ab8'; g.beginPath(); g.moveTo(0, h * .7); g.bezierCurveTo(w * .3, h * .5, w * .6, h * .9, w, h * .4); g.lineTo(w, h * .62); g.bezierCurveTo(w * .6, h * 1.1, w * .3, h * .72, 0, h * .92); g.fill();
    g.fillStyle = '#e8785a'; [[.14, .74, 14], [.3, .68, 16], [.46, .76, 16], [.62, .74, 18], [.8, .56, 18], [.92, .46, 14]].forEach(([x, y, L]) => fishShape(g, x * w, y * h, L, 1)); g.fillStyle = '#5a8a5a'; for (let i = 0; i < 7; i++) { const x = (i + .5) * w / 7; g.beginPath(); g.moveTo(x, h * .12); g.lineTo(x - 8, h * .36); g.lineTo(x + 8, h * .36); g.fill(); }
    g.fillStyle = '#c8443a'; for (let x = 4; x < w; x += 12) { g.fillRect(x, 3, 6, 4); g.fillRect(x, h - 7, 6, 4); } };
  DEF.w_v_run = k => { k.c(WAL, .035, .035, 2.0, 0, .7, .05, 8, 0, 0, PI / 2).s(BRASS, .05, -1.0, .7, .05).s(BRASS, .05, 1.0, .7, .05); for (let i = 0; i < 9; i++) k.c(CORAL, .012, .012, .14, -.8 + i * .2, -.72, .03, 4);
    return { fin: g => mesh(g, geo('vrun', () => new THREE.PlaneGeometry(1.8, 1.34)), mapMat('pic_v_run', pic('v_run', 160, 120), { side: THREE.DoubleSide }), 0, .02, .035) }; };

  /* ---- Juno, midwinter ---- */
  DEF.f_v_parcels = k => { vparcel(k, -.14, 0, -.1, .5, .4, .5, '#c8343a', GOLD2, .2); vparcel(k, .26, 0, .2, .34, .26, .34, '#3a8a5a', WHITE, -.3); vparcel(k, -.28, 0, .3, .26, .2, .26, SKYB, CORAL, .6); vparcel(k, -.1, .4, -.1, .3, .22, .3, WHITE, '#c8343a', .7); vparcel(k, .28, .26, .2, .2, .16, .2, MUST, '#3a8a5a', .1);
    k.sx('#3a8a5a', .08, -.06, .66, -.06, 1.6, .3, .7, 0, .6, 0).sx('#3a8a5a', .08, -.14, .66, -.1, 1.6, .3, .7, 0, 2.4, 0).sx('#c8343a', .035, -.1, .68, -.08); };
  DEF.f_v_train = k => { k.c('#f4f8fa', .92, .95, .06, 0, .03, 0, 22).t(WAL2, .66, .02, 0, .07, 0, PI / 2).t(WAL2, .54, .02, 0, .07, 0, PI / 2); for (let i = 0; i < 14; i++) { const a = i * TAU / 14; k.b(WAL, .22, .02, .05, Math.cos(a) * .6, .065, Math.sin(a) * .6, 0, -a, 0); }
    pot(k, 0, .06, 0, .16, .16, '#c8343a'); k.n('#2f7a4a', .3, .44, 0, .44, 0, 8).n('#2f7a4a', .24, .4, 0, .68, 0, 8).n('#2f7a4a', .17, .34, 0, .9, 0, 8).g('*#fff2a0', STAR(), 0, 1.12, 0, 0, 0, 0, .07); [[.2, .36, .1, '*#ff7060'], [-.16, .5, .14, '*#70c0ff'], [.1, .64, -.14, '*#ffe070'], [-.1, .8, .1, '*#ff7060'], [.12, .9, .06, '*#70ff90']].forEach(([x, y, z, c]) => k.sx(c, .03, x, y, z));
    return { glow: ['#ffffff', .7], fin: g => { const h = new THREE.Group(); g.add(h); g.userData.tr = h; const p = part(h, 'vtrain', q => { [[0, '#c8343a', 1], [.36, '#3a8a5a', 0], [.7, MUST, 0]].forEach(([a, c, eng]) => { q.push(0, 0, 0, 0, -a, 0).push(0, 0, .6, 0, 0, 0); q.b(c, .26, .12, .15, 0, .16, 0).b(IRON, .28, .03, .16, 0, .09, 0); for (const sx of [-1, 1]) for (const sz of [-1, 1]) q.c(IRON, .04, .04, .02, sx * .08, .1, sz * .085, 8, PI / 2);
          if (eng) q.c(IRON, .06, .06, .16, -.06, .25, 0, 8, 0, 0, PI / 2).c(IRON, .025, .035, .1, -.1, .34, 0, 6).b(c, .1, .14, .15, .08, .28, 0).b(GOLD, .12, .02, .17, .08, .36, 0); else q.b(GOLD2, .2, .05, .11, 0, .23, 0); q.pop().pop(); }); }, 0, 0, 0); p.name = 'cars'; },
      anim: (g, t) => { g.userData.tr.rotation.y = t * .6; } }; };

  /* ---- Ermintrude, the turn of the year ---- */
  DEF.f_v_sparklers = k => { pot(k, 0, 0, 0, .24, .3, '#3d5c90'); k.c('#e8d8a8', .21, .21, .02, 0, .3, 0, 10); const tips = [[0, 0, .9], [.5, .28, .8], [1.9, .3, .74], [3.3, .26, .84], [4.6, .3, .7]]; tips.forEach(([a, tl, L]) => k.st(TIN, 'c', .008, L, 0, .3, 0, a, tl, 1, 1, 3));
    k.t(GOLD, .245, .02, 0, .2, 0, PI / 2).g(GOLD2, STAR(), 0, .16, .25, 0, 0, 0, .05);
    return { glow: ['#ffe8a0', 1], fin: g => { g.userData.sp = tips.map(([a, tl, L]) => part(g, 'vspk', q => { for (let j = 0; j < 6; j++) { const b = j * 2.4, e = (j % 3) * .9 - .9; q.g('*#fff6c0', UBOX(), Math.cos(b) * Math.cos(e) * .06, Math.sin(e) * .06, Math.sin(b) * Math.cos(e) * .06, e, b, 0, .12, .014, .014); } q.sx('*#ffffff', .028, 0, 0, 0); }, -Math.sin(tl) * Math.cos(a) * L, .3 + Math.cos(tl) * L, Math.sin(tl) * Math.sin(a) * L)); },
      anim: (g, t) => { g.userData.sp.forEach((p, i) => { const s = .8 + Math.abs(Math.sin(t * 9 + i * 1.7)) * .7; p.scale.set(s, s, s); p.rotation.set(t * 5 + i, t * 3.1, 0); }); } }; };
  DEF.f_v_yearbell = k => { for (const s of [-1, 1]) k.b(WAL, .12, 1.9, .12, s * .56, .95, 0).b(WAL2, .2, .1, .7, s * .56, .05, 0); k.b(WAL, 1.36, .12, .16, 0, 1.94, 0).b(WAL2, 1.5, .06, .22, 0, 2.03, 0);
    for (let i = 0; i < 9; i++) { const x = -.52 + i * .13; k.sx(i % 3 ? '#3a8a5a' : '#2f7a4a', .09, x, 1.84 - Math.sin((i + .5) / 9 * PI) * .1, .1, 1, .7, .7); if (i % 2) k.sx(i % 4 === 1 ? CORAL : GOLD2, .035, x, 1.78 - Math.sin((i + .5) / 9 * PI) * .1, .15); }
    return { fin: g => { g.userData.bell = part(g, 'vyb', q => { q.c(IRON, .03, .03, .14, 0, -.07, 0, 6).hs(BRASS, .3, 0, -.5, 0, 1, 1.2, 1).c(BRASS, .34, .3, .1, 0, -.52, 0, 16).t(GOLD2, .34, .025, 0, -.57, 0, PI / 2).s(IRON, .07, 0, -.62, 0).c(ROPE, .012, .012, .5, .0, -.9, 0, 4).sx(CORAL, .05, 0, -1.16, 0, 1, 1.6, 1); }, 0, 1.88, 0); },
      anim: (g, t) => { g.userData.bell.rotation.z = Math.sin(t * 1.5) * .16; } }; };

  /* ---- Hob, the end of October ---- */
  DEF.f_v_jack = k => { pumpkin(k, 0, 0, 0, .4, '#f08a2a', 0); pumpkin(k, .3, 0, .3, .14, '#f6a23a', 1); for (const s of [-1, 1]) k.g('*#ffe070', P4(), s * .13, .3, .41, .15, 0, 0, .07, .1, .03); k.g('*#ffe070', P4(), 0, .21, .425, .1, 0, PI, .04, .05, .03);
    for (let i = 0; i < 5; i++) k.g('*#ffe070', UBOX(), -.16 + i * .08, .11 + (i % 2) * .03 + Math.abs(i - 2) * .02, .42 - Math.abs(i - 2) * .025, 0, 0, 0, .06, .05, .03); k.sx(LEAF, .08, .1, .5, .04, 1.6, .3, .8, 0, .5, 0); return { glow: ['#ff9a20', 1] }; };
  DEF.f_v_cauldron = k => { for (let i = 0; i < 4; i++) k.push(0, 0, 0, 0, i * PI / 2 + .4, 0).c('@bark', .06, .06, .6, .22, .08, 0, 6, 0, 0, PI / 2).pop(); k.g('*#ff8030', SPH_XL(), 0, .12, 0, 0, 0, 0, .26, .1, .26);
    for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + .3; k.c(IRON, .04, .03, .3, Math.cos(a) * .4, .2, Math.sin(a) * .4, 5); } k.s(IRON, .54, 0, .68, 0, 1, .82, 1).t(IRON, .46, .06, 0, 1.0, 0, PI / 2).g('*#8aff70', gCyl(.43, .43, .02, 16), 0, 1.02, 0);
    for (const s of [-1, 1]) k.t(IRON, .1, .02, s * .54, .86, 0, 0, 0, s * .3); k.c(PINE, .02, .02, .7, .26, 1.24, .1, 5, 0, 0, -.5).sx('*#8aff70', .05, -.2, 1.03, .16).sx('*#8aff70', .04, .14, 1.03, -.2);
    return { glow: ['#70ff40', .7], fin: g => { g.userData.bub = [0, 1, 2].map(i => part(g, 'vcb', q => q.sx('*#c8ffb0', .05, 0, 0, 0), [-.16, .14, 0][i], 1.05, [.1, -.08, .2][i])); },
      anim: (g, t) => { g.userData.bub.forEach((b, i) => { const u = (t * .5 + i * .37) % 1; b.position.y = 1.04 + u * .5; b.scale.setScalar(.5 + u * 1.2); b.visible = u < .85; }); } }; };

  /* ---- Hattie, harvest home ---- */
  DEF.f_v_pietable = k => { legs(k, PINE, .3, .3, .7, .035); k.b(PINE, .8, .05, .8, 0, .72, 0).b('#f0e0c8', .84, .012, .5, 0, .752, 0).b(CORAL, .84, .014, .06, 0, .753, .16).b(CORAL, .84, .014, .06, 0, .753, -.16);
    [[-.16, .1, '#c8843a', '#a8342a'], [.18, -.12, '#d89a4a', '#e8a030']].forEach(([x, z, cr, fl]) => { k.c(TIN, .2, .15, .06, x, .79, z, 14).c(fl, .18, .18, .02, x, .825, z, 12).t(cr, .185, .025, x, .83, z, PI / 2); for (let i = -1; i <= 1; i++) k.b(cr, .34, .014, .03, x, .842, z + i * .09).b(cr, .03, .015, .34, x + i * .09, .846, z); });
    k.c(CREAM, .07, .09, .2, .24, .86, .24, 8).t(CREAM, .05, .014, .32, .86, .24); };
  DEF.f_v_feast = k => { legs(k, WAL, 1.24, .42, .78, .05); k.b(WAL, 2.8, .08, 1.06, 0, .82, 0).b('#f0e0c8', 2.84, .012, .44, 0, .868, 0).b(CORAL, 2.84, .014, .05, 0, .869, .16).b(CORAL, 2.84, .014, .05, 0, .869, -.16);
    pumpkin(k, 0, .87, 0, .2, '#f08a2a', 0); vcandle(k, -.44, .87, 0, .22); vcandle(k, .44, .87, 0, .22); k.sl('#c8843a', .2, -.9, .95, 0, 1.4, .6, .9).b('#a8642a', .02, .02, .2, -.96, 1.06, 0, 0, .5, 0).b('#a8642a', .02, .02, .2, -.84, 1.06, 0, 0, .5, 0);
    k.hs('=@wood#c89868', .2, .9, 1.0, 0, 1, .6, 1, PI).sx('#c8343a', .07, .86, .98, .02).sx('#7ab85a', .07, .96, .98, -.04).sx('#c8343a', .07, .92, 1.02, .06).sx(MUST, .06, .84, .99, -.08);
    for (const [x, z, c] of [[-1.1, .34, MUST], [-.5, -.34, CREAM], [.5, .34, CREAM], [1.1, -.34, MUST], [-.1, .36, CREAM], [.1, -.36, CREAM]]) k.c(c, .13, .1, .02, x, .87, z, 12); k.c(MUST, .04, .04, .26, 1.2, .9, .1, 6, PI / 2, .3, 0).c(MUST, .04, .04, .26, 1.28, .9, .0, 6, PI / 2, -.2, 0).sx(LEAF, .06, 1.2, .9, .24, 1.6, .4, .8);
    return { glow: ['#ffb040', .9] }; };

  /* ---- Primrose, egg season ---- */
  DEF.f_v_eggbasket = k => { k.hs('=@wood#c8a060', .36, 0, .34, 0, 1, .8, 1, PI).t('@wood#b08848', .36, .035, 0, .34, 0, PI / 2).t('@wood#b08848', .34, .025, 0, .34, 0, 0, 0, 0, PI).sl(LEAF2, .3, 0, .26, 0, 1, .3, 1);
    const cs = [PINK, SKYB, MUST, '#c8a8ff', LEAF2, CORAL, WHITE]; for (let i = 0; i < 7; i++) { const a = i * TAU / 6, r = i < 6 ? .19 : 0; k.sl(cs[i], .09, Math.cos(a) * r, .36 + (i === 6 ? .06 : 0), Math.sin(a) * r, 1, 1.3, 1, (i % 3 - 1) * .4, 0, (i % 2) * .5 - .2); if (i % 2 === 0) k.t(WHITE, .086, .012, Math.cos(a) * r, .36 + (i === 6 ? .06 : 0), Math.sin(a) * r, PI / 2); }
    for (const s of [-1, 1]) { const c = k; c.g(PINK, gCyl(0, .1, .16, 4), s * .08, .68, 0, 0, 0, s * PI / 2, 1, 1, .4); } k.sx(PINK, .04, 0, .68, 0); for (let i = 0; i < 5; i++) blade(k, Math.cos(i * 1.3) * .36, 0, Math.sin(i * 1.3) * .36, i, .3, .24, i % 2 ? LEAF : LEAF2); };
  DEF.f_v_greategg = k => { k.c(GOLD, .3, .34, .06, 0, .03, 0, 14).c(GOLD, .06, .1, .2, 0, .16, 0, 8).hs('=' + GOLD, .22, 0, .42, 0, 1, .7, 1, PI); const E = '#f6e8d8'; k.s(E, .36, 0, .74, 0, 1, 1.3, 1);
    k.t(PINK, .352, .03, 0, .78, 0, PI / 2).t(SKYB, .31, .028, 0, .98, 0, PI / 2).t(SKYB, .325, .028, 0, .56, 0, PI / 2).t(GOLD2, .2, .02, 0, 1.12, 0, PI / 2);
    for (let i = 0; i < 10; i++) { const a = i * TAU / 10; k.sx(i % 2 ? MUST : '#c8a8ff', .035, Math.cos(a) * .35, .88, Math.sin(a) * .35).sx(i % 2 ? LEAF2 : CORAL, .035, Math.cos(a + .3) * .355, .67, Math.sin(a + .3) * .355); } k.sx('#f6d048', .07, 0, 1.24, 0).sx('#f6d048', .05, 0, 1.32, .03).n('#f2a35e', .016, .04, 0, 1.31, .08, 4, PI / 2); };

  /* ---- Paloma, the middle of February ---- */
  DEF.f_v_postbox = k => { const Rd = '#c8343a'; k.c(IRON, .3, .32, .1, 0, .05, 0, 12).c(Rd, .26, .26, 1.1, 0, .65, 0, 14).c(Rd, .3, .28, .08, 0, 1.24, 0, 14).hs(Rd, .28, 0, 1.28, 0, 1, .5, 1).b(IRON, .26, .05, .04, 0, 1.0, .25).b(CREAM, .2, .14, .02, 0, .76, .262);
    vheart(k, 0, .5, .27, .13, PINK); k.b(WHITE, .2, .13, .012, .04, 1.02, .28, .5, 0, .2).b(PINK2, .18, .12, .012, -.05, 1.03, .27, .4, 0, -.25); vheart(k, .04, 1.05, .3, .04, Rd); k.sx(WHITE, .09, .08, 1.46, 0, 1.2, .9, .9).sx(WHITE, .06, .16, 1.54, .02).n('#f2a35e', .015, .05, .21, 1.53, .02, 4, 0, 0, -PI / 2).g(WHITE, P4(), -.04, 1.5, 0, 0, 0, 1.0, .08, .14, .03); };
  DEF.f_v_loveseat = k => { const Wc = '@wood#e8d0c0', Cu = '#e87a9a'; legs(k, Wc, .8, .3, .4, .04); k.b(Wc, 1.8, .08, .76, 0, .44, 0).b(Cu, 1.7, .1, .68, 0, .53, .02);
    k.push(0, 1.14, -.32, -.1, 0, 0).sl(Wc, .56, -.36, .2, 0, 1, 1, .12).sl(Wc, .56, .36, .2, 0, 1, 1, .12).g(Wc, gCyl(.92, 0, 1.0, 8), 0, -.42, 0, 0, 0, 0, 1, 1, .1).sl(Cu, .44, -.34, .2, .05, 1, 1, .1).sl(Cu, .44, .34, .2, .05, 1, 1, .1).g(Cu, gCyl(.7, 0, .78, 8), 0, -.28, .05, 0, 0, 0, 1, 1, .08).pop();
    for (const s of [-1, 1]) k.b(Wc, .08, .3, .7, s * .88, .66, 0).c(Wc, .06, .06, .74, s * .88, .84, 0, 8, PI / 2); k.sl(WHITE, .2, -.5, .7, 0, 1, 1, .5, 0, .3, .2); vheart(k, .5, .74, .06, .2, WHITE); };

  /* ---- Finn, the middle of March ---- */
  const vclover = (k, x, y, z, s, col, n) => { for (let i = 0; i < (n || 3); i++) { const a = i * TAU / (n || 3); k.sx(col, .07 * s, x + Math.cos(a) * .06 * s, y, z + Math.sin(a) * .06 * s, 1, .3, 1); } return k; };
  DEF.f_v_cloverpot = k => { pot(k, 0, 0, 0, .34, .4); const G1 = '#3a9a4a', G2 = '#5ab85a'; k.sl(G1, .34, 0, .42, 0, 1, .4, 1); for (let i = 0; i < 11; i++) { const a = i * 2.4, r = .08 + (i % 4) * .08; vclover(k, Math.cos(a) * r, .56 + (i % 3) * .04, Math.sin(a) * r, 1.2 + (i % 2) * .3, i % 2 ? G1 : G2); }
    k.c(G2, .01, .01, .3, .06, .74, .06, 4); vclover(k, .06, .9, .06, 1.6, '#6ad06a', 4); k.sx(GOLD2, .03, .06, .91, .06); for (let i = 0; i < 3; i++) vclover(k, Math.cos(i * 2.1) * .36, .4 - i * .04, Math.sin(i * 2.1) * .36, 1, G2); };
  DEF.f_v_rainbow = k => { const cs = ['#e8604c', '#f2a35e', '#f6d060', '#6ab86a', '#5a9ad8', '#9a7ad0']; k.push(.05, 0, 0); cs.forEach((c, i) => k.g(c, geo('vrb' + i, () => new THREE.TorusGeometry(1.0 - i * .07, .04, 5, 20, PI)), -.06, .06, 0)); for (const [x, y, r] of [[-1.0, .14, .22], [-.78, .1, .18], [-1.2, .1, .16], [-.96, .3, .16]]) k.sl(WHITE, r, x, y, 0, 1, .9, .9);
    k.sl(IRON, .3, .76, .28, 0, 1, .9, 1).t(IRON, .25, .04, .76, .5, 0, PI / 2).g('*' + GOLD, SPH_LO(), .76, .5, 0, 0, 0, 0, .23, .1, .23); for (let i = 0; i < 6; i++) { const a = i * 1.9; k.g('*' + GOLD2, gCyl(.05, .05, .014, 8), .76 + Math.cos(a) * .12, .58 + (i % 2) * .02, Math.sin(a) * .12, (i % 3) * .5, 0, .3); }
    for (let i = 0; i < 3; i++) k.c(IRON, .03, .02, .1, .76 + Math.cos(i * 2.1) * .2, .04, Math.sin(i * 2.1) * .2, 5); vclover(k, 1.1, .04, .2, 1.2, '#4aa84a'); vclover(k, .4, .04, .26, 1, '#4aa84a'); k.c(GOLD, .05, .05, .014, 1.04, .01, -.1, 8).pop(); return { glow: ['#ffc840', .7] }; };

  /* ---- Posy, in May ---- */
  const vbloom = (k, x, y, z, r, h, col, n) => { k.c(TIN, r, r * .8, h, x, y + h / 2, z, 10); for (let i = 0; i < (n || 5); i++) { const a = i * TAU / (n || 5); k.c(LEAF, .008, .008, .2, x + Math.cos(a) * r * .5, y + h + .1, z + Math.sin(a) * r * .5, 3).sx(col[i % col.length], r * .42, x + Math.cos(a) * r * .55, y + h + .22 + (i % 2) * .04, z + Math.sin(a) * r * .55); } return k; };
  DEF.f_v_flowercart = k => { const Wc = '#8fb8a0', W2 = '#7aa48c'; k.push(-.2, 0, 0).b(Wc, 1.3, .08, .72, -.1, .56, 0).b(W2, 1.3, .2, .05, -.1, .68, .36).b(W2, 1.3, .2, .05, -.1, .68, -.36).b(W2, .05, .2, .72, -.75, .68, 0).b(W2, .05, .2, .72, .55, .68, 0); for (const s of [-1, 1]) { vwheel(k, -.2, .34, s * .42, .34, WAL2); k.c(PINE, .025, .025, .7, .86, .6, s * .3, 5, 0, 0, PI / 2 - .2); }
    k.c(WAL2, .03, .03, .56, .62, .28, 0, 5); vbloom(k, -.5, .6, .12, .14, .26, [PINK, PINK2, WHITE]); vbloom(k, -.14, .6, -.12, .15, .3, [MUST, '#f6d060', '#f2a35e']); vbloom(k, .24, .6, .12, .14, .24, ['#c8a8ff', SKYB, WHITE]); vbloom(k, .32, .6, -.18, .11, .2, [CORAL, PINK]); vbloom(k, -.56, .6, -.2, .1, .18, [WHITE, '#f6d060'], 4);
    k.b(CREAM, .3, .16, .012, -.1, .68, .39).b(PINK, .22, .03, .014, -.1, .7, .392).pop(); };
  DEF.f_v_swing = k => { for (const s of [-1, 1]) { k.st(WHITE, 'c', .04, 2.0, s * .92, 0, .34, PI / 2, -.17, 1, 1, 6).st(WHITE, 'c', .04, 2.0, s * .92, 0, -.34, PI / 2, .17, 1, 1, 6); } k.c(WHITE, .04, .04, 2.0, 0, 1.96, 0, 8, 0, 0, PI / 2);
    const cs = [PINK, PINK2, CORAL, WHITE]; for (let i = 0; i < 12; i++) { const x = -.9 + i * .165; k.sx(i % 3 ? LEAF : LEAF2, .07, x, 2.0 + (i % 2) * .04, .04 * (i % 3 - 1), 1.3, .6, 1); if (i % 2) k.sx(cs[(i >> 1) % 4], .05, x, 2.07, .05); } for (let i = 0; i < 4; i++) k.sx(i % 2 ? PINK : CORAL, .045, -.92 + (i % 2) * .03, 1.6 - i * .32, .28 - i * .08).sx(LEAF, .05, -.9, 1.5 - i * .32, .26 - i * .08, 1, 1.4, .6);
    return { fin: g => { g.userData.sw = part(g, 'vswing', q => { const Wc = WHITE; for (const s of [-1, 1]) q.c(ROPE, .012, .012, 1.3, s * .6, -.65, 0, 4); q.b(Wc, 1.4, .06, .5, 0, -1.36, 0).b(Wc, 1.4, .5, .05, 0, -1.08, -.24, .14).b(PINK, 1.3, .08, .42, 0, -1.3, .02).sl(SKYB, .16, -.4, -1.14, -.12, 1, 1, .5, 0, .3, .1).sl(MUST, .16, .42, -1.14, -.12, 1, 1, .5, 0, -.3, -.1); for (const s of [-1, 1]) q.b(Wc, .06, .26, .46, s * .7, -1.22, 0); }, 0, 1.94, 0); },
      anim: (g, t) => { g.userData.sw.rotation.x = Math.sin(t * 1.1) * .1; } }; };

  /* ---- Sparks, the start of July ---- */
  DEF.f_v_picnic = k => { for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) k.b((i + j) % 2 ? '#c8343a' : WHITE, .26, .02, .26, -.52 + i * .26, .012, -.52 + j * .26); k.b('@wood#c8a060', .44, .26, .3, -.3, .16, -.26, 0, .3, 0).b('@wood#b08848', .46, .03, .32, -.3, .3, -.26, 0, .3, 0).t('@wood#b08848', .16, .02, -.3, .3, -.26, 0, .3, 0, PI);
    k.c(TIN, .18, .14, .05, .26, .05, .2, 14).c('#a8342a', .16, .16, .02, .26, .08, .2, 12).t('#d89a4a', .165, .022, .26, .085, .2, PI / 2).c('#bfe8f0', .08, .09, .24, .34, .14, -.3, 10).c('#f6e080', .075, .085, .16, .34, .11, -.3, 10).t('#bfe8f0', .05, .012, .43, .16, -.3);
    k.c(PINE, .008, .008, .4, -.1, .22, .34, 3).b('#3f6fb0', .1, .08, .01, -.04, .38, .34).b('#c8343a', .2, .028, .01, .06, .4, .34).b(WHITE, .2, .028, .01, .06, .372, .34).b('#c8343a', .2, .028, .01, .06, .344, .34).sl('#3a8a4a', .14, .0, .1, .36, 1.3, .7, 1, 0, .4, 0).sx('#e8604c', .1, .0, .12, .36, 1.2, .5, .9, 0, .4, 0); };
  DEF.f_v_sparkfount = k => { k.c(STONE, .34, .36, .05, 0, .025, 0, 12).n('#c8343a', .16, .4, 0, .25, 0, 10).c(WHITE, .125, .16, .06, 0, .12, 0, 10).c('#3f6fb0', .07, .1, .06, 0, .3, 0, 10).g(GOLD2, STAR(), 0, .2, .13, -.3, 0, 0, .04);
    k.c('#8fb8c8', .07, .08, .26, .3, .13, -.16, 8); for (const [dx, c] of [[-.03, '#3f6fb0'], [.03, '#c8343a']]) k.c(PINE, .008, .008, .6, .3 + dx, .5, -.16, 3, 0, 0, dx * 5).c(c, .035, .035, .16, .3 + dx * 3.2, .74, -.16, 6, 0, 0, dx * 5).n(WHITE, .04, .07, .3 + dx * 4, .85, -.16, 6, 0, 0, dx * 5);
    return { glow: ['#fff0a0', 1], fin: g => { g.userData.sp = [0, 1, 2].map(i => part(g, 'vsf' + i, q => { for (let j = 0; j < 9; j++) { const a = j * 2.4 + i, r = .05 + (j % 3) * .05; q.g('*' + ['#fff6c0', '#ffd070', '#ffffff'][j % 3], SPH_XL(), Math.cos(a) * r, (j % 4) * .09, Math.sin(a) * r, 0, 0, Math.cos(a) * .5, .012, .05, .012); } }, 0, .46, 0)); },
      anim: (g, t) => { g.userData.sp.forEach((p, i) => { const u = (t * .9 + i / 3) % 1; p.position.y = .44 + u * .7; const s = .6 + u * 1.6; p.scale.set(s, 1 + u, s); p.rotation.y = t * 2 + i * 2; p.visible = u < .92; }); } }; };

  /* ---- Pop, in June ---- */
  DEF.f_v_recliner = k => { const A = '#6a8a6a', A2 = '#56745a'; for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.c(DK, .06, .045, .12, sx * .46, .06, sz * .3 - .1, 8); k.b(A2, 1.06, .3, .9, 0, .29, -.1).sl(A, .5, 0, .5, -.02, 1, .24, .8).push(0, .5, -.48, -.42, 0, 0).b(A2, 1.0, 1.0, .22, 0, .5, 0).sl(A, .46, 0, .52, .1, 1, 1, .22).sl(CREAM, .2, 0, .86, .16, 1.3, .6, .4).pop();
    for (const s of [-1, 1]) k.b(A2, .2, .42, .86, s * .56, .5, -.08).c(A, .12, .12, .88, s * .56, .72, -.08, 10, PI / 2); k.b(A2, .8, .08, .46, 0, .36, .56, .3).sl(A, .34, 0, .43, .56, 1.1, .2, .64, .3);
    k.b(WHITE, .44, .012, .34, .0, .6, .1, 0, .2, 0).b('#d8d0c0', .2, .004, .3, -.11, .608, .1, 0, .2, 0).sl('#c8343a', .09, -.3, .05, .9, .8, .5, 1.5, 0, .3, 0).sl('#c8343a', .09, -.08, .05, .94, .8, .5, 1.5, 0, -.2, 0).c(CREAM, .05, .045, .08, .56, .82, .1, 8).t(CREAM, .03, .008, .61, .82, .1); };
  DEF.f_v_grill = k => { for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + .5; k.st(IRON, 'c', .02, .76, Math.cos(a) * .32, 0, -Math.sin(a) * .32, a, .25, 1, 1, 4); } k.hs('=#c8343a', .4, 0, .92, 0, 1, .7, 1, PI).t(TIN, .4, .02, 0, .92, 0, PI / 2).g('*#ff8040', gCyl(.36, .36, .02, 14), 0, .84, 0);
    for (let i = -3; i <= 3; i++) k.c(IRON, .008, .008, Math.sqrt(.16 - i * i * .0121) * 2, i * .11, .925, 0, 3, PI / 2); vfish(k, -.08, .95, .08, .3, '#d8a070', 0, .3); vfish(k, .1, .95, -.1, .26, '#c89060', 0, .5);
    k.c(IRON, .012, .012, .36, .5, .86, .1, 4, 0, 0, .2).b(TIN, .04, .1, .1, .47, .7, .1).b(PINE, .36, .03, .2, -.54, .7, 0).c(CORAL, .04, .04, .12, -.6, .78, 0, 8).c(MUST, .04, .04, .12, -.5, .78, .04, 8).b(PINE, .03, .2, .03, -.4, .62, 0, 0, 0, .9);
    return { glow: ['#ff5020', .9], fin: g => { const s = mesh(g, SPH_LO(), MC.vsmoke || (MC.vsmoke = new THREE.MeshBasicMaterial({ color: '#f0e8e0', transparent: true, opacity: .22, depthWrite: false })), 0, 1.1, 0); s.scale.setScalar(.1); g.userData.smoke = s; }, anim: (g, t) => { const u = (t * .3) % 1, s = g.userData.smoke; s.position.set(Math.sin(t) * .05, 1.05 + u * .8, 0); s.scale.setScalar(.08 + u * .2); s.visible = u < .9; } }; };

  /* ---- Helio, the longest day ---- */
  DEF.f_v_sundial = k => { k.c(STONE, .34, .38, .1, 0, .05, 0, 8).c(STONE2, .16, .2, .7, 0, .45, 0, 8).c(STONE, .3, .22, .1, 0, .85, 0, 8).c(BRASS, .3, .3, .03, 0, .915, 0, 20).g(BRASS, P4(), 0, 1.0, -.02, PI / 2 - .9, 0, 0, .02, .34, .16);
    for (let i = 0; i < 12; i++) { const a = i * TAU / 12; k.b(IRON, .012, .008, .06, Math.sin(a) * .25, .934, Math.cos(a) * .25, 0, a, 0); } for (let i = 0; i < 6; i++) { const a = i * 1.1; k.sx(i % 2 ? LEAF : LEAF2, .06, Math.cos(a) * .19, .2 + i * .1, Math.sin(a) * .19, 1, 1.3, .5, 0, -a, 0); } k.sx(MUST, .05, .3, .12, .2).sx(MUST, .04, .36, .1, .1); };

  /* ---- Tuppence, the weekend market ---- */
  const vcrate = (k, x, y, z, w, ry, tilt, fruit) => { k.push(x, y, z, tilt || 0, ry || 0, 0).b('@wood#d8b080', w, .04, w * .7, 0, .02, 0); for (const s of [-1, 1]) k.b('@wood#c8a070', w, .2, .03, 0, .12, s * w * .35).b('@wood#c8a070', .03, .2, w * .7, s * w * .5, .12, 0); for (let i = 0; i < 6; i++) k.sx(fruit[i % fruit.length], w * .15, -w * .3 + (i % 3) * w * .3, .2 + (i % 2) * .02, (i < 3 ? -1 : 1) * w * .16); return k.pop(); };
  DEF.f_v_fruitcrates = k => { vcrate(k, -.1, 0, -.14, .66, .1, 0, ['#f2a35e', '#f6b060']); vcrate(k, .06, .24, -.18, .6, -.2, 0, ['#c8343a', '#7ab85a']); vcrate(k, .0, .04, .22, .56, .05, .45, ['#f6d060', '#f0e070']); k.b(CREAM, .2, .14, .012, .0, .56, -.18, -.2, -.2, 0).b(CORAL, .12, .03, .014, 0, .57, -.174, -.2, -.2, 0); };
  DEF.f_v_barrow = k => { const Wc = '@wood#b8683a'; k.push(-.22, 0, 0).b(Wc, 1.2, .07, .74, -.1, .5, 0).b(Wc, 1.2, .26, .05, -.1, .64, .37).b(Wc, 1.2, .26, .05, -.1, .64, -.37).b(Wc, .05, .26, .74, -.7, .64, 0); vwheel(k, -.36, .3, .43, .3, WAL2); vwheel(k, -.36, .3, -.43, .3, WAL2);
    for (const s of [-1, 1]) k.c(Wc, .03, .03, .8, .8, .56, s * .3, 5, 0, 0, PI / 2 - .12); k.c(WAL2, .03, .03, .5, .46, .25, 0, 5).c(COPPER, .16, .13, .16, -.46, .62, .1, 12).t(COPPER, .12, .014, -.46, .74, .1, 0, 0, 0, PI).c(IRON, .17, .15, .04, -.14, .58, -.14, 12).b(IRON, .26, .03, .04, .08, .58, -.14)
      .c(CORAL, .1, .1, .66, .22, .64, .16, 8, PI / 2).c(SKYB, .09, .09, .66, .38, .62, -.06, 8, PI / 2).c(MUST, .08, .08, .6, .2, .8, .06, 8, PI / 2).c(PINE, .02, .02, .9, -.66, 1.0, -.3, 5).g('*#ffd870', gCyl(.07, .07, .14, 8), -.66, 1.36, -.2).c(IRON, .08, .09, .03, -.66, 1.45, -.2, 8).c(IRON, .01, .01, .12, -.66, 1.44, -.25, 3, PI / 2).pop();
    return { glow: ['#ffa840', .8] }; };
  DEF.f_v_stall = k => { for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.c(PINE, .035, .035, sz > 0 ? 1.9 : 2.2, sx * 1.1, sz > 0 ? .95 : 1.1, sz * .56, 6); k.b(PINE, 2.3, .07, .8, 0, .86, .2).b('@wood#c8a070', 2.26, .78, .04, 0, .46, .58).b(CORAL, 2.26, .12, .045, 0, .76, .584);
    for (let i = 0; i < 8; i++) k.b(i % 2 ? CORAL : CREAM, .3, .03, 1.3, -1.05 + i * .3, 2.06, 0, .26).g(i % 2 ? CORAL : CREAM, gCyl(.15, .15, .03, 10, false, 0, PI), -1.05 + i * .3, 1.89, .63, PI / 2, 0, 0, 1, 1, 1);
    vcrate(k, -.76, .9, .2, .5, .1, .3, ['#f2a35e', '#f6b060']); vcrate(k, -.2, .9, .2, .5, 0, .3, ['#c8343a', '#7ab85a']); k.c(COPPER, .12, .1, .14, .34, .97, .16, 10).c(TIN, .1, .08, .2, .6, 1.0, .26, 10).c(SKYB, .09, .11, .16, .86, .98, .14, 10).sx(MUST, .1, .52, .96, .02, 1, .8, 1);
    k.c(IRON, .006, .006, .3, .8, 1.78, .3, 3).g('*#ffd870', gCyl(.08, .08, .16, 8), .8, 1.56, .3).c(IRON, .09, .1, .03, .8, 1.65, .3, 8).c(IRON, .1, .09, .03, .8, 1.47, .3, 8).b(CREAM, .5, .2, .02, 0, .5, .605).b(IRON, .34, .03, .022, 0, .53, .607).b(IRON, .2, .03, .022, 0, .46, .607); return { glow: ['#ffa840', .8] }; };

  /* ---- Sprig, spring ---- */
  DEF.f_v_raisedbed = k => { const Wc = '@wood#c8a070'; k.b(Wc, 1.36, .3, .06, 0, .15, .4).b(Wc, 1.36, .3, .06, 0, .15, -.4).b(Wc, .06, .3, .86, -.68, .15, 0).b(Wc, .06, .3, .86, .68, .15, 0).b('#5a4030', 1.3, .24, .76, 0, .14, 0); for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.b(WAL2, .08, .36, .08, sx * .68, .18, sz * .4);
    for (let i = 0; i < 10; i++) { const x = -.52 + (i % 5) * .26, z = i < 5 ? -.18 : .18; k.sx('#e8506a', .05, x, .28, z, 1, .8, 1).sx(LEAF2, .06, x - .03, .36, z, .6, 1.4, .4, 0, 0, .4).sx(LEAF, .06, x + .03, .37, z, .6, 1.5, .4, 0, 0, -.4); }
    k.c(PINE, .01, .01, .3, .6, .4, .32, 3).b(CREAM, .12, .08, .012, .6, .52, .32).b(TIN, .06, .2, .012, -.5, .3, .0, .5, .4, 0).c(WAL, .02, .02, .14, -.5, .42, .06, 4, .5, .4, 0); };
  DEF.f_v_arbour = k => { const Wc = WHITE; for (const s of [-1, 1]) { k.b(Wc, .1, 2.0, .1, s * .82, 1.0, .3).b(Wc, .1, 2.0, .1, s * .82, 1.0, -.3); for (let i = 0; i < 4; i++) k.b(Wc, .04, .04, .6, s * .82, .5 + i * .42, 0); } for (const z of [-.3, .3]) k.t(Wc, .82, .05, 0, 2.0, z, 0, 0, 0, PI); for (let i = 0; i < 7; i++) { const a = (i + .5) * PI / 7; k.b(Wc, .04, .04, .64, Math.cos(a) * .82, 2.0 + Math.sin(a) * .82, 0); }
    const L1 = '#b8a0e0', L2 = '#d0c0f0'; for (let i = 0; i < 7; i++) { const a = (i + .5) * PI / 7, x = Math.cos(a) * .8, y = 2.0 + Math.sin(a) * .8, z = (i % 3 - 1) * .24; k.sx(i % 2 ? LEAF : LEAF2, .13, x, y + .06, z, 1.3, .6, 1); for (let j = 0; j < 3; j++) k.sx(j % 2 ? L1 : L2, .085 - j * .018, x, y - .09 - j * .12, z + .03); }
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) k.sx(LEAF, .08, s * .84, .3 + i * .44, .32 * (i % 2 ? 1 : -1), .6, 1.2, 1); };

  /* ---- Lolly, summer ---- */
  DEF.f_v_coolbox = k => { k.b(SKYB, .8, .44, .56, 0, .24, 0).b(WHITE, .82, .06, .58, 0, .04, 0).b('#e8f6fa', .72, .04, .48, 0, .46, 0).push(0, .46, -.28, -1.9, 0, 0).b(WHITE, .82, .08, .58, 0, .04, .29).pop(); k.t(WHITE, .14, .02, 0, .5, .29, 0, PI / 2, 0, PI);
    [[-.24, .08, CORAL, .3], [-.06, -.06, '#f6d060', .26], [.14, .06, '#8fd8b0', .32], [.28, -.08, PINK, .24]].forEach(([x, z, c, h], i) => { k.c('#e0c090', .012, .012, .16, x, .5, z, 4).g(c, gCyl(.07, .07, h, 8), x, .56 + h / 2, z, 0, 0, (i % 2 ? .1 : -.1), 1, 1, .5).g(WHITE, gCyl(.072, .072, h * .3, 8), x, .56 + h * .16, z, 0, 0, (i % 2 ? .1 : -.1), 1, 1, .5); });
    for (let i = 0; i < 6; i++) k.g('#f4fcff', UBOX(), -.3 + i * .12, .5, .16 - (i % 2) * .3, i, i * 2, 0, .08, .08, .08); };
  DEF.f_v_icecart = k => { k.push(-.12, 0, 0).b(WHITE, 1.2, .6, .7, -.1, .76, 0).b(PINK, 1.24, .08, .74, -.1, 1.08, 0).b(PINK, 1.22, .1, .72, -.1, .46, 0); for (const s of [-1, 1]) { vwheel(k, -.36, .36, s * .41, .36, CORAL); k.c(TIN, .02, .02, .5, .7, .9, s * .26, 5, 0, 0, PI / 2); } k.c(TIN, .02, .02, .56, .94, .9, 0, 5, PI / 2).c(TIN, .03, .03, .46, .44, .23, 0, 5);
    for (const [x, c] of [[-.44, '#f6e0b0'], [-.14, '#e8a0b8'], [.16, '#a8785a']]) k.c(TIN, .12, .12, .04, x, 1.14, .1, 10).sl(c, .1, x, 1.19, .1, 1, .8, 1); k.n('#d8a868', .07, .2, -.36, 1.22, -.2, 8, PI).sl(PINK2, .07, -.36, 1.36, -.2).n('#d8a868', .07, .2, -.14, 1.22, -.2, 8, PI).sl('#f6e0b0', .07, -.14, 1.36, -.2);
    k.c(TIN, .02, .02, 1.4, .3, 1.8, -.06, 5); for (let i = 0; i < 8; i++) k.push(.3, 2.42, -.06, 0, i * TAU / 8, 0).g(i % 2 ? PINK : WHITE, gCyl(0, .26, .56, 3), 0, 0, .28, -1.05, 0, 0, 1, 1, .1).pop(); k.s(CORAL, .05, .3, 2.6, -.06);
    k.n('#d8a868', .09, .26, -.1, .78, .36, 8, PI).sl(PINK2, .09, -.1, .95, .36).sx(CORAL, .03, -.1, 1.04, .36).pop(); };

  /* ---- Bracken, autumn ---- */
  DEF.f_v_preserves = k => { const Wc = '@wood#a87848'; for (const s of [-1, 1]) k.b(Wc, .06, 1.5, .5, s * .64, .75, 0); const cs = ['#c8343a', '#e8a030', '#7a3a6a', '#d8742a', '#8ab04a', '#a8342a', '#f0c850', '#6a2a4a', '#c85a2a'];
    for (let r = 0; r < 3; r++) { const y = .16 + r * .5; k.b(Wc, 1.3, .05, .5, 0, y, 0); for (let i = 0; i < 3; i++) { const x = -.4 + i * .4, h = .2 + ((r + i) % 2) * .06, c = cs[r * 3 + i]; k.c(c, .12, .12, h, x, y + .025 + h / 2, .04, 10).c(CREAM, .13, .13, .03, x, y + .04 + h, .04, 10).t(CORAL, .125, .012, x, y + .02 + h, .04, PI / 2).b(CREAM, .12, .08, .01, x, y + .03 + h / 2, .162); } }
    k.b(Wc, 1.3, .05, .5, 0, 1.5, 0).sx(MUST, .1, -.3, 1.6, 0, 1.2, .8, 1).sx('#d8742a', .08, -.1, 1.59, .06).sl(LEAF, .1, .3, 1.55, 0, 1.6, .2, .8, 0, .4, 0); };
  DEF.f_v_ciderpress = k => { const Wc = WAL; for (const s of [-1, 1]) k.b(Wc, .14, 1.9, .14, s * .6, .95, 0).b(WAL2, .2, .1, .9, s * .6, .05, 0); k.b(Wc, 1.4, .14, .2, 0, 1.86, 0).b(Wc, 1.2, .1, .8, 0, .5, 0).c(IRON, .04, .04, .9, 0, 1.5, 0, 6).c(Wc, .34, .34, .08, 0, 1.1, 0, 12).b(IRON, .9, .04, .05, 0, 1.98, 0).s(IRON, .05, -.45, 1.98, 0).s(IRON, .05, .45, 1.98, 0);
    for (let i = 0; i < 12; i++) { const a = i * TAU / 12; k.b('@wood#c89868', .14, .5, .03, Math.sin(a) * .37, .8, Math.cos(a) * .37, 0, a, 0); } k.t(IRON, .385, .02, 0, .66, 0, PI / 2).t(IRON, .385, .02, 0, .94, 0, PI / 2).b(Wc, .1, .05, .24, 0, .5, .46, .3).c('@wood#c89868', .16, .13, .24, 0, .12, .56, 10).c('#e0a030', .14, .14, .02, 0, .22, .56, 10);
    vcrate(k, -.02, 0, -.52, .44, .2, 0, ['#c8343a', '#7ab85a']); k.sx('#c8343a', .07, .44, .07, .5).sx('#7ab85a', .07, .54, .07, .42);
    return { fin: g => { g.userData.dr = part(g, 'vcd', q => q.sx('#e0a030', .025, 0, 0, 0, 1, 1.6, 1), 0, .42, .56); }, anim: (g, t) => { const u = (t * .7) % 1; g.userData.dr.position.y = .44 - u * u * .18; g.userData.dr.visible = u < .9; } }; };

  /* ---- Bjarni, winter ---- */
  DEF.f_v_brazier = k => { for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + .5; k.st(IRON, 'c', .025, .5, Math.cos(a) * .26, 0, -Math.sin(a) * .26, a, .2, 1, 1, 4); } k.c(IRON, .32, .26, .4, 0, .66, 0, 12).t(IRON, .32, .03, 0, .86, 0, PI / 2).g('*#ff7030', gCyl(.28, .28, .03, 12), 0, .85, 0);
    for (let i = 0; i < 6; i++) { const a = i * TAU / 6; k.g('*#ff9040', UBOX(), Math.sin(a) * .3, .62, Math.cos(a) * .3, 0, a, 0, .07, .14, .03); } k.c(IRON, .22, .2, .04, 0, .9, 0, 12).c(PINE, .02, .02, .3, .34, .92, 0, 4, 0, 0, PI / 2);
    for (let i = 0; i < 7; i++) { const a = i * 2.4; k.sx('#7a4a2a', .045, Math.cos(a) * .12, .94, Math.sin(a) * .12, 1, .8, 1); } k.n(CREAM, .07, .2, -.36, .1, .26, 6, PI, 0, .3).sx('#7a4a2a', .04, -.38, .2, .26).sx('#7a4a2a', .04, -.33, .21, .28); return { glow: ['#ff5020', 1] }; };
  DEF.f_v_icefish = k => { const I1 = '*#d8f2ff', I2 = '*#a8dcf8'; k.push(.06, 0, 0).g(I2, UBOX(), 0, .2, 0, 0, .2, 0, .7, .4, .6).g(I1, UBOX(), 0, .42, 0, 0, .2, 0, .6, .06, .5).push(0, .9, 0, 0, .3, .7).g(I1, SPH_LO(), 0, 0, 0, 0, 0, 0, .44, .18, .1).g(I2, P4(), -.58, 0, 0, 0, 0, -PI / 2, .26, .3, .04).g(I2, P4(), 0, .22, 0, 0, 0, -.3, .16, .2, .03).g(I2, P4(), .1, -.2, .06, 0, 0, PI + .4, .1, .16, .03).g(I2, SPH_XL(), .3, .04, .09, 0, 0, 0, .03, .03, .02).g(I2, SPH_XL(), .3, .04, -.09, 0, 0, 0, .03, .03, .02).pop()
      .g(I1, SPH_XL(), -.2, .5, .1, 0, 0, 0, .1, .08, .1).g(I1, SPH_XL(), .16, .48, -.12, 0, 0, 0, .08, .06, .08); for (const [x, z] of [[-.4, .36], [.4, .3], [.34, -.36]]) k.sx(SNOW, .09, x, .03, z, 1.3, .4, 1); k.pop(); return { glow: ['#7fc8ff', .3] }; };
  /* ---------------- build ---------------- */
  const BAKED = {};
  function build(id) {
    const def = DEF[id]; if (!def) return null;
    let r = BAKED[id];
    if (!r) { reseed(id); const k = new Kit(); const o = def(k) || {}; r = BAKED[id] = { parts: k.bake(), o }; }
    const g = new THREE.Group(), kind = id[0], cast = kind === 't' || kind === 'k' || (kind === 'f' && id.indexOf('f_rug') !== 0);
    for (const b of r.parts) { const m = new THREE.Mesh(b.geo, b.sp.glow ? glowMat(r.o.glow, b.sp) : bakeMat(b.sp)); m.castShadow = cast && !b.sp.glow; g.add(m); if (b.sp.glow) g.userData.glow = m; }
    if (r.o.fin) r.o.fin(g);
    if (r.o.show) g.userData.show = Object.assign({}, r.o.show);
    if (r.o.anim) g.userData.anim = r.o.anim;
    g.userData.decor = id;
    return g;
  }

  window.NNDecorArt = {
    build, backdrop, wallTex, floorTex, subTex,
    sky(mid, hor) { skyMat().color.copy(mid).lerp(hor, .3); },   // tints the Cabin Window's pane with the real sky colour
    tick(g, t, dt, near) { const a = g && g.userData.anim; if (a) a(g, t, dt || 0, near == null ? 99 : near); },   /* a piece that moves (clock, orrery, music box): call once a frame while it is on show */
    ids: () => Object.keys(DEF),
    texIds: () => ['b_plain'].concat(Object.keys(BACK), Object.keys(PAPER), Object.keys(FLOOR), Object.keys(SUBC))
  };
})();
