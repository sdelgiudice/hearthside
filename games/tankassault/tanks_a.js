'use strict';
/* ============ Tank Assault: more of the player's tanks ============
   Nine more real tanks, drawn from shapes in the same way as tanks.js:
   Whippet, Schneider CA1 (1916 to 1918), T-34/85, Matilda II, Cromwell, Sherman Firefly (1939 to 1944)
   and Centurion, M48 Patton, T-55 (1945 to 1958).
   Each is drawn at the origin (0,0 = the ground under its middle), facing right. No flags or national markings. */
(function () {
  const T = TA.T, M = T.M, { sh, pal, poly, plate, track, wheel, gun, camo, rivets, mark, extras, wear, shadow } = T.h;

  /* Medium Mark A Whippet, 1918: long low track frames with mud chutes, engine in front, fixed cab at the back */
  M.whippet = function (g, o) {
    const c = pal('#6f6a42', o); shadow(g, 26);
    track(g, c, [[-25, -6], [-22, -13], [19, -15.5], [25, -10], [21, 0], [-20, 0]], o);
    wheel(g, c, 20.4, -9.6, 3.6, o); wheel(g, c, -20.6, -7, 3.3, o); for (let i = 0; i < 8; i++) wheel(g, c, -15.4 + i * 4.4, -2.2, 1.7, o);
    const frame = poly([[-20, -11.4], [17, -13.6], [20, -9], [17, -4.4], [-18, -4.4]]); plate(g, c, frame, -13.6, -4.4);
    g.fillStyle = c.k; for (let i = 0; i < 4; i++) { const x = -13 + i * 8; g.fill(poly([[x, -9.6], [x + 4.6, -9.8], [x + 3.4, -6], [x - 1.6, -6]])); }   // mud chutes
    rivets(g, c, -17, 16, -5.8, 3.6);
    const deck = poly([[-4.4, -13.9], [-4.4, -20], [15, -19.2], [19, -17.4], [19, -15.5]]); plate(g, c, deck, -20, -14);          // engine deck
    g.strokeStyle = c.d; g.lineWidth = .7; for (let x = 1; x < 14; x += 2.6) { g.beginPath(); g.moveTo(x, -18.6); g.lineTo(x, -16); g.stroke(); }   // louvres
    const tank = poly([[19, -15.5], [19.4, -19.4], [23.6, -18.4], [25, -12], [22, -12.6]]); plate(g, c, tank, -19.4, -12);        // fuel tank in the nose
    g.strokeStyle = c.d; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-3, -20.6); g.lineTo(11, -20.4); g.stroke();                 // exhaust pipe
    gun(g, c, -5.4, -23.4, o, 9, 1.8, { sleeve: 2.6 });
    const cab = poly([[-21.6, -13], [-21.6, -25.6], [-18.6, -29], [-8.4, -29], [-4.4, -25], [-4.4, -13.9]]); plate(g, c, cab, -29, -13);
    rivets(g, c, -20, -6, -15.4, 3.4); rivets(g, c, -18, -8, -27.6, 3.4); g.fillStyle = c.k; g.fillRect(-9.6, -26, 3.6, 1.4);
    g.fillStyle = c.h; g.beginPath(); g.arc(-13, -21, 2.4, 0, 7); g.fill(); g.strokeStyle = c.k; g.lineWidth = .8; g.stroke();       // side gun mount
    mark(g, c, -17, -19.6); extras(g, c, o, { plate: [-3, -17.6, 16, 3], stow: [-17, -30.6], ant: [-19, -28.6] });
    wear(g, o, [[8, -16, 5], [-12, -22, 5], [-8, -9, 4]]);
  };

  /* Schneider CA1, 1916: a tall box overhanging short tracks, boat nose with a wire-cutter prow, tail skid */
  M.schneider = function (g, o) {
    const c = pal('#6f7a55', o); shadow(g, 31);
    g.strokeStyle = c.d; g.lineWidth = 2; g.beginPath(); g.moveTo(-24, -10); g.lineTo(-32, -3); g.lineTo(-24, -4.4); g.stroke();   // tail skid
    g.lineWidth = 1.8; g.beginPath(); g.moveTo(22, -9.4); g.lineTo(34.6, -19.6); g.stroke();                                    // wire-cutter prow
    track(g, c, [[-19, -7], [-16, -12], [15, -12], [19, -7], [15, 0], [-15, 0]], o);
    wheel(g, c, 15, -7, 3.2, o); wheel(g, c, -15, -7, 3.2, o); for (let i = 0; i < 7; i++) wheel(g, c, -12.6 + i * 4.2, -2.3, 1.8, o);
    gun(g, c, 23.6, -14.6, o, 12, 3.6, { sleeve: 4 });
    const hull = poly([[-27, -9], [-27.6, -24], [-25, -27], [12, -27], [20, -23], [31, -12.4], [23, -8.4]]);
    plate(g, c, hull, -27, -8); if (!o.wreck && !c.own) camo(g, hull, ['#8e6f44', '#444f33', '#bca462'], 7);
    g.strokeStyle = c.k; g.lineWidth = 1; g.stroke(hull); rivets(g, c, -25, 22, -10.6, 4.2); rivets(g, c, -24, 11, -25.2, 4.2);
    const roof = poly([[-21, -27], [-20, -29.8], [7, -29.8], [9, -27]]); plate(g, c, roof, -30, -27);                              // raised roof
    g.fillStyle = c.h; g.beginPath(); g.arc(23.6, -14.6, 3.6, 0, 7); g.fill(); g.strokeStyle = c.k; g.lineWidth = 1; g.stroke();   // gun mount
    g.beginPath(); g.arc(-2, -18, 2.6, 0, 7); g.fill(); g.stroke(); g.strokeStyle = c.k; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-2, -18); g.lineTo(2.6, -18.8); g.stroke();   // side machine gun
    g.fillStyle = c.k; g.fillRect(12, -22.4, 4.4, 1.6); g.strokeStyle = c.d; g.lineWidth = .7; g.strokeRect(-24, -21.6, 7, 10);   // visor, rear door
    mark(g, c, -11, -17.4); extras(g, c, o, { plate: [-16, -15, 26, 3.4], stow: [-14, -31.4], ant: [-23, -27] });
    wear(g, o, [[8, -17, 6], [-18, -19, 5], [22, -17, 4]]);
  };

  /* T-34/85, 1944: five big road wheels, everything sloped, a large rounded turret set forward, long 85 mm gun */
  M.t34 = function (g, o) {
    const c = pal('#48593a', o); shadow(g, 33);
    track(g, c, [[-30, -6], [-27, -12], [26, -12], [32, -6.4], [28, 0], [-27, 0]], o);
    for (let i = 0; i < 5; i++) wheel(g, c, -20.4 + i * 10.3, -5.1, 4.9, o);
    const hull = poly([[-29.6, -12], [-27, -18.6], [-21, -21.6], [11, -21.6], [29, -13.2], [30, -12]]); plate(g, c, hull, -22, -12);
    g.strokeStyle = c.d; g.lineWidth = .7; g.beginPath(); g.moveTo(-27, -18.6); g.lineTo(-23, -12); g.moveTo(11, -21.6); g.lineTo(14, -12); g.stroke();
    g.fillStyle = c.d; for (const x of [-19, -11.4]) { g.beginPath(); g.ellipse(x, -17.4, 3.4, 2.1, 0, 0, 7); g.fill(); }             // spare fuel drums
    g.fillStyle = c.k; g.fillRect(17, -18.4, 3.6, 1.4);                                                                        // driver's hatch
    gun(g, c, 12.6, -27, o, 30, 3, { sleeve: 6 });
    const tur = new Path2D(); tur.moveTo(-10, -21.6); tur.quadraticCurveTo(-13, -31, -4, -32.4); tur.lineTo(6, -32.4); tur.quadraticCurveTo(14, -31.4, 15, -26); tur.lineTo(13, -21.6); tur.closePath(); plate(g, c, tur, -32.4, -21.6);
    const cu = poly([[-7, -32.2], [-6.4, -35], [0, -35], [.6, -32.4]]); plate(g, c, cu, -35, -32);                                 // commander's cupola
    g.strokeStyle = c.d; g.lineWidth = .8; g.beginPath(); g.moveTo(-8, -27.6); g.lineTo(1, -27.6); g.stroke();                    // hand rail
    g.fillStyle = c.d; g.beginPath(); g.ellipse(5, -32.6, 2, 1.2, 0, Math.PI, 0); g.fill();                                      // ventilator
    mark(g, c, 1, -16.8); extras(g, c, o, { plate: [-8, -15.6, 20, 3.2], stow: [-22, -22.8], ant: [9, -21.6] });
    wear(g, o, [[20, -15, 5], [-3, -27, 5], [-16, -16, 5]]);
  };

  /* Matilda II, 1939: short, squat and heavy. Armoured skirts with mud chutes, small cast turret, 2-pounder */
  M.matilda = function (g, o) {
    const c = pal('#7b7450', o); shadow(g, 28);
    track(g, c, [[-26, -7], [-23, -15], [21, -16], [27, -10], [23, 0], [-22, 0]], o);
    for (let i = 0; i < 10; i++) wheel(g, c, -19.4 + i * 4.3, -2.1, 1.7, o);
    const skirt = poly([[-23, -13.6], [20.6, -14.6], [24, -9.4], [20, -4], [-20, -4], [-23.4, -8]]); plate(g, c, skirt, -14.6, -4);
    g.fillStyle = c.k; for (let i = 0; i < 5; i++) { const x = -17 + i * 8; g.fill(poly([[x, -9.4], [x + 1.2, -10.8], [x + 4, -10.8], [x + 5.2, -9.4], [x + 5.2, -4.6], [x, -4.6]])); }   // mud chutes
    rivets(g, c, -21, 20, -12.8, 3.4);
    const hull = poly([[-24, -14.6], [-23.4, -19.6], [9, -19.6], [14, -18], [23, -15.8], [21.6, -14.6]]); plate(g, c, hull, -19.6, -14.6);
    g.fillStyle = c.d; g.fillRect(-21, -21.4, 9, 1.9); g.fillStyle = c.k; g.fillRect(10.6, -18, 2.6, 1.2);                          // exhaust, visor
    gun(g, c, 8, -24, o, 15, 2.2, { sleeve: 4.4 });
    const tur = new Path2D(); tur.moveTo(-9, -19.6); tur.quadraticCurveTo(-10.6, -28, -5, -28.6); tur.lineTo(5, -28.6); tur.quadraticCurveTo(10.4, -28, 10, -19.6); tur.closePath(); plate(g, c, tur, -28.6, -19.6);
    const cu = poly([[-5, -28.4], [-4.6, -31.4], [1.4, -31.4], [1.8, -28.6]]); plate(g, c, cu, -31.4, -28);                         // cupola
    g.fillStyle = c.d; g.fillRect(-9.4, -25.6, 2.6, 4);                                                                         // smoke dischargers
    mark(g, c, -2, -23.4); extras(g, c, o, { plate: [-18, -18.6, 22, 2.8], stow: [-18, -22.6], ant: [-7, -28] });
    wear(g, o, [[12, -11, 5], [3, -24, 4], [-14, -12, 5]]);
  };

  /* Cromwell, 1944: five big road wheels, a flat boxy hull and a slab-sided turret studded with big bolts */
  M.cromwell = function (g, o) {
    const c = pal('#59613f', o); shadow(g, 33);
    track(g, c, [[-30, -6], [-27, -12.4], [26, -12.4], [32, -6.6], [28, 0], [-27, 0]], o);
    for (let i = 0; i < 5; i++) wheel(g, c, -20.4 + i * 10.3, -5, 4.8, o);
    const hull = poly([[-29.6, -12.4], [-29.6, -19.6], [20, -19.6], [20.6, -16.4], [28, -16], [30.4, -12.4]]); plate(g, c, hull, -19.6, -12.4);
    g.strokeStyle = c.d; g.lineWidth = .7; g.beginPath(); g.moveTo(-28, -15.4); g.lineTo(24, -15.4); g.stroke(); rivets(g, c, -27, 26, -14.2, 4.4);
    g.fillStyle = c.d; g.fillRect(-28, -22.2, 10, 2.6); g.fillStyle = c.k; g.fillRect(16.4, -18.6, 2.8, 1.4);                       // rear stowage bin, driver's visor
    gun(g, c, 9, -25.6, o, 21, 3, { sleeve: 4, brake: 1 });
    const tur = poly([[-12, -19.6], [-12, -31], [10.4, -31], [10.4, -19.6]]); plate(g, c, tur, -31, -19.6);
    g.fillStyle = c.d; g.strokeStyle = c.k; g.lineWidth = .4;
    for (const [x, y] of [[-9.6, -28.8], [-2.6, -28.8], [4.4, -28.8], [-9.6, -22], [-2.6, -22], [4.4, -22]]) { g.beginPath(); g.arc(x, y, 1.15, 0, 7); g.fill(); g.stroke(); }   // the big bolts
    g.fillStyle = c.h; g.lineWidth = .8; g.fillRect(8.2, -28.6, 2.2, 6); g.strokeRect(8.2, -28.6, 2.2, 6);                           // flat mantlet plate
    const cu = poly([[-8, -31], [-7.4, -33.6], [-1, -33.6], [-.4, -31]]); plate(g, c, cu, -33.6, -31);                               // cupola
    mark(g, c, -19, -16.2); extras(g, c, o, { plate: [-12, -18.8, 24, 3], stow: [-9, -35], ant: [-10.6, -31] });
    wear(g, o, [[16, -15, 5], [-4, -25.4, 5], [-22, -16, 5]]);
  };

  /* Sherman Firefly, 1944: a Sherman with the very long 17-pounder and a radio box bolted to the turret's back */
  M.firefly = function (g, o) {
    const c = pal('#566038', o); shadow(g, 33); M._m4(g, c, o);
    const hull = new Path2D(); hull.moveTo(-26, -11); hull.lineTo(-26, -19); hull.quadraticCurveTo(-25, -22.6, -21, -22.6); hull.lineTo(7, -22.6); hull.quadraticCurveTo(13, -22, 25, -14); hull.quadraticCurveTo(28, -12, 26, -10.6); hull.closePath();
    plate(g, c, hull, -23, -10); g.strokeStyle = c.d; g.lineWidth = .7; g.beginPath(); g.moveTo(-24, -15.4); g.lineTo(18, -15.4); g.stroke();
    g.fillStyle = c.d; g.fillRect(8, -21, 7, 1.6); g.fillRect(-25, -18.6, 5, 2.4);                                                // spare track links, rear lamp guard
    gun(g, c, 10, -28.4, o, 33, 3, { sleeve: 7, brake: 1 });
    const box = poly([[-21.6, -25], [-21.6, -32], [-12, -32], [-12, -25]]); plate(g, c, box, -32, -25);                             // radio bustle
    rivets(g, c, -20.4, -14, -26.6, 3);
    const tur = new Path2D(); tur.moveTo(-13, -22.6); tur.quadraticCurveTo(-15, -33.6, -4, -34); tur.lineTo(5, -34); tur.quadraticCurveTo(13, -33, 14, -27); tur.lineTo(13, -22.6); tur.closePath(); plate(g, c, tur, -34, -22);
    g.fillStyle = c.d; g.beginPath(); g.ellipse(-4, -34, 4.4, 1.8, 0, Math.PI, 0); g.fill();                                     // commander's hatch
    g.fillStyle = c.h; g.fillRect(8.4, -32, 5.6, 7.4); g.strokeStyle = c.k; g.lineWidth = .8; g.strokeRect(8.4, -32, 5.6, 7.4);     // the wide 17-pounder mantlet
    mark(g, c, -16, -17.6); extras(g, c, o, { plate: [-20, -15, 30, 3.6], stow: [-9, -35.6], ant: [-19, -32] });
    wear(g, o, [[14, -17, 6], [-6, -28, 5], [-18, -18, 5]]);
  };

  /* Centurion, 1945: long hull, six road wheels behind bazooka plates, big angular turret hung with stowage bins */
  M.centurion = function (g, o) {
    const c = pal('#4d5a3c', o); shadow(g, 36);
    track(g, c, [[-33, -6], [-30, -12.6], [29, -12.6], [35, -7], [31, 0], [-30, 0]], o);
    for (let i = 0; i < 6; i++) wheel(g, c, -24.6 + i * 9.8, -4.5, 4.2, o);
    const hull = poly([[-32.6, -12.6], [-31.6, -19], [-28, -21], [13, -21], [31, -15.4], [33, -12.6]]); plate(g, c, hull, -21, -12.6);
    const skirt = poly([[-29.6, -14.6], [29, -14.6], [30, -6.4], [-29.6, -6.4]]); plate(g, c, skirt, -14.6, -6.4);                   // bazooka plates
    g.strokeStyle = c.k; g.lineWidth = .6; g.beginPath(); for (const x of [-15, 0, 15]) { g.moveTo(x, -14.6); g.lineTo(x, -6.4); } g.stroke(); rivets(g, c, -27, 27, -13.4, 5);
    g.fillStyle = c.d; g.fillRect(-29, -23, 8, 2); g.fillStyle = c.k; g.fillRect(19, -18.6, 3, 1.3);                                // exhaust cover, driver's hatch
    gun(g, c, 13, -28, o, 32, 3.2, { sleeve: 7 });
    const tur = poly([[-17, -21], [-19.6, -26], [-17.6, -33], [5, -34.6], [11.6, -33], [15, -28.6], [14, -21]]); plate(g, c, tur, -34.6, -21);
    g.fillStyle = c.h; g.strokeStyle = c.k; g.lineWidth = .7;
    for (const x of [-16.6, -7.4]) { g.fillRect(x, -30.6, 8.4, 6.4); g.strokeRect(x, -30.6, 8.4, 6.4); g.beginPath(); g.moveTo(x, -28.6); g.lineTo(x + 8.4, -28.6); g.stroke(); }   // stowage bins
    g.fillStyle = c.d; g.fillRect(4, -26.4, 3.4, 3.4);                                                                          // smoke dischargers
    const cu = poly([[-7, -34], [-6.4, -37], [.4, -37], [1, -34.4]]); plate(g, c, cu, -37, -34);                                   // cupola
    mark(g, c, 22, -10.4); extras(g, c, o, { plate: [-12, -20.2, 22, 2.8], stow: [-25, -22.6], ant: [-15, -33] });
    wear(g, o, [[8, -11, 6], [8, -29, 5], [-22, -11, 5]]);
  };

  /* M48 Patton, 1953: boat-shaped cast hull, turtle-shell turret with a tall cupola, six wheels and return rollers */
  M.patton = function (g, o) {
    const c = pal('#5a6338', o); shadow(g, 35);
    track(g, c, [[-32, -6], [-29, -13], [28, -13], [34, -7], [30, 0], [-29, 0]], o);
    for (let i = 0; i < 6; i++) wheel(g, c, -24 + i * 9.6, -4.4, 4.1, o);
    for (let i = 0; i < 5; i++) wheel(g, c, -19.2 + i * 9.6, -10.8, 1.5, o);                                                       // return rollers
    const hull = new Path2D(); hull.moveTo(-31, -12.4); hull.lineTo(-31, -18); hull.quadraticCurveTo(-30.4, -21.6, -26, -21.6); hull.lineTo(8, -21.6); hull.quadraticCurveTo(22, -21, 31, -16); hull.quadraticCurveTo(35, -13.6, 31.6, -12.4); hull.closePath();
    plate(g, c, hull, -21.6, -12.4); g.strokeStyle = c.d; g.lineWidth = .7; g.beginPath(); g.moveTo(-30, -15.6); g.lineTo(27, -15.6); g.stroke();
    g.fillStyle = c.d; for (let x = -28; x < -16; x += 2.6) g.fillRect(x, -20.4, 1.4, 3.6);                                        // engine grilles
    g.fillRect(-12, -23.4, 9, 1.8);                                                                                             // fender stowage
    gun(g, c, 12.6, -27, o, 30, 3.2, { sleeve: 6, brake: 1 });
    const tur = new Path2D(); tur.moveTo(-17, -21.6); tur.quadraticCurveTo(-22, -27, -13, -31); tur.quadraticCurveTo(-2, -35.4, 9, -31.6); tur.quadraticCurveTo(17, -28.4, 15, -21.6); tur.closePath(); plate(g, c, tur, -34, -21.6);
    g.strokeStyle = c.d; g.lineWidth = .8; g.beginPath(); g.moveTo(-17, -26); g.lineTo(-8, -26); g.stroke();                      // bustle rail
    const cu = poly([[-6, -32.6], [-5.6, -37.4], [1.4, -37.4], [2.4, -33]]); plate(g, c, cu, -37.4, -32.6);                         // the tall cupola
    g.fillStyle = c.k; g.fillRect(-3.6, -36, 3.6, 1.2); g.strokeStyle = c.k; g.lineWidth = 1.2; g.beginPath(); g.moveTo(1.6, -35.6); g.lineTo(8.6, -36.6); g.stroke();   // vision block, its machine gun
    mark(g, c, 2, -18.6); extras(g, c, o, { plate: [-14, -19.6, 12, 3], stow: [-16, -33.4], ant: [-14, -30.4] });
    wear(g, o, [[20, -16.6, 5], [3, -27, 5], [-22, -17, 5]]);
  };

  /* T-55, 1958: very low. Five big wheels with a gap behind the first, half-egg dome turret, fuel cells on the fender */
  M.t55 = function (g, o) {
    const c = pal('#3f5233', o); shadow(g, 34);
    track(g, c, [[-31, -5.6], [-28, -11], [27, -11], [33, -6], [29, 0], [-28, 0]], o);
    wheel(g, c, -27.4, -6, 3, o); for (const x of [-19.4, -9.4, .6, 10.6, 24]) wheel(g, c, x, -4.9, 4.7, o);
    const hull = poly([[-30.4, -11], [-30.4, -16], [-27, -17.6], [13, -17.6], [31, -12.6], [31.6, -11]]); plate(g, c, hull, -17.6, -11);
    g.fillStyle = c.d; g.strokeStyle = c.k; g.lineWidth = .6;
    for (const x of [-11.6, -3, 5.6]) { g.fillRect(x, -16.6, 7.4, 3.6); g.strokeRect(x, -16.6, 7.4, 3.6); }                          // fuel cells on the fender
    g.beginPath(); g.ellipse(-26, -19.6, 3.6, 2.3, 0, 0, 7); g.fill(); g.stroke();                                               // rear fuel drum
    g.strokeStyle = c.d; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-22, -14.4); g.lineTo(-15, -14.4); g.stroke();                // exhaust outlet
    gun(g, c, 11, -22, o, 32, 3, { sleeve: 5 });
    const tur = new Path2D(); tur.moveTo(-13, -17.6); tur.quadraticCurveTo(-14.6, -27, 0, -27.6); tur.quadraticCurveTo(13, -27, 15, -17.6); tur.closePath(); plate(g, c, tur, -27.6, -17.6);
    g.fillStyle = c.d; g.beginPath(); g.ellipse(-4, -27.2, 4, 1.7, 0, Math.PI, 0); g.fill();                                     // commander's hatch
    g.strokeStyle = c.d; g.lineWidth = .8; g.beginPath(); g.moveTo(-11, -22.6); g.quadraticCurveTo(-7, -24.4, -2, -24.6); g.stroke();   // hand rail
    mark(g, c, 3, -21.4); extras(g, c, o, { plate: [14, -15.6, 13, 2.6], stow: [-9, -18.8], ant: [-9.6, -26] });
    wear(g, o, [[20, -14, 5], [5, -22, 4], [-20, -14, 5]]);
  };
})();
