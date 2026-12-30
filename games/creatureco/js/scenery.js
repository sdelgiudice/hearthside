'use strict';
/* ============ Scenery outside the park ============
   Countryside around the map: grass, trees, the road in, the perimeter fence and the entrance gate.
   Purely decorative; built once. */
(function () {
  const { N, STEP } = CC, Y = CC.BASE * STEP, GATE_X0 = N / 2 - 3, GATE_X1 = N / 2 + 3;
  const S = CC.scenery = {};

  /* Low-poly helpers: colored, flat-shaded, merged geometry. */
  function part(geo, color, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
    const g = geo.toNonIndexed(); g.scale(sx, sy, sz); g.translate(x, y, z);
    const c = new THREE.Color(color), n = g.attributes.position.count, arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const j = 1 - Math.random() * .08; arr[i * 3] = c.r * j; arr[i * 3 + 1] = c.g * j; arr[i * 3 + 2] = c.b * j; }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3)); g.deleteAttribute('uv');
    return g;
  }
  function merge(parts) {
    let n = 0; for (const p of parts) n += p.attributes.position.count;
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3); let o = 0;
    for (const p of parts) { pos.set(p.attributes.position.array, o * 3); col.set(p.attributes.color.array, o * 3); o += p.attributes.position.count; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals(); return g;
  }
  CC.lowpoly = { part, merge, mat: new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), foundation: new THREE.MeshLambertMaterial({ color: 0x9a8f7e, flatShading: true }) };

  const TREES = [
    () => merge([part(new THREE.CylinderGeometry(.12, .16, .7, 5), '#6b4a2a', 0, .35), part(new THREE.ConeGeometry(.95, 1.5, 6), '#2f6b2a', 0, 1.25), part(new THREE.ConeGeometry(.65, 1.15, 6), '#3a7d30', 0, 2.0)]),
    () => merge([part(new THREE.CylinderGeometry(.1, .14, 1.3, 5), '#7a5532', 0, .65), part(new THREE.CylinderGeometry(1.25, .95, .38, 7), '#6f8a2e', 0, 1.45)]),
    () => merge([part(new THREE.CylinderGeometry(.13, .18, 1, 5), '#6b4a2a', 0, .5), part(new THREE.IcosahedronGeometry(.95, 0), '#4c8a2c', 0, 1.55, 0, 1, .85, 1)]),
  ];

  function tileTexture(typeIndex, repeat) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 32;
    cv.getContext('2d').drawImage(CC.terrain.atlasCanvas, (typeIndex % 4) * 32, (typeIndex / 4 | 0) * 32, 32, 32, 0, 0, 32, 32);
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]);
    t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  function flat(w, d, x, z, mat, y = Y - .002) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); return m;
  }

  function signTexture(lines, bg, fg) {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
    const draw = () => {
      const g = cv.getContext('2d');
      g.fillStyle = bg; g.fillRect(0, 0, 256, 64); g.strokeStyle = '#2b1d0e'; g.lineWidth = 6; g.strokeRect(3, 3, 250, 58);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '34px "Lilita One", Impact, sans-serif'; g.lineWidth = 6; g.strokeText(lines, 128, 34); g.fillStyle = fg; g.fillText(lines, 128, 34);
      t.needsUpdate = true;
    };
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; draw();
    if (document.fonts) document.fonts.ready.then(draw);
    return t;
  }

  /* ---------- seasons: the countryside follows the park's season ----------
     S.seasonLook(from, to, t, snow), same meaning as CC.terrain.seasonLook (call that one first: the fields copy
     its grass). S.seasonLook(null) puts the plain look back. The fields share one small picture; tree leaves are
     recoloured in the three shared tree shapes (a few hundred corners), so nothing is rebuilt and no draw calls are added. */
  const fieldTex = [], treeLook = [];
  let fieldCanvas = null, lookKey = 'plain';
  const LEAF = {
    spring: new THREE.Color('#6fcf3a'), summer: new THREE.Color('#8a9a30'), dull: new THREE.Color('#6f7848'), snow: new THREE.Color('#eef4f8'),
    autumn: [new THREE.Color('#d9822b'), new THREE.Color('#c8502a'), new THREE.Color('#e0b030'), new THREE.Color('#a8642a')],
  };
  const leafA = new THREE.Color(), leafB = new THREE.Color();
  function leafColor(out, base, i, season, tri, ny, snow, k) {
    out.setRGB(base[i], base[i + 1], base[i + 2]);
    if (season === 0) out.lerp(LEAF.spring, .38);
    else if (season === 1) out.lerp(LEAF.summer, .22);
    else if (season === 2) out.lerp(LEAF.autumn[(CC.hash(tri, k, 5) * 4) | 0], .55 + CC.hash(tri, k, 6) * .3);
    else if (season === 3) { out.lerp(LEAF.dull, .35); if (snow > 0) out.lerp(LEAF.snow, snow * (.2 + .65 * Math.max(0, ny))); }
    return out;
  }
  S.seasonLook = (from, to, t, snow) => {
    const plain = from == null || to == null;
    t = CC.clamp(+t || 0, 0, 1); snow = CC.clamp(+snow || 0, 0, 1);
    if (from === to) t = 1;
    const key = plain ? 'plain' : from + ':' + to + ':' + Math.round(t * 48) + ':' + Math.round(snow * 20);
    if (key === lookKey) return;
    lookKey = key;
    if (fieldCanvas && CC.terrain) {
      const src = (!plain && CC.terrain.liveCanvas) || CC.terrain.atlasCanvas, gi = CC.T.grass;
      if (src) { fieldCanvas.getContext('2d').drawImage(src, (gi % 4) * 32, (gi / 4 | 0) * 32, 32, 32, 0, 0, 32, 32); for (const tx of fieldTex) tx.needsUpdate = true; }
    }
    for (let k = 0; k < treeLook.length; k++) {
      const L = treeLook[k], col = L.attr.array, base = L.base, nor = L.nor;
      for (let i = 0; i < col.length; i += 3) {
        if (plain || !L.leaf[i / 3]) { col[i] = base[i]; col[i + 1] = base[i + 1]; col[i + 2] = base[i + 2]; continue; }
        const tri = i / 9 | 0, ny = nor ? nor[i + 1] : 0;
        leafColor(leafB, base, i, to, tri, ny, snow, k);
        if (t < 1) leafB.lerp(leafColor(leafA, base, i, from, tri, ny, snow, k), 1 - t);
        col[i] = leafB.r; col[i + 1] = leafB.g; col[i + 2] = leafB.b;
      }
      L.attr.needsUpdate = true;
    }
  };

  S.build = scene => {
    const R = 170, grassMat = new THREE.MeshLambertMaterial({ map: tileTexture(CC.T.grass, [1, 1]), color: 0xb8c8a8 });
    fieldCanvas = grassMat.map.image;
    const fields = [[-R / 2, N / 2, R, N + 2 * R], [N + R / 2, N / 2, R, N + 2 * R], [N / 2, -R / 2, N, R], [N / 2, N + R / 2, N, R]];
    for (const [x, z, w, d] of fields) {
      const m = grassMat.clone(); m.map = grassMat.map.clone(); m.map.repeat.set(w / 2, d / 2); m.map.needsUpdate = true;
      fieldTex.push(m.map);
      scene.add(flat(w, d, x, z, m));
    }
    // the road in
    scene.add(flat(GATE_X1 - GATE_X0, 80, N / 2, N + 40, new THREE.MeshLambertMaterial({ map: tileTexture(CC.T.dirt, [3, 40]) }), Y + .004));

    // trees around the outside
    const r = CC.rng(11), geos = TREES.map(f => f()), counts = [0, 0, 0], spots = [];
    for (let i = 0; i < 900 && spots.length < 520; i++) {
      const x = -45 + r() * (N + 90), z = -45 + r() * (N + 90);
      if (x > -2 && x < N + 2 && z > -2 && z < N + 2) continue;            // not inside the park
      if (Math.abs(x - N / 2) < 6 && z > N) continue;                       // keep the road clear
      const k = r() < .45 ? 0 : r() < .5 ? 1 : 2; spots.push([x, z, k, .8 + r() * .7, r() * 6.3]); counts[k]++;
    }
    for (const g of geos) {   // remember each tree's own colours, and which corners are leaves (greener than they are red)
      const attr = g.attributes.color, base = new Float32Array(attr.array), leaf = new Uint8Array(attr.count);
      for (let i = 0; i < attr.count; i++) leaf[i] = base[i * 3 + 1] > base[i * 3] * 1.05 ? 1 : 0;
      treeLook.push({ attr, base, leaf, nor: g.attributes.normal ? g.attributes.normal.array : null });
    }
    const inst = geos.map((g, k) => { const m = new THREE.InstancedMesh(g, CC.lowpoly.mat, counts[k]); m.count = 0; scene.add(m); return m; });
    const o = new THREE.Object3D();
    for (const [x, z, k, s, rot] of spots) { o.position.set(x, Y, z); o.scale.setScalar(s); o.rotation.y = rot; o.updateMatrix(); inst[k].setMatrixAt(inst[k].count++, o.matrix); }

    // perimeter fence: posts and two rails, with a gap at the gate
    const wood = new THREE.MeshLambertMaterial({ color: 0x8a5a30, flatShading: true });
    const posts = [];
    for (let i = 0; i <= N; i += 2) { posts.push([i, 0], [i, N], [0, i], [N, i]); }
    const postMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(.18, 1.1, .18), wood, posts.length); postMesh.count = 0;
    for (const [x, z] of posts) { if (z === N && x > GATE_X0 && x < GATE_X1) continue; o.position.set(x, Y + .55, z); o.scale.setScalar(1); o.rotation.y = 0; o.updateMatrix(); postMesh.setMatrixAt(postMesh.count++, o.matrix); }
    scene.add(postMesh);
    const rail = (x0, z0, x1, z1) => { for (const h of [.45, .85]) { const m = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(x1 - x0) || .08, .1, Math.abs(z1 - z0) || .08), wood); m.position.set((x0 + x1) / 2, Y + h, (z0 + z1) / 2); scene.add(m); } };
    rail(0, 0, N, 0); rail(0, 0, 0, N); rail(N, 0, N, N); rail(0, N, GATE_X0, N); rail(GATE_X1, N, N, N);

    // entrance gate with the park sign
    const stone = new THREE.MeshLambertMaterial({ color: 0xb79a6a, flatShading: true });
    for (const x of [GATE_X0, GATE_X1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(.8, 3.6, .8), stone); p.position.set(x, Y + 1.8, N); scene.add(p);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(.75, .8, 4), new THREE.MeshLambertMaterial({ color: 0xd9822b, flatShading: true })); cap.position.set(x, Y + 4, N); cap.rotation.y = Math.PI / 4; scene.add(cap); }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(GATE_X1 - GATE_X0 + .8, .5, .5), wood); beam.position.set(N / 2, Y + 3.3, N); scene.add(beam);
    const front = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 1.3), new THREE.MeshLambertMaterial({ map: signTexture('CREATURE CO.', '#f4c430', '#e8481c') }));
    front.position.set(N / 2, Y + 2.55, N + .27); scene.add(front);
    S.backSign = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 1.3), new THREE.MeshLambertMaterial({ map: signTexture('Come again!', '#3f8f2f', '#fff3c4') }));
    S.backSign.position.set(N / 2, Y + 2.55, N - .27); S.backSign.rotation.y = Math.PI; scene.add(S.backSign);
  };
})();
