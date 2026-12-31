/* Scorecards to keep and send (owner asked 2026-12-31): a finished match, a finished round or a course record drawn
   as one picture, in the clubhouse style. The picture can go out through the phone's share sheet, the result can go out
   as a text message, and a card can be kept in the Trophy cabinet (save.keep, up to 24).

   A card is plain data, so a kept one still draws after holes are retuned:
     { id, ts, title, sub, tag, secs: [{ l, n: [hole numbers], p: [pars] }], rows: [{ name, sc: [scores] | null, tot, win }],
       mp (match play), foot, foot2, quip, text (what the text message says) }
   Everything is drawn with fillText, so names from other players never become HTML. */
'use strict';
const SNAPS = {}, SNAPBLOB = {};                               /* cards on screen now, and their pictures ready to send */
const KEEP_MAX = 24;
const realName = p => p.id === meId().id ? (meId().name === 'You' ? 'Me' : meId().name) : p.name;
const first = s => String(s || '').split(' ')[0];
const vsE = d => d === 0 ? 'E' : (d > 0 ? '+' : '') + d;
const NEEDLE = ['No gimmes, no excuses.', 'Frame it.', 'Scoreboard.', 'Rematch whenever you find the nerve.', 'Read it and weep.', 'That one is going on the fridge.'];
const pickLine = (L, seed) => { let n = 0; for (const c of String(seed)) n = (n * 31 + c.charCodeAt(0)) % 9973; return L[n % L.length]; };

function secsOf(H) { const out = []; for (let o = 0; o < H.length; o += 9) { const part = H.slice(o, o + 9), w = worldOf(part[0].world); out.push({ l: (w ? w.short : '') + (hasBack(part[0].world) ? part[0].n > 9 ? ' · back 9' : ' · front 9' : ''), n: part.map(h => h.n), p: part.map(h => h.par) }); } return out; }

/* ---- building cards ---- */
function matchCard(v) {
  const r = settle(v); if (!r.done) return null; if (tnOf(v.base)) return tourneyCard(v, r); const mp = r.mp, N = v.N, cup = v.base.cup, w = worldOf(v.base.course), sole = r.win.length === 1, W = v.P.find(p => p.id === r.win[0]);
  const rows = v.P.map(p => { const sc = []; for (let i = 0; i < N; i++) sc.push(v.sc[p.id][i] || 8); return { name: realName(p), sc, tot: mp ? r.pts[p.id] : r.tot[p.id], win: r.win.includes(p.id) }; });
  const others = v.P.filter(p => p.id !== W.id), gap = sole ? Math.min.apply(null, others.map(p => mp ? r.pts[W.id] - r.pts[p.id] : r.tot[p.id] - r.tot[W.id])) : 0, unit = mp ? 'hole' : 'stroke';
  const how = !sole ? '' : r.dec ? `${r.dec[0]} and ${r.dec[1]}` : gap > 0 ? `by ${gap} ${unit}${gap === 1 ? '' : 's'}` : 'in sudden death', chipsWon = sole && W.bot == null ? r.net[W.id] : 0;
  const where = cup ? cup.name : w.name + (hasBack(w.id) ? ', ' + SPAN[spanOf(v.base.span)] : ''), loser = sole ? others.filter(p => p.bot == null)[0] || others[0] : null;
  const low = loser ? lowPoint(first(realName(loser)), v.sc[loser.id].slice(0, N), v.H).trim() : '';
  const C = { id: 'm:' + v.id, ts: save.led[v.id] ? save.led[v.id][2] : Date.now(), title: cup ? cup.name : w.name,
    sub: [cup ? N + ' holes' : hasBack(w.id) ? SPAN[spanOf(v.base.span)] : '', mp ? 'match play' : 'stroke play', r.nh && r.bet ? r.bet + ' chips on the match' : '', r.nh && r.ante ? r.ante + ' chips a hole' : ''].filter(Boolean).join(' · '),
    tag: cup ? 'FAMILY CUP' : '', secs: secsOf(v.H), rows, mp: mp ? 1 : 0,
    foot: sole ? `${first(realName(W))} wins ${how}` : 'All square', foot2: sole ? (chipsWon > 0 ? `and takes ${chipsWon} chips` : '') : r.nh && r.bet ? 'A tie is a tie. Chips back in pockets.' : 'A tie is a tie.',
    quip: low || pickLine(NEEDLE, v.id) };
  const line = rows.map(x => `${first(x.name)} ${x.tot}`).join(', ') + (mp ? ' holes' : ''), iWon = sole && W.id === v.me, iLost = sole && !iWon && v.mine && !v.mine.out;
  C.text = `No Gimmes · ${where}: ${line}. ` + (sole ? `${first(realName(W))} ${how}${chipsWon > 0 ? `, and ${chipsWon} chips richer` : ''}.` : 'All square. Nobody is happy.') + (iWon ? ' ' + (low || pickLine(NEEDLE, v.id)) : iLost ? ' Rematch. Soon.' : '');
  return C;
}
/* A finished tournament: the leaderboard, a column a round. */
function tourneyCard(v, r) {
  const T = tnOf(v.base), R = tnRounds(v.base), sole = r.win.length === 1, W = v.P.find(p => p.id === r.win[0]);
  const rows = v.P.map(p => ({ name: realName(p), r: R.map(x => { let s = 0; for (let i = x.o; i < x.o + x.n; i++) s += v.sc[p.id][i] || 8; return s; }), tot: r.tot[p.id], win: r.win.includes(p.id) })).sort((a, b) => a.tot - b.tot);
  const gap = sole && rows.length > 1 ? rows[1].tot - rows[0].tot : 0;
  return { id: 'm:' + v.id, ts: save.led[v.id] ? save.led[v.id][2] : Date.now(), title: T.name, sub: `${R.length} rounds · ${v.N} holes · ${v.P.length} players`, tag: T.trophy.toUpperCase(), secs: [], rows: [], mp: 0,
    lb: { cols: R.map(x => x.label), rows }, foot: sole ? `${first(realName(W))} wins${gap ? ` by ${gap}` : ' in a playoff'}` : 'All square', foot2: sole ? `and lifts ${T.trophy}` : `${T.trophy} stays where it is.`, quip: pickLine(NEEDLE, v.id), text: '' };
}
/* A full solo round: `key` is the save.cb key ('club', 'club:b', 'club:a'), `scores` the holes if they are known. */
function roundCard(key, total, scores, opt) {
  const q = key.split(':'), w = worldOf(q[0]); if (!w) return null; const sp = spanOf(q[1]), H = holesOf(w.id, sp), par = H.reduce((a, h) => a + h.par, 0), me = realName(meId()), o = opt || {};
  const top = typeof REC === 'object' && REC && (REC[boardOf(w, sp)] || [])[0], fam = o.fam != null ? o.fam : window.ONLINE ? !!(top && top.uid === meId().id && top.v >= total) || !!(REC && !top) : true;
  const where = w.name + (hasBack(w.id) ? ', ' + SPAN[sp] : ''), good = scores && scores.length === H.length;
  const C = { id: o.id || 'r:' + key, ts: o.ts != null ? o.ts : Date.now(), title: w.name, sub: (hasBack(w.id) ? SPAN[sp] + ' · ' : '') + 'a full round, no do-overs', tag: fam ? (o.fresh ? 'NEW COURSE RECORD' : 'COURSE RECORD') : o.fresh ? 'NEW PERSONAL BEST' : o.best === false ? '' : 'PERSONAL BEST',
    secs: secsOf(H), rows: [{ name: me, sc: good ? scores.slice() : null, tot: total, win: true }], mp: 0, foot: `${first(me)} · ${total} (${vsE(total - par)})`, foot2: fam ? 'The course record. Come and get it.' : '', quip: fam ? pickLine(['Frame it.', 'Scoreboard.', 'Read it and weep.', 'That one is going on the fridge.'], key + total) : '' };
  C.text = `No Gimmes · ${me} shot ${total} (${vsE(total - par)}) at ${where}.` + (fam ? ' That is the course record. Come and get it.' : o.fresh ? ' A new personal best.' : '');
  return C;
}
function recordCards() { const out = []; for (const k in save.cb) { if (typeof save.cb[k] !== 'number') continue; const x = save.cbs[k], C = roundCard(k, save.cb[k], x && x.t === save.cb[k] ? x.sc : null, { ts: x && x.t === save.cb[k] ? x.ts : 0 }); if (C) out.push(C); } return out.sort((a, b) => (b.tag === 'COURSE RECORD') - (a.tag === 'COURSE RECORD') || b.ts - a.ts); }
function cleanKeep(L) { return (Array.isArray(L) ? L : []).filter(c => c && typeof c.id === 'string' && Array.isArray(c.secs) && Array.isArray(c.rows) && c.secs.every(s => s && Array.isArray(s.n) && Array.isArray(s.p)) && c.rows.every(r => r && (r.sc === null || Array.isArray(r.sc)))).slice(0, KEEP_MAX); }
const kept = id => save.keep.some(c => c.id === id);

/* ---- drawing ---- */
const FB = 'Bungee, Fredoka, "Arial Black", sans-serif', FF = 'Fredoka, system-ui, sans-serif', FS = 'Spectral, Georgia, serif';
function fitText(g, s, max, size, fam, weight) { let px = size; do { g.font = `${weight || 400} ${px}px ${fam}`; px -= 2; } while (g.measureText(s).width > max && px > 14); }
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function drawCard(C) {
  const W = 1080, M = 44, IN = W - M * 2, RH = 62, NAMEW = 236, TOTW = 108, CW = (IN - NAMEW - TOTW) / 9, hasSc = C.rows.some(r => r.sc), multi = C.secs.length > 1;
  const secH = s => (multi || s.l && C.secs.length > 1 ? 44 : 0) + RH * (2 + C.rows.length) + 26;
  let Ht = 250 + (C.tag ? 64 : 0) + (C.lb ? RH * (1 + C.lb.rows.length) + 30 : hasSc ? C.secs.reduce((a, s) => a + secH(s), 0) + (multi ? RH * C.rows.length + 60 : 0) : 300) + 60 + (C.foot2 ? 48 : 0) + (C.quip ? 56 : 0) + 96;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = Ht; const g = cv.getContext('2d');
  /* felt, and a gold frame */
  const bg = g.createLinearGradient(0, 0, 0, Ht); bg.addColorStop(0, '#12462f'); bg.addColorStop(1, '#082419'); g.fillStyle = bg; g.fillRect(0, 0, W, Ht);
  g.globalAlpha = .05; g.fillStyle = '#fff'; for (let x = -Ht; x < W; x += 56) { g.beginPath(); g.moveTo(x, Ht); g.lineTo(x + Ht, 0); g.lineTo(x + Ht + 22, 0); g.lineTo(x + 22, Ht); g.fill(); } g.globalAlpha = 1;
  g.strokeStyle = '#d4ae66'; g.lineWidth = 6; rr(g, 14, 14, W - 28, Ht - 28, 26); g.stroke(); g.lineWidth = 2; g.globalAlpha = .6; rr(g, 26, 26, W - 52, Ht - 52, 18); g.stroke(); g.globalAlpha = 1;
  /* heading */
  g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.fillStyle = '#d4ae66'; g.font = `400 30px ${FB}`; g.fillText('NO GIMMES', M + 8, 84);
  g.textAlign = 'right'; g.fillStyle = '#cfe3d4'; g.font = `500 26px ${FF}`; g.fillText(C.ts ? new Date(C.ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '', W - M - 8, 82);
  g.textAlign = 'left'; g.fillStyle = '#fff7e2'; fitText(g, String(C.title || '').toUpperCase(), IN - 16, 64, FB); g.fillText(String(C.title || '').toUpperCase(), M + 8, 164);
  g.fillStyle = '#cfe3d4'; fitText(g, C.sub || '', IN - 16, 30, FF, 500); g.fillText(C.sub || '', M + 8, 210);
  let y = 240;
  if (C.tag) { g.font = `400 28px ${FB}`; const tw = g.measureText(C.tag).width + 44; g.fillStyle = '#d4ae66'; rr(g, M + 8, y, tw, 46, 23); g.fill(); g.fillStyle = '#2a1c05'; g.fillText(C.tag, M + 30, y + 34); y += 64; }
  const ink = '#1d3326', cell = (txt, cx, cy, d, lit) => {     /* a birdie gets a ring, a bogey a box, as on a real card */
    g.textAlign = 'center';
    if (lit) { g.fillStyle = '#d4ae66'; g.beginPath(); g.arc(cx, cy, 25, 0, 6.2832); g.fill(); }
    else if (d < 0) { g.strokeStyle = '#1f8a4d'; g.lineWidth = 4; g.beginPath(); g.arc(cx, cy, 24, 0, 6.2832); g.stroke(); if (d < -1) { g.beginPath(); g.arc(cx, cy, 17, 0, 6.2832); g.stroke(); } }
    else if (d > 0) { g.strokeStyle = '#b5482f'; g.lineWidth = 4; g.strokeRect(cx - 22, cy - 22, 44, 44); if (d > 1) g.strokeRect(cx - 15, cy - 15, 30, 30); }
    g.fillStyle = lit ? '#2a1c05' : d < 0 ? '#14693a' : d > 0 ? '#9a3a24' : ink; g.font = `600 ${d < -1 || d > 1 ? 26 : 32}px ${FF}`; g.fillText(txt, cx, cy + 11); };
  if (C.lb) {                                                    /* a tournament: player, a column a round, total */
    const n = C.lb.rows.length, h = RH * (1 + n), NW = 300, TW = 140, RW = (IN - NW - TW) / Math.max(1, C.lb.cols.length); g.fillStyle = '#f3ead2'; rr(g, M, y, IN, h, 16); g.fill();
    g.save(); rr(g, M, y, IN, h, 16); g.clip(); g.fillStyle = '#1d3326'; g.fillRect(M, y, IN, RH); g.fillStyle = 'rgba(212,174,102,.35)'; g.fillRect(M + IN - TW, y + RH, TW, h - RH); C.lb.rows.forEach((r, i) => { if (r.win) { g.fillStyle = 'rgba(212,174,102,.3)'; g.fillRect(M, y + RH * (1 + i), IN - TW, RH); } }); g.restore();
    g.strokeStyle = 'rgba(29,51,38,.18)'; g.lineWidth = 2; for (let i = 2; i <= n; i++) { g.beginPath(); g.moveTo(M, y + RH * i); g.lineTo(M + IN, y + RH * i); g.stroke(); }
    g.textAlign = 'left'; g.fillStyle = '#f3ead2'; g.font = `400 22px ${FB}`; g.fillText('PLAYER', M + 18, y + 41); g.textAlign = 'center'; g.fillText('TOTAL', M + IN - TW / 2, y + 41);
    C.lb.cols.forEach((c, j) => { g.fillStyle = '#f3ead2'; fitText(g, String(c).toUpperCase(), RW - 12, 20, FB); g.fillText(String(c).toUpperCase(), M + NW + RW * j + RW / 2, y + 40); });
    C.lb.rows.forEach((r, i) => { const ry = y + RH * (1 + i); g.textAlign = 'left'; g.fillStyle = ink; fitText(g, (i + 1) + '. ' + r.name, NW - 30, 28, FF, 600); g.fillText((i + 1) + '. ' + r.name, M + 18, ry + 41); g.textAlign = 'center'; g.font = `500 30px ${FF}`; (r.r || []).forEach((s, j) => g.fillText(s, M + NW + RW * j + RW / 2, ry + 42)); g.font = `400 32px ${FB}`; g.fillText(r.tot, M + IN - TW / 2, ry + 43); });
    y += h + 26;
  } else if (hasSc) {
    let o = 0;
    for (const s of C.secs) {
      if (multi) { g.textAlign = 'left'; g.fillStyle = '#d4ae66'; g.font = `400 24px ${FB}`; g.fillText(String(s.l || '').toUpperCase(), M + 8, y + 30); y += 44; }
      const rows = 2 + C.rows.length, h = RH * rows; g.fillStyle = '#f3ead2'; rr(g, M, y, IN, h, 16); g.fill();
      g.save(); rr(g, M, y, IN, h, 16); g.clip(); g.fillStyle = '#1d3326'; g.fillRect(M, y, IN, RH); g.fillStyle = '#e4d8b8'; g.fillRect(M, y + RH, IN, RH); g.fillStyle = 'rgba(212,174,102,.35)'; g.fillRect(M + IN - TOTW, y + RH, TOTW, h - RH);
      C.rows.forEach((r, i) => { if (r.win && C.rows.length > 1) { g.fillStyle = 'rgba(212,174,102,.22)'; g.fillRect(M, y + RH * (2 + i), IN - TOTW, RH); } }); g.restore();
      g.strokeStyle = 'rgba(29,51,38,.18)'; g.lineWidth = 2; for (let i = 2; i < rows; i++) { g.beginPath(); g.moveTo(M, y + RH * i); g.lineTo(M + IN, y + RH * i); g.stroke(); }
      const cx = j => M + NAMEW + CW * j + CW / 2, tx = M + IN - TOTW / 2;
      g.textAlign = 'left'; g.fillStyle = '#f3ead2'; g.font = `400 22px ${FB}`; g.fillText('HOLE', M + 18, y + 41); g.fillStyle = ink; g.font = `600 24px ${FF}`; g.fillText('Par', M + 18, y + RH + 41);
      g.textAlign = 'center'; s.n.forEach((n, j) => { g.fillStyle = '#f3ead2'; g.font = `400 26px ${FB}`; g.fillText(n, cx(j), y + 42); g.fillStyle = ink; g.font = `500 28px ${FF}`; g.fillText(s.p[j], cx(j), y + RH + 42); });
      g.fillStyle = '#f3ead2'; g.font = `400 22px ${FB}`; g.fillText(C.mp ? 'WON' : 'TOT', tx, y + 41); g.fillStyle = ink; g.font = `500 28px ${FF}`; if (!C.mp) g.fillText(s.p.reduce((a, b) => a + b, 0), tx, y + RH + 42);
      C.rows.forEach((r, i) => { const ry = y + RH * (2 + i), sc = (r.sc || []).slice(o, o + s.n.length); g.textAlign = 'left'; g.fillStyle = ink; fitText(g, r.name, NAMEW - 30, 28, FF, 600); g.fillText(r.name, M + 18, ry + 41);
        let won = 0; sc.forEach((v, j) => { let lit = false; if (C.mp) { lit = C.rows.every(q => q === r || !q.sc || (q.sc[o + j] || 8) > v); if (lit) won++; } cell(v >= 8 ? 'X' : v, cx(j), ry + RH / 2, C.mp ? 0 : v - s.p[j], lit); });
        g.textAlign = 'center'; g.fillStyle = ink; g.font = `400 30px ${FB}`; g.fillText(C.mp ? won : sc.reduce((a, b) => a + b, 0), tx, ry + 43); });
      y += h + 26; o += s.n.length;
    }
    if (multi) { g.textAlign = 'left'; g.fillStyle = '#d4ae66'; g.font = `400 24px ${FB}`; g.fillText('TOTAL', M + 8, y + 26); y += 40;
      C.rows.forEach((r, i) => { const ry = y + RH * i; g.fillStyle = r.win ? '#d4ae66' : 'rgba(243,234,210,.14)'; rr(g, M, ry + 4, IN, RH - 8, 14); g.fill(); g.textAlign = 'left'; g.fillStyle = r.win ? '#2a1c05' : '#f3ead2'; fitText(g, r.name, IN - 200, 30, FF, 600); g.fillText(r.name, M + 20, ry + 42); g.textAlign = 'right'; g.font = `400 34px ${FB}`; g.fillText(r.tot + (C.mp ? ' holes' : ''), M + IN - 22, ry + 44); });
      y += RH * C.rows.length + 20; }
  } else {                                                       /* an old record: only the total was kept */
    g.fillStyle = '#f3ead2'; rr(g, M, y, IN, 270, 16); g.fill(); g.textAlign = 'center'; g.fillStyle = ink; g.font = `400 170px ${FB}`; g.fillText(C.rows[0].tot, W / 2, y + 180); g.font = `500 28px ${FF}`; g.fillText('strokes · ' + C.secs.reduce((a, s) => a + s.n.length, 0) + ' holes · par ' + C.secs.reduce((a, s) => a + s.p.reduce((x, z) => x + z, 0), 0), W / 2, y + 236); y += 300; }
  /* the verdict */
  g.textAlign = 'center'; g.fillStyle = '#ffe9b0'; fitText(g, String(C.foot || '').toUpperCase(), IN - 30, 50, FB); y += 56; g.fillText(String(C.foot || '').toUpperCase(), W / 2, y);
  if (C.foot2) { y += 46; g.fillStyle = '#f3ead2'; fitText(g, C.foot2, IN - 30, 30, FF, 500); g.fillText(C.foot2, W / 2, y); }
  if (C.quip) { y += 54; g.fillStyle = '#cfe3d4'; fitText(g, '“' + C.quip + '”', IN - 30, 30, FS + '', 'italic 400'); g.fillText('“' + C.quip + '”', W / 2, y); }
  g.fillStyle = 'rgba(243,234,210,.55)'; g.font = `500 22px ${FF}`; g.fillText('No gimmes. Every putt drops.', W / 2, Ht - 50);
  return cv;
}
let fontsReady = null;
function cardFonts() { if (!fontsReady) fontsReady = (document.fonts && document.fonts.load ? Promise.all(['400 30px Bungee', '500 30px Fredoka', '600 30px Fredoka', 'italic 400 30px Spectral'].map(f => document.fonts.load(f).catch(() => {}))) : Promise.resolve()).then(() => true, () => true); return fontsReady; }
/* Fill every <canvas data-snap="id"> on screen with its card, and get each picture ready to send: the share sheet must
   open straight from the tap, so the picture cannot be made after it. */
function paintSnaps() {
  cardFonts().then(() => { for (const el of document.querySelectorAll('canvas[data-snap]')) { const C = SNAPS[el.dataset.snap]; if (!C || el.dataset.done) continue; try { const cv = drawCard(C); const k = el.dataset.send ? 1 : .4; /* the cabinet wall shows small ones: dozens of full-size pictures would be heavy on a phone */ el.width = Math.round(cv.width * k); el.height = Math.round(cv.height * k); el.getContext('2d').drawImage(cv, 0, 0, el.width, el.height); el.dataset.done = 1;
    if (el.dataset.send && cv.toBlob) cv.toBlob(b => { if (b) SNAPBLOB[C.id] = b; }, 'image/png'); } catch (e) {} } });
}
const snapEl = (C, send) => { SNAPS[C.id] = C; return `<canvas class="snap" data-snap="${esc(C.id)}"${send ? ' data-send="1"' : ''} width="1080" height="700"></canvas>`; };

/* ---- sending ---- */
const flash = (btn, t) => { if (!btn) return; const was = btn.dataset.was || btn.textContent; btn.dataset.was = was; btn.textContent = t; setTimeout(() => { btn.textContent = was; }, 2500); };
async function sendPicture(C, btn) {
  const b = SNAPBLOB[C.id]; if (!b) return flash(btn, 'One moment…');
  const name = 'no-gimmes-' + String(C.title || 'scorecard').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.png';
  try { const f = new File([b], name, { type: 'image/png' }); if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f] }); /* the picture alone: the owner did not want the written result sent with it (2026-12-31) */ return flash(btn, 'Sent'); } } catch (e) { if (e && e.name === 'AbortError') return; }
  try { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); flash(btn, 'Picture saved'); } catch (e) { flash(btn, 'Could not save it'); }
}
function keepCard(C) { if (kept(C.id)) return; const c = JSON.parse(JSON.stringify(C)); save.keep.unshift(c); save.keep = save.keep.slice(0, KEEP_MAX); writeSave(); }
function dropCard(id) { save.keep = save.keep.filter(c => c.id !== id); writeSave(); }

/* ---- one card, full width, with its buttons ---- */
function showSnap(id, back) {
  const C = SNAPS[id] || save.keep.find(c => c.id === id); if (!C) return showCups(); screen = { k: 'snap', v: id, back: back || 'cups' };
  const auto = /^r:/.test(id);                                  /* my course records are always in the cabinet */
  let h = snapEl(C, 1) + '<div class="row"><button class="primary" data-a="spic" data-v="' + esc(id) + '">Send the scorecard</button>';
  if (!auto) h += kept(id) ? `<button data-a="sdrop" data-v="${esc(id)}">Take it out of the cabinet</button>` : `<button data-a="skeep" data-v="${esc(id)}">Keep in trophy cabinet</button>`;
  h += `<button data-a="${screen.back === 'cups' ? 'cups' : screen.back === 'main' ? 'main' : 'sback'}">Back</button></div>` + (auto ? '<p class="dim">Your best full rounds live in the cabinet on their own.</p>' : '');
  menu(h, '<b>Scorecard</b> · ' + esc(C.title || ''));
  paintSnaps();
}
function snapAct(a, v) {
  const C = SNAPS[v] || (save.keep || []).find(c => c.id === v), btn = document.querySelector(`#menuBody [data-a="${a}"]`);
  if (a === 'snap') return showSnap(v, screen.k === 'cups' ? 'cups' : screen.k);
  if (a === 'sback') { const s = screen; return s.back === 'match' && /^m:/.test(s.v) ? showMatch(s.v.slice(2)) : s.back === 'course' && S.hole ? showCourse(S.hole.world) : showCups(); }
  if (!C) return;
  if (a === 'spic') sendPicture(C, btn);
  else if (a === 'skeep') { keepCard(C); if (screen.k === 'snap') showSnap(v, screen.back); else if (screen.k === 'match') showMatch(screen.v); }
  else if (a === 'sdrop') { dropCard(v); if (screen.k === 'snap') showCups(); else if (screen.k === 'match') showMatch(screen.v); }
}
