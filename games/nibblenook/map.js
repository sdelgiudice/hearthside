'use strict';
/* ============ Nibble Nook · map ============
   Paints the island once from the real terrain, then draws it as the small round corner map or the
   large overlay with places, people and you. North is up. Exposes window.NNMap. */
(function(){
  const X0 = -47, Z0 = -50, SPAN = 112, N = 400;      // world area covered and base image size
  const PLACES = () => { const S = NNWorld.SPOTS, P = NNWorld.PIER();
    return [ { x: S.shop.x, z: S.shop.z, i: '🐚', n: 'Shop' }, { x: S.museum.x, z: S.museum.z, i: '🏛️', n: 'Museum' }, { x: S.nook.x, z: S.nook.z, i: '🏠', n: 'Your nook' }, { x: S.board.x, z: S.board.z, i: '📌', n: 'Notices' }, { x: S.point.x, z: S.point.z, i: '🗼', n: 'Lighthouse' } ]; };
  const WATERS = () => { const P = NNWorld.PIER(), Q = NNWorld.POND;
    return { sea: [-2, 41], pier: [P.end.x + 7, P.end.z + 1], mouth: [-20, 27], river: [-14, 7], pond: [Q.x, Q.z], cliff: [-11, -19], lake: [NNWorld.LAKE.x, NNWorld.LAKE.z], reef: [NNWorld.REEF.x - 5, NNWorld.REEF.z + 5], deep: [S2().x + 4, S2().z + 9], cave: [NNWorld.CAVE.x + 1, NNWorld.CAVE.z + 8.4], open: [INSET.x, INSET.z] }; };
  /* The Open Sea (voyage.js) lies far south of what the large map covers, so the large map shows it as a small round inset
     (not to scale) and folds anything out there into it. The corner map shows the real patch. */
  const INSET = { x: -8, z: 55.6, r: 5.4 };
  const fold = p => { const O = NNWorld.OPEN; if (!O || Math.hypot(p.x - O.x, p.z - O.z) > O.r + 12) return p; const k = INSET.r / (O.r + 3); return Object.assign({}, p, { x: INSET.x + (p.x - O.x) * k, z: INSET.z + (p.z - O.z) * k }); };
  function boat(g, x, y, ry, r) { g.save(); g.translate(x, y); g.rotate(-ry + Math.PI); g.fillStyle = '#e8483a'; g.strokeStyle = '#fff'; g.lineWidth = Math.max(2, r * .28); g.lineJoin = 'round';
    g.beginPath(); g.moveTo(0, -r * 1.5); g.quadraticCurveTo(r * .95, -r * .2, r * .6, r * 1.2); g.lineTo(-r * .6, r * 1.2); g.quadraticCurveTo(-r * .95, -r * .2, 0, -r * 1.5); g.closePath(); g.stroke(); g.fill();
    g.fillStyle = '#fff'; g.fillRect(-r * .5, r * .1, r, r * .28); g.restore(); }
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
    const sea = !!(window.NNVoyage && NNVoyage.atSea && NNVoyage.atSea());
    if (big && NNWorld.OPEN) o = Object.assign(fold(o), { peers: (o.peers || []).map(fold), marks: (o.marks || []).map(fold) });
    const span = big ? SPAN : 46, x0 = big ? X0 : o.x - span / 2, z0 = big ? Z0 : o.z - span / 2;
    const X = x => (x - x0) / span * css, Y = z => (z - z0) / span * css;
    g.clearRect(0, 0, css, css); g.imageSmoothingEnabled = true;
    g.globalAlpha = big ? .78 : 1;                        // the large map lets the island show through; its labels stay solid
    g.fillStyle = '#5cb2d0'; if (big) { g.beginPath(); g.roundRect(0, 0, css, css, 20); g.fill(); } else g.fillRect(0, 0, css, css);
    g.drawImage(paint(o.season), X(X0), Y(Z0), SPAN / span * css, SPAN / span * css); g.globalAlpha = 1;
    if (NNWorld.OPEN) { const O = NNWorld.OPEN, rr = (big ? INSET.r : O.r) / span * css; g.save(); g.setLineDash([6, 5]); g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,.9)'; g.fillStyle = 'rgba(36,104,168,.5)';
      g.beginPath(); g.arc(X(big ? INSET.x : O.x), Y(big ? INSET.z : O.z), rr, 0, 7); g.fill(); g.stroke(); g.restore(); }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const FONT = px => `600 ${px}px Fredoka,"Trebuchet MS",sans-serif`;
    const fs = Math.max(13, Math.min(16, css / 30));
    /* Labels on the large map: each sits on a solid rounded backing. They are placed most important first; one that
       would cover another (or a place's icon, a family member, or you) is nudged to a free side, and dropped if there
       is no room (its icon or dot still shows). Small things like butterflies and islanders' dots may be covered. */
    const labels = [], boxes = [];
    const label = (s, x, y, px, fill, pr, gap, extra) => labels.push({ s, x, y, px, fill: fill || '#4a3526', pr, gap: gap || 0, extra });
    const icon = (i, x, y, px, solid) => { g.font = `${px}px sans-serif`; g.fillStyle = '#000'; g.fillText(i, x, y); if (big && solid) boxes.push([x - px * .32, y - px * .32, x + px * .32, y + px * .32]); };
    const hits = b => b[0] < 2 || b[1] < 2 || b[2] > css - 2 || b[3] > css - 2 || boxes.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
    function place(L) {
      g.font = FONT(L.px); const tw = g.measureText(L.s).width; let ew = 0; if (L.extra) { g.font = FONT(L.px * .82); ew = g.measureText(L.extra).width + 5; }
      const w = tw + ew + 12, h = L.px + 7, d = L.gap + h / 2 + 2;
      const sx = w / 2 + L.gap + 3;
      for (const [ox, oy] of [[0, -d], [0, d], [sx, 0], [-sx, 0], [w * .4, -d], [-w * .4, -d], [w * .4, d], [-w * .4, d], [0, -d - h], [0, d + h], [sx, -h], [-sx, -h], [sx, h], [-sx, h], [w * .5, -d - h], [-w * .5, -d - h], [w * .5, d + h], [-w * .5, d + h], [0, -d - h * 2], [0, d + h * 2], [sx + 12, -h * 2], [-sx - 12, -h * 2], [sx + 12, h * 2], [-sx - 12, h * 2]]) {
        const cx = Math.max(w / 2 + 3, Math.min(css - w / 2 - 3, L.x + ox)), cy = L.y + oy, b = [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2]; if (hits(b)) continue; boxes.push(b);
        g.fillStyle = 'rgba(255,250,240,.96)'; g.strokeStyle = 'rgba(74,53,38,.55)'; g.lineWidth = 1.2; g.beginPath(); g.roundRect(b[0], b[1], w, h, h / 2); g.fill(); g.stroke();
        g.font = FONT(L.px); g.fillStyle = L.fill; g.fillText(L.s, cx - ew / 2, cy + .5); if (L.extra) { g.font = FONT(L.px * .82); g.fillStyle = '#b0602a'; g.fillText(L.extra, cx + tw / 2 + 2.5, cy + .5); }
        return; }
    }
    for (const p of PLACES()) { icon(p.i, X(p.x), Y(p.z), big ? fs * 1.6 : 15, true); if (big) label(p.n, X(p.x), Y(p.z), fs, null, 1, fs * .8); }
    for (const m of o.marks || []) { if (!big && Math.hypot(m.x - o.x, m.z - o.z) > 24) continue; const px = (big ? fs * 1.4 : 14) * (m.s || 1); icon(m.i, X(m.x), Y(m.z), px, !!m.n); if (big && m.n) label(m.n, X(m.x), Y(m.z), Math.max(13, fs * .9), null, m.top ? 0 : 4, px * .5); }
    for (const p of o.folk || []) { person(g, X(p.x), Y(p.z), big ? 4.5 : 3.5, '#10a898'); if (big) { if (p.name !== 'Barnaby' && p.name !== 'Odalie') label(p.name, X(p.x), Y(p.z), Math.max(13, fs * .85), '#0a6a60', 5, 5); } }
    for (const p of o.peers || []) { person(g, X(p.x), Y(p.z), big ? 7 : 5, '#7a5ae0'); if (big) { boxes.push([X(p.x) - 8, Y(p.z) - 8, X(p.x) + 8, Y(p.z) + 8]); label(p.name, X(p.x), Y(p.z), fs, '#5a3ac0', 2, 8); } }
    if (sea) boat(g, X(o.x), Y(o.z), NNVoyage.heading(), big ? 8 : 7); else arrow(g, X(o.x), Y(o.z), o.ry, big ? 9 : 7);
    if (big) { boxes.push([X(o.x) - 11, Y(o.z) - 11, X(o.x) + 11, Y(o.z) + 11]);
      for (const [k, [x, z]] of Object.entries(WATERS())) { const n = o.news && o.news[k]; label(NN_FISHINFO.waters[k], X(x), Y(z), fs, '#1f5f86', 1.5, -fs * .6, n ? `✨${n}` : ''); }
      labels.sort((a, b) => a.pr - b.pr); for (const L of labels) place(L); }
  }
  window.NNMap = { draw };
})();
