'use strict';
/* ============ World: paths, fences, enclosures, placed objects ============
   Owns park.world = { path: b64, fences: [[d,x,z,type,hp,gate]], objs: [{u,t,x,z,r,s}], next, names: {encId: name},
                       tunnels: [{id,x,z,dx,dz,len,fee,c}] (v4, may be missing) }
   Tiles are (x,z) 0..63. Fence edges: d=0 "h" edge at (x,z) runs from corner (x,z) to (x+1,z) and separates
   tiles (x,z-1)/(x,z); d=1 "v" edge at (x,z) runs from (x,z) to (x,z+1) and separates tiles (x-1,z)/(x,z).
   See docs/API.md for how other modules use this. */
(function () {
  const { N, STEP } = CC, V = N + 1, T = CC.terrain, S = CC.state;
  const W = CC.world = {};
  const ekey = (d, x, z) => d * V * V + z * V + x;
  const ekeyDecode = k => { const d = k >= V * V ? 1 : 0, r = k - d * V * V; return { d, x: r % V, z: (r / V) | 0 }; };
  W.ekey = ekey; W.ekeyDecode = ekeyDecode;

  /* ---------- catalogs ---------- */
  W.FENCES = [
    { id: 'wood',     name: 'Wooden fence',    cost: 30,  hp: 100, strength: 1, h: 1.1, research: null,             desc: 'Cheap. Fine for gentle animals.' },
    { id: 'chain',    name: 'Chain-link fence', cost: 55, hp: 180, strength: 2, h: 1.6, research: 'fence_chain',    desc: 'Tougher. Holds most big cats and bears.' },
    { id: 'stone',    name: 'Stone wall',      cost: 90,  hp: 320, strength: 3, h: 1.4, research: 'fence_stone',    desc: 'Very strong. Good for heavy animals.' },
    { id: 'electric', name: 'Electric fence',  cost: 150, hp: 260, strength: 4, h: 2.0, research: 'fence_electric', desc: 'Shocks anything that pushes on it. Built for dinosaurs.', shock: true },
    /* v3 special exhibits. Saved parks store the index, so only ever add to the end.
       exhibit: an enclosure fenced only with this type becomes that kind (enc.kind). view: how well guests see through (default 1).
       penName: what the one-drag enclosure is called. door: its keeper gate is a full-height door. */
    { id: 'tank',   name: 'Tank glass',     penName: 'Aquarium tank', cost: 160, hp: 300, strength: 4, h: 2.2, research: 'exhibit_tank',   exhibit: 'tank',   view: 1.3, desc: 'Thick glass that holds water. For fish and other swimmers.' },
    { id: 'aviary', name: 'Aviary netting', penName: 'Aviary',        cost: 95,  hp: 180, strength: 3, h: 3.2, research: 'exhibit_aviary', exhibit: 'aviary', desc: 'Tall steel netting with a net roof. Nothing flies away.' },
    { id: 'glass',  name: 'Glass wall',     penName: 'Glass enclosure', cost: 110, hp: 240, strength: 3, h: 1.7, research: 'viewing', view: 1.3, desc: 'Strong and see-through. Guests get a much better look.' },
  ];
  W.KIND_NAMES = { open: 'Enclosure', tank: 'Aquarium tank', aviary: 'Aviary' };
  W.THEMES = ['volcano', 'lagoon', 'garden', 'storm', 'glacier', 'crystal', 'grove'];
  W.penName = t => { const f = W.FENCES[t]; return f ? f.penName || f.name.replace(/ fence| wall/, '') + ' enclosure' : 'Enclosure'; };
  W.fenceIndex = id => W.FENCES.findIndex(f => f.id === id || f.exhibit === id);
  W.GATE_COST = 40;
  W.PATHS = [null, { id: 'dirt', name: 'Dirt path', cost: 8 }, { id: 'paved', name: 'Paved path', cost: 16, nicer: true }];
  W.ENTRANCE = { x: N / 2, z: N - 1 };           // first path tile inside the gate
  W.ENTRY_TILES = [[N / 2 - 1, N - 1], [N / 2, N - 1]];

  /* Object definitions (see API.md). Other modules call W.defineObject in their own files. */
  W.DEFS = {};
  W.defineObject = def => {
    const d = Object.assign({ size: [1, 1], cat: 'scenery', cost: 0, upkeep: 0, tags: [], onPath: false, needsPath: false,
      inEnclosure: def.cat === 'building' ? 'never' : 'any', drag: false, rotatable: true, research: null, water: false }, def);
    if (d.blocks === undefined) d.blocks = d.cat === 'building';
    W.DEFS[d.id] = d; return d;
  };

  /* ---------- runtime state ---------- */
  const path = new Uint8Array(N * N);
  const fences = new Map();                    // key → { t, hp, gate, broken }
  const objs = new Map();                      // uid → obj { u, t, x, z, r, s, def, mesh, w, d }
  const occ = new Int32Array(N * N);           // uid of the object on each tile (0 = none)
  const pathObj = new Int32Array(N * N);       // uid of an on-path object (bench, bin…) on each path tile
  const region = new Int32Array(N * N);        // enclosure id per tile, -1 = main park
  W.enclosures = []; W.encById = new Map();
  let encDirty = true, encTimer = 0, pathDirty = true, fenceDirty = true;
  W.selectables = [];

  /* ---------- queries ---------- */
  W.inside = (x, z) => x >= 0 && z >= 0 && x < N && z < N;
  W.path = (x, z) => W.inside(x, z) ? path[z * N + x] : 0;
  W.objectAt = (x, z) => W.inside(x, z) ? objs.get(occ[z * N + x]) || null : null;
  W.pathObjectAt = (x, z) => W.inside(x, z) ? objs.get(pathObj[z * N + x]) || null : null;
  W.objects = () => [...objs.values()];
  W.object = uid => objs.get(uid) || null;
  W.fence = key => fences.get(key) || null;
  W.fences = () => fences;
  W.edgeBetween = (x, z, nx, nz) => nx === x + 1 ? ekey(1, x + 1, z) : nx === x - 1 ? ekey(1, x, z) : nz === z + 1 ? ekey(0, x, z + 1) : ekey(0, x, z);
  W.enclosureAt = (x, z) => W.inside(x, z) && region[z * N + x] >= 0 ? W.encById.get(region[z * N + x]) || null : null;
  W.inPark = (x, z) => W.inside(x, z) && region[z * N + x] < 0;
  W.flooded = (x, z) => T.flooded(x, z);
  W.groundY = (wx, wz) => T.heightAt(wx, wz);
  W.tileCenter = (x, z) => ({ x: x + .5, y: T.heightAt(x + .5, z + .5), z: z + .5 });
  W.blocked = (x, z) => { const o = W.objectAt(x, z); return !!o && o.def.blocks; };
  /* A fence stops movement between two neighbouring tiles (broken fences don't; staff use gates). */
  W.edgeBlocked = (x, z, nx, nz, mode) => {
    const f = fences.get(W.edgeBetween(x, z, nx, nz));
    if (!f || f.broken) return false;
    return !(mode === 'staff' && f.gate);
  };
  /* Can something of this mode stand on tile x,z?  mode: 'guest' (paths only) | 'staff' | 'animal' */
  W.walkable = (x, z, mode, swim) => {
    if (!W.inside(x, z)) return false;
    if (mode === 'guest') return path[z * N + x] > 0;
    if (W.blocked(x, z)) return false;
    if (!swim && T.flooded(x, z) && !path[z * N + x]) return false;
    return true;
  };
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  /* Shortest tile route, or null. opts: { mode, swim, enc (stay inside this enclosure), max } */
  W.findPath = (sx, sz, tx, tz, opts = {}) => {
    const mode = opts.mode || 'staff', max = opts.max || N * N;
    if (!W.inside(sx, sz) || !W.inside(tx, tz)) return null;
    if (sx === tx && sz === tz) return [[sx, sz]];
    const prev = new Int32Array(N * N).fill(-1), q = new Int32Array(N * N); let h = 0, t = 0, seen = 0;
    const s = sz * N + sx, goal = tz * N + tx; prev[s] = s; q[t++] = s;
    while (h < t && seen++ < max) {
      const c = q[h++], cx = c % N, cz = (c / N) | 0;
      for (const [dx, dz] of DIRS) {
        const nx = cx + dx, nz = cz + dz, n = nz * N + nx;
        if (!W.inside(nx, nz) || prev[n] >= 0) continue;
        if (W.edgeBlocked(cx, cz, nx, nz, mode)) continue;
        if (n !== goal && !W.walkable(nx, nz, mode, opts.swim)) continue;
        if (opts.enc != null && region[n] !== opts.enc) continue;
        prev[n] = c; if (n === goal) { const out = []; let k = n; while (k !== s) { out.push([k % N, (k / N) | 0]); k = prev[k]; } out.push([sx, sz]); return out.reverse(); }
        q[t++] = n;
      }
    }
    return null;
  };
  /* Steps-to-nearest-target for every tile (-1 = can't reach). Great for many walkers heading to the same places. */
  W.distanceField = (targets, opts = {}) => {
    const mode = opts.mode || 'guest', dist = new Int16Array(N * N).fill(-1), q = new Int32Array(N * N); let h = 0, t = 0;
    for (const [x, z] of targets) if (W.inside(x, z)) { const i = z * N + x; if (dist[i] < 0) { dist[i] = 0; q[t++] = i; } }
    while (h < t) {
      const c = q[h++], cx = c % N, cz = (c / N) | 0;
      for (const [dx, dz] of DIRS) {
        const nx = cx + dx, nz = cz + dz, n = nz * N + nx;
        if (!W.inside(nx, nz) || dist[n] >= 0 || W.edgeBlocked(cx, cz, nx, nz, mode) || !W.walkable(nx, nz, mode, opts.swim)) continue;
        dist[n] = dist[c] + 1; q[t++] = n;
      }
    }
    return dist;
  };
  W.neighbors = (x, z, mode, swim) => DIRS.map(([dx, dz]) => [x + dx, z + dz]).filter(([nx, nz]) => W.inside(nx, nz) && !W.edgeBlocked(x, z, nx, nz, mode) && W.walkable(nx, nz, mode, swim));
  W.randomTileIn = (enc, swim) => {
    if (!enc || !enc.tiles.length) return null;
    for (let i = 0; i < 20; i++) { const k = enc.tiles[Math.random() * enc.tiles.length | 0], x = k % N, z = (k / N) | 0; if (W.walkable(x, z, 'animal', swim)) return [x, z]; }
    const k = enc.tiles[0]; return [k % N, (k / N) | 0];
  };
  W.cornerLocked = (x, z) => {
    for (const [dx, dz] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) { const o = W.objectAt(x + dx, z + dz); if (o && (o.def.cat === 'building' || o.w > 1 || o.d > 1)) return true; }
    for (const [ex, ez] of W.ENTRY_TILES) if (Math.abs(x - ex - .5) < 1 && Math.abs(z - ez - .5) < 1) return true;
    return false;
  };

  /* ---------- textures and materials ---------- */
  function pathAtlas() {
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 32; const g = cv.getContext('2d'), r = CC.rng(5);
    g.fillStyle = '#c9a86a'; g.fillRect(0, 0, 32, 32);
    for (let i = 0; i < 220; i++) { g.fillStyle = r() < .5 ? '#b08f55' : '#dcc08a'; g.fillRect(r() * 32 | 0, r() * 32 | 0, 1 + (r() * 2 | 0), 1); }
    g.fillStyle = '#9a9488'; g.fillRect(32, 0, 32, 32);
    for (let y = 0; y < 32; y += 8) for (let x = 0; x < 32; x += 8) { const o = (y / 8) % 2 ? 4 : 0; g.fillStyle = r() < .5 ? '#b5afa2' : '#aaa497'; g.fillRect(32 + ((x + o) % 32), y, 7, 7); }
    const t = new THREE.CanvasTexture(cv); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapLinearFilter; t.colorSpace = THREE.SRGBColorSpace;
    W.pathSwatches = [null, (() => { const c = document.createElement('canvas'); c.width = c.height = 32; c.getContext('2d').drawImage(cv, 0, 0, 32, 32, 0, 0, 32, 32); return c.toDataURL(); })(),
      (() => { const c = document.createElement('canvas'); c.width = c.height = 32; c.getContext('2d').drawImage(cv, 32, 0, 32, 32, 0, 0, 32, 32); return c.toDataURL(); })()];
    return t;
  }

  /* ---------- meshes ---------- */
  let pathMesh, pathGeo, fenceGroup, ghost = null, ghostKey = '', preview;
  const ghostOk = new THREE.MeshBasicMaterial({ color: 0x7dff6a, transparent: true, opacity: .55, depthWrite: false });
  const ghostBad = new THREE.MeshBasicMaterial({ color: 0xff5a4a, transparent: true, opacity: .55, depthWrite: false });
  const LP = () => CC.lowpoly;

  /* Fence panel geometry: one tile edge long, along local x from -0.5 to 0.5, standing on y = 0. */
  function fenceGeo(type) {
    const { part, merge } = LP(), B = (w, h, d) => new THREE.BoxGeometry(w, h, d), parts = [];
    const post = (c, h, s = .14) => { parts.push(part(B(s, h, s), c, -.5, h / 2), part(B(s, h, s), c, .5, h / 2)); };
    if (type === 'wood') { post('#7a4e28', 1.1); parts.push(part(B(1, .1, .07), '#a06a38', 0, .45), part(B(1, .1, .07), '#a06a38', 0, .85), part(B(.08, .9, .06), '#8a5a30', 0, .5)); }
    if (type === 'chain') { post('#6f7a82', 1.6, .1); parts.push(part(B(1, .07, .07), '#8f9aa2', 0, 1.55), part(B(1, .05, .05), '#8f9aa2', 0, .08)); for (let i = 1; i < 6; i++) parts.push(part(B(.025, 1.45, .025), '#a9b4bb', -.5 + i / 6, .8)); for (const y of [.5, 1.05]) parts.push(part(B(1, .025, .025), '#a9b4bb', 0, y)); }
    if (type === 'stone') { parts.push(part(B(1.04, 1.3, .38), '#9a8f7e', 0, .65), part(B(1.1, .16, .46), '#7d7366', 0, 1.36)); for (let i = 0; i < 3; i++) parts.push(part(B(.3, .2, .4), '#b0a592', -.3 + i * .3, .3 + (i % 2) * .45)); }
    if (type === 'electric') { post('#3a3d42', 2.0, .16); parts.push(part(B(.12, 2, .12), '#3a3d42', 0, 1)); for (const y of [.5, 1.0, 1.5, 1.9]) parts.push(part(B(1, .04, .04), '#ffd23a', 0, y)); parts.push(part(B(.2, .2, .05), '#ffd23a', 0, 1.25, .08)); }
    if (type === 'gate') { post('#5a3a1c', 1.5, .18); parts.push(part(B(.9, .12, .08), '#d9822b', 0, 1.2), part(B(.9, .12, .08), '#d9822b', 0, .35), part(B(.08, .9, .08), '#d9822b', 0, .78)); for (const x of [-.3, .3]) parts.push(part(B(.06, .85, .06), '#e8a24a', x, .78)); }
    if (type === 'tank') { post('#3d5a6a', 2.2, .16); parts.push(part(B(1, .24, .22), '#6f7a82', 0, .12), part(B(1, .12, .16), '#3d5a6a', 0, 2.14), part(B(.9, .05, .1), '#e2cc8e', 0, .26)); }
    if (type === 'aviary') { post('#4f6a4a', 3.2, .12); parts.push(part(B(1, .08, .08), '#4f6a4a', 0, 3.16), part(B(1, .06, .06), '#4f6a4a', 0, 1.6), part(B(1, .08, .08), '#4f6a4a', 0, .06));
      for (let i = 1; i < 4; i++) parts.push(part(B(.02, 3.1, .02), '#d5dccb', -.5 + i / 4, 1.6)); for (const y of [.8, 2.4]) parts.push(part(B(1, .02, .02), '#d5dccb', 0, y)); }
    if (type === 'glass') { post('#e8e2d0', 1.7, .12); parts.push(part(B(1, .32, .2), '#9a8f7e', 0, .16), part(B(1, .07, .1), '#e8e2d0', 0, 1.66)); }
    if (type === 'tankgate') { post('#3d5a6a', 2.2, .16); parts.push(part(B(1, .24, .22), '#6f7a82', 0, .12), part(B(1, .12, .16), '#3d5a6a', 0, 2.14), part(B(.86, 1.84, .12), '#d9822b', 0, 1.16), part(B(.3, .3, .16), '#9ad8ff', 0, 1.6), part(B(.08, .14, .2), '#f4c430', .28, 1.1)); }
    if (type === 'aviarygate') { post('#4f6a4a', 3.2, .12); parts.push(part(B(1, .08, .08), '#4f6a4a', 0, 3.16), part(B(1, .06, .06), '#4f6a4a', 0, 1.9), part(B(.8, .1, .08), '#d9822b', 0, 1.82), part(B(.8, .1, .08), '#d9822b', 0, .1));
      for (const x of [-.4, .4]) parts.push(part(B(.08, 1.8, .08), '#d9822b', x, .95)); for (const x of [-.2, 0, .2]) parts.push(part(B(.03, 1.7, .03), '#e8a24a', x, .95));
      for (let i = 1; i < 4; i++) parts.push(part(B(.02, 1.2, .02), '#d5dccb', -.5 + i / 4, 2.55)); }
    if (type === 'broken') { parts.push(part(B(.16, .35, .16), '#6b6258', -.5, .17), part(B(.16, .25, .16), '#6b6258', .5, .12), part(B(.5, .08, .1), '#6b6258', -.1, .05, .2)); }
    return merge(parts);
  }
  const FENCE_KINDS = ['wood', 'chain', 'stone', 'electric', 'gate', 'broken', 'tank', 'aviary', 'glass', 'tankgate', 'aviarygate'];
  let fenceGeos = null;
  /* See-through panes that go with a fence kind: [width, height, centre y, material]. Drawn as a second instanced mesh. */
  W.glassMat = new THREE.MeshLambertMaterial({ color: 0x9fe0f5, transparent: true, opacity: .3, depthWrite: false, side: THREE.DoubleSide });
  W.netMat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: .13, depthWrite: false, side: THREE.DoubleSide });
  const PANES = { tank: [.98, 1.8, 1.16, W.glassMat], glass: [.98, 1.3, .97, W.glassMat], aviary: [.98, 3.05, 1.6, W.netMat], aviarygate: [.98, 1.2, 2.55, W.netMat] };
  const paneGeos = {};
  const paneGeo = kind => paneGeos[kind] || (paneGeos[kind] = new THREE.PlaneGeometry(PANES[kind][0], PANES[kind][1]).translate(0, PANES[kind][2], 0));
  const getFenceGeo = kind => { if (!fenceGeos) fenceGeos = {}; return fenceGeos[kind] || (fenceGeos[kind] = fenceGeo(kind)); };
  /* Which look a fence section has right now. */
  const fenceLook = f => { if (f.broken) return 'broken'; const ft = W.FENCES[f.t] || W.FENCES[0]; return f.gate ? (ft.exhibit ? ft.exhibit + 'gate' : 'gate') : ft.id; };
  /* One fence section as a small group (frame + pane), for thumbnails. */
  function fencePiece(kind) { const g = new THREE.Group(); g.add(new THREE.Mesh(getFenceGeo(kind), CC.lowpoly.mat)); if (PANES[kind]) g.add(new THREE.Mesh(paneGeo(kind), PANES[kind][3])); return g; }
  const tmpM = new THREE.Matrix4(), tmpSh = new THREE.Matrix4(), tmpR = new THREE.Matrix4(), tmpT = new THREE.Matrix4();
  function edgeMatrix(d, x, z) {
    const a = d === 0 ? [x, z, x + 1, z] : [x, z, x, z + 1];
    const h0 = T.H(a[0], a[1]) * STEP, h1 = T.H(a[2], a[3]) * STEP;
    tmpSh.set(1, 0, 0, 0, h1 - h0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);          // rails follow the slope, posts stay upright
    tmpR.makeRotationY(d === 0 ? 0 : -Math.PI / 2);
    tmpT.makeTranslation((a[0] + a[2]) / 2, (h0 + h1) / 2, (a[1] + a[3]) / 2);
    return tmpM.copy(tmpT).multiply(tmpR).multiply(tmpSh);
  }
  function rebuildFences() {
    if (fenceGroup) { CC.scene.remove(fenceGroup); fenceGroup.children.forEach(m => m.dispose && m.dispose()); }
    fenceGroup = new THREE.Group(); CC.scene.add(fenceGroup);
    const lists = Object.fromEntries(FENCE_KINDS.map(k => [k, []]));
    for (const [k, f] of fences) lists[fenceLook(f)].push(k);
    for (const kind of FENCE_KINDS) {
      const keys = lists[kind]; if (!keys.length) continue;
      const m = new THREE.InstancedMesh(getFenceGeo(kind), CC.lowpoly.mat, keys.length);
      const pane = PANES[kind] ? new THREE.InstancedMesh(paneGeo(kind), PANES[kind][3], keys.length) : null;
      keys.forEach((k, i) => { const e = ekeyDecode(k), mx = edgeMatrix(e.d, e.x, e.z); m.setMatrixAt(i, mx); if (pane) pane.setMatrixAt(i, mx); });
      m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); fenceGroup.add(m);
      if (pane) { pane.instanceMatrix.needsUpdate = true; pane.computeBoundingSphere(); pane.renderOrder = 3; fenceGroup.add(pane); }
    }
    fenceDirty = false;
  }

  function rebuildPaths() {
    if (!pathMesh) {
      pathGeo = new THREE.BufferGeometry();
      pathGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * N * 18), 3).setUsage(THREE.DynamicDrawUsage));
      pathGeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(N * N * 12), 2).setUsage(THREE.DynamicDrawUsage));
      pathMesh = new THREE.Mesh(pathGeo, new THREE.MeshLambertMaterial({ map: pathAtlas(), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      CC.scene.add(pathMesh);
    }
    const pos = pathGeo.attributes.position.array, uv = pathGeo.attributes.uv.array; let p = 0, u = 0, n = 0;
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      const ty = path[z * N + x]; if (!ty) continue; n++;
      const c = [[x, z], [x + 1, z], [x + 1, z + 1], [x, z + 1]], u0 = ty === 2 ? .5 : 0;
      const uvs = [[u0, 1], [u0 + .5, 1], [u0 + .5, 0], [u0, 0]];
      for (const i of [0, 3, 2, 0, 2, 1]) { pos[p++] = c[i][0]; pos[p++] = T.H(c[i][0], c[i][1]) * STEP + .025; pos[p++] = c[i][1]; uv[u++] = uvs[i][0] * .995 + .0025; uv[u++] = uvs[i][1]; }
    }
    pathGeo.setDrawRange(0, n * 6); pathGeo.attributes.position.needsUpdate = pathGeo.attributes.uv.needsUpdate = true;
    pathGeo.computeVertexNormals(); pathGeo.computeBoundingSphere();
    pathDirty = false;
  }

  /* ---------- objects ---------- */
  const footprint = (def, r) => (r & 1) ? [def.size[1], def.size[0]] : [def.size[0], def.size[1]];
  /* Tiles an object would cover if centred on hit tile (x,z) with rotation r. */
  W.footprintAt = (def, x, z, r) => { const [w, d] = footprint(def, r); const x0 = x - ((w - 1) >> 1), z0 = z - ((d - 1) >> 1); return { x0, z0, x1: x0 + w, z1: z0 + d, w, d }; };
  /* The tile in front of an object (where guests stand to use it). r=0 faces +z. */
  W.frontTile = o => {
    const f = W.footprintAt(o.def, o.x, o.z, o.r), mx = f.x0 + ((f.w - 1) >> 1), mz = f.z0 + ((f.d - 1) >> 1);
    const t = [[mx, f.z1], [f.x1, mz], [mx, f.z0 - 1], [f.x0 - 1, mz]][o.r & 3];
    return [CC.clamp(t[0], 0, N - 1), CC.clamp(t[1], 0, N - 1)];
  };
  W.objectTiles = o => { const f = W.footprintAt(o.def, o.x, o.z, o.r), out = []; for (let z = f.z0; z < f.z1; z++) for (let x = f.x0; x < f.x1; x++) out.push([x, z]); return out; };
  /* Why this object can't go here (a short sentence), or '' if it can. */
  W.placeProblem = (def, x, z, r) => {
    if (def.research && !CC.research.has(def.research)) return 'Research this first.';
    const f = W.footprintAt(def, x, z, r);
    if (f.x0 < 0 || f.z0 < 0 || f.x1 > N || f.z1 > N) return "That doesn't fit there.";
    let enc;
    for (let zz = f.z0; zz < f.z1; zz++) for (let xx = f.x0; xx < f.x1; xx++) {
      const i = zz * N + xx;
      if (def.onPath) { if (!path[i]) return 'This goes on a path.'; if (pathObj[i]) return 'Something is already here.'; continue; }
      if (occ[i]) return 'Something is already here.';
      if (tunnels.length && (def.blocks || f.w > 1 || f.d > 1) && W.tunnelAt(xx, zz)) return 'The underwater tunnel is in the way.';
      if (path[i]) return "Can't build on a path.";
      if (W.ENTRY_TILES.some(([ex, ez]) => ex === xx && ez === zz)) return 'Keep the entrance clear.';
      if (T.flooded(xx, zz) && !def.water) return "Can't build in water.";
      const e = region[i];
      if (def.inEnclosure === 'never' && e >= 0) return 'Build this outside enclosures.';
      if (def.inEnclosure === 'only' && e < 0) return 'This goes inside an enclosure.';
      if (enc === undefined) enc = e; else if (enc !== e) return "Can't cross a fence.";
    }
    if (def.needsPath) { const [fx, fz] = W.frontTile({ def, x, z, r }); if (!path[fz * N + fx]) return 'The front needs to face a path.'; }
    return '';
  };
  function objBaseY(o) {
    const f = W.footprintAt(o.def, o.x, o.z, o.r); let mx = -99, mn = 99;
    for (let z = f.z0; z <= f.z1; z++) for (let x = f.x0; x <= f.x1; x++) { const h = T.H(x, z); mx = Math.max(mx, h); mn = Math.min(mn, h); }
    if (o.def.onPath || (f.w === 1 && f.d === 1 && o.def.cat !== 'building')) return { y: T.heightAt((f.x0 + f.x1) / 2, (f.z0 + f.z1) / 2) + (o.def.onPath ? .025 : 0), drop: 0 };
    return { y: mx * STEP, drop: (mx - mn) * STEP };
  }
  function placeMesh(o) {
    if (o.mesh) { CC.scene.remove(o.mesh); W.removeSelectable(o.mesh); }
    const f = W.footprintAt(o.def, o.x, o.z, o.r), b = objBaseY(o), g = new THREE.Group();
    const m = o.def.model(o); g.add(m);
    if (b.drop > .01) { const fd = new THREE.Mesh(new THREE.BoxGeometry(f.w, b.drop + .05, f.d), CC.lowpoly.foundation); fd.position.y = -b.drop / 2; g.add(fd); m.rotation.y = o.r * Math.PI / 2; }
    else m.rotation.y = o.r * Math.PI / 2;
    if (o.def.cat === 'scenery' && f.w === 1 && f.d === 1) { const k = CC.hash(o.u, o.x, 3); m.scale.setScalar((o.def.tags.includes('foliage') ? .62 : .85) + k * .25); m.rotation.y += k * 6.28; }
    g.position.set((f.x0 + f.x1) / 2, b.y, (f.z0 + f.z1) / 2);
    o.mesh = g; o.w = f.w; o.d = f.d; CC.scene.add(g); W.addSelectable(g, 'object', o);
  }
  function occupy(o, on) {
    for (const [x, z] of W.objectTiles(o)) { const i = z * N + x; if (o.def.onPath) pathObj[i] = on ? o.u : 0; else occ[i] = on ? o.u : 0; }
  }
  /* Add an object (already paid for). Returns the object. */
  W.addObject = (id, x, z, r = 0, state) => {
    const def = W.DEFS[id]; if (!def) return null;
    const pw = S.park.world, o = { u: pw.next++, t: id, x, z, r, s: Object.assign({}, def.state ? JSON.parse(JSON.stringify(def.state)) : {}, state || {}), def };
    objs.set(o.u, o); occupy(o, true); placeMesh(o);
    if (def.onPlace) def.onPlace(o);
    encDirty = true; return o;
  };
  W.removeObject = (o, refund = true) => {
    if (!o || !objs.has(o.u)) return;
    if (o.def.onRemove) o.def.onRemove(o);
    occupy(o, false); objs.delete(o.u);
    if (o.mesh) { CC.scene.remove(o.mesh); W.removeSelectable(o.mesh); }
    if (refund && o.def.cost) CC.econ.earn(Math.round(o.def.cost * .5), 'construction');
    encDirty = true; CC.ui.inspectClosed && CC.ui.inspectClosed('object', o);
  };
  W.objectsWithTag = tag => W.objects().filter(o => o.def.tags.includes(tag));
  W.objectsOfType = id => W.objects().filter(o => o.t === id);

  /* ---------- fences and paths ---------- */
  W.setFence = (d, x, z, t, opts = {}) => {
    const k = ekey(d, x, z);
    if (t == null) fences.delete(k); else fences.set(k, { t, hp: W.FENCES[t].hp, gate: !!opts.gate, broken: false });
    fenceDirty = encDirty = true;
  };
  /* Animals push on fences. Returns true if this broke it. */
  W.damageFence = (key, amount) => {
    const f = fences.get(key); if (!f || f.broken) return false;
    f.hp -= amount / W.FENCES[f.t].strength;
    if (f.hp <= 0) { f.hp = 0; f.broken = true; fenceDirty = true; return true; }
    return false;
  };
  W.repairFence = key => { const f = fences.get(key); if (!f) return; f.hp = W.FENCES[f.t].hp; if (f.broken) { f.broken = false; fenceDirty = true; } };
  W.setPath = (x, z, ty) => { path[z * N + x] = ty; pathDirty = true; if (!ty && pathObj[z * N + x]) W.removeObject(objs.get(pathObj[z * N + x])); W.pathVersion++; if (tunnels.length) tunnelDirty = true; };
  W.pathVersion = 0;
  W.terrainChanged = () => { pathDirty = fenceDirty = encDirty = true; for (const o of objs.values()) { const b = objBaseY(o); if (o.mesh) o.mesh.position.y = b.y; } };

  /* ---------- enclosures ---------- */
  function computeEnclosures() {
    region.fill(-2);
    const q = new Int32Array(N * N), found = [];
    const entrance = W.ENTRANCE.z * N + W.ENTRANCE.x;
    for (let s = 0; s < N * N; s++) {
      if (region[s] !== -2) continue;
      let h = 0, t = 0; q[t++] = s; region[s] = s; const tiles = [s];
      while (h < t) {
        const c = q[h++], cx = c % N, cz = (c / N) | 0;
        for (const [dx, dz] of DIRS) {
          const nx = cx + dx, nz = cz + dz, n = nz * N + nx;
          if (!W.inside(nx, nz) || region[n] !== -2 || fences.has(W.edgeBetween(cx, cz, nx, nz))) continue;
          region[n] = s; q[t++] = n; tiles.push(n);
        }
      }
      found.push({ id: s, tiles });
    }
    const main = region[entrance];
    const old = W.encById; W.enclosures = []; W.encById = new Map();
    const names = (S.park && S.park.world.names) || {};
    for (const r of found) {
      if (r.id === main) { for (const i of r.tiles) region[i] = -1; continue; }
      const e = old.get(r.id) || { id: r.id };
      e.tiles = r.tiles; e.set = new Set(r.tiles); e.area = r.tiles.length; e.name = names[r.id] || e.name || null;
      W.enclosures.push(e); W.encById.set(r.id, e);
    }
    W.enclosures.sort((a, b) => a.id - b.id);
    W.enclosures.forEach((e, i) => { e.num = i + 1; if (!names[e.id]) e.name = 'Enclosure ' + (i + 1); });
    encStats();
    encDirty = false;
    CC.run('enclosures');
  }
  function encStats() {
    for (const e of W.enclosures) {
      const terrain = new Array(CC.TYPES.length).fill(0); let water = 0, sx = 0, sz = 0;
      for (const i of e.tiles) { const x = i % N, z = (i / N) | 0; if (T.flooded(x, z)) water++; else terrain[T.type(x, z)]++; sx += x; sz += z; }
      e.terrain = terrain; e.water = water; e.center = { x: sx / e.area + .5, z: sz / e.area + .5 };
      e.objects = W.objects().filter(o => !o.def.onPath && e.set.has(o.z * N + o.x));
      e.fenceKeys = []; e.gates = 0; e.broken = 0; e.weakest = Infinity; let kind, view = 0;
      for (const i of e.tiles) { const x = i % N, z = (i / N) | 0;
        for (const [dx, dz] of DIRS) { const nx = x + dx, nz = z + dz; if (W.inside(nx, nz) && e.set.has(nz * N + nx)) continue;
          const k = W.edgeBetween(x, z, nx, nz), f = fences.get(k); if (!f) continue;
          e.fenceKeys.push(k); if (f.gate) e.gates++; if (f.broken) e.broken++; e.weakest = Math.min(e.weakest, W.FENCES[f.t].strength);
          const ft = W.FENCES[f.t], ex = ft.exhibit || 'open'; kind = kind === undefined || kind === ex ? ex : 'open'; view += ft.view || 1; } }
      if (e.weakest === Infinity) e.weakest = 0;
      /* v3: kind = 'tank' | 'aviary' when every fence section (gates and broken ones too) is that exhibit type, else 'open'.
         theme = the theme of the first-placed centerpiece inside (an object with a tag 'theme:<name>'), else null.
         view = average see-through factor of its fences (1 = normal, glass 1.3). */
      e.kind = kind || 'open'; e.view = e.fenceKeys.length ? view / e.fenceKeys.length : 1;
      e.theme = null; e.themeObj = null;
      for (const o of e.objects) { const tg = o.def.tags.find(t => t.indexOf('theme:') === 0); if (tg && (!e.themeObj || o.u < e.themeObj.u)) { e.themeObj = o; e.theme = tg.slice(6); } }
    }
    refreshTunnels(true);   // v4: sets e.tunnel, and takes away a tunnel whose tank is gone
  }

  /* ---------- underwater tunnels (v4) ----------
     A tunnel is a straight line of tiles right through one aquarium tank, from the tile just outside one glass wall to the
     tile just outside the opposite one. Saved as { id (stable, from park.world.next), x, z (the door tile: just outside the
     tank, where the tunnel was built from), dx, dz (direction into the tank), len (tank tiles crossed), fee, c (what it cost) }.
     Runtime only: enc (tank id), ok (a path touches one end), ax, az (the path tile guests walk to).
     enc.tunnel is true while that tank has a tunnel guests can reach. exhibits.js draws it and owns the attraction and panel;
     it hears about every change through the system hook `tunnels()`. One tunnel per tank. */
  W.TUNNEL = { base: 400, tile: 150, max: 16, fee: 3, maxFee: 20, upkeep: 15 };
  const tunnels = [];
  let tunnelDirty = false;
  const tunnelTile = (t, i) => [t.x + t.dx * i, t.z + t.dz * i];
  const inEnc = (e, x, z) => W.inside(x, z) && e.set.has(z * N + x);
  const pathIn = (x, z) => W.inside(x, z) && path[z * N + x] > 0 && region[z * N + x] < 0;
  W.tunnels = () => tunnels;
  W.tunnelCost = len => W.TUNNEL.base + W.TUNNEL.tile * len;
  W.tunnelTiles = t => { const out = []; for (let i = 1; i <= t.len; i++) out.push(tunnelTile(t, i)); return out; };
  W.tunnelAt = (x, z) => {
    for (const t of tunnels) { const ax = x - t.x, az = z - t.z, i = t.dx ? ax * t.dx : az * t.dz; if ((t.dx ? az === 0 : ax === 0) && i >= 1 && i <= t.len) return t; }
    return null;
  };
  W.tunnelOf = e => e ? tunnels.find(t => t.enc === e.id) || null : null;
  /* The tank this tunnel still runs right through, or null when the tank has changed shape, kind or is gone. */
  function tunnelEnc(t) {
    const [fx, fz] = tunnelTile(t, 1), e = W.enclosureAt(fx, fz);
    if (!e || e.kind !== 'tank') return null;
    for (let i = 2; i <= t.len; i++) { const [x, z] = tunnelTile(t, i); if (!inEnc(e, x, z)) return null; }
    for (const i of [0, t.len + 1]) { const [x, z] = tunnelTile(t, i); if (inEnc(e, x, z)) return null; }
    return e;
  }
  function dropTunnel(t, refund, auto) {
    const i = tunnels.indexOf(t); if (i < 0) return false;
    tunnels.splice(i, 1);
    const e = W.encById.get(t.enc); if (e && !tunnels.some(o => o.enc === e.id && o.ok)) e.tunnel = false;
    const back = refund ? Math.round((t.c || 0) * .5) : 0;
    if (back) CC.econ.earn(back, 'construction');
    if (auto) CC.news('An underwater tunnel was taken away because its tank changed.' + (back ? ` You got ${CC.fmtMoney(back)} back.` : ''), 'info', { x: t.x, z: t.z });
    if (CC.ui.inspectClosed) CC.ui.inspectClosed('tunnel', t);
    return true;
  }
  /* fromStats: called while enclosures are being recomputed (everyone hears about that anyway). Otherwise a change asks for
     one more recompute, because other modules cache what they know about an enclosure when the `enclosures` hook runs. */
  function refreshTunnels(fromStats) {
    tunnelDirty = false;
    for (const e of W.enclosures) e.tunnel = false;
    if (!tunnels.length) return;
    let changed = false; const gone = [], used = new Set();
    for (const t of tunnels) {
      const e = tunnelEnc(t);
      if (!e || used.has(e.id)) { gone.push(t); continue; }
      used.add(e.id);
      const door = [tunnelTile(t, 0), tunnelTile(t, t.len + 1)].find(([x, z]) => pathIn(x, z)) || null, ok = !!door;
      const ax = door ? door[0] : t.x, az = door ? door[1] : t.z;
      if (t.enc !== e.id || t.ok !== ok || t.ax !== ax || t.az !== az) changed = true;
      t.enc = e.id; t.ok = ok; t.ax = ax; t.az = az;
      if (ok) e.tunnel = true;
    }
    for (const t of gone) dropTunnel(t, true, true);
    if (changed || gone.length) { if (fromStats !== true) encDirty = true; CC.run('tunnels'); }
  }
  W.refreshTunnels = () => refreshTunnels();
  /* Add a tunnel that is already paid for. spec: { x, z, dx, dz, len, fee, c }. Returns it, or null if it does not fit a tank. */
  W.addTunnel = spec => {
    const pw = S.park.world, K = W.TUNNEL;
    const t = { id: spec.id || pw.next++, x: spec.x | 0, z: spec.z | 0, dx: Math.sign(spec.dx) | 0, dz: Math.sign(spec.dz) | 0, len: spec.len | 0,
      fee: spec.fee == null ? K.fee : CC.clamp(+spec.fee || 0, 0, K.maxFee), c: spec.c == null ? W.tunnelCost(spec.len | 0) : +spec.c || 0 };
    if (t.len < 1 || t.len > N || (Math.abs(t.dx) + Math.abs(t.dz)) !== 1 || !tunnelEnc(t) || tunnels.some(o => o.id === t.id)) return null;
    tunnels.push(t); refreshTunnels();
    return tunnels.includes(t) ? t : null;
  };
  W.removeTunnel = (t, refund = true) => { if (dropTunnel(t, refund, false)) { encDirty = true; CC.run('tunnels'); } };
  W.setTunnelFee = (t, fee) => { t.fee = CC.clamp(Math.round(+fee || 0), 0, W.TUNNEL.maxFee); CC.run('tunnels'); CC.save.soon(); return t.fee; };
  W.tunnelLocked = () => {
    const R = CC.research, a = R.has('exhibit_tank'), b = R.has('viewing');
    return a && b ? '' : !a && !b ? 'Needs research: tanks and viewing' : !a ? 'Needs research: aquarium tanks' : 'Needs research: viewing towers';
  };
  /* Where a tunnel would go for a tap at hit {x, z, wx, wz}, and why not if it can't.
     → { ok, problem, enc, x, z, dx, dz, len, cost, box } (box = the tiles it would cross, for the outline; null when there is no line). */
  W.tunnelPlan = hit => {
    if (!hit) return null;
    const K = W.TUNNEL, out = { ok: false, problem: '', enc: null, box: null, cost: 0 };
    const lock = W.tunnelLocked(); if (lock) { out.problem = 'Research aquarium tanks and viewing towers first.'; return out; }
    const wx = hit.wx == null ? hit.x + .5 : hit.wx, wz = hit.wz == null ? hit.z + .5 : hit.wz, cands = [];
    /* the straight run of e's tiles through (x,z) along (dx,dz); the door is the tile just before the run starts */
    const line = (e, x, z, dx, dz) => {
      while (inEnc(e, x - dx, z - dz)) { x -= dx; z -= dz; }
      let len = 1, bx = x, bz = z; while (inEnc(e, bx + dx, bz + dz)) { bx += dx; bz += dz; len++; }
      cands.push({ enc: e, x: x - dx, z: z - dz, dx, dz, len });
    };
    const here = W.enclosureAt(hit.x, hit.z);
    if (here) { if (here.kind === 'tank') for (const [dx, dz] of DIRS) line(here, hit.x, hit.z, dx, dz); else { out.enc = here; out.problem = 'Tunnels only go through aquarium tanks.'; return out; } }
    else if (W.path(hit.x, hit.z)) for (const [dx, dz] of DIRS) { const e = W.enclosureAt(hit.x + dx, hit.z + dz); if (e && e.kind === 'tank') line(e, hit.x + dx, hit.z + dz, dx, dz); }
    if (!cands.length) { out.problem = W.enclosures.some(e => e.kind === 'tank') ? 'Tap an aquarium tank that touches a path.' : 'Build an aquarium tank beside a path first, then tap it.'; return out; }
    for (const c of cands) {
      let p = '', rank = 1;
      if (tunnels.some(t => t.enc === c.enc.id)) p = 'This tank already has a tunnel. One is plenty.';
      else if (!pathIn(c.x, c.z)) { p = 'Lay a path right beside the tank, in line with this spot.'; rank = 2; }
      else if (c.len > K.max) p = `The tank is too wide here. A tunnel can be ${K.max} squares long at most.`;
      else if (CC.zones && CC.zones.locked && CC.zones.locked(c.x, c.z)) p = "Part of that land isn't yours yet.";
      else for (let i = 1; i <= c.len && !p; i++) { const o = W.objectAt(c.x + c.dx * i, c.z + c.dz * i); if (o && (o.def.blocks || o.w > 1 || o.d > 1)) p = `Move the ${o.def.name.toLowerCase()} out of the way first.`; }
      c.problem = p; c.rank = p ? rank : 0;
      c.dist = Math.abs(c.x + .5 - wx) + Math.abs(c.z + .5 - wz);
    }
    cands.sort((a, b) => a.rank - b.rank || a.dist - b.dist);
    const c = cands[0], x1 = c.x + c.dx, z1 = c.z + c.dz, x2 = c.x + c.dx * c.len, z2 = c.z + c.dz * c.len;
    return { ok: !c.problem, problem: c.problem, enc: c.enc, x: c.x, z: c.z, dx: c.dx, dz: c.dz, len: c.len, cost: W.tunnelCost(c.len),
      box: { x0: Math.min(x1, x2), z0: Math.min(z1, z2), x1: Math.max(x1, x2) + 1, z1: Math.max(z1, z2) + 1 } };
  };
  W.refreshEnclosures = () => { encDirty = true; };
  /* "Aquarium tank", "Aviary" or '' for an ordinary enclosure; themeLabel: "Volcano biome" or ''. */
  W.kindLabel = e => e && e.kind && e.kind !== 'open' ? W.KIND_NAMES[e.kind] || '' : '';
  W.themeLabel = e => e && e.theme ? e.theme[0].toUpperCase() + e.theme.slice(1) + ' biome' : '';
  W.encLabel = e => [W.kindLabel(e), W.themeLabel(e)].filter(Boolean).join(' · ');
  W.renameEnclosure = (e, name) => { name = String(name || '').trim().slice(0, 24); S.park.world.names[e.id] = name || undefined; e.name = name || 'Enclosure ' + e.num; };

  /* ---------- selection ---------- */
  W.addSelectable = (root, kind, ref) => { root.userData.sel = { kind, ref }; W.selectables.push(root); };
  W.removeSelectable = root => { const i = W.selectables.indexOf(root); if (i >= 0) W.selectables.splice(i, 1); };
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  W.pickEntity = (cx, cy) => {
    ndc.set(cx / innerWidth * 2 - 1, -(cy / innerHeight) * 2 + 1); ray.setFromCamera(ndc, CC.camera);
    const hits = ray.intersectObjects(W.selectables.filter(o => o.visible && o.userData.sel.kind !== 'object'), true);
    for (const h of hits) { let o = h.object; while (o && !o.userData.sel) o = o.parent; if (o) return o.userData.sel; }
    return null;
  };
  /* Which fence edge is nearest a ground point (and how far, in tiles). */
  W.nearestEdge = hit => {
    const fx = hit.wx - hit.x, fz = hit.wz - hit.z;
    const c = [[fz, 0, hit.x, hit.z], [1 - fz, 0, hit.x, hit.z + 1], [fx, 1, hit.x, hit.z], [1 - fx, 1, hit.x + 1, hit.z]].sort((a, b) => a[0] - b[0])[0];
    return { dist: c[0], d: c[1], x: c[2], z: c[3], key: ekey(c[1], c[2], c[3]) };
  };
  /* A tap with no tool: animals/guests/staff first, then objects, fences, enclosures. */
  W.tap = (cx, cy) => {
    const ent = W.pickEntity(cx, cy); if (ent) { CC.ui.inspect(ent.kind, ent.ref); return; }
    const hit = T.pick(cx, cy); if (!hit) { CC.ui.closePanel(); return; }
    const o = W.objectAt(hit.x, hit.z) || W.pathObjectAt(hit.x, hit.z); if (o) { CC.ui.inspect('object', o); return; }
    const e = W.nearestEdge(hit); if (e.dist < .2 && fences.has(e.key)) { CC.ui.inspect('fence', e.key); return; }
    const tn = tunnels.length && CC.inspectors.tunnel ? W.tunnelAt(hit.x, hit.z) : null; if (tn) { CC.ui.inspect('tunnel', tn); return; }
    const enc = W.enclosureAt(hit.x, hit.z); if (enc) { CC.ui.inspect('enclosure', enc); return; }
    CC.ui.closePanel();
  };

  /* ---------- default inspectors ---------- */
  CC.inspectors = CC.inspectors || {};
  CC.inspectors.object = o => {
    const extra = o.def.inspect ? o.def.inspect(o) || {} : {};
    return {
      title: extra.title || o.def.name, sub: extra.sub || o.def.desc || '',
      html: extra.html || '', update: extra.update, wire: extra.wire, wide: extra.wide,
      actions: [...(extra.actions || []), { label: o.def.cost ? `Sell (+${CC.fmtMoney(Math.round(o.def.cost * .5))})` : 'Remove', fn: () => { W.removeObject(o); CC.sfx('bulldoze'); CC.ui.closePanel(); CC.save.soon(); } }],
    };
  };
  CC.inspectors.fence = key => {
    const f = fences.get(key); if (!f) return null; const ft = W.FENCES[f.t], hp = Math.round(f.hp / ft.hp * 100);
    return {
      title: (f.gate ? (ft.exhibit ? 'Door in ' : 'Gate in ') : '') + ft.name, sub: ft.desc,
      html: `<div class="stat"><span>Condition</span><b>${f.broken ? 'Broken!' : hp + '%'}</b></div><p class="dim small">Maintenance workers repair fences. Gates let keepers in.</p>`,
      actions: [
        f.hp < ft.hp ? { label: `Repair now (${CC.fmtMoney(Math.ceil(ft.cost * .5))})`, fn: () => { if (CC.econ.spend(Math.ceil(ft.cost * .5), 'construction')) { W.repairFence(key); CC.ui.refreshPanel(); } } } : null,
        { label: f.gate ? 'Remove gate' : `Add gate (${CC.fmtMoney(W.GATE_COST)})`, fn: () => { if (f.gate || CC.econ.spend(W.GATE_COST, 'construction')) { f.gate = !f.gate; fenceDirty = encDirty = true; CC.ui.refreshPanel(); CC.save.soon(); } } },
        { label: 'Remove fence', fn: () => { W.setFence(...Object.values(ekeyDecode(key)), null); CC.sfx('bulldoze'); CC.ui.closePanel(); CC.save.soon(); } },
      ].filter(Boolean),
    };
  };
  CC.inspectors.enclosure = CC.inspectors.enclosure || (e => ({
    title: e.name, sub: [W.encLabel(e), `${e.area} tiles`].filter(Boolean).join(' · '),
    html: `<p class="dim small">Fill it with ground, plants and rocks, then add residents from the Build menu.</p>`,
    actions: [{ label: 'Rename', fn: () => { const n = prompt('Name this enclosure', e.name); if (n != null) { W.renameEnclosure(e, n); CC.ui.refreshPanel(); } } }],
  }));

  /* ---------- jobs for maintenance staff ---------- */
  W.jobs = () => {
    const out = [];
    for (const [k, f] of fences) { const ft = W.FENCES[f.t]; if (f.broken || f.hp < ft.hp * .6) { const e = ekeyDecode(k); out.push({ type: 'repair', key: k, x: CC.clamp(e.x - (e.d === 1 ? 1 : 0), 0, N - 1), z: CC.clamp(e.z - (e.d === 0 ? 1 : 0), 0, N - 1), alt: [CC.clamp(e.x, 0, N - 1), CC.clamp(e.z, 0, N - 1)], pri: f.broken ? 3 : 1, role: 'maintenance', time: 3 }); } }
    return out;
  };
  W.doJob = job => { if (job.type === 'repair') W.repairFence(job.key); };

  /* ---------- value and upkeep ---------- */
  W.stats = () => {
    let value = 0, decor = 0; for (const o of objs.values()) { value += o.def.cost * .7; if (o.def.cat === 'scenery' && o.z >= 0 && region[o.z * N + o.x] < 0) decor++; }
    for (const f of fences.values()) value += W.FENCES[f.t].cost * .5;
    for (const t of tunnels) value += (t.c || 0) * .7;
    let paths = 0; for (let i = 0; i < N * N; i++) if (path[i]) { paths++; value += W.PATHS[path[i]].cost * .5; }
    return { value: Math.round(value), objects: objs.size, fences: fences.size, paths, decor, enclosures: W.enclosures.length };
  };

  /* ---------- tools: path, fence, gate, place, bulldoze ---------- */
  const lineMat = new THREE.LineBasicMaterial({ color: 0xfff27a, depthTest: false, transparent: true });
  function showLine(pts, color) {
    if (!preview) { preview = new THREE.LineSegments(new THREE.BufferGeometry(), lineMat); preview.renderOrder = 11; CC.scene.add(preview); }
    if (!pts) { preview.visible = false; return; }
    preview.geometry.dispose(); preview.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    lineMat.color.set(color || 0xfff27a); preview.visible = true;
  }
  const cornerY = (x, z) => T.H(CC.clamp(x, 0, N), CC.clamp(z, 0, N)) * STEP + .08;

  CC.tools.kinds.path = {
    label: t => W.PATHS[t.type].name, costText: t => CC.fmtMoney(W.PATHS[t.type].cost) + ' a tile', status: 'laying paths',
    problem(x, z) {
      if (W.path(x, z)) return 'x';
      if (region[z * N + x] >= 0) return "Paths can't go inside enclosures.";
      if (T.flooded(x, z)) return "Paths can't go in water.";
      if (occ[z * N + x]) return 'Something is in the way.';
      return '';
    },
    down(hit, t, s) { s.done = new Set(); s.laid = []; this.move(hit, t, s); },
    move(hit, t, s) {
      if (!hit || s.done.has(hit.z * N + hit.x)) return; s.done.add(hit.z * N + hit.x);
      const p = this.problem(hit.x, hit.z), old = W.path(hit.x, hit.z), cost = W.PATHS[t.type].cost;
      if (p === 'x') { if (old !== t.type && CC.econ.spend(cost, 'construction')) { W.setPath(hit.x, hit.z, t.type); s.laid.push([hit.x, hit.z, old, cost]); } return; }
      if (p) { if (!s.warned) { CC.ui.toast(p, 'bad'); s.warned = true; } return; }
      if (CC.econ.spend(cost, 'construction')) { W.setPath(hit.x, hit.z, t.type); s.laid.push([hit.x, hit.z, old, cost]); CC.sfx('build'); }
    },
    up(hit, t, s) {
      const laid = s.laid; if (!laid || !laid.length) return;
      CC.undo.push({ label: laid.length + ' path tile' + (laid.length > 1 ? 's' : ''), undo() { let back = 0; for (const [x, z, old, c] of laid) { path[z * N + x] = old; back += c; } pathDirty = true; W.pathVersion++; if (tunnels.length) tunnelDirty = true; CC.econ.earn(back, 'construction'); } });
    },
    hover(hit, t) { if (!hit) return CC.tools.outline(null); const p = this.problem(hit.x, hit.z); CC.tools.outline({ x0: hit.x, z0: hit.z, x1: hit.x + 1, z1: hit.z + 1 }, p && p !== 'x' ? 0xff6a5a : 0xfff27a); },
    clear() { CC.tools.outline(null); },
  };

  /* Fences: press on a corner and drag along a straight line; built when you let go. */
  function fenceLine(s, hit) {
    const a = s.corner, b = [Math.round(hit.wx), Math.round(hit.wz)];
    const horiz = Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]), segs = [];
    if (horiz) { const z = a[1], x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]); for (let x = x0; x < x1; x++) if (z > 0 && z < N && x >= 0 && x < N) segs.push([0, x, z]); }
    else { const x = a[0], z0 = Math.min(a[1], b[1]), z1 = Math.max(a[1], b[1]); for (let z = z0; z < z1; z++) if (x > 0 && x < N && z >= 0 && z < N) segs.push([1, x, z]); }
    return segs;
  }
  CC.tools.kinds.fence = {
    label: t => W.FENCES[t.type].name, costText: t => CC.fmtMoney(W.FENCES[t.type].cost) + ' a section', status: 'building enclosures',
    down(hit, t, s) { s.corner = [Math.round(hit.wx), Math.round(hit.wz)]; s.segs = []; this.move(hit, t, s); },
    move(hit, t, s) { if (!hit || !s.corner) return; s.segs = fenceLine(s, hit); this.draw(s.segs, t); },
    draw(segs, t) {
      const pts = [];
      for (const [d, x, z] of segs) { const x1 = d === 0 ? x + 1 : x, z1 = d === 1 ? z + 1 : z; pts.push(x, cornerY(x, z), z, x1, cornerY(x1, z1), z1); }
      const cost = segs.filter(([d, x, z]) => { const f = fences.get(ekey(d, x, z)); return !f || f.t !== t.type; }).length * W.FENCES[t.type].cost;
      showLine(pts.length ? pts : null, CC.econ.can(cost) ? 0xfff27a : 0xff6a5a);
      if (segs.length) CC.ui.hint(`${segs.length} section${segs.length > 1 ? 's' : ''} · ${CC.fmtMoney(cost)}`);
    },
    up(hit, t, s) {
      let built = 0, short = false; const added = [];
      for (const [d, x, z] of s.segs || []) {
        const k = ekey(d, x, z), f = fences.get(k); if (f && f.t === t.type) continue;
        if (!CC.econ.spend(W.FENCES[t.type].cost, 'construction', true)) { short = true; break; }
        added.push([k, f ? Object.assign({}, f) : null]);
        W.setFence(d, x, z, t.type, { gate: f && f.gate }); built++;
      }
      if (short) CC.ui.toast('Ran out of money partway.', 'bad');
      if (built) { CC.sfx('build'); pushFenceUndo(added, built * W.FENCES[t.type].cost, built + ' fence section' + (built > 1 ? 's' : '')); }
      showLine(null); CC.ui.hint('');
    },
    hover(hit) {
      if (CC.tools.stroke || !hit) return;
      const c = [Math.round(hit.wx), Math.round(hit.wz)];
      showLine([c[0], cornerY(c[0], c[1]), c[1], c[0], cornerY(c[0], c[1]) + 1.4, c[1]]);
    },
    clear() { showLine(null); CC.ui.hint(''); },
  };
  function pushFenceUndo(added, cost, label) {
    CC.undo.push({ label, undo() { for (const [k, old] of added) { if (old) fences.set(k, old); else fences.delete(k); } fenceDirty = encDirty = true; CC.econ.earn(cost, 'construction'); } });
  }

  /* Quick enclosure: drag a box and get a fenced pen with a gate facing the nearest path. */
  function penPlan(s, t) {
    if (!s || !s.a || !s.b) return null;
    const x0 = Math.min(s.a[0], s.b[0]), x1 = Math.max(s.a[0], s.b[0]), z0 = Math.min(s.a[1], s.b[1]), z1 = Math.max(s.a[1], s.b[1]);
    const plan = { x0, z0, x1, z1, w: x1 - x0 + 1, d: z1 - z0 + 1, edges: [], problem: '' };
    if (plan.w < 2 || plan.d < 2) plan.problem = 'Drag a bigger box (at least 2 by 2).';
    if (!plan.problem && CC.zones && CC.zones.lockedRect && CC.zones.lockedRect(x0, z0, x1, z1)) plan.problem = "Part of that land isn't yours yet.";
    for (let z = z0; z <= z1 && !plan.problem; z++) for (let x = x0; x <= x1; x++) {
      const i = z * N + x, o = objs.get(occ[i]);
      if (path[i]) { plan.problem = "Enclosures can't cover paths."; break; }
      if (o && o.def.cat === 'building') { plan.problem = "Enclosures can't cover buildings."; break; }
    }
    const edge = (d, x, z, ox, oz) => { if (W.inside(ox, oz)) plan.edges.push({ d, x, z, ox, oz, k: ekey(d, x, z) }); };   // skip the park's outer edge
    for (let x = x0; x <= x1; x++) { edge(0, x, z0, x, z0 - 1); edge(0, x, z1 + 1, x, z1 + 1); }
    for (let z = z0; z <= z1; z++) { edge(1, x0, z, x0 - 1, z); edge(1, x1 + 1, z, x1 + 1, z); }
    const special = !!W.FENCES[t.type].exhibit;   // an ordinary pen never swaps out a neighbour's tank glass or aviary netting
    plan.fresh = plan.edges.filter(e => { const f = fences.get(e.k); return !f || (f.t !== t.type && (special || !W.FENCES[f.t].exhibit)); });
    // gate: the edge whose outside tile is closest to a path (and is dry land in the open park)
    let best = null, bd = 1e9;
    const targets = []; for (let i = 0; i < N * N; i++) if (path[i]) targets.push(i);
    for (const e of plan.edges) {
      if (T.flooded(e.ox, e.oz) || occ[e.oz * N + e.ox] || fences.get(e.k) && fences.get(e.k).gate) { if (fences.get(e.k) && fences.get(e.k).gate) { best = null; bd = -1; break; } continue; }
      let dmin = 1e9; for (const i of targets) { const dd = Math.abs(i % N - e.ox) + Math.abs(((i / N) | 0) - e.oz); if (dd < dmin) dmin = dd; }
      dmin += Math.abs((e.d === 0 ? e.x - (x0 + x1) / 2 : e.z - (z0 + z1) / 2)) * .05;   // prefer the middle of a side
      if (dmin < bd) { bd = dmin; best = e; }
    }
    plan.gate = best; plan.hasGate = bd === -1;
    plan.cost = plan.fresh.length * W.FENCES[t.type].cost + (plan.gate ? W.GATE_COST : 0);
    return plan;
  }
  CC.tools.kinds.pen = {
    label: t => W.penName(t.type), costText: t => CC.fmtMoney(W.FENCES[t.type].cost) + ' a section', status: 'building enclosures',
    noun: t => W.FENCES[t.type].exhibit ? W.penName(t.type).toLowerCase() + ' with a door' : 'enclosure with a gate',
    down(hit, t, s) { s.a = [hit.x, hit.z]; s.b = [hit.x, hit.z]; this.draw(s, t); },
    move(hit, t, s) { if (!hit || !s.a) return; s.b = [hit.x, hit.z]; this.draw(s, t); },
    draw(s, t) {
      const p = penPlan(s, t); if (!p) return;
      const bad = p.problem || !CC.econ.can(p.cost);
      CC.tools.outline({ x0: p.x0, z0: p.z0, x1: p.x1 + 1, z1: p.z1 + 1 }, bad ? 0xff6a5a : 0x7dff6a);
      CC.ui.hint(p.problem || `${p.w} × ${p.d} ${this.noun(t)} · ${CC.fmtMoney(p.cost)}${CC.econ.can(p.cost) ? '' : ' (not enough money)'}`);
    },
    up(hit, t, s) {
      const p = penPlan(s, t); CC.tools.outline(null); CC.ui.hint('');
      if (!p) return;
      const ex = W.FENCES[t.type].exhibit, what = ex ? W.penName(t.type).toLowerCase() : 'enclosure', an = /^[aeiou]/.test(what) ? 'an ' : 'a ';
      if (p.problem) { CC.ui.toast(p.w < 2 && p.d < 2 ? `Drag a box on the ground to make ${an}${what}.` : p.problem, 'bad'); return; }
      if (!CC.econ.spend(p.cost, 'construction')) return;
      const added = [];
      for (const e of p.fresh) { const f = fences.get(e.k); added.push([e.k, f ? Object.assign({}, f) : null]); W.setFence(e.d, e.x, e.z, t.type, { gate: f && f.gate }); }
      if (p.gate) { const f = fences.get(p.gate.k); if (!added.find(a => a[0] === p.gate.k)) added.push([p.gate.k, Object.assign({}, f)]); f.gate = true; }
      fenceDirty = encDirty = true; CC.sfx('build');
      pushFenceUndo(added, p.cost, what);
      CC.fx.float(`New ${what}!`, (p.x0 + p.x1 + 1) / 2, (p.z0 + p.z1 + 1) / 2, 'good');
    },
    hover(hit, t, s) { if (s) return; if (!hit) { CC.tools.outline(null); return; } CC.tools.outline({ x0: hit.x, z0: hit.z, x1: hit.x + 1, z1: hit.z + 1 }); const w = W.FENCES[t.type].exhibit ? W.penName(t.type).toLowerCase() : 'enclosure'; CC.ui.hint(`Drag a box to make ${/^[aeiou]/.test(w) ? 'an' : 'a'} ${w}`); },
    clear() { CC.tools.outline(null); CC.ui.hint(''); },
  };

  /* Fill bucket: tap inside an enclosure to cover its dry ground with one ground type. */
  function fillPlan(hit, t) {
    const e = hit && W.enclosureAt(hit.x, hit.z); if (!e) return null;
    const tiles = e.tiles.filter(i => !T.flooded(i % N, (i / N) | 0) && T.type(i % N, (i / N) | 0) !== t.type);
    return { e, tiles, cost: tiles.length * CC.COST.paint };
  }
  CC.tools.kinds.fill = {
    label: t => 'Fill with ' + CC.TYPES[t.type].name.toLowerCase(), costText: () => CC.fmtMoney(CC.COST.paint) + ' a tile', status: 'landscaping',
    hover(hit, t) {
      const p = fillPlan(hit, t);
      if (!hit) { CC.tools.outline(null); return; }
      CC.tools.outline({ x0: hit.x, z0: hit.z, x1: hit.x + 1, z1: hit.z + 1 }, p ? 0x7dff6a : 0xff6a5a);
      CC.ui.hint(p ? (p.tiles.length ? `Fill ${p.e.name} with ${CC.TYPES[t.type].name.toLowerCase()} · ${CC.fmtMoney(p.cost)}` : `${p.e.name} is already all ${CC.TYPES[t.type].name.toLowerCase()}`) : 'Tap inside an enclosure to fill it');
    },
    up(hit, t) {
      const p = fillPlan(hit, t);
      if (!p) { CC.ui.toast('Tap inside an enclosure to fill it.', 'bad'); return; }
      if (!p.tiles.length || !CC.econ.spend(p.cost, 'construction')) return;
      const old = p.tiles.map(i => [i, T.type(i % N, (i / N) | 0)]);
      for (const i of p.tiles) T.setType(i % N, (i / N) | 0, t.type);
      W.terrainChanged(); CC.sfx('build');
      CC.undo.push({ label: 'fill ' + p.e.name, undo() { for (const [i, v] of old) T.setType(i % N, (i / N) | 0, v); W.terrainChanged(); CC.econ.earn(p.cost, 'construction'); } });
    },
    clear() { CC.tools.outline(null); CC.ui.hint(''); },
  };

  /* Underwater tunnel: tap an aquarium tank that touches a path; the tunnel is laid straight through from that side. */
  CC.tools.kinds.tunnel = {
    label: () => 'Underwater tunnel', costText: () => `${CC.fmtMoney(W.TUNNEL.base)} + ${CC.fmtMoney(W.TUNNEL.tile)} a square`, status: 'building an underwater tunnel',
    show(hit) {
      const p = W.tunnelPlan(hit);
      if (!p) { CC.tools.outline(null); CC.ui.hint('Tap an aquarium tank that touches a path'); return null; }
      const short = p.ok && !CC.econ.can(p.cost);
      CC.tools.outline(p.box || { x0: hit.x, z0: hit.z, x1: hit.x + 1, z1: hit.z + 1 }, p.ok && !short ? 0x7dff6a : 0xff6a5a);
      CC.ui.hint(p.ok ? `Tunnel through ${p.enc.name} · ${p.len} square${p.len > 1 ? 's' : ''} · ${CC.fmtMoney(p.cost)}${short ? ' (not enough money)' : ''}` : p.problem);
      return p;
    },
    down(hit) { this.show(hit); },
    move(hit) { this.show(hit); },
    hover(hit, t, s) { this.show(hit); },
    up(hit) {
      const p = W.tunnelPlan(hit); if (!p) return;
      if (!p.ok) { CC.ui.toast(p.problem, 'bad'); CC.sfx('error'); return; }
      if (!CC.econ.spend(p.cost, 'construction')) return;
      const tn = W.addTunnel({ x: p.x, z: p.z, dx: p.dx, dz: p.dz, len: p.len, c: p.cost });
      if (!tn) { CC.econ.earn(p.cost, 'construction'); return; }
      CC.sfx('build'); CC.fx.float('New underwater tunnel!', (p.box.x0 + p.box.x1) / 2, (p.box.z0 + p.box.z1) / 2, 'good');
      CC.undo.push({ label: 'underwater tunnel', undo() { if (tunnels.includes(tn)) { W.removeTunnel(tn, false); CC.econ.earn(p.cost, 'construction'); } } });
      this.show(hit);
    },
    clear() { CC.tools.outline(null); CC.ui.hint(''); },
  };
  /* Build-menu tile for the tunnel (exhibits.js supplies the picture). */
  W.tunnelItem = icon => ({ tool: { kind: 'tunnel' }, name: 'Underwater tunnel', desc: 'A glass walkway right through an aquarium tank. Guests love it.', icon: icon || '', sub: 'From ' + CC.fmtMoney(W.tunnelCost(2)), locked: W.tunnelLocked() });

  CC.tools.kinds.gate = {
    label: () => 'Fence gate', costText: () => CC.fmtMoney(W.GATE_COST) + ' each', status: 'building enclosures',
    down(hit) {
      if (!hit) return; const e = W.nearestEdge(hit), f = fences.get(e.key);
      if (!f) { CC.ui.toast('Tap on a fence to add a gate.', 'bad'); return; }
      if (f.gate) return;
      if (CC.econ.spend(W.GATE_COST, 'construction')) { f.gate = true; fenceDirty = encDirty = true; CC.sfx('build'); }
    },
    hover(hit) {
      if (!hit) return showLine(null); const e = W.nearestEdge(hit), x1 = e.d === 0 ? e.x + 1 : e.x, z1 = e.d === 1 ? e.z + 1 : e.z;
      showLine([e.x, cornerY(e.x, e.z) + .5, e.z, x1, cornerY(x1, z1) + .5, z1], fences.has(e.key) ? 0xfff27a : 0xff6a5a);
    },
    clear() { showLine(null); },
  };

  function setGhost(def, o) {
    const key = def ? def.id : '';
    if (ghostKey !== key) {
      if (ghost) CC.scene.remove(ghost); ghost = null; ghostKey = key;
      if (def) { ghost = new THREE.Group(); const m = def.model({ def, s: def.state || {}, ghost: true, r: 0, u: 0 }); m.traverse(c => { if (c.isMesh) c.material = ghostOk; }); ghost.add(m); ghost.renderOrder = 5; CC.scene.add(ghost); }
    }
    if (!ghost) return;
    if (!o) { ghost.visible = false; return; }
    const f = W.footprintAt(def, o.x, o.z, o.r), b = objBaseY({ def, x: o.x, z: o.z, r: o.r });
    ghost.position.set((f.x0 + f.x1) / 2, b.y + .02, (f.z0 + f.z1) / 2); ghost.children[0].rotation.y = o.r * Math.PI / 2; ghost.visible = true;
    const mat = o.bad ? ghostBad : ghostOk; ghost.traverse(c => { if (c.isMesh) c.material = mat; });
  }
  CC.tools.kinds.place = {
    label: t => W.DEFS[t.id].name, costText: t => CC.fmtMoney(W.DEFS[t.id].cost), status: 'building',
    rotatable: t => W.DEFS[t.id].rotatable,
    show(hit, t) {
      const def = W.DEFS[t.id]; if (!hit) { setGhost(def, null); CC.tools.outline(null); return ''; }
      const r = CC.tools.rot, p = W.placeProblem(def, hit.x, hit.z, r), f = W.footprintAt(def, hit.x, hit.z, r);
      setGhost(def, { x: hit.x, z: hit.z, r, bad: !!p }); CC.tools.outline(f, p ? 0xff6a5a : 0xfff27a);
      CC.ui.hint(p || def.hint || ''); return p;
    },
    put(hit, t, s) {
      const def = W.DEFS[t.id], p = W.placeProblem(def, hit.x, hit.z, CC.tools.rot);
      if (p) { if (!s.warned) { CC.ui.toast(p, 'bad'); CC.sfx('error'); s.warned = true; } return; }
      if (!CC.econ.spend(def.cost, def.cat === 'building' ? 'construction' : 'construction')) return;
      const o = W.addObject(def.id, hit.x, hit.z, CC.tools.rot); CC.sfx('build');
      (s.placed = s.placed || []).push(o);
    },
    down(hit, t, s) { s.done = new Set(); this.show(hit, t); },
    move(hit, t, s) { this.show(hit, t); if (hit && W.DEFS[t.id].drag && !s.done.has(hit.z * N + hit.x)) { s.done.add(hit.z * N + hit.x); s.dragged = true; this.put(hit, t, s); } },
    up(hit, t, s) {
      if (hit && !s.dragged) this.put(hit, t, s); else if (hit && W.DEFS[t.id].drag && !s.done.size) this.put(hit, t, s); this.show(hit, t);
      const placed = s.placed; if (!placed || !placed.length) return;
      const def = W.DEFS[t.id];
      CC.undo.push({ label: placed.length > 1 ? placed.length + ' × ' + def.name.toLowerCase() : def.name.toLowerCase(), undo() { let back = 0; for (const o of placed) if (objs.has(o.u)) { W.removeObject(o, false); back += def.cost; } CC.econ.earn(back, 'construction'); } });
    },
    hover(hit, t) { this.show(hit, t); },
    clear() { setGhost(null); CC.tools.outline(null); CC.ui.hint(''); },
  };
  CC.tools.kinds.bulldoze = {
    label: () => 'Bulldozer', costText: () => 'Sells things back for half', status: 'tidying up', brush: false,
    target(hit) {
      if (!hit) return null;
      const o = W.objectAt(hit.x, hit.z) || W.pathObjectAt(hit.x, hit.z); if (o) return { o };
      const e = W.nearestEdge(hit); if (e.dist < .22 && fences.has(e.key)) return { e };
      const tn = tunnels.length ? W.tunnelAt(hit.x, hit.z) : null; if (tn) return { tn };
      if (W.path(hit.x, hit.z) && !W.ENTRY_TILES.some(([x, z]) => x === hit.x && z === hit.z)) return { p: hit };
      return null;
    },
    down(hit, t, s) { s.done = new Set(); this.move(hit, t, s); },
    move(hit, t, s) {
      const g = this.target(hit); if (!g) return;
      const id = g.o ? 'o' + g.o.u : g.e ? 'e' + g.e.key : g.tn ? 't' + g.tn.id : 'p' + hit.x + ',' + hit.z; if (s.done.has(id)) return; s.done.add(id);
      if (g.o) W.removeObject(g.o); else if (g.tn) W.removeTunnel(g.tn); else if (g.e) { const d = ekeyDecode(g.e.key); W.setFence(d.d, d.x, d.z, null); } else W.setPath(hit.x, hit.z, 0);
      CC.sfx('bulldoze');
    },
    hover(hit) {
      const g = this.target(hit); showLine(null);
      if (!g) { CC.tools.outline(hit ? { x0: hit.x, z0: hit.z, x1: hit.x + 1, z1: hit.z + 1 } : null, 0xff6a5a); return; }
      if (g.e) { CC.tools.outline(null); const e = g.e, x1 = e.d === 0 ? e.x + 1 : e.x, z1 = e.d === 1 ? e.z + 1 : e.z; showLine([e.x, cornerY(e.x, e.z) + .5, e.z, x1, cornerY(x1, z1) + .5, z1], 0xff6a5a); return; }
      if (g.o) { const f = W.footprintAt(g.o.def, g.o.x, g.o.z, g.o.r); CC.tools.outline(f, 0xff6a5a); return; }
      if (g.tn) { const a = tunnelTile(g.tn, 1), b = tunnelTile(g.tn, g.tn.len); CC.tools.outline({ x0: Math.min(a[0], b[0]), z0: Math.min(a[1], b[1]), x1: Math.max(a[0], b[0]) + 1, z1: Math.max(a[1], b[1]) + 1 }, 0xff6a5a); return; }
      CC.tools.outline({ x0: hit.x, z0: hit.z, x1: hit.x + 1, z1: hit.z + 1 }, 0xff6a5a);
    },
    clear() { showLine(null); CC.tools.outline(null); },
  };

  /* ---------- build menu tabs ---------- */
  const lockedBy = id => id && !CC.research.has(id) ? 'Needs research' : '';
  /* Build-menu tiles for a fence type (by index): the one-drag enclosure, and single sections. exhibits.js lists the special ones. */
  W.penItem = i => { const f = W.FENCES[i]; return { tool: { kind: 'pen', type: i }, name: W.penName(i), desc: f.desc, icon: `<img src="${CC.thumb('pen:' + f.id, () => penThumb(f.id))}" alt="">`, sub: 'Drag a box', locked: lockedBy(f.research) }; };
  W.fenceItem = i => { const f = W.FENCES[i]; return { tool: { kind: 'fence', type: i }, name: f.name, desc: f.desc, icon: `<img src="${CC.thumb('fence:' + f.id, () => fenceThumb(f.id))}" alt="">`, sub: CC.fmtMoney(f.cost), locked: lockedBy(f.research) }; };
  const ordinary = () => W.FENCES.map((f, i) => i).filter(i => !W.FENCES[i].exhibit);   // tank glass and aviary netting live in the Special exhibits tab
  CC.ui.addBuildTab({ id: 'paths', name: 'Paths', order: 10, items: () => [
    { tool: { kind: 'path', type: 1 }, name: 'Dirt path', icon: `<img src="${W.pathSwatches[1]}" alt="">`, sub: CC.fmtMoney(8) },
    { tool: { kind: 'path', type: 2 }, name: 'Paved path', icon: `<img src="${W.pathSwatches[2]}" alt="">`, sub: CC.fmtMoney(16) },
  ] });
  CC.ui.addBuildTab({ id: 'fences', name: 'Fences', order: 20, items: () => [
    ...ordinary().map(i => W.penItem(i)),
    ...ordinary().map(i => W.fenceItem(i)),
    { tool: { kind: 'gate' }, name: 'Gate', icon: `<img src="${CC.thumb('fence:gate', () => fenceThumb('gate'))}" alt="">`, sub: CC.fmtMoney(W.GATE_COST) },
  ] });
  /* Any tab of placeable objects: CC.ui.addBuildTab({ ..., items: W.objectItems(def => def.tab === 'scenery') }) */
  W.objectItems = filter => () => Object.values(W.DEFS).filter(filter).map(d => ({
    tool: { kind: 'place', id: d.id }, name: d.name, desc: d.desc, sub: CC.fmtMoney(d.cost), locked: lockedBy(d.research),
    icon: `<img src="${CC.thumb('obj:' + d.id, () => d.model({ def: d, s: d.state || {}, r: 0, u: 0, thumb: true }))}" alt="">`,
  }));
  CC.ui.addBuildTab({ id: 'scenery', name: 'Plants', order: 30, items: W.objectItems(d => d.tab === 'scenery') });
  function penThumb(id) {
    const g = new THREE.Group();
    for (let i = 0; i < 2; i++) for (const [x, z, r] of [[i - .5, -1, 0], [i - .5, 1, 0], [-1, i - .5, 1], [1, i - .5, 1]]) { const m = fencePiece(id); m.position.set(x, 0, z); m.rotation.y = r * Math.PI / 2; g.add(m); }
    return g;
  }
  function fenceThumb(id) { const g = new THREE.Group(); for (let i = -1; i <= 1; i++) { const m = fencePiece(id); m.position.x = i; g.add(m); } return g; }

  /* ---------- scenery: plants and rocks (foliage tags tell animals which biome they suit) ---------- */
  const geoCache = {};
  const lpMesh = (key, build) => new THREE.Mesh(geoCache[key] || (geoCache[key] = LP().merge(build(LP().part))), CC.lowpoly.mat);
  const C = (r, h, s = 6) => new THREE.CylinderGeometry(r, r * 1.2, h, s), Co = (r, h, s = 6) => new THREE.ConeGeometry(r, h, s), Ic = r => new THREE.IcosahedronGeometry(r, 0), Bx = (w, h, d) => new THREE.BoxGeometry(w, h, d), Do = (r) => new THREE.DodecahedronGeometry(r, 0);
  const PLANTS = [
    ['acacia', 'Acacia tree', 60, ['foliage', 'savanna'], p => [p(C(.1, 1.4, 5), '#7a5532', 0, .7), p(C(1.2, .3, 7), '#7c962e', 0, 1.5), p(C(.8, .25, 7), '#8aa636', .3, 1.75)]],
    ['baobab', 'Baobab tree', 90, ['foliage', 'savanna'], p => [p(C(.35, 1.8, 7), '#9a7a5a', 0, .9), p(Ic(.6), '#6f8a2e', 0, 2.1, 0, 1.4, .6, 1.4)]],
    ['oak', 'Oak tree', 60, ['foliage', 'meadow'], p => [p(C(.15, 1, 5), '#6b4a2a', 0, .5), p(Ic(.95), '#4c8a2c', 0, 1.6, 0, 1, .85, 1), p(Ic(.6), '#5a9a34', .5, 1.4)]],
    ['pine', 'Pine tree', 50, ['foliage', 'alpine', 'tundra'], p => [p(C(.12, .7, 5), '#6b4a2a', 0, .35), p(Co(.9, 1.5), '#2f6b2a', 0, 1.2), p(Co(.62, 1.1), '#3a7d30', 0, 1.95)]],
    ['palm', 'Palm tree', 70, ['foliage', 'jungle', 'swamp'], p => [p(C(.1, 2.2, 5), '#8a6a42', .15, 1.1), ...[0, 1, 2, 3, 4].map(i => p(Bx(1.3, .06, .3), '#3f8f2f', .15 + Math.cos(i * 1.26) * .55, 2.15, Math.sin(i * 1.26) * .55))]],
    ['bamboo', 'Bamboo clump', 40, ['foliage', 'jungle', 'alpine'], p => [-.2, 0, .2].flatMap((x, i) => [p(C(.05, 1.8 + i * .3, 5), '#8fb84a', x, .9 + i * .15, (i % 2) * .15), p(Bx(.4, .04, .12), '#5f9a2a', x + .15, 1.4 + i * .3, (i % 2) * .15)])],
    ['bush', 'Bush', 20, ['foliage', 'meadow', 'savanna', 'jungle'], p => [p(Ic(.45), '#4f8a2c', 0, .35, 0, 1.2, .8, 1), p(Ic(.3), '#5f9a34', .3, .3, .1)]],
    ['tallgrass', 'Tall grass', 10, ['foliage', 'savanna', 'swamp', 'meadow'], p => [-.25, 0, .25].flatMap((x, i) => [p(Co(.08, .7, 4), '#c4b05a', x, .35, (i - 1) * .15), p(Co(.07, .55, 4), '#a8a04a', x + .1, .27, (i - 1) * -.2)])],
    ['cactus', 'Cactus', 30, ['foliage', 'desert'], p => [p(C(.18, 1.4, 6), '#4f8a3a', 0, .7), p(C(.1, .5, 6), '#4f8a3a', .3, .9), p(C(.1, .4, 6), '#4f8a3a', -.28, .7)]],
    ['fern', 'Fern', 15, ['foliage', 'jungle', 'swamp'], p => [0, 1, 2, 3, 4].map(i => p(Bx(.7, .05, .2), '#3c8a3a', Math.cos(i * 1.26) * .25, .25, Math.sin(i * 1.26) * .25))],
    ['deadtree', 'Dead tree', 25, ['foliage', 'volcanic', 'swamp', 'desert'], p => [p(C(.12, 1.6, 5), '#5a4a3a', 0, .8), p(Bx(.7, .08, .08), '#5a4a3a', .3, 1.2), p(Bx(.08, .5, .08), '#5a4a3a', -.2, 1.5)]],
    ['icepine', 'Snowy pine', 60, ['foliage', 'tundra', 'alpine'], p => [p(C(.12, .7, 5), '#6b4a2a', 0, .35), p(Co(.9, 1.5), '#e8f0f6', 0, 1.2), p(Co(.62, 1.1), '#2f6b2a', 0, 1.95)]],
    ['flowers', 'Flower bed', 15, ['decor'], p => [p(Bx(.9, .12, .9), '#6b4a2a', 0, .06), ...[0, 1, 2, 3, 4, 5].map(i => p(Ic(.1), ['#e8481c', '#f4c430', '#d45ab0'][i % 3], -.3 + (i % 3) * .3, .2, i < 3 ? -.2 : .2))]],
    ['boulder', 'Boulder', 40, ['rock'], p => [p(Do(.55), '#8e8b85', 0, .4, 0, 1, .8, 1)]],
    ['rocks', 'Small rocks', 15, ['rock'], p => [p(Do(.25), '#8e8b85', -.2, .15), p(Do(.18), '#7d7a74', .2, .12, .15), p(Do(.15), '#a09d97', .05, .1, -.25)]],
    ['crystal', 'Crystal cluster', 80, ['rock', 'crystal'], p => [p(Co(.18, .9, 5), '#9ad8ff', 0, .45), p(Co(.12, .6, 5), '#c49aff', .2, .3, .1), p(Co(.1, .5, 5), '#9ad8ff', -.18, .25, -.1)]],
  ];
  for (const [id, name, cost, tags, build] of PLANTS)
    W.defineObject({ id, name, cost, tags, cat: 'scenery', tab: 'scenery', drag: true, rotatable: false, desc: tags.includes('foliage') ? 'Animals from the right biome love it.' : tags.includes('rock') ? 'Rocks to climb and hide behind.' : 'Pretty. Guests like a well-decorated park.', model: () => lpMesh(id, build) });

  /* ---------- system hooks ---------- */
  CC.systems.push({
    name: 'world',
    init(p) {
      p.world = { path: null, fences: [], objs: [], next: 1, names: {} };
      path.fill(0); for (let z = N - 8; z < N; z++) for (const x of [N / 2 - 1, N / 2]) path[z * N + x] = 2;   // entrance path
      p.world.path = CC.b64.enc(path);
    },
    load(p) {
      const w = p.world; w.names = w.names || {};
      path.set(CC.b64.dec(w.path)); fences.clear(); objs.clear(); occ.fill(0); pathObj.fill(0);
      for (const [d, x, z, t, hp, gate, broken] of w.fences) if (W.FENCES[t]) fences.set(ekey(d, x, z), { t, hp, gate: !!gate, broken: !!broken });
      for (const s of w.objs) { const def = W.DEFS[s.t]; if (!def) continue; const o = { u: s.u, t: s.t, x: s.x, z: s.z, r: s.r || 0, s: s.s || {}, def }; objs.set(o.u, o); occupy(o, true); }
      for (const o of objs.values()) placeMesh(o);
      tunnels.length = 0;
      for (const s of Array.isArray(w.tunnels) ? w.tunnels : []) {
        if (!s || !(s.len >= 1 && s.len <= N) || Math.abs(s.dx | 0) + Math.abs(s.dz | 0) !== 1 || tunnels.some(o => o.id === s.id)) continue;
        tunnels.push({ id: s.id, x: s.x | 0, z: s.z | 0, dx: s.dx | 0, dz: s.dz | 0, len: s.len | 0, fee: CC.clamp(+s.fee || 0, 0, W.TUNNEL.maxFee), c: +s.c || 0 });
      }
      pathDirty = fenceDirty = encDirty = true; computeEnclosures();
    },
    save(p) {
      p.world.path = CC.b64.enc(path);
      p.world.fences = [...fences].map(([k, f]) => { const e = ekeyDecode(k); return [e.d, e.x, e.z, f.t, Math.round(f.hp), f.gate ? 1 : 0, f.broken ? 1 : 0]; });
      p.world.objs = [...objs.values()].map(o => ({ u: o.u, t: o.t, x: o.x, z: o.z, r: o.r, s: o.s }));
      p.world.tunnels = tunnels.map(t => ({ id: t.id, x: t.x, z: t.z, dx: t.dx, dz: t.dz, len: t.len, fee: t.fee, c: t.c }));
    },
    unload() {
      for (const o of objs.values()) if (o.mesh) CC.scene.remove(o.mesh);
      objs.clear(); fences.clear(); path.fill(0); occ.fill(0); pathObj.fill(0); W.selectables.length = 0; tunnels.length = 0; tunnelDirty = false;
      W.enclosures = []; W.encById = new Map(); region.fill(-1);
      pathDirty = fenceDirty = true; rebuildPaths(); rebuildFences(); setGhost(null); showLine(null);
    },
    frame(dt) {
      if (pathDirty) rebuildPaths();
      if (fenceDirty) rebuildFences();
      encTimer -= dt; if (encDirty && encTimer <= 0) { encTimer = .25; computeEnclosures(); }
      if (tunnelDirty && !encDirty) refreshTunnels();
    },
    day() {
      let up = 0; for (const o of objs.values()) up += o.def.upkeep || 0;
      up += tunnels.length * W.TUNNEL.upkeep;
      if (up) CC.econ.charge(up, 'upkeep');
    },
  });
})();
