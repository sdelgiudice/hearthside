'use strict';
/* ============ Build tools ============
   A tool is { kind, ... }. Built-in terrain kinds:
     paint  { type }      paint ground type on the brush area
     raise / lower        move the brush area's corners up or down one level
     level                flatten to the height where the stroke started
     stamp  { biome }     lay a natural biome mix in a 5×5 patch
   Other modules register more kinds in CC.tools.kinds (see docs/API.md):
     CC.tools.kinds.fence = { label(t), costText(t), status, brush, rotatable, down(hit,t,s), move(hit,t,s), up(hit,t,s), hover(hit,t), clear(), tick(dt,t,s) }
   One stroke = finger/mouse down → moves → up. */
(function () {
  const { N, STEP } = CC, T = CC.terrain;
  const tools = CC.tools = { cur: null, size: 1, rot: 0, stroke: null, kinds: {} };
  const custom = () => tools.cur && tools.kinds[tools.cur.kind];

  /* ---------- brush area ---------- */
  function area(hit) {
    const s = tools.cur && tools.cur.kind === 'stamp' ? 5 : tools.size;
    const x0 = CC.clamp(hit.x - ((s - 1) >> 1), 0, N - s), z0 = CC.clamp(hit.z - ((s - 1) >> 1), 0, N - s);
    return { x0, z0, x1: x0 + s, z1: z0 + s };   // tiles x0..x1-1; corners x0..x1
  }
  tools.area = area;

  /* ---------- terrain actions ---------- */
  function paintArea(a, typeFor) {
    const ch = [];
    for (let z = a.z0; z < a.z1; z++) for (let x = a.x0; x < a.x1; x++) {
      if (tools.stroke.done.has(z * N + x)) continue; tools.stroke.done.add(z * N + x);
      if (CC.zones && CC.zones.locked(x, z)) continue;
      const ty = typeFor(x, z); if (ty != null && T.type(x, z) !== ty) ch.push([x, z, ty]);
    }
    if (!ch.length || !CC.econ.spend(ch.length * CC.COST.paint, 'construction')) return;
    for (const [x, z, ty] of ch) { const k = z * N + x; if (!tools.stroke.oldT.has(k)) tools.stroke.oldT.set(k, T.type(x, z)); T.setType(x, z, ty); }
    tools.stroke.cost += ch.length * CC.COST.paint;
    CC.world && CC.world.terrainChanged();
  }
  function landArea(a, targetFor) {
    const ch = [];
    for (let z = a.z0; z <= a.z1; z++) for (let x = a.x0; x <= a.x1; x++) {
      if (T.border(x, z) || tools.stroke.done.has(z * (N + 1) + x)) continue; tools.stroke.done.add(z * (N + 1) + x);
      if (CC.world && CC.world.cornerLocked(x, z)) continue;           // under a building
      if (CC.zones && (CC.zones.locked(x, z) || CC.zones.locked(x - 1, z - 1))) continue;   // land that isn't unlocked yet
      const v = CC.clamp(targetFor(T.H(x, z)), CC.MINL, CC.MAXL); if (v !== T.H(x, z)) ch.push([x, z, v]);
    }
    if (!ch.length || !CC.econ.spend(ch.length * CC.COST.land, 'construction')) return;
    for (const [x, z, v] of ch) { const k = z * (N + 1) + x; if (!tools.stroke.oldH.has(k)) tools.stroke.oldH.set(k, T.H(x, z)); T.setH(x, z, v); }
    tools.stroke.cost += ch.length * CC.COST.land;
    CC.world && CC.world.terrainChanged();
  }
  function smoothOne(x, z, nv) {
    if (T.border(x, z) || (CC.world && CC.world.cornerLocked(x, z))) return;
    if (CC.zones && (CC.zones.locked(x, z) || CC.zones.locked(x - 1, z - 1))) return;
    if (!CC.econ.spend(CC.COST.land, 'construction', true)) return;
    const k = z * (N + 1) + x; if (!tools.stroke.oldH.has(k)) tools.stroke.oldH.set(k, T.H(x, z));
    T.setH(x, z, nv); tools.stroke.cost += CC.COST.land; CC.world && CC.world.terrainChanged();
  }
  function stampArea(a, biome) {
    const cx = (a.x0 + a.x1) / 2, cz = (a.z0 + a.z1) / 2, seed = tools.stroke.seed;
    paintArea(a, (x, z) => {
      if (Math.hypot(x + .5 - cx, z + .5 - cz) > 2.9) return null;           // round-ish patch
      let k = (CC.hash(x >> 1, z >> 1, seed) * .6 + CC.hash(x, z, seed + 1) * .4), acc = 0;   // clumpy mix
      for (const [id, w] of biome.mix) { acc += w; if (k <= acc) return CC.T[id]; }
      return CC.T[biome.mix[0][0]];
    });
  }
  function apply(hit) {
    const t = tools.cur, a = area(hit);
    if (t.kind === 'paint') paintArea(a, () => t.type);
    else if (t.kind === 'raise') landArea(a, v => v + 1);
    else if (t.kind === 'lower') landArea(a, v => v - 1);
    else if (t.kind === 'level') landArea(a, () => tools.stroke.level);
    else if (t.kind === 'smooth') {   // pull each corner toward the average of its neighbours
      const avg = new Map();
      for (let z = a.z0; z <= a.z1; z++) for (let x = a.x0; x <= a.x1; x++) { let s = 0, n = 0; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, zz = z + dz; if (xx < 0 || zz < 0 || xx > N || zz > N) continue; s += T.H(xx, zz); n++; } avg.set(z * (N + 1) + x, s / n); }
      for (let z = a.z0; z <= a.z1; z++) for (let x = a.x0; x <= a.x1; x++) { const k = z * (N + 1) + x, cur = T.H(x, z), want = avg.get(k), nv = cur + Math.sign(want - cur) * (Math.abs(want - cur) >= .5 ? 1 : 0); if (nv !== cur) smoothOne(x, z, nv); }
    }
    else if (t.kind === 'stamp') stampArea(a, t.biome);
  }

  /* ---------- stroke lifecycle (called by input.js) ---------- */
  tools.down = hit => {
    if (!tools.cur || !hit) return;
    if (CC.zones && CC.zones.locked(hit.x, hit.z)) { CC.ui.toast(CC.zones.why ? CC.zones.why(hit.x, hit.z) : "This land isn't yours yet.", 'bad'); CC.sfx('error'); return; }
    const lv = Math.round((T.H(hit.x, hit.z) + T.H(hit.x + 1, hit.z) + T.H(hit.x + 1, hit.z + 1) + T.H(hit.x, hit.z + 1)) / 4);
    tools.stroke = { done: new Set(), level: lv, seed: Math.random() * 1e6 | 0, last: null, start: hit, hit, oldT: new Map(), oldH: new Map(), cost: 0, sm: new Map(), smK: 0 };
    const k = custom();
    if (k) { k.down && k.down(hit, tools.cur, tools.stroke); tools.hover(hit); return; }
    tools.move(hit);
  };
  tools.move = hit => {
    tools.hover(hit);
    if (!tools.stroke || !hit) return;
    if (CC.zones && CC.zones.locked(hit.x, hit.z)) return;
    const k = custom();
    if (k) { tools.stroke.hit = hit; k.move && k.move(hit, tools.cur, tools.stroke); return; }
    const key = hit.x + ',' + hit.z; if (key === tools.stroke.last) return; tools.stroke.last = key;
    tools.stroke.hit = hit; tools.stroke.hold = 0;
    apply(hit);
  };
  /* Holding still with raise/lower keeps going, a level every 0.35 s (like the classics). */
  tools.tick = dt => {
    const s = tools.stroke, t = tools.cur, k = custom();
    if (k) { k.tick && k.tick(dt, t, s); return; }
    if (!s || !s.hit || !t || (t.kind !== 'raise' && t.kind !== 'lower' && t.kind !== 'smooth')) return;
    s.hold += dt; if (s.hold < .35) return;
    s.hold = 0; s.done.clear(); apply(s.hit); tools.hover(s.hit);
  };
  /* hit: where the pointer was released (may be null if it left the map) */
  tools.end = hit => {
    if (!tools.stroke) return;
    const k = custom(), s = tools.stroke; tools.stroke = null;
    if (k && k.up) k.up(hit || s.hit, tools.cur, s);
    if (!k && (s.oldT.size || s.oldH.size)) {
      const oldT = s.oldT, oldH = s.oldH, cost = s.cost;
      CC.undo.push({ label: tools.label(tools.cur), undo() { for (const [i, v] of oldT) T.setType(i % N, (i / N) | 0, v); for (const [i, v] of oldH) T.setH(i % (N + 1), (i / (N + 1)) | 0, v); CC.econ.earn(cost, 'construction'); CC.world && CC.world.terrainChanged(); } });
    }
    CC.save.soon();
  };

  /* ---------- brush outline that follows the ground ---------- */
  let outline;
  tools.build = scene => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(4 * 6 * 3 * 3), 3));
    outline = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xfff27a, depthTest: false, transparent: true }));
    outline.renderOrder = 10; outline.visible = false; scene.add(outline);
  };
  tools.outline = (a, color) => {   // draw a yellow box around tiles a = {x0,z0,x1,z1}; null hides it
    if (!outline) return;
    if (!a) { outline.visible = false; return; }
    const pts = [], y = (x, z) => T.H(x, z) * STEP + .06;
    for (let x = a.x0; x < a.x1; x++) pts.push([x, a.z0, x + 1, a.z0], [x, a.z1, x + 1, a.z1]);
    for (let z = a.z0; z < a.z1; z++) pts.push([a.x0, z, a.x0, z + 1], [a.x1, z, a.x1, z + 1]);
    const arr = outline.geometry.attributes.position.array, max = arr.length / 6; let i = 0;
    for (const [x0, z0, x1, z1] of pts.slice(0, max)) { arr[i++] = x0; arr[i++] = y(x0, z0); arr[i++] = z0; arr[i++] = x1; arr[i++] = y(x1, z1); arr[i++] = z1; }
    outline.geometry.setDrawRange(0, Math.min(pts.length, max) * 2); outline.geometry.attributes.position.needsUpdate = true; outline.geometry.computeBoundingSphere();
    outline.material.color.set(color || 0xfff27a);
    outline.visible = true;
  };
  tools.hover = hit => {
    if (hit) tools.lastHover = hit;
    const k = custom();
    if (k) { if (k.hover) k.hover(hit, tools.cur, tools.stroke); else tools.outline(hit ? area(hit) : null); return; }
    if (!tools.cur || !hit) { tools.outline(null); return; }
    tools.outline(area(hit), tools.cur.kind === 'lower' ? 0x9ad8ff : 0xfff27a);
  };

  /* ---------- choosing tools ---------- */
  tools.set = t => {
    const old = custom(); if (old && old.clear) old.clear();
    if (tools.stroke) tools.stroke = null;
    tools.cur = t; tools.outline(null);
    T.grid.visible = !!t;
    CC.ui.toolChanged();
    const k = custom();
    CC.main.status(!t ? null : k ? (k.status || 'building') : (t.kind === 'paint' || t.kind === 'stamp' ? 'landscaping' : 'shaping the land'));
  };
  tools.setSize = s => { tools.size = s; CC.ui.toolChanged(); };
  tools.rotate = () => { tools.rot = (tools.rot + 1) & 3; const k = custom(); if (k && k.hover && tools.lastHover) k.hover(tools.lastHover, tools.cur, tools.stroke); };
  tools.usesBrush = t => !!t && (tools.kinds[t.kind] ? !!tools.kinds[t.kind].brush : t.kind !== 'stamp');
  tools.rotatable = t => !!t && !!tools.kinds[t.kind] && !!(typeof tools.kinds[t.kind].rotatable === 'function' ? tools.kinds[t.kind].rotatable(t) : tools.kinds[t.kind].rotatable);
  tools.label = t => !t ? '' : tools.kinds[t.kind] ? tools.kinds[t.kind].label(t) :
    t.kind === 'paint' ? CC.TYPES[t.type].name :
    t.kind === 'stamp' ? t.biome.name + ' stamp' :
    { raise: 'Raise land', lower: 'Lower land', level: 'Level land', smooth: 'Smooth land' }[t.kind];
  tools.costText = t => !t ? '' : tools.kinds[t.kind] ? (tools.kinds[t.kind].costText ? tools.kinds[t.kind].costText(t) : '') :
    t.kind === 'paint' || t.kind === 'stamp' ? CC.fmtMoney(CC.COST.paint) + ' a tile' : CC.fmtMoney(CC.COST.land) + ' a corner';
  /* Same tool? (used to highlight the active button) */
  tools.same = (a, b) => !!a && !!b && a.kind === b.kind && a.type === b.type && a.biome === b.biome && a.id === b.id && a.sp === b.sp && a.role === b.role;
})();
