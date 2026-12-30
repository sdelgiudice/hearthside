'use strict';
/* ============ Terrain ============
   A 64×64 tile heightfield. Heights live on the 65×65 tile corners (whole "levels", STEP world units each).
   Each tile has one ground type. Drawn as one flat-shaded mesh with a tiny pixel-art texture atlas
   (the PS2 look), plus a water sheet, an optional build grid and grass outside the park. */
(function () {
  const { N, STEP } = CC, V = N + 1;
  const ATL_COLS = 4, ATL_ROWS = 2, CELL = 32;

  const T = CC.terrain = {
    h: new Int8Array(V * V),   // corner levels
    t: new Uint8Array(N * N),  // tile ground types (index into CC.TYPES)
    dirty: true,
    swatches: [],              // data URLs of each ground texture, for the build menu
  };

  T.H = (x, z) => T.h[z * V + x];
  T.setH = (x, z, v) => { T.h[z * V + x] = CC.clamp(v, CC.MINL, CC.MAXL); T.dirty = true; };
  T.type = (x, z) => T.t[z * N + x];
  T.setType = (x, z, v) => { T.t[z * N + x] = v; T.dirty = true; };
  T.inside = (x, z) => x >= 0 && z >= 0 && x < N && z < N;
  T.border = (x, z) => x <= 0 || z <= 0 || x >= N || z >= N;
  T.steep = (x, z) => { const a = T.H(x, z), b = T.H(x + 1, z), c = T.H(x + 1, z + 1), d = T.H(x, z + 1); return Math.max(a, b, c, d) - Math.min(a, b, c, d) >= 3; };
  T.flooded = (x, z) => (T.H(x, z) + T.H(x + 1, z) + T.H(x + 1, z + 1) + T.H(x, z + 1)) / 4 < CC.WATER_LEVEL;

  /* World height at any point (bilinear over the tile's corners). */
  T.heightAt = (wx, wz) => {
    const x = CC.clamp(Math.floor(wx), 0, N - 1), z = CC.clamp(Math.floor(wz), 0, N - 1);
    const fx = CC.clamp(wx - x, 0, 1), fz = CC.clamp(wz - z, 0, 1);
    const a = T.H(x, z), b = T.H(x + 1, z), c = T.H(x + 1, z + 1), d = T.H(x, z + 1);
    return CC.lerp(CC.lerp(a, b, fx), CC.lerp(d, c, fx), fz) * STEP;
  };

  /* ---------- new map ---------- */
  function valueNoise(r, size) {
    const g = new Float32Array(size * size); for (let i = 0; i < g.length; i++) g[i] = r();
    const at = (x, z) => g[((z % size + size) % size) * size + ((x % size + size) % size)];
    const s = t => t * t * (3 - 2 * t);
    return (x, z) => {
      const x0 = Math.floor(x), z0 = Math.floor(z), fx = s(x - x0), fz = s(z - z0);
      return CC.lerp(CC.lerp(at(x0, z0), at(x0 + 1, z0), fx), CC.lerp(at(x0, z0 + 1), at(x0 + 1, z0 + 1), fx), fz);
    };
  }
  T.generate = seed => {
    const r = CC.rng(seed), n1 = valueNoise(r, 32), n2 = valueNoise(r, 32), n3 = valueNoise(r, 32), n4 = valueNoise(r, 32);
    const px = 18 + r() * 28, pz = 14 + r() * 20, pr = 4 + r() * 2;   // a pond somewhere north of the gate
    for (let z = 0; z < V; z++) for (let x = 0; x < V; x++) {
      if (T.border(x, z)) { T.h[z * V + x] = CC.BASE; continue; }
      const n = n1(x / 12, z / 12) * .7 + n2(x / 5, z / 5) * .3;
      let l = CC.BASE + Math.round(Math.max(0, n - .45) * 18);
      const d = Math.hypot(x - px, z - pz);
      if (d < pr + 2) l = Math.min(l, d < pr - 1.5 ? -1 : d < pr ? 0 : d < pr + 1 ? 1 : CC.BASE);
      const e = Math.min(x, z, N - x, N - z);
      if (e < 5 && l > CC.BASE) l = Math.round(CC.BASE + (l - CC.BASE) * e / 5);
      if (z > N - 10 && Math.abs(x - N / 2) < 6) l = CC.BASE;            // keep the entrance flat
      T.h[z * V + x] = l;
    }
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      const d = Math.hypot(x + .5 - px, z + .5 - pz), m = n3(x / 7, z / 7), k = n4(x / 2.5, z / 2.5);
      let ty = CC.T.grass;
      if (m > .62) ty = CC.T.savanna;
      if (k > .86) ty = CC.T.dirt;
      if (d < pr + 2.2) ty = CC.T.sand;
      if (T.steep(x, z)) ty = CC.T.rock;
      T.t[z * N + x] = ty;
    }
    T.dirty = true;
  };

  /* ---------- save / load ---------- */
  T.serialize = () => ({ n: N, h: CC.b64.enc(new Uint8Array(T.h.buffer)), t: CC.b64.enc(T.t) });
  T.load = d => {
    if (!d || d.n !== N) return false;
    try { T.h.set(new Int8Array(CC.b64.dec(d.h).buffer)); T.t.set(CC.b64.dec(d.t)); } catch (e) { return false; }
    T.dirty = true; return true;
  };

  /* ---------- pixel-art ground textures ---------- */
  function paintCell(g, ox, oy, type, r) {
    const base = type.c, px = (x, y, c) => { g.fillStyle = c; g.fillRect(ox + (x & 31), oy + (y & 31), 1, 1); };
    g.fillStyle = base; g.fillRect(ox, oy, CELL, CELL);
    for (let i = 0; i < 260; i++) px(r() * 32 | 0, r() * 32 | 0, CC.shade(base, (r() - .5) * .22));
    const id = type.id;
    if (id === 'grass' || id === 'savanna') for (let i = 0; i < 70; i++) { const x = r() * 32 | 0, y = r() * 32 | 0, c = CC.shade(base, r() < .5 ? .18 : -.2); px(x, y, c); px(x, y + 1, c); }
    if (id === 'sand') for (let i = 0; i < 40; i++) px(r() * 32 | 0, r() * 32 | 0, CC.shade(base, -.18));
    if (id === 'dirt') for (let i = 0; i < 14; i++) { const x = r() * 32 | 0, y = r() * 32 | 0, c = CC.shade(base, -.25); px(x, y, c); px(x + 1, y, c); px(x, y + 1, CC.shade(base, .15)); }
    if (id === 'rock') for (let i = 0; i < 9; i++) { let x = r() * 32 | 0, y = r() * 32 | 0; for (let j = 0; j < 6; j++) { px(x, y, CC.shade(base, -.35)); px(x, y - 1, CC.shade(base, .2)); x += 1; y += r() < .5 ? 1 : 0; } }
    if (id === 'snow') for (let i = 0; i < 40; i++) px(r() * 32 | 0, r() * 32 | 0, r() < .5 ? '#cfe0ee' : '#ffffff');
    if (id === 'mud') for (let i = 0; i < 6; i++) { const x = r() * 28 | 0, y = r() * 28 | 0; g.fillStyle = '#4a5a48'; g.fillRect(ox + x, oy + y, 4, 2); px(x + 1, y, '#8a9a8a'); }
    if (id === 'ash') for (let i = 0; i < 7; i++) { let x = r() * 32 | 0, y = r() * 32 | 0; for (let j = 0; j < 5; j++) { px(x, y, j % 2 ? '#ff7a1a' : '#c8401a'); x += r() < .5 ? 1 : -1; y += 1; } }
  }
  function makeAtlas() {
    const cv = document.createElement('canvas'); cv.width = CELL * ATL_COLS; cv.height = CELL * ATL_ROWS;
    const g = cv.getContext('2d'), r = CC.rng(7);
    CC.TYPES.forEach((ty, i) => {
      const ox = (i % ATL_COLS) * CELL, oy = (i / ATL_COLS | 0) * CELL; paintCell(g, ox, oy, ty, r);
      const s = document.createElement('canvas'); s.width = s.height = CELL; s.getContext('2d').drawImage(cv, ox, oy, CELL, CELL, 0, 0, CELL, CELL);
      T.swatches[i] = s.toDataURL();
    });
    T.atlasCanvas = cv;                                   // the untouched ground art (menus and other files copy from it)
    const live = T.liveCanvas = document.createElement('canvas'); live.width = cv.width; live.height = cv.height;
    live.getContext('2d').drawImage(cv, 0, 0);            // what the park is drawn with: the art plus the season's tint
    const tex = T.atlasTex = new THREE.CanvasTexture(live);
    tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestMipmapLinearFilter;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
  /* ---------- seasons: a gentle tint painted over the ground art ----------
     T.seasonLook(from, to, t, snow): seasons are 0 spring, 1 summer, 2 autumn, 3 winter. `t` (0–1) blends from
     one season to the next, `snow` (0–1) is how snowy this map's winter is. T.seasonLook(null) puts the plain art back.
     Only the small atlas picture is repainted (a few times a game day at most); the terrain mesh is not touched. */
  const LOOK = [
    { grass: ['#74d83c', .17], savanna: ['#a8c850', .14], mud: ['#5a8a34', .08], dirt: ['#6f8a3a', .05] },
    { grass: ['#e0c63c', .16], savanna: ['#f0cc58', .14], dirt: ['#b08850', .06] },
    { grass: ['#c8782a', .28], savanna: ['#b8702c', .2], dirt: ['#9a5424', .1], mud: ['#7a4a20', .1] },
    { grass: ['#9a9a5c', .17], savanna: ['#a89868', .12] },   // a winter without snow: just a little duller
  ];
  const SNOWY = { grass: .52, savanna: .45, dirt: .34, rock: .3, sand: .16, mud: .24, ash: .06 };
  let lookKey = 'plain';
  function lookLayer(g, season, w, snow) {
    if (w <= 0 || !LOOK[season]) return;
    const dull = season === 3 ? 1 - snow : 1;
    for (let i = 0; i < CC.TYPES.length; i++) {
      const id = CC.TYPES[i].id, ox = (i % ATL_COLS) * CELL, oy = (i / ATL_COLS | 0) * CELL, L = LOOK[season][id];
      if (L && L[1] * w * dull > .004) { g.globalAlpha = L[1] * w * dull; g.fillStyle = L[0]; g.fillRect(ox, oy, CELL, CELL); }
      if (season !== 3 || snow <= 0) continue;
      const a = (SNOWY[id] || 0) * snow * w; if (a <= .004) continue;
      g.globalAlpha = a; g.fillStyle = '#f3f8fc'; g.fillRect(ox, oy, CELL, CELL);
      const r = CC.rng(100 + i), n = Math.round(a * 110);                      // little drifts and sparkles
      g.globalAlpha = Math.min(1, .45 + a);
      for (let k = 0; k < n; k++) { const x = r() * 31 | 0, y = r() * 32 | 0; g.fillStyle = r() < .3 ? '#d5e4f0' : '#ffffff'; g.fillRect(ox + x, oy + y, r() < .4 ? 2 : 1, 1); }
    }
    g.globalAlpha = 1;
  }
  T.seasonLook = (from, to, t, snow) => {
    if (!T.liveCanvas || !T.atlasTex) return;
    const plain = from == null || to == null;
    t = CC.clamp(+t || 0, 0, 1); snow = CC.clamp(+snow || 0, 0, 1);
    if (from === to) t = 1;
    const key = plain ? 'plain' : from + ':' + to + ':' + Math.round(t * 48) + ':' + Math.round(snow * 20);
    if (key === lookKey) return;
    lookKey = key;
    const g = T.liveCanvas.getContext('2d');
    g.globalAlpha = 1; g.drawImage(T.atlasCanvas, 0, 0);
    if (!plain) { lookLayer(g, from, 1 - t, snow); lookLayer(g, to, t, snow); }
    T.atlasTex.needsUpdate = true;
  };

  function makeWaterTex() {
    const cv = document.createElement('canvas'); cv.width = cv.height = 32;
    const g = cv.getContext('2d'), r = CC.rng(3);
    g.fillStyle = '#3d8fd0'; g.fillRect(0, 0, 32, 32);
    for (let i = 0; i < 26; i++) { const x = r() * 32 | 0, y = r() * 32 | 0; g.fillStyle = r() < .6 ? '#6fb6ea' : '#2c74b0'; g.fillRect(x, y, 3 + (r() * 3 | 0), 1); }
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.NearestFilter; tex.colorSpace = THREE.SRGBColorSpace;
    tex.repeat.set(N / 4, N / 4);
    return tex;
  }

  /* ---------- meshes ---------- */
  let geo, pos, uv, col, gridGeo, gridPos;
  const UVL = [[0, 0], [1, 0], [1, 1], [0, 1]];
  T.build = scene => {
    const tris = N * N * 2;
    pos = new Float32Array(tris * 9); uv = new Float32Array(tris * 6); col = new Float32Array(tris * 9);
    geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
    T.mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: makeAtlas(), vertexColors: true }));
    scene.add(T.mesh);

    T.waterTex = makeWaterTex();
    const water = new THREE.Mesh(new THREE.PlaneGeometry(N, N),
      new THREE.MeshLambertMaterial({ map: T.waterTex, transparent: true, opacity: .78, depthWrite: false }));
    water.rotation.x = -Math.PI / 2; water.position.set(N / 2, CC.WATER_Y, N / 2); water.renderOrder = 2;
    scene.add(water);

    // build grid: every tile edge, drawn just above the ground while a build tool is active
    const segs = 2 * N * V; gridPos = new Float32Array(segs * 6);
    gridGeo = new THREE.BufferGeometry(); gridGeo.setAttribute('position', new THREE.BufferAttribute(gridPos, 3).setUsage(THREE.DynamicDrawUsage));
    T.grid = new THREE.LineSegments(gridGeo, new THREE.LineBasicMaterial({ color: 0x1a1408, transparent: true, opacity: .22 }));
    T.grid.visible = false; scene.add(T.grid);
    T.rebuild();
  };

  T.rebuild = () => {
    let p = 0, u = 0, c = 0;
    const atlasW = CELL * ATL_COLS, atlasH = CELL * ATL_ROWS, inset = .5;
    const corner = (x, z) => [x, T.H(x, z) * STEP, z];
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      const steep = T.steep(x, z), ty = steep ? CC.T.rock : T.type(x, z);
      const ci = ty % ATL_COLS, cj = ty / ATL_COLS | 0;
      const u0 = (ci * CELL + inset) / atlasW, u1 = ((ci + 1) * CELL - inset) / atlasW;
      const v1 = 1 - (cj * CELL + inset) / atlasH, v0 = 1 - ((cj + 1) * CELL - inset) / atlasH;
      const rot = CC.hash(x, z) * 4 | 0;
      const k = [corner(x, z), corner(x + 1, z), corner(x + 1, z + 1), corner(x, z + 1)];   // a b c d
      const tuv = i => { const l = UVL[(i + rot) & 3]; return [CC.lerp(u0, u1, l[0]), CC.lerp(v0, v1, l[1])]; };
      const ha = k[0][1], hb = k[1][1], hc = k[2][1], hd = k[3][1];
      const order = Math.abs(ha - hc) <= Math.abs(hb - hd) ? [0, 3, 2, 0, 2, 1] : [0, 3, 1, 1, 3, 2];
      const shade = (.9 + CC.hash(x, z, 9) * .12) * (steep ? .82 : 1) * (T.flooded(x, z) ? .75 : 1);
      for (const i of order) {
        pos[p++] = k[i][0]; pos[p++] = k[i][1]; pos[p++] = k[i][2];
        const t = tuv(i); uv[u++] = t[0]; uv[u++] = t[1];
        col[c++] = shade; col[c++] = shade; col[c++] = shade * (T.flooded(x, z) ? 1.08 : 1);
      }
    }
    geo.attributes.position.needsUpdate = geo.attributes.uv.needsUpdate = geo.attributes.color.needsUpdate = true;
    geo.computeVertexNormals(); geo.computeBoundingSphere(); geo.computeBoundingBox();

    let g = 0; const lift = .03;
    for (let z = 0; z < V; z++) for (let x = 0; x < N; x++) {   // edges along x
      gridPos[g++] = x; gridPos[g++] = T.H(x, z) * STEP + lift; gridPos[g++] = z;
      gridPos[g++] = x + 1; gridPos[g++] = T.H(x + 1, z) * STEP + lift; gridPos[g++] = z;
    }
    for (let x = 0; x < V; x++) for (let z = 0; z < N; z++) {   // edges along z
      gridPos[g++] = x; gridPos[g++] = T.H(x, z) * STEP + lift; gridPos[g++] = z;
      gridPos[g++] = x; gridPos[g++] = T.H(x, z + 1) * STEP + lift; gridPos[g++] = z + 1;
    }
    gridGeo.attributes.position.needsUpdate = true; gridGeo.computeBoundingSphere();
    T.dirty = false;
  };

  /* ---------- picking: which tile is under a screen point ---------- */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  T.pick = (clientX, clientY) => {
    ndc.set(clientX / innerWidth * 2 - 1, -(clientY / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, CC.camera);
    const hit = ray.intersectObject(T.mesh, false)[0];
    if (!hit) return null;
    const x = Math.floor(hit.point.x), z = Math.floor(hit.point.z);
    if (!T.inside(x, z)) return null;
    return { x, z, wx: hit.point.x, wz: hit.point.z };
  };

  T.tick = dt => { if (T.waterTex) { T.waterTex.offset.x += dt * .02; T.waterTex.offset.y += dt * .012; } };
})();
