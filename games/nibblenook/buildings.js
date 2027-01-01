'use strict';
/* ============ Nibble Nook · buildings ============
   The outsides of the new shops and services on the bigger island, and the islanders who greet you there.
   Registers through NNWorld.addBuilding(name, build). Exposes window.NNBuildings.

   How it is drawn: every piece goes through the world's kit.part(kind, geometry, matrix, colour), which merges all pieces of
   one kind into the mesh its 32-unit chunk already has. So a building adds almost no draw calls of its own, hides with its
   chunk, dissolves when it hides the player, glows at night (kind 'win' / 'lamp') and gets snow in winter (kind 'cap').
   Things that are not stand-ins in worlddata.js (bandstand, ferry dock, hot spring, viewpoints, plots) are built during the
   first builder call, because that is when the kit is in hand and pieces still merge.
   No island coordinates live here: every position comes from NNWorld.SPOTS / place() / FERRY / HOT. */
(function () {
  const W = window.NNWorld; let X = null, G = null, KIT = null, extrasDone = false;
  const T = THREE, PI = Math.PI;
  const Cc = {}; const C = h => Cc[h] || (Cc[h] = new T.Color(h));
  const Bx = (w, h, d) => new T.BoxGeometry(w, h, d), Cy = (a, b, h, n = 10) => new T.CylinderGeometry(a, b, h, n, 1), Co = (r, h, n = 8) => new T.ConeGeometry(r, h, n),
    Sp = (r, a = 10, b = 7) => new T.SphereGeometry(r, a, b), Dome = (r, a = 12, b = 6) => new T.SphereGeometry(r, a, b, 0, PI * 2, 0, PI / 2), To = (r, t, n = 12, arc = PI * 2) => new T.TorusGeometry(r, t, 5, n, arc);
  function tri(w, h) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([-w / 2, 0, 0, w / 2, 0, 0, 0, h, 0]), 3));
    g.setAttribute('normal', new T.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]), 3)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array([0, 0, w * .4, 0, w * .2, h * .4]), 2)); return g; }
  const CREAM = '#fbf4e4', DARK = '#5a3a22', GOLD = '#f0c040', FLOWERS = ['#ff8ab0', '#ffe070', '#ffffff', '#c8a8ff', '#ff9a60', '#e8604c'];
  const stash = {};          // name -> the group the world gave us (its parent is the chunk the place stands in)

  /* a little frame for building around one spot: put(kind, geo, dx, dy, dz, colour, ry, sx, sy, sz, rx, rz) in the spot's own axes */
  function frame(x, z, y) { const k = KIT; if (y == null) y = k.H(x, z);
    const put = (kind, geo, dx, dy, dz, col, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) => k.part(kind === 'wood' && col && C(col).r + C(col).g + C(col).b > 2.55 ? 'plank' : kind, geo,   /* painted white wood uses the pale plank texture: the timber one would turn it brown */ k.M4(x + dx, y + dy, z + dz, ry, sx, sy, sz, rx, rz), col ? C(col) : undefined);
    put.x = x; put.z = z; put.y = y; put.hit = (dx, dz, r) => k.addCollider({ x: x + dx, z: z + dz, r }); return put; }

  /* ---------------- shared pieces ---------------- */
  function windowAt(P, dx, dy, dz, w, h, o = {}) { const ry = o.ry || 0, c = Math.cos(ry), s = Math.sin(ry), off = (d) => [dx + s * d, dy, dz + c * d];
    const A = (kind, geo, d, col, ddy = 0, along = 0) => { const p = off(d); P(kind, geo, p[0] + c * along, p[1] + ddy, p[2] - s * along, col, ry); };
    A('flat', Bx(w + .2, h + .2, .08), .01, o.frame || CREAM); A('win', Bx(w, h, .1), .03); A('flat', Bx(.06, h, .12), .04, o.bar || DARK); A('flat', Bx(w, .06, .12), .04, o.bar || DARK);
    A('wood', Bx(w + .34, .08, .22), .1, o.sill || '#c89a64', -h / 2 - .1);
    if (o.arch) A('flat', Cy(w / 2 + .1, w / 2 + .1, .08, 12), .0, o.frame || CREAM, h / 2);
    if (o.shut) for (const sx of [-1, 1]) A('wood', Bx(w * .42, h + .1, .06), .05, o.shut, 0, sx * (w * .5 + w * .21 + .12));
    if (o.box) { A('wood', Bx(w + .2, .2, .26), .2, o.boxCol || '#9a6a44', -h / 2 - .22); for (let i = 0; i < 4; i++) A('flat', Sp(.11, 6, 5), .22, FLOWERS[(i + (o.box | 0)) % 6], -h / 2 - .06, (i - 1.5) * w / 3.4); A('flat', Bx(w, .1, .2), .2, '#5a9a3a', -h / 2 - .1); } }
  function doorAt(P, dx, dz, w, h, col, o = {}) { P('flat', Bx(w + .26, h + .16, .1), dx, h / 2 + .1, dz + .02, o.frame || CREAM); P('wood', Bx(w, h, .12), dx, h / 2 + .06, dz + .05, col);
    if (o.two) P('flat', Bx(.05, h, .14), dx, h / 2 + .06, dz + .05, DARK); for (const sx of o.two ? [-1, 1] : [1]) P('lamp', Sp(.06, 6, 5), dx + sx * (o.two ? .12 : w * .32), h * .48, dz + .13);
    if (o.pane) P('win', Bx(w * .5, h * .26, .14), dx, h * .72, dz + .05); P('stone', Bx(w + .8, .18, .8), dx, .08, dz + .42, '#d8d0c0'); }
  function awning(P, dx, dy, dz, w, d, a, b, n = 6) { for (let i = 0; i < n; i++) P('flat', Bx(w / n + .005, .07, d), dx - w / 2 + (i + .5) * w / n, dy, dz + d * .45, i % 2 ? a : b, 0, 1, 1, 1, .32);
    P('flat', Bx(w, .22, .05), dx, dy - d * .16 - .1, dz + d * .93, a); }
  function barrel(P, dx, dz, s = 1, col = '#a8784a') { P('wood', Cy(.34 * s, .3 * s, .8 * s, 10), dx, .4 * s, dz, col); for (const yy of [.2, .6]) P('flat', Cy(.345 * s, .345 * s, .06, 10), dx, yy * s, dz, '#4a4a54'); }
  function crate(P, dx, dz, s = .7, ry = 0, dy = 0, col = '#c89a64') { P('wood', Bx(s, s, s), dx, s / 2 + dy, dz, col, ry); P('wood', Bx(s + .04, .08, s + .04), dx, s + dy - .04, dz, '#8a6240', ry); P('wood', Bx(s + .04, .08, s + .04), dx, dy + .05, dz, '#8a6240', ry); }
  function planter(P, dx, dz, n = 3, col = '#b0704a') { P('wood', Cy(.34, .26, .42, 8), dx, .21, dz, col); P('flat', Sp(.34, 8, 6), dx, .5, dz, '#5a9a3a', 0, 1, .7, 1); for (let i = 0; i < n + 2; i++) { const a = i * 2.4; P('flat', Sp(.11, 6, 5), dx + Math.cos(a) * .2, .72 + (i % 2) * .06, dz + Math.sin(a) * .2, FLOWERS[(i + n) % 6]); } }
  function bunting(P, x0, y0, z0, x1, y1, z1, n = 7, sag = .3) { for (let i = 0; i < n; i++) { const t = (i + .5) / n, s = Math.sin(t * PI) * sag; P('flat', tri(.3, .36), x0 + (x1 - x0) * t, y0 + (y1 - y0) * t - s, z0 + (z1 - z0) * t, FLOWERS[i % 6], Math.atan2(x1 - x0, z1 - z0) - PI / 2, 1, -1, 1); }
    const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz); P('flat', Bx(len, .03, .03), (x0 + x1) / 2, (y0 + y1) / 2 - sag * .62, (z0 + z1) / 2, '#6a4a2a', Math.atan2(-dz, dx)); }
  function lampPost(P, dx, dz, h = 1.5) { P('trunk', Cy(.05, .07, h, 6), dx, h / 2, dz); P('lamp', Bx(.24, .3, .24), dx, h + .12, dz); P('flat', Co(.24, .18, 4), dx, h + .36, dz, '#4a3020', PI / 4); P('cap', Co(.2, .12, 4), dx, h + .44, dz, null, PI / 4); }
  function fence(P, x0, z0, x1, z1, col = '#fbf4e4', gate) { const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / .9)), ry = Math.atan2(-(z1 - z0), x1 - x0);
    for (let i = 0; i <= n; i++) { const t = i / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t; if (gate && Math.abs(t - .5) < gate / len / 2 - .01) continue; P('wood', Bx(.12, .78, .12), x, .39 + KIT.H(P.x + x, P.z + z) - P.y, z, col); P('wood', Co(.09, .12, 4), x, .84 + KIT.H(P.x + x, P.z + z) - P.y, z, col, PI / 4); if (i % 2 === 0) P.hit(x, z, .34); }
    const rail = (a, b) => { const xa = x0 + (x1 - x0) * a, za = z0 + (z1 - z0) * a, xb = x0 + (x1 - x0) * b, zb = z0 + (z1 - z0) * b, l = Math.hypot(xb - xa, zb - za), yy = KIT.H(P.x + (xa + xb) / 2, P.z + (za + zb) / 2) - P.y; for (const h of [.3, .6]) P('wood', Bx(l, .07, .05), (xa + xb) / 2, h + yy, (za + zb) / 2, col, ry); };
    if (gate) { const g = gate / len / 2; rail(0, .5 - g); rail(.5 + g, 1); } else rail(0, 1); }
  function nameBoard(P, text, dx, dy, dz, w, bg = '#f6e6b4', fg = '#7a4a28') { return KIT.sign(P.x + dx, P.y + dy, P.z + dz, text, bg, fg, w); }

  /* walls, corner posts, plinth and a roof. roof: 'hip' | 'side' (ridge left to right) | 'front' (gable faces you) */
  function shell(P, s, o) { const w = s.w, d = s.d, hh = o.h, ov = o.over == null ? .55 : o.over, rh = o.rh, kind = o.kind || 'plank', top = hh + .1;
    P('stone', Bx(w + .5, .8, d + .5), 0, -.15, 0, o.base || '#d8d0c0'); P(kind, Bx(w, hh, d), 0, hh / 2 + .1, 0, o.wall);
    if (o.trim) { for (const sx of [-1, 1]) for (const sz of [-1, 1]) P('wood', Bx(.24, hh, .24), sx * (w / 2), hh / 2 + .1, sz * (d / 2), o.trim); P('wood', Bx(w + .26, .2, d + .26), 0, hh, 0, o.trim); P('wood', Bx(w + .12, .3, d + .12), 0, .32, 0, o.skirt || o.trim); }
    if (o.roof === 'hip') { P('shingle', KIT.hipGeo(w + ov * 2, d + ov * 2, rh), 0, top, 0, o.roofCol); P('cap', KIT.hipGeo((w + ov * 2) * .82, (d + ov * 2) * .82, rh * .84), 0, top + rh * .2, 0); }
    else if (o.roof === 'side') { const L = w + ov * 2, Wd = d + ov * 2; P('shingle', KIT.gableGeo(Wd, L, rh), -L / 2, top, 0, o.roofCol, PI / 2); P('cap', KIT.gableGeo(Wd * .8, L * .96, rh * .82), -L * .48, top + rh * .2 + .05, 0, null, PI / 2);
      for (const sx of [-1, 1]) P(kind, tri(Wd * .97, rh * .97), sx * w / 2, top, 0, o.wall, sx * PI / 2); P('wood', Bx(L + .1, .14, .2), 0, top + rh + .02, 0, o.ridge || DARK); }
    else { const L = d + ov * 2, Wd = w + ov * 2; P('shingle', KIT.gableGeo(Wd, L, rh), 0, top, -L / 2, o.roofCol); P('cap', KIT.gableGeo(Wd * .8, L * .96, rh * .82), 0, top + rh * .2 + .05, -L * .48);
      P(kind, tri(Wd * .97, rh * .97), 0, top, d / 2, o.wall); P(kind, tri(Wd * .97, rh * .97), 0, top, -d / 2, o.wall, PI); P('wood', Bx(.2, .14, L + .1), 0, top + rh + .02, 0, o.ridge || DARK); }
    const n = Math.max(1, Math.ceil(w / d - .15)), r = Math.max(d / 2, w / n / 2) * 1.05; for (let i = 0; i < n; i++) P.hit(-w / 2 + (i + .5) * w / n, 0, r);
    return { w, d, hh, top, zf: d / 2, rh }; }
  function chimney(P, dx, dy, dz, h = 1.6, col = '#b8a898') { P('stone', Bx(.6, h, .6), dx, dy + h / 2, dz, col); P('stone', Bx(.76, .16, .76), dx, dy + h, dz, '#8a7a6a'); P('cap', Bx(.7, .1, .7), dx, dy + h + .12, dz); }
  function porch(P, w, zf, depth, h, roofCol, post = '#c89a64', n = 4) { for (let i = 0; i < n; i++) { const x = -w / 2 + .2 + i * (w - .4) / (n - 1); P('wood', Bx(.18, h, .18), x, h / 2 + .1, zf + depth - .15, post); }
    P('wood', Bx(w, .16, .16), 0, h + .1, zf + depth - .15, post); P('stone', Bx(w + .2, .22, depth + .2), 0, .06, zf + depth / 2, '#d8d0c0');
    P('shingle', Bx(w + .5, .1, depth + .5), 0, h + .42, zf + depth / 2 - .05, roofCol, 0, 1, 1, 1, .2); P('cap', Bx((w + .5) * .92, .08, (depth + .5) * .86), 0, h + .52, zf + depth / 2 - .08, null, 0, 1, 1, 1, .2); }

  /* ---------------- the buildings ---------------- */
  const BUILD = {
    /* Tackle Shop: sea-blue clapboard, a deep porch, rods in a rack, floats on a line, a wooden fish over the door */
    tackle(P, s) { const b = shell(P, s, { h: 3.0, rh: 1.9, roof: 'side', wall: '#c4e2ec', roofCol: '#3f6fb0', trim: '#f4f8fa', skirt: '#3f6fb0' }), zf = b.zf;
      porch(P, s.w, zf, 1.5, 2.3, '#3f6fb0', '#f4f8fa'); doorAt(P, 0, zf, 1.1, 2.0, '#2f5a8a', { pane: 1 });
      for (const sx of [-1, 1]) windowAt(P, sx * 1.95, 1.55, zf, 1.1, 1.0, { shut: '#3f6fb0' }); windowAt(P, s.w / 2, 1.6, .2, 1.2, 1.0, { ry: PI / 2 }); windowAt(P, -s.w / 2, 1.6, .2, 1.2, 1.0, { ry: -PI / 2 });
      for (let i = 0; i < 5; i++) { const x = 1.2 + i * .22; P('wood', Cy(.025, .035, 2.3, 5), x, 1.2, zf + .32, ['#c89a64', '#7a4a28', '#e0b040', '#4a8a5a', '#c84a3a'][i], 0, 1, 1, 1, -.13); } P('wood', Bx(1.3, .08, .3), 1.64, .5, zf + .3, DARK); P('wood', Bx(1.3, .08, .12), 1.64, 1.7, zf + .14, DARK);
      for (let i = 0; i < 9; i++) { const x = -s.w / 2 + .5 + i * (s.w - 1) / 8; P('flat', Sp(.13, 7, 5), x, 2.22 - Math.sin(i / 8 * PI) * .16, zf + 1.38, i % 2 ? '#e8604c' : '#ffffff'); }
      barrel(P, -2.3, zf + .85); crate(P, -1.55, zf + .95, .55, .3); P('flat', To(.26, .07, 10), -2.3, .86, zf + .85, '#e8dcc0', 0, 1, 1, 1, PI / 2);
      { const y = b.top + b.rh + .55; P('wood', Cy(.05, .05, .9, 5), 0, b.top + b.rh + .3, 0); P('flat', Sp(.4, 10, 7), 0, y + .1, 0, '#e8a040', 0, 1.5, .8, .3); P('flat', tri(.56, .5), -.78, y + .1, 0, '#e8a040', 0, 1, 1, 1, 0, -PI / 2); P('flat', Sp(.06, 6, 5), .36, y + .18, .12, '#2a1a14'); }   // the weathervane fish
      P('wood', Bx(.9, .06, 3), s.w / 2 + .75, .7, -.4, '#c89a64'); for (const dz of [-1.6, .8]) for (const dx of [-.3, .3]) P('trunk', Cy(.05, .05, .7, 5), s.w / 2 + .75 + dx, .35, -.4 + dz);   // a net drying on a rail round the side
      P('flat', Bx(.04, .9, 2.8), s.w / 2 + .75, 1.2, -.4, '#8fb0a0'); P('wood', Bx(.07, .07, 3), s.w / 2 + .75, 1.66, -.4, DARK); for (const dz of [-1.8, 1.0]) P('trunk', Cy(.05, .06, 1.7, 5), s.w / 2 + .75, .85, -.4 + dz);
      nameBoard(P, 'Tackle Shop', 0, 3.25, zf + 1.62, 3); },

    /* Bank: pale stone, four columns under a pediment with a golden shell, brass lamps, very upright */
    bank(P, s) { const b = shell(P, s, { h: 3.5, rh: 1.5, roof: 'hip', kind: 'stone', wall: '#ece6d8', roofCol: '#5e6e80', over: .35 }), zf = b.zf, pw = 4.6;
      P('stone', Bx(pw + .6, .3, 1.9), 0, .1, zf + .85, '#e4dccb'); P('stone', Bx(pw + 1.2, .16, 2.3), 0, .0, zf + 1.0, '#d0c8b8');
      for (let i = 0; i < 4; i++) { const x = -pw / 2 + .3 + i * (pw - .6) / 3; P('stone', Cy(.2, .24, 2.9, 10), x, 1.7, zf + 1.4, '#f6f2ea'); P('stone', Bx(.56, .16, .56), x, 3.2, zf + 1.4, '#f6f2ea'); P('stone', Bx(.56, .16, .56), x, .3, zf + 1.4, '#e4dccb'); }
      P('stone', Bx(pw + .3, .34, 1.9), 0, 3.45, zf + .8, '#f6f2ea'); P('stone', tri(pw + .5, 1.15), 0, 3.62, zf + 1.74, '#f6f2ea'); P('shingle', KIT.gableGeo(pw + .7, 2.2, 1.2), 0, 3.62, zf - .4, '#5e6e80'); P('cap', KIT.gableGeo((pw + .7) * .8, 2, 1), 0, 3.86, zf - .3);
      P('lamp', Cy(.36, .36, .06, 12), 0, 4.05, zf + 1.78, null, 0, 1, 1, 1, PI / 2); P('flat', Sp(.2, 8, 5), 0, 4.02, zf + 1.82, '#fff0c0', 0, 1, 1, .3);
      doorAt(P, 0, zf, 1.5, 2.3, '#3a5a4a', { two: 1 }); for (const sx of [-1, 1]) { windowAt(P, sx * 2.75, 1.85, zf, .9, 1.7, { arch: 1, bar: '#5e6e80' }); P('lamp', Bx(.2, .3, .2), sx * 1.1, 2.1, zf + .16); P('flat', Bx(.26, .06, .26), sx * 1.1, 2.28, zf + .16, '#4a4a54'); }
      for (const sx of [-1, 1]) windowAt(P, sx * s.w / 2, 1.85, -.2, 1, 1.7, { ry: sx * PI / 2, arch: 1, bar: '#5e6e80' });
      for (const sx of [-1, 1]) { P('stone', Bx(.8, .5, .8), sx * (pw / 2 + .95), .25, zf + 1.3, '#d0c8b8'); P('flat', Sp(.5, 8, 6), sx * (pw / 2 + .95), .85, zf + 1.3, '#4a8a4a', 0, 1, 1.1, 1); }   // clipped round bushes on stone tubs
      { const y = b.top + b.rh * .72; P('trunk', Cy(.04, .05, 1.6, 5), 0, y + .8, 0); P('flat', Bx(.8, .5, .03), .44, y + 1.3, 0, '#4a8a5a'); P('lamp', Sp(.08, 6, 5), 0, y + 1.64, 0); }
      nameBoard(P, 'Shell Bank', 0, 3.1, zf + 1.72, 2.6, '#f6f2ea', '#3a5a4a'); },

    /* Inn and Café: two storeys of cream plaster and dark timber, dormers, a chimney, a striped awning and tables outside */
    inn(P, s) { const b = shell(P, s, { h: 5.0, rh: 2.3, roof: 'side', wall: '#f8e6c8', roofCol: '#a8583a', trim: '#6a4428', over: .6 }), zf = b.zf, w = s.w;
      P('wood', Bx(w + .1, .2, .1), 0, 2.75, zf + .02, '#6a4428'); for (const x of [-2.2, 0, 2.2]) P('wood', Bx(.16, 2.2, .08), x, 3.9, zf + .02, '#6a4428');
      doorAt(P, -2.3, zf, 1.2, 2.1, '#8a3a2a', { pane: 1 }); windowAt(P, -4.0, 1.6, zf, .7, 1.1, { box: 2 });
      windowAt(P, 1.9, 1.5, zf, 3.6, 1.5, { bar: '#6a4428' }); awning(P, 1.9, 2.75, zf, 4.4, 1.5, '#e8604c', '#fff6e4', 8);
      for (const x of [-3.3, -1.1, 1.1, 3.3]) windowAt(P, x, 3.95, zf, .9, 1.1, { shut: '#4a8a5a', box: (x > 0) + 1 });
      for (const sx of [-1, 1]) { windowAt(P, sx * w / 2, 1.6, 0, 1.2, 1.2, { ry: sx * PI / 2 }); windowAt(P, sx * w / 2, 3.95, 0, 1, 1.1, { ry: sx * PI / 2, shut: '#4a8a5a' }); }
      for (const x of [-2.4, 2.4]) { const y = b.top + .55, z = zf - .9; P('plank', Bx(1.3, 1.0, 1.4), x, y + .4, z, '#f8e6c8'); P('shingle', KIT.gableGeo(1.7, 1.9, .7), x, y + .9, z - .9, '#a8583a'); P('plank', tri(1.3, .54), x, y + .9, z + .7, '#f8e6c8'); P('win', Bx(.7, .6, .1), x, y + .45, z + .7); P('flat', Bx(.86, .76, .06), x, y + .45, z + .68, CREAM); P('cap', KIT.gableGeo(1.36, 1.7, .56), x, y + 1.06, z - .8); }
      chimney(P, 3.6, b.top + .6, -.9, 2.5, '#c8a890');
      { const x = -2.3; P('wood', Bx(.08, .08, 1.0), x - 1.0, 3.0, zf + .5, DARK); P('wood', Bx(.9, .7, .06), x - 1.0, 2.5, zf + .9, '#f6e6b4'); P('flat', Cy(.2, .16, .22, 8), x - 1.0, 2.52, zf + .94, '#e8604c'); P('flat', To(.1, .03, 8, PI), x - .8, 2.52, zf + .94, '#e8604c', 0, 1, 1, 1, 0, -PI / 2); }   // the hanging sign: a red cup
      for (const [tx, tz, pc] of [[.7, 2.6, '#e8604c'], [3.3, 2.9, '#f0c040']]) { P('wood', Cy(.6, .6, .07, 12), tx, .8, zf + tz, '#fbf4e4'); P('trunk', Cy(.05, .07, 2.5, 6), tx, 1.25, zf + tz); P('flat', Co(1.25, .5, 8), tx, 2.6, zf + tz, pc); P('cap', Co(1.05, .42, 8), tx, 2.72, zf + tz);
        for (let i = 0; i < 3; i++) { const a = i * 2.1 + tx; P('wood', Cy(.2, .17, .45, 8), tx + Math.cos(a) * .95, .23, zf + tz + Math.sin(a) * .95, '#c89a64'); } P('flat', Cy(.08, .06, .12, 6), tx + .2, .9, zf + tz + .1, '#ffffff'); P.hit(tx, zf + tz, .7); }
      planter(P, -3.3, zf + .7, 2); planter(P, -1.3, zf + .7, 4); lampPost(P, -w / 2 - .7, zf + 1.4, 1.9); P.hit(-w / 2 - .7, zf + 1.4, .3);
      nameBoard(P, 'Driftwood Inn', 0, 5.5, zf + .75, 3.4, '#f6e6b4', '#8a3a2a'); },

    /* Info Booth: a round sunny kiosk with an open counter, a pointed striped roof and a flag */
    booth(P, s) { const r = s.w / 2; P('stone', Cy(r + .25, r + .35, .5, 12), 0, .05, 0, '#d8d0c0'); P('plank', Cy(r, r, 1.15, 12), 0, .78, 0, '#fff0b8'); P('wood', Cy(r + .22, r + .22, .12, 12), 0, 1.4, 0, '#c89a64');
      for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2 + PI / 6; P('wood', Cy(.07, .07, 1.3, 6), Math.sin(a) * (r - .05), 2.05, Math.cos(a) * (r - .05), '#e0704a'); } P('flat', new T.CylinderGeometry(r - .1, r - .1, 1.2, 10, 1, true, PI / 2, PI), 0, 2.05, 0, '#f0d08a'); P('flat', Cy(r - .1, r - .1, .04, 12), 0, 1.47, 0, '#b88858');
      for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; P('shingle', new T.ConeGeometry(r + .75, 1.5, 12, 1, true, a - PI / 12, PI / 6), 0, 3.4, 0, i % 2 ? '#e0704a' : '#fff6e4'); } P('flat', Cy(r + .75, r + .75, .1, 12), 0, 2.68, 0, '#e0704a'); P('cap', Co(r + .5, 1.15, 12), 0, 3.52, 0);
      P('lamp', Sp(.16, 8, 6), 0, 4.22, 0); P('trunk', Cy(.03, .03, .9, 5), 0, 4.6, 0); P('flat', tri(.4, .7), .36, 4.86, 0, '#4a7ac8', 0, 1, 1, 1, 0, -PI / 2);
      P('lamp', Cy(.34, .34, .08, 12), 0, 2.15, r * .1, null, 0, 1, 1, 1, PI / 2); P('flat', Bx(.1, .34, .1), 0, 2.1, r * .1 + .02, '#4a7ac8'); P('flat', Sp(.07, 6, 5), 0, 2.36, r * .1 + .02, '#4a7ac8');   // the round "i" lamp inside
      P('wood', Bx(.7, 1.1, .3), r + .75, .6, .5, '#c89a64', -.5); for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) P('flat', Bx(.17, .24, .04), r + .68 + (i - 1) * .2 + .07, .5 + j * .36, .66 - (i - 1) * .11, FLOWERS[(i + j * 3) % 6], -.5);   // the leaflet rack
      P.hit(r + .75, .5, .45); P.hit(0, 0, r + .25); nameBoard(P, 'Info Booth', 0, 2.96, r + .82, 2.3, '#fff6e4', '#c8502e'); },

    /* Tailor: rosy plaster, a plum gable with a round window, a bay of glass with a dress form, bunting of cloth scraps */
    tailor(P, s) { const b = shell(P, s, { h: 3.0, rh: 2.2, roof: 'front', wall: '#f2c8da', roofCol: '#8a5ab8', trim: '#fff4f8', skirt: '#b88ad0', over: .6 }), zf = b.zf;
      P('flat', Cy(.56, .56, .08, 14), 0, b.top + .75, zf + .02, CREAM, 0, 1, 1, 1, PI / 2); P('win', Cy(.44, .44, .1, 14), 0, b.top + .75, zf + .04, null, 0, 1, 1, 1, PI / 2); P('flat', Bx(.9, .05, .12), 0, b.top + .75, zf + .05, '#8a5ab8'); P('flat', Bx(.05, .9, .12), 0, b.top + .75, zf + .05, '#8a5ab8');
      doorAt(P, -1.7, zf, 1.1, 2.0, '#8a5ab8', { pane: 1 });
      P('plank', Bx(3.0, 2.1, .7), 1.1, 1.3, zf + .3, '#fff4f8'); P('win', Bx(2.6, 1.5, .1), 1.1, 1.45, zf + .66); for (const x of [-.44, .44]) P('flat', Bx(.06, 1.5, .12), 1.1 + x, 1.45, zf + .67, '#b88ad0'); P('shingle', Bx(3.3, .1, 1.1), 1.1, 2.5, zf + .38, '#8a5ab8', 0, 1, 1, 1, .25); P('cap', Bx(3.0, .08, .9), 1.1, 2.6, zf + .36, null, 0, 1, 1, 1, .25);
      awning(P, -1.7, 2.5, zf, 1.7, 1.0, '#b88ad0', '#fff4f8', 4);
      { const x = 3.0, z = zf + 1.6; P('trunk', Cy(.04, .05, 1.0, 5), x, .5, z); P('flat', Cy(.22, .08, .12, 6), x, .08, z, DARK); P('flat', Cy(.24, .36, .7, 10), x, 1.3, z, '#e8607a'); P('flat', Co(.5, .7, 10), x, .92, z, '#e8607a', 0, 1, -1, 1); P('flat', Sp(.11, 6, 5), x, 1.74, z, '#f6e6b4'); P.hit(x, z, .4); }   // a dress form in the latest thing
      { const x = s.w / 2 + .8, z = zf + .6; for (let i = 0; i < 3; i++) { P('wood', Cy(.28, .28, .06, 10), x, .09 + i * .5, z, '#c89a64'); P('flat', Cy(.2, .2, .42, 10), x, .32 + i * .5, z, ['#4a7ac8', '#f0c040', '#e8604c'][i]); } P('wood', Cy(.28, .28, .06, 10), x, 1.59, z, '#c89a64'); P.hit(x, z, .4); }                // giant spools of thread
      bunting(P, -s.w / 2 - .5, 3.0, zf + .75, s.w / 2 + .5, 3.0, zf + .75, 9, .35);
      for (const sx of [-1, 1]) windowAt(P, sx * s.w / 2, 1.6, -.2, 1.1, 1.1, { ry: sx * PI / 2, shut: '#b88ad0', box: 3 });
      { const y = b.top + b.rh + .1, z = zf + .3; P('lamp', To(.16, .04, 8), -.18, y + .2, z, null, 0, 1, 1, 1, 0, 0); P('lamp', To(.16, .04, 8), .18, y + .2, z); P('flat', Bx(.07, .8, .04), -.1, y + .7, z, '#c8c8d0', 0, 1, 1, 1, 0, -.25); P('flat', Bx(.07, .8, .04), .1, y + .7, z, '#c8c8d0', 0, 1, 1, 1, 0, .25); }   // scissors on the gable peak
      nameBoard(P, 'Needle & Thread', 1.1, 3.05, zf + .8, 2.9, '#fff4f8', '#7a3a9a'); },

    /* Furniture Workshop: a timber barn with a green roof, big doors standing open on a workbench, timber and finished pieces outside */
    workshop(P, s) { const b = shell(P, s, { h: 3.2, rh: 2.4, roof: 'front', wall: '#dcbc8e', roofCol: '#4a8a5a', trim: '#8a6240', over: .6 }), zf = b.zf;
      P('flat', Bx(3.0, 2.5, .1), -1.2, 1.35, zf + .02, '#2a2018'); P('wood', Bx(3.3, .22, .2), -1.2, 2.7, zf + .08, '#8a6240');
      for (const sx of [-1, 1]) { P('wood', Bx(1.5, 2.5, .1), -1.2 + sx * 2.15, 1.35, zf + .5, '#b88858', sx * -1.0); P('wood', Bx(1.5, .12, .14), -1.2 + sx * 2.15, 1.9, zf + .5, '#8a6240', sx * -1.0); P('wood', Bx(1.5, .12, .14), -1.2 + sx * 2.15, .7, zf + .5, '#8a6240', sx * -1.0); }
      P('wood', Bx(2.0, .12, .7), -1.2, .95, zf + .0, '#c89a64'); P('lamp', Bx(.2, .26, .2), -1.2, 2.2, zf + .0); P('flat', Bx(.5, .3, .3), -1.7, 1.16, zf + .1, '#e8604c'); P('wood', Bx(.7, .08, .2), -.8, 1.05, zf + .12, '#f6e6b4');
      windowAt(P, 2.5, 1.7, zf, 1.2, 1.1, { shut: '#4a8a5a' }); P('flat', Cy(.62, .62, .06, 16), 0, b.top + .8, zf + .04, '#c8c8d0', 0, 1, 1, 1, PI / 2); P('flat', Cy(.14, .14, .1, 8), 0, b.top + .8, zf + .06, '#8a6240', 0, 1, 1, 1, PI / 2); for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2; P('flat', tri(.2, .2), Math.sin(a) * .62, b.top + .8 + Math.cos(a) * .62, zf + .05, '#c8c8d0', 0, 1, 1, 1, 0, -a); }   // the saw-blade sign
      { const x = s.w / 2 + 1.1; for (let i = 0; i < 3; i++) for (let j = 0; j < 3 - i; j++) P('trunk', Cy(.22, .22, 2.6, 8), x + (j - (2 - i) / 2) * .46, .22 + i * .4, -.3, null, 0, 1, 1, 1, PI / 2); P.hit(x, -.9, .7); P.hit(x, .3, .7); }   // a stack of logs
      { const x = 2.6, z = zf + 1.7; for (const sx of [-1, 1]) { P('wood', Bx(.08, .8, .08), x + sx * .6, .38, z - .2, '#c89a64', 0, 1, 1, 1, .28); P('wood', Bx(.08, .8, .08), x + sx * .6, .38, z + .2, '#c89a64', 0, 1, 1, 1, -.28); } P('wood', Bx(1.6, .1, .14), x, .78, z, '#c89a64'); P('wood', Bx(2.2, .07, .36), x + .1, .87, z, '#f0d8a8', .12); P.hit(x, z, .75); }   // sawhorse with a plank
      { const x = .9, z = zf + 2.0; P('wood', Bx(.6, .08, .6), x, .52, z, '#e0b070'); for (const sx of [-1, 1]) for (const sz of [-1, 1]) P('wood', Bx(.08, sz < 0 ? 1.25 : .52, .08), x + sx * .26, sz < 0 ? .62 : .26, z + sz * .26, '#b88858'); P('wood', Bx(.6, .12, .06), x, 1.15, z - .26, '#e0b070'); P('wood', Bx(.6, .12, .06), x, .9, z - .26, '#e0b070'); P.hit(x, z, .42); }   // a finished chair, for sale
      for (let i = 0; i < 7; i++) P('flat', Cy(.12 + (i % 3) * .05, .14 + (i % 3) * .05, .03, 7), 1.9 + Math.sin(i * 2.3) * .9, .04, zf + 1.2 + Math.cos(i * 1.7) * .5, '#f0dca8');   // sawdust and shavings
      P('stone', Cy(.16, .16, 1.5, 8), -2.8, b.top + 1.1, -1.2, '#6a6a74'); P('stone', Co(.3, .24, 8), -2.8, b.top + 1.95, -1.2, '#4a4a54'); windowAt(P, s.w / 2, 1.7, -.8, 1.2, 1.1, { ry: PI / 2 }); windowAt(P, -s.w / 2, 1.7, 0, 1.2, 1.1, { ry: -PI / 2 });
      nameBoard(P, 'Workshop', 1.6, 3.1, zf + .72, 2.3, '#f6e6b4', '#3a6a44'); },

    /* Town Hall: cream and terracotta, a clock tower, a porch you can shelter under, flags, the family's Project Board outside */
    hall(P, s) { const b = shell(P, s, { h: 3.8, rh: 2.2, roof: 'hip', wall: '#f4e4c2', roofCol: '#b0563e', trim: '#fff8ea', skirt: '#c8a070', over: .6 }), zf = b.zf, w = s.w;
      { const ty = b.top + .6; P('plank', Bx(2.5, 3.0, 2.5), 0, ty + 1.3, 0, '#f4e4c2'); for (const sx of [-1, 1]) for (const sz of [-1, 1]) P('wood', Bx(.2, 3.0, .2), sx * 1.25, ty + 1.3, sz * 1.25, '#fff8ea'); P('wood', Bx(2.8, .18, 2.8), 0, ty + 2.8, 0, '#fff8ea');
        P('shingle', Co(2.2, 2.3, 4), 0, ty + 4.0, 0, '#b0563e', PI / 4); P('cap', Co(1.8, 1.9, 4), 0, ty + 4.25, 0, null, PI / 4); P('lamp', Sp(.16, 8, 6), 0, ty + 5.25, 0); P('trunk', Cy(.03, .03, .7, 5), 0, ty + 5.6, 0); P('flat', tri(.36, .7), .36, ty + 5.78, 0, '#e8604c', 0, 1, 1, 1, 0, -PI / 2);
        for (const [ry, dx, dz] of [[0, 0, 1.27], [PI / 2, 1.27, 0], [-PI / 2, -1.27, 0]]) { P('flat', Cy(.86, .86, .06, 16), dx, ty + 1.75, dz, '#7a4a28', ry, 1, 1, 1, PI / 2); P('win', Cy(.74, .74, .08, 16), dx, ty + 1.75, dz, null, ry, 1, 1, 1, PI / 2); const o = .06; P('flat', Bx(.07, .5, .04), dx + Math.sin(ry) * o + Math.cos(ry) * .1, ty + 1.95, dz + Math.cos(ry) * o - Math.sin(ry) * .1, '#2a1a14', ry, 1, 1, 1, 0, -.45); P('flat', Bx(.07, .66, .04), dx + Math.sin(ry) * o - Math.cos(ry) * .2, ty + 1.9, dz + Math.cos(ry) * o + Math.sin(ry) * .2, '#2a1a14', ry, 1, 1, 1, 0, .9); }
        P('win', Bx(.5, .7, .1), 0, ty + .55, 1.26); P('flat', Bx(.66, .86, .06), 0, ty + .55, 1.24, CREAM); }
      porch(P, 5.4, zf, 1.6, 2.7, '#b0563e', '#fff8ea', 4); P('stone', Bx(4.0, .14, .7), 0, -.02, zf + 2.0, '#d0c8b8'); P('wood', Bx(5.4, .1, .1), 0, 3.5, zf + 1.45, '#fff8ea'); for (let i = 0; i < 12; i++) P('wood', Bx(.07, .5, .07), -2.6 + i * 5.2 / 11, 3.25, zf + 1.45, '#fff8ea');
      doorAt(P, 0, zf, 1.7, 2.4, '#3a6a8a', { two: 1 }); for (const x of [-3.9, -2.0, 2.0, 3.9]) windowAt(P, x, 1.95, zf, .95, 1.7, { arch: 1, box: Math.abs(x) > 3 ? 1 : 0, bar: '#b0563e' });
      for (const sx of [-1, 1]) { windowAt(P, sx * w / 2, 1.95, -1.4, 1, 1.7, { ry: sx * PI / 2, arch: 1, bar: '#b0563e' }); windowAt(P, sx * w / 2, 1.95, 1.4, 1, 1.7, { ry: sx * PI / 2, arch: 1, bar: '#b0563e' }); }
      for (const sx of [-1, 1]) { const x = sx * 3.4, z = zf + 2.2; P('trunk', Cy(.05, .07, 4.2, 6), x, 2.1, z); P('lamp', Sp(.1, 6, 5), x, 4.25, z); P('flat', Bx(1.0, .62, .03), x + .55, 3.8, z, sx < 0 ? '#4a7ac8' : '#e8a040'); P('flat', Sp(.14, 6, 5), x + .55, 3.8, z + .03, '#fff6e4', 0, 1, 1, .2); P.hit(x, z, .3); planter(P, sx * 4.4, zf + .8, sx + 2); }
      nameBoard(P, 'Town Hall', 0, 3.95, zf + 1.75, 3); },

    /* Tea Hut: a low mint hut under a wide straw roof, paper lanterns, a table and cushions on the porch, a moon window */
    teaHut(P, s) { const b = shell(P, s, { h: 2.4, rh: 1.9, roof: 'hip', wall: '#d2eac4', roofCol: '#d8b070', trim: '#7a5a3a', over: 1.25 }), zf = b.zf, w = s.w;
      P('wood', Bx(w + 1.6, .24, 1.9), 0, .12, zf + .9, '#c89a64'); for (const sx of [-1, 1]) P('wood', Bx(.16, 2.3, .16), sx * (w / 2 + .6), 1.25, zf + 1.65, '#7a5a3a'); P('wood', Bx(w + 1.4, .14, .14), 0, 2.36, zf + 1.65, '#7a5a3a');
      doorAt(P, -1.0, zf, 1.0, 1.9, '#f6ecd0', { frame: '#7a5a3a' }); for (const x of [-.25, .25]) P('flat', Bx(.04, 1.9, .14), -1.0 + x, 1.0, zf + .06, '#7a5a3a'); for (const y of [.7, 1.3]) P('flat', Bx(1.0, .04, .14), -1.0, y, zf + .06, '#7a5a3a');
      P('flat', Cy(.66, .66, .08, 16), 1.05, 1.45, zf + .02, '#7a5a3a', 0, 1, 1, 1, PI / 2); P('win', Cy(.55, .55, .1, 16), 1.05, 1.45, zf + .04, null, 0, 1, 1, 1, PI / 2); P('flat', Bx(.05, 1.1, .12), 1.05, 1.45, zf + .05, '#7a5a3a'); P('flat', Bx(1.1, .05, .12), 1.05, 1.3, zf + .05, '#7a5a3a');
      for (let i = 0; i < 4; i++) { const x = -w / 2 - .2 + i * (w + .4) / 3; P('flat', Bx(.02, .26, .02), x, 2.18, zf + 1.65, DARK); P('lamp', Sp(.17, 8, 6), x, 1.95, zf + 1.65, null, 0, 1, 1.25, 1); P('flat', Cy(.07, .07, .05, 6), x, 2.15, zf + 1.65, '#e8604c'); P('flat', Cy(.07, .07, .05, 6), x, 1.75, zf + 1.65, '#e8604c'); }
      { const x = 1.0, z = zf + .95; P('wood', Cy(.5, .5, .08, 10), x, .56, z, '#8a5a3a'); P('wood', Cy(.1, .16, .3, 6), x, .38, z, '#6a4428'); P('flat', Sp(.16, 8, 6), x - .08, .72, z, '#4a8a8a', 0, 1, .8, 1); P('flat', Co(.04, .18, 5), x + .1, .74, z, '#4a8a8a', 0, 1, 1, 1, 0, -1.1); P('flat', Sp(.04, 5, 4), x - .08, .86, z, GOLD);
        for (const [dx, c] of [[-.75, '#e8604c'], [.75, '#4a7ac8']]) P('flat', Cy(.3, .3, .12, 10), x + dx, .3, z + .1, c); P('flat', Cy(.06, .05, .08, 6), x + .25, .64, z + .2, '#ffffff'); P('flat', Cy(.06, .05, .08, 6), x - .3, .64, z + .25, '#ffffff'); }
      for (const sx of [-1, 1]) windowAt(P, sx * w / 2, 1.4, 0, 1.1, .9, { ry: sx * PI / 2, bar: '#7a5a3a', frame: '#7a5a3a' });
      { const x = -w / 2 - 1.5, z = zf + .4; for (let i = 0; i < 5; i++) P('flat', Cy(.05, .06, 1.5 + (i % 3) * .5, 5), x + Math.sin(i * 2) * .3, .8 + (i % 3) * .25, z + Math.cos(i * 2.6) * .3, '#7ab04a', 0, 1, 1, 1, Math.sin(i) * .08, Math.cos(i) * .08); for (let i = 0; i < 5; i++) P('flat', Sp(.3, 6, 4), x + Math.sin(i * 2) * .4, 1.5 + (i % 3) * .45, z + Math.cos(i * 2.6) * .4, '#8ac85a', 0, 1, .5, 1); P.hit(x, z, .5); }   // bamboo
      { const x = w / 2 + 1.5, z = zf + 1.2; P('rock', Sp(.3, 6, 5), x, .2, z, '#b0a898', 0, 1, .7, 1); P('rock', Cy(.12, .16, .5, 6), x, .55, z, '#b0a898'); P('lamp', Bx(.3, .3, .3), x, .95, z); P('rock', Co(.42, .3, 4), x, 1.25, z, '#9a9288', PI / 4); P('cap', Co(.36, .24, 4), x, 1.36, z, null, PI / 4); P.hit(x, z, .4); }   // a stone lantern
      chimney(P, 1.3, b.top + .5, -.6, 1.3, '#b0a898');
      nameBoard(P, 'Tea Hut', 0, 2.62, zf + 1.72, 2.2, '#f6ecd0', '#4a6a3a'); }
  };

  /* ---------------- things that are not stand-ins: built during the first builder call ---------------- */
  let TXP = null, TXG = null;
  function boardTex(lines, bg, fg) { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d'); g.fillStyle = bg; g.beginPath(); g.roundRect(4, 4, 248, 120, 16); g.fill(); g.strokeStyle = fg; g.lineWidth = 5; g.stroke();
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; lines.forEach((l, i) => { g.font = `bold ${i ? 27 : 31}px "Trebuchet MS", sans-serif`; g.fillText(l, 128, 128 * (i + .62) / (lines.length + .3)); });
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return KIT.lam({ map: t }); }
  function paintedSign(P, dx, dz, mat, w = 1.9) { P('trunk', Cy(.06, .07, 1.5, 5), dx, .75, dz - .04); const m = KIT.sign(P.x + dx, P.y + 1.35, P.z + dz + .03, '', '#ffffff', '#ffffff', w);   // the world files it under the right chunk; then it wears our shared painted board
    if (m && m.material) { const old = m.material; if (old.map) old.map.dispose(); old.dispose(); m.geometry.dispose(); m.geometry = new T.PlaneGeometry(w, w / 2); m.material = mat; m.rotation.z = -.04; } P.hit(dx, dz, .35); return m; }
  function tripod(P, dx, dz) { for (let i = 0; i < 3; i++) { const a = i * 2.094; P('wood', Cy(.03, .03, 1.5, 4), dx + Math.sin(a) * .26, .7, dz + Math.cos(a) * .26, '#e0b040', 0, 1, 1, 1, -Math.cos(a) * .36, Math.sin(a) * .36); } P('flat', Bx(.26, .18, .2), dx, 1.46, dz, '#4a7ac8'); P('flat', Cy(.05, .05, .3, 6), dx, 1.46, dz + .16, '#2a2a3a', 0, 1, 1, 1, PI / 2); }
  function lumber(P, dx, dz, ry = .3) { for (let i = 0; i < 4; i++) P('wood', Bx(2.0, .1, .32), dx + (i % 2) * .08, .1 + i * .11, dz + ((i * 7) % 3 - 1) * .05, i % 2 ? '#e0c08a' : '#d0a870', ry + (i % 2) * .06); P('flat', Bx(.5, .34, .04), dx, .76, dz, '#e8604c'); P('trunk', Cy(.03, .03, .9, 4), dx - .22, .5, dz); }
  const landNear = (x, z, tries) => { for (const [dx, dz] of tries) { const px = x + dx, pz = z + dz; if (!W.waterAt(px, pz) && !W.blocked(px, pz) && W.H(px, pz) > .25) return [dx, dz]; } return null; };

  /* Barnaby's General Store ('general', room 'shop:general'): where the store stands beside his old stall (offsets from SPOTS.shop), its size, and its door */
  const GEN = { ax: 5.3, az: -.2, w: 6.6, d: 4.8, door: -.9 };
  function extras() {
    if (extrasDone) return; extrasDone = true; const S = W.SPOTS, k = KIT;
    TXP = boardTex(['A family project', 'coming later'], '#ffe9a8', '#7a5a1a'); TXG = boardTex(['Room to grow', 'one day…'], '#e8e4ff', '#4a3a7a');

    /* the Festival Green bandstand, on the stone dais the world lays */
    try { const s = S.green, P = frame(s.x, s.z), R = 2.3, top = .3;
      P('wood', Cy(2.5, 2.5, .2, 8), 0, top + .1, 0, '#e0c08a', PI / 8);
      for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2 + PI / 8, x = Math.sin(a) * R, z = Math.cos(a) * R; P('wood', Cy(.09, .11, 2.7, 6), x, top + 1.5, z, '#fff8ea'); P('wood', Sp(.13, 6, 5), x, top + 2.9, z, '#e8604c');
        const a2 = a + PI / 4, x2 = Math.sin(a2) * R, z2 = Math.cos(a2) * R, mx = (x + x2) / 2, mz = (z + z2) / 2, len = Math.hypot(x2 - x, z2 - z), ry = Math.atan2(-(z2 - z), x2 - x);
        if (i !== 7) { P('wood', Bx(len, .08, .08), mx, top + .95, mz, '#fff8ea', ry); for (let j = 1; j < 4; j++) P('wood', Bx(.05, .7, .05), x + (x2 - x) * j / 4, top + .58, z + (z2 - z) * j / 4, '#fff8ea'); }
        P('wood', Bx(len, .3, .06), mx, top + 2.72, mz, '#f6c8a0', ry); bunting(P, x * 1.02, top + 2.5, z * 1.02, x2 * 1.02, top + 2.5, z2 * 1.02, 3, .12); }
      for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; P('shingle', new T.ConeGeometry(3.1, 1.5, 8, 1, true, a, PI / 4), 0, top + 3.6, 0, i % 2 ? '#e8604c' : '#fff6e4', PI / 8); }
      P('cap', Co(2.7, 1.25, 8), 0, top + 3.75, 0, null, PI / 8); P('flat', Cy(3.1, 3.1, .08, 8), 0, top + 2.88, 0, '#e8604c', PI / 8); P('lamp', Sp(.2, 8, 6), 0, top + 4.5, 0); P('lamp', Sp(.15, 8, 6), 0, top + 2.6, 0);
      P('stone', Bx(1.5, .16, .8), 0, .06, 3.0, '#e4dccb'); P('stone', Bx(1.5, .3, .5), 0, .14, 2.7, '#e4dccb');
      P('wood', Bx(.05, 1.1, .05), .9, top + .75, -.6, DARK); P('wood', Bx(.5, .36, .04), .9, top + 1.3, -.58, '#fff8ea', 0, 1, 1, 1, -.2); P('wood', Cy(.34, .34, .5, 10), -.9, top + .45, -.5, '#c89a64'); P('flat', Cy(.36, .36, .04, 10), -.9, top + .72, -.5, '#fff6e4');   // a music stand and a drum
      for (const sx of [-1, 1]) for (let j = 0; j < 2; j++) { const x = sx * (4.4 + j * 0), z = 2.2 + j * 2.4; P('wood', Bx(1.6, .1, .44), x, .46, z, '#c89a64', sx * -.5); for (const e of [-.6, .6]) P('wood', Bx(.1, .44, .4), x + Math.cos(sx * .5) * e, .22, z + Math.sin(sx * .5) * e, '#8a6240', sx * -.5); P.hit(x, z, .7); }   // benches for the audience
    } catch (e) { console.error(e); }

    /* Barnaby's General Store: the world draws his old round stall (the selling hatch under the straw roof); the store
       proper is built on to its east side here, with the door you walk in by. Everything is placed from SPOTS.shop. */
    try { const s = S.shop, g = GEN, P = frame(s.x + g.ax, s.z + g.az), b = shell(P, g, { h: 3.0, rh: 1.7, roof: 'side', wall: '#ecd2a4', roofCol: '#c8603e', trim: '#7a4a28', skirt: '#8a5a3a', over: .5 }), zf = b.zf, w = g.w;
      doorAt(P, g.door, zf, 1.25, 2.15, '#3f7a6a', { pane: 1 }); awning(P, g.door, 2.6, zf, 2.0, 1.0, '#e0704a', '#fff6e4', 5);
      windowAt(P, 1.55, 1.6, zf, 1.9, 1.25, { box: 2, bar: '#7a4a28' }); windowAt(P, w / 2, 1.55, -.2, 1.3, 1.0, { ry: PI / 2, shut: '#3f7a6a' });
      for (const [x, y, c] of [[.95, 1.22, '#e8604c'], [1.35, 1.18, '#4a7ac8'], [1.75, 1.24, '#f0c040'], [2.15, 1.19, '#8cbf7a']]) P('flat', Cy(.11, .11, .3, 7), x, y, zf + .1, c);   // tins in the window
      /* outside: a barrel of brooms and nets, stacked crab pots, crates, a sack, a hanging lantern */
      barrel(P, 3.0, zf + .55, 1.05); for (let i = 0; i < 3; i++) P('wood', Cy(.025, .03, 1.5, 5), 2.95 + i * .1, 1.15, zf + .5 + (i % 2) * .08, i % 2 ? '#c89a64' : '#e0c08a', 0, 1, 1, 1, .12 - i * .1, (i - 1) * .1); P('flat', To(.2, .025, 10), 3.05, 1.9, zf + .55, '#d8e8e0', 0, 1, 1, 1, .3);
      for (const [x, y, z] of [[-2.85, .28, zf + .5], [-2.45, .28, zf + 1.0], [-2.7, .82, zf + .72]]) { P('wood', Cy(.34, .34, .5, 10), x, y, z, '#b08a5a'); for (const e of [-.22, .22]) P('flat', To(.345, .03, 10), x, y + e, z, '#4a4a54', 0, 1, 1, 1, PI / 2); P('flat', Cy(.12, .12, .52, 8), x, y, z, '#3a2a1a'); }
      P('flat', To(.18, .05, 10), -2.7, 1.12, zf + .72, '#e8dcc0', 0, 1, 1, 1, PI / 2);
      crate(P, w / 2 + .75, zf - .4, .75, .25); crate(P, w / 2 + .8, zf - .35, .5, -.3, .75, '#d8b070'); P('flat', Sp(.36, 8, 6), w / 2 + .7, .3, zf + .55, '#e8dcc0', 0, 1, .85, .9); P('flat', Co(.12, .2, 6), w / 2 + .7, .66, zf + .55, '#e8dcc0');
      P.hit(3.0, zf + .55, .45); P.hit(-2.65, zf + .72, .7); P.hit(w / 2 + .75, zf - .3, .6); P.hit(w / 2 + .7, zf + .55, .4);
      P('wood', Bx(.08, .08, .5), g.door - 1.25, 2.35, zf + .25, DARK); P('lamp', Bx(.22, .3, .22), g.door - 1.25, 2.08, zf + .45); P('flat', Co(.2, .14, 4), g.door - 1.25, 2.3, zf + .45, '#4a3020', PI / 4);
      chimney(P, 1.6, b.top + .55, -.8, 1.3, '#b8a898');
      /* a wooden fish over the door, and the name */
      P('flat', Sp(.3, 10, 7), g.door, 3.02, zf + .72, '#f0a040', 0, 1.7, .7, .3); P('flat', Co(.24, .4, 4), g.door - .66, 3.02, zf + .72, '#f0a040', 0, 1, 1, .3, 0, -PI / 2); P('flat', Sp(.05, 6, 5), g.door + .3, 3.07, zf + .82, '#2a1a14');
      nameBoard(P, 'General Store', 1.55, 2.75, zf + .2, 2.7, '#f6e6b4', '#7a4a28');
    } catch (e) { console.error(e); }

    /* the Project Board by the Town Hall: a little roof and pinned plans on the world's board */
    try { const s = S.projectBoard, P = frame(s.x, s.z); P('shingle', KIT.gableGeo(1.2, 2.5, .45), -1.25, 2.12, 0, '#b0563e', PI / 2); P('cap', KIT.gableGeo(1.0, 2.3, .36), -1.15, 2.22, 0, null, PI / 2);
      [[-.55, 1.62, '#ffffff'], [-.1, 1.7, '#bfe0ff'], [.42, 1.6, '#ffe070'], [-.4, 1.2, '#ffd0e0'], [.2, 1.18, '#ffffff'], [.62, 1.22, '#c8f0c0']].forEach(([x, y, c], i) => { if (y > 1.3) return; P('flat', Bx(.3, .26, .02), x, y, .07, c, 0, 1, 1, 1, 0, (i % 3 - 1) * .08); P('flat', Sp(.03, 5, 4), x, y + .1, .09, '#e8604c'); });
      planter(P, 1.5, .1, 1); P.hit(1.5, .1, .4); } catch (e) { console.error(e); }

    /* the Ferry Dock: ticket hut, a bell on an arch, crates, a lamp, and the ferry tied up alongside */
    try { const d = W.FERRY; if (d) { const cx = (d.x0 + d.x1) / 2;
      { const sp = landNear(d.x0 - 2.6, d.z0 - 2.2, [[0, 0], [0, -1], [0, -2], [-1, -2], [0, -3.5]]) || [0, -2], P = frame(d.x0 - 2.6 + sp[0], d.z0 - 2.2 + sp[1]);   // the ticket hut
        P('stone', Bx(2.5, .7, 2.3), 0, -.1, 0, '#d8d0c0'); P('plank', Bx(2.2, 2.2, 2.0), 0, 1.3, 0, '#8fd0c8'); for (const sx of [-1, 1]) for (const sz of [-1, 1]) P('wood', Bx(.16, 2.2, .16), sx * 1.1, 1.3, sz * 1.0, '#fff8ea');
        P('shingle', KIT.gableGeo(3.0, 3.0, 1.1), 0, 2.4, -1.5, '#e8604c'); P('plank', tri(2.2, .8), 0, 2.4, 1.0, '#8fd0c8'); P('plank', tri(2.2, .8), 0, 2.4, -1.0, '#8fd0c8', PI); P('cap', KIT.gableGeo(2.4, 2.8, .9), 0, 2.62, -1.4);
        P('flat', Bx(1.36, .96, .08), 0, 1.6, 1.01, CREAM); P('win', Bx(1.2, .8, .1), 0, 1.6, 1.03); P('wood', Bx(1.6, .1, .4), 0, 1.12, 1.15, '#c89a64'); awning(P, 0, 2.25, 1.0, 1.8, .8, '#e8604c', '#fff6e4', 4);
        P('wood', Bx(.8, 1.0, .06), 1.55, .8, .9, '#2a3a4a', -.25); P('flat', Bx(.6, .08, .02), 1.55, 1.05, .94, '#ffffff', -.25); P('flat', Bx(.5, .08, .02), 1.55, .85, .94, '#ffffff', -.25); P('flat', Bx(.56, .08, .02), 1.55, .65, .94, '#ffffff', -.25);   // the timetable, all chalk
        P.hit(0, 0, 1.5); P.hit(1.55, .9, .4); nameBoard(P, 'Tickets', 0, 2.75, 1.56, 1.6, '#fff6e4', '#c8502e'); stash.hut = { x: P.x, z: P.z };
        crate(P, -1.7, .9, .7, .2); crate(P, -1.75, .95, .5, -.3, .7); crate(P, -2.5, .4, .6, .5); barrel(P, -1.9, -.2); P.hit(-1.9, .5, 1.0); }
      { const P = frame(cx, d.z0, d.y); P('trunk', Cy(.09, .11, 2.7, 6), d.x1 - cx + .45, .9, .2); P('wood', Bx(.9, .1, .1), d.x1 - cx + .1, 2.2, .2, DARK); P('lamp', Cy(.1, .24, .32, 8), d.x1 - cx - .2, 1.9, .2); P('flat', Sp(.06, 5, 4), d.x1 - cx - .2, 1.7, .2, '#4a3020'); P('flat', Bx(.02, .2, .02), d.x1 - cx - .2, 2.1, .2, DARK);   // the bell
        const len = d.z1 - d.z0; for (const t of [.35, .7, .97]) for (const sx of [-1, 1]) { const x = sx * (d.x1 - cx - .08), z = len * t; if (sx > 0 || t > .9) { P('deckpost', Cy(.11, .13, .9, 7), x, .3, z); P('flat', Cy(.13, .13, .06, 7), x, .76, z, '#fff6e4'); } }
        P('flat', To(.26, .07, 10), d.x1 - cx - .4, .12, len * .52, '#e8dcc0', 0, 1, 1, 1, PI / 2); P('flat', To(.18, .07, 10), d.x1 - cx - .4, .22, len * .52, '#e8dcc0', 0, 1, 1, 1, PI / 2);
        P('trunk', Cy(.05, .06, 1.9, 5), -(d.x1 - cx) + .15, .95, len - .3); P('lamp', Bx(.22, .28, .22), -(d.x1 - cx) + .15, 2.0, len - .3); P('flat', Co(.22, .16, 4), -(d.x1 - cx) + .15, 2.22, len - .3, '#4a3020', PI / 4);
        /* the ferry "Marigold Belle": tied up on the east side, engine cold */
        const fx = d.x1 - cx + 1.75, fz = len * .7, F = frame(cx + fx, d.z0 + fz, 0), hl = 5.2;
        F('plank', Bx(2.5, 1.2, hl), 0, .15, 0, '#fff8ea'); F('plank', Cy(1.443, 1.443, 1.2, 3), 0, .15, hl / 2 + .72, '#fff8ea'); F('flat', Bx(2.56, .22, hl + .02), 0, .62, 0, '#e8604c'); F('flat', Cy(1.48, 1.48, .22, 3), 0, .62, hl / 2 + .73, '#e8604c'); F('flat', Bx(2.56, .3, hl + .02), 0, -.2, 0, '#3a6a8a');
        F('wood', Bx(2.3, .06, hl), 0, .78, 0, '#e0c08a'); F('wood', Cy(1.3, 1.3, .06, 3), 0, .78, hl / 2 + .66, '#e0c08a');
        F('plank', Bx(1.8, 1.3, 2.0), 0, 1.45, -1.2, '#fff8ea'); F('shingle', Bx(2.2, .12, 2.5), 0, 2.16, -1.15, '#e8604c'); F('cap', Bx(2.0, .1, 2.3), 0, 2.26, -1.15); for (const sx of [-1, 1]) { F('win', Bx(.08, .5, 1.3), sx * .9, 1.6, -1.2); F('flat', To(.24, .07, 10), sx * .95, 1.15, -.5, sx > 0 ? '#e8604c' : '#fff6e4', PI / 2); } F('win', Bx(1.2, .5, .08), 0, 1.6, -.2);
        F('flat', Cy(.26, .3, 1.0, 10), 0, 2.7, -1.5, '#e8604c'); F('flat', Cy(.28, .28, .2, 10), 0, 3.1, -1.5, '#2a2a3a'); F('wood', Bx(1.0, .08, .4), 0, 1.02, 1.4, '#c89a64'); F('wood', Bx(1.0, .08, .4), 0, 1.02, .5, '#c89a64');
        for (const sx of [-1, 1]) for (const z of [.2, 2.4]) F('wood', Cy(.04, .04, 1.3, 5), sx * 1.1, 1.45, z, '#fff8ea'); awning(F, 0, 2.2, .2, 2.4, 2.3, '#f0c040', '#fff6e4', 6);
        F('trunk', Cy(.03, .03, 1.2, 4), 0, 1.4, hl / 2 + 1.5); F('flat', tri(.34, .6), .3, 1.86, hl / 2 + 1.5, '#4a7ac8', 0, 1, 1, 1, 0, -PI / 2);
        for (const z of [-1.9, 2.0]) F('flat', Cy(.03, .03, 1.1, 4), -1.55, .72, z, '#e8dcc0', 0, 1, 1, 1, 0, PI / 2 - .25); for (const z of [-2.2, 0, 2.2]) F.hit(0, z, 1.5); F.hit(0, 3.4, 1.0); }
    } } catch (e) { console.error(e); }

    /* tidy fenced empty lots on Makers' Row */
    try { S.grow.lots.forEach((p, i) => { const P = frame(p.x, p.z), h = 2.65; fence(P, -h, -h, h, -h); fence(P, -h, -h, -h, h); fence(P, h, -h, h, h); fence(P, -h, h, h, h, CREAM, 1.5);
      if (i === 0) { P('wood', Bx(.9, .34, .5), .9, .4, -.8, '#4a8a5a', .5); P('wood', Cy(.2, .2, .08, 8), 1.3, .2, -.45, DARK, .5, 1, 1, 1, PI / 2); P('wood', Bx(.9, .05, .05), .45, .45, -1.2, '#c89a64', .5); P('flat', Sp(.3, 6, 4), .9, .6, -.8, '#8a6a4a', 0, 1, .5, 1); }   // a wheelbarrow of earth
      if (i === 1) { tripod(P, -1.1, -.6); }
      if (i === 2) { for (let j = 0; j < 6; j++) P('stone', Bx(.4, .2, .22), -.9 + (j % 3) * .43, .12 + Math.floor(j / 3) * .21, -.7 + Math.floor(j / 3) * .05, '#c88a6a'); lumber(P, .8, .4, 1.2); }
      for (let j = 0; j < 4; j++) P('flat', Sp(.09, 5, 4), Math.sin(j * 3 + i) * 1.6, .1, Math.cos(j * 2 + i) * 1.6, FLOWERS[(j + i) % 6]); }); } catch (e) { console.error(e); }

    /* family projects: surveyor's tripod, a stack of timber and the painted sign */
    try { const PL = S.plots; for (const key in PL) { const p = PL[key]; let bx = p.x, bz = p.z;
      if (key === 'bridge') { let best = 1e9; for (let x = p.x - 8; x < p.x + 8; x += .25) { const dd = W.riverDist(x, p.z)[0]; if (dd < best) { best = dd; bx = x; } } bx += W.riverW(p.z) + 4.2; bz = p.z - 1.2; }
      const hw = (p.w || 3) / 2, hd = (p.d || 3) / 2, sp = landNear(bx, bz, [[-hw - 1.4, hd + 1], [hw + 1.6, hd + 1.2], [-hw - 1.6, 0], [hw + 1.6, 0], [0, hd + 2.4], [0, -hd - 1.6], [2.4, 2.4]]); if (!sp) continue;
      const P = frame(bx + sp[0], bz + sp[1]), sg = paintedSign(P, 0, 0, TXP), props = [['tripod', P.x + 1.3, P.y, P.z - .5]]; if (p.w) { const lp = landNear(p.x, p.z, [[hw * .2, -hd * .3]]); if (lp) props.push(['lumber', p.x + lp[0], k.H(p.x + lp[0], p.z + lp[1]), p.z + lp[1]]); }
      POINTS.push({ x: P.x, z: P.z + .5, r: 2.2, label: 'Read', k: 'plot', id: key, name: p.label, sign: sg, state: 'later', props }); if (PLOT_WANT[key]) setPlot(key, PLOT_WANT[key]); } } catch (e) { console.error(e); }

    /* room to grow: a cart at the Old Mine, finger-posts for the Far Isle and Hidden Cove */
    try { const GR = S.grow;
      { const p = GR.mine, z = W.cliffZ(p.x) + .75, P = frame(p.x, z + 2.3); for (const sx of [-1, 1]) P('flat', Bx(.07, .07, 3.4), sx * .36, .06, 0, '#6a6a74'); for (let i = 0; i < 6; i++) P('wood', Bx(1.0, .06, .16), 0, .03, -1.5 + i * .6, '#8a6240');
        P('wood', Bx(.9, .5, 1.1), 0, .5, .5, '#8a6a4a'); for (const sx of [-1, 1]) for (const sz of [-1, 1]) P('flat', Cy(.16, .16, .06, 8), sx * .42, .18, .5 + sz * .34, '#4a4a54', 0, 1, 1, 1, 0, PI / 2); for (let i = 0; i < 4; i++) P('rock', Sp(.2, 5, 4), -.2 + (i % 2) * .4, .82, .25 + (i > 1 ? .45 : 0), i === 2 ? '#c8a8ff' : '#9a9288');
        P('trunk', Cy(.05, .06, 1.6, 5), -1.9, .8, -1.2); P('lamp', Bx(.2, .26, .2), -1.9, 1.5, -1.0); P.hit(0, .5, .8); paintedSign(P, 2.1, .2, TXG); POINTS.push({ x: P.x + 2.1, z: P.z + .7, r: 2.4, label: 'Read', k: 'grow', id: 'mine', name: p.label }); }
      const post = (x, z, text, col, toX, toZ, id, name) => { const P = frame(x, z), a = Math.atan2(toX - x, toZ - z); P('trunk', Cy(.07, .09, 2.3, 6), 0, 1.15, 0); P('wood', Bx(1.5, .34, .06), Math.sin(a) * .6, 1.95, Math.cos(a) * .6, col, a - PI / 2); P('wood', Co(.2, .3, 3), Math.sin(a) * 1.45, 1.95, Math.cos(a) * 1.45, col, a - PI / 2, 1, 1, .2, 0, -PI / 2); P('cap', Co(.14, .12, 6), 0, 2.36, 0);
        P.hit(0, 0, .3); paintedSign(P, .9, .5, TXG, 1.5); POINTS.push({ x: x + .5, z: z + .7, r: 2.4, label: 'Read', k: 'grow', id, name }); };
      { const p = GR.hiddenCove, sp = landNear(p.x, p.z, [[-3, 0], [-3, 2], [-4, -1], [-5, 0], [-6, 1], [-8, 0]]); if (sp) post(p.x + sp[0], p.z + sp[1], 'Hidden Cove', '#c8a8ff', p.x + 6, p.z, 'hiddenCove', p.label); }
      { const p = GR.farIsle, c = S.plaza; let fx = null, fz = null; for (let t = .05; t < 1; t += .01) { const x = p.x + (c.x - p.x) * t, z = p.z + (c.z - p.z) * t; if (W.islandInland(x, z) > 3.5 && !W.waterAt(x, z) && !W.blocked(x, z)) { fx = x; fz = z; break; } }
        if (fx != null) post(fx, fz, 'Far Isle', '#c8a8ff', p.x, p.z, 'farIsle', p.label); }
    } catch (e) { console.error(e); }

    /* the Hot Spring: a changing screen, a little deck with a stool and a bucket, a stone lantern, towels on a rail */
    try { const h = W.HOT, P = frame(h.x, h.z), R = h.r + 1.9;
      for (let i = 0; i < 4; i++) { const x = -R - .1 + i * .02, z = -1.6 + i * .8; P('wood', Bx(.08, 1.9, .76), x, 1.0, z, i % 2 ? '#d8b070' : '#c89a64', (i % 2 ? .35 : -.35)); } P.hit(-R, -1.0, .7); P.hit(-R, .2, .7);
      P('wood', Bx(2.4, .16, 1.5), R + .2, .1, .4, '#c89a64', .2); P('wood', Cy(.22, .2, .4, 8), R + .5, .4, .2, '#8a6240'); P('wood', Cy(.2, .16, .3, 8), R - .3, .33, .9, '#e0c08a'); P('flat', Cy(.17, .17, .02, 8), R - .3, .46, .9, '#bfe8f0');
      for (const dz of [-.7, .7]) P('trunk', Cy(.04, .05, 1.3, 5), R + 1.2, .65, -1.6 + dz); P('wood', Bx(.05, .05, 1.6), R + 1.2, 1.25, -1.6, DARK); P('flat', Bx(.06, .6, .5), R + 1.2, .98, -1.9, '#ffffff'); P('flat', Bx(.06, .5, .5), R + 1.2, 1.02, -1.3, '#8fd0c8'); P.hit(R + 1.2, -1.6, .6);
      { const x = -1.2, z = R + .5; P('rock', Sp(.34, 6, 5), x, .2, z, '#b0a898', 0, 1, .7, 1); P('rock', Cy(.13, .18, .6, 6), x, .6, z, '#b0a898'); P('lamp', Bx(.34, .32, .34), x, 1.05, z); P('rock', Co(.48, .32, 4), x, 1.37, z, '#9a9288', PI / 4); P('cap', Co(.4, .26, 4), x, 1.5, z, null, PI / 4); P.hit(x, z, .4); }
      POINTS.push({ x: h.x + 1.2, z: h.z + h.r + 1.3, r: 1.8, label: 'Rest', k: 'spring', cx: h.x, cz: h.z }); } catch (e) { console.error(e); }

    /* viewpoints: a railing on the seaward side, a spyglass on a stand, a small cairn */
    try { for (const [key, name] of [['gullsRest', "Gull's Rest"], ['lookoutCave', 'Cave Lookout'], ['summit', 'Cloudtop Summit']]) { const s = S[key], c = S.plaza, P = frame(s.x, s.z, W.walkH(s.x, s.z)); let a = Math.atan2(s.x - c.x, s.z - c.z), near = 1e9;
      for (let i = 0; i < 24; i++) { const b = i / 24 * PI * 2; for (let r = 4; r < 70; r += 3) if (W.islandInland(s.x + Math.sin(b) * r, s.z + Math.cos(b) * r) < 0) { if (r < near) { near = r; a = b; } break; } }   // face the nearest open sea
      const pts = []; for (let i = -3; i <= 3; i++) { const b = a + i * .3, x = Math.sin(b) * 3.0, z = Math.cos(b) * 3.0; if (W.blocked(s.x + x * .8, s.z + z * .8) || W.waterAt(s.x + x, s.z + z)) { pts.push(null); continue; } pts.push([x, z, W.walkH(s.x + x, s.z + z) - P.y]); }
      pts.forEach((p, i) => { if (!p) return; P('wood', Cy(.07, .09, 1.0, 6), p[0], p[2] + .5, p[1], '#c89a64'); P('cap', Co(.1, .1, 6), p[0], p[2] + 1.05, p[1]); P.hit(p[0], p[1], .3); const q = pts[i + 1]; if (q) { const len = Math.hypot(q[0] - p[0], q[1] - p[1]); for (const hh of [.5, .9]) P('wood', Bx(len, .07, .06), (p[0] + q[0]) / 2, (p[2] + q[2]) / 2 + hh, (p[1] + q[1]) / 2, '#e0c08a', Math.atan2(-(q[1] - p[1]), q[0] - p[0]), 1, 1, 1, 0, Math.atan2(q[2] - p[2], len)); } });
      { const x = Math.sin(a + .25) * 1.9, z = Math.cos(a + .25) * 1.9, y = W.walkH(s.x + x, s.z + z) - P.y; P('trunk', Cy(.05, .07, 1.2, 6), x, y + .6, z); P('lamp', Cy(.07, .1, .7, 8), x + Math.sin(a) * .1, y + 1.3, z + Math.cos(a) * .1, null, a, 1, 1, 1, PI / 2 - .15); P.hit(x, z, .3); }
      { const x = Math.sin(a - 1.9) * 2.2, z = Math.cos(a - 1.9) * 2.2, y = W.walkH(s.x + x, s.z + z) - P.y; for (let i = 0; i < 4; i++) P('rock', Sp(.34 - i * .07, 6, 5), x + (i % 2) * .04, y + .16 + i * .26, z, '#b0a898', i, 1, .7, 1); P.hit(x, z, .4); }
      POINTS.push({ x: s.x + Math.sin(a) * 1.3, z: s.z + Math.cos(a) * 1.3, r: 2.3, label: 'Look out', k: 'view', id: key, name, a }); } } catch (e) { console.error(e); }

    for (const b of S.benches) POINTS.push({ x: b.x, z: b.z + .85, r: 1.5, label: 'Sit', k: 'bench', bx: b.x, bz: b.z });
    POINTS.push({ x: S.projectBoard.x, z: S.projectBoard.z + .8, r: 2, label: 'Read', k: 'board' });
  }

  /* A plot's painted sign follows its family project (projects.js calls setPlot): 'later' (the pencil sign), 'now' (the family
     is building it), 'plan' (its turn has come but the builders are still drawing it up) or 'built'. Four small shared
     boards at most, each painted the first time it is needed; a state asked for before the sign exists is kept and worn then. */
  const PLOT_TX = {}, PLOT_WANT = {}, PLOT_WORDS = { now: [['The family is', 'building this'], '#d8f0c4', '#2f6a2a'], plan: [['Plans being', 'drawn up…'], '#e4ecf8', '#3a4a7a'], built: [['Built by', 'the family'], '#ffe28a', '#7a4a1a'] };
  function setPlot(key, state) { if (!PLOT_WORDS[state]) state = 'later'; PLOT_WANT[key] = state; const p = POINTS.find(q => q.k === 'plot' && q.id === key); if (!p || !p.sign || p.state === state || !KIT) return;
    const mat = state === 'later' ? TXP : PLOT_TX[state] || (PLOT_TX[state] = boardTex(...PLOT_WORDS[state])); if (!mat) return; p.sign.material = mat; p.state = state; if (p.prop) p.prop.visible = state !== 'built' && !(W.projectState && W.projectState(key) === 'built'); }
  /* Other modules put a button on a greeter's talk; the greeter keeps their own lines. fn(greeter) returns null, one button
     { t, go, p }, a list of buttons, or { line, buttons } to also choose what they say this time. */
  const TALK = {};
  function setTalk(key, fn) { if (typeof fn === 'function') (TALK[key] = TALK[key] || []).push(fn); }

  /* register: the stand-ins are replaced as the island is built */
  const POINTS = [];        // places with a small moment or a sign to read: { x, z, r, label, k, ... }
  const OFF = /[?&]nobld\b/.test(location.search);   // debug: ?nobld shows the plain stand-ins again, to compare draw calls
  if (W && W.addBuilding && !OFF) for (const name in BUILD) W.addBuilding(name, (group, spot, kit) => { KIT = kit; stash[name] = group; if (!stash._any) stash._any = group; const s = W.SPOTS[name], P = frame(s.x, s.z);
    try { BUILD[name](P, s); } catch (e) { console.error(e); if (window.NNSafe && NNSafe.oops) NNSafe.oops(e, 'buildings:' + name); } if (!extrasDone) try { extras(); } catch (e) { console.error(e); } });

  /* ================= the greeters ================= */
  let GMAT = null;
  function critter(o) { const ps = [], add = (geo, col, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => ps.push({ geo, m: W.M4(x, y, z, ry, sx, sy, sz, rx, rz), c: C(col) });
    const br = o.br || .44, bh = o.bh || .82, hr = o.hr || .42, hy = o.hy || 1.7, fur = o.fur, pale = o.pale || '#f6ead0', dk = '#2a1a14';
    add(new T.CapsuleGeometry(br, o.bl == null ? .5 : o.bl, 5, 12), fur, 0, bh, 0); add(Sp(br * .86, 12, 9), pale, 0, bh - .04, br * .36, 1, 1.2, .7);
    add(Sp(hr, 14, 11), fur, 0, hy, 0, o.hw || 1, o.hh || 1, 1);
    for (const s of [-1, 1]) { add(Sp(.13, 7, 5), o.feet || fur, s * .2, .07, .1, 1.2, .5, 1.6); add(new T.CapsuleGeometry(.08, .28, 4, 8), fur, s * (br + .05), bh + .2, .08, 1, 1, 1, 0, 0, s * .5);
      const ex = s * (o.ex || .16), ey = hy + (o.ey || .07), ez = hr * .88; if (o.disc) add(Sp(.17, 10, 7), pale, ex * 1.15, ey, ez - .06, 1, 1, .4); add(Sp(o.er || .07, 8, 6), dk, ex, ey, ez); add(Sp(.022, 5, 4), '#ffffff', ex + .025, ey + .03, ez + .06);
      if (!o.beak) add(Sp(.07, 6, 5), '#f09a86', s * hr * .68, hy - .1, hr * .66, 1, .6, .5); }
    if (o.mask) { add(Sp(hr * 1.02, 12, 9), o.mask, 0, hy + .02, .02, .3, 1, 1); }
    if (o.patch) for (const s of [-1, 1]) add(Sp(.16, 8, 6), o.patch, s * .17, hy + .09, hr * .78, 1, .9, .5);
    if (o.beak) { const b = o.beak; add(Co(b.r || .1, b.l || .34, 8), b.col || '#f0a040', 0, hy - .04 + (b.dy || 0), hr * .9 + (b.l || .34) * .42, 1, 1, b.flat || 1, PI / 2 + (b.tilt || 0)); }
    else { add(Sp(.2, 10, 8), o.muz || pale, 0, hy - .1, hr * .8, o.long ? 1.05 : 1.3, .8, o.long ? 1.5 : .85); add(Sp(.065, 7, 5), o.nose || dk, 0, hy - .04, hr * .8 + (o.long ? .3 : .17));
      if (o.teeth) add(Bx(.11, .1, .03), '#ffffff', 0, hy - .22, hr * .8 + .13); if (o.whisk) for (const s of [-1, 1]) for (const kk of [0, 1]) add(Cy(.008, .008, .36, 3), '#f8f0e0', s * .3, hy - .1 - kk * .06, hr * .78, 1, 1, 1, 0, 0, PI / 2 + s * (kk ? -.15 : .15)); }
    const E = o.ears; for (const s of [-1, 1]) {
      if (E === 'round') { add(Sp(.14, 8, 6), fur, s * hr * .72, hy + hr * .78, -.02, 1, 1, .5); add(Sp(.08, 6, 5), o.inner || '#f0b8a8', s * hr * .72, hy + hr * .78, .03, 1, 1, .4); }
      else if (E === 'point') { add(Co(.15, .34, 6), fur, s * hr * .62, hy + hr * .95, -.02, 1, 1, .6, 0, 0, -s * .28); add(Co(.08, .2, 5), o.inner || dk, s * hr * .62, hy + hr * .94, .04, 1, 1, .5, 0, 0, -s * .28); }
      else if (E === 'long') { add(new T.CapsuleGeometry(.09, .5, 4, 8), fur, s * .17, hy + hr + .28, -.04, 1, 1, .6, -.1, 0, -s * .16); add(new T.CapsuleGeometry(.045, .4, 3, 6), o.inner || '#f4b8c0', s * .17, hy + hr + .28, .0, 1, 1, .5, -.1, 0, -s * .16); }
      else if (E === 'tuft') add(Co(.09, .26, 5), fur, s * hr * .7, hy + hr * .9, 0, 1, 1, .6, 0, 0, -s * .5);
      else if (E === 'tiny') add(Sp(.08, 6, 5), fur, s * hr * .8, hy + hr * .55, -.05);
      else if (E === 'big') { add(Sp(.22, 10, 7), fur, s * hr * .85, hy + hr * .7, -.03, 1, 1, .35); add(Sp(.15, 8, 6), o.inner || '#f4b8c0', s * hr * .85, hy + hr * .7, .02, 1, 1, .3); } }
    const TL = o.tail; if (TL === 'bushy') { add(Sp(.26, 10, 8), fur, 0, .72, -br - .16, .85, 1.7, .9, -.45); add(Sp(.16, 8, 6), o.tip || pale, 0, 1.12, -br - .34, .85, 1, .9); }
    else if (TL === 'curl') { add(Sp(.24, 10, 8), fur, 0, .7, -br - .12, .8, 1.6, .8, -.2); add(Sp(.22, 10, 8), fur, 0, 1.2, -br - .1, .8, 1, 1); }
    else if (TL === 'flat') { add(Sp(.3, 10, 7), o.tip || '#5a4030', 0, .14, -br - .34, 1, .2, 1.6); }
    else if (TL === 'stub') add(Sp(.13, 7, 5), o.tip || pale, 0, .5, -br - .02);
    else if (TL === 'thin') add(Co(.05, .9, 5), o.tip || '#e8b0a8', 0, .3, -br - .36, 1, 1, 1, -1.9);
    else if (TL === 'cat') { add(new T.CapsuleGeometry(.06, .7, 4, 6), fur, .12, .62, -br - .16, 1, 1, 1, -.5, 0, .3); }
    else if (TL === 'fan') add(Co(.22, .5, 6), o.tip || fur, 0, .7, -br - .2, 1, 1, .4, -2.2);
    if (o.wings) for (const s of [-1, 1]) add(Sp(.3, 9, 7), o.wings, s * (br + .02), bh + .08, -.06, .35, 1.25, 1.1, 0, 0, s * .12);
    if (o.spikes) for (let i = 0; i < 22; i++) { const a = (i % 6) / 5 * 2.2 - 1.1, r = Math.floor(i / 6), y = .5 + r * .42 + (i % 2) * .1, R = r < 2 ? br : hr; add(Co(.085, .34, 5), o.spikes, Math.sin(a) * R * .95, y + (r >= 2 ? .25 : 0), -Math.cos(a) * R * .95, 1, 1, 1, -1.2 + r * .25, a * .6, 0); }
    if (o.stripes) for (let i = 0; i < 3; i++) add(Sp(.09, 6, 5), o.stripes, 0, hy + hr * (.86 - i * .0), -.1 - i * .12 + .12, 2.4 - i * .5, .3, .5);
    if (o.apron) { add(Bx(br * 1.45, .66, .06), o.apron, 0, bh - .12, br * .97, 1, 1, 1, -.08); add(Bx(br * .8, .3, .06), o.apron, 0, bh + .34, br * .84, 1, 1, 1, -.3); if (o.pocket) add(Bx(br * .7, .22, .04), o.pocket, 0, bh - .2, br * .97 + .04, 1, 1, 1, -.08); }
    if (o.scarf) add(To(Math.min(br, hr) * .72, .07, 12), o.scarf, 0, hy - hr * .82, .02, 1, 1, 1, PI / 2);
    if (o.sash) add(Bx(br * 2.1, .16, .06), o.sash, 0, bh + .12, br * .93, 1, 1, 1, -.08, 0, .7);
    if (o.bow) { for (const s of [-1, 1]) add(Co(.1, .2, 4), o.bow, s * .1, hy - hr * .92, hr * .7, 1, 1, .5, 0, 0, s * PI / 2); add(Sp(.05, 5, 4), o.bow, 0, hy - hr * .92, hr * .72); }
    const top = hy + hr * (o.hh || 1), H = o.hat, hc = o.hatCol || '#e8604c';
    if (H === 'knit') { add(Dome(hr * 1.03), hc, 0, hy + hr * .42, 0); add(To(hr * .95, .07, 14), '#fbf6ea', 0, hy + hr * .46, 0, 1, 1, 1, PI / 2); add(Sp(.12, 7, 5), '#fbf6ea', 0, top + .22, 0); }
    else if (H === 'visor') { add(To(hr * .98, .05, 14), hc, 0, hy + hr * .42, 0, 1, 1, 1, PI / 2 - .1); add(new T.CylinderGeometry(hr * .95, hr * .95, .04, 12, 1, false, -1.2, 2.4), hc, 0, hy + hr * .4, hr * .5, 1, 1, 1.1, .12); }
    else if (H === 'captain') { add(Cy(hr * .92, hr * .78, .22, 14), '#fbf6ea', 0, top + .04, 0); add(Cy(hr * .8, hr * .8, .1, 14), '#22324a', 0, top - .1, 0); add(new T.CylinderGeometry(hr * .78, hr * .78, .04, 10, 1, false, -1.3, 2.6), '#22324a', 0, top - .14, hr * .42); add(Sp(.07, 6, 5), GOLD, 0, top + .0, hr * .8, 1, 1, .4); }
    else if (H === 'beret') { add(Sp(hr * .86, 12, 8), hc, .08, top - .04, -.02, 1.1, .34, 1.1, 0, 0, -.22); add(Cy(.025, .025, .12, 4), hc, .08, top + .13, 0); }
    else if (H === 'hard') { add(Dome(hr * .98), hc, 0, hy + hr * .46, 0, 1, .85, 1); add(Cy(hr * 1.08, hr * 1.08, .05, 14), hc, 0, hy + hr * .48, .08); add(Bx(.1, .1, hr * 1.9), hc, 0, top + .04, 0); }
    else if (H === 'top') { add(Cy(hr * .58, hr * .54, .5, 12), hc, 0, top + .16, 0); add(Cy(hr * .9, hr * .9, .05, 14), hc, 0, top - .08, 0); add(Cy(hr * .56, hr * .56, .1, 12), '#c84a3a', 0, top - .0, 0); }
    else if (H === 'cosy') { add(Dome(hr * .86), hc, 0, top - .2, 0, 1, 1.05, 1); for (let i = 0; i < 6; i++) add(Sp(.06, 5, 4), '#fff6e4', Math.sin(i * 1.05) * hr * .82, top - .16, Math.cos(i * 1.05) * hr * .82); add(Sp(.1, 7, 5), '#fff6e4', 0, top + .14, 0); }
    else if (H === 'boater') { add(Cy(hr * 1.05, hr * 1.05, .05, 16), '#f4e19a', 0, top - .1, 0); add(Cy(hr * .62, hr * .64, .22, 14), '#f4e19a', 0, top + .02, 0); add(Cy(hr * .65, hr * .66, .08, 14), hc, 0, top - .04, 0); }
    else if (H === 'towel') { add(Bx(hr * 1.1, .12, hr * .9), '#ffffff', 0, top + .02, 0, 1, 1, 1, 0, .2); add(Bx(hr * 1.0, .1, hr * .8), '#bfe8f0', 0, top + .12, 0, 1, 1, 1, 0, -.1); }
    else if (H === 'mob') { add(Sp(hr * .8, 12, 8), '#ffffff', 0, top - .08, -.06, 1.1, .5, 1.1); add(To(hr * .78, .06, 14), '#ffffff', 0, top - .2, -.06, 1, 1, 1, PI / 2); add(To(hr * .5, .035, 12), hc, 0, top - .12, -.06, 1, 1, 1, PI / 2); }
    else if (H === 'info') { add(Dome(hr * .9), hc, 0, top - .2, 0, 1, .8, 1); add(new T.CylinderGeometry(hr * .8, hr * .8, .04, 10, 1, false, -1.2, 2.4), hc, 0, top - .18, hr * .5); add(Sp(.11, 8, 6), '#ffffff', 0, top + .04, hr * .62, 1, 1, .4); }
    const g = new T.Group(), B = new T.Group(); g.add(B); g.userData = { kind: 'greeter', body: B };
    const m = new T.Mesh(W.merge(ps), GMAT || (GMAT = new T.MeshLambertMaterial({ vertexColors: true }))); m.castShadow = true; B.add(m); g.scale.setScalar((o.s || 1.25) * .92); g.userData.top = (top + (H ? .45 : .2)) ; return g; }

  /* the roster. Every name, animal and line here is ours; the owner may rename anyone. */
  const WHO = {
    tackle: { name: 'Bramble', at: [2.2, 1.9], look: { fur: '#5a5a62', pale: '#f4f0e6', mask: '#f8f8f4', ears: 'round', tail: 'stub', long: 1, hat: 'knit', hatCol: '#3f6fb0', apron: '#22324a', pocket: '#3f6fb0', br: .5, s: 1.3 },
      lines: ["Mornin'. Bramble's the name. If it goes in the water, it's on my shelf: lures, kits, the lot.", "Rods on the wall, lures in the drawer. Barnaby keeps the bait these days.", "A line is only as good as its knot. Step inside and have a look around, no hurry."],
      inside: ["Rods on the wall, lures in the drawer, kits on the table. Walk up to anything for a closer look.", "That stove has been lit since the first frost I ever saw. Warm your hands a while.", "Take your time. A rod should feel right before it is yours."] },
    bank: { name: 'Penny Thistle', at: [3.5, 2.5], look: { fur: '#c8a070', pale: '#f6ead0', spikes: '#7a5a3a', ears: 'tiny', long: 1, hat: 'visor', hatCol: '#4a8a5a', bow: '#4a8a5a', hr: .44, s: 1.1 },
      lines: ["Welcome to the Shell Bank! The vault isn't open yet. Soon you can keep your shells safe here and watch them grow a little.", "I have counted the shelves twice and the pencils three times. Savings books are coming, one for each of you.", "A shell saved is a shell... well, saved. Do come back soon."] },
    inn: { name: 'Rosalind', at: [-3.7, 1.9], look: { fur: '#e8d8c8', pale: '#fffaf2', ears: 'long', tail: 'stub', teeth: 1, hat: 'mob', hatCol: '#e8607a', apron: '#fffaf2', pocket: '#f4b8c0', s: 1.25 },
      lines: ["The beds are aired and the kettle's on, dear, but no guests just yet. Visitors from across the sea will stay here soon.", "When the ferry runs again, this is where travellers will rest. Some of them only come on special days, I'm told!", "The café is nearly ready. I am still choosing between seven kinds of bun."] },
    booth: { name: 'Dot', at: [-2.3, 1.2], look: { fur: '#b8b0a8', pale: '#fff4ec', ears: 'big', tail: 'thin', whisk: 1, nose: '#f09a86', hat: 'info', hatCol: '#e0704a', scarf: '#4a7ac8', br: .36, hr: .4, bh: .7, hy: 1.42, bl: .34, s: 1.0 },
      lines: ["Hello hello! This is the Info Booth! Soon you can ask me anything at all about the island, and I will know. Probably!", "I am still learning the whole island by heart. Come back and quiz me soon.", "Lost? The square is just north, the pier is south, and I am right here."] },
    ferry: { name: 'Skipper Gus', at: null, look: { fur: '#fbfbf8', pale: '#ffffff', wings: '#9aa4b0', beak: { r: .1, l: .46, col: '#f0b030', flat: .7 }, feet: '#f0a040', tail: 'fan', tip: '#9aa4b0', hat: 'captain', scarf: '#e8604c', bl: .4, s: 1.12 },
      lines: ["Ahoy. The ferry's tied up till her engine is mended. One day she'll bring visitors in, and carry you off to far shores.", "There's an isle out west that isn't on my chart yet. Give it time.", "That bell rings when a boat is due. She's been quiet a while. Won't be for long."] },
    tailor: { name: 'Fennel', at: [-3.2, 2.4], look: { fur: '#e8843c', pale: '#fff6ea', ears: 'point', inner: '#3a2a22', tail: 'bushy', tip: '#fff6ea', long: 1, muz: '#fff6ea', hat: 'beret', hatCol: '#8a5ab8', scarf: '#f0c040', s: 1.25 },
      lines: ["Darling, come in! Hats, outfits, little extras. Try anything on, there's no charge for looking.", "Visitors from away will bring fashions nobody here has seen. I can hardly wait to copy them. Lovingly.", "That colour on you? Yes. But let us try one more, to be sure."],
      inside: ["Welcome in, darling! Everything on a stand is for sale today, and the mirror is in the corner.", "The stands change every morning. If you miss a piece, it comes round again.", "Stand by the mirror and I shall say only kind things. Mostly."] },
    workshop: { name: 'Oakley', at: [3.4, 3.2], look: { fur: '#8a5a3a', pale: '#e8c8a0', ears: 'round', tail: 'flat', teeth: 1, hat: 'hard', hatCol: '#f0c040', apron: '#6a7a4a', pocket: '#c89a64', br: .5, s: 1.3 },
      lines: ["Mind the sawdust! Chairs, tanks, lamps, shelves. If it is for your nook, I make it right here.", "One day I'll build bigger things than chairs. Bridges. A lift. Don't tell the Mayor I said so, it's a surprise for everybody.", "Measure twice, nibble once. Step in and have a look at what's finished."],
      inside: ["Mind the shavings! Everything set out on the floor today is for sale.", "Tanks along the back, samples by the door, and my drawing desk right here for when your home wants to grow.", "New pieces on the floor every morning. Anything you miss comes back in time."] },
    hall: { name: 'Mayor Quill', at: [-2.2, 2.9], look: { fur: '#a88a64', pale: '#f4e6cc', disc: 1, er: .085, ex: .17, wings: '#8a6a48', ears: 'tuft', beak: { r: .07, l: .2, col: '#e8b040', tilt: .7, dy: -.06 }, feet: '#e8b040', tail: 'fan', hat: 'top', hatCol: '#3a3a4a', sash: '#e8604c', br: .5, hr: .46, s: 1.3 },
      lines: ["Welcome to Town Hall. The whole family is rebuilding this island together, one project at a time.", "The Project Board outside shows what we are building and how far along it is. I polish it every morning.", "A bridge, a lift, a lamp room, an observatory... I do like a list. We shall get to all of it, in our own good time."] },
    teaHut: { name: 'Mirabel', at: [-2.3, 2.7], look: { fur: '#e8c890', pale: '#fff6e4', ears: 'point', inner: '#f4b8c0', tail: 'cat', whisk: 1, nose: '#f09a86', hat: 'cosy', hatCol: '#4a8a8a', bow: '#e8604c', s: 1.2 },
      lines: ["Mm? Oh. The tea is steeping. It will be ready... soon. Come and sit a while when it is.", "A good cup can't be hurried. Nor a good nap. The hut opens when both are done.", "I'm told a little something from my kettle will warm you on cold days. One day."] },
    green: { name: 'Banjo', at: null, look: { fur: '#b8703a', pale: '#fff0d8', ears: 'tuft', tail: 'curl', teeth: 1, hat: 'boater', hatCol: '#e8604c', bow: '#4a7ac8', br: .38, bh: .74, hy: 1.5, s: 1.15 },
      lines: ["One, two... oh! Hello. Just tuning. Before long there'll be music here on festival days.", "This is the Festival Green. Special visitors will set up their stalls right on this grass, when the days come round.", "I only know four songs so far. All of them are about acorns."] },
    hotSpring: { name: 'Yuzu', at: null, look: { fur: '#b08a5a', pale: '#c8a47a', ears: 'tiny', long: 1, muz: '#8a6a44', nose: '#3a2a22', hat: 'towel', br: .56, bh: .78, bl: .3, hr: .46, hw: 1.1, hh: .9, hy: 1.56, s: 1.3 },
      lines: ["Ahhh. The water is just right. Stand by the edge a while. There is no hurry up here.", "Long walk, was it? Good. That's what makes the warm part warm.", "One day there may be a little bath house. Or not. Either is fine."] }
  };
  const greeters = [];
  function addGreeter(key, x, z, ry) { const w = WHO[key], par = (stash[key] && stash[key].parent) || X.island, g = critter(w.look); g.position.set(x, W.walkH(x, z), z); g.rotation.y = ry || 0; par.add(g);
    const tag = X.A.label(w.name, { h: .36 }); tag.position.y = g.userData.top; g.add(tag); if (X.tags) X.tags.push(tag);
    const n = { key, g, scene: X.island, name: w.name, x, z, ry: ry || 0, last: -1, who: w }; greeters.push(n); W.addCollider({ x, z, r: .55 }); return n; }
  function placeGreeters() { const S = W.SPOTS;
    for (const key in WHO) { const w = WHO[key]; let x, z, ry = 0;
      if (w.at) { const s = S[key]; x = s.x + w.at[0]; z = s.z + s.d / 2 + w.at[1]; }
      else if (key === 'ferry') { const d = W.FERRY; if (!d) continue; const h = stash.hut; x = h ? h.x + 1.0 : d.x0 - 2; z = h ? h.z + 2.3 : d.z0 - 1; ry = .3; }
      else if (key === 'green') { const s = S.green; x = s.x + 2.2; z = s.z + 3.9; ry = -.2; }
      else if (key === 'hotSpring') { const h = W.HOT; x = h.x - 1.6; z = h.z + h.r + 2.0; ry = .4; }
      if (W.blocked(x, z) && !w.at) { x += .8; z += .8; }
      if (!stash[key] && W.addBuilding && W.place(key)) W.addBuilding(key, g => { stash[key] = g; });   // gives us the chunk this place stands in, so the greeter hides with it
      addGreeter(key, x, z, ry); } }

  const pickLine = n => { const L = (n.inside && n.who.inside) || n.who.lines; let i = n.last < 0 ? 0 : Math.floor(Math.random() * L.length); if (i === n.last) i = (i + 1) % L.length; n.last = i; return L[i]; };
  const SHOPKEY = { tackle: 1, tailor: 1, workshop: 1 };
  function talk(n) { const B = []; let line = pickLine(n), extra = '';
    if (SHOPKEY[n.key] && !n.inside && !(X.welcomed && X.welcomed())) extra = ' Catch a few fish first, then come and see my shelves.';
    for (const fn of TALK[n.key] || []) { let r = null; try { r = fn(n); } catch (e) { console.error(e); } if (!r) continue;
      if (typeof r.line === 'string' && r.line) line = r.line; const list = Array.isArray(r) ? r : r.buttons ? r.buttons : r.t ? [r] : [];
      for (const b of list) if (b && b.t) { if (b.p) for (const o of B) o.p = false; B.push(b); } }
    B.push({ t: B.length ? 'Bye' : 'OK', p: !B.length }); X.say(n.name, line + extra, B, n); if (X.AU && X.AU.sfx) try { X.AU.sfx('ui'); } catch (e) {} }

  /* ================= the three walk-in shops: their doors, and their keepers when they stand inside =================
     The rooms themselves are built in shops.js (ids 'shop:tackle', 'shop:tailor', 'shop:workshop'). The keeper at the door
     stays outside as a greeter who invites you in; a second model of the same islander stands at the counter inside and is
     talked to through the same talk() and the same setTalk registry (their greeter object carries inside: true). */
  const SHOP_DOOR = { tackle: 0, tailor: -1.7, workshop: -1.2 };   // where each shop's door is along its front wall (see BUILD above)
  const doors = {}, INSIDE = {};
  const roomOf = key => 'shop:' + key;
  function placeDoors() { for (const key in SHOP_DOOR) { const s = W.SPOTS[key]; if (s) doors[key] = { x: s.x + SHOP_DOOR[key], z: s.z + s.d / 2 + .25 }; }
    const s = W.SPOTS.shop; if (s && extrasDone) doors.general = { x: s.x + GEN.ax + GEN.door, z: s.z + GEN.az + GEN.d / 2 + .25 }; }
  const canEnter = key => !!(doors[key] && X.rooms && X.rooms[roomOf(key)] && X.goRoom && (!X.welcomed || X.welcomed()));
  function goIn(key) { if (canEnter(key)) X.goRoom(roomOf(key)); }
  /* a fresh model of a greeter for a shop room (the room owns it), and talking to it there */
  function keeper(key) { const w = WHO[key]; if (!w) return null; const g = critter(w.look); g.userData.name = w.name; return g; }
  function talkInside(key, g, scene) { const w = WHO[key]; if (!w || !X) return; const n = INSIDE[key] || (INSIDE[key] = { key, name: w.name, who: w, last: -1, inside: true }); n.g = g; n.scene = scene; n.x = g.position.x; n.z = g.position.z; talk(n); }

  /* A plot's tripod and timber are one small mesh of their own (not part of the chunk's big merged mesh), so they can be
     switched off once the family has built the thing. The mesh hangs in the plot's own chunk, so it hides with it. */
  let PROPMAT = null;
  function plotProps() { if (!W.merge || !W.M4) return;
    for (const p of POINTS) { if (p.k !== 'plot' || !p.props || p.prop) continue; const ps = [];
      for (const [what, x, y, z] of p.props) { const P = (kind, geo, dx, dy, dz, col, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) => ps.push({ geo, m: W.M4(x + dx, y + dy, z + dz, ry, sx, sy, sz, rx, rz), c: C(col || '#6a4a2a') }); if (what === 'tripod') tripod(P, 0, 0); else lumber(P, 0, 0, .4); }
      const m = new T.Mesh(W.merge(ps), PROPMAT || (PROPMAT = new T.MeshLambertMaterial({ vertexColors: true }))); m.castShadow = true; p.prop = m;
      const hang = g => { if (m.parent) return; m.position.set(-g.position.x, -g.position.y, -g.position.z); g.add(m); };
      let done = false; try { if (W.addBuilding && W.place(p.id)) { W.addBuilding(p.id, g => { done = true; hang(g); }); } } catch (e) { console.error(e); }
      if (!done && !m.parent && X.island) X.island.add(m); }
    syncPlots(); }
  /* built things: the tripod and timber go, and the bridge's bench becomes a place to sit */
  let benchPt = null;
  function syncPlots() { if (!W.projectState) return;
    for (const p of POINTS) if (p.k === 'plot' && p.prop) { const show = W.projectState(p.id) !== 'built' && p.state !== 'built'; if (p.prop.visible !== show) p.prop.visible = show; }
    const b = W.projectState('bridge') === 'built' ? W.place('bridgeBench') : null;
    if (b && !benchPt) { benchPt = { x: b.x, z: b.z + .85, r: 1.5, label: 'Sit', k: 'bench', bx: b.x, bz: b.z }; POINTS.push(benchPt); }
    else if (!b && benchPt) { const i = POINTS.indexOf(benchPt); if (i >= 0) POINTS.splice(i, 1); benchPt = null; } }

  /* ================= small moments: benches, viewpoints, the hot spring; signs to read ================= */
  const SAY = {
    bench: { morning: ['The grass is still wet. Somewhere a kettle is on.', 'A slow start is still a start.'], day: ['Warm wood, warm sun. Nothing needs doing just now.', 'The island hums along without you for a minute.'], evening: ['The light goes gold, then pink. Worth sitting for.', 'Long shadows. A good day\u2019s walk behind you.'], night: ['Lanterns, crickets, and a great many stars.', 'The sea keeps talking after everyone has gone to bed.'],
      rain: ['Rain on the leaves. The fish like it more than you do.'], snow: ['Snow settles on your hat. It is very quiet.'] },
    view: { gullsRest: ['Gull\u2019s Rest. The whole east coast, and the cove like a held breath.', 'From up here the reef is a ribbon of pale green.'], lookoutCave: ['Cave Lookout. At low tide the islet shows its dark doorway.', 'Somebody rowed out there once and came back grinning.'], summit: ['Cloudtop. The island fits in your two hands from here.', 'Top of the world, or near enough. The river starts just there.'] },
    spring: ['Steam on your face. Your feet forgive you for the climb.', 'Warm water, cold air. Stay as long as you like.'],
    plot: { bridge: 'Family Bridge. A family project, coming later: a crossing here will make the long way round a short one.', lift: 'Old Lift. A family project, coming later: mended, it will carry you up the cliff in a blink.', lampClimb: 'Lamp Room. A family project, coming later: stairs up the lighthouse, and a light worth climbing for.', observatory: 'Observatory. A family project, coming later: a dome and a telescope for meteor nights.', greenhouse: 'Greenhouse. A family project, coming later: glass, warm earth, and things that grow all winter.', boathouse: 'Boathouse. A family project, coming later: a roof for boats, and maybe a bigger boat.', windmill: 'Windmill Farm. A family project, coming later: sails turning over a field of something tasty.' },
    grow: { mine: 'The Old Mine. Boarded up for years. The boards look newer than the nails. Room to grow, one day.', hiddenCove: 'Hidden Cove, that way. No path yet. Room to grow, one day.', farIsle: 'The Far Isle, out in the haze. No boat goes there yet. Room to grow, one day.' },
    board: 'The Project Board. The plans pinned here are still pencil: a bridge, a lift, a lamp room, an observatory, a greenhouse, a boathouse and a windmill farm. The family will build them together, later.'
  };
  let mom = null, cap = null, lastSay = {};
  const pickOf = (key, list) => { let i = Math.floor(Math.random() * list.length); if (list.length > 1 && i === lastSay[key]) i = (i + 1) % list.length; lastSay[key] = i; return list[i]; };
  function caption(text) { if (!cap) { cap = document.createElement('div'); cap.className = 'bldCap'; document.body.appendChild(cap); } cap.textContent = text || ''; cap.classList.toggle('on', !!text); }
  function endMoment() { if (!mom) return; G.pitch = mom.p0; G.camD = mom.d0; if (mom.k === 'view' && X.Wd && X.Wd.vista) X.Wd.vista(); if (mom.k === 'bench' && X.me && X.me.userData.legs) for (const l of X.me.userData.legs) l.rotation.x = 0; mom = null; caption(''); }
  function startMoment(p, c) { if (G.fish && X.stopFishing) X.stopFishing(true); mom = { k: p.k, p, t: 0, p0: G.pitch, d0: G.camD, x: G.px, z: G.pz }; let text;
    if (p.k === 'bench') { G.px = p.bx; G.pz = p.bz + .5; G.ry = 0; mom.x = G.px; mom.z = G.pz; mom.yaw = Math.abs(X.angTo ? X.angTo(G.yaw, 0) : 0) < 1.2 ? G.yaw : 0; mom.pitch = .34; mom.d = 12;
      const wx = c && c.weather, list = wx === 'rain' || wx === 'storm' ? SAY.bench.rain : wx === 'snow' ? SAY.bench.snow : SAY.bench[(X.PARTS && c && X.PARTS[c.part]) || (c && c.part) || 'day'] || SAY.bench.day; text = pickOf('bench', list); }
    else if (p.k === 'view') { mom.yaw = p.a + PI; mom.pitch = .26; mom.d = 34; G.ry = p.a; if (X.Wd && X.Wd.vista) X.Wd.vista(true);   /* the haze steps back for as long as you look out, wherever the viewpoint is */
      text = pickOf(p.id, SAY.view[p.id]); }
    else { mom.yaw = Math.atan2(G.px - p.cx, G.pz - p.cz); mom.pitch = .36; mom.d = 13; G.ry = mom.yaw + PI; text = pickOf('spring', SAY.spring); }
    caption(text); }
  function interact() { if (!G || G.area !== 'island' || G.interior || mom) return mom ? { label: 'Up', go: endMoment } : null;
    for (const key in doors) { const d = doors[key]; if (Math.abs(d.x - G.px) < 1.4 && Math.hypot(d.x - G.px, d.z + .55 - G.pz) < 1.4 && canEnter(key)) return { label: 'Enter', go: () => goIn(key) }; }
    for (const n of greeters) if (Math.abs(n.x - G.px) < 3 && Math.hypot(n.x - G.px, n.z - G.pz) < 2.5) return { label: 'Talk', go: () => talk(n) };
    for (const p of POINTS) { if (Math.abs(p.x - G.px) > p.r || Math.hypot(p.x - G.px, p.z - G.pz) > p.r) continue;
      if (p.k === 'plot') return { label: 'Read', go: () => { const r = X.ask ? X.ask('NNProjects', 'readPlot', null, p.id) : null; if (r && r.text) X.say(r.title || p.name, r.text, r.buttons); else X.say(p.name, SAY.plot[p.id] || 'A family project: coming later.'); } };
      if (p.k === 'grow') return { label: 'Read', go: () => X.say(p.name, SAY.grow[p.id]) };
      if (p.k === 'board') return { label: 'Read', go: () => { if (!(X.ask && X.ask('NNProjects', 'openBoard', false))) X.say('Project Board', SAY.board); } };
      return { label: p.label, go: () => startMoment(p, G.clock) }; }
    return null; }
  let syncT = 0;
  function update(dt) { if (!G || G.area !== 'island') { if (mom) endMoment(); return; }
    if ((syncT -= dt) < 0) { syncT = 3; syncPlots(); }
    for (const n of greeters) { const dx = G.px - n.x, dz = G.pz - n.z; if (Math.abs(dx) > 26 || Math.abs(dz) > 26) continue;   // only the ones near you move at all
      const d = Math.hypot(dx, dz), want = d < 7 ? Math.atan2(dx, dz) : n.ry; let a = want - n.g.rotation.y; a = Math.atan2(Math.sin(a), Math.cos(a)); n.g.rotation.y += a * Math.min(1, dt * 4); X.A.animateNPC(n.g, G.t || 0, false);
      let hide = false; if (d < 12 && document.body.classList.contains('closeup') && !(G.ui && G.ui.npc === n) && X.cam) { const c = X.cam.position, ax = G.px - c.x, az = G.pz - c.z, t = Math.max(0, Math.min(.9, ((n.x - c.x) * ax + (n.z - c.z) * az) / (ax * ax + az * az || 1))); hide = Math.hypot(c.x + ax * t - n.x, c.z + az * t - n.z) < 1.8; }   // step out of somebody else's close-up
      if (n.g.visible === hide) n.g.visible = !hide; }
    if (mom) { mom.t += dt; if (Math.hypot(G.px - mom.x, G.pz - mom.z) > .35) { endMoment(); return; }
      const k = Math.min(1, dt * 1.6); if (mom.t < 2.6) { let a = mom.yaw - G.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); G.yaw += a * k; } else if (mom.k !== 'view') G.yaw += dt * .035;
      G.pitch += (mom.pitch - G.pitch) * k; G.camD += (mom.d - G.camD) * k;
      if (mom.k === 'bench' && X.me) { X.me.position.y -= .42; X.me.position.z -= .42; const L = X.me.userData.legs; if (L) for (const l of L) l.rotation.x = -1.45; }
      if (mom.t > 9 && cap && cap.classList.contains('on')) cap.classList.remove('on'); } }

  window.NNBuildings = { WHO, greeters, POINTS, setTalk, setPlot, doors, keeper, talkInside, goIn, canEnter, moment: () => !!mom,
    init(x) { X = x; G = X.G; if (!W || !KIT) return; try { placeGreeters(); placeDoors(); } catch (e) { console.error(e); if (window.NNSafe && NNSafe.oops) NNSafe.oops(e, 'buildings'); }
      try { plotProps(); } catch (e) { console.error(e); if (window.NNSafe && NNSafe.oops) NNSafe.oops(e, 'buildings: plots'); }
      X.hooks.interact.push(interact); X.hooks.update.push(update); X.on('room', () => { if (mom) endMoment(); }); X.on('proj', () => { syncT = 0; }); },
    dbg: () => ({ greeters: greeters.map(n => [n.key, +n.x.toFixed(1), +n.z.toFixed(1)]), points: POINTS.length, moment: mom && mom.k }) };
})();
