'use strict';
/* ============ Tank Assault: the player's tanks ============
   Eight real tanks drawn from shapes, each recognisable by its silhouette:
   Renault FT, Gun Carrier Mark I, Saint-Chamond, Mark IV (1917) and
   M4 Sherman, M7 Priest, SU-85, Churchill (1941 to 1943).
   Each is drawn at the origin (0,0 = the ground under its middle), facing right. No flags or national markings.
   o = { ang, kick, tr (track travel), a, b (upgrade tiers), shots, hpf (health 0..1), wreck } */
var TA = globalThis.TA || (globalThis.TA = {});
(function () {
  const T = TA.T = {};
  function sh(hex, k) { const n = parseInt(hex.slice(1), 16), f = v => Math.max(0, Math.min(255, Math.round(v * k))); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; }
  /* Colours for a tank. o.paint (a hex colour) replaces the tank's own colour; o.camo and o.mark choose a pattern and a marking. */
  function pal(h, o) {
    o = o || {};
    if (o.wreck) return { h: '#2b2723', d: '#191614', l: '#3d3731', t: '#111010', w: '#2a2622', a: '#2b2723', k: '#0c0b0a', lk: '#2a2622' };
    h = o.paint || h;
    return { h, d: sh(h, .58), l: sh(h, 1.4), t: '#24231d', w: '#605e53', a: o.markCol || '#e0b850', k: '#16150f', lk: '#57554b', camo: o.camo || '', mark: o.mark || 'chevron', num: o.num || 7, own: !!(o.paint || o.camo) };
  }
  function poly(pts) { const p = new Path2D(); pts.forEach((q, i) => i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1])); p.closePath(); return p; }
  function plate(g, c, p, y0, y1) {                       // a painted armor plate: lit from above, outlined
    const gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, c.l); gr.addColorStop(.42, c.h); gr.addColorStop(1, c.d);
    g.fillStyle = gr; g.fill(p); if (c.camo) pattern(g, c, p);
    g.strokeStyle = c.k; g.lineWidth = 1; g.lineJoin = 'round'; g.stroke(p);
  }
  /* Camouflage, painted inside one plate. */
  function pattern(g, c, p) {
    g.save(); g.clip(p); const dk = sh(c.h, .52), lt = sh(c.h, 1.45), hsh = i => ((i * 2654435761) >>> 0) % 1000 / 1000;
    if (c.camo === 'blotch') { g.globalAlpha = .6; for (let i = 0; i < 12; i++) { g.fillStyle = i % 3 ? dk : lt; g.beginPath(); g.ellipse(-38 + hsh(i + 1) * 76, -3 - hsh(i + 40) * 34, 5 + hsh(i + 9) * 6, 3 + hsh(i + 70) * 3, hsh(i) * 3, 0, 7); g.fill(); } }
    else if (c.camo === 'stripe') { g.globalAlpha = .5; g.fillStyle = dk; for (let x = -60; x < 50; x += 13) { g.beginPath(); g.moveTo(x, 2); g.lineTo(x + 5, 2); g.lineTo(x + 25, -40); g.lineTo(x + 20, -40); g.fill(); } }
    else if (c.camo === 'splinter') { g.globalAlpha = .58; for (let i = 0; i < 9; i++) { const x = -40 + hsh(i + 3) * 76, y = -2 - hsh(i + 30) * 34; g.fillStyle = i % 2 ? dk : lt; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 12, y - 3 - hsh(i) * 6); g.lineTo(x + 7, y + 6); g.fill(); } }
    else if (c.camo === 'pixel') { g.globalAlpha = .5; for (let i = 0; i < 150; i++) { const r = hsh(i * 7 + 1); if (r > .42) continue; g.fillStyle = r > .21 ? dk : lt; g.fillRect(-40 + (i % 25) * 3.2, -38 + Math.floor(i / 25) * 6.4 + (i % 2) * 3.2, 3.2, 3.2); } }
    else if (c.camo === 'winter') { g.globalAlpha = .62; g.strokeStyle = '#eef0ea'; g.lineWidth = 3.2; g.lineCap = 'round'; for (let i = 0; i < 11; i++) { const x = -40 + hsh(i + 5) * 78, y = -3 - hsh(i + 50) * 33; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 6 + hsh(i) * 8, y - 1.5); g.stroke(); } }
    g.restore();
  }
  function track(g, c, pts, o) {                          // the track loop, with links that crawl round when it moves
    const p = poly(pts); g.fillStyle = c.t; g.fill(p); g.strokeStyle = c.t; g.lineWidth = 3; g.lineJoin = 'round'; g.stroke(p);
    g.strokeStyle = c.lk; g.lineWidth = 1.7; g.setLineDash([2.1, 2.3]); g.lineDashOffset = -(o.tr || 0); g.stroke(p); g.setLineDash([]);
  }
  function wheel(g, c, x, y, r, o) {
    g.fillStyle = c.w; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.strokeStyle = c.k; g.lineWidth = .7; g.stroke();
    g.fillStyle = c.t; g.beginPath(); g.arc(x, y, r * .36, 0, 7); g.fill();
    if (r > 3) { const a = (o.tr || 0) / r; g.strokeStyle = c.t; g.lineWidth = .9; for (let i = 0; i < 3; i++) { const b = a + i * 2.094; g.beginPath(); g.moveTo(x + Math.cos(b) * r * .4, y + Math.sin(b) * r * .4); g.lineTo(x + Math.cos(b) * r * .85, y + Math.sin(b) * r * .85); g.stroke(); } }
  }
  function gun(g, c, x, y, o, len, th, opt) {
    opt = opt || {}; const ang = (o.wreck ? -7 : o.ang) * Math.PI / 180, k = (o.kick || 0) * 3.4, n = opt.fixed ? 1 : Math.max(1, o.shots || 1);
    len += (o.b || 0) * 2;
    g.save(); g.translate(x, y); g.rotate(-ang);
    for (let i = 0; i < n; i++) {
      const oy = (i - (n - 1) / 2) * (th + .9);
      g.fillStyle = c.d; g.fillRect(-k, oy - th / 2, len, th); g.fillStyle = c.l; g.fillRect(-k, oy - th / 2, len, th * .32);
      g.strokeStyle = c.k; g.lineWidth = .6; g.strokeRect(-k, oy - th / 2, len, th);
      if (opt.brake || o.b >= 2) { g.fillStyle = c.k; g.fillRect(len - 3.4 - k, oy - th / 2 - 1, 3.8, th + 2); }
      if (opt.sleeve) { g.fillStyle = c.h; g.fillRect(-k, oy - th / 2 - .8, opt.sleeve, th + 1.6); g.strokeRect(-k, oy - th / 2 - .8, opt.sleeve, th + 1.6); }
    }
    g.restore();
  }
  function camo(g, p, cols, seed) {                       // loose hand-painted patches, as on French tanks of 1917
    g.save(); g.clip(p); g.globalAlpha = .78;
    for (let i = 0; i < 9; i++) { const x = ((seed * 37 + i * 61) % 70) - 35, y = -6 - ((seed * 13 + i * 29) % 24); g.fillStyle = cols[i % cols.length]; g.beginPath(); g.ellipse(x, y, 7 + (i * 5) % 6, 4 + (i * 3) % 4, (i * .7) % 3, 0, 7); g.fill(); }
    g.restore();
  }
  function rivets(g, c, x0, x1, y, step) { g.fillStyle = c.d; for (let x = x0; x <= x1; x += step) g.fillRect(x, y, 1.1, 1.1); }
  function mark(g, c, x, y) {                              // the tank's marking: never a flag or national symbol
    g.fillStyle = c.a; const m = c.mark;
    if (m === 'none') return;
    if (m === 'bars') { g.fillRect(x - 3.6, y - 2.2, 7.2, 1.5); g.fillRect(x - 3.6, y + .5, 7.2, 1.5); }
    else if (m === 'diamond') { g.beginPath(); g.moveTo(x, y - 3); g.lineTo(x + 3, y); g.lineTo(x, y + 3); g.lineTo(x - 3, y); g.fill(); }
    else if (m === 'bolt') { g.beginPath(); g.moveTo(x + 1.6, y - 3.2); g.lineTo(x - 2.4, y + .5); g.lineTo(x - .2, y + .5); g.lineTo(x - 1.6, y + 3.2); g.lineTo(x + 2.4, y - .5); g.lineTo(x + .2, y - .5); g.fill(); }
    else if (m === 'number') { g.font = '900 6.4px Cinzel, Georgia, serif'; g.textAlign = 'center'; g.fillText(String(c.num), x, y + 2.3); }
    else { g.beginPath(); g.moveTo(x - 3.4, y + 2); g.lineTo(x, y - 2.4); g.lineTo(x + 3.4, y + 2); g.lineTo(x + 1.9, y + 2); g.lineTo(x, y - .1); g.lineTo(x - 1.9, y + 2); g.fill(); }
  }
  function extras(g, c, o, e) {                           // what upgrades add: bolted plate, stowage, aerial, pennant
    if (o.wreck) return;
    if (o.a >= 2 && e.plate) { const [x, y, w, h] = e.plate; g.fillStyle = c.d; g.fillRect(x, y, w, h); g.strokeStyle = c.l; g.lineWidth = .6; g.strokeRect(x, y, w, h); g.fillStyle = c.l; for (let i = x + 2; i < x + w - 1; i += 4) g.fillRect(i, y + h / 2 - .5, 1, 1); }
    if (o.a >= 3 && e.stow) { g.fillStyle = '#8a7a52'; for (let i = 0; i < 3; i++) { g.beginPath(); g.ellipse(e.stow[0] + i * 5, e.stow[1], 3, 1.9, 0, 0, 7); g.fill(); } }
    if (o.b >= 1 && e.ant) { g.strokeStyle = c.k; g.lineWidth = .7; g.beginPath(); g.moveTo(e.ant[0], e.ant[1]); g.lineTo(e.ant[0] - 2, e.ant[1] - 13 - o.b * 2); g.stroke(); if (o.b >= 3) { g.fillStyle = c.a; g.beginPath(); g.moveTo(e.ant[0] - 2, e.ant[1] - 19); g.lineTo(e.ant[0] + 5, e.ant[1] - 17); g.lineTo(e.ant[0] - 1.6, e.ant[1] - 14.6); g.fill(); } }
  }
  function wear(g, o, spots) {                            // battle damage as health drops
    if (o.wreck || o.hpf == null || o.hpf > .6) return;
    const n = o.hpf > .3 ? 2 : spots.length;
    for (let i = 0; i < n; i++) { const [x, y, r] = spots[i], q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(8,6,5,.85)'); q.addColorStop(.6, 'rgba(20,14,10,.45)'); q.addColorStop(1, 'rgba(20,14,10,0)'); g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(10,8,6,.7)'; g.lineWidth = .7; g.beginPath(); g.moveTo(spots[0][0] - 3, spots[0][1] - 2); g.lineTo(spots[0][0] + 1, spots[0][1]); g.lineTo(spots[0][0] - 1, spots[0][1] + 3); g.stroke();
  }
  function shadow(g, w) { g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(0, 1.2, w, 3.4, 0, 0, 7); g.fill(); }

  const M = {
    /* Renault FT, 1917: tiny two-man tank, big front idler wheel, tail skid, little round turret */
    ft(g, o) {
      const c = pal('#7d8652', o); shadow(g, 25);
      g.strokeStyle = c.d; g.lineWidth = 2; g.beginPath(); g.moveTo(-15, -10); g.lineTo(-29, -4); g.lineTo(-17, -4); g.stroke();   // tail skid
      track(g, c, [[-21, -6], [-17, -11], [10, -17], [18, -16], [22, -9], [17, -1], [-16, 0]], o);
      wheel(g, c, 14, -9, 6.6, o); wheel(g, c, -15, -5.6, 4.4, o); for (let i = 0; i < 5; i++) wheel(g, c, -9 + i * 4.4, -2.4, 1.9, o);
      const hull = poly([[-17, -10], [-15, -20], [-4, -22], [6, -21], [12, -16], [9, -10]]);
      plate(g, c, hull, -22, -10); if (!o.wreck && !c.own) camo(g, hull, ['#8c6c40', '#4d5935', '#b09a5c'], 3);
      g.strokeStyle = c.k; g.lineWidth = 1; g.stroke(hull); rivets(g, c, -13, 7, -12.4, 4);
      g.fillStyle = c.d; g.fillRect(4, -19, 5, 3);                                             // driver's visor
      gun(g, c, -2, -26, o, 13, 2.2, { sleeve: 4 });
      const tur = poly([[-9, -21], [-10, -28], [-7, -31], [3, -31], [6, -28], [5, -21]]); plate(g, c, tur, -31, -21);
      g.fillStyle = c.h; g.beginPath(); g.ellipse(-2, -31, 4, 2, 0, Math.PI, 0); g.fill(); g.stroke(); rivets(g, c, -8, 3, -23, 3.6);
      mark(g, c, -8, -15); extras(g, c, o, { plate: [-14, -13.5, 20, 3.4], stow: [-12, -22.5], ant: [-8, -30] });
      wear(g, o, [[2, -16, 5], [-9, -25, 4], [-12, -14, 5]]);
    },
    /* Gun Carrier Mark I, 1917: a howitzer carried between low track frames, crew cab at the back */
    gc(g, o) {
      const c = pal('#7c744a', o); shadow(g, 32);
      track(g, c, [[-29, -5], [-27, -12], [22, -14], [30, -8], [26, 0], [-25, 0]], o);
      for (let i = 0; i < 9; i++) wheel(g, c, -21 + i * 5.2, -2.4, 1.9, o); wheel(g, c, 25, -7.6, 3.8, o); wheel(g, c, -24, -6.6, 3.6, o);
      const cab = poly([[-27, -12], [-27, -24], [-24, -26], [-8, -26], [-5, -22], [-4, -12.6]]); plate(g, c, cab, -26, -12);
      rivets(g, c, -25, -7, -15, 3.4); rivets(g, c, -25, -9, -23.4, 3.4); g.fillStyle = c.k; g.fillRect(-12, -22, 5, 2.4);
      g.fillStyle = c.d; g.fillRect(-16, -30, 2.4, 5);                                         // exhaust
      const deck = poly([[-4, -12.6], [22, -14], [22, -16], [-4, -15]]); plate(g, c, deck, -16, -12);
      gun(g, c, 4, -18, o, 15, 5.6, { fixed: o.shots <= 1, brake: 1 });                        // the howitzer
      g.fillStyle = c.h; g.beginPath(); g.arc(4, -17, 5.4, 0, 7); g.fill(); g.strokeStyle = c.k; g.lineWidth = 1; g.stroke();   // cradle
      g.fillStyle = c.d; g.beginPath(); g.arc(4, -17, 2, 0, 7); g.fill();
      for (const x of [15, 20]) { const b = poly([[x - 3, -15], [x - 3, -21], [x + 2, -21], [x + 3, -15]]); plate(g, c, b, -21, -15); }   // the two little front cabs
      mark(g, c, -19, -19); extras(g, c, o, { plate: [-25, -11.6, 24, 3.2], stow: [-22, -27.4], ant: [-24, -26] });
      wear(g, o, [[-14, -18, 5], [12, -14, 4], [-22, -14, 5]]);
    },
    /* Saint-Chamond, 1917: a long box of a hull overhanging short tracks, 75 mm gun in the nose */
    stch(g, o) {
      const c = pal('#73805a', o); shadow(g, 34);
      track(g, c, [[-19, -10], [-19, -3], [-15, 0], [12, 0], [17, -4], [17, -10]], o);
      for (let i = 0; i < 7; i++) wheel(g, c, -14 + i * 4.4, -2.4, 1.9, o);
      gun(g, c, 22, -17, o, 23, 3, { sleeve: 7 });
      const hull = poly([[-31, -9], [-32, -21], [-28, -25], [14, -26], [26, -23], [35, -15], [30, -8]]);
      plate(g, c, hull, -26, -8); if (!o.wreck && !c.own) camo(g, hull, ['#93744a', '#3f4a30', '#c2a866'], 5);
      g.strokeStyle = c.k; g.lineWidth = 1; g.stroke(hull); rivets(g, c, -29, 26, -11, 4.2); rivets(g, c, -28, 12, -23.6, 4.2);
      for (const x of [-22, 6]) { const cu = poly([[x, -25.6], [x + 1, -29.6], [x + 7, -29.6], [x + 8, -25.6]]); plate(g, c, cu, -30, -25); }
      g.fillStyle = c.k; g.fillRect(-10, -19, 6, 2.2); g.fillRect(4, -19, 6, 2.2);             // side gun ports
      mark(g, c, -20, -16); extras(g, c, o, { plate: [-26, -15, 30, 3.4], stow: [-8, -27.4], ant: [-26, -25] });
      wear(g, o, [[10, -16, 6], [-16, -19, 5], [24, -14, 5]]);
    },
    /* Mark IV, 1917: the lozenge. Tracks run right round the hull, guns sit in side sponsons */
    mk4(g, o) {
      const c = pal('#766a40', o); shadow(g, 34);
      track(g, c, [[-31, -8], [-25, -23], [20, -27], [28, -22], [32, -12], [25, 0], [-22, 0]], o);
      const side = poly([[-24, -7], [-20, -20], [18, -23], [25, -12], [20, -4], [-18, -4]]); plate(g, c, side, -23, -4);
      rivets(g, c, -18, 18, -19.4, 3.6); rivets(g, c, -17, 18, -6.6, 3.6);
      const cab = poly([[2, -26.4], [3, -32], [15, -32], [17, -27.6]]); plate(g, c, cab, -32, -26); g.fillStyle = c.k; g.fillRect(11, -30.4, 4, 1.6);
      g.strokeStyle = c.d; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-23, -25); g.lineTo(2, -30); g.stroke();   // unditching rail
      g.fillStyle = '#5a4a30'; g.fillRect(-20, -27.6, 16, 2.6);                                 // the unditching beam
      gun(g, c, 6, -13, o, 16, 2.8, { sleeve: 5 });
      const spon = poly([[-9, -18], [-9, -7], [9, -7], [12, -10], [12, -16], [9, -18]]); plate(g, c, spon, -18, -7); rivets(g, c, -7, 8, -9.6, 3.4);
      mark(g, c, -15, -13); extras(g, c, o, { plate: [-8, -22, 22, 3.2], stow: [8, -33.4], ant: [4, -32] });
      wear(g, o, [[16, -14, 6], [-13, -11, 5], [-3, -21, 5]]);
    },
    /* the Sherman's running gear, shared with the Priest */
    _m4(g, c, o) {
      track(g, c, [[-28, -6], [-25, -11], [23, -11], [29, -6], [25, 0], [-24, 0]], o);
      wheel(g, c, 24, -6, 4, o); wheel(g, c, -24, -5.6, 3.6, o);
      for (let i = 0; i < 3; i++) { const x = -15 + i * 15; wheel(g, c, x - 3.4, -2.9, 2.8, o); wheel(g, c, x + 3.4, -2.9, 2.8, o); g.fillStyle = c.w; g.fillRect(x - 1.4, -7.4, 2.8, 3); g.beginPath(); g.arc(x, -9.2, 1.4, 0, 7); g.fill(); }
    },
    /* M4 Sherman, 1942: tall, rounded cast hull and turret */
    sherman(g, o) {
      const c = pal('#5f6b3a', o); shadow(g, 32); M._m4(g, c, o);
      const hull = new Path2D(); hull.moveTo(-26, -11); hull.lineTo(-26, -19); hull.quadraticCurveTo(-25, -22.6, -21, -22.6); hull.lineTo(7, -22.6); hull.quadraticCurveTo(13, -22, 25, -14); hull.quadraticCurveTo(28, -12, 26, -10.6); hull.closePath();
      plate(g, c, hull, -23, -10); g.strokeStyle = c.d; g.lineWidth = .7; g.beginPath(); g.moveTo(-24, -15.4); g.lineTo(18, -15.4); g.stroke();
      g.fillStyle = c.d; g.fillRect(-24, -25, 9, 2.6);                                         // rear stowage
      gun(g, c, 10, -28.4, o, 21, 3, { sleeve: 5 });
      const tur = new Path2D(); tur.moveTo(-13, -22.6); tur.quadraticCurveTo(-15, -33.6, -4, -34); tur.lineTo(5, -34); tur.quadraticCurveTo(13, -33, 14, -27); tur.lineTo(13, -22.6); tur.closePath(); plate(g, c, tur, -34, -22);
      g.fillStyle = c.d; g.beginPath(); g.ellipse(-4, -34, 4.4, 1.8, 0, Math.PI, 0); g.fill();   // commander's hatch
      g.fillStyle = c.h; g.fillRect(9, -31.4, 5, 6.4); g.strokeStyle = c.k; g.lineWidth = .8; g.strokeRect(9, -31.4, 5, 6.4);   // gun shield
      mark(g, c, -16, -17.6); extras(g, c, o, { plate: [-20, -15, 30, 3.6], stow: [-11, -35.6], ant: [-11, -33] });
      wear(g, o, [[14, -17, 6], [-6, -28, 5], [-18, -18, 5]]);
    },
    /* M7 Priest, 1942: an open-topped box on Sherman tracks, howitzer in front, round "pulpit" beside it */
    priest(g, o) {
      const c = pal('#5f6b3a', o); shadow(g, 32); M._m4(g, c, o);
      gun(g, c, 8, -22, o, 19, 4.8, { fixed: o.shots <= 1, brake: 1, sleeve: 7 });
      const box = poly([[-26, -11], [-27, -24], [6, -25], [13, -21], [25, -14], [26, -10.6]]); plate(g, c, box, -25, -10);
      g.strokeStyle = c.d; g.lineWidth = .7; g.beginPath(); g.moveTo(-25, -17); g.lineTo(18, -17); g.stroke(); rivets(g, c, -24, 4, -22.6, 4);
      g.fillStyle = c.k; g.fillRect(-25, -25.4, 30, 1.4);                                      // the open top, seen edge-on
      const pul = new Path2D(); pul.moveTo(8, -21); pul.lineTo(8, -30); pul.quadraticCurveTo(13, -32.6, 18, -30); pul.lineTo(18, -19); pul.closePath(); plate(g, c, pul, -32, -19);   // the pulpit
      g.strokeStyle = c.k; g.lineWidth = 1.3; g.beginPath(); g.moveTo(13, -31); g.lineTo(24, -35); g.stroke();   // its machine gun
      g.fillStyle = c.d; g.fillRect(-22, -28.4, 8, 3);
      mark(g, c, -14, -20.4); extras(g, c, o, { plate: [-22, -16.4, 30, 3.6], stow: [-10, -27], ant: [-25, -24] });
      wear(g, o, [[2, -18, 6], [-16, -20, 5], [18, -15, 5]]);
    },
    /* SU-85, 1943: a long gun in a low sloped casemate on the T-34's big road wheels */
    su85(g, o) {
      const c = pal('#4f6238', o); shadow(g, 34);
      track(g, c, [[-29, -6], [-26, -11.6], [25, -11.6], [31, -6], [27, 0], [-26, 0]], o);
      for (let i = 0; i < 5; i++) wheel(g, c, -20 + i * 10, -5, 4.7, o);
      g.fillStyle = c.d; for (const x of [-22, -15]) { g.beginPath(); g.ellipse(x, -17, 3.2, 2.2, 0, 0, 7); g.fill(); }   // spare fuel drums
      gun(g, c, 13, -19.6, o, 29, 3, { sleeve: 8 });
      const hull = poly([[-28, -11.6], [-27, -16], [-11, -26.6], [5, -26.6], [27, -14], [28, -11.6]]); plate(g, c, hull, -27, -11);
      g.strokeStyle = c.d; g.lineWidth = .7; g.beginPath(); g.moveTo(5, -26.6); g.lineTo(9, -11.6); g.stroke();
      g.fillStyle = c.h; g.beginPath(); g.arc(13, -19.6, 4.6, 0, 7); g.fill(); g.strokeStyle = c.k; g.lineWidth = 1; g.stroke();   // ball mantlet
      const cu = poly([[-8, -26.6], [-7, -30], [-1, -30], [0, -26.6]]); plate(g, c, cu, -30, -26);
      mark(g, c, -8, -18); extras(g, c, o, { plate: [-20, -15.4, 22, 3.2], stow: [-16, -24], ant: [-9, -29] });
      wear(g, o, [[18, -16, 6], [-4, -21, 5], [-18, -15, 5]]);
    },
    /* Churchill, 1941: long and low, tracks the full height of the hull, a small square turret */
    churchill(g, o) {
      const c = pal('#566246', o); shadow(g, 36);
      track(g, c, [[-33, -8], [-29, -18.6], [27, -18.6], [34, -10], [29, 0], [-28, 0]], o);
      for (let i = 0; i < 11; i++) wheel(g, c, -25 + i * 5, -2.5, 2.1, o);
      const side = poly([[-26, -15.6], [26, -15.6], [29, -9], [26, -6], [-25, -6], [-28, -9]]); plate(g, c, side, -16, -6);
      g.fillStyle = c.d; g.fillRect(-7, -14, 12, 6); g.strokeStyle = c.k; g.lineWidth = .7; g.strokeRect(-7, -14, 12, 6); for (let x = -5; x < 4; x += 2.4) g.fillRect(x, -13, 1, 4);   // air intake
      g.beginPath(); g.arc(-17, -10.8, 3.2, 0, 7); g.stroke(); rivets(g, c, 9, 24, -8.6, 3.6);   // escape hatch
      const deck = poly([[-22, -18.6], [-21, -21.6], [19, -21.6], [22, -18.6]]); plate(g, c, deck, -22, -18);
      gun(g, c, 9, -27, o, 21, 3.2, { sleeve: 5 });
      const tur = poly([[-11, -21.6], [-12, -31], [-9, -32.6], [8, -32.6], [11, -30], [11, -21.6]]); plate(g, c, tur, -33, -21);
      g.fillStyle = c.d; g.fillRect(-5, -34.6, 7, 2.2); rivets(g, c, -9, 8, -23.6, 3.4);
      mark(g, c, 16, -12.4); extras(g, c, o, { plate: [-24, -20.6, 12, 2.8], stow: [-9, -34.4], ant: [-10, -32] });
      wear(g, o, [[18, -12, 6], [-2, -27, 5], [-20, -12, 5]]);
    }
  };
  /* Other files add more tanks: TA.T.M.<key> = function (g, o) {...}, built from the helpers in TA.T.h. */
  T.M = M;
  T.h = { sh, pal, poly, plate, track, wheel, gun, camo, rivets, mark, extras, wear, shadow };
  T.draw = function (g, key, o) { (M[key] || M.ft)(g, o); };
  T.has = key => !!M[key];
})();
