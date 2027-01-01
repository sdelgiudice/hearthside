'use strict';
/* ============ Nibble Nook · the family aquarium: great tank hall, surface walk, family wall ============
   Three registered rooms (BUILD_API.md, "Rooms"), all place 'aqua':
     aqua          the Great Tank hall: the two-storey window, the jelly column, the Giving Pool
     aqua:gallery  the Family Gallery: the Family Wall (tap it to explore), Porthole Wall, Riverbank, Tide Pool
     aqua:top      the Surface Walk: a bridge over the open top of the same tank, under the glass dome
   Who gave what comes from town.js (NNTown.fam()); this file only draws it. Everything is built the cheap ways:
   small fish are ONE instanced mesh of painted pictures, scenery is merged, at most a few real 3D fish at once. */
(function () {
  let X, G, T;
  const $ = id => document.getElementById(id);
  const lam = o => new THREE.MeshLambertMaterial(o), bas = o => new THREE.MeshBasicMaterial(o);
  const fr = x => x - Math.floor(x), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), TAU = Math.PI * 2;
  /* the order of the Family Wall: the waters a new angler meets first come first */
  const WALL_W = ['pond', 'river', 'cliff', 'lake', 'mouth', 'sea', 'pier', 'reef', 'deep', 'cave', 'open'];
  const TINT = { sea: '#4fa8d0', pier: '#3a80b8', mouth: '#5ab8b0', river: '#6ac8e0', pond: '#5aa890', cliff: '#7ad0e8', lake: '#8ad0f0', reef: '#5ad8c8', deep: '#4a6ab8', cave: '#8a7ad8', open: '#3f7fc8', crit: '#e0b070' };
  const BADGE = ['#e8584a', '#3f8fd8', '#8a5ad0', '#4aa85a', '#e89a2a', '#d85a9a', '#2aa8a8', '#8a6a4a'];
  const SHADOW = ['tiny', 'small', 'medium-sized', 'large', 'huge', 'finned'];
  const FRESH = ['pond', 'river', 'cliff', 'lake'];
  const isCrit = id => X.FINDS[id] && X.FINDS[id].kind === 'creature', thing = id => X.BYID[id] || (isCrit(id) ? X.FINDS[id] : null);
  const avg = f => (f.size[0] + f.size[1]) / 2, cls = f => f.shadow >= 5 ? 'g' : f.shadow >= 3 ? 'm' : 's';

  /* ---------- small tools ---------- */
  function ctex(w, h, paint, rep) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  }
  let _glow = null, _wood = null, _slate = null;
  const glowTex = () => _glow || (_glow = ctex(64, 64, (g, s) => { const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.35, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, s, s); }));
  const woodTex = () => _wood || (_wood = ctex(128, 128, (g, s) => { g.fillStyle = '#6a452a'; g.fillRect(0, 0, s, s); for (let x = 0; x < s; x += 32) { g.fillStyle = 'rgba(30,16,8,.55)'; g.fillRect(x, 0, 2, s); for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(${Math.random() < .5 ? '255,210,160' : '30,14,6'},${.04 + Math.random() * .08})`; g.fillRect(x + 3 + Math.random() * 27, Math.random() * s, 1 + Math.random() * 1.5, 12 + Math.random() * 40); } } }, true));
  const slateTex = () => _slate || (_slate = ctex(128, 128, (g, s) => { g.fillStyle = '#3d4a60'; g.fillRect(0, 0, s, s); for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(${Math.random() < .5 ? '170,200,235' : '10,16,30'},${.03 + Math.random() * .06})`; g.fillRect(Math.random() * s, Math.random() * s, 4 + Math.random() * 14, 3 + Math.random() * 9); } g.strokeStyle = 'rgba(12,18,30,.8)'; g.lineWidth = 3; g.strokeRect(0, 0, s, s); g.strokeStyle = 'rgba(190,220,255,.1)'; g.lineWidth = 1; g.strokeRect(3, 3, s - 6, s - 6); }, true));
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _c1 = new THREE.Color(), _c2 = new THREE.Color();
  /* one piece of merged scenery: a geometry moved into place and painted one colour (or a bottom-to-top blend c → c2) */
  function part(g, x, y, z, o) {
    o = o || {}; const n = g.index ? g.toNonIndexed() : g; if (n !== g) g.dispose();
    n.computeBoundingBox(); const y0 = n.boundingBox.min.y, yh = (n.boundingBox.max.y - y0) || 1, P = n.attributes.position, col = new Float32Array(P.count * 3);
    _c1.set(o.c || '#ffffff'); _c2.set(o.c2 || o.c || '#ffffff');
    for (let i = 0; i < P.count; i++) { const k = (P.getY(i) - y0) / yh; col[i * 3] = _c1.r + (_c2.r - _c1.r) * k; col[i * 3 + 1] = _c1.g + (_c2.g - _c1.g) * k; col[i * 3 + 2] = _c1.b + (_c2.b - _c1.b) * k; }
    n.setAttribute('color', new THREE.BufferAttribute(col, 3));
    _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(o.rx || 0, o.ry || 0, o.rz || 0)), _s.set(o.sx || o.s || 1, o.sy || o.s || 1, o.sz || o.s || 1)); n.applyMatrix4(_m); return n;
  }
  function merge(parts) {
    let n = 0; for (const p of parts) n += p.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), uv = new Float32Array(n * 2); let o = 0;
    for (const p of parts) { const c = p.attributes.position.count; pos.set(p.attributes.position.array, o * 3); if (p.attributes.normal) nor.set(p.attributes.normal.array, o * 3); col.set(p.attributes.color.array, o * 3); if (p.attributes.uv) uv.set(p.attributes.uv.array, o * 2); o += c; p.dispose(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
  }
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (a, b, h, n, open) => new THREE.CylinderGeometry(a, b, h, n || 12, 1, !!open), blob = (r, d) => new THREE.IcosahedronGeometry(r, d == null ? 1 : d);
  function plane(w, h, mat, x, y, z, rx, ry) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); if (rx) m.rotation.x = rx; if (ry) m.rotation.y = ry; return m; }
  const add = (scene, o, order) => { if (order != null) o.renderOrder = order; scene.add(o); return o; };
  const label = (t, o) => NNActors.label(t, o);
  function setLabel(holder, key, text, opts, x, y, z) { const old = holder[key]; if (old && old.userData.text === text) return old; if (old && old.parent) old.parent.remove(old); const l = label(text, opts); l.position.set(x, y, z); holder.scene.add(l); holder[key] = l; return l; }

  /* ---------- flat painted fish: one instanced mesh, one painted sheet ----------
     Each instance is a little upright picture cut from the sheet. They face the glass, so they belong in rooms whose camera
     looks straight at the tank. cell(key, draw) paints a picture into the sheet once; put() chooses an instance's picture. */
  function makeFlats(max, W, H, fog, near, far) {
    const CW = 128, CH = 80, cols = Math.floor(W / CW), cv = document.createElement('canvas'); cv.width = W; cv.height = H; cv._nnRoom = 1; const g = cv.getContext('2d');
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const geo = new THREE.PlaneGeometry(1, CH / CW, 4, 1), aCell = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4), aAl = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
    geo.setAttribute('aCell', aCell); geo.setAttribute('aAl', aAl);
    const mat = new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide,
      uniforms: { map: { value: tex }, uT: { value: 0 }, uFog: { value: new THREE.Color(fog) }, uGhost: { value: new THREE.Color('#0b3f7c') }, uNear: { value: near }, uFar: { value: far } },
      vertexShader: 'attribute vec4 aCell; attribute float aAl; uniform float uT; varying vec2 vUv; varying float vA; varying float vD;\nvoid main(){ vUv = aCell.xy + uv * aCell.zw; vA = aAl; vec3 p = position; p.y += sin(uT * 5. + instanceMatrix[3].x * 2.3 + instanceMatrix[3].y * 3.1 + position.x * 5.) * .03 * (.6 - position.x);\n vec4 mv = modelViewMatrix * instanceMatrix * vec4(p, 1.); vD = -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform sampler2D map; uniform vec3 uFog; uniform vec3 uGhost; uniform float uNear; uniform float uFar; varying vec2 vUv; varying float vA; varying float vD;\nvoid main(){ vec4 c = texture2D(map, vUv); if (c.a < .5 || vA == 0.) discard; float f = smoothstep(uNear, uFar, vD) * .55;\n if (vA < 0.) { c.rgb = uGhost; c.a = -vA; } else { c.rgb = mix(c.rgb, uFog, f); c.a = vA; }\n gl_FragColor = c;\n #include <colorspace_fragment>\n }' });
    const mesh = new THREE.InstancedMesh(geo, mat, max); mesh.frustumCulled = false; mesh.count = 0;
    const cells = new Map(); let nCell = 0;
    return { mesh, mat, tex, max,
      cell(key, draw) { let r = cells.get(key); if (r) return r; const i = nCell++, x = (i % cols) * CW, y = Math.floor(i / cols) * CH; if (y + CH > H) return cells.values().next().value || [0, 0, 0, 0];
        g.clearRect(x, y, CW, CH); try { draw(g, x + 4, y + 4, CW - 8, CH - 8); } catch (e) {} tex.needsUpdate = true; r = [x / W, 1 - (y + CH) / H, CW / W, CH / H]; cells.set(key, r); return r; },
      fish(f) { return this.cell(f.id, (g, x, y, w, h) => g.drawImage(NNFishArt.portrait(f, 128), x, y, w, h)); },
      find(f) { return this.cell(f.id, (g, x, y, w, h) => g.drawImage(NNFindArt.portrait(f, 128), x + (w - h) / 2, y, h, h)); },
      put(i, rect, al) { aCell.array.set(rect, i * 4); aAl.array[i] = al; aCell.needsUpdate = aAl.needsUpdate = true; },
      alpha(i, al) { if (aAl.array[i] !== al) { aAl.array[i] = al; aAl.needsUpdate = true; } },
      pos(i, x, y, z, sx, sy) { const e = mesh.instanceMatrix.array, o = i * 16; e[o] = sx; e[o + 5] = sy; e[o + 10] = 1; e[o + 12] = x; e[o + 13] = y; e[o + 14] = z; e[o + 15] = 1; },
      done(n, t) { mesh.count = n; mesh.instanceMatrix.needsUpdate = true; mat.uniforms.uT.value = t; } };
  }
  /* soft generic shadows for "a giant is still waiting": never the shape of a real kind */
  function ghostCell(F, k) { return F.cell('~ghost' + k, (g, x, y, w, h) => { g.fillStyle = '#fff'; g.beginPath();
    if (k) { g.ellipse(x + w * .5, y + h * .5, w * .34, h * .3, 0, 0, TAU); g.moveTo(x + w * .18, y + h * .5); g.lineTo(x + w * .02, y + h * .58); g.lineTo(x + w * .2, y + h * .56); }
    else { g.ellipse(x + w * .55, y + h * .52, w * .38, h * .2, 0, 0, TAU); g.moveTo(x + w * .22, y + h * .52); g.lineTo(x + w * .02, y + h * .2); g.lineTo(x + w * .1, y + h * .52); g.lineTo(x + w * .02, y + h * .86); g.closePath(); g.moveTo(x + w * .5, y + h * .36); g.lineTo(x + w * .58, y + h * .06); g.lineTo(x + w * .7, y + h * .36); }
    g.fill(); }); }

  /* ---------- the family's data, as the rooms want it ---------- */
  function fam() { return T.fam(); }
  function people() {   /* who has given at least one thing, each with a badge */
    const rows = fam().rows.filter(r => (r.ids || []).some(thing)).slice().sort((a, b) => (b.me ? 1 : 0) - (a.me ? 1 : 0) || String(a.name).localeCompare(String(b.name)));
    return rows.map((r, i) => ({ name: r.name, me: !!r.me, n: r.ids.filter(thing).length, col: BADGE[i % BADGE.length], ch: (String(r.name).trim()[0] || '?').toUpperCase() }));
  }
  function wallOrder() { const out = []; for (const w of WALL_W) for (const f of X.FISH) if (f.water === w) out.push(f.id); for (const f of X.FISH) if (!WALL_W.includes(f.water)) out.push(f.id); for (const f of Object.values(X.FINDS)) if (f.kind === 'creature') out.push(f.id); return out; }
  const bandOf = id => X.BYID[id] ? X.BYID[id].water : 'crit';
  /* "new": given since this device last walked out of the aquarium (markFresh / markSeen, at the end of the file) */
  let fresh = new Set();
  const seenKey = () => 'nibblenook-famseen-' + (window.ONLINE && ONLINE.myId ? ONLINE.myId() : 'me');
  /* the rooms redraw their collections when this number changes: after any change to the family's gifts, or to what counts as new */
  let ver = 1; const dataKey = () => ver;

  /* a few real 3D fish swimming loops inside a box (the Riverbank, the jelly column): at most `cap` at once, the rest take turns */
  function swimBox(parent, cap, o) {
    const b = { list: [], out: [], wait: [], hold: null, at: 0, models: new Map() };
    const mdl = id => { let m = b.models.get(id); if (!m) { try { m = NNFishArt.model(X.BYID[id]); } catch (e) { return null; } b.models.set(id, m); } return m; };
    function push(id) { const m = mdl(id); if (!m) return; const f = X.BYID[id], i = b.out.length, sc = o.len ? o.len(f) : 1; m.scale.setScalar(sc); parent.add(m);
      b.out.push({ id, m, ph: fr(i * .618 + id.length * .13) * TAU, sp: (.22 + fr(i * .37) * .2) * (i % 2 ? 1 : -1), y: o.y0 + (o.y1 - o.y0) * fr(i * .381 + .15), ax: o.ax * (.55 + fr(i * .29) * .45), az: o.az * (.5 + fr(i * .53) * .5) }); }
    b.set = ids => { for (const s of b.out) parent.remove(s.m); b.out = []; b.wait = []; b.list = ids.slice(); for (const id of ids) { if (b.out.length < cap) push(id); else b.wait.push(id); } };
    b.bring = id => { b.hold = id || null; if (!id || b.out.some(s => s.id === id)) return; const k = b.wait.indexOf(id); if (k < 0) return; b.wait.splice(k, 1); const old = b.out.shift(); if (old) { parent.remove(old.m); b.wait.push(old.id); } push(id); };
    b.update = t => { if (b.wait.length && t > b.at) { b.at = t + 13; const k = b.out.findIndex(s => s.id !== b.hold); if (k >= 0 && b.at > 13) { const old = b.out.splice(k, 1)[0]; parent.remove(old.m); b.wait.push(old.id); push(b.wait.shift()); } }
      for (const s of b.out) { const a = s.ph + t * s.sp, dx = -Math.sin(a) * s.ax * s.sp, dz = Math.cos(a) * s.az * s.sp; s.m.position.set((o.x || 0) + Math.cos(a) * s.ax, s.y + Math.sin(a * 1.7) * .12, (o.z || 0) + Math.sin(a) * s.az); s.m.rotation.y = Math.atan2(-dz, dx); NNFishArt.swim(s.m, t + s.ph, 1); } };
    b.objs = () => b.out.map(s => ({ id: s.id, o: s.m }));
    return b;
  }
  /* door arch on a side wall: a warm glow in the opening and a hanging sign that says where it leads */
  function sideDoor(scene, parts, x, z, text, warm) {
    const s = x < 0 ? 1 : -1;
    parts.push(part(box(.5, 4.6, .5), x, 2.3, z - 1.5, { c: '#3a2416' }), part(box(.5, 4.6, .5), x, 2.3, z + 1.5, { c: '#3a2416' }), part(box(.6, .5, 3.6), x, 4.7, z, { c: '#4a2e1a' }), part(box(.08, 1.1, .08), x + s * 1.2, 4.2, z, { c: '#2a1a10' }), part(box(1.3, .08, .08), x + s * .6, 4.72, z, { c: '#2a1a10' }));
    const glow = plane(2.6, 4.4, bas({ map: glowDoorTex(), color: warm || '#ffd9a0', fog: false }), x + s * .02, 2.2, z, 0, s * Math.PI / 2); scene.add(glow);
    const l = label(text, { h: .62, bg: '#f6e6b4', fg: '#4a3526', border: '#4a3526' }); l.position.set(x + s * 1.25, 3.45, z); scene.add(l);
  }
  let _gd = null; const glowDoorTex = () => _gd || (_gd = ctex(32, 64, (g, w, h) => { const r = g.createLinearGradient(0, 0, 0, h); r.addColorStop(0, '#fff4d8'); r.addColorStop(.6, '#f0b060'); r.addColorStop(1, '#a8602a'); g.fillStyle = r; g.fillRect(0, 0, w, h); }));

  /* ================= the Great Tank hall ================= */
  const HALL = { GZ: -5.6, X0: -10.5, X1: 10.5, Y0: 1.0, YS: 6.3, YT: 9.7 };
  function archPath(p, x0, x1, y0, ys, yt) { p.moveTo(x0, y0); p.lineTo(x1, y0); p.lineTo(x1, ys); p.absellipse((x0 + x1) / 2, ys, (x1 - x0) / 2, yt - ys, 0, Math.PI, false); p.lineTo(x0, y0); return p; }
  const fitD = (half, min, max) => clamp(half / (Math.tan(X.cam.fov * Math.PI / 360) * X.cam.aspect), min, max);
  function buildHall() {
    const scene = new THREE.Scene(); scene.background = new THREE.Color('#0a101c'); scene.fog = new THREE.Fog('#1b68a6', 22, 56);
    scene.add(new THREE.HemisphereLight('#d6eeff', '#2c4666', 2.0)); const sun = new THREE.DirectionalLight('#ffffff', 1.5); sun.position.set(3, 14, 8); scene.add(sun);
    const H = HALL, R = { scene, faded: true, kind: 'aqua' };
    /* --- the dark timber gallery --- */
    const ft = slateTex().clone(); ft.repeat.set(16, 24); ft.needsUpdate = true; add(scene, plane(40, 60, bas({ map: ft, color: '#aab8d0', fog: false }), 0, 0, 24.4, -Math.PI / 2));
    const wt = woodTex().clone(); wt.repeat.set(.3, .3); wt.needsUpdate = true;
    const ws = new THREE.Shape(); ws.moveTo(-17, 0); ws.lineTo(17, 0); ws.lineTo(17, 11.7); ws.lineTo(-17, 11.7); ws.lineTo(-17, 0); ws.holes.push(archPath(new THREE.Path(), H.X0, H.X1, H.Y0, H.YS, H.YT));
    const wall = new THREE.Mesh(new THREE.ShapeGeometry(ws, 28), bas({ map: wt, color: '#6f6058', fog: false })); wall.position.z = H.GZ; scene.add(wall);
    const ts = archPath(new THREE.Shape(), H.X0 - .5, H.X1 + .5, H.Y0 - .32, H.YS, H.YT + .5); ts.holes.push(archPath(new THREE.Path(), H.X0, H.X1, H.Y0, H.YS, H.YT));
    const trim = new THREE.Mesh(new THREE.ShapeGeometry(ts, 28), bas({ map: wt, color: '#e8b46a', fog: false })); trim.position.z = H.GZ + .06; scene.add(trim);
    const sw = woodTex().clone(); sw.repeat.set(4, 3); sw.needsUpdate = true; const swm = bas({ map: sw, color: '#54463e', fog: false });
    scene.add(plane(14, 11.7, swm, -15.6, 5.85, 1.4, 0, Math.PI / 2), plane(14, 11.7, swm, 15.6, 5.85, 1.4, 0, -Math.PI / 2), plane(34, 60, bas({ color: '#120c08', fog: false }), 0, 11.7, 24, Math.PI / 2));
    const plq = ctex(512, 72, (g, w, h) => { g.fillStyle = '#4a3020'; g.fillRect(0, 0, w, h); const r = g.createLinearGradient(0, 0, 0, h); r.addColorStop(0, '#f6dc8a'); r.addColorStop(1, '#c89a3a'); g.fillStyle = r; g.fillRect(6, 6, w - 12, h - 12); g.strokeStyle = '#7a5520'; g.lineWidth = 2; g.strokeRect(11, 11, w - 22, h - 22); g.fillStyle = '#4a3020'; g.font = 'bold 38px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('THE GREAT TANK', w / 2, h / 2 + 2); });
    scene.add(plane(5.6, .79, bas({ map: plq, fog: false }), 0, 10.72, H.GZ + .08));
    const P = [];   /* props: everything timber and brass in one mesh */
    P.push(part(box(22.4, .34, .7), 0, H.Y0 - .17, H.GZ + .3, { c: '#8a5a30' }), part(box(22, H.Y0 - .34, .5), 0, (H.Y0 - .34) / 2, H.GZ + .25, { c: '#3a2416' }));
    for (const z of [-2, 2.5, 7]) P.push(part(box(32, .5, .6), 0, 11.4, z, { c: '#2a1a10' }));
    const bench = x => { P.push(part(box(3.6, .16, .9), x, .62, -1.7, { c: '#9a6a3c' }), part(box(.2, .56, .8), x - 1.5, .28, -1.7, { c: '#5a3a22' }), part(box(.2, .56, .8), x + 1.5, .28, -1.7, { c: '#5a3a22' })); R.colliders.push({ x0: x - 1.9, x1: x + 1.9, z0: -2.25, z1: -1.15 }); };
    R.colliders = []; bench(-5); bench(5);
    /* stairs up (east) and the way to the gallery (west) */
    for (let i = 0; i < 5; i++) P.push(part(box(.6, .28 * (i + 1), 2.6), 13.3 + i * .55, .14 * (i + 1), -.6, { c: i % 2 ? '#7a5030' : '#8a5a36' }));
    sideDoor(scene, P, 15.45, -.6, 'Surface Walk  ▲', '#ffe2b0'); sideDoor(scene, P, -15.45, -.4, '◀  Family Gallery', '#ffd49a');
    /* the Giving Pool */
    const GP = { x: 9.2, z: .2 }; R.pool = GP;
    P.push(part(cyl(1.35, 1.5, .7, 20), GP.x, .35, GP.z, { c: '#6a7c94', c2: '#93a6be' }), part(new THREE.TorusGeometry(1.3, .12, 6, 22), GP.x, .7, GP.z, { rx: Math.PI / 2, c: '#d8a848' }));
    R.colliders.push({ x0: GP.x - 1.3, x1: GP.x + 1.3, z0: GP.z - 1.3, z1: GP.z + 1.3 });
    const poolW = new THREE.Mesh(new THREE.CircleGeometry(1.22, 24), bas({ map: glowTex(), color: '#7fe4ff', fog: false })); poolW.rotation.x = -Math.PI / 2; poolW.position.set(GP.x, .72, GP.z); scene.add(poolW);
    const gpl = label('Giving Pool', { h: .5, bg: '#f6e6b4', fg: '#4a3526', border: '#4a3526' }); gpl.position.set(GP.x, 2.0, GP.z); scene.add(gpl);
    /* the jelly column */
    const JC = { x: -12.4, z: -2.6, r: 1.15, h: 9.4 }; R.colliders.push({ x0: JC.x - 1.3, x1: JC.x + 1.3, z0: JC.z - 1.3, z1: JC.z + 1.3 });
    P.push(part(cyl(1.4, 1.55, .7, 20), JC.x, .35, JC.z, { c: '#3a2416', c2: '#6a452a' }), part(cyl(1.5, 1.35, .6, 20), JC.x, JC.h + .25, JC.z, { c: '#6a452a', c2: '#3a2416' }), part(new THREE.TorusGeometry(1.22, .1, 6, 22), JC.x, .74, JC.z, { rx: Math.PI / 2, c: '#d8a848' }), part(new THREE.TorusGeometry(1.22, .1, 6, 22), JC.x, JC.h - .08, JC.z, { rx: Math.PI / 2, c: '#d8a848' }));
    scene.add(new THREE.Mesh(merge(P), lam({ vertexColors: true, fog: false })));
    const jGlass = new THREE.Mesh(new THREE.CylinderGeometry(JC.r, JC.r, JC.h - .8, 20, 1, true), bas({ map: ctex(32, 128, (g, w, h) => { const r = g.createLinearGradient(0, 0, w, 0); r.addColorStop(0, 'rgba(255,255,255,.9)'); r.addColorStop(.25, 'rgba(255,255,255,.45)'); r.addColorStop(.5, 'rgba(255,255,255,.75)'); r.addColorStop(.8, 'rgba(255,255,255,.4)'); r.addColorStop(1, 'rgba(255,255,255,.9)'); g.fillStyle = r; g.fillRect(0, 0, w, h); }), transparent: true, opacity: .5, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
    jGlass.position.set(JC.x, .7 + (JC.h - .8) / 2, JC.z); add(scene, jGlass, 6);
    const jN = 18, jPos = new Float32Array(jN * 3), jGeo = new THREE.BufferGeometry(); jGeo.setAttribute('position', new THREE.BufferAttribute(jPos, 3));
    const jTex = ctex(64, 64, (g, s) => { g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.ellipse(32, 26, 20, 17, 0, Math.PI, 0); g.quadraticCurveTo(44, 32, 38, 30); g.quadraticCurveTo(32, 34, 26, 30); g.quadraticCurveTo(20, 32, 12, 26); g.fill(); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 2.5; for (const x of [18, 25, 32, 39, 46]) { g.beginPath(); g.moveTo(x, 30); g.quadraticCurveTo(x + (x % 2 ? 4 : -4), 44, x, 58); g.stroke(); } });
    const jMat = new THREE.PointsMaterial({ map: jTex, size: 1.1, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, sizeAttenuation: true });
    const jPts = new THREE.Points(jGeo, jMat); jPts.frustumCulled = false; add(scene, jPts, 7);
    const jGlow = new THREE.Mesh(new THREE.CircleGeometry(4.2, 20), bas({ map: glowTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, opacity: .5 })); jGlow.rotation.x = -Math.PI / 2; jGlow.position.set(JC.x, .03, JC.z); add(scene, jGlow, 2);
    const jBox = swimBox(scene, 3, { x: JC.x, z: JC.z, ax: .55, az: .55, y0: 2.2, y1: 7.6, len: () => .8 });
    /* blue light spilling out of the tank onto the floor */
    const spillT = ctex(256, 128, (g, w, h) => { const r = g.createLinearGradient(0, 0, 0, h); r.addColorStop(0, 'rgba(255,255,255,.85)'); r.addColorStop(.5, 'rgba(255,255,255,.3)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'destination-out'; const e = g.createLinearGradient(0, 0, w, 0); e.addColorStop(0, 'rgba(0,0,0,1)'); e.addColorStop(.12, 'rgba(0,0,0,0)'); e.addColorStop(.88, 'rgba(0,0,0,0)'); e.addColorStop(1, 'rgba(0,0,0,1)'); g.fillStyle = e; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over'; g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = 2; for (let i = 0; i < 46; i++) { const x = Math.random() * w, y = Math.random() * h * .8; g.globalAlpha = 1 - y / h; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + 10, y - 8, x + 22, y + 8, x + 34, y); g.stroke(); } });
    const spill = plane(26, 11, bas({ map: spillT, color: '#3fa8ff', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, opacity: .8 }), 0, .02, 0, -Math.PI / 2); add(scene, spill, 1);
    /* --- inside the tank --- */
    const TZ0 = -6.2, TZ1 = -16.4, SY = .92;
    const back = ctex(512, 256, (g, w, h) => { const r = g.createLinearGradient(0, 0, 0, h); r.addColorStop(0, '#9be4fb'); r.addColorStop(.16, '#4fb4e6'); r.addColorStop(.6, '#226fae'); r.addColorStop(1, '#0f3f72'); g.fillStyle = r; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 9; i++) { const x = 30 + i * 56 + Math.random() * 20, ww = 14 + Math.random() * 26; const s = g.createLinearGradient(0, 0, 0, h * .85); s.addColorStop(0, 'rgba(220,250,255,.28)'); s.addColorStop(1, 'rgba(220,250,255,0)'); g.fillStyle = s; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + ww, 0); g.lineTo(x + ww - 40, h * .85); g.lineTo(x - 60, h * .85); g.fill(); }
      g.fillStyle = 'rgba(12,52,96,.5)'; for (let i = 0; i < 7; i++) { const x = Math.random() * w, rr = 30 + Math.random() * 50; g.beginPath(); g.ellipse(x, h + 6, rr * 1.5, rr, 0, 0, TAU); g.fill(); } });
    scene.add(plane(44, 15, bas({ map: back, fog: false }), 0, 7.5, TZ1 - .1));
    const st = X.Wd.TX.sand.clone(); st.wrapS = st.wrapT = THREE.RepeatWrapping; st.repeat.set(9, 3); st.needsUpdate = true; scene.add(plane(36, 10.4, lam({ map: st, color: '#a8d4ee' }), 0, SY, -11.3, -Math.PI / 2));
    const rk = [], rock = (x, y, z, r, sy, c) => rk.push(part(blob(r, 1), x, y, z, { sy: sy || .8, sx: 1 + fr(x * 7.3) * .3, ry: fr(x * 3.1 + z) * 6, c: c || '#4f6f8e', c2: '#a9c8dc' }));
    /* the rock arch stands well to the left and at the back: the middle of the tank stays open water */
    for (let i = 0; i < 5; i++) { rock(-9.9 + fr(i * .7) * .7, SY + .5 + i * 1.0, -13.4, 1.25 - i * .08, 1); rock(-5.6 - fr(i * .3) * .5, SY + .4 + i * .95, -13, 1.1 - i * .07, 1); }
    for (let i = 0; i < 6; i++) rock(-9.6 + i * .78, 6.0 + Math.sin(i / 5 * Math.PI) * .55, -13.2, 1.0 + fr(i * .4) * .25, .75);
    for (const [x, z, r] of [[-11.5, -9, 1.2], [-3.4, -14.6, .9], [3.6, -14.8, 1.3], [8.6, -12.4, 1.1], [11.4, -9.5, 1.4], [10.2, -14.2, 1.7], [-12.6, -14, 1.6], [1, -15.4, .8]]) rock(x, SY + r * .3, z, r, .7);
    scene.add(new THREE.Mesh(merge(rk), lam({ vertexColors: true })));
    const kp = [], kelp = (x, z, h, c) => { const g = new THREE.PlaneGeometry(.42, h, 1, 7), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = (p.getY(i) + h / 2) / h; p.setX(i, p.getX(i) * (1.15 - k * .8) + Math.sin(k * 5 + x * 3) * .28 * k); p.setZ(i, Math.cos(k * 4 + z) * .16 * k); } g.computeVertexNormals(); kp.push(part(g, x, SY + h / 2, z, { ry: fr(x * 5.7) * 1.2 - .6, c: c ? '#1d6a4a' : '#22794a', c2: c ? '#6fd08a' : '#9ee07a' })); };
    for (let i = 0; i < 26; i++) kelp(5.4 + fr(i * .618) * 5.6, -11.6 - fr(i * .381) * 4.2, 3.2 + fr(i * .73) * 4.2, i % 2);
    for (let i = 0; i < 7; i++) kelp(-12.4 + fr(i * .618) * 1.8, -10.4 - fr(i * .381) * 3, 2.4 + fr(i * .73) * 2.6, i % 2);
    const kelpM = new THREE.Mesh(merge(kp), lam({ vertexColors: true, side: THREE.DoubleSide })); scene.add(kelpM);
    /* coral: a few pieces from the start; the whole garden grows at the 130 milestone */
    const CC = ['#ff7f8a', '#ffb05a', '#f6e06a', '#c58af0', '#6fd8d0', '#ff9ac4', '#7fb0ff'];
    const coral = (list, x, z, k, s) => { const c = CC[k % CC.length], y = SY;
      if (k % 4 === 0) list.push(part(blob(.5 * s, 1), x, y + .22 * s, z, { sy: .7, c: '#b8506a', c2: c }));
      else if (k % 4 === 1) for (let j = 0; j < 5; j++) list.push(part(cyl(.05 * s, .09 * s, (.7 + fr(j * .4 + k) * .6) * s, 5), x + (j - 2) * .13 * s, y + .4 * s, z + fr(j * .7) * .2, { rz: (j - 2) * -.22, rx: fr(j * .3 + k) * .5 - .25, c: '#7a4a8a', c2: c }));
      else if (k % 4 === 2) list.push(part(new THREE.CircleGeometry(.62 * s, 9, 0, Math.PI), x, y + .1, z, { ry: fr(k * .37) - .5, c: '#a84a5a', c2: c }), part(cyl(.05, .07, .3, 5), x, y + .1, z, { c: '#7a4a4a' }));
      else for (let j = 0; j < 3; j++) list.push(part(cyl(.2 * s, .13 * s, (.5 + j * .28) * s, 7, true), x + (j - 1) * .34 * s, y + (.25 + j * .14) * s, z + (j % 2) * .2, { c: '#8a5a2a', c2: c })); };
    const c0 = [], c1 = []; [[-8.6, -7.4, 0], [8.8, -7.6, 1], [-2.6, -8.2, 2], [4.9, -7.2, 3]].forEach(([x, z, k]) => coral(c0, x, z, k, .9));
    for (let i = 0; i < 34; i++) { const x = -11 + fr(i * .618) * 22, z = -6.9 - fr(i * .381) * (Math.abs(x) > 5 ? 4.6 : 2.2); coral(c1, x, z, i + 1, (.8 + fr(i * .29) * .9) * (Math.abs(x) > 5 ? 1.25 : .8)); }
    const cm = lam({ vertexColors: true, side: THREE.DoubleSide }); scene.add(new THREE.Mesh(merge(c0), cm)); const garden = new THREE.Mesh(merge(c1), cm); scene.add(garden);
    /* light shafts and bubbles */
    const sh = [], shT = ctex(32, 128, (g, w, h) => { const r = g.createLinearGradient(0, 0, 0, h); r.addColorStop(0, 'rgba(255,255,255,.9)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h); const e = g.createLinearGradient(0, 0, w, 0); e.addColorStop(0, 'rgba(0,0,0,1)'); e.addColorStop(.5, 'rgba(0,0,0,0)'); e.addColorStop(1, 'rgba(0,0,0,1)'); g.globalCompositeOperation = 'destination-out'; g.fillStyle = e; g.fillRect(0, 0, w, h); });
    for (let i = 0; i < 7; i++) sh.push(part(new THREE.PlaneGeometry(1.2 + fr(i * .4) * 1.6, 9.5), -9.5 + i * 3.1 + fr(i * .7), 5.4, -9 - fr(i * .618) * 5, { rz: .16 + fr(i * .3) * .1 }));
    const shafts = new THREE.Mesh(merge(sh), bas({ map: shT, color: '#bfeaff', transparent: true, opacity: .2, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); add(scene, shafts, 8);
    const bN = 40, bPos = new Float32Array(bN * 3), bGeo = new THREE.BufferGeometry(); bGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3));
    const bub = new THREE.Points(bGeo, new THREE.PointsMaterial({ map: ctex(32, 32, (g, s) => { g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 2.5; g.beginPath(); g.arc(16, 16, 11, 0, TAU); g.stroke(); g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.arc(12, 11, 3, 0, TAU); g.fill(); }), size: .22, transparent: true, depthWrite: false, opacity: .7 })); bub.frustumCulled = false; add(scene, bub, 9);
    const sheen = plane(21, 8.8, bas({ map: ctex(128, 64, (g, w, h) => { const r = g.createLinearGradient(0, 0, w, h); r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(.3, 'rgba(255,255,255,.5)'); r.addColorStop(.38, 'rgba(255,255,255,0)'); r.addColorStop(.62, 'rgba(255,255,255,0)'); r.addColorStop(.7, 'rgba(255,255,255,.3)'); r.addColorStop(.76, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h); }), transparent: true, opacity: .07, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), 0, 5.3, H.GZ - .12); add(scene, sheen, 12);

    /* --- everything that swims --- */
    const F = makeFlats(240, 2048, 2048, '#2a7fc0', 20, 40); add(scene, F.mesh, 4);
    const models = new Map(), mdl = id => { let m = models.get(id); if (!m) { const gd = fam().gold.has(id); try { m = NNFishArt.model(X.BYID[id], gd); } catch (e) { return null; } m.userData.gold = gd; models.set(id, m); } return m; };
    const gLen = f => f.id === X.BIG_ID ? 7 : 3 + 3.4 * clamp((avg(f) - 80) / 400, 0, 1), mLen = f => 1.5 + 1.1 * clamp((avg(f) - 25) / 85, 0, 1), sLen = f => cls(f) === 'm' ? 1.15 + .5 * clamp((avg(f) - 25) / 85, 0, 1) : .72 + .3 * clamp(avg(f) / 28, 0, 1);
    const LANES = [{ y: 5.5, z: -9.0, dir: 1 }, { y: 3.0, z: -8.2, dir: -1 }, { y: 7.5, z: -10.2, dir: 1 }, { y: 4.3, z: -11.0, dir: -1 }];
    let key = null, giants = [], meds = [], pool = [], gq = 0, mq = 0, pq = 0, heroes = [], slots = [], ghosts = [], feat = null, lanesOn = 3, t0 = 0, heroAt = 0, slotAt = 0, freshAt = 0, freshI = 0, stops = null, counter = { scene }, parade = false;
    const outG = id => LANES.some(l => l.cur && l.cur.id === id) || (feat && feat.id === id);
    function launch(l, t, id, x) {
      if (!id) { for (let k = 0; k < giants.length && !id; k++) { const c = giants[(gq + k) % giants.length]; if (!outG(c)) { id = c; gq = (gq + k + 1) % giants.length; } } }
      if (!id) { l.next = t + 4; return; } const m = mdl(id); if (!m) { l.next = t + 4; return; } const f = X.BYID[id], len = gLen(f); m.scale.setScalar(len); scene.add(m);
      const flatish = /ray|flat/.test(f.art.body); l.cur = { id, m, len, x: x != null ? x : -l.dir * (13.5 + len / 2), sp: (parade ? 1.25 : 1.05 + fr(id.length * .37) * .5), roll: flatish ? .75 : .1, ph: fr(id.length * .61) * 6 };
    }
    function land(l) { if (l.cur) { scene.remove(l.cur.m); l.cur = null; } }
    function setFeat(id, why, t) {
      if (feat && feat.id === id) { feat.why = why; return; } if (feat) { scene.remove(feat.m); if (feat.tag) scene.remove(feat.tag); feat = null; } if (!id) return;
      for (const l of LANES) if (l.cur && l.cur.id === id) { if (why === 'bring') return; land(l); l.next = t + 3; } for (let i = heroes.length - 1; i >= 0; i--) if (heroes[i].id === id) { scene.remove(heroes[i].m); heroes.splice(i, 1); }
      const m = mdl(id); if (!m) return; const f = X.BYID[id], c = cls(f); m.scale.setScalar(c === 'g' ? 3.2 : c === 'm' ? 2.1 : 1.6); scene.add(m); feat = { id, m, why, a: -1.2 };
      if (why === 'new') { const by = (fam().by[id] || [])[0]; feat.tag = label(`✨ New${by ? ' · from ' + by : ''}`, { h: .46, bg: '#f0a83a', fg: '#4a3526', border: '#4a3526' }); scene.add(feat.tag); }
    }
    function addHero(t) { for (let k = 0; k < meds.length; k++) { const id = meds[(mq + k) % meds.length]; if (heroes.some(h => h.id === id) || (feat && feat.id === id)) continue; mq = (mq + k + 1) % meds.length; const m = mdl(id); if (!m) continue; const i = heroes.n = (heroes.n || 0) + 1, f = X.BYID[id]; m.scale.setScalar(mLen(f)); scene.add(m);
      heroes.push({ id, m, cx: -7.5 + fr(i * .618) * 15, cy: 2.3 + fr(i * .381) * 5.2, cz: -9.4 - fr(i * .7) * 1.2, ax: 2.2 + fr(i * .23) * 1.6, az: .7, ph: fr(i * .47) * TAU, sp: (.2 + fr(i * .31) * .16) * (i % 2 ? 1 : -1) }); return; } }
    function fillSlot(s, id) { const f = X.BYID[id], med = cls(f) === 'm'; s.id = id; s.len = sLen(f); s.rect = F.fish(f); s.n = Math.min(s.cap, med ? (pool.length < 10 ? 2 : 1) : s.capS); for (let j = 0; j < s.cap; j++) F.put(s.i0 + j, s.rect, 0); }
    function restock(t) {
      const d = fam(), ids = [...d.ids].filter(id => X.BYID[id]); parade = d.level >= 12; lanesOn = parade ? 4 : 3;
      giants = ids.filter(id => cls(X.BYID[id]) === 'g'); meds = ids.filter(id => cls(X.BYID[id]) === 'm'); pool = ids.filter(id => cls(X.BYID[id]) !== 'g');
      for (const l of LANES) { land(l); } for (const h of heroes) scene.remove(h.m); heroes = []; heroes.n = 0; setFeat(null); gq = mq = pq = 0;
      for (const [id, m] of models) if (!!m.userData.gold !== d.gold.has(id)) models.delete(id);
      LANES.forEach((l, i) => { l.next = i < lanesOn ? t + i * 6 : 1e12; }); if (giants.length) launch(LANES[0], t, null, -5.5); if (giants.length > 1) launch(LANES[1], t, null, 9);
      for (let i = 0; i < Math.min(6, meds.length); i++) addHero(t); heroAt = t + 12;
      /* schools: few kinds means bigger schools, so a young collection never looks lonely */
      const smalls = pool.filter(id => cls(X.BYID[id]) === 's').length, capS = smalls <= 6 ? 7 : smalls <= 12 ? 5 : smalls <= 20 ? 4 : 3, nS = pool.length <= 10 ? pool.length * 2 : Math.min(pool.length, 34); slots = []; let i0 = 0; for (let i = 0; i < 240; i++) { F.alpha(i, 0); F.pos(i, 0, 0, 0, 0, 0); }
      for (let i = 0; i < nS; i++) { const s = { i0, cap: 7, capS, hx: -9.6 + fr(i * .618 + .1) * 19.2, hy: 1.9 + fr(i * .381 + .3) * 6.5, hz: -11.2 - fr(i * .737) * 4, ax: 2.4 + fr(i * .29) * 2.8, w: .11 + fr(i * .53) * .13, ph: fr(i * .47) * TAU, al: 0, to: 1, o: new THREE.Object3D() }; i0 += 7; if (s.hx < -4 && s.hx > -11 && s.hz < -12.4 && s.hy < 6.6) s.hz = -11.2 - fr(i * .737) * 1.1; fillSlot(s, pool[pq++ % pool.length]); slots.push(s); }
      slotAt = t + 9;
      const allG = X.FISH.filter(f => cls(f) === 'g').length, nGh = giants.length >= allG ? 0 : giants.length < 3 ? 2 : 1; ghosts = [];
      for (let k = 0; k < nGh; k++) { const i = 238 + k; F.put(i, ghostCell(F, k), -.36); ghosts.push({ i, y: 4.4 + k * 2.3, sp: .28 + k * .09, ph: k * 2.6 + 1, len: 6.4 - k * 1.2 }); } for (let k = nGh; k < 2; k++) F.alpha(238 + k, 0);
      garden.visible = d.level >= 8; freshAt = 0;
      const n = d.ids.size, nx = d.MILE[d.level];
      setLabel(counter, 'l', n ? `${n} kind${n > 1 ? 's' : ''} live here${nx ? ` · ${nx - n} more for: ${d.MNAME[d.level]}` : ' · every kind there is!'}` : 'Waiting for the family\u2019s first fish', { h: .42 }, -6.2, H.Y0 - .17, H.GZ + .7);
      setLabel(counter, 'j', 'Lights up at 100 kinds', { h: .36 }, JC.x, 1.25, JC.z + 1.3); counter.j.visible = d.level < 7;
      jBox.set(ids.filter(id => X.BYID[id].art.body === 'jelly'));
      stops = null;
    }
    R.bring = id => { const t = G.t; if (!id) { if (feat && feat.why === 'bring') { setFeat(null); freshAt = 0; } return; } if (LANES.some(l => l.cur && l.cur.id === id) || heroes.some(h => h.id === id)) { if (feat && feat.why === 'bring') setFeat(null); return; } setFeat(id, 'bring', t); };
    R.objs = () => { const o = []; if (feat) o.push({ id: feat.id, o: feat.m }); for (const l of LANES) if (l.cur) o.push({ id: l.cur.id, o: l.cur.m }); for (const h of heroes) o.push({ id: h.id, o: h.m }); for (const s of slots) if (!o.some(x => x.id === s.id)) o.push({ id: s.id, o: s.o }); return o; };
    R.update = (dt, t) => {
      const d = fam(), k = dataKey(); if (k !== key) { key = k; restock(t); }
      /* giants: one always on its way across the open middle */
      for (let i = 0; i < LANES.length; i++) { const l = LANES[i]; if (!l.cur) { if (t >= l.next && giants.length) launch(l, t); continue; } const c = l.cur; c.x += l.dir * c.sp * dt; c.m.position.set(c.x, l.y + Math.sin(t * .35 + c.ph) * .45, l.z); c.m.rotation.set(c.roll, l.dir > 0 ? 0 : Math.PI, 0); NNFishArt.swim(c.m, t + c.ph, .7);
        if (Math.abs(c.x) > 14 + c.len / 2 && c.x * l.dir > 0) { land(l); l.next = t + (parade ? .5 : 1.5 + fr(t) * 3); } }
      /* the middle-sized: real fish, nearer the glass, taking turns */
      if (t > heroAt && meds.length > heroes.length) { heroAt = t + 12; const old = heroes.shift(); if (old) scene.remove(old.m); addHero(t); }
      for (const h of heroes) { const a = h.ph + t * h.sp, dx = -Math.sin(a) * h.ax * h.sp, dz = Math.cos(a) * h.az * h.sp; h.m.position.set(h.cx + Math.cos(a) * h.ax, h.cy + Math.sin(a * 1.6) * .25, h.cz + Math.sin(a) * h.az); h.m.rotation.y = Math.atan2(-dz, dx); NNFishArt.swim(h.m, t + h.ph, 1); }
      /* the newest gift keeps near the glass for a while, so everyone sees what just arrived */
      if ((!feat || feat.why === 'new') && fresh.size && t > freshAt) { freshAt = t + 22; const l = [...fresh].filter(id => X.BYID[id]); if (l.length) setFeat(l[freshI++ % l.length], 'new', t); }
      if (feat) { feat.a += dt * .3; const a = feat.a, x = Math.sin(a) * 3.6, z = -7.5 + Math.sin(a * 2) * .5, vx = Math.cos(a) * 3.6, vz = Math.cos(a * 2); feat.m.position.set((G.view ? 0 : clamp(G.px * .5, -5, 5)) + x, 3.3 + Math.sin(a * 1.3) * .6, z); feat.m.rotation.y = Math.atan2(-vz, vx); NNFishArt.swim(feat.m, t, 1); if (feat.tag) { feat.tag.position.copy(feat.m.position); feat.tag.position.y += feat.m.scale.x * .42 + .5; feat.tag.visible = !G.view; } }
      /* the schools, far back in the haze */
      if (t > slotAt && pool.length > slots.length) { slotAt = t + 6; const s = slots[Math.floor(fr(t * .37) * slots.length)]; if (s && s.to === 1) s.to = 0; }
      for (const s of slots) {
        if (s.al !== s.to) { s.al = s.to > s.al ? Math.min(s.to, s.al + dt * 1.4) : Math.max(s.to, s.al - dt * 1.4); if (s.al === 0 && s.to === 0) { let id = s.id; for (let q = 0; q < pool.length; q++) { const c = pool[pq++ % pool.length]; if (!slots.some(x => x.id === c)) { id = c; break; } } fillSlot(s, id); s.to = 1; } for (let j = 0; j < s.n; j++) F.alpha(s.i0 + j, s.al); }
        const a = s.ph + t * s.w, cx = s.hx + Math.sin(a) * s.ax, cy = s.hy + Math.sin(a * 1.7 + s.ph) * .45, dir = clamp(Math.cos(a) * 7, -1, 1); s.o.position.set(cx, cy, s.hz);
        for (let j = 0; j < 7; j++) { if (j >= s.n) { F.pos(s.i0 + j, 0, 0, 0, 0, 0); continue; } const ox = (fr(j * .618 + s.i0 * .13) - .5) * s.len * 3.6, oy = (fr(j * .41 + s.i0 * .7) - .5) * s.len * 2, w = Math.sin(t * .9 + j * 1.7 + s.ph); F.pos(s.i0 + j, cx + ox * Math.sign(dir || 1) + w * .1, cy + oy + w * .06, s.hz - j * .13, s.len * dir, s.len); } }
      for (const gst of ghosts) { const a = gst.ph + t * gst.sp * .25, dir = clamp(Math.cos(a) * 9, -1, 1); F.pos(gst.i, Math.sin(a) * 8.5, gst.y + Math.sin(a * 2.3) * .5, -15.2, gst.len * dir, gst.len); }
      F.done(240, t);
      /* jelly column: glows and slowly changes colour once the family reaches 100 */
      const lit = d.level >= 7, hue = .52 + .2 * (1 + Math.sin(t * .09)); _c1.setHSL(hue, .75, .62); jMat.color.copy(lit ? _c1 : _c2.set('#7f9cc0')); jMat.opacity = lit ? .95 : .4; jGlass.material.color.copy(lit ? _c2.setHSL(hue, .85, .5) : _c2.set('#2f5f98')); jGlass.material.opacity = lit ? .62 + Math.sin(t * .8) * .08 : .3; jGlow.visible = lit; jGlow.material.color.copy(_c1);
      for (let i = 0; i < jN; i++) { const u = fr(i * .618 + t * (.012 + fr(i * .37) * .012)), a = i * 2.4 + t * .12; jPos[i * 3] = JC.x + Math.cos(a) * (.25 + fr(i * .29) * .6); jPos[i * 3 + 1] = 1 + u * (JC.h - 2) + Math.sin(t * 1.4 + i) * .12; jPos[i * 3 + 2] = JC.z + Math.sin(a) * (.25 + fr(i * .29) * .6); } jGeo.attributes.position.needsUpdate = true; jBox.update(t);
      for (let i = 0; i < bN; i++) { const col = i % 4, u = fr(i * .618 + t * (.05 + fr(i * .3) * .04)); bPos[i * 3] = [-7.6, -1.5, 4.4, 9.6][col] + Math.sin(u * 9 + i) * .25; bPos[i * 3 + 1] = SY + u * 8.6; bPos[i * 3 + 2] = [-10.5, -12.5, -9.5, -13][col]; } bGeo.attributes.position.needsUpdate = true;
      shafts.material.opacity = .17 + Math.sin(t * .5) * .05; shafts.position.x = Math.sin(t * .13) * .5; spill.material.opacity = .7 + Math.sin(t * 1.1) * .08; spillT.offset.x = Math.sin(t * .2) * .02; poolW.material.color.setHSL(.53, .9, .62 + Math.sin(t * 2) * .08); kelpM.rotation.z = Math.sin(t * .45) * .02;
    };
    R.bounds = { x0: -14.4, x1: 14.4, z0: -4.5, z1: 2 };
    R.spawn = { x: 0, z: .2, ry: Math.PI }; R.spawns = { stairs: { x: 12.2, z: -.6, ry: -Math.PI / 2 }, gallery: { x: -12.9, z: -.4, ry: Math.PI / 2 }, pool: { x: GP.x - 1.9, z: GP.z + .4, ry: Math.PI / 2 } };
    R.exit = { x: 0, z: 1.8, r: 1.25 };
    R.doors = [{ x: 13.6, z: -.6, r: 1.6, to: 'aqua:top', at: 'stairs', label: 'Upstairs' }, { x: -14.2, z: -.4, r: 1.7, to: 'aqua:gallery', at: 'hall', label: 'Gallery' }];
    /* low and level, so the tank towers; it eases back as you step away from the glass, so you never walk out of the picture */
    R.look = { yaw: 1, zoomOut: 3.4 };
    R.cam = port => { const k = Math.max(0, G.pz + 3.2); return port ? { yaw: 0, pitch: .03, d: 26 + k * 1.3, tx: clamp(G.px, -9.6, 9.6), ty: 5.0 - k * .2, tz: H.GZ } : { yaw: 0, pitch: .02, d: fitD(11.7, 17, 30) + k * 1.1, tx: clamp(G.px * .62, -7, 7), ty: 4.65 - k * .25, tz: H.GZ }; };
    R.interact = (px, pz) => Math.hypot(px - GP.x, pz - GP.z) < 2.6 ? { label: 'Give', go: () => T.openTank() } : null;
    R.stops = () => { if (stops) return stops; const d = fam(), ids = [...d.ids].filter(id => X.BYID[id]), by = id => (d.by[id] || []).join(', '), jl = ids.filter(id => X.BYID[id].art.body === 'jelly');
      stops = [{ title: 'The Great Tank', things: ids.map(id => ({ id, on: true, by: by(id) })), objs: R.objs, tk: { bring: R.bring }, tap: sheen, near: { x: 0, z: -3.6, r: 2.2 },
          cam: { tx: 0, ty: 5.0, tz: -9.5, yaw: 0, pitch: .03, d: 24.5, dp: 22, fd: 4.2, fdp: 5.6 },
          line: ids.length ? `${ids.length} kind${ids.length > 1 ? 's' : ''} of fish given by the family swim here together. Tap a picture or a fish to follow it and see who gave it.${ids.length > 40 ? ' They take turns: the tank shows some at a time.' : ''}` : 'Two storeys of glass, waiting for the family\u2019s first fish. Give one at the Giving Pool and watch it swim here.' },
        { title: 'The Jelly Column', things: jl.map(id => ({ id, on: true, by: by(id) })), objs: jBox.objs, tk: jBox, tap: jGlass, near: { x: JC.x + 1.2, z: JC.z + 1.6, r: 1.7 },
          cam: { tx: JC.x, ty: 4.6, tz: JC.z, yaw: .25, pitch: .04, d: 13, dp: 15, fd: 3, fdp: 4 },
          line: d.level >= 7 ? 'Floor to ceiling, glowing, and slowly changing colour: the family\u2019s gift to itself for reaching 100 kinds.' + (jl.length ? '' : ' Jellyfish the family gives will drift in here.') : `Dark for now. It lights up when the family has given 100 kinds (${d.ids.size} so far).` }];
      return stops; };
    R.onEnter = () => { markFresh(); key = null; };
    return R;
  }

  /* ================= the Family Gallery: Family Wall, Porthole Wall, Riverbank, Tide Pool ================= */
  const WL = { W: 2048, H: 1024, cols: 25, x0: 64, y0: 166, tw: 76.8, th: 58 };
  const WSHORT = ['Flower rings', 'Lantern strings', 'Fountain', 'Statue', 'Bunting', 'Fireworks', 'Jelly column lit', 'Coral garden', 'Surface lanterns', 'Dome aglow', 'Gold weathervane', 'Grand parade'];
  let _sil = null;
  function picOf(id, dark) {   /* a 128 px picture of a fish or creature; dark = only its shadow */
    const f = thing(id); let p = null; try { p = X.BYID[id] ? NNFishArt.portrait(f, 128, !dark && fam().gold.has(id)) : NNFindArt.portrait(f, 128); } catch (e) { return null; } if (!dark || !p) return p;
    if (!_sil) _sil = document.createElement('canvas'); _sil.width = p.width; _sil.height = p.height; const g = _sil.getContext('2d'); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, p.width, p.height); g.drawImage(p, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#050c14'; g.fillRect(0, 0, p.width, p.height); return _sil;
  }
  function wallBase(g, d, ppl) {
    const W = WL.W, H = WL.H; const r = g.createLinearGradient(0, 0, 0, H); r.addColorStop(0, '#174a5e'); r.addColorStop(1, '#0e2f44'); g.fillStyle = r; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(255,255,255,.05)'; g.lineWidth = 1; for (let x = 0; x < W; x += 19.2) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); } for (let y = 0; y < H; y += 19.2) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.fillStyle = '#fff4d8'; g.font = 'bold 56px Georgia, serif'; g.fillText('Our Family Aquarium', 64, 102);
    let x = 800; for (const p of ppl.slice(0, 5)) { g.fillStyle = p.col; g.beginPath(); g.arc(x + 22, 78, 22, 0, TAU); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke(); g.fillStyle = '#fff'; g.font = 'bold 26px "Trebuchet MS", sans-serif'; g.textAlign = 'center'; g.fillText(p.ch, x + 22, 87); g.textAlign = 'left'; g.fillStyle = '#fff4d8'; g.font = 'bold 27px "Trebuchet MS", sans-serif'; g.fillText(String(p.name).slice(0, 9), x + 52, 76); g.fillStyle = '#f6c860'; g.font = 'bold 19px "Trebuchet MS", sans-serif'; g.fillText(p.n + ' given', x + 52, 101); x += 186; }
    if (!ppl.length) { g.fillStyle = '#bfe0e8'; g.font = 'italic 28px Georgia, serif'; g.fillText('Every tile is waiting. Who will light the first one?', 800, 96); }
    g.textAlign = 'right'; g.fillStyle = '#cfe6ee'; g.font = 'bold 34px Georgia, serif'; g.fillText('of ' + d.total, W - 64, 104); const ow = g.measureText('of ' + d.total).width; g.fillStyle = '#f6c33a'; g.font = 'bold 88px Georgia, serif'; g.fillText(String(d.ids.size), W - 78 - ow, 108);
    /* the milestone rail: reached ones gold, the next one glowing */
    const N = d.MILE.length, rx = i => 120 + i * (W - 240) / (N - 1), ry = 916; g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 6; g.beginPath(); g.moveTo(rx(0), ry); g.lineTo(rx(N - 1), ry); g.stroke();
    if (d.level) { g.strokeStyle = '#f6c33a'; g.beginPath(); g.moveTo(rx(0), ry); g.lineTo(rx(Math.min(N - 1, d.level - 1)), ry); g.stroke(); }
    for (let i = 0; i < N; i++) { const done = i < d.level, next = i === d.level, cx = rx(i);
      if (next) { const gl = g.createRadialGradient(cx, ry, 4, cx, ry, 58); gl.addColorStop(0, 'rgba(255,255,255,.75)'); gl.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gl; g.fillRect(cx - 60, ry - 60, 120, 120); }
      g.fillStyle = done ? '#f6c33a' : next ? '#ffffff' : '#274a5e'; g.beginPath(); g.arc(cx, ry, next ? 27 : 22, 0, TAU); g.fill(); g.strokeStyle = done ? '#8a5a10' : next ? '#f6c33a' : 'rgba(255,255,255,.35)'; g.lineWidth = 3; g.stroke();
      g.textAlign = 'center'; g.fillStyle = done || next ? '#4a3020' : '#9fc0cc'; g.font = 'bold 19px "Trebuchet MS", sans-serif'; g.fillText(i === N - 1 ? 'All' : String(d.MILE[i]), cx, ry + 7);
      g.fillStyle = done ? '#f6dc9a' : next ? '#ffffff' : '#8fb0bc'; g.font = (next ? 'bold 19px' : '16px') + ' "Trebuchet MS", sans-serif'; g.fillText(WSHORT[i] || '', cx, ry + 56);
      if (next) { g.fillStyle = '#ffffff'; g.font = 'bold 20px "Trebuchet MS", sans-serif'; g.fillText(`${d.MILE[i] - d.ids.size} more to go!`, cx, ry - 40); } }
  }
  function wallTile(g, i, id, d, ppl) {
    const x = WL.x0 + (i % WL.cols) * WL.tw, y = WL.y0 + Math.floor(i / WL.cols) * WL.th, w = WL.tw - 5, h = WL.th - 5, on = d.ids.has(id), fish = !!X.BYID[id], gold = d.gold.has(id);
    g.fillStyle = on ? TINT[bandOf(id)] : '#11293c'; g.beginPath(); g.roundRect(x, y, w, h, 7); g.fill(); g.fillStyle = on ? 'rgba(255,255,255,.7)' : TINT[bandOf(id)]; g.globalAlpha = on ? 1 : .2; g.fill(); g.globalAlpha = 1;
    const p = picOf(id, !on); if (p) { g.globalAlpha = on ? 1 : .55; if (fish) g.drawImage(p, x + 4, y + 6, w - 8, (w - 8) * .6); else g.drawImage(p, x + (w - h + 8) / 2, y + 4, h - 8, h - 8); g.globalAlpha = 1; }
    if (!on) return; g.lineWidth = gold ? 5 : 2; g.strokeStyle = gold ? '#f6c33a' : 'rgba(255,255,255,.85)'; g.beginPath(); g.roundRect(x + (gold ? 1.5 : 0), y + (gold ? 1.5 : 0), w - (gold ? 3 : 0), h - (gold ? 3 : 0), 7); g.stroke();
    const who = ppl.find(q => q.name === (d.by[id] || [])[0]); if (who) { g.fillStyle = who.col; g.beginPath(); g.arc(x + w - 10, y + 10, 10, 0, TAU); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); g.fillStyle = '#fff'; g.font = 'bold 13px "Trebuchet MS", sans-serif'; g.textAlign = 'center'; g.fillText(who.ch, x + w - 10, y + 14.5); }
    if (fresh.has(id)) { g.fillStyle = '#e8483a'; g.beginPath(); g.roundRect(x - 2, y + h - 15, 36, 17, 5); g.fill(); g.fillStyle = '#fff'; g.font = 'bold 12px "Trebuchet MS", sans-serif'; g.textAlign = 'center'; g.fillText('NEW', x + 16, y + h - 2); }
  }
  function buildGallery() {
    const scene = new THREE.Scene(); scene.background = new THREE.Color('#0c0907');
    scene.add(new THREE.HemisphereLight('#ffeed8', '#4a3a30', 2.0)); const sun = new THREE.DirectionalLight('#fff0d8', 1.2); sun.position.set(-2, 10, 9); scene.add(sun);
    const R = { scene, faded: true, kind: 'aqua', colliders: [] }, NZ = -5, RB = { x0: 7.6, x1: 14.8, y0: 1.1, y1: 4.9 };
    const ft = slateTex().clone(); ft.repeat.set(16, 10); ft.needsUpdate = true; scene.add(plane(40, 25, bas({ map: ft, color: '#d8c4b0' }), 0, 0, 7.4, -Math.PI / 2));
    const wt = woodTex().clone(); wt.repeat.set(.3, .3); wt.needsUpdate = true;
    const ws = new THREE.Shape(); ws.moveTo(-18, 0); ws.lineTo(18, 0); ws.lineTo(18, 9.4); ws.lineTo(-18, 9.4); ws.lineTo(-18, 0); const hp = new THREE.Path(); hp.moveTo(RB.x0, RB.y0); hp.lineTo(RB.x1, RB.y0); hp.lineTo(RB.x1, RB.y1); hp.lineTo(RB.x0, RB.y1); hp.lineTo(RB.x0, RB.y0); ws.holes.push(hp);
    const wall = new THREE.Mesh(new THREE.ShapeGeometry(ws), bas({ map: wt, color: '#8a7466' })); wall.position.z = NZ; scene.add(wall);
    const sw = woodTex().clone(); sw.repeat.set(4, 3); sw.needsUpdate = true; const swm = bas({ map: sw, color: '#6a584c' });
    scene.add(plane(14, 9.4, swm, -16.5, 4.7, 2, 0, Math.PI / 2), plane(14, 9.4, swm, 16.5, 4.7, 2, 0, -Math.PI / 2), plane(36, 26, bas({ color: '#140e0a' }), 0, 9.4, 6, Math.PI / 2));
    const P = []; P.push(part(box(36, .3, .14), 0, .15, NZ + .07, { c: '#3a2416' }));
    for (const z of [-2, 3]) P.push(part(box(34, .4, .5), 0, 9.2, z, { c: '#2a1a10' }));
    sideDoor(scene, P, 16.35, -.6, 'Great Tank  ▶', '#bfe4ff');
    /* --- the Family Wall --- */
    const WW = 11.4, WH = 5.7, WY = 4.05, cv = document.createElement('canvas'); cv.width = WL.W; cv.height = WL.H; cv._nnRoom = 1; const wg = cv.getContext('2d'), wtex = new THREE.CanvasTexture(cv); wtex.colorSpace = THREE.SRGBColorSpace;
    const wallM = plane(WW, WH, bas({ map: wtex }), 0, WY, NZ + .14); scene.add(wallM); R.wallM = wallM;
    for (const [w, h, x, y] of [[WW + .7, .35, 0, WY + WH / 2 + .17], [WW + .7, .35, 0, WY - WH / 2 - .17], [.35, WH + .7, -WW / 2 - .17, WY], [.35, WH + .7, WW / 2 + .17, WY]]) P.push(part(box(w, h, .3), x, y, NZ + .15, { c: '#b8803a', c2: '#e8b46a' }));
    const gl = []; for (let i = 0; i < 5; i++) { const x = -4.4 + i * 2.2; P.push(part(cyl(.05, .05, .7, 5), x, WY + WH / 2 + .75, NZ + .4, { rx: 1.0, c: '#d8a848' }), part(new THREE.SphereGeometry(.26, 8, 5, 0, TAU, 0, Math.PI / 2), x, WY + WH / 2 + .55, NZ + .72, { rx: .5, c: '#e8b84a' })); gl.push(part(new THREE.PlaneGeometry(3.4, 3.4), x, WY + WH / 2 + .1, NZ + .32)); }
    add(scene, new THREE.Mesh(merge(gl), bas({ map: glowTex(), color: '#ffd9a0', transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending })), 3);
    let wKey = null, wI = 1e9, order = wallOrder(), wPpl = [];
    /* --- the Porthole Wall: brass bubble windows for the small and shy --- */
    const PH = [[-14.7, 2.3, .78], [-13.0, 4.3, 1.0], [-11.2, 2.4, 1.08], [-9.4, 4.5, .84], [-9.1, 1.8, .66], [-12.9, 6.6, .62], [-10.9, 6.5, .72]], pd = [];
    for (const [x, y, r] of PH) { pd.push(part(new THREE.CircleGeometry(r, 24), x, y, NZ + .1)); P.push(part(new THREE.TorusGeometry(r, .12, 6, 24), x, y, NZ + .14, { c: '#b8862a', c2: '#f0cc6a' })); }
    P.push(part(box(2.2, .34, 1.1), -13.2, .17, NZ + .75, { c: '#8a5a30' })); R.colliders.push({ x0: -14.4, x1: -12, z0: NZ, z1: NZ + 1.35 });
    scene.add(new THREE.Mesh(merge(pd), bas({ map: ctex(64, 64, (g, s) => { const r = g.createRadialGradient(s * .4, s * .35, 2, s / 2, s / 2, s * .6); r.addColorStop(0, '#8fe0f6'); r.addColorStop(.6, '#2f8fc4'); r.addColorStop(1, '#134a78'); g.fillStyle = r; g.fillRect(0, 0, s, s); }) })));
    const F = makeFlats(21 + 42, 1024, 1120, '#000000', 900, 999); add(scene, F.mesh, 4);
    const ports = PH.map(([x, y, r], k) => ({ x, y, r, i0: k * 3, id: null, o: new THREE.Object3D() })); let tiny = [], tq = 0, portAt = 0, pHold = null;
    function setPort(p, id) { p.id = id; if (id) { const rc = F.fish(X.BYID[id]); for (let j = 0; j < 3; j++) F.put(p.i0 + j, rc, j < (tiny.length <= 7 ? 3 : 2) ? 1 : 0); } else { F.put(p.i0, ghostCell(F, 1), -.22); F.put(p.i0 + 1, ghostCell(F, 1), 0); F.put(p.i0 + 2, ghostCell(F, 1), 0); } }
    const pBring = id => { pHold = id || null; if (!id || ports.some(p => p.id === id) || !tiny.includes(id)) return; setPort(ports[2], id); };
    /* --- the Riverbank: a cut-away bank, reeds above, river fish below --- */
    const RX = (RB.x0 + RB.x1) / 2, RD = 2.5;
    const bankT = ctex(512, 256, (g, w, h) => { const wy = h * .2; let r = g.createLinearGradient(0, 0, 0, wy); r.addColorStop(0, '#cfeefa'); r.addColorStop(1, '#f6f0c8'); g.fillStyle = r; g.fillRect(0, 0, w, wy); r = g.createLinearGradient(0, wy, 0, h); r.addColorStop(0, '#8fd8c0'); r.addColorStop(.25, '#4faa98'); r.addColorStop(1, '#1f5a5c'); g.fillStyle = r; g.fillRect(0, wy, w, h - wy);
      g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(0, wy - 1, w, 3); for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(${i % 2 ? '60,120,60' : '90,150,70'},.8)`; g.lineWidth = 2 + Math.random() * 2; const x = Math.random() * w; g.beginPath(); g.moveTo(x, wy + 4); g.quadraticCurveTo(x + 6, wy - 20, x + (Math.random() - .5) * 26, wy - 30 - Math.random() * 22); g.stroke(); }
      g.fillStyle = '#5a4630'; g.beginPath(); g.moveTo(0, wy - 6); g.quadraticCurveTo(70, wy + 30, 60, h); g.lineTo(0, h); g.fill(); g.beginPath(); g.moveTo(w, wy - 6); g.quadraticCurveTo(w - 90, wy + 50, w - 50, h); g.lineTo(w, h); g.fill();
      for (let i = 0; i < 60; i++) { g.fillStyle = ['#8a9a90', '#6a7a78', '#a8a890', '#58686a'][i % 4]; g.beginPath(); g.ellipse(Math.random() * w, h - 4 - Math.random() * 16, 8 + Math.random() * 14, 5 + Math.random() * 6, 0, 0, TAU); g.fill(); }
      g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 2; for (let i = 0; i < 26; i++) { const x = Math.random() * w, y = wy + 14 + Math.random() * (h - wy - 50); g.beginPath(); g.moveTo(x, y); g.lineTo(x + 26, y); g.stroke(); } });
    const bankM = plane(RB.x1 - RB.x0 + 1.6, RB.y1 - RB.y0 + .6, bas({ map: bankT }), RX, (RB.y0 + RB.y1) / 2, NZ - RD); scene.add(bankM);
    const rv = [], WYL = RB.y0 + (RB.y1 - RB.y0) * .8;
    rv.push(part(box(RB.x1 - RB.x0 + 1.6, .3, RD), RX, RB.y0 - .05, NZ - RD / 2, { c: '#a89a78' }), part(box(.8, 5, RD), RB.x0 - .4, 3, NZ - RD / 2, { c: '#4a3a28' }), part(box(.8, 5, RD), RB.x1 + .4, 3, NZ - RD / 2, { c: '#4a3a28' }), part(cyl(.22, .26, 2.6, 7), RX - 1.6, RB.y0 + .3, NZ - 1.5, { rz: 1.45, ry: .3, c: '#5a4026', c2: '#7a5a36' }));
    for (let i = 0; i < 9; i++) rv.push(part(blob(.24 + fr(i * .4) * .22, 0), RB.x0 + .4 + fr(i * .618) * 6.4, RB.y0 + .16, NZ - .4 - fr(i * .381) * 1.8, { sy: .6, c: '#6a7a78', c2: '#aab4a8' }));
    for (let i = 0; i < 22; i++) { const x = RB.x0 + .2 + fr(i * .618) * 6.8, hh = 1.0 + fr(i * .37) * 1.0; rv.push(part(new THREE.ConeGeometry(.05, hh, 4), x, WYL - .3 + hh / 2, NZ - 1.7 - fr(i * .29) * .7, { rz: (fr(i * .53) - .5) * .25, c: '#3a7a3a', c2: '#9ad06a' })); }
    for (let i = 0; i < 5; i++) { const x = RB.x0 + .6 + i * 1.5; rv.push(part(new THREE.CircleGeometry(.3 + fr(i * .7) * .12, 9), x, WYL + .01, NZ - .7 - fr(i * .4) * 1.2, { rx: -Math.PI / 2, c: '#4a9a4a' })); }
    for (const [w, h, x, y] of [[7.9, .3, RX, RB.y1 + .12], [7.9, .3, RX, RB.y0 - .12], [.3, 4.1, RB.x0 - .12, 3], [.3, 4.1, RB.x1 + .12, 3]]) P.push(part(box(w, h, .26), x, y, NZ + .1, { c: '#8a5a30', c2: '#b8803a' }));
    scene.add(new THREE.Mesh(merge(rv), lam({ vertexColors: true, side: THREE.DoubleSide })));
    add(scene, plane(RB.x1 - RB.x0, RD, bas({ color: '#d8fff4', transparent: true, opacity: .28, depthWrite: false, side: THREE.DoubleSide }), RX, WYL, NZ - RD / 2, -Math.PI / 2), 6);
    add(scene, plane(RB.x1 - RB.x0, WYL - RB.y0, bas({ color: '#6fd0c0', transparent: true, opacity: .13, depthWrite: false }), RX, (RB.y0 + WYL) / 2, NZ - .02), 7);
    const river = swimBox(scene, 7, { x: RX, z: NZ - RD / 2 - .1, ax: 3.0, az: .75, y0: RB.y0 + .55, y1: WYL - .45, len: f => clamp(avg(f) / 48, .5, 1.5) });
    /* --- the Tide Pool: a low touch table for the sea creatures --- */
    const TP = { x: -7.25, z: -1.5, r: 1.55 }; R.colliders.push({ x0: TP.x - 1.5, x1: TP.x + 1.5, z0: TP.z - 1.5, z1: TP.z + 1.5 });
    P.push(part(cyl(1.75, 1.5, .8, 22), TP.x, .4, TP.z, { c: '#6a6258', c2: '#a8a090' }), part(new THREE.TorusGeometry(1.66, .14, 6, 24), TP.x, .82, TP.z, { rx: Math.PI / 2, c: '#b8b0a0' }), part(cyl(1.6, 1.6, .06, 22), TP.x, .8, TP.z, { c: '#e8d8a8' }));
    for (let i = 0; i < 7; i++) P.push(part(blob(.1 + fr(i * .4) * .1, 0), TP.x + Math.cos(i * 2.4) * (1.2 - fr(i * .3) * .5), .86, TP.z + Math.sin(i * 2.4) * (1.2 - fr(i * .3) * .5), { sy: .6, c: '#8a8a80', c2: '#c8c8b8' }));
    add(scene, plane(3.2, 3.2, bas({ map: glowTex(), color: '#9fe8ff', transparent: true, opacity: .4, depthWrite: false }), TP.x, .9, TP.z, -Math.PI / 2), 2);
    let crits = [];
    scene.add(new THREE.Mesh(merge(P), lam({ vertexColors: true })));
    for (const [t, x, y, z] of [['Porthole Wall', -11.9, 8.0, NZ + .3], ['Riverbank', RX, RB.y1 + .75, NZ + .3], ['Tide Pool', TP.x, 2.0, TP.z + .4]]) { const l = label(t, { h: .5, bg: '#f6e6b4', fg: '#4a3526', border: '#4a3526' }); l.position.set(x, y, z); scene.add(l); }
    let key = null, stops = null;
    function restock(t) {
      const d = fam(), ids = [...d.ids]; tiny = ids.filter(id => X.BYID[id] && X.BYID[id].shadow === 1); tq = 0; ports.forEach(p => setPort(p, tiny.length ? tiny[tq++ % tiny.length] : null)); if (tiny.length && tiny.length < ports.length) ports.forEach((p, k) => { if (k >= tiny.length) setPort(p, null); }); portAt = t + 10;
      river.set(ids.filter(id => X.BYID[id] && FRESH.includes(X.BYID[id].water)));
      crits = ids.filter(isCrit).map((id, k, a) => { const i = 21 + k, ang = k * 2.4, rr = TP.r * Math.sqrt((k + .6) / Math.max(6, a.length)) * .9; F.put(i, F.find(X.FINDS[id]), 1); return { id, i, x: TP.x + Math.cos(ang) * rr, z: TP.z + Math.sin(ang) * rr * .9, ph: k * 1.9, o: new THREE.Object3D() }; }); for (let i = 21 + crits.length; i < 63; i++) F.alpha(i, 0);
      wPpl = people(); wallBase(wg, d, wPpl); wI = 0; wtex.needsUpdate = true; stops = null;
    }
    R.update = (dt, t) => {
      const k = dataKey(); if (k !== key) { key = k; restock(t); }
      if (wI < order.length) { const d = fam(), n = Math.min(order.length, wI + 30); for (; wI < n; wI++) wallTile(wg, wI, order[wI], d, wPpl); wtex.needsUpdate = true; }   /* the wall paints itself over a few frames */
      if (t > portAt && tiny.length > ports.length) { portAt = t + 8; const p = ports[Math.floor(fr(t * .31) * ports.length)]; if (p.id !== pHold) { let id = null; for (let q = 0; q < tiny.length && !id; q++) { const c = tiny[tq++ % tiny.length]; if (!ports.some(x => x.id === c)) id = c; } if (id) setPort(p, id); } }
      for (const p of ports) { const n = p.id ? (tiny.length <= 7 ? 3 : 2) : 1, len = p.r * (p.id ? .62 : .9);
        for (let j = 0; j < 3; j++) { if (j >= n) { F.pos(p.i0 + j, 0, 0, 0, 0, 0); continue; } const a = t * (.5 + j * .13) + j * 2.1 + p.x, dir = clamp(Math.cos(a) * 6, -1, 1), x = p.x + Math.sin(a) * p.r * .34, y = p.y + Math.sin(a * 1.9 + j) * p.r * .22 + (j - (n - 1) / 2) * p.r * .3; F.pos(p.i0 + j, x, y, NZ + .12 + j * .004, len * dir, len); if (!j) p.o.position.set(x, y, NZ + .12); } }
      for (const c of crits) { const w = Math.sin(t * .5 + c.ph); c.o.position.set(c.x + w * .08, 1.06 + Math.abs(Math.sin(t * 1.3 + c.ph)) * .03, c.z); F.pos(c.i, c.o.position.x, c.o.position.y + .06, c.z, .62, .62); }
      F.done(63, t); river.update(t);
    };
    R.bounds = { x0: -15.6, x1: 15.6, z0: -3.9, z1: 1.7 }; R.spawn = { x: 13.6, z: -.6, ry: -Math.PI / 2 }; R.spawns = { hall: R.spawn, wall: { x: 0, z: -2.6, ry: Math.PI }, pool: { x: TP.x, z: .9, ry: Math.PI } };
    R.doors = [{ x: 15.0, z: -.6, r: 1.7, to: 'aqua', at: 'gallery', label: 'Great Tank' }];
    R.look = { yaw: 1, zoomOut: 4.4 };
    R.cam = port => { const k = Math.max(0, G.pz + 3.9); return port ? { yaw: 0, pitch: .1, d: 23.5 + k * 1.2, tx: clamp(G.px, -12.6, 12.6), ty: 3.6 - k * .25, tz: NZ } : { yaw: 0, pitch: .15, d: fitD(9.6, 17, 27) + k * 1.2, tx: clamp(G.px, -8.5, 8.5), ty: 3.5 - k * .3, tz: NZ }; };
    R.interact = (px, pz) => Math.abs(px) < 5.6 && pz < -.6 ? { label: 'Explore', go: () => openWall() } : null;
    R.wallId = uv => { const px = uv.x * WL.W, py = (1 - uv.y) * WL.H, c = Math.floor((px - WL.x0) / WL.tw), r = Math.floor((py - WL.y0) / WL.th); return c >= 0 && c < WL.cols && r >= 0 ? order[r * WL.cols + c] || null : null; };
    R.stops = () => { if (stops) return stops; const d = fam(), by = id => (d.by[id] || []).join(', '), fresh2 = river.list, cr = crits.map(c => c.id);
      stops = [{ title: 'The Riverbank', things: fresh2.map(id => ({ id, on: true, by: by(id) })), objs: river.objs, tk: river, near: { x: RX, z: -3.3, r: 2.6 }, tap: bankM,
          cam: { tx: RX, ty: 3.0, tz: NZ - 1.2, yaw: 0, pitch: .04, d: 9.2, dp: 13, fd: 3, fdp: 4 }, line: fresh2.length ? `A slice of riverbank: reeds above, and below the water ${fresh2.length} kind${fresh2.length > 1 ? 's' : ''} of pond, river and lake fish the family has given.` : 'A slice of riverbank, reeds above and clear water below. Pond, river and lake fish the family gives will swim here.' },
        { title: 'The Tide Pool', things: cr.map(id => ({ id, on: true, by: by(id) })), objs: () => crits.map(c => ({ id: c.id, o: c.o })), near: { x: TP.x, z: TP.z + 2.3, r: 1.9 },
          cam: { tx: TP.x, ty: 1.15, tz: TP.z, yaw: 0, pitch: .3, d: 6.2, dp: 8, fd: 2.4, fdp: 3.2 }, line: cr.length ? `${cr.length} kind${cr.length > 1 ? 's' : ''} of sea creature, given from family pockets. Tap one to see who brought it.` : 'A low table of sand and shallow water. Sea creatures the family gives will potter about here.' },
        { title: 'The Porthole Wall', things: tiny.map(id => ({ id, on: true, by: by(id) })), objs: () => ports.filter(p => p.id).map(p => ({ id: p.id, o: p.o })), tk: { bring: pBring }, near: { x: -11.9, z: -3.2, r: 2.5 },
          cam: { tx: -11.9, ty: 4.3, tz: NZ, yaw: 0, pitch: .03, d: 10.5, dp: 13.5, fd: 2.6, fdp: 3.4 }, line: tiny.length ? `Brass bubble windows for the small and shy: ${tiny.length} tiny kind${tiny.length > 1 ? 's' : ''} so far.${tiny.length > 7 ? ' They take turns at the windows.' : ''}` : 'Brass bubble windows, for the smallest and shyest fish the family gives.' }];
      return stops; };
    R.onEnter = () => { markFresh(); };
    return R;
  }

  /* ================= the Surface Walk ================= */
  const SKY = { morning: ['#8fc8f0', '#ffe0b0', 2.3], day: ['#5aa8e8', '#cfeaff', 2.5], evening: ['#6a5aa8', '#ffb46a', 2.1], night: ['#070c20', '#1c2a58', 1.15] };
  function buildTop() {
    const scene = new THREE.Scene(); scene.background = new THREE.Color('#0c1424');
    const hemi = new THREE.HemisphereLight('#ffffff', '#806a50', 2.3); scene.add(hemi); const sun = new THREE.DirectionalLight('#fff0d8', 1.3); sun.position.set(-5, 14, 6); scene.add(sun);
    const R = { scene, faded: true, kind: 'aqua', colliders: [], camMax: 30, pitch: .82 }, PW = 10, PD = 4.5, BW = 1.2, DEEP = 4.6;
    const dk = X.Wd.TX.wood.clone(); dk.wrapS = dk.wrapT = THREE.RepeatWrapping; dk.repeat.set(.28, .28); dk.needsUpdate = true;
    const ds = new THREE.Shape(); ds.absarc(0, 0, 16.2, 0, TAU, false); const dh = new THREE.Path(); dh.moveTo(-PW, -PD); dh.lineTo(-PW, PD); dh.lineTo(PW, PD); dh.lineTo(PW, -PD); dh.lineTo(-PW, -PD); ds.holes.push(dh);
    const deck = new THREE.Mesh(new THREE.ShapeGeometry(ds, 40), lam({ map: dk, color: '#f0d8b8' })); deck.rotation.x = -Math.PI / 2; scene.add(deck);
    { const out = new THREE.Mesh(new THREE.RingGeometry(16.1, 46, 40, 1), bas({ color: '#15100c' })); out.rotation.x = -Math.PI / 2; out.position.y = -.08; scene.add(out); }
    const inT = ctex(128, 128, (g, s) => { g.fillStyle = '#1668a4'; g.fillRect(0, 0, s, s); g.strokeStyle = 'rgba(190,240,255,.35)'; g.lineWidth = 2; for (let i = 0; i < 16; i++) { const x = Math.random() * s, y = Math.random() * s; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + 12, y - 10, x + 24, y + 10, x + 38, y - 2); g.stroke(); } }, true);
    const inn = [part(new THREE.PlaneGeometry(PW * 2, PD * 2), 0, -DEEP, 0, { rx: -Math.PI / 2, c: '#9fd0f0' }), part(new THREE.PlaneGeometry(PW * 2, DEEP), 0, -DEEP / 2, -PD, { c: '#5f9ac8', c2: '#bfe6ff' }), part(new THREE.PlaneGeometry(PW * 2, DEEP), 0, -DEEP / 2, PD, { ry: Math.PI, c: '#5f9ac8', c2: '#bfe6ff' }), part(new THREE.PlaneGeometry(PD * 2, DEEP), -PW, -DEEP / 2, 0, { ry: Math.PI / 2, c: '#5f9ac8', c2: '#bfe6ff' }), part(new THREE.PlaneGeometry(PD * 2, DEEP), PW, -DEEP / 2, 0, { ry: -Math.PI / 2, c: '#5f9ac8', c2: '#bfe6ff' })];
    for (let i = 0; i < 12; i++) inn.push(part(blob(.7 + fr(i * .4) * .9, 1), -9 + fr(i * .618) * 18, -DEEP + .2, (fr(i * .381) - .5) * 7.6, { sy: .55, c: '#3a6a94', c2: '#6f9cc0' }));
    scene.add(new THREE.Mesh(merge(inn), bas({ map: inT, vertexColors: true })));
    const wtT = ctex(128, 128, (g, s) => { g.fillStyle = 'rgba(90,190,240,1)'; g.fillRect(0, 0, s, s); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 2.5; for (let i = 0; i < 12; i++) { const x = Math.random() * s, y = Math.random() * s; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + 14, y - 12, x + 26, y + 12, x + 42, y - 4); g.stroke(); } }, true); wtT.repeat.set(5, 2.2);
    const water = plane(PW * 2, PD * 2, bas({ map: wtT, transparent: true, opacity: .36, depthWrite: false }), 0, -.16, 0, -Math.PI / 2); add(scene, water, 6);
    const P = [];
    for (const [w, d, x, z] of [[PW * 2 + .9, .45, 0, -PD - .22], [PW * 2 + .9, .45, 0, PD + .22], [.45, PD - BW, -PW - .22, -(PD + BW) / 2], [.45, PD - BW, -PW - .22, (PD + BW) / 2], [.45, PD - BW, PW + .22, -(PD + BW) / 2], [.45, PD - BW, PW + .22, (PD + BW) / 2]]) P.push(part(box(w, .24, d), x, .12, z, { c: '#b8a488', c2: '#e0d0b4' }));
    for (let i = 0; i < 41; i++) P.push(part(box(.47, .14, BW * 2), -PW + i * .5, -.07, 0, { c: i % 2 ? '#b8854a' : '#c8955a' }));
    for (const s of [-1, 1]) { for (let i = 0; i <= 10; i++) { const x = -PW + i * 2, h = 1.0 + Math.sin(i / 10 * Math.PI) * .45; P.push(part(box(.12, h, .12), x, h / 2, s * BW, { c: '#7a4a26' })); if (i < 10) { const h2 = 1.0 + Math.sin((i + 1) / 10 * Math.PI) * .45; P.push(part(box(2.03, .1, .14), x + 1, (h + h2) / 2, s * BW, { rz: Math.atan2(h2 - h, 2), c: '#e8b060' }), part(box(2.0, .05, .06), x + 1, (h + h2) / 4, s * BW, { rz: Math.atan2(h2 - h, 2) / 2, c: '#8a5a30' })); } } }
    R.colliders.push({ x0: -PW - .45, x1: PW + .45, z0: -PD - .45, z1: -BW + .12 }, { x0: -PW - .45, x1: PW + .45, z0: BW - .12, z1: PD + .45 });
    /* the dome: stone footing, timber ribs, glass that shows the island's real sky */
    const stT = (X.Wd.TX.stone || X.Wd.TX.rock).clone(); stT.wrapS = stT.wrapT = THREE.RepeatWrapping; stT.repeat.set(26, 1); stT.needsUpdate = true;
    scene.add(new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 1.5, 40, 1, true), lam({ map: stT, side: THREE.BackSide, color: '#f0e6d8' })).translateY(.75));
    const skyC = document.createElement('canvas'); skyC.width = 512; skyC.height = 128; const skyT = new THREE.CanvasTexture(skyC); skyT.colorSpace = THREE.SRGBColorSpace;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(16.3, 28, 10, 0, TAU, 0, Math.PI / 2), bas({ map: skyT, side: THREE.BackSide })); dome.position.y = 1.4; scene.add(dome);
    /* the timber ribs are painted on the glass: the camera often sits outside the dome, and real ribs would cross the picture */
    /* lanterns on long cords (lit at the 170 milestone) */
    const LN = [], lb = [], lgP = [];
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + .26, rr = i % 2 ? 7.2 : 11.6, x = Math.cos(a) * rr * 1.05, z = Math.sin(a) * rr * .72, y = 4.6 + fr(i * .618) * 1.9; LN.push([x, y, z]);
      P.push(part(cyl(.02, .02, 1.6, 4), x, y + 1.25, z, { c: '#3a2416' }), part(new THREE.ConeGeometry(.36, .26, 6), x, y + .38, z, { c: '#5a3820' }), part(cyl(.2, .2, .06, 6), x, y - .3, z, { c: '#5a3820' }));
      lb.push(part(cyl(.27, .2, .56, 6), x, y, z, { c: '#ffe9b0', c2: '#fff6d8' })); lgP.push(x, y, z); }
    const lanM = new THREE.Mesh(merge(lb), bas({ vertexColors: true })); scene.add(lanM);
    const lgG = new THREE.BufferGeometry(); lgG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(lgP), 3)); const lanGlow = new THREE.Points(lgG, new THREE.PointsMaterial({ map: glowTex(), size: 3.4, color: '#ffc870', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .8 })); add(scene, lanGlow, 9);
    const fy = []; for (let i = 0; i < 10; i++) for (let j = 1; j < 10; j++) { const a = i / 10 * TAU, e = j / 10 * 1.45; fy.push(Math.cos(a) * Math.cos(e) * 15.8, 1.4 + Math.sin(e) * 15.8, -Math.sin(a) * Math.cos(e) * 15.8); } for (let i = 0; i < 40; i++) { const a = i / 40 * TAU; fy.push(Math.cos(a) * 15.7, 1.75, Math.sin(a) * 15.7); }
    const fyG = new THREE.BufferGeometry(); fyG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(fy), 3)); const fairy = new THREE.Points(fyG, new THREE.PointsMaterial({ map: glowTex(), size: 9, sizeAttenuation: false, color: '#ffe6a0', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); add(scene, fairy, 9);
    /* a golden fish mobile under the crown of the dome (the 250 milestone; its big brother stands on the roof outside) */
    const mob = new THREE.Mesh(merge([part(blob(.7, 1), 0, 0, 0, { sx: 1.5, sz: .35, c: '#f6c33a' }), part(new THREE.ConeGeometry(.55, .8, 4), -1.3, 0, 0, { rz: -Math.PI / 2, sz: .3, c: '#f6c33a' }), part(box(3.4, .07, .07), 0, -.9, 0, { c: '#d8a020' }), part(box(.07, .07, 3.4), 0, -.9, 0, { c: '#d8a020' }), part(cyl(.035, .035, 7, 4), 0, 3.6, 0, { c: '#d8a020' }), part(new THREE.ConeGeometry(.2, .5, 4), 1.9, -.9, 0, { rz: -Math.PI / 2, c: '#f6c33a' })]), lam({ vertexColors: true, emissive: '#6a4400' })); mob.position.set(0, 10.2, 0); scene.add(mob);
    /* the fish-food barrel, benches, pots, and the stairs down */
    const BR = { x: -11.9, z: 3.4 }; P.push(part(cyl(.62, .52, 1.15, 12), BR.x, .58, BR.z, { c: '#6a4426', c2: '#8a5a32' }), part(new THREE.TorusGeometry(.6, .05, 5, 14), BR.x, .92, BR.z, { rx: Math.PI / 2, c: '#d8a848' }), part(new THREE.TorusGeometry(.56, .05, 5, 14), BR.x, .28, BR.z, { rx: Math.PI / 2, c: '#d8a848' }), part(cyl(.56, .56, .05, 12), BR.x, 1.1, BR.z, { c: '#c8a070' }));
    for (let i = 0; i < 14; i++) P.push(part(blob(.06, 0), BR.x + Math.cos(i * 2.4) * .4 * fr(i * .3 + .3), 1.16, BR.z + Math.sin(i * 2.4) * .4 * fr(i * .3 + .3), { c: ['#e87a4a', '#f0c050', '#8ac060'][i % 3] }));
    R.colliders.push({ x0: BR.x - .7, x1: BR.x + .7, z0: BR.z - .7, z1: BR.z + .7 });
    for (const [x, z] of [[-6, -7.4], [6, -7.4]]) { P.push(part(box(3, .16, .9), x, .6, z, { c: '#9a6a3c' }), part(box(.2, .54, .8), x - 1.2, .27, z, { c: '#5a3a22' }), part(box(.2, .54, .8), x + 1.2, .27, z, { c: '#5a3a22' })); R.colliders.push({ x0: x - 1.6, x1: x + 1.6, z0: z - .6, z1: z + .6 }); }
    for (const [x, z] of [[-12.6, -5.6], [12.6, -5.6], [-12.4, 7.2], [0, -8.1], [-4.6, 8], [4.2, 8.1]]) { P.push(part(cyl(.42, .3, .6, 9), x, .3, z, { c: '#a8583a', c2: '#c8704a' })); for (let j = 0; j < 7; j++) P.push(part(new THREE.ConeGeometry(.12, 1.3, 4), x + Math.cos(j * .9) * .16, 1.1, z + Math.sin(j * .9) * .16, { rz: Math.cos(j * .9) * -.5, rx: Math.sin(j * .9) * .5, c: '#3a8a4a', c2: '#8ad06a' })); }
    const SD = { x: 12.3, z: 6.6 }; P.push(part(box(2.6, .05, 2.2), SD.x + .4, .03, SD.z, { c: '#1a120c' }), part(box(.12, 1, 2.3), SD.x - .9, .5, SD.z, { c: '#7a4a26' }), part(box(2.7, .1, .12), SD.x + .4, 1, SD.z - 1.1, { c: '#e8b060' }), part(box(2.7, .1, .12), SD.x + .4, 1, SD.z + 1.1, { c: '#e8b060' })); for (let i = 0; i < 3; i++) P.push(part(box(.6, .05, 2), SD.x + .1 + i * .65, .06 - i * .0, SD.z, { c: i % 2 ? '#6a4426' : '#8a5a32' }));
    scene.add(new THREE.Mesh(merge(P), lam({ vertexColors: true })));
    for (const [t, x, y, z] of [['Great Tank  ▼', SD.x + .2, 2.2, SD.z], ['Fish food', BR.x, 1.95, BR.z]]) { const l = label(t, { h: .5, bg: '#f6e6b4', fg: '#4a3526', border: '#4a3526' }); l.position.set(x, y, z); scene.add(l); }
    /* --- what swims below --- */
    const fs = new THREE.Shape(); fs.moveTo(.5, 0); fs.quadraticCurveTo(.3, .2, -.1, .13); fs.lineTo(-.34, .03); fs.lineTo(-.5, .17); fs.lineTo(-.44, 0); fs.lineTo(-.5, -.17); fs.lineTo(-.34, -.03); fs.lineTo(-.1, -.13); fs.quadraticCurveTo(.3, -.2, .5, 0);
    const fg = new THREE.ShapeGeometry(fs, 5); fg.rotateX(-Math.PI / 2); const NF = 150, tops = new THREE.InstancedMesh(fg, bas({ side: THREE.DoubleSide }), NF); tops.frustumCulled = false; tops.count = 0; add(scene, tops, 3);
    const models = new Map(), mdl = id => { let m = models.get(id); if (!m) { try { m = NNFishArt.model(X.BYID[id]); } catch (e) { return null; } models.set(id, m); } return m; };
    let key = null, giants = [], gOut = [], gq = 0, gAt = 0, schools = [], stops = null, feed = null, hold = null, lastPart = null; const dm = new THREE.Object3D(), pel = new Float32Array(24 * 3), pelG = new THREE.BufferGeometry(); pelG.setAttribute('position', new THREE.BufferAttribute(pel, 3));
    const pellets = new THREE.Points(pelG, new THREE.PointsMaterial({ size: .16, color: '#e8a050' })); pellets.frustumCulled = false; pellets.visible = false; add(scene, pellets, 10);
    const ring = plane(1, 1, bas({ map: ctex(64, 64, (g, s) => { g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 3; g.beginPath(); g.arc(32, 32, 27, 0, TAU); g.stroke(); g.lineWidth = 2; g.beginPath(); g.arc(32, 32, 17, 0, TAU); g.stroke(); }), transparent: true, depthWrite: false }), 0, -.1, 0, -Math.PI / 2); ring.visible = false; add(scene, ring, 8);
    function gAdd(id) { const m = mdl(id); if (!m) return; const f = X.BYID[id], k = gOut.length, len = (f.id === X.BIG_ID ? 6 : 2.6 + 3 * clamp((avg(f) - 80) / 400, 0, 1)), wide = /ray|flat|moon|horse/.test(f.art.body) ? 1.15 : 1.9; m.scale.set(len, len * .9, len * wide); scene.add(m);
      gOut.push({ id, m, ax: 7.6 - k * 1.1, az: 3.1 - k * .55, y: -1.5 - k * .75, ph: k * 2.1 + fr(id.length * .37) * 3, sp: (.16 + k * .03) * (k % 2 ? -1 : 1) }); }
    function restock(t) {
      const d = fam(), ids = [...d.ids].filter(id => X.BYID[id]); giants = ids.filter(id => cls(X.BYID[id]) === 'g'); for (const g of gOut) scene.remove(g.m); gOut = []; gq = 0; for (let i = 0; i < Math.min(3, giants.length); i++) gAdd(giants[gq++ % giants.length]); gAt = t + 24;
      const small = ids.filter(id => cls(X.BYID[id]) !== 'g'), nS = Math.min(small.length, 30), per = small.length <= 8 ? 6 : small.length <= 18 ? 4 : 3; schools = []; let n = 0;
      for (let i = 0; i < nS; i++) { const f = X.BYID[small[Math.floor(i * small.length / nS)]], c = _c1.set(f.art.c1 || '#88aacc').multiplyScalar(.8).clone(); for (let j = 0; j < per && n < NF; j++) tops.setColorAt(n + j, c);
        schools.push({ i0: n, n: Math.min(per, NF - n), len: cls(f) === 'm' ? .9 + clamp(avg(f) / 110, 0, .7) : .5 + clamp(avg(f) / 60, 0, .3), ax: 2.5 + fr(i * .618) * 6.4, az: 1 + fr(i * .381) * 3, y: -.7 - fr(i * .29) * 1.6, ph: fr(i * .47) * TAU, sp: (.1 + fr(i * .53) * .12) * (i % 2 ? 1 : -1), fx: 0, fz: 0, k: 0 }); n += per; }
      /* nobody home yet: soft blue shadows drift where the family's fish will be (plain shapes, no real kind) */
      const gh = (len, y, k) => { if (n >= NF) return; tops.setColorAt(n, _c1.set('#2f7cc0')); schools.push({ i0: n, n: 1, len, ax: 3 + k * 1.3, az: 1.4 + k * .5, y, ph: k * 1.9, sp: (.05 + k * .012) * (k % 2 ? 1 : -1), fx: 0, fz: 0, ghost: 1 }); n++; };
      if (!small.length) for (let k = 0; k < 5; k++) gh(1.3 + k * .25, -1.2 - k * .2, k); if (!giants.length) gh(5, -2.6, 4.6);
      tops.count = Math.min(n, NF); if (tops.instanceColor) tops.instanceColor.needsUpdate = true;
      const lit = d.level >= 9; lanM.material.color.set(lit ? '#ffffff' : '#6a6458'); lanGlow.visible = lit; fairy.visible = d.level >= 10; mob.visible = d.level >= 11; stops = null;
    }
    function doFeed() {
      const t = G.t; if (feed && t - feed.t < 5) return; feed = { t, x: BR.x + 3.4, z: BR.z - .9 }; X.AU.sfx('plop'); ring.visible = pellets.visible = true;
      for (let i = 0; i < 24; i++) { pel[i * 3] = feed.x + (fr(i * .618) - .5) * 2.2; pel[i * 3 + 1] = 1.3 + fr(i * .37) * .8; pel[i * 3 + 2] = feed.z + (fr(i * .29) - .5) * 1.6; }
      const n = schools.filter(q => !q.ghost).length + gOut.length; X.toast(n ? ['They know that sound! Here they come.', 'A handful over the rail, and the water boils with fins.', 'Supper time! Watch them race.'][Math.floor(t) % 3] : 'A handful over the rail. Nobody home yet: the family\u2019s first fish will come for it.', 2600);
    }
    R.update = (dt, t) => {
      const d = fam(), k = dataKey(); if (k !== key) { key = k; restock(t); }
      const part = (G.clock && G.clock.part) || 'day'; if (part !== lastPart) { lastPart = part; const s = SKY[part] || SKY.day, g = skyC.getContext('2d'), r = g.createLinearGradient(0, 0, 0, 128); r.addColorStop(0, s[0]); r.addColorStop(1, s[1]); g.fillStyle = r; g.fillRect(0, 0, 512, 128); if (part === 'night') { g.fillStyle = '#fff'; for (let i = 0; i < 70; i++) g.fillRect(fr(i * .618) * 512, fr(i * .381) * 100, 1.5, 1.5); } g.fillStyle = part === 'night' ? '#1a1410' : '#4a2c18'; for (let i = 0; i < 10; i++) g.fillRect(i * 51.2 - 2, 0, 4.5, 128); g.fillRect(0, 62, 512, 4); g.fillRect(0, 122, 512, 6); skyT.needsUpdate = true; hemi.intensity = s[2]; sun.intensity = part === 'night' ? .5 : 1.3; }
      const fk = feed ? clamp(1 - (t - feed.t) / 8, 0, 1) : 0, pull = feed ? Math.min(1, (t - feed.t) * .8) * Math.min(1, fk * 3) : 0;
      if (t > gAt && giants.length > gOut.length) { gAt = t + 24; const i = gOut.findIndex(g => g.id !== hold); if (i >= 0) { const old = gOut[i]; scene.remove(old.m); let id = null; for (let q = 0; q < giants.length && !id; q++) { const c = giants[gq++ % giants.length]; if (!gOut.some(g => g.id === c)) id = c; } if (id) { const m = mdl(id); if (m) { const f = X.BYID[id], len = 2.6 + 3 * clamp((avg(f) - 80) / 400, 0, 1); m.scale.set(len, len * .9, len * (/ray|flat|moon|horse/.test(f.art.body) ? 1.15 : 1.9)); scene.add(m); old.id = id; old.m = m; } else scene.add(old.m); } else scene.add(old.m); } }
      for (const g of gOut) { const a = g.ph + t * g.sp, dx = -Math.sin(a) * g.ax * g.sp, dz = Math.cos(a) * g.az * g.sp; g.m.position.set(Math.cos(a) * g.ax, g.y + pull * .7 + Math.sin(a * 1.3) * .15, Math.sin(a) * g.az); g.m.rotation.y = Math.atan2(-dz, dx); NNFishArt.swim(g.m, t + g.ph, .7); }
      for (const s of schools) { const a = s.ph + t * s.sp * (1 + pull * 2), cx = Math.cos(a) * s.ax * (1 - pull) + (feed ? feed.x + Math.cos(a * 3) * 1.1 : 0) * pull, cz = Math.sin(a) * s.az * (1 - pull) + (feed ? feed.z + Math.sin(a * 3) * .8 : 0) * pull, hd = Math.atan2(-(cz - s.fz), cx - s.fx); s.fx = cx; s.fz = cz;
        for (let j = 0; j < s.n; j++) { const w = Math.sin(t * 1.1 + j * 1.9 + s.ph), o = j * 2.4 + s.ph; dm.position.set(cx + (s.ghost ? 0 : Math.cos(o) * s.len * (.5 + j * .28) * (1 - pull * .4)), s.y + pull * .45 - j * .05, cz + Math.sin(o) * s.len * (.4 + j * .2)); dm.rotation.y = hd + w * .18; dm.scale.set(s.len, 1, s.len * 1.25); dm.updateMatrix(); tops.setMatrixAt(s.i0 + j, dm.matrix); } }
      tops.instanceMatrix.needsUpdate = true;
      if (feed) { const age = t - feed.t; for (let i = 0; i < 24; i++) pel[i * 3 + 1] = Math.max(-.12 - Math.max(0, age - 1.2) * .25, pel[i * 3 + 1] - dt * (1.6 + fr(i * .7))); pelG.attributes.position.needsUpdate = true; ring.position.set(feed.x, -.1, feed.z); const rs = 1 + fr(age * .7) * 4; ring.scale.set(rs, rs, 1); ring.material.opacity = (1 - fr(age * .7)) * fk; if (age > 8) { feed = null; ring.visible = pellets.visible = false; } }
      wtT.offset.set(t * .012, Math.sin(t * .3) * .02); water.material.opacity = .34 + Math.sin(t * .7) * .03; mob.rotation.y = t * .2; fairy.material.opacity = .65 + Math.sin(t * 2.2) * .25; lanGlow.material.opacity = .7 + Math.sin(t * 1.3) * .1;
    };
    R.bounds = { x0: -13.4, x1: 13.4, z0: -8.4, z1: 8.4 }; R.spawn = { x: 10.6, z: 6.4, ry: -Math.PI / 2 }; R.spawns = { stairs: R.spawn };
    R.doors = [{ x: SD.x, z: SD.z, r: 1.5, to: 'aqua', at: 'stairs', label: 'Downstairs' }];
    R.interact = (px, pz) => Math.hypot(px - BR.x, pz - BR.z) < 2.3 ? { label: 'Feed', go: doFeed } : null;
    R.stops = () => { if (stops) return stops; const d = fam(), by = id => (d.by[id] || []).join(', ');
      stops = [{ title: 'From the Surface Walk', things: giants.map(id => ({ id, on: true, by: by(id) })), objs: () => gOut.map(g => ({ id: g.id, o: g.m })), near: { x: 0, z: 0, r: 2.4 },
        tk: { bring: id => { hold = id || null; if (!id || gOut.some(g => g.id === id) || !giants.includes(id) || !gOut.length) return; const m = mdl(id); if (!m) return; const old = gOut[0], f = X.BYID[id], len = 2.6 + 3 * clamp((avg(f) - 80) / 400, 0, 1); scene.remove(old.m); m.scale.set(len, len * .9, len * 1.9); scene.add(m); old.id = id; old.m = m; } },
        cam: { tx: 0, ty: -1.2, tz: 0, yaw: 0, pitch: 1.05, d: 21, dp: 27, fd: 8, fdp: 10 }, line: giants.length ? `The open top of the Great Tank. ${giants.length} of the family\u2019s giants take turns gliding right under the bridge.` : 'The open top of the Great Tank. The first giant the family gives will glide right under this bridge.' }];
      return stops; };
    R.onEnter = () => { markFresh(); key = null; lastPart = null; };
    return R;
  }

  /* ================= the Family Wall explorer: the mosaic, big enough to tap ================= */
  let ex = null, exW = 'all', exP = 'all', exSel = null, exTs = 60, exKey = null;
  const esc = s => X.esc(String(s));
  const stars = r => '★'.repeat(r) + '☆'.repeat(5 - r);
  function paintTiles(root) { root.querySelectorAll('canvas[data-aq]').forEach(c => { const p = picOf(c.dataset.aq, c.dataset.dark === '1'); if (!p) return; c.width = p.width; c.height = p.height; c.getContext('2d').drawImage(p, 0, 0); }); }
  function known(id) { const s = X.save; return X.BYID[id] ? !!s.journal[id] : !!(s.finds && s.finds[id]); }
  function bagIdx(id) { const b = X.save.bag; let i = b.findIndex(it => it.f === id && !it.g); if (i < 0) i = b.findIndex(it => it.f === id); return i; }
  function buildEx() {
    ex = document.createElement('div'); ex.id = 'aqx'; ex.className = 'ov';
    ex.innerHTML = '<div class="aqx-in"><div class="aqx-head"><h3>Our Family Aquarium</h3><b id="aqxN"></b><button class="btn" id="aqxX" aria-label="Close">✕</button></div><div class="aqx-rail" id="aqxRail"></div><div class="aqx-chips" id="aqxW"></div><div class="aqx-chips" id="aqxP"></div><div class="aqx-mid"><div class="aqx-grid" id="aqxG"></div><div class="aqx-zoom"><button class="btn" data-z="1" aria-label="Bigger tiles">+</button><button class="btn" data-z="-1" aria-label="Smaller tiles">−</button></div></div><div class="aqx-det" id="aqxD"></div></div>';
    document.body.appendChild(ex);
    const grid = $('aqxG'), zoom = v => { exTs = clamp(v, 38, 132); grid.style.setProperty('--ts', exTs + 'px'); };
    $('aqxX').onclick = () => { X.AU.sfx('ui'); closeWall(); };
    ex.addEventListener('click', e => { if (e.target === ex) { closeWall(); return; }
      const z = e.target.closest('[data-z]'); if (z) { zoom(exTs + (+z.dataset.z) * 16); X.AU.sfx('ui'); return; }
      const w = e.target.closest('[data-w]'); if (w) { exW = w.dataset.w; exSel = null; X.AU.sfx('ui'); renderEx(true); return; }
      const p = e.target.closest('[data-p]'); if (p) { exP = p.dataset.p; exSel = null; X.AU.sfx('ui'); renderEx(true); return; }
      const t = e.target.closest('[data-t]'); if (t) { exSel = exSel === t.dataset.t ? null : t.dataset.t; X.AU.sfx('pop'); renderEx(false); return; }
      const b = e.target.closest('[data-swim],[data-give],[data-unsel]'); if (!b) return;
      if (b.dataset.unsel !== undefined) { exSel = null; renderEx(false); return; }
      if (b.dataset.swim) { const id = b.dataset.swim; closeWall(); swim(id); return; }
      const id = b.dataset.give; if (X.BYID[id]) { const i = bagIdx(id); if (i >= 0) T.give(i, null); } else T.giveCrit(id, null); });
    /* two fingers (or Ctrl and the wheel) make the tiles bigger or smaller */
    let pd = 0, pt = 0; const dist = e => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
    grid.addEventListener('touchstart', e => { if (e.touches.length === 2) { pd = dist(e); pt = exTs; } }, { passive: true });
    grid.addEventListener('touchmove', e => { if (e.touches.length === 2 && pd) { e.preventDefault(); zoom(pt * dist(e) / pd); } }, { passive: false });
    grid.addEventListener('touchend', () => { pd = 0; }, { passive: true });
    grid.addEventListener('wheel', e => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoom(exTs - Math.sign(e.deltaY) * 8); } }, { passive: false });
    addEventListener('keydown', e => { if (e.code === 'Escape' && ex.classList.contains('on')) { e.stopPropagation(); closeWall(); } }, true);
    zoom(Math.min(innerWidth, innerHeight) < 500 ? 58 : 72);
  }
  function openWall(id) { if (!ex) buildEx(); X.closeAll(); if (id && !fam().ids.has(id) && exP !== 'all' && exP !== 'need') exP = 'all'; if (id) { exW = 'all'; if (exP !== 'all') exP = 'all'; } exSel = id || null; ex.classList.add('on'); exKey = null; renderEx(true); X.AU.sfx('ui'); }
  function closeWall() { if (ex) ex.classList.remove('on'); }
  function detailHTML(id, d, ppl) {
    const f = thing(id), fish = !!X.BYID[id], on = d.ids.has(id), kn = known(id), gold = d.gold.has(id);
    const pic = `<div class="aqx-pic${fish ? '' : ' sq'}"><canvas data-aq="${id}" data-dark="${on || kn ? 0 : 1}"></canvas></div>`, x = '<button class="btn aqx-un" data-unsel aria-label="Back to the wall">✕</button>';
    if (!on && !kn) return `${pic}<div class="aqx-tx"><b>? ? ?</b><small class="rar${f.rarity}t">${stars(f.rarity)}</small><p>${fish ? `A ${SHADOW[f.shadow - 1] || ''} shadow somewhere in the ${X.INFO.waters[f.water]}.` : 'Something small that lives where the water meets the land.'} Nobody in the family has brought one yet. Whoever does will light this tile.</p></div>${x}`;
    const where = fish ? `Lives ${X.whenHint(f)}.` : `A sea creature${window.NNFinds && NNFinds.whereText ? ', found ' + NNFinds.whereText(f) : ''}.`, size = fish ? ` Grows from ${f.size[0]} to ${f.size[1]} cm.` : '';
    if (on) { const by = (d.by[id] || []).map(n => { const q = ppl.find(p => p.name === n); return `<span class="aqx-by"><i style="background:${q ? q.col : '#888'}">${q ? q.ch : '?'}</i>${esc(n)}</span>`; }).join(' ');
      return `${pic}<div class="aqx-tx"><b>${gold ? '✨ Golden ' : ''}${esc(f.name)}${fresh.has(id) ? ' <span class="aqx-new">NEW</span>' : ''}</b><small class="rar${f.rarity}t">${stars(f.rarity)} ${X.RAR[f.rarity - 1]}</small><p>Given by ${by}<br>${where}${size}</p><button class="btn p" data-swim="${id}">🐟 See it swim</button></div>${x}`; }
    const have = fish ? bagIdx(id) >= 0 : !!(X.save.pack && X.save.pack[id]);
    return `${pic}<div class="aqx-tx"><b>${esc(f.name)}</b><small class="rar${f.rarity}t">${stars(f.rarity)} ${X.RAR[f.rarity - 1]}</small><p><b>The family still needs this one.</b> ${have ? `You have one in your ${fish ? 'bag' : 'pockets'} right now!` : 'You have found it before, so you know where to look.'}<br>${where}${size}</p>${have ? `<button class="btn p" data-give="${id}">🎁 Give it to the family</button>` : ''}</div>${x}`;
  }
  function renderEx(full) {
    if (!ex || !ex.classList.contains('on')) return; const d = fam(), ppl = people(), order = wallOrder(), grid = $('aqxG');
    $('aqxN').innerHTML = `<i>${d.ids.size}</i> of ${d.total}`;
    const nx = d.MILE[d.level];
    const rail = $('aqxRail'); rail.innerHTML = d.MILE.map((m, i) => `<span class="aqm${i < d.level ? ' done' : i === d.level ? ' next' : ''}"><b>${i === d.MILE.length - 1 ? 'All' : m}</b>${WSHORT[i]}${i === d.level ? `<em>${nx - d.ids.size} to go</em>` : ''}</span>`).join('');
    if (full) { const nxEl = rail.querySelector('.next'); if (nxEl) rail.scrollLeft = Math.max(0, nxEl.offsetLeft - rail.clientWidth / 2 + nxEl.offsetWidth / 2); }
    const bands = [...WALL_W, 'crit'], cnt = b => { let n = 0, a = 0; for (const id of order) if (bandOf(id) === b) { a++; if (d.ids.has(id)) n++; } return n + '/' + a; };
    $('aqxW').innerHTML = `<button class="aqc${exW === 'all' ? ' on' : ''}" data-w="all">All waters</button>` + bands.map(b => `<button class="aqc${exW === b ? ' on' : ''}" data-w="${b}" style="--wc:${TINT[b]}"><i></i>${b === 'crit' ? 'Sea creatures' : X.INFO.waters[b]} <small>${cnt(b)}</small></button>`).join('');
    $('aqxP').innerHTML = `<button class="aqc${exP === 'all' ? ' on' : ''}" data-p="all">Everyone</button>` + ppl.map((p, i) => `<button class="aqc${exP === 'p' + i ? ' on' : ''}" data-p="p${i}"><i class="bd" style="background:${p.col}">${p.ch}</i>${esc(p.name)} <small>${p.n}</small></button>`).join('') + `<button class="aqc${exP === 'need' ? ' on' : ''}" data-p="need">Still needed <small>${d.total - d.ids.size}</small></button>`;
    const who = exP[0] === 'p' && exP !== 'need' ? ppl[+exP.slice(1)] : null, k = dataKey() + '|' + exW + '|' + exP;
    if (full || k !== exKey) { exKey = k; const top = grid.scrollTop;
      const list = order.filter(id => (exW === 'all' || bandOf(id) === exW) && (exP === 'all' || (exP === 'need' ? !d.ids.has(id) : who && (d.by[id] || []).includes(who.name))));
      grid.innerHTML = list.map(id => { const on = d.ids.has(id), kn = on || known(id), q = on ? ppl.find(p => p.name === (d.by[id] || [])[0]) : null;
        return `<button class="aqt ${on ? 'on' : kn ? 'kn' : 'sh'}${d.gold.has(id) ? ' gold' : ''}${X.BYID[id] ? '' : ' sq'}" data-t="${id}" style="--wc:${TINT[bandOf(id)]}" aria-label="${on || kn ? esc(thing(id).name) : 'Not found yet'}"><canvas data-aq="${id}" data-dark="${on ? 0 : 1}"></canvas>${q ? `<i class="bd" style="background:${q.col}">${q.ch}</i>` : ''}${on && fresh.has(id) ? '<em>NEW</em>' : ''}</button>`; }).join('') || '<p class="aqx-none">Nothing here yet.</p>';
      paintTiles(grid); grid.scrollTop = top; }
    grid.querySelectorAll('.aqt.sel').forEach(b => b.classList.remove('sel')); const det = $('aqxD');
    if (exSel && thing(exSel)) { const b = grid.querySelector(`[data-t="${exSel}"]`); if (b) { b.classList.add('sel'); if (b.scrollIntoView) b.scrollIntoView({ block: 'nearest' }); } det.innerHTML = detailHTML(exSel, d, ppl); det.classList.add('on'); paintTiles(det); }
    else { det.classList.remove('on'); det.innerHTML = '<p class="aqx-hint">Tap a tile to see who gave it. Shadows are kinds nobody has given yet.</p>'; }
  }

  /* ---------- going to see one swim ---------- */
  let pending = null;
  function showStop(room, i, id) {
    const go = () => { const r = G.interior; if (!r || r.id !== room || !r.stops || !window.NNTour) return; try { r.update(.016, G.t); } catch (e) {} NNTour.open(r.stops(), i);
      if (id) setTimeout(() => { const b = document.querySelector('#vStrip [data-v="' + id + '"]'); if (b && !b.classList.contains('on')) b.click(); }, 80); };
    if (G.interior && G.interior.id === room) go(); else { pending = go; X.goRoom(room, room === 'aqua' ? null : 'wall'); }
  }
  function swim(id) { if (X.BYID[id]) showStop('aqua', 0, id); else showStop('aqua:gallery', 1, id); }
  function look() { X.closeAll(); showStop('aqua', 0); }

  let ray = null, v2 = null, given0 = null;
  window.NNAquarium = {
    look, openWall, swim,
    init(x) {
      X = x; G = X.G; T = window.NNTown; if (!T || !T.fam || !X.addRoom || !window.THREE || !window.NNFishArt) return;
      const out = () => (X.Wd.SPOTS.aqua || {}).door || { x: X.Wd.SPOTS.tank.x, z: X.Wd.SPOTS.tank.z + 4.6 }, def = (area, build) => ({ place: 'aqua', area, status: 'in the Family Aquarium', out, build, canFree: true });
      X.addRoom('aqua', def('aqua', buildHall)); X.addRoom('aqua:gallery', def('aqua:gallery', buildGallery)); X.addRoom('aqua:top', def('aqua:top', buildTop));
      X.on('room', (id, from) => {
        const inA = id && String(id).startsWith('aqua'), wasA = from && String(from).startsWith('aqua');
        if (inA && !wasA) { given0 = new Set(X.save.famGiven); T.loadFamily(); }   /* fresh news of the family on the way in */
        if (!inA && wasA) { markSeen(); closeWall(); }
        if (pending && inA) { const p = pending; pending = null; setTimeout(p, 380); } else if (!inA) pending = null;
      });
      X.on('fam', () => { ver++; if (G.interior && G.interior.kind === 'aqua') markFresh(); if (ex && ex.classList.contains('on')) renderEx(false); });
      X.on('roomtap', (cx, cy) => { const r = G.interior; if (!r || !r.wallM || G.view) return; if (!ray) { ray = new THREE.Raycaster(); v2 = new THREE.Vector2(); }
        v2.set(cx / innerWidth * 2 - 1, -(cy / innerHeight) * 2 + 1); ray.setFromCamera(v2, X.cam); const h = ray.intersectObject(r.wallM)[0]; if (h && h.uv) openWall(r.wallId(h.uv)); });
    }
  };
  /* "new" on a first ever visit is only what you give while you are here; after that, whatever arrived since you last left */
  function markFresh() {
    let stored = null; try { stored = JSON.parse(localStorage.getItem(seenKey()) || 'null'); } catch (e) {}
    const ids = [...fam().ids], was = [...fresh].join(); fresh = new Set(Array.isArray(stored) ? ids.filter(id => !stored.includes(id)) : []); if (given0) for (const id of X.save.famGiven) if (!given0.has(id) && thing(id)) fresh.add(id); if ([...fresh].join() !== was) ver++;
  }
  function markSeen() { if (fresh.size) ver++; fresh = new Set(); given0 = null; try { localStorage.setItem(seenKey(), JSON.stringify([...fam().ids])); } catch (e) {} }
})();
