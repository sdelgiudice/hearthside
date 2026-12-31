'use strict';
/* ============ Tank Assault: drawing ============
   Painted side-view battlefield: baked sky and hill layers, ground that keeps its craters,
   tanks drawn from simple shapes, and particles for fire, smoke and dirt. Reads the battle (B), never changes it. */
var TA = globalThis.TA || (globalThis.TA = {});
(function () {
  const D = TA.D, S = TA.Sim, R = TA.R = {};
  const cam = R.cam = { x: 700, z: .6, tx: 700, tz: .6, shake: 0 };
  let W = 0, H = 0, DPR = 1, gyPix = 0, fitZ = .5, pal = null, far = null, mid = null, ter = null, terDirty = -1, vign = null, lastB = null;
  const BS = 1.5, TY0 = D.GROUND - 300, TH = 450;
  const fx = R.fx = [], anim = {};          // particles; per-unit animation state (recoil, flash, barrel angle)
  R.last = {};                               // last shot path per tank, to adjust from

  const PAL = {
    dawn: { sky: ['#2c3e5c', '#c98a6a', '#f3cf9a'], sun: [.78, .74, '#fff1c8', 60], far: '#7d7f90', mid: '#5c6a5a', g1: '#6f7a3e', g2: '#3a3222', soil: '#5a4630', deco: 'trees', grade: 'rgba(255,190,120,.10)' },
    noon: { sky: ['#3f6f9c', '#9fc3d6', '#e4ecd8'], sun: [.3, .2, '#fffbe6', 46], far: '#8aa0a6', mid: '#5f7d52', g1: '#7d9440', g2: '#3d3a22', soil: '#62502f', deco: 'trees', grade: 'rgba(255,240,200,.06)' },
    overcast: { sky: ['#4a5258', '#8a9290', '#b9b8a6'], sun: [.5, .3, '#e8e8dc', 0], far: '#6c7474', mid: '#4f5648', g1: '#5e5a3a', g2: '#2c261c', soil: '#4a3f2e', deco: 'ruins', grade: 'rgba(120,140,150,.12)', wx: 'rain' },
    dusk: { sky: ['#2a2444', '#a04e4a', '#f2a65a'], sun: [.2, .8, '#ffd9a0', 70], far: '#6a5068', mid: '#4a3c44', g1: '#6a5a38', g2: '#2a2018', soil: '#4c3828', deco: 'ruins', grade: 'rgba(255,120,60,.12)' },
    storm: { sky: ['#1c1a22', '#4a3038', '#8a4a3a'], sun: [.6, .78, '#ff9a6a', 50], far: '#3e3840', mid: '#2e2a2c', g1: '#4a4630', g2: '#1c1814', soil: '#352a22', deco: 'ruins', grade: 'rgba(255,80,40,.10)', wx: 'rain' },
    snow: { sky: ['#5a7088', '#aebfcc', '#e6ecee'], sun: [.7, .3, '#ffffff', 40], far: '#9aaab6', mid: '#6c7e88', g1: '#e8eef0', g2: '#56606a', soil: '#7c8890', deco: 'pines', grade: 'rgba(160,200,255,.10)', wx: 'snow' },
    harbor: { sky: ['#1e3a4c', '#4a8a8a', '#f0c070'], sun: [.82, .8, '#ffe2a0', 64], far: '#4a6a72', mid: '#33484a', g1: '#6a6a4a', g2: '#26241c', soil: '#42392c', deco: 'cranes', grade: 'rgba(255,200,100,.10)' },
    night: { sky: ['#070b18', '#14203a', '#2a3a55'], sun: [.25, .22, '#dfe8ff', 26], far: '#1c2638', mid: '#141c28', g1: '#2e3a34', g2: '#0e1210', soil: '#1c201c', deco: 'pines', grade: 'rgba(60,90,180,.16)', stars: 1 },
    steel: { sky: ['#3a4048', '#7a8088', '#c8c4b4'], sun: [.5, .4, '#f4f0e0', 0], far: '#5c646c', mid: '#444a4e', g1: '#5a5c4a', g2: '#24241e', soil: '#3e3a30', deco: 'cranes', grade: 'rgba(140,150,160,.10)' },
    desert: { sky: ['#3a6a98', '#e0b890', '#f6e2b4'], sun: [.7, .3, '#fffbe6', 50], far: '#c09a6a', mid: '#a8804e', g1: '#d8b878', g2: '#6a4e2c', soil: '#b08a52', deco: 'ruins', grade: 'rgba(255,220,150,.08)' },
    jungle: { sky: ['#2e4a4e', '#7aa08a', '#cfe0b0'], sun: [.3, .3, '#f4ffe0', 0], far: '#4a6a56', mid: '#2e4a34', g1: '#4e7a36', g2: '#1e2a18', soil: '#3e3a26', deco: 'trees', grade: 'rgba(120,200,140,.10)', wx: 'rain' },
    city: { sky: ['#0a0c1c', '#2a2048', '#6a3a6a'], sun: [.8, .2, '#e8e0ff', 22], far: '#241e38', mid: '#16142a', g1: '#3a3c44', g2: '#101014', soil: '#24242c', deco: 'cranes', grade: 'rgba(160,80,220,.12)', stars: 1 },
    inferno: { sky: ['#140a0c', '#5a1a14', '#d85a20'], sun: [.5, .86, '#ffb060', 90], far: '#3a1c1c', mid: '#241414', g1: '#4a3a2a', g2: '#140e0c', soil: '#2c1e18', deco: 'ruins', grade: 'rgba(255,60,20,.12)', wx: 'ember' }
  };

  R.resize = function (w, h, dpr, barH) {
    W = w; H = h; DPR = dpr; fitZ = W / D.WW;
    gyPix = Math.round((H - barH) * (H > W ? .66 : .7));
    vign = null; R.clamp();
  };
  R.minZ = () => fitZ; R.maxZ = () => Math.max(fitZ * 1.2, 1.5);
  R.defaultZ = () => Math.max(fitZ, Math.min(R.maxZ(), H > W ? W / 420 : Math.min(H / 560, W / 1000)));
  R.clamp = function () {
    for (const k of ['z', 'tz']) cam[k] = Math.max(R.minZ(), Math.min(R.maxZ(), cam[k]));
    for (const [k, zk] of [['x', 'z'], ['tx', 'tz']]) { const half = W / 2 / cam[zk]; cam[k] = half >= D.WW / 2 ? D.WW / 2 : Math.max(half, Math.min(D.WW - half, cam[k])); }
  };
  R.sx = wx => (wx - cam.x) * cam.z + W / 2;
  R.sy = wy => (wy - D.GROUND) * cam.z + gyPix;
  R.wx = sx => (sx - W / 2) / cam.z + cam.x;
  R.wy = sy => (sy - gyPix) / cam.z + D.GROUND;
  R.look = function (x, z, snap) { cam.tx = x; if (z) cam.tz = z; R.clampT(); if (snap) { cam.x = cam.tx; cam.z = cam.tz; } };
  R.clampT = function () { const x = cam.x, z = cam.z; R.clamp(); cam.x = x; cam.z = z; };

  /* ---------- baked layers ---------- */
  function cvs(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function shade(hex, k) { const n = parseInt(hex.slice(1), 16), f = v => Math.max(0, Math.min(255, Math.round(v * k))); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; }
  function mix(a, b, k) { const p = parseInt(a.slice(1), 16), q = parseInt(b.slice(1), 16), f = s => Math.round(((p >> s) & 255) * (1 - k) + ((q >> s) & 255) * k); return `rgb(${f(16)},${f(8)},${f(0)})`; }
  function bakeHills(M, col, seed, amp, base, deco) {
    const c = cvs(D.WW, 420), g = c.getContext('2d'), r = D.rng(seed), ph = [r() * 9, r() * 9, r() * 9];
    const hy = x => 420 - base - amp * (.5 + .5 * Math.sin(x * .004 + ph[0])) - amp * .45 * Math.sin(x * .011 + ph[1]) - amp * .18 * Math.sin(x * .029 + ph[2]);
    const gr = g.createLinearGradient(0, 420 - base - amp * 1.6, 0, 420); gr.addColorStop(0, col); gr.addColorStop(1, mix(col, pal.sky[2], .45));
    g.fillStyle = gr; g.beginPath(); g.moveTo(0, 420); for (let x = 0; x <= D.WW; x += 6) g.lineTo(x, hy(x)); g.lineTo(D.WW, 420); g.fill();
    g.globalAlpha = .16;                                   // loose brush strokes along the slopes
    for (let i = 0; i < 90; i++) { const x = r() * D.WW, y = hy(x) + 6 + r() * 70; g.strokeStyle = r() < .5 ? shade(col, 1.25) : shade(col, .75); g.lineWidth = 2 + r() * 5; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 30, y + r() * 8 - 4, x + 50 + r() * 60, y + r() * 14 - 4); g.stroke(); }
    g.globalAlpha = 1; g.fillStyle = shade(col, .7);
    if (deco) for (let i = 0; i < 46; i++) {
      const x = r() * D.WW, y = hy(x) + 2, s = .6 + r() * .9;
      if (deco === 'trees') { g.beginPath(); g.ellipse(x, y - 9 * s, 7 * s, 10 * s, 0, 0, 7); g.fill(); g.fillRect(x - 1, y - 4, 2, 6); }
      else if (deco === 'pines') { g.beginPath(); g.moveTo(x, y - 24 * s); g.lineTo(x + 7 * s, y); g.lineTo(x - 7 * s, y); g.fill(); }
      else if (deco === 'ruins') { if (i % 3) continue; const w = 14 + r() * 22, h = 12 + r() * 26; g.beginPath(); g.moveTo(x, y + 4); g.lineTo(x, y - h); g.lineTo(x + w * .3, y - h * .7); g.lineTo(x + w * .5, y - h * 1.1); g.lineTo(x + w * .7, y - h * .5); g.lineTo(x + w, y - h * .8); g.lineTo(x + w, y + 4); g.fill(); }
      else if (deco === 'cranes') { if (i % 5) continue; const h = 40 + r() * 40; g.fillRect(x, y - h, 3, h + 4); g.fillRect(x - 6, y - h, 44, 3); g.fillRect(x + 30, y - h, 1, 18); g.fillRect(x - 8, y - 8, 20, 12); }
    }
    return c;
  }
  function bakeTerrain(B) {
    if (!ter) ter = cvs(D.WW * BS, TH * BS);
    const g = ter.getContext('2d'), r = D.rng(D.mission(B.mid).seed + 3);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, ter.width, ter.height);
    g.setTransform(BS, 0, 0, BS, 0, -TY0 * BS);
    const path = off => { g.beginPath(); g.moveTo(0, TY0 + TH); for (let i = 0; i < D.N; i++) g.lineTo(i * D.DX, B.h[i] + off); g.lineTo(D.WW, TY0 + TH); g.closePath(); };
    const gr = g.createLinearGradient(0, D.GROUND - 90, 0, TY0 + TH); gr.addColorStop(0, pal.soil); gr.addColorStop(1, pal.g2);
    g.fillStyle = gr; path(0); g.fill();
    g.globalCompositeOperation = 'source-atop';
    for (let k = 0; k < 4; k++) {                          // strata: soft bands that follow the surface
      g.strokeStyle = k % 2 ? shade(pal.soil, .72) : shade(pal.soil, 1.2); g.globalAlpha = .28; g.lineWidth = 5 + k * 3;
      g.beginPath(); for (let i = 0; i < D.N; i += 3) { const y = B.h[i] + 22 + k * 26 + 6 * Math.sin(i * .11 + k * 2); i ? g.lineTo(i * D.DX, y) : g.moveTo(0, y); } g.stroke();
    }
    g.globalAlpha = .22;
    for (let i = 0; i < 520; i++) { const x = r() * D.WW, y = S.gy(B, x) + 8 + r() * 150; g.fillStyle = r() < .5 ? shade(pal.soil, .6) : shade(pal.soil, 1.35); g.fillRect(x, y, 2 + r() * 7, 1.5 + r() * 2.5); }
    g.globalAlpha = 1;
    for (const sc of B.scorch) {                            // scorched craters
      const q = g.createRadialGradient(sc[0], S.gy(B, sc[0]), 2, sc[0], S.gy(B, sc[0]), sc[1] * 1.5); q.addColorStop(0, 'rgba(12,8,6,.85)'); q.addColorStop(.6, 'rgba(20,14,10,.5)'); q.addColorStop(1, 'rgba(20,14,10,0)');
      g.fillStyle = q; g.fillRect(sc[0] - sc[1] * 2, TY0, sc[1] * 4, TH);
    }
    g.strokeStyle = pal.g1; g.lineWidth = 7; g.lineJoin = 'round';         // the painted top: grass, mud or snow
    g.beginPath(); for (let i = 0; i < D.N; i++) i ? g.lineTo(i * D.DX, B.h[i] + 3) : g.moveTo(0, B.h[0] + 3); g.stroke();
    g.strokeStyle = shade(pal.g1, 1.25); g.lineWidth = 1.6; g.globalAlpha = .8;
    g.beginPath(); for (let i = 0; i < D.N; i++) i ? g.lineTo(i * D.DX, B.h[i] + .8) : g.moveTo(0, B.h[0] + .8); g.stroke();
    g.globalAlpha = 1;
    for (const sc of B.scorch) { const q = g.createRadialGradient(sc[0], S.gy(B, sc[0]), 1, sc[0], S.gy(B, sc[0]), sc[1]); q.addColorStop(0, 'rgba(10,8,6,.8)'); q.addColorStop(1, 'rgba(10,8,6,0)'); g.fillStyle = q; g.fillRect(sc[0] - sc[1], TY0, sc[1] * 2, TH); }
    g.globalCompositeOperation = 'source-over';
    g.strokeStyle = shade(pal.g1, .8); g.lineWidth = 1.2;               // tufts, drawn above the surface
    for (let i = 0; i < 260; i++) { const x = 90 + r() * (D.WW - 90), y = S.gy(B, x) + 1, hgt = 2 + r() * 5; if (B.scorch.some(sc => Math.abs(sc[0] - x) < sc[1])) continue; g.beginPath(); g.moveTo(x, y); g.lineTo(x + r() * 3 - 1.5, y - hgt); g.stroke(); }
    terDirty = B.dirty || 0;
  }
  R.setBattle = function (B) {
    const M = D.mission(B.mid); pal = PAL[M.sky] || PAL.dawn; lastB = B;
    far = bakeHills(M, pal.far, M.seed * 3 + 1, 70, 60, null);
    mid = bakeHills(M, pal.mid, M.seed * 5 + 2, 44, 26, pal.deco);
    bakeTerrain(B); fx.length = 0; R.last = {}; for (const k in anim) delete anim[k];
    cam.shake = 0;
  };

  /* ---------- particles ---------- */
  function P(o) { if (fx.length < 520) fx.push(o); }
  const rr = (a, b) => a + Math.random() * (b - a);
  R.boom = function (x, y, r, air) {
    const n = Math.min(26, 8 + r * .4);
    P({ k: 'ring', x, y, l: .35, m: .35, s: r });
    P({ k: 'flash', x, y, l: .16, m: .16, s: r * 1.5 });
    for (let i = 0; i < n; i++) { const a = rr(Math.PI, 2 * Math.PI), v = rr(.4, 2.4) * r; P({ k: 'fire', x: x + rr(-r, r) * .25, y: y - rr(0, r * .3), vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: rr(.25, .6), m: .6, s: rr(.25, .5) * r }); }
    for (let i = 0; i < n * .7; i++) P({ k: 'smoke', x: x + rr(-r, r) * .4, y: y - rr(0, r * .4), vx: rr(-14, 14), vy: rr(-46, -14), l: rr(.9, 2), m: 2, s: rr(.3, .6) * r });
    if (!air) for (let i = 0; i < n; i++) { const a = rr(1.15, 1.99) * Math.PI, v = rr(60, 220) * Math.sqrt(r / 30); P({ k: 'dirt', x, y: y - 2, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: rr(.6, 1.3), m: 1.3, s: rr(1.2, 3.2) }); }
    cam.shake = Math.min(14, cam.shake + r * .14);
  };
  R.text = function (x, y, s, c, big) { P({ k: 'text', x, y, vx: 0, vy: big ? -34 : -26, l: big ? 1.7 : 1.3, m: big ? 1.7 : 1.3, t: s, c: c || '#ffe6a8', big: big || 0 }); };
  R.event = function (B, e) {
    if (e.t === 'boom') R.boom(e.x, e.y, e.r, e.air);
    else if (e.t === 'fire') {
      const a = anim[e.id] || (anim[e.id] = {}); a.kick = 1; a.ang = e.side ? 180 - e.ang : e.ang;
      const d = e.ang * Math.PI / 180;
      P({ k: 'flash', x: e.x, y: e.y, l: .1, m: .1, s: e.big ? 26 : 17 });
      for (let i = 0; i < 6; i++) P({ k: 'smoke', x: e.x, y: e.y, vx: Math.cos(d) * rr(10, 60) + rr(-8, 8), vy: -Math.sin(d) * rr(10, 60) - rr(0, 12), l: rr(.4, .9), m: .9, s: rr(4, 8) });
    } else if (e.t === 'hit') { (anim[e.id] || (anim[e.id] = {})).flash = 1; if (e.side && e.direct) R.text(e.x, e.y - 30, 'Direct hit! ' + e.d, '#ffd45a', 1); else R.text(e.x + rr(-8, 8), e.y - 22, String(e.d), e.side ? '#d8d0c0' : '#ff8a70'); }
    else if (e.t === 'die') {
      R.boom(e.x, e.y, e.boss ? 80 : 34, 1); if (e.boss) for (let i = 0; i < 5; i++) R.boom(e.x + rr(-50, 50), e.y + rr(-30, 20), rr(30, 60), 1);
      if (e.cash) R.text(e.x, e.y - 40, '+$' + e.cash, '#b8e08a'); if (e.far) R.text(e.x, e.y - 58, 'Long shot!', '#ffe6a8');
      delete anim[e.id];
    } else if (e.t === 'leak') R.text(D.BASE_X + 20, S.gy(B, D.BASE_X) - 60, 'Line hit! -' + e.n, '#ff8a70');
    else if (e.t === 'split') { P({ k: 'flash', x: e.x, y: e.y, l: .12, m: .12, s: 14 }); }
    else if (e.t === 'deploy' || e.t === 'repair') { const u = S.unit(B, e.id); if (e.t === 'deploy') (anim[e.id] || (anim[e.id] = {})).in = 1; if (u) for (let i = 0; i < 10; i++) P({ k: 'spark', x: u.x + rr(-14, 14), y: S.uy(B, u) + rr(-8, 8), vx: rr(-20, 20), vy: rr(-50, -10), l: rr(.4, .8), m: .8, s: 2, c: e.t === 'repair' ? '#9fe08a' : '#ffe6a8' }); }
    else if (e.t === 'escort') R.text(e.x, D.GROUND - 120, 'Escorts!', '#ff8a70');
    else if (e.t === 'skip') { for (let i = 0; i < 6; i++) P({ k: 'dirt', x: e.x, y: e.y, vx: rr(-60, 60), vy: rr(-140, -40), l: .7, m: .7, s: rr(1.2, 2.6) }); }
    else if (e.t === 'fortify' || e.t === 'bags') { const u = S.unit(B, e.id); if (u) { R.text(u.x, S.uy(B, u) - 44, e.t === 'bags' ? 'Sandbagged' : 'Braced', '#a8dcff'); for (let i = 0; i < 12; i++) P({ k: 'spark', x: u.x + rr(-18, 18), y: S.uy(B, u) + rr(-10, 10), vx: rr(-20, 20), vy: rr(-50, -10), l: rr(.4, .8), m: .8, s: 2, c: '#a8dcff' }); } }
    else if (e.t === 'bagshit') { for (let i = 0; i < 8; i++) P({ k: 'dirt', x: e.x + 30, y: e.y, vx: rr(-80, 80), vy: rr(-160, -40), l: .8, m: .8, s: rr(1.6, 3) }); if (e.gone) R.text(e.x, e.y - 40, 'Sandbags gone', '#ffd0a0'); }
    else if (e.t === 'trap') { for (let i = 0; i < 8; i++) P({ k: 'spark', x: e.x + rr(-10, 10), y: S.gy(B, e.x) - rr(2, 12), vx: rr(-20, 20), vy: rr(-40, -10), l: .6, m: .6, s: 2, c: '#ffe6a8' }); }
    else if (e.t === 'call' && e.k === 'airstrike') P({ k: 'plane', x: e.x - 520, y: D.GROUND - 400, vx: 620, vy: 0, l: 1.8, m: 1.8 });
    else if (e.t === 'call' && (e.k === 'smoke' || e.k === 'repair')) { for (const u of S.mine(B)) R.text(u.x, S.uy(B, u) - 44, e.k === 'smoke' ? 'Hidden' : 'Repaired', e.k === 'smoke' ? '#d8dcd8' : '#9fe08a'); }
  };
  function stepFx(dt, B) {
    for (let i = fx.length - 1; i >= 0; i--) {
      const p = fx[i]; p.l -= dt; if (p.l <= 0) { fx[i] = fx[fx.length - 1]; fx.pop(); continue; }
      if (p.vx !== undefined) { p.x += p.vx * dt; p.y += p.vy * dt; }
      if (p.k === 'dirt') { p.vy += 420 * dt; if (p.y > S.gy(B, p.x)) p.l = 0; }
      else if (p.k === 'fire') { p.vx *= .9; p.vy = p.vy * .9 - 30 * dt; }
      else if (p.k === 'smoke') { p.vx += B.wind * .4 * dt; p.s += 9 * dt; }
    }
  }

  /* ---------- tanks and other machines ---------- */
  const ECOL = [null, null, null, { h: '#5c6a5e', d: '#38443c', l: '#8a9a8c', t: '#1e221e', a: '#c8572f' }, { h: '#4c505c', d: '#2c2f3a', l: '#7c8290', t: '#18191e', a: '#d83a4a' }];
  const eEra = t => (D.ENEMIES[t] || {}).era || (['dart', 'stalker', 'warhog', 'stormcart', 'vulture', 'colossus'].includes(t) ? 2 : 1);
  const COL = [{ h: '#74804a', d: '#4b5531', l: '#a1ad68', t: '#2a2a22', a: '#e0b850' }, { h: '#666e76', d: '#40474e', l: '#939da6', t: '#22242a', a: '#b5402f' }];
  const SHAPE = {            // len, hull height, turret w, turret h, turret x, barrel len, barrel thickness, kind
    badger: [34, 9, 13, 8, 1, 17, 2.8, 't'], mule: [34, 10, 15, 6, -2, 11, 5, 'm'], lancer: [40, 8, 20, 8, -4, 25, 3, 'c'], ironside: [46, 12, 19, 10, 0, 23, 4.4, 't'],
    rattler: [26, 7, 10, 6, 0, 12, 2.2, 't'], trundler: [36, 10, 14, 8, 0, 16, 3, 't'], bulwark: [46, 13, 20, 10, 2, 18, 4.6, 't'],
    dart: [28, 6, 11, 6, -1, 14, 2.2, 't'], stalker: [38, 9, 15, 8, 1, 21, 3, 't'], warhog: [50, 14, 22, 11, 2, 23, 5, 't'],
    lynx: [30, 6, 13, 6, 0, 17, 2.2, 't'], sabre: [42, 8, 18, 8, 0, 25, 3, 't'], mammoth: [54, 12, 25, 10, 1, 27, 4.6, 't'],
    viper: [32, 5.4, 14, 5.4, 1, 19, 2.2, 't'], titan: [46, 7.4, 22, 7, -1, 29, 3, 't'], behemoth: [58, 11, 28, 9, 0, 31, 4.8, 't']
  };
  function rrect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function body(g, c, ol) { g.fill(); if (ol) { g.strokeStyle = c.t; g.lineWidth = 1.1; g.stroke(); } }
  function tracks(g, c, len, era, t) {
    const hw = len / 2;
    if (era < 2) {                                     // early: tall lozenge tracks wrapping the hull
      g.fillStyle = c.t; g.beginPath(); g.moveTo(-hw, -3); g.lineTo(-hw + 5, -11); g.lineTo(hw - 2, -13); g.lineTo(hw + 3, -5); g.lineTo(hw - 3, 0); g.lineTo(-hw + 3, 0); g.closePath(); g.fill();
      g.strokeStyle = '#55524a'; g.lineWidth = 1.5; g.setLineDash([2, 2.2]); g.lineDashOffset = -(t || 0); g.stroke(); g.setLineDash([]);
    } else {
      g.fillStyle = c.t; rrect(g, -hw, -7, len, 7, 3.4); g.fill();
      g.strokeStyle = '#55524a'; g.lineWidth = 1.5; g.setLineDash([2, 2.2]); g.lineDashOffset = -(t || 0); g.stroke(); g.setLineDash([]);
      g.fillStyle = '#5c5a50'; const n = Math.max(3, Math.round(len / 8)); for (let i = 0; i < n; i++) { g.beginPath(); g.arc(-hw + 4 + i * (len - 8) / (n - 1), -3.4, 2.5, 0, 7); g.fill(); }
    }
  }
  /* A tank at the origin (ground level), facing right. ang = barrel angle in degrees. */
  function drawTank(g, type, side, o) {
    const s = SHAPE[type], c = o.wreck ? { h: '#2a2622', d: '#1a1714', l: '#3a352e', t: '#121010', a: '#2a2622' } : (ECOL[o.era] || COL[side]);
    const len = s[0], hh = s[1], era = o.era || 1, kick = (o.kick || 0) * 3, ang = (o.wreck ? -8 : o.ang) * Math.PI / 180;
    g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.ellipse(0, 1, len * .56, 3, 0, 0, 7); g.fill();
    tracks(g, c, len, era, o.tr);
    const top = era < 2 ? -13 : -7, hw = len / 2;
    const gr = g.createLinearGradient(0, top - hh, 0, top); gr.addColorStop(0, c.l); gr.addColorStop(.45, c.h); gr.addColorStop(1, c.d);
    g.fillStyle = gr; g.beginPath();
    if (era < 2) { g.moveTo(-hw + 6, top + 3); g.lineTo(-hw + 9, top - hh * .55); g.lineTo(hw - 9, top - hh * .55); g.lineTo(hw - 3, top + 3); }
    else { g.moveTo(-hw + 1, top + 1); g.lineTo(-hw + 5, top - hh * .7); g.lineTo(hw - 12, top - hh * .7); g.lineTo(hw - 1, top - 1); g.lineTo(hw - 2, top + 1); }
    g.closePath(); body(g, c, 1);
    if (era < 2) { g.fillStyle = c.d; for (let x = -hw + 12; x < hw - 9; x += 5) g.fillRect(x, top - hh * .3, 1.1, 1.1); }   // rivets
    else { g.strokeStyle = c.d; g.lineWidth = .8; g.beginPath(); g.moveTo(-hw + 6, top - hh * .32); g.lineTo(hw - 8, top - hh * .32); g.stroke(); }
    if (o.a >= 2) { g.fillStyle = c.d; rrect(g, -hw + 3, top - 2, len - 10, 4.5, 1.5); g.fill(); g.strokeStyle = c.l; g.lineWidth = .6; g.stroke(); }   // bolted skirts
    const ty = top - hh * (era < 2 ? .55 : .7), tx = s[4];
    g.save(); g.translate(tx, ty - s[3] * .45);                           // barrel(s)
    const bl = s[5] + (o.b || 0) * 2.2 + (era >= 2 ? 3 : 0), bt = s[6] + (o.a >= 3 && s[7] === 'm' ? 1.5 : 0), nb = o.shots > 1 ? o.shots : 1;
    g.rotate(-ang); g.fillStyle = c.d;
    for (let i = 0; i < nb; i++) { const oy = (i - (nb - 1) / 2) * (bt + .8); g.fillStyle = c.d; g.fillRect(2 - kick, oy - bt / 2, bl, bt); g.fillStyle = c.l; g.fillRect(2 - kick, oy - bt / 2, bl, bt * .3); if (era >= 2 || o.b >= 2) { g.fillStyle = c.t; g.fillRect(bl - 2 - kick, oy - bt / 2 - .8, 3.4, bt + 1.6); } }
    g.restore();
    const tg = g.createLinearGradient(0, ty - s[3], 0, ty); tg.addColorStop(0, c.l); tg.addColorStop(1, c.h); g.fillStyle = tg;
    if (s[7] === 'c') { g.beginPath(); g.moveTo(tx - s[2] / 2, ty); g.lineTo(tx - s[2] / 2 + 3, ty - s[3]); g.lineTo(tx + s[2] / 2 - 4, ty - s[3]); g.lineTo(tx + s[2] / 2 + 3, ty); g.closePath(); body(g, c, 1); }
    else if (s[7] === 'm') { rrect(g, tx - s[2] / 2, ty - s[3], s[2], s[3], 2); body(g, c, 1); }
    else if (era < 2) { rrect(g, tx - s[2] / 2, ty - s[3], s[2], s[3], 2); body(g, c, 1); g.fillStyle = c.d; g.fillRect(tx - 2, ty - s[3] - 2, 5, 2.4); }
    else { g.beginPath(); g.ellipse(tx, ty - s[3] * .42, s[2] / 2, s[3] * .62, 0, 0, 7); body(g, c, 1); g.fillStyle = c.d; g.fillRect(tx - 4, ty - s[3] - 2.4, 6, 2.6); }
    if (!o.wreck) {
      g.fillStyle = c.a;                                                  // insignia: a chevron for us, a bar for them
      if (side === 0) { g.beginPath(); g.moveTo(-hw + 12, top - 1.6); g.lineTo(-hw + 15, top - 5.4); g.lineTo(-hw + 18, top - 1.6); g.lineTo(-hw + 16.4, top - 1.6); g.lineTo(-hw + 15, top - 3.4); g.lineTo(-hw + 13.6, top - 1.6); g.fill(); }
      else g.fillRect(-hw + 11, top - 4.6, 7, 2.2);
      if (o.b >= 1) { g.strokeStyle = c.t; g.lineWidth = .7; g.beginPath(); g.moveTo(tx - s[2] / 2 + 2, ty - s[3]); g.lineTo(tx - s[2] / 2 - 1, ty - s[3] - 11 - o.b * 2); g.stroke(); if (o.b >= 3) { g.fillStyle = c.a; g.fillRect(tx - s[2] / 2 - 1, ty - s[3] - 17, 5, 3); } }
    }
  }
  function wheel(g, x, r) { g.fillStyle = '#1c1a18'; g.beginPath(); g.arc(x, -r, r, 0, 7); g.fill(); g.fillStyle = '#5a5850'; g.beginPath(); g.arc(x, -r, r * .42, 0, 7); g.fill(); }
  function drawOther(g, type, o) {
    const c = o.wreck ? { h: '#2a2622', d: '#1a1714', l: '#3a352e', t: '#121010', a: '#2a2622' } : (ECOL[o.era] || COL[1]), ang = (o.wreck ? 10 : o.ang) * Math.PI / 180, kick = (o.kick || 0) * 3;
    if (type === 'hailstorm' || type === 'firestorm') type = 'stormcart'; if (type === 'leviathan' || type === 'overlord') type = 'colossus';
    if (!['gasbag', 'vulture', 'hornet', 'reaper'].includes(type)) { g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.ellipse(0, 1, 22, 3, 0, 0, 7); g.fill(); }
    if (type === 'target') {                               // training ground: a painted board on a wooden frame
      g.strokeStyle = o.wreck ? '#2a2622' : '#6a4a2a'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(-9, 0); g.lineTo(-3, -24); g.moveTo(9, 0); g.lineTo(3, -24); g.moveTo(-7, -7); g.lineTo(7, -7); g.stroke();
      if (o.wreck) return;
      [['#f1ead6', 11], ['#c8372f', 8], ['#f1ead6', 5], ['#c8372f', 2.2]].forEach(([col, r]) => { g.fillStyle = col; g.beginPath(); g.arc(0, -22, r, 0, 7); g.fill(); });
      g.strokeStyle = '#3a2a18'; g.lineWidth = 1; g.beginPath(); g.arc(0, -22, 11, 0, 7); g.stroke(); return;
    }
    if (type === 'ram') {
      g.fillStyle = c.d; rrect(g, -17, -17, 24, 13, 2); body(g, c, 1); g.fillStyle = c.h; rrect(g, 7, -14, 10, 10, 2); body(g, c, 1);
      g.fillStyle = c.a; g.fillRect(-13, -13, 16, 2.4); g.fillStyle = c.l; g.beginPath(); g.moveTo(17, -11); g.lineTo(23, -4); g.lineTo(17, -3); g.fill(); wheel(g, -10, 4.4); wheel(g, 11, 4.4);
    } else if (type === 'lobber' || type === 'stormcart') {
      g.fillStyle = c.h; rrect(g, -16, -11, 32, 6, 2); body(g, c, 1); wheel(g, -9, 5); wheel(g, 9, 5);
      g.save(); g.translate(-2, -11); g.rotate(-ang);
      if (type === 'lobber') { g.fillStyle = c.d; g.fillRect(-2 - kick, -3, 20, 6); g.fillStyle = c.l; g.fillRect(-2 - kick, -3, 20, 1.8); g.fillStyle = c.t; g.fillRect(15 - kick, -3.8, 3.6, 7.6); }
      else { g.fillStyle = c.d; g.fillRect(-6, -6, 22, 10); g.fillStyle = c.t; for (let i = 0; i < 3; i++) g.fillRect(-4, -5 + i * 3.2, 20, 1.8); g.fillStyle = c.a; g.fillRect(14, -6, 2, 10); }
      g.restore(); g.fillStyle = c.a; g.fillRect(-13, -9.6, 6, 2);
    } else if (type === 'gasbag') {
      const gr = g.createLinearGradient(0, -16, 0, 14); gr.addColorStop(0, c.l); gr.addColorStop(1, c.d);
      g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, 30, 13, 0, 0, 7); body(g, c, 1);
      g.strokeStyle = c.d; g.lineWidth = .8; for (const k of [-.5, 0, .5]) { g.beginPath(); g.ellipse(0, 0, 30, 13 * Math.abs(k) + 2, 0, 0, 7); g.stroke(); }
      g.fillStyle = c.d; g.beginPath(); g.moveTo(-26, -4); g.lineTo(-37, -12); g.lineTo(-33, 0); g.lineTo(-37, 12); g.lineTo(-26, 4); g.fill();
      g.fillStyle = c.t; rrect(g, -8, 14, 16, 6, 2); g.fill(); g.strokeStyle = c.t; g.beginPath(); g.moveTo(-6, 12); g.lineTo(-6, 15); g.moveTo(6, 12); g.lineTo(6, 15); g.stroke();
      g.fillStyle = c.a; g.fillRect(6, -3, 10, 3);
    } else if (type === 'hornet') {                       // a gunship helicopter
      g.fillStyle = c.h; g.beginPath(); g.moveTo(22, 2); g.quadraticCurveTo(20, -9, 4, -9); g.lineTo(-8, -6); g.lineTo(-34, -3); g.lineTo(-34, 1); g.lineTo(-8, 5); g.quadraticCurveTo(8, 9, 22, 2); body(g, c, 1);
      g.fillStyle = '#9fc4d0'; g.beginPath(); g.moveTo(20, 0); g.quadraticCurveTo(18, -7, 8, -7.4); g.lineTo(8, -1); g.fill();
      g.fillStyle = c.d; g.fillRect(-36, -10, 3, 12); g.fillRect(-4, 5, 16, 2.4); g.fillRect(-2, 8, 12, 1.6); g.fillRect(2, -12, 3, 4);
      g.fillStyle = c.a; g.fillRect(-20, -3, 8, 2.2);
      if (!o.wreck) { g.fillStyle = 'rgba(230,230,230,.4)'; g.beginPath(); g.ellipse(3.5, -13, 30 * Math.abs(Math.sin((o.t || 0) * 30)) + 6, 1.6, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(-34.5, -5, 1.4, 7, 0, 0, 7); g.fill(); }
    } else if (type === 'reaper') {                       // a small strike drone
      g.fillStyle = c.h; g.beginPath(); g.moveTo(16, 0); g.quadraticCurveTo(6, -5, -12, -2.4); g.lineTo(-18, -9); g.lineTo(-15, 0); g.lineTo(-18, 5); g.lineTo(-12, 2.4); g.quadraticCurveTo(6, 4, 16, 0); body(g, c, 1);
      g.fillStyle = c.d; g.beginPath(); g.moveTo(4, 0); g.lineTo(-6, 9); g.lineTo(-10, 8); g.lineTo(-4, 0); g.fill(); g.fillStyle = c.a; g.beginPath(); g.arc(10, 1.6, 1.8, 0, 7); g.fill();
    } else if (type === 'vulture') {
      g.fillStyle = c.h; g.beginPath(); g.moveTo(24, 0); g.quadraticCurveTo(8, -7, -18, -3); g.lineTo(-27, -12); g.lineTo(-23, 0); g.lineTo(-18, 3); g.quadraticCurveTo(8, 6, 24, 0); body(g, c, 1);
      g.fillStyle = c.d; g.beginPath(); g.moveTo(6, 0); g.lineTo(-10, 9); g.lineTo(-14, 8); g.lineTo(-6, 0); g.fill(); g.fillStyle = '#b9d6e0'; g.beginPath(); g.ellipse(8, -3, 5, 2.4, 0, 0, 7); g.fill();
      g.fillStyle = c.a; g.fillRect(-12, -2, 7, 2.4); if (!o.wreck) { g.fillStyle = 'rgba(220,220,220,.5)'; g.beginPath(); g.ellipse(25, 0, 1.6, 9, 0, 0, 7); g.fill(); }
    } else {                                              // the bosses: a hull the size of a house, with guns to match
      const big = type === 'colossus', L = big ? 118 : 92, hw = L / 2, hgt = big ? 30 : 24;
      g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(0, 1, hw * 1.05, 5, 0, 0, 7); g.fill();
      g.fillStyle = c.t; if (big) { rrect(g, -hw, -13, L, 13, 6); g.fill(); g.fillStyle = '#5c5a50'; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(-hw + 8 + i * (L - 16) / 8, -6, 4.4, 0, 7); g.fill(); } }
      else { g.beginPath(); g.moveTo(-hw, -5); g.lineTo(-hw + 9, -24); g.lineTo(hw - 4, -27); g.lineTo(hw + 5, -9); g.lineTo(hw - 6, 0); g.lineTo(-hw + 6, 0); g.closePath(); g.fill(); g.strokeStyle = '#55524a'; g.lineWidth = 1; for (let x = -hw + 6; x < hw - 4; x += 5) { g.beginPath(); g.moveTo(x, -.5); g.lineTo(x, -3); g.stroke(); } }
      const top = big ? -13 : -22, gr = g.createLinearGradient(0, top - hgt, 0, top); gr.addColorStop(0, c.l); gr.addColorStop(.5, c.h); gr.addColorStop(1, c.d);
      g.fillStyle = gr; g.beginPath(); g.moveTo(-hw + 8, top + 2); g.lineTo(-hw + 14, top - hgt * .6); g.lineTo(-hw + 30, top - hgt); g.lineTo(hw - 34, top - hgt); g.lineTo(hw - 12, top - hgt * .5); g.lineTo(hw - 4, top + 2); g.closePath(); body(g, c, 1);
      g.fillStyle = c.d; for (let x = -hw + 20; x < hw - 14; x += 7) g.fillRect(x, top - hgt * .3, 1.5, 1.5);
      g.fillStyle = c.a; g.fillRect(-10, top - hgt * .82, 22, 4); g.fillRect(-10, top - hgt * .6, 22, 1.6);
      for (const [gx, gyy, bl, bt, da] of big ? [[20, top - hgt - 5, 46, 7, 0], [-26, top - hgt * .7, 26, 4, 10]] : [[14, top - hgt - 3, 34, 5.4, 0], [-22, top - hgt * .7, 20, 3.4, 12]]) {
        g.save(); g.translate(gx, gyy); g.rotate(-(ang + da * Math.PI / 180)); g.fillStyle = c.d; g.fillRect(-kick, -bt / 2, bl, bt); g.fillStyle = c.l; g.fillRect(-kick, -bt / 2, bl, bt * .3); g.fillStyle = c.t; g.fillRect(bl - 4 - kick, -bt / 2 - 1, 5, bt + 2); g.restore();
        g.fillStyle = c.h; g.beginPath(); g.ellipse(gx, gyy + 1, bt * 1.9, bt * 1.3, 0, 0, 7); body(g, c, 1);
      }
      g.fillStyle = c.d; g.fillRect(-hw + 30, top - hgt - 9, 5, 9);
    }
  }
  /* Draw any unit type centred on (0,0) = its spot on the ground. Used by the battle and by the menus. */
  R.drawUnit = function (g, type, side, o) {
    if (!side) { g.save(); g.scale(1.2, 1.2); TA.T.draw(g, type, o); g.restore(); return; }
    g.save(); const k = SHAPE[type] ? 1.4 : ({ juggernaut: 1.1, colossus: 1.1, leviathan: 1.28, overlord: 1.42 })[type] || 1.3; g.scale(-k, k);
    if (SHAPE[type]) drawTank(g, type, side, o); else drawOther(g, type, o);
    g.restore();
  };
  /* A small picture of a unit for menus. For your own tanks pass the garage record and its look. */
  R.icon = function (canvas, type, side, rec, look) {
    const dpr = Math.min(2, devicePixelRatio || 1), w = canvas.clientWidth || 96, h = canvas.clientHeight || 60;
    canvas.width = w * dpr; canvas.height = h * dpr; const g = canvas.getContext('2d');
    const big = side && D.ENEMIES[type].boss, k = (side ? Math.min(w / (big ? 190 : 100), h / (big ? 104 : 58)) : Math.min(w / 106, h / 58)) * dpr;
    g.setTransform(k, 0, 0, k, canvas.width / 2, canvas.height * (side && D.ENEMIES[type].fly ? .5 : .88));
    const st = side ? {} : D.stats(type, rec || {});
    R.drawUnit(g, type, side, Object.assign({ ang: side ? 18 : 22, era: side ? eEra(type) : st.era, a: st.a || 0, b: st.b || 0, shots: side || D.TANKS[type].sig.m.shots ? 1 : st.shots }, look || {}));
  };
  /* The garage showcase: one tank, large, on the workshop floor. */
  R.showcase = function (canvas, type, rec, look) {
    const dpr = Math.min(2, devicePixelRatio || 1), w = canvas.clientWidth || 320, h = canvas.clientHeight || 150;
    canvas.width = w * dpr; canvas.height = h * dpr; const g = canvas.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#2a2218'); bg.addColorStop(.74, '#3a2f20'); bg.addColorStop(.75, '#4a3c28'); bg.addColorStop(1, '#2a2116'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 1; for (let x = -h; x < w; x += 26) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + h * .25 * 1.6, h * .75); g.stroke(); }
    g.fillStyle = 'rgba(0,0,0,.2)'; for (let x = 14; x < w; x += 62) g.fillRect(x, 0, 5, h * .75);           // wall posts
    const q = g.createRadialGradient(w / 2, h * .2, 4, w / 2, h * .6, w * .6); q.addColorStop(0, 'rgba(255,220,150,.34)'); q.addColorStop(1, 'rgba(255,220,150,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h);
    const st = D.stats(type, rec), k = Math.min(w / 124, h / 62);
    g.translate(w / 2, h * .86); g.scale(k, k);
    R.drawUnit(g, type, 0, Object.assign({ ang: 16, a: st.a, b: st.b, shots: D.TANKS[type].sig.m.shots ? 1 : st.shots }, look || {}));
  };

  /* ---------- the frame ---------- */
  let wxp = [];
  R.draw = function (g, B, ui, dt, time) {
    if (!pal || B !== lastB) R.setBattle(B);
    if ((B.dirty || 0) !== terDirty) bakeTerrain(B);
    cam.x += (cam.tx - cam.x) * Math.min(1, dt * 5); cam.z += (cam.tz - cam.z) * Math.min(1, dt * 5); R.clamp();
    cam.shake = Math.max(0, cam.shake - dt * 30);
    const shx = (Math.random() - .5) * cam.shake, shy = (Math.random() - .5) * cam.shake, z = cam.z;
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    const sky = g.createLinearGradient(0, 0, 0, gyPix + 30); sky.addColorStop(0, pal.sky[0]); sky.addColorStop(.62, pal.sky[1]); sky.addColorStop(1, pal.sky[2]);
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    if (pal.stars) { g.fillStyle = 'rgba(255,255,255,.7)'; for (let i = 0; i < 60; i++) { const x = (i * 7919 % 997) / 997 * W, y = (i * 104729 % 991) / 991 * gyPix * .8; g.globalAlpha = .3 + .5 * Math.abs(Math.sin(time * .6 + i)); g.fillRect(x, y, 1.4, 1.4); } g.globalAlpha = 1; }
    if (pal.sun[3]) { const sx = W * pal.sun[0] - (cam.x - 700) * z * .06, sy = gyPix * pal.sun[1], q = g.createRadialGradient(sx, sy, 0, sx, sy, pal.sun[3] * 3); q.addColorStop(0, pal.sun[2]); q.addColorStop(.12, pal.sun[2]); q.addColorStop(.16, 'rgba(255,230,180,.35)'); q.addColorStop(1, 'rgba(255,230,180,0)'); g.fillStyle = q; g.fillRect(sx - pal.sun[3] * 3, sy - pal.sun[3] * 3, pal.sun[3] * 6, pal.sun[3] * 6); }
    g.globalAlpha = .5;                                     // drifting streaks of cloud
    for (let i = 0; i < 7; i++) { const cw = 160 + i * 37 % 140, x = ((i * 263 + time * (3 + i % 3) + B.wind * time * .05) % (W + cw * 2) + W + cw * 2) % (W + cw * 2) - cw, y = gyPix * (.12 + (i * 37 % 50) / 100); const q = g.createLinearGradient(x, 0, x + cw, 0); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(.5, mix(pal.sky[2], '#ffffff', .25).replace('rgb', 'rgba').replace(')', ',.5)')); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.beginPath(); g.ellipse(x + cw / 2, y, cw / 2, 5 + i % 4 * 2, 0, 0, 7); g.fill(); }
    g.globalAlpha = 1;
    for (const [img, p] of [[far, .3], [mid, .6]]) {
      const zl = fitZ * (1 - p) + z * p, lw = D.WW * zl, lh = 420 * zl, x = W / 2 - lw / 2 - (cam.x - D.WW / 2) * z * p;
      g.drawImage(img, x, gyPix + 26 * zl - lh + shy * p, lw, lh);
      g.fillStyle = p < .5 ? mix(pal.far, pal.sky[2], .45) : mix(pal.mid, pal.sky[2], .45); g.fillRect(0, gyPix + 26 * zl - 1, W, H);
    }
    g.fillStyle = pal.g2; g.fillRect(0, R.sy(TY0 + TH) - 2, W, H);
    g.drawImage(ter, R.sx(0) + shx, R.sy(TY0) + shy, D.WW * z, TH * z);

    /* world space from here */
    g.setTransform(DPR * z, 0, 0, DPR * z, DPR * (W / 2 - cam.x * z + shx), DPR * (gyPix - D.GROUND * z + shy));
    const by = S.gy(B, 44);                                  // the command post
    g.fillStyle = '#3c3a30'; rrect(g, 14, by - 22, 54, 24, 5); g.fill(); g.fillStyle = '#56523f'; rrect(g, 14, by - 22, 54, 9, 5); g.fill(); g.fillStyle = '#16140f'; g.fillRect(40, by - 13, 20, 4);
    g.fillStyle = '#8a7a52'; for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(22 + i * 11, by - 1, 6.5, 3.4, 0, 0, 7); g.fill(); }
    g.strokeStyle = '#2a2620'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(26, by - 22); g.lineTo(26, by - 60); g.stroke();
    g.fillStyle = B.line > B.lineMax * .3 ? '#c9a24a' : '#b5402f'; g.beginPath(); const fw = Math.sin(time * 3) * 2; g.moveTo(26, by - 60); g.quadraticCurveTo(36, by - 62 + fw, 46, by - 57 - fw); g.lineTo(46, by - 47 - fw); g.quadraticCurveTo(36, by - 52 + fw, 26, by - 48); g.fill();
    for (const [i, sl] of B.slots.entries()) {              // emplacements
      const y = S.gy(B, sl.x), on = ui.deploy && !sl.u;
      g.fillStyle = on ? 'rgba(255,220,130,' + (.5 + .3 * Math.sin(time * 6)) + ')' : '#7a6c4a';
      for (const dx of [-24, -17, 17, 24]) { g.beginPath(); g.ellipse(sl.x + dx, y - 1.5, 5, 3, 0, 0, 7); g.fill(); }
      if (on) { g.strokeStyle = 'rgba(255,220,130,.9)'; g.lineWidth = 1.6; g.setLineDash([4, 4]); g.beginPath(); g.arc(sl.x, y - 12, 22 + Math.sin(time * 6) * 2, 0, 7); g.stroke(); g.setLineDash([]); }
    }
    for (const t of B.traps || []) {
      const ty = S.gy(B, t.x);
      if (t.k === 'mine') { g.fillStyle = '#2a2a24'; g.beginPath(); g.ellipse(t.x, ty - 1.4, 6, 2.6, 0, 0, 7); g.fill(); g.fillStyle = Math.sin(time * 5) > 0 ? '#e0503a' : '#6a2a20'; g.beginPath(); g.arc(t.x, ty - 3.4, 1.5, 0, 7); g.fill(); }
      else { g.strokeStyle = '#4a4034'; g.lineWidth = 1.6; for (const dx of [-12, 0, 12]) { g.beginPath(); g.moveTo(t.x + dx - 3, ty); g.lineTo(t.x + dx + 3, ty - 14); g.moveTo(t.x + dx + 3, ty); g.lineTo(t.x + dx - 3, ty - 14); g.stroke(); } g.strokeStyle = t.n > 1 ? '#b8b0a0' : '#7a7468'; g.lineWidth = .9; g.beginPath(); for (let i = 0; i <= 24; i++) { const xx = t.x - 15 + i * 1.25, yy = ty - 8 + Math.sin(i * 1.3) * 4; i ? g.lineTo(xx, yy) : g.moveTo(xx, yy); } g.stroke(); }
    }
    for (const z of B.zones || []) {
      const zy = S.gy(B, z.x);
      if (z.k === 'fire') { if (Math.random() < dt * 40) P({ k: 'fire', x: z.x + rr(-z.r, z.r) * .8, y: S.gy(B, z.x) - 3, vx: rr(-6, 6), vy: rr(-50, -20), l: rr(.3, .7), m: .7, s: rr(7, 13) }); g.fillStyle = 'rgba(255,110,30,.16)'; g.beginPath(); g.ellipse(z.x, zy - 4, z.r, 12, 0, 0, 7); g.fill(); }
      else { g.fillStyle = 'rgba(200,204,200,.5)'; for (let i = 0; i < 9; i++) { const a = i * .7 + time * .15; g.beginPath(); g.arc(z.x + Math.cos(a * 1.7 + i) * z.r * .6, zy - 26 - Math.sin(a + i * 2) * 16 - (i % 3) * 12, 26 + (i % 3) * 7, 0, 7); g.fill(); } }
    }
    for (const w of B.wrecks) { g.save(); g.translate(w.x, S.gy(B, w.x)); g.rotate(w.side ? -.06 : .05); g.globalAlpha = .9; R.drawUnit(g, w.type, w.side, { wreck: 1, era: w.side ? eEra(w.type) : 1 }); g.restore(); if (Math.random() < dt * 1.6) P({ k: 'smoke', x: w.x + rr(-6, 6), y: S.gy(B, w.x) - 14, vx: rr(-4, 4), vy: rr(-30, -14), l: rr(1, 2.2), m: 2.2, s: rr(4, 7) }); }
    g.globalAlpha = 1;
    const moving = B.phase === 'enemy' && B.ep && B.ep.s === 'move';
    for (const u of B.units) {
      const a = anim[u.id] || (anim[u.id] = {}), y = u.fly ? u.y + Math.sin(time * 1.6 + u.id) * 3 : S.gy(B, u.x);
      if (a.kick) a.kick = Math.max(0, a.kick - dt * 5); if (a.flash) a.flash = Math.max(0, a.flash - dt * 4);
      let ang = u.side ? (a.ang != null ? a.ang : 16) : (ui.sel === u.id && ui.aim ? ui.aim.ang : u.ang);
      if (a.in) { a.in = Math.max(0, a.in - dt * 1.3); a.tr = (a.tr || 0) + dt * 46; if (Math.random() < dt * 20) P({ k: 'smoke', x: u.x - 20 - a.in * 60, y: y - 2, vx: rr(-16, -4), vy: rr(-10, -2), l: rr(.4, .8), m: .8, s: rr(3, 6), dust: 1 }); }
      if (u.side && moving && !u.fly) a.tr = (a.tr || 0) + dt * 46;
      g.save(); g.translate(u.x - (a.in ? a.in * a.in * 70 : 0), y + ((moving && u.side || a.in) && !u.fly ? Math.sin(time * 40 + u.id) * .6 : 0));
      if (!u.fly) { const sl = (S.gy(B, u.x + 10) - S.gy(B, u.x - 10)) / 20; g.rotate(Math.atan(sl) * .8); }
      const st = u.side ? null : B.load[u.type];
      R.drawUnit(g, u.type, u.side, Object.assign({ ang, kick: a.kick, tr: a.tr, t: time, hpf: u.hp / u.hpMax, era: st ? st.era : eEra(u.type), a: st ? st.a : 0, b: st ? st.b : 0, shots: st ? (D.TANKS[u.type].sig.m.shots ? 1 : st.shots) : 1 }, st && B.looks ? B.looks[u.type] : null));
      if (u.shield > 0) { g.fillStyle = '#9a8a5e'; g.strokeStyle = '#4a4028'; g.lineWidth = .8; for (const [bx, by2] of [[30, -3], [38, -3], [34, -9], [46, -3], [42, -9]]) { g.beginPath(); g.ellipse(bx, by2, 5, 3.2, 0, 0, 7); g.fill(); g.stroke(); } }
      if (u.brace) { g.strokeStyle = 'rgba(160,220,255,.8)'; g.lineWidth = 1.6; g.beginPath(); g.arc(0, -16, 40, -2.6, -.5); g.stroke(); }
      if (u.burn && Math.random() < dt * 20) P({ k: 'fire', x: u.x + rr(-8, 8), y: y - 10, vx: rr(-6, 6), vy: rr(-40, -16), l: rr(.3, .6), m: .6, s: rr(6, 10) });
      if (a.flash) { g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(255,230,180,' + a.flash * .5 + ')'; g.beginPath(); g.arc(0, -u.r * .6, u.r * 1.1, 0, 7); g.fill(); g.globalCompositeOperation = 'source-over'; }
      g.restore();
      if (moving && !u.fly && Math.random() < dt * 14) P({ k: 'smoke', x: u.x + u.r, y: y - 2, vx: rr(4, 20), vy: rr(-12, -2), l: rr(.4, .9), m: .9, s: rr(3, 6), dust: 1 });
      if (u.hp < u.hpMax * .4 && Math.random() < dt * 5) P({ k: 'smoke', x: u.x + rr(-5, 5), y: y - u.r, vx: rr(-4, 4), vy: rr(-30, -14), l: rr(.6, 1.4), m: 1.4, s: rr(3, 6) });
    }
    for (const sh of B.shells) {                            // shells and their smoke trails
      if (!sh._t) sh._t = []; sh._t.push(sh.x, sh.y); if (sh._t.length > 26) sh._t.splice(0, 2);
      if (sh.side === 0 && !sh.kid) { const L = R.last[sh.from] || (R.last[sh.from] = { n: B.st.shots, p: [] }); if (L.n !== B.st.shots) { L.n = B.st.shots; L.p = []; } if (L.p.length < 900 && !sh._skip) L.p.push(sh.x, sh.y); }
      g.strokeStyle = sh.side ? 'rgba(255,170,140,.5)' : 'rgba(255,240,200,.55)'; g.lineWidth = 1.6; g.beginPath(); for (let i = 0; i < sh._t.length; i += 2) i ? g.lineTo(sh._t[i], sh._t[i + 1]) : g.moveTo(sh._t[0], sh._t[1]); g.stroke();
      g.fillStyle = sh.side ? '#ffb090' : '#fff6d8'; g.beginPath(); g.arc(sh.x, sh.y, sh.blast > 40 ? 3.4 : 2.4, 0, 7); g.fill();
      g.globalCompositeOperation = 'lighter'; g.fillStyle = sh.side ? 'rgba(255,90,40,.35)' : 'rgba(255,200,90,.35)'; g.beginPath(); g.arc(sh.x, sh.y, 7, 0, 7); g.fill(); g.globalCompositeOperation = 'source-over';
    }
    stepFx(dt, B);
    for (const p of fx) {
      const k = Math.max(0, p.l / p.m);
      if (p.k === 'smoke') { g.fillStyle = p.dust ? `rgba(150,130,100,${k * .3})` : `rgba(40,36,32,${k * .42})`; g.beginPath(); g.arc(p.x, p.y, p.s, 0, 7); g.fill(); }
      else if (p.k === 'dirt') { g.fillStyle = pal.soil; g.fillRect(p.x, p.y, p.s, p.s); }
      else if (p.k === 'plane') { g.save(); g.translate(p.x, p.y); g.fillStyle = '#3c4438'; g.beginPath(); g.moveTo(26, 0); g.quadraticCurveTo(8, -6, -20, -3); g.lineTo(-28, -12); g.lineTo(-24, 0); g.quadraticCurveTo(0, 6, 26, 0); g.fill(); g.fillRect(-4, -1, 14, 10); g.restore(); }
      else if (p.k === 'spark') { g.fillStyle = p.c; g.globalAlpha = k; g.fillRect(p.x, p.y, p.s, p.s); g.globalAlpha = 1; }
    }
    g.globalCompositeOperation = 'lighter';
    for (const p of fx) {
      const k = Math.max(0, p.l / p.m);
      if (p.k === 'fire') { const q = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.s * (.4 + k)); q.addColorStop(0, `rgba(255,230,150,${k})`); q.addColorStop(.5, `rgba(255,120,30,${k * .6})`); q.addColorStop(1, 'rgba(120,20,0,0)'); g.fillStyle = q; g.fillRect(p.x - p.s * 1.5, p.y - p.s * 1.5, p.s * 3, p.s * 3); }
      else if (p.k === 'flash') { const q = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.s); q.addColorStop(0, `rgba(255,250,220,${k})`); q.addColorStop(1, 'rgba(255,200,100,0)'); g.fillStyle = q; g.fillRect(p.x - p.s, p.y - p.s, p.s * 2, p.s * 2); }
      else if (p.k === 'ring') { g.strokeStyle = `rgba(255,230,190,${k * .5})`; g.lineWidth = 2; g.beginPath(); g.arc(p.x, p.y, p.s * (1.2 - k), 0, 7); g.stroke(); }
    }
    g.globalCompositeOperation = 'source-over';

    if (ui.pick && ui.pickX != null) { const px = ui.pickX, py = S.gy(B, Math.max(0, Math.min(D.WW, px))); g.strokeStyle = 'rgba(255,120,90,.9)'; g.lineWidth = 2 / Math.max(.6, z); g.beginPath(); g.arc(px, py, 30, 0, 7); g.moveTo(px - 44, py); g.lineTo(px + 44, py); g.moveTo(px, py - 44); g.lineTo(px, py + 44); g.stroke(); }
    /* aiming aids for the selected tank */
    const su = ui.sel && S.unit(B, ui.sel);
    if (su && B.phase === 'player') {
      const y = S.uy(B, su);
      g.strokeStyle = 'rgba(255,220,130,.9)'; g.lineWidth = 1.4 / Math.max(.6, z); g.setLineDash([5, 4]); g.lineDashOffset = -time * 10; g.beginPath(); g.ellipse(su.x, S.gy(B, su.x) - 1, 42, 8, 0, 0, 7); g.stroke(); g.setLineDash([]);
      const L = R.last[su.id];
      if (L && L.p.length > 4 && !su.fired) { g.fillStyle = 'rgba(255,255,255,.22)'; for (let i = 0; i < L.p.length; i += 12) { g.beginPath(); g.arc(L.p[i], L.p[i + 1], 1.3 / Math.max(.6, z), 0, 7); g.fill(); } }
      if (!su.fired && ui.aim) {
        const pv = S.preview(B, su, ui.aim.ang, ui.aim.pow), pts = pv.pts, zz = Math.max(.6, z);
        for (let i = 0; i < pts.length; i += 2) { const k = pv.land ? .6 : 1 - i / pts.length; g.fillStyle = `rgba(255,236,170,${.35 + k * .6})`; g.beginPath(); g.arc(pts[i], pts[i + 1], (1.8 + k * 1.5) / zz, 0, 7); g.fill(); }
        if (pv.land) {                                         // Easy: mark where the shell will come down
          const [lx, ly] = pv.land, r = (9 + Math.sin(time * 5) * 1.5) / zz; g.strokeStyle = 'rgba(255,236,170,.95)'; g.lineWidth = 2 / zz;
          g.beginPath(); g.arc(lx, ly, r, 0, 7); g.moveTo(lx - r * 1.5, ly); g.lineTo(lx + r * 1.5, ly); g.moveTo(lx, ly - r * 1.5); g.lineTo(lx, ly + r * 1.5); g.stroke();
        }
        if (ui.drag) {                                        // the pull-back band
          const a = ui.aim.ang * Math.PI / 180, d = ui.aim.pow * .55;
          g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 2 / Math.max(.6, z); g.beginPath(); g.moveTo(su.x, y); g.lineTo(su.x - Math.cos(a) * d, y + Math.sin(a) * d); g.stroke();
          g.fillStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.arc(su.x - Math.cos(a) * d, y + Math.sin(a) * d, 4 / Math.max(.6, z), 0, 7); g.fill();
        }
      }
    }
    for (const p of fx) if (p.k === 'text') { const k = Math.min(1, p.l / p.m * 2.5); g.font = `${p.big ? 900 : 700} ${(p.big ? 22 : 14) / Math.max(.55, z)}px Cinzel, Georgia, serif`; g.textAlign = 'center'; g.fillStyle = 'rgba(0,0,0,' + k * .7 + ')'; g.fillText(p.t, p.x + 1 / z, p.y + 1 / z); g.globalAlpha = k; g.fillStyle = p.c; g.fillText(p.t, p.x, p.y); g.globalAlpha = 1; }

    /* screen space: health bars, markers, weather, grading */
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    for (const u of B.units) {
      const E = u.side ? D.ENEMIES[u.type] : null; if (E && E.boss) continue;
      const x = R.sx(u.x), y = R.sy(S.uy(B, u) - (u.side ? u.r + (u.fly ? 4 : 9) : 38)), w = Math.max(18, u.r * 1.6 * z), k = Math.max(0, u.hp / u.hpMax);
      if (x < -30 || x > W + 30) continue;
      g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(x - w / 2 - 1, y - 1, w + 2, 5); g.fillStyle = u.side ? '#c8503a' : (k > .5 ? '#8fc45a' : k > .25 ? '#e0b040' : '#e06040'); g.fillRect(x - w / 2, y, w * k, 3);
      if (!u.side && B.phase === 'player' && !u.fired) { g.fillStyle = '#ffe6a8'; g.beginPath(); g.moveTo(x - 4, y - 9); g.lineTo(x + 4, y - 9); g.lineTo(x, y - 4); g.fill(); }
    }
    for (const sh of B.shells) if (R.sy(sh.y) < 0) { const x = Math.max(12, Math.min(W - 12, R.sx(sh.x))); g.fillStyle = 'rgba(255,240,200,.9)'; g.beginPath(); g.moveTo(x, ui.top + 4); g.lineTo(x - 6, ui.top + 14); g.lineTo(x + 6, ui.top + 14); g.fill(); }
    const right = B.units.filter(u => u.side && R.sx(u.x) > W + 10).length;      // enemies beyond the edge of the view
    if (right) { g.fillStyle = 'rgba(181,64,47,.9)'; rrect(g, W - 46, gyPix - 60, 40, 24, 8); g.fill(); g.fillStyle = '#fff'; g.font = '700 13px Cinzel, Georgia, serif'; g.textAlign = 'center'; g.fillText(right + ' ▸', W - 26, gyPix - 43); }
    if (pal.wx) {
      if (wxp.length < 70) wxp.push({ x: Math.random(), y: Math.random(), v: .4 + Math.random() * .6 });
      g.strokeStyle = pal.wx === 'rain' ? 'rgba(200,210,230,.28)' : 'rgba(255,255,255,.7)'; g.fillStyle = pal.wx === 'ember' ? 'rgba(255,140,60,.8)' : 'rgba(255,255,255,.75)'; g.lineWidth = 1;
      for (const p of wxp) {
        const dir = pal.wx === 'ember' ? -1 : 1, sp = pal.wx === 'rain' ? 1.6 : .14; p.y += dir * p.v * sp * dt; p.x += (B.wind * .004 + (pal.wx === 'rain' ? 0 : Math.sin(time + p.v * 9) * .02)) * dt;
        if (p.y > 1) p.y = 0; if (p.y < 0) p.y = 1; if (p.x > 1) p.x = 0; if (p.x < 0) p.x = 1;
        const x = p.x * W, y = p.y * H;
        if (pal.wx === 'rain') { g.beginPath(); g.moveTo(x, y); g.lineTo(x + B.wind * .1, y + 12); g.stroke(); } else g.fillRect(x, y, 1.8, 1.8);
      }
    }
    g.fillStyle = pal.grade; g.fillRect(0, 0, W, H);
    if (!vign) { vign = cvs(Math.ceil(W / 4), Math.ceil(H / 4)); const vg = vign.getContext('2d'), q = vg.createRadialGradient(vign.width / 2, vign.height / 2, Math.min(vign.width, vign.height) * .35, vign.width / 2, vign.height / 2, Math.max(vign.width, vign.height) * .75); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(1, 'rgba(0,0,0,.5)'); vg.fillStyle = q; vg.fillRect(0, 0, vign.width, vign.height); }
    g.drawImage(vign, 0, 0, W, H);
    if (W / z < D.WW * .96 && !B.done && ui.top > 0) {                                  // strip map of the whole field
      const mw = Math.min(W - 150, 300), mx = (W - mw) / 2, my = ui.top + 30;
      g.fillStyle = 'rgba(0,0,0,.45)'; rrect(g, mx - 4, my - 4, mw + 8, 12, 5); g.fill();
      g.fillStyle = 'rgba(255,255,255,.16)'; const vw = W / z / D.WW * mw; g.fillRect(mx + (cam.x - W / 2 / z) / D.WW * mw, my - 2, vw, 8);
      for (const u of B.units) { const E = u.side ? D.ENEMIES[u.type] : null; g.fillStyle = u.side ? '#e0604a' : '#e6c46a'; const s = E && E.boss ? 6 : 3; g.fillRect(mx + Math.max(0, Math.min(1, u.x / D.WW)) * mw - s / 2, my + 2 - s / 2, s, s); }
    }
    const boss = B.units.find(u => u.side && D.ENEMIES[u.type].boss);
    if (boss && ui.top > 0) { const bw = Math.min(W - 120, 320), bx = (W - bw) / 2, byy = ui.top + 50; g.fillStyle = 'rgba(0,0,0,.6)'; rrect(g, bx - 3, byy - 3, bw + 6, 14, 6); g.fill(); g.fillStyle = '#b5402f'; rrect(g, bx, byy, Math.max(6, bw * boss.hp / boss.hpMax), 8, 4); g.fill(); g.fillStyle = '#f0e0c0'; g.font = '700 12px Cinzel, Georgia, serif'; g.textAlign = 'center'; g.fillText(D.ENEMIES[boss.type].name, W / 2, byy + 24); }
  };
  R.minimapHit = function (sx, sy, top) { const mw = Math.min(W - 150, 300), mx = (W - mw) / 2, my = top + 30; if (W / cam.z >= D.WW * .96 || sy < my - 10 || sy > my + 16 || sx < mx - 6 || sx > mx + mw + 6) return null; return (sx - mx) / mw * D.WW; };
})();
