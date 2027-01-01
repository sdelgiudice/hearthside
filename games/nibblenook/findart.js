/* Nibble Nook: painted pictures of the finds (shells, bugs, sea creatures, treasures). Exposes window.NNFindArt.
   portrait(find, px) -> square painted <canvas> (px x px), transparent background, cached per (id, px)
   texture(find)      -> cached THREE.CanvasTexture of the 128px portrait (needs THREE at call time)
   shapes             -> names of every painter (finddata.js checks its art.shape values against these)
   Everything is drawn by code with the 2D canvas API in a -1..1 square, so any size works. */
(function () {
  'use strict';

  var PI = Math.PI, TAU = PI * 2;
  var INK = '#4a3526', CREAM = '#fff6e6', EYE = '#22160f';
  var LW = 0.062;            // ink width in drawing units (about 3.5px at 128)
  var g = null;              // the context being painted
  var GD = [0, 1];           // which way is "down" in the current (maybe rotated) frame, for shading

  /* ---------- colour helpers ---------- */
  function rgb(h) {
    h = String(h || '#888888').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16) || 0;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function hex(c) { return '#' + c.map(function (v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? '0' : '') + v.toString(16); }).join(''); }
  function mix(a, b, t) { a = rgb(a); b = rgb(b); return hex([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]); }
  function dark(c, t) { return mix(c, '#2a1a12', t); }
  function light(c, t) { return mix(c, '#ffffff', t); }
  function rgba(c, a) { c = rgb(c); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }

  /* ---------- path helpers ---------- */
  function ell(x, y, rx, ry, rot) { g.beginPath(); g.ellipse(x, y, rx, ry, rot || 0, 0, TAU); }
  function poly(pts) { g.beginPath(); pts.forEach(function (p, i) { if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.closePath(); }
  // smooth closed shape through a ring of points
  function blob(pts) {
    var n = pts.length, a = pts[n - 1], b = pts[0];
    g.beginPath(); g.moveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    for (var i = 0; i < n; i++) { a = pts[i]; b = pts[(i + 1) % n]; g.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
    g.closePath();
  }
  // smooth open line through points
  function curve(pts) {
    var n = pts.length;
    g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
    if (n === 2) { g.lineTo(pts[1][0], pts[1][1]); return; }
    for (var i = 1; i < n - 2; i++) g.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
    g.quadraticCurveTo(pts[n - 2][0], pts[n - 2][1], pts[n - 1][0], pts[n - 1][1]);
  }
  function rr(x, y, w, h, r) {
    r = Math.min(r || 0, w / 2, h / 2);
    g.beginPath(); g.moveTo(x + r, y);
    g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
    g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y);
    g.closePath();
  }
  function mx(pts, s) { return pts.map(function (p) { return [p[0] * s, p[1]]; }); }
  function mir(fn) { fn(1); fn(-1); }
  function star(n, ro, ri, a0) {
    var out = [];
    for (var i = 0; i < n * 2; i++) { var a = (a0 == null ? -PI / 2 : a0) + i * PI / n, r = i % 2 ? ri : ro; out.push([Math.cos(a) * r, Math.sin(a) * r]); }
    return out;
  }

  /* ---------- paint helpers ---------- */
  function ink(w) { g.strokeStyle = INK; g.lineWidth = w || LW; g.stroke(); }
  // filled shape with a darker lower side and an ink outline. o: {flat, w, sh:[from,to], a}
  function solid(pathFn, col, o) {
    o = o || {};
    pathFn(); g.fillStyle = o.a != null ? rgba(col, o.a) : col; g.fill();
    if (!o.flat) {
      g.save(); pathFn(); g.clip();
      var s = o.sh || [-0.25, 0.9], d = dark(col, 0.5);
      var gr = g.createLinearGradient(GD[0] * s[0], GD[1] * s[0], GD[0] * s[1], GD[1] * s[1]);
      gr.addColorStop(0, rgba(d, 0)); gr.addColorStop(1, rgba(d, 0.5));
      g.fillStyle = gr; g.fillRect(-2, -2, 4, 4);
      g.restore();
    }
    if (o.w !== 0) { pathFn(); ink(o.w); }
  }
  function E(x, y, rx, ry, rot, col, o) { solid(function () { ell(x, y, rx, ry, rot); }, col, o); }
  function B(pts, col, o) { solid(function () { blob(pts); }, col, o); }
  function Pg(pts, col, o) { solid(function () { poly(pts); }, col, o); }
  function R(x, y, w, h, r, col, o) { solid(function () { rr(x, y, w, h, r); }, col, o); }
  // draw inside a shape, then put its outline back on top
  function inside(pathFn, drawFn, w) { g.save(); pathFn(); g.clip(); drawFn(); g.restore(); pathFn(); ink(w); }
  function dot(x, y, r, col) { g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
  function stroke(pts, col, w) { curve(pts); g.strokeStyle = col; g.lineWidth = w; g.stroke(); }
  function leg(pts, w) { stroke(pts, INK, w || LW * 0.95); }
  // fat coloured line with an ink edge (tentacles, arms, stalks)
  function limb(pts, w, col) { stroke(pts, INK, w + LW * 1.5); stroke(pts, col, w); }
  function hi(x, y, rx, ry, rot, a) { g.fillStyle = rgba(CREAM, a == null ? 0.75 : a); ell(x, y, rx, ry, rot); g.fill(); }
  function eye(x, y, r) {
    r = r || 0.07;
    dot(x, y, r, EYE); dot(x + r * 0.32, y - r * 0.34, r * 0.4, '#ffffff');
  }
  function eyes(x, y, r) { eye(-x, y, r); eye(x, y, r); }
  function smile(x, y, r) { g.beginPath(); g.arc(x, y, r, PI * 0.15, PI * 0.85); g.strokeStyle = INK; g.lineWidth = LW * 0.6; g.stroke(); }
  function glow(x, y, r, col, a) {
    var gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, rgba(light(col, 0.3), a == null ? 0.95 : a)); gr.addColorStop(0.45, rgba(col, 0.45)); gr.addColorStop(1, rgba(col, 0));
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  }
  function sparkle(x, y, r) {
    g.fillStyle = CREAM; g.beginPath();
    g.moveTo(x, y - r); g.quadraticCurveTo(x, y, x + r, y); g.quadraticCurveTo(x, y, x, y + r);
    g.quadraticCurveTo(x, y, x - r, y); g.quadraticCurveTo(x, y, x, y - r); g.fill();
    g.strokeStyle = rgba(INK, 0.55); g.lineWidth = LW * 0.35; g.stroke();
  }
  function rot(a, fn) { g.save(); g.rotate(a); GD = [Math.sin(a), Math.cos(a)]; fn(); GD = [0, 1]; g.restore(); }
  function spiralPts(cx, cy, r0, r1, turns, a0) {
    var out = [], n = Math.ceil(turns * 14);
    for (var i = 0; i <= n; i++) { var t = i / n, a = a0 + t * turns * TAU, r = r0 + (r1 - r0) * t; out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
    return out;
  }
  function antennae(x, y, dx, dy, knob) {
    mir(function (s) {
      leg([[x * s, y], [(x + dx * 0.4) * s, y + dy * 0.8], [(x + dx) * s, y + dy]], LW * 0.7);
      if (knob) dot((x + dx) * s, y + dy, knob, INK);
    });
  }
  function bugLegs(list, w) { mir(function (s) { list.forEach(function (l) { leg(mx(l, s), w); }); }); }

  var P = {};

  /* =================== shells and beach finds =================== */

  P.scallop = function (c1, c2, c3) {
    var cy = 0.6, N = 7, a0 = PI * 1.06, a1 = PI * 1.94;
    function pt(a, k) { return [Math.cos(a) * 0.86 * k, cy + Math.sin(a) * 1.38 * k]; }
    function fan() {
      g.beginPath(); g.moveTo(-0.2, 0.66);
      for (var i = 0; i <= N; i++) {
        var b = pt(a0 + (a1 - a0) * i / N, 1);
        if (!i) g.lineTo(b[0], b[1]);
        else { var c = pt(a0 + (a1 - a0) * (i - 0.5) / N, 1.1); g.quadraticCurveTo(c[0], c[1], b[0], b[1]); }
      }
      g.lineTo(0.2, 0.66); g.closePath();
    }
    Pg([[-0.36, 0.5], [0.36, 0.5], [0.26, 0.8], [-0.26, 0.8]], c2);
    solid(fan, c1);
    inside(fan, function () {
      [0.5, 0.78].forEach(function (k) { g.beginPath(); g.ellipse(0, cy, 0.86 * k, 1.38 * k, 0, PI, TAU); g.strokeStyle = rgba(c2, 0.8); g.lineWidth = 0.11; g.stroke(); });
      for (var i = 1; i < N; i++) { var b = pt(a0 + (a1 - a0) * i / N, 1); stroke([[b[0] * 0.12, 0.6], b], rgba(dark(c1, 0.45), 0.7), 0.035); }
      hi(-0.32, -0.22, 0.12, 0.3, 0.35, 0.6); g.fillStyle = rgba(c3, 0.5); ell(0.1, -0.5, 0.2, 0.08, 0); g.fill();
    });
  };

  P.spiral = function (c1, c2, c3) {
    var body = [[0, -1.0], [0.36, -0.35], [0.72, 0.2], [0.46, 0.74], [-0.1, 0.84], [-0.62, 0.52], [-0.64, 0.0], [-0.3, -0.42]];
    function sh() { blob(body); }
    solid(sh, c1);
    inside(sh, function () {
      [[-0.52, -0.1], [-0.28, 0.25], [0.05, 0.7]].forEach(function (q) {
        stroke([[-0.9, q[0] + 0.12], [0, q[0] - 0.1], [0.9, q[0] + 0.2]], c2, 0.1);
        stroke([[-0.9, q[0] + 0.2], [0, q[0] - 0.02], [0.9, q[0] + 0.28]], rgba(INK, 0.35), 0.025);
      });
      hi(-0.3, 0.05, 0.1, 0.2, 0.3, 0.6);
    });
    E(0.2, 0.42, 0.19, 0.3, 0.35, c3, { w: LW * 0.7 });
    g.fillStyle = rgba(dark(c3, 0.5), 0.55); ell(0.22, 0.46, 0.08, 0.18, 0.35); g.fill();
  };

  P.cone = function (c1, c2, c3) {
    var body = [[-0.56, -0.5], [0, -0.62], [0.56, -0.5], [0.46, -0.1], [0.14, 0.95], [-0.14, 0.95], [-0.46, -0.1]];
    function sh() { blob(body); }
    solid(sh, c1);
    inside(sh, function () {
      for (var i = -3; i < 5; i++) stroke([[-0.8, -0.3 + i * 0.3], [0.8, -0.62 + i * 0.3]], c2, 0.11);
      hi(-0.24, -0.1, 0.07, 0.24, 0.12, 0.65);
    });
    E(0, -0.52, 0.5, 0.2, 0, c3);
    E(0, -0.62, 0.26, 0.12, 0, light(c3, 0.25), { w: LW * 0.6 });
    dot(0, -0.68, 0.05, dark(c3, 0.3));
  };

  P.clam = function (c1, c2, c3) {
    var body = [[0, -0.62], [0.5, -0.5], [0.9, 0.05], [0.62, 0.55], [0, 0.68], [-0.62, 0.55], [-0.9, 0.05], [-0.5, -0.5]];
    function sh() { blob(body); }
    solid(sh, c1);
    inside(sh, function () {
      [0.42, 0.68, 0.94, 1.18].forEach(function (r) { g.beginPath(); g.ellipse(0, -0.55, r * 0.95, r, 0, 0, PI); g.strokeStyle = rgba(c2, 0.85); g.lineWidth = 0.055; g.stroke(); });
      hi(-0.4, -0.12, 0.2, 0.09, -0.5, 0.65);
    });
    E(0, -0.5, 0.2, 0.13, 0, c3, { w: LW * 0.7 });
  };

  P.conch = function (c1, c2, c3) {
    [[-0.42, -0.42, -0.5, -0.78], [-0.1, -0.56, -0.08, -0.95], [0.24, -0.56, 0.32, -0.92], [0.54, -0.44, 0.7, -0.74]].forEach(function (s) {
      Pg([[s[0] - 0.14, s[1] + 0.12], [s[2], s[3]], [s[0] + 0.14, s[1] + 0.12]], c2);
    });
    var body = [[-1.0, -0.02], [-0.42, -0.5], [0.2, -0.6], [0.8, -0.36], [0.86, 0.22], [0.42, 0.66], [-0.1, 0.54], [-0.52, 0.28]];
    function sh() { blob(body); }
    solid(sh, c1);
    inside(sh, function () {
      [-0.62, -0.42, -0.2].forEach(function (x) { stroke([[x, -0.6], [x + 0.1, 0], [x - 0.02, 0.6]], rgba(c2, 0.9), 0.07); });
      hi(0.1, -0.36, 0.26, 0.08, -0.1, 0.6);
    });
    B([[0.06, -0.12], [0.62, -0.2], [0.74, 0.2], [0.38, 0.5], [0, 0.3]], c3, { w: LW * 0.8 });
    g.fillStyle = rgba(dark(c3, 0.45), 0.6); ell(0.36, 0.14, 0.2, 0.12, -0.3); g.fill();
  };

  P.cowrie = function (c1, c2, c3) {
    function sh() { ell(0, 0, 0.86, 0.6, 0); }
    solid(sh, c1);
    inside(sh, function () {
      [[-0.5, -0.2, 0.1], [-0.2, -0.36, 0.08], [0.12, -0.26, 0.11], [0.46, -0.3, 0.08], [-0.34, 0.02, 0.07], [0.32, 0, 0.09], [0.6, -0.06, 0.06], [-0.02, -0.04, 0.07], [-0.62, 0.02, 0.05]].forEach(function (s) { dot(s[0], s[1], s[2], c2); });
      g.fillStyle = c3; g.beginPath(); g.ellipse(0, 0.62, 0.9, 0.42, 0, 0, TAU); g.fill();
      hi(-0.3, -0.42, 0.3, 0.06, -0.12, 0.8);
    });
    leg([[-0.62, 0.3], [0, 0.4], [0.62, 0.3]], LW * 0.7);
    for (var i = -4; i <= 4; i++) leg([[i * 0.13, 0.36 - Math.abs(i) * 0.012], [i * 0.13, 0.46 - Math.abs(i) * 0.02]], LW * 0.45);
  };

  P.sanddollar = function (c1, c2, c3) {
    function sh() { ell(0, 0, 0.86, 0.84, 0); }
    solid(sh, c1);
    inside(sh, function () {
      for (var i = 0; i < 5; i++) {
        var a = -PI / 2 + i * TAU / 5;
        g.save(); g.rotate(a + PI / 2);
        ell(0, -0.34, 0.12, 0.26, 0); g.fillStyle = rgba(c2, 0.55); g.fill(); g.strokeStyle = c3; g.lineWidth = 0.035; g.stroke();
        g.fillStyle = c3; ell(0, 0.68, 0.035, 0.09, 0); g.fill();
        g.restore();
      }
      dot(0, 0, 0.06, c3);
      hi(-0.4, -0.46, 0.2, 0.08, -0.7, 0.6);
    });
  };

  P.seaglass = function (c1, c2, c3) {
    var body = [[-0.66, -0.56], [0.22, -0.84], [0.84, -0.22], [0.6, 0.62], [-0.22, 0.78], [-0.84, 0.22]];
    function sh() { blob(body); }
    sh(); g.fillStyle = rgba(c1, 0.88); g.fill();
    inside(sh, function () {
      var gr = g.createLinearGradient(-0.5, -0.7, 0.5, 0.8);
      gr.addColorStop(0, rgba(c3, 0.6)); gr.addColorStop(0.5, rgba(c1, 0)); gr.addColorStop(1, rgba(c2, 0.85));
      g.fillStyle = gr; g.fillRect(-2, -2, 4, 4);
      blob(body.map(function (p) { return [p[0] * 0.58 + 0.04, p[1] * 0.58 + 0.06]; }));
      g.strokeStyle = rgba(c3, 0.55); g.lineWidth = 0.05; g.stroke();
      hi(-0.3, -0.4, 0.22, 0.08, -0.45, 0.8); hi(0.42, 0.34, 0.06, 0.04, 0, 0.5);
    });
  };

  P.driftwood = function (c1, c2, c3) {
    Pg([[-0.34, -0.2], [-0.5, -0.7], [-0.26, -0.74], [-0.06, -0.24]], c1);
    E(-0.38, -0.72, 0.13, 0.06, 0.1, c3, { w: LW * 0.7, flat: 1 });
    var body = [[-1.0, -0.06], [-0.52, -0.42], [0.1, -0.3], [0.62, -0.46], [1.0, -0.08], [0.72, 0.36], [0.1, 0.46], [-0.52, 0.34]];
    function sh() { blob(body); }
    solid(sh, c1);
    inside(sh, function () {
      [-0.2, -0.02, 0.2].forEach(function (y, i) { stroke([[-0.9, y], [-0.3, y - 0.06 + i * 0.03], [0.0, y + (i - 1) * 0.12], [0.9, y - 0.05]], rgba(c2, 0.75), 0.035); });
      hi(-0.45, -0.2, 0.22, 0.05, -0.1, 0.55);
    });
    E(0.3, 0.02, 0.2, 0.16, 0, c2, { w: LW * 0.6 });
    ell(0.3, 0.02, 0.1, 0.08, 0); g.strokeStyle = rgba(INK, 0.6); g.lineWidth = LW * 0.5; g.stroke();
    dot(0.3, 0.02, 0.03, INK);
    E(-0.84, -0.04, 0.1, 0.17, 0.2, c3, { w: LW * 0.7, flat: 1 });
  };

  P.feather = function (c1, c2, c3) {
    rot(0.62, function () {
      var vane = [[0, -1.0], [0.3, -0.56], [0.36, 0.08], [0.22, 0.5], [0, 0.56], [-0.22, 0.5], [-0.36, 0.08], [-0.3, -0.56]];
      function sh() { blob(vane); }
      limb([[0, 0.4], [0, 0.92]], 0.05, c3);
      solid(sh, c1);
      inside(sh, function () {
        g.fillStyle = c2; g.beginPath(); g.ellipse(0, -0.86, 0.5, 0.44, 0, 0, TAU); g.fill();
        for (var i = 0; i < 7; i++) {
          var y = -0.5 + i * 0.15;
          mir(function (s) { stroke([[0, y + 0.12], [0.4 * s, y - 0.06]], rgba(dark(c1, 0.5), 0.45), 0.028); });
        }
        stroke([[0, -0.9], [0, 0.6]], c3, 0.06);
      });
      Pg([[0.3, -0.06], [0.14, 0.0], [0.33, 0.1]], INK, { flat: 1, w: 0 });
    });
  };

  P.coraltwig = function (c1, c2, c3) {
    var br = [
      [[0, 0.9], [0.02, 0.3], [-0.05, -0.2], [0.02, -0.82]],
      [[0, 0.4], [-0.3, 0.1], [-0.52, -0.3], [-0.46, -0.62]],
      [[-0.4, -0.05], [-0.7, -0.05], [-0.82, -0.28]],
      [[0, 0.15], [0.34, -0.06], [0.5, -0.4], [0.44, -0.7]],
      [[0.42, -0.2], [0.72, -0.2], [0.84, 0.02]],
      [[-0.02, -0.4], [0.2, -0.6], [0.22, -0.84]]
    ];
    br.forEach(function (b) { stroke(b, INK, 0.2 + LW * 1.5); });
    br.forEach(function (b) { stroke(b, c1, 0.2); });
    br.forEach(function (b) { stroke(b.map(function (p) { return [p[0] + 0.045, p[1] + 0.03]; }), rgba(c2, 0.6), 0.07); });
    br.forEach(function (b) { var t = b[b.length - 1]; dot(t[0], t[1], 0.06, c3); });
    hi(-0.07, 0.3, 0.035, 0.2, 0, 0.6);
  };

  P.tusk = function (c1, c2, c3) {
    function sh() {
      g.beginPath(); g.moveTo(-0.84, 0.62);
      g.quadraticCurveTo(-0.6, -0.72, 0.88, -0.78);
      g.quadraticCurveTo(-0.06, -0.3, -0.46, 0.86);
      g.quadraticCurveTo(-0.7, 0.9, -0.84, 0.62); g.closePath();
    }
    solid(sh, c1);
    inside(sh, function () {
      [[-0.75, 0.4, -0.4, 0.6], [-0.7, 0.02, -0.24, 0.24], [-0.52, -0.34, -0.04, -0.1], [-0.2, -0.6, 0.2, -0.4], [0.2, -0.76, 0.46, -0.6]].forEach(function (q) { stroke([[q[0], q[1]], [q[2], q[3]]], c2, 0.085); });
      stroke([[-0.74, 0.5], [-0.5, -0.5], [0.5, -0.74]], rgba(c3, 0.7), 0.05);
    });
    E(-0.64, 0.74, 0.2, 0.09, 0.6, dark(c2, 0.3), { w: LW * 0.7, flat: 1 });
  };

  /* =================== bugs =================== */

  P.butterfly = function (c1, c2, c3) {
    mir(function (s) {
      var low = mx([[0.06, 0.0], [0.5, 0.02], [0.8, 0.36], [0.6, 0.86], [0.2, 0.64]], s);
      function lw() { blob(low); }
      solid(lw, light(c1, 0.18));
      inside(lw, function () { blob(low); g.strokeStyle = c2; g.lineWidth = 0.14; g.stroke(); dot(0.46 * s, 0.44, 0.08, c3); });
    });
    mir(function (s) {
      var up = mx([[0.06, -0.16], [0.34, -0.92], [0.92, -0.8], [0.98, -0.2], [0.52, 0.1], [0.1, 0.04]], s);
      function uw() { blob(up); }
      solid(uw, c1);
      inside(uw, function () {
        blob(up); g.strokeStyle = c2; g.lineWidth = 0.2; g.stroke();
        dot(0.62 * s, -0.5, 0.1, c3); dot(0.38 * s, -0.28, 0.06, c3);
        stroke([[0.08 * s, -0.1], [0.5 * s, -0.5]], rgba(c2, 0.6), 0.03);
      });
    });
    antennae(0.03, -0.52, 0.24, -0.34, 0.04);
    E(0, 0.04, 0.09, 0.42, 0, '#6a4a34', { w: LW * 0.8 });
    E(0, -0.44, 0.12, 0.11, 0, '#7a583e', { w: LW * 0.8 });
    dot(-0.05, -0.46, 0.028, CREAM); dot(0.05, -0.46, 0.028, CREAM);
  };

  P.moth = function (c1, c2, c3) {
    mir(function (s) { B(mx([[0.04, 0.1], [0.5, 0.34], [0.58, 0.78], [0.22, 0.86], [0.04, 0.5]], s), light(c1, 0.25)); });
    mir(function (s) {
      var w = mx([[0.04, -0.5], [0.32, -0.66], [0.98, 0.1], [0.86, 0.56], [0.36, 0.46], [0.04, 0.2]], s);
      function fw() { blob(w); }
      solid(fw, c1);
      inside(fw, function () {
        stroke([[0.1 * s, 0.1], [0.5 * s, -0.1], [0.74 * s, -0.36]], c2, 0.1);
        stroke([[0.2 * s, 0.5], [0.62 * s, 0.3], [0.98 * s, 0.14]], c2, 0.08);
        dot(0.48 * s, 0.12, 0.085, c3); dot(0.48 * s, 0.12, 0.04, dark(c2, 0.3));
      });
    });
    mir(function (s) {
      leg([[0.06 * s, -0.6], [0.2 * s, -0.84], [0.42 * s, -0.92]], LW * 0.7);
      for (var i = 0; i < 4; i++) leg([[(0.12 + i * 0.08) * s, -0.72 - i * 0.06], [(0.18 + i * 0.08) * s, -0.6 - i * 0.07]], LW * 0.45);
    });
    function bd() { ell(0, 0.08, 0.17, 0.5, 0); }
    solid(bd, c3);
    inside(bd, function () { [-0.1, 0.1, 0.3].forEach(function (y) { stroke([[-0.3, y], [0.3, y]], rgba(c2, 0.6), 0.05); }); });
    E(0, -0.5, 0.17, 0.14, 0, light(c3, 0.1));
    eyes(0.08, -0.52, 0.045);
  };

  P.beetle = function (c1, c2, c3) {
    bugLegs([[[0.3, -0.3], [0.64, -0.46], [0.8, -0.7]], [[0.4, 0.1], [0.8, 0.08], [0.92, 0.26]], [[0.36, 0.44], [0.66, 0.64], [0.74, 0.9]]], LW * 1.1);
    antennae(0.08, -0.74, 0.26, -0.2, 0.045);
    E(0, -0.64, 0.22, 0.17, 0, dark(c2, 0.25));
    E(0, -0.38, 0.4, 0.23, 0, c2);
    function el() { ell(0, 0.22, 0.52, 0.62, 0); }
    solid(el, c1);
    inside(el, function () {
      mir(function (s) { stroke([[0.22 * s, -0.3], [0.3 * s, 0.3], [0.16 * s, 0.76]], rgba(c3, 0.6), 0.06); });
      hi(-0.26, -0.04, 0.08, 0.22, 0.2, 0.7);
    });
    leg([[0, -0.38], [0, 0.82]], LW * 0.6);
    dot(-0.09, -0.69, 0.035, CREAM); dot(0.09, -0.69, 0.035, CREAM);
    dot(-0.09, -0.69, 0.018, EYE); dot(0.09, -0.69, 0.018, EYE);
  };

  P.stagbeetle = function (c1, c2, c3) {
    bugLegs([[[0.28, -0.16], [0.62, -0.26], [0.8, -0.1]], [[0.36, 0.2], [0.74, 0.26], [0.86, 0.46]], [[0.3, 0.52], [0.58, 0.74], [0.6, 0.96]]], LW * 1.1);
    mir(function (s) {
      limb([[0.12 * s, -0.5], [0.5 * s, -0.66], [0.46 * s, -0.98], [0.16 * s, -0.9]], 0.1, c2);
      limb([[0.44 * s, -0.78], [0.26 * s, -0.72]], 0.07, c2);
    });
    E(0, -0.42, 0.28, 0.16, 0, c2);
    E(0, -0.2, 0.38, 0.2, 0, c1);
    function el() { ell(0, 0.34, 0.42, 0.54, 0); }
    solid(el, c1);
    inside(el, function () { hi(-0.2, 0.14, 0.07, 0.26, 0.12, 0.8); stroke([[0.24, 0], [0.3, 0.4], [0.16, 0.8]], rgba(c3, 0.55), 0.05); });
    leg([[0, -0.02], [0, 0.86]], LW * 0.6);
    eyes(0.13, -0.45, 0.045);
    sparkle(0.58, 0.02, 0.13);
  };

  P.ladybird = function (c1, c2, c3) {
    bugLegs([[[0.4, -0.3], [0.76, -0.5]], [[0.6, 0.1], [0.94, 0.1]], [[0.46, 0.5], [0.78, 0.76]]], LW * 1.1);
    antennae(0.1, -0.7, 0.2, -0.2, 0.04);
    E(0, -0.54, 0.32, 0.22, 0, c3);
    dot(-0.2, -0.6, 0.07, CREAM); dot(0.2, -0.6, 0.07, CREAM);
    function dome() { ell(0, 0.14, 0.74, 0.68, 0); }
    solid(dome, c1);
    inside(dome, function () {
      [[-0.36, -0.16, 0.15], [0.36, -0.16, 0.15], [-0.44, 0.36, 0.13], [0.44, 0.36, 0.13], [-0.14, 0.62, 0.1], [0.14, 0.62, 0.1], [0, -0.44, 0.12]].forEach(function (s) { dot(s[0], s[1], s[2], c2); });
      hi(-0.36, -0.2, 0.09, 0.2, 0.5, 0.65);
    });
    leg([[0, -0.52], [0, 0.82]], LW * 0.6);
    dot(-0.1, -0.56, 0.03, EYE); dot(0.1, -0.56, 0.03, EYE);
  };

  P.bee = function (c1, c2, c3) {
    Pg([[-0.72, 0.06], [-0.96, 0.16], [-0.72, 0.26]], INK, { flat: 1 });
    leg([[-0.2, 0.5], [-0.26, 0.74]], LW); leg([[0.1, 0.54], [0.1, 0.78]], LW); leg([[0.36, 0.48], [0.44, 0.7]], LW);
    E(-0.24, -0.5, 0.36, 0.2, -0.5, c3, { a: 0.85, flat: 1 });
    E(0.16, -0.56, 0.34, 0.19, 0.35, c3, { a: 0.85, flat: 1 });
    function bd() { ell(0, 0.14, 0.74, 0.46, 0); }
    solid(bd, c1);
    inside(bd, function () {
      [-0.62, -0.3, 0.02].forEach(function (x) { g.fillStyle = c2; g.fillRect(x, -0.5, 0.16, 1.2); });
      hi(0.3, -0.12, 0.2, 0.07, 0.2, 0.6);
    });
    leg([[0.5, -0.24], [0.56, -0.5], [0.7, -0.56]], LW * 0.7); leg([[0.62, -0.16], [0.76, -0.38], [0.9, -0.38]], LW * 0.7);
    eye(0.48, 0.08, 0.075);
    smile(0.58, 0.18, 0.09);
    dot(0.36, 0.24, 0.06, rgba('#f08a7a', 0.6));
  };

  P.dragonfly = function (c1, c2, c3) {
    mir(function (s) {
      [[0.54, -0.36, 0.46, 0.14, -0.18], [0.5, -0.04, 0.42, 0.12, 0.2]].forEach(function (w) {
        E(w[0] * s, w[1], w[2], w[3], w[4] * s, c3, { a: 0.8, flat: 1, w: LW * 0.8 });
        stroke([[0.1 * s, w[1] + 0.03 * (w[4] > 0 ? -1 : 1)], [(w[0] + w[2] * 0.8) * s, w[1] - w[4] * 0.45]], rgba(c2, 0.5), 0.03);
        dot((w[0] + w[2] * 0.72) * s, w[1] - w[4] * 0.5 - 0.02, 0.04, rgba(c2, 0.8));
      });
    });
    limb([[0, -0.06], [0, 0.92]], 0.11, c1);
    for (var i = 0; i < 5; i++) stroke([[-0.055, 0.14 + i * 0.16], [0.055, 0.14 + i * 0.16]], c2, 0.05);
    E(0, -0.22, 0.17, 0.22, 0, c1);
    hi(-0.06, -0.28, 0.04, 0.09, 0, 0.6);
    E(0, -0.54, 0.16, 0.13, 0, c2);
    E(-0.15, -0.58, 0.11, 0.12, 0, dark(c2, 0.2), { w: LW * 0.7 }); E(0.15, -0.58, 0.11, 0.12, 0, dark(c2, 0.2), { w: LW * 0.7 });
    dot(-0.12, -0.62, 0.04, CREAM); dot(0.18, -0.62, 0.04, CREAM);
  };

  P.skater = function (c1, c2, c3) {
    var feet = [[0.8, -0.62], [0.84, 0.66], [-0.8, -0.62], [-0.84, 0.66]];
    feet.forEach(function (f) {
      [[0.19, 0.085, 0.85], [0.11, 0.05, 0.6]].forEach(function (r) { ell(f[0] * 0.88, f[1], r[0], r[1], 0); g.strokeStyle = rgba(c3, r[2]); g.lineWidth = 0.04; g.stroke(); });
    });
    bugLegs([[[0.08, -0.1], [0.46, -0.5], [0.72, -0.62]], [[0.08, 0.12], [0.5, 0.42], [0.76, 0.66]], [[0.06, -0.38], [0.2, -0.64], [0.14, -0.84]]], LW * 0.9);
    function bd() { ell(0, 0.02, 0.15, 0.44, 0); }
    solid(bd, c1);
    inside(bd, function () { stroke([[0, -0.3], [0, 0.5]], c2, 0.08); });
    E(0, -0.48, 0.14, 0.12, 0, light(c1, 0.15));
    eyes(0.08, -0.5, 0.045);
  };

  P.cricket = function (c1, c2, c3) {
    leg([[0.6, -0.16], [0.3, -0.8], [-0.56, -0.86]], LW * 0.7); leg([[0.66, -0.14], [0.5, -0.66], [-0.2, -0.96]], LW * 0.7);
    leg([[0.3, 0.34], [0.4, 0.62], [0.54, 0.66]], LW); leg([[0.0, 0.38], [0.04, 0.66], [0.18, 0.7]], LW);
    leg([[-0.5, -0.36], [-0.74, 0.62], [-0.92, 0.66]], LW * 1.1);
    var body = [[-0.84, 0.16], [-0.4, -0.22], [0.2, -0.3], [0.62, -0.1], [0.62, 0.3], [0.1, 0.44], [-0.5, 0.4]];
    function bd() { blob(body); }
    solid(bd, c1);
    inside(bd, function () {
      stroke([[-0.7, 0.0], [-0.1, -0.16], [0.3, -0.18]], c2, 0.12);
      [-0.3, -0.1, 0.1].forEach(function (x) { stroke([[x, 0.14], [x - 0.04, 0.5]], rgba(c2, 0.6), 0.035); });
    });
    E(-0.32, -0.04, 0.15, 0.4, 0.55, c2);
    hi(-0.24, -0.18, 0.04, 0.16, 0.55, 0.5);
    E(0.56, 0.04, 0.25, 0.28, 0, c3);
    eye(0.64, -0.03, 0.07);
    smile(0.66, 0.1, 0.08);
  };

  P.snail = function (c1, c2, c3) {
    limb([[0.52, 0.24], [0.46, -0.1]], 0.07, c3); limb([[0.7, 0.2], [0.76, -0.16]], 0.07, c3);
    B([[-0.9, 0.62], [-0.8, 0.4], [0.3, 0.34], [0.6, 0.08], [0.84, 0.14], [0.92, 0.5], [0.74, 0.72], [-0.5, 0.74]], c3);
    E(0.46, -0.16, 0.085, 0.085, 0, CREAM, { flat: 1, w: LW * 0.7 }); E(0.76, -0.22, 0.085, 0.085, 0, CREAM, { flat: 1, w: LW * 0.7 });
    dot(0.48, -0.16, 0.04, EYE); dot(0.78, -0.22, 0.04, EYE);
    smile(0.74, 0.3, 0.09);
    function sh() { ell(-0.16, -0.08, 0.6, 0.57, 0); }
    solid(sh, c1);
    inside(sh, function () {
      stroke(spiralPts(-0.16, -0.06, 0.03, 0.5, 2.2, 0.4), c2, 0.1);
      hi(-0.42, -0.36, 0.13, 0.06, -0.6, 0.7);
    });
  };

  P.firefly = function (c1, c2, c3) {
    glow(0, 0.46, 0.92, c3);
    bugLegs([[[0.2, -0.3], [0.5, -0.44]], [[0.26, 0], [0.58, 0.02]], [[0.2, 0.3], [0.5, 0.46]]], LW * 0.9);
    antennae(0.08, -0.66, 0.24, -0.26, 0);
    E(0, 0.52, 0.27, 0.28, 0, c3, { flat: 1 });
    dot(0, 0.54, 0.16, rgba('#ffffff', 0.75));
    E(0, -0.02, 0.33, 0.45, 0, c1);
    hi(-0.14, -0.14, 0.05, 0.18, 0.15, 0.45);
    leg([[0, -0.36], [0, 0.42]], LW * 0.6);
    E(0, -0.5, 0.29, 0.2, 0, c2);
    eyes(0.11, -0.56, 0.05);
    sparkle(0.52, 0.34, 0.1); sparkle(-0.56, 0.62, 0.07);
  };

  P.cicada = function (c1, c2, c3) {
    bugLegs([[[0.3, -0.5], [0.6, -0.66], [0.66, -0.86]], [[0.36, -0.2], [0.72, -0.24]]], LW);
    var body = [[0, -0.8], [0.46, -0.66], [0.42, -0.1], [0.2, 0.56], [0, 0.72], [-0.2, 0.56], [-0.42, -0.1], [-0.46, -0.66]];
    function bd() { blob(body); }
    solid(bd, c1);
    inside(bd, function () {
      stroke([[-0.5, -0.36], [0, -0.26], [0.5, -0.36]], c2, 0.14);
      [0.0, 0.2, 0.4].forEach(function (y) { stroke([[-0.4, y], [0, y + 0.08], [0.4, y]], rgba(c2, 0.7), 0.05); });
      hi(-0.16, -0.56, 0.1, 0.05, -0.2, 0.6);
    });
    mir(function (s) {
      var w = mx([[0.1, -0.3], [0.52, -0.2], [0.68, 0.5], [0.44, 0.98], [0.12, 0.5]], s);
      function wg() { blob(w); }
      wg(); g.fillStyle = rgba(c3, 0.6); g.fill();
      inside(wg, function () {
        stroke([[0.14 * s, -0.2], [0.4 * s, 0.3], [0.42 * s, 0.9]], rgba(c2, 0.55), 0.03);
        stroke([[0.3 * s, 0.1], [0.62 * s, 0.3]], rgba(c2, 0.55), 0.03); stroke([[0.36 * s, 0.4], [0.62 * s, 0.6]], rgba(c2, 0.55), 0.03);
      }, LW * 0.8);
    });
    E(-0.4, -0.64, 0.11, 0.11, 0, dark(c2, 0.2), { w: LW * 0.7 }); E(0.4, -0.64, 0.11, 0.11, 0, dark(c2, 0.2), { w: LW * 0.7 });
    dot(-0.37, -0.67, 0.04, CREAM); dot(0.43, -0.67, 0.04, CREAM);
  };

  /* ---- pass 8: fourteen more bug shapes. Seen from above with the head at the top: ant, weevil, woodlouse, lacewing,
     longhorn, rhino, boatman, spider, stick. Seen from the side with the head to the right: caterpillar, hopper, slug,
     mantis, flea (finds.js keeps the list of side-on shapes so walking bugs face the way they go). ---- */

  P.ant = function (c1, c2, c3) {
    bugLegs([[[0.12, -0.2], [0.5, -0.46], [0.76, -0.32]], [[0.12, -0.08], [0.56, 0.0], [0.82, 0.18]], [[0.12, 0.04], [0.46, 0.36], [0.64, 0.72]]], LW * 0.95);
    mir(function (s) { leg([[0.1 * s, -0.74], [0.32 * s, -0.96], [0.56 * s, -0.8]], LW * 0.7); });
    function ga() { ell(0, 0.5, 0.34, 0.43, 0); }
    solid(ga, c1);
    inside(ga, function () {
      stroke([[-0.4, 0.4], [0, 0.5], [0.4, 0.4]], rgba(c3, 0.8), 0.08); stroke([[-0.4, 0.64], [0, 0.74], [0.4, 0.64]], rgba(c3, 0.8), 0.07);
      hi(-0.15, 0.28, 0.05, 0.11, 0.2, 0.6);
    });
    E(0, -0.08, 0.17, 0.21, 0, c2);
    E(0, -0.56, 0.28, 0.24, 0, c1);
    hi(-0.1, -0.66, 0.07, 0.04, -0.3, 0.5);
    eyes(0.14, -0.58, 0.05);
  };

  P.weevil = function (c1, c2, c3) {
    bugLegs([[[0.26, -0.2], [0.6, -0.36], [0.76, -0.2]], [[0.36, 0.14], [0.78, 0.14], [0.88, 0.34]], [[0.3, 0.5], [0.6, 0.7], [0.62, 0.92]]], LW * 1.1);
    limb([[0, -0.44], [0.03, -0.72], [0.12, -0.95]], 0.1, c2);
    mir(function (s) { leg([[0.05, -0.74], [0.05 + 0.26 * s, -0.86], [0.05 + 0.38 * s, -0.68]], LW * 0.6); dot(0.05 + 0.38 * s, -0.68, 0.045, INK); });
    E(0, -0.36, 0.26, 0.21, 0, c2);
    var body = [[0, -0.24], [0.5, -0.04], [0.54, 0.5], [0, 0.9], [-0.54, 0.5], [-0.5, -0.04]];
    function el() { blob(body); }
    solid(el, c1);
    inside(el, function () {
      mir(function (s) { [[0.2, 0.0], [0.3, 0.26], [0.2, 0.52], [0.36, 0.5], [0.12, 0.74]].forEach(function (p) { dot(p[0] * s, p[1], 0.055, c3); }); });
      hi(-0.26, 0.06, 0.06, 0.2, 0.2, 0.6);
    });
    leg([[0, -0.16], [0, 0.84]], LW * 0.6);
    eyes(0.13, -0.42, 0.045);
  };

  P.woodlouse = function (c1, c2, c3) {
    mir(function (s) { for (var i = 0; i < 6; i++) leg([[0.4 * s, -0.42 + i * 0.2], [0.74 * s, -0.5 + i * 0.23]], LW * 0.8); });
    antennae(0.12, -0.64, 0.32, -0.22, 0);
    mir(function (s) { leg([[0.1 * s, 0.7], [0.18 * s, 0.94]], LW * 0.7); });
    function bd() { ell(0, 0.04, 0.56, 0.74, 0); }
    solid(bd, c1);
    inside(bd, function () {
      for (var i = 0; i < 6; i++) stroke([[-0.7, -0.5 + i * 0.22], [0, -0.36 + i * 0.22], [0.7, -0.5 + i * 0.22]], i % 2 ? rgba(c2, 0.65) : c2, 0.075);
      stroke([[-0.3, -0.5], [-0.38, 0.1], [-0.26, 0.6]], rgba(c3, 0.7), 0.06);
      hi(-0.2, -0.46, 0.12, 0.05, -0.3, 0.55);
    });
    eyes(0.17, -0.5, 0.05);
  };

  P.lacewing = function (c1, c2, c3) {
    mir(function (s) {
      [mx([[0.05, -0.1], [0.36, 0.16], [0.5, 0.9], [0.2, 0.8], [0.05, 0.3]], s), mx([[0.05, -0.34], [0.56, -0.46], [0.97, 0.06], [0.84, 0.7], [0.3, 0.28]], s)].forEach(function (w, k) {
        function wg() { blob(w); }
        wg(); g.fillStyle = rgba(c3, 0.72); g.fill();
        inside(wg, function () {
          if (k) { stroke([[0.1 * s, -0.24], [0.56 * s, -0.06], [0.86 * s, 0.5]], rgba(c2, 0.7), 0.035); stroke([[0.4 * s, -0.36], [0.5 * s, 0.2]], rgba(c2, 0.5), 0.03); stroke([[0.7 * s, -0.2], [0.7 * s, 0.5]], rgba(c2, 0.5), 0.03); }
          else stroke([[0.1 * s, 0.0], [0.3 * s, 0.4], [0.36 * s, 0.84]], rgba(c2, 0.7), 0.035);
        }, LW * 0.8);
      });
    });
    mir(function (s) { leg([[0.05 * s, -0.66], [0.2 * s, -0.9], [0.5 * s, -0.98]], LW * 0.6); });
    limb([[0, -0.36], [0, 0.56]], 0.1, c1);
    E(0, -0.54, 0.15, 0.13, 0, c1);
    E(-0.15, -0.58, 0.09, 0.09, 0, c2, { w: LW * 0.7 }); E(0.15, -0.58, 0.09, 0.09, 0, c2, { w: LW * 0.7 });
    dot(-0.13, -0.6, 0.03, CREAM); dot(0.17, -0.6, 0.03, CREAM);
  };

  P.longhorn = function (c1, c2, c3) {
    bugLegs([[[0.22, -0.3], [0.5, -0.46], [0.56, -0.66]], [[0.3, 0.1], [0.6, 0.1], [0.66, 0.3]], [[0.26, 0.5], [0.5, 0.7], [0.5, 0.92]]], LW * 1.05);
    mir(function (s) {
      var a = [[0.1 * s, -0.66], [0.5 * s, -0.96], [0.92 * s, -0.5], [0.9 * s, 0.3], [0.74 * s, 0.86]];
      stroke(a, INK, LW * 1.5); curve(a); g.strokeStyle = c3; g.lineWidth = LW * 0.7; g.setLineDash([0.12, 0.12]); g.stroke(); g.setLineDash([]);
    });
    E(0, -0.6, 0.19, 0.15, 0, c2);
    E(0, -0.36, 0.26, 0.17, 0, dark(c1, 0.15));
    function el() { rr(-0.31, -0.24, 0.62, 1.12, 0.3); }
    solid(el, c1);
    inside(el, function () {
      g.fillStyle = c3; g.fillRect(-0.5, -0.02, 1, 0.16); g.fillRect(-0.5, 0.4, 1, 0.14);
      mir(function (s) { dot(0.16 * s, -0.12, 0.05, c2); dot(0.16 * s, 0.28, 0.05, c2); dot(0.14 * s, 0.7, 0.05, c2); });
      hi(-0.19, 0.2, 0.04, 0.3, 0, 0.5);
    });
    leg([[0, -0.22], [0, 0.86]], LW * 0.6);
    eyes(0.11, -0.63, 0.04);
  };

  P.rhino = function (c1, c2, c3) {
    bugLegs([[[0.36, -0.2], [0.7, -0.4], [0.9, -0.3]], [[0.5, 0.2], [0.86, 0.22], [0.96, 0.42]], [[0.4, 0.56], [0.66, 0.76], [0.64, 0.96]]], LW * 1.3);
    limb([[0, -0.5], [0, -0.8]], 0.14, c2);
    limb([[0, -0.8], [-0.17, -0.97]], 0.09, c2); limb([[0, -0.8], [0.17, -0.97]], 0.09, c2);
    E(0, -0.5, 0.24, 0.16, 0, dark(c1, 0.2));
    E(0, -0.28, 0.44, 0.24, 0, light(c1, 0.12));
    function el() { ell(0, 0.3, 0.62, 0.6, 0); }
    solid(el, c1);
    inside(el, function () {
      [[-0.34, 0.06, 0.06], [0.3, 0.0, 0.045], [0.4, 0.36, 0.06], [-0.24, 0.46, 0.045], [0.12, 0.66, 0.055], [-0.44, 0.3, 0.035], [0.2, 0.28, 0.035]].forEach(function (p) { dot(p[0], p[1], p[2], c3); });
      hi(-0.36, -0.06, 0.07, 0.2, 0.5, 0.55);
    });
    leg([[0, -0.06], [0, 0.88]], LW * 0.6);
    eyes(0.12, -0.54, 0.04);
  };

  P.boatman = function (c1, c2, c3) {
    [[0, 0.1, 0.96, 0.5], [0, 0.1, 0.7, 0.36]].forEach(function (r, i) { ell(r[0], r[1], r[2], r[3], 0); g.strokeStyle = rgba(c3, i ? 0.5 : 0.8); g.lineWidth = 0.04; g.stroke(); });
    mir(function (s) {
      limb([[0.24 * s, 0.06], [0.62 * s, 0.0], [0.8 * s, 0.3]], 0.07, c2);
      E(0.86 * s, 0.44, 0.1, 0.2, -0.4 * s, c2, { w: LW * 0.8 });
      leg([[0.2 * s, -0.3], [0.44 * s, -0.56], [0.4 * s, -0.76]], LW * 0.8);
    });
    function bd() { ell(0, 0.08, 0.36, 0.62, 0); }
    solid(bd, c1);
    inside(bd, function () {
      [-0.16, 0.06, 0.28, 0.5].forEach(function (y) { stroke([[-0.5, y], [0, y + 0.07], [0.5, y]], c2, 0.07); });
      hi(-0.16, -0.2, 0.05, 0.2, 0.1, 0.6);
    });
    E(0, -0.5, 0.3, 0.19, 0, light(c1, 0.2));
    E(-0.19, -0.54, 0.1, 0.11, 0, c3, { w: LW * 0.7, flat: 1 }); E(0.19, -0.54, 0.1, 0.11, 0, c3, { w: LW * 0.7, flat: 1 });
    dot(-0.18, -0.54, 0.045, EYE); dot(0.2, -0.54, 0.045, EYE);
  };

  P.spider = function (c1, c2, c3) {
    stroke([[0, -1.1], [0, -0.5]], rgba(CREAM, 0.9), 0.035);
    mir(function (s) {
      leg([[0.14 * s, -0.3], [0.5 * s, -0.72], [0.78 * s, -0.6]], LW); leg([[0.18 * s, -0.2], [0.68 * s, -0.3], [0.94 * s, -0.06]], LW);
      leg([[0.18 * s, -0.1], [0.68 * s, 0.14], [0.9 * s, 0.44]], LW); leg([[0.14 * s, 0.0], [0.46 * s, 0.5], [0.56 * s, 0.86]], LW);
    });
    function ab() { ell(0, 0.34, 0.44, 0.48, 0); }
    solid(ab, c1);
    inside(ab, function () {
      dot(0, 0.2, 0.11, c3); dot(-0.16, 0.42, 0.08, c3); dot(0.16, 0.42, 0.08, c3); dot(0, 0.62, 0.07, c3);
      hi(-0.24, 0.12, 0.06, 0.12, 0.4, 0.55);
    });
    E(0, -0.26, 0.27, 0.24, 0, c2);
    eyes(0.11, -0.32, 0.065);
    dot(-0.2, -0.2, 0.05, rgba('#f08a7a', 0.6)); dot(0.2, -0.2, 0.05, rgba('#f08a7a', 0.6));
    smile(0, -0.22, 0.07);
  };

  P.stick = function (c1, c2, c3) {
    mir(function (s) {
      leg([[0.04 * s, -0.5], [0.4 * s, -0.8], [0.6 * s, -0.98]], LW * 0.8);
      leg([[0.04 * s, -0.2], [0.5 * s, -0.3], [0.86 * s, -0.1]], LW * 0.8);
      leg([[0.04 * s, 0.14], [0.46 * s, 0.36], [0.7 * s, 0.72]], LW * 0.8);
    });
    limb([[0, -0.7], [0.03, -0.1], [-0.02, 0.4], [0.02, 0.94]], 0.12, c1);
    [-0.5, -0.2, 0.14, 0.5, 0.74].forEach(function (y) { stroke([[-0.06, y], [0.06, y]], c2, 0.045); });
    B([[0.06, 0.52], [0.34, 0.4], [0.44, 0.58], [0.24, 0.68]], c3, { w: LW * 0.7 });
    stroke([[0.08, 0.56], [0.38, 0.54]], rgba(c2, 0.6), 0.03);
    E(0, -0.76, 0.12, 0.13, 0, light(c1, 0.15));
    eyes(0.06, -0.78, 0.04);
  };

  P.caterpillar = function (c1, c2, c3) {
    var seg = [[-0.74, 0.44, 0.2], [-0.47, 0.2, 0.23], [-0.15, 0.02, 0.25], [0.19, 0.06, 0.25], [0.47, 0.27, 0.24]];
    seg.forEach(function (s) { leg([[s[0], s[1] + s[2] * 0.7], [s[0] + 0.03, s[1] + s[2] + 0.13]], LW); });
    seg.forEach(function (s, i) {
      for (var k = -1; k <= 1; k++) leg([[s[0] + k * 0.1, s[1] - s[2] * 0.8], [s[0] + k * 0.16, s[1] - s[2] - 0.1]], LW * 0.5);
      E(s[0], s[1], s[2], s[2], 0, i % 2 ? c2 : c1);
      dot(s[0], s[1] + 0.02, 0.07, c3);
    });
    leg([[0.78, 0.14], [0.86, -0.06]], LW * 0.7); leg([[0.66, 0.12], [0.64, -0.08]], LW * 0.7);
    E(0.74, 0.38, 0.25, 0.25, 0, light(c1, 0.18));
    eye(0.82, 0.32, 0.065);
    smile(0.84, 0.44, 0.08);
    dot(0.68, 0.48, 0.05, rgba('#f08a7a', 0.6));
  };

  P.hopper = function (c1, c2, c3) {
    leg([[0.66, -0.3], [0.8, -0.62], [0.96, -0.7]], LW * 0.7); leg([[0.6, -0.32], [0.62, -0.68], [0.74, -0.86]], LW * 0.7);
    leg([[0.3, 0.3], [0.36, 0.62], [0.5, 0.7]], LW); leg([[0.04, 0.34], [0.02, 0.66], [0.16, 0.72]], LW);
    var body = [[-0.92, 0.36], [-0.3, -0.02], [0.3, -0.2], [0.6, -0.12], [0.56, 0.3], [0, 0.42], [-0.6, 0.46]];
    function bd() { blob(body); }
    solid(bd, c1);
    inside(bd, function () {
      stroke([[-0.9, 0.24], [-0.2, -0.04], [0.36, -0.14]], c2, 0.15);
      [-0.36, -0.16, 0.04, 0.24].forEach(function (x) { stroke([[x, 0.2], [x - 0.05, 0.5]], rgba(c3, 0.7), 0.04); });
    });
    leg([[-0.62, -0.66], [-0.76, 0.2], [-0.94, 0.72]], LW * 1.1);
    limb([[-0.1, 0.18], [-0.62, -0.66]], 0.17, c2);
    hi(-0.3, -0.2, 0.04, 0.2, 0.55, 0.5);
    E(0.62, -0.02, 0.2, 0.31, 0.25, light(c1, 0.15));
    eye(0.66, -0.14, 0.075);
    smile(0.7, 0.08, 0.07);
  };

  P.slug = function (c1, c2, c3) {
    stroke([[-1.0, 0.66], [-0.7, 0.7], [-0.4, 0.66]], rgba(c3, 0.6), 0.06);
    limb([[0.6, 0.16], [0.56, -0.2]], 0.07, c1); limb([[0.78, 0.2], [0.86, -0.14]], 0.07, c1);
    E(0.56, -0.26, 0.085, 0.085, 0, CREAM, { flat: 1, w: LW * 0.7 }); E(0.86, -0.2, 0.085, 0.085, 0, CREAM, { flat: 1, w: LW * 0.7 });
    dot(0.58, -0.26, 0.04, EYE); dot(0.88, -0.2, 0.04, EYE);
    var body = [[-0.94, 0.56], [-0.6, 0.18], [0, 0.02], [0.5, 0.06], [0.86, 0.2], [0.94, 0.5], [0.6, 0.66], [-0.6, 0.66]];
    function bd() { blob(body); }
    solid(bd, c1);
    inside(bd, function () {
      [[-0.56, 0.4, 0.06], [-0.34, 0.26, 0.05], [-0.2, 0.48, 0.06], [-0.7, 0.56, 0.04], [0.6, 0.5, 0.05]].forEach(function (p) { dot(p[0], p[1], p[2], c3); });
    });
    E(0.2, 0.2, 0.36, 0.2, -0.05, c2);
    hi(0.1, 0.12, 0.14, 0.04, -0.1, 0.55);
    smile(0.8, 0.4, 0.08);
  };

  P.mantis = function (c1, c2, c3) {
    leg([[-0.3, 0.3], [-0.4, 0.64], [-0.56, 0.9]], LW); leg([[-0.06, 0.2], [0.02, 0.6], [-0.06, 0.92]], LW);
    leg([[0.1, 0.06], [0.3, 0.5], [0.3, 0.92]], LW);
    var ab = [[-0.94, 0.56], [-0.6, 0.2], [-0.1, 0.0], [0.14, 0.16], [-0.2, 0.42], [-0.6, 0.6]];
    function a() { blob(ab); }
    solid(a, c1);
    inside(a, function () { stroke([[-0.96, 0.44], [-0.5, 0.2], [0, 0.04]], c2, 0.16); stroke([[-0.8, 0.5], [-0.3, 0.26]], rgba(c3, 0.6), 0.03); });
    limb([[0.02, 0.1], [0.24, -0.2], [0.4, -0.52]], 0.15, c1);
    limb([[0.3, -0.3], [0.7, -0.4]], 0.12, c2);
    limb([[0.7, -0.4], [0.58, -0.04]], 0.09, c2);
    [0.0, 0.1, 0.2].forEach(function (k) { leg([[0.68 - k * 0.3, -0.34 + k], [0.76 - k * 0.3, -0.28 + k]], LW * 0.5); });
    leg([[0.5, -0.82], [0.7, -1.0]], LW * 0.6); leg([[0.42, -0.84], [0.5, -1.04]], LW * 0.6);
    Pg([[0.2, -0.82], [0.72, -0.76], [0.48, -0.44]], c1);
    E(0.56, -0.72, 0.1, 0.1, 0, c3, { flat: 1, w: LW * 0.7 }); dot(0.58, -0.72, 0.045, EYE);
    smile(0.48, -0.58, 0.06);
  };

  P.flea = function (c1, c2, c3) {
    [[-0.5, 0.86, 0.3], [-0.84, 0.6, 0.2]].forEach(function (p) { g.beginPath(); g.arc(p[0], p[1], p[2], PI * 1.1, PI * 1.6); g.strokeStyle = rgba(c3, 0.8); g.lineWidth = 0.05; g.stroke(); });
    leg([[-0.4, 0.3], [-0.2, 0.66], [0.14, 0.6]], LW * 1.3);
    leg([[0.0, 0.4], [0.02, 0.62], [0.14, 0.66]], LW); leg([[0.26, 0.36], [0.32, 0.58], [0.44, 0.62]], LW);
    limb([[0.6, -0.14], [0.8, -0.42]], 0.08, c2); limb([[0.48, -0.2], [0.56, -0.5]], 0.08, c2);
    function bd() { ell(-0.06, 0.08, 0.54, 0.38, -0.12); }
    solid(bd, c1);
    inside(bd, function () {
      [-0.4, -0.18, 0.04, 0.26].forEach(function (x) { stroke([[x, -0.4], [x - 0.08, 0.5]], c2, 0.08); });
      hi(-0.2, -0.14, 0.2, 0.05, -0.2, 0.55);
    });
    E(0.5, 0.0, 0.27, 0.27, 0, light(c1, 0.2));
    eye(0.58, -0.04, 0.085);
    smile(0.6, 0.1, 0.07);
    sparkle(-0.2, -0.56, 0.1);
  };

  /* =================== sea creatures =================== */

  function starBlob(ro, ri, spread) {
    var out = [];
    for (var i = 0; i < 5; i++) {
      var a = -PI / 2 + i * TAU / 5;
      out.push([Math.cos(a - spread) * ro, Math.sin(a - spread) * ro], [Math.cos(a + spread) * ro, Math.sin(a + spread) * ro]);
      var b = a + TAU / 10; out.push([Math.cos(b) * ri, Math.sin(b) * ri]);
    }
    return out;
  }

  P.starfish = function (c1, c2, c3) {
    var pts = starBlob(1.0, 0.34, 0.16).map(function (p) { return [p[0], p[1] + 0.06]; });
    function sh() { blob(pts); }
    solid(sh, c1);
    inside(sh, function () {
      for (var i = 0; i < 5; i++) {
        var a = -PI / 2 + i * TAU / 5;
        [0.42, 0.6, 0.76].forEach(function (r, k) { dot(Math.cos(a) * r, 0.06 + Math.sin(a) * r, 0.055 - k * 0.01, c2); });
      }
      hi(-0.1, -0.56, 0.05, 0.14, 0.1, 0.7); g.fillStyle = rgba(c3, 0.35); ell(0, 0.08, 0.3, 0.26, 0); g.fill();
    });
    eyes(0.13, 0.02, 0.065);
    smile(0, 0.1, 0.09);
  };

  P.urchin = function (c1, c2, c3) {
    var n = 18, i, a, r;
    for (i = 0; i < n; i++) {
      a = i * TAU / n + 0.1; r = i % 2 ? 0.92 : 0.76;
      limb([[Math.cos(a) * 0.4, Math.sin(a) * 0.4 + 0.04], [Math.cos(a) * r, Math.sin(a) * r + 0.04]], 0.07, c2);
    }
    function ball() { ell(0, 0.04, 0.54, 0.5, 0); }
    solid(ball, c1);
    inside(ball, function () {
      for (i = 0; i < 7; i++) { a = -2.6 + i * 0.34; dot(Math.cos(a) * 0.4, 0.04 + Math.sin(a) * 0.36, 0.035, c3); }
      hi(-0.24, -0.26, 0.12, 0.06, -0.6, 0.6);
    });
    eyes(0.16, 0.02, 0.07);
    smile(0, 0.14, 0.09);
  };

  P.hermit = function (c1, c2, c3) {
    leg([[0.2, 0.5], [0.3, 0.8], [0.44, 0.86]], LW * 1.3); leg([[0.44, 0.56], [0.62, 0.8], [0.78, 0.8]], LW * 1.3);
    limb([[0.44, 0.24], [0.56, -0.06]], 0.06, c3); limb([[0.62, 0.28], [0.82, 0.04]], 0.06, c3);
    E(0.4, 0.42, 0.34, 0.26, 0, c3);
    var shell = [[-0.9, 0.12], [-0.54, -0.56], [0, -0.92], [0.5, -0.6], [0.52, 0], [0.2, 0.44], [-0.42, 0.5]];
    function sh() { blob(shell); }
    solid(sh, c1);
    inside(sh, function () {
      stroke(spiralPts(-0.14, -0.2, 0.04, 0.62, 1.9, 2.4), c2, 0.11);
      hi(-0.1, -0.62, 0.16, 0.06, -0.2, 0.65);
    });
    E(0.78, 0.56, 0.19, 0.15, 0.4, c3); leg([[0.74, 0.56], [0.94, 0.6]], LW * 0.6);
    E(0.08, 0.7, 0.16, 0.13, -0.3, c3); leg([[-0.06, 0.72], [0.1, 0.7]], LW * 0.6);
    E(0.56, -0.1, 0.08, 0.08, 0, CREAM, { flat: 1, w: LW * 0.7 }); E(0.84, 0.0, 0.08, 0.08, 0, CREAM, { flat: 1, w: LW * 0.7 });
    dot(0.58, -0.1, 0.04, EYE); dot(0.86, 0.0, 0.04, EYE);
    smile(0.5, 0.42, 0.08);
  };

  P.seasnail = function (c1, c2, c3) {
    limb([[0.56, 0.56], [0.62, 0.28]], 0.06, c3); limb([[0.74, 0.58], [0.88, 0.32]], 0.06, c3);
    B([[-0.76, 0.84], [-0.66, 0.56], [0.5, 0.5], [0.94, 0.6], [0.88, 0.86]], c3);
    dot(0.62, 0.24, 0.07, EYE); dot(0.9, 0.28, 0.07, EYE); dot(0.64, 0.22, 0.026, '#ffffff'); dot(0.92, 0.26, 0.026, '#ffffff');
    var shell = [[-0.05, -1.06], [0.3, -0.42], [0.62, 0.1], [0.56, 0.54], [0, 0.66], [-0.62, 0.54], [-0.68, 0.1], [-0.36, -0.42]];
    function sh() { blob(shell); }
    solid(sh, c1);
    inside(sh, function () {
      [-0.5, -0.18, 0.18, 0.5].forEach(function (y) { stroke([[-0.9, y - 0.1], [0, y + 0.1], [0.9, y - 0.1]], c2, 0.1); });
      hi(-0.26, -0.1, 0.07, 0.2, 0.3, 0.65);
    });
  };

  P.anemone = function (c1, c2, c3) {
    for (var i = -4; i <= 4; i++) {
      var k = Math.abs(i), bx = i * 0.09, tx = i * 0.22, ty = -0.82 + k * k * 0.035;
      limb([[bx, 0.1], [bx * 1.5 + i * 0.04, -0.36], [tx, ty]], 0.13, i % 2 ? light(c1, 0.15) : c1);
      dot(tx, ty, 0.055, c3);
    }
    var col = [[-0.54, 0.84], [-0.44, 0.1], [0, -0.06], [0.44, 0.1], [0.54, 0.84], [0, 0.94]];
    function sh() { blob(col); }
    solid(sh, c2);
    inside(sh, function () {
      [-0.26, 0, 0.26].forEach(function (x) { stroke([[x, 0.6], [x * 1.1, 1.0]], rgba(dark(c2, 0.4), 0.4), 0.04); });
      hi(-0.26, 0.2, 0.06, 0.14, 0.2, 0.6);
    });
    eyes(0.15, 0.34, 0.07);
    smile(0, 0.44, 0.09);
    dot(-0.28, 0.48, 0.055, rgba(c3, 0.6)); dot(0.28, 0.48, 0.055, rgba(c3, 0.6));
  };

  P.crab = function (c1, c2, c3) {
    bugLegs([[[0.4, 0.2], [0.76, 0.2], [0.92, 0.48]], [[0.36, 0.36], [0.66, 0.5], [0.76, 0.78]], [[0.26, 0.46], [0.44, 0.7], [0.46, 0.9]]], LW * 1.5);
    mir(function (s) {
      limb([[0.44 * s, 0.0], [0.72 * s, -0.26]], 0.11, c2);
      E(0.74 * s, -0.52, 0.21, 0.26, 0.3 * s, c2);
      leg([[0.74 * s, -0.78], [0.72 * s, -0.5]], LW * 0.7);
      limb([[0.16 * s, -0.12], [0.18 * s, -0.42]], 0.06, c1);
    });
    function bd() { ell(0, 0.18, 0.6, 0.42, 0); }
    solid(bd, c1);
    inside(bd, function () {
      hi(-0.24, -0.06, 0.2, 0.06, -0.2, 0.6);
      dot(-0.34, 0.3, 0.07, rgba(c3, 0.7)); dot(0.34, 0.3, 0.07, rgba(c3, 0.7));
      [-0.12, 0.12].forEach(function (x) { dot(x, -0.08, 0.035, rgba(c2, 0.8)); });
    });
    mir(function (s) { E(0.18 * s, -0.46, 0.09, 0.09, 0, CREAM, { flat: 1, w: LW * 0.7 }); dot(0.18 * s, -0.45, 0.045, EYE); });
    smile(0, 0.2, 0.11);
  };

  // long-bodied clawed creature seen from above, head up. k: {claw, wide, segs}
  function crust(c1, c2, c3, k) {
    mir(function (s) {
      leg([[0.1 * s, -0.5], [0.3 * s, -0.8], [0.7 * s, -0.98 + (1 - k.claw) * 0.5]], LW * 0.7);
      [[-0.2, 0.0], [-0.04, 0.14], [0.1, 0.3]].forEach(function (l) { leg([[0.2 * s, l[0]], [(0.52 + k.wide) * s, l[1]], [(0.6 + k.wide) * s, l[1] + 0.16]], LW); });
      limb([[0.2 * s, -0.32], [0.5 * s, -0.46]], 0.1, c1);
      var c = k.claw;
      B(mx([[0.4, -0.52], [0.5 - 0.06 * c, -0.52 - 0.44 * c], [0.5 + 0.26 * c, -0.5 - 0.42 * c], [0.56 + 0.28 * c, -0.56], [0.62, -0.38]], s), c2);
      leg([[(0.5 + 0.1 * c) * s, -0.52 - 0.4 * c], [0.54 * s, -0.6]], LW * 0.6);
    });
    B([[-0.4, 0.96], [-0.22, 0.7], [0.22, 0.7], [0.4, 0.96], [0, 1.02]], c2);
    for (var i = k.segs - 1; i >= 0; i--) E(0, 0.26 + i * (0.5 / k.segs), 0.27 + k.wide - i * 0.03, 0.13, 0, i % 2 ? light(c1, 0.12) : c1);
    function car() { ell(0, -0.16, 0.3 + k.wide, 0.42, 0); }
    solid(car, c1);
    inside(car, function () {
      stroke([[-0.4, 0.02], [0, 0.1], [0.4, 0.02]], rgba(c2, 0.8), 0.05);
      dot(-0.1, -0.1, 0.04, rgba(c3, 0.7)); dot(0.12, -0.2, 0.035, rgba(c3, 0.7)); dot(0.02, 0.16, 0.035, rgba(c3, 0.7));
      hi(-0.14, -0.36, 0.05, 0.14, 0.15, 0.6);
    });
    Pg([[-0.06, -0.54], [0, -0.74], [0.06, -0.54]], c1, { w: LW * 0.7 });
    eyes(0.15, -0.48, 0.06);
  }
  P.lobster = function (c1, c2, c3) { crust(c1, c2, c3, { claw: 1, wide: 0, segs: 4 }); };
  P.crayfish = function (c1, c2, c3) {
    rot(PI / 2, function () { g.scale(0.9, 1.0); g.translate(0, -0.1); crust(c1, c2, c3, { claw: 0.5, wide: 0.07, segs: 3 }); });
  };

  P.octopus = function (c1, c2, c3) {
    mir(function (s) {
      [[[0.42, 0.0], [0.86, 0.14], [0.96, 0.5], [0.8, 0.62]], [[0.34, 0.14], [0.64, 0.5], [0.52, 0.86], [0.74, 0.94]], [[0.14, 0.2], [0.26, 0.6], [0.12, 0.9], [0.3, 0.98]]].forEach(function (t) {
        var p = mx(t, s);
        limb(p, 0.16, c1);
        dot(p[2][0], p[2][1], 0.035, c3); dot((p[1][0] + p[2][0]) / 2, (p[1][1] + p[2][1]) / 2, 0.035, c3);
      });
    });
    function hd() { ell(0, -0.26, 0.58, 0.54, 0); }
    solid(hd, c1);
    inside(hd, function () {
      [[-0.2, -0.62, 0.07], [0.1, -0.68, 0.05], [0.32, -0.54, 0.06], [-0.4, -0.44, 0.045]].forEach(function (s) { dot(s[0], s[1], s[2], c2); });
      hi(-0.3, -0.4, 0.07, 0.16, 0.5, 0.6);
      dot(-0.36, 0.0, 0.07, rgba('#f08a9a', 0.5)); dot(0.36, 0.0, 0.07, rgba('#f08a9a', 0.5));
    });
    eyes(0.2, -0.14, 0.085);
    smile(0, -0.04, 0.09);
  };

  P.shrimp = function (c1, c2, c3) {
    function at(a, r) { return [0.08 + Math.cos(a) * r, -0.06 + Math.sin(a) * r]; }
    leg([[0.7, -0.36], [0.3, -0.98], [-0.6, -0.8]], LW * 0.7); leg([[0.76, -0.3], [0.6, -0.84], [-0.1, -1.0]], LW * 0.7);
    for (var j = 0; j < 4; j++) { var q = at(0.2 + j * 0.42, 0.36), q2 = at(0.2 + j * 0.42, 0.14); leg([q, q2], LW * 0.9); }
    var t = at(2.75, 0.52);
    B([[t[0] + 0.06, t[1] + 0.08], [t[0] - 0.2, t[1] + 0.02], [t[0] - 0.3, t[1] - 0.3], [t[0] - 0.04, t[1] - 0.34], [t[0] + 0.14, t[1] - 0.12]], c2);
    for (var i = 5; i >= 0; i--) {
      var a = -0.05 + i * 0.5, p = at(a, 0.52), sz = 0.25 - i * 0.022;
      E(p[0], p[1], sz * 0.82, sz, a, i % 2 ? light(c1, 0.2) : c1);
      if (i < 5) { var b = at(a + 0.02, 0.36); dot(b[0], b[1], 0.04, rgba(c3, 0.7)); }
    }
    E(0.56, -0.3, 0.3, 0.24, -0.35, c1);
    Pg([[0.72, -0.44], [0.98, -0.52], [0.8, -0.3]], c2, { w: LW * 0.8 });
    hi(0.46, -0.4, 0.12, 0.05, -0.35, 0.65);
    eye(0.68, -0.28, 0.07);
    dot(0.5, -0.18, 0.05, rgba(c2, 0.55));
  };

  P.nautilus = function (c1, c2, c3) {
    [[0.5, 0.2, 0.96, 0.24], [0.5, 0.3, 0.94, 0.5], [0.46, 0.4, 0.82, 0.72], [0.4, 0.46, 0.62, 0.86], [0.3, 0.5, 0.4, 0.92]].forEach(function (t) {
      limb([[t[0], t[1]], [(t[0] + t[2]) / 2 + 0.04, (t[1] + t[3]) / 2 - 0.04], [t[2], t[3]]], 0.09, c3);
    });
    B([[0.26, -0.1], [0.74, 0.0], [0.8, 0.42], [0.42, 0.62], [0.16, 0.36]], light(c3, 0.25));
    function sh() { ell(-0.14, -0.1, 0.72, 0.7, 0); }
    solid(sh, c1);
    inside(sh, function () {
      g.fillStyle = c2;
      for (var i = 0; i < 9; i++) {
        var a = PI * 0.62 + i * 0.36, w = 0.09;
        g.beginPath(); g.moveTo(-0.02, 0.06);
        g.lineTo(-0.14 + Math.cos(a - w) * 1.0, -0.1 + Math.sin(a - w) * 1.0); g.lineTo(-0.14 + Math.cos(a + w) * 1.0, -0.1 + Math.sin(a + w) * 1.0);
        g.closePath(); g.fill();
      }
      dot(-0.02, 0.06, 0.3, c1);
      stroke(spiralPts(-0.02, 0.06, 0.03, 0.3, 1.4, 1.2), rgba(INK, 0.6), 0.04);
      hi(-0.4, -0.5, 0.2, 0.07, -0.6, 0.7);
    });
    E(0.52, 0.22, 0.1, 0.1, 0, CREAM, { flat: 1, w: LW * 0.7 }); dot(0.54, 0.22, 0.05, EYE);
  };

  /* ---------- more sea creatures (pass 8): thirteen new shapes ---------- */

  // sea slug from the side, head to the right: frills down its back, two horns
  P.seaslug = function (c1, c2, c3) {
    for (var i = 0; i < 6; i++) {
      var x = -0.62 + i * 0.22, h = 0.36 + (i % 2) * 0.12;
      limb([[x, 0.0], [x - 0.07, -h * 0.6], [x - 0.02, -h]], 0.12, c2);
      dot(x - 0.02, -h, 0.065, c3);
    }
    limb([[0.6, 0.04], [0.64, -0.26], [0.74, -0.46]], 0.07, c3); limb([[0.78, 0.08], [0.9, -0.16], [0.99, -0.3]], 0.07, c3);
    var body = [[-0.97, 0.52], [-0.7, 0.12], [0, -0.02], [0.7, 0.02], [0.97, 0.28], [0.86, 0.58], [0, 0.64], [-0.7, 0.64]];
    function sh() { blob(body); }
    solid(sh, c1);
    inside(sh, function () {
      stroke([[-0.95, 0.56], [0, 0.54], [0.95, 0.5]], c2, 0.1);
      [-0.5, -0.14, 0.22].forEach(function (x) { dot(x, 0.26, 0.075, c3); });
      hi(-0.2, 0.1, 0.3, 0.045, 0, 0.55);
    });
    eye(0.72, 0.26, 0.07); smile(0.78, 0.36, 0.07);
  };

  // limpet: a ribbed cone hat sitting on its stone
  P.limpet = function (c1, c2, c3) {
    E(0, 0.74, 0.92, 0.2, 0, mix(c2, '#8a8478', 0.75));
    var cone = [[-0.84, 0.66], [-0.46, -0.02], [-0.1, -0.74], [0.14, -0.74], [0.52, -0.02], [0.84, 0.66], [0, 0.78]];
    function sh() { poly(cone); }
    solid(sh, c1);
    inside(sh, function () {
      [-0.9, -0.55, -0.2, 0.2, 0.55, 0.9].forEach(function (x) { stroke([[0.02, -0.76], [x * 0.6, 0.0], [x, 0.8]], c2, 0.085); });
      stroke([[-0.6, 0.2], [0, 0.34], [0.6, 0.2]], rgba(c3, 0.6), 0.05);
      hi(-0.2, -0.3, 0.05, 0.2, 0.45, 0.6);
    });
    dot(0.02, -0.72, 0.07, c3);
  };

  // sea cucumber: a sleepy sausage with bumps, tube feet and a feathery mouth
  P.cucumber = function (c1, c2, c3) {
    [-0.6, -0.36, -0.12, 0.12, 0.36].forEach(function (x) { leg([[x, 0.4], [x - 0.03, 0.62]], LW * 1.2); });
    [[0.86, -0.1, 1.0, -0.4], [0.9, 0.02, 1.02, -0.14], [0.86, 0.14, 1.0, 0.24], [0.8, -0.16, 0.84, -0.46]].forEach(function (t) { limb([[t[0], t[1]], [t[2], t[3]]], 0.06, c3); dot(t[2], t[3], 0.05, c3); });
    var body = [[-0.96, 0.1], [-0.8, -0.3], [-0.2, -0.42], [0.5, -0.36], [0.9, -0.06], [0.84, 0.34], [0.2, 0.5], [-0.6, 0.48]];
    function sh() { blob(body); }
    solid(sh, c1);
    inside(sh, function () {
      [[-0.7, -0.12], [-0.42, -0.28], [-0.36, 0.14], [-0.1, -0.1], [0.14, -0.28], [0.2, 0.2], [0.44, -0.06], [-0.66, 0.28], [-0.06, 0.34]].forEach(function (p, i) { dot(p[0], p[1], i % 2 ? 0.075 : 0.055, i % 3 ? c2 : c3); });
      hi(-0.2, -0.34, 0.34, 0.04, -0.03, 0.5);
    });
    /* eyes shut: it is always napping */
    [[0.52, 0.02], [0.72, 0.04]].forEach(function (p) { g.beginPath(); g.arc(p[0], p[1], 0.06, PI * 0.1, PI * 0.9); g.strokeStyle = INK; g.lineWidth = LW * 0.7; g.stroke(); });
    smile(0.62, 0.14, 0.06);
  };

  // mussel: a dark teardrop shell, open a crack
  P.mussel = function (c1, c2, c3) {
    rot(-0.5, function () {
      [-0.3, -0.1, 0.1].forEach(function (x) { leg([[x, 0.4], [x - 0.1, 0.72]], LW * 0.6); });
      B([[-0.9, 0.08], [-0.3, -0.3], [0.5, -0.36], [0.96, 0.0], [0.5, 0.34], [-0.3, 0.3]], c3);
      var top = [[-0.94, 0.02], [-0.4, -0.5], [0.4, -0.6], [0.98, -0.1], [0.4, 0.1], [-0.4, 0.12]];
      function sh() { blob(top); }
      solid(sh, c1);
      inside(sh, function () {
        [0.3, 0.52, 0.74].forEach(function (k) { stroke([[-0.94 + k * 0.5, 0.2], [-0.2 + k * 0.5, -0.5 + k * 0.2], [0.9, -0.5 + k * 0.5]], c2, 0.06); });
        hi(-0.1, -0.4, 0.3, 0.05, -0.1, 0.55);
      });
      var low = [[-0.92, 0.12], [-0.4, 0.22], [0.4, 0.2], [0.96, 0.02], [0.5, 0.48], [-0.3, 0.46]];
      B(low, dark(c1, 0.15));
      eye(0.4, 0.14, 0.055); eye(0.62, 0.1, 0.055);
    });
  };

  // barnacles: a little cluster of cones on a stone, feathers waving from the tops
  P.barnacle = function (c1, c2, c3) {
    E(0, 0.7, 0.94, 0.24, 0, mix(c2, '#7a746a', 0.5));
    [[-0.5, 0.62, 0.36, 0.62], [0.52, 0.64, 0.34, 0.56], [0.02, 0.7, 0.44, 0.9]].forEach(function (b) {
      var x = b[0], y = b[1], w = b[2], h = b[3], tw = w * 0.42;
      [-1, 0, 1].forEach(function (k) { stroke([[x + k * tw * 0.4, y - h], [x + k * tw * 0.9, y - h - 0.2], [x + k * tw * 1.5, y - h - 0.34]], INK, 0.075); stroke([[x + k * tw * 0.4, y - h], [x + k * tw * 0.9, y - h - 0.2], [x + k * tw * 1.5, y - h - 0.34]], c3, 0.04); });
      var cone = [[x - w, y], [x - tw, y - h], [x + tw, y - h], [x + w, y]];
      function sh() { poly(cone); }
      solid(sh, c1);
      inside(sh, function () { [-0.5, 0, 0.5].forEach(function (k) { stroke([[x + k * tw, y - h], [x + k * w * 1.3, y]], c2, 0.05); }); });
      E(x, y - h, tw, 0.07, 0, dark(c2, 0.5), { flat: 1, w: LW * 0.8 });
      eyes2(x, y - h * 0.42, w * 0.3);
      dot(x, y - h * 0.22, 0.045, INK);
    });
    function eyes2(x, y, d) { eye(x - d, y, 0.05); eye(x + d, y, 0.05); }
  };

  // brittle star: a small button with five long stripy arms
  P.brittlestar = function (c1, c2, c3) {
    for (var i = 0; i < 5; i++) {
      var a = -PI / 2 + i * TAU / 5, w = (i % 2 ? 1 : -1) * 0.5, pts = [];
      for (var k = 0; k <= 6; k++) { var r = 0.2 + k * 0.125, b = a + Math.sin(k * 0.9) * w * 0.32; pts.push([Math.cos(b) * r, Math.sin(b) * r + 0.04]); }
      limb(pts, 0.12, c1);
      for (k = 1; k <= 5; k += 2) { var p = pts[k], q = pts[k + 1]; stroke([p, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]], c2, 0.12); }
    }
    function disc() { ell(0, 0.04, 0.3, 0.29, 0); }
    solid(disc, c1);
    inside(disc, function () { g.fillStyle = c3; poly(star(5, 0.26, 0.1, -PI / 2).map(function (p) { return [p[0], p[1] + 0.04]; })); g.fill(); hi(-0.12, -0.12, 0.07, 0.03, -0.5, 0.6); });
    eyes(0.1, 0.02, 0.05);
    smile(0, 0.09, 0.06);
  };

  // prawn: long and nearly straight, with a pointed nose, striped back and very long whiskers
  P.prawn = function (c1, c2, c3) {
    leg([[0.7, -0.14], [0.2, -0.7], [-0.86, -0.62]], LW * 0.7); leg([[0.74, -0.08], [0.5, -0.52], [-0.4, -0.86]], LW * 0.7);
    leg([[0.86, -0.02], [1.0, -0.36]], LW * 0.6);
    [0.5, 0.3, 0.1, -0.1, -0.3].forEach(function (x) { leg([[x, 0.2], [x - 0.08, 0.5], [x + 0.02, 0.62]], LW * 0.8); });
    B([[-0.72, 0.06], [-1.0, -0.2], [-0.94, 0.12], [-1.0, 0.42], [-0.72, 0.22]], c2);
    var body = [[-0.76, 0.14], [-0.4, -0.2], [0.2, -0.3], [0.74, -0.22], [0.86, 0.02], [0.6, 0.24], [0, 0.26], [-0.5, 0.28]];
    function sh() { blob(body); }
    solid(sh, c1);
    inside(sh, function () {
      [-0.56, -0.34, -0.12, 0.1, 0.32].forEach(function (x) { stroke([[x + 0.06, -0.4], [x, 0.0], [x + 0.06, 0.4]], c2, 0.08); });
      dot(0.62, 0.1, 0.06, rgba(c3, 0.8));
      hi(0.1, -0.2, 0.36, 0.04, -0.05, 0.6);
    });
    Pg([[0.7, -0.2], [1.0, -0.2], [0.8, -0.06]], c2, { w: LW * 0.8 });
    eye(0.66, -0.06, 0.07);
  };

  // newt seen from above, bent like an S, with splayed toes
  P.newt = function (c1, c2, c3) {
    mir(function (s) {
      leg([[0.14 * s, -0.36], [0.46 * s, -0.5], [0.52 * s, -0.72]], LW * 1.7); leg([[0.14 * s, 0.14], [0.44 * s, 0.26], [0.56 * s, 0.1]], LW * 1.7);
      [[0.52, -0.72], [0.56, 0.1]].forEach(function (f) { [-0.1, 0, 0.1].forEach(function (d) { leg([[f[0] * s, f[1]], [(f[0] + 0.1 + Math.abs(d) * 0.2) * s, f[1] - 0.08 + d]], LW * 0.8); }); });
    });
    limb([[0, 0.3], [0.16, 0.56], [0.0, 0.8], [-0.3, 0.9], [-0.56, 0.74]], 0.17, c1);
    stroke([[0, 0.3], [0.16, 0.56], [0.0, 0.8], [-0.3, 0.9], [-0.56, 0.74]], c2, 0.06);
    var body = [[0, -0.98], [0.26, -0.82], [0.2, -0.5], [0.24, -0.1], [0.14, 0.36], [-0.14, 0.36], [-0.24, -0.1], [-0.2, -0.5], [-0.26, -0.82]];
    function sh() { blob(body); }
    solid(sh, c1);
    inside(sh, function () {
      stroke([[0, -0.6], [0, 0.4]], c2, 0.12);
      [[-0.12, -0.36], [0.12, -0.2], [-0.12, -0.02], [0.1, 0.16]].forEach(function (p) { dot(p[0], p[1], 0.05, c3); });
      hi(-0.1, -0.84, 0.05, 0.04, 0, 0.5);
    });
    eyes(0.15, -0.8, 0.07);
  };

  // tadpole from the side: all head, with a see-through wiggly tail
  P.tadpole = function (c1, c2, c3) {
    var fin = [[0.1, -0.1], [-0.3, -0.5], [-0.7, -0.26], [-1.0, -0.5], [-0.92, 0.0], [-0.98, 0.36], [-0.66, 0.2], [-0.3, 0.52], [0.1, 0.3]];
    B(fin, c3, { a: 0.7 });
    limb([[0.2, 0.1], [-0.3, 0.02], [-0.62, -0.06], [-0.9, -0.04]], 0.15, c2);
    function hd() { ell(0.38, 0.1, 0.56, 0.5, 0); }
    solid(hd, c1);
    inside(hd, function () { g.fillStyle = rgba(c3, 0.55); ell(0.4, 0.5, 0.5, 0.3, 0); g.fill(); hi(0.2, -0.22, 0.16, 0.06, -0.4, 0.5); });
    E(0.62, -0.02, 0.13, 0.13, 0, CREAM, { flat: 1, w: LW * 0.7 }); dot(0.65, -0.01, 0.07, EYE); dot(0.68, -0.04, 0.025, '#ffffff');
    smile(0.72, 0.22, 0.08);
    dot(0.4, 0.26, 0.06, rgba('#f08a9a', 0.5));
  };

  // little jellyfish: a glowing bell with a frilly rim and trailing ribbons
  P.jelly = function (c1, c2, c3) {
    glow(0, -0.1, 0.98, c1, 0.4);
    [-0.4, -0.14, 0.14, 0.4].forEach(function (x, i) { var s = i % 2 ? 1 : -1; limb([[x, 0.1], [x + s * 0.1, 0.4], [x - s * 0.08, 0.66], [x + s * 0.06, 0.94]], 0.07, i % 2 ? c2 : light(c2, 0.3)); });
    var bell = [[-0.78, 0.14], [-0.74, -0.4], [-0.36, -0.8], [0.36, -0.8], [0.74, -0.4], [0.78, 0.14], [0.52, 0.02], [0.26, 0.16], [0, 0.02], [-0.26, 0.16], [-0.52, 0.02]];
    function sh() { blob(bell); }
    solid(sh, c1, { a: 0.9 });
    inside(sh, function () {
      g.fillStyle = rgba(c2, 0.55); mir(function (s) { ell(0.2 * s, -0.5, 0.15, 0.11, 0); g.fill(); ell(0.2 * s, -0.5, 0.07, 0.05, 0); });
      stroke([[-0.7, -0.06], [0, -0.16], [0.7, -0.06]], rgba(c2, 0.7), 0.05);
      hi(-0.4, -0.5, 0.06, 0.16, 0.6, 0.75); dot(0.44, -0.62, 0.04, rgba(c3, 0.9));
    });
    eyes(0.2, -0.22, 0.07);
    smile(0, -0.12, 0.08);
    dot(-0.36, -0.1, 0.055, rgba('#f08a9a', 0.45)); dot(0.36, -0.1, 0.055, rgba('#f08a9a', 0.45));
  };

  // spider crab: a small pear of a body on eight long bendy legs
  P.spidercrab = function (c1, c2, c3) {
    mir(function (s) {
      [[[0.24, -0.06], [0.66, -0.56], [0.98, -0.2]], [[0.28, 0.06], [0.8, -0.12], [0.98, 0.34]], [[0.26, 0.2], [0.72, 0.3], [0.86, 0.78]], [[0.18, 0.3], [0.44, 0.62], [0.42, 0.98]]].forEach(function (l) {
        var p = mx(l, s); stroke(p, INK, 0.1 + LW); stroke(p, c2, 0.075); dot(p[1][0], p[1][1], 0.05, c3);
      });
      limb([[0.14 * s, -0.34], [0.34 * s, -0.62]], 0.08, c1);
      E(0.4 * s, -0.76, 0.11, 0.16, 0.5 * s, c2);
      limb([[0.1 * s, -0.4], [0.12 * s, -0.6]], 0.045, c1);
    });
    var body = [[0, -0.46], [0.26, -0.3], [0.36, 0.1], [0.2, 0.4], [-0.2, 0.4], [-0.36, 0.1], [-0.26, -0.3]];
    function sh() { blob(body); }
    solid(sh, c1);
    inside(sh, function () {
      [[-0.14, -0.06], [0.12, 0.04], [-0.04, 0.24], [0.16, -0.2]].forEach(function (p) { dot(p[0], p[1], 0.06, c3); });
      hi(-0.14, -0.26, 0.1, 0.04, -0.5, 0.55);
    });
    mir(function (s) { E(0.12 * s, -0.62, 0.065, 0.065, 0, CREAM, { flat: 1, w: LW * 0.7 }); dot(0.12 * s, -0.61, 0.035, EYE); });
    smile(0, 0.08, 0.07);
  };

  // squidlet: a round bobtail with two ear fins, big eyes and short curly arms
  P.squidlet = function (c1, c2, c3) {
    mir(function (s) { B(mx([[0.44, -0.6], [0.92, -0.86], [1.0, -0.4], [0.6, -0.2]], s), c2); });
    [-0.34, -0.18, 0, 0.18, 0.34].forEach(function (x, i) { var s = x < 0 ? -1 : 1; limb([[x, 0.34], [x * 1.4, 0.64], [x * 1.4 + s * 0.12 * (i % 2 ? 1 : -1), 0.9]], 0.12, i % 2 ? light(c1, 0.15) : c1); dot(x * 1.4, 0.66, 0.03, c3); });
    function hd() { ell(0, -0.2, 0.6, 0.64, 0); }
    solid(hd, c1);
    inside(hd, function () {
      [[-0.3, -0.62, 0.06], [0.0, -0.7, 0.045], [0.28, -0.58, 0.07], [-0.44, -0.36, 0.045], [0.46, -0.3, 0.05], [0.1, -0.46, 0.04]].forEach(function (p) { dot(p[0], p[1], p[2], c3); });
      hi(-0.3, -0.5, 0.06, 0.15, 0.5, 0.5);
    });
    mir(function (s) { E(0.25 * s, 0.02, 0.15, 0.16, 0, CREAM, { flat: 1, w: LW * 0.7 }); dot(0.26 * s, 0.04, 0.09, EYE); dot(0.3 * s, 0.0, 0.03, '#ffffff'); });
    smile(0, 0.22, 0.07);
  };

  // ramshorn snail: a flat coiled shell carried upright like a wheel
  P.ramshorn = function (c1, c2, c3) {
    limb([[0.6, 0.5], [0.72, 0.2]], 0.055, c3); limb([[0.8, 0.54], [0.96, 0.3]], 0.055, c3);
    B([[-0.7, 0.86], [-0.5, 0.6], [0.5, 0.5], [0.96, 0.62], [0.9, 0.86]], c3);
    dot(0.72, 0.18, 0.06, EYE); dot(0.97, 0.28, 0.06, EYE);
    function sh() { ell(-0.12, -0.08, 0.72, 0.7, 0); }
    solid(sh, c1);
    inside(sh, function () {
      stroke(spiralPts(-0.12, -0.08, 0.04, 0.7, 2.6, 0.6), c2, 0.1);
      for (var i = 0; i < 9; i++) { var a = i * 0.7; stroke([[-0.12 + Math.cos(a) * 0.46, -0.08 + Math.sin(a) * 0.46], [-0.12 + Math.cos(a) * 0.72, -0.08 + Math.sin(a) * 0.72]], rgba(c2, 0.5), 0.03); }
      hi(-0.4, -0.5, 0.2, 0.06, -0.6, 0.6);
    });
    smile(0.78, 0.66, 0.06);
  };

  /* =================== treasures =================== */

  P.coin = function (c1, c2, c3) {
    function sh() { ell(0, 0, 0.86, 0.86, 0); }
    solid(sh, c1);
    inside(sh, function () {
      ell(0, 0, 0.66, 0.66, 0); g.strokeStyle = c2; g.lineWidth = 0.06; g.stroke();
      for (var i = 0; i < 16; i++) { var a = i * TAU / 16; stroke([[Math.cos(a) * 0.76, Math.sin(a) * 0.76], [Math.cos(a) * 0.84, Math.sin(a) * 0.84]], c2, 0.04); }
      // a little fish stamped in the middle
      g.fillStyle = c2; ell(-0.06, 0, 0.3, 0.19, 0); g.fill();
      poly([[0.18, 0], [0.42, -0.2], [0.42, 0.2]]); g.fill();
      dot(-0.2, -0.04, 0.04, c1);
      dot(-0.5, 0.36, 0.1, rgba(c3, 0.7)); dot(0.4, 0.5, 0.07, rgba(c3, 0.7)); dot(0.46, -0.44, 0.05, rgba(c3, 0.7));
      g.beginPath(); g.arc(0, 0, 0.74, PI * 1.05, PI * 1.45); g.strokeStyle = rgba(CREAM, 0.8); g.lineWidth = 0.07; g.stroke();
    });
  };

  P.compass = function (c1, c2, c3) {
    g.beginPath(); g.arc(0, -0.84, 0.13, 0, TAU); g.strokeStyle = INK; g.lineWidth = 0.08 + LW * 1.5; g.stroke();
    g.beginPath(); g.arc(0, -0.84, 0.13, 0, TAU); g.strokeStyle = c1; g.lineWidth = 0.08; g.stroke();
    R(-0.1, -0.76, 0.2, 0.14, 0.03, dark(c1, 0.15));
    E(0, 0.12, 0.78, 0.78, 0, c1);
    g.beginPath(); g.arc(0, 0.12, 0.7, PI * 1.05, PI * 1.4); g.strokeStyle = rgba(CREAM, 0.75); g.lineWidth = 0.05; g.stroke();
    E(0, 0.12, 0.58, 0.58, 0, c3, { flat: 1, w: LW * 0.8 });
    for (var i = 0; i < 8; i++) { var a = i * TAU / 8, r = i % 2 ? 0.5 : 0.44; leg([[Math.cos(a) * r, 0.12 + Math.sin(a) * r], [Math.cos(a) * 0.54, 0.12 + Math.sin(a) * 0.54]], LW * 0.6); }
    g.save(); g.translate(0, 0.12); g.rotate(0.5);
    Pg([[0, -0.44], [0.11, 0], [-0.11, 0]], c2, { flat: 1, w: LW * 0.7 });
    Pg([[0, 0.44], [0.11, 0], [-0.11, 0]], '#e6dcc6', { flat: 1, w: LW * 0.7 });
    g.restore();
    E(0, 0.12, 0.07, 0.07, 0, c1, { flat: 1, w: LW * 0.7 });
  };

  P.pearl = function (c1, c2, c3) {
    glow(0, 0, 1.08, c3);
    function sh() { ell(0, 0.02, 0.62, 0.62, 0); }
    sh(); g.fillStyle = c1; g.fill();
    inside(sh, function () {
      var gr = g.createRadialGradient(-0.2, -0.22, 0.05, 0, 0.02, 0.7);
      gr.addColorStop(0, rgba('#ffffff', 0.9)); gr.addColorStop(0.5, rgba(c1, 0.2)); gr.addColorStop(1, rgba(c2, 0.95));
      g.fillStyle = gr; g.fillRect(-2, -2, 4, 4);
      g.beginPath(); g.arc(0, 0.02, 0.5, PI * 0.15, PI * 0.6); g.strokeStyle = rgba(c3, 0.8); g.lineWidth = 0.07; g.stroke();
      hi(-0.24, -0.26, 0.16, 0.1, -0.6, 0.95);
    });
    sparkle(0.64, -0.6, 0.17); sparkle(-0.7, 0.5, 0.11);
  };

  P.bottleship = function (c1, c2, c3) {
    function glass() {
      g.beginPath(); g.moveTo(-0.66, -0.46);
      g.lineTo(0.2, -0.46); g.quadraticCurveTo(0.44, -0.46, 0.52, -0.2); g.lineTo(0.8, -0.16);
      g.lineTo(0.8, 0.16); g.lineTo(0.52, 0.2); g.quadraticCurveTo(0.44, 0.46, 0.2, 0.46);
      g.lineTo(-0.66, 0.46); g.quadraticCurveTo(-0.98, 0.46, -0.98, 0); g.quadraticCurveTo(-0.98, -0.46, -0.66, -0.46); g.closePath();
    }
    glass(); g.fillStyle = rgba(c1, 0.5); g.fill();
    g.save(); glass(); g.clip();
    g.fillStyle = rgba(dark(c1, 0.25), 0.6); g.fillRect(-1, 0.26, 2, 0.4);
    stroke([[-0.9, 0.27], [-0.6, 0.22], [-0.3, 0.28], [0, 0.22], [0.3, 0.28], [0.5, 0.24]], rgba(CREAM, 0.7), 0.035);
    g.restore();
    leg([[-0.3, 0.14], [-0.3, -0.36]], LW * 0.6); leg([[-0.02, 0.14], [-0.02, -0.28]], LW * 0.6);
    Pg([[-0.27, -0.34], [-0.27, 0.06], [-0.6, 0.06]], CREAM, { flat: 1, w: LW * 0.55 });
    Pg([[-0.26, -0.3], [-0.06, 0.06], [-0.26, 0.06]], '#f3e3c8', { flat: 1, w: LW * 0.55 });
    Pg([[0.01, -0.26], [0.22, 0.06], [0.01, 0.06]], CREAM, { flat: 1, w: LW * 0.55 });
    Pg([[-0.64, 0.1], [0.34, 0.1], [0.2, 0.32], [-0.5, 0.32]], c2, { w: LW * 0.6, sh: [0.1, 0.5] });
    glass(); ink();
    hi(-0.3, -0.34, 0.34, 0.035, 0, 0.8); hi(-0.82, -0.14, 0.035, 0.14, 0.2, 0.7);
    R(0.76, -0.2, 0.2, 0.4, 0.06, c3);
  };

  P.spyglass = function (c1, c2, c3) {
    rot(-0.62, function () {
      R(-1.0, -0.14, 0.5, 0.28, 0.05, light(c1, 0.15));
      R(-0.62, -0.2, 0.6, 0.4, 0.05, c1);
      R(-0.1, -0.27, 0.9, 0.54, 0.06, c2);
      hi(0.3, -0.16, 0.3, 0.035, 0, 0.5);
      R(-0.66, -0.23, 0.12, 0.46, 0.04, c1); R(-0.16, -0.3, 0.14, 0.6, 0.04, c1); R(0.7, -0.31, 0.16, 0.62, 0.04, c1);
      hi(-0.82, -0.08, 0.14, 0.025, 0, 0.7); hi(-0.36, -0.12, 0.14, 0.03, 0, 0.7);
      R(-1.06, -0.17, 0.1, 0.34, 0.03, c2);
      E(0.88, 0, 0.1, 0.27, 0, c3, { flat: 1 });
      hi(0.86, -0.08, 0.03, 0.1, 0, 0.9);
    });
  };

  P.crown = function (c1, c2, c3) {
    var pts = [[-0.72, 0.4], [-0.86, -0.42], [-0.42, 0.0], [0, -0.66], [0.42, 0.0], [0.86, -0.42], [0.72, 0.4]];
    function sh() { g.beginPath(); pts.forEach(function (p, i) { if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.closePath(); }
    solid(sh, c1);
    inside(sh, function () { hi(-0.56, -0.02, 0.05, 0.2, -0.2, 0.7); hi(-0.06, -0.3, 0.05, 0.16, 0, 0.6); });
    [[-0.86, -0.46], [0, -0.72], [0.86, -0.46]].forEach(function (p) { E(p[0], p[1], 0.11, 0.11, 0, c1, { w: LW * 0.8 }); dot(p[0] - 0.03, p[1] - 0.03, 0.035, CREAM); });
    R(-0.76, 0.34, 1.52, 0.34, 0.1, c3);
    Pg([[0, -0.2], [0.14, 0.04], [0, 0.26], [-0.14, 0.04]], c2, { w: LW * 0.7 });
    dot(-0.03, -0.02, 0.035, rgba('#ffffff', 0.8));
    [-0.46, 0, 0.46].forEach(function (x) { E(x, 0.51, 0.09, 0.09, 0, x ? c2 : c1, { w: LW * 0.6 }); });
    sparkle(0.6, -0.76, 0.13);
  };

  P.idol = function (c1, c2, c3) {
    Pg([[0, 0.34], [0.4, 0.62], [-0.4, 0.62]], c1);
    R(-0.52, 0.58, 1.04, 0.38, 0.07, c2);
    stroke([[-0.4, 0.7], [0.4, 0.7]], rgba(CREAM, 0.45), 0.04);
    mir(function (s) { Pg([[0.3 * s, -0.2], [0.64 * s, 0.0], [0.3 * s, 0.14]], dark(c1, 0.12)); });
    var body = [[-0.02, -1.04], [0.34, -0.54], [0.4, 0], [0.16, 0.4], [0, 0.52], [-0.18, 0.4], [-0.42, 0], [-0.36, -0.54]];
    function sh() { blob(body); }
    solid(sh, c1);
    inside(sh, function () {
      for (var r = 0; r < 4; r++) for (var c = -2; c <= 2; c++) {
        g.beginPath(); g.arc(c * 0.2 + (r % 2) * 0.1, -0.2 + r * 0.17, 0.1, 0.1, PI - 0.1); g.strokeStyle = rgba(dark(c1, 0.5), 0.55); g.lineWidth = 0.03; g.stroke();
      }
      hi(-0.2, -0.56, 0.06, 0.18, 0.25, 0.85);
    });
    E(0.12, -0.52, 0.1, 0.1, 0, c3, { w: LW * 0.7 }); dot(0.09, -0.55, 0.035, rgba('#ffffff', 0.85));
    smile(-0.04, -0.82, 0.07);
    sparkle(0.62, -0.62, 0.15);
  };

  P.starfrag = function (c1, c2, c3) {
    glow(0, 0, 1.1, c3);
    var rs = [0.96, 0.4, 0.8, 0.36, 0.9, 0.4, 0.74, 0.34, 0.86, 0.38], pts = [];
    for (var i = 0; i < 10; i++) { var a = -PI / 2 + 0.2 + i * PI / 5; pts.push([Math.cos(a) * rs[i], Math.sin(a) * rs[i]]); }
    function sh() { poly(pts); }
    solid(sh, c1);
    inside(sh, function () {
      g.fillStyle = rgba(c2, 0.75);
      for (i = 0; i < 10; i += 2) { poly([[0, 0], pts[i], pts[(i + 1) % 10]]); g.fill(); }
      for (i = 0; i < 10; i++) stroke([[0, 0], pts[i]], rgba(dark(c2, 0.4), 0.45), 0.028);
      g.fillStyle = rgba('#ffffff', 0.6); poly([[0, 0], pts[9], pts[0]]); g.fill();
    });
    sparkle(0.7, -0.66, 0.15); sparkle(-0.74, 0.42, 0.1);
  };

  P.starheart = function (c1, c2, c3) {
    glow(0, 0.02, 1.1, c3, 1); glow(0, 0.02, 0.8, c2, 0.5);
    var pts = starBlob(1.0, 0.56, 0.2).map(function (p) { return [p[0], p[1] + 0.06]; });
    function sh() { blob(pts); }
    solid(sh, c1, { sh: [0.1, 1.1] });
    function heart() {
      g.beginPath(); g.moveTo(0, 0.46);
      g.bezierCurveTo(-0.56, 0.1, -0.4, -0.34, 0, -0.08);
      g.bezierCurveTo(0.4, -0.34, 0.56, 0.1, 0, 0.46); g.closePath();
    }
    inside(sh, function () {
      hi(-0.12, -0.58, 0.07, 0.16, 0.2, 0.9);
      g.fillStyle = rgba(c3, 0.5); g.beginPath(); g.arc(0, 0.1, 0.5, 0, TAU); g.fill();
    });
    solid(heart, c2, { w: LW * 0.8, sh: [0, 0.7] });
    hi(-0.16, 0.04, 0.06, 0.045, -0.5, 0.9);
    sparkle(0.72, -0.62, 0.17); sparkle(-0.76, -0.34, 0.11); sparkle(0.66, 0.66, 0.1);
  };

  P.key = function (c1, c2, c3) {
    rot(0.6, function () {
      R(0.04, 0.56, 0.3, 0.14, 0.03, c1); R(0.04, 0.78, 0.22, 0.12, 0.03, c1);
      R(-0.075, -0.24, 0.15, 1.22, 0.05, c1);
      R(-0.14, -0.22, 0.28, 0.11, 0.04, c2); R(-0.12, 0.34, 0.24, 0.08, 0.03, c2);
      E(0, -0.58, 0.38, 0.38, 0, c1);
      hi(-0.2, -0.76, 0.1, 0.045, -0.6, 0.7);
      g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000000'; ell(0, -0.58, 0.17, 0.17, 0); g.fill();
      g.globalCompositeOperation = 'source-over'; ell(0, -0.58, 0.17, 0.17, 0); ink();
      [[0.26, -0.4, 0.07], [-0.3, -0.5, 0.055], [0.02, 0.14, 0.05], [0.24, 0.62, 0.045], [-0.02, -0.9, 0.05]].forEach(function (b) {
        E(b[0], b[1], b[2], b[2], 0, c3, { flat: 1, w: LW * 0.5 }); dot(b[0], b[1], b[2] * 0.35, dark(c3, 0.4));
      });
    });
  };

  /* =================== portrait and texture =================== */

  function makeCanvas(px) {
    var cv = document.createElement('canvas');
    cv.width = px; cv.height = px;
    return cv;
  }

  /* most-recently-used cache measured in bytes (see fishart.js); a texture made from a portrait keeps its own canvas */
  var portraits = new Map(), portBytes = 0, PORT_MAX = 10 * 1048576, textures = {};
  function keep(key, cv) { portraits.set(key, cv); portBytes += cv.width * cv.height * 4;
    while (portBytes > PORT_MAX && portraits.size > 8) { var k0 = portraits.keys().next().value, v0 = portraits.get(k0); portraits.delete(k0); portBytes -= v0.width * v0.height * 4; }
    return cv; }
  function portrait(find, px) {
    px = Math.max(16, Math.round(px || 128));
    var key = (find && find.id) + '@' + px, hit = portraits.get(key);
    if (hit) { portraits.delete(key); portraits.set(key, hit); return hit; }
    var cv = makeCanvas(px), a = (find && find.art) || {};
    var paint = P[a.shape] || P.seaglass;
    var c1 = a.c1 || '#d8b48a', c2 = a.c2 || dark(c1, 0.3), c3 = a.c3 || CREAM;
    g = cv.getContext('2d');
    g.save();
    // painters draw in a -1..1 square; shrink a touch so ink and glow stay inside the picture
    var u = px / 2 * 0.84;
    g.setTransform(u, 0, 0, u, px / 2, px / 2);
    g.lineJoin = 'round'; g.lineCap = 'round';
    GD = [0, 1];
    try { paint(c1, c2, c3); } finally { GD = [0, 1]; g.restore(); g = null; }
    return keep(key, cv);
  }

  function texture(find) {
    if (typeof THREE === 'undefined' || !find) return null;
    if (textures[find.id]) return textures[find.id];
    var t = new THREE.CanvasTexture(portrait(find, 128));
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return (textures[find.id] = t);
  }

  window.NNFindArt = { trim: function () { portraits.clear(); portBytes = 0; }, portrait: portrait, texture: texture, shapes: Object.keys(P) };
})();
