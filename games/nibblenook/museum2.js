'use strict';
/* ============ Nibble Nook · the museum: the deep and sea cave, shells and treasures, hall of records, bug house ============
   Four registered rooms of Odalie's grand museum (BUILD_API.md, "Rooms"). Exposes window.NNMuseum2.
     museum:deep     The Deep & Sea Cave: the one dark room. A big tank with a toy lighthouse, and the cave pool in the floor.
     museum:shells   Shells & Treasures: portholes of sea creatures, shells on velvet, treasure niches, the touch pool.
     museum:records  Hall of Records: the gilded wall of golden fish, record mounts, the biggest catch against a ruler, cups and medals.
     museum:bugs     The Bug House: a glasshouse where donated bugs are alive, and specimen cases on the brick wall.
   Kept cheap for phones: every room is a handful of merged, vertex-coloured meshes (Bag), painted sheets for anything
   small (one draw each, repainted in place when the collection changes, so nothing is thrown away), flat creatures as
   one mesh of quads cut from an atlas (Flock), glows as point clouds, and a few real fish at a time (Hab).
   Each room has a fixed gallery camera: it looks at the back wall and slides along with you. */
(function () {
  let X, G;
  const PI = Math.PI, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
  const lam = o => new THREE.MeshLambertMaterial(o), bas = o => new THREE.MeshBasicMaterial(o);
  const FONT = '"Trebuchet MS", sans-serif';
  const rng = seed => { let s = (seed >>> 0) || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; };
  const S = () => X.save;
  const hasFish = id => S().museum.includes(id), hasFind = id => S().museumF.includes(id);
  const finds = kind => Object.values(X.FINDS).filter(f => f.kind === kind);

  /* ---------------- small building blocks ---------------- */
  function ctex(w, h, paint, rep) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / rep, 1 / rep); } return t;
  }
  function speck(g, n, cols, r0, r1, s, R) { for (let i = 0; i < n; i++) { g.fillStyle = cols[i % cols.length]; g.beginPath(); g.arc(R() * s, R() * s, r0 + R() * (r1 - r0), 0, 7); g.fill(); } }

  /* Bag: many small shapes merged into one mesh with a colour per corner. `baked` paints a soft light into the colours
     (for meshes drawn without lighting). A colour may be [low, high] or [low, high, 'z'] for a gradient along an axis. */
  const _o = new THREE.Object3D(), _c = new THREE.Color(), _a = new THREE.Color(), _b = new THREE.Color(), SUN = new THREE.Vector3(.3, .8, .52).normalize();
  function Bag(baked) { this.p = []; this.n = []; this.c = []; this.baked = baked; }
  Bag.prototype.add = function (geo, col, x, y, z, rx, ry, rz, sx, sy, sz) {
    _o.position.set(x || 0, y || 0, z || 0); _o.rotation.set(rx || 0, ry || 0, rz || 0);
    const s = sx == null ? 1 : sx; _o.scale.set(s, sy == null ? s : sy, sz == null ? s : sz); _o.updateMatrix();
    const g = geo.index ? geo.toNonIndexed() : geo; g.applyMatrix4(_o.matrix);
    const pa = g.attributes.position, na = g.attributes.normal, two = Array.isArray(col), ax = two && col[2] === 'z' ? 2 : two && col[2] === 'x' ? 0 : 1;
    let lo = 1e9, hi = -1e9; if (two) { _a.set(col[0]); _b.set(col[1]); for (let i = 0; i < pa.count; i++) { const v = pa.array[i * 3 + ax]; if (v < lo) lo = v; if (v > hi) hi = v; } } else _b.set(col);
    for (let i = 0; i < pa.count; i++) { const px = pa.array[i * 3], py = pa.array[i * 3 + 1], pz = pa.array[i * 3 + 2], nx = na.array[i * 3], ny = na.array[i * 3 + 1], nz = na.array[i * 3 + 2];
      this.p.push(px, py, pz); this.n.push(nx, ny, nz);
      if (two) _c.copy(_a).lerp(_b, (pa.array[i * 3 + ax] - lo) / (hi - lo || 1)); else _c.copy(_b);
      const k = this.baked ? .62 + .38 * Math.max(0, nx * SUN.x + ny * SUN.y + nz * SUN.z) : 1; this.c.push(_c.r * k, _c.g * k, _c.b * k); }
    return this;
  };
  Bag.prototype.box = function (w, h, d, col, x, y, z, ry, rx, rz) { return this.add(new THREE.BoxGeometry(w, h, d), col, x, y, z, rx || 0, ry || 0, rz || 0); };
  Bag.prototype.cyl = function (rt, rb, h, seg, col, x, y, z, rx, ry, rz, open) { return this.add(new THREE.CylinderGeometry(rt, rb, h, seg, 1, !!open), col, x, y, z, rx || 0, ry || 0, rz || 0); };
  Bag.prototype.ball = function (r, col, x, y, z, sx, sy, sz, det, ry) { return this.add(new THREE.IcosahedronGeometry(r, det == null ? 1 : det), col, x, y, z, 0, ry || 0, 0, sx == null ? 1 : sx, sy == null ? 1 : sy, sz == null ? 1 : sz); };
  Bag.prototype.mesh = function (mat) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    mat.vertexColors = true; this.p = this.n = this.c = null; return new THREE.Mesh(g, mat);
  };
  const addMat = () => bas({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });

  /* a flat wall or floor with holes cut in it; the texture repeats in world units */
  function slab(x0, x1, y0, y1, holes, mat) {
    const s = new THREE.Shape(); s.moveTo(x0, y0); s.lineTo(x1, y0); s.lineTo(x1, y1); s.lineTo(x0, y1); s.closePath();
    for (const q of holes || []) { const p = new THREE.Path(); if (q.r) p.absellipse(q.x, q.y, q.r, q.r2 || q.r, 0, PI * 2, true); else { p.moveTo(q.x0, q.y0); p.lineTo(q.x0, q.y1); p.lineTo(q.x1, q.y1); p.lineTo(q.x1, q.y0); p.closePath(); } s.holes.push(p); }
    return new THREE.Mesh(new THREE.ShapeGeometry(s, 28), mat);
  }
  /* the bare room: floor (running on toward the camera and fading out), back wall, two side walls, ceiling */
  function shell(scene, o) {
    const hw = o.W / 2, hd = o.D / 2, AP = 12;
    const fl = slab(-hw, hw, -hd - AP, hd, o.floorHoles, o.floor); fl.rotation.x = -PI / 2; scene.add(fl);
    if (o.back) { const bw = slab(-hw, hw, 0, o.H, o.backHoles, o.back); bw.position.z = -hd; scene.add(bw); }
    if (o.side) { const l = slab(-hd, hd + AP, 0, o.H, null, o.side); l.rotation.y = PI / 2; l.position.x = -hw; scene.add(l); const r = slab(-hd - AP, hd, 0, o.H, null, o.side); r.rotation.y = -PI / 2; r.position.x = hw; scene.add(r); }
    if (o.ceil) { const c = slab(-hw, hw, -hd, hd + AP, null, o.ceil); c.rotation.x = PI / 2; c.position.y = o.H; scene.add(c); }
    if (o.fade) { const t = ctex(4, 64, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, o.fade + '00'); gr.addColorStop(.75, o.fade); gr.addColorStop(1, o.fade); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
      const m = bas({ map: t, transparent: true, depthWrite: false });
      const f = new THREE.Mesh(new THREE.PlaneGeometry(o.W, AP), m); f.rotation.x = -PI / 2; f.position.set(0, .03, hd + AP / 2 + .6); f.renderOrder = 2; scene.add(f);
      if (o.side) for (const sd of [-1, 1]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(AP, o.H), m); const ga = w.geometry.attributes.uv; for (let i = 0; i < 4; i++) { const u = ga.getX(i); ga.setXY(i, .5, sd < 0 ? u : 1 - u); }   // fade along the wall, not up it
        w.rotation.y = -sd * PI / 2; w.position.set(sd * (hw - .03), o.H / 2, hd + AP / 2 + .6); w.renderOrder = 2; scene.add(w); }
      if (o.ceil) { const c = new THREE.Mesh(new THREE.PlaneGeometry(o.W, AP), m); c.rotation.x = PI / 2; c.rotation.z = PI; c.position.set(0, o.H - .03, hd + AP / 2 + .6); c.renderOrder = 2; scene.add(c); } }
  }
  /* a lit doorway in a side wall, with a hanging sign that says where it goes */
  function doorway(R, side, z, to, at, text, glow, wood) {
    const x = side * R.W / 2, s = -side, wd = wood || '#6a4528';
    for (const dz of [-1.2, 1.2]) R.L.box(.34, 3.3, .34, wd, x + s * .14, 1.65, z + dz);
    R.L.box(.4, .4, 2.9, wd, x + s * .14, 3.45, z); R.L.box(.3, .2, 2.3, '#e8c468', x + s * .2, 3.2, z);
    R.B.box(.06, 3.1, 2.06, glow || ['#fff0c4', '#f2c078'], x + s * .04, 1.55, z);
    { const gc = new THREE.Color((glow || ['#fff0c4'])[0]).multiplyScalar(.45).getStyle(); R.A.add(new THREE.PlaneGeometry(2.6, 2.4), s > 0 ? [gc, '#000000', 'x'] : ['#000000', gc, 'x'], x + s * 1.3, .04, z, -PI / 2, 0, 0); }
    const sg = NNActors.label(text, { h: .5, bg: '#f6e6b4', fg: '#4a3526', border: '#4a3526' }); sg.position.set(x + s * .7, 4.0, z); R.scene.add(sg);
    R.doors.push({ x: x + s * 1.1, z, r: 1.7, to, at, label: text.replace(/[◀▶]/g, '').trim() });
    return { x: x + s * 3, z, ry: s > 0 ? PI / 2 : -PI / 2 };   /* you arrive a step clear of the door, so the button does not at once offer the way back */
  }
  /* the gallery camera: looks at the back wall, slides along with you, and stands further back on an upright screen */
  function galCam(o) {
    return port => { const d = port ? o.dp : o.d, half = d * Math.tan(X.cam.fov * PI / 360) * (innerWidth / innerHeight), lim = Math.max(0, o.W / 2 - half * (o.edge || .78));
      return { yaw: 0, pitch: port ? o.pp : o.p, d, tx: clamp(G.px, -lim, lim), ty: port ? o.typ : o.ty, tz: o.tz + (G.pz - o.tz) * .3, ox: 0, oy: 0 }; };
  }

  /* painted sheets: one canvas, one draw. at(px, py) gives the world spot of a canvas pixel, for the viewer to aim at */
  function Sheet(scene, pw, ph, w, h, x, y, z, rx) {
    const cv = document.createElement('canvas'); cv.width = pw; cv.height = ph; cv._nnRoom = 1; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), bas({ map: tex, transparent: true, depthWrite: false })); mesh.position.set(x, y, z); mesh.rotation.x = rx || 0; mesh.renderOrder = 1; scene.add(mesh); mesh.updateMatrixWorld(true);
    return { cv, g: cv.getContext('2d'), tex, mesh, pw, ph, at(px, py, lift) { return mesh.localToWorld(new THREE.Vector3((px / pw - .5) * w, (.5 - py / ph) * h, lift || .05)); }, done() { tex.needsUpdate = true; } };
  }
  function fitText(g, s, x, y, maxW, px, wt) { let p = px; g.font = `${wt || 'bold'} ${p}px ${FONT}`; while (g.measureText(s).width > maxW && p > 8) { p -= 1; g.font = `${wt || 'bold'} ${p}px ${FONT}`; } g.fillText(s, x, y); }
  function plaque(g, cx, cy, w, h, t1, t2, o) {
    o = o || {}; const x = cx - w / 2, y = cy - h / 2, gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, o.c1 || '#f6dfa0'); gr.addColorStop(1, o.c2 || '#cfa046');
    g.save(); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = h * .18; g.shadowOffsetY = h * .06; g.fillStyle = gr; g.beginPath(); g.roundRect(x, y, w, h, h * .2); g.fill(); g.restore();
    g.strokeStyle = o.edge || '#5a3d1c'; g.lineWidth = Math.max(2, h * .05); g.beginPath(); g.roundRect(x, y, w, h, h * .2); g.stroke();
    g.fillStyle = o.fg || '#3e2a14'; g.textAlign = 'center'; g.textBaseline = 'middle';
    fitText(g, t1, cx, cy - (t2 ? h * .17 : 0) + 1, w * .9, t2 ? h * .38 : h * .5); if (t2) fitText(g, t2, cx, cy + h * .25, w * .9, h * .27, '600');
  }
  let tmpC = null;
  function shade(p, col) { tmpC = tmpC || document.createElement('canvas'); tmpC.width = p.width; tmpC.height = p.height; const tg = tmpC.getContext('2d'); tg.drawImage(p, 0, 0); tg.globalCompositeOperation = 'source-in'; tg.fillStyle = col; tg.fillRect(0, 0, p.width, p.height); return tmpC; }
  function pic(id, gold) { try { return X.BYID[id] ? NNFishArt.portrait(X.BYID[id], 128, gold) : NNFindArt.portrait(X.FINDS[id], 128); } catch (e) { return null; } }
  /* a thing in colour, or as a soft shadow when it has not been given yet */
  function drawPic(g, id, cx, cy, s, on, o) {
    const p = pic(id, o && o.gold); if (!p) return; const k = s / Math.max(p.width, p.height), w = p.width * k, h = p.height * k;
    if (on) g.drawImage(p, cx - w / 2, cy - h / 2, w, h); else { g.globalAlpha = (o && o.a) || .2; g.drawImage(shade(p, (o && o.col) || '#000'), cx - w / 2, cy - h / 2, w, h); g.globalAlpha = 1; }
  }
  const hitMat = () => bas({ visible: false });
  function hitBox(scene, mat, w, h, d, x, y, z) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); scene.add(m); return m; }
  function pins(scene, old, list) { for (const p of old) scene.remove(p.o); return list.map(([id, v]) => { const o = new THREE.Object3D(); o.position.copy(v); scene.add(o); return { id, o }; }); }
  function points(list, size, opacity) {
    const p = [], c = []; for (const [x, y, z, col] of list) { p.push(x, y, z); _c.set(col); c.push(_c.r, _c.g, _c.b); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    const m = new THREE.Points(g, new THREE.PointsMaterial({ size, map: X.Wd.TX.glow, vertexColors: true, transparent: true, opacity: opacity == null ? 1 : opacity, blending: THREE.AdditiveBlending, depthWrite: false })); m.frustumCulled = false; return m;
  }
  function relabel(scene, holder, key, text, x, y, z, o) {
    if (holder[key] && holder[key].userData.txt === text) return; if (holder[key]) { scene.remove(holder[key]); NNActors.freeLabel(holder[key]); }
    const l = NNActors.label(text, o || { h: .44 }); l.userData.txt = text; l.position.set(x, y, z); scene.add(l); holder[key] = l;
  }

  /* Flock: up to n flat pictures cut from one atlas, drawn as one mesh. put() places a picture by its middle and its two half-edges. */
  function Flock(n, tex, cols) {
    const pos = new Float32Array(n * 12), uv = new Float32Array(n * 8), idx = []; for (let i = 0; i < n; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    const g = new THREE.BufferGeometry(); g.setIndex(idx); const pa = new THREE.BufferAttribute(pos, 3), ua = new THREE.BufferAttribute(uv, 2); pa.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', pa); g.setAttribute('uv', ua);
    const mesh = new THREE.Mesh(g, bas({ map: tex, transparent: true, alphaTest: .4, side: THREE.DoubleSide })); mesh.frustumCulled = false; g.setDrawRange(0, 0);
    return { mesh,
      cell(i, c) { const u0 = (c % cols) / cols, u1 = u0 + 1 / cols, v1 = 1 - Math.floor(c / cols) / cols, v0 = v1 - 1 / cols; uv.set([u0, v0, u1, v0, u1, v1, u0, v1], i * 8); ua.needsUpdate = true; },
      put(i, x, y, z, rx, ry, rz, ux, uy, uz) { const k = i * 12; pos[k] = x - rx - ux; pos[k + 1] = y - ry - uy; pos[k + 2] = z - rz - uz; pos[k + 3] = x + rx - ux; pos[k + 4] = y + ry - uy; pos[k + 5] = z + rz - uz; pos[k + 6] = x + rx + ux; pos[k + 7] = y + ry + uy; pos[k + 8] = z + rz + uz; pos[k + 9] = x - rx + ux; pos[k + 10] = y - ry + uy; pos[k + 11] = z - rz + uz; },
      count(k) { g.setDrawRange(0, k * 6); }, done() { pa.needsUpdate = true; } };
  }
  function atlas(list) { return ctex(1024, 1024, g => list.forEach((f, i) => { let p = null; try { p = NNFindArt.portrait(f, 128); } catch (e) {} if (p) g.drawImage(p, (i % 8) * 128 + 4, Math.floor(i / 8) * 128 + 4, 120, 120); })); }

  /* Hab: a habitat of real fish. A few swim at a time, the rest wait their turn; bring(id) fetches one for the viewer. */
  function Hab(g, o) {
    const h = { g, fish: [], wait: [], hold: null, swapAt: 0 };
    function show(it) {
      if (!it.m) { try { it.m = NNFishArt.model(it.sp); } catch (e) { return false; }
        it.s = clamp((it.sp.size[0] + it.sp.size[1]) / 2 / 40, o.minS, o.maxS); it.m.scale.setScalar(it.s); it.ph = Math.random() * 6.28; it.spd = (.16 + Math.random() * .18) / Math.sqrt(it.s + .4); it.cy = lerp(o.y0, o.y1, Math.random()); it.rx = .5 + Math.random() * .5; it.dir = Math.random() < .5 ? 1 : -1; }
      g.add(it.m); h.fish.push(it); return true;
    }
    h.set = list => { const old = {}; for (const it of h.fish) { g.remove(it.m); old[it.sp.id] = it; } for (const it of h.wait) old[it.sp.id] = it; h.fish = []; h.wait = []; h.hold = null;
      for (const sp of list) { const it = old[sp.id] || { sp }; if (h.fish.length < o.cap) show(it); else h.wait.push(it); } };
    h.bring = id => { h.hold = id || null; if (!id) return; const i = h.wait.findIndex(it => it.sp.id === id); if (i < 0) return; const it = h.wait.splice(i, 1)[0];
      if (h.fish.length >= o.cap) { const old = h.fish.shift(); g.remove(old.m); h.wait.push(old); } show(it); };
    h.update = t => {
      if (h.wait.length) { if (!h.swapAt) h.swapAt = t + 12; else if (t > h.swapAt) { h.swapAt = t + 12; const k = h.fish.findIndex(it => it.sp.id !== h.hold); if (k >= 0) { const old = h.fish.splice(k, 1)[0]; g.remove(old.m); h.wait.push(old); show(h.wait.shift()); } } }
      for (const it of h.fish) { const a = (it.ph + t * it.spd) * it.dir, ax = o.ax * it.rx, az = o.az * it.rx;
        it.m.position.set(Math.cos(a) * ax, it.cy + Math.sin(a * 2.1 + it.ph) * (o.bob || .12), Math.sin(a) * az);
        it.m.rotation.y = Math.atan2(-Math.cos(a) * az * it.dir, -Math.sin(a) * ax * it.dir); NNFishArt.swim(it.m, t + it.ph, 1); }
    };
    h.objs = () => h.fish.map(it => ({ id: it.sp.id, o: it.m }));
    return h;
  }
  /* a few pale, nameless fish shapes that drift where no fish has been given yet */
  let ghostTex = null;
  function ghosts(scene, n, x, y, z, ax, ay, s, col) {
    ghostTex = ghostTex || ctex(128, 64, g => { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(56, 32, 40, 17, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(92, 32); g.lineTo(124, 12); g.lineTo(116, 32); g.lineTo(124, 52); g.closePath(); g.fill(); g.beginPath(); g.moveTo(44, 17); g.lineTo(62, 4); g.lineTo(70, 17); g.fill(); });
    const mat = bas({ map: ghostTex, transparent: true, opacity: .16, color: col || '#a8d0ff', side: THREE.DoubleSide, depthWrite: false }), geo = new THREE.PlaneGeometry(2, 1), list = [];
    for (let i = 0; i < n; i++) { const m = new THREE.Mesh(geo, mat); m.userData = { ph: i * 2.1, sp: .12 + i * .03, s: s * (1 - i * .18), y: y + (i - (n - 1) / 2) * ay }; m.renderOrder = 3; scene.add(m); list.push(m); }
    return { list, show(k) { list.forEach((m, i) => { m.visible = i < k; }); }, update(t) { for (const m of list) { if (!m.visible) continue; const u = m.userData, a = u.ph + t * u.sp; m.position.set(x + Math.cos(a) * ax, u.y + Math.sin(a * 1.7) * .15, z + Math.sin(a) * .4); m.scale.set(Math.sin(a) > 0 ? u.s : -u.s, u.s, 1); } } };
  }
  const countLine = (have, n, done, some, none) => have >= n ? done : have ? some : none;
  const stop = (o, list, things) => Object.assign(o, { things, objs: () => list() });

  /* =====================================================================================================
     1. THE DEEP & SEA CAVE
     ===================================================================================================== */
  function buildDeep() {
    const scene = new THREE.Scene(), BG = '#050916'; scene.background = new THREE.Color(BG);
    const W = 18, D = 9, H = 6, hw = W / 2, hd = D / 2, R0 = rng(77);
    scene.add(new THREE.HemisphereLight('#9ab4ff', '#222a58', 2.4));
    const tl = new THREE.PointLight('#58d8ff', 1.7, 16, 1.3); tl.position.set(-2.6, 2.6, -2.3); scene.add(tl);
    const pl = new THREE.PointLight('#9a86ff', 1.5, 11, 1.3); pl.position.set(5.2, 1.5, 1.2); scene.add(pl);
    const rock = ctex(256, 256, (g, s) => { g.fillStyle = '#22326e'; g.fillRect(0, 0, s, s); speck(g, 150, ['#2a3f86', '#1b2a5e', '#30489a', '#20306a'], 8, 26, s, R0); speck(g, 120, ['rgba(120,160,255,.10)', 'rgba(8,12,40,.22)'], 2, 7, s, R0); }, 4);
    const cob = ctex(256, 256, (g, s) => { g.fillStyle = '#131b40'; g.fillRect(0, 0, s, s); for (let i = 0; i < 70; i++) { const x = R0() * s, y = R0() * s, r = 12 + R0() * 16; g.fillStyle = ['#1c2858', '#222f66', '#19234e'][i % 3]; g.beginPath(); g.ellipse(x, y, r, r * .78, R0() * 3, 0, 7); g.fill(); g.strokeStyle = 'rgba(110,150,255,.13)'; g.lineWidth = 2; g.beginPath(); g.ellipse(x, y - 1, r, r * .78, 0, 3.4, 5.6); g.stroke(); } }, 4);
    const POOL = { x: 5.2, z: 1.2, r: 2.5 }, WIN = { x0: -8.3, x1: 3.1, y0: .95, y1: 4.55 }, TZ = -8.3;
    shell(scene, { W, D, H, floor: lam({ map: cob }), back: lam({ map: rock }), side: lam({ map: rock, color: '#c8d0ff' }), ceil: lam({ map: rock, color: '#5a66a8' }), fade: BG,
      floorHoles: [{ x: POOL.x, y: -POOL.z, r: POOL.r }], backHoles: [WIN] });
    const R = { scene, W, L: new Bag(), B: new Bag(true), A: new Bag(), doors: [] }, L = R.L, B = R.B, A = R.A, wcx = (WIN.x0 + WIN.x1) / 2, ww = WIN.x1 - WIN.x0;

    /* --- the big tank: a dark box behind the window, a painted far wall, rocks and the toy lighthouse --- */
    const far = new THREE.Mesh(new THREE.PlaneGeometry(ww + 1.2, 4.4), bas({ map: ctex(1024, 384, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#12327a'); gr.addColorStop(.55, '#0a1c52'); gr.addColorStop(1, '#050d2c'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 7; i++) { const x = 60 + R0() * (w - 120), ww2 = 30 + R0() * 60, lg = g.createLinearGradient(0, 0, 0, h * .9); lg.addColorStop(0, 'rgba(120,200,255,.16)'); lg.addColorStop(1, 'rgba(120,200,255,0)'); g.fillStyle = lg; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + ww2, 0); g.lineTo(x + ww2 * 2.2 - 60, h); g.lineTo(x - 90, h); g.fill(); }
      g.fillStyle = '#081440'; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 32) g.lineTo(x, h - 50 - Math.sin(x * .013) * 26 - R0() * 34); g.lineTo(w, h); g.fill();
      g.fillStyle = '#050c2c'; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 24) g.lineTo(x, h - 18 - Math.sin(x * .021 + 2) * 16 - R0() * 22); g.lineTo(w, h); g.fill();
      for (let i = 0; i < 90; i++) { const x = R0() * w, y = R0() * h * .85, r = 1 + R0() * 2.2; g.fillStyle = ['rgba(140,240,255,.7)', 'rgba(190,160,255,.6)', 'rgba(160,255,210,.6)'][i % 3]; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    }) })); far.position.set(wcx, 2.75, TZ); scene.add(far);
    L.box(ww + 1.2, .5, 4.2, '#1a2658', wcx, .72, (TZ - hd) / 2); B.box(.2, 4.4, 4, '#070c26', WIN.x0 - .5, 2.75, (TZ - hd) / 2); B.box(.2, 4.4, 4, '#070c26', WIN.x1 + .5, 2.75, (TZ - hd) / 2); B.box(ww + 1.2, .2, 4, '#060a20', wcx, 4.95, (TZ - hd) / 2);
    for (let i = 0; i < 16; i++) { const x = WIN.x0 + .4 + R0() * (ww - .8), z = TZ + .5 + R0() * 2.6, r = .35 + R0() * .75; L.ball(r, ['#22357a', '#1b2a62', '#2a4190'][i % 3], x, .95 + r * .25, z, 1.3, .7 + R0() * .5, 1, 0, R0() * 6); }
    for (let i = 0; i < 12; i++) { const x = WIN.x0 + .6 + R0() * (ww - 1.2), z = TZ + .5 + R0() * 2.8, hh = .5 + R0() * 1.1, c = [['#1c8f9a', '#8af4ff'], ['#7a4ad0', '#e0b0ff'], ['#c0508a', '#ffc0e0'], ['#2a9a7a', '#a8ffd8']][i % 4]; B.add(new THREE.ConeGeometry(.07, hh, 4), c, x, 1 + hh / 2, z); B.add(new THREE.ConeGeometry(.05, hh * .7, 4), c, x + .16, 1 + hh * .35, z + .05, 0, 0, -.25); }
    const LH = { x: -6.7, z: -7.1, y: 1.0 };
    L.ball(1.2, '#263a82', LH.x, LH.y, LH.z, 1.3, .6, 1.1, 0);
    for (let i = 0; i < 4; i++) L.cyl(.4 - i * .035 - .035, .4 - i * .035, .52, 12, i % 2 ? '#d85a44' : '#f2ecde', LH.x, LH.y + .7 + i * .52, LH.z);
    L.cyl(.42, .42, .08, 12, '#3a4a6a', LH.x, LH.y + 2.56, LH.z); B.cyl(.21, .21, .32, 10, ['#ffe9a0', '#fffbe0'], LH.x, LH.y + 2.76, LH.z); L.add(new THREE.ConeGeometry(.33, .36, 12), '#c8503c', LH.x, LH.y + 3.1, LH.z);
    L.box(.2, .34, .04, '#3a4a6a', LH.x, LH.y + .62, LH.z + .4);
    const beam = new THREE.Group(); beam.position.set(LH.x, LH.y + 2.76, LH.z); scene.add(beam);
    { const bb = new Bag(); for (const s of [1, -1]) for (const rx of [0, PI / 2]) { const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([0, .06, 0, 11 * s, 1.5, 0, 11 * s, -1.5, 0, 0, .06, 0, 0, -.06, 0, 11 * s, -1.5, 0], 3)); tri.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(18).fill(0), 3)); bb.add(tri, s > 0 ? ['#6a6240', '#000000', 'x'] : ['#000000', '#6a6240', 'x'], 0, 0, 0, rx, 0, 0); }
      const m = bb.mesh(addMat()); m.renderOrder = 4; beam.add(m); }
    // window frame, glass and the glow that spills onto the floor
    for (const [w, h, x, y] of [[ww + .7, .28, wcx, WIN.y0 - .12], [ww + .7, .28, wcx, WIN.y1 + .12], [.28, WIN.y1 - WIN.y0 + .5, WIN.x0 - .12, 2.75], [.28, WIN.y1 - WIN.y0 + .5, WIN.x1 + .12, 2.75]]) { L.box(w, h, .3, '#4a8a80', x, y, -hd + .08); }
    for (const [w, h, x, y] of [[ww + .1, .07, wcx, WIN.y0 + .03], [ww + .1, .07, wcx, WIN.y1 - .03], [.07, WIN.y1 - WIN.y0, WIN.x0 + .03, 2.75], [.07, WIN.y1 - WIN.y0, WIN.x1 - .03, 2.75]]) B.box(w, h, .34, '#e8d078', x, y, -hd + .08);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(ww, WIN.y1 - WIN.y0), bas({ color: '#4a9af0', transparent: true, opacity: .09, depthWrite: false })); glass.position.set(wcx, 2.75, -hd + .02); glass.renderOrder = 6; scene.add(glass);
    A.add(new THREE.PlaneGeometry(ww, 3.6), ['#000000', '#0c2a4c', 'z'], wcx, .035, -hd + 1.8, -PI / 2, 0, PI);
    const tank = Hab(new THREE.Group(), { cap: 8, ax: 4.9, az: 1.25, y0: 1.7, y1: 3.9, minS: .34, maxS: 1.75 }); tank.g.position.set(wcx, 0, -6.5); scene.add(tank.g);
    const tGhost = ghosts(scene, 3, wcx, 2.8, -6.6, 4.2, .8, .9);
    const tapTank = hitBox(scene, hitMat(), ww, WIN.y1 - WIN.y0, .3, wcx, 2.75, -hd);

    /* --- the Sea Cave pool: a glowing bowl in the floor, ringed with stones and crystals --- */
    B.add(new THREE.CylinderGeometry(POOL.r, POOL.r * .72, 1.4, 26, 1, true), ['#2aa0d0', '#18265e'], POOL.x, -.7, POOL.z, 0, 0, 0, -1, 1, 1);
    const bed = new THREE.Mesh(new THREE.CircleGeometry(POOL.r * .74, 26), bas({ map: ctex(256, 256, (g, s) => { const gr = g.createRadialGradient(s / 2, s / 2, 6, s / 2, s / 2, s / 2); gr.addColorStop(0, '#9af6ff'); gr.addColorStop(.5, '#2fb4d8'); gr.addColorStop(1, '#0e3c78'); g.fillStyle = gr; g.fillRect(0, 0, s, s);
      g.strokeStyle = 'rgba(220,255,255,.35)'; g.lineWidth = 3; for (let i = 0; i < 26; i++) { const x = R0() * s, y = R0() * s; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 14, y - 10 + R0() * 20, x + 28, y + R0() * 12 - 6); g.stroke(); } }) })); bed.rotation.x = -PI / 2; bed.position.set(POOL.x, -1.4, POOL.z); scene.add(bed);
    const surf = new THREE.Mesh(new THREE.CircleGeometry(POOL.r, 26), bas({ color: '#58e8ff', transparent: true, opacity: .13, blending: THREE.AdditiveBlending, depthWrite: false })); surf.rotation.x = -PI / 2; surf.position.set(POOL.x, -.07, POOL.z); surf.renderOrder = 6; scene.add(surf);
    const halo = [], CR = [['#3a9ad8', '#b8f6ff'], ['#7a52d8', '#e6c4ff'], ['#c85a9a', '#ffd0ea'], ['#3ab89a', '#c4ffe6']];
    function crystal(x, y, z, hh, ci, down, lean) { const c = CR[ci % 4]; for (let k = 0; k < 3; k++) { const h2 = hh * (1 - k * .28), dx = (k - 1) * hh * .24; B.add(new THREE.ConeGeometry(hh * .2, h2, 5), down ? [c[1], c[0]] : c, x + dx, y + (down ? -h2 / 2 : h2 / 2), z + (k % 2) * .12, down ? PI : 0, k, (k - 1) * .28 + (lean || 0)); } halo.push([x, y + (down ? -hh * .5 : hh * .5), z, c[1]]); }
    for (let i = 0; i < 15; i++) { const a = -2.5 + i * .31, r = POOL.r + .28 + (i % 2) * .16; if (Math.sin(a) > .5) continue; L.ball(.34 + (i % 3) * .09, ['#22326e', '#2a3d86', '#1c2a5e'][i % 3], POOL.x + Math.cos(a) * r, .12, POOL.z - Math.sin(a) * r * -1, 1.2, .6, 1, 0, i); }
    crystal(POOL.x - 2.2, 0, POOL.z - 2.3, 1.0, 0); crystal(POOL.x + .2, 0, POOL.z - 2.75, 1.5, 1); crystal(POOL.x + 2.9, 0, POOL.z - 1.6, 1.2, 2); crystal(POOL.x + 3.1, 0, POOL.z + 1.4, .9, 3); crystal(POOL.x - .9, -1.35, POOL.z - .4, .5, 2); crystal(POOL.x + 1.1, -1.35, POOL.z + .5, .42, 0);
    crystal(7.6, 0, -3.9, 1.3, 0); crystal(4.2, 0, -4.0, .9, 3); crystal(-8.2, 0, 3.6, 1.1, 1); crystal(-8.3, 0, -3.9, .8, 2);
    for (const [x, z, hh, ci] of [[-6, -1.5, 1.2, 1], [-1.5, .5, 1.6, 0], [2.6, -2.2, 1.0, 2], [6.6, -.6, 1.4, 1], [7.4, 2.6, .9, 3], [-4.2, 2.6, 1.1, 2], [1.2, 3.2, 1.3, 3], [-7.6, 1.2, .8, 0]]) crystal(x, H, z, hh, ci, true);
    const pool = Hab(new THREE.Group(), { cap: 5, ax: 1.5, az: 1.1, y0: -1.0, y1: -.5, minS: .3, maxS: .6, bob: .05 }); pool.g.position.set(POOL.x, 0, POOL.z); scene.add(pool.g);
    const pGhost = ghosts(scene, 2, POOL.x, -.6, POOL.z, 1.3, .1, .45, '#c8f6ff'); pGhost.list.forEach(m => { m.rotation.x = -PI / 2; });
    const tapPool = hitBox(scene, hitMat(), POOL.r * 2, .3, POOL.r * 2, POOL.x, -.2, POOL.z);

    /* --- glow-worm ceiling, halos, a line of little floor lights to follow --- */
    const worms = [0, 1].map(k => { const list = []; for (let i = 0; i < 170; i++) { const cx = -hw + R0() * W, cz = -hd + R0() * (D + 3); list.push([cx + Math.sin(i) * .3, H - .06 - R0() * .05, cz, ['#7af6e0', '#8adcff', '#b8ffb0', '#a8b8ff'][(i + k) % 4]]); } const m = points(list, .3, 1); scene.add(m); return m; });
    scene.add(points(halo, 2.6, .5));
    { const lights = []; for (let i = 0; i <= 13; i++) { const u = i / 13, x = lerp(-7.6, 7.6, u), z = lerp(.6, -2.9, u) - Math.sin(u * PI) * 1.7; lights.push([x, .1, z, '#ffd890']); B.cyl(.07, .09, .08, 6, '#ffe6a8', x, .04, z); } scene.add(points(lights, .7, .8)); }
    const fishGlow = points(new Array(15).fill([0, -9, 0, '#000000']), 2.1, .55); scene.add(fishGlow);

    const sp1 = doorway(R, -1, .6, 'museum:tunnel', 'deep', '◀ Ocean Tunnel', ['#2a6ad0', '#9ad8ff'], '#3a4a8a');
    const sp2 = doorway(R, 1, -2.9, 'museum:shells', 'deep', 'Shells & Treasures ▶', ['#ffe9b8', '#f0b868'], '#3a4a8a');
    scene.add(L.mesh(lam({}))); scene.add(B.mesh(bas({}))); { const m = A.mesh(addMat()); m.renderOrder = 3; scene.add(m); }

    const lab = {}; let key = null, stops = [];
    const room = {
      scene, faded: true, doors: R.doors, spawn: sp1, spawns: { tunnel: sp1, shells: sp2 },
      bounds: { x0: -hw + .7, x1: hw - .7, z0: -hd + .8, z1: hd - .5 },
      colliders: [{ x0: POOL.x - 2.25, x1: POOL.x + 2.25, z0: POOL.z - 2.25, z1: POOL.z + 2.25 }, { x0: POOL.x - .4, x1: POOL.x + .8, z0: POOL.z - 3.2, z1: POOL.z - 2.2 }, { x0: POOL.x + 2.2, x1: 8.4, z0: POOL.z - 2.2, z1: POOL.z + 2 }],
      look: { yaw: 1, zoomOut: 2.8 },
      cam: galCam({ W, tz: -.6, ty: 2.1, p: .2, d: 12.5, pp: .22, dp: 21.5, typ: 1.9 }),
      stops: () => stops,
      refresh() {
        const s = S(), k = s.museum.join(); if (k === key) return; key = k;
        const deep = X.FISH.filter(f => f.water === 'deep'), cave = X.FISH.filter(f => f.water === 'cave'), dh = deep.filter(f => hasFish(f.id)), ch = cave.filter(f => hasFish(f.id));
        tank.set(dh); pool.set(ch); tGhost.show(Math.max(0, 3 - dh.length)); pGhost.show(Math.max(0, 2 - ch.length));
        relabel(scene, lab, 'd', `${X.INFO.waters.deep} · ${dh.length}/${deep.length}`, wcx, 5.15, -hd + .3, { h: .46 }); relabel(scene, lab, 'c', `${X.INFO.waters.cave} · ${ch.length}/${cave.length}`, POOL.x, 2.5, POOL.z - 2.6, { h: .42 });
        const line = (have, all, name) => countLine(have, all.length, `Every fish of the ${name} glows here. A complete wing!`, `${have} of ${all.length} so far. Tap a fish to follow it.`, `Still waiting for its first fish from the ${name}. The pale shapes are only keeping the water warm.`);
        stops = [
          { tk: tank, title: X.INFO.waters.deep + ' tank', things: deep.map(f => ({ id: f.id, on: hasFish(f.id) })), objs: tank.objs, tap: tapTank, near: { x: wcx, z: -3, r: 3.4 }, line: line(dh.length, deep, X.INFO.waters.deep) + ' Watch the little lighthouse sweep its beam.',
            cam: { tx: wcx, ty: 2.75, tz: -6.5, yaw: 0, pitch: .05, d: 10.4, dp: 19, fd: 3.6, fdp: 5 } },
          { tk: pool, title: X.INFO.waters.cave + ' pool', things: cave.map(f => ({ id: f.id, on: hasFish(f.id) })), objs: pool.objs, tap: tapPool, near: { x: POOL.x - 3.2, z: POOL.z + .4, r: 1.5 }, line: line(ch.length, cave, X.INFO.waters.cave),
            cam: { tx: POOL.x, ty: -.5, tz: POOL.z, yaw: 0, pitch: .85, d: 6.6, dp: 9.5, fd: 2.3, fdp: 2.9 } }];
      },
      onEnter() { room.refresh(); },
      update(dt, t) {
        tank.update(t); pool.update(t); tGhost.update(t); pGhost.update(t); beam.rotation.y = t * .45;
        const toward = Math.max(0, Math.sin(beam.rotation.y * 2 - .6)); tl.intensity = 1.5 + Math.sin(t * .9) * .2 + toward * .7; pl.intensity = 1.4 + Math.sin(t * 1.3 + 1) * .25;
        worms[0].material.opacity = .62 + .38 * Math.sin(t * .8); worms[1].material.opacity = .62 + .38 * Math.sin(t * .63 + 2); surf.material.opacity = .11 + .05 * Math.sin(t * 1.7);
        const pa = fishGlow.geometry.attributes.position, ca = fishGlow.geometry.attributes.color; let n = 0, v = new THREE.Vector3();
        for (const h of [tank, pool]) for (const it of h.fish) { if (n >= 15 || !it.sp.art.glow) continue; it.m.getWorldPosition(v); pa.setXYZ(n, v.x, v.y, v.z + .05); _c.set(it.sp.art.c3 || '#8af4ff'); const k = h === pool ? .5 : 1; ca.setXYZ(n, _c.r * k, _c.g * k, _c.b * k); n++; }
        fishGlow.geometry.setDrawRange(0, n); pa.needsUpdate = true; ca.needsUpdate = true;
      }
    };
    return room;
  }

  /* =====================================================================================================
     2. SHELLS & TREASURES
     ===================================================================================================== */
  function buildShells() {
    const scene = new THREE.Scene(), BG = '#0e3134'; scene.background = new THREE.Color(BG);   /* a deep teal, not near-black: the ceiling fades into it across the top of an upright screen */
    const W = 20, D = 9, H = 5.8, hw = W / 2, hd = D / 2, R0 = rng(31);
    scene.add(new THREE.HemisphereLight('#fff4dc', '#2a5a58', 2.1));
    const dl = new THREE.DirectionalLight('#fff0d0', 1.3); dl.position.set(3, 10, 9); scene.add(dl);
    const wallT = ctex(256, 256, (g, s) => { g.fillStyle = '#1d6a6e'; g.fillRect(0, 0, s, s);
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const x = i * 64 + (j % 2) * 32 + 16, y = j * 64 + 34; g.strokeStyle = '#27808a'; g.lineWidth = 3; for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(x, y + 14); g.lineTo(x + k * 9, y - 12 + Math.abs(k) * 4); g.stroke(); } g.fillStyle = '#d8b45a'; g.beginPath(); g.arc(x, y + 17, 2.6, 0, 7); g.fill(); g.beginPath(); g.arc(x + 32, y - 14, 1.6, 0, 7); g.fill(); } }, 2.4);
    const woodT = X.Wd.TX.wood.clone(); woodT.needsUpdate = true; woodT.wrapS = woodT.wrapT = THREE.RepeatWrapping; woodT.repeat.set(1 / 3, 1 / 3);
    shell(scene, { W, D, H, floor: lam({ map: woodT, color: '#f0d8b8' }), back: lam({ map: wallT }), side: lam({ map: wallT, color: '#cfe4dc' }), ceil: lam({ color: '#0f3a3c', emissive: '#0c3438' }), fade: BG });
    const R = { scene, W, L: new Bag(), B: new Bag(true), A: new Bag(), doors: [] }, L = R.L, B = R.B, A = R.A, HM = hitMat();
    // panelling, gold rails, a red runner
    L.box(W, 1, .12, '#5a3a22', 0, .5, -hd + .06); B.box(W, .08, .18, '#e8c468', 0, 1.04, -hd + .09); B.box(W, .1, .16, '#e8c468', 0, H - .45, -hd + .08);
    for (const s of [-1, 1]) { L.box(.12, 1, D, '#5a3a22', s * (hw - .06), .5, 0); B.box(.18, .08, D, '#e8c468', s * (hw - .09), 1.04, 0); }
    L.box(W - 1.6, .03, 1.7, '#a8402f', 0, .016, -1.7); for (const dz of [-.72, .72]) B.box(W - 1.6, .034, .09, '#e8c468', 0, .02, -1.7 + dz);

    /* --- brass portholes of sea creatures --- */
    const PX = [-7.9, -5.4, -2.9], PY = 3.45, ports = Sheet(scene, 1520, 620, 7.6, 3.1, -5.4, 3.75, -hd + .07);
    for (const x of PX) { L.add(new THREE.TorusGeometry(1.15, .11, 8, 32), '#d8ae4a', x, PY, -hd + .1); for (let i = 0; i < 8; i++) B.ball(.05, '#fff0b0', x + Math.cos(i * PI / 4) * 1.15, PY + Math.sin(i * PI / 4) * 1.15, -hd + .2, 1, 1, 1, 0); }
    const tapPorts = hitBox(scene, HM, 7.4, 2.5, .2, -5.4, PY, -hd);
    function paintPorts() {
      const g = ports.g, cre = finds('creature'), have = cre.filter(f => hasFind(f.id)).length, per = Math.ceil(cre.length / 3), out = []; g.clearRect(0, 0, 1520, 620);
      plaque(g, 760, 60, 600, 88, 'Sea Creatures', `${have} of ${cre.length} in the collection`, { c1: '#c8f2ea', c2: '#6cc4c0', edge: '#0f4a4c', fg: '#0c3a3c' });
      for (let k = 0; k < 3; k++) { const cx = 260 + k * 500, cy = 370, r = 222, grp = cre.slice(k * per, k * per + per), rr = rng(k * 7 + 3);
        g.save(); g.beginPath(); g.arc(cx, cy, r, 0, 7); g.clip();
        const gr = g.createLinearGradient(0, cy - r, 0, cy + r); gr.addColorStop(0, '#c4f0f4'); gr.addColorStop(.6, '#58bcd4'); gr.addColorStop(1, '#2f8fb0'); g.fillStyle = gr; g.fillRect(cx - r, cy - r, r * 2, r * 2);
        g.fillStyle = 'rgba(255,255,255,.16)'; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(cx - 150 + i * 120, cy - r); g.lineTo(cx - 90 + i * 120, cy - r); g.lineTo(cx - 190 + i * 130, cy + r); g.lineTo(cx - 280 + i * 130, cy + r); g.fill(); }
        g.fillStyle = '#f0deb0'; g.beginPath(); g.ellipse(cx, cy + r + 40, r * 1.2, 110, 0, 0, 7); g.fill();
        g.fillStyle = 'rgba(255,255,255,.5)'; for (let i = 0; i < 12; i++) { g.beginPath(); g.arc(cx - r + rr() * r * 2, cy - r + rr() * r * 2, 2 + rr() * 4, 0, 7); g.fill(); }
        const rows = [0, 0, 0, 0]; for (let i = 0; i < grp.length; i++) rows[[1, 2, 0, 3][i % 4]]++; let n = 0;
        rows.forEach((cnt, ri) => { for (let i = 0; i < cnt; i++) { const f = grp[n++]; if (!f) return; const x = cx + (i - (cnt - 1) / 2) * 96, y = cy - 140 + ri * 94, on = hasFind(f.id); drawPic(g, f.id, x, y, 88, on, { col: '#ffffff', a: .42 }); out.push([f.id, ports.at(x, y, .2)]); } });
        g.restore(); g.strokeStyle = 'rgba(10,50,60,.45)'; g.lineWidth = 10; g.beginPath(); g.arc(cx, cy, r - 4, 0, 7); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 6; g.beginPath(); g.arc(cx, cy, r - 22, 3.5, 4.6); g.stroke(); }
      ports.done(); return out;
    }

    /* --- shells on velvet trays --- */
    for (const x of [-7.3, -3.5]) { L.box(3.3, .9, 1.25, '#5a3a22', x, .45, -3.8); B.box(3.34, .07, 1.29, '#e8c468', x, .9, -3.8); L.box(3.1, .3, .9, '#4a2e1a', x, 1.05, -4.0); }
    L.box(.5, .9, 1.0, '#4a2e1a', -5.4, .45, -3.9);
    const trays = Sheet(scene, 1400, 320, 7.0, 1.6, -5.4, 1.47, -3.72, -1.0), tapTrays = hitBox(scene, HM, 7, 1, 1.4, -5.4, 1.3, -3.8);
    function paintTrays() {
      const g = trays.g, sh = finds('shell'), have = sh.filter(f => hasFind(f.id)).length, per = Math.ceil(sh.length / 2), out = []; g.clearRect(0, 0, 1400, 320);
      for (let k = 0; k < 2; k++) { const x0 = k ? 800 : 8, w = 592, grp = sh.slice(k * per, k * per + per), top = Math.ceil(grp.length / 2);
        const gr = g.createRadialGradient(x0 + w / 2, 160, 30, x0 + w / 2, 160, 340); gr.addColorStop(0, '#8a2c52'); gr.addColorStop(1, '#561630'); g.fillStyle = gr; g.beginPath(); g.roundRect(x0, 8, w, 304, 22); g.fill();
        g.strokeStyle = '#e8c468'; g.lineWidth = 9; g.stroke(); g.strokeStyle = 'rgba(255,240,190,.5)'; g.lineWidth = 2; g.beginPath(); g.roundRect(x0 + 16, 24, w - 32, 272, 14); g.stroke();
        grp.forEach((f, i) => { const r = i < top ? 0 : 1, n = r ? grp.length - top : top, c = r ? i - top : i, x = x0 + w / 2 + (c - (n - 1) / 2) * (w - 60) / Math.max(top, 1), y = 92 + r * 136, on = hasFind(f.id);
          g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(x + 3, y + 40, 40, 9, 0, 0, 7); g.fill(); drawPic(g, f.id, x, y, 100, on, { col: '#ffe0d0', a: .2 });
          g.fillStyle = on ? '#ffe9c0' : 'rgba(255,230,200,.5)'; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, on || S().finds[f.id] ? f.name : '? ? ?', x, y + 62, 136, 17, '600'); out.push([f.id, trays.at(x, y, .12)]); }); }
      plaque(g, 700, 160, 180, 150, 'Shells', `${have} of ${sh.length}`); trays.done(); return out;
    }

    /* --- treasure niches, each under its own spotlight --- */
    const NX0 = -1.0, niches = Sheet(scene, 2048, 720, 10.4, 3.656, 4.2, .97 + 1.828, -hd + .07), tapNiche = hitBox(scene, HM, 10.2, 3.2, .2, 4.2, 2.7, -hd);
    for (let i = 0; i < 5; i++) { const x = NX0 + 1.04 + i * 2.08; A.add(new THREE.ConeGeometry(.95, 3.3, 14, 1, true), ['#000000', '#3c3216'], x, 3.95, -hd + .9); B.cyl(.16, .1, .2, 8, '#fff2c0', x, 5.62, -hd + .9); L.cyl(.2, .2, .1, 8, '#3a2a1a', x, 5.74, -hd + .9); }
    function paintNiches() {
      const g = niches.g, tr = finds('treasure'), have = tr.filter(f => hasFind(f.id)).length, out = []; g.clearRect(0, 0, 2048, 720);
      plaque(g, 1024, 44, 520, 74, 'Treasures', `${have} of ${tr.length} in the collection`);
      const name = f => hasFind(f.id) || S().finds[f.id] ? f.name : '? ? ?';
      for (let i = 0; i < 5; i++) { const cx = 205 + i * 409.6, top = tr[i * 2], bot = tr[i * 2 + 1], a = 168;
        g.beginPath(); g.moveTo(cx - a, 700); g.lineTo(cx - a, 290); g.arc(cx, 290, a, PI, 0); g.lineTo(cx + a, 700); g.closePath();
        const gr = g.createRadialGradient(cx, 380, 20, cx, 420, 380); gr.addColorStop(0, '#fff8d8'); gr.addColorStop(.45, '#f0cf86'); gr.addColorStop(1, '#a8722a'); g.fillStyle = gr; g.fill();
        g.save(); g.clip(); const sg = g.createLinearGradient(0, 120, 0, 260); sg.addColorStop(0, 'rgba(60,30,0,.5)'); sg.addColorStop(1, 'rgba(60,30,0,0)'); g.fillStyle = sg; g.fillRect(cx - a, 110, a * 2, 160); g.restore();
        g.strokeStyle = '#7a5218'; g.lineWidth = 16; g.stroke(); g.strokeStyle = '#f6d67a'; g.lineWidth = 9; g.stroke();
        g.fillStyle = '#7a4e24'; g.fillRect(cx - a + 8, 392, a * 2 - 16, 16); g.fillStyle = '#b8823e'; g.fillRect(cx - a + 8, 392, a * 2 - 16, 5);
        if (top) { g.fillStyle = 'rgba(60,30,0,.22)'; g.beginPath(); g.ellipse(cx, 388, 56, 8, 0, 0, 7); g.fill(); drawPic(g, top.id, cx, 322, 128, hasFind(top.id), { col: '#3a2408', a: .26 }); plaque(g, cx, 436, 236, 38, name(top), null, { c1: '#fff0c0', c2: '#e2b860' }); out.push([top.id, niches.at(cx, 322)]); }
        if (bot) { const pg = g.createLinearGradient(cx - 70, 0, cx + 70, 0); pg.addColorStop(0, '#d8ccb0'); pg.addColorStop(.4, '#fffaf0'); pg.addColorStop(1, '#c8bca0'); g.fillStyle = pg; g.fillRect(cx - 62, 634, 124, 66); g.fillRect(cx - 76, 622, 152, 16);
          drawPic(g, bot.id, cx, 560, 112, hasFind(bot.id), { col: '#3a2408', a: .26 });
          g.beginPath(); g.moveTo(cx - 84, 622); g.lineTo(cx - 84, 540); g.bezierCurveTo(cx - 84, 462, cx + 84, 462, cx + 84, 540); g.lineTo(cx + 84, 622); g.closePath(); g.fillStyle = 'rgba(255,255,255,.16)'; g.fill(); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 4; g.stroke();
          g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 5; g.beginPath(); g.moveTo(cx - 62, 600); g.quadraticCurveTo(cx - 70, 520, cx - 36, 494); g.stroke(); g.fillStyle = '#f6d67a'; g.beginPath(); g.arc(cx, 476, 8, 0, 7); g.fill();
          plaque(g, cx, 668, 216, 36, name(bot), null, { c1: '#fff0c0', c2: '#e2b860' }); out.push([bot.id, niches.at(cx, 560)]); } }
      niches.done(); return out;
    }

    /* --- the touch pool, with a step for small visitors; donated creatures potter about in it --- */
    const TP = { x: 0, z: 1.7, r: 1.75 };
    L.cyl(TP.r, TP.r + .12, .8, 22, ['#cfc2a4', '#f0e6cc'], TP.x, .4, TP.z, 0, 0, 0, true); L.add(new THREE.RingGeometry(TP.r - .3, TP.r + .04, 26), '#f6eeda', TP.x, .81, TP.z, -PI / 2);
    L.box(1.2, .3, .7, '#c9a26a', TP.x - 2.05, .15, TP.z + .9, .6); L.box(1.26, .05, .76, '#e0be88', TP.x - 2.05, .32, TP.z + .9, .6);
    const water = new THREE.Mesh(new THREE.CircleGeometry(TP.r - .28, 26), bas({ map: ctex(256, 256, (g, s) => { const gr = g.createRadialGradient(s / 2, s / 2, 10, s / 2, s / 2, s / 2); gr.addColorStop(0, '#d8f6f0'); gr.addColorStop(.7, '#a4e4e0'); gr.addColorStop(1, '#6cc8cc'); g.fillStyle = gr; g.fillRect(0, 0, s, s);
      speck(g, 60, ['rgba(240,222,170,.5)', 'rgba(255,255,255,.35)'], 3, 10, s, R0); g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 3; for (let i = 0; i < 16; i++) { const x = R0() * s, y = R0() * s; g.beginPath(); g.arc(x, y, 10 + R0() * 16, R0() * 6, R0() * 6 + 1.6); g.stroke(); } }) })); water.rotation.x = -PI / 2; water.position.set(TP.x, .79, TP.z); scene.add(water);
    const tapPool = hitBox(scene, HM, TP.r * 2, .9, TP.r * 2, TP.x, .5, TP.z);
    const CRE = finds('creature'), flock = Flock(14, atlas(CRE), 8), slots = []; scene.add(flock.mesh);
    for (let i = 0; i < 14; i++) { const o = new THREE.Object3D(); scene.add(o); slots.push(o); }
    const STILL = { starfish: 1, urchin: 1, anemone: 1, barnacle: 1, limpet: 1, mussel: 1, cucumber: 1, brittlestar: 1 }, crit = { live: [], wait: [], hold: null, swapAt: 0 };
    function critter(f) { const a = R0() * 6.28, r = Math.sqrt(R0()) * 1.1; return { f, x: Math.cos(a) * r, z: Math.sin(a) * r, tx: 0, tz: 0, tm: R0() * 3, sp: STILL[f.art.shape] ? .03 : f.art.shape.indexOf('crab') >= 0 ? .4 : .14, flip: 1, ph: R0() * 6 }; }
    function setCrit(list) { crit.live = []; crit.wait = []; crit.hold = null; list.forEach(f => (crit.live.length < 10 ? crit.live : crit.wait).push(critter(f))); crit.live.forEach((c, i) => flock.cell(i, CRE.indexOf(c.f))); flock.count(crit.live.length); }
    crit.bring = id => { crit.hold = id || null; const i = crit.wait.findIndex(c => c.f.id === id); if (i < 0) return; const c = crit.wait.splice(i, 1)[0]; crit.wait.push(crit.live[0]); crit.live[0] = c; flock.cell(0, CRE.indexOf(c.f)); };
    const sign = NNActors.label('Give Odalie a sea creature and it will live here', { h: .34 }); sign.position.set(TP.x, 1.7, TP.z); scene.add(sign);
    const sp1 = doorway(R, -1, 1.6, 'museum:deep', 'shells', '◀ The Deep', ['#1a3a8a', '#6ab8ff']);
    const sp2 = doorway(R, 1, 1.6, 'museum:records', 'shells', 'Hall of Records ▶');
    scene.add(L.mesh(lam({}))); scene.add(B.mesh(bas({}))); { const m = A.mesh(addMat()); m.renderOrder = .5; scene.add(m); }   /* drawn before the painted sheets, so the spotlights fall behind the plaques */

    let key = null, stops = [], pinP = [], pinT = [], pinN = [];
    const room = {
      scene, faded: true, doors: R.doors, spawn: sp1, spawns: { deep: sp1, records: sp2 },
      bounds: { x0: -hw + .7, x1: hw - .7, z0: -hd + .8, z1: hd - .5 },
      colliders: [{ x0: -9.2, x1: -1.6, z0: -hd, z1: -2.95 }, { x0: TP.x - 1.8, x1: TP.x + 1.8, z0: TP.z - 1.8, z1: TP.z + 1.8 }],
      look: { yaw: 1, zoomOut: 2.8 },
      cam: galCam({ W, tz: -.6, ty: 2.2, p: .24, d: 12.5, pp: .24, dp: 21.5, typ: 1.9 }),
      stops: () => stops,
      refresh() {
        const s = S(), k = s.museumF.join() + '|' + Object.keys(s.finds).length; if (k === key) return; key = k;
        pinP = pins(scene, pinP, paintPorts()); pinT = pins(scene, pinT, paintTrays()); pinN = pins(scene, pinN, paintNiches());
        const cre = CRE, sh = finds('shell'), tr = finds('treasure'), nh = l => l.filter(f => hasFind(f.id)).length, given = cre.filter(f => hasFind(f.id));
        setCrit(given); sign.visible = !given.length;
        const T = l => l.map(f => ({ id: f.id, on: hasFind(f.id) })), ln = (l, done) => countLine(nh(l), l.length, done, `${nh(l)} of ${l.length} so far. The shadows are still out there to find.`, 'Nothing here yet. The shadows show what there is to find.');
        stops = [
          { title: 'Sea Creatures', things: T(cre), objs: () => pinP, tap: tapPorts, near: { x: -7.3, z: -1.9, r: 1.7 }, line: ln(cre, 'Every sea creature, safe behind brass and glass. Complete!'), cam: { tx: -5.4, ty: 3.55, tz: -hd, yaw: 0, pitch: .02, d: 7.6, dp: 16, fd: 2.4, fdp: 3.4 } },
          { title: 'Shells & Beach Finds', things: T(sh), objs: () => pinT, tap: tapTrays, near: { x: -3.6, z: -1.9, r: 1.7 }, line: ln(sh, 'Every shell on its velvet. Complete!'), cam: { tx: -5.4, ty: 1.45, tz: -3.7, yaw: 0, pitch: .6, d: 6.4, dp: 14, fd: 2.6, fdp: 3.6 } },
          { title: 'Treasures', things: T(tr), objs: () => pinN, tap: tapNiche, near: { x: 4.2, z: -2.5, r: 2.5 }, line: ln(tr, 'Every treasure in its niche. Complete!'), cam: { tx: 4.2, ty: 2.75, tz: -hd, yaw: 0, pitch: .03, d: 10, dp: 21, fd: 2.6, fdp: 3.6 } },
          { tk: crit, title: 'The touch pool', things: given.map(f => ({ id: f.id, on: true })), objs: () => crit.live.map((c, i) => ({ id: c.f.id, o: slots[i] })), tap: tapPool, near: { x: TP.x, z: TP.z, r: 2.75 }, line: given.length ? 'Gently, please! Every sea creature you have given potters about in here. Tap one to follow it.' : 'Give Odalie a sea creature and it will come to live in the touch pool.', cam: { tx: TP.x, ty: .95, tz: TP.z, yaw: 0, pitch: .62, d: 5.6, dp: 8, fd: 4.2, fdp: 5.6 } }];
      },
      onEnter() { room.refresh(); },
      update(dt, t) {
        if (crit.wait.length) { if (!crit.swapAt) crit.swapAt = t + 10; else if (t > crit.swapAt) { crit.swapAt = t + 10; const i = crit.live.findIndex(c => c.f.id !== crit.hold); if (i >= 0) { crit.wait.push(crit.live[i]); crit.live[i] = crit.wait.shift(); flock.cell(i, CRE.indexOf(crit.live[i].f)); } } }
        crit.live.forEach((c, i) => { c.tm -= dt; if (c.tm <= 0) { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * 1.12; c.tx = Math.cos(a) * r; c.tz = Math.sin(a) * r; c.tm = 3 + Math.random() * 7; }
          const dx = c.tx - c.x, dz = c.tz - c.z, dl = Math.hypot(dx, dz); if (dl > .03) { const st = Math.min(dl, c.sp * dt); c.x += dx / dl * st; c.z += dz / dl * st; if (Math.abs(dx) > .05) c.flip = dx > 0 ? 1 : -1; }
          const s = .23, wob = dl > .03 ? Math.sin(t * 9 + c.ph) * .02 * (c.sp > .1 ? 1 : 0) : 0, x = TP.x + c.x, y = .82 + s * .8 + Math.abs(wob), z = TP.z + c.z;
          flock.put(i, x, y, z, s * c.flip, wob, 0, 0, s * .82, -s * .57); slots[i].position.set(x, y, z); });
        flock.done(); water.rotation.z = Math.sin(t * .2) * .05;
      }
    };
    return room;
  }

  /* =====================================================================================================
     3. HALL OF RECORDS
     ===================================================================================================== */
  let fam = null, famAt = 0, famV = 0;
  /* who in the family holds the record for each fish, from the hub's `biggest` board (asked for at most every two minutes) */
  function loadFam(done) {
    if (!window.ONLINE || !ONLINE.board || Date.now() - famAt < 120000) return; famAt = Date.now();
    ONLINE.board('biggest', 500).then(rows => { const m = {}, me = ONLINE.myId && ONLINE.myId();
      for (const r of rows || []) { const v = Number(r.value), id = r.hero_id; if (!id || !(v > 0)) continue; if (!m[id] || v > m[id].v) m[id] = { v, me: r.user_id === me, name: String((r.profiles && r.profiles.display) || 'Family').slice(0, 14) }; }
      fam = m; famV++; done(); }).catch(() => {});
  }
  function buildRecords() {
    const scene = new THREE.Scene(), BG = '#140d08'; scene.background = new THREE.Color(BG);
    const W = 39, D = 7, H = 5.7, hw = W / 2, hd = D / 2, R0 = rng(5), U = 1.75;
    scene.add(new THREE.HemisphereLight('#fff6e0', '#8a6a48', 2.2));
    const dl = new THREE.DirectionalLight('#fff0d0', 1.2); dl.position.set(2, 10, 9); scene.add(dl);
    const plaster = ctex(256, 256, (g, s) => { g.fillStyle = '#efe3c8'; g.fillRect(0, 0, s, s); speck(g, 260, ['rgba(255,250,235,.5)', 'rgba(200,180,140,.22)', 'rgba(230,214,180,.5)'], 3, 12, s, R0); }, 4);
    const woodT = X.Wd.TX.wood.clone(); woodT.needsUpdate = true; woodT.wrapS = woodT.wrapT = THREE.RepeatWrapping; woodT.repeat.set(1 / 3, 1 / 3);
    shell(scene, { W, D, H, floor: lam({ map: woodT, color: '#f4dcb8' }), back: lam({ map: plaster }), side: lam({ map: plaster, color: '#eadcc0' }), ceil: lam({ color: '#cdbb98' }), fade: BG });
    const R = { scene, W, L: new Bag(), B: new Bag(true), A: new Bag(), doors: [] }, L = R.L, B = R.B, A = R.A, HM = hitMat();
    L.box(W, 1, .12, '#8a5e3a', 0, .5, -hd + .06); B.box(W, .1, .18, '#2f8a8c', 0, 1.05, -hd + .09);
    for (const s of [-1, 1]) { L.box(.12, 1, D, '#8a5e3a', s * (hw - .06), .5, 0); B.box(.18, .1, D, '#2f8a8c', s * (hw - .09), 1.05, 0); }
    for (let x = -18; x <= 18; x += 4.5) L.box(.42, .36, D + 3, '#6a4528', x, H - .18, 1.5);
    for (const x of [-13.5, -4.5, 4.5, 13.5]) { B.box(2.4, .05, 1.5, '#fffbe2', x, H - .03, 1.2); A.add(new THREE.CylinderGeometry(.9, 1.7, H, 12, 1, true), ['#000000', '#19160c'], x, H / 2, 1.2); }
    const runT = ctex(128, 128, (g, s) => { g.fillStyle = '#2f8a8c'; g.fillRect(0, 0, s, s); g.fillStyle = '#f0c860'; g.fillRect(0, 10, s, 7); g.fillRect(0, s - 17, s, 7); g.fillStyle = '#267a7c'; g.fillRect(0, 0, s, 6); g.fillRect(0, s - 6, s, 6); g.fillStyle = '#3fa6a2'; g.beginPath(); g.moveTo(64, 34); g.lineTo(104, 64); g.lineTo(64, 94); g.lineTo(24, 64); g.fill(); g.fillStyle = '#f0c860'; g.beginPath(); g.arc(0, 64, 5, 0, 7); g.arc(128, 64, 5, 0, 7); g.fill(); });
    runT.wrapS = THREE.RepeatWrapping; runT.repeat.set((W - 1.6) / 1.8, 1);
    const run = new THREE.Mesh(new THREE.PlaneGeometry(W - 1.6, 1.8), lam({ map: runT })); run.rotation.x = -PI / 2; run.position.set(0, .02, .3); scene.add(run);
    for (const x of [-9.4, 9.4]) { L.box(2.4, .14, .7, '#8a5e3a', x, .55, 2.6); for (const dx of [-1, 1]) L.box(.16, .5, .6, '#6a4528', x + dx, .25, 2.6); }

    /* --- the gilded wall: a medallion for every fish caught golden --- */
    const gild = Sheet(scene, 2048, 716, 12.6, 4.4, -12.3, 3.3, -hd + .07), tapGild = hitBox(scene, HM, 12.6, 4.4, .2, -12.3, 3.3, -hd);
    const GRID = [[10, 3], [14, 4], [17, 5], [21, 6], [24, 7], [28, 8], [31, 9]];
    function paintGild(golds) {
      const g = gild.g, w = 2048, h = 716, out = [], RR = rng(9); g.clearRect(0, 0, w, h);
      const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#f0cc62'); bg.addColorStop(1, '#c8962e'); g.fillStyle = bg; g.beginPath(); g.roundRect(0, 0, w, h, 18); g.fill();
      for (let y = 112; y < h; y += 96) for (let x = ((y / 96) | 0) % 2 ? -64 : 0; x < w; x += 128) { g.fillStyle = `rgba(255,${230 + RR() * 25 | 0},${120 + RR() * 60 | 0},${.08 + RR() * .2})`; g.fillRect(x + 2, y + 2, 124, 92); g.strokeStyle = 'rgba(120,80,10,.25)'; g.lineWidth = 2; g.strokeRect(x + 1, y + 1, 126, 94); }
      for (let i = 0; i < 140; i++) { g.fillStyle = 'rgba(255,252,220,.75)'; const x = RR() * w, y = 112 + RR() * (h - 112), r = 1 + RR() * 2.4; g.beginPath(); g.moveTo(x - r * 2, y); g.lineTo(x, y - r * .6); g.lineTo(x + r * 2, y); g.lineTo(x, y + r * .6); g.fill(); g.beginPath(); g.moveTo(x, y - r * 2); g.lineTo(x + r * .6, y); g.lineTo(x, y + r * 2); g.lineTo(x - r * .6, y); g.fill(); }
      g.fillStyle = '#6a4528'; g.beginPath(); g.roundRect(0, 0, w, 108, [18, 18, 0, 0]); g.fill(); g.fillStyle = '#f0c860'; g.fillRect(0, 104, w, 6);
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffe9a8'; fitText(g, 'The Gilded Wall', w / 2, 40, 900, 54); g.fillStyle = '#f6e6c4';
      fitText(g, golds.length ? `${golds.length} golden fish so far` : 'Catch a golden fish and its medallion will hang here', w / 2, 84, 1200, 28, '600');
      const [cols, rows] = GRID.find(q => q[0] * q[1] >= golds.length) || GRID[GRID.length - 1], cell = Math.min(1988 / cols, 580 / rows), x0 = (w - cols * cell) / 2, y0 = 120 + (590 - rows * cell) / 2, r = cell * .43;
      for (let i = 0; i < cols * rows; i++) { const cx = x0 + (i % cols + .5) * cell, cy = y0 + (Math.floor(i / cols) + .5) * cell, f = golds[i];
        g.fillStyle = 'rgba(90,55,0,.3)'; g.beginPath(); g.arc(cx + r * .06, cy + r * .1, r, 0, 7); g.fill();
        if (f) { const tg = g.createRadialGradient(cx, cy - r * .3, r * .1, cx, cy, r); tg.addColorStop(0, '#3aa6a8'); tg.addColorStop(1, '#17606a'); g.fillStyle = tg; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill();
          g.strokeStyle = '#fff2b0'; g.lineWidth = r * .14; g.stroke(); g.strokeStyle = '#b07c18'; g.lineWidth = r * .04; g.beginPath(); g.arc(cx, cy, r * 1.07, 0, 7); g.stroke(); drawPic(g, f.id, cx, cy, r * 1.62, true, { gold: true }); out.push([f.id, gild.at(cx, cy, .2)]); }
        else { g.fillStyle = 'rgba(170,120,30,.55)'; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,236,160,.75)'; g.lineWidth = r * .1; g.stroke(); g.strokeStyle = 'rgba(255,240,180,.35)'; g.lineWidth = r * .05; g.beginPath(); g.arc(cx, cy, r * .62, 0, 7); g.stroke(); } }
      g.strokeStyle = '#7a5218'; g.lineWidth = 10; g.beginPath(); g.roundRect(5, 5, w - 10, h - 10, 16); g.stroke(); gild.done(); return out;
    }

    /* --- record mounts: your eight biggest catches, each with its brass plate --- */
    const mnt = Sheet(scene, 1024, 468, 9.2, 4.2, .4, 3.3, -hd + .07), tapMnt = hitBox(scene, HM, 9.2, 4.2, .2, .4, 3.3, -hd), mounts = new THREE.Group(); scene.add(mounts); let mountObjs = [];
    function paintMounts(top) {
      const g = mnt.g; g.clearRect(0, 0, 1024, 468); for (const o of mountObjs) mounts.remove(o.o); mountObjs = [];
      for (let i = 0; i < 8; i++) { const cx = 128 + (i % 4) * 256, cy = 117 + Math.floor(i / 4) * 234, oy = cy - 36, f = top[i];
        g.fillStyle = 'rgba(60,40,10,.28)'; g.beginPath(); g.ellipse(cx + 5, oy + 8, 112, 72, 0, 0, 7); g.fill();
        const wg = g.createRadialGradient(cx - 30, oy - 30, 10, cx, oy, 120); wg.addColorStop(0, '#c08a50'); wg.addColorStop(1, '#8a5a2c'); g.fillStyle = wg; g.beginPath(); g.ellipse(cx, oy, 110, 70, 0, 0, 7); g.fill();
        g.save(); g.clip(); g.strokeStyle = 'rgba(70,40,10,.22)'; g.lineWidth = 2; for (let k = -3; k <= 3; k++) { g.beginPath(); g.moveTo(cx - 120, oy + k * 20); g.quadraticCurveTo(cx, oy + k * 20 + 9, cx + 120, oy + k * 20 - 4); g.stroke(); } g.restore();
        g.strokeStyle = '#e8c468'; g.lineWidth = 6; g.beginPath(); g.ellipse(cx, oy, 107, 67, 0, 0, 7); g.stroke(); g.strokeStyle = '#5a3a1c'; g.lineWidth = 3; g.beginPath(); g.ellipse(cx, oy, 111, 71, 0, 0, 7); g.stroke();
        if (!f) { g.fillStyle = 'rgba(60,35,10,.2)'; g.beginPath(); g.ellipse(cx - 8, oy, 52, 22, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(cx + 38, oy); g.lineTo(cx + 74, oy - 22); g.lineTo(cx + 66, oy); g.lineTo(cx + 74, oy + 22); g.fill(); plaque(g, cx, cy + 66, 214, 44, 'Room for a big one', null, { c1: '#f0e2c0', c2: '#d8c08a' }); continue; }
        const j = S().journal[f.id], fb = fam && fam[f.id], extra = fb ? (fb.me || fb.v <= j.best ? '★ Family record' : `Family best: ${fb.name}, ${fb.v} cm`) : '';
        plaque(g, cx, cy + 66, 236, 52, f.name, `${j.best} cm`);
        if (extra) { g.fillStyle = '#5a3d1c'; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, extra, cx, cy + 105, 240, 15, 'bold'); }
        let m = null; try { m = NNFishArt.model(f); } catch (e) {} if (!m) continue; m.scale.setScalar(1.55 - i * .06); m.position.copy(mnt.at(cx, oy, .34)); m.userData.ph = i * 1.3; mounts.add(m); mountObjs.push({ id: f.id, o: m }); }
      mnt.done();
    }

    /* --- the biggest catch of all, life size against a ruler, with an outline of you --- */
    const RX0 = 7.5, rul = Sheet(scene, 1024, 361, 12.2, 4.3, 12.7, 3.25, -hd + .07), tapRul = hitBox(scene, HM, 12.2, 4.3, .2, 12.7, 3.25, -hd), PPU = 1024 / 12.2, big = new THREE.Group(); scene.add(big); let bigObj = [];
    function paintRuler(f) {
      const g = rul.g, w = 1024, h = 361, px0 = (RX0 - 6.6) * PPU, ppm = U * PPU, base = 302; g.clearRect(0, 0, w, h); for (const o of bigObj) big.remove(o.o); bigObj = [];
      const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#2f8f96'); bg.addColorStop(1, '#1f6a74'); g.fillStyle = bg; g.beginPath(); g.roundRect(0, 0, w, h, 12); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 1; for (let m = 0; m <= 12; m++) { const x = px0 + m * ppm / 2; g.beginPath(); g.moveTo(x, 62); g.lineTo(x, base); g.stroke(); }
      g.fillStyle = '#f6ecd0'; g.fillRect(px0 - 14, base, 6 * ppm + 28, 30); g.strokeStyle = '#4a3526'; g.lineWidth = 2; g.strokeRect(px0 - 14, base, 6 * ppm + 28, 30); g.fillStyle = '#4a3526'; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (let i = 0; i <= 60; i++) { const x = px0 + i * ppm / 10, big10 = i % 10 === 0; g.fillRect(x - (big10 ? 1.5 : .75), base, big10 ? 3 : 1.5, big10 ? 13 : i % 5 === 0 ? 10 : 6); if (big10) { g.font = `bold 13px ${FONT}`; g.fillText(i / 10 + ' m', x, base + 21); } }
      // the outline of you, about a metre and a half tall
      { const x = px0 + .45 * ppm, top = base - 1.5 * ppm; g.save(); g.setLineDash([7, 5]); g.strokeStyle = 'rgba(255,246,220,.85)'; g.fillStyle = 'rgba(255,255,255,.07)'; g.lineWidth = 3;
        g.beginPath(); g.roundRect(x - 26, top + 112, 52, 74, 14); g.fill(); g.stroke(); g.beginPath(); g.roundRect(x - 22, top + 182, 18, 38, 6); g.roundRect(x + 4, top + 182, 18, 38, 6); g.fill(); g.stroke();
        g.beginPath(); g.arc(x, top + 72, 44, 0, 7); g.fill(); g.stroke(); g.beginPath(); g.ellipse(x, top + 36, 62, 13, 0, 0, 7); g.fill(); g.stroke(); g.beginPath(); g.ellipse(x, top + 22, 34, 20, 0, PI, 0); g.fill(); g.stroke(); g.restore();
        g.fillStyle = 'rgba(255,246,220,.9)'; g.font = `bold 15px ${FONT}`; g.fillText('you', x, top + 148); }
      plaque(g, 800, 30, 400, 44, 'The biggest catch of all');
      if (!f) { g.fillStyle = 'rgba(255,255,255,.14)'; g.beginPath(); g.ellipse(520, 180, 150, 52, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(650, 180); g.lineTo(740, 122); g.lineTo(718, 180); g.lineTo(740, 238); g.fill();
        g.fillStyle = '#f6ecd0'; fitText(g, 'Your biggest catch will hang here, life size', 520, 262, 620, 20, '600'); rul.done(); return; }
      const j = S().journal[f.id]; let fbest = null; if (fam) for (const id in fam) if (!fam[id].me && X.BYID[id] && fam[id].v > j.best && (!fbest || fam[id].v > fbest.v)) fbest = Object.assign({ id }, fam[id]);
      plaque(g, 800, 86, 400, fbest ? 56 : 42, `${f.name} · ${j.best} cm`, fbest ? `Family's biggest: ${fbest.name}, ${X.BYID[fbest.id].name} ${fbest.v} cm` : null, { c1: '#fff0c0', c2: '#e2b860' });
      let m = null; try { m = NNFishArt.model(f); } catch (e) {} if (!m) { rul.done(); return; }
      const len = Math.min(j.best, 640) / 100 * U; m.scale.setScalar(len); const bx = new THREE.Box3().setFromObject(m), sz = bx.getSize(new THREE.Vector3());
      if (sz.z > sz.y * 1.3) { m.rotation.x = PI / 2; if (sz.y > .8) m.scale.y = len * .8 / sz.y; }   // flat fish hang face on, like a ray on a wall
      else if (sz.z > .8) m.scale.z = len * .8 / sz.z;   // a giant is mounted in half relief, so it does not fill the hall
      bx.setFromObject(m); bx.getSize(sz); m.scale.multiplyScalar(len / sz.x); bx.setFromObject(m); bx.getSize(sz);   // nose to tail tip is exactly its length on the ruler
      const cy = Math.max(3.05, 1.95 + sz.y / 2); m.position.set(RX0 - bx.min.x, cy - (bx.min.y + bx.max.y) / 2, -hd + .16 - bx.min.z); m.userData.ph = 0; big.add(m); bigObj = [{ id: f.id, o: m }];
      const ex = px0 + len * PPU; g.strokeStyle = '#ffe9a8'; g.lineWidth = 3; g.setLineDash([6, 4]); g.beginPath(); g.moveTo(ex, base - 4); g.lineTo(ex, base - 44); g.stroke(); g.setLineDash([]); g.fillStyle = '#ffe9a8'; g.beginPath(); g.moveTo(ex, base); g.lineTo(ex - 8, base - 12); g.lineTo(ex + 8, base - 12); g.fill();
      rul.done();
    }

    /* --- derby cups and size medals under glass --- */
    const CX = -5, CZ = 2.35; L.box(3.7, 1, 1.15, '#6a4528', CX, .5, CZ); B.box(3.74, .06, 1.19, '#e8c468', CX, 1.0, CZ); L.box(3.5, .04, .95, '#2a6f6c', CX, 1.04, CZ);
    const cupGeo = (() => { const b = new Bag(); b.cyl(.15, .18, .07, 12, '#ffffff', 0, .035, 0).cyl(.045, .045, .2, 8, '#ffffff', 0, .16, 0).cyl(.21, .08, .32, 14, '#ffffff', 0, .42, 0); for (const s of [-1, 1]) b.add(new THREE.TorusGeometry(.09, .022, 6, 12), '#ffffff', s * .22, .44, 0); return b.mesh(lam({})).geometry; })();
    const CUPS = [['f_trophy_gold', '#f2c14e'], ['f_trophy_silver', '#d0d8e0'], ['f_trophy_bronze', '#c9803f']].map(([id, col], i) => { const m = new THREE.Mesh(cupGeo, lam({ color: col, vertexColors: true })); m.position.set(CX - 1.35 + i * .6, 1.06, CZ - .1); scene.add(m); return { id, col, m }; });
    [['#f2c14e', '#fff0a8'], ['#d0d8e0', '#ffffff'], ['#c9803f', '#f0b070']].forEach(([c, c2], i) => { const x = CX + .35 + i * .55; L.box(.3, .2, .2, '#3a2a1a', x, 1.16, CZ - .15); L.cyl(.19, .19, .05, 16, c, x, 1.42, CZ - .1, PI / 2 - .3); B.cyl(.12, .12, .06, 12, c2, x, 1.42, CZ - .09, PI / 2 - .3); B.box(.1, .2, .02, i === 0 ? '#c8443a' : i === 1 ? '#3f6fb0' : '#4f9a48', x, 1.64, CZ - .17); });
    const glassCase = new THREE.Mesh(new THREE.BoxGeometry(3.5, .8, .95), bas({ color: '#d8f2ff', transparent: true, opacity: .14, depthWrite: false })); glassCase.position.set(CX, 1.46, CZ); glassCase.renderOrder = 6; scene.add(glassCase);
    const cupS = Sheet(scene, 768, 80, 3.5, .365, CX, .78, CZ + .585, 0), tapCups = hitBox(scene, HM, 3.7, 1.9, 1.15, CX, .95, CZ);
    let medals = [0, 0, 0, 0];

    const sp1 = doorway(R, -1, 1.0, 'museum:shells', 'records', '◀ Shells & Treasures');
    const sp2 = doorway(R, 1, 1.0, 'museum', 'records', 'Rotunda ▶');
    scene.add(L.mesh(lam({}))); scene.add(B.mesh(bas({}))); { const m = A.mesh(addMat()); m.renderOrder = 3; scene.add(m); }

    let key = null, stops = [], pinG = [];
    const room = {
      scene, faded: true, doors: R.doors, spawn: sp1, spawns: { shells: sp1, rotunda: sp2 },
      bounds: { x0: -hw + .7, x1: hw - .7, z0: -hd + .8, z1: hd - .5 },
      colliders: [{ x0: CX - 1.95, x1: CX + 1.95, z0: CZ - .7, z1: CZ + .7 }, { x0: 6.6, x1: 18.9, z0: -hd, z1: -hd + 1.7 }, { x0: -10.7, x1: -8.1, z0: 2.2, z1: 3 }, { x0: 8.1, x1: 10.7, z0: 2.2, z1: 3 }],
      look: { yaw: 1, zoomOut: 5 },
      cam: galCam({ W, tz: -.4, ty: 2.5, p: .2, d: 12.5, pp: .22, dp: 21.5, typ: 2.0 }),
      stops: () => stops,
      refresh() {
        const s = S(), jr = s.journal, caught = X.FISH.filter(f => jr[f.id] && jr[f.id].best > 0), dec = s.decor || {};
        const k = caught.map(f => f.id + jr[f.id].best + (jr[f.id].gold ? 'g' : '')).join() + '|' + CUPS.map(c => dec[c.id] || 0).join() + '|' + famV; if (k === key) return; key = k;
        const golds = caught.filter(f => jr[f.id].gold), top = caught.slice().sort((a, b) => jr[b.id].best - jr[a.id].best).slice(0, 8);
        pinG = pins(scene, pinG, paintGild(golds)); paintMounts(top); paintRuler(top[0] || null);
        medals = [0, 0, 0, 0]; const medalled = []; if (X.medalOf) for (const f of caught) { const m = X.medalOf(f.id) || 0; medals[m]++; if (m) medalled.push({ id: f.id, on: m === 3 }); }
        const nc = CUPS.map(c => { const n = dec[c.id] || 0; c.m.material.color.set(n ? c.col : '#d8ccb4'); return n; });
        { const g = cupS.g; g.clearRect(0, 0, 768, 80); plaque(g, 196, 40, 372, 64, 'Derby cups', nc[0] + nc[1] + nc[2] ? `${nc[0]} gold · ${nc[1]} silver · ${nc[2]} ribbon${nc[2] === 1 ? '' : 's'}` : 'Win one on derby day'); plaque(g, 572, 40, 372, 64, 'Size medals', `${medals[3]} gold · ${medals[2]} silver · ${medals[1]} bronze`); cupS.done(); }
        stops = [
          { title: 'The Gilded Wall', things: caught.map(f => ({ id: f.id, on: !!jr[f.id].gold })), objs: () => pinG, tap: tapGild, near: { x: -12.3, z: -1.7, r: 3 }, line: golds.length ? `${golds.length} golden fish so far. A medallion is cast for every kind you catch golden; the dim pictures are fish you know but have not caught golden yet.` : 'Now and then a fish glitters gold. Catch one and its medallion will hang here for good.', cam: { tx: -12.3, ty: 3.25, tz: -hd, yaw: 0, pitch: .03, d: 11.6, dp: 23, fd: 2.2, fdp: 3.2 } },
          { title: 'Record catches', things: top.map(f => ({ id: f.id, on: true })), objs: () => mountObjs, tap: tapMnt, near: { x: .4, z: -1.7, r: 2.6 }, line: top.length ? 'Your eight biggest catches, mounted in wood. The brass plate tells the size, and who in the family holds the record.' : 'Eight empty mounts, waiting. Your biggest catches will hang here.', cam: { tx: .4, ty: 3.3, tz: -hd, yaw: 0, pitch: .03, d: 9.6, dp: 19, fd: 3.2, fdp: 4.4 } },
          { title: 'The biggest catch of all', things: top[0] ? [{ id: top[0].id, on: true }] : [], objs: () => bigObj, tap: tapRul, near: { x: 12.7, z: -1.2, r: 3 }, line: top[0] ? `Life size! Your ${top[0].name} measured ${jr[top[0].id].best} cm. The dotted outline is about your height.` : 'The ruler is ready. Whatever your biggest catch turns out to be, it will hang here life size.', cam: { tx: 12.7, ty: 3.2, tz: -hd, yaw: 0, pitch: .03, d: 11.6, dp: 24, fd: 6, fdp: 9 } },
          { title: 'Cups & medals', things: medalled, objs: () => [], tap: tapCups, near: { x: CX, z: CZ - 1.5, r: 1.5 }, line: `Derby cups: ${nc[0]} gold, ${nc[1]} silver, ${nc[2]} ribbon${nc[2] === 1 ? '' : 's'}. Size medals: ${medals[3]} gold, ${medals[2]} silver, ${medals[1]} bronze. The bright pictures are your gold-medal fish.`, cam: { tx: CX, ty: 1.3, tz: CZ, yaw: 0, pitch: .34, d: 5.2, dp: 8 } }];
      },
      onEnter() { room.refresh(); loadFam(() => { if (G.interior === room) room.refresh(); }); },
      update(dt, t) { for (const o of mountObjs) NNFishArt.swim(o.o, t * .6 + o.o.userData.ph, .5); for (const o of bigObj) NNFishArt.swim(o.o, t * .5, .4); }
    };
    return room;
  }

  /* =====================================================================================================
     4. THE BUG HOUSE
     ===================================================================================================== */
  const SIDE = { bee: 1, cricket: 1, snail: 1, slug: 1, caterpillar: 1, mantis: 1, hopper: 1, flea: 1 };   // painted from the side, facing right; the rest are seen from above, head up
  function bugCat(f) { const m = f.move, w = f.where;
    if (m === 'skate' || (!m && f.art.shape === 'skater')) return 'pond'; if (m === 'climb' || (!m && w === 'trees')) return 'tree';
    if (m === 'patrol' || m === 'swarm' || (!m && (w === 'flowers' || w === 'lights' || w === 'water'))) return 'air';
    return m === 'hop' || m === 'rustle' || m === 'hide' ? 'hop' : 'ground'; }
  function buildBugs() {
    const scene = new THREE.Scene(); scene.background = new THREE.Color('#bfe8f6');
    const W = 18, D = 10, H = 5.1, RH = 7.7, hw = W / 2, hd = D / 2, R0 = rng(12), WH = '#f2f7ea';
    scene.add(new THREE.HemisphereLight('#ffffff', '#a8c890', 2.4));
    const dl = new THREE.DirectionalLight('#fff4d8', 1.5); dl.position.set(-4, 12, 6); scene.add(dl);
    const pave = ctex(256, 256, (g, s) => { g.fillStyle = '#d8c8a0'; g.fillRect(0, 0, s, s); for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { g.fillStyle = ['#f4e8c4', '#eedfb6', '#f8eed0', '#f0e2bc'][(i + j * 2) % 4]; g.beginPath(); g.roundRect(i * 128 + 4, j * 128 + 4, 120, 120, 8); g.fill(); } speck(g, 90, ['rgba(255,255,255,.35)', 'rgba(170,150,100,.18)'], 2, 7, s, R0); }, 2.6);
    const brick = ctex(256, 256, (g, s) => { g.fillStyle = '#e6d2b4'; g.fillRect(0, 0, s, s); for (let j = 0; j < 8; j++) for (let i = -1; i < 4; i++) { g.fillStyle = ['#c06a44', '#b85e3a', '#c8744c', '#b4583a', '#cc7c54'][(i * 3 + j * 5 + 20) % 5]; g.beginPath(); g.roundRect(i * 64 + (j % 2) * 32 + 2, j * 32 + 2, 60, 28, 3); g.fill(); } }, 2.2);
    shell(scene, { W, D, H, floor: lam({ map: pave }), back: lam({ map: brick }) });
    const R = { scene, W, L: new Bag(), B: new Bag(true), A: new Bag(), doors: [] }, L = R.L, B = R.B, HM = hitMat();
    // the garden outside, and the white frame of the glasshouse (cut away on the side you look in from)
    { const gr = new THREE.Mesh(new THREE.PlaneGeometry(120, 90), lam({ color: '#a4d672' })); gr.rotation.x = -PI / 2; gr.position.set(0, -.03, -8); scene.add(gr); }
    for (const [x, z, r, c] of [[-22, -16, 9, '#96cc66'], [20, -18, 10, '#8cc45e'], [0, -30, 12, '#a0d470'], [-34, -6, 8, '#8cc45e'], [34, -4, 8, '#96cc66']]) L.ball(r, c, x, -r * .45, z, 1.5, .8, 1, 2);
    for (const [x, z, s] of [[-13, -9, 1], [13.5, -8, 1.2], [-14, 2, .9], [14.5, 3, 1]]) { L.cyl(.25 * s, .32 * s, 2.2 * s, 7, '#8a5e3a', x, 1.1 * s, z); L.ball(1.5 * s, '#5aa84e', x, 3 * s, z, 1, .9, 1, 1); L.ball(1.1 * s, '#6cba5c', x + .7 * s, 3.5 * s, z + .3, 1, .9, 1, 1); }
    L.box(W + .3, .3, .3, WH, 0, H + .1, -hd + .05);
    for (const s of [-1, 1]) { const x = s * hw; L.box(.3, .7, D, '#b85e3a', x, .35, 0); L.box(.36, .08, D + .06, '#e6d2b4', x, .74, 0); L.box(.14, .14, D, WH, x, H, 0); L.box(.1, .1, D, WH, x, 2.7, 0);
      for (let z = -hd; z <= hd + .01; z += 2.5) L.box(.14, H, .14, WH, x, H / 2, z);
      for (const k of [-1, 1]) L.box(.14, .14, Math.hypot(hd, RH - H), WH, x, (H + RH) / 2, k * hd / 2, 0, k * Math.atan2(RH - H, hd)); L.box(.1, RH - H, .1, WH, x, (H + RH) / 2, 0); }
    for (let x = -hw + 2.25; x < hw - .1; x += 2.25) L.box(.1, .1, Math.hypot(hd, RH - H), WH, x, (H + RH) / 2, -hd / 2, 0, -Math.atan2(RH - H, hd));
    L.box(W + .2, .18, .18, WH, 0, RH, 0); L.box(W, .09, .09, WH, 0, (H + RH) / 2, -hd / 2);
    { const gl = new THREE.Mesh(new THREE.PlaneGeometry(W, Math.hypot(hd, RH - H)), bas({ color: '#ffffff', transparent: true, opacity: .13, depthWrite: false, side: THREE.DoubleSide })); gl.rotation.x = -PI / 2 + Math.atan2(RH - H, hd); gl.position.set(0, (H + RH) / 2, -hd / 2); gl.renderOrder = 6; scene.add(gl); }

    /* --- specimen cases on the brick wall: every bug, found in colour, the rest as shadows --- */
    const BUGS = finds('bug'), CASES = [['air', 'Flutterers'], ['ground', 'Crawlers'], ['hop', 'Hoppers & Hiders'], ['tree', 'Tree & Pond']].map(([k, n]) => ({ k, n, list: BUGS.filter(f => { const c = bugCat(f); return c === k || (k === 'tree' && c === 'pond'); }), pins: [] }));
    const CX0 = -8.35, cases = Sheet(scene, 2048, 512, 14, 3.5, CX0 + 7, 3.2, -hd + .07);
    CASES.forEach((c, i) => { c.x = CX0 + 1.75 + i * 3.5; c.tap = hitBox(scene, HM, 3.3, 3.4, .2, c.x, 3.2, -hd); L.box(3.42, .14, .16, '#4a7a42', c.x, 4.96, -hd + .1); L.box(3.42, .14, .2, '#4a7a42', c.x, 1.44, -hd + .12); });
    function paintCases() {
      const g = cases.g; g.clearRect(0, 0, 2048, 512);
      CASES.forEach((c, i) => { const x0 = i * 512 + 10, w = 492, have = c.list.filter(f => hasFind(f.id)).length, cols = 5, rows = Math.max(4, Math.ceil(c.list.length / cols)), ch = 420 / rows, cw = (w - 36) / cols, out = [];
        g.fillStyle = '#3f6a3a'; g.beginPath(); g.roundRect(x0, 6, w, 500, 14); g.fill(); g.fillStyle = have >= c.list.length ? '#fbf0c4' : '#f8f0dc'; g.beginPath(); g.roundRect(x0 + 12, 18, w - 24, 476, 8); g.fill();
        g.fillStyle = '#3f6a3a'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.font = `bold 30px ${FONT}`; g.fillText(c.n, x0 + 28, 46); g.textAlign = 'right'; g.font = `bold 24px ${FONT}`; g.fillText(`${have} / ${c.list.length}`, x0 + w - 28, 47); g.fillRect(x0 + 24, 66, w - 48, 3);
        c.list.forEach((f, n) => { const x = x0 + 18 + (n % cols + .5) * cw, y = 74 + (Math.floor(n / cols) + .5) * ch, on = hasFind(f.id), s = Math.min(cw, ch) * .9;
          if (on) { g.fillStyle = 'rgba(80,60,20,.16)'; g.beginPath(); g.ellipse(x + 3, y + s * .36, s * .3, s * .07, 0, 0, 7); g.fill(); g.fillStyle = '#b0a080'; g.beginPath(); g.arc(x, y - s * .02, 2.5, 0, 7); g.fill(); }
          drawPic(g, f.id, x, y, s, on, { col: '#5a4a30', a: .2 }); out.push([f.id, cases.at(x, y, .15)]); });
        c.pins = pins(scene, c.pins, out); });
      cases.done();
    }

    /* --- the garden inside: a flower bed under the cases, a tree, a log and stones, a little pond --- */
    const perch = [], GREEN = ['#4f9a48', '#5fae52', '#6cba5c', '#3f8a40'], PET = ['#ff8a6a', '#ffd24a', '#f6a0d0', '#ffffff', '#b89af0', '#ff6a5a'];
    function flower(x, y, z, hh, ci) { L.cyl(.025, .03, hh, 4, '#4f9a48', x, y + hh / 2, z); for (let k = 0; k < 5; k++) B.ball(.085, PET[ci % 6], x + Math.cos(k * 1.257) * .1, y + hh + .02, z + Math.sin(k * 1.257) * .1, 1, .6, 1, 0); B.ball(.07, '#ffe06a', x, y + hh + .05, z, 1, 1, 1, 0); perch.push([x, y + hh + .25, z]); }
    function leaves(x, y, z, s, n) { for (let k = 0; k < n; k++) { const a = k * 2.4 + x; L.ball(.26 * s, GREEN[(k + (x * 3 | 0) + 40) % 4], x + Math.cos(a) * .16 * s, y + .3 * s, z + Math.sin(a) * .1 * s, .45, 1.5, .28, 0, a); } }
    const PLX = CX0 + 7; L.box(14.4, .5, .85, '#8a5a34', PLX, .25, -hd + .5); L.box(14.2, .06, .7, '#5a3a22', PLX, .52, -hd + .5);
    for (let i = 0; i < 26; i++) { const x = CX0 + .5 + i * .54 + R0() * .2, z = -hd + .3 + R0() * .4; if (i % 3 === 1) flower(x, .5, z + .15, .45 + R0() * .3, i); else leaves(x, .5, z, .8 + R0() * .5, 3); }
    const TR = { x: 6.9, z: 1.3, r: .36 }; L.cyl(1.7, 1.8, .4, 18, '#a8703c', TR.x, .2, TR.z); L.cyl(1.56, 1.56, .06, 18, '#5a3a22', TR.x, .41, TR.z); L.cyl(.3, .44, 3.1, 9, '#8a5a34', TR.x, 1.95, TR.z);
    for (const [dx, dy, dz, r, c] of [[0, 4.3, 0, 1.45, 0], [-.9, 3.8, .3, 1.0, 1], [.9, 3.9, -.2, 1.05, 2], [.1, 4.9, .2, .95, 1], [.3, 3.7, .8, .8, 3]]) L.ball(r, GREEN[c], TR.x + dx, dy, TR.z + dz, 1, .85, 1, 1);
    for (let i = 0; i < 7; i++) { const a = i * .9 + .4, r = 1.0 + (i % 2) * .3; if (i % 2) flower(TR.x + Math.cos(a) * r, .42, TR.z + Math.sin(a) * r, .5 + (i % 3) * .15, i + 2); else leaves(TR.x + Math.cos(a) * r, .42, TR.z + Math.sin(a) * r, .9, 3); }
    const LOG = { x: .9, z: 2.1 }; L.cyl(.3, .34, 2.5, 9, '#8a5e3a', LOG.x, .32, LOG.z, 0, .45, PI / 2); B.cyl(.24, .24, .02, 9, '#e0c090', LOG.x - 1.14, .32, LOG.z + .55, 0, .45, PI / 2); L.ball(.16, '#6cba5c', LOG.x + .3, .62, LOG.z - .1, 1.6, .5, 1.2, 1);
    const STONES = [[2.9, 3.2, .42], [-1.2, 3.3, .34], [3.4, .6, .38], [-1.7, .4, .3]]; for (const [x, z, r] of STONES) L.ball(r, ['#c4bcac', '#b4ac9c'][(x * 2 | 0) & 1], x, r * .32, z, 1.25, .62, 1, 1, x);
    for (const [x, z] of [[-.4, 1.2], [2.2, 2.2], [-2.3, 3.4], [4.3, 2.9]]) { leaves(x, 0, z, .7, 3); flower(x + .3, 0, z + .1, .55, (x * 2 | 0) + 9); }
    const PD = { x: -4.3, z: 2.3, r: 1.5 }; L.add(new THREE.TorusGeometry(PD.r, .17, 6, 22), '#cfc7b6', PD.x, .1, PD.z, PI / 2, 0, 0, 1, 1, 1.1);
    const pond = new THREE.Mesh(new THREE.CircleGeometry(PD.r - .05, 24), bas({ map: ctex(256, 256, (g, s) => { const gr = g.createRadialGradient(s / 2, s / 2, 10, s / 2, s / 2, s / 2); gr.addColorStop(0, '#9fe0ea'); gr.addColorStop(1, '#5cb8cc'); g.fillStyle = gr; g.fillRect(0, 0, s, s);
      g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 3; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(R0() * s, R0() * s, 10 + R0() * 18, 0, 7); g.stroke(); }
      for (const [x, y, r] of [[60, 70, 26], [190, 60, 20], [200, 180, 28], [80, 196, 18]]) { g.fillStyle = '#5aa84e'; g.beginPath(); g.moveTo(x, y); g.arc(x, y, r, .5, 6.1); g.closePath(); g.fill(); g.fillStyle = '#7cc86a'; g.beginPath(); g.arc(x - 4, y - 4, r * .5, 0, 7); g.fill(); } }) })); pond.rotation.x = -PI / 2; pond.position.set(PD.x, .12, PD.z); scene.add(pond);
    perch.push([PD.x - .5, .9, PD.z - .5], [PD.x + .6, 1.1, PD.z + .3]);
    for (const x of [-4.5, 0, 4.5]) { L.cyl(.015, .015, 1.5, 4, '#6a6a5a', x, RH - .8, -.5); L.ball(.42, '#a8703c', x, RH - 1.75, -.5, 1, .7, 1, 1); for (let k = 0; k < 6; k++) L.ball(.3, GREEN[k % 4], x + Math.cos(k) * .34, RH - 1.75 + (k % 2) * .1, -.5 + Math.sin(k) * .34, .5, 1.3, .3, 0, k); B.ball(.13, PET[(x + 9 | 0) % 6], x + .2, RH - 1.38, -.4, 1, .7, 1, 0); B.ball(.13, PET[(x + 12 | 0) % 6], x - .25, RH - 1.42, -.6, 1, .7, 1, 0); perch.push([x, RH - 1.1, -.5]); }
    L.cyl(.04, .04, .9, 5, '#8a5e3a', 1.6, .45, -.9); L.box(.8, .5, .06, '#f6e6b4', 1.6, 1.05, -.9, 0, -.25); L.box(.86, .56, .04, '#8a5e3a', 1.6, 1.05, -.93, 0, -.25);
    L.add(new THREE.TorusGeometry(.13, .035, 6, 16), '#4a7a42', 1.55, 1.1, -.85, -.25); L.box(.05, .2, .04, '#4a7a42', 1.72, .93, -.84, 0, -.25, .7);   /* a magnifying glass on the little sign: stand here to look closely */
    const sign = NNActors.label('Bugs you give Odalie come to live here', { h: .36 }); sign.position.set(1.6, 1.75, -.9); scene.add(sign);
    const tapGarden = hitBox(scene, HM, 13, .1, 6.6, 0, .05, 1);

    /* --- the living collection: one flat picture per bug, moved the way its kind moves --- */
    const flock = Flock(96, atlas(BUGS), 8); scene.add(flock.mesh); let live = [];
    const pool = BUGS.map(() => { const o = new THREE.Object3D(); scene.add(o); return o; });
    const okGround = (x, z) => x > -7.8 && x < 7.8 && z > -3.7 && z < 4.3 && Math.hypot(x - PD.x, z - PD.z) > PD.r + .35 && Math.hypot(x - TR.x, z - TR.z) > 2.1 && !(Math.abs(x - LOG.x) < 1.4 && Math.abs(z - LOG.z) < .75);
    function roam(b, far) { for (let k = 0; k < 8; k++) { const a = Math.random() * 6.28, r = .5 + Math.random() * far, x = b.hx + Math.cos(a) * r, z = b.hz + Math.sin(a) * r; if (okGround(x, z)) { b.tx = x; b.tz = z; return; } } b.tx = b.hx; b.tz = b.hz; }
    function mkBug(f, q) {
      const cat = bugCat(f), mv = f.move, sh = f.art.shape, b = { f, q, n: 1, side: !!SIDE[sh], x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, tm: Math.random() * 3, st: 0, h: Math.random() * 6.28, ph: Math.random() * 6.28, flip: 1, hop: 0, s: .32 };
      if (cat === 'air') { b.k = mv === 'swarm' ? 'swarm' : sh === 'dragonfly' ? 'dart' : 'fly'; b.s = b.k === 'dart' ? .42 : b.k === 'swarm' ? .16 : .37; if (b.k === 'swarm') b.n = 5; const p = perch[Math.floor(Math.random() * perch.length)]; b.x = b.tx = p[0]; b.y = b.ty = p[1] + .4; b.z = b.tz = p[2]; }
      else if (cat === 'tree') { b.k = 'tree'; b.ox = (Math.random() - .5) * .46; b.y = b.ty = .9 + Math.random() * 1.9; b.sp = mv === 'climb' ? .22 : 0; b.dir = 1; }
      else if (cat === 'pond') { b.k = 'pond'; const a = Math.random() * 6.28; b.x = b.tx = PD.x + Math.cos(a) * .8; b.z = b.tz = PD.z + Math.sin(a) * .8; b.s = .3; }
      else if (mv === 'rustle') { b.k = 'bed'; b.x = b.tx = CX0 + 1 + Math.random() * 12; b.z = -hd + .82; b.s = .28; }
      else { b.k = mv === 'hop' ? 'hop' : 'walk'; const near = mv === 'hide' || f.where === 'logs' ? [LOG.x + (Math.random() - .5) * 2.2, LOG.z + (Math.random() < .5 ? .7 : -.7)] : f.where === 'rocks' ? STONES[Math.floor(Math.random() * 4)].map((v, i) => i < 2 ? v + (i ? .6 : .2) : 0) : [-6.5 + Math.random() * 11.5, -3 + Math.random() * 6.5];
        b.hx = near[0]; b.hz = near[1]; if (!okGround(b.hx, b.hz)) { b.hx = -1 + Math.random() * 4; b.hz = -2.6 + Math.random(); } b.x = b.tx = b.hx; b.z = b.tz = b.hz;
        b.sp = mv === 'snail' ? .07 : mv === 'hide' ? 1.3 : mv === 'crawl' ? .8 : .45; b.far = mv === 'hide' ? .7 : mv === 'snail' ? 1 : 2.2; b.rest = mv === 'snail' ? [.5, 2] : mv === 'hide' ? [3, 8] : mv === 'crawl' ? [.8, 2.6] : [3, 8]; b.s = sh === 'rhino' || sh === 'stagbeetle' ? .36 : sh === 'ant' || sh === 'flea' ? .25 : .3; }
      return b;
    }
    const TILT_C = Math.cos(.85), TILT_S = Math.sin(.85);
    function flat(i, b, x, y, z, h, s) { const rx = -Math.cos(h) * s, rz = Math.sin(h) * s, ux = Math.sin(h) * s, uz = Math.cos(h) * s;   // lying on the ground, head along its heading, propped up a little toward the camera so it can be seen
      flock.put(i, x, y + s * TILT_S, z, rx, -rz * TILT_S, rz * TILT_C, ux, -uz * TILT_S, uz * TILT_C); }
    function stepBug(b, dt, t) {
      const s = b.s, i = b.q; let cx = b.x, cy = b.y, cz = b.z;
      if (b.k === 'fly' || b.k === 'swarm') { b.tm -= dt; if (b.tm <= 0) { const p = perch[Math.floor(Math.random() * perch.length)]; b.tx = p[0] + (Math.random() - .5) * 1.4; b.ty = p[1] + .1 + Math.random() * .9; b.tz = p[2] + (Math.random() - .3) * 1.2; b.tm = 3 + Math.random() * 5; }
        const k = Math.min(1, dt * .7); if (Math.abs(b.tx - b.x) > .1) b.flip = b.tx > b.x ? 1 : -1; b.x += (b.tx - b.x) * k; b.y += (b.ty - b.y) * k; b.z += (b.tz - b.z) * k; cx = b.x + Math.sin(t * 2.6 + b.ph) * .16; cy = b.y + Math.sin(t * 4.3 + b.ph * 2) * .13; cz = b.z;
        if (b.k === 'swarm') { for (let j = 0; j < 5; j++) { const a = t * 2.3 + j * 1.257 + b.ph; flock.put(i + j, cx + Math.cos(a) * .32, cy + Math.sin(t * 3.1 + j * 2) * .2, cz + Math.sin(a) * .3, s, 0, 0, 0, s, 0); } }
        else { const fl = b.side ? 1 : .3 + .7 * Math.abs(Math.sin(t * (b.f.art.shape === 'moth' ? 9 : 12) + b.ph)); flock.put(i, cx, cy, cz, s * fl * (b.side ? b.flip : 1), 0, 0, 0, s, 0); } }
      else if (b.k === 'dart') { b.tm -= dt; if (b.tm <= 0) { const p = Math.random() < .5 ? [PD.x, 1, PD.z] : perch[Math.floor(Math.random() * perch.length)]; b.tx = p[0] + (Math.random() - .5) * 2.4; b.ty = Math.min(4, p[1] + .3 + Math.random() * 1.2); b.tz = p[2] + (Math.random() - .3) * 1.4; b.tm = 1.4 + Math.random() * 2.8; }
        const k = Math.min(1, dt * 4.5), dx = b.tx - b.x; b.x += dx * k; b.y += (b.ty - b.y) * k; b.z += (b.tz - b.z) * k; cy = b.y + Math.sin(t * 7 + b.ph) * .03; const lean = clamp(dx * .5, -.5, .5), w = s * (.94 + .06 * Math.sin(t * 46));
        flock.put(i, cx, cy, cz, w * Math.cos(lean), -w * Math.sin(lean), 0, s * Math.sin(lean), s * Math.cos(lean), 0); }
      else if (b.k === 'tree') { b.tm -= dt; if (b.sp && b.tm <= 0) { b.ty = .8 + Math.random() * 2.2; b.dir = b.ty > b.y ? 1 : -1; b.tm = 3 + Math.random() * 5; }
        const dy = b.ty - b.y, mv = Math.abs(dy) > .02; if (mv) b.y += Math.sign(dy) * Math.min(Math.abs(dy), b.sp * dt); cx = TR.x + b.ox; cy = b.y + (mv ? 0 : Math.sin(t * 1.5 + b.ph) * .008); cz = TR.z + .47; const wg = mv ? Math.sin(t * 11 + b.ph) * .05 : 0;
        if (b.side) flock.put(i, cx, cy, cz, wg * s, s * b.dir, 0, -s * b.dir, wg * s, 0); else flock.put(i, cx, cy, cz, s * b.dir, wg * s, 0, -wg * s, s * b.dir, 0); }
      else if (b.k === 'pond') { b.tm -= dt; if (b.tm <= 0) { const a = Math.random() * 6.28, r = Math.random() * (PD.r - .45); b.tx = PD.x + Math.cos(a) * r; b.tz = PD.z + Math.sin(a) * r; b.h = Math.atan2(b.tx - b.x, b.tz - b.z); b.tm = .9 + Math.random() * 2.4; }
        const k = Math.min(1, dt * 3.2); b.x += (b.tx - b.x) * k; b.z += (b.tz - b.z) * k; cx = b.x; cz = b.z; cy = .14; flat(i, b, cx, cy, cz, b.h, s); cy += s * .5; }
      else if (b.k === 'bed') { b.tm -= dt; if (b.tm <= 0) { b.st = .5; b.tx = clamp(b.x + (Math.random() - .5) * 1.6, CX0 + .6, CX0 + 13.4); b.tm = 2.5 + Math.random() * 5; }
        let sh = 0; if (b.st > 0) { b.st -= dt; sh = Math.sin(t * 38) * .035; if (Math.abs(b.tx - b.x) > .05) b.flip = b.tx > b.x ? 1 : -1; b.x += (b.tx - b.x) * Math.min(1, dt * 3); } cx = b.x + sh; cy = .56 + s; cz = b.z; flock.put(i, cx, cy, cz, s * b.flip, 0, 0, 0, s, 0); }
      else { // walkers and hoppers on the ground
        if (b.st === 0) { b.tm -= dt; if (b.tm <= 0) { roam(b, b.k === 'hop' ? 1.1 : b.far); b.h = Math.atan2(b.tx - b.x, b.tz - b.z); b.flip = b.tx > b.x ? 1 : -1; b.st = 1; b.hop = 0; } }
        else if (b.k === 'hop') { b.hop += dt / .5; const dx = b.tx - b.x, dz = b.tz - b.z, dl = Math.hypot(dx, dz), st = Math.min(dl, 2.2 * dt); if (dl > .01) { b.x += dx / dl * st; b.z += dz / dl * st; } cy = Math.sin(Math.min(1, b.hop) * PI) * .55; if (b.hop >= 1 || dl < .02) { b.st = 0; b.tm = .8 + Math.random() * 2.4; } }
        else { const dx = b.tx - b.x, dz = b.tz - b.z, dl = Math.hypot(dx, dz), st = Math.min(dl, b.sp * dt); if (dl > .02) { b.x += dx / dl * st; b.z += dz / dl * st; } else { b.st = 0; b.tm = b.rest[0] + Math.random() * (b.rest[1] - b.rest[0]); } }
        cx = b.x; cz = b.z; const wg = b.st === 1 && b.k !== 'hop' ? Math.sin(t * 14 + b.ph) * .06 : 0;
        if (b.side) { flock.put(i, cx, cy + s * .92, cz, s * b.flip, wg * s * .4, 0, 0, s, 0); cy += s; } else { flat(i, b, cx, cy + .02, cz, b.h + wg, s); cy += s * .6; } }
      b.o.position.set(cx, cy, cz);
    }

    const sp1 = doorway(R, -1, -1.6, 'museum', 'bugs', '◀ Rotunda', ['#ffe9b8', '#f0b868'], '#4a7a42');
    scene.add(L.mesh(lam({}))); scene.add(B.mesh(bas({}))); { const m = R.A.mesh(addMat()); m.renderOrder = 3; scene.add(m); }

    let key = null, stops = [];
    const room = {
      scene, faded: true, doors: R.doors, spawn: sp1, spawns: { rotunda: sp1 },
      bounds: { x0: -hw + .7, x1: hw - .7, z0: -hd + .8, z1: hd - .5 },
      colliders: [{ x0: CX0 - .3, x1: CX0 + 14.3, z0: -hd, z1: -hd + .95 }, { x0: TR.x - 1.65, x1: TR.x + 1.65, z0: TR.z - 1.65, z1: TR.z + 1.65 }, { x0: PD.x - 1.45, x1: PD.x + 1.45, z0: PD.z - 1.45, z1: PD.z + 1.45 }, { x0: LOG.x - 1.2, x1: LOG.x + 1.2, z0: LOG.z - .55, z1: LOG.z + .55 }, { x0: 1.3, x1: 1.9, z0: -1.15, z1: -.65 }],
      look: { yaw: 1, zoomOut: 2.8 },
      cam: galCam({ W, tz: -.2, ty: 2.5, p: .22, d: 13, pp: .1, dp: 21.5, typ: 2.9 }),
      stops: () => stops,
      refresh() {
        const k = S().museumF.join(); if (k === key) return; key = k; paintCases();
        const given = BUGS.filter(f => hasFind(f.id)); let q = 0; live = given.map((f, n) => { const b = mkBug(f, q); b.o = pool[n]; for (let j = 0; j < b.n; j++) flock.cell(q + j, BUGS.indexOf(f)); q += b.n; return b; }); flock.count(q); sign.visible = !given.length;
        stops = CASES.map(c => { const have = c.list.filter(f => hasFind(f.id)).length; return { title: c.n, things: c.list.map(f => ({ id: f.id, on: hasFind(f.id) })), objs: () => c.pins, tap: c.tap, near: { x: c.x, z: -3.3, r: 1.45 },
          line: countLine(have, c.list.length, 'A full case. Every one found and pinned on its card!', `${have} of ${c.list.length} so far. The shadows are still out there, somewhere on the island.`, 'An empty case, waiting. The shadows show the shapes to look for.'), cam: { tx: c.x, ty: 2.95, tz: -hd, yaw: 0, pitch: .03, d: 7, dp: 12.5, fd: 2, fdp: 2.8 } }; });
        stops.push({ title: 'The living collection', things: given.map(f => ({ id: f.id, on: true })), objs: () => live.map(b => ({ id: b.f.id, o: b.o })), tap: tapGarden, near: { x: 1.6, z: -.1, r: 1.3 },
          line: given.length ? `${given.length} kind${given.length === 1 ? '' : 's'} of bug live in the glasshouse. Tap a picture to find it among the plants.` : 'Nobody lives here yet. Every bug you give Odalie will flutter, crawl, climb or skate in here.', cam: { tx: 0, ty: 1.5, tz: .8, yaw: 0, pitch: .3, d: 11.5, dp: 20, fd: 3, fdp: 4 } });
      },
      onEnter() { room.refresh(); },
      update(dt, t) { for (const b of live) stepBug(b, Math.min(dt, .1), t); flock.done(); }
    };
    return room;
  }


  const reg = (id, build) => X.addRoom(id, { place: 'museum', area: id, status: 'in the Museum', out: () => X.Wd.SPOTS.museum.door, build, canFree: true });
  window.NNMuseum2 = {
    init(x) {
      X = x; G = X.G; if (!X.addRoom || !window.THREE) return;
      reg('museum:deep', buildDeep); reg('museum:shells', buildShells); reg('museum:records', buildRecords); reg('museum:bugs', buildBugs);
      X.on('museum', () => { const r = G.interior; if (r && r.refresh && r.def && /^museum:(deep|shells|records|bugs)$/.test(r.id)) { try { r.refresh(); } catch (e) { console.error(e); } } });
    }
  };
})();
