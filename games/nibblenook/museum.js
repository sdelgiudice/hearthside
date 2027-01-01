'use strict';
/* ============ Nibble Nook · the museum: rotunda, river and pond gallery, coral cove, ocean tunnel ============
   The first half of Odalie's grand museum, as rooms registered with X.addRoom (BUILD_API.md, "Rooms").
   Only one room is drawn at a time, so each is built the cheap ways:
   - Batch: all the furniture, plants, rocks and corals of a room are merged into a few vertex-coloured meshes.
   - Shoal: every fish of a habitat is a "swimmer" on a path. A few are full 3D models (the heroes, swapped in
     turn, and whichever one the close-up viewer asks for with bring(id)); the rest are flat painted fish, all in
     ONE mesh that reads one atlas of portraits. Fish nobody has given yet drift as pale flat shadows.
   - Signs: every sign of a room is painted on one sheet and drawn as one mesh.
   Rooms are built once and kept; only the atlas, the signs and the heroes change when the collection does.
   Each room sets its own lens (field of view) while you walk in it and hands the usual one back when it is left. */
(function () {
  const PI = Math.PI, TAU = PI * 2, PX = 160, PH = 96, FONT = '"Trebuchet MS", sans-serif';
  let X, G;
  const lam = o => new THREE.MeshLambertMaterial(o), bas = o => new THREE.MeshBasicMaterial(o);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
  function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function hashS(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function canvas(w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; if (fn) fn(c.getContext('2d'), w, h); return c; }
  function ctex(c, rep) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); } t.anisotropy = 4; return t; }
  function tex(w, h, fn, rep) { return ctex(canvas(w, h, fn), rep); }
  function speck(g, w, h, n, cols, a, s, R) { R = R || Math.random; for (let i = 0; i < n; i++) { g.globalAlpha = a * (.4 + .6 * R()); g.fillStyle = cols[i % cols.length]; const r = s * (.5 + R()); g.beginPath(); g.ellipse(R() * w, R() * h, r * (1 + R()), r, R() * 3, 0, 6.3); g.fill(); } g.globalAlpha = 1; }
  function rrect(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
  function fitText(g, s, maxW, size, wt) { g.font = `${wt || 'bold'} ${size}px ${FONT}`; while (g.measureText(s).width > maxW && size > 9) { size -= 1; g.font = `${wt || 'bold'} ${size}px ${FONT}`; } }
  const pol = (r, deg) => { const a = deg * PI / 180; return [r * Math.sin(a), -r * Math.cos(a)]; };   /* compass: 0 = north (-z), 90 = east (+x) */
  const faceIn = deg => -deg * PI / 180;                                                                /* turn something standing at that compass point to face the middle */

  /* ---------- shared textures (made once, kept) ---------- */
  const T = {};
  function shared(k, fn) { return T[k] || (T[k] = fn()); }
  const glowT = () => shared('glow', () => tex(128, 128, g => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.25, 'rgba(255,255,255,.55)'); gr.addColorStop(.6, 'rgba(255,255,255,.14)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); }));
  const shaftT = () => shared('shaft', () => tex(64, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(.55, 'rgba(255,255,255,.28)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); const e = g.createLinearGradient(0, 0, w, 0); e.addColorStop(0, 'rgba(0,0,0,1)'); e.addColorStop(.3, 'rgba(0,0,0,0)'); e.addColorStop(.7, 'rgba(0,0,0,0)'); e.addColorStop(1, 'rgba(0,0,0,1)'); g.globalCompositeOperation = 'destination-out'; g.fillStyle = e; g.fillRect(0, 0, w, h); }));
  const streakT = () => shared('streak', () => tex(512, 256, (g, w, h) => { const R = rng(7); for (let i = 0; i < 9; i++) { const x = R() * w, ww = 10 + R() * 40, gr = g.createLinearGradient(x, 0, x + ww, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.5, `rgba(255,255,255,${.12 + R() * .2})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.save(); g.transform(1, 0, -.35, 1, 60, 0); g.fillRect(x, 0, ww, h); g.restore(); } }));
  function causticTex(rep) { const c = shared('causticC', () => canvas(256, 256, (g, w, h) => { const R = rng(11); g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 3; g.filter = 'blur(1.5px)';
    const pts = []; for (let i = 0; i < 26; i++) pts.push([R() * w, R() * h]);
    for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) pts.forEach(p => { const best = pts.map((q, j) => [Math.hypot(q[0] - p[0], q[1] - p[1]), j]).sort((a, b) => a[0] - b[0]);
      for (let n = 1; n < 3; n++) { const q = pts[best[n][1]]; g.beginPath(); g.moveTo(p[0] + ox * w, p[1] + oy * h); g.quadraticCurveTo((p[0] + q[0]) / 2 + 12 + ox * w, (p[1] + q[1]) / 2 - 12 + oy * h, q[0] + ox * w, q[1] + oy * h); g.stroke(); } }); })); return ctex(c, rep); }
  function glow(parent, x, y, z, color, size, op) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowT(), color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: op == null ? 1 : op, fog: false })); s.position.set(x, y, z); s.scale.setScalar(size); s.renderOrder = 8; parent.add(s); return s; }

  /* ---------- Batch: many small pieces, one mesh ---------- */
  const _o = new THREE.Object3D(), _m4 = new THREE.Matrix4(), _c0 = new THREE.Color(), _c1 = new THREE.Color();
  function Batch() { this.P = []; this.N = []; this.U = []; this.C = []; this.frame = null; }
  Batch.prototype.at = function (x, y, z, ry) { if (x == null) { this.frame = null; return this; } _o.position.set(x, y, z); _o.rotation.set(0, ry || 0, 0); _o.scale.set(1, 1, 1); _o.updateMatrix(); this.frame = _o.matrix.clone(); return this; };
  /* col: '#hex' or ['#low', '#high'] (shaded by height); o: { rx, ry, rz, s: n | [x,y,z], uv: [u0,v0,u1,v1] } */
  Batch.prototype.add = function (geo, col, x, y, z, o) {
    o = o || {}; _o.position.set(x || 0, y || 0, z || 0); _o.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0); const s = o.s;
    if (s == null) _o.scale.set(1, 1, 1); else if (s.length) _o.scale.set(s[0], s[1], s[2]); else _o.scale.setScalar(s); _o.updateMatrix();
    const g = geo.index ? geo.toNonIndexed() : geo; g.applyMatrix4(this.frame ? _m4.multiplyMatrices(this.frame, _o.matrix) : _o.matrix);
    const p = g.attributes.position.array, n = g.attributes.normal.array, u = g.attributes.uv ? g.attributes.uv.array : null, P = this.P, N = this.N, U = this.U, C = this.C, cnt = p.length / 3;
    let y0 = 1e9, y1 = -1e9; const two = Array.isArray(col); if (two) { for (let i = 1; i < p.length; i += 3) { if (p[i] < y0) y0 = p[i]; if (p[i] > y1) y1 = p[i]; } _c0.set(col[0]); _c1.set(col[1]); } else _c0.set(col || '#ffffff');
    const q = o.uv;
    for (let i = 0; i < cnt; i++) { P.push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); N.push(n[i * 3], n[i * 3 + 1], n[i * 3 + 2]);
      if (u) { if (q) U.push(q[0] + u[i * 2] * (q[2] - q[0]), q[1] + u[i * 2 + 1] * (q[3] - q[1])); else U.push(u[i * 2], u[i * 2 + 1]); } else U.push(0, 0);
      if (two) { const k = y1 > y0 ? (p[i * 3 + 1] - y0) / (y1 - y0) : 0; C.push(_c0.r + (_c1.r - _c0.r) * k, _c0.g + (_c1.g - _c0.g) * k, _c0.b + (_c1.b - _c0.b) * k); } else C.push(_c0.r, _c0.g, _c0.b); }
    if (g !== geo) g.dispose(); geo.dispose(); return this;
  };
  Batch.prototype.box = function (w, h, d, col, x, y, z, o) { return this.add(new THREE.BoxGeometry(w, h, d), col, x, y, z, o); };
  Batch.prototype.cyl = function (r1, r2, h, col, x, y, z, seg, o) { return this.add(new THREE.CylinderGeometry(r1, r2, h, seg || 10), col, x, y, z, o); };
  Batch.prototype.sph = function (r, col, x, y, z, o, ws, hs) { return this.add(new THREE.SphereGeometry(r, ws || 8, hs || 6), col, x, y, z, o); };
  Batch.prototype.plane = function (w, h, col, x, y, z, o) { return this.add(new THREE.PlaneGeometry(w, h), col, x, y, z, o); };
  Batch.prototype.tris = function () { return this.P.length / 9; };
  Batch.prototype.mesh = function (mat, parent) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
    this.P = this.N = this.U = this.C = null; const m = new THREE.Mesh(g, mat); if (parent) parent.add(m); return m; };
  const vLam = o => lam(Object.assign({ vertexColors: true }, o)), vBas = o => bas(Object.assign({ vertexColors: true }, o));
  /* plants and corals painted on a sheet sway a little: the higher, the more */
  function sway(mat, uT, amt) { mat.onBeforeCompile = sh => { sh.uniforms.uT = uT; sh.vertexShader = 'uniform float uT;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n  transformed.x += sin(uT * .9 + position.z * .7 + position.y * .45) * position.y * ${amt.toFixed(3)};\n  transformed.z += cos(uT * .7 + position.x * .6 + position.y * .3) * position.y * ${(amt * .7).toFixed(3)};`); }; return mat; }

  /* ---------- Signs: one painted sheet, one mesh ---------- */
  function Signs(w, h) { this.cv = canvas(w, h); this.g = this.cv.getContext('2d'); this.tex = ctex(this.cv); this.b = new Batch(); this.x = 0; this.y = 0; this.rowH = 0; }
  Signs.prototype.paint = function (it, lines) {
    const g = this.g, o = it.o, W = it.pw, H = it.ph; g.save(); g.translate(it.px, it.py); g.clearRect(0, 0, W, H);
    const r = o.radius == null ? H * .2 : o.radius; g.fillStyle = o.edge || '#e8c56a'; rrect(g, 2, 2, W - 4, H - 4, r); g.fill(); g.fillStyle = o.bg || '#2f6f78'; rrect(g, 8, 8, W - 16, H - 16, Math.max(2, r - 5)); g.fill();
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = o.fg || '#fff4d6'; const big = Math.round(H * (lines[1] ? .36 : .46));
    fitText(g, lines[0], W - 36, big); g.fillText(lines[0], W / 2, lines[1] ? H * .37 : H * .53);
    if (lines[1]) { g.fillStyle = o.fg2 || '#f6dc8e'; fitText(g, lines[1], W - 36, Math.round(H * .23)); g.fillText(lines[1], W / 2, H * .72); }
    g.restore(); this.tex.needsUpdate = true;
  };
  /* ww = width in the room; o: { pw, ph (pixels on the sheet), bg, fg, fg2, edge, rx, ry } */
  Signs.prototype.add = function (lines, ww, x, y, z, o) {
    o = o || {}; const pw = o.pw || 384, ph = o.ph || 112; if (this.x + pw > this.cv.width) { this.x = 0; this.y += this.rowH; this.rowH = 0; }
    const it = { px: this.x, py: this.y, pw, ph, o }; this.x += pw; this.rowH = Math.max(this.rowH, ph);
    const W = this.cv.width, H = this.cv.height; this.b.plane(ww, ww * ph / pw, '#ffffff', x, y, z, { ry: o.ry || 0, rx: o.rx || 0, uv: [it.px / W, 1 - (it.py + ph) / H, (it.px + pw) / W, 1 - it.py / H] });
    this.paint(it, lines); const self = this; it.last = lines.join('|'); it.set = l => { if (l.join('|') !== it.last) { it.last = l.join('|'); self.paint(it, l); } }; return it;
  };
  Signs.prototype.mesh = function (parent, fog) { const m = this.b.mesh(bas({ map: this.tex, alphaTest: .5, fog: fog !== false }), parent); m.renderOrder = 6; return m; };

  /* ---------- the paint queue: portraits are painted a few each frame, so walking in never stalls ---------- */
  const jobs = [], dirty = new Set(); let pumpN = 0;
  function pump() { if (!jobs.length) return; const t0 = performance.now(); while (jobs.length && performance.now() - t0 < 7) { const j = jobs.shift(); try { j(); } catch (e) { console.error(e); } }
    if (!jobs.length || ++pumpN % 6 === 0) { for (const t of dirty) t.needsUpdate = true; dirty.clear(); } }
  const fitK = {}; let scanC = null, shadeC = null;
  /* how much of the portrait's width the fish fills (tall fish are painted smaller), so flat and 3D fish come out the same length */
  function fitOf(f, p) { if (fitK[f.id]) return fitK[f.id]; scanC = scanC || canvas(PX, PH).getContext('2d', { willReadFrequently: true }); scanC.clearRect(0, 0, PX, PH); scanC.drawImage(p, 0, 0, PX, PH);
    const d = scanC.getImageData(0, 0, PX, PH).data; let x0 = PX, x1 = 0; for (let y = 0; y < PH; y += 2) for (let x = 0; x < PX; x++) if (d[(y * PX + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; }
    return fitK[f.id] = x1 > x0 ? PX / (x1 - x0 + 1) : 1.1; }
  function shadowOf(p, col) { shadeC = shadeC || canvas(PX, PH); const g = shadeC.getContext('2d'); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, PX, PH); g.drawImage(p, 0, 0, PX, PH); g.globalCompositeOperation = 'source-in'; g.fillStyle = col; g.fillRect(0, 0, PX, PH); g.globalCompositeOperation = 'source-over'; return shadeC; }
  function portrait(f) { return NNFishArt.portrait(f, PX); }

  /* ---------- Shoal: the fish of one habitat ----------
     list items: { f, on, len, p(t, out), pin, dup, fast }. p writes out.x/y/z for time t; the heading comes from where it
     is going. pin = always a 3D model when found (the giants). dup = another item whose picture it shares (a school). */
  const HERO_SWAP = 12;
  function Shoal(parent, o) {
    const cols = o.cols, rows = o.rows, cap = o.cap || cols * rows, cv = canvas(cols * PX, rows * PH), cg = cv.getContext('2d'), atlas = ctex(cv); cv._nnRoom = 1;
    const pos = new Float32Array(cap * 18), uv = new Float32Array(cap * 12), idx = new (cap * 6 > 65535 ? Uint32Array : Uint16Array)(cap * 12);
    for (let i = 0; i < cap; i++) { const b = i * 6; idx.set([b, b + 2, b + 1, b + 1, b + 2, b + 3, b + 2, b + 4, b + 3, b + 3, b + 4, b + 5], i * 12); }
    const geo = new THREE.BufferGeometry(), pa = new THREE.BufferAttribute(pos, 3), ua = new THREE.BufferAttribute(uv, 2); pa.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', pa); geo.setAttribute('uv', ua); geo.setIndex(new THREE.BufferAttribute(idx, 1));
    const mOn = bas({ map: atlas, alphaTest: .45, side: THREE.DoubleSide, color: o.tint || '#ffffff', fog: o.fog !== false }), mGh = bas({ map: atlas, transparent: true, opacity: o.gop || .3, depthWrite: false, side: THREE.DoubleSide, color: o.gcol || '#ffffff', fog: o.fog !== false });
    const mesh = new THREE.Mesh(geo, [mOn, mGh]); mesh.frustumCulled = false; mesh.renderOrder = 2;
    const S = { sw: [], group: new THREE.Group(), heroMax: o.hero || 8, hold: null, swapAt: 0, nOn: 0, atlas }; S.group.add(mesh); parent.add(S.group);
    let gen = 0, rr = 0; const A = { x: 0, y: 0, z: 0 }, B = { x: 0, y: 0, z: 0 };
    function promote(s) { if (s.m || !s.on || s.dup) return; let m; try { m = NNFishArt.model(s.f); } catch (e) { return; } m.scale.setScalar(s.len); s.m = m; s.since = S.t || 0; S.group.add(m); }
    function demote(s) { if (!s.m) return; S.group.remove(s.m); s.m = null; }
    function heroes() { return S.sw.filter(s => s.m && !s.pin); }
    S.set = list => {
      for (const s of S.sw) { if (s.m) S.group.remove(s.m); S.group.remove(s.o); s.m = null; }
      gen++; const g0 = gen; S.hold = null; S.swapAt = 0;
      const on = list.filter(s => s.on), gh = list.filter(s => !s.on); S.sw = on.concat(gh).slice(0, cap); S.nOn = Math.min(on.length, cap);
      cg.clearRect(0, 0, cv.width, cv.height); dirty.add(atlas); let cell = 0;
      S.sw.forEach(s => { if (!s.dup) s.cell = cell++; });
      S.sw.forEach((s, i) => { if (s.dup) s.cell = s.dup.cell; s.id = s.f.id; s.k = fitK[s.f.id] || 1.12; s.ph = (hashS(s.id) % 628) / 100 + i; s.m = null; s.o = s.o || new THREE.Object3D(); if (s.on && !s.dup) S.group.add(s.o);
        const c = s.cell % cols, r = (s.cell / cols) | 0, u0 = (c + .004) / cols, u1 = (c + .996) / cols, v1 = 1 - (r + .004) / rows, v0 = 1 - (r + .996) / rows, um = u0 + (u1 - u0) * .32;
        uv.set([u0, v0, u0, v1, um, v0, um, v1, u1, v0, u1, v1], i * 12); });
      ua.needsUpdate = true; geo.clearGroups(); geo.addGroup(0, S.nOn * 12, 0); geo.addGroup(S.nOn * 12, (S.sw.length - S.nOn) * 12, 1); pos.fill(0);
      for (const s of S.sw) if (!s.dup) jobs.push(() => { if (g0 !== gen) return; const p = portrait(s.f), cx = (s.cell % cols) * PX, cy = ((s.cell / cols) | 0) * PH;
        cg.drawImage(s.on ? p : shadowOf(p, '#ffffff'), cx, cy, PX, PH); const k = fitOf(s.f, p); for (const q of S.sw) if (q === s || q.dup === s) q.k = k; dirty.add(atlas); });
      for (const s of S.sw) if (s.pin) promote(s);
      let n = 0; for (const s of S.sw) { if (n >= S.heroMax) break; if (s.on && !s.dup && !s.pin) { promote(s); n++; } }
    };
    S.bring = id => { S.hold = id || null; if (!id) return; const s = S.sw.find(q => q.id === id && q.on && !q.dup); if (!s || s.m) return;
      const h = heroes(); if (h.length >= S.heroMax) { h.sort((a, b) => a.since - b.since); demote(h[0]); } promote(s); };
    S.objs = () => S.sw.filter(s => s.on && !s.dup).map(s => ({ id: s.id, o: s.m || s.o }));
    S.update = t => {
      S.t = t;
      if (!S.swapAt) S.swapAt = t + HERO_SWAP; else if (t > S.swapAt) { S.swapAt = t + HERO_SWAP; const wait = S.sw.filter(s => s.on && !s.dup && !s.m);
        if (wait.length) { const h = heroes().filter(s => s.id !== S.hold); if (h.length >= S.heroMax) { h.sort((a, b) => a.since - b.since); demote(h[0]); } if (heroes().length < S.heroMax) promote(wait[rr++ % wait.length]); } }
      const sw = S.sw;
      for (let i = 0; i < sw.length; i++) { const s = sw[i], tt = t + (s.t0 || 0); s.p(tt, A); s.p(tt + .08, B);
        const dx = B.x - A.x, dy = B.y - A.y, dz = B.z - A.z, hl = Math.hypot(dx, dz), h = hl > 1e-5 ? Math.atan2(-dz, dx) : (s.h || 0), pt = Math.atan2(dy, hl || 1e-5) * .8; s.h = h;
        if (s.o.parent) s.o.position.set(A.x, A.y, A.z);
        const b = i * 18;
        if (s.m) { s.m.position.set(A.x, A.y, A.z); s.m.rotation.set(0, h, pt); NNFishArt.swim(s.m, t + s.ph, s.fast || .7); if (pos[b] !== 0 || pos[b + 15] !== 0) pos.fill(0, b, b + 18); continue; }
        const ch = Math.cos(h), sh = Math.sin(h), cp = Math.cos(pt), sp = Math.sin(pt), W = s.len * s.k, hw = W / 2, hh = W * .3;
        const fx = cp * ch, fy = sp, fz = -cp * sh, ux = -sp * ch, uy = cp, uz = sp * sh, wg = Math.sin(t * (s.wf || 5) + s.ph) * W * .06, sx = sh * wg, sz = ch * wg;
        /* tail column (wags), a column a third of the way along, the head */
        pos[b] = A.x - fx * hw - ux * hh + sx; pos[b + 1] = A.y - fy * hw - uy * hh; pos[b + 2] = A.z - fz * hw - uz * hh + sz;
        pos[b + 3] = A.x - fx * hw + ux * hh + sx; pos[b + 4] = A.y - fy * hw + uy * hh; pos[b + 5] = A.z - fz * hw + uz * hh + sz;
        const mx = -hw + W * .32;
        pos[b + 6] = A.x + fx * mx - ux * hh; pos[b + 7] = A.y + fy * mx - uy * hh; pos[b + 8] = A.z + fz * mx - uz * hh;
        pos[b + 9] = A.x + fx * mx + ux * hh; pos[b + 10] = A.y + fy * mx + uy * hh; pos[b + 11] = A.z + fz * mx + uz * hh;
        pos[b + 12] = A.x + fx * hw - ux * hh; pos[b + 13] = A.y + fy * hw - uy * hh; pos[b + 14] = A.z + fz * hw - uz * hh;
        pos[b + 15] = A.x + fx * hw + ux * hh; pos[b + 16] = A.y + fy * hw + uy * hh; pos[b + 17] = A.z + fz * hw + uz * hh; }
      pa.needsUpdate = true;
    };
    return S;
  }
  /* a loop round a point: c = [x, y, z], rx and rz its half-widths, sp turns a second, bob up and down */
  function loop(c, rx, rz, sp, bob, dir) { return (t, o) => { const a = t * sp * (dir || 1); o.x = c[0] + Math.cos(a) * rx; o.y = c[1] + Math.sin(a * 1.7 + c[0]) * (bob || 0); o.z = c[2] + Math.sin(a) * rz; }; }
  function showLen(f, mul, lo, hi) { const j = X.save.journal[f.id], cm = j && j.best ? j.best : (f.size[0] + f.size[1]) / 2; return clamp(cm / 45 * mul, lo, f.art.body === 'horse' ? Math.min(hi, 1.5) : hi); }
  const halfH = (f, len) => len * (f.art.body === 'horse' ? .55 : f.art.body === 'moon' ? .5 : .2);   /* how far above and below its middle a fish reaches, roughly */

  /* ---------- the lens: each room has its own field of view; close-ups and the island keep the usual one ---------- */
  const baseFov = () => innerHeight > innerWidth ? 50 : 36;
  function lens(land, port, snap) { const c = X.cam, up = innerHeight > innerWidth, busy = G.view || G.deco || G.photo || document.body.classList.contains('closeup'), want = busy ? baseFov() : up ? port : land;
    if (Math.abs(c.fov - want) < .01) return; c.fov = snap || Math.abs(c.fov - want) < .2 ? want : c.fov + (want - c.fov) * .14; c.updateProjectionMatrix(); }
  function lensOff() { const c = X.cam; if (c.fov !== baseFov()) { c.fov = baseFov(); c.updateProjectionMatrix(); } }

  /* ---------- walls for round rooms (the game only knows boxes) ---------- */
  function outsideCircle(R, out, n) { n = n || 18; for (let i = 0; i < n; i++) { const z0 = -R + i * 2 * R / n, z1 = z0 + 2 * R / n, zf = Math.max(Math.abs(z0), Math.abs(z1)), xa = Math.sqrt(Math.max(0, R * R - zf * zf)); out.push({ x0: xa, x1: R + 2, z0: z0 - .01, z1: z1 + .01 }, { x0: -R - 2, x1: -xa, z0: z0 - .01, z1: z1 + .01 }); } }
  function disc(cx, cz, r, out) { for (const a of [.2, .45, .785, 1.12, 1.37]) out.push({ x0: cx - r * Math.cos(a), x1: cx + r * Math.cos(a), z0: cz - r * Math.sin(a), z1: cz + r * Math.sin(a) }); }

  /* ---------- small furniture, all into a Batch ---------- */
  const GREENS = ['#4f9a4a', '#6fb85a', '#3f8a52', '#8fc86a'];
  function pot(b, bd, x, z, s, kind) {   /* b = solid batch, bd = two-sided batch for leaves */
    b.cyl(.42 * s, .32 * s, .6 * s, ['#b06038', '#d88a5a'], x, .3 * s, z, 10); b.cyl(.46 * s, .46 * s, .1 * s, '#b06038', x, .62 * s, z, 10);
    if (kind === 'palm') { b.cyl(.08 * s, .13 * s, 2.2 * s, ['#7a5a36', '#9a7a4a'], x, 1.7 * s, z, 6);
      for (let i = 0; i < 7; i++) { const a = i * .9; bd.sph(.5 * s, [GREENS[i % 4], '#a8d87a'], x + Math.cos(-a) * .85 * s, 2.7 * s, z + Math.sin(-a) * .85 * s, { ry: a, rz: -.5, s: [2.3, .14, .66] }, 6, 4); } }
    else for (let k = 0; k < 9; k++) { const a = k * .7, r = (.25 + (k % 3) * .16) * s; bd.sph(.4 * s, [GREENS[k % 4], '#a8d87a'], x + Math.cos(a) * r, (1.05 + (k % 3) * .1) * s, z + Math.sin(a) * r, { rx: Math.sin(a) * .5, ry: -a, rz: -Math.cos(a) * .5, s: [.55, 1.5 + (k % 3) * .35, .2] }, 6, 4); }
  }
  function bench(b, x, z, ry, w) { b.at(x, 0, z, ry); w = w || 2.6; b.box(w, .14, .8, ['#a8703f', '#c48a52'], 0, .62, 0); b.box(.16, .6, .7, '#7a5230', -w / 2 + .2, .3, 0); b.box(.16, .6, .7, '#7a5230', w / 2 - .2, .3, 0); b.at(); }
  function lantern(b, bu, x, y, z, chain) { bu.box(.34, .46, .34, '#ffe6a8', x, y, z); b.box(.46, .08, .46, '#5a4026', x, y + .27, z); b.box(.46, .08, .46, '#5a4026', x, y - .27, z); if (chain) b.cyl(.02, .02, chain, '#5a4026', x, y + .3 + chain / 2, z, 4); }
  function tapBox(parent, w, h, d, x, y, z) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bas({ visible: false })); m.position.set(x, y, z); m.visible = false; parent.add(m); m.updateMatrixWorld(true); return m; }

  const WATERS = () => X.INFO.waters;
  const TINT = { sea: '#4fa8d0', pier: '#3a80b8', mouth: '#5ab8b0', river: '#6ac8e0', pond: '#5aa890', cliff: '#7ad0e8', lake: '#8ad0f0', reef: '#5ad8c8', deep: '#2a5a98', cave: '#7a6ad0', open: '#2f6fb0' };
  const BIG = 'the_big_one';
  const has = id => X.save.museum.includes(id);
  const ofWater = ws => X.FISH.filter(f => ws.includes(f.water) && f.id !== BIG);
  const countLine = list => { const n = list.filter(f => has(f.id)).length; return `${n} of ${list.length} found`; };
  function outNow(list) { let n = 0; for (const f of list) if (!has(f.id) && X.isOut(f)) n++; return n; }
  function stopLine(list, what) { const n = list.filter(f => has(f.id)).length, o = outNow(list), now = o ? ` ${o} we still need ${o > 1 ? 'are' : 'is'} out there right now.` : '';
    return n >= list.length ? `Every fish of ${what} is here. Complete!` : n ? `${n} of ${list.length} so far.${now} Tap a fish to follow it.` : `Still waiting for a first fish from ${what}. Every pale shadow is one to find.${now}`; }
  const things = list => list.map(f => ({ id: f.id, on: has(f.id) }));

  /* ---------- painted sheets shared by the rooms ---------- */
  const woodT = rep => shared('wood' + rep, () => tex(256, 256, (g, w, h) => { const R2 = rng(13); g.fillStyle = '#b98a56'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) { g.fillStyle = ['rgba(255,220,160,.12)', 'rgba(90,50,20,.10)', 'rgba(255,240,200,.06)', 'rgba(60,30,10,.12)'][i]; g.fillRect(0, i * 64, w, 64); }
    g.strokeStyle = 'rgba(70,40,18,.5)'; g.lineWidth = 2; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(0, i * 64); g.lineTo(w, i * 64); g.stroke(); }
    for (let i = 0; i < 4; i++) { const x = (i * 97 + 40) % 256; g.beginPath(); g.moveTo(x, i * 64); g.lineTo(x, i * 64 + 64); g.stroke(); }
    g.strokeStyle = 'rgba(80,45,20,.16)'; g.lineWidth = 1; for (let i = 0; i < 50; i++) { const y = R2() * h, x0 = R2() * w; g.beginPath(); g.moveTo(x0, y); g.bezierCurveTo(x0 + 20, y + 2, x0 + 40, y - 2, x0 + 70, y + 1); g.stroke(); } }, rep.split('x').map(Number)));
  function mixHex(a, b, k) { _c0.set(a); _c1.set(b); _c0.lerp(_c1, k); return '#' + _c0.getHexString(); }

  const CORAL = ['#ff7f6e', '#ff9f4a', '#f25fa0', '#ffd24a', '#a878f0', '#4fd8b8', '#ff5f7a', '#5fb8f0', '#f0f0e0', '#e86ad0'];
  const lite = (c, k) => mixHex(c, '#ffffff', k == null ? .45 : k), dark = (c, k) => mixHex(c, '#3a2a50', k == null ? .35 : k);
  /* one painted sheet of things too lacy to model: sea fans, feathery soft corals, sea whips, grasses, kelp */
  function reefSheet() { return shared('reef', () => tex(1024, 1024, g => { const R2 = rng(51), C = 256;
    const fan = (cx, cy, col, n) => { const br = (x, y, a, len, w, d) => { const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len; g.strokeStyle = d > 2 ? lite(col, .3) : col; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo((x + x2) / 2 + (R2() - .5) * len * .3, (y + y2) / 2, x2, y2); g.stroke(); if (d < n) for (const s of [-1, 1]) br(x2, y2, a + s * (.28 + R2() * .22), len * .72, Math.max(3, w * .72), d + 1); };
      g.lineCap = 'round'; g.strokeStyle = dark(col); g.lineWidth = 10; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx, cy - 26); g.stroke(); for (const a of [-1.95, -1.57, -1.2]) br(cx, cy - 20, a, 62, 10, 0); };
    const plume = (cx, cy, col) => { g.lineCap = 'round'; for (let k = 0; k < 5; k++) { const a = -1.57 + (k - 2) * .3, len = 190 + R2() * 40, x2 = cx + Math.cos(a) * len, y2 = cy + Math.sin(a) * len; g.strokeStyle = dark(col, .2); g.lineWidth = 5; g.beginPath(); g.moveTo(cx, cy); g.quadraticCurveTo(cx + (k - 2) * 10, cy - len * .5, x2, y2); g.stroke();
      for (let i = 2; i < 16; i++) { const u = i / 16, px = cx + (x2 - cx) * u + (k - 2) * 10 * 2 * u * (1 - u), py = cy + (y2 - cy) * u; g.strokeStyle = i % 2 ? col : lite(col, .35); g.lineWidth = 4; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(px, py); g.lineTo(px + s * (17 - u * 9), py - 11); g.stroke(); } } } };
    const whip = (cx, cy, col) => { g.lineCap = 'round'; for (let k = 0; k < 7; k++) { const x = cx + (k - 3) * 22, hgt = 150 + R2() * 80, bend = (R2() - .5) * 60; g.strokeStyle = k % 2 ? col : lite(col, .3); g.lineWidth = 8; g.beginPath(); g.moveTo(cx + (k - 3) * 9, cy); g.bezierCurveTo(x, cy - hgt * .4, x + bend, cy - hgt * .7, x + bend * 1.3, cy - hgt); g.stroke();
      g.fillStyle = lite(col, .6); for (let i = 1; i < 8; i++) { g.beginPath(); g.arc(lerp(cx + (k - 3) * 9, x + bend * 1.3, i / 8) + Math.sin(i) * 3, cy - hgt * i / 8, 2.4, 0, 7); g.fill(); } } };
    const grass = (cx, cy, c1, c2) => { for (let k = 0; k < 13; k++) { const x = cx + (k - 6) * 12 + R2() * 8, hgt = 110 + R2() * 120, bend = (R2() - .5) * 70, w = 7 + R2() * 5; g.fillStyle = k % 2 ? c1 : c2; g.beginPath(); g.moveTo(x - w, cy); g.quadraticCurveTo(x - w * .5 + bend * .4, cy - hgt * .6, x + bend, cy - hgt); g.quadraticCurveTo(x + w * .5 + bend * .4, cy - hgt * .6, x + w, cy); g.fill(); } };
    const kelp = (cx, c1, c2) => { g.strokeStyle = dark(c1, .3); g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(cx, 1022); for (let y = 1022; y > 540; y -= 20) g.lineTo(cx + Math.sin(y * .022) * 16, y); g.stroke();
      for (let y = 1000; y > 560; y -= 26) { const x = cx + Math.sin(y * .022) * 16, s = (y / 26 | 0) % 2 ? 1 : -1, len = 60 + R2() * 34; g.fillStyle = (y / 26 | 0) % 3 ? c1 : c2; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + s * len * .5, y - 34, x + s * len, y - 16 + R2() * 20); g.quadraticCurveTo(x + s * len * .5, y + 6, x, y + 4); g.fill(); g.fillStyle = lite(c2, .3); g.beginPath(); g.arc(x + s * 5, y, 5, 0, 7); g.fill(); } };
    [CORAL[2], CORAL[1], CORAL[4], CORAL[3]].forEach((c, i) => fan(i * C + 128, 250, c, 4));
    [CORAL[0], CORAL[5], CORAL[9], CORAL[7]].forEach((c, i) => (i % 2 ? whip : plume)(i * C + 128, 506, c));
    grass(128, 1022 - 512 + 250, '#2f9a6a', '#6fd08a'); grass(384, 1022 - 512 + 250, '#3fae8a', '#9fe0a0');
    kelp(600, '#3f8f4f', '#6fb060'); kelp(720, '#4f9a5a', '#8fc070'); kelp(850, '#358a5a', '#5fae6a'); kelp(960, '#4f9050', '#7fb868'); })); }
  /* cell rectangles on that sheet, as [u0, v0, u1, v1] */
  const RS = { fan: i => [i / 4, .75, (i + 1) / 4, 1], soft: i => [i / 4, .5, (i + 1) / 4, .75], grass: i => [i / 4, .25, (i + 1) / 4, .5], kelp: i => [.53 + i * .118, 0, .53 + (i + 1) * .118, .5] };


  /* =====================================================================================================
     1 · THE ROTUNDA
     ===================================================================================================== */
  const ghostMat = {};
  function ghostModel(f, col, op) { const m = NNFishArt.model(f), k = col + op, gm = ghostMat[k] || (ghostMat[k] = bas({ color: col, transparent: true, opacity: op, depthWrite: false })); m.traverse(q => { if (q.isMesh) q.material = gm; }); return m; }

  function buildRotunda() {
    const scene = new THREE.Scene(); scene.background = new THREE.Color('#2b2118');
    const R = 13, H = 7, TR = 3.1, T0 = 1.0, T1 = 6.4;
    scene.add(new THREE.HemisphereLight('#fff0d8', '#9a7a58', 2.3)); const sun = new THREE.DirectionalLight('#fff0d0', 1.5); sun.position.set(-6, 20, 10); scene.add(sun);
    const b = new Batch(), bd = new Batch(), bu = new Batch(), sg = new Signs(1024, 512), colliders = [];
    const order = Object.keys(TINT);

    /* the mosaic floor: one medallion for each of the eleven waters */
    const mosaic = tex(1024, 1024, (g, w) => { const c = w / 2, R2 = rng(3); g.fillStyle = '#ead9b4'; g.fillRect(0, 0, w, w);
      for (let i = 0; i < 44; i++) { g.fillStyle = i % 2 ? '#f2e4c2' : '#e2cc9c'; g.beginPath(); g.moveTo(c, c); g.arc(c, c, c, i * PI / 22, (i + 1) * PI / 22); g.fill(); }
      speck(g, w, w, 2500, ['#fff', '#b89a6a'], .1, 3, R2);
      const ring = (r, lw, col) => { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.arc(c, c, r, 0, 7); g.stroke(); };
      ring(498, 30, '#3f8f95'); ring(478, 6, '#e8c56a'); ring(352, 96, '#2f6f78'); ring(402, 5, '#e8c56a'); ring(302, 5, '#e8c56a');
      g.strokeStyle = '#bfe6e0'; g.lineWidth = 4; for (let i = 0; i < 60; i++) { const a = i * PI / 30; g.beginPath(); g.arc(c + Math.cos(a) * 498, c + Math.sin(a) * 498, 9, a + PI * .5, a + PI * 1.5); g.stroke(); }
      g.strokeStyle = 'rgba(190,230,224,.5)'; g.lineWidth = 3; for (let i = 0; i < 66; i++) { const a = i * TAU / 66; g.beginPath(); g.arc(c + Math.cos(a) * 352, c + Math.sin(a) * 352, 16, a + PI * .9, a + PI * 1.9); g.stroke(); }
      order.forEach((k, j) => { const a = j / order.length * TAU + .285, x = c + Math.cos(a) * 352, y = c + Math.sin(a) * 352; g.fillStyle = '#e8c56a'; g.beginPath(); g.arc(x, y, 43, 0, 7); g.fill(); g.fillStyle = '#f4e6c4'; g.beginPath(); g.arc(x, y, 38, 0, 7); g.fill(); g.fillStyle = TINT[k]; g.beginPath(); g.arc(x, y, 32, 0, 7); g.fill();
        g.save(); g.translate(x, y); g.rotate(a + PI / 2); g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 3; g.beginPath(); g.arc(0, 26, 30, PI * 1.2, PI * 1.8); g.stroke(); g.beginPath(); g.arc(0, 38, 30, PI * 1.25, PI * 1.75); g.stroke();
        g.fillStyle = '#fff8e0'; g.beginPath(); g.ellipse(2, -4, 15, 7.5, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(-10, -4); g.lineTo(-22, -12); g.lineTo(-22, 4); g.fill(); g.fillStyle = TINT[k]; g.beginPath(); g.arc(10, -6, 2, 0, 7); g.fill(); g.restore(); });
      ring(190, 40, '#3f8f95'); ring(212, 5, '#e8c56a'); ring(168, 5, '#e8c56a');
      for (let i = 0; i < 16; i++) { const a = i * PI / 8; g.fillStyle = i % 2 ? '#e8c56a' : '#e8604c'; g.beginPath(); g.moveTo(c + Math.cos(a) * 286, c + Math.sin(a) * 286); g.lineTo(c + Math.cos(a - .07) * 232, c + Math.sin(a - .07) * 232); g.lineTo(c + Math.cos(a + .07) * 232, c + Math.sin(a + .07) * 232); g.fill(); } });
    const fl = new THREE.Mesh(new THREE.CircleGeometry(R, 64), lam({ map: mosaic })); fl.rotation.x = -PI / 2; scene.add(fl);

    /* the wall, painted: plaster, a wave frieze, panelling, tall windows, and four arched doors full of light.
       On the cylinder u = 0 is the south (front) door, .25 east, .5 north, .75 west. */
    const DOORS = [{ u: 0, col: '#fff0c8' }, { u: .25, col: '#ffd76a' }, { u: .5, col: '#b8f0c0' }, { u: .75, col: '#8fe0d8' }];
    const wallT = tex(2048, 512, (g, w, h) => { const R2 = rng(5), gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#f8ecd0'); gr.addColorStop(1, '#f0dcb4'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      speck(g, w, h, 1600, ['#fff', '#d8bf90'], .08, 5, R2);
      g.fillStyle = '#3f8f95'; g.fillRect(0, 22, w, 50); g.fillStyle = '#e8c56a'; g.fillRect(0, 16, w, 6); g.fillRect(0, 72, w, 6);
      g.strokeStyle = '#d6f2ec'; g.lineWidth = 4; for (let i = 0; i < 128; i++) { g.beginPath(); g.arc(i * 16 + 8, 62, 7.5, PI, 0); g.stroke(); }
      g.fillStyle = '#a8703f'; g.fillRect(0, h - 96, w, 96); g.fillStyle = '#8a5a30'; g.fillRect(0, h - 100, w, 8); g.strokeStyle = 'rgba(60,30,10,.35)'; g.lineWidth = 3; for (let i = 0; i < 64; i++) g.strokeRect(i * 32 + 4, h - 82, 24, 68);
      const arch = (cx, ww, top, fill) => { g.fillStyle = fill; g.beginPath(); g.moveTo(cx - ww / 2, h); g.lineTo(cx - ww / 2, top + ww / 2); g.arc(cx, top + ww / 2, ww / 2, PI, 0); g.lineTo(cx + ww / 2, h); g.fill(); };
      for (let i = 0; i < 8; i++) { if (i === 2) continue; const cx = (i * 2 + 1) / 16 * w; arch(cx, 84, 118, '#8a5a30'); const wg = g.createLinearGradient(0, 118, 0, 400); wg.addColorStop(0, '#bfe6f6'); wg.addColorStop(.6, '#fff2c8'); wg.addColorStop(1, '#ffd890'); g.save(); g.beginPath(); g.rect(0, 0, w, h - 112); g.clip(); arch(cx, 68, 128, wg); g.restore();
        g.strokeStyle = '#8a5a30'; g.lineWidth = 5; g.beginPath(); g.moveTo(cx, 128); g.lineTo(cx, h - 112); g.moveTo(cx - 34, 250); g.lineTo(cx + 34, 250); g.stroke(); g.fillStyle = '#8a5a30'; g.fillRect(cx - 48, h - 118, 96, 12); }
      for (const dd of DOORS) for (const wrap of [0, 1]) { const cx = dd.u * w + (dd.u === 0 ? wrap * w : 0); arch(cx, 112, 150, '#7a5230'); arch(cx, 100, 158, '#e8c56a'); const dg = g.createLinearGradient(0, 160, 0, h); dg.addColorStop(0, dd.col); dg.addColorStop(1, '#fffbe8'); arch(cx, 88, 166, dg); } });
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(R, R, H, 64, 1, true), lam({ map: wallT, side: THREE.BackSide })); wall.position.y = H / 2; scene.add(wall);
    /* cornice and the glass dome (single skins facing inward, so the camera can look in from behind you) */
    const cor = new THREE.Mesh(new THREE.CylinderGeometry(R - .5, R, .5, 64, 1, true), lam({ color: '#3f8f95', side: THREE.BackSide })); cor.position.y = H + .25; scene.add(cor);
    const domeT = tex(1024, 512, (g, w, h) => { const R2 = rng(9), gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#fffbe6'); gr.addColorStop(.18, '#cfeefa'); gr.addColorStop(.7, '#9fd6f2'); gr.addColorStop(1, '#ffe9bc'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(255,255,255,.55)'; for (let i = 0; i < 12; i++) { g.beginPath(); g.ellipse(R2() * w, 150 + R2() * 250, 40 + R2() * 40, 14, 0, 0, 7); g.fill(); }
      g.fillStyle = '#e8c56a'; for (let i = 0; i < 16; i++) g.fillRect(i * 64 + 29, 0, 7, h); for (const y of [90, 230, 380]) g.fillRect(0, y, w, 8); g.fillStyle = '#c9a45a'; g.fillRect(0, h - 18, w, 18); });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(R - .5, 40, 14, 0, TAU, 0, PI / 2), bas({ map: domeT, side: THREE.BackSide })); dome.position.y = H + .5; dome.scale.y = .72; scene.add(dome);
    const topY = H + .5 + (R - .5) * .72;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 4.6, topY - T1 - .4, 20, 1, true), bas({ map: shaftT(), color: '#fff2c8', transparent: true, opacity: .1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); shaft.position.y = (topY + T1 + .4) / 2; shaft.renderOrder = 9; scene.add(shaft);
    glow(scene, 0, topY - .4, 0, '#fff6d8', 11, .9);

    /* the great cylinder */
    b.cyl(TR + .7, TR + .95, T0, ['#c2a878', '#e0cc9c'], 0, T0 / 2, 0, 32); b.cyl(TR + .8, TR + .8, .14, '#e8c56a', 0, T0 - .02, 0, 32);
    b.cyl(TR + .45, TR + .12, .6, ['#b8924a', '#d8b464'], 0, T1 + .3, 0, 32); b.cyl(TR + .55, TR + .55, .12, '#e8c56a', 0, T1 + .64, 0, 32);
    disc(0, 0, TR + 1.25, colliders);
    const waterT = tex(256, 512, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#6fd8e0'); gr.addColorStop(.3, '#2f9cc4'); gr.addColorStop(1, '#17558a'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.globalAlpha = .12; g.fillStyle = '#fff'; for (let i = 0; i < 7; i++) { g.beginPath(); g.moveTo(i * 40 + 6, 0); g.lineTo(i * 40 + 24, 0); g.lineTo(i * 40 + 50, h); g.lineTo(i * 40 - 8, h); g.fill(); } });
    const back = new THREE.Mesh(new THREE.CylinderGeometry(TR - .04, TR - .04, T1 - T0, 40, 1, true), bas({ map: waterT, side: THREE.BackSide })); back.position.y = (T0 + T1) / 2; scene.add(back);
    const sandTop = new THREE.Mesh(new THREE.CircleGeometry(TR - .05, 32), lam({ map: X.Wd.TX.sand })); sandTop.rotation.x = -PI / 2; sandTop.position.y = T0 + .02; scene.add(sandTop);
    for (const r of [[0, 0, 1.0, 2.4, '#4f6f80'], [.8, .3, .6, 1.4, '#5f8090'], [-.6, -.6, .7, 1.8, '#476878'], [-.3, .8, .45, 1.0, '#6a8a98']]) b.add(new THREE.ConeGeometry(r[2], r[3], 7), [r[4], '#9ab8c0'], r[0], T0 + r[3] / 2, r[1], { ry: r[0] });
    for (const c of [['#ff8a7a', 1.3, .2], ['#ffb86a', -1.2, .6], ['#f27ab0', .4, -1.4], ['#ffd86a', -.9, -1.1], ['#b88af2', 1.0, -.9]]) b.sph(.36, [c[0], '#fff0d8'], c[1], T0 + .26, c[2], { s: [1, .7, 1] });
    const bs = new Batch(), uT = { value: 0 };
    for (let i = 0; i < 12; i++) { const a = i * .55 + .3, kr = 1.5 + (i % 3) * .42, k = i % 4, hh = k === 0 ? 1.5 + (i % 3) * .3 : 1.0 + (i % 3) * .35; bs.add(new THREE.PlaneGeometry(hh, hh, 1, 3), '#ffffff', Math.cos(a) * kr, T0 + hh / 2 - .06, Math.sin(a) * kr, { ry: a + 1.2, uv: k === 0 ? RS.fan(i % 4) : k === 1 ? RS.soft(i % 4) : RS.grass(i % 2) }); }
    const bubG = new THREE.BufferGeometry(), bp = [], RB = rng(21); for (let i = 0; i < 50; i++) { const a = RB() * TAU, r = RB() * (TR - .5); bp.push(Math.cos(a) * r, T0 + RB() * (T1 - T0), Math.sin(a) * r); } bubG.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3));
    const bub = new THREE.Points(bubG, new THREE.PointsMaterial({ color: '#e8fbff', size: .09, transparent: true, opacity: .8, depthWrite: false })); scene.add(bub);
    const shoal = Shoal(scene, { cols: 4, rows: 4, hero: 9, gop: .4, gcol: '#e8fbff', fog: false });
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(TR, TR, T1 - T0, 40, 1, true), new THREE.MeshPhongMaterial({ color: '#dff6fa', transparent: true, opacity: .12, shininess: 120, specular: '#222222', depthWrite: false })); glass.position.y = (T0 + T1) / 2; glass.renderOrder = 4; scene.add(glass);
    const streak = new THREE.Mesh(new THREE.CylinderGeometry(TR + .02, TR + .02, T1 - T0, 40, 1, true), bas({ map: streakT(), transparent: true, opacity: .22, depthWrite: false, blending: THREE.AdditiveBlending })); streak.position.y = (T0 + T1) / 2; streak.renderOrder = 5; scene.add(streak);
    for (let i = 0; i < 8; i++) { const a = i * PI / 4; bu.sph(.13, '#fff0c0', Math.cos(a) * (TR + .5), T1 + .16, Math.sin(a) * (TR + .5)); }
    const legends = X.FISH.filter(f => f.rarity === 5 && f.id !== BIG);
    const legSign = [0, 90, 180, 270].map(d => { const [x, z] = pol(TR + .93, d); return sg.add(['The Legends', ''], 2.7, x, .52, z, { ry: -d * PI / 180 + PI, rx: 0, bg: '#7a5230', pw: 384, ph: 128 }); });
    const cylTap = tapBox(scene, TR * 1.5, T1 - T0, TR * 1.5, 0, (T0 + T1) / 2, 0);

    /* the Big One, life-size, hanging from the dome */
    const bigF = X.BYID[BIG], bigG = new THREE.Group(); bigG.position.set(.3, 9.5, -.6); bigG.rotation.y = -.5; scene.add(bigG); let bigM = null, bigOn = null;
    for (const r of [-3.4, -.8, 2.0, 4.0]) { const c = Math.cos(.5), s = Math.sin(.5), x = .3 + r * c, z = -.6 + r * s, top = H + .5 + Math.sqrt(Math.max(1, (R - .5) * (R - .5) - x * x - z * z)) * .72; b.cyl(.03, .03, top - 10.2, '#c9a45a', x, (top + 10.2) / 2, z, 4); }
    const bigSign = bigF ? sg.add(['The Big One', 'a place is waiting'], 3.2, 0, T1 + 1.25, TR + .62, { bg: '#7a5230', pw: 384, ph: 128 }) : null;
    const bigSign2 = bigF ? sg.add(['The Big One', 'a place is waiting'], 3.2, 0, T1 + 1.25, -TR - .62, { ry: PI, bg: '#7a5230', pw: 384, ph: 128 }) : null;

    /* door signs, hanging over each arch */
    const DSIGN = [[270, 'River & Pond', 'Coral Cove · Ocean Tunnel', '#2f8f88'], [0, 'The Bug House', 'through the garden', '#4f8a4a'], [90, 'Hall of Records', 'Shells & Treasures', '#b07a28'], [180, 'Way out', 'back to the island', '#7a5230']];
    for (const [d, a1, a2, bg] of DSIGN) { const [x, z] = pol(R - .3, d); sg.add([a1, a2], 4.4, x, 5.35, z, { ry: faceIn(d), bg, pw: 448, ph: 128 }); const [gx, gz] = pol(R - .12, d); bu.plane(2.9, 4.3, d === 270 ? '#c8f6ee' : d === 0 ? '#d6f8d8' : d === 90 ? '#ffe9a8' : '#fff4d8', gx, 2.15, gz, { ry: faceIn(d) }); }

    /* the collection board, north-east */
    const BW = 1024, BH = 640, boardC = canvas(BW, BH), boardT = ctex(boardC), [bx, bz] = pol(R - 1.0, 45);
    const board = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 4.75), bas({ map: boardT })); board.position.set(bx, 3.35, bz); board.rotation.y = faceIn(45); scene.add(board);
    b.at(bx, 0, bz, faceIn(45)); b.plane(8.0, 5.15, ['#6a4526', '#8a5a30'], 0, 3.35, -.06); b.box(.22, .8, .22, '#6a4526', -3.2, .4, -.1); b.box(.22, .8, .22, '#6a4526', 3.2, .4, -.1); b.at();
    const [bfx, bfz] = pol(R - 3.2, 45);

    /* Odalie's desk, north-west. She stands with her back to the cylinder, so from behind you she is always facing you */
    const [dx, dz] = pol(6.2, -45), [ox, oz] = pol(5.0, -45), dry = faceIn(-45) + PI;
    b.at(dx, 0, dz, dry);
    for (const k of [-1, 0, 1]) { b.box(2.1, 1.25, .9, ['#8a5a30', '#b07a48'], k * 1.95, .62, Math.abs(k) * -.42, { ry: -k * .42 }); b.box(2.3, .12, 1.1, '#d8a868', k * 1.95, 1.3, Math.abs(k) * -.42, { ry: -k * .42 }); }
    b.box(.9, .05, .64, '#c8443a', -.6, 1.38, 0, { ry: .2 }); b.box(.84, .08, .6, '#f6eed8', -.6, 1.42, 0, { ry: .2 }); b.cyl(.06, .16, .7, '#c9a45a', 1.6, 1.7, -.3, 8); b.sph(.14, '#e8c56a', .6, 1.46, .1);
    bu.add(new THREE.ConeGeometry(.36, .36, 10, 1, true), '#ffe6a8', 1.6, 2.15, -.3); b.at();
    sg.add(['Donations', 'ask Odalie'], 2.0, pol(6.68, -45)[0], .72, pol(6.68, -45)[1], { ry: dry, bg: '#2f6f78', pw: 320, ph: 112 });
    for (const k of [-1.9, 0, 1.9]) { const [cx, cz] = pol(Math.hypot(6.1 - Math.abs(k) * .2, k), -45 + Math.atan2(k, 6.1) * 180 / PI); disc(cx, cz, 1.0, colliders); }
    glow(scene, dx + 1.6 * Math.cos(dry) - .3 * Math.sin(dry), 2.2, dz - 1.6 * Math.sin(dry) - .3 * Math.cos(dry), '#ffc870', 3, .7);

    /* dressing */
    for (let i = 0; i < 8; i++) { const [x, z] = pol(R - 1.3, i * 45 + 22.5); lantern(b, bu, x, 5.0, z, 1.6); }
    for (const [d, k] of [[70, 'palm'], [110, 'fern'], [250, 'fern'], [290, 'palm'], [160, 'fern'], [200, 'fern'], [20, 'palm'], [340, 'palm']]) { const [x, z] = pol(R - 1.25, d); pot(b, bd, x, z, 1.15, k); disc(x, z, .7, colliders); }
    for (const d of [135, 225]) { const [x, z] = pol(R - 1.5, d); bench(b, x, z, faceIn(d), 2.8); disc(x, z, 1.3, colliders); }
    outsideCircle(R - .7, colliders);
    b.mesh(vLam({}), scene); bd.mesh(vLam({ side: THREE.DoubleSide }), scene); bu.mesh(vBas({}), scene); bs.mesh(sway(bas({ map: reefSheet(), alphaTest: .5, side: THREE.DoubleSide, vertexColors: true }), uT, .014), scene); sg.mesh(scene, false);

    /* ---- what changes with the collection ---- */
    let key = null, stops = [];
    function paintBoard() {
      const g = boardC.getContext('2d'), save = X.save, W = BW, Hh = BH, fishHave = X.FISH.filter(f => has(f.id)).length;
      g.fillStyle = '#e8c56a'; g.fillRect(0, 0, W, Hh); g.fillStyle = '#fbf3dc'; rrect(g, 8, 8, W - 16, Hh - 16, 14); g.fill();
      g.fillStyle = '#2f6f78'; rrect(g, 8, 8, W - 16, 70, 14); g.fill();
      g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = '#fff4d6'; g.font = `bold 38px ${FONT}`; g.fillText('The Collection So Far', 28, 44);
      g.textAlign = 'right'; g.fillStyle = '#ffe08a'; g.font = `bold 34px ${FONT}`; g.fillText(`${fishHave} of ${X.FISH.length} fish`, W - 28, 44);
      const cols = 19, cs = 35, x0 = 24, y0 = 94, list = []; for (const w of order) for (const f of X.FISH) if (f.water === w) list.push(f);
      list.forEach((f, i) => { const x = x0 + (i % cols) * cs, y = y0 + Math.floor(i / cols) * (cs + 2), on = has(f.id);
        g.fillStyle = on ? TINT[f.water] : '#e6dcc0'; g.globalAlpha = on ? .4 : 1; rrect(g, x + 1, y + 1, cs - 3, cs - 3, 6); g.fill(); g.globalAlpha = 1;
        jobs.push(() => { if (key !== k0) return; const p = portrait(f); g.drawImage(on ? p : shadowOf(p, 'rgba(120,105,80,.42)'), x + 2, y + 7, cs - 5, (cs - 5) * .6); dirty.add(boardT); }); });
      const k0 = key, rx = x0 + cols * cs + 22, rw = W - rx - 26, F = Object.values(X.FINDS), kinds = [['bug', 'Bugs', '#8fc86a'], ['creature', 'Sea creatures', '#5fc0d8'], ['shell', 'Shells', '#f2a8c0'], ['treasure', 'Treasures', '#e8c56a']];
      kinds.forEach((kd, j) => { const all = F.filter(f => f.kind === kd[0]), n = all.filter(f => save.museumF.includes(f.id)).length, y = 112 + j * 76;
        g.textAlign = 'left'; g.fillStyle = '#3a2a1a'; g.font = `bold 23px ${FONT}`; g.fillText(kd[1], rx, y); g.textAlign = 'right'; g.fillStyle = '#6a5238'; g.fillText(`${n} / ${all.length}`, rx + rw, y);
        g.fillStyle = '#e6dcc0'; rrect(g, rx, y + 17, rw, 20, 10); g.fill(); if (n) { g.fillStyle = kd[2]; rrect(g, rx, y + 17, Math.max(20, rw * n / all.length), 20, 10); g.fill(); } });
      let gold = 0; for (const id in save.journal) if (save.journal[id] && save.journal[id].gold) gold++;
      const leg = legends.filter(f => has(f.id)).length + (has(BIG) ? 1 : 0);
      [['Golden fish', gold, '#c8961e'], ['Legends', `${leg} / ${legends.length + 1}`, '#e8604c']].forEach((kd, j) => { const y = 432 + j * 46; g.textAlign = 'left'; g.fillStyle = '#3a2a1a'; g.font = `bold 23px ${FONT}`; g.fillText(kd[0], rx, y); g.textAlign = 'right'; g.fillStyle = kd[2]; g.font = `bold 27px ${FONT}`; g.fillText(String(kd[1]), rx + rw, y); });
      g.fillStyle = '#6a5238'; g.font = `bold 19px ${FONT}`; g.textAlign = 'center'; g.fillText(fishHave ? 'Step up to the board to explore the wings' : 'Every shadow is something waiting out there', rx + rw / 2, Hh - 40);
      g.textAlign = 'left'; boardT.needsUpdate = true;
    }
    function refresh() {
      const save = X.save; let gold = 0; for (const id in save.journal) if (save.journal[id] && save.journal[id].gold) gold++;
      const k = save.museum.join() + '|' + save.museumF.length + '|' + gold; if (k === key) return; key = k;
      const found = legends.filter(f => has(f.id)).length;
      shoal.set(legends.map((f, j) => { const n = legends.length, len = clamp((f.size[0] + f.size[1]) / 2 / 95, 1.7, 3.3), rad = clamp(TR - .3 - len * .4, 1.25, 2.2);
        return { f, on: has(f.id), len, fast: .5, p: loop([0, T0 + .8 + (j / (n - 1)) * (T1 - T0 - 1.6), 0], rad, rad, (.2 + (j % 4) * .035) * (j % 2 ? 1 : -1), .16) }; }));
      for (const s of legSign) s.set(['The Legends', found ? `${found} of ${legends.length} found` : 'none found yet: who are they?']);
      if (bigF) { const on = has(BIG); if (on !== bigOn) { bigOn = on; if (bigM) bigG.remove(bigM); try { bigM = on ? NNFishArt.model(bigF) : ghostModel(bigF, '#f4e2b8', .3); bigM.scale.setScalar(10.5); bigM.rotation.z = -.06; bigG.add(bigM); } catch (e) { bigM = null; } }
        for (const s of [bigSign, bigSign2]) s.set(on ? ['The Big One', 'landed by the whole family'] : ['The Big One', 'a place is waiting']); }
      paintBoard();
      stops = [{ tk: shoal, tap: cylTap, title: 'The Legends', things: things(legends), objs: shoal.objs, near: { x: 0, z: 0, r: TR + 2.5 }, spin: .12,
        cam: { tx: 0, ty: (T0 + T1) / 2 + .2, tz: 0, yaw: 0, pitch: .08, d: 13, dp: 17, fd: 5.5, fdp: 7 },
        line: found >= legends.length ? 'Every legend of the island, circling together. Marvellous!' : found ? `${found} of ${legends.length} legends so far. The pale shadows are still out there. Tap a fish to follow it.` : 'The island has legends. Nobody has brought one in yet: every pale shadow here is one of them.' }];
      if (bigF) stops.push({ tap: bigG, title: 'The Big One', things: [{ id: BIG, on: has(BIG) }], objs: () => has(BIG) && bigM ? [{ id: BIG, o: bigM }] : [],
        cam: { tx: .3, ty: 9.3, tz: -.6, yaw: .5, pitch: .05, d: 17, dp: 24, fd: 13, fdp: 19 },
        line: has(BIG) ? 'Life-size, and it took more than one of you to land it.' : 'They say something enormous circles off the end of the pier, and that nobody lands it alone.' });
    }
    function openBoard() {
      const save = X.save, F = Object.values(X.FINDS), fc = k => { const all = F.filter(f => k.includes(f.kind)); return [all.filter(f => save.museumF.includes(f.id)).length, all.length]; }, wc = ws => { const all = ofWater(ws); return [all.filter(f => has(f.id)).length, all.length]; };
      let gold = 0; for (const id in save.journal) if (save.journal[id] && save.journal[id].gold) gold++;
      const wings = [['museum', 'The Rotunda', 'The Legends and the Big One', [legends.filter(f => has(f.id)).length + (has(BIG) ? 1 : 0), legends.length + 1]], ['museum:river', 'River & Pond Gallery', 'Mountain lake, clifftop river, river, pond, river mouth', wc(['lake', 'cliff', 'river', 'pond', 'mouth'])], ['museum:coral', 'Coral Cove', 'The reef', wc(['reef'])], ['museum:tunnel', 'The Ocean Tunnel', 'Sea, pier and open sea', wc(['sea', 'pier', 'open'])],
        ['museum:deep', 'The Deep & Sea Cave', 'Lighthouse deep and the sea cave', wc(['deep', 'cave'])], ['museum:shells', 'Shells & Treasures', 'Shells, treasures and sea creatures', fc(['shell', 'treasure', 'creature'])], ['museum:records', 'Hall of Records', 'Golden fish and family records', [gold, null]], ['museum:bugs', 'The Bug House', 'Every bug of the island', fc(['bug'])]];
      X.openPanel('The collection so far', null, null, () => `<p class="musNote">${save.museum.length} of ${X.FISH.length} fish and ${save.museumF.length} of ${F.length} curiosities. Pick a wing to walk straight there.</p>` + wings.map(([id, name, sub, n]) => `<div class="row musRow"><div class="grow"><b>${name}</b><small>${sub}</small>${n[1] ? `<div class="musBar"><i style="width:${Math.round(100 * n[0] / n[1])}%"></i></div>` : ''}</div><span class="musN">${n[1] ? `${n[0]} / ${n[1]}` : `✨ ${n[0]}`}</span>${X.rooms[id] && id !== 'museum' ? `<button class="btn p" data-wing="${id}">Walk there</button>` : id === 'museum' ? '<span class="musHere">You are here</span>' : ''}</div>`).join('') + '<div class="row musRow"><div class="grow"><b>Fish journal</b><small>Everything you have caught yourself</small></div><button class="btn" data-wing="journal">Open</button></div>',
        e => { const bt = e.target.closest('[data-wing]'); if (!bt) return; X.AU.sfx('ui'); X.closeAll(); if (bt.dataset.wing === 'journal') X.openMenu('journal'); else X.goRoom(bt.dataset.wing); });
    }
    const q = {};
    return {
      scene, colliders, faded: true, curator: { x: ox, z: oz, ry: dry }, refresh, shoal,
      bounds: { x0: -R, x1: R, z0: -R, z1: R },
      spawn: { x: 0, z: R - 3.4, ry: PI }, exit: { x: 0, z: R - 1.3, r: 1.7 },
      spawns: { river: { x: -(R - 3.6), z: 0, ry: PI / 2 }, bugs: { x: 0, z: -(R - 3.6), ry: 0 }, records: { x: R - 3.6, z: 0, ry: -PI / 2 } },
      doors: [{ x: -(R - 1.4), z: 0, r: 1.8, to: 'museum:river', at: 'rotunda', label: 'River & Pond' }, { x: 0, z: -(R - 1.4), r: 1.8, to: 'museum:bugs', at: 'rotunda', label: 'Bug House' }, { x: R - 1.4, z: 0, r: 1.8, to: 'museum:records', at: 'rotunda', label: 'Hall of Records' }],
      /* the camera stands behind you and looks through you at the middle of the hall, so the cylinder and the dome are always ahead */
      cam(port) { const rr = Math.hypot(G.px, G.pz); if (rr > .8) q.yaw = Math.atan2(G.px, G.pz); q.tx = G.px * .55; q.tz = G.pz * .55; q.ty = port ? 3.4 : 3.9; q.pitch = port ? .1 : .12; q.d = port ? 21.5 : 18.5; q.oy = 0; return q; },
      interact(px, pz) { return Math.hypot(px - bfx, pz - bfz) < 2.6 ? { label: 'Collection', go: openBoard } : null; },
      stops() { return stops; },
      onEnter() { refresh(); lens(52, 62, true); },
      onLeave() { lensOff(); },
      update(dt, t) { pump(); lens(52, 62); uT.value = t; shoal.update(t); const p = bubG.attributes.position; for (let j = 0; j < p.count; j++) { let y = p.getY(j) + dt * (.5 + (j % 5) * .12); if (y > T1) y = T0; p.setY(j, y); } p.needsUpdate = true;
        streak.rotation.y = t * .03; if (bigM) { bigG.rotation.y = -.5 + Math.sin(t * .25) * .05; bigG.position.y = 9.5 + Math.sin(t * .4) * .06; if (bigOn) NNFishArt.swim(bigM, t * .25, .2); } }
    };
  }

  /* =====================================================================================================
     2 · RIVER & POND GALLERY: one stream behind one long window, from the mountain lake down to the river mouth
     ===================================================================================================== */
  function buildRiver() {
    const scene = new THREE.Scene(); scene.background = new THREE.Color('#2b2118');
    const X0 = -18, X1 = 18, ZG = -3.6, ZB = -10.4, HT = 7, WL = 3.3, BED = .7, LEN = X1 - X0;
    const SEG = [['lake', -17.5, -10.5], ['cliff', -10.5, -3.5], ['river', -3.5, 3.5], ['pond', 3.5, 10.5], ['mouth', 10.5, 17.5]];
    scene.add(new THREE.HemisphereLight('#fff4dc', '#8a7a58', 2.3)); const sun = new THREE.DirectionalLight('#fff0d0', 1.4); sun.position.set(4, 14, 8); scene.add(sun);
    const b = new Batch(), bd = new Batch(), bu = new Batch(), bw = new Batch(), sg = new Signs(1024, 512), colliders = [], uT = { value: 0 };

    /* the room: plank floor, a mossy runner, plaster walls with windows, a beamed ceiling */
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(LEN, 7.4), lam({ map: woodT('9x2') })); fl.rotation.x = -PI / 2; fl.position.set(0, 0, 0); scene.add(fl);
    const runT = tex(256, 64, (g, w, h) => { const R2 = rng(17); g.fillStyle = '#4f8a5a'; g.fillRect(0, 0, w, h); speck(g, w, h, 200, ['#6fa86a', '#3f7a4a'], .4, 3, R2); g.fillStyle = '#e8c56a'; g.fillRect(0, 4, w, 4); g.fillRect(0, h - 8, w, 4); }, [10, 1]);
    const run = new THREE.Mesh(new THREE.PlaneGeometry(LEN - 2, 2.2), lam({ map: runT })); run.rotation.x = -PI / 2; run.position.set(0, .02, -.6); scene.add(run);
    const plasterT = rep => tex(256, 512, (g, w, h) => { const R2 = rng(19); g.fillStyle = '#f4e8cc'; g.fillRect(0, 0, w, h); speck(g, w, h, 300, ['#fff', '#d8bf90'], .09, 5, R2);
      g.fillStyle = '#8a6a42'; g.fillRect(0, h * .78, w, h * .22); g.strokeStyle = 'rgba(60,30,10,.35)'; g.lineWidth = 2; for (let i = 0; i < 4; i++) g.strokeRect(i * 64 + 6, h * .8 + 4, 52, h * .2 - 14);
      g.fillStyle = '#5f9a6a'; g.fillRect(0, h * .76, w, h * .025); g.fillStyle = '#e8c56a'; g.fillRect(0, h * .755, w, 4); }, rep);
    const south = new THREE.Mesh(new THREE.PlaneGeometry(LEN, HT), lam({ map: plasterT([8, 1]) })); south.position.set(0, HT / 2, 3.7); south.rotation.y = PI; scene.add(south);
    const endM = lam({ map: plasterT([2, 1]) });
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.PlaneGeometry(7.4, HT), endM); e.position.set(s * X1, HT / 2, 0); e.rotation.y = -s * PI / 2; scene.add(e); }
    b.add(new THREE.PlaneGeometry(LEN, 7.4), '#c89a62', 0, HT, 0, { rx: PI / 2 });
    for (let i = 0; i < 9; i++) b.box(.45, .5, 7.4, '#8a5a30', X0 + 2 + i * 4, HT - .25, 0);
    for (const x of [-10.5, -3.5, 3.5, 10.5]) { lantern(b, bu, x, 4.9, ZG + .55); b.box(.08, .08, .5, '#5a4026', x, 5.2, ZG + .35); }
    /* doors at each end: an arch of light with a sign over it */
    for (const [s, col, l1, l2, bg] of [[-1, '#ffe9b0', 'The Rotunda', 'back to the entrance hall', '#7a5230'], [1, '#bff6ee', 'Coral Cove', 'follow the river to the sea', '#1f9a9a']]) {
      bu.plane(2.7, 4.1, col, s * (X1 - .04), 2.05, .6, { ry: -s * PI / 2 }); b.box(.12, 4.4, .3, '#7a5230', s * (X1 - .06), 2.2, .6 - 1.5); b.box(.12, 4.4, .3, '#7a5230', s * (X1 - .06), 2.2, .6 + 1.5); b.box(.12, .3, 3.3, '#7a5230', s * (X1 - .06), 4.25, .6);
      sg.add([l1, l2], 3.4, s * (X1 - .1), 5.3, .6, { ry: -s * PI / 2, bg, pw: 448, ph: 128 }); }

    /* the habitat. Its painted back wall: mountains and pines upstream, meadows, then dunes and a strip of sea */
    const UW = { lake: ['#6fc4dc', '#2a6f9c'], cliff: ['#8adce0', '#3a94a8'], river: ['#84d4c0', '#3a9488'], pond: ['#8ccf9c', '#3f8a68'], mouth: ['#8fe0d4', '#4aa8a8'] };
    const backT = tex(2048, 512, (g, w, h) => { const R2 = rng(23), wl = h * (HT - WL) / (HT - BED), px = x => (x - X0) / LEN * w;
      const sky = g.createLinearGradient(0, 0, 0, wl); sky.addColorStop(0, '#bfe4f6'); sky.addColorStop(1, '#fff0c8'); g.fillStyle = sky; g.fillRect(0, 0, w, wl);
      g.fillStyle = 'rgba(255,255,255,.7)'; for (let i = 0; i < 9; i++) { const x = R2() * w, y = 30 + R2() * 90; for (let k = 0; k < 4; k++) { g.beginPath(); g.ellipse(x + k * 26, y + (k % 2) * 8, 34, 15, 0, 0, 7); g.fill(); } }
      /* far mountains with snow, upstream */
      const peak = x => wl - 150 - Math.sin(x * .02) * 46 - (x % 120 ? 0 : 36);
      g.fillStyle = '#9ab0d0'; g.beginPath(); g.moveTo(0, wl); for (let x = 0; x <= 900; x += 60) g.lineTo(x, peak(x)); g.lineTo(980, wl); g.fill();
      g.fillStyle = '#fff'; for (let x = 60; x <= 780; x += 120) { g.beginPath(); g.moveTo(x - 30, peak(x) + 30); g.lineTo(x, peak(x) - 2); g.lineTo(x + 30, peak(x) + 32); g.lineTo(x + 12, peak(x) + 24); g.lineTo(x, peak(x) + 34); g.lineTo(x - 12, peak(x) + 22); g.fill(); }
      /* sea and a far lighthouse at the mouth */
      const sx = px(9); g.fillStyle = '#7cc6e0'; g.fillRect(sx, wl - 54, w - sx, 54); g.fillStyle = 'rgba(255,255,255,.6)'; for (let i = 0; i < 14; i++) g.fillRect(sx + R2() * (w - sx), wl - 50 + R2() * 44, 26, 2);
      g.fillStyle = '#f4ecdc'; g.fillRect(px(15.6), wl - 96, 12, 46); g.fillStyle = '#d8584a'; g.fillRect(px(15.6) - 2, wl - 104, 16, 10); g.fillRect(px(15.6), wl - 78, 12, 8);
      /* hills, then trees: pines upstream, round trees in the meadows, dunes by the sea */
      g.fillStyle = '#7fb070'; g.beginPath(); g.moveTo(420, wl); for (let x = 420; x <= px(11); x += 40) g.lineTo(x, wl - 62 - Math.sin(x * .011) * 30 + (x > px(7) ? (x - px(7)) * .22 : 0)); g.lineTo(px(11.5), wl); g.fill();
      g.fillStyle = '#ecdcae'; g.beginPath(); g.moveTo(px(9.5), wl); for (let x = px(9.5); x <= w; x += 30) g.lineTo(x, wl - 22 - Math.sin(x * .03) * 12); g.lineTo(w, wl); g.fill();
      for (let x = 14; x < px(10.5); x += 40) { const ph = 52 + (x * 7 % 60), dk = x < px(-3); g.fillStyle = dk ? (x % 80 ? '#3f7a52' : '#2f6a48') : (x % 80 ? '#5f9a52' : '#6fae5a');
        if (dk) { g.beginPath(); g.moveTo(x - 20, wl); g.lineTo(x, wl - ph - 20); g.lineTo(x + 20, wl); g.fill(); } else { g.fillRect(x - 3, wl - ph * .5, 6, ph * .5); g.beginPath(); g.arc(x, wl - ph * .62, 25, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,220,.16)'; g.beginPath(); g.arc(x - 7, wl - ph * .62 - 8, 13, 0, 7); g.fill(); } }
      g.strokeStyle = '#b8a060'; g.lineWidth = 2; for (let x = px(11); x < w; x += 17) { g.beginPath(); g.moveTo(x, wl - 18); g.quadraticCurveTo(x + 4, wl - 40, x + 9 + (x % 5), wl - 46); g.stroke(); }
      /* under the water: each stretch has its own colour, running one into the next */
      const N = 64; for (let i = 0; i < N; i++) { const xw = X0 + (i + .5) / N * LEN; let si = SEG.findIndex(s => xw < s[2]); if (si < 0) si = 4; const s = SEG[si], mid = (s[1] + s[2]) / 2, nb = SEG[clamp(si + (xw > mid ? 1 : -1), 0, 4)], k = Math.abs(xw - mid) / 7;
        const ug = g.createLinearGradient(0, wl, 0, h); ug.addColorStop(0, mixHex(UW[s[0]][0], UW[nb[0]][0], k)); ug.addColorStop(1, mixHex(UW[s[0]][1], UW[nb[0]][1], k)); g.fillStyle = ug; g.fillRect(i * w / N, wl, w / N + 1, h - wl); }
      g.fillStyle = 'rgba(20,70,70,.3)'; for (let x = 0; x < w; x += 19) { const hh = 18 + (x * 13 % 64); g.beginPath(); g.ellipse(x, h, 6, hh, Math.sin(x) * .2, 0, 7); g.fill(); }
      g.fillStyle = 'rgba(40,60,70,.22)'; for (let i = 0; i < 22; i++) { const x = R2() * w; g.beginPath(); g.ellipse(x, h - 6, 40 + R2() * 50, 22 + R2() * 26, 0, PI, 0); g.fill(); }
      g.fillStyle = 'rgba(255,255,255,.12)'; for (let x = 0; x < w; x += 150) { g.beginPath(); g.moveTo(x, wl); g.lineTo(x + 46, wl); g.lineTo(x + 120, h); g.lineTo(x + 30, h); g.fill(); }
      g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(0, wl - 2, w, 3); });
    const back = new THREE.Mesh(new THREE.PlaneGeometry(LEN, HT - BED), bas({ map: backT })); back.position.set(0, (HT + BED) / 2, ZB); scene.add(back);
    const bedT = tex(1024, 128, (g, w, h) => { const R2 = rng(29), cols = ['#9aa0a0', '#a8a498', '#b0a47c', '#8f9a70', '#e4d2a0'];
      for (let i = 0; i < 64; i++) { const k = i / 63 * 4, a = Math.floor(Math.min(3.999, k)); g.fillStyle = mixHex(cols[a], cols[a + 1], k - a); g.fillRect(i * w / 64, 0, w / 64 + 1, h); }
      for (let i = 0; i < 1500; i++) { const x = R2() * w, k = x / w; g.globalAlpha = .25 + R2() * .5; g.fillStyle = ['#7f8a88', '#d8d0b8', '#6a7672', '#c8b890', '#fff4d8'][Math.floor(R2() * 3) + (k > .8 ? 2 : k > .55 ? 1 : 0)]; const r = (k > .78 ? 1.2 : k > .5 ? 2.2 : 3.6) * (.5 + R2()); g.beginPath(); g.ellipse(x, R2() * h, r * 1.4, r, R2() * 3, 0, 7); g.fill(); } g.globalAlpha = 1; });
    const bed = new THREE.Mesh(new THREE.PlaneGeometry(LEN, ZG - ZB), lam({ map: bedT })); bed.rotation.x = -PI / 2; bed.position.set(0, BED, (ZG + ZB) / 2); scene.add(bed);
    b.box(LEN, BED, .5, ['#7a5230', '#9a6a3c'], 0, BED / 2, ZG + .12); b.box(LEN, .1, .7, '#b88a52', 0, BED + .04, ZG + .16);
    /* the cliff and waterfall where the stream begins */
    const RR = rng(31), rr = (a, c) => a + RR() * (c - a);
    for (const r of [[-17.2, 3.3, -8.8, 1.9, 6.6, 2.8], [-15.6, 2.5, -9.7, 1.9, 5.0, 1.6], [-17.5, 1.5, -6.4, 1.1, 2.4, 1.4], [-14.2, 1.3, -9.9, 1.4, 2.0, 1.2], [-16.2, 1.0, -7.2, .9, 1.2, 1.0]]) b.add(new THREE.DodecahedronGeometry(1, 1), ['#6a7078', '#b4bcc4'], r[0], r[1], r[2], { s: [r[3], r[4] / 2, r[5]], ry: r[0] });
    b.sph(1.2, ['#5f9a52', '#9ad06a'], -17.0, 6.5, -8.4, { s: [1.3, .4, 1.4] }); b.add(new THREE.ConeGeometry(.5, 1.6, 7), ['#2f6a48', '#5f9a62'], -17.4, 6.9, -9.2);
    const fallT = tex(64, 256, (g, w, h) => { const R2 = rng(37); g.fillStyle = '#dff6fa'; g.fillRect(0, 0, w, h); for (let k = 0; k < 40; k++) { g.fillStyle = k % 2 ? 'rgba(255,255,255,.9)' : 'rgba(140,210,230,.6)'; g.fillRect(R2() * w, R2() * h, 3 + R2() * 5, 30 + R2() * 60); } }, [1, 1]);
    const fall = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 3.4), bas({ map: fallT, transparent: true, opacity: .92 })); fall.position.set(-16.5, 4.9, -6.7); fall.rotation.y = .3; scene.add(fall);
    glow(scene, -16.4, 3.4, -6.4, '#ffffff', 2.8, .7);
    /* banks above the water downstream, with reeds, cattails and trees */
    b.box(20.5, .5, 1.5, ['#6a5a3a', '#8a7a52'], 7.6, WL + .02, ZB + .75); b.box(20.5, .3, 1.7, ['#5f9a52', '#7fb85a'], 7.6, WL + .4, ZB + .85);
    for (let i = 0; i < 46; i++) { const x = rr(-2.4, 17.6), z = rr(ZB + .2, ZB + 1.6), h = rr(1, 2.2); bw.add(new THREE.ConeGeometry(.06, h, 4), [i % 3 ? '#5fa052' : '#8ab85a', '#c8e08a'], x, WL + .5 + h / 2, z, { rz: rr(-.12, .12) }); if (i % 4 === 0) b.cyl(.07, .07, .4, '#7a4a2a', x, WL + .5 + h * .85, z, 5); }
    for (const t of [[.4, 1.1], [8.6, .9], [14.6, 1.0]]) { b.cyl(.2, .28, 2.2, ['#6a4526', '#8a6238'], t[0], WL + 1.5, ZB + .9, 7); b.sph(1.3 * t[1], ['#4f8a4a', '#8fc86a'], t[0], WL + 3, ZB + 1, { s: [1, .78, 1] }); b.sph(1 * t[1], ['#5f9a52', '#a0d478'], t[0] + .9, WL + 2.6, ZB + 1.2, { s: [1, .72, 1] }); }
    /* the bed: boulders in the fast water, a sunken log, stones, shells by the mouth, and water plants that sway */
    for (let i = 0; i < 30; i++) { const x = rr(-13.5, 17.3), k = (x - X0) / LEN, s = (k < .42 ? rr(.35, .85) : rr(.16, .45)); b.add(new THREE.DodecahedronGeometry(s, 0), i % 2 ? ['#70787a', '#b0b8b4'] : ['#8a8674', '#c4bea4'], x, BED + s * .3, rr(-9.4, -4.4), { s: [1, .62, 1], ry: i }); }
    for (const r of [[-8.6, -8.4, 1.5, 1.5], [-6.0, -9.0, 1.2, 1.9], [-4.6, -7.6, .9, 1.0]]) b.add(new THREE.DodecahedronGeometry(r[2], 1), ['#667078', '#aab4ba'], r[0], BED + r[3] * .4, r[1], { s: [1, r[3] / r[2] * .6, 1], ry: r[0] });
    b.cyl(.34, .42, 3.8, ['#5a3e26', '#7a5a38'], .4, BED + .34, -8.0, 8, { rz: PI / 2, ry: .4 }); b.cyl(.14, .18, 1.3, '#5a3e26', -.3, BED + .9, -8.3, 6, { rz: .7, ry: .4 });
    for (let i = 0; i < 9; i++) { const x = rr(11, 17.2), z = rr(-9, -4.4); b.sph(.16, [i % 2 ? '#f2b8c8' : '#fff0d8', '#ffffff'], x, BED + .06, z, { s: [1.3, .5, 1] }); }
    const bs = new Batch();
    for (let i = 0; i < 64; i++) { const x = rr(-14, 17.4), k = (x - X0) / LEN, z = rr(-9.8, -4.3), tall = k > .55 && k < .8, h = tall ? rr(1.4, 2.5) : rr(.8, 1.7);
      bs.add(new THREE.PlaneGeometry(h * (tall && i % 3 === 0 ? .42 : .95), h, 1, 3), ['#ffffff', '#d8f0c0', '#c0e8d8', '#e8f0b0'][i % 4], x, BED + h / 2 - .05, z, { ry: rr(-.5, .5), uv: tall && i % 3 === 0 ? RS.kelp(i % 4) : RS.grass(i % 2) }); }
    /* lily pads over the pond */
    for (let i = 0; i < 15; i++) { const x = rr(4, 10.2), z = rr(-9.2, -4.4), s = rr(.3, .55); bd.add(new THREE.CircleGeometry(s, 10, .3, 5.7), i % 2 ? '#5fa85a' : '#7ac06a', x, WL + .02, z, { rx: -PI / 2, rz: rr(0, 6) }); bw.cyl(.012, .012, WL - BED, '#4f8a4a', x, (WL + BED) / 2, z, 3);
      if (i % 3 === 0) { b.add(new THREE.ConeGeometry(.17, .22, 7), i % 2 ? ['#f6a8c8', '#fff0f4'] : ['#fff6e0', '#ffffff'], x, WL + .14, z, { rx: PI }); b.sph(.06, '#ffd84a', x, WL + .2, z); } }
    /* water: the surface from below and above, a tint on the glass, the waterline */
    const surfT = tex(256, 256, (g, w, h) => { const R2 = rng(41); g.fillStyle = '#a8e4e4'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 3; for (let k = 0; k < 30; k++) { g.beginPath(); g.ellipse(R2() * w, R2() * h, 12 + R2() * 26, 4 + R2() * 5, 0, 0, 7); g.stroke(); } }, [10, 2]);
    const surf = new THREE.Mesh(new THREE.PlaneGeometry(LEN, ZG - ZB), bas({ map: surfT, transparent: true, opacity: .55, side: THREE.DoubleSide, depthWrite: false })); surf.rotation.x = -PI / 2; surf.position.set(0, WL, (ZG + ZB) / 2); surf.renderOrder = 3; scene.add(surf);
    const tint = new THREE.Mesh(new THREE.PlaneGeometry(LEN, WL - BED), bas({ color: '#3fa8a0', transparent: true, opacity: .16, depthWrite: false })); tint.position.set(0, (WL + BED) / 2, ZG - .12); tint.renderOrder = 4; scene.add(tint);
    bu.box(LEN, .07, .04, '#eaffff', 0, WL, ZG - .1);
    const caus = causticTex([12, 2]), cm = new THREE.Mesh(new THREE.PlaneGeometry(LEN, ZG - ZB), bas({ map: caus, transparent: true, opacity: .2, blending: THREE.AdditiveBlending, depthWrite: false })); cm.rotation.x = -PI / 2; cm.position.set(0, BED + .03, (ZG + ZB) / 2); scene.add(cm);
    const sh = new Batch(); for (const x of [-11, -3.5, 5, 12.5]) sh.add(new THREE.PlaneGeometry(2.6, HT - BED), '#fff6d0', x, (HT + BED) / 2, -7.2, { rz: .16 });
    const shafts = sh.mesh(bas({ map: shaftT(), vertexColors: true, transparent: true, opacity: .16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), scene); shafts.renderOrder = 5;
    const shoal = Shoal(scene, { cols: 12, rows: 11, hero: 12, gop: .42, gcol: '#eafcff', fog: false });
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(LEN, HT - BED), new THREE.MeshPhongMaterial({ color: '#e8fbff', transparent: true, opacity: .06, shininess: 120, depthWrite: false })); glass.position.set(0, (HT + BED) / 2, ZG); glass.renderOrder = 6; scene.add(glass);
    const stk = streakT().clone(); stk.needsUpdate = true; stk.wrapS = THREE.RepeatWrapping; stk.repeat.set(3, 1);
    const streak = new THREE.Mesh(new THREE.PlaneGeometry(LEN, HT - BED), bas({ map: stk, transparent: true, opacity: .13, blending: THREE.AdditiveBlending, depthWrite: false })); streak.position.set(0, (HT + BED) / 2, ZG + .01); streak.renderOrder = 7; scene.add(streak);
    for (let i = 0; i <= 5; i++) b.box(.3, HT, .34, ['#7a5230', '#9a6a3c'], i === 0 ? X0 + .15 : i === 5 ? X1 - .15 : SEG[i][1], HT / 2, ZG + .05);
    b.box(LEN, .5, .4, '#8a5a30', 0, HT - .25, ZG + .05);
    const segSign = SEG.map(s => sg.add([WATERS()[s[0]], ''], 3.3, (s[1] + s[2]) / 2, 6.0, ZG + .32, { bg: '#4f7f4a', pw: 384, ph: 128 }));
    const mainSign = sg.add(['River & Pond Gallery', ''], 3.4, -13.9, .36, ZG + .4, { bg: '#7a5230', pw: 448, ph: 104, rx: -.12 });
    const taps = SEG.map(s => tapBox(scene, 6.8, HT - BED, .3, (s[1] + s[2]) / 2, (HT + BED) / 2, ZG - .3));
    /* room dressing */
    for (const x of [-9, 0, 9]) { bench(b, x, 2.9, 0, 3); colliders.push({ x0: x - 1.8, x1: x + 1.8, z0: 2.2, z1: 3.8 }); }
    b.mesh(vLam({}), scene); bd.mesh(vLam({ side: THREE.DoubleSide }), scene); bu.mesh(vBas({}), scene); bw.mesh(sway(vLam({ side: THREE.DoubleSide }), uT, .02), scene); bs.mesh(sway(bas({ map: reefSheet(), alphaTest: .5, side: THREE.DoubleSide, vertexColors: true }), uT, .03), scene); sg.mesh(scene, false);

    let key = null, stops = [];
    function refresh() {
      const k = X.save.museum.join(); if (k === key) return; key = k;
      const per = SEG.map(([w, x0, x1], si) => { const all = ofWater([w]), R2 = rng(101 + si), r2 = (a, c) => a + R2() * (c - a), gh = all.filter(f => !has(f.id)).sort((a, c) => hashS(a.id) - hashS(c.id)).slice(0, 5);
        return all.filter(f => has(f.id)).concat(gh).map(f => { const on = has(f.id), len = showLen(f, 1.25, .55, 2.4), rx = Math.min(3.4, r2(1.2, 2.4) + len * .45), cx = clamp(r2(x0 + 1, x1 - 1), X0 + rx + (si === 0 ? 2.6 : .9), X1 - rx - .6);
          const hh = halfH(f, len); return { f, on, len, p: loop([cx, r2(BED + .3 + hh, Math.max(BED + .35 + hh, WL - .25 - hh)), r2(-8.6, -4.9)], rx, r2(.45, 1.2), r2(.1, .22) / Math.max(.7, len) * (R2() < .5 ? -1 : 1), .1) }; }); });
      const list = []; for (let i = 0; i < 40; i++) for (const p of per) if (p[i]) list.push(p[i]);
      shoal.set(list);
      const allF = ofWater(SEG.map(s => s[0])); mainSign.set(['River & Pond Gallery', countLine(allF)]);
      stops = SEG.map(([w, x0, x1], si) => { const all = ofWater([w]), cx = (x0 + x1) / 2; segSign[si].set([WATERS()[w], countLine(all)]);
        return { tk: shoal, tap: taps[si], title: WATERS()[w], things: things(all), objs: () => shoal.objs().filter(o => X.BYID[o.id].water === w), near: { x: cx, z: -2.3, r: 2.7 },
          cam: { tx: cx, ty: 2.5, tz: -6.6, yaw: 0, pitch: .06, d: 10.5, dp: 15, fd: 4.2, fdp: 5.6 }, line: stopLine(all, 'the ' + WATERS()[w]) }; });
    }
    const q = { yaw: 0 };
    return {
      scene, colliders, faded: true, refresh, shoal,
      bounds: { x0: X0 + .7, x1: X1 - .7, z0: ZG + .75, z1: 3.1 },
      spawn: { x: X0 + 3.8, z: .4, ry: PI / 2 }, spawns: { rotunda: { x: X0 + 3.8, z: .4, ry: PI / 2 }, coral: { x: X1 - 3.8, z: .4, ry: -PI / 2 } },
      doors: [{ x: X0 + 1.2, z: .6, r: 1.7, to: 'museum', at: 'river', label: 'Rotunda' }, { x: X1 - 1.2, z: .6, r: 1.7, to: 'museum:coral', at: 'river', label: 'Coral Cove' }],
      /* sideways: side-on to the long window. Upright: looking down the gallery, the window running away on your left */
      look: { yaw: 1, zoomOut: 3.4 },
      cam(port) { const lk = this.look; if (lk) { lk.yawMin = port ? -.3 : -1; lk.yawMax = port ? 1.9 : 1; }   /* upright the shot already looks along the gallery from one side: turning stays on the walkway's side of the glass */
        if (port) { q.yaw = -1.0; q.tx = G.px + 2.6; q.ty = 2.9; q.tz = -2.6; q.pitch = .15; q.d = 17.5; } else { q.yaw = 0; q.tx = clamp(G.px, -10.5, 10.5) * .95; q.ty = 3.25; q.tz = -2.6; q.pitch = .1; q.d = 15.5; } return q; },
      stops() { return stops; },
      onEnter() { refresh(); lens(44, 60, true); }, onLeave() { lensOff(); },
      update(dt, t) { pump(); lens(44, 60); uT.value = t; shoal.update(t); fallT.offset.y = t * .9 % 1; surfT.offset.x = t * .02; caus.offset.set(t * .012, t * .02); }
    };
  }

  /* =====================================================================================================
     3 · CORAL COVE: a round turquoise room; you walk a ring and the reef wraps round you
     ===================================================================================================== */
  /* corals made of real shapes, all poured into one Batch */
  function branchCoral(b, R2, x, y, z, s, col) { const tip = lite(col, .55), go = (px, py, pz, ax, az, len, r, d) => { const ex = px + Math.sin(az) * Math.sin(ax) * len, ey = py + Math.cos(ax) * len, ez = pz + Math.cos(az) * Math.sin(ax) * len;
      b.add(new THREE.CylinderGeometry(r * .62, r, len, 5, 1, d < 3), d ? [col, d > 1 ? tip : lite(col, .25)] : [dark(col, .25), col], (px + ex) / 2, (py + ey) / 2, (pz + ez) / 2, { rx: Math.atan2(Math.cos(az) * Math.sin(ax), Math.cos(ax)), rz: -Math.asin(Math.sin(az) * Math.sin(ax)) });
      if (d < 3) for (let i = 0; i < 2; i++) go(ex, ey, ez, Math.min(1.3, ax + .35 + R2() * .35), az + i * PI + R2() * 1.4, len * .7, r * .62, d + 1); };
    for (let i = 0; i < 3; i++) go(x + (R2() - .5) * .3 * s, y, z + (R2() - .5) * .3 * s, .1 + R2() * .3, i * 2.1 + R2(), .75 * s, .13 * s, 0); }
  function brainCoral(b, R2, x, y, z, s, col) { const g = new THREE.SphereGeometry(s, 10, 6), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + Math.sin(p.getX(i) * 9 / s + Math.sin(p.getZ(i) * 7 / s) * 2) * .05; p.setXYZ(i, p.getX(i) * k, Math.max(-s * .2, p.getY(i)) * k * .72, p.getZ(i) * k); } g.computeVertexNormals(); b.add(g, [dark(col, .2), lite(col, .4)], x, y + s * .1, z, { ry: R2() * 6 }); }
  function tableCoral(b, R2, x, y, z, s, col) { const n = 2 + (R2() * 2 | 0); for (let i = 0; i < n; i++) { const r = s * (1 - i * .24), yy = y + .45 * s + i * .42 * s, ox = (R2() - .5) * .5 * s, oz = (R2() - .5) * .5 * s; b.cyl(.1 * s, .16 * s, .5 * s, dark(col, .3), x + ox, yy - .25 * s, z + oz, 5); b.cyl(r, r * .35, .1 * s, [dark(col, .15), col], x + ox, yy, z + oz, 11); b.cyl(r * 1.02, r, .035 * s, lite(col, .5), x + ox, yy + .065 * s, z + oz, 11); } }
  function tubeSponge(b, R2, x, y, z, s, col) { const n = 4 + (R2() * 3 | 0); for (let i = 0; i < n; i++) { const a = i * 2.4 + R2(), d = (i ? .2 + R2() * .16 : 0) * s, h = (.6 + R2() * .7) * s, r = (.12 + R2() * .07) * s, tx = x + Math.cos(a) * d, tz = z + Math.sin(a) * d, lean = { rx: Math.sin(a) * .18, rz: -Math.cos(a) * .18 };
      b.add(new THREE.CylinderGeometry(r * 1.15, r * .8, h, 7, 1, true), [dark(col, .25), lite(col, .3)], tx, y + h / 2, tz, lean); b.add(new THREE.CircleGeometry(r * .95, 7), dark(col, .6), tx + lean.rz * -h * .5, y + h * .96, tz + lean.rx * h * .5, { rx: -PI / 2 }); } }
  function pillarCoral(b, R2, x, y, z, s, col) { const n = 5 + (R2() * 3 | 0); for (let i = 0; i < n; i++) { const a = i * 2.4, d = (i ? .22 + R2() * .2 : 0) * s, h = (.7 + R2() * 1.0) * s * (i ? .8 : 1.1), r = (.13 + R2() * .05) * s, tx = x + Math.cos(a) * d, tz = z + Math.sin(a) * d; b.cyl(r * .8, r, h, [dark(col, .25), col], tx, y + h / 2, tz, 6); b.sph(r * .82, lite(col, .4), tx, y + h, tz, null, 6, 4); } }
  function anemone(b, R2, x, y, z, s, col) { const tip = lite(col, .7); b.cyl(.3 * s, .36 * s, .34 * s, [dark(col, .35), dark(col, .1)], x, y + .17 * s, z, 9);
    for (let ring = 0; ring < 3; ring++) { const n = 9 - ring * 3, rr = (.3 - ring * .1) * s; for (let i = 0; i < n; i++) { const a = i * TAU / n + ring * .4, out = .75 - ring * .28 + R2() * .12, len = (.5 + ring * .12 + R2() * .12) * s;
      b.add(new THREE.ConeGeometry(.055 * s, len, 3), [col, tip], x + Math.cos(a) * (rr + Math.sin(out) * len * .5), y + .34 * s + Math.cos(out) * len * .5, z + Math.sin(a) * (rr + Math.sin(out) * len * .5), { rz: -Math.cos(a) * out, rx: Math.sin(a) * out }); } } }
  function mushroom(b, R2, x, y, z, s, col) { b.cyl(.12 * s, .2 * s, .5 * s, dark(col, .25), x, y + .25 * s, z, 6); const pts = []; for (let i = 0; i <= 5; i++) { const u = i / 5; pts.push(new THREE.Vector2(.08 * s + u * .62 * s, .12 * s * Math.sin(u * 2.6) + u * u * .1 * s)); } b.add(new THREE.LatheGeometry(pts, 11), [col, lite(col, .5)], x, y + .5 * s, z, { rx: (R2() - .5) * .3, rz: (R2() - .5) * .3 }); }
  function starfish(b, R2, x, y, z, s, col) { for (let i = 0; i < 5; i++) { const a = i * TAU / 5 + R2() * .2; b.add(new THREE.ConeGeometry(.09 * s, .36 * s, 4), [col, lite(col, .4)], x + Math.cos(a) * .17 * s, y + .04, z + Math.sin(a) * .17 * s, { rz: -PI / 2, ry: -a, s: [1, 1, .5] }); } b.sph(.1 * s, lite(col, .3), x, y + .04, z, { s: [1, .5, 1] }, 6, 4); }
  function reefRock(b, R2, x, y, z, w, h, col) { b.add(new THREE.DodecahedronGeometry(1, 1), [col || '#4a5a78', '#9a8fb0'], x, y + h * .35, z, { s: [w, h * .6, w * (.7 + R2() * .5)], ry: R2() * 6 }); }
  const CORALS = [branchCoral, brainCoral, tableCoral, tubeSponge, pillarCoral, anemone, mushroom];

  function buildCoral() {
    const scene = new THREE.Scene(); scene.background = new THREE.Color('#a4f0e6'); scene.fog = new THREE.Fog('#37b4c0', 17, 52);
    const RF = 7.2, RB = 14.6, HW = 11, A0 = 125;   /* glass radius, back of the reef, wall height, the reef runs from compass -A0 to +A0 */
    scene.add(new THREE.HemisphereLight('#eaffff', '#3a9aa8', 2.5)); const sun = new THREE.DirectionalLight('#fffbe0', 1.5); sun.position.set(3, 16, 4); scene.add(sun);
    const b = new Batch(), bd = new Batch(), bu = new Batch(), bs = new Batch(), sg = new Signs(1024, 256), colliders = [], uT = { value: 0 }, R2 = rng(77), rr = (a, c) => a + R2() * (c - a);

    /* the walkway: a deep teal mosaic with shells, not a pale floor */
    const floorT = tex(1024, 1024, (g, w) => { const c = w / 2, Rr = rng(61); g.fillStyle = '#1b7480'; g.fillRect(0, 0, w, w);
      for (let i = 0; i < 36; i++) { g.fillStyle = i % 2 ? '#1f8590' : '#19707c'; g.beginPath(); g.moveTo(c, c); g.arc(c, c, c, i * PI / 18, (i + 1) * PI / 18); g.fill(); }
      speck(g, w, w, 1800, ['#3fb8c0', '#0f5f6a', '#7fe0dc'], .16, 4, Rr);
      const ring = (r, lw, col) => { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.arc(c, c, r, 0, 7); g.stroke(); };
      ring(496, 26, '#ff9f8a'); ring(478, 6, '#fff0d0'); ring(360, 70, '#f4e2b8'); ring(397, 5, '#e8c56a'); ring(323, 5, '#e8c56a'); ring(200, 12, '#4fd8c8'); ring(186, 4, '#fff0d0');
      for (let i = 0; i < 48; i++) { const a = i * TAU / 48; g.strokeStyle = '#bff4ee'; g.lineWidth = 4; g.beginPath(); g.arc(c + Math.cos(a) * 440, c + Math.sin(a) * 440, 14, a + PI * .5, a + PI * 1.5); g.stroke(); }
      for (let i = 0; i < 12; i++) { const a = i * TAU / 12 + .26, x = c + Math.cos(a) * 360, y = c + Math.sin(a) * 360; g.save(); g.translate(x, y); g.rotate(a + PI / 2);
        if (i % 2) { g.fillStyle = CORAL[i % 8]; for (let k = 0; k < 5; k++) { g.save(); g.rotate(k * TAU / 5); g.beginPath(); g.moveTo(0, -24); g.lineTo(7, -5); g.lineTo(-7, -5); g.fill(); g.restore(); } g.beginPath(); g.arc(0, 0, 9, 0, 7); g.fill(); }
        else { g.fillStyle = '#ff9f8a'; g.beginPath(); g.moveTo(0, 20); for (let k = 0; k <= 8; k++) { const q = PI + k * PI / 8; g.lineTo(Math.cos(q) * 24, 20 + Math.sin(q) * 34); } g.fill(); g.strokeStyle = '#fff0d0'; g.lineWidth = 2.5; for (let k = 1; k < 8; k++) { const q = PI + k * PI / 8; g.beginPath(); g.moveTo(0, 20); g.lineTo(Math.cos(q) * 22, 20 + Math.sin(q) * 31); g.stroke(); } } g.restore(); } });
    const fl = new THREE.Mesh(new THREE.CircleGeometry(RF, 56), lam({ map: floorT })); fl.rotation.x = -PI / 2; scene.add(fl);
    const caus = causticTex([4, 4]), cf = new THREE.Mesh(new THREE.CircleGeometry(RF, 40), bas({ map: caus, transparent: true, opacity: .2, blending: THREE.AdditiveBlending, depthWrite: false })); cf.rotation.x = -PI / 2; cf.position.y = .03; scene.add(cf);
    /* the round seat in the middle */
    b.cyl(2.3, 2.4, .5, ['#d87a68', '#f4a890'], 0, .25, 0, 24); b.cyl(2.15, 2.3, .14, ['#2fa8a8', '#5fd8cc'], 0, .57, 0, 24); b.cyl(1.15, 1.3, .3, ['#f0dcb0', '#fff4d8'], 0, .78, 0, 20); starfish(b, R2, 0, .9, 0, 4.2, '#ff9f8a'); for (let i = 0; i < 10; i++) b.sph(.09, i % 2 ? '#4fd8c8' : '#ffd24a', Math.cos(i * TAU / 10) * 1.0, .94, Math.sin(i * TAU / 10) * 1.0, { s: [1, .5, 1] }, 6, 4);
    disc(0, 0, 2.75, colliders); outsideCircle(RF - .75, colliders);

    /* the south wall between the two doors (the camera never looks at the rest of it) */
    const TH = d => PI - d * PI / 180;   /* compass degrees to the cylinder's own angle */
    const wallT = tex(1024, 512, (g, w, h) => { const Rr = rng(63), Y = y => h * (1 - y / HW), gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#a4f0e6'); gr.addColorStop(.4, '#c8f4ee'); gr.addColorStop(1, '#eafcf6'); g.fillStyle = gr; g.fillRect(0, 0, w, h); speck(g, w, h, 500, ['#fff', '#8fd8d0'], .1, 5, Rr);
      g.fillStyle = '#ff9f8a'; g.fillRect(0, Y(6.9), w, 26); g.fillStyle = '#fff0d0'; g.fillRect(0, Y(6.9) - 4, w, 4); g.fillRect(0, Y(6.9) + 26, w, 4); g.strokeStyle = '#fff0d0'; g.lineWidth = 3; for (let i = 0; i < 52; i++) { g.beginPath(); g.arc(i * 20 + 10, Y(6.9) + 23, 8, PI, 0); g.stroke(); }
      g.fillStyle = '#2fa0a4'; g.fillRect(0, Y(.9), w, h); g.fillStyle = '#e8c56a'; g.fillRect(0, Y(.9) - 4, w, 4);
      g.strokeStyle = 'rgba(47,160,164,.35)'; g.lineWidth = 5; g.lineCap = 'round'; for (let i = 0; i < 9; i++) { const x = 392 + i * 30 + Rr() * 10; g.beginPath(); g.moveTo(x, Y(.9)); g.bezierCurveTo(x - 20, Y(2.2), x + 26, Y(3.4), x + (Rr() - .5) * 40, Y(4.2 + Rr() * 1.6)); g.stroke(); }
      const arch = (cx, ww, top, fill) => { g.fillStyle = fill; g.beginPath(); g.moveTo(cx - ww / 2, h); g.lineTo(cx - ww / 2, top + ww / 2); g.arc(cx, top + ww / 2, ww / 2, PI, 0); g.lineTo(cx + ww / 2, h); g.fill(); };
      for (const [u, col] of [[.2727, '#ffe9b0'], [.7273, '#8fd0ff']]) { const cx = u * w; arch(cx, 250, Y(4.75), '#d87a68'); arch(cx, 228, Y(4.52), '#fff0d0'); const dg = g.createLinearGradient(0, Y(4.3), 0, h); dg.addColorStop(0, col); dg.addColorStop(1, '#ffffff'); arch(cx, 206, Y(4.3), dg); } });
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(RF, RF, HW, 20, 1, true, TH(180 + (180 - A0)), (180 - A0) * 2 * PI / 180), lam({ map: wallT, side: THREE.BackSide })); wall.position.y = HW / 2; scene.add(wall);
    const DW = 205, DE = 155;   /* the door back to the river, the door on to the tunnel */

    /* the reef. Its far wall is painted: open turquoise water, far reefs, sunlight */
    const backT = tex(2048, 512, (g, w, h) => { const Rr = rng(65), gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#b8fff4'); gr.addColorStop(.22, '#4fd8d0'); gr.addColorStop(.7, '#1f9ab0'); gr.addColorStop(1, '#147088'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 26; i++) { const x = Rr() * w, ww = 20 + Rr() * 60, lg = g.createLinearGradient(0, 0, 0, h * .9); lg.addColorStop(0, 'rgba(255,255,240,.3)'); lg.addColorStop(1, 'rgba(255,255,240,0)'); g.fillStyle = lg; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + ww, 0); g.lineTo(x + ww + 90, h * .9); g.lineTo(x + 50, h * .9); g.fill(); }
      for (let L = 0; L < 3; L++) { g.fillStyle = ['rgba(30,120,140,.5)', 'rgba(24,104,128,.7)', 'rgba(18,88,112,.9)'][L]; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 16) g.lineTo(x, h - 60 - L * 14 - Math.abs(Math.sin(x * (.011 + L * .004) + L * 2)) * (90 - L * 22) - Math.sin(x * .05 + L) * 9); g.lineTo(w, h); g.fill(); }
      for (let i = 0; i < 60; i++) { const x = Rr() * w, y = h - 40 - Rr() * 90; g.fillStyle = CORAL[i % 10]; g.globalAlpha = .28; g.beginPath(); g.ellipse(x, y, 10 + Rr() * 22, 8 + Rr() * 14, 0, 0, 7); g.fill(); } g.globalAlpha = 1;
      g.fillStyle = 'rgba(255,255,255,.25)'; for (let i = 0; i < 70; i++) { const x = Rr() * w, y = 60 + Rr() * 300; g.beginPath(); g.ellipse(x, y, 5, 2, 0, 0, 7); g.fill(); } });
    const arcLen = A0 * 2 * PI / 180 + .2, back = new THREE.Mesh(new THREE.CylinderGeometry(RB, RB, HW, 48, 1, true, TH(A0) - .1, arcLen), bas({ map: backT, side: THREE.BackSide })); back.position.y = HW / 2; scene.add(back);
    /* the reef bed: sand by the glass, rising in ledges of rock */
    const prof = [[RF + .05, .5], [8.2, .62], [9.4, .8], [10.3, 1.5], [11.2, 1.75], [12.0, 2.7], [13.0, 3.1], [13.6, 4.4], [RB, 4.8]].map(p => new THREE.Vector2(p[0], p[1]));
    const bedG = new THREE.LatheGeometry(prof, 44, TH(A0) - .1, arcLen), bp = bedG.attributes.position, bc = [];
    for (let i = 0; i < bp.count; i++) { const x = bp.getX(i), z = bp.getZ(i), r = Math.hypot(x, z), a = Math.atan2(x, z), k = 1 + Math.sin(a * 9) * .035 + Math.sin(a * 23 + r) * .02, y = bp.getY(i) + (r > 9 ? Math.sin(a * 13 + r * 2) * .28 + Math.sin(a * 31) * .12 : 0); bp.setXYZ(i, x * (r > 8 && r < RB - .1 ? k : 1), y, z * (r > 8 && r < RB - .1 ? k : 1));
      _c0.set(r < 9.5 ? '#f0e2b4' : r < 11.4 ? '#c8b89a' : '#7a7498').lerp(_c1.set(r < 9.5 ? '#e4d09a' : '#5a6488'), (Math.sin(a * 17 + r * 3) + 1) / 2 * .6); bc.push(_c0.r, _c0.g, _c0.b); }
    bedG.setAttribute('color', new THREE.Float32BufferAttribute(bc, 3)); bedG.computeVertexNormals();
    const bedM = new THREE.Mesh(bedG, vLam({ side: THREE.DoubleSide })); scene.add(bedM);
    const caus2 = causticTex([14, 3]), cb = new THREE.Mesh(bedG, bas({ map: caus2, transparent: true, opacity: .24, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); cb.position.y = .04; scene.add(cb);
    const bedY = r => { for (let i = 1; i < prof.length; i++) if (r <= prof[i].x) return lerp(prof[i - 1].y, prof[i].y, (r - prof[i - 1].x) / (prof[i].x - prof[i - 1].x)); return 4.8; };
    const cut = (kind, i, w, h, r, d, lean) => { const [x, z] = pol(r, d), y = bedY(r); bs.add(new THREE.PlaneGeometry(w, h, 1, 3), '#ffffff', x, y + h / 2 - .08, z, { ry: faceIn(d) + (lean || 0), uv: RS[kind](i) }); };
    /* three tiers round the arc, each slot a different coral, so nothing repeats side by side */
    let ci = 0;
    for (let i = 0; i < 9; i++) { const d = -A0 + 10 + i * (2 * A0 - 20) / 8 + rr(-5, 5), r = rr(12.6, 13.5), y = bedY(r) - .5, h = rr(3.2, 5.4);   /* the back: rock spires crowned with pillars and big fans */
      reefRock(b, R2, ...[pol(r, d)[0], y, pol(r, d)[1]], rr(1.6, 2.3), h, i % 2 ? '#4a5a80' : '#5a5288'); reefRock(b, R2, pol(r - .8, d + 5)[0], y, pol(r - .8, d + 5)[1], rr(1.0, 1.5), h * .6, '#52608a');
      const [px, pz] = pol(r - .5, d - 3); (i % 2 ? pillarCoral : branchCoral)(b, R2, px, y + h * .58, pz, 1.7, CORAL[(i * 3) % 10]); cut('fan', i % 4, 3.2, 3.2, r - 1.5, d + 6, rr(-.3, .3)); cut('kelp', i % 4, 1.5, 6.5, r - .2, d - 9); }
    for (let i = 0; i < 15; i++) { const d = -A0 + 7 + i * (2 * A0 - 14) / 14 + rr(-3, 3), r = rr(10.4, 11.6), y = bedY(r), [x, z] = pol(r, d), col = CORAL[(i * 7 + 2) % 10];   /* the middle ledge */
      if (i % 3 === 0) reefRock(b, R2, x, y - .3, z, rr(.9, 1.3), rr(1.0, 1.6), '#5a6890');
      CORALS[ci++ % CORALS.length](b, R2, x, y + (i % 3 === 0 ? .5 : -.05), z, rr(1.1, 1.6), col); cut(i % 2 ? 'soft' : 'fan', (i * 3) % 4, 2.2, 2.2, r + .7, d + 4, rr(-.4, .4)); if (i % 4 === 1) cut('soft', (i + 1) % 4, 2.4, 2.4, r - .6, d - 5); }
    for (let i = 0; i < 22; i++) { const d = -A0 + 5 + i * (2 * A0 - 10) / 21 + rr(-2, 2), r = rr(8.0, 9.5), y = bedY(r), [x, z] = pol(r, d), col = CORAL[(i * 3 + 5) % 10];   /* the front, by the glass: small bright things */
      CORALS[(ci++ + 3) % CORALS.length](b, R2, x, y - .04, z, rr(.6, .95), col); if (i % 2) cut('grass', i % 2, 1.5, 1.5, r + .5, d + 3.5, rr(-.5, .5)); if (i % 3 === 0) { const [sx, sz] = pol(rr(7.6, 8.4), d + 5); starfish(b, R2, sx, bedY(7.9), sz, rr(.8, 1.2), CORAL[(i + 1) % 8]); }
      if (i % 5 === 2) { const [qx, qz] = pol(r + .2, d - 4); reefRock(b, R2, qx, y - .2, qz, .5, .6, '#8a84a0'); } }
    /* sunlight: slanting shafts, and bubbles rising in three places */
    const sh = new Batch(); for (let i = 0; i < 9; i++) { const d = -A0 + 14 + i * (2 * A0 - 28) / 8, r = rr(9.4, 12), [x, z] = pol(r, d); sh.add(new THREE.PlaneGeometry(rr(1.6, 2.8), HW), '#f4fff0', x, HW / 2, z, { ry: faceIn(d), rz: rr(.1, .28) }); }
    const shafts = sh.mesh(bas({ map: shaftT(), vertexColors: true, transparent: true, opacity: .2, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), scene); shafts.renderOrder = 3;
    const bubG = new THREE.BufferGeometry(), bpz = []; for (let i = 0; i < 60; i++) { const [x, z] = pol(rr(8.4, 11), [-80, 5, 75][i % 3] + rr(-3, 3)); bpz.push(x, rr(1, HW), z); } bubG.setAttribute('position', new THREE.Float32BufferAttribute(bpz, 3));
    scene.add(new THREE.Points(bubG, new THREE.PointsMaterial({ color: '#f0ffff', size: .11, transparent: true, opacity: .8, depthWrite: false })));
    const shoal = Shoal(scene, { cols: 6, rows: 5, cap: 80, hero: 11, gop: .3, gcol: '#eaffff' });
    /* the glass, its coral-stone kerb and a rail of light */
    const gA = [TH(A0), A0 * 2 * PI / 180];
    b.add(new THREE.CylinderGeometry(RF + .12, RF + .12, .55, 56, 1, true, gA[0], gA[1]), ['#d87a68', '#f4a890'], 0, .275, 0); bd.add(new THREE.CylinderGeometry(RF - .12, RF - .12, .55, 56, 1, true, gA[0], gA[1]), ['#d87a68', '#f4a890'], 0, .275, 0);
    bd.add(new THREE.RingGeometry(RF - .12, RF + .12, 56, 1, gA[0] - PI / 2, gA[1]), '#ffc8b0', 0, .55, 0, { rx: -PI / 2 });
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(RF, RF, HW - .55, 56, 1, true, gA[0], gA[1]), new THREE.MeshPhongMaterial({ color: '#e8ffff', transparent: true, opacity: .07, shininess: 140, depthWrite: false, side: THREE.BackSide })); glass.position.y = (HW + .55) / 2; glass.renderOrder = 6; scene.add(glass);
    const stk = streakT().clone(); stk.needsUpdate = true; stk.wrapS = THREE.RepeatWrapping; stk.repeat.set(4, 1);
    const streak = new THREE.Mesh(new THREE.CylinderGeometry(RF - .02, RF - .02, HW - .55, 56, 1, true, gA[0], gA[1]), bas({ map: stk, transparent: true, opacity: .1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide, fog: false })); streak.position.y = (HW + .55) / 2; streak.renderOrder = 7; scene.add(streak);
    const tap = new THREE.Mesh(new THREE.CylinderGeometry(RF + .3, RF + .3, HW, 24, 1, true, gA[0], gA[1]), bas({ visible: false, side: THREE.DoubleSide })); tap.position.y = HW / 2; tap.visible = false; scene.add(tap); tap.updateMatrixWorld(true);
    /* signs: over each door, and the name of the room between them */
    for (const [d, l1, l2, bg] of [[DW, 'River & Pond', 'back up the river', '#4f7f4a'], [DE, 'The Ocean Tunnel', 'walk under the sea', '#1f4f8a']]) { const [x, z] = pol(RF - .2, d); sg.add([l1, l2], 3.0, x, 5.55, z, { ry: faceIn(d), bg, pw: 448, ph: 128 }); }
    const mainSign = sg.add(['Coral Cove', ''], 3.0, 0, 2.7, RF - .15, { ry: PI, bg: '#e8705a', pw: 448, ph: 128 });
    for (const d of [180 - 12.5, 180 + 12.5]) { const [x, z] = pol(RF - .9, d); pot(b, bd, x, z, 1.0, 'fern'); }
    b.mesh(vLam({}), scene); bd.mesh(vLam({ side: THREE.DoubleSide }), scene); bs.mesh(sway(bas({ map: reefSheet(), alphaTest: .5, side: THREE.DoubleSide, vertexColors: true }), uT, .016), scene); sg.mesh(scene, false); void bu;

    const reef = ofWater(['reef']); let key = null, stops = [];
    /* a loop inside the reef, measured round the arc: d = compass degrees of its middle, r its distance out, ext its half-length along the glass */
    const arcLoop = (d, r, y, ext, rz, sp, bob) => (t, o) => { const a = t * sp, dd = (d + Math.cos(a) * ext / r * 57.3) * PI / 180, r1 = r + Math.sin(a) * rz; o.x = r1 * Math.sin(dd); o.z = -r1 * Math.cos(dd); o.y = y + Math.sin(a * 1.7 + d) * (bob || .15); };
    function refresh() {
      const k = X.save.museum.join(); if (k === key) return; key = k; const Rr = rng(131), r2 = (a, c) => a + Rr() * (c - a);
      const gh = reef.filter(f => !has(f.id)).sort((a, c) => hashS(a.id) - hashS(c.id)).slice(0, 8), list = [];
      for (const f of reef.filter(f => has(f.id)).concat(gh)) { const on = has(f.id), big = f.size[1] > 150, len = big ? clamp(f.size[1] / 95, 2.6, 4.6) : showLen(f, 2.3, .95, 2.5);
        list.push(big ? { f, on, len, pin: true, fast: .4, p: arcLoop(r2(-30, 30), 11.6, r2(5.2, 6.6), r2(9, 12), 1.0, r2(.07, .1) * (Rr() < .5 ? -1 : 1), .3) }
          : { f, on, len, p: arcLoop(r2(-104, 104), r2(8.3 + len * .25, 11.2), r2(1.5 + len * .2, 6.4), r2(2.2, 4.2) + len * .5, r2(.3, .9), r2(.12, .24) / Math.max(.8, len * .7) * (Rr() < .5 ? -1 : 1)) }); }
      /* a little school of whichever small reef fish we have, streaming right round the arc and back */
      const small = list.find(s => s.on && s.f.size[1] <= 26 && ['round', 'darter', 'sunfish', 'trout'].includes(s.f.art.body));
      if (small) for (let i = 0; i < 26; i++) { const oy = r2(-.5, .5), orr = r2(-.5, .5), t0 = i * .35 + r2(0, .3); list.push({ f: small.f, on: true, dup: small, len: small.len * .8, t0, wf: 9, p: arcLoop(0, 9.6 + orr, 4.3 + oy, 17, .9, .11, .5) }); }
      shoal.set(list); mainSign.set(['Coral Cove', countLine(reef)]);
      stops = [{ tk: shoal, tap, title: 'Coral Cove', things: things(reef), objs: shoal.objs, spin: .05, near: lookZone,
        cam: { tx: 0, ty: 3.5, tz: 0, yaw: 0, pitch: .05, d: 5.6, dp: 6.2, fd: 4.6, fdp: 6 }, line: stopLine(reef, 'the reef') }];
    }
    /* "Look" shows anywhere along the glass (the viewer asks for one spot; this one moves with you) */
    const inZone = () => { const r = Math.hypot(G.px, G.pz), d = Math.atan2(G.px, -G.pz) * 180 / PI; return r > 4.7 && Math.abs(d) < A0 - 8; };
    const lookZone = { get x() { return inZone() ? G.px : 1e6; }, get z() { return G.pz; }, r: 1 };
    const q = { yaw: PI }, S = d => { const [x, z] = pol(5.3, d); return { x, z, ry: Math.atan2(x, z) }; };
    return {
      scene, colliders, faded: true, refresh, shoal,
      bounds: { x0: -RF, x1: RF, z0: -RF, z1: RF },
      spawn: S(236), spawns: { river: S(236), tunnel: S(124) },
      doors: [{ x: pol(6.0, DW)[0], z: pol(6.0, DW)[1], r: 1.5, to: 'museum:river', at: 'coral', label: 'River & Pond' }, { x: pol(6.0, DE)[0], z: pol(6.0, DE)[1], r: 1.5, to: 'museum:tunnel', at: 'coral', label: 'Ocean Tunnel' }],
      /* the camera hangs over the middle and looks out past you, so the reef is always right in front of you */
      look: { yaw: .55, zoomOut: 2 },
      cam(port) { const r = Math.hypot(G.px, G.pz) || 1, ux = G.px / r, uz = G.pz / r; q.yaw = Math.atan2(-ux, -uz); const rt = r + (port ? 2.2 : 1.6); q.tx = ux * rt; q.tz = uz * rt; q.ty = port ? 3.5 : 2.9; q.pitch = port ? .13 : .17; q.d = port ? 15.5 : 11.4; return q; },
      stops() { return stops; },
      onEnter() { refresh(); lens(54, 74, true); }, onLeave() { lensOff(); },
      update(dt, t) { pump(); lens(54, 74); uT.value = t; shoal.update(t); caus.offset.set(t * .012, t * .017); caus2.offset.set(t * .01, t * .014); shafts.material.opacity = .17 + Math.sin(t * .6) * .04;
        const p = bubG.attributes.position; for (let j = 0; j < p.count; j++) { let y = p.getY(j) + dt * (.7 + (j % 5) * .15); if (y > HW) y = 1; p.setY(j, y); } p.needsUpdate = true; }
    };
  }

  /* =====================================================================================================
     4 · THE OCEAN TUNNEL: a glass tube on the seabed. The sea on your left, the pier on your right, open water overhead
     ===================================================================================================== */
  function buildTunnel() {
    const scene = new THREE.Scene(); scene.background = new THREE.Color('#0b4f8c'); scene.fog = new THREE.FogExp2('#0f62a4', .02);
    const R = 4.2, Z0 = 15, Z1 = -21, LEN = Z0 - Z1, ZC = (Z0 + Z1) / 2;
    scene.add(new THREE.HemisphereLight('#d8f4ff', '#2a5f8a', 2.6)); const sun = new THREE.DirectionalLight('#f0ffff', 1.6); sun.position.set(-3, 20, 6); scene.add(sun);
    const b = new Batch(), bu = new Batch(), bs = new Batch(), sg = new Signs(1024, 256), uT = { value: 0 }, R2 = rng(91), rr = (a, c) => a + R2() * (c - a);

    /* the walkway: planks down the middle, dark glass either side with a line of light */
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(4.6, LEN), lam({ map: woodT('2x14') })); fl.rotation.x = -PI / 2; fl.position.set(0, 0, ZC); scene.add(fl);
    for (const s of [-1, 1]) { b.add(new THREE.PlaneGeometry(1.9, LEN), '#1f4f6a', s * 3.25, .0, ZC, { rx: -PI / 2 }); b.box(.3, .5, LEN, ['#b8d4dc', '#eef8fa'], s * (R - .12), .25, ZC); bu.box(.08, .06, LEN, '#9ff0ff', s * 2.36, .03, ZC); }
    const caus = causticTex([2, 12]), cw = new THREE.Mesh(new THREE.PlaneGeometry(8.2, LEN), bas({ map: caus, transparent: true, opacity: .2, blending: THREE.AdditiveBlending, depthWrite: false })); cw.rotation.x = -PI / 2; cw.position.set(0, .04, ZC); scene.add(cw);
    for (let z = Z0 - 3; z > Z1; z -= 4.5) { b.add(new THREE.TorusGeometry(R, .11, 5, 22, PI), ['#c8e0e8', '#f4fcff'], 0, 0, z); for (const s of [-1, 1]) bu.sph(.12, '#c8f8ff', s * (R - .42), .56, z, null, 6, 4); }
    /* the far end: the way on to the Deep, glowing */
    b.add(new THREE.CircleGeometry(R, 22, 0, PI), '#16365c', 0, 0, Z1 + .02); bu.add(new THREE.CircleGeometry(1.45, 14, 0, PI), '#8ad0ff', 0, 1.6, Z1 + .06, { s: [1, 1.25, 1] }); bu.plane(2.9, 1.6, '#8ad0ff', 0, .8, Z1 + .06);
    sg.add(['The Deep & Sea Cave', 'down into the dark'], 3.2, 0, 3.72, Z1 + .1, { bg: '#1c2f6a', pw: 448, ph: 128 });
    glow(scene, 0, 2, Z1 + .5, '#8ad0ff', 8, .5);

    /* outside: a sloping seabed, sunlight, rocks, a kelp forest on the sea side, the pier's legs on the other */
    const sandT = tex(256, 256, (g, w, h) => { const Rr = rng(93); g.fillStyle = '#8fbfcc'; g.fillRect(0, 0, w, h); speck(g, w, h, 700, ['#c8ecf0', '#6f9fb0', '#a8d4dc'], .5, 2, Rr); g.strokeStyle = 'rgba(60,110,130,.25)'; g.lineWidth = 3; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(0, i * 30 + 8); g.bezierCurveTo(80, i * 30 - 6, 170, i * 30 + 22, 256, i * 30 + 8); g.stroke(); } }, [18, 12]);
    const sand = new THREE.Mesh(new THREE.PlaneGeometry(130, 90), lam({ map: sandT })); sand.rotation.x = -PI / 2; sand.position.set(0, -.25, ZC - 10); scene.add(sand);
    const caus2 = causticTex([16, 11]), c2 = new THREE.Mesh(new THREE.PlaneGeometry(130, 90), bas({ map: caus2, transparent: true, opacity: .32, blending: THREE.AdditiveBlending, depthWrite: false })); c2.rotation.x = -PI / 2; c2.position.set(0, -.2, ZC - 10); scene.add(c2);
    const skyT = tex(8, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#9fe4ff'); gr.addColorStop(.25, '#3f9ad8'); gr.addColorStop(.6, '#145a9c'); gr.addColorStop(1, '#0b3f78'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(70, 20, 10, 0, TAU, 0, PI * .55), bas({ map: skyT, side: THREE.BackSide, fog: false, depthWrite: false })); sky.position.set(0, -4, ZC); sky.renderOrder = -1; scene.add(sky);
    glow(scene, -4, 34, ZC - 6, '#dff8ff', 80, .5);
    const sh = new Batch(); for (const s of [[-9, 6, 1.4], [-5, -6, 1.8], [7, -2, 1.5], [11, 8, 1.3], [-13, -14, 2], [4, -17, 2.2], [-7, 12, 1.2], [9, -15, 1.8], [0, -26, 2.4], [-16, 2, 2]]) for (const ry of [0, 1.2]) sh.add(new THREE.PlaneGeometry(s[2] * 3, 26), '#e8fbff', s[0], 12.6, s[1], { ry, rz: .17 });
    const shafts = sh.mesh(bas({ map: shaftT(), vertexColors: true, transparent: true, opacity: .13, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), scene); shafts.renderOrder = 3;
    reefSheet();
    for (let i = 0; i < 34; i++) { const side = i % 2 ? 1 : -1, x = side * rr(5.4, 17), z = rr(Z1 - 6, Z0 - 1), k = i % 4;
      if (k === 0) b.add(new THREE.DodecahedronGeometry(rr(.7, 2), 0), ['#3f6f8c', '#7fb0c4'], x, .2, z, { s: [1, rr(.5, 1.1), 1], ry: i });
      else if (k === 1) brainCoral(b, R2, x, -.2, z, rr(.5, .9), mixHex(CORAL[i % 10], '#5f9fc0', .35));
      else if (k === 2) (i % 3 ? pillarCoral : tubeSponge)(b, R2, x, -.2, z, rr(.9, 1.4), mixHex(CORAL[i % 10], '#5f9fc0', .35));
      else { const w = rr(2, 3); bs.add(new THREE.PlaneGeometry(w, w, 1, 2), '#b8d8f0', x, w / 2 - .25, z, { ry: -side * PI / 2 + rr(-.5, .5), uv: RS.fan(i % 4) }); } }
    for (let i = 0; i < 26; i++) { const x = -rr(6.8, 19), z = rr(Z1 - 8, Z0), h = rr(6, 11.5), ry = rr(0, 3); for (const t of [0, PI / 2]) bs.add(new THREE.PlaneGeometry(h * .24, h, 1, 6), i % 3 ? '#c8e8d0' : '#a8d8c0', x, h / 2 - .25, z, { ry: ry + t, uv: RS.kelp(i % 4) }); }
    for (let i = 0; i < 7; i++) { const x = rr(8.6, 10.5) + (i % 2) * 4.5, z = Z0 - 5 - i * 5.2 + rr(-1, 1); b.cyl(.32, .4, 22, ['#6a5a48', '#a08a6a'], x, 10.7, z, 8, { rz: (i % 2 ? .02 : -.03) }); b.cyl(.48, .48, .5, '#9aaa9a', x, 1.4 + (i % 3) * .6, z, 8); b.cyl(.45, .45, .3, '#b0bca8', x, 3.6 + (i % 2), z, 8);
      for (let k = 0; k < 5; k++) b.sph(.12, ['#d8d0b8', '#fff8e8'], x + Math.cos(k * 2.3) * .38, .8 + k * .55, z + Math.sin(k * 2.3) * .38, null, 5, 3); }
    b.at(11.5, 0, -6, .5); b.cyl(.09, .09, 2.6, '#5a6a78', 0, 1.1, 0, 6, { rz: .5 }); b.add(new THREE.TorusGeometry(.8, .1, 5, 12, PI), '#5a6a78', -.62, .1, 0, { rz: PI + .5 }); b.add(new THREE.TorusGeometry(.26, .07, 5, 10), '#5a6a78', .68, 2.3, 0, { rz: .5 }); b.at();
    const shoal = Shoal(scene, { cols: 8, rows: 8, cap: 150, hero: 5, gop: .26, gcol: '#cfeeff', tint: '#d8ecf8' });
    /* the glass */
    const arch = new THREE.CylinderGeometry(R, R, LEN, 28, 1, true, PI / 2, PI); arch.rotateX(PI / 2);
    const glass = new THREE.Mesh(arch, new THREE.MeshPhongMaterial({ color: '#dff8ff', transparent: true, opacity: .06, shininess: 160, specular: '#ffffff', depthWrite: false, side: THREE.BackSide })); glass.position.set(0, 0, ZC); glass.renderOrder = 6; scene.add(glass);
    const st = streakT().clone(); st.needsUpdate = true; st.wrapS = st.wrapT = THREE.RepeatWrapping; st.repeat.set(1, 5);
    const streak = new THREE.Mesh(arch, bas({ map: st, transparent: true, opacity: .09, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide, fog: false })); streak.position.set(0, 0, ZC); streak.scale.set(.995, .995, 1); streak.renderOrder = 7; scene.add(streak);
    /* three little lecterns: where to stand and look */
    const SPOT = [['sea', -2.25, 8, 'The Sea', 'on your left'], ['pier', 2.25, 0, 'Under the Pier', 'on your right'], ['open', -2.25, -8, 'The Open Sea', 'overhead']];
    const lect = SPOT.map(([w, x, z, n]) => sg.add([n, ''], 1.5, x * 1.3, .66, z, { rx: -.95, bg: '#1f4f8a', pw: 320, ph: 112 }));
    const taps = [tapBox(scene, .3, 5, LEN, -R - .4, 2.5, ZC), tapBox(scene, .3, 5, LEN, R + .4, 2.5, ZC), tapBox(scene, 6, .3, LEN, 0, R + .6, ZC)];
    b.mesh(vLam({}), scene); bu.mesh(vBas({ fog: false }), scene); bs.mesh(sway(bas({ map: reefSheet(), alphaTest: .5, side: THREE.DoubleSide, vertexColors: true }), uT, .02), scene); sg.mesh(scene, false);

    const ZONE = { sea: ofWater(['sea']), pier: ofWater(['pier']), open: ofWater(['open']) }; let key = null, stops = [];
    function refresh() {
      const k = X.save.museum.join(); if (k === key) return; key = k; const Rr = rng(151), r2 = (a, c) => a + Rr() * (c - a), list = []; let gi = 0;
      for (const w of ['sea', 'pier', 'open']) { const all = ZONE[w], side = w === 'sea' ? -1 : 1, gh = all.filter(f => !has(f.id)).sort((a, c) => f2(c) - f2(a)).slice(0, 5);
        for (const f of all.filter(f => has(f.id)).concat(gh)) { const on = has(f.id), j = X.save.journal[f.id], cm = Math.max(f.size[1] * .8, j && j.best || 0), len = clamp(cm / 45 * .95, .95, 10), giant = len >= 3.4, flat = f.art.body === 'ray' || f.art.body === 'flat'; let p;
          if (f.id === 'ocean_sunfish') p = loop([-9.2, 3.7, 4], 2.8, 1.0, .09, .25);
          else if (giant) { const n = gi++, over = w === 'open' || n % 3 === 2, zc = 9 - (n * 7.3) % 30, sp = r2(.05, .075) * (n % 2 ? 1 : -1) * (len > 7 ? .7 : 1);   /* the giants keep long slow courses beside and right over the glass */
            p = over ? loop([r2(-1.5, 1.5), r2(6.2, 8.6) + len * .12, zc], r2(3, 5), r2(11, 15), sp, .35) : loop([side * (R + 2.2 + len * .28 + r2(0, 2.5)), r2(2.6, 5.6), zc], r2(1.2, 2.6), r2(10, 15), sp, .4); }
          else if (w === 'open') p = loop([r2(-6, 6), r2(5.6, 9.5), r2(Z1 + 6, Z0 - 6)], r2(2.5, 6), r2(3, 7), r2(.07, .14) * (Rr() < .5 ? -1 : 1), .3);
          else p = loop([side * (R + 1.5 + r2(1.2, 6.5)), flat ? r2(.5, 1.6) : r2(1.1, 6.2), r2(Z1 + 5, Z0 - 4)], r2(1.0, 2.6), r2(2.5, 6.5), r2(.08, .17) / Math.max(.8, len * .6) * (Rr() < .5 ? -1 : 1), flat ? .08 : .25);
          list.push({ f, on, len, pin: giant, fast: giant ? .35 : .7, p }); } }
      /* two ribbons of small silver fish, streaming over the glass */
      /* (only once a small fish has been given: eighty faint ghost shapes overhead read as a speckle of dots on a phone, not as fish) */
      const small = list.find(s => s.on && !s.pin && s.f.size[1] <= 40 && ['darter', 'trout'].includes(s.f.art.body));
      if (small) for (let i = 0; i < 80; i++) { const sc = i % 2, zc = sc ? -11 : 5, oy = r2(-.45, .45), oz = r2(-.6, .6), t0 = (i >> 1) * .42 + r2(0, .3), dir = sc ? -1 : 1;
        list.push({ f: small.f, on: small.on, dup: small, len: .8, t0, wf: 10, p: (t, o) => { const a = t * .16 * dir; o.x = Math.cos(a) * 7.2; o.z = zc + oz + Math.sin(a) * 4.4; o.y = 6.1 + oy + Math.sin(a * 2 + 1) * 1.1 + Math.cos(a) * .9; } }); }
      shoal.set(list);
      const cams = { sea: { tx: -12, ty: 3.6, tz: 4, yaw: PI / 2, pitch: .05, d: 7.4, dp: 7.6, fd: 6, fdp: 8 }, pier: { tx: 12, ty: 3.6, tz: -2, yaw: -PI / 2, pitch: .05, d: 7.4, dp: 7.6, fd: 6, fdp: 8 }, open: { tx: 0, ty: 7.6, tz: -8, yaw: 0, pitch: .05, d: 16, dp: 19, fd: 9, fdp: 12 } };
      stops = SPOT.map(([w, x, z, n], i) => { lect[i].set([n, countLine(ZONE[w])]); return { tk: shoal, tap: taps[i], title: n, things: things(ZONE[w]), objs: () => shoal.objs().filter(o => X.BYID[o.id].water === w), near: { x, z: z + .9, r: 1.7 }, cam: cams[w], line: stopLine(ZONE[w], w === 'pier' ? 'under the pier' : 'the ' + WATERS()[w]) }; });
    }
    const f2 = f => f.size[1];
    const q = { yaw: 0 };
    return {
      scene, colliders: [], faded: true, refresh, shoal,
      bounds: { x0: -2.75, x1: 2.75, z0: Z1 + .8, z1: Z0 - .8 },
      spawn: { x: 0, z: Z0 - 4, ry: PI }, spawns: { coral: { x: 0, z: Z0 - 4, ry: PI }, deep: { x: 0, z: Z1 + 4, ry: 0 } },
      doors: [{ x: 0, z: Z0 - 1.2, r: 1.6, to: 'museum:coral', at: 'tunnel', label: 'Coral Cove' }, { x: 0, z: Z1 + 1.2, r: 1.6, to: 'museum:deep', at: 'tunnel', label: 'The Deep' }],
      /* a low camera behind you, looking along the tube and up through the glass */
      cam(port) { q.yaw = 0; q.tx = G.px * .45; q.tz = G.pz - (port ? 4.2 : 5); q.ty = port ? 4.5 : 3.5; q.pitch = port ? -.2 : -.13; q.d = port ? 11.8 : 11.6; return q; },
      stops() { return stops; },
      onEnter() { refresh(); lens(62, 86, true); }, onLeave() { lensOff(); },
      update(dt, t) { pump(); lens(62, 86); uT.value = t; shoal.update(t); caus.offset.set(t * .01, t * .02); caus2.offset.set(t * .006, t * .004); shafts.material.opacity = .11 + Math.sin(t * .5) * .03; }
    };
  }

  /* ===================================================================================================== */
  const built = {};
  function room(id, def, build) { X.addRoom(id, Object.assign({ place: 'museum', status: 'in the Museum', out: () => X.Wd.SPOTS.museum.door, build: () => (built[id] = build()), canFree: true, onFree: () => { built[id] = null; } }, def)); }
  window.NNMuseum = {
    built,
    init(x) {
      X = x; G = X.G; if (!window.THREE || !X.addRoom) return;
      room('museum', { area: 'museum' }, buildRotunda);
      room('museum:river', { area: 'museum:river' }, buildRiver);
      room('museum:coral', { area: 'museum:coral' }, buildCoral);
      room('museum:tunnel', { area: 'museum:tunnel' }, buildTunnel);
      X.on('museum', () => { for (const id in built) if (built[id] && built[id].refresh && G.interior === built[id]) try { built[id].refresh(); } catch (e) { console.error(e); } });
    }
  };
})();
