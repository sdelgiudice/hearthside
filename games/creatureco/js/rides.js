'use strict';
/* ============ Rides: jeep safari, monorail, skyride ============
   The player places stations (stops) one after another. Stations of the same ride link up, in the order placed,
   into a line of 2 to 6. The route is drawn automatically: jeeps follow the ground, the monorail and the skyride
   go over everything. Vehicles are for looks; guests.js makes guests walk up, pay and ride (see CC.attractions).

   Owns park.rides = { v: 1, next, join: { kind: lineId | 0 }, lines: [{ id, k, st: [object uids in order],
                       fare, today, total, incToday, inc }] }
   Station objects themselves are saved by world.js (ids ride_jeep, ride_mono, ride_sky). Upkeep is the objects'
   `upkeep`, which world.js bills every morning through CC.econ.charge(x, 'upkeep'). */
(function () {
  const N = CC.N, W = CC.world, T = CC.terrain, S = CC.state;
  const R = CC.rides = {};
  const MAX_STOPS = 6, MAX_VEHICLES = 12, STOP_WAIT = 2.5;

  const KINDS = R.KINDS = {
    jeep: { id: 'jeep', obj: 'ride_jeep', name: 'Jeep safari', stop: 'Jeep safari stop', research: 'rides_jeep',
      cost: 1800, upkeep: 50, fair: 6, fun: .3, secs: .5, cap: 6, h: 0, step: .5, speed: 2.4, lane: .28, see: 5, every: 14, flat: false,
      desc: 'Place two or more stops by a path. Jeeps drive guests between them, right past the animals.' },
    mono: { id: 'mono', obj: 'ride_mono', name: 'Monorail', stop: 'Monorail station', research: 'rides_monorail',
      cost: 3000, upkeep: 80, fair: 8, fun: .32, secs: .45, cap: 10, h: 2.6, step: 1, speed: 3.4, lane: 0, see: 6, every: 22, pylon: 3, flat: false,
      desc: 'Place two or more stations by a path. A little train glides over the zoo on a raised track.' },
    sky: { id: 'sky', obj: 'ride_sky', name: 'Skyride', stop: 'Skyride tower', research: 'rides_sky',
      cost: 2400, upkeep: 65, fair: 7, fun: .35, secs: .6, cap: 6, h: 5, step: 1, speed: 1.7, lane: .48, see: 8, every: 9, pylon: 6, flat: true,
      desc: 'Place two or more towers by a path. Gondolas float high above the enclosures.' },
  };
  const KIND_OF = {}; for (const k in KINDS) KIND_OF[KINDS[k].obj] = KINDS[k];

  /* ---------- geometry (all cached, vertex-coloured, one mesh each) ---------- */
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const geos = {};
  const geo = (key, build) => geos[key] || (geos[key] = CC.lowpoly.merge(build(CC.lowpoly.part)));
  const mesh = (key, build) => new THREE.Mesh(geo(key, build), CC.lowpoly.mat);

  const STATION = {
    jeep: p => [
      p(B(1.9, .06, .9), '#c9a86a', 0, .03),
      p(B(.5, .8, .4), '#d9822b', -.65, .4, -.2), p(B(.7, .1, .6), '#3f8f2f', -.65, .86, -.2), p(B(.3, .2, .05), '#fff3c4', -.65, .55, .01),
      p(B(.08, 1.5, .08), '#7a4e28', .85, .75, .38), p(B(.08, 1.5, .08), '#7a4e28', .85, .75, -.38), p(B(.08, .35, .9), '#f4c430', .85, 1.4, 0),
      p(B(.05, 1.8, .05), '#7a4e28', -.9, .9, .38), p(B(.32, .2, .03), '#e8481c', -.73, 1.68, .38),
    ],
    mono: p => {
      const H = KINDS.mono.h, out = [p(B(1.9, .15, .9), '#b5afa2', 0, H - .35), p(B(2, .1, 1), '#e8481c', 0, H + 1.25), p(B(.9, .25, .06), '#f4c430', 0, H + 1.05, .48)];
      for (const x of [-.85, .85]) for (const z of [-.38, .38]) out.push(p(B(.14, H - .4, .14), '#6f7a82', x, (H - .4) / 2, z), p(B(.07, 1.6, .07), '#6f7a82', x * 1.05, H + .45, z * 1.1));
      for (let i = 0; i < 6; i++) { const h = (i + 1) * (H - .42) / 6; out.push(p(B(.3, h, .14), '#9a9488', -.75 + i * .3, h / 2, .43)); }
      return out;
    },
    sky: p => {
      const H = KINDS.sky.h, out = [p(B(1.9, .14, .9), '#b5afa2', 0, H - 1.4), p(B(2, .12, 1), '#3a78c9', 0, H + .45), p(B(.4, H - 1.45, .3), '#9aa3ab', 0, (H - 1.45) / 2, -.3),
        p(new THREE.CylinderGeometry(.45, .45, .1, 8), '#3a3d42', 0, H + .22, 0), p(B(.9, .25, .06), '#f4c430', 0, H + .2, .5)];
      for (const x of [-.8, .8]) for (const z of [-.38, .38]) out.push(p(B(.16, H - 1.4, .16), '#c94f3a', x, (H - 1.4) / 2, z), p(B(.08, 1.85, .08), '#c94f3a', x * 1.1, H - .48, z * 1.1));
      for (const y of [1.3, 2.6]) for (const z of [-.38, .38]) out.push(p(B(1.7, .1, .1), '#c94f3a', 0, y, z));
      return out;
    },
  };
  const VEHICLE = {
    jeep: p => {
      const out = [p(B(.62, .22, 1.15), '#4f7a34', 0, .33), p(B(.58, .14, .35), '#5a8a3a', 0, .5, .38), p(B(.66, .08, .08), '#3a3d42', 0, .28, .6),
        p(B(.66, .05, .75), '#e8c070', 0, .97, -.2), p(B(.56, .25, .06), '#8a5a30', 0, .56, -.54), p(B(.1, .1, .04), '#fff3c4', -.2, .42, .59), p(B(.1, .1, .04), '#fff3c4', .2, .42, .59)];
      for (const x of [-.34, .34]) for (const z of [-.38, .38]) out.push(p(B(.14, .3, .3), '#2b2b2b', x, .17, z));
      for (const x of [-.28, .28]) for (const z of [-.52, .12]) out.push(p(B(.04, .52, .04), '#3a3d42', x, .7, z));
      return out;
    },
    mono: p => {
      const out = [];
      for (const zc of [-.8, .8]) {
        out.push(p(B(.56, .3, 1.45), '#f4f1e6', 0, .33, zc), p(B(.58, .08, 1.45), '#e8481c', 0, .24, zc), p(B(.5, .22, 1.3), '#6f7a82', 0, .07, zc), p(B(.56, .06, 1.45), '#e8481c', 0, .9, zc));
        for (const x of [-.25, .25]) for (const z of [-.68, .68]) out.push(p(B(.05, .42, .05), '#3a3d42', x, .68, zc + z));
        out.push(p(B(.5, .26, .2), '#f4f1e6', 0, .38, zc + Math.sign(zc) * .8));
      }
      return out;
    },
    sky: p => {
      const out = [p(B(.16, .1, .3), '#3a3d42', 0, -.02), p(B(.05, .6, .05), '#3a3d42', 0, -.3), p(B(.62, .06, .62), '#f4c430', 0, -.6), p(B(.56, .3, .56), '#e8481c', 0, -1.08)];
      for (const x of [-.25, .25]) for (const z of [-.25, .25]) out.push(p(B(.04, .44, .04), '#3a3d42', x, -.82, z));
      return out;
    },
  };
  const SEATS = {   // little rider figures: [x, y (seat height), z, shirt colour]
    jeep: [[-.15, .5, -.08, '#e8481c'], [.15, .5, -.08, '#3a78c9'], [0, .5, -.38, '#f4c430']],
    mono: [[-.13, .5, -.9, '#3a78c9'], [.13, .5, -.6, '#e8481c'], [-.13, .5, .7, '#f4c430'], [.13, .5, 1, '#5fb83a']],
    sky: [[-.13, -.92, 0, '#3a78c9'], [.13, -.92, 0, '#f4c430']],
  };
  const riderParts = seats => p => seats.flatMap(([x, y, z, c]) => [p(B(.16, .24, .12), c, x, y + .12, z), p(new THREE.IcosahedronGeometry(.085, 0), '#e8b890', x, y + .32, z)]);

  /* A box stretched from a to b (used for tracks, beams and cables). */
  const helper = new THREE.Object3D();
  function span(parts, w, h, ax, ay, az, bx, by, bz, color) {
    const len = Math.hypot(bx - ax, by - ay, bz - az); if (len < 1e-4) return;
    const g = B(w, h, len + .03);
    helper.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2); helper.lookAt(bx, by, bz); helper.updateMatrix();
    g.applyMatrix4(helper.matrix); parts.push(CC.lowpoly.part(g, color));
  }

  /* ---------- lines ---------- */
  let D = null;                          // park.rides while a park is open
  const rts = new Map();                 // line id → runtime { mesh, veh: [], px, py, pz, cum, n, L, stops, dirty, seen, seenAt, busy }
  const ents = new Map();                // station uid → its CC.attractions entry
  const rt = line => { let r = rts.get(line.id); if (!r) { r = { mesh: null, veh: [], n: 0, L: 0, stops: [], sig: '', dirty: true, seen: null, seenAt: 0, busy: 0 }; rts.set(line.id, r); } return r; };
  const kindOf = line => KINDS[line.k];
  const lineOf = u => { if (!D) return null; if (u && typeof u === 'object') u = u.u; return D.lines.find(l => l.st.includes(u)) || null; };
  const lineName = line => { const same = D.lines.filter(l => l.k === line.k), i = same.indexOf(line); return kindOf(line).name + (i > 0 ? ' ' + (i + 1) : ''); };
  const stations = line => line.st.map(u => W.object(u)).filter(o => o && o.mesh);
  const isOpen = line => !!D && line.st.length >= 2;
  const word = (line, n) => line.k === 'jeep' ? (n === 1 ? 'stop' : 'stops') : line.k === 'mono' ? (n === 1 ? 'station' : 'stations') : (n === 1 ? 'tower' : 'towers');

  function newLine(k) {
    const line = { id: D.next++, k, st: [], fare: KINDS[k].fair, today: 0, total: 0, incToday: 0, inc: 0 };
    D.lines.push(line); return line;
  }
  /* Which line a newly placed station joins: the one the player picked, else the newest line with room. */
  function lineFor(k) {
    const j = D.join[k];
    if (j === 0) return null;
    let line = j ? D.lines.find(l => l.id === j && l.k === k) : null;
    if (!line) { for (let i = D.lines.length - 1; i >= 0; i--) if (D.lines[i].k === k) { line = D.lines[i]; break; } }
    return line && line.st.length < MAX_STOPS ? line : null;
  }

  /* ---------- route: sampled points along the line ---------- */
  const groundAt = (x, z) => T.heightAt(CC.clamp(x, .01, N - .01), CC.clamp(z, .01, N - .01));
  function clearRoute(r) {
    if (r.mesh) { if (CC.scene) CC.scene.remove(r.mesh); r.mesh.geometry.dispose(); r.mesh = null; }
    r.n = 0; r.L = 0; r.stops = [];
  }
  function setVehicles(r, K, want) {
    while (r.veh.length > want) { const v = r.veh.pop(); if (v.g.parent) v.g.parent.remove(v.g); }
    while (r.veh.length < want) {
      const g = new THREE.Group(), riders = mesh('riders:' + K.id, riderParts(SEATS[K.id]));
      g.add(mesh('veh:' + K.id, VEHICLE[K.id])); g.add(riders); riders.visible = false;
      if (CC.scene) CC.scene.add(g);
      r.veh.push({ g, riders, s: 0, next: 0, wait: 0 });
    }
    // keep vehicles where they are when the route was only redrawn; spread them out again when it really changed
    const sig = r.veh.length + ':' + r.stops.length + ':' + Math.round(r.L), keep = sig === r.sig; r.sig = sig;
    r.veh.forEach((v, i) => {
      if (keep) v.s = Math.min(v.s, Math.max(0, r.L * 2 - .01)); else { v.s = r.L * 2 * i / Math.max(1, r.veh.length); v.wait = 0; }
      v.next = 0;
      for (let k = 0; k < r.stops.length; k++) if (r.stops[k] > v.s + 1e-3) { v.next = k; break; }
      pose(r, v, K);
    });
  }
  function rebuild(line) {
    const r = rt(line), K = kindOf(line); r.dirty = false; r.seen = null;
    clearRoute(r);
    const sts = stations(line);
    if (sts.length < 2 || !CC.scene) { setVehicles(r, K, 0); return; }
    const xs = [], ys = [], zs = [], at = [];
    for (let i = 0; i < sts.length - 1; i++) {
      const a = sts[i].mesh.position, b = sts[i + 1].mesh.position, n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / K.step));
      at.push(xs.length);
      for (let j = 0; j < n; j++) { const t = j / n; xs.push(a.x + (b.x - a.x) * t); zs.push(a.z + (b.z - a.z) * t); ys.push(a.y + (b.y - a.y) * t); }
    }
    const e = sts[sts.length - 1].mesh.position; at.push(xs.length); xs.push(e.x); zs.push(e.z); ys.push(e.y);
    const n = xs.length;
    for (let i = 0; i < n; i++) {
      const g = groundAt(xs[i], zs[i]);
      ys[i] = K.h ? Math.max(ys[i], g) + K.h : Math.max(g, CC.WATER_Y) + .05;
    }
    if (K.h) for (let pass = 0; pass < 3; pass++) for (let i = 1; i < n - 1; i++) ys[i] = Math.max(ys[i], (ys[i - 1] + ys[i + 1]) / 2);   // ease over hills
    r.px = Float32Array.from(xs); r.py = Float32Array.from(ys); r.pz = Float32Array.from(zs); r.cum = new Float32Array(n); r.n = n;
    for (let i = 1; i < n; i++) r.cum[i] = r.cum[i - 1] + Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1], zs[i] - zs[i - 1]);
    r.L = r.cum[n - 1];
    r.stops = at.map(i => r.cum[i]);
    for (let i = at.length - 2; i >= 1; i--) r.stops.push(2 * r.L - r.cum[at[i]]);

    const parts = [], P = CC.lowpoly.part, nearStop = i => at.some(s => Math.abs(s - i) < 2);
    for (let i = 0; i < n - 1; i++) {
      const ax = xs[i], ay = ys[i], az = zs[i], bx = xs[i + 1], by = ys[i + 1], bz = zs[i + 1];
      const hl = Math.hypot(bx - ax, bz - az) || 1, rx = -(bz - az) / hl, rz = (bx - ax) / hl;   // points to the right of travel
      if (K.id === 'jeep') span(parts, .95, .05, ax, ay - .02, az, bx, by - .02, bz, '#b08f55');
      else if (K.id === 'mono') span(parts, .22, .26, ax, ay, az, bx, by, bz, '#e8e2d0');
      else for (const s of [-1, 1]) span(parts, .05, .05, ax + rx * K.lane * s, ay, az + rz * K.lane * s, bx + rx * K.lane * s, by, bz + rz * K.lane * s, '#3a3d42');
      if (K.pylon && i > 0 && i % K.pylon === 0 && !nearStop(i)) {
        const g = groundAt(ax, az), h = ay - g;
        if (K.id === 'mono') { parts.push(P(B(.2, h, .2), '#9aa3ab', ax, g + h / 2, az), P(B(.5, .12, .5), '#6f7a82', ax, g + .06, az)); }
        else { parts.push(P(B(.26, h + .3, .26), '#c94f3a', ax, g + (h + .3) / 2, az)); span(parts, .12, .12, ax - rx * .62, ay + .1, az - rz * .62, ax + rx * .62, ay + .1, az + rz * .62, '#c94f3a'); }
      }
    }
    r.mesh = new THREE.Mesh(CC.lowpoly.merge(parts), CC.lowpoly.mat); CC.scene.add(r.mesh);

    let others = 0; for (const [id, o] of rts) if (id !== line.id) others += o.veh.length;
    const want = CC.clamp(Math.floor(r.L / K.every) + 1, 1, 3);
    setVehicles(r, K, Math.max(1, Math.min(want, MAX_VEHICLES - others)));
  }

  /* Point at distance d along the route → out (a Vector3). */
  const P0 = new THREE.Vector3(), P1 = new THREE.Vector3();
  function sample(r, d, out) {
    const c = r.cum, n = r.n; let lo = 0, hi = n - 1;
    if (d <= 0) return out.set(r.px[0], r.py[0], r.pz[0]);
    if (d >= r.L) return out.set(r.px[hi], r.py[hi], r.pz[hi]);
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m] <= d) lo = m; else hi = m; }
    const t = (d - c[lo]) / ((c[hi] - c[lo]) || 1);
    return out.set(r.px[lo] + (r.px[hi] - r.px[lo]) * t, r.py[lo] + (r.py[hi] - r.py[lo]) * t, r.pz[lo] + (r.pz[hi] - r.pz[lo]) * t);
  }
  /* Vehicles go out along the line and come back the same way (on the other lane when the ride has two). */
  function pose(r, v, K) {
    if (r.n < 2) return;
    const L = r.L, fwd = v.s < L, d = fwd ? v.s : 2 * L - v.s, look = fwd ? .6 : -.6;
    sample(r, d, P0);
    let dx, dy, dz;
    if (d + look < 0 || d + look > L) { sample(r, d - look, P1); dx = P0.x - P1.x; dy = P0.y - P1.y; dz = P0.z - P1.z; }
    else { sample(r, d + look, P1); dx = P1.x - P0.x; dy = P1.y - P0.y; dz = P1.z - P0.z; }
    const hl = Math.hypot(dx, dz); if (hl < 1e-4) return;
    const ox = -dz / hl * K.lane, oz = dx / hl * K.lane;
    v.g.position.set(P0.x + ox, P0.y, P0.z + oz);
    v.g.lookAt(P0.x + ox + dx, P0.y + (K.flat ? 0 : dy), P0.z + oz + dz);
  }

  /* ---------- what riders get to see ---------- */
  function near(x, z, r, set) {
    const A = CC.animals; if (!A) return;
    try {
      if (A.speciesNear) { for (const id of A.speciesNear(x, z, r) || []) set.add(id); return; }
      if (A.list) for (const a of A.list()) if (a && !a.escaped && a.home != null && Math.hypot(a.x - x, a.z - z) <= r + 2) set.add(a.sp);
    } catch (e) {}
  }
  function seen(line) {
    const r = rt(line), now = performance.now();
    if (r.seen && now - r.seenAt < 4000) return r.seen;
    const set = new Set(), K = kindOf(line);
    if (r.n >= 2) { const st = Math.max(1, Math.round(3 / K.step)); for (let i = 0; i < r.n; i += st) near(r.px[i], r.pz[i], K.see, set); near(r.px[r.n - 1], r.pz[r.n - 1], K.see, set); }
    else for (const o of stations(line)) near(o.mesh.position.x, o.mesh.position.z, K.see, set);
    r.seen = [...set]; r.seenAt = now; return r.seen;
  }
  /* A route past more kinds of animals is worth a higher fare. */
  const ownFair = line => kindOf(line).fair + Math.min(6, seen(line).length) * .5;
  /* guests.js decides what guests will really pay; ask it when it can tell us, so the panel matches how guests act. */
  function fairFare(line) {
    try { const a = ents.get(line.st[0]); if (a && CC.guests && CC.guests.attractionFair) { const f = +CC.guests.attractionFair(a); if (f > 0) return f; } } catch (e) {}
    return ownFair(line);
  }
  function fareFeel(line) {
    try { const a = ents.get(line.st[0]); if (a && CC.guests && CC.guests.attractionFeel) { const f = CC.guests.attractionFeel(a, line.fare || 0); if (f) return f; } } catch (e) {}
    return feel((line.fare || 0) / Math.max(.5, fairFare(line)));
  }

  /* ---------- attractions (one per station; guests.js sends guests) ---------- */
  function board(line, a) { line.today = (line.today || 0) + 1; line.total = (line.total || 0) + 1; line.incToday = (line.incToday || 0) + (a.fee || 0); line.inc = (line.inc || 0) + (a.fee || 0); }
  function syncEntry(o, line) {
    if (!CC.attractions) return;
    const K = kindOf(line), f = W.frontTile(o);
    let a = ents.get(o.u);
    if (!a) {
      a = { id: 'ride:' + o.u, kind: 'ride', cat: 'rides', busy: 0, obj: o.u, onLeave: null };
      a.onBoard = () => { const l = lineOf(o.u); if (l) board(l, a); };
      a.open = () => { const l = lineOf(o.u); return !!l && isOpen(l); };
      a.sees = () => { const l = lineOf(o.u); return l ? seen(l) : []; };
      ents.set(o.u, a);
    }
    a.name = lineName(line); a.ride = K.id; a.line = line.id; a.x = f[0]; a.z = f[1];
    a.fee = line.fare; a.fair = ownFair(line); a.fun = K.fun; a.secs = K.secs; a.cap = K.cap;
    if (CC.attractions.get(a.id) !== a) CC.attractions.add(a);
  }
  function dropEntry(u) { ents.delete(u); if (CC.attractions) CC.attractions.remove('ride:' + u); }

  function hintText(line) { return `Place a second ${word(line, 1)} to finish the line.`; }
  function relink(line) {
    rebuild(line);
    for (const o of stations(line)) syncEntry(o, line);
    if (!CC.alerts) return;
    const first = stations(line)[0];
    if (line.st.length === 1 && first) CC.alerts.set('ride:' + line.id, { text: `${lineName(line)}: ${hintText(line).toLowerCase()}`, kind: 'info', focus: { x: first.x, z: first.z }, open: () => CC.ui.inspect('object', first) });
    else CC.alerts.clear('ride:' + line.id);
  }
  function dropLine(line) {
    const r = rts.get(line.id);
    if (r) { clearRoute(r); setVehicles(r, kindOf(line), 0); rts.delete(line.id); }
    const i = D.lines.indexOf(line); if (i >= 0) D.lines.splice(i, 1);
    if (D.join[line.k] === line.id) delete D.join[line.k];
    if (CC.alerts) CC.alerts.clear('ride:' + line.id);
  }

  function onPlace(o) {
    if (!D || lineOf(o.u)) return;
    const K = KIND_OF[o.t]; let line = lineFor(K.id), full = false;
    if (!line) { full = D.join[K.id] !== 0 && D.lines.some(l => l.k === K.id && l.st.length >= MAX_STOPS); line = newLine(K.id); }
    D.join[K.id] = line.id;
    line.st.push(o.u); relink(line);
    const n = line.st.length;
    if (n === 1) CC.ui.toast(full ? `That line is full, so this starts a new one. ${hintText(line)}` : hintText(line));
    else if (n === 2) { CC.ui.toast(`${lineName(line)} is ready! Guests can ride it now.`, 'good'); if (CC.fx) CC.fx.float('Line open!', o.x + .5, o.z + .5, 'good'); }
    else CC.ui.toast(n >= MAX_STOPS ? `${lineName(line)} now has ${n} ${word(line, n)}. That is the most a line can have.` : `${lineName(line)} now has ${n} ${word(line, n)}.`);
    if (CC.ui.refreshTray) CC.ui.refreshTray();
  }
  function onRemove(o) {
    dropEntry(o.u);
    if (!D) return;
    const line = lineOf(o.u); if (!line) return;
    line.st.splice(line.st.indexOf(o.u), 1);
    if (!line.st.length) dropLine(line); else relink(line);
  }

  /* ---------- station panel ---------- */
  const feel = ratio => ratio <= .8 ? 'a bargain' : ratio <= 1.2 ? 'fair' : ratio <= 1.6 ? 'too high' : 'way too high';
  function stats(line) {
    const out = { today: line.today || 0, total: line.total || 0, income: line.incToday || 0, incomeAll: line.inc || 0, busy: 0 };
    let gt = 0, ga = 0, gi = 0, got = false;
    for (const u of line.st) {
      const a = ents.get(u); if (a) out.busy += a.busy || 0;
      try { const s = CC.guests && CC.guests.attractionStats && CC.guests.attractionStats('ride:' + u); if (s) { got = true; gt += s.today || 0; ga += s.total || 0; gi += s.income || 0; } } catch (e) {}
    }
    if (got) { out.today = Math.max(out.today, gt); out.total = Math.max(out.total, ga); out.income = Math.max(out.income, gi); }
    return out;
  }
  function setFare(line, d) {
    line.fare = CC.clamp((line.fare || 0) + d, 0, 60);
    for (const u of line.st) { const a = ents.get(u); if (a) a.fee = line.fare; }
    CC.ui.refreshPanel(); CC.save.soon();
  }
  function inspect(o) {
    const line = lineOf(o.u), K = KIND_OF[o.t], U = CC.ui;
    if (!line) return { html: '<p class="dim small">This one is not linked to a line yet.</p>' };
    const n = line.st.length, open = isOpen(line), r = rt(line);
    const fareText = () => line.fare ? CC.fmtMoney(line.fare) : 'Free';
    const feelText = () => { const f = fareFeel(line); return `<span class="${f === 'a bargain' || f === 'fair' ? 'pos' : 'negv'}">${f}</span>`; };
    const nowText = () => { const b = stats(line).busy; return !open ? 'Not running yet' : b ? `${b} riding` : 'Waiting for riders'; };
    const seeText = () => { const ids = seen(line), names = ids.map(id => (CC.SPECIES && CC.SPECIES[id] ? CC.SPECIES[id].name : id)); return names.length ? U.esc(names.slice(0, 6).join(', ') + (names.length > 6 ? ` and ${names.length - 6} more` : '')) : 'Nothing yet'; };
    const html =
      (open ? `<p><b>Running:</b> ${n} ${word(line, n)}, ${r.veh.length} ${K.id === 'jeep' ? (r.veh.length === 1 ? 'jeep' : 'jeeps') : K.id === 'mono' ? (r.veh.length === 1 ? 'train' : 'trains') : (r.veh.length === 1 ? 'gondola' : 'gondolas')}.</p>`
            : `<p><b>${hintText(line)}</b></p>`) +
      U.stat('Fare', fareText(), 'rf') +
      U.stat('Guests think this fare is', feelText(), 'rl') +
      `<p class="dim small">About ${CC.fmtMoney(Math.round(fairFare(line)))} is fair. The more kinds of animals riders pass, the more they will pay.</p>` +
      U.stat('Right now', nowText(), 'rn') +
      U.stat('Riders today', String(stats(line).today), 'rt') +
      U.stat('Income today', CC.fmtMoney(stats(line).income), 'ri') +
      U.stat('Riders so far', String(stats(line).total), 'ra') +
      U.stat('Upkeep', `${CC.fmtMoney(K.upkeep * n)} a day (${n} ${word(line, n)})`) +
      U.stat('Riders can spot', seeText(), 'rs') +
      `<div class="row" style="margin-top:8px"><button class="btn sm" data-ride="add">Add a ${word(line, 1)}</button><button class="btn sm" data-ride="new">Start a new line</button></div>` +
      `<p class="dim small">A line can have 2 to ${MAX_STOPS} ${word(line, 2)}. Selling one joins up the rest.</p>`;
    return {
      title: `${lineName(line)} · ${word(line, 1)} ${line.st.indexOf(o.u) + 1} of ${n}`, sub: K.desc, html,
      actions: [{ label: 'Fare − $1', fn: () => setFare(line, -1) }, { label: 'Fare + $1', fn: () => setFare(line, 1) }],
      wire(root) {
        root.onclick = e => {
          const b = e.target.closest && e.target.closest('[data-ride]'); if (!b || !D) return;
          if (b.dataset.ride === 'add') {
            if (line.st.length >= MAX_STOPS) { CC.ui.toast(`This line already has ${MAX_STOPS} ${word(line, 2)}. Start a new line instead.`, 'bad'); return; }
            D.join[K.id] = line.id;
          } else D.join[K.id] = 0;
          CC.sfx('click'); CC.tools.set({ kind: 'place', id: K.obj }); CC.ui.closePanel();
          CC.ui.toast(b.dataset.ride === 'add' ? `Tap next to a path to add a ${word(line, 1)} to this line.` : `Tap next to a path to place the first ${word(line, 1)} of a new line.`);
        };
      },
      update(root) {
        const s = stats(line);
        U.live(root, 'rf', fareText()); U.live(root, 'rl', feelText()); U.live(root, 'rn', nowText());
        U.live(root, 'rt', String(s.today)); U.live(root, 'ri', CC.fmtMoney(s.income)); U.live(root, 'ra', String(s.total)); U.live(root, 'rs', seeText());
      },
    };
  }

  /* ---------- objects and build tab ---------- */
  for (const k in KINDS) {
    const K = KINDS[k];
    W.defineObject({
      id: K.obj, name: K.stop, desc: K.desc, cat: 'building', tab: 'attractions', cost: K.cost, upkeep: K.upkeep, size: [2, 1],
      tags: ['ride', 'ride:' + K.id], needsPath: true, rotatable: true, research: K.research, ride: K.id,
      model: () => { const g = new THREE.Group(); g.add(mesh('station:' + K.id, STATION[K.id])); return g; },
      inspect, onPlace, onRemove,
    });
  }
  CC.ui.addBuildTab({ id: 'attractions', name: 'Rides and shows', order: 55, items: W.objectItems(d => d.tab === 'attractions') });

  /* ---------- lifecycle ---------- */
  let dirtyT = 0, slowT = 0;
  function clearAll() {
    for (const r of rts.values()) { clearRoute(r); for (const v of r.veh) if (v.g.parent) v.g.parent.remove(v.g); r.veh.length = 0; }
    rts.clear(); ents.clear();
  }
  CC.systems.push({
    name: 'rides',
    init(p) { p.rides = { v: 1, next: 1, join: {}, lines: [] }; },
    load(p) {
      clearAll();
      const d = p.rides = Object.assign({ v: 1, next: 1, join: {}, lines: [] }, p.rides);
      if (!Array.isArray(d.lines)) d.lines = [];
      if (!d.join || typeof d.join !== 'object') d.join = {};
      D = d;
      const used = new Set();
      d.lines = d.lines.filter(l => l && KINDS[l.k] && Array.isArray(l.st));
      for (const l of d.lines) {
        l.st = l.st.filter(u => { const o = W.object(u); if (!o || o.t !== KINDS[l.k].obj || used.has(u)) return false; used.add(u); return true; }).slice(0, MAX_STOPS);
        if (typeof l.fare !== 'number') l.fare = KINDS[l.k].fair;
        l.today = l.today || 0; l.total = l.total || 0; l.incToday = l.incToday || 0; l.inc = l.inc || 0;
        d.next = Math.max(d.next || 1, (l.id || 0) + 1);
      }
      d.lines = d.lines.filter(l => l.st.length && l.id);
      // stations that no line knows about (for example a save from before the lines were recorded): link them up in the order built
      for (const o of W.objects().sort((a, b) => a.u - b.u)) {
        const K = KIND_OF[o.t]; if (!K || used.has(o.u)) continue;
        let line = null; for (let i = d.lines.length - 1; i >= 0; i--) if (d.lines[i].k === K.id && d.lines[i].st.length < MAX_STOPS) { line = d.lines[i]; break; }
        (line || newLine(K.id)).st.push(o.u); used.add(o.u);
      }
      for (const l of d.lines) relink(l);
    },
    save(p) { if (D) p.rides = D; },
    unload() { clearAll(); D = null; },
    enclosures() { for (const r of rts.values()) r.dirty = true; },   // fences, land or objects changed: redraw the routes
    day() { if (D) for (const l of D.lines) { l.today = 0; l.incToday = 0; } },
    frame(dt) {
      if (!D) return;
      if ((dirtyT -= dt) <= 0) { dirtyT = .3; for (const l of D.lines) if (rt(l).dirty) rebuild(l); }
      if ((slowT -= dt) > 0) return; slowT = .5;
      for (const l of D.lines) {
        const r = rt(l); let b = 0;
        for (const u of l.st) { const a = ents.get(u); if (a) { b += a.busy || 0; a.fair = ownFair(l); } }
        r.busy = b;
        for (let i = 0; i < r.veh.length; i++) r.veh[i].riders.visible = b > i * 2;
      }
    },
    tick(sdt) {
      if (!D || !S.park) return;
      const h = S.park.hour; if (h < 7.5 || h > 19.5) return;          // parked for the night
      for (const l of D.lines) {
        const r = rts.get(l.id); if (!r || r.n < 2 || !r.veh.length) continue;
        const K = KINDS[l.k], L2 = r.L * 2;
        for (const v of r.veh) {
          if (v.wait > 0) { v.wait -= sdt; continue; }
          const target = v.next === 0 ? L2 : r.stops[v.next];
          v.s += K.speed * sdt;
          if (v.s >= target) { v.s = v.next === 0 ? 0 : target; v.wait = STOP_WAIT; v.next = (v.next + 1) % r.stops.length; }
          pose(r, v, K);
        }
      }
    },
  });

  /* ---------- for other modules ---------- */
  R.MAX_STOPS = MAX_STOPS;
  R.lines = () => D ? D.lines : [];
  R.lineOf = lineOf;                                   // station object or uid → line or null
  R.lineName = line => D ? lineName(line) : '';
  R.isOpen = isOpen;
  R.sees = line => seen(line);
  R.fairFare = line => fairFare(line);
  R.lineStats = line => stats(line);                   // { today, total, income, incomeAll, busy }
  R.stats = () => {                                    // whole park: { lines, open, stations, today, total, income }
    const out = { lines: 0, open: 0, stations: 0, today: 0, total: 0, income: 0 };
    if (D) for (const l of D.lines) { const s = stats(l); out.lines++; if (isOpen(l)) out.open++; out.stations += l.st.length; out.today += s.today; out.total += s.total; out.income += s.income; }
    return out;
  };
})();
