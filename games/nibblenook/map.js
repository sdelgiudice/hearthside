'use strict';
/* ============ Nibble Nook · map ============
   Paints the island once from the real terrain, then draws it as the small round corner map or the
   large overlay with places, people and you. North is up. Exposes window.NNMap. */
(function(){
  const X0 = -47, Z0 = -50, SPAN = 112, N = 400;      // world area covered and base image size
  const PLACES = () => { const S = NNWorld.SPOTS, P = NNWorld.PIER();
    return [ { x: S.shop.x, z: S.shop.z, i: '🐚', n: 'Shop' }, { x: S.museum.x, z: S.museum.z, i: '🏛️', n: 'Museum' }, { x: S.nook.x, z: S.nook.z, i: '🏠', n: 'Your nook' }, { x: S.board.x, z: S.board.z, i: '📌', n: 'Notices' }, { x: S.point.x, z: S.point.z, i: '🗼', n: 'Lighthouse' } ]; };
  const WATERS = () => { const P = NNWorld.PIER(), Q = NNWorld.POND;
    return { sea: [-2, 41], pier: [P.end.x + 7, P.end.z + 1], mouth: [-20, 27], river: [-14, 7], pond: [Q.x, Q.z], cliff: [-11, -19], lake: [NNWorld.LAKE.x, NNWorld.LAKE.z], reef: [NNWorld.REEF.x - 5, NNWorld.REEF.z + 5], deep: [S2().x + 4, S2().z + 9], cave: [NNWorld.CAVE.x + 1, NNWorld.CAVE.z + 8.4] }; };
  const S2 = () => NNWorld.SPOTS.point;
  let base = null, baseSeason = -1;
  function paint(season) {
    if (base && baseSeason === season) return base;
    const W = NNWorld, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), im = g.createImageData(N, N), d = im.data;
    const grass = [[158, 208, 112], [134, 196, 92], [214, 180, 96], [232, 240, 244]][season], high = [[190, 224, 138], [166, 214, 116], [228, 200, 126], [246, 250, 252]][season];
    const hs = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) hs[j * N + i] = W.H(X0 + (i + .5) / N * SPAN, Z0 + (j + .5) / N * SPAN);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = X0 + (i + .5) / N * SPAN, z = Z0 + (j + .5) / N * SPAN, h = hs[j * N + i], k = (j * N + i) * 4; let c3;
      const w = W.waterAt(x, z);
      if (w) c3 = w.type === 'reef' ? [150, 226, 214] : w.type === 'cave' ? (h > -1.9 ? [176, 176, 240] : [124, 150, 218]) : w.type === 'deep' ? [70, 150, 196] : w.type === 'sea' || w.type === 'pier' ? (h > -1.4 ? [128, 206, 222] : [92, 178, 208]) : w.type === 'fall' ? [236, 250, 255] : [96, 190, 224];
      else if (Math.hypot(x - W.CAVE.x, z - W.CAVE.z) < W.CAVE.r + 2) c3 = h > .45 ? [170, 164, 180] : [226, 212, 176];      // the sea cave islet: grey rock, pale beach
      else if (h < .62) c3 = [242, 222, 168]; else c3 = h > 2.6 ? high : grass;
      const e = Math.abs(h - hs[j * N + Math.min(N - 1, i + 1)]) + Math.abs(h - hs[Math.min(N - 1, j + 1) * N + i]);
      const dk = !w && e > .3 ? .62 : 1;                 // cliffs
      d[k] = c3[0] * dk; d[k + 1] = c3[1] * dk; d[k + 2] = c3[2] * dk; d[k + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    const u = v => (v - X0) / SPAN * N, v2 = v => (v - Z0) / SPAN * N;
    g.strokeStyle = 'rgba(222,190,132,.95)'; g.lineWidth = 5.5; g.lineCap = g.lineJoin = 'round';
    for (const p of W.PATHS) { g.beginPath(); p.forEach(([x, z], i) => i ? g.lineTo(u(x), v2(z)) : g.moveTo(u(x), v2(z))); g.stroke(); }
    g.fillStyle = '#a8703c'; for (const q of W.DECKS) g.fillRect(u(q.x0), v2(q.z0), (q.x1 - q.x0) / SPAN * N, (q.z1 - q.z0) / SPAN * N);
    g.fillStyle = ['#5ea848', '#4a943c', '#cc7a34', '#a8bcb8'][season]; for (const t of W.trees) { g.beginPath(); g.arc(u(t.x), v2(t.z), 5, 0, 7); g.fill(); }
    base = c; baseSeason = season; return c;
  }
  function person(g, x, y, r, col) { g.fillStyle = col; g.strokeStyle = '#fff'; g.lineWidth = Math.max(1.5, r * .4); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke(); }
  function arrow(g, x, y, ry, r) { g.save(); g.translate(x, y); g.rotate(-ry + Math.PI); g.fillStyle = '#e8483a'; g.strokeStyle = '#fff'; g.lineWidth = Math.max(2, r * .28); g.lineJoin = 'round';
    g.beginPath(); g.moveTo(0, -r * 1.35); g.lineTo(r, r); g.lineTo(0, r * .5); g.lineTo(-r, r); g.closePath(); g.stroke(); g.fill(); g.restore(); }
  /* o: { season, x, z, ry, peers:[{x,z,name}], folk:[{x,z,name}], news:{water:count} } */
  function draw(cv, o, big) {
    const css = cv.clientWidth; if (!css) return; const dpr = Math.min(2, devicePixelRatio || 1), S = Math.round(css * dpr);
    if (cv.width !== S) cv.width = cv.height = S; const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const span = big ? SPAN : 46, x0 = big ? X0 : o.x - span / 2, z0 = big ? Z0 : o.z - span / 2;
    const X = x => (x - x0) / span * css, Y = z => (z - z0) / span * css;
    g.fillStyle = '#5cb2d0'; g.fillRect(0, 0, css, css); g.imageSmoothingEnabled = true;
    g.drawImage(paint(o.season), X(X0), Y(Z0), SPAN / span * css, SPAN / span * css);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const text = (s, x, y, px, fill) => { g.font = `600 ${px}px Fredoka,"Trebuchet MS",sans-serif`; g.lineWidth = 3.5; g.lineJoin = 'round'; g.strokeStyle = 'rgba(255,250,240,.95)'; g.strokeText(s, x, y); g.fillStyle = fill || '#4a3526'; g.fillText(s, x, y); };
    const fs = Math.max(10, Math.min(15, css / 34));
    if (big) for (const [k, [x, z]] of Object.entries(WATERS())) { text(NN_FISHINFO.waters[k], X(x), Y(z), fs, '#1f5f86'); const n = o.news && o.news[k]; if (n) text(`✨ ${n} new`, X(x), Y(z) + fs * 1.15, fs * .9, '#b0602a'); }
    for (const p of PLACES()) { g.font = `${big ? fs * 1.7 : 15}px sans-serif`; g.fillStyle = '#000'; g.fillText(p.i, X(p.x), Y(p.z)); if (big) text(p.n, X(p.x), Y(p.z) - fs * 1.5, fs); }
    for (const m of o.marks || []) { if (!big && Math.hypot(m.x - o.x, m.z - o.z) > 24) continue; g.font = `${(big ? fs * 1.5 : 14) * (m.s || 1)}px sans-serif`; g.fillStyle = '#000'; g.fillText(m.i, X(m.x), Y(m.z)); if (big && m.n) text(m.n, X(m.x), Y(m.z) - fs * 1.35, fs * .85); }
    for (const p of o.folk || []) { person(g, X(p.x), Y(p.z), big ? 4.5 : 3.5, '#10a898'); if (big && p.name !== 'Barnaby' && p.name !== 'Odalie') text(p.name, X(p.x), Y(p.z) + fs, fs * .82, '#0a6a60'); }
    for (const p of o.peers || []) { person(g, X(p.x), Y(p.z), big ? 7 : 5, '#7a5ae0'); if (big) text(p.name, X(p.x), Y(p.z) - fs * 1.2, fs, '#5a3ac0'); }
    arrow(g, X(o.x), Y(o.z), o.ry, big ? 9 : 7);
  }
  window.NNMap = { draw };
})();
