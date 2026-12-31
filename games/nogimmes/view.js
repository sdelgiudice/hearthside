'use strict';
/* ============ No Gimmes: the 3D view ============
   Builds a toy diorama from a prepared hole (Sim.prep) and draws ball, flag, aim arrow and camera.
   Drawing only: nothing here affects where the ball goes. */
const View = (() => {
  const T = THREE;
  const THEMES = {
    pines: { sky: ['#9fd0ea', '#f6ead2'], rough: '#4a9a50', rough2: '#3f8a47', fringe: '#6fbf58', green: '#8fe06a', green2: '#82d460', sand: '#ecd9a0', water: '#4aa8d8', earth: '#7a5a3c', earth2: '#5d432c', wall: '#e9e2d0', flag: '#e0463c', sun: 0xfff2d6, tree: 'pine' },
    club: { sky: ['#a8dcf5', '#fdf3df'], rough: '#e8dcc0', rough2: '#dccfae', fringe: '#63a852', green: '#7adb78', green2: '#6ccf6c', sand: '#f3e2ae', water: '#5cbbe6', earth: '#c9b89a', earth2: '#a89878', wall: '#fbf6ea', trim: '#2f6b52', flag: '#f2c230', sun: 0xfff6e2, tree: 'hedge' }
    ,dino: { sky: ['#ffd08a', '#e9785a'], rough: '#5a4640', rough2: '#4a3833', fringe: '#63a852', green: '#5fd0a0', green2: '#54c394', sand: '#e8cf9a', water: '#4aa8d8', earth: '#4a3833', earth2: '#33262a', wall: '#f1e8d0', trim: '#9a8a66', flag: '#ff6a2a', sun: 0xffe2b8, tree: 'palm', pave: 'rock' },
    park: { sky: ['#b9d9ee', '#fde9c8'], rough: '#8f9a45', rough2: '#7f8a3c', fringe: '#8fbf55', green: '#9ad95e', green2: '#8dcc55', sand: '#ecd9a0', water: '#4f9fd0', earth: '#7a5a3c', earth2: '#5d432c', wall: '#e9e2d0', flag: '#e07b2c', sun: 0xffe9c4, tree: 'maple', leafy: true }
  };
  const BS = 1.3, BY = (BS - 1) * Sim.R;   // the ball is drawn a little bigger than it plays, so its paint can be seen on a phone
  Object.assign(THEMES, {
    house: { sky: ['#f7ead0', '#e6c698'], rough: '#c59a62', rough2: '#a87e48', fringe: '#63a852', green: '#6fcf7a', green2: '#62c26e', sand: '#e8d6a8', water: '#5cbbe6', earth: '#8a6a44', earth2: '#6b4f30', wall: '#f6efdc', trim: '#c8462f', flag: '#3a7bd5', sun: 0xfff0d0, tree: 'blocks', pave: 'wood' },
    pirate: { sky: ['#7fcdf0', '#e6f7ff'], rough: '#a8763f', rough2: '#86592a', fringe: '#63a852', green: '#63c9b0', green2: '#57bba2', sand: '#f0dca6', water: '#2f9fd0', earth: '#6b4526', earth2: '#4a2e18', wall: '#8a5a2c', trim: '#3a2414', flag: '#1c1c20', sun: 0xfff4dc, tree: 'palm', pave: 'wood' },
    space: { sky: ['#070b24', '#3a1c5a'], rough: '#8a8c98', rough2: '#6f7186', fringe: '#63a852', green: '#7fe0d0', green2: '#6fd0c0', sand: '#d8d2c0', water: '#5cbbe6', earth: '#5a5c6c', earth2: '#3c3d4c', wall: '#d6d9e6', trim: '#7a5bd0', flag: '#ffe27a', sun: 0xe6ecff, tree: 'rock', pave: 'moon' },
    links: { sky: ['#b4cfe2', '#eef3ea'], rough: '#a9a45a', rough2: '#948f4b', fringe: '#8dbb5a', green: '#93d86a', green2: '#86cb5f', sand: '#efe2b0', water: '#4f8fb8', earth: '#8a7a52', earth2: '#6a5c3c', wall: '#e9e2d0', flag: '#f2c230', sun: 0xf6f2e6, tree: 'gorse' },
    canyon: { sky: ['#f6c486', '#fde8c8'], rough: '#c9824a', rough2: '#b06a38', fringe: '#9fb060', green: '#8fd070', green2: '#82c365', sand: '#f0d6a0', water: '#4aa8c8', earth: '#a85a30', earth2: '#7a3e20', wall: '#e9e2d0', flag: '#2a7fd0', sun: 0xffe6c0, tree: 'cactus' },
    island: { sky: ['#72d0f0', '#fff3c8'], rough: '#5fae5a', rough2: '#4f9c4c', fringe: '#7cc860', green: '#9be070', green2: '#8dd465', sand: '#f6e8b8', water: '#35b8d6', earth: '#e6d2a0', earth2: '#c9b27a', wall: '#e9e2d0', flag: '#ff5a8a', sun: 0xfff6dc, tree: 'palm' }
  });
  let movers = [], poppers = [], trees = [], ballCv, gol = null, arrowKind = 'classic', trailKind = 'none', trailT = 0, trailI = 0; const trail = [];
  let renderer, scene, camera, root, ball, ballTex, flagGrp, arrow, arrowMat, ghostRing, hole, theme, W = 1, H = 1;
  const cam = { yaw: 0, dist: 7, over: 0, tx: 0, ty: 0, tz: 0, px: 0, py: 0, pz: 0, init: false };
  let dropT = -1, flagLift = 0, ballLight = null;
  const POSTS = {}, ZP = {}, EXT = { build: [], tick: [] };   /* filled in by view2.js: the second set of worlds */

  function init(canvas) {
    renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
    if ('outputColorSpace' in renderer) renderer.outputColorSpace = T.SRGBColorSpace;
    scene = new T.Scene(); camera = new T.PerspectiveCamera(42, 1, .1, 200);
    ballCv = document.createElement('canvas'); ballCv.width = 256; ballCv.height = 128;
    ballTex = new T.CanvasTexture(ballCv); paintBall({ bc: 'white', ba: 'red', bp: 'stripe' }); if ('colorSpace' in ballTex) ballTex.colorSpace = T.SRGBColorSpace;
    ball = new T.Mesh(new T.SphereGeometry(Sim.R, 24, 16), new T.MeshStandardMaterial({ map: ballTex, roughness: .35 })); ball.scale.setScalar(BS); ball.castShadow = true; scene.add(ball);
    arrowMat = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .9, depthTest: false, side: T.DoubleSide, vertexColors: true });
    const ag = new T.BufferGeometry(), N = 14; ag.setAttribute('position', new T.BufferAttribute(new Float32Array((N * 2 + 2 + 3) * 3), 3)); ag.setAttribute('color', new T.BufferAttribute(new Float32Array((N * 2 + 2 + 3) * 3), 3));
    const idx = []; for (let i = 0; i < N; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } const hb = N * 2 + 2; idx.push(hb, hb + 1, hb + 2); ag.setIndex(idx);
    arrow = new T.Mesh(ag, arrowMat); arrow.frustumCulled = false; arrow.renderOrder = 5; arrow.visible = false; arrow.userData.N = N; scene.add(arrow);
    resize();
  }
  function resize() {
    W = innerWidth; H = innerHeight; renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); renderer.setSize(W, H, false);
    camera.aspect = W / H; camera.fov = W > H ? 38 : 50; camera.updateProjectionMatrix();
  }

  /* ---- little helpers ---- */
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function mat(c, o) { return new T.MeshStandardMaterial(Object.assign({ color: c, roughness: .85, flatShading: true }, o)); }
  function path(g, P, sx, sz) { g.beginPath(); P.forEach((p, i) => i ? g.lineTo(sx(p[0]), sz(p[1])) : g.moveTo(sx(p[0]), sz(p[1]))); g.closePath(); }
  function zonePath(g, z, sx, sz, k) { if (z.poly) path(g, z.poly, sx, sz); else { g.beginPath(); g.arc(sx(z.x), sz(z.z), z.r * k, 0, 7); g.closePath(); } }

  /* ---- the ground picture: one painted canvas laid over the terrain ---- */
  function paint(h, th) {
    const B = h.bounds, bw = B[2] - B[0], bd = B[3] - B[1], k = Math.min(2048 / bw, 2048 / bd, 110), c = document.createElement('canvas'); c.width = Math.round(bw * k); c.height = Math.round(bd * k);
    const g = c.getContext('2d'), sx = x => (x - B[0]) * k, sz = z => (z - B[1]) * k, r = rng(h.id.length * 7919 + 11);
    g.fillStyle = th.rough; g.fillRect(0, 0, c.width, c.height);
    if (th.ground) th.ground(g, { c, k, r, h, sx, sz, th });
    else if (h.edge === 'wall' && th.pave === 'wood') {            /* floorboards, or a ship's deck */
      g.strokeStyle = th.rough2; g.lineWidth = k * .05; const s = .9 * k; for (let x = 0, col = 0; x < c.width; x += s, col++) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, c.height); g.stroke(); for (let y = (col % 2) * s * 1.6; y < c.height; y += s * 3.2) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + s, y); g.stroke(); } }
    } else if (h.edge === 'wall' && th.pave === 'moon') {     /* moon dust and craters */
      for (let i = 0; i < 160; i++) { const x = r() * c.width, y = r() * c.height, q = k * (.1 + r() * .45); g.fillStyle = th.rough2; g.beginPath(); g.arc(x, y, q, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = k * .03; g.beginPath(); g.arc(x, y, q, 3.4, 5.6); g.stroke(); }
    } else if (h.edge === 'wall' && th.pave === 'rock') {            // cracked volcanic rock
      for (let i = 0; i < 420; i++) { g.strokeStyle = r() < .12 ? 'rgba(255,120,40,.5)' : th.rough2; g.lineWidth = k * (.03 + r() * .05); let x = r() * c.width, y = r() * c.height; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 3; j++) { x += (r() - .5) * k * 1.4; y += (r() - .5) * k * 1.4; g.lineTo(x, y); } g.stroke(); }
    } else if (h.edge === 'wall') {                           // clubhouse patio: pale paving stones
      g.strokeStyle = th.rough2; g.lineWidth = k * .05; const s = 1.1 * k; for (let y = 0, row = 0; y < c.height; y += s, row++) for (let x = (row % 2) * -s / 2; x < c.width; x += s) g.strokeRect(x, y, s, s);
    } else { for (let i = 0; i < 2600; i++) { g.fillStyle = r() < .5 ? th.rough2 : 'rgba(255,255,255,.05)'; const x = r() * c.width, y = r() * c.height; g.fillRect(x, y, k * .06, k * (.1 + r() * .16)); }
      if (th.leafy) for (let i = 0; i < 900; i++) { g.fillStyle = ['#d9822b', '#c8502a', '#e8b43a'][r() * 3 | 0]; g.beginPath(); g.arc(r() * c.width, r() * c.height, k * (.04 + r() * .05), 0, 7); g.fill(); }
      g.lineJoin = 'round'; g.strokeStyle = th.fringe; g.lineWidth = h.fringe * 2 * k; path(g, h.green, sx, sz); g.stroke(); }
    g.save(); path(g, h.green, sx, sz); g.clip(); g.fillStyle = th.green; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = th.green2; const sw = 1.1 * k; for (let y = 0, i = 0; y < c.height; y += sw, i++) if (i % 2) g.fillRect(0, y, c.width, sw);   // mowing stripes
    if (th.greenDeco) th.greenDeco(g, { c, k, r, h, sx, sz, th }); g.restore();
    for (const z of h.zones) { if (z.s === 'deck') continue; zonePath(g, z, sx, sz, k); const zf = (th.zone && th.zone[z.s]) || ZP[z.s]; if (zf) zf(g, z, { c, k, r, h, sx, sz, th }); else if (z.s === 'sand') { g.fillStyle = th.sand; g.fill(); g.save(); g.clip(); for (let i = 0; i < 500; i++) { g.fillStyle = r() < .5 ? 'rgba(160,130,70,.25)' : 'rgba(255,255,255,.3)'; g.fillRect(r() * c.width, r() * c.height, k * .05, k * .05); } g.restore(); g.strokeStyle = 'rgba(120,95,50,.45)'; g.lineWidth = k * .07; zonePath(g, z, sx, sz, k); g.stroke(); }
      else if (z.s === 'water') { g.fillStyle = th.water; g.fill(); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = k * .09; g.stroke(); g.save(); g.clip(); g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = k * .04; for (let i = 0; i < 40; i++) { const x = r() * c.width, y = r() * c.height; g.beginPath(); g.moveTo(x, y); g.lineTo(x + k * .5, y); g.stroke(); } g.restore(); }
      else if (z.s === 'lava') { g.fillStyle = '#ff5a1f'; g.fill(); g.strokeStyle = '#3a1a14'; g.lineWidth = k * .12; g.stroke(); g.save(); g.clip(); for (let i = 0; i < 90; i++) { g.fillStyle = r() < .5 ? 'rgba(255,220,80,.7)' : 'rgba(170,30,10,.5)'; g.beginPath(); g.arc(r() * c.width, r() * c.height, k * (.08 + r() * .22), 0, 7); g.fill(); } g.restore(); }
      else if (z.s === 'tar') { g.fillStyle = '#1d1a1c'; g.fill(); g.strokeStyle = '#3b3236'; g.lineWidth = k * .1; g.stroke(); g.save(); g.clip(); for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(255,255,255,.08)'; g.beginPath(); g.arc(r() * c.width, r() * c.height, k * (.06 + r() * .14), 0, 7); g.fill(); } g.restore(); }
      else if (z.s === 'slick') { g.fillStyle = 'rgba(170,225,255,.55)'; g.fill(); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = k * .05; g.stroke(); }
      else if (z.s === 'leaves') { g.save(); g.clip(); for (let i = 0; i < 2600; i++) { g.fillStyle = ['#d9822b', '#c8502a', '#e8b43a', '#a8481f'][r() * 4 | 0]; g.beginPath(); g.arc(r() * c.width, r() * c.height, k * (.05 + r() * .06), 0, 7); g.fill(); } g.restore(); }
      else if (z.s === 'rug') { g.fillStyle = '#b8402f'; g.fill(); g.strokeStyle = '#f1d9a0'; g.lineWidth = k * .12; g.stroke(); g.save(); g.clip(); g.strokeStyle = 'rgba(241,217,160,.5)'; g.lineWidth = k * .05; for (let i = -20; i < 60; i++) { g.beginPath(); g.moveTo(i * k * .7, 0); g.lineTo(i * k * .7 + c.height, c.height); g.stroke(); } g.restore(); }
      else if (z.s === 'void') { g.fillStyle = '#05060f'; g.fill(); g.strokeStyle = '#7a5bd0'; g.lineWidth = k * .1; g.stroke(); g.save(); g.clip(); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(255,255,255,${.3 + r() * .7})`; g.fillRect(r() * c.width, r() * c.height, k * .03, k * .03); } g.restore(); }
      else if (z.s === 'boost') {                              /* a fan: arrows the way it blows */
        g.fillStyle = 'rgba(255,255,255,.2)'; g.fill(); g.save(); g.clip(); const L = Math.hypot(z.ax, z.az) || 1, ux = z.ax / L, uz = z.az / L; g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = k * .08; g.lineCap = 'round';
        for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) { const cx = sx(z.x) + (a * ux - b * uz) * k * .9, cy = sz(z.z) + (a * uz + b * ux) * k * .9; g.beginPath(); g.moveTo(cx - (ux + uz) * k * .16, cy - (uz - ux) * k * .16); g.lineTo(cx + ux * k * .12, cy + uz * k * .12); g.lineTo(cx - (ux - uz) * k * .16, cy - (uz + ux) * k * .16); g.stroke(); } g.restore(); } }
    for (const f of h.terrain) if (f.t === 'ramp') {         // wooden ramp with chevrons
      const px = -f.nz, pz = f.nx, L = f.len + (f.top || 0), q = (d, s) => [sx(f.x + f.nx * d + px * s), sz(f.z + f.nz * d + pz * s)];
      g.fillStyle = '#c99a5b'; g.beginPath(); [q(0, -f.w), q(L, -f.w), q(L, f.w), q(0, f.w)].forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(90,55,20,.45)'; g.lineWidth = k * .04; for (let d = .3; d < L; d += .3) { const a = q(d, -f.w), b = q(d, f.w); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
      g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = k * .09; for (let d = .5; d < f.len - .3; d += .7) { const a = q(d, -f.w * .5), b = q(d + .35, 0), e = q(d, f.w * .5); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(e[0], e[1]); g.stroke(); } }
    for (const t of h.tunnels) { g.fillStyle = '#120c08'; g.beginPath(); g.arc(sx(t.x), sz(t.z), t.r * k, 0, 7); g.fill(); g.fillStyle = '#3a2a1c'; g.beginPath(); g.arc(sx(t.tx), sz(t.tz), .3 * k, 0, 7); g.fill(); }
    for (const p of h.poppers) { g.fillStyle = p.kind === 'geyser' ? '#7a2a10' : '#2a1c10'; g.beginPath(); g.arc(sx(p.x), sz(p.z), p.r * .95 * k, 0, 7); g.fill(); }
    /* tee marker and cup */
    g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.arc(sx(h.tee.x), sz(h.tee.z), k * .2, 0, 7); g.fill();
    g.fillStyle = '#f4f1e6'; g.beginPath(); g.arc(sx(h.cup.x), sz(h.cup.z), (Sim.CUP_R + .035) * k, 0, 7); g.fill();
    const cg = g.createRadialGradient(sx(h.cup.x), sz(h.cup.z) + k * .08, 0, sx(h.cup.x), sz(h.cup.z), Sim.CUP_R * k); cg.addColorStop(0, '#000'); cg.addColorStop(1, '#241a12'); g.fillStyle = cg; g.beginPath(); g.arc(sx(h.cup.x), sz(h.cup.z), Sim.CUP_R * k, 0, 7); g.fill();
    const t = new T.CanvasTexture(c); if ('colorSpace' in t) t.colorSpace = T.SRGBColorSpace; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); return t;
  }

  function loadHole(h) {
    hole = h; theme = THEMES[h.look || h.world] || THEMES.pines;
    if (root) { scene.remove(root); root.traverse(o => { if (o.geometry) o.geometry.dispose(); for (const m of o.material ? [].concat(o.material) : []) { if (m.map && m.map !== ballTex) m.map.dispose(); m.dispose(); } }); }
    root = new T.Group(); scene.add(root); for (const f of EXT.reset || []) f();
    document.body.style.background = `linear-gradient(${theme.sky[0]}, ${theme.sky[1]})`;
    const B = h.bounds, bw = B[2] - B[0], bd = B[3] - B[1], st = .25, nx = Math.ceil(bw / st), nz = Math.ceil(bd / st), base = -1.6;
    /* terrain */
    const pos = [], uv = [], ix = [];
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = B[0] + bw * i / nx, z = B[1] + bd * j / nz; pos.push(x, Sim.heightAt(h, x, z), z); uv.push(i / nx, 1 - j / nz); }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; ix.push(a, c, b, b, c, d); }
    const tg = new T.BufferGeometry(); tg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); tg.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); tg.setIndex(ix); tg.computeVertexNormals();
    const terr = new T.Mesh(tg, new T.MeshStandardMaterial({ map: paint(h, theme), roughness: .95 })); terr.receiveShadow = true; root.add(terr);
    /* the chunky slab the hole sits on */
    const sp = [], si = []; let n = 0; const side = (x1, z1, x2, z2) => { sp.push(x1, Sim.heightAt(h, x1, z1), z1, x2, Sim.heightAt(h, x2, z2), z2, x1, base, z1, x2, base, z2); si.push(n, n + 2, n + 1, n + 1, n + 2, n + 3); n += 4; };
    for (let i = 0; i < nx; i++) { const a = B[0] + bw * i / nx, b = B[0] + bw * (i + 1) / nx; side(a, B[3], b, B[3]); side(b, B[1], a, B[1]); }
    for (let j = 0; j < nz; j++) { const a = B[1] + bd * j / nz, b = B[1] + bd * (j + 1) / nz; side(B[2], b, B[2], a); side(B[0], a, B[0], b); }
    const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.Float32BufferAttribute(sp, 3)); sg.setIndex(si); sg.computeVertexNormals(); root.add(new T.Mesh(sg, mat(theme.earth)));
    const foot = new T.Mesh(new T.BoxGeometry(bw + .7, .5, bd + .7), mat(theme.earth2)); foot.position.set((B[0] + B[2]) / 2, base - .25, (B[1] + B[3]) / 2); root.add(foot);
    /* boards, posts */
    const wm = mat(theme.wall, { flatShading: false }), tm = mat(theme.trim || theme.wall);
    for (const w of h.segs) { const dx = w.x2 - w.x1, dz = w.z2 - w.z1, L = Math.hypot(dx, dz), mx = (w.x1 + w.x2) / 2, mz = (w.z1 + w.z2) / 2, y = Math.max(Sim.heightAt(h, w.x1, w.z1), Sim.heightAt(h, w.x2, w.z2), Sim.heightAt(h, mx, mz));
      const off = w.rim ? .13 : 0, ox = w.rim ? dz / L * off * rimSide(h, w) : 0, oz = w.rim ? -dx / L * off * rimSide(h, w) : 0;
      const m = new T.Mesh(new T.BoxGeometry(L + (w.rim ? .26 : 0), Sim.WALL_H + .5, .26), wm); m.position.set(mx + ox, y + (Sim.WALL_H - .5) / 2, mz + oz); m.rotation.y = -Math.atan2(dz, dx); m.castShadow = m.receiveShadow = true; root.add(m);
      const cap = new T.Mesh(new T.BoxGeometry(L + (w.rim ? .34 : .06), .07, .34), tm); cap.position.set(mx + ox, y + Sim.WALL_H + .03, mz + oz); cap.rotation.y = m.rotation.y; root.add(cap); if (theme.wallFx) theme.wallFx(m, cap, w, L, root); }
    for (const p of h.posts) { const y = Sim.heightAt(h, p[0], p[1]);
      { const pf = POSTS[p[4]] || (p[3] > 1 ? theme.bumper : theme.post); if (pf) { const o = pf(p, y, theme); o.position.set(p[0], y, p[1]); root.add(o); continue; } }
      if (p[4] === 'rock') { const b = new T.Mesh(new T.IcosahedronGeometry(p[2] * 1.05, 0), mat('#b5683c')); b.scale.y = 1.5; b.position.set(p[0], y + p[2] * 1.1, p[1]); b.castShadow = true; root.add(b); continue; }
      if (p[4] === 'trunk') { const tr = new T.Mesh(new T.CylinderGeometry(p[2] * .7, p[2], 1.3, 8), mat('#8a6a48')); tr.position.set(p[0], y + .65, p[1]); tr.castShadow = true; root.add(tr); const top = new T.Mesh(new T.ConeGeometry(p[2] * 1.4, .5, 7), mat('#3fa055')); top.position.set(p[0], y + 1.5, p[1]); root.add(top); continue; }
      if (p[4] === 'oak') { const tr = new T.Mesh(new T.CylinderGeometry(p[2] * .8, p[2] * 1.05, 2.6, 9), mat('#6b4a2e')); tr.position.set(p[0], y + 1.3, p[1]); tr.castShadow = true; root.add(tr);
        for (let i = 0; i < 3; i++) { const cn = new T.Mesh(new T.IcosahedronGeometry(1.5 - i * .25, 1), new T.MeshStandardMaterial({ color: ['#d9822b', '#c8502a', '#e8b43a'][i], flatShading: true, transparent: true, opacity: .5, depthWrite: false })); cn.position.set(p[0] + (i - 1) * .8, y + 3.5 + i * .35, p[1] + (i % 2) * .7); root.add(cn); } continue; }
      if (p[3] > 1) { const st = new T.Mesh(new T.CylinderGeometry(p[2] * .7, p[2] * .8, .3, 14), mat('#fbf6ea', { flatShading: false })); st.position.set(p[0], y + .15, p[1]); root.add(st);
        const cap = new T.Mesh(new T.CylinderGeometry(p[2], p[2], .2, 18), mat('#e0463c', { flatShading: false })); cap.position.set(p[0], y + .38, p[1]); cap.castShadow = true; root.add(cap); continue; }
      const m = new T.Mesh(new T.CylinderGeometry(p[2], p[2] * 1.15, .6, 14), tm); m.position.set(p[0], y + .3, p[1]); m.castShadow = true; root.add(m);
      const top = new T.Mesh(new T.SphereGeometry(p[2] * 1.05, 12, 8), mat(theme.flag, { flatShading: false })); top.position.set(p[0], y + .62, p[1]); top.castShadow = true; root.add(top); }
    /* flag */
    flagGrp = new T.Group(); const pole = new T.Mesh(new T.CylinderGeometry(.022, .022, 2.1, 6), mat('#f4f1e6', { flatShading: false })); pole.position.y = 1.05; pole.castShadow = true; flagGrp.add(pole);
    const fs = new T.Shape(); fs.moveTo(0, 0); fs.lineTo(.62, -.2); fs.lineTo(0, -.42); const fl = new T.Mesh(new T.ShapeGeometry(fs), new T.MeshStandardMaterial({ color: theme.flag, side: T.DoubleSide, roughness: .7 })); fl.position.set(.02, 2.08, 0); fl.castShadow = true; flagGrp.add(fl); flagGrp.userData.fl = fl;
    flagGrp.position.set(h.cup.x, Sim.heightAt(h, h.cup.x, h.cup.z) - .05, h.cup.z); root.add(flagGrp);
    /* scenery */
    trees = []; const r = rng(h.id.length * 131 + h.n * 17 + 7), want = h.trees == null ? 14 : h.trees; let tries = 0, made = 0;
    while (made < want && tries++ < 900) { const x = B[0] + .7 + r() * (bw - 1.4), z = B[1] + .7 + r() * (bd - 1.4);
      if (Sim.inPoly(h.green, x, z) || Sim.surfaceAt(h, x, z) !== (h.edge === 'wall' ? 'green' : 'rough')) continue; if (nearGreen(h, x, z, h.edge === 'wall' ? 1 : 1.5)) continue;
      const y = Sim.heightAt(h, x, z), s = .7 + r() * .7; const tr = (TREES[theme.tree] || hedge)(x, y, z, s, r); root.add(tr); trees.push(tr); made++; }
    buildThings(h);
    if (theme.set) theme.set({ h, root, B, bw, bd, base, theme, trees, flagGrp });
    /* light */
    const lt = theme.light || {}; scene.fog = theme.fog ? new T.Fog(theme.fog[0], theme.fog[1], theme.fog[2]) : null;
    root.add(new T.HemisphereLight(lt.sky || 0xffffff, lt.ground || 0xa8b890, lt.hemi || 1.35));
    if (!ballLight) { ballLight = new T.PointLight(0xffffff, 0, 5, 1.6); scene.add(ballLight); } ballLight.intensity = theme.glow ? 5 : 0;
    ball.material.emissive.setHex(theme.glow ? 0xffffff : 0); ball.material.emissiveMap = theme.glow ? ballTex : null; ball.material.emissiveIntensity = theme.glow ? .55 : 0; ball.material.needsUpdate = true;
    const sun = new T.DirectionalLight(theme.sun, lt.sun || 1.9), cx = (B[0] + B[2]) / 2, cz = (B[1] + B[3]) / 2, ext = Math.max(bw, bd) * .75; sun.position.set(cx - 9, 16, cz + 7); sun.target.position.set(cx, 0, cz); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext, near: 1, far: 60 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .03; root.add(sun, sun.target);
    cam.init = false; dropT = -1; flagLift = 0; ball.scale.setScalar(BS); ball.quaternion.identity();
  }
  function rimSide(h, w) { const mx = (w.x1 + w.x2) / 2, mz = (w.z1 + w.z2) / 2, dx = w.x2 - w.x1, dz = w.z2 - w.z1, L = Math.hypot(dx, dz); return Sim.inPoly(h.green, mx + dz / L * .1, mz - dx / L * .1) ? -1 : 1; }
  function nearGreen(h, x, z, d) { for (let a = 0; a < 8; a++) if (Sim.inPoly(h.green, x + Math.cos(a * .785) * d, z + Math.sin(a * .785) * d)) return true; return false; }
  function pine(x, y, z, s, r) { const g = new T.Group(), c = ['#2f6b3f', '#357a47', '#2a5f3a'][r() * 3 | 0]; const tr = new T.Mesh(new T.CylinderGeometry(.09 * s, .13 * s, .5 * s, 6), mat('#6b4a2e')); tr.position.y = .25 * s; g.add(tr);
    for (let i = 0; i < 3; i++) { const k = new T.Mesh(new T.ConeGeometry((.62 - i * .15) * s, .85 * s, 7), mat(c)); k.position.y = (.75 + i * .5) * s; k.castShadow = true; g.add(k); } g.position.set(x, y, z); g.rotation.y = r() * 6; return g; }
  function hedge(x, y, z, s, r) { const g = new T.Group(), pot = new T.Mesh(new T.CylinderGeometry(.3 * s, .22 * s, .34 * s, 8), mat('#c9744a')); pot.position.y = .17 * s; pot.castShadow = true; g.add(pot);
    const b = new T.Mesh(r() < .5 ? new T.SphereGeometry(.42 * s, 8, 6) : new T.ConeGeometry(.4 * s, 1.1 * s, 8), mat(['#2f6b52', '#3c8a5c'][r() * 2 | 0])); b.position.y = (r() < .5 ? .7 : .85) * s; b.castShadow = true; g.add(b); g.position.set(x, y, z); return g; }

  function maple(x, y, z, s, r) { const g = new T.Group(), tr = new T.Mesh(new T.CylinderGeometry(.1 * s, .15 * s, .9 * s, 6), mat('#6b4a2e')); tr.position.y = .45 * s; g.add(tr);
    const b = new T.Mesh(new T.IcosahedronGeometry(.75 * s, 0), mat(['#d9822b', '#c8502a', '#e8b43a', '#b8402a'][r() * 4 | 0])); b.position.y = 1.35 * s; b.castShadow = true; g.add(b); g.position.set(x, y, z); g.rotation.y = r() * 6; return g; }
  function palm(x, y, z, s, r) { const g = new T.Group(), tr = new T.Mesh(new T.CylinderGeometry(.07 * s, .12 * s, 1.5 * s, 6), mat('#8a6a48')); tr.position.y = .75 * s; tr.castShadow = true; g.add(tr);
    for (let i = 0; i < 6; i++) { const l = new T.Mesh(new T.ConeGeometry(.2 * s, 1.1 * s, 4), mat(i % 2 ? '#2f8a4a' : '#3fa055')); l.position.set(Math.cos(i * 1.05) * .45 * s, 1.5 * s, Math.sin(i * 1.05) * .45 * s); l.rotation.z = Math.cos(i * 1.05) * -1.25; l.rotation.x = Math.sin(i * 1.05) * 1.25; l.castShadow = true; g.add(l); } g.position.set(x, y, z); g.rotation.y = r() * 6; return g; }
  function blocks(x, y, z, s, r) { const g = new T.Group(), cs = ['#e0463c', '#3a7bd5', '#f4c430', '#3fae5a']; let h = 0; for (let i = 0; i < 2 + (r() * 2 | 0); i++) { const q = (.5 - i * .08) * s, b = new T.Mesh(new T.BoxGeometry(q, q, q), mat(cs[r() * 4 | 0])); b.position.y = h + q / 2; b.rotation.y = r() * 1.5; b.castShadow = true; g.add(b); h += q; } g.position.set(x, y, z); return g; }
  function rock(x, y, z, s, r) { const g = new T.Group(), b = new T.Mesh(new T.IcosahedronGeometry(.45 * s, 0), mat('#7b7d8e')); b.position.y = .3 * s; b.castShadow = true; g.add(b); if (r() < .5) { const k = new T.Mesh(new T.ConeGeometry(.16 * s, .9 * s, 5), mat('#9a7be0', { emissive: 0x5a3bb0, emissiveIntensity: .5 })); k.position.set(.25 * s, .5 * s, 0); k.rotation.z = -.3; g.add(k); } g.position.set(x, y, z); g.rotation.y = r() * 6; return g; }
  function cactus(x, y, z, s, r) { const g = new T.Group(), c = '#4f9a58', t = new T.Mesh(new T.CylinderGeometry(.14 * s, .16 * s, 1.3 * s, 8), mat(c)); t.position.y = .65 * s; t.castShadow = true; g.add(t); for (const sx of [-1, 1]) if (r() < .8) { const a = new T.Mesh(new T.CylinderGeometry(.09 * s, .09 * s, .5 * s, 6), mat(c)); a.position.set(sx * .28 * s, (.7 + r() * .3) * s, 0); a.castShadow = true; g.add(a); const j = new T.Mesh(new T.CylinderGeometry(.09 * s, .09 * s, .3 * s, 6), mat(c)); j.rotation.z = Math.PI / 2; j.position.set(sx * .18 * s, (.5 + r() * .2) * s, 0); g.add(j); } g.position.set(x, y, z); g.rotation.y = r() * 6; return g; }
  function gorse(x, y, z, s, r) { const g = new T.Group(), b = new T.Mesh(new T.IcosahedronGeometry(.5 * s, 0), mat(r() < .4 ? '#c9b23a' : '#6f8a3c')); b.scale.y = .6; b.position.y = .25 * s; b.castShadow = true; g.add(b); g.position.set(x, y, z); g.rotation.y = r() * 6; return g; }
  const TREES = { pine, hedge, maple, palm, blocks, rock, cactus, gorse };

  /* ---- hazards that move: carts, geese, boulders, raptors, gophers, geysers ---- */
  function part(g, geo, c, x, y, z, o) { const m = new T.Mesh(geo, mat(c, o)); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; }
  const KINDS = {
    cart(r) { const g = new T.Group(); part(g, new T.BoxGeometry(r * 1.3, r * .55, r * 1.9), '#fbf6ea', 0, r * .5, 0); part(g, new T.BoxGeometry(r * 1.35, r * .1, r * 1.5), '#2f6b52', 0, r * 1.55, -.05); for (const sx of [-1, 1]) for (const sz of [-1, 1]) { part(g, new T.CylinderGeometry(.03, .03, r * .9, 5), '#2f6b52', sx * r * .58, r * 1.1, sz * r * .65); const w = part(g, new T.CylinderGeometry(r * .26, r * .26, r * .2, 10), '#2a2a2a', sx * r * .68, r * .26, sz * r * .62); w.rotation.z = Math.PI / 2; } part(g, new T.BoxGeometry(r * 1.1, r * .4, r * .15), '#e0463c', 0, r * .75, -r * .5); return g; },
    goose(r) { const g = new T.Group(), b = part(g, new T.SphereGeometry(r * .95, 10, 8), '#fbfbf6', 0, r * 1.0, 0, { flatShading: false }); b.scale.set(.8, .8, 1.25); const n = part(g, new T.CylinderGeometry(r * .17, r * .2, r * 1.3, 7), '#fbfbf6', 0, r * 2, r * .85, { flatShading: false }); n.rotation.x = .25; part(g, new T.SphereGeometry(r * .3, 8, 6), '#fbfbf6', 0, r * 2.7, r * 1.05, { flatShading: false }); const k = part(g, new T.ConeGeometry(r * .14, r * .5, 6), '#f2912a', 0, r * 2.65, r * 1.45); k.rotation.x = Math.PI / 2; for (const sx of [-1, 1]) part(g, new T.CylinderGeometry(.03, .03, r * .6, 5), '#f2912a', sx * r * .3, r * .3, 0); return g; },
    boulder(r) { const g = new T.Group(), b = part(g, new T.IcosahedronGeometry(r, 0), '#7d6f66', 0, r, 0); g.userData.roll = b; return g; },
    raptor(r) { const g = new T.Group(), c = '#4f9a58'; const b = part(g, new T.SphereGeometry(r * .8, 8, 6), c, 0, r * 1.5, 0); b.scale.set(.8, .9, 1.5); const t = part(g, new T.ConeGeometry(r * .35, r * 2, 6), c, 0, r * 1.6, -r * 1.7); t.rotation.x = -Math.PI / 2 + .15; const n = part(g, new T.CylinderGeometry(r * .25, r * .32, r, 6), c, 0, r * 2.2, r * .95); n.rotation.x = .5; const hd = part(g, new T.BoxGeometry(r * .5, r * .5, r * 1), '#5fb068', 0, r * 2.7, r * 1.45); part(g, new T.BoxGeometry(r * .52, r * .1, r * .1), '#fff', 0, r * 2.55, r * 1.9); for (const sx of [-1, 1]) { part(g, new T.CylinderGeometry(r * .13, r * .1, r * 1.2, 5), '#3f8048', sx * r * .4, r * .6, 0); part(g, new T.SphereGeometry(r * .08, 6, 4), '#201a10', sx * r * .26, r * 2.85, r * 1.6); } g.userData.bob = true; return g; },
    gopher(r) { const g = new T.Group(); part(g, new T.CylinderGeometry(r * .8, r * .9, r * 1.6, 10), '#8a5f3c', 0, r * .8, 0, { flatShading: false }); part(g, new T.SphereGeometry(r * .8, 10, 8), '#8a5f3c', 0, r * 1.6, 0, { flatShading: false }); part(g, new T.SphereGeometry(r * .3, 8, 6), '#c9a27c', 0, r * 1.5, r * .68, { flatShading: false }); part(g, new T.BoxGeometry(r * .3, r * .28, .04), '#fff', 0, r * 1.25, r * .82); for (const sx of [-1, 1]) { part(g, new T.SphereGeometry(r * .11, 6, 4), '#18120c', sx * r * .32, r * 1.95, r * .62); part(g, new T.SphereGeometry(r * .2, 6, 4), '#6f4a2c', sx * r * .62, r * 2.3, 0); } return g; },
    train(r) { const g = new T.Group(); part(g, new T.BoxGeometry(r * 1.1, r * .8, r * 1.9), '#e0463c', 0, r * .7, 0); part(g, new T.BoxGeometry(r * 1.1, r * .7, r * .8), '#3a7bd5', 0, r * 1.4, -r * .5); const c = part(g, new T.CylinderGeometry(r * .18, r * .22, r * .6, 8), '#26262b', 0, r * 1.4, r * .55); for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const w = part(g, new T.CylinderGeometry(r * .3, r * .3, r * .16, 10), '#f4c430', sx * r * .6, r * .3, sz * r * .55); w.rotation.z = Math.PI / 2; } return g; },
    cat(r) { const g = new T.Group(), c = '#e08a3c', b = part(g, new T.SphereGeometry(r * .8, 10, 8), c, 0, r * .8, 0, { flatShading: false }); b.scale.set(.85, .8, 1.4); part(g, new T.SphereGeometry(r * .5, 10, 8), c, 0, r * 1.3, r * 1.0, { flatShading: false }); for (const sx of [-1, 1]) { part(g, new T.ConeGeometry(r * .16, r * .3, 4), c, sx * r * .28, r * 1.8, r * 1.0); part(g, new T.SphereGeometry(r * .07, 6, 4), '#1c2a14', sx * r * .2, r * 1.38, r * 1.44); } const t = part(g, new T.CylinderGeometry(r * .08, r * .1, r * 1.3, 6), c, 0, r * 1.2, -r * 1.3); t.rotation.x = -.7; return g; },
    crab(r) { const g = new T.Group(), b = part(g, new T.SphereGeometry(r, 10, 8), '#e0463c', 0, r * .5, 0, { flatShading: false }); b.scale.set(1.2, .5, .9); for (const sx of [-1, 1]) { part(g, new T.SphereGeometry(r * .32, 8, 6), '#c8301e', sx * r * 1.15, r * .7, r * .5); part(g, new T.SphereGeometry(r * .1, 6, 4), '#fff', sx * r * .3, r * 1.0, r * .5); } return g; },
    barrel(r) { const g = new T.Group(), b = part(g, new T.CylinderGeometry(r, r, r * 1.7, 12), '#8a5a2c', 0, r, 0); b.rotation.z = Math.PI / 2; for (const sx of [-1, 1]) { const h = part(g, new T.CylinderGeometry(r * 1.03, r * 1.03, r * .14, 12), '#3a2414', sx * r * .5, r, 0); h.rotation.z = Math.PI / 2; } g.userData.spin = true; return g; },
    asteroid(r) { const g = new T.Group(), b = part(g, new T.IcosahedronGeometry(r, 0), '#8a8498', 0, r, 0); g.userData.roll = b; return g; },
    alien(r) { const g = new T.Group(), c = '#6fd06a'; part(g, new T.CylinderGeometry(r * .7, r * .8, r * 1.4, 10), c, 0, r * .7, 0, { flatShading: false }); part(g, new T.SphereGeometry(r * .8, 10, 8), c, 0, r * 1.5, 0, { flatShading: false }); for (const sx of [-1, 1]) { part(g, new T.SphereGeometry(r * .2, 8, 6), '#111', sx * r * .3, r * 1.6, r * .62); part(g, new T.CylinderGeometry(.02, .02, r * .7, 4), c, sx * r * .3, r * 2.4, 0); part(g, new T.SphereGeometry(r * .1, 6, 4), '#ffe27a', sx * r * .3, r * 2.8, 0); } return g; },
    geyser(r) { const g = new T.Group(); part(g, new T.ConeGeometry(r * .9, r * 3.4, 9), '#ff7a2a', 0, r * 1.7, 0, { emissive: 0xff4a10, emissiveIntensity: .7 }); part(g, new T.ConeGeometry(r * .5, r * 2.4, 7), '#ffd84a', 0, r * 2.4, 0, { emissive: 0xffb020, emissiveIntensity: .9 }); return g; }
  };
  function buildThings(h) {
    movers = h.movers.map(m => { const g = (KINDS[m.kind] || KINDS.boulder)(m.r); root.add(g); return { m, g }; });
    poppers = h.poppers.map(p => { const g = (KINDS[p.kind] || KINDS.gopher)(p.r); g.position.set(p.x, 0, p.z); root.add(g); return { p, g, k: 0 }; });
    for (const t of h.tunnels) { if (theme.tunnelFx && theme.tunnelFx(t, h, root, theme)) continue; if (t.vy) {                   /* a cannon, pointing where it will fire */
        const cg = new T.Group(), y = Sim.heightAt(h, t.x, t.z); const b = part(cg, new T.CylinderGeometry(.3, .4, 1.3, 12), '#2b2b30', 0, .55, .25, { flatShading: false }); b.rotation.x = .95; part(cg, new T.TorusGeometry(.31, .05, 6, 14), '#d4a017', 0, .95, .82, { flatShading: false }).rotation.x = .95 + Math.PI / 2; for (const sx of [-1, 1]) { const w = part(cg, new T.CylinderGeometry(.28, .28, .1, 12), '#6b4526', sx * .42, .28, 0); w.rotation.z = Math.PI / 2; }
        cg.position.set(t.x, y, t.z); cg.rotation.y = Math.atan2(t.dx, t.dz); root.add(cg); continue; }
      const ring = new T.Mesh(new T.TorusGeometry(t.r, .09, 8, 18), mat('#6b4a2e', { flatShading: false })); ring.rotation.x = Math.PI / 2; ring.position.set(t.x, Sim.heightAt(h, t.x, t.z) + .04, t.z); root.add(ring);
      const out = new T.Mesh(new T.TorusGeometry(.3, .07, 8, 16), mat('#c9a27c', { flatShading: false })); out.rotation.x = Math.PI / 2; out.position.set(t.tx, Sim.heightAt(h, t.tx, t.tz) + .03, t.tz); root.add(out); }
    for (const f of EXT.build) f(h, root, theme);
  }
  function moveThings(clock, dt) {
    for (const o of movers) { const q = Sim.moverAt(o.m, clock), y = Sim.heightAt(hole, q.x, q.z); o.g.position.set(q.x, y + (o.g.userData.bob ? Math.abs(Math.sin(clock / 14)) * .08 : 0), q.z); o.g.rotation.y = Math.atan2(q.vx, q.vz);
      if (o.g.userData.spin) o.g.children[0].rotation.x = clock / 240 * Math.hypot(q.vx, q.vz) / o.m.r;
      if (o.g.userData.roll) o.g.userData.roll.rotation.x = clock / 240 * Math.hypot(q.vx, q.vz) / o.m.r * (q.dir > 0 ? 1 : 1); }
    for (const o of poppers) { const up = Sim.popperUp(o.p, clock) ? 1 : 0; o.k += (up - o.k) * Math.min(1, dt * 14 + (dt ? 0 : 1)); const y = Sim.heightAt(hole, o.p.x, o.p.z); o.g.position.y = y - (1 - o.k) * o.p.r * 3.6; o.g.visible = o.k > .03; }
    for (const f of EXT.tick) f(clock, dt, hole, cam, theme);
  }

  /* ---- ball ---- */
  const _ax = new T.Vector3(), _q = new T.Quaternion();
  function setBall(b, dt) {
    if (dropT >= 0) return;
    const dx = b.x - ball.position.x, dz = b.z - ball.position.z, d = Math.hypot(dx, dz);
    if (d > 1e-5 && d < 2 && !b.rest) { _ax.set(dz / d, 0, -dx / d); _q.setFromAxisAngle(_ax, d / Sim.R); ball.quaternion.premultiply(_q); }
    ball.position.set(b.x, b.y + BY, b.z); if (ballLight) ballLight.position.set(b.x, b.y + .5, b.z); ball.visible = true; trailStep(b, dt || 0, !b.rest);
    if (cam.shop) ball.rotation.y += (dt || 0) * .9;
    if (gol) { gol.visible = gol.children.length > 0; gol.position.set(b.x, b.y + BY * 2.1, b.z); gol.scale.setScalar(.92); gol.rotation.y = cam.yaw + Math.PI; }
  }
  function tint(hex) { ball.material.color.setHex(hex == null ? 0xffffff : hex); }
  function dropBall() { dropT = 0; if (gol) gol.visible = false; }
  function resetBall() { dropT = -1; ball.scale.setScalar(BS); ball.visible = true; }

  /* ---- drip: the ball's paint job, the trail behind it, the topper, the celebration ---- */
  const COL = { white: '#fdfdf8', red: '#e0463c', blue: '#3a7bd5', yellow: '#f4c430', green: '#3fae5a', pink: '#f48fb1', orange: '#f2812a', black: '#26262b', gold: '#d4a017', lime: '#b6e33a', purple: '#8e5bd0', navy: '#27364f', khaki: '#c9b27a', teal: '#2bb3a3' };
  function paintBall(L, cv) {
    const g = (cv || ballCv).getContext('2d'), W = 256, H = 128, a = COL[L.ba] || COL.red; g.fillStyle = COL[L.bc] || COL.white; g.fillRect(0, 0, W, H); g.fillStyle = a; g.strokeStyle = a;
    const p = L.bp;
    if (p === 'cardigan') {                                    // the Champion's Cardigan: deliberately hideous knitwear
      g.fillStyle = '#b8962e'; g.fillRect(0, 0, W, H); const cs = ['#7a1f2b', '#1f7a6e', '#e9dfc0', '#d9602a'];
      for (let r = 0; r < 4; r++) { g.strokeStyle = cs[r]; g.lineWidth = 9; g.beginPath(); for (let x = -16; x <= W + 16; x += 16) g.lineTo(x, 14 + r * 32 + ((x / 16) % 2 ? 12 : 0)); g.stroke(); }
      g.fillStyle = '#7a1f2b'; for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(i * 32 + 16, 50); g.lineTo(i * 32 + 26, 64); g.lineTo(i * 32 + 16, 78); g.lineTo(i * 32 + 6, 64); g.fill(); }
      g.fillStyle = '#3a2414'; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(128, 16 + i * 32, 5, 0, 7); g.fill(); } g.fillStyle = 'rgba(0,0,0,.08)'; for (let y = 0; y < H; y += 4) g.fillRect(0, y, W, 1);
      if (!cv) ballTex.needsUpdate = true; return;
    }
    if (p === 'stripe') g.fillRect(0, 50, W, 28);
    else if (p === 'dots') for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) { g.beginPath(); g.arc(16 + i * 32 + (j % 2) * 16, 24 + j * 40, 9, 0, 7); g.fill(); }
    else if (p === 'checker') for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) g.fillRect(i * 32, j * 32, 32, 32);
    else if (p === 'swirl') { g.lineWidth = 16; for (let i = -4; i < 12; i++) { g.beginPath(); g.moveTo(i * 40, 0); g.lineTo(i * 40 + 128, 128); g.stroke(); } }
    else if (p === 'flame') { for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(i * 32, 128); g.lineTo(i * 32 + 16, 36 + (i % 3) * 14); g.lineTo(i * 32 + 32, 128); g.fill(); } g.fillStyle = 'rgba(255,235,120,.9)'; for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(i * 32 + 8, 128); g.lineTo(i * 32 + 16, 84); g.lineTo(i * 32 + 24, 128); g.fill(); } }
    else if (p === 'stars') for (let i = 0; i < 6; i++) { const cx = 22 + i * 43, cy = 34 + (i % 2) * 58; g.beginPath(); for (let k = 0; k < 10; k++) { const r = k % 2 ? 6 : 15, t = k * Math.PI / 5 - Math.PI / 2; g.lineTo(cx + Math.cos(t) * r, cy + Math.sin(t) * r); } g.fill(); }
    else if (p === 'argyle') { for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(i * 32 + 16, 20); g.lineTo(i * 32 + 32, 64); g.lineTo(i * 32 + 16, 108); g.lineTo(i * 32, 64); g.fill(); } g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 2; for (let i = -2; i < 10; i++) { g.beginPath(); g.moveTo(i * 32, 20); g.lineTo(i * 32 + 32, 108); g.moveTo(i * 32 + 32, 20); g.lineTo(i * 32, 108); g.stroke(); } }
    else { g.fillStyle = 'rgba(0,0,0,.18)'; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(30 + i * 64, 40 + (i % 2) * 50, 5, 0, 7); g.fill(); } }
    if (!cv) ballTex.needsUpdate = true;
  }
  /* a topper: a little hat that rides on the ball and stays upright */
  function buildTopper(L) {
    if (gol) { scene.remove(gol); gol.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); }
    const g = gol = new T.Group(), hc = COL[L.ba] || COL.red, h = L.hat, sm = { flatShading: false }, s = .92;
    if (h === 'cap') { part(g, new T.SphereGeometry(.125 * s, 12, 8, 0, 6.3, 0, 1.3), hc, 0, .03, 0, sm); part(g, new T.BoxGeometry(.16 * s, .02, .14 * s), hc, 0, .06, .14 * s); }
    else if (h === 'visor') { part(g, new T.TorusGeometry(.1 * s, .02, 6, 14), hc, 0, .07, 0, sm).rotation.x = Math.PI / 2; part(g, new T.BoxGeometry(.18 * s, .02, .15 * s), hc, 0, .07, .15 * s); }
    else if (h === 'bucket') { part(g, new T.CylinderGeometry(.085, .105, .1, 12), hc, 0, .13, 0, sm); part(g, new T.CylinderGeometry(.14, .15, .022, 14), hc, 0, .09, 0, sm); }
    else if (h === 'beanie') { part(g, new T.SphereGeometry(.118, 12, 8, 0, 6.3, 0, 1.35), hc, 0, .03, 0, sm); part(g, new T.SphereGeometry(.035, 8, 6), '#fdfdf8', 0, .17, 0, sm); }
    else if (h === 'cowboy') { part(g, new T.CylinderGeometry(.15, .15, .016, 16), '#8a5f3c', 0, .1, 0, sm); part(g, new T.CylinderGeometry(.06, .08, .11, 12), '#8a5f3c', 0, .16, 0, sm); }
    else if (h === 'tophat') { part(g, new T.CylinderGeometry(.14, .14, .018, 16), '#1c1c20', 0, .1, 0, sm); part(g, new T.CylinderGeometry(.095, .095, .2, 14), '#1c1c20', 0, .2, 0, sm); part(g, new T.CylinderGeometry(.098, .098, .035, 14), hc, 0, .125, 0, sm); }
    else if (h === 'crown') { part(g, new T.CylinderGeometry(.095, .095, .07, 12), '#d4a017', 0, .12, 0, { flatShading: false, metalness: .6, roughness: .3 }); for (let i = 0; i < 6; i++) part(g, new T.ConeGeometry(.026, .08, 5), '#f4c430', Math.cos(i * 1.047) * .082, .19, Math.sin(i * 1.047) * .082); }
    else if (h === 'halo') part(g, new T.TorusGeometry(.085, .014, 6, 18), '#ffe27a', 0, .2, 0, { emissive: 0xffd040, emissiveIntensity: .9 }).rotation.x = Math.PI / 2;
    else if (h === 'horns') for (const sx of [-1, 1]) part(g, new T.ConeGeometry(.03, .11, 6), '#c8231c', sx * .07, .12, 0).rotation.z = -sx * .5;
    g.visible = false; scene.add(g);
  }
  function setLook(L) { paintBall(L); buildTopper(L); trailKind = L.bt || 'none'; arrowKind = L.ar || 'classic'; }
  /* the sink celebration: a burst from the cup */
  const bits = [];
  function burst(x, y, z, kind) {
    const n = kind === 'pop' || !kind ? 10 : 34;
    for (let i = 0; i < n; i++) { let m = bits.find(b => !b.visible); if (!m) { if (bits.length > 70) break; m = new T.Mesh(new T.BoxGeometry(.06, .06, .02), new T.MeshBasicMaterial({ transparent: true })); scene.add(m); bits.push(m); }
      const a = Math.random() * 6.283, sp = kind === 'fireworks' ? 2.2 + Math.random() * 2.4 : .6 + Math.random() * 1.4, up = kind === 'fireworks' ? 3 + Math.random() * 3.5 : kind === 'coins' ? 3.5 + Math.random() * 2 : 2.2 + Math.random() * 2.2;
      m.visible = true; m.position.set(x, y + .05, z); m.userData = { vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: up, l: kind === 'pop' || !kind ? .7 : 1.5, g: kind === 'fireworks' ? 4 : 9, sp: Math.random() * 12 };
      if (kind === 'coins') m.material.color.set('#f4c430'); else if (kind === 'lava') m.material.color.setHSL(.03 + Math.random() * .08, 1, .55); else if (kind === 'pop' || !kind) m.material.color.set('#ffffff'); else m.material.color.setHSL(Math.random(), .9, .6);
      m.scale.setScalar(kind === 'coins' ? 1.3 : 1); }
  }
  function bitsStep(dt) { for (const m of bits) if (m.visible) { const u = m.userData; u.vy -= u.g * dt; m.position.x += u.vx * dt; m.position.y += u.vy * dt; m.position.z += u.vz * dt; m.rotation.x += u.sp * dt; m.rotation.y += u.sp * .7 * dt; u.l -= dt; m.material.opacity = Math.min(1, u.l * 2); if (u.l <= 0) m.visible = false; } }
  function trailStep(b, dt, moving) {
    for (const p of trail) if (p.visible) { p.userData.l -= dt * 1.8; p.position.y += dt * p.userData.vy; p.material.opacity = Math.max(0, p.userData.l) * .8; p.scale.setScalar(.6 + (1 - p.userData.l) * (trailKind === 'dust' ? 1.6 : .4)); if (p.userData.l <= 0) p.visible = false; }
    if (trailKind === 'none' || !moving || (trailT -= dt) > 0) return; trailT = .028;
    if (trail.length < 28) { const m = new T.Mesh(new T.SphereGeometry(.05, 6, 5), new T.MeshBasicMaterial({ transparent: true, depthWrite: false })); scene.add(m); trail.push(m); }
    const p = trail[trailI++ % trail.length], k = trailKind, n = performance.now() / 1000; p.visible = true; p.userData.l = 1; p.userData.vy = k === 'fire' ? .5 : k === 'dust' ? .12 : 0; p.position.set(b.x + (Math.random() - .5) * .08, b.y + (k === 'dust' ? -.06 : 0), b.z + (Math.random() - .5) * .08);
    if (k === 'rainbow') p.material.color.setHSL((n * .8) % 1, .95, .6); else if (k === 'fire') p.material.color.setHSL(.04 + Math.random() * .09, 1, .55); else if (k === 'sparkle') p.material.color.setHSL(.13 + Math.random() * .05, 1, .75 + Math.random() * .2); else p.material.color.set('#d8ccb0');
  }

  /* ---- ghost balls: other players' putts on this hole, see-through ---- */
  const ghostPool = [];
  function ghosts(list) {
    for (let i = 0; i < Math.max(list.length, ghostPool.length); i++) {
      if (!ghostPool[i]) { ghostPool[i] = new T.Mesh(new T.SphereGeometry(Sim.R, 16, 12), new T.MeshStandardMaterial({ transparent: true, opacity: .55, roughness: .4 })); ghostPool[i].castShadow = true; scene.add(ghostPool[i]); const ring = new T.Mesh(new T.RingGeometry(Sim.R * 1.25, Sim.R * 1.75, 20), new T.MeshBasicMaterial({ transparent: true, opacity: .85, side: T.DoubleSide, depthWrite: false })); ring.rotation.x = -Math.PI / 2; scene.add(ring); ghostPool[i].userData.ring = ring; }
      const m = ghostPool[i], gh = list[i], ring = m.userData.ring; m.visible = !!gh && !gh.gone && !!gh.sim; ring.visible = m.visible && !!gh.look;
      if (m.visible && gh.look) { const key = JSON.stringify(gh.look); if (m.userData.key !== key) { m.userData.key = key; const cv = m.userData.cv = m.userData.cv || document.createElement('canvas'); cv.width = 256; cv.height = 128; paintBall(gh.look, cv); if (!m.userData.tex) { m.userData.tex = new T.CanvasTexture(cv); if ('colorSpace' in m.userData.tex) m.userData.tex.colorSpace = T.SRGBColorSpace; } m.userData.tex.needsUpdate = true; } m.material.map = m.userData.tex; m.material.needsUpdate = true; ring.material.color.setHex(gh.color); ring.position.set(gh.sim.b.x, Sim.heightAt(hole, gh.sim.b.x, gh.sim.b.z) + .02, gh.sim.b.z); m.material.color.setHex(0xffffff); m.material.opacity = 1; m.material.transparent = false; m.scale.setScalar(BS); m.position.set(gh.sim.b.x, gh.sim.b.y + BY, gh.sim.b.z); continue; }
      if (m.visible) { if (m.material.map) { m.material.map = null; m.material.needsUpdate = true; } m.material.color.setHex(gh.color); m.material.opacity = gh.solid ? 1 : .55; m.material.transparent = !gh.solid; m.castShadow = !!gh.solid; m.position.set(gh.sim.b.x, gh.sim.b.y, gh.sim.b.z); }
    }
  }

  /* ---- aim arrow: a ribbon that hugs the ground ---- */
  function setAim(b, dx, dz, power) {
    if (!(power > 0)) { arrow.visible = false; return; }
    const N = arrow.userData.N, P = arrow.geometry.attributes.position, C = arrow.geometry.attributes.color, len = .7 + power * 4.2, w = .075 + power * .05, px = -dz, pz = dx;
    const col = new T.Color(); if (arrowKind === 'neon') col.setHSL(.5 + .35 * power, 1, .5); else if (arrowKind === 'gold') col.setHSL(.13, .9, .45 + .25 * power); else if (arrowKind === 'rainbow') col.setHSL((performance.now() / 900 + power) % 1, 1, .6); else col.setHSL(.33 - .33 * power, .9, .6);
    for (let i = 0; i <= N; i++) { const t = i / N, d = .22 + t * len, x = b.x + dx * d, z = b.z + dz * d, y = Sim.heightAt(hole, x, z) + .04;
      P.setXYZ(i * 2, x + px * w, y, z + pz * w); P.setXYZ(i * 2 + 1, x - px * w, y, z - pz * w); const f = .55 + .45 * t; const w2 = arrowKind === 'classic' ? 1 - f : (1 - f) * .35; C.setXYZ(i * 2, col.r * (1 - w2) + w2, col.g * (1 - w2) + w2, col.b * (1 - w2) + w2); C.setXYZ(i * 2 + 1, col.r * (1 - w2) + w2, col.g * (1 - w2) + w2, col.b * (1 - w2) + w2); }
    const hb = N * 2 + 2, d0 = .22 + len, d1 = d0 + .42, x0 = b.x + dx * d0, z0 = b.z + dz * d0, x1 = b.x + dx * d1, z1 = b.z + dz * d1, y = Sim.heightAt(hole, x0, z0) + .04;
    P.setXYZ(hb, x0 + px * w * 2.6, y, z0 + pz * w * 2.6); P.setXYZ(hb + 1, x0 - px * w * 2.6, y, z0 - pz * w * 2.6); P.setXYZ(hb + 2, x1, Sim.heightAt(hole, x1, z1) + .04, z1); for (let i = 0; i < 3; i++) C.setXYZ(hb + i, col.r, col.g, col.b);
    P.needsUpdate = C.needsUpdate = true; arrow.visible = true;
  }

  /* ---- camera ---- */
  function aimYawToCup(b) { return Math.atan2(hole.cup.x - b.x, -(hole.cup.z - b.z)); }   // yaw 0 looks toward -z
  function dirOf(yaw) { return { x: Math.sin(yaw), z: -Math.cos(yaw) }; }
  function frame(dt, b, rolling, clock) {
    moveThings(clock || 0, dt);
    const port = H > W, d = dirOf(cam.yaw), toCup = Math.hypot(hole.cup.x - b.x, hole.cup.z - b.z);
    const want = Math.max(port ? 5 : 4.2, Math.min(port ? 11 : 9, toCup * .5 + (port ? 3.6 : 3))), kd = Math.min(1, dt * 2.5); cam.dist += (want - cam.dist) * (cam.init ? kd : 1);
    const D = cam.dist, hgt = D * (port ? .92 : .52), ahead = D * (port ? .62 : .6);
    let px = b.x - d.x * D, pz = b.z - d.z * D, py = Sim.heightAt(hole, b.x, b.z) + hgt, tx = b.x + d.x * ahead, tz = b.z + d.z * ahead, ty = Sim.heightAt(hole, b.x, b.z) + .2;
    if (cam.over > 0) { const B = hole.bounds, cx = (B[0] + B[2]) / 2, cz = (B[1] + B[3]) / 2, bw = B[2] - B[0], bd = B[3] - B[1], f = camera.fov * Math.PI / 360, hh = Math.max(bd / 2 / Math.tan(f), bw / 2 / Math.tan(f) / camera.aspect) * 1.12 + 1;
      const o = cam.over; px += (cx - px) * o; pz += (cz + .01 * hh + 3 - pz) * o; py += (hh - py) * o; tx += (cx - tx) * o; tz += (cz - tz) * o; ty += (0 - ty) * o; }
    if (cam.shop) { const a = performance.now() / 2600, port2 = H > W; px = b.x + Math.sin(a) * 1.7; pz = b.z + Math.cos(a) * 1.7; py = b.y + .55; tx = b.x; tz = b.z; ty = b.y - (port2 ? .3 : .12); }   // pro shop: a slow circle close to the ball, which sits high on the screen
    if (cam.cine) { const c = hole.cup, ex = b.x - c.x, ez = b.z - c.z, el = Math.hypot(ex, ez) || 1; px = c.x - ex / el * 1.7 + ez / el * 1.0; pz = c.z - ez / el * 1.7 - ex / el * 1.0; py = Sim.heightAt(hole, c.x, c.z) + .8; tx = (b.x + c.x) / 2; tz = (b.z + c.z) / 2; ty = b.y; }   // replays: low, by the cup, watching it come
    const k = cam.init ? Math.min(1, dt * (rolling ? 5 : 8)) : 1;
    cam.px += (px - cam.px) * k; cam.py += (py - cam.py) * k; cam.pz += (pz - cam.pz) * k; cam.tx += (tx - cam.tx) * k; cam.ty += (ty - cam.ty) * k; cam.tz += (tz - cam.tz) * k; cam.init = true;
    camera.position.set(cam.px, cam.py, cam.pz); camera.lookAt(cam.tx, cam.ty, cam.tz);
    /* scenery never blocks the view: hide trees standing between the camera and the ball */
    const ex = b.x - cam.px, ez = b.z - cam.pz, el = ex * ex + ez * ez || 1;
    for (const t of trees) { let u = ((t.position.x - cam.px) * ex + (t.position.z - cam.pz) * ez) / el; u = u < -.3 ? -.3 : u > 1 ? 1 : u; const dx = t.position.x - cam.px - ex * u, dz = t.position.z - cam.pz - ez * u; t.visible = cam.over > .5 || dx * dx + dz * dz > (t.userData.hr || 3.2); }
    /* the ball dropping into the cup, and the flag lifting out of the way */
    bitsStep(dt);
    if (dropT >= 0) { dropT += dt; const t = Math.min(1, dropT / .28); ball.position.y = Sim.heightAt(hole, hole.cup.x, hole.cup.z) + Sim.R - t * t * .5; ball.position.x += (hole.cup.x - ball.position.x) * .3; ball.position.z += (hole.cup.z - ball.position.z) * .3; if (t >= 1) ball.visible = false; }
    const near = toCup < 2.2 || dropT >= 0; flagLift += ((near ? 1 : 0) - flagLift) * Math.min(1, dt * 5); flagGrp.position.y = Sim.heightAt(hole, hole.cup.x, hole.cup.z) - .05 + flagLift * 1.5; flagGrp.userData.fl.rotation.y = Math.sin(performance.now() / 420) * .25;
    renderer.render(scene, camera);
  }
  return { ext: { T, THEMES, KINDS, TREES, POSTS, ZP, EXT, mat, part, rng, path, zonePath }, init, resize, loadHole, ghosts, tint, setLook, burst, COL, setBall, dropBall, resetBall, setAim, frame, aimYawToCup, dirOf, cam };
})();
