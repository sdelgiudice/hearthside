'use strict';
/* ============ No Gimmes: ball physics ============
   Deterministic on purpose. A putt is a few whole numbers (aim x, aim z, speed, hazard clock) and every device plays
   it out to the same resting spot, which is what ghosts, any-time matches and live play all rely on.
   RULE: nothing in this file may use Math.sin/cos/atan/pow/exp/random. Only + - * / and Math.sqrt
   (those give identical answers in every browser). Fixed time step, no frame-rate dependence.
   Per hole: drag (green speed), grav (1 = normal; outer space uses less, so jumps hang). Tunnels with v and vy are cannons:
   they fire the ball out at a fixed speed, into the air. Zones: sand, leaves, rug, tar, slick, boost {ax,az} (a fan), and
   the ones that swallow a ball for a stroke: water, lava, void. */
const Sim = (() => {
  const PV = 2, DT = 1 / 240, R = 0.11, CUP_R = 0.27, G = 30, WALL_H = 0.42, VMAX = 15, MAX_STEPS = 240 * 25;
  const DECEL = { green: 4.2, fringe: 6.5, rough: 12, sand: 20, leaves: 9.5, rug: 9.5, slick: 1.2, tar: 24, boost: 4.2, ice: .7, deck: 4.2, belt: 8, spin: 8 };
  const SINK = { water: 1, lava: 1, void: 1 };

  /* ---- hole preparation: turn a hole definition into the shapes the physics uses ---- */
  function chaikin(P, n) {                                  // rounds a polygon's corners (pure arithmetic)
    for (let k = 0; k < n; k++) { const Q = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length];
      Q.push([a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25], [a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75]); } P = Q; }
    return P;
  }
  function prep(def) {
    const h = Object.assign({ terrain: [], zones: [], walls: [], posts: [], movers: [], poppers: [], tunnels: [], gates: [], flippers: [], edge: 'rough', fringe: .55, drag: 1, grav: 1 }, def);
    h.green = def.smooth ? chaikin(def.green, def.smooth) : def.green.slice();
    h.zones = h.zones.map(z => Object.assign({}, z, z.poly ? { poly: z.smooth ? chaikin(z.poly, z.smooth) : z.poly } : null));
    h.segs = h.walls.map(w => ({ x1: w[0], z1: w[1], x2: w[2], z2: w[3] }));
    if (h.edge === 'wall') for (let i = 0; i < h.green.length; i++) { const a = h.green[i], b = h.green[(i + 1) % h.green.length]; h.segs.push({ x1: a[0], z1: a[1], x2: b[0], z2: b[1], rim: true }); }
    h.tunnels = h.tunnels.map(t => { const L = Math.sqrt(t.dx * t.dx + t.dz * t.dz) || 1; return Object.assign({}, t, { dx: t.dx / L, dz: t.dz / L }); });
    /* flippers: a bat hinged at (x,z) that rests with its tip at (ax,az) and snaps to (bx,bz); a ball caught in the sweep is batted away */
    h.flippers = h.flippers.map(f => { const ex = f.bx - f.x, ez = f.bz - f.z, L = Math.sqrt(ex * ex + ez * ez) || 1; let nx = -ez / L, nz = ex / L; if ((f.ax - f.x) * nx + (f.az - f.z) * nz > 0) { nx = -nx; nz = -nz; }
      return Object.assign({}, f, { nx, nz, ux: ex / L, uz: ez / L, len: L, kick: f.kick || 9, tri: [[f.x, f.z], [f.ax, f.az], [f.bx, f.bz]] }); });
    h.tee = { x: def.tee[0], z: def.tee[1] }; h.cup = { x: def.cup[0], z: def.cup[1] };
    /* ramps and decks get one-way sides: you can roll off them, but not through them from below */
    for (const f of h.terrain) if (f.t === 'ramp') { const px = -f.nz, pz = f.nx, L = f.len + (f.top || 0), top = f.h;
      const pt = (d, s) => [f.x + f.nx * d + px * s, f.z + f.nz * d + pz * s], sg = (a, b, t0, t1) => h.segs.push({ x1: a[0], z1: a[1], x2: b[0], z2: b[1], t0, t1, low: true });
      /* A deck with the cup on it has a real rail round its back and sides, as drawn: a ball on the deck bounces off it
         instead of rolling off the back and getting stuck behind (owner hit this 2026-12-31). Jump ramps stay open. */
      const cd = (h.cup.x - f.x) * f.nx + (h.cup.z - f.z) * f.nz, cs = (h.cup.z - f.z) * f.nx - (h.cup.x - f.x) * f.nz, rail = f.top && cd >= f.len && cd <= L && cs >= -f.w && cs <= f.w ? top + WALL_H : top;
      sg(pt(L, -f.w), pt(L, f.w), rail, rail);
      for (const s of [-f.w, f.w]) { sg(pt(0, s), pt(f.len, s), 0, top); if (f.top) sg(pt(f.len, s), pt(L, s), rail, rail); } }
    if (!h.bounds) { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const p of h.green) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
      const m = h.edge === 'wall' ? 1.8 : 3.4; h.bounds = [x0 - m, z0 - m, x1 + m, z1 + m]; }
    return h;
  }

  /* ---- ground ---- */
  function heightAt(h, x, z) {
    let y = 0;
    for (const f of h.terrain) {
      if (f.t === 'tilt') y += (x - (f.x || 0)) * (f.sx || 0) + (z - (f.z || 0)) * (f.sz || 0);
      else if (f.t === 'bump') { const dx = x - f.x, dz = z - f.z, u = (dx * dx + dz * dz) / (f.r * f.r); if (u < 1) { const k = 1 - u; y += f.h * k * k; } }
      else if (f.t === 'ridge') { const ex = f.x2 - f.x1, ez = f.z2 - f.z1, L = ex * ex + ez * ez; let t = ((x - f.x1) * ex + (z - f.z1) * ez) / L; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const dx = x - f.x1 - ex * t, dz = z - f.z1 - ez * t, u = (dx * dx + dz * dz) / (f.r * f.r); if (u < 1) { const k = 1 - u; y += f.h * k * k; } }
      else if (f.t === 'tier') { const d = ((x - f.x) * f.nx + (z - f.z) * f.nz) / f.w, s = d <= 0 ? 0 : d >= 1 ? 1 : d * d * (3 - 2 * d); y += f.h * s; }
      else if (f.t === 'ramp') { const ax = x - f.x, az = z - f.z, d = ax * f.nx + az * f.nz, s = az * f.nx - ax * f.nz; if (d >= 0 && d <= f.len + (f.top || 0) && s >= -f.w && s <= f.w) y += d < f.len ? f.h * d / f.len : f.h; }
    }
    return y;
  }
  function inPoly(P, x, z) {
    let c = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; }
    return c;
  }
  function polyDist2(P, x, z) {                             // squared distance to a polygon's edge
    let m = 1e18;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[j], b = P[i], ex = b[0] - a[0], ez = b[1] - a[1], L = ex * ex + ez * ez;
      let t = L > 0 ? ((x - a[0]) * ex + (z - a[1]) * ez) / L : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; const dx = x - a[0] - ex * t, dz = z - a[1] - ez * t, d = dx * dx + dz * dz; if (d < m) m = d; }
    return m;
  }
  function inZone(zn, x, z) { if (zn.poly) return inPoly(zn.poly, x, z); const dx = x - zn.x, dz = z - zn.z; return dx * dx + dz * dz < zn.r * zn.r; }
  /* a zone with `per` is only there part of the time (a drawbridge that is down); with no clock given it is treated as away */
  function zoneAt(h, x, z, c) { for (const zn of h.zones) { if (zn.per && !(c != null && popperUp(zn, c))) continue; if (inZone(zn, x, z)) return zn; } return null; }
  function surfaceAt(h, x, z) {
    const zn = zoneAt(h, x, z); if (zn) return zn.s;
    if (h.edge === 'wall' || inPoly(h.green, x, z)) return 'green';
    return polyDist2(h.green, x, z) < h.fringe * h.fringe ? 'fringe' : 'rough';
  }

  /* ---- things that move, by the hazard clock (a count of steps). Pure arithmetic, so the clock can jump anywhere. ---- */
  const _m = { x: 0, z: 0, vx: 0, vz: 0, dir: 1 };
  function moverAt(m, c) {
    const u = ((c + (m.ph || 0)) % m.per) / m.per, ex = m.x2 - m.x1, ez = m.z2 - m.z1;
    if (m.loop) { _m.x = m.x1 + ex * u; _m.z = m.z1 + ez * u; _m.vx = ex / (m.per * DT); _m.vz = ez / (m.per * DT); _m.dir = 1; return _m; }
    const f = u < .5 ? u * 2 : 2 - u * 2, k = (u < .5 ? 2 : -2) / (m.per * DT); _m.x = m.x1 + ex * f; _m.z = m.z1 + ez * f; _m.vx = ex * k; _m.vz = ez * k; _m.dir = u < .5 ? 1 : -1; return _m;
  }
  function popperUp(p, c) { return ((c + (p.ph || 0)) % p.per) < p.up * p.per; }

  /* ---- a ball in play ---- */
  function create(hole, x, z) {
    const s = { hole, t: 0, clock: 0, ev: [], result: null, b: { x, z, y: 0, vx: 0, vy: 0, vz: 0, air: false, rest: true, vg: 0, surf: 'green', roll: 0, lip: false } };
    s.b.y = heightAt(hole, x, z) + R; s.b.surf = surfaceAt(hole, x, z); return s;
  }
  function clone(s) { return { hole: s.hole, t: s.t, clock: s.clock, ev: [], result: s.result, b: Object.assign({}, s.b) }; }
  /* shot: {dx, dz, sp, t} whole numbers. dx,dz = aim direction x10000, sp = speed x1000, t = hazard clock when struck. */
  function shoot(s, shot) {
    const L = Math.sqrt(shot.dx * shot.dx + shot.dz * shot.dz) || 1, v = Math.min(VMAX, shot.sp / 1000), b = s.b;
    b.vx = shot.dx / L * v; b.vz = shot.dz / L * v; b.vy = 0; b.vg = 0; b.air = false; b.rest = false; b.hop = false; s.result = null; s.drop = null; s.t = 0; s.clock = shot.t || 0;
    b.ox = b.nx = b.x; b.oz = b.nz = b.z;   // drop spot: (ox,oz) trails about half a pace behind the last dry ground the ball rolled on
  }
  function end(s, r) { const b = s.b; b.rest = true; b.vx = b.vy = b.vz = 0; s.result = r; if (r !== 'rest' && r !== 'holed') s.drop = { x: b.ox, z: b.oz }; s.ev.push({ k: r }); }

  function collide(s, gy) {
    const b = s.b, h = s.hole, bot = b.y - R, low = bot - gy < WALL_H;
    for (const w of h.segs) {
      if (!w.low && !low) continue;
      const ex = w.x2 - w.x1, ez = w.z2 - w.z1, L = ex * ex + ez * ez; let t = L > 0 ? ((b.x - w.x1) * ex + (b.z - w.z1) * ez) / L : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
      if (w.low && bot >= w.t0 + (w.t1 - w.t0) * t - .06) continue;
      const nx = b.x - w.x1 - ex * t, nz = b.z - w.z1 - ez * t, d2 = nx * nx + nz * nz;
      if (d2 < R * R && d2 > 1e-12) bounce(s, nx, nz, Math.sqrt(d2), R, .72, 0, 0);
    }
    if (!low) return;
    for (const g of h.gates) if (popperUp(g, s.clock)) segHit(s, g.x1, g.z1, g.x2, g.z2, .72, false);
    for (const f of h.flippers) { const up = popperUp(f, s.clock); segHit(s, f.x, f.z, up ? f.bx : f.ax, up ? f.bz : f.az, .8, true); }
    for (const p of h.posts) { const nx = b.x - p[0], nz = b.z - p[1], rr = R + p[2], d2 = nx * nx + nz * nz; if (d2 < rr * rr && d2 > 1e-12) bounce(s, nx, nz, Math.sqrt(d2), rr, p[3] || .8, 0, 0, p[3] > 1); }
    for (const m of h.movers) { const q = moverAt(m, s.clock), nx = b.x - q.x, nz = b.z - q.z, rr = R + m.r, d2 = nx * nx + nz * nz; if (d2 < rr * rr && d2 > 1e-12) bounce(s, nx, nz, Math.sqrt(d2), rr, .7, q.vx, q.vz, true); }
    for (const p of h.poppers) if (popperUp(p, s.clock)) { const nx = b.x - p.x, nz = b.z - p.z, rr = R + p.r, d2 = nx * nx + nz * nz; if (d2 < rr * rr && d2 > 1e-12) bounce(s, nx, nz, Math.sqrt(d2), rr, .9, 0, 0, true); }
  }
  function segHit(s, x1, z1, x2, z2, e, thing) { const b = s.b, ex = x2 - x1, ez = z2 - z1, L = ex * ex + ez * ez; let t = L > 0 ? ((b.x - x1) * ex + (b.z - z1) * ez) / L : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const nx = b.x - x1 - ex * t, nz = b.z - z1 - ez * t, d2 = nx * nx + nz * nz; if (d2 < R * R && d2 > 1e-12) bounce(s, nx, nz, Math.sqrt(d2), R, e, 0, 0, thing); }
  function bounce(s, nx, nz, d, rr, e, mx, mz, thing) {
    const b = s.b; nx /= d; nz /= d; b.x += nx * (rr - d); b.z += nz * (rr - d);
    const vn = (b.vx - mx) * nx + (b.vz - mz) * nz;
    if (vn < 0) { b.vx -= (1 + e) * vn * nx; b.vz -= (1 + e) * vn * nz; const sp = Math.sqrt(b.vx * b.vx + b.vz * b.vz); if (sp > VMAX) { b.vx *= VMAX / sp; b.vz *= VMAX / sp; } if (vn < -.6) s.ev.push({ k: thing ? 'bonk' : 'wall', v: -vn }); }
  }

  function step(s) {
    const b = s.b, h = s.hole; if (b.rest) return;
    if (++s.t > MAX_STEPS) return end(s, 'rest');
    s.clock++;
    const B = h.bounds;
    if (b.air) {
      b.vy -= G * h.grav * DT; b.x += b.vx * DT; b.y += b.vy * DT; b.z += b.vz * DT;
      const gy = heightAt(h, b.x, b.z);
      collide(s, gy);
      if (b.x < B[0] || b.x > B[2] || b.z < B[1] || b.z > B[3]) { if (b.y < gy - 3) return end(s, 'oob'); return; }
      if (b.y <= gy + R) { b.y = gy + R;
        if (b.vy < -2.5) { s.ev.push({ k: 'land', v: -b.vy }); b.vy = -b.vy * .32; b.vx *= .88; b.vz *= .88; } else { b.air = false; b.vy = 0; b.vg = 0; } }
      return;
    }
    if (b.x < B[0] || b.x > B[2] || b.z < B[1] || b.z > B[3]) { b.air = true; b.vy = b.vg; return; }   // rolled off the edge of the diorama
    if (h.edge === 'wall' && !inPoly(h.green, b.x, b.z)) return end(s, 'oob');                          // hopped the boards
    const e = .04, gx = (heightAt(h, b.x + e, b.z) - heightAt(h, b.x - e, b.z)) / (2 * e), gz = (heightAt(h, b.x, b.z + e) - heightAt(h, b.x, b.z - e)) / (2 * e);
    /* leaving the ground: the slope ahead falls away faster than gravity can follow */
    const vg = gx * b.vx + gz * b.vz;
    if (b.vg - G * h.grav * DT > vg + 1.2) { b.air = true; b.vy = b.vg; b.vg = 0; s.ev.push({ k: 'air' }); return; }
    b.vg = vg;
    const zn = zoneAt(h, b.x, b.z, s.clock), surf = zn ? zn.s : h.edge === 'wall' || inPoly(h.green, b.x, b.z) ? 'green' : polyDist2(h.green, b.x, b.z) < h.fringe * h.fringe ? 'fringe' : 'rough';
    if (surf !== b.surf) { s.ev.push({ k: 'surf', s: surf }); b.surf = surf; }
    if (SINK[surf]) return end(s, surf);
    { const ex = b.x - b.nx, ez = b.z - b.nz; if (ex * ex + ez * ez > .2) { b.ox = b.nx; b.oz = b.nz; b.nx = b.x; b.nz = b.z; } }
    b.vx -= G * gx * DT; b.vz -= G * gz * DT;
    if (surf === 'boost') { b.vx += zn.ax * DT; b.vz += zn.az * DT; }
    let sp = Math.sqrt(b.vx * b.vx + b.vz * b.vz); const drop = DECEL[surf] * (surf === 'green' || surf === 'fringe' ? h.drag : 1) * DT;
    if (surf === 'belt' || surf === 'spin') {                /* a conveyor: the ball grips the belt and is carried along at the belt's speed */
      let bx = zn.bx, bz = zn.bz; if (surf === 'spin') { /* a turntable (x,z,r) turning at w: it carries the ball round and slowly flings it outward */ const ox = b.x - zn.x, oz = b.z - zn.z, od = Math.sqrt(ox * ox + oz * oz); if (od < .02) { b.vx = b.vz = 0; return end(s, 'rest'); } bx = -zn.w * oz + ox / od * 1.4; bz = zn.w * ox + oz / od * 1.4; }
      const rx = b.vx - bx, rz = b.vz - bz, rs = Math.sqrt(rx * rx + rz * rz); if (rs <= drop) { b.vx = bx; b.vz = bz; } else { const k = (rs - drop) / rs; b.vx = bx + rx * k; b.vz = bz + rz * k; } sp = Math.sqrt(b.vx * b.vx + b.vz * b.vz);
    } else { if (sp <= drop) { b.vx = b.vz = 0; return end(s, 'rest'); }
      const k = (sp - drop) / sp; b.vx *= k; b.vz *= k; sp -= drop; }
    for (const f of h.flippers) if ((s.clock + (f.ph || 0)) % f.per === 0 && inPoly(f.tri, b.x, b.z)) {   /* batted by a flipper as it snaps up */
      const t = (b.x - f.x) * f.ux + (b.z - f.z) * f.uz; b.x = f.x + f.ux * t + f.nx * (R + .03); b.z = f.z + f.uz * t + f.nz * (R + .03); b.vx = f.nx * f.kick; b.vz = f.nz * f.kick; sp = f.kick; s.ev.push({ k: 'bonk', v: f.kick }); s.ev.push({ k: 'flip' }); }
    b.x += b.vx * DT; b.z += b.vz * DT; b.roll += sp * DT;
    collide(s, b.y - R);
    for (const t of h.tunnels) { const dx = b.x - t.x, dz = b.z - t.z; if (dx * dx + dz * dz < t.r * t.r) { const v = t.v ? t.v : sp * .9 < 3.5 ? 3.5 : sp * .9; b.x = t.tx; b.z = t.tz; b.vx = t.dx * v; b.vz = t.dz * v; b.vg = 0;
      if (t.vy) { b.air = true; b.vy = t.vy; b.y = heightAt(h, b.x, b.z) + R; s.ev.push({ k: 'cannon' }); return; }
      s.ev.push({ k: 'tunnel' }); break; } }
    /* the cup */
    const cx = h.cup.x - b.x, cz = h.cup.z - b.z, d2 = cx * cx + cz * cz;
    if (d2 < CUP_R * CUP_R) {
      const d = Math.sqrt(d2), u = d / CUP_R;
      /* It drops if it is slow enough for how off-centre it is. Too fast across the middle and it hops the cup. (Physics v2.) */
      if (sp < 4.6 - 2.6 * u || (u < .35 && sp < 6.4)) { b.x = h.cup.x; b.z = h.cup.z; return end(s, 'holed'); }
      if (u < .5 && sp >= 6.4 && !b.hop) { b.hop = true; b.lip = true; b.air = true; b.vy = 1.5; b.vx *= .86; b.vz *= .86; s.ev.push({ k: 'lip' }); s.ev.push({ k: 'hop' }); return; }
      if (d > 1e-6) { const pull = 95 * u * DT; b.vx += cx / d * pull; b.vz += cz / d * pull; }
      b.vx *= .995; b.vz *= .995; if (!b.lip) { b.lip = true; s.ev.push({ k: 'lip' }); }
    } else b.lip = b.hop = false;
    b.y = heightAt(h, b.x, b.z) + R;
  }
  /* Several balls on one hole (live matches). L = their sims in seat order. Moving balls are stepped, then balls that
     touch knock each other: a resting ball that gets hit wakes up and rolls. Same order on every device, so same result. */
  function stepAll(L) {
    for (const s of L) if (!s.b.rest) step(s);
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const A = L[i], B = L[j], a = A.b, b = B.b; if ((a.rest && b.rest) || A.result === 'holed' || B.result === 'holed') continue;
      const nx = b.x - a.x, nz = b.z - a.z, d2 = nx * nx + nz * nz, dy = a.y - b.y; if (d2 >= 4 * R * R || d2 < 1e-12 || dy > R || dy < -R) continue;
      const d = Math.sqrt(d2), ux = nx / d, uz = nz / d, push = (2 * R - d) / 2, rel = (a.vx - b.vx) * ux + (a.vz - b.vz) * uz;
      a.x -= ux * push; a.z -= uz * push; b.x += ux * push; b.z += uz * push;
      if (rel <= .05) continue; const k = rel * .95; a.vx -= ux * k; a.vz -= uz * k; b.vx += ux * k; b.vz += uz * k;
      const c = A.clock > B.clock ? A.clock : B.clock;
      for (const s of [A, B]) if (s.b.rest) { s.b.rest = false; s.b.air = false; s.b.vy = 0; s.b.vg = 0; s.result = null; s.t = 0; s.clock = c; s.knocked = true; }
      A.ev.push({ k: 'click', v: rel });
    }
  }
  function settle(s) { let n = 0; while (!s.b.rest && n++ < MAX_STEPS + 5) step(s); return s; }

  return { PV, DT, R, CUP_R, WALL_H, VMAX, prep, heightAt, surfaceAt, zoneAt, inPoly, polyDist2, moverAt, popperUp, create, clone, shoot, step, stepAll, settle };
})();
if (typeof module !== 'undefined') module.exports = Sim;
