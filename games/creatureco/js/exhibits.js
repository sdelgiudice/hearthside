'use strict';
/* ============ Special exhibits (v3) ============
   world.js owns the fence types (tank glass, aviary netting, glass wall) and works out enc.kind / enc.theme.
   This file adds what you see and place on top of that:
     - the water and sandy floor inside aquarium tanks, and the net roof over aviaries (three meshes for the whole park)
     - seven themed centerpieces (tag 'theme:<name>') with a soft glow ring around the one that sets an enclosure's biome
     - the viewing tower (a CC.attractions entry, kind 'view')
     - the "Special exhibits" build tab (id 'exhibits')
     - v4: the underwater tunnel's glass tube, its walking figures, its CC.attractions entry ('tunnel:<id>') and its panel
   Nothing here is saved: it is all rebuilt from the world's fences, objects and tunnels (world.js saves those). */
(function () {
  const { N, STEP } = CC, T = CC.terrain, W = CC.world, LP = () => CC.lowpoly;
  const X = CC.exhibits = {};

  /* ---------- themes ---------- */
  X.THEMES = {
    volcano: { name: 'Volcano vent',   color: '#ff5a1c', loves: 'Fire creatures',              cost: 1800, desc: 'A smoking vent of warm rock. Fire creatures love it.' },
    lagoon:  { name: 'Lagoon fountain', color: '#2ad0e8', loves: 'Water creatures',             cost: 1500, desc: 'A splashing rock pool. Water creatures love it.' },
    garden:  { name: 'Giant flower',   color: '#7dff6a', loves: 'Grass creatures',             cost: 1200, desc: 'A flower as tall as a tree. Grass creatures love it.' },
    storm:   { name: 'Storm spire',    color: '#ffe23a', loves: 'Electric and sky creatures',  cost: 1800, desc: 'A crackling metal spire. Electric and sky creatures love it.' },
    glacier: { name: 'Ice arch',       color: '#bfeaff', loves: 'Ice creatures',               cost: 1500, desc: 'A frozen arch that never melts. Ice creatures love it.' },
    crystal: { name: 'Crystal heart',  color: '#c49aff', loves: 'Rock creatures',              cost: 1600, desc: 'A cluster of giant shining crystals. Rock creatures love it.' },
    grove:   { name: 'Haunted tree',   color: '#7affc8', loves: 'Ghost creatures',             cost: 1400, desc: 'A spooky old tree with a glowing wisp. Ghost creatures love it.' },
  };
  X.themeInfo = name => X.THEMES[name] || null;

  /* ---------- low-poly parts ---------- */
  const Bx = (w, h, d) => new THREE.BoxGeometry(w, h, d), Cy = (rt, rb, h, s = 7) => new THREE.CylinderGeometry(rt, rb, h, s);
  const Co = (r, h, s = 6) => new THREE.ConeGeometry(r, h, s), Ic = (r, d = 0) => new THREE.IcosahedronGeometry(r, d);
  const Do = r => new THREE.DodecahedronGeometry(r, 0), Oc = r => new THREE.OctahedronGeometry(r, 0);
  const ring = (n, r, f) => { const out = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; out.push(f(Math.cos(a) * r, Math.sin(a) * r, i, a)); } return out; };
  const geos = {};
  const lp = (key, build) => new THREE.Mesh(geos[key] || (geos[key] = LP().merge(build(LP().part).flat(3))), LP().mat);

  const BUILD = {
    volcano: p => [
      p(Cy(.34, .98, 1.5, 7), '#4a3a34', 0, .75, 0), p(Cy(.3, .36, .1, 7), '#ff7a1c', 0, 1.5, 0), p(Cy(.2, .2, .06, 6), '#ffd23a', 0, 1.54, 0),
      p(Bx(.12, 1.1, .1).rotateZ(.4), '#ff5a1c', .5, .85, .12), p(Bx(.1, .8, .1).rotateX(.42), '#ff7a1c', -.1, 1.0, .5), p(Bx(.1, .7, .1).rotateZ(-.42), '#ff5a1c', -.52, 1.0, -.2),
      p(Cy(.3, .34, .06, 6), '#ff5a1c', .72, .04, .5), p(Co(.22, .5, 5), '#3b3230', -.75, .25, .6), p(Cy(.07, .09, .05, 5), '#ff7a1c', -.75, .5, .6),
      ring(5, .92, (x, z, i) => p(Do(.16 + (i % 2) * .08), i % 2 ? '#3b3230' : '#5a4a44', x, .12, z)),
    ],
    lagoon: p => [
      p(Cy(.98, .98, .1, 10), '#8e8b85', 0, .05, 0), p(Cy(.86, .86, .1, 10), '#2ab0d8', 0, .09, 0),
      p(Do(.55), '#7d8a8e', 0, .42, 0, 1.1, .9, 1), p(Do(.34), '#93a0a4', .1, .95, -.05), p(Cy(.22, .26, .06, 7), '#7fe0f5', .1, 1.22, -.05),
      p(Bx(.08, .5, .3).rotateZ(.5), '#bfefff', .5, .75, .1), p(Bx(.3, .5, .08).rotateX(-.5), '#bfefff', 0, .7, .5),
      p(Ic(.12), '#ff8ab0', -.6, .2, .35), p(Co(.08, .3, 5), '#ff9a5a', -.5, .26, -.5), p(Co(.06, .22, 5), '#ffb86a', -.4, .22, -.6), p(Ic(.1), '#ffe9a8', .62, .18, -.4),
    ],
    garden: p => [
      p(Cy(.09, .13, 1.9, 6), '#3f8f2f', 0, .95, 0), p(Bx(.7, .06, .3).rotateZ(.5), '#4c9a34', .36, .9, 0), p(Bx(.7, .06, .3).rotateZ(-.5), '#4c9a34', -.36, 1.25, 0),
      ring(7, .42, (x, z) => p(Ic(.26), '#ff6ab0', x, 2.0, z, 1, .45, 1)), p(Ic(.26), '#f4c430', 0, 2.08, 0, 1, .7, 1),
      p(Cy(.95, .95, .06, 9), '#5c9a35', 0, .03, 0),
      ring(6, .72, (x, z, i) => [p(Cy(.02, .02, .3, 4), '#3f8f2f', x, .15, z), p(Ic(.1), ['#f4c430', '#ffffff', '#d45ab0'][i % 3], x, .34, z)]),
    ],
    storm: p => [
      p(Do(.5), '#5a6078', 0, .22, 0, 1.5, .55, 1.5), p(Cy(.07, .3, 2.7, 5), '#4a5068', 0, 1.5, 0),
      p(Cy(.3, .3, .07, 6), '#ffd23a', 0, .95, 0), p(Cy(.22, .22, .07, 6), '#ffd23a', 0, 1.6, 0), p(Cy(.15, .15, .07, 6), '#ffd23a', 0, 2.25, 0),
      p(Ic(.17), '#fff27a', 0, 2.95, 0),
      ring(3, .72, (x, z, i, a) => [p(Cy(.04, .07, .9, 4).rotateZ(-.35 * Math.cos(a)).rotateX(.35 * Math.sin(a)), '#4a5068', x, .5, z), p(Ic(.07), '#ffd23a', x * 1.2, .98, z * 1.2)]),
    ],
    glacier: p => [
      p(Bx(.46, 1.5, .5).rotateZ(-.12), '#bfe0f2', -.62, .75, 0), p(Bx(.46, 1.5, .5).rotateZ(.12), '#cfe8f6', .62, .75, 0),
      p(Bx(1.8, .42, .56), '#dff0fa', 0, 1.62, 0), p(Bx(1.1, .2, .4), '#ffffff', 0, 1.92, 0),
      ...[-.4, -.1, .15, .42].map((x, i) => p(Co(.07, .3 + (i % 2) * .2, 4).rotateX(Math.PI), '#ffffff', x, 1.28 - (i % 2) * .1, .05)),
      p(Ic(.4), '#eef3f7', -.7, .1, .6, 1, .4, 1), p(Ic(.3), '#eef3f7', .75, .08, -.6, 1, .4, 1), p(Co(.14, .6, 4), '#bfe0f2', .2, .3, -.7),
    ],
    crystal: p => [
      p(Do(.6), '#5a5470', 0, .16, 0, 1.5, .4, 1.5), p(Co(.3, 2.2, 5), '#c49aff', 0, 1.2, 0),
      p(Co(.2, 1.4, 5).rotateZ(-.5), '#9ad8ff', .42, .8, .1), p(Co(.2, 1.3, 5).rotateZ(.55), '#e09aff', -.42, .75, -.1),
      p(Co(.16, 1.1, 5).rotateX(.55), '#9ad8ff', .05, .65, .45), p(Co(.16, 1.0, 5).rotateX(-.6), '#c49aff', -.05, .6, -.45),
      ring(5, .85, (x, z, i) => p(Co(.09, .4, 4), i % 2 ? '#9ad8ff' : '#e09aff', x, .2, z)),
    ],
    grove: p => [
      p(Cy(.2, .36, 1.5, 6), '#3a3244', 0, .75, 0), p(Bx(.14, 1.0, .14).rotateZ(-.8), '#3a3244', .45, 1.65, 0), p(Bx(.12, .9, .12).rotateZ(.9), '#3a3244', -.42, 1.75, .05),
      p(Bx(.1, .6, .1).rotateZ(.5), '#463c52', .72, 2.1, 0), p(Bx(.1, .5, .1).rotateZ(-.4), '#463c52', -.72, 2.2, .05), p(Bx(.12, .8, .12).rotateX(.7), '#3a3244', 0, 1.7, .32),
      p(Bx(.08, .1, .04), '#9affc8', -.09, .95, .27), p(Bx(.08, .1, .04), '#9affc8', .09, .95, .27), p(Bx(.2, .06, .04), '#1a1620', 0, .72, .3),
      p(Bx(.3, .45, .1), '#8e8b85', -.7, .22, .5), p(Bx(.3, .36, .1).rotateZ(.2), '#7d7a74', .72, .18, .35),
      ring(4, .8, (x, z, i) => [p(Cy(.03, .04, .14, 5), '#e8e2d0', x * .8, .07, -Math.abs(z) - .1), p(Co(.09, .1, 6), i % 2 ? '#baffdd' : '#c49aff', x * .8, .18, -Math.abs(z) - .1)]),
    ],
  };
  /* The small moving piece of each centerpiece: [geometry, start position]. */
  const FX = {
    volcano: [() => Ic(.26), [0, 1.9, 0]], lagoon: [() => Co(.13, .8, 5), [.1, 1.6, -.05]], garden: [() => Bx(.1, .08, .14), [.6, 2.2, 0]],
    storm: [() => Oc(.13), [.3, 2.95, 0]], glacier: [() => Oc(.1), [0, .9, 0]], crystal: [() => Oc(.17), [0, 2.75, 0]], grove: [() => Ic(.13), [.7, 1.2, 0]],
  };
  const FXCOL = { volcano: 0xcfc8c0, lagoon: 0xdff8ff, garden: 0xf4c430, storm: 0xfff9b0, glacier: 0xffffff, crystal: 0xe6ccff, grove: 0xbaffdd };
  const fxGeo = {}, fxMat = {};
  function centerpiece(theme) {
    const g = new THREE.Group(); g.add(lp('theme_' + theme, BUILD[theme]));
    const m = new THREE.Mesh(fxGeo[theme] || (fxGeo[theme] = FX[theme][0]()), fxMat[theme] || (fxMat[theme] = new THREE.MeshBasicMaterial({ color: FXCOL[theme], transparent: true, opacity: theme === 'volcano' ? .7 : .9 })));
    m.position.fromArray(FX[theme][1]); g.add(m);
    g.userData.fx = m; g.userData.theme = theme;
    return g;
  }
  for (const id of W.THEMES) {
    const th = X.THEMES[id];
    W.defineObject({
      id: 'theme_' + id, name: th.name, desc: th.desc, hint: th.loves + ' love this.', cat: 'habitat', tab: 'exhibits', cost: th.cost, upkeep: 5, size: [2, 2],
      tags: ['theme:' + id, 'centerpiece'], theme: id, inEnclosure: 'only', blocks: false, research: 'exhibit_themes',
      model: () => centerpiece(id),
      inspect(o) {
        const e = W.enclosureAt(o.x, o.z), mine = e && e.themeObj === o;
        return { html: `<p class="small">${e ? (mine ? `This makes ${CC.ui.esc(e.name)} a <b>${CC.ui.esc(W.themeLabel(e).toLowerCase())}</b>. ${th.loves} living here are happier and draw bigger crowds.`
          : `${CC.ui.esc(e.name)} already has a centerpiece. Only the first one placed counts.`) : 'This only works inside an enclosure.'}</p>` };
      },
    });
  }

  /* ---------- viewing tower ---------- */
  const towerBuild = p => [
    ...[[-.72, -.72], [.72, -.72], [-.72, .72], [.72, .72]].map(([x, z]) => p(Bx(.13, 4.0, .13), '#7a4e28', x, 2.0, z)),
    p(Bx(.07, 2.1, .07).rotateZ(.62), '#8a5a30', 0, 1.3, -.72), p(Bx(.07, 2.1, .07).rotateZ(-.62), '#8a5a30', 0, 1.3, -.72),
    p(Bx(.07, 2.1, .07).rotateX(.62), '#8a5a30', -.72, 1.3, 0), p(Bx(.07, 2.1, .07).rotateX(-.62), '#8a5a30', .72, 1.3, 0),
    p(Bx(1.8, .14, 1.8), '#a06a38', 0, 2.65, 0),
    p(Bx(1.6, .08, .07), '#d9822b', 0, 3.2, .78), p(Bx(1.6, .08, .07), '#d9822b', 0, 3.2, -.78), p(Bx(.07, .08, 1.6), '#d9822b', .78, 3.2, 0), p(Bx(.07, .08, 1.6), '#d9822b', -.78, 3.2, 0),
    p(Co(1.45, .8, 4).rotateY(Math.PI / 4), '#e8481c', 0, 4.4, 0), p(Cy(.03, .03, .5, 4), '#6f7a82', 0, 5.0, 0), p(Bx(.34, .2, .03), '#f4c430', .18, 5.12, 0),
    ...[0, 1, 2, 3, 4, 5].map(i => p(Bx(.3, .09, .42), '#c4a064', -.75 + i * .3, .38 + i * .43, .98 - .21)),
    p(Cy(.04, .04, .5, 4), '#6f7a82', -.4, 2.95, .6), p(Bx(.26, .14, .2), '#4aa3d8', -.4, 3.25, .6),
  ];
  const seeCache = new Map();
  /* Species ids a guest up this tower gets to see (everything living within about 10 tiles). */
  X.towerSees = o => {
    const now = Date.now(), c = seeCache.get(o.u); if (c && now - c.at < 2000) return c.ids;
    const f = W.footprintAt(o.def, o.x, o.z, o.r), cx = (f.x0 + f.x1) / 2, cz = (f.z0 + f.z1) / 2, A = CC.animals; let ids = [];
    try {
      if (A && A.speciesNear) ids = (A.speciesNear(cx, cz, 10) || []).slice();
      else if (A && A.near) { const s = new Set(); for (const n of A.near(cx, cz, 10)) s.add(n.sp.id); ids = [...s]; }
    } catch (e) { console.error(e); }
    seeCache.set(o.u, { at: now, ids }); return ids;
  };
  const towerId = o => 'view:' + o.u;
  function addTower(o) {
    if (!CC.attractions) return;
    const [x, z] = W.frontTile(o);
    CC.attractions.add({ id: towerId(o), kind: 'view', name: 'Viewing tower', x, z, fee: 0, fun: .2, secs: .35, cap: 6, cat: 'rides', obj: o,
      open: () => !CC.gates || CC.gates.isOpen(), sees: () => X.towerSees(o) });
  }
  W.defineObject({
    id: 'view_tower', name: 'Viewing tower', desc: 'Guests climb up for free and see every animal nearby.', hint: 'Put it near your enclosures. Guests see everything within 10 squares.',
    cat: 'building', tab: 'exhibits', cost: 900, upkeep: 10, size: [2, 2], needsPath: true, research: 'viewing', tags: ['view', 'tower'],
    model: () => lp('view_tower', towerBuild),
    onPlace: addTower,
    onRemove(o) { if (CC.attractions) CC.attractions.remove(towerId(o)); seeCache.delete(o.u); },
    inspect(o) {
      const names = () => { const ids = X.towerSees(o).map(id => CC.SPECIES && CC.SPECIES[id] ? CC.SPECIES[id].name : id); return ids.length ? CC.ui.esc(ids.join(', ')) : 'No animals close enough yet'; };
      const visits = () => { const s = CC.guests && CC.guests.attractionStats ? CC.guests.attractionStats(towerId(o)) : null; return s ? String(s.today || 0) : '–'; };
      return { html: CC.ui.stat('From the top', names(), 'see') + CC.ui.stat('Visitors today', visits(), 'vis') + '<p class="dim small">Free for guests. It counts as seeing each animal within 10 squares.</p>',
        update(root) { CC.ui.live(root, 'see', names()); CC.ui.live(root, 'vis', visits()); } };
    },
  });

  /* ---------- overlays: tank water and floor, aviary roofs, theme glow ---------- */
  let waterMesh, floorMesh, roofMesh, glowMesh, anim = [], clock = 0;
  const mats = {};
  function netTexture() {
    const cv = document.createElement('canvas'); cv.width = cv.height = 32; const g = cv.getContext('2d');
    g.clearRect(0, 0, 32, 32); g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 1;
    for (let i = 0; i <= 32; i += 8) { g.beginPath(); g.moveTo(i + .5, 0); g.lineTo(i + .5, 32); g.stroke(); g.beginPath(); g.moveTo(0, i + .5); g.lineTo(32, i + .5); g.stroke(); }
    g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(0, 0, 32, 32);
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  function getMats() {
    if (mats.water) return mats;
    mats.water = new THREE.MeshLambertMaterial({ color: 0x3aa8e0, transparent: true, opacity: .46, depthWrite: false, side: THREE.DoubleSide });
    mats.floor = new THREE.MeshLambertMaterial({ color: 0xe2cc8e, transparent: true, opacity: .6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    mats.roof = new THREE.MeshLambertMaterial({ map: netTexture(), transparent: true, opacity: .8, depthWrite: false, side: THREE.DoubleSide });
    mats.glow = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: .6, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    return mats;
  }
  const cornerH = (x, z) => T.H(x, z) * STEP;
  /* The water level inside a tank: just under the top of the glass at the tank's lowest corner, so it never spills. */
  X.waterY = e => {
    if (!e || e.kind !== 'tank') return null;
    let mn = Infinity; for (const i of e.tiles) { const x = i % N, z = (i / N) | 0; mn = Math.min(mn, cornerH(x, z), cornerH(x + 1, z), cornerH(x, z + 1), cornerH(x + 1, z + 1)); }
    return mn + 1.85;
  };
  /* One mesh of tile quads for many enclosures. yAt(e, cx, cz) gives the height of each corner. */
  function quadMesh(old, encs, yAt, mat, withUv, order) {
    if (old) { CC.scene.remove(old); old.geometry.dispose(); }
    let n = 0; for (const e of encs) n += e.tiles.length; if (!n) return null;
    const pos = new Float32Array(n * 18), uv = withUv ? new Float32Array(n * 12) : null; let p = 0, u = 0;
    for (const e of encs) for (const i of e.tiles) {
      const x = i % N, z = (i / N) | 0, c = [[x, z], [x + 1, z], [x + 1, z + 1], [x, z + 1]];
      for (const k of [0, 3, 2, 0, 2, 1]) { pos[p++] = c[k][0]; pos[p++] = yAt(e, c[k][0], c[k][1]); pos[p++] = c[k][1]; if (uv) { uv[u++] = c[k][0] - x; uv[u++] = c[k][1] - z; } }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); if (uv) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.renderOrder = order; CC.scene.add(m); return m;
  }
  function glowRings(old, encs) {
    if (old) { CC.scene.remove(old); old.geometry.dispose(); }
    const list = encs.filter(e => e.theme && e.themeObj && e.themeObj.mesh && X.THEMES[e.theme]); if (!list.length) return null;
    const SEG = 20, R0 = 1.15, R1 = 2.7, pos = new Float32Array(list.length * SEG * 18), col = new Float32Array(list.length * SEG * 18), c = new THREE.Color(); let p = 0;
    const y = (x, z) => T.heightAt(CC.clamp(x, 0, N), CC.clamp(z, 0, N)) + .07;
    for (const e of list) {
      const cx = e.themeObj.mesh.position.x, cz = e.themeObj.mesh.position.z; c.set(X.THEMES[e.theme].color);
      for (let s = 0; s < SEG; s++) {
        const a0 = s / SEG * Math.PI * 2, a1 = (s + 1) / SEG * Math.PI * 2;
        const v = [[cx + Math.cos(a0) * R0, cz + Math.sin(a0) * R0, 1], [cx + Math.cos(a1) * R0, cz + Math.sin(a1) * R0, 1], [cx + Math.cos(a1) * R1, cz + Math.sin(a1) * R1, 0], [cx + Math.cos(a0) * R1, cz + Math.sin(a0) * R1, 0]];
        for (const k of [0, 3, 2, 0, 2, 1]) { pos[p] = v[k][0]; pos[p + 1] = y(v[k][0], v[k][1]); pos[p + 2] = v[k][1]; col[p] = c.r * v[k][2]; col[p + 1] = c.g * v[k][2]; col[p + 2] = c.b * v[k][2]; p += 3; }
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = new THREE.Mesh(g, getMats().glow); m.renderOrder = 2; CC.scene.add(m); return m;
  }
  /* Rebuild everything drawn on top of enclosures. Runs whenever enclosures are recomputed. */
  X.rebuild = () => {
    if (!CC.scene) return;
    const M = getMats(), encs = W.enclosures || [], tanks = encs.filter(e => e.kind === 'tank'), avs = encs.filter(e => e.kind === 'aviary');
    const roofH = (W.FENCES.find(f => f.exhibit === 'aviary') || { h: 3.2 }).h - .04;
    for (const e of encs) e.waterY = X.waterY(e);
    floorMesh = quadMesh(floorMesh, tanks, (e, x, z) => cornerH(x, z) + .04, M.floor, false, 1);
    waterMesh = quadMesh(waterMesh, tanks, e => e.waterY, M.water, false, 4);
    roofMesh = quadMesh(roofMesh, avs, (e, x, z) => cornerH(x, z) + roofH, M.roof, true, 4);
    glowMesh = glowRings(glowMesh, encs);
    X.syncTunnels();
    anim = []; for (const o of W.objects()) if (o.def.theme && o.mesh && o.mesh.children[0] && o.mesh.children[0].userData.fx) anim.push(o.mesh.children[0].userData);
  };
  function clearOverlays() {
    for (const m of [waterMesh, floorMesh, roofMesh, glowMesh]) if (m) { CC.scene.remove(m); m.geometry.dispose(); }
    waterMesh = floorMesh = roofMesh = glowMesh = null; anim = [];
  }
  function animate(dt) {
    clock += dt; const t = clock;
    if (waterMesh) waterMesh.position.y = Math.sin(t * 1.3) * .015;
    if (glowMesh) mats.glow.opacity = .5 + Math.sin(t * 1.6) * .15;
    for (let i = 0; i < anim.length; i++) {
      const d = anim[i], m = d.fx, k = t + i * 1.7;
      switch (d.theme) {
        case 'volcano': { const u = (k * .35) % 1; m.position.y = 1.7 + u * 1.5; m.position.x = Math.sin(k * .9) * .12 * u; m.scale.setScalar(.5 + u * 1.1 - Math.max(0, u - .8) * 6); break; }   // a puff rises, swells, then vanishes
        case 'lagoon': m.scale.y = .8 + Math.sin(k * 5) * .22; m.position.y = 1.25 + m.scale.y * .4; break;
        case 'garden': m.position.set(Math.cos(k * 1.4) * .65, 2.2 + Math.sin(k * 3.1) * .12, Math.sin(k * 1.4) * .65); break;
        case 'storm': { m.position.set(Math.cos(k * .7) * .32, 2.95 + Math.sin(k * 1.1) * .1, Math.sin(k * .7) * .32); m.rotation.y = k * 2; m.scale.setScalar(.8 + (Math.sin(k * 9) > .7 ? .7 : 0)); break; }   // a slow spark that flickers now and then
        case 'glacier': m.position.y = .85 + Math.sin(k * 1.2) * .15; m.rotation.y = k * 1.5; break;
        case 'crystal': m.position.y = 2.75 + Math.sin(k * 1.1) * .12; m.rotation.y = k * .8; break;
        case 'grove': m.position.set(Math.cos(k * .6) * .75, 1.2 + Math.sin(k * 1.7) * .3, Math.sin(k * .6) * .75); break;
      }
    }
  }

  /* ---------- underwater tunnels (v4) ----------
     world.js owns the tunnel records (W.tunnels(), saved in park.world.tunnels) and tells us about changes through the
     `tunnels` hook. Here: one group per tunnel (frame + glass tube + up to four walking figures while guests are inside),
     the attraction entry and the tap-to-inspect panel. */
  const tun = new Map();          // tunnel id → { t, key, g, L, figs: [{ root, m }], a }
  const tunGeo = {}, tunSees = new Map();
  let tunGlass = null;
  const tunnelId = t => 'tunnel:' + t.id;
  X.tunnelId = tunnelId;
  /* Species ids living in the tank this tunnel runs through. */
  X.tunnelSees = t => {
    const now = Date.now(), c = tunSees.get(t.id); if (c && now - c.at < 2000 && now >= c.at) return c.ids;
    const ids = [];
    try { const A = CC.animals; if (A && A.list) for (const a of A.list()) if (a.home === t.enc && !a.escaped && !ids.includes(a.sp)) ids.push(a.sp); } catch (e) { console.error(e); }
    tunSees.set(t.id, { at: now, ids }); return ids;
  };
  /* What guests think a walk through is worth: a couple of dollars, more with more kinds of animals in the tank. */
  X.tunnelFair = t => Math.round(2 + Math.min(6, X.tunnelSees(t).length) * .5);
  X.tunnelStats = t => {
    let s = null; try { s = CC.guests && CC.guests.attractionStats ? CC.guests.attractionStats(tunnelId(t)) : null; } catch (e) {}
    const a = CC.attractions ? CC.attractions.get(tunnelId(t)) : null;
    return { today: s ? s.today || 0 : 0, total: s ? s.total || 0 : 0, income: s ? s.income || 0 : 0, busy: a ? a.busy || 0 : 0 };
  };
  function tunnelGeo(len) {
    if (tunGeo[len]) return tunGeo[len];
    const p = LP().part, L = len + .6, h = len / 2, parts = [
      p(Bx(.86, .08, L), '#d8c9a0', 0, .04, 0), p(Bx(.07, .16, L), '#3d5a6a', .46, .08, 0), p(Bx(.07, .16, L), '#3d5a6a', -.46, .08, 0),
    ];
    for (let i = 0; i <= len; i++) { const end = i === 0 || i === len; parts.push(p(new THREE.TorusGeometry(end ? .67 : .63, end ? .09 : .035, 4, 10), '#3d5a6a', 0, .5, -h + i)); }
    for (const s of [-1, 1]) parts.push(p(Bx(.8, .22, .1), '#d9822b', 0, 1.36, s * (h + .22)), p(Bx(.26, .1, .12), '#9ad8ff', 0, 1.36, s * (h + .23)));
    const frame = LP().merge(parts);
    const glass = new THREE.CylinderGeometry(.62, .62, L, 8, 1, true).rotateX(Math.PI / 2).translate(0, .5, 0);
    return tunGeo[len] = { frame, glass };
  }
  /* A stretch of tunnel as a model (also the build-menu picture). */
  function tunnelModel(len) {
    if (!tunGlass) tunGlass = new THREE.MeshLambertMaterial({ color: 0xd4f3ff, transparent: true, opacity: .3, depthWrite: false, side: THREE.DoubleSide });
    const G = tunnelGeo(len), g = new THREE.Group();
    g.add(new THREE.Mesh(G.frame, LP().mat));
    const gl = new THREE.Mesh(G.glass, tunGlass); gl.renderOrder = 5; g.add(gl);
    return g;
  }
  function tunnelFloorY(t) {
    let mx = -Infinity; for (const [x, z] of W.tunnelTiles(t)) mx = Math.max(mx, T.heightAt(x + .5, z + .5));
    const wy = X.waterY(W.encById.get(t.enc)); if (wy != null) mx = Math.min(mx, wy - 1.3);
    return mx;
  }
  function dropTunnelMesh(r) {
    for (const f of r.figs) { try { f.m && f.m.dispose && f.m.dispose(); } catch (e) {} }
    r.figs = []; if (r.g) { CC.scene.remove(r.g); r.g = null; }
  }
  function figure(seed) {
    let m = null;
    try { if (CC.models && CC.models.human) m = CC.models.human({ role: 'guest', seed, kid: seed % 3 === 0 }); } catch (e) { console.error(e); }
    const root = new THREE.Group();
    if (m && m.root) root.add(m.root); else { m = null; root.add(lp('tunnel_fig', p => [p(Bx(.22, .5, .16), '#e8481c', 0, .45, 0), p(Ic(.12), '#e8b890', 0, .82, 0)])); }
    return { root, m };
  }
  /* Bring meshes and attraction entries in line with the world's tunnels. Cheap when nothing changed. */
  X.syncTunnels = () => {
    const list = W.tunnels ? W.tunnels() : [], live = new Set();
    for (const t of list) {
      live.add(t.id);
      let r = tun.get(t.id); if (!r) tun.set(t.id, r = { t, key: '', g: null, L: 1, figs: [] });
      r.t = t;
      if (CC.scene) {
        const y = tunnelFloorY(t), key = [t.x, t.z, t.dx, t.dz, t.len, y.toFixed(2)].join(',');
        if (key !== r.key || !r.g) {
          dropTunnelMesh(r); r.key = key; r.L = t.len;
          const g = tunnelModel(t.len);
          g.position.set(t.x + .5 + t.dx * (t.len + 1) / 2, y, t.z + .5 + t.dz * (t.len + 1) / 2);
          g.rotation.y = Math.atan2(t.dx, t.dz);
          CC.scene.add(g); r.g = g;
        }
      }
      if (CC.attractions) {
        const id = tunnelId(t); let a = CC.attractions.get(id);
        if (!a || a.tunnel !== t) a = CC.attractions.add({ id, kind: 'view', name: 'Underwater tunnel', cat: 'rides', fun: .3, secs: .3, cap: 8, tunnel: t, busy: a ? a.busy || 0 : 0,
          open: () => !!t.ok && (!CC.gates || CC.gates.isOpen()), sees: () => X.tunnelSees(t) });
        a.x = t.ax == null ? t.x : t.ax; a.z = t.az == null ? t.z : t.az; a.fee = t.fee || 0; a.fair = X.tunnelFair(t); a.enc = t.enc;
      }
    }
    for (const [id, r] of tun) if (!live.has(id)) { dropTunnelMesh(r); tun.delete(id); tunSees.delete(id); if (CC.attractions) CC.attractions.remove('tunnel:' + id); }
  };
  function clearTunnels() { for (const r of tun.values()) dropTunnelMesh(r); tun.clear(); tunSees.clear(); }
  let tunT = 0, tunFairT = 0;
  function animateTunnels(dt) {
    if (!tun.size) return;
    tunT += dt; tunFairT -= dt; const fair = tunFairT <= 0; if (fair) tunFairT = 3;
    for (const r of tun.values()) {
      const a = CC.attractions ? CC.attractions.get(tunnelId(r.t)) : null, n = a ? Math.min(4, a.busy || 0) : 0;
      if (a && fair) a.fair = X.tunnelFair(r.t);   // more kinds of animals in the tank: worth a little more
      if (!r.g) continue;
      if (!n && !r.figs.length) continue;
      while (r.figs.length < n) { const f = figure(r.t.id * 7 + r.figs.length * 3 + 1); r.g.add(f.root); r.figs.push(f); }
      const span = Math.max(.2, r.L - .5);
      for (let i = 0; i < r.figs.length; i++) {
        const f = r.figs[i], on = i < n; f.root.visible = on; if (!on) continue;
        const u = (tunT * .9 / span + i * .53) % 2, back = u > 1, k = back ? 2 - u : u;   // there and back again
        f.root.position.set(i % 2 ? .17 : -.17, .09, -span / 2 + k * span);
        f.root.rotation.y = back ? Math.PI : 0;
        if (f.m) f.m.anim('walk', tunT + i, 1);
      }
    }
  }
  CC.inspectors = CC.inspectors || {};
  CC.inspectors.tunnel = t => {
    if (!W.tunnels || !W.tunnels().includes(t)) return null;
    const U = CC.ui, K = W.TUNNEL, e = W.encById.get(t.enc), a = () => CC.attractions ? CC.attractions.get(tunnelId(t)) : null;
    const feeText = () => t.fee ? CC.fmtMoney(t.fee) : 'Free';
    const feel = () => {
      let f = ''; try { const at = a(); if (at && CC.guests && CC.guests.attractionFeel) f = CC.guests.attractionFeel(at, t.fee || 0) || ''; } catch (err) {}
      if (!t.fee) f = "great, it's free"; else if (!f) { const r = t.fee / Math.max(.5, X.tunnelFair(t)); f = r <= .8 ? 'a bargain' : r <= 1.2 ? 'fair' : r <= 1.6 ? 'a bit high' : 'too high'; }
      return `<span class="${/bargain|fair|free|fine|good/.test(f) ? 'pos' : 'negv'}">${U.esc(f)}</span>`;
    };
    const nowText = () => { const s = X.tunnelStats(t); return !t.ok ? 'No path reaches it' : CC.gates && !CC.gates.isOpen() ? 'The zoo is closed' : s.busy ? `${s.busy} walking through` : 'Waiting for guests'; };
    const seeText = () => { const n = X.tunnelSees(t).map(id => CC.SPECIES && CC.SPECIES[id] ? CC.SPECIES[id].name : id); return n.length ? U.esc(n.slice(0, 6).join(', ') + (n.length > 6 ? ` and ${n.length - 6} more` : '')) : 'Nothing lives in this tank yet'; };
    const setFee = d => { W.setTunnelFee(t, (t.fee || 0) + d); CC.sfx('click'); U.refreshPanel(); };
    const back = Math.round((t.c || 0) * .5), s0 = X.tunnelStats(t);
    return {
      title: 'Underwater tunnel', sub: e ? 'Through ' + e.name : 'A glass walkway through the water',
      html: (t.ok ? '' : '<p><b>Guests can\'t get in.</b> Lay a path up to one end of the tunnel.</p>') +
        U.stat('Fee', feeText(), 'tf') + U.stat('Guests think this fee is', feel(), 'tl') +
        `<p class="dim small">About ${CC.fmtMoney(X.tunnelFair(t))} is fair. More kinds of animals in the tank make it worth more.</p>` +
        U.stat('Right now', nowText(), 'tn') + U.stat('Visitors today', String(s0.today), 'tt') + U.stat('Income today', CC.fmtMoney(s0.income), 'ti') +
        U.stat('Visitors so far', String(s0.total), 'ta') + U.stat('Guests can see', seeText(), 'ts') + U.stat('Upkeep', CC.fmtMoney(K.upkeep) + ' a day') +
        '<p class="dim small">Everyone living in this tank draws a bigger crowd while the tunnel is open.</p>',
      actions: [
        { label: 'Fee − $1', fn: () => setFee(-1) }, { label: 'Fee + $1', fn: () => setFee(1) },
        e ? { label: 'See the tank', fn: () => U.inspect('enclosure', e) } : null,
        { label: back ? `Remove (+${CC.fmtMoney(back)})` : 'Remove', fn: () => { W.removeTunnel(t); CC.sfx('bulldoze'); U.closePanel(); CC.save.soon(); } },
      ].filter(Boolean),
      update(root) {
        const s = X.tunnelStats(t);
        U.live(root, 'tf', feeText()); U.live(root, 'tl', feel()); U.live(root, 'tn', nowText());
        U.live(root, 'tt', String(s.today)); U.live(root, 'ti', CC.fmtMoney(s.income)); U.live(root, 'ta', String(s.total)); U.live(root, 'ts', seeText());
      },
    };
  };

  /* ---------- enclosure panel: say what kind of exhibit this is ---------- */
  const baseInspect = CC.inspectors && CC.inspectors.enclosure;
  if (baseInspect) CC.inspectors.enclosure = e => {
    const r = baseInspect(e); if (!r || !e) return r;
    try {
      const have = (String(r.title || '') + ' ' + String(r.sub || '')).toLowerCase();
      const add = [W.kindLabel(e), W.themeLabel(e)].filter(l => l && !have.includes(l.toLowerCase())).join(' · ');
      if (add) r.sub = add + (r.sub ? ' · ' + r.sub : '');
    } catch (err) { console.error(err); }
    return r;
  };

  /* ---------- build tab ---------- */
  const tank = W.fenceIndex('tank'), aviary = W.fenceIndex('aviary');
  const objItems = W.objectItems(d => d.tab === 'exhibits');
  CC.ui.addBuildTab({ id: 'exhibits', name: 'Special exhibits', order: 25, items: () => {
    const objs = objItems(), tower = objs.filter(i => i.tool.id === 'view_tower'), themes = objs.filter(i => i.tool.id !== 'view_tower');
    const tunnel = W.tunnelItem ? [W.tunnelItem(`<img src="${CC.thumb('tunnel', () => tunnelModel(3))}" alt="">`)] : [];
    return [W.penItem(tank), W.penItem(aviary), ...tunnel, ...themes, ...tower, W.fenceItem(tank), W.fenceItem(aviary)];
  } });

  /* ---------- system hooks ---------- */
  CC.systems.push({
    name: 'exhibits',
    load() { seeCache.clear(); for (const o of W.objectsOfType('view_tower')) addTower(o); X.rebuild(); },
    unload() { clearOverlays(); clearTunnels(); seeCache.clear(); },
    enclosures() { X.rebuild(); },
    tunnels() { X.syncTunnels(); },
    frame(dt) { animate(dt); animateTunnels(dt); },
  });
})();
