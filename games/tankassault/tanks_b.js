'use strict';
/* ============ Tank Assault: more tanks (Cold War and modern) ============
   AMX-13, Chieftain, M109, M1 Abrams, Leopard 2A6, Challenger 2, Leclerc, Merkava Mk 4, Panzerhaubitze 2000.
   Drawn like the tanks in tanks.js: at the origin (0,0 = the ground under the middle), facing right. No flags or national markings. */
(function () {
  const T = TA.T, M = T.M, { sh, pal, poly, plate, track, wheel, gun, camo, rivets, mark, extras, wear, shadow } = T.h;
  function seams(g, c, x0, x1, step, y0, y1) { g.strokeStyle = c.d; g.lineWidth = .7; g.beginPath(); for (let x = x0; x <= x1; x += step) { g.moveTo(x, y0); g.lineTo(x, y1); } g.stroke(); }   // joints between skirt or armour panels
  function tubes(g, c, x, y, n) { g.fillStyle = c.d; g.strokeStyle = c.k; g.lineWidth = .5; for (let i = 0; i < n; i++) { g.fillRect(x + i * 2.1, y - i * .5, 1.7, 2.6); g.strokeRect(x + i * 2.1, y - i * .5, 1.7, 2.6); } }   // smoke launchers
  function box(g, c, x, y, w, h, col) { g.fillStyle = col || c.d; g.fillRect(x, y, w, h); g.strokeStyle = c.k; g.lineWidth = .7; g.strokeRect(x, y, w, h); }
  function rack(g, c, x, y, w, h) { g.strokeStyle = c.d; g.lineWidth = .9; g.strokeRect(x, y, w, h); g.beginPath(); g.moveTo(x, y + h / 2); g.lineTo(x + w, y + h / 2); g.moveTo(x + w / 2, y); g.lineTo(x + w / 2, y + h); g.stroke(); }   // stowage basket

  /* AMX-13, 1952: small and light, a wedge-shaped oscillating turret set at the back with a long overhanging bustle */
  M.amx13 = function (g, o) {
    const c = pal('#66703f', o); shadow(g, 27);
    track(g, c, [[-25, -6], [-22, -11], [20, -11], [26, -6], [22, 0], [-21, 0]], o);
    wheel(g, c, 22, -6.2, 3.2, o); wheel(g, c, -21.6, -6, 3, o); for (let i = 0; i < 5; i++) wheel(g, c, -15 + i * 7.6, -3.8, 3.5, o);
    const hull = poly([[-25, -11], [-25, -16], [-22, -18], [5, -18], [24, -13], [25, -10.6]]); plate(g, c, hull, -18, -10.6);
    g.strokeStyle = c.d; g.lineWidth = .7; g.beginPath(); g.moveTo(-24, -14.4); g.lineTo(19, -14.4); g.stroke();
    box(g, c, 8, -17.4, 5, 1.8);                                                             // driver's hatch on the long glacis
    const col = poly([[-12, -18], [-11, -21.4], [3, -21.4], [4, -18]]); g.fillStyle = c.d; g.fill(col); g.strokeStyle = c.k; g.lineWidth = .8; g.stroke(col);   // the collar the turret rocks on
    gun(g, c, 2, -23.6, o, 26, 2.2, { brake: 1, sleeve: 4 });
    const tur = poly([[-28, -21.6], [-27, -26.4], [-8, -28], [0, -27], [6, -24.6], [5, -21.6], [-8, -20.6]]); plate(g, c, tur, -28, -20.6);
    seams(g, c, -13, -13, 1, -27.4, -21); rivets(g, c, -26, -15, -23, 3.6);
    g.fillStyle = c.d; g.beginPath(); g.ellipse(-5, -27.8, 3.6, 1.8, 0, Math.PI, 0); g.fill(); g.stroke();   // commander's cupola
    mark(g, c, -17, -14.6); extras(g, c, o, { plate: [-20, -13.6, 24, 2.8], stow: [-24, -29], ant: [-24, -26.6] });
    wear(g, o, [[12, -14, 5], [-16, -24, 4], [-8, -14, 5]]);
  };

  /* Chieftain, 1966: a long hull with a pointed glacis, a smooth cast turret with no mantlet, a very long sleeved gun */
  M.chieftain = function (g, o) {
    const c = pal('#3c4a33', o); shadow(g, 37);
    track(g, c, [[-34, -6], [-31, -11], [29, -11], [35, -6], [31, 0], [-30, 0]], o);
    wheel(g, c, -30, -6, 3.4, o); wheel(g, c, 30, -6, 3.4, o); for (let i = 0; i < 6; i++) wheel(g, c, -25 + i * 10, -4.4, 4.2, o);
    const hull = poly([[-34, -11], [-34, -17], [-31, -19], [9, -19], [22, -17.4], [37, -11.6], [33, -9.6]]); plate(g, c, hull, -19, -9.6);
    const skirt = poly([[-32, -14], [28, -14], [28, -7], [-32, -7]]); plate(g, c, skirt, -14, -7); seams(g, c, -22, 18, 10, -14, -7);
    box(g, c, -33, -22, 10, 2.8);                                                            // rear stowage bins
    gun(g, c, 13, -22.8, o, 38, 2.8, { sleeve: 19 });
    const tur = new Path2D(); tur.moveTo(-16, -19); tur.quadraticCurveTo(-20, -28.4, -12, -29.6); tur.lineTo(-2, -30); tur.quadraticCurveTo(8, -29, 19, -21.6); tur.lineTo(18, -19); tur.closePath(); plate(g, c, tur, -30, -19);
    rack(g, c, -23, -26, 6, 6);                                                              // turret basket
    box(g, c, -13, -26.4, 6, 4.6); g.fillStyle = c.k; g.fillRect(-8.6, -25.6, 1.2, 3);       // searchlight box
    g.fillStyle = c.d; g.beginPath(); g.ellipse(-6, -30, 4, 2.2, 0, Math.PI, 0); g.fill(); g.stroke(); tubes(g, c, 2, -24, 3);   // cupola, smoke launchers
    mark(g, c, -27, -10.6); extras(g, c, o, { plate: [-18, -17.6, 24, 2.8], stow: [-13, -31.6], ant: [-15, -28] });
    wear(g, o, [[20, -14, 6], [-4, -25, 5], [-14, -11, 5]]);
  };

  /* M109, 1963: a huge boxy turret over the back of a flat hull, seven small wheels, a short thick howitzer */
  M.m109 = function (g, o) {
    const c = pal('#6a6e44', o); shadow(g, 33);
    track(g, c, [[-30, -6], [-27, -10.6], [26, -10.6], [31, -6], [27, 0], [-26, 0]], o);
    wheel(g, c, 27, -6, 3, o); wheel(g, c, -26.4, -5.4, 2.8, o); for (let i = 0; i < 7; i++) wheel(g, c, -21 + i * 7, -3.4, 3.1, o);
    const hull = poly([[-30, -10.6], [-30, -19], [15, -19], [21, -18], [30, -13.4], [30, -10.6]]); plate(g, c, hull, -19, -10.6);
    g.strokeStyle = c.d; g.lineWidth = .7; g.beginPath(); g.moveTo(-29, -14.6); g.lineTo(27, -14.6); g.stroke();
    box(g, c, 14, -20.6, 5, 1.8);                                                            // driver's hatch
    gun(g, c, 9, -25.6, o, 23, 4.4, { fixed: o.shots <= 1, brake: 1, sleeve: 7 });
    const tur = poly([[-29, -19], [-30, -31], [-27, -32.6], [4, -32.6], [11, -28], [12, -19]]); plate(g, c, tur, -32.6, -19);
    g.strokeStyle = c.d; g.lineWidth = .8; g.strokeRect(-14, -29, 9, 8); g.fillStyle = c.k; g.fillRect(-7, -25.6, 1.2, 1.6);   // side door
    rack(g, c, -35, -28, 5, 8); rivets(g, c, -27, 8, -21, 4.4);                              // rear basket
    box(g, c, -1, -34.6, 6, 2); g.strokeStyle = c.k; g.lineWidth = 1.2; g.beginPath(); g.moveTo(2, -35); g.lineTo(11, -37); g.stroke();   // cupola and its machine gun
    mark(g, c, -22, -25); extras(g, c, o, { plate: [-26, -13.8, 28, 2.8], stow: [-22, -34.2], ant: [-27, -32.6] });
    wear(g, o, [[-2, -25, 6], [-20, -15, 5], [20, -15, 5]]);
  };

  /* M1 Abrams, 1980: very low, a long flat turret with a slab front and a deep bustle rack, straight skirts */
  M.abrams = function (g, o) {
    const c = pal('#b09a68', o); shadow(g, 38);
    track(g, c, [[-35, -5.6], [-32, -10.6], [30, -10.6], [36, -5.6], [32, 0], [-31, 0]], o);
    wheel(g, c, -31, -5.8, 3.3, o); wheel(g, c, 31, -5.6, 3.3, o); for (let i = 0; i < 7; i++) wheel(g, c, -24.6 + i * 8.2, -3.9, 3.7, o);
    const hull = poly([[-35, -10.6], [-35, -17], [14, -17], [24, -16], [37, -12], [35, -10]]); plate(g, c, hull, -17, -10);
    const skirt = poly([[-29, -14.4], [33, -14.4], [33, -6.4], [-29, -6.4]]); plate(g, c, skirt, -14.4, -6.4); seams(g, c, -20, 25, 9, -14.4, -6.4);
    g.fillStyle = c.k; for (let y = -16; y < -11.4; y += 1.5) g.fillRect(-34.4, y, 4.4, .8);   // exhaust grille
    gun(g, c, 19, -22, o, 32, 2.8, { sleeve: 5 });
    const tur = poly([[-27, -17.6], [-28, -26], [-12, -27.4], [6, -27.4], [20, -24.6], [22, -19.6], [17, -17.6]]); plate(g, c, tur, -27.4, -17.6);
    seams(g, c, -14, -14, 1, -27, -18); seams(g, c, 9, 9, 1, -26.6, -18); rack(g, c, -35, -25.4, 7, 6.6);   // armour joints, bustle rack
    box(g, c, -8, -29.6, 7, 2.2); g.strokeStyle = c.k; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-3, -30.4); g.lineTo(7, -31.6); g.stroke();   // cupola and its machine gun
    box(g, c, 10, -28.6, 3.4, 2.4); tubes(g, c, -4, -23.6, 3);                               // gunner's sight, smoke launchers
    mark(g, c, -20, -10.4); extras(g, c, o, { plate: [-10, -22.4, 20, 2.8], stow: [-25, -28.6], ant: [-25, -26.2] });
    wear(g, o, [[14, -22, 5], [-18, -22, 5], [10, -11, 6]]);
  };

  /* Leopard 2A6: an arrowhead wedge on the turret front, saw-toothed heavy skirts at the front, a very long gun */
  M.leopard2 = function (g, o) {
    const c = pal('#4a5840', o); shadow(g, 37);
    track(g, c, [[-34, -5.6], [-31, -10.6], [29, -10.6], [35, -5.6], [31, 0], [-30, 0]], o);
    wheel(g, c, -30, -5.8, 3.3, o); wheel(g, c, 30, -5.6, 3.3, o); for (let i = 0; i < 7; i++) wheel(g, c, -24 + i * 8, -3.9, 3.7, o);
    const hull = poly([[-34, -10.6], [-34, -18], [12, -18], [24, -16.4], [36, -12], [34, -10]]); plate(g, c, hull, -18, -10);
    const lite = poly([[-30, -14.4], [6, -14.4], [6, -7.4], [-30, -7.4]]); plate(g, c, lite, -14.4, -7.4); seams(g, c, -21, -3, 9, -14.4, -7.4);
    const saw = poly([[6, -15.4], [33, -15.4], [33, -8], [30, -5.4], [27, -8], [24, -5.4], [21, -8], [18, -5.4], [15, -8], [12, -5.4], [9, -8], [6, -5.4]]); plate(g, c, saw, -15.4, -5.4); seams(g, c, 15, 24, 9, -15.4, -8);
    gun(g, c, 19, -22.6, o, 37, 2.8, { sleeve: 6 });
    const tur = poly([[-24, -18.6], [-25, -27.4], [-22, -28.4], [6, -28.4], [14, -27], [27, -22.6], [15, -18.6]]); plate(g, c, tur, -28.4, -18.6);
    g.strokeStyle = c.d; g.lineWidth = .8; g.beginPath(); g.moveTo(6, -28.4); g.lineTo(9, -18.6); g.moveTo(-14, -28); g.lineTo(-14, -19); g.stroke();   // where the wedge armour bolts on
    box(g, c, -5, -31.6, 3.6, 3.2); g.fillStyle = c.k; g.fillRect(-3.4, -30.8, 1.6, 1.4);    // commander's periscope sight
    g.fillStyle = c.d; g.beginPath(); g.ellipse(-11, -28.4, 3.6, 1.8, 0, Math.PI, 0); g.fill(); g.stroke(); tubes(g, c, -23, -23, 4);   // hatch, smoke launchers
    mark(g, c, -24, -11); extras(g, c, o, { plate: [-10, -23.4, 16, 2.8], stow: [-21, -30], ant: [-22, -28.4] });
    wear(g, o, [[16, -23, 5], [-8, -23, 5], [-14, -11, 5]]);
  };

  /* Challenger 2, 1998: deep skirts, a smooth round-fronted turret with the sight box on top, fuel drums at the back */
  M.challenger2 = function (g, o) {
    const c = pal('#4d5b3c', o); shadow(g, 39);
    track(g, c, [[-33, -6], [-30, -11], [30, -11], [36, -6], [32, 0], [-29, 0]], o);
    wheel(g, c, -29, -6, 3.4, o); wheel(g, c, 31, -6, 3.4, o); for (let i = 0; i < 6; i++) wheel(g, c, -24 + i * 10, -4.4, 4.2, o);
    for (const x of [-40.2, -35.6]) { g.fillStyle = c.d; g.beginPath(); g.arc(x, -15.6, 2.3, 0, 7); g.fill(); g.strokeStyle = c.k; g.lineWidth = .7; g.stroke(); g.fillStyle = c.h; g.fillRect(x - .5, -17.9, 1, 4.6); }   // the two fuel drums
    const hull = poly([[-33, -11], [-33, -18], [12, -18], [26, -16], [37, -12], [35, -10]]); plate(g, c, hull, -18, -10);
    const skirt = poly([[-31, -15], [33, -15], [33, -5.6], [-31, -5.6]]); plate(g, c, skirt, -15, -5.6); seams(g, c, -22, 24, 9.2, -15, -5.6); rivets(g, c, -29, 31, -13.8, 4.6);
    gun(g, c, 17, -23, o, 35, 2.8, { sleeve: 17 });
    const tur = new Path2D(); tur.moveTo(-22, -18.6); tur.lineTo(-23, -27); tur.quadraticCurveTo(-23, -29, -20, -29); tur.lineTo(4, -29); tur.quadraticCurveTo(16, -28.6, 21, -22.4); tur.quadraticCurveTo(22, -19.4, 18, -18.6); tur.closePath(); plate(g, c, tur, -29, -18.6);
    box(g, c, 3, -31.8, 6, 2.8, c.h); g.fillStyle = c.k; g.fillRect(7, -31, 1.6, 1.4);       // the gunner's sight box on the roof
    box(g, c, -9, -32.4, 3.4, 3.4); g.fillStyle = c.d; g.beginPath(); g.ellipse(-13, -29, 3.4, 1.7, 0, Math.PI, 0); g.fill(); g.stroke();   // commander's sight and hatch
    box(g, c, -22, -26.4, 8, 6); tubes(g, c, 8, -23.4, 3);                                   // bustle bin, smoke launchers
    mark(g, c, -24, -10.2); extras(g, c, o, { plate: [-10, -23.6, 16, 2.8], stow: [-20, -30.6], ant: [-21, -29] });
    wear(g, o, [[14, -24, 5], [-6, -23, 5], [8, -10, 6]]);
  };

  /* Leclerc, 1992: compact and low, a flat turret with stepped armour boxes along its side and a long autoloader bustle */
  M.leclerc = function (g, o) {
    const c = pal('#5d6845', o); shadow(g, 35);
    track(g, c, [[-32, -5.6], [-29, -10.6], [27, -10.6], [33, -5.6], [29, 0], [-28, 0]], o);
    wheel(g, c, -28, -5.8, 3.3, o); wheel(g, c, 28, -5.6, 3.3, o); for (let i = 0; i < 6; i++) wheel(g, c, -23 + i * 9.2, -4.1, 3.9, o);
    const hull = poly([[-32, -10.6], [-32, -17], [10, -17], [22, -15.6], [34, -11.6], [32, -10]]); plate(g, c, hull, -17, -10);
    const skirt = poly([[-28, -14], [10, -14], [10, -15], [31, -15], [31, -6.6], [-28, -6.6]]); plate(g, c, skirt, -15, -6.6); seams(g, c, -18.6, 28, 9.4, -14, -6.6);
    gun(g, c, 16, -22, o, 33, 2.6, { sleeve: 5 });
    const tur = poly([[-28, -17.6], [-29, -25.6], [-4, -26.6], [9, -26.6], [19, -23.6], [19.6, -19.6], [15, -17.6]]); plate(g, c, tur, -26.6, -17.6);
    for (let i = 0; i < 3; i++) { const b = poly([[-10 + i * 8, -18.6], [-10 + i * 8, -25 + i * 1.3], [-2.6 + i * 8, -25 + i * 1.3], [-2.6 + i * 8, -18.6]]); plate(g, c, b, -25, -18.6); }   // stepped armour boxes
    seams(g, c, -14, -14, 1, -26, -18); for (let y = -24; y < -19; y += 1.6) { g.fillStyle = c.d; g.fillRect(-27, y, 5, .8); }   // autoloader bustle and its louvres
    box(g, c, 1, -29.8, 3.6, 3.2); g.fillStyle = c.k; g.fillRect(2.8, -29, 1.4, 1.4);        // panoramic sight
    g.fillStyle = c.d; g.beginPath(); g.ellipse(-8, -26.6, 3.4, 1.7, 0, Math.PI, 0); g.fill(); g.stroke(); tubes(g, c, -21, -22.6, 3);   // hatch, smoke launchers
    mark(g, c, -21, -10.4); extras(g, c, o, { plate: [-12, -16.6, 20, 2.4], stow: [-24, -28], ant: [-26, -25.8] });
    wear(g, o, [[14, -22, 5], [-18, -21, 5], [4, -11, 6]]);
  };

  /* Merkava Mk 4: turret toward the back behind a long sloping engine deck, a huge wedge turret, chains under its rear */
  M.merkava = function (g, o) {
    const c = pal('#6f6a55', o); shadow(g, 39);
    track(g, c, [[-36, -5.6], [-33, -11], [31, -11], [37, -5.6], [33, 0], [-32, 0]], o);
    wheel(g, c, 32, -5.8, 3.4, o); wheel(g, c, -32, -5.6, 3.2, o); for (let i = 0; i < 6; i++) wheel(g, c, -26 + i * 10.2, -4.5, 4.3, o);
    const hull = poly([[-36, -11], [-36, -19], [6, -19], [26, -14.6], [38, -12], [36, -10]]); plate(g, c, hull, -19, -10);
    g.fillStyle = c.d; for (let x = 12; x < 22; x += 2.2) g.fillRect(x, -16.4 + (x - 12) * .22, 1.2, 1.2);   // engine deck louvres
    const skirt = poly([[-34, -14.6], [33, -14], [33, -6], [-34, -6]]); plate(g, c, skirt, -14.6, -6); seams(g, c, -24.4, 24, 9.6, -14.4, -6); rivets(g, c, -32, 31, -7.8, 4.8);
    gun(g, c, 9, -22.6, o, 34, 2.8, { sleeve: 15 });
    const tur = poly([[-18, -19.6], [-20, -22], [-33, -22], [-33, -27], [-28, -29.6], [-8, -29.6], [17, -22.6], [16, -20.6], [8, -19.6]]); plate(g, c, tur, -29.6, -19.6);
    g.strokeStyle = c.d; g.lineWidth = .8; g.beginPath(); g.moveTo(-8, -29.6); g.lineTo(-2, -19.6); g.moveTo(-20, -29); g.lineTo(-20, -22); g.stroke();   // wedge armour modules
    g.strokeStyle = c.k; g.lineWidth = .4; g.fillStyle = c.k; for (let x = -32; x <= -21; x += 2.2) { g.beginPath(); g.moveTo(x, -22); g.lineTo(x, -20.2); g.stroke(); g.beginPath(); g.arc(x, -19.8, .75, 0, 7); g.fill(); }   // ball-and-chain curtain
    box(g, c, -13, -32.6, 4, 3); g.fillStyle = c.k; g.fillRect(-11, -31.8, 1.6, 1.4);        // commander's sight
    g.fillStyle = c.d; g.beginPath(); g.ellipse(-21, -29.6, 3.6, 1.7, 0, Math.PI, 0); g.fill(); g.strokeStyle = c.k; g.lineWidth = .7; g.stroke(); tubes(g, c, -30, -25.6, 3);   // hatch, smoke launchers
    mark(g, c, -25, -10.6); extras(g, c, o, { plate: [-14, -24.4, 16, 2.8], stow: [-30, -31.2], ant: [-31, -27.6] });
    wear(g, o, [[2, -23, 5], [-22, -25, 5], [14, -11, 6]]);
  };

  /* Panzerhaubitze 2000, 1998: a very large slab-sided turret over the back of the hull and an extremely long howitzer */
  M.pzh2000 = function (g, o) {
    const c = pal('#55603f', o); shadow(g, 38);
    track(g, c, [[-35, -6], [-32, -11], [30, -11], [36, -6], [32, 0], [-31, 0]], o);
    wheel(g, c, 31, -6, 3.3, o); wheel(g, c, -31, -5.8, 3.1, o); for (let i = 0; i < 7; i++) wheel(g, c, -24.6 + i * 8.2, -3.9, 3.7, o);
    const hull = poly([[-35, -11], [-35, -18.6], [15, -18.6], [25, -17], [37, -12.6], [35, -10.4]]); plate(g, c, hull, -18.6, -10.4);
    const skirt = poly([[-33, -14.6], [20, -14.6], [20, -8], [-33, -8]]); plate(g, c, skirt, -14.6, -8); seams(g, c, -24, 12, 9, -14.6, -8);
    box(g, c, 17, -20.4, 5, 1.8);                                                            // driver's hatch
    gun(g, c, 10, -25.6, o, 41, 3.6, { fixed: o.shots <= 1, brake: 1, sleeve: 9 });
    const tur = poly([[-34, -18.6], [-35, -32], [-32, -33.6], [6, -33.6], [13, -28], [14, -18.6]]); plate(g, c, tur, -33.6, -18.6);
    seams(g, c, -22, -6, 16, -33, -19.4); g.strokeStyle = c.d; g.lineWidth = .8; g.strokeRect(-18, -29, 9, 7.4); rivets(g, c, -32, 10, -20.6, 4.6);   // slab panels, side hatch
    tubes(g, c, 1, -27.4, 4); box(g, c, -3, -35.8, 5, 2.2); box(g, c, -16, -35.2, 7, 1.6);   // smoke launchers, sight, roof hatch
    g.strokeStyle = c.k; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-12, -36); g.lineTo(-3, -38); g.stroke();   // roof machine gun
    mark(g, c, -27, -25); extras(g, c, o, { plate: [-30, -17.6, 26, 2.6], stow: [-30, -35.2], ant: [-32, -33.6] });
    wear(g, o, [[-2, -25, 6], [-24, -16, 5], [24, -14, 5]]);
  };
})();
