'use strict';
/* ============ Nibble Nook · world ============
   The shared island: terrain, water (sea, pier, river, mouth, pond, clifftop river, waterfall),
   trees, flowers, buildings, sky, sun/moon, clouds, stars, weather and seasons.
   Exposes window.NNWorld. GameCube-era low-poly look: painted canvas textures + smooth shading. */
(function(){
  const V3 = THREE.Vector3;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const sstep = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const lerp = (a, b, t) => a + (b - a) * t;
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  /* ---------------- painted textures ---------------- */
  function canvasTex(size, paint, rep) {
    const c = document.createElement('canvas'); c.width = c.height = size; paint(c.getContext('2d'), size);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (rep) t.repeat.set(rep, rep);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  function speck(g, n, cols, rmin, rmax, s) {
    for (let i = 0; i < n; i++) { g.fillStyle = cols[i % cols.length]; g.globalAlpha = .25 + rnd() * .5; g.beginPath();
      g.ellipse(rnd() * s, rnd() * s, rmin + rnd() * (rmax - rmin), rmin + rnd() * (rmax - rmin) * .6, rnd() * 3, 0, 7); g.fill(); }
    g.globalAlpha = 1;
  }
  const TX = {};
  function makeTextures() {
    TX.grass = canvasTex(256, (g, s) => { g.fillStyle = '#86b84e'; g.fillRect(0, 0, s, s); speck(g, 520, ['#9ccd60', '#6e9f3e', '#addb72', '#628f38'], 2, 7, s);
      g.strokeStyle = 'rgba(60,100,30,.35)'; for (let i = 0; i < 320; i++) { const x = rnd() * s, y = rnd() * s; g.beginPath(); g.moveTo(x, y); g.lineTo(x + rnd() * 3 - 1.5, y - 4 - rnd() * 5); g.stroke(); } });
    TX.sand = canvasTex(256, (g, s) => { g.fillStyle = '#e8d29c'; g.fillRect(0, 0, s, s); speck(g, 760, ['#d8bd82', '#f4e3b2', '#cdb07a', '#fff4d0'], 1, 3, s); });
    TX.rock = canvasTex(256, (g, s) => { g.fillStyle = '#9b8f7d'; g.fillRect(0, 0, s, s); speck(g, 300, ['#b5aa96', '#7d7262', '#a89c88', '#8a7f6e'], 4, 14, s);
      g.strokeStyle = 'rgba(70,60,50,.35)'; g.lineWidth = 2; for (let i = 0; i < 26; i++) { const y = rnd() * s; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(s / 3, y + rnd() * 10 - 5, s * 2 / 3, y + rnd() * 10 - 5, s, y + rnd() * 6 - 3); g.stroke(); } });
    TX.snow = canvasTex(128, (g, s) => { g.fillStyle = '#eef3f6'; g.fillRect(0, 0, s, s); speck(g, 200, ['#ffffff', '#dfe8ef', '#e8f0f6'], 2, 6, s); });
    TX.wood = canvasTex(128, (g, s) => { g.fillStyle = '#a8784a'; g.fillRect(0, 0, s, s); for (let y = 0; y < s; y += 32) { g.fillStyle = '#7a5030'; g.fillRect(0, y, s, 2);
      for (let i = 0; i < 14; i++) { g.strokeStyle = `rgba(90,55,30,${.2 + rnd() * .3})`; g.beginPath(); const yy = y + 4 + rnd() * 26; g.moveTo(0, yy); g.bezierCurveTo(s / 3, yy + rnd() * 4 - 2, s * 2 / 3, yy + rnd() * 4 - 2, s, yy); g.stroke(); } } });
    TX.bark = canvasTex(64, (g, s) => { g.fillStyle = '#7a5434'; g.fillRect(0, 0, s, s); for (let i = 0; i < 20; i++) { g.fillStyle = `rgba(50,30,15,${.3 + rnd() * .3})`; g.fillRect(rnd() * s, 0, 1 + rnd() * 2, s); } });
    TX.leaf = canvasTex(128, (g, s) => { g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, s, s); speck(g, 280, ['#f4f4f4', '#c4c4c4', '#d4d4d4', '#b4b4b4'], 2, 6, s); });
    TX.plank = canvasTex(128, (g, s) => { g.fillStyle = '#f4ead8'; g.fillRect(0, 0, s, s); for (let y = 0; y < s; y += 32) { g.fillStyle = 'rgba(90,60,30,.5)'; g.fillRect(0, y, s, 2); for (let i = 0; i < 26; i++) { g.strokeStyle = 'rgba(120,85,50,' + (.08 + rnd() * .14) + ')'; const yy = y + 4 + rnd() * 26; g.beginPath(); g.moveTo(rnd() * s, yy); g.lineTo(rnd() * s, yy + rnd() * 2); g.stroke(); } g.fillStyle = 'rgba(90,60,30,.35)'; g.fillRect((y * 7) % s, y, 2, 32); } });
    TX.shingle = canvasTex(128, (g, s) => { g.fillStyle = '#e6e0d8'; g.fillRect(0, 0, s, s); for (let y = 0; y < s; y += 16) for (let x = ((y / 16) % 2) * 12; x < s + 12; x += 24) { g.fillStyle = ['#ffffff', '#d2ccc4', '#f2ece4'][(x + y) % 3]; g.beginPath(); g.ellipse(x, y + 12, 12, 9, 0, 0, Math.PI); g.fill(); g.strokeStyle = 'rgba(60,40,30,.25)'; g.stroke(); } });
    TX.straw = canvasTex(128, (g, s) => { g.fillStyle = '#d6b25e'; g.fillRect(0, 0, s, s); for (let i = 0; i < 260; i++) { g.strokeStyle = ['#b8913f', '#e8c979', '#a37e34'][i % 3]; g.globalAlpha = .6; const x = rnd() * s; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + rnd() * 6 - 3, s); g.stroke(); } g.globalAlpha = 1; });
    TX.stone = canvasTex(128, (g, s) => { g.fillStyle = '#d9cfbd'; g.fillRect(0, 0, s, s); g.strokeStyle = 'rgba(120,105,85,.6)'; g.lineWidth = 2;
      for (let y = 0; y < s; y += 21) { g.beginPath(); g.moveTo(0, y); g.lineTo(s, y); g.stroke(); for (let x = (y / 21 % 2) * 21; x < s; x += 42) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 21); g.stroke(); } }
      speck(g, 160, ['#e8dfcf', '#c4b8a2'], 2, 6, s); });
    TX.roof = canvasTex(128, (g, s) => { g.fillStyle = '#a44c3c'; g.fillRect(0, 0, s, s); for (let y = 0; y < s; y += 16) for (let x = ((y / 16) % 2) * 12; x < s + 12; x += 24) { g.fillStyle = ['#b65a48', '#9a4232', '#c06450'][(x + y) % 3]; g.beginPath(); g.ellipse(x, y + 12, 12, 9, 0, 0, Math.PI); g.fill(); } });
    TX.water = canvasTex(256, (g, s) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s); g.strokeStyle = 'rgba(150,200,215,.55)'; g.lineWidth = 2;
      for (let i = 0; i < 70; i++) { const x = rnd() * s, y = rnd() * s, l = 8 + rnd() * 22; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y - 3, x + l, y); g.stroke(); } });
    TX.fall = canvasTex(64, (g, s) => { g.fillStyle = '#d8f2f8'; g.fillRect(0, 0, s, s); for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(255,255,255,${.4 + rnd() * .5})`; g.fillRect(rnd() * s, rnd() * s, 2, 8 + rnd() * 18); } });
    TX.glow = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 2, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,250,225,1)'); gr.addColorStop(.25, 'rgba(255,220,150,.7)'); gr.addColorStop(1, 'rgba(255,190,110,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
    TX.cloud = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d');
      for (let i = 0; i < 16; i++) { const x = 50 + rnd() * 156, y = 50 + rnd() * 40, r = 22 + rnd() * 30; const gr = g.createRadialGradient(x, y, 2, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
      return new THREE.CanvasTexture(c); })();
    TX.tuft = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
      for (let i = 0; i < 14; i++) { g.strokeStyle = ['#d8d8d8', '#ffffff', '#b8b8b8'][i % 3]; g.lineWidth = 5; g.beginPath(); const x = 12 + rnd() * 40; g.moveTo(x, 64); g.quadraticCurveTo(x + rnd() * 10 - 5, 40, x + rnd() * 16 - 8, 10 + rnd() * 20); g.stroke(); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t; })();
    TX.dot = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'); const gr = g.createRadialGradient(16, 16, 1, 16, 16, 16);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); })();
  }

  /* ---------------- island layout (the numbers live in worlddata.js) ----------------
     The outline is a formula (rawSd). At load it is baked into two grids over BOUNDS at half-unit steps: a true distance to
     the shore (islandInland; other code relies on it being a real distance) and the finished ground height (H). Everything
     that asks about the ground afterwards is a cheap grid lookup. */
  const D = window.NN_WORLDDATA, LAWN = D.LAWN, UP = D.UP, TOP = D.TOP, BOUNDS = D.BOUNDS, SPOTS = D.SPOTS;
  const cliffZ = x => D.CLIFF[0] + D.CLIFF[1] * Math.sin(x * D.CLIFF[2]) + D.CLIFF[3] * Math.sin(x * D.CLIFF[4] + 1);
  const RAMP = D.RAMP, CLOUD = D.CLOUD, POND = D.POND, LAKE = D.LAKE, PONDS = [POND, LAKE], POINT = D.POINT, CAVE = D.CAVE, OPEN = D.OPEN, REEF = D.REEF, HOT = D.HOT, FAR = D.FAR, RIVER = D.RIVER, AQ = D.AQ, MOUTH = D.MOUTH_Z;
  let F1 = -45.5, F2 = -87.5;                                   // z of the lower and upper waterfalls (found from the river in prepare())
  const FALLS = [], HEAD = RIVER[0][1] + 4;
  const riverW = z => z < HEAD ? 1.5 + (HEAD - z) * .55 : z < F2 ? 1.5 : z < F1 ? 2.3 : z > MOUTH ? 2.8 + (z - MOUTH) * .13 : 2.8;
  // river water level by z: Cloudtop, the upper fall, the clifftop, the lower fall, then gently down to sea level at the mouth
  function riverLevel(z) {
    if (z < F2 - .4) return TOP - .45;
    if (z < F2 + 1.2) return lerp(TOP - .45, UP - .45, sstep(F2 - .4, F2 + 1.2, z));
    if (z < F1 - .4) return UP - .45;
    if (z < F1 + 1.2) return lerp(UP - .45, LAWN - .28, sstep(F1 - .4, F1 + 1.2, z));
    return lerp(LAWN - .28, .02, sstep(F1 + 2, MOUTH + 10, z));
  }
  const RX0 = Math.min(...RIVER.map(p => p[0])) - 14, RX1 = Math.max(...RIVER.map(p => p[0])) + 14, RDFAR = [99, 0];
  function riverDist(x, z) {   // distance to river centreline (and the z of the closest point)
    if (x < RX0 || x > RX1) { RDFAR[1] = z; return RDFAR; }
    let best = 1e9, bz = z;
    for (let i = 0; i < RIVER.length - 1; i++) {
      const ax = RIVER[i][0], az = RIVER[i][1], vx = RIVER[i + 1][0] - ax, vz = RIVER[i + 1][1] - az;
      const t = clamp(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz), 0, 1), px = ax + vx * t, pz = az + vz * t;
      const d = Math.hypot(x - px, z - pz); if (d < best) { best = d; bz = pz; }
    }
    return [best, bz];
  }
  /* value noise (the same one the approved map sketch used) */
  function h2(i, j) { let n = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; }
  function vn(x, y) { const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy); return lerp(lerp(h2(i, j), h2(i + 1, j), u), lerp(h2(i, j + 1), h2(i + 1, j + 1), u), v); }
  function fbm(x, y) { return vn(x, y) * .5 + vn(x * 2.1 + 7, y * 2.1 + 3) * .3 + vn(x * 4.3 + 1, y * 4.3 + 9) * .2; }
  function rawSd(x, z) {   // the outline: above 0 is land. Not a true distance (the grid below is).
    const C = D.COAST, K = C.K; let s = 0;
    for (const b of D.LAND) s += Math.exp((b[2] - Math.hypot(x - b[0], z - b[1])) / K);
    let v = s > 1e-200 ? K * Math.log(s) : -400;
    for (const b of D.BAYS) { const q = Math.hypot(x - b[0], z - b[1]) - b[2]; if (q < v + 14) v = -C.bayK * Math.log(Math.exp(-v / C.bayK) + Math.exp(-q / C.bayK)); }
    return v + (fbm(x * C.n1[0] + 11, z * C.n1[0] + 4) - .5) * C.n1[1] + (fbm(x * C.n2[0], z * C.n2[0]) - .5) * C.n2[1];
  }
  const GS = .5, GW = Math.round((BOUNDS.x1 - BOUNDS.x0) / GS) + 1, GH = Math.round((BOUNDS.z1 - BOUNDS.z0) / GS) + 1;
  const gI = new Float32Array(GW * GH), gHt = new Float32Array(GW * GH);
  function grid(g, x, z) {
    let fx = (x - BOUNDS.x0) / GS, fz = (z - BOUNDS.z0) / GS; fx = fx < 0 ? 0 : fx > GW - 1.001 ? GW - 1.001 : fx; fz = fz < 0 ? 0 : fz > GH - 1.001 ? GH - 1.001 : fz;
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * GW + i;
    return (g[k] * (1 - u) + g[k + 1] * u) * (1 - v) + (g[k + GW] * (1 - u) + g[k + GW + 1] * u) * v;
  }
  function islandInland(x, z) {   // distance inside the main island's shore (negative = out to sea)
    const ox = x < BOUNDS.x0 ? BOUNDS.x0 - x : x > BOUNDS.x1 ? x - BOUNDS.x1 : 0, oz = z < BOUNDS.z0 ? BOUNDS.z0 - z : z > BOUNDS.z1 ? z - BOUNDS.z1 : 0;
    return grid(gI, x, z) - (ox || oz ? Math.hypot(ox, oz) : 0);
  }
  function H(x, z) { return grid(gHt, x, z); }
  function slope(x, z) { const e = .35; return Math.hypot(H(x + e, z) - H(x - e, z), H(x, z + e) - H(x, z - e)) / (2 * e); }

  function makeLand() {
    const x0 = BOUNDS.x0, z0 = BOUNDS.z0, n = GW * GH, CS = 2, CW = Math.ceil((BOUNDS.x1 - x0) / CS) + 2, CHt = Math.ceil((BOUNDS.z1 - z0) / CS) + 2, co = new Float32Array(CW * CHt);
    for (let j = 0; j < CHt; j++) for (let i = 0; i < CW; i++) co[j * CW + i] = rawSd(x0 + i * CS, z0 + j * CS);
    // only cells near the shore need the exact formula; the rest are plainly land or plainly sea
    const raw = new Float32Array(n), land = new Uint8Array(n), exact = new Uint8Array(n), q = CS / GS;
    for (let j = 0; j < GH; j++) { const cj = Math.floor(j / q) * CW;
      for (let i = 0; i < GW; i++) { const ci = Math.floor(i / q), a = co[cj + ci], b = co[cj + ci + 1], c = co[cj + CW + ci], d = co[cj + CW + ci + 1], k = j * GW + i;
        if (a > 8 && b > 8 && c > 8 && d > 8) { land[k] = 1; raw[k] = 8; } else if (a < -8 && b < -8 && c < -8 && d < -8) raw[k] = -8;
        else { const v = rawSd(x0 + i * GS, z0 + j * GS); raw[k] = v; exact[k] = 1; land[k] = v > 0 ? 1 : 0; } } }
    // one island: drop loose specks of land, fill in any lagoon the sea cannot reach
    const stack = new Int32Array(n), flood = (start, want) => { const seen = new Uint8Array(n); let sp = 0; stack[sp++] = start; seen[start] = 1;
      while (sp) { const k = stack[--sp], i = k % GW; for (const o of [i > 0 ? -1 : 0, i < GW - 1 ? 1 : 0, -GW, GW]) { const m = k + o; if (o && m >= 0 && m < n && !seen[m] && land[m] === want) { seen[m] = 1; stack[sp++] = m; } } } return seen; };
    const main = flood(Math.round(-z0 / GS) * GW + Math.round(-x0 / GS), 1); for (let k = 0; k < n; k++) if (land[k] && !main[k]) { land[k] = 0; exact[k] = 0; }
    const sea = flood(0, 0); for (let k = 0; k < n; k++) if (!land[k] && !sea[k]) { land[k] = 1; exact[k] = 0; }
    // true distance to the shore: start from where the outline crosses between neighbours, then a chamfer sweep
    const d = new Float32Array(n).fill(1e6), cross = (k, m) => { if (land[k] === land[m]) return; let f = .5; if (exact[k] && exact[m] && (raw[k] > 0) !== (raw[m] > 0)) f = Math.abs(raw[k]) / (Math.abs(raw[k]) + Math.abs(raw[m]) + 1e-9);
      if (f * GS < d[k]) d[k] = f * GS; if ((1 - f) * GS < d[m]) d[m] = (1 - f) * GS; };
    for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) { const k = j * GW + i; if (i < GW - 1) cross(k, k + 1); if (j < GH - 1) cross(k, k + GW); }
    const A = GS, B = GS * 1.41421, C = GS * 2.23607, F = [[-1, 0, A], [-1, -1, B], [0, -1, A], [1, -1, B], [-2, -1, C], [-1, -2, C], [1, -2, C], [2, -1, C]];
    for (let pass = 0; pass < 2; pass++) { const sg = pass ? -1 : 1;
      for (let jj = 0; jj < GH; jj++) { const j = pass ? GH - 1 - jj : jj; for (let ii = 0; ii < GW; ii++) { const i = pass ? GW - 1 - ii : ii, k = j * GW + i; let v = d[k];
        for (const f of F) { const a = i + f[0] * sg, b = j + f[1] * sg; if (a < 0 || b < 0 || a >= GW || b >= GH) continue; const w = d[b * GW + a] + f[2]; if (w < v) v = w; } d[k] = v; } } }
    for (let k = 0; k < n; k++) gI[k] = land[k] ? d[k] : -d[k];
  }

  /* heights */
  const SANDS = D.STRANDS.concat(D.COVES.map(c => [c[0], c[1], c[2] * 1.15]));   // everywhere the beach is wide: the strands, and the pocket coves cut into the high coast
  function coveK(x, z) { let k = 1; for (const c of D.COVES) { const dx = x - c[0], dz = z - c[1], R = c[2] * 1.25; if (dx < R && dx > -R && dz < R && dz > -R) { const v = sstep(c[2] * .5, R, Math.hypot(dx, dz)); if (v < k) k = v; } } return k; }   // 0 in the heart of a cove, 1 away from them all
  const FLATS = [];   // [x, z, r]: places where the ground is kept level (buildings, squares, banks)
  function flatK(x, z) { let k = 1; for (const f of FLATS) { const dx = x - f[0], dz = z - f[1], R = f[2] + 10; if (dx < R && dx > -R && dz < R && dz > -R) { const v = sstep(f[2], R, Math.hypot(dx, dz)); if (v < k) k = v; } } return k; }
  function ringK(list, x, z, inner) { let k = 0; for (const s of list) { const d = Math.hypot(x - s[0], z - s[1]); if (d < s[2]) { const v = 1 - sstep(s[2] * inner, s[2], d); if (v > k) k = v; } } return k; }
  const PUDDLES = [];
  function rawH(x, z, inl) {
    let h;
    if (inl < 0) h = Math.max(-4, -.45 + inl * .35);
    else { const B = 9 + 5 * ringK(SANDS, x, z, .45);
      if (inl < B) h = lerp(-.45, .5, sstep(0, B * .36, inl)) + .07 * sstep(B * .36, B, inl);   /* up out of the water quickly, then a broad shelf of dry sand */
      else { h = .57 + (LAWN - .57) * sstep(B, B + 3, inl); const k = sstep(B + 3, B + 10, inl);
        if (k > 0) { const hl = Math.max(0, fbm(x * .021 + 3, z * .021 + 8) - .45);
          h += (.25 * Math.sin(x * .21) * Math.cos(z * .17) + (hl > 0 ? hl * 2.6 * flatK(x, z) * sstep(5, 14, riverDist(x, z)[0]) : 0)) * k;
          const mw = ringK(D.MARSH, x, z, .62); if (mw > 0) h = lerp(h, .62 + .05 * Math.sin(x * .9) * Math.cos(z * .8), mw * k); } } }
    if (inl > 1.5) {
      // the Highlands: an upper terrace across the north, dropping as cliffs to the lawn and to the sea
      const cz = cliffZ(x);
      if (z < cz + .6) { const up = sstep(cz + .55, cz - .55, z) * sstep(1.5, 4, inl) * coveK(x, z), hl = Math.max(0, fbm(x * .03 + 20, z * .03 + 5) - .43);
        h = lerp(h, UP + .3 * Math.sin(x * .3) * Math.sin(z * .25) + (hl > 0 ? hl * 3.2 * flatK(x, z) * sstep(cz - 4, cz - 14, z) * sstep(6, 14, inl) * sstep(5, 14, riverDist(x, z)[0]) : 0), up); }
      if (x > RAMP.x0 - 1 && x < RAMP.x1 + 1 && z > cz - .5 && z < cz + 7) {
        const side = sstep(RAMP.x0 - 1, RAMP.x0, x) * sstep(RAMP.x1 + 1, RAMP.x1, x), rh = lerp(UP, LAWN, clamp((z - cz) / 6.5, 0, 1));
        h = Math.max(h, lerp(h, rh, side)); }
      // Cloudtop: a second, round tier with its own ramp
      const cd = Math.hypot(x - CLOUD.x, z - CLOUD.z);
      if (cd < CLOUD.r + .6) h = lerp(h, TOP + .25 * Math.sin(x * .33) * Math.sin(z * .27), sstep(CLOUD.r + .55, CLOUD.r - .55, cd) * sstep(1.5, 4, inl));
      const R = CLOUD.ramp;
      if (x > R.x0 - 1 && x < R.x1 + 1) { const ez = CLOUD.z + Math.sqrt(Math.max(0, CLOUD.r * CLOUD.r - (x - CLOUD.x) * (x - CLOUD.x)));
        if (z > ez - .5 && z < ez + 7) { const side = sstep(R.x0 - 1, R.x0, x) * sstep(R.x1 + 1, R.x1, x), rh = lerp(TOP, UP, clamp((z - ez) / 6.5, 0, 1)); h = Math.max(h, lerp(h, rh, side)); } }
    }
    const qd = Math.hypot(x - POINT.x, z - POINT.z); if (qd < POINT.r + 3.2) h = Math.max(h, lerp(POINT.y, -3, sstep(POINT.r - 1.3, POINT.r + 3, qd)));
    const fd = Math.hypot(x - FAR.x, z - FAR.z); if (fd < FAR.r + 4) h = Math.max(h, lerp(2.2, -3, sstep(FAR.r - 5, FAR.r + 3.5, fd)));
    const cd = Math.hypot(x - CAVE.x, z - CAVE.z);
    if (cd < CAVE.r + 3.2) { const Q = CAVE.pool; let ch = lerp(CAVE.y, -3, sstep(CAVE.r - 1.3, CAVE.r + 3, cd));
      ch = Math.min(ch, lerp(-1.8, ch, sstep(Q.r - 1.3, Q.r + .7, Math.hypot(x - Q.x, z - Q.z))));                    // the grotto pool
      if (x < Q.x) ch = Math.min(ch, lerp(-1.5, ch, sstep(.8, 2.1, Math.abs(z - Q.z))));                              // its channel out to the west
      h = Math.max(h, ch); }
    // carve the river, the pond and lake, the hot spring and the marsh puddles
    const rr = riverDist(x, z), w = riverW(rr[1]);
    if (rr[0] < w + 2) { const L = riverLevel(rr[1]); h = Math.min(h, lerp(L - .9, h, sstep(w * .55, w + 2, rr[0]))); }
    for (const P of PONDS) { const pd = Math.hypot(x - P.x, z - P.z); if (pd < P.r + 2) h = Math.min(h, lerp(P.y - 1.1, h, sstep(P.r - 2.5, P.r + 1.5, pd))); }
    { const pd = Math.hypot(x - HOT.x, z - HOT.z); if (pd < HOT.r + .6) h = Math.min(h, lerp(HOT.y - .5, h, sstep(HOT.r - 1, HOT.r + .4, pd))); }
    if (BERTH && x > BERTH.x0 && x < BERTH.x1 && z > BERTH.z0 && z < BERTH.z1) h = Math.min(h, lerp(h, -1.9, sstep(0, 1.6, Math.min(x - BERTH.x0, BERTH.x1 - x, z - BERTH.z0, BERTH.z1 - z))));   // deep water where the ferry ties up
    for (const P of PUDDLES) { const dx = x - P.x, dz = z - P.z; if (dx < 4 && dx > -4 && dz < 4 && dz > -4) { const pd = Math.hypot(dx, dz); if (pd < P.r + .8) h = Math.min(h, lerp(.4, h, sstep(P.r - .9, P.r + .8, pd))); } }
    return h;
  }
  let BERTH = null;
  function makeHeights() {
    { const P = D.FERRY; let z = 78; while (grid(gI, P.x, z) > 2.5 && z < BOUNDS.z1) z += .25; BERTH = { x0: P.x + P.hw - .4, x1: P.x + P.hw + 5.4, z0: z + 1.6, z1: z + P.len + 3.5 }; }
    for (const k in SPOTS) { const s = SPOTS[k]; if (s && typeof s.x === 'number' && (s.r || s.door)) FLATS.push([s.x, s.z, (s.r || 2) + 2]); }
    for (const s of SPOTS.lane) FLATS.push([s.x, s.z, s.r + 3]);
    for (const k in SPOTS.plots) FLATS.push([SPOTS.plots[k].x, SPOTS.plots[k].z, 5]);
    for (const s of SPOTS.grow.lots) FLATS.push([s.x, s.z, 3]);
    for (const P of PONDS) FLATS.push([P.x, P.z, P.r + 3]);
    for (const P of D.PAVED) FLATS.push([P.x, P.z, P.r + 2]);
    FLATS.push([(RAMP.x0 + RAMP.x1) / 2, cliffZ(62) + 8, 5], [(CLOUD.ramp.x0 + CLOUD.ramp.x1) / 2, CLOUD.z + 22, 6], [HOT.x, HOT.z, 5]);
    for (const p of D.ROADS.concat(D.TRAILS)) for (let i = 0; i < p.length - 1; i++) { const n = Math.ceil(Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]) / 9); for (let k = 0; k <= n; k++) FLATS.push([lerp(p[i][0], p[i + 1][0], k / n), lerp(p[i][1], p[i + 1][1], k / n), -4]); }   // paths cross only the gentle part of a rise
    // marsh puddles: shallow, not fishable, scattered by a seed of their own
    { let sd = 9173; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647, lines = D.BOARDWALKS.map(b => b.pts).concat(D.ROADS);
      for (let i = 0; i < 400 && PUDDLES.length < 16; i++) { const M = D.MARSH[i % 2], a = r() * 6.283, d = Math.sqrt(r()) * M[2] * .8, x = M[0] + Math.cos(a) * d, z = M[1] + Math.sin(a) * d, pr = 1.3 + r() * 1.5;
        if (grid(gI, x, z) < 13 || riverDist(x, z)[0] < riverW(z) + 5 || pathDist(x, z, lines) < pr + 2.2 || PUDDLES.some(p => Math.hypot(p.x - x, p.z - z) < p.r + pr + 2)) continue; PUDDLES.push({ x, z, r: pr }); } }
    const x0 = BOUNDS.x0, z0 = BOUNDS.z0, nearIslet = (x, z) => Math.hypot(x - POINT.x, z - POINT.z) < 12 || Math.hypot(x - CAVE.x, z - CAVE.z) < 14 || Math.hypot(x - FAR.x, z - FAR.z) < 16;
    for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) { const k = j * GW + i, inl = gI[k], x = x0 + i * GS, z = z0 + j * GS; gHt[k] = inl < -14 && !nearIslet(x, z) ? -4 : rawH(x, z, inl); }
  }

  // pier, ferry dock, boardwalks and bridges: walkable decks. A deck is a box { x0, x1, z0, z1, y } or a line { pts, w, y } (with its box round it).
  const DECKS = [];
  let PIER = null;
  function makeDecks() {
    const shoreZ = (x, z, m) => { while (islandInland(x, z) > m && z < BOUNDS.z1) z += .25; return z; };
    { const P = D.PIER, z = shoreZ(P.x, 78, 2.5); PIER = { x0: P.x - P.hw, x1: P.x + P.hw, z0: z - 1.5, z1: z + P.len, y: .95 }; PIER.end = { x: P.x, z: PIER.z1 }; DECKS.push(PIER);
      Object.assign(SPOTS.boat, { x: PIER.x0 + .5, z: PIER.z1 - 5, at: { x: PIER.x0 - .95, z: PIER.z1 - 5 } }); Object.assign(SPOTS.pierEnd, { x: P.x, z: PIER.z1 - .8 }); D.ROADS[1][3] = [P.x, PIER.z0]; }
    { const P = D.FERRY, z = shoreZ(P.x, 78, 2.5), d = { x0: P.x - P.hw, x1: P.x + P.hw, z0: z - 1.5, z1: z + P.len, y: .95, ferry: true }; DECKS.push(d); Object.assign(SPOTS.ferry, { x: P.x, z: d.z1 - 1.6 }); D.ROADS[0][3] = [P.x, d.z0]; W.FERRY = d; }
    // boardwalk out to the lighthouse islet, and the coral cove hugging the east shore
    { const P = D.WALK, bz = shoreZ(P.x, 92, 2); DECKS.push({ x0: P.x - P.hw, x1: P.x + P.hw, z0: bz - 1.2, z1: POINT.z - POINT.r + 1.4, y: .95, walk: true }); D.TRAILS[5][3] = [P.x, bz - 1.2];
      let rx = 78; while (islandInland(rx, REEF.z) > 0 && rx < BOUNDS.x1) rx += .25; REEF.x = rx + 9; SPOTS.reef.x = rx - 2; }
    // bridges where paths cross the river
    for (const [bx, bz] of D.BRIDGES) {
      let cx = bx, best = 1e9; for (let x = bx - 10; x < bx + 10; x += .1) { const d = riverDist(x, bz)[0]; if (d < best) { best = d; cx = x; } }
      const w = riverW(bz), top = Math.max(H(cx - w - 2.2, bz), H(cx + w + 2.2, bz)), d = { x0: cx - w - 2.4, x1: cx + w + 2.4, z0: bz - 1.2, z1: bz + 1.2, y: top + .18, bridge: true, cx };
      d.arch = x => d.y + .35 * Math.sin(Math.PI * (x - d.x0) / (d.x1 - d.x0)); d.style = (D.BRIDGE_STYLE || [])[DECKS.filter(q => q.bridge).length] || 'wood'; DECKS.push(d);
    }
    for (const b of D.BOARDWALKS) { const xs = b.pts.map(p => p[0]), zs = b.pts.map(p => p[1]), m = b.w / 2;
      DECKS.push({ pts: b.pts, w: b.w, y: .9, line: true, x0: Math.min(...xs) - m, x1: Math.max(...xs) + m, z0: Math.min(...zs) - m, z1: Math.max(...zs) + m }); }
  }
  function deckAt(x, z) { for (const d of DECKS) if (x >= d.x0 && x <= d.x1 && z >= d.z0 && z <= d.z1 && (!d.pts || pathDist(x, z, [d.pts]) <= d.w / 2)) return d; return null; }
  function walkH(x, z) { if (Math.hypot(x - OPEN.x, z - OPEN.z) < OPEN.r + 1) return OPEN.y; const d = deckAt(x, z); const h = H(x, z); if (!d) return h; return Math.max(h, (d.arch ? d.arch(x) : d.y) + .08); }

  /* water lookup: what water (if any) is at this point, and its surface height */
  function waterAt(x, z) {
    const h = H(x, z);
    for (const P of PONDS) { const pd = Math.hypot(x - P.x, z - P.z); if (pd < P.r + 1 && h < P.y - .08) return { type: P.type, y: P.y, depth: P.y - h }; }
    const rr = riverDist(x, z), rd = rr[0], rz = rr[1];
    if (rd < 12 && rd < riverW(rz) + 1.2) { const L = riverLevel(rz); if (h < L - .08) {
      if ((rz > F1 - .4 && rz < F1 + 1.2) || (rz > F2 - .4 && rz < F2 + 1.2)) return { type: 'fall', y: L, depth: L - h };
      return { type: rz < F1 ? 'cliff' : rz > MOUTH ? 'mouth' : 'river', y: L, depth: L - h }; } }
    if (h < -.08) {
      if (Math.hypot(x - OPEN.x, z - OPEN.z) < OPEN.r + 9) return { type: 'open', y: 0, depth: -h };
      if (Math.hypot(x - CAVE.x, z - CAVE.z) < CAVE.wr) return { type: 'cave', y: 0, depth: -h };
      const pe = Math.hypot(x - PIER.end.x, z - PIER.end.z);
      if (pe < 9 && z > PIER.z1 - 5) return { type: 'pier', y: 0, depth: -h };
      if (Math.hypot(x - POINT.x, z - POINT.z) < 15 && z > POINT.z - 8) return { type: 'deep', y: 0, depth: -h };
      if (Math.hypot(x - REEF.x, z - REEF.z) < REEF.r) return { type: 'reef', y: 0, depth: -h };
      return { type: 'sea', y: 0, depth: -h };
    }
    return null;
  }

  /* ---------------- paths ---------------- */
  const PATHS = [], AQP = D.AQUA_PATHS, PSEG = new Map(), PC = 16;
  let pdRoad = 99, pdTrail = 99;
  function filePath(p, kind, tag) { for (let i = 0; i < p.length - 1; i++) { const a = p[i], b = p[i + 1], s = [a[0], a[1], b[0] - a[0], b[1] - a[1], kind, tag];
    for (let cx = Math.floor((Math.min(a[0], b[0]) - 8) / PC); cx <= Math.floor((Math.max(a[0], b[0]) + 8) / PC); cx++) for (let cz = Math.floor((Math.min(a[1], b[1]) - 8) / PC); cz <= Math.floor((Math.max(a[1], b[1]) + 8) / PC); cz++) {
      const k = cx * 4096 + cz; let l = PSEG.get(k); if (!l) PSEG.set(k, l = []); l.push(s); } } }
  function pathInfo(x, z) {   // nearest road and nearest trail (exact within 8 units; 99 = none near)
    pdRoad = 99; pdTrail = 99; const l = PSEG.get(Math.floor(x / PC) * 4096 + Math.floor(z / PC)); if (!l) return;
    for (const s of l) { const t = clamp(((x - s[0]) * s[2] + (z - s[1]) * s[3]) / (s[2] * s[2] + s[3] * s[3] || 1), 0, 1), d = Math.hypot(x - s[0] - s[2] * t, z - s[1] - s[3] * t);
      if (s[4]) { if (d < pdTrail) pdTrail = d; } else if (d < pdRoad) pdRoad = d; }
  }
  function pathDist(x, z, list) {
    if (!list) { pathInfo(x, z); return Math.min(pdRoad, pdTrail); }
    let best = 1e9;
    for (const p of list) for (let i = 0; i < p.length - 1; i++) {
      const [ax, az] = p[i], [bx, bz] = p[i + 1]; const vx = bx - ax, vz = bz - az;
      const t = clamp(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz || 1), 0, 1);
      best = Math.min(best, Math.hypot(x - ax - vx * t, z - az - vz * t));
    }
    return best;
  }
  function makePaths() {
    const spurs = [];
    // a short spur from each stand-in's door to the nearest road (round the side when the road is behind it)
    for (const k in D.STANDINS) { const s = SPOTS[k], dz = s.door.z + .5; let best = 1e9, bp = null;
      for (const p of D.ROADS) for (let i = 0; i < p.length - 1; i++) { const [ax, az] = p[i], vx = p[i + 1][0] - ax, vz = p[i + 1][1] - az, t = clamp(((s.door.x - ax) * vx + (dz - az) * vz) / (vx * vx + vz * vz || 1), 0, 1), qx = ax + vx * t, qz = az + vz * t;
        let d = Math.hypot(s.door.x - qx, dz - qz); if (qz < s.z) d += 6; if (d < best) { best = d; bp = [qx, qz]; } }
      if (!bp || best < 1.6 || best > 30) continue;
      const pts = [[s.door.x, s.door.z - .15], [s.door.x, dz]];
      if (bp[1] < s.z + s.d / 2 && Math.abs(bp[0] - s.x) < s.w / 2 + 2.4) { const sd = bp[0] >= s.x ? 1 : -1, sx = s.x + sd * (s.w / 2 + 2.6); pts.push([sx, dz], [sx, Math.min(dz, bp[1] + 1)]); }
      else if (bp[1] < s.z + s.d / 2) pts.push([bp[0] + (bp[0] > s.x ? -1 : 1) * Math.min(3, Math.abs(bp[0] - s.x) * .3), dz]);
      pts.push(bp); spurs.push(pts); }
    W.SPURS = spurs;
    D.ROADS.forEach(p => { PATHS.push(p); filePath(p, 0); }); D.TRAILS.concat(spurs).forEach(p => { PATHS.push(p); filePath(p, 1); }); AQP.forEach(p => filePath(p, 1));
  }

  /* ---------------- colliders: one readable list, also filed in a grid of 8-unit cells so blocked() only looks nearby ---------------- */
  const COLLIDERS = [], CG = new Map(), CC = 8;   // {x,z,r}
  COLLIDERS.push = function (...cs) { for (const c of cs) { Array.prototype.push.call(this, c);
    for (let cx = Math.floor((c.x - c.r) / CC); cx <= Math.floor((c.x + c.r) / CC); cx++) for (let cz = Math.floor((c.z - c.r) / CC); cz <= Math.floor((c.z + c.r) / CC); cz++) { const k = cx * 4096 + cz; let l = CG.get(k); if (!l) CG.set(k, l = []); l.push(c); } } return this.length; };
  function collidersNear(x, z, r) { const out = [];
    for (let cx = Math.floor((x - r) / CC); cx <= Math.floor((x + r) / CC); cx++) for (let cz = Math.floor((z - r) / CC); cz <= Math.floor((z + r) / CC); cz++) { const l = CG.get(cx * 4096 + cz); if (l) for (const c of l) if (c.r > 0 && Math.hypot(c.x - x, c.z - z) < r + c.r && !out.includes(c)) out.push(c); }
    return out; }
  function blocked(x, z, fromY) {
    { const od = Math.hypot(x - OPEN.x, z - OPEN.z); if (od < OPEN.r + 1) return od > OPEN.r || !!OPEN.hold; }   /* out at sea the boat goes anywhere inside the patch */
    { const dk = deckAt(x, z); if (dk) return !!(dk.lift && fromY !== undefined && Math.abs((dk.arch ? dk.arch(x) : dk.y) + .08 - fromY) > .9); }   // decks never block: just stay on top (the lift's cage and gangway only at their own height)
    const inl = islandInland(x, z);
    if (inl < -1.5 && Math.hypot(x - POINT.x, z - POINT.z) > POINT.r + 1.5 && Math.hypot(x - CAVE.x, z - CAVE.z) > CAVE.r + 1.5) return true;
    if (inl < 4.4 && (z < cliffZ(x) + .7 || Math.hypot(x - CLOUD.x, z - CLOUD.z) < CLOUD.r + .7) && coveK(x, z) >= 1) return true;   // the seaward shoulder of the high ground: no way up round the end of a cliff
    const w = waterAt(x, z); if (w && w.depth > .3) return true;
    if (slope(x, z) > 1.25) return true;
    if (fromY !== undefined && Math.abs(H(x, z) - fromY) > .9) return true;
    const l = CG.get(Math.floor(x / CC) * 4096 + Math.floor(z / CC)); if (l) for (const c of l) { const dx = x - c.x, dz = z - c.z; if (dx * dx + dz * dz < c.r * c.r) return true; }
    return false;
  }

  /* ---------------- areas ---------------- */
  const AW = { woods: 0, pines: 0, meadow: 0, marsh: 0, field: 0, town: 0, birch: 0 };
  function areaW(x, z) {   // how strongly each kind of ground applies here (0..1), into AW
    AW.woods = AW.pines = AW.meadow = AW.marsh = AW.field = AW.birch = 0;
    for (const a of D.AREAS) { const dx = x - a.x, dz = z - a.z, R = a.r * 1.15; if (dx > R || dx < -R || dz > R || dz < -R) continue; const v = 1 - sstep(a.r * .72, R, Math.hypot(dx, dz)); if (v > AW[a.type]) AW[a.type] = v; if (a.birch && v > AW.birch) AW.birch = v; }
    AW.town = ringK(D.TOWNS, x, z, .7); return AW;
  }
  function areaAt(x, z) {
    const inl = islandInland(x, z), h = H(x, z); if (inl < -1.5) return null; if (inl > 8 && ringK(D.MARSH, x, z, .78) > 0 && h < .9 && h > .3) return 'marsh'; if (inl < 13 && h < .8) return 'beach';   /* the marsh is one piece: its low wet ground is never called beach */
    if (Math.hypot(x - CLOUD.x, z - CLOUD.z) < CLOUD.r && h > TOP - 1.5) return 'peak';
    const a = areaW(x, z); let best = null, bv = .5; for (const k of ['woods', 'pines', 'meadow', 'marsh', 'field']) if (a[k] > bv) { bv = a[k]; best = k; }
    return best || (z < cliffZ(x) && h > UP - 1.2 ? 'high' : 'lawn');
  }
  function townAt(x, z) { let best = -1, bv = .3; D.TOWNS.forEach((t, i) => { const d = Math.hypot(x - t[0], z - t[1]); if (d < t[2]) { const v = 1 - sstep(t[2] * .7, t[2], d); if (v > bv) { bv = v; best = i; } } }); return best; }   // 0 Old Plaza, 1 Harbour Village, 2 Makers' Row, 3 Lantern Court, 4 Nook Lane; -1 = not in a village
  /* a finer name for where you are than areaAt gives: for looks, sounds and place names */
  function districtAt(x, z) {
    const inl = islandInland(x, z), h = H(x, z); if (inl < -1.5) return null;
    const t = townAt(x, z), a = areaW(x, z), st = ringK(SANDS, x, z, .8);
    if (inl > 8 && ringK(D.MARSH, x, z, .78) > 0 && h < .9 && h > .3) return 'marsh';
    if (inl < 14 && h < .8) return Math.hypot(x - D.STRANDS[1][0], z - D.STRANDS[1][1]) < D.STRANDS[1][2] + 8 ? 'cove' : Math.hypot(x - D.STRANDS[0][0], z - D.STRANDS[0][1]) < D.STRANDS[0][2] ? 'strand' : st > 0 ? 'beach' : 'shore';
    if (Math.hypot(x - CLOUD.x, z - CLOUD.z) < CLOUD.r && h > TOP - 1.5) return 'cloudtop';
    if (a.marsh > .5) return 'marsh'; if (a.field > .5) return 'westpoint'; if (a.meadow > .5) return 'meadow'; if (a.birch > .5) return 'birchwood'; if (a.woods > .5) return 'woods';
    if (t >= 0) return ['plaza', 'harbour', 'makers', 'court', 'nooklane'][t];
    if (h > UP - 1.2) return inl < 22 ? 'cape' : a.pines > .5 ? 'pinewood' : 'highlands';
    return a.pines > .5 ? 'pinewood' : 'lawn';
  }
  const BOXES = [];   // building footprints [x0, x1, z0, z1] that scatter keeps clear of
  function keepOut(x, z, pad) {
    for (const b of BOXES) if (x > b[0] - pad && x < b[1] + pad && z > b[2] - pad && z < b[3] + pad) return true;
    for (const P of D.PAVED) if (Math.hypot(x - P.x, z - P.z) < P.r + pad - .6) return true;
    return false;
  }
  function makeBoxes() {
    const box = (x, z, hw, hd) => BOXES.push([x - hw, x + hw, z - hd, z + hd]);
    for (const k in D.STANDINS) { const s = SPOTS[k]; box(s.x, s.z, s.w / 2, s.d / 2); box(s.door.x, s.door.z, .9, 1.2); }
    box(AQ.x, AQ.z, AQ.hw + .4, AQ.hd + .4); box(SPOTS.aqua.door.x, SPOTS.aqua.door.z, 2.2, 2.6);
    box(SPOTS.museum.x, SPOTS.museum.z + .6, 5.8, 5.4); box(SPOTS.museum.door.x, SPOTS.museum.door.z + 1, 5, 1.6);
    box(SPOTS.shop.x, SPOTS.shop.z + .6, 3.6, 4.2); box(SPOTS.tank.x, SPOTS.tank.z, 4.3, 4.3);
    for (const s of [SPOTS.nook, ...SPOTS.lane]) { box(s.x, s.z + .9, 3.6, 3.6); if (s.plot) box(s.plot.x, s.plot.z, 1.8, 1.5); if (s.pond) box(s.pond.x, s.pond.z, 1.6, 1.6); }
    for (const k in SPOTS.plots) { const p = SPOTS.plots[k]; box(p.x, p.z, (p.w || 3) / 2 + .6, (p.d || 3) / 2 + .6); }
    for (const p of SPOTS.grow.lots) box(p.x, p.z, 2.6, 2.6);
    for (const b of SPOTS.benches) box(b.x, b.z, 1.2, 1.2);
    for (const s of [SPOTS.board, SPOTS.projectBoard]) box(s.x, s.z, 1.4, 1);
    for (const p of D.LANDMARKS.signposts) box(p.x, p.z, 1.3, 1.1); box(D.LANDMARKS.greatTree.x, D.LANDMARKS.greatTree.z, 2.4, 2.4); box(D.LANDMARKS.standingStone.x, D.LANDMARKS.standingStone.z, 3.2, 3.2);
    { const fronts = [SPOTS.shop, SPOTS.museum, SPOTS.nook, SPOTS.aqua, ...SPOTS.lane]; for (const k in D.STANDINS) fronts.push(SPOTS[k]); for (const s of fronts) box(s.door.x, s.door.z + 3, 2.3, 3.5); }   // nothing wild grows on the doorstep: about six units clear in front of every door
    box(SPOTS.green.x, SPOTS.green.z, 7, 7); box(HOT.x, HOT.z, HOT.r + 1.6, HOT.r + 1.6); box(SPOTS.spawn.x, SPOTS.spawn.z, 3.4, 3.4);
  }

  /* known fishable points and label anchors for each of the eleven waters */
  function paved(x, z) {   // true on paving, cobbles and the main paths (nothing should be left lying there)
    for (const P of D.PAVED) if (Math.hypot(x - P.x, z - P.z) < P.r + .3) return true;
    pathInfo(x, z); return pdRoad < 1.35 || pdTrail < .6;
  }
  /* the named shore spots are given roughly; each is moved to the nearest dry, walkable sand */
  function snapShore() {
    for (const k of D.SHORE_SPOTS) { const s = SPOTS[k]; let best = null, bd = 1e9;
      for (let r = 0; r <= 12 && !best; r += .5) for (let a = 0; a < 6.283; a += r ? .5 / r : 7) { const x = s.x + Math.cos(a) * r, z = s.z + Math.sin(a) * r, h = H(x, z); if (h > .34 && h < .58 && !waterAt(x, z) && !blocked(x, z) && islandInland(x, z) > 2.2) { best = [x, z]; break; } }
      if (best) { s.x = +best[0].toFixed(2); s.z = +best[1].toFixed(2); } }
    for (const d of DECKS) if (d.bridge && Math.abs((d.z0 + d.z1) / 2 - D.BRIDGES[1][1]) < .1) { SPOTS.marshBridge.x = +(d.x1 + 1.4).toFixed(2); SPOTS.marshBridge.z = D.BRIDGES[1][1]; }
  }
  const WATERS = {};
  function makeWaters() {
    const S = D.WATER_SEEDS, seeds = { sea: S.sea, pier: [PIER.end.x, PIER.end.z + 3.5], mouth: S.mouth, river: S.river, pond: [POND.x, POND.z], cliff: S.cliff, lake: [LAKE.x, LAKE.z], reef: [REEF.x - 4, REEF.z], deep: [POINT.x + 7, POINT.z + 5], cave: [CAVE.pool.x, CAVE.pool.z], open: [OPEN.x, OPEN.z] };
    for (const type in seeds) { const [x, z] = seeds[type]; let drop = null;
      for (let r = 0; r <= 30 && !drop; r += 1) for (let a = 0; a < 6.283; a += r ? 1 / r : 7) { const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, w = waterAt(px, pz); if (w && w.type === type && w.depth > .45) { drop = { x: px, z: pz }; break; } }
      WATERS[type] = { label: { x, z }, drop }; }
  }
  function place(name) {   // any named place as { x, z, r, door, ry }, or null; never throws
    try { let s = SPOTS[name]; if (!s || typeof s.x !== 'number') { s = null; for (const k of ['homes', 'plots', 'grow', 'net']) if (SPOTS[k] && SPOTS[k][name] && typeof SPOTS[k][name].x === 'number') s = SPOTS[k][name]; }
      return s ? { x: s.x, z: s.z, r: s.r || 0, door: s.door || null, ry: s.ry || 0 } : null; } catch (e) { return null; }
  }
  function prepare() {
    makeLand();
    { let p1 = null, p2 = null;   // where the river crosses the terrace line and leaves Cloudtop
      for (let i = 0; i < RIVER.length - 1; i++) for (let k = 0; k < 60; k++) { const t = k / 60, x = lerp(RIVER[i][0], RIVER[i + 1][0], t), z = lerp(RIVER[i][1], RIVER[i + 1][1], t);
        if (!p2 && Math.hypot(x - CLOUD.x, z - CLOUD.z) >= CLOUD.r) p2 = { x, z }; if (!p1 && z >= cliffZ(x)) p1 = { x, z }; }
      F1 = p1.z; F2 = p2.z; FALLS.push({ x: p1.x, z: F1, hi: UP, lo: LAWN }, { x: p2.x, z: F2, hi: TOP, lo: UP }); }
    makeHeights(); makeDecks(); makePaths(); makeBoxes(); makeWorks(); makeWaters(); snapShore();
  }

  /* ---------------- geometry helpers ---------------- */
  // merge many (geometry, matrix, color) into one non-indexed geometry with vertex colours
  function merge(parts) {
    let n = 0; const gs = parts.map(p => { const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone(); g.applyMatrix4(p.m); n += g.attributes.position.count; return [g, p.c]; });
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3);
    let o = 0;
    for (const [g, c] of gs) {
      const k = g.attributes.position.count; pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3);
      if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
      const cc = c || new THREE.Color(1, 1, 1); for (let i = 0; i < k; i++) { col[(o + i) * 3] = cc.r; col[(o + i) * 3 + 1] = cc.g; col[(o + i) * 3 + 2] = cc.b; }
      o += k; g.dispose();
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    out.computeBoundingSphere(); return out;
  }
  const M4 = (x, y, z, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) => new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new V3(sx, sy, sz));
  const lam = (o) => new THREE.MeshLambertMaterial(o);


  /* see-through scenery: anything between the camera and the player dissolves with a dither, so trees and
     roofs never hide the characters. game.js updates FADE.uP (player's chest in view space) every frame. */
  const FADE = { uP: { value: new V3(0, 0, -10) }, uR: { value: 1.7 } };
  function fadeable(m) {
    m.onBeforeCompile = sh => { sh.uniforms.uP = FADE.uP; sh.uniforms.uR = FADE.uR;
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uP; uniform float uR;')
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
          { vec3 q = -vViewPosition; float tt = clamp(dot(q, uP) / dot(uP, uP), 0., 1.); float dd = length(q - uP * tt);
            float vis = max(smoothstep(uR * .75, uR * 1.35, dd), smoothstep(.88, .96, tt));
            float dz = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715))));
            if (vis < .999 && dz > vis) discard; }`); };
    return m;
  }

  /* ---------------- build ---------------- */
  const W = { flowerSpots: [], lanterns: [], trees: [], TX, H, walkH, waterAt, blocked, slope, deckAt, islandInland, riverDist, SPOTS, POND, LAKE, POINT, REEF, CAVE, OPEN, COLLIDERS, merge, M4, canvasTex, lam, clamp, lerp, sstep };
  let sun, fill, moon, hemi, skyMat, sunSpr, moonSpr, stars, stars2, clouds = [], seaMat, riverMat, pondMat, homePondMat, lakeMat, reefMat, caveMat, caveGlows = [], boats = [], beam, meteors = [], fallMat, terrainMat, leafMat, tuftMat;
  let rain, snow, lanternGlows = [], lanternLights = [], fireflies, foam = [];
  const FROND = new THREE.Color('#5fa046'), FROST = new THREE.Color('#bcd8d0');
  let snowMat = null, pineMat, frostMat, capGeos = {}; const snowCaps = [], capParts = [], winMats = [];
  let SC = null, built = false, quality = 'high', lite = 0, seaMesh = null, steam = [], hotMat = null, alive = 0, pending = 0, lastLook = '', qT = 1; const sprays = [], air = { marsh: 0, meadow: 0, woods: 0, peak: 0, high: 0, mist: [], pollen: null };

  /* ---------------- chunks ----------------
     The island is cut into 32-unit squares. Each has a small group of fixed things (buildings, decks, lanterns, signs: merged
     once, kept for good) and a "wild" part (its patch of ground, trees, rocks, grass and flowers) that is built a little at a
     time ahead of the player and let go again far behind, so the cost of a frame and the memory in use stay about the same
     wherever you stand. Where trees, rocks and flowers go is worked out once for the whole island (collisions, bugs and the
     map need it); only the pictures come and go. Trees, rocks, tufts and flowers are instances of a few shared shapes. */
  const CHS = 32, chunks = new Map(), chunkList = [], MAT = {}, GEO = {};
  function chunkAt(x, z) { const cx = Math.floor(x / CHS), cz = Math.floor(z / CHS), key = cx * 4096 + cz; let c = chunks.get(key);
    if (!c) { c = { cx, cz, x0: cx * CHS, z0: cz * CHS, g: new THREE.Group(), parts: {}, trees: [], rocks: [], flowers: [], lanterns: [], wild: null, job: 3, land: false, d: 0 }; c.g.visible = false; chunks.set(key, c); chunkList.push(c); if (SC) SC.add(c.g); }
    return c; }
  /* the older building code says scene.add(thing): this files each thing under the chunk it stands in (so it hides with distance), or in the scene itself if it has no place */
  const scene = {
    add(o) { let x = o.position.x, z = o.position.z;
      if (!x && !z && o.geometry && !o.isSprite) { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); x = o.geometry.boundingSphere.center.x; z = o.geometry.boundingSphere.center.z; }
      if ((!x && !z) || o.userData.global) SC.add(o); else chunkAt(x, z).g.add(o); return o; },
    remove(o) { if (o.parent) o.parent.remove(o); }
  };
  const NOCAST = { win: 1, lamp: 1, reed: 1, glowflat: 1 };
  function part(kind, geo, m, c) {   // one piece of a fixed thing; pieces of a kind are merged per chunk
    const e = m.elements, ch = chunkAt(e[12], e[14]);
    if (!built) { (ch.parts[kind] || (ch.parts[kind] = [])).push({ geo, m, c }); return; }
    const g = merge([{ geo, m, c }]); if (kind === 'cap') { snowCap(g, ch.g, 0, 0, 0); return; }
    const mesh = new THREE.Mesh(g, MAT[kind]); mesh.castShadow = !NOCAST[kind]; mesh.receiveShadow = true; ch.g.add(mesh);
  }
  capParts.push = (...ps) => { for (const p of ps) part('cap', p.geo, p.m); return 0; };
  function finishParts() {
    for (const c of chunkList) { for (const k in c.parts) { const ps = c.parts[k]; if (!ps.length) continue; const geo = merge(ps);
      if (k === 'cap') { snowCap(geo, c.g, 0, 0, 0); continue; }
      const m = new THREE.Mesh(geo, MAT[k]); m.castShadow = !NOCAST[k]; m.receiveShadow = true; c.g.add(m); } c.parts = {}; }
  }
  /* winter: one shared snow material for every roof and treetop cap. It dithers in as the snow settles (uCover) and
     dissolves like the rest of the scenery when it would hide the player. */
  function snowM() {
    if (snowMat) return snowMat; const m = fadeable(lam({ map: TX.snow, color: '#f4f8ff', emissive: '#6a7ea8', emissiveIntensity: .12 })), base = m.onBeforeCompile; m.userData.cover = { value: 0 };
    m.onBeforeCompile = sh => { base(sh); sh.uniforms.uCover = m.userData.cover;
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uCover;')
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n{ float sz = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy) + 11., vec2(.06711056, .00583715)))); if (sz > uCover) discard; }'); };
    return snowMat = m;
  }
  function snowCap(geo, par, x, y, z, ry = 0, sx = 1, sy = 1, sz = 1) { const m = new THREE.Mesh(geo, snowM()); m.position.set(x, y, z); m.rotation.y = ry; m.scale.set(sx, sy, sz); m.receiveShadow = true; m.visible = false; par.add(m); snowCaps.push(m); return m; }
  const capGeo = (k, f) => capGeos[k] || (capGeos[k] = f());

  let RN = null, warmed = false;
  function build(renderer) {
    makeTextures(); RN = renderer || null; quality = W.quality = readQuality() === 'high' ? 'high' : 'low';
    SC = new THREE.Scene(); SC.fog = new THREE.Fog('#f2c896', 30, 95);
    for (const c of chunkList) SC.add(c.g);
    hemi = new THREE.HemisphereLight('#bcd6ff', '#6a5a3a', .9); SC.add(hemi);
    sun = new THREE.DirectionalLight('#ffcf8f', 2.4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .02;
    Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 120 }); SC.add(sun); SC.add(sun.target);
    fill = new THREE.DirectionalLight('#ffe2c4', .7); SC.add(fill); SC.add(fill.target); moon = new THREE.DirectionalLight('#8fb0ff', 0); SC.add(moon); SC.add(moon.target);

    makeMats(); buildSky(); buildTerrain(); buildWater(); buildDecks(); buildBuildings(); buildStandIns(); buildPlaces(); buildGrand(); buildMarkers(); buildNature(); buildDressing(); buildFar(); buildWeather(); buildWinter();
    finishParts(); built = true;
    for (const id of PROJ_IDS) projBuild(PROJ[id]);
    stream(SPOTS.spawn.x, SPOTS.spawn.z, 0);
    return SC;
  }

  const Cc = c => new THREE.Color(c);
  function makeMats() {
    MAT.trunk = fadeable(lam({ map: TX.bark })); MAT.post = MAT.trunk;
    leafMat = MAT.leaf = fadeable(lam({ map: TX.leaf, vertexColors: true, color: '#5fa046' }));
    pineMat = MAT.pine = fadeable(lam({ map: TX.leaf, vertexColors: true, color: '#5fa046' }));   // the conifers keep their needles: dark evergreen in winter
    MAT.rock = fadeable(lam({ map: TX.rock, vertexColors: true }));
    MAT.wood = fadeable(lam({ map: TX.wood, vertexColors: true })); MAT.plank = fadeable(lam({ map: TX.plank, vertexColors: true }));
    MAT.shingle = fadeable(lam({ map: TX.shingle, vertexColors: true, side: THREE.DoubleSide })); MAT.stone = fadeable(lam({ map: TX.stone, vertexColors: true }));
    MAT.flat = fadeable(lam({ vertexColors: true, side: THREE.DoubleSide })); MAT.reed = lam({ vertexColors: true });
    MAT.deck = lam({ map: TX.wood }); MAT.deckpost = lam({ map: TX.bark });
    MAT.lamp = new THREE.MeshLambertMaterial({ color: '#ffe0a0', emissive: '#ffb050', emissiveIntensity: .2 });
    MAT.win = new THREE.MeshLambertMaterial({ color: '#ffe8a8', emissive: '#ffb860', emissiveIntensity: .25 }); winMats.push(MAT.win);
    tuftMat = fadeable(lam({ map: TX.tuft, alphaTest: .5, color: '#7fb04a' }));
    MAT.flower = lam({ vertexColors: true }); MAT.frond = fadeable(lam({ map: TX.leaf, vertexColors: true, color: '#5fa046', side: THREE.DoubleSide }));
    // shared shapes for the instanced scenery
    GEO.trunk = new THREE.CylinderGeometry(.22, .34, 2.6, 7); GEO.trunk.translate(0, 1.3, 0);
    const blobs = [[0, 3, 0, 1.55], [-.85, 2.5, .3, 1.1], [.85, 2.6, -.2, 1.15], [0, 3.75, .1, 1.0], [.2, 2.4, .9, .9]];
    GEO.canopy = merge(blobs.map(([dx, dy, dz, r], i) => ({ geo: new THREE.IcosahedronGeometry(r, 1), m: M4(dx, dy, dz, i * 1.3, 1, 1, 1, i * .9) })));
    GEO.capL = merge(blobs.map(([dx, dy, dz, r]) => ({ geo: new THREE.SphereGeometry(r * 1.05, 8, 3, 0, 6.2832, 0, .95), m: M4(dx, dy + .03, dz) })));
    const cones = [0, 1, 2].map(k => [(1.7 - k * .45), 2.2 + k * 1.1, k * 1.1]);
    GEO.pine = merge(cones.map(([R, cy, ry]) => ({ geo: new THREE.ConeGeometry(R, 1.9, 8), m: M4(0, cy, 0, ry) })));
    GEO.capP = merge(cones.map(([R, cy, ry]) => ({ geo: new THREE.ConeGeometry(R * .66, 1.9 * .6, 8), m: M4(0, cy + 1.9 * .2 + .05, 0, ry) })));
    // willow: a low crown with a skirt of hanging strands; palm: a ring of drooping fronds for a tall bare trunk
    { const ws = [{ geo: new THREE.IcosahedronGeometry(1.5, 1), m: M4(0, 2.75, 0, 0, 1.05, .62, 1.05) }]; for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283; ws.push({ geo: new THREE.ConeGeometry(.5, 2.3, 5), m: M4(Math.cos(a) * 1.4, 1.75, Math.sin(a) * 1.4, a, 1, 1, 1, Math.PI) }); }
      GEO.willow = merge(ws);
      const fr = new THREE.ConeGeometry(.46, 2.7, 4); fr.translate(0, 1.35, 0); const ps = []; for (let k = 0; k < 7; k++) ps.push({ geo: fr, m: M4(0, 4.36, 0, k / 7 * 6.283, 1, 1, .24, 0, -1.9 + (k % 2) * .25) }); ps.push({ geo: new THREE.SphereGeometry(.3, 6, 5), m: M4(0, 4.36, 0) });
      GEO.palm = merge(ps);
      /* winter: a light dusting along the top of each frond (a shorter, narrower frond laid just above it) and on the crown */
      const cf = new THREE.ConeGeometry(.4, 2.1, 4); cf.translate(0, 1.05, 0); const cs2 = []; for (let k = 0; k < 7; k++) cs2.push({ geo: cf, m: M4(0, 4.46, 0, k / 7 * 6.283, 1, 1, .24, 0, -1.9 + (k % 2) * .25) }); cs2.push({ geo: new THREE.SphereGeometry(.3, 6, 3, 0, 6.2832, 0, 1.0), m: M4(0, 4.42, 0) });
      GEO.capF = merge(cs2); }
    GEO.rock = merge([{ geo: new THREE.DodecahedronGeometry(1, 1), m: new THREE.Matrix4() }]);
    const q1 = new THREE.PlaneGeometry(.9, .7); q1.translate(0, .35, 0); const q2 = q1.clone(); q2.rotateY(Math.PI / 2);
    GEO.tuft = merge([q1, q2].flatMap(q => [{ geo: q, m: new THREE.Matrix4() }, { geo: q, m: new THREE.Matrix4().makeRotationY(Math.PI) }]));
    { const nn = GEO.tuft.attributes.normal; for (let i = 0; i < nn.count; i++) nn.setXYZ(i, 0, 1, 0); }
    // a small blossom: about fifty triangles (it was three hundred and fifty), which is all the high camera can see
    const petals = [], pw = Cc('#ffffff'), pc = Cc('#ffd040'), pg = Cc('#5a9a3a');
    for (let k = 0; k < 5; k++) { const a = k / 5 * 6.283; petals.push({ geo: new THREE.SphereGeometry(.08, 4, 2), m: M4(Math.cos(a) * .085, .3, Math.sin(a) * .085, a, 1, .45, 1), c: pw }); }
    petals.push({ geo: new THREE.SphereGeometry(.052, 4, 2), m: M4(0, .325, 0, 0, 1, .7, 1), c: pc }, { geo: new THREE.CylinderGeometry(.014, .018, .3, 3, 1, true), m: M4(0, .15, 0, 0, 1, 1, 1), c: pg });
    GEO.flower = merge(petals);
    for (const k in GEO) GEO[k].computeBoundingSphere();
  }

  /* ---------------- terrain: one patch per chunk, seamless (heights, normals and texture all come from world position) ---------------- */
  const TN = 36, TV = TN + 1, TST = CHS / TN; let TIDX = null;
  function pavedK(x, z) { let k = 0; for (const P of D.PAVED) { const dx = x - P.x, dz = z - P.z; if (dx < 10 && dx > -10 && dz < 10 && dz > -10) k = Math.max(k, 1 - sstep(P.r - .7, P.r + .5, Math.hypot(dx, dz))); } return k; }
  /* paths and paving are painted once into one small picture of the whole island (red = path, green = paving) and read by the
     ground's shader, so path edges are smooth and soft whatever the size of the ground's triangles */
  const PSPAN = Math.max(BOUNDS.x1 - BOUNDS.x0, BOUNDS.z1 - BOUNDS.z0) + 1;
  let pathCv = null, pathTx = null; const XPATHS = [];   // XPATHS: trails that finished family projects have added
  function pathTexture() {
    const N = 1024, c = pathCv || (pathCv = document.createElement('canvas')); c.width = c.height = N; const g = c.getContext('2d'), k = N / PSPAN, u = x => (x - BOUNDS.x0) * k, v = z => (z - BOUNDS.z0) * k;
    g.fillStyle = '#000'; g.fillRect(0, 0, N, N); g.globalCompositeOperation = 'lighter'; g.lineCap = g.lineJoin = 'round';
    const stroke = (p, w, col, blur) => { g.strokeStyle = g.shadowColor = col; g.lineWidth = w * k; g.shadowBlur = blur; g.beginPath(); p.forEach(([x, z], i) => i ? g.lineTo(u(x), v(z)) : g.moveTo(u(x), v(z))); g.stroke(); };
    for (const p of D.ROADS) stroke(p, 2.1, '#d00000', 2.5); for (const p of D.TRAILS.concat(W.SPURS, AQP, XPATHS)) stroke(p, 1.05, '#a00000', 2);
    g.shadowBlur = 1.5; g.fillStyle = g.shadowColor = '#00d000'; for (const P of D.PAVED) { g.beginPath(); g.arc(u(P.x), v(P.z), P.r * k, 0, 7); g.fill(); }
    if (pathTx) { pathTx.needsUpdate = true; return pathTx; }
    const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return pathTx = t;
  }
  function buildTerrain() {
    terrainMat = lam({ map: TX.grass });
    terrainMat.userData.u = { tSand: { value: TX.sand }, tRock: { value: TX.rock }, tSnow: { value: TX.snow }, tPave: { value: TX.stone }, tPath: { value: pathTexture() }, uPB: { value: new THREE.Vector3(BOUNDS.x0, BOUNDS.z0, 1 / PSPAN) }, uLit: { value: new THREE.Color('#8a6238') }, uGrass: { value: new THREE.Color(1, 1, 1) }, uSnow: { value: 0 } };
    terrainMat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, terrainMat.userData.u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aw; attribute vec4 ac; varying vec3 vAw; varying vec4 vAc; varying float vH; varying float vNy; varying vec2 vWxz;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAw = aw; vAc = ac; vH = position.y; vNy = normal.y; vWxz = position.xz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tSand; uniform sampler2D tRock; uniform sampler2D tSnow; uniform sampler2D tPave; uniform sampler2D tPath; uniform vec3 uPB; uniform vec3 uLit; uniform vec3 uGrass; uniform float uSnow; varying vec3 vAw; varying vec4 vAc; varying float vH; varying float vNy; varying vec2 vWxz;')
        .replace('#include <map_fragment>', `
          vec4 cg = texture2D(map, vMapUv); cg.rgb *= uGrass * mix(vAc.rgb, vec3(1.), uSnow * .5);
          vec3 cs = texture2D(tSand, vMapUv * 1.3).rgb;
          vec3 cr = texture2D(tRock, vMapUv * .7).rgb;
          float sd = clamp(vAw.x,0.,1.), big = texture2D(tRock, vMapUv * .11).r, fine = texture2D(tRock, vMapUv * 1.9).g;
          /* leaf litter under the woods, dark wet peat in the marsh, furrows in the field (vAw.z, away from sand) */
          float lw = clamp(vAw.z,0.,1.) * (1. - sd);
          vec3 lit = uLit * (.55 + fine * .9) * mix(.5, 1., smoothstep(.66, .86, vH));
          cg.rgb = mix(cg.rgb, lit, min(1., lw * 1.5) * smoothstep(.44, .7, big * .55 + fine * .45 + lw * .6 - .2));
          /* pale windswept turf with bare rock showing through on the heights and capes (vAc.a) */
          float pw = clamp(vAc.a,0.,1.);
          cg.rgb = mix(cg.rgb, mix(vec3(dot(cg.rgb, vec3(.3,.6,.1))), cg.rgb, .5) * vec3(1.2,1.13,.86), pw * .85);
          cg.rgb = mix(cg.rgb, cr * 1.05, pw * smoothstep(.5, .66, big * .7 + fine * .3));
          /* white sand where vAw.z is set on a beach (Coral Cove) */
          cs = mix(cs, cs * vec3(1.2,1.2,1.17) + .04, clamp(vAw.z,0.,1.) * sd);
          vec3 cp = texture2D(tSand, vMapUv * .9).rgb * vec3(.86,.74,.58);
          vec3 cv = texture2D(tPave, vMapUv * 2.3).rgb * vec3(.8,.73,.63);
          vec4 pm = texture2D(tPath, vec2((vWxz.x - uPB.x) * uPB.z, 1. - (vWxz.y - uPB.y) * uPB.z));
          float wob = (cs.g - .8) * .7, rk = clamp(vAw.y,0.,1.);
          float pth = smoothstep(.3, .62, pm.r + wob) * (1. - rk), pav = smoothstep(.36, .6, pm.g + wob * .25);
          vec3 c = mix(cg.rgb, cs, clamp(vAw.x,0.,1.));
          c = mix(c, cp, pth * (1. - vAw.x));
          c = mix(c, cv, pav);
          c = mix(c, cr, rk);
          float sn = uSnow * smoothstep(.55,.85,vNy) * smoothstep(.2,.7,vH) * (1. - pth*.5) * (1. - pav*.6);
          c = mix(c, texture2D(tSnow, vMapUv).rgb, sn);
          diffuseColor.rgb *= c;`);
    };
    const idx = []; for (let j = 0; j < TN; j++) for (let i = 0; i < TN; i++) { const a = j * TV + i; idx.push(a, a + TV, a + 1, a + 1, a + TV, a + TV + 1); } TIDX = new Uint16Array(idx);
    // which squares hold any ground worth drawing
    for (let cx = Math.floor(BOUNDS.x0 / CHS); cx * CHS < BOUNDS.x1; cx++) for (let cz = Math.floor(BOUNDS.z0 / CHS); cz * CHS < BOUNDS.z1; cz++) {
      let top = -9; for (let j = 0; j <= 16; j++) for (let i = 0; i <= 16; i++) top = Math.max(top, H(cx * CHS + i * 2, cz * CHS + j * 2));
      if (top > -3.9) { const c = chunkAt(cx * CHS + 1, cz * CHS + 1); c.land = true; c.job = 0; pending++; } }
    // the sea bed beyond the patches: one big still sheet of sand
    const st = TX.sand.clone(); st.needsUpdate = true; st.repeat.set(1600 / 3.08, 1600 / 3.08);
    const bed = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), lam({ map: st })); bed.rotation.x = -Math.PI / 2; bed.position.set(0, -4.3, 30); SC.add(bed);
  }
  function terrRows(c, j0, j1) {
    const T = c.T, e = .45;
    for (let j = j0; j <= j1; j++) for (let i = 0; i < TV; i++) {
      const x = c.x0 + i * TST, z = c.z0 + j * TST, h = H(x, z), k = j * TV + i;
      const nx = H(x - e, z) - H(x + e, z), nz = H(x, z - e) - H(x, z + e), nl = Math.hypot(nx, 2 * e, nz), sl = Math.hypot(nx, nz) / (2 * e);
      T.pos[k * 3] = x; T.pos[k * 3 + 1] = h; T.pos[k * 3 + 2] = z; T.nor[k * 3] = nx / nl; T.nor[k * 3 + 1] = 2 * e / nl; T.nor[k * 3 + 2] = nz / nl; T.uv[k * 2] = x / 4; T.uv[k * 2 + 1] = -z / 4;
      if (h < -1.2) { T.aw[k * 3] = 1; T.ac[k * 4] = T.ac[k * 4 + 1] = T.ac[k * 4 + 2] = 1; continue; }
      const a = areaW(x, z);
      let sand = (1 - sstep(.5, .8, h)) * (1 - a.marsh);
      if (h < LAWN - .2 && sand < .9 && a.marsh < .3) { const rr = riverDist(x, z); if (rr[0] < riverW(rr[1]) + 1 || waterAt(x, z)) sand = .9; }
      const cvd = Math.hypot(x - CAVE.x, z - CAVE.z), rock = Math.max(sstep(.75, 1.4, sl), cvd < CAVE.r ? (1 - sstep(CAVE.r - 2.6, CAVE.r - 1, cvd)) * sstep(.1, .5, h) * .85 : 0);   // the cave islet is bare rock
      const hotK = sstep(HOT.r + 1.2, HOT.r + 5, Math.hypot(x - HOT.x, z - HOT.z));   // plain soft turf round the hot spring
      T.aw[k * 3] = sand; T.aw[k * 3 + 1] = rock * hotK;
      { const inl = islandInland(x, z), cvK = 1 - sstep(CV[2] - 4, CV[2] + 8, Math.hypot(x - CV[0], z - CV[1])), cape = inl < 22 && h > .85 ? sstep(.5, .6, fbm(x * .03 + 70, z * .03 + 31)) * (1 - sstep(10, 22, inl)) * (1 - a.town) : 0;
        const fur = Math.sin(z * 1.15 + x * .22), lit = Math.max(a.woods * (1 - a.birch * .5) * .74, a.marsh, a.field * (fur > 0 ? .95 : .1), a.pines * .4);
        T.aw[k * 3 + 2] = sand > .5 ? cvK : lit * (1 - sand * 2);
        T.ac[k * 4 + 3] = Math.max(sstep(2.8, 3.7, h) * .62, sstep(5.8, 6.6, h) * .9, cape * .8) * (1 - a.pines * .6) * (1 - a.woods) * hotK; }
      // ground colour by the kind of place: deep green under the woods, bright in the meadow, olive in the marsh, cool on the heights
      let r = 1, g = 1, b = 1; const tint = (w, tr, tg, tb) => { r += (tr - 1) * w; g += (tg - 1) * w; b += (tb - 1) * w; };
      tint(a.woods * (1 - a.birch), .5, .72, .46); tint(a.birch, 1.05, 1.1, .7); tint(a.pines, .5, .7, .64); tint(a.meadow, 1.34, 1.2, .5); tint(a.marsh, .52, .6, .3); tint(a.field, 1.3, 1.08, .55); tint(a.town * .8, 1.1, 1.1, .82);
      tint(sstep(2.6, 3.6, h), .86, .95, .86); tint(sstep(5.6, 6.6, h), .92, .98, 1.1);
      const n = 1 + (fbm(x * .06 + 40, z * .06 + 17) - .5) * .5 * (1 - a.town * .75);   /* village lawns are tidy and even */
      T.ac[k * 4] = r * n; T.ac[k * 4 + 1] = g * (1 + (n - 1) * .6); T.ac[k * 4 + 2] = b * n;
    }
  }
  const CV = D.STRANDS[1];
  const TINTS = ['#ffffff', '#fff4d8', '#ffe0d0', '#e8ffe0', '#fff0b0'], FCOL = ['#ff9ab8', '#ffe88a', '#ffffff', '#c8b0ff', '#ffb080'].map(c => new THREE.Color(c)), tmpM = new THREE.Matrix4(), tmpCol = new THREE.Color();
  const inst = (geo, mat, n, shadow) => { const m = new THREE.InstancedMesh(geo, mat, n); m.castShadow = !!shadow; m.receiveShadow = true; return m; };
  function chunkRng(c, salt) { let s = (Math.imul(c.cx + 977, 73856093) ^ Math.imul(c.cz + 331, 19349663) ^ salt) >>> 0; s = s % 2147483646 + 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
  function fillScatter(c) {
    const g = c.wild;
    // trees: one instanced trunk mesh for every kind (width, height, lean and bark colour per tree), and one crown mesh per crown shape
    if (c.trees.length) { const tm = inst(GEO.trunk, MAT.trunk, c.trees.length, 1);
      c.trees.forEach((t, i) => { const S = TREES[t.type] || TREES.broad; tm.setMatrixAt(i, M4(t.x, t.y, t.z, t.ry, t.s * S[0], t.s * S[1], t.s * S[0], 0, S[4])); tm.setColorAt(i, tmpCol.setRGB(S[5][0], S[5][1], S[5][2])); }); tm.computeBoundingSphere(); g.add(tm); }
    for (const [key, geo, mat, cap, ck] of [['canopy', GEO.canopy, leafMat, GEO.capL, 'capL'], ['pine', GEO.pine, pineMat, GEO.capP, 'capP'], ['willow', GEO.willow, leafMat, null], ['palm', GEO.palm, MAT.frond, GEO.capF, 'capF']]) {
      const list = c.trees.filter(t => (TREES[t.type] || TREES.broad)[7] === key); if (!list.length) continue;
      const m = inst(geo, mat, list.length, 1), cm = cap ? inst(cap, snowM(), list.length, 0) : null; if (cm) cm.visible = false;
      list.forEach((t, i) => { const S = TREES[t.type] || TREES.broad, T = S[6]; tmpM.copy(M4(t.x, t.y, t.z, t.ry, t.s * S[2], t.s * S[3], t.s * S[2], 0, S[4])); m.setMatrixAt(i, tmpM); if (cm) cm.setMatrixAt(i, tmpM);
        tmpCol.set(TINTS[t.tint]).multiplyScalar(t.shade); if (T) tmpCol.setRGB(tmpCol.r * T[0], tmpCol.g * T[1], tmpCol.b * T[2]); if (t.cool) tmpCol.setRGB(tmpCol.r * .78, tmpCol.g * .96, tmpCol.b * 1.12); m.setColorAt(i, tmpCol); });
      m.computeBoundingSphere(); g.add(m); if (cm) { cm.computeBoundingSphere(); g.add(cm); c[ck] = cm; } }
    if (c.rocks.length) { const rm = inst(GEO.rock, MAT.rock, c.rocks.length, 1); c.rocks.forEach((q, i) => { rm.setMatrixAt(i, M4(q.x, q.y, q.z, q.ry, q.s, q.s * q.sy, q.s)); rm.setColorAt(i, tmpCol.setScalar(q.shade)); }); rm.computeBoundingSphere(); g.add(rm); }
    // grass tufts: instanced crossed quads, placed by this square's own seed and coloured by the kind of ground (dune grass, reeds, moss, pale turf)
    { const r = chunkRng(c, 7), ms = [], cs = [];
      for (let i = 0; i < 270; i++) { const x = c.x0 + r() * CHS, z = c.z0 + r() * CHS, roll = r(), ry = r() * 3, s1 = r(), s2 = r(), h = H(x, z); if (h < .46) continue;
        const a = areaW(x, z), dune = h < .86 ? ringK(SANDS, x, z, .75) * (1 - a.marsh) : 0; if (h < .58 && dune <= 0) continue;
        let p = h < .8 ? Math.max(a.marsh * .9, dune * (h < .52 ? .1 : .3)) : Math.max(.56, a.meadow * .9) * (1 - a.field * .75) * (1 - a.town * .45) * (1 - a.pines * .3); if (h > UP - .5) p *= .8;
        if (roll > p || slope(x, z) > .5 || keepOut(x, z, .2)) continue; pathInfo(x, z); if (pdRoad < 1.6 || pdTrail < 1.1 || resv(x, z) < 1.1 || deckAt(x, z)) continue;
        const rr = riverDist(x, z); if (rr[0] < riverW(rr[1]) + 1.4 || PONDS.some(P => Math.hypot(x - P.x, z - P.z) < P.r + 1.2) || PUDDLES.some(P => Math.hypot(x - P.x, z - P.z) < P.r + .2)) continue;
        const tall = h < .8 ? 1.5 : a.meadow > .5 ? 1.15 : 1;
        ms.push(M4(x, h - .05, z, ry, .8 + s1 * .6, (.7 + s2 * .7) * tall, .8 + s1 * .6));
        cs.push(dune > 0 && h < .86 ? [3.4, 1.85, .9] : a.marsh > .4 ? [.62, .64, .3] : a.woods > .4 && a.birch < .3 ? [.55, .8, .55] : a.meadow > .4 ? [1.2, 1.15, .62] : h > UP - .5 ? [1.2, 1.1, .74] : a.field > .4 ? [1.4, 1.2, .6] : [1, 1, 1]); }
      if (ms.length) { const tm = new THREE.InstancedMesh(GEO.tuft, tuftMat, ms.length); ms.forEach((m, i) => { tm.setMatrixAt(i, m); tm.setColorAt(i, tmpCol.setRGB(cs[i][0], cs[i][1], cs[i][2])); }); tm.computeBoundingSphere(); g.add(tm); c.tufts = tm; c.tuftN = ms.length; } }
    if (c.flowers.length) { const fm = new THREE.InstancedMesh(GEO.flower, MAT.flower, c.flowers.length); c.flowers.forEach((f, i) => { fm.setMatrixAt(i, M4(f[0], f[3], f[1], f[2] * 2, 1, 1, 1)); fm.setColorAt(i, FCOL[f[2]]); }); fm.computeBoundingSphere(); g.add(fm); c.flowerM = fm; }
  }
  function stepChunk(c) {   // one small piece of work on one square
    if (c.job === 0) { c.T = { pos: new Float32Array(TV * TV * 3), nor: new Float32Array(TV * TV * 3), uv: new Float32Array(TV * TV * 2), aw: new Float32Array(TV * TV * 3), ac: new Float32Array(TV * TV * 4) }; terrRows(c, 0, 12); c.job = .3; }
    else if (c.job === .3) { terrRows(c, 13, 24); c.job = .6; }
    else if (c.job === .6) { terrRows(c, 25, TN); const T = c.T, geo = new THREE.BufferGeometry(); c.T = null;
      geo.setAttribute('position', new THREE.BufferAttribute(T.pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(T.nor, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(T.uv, 2));
      geo.setAttribute('aw', new THREE.BufferAttribute(T.aw, 3)); geo.setAttribute('ac', new THREE.BufferAttribute(T.ac, 4)); geo.setIndex(new THREE.BufferAttribute(TIDX.slice(), 1)); geo.computeBoundingSphere();
      const m = new THREE.Mesh(geo, terrainMat); m.receiveShadow = true; c.wild = new THREE.Group(); c.wild.add(m); c.job = 1; }
    else { fillScatter(c); c.g.add(c.wild); c.job = 3; alive++; pending--; look(c); }
  }
  function releaseChunk(c) {
    for (const o of c.wild.children) { if (o.isInstancedMesh) o.dispose(); else o.geometry.dispose(); }
    c.g.remove(c.wild); c.wild = null; c.tufts = c.flowerM = c.capL = c.capP = c.capF = null; c.job = 0; alive--; pending++;
  }
  function look(c) {   // season and quality: how much grass, whether flowers and snow caps show
    const s = env.season, low = quality !== 'high', caps = env.snowCover > .02;
    if (c.tufts) c.tufts.count = Math.max(1, Math.round(c.tuftN * (s === 3 ? .4 : 1) * (low ? (lite > 1 ? .3 : .5) : 1)));
    if (c.flowerM) { c.flowerM.visible = s !== 3; c.flowerM.count = Math.max(1, Math.round(c.flowers.length * (low ? (lite > 1 ? .4 : .6) : 1))); }
    if (c.capL) c.capL.visible = caps; if (c.capP) c.capP.visible = caps; if (c.capF) c.capF.visible = caps;
  }
  const viewR = () => SC.fog.far + 26 - (env.low || 0) * 22,   /* tilted to the horizon the lens stands well behind you, so ground this far out is already lost in the haze */ CAP = () => quality === 'high' ? 84 : lite > 1 ? 46 : lite ? 50 : 60;   // most squares of ground alive at once (high: the whole island fits; low: about what the shorter view needs)
  const todo = [];
  /* called every frame: show the squares in view distance, build the next few ahead (inside the time allowed), let go of far ones */
  function stream(fx, fz, ms) {
    const vis = viewR(), t0 = performance.now(); todo.length = 0;
    for (const c of chunkList) { const dx = Math.max(c.x0 - fx, 0, fx - c.x0 - CHS), dz = Math.max(c.z0 - fz, 0, fz - c.z0 - CHS), d = c.d = Math.hypot(dx, dz);
      c.g.visible = d < vis;
      if (c.job < 3) { if (d < vis + 40) todo.push(c); } else if (c.wild && d > vis + 76) releaseChunk(c); }
    if (alive > CAP()) { let far = null; for (const o of chunkList) if (o.wild && o.job === 3 && (!far || o.d > far.d)) far = o; if (far) releaseChunk(far); }
    if (!todo.length) { W.streamMs = 0; return; }
    todo.sort((a, b) => a.d - b.d); let n = 0;
    for (const c of todo) {
      if (c.job === 0 && alive >= CAP()) { let far = null; for (const o of chunkList) if (o.wild && o.job === 3 && (!far || o.d > far.d)) far = o; if (!far || far.d < c.d + 8) break; releaseChunk(far); }   // at the cap: the farthest square makes room, or the far ground waits
      while (c.job < 3) { if (c.d > 52 && n && performance.now() - t0 >= ms) { W.streamMs = performance.now() - t0; return; } stepChunk(c); n++; } }   // squares right round you (an arrival, a boat trip) are built at once
    W.streamMs = performance.now() - t0;
  }
  /* compile every material once, up front, so the first sight of a building never costs a long frame (call after game.js has finished changing materials) */
  function warm(renderer, camera) { if (!renderer || !renderer.compile || !SC) return; const vis = chunkList.map(c => c.g.visible), tv = town.map(g => g.visible);
    for (const c of chunkList) c.g.visible = true; for (const g of town) g.visible = true; try { renderer.compile(SC, camera); } catch (e) { console.error(e); }
    chunkList.forEach((c, i) => { c.g.visible = vis[i]; }); town.forEach((g, i) => { g.visible = tv[i]; }); }
  function readQuality() { try { return localStorage.getItem('nibblenook-quality') || (matchMedia('(pointer:coarse)').matches ? 'low' : 'high'); } catch (e) { return 'high'; } }   // the same rule game.js uses, until game.js calls setQuality itself
  /* viewpoints are real vistas: standing at Gull's Rest, the Cave Lookout or the Summit pushes the haze back (eased in and out).
     vista(true / false) forces it on or off; vista() hands it back to the automatic rule. W.vistaK says how far in it is (0..1). */
  let vistaK = 0, vistaOn = null;
  function vista(on) { vistaOn = on === undefined || on === null ? null : !!on; }
  function vistaStep(dt, f) { let want = vistaOn ? 1 : 0; if (vistaOn === null && f) for (const k of ['gullsRest', 'lookoutCave', 'summit']) { const s = SPOTS[k]; if (Math.hypot(f.x - s.x, f.z - s.z) < 6.5) want = 1; }
    vistaK += (want - vistaK) * Math.min(1, dt * 1.1); if (vistaK < .002) vistaK = 0; W.vistaK = vistaK; return vistaK; }
  /* setLite(0 | 1 | 2): on top of 'low', for devices that still struggle or run short of memory (game.js's automatic picture):
     1 = fewer squares of ground kept alive; 2 = fewer still, a slightly shorter view (the haze eases over) and thinner grass and flowers */
  function setLite(n) { n = quality === 'high' ? 0 : Math.max(0, Math.min(2, n | 0)); if (n === lite) return; lite = W.lite = n; lastLook = ''; }
  function setQuality(q, auto) { if (!auto) W.qualitySet = true; quality = q === 'high' ? 'high' : 'low'; W.quality = quality; if (quality === 'high') lite = W.lite = 0; for (const c of chunkList) if (c.wild && c.job === 3) look(c); }
  function near(kind, x, z, r) {   // trees ({x,z,s}), flowers ([x,z]) or lanterns ([x,z]) within r of a point
    const out = [], key = kind === 'trees' ? 'trees' : kind === 'flowers' ? 'fspots' : 'lanterns';
    for (let cx = Math.floor((x - r) / CHS); cx <= Math.floor((x + r) / CHS); cx++) for (let cz = Math.floor((z - r) / CHS); cz <= Math.floor((z + r) / CHS); cz++) { const c = chunks.get(cx * 4096 + cz); if (!c || !c[key]) continue;
      for (const o of c[key]) { const ox = o.x !== undefined ? o.x : o[0], oz = o.z !== undefined ? o.z : o[1]; if (Math.hypot(ox - x, oz - z) < r) out.push(o); } }
    return out;
  }

  function waterMaterial(color, opacity, rep) {
    const tx = TX.water.clone(); tx.needsUpdate = true; tx.repeat.set(rep, rep);
    return new THREE.MeshPhongMaterial({ map: tx, color, transparent: true, opacity, shininess: 50, specular: '#6a6050', depthWrite: false });
  }
  const SEA = 384, SEAC = SEA / 60, SEAP = 8.3333;   // the sea is one sheet that follows you, a cell at a time; its waves and ripples are worked out from world position so they never swim
  let seaGeo, seaBase;
  function buildWater() {
    seaGeo = new THREE.PlaneGeometry(SEA, SEA, 60, 60); seaGeo.rotateX(-Math.PI / 2); seaBase = seaGeo.attributes.position.array.slice();
    seaMat = waterMaterial('#5fb8cc', .86, SEA / SEAP); seaMesh = new THREE.Mesh(seaGeo, seaMat); seaMesh.position.y = 0; seaMesh.renderOrder = 1; seaMesh.frustumCulled = false; SC.add(seaMesh);
    // river ribbon following the centreline with per-vertex level, cut into lengths so each can be skipped when out of view
    const pts = []; for (let i = 0; i < RIVER.length - 1; i++) for (let k = 0; k < 8; k++) { const t = k / 8; pts.push([lerp(RIVER[i][0], RIVER[i + 1][0], t), lerp(RIVER[i][1], RIVER[i + 1][1], t)]); }
    pts.push(RIVER[RIVER.length - 1]);
    while (pts.length > 2 && islandInland(pts[pts.length - 2][0], pts[pts.length - 2][1]) < -4) pts.pop();
    riverMat = waterMaterial('#6cc6d6', .84, 1); riverMat.map.repeat.set(1, 1);
    let v = 0, pos = [], uv = [], idx = [];
    const flush = () => { if (idx.length) { const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); rg.setIndex(idx); rg.computeVertexNormals();
      const river = new THREE.Mesh(rg, riverMat); river.renderOrder = 1; scene.add(river); } };
    for (let i = 0; i < pts.length; i++) {
      const [x, z] = pts[i], [nx, nz] = pts[Math.min(i + 1, pts.length - 1)], [px, pz] = pts[Math.max(i - 1, 0)];
      let dx = nx - px, dz = nz - pz; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const w = riverW(z) + 1.6, y = riverLevel(z), n = pos.length / 3;
      pos.push(x - dz * w, y, z + dx * w, x + dz * w, y, z - dx * w); uv.push(0, v, 1, v);
      if (n) idx.push(n - 2, n, n - 1, n - 1, n, n + 1);
      if (n >= 46 && i < pts.length - 1) { flush(); pos = [x - dz * w, y, z + dx * w, x + dz * w, y, z - dx * w]; uv = [0, v, 1, v]; idx = []; }
      v += l / 4 * .5;
    }
    flush();
    pondMat = waterMaterial('#62b4a8', .86, 4); homePondMat = waterMaterial('#8fd0c8', .4, 2); const pond = new THREE.Mesh(new THREE.CircleGeometry(POND.r + 1.4, 36), pondMat); pond.rotation.x = -Math.PI / 2; pond.position.set(POND.x, POND.y, POND.z); pond.renderOrder = 1; scene.add(pond);
    lakeMat = waterMaterial('#6cc6e0', .86, 4); const lake = new THREE.Mesh(new THREE.CircleGeometry(LAKE.r + 1.4, 36), lakeMat); lake.rotation.x = -Math.PI / 2; lake.position.set(LAKE.x, LAKE.y, LAKE.z); lake.renderOrder = 1; scene.add(lake);
    reefMat = new THREE.MeshBasicMaterial({ color: '#7ff4e0', transparent: true, opacity: .3, depthWrite: false, map: TX.glow }); const reef = new THREE.Mesh(new THREE.CircleGeometry(REEF.r + 2, 32), reefMat); reef.rotation.x = -Math.PI / 2; reef.position.set(REEF.x, .1, REEF.z); reef.renderOrder = 2; scene.add(reef);
    // the hot spring on Cloudtop, with a little steam, and the marsh puddles
    hotMat = new THREE.MeshPhongMaterial({ color: '#9fe6dc', transparent: true, opacity: .8, shininess: 70, depthWrite: false }); const hot = new THREE.Mesh(new THREE.CircleGeometry(HOT.r + .7, 20), hotMat); hot.rotation.x = -Math.PI / 2; hot.position.set(HOT.x, HOT.y, HOT.z); hot.renderOrder = 1; scene.add(hot);
    for (let i = 0; i < 5; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.dot, color: '#ffffff', transparent: true, opacity: 0, depthWrite: false })); s.position.set(HOT.x + .01, HOT.y, HOT.z); s.userData = { p: i / 5, a: i * 2.4 }; scene.add(s); steam.push(s); }
    { const pd = PUDDLES.map(P => { const g = new THREE.CircleGeometry(P.r + .5, 14); g.rotateX(-Math.PI / 2); return { geo: g, m: M4(P.x, .53, P.z) }; });
      if (pd.length) { const half = pd.filter(p => p.m.elements[14] < 70), rest = pd.filter(p => p.m.elements[14] >= 70); for (const l of [half, rest]) if (l.length) { const m = new THREE.Mesh(merge(l), pondMat); m.renderOrder = 1; scene.add(m); } } }
    // waterfalls: over the terrace cliff, and off the edge of Cloudtop
    fallMat = new THREE.MeshLambertMaterial({ map: TX.fall, transparent: true, opacity: .9, emissive: '#2a4a55' }); fallMat.map.repeat.set(2, 1);
    for (const F of FALLS) { const fw = riverW(F.z - 1) * 2 + 1.2;
      const fall = new THREE.Mesh(new THREE.PlaneGeometry(fw, F.hi - F.lo + .4, 1, 4), fallMat); fall.position.set(F.x, (F.hi + F.lo) / 2 - .3, F.z + .35); fall.rotation.x = -.18; scene.add(fall);
      { const N = 14, sg = new THREE.BufferGeometry(), sp = new Float32Array(N * 3), ph = []; for (let i = 0; i < N; i++) ph.push([rnd(), (rnd() - .5) * fw * .85, rnd() * .8]);   // spray: one small cloud of points per fall
        sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); const pts = new THREE.Points(sg, new THREE.PointsMaterial({ map: TX.dot, color: '#ffffff', size: 1.7, transparent: true, opacity: .55, depthWrite: false })); pts.frustumCulled = false; pts.userData = { F, ph }; chunkAt(F.x, F.z + 1).g.add(pts); sprays.push(pts); } }
    W.falls = FALLS.map(F => ({ x: F.x, z: F.z })); W.fall = W.falls[0];
  }

  /* where every tree, rock and flower on the island stands: worked out once, from seeds, so everyone sees the same island.
     A tree is rolled, then dropped if something is in its way, so adding a building later moves nothing else. */
  function buildNature() {
    const spots = []; for (const k in SPOTS) { const s = SPOTS[k]; if (s && typeof s.x === 'number' && s.r) spots.push(s); } spots.push(...SPOTS.lane);
    const clearOf = (x, z, pad) => spots.every(s => Math.hypot(x - s.x, z - s.z) > s.r + pad && (!s.door || Math.hypot(x - s.door.x, z - s.door.z) > pad)) && !keepOut(x, z, pad * .6);
    /* Each kind of place grows its own trees: big deep-green broadleaves in Whisper Woods, pale birches in the groves, pines on the
       heights, wind-bent trees on the capes, willows along the lowland river, palms round Coral Cove. */
    const CELL = 4.4, cands = new Map(), GT = D.LANDMARKS.greatTree, SS = D.LANDMARKS.standingStone;
    const cand = (ci, cj) => { const key = ci * 4096 + cj; let q = cands.get(key); if (q) return q;
      const x = (ci + .5 + (h2(ci, cj) - .5) * .8) * CELL, z = (cj + .5 + (h2(ci + 911, cj - 577) - .5) * .8) * CELL, h = H(x, z), inl = islandInland(x, z); let p = 0, a = null, high = false, rv = false, cove = false;
      if (h >= .85 && inl > 9) { a = Object.assign({}, areaW(x, z)); high = h > UP - 1; const rr = riverDist(x, z); rv = !high && rr[0] < riverW(rr[1]) + 10 && a.marsh < .3; cove = inl < 24 && Math.hypot(x - CV[0], z - CV[1]) < CV[2] + 1;
        p = Math.max(high ? (h > TOP - 1 ? .42 : .5) : .44, Math.min(1, a.woods * 1.7) * .95, Math.min(1, a.pines * 1.7) * .9, rv ? .6 : 0, cove ? .56 : 0) * (1 - a.meadow * .88) * (1 - a.field) * (1 - a.town * .42); }
      q = { x, z, h, a, high, rv, cove, inl, pr: h2(ci * 7 + 3, cj * 13 + 5), on: h2(ci - 4001, cj + 2903) < p }; cands.set(key, q); return q; };
    for (let ci = Math.floor(BOUNDS.x0 / CELL); ci * CELL < BOUNDS.x1; ci++) for (let cj = Math.floor(BOUNDS.z0 / CELL); cj * CELL < BOUNDS.z1; cj++) {
      const q = cand(ci, cj); if (!q.on) continue; const x = q.x, z = q.z; let crowded = false;
      for (let a = -1; a <= 1 && !crowded; a++) for (let b = -1; b <= 1; b++) { if (!a && !b) continue; const o = cand(ci + a, cj + b); if (o.on && o.pr > q.pr && Math.hypot(o.x - x, o.z - z) < 3.5) { crowded = true; break; } }
      if (crowded || Math.hypot(x - GT.x, z - GT.z) < 7.5 || Math.hypot(x - SS.x, z - SS.z) < 5) continue;
      const rr = riverDist(x, z); if (rr[0] < riverW(rr[1]) + 3.5 || PONDS.some(P => Math.hypot(x - P.x, z - P.z) < P.r + 3) || Math.hypot(x - HOT.x, z - HOT.z) < HOT.r + 3 || slope(x, z) > .35 || deckAt(x, z)) continue;
      pathInfo(x, z); if (pdRoad < 2.8 || pdTrail < 2.2 || resv(x, z) < 2.2 || !clearOf(x, z, 3.5) || W.lanterns.some(l => Math.hypot(l[0] - x, l[1] - z) < 2.4)) continue;
      const u = h2(ci + 77, cj + 131), v = h2(ci - 59, cj + 17), w = h2(ci + 311, cj - 733), a = q.a; let type = 'broad';
      if (q.cove && a.woods < .3) type = 'palm';
      else if (a.pines > .4 ? u < .92 : q.h > TOP - 1 ? u < .85 : q.high ? u < .5 : a.woods < .4 && a.birch < .3 && u < .1) type = 'pine';
      else if (q.rv && a.woods < .5 && w < .8) type = 'willow';
      else if (q.inl < 21 && a.town < .2 && a.woods < .3 && (q.high || fbm(x * .03 + 70, z * .03 + 31) > .53)) type = 'bent';
      else if (a.birch > .3 ? w < .88 : a.woods > .4 ? w < .05 : w < .26) type = 'birch';
      const deep = type === 'broad' && a.woods > .4;
      const t = { x, z, y: q.h, s: (.85 + v * .5) * (deep ? 1.2 : type === 'palm' ? .9 : 1), kind: type === 'pine' ? 1 : 0, type, ry: type === 'bent' ? -.7 + u * .5 : u * 40, tint: Math.floor(h2(ci + 5, cj - 9) * 5), shade: (.82 + h2(ci - 31, cj + 47) * .18) * (deep ? .86 : 1), cool: type === 'pine' && q.high ? 1 : 0 };
      W.trees.push(t); chunkAt(x, z).trees.push(t); COLLIDERS.push({ x, z, r: .55 * t.s });
    }
    { const t = { x: GT.x, z: GT.z, y: H(GT.x, GT.z), s: 2.5, kind: 0, type: 'great', ry: 1.1, tint: 3, shade: .82, cool: 0 }; W.trees.push(t); chunkAt(t.x, t.z).trees.push(t); COLLIDERS.push({ x: t.x, z: t.z, r: 1.5 }); }   // the great old tree of Whisper Woods
    // Far Isle, out in the haze: a few pines nobody can reach yet
    for (const [dx, dz, s] of [[0, 0, 1.3], [-3, 1.5, 1], [2.6, -2, 1.1], [1, 3.2, .9], [-1.6, -3, .95]]) { const x = FAR.x + dx, z = FAR.z + dz; chunkAt(x, z).trees.push({ x, z, y: H(x, z), s, kind: 1, ry: dx, tint: 0, shade: .9 }); }
    const decks = (x, z, pad) => DECKS.some(d => x > d.x0 - pad && x < d.x1 + pad && z > d.z0 - pad && z < d.z1 + pad);
    for (const c of chunkList) { if (!c.land) continue; const r = chunkRng(c, 3);
      // rocks on the land
      for (let i = 0; i < 7; i++) { const x = c.x0 + r() * CHS, z = c.z0 + r() * CHS, roll = r(), s = .4 + r() * .8, ry = r() * 3, sh = .86 + r() * .14, h = H(x, z); if (h < .8 || islandInland(x, z) < 3) continue;
        const a = areaW(x, z), p = Math.max(h > UP - 1 ? .5 : .12, a.pines * .42, a.woods * .16) * (1 - a.town * .8) * (1 - a.meadow * .6) * (1 - a.field);
        if (roll > p || waterAt(x, z) || pathDist(x, z) < 2.2 || resv(x, z) < 2.2 || decks(x, z, 1) || !clearOf(x, z, 1.6) || slope(x, z) > .6) continue;
        c.rocks.push({ x, y: h + s * .25, z, s, sy: .65, ry, shade: sh }); if (s > .6) COLLIDERS.push({ x, z, r: s * .9 }); }
      // the bold coast: boulders and sea stacks along the rugged shores (the cliffs of the north, the headlands)
      for (let i = 0; i < 12; i++) { const x = c.x0 + r() * CHS, z = c.z0 + r() * CHS, s = .7 + r() * r() * 2.1, ry = r() * 6, sy = .7 + r() * .5, sh = .8 + r() * .2, inl = islandInland(x, z); if (inl < -5.5 || inl > 2.6) continue;
        const rug = z < cliffZ(x) + 5 ? .8 : fbm(x * .03 + 70, z * .03 + 31) > .55 ? .6 : 0;
        if (r() > rug || ringK(SANDS, x, z, .85) > 0 || decks(x, z, 9) || riverDist(x, z)[0] < 16 || Math.hypot(x - REEF.x, z - REEF.z) < REEF.r + 3 || Math.hypot(x - SPOTS.snorkel.x, z - SPOTS.snorkel.z) < 12 || c.rocks.some(q => Math.hypot(q.x - x, q.z - z) < (q.s + s) * .8)) continue;
        const h = H(x, z); c.rocks.push({ x, y: Math.max(h, -.7) + s * .18, z, s, sy, ry, shade: sh }); if (inl > -1.8) COLLIDERS.push({ x, z, r: s * .85 }); }
      // flowers: a sprinkle everywhere, thick in the meadows
      const meadow = D.AREAS.some(a => a.type === 'meadow' && Math.hypot(Math.max(c.x0 - a.x, 0, a.x - c.x0 - CHS), Math.max(c.z0 - a.z, 0, a.z - c.z0 - CHS)) < a.r);
      c.fspots = [];
      for (let i = 0, n = meadow ? 470 : 56; i < n; i++) { const x = c.x0 + r() * CHS, z = c.z0 + r() * CHS, roll = r(), ci = Math.floor(r() * 5), h = H(x, z); if (h < .85) continue;
        const a = areaW(x, z); if (i >= 56 && a.meadow < .25) continue;
        const p = Math.max(.1 + a.town * .16, a.meadow * .95) * (1 - a.woods * .35) * (1 - a.pines * .6) * (1 - a.field);
        if (roll > p || slope(x, z) > .4 || keepOut(x, z, .3)) continue; pathInfo(x, z); if (pdRoad < 1.5 || pdTrail < 1 || resv(x, z) < 1) continue;
        const rr = riverDist(x, z); if (rr[0] < riverW(rr[1]) + 1.5 || PONDS.some(P => Math.hypot(x - P.x, z - P.z) < P.r + 1.3) || Math.hypot(x - HOT.x, z - HOT.z) < HOT.r + 1.2 || deckAt(x, z)) continue;
        const dr = a.meadow > .3 ? fbm(x * .13 + 9, z * .13 + 2) : 0, f = [x, z, a.meadow > .3 ? (dr < .43 ? 1 : dr < .5 ? 2 : dr < .57 ? 0 : dr < .63 ? 3 : 1) : ci, h];   /* the meadow is buttercup yellow with drifts of white, pink and violet */ c.flowers.push(f); if (c.flowers.length % 4 === 1) { const sp = [x, z]; W.flowerSpots.push(sp); c.fspots.push(sp); } }
    }
    // lily pads on the pond
    const pads = []; for (let i = 0; i < 13; i++) { const a = rnd() * 6.28, r = 2 + rnd() * (POND.r - 2.5); const g = new THREE.CircleGeometry(.45 + rnd() * .25, 10, .3, 5.9); g.rotateX(-Math.PI / 2);
      pads.push({ geo: g, m: M4(POND.x + Math.cos(a) * r, POND.y + .02, POND.z + Math.sin(a) * r, rnd() * 6) }); }
    scene.add(new THREE.Mesh(merge(pads), lam({ color: '#5aa04a', side: THREE.DoubleSide })));
    // reeds in the marsh and round its puddles
    { let sd = 4411; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647, cols = ['#6a8a3a', '#7f9a44', '#5a7a34'].map(Cc), brown = Cc('#6a4a2a');
      for (let i = 0; i < 170; i++) { const M = D.MARSH[i % 3 ? 0 : 1], a = r() * 6.283, d = Math.sqrt(r()) * M[2] * .95, x = M[0] + Math.cos(a) * d, z = M[1] + Math.sin(a) * d, h = H(x, z);
        if (h > .75 || h < .35 || islandInland(x, z) < 8 || pathDist(x, z) < 1.6 || decks(x, z, .3) || riverDist(x, z)[0] < riverW(z) + .6) continue;
        for (let k = 0; k < 4; k++) { const hh = .9 + r() * .9, ox = (r() - .5) * .7, oz = (r() - .5) * .7; part('reed', new THREE.ConeGeometry(.05, hh, 4), M4(x + ox, h + hh / 2 - .05, z + oz, 0, 1, 1, 1, (r() - .5) * .25, (r() - .5) * .25), cols[k % 3]);
          if (k === 0) part('reed', new THREE.CylinderGeometry(.06, .06, .28, 5), M4(x + ox, h + hh - .05, z + oz), brown); } } }
    // fireflies near the pond at night (summer)
    const ffg = new THREE.BufferGeometry(), fp = []; for (let i = 0; i < 44; i++) fp.push(POND.x + (rnd() - .5) * 26, 1.2 + rnd() * 1.5, POND.z + (rnd() - .5) * 26);
    ffg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); ffg.userData.base = fp.slice();
    fireflies = new THREE.Points(ffg, new THREE.PointsMaterial({ map: TX.dot, color: '#fff2a0', size: .35, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); fireflies.visible = false; scene.add(fireflies);
  }

  /* tree kinds: trunk width, trunk height, crown width, crown height, lean, bark colour, crown tint (null = the tree's own), crown shape */
  const TREES = {
    broad: [1, 1, 1, 1, 0, [1, 1, 1], null, 'canopy'], birch: [.58, 1.42, .6, 1.24, 0, [4.2, 8.5, 17], [1.12, 1.16, .62], 'canopy'], bent: [.95, .78, 1.22, .6, .36, [.9, .85, .8], [.82, .9, .66], 'canopy'],
    great: [1.55, 1.05, 1.15, 1, 0, [.8, .74, .7], [.78, .96, .7], 'canopy'], pine: [1, 1, 1, 1, 0, [1, 1, 1], null, 'pine'], willow: [1.1, .85, 1, 1, 0, [.9, .9, .8], [1.05, 1.12, .6], 'willow'], palm: [.55, 1.7, 1, 1, .2, [1.5, 1.3, 1.05], [.9, 1.12, .7], 'palm']
  };

  /* ---------------- dressing: what makes each district its own place ----------------
     Everything here is small fixed scenery merged into each chunk's existing meshes (no new draw calls to speak of): ferns and
     mushrooms in Whisper Woods, cairns on the heights, driftwood on the strands, hay bales at West Point, fences, hedges and
     planters along village roads, signposts at the crossroads, the standing stone on North Cape, and three soft clouds of points
     (marsh mist, meadow pollen, waterfall spray). */
  function signBoards(x, z, lines) {   // a windswept signpost: one small painted picture for all its boards
    const y = H(x, z), n = lines.length, c = document.createElement('canvas'); c.width = 256; c.height = 64 * n; const g = c.getContext('2d');
    lines.forEach((t, i) => { const right = t.indexOf('\u2192') >= 0, left = t.indexOf('\u2190') >= 0, x0 = right ? 22 : 6, x1 = left ? 234 : 250, y0 = i * 64 + 7, y1 = i * 64 + 57, ym = i * 64 + 32;
      g.fillStyle = ['#f6e6b4', '#efe0c0', '#f2e2aa'][i % 3]; g.strokeStyle = '#7a4a28'; g.lineWidth = 4; g.beginPath();
      if (right) { g.moveTo(x0, y0); g.lineTo(x1 - 16, y0); g.lineTo(x1, ym); g.lineTo(x1 - 16, y1); g.lineTo(x0, y1); } else if (left) { g.moveTo(x1, y0); g.lineTo(x0 + 16, y0); g.lineTo(x0, ym); g.lineTo(x0 + 16, y1); g.lineTo(x1, y1); } else g.rect(x0 + 8, y0, x1 - x0 - 16, y1 - y0);
      g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#5a3a1a'; g.font = 'bold 25px "Trebuchet MS", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 128, ym + 2, 206); });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const w = 2.1, hh = w / 4 * n;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), lam({ map: t, alphaTest: .5, side: THREE.DoubleSide })); m.position.set(x + .08, y + 2.72 - hh / 2, z + .1); m.rotation.z = -.035; scene.add(m);
    part('trunk', Cy(.07, .1, 2.9, 6), M4(x, y + 1.42, z, 0, 1, 1, 1, 0, -.05)); COLLIDERS.push({ x, z, r: .35 });
  }
  function buildDressing() {
    const free = (x, z, r) => { const h = H(x, z); if (h < .82 || slope(x, z) > .4 || deckAt(x, z) || keepOut(x, z, r + .4)) return false; pathInfo(x, z); if (pdRoad < 1.5 + r || pdTrail < 1.1 + r) return false;
      const rr = riverDist(x, z); return rr[0] > riverW(rr[1]) + 2 + r && !collidersNear(x, z, r + .15).length; };
    const Dd = (s) => new THREE.DodecahedronGeometry(s, 1);
    // --- Whisper Woods: ferns and toadstools under the trees, and a fairy ring round the great old tree
    const fernG = new THREE.ConeGeometry(.17, 1, 3); fernG.translate(0, .5, 0); const fc = ['#2f7a3c', '#3c8a44', '#28683a'].map(Cc), stem = Cc('#f4ead6'), caps = ['#d8483a', '#e8a04a', '#c8443a', '#b88a5a'].map(Cc);
    const fern = (x, z, s) => { const y = H(x, z); for (let k = 0; k < 6; k++) part('flat', fernG, M4(x, y + .04, z, k * 1.05 + x, s, s, s * .32, 0, -1.05 - (k % 2) * .2), fc[k % 3]); };
    const shroom = (x, z, s, ci) => { const y = H(x, z); part('flat', Cy(.05 * s, .07 * s, .24 * s, 5), M4(x, y + .12 * s, z), stem); part('flat', new THREE.SphereGeometry(.17 * s, 7, 4, 0, 6.2832, 0, 1.5708), M4(x, y + .22 * s, z, 0, 1, .75, 1), caps[ci % 4]); };
    for (const t of W.trees) { const a = areaW(t.x, t.z); if (a.woods < .45 || a.birch > .3 || t.type === 'great') continue; const hs = h2(Math.round(t.x * 7), Math.round(t.z * 7)), an = hs * 40, d = 1.25 + t.s * .5;
      if (hs < .62) { const x = t.x + Math.cos(an) * d, z = t.z + Math.sin(an) * d; if (free(x, z, .2)) fern(x, z, .8 + hs * .7); }
      if (hs > .3) { const x = t.x + Math.cos(an + 2.3) * d * .9, z = t.z + Math.sin(an + 2.3) * d * .9; if (free(x, z, .2)) for (let k = 0; k < 3; k++) shroom(x + Math.cos(k * 2.1) * .3, z + Math.sin(k * 2.1) * .3, 1.1 + ((k + 1) * hs * 7 % 1) * .9, Math.floor(hs * 9) + (k ? 0 : 1)); } }
    { const T = D.LANDMARKS.greatTree; for (let k = 0; k < 11; k++) { const a = k / 11 * 6.283, x = T.x + Math.cos(a) * 3.6, z = T.z + Math.sin(a) * 3.6; shroom(x, z, 1.5 + (k % 3) * .4, k % 2 ? 0 : 2); } for (let k = 0; k < 5; k++) fern(T.x + Math.cos(k * 1.3 + .4) * 2.4, T.z + Math.sin(k * 1.3 + .4) * 2.4, 1.5); }
    // --- the heights: cairns beside the trails, a big one on the summit
    const cg1 = Cc('#a89c8a'), cg2 = Cc('#8f8474');
    const cairn = (x, z, s) => { const y = H(x, z); let yy = y; for (const [r, k] of [[.46, 0], [.36, 1], [.27, 2], [.18, 3]]) { part('flat', new THREE.DodecahedronGeometry(r * s, 0), M4(x + (k % 2 ? .05 : -.04) * s, yy + r * s * .45, z, k * 1.7 + x, 1, .6, 1), k % 2 ? cg1 : cg2); yy += r * s * .78; } COLLIDERS.push({ x, z, r: .5 * s }); };
    for (const p of D.TRAILS) { let acc = 9, side = 1; for (let i = 0; i < p.length - 1; i++) { const [ax, az] = p[i], len = Math.hypot(p[i + 1][0] - ax, p[i + 1][1] - az), ux = (p[i + 1][0] - ax) / len, uz = (p[i + 1][1] - az) / len;
      for (; acc < len; acc += 21) { side = -side; const x = ax + ux * acc - uz * 2.3 * side, z = az + uz * acc + ux * 2.3 * side; if (H(x, z) > UP - .8 && free(x, z, .5)) cairn(x, z, .9 + h2(Math.round(x), Math.round(z)) * .5); } acc -= len; } }
    { const s = SPOTS.summit; if (free(s.x + 2.6, s.z + 1.2, .8)) cairn(s.x + 2.6, s.z + 1.2, 1.9); }
    // --- North Cape: the standing stone, in a ring of small stones
    { const S = D.LANDMARKS.standingStone, y = H(S.x, S.z); part('rock', Dd(1), M4(S.x, y + 2.2, S.z, .5, .8, 2.7, .58, 0, .07), Cc('#d8d2c8')); COLLIDERS.push({ x: S.x, z: S.z, r: .95 });
      for (let k = 0; k < 7; k++) { const a = k / 7 * 6.283 + .3, x = S.x + Math.cos(a) * 3, z = S.z + Math.sin(a) * 3, r = .32 + (k % 3) * .1; part('rock', Dd(r), M4(x, H(x, z) + r * .4, z, k, 1, .7, 1)); } }
    // --- the strands: driftwood
    { let sd = 2207; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647, grey = Cc('#cdbfa8'), logG = new THREE.CylinderGeometry(.13, .18, 1, 6); let n = 0;
      for (let i = 0; i < 1400 && n < 52; i++) { const S = SANDS[i % SANDS.length], a = r() * 6.283, d = Math.sqrt(r()) * S[2], x = S[0] + Math.cos(a) * d, z = S[1] + Math.sin(a) * d, ry = r() * 6.283, len = 1.5 + r() * 1.6, h = H(x, z), inl = islandInland(x, z);
        if (h < .3 || h > .58 || inl < 2 || inl > 11 || blocked(x, z) || DECKS.some(q => x > q.x0 - 4 && x < q.x1 + 4 && z > q.z0 - 4 && z < q.z1 + 4) || Math.hypot(x - SPOTS.snorkel.x, z - SPOTS.snorkel.z) < 7 || riverDist(x, z)[0] < 14) continue;
        part('flat', logG, M4(x, h + .13, z, ry, 1, len, 1, 0, Math.PI / 2 - .04), grey); if (r() < .5) part('flat', logG, M4(x, h + .3, z, ry + 1.1, .6, len * .45, .6, 0, Math.PI / 2 - .55), grey); n++; } }
    // --- West Point: hay bales in the striped field
    { let sd = 911; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647, F = D.AREAS.find(a => a.type === 'field'), straw = Cc('#e2c468'), band = Cc('#b89040'); let n = 0;
      for (let i = 0; i < 200 && n < 8; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * F.r * .85, x = F.x + Math.cos(a) * d, z = F.z + Math.sin(a) * d, ry = r() * 3; if (!free(x, z, .95)) continue;
        const y = H(x, z); part('flat', Cy(.78, .78, 1.15, 12), M4(x, y + .76, z, ry, 1, 1, 1, 0, Math.PI / 2), straw); for (const o of [-.3, .3]) part('flat', Cy(.8, .8, .07, 12), M4(x + Math.cos(ry) * o, y + .76, z - Math.sin(ry) * o, ry, 1, 1, 1, 0, Math.PI / 2), band); COLLIDERS.push({ x, z, r: .85 }); n++; } }
    // --- the villages: clipped hedges at the Old Plaza and the harbour, picket fences on Makers' Row and Nook Lane, stone planters in Lantern Court
    { const white = Cc('#fbf6ea'), hedge = Cc('#3f7a34'), hedge2 = Cc('#58983f'), st = Cc('#d8d0c0'), soil = Cc('#6a4a34'), fl = ['#ff8ab0', '#ffe070', '#ffffff', '#c8a8ff', '#ff9a60'].map(Cc), pick = new THREE.BoxGeometry(.13, .64, .05);
      D.ROADS.forEach((p, ri) => { let acc = 7, side = ri % 2 ? 1 : -1;
        for (let i = 0; i < p.length - 1; i++) { const [ax, az] = p[i], len = Math.hypot(p[i + 1][0] - ax, p[i + 1][1] - az), ux = (p[i + 1][0] - ax) / len, uz = (p[i + 1][1] - az) / len, ry = -Math.atan2(uz, ux);
          for (; acc < len - 2; acc += 15.5) { side = -side; const mx = ax + ux * acc - uz * 2.45 * side, mz = az + uz * acc + ux * 2.45 * side, town = townAt(mx, mz); if (town < 0) continue;
            const kind = ['hedge', 'rope', 'picket', 'planter', 'picket'][town], L = kind === 'planter' ? 1.3 : 5.2; let ok = true;
            for (let s = -L / 2; s <= L / 2 + .01 && ok; s += .65) ok = free(mx + ux * s, mz + uz * s, .45);
            if (!ok) continue; const y = H(mx, mz);
            if (kind === 'hedge') { for (let k = 0; k < 7; k++) { const s = -L / 2 + .45 + k * (L - .9) / 6, bx = mx + ux * s, bz = mz + uz * s, r = .5 + ((k * 7 + ri) % 3) * .07; part('flat', new THREE.IcosahedronGeometry(r, 0), M4(bx, H(bx, bz) + r * .62, bz, k * 1.3, 1, .86, 1), k % 2 ? hedge : hedge2); if (k % 2) part('flat', Sp(.09, 5, 4), M4(bx + .1, H(bx, bz) + r * 1.3, bz + .2), fl[(k + ri) % 5]); } }
            else if (kind === 'rope') { const dkr = Cc('#3a2a1c'); for (let k = 0; k < 4; k++) { const s = -L / 2 + .2 + k * (L - .4) / 3, bx = mx + ux * s, bz = mz + uz * s; part('trunk', Cy(.13, .16, .82, 7), M4(bx, H(bx, bz) + .41, bz)); part('flat', Cy(.17, .17, .08, 7), M4(bx, H(bx, bz) + .84, bz), white); if (k) { const px = mx + ux * (s - (L - .4) / 6), pz = mz + uz * (s - (L - .4) / 6); part('flat', Bx((L - .4) / 3, .05, .05), M4(px, H(px, pz) + .56, pz, ry), dkr); } } }
            else if (kind === 'picket') { for (let s = -L / 2; s <= L / 2 + .01; s += .4) part('flat', pick, M4(mx + ux * s, H(mx + ux * s, mz + uz * s) + .34, mz + uz * s, ry), white); for (const dy of [.2, .48]) part('flat', Bx(L, .06, .04), M4(mx, y + dy, mz, ry), white); }
            else { part('flat', Bx(L, .5, .72), M4(mx, y + .25, mz, ry), st); part('flat', Bx(L - .2, .08, .52), M4(mx, y + .5, mz, ry), soil); for (let k = 0; k < 3; k++) { const s = (k - 1) * .36; part('flat', Sp(.15, 6, 5), M4(mx + ux * s, y + .68, mz + uz * s), fl[(k + ri) % 5]); } }
            for (let s = -L / 2 + .3; s <= L / 2 - .29; s += .7) COLLIDERS.push({ x: mx + ux * s, z: mz + uz * s, r: .44 }); }
          acc -= len; } }); }
    // --- Harbour Village: barrels and crates by the square
    { const S = SPOTS.harbour, wd = Cc('#b07a48'), wd2 = Cc('#d8a868'), hoop = Cc('#4a4a54');
      for (const [dx, dz, k] of [[-8.6, -3.2, 0], [8.4, 4.6, 1], [-4.4, 8.6, 2], [7.2, -6.6, 3]]) { const x = S.x + dx, z = S.z + dz; if (!free(x, z, 1)) continue; const y = H(x, z);
        part('wood', Cy(.42, .38, .9, 10), M4(x, y + .45, z), wd); for (const dy of [.2, .7]) part('flat', Cy(.44, .44, .06, 10), M4(x, y + dy, z), hoop);
        part('wood', Bx(.8, .7, .8), M4(x + .95, y + .35, z + .25, .4 + k), wd2); if (k % 2) part('wood', Bx(.6, .55, .6), M4(x + .9, y + .98, z + .22, .9), wd); else part('wood', Cy(.36, .33, .8, 10), M4(x + .2, y + .4, z + .9), wd2);
        COLLIDERS.push({ x: x + .45, z: z + .35, r: 1 }); } }
    // --- signposts at the crossroads
    for (const p of D.LANDMARKS.signposts) signBoards(p.x, p.z, p.boards);
    // --- air: a low mist over the marsh, pollen over the meadow (each one small cloud of points)
    const cloud = (cx, cz, n, spread, y0, y1, mat, seed) => { let sd = seed; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647, g = new THREE.BufferGeometry(), p = [];
      for (let i = 0; i < n; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * spread; p.push(cx + Math.cos(a) * d, y0 + r() * (y1 - y0), cz + Math.sin(a) * d); }
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.userData.base = p.slice(); const pts = new THREE.Points(g, mat); pts.frustumCulled = false; pts.visible = false; pts.userData = { x: cx, z: cz }; chunkAt(cx, cz).g.add(pts); return pts; };
    const mistM = new THREE.MeshBasicMaterial({ map: TX.dot, color: '#f2f8ee', transparent: true, opacity: 0, depthWrite: false });   // mist: soft flat patches just above the ground, one merged mesh per marsh
    D.MARSH.forEach((M, i) => { let sd = 77 + i; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647, qs = [];
      for (let k = 0; k < (i ? 6 : 13); k++) { const a = r() * 6.283, d = Math.sqrt(r()) * M[2] * .85, s = 9 + r() * 8, g = new THREE.PlaneGeometry(s, s * (.6 + r() * .4)); g.rotateX(-Math.PI / 2); qs.push({ geo: g, m: M4(Math.cos(a) * d, 1.15 + k * .04, Math.sin(a) * d, r() * 3) }); }
      const m = new THREE.Mesh(merge(qs), mistM); m.position.set(M[0], 0, M[1]); m.renderOrder = 3; m.visible = false; m.userData = { x: M[0], z: M[1] }; chunkAt(M[0], M[1]).g.add(m); air.mist.push(m); });
    const md = D.AREAS.find(a => a.type === 'meadow');
    air.pollen = cloud(md.x, md.z, 60, md.r * .9, 1.4, 3.4, new THREE.PointsMaterial({ map: TX.dot, color: '#fff6b0', size: .3, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }), 5);
  }
  const AIRC = { peak: new THREE.Color('#cfe4ff'), marsh: new THREE.Color('#c2d2bc'), woods: new THREE.Color('#9fc0a0'), meadow: new THREE.Color('#fff0c0') };
  /* air and light by district: tints the haze a little where you stand (eased, so crossing a border is smooth) and moves the mist, pollen and spray */
  function airUpdate(dt, f, night, oc, wx) {
    const a = areaW(f.x, f.z), h = H(f.x, f.z), k = Math.min(1, dt * .7), dim = 1 - night * .8;
    air.marsh += (a.marsh - air.marsh) * k; air.meadow += (a.meadow - air.meadow) * k; air.woods += (a.woods * (1 - a.birch) - air.woods) * k; air.peak += (sstep(5.4, 6.6, h) - air.peak) * k; air.high += (sstep(2.8, 3.8, h) - air.high) * k;
    const fc = SC.fog.color, mixTo = (c, w) => { if (w > .003) { fc.r += (c.r * dim - fc.r) * w; fc.g += (c.g * dim - fc.g) * w; fc.b += (c.b * dim - fc.b) * w; } };
    mixTo(AIRC.peak, air.peak * .34 + air.high * .1); mixTo(AIRC.marsh, air.marsh * .26); mixTo(AIRC.woods, air.woods * .16); mixTo(AIRC.meadow, air.meadow * .12 * (1 - oc));
    const wet = wx === 'rain' || wx === 'storm';
    for (const m of air.mist) { const on = m.parent.visible && Math.hypot(f.x - m.userData.x, f.z - m.userData.z) < 85; m.visible = on; if (!on) continue;
      const dawn = Math.max(0, 1 - Math.abs(env.hour - 6.5) / 2.5, 1 - Math.abs(env.hour - 19.5) / 2.5); m.material.opacity = (.2 + dawn * .2 + night * .08 + oc * .1) * (wet ? .5 : 1) * (1 - night * .5); m.position.x = m.userData.x + Math.sin(time * .05) * 2.5; m.position.z = m.userData.z + Math.cos(time * .037) * 2.5; }
    { const m = air.pollen, op = (env.season < 2 ? 1 : env.season === 2 ? .4 : 0) * (1 - night) * (wet ? 0 : 1) * .8, on = op > .02 && m.parent.visible && Math.hypot(f.x - m.userData.x, f.z - m.userData.z) < 70; m.visible = on;
      if (on) { m.material.opacity = op * (.75 + .25 * Math.sin(time * 1.3)); const p = m.geometry.attributes.position, b = m.geometry.userData.base; for (let i = 0; i < p.count; i++) p.setXYZ(i, b[i * 3] + Math.sin(time * .3 + i * 1.3) * 1.4, b[i * 3 + 1] + Math.sin(time * .5 + i * 2.1) * .5, b[i * 3 + 2] + Math.cos(time * .25 + i * .7) * 1.4); p.needsUpdate = true; } }
    for (const s of sprays) { const F = s.userData.F, on = s.parent.visible && Math.hypot(f.x - F.x, f.z - F.z) < 70; s.visible = on; if (!on) continue;
      const p = s.geometry.attributes.position, ph = s.userData.ph; for (let i = 0; i < p.count; i++) { const q = (ph[i][0] + time * (.35 + ph[i][2] * .25)) % 1; p.setXYZ(i, F.x + ph[i][1] * (1 + q * .4), F.lo - .25 + q * 1.5 + Math.sin(q * 3.14) * .5, F.z + 1.2 + q * 1.9); } p.needsUpdate = true; }
  }

  /* the island from far out: one coarse, hazy shape of the whole island, shown only when you are well out to sea (the Open Sea),
     where the real ground is beyond view. Its colour is the haze's colour with a little land in it. */
  let farIsle = null;
  function buildFar() {
    const ST = 8, nx = Math.floor((BOUNDS.x1 - BOUNDS.x0) / ST), nz = Math.floor((BOUNDS.z1 - BOUNDS.z0) / ST), pos = [], col = [], idx = [], id = new Int32Array((nx + 1) * (nz + 1)).fill(-1);
    const hh = (i, j) => { const x = BOUNDS.x0 + i * ST, z = BOUNDS.z0 + j * ST; let m = H(x, z); for (const [a, b] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) m = Math.max(m, H(x + a, z + b)); return m; };
    const vert = (i, j) => { const k = j * (nx + 1) + i; if (id[k] >= 0) return id[k]; const x = BOUNDS.x0 + i * ST, z = BOUNDS.z0 + j * ST, h = hh(i, j), tree = h > .9 ? 2.6 + fbm(x * .09, z * .09) * 3.4 : 0, hi = sstep(2.5, 7, h);
      pos.push(x, h < -.1 ? -1.5 : h * 1.25 + tree, z); const c = h < .7 ? [.95, .9, .7] : [.42 + hi * .12, .62 + hi * .04, .4 + hi * .2]; col.push(c[0], c[1], c[2]); return id[k] = pos.length / 3 - 1; };
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { if (Math.max(hh(i, j), hh(i + 1, j), hh(i, j + 1), hh(i + 1, j + 1)) < .05) continue; const a = vert(i, j), b = vert(i + 1, j), c = vert(i, j + 1), d = vert(i + 1, j + 1); idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeBoundingSphere();
    farIsle = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, transparent: true, opacity: 0, depthWrite: false })); farIsle.visible = false; farIsle.renderOrder = 0; farIsle.position.y = -.4; SC.add(farIsle);
  }
  function farUpdate(f, night) {
    if (!farIsle) return; const out = -islandInland(f.x, f.z), k = sstep(38, 64, out); farIsle.visible = k > .01; if (!farIsle.visible) return;
    const fc = SC.fog.color, m = farIsle.material; m.opacity = k * .9; m.color.setRGB(lerp(1, fc.r * 1.7, .72), lerp(1, fc.g * 1.7, .72), lerp(1, fc.b * 1.75, .72)).multiplyScalar(.62 + .38 * (1 - night));
  }

  function buildDecks() {
    for (const d of DECKS) {
      if (d.proj) continue;   /* a family project's deck is drawn with the project */
      if (d.bridge) {
        const arch = d.arch, style = d.style, zm = (d.z0 + d.z1) / 2, wd = d.z1 - d.z0;   // three bridges, three looks: red-railed by the plaza, rope and post at the marsh, old stone on the heights
        if (style === 'stone') { const st = Cc('#bdb5a6'), st2 = Cc('#d6cfc0');
          for (let x = d.x0 + .3; x < d.x1; x += .6) part('stone', new THREE.BoxGeometry(.62, .22, wd), M4(x, arch(x) - .03, zm), (Math.round(x * 3) & 1) ? st : st2);
          for (const zz of [d.z0 + .12, d.z1 - .12]) for (let x = d.x0 + .3; x < d.x1; x += .6) part('stone', new THREE.BoxGeometry(.6, .5, .26), M4(x, arch(x) + .3, zz), (Math.round(x * 3) & 1) ? st2 : st);
        } else { const red = style === 'red', rc = red ? Cc('#c8443a') : Cc('#3a2a1c');
          for (let x = d.x0 + .3; x < d.x1; x += .6) part('deck', new THREE.BoxGeometry(.55, .14, wd), M4(x, arch(x), zm));
          for (const zz of [d.z0 + .1, d.z1 - .1]) {
            for (let x = d.x0 + .3; x <= d.x1; x += 1.6) { if (red) { part('flat', new THREE.CylinderGeometry(.08, .08, .95, 6), M4(x, arch(x) + .47, zz), rc); part('flat', new THREE.SphereGeometry(.12, 6, 5), M4(x, arch(x) + .98, zz), Cc('#f0c850')); } else part('deckpost', new THREE.CylinderGeometry(.09, .1, 1.05, 6), M4(x, arch(x) + .5, zz)); }
            for (let x = d.x0 + .3; x < d.x1 - .3; x += .5) part('flat', new THREE.BoxGeometry(.52, red ? .09 : .05, red ? .1 : .05), M4(x + .25, arch(x + .25) + (red ? .78 : .82), zz), rc);
            if (red) for (let x = d.x0 + .3; x < d.x1 - .3; x += .5) part('flat', new THREE.BoxGeometry(.52, .06, .08), M4(x + .25, arch(x + .25) + .42, zz), rc); } }
      } else if (d.pts) {
        for (let i = 0; i < d.pts.length - 1; i++) { const [ax, az] = d.pts[i], [bx, bz] = d.pts[i + 1], len = Math.hypot(bx - ax, bz - az), ry = -Math.atan2(bz - az, bx - ax), ux = (bx - ax) / len, uz = (bz - az) / len;
          for (let s = (i ? .1 : -.4); s < len + .3; s += .6) part('deck', new THREE.BoxGeometry(.55, .14, d.w), M4(ax + ux * s, d.y, az + uz * s, ry));
          for (let s = .6; s < len; s += 2.4) for (const sd of [-1, 1]) { const x = ax + ux * s - uz * sd * (d.w / 2 - .12), z = az + uz * s + ux * sd * (d.w / 2 - .12); part('deckpost', new THREE.CylinderGeometry(.09, .11, 1.5, 6), M4(x, d.y - .35, z)); } }
      } else {
        for (let z = d.z0; z < d.z1; z += .6) part('deck', new THREE.BoxGeometry(d.x1 - d.x0, .16, .55), M4((d.x0 + d.x1) / 2, d.y, z + .3));
        for (let z = d.z0 + 1; z < d.z1; z += 2.2) for (const x of [d.x0 + .1, d.x1 - .1]) part('deckpost', new THREE.CylinderGeometry(.12, .14, 3, 6), M4(x, d.y - 1.2, z));
      }
    }
    // lanterns: the pier end, the squares, and one every so often along the main paths, on alternate sides
    lantern(PIER.x0 + .1, PIER.y, PIER.z1 - .6); lantern(PIER.x1 - .1, PIER.y, PIER.z1 - .6);
    for (const [x, z] of D.LANTERNS) lantern(x, H(x, z), z);
    const spots = []; for (const k in SPOTS) { const s = SPOTS[k]; if (s && typeof s.x === 'number') spots.push(s); } spots.push(...SPOTS.lane);
    for (const p of D.ROADS) { let acc = 14, side = 1;
      for (let i = 0; i < p.length - 1; i++) { const [ax, az] = p[i], len = Math.hypot(p[i + 1][0] - ax, p[i + 1][1] - az), ux = (p[i + 1][0] - ax) / len, uz = (p[i + 1][1] - az) / len;
        for (; acc < len; acc += 27) { side = -side; const x = ax + ux * acc - uz * 2 * side, z = az + uz * acc + ux * 2 * side, h = H(x, z);
          if (h < .8 || slope(x, z) > .3 || deckAt(x, z) || keepOut(x, z, 1.2) || riverDist(x, z)[0] < riverW(z) + 2.5 || W.lanterns.some(l => Math.hypot(l[0] - x, l[1] - z) < 11)) continue;
          if (spots.some(s => Math.hypot(x - s.x, z - s.z) < (s.r || 0) + 1.6 || (s.door && Math.hypot(x - s.door.x, z - s.door.z) < 2.2))) continue;
          pathInfo(x, z); if (pdRoad < 1.7 || pdTrail < 1.2) continue; lantern(x, h, z); }
        acc -= len; } }
  }
  const lanGeo = {};
  function lanternStyle(x, z) {   // each district has its own kind of lantern
    const t = townAt(x, z); if (t === 3) return 'paper'; if (t === 1 || deckAt(x, z)) return 'ship'; if (H(x, z) > UP - 1) return 'stone'; return 'post'; }
  function lantern(x, y, z, style) {
    style = style || lanternStyle(x, z); let gx = x, gy = y + 1.75; const dk = lanGeo.col || (lanGeo.col = Cc('#4a3020'));
    if (style === 'paper') {          // Lantern Court: a round paper lantern on a tall post
      part('trunk', Cy(.06, .08, 2.5, 6), M4(x, y + 1.25, z)); part('lamp', Sp(.27, 10, 7), M4(x, y + 2.12, z, 0, 1, 1.2, 1)); gy = y + 2.12;
      for (const dy of [1.78, 2.46]) part('flat', Cy(.15, .15, .07, 8), M4(x, y + dy, z), lanGeo.red || (lanGeo.red = Cc('#c8443a'))); part('cap', Cy(.19, .19, .06, 8), M4(x, y + 2.53, z));
    } else if (style === 'ship') {    // the harbour: a lamp hung from a bracket
      part('trunk', Cy(.07, .09, 2.4, 6), M4(x, y + 1.2, z)); part('flat', Bx(.72, .07, .07), M4(x + .3, y + 2.28, z), dk); part('flat', Bx(.03, .22, .03), M4(x + .6, y + 2.15, z), dk);
      part('lamp', Bx(.26, .32, .26), M4(x + .6, y + 1.9, z)); part('flat', new THREE.ConeGeometry(.24, .16, 4), M4(x + .6, y + 2.12, z, Math.PI / 4), lanGeo.blue || (lanGeo.blue = Cc('#35557a'))); part('cap', new THREE.ConeGeometry(.2, .11, 4), M4(x + .6, y + 2.18, z, Math.PI / 4)); gx = x + .6; gy = y + 1.9;
    } else if (style === 'stone') {   // the heights: a squat stone lantern
      const st = lanGeo.grey || (lanGeo.grey = Cc('#cfc8ba')); part('stone', Bx(.46, .86, .46), M4(x, y + .43, z), st); part('lamp', Bx(.36, .3, .36), M4(x, y + 1.02, z)); part('stone', Bx(.66, .13, .66), M4(x, y + 1.24, z), st);
      part('stone', new THREE.ConeGeometry(.36, .26, 4), M4(x, y + 1.43, z, Math.PI / 4), st); part('cap', new THREE.ConeGeometry(.33, .16, 4), M4(x, y + 1.52, z, Math.PI / 4)); gy = y + 1.02;
    } else {
      part('trunk', lanGeo.p || (lanGeo.p = new THREE.CylinderGeometry(.06, .08, 1.6, 6)), M4(x, y + .8, z)); part('lamp', lanGeo.b || (lanGeo.b = new THREE.BoxGeometry(.28, .34, .28)), M4(x, y + 1.75, z));
      part('flat', lanGeo.c || (lanGeo.c = new THREE.ConeGeometry(.25, .18, 4)), M4(x, y + 2.0, z, Math.PI / 4), dk); part('cap', lanGeo.s || (lanGeo.s = new THREE.ConeGeometry(.21, .13, 4)), M4(x, y + 2.06, z, Math.PI / 4));
    }
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: .0 })); glow.scale.set(2.2, 2.2, 1); glow.position.set(gx, gy, z);
    if (style === 'paper') glow.material.color.set('#ffc9a0');
    const ch = chunkAt(x, z), p = [x, z]; ch.g.add(glow); ch.lanterns.push(p);
    lanternGlows.push({ glow, box: { id: lanternGlows.length, material: MAT.lamp } }); COLLIDERS.push({ x, z, r: .3 }); W.lanterns.push(p);
  }

  /* ---------------- the new shops and services: plain stand-ins until their real outsides are built ----------------
     NNWorld.addBuilding(name, (group, spot, kit) => ...) replaces a stand-in: the group is placed at the spot (ground height),
     hides with distance, and the kit carries the shared materials and helpers. Register before the island is built. */
  const EXT = {};
  const EXTDONE = {};
  function addBuilding(name, fn) { EXT[name] = fn; EXTDONE[name] = false; if (built) placeExt(name); }
  function placeExt(name) { const s = place(name); if (!s || EXTDONE[name]) return false; EXTDONE[name] = true; const g = new THREE.Group(); g.position.set(s.x, H(s.x, s.z), s.z); chunkAt(s.x, s.z).g.add(g);
    try { EXT[name](g, SPOTS[name] || s, { MAT, TX, merge, M4, lam, fadeable, part, sign, lantern, snowCap, capGeo, hipGeo, gableGeo, H, addCollider: c => COLLIDERS.push(c) }); } catch (e) { console.error(e); } return true; }
  function buildStandIns() {
    const dark = Cc('#5a3a22'), cream = Cc('#fbf4e4'), stone = Cc('#d8d0c0');
    for (const k in D.STANDINS) { if (EXT[k]) { placeExt(k); continue; }
      const def = D.STANDINS[k], s = SPOTS[k], y = H(s.x, s.z), w = s.w, d = s.d, hh = def.h || 3.1, rh = def.rh || 1.9, zf = s.z + d / 2, wall = Cc(def.wall), roof = Cc(def.roof);
      part('stone', Bx(w + .5, .5, d + .5), M4(s.x, y + .05, s.z), stone); part('plank', Bx(w, hh, d), M4(s.x, y + hh / 2 + .1, s.z), wall);
      part('shingle', hipGeo(w + 1.1, d + 1.1, rh), M4(s.x, y + hh + .1, s.z), roof); capParts.push({ geo: hipGeo((w + 1.1) * .8, (d + 1.1) * .8, rh * .82), m: M4(s.x, y + hh + .1 + rh * .2, s.z) });
      part('flat', Bx(1.36, 2.24, .1), M4(s.x, y + 1.2, zf + .02), cream); part('flat', Bx(1.16, 2.1, .12), M4(s.x, y + 1.15, zf + .05), dark);
      part('flat', Bx(Math.min(w - .4, 3.2), .1, 1.1), M4(s.x, y + 2.52, zf + .5, 0, 1, 1, 1, .28), roof);                                   // a little awning in the roof's colour
      if (w >= 5.5) for (const sx of [-1, 1]) { const dx = sx * (w / 2 - 1.25); part('flat', Bx(1.16, 1.06, .08), M4(s.x + dx, y + 1.75, zf + .01), cream); part('win', Bx(1, .9, .1), M4(s.x + dx, y + 1.75, zf + .03)); }
      { const sw = Math.min(w - .2, 3.2); sign(s.x, y + hh + .12 + sw / 8, zf + .66, def.label, '#f6e6b4', '#7a4a28', sw); }   // a name board standing on the eave, where the high camera can read it
      const n = Math.max(1, Math.ceil(w / d - .15)), r = Math.max(d / 2, w / n / 2) * 1.05; for (let i = 0; i < n; i++) COLLIDERS.push({ x: s.x - w / 2 + (i + .5) * w / n, z: s.z, r }); }
    for (const k in EXT) if (!D.STANDINS[k]) placeExt(k);   // any other named place registered before the island was built (a bandstand, the ferry dock, a viewpoint...) gets its group too
  }

  /* ---------------- markers: plots for the family's projects, room-to-grow spots, benches, viewpoints ---------------- */
  function postSign(x, z, text, w = 2.2, bg = '#fff3d8', fg = '#6a4a2a') { const y = walkH(x, z); for (const dx of [-w * .38, w * .38]) part('trunk', Cy(.07, .07, 1.9, 6), M4(x + dx, y + .95, z - .04)); COLLIDERS.push({ x, z, r: .8 }); return sign(x, y + 1.55, z, text, bg, fg, w); }
  function stakes(x, z, w, d, col) { const c = Cc(col), y = H(x, z) + .62;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const px = x + sx * w / 2, pz = z + sz * d / 2; part('trunk', Cy(.06, .07, .9, 5), M4(px, H(px, pz) + .45, pz)); }
    for (const sz of [-1, 1]) part('flat', Bx(w, .05, .05), M4(x, y, z + sz * d / 2), c); for (const sx of [-1, 1]) part('flat', Bx(.05, .05, d), M4(x + sx * w / 2, y, z), c); }
  function buildMarkers() {
    const P = SPOTS.plots, G = SPOTS.grow;
    /* the seven family projects draw their own plots, planning sites and finished forms (see "family projects" below) */
    postSign(P.lampClimb.x + 2.1, P.lampClimb.z + 1.4, P.lampClimb.label, 1.7, '#ffe9a8', '#7a5a1a');
    { const p = G.mine, z = cliffZ(p.x) + .75, y = H(p.x, z + 1.2), dk = Cc('#1c1620');                                               // the Old Mine door, boarded up in the cliff face
      part('flat', Bx(2.3, 2.7, .5), M4(p.x, y + 1.3, z), dk); for (const sx of [-1, 1]) part('trunk', Cy(.14, .16, 2.9, 6), M4(p.x + sx * 1.25, y + 1.45, z + .3)); part('wood', Bx(3, .28, .34), M4(p.x, y + 2.9, z + .3));
      for (const [dy, rz] of [[1.1, .2], [1.8, -.16]]) part('wood', Bx(2.5, .2, .08), M4(p.x, y + dy, z + .3, 0, 1, 1, 1, 0, rz)); sign(p.x, y + 3.5, z + .5, p.label, '#e8e4ff', '#4a3a7a', 1.9); for (let x = p.x - 1.2; x <= p.x + 1.2; x += .8) COLLIDERS.push({ x, z: z + .1, r: .7 }); }
    { const p = G.hiddenCove, y = Math.max(H(p.x, p.z), 0); part('trunk', Cy(.07, .09, 1.6, 5), M4(p.x, y + .7, p.z, 0, 1, 1, 1, .12)); part('flat', Bx(.5, .3, .04), M4(p.x + .28, y + 1.3, p.z), Cc('#c8a8ff')); }
    G.lots.forEach((p, i) => { stakes(p.x, p.z, 4.6, 4.6, '#ffffff'); if (i === 1) postSign(p.x, p.z + 3.3, 'Room to grow', 2.5, '#e8e4ff', '#4a3a7a'); });
    for (const s of [SPOTS.nook, ...SPOTS.lane]) stakes(s.plot.x, s.plot.z, 2.8, 2.2, '#ffffff');
    // benches (they face south, towards the camera's usual side)
    const bw = Cc('#c89a64'), bd = Cc('#8a6240');
    for (const b of SPOTS.benches) { const y = H(b.x, b.z); part('wood', Bx(1.6, .1, .5), M4(b.x, y + .5, b.z), bw); part('wood', Bx(1.6, .45, .08), M4(b.x, y + .86, b.z - .24, 0, 1, 1, 1, -.12), bw);
      for (const sx of [-1, 1]) part('wood', Bx(.1, .5, .46), M4(b.x + sx * .68, y + .25, b.z), bd); COLLIDERS.push({ x: b.x - .4, z: b.z, r: .5 }, { x: b.x + .4, z: b.z, r: .5 }); }
    // viewpoints: a tall pole with a pennant
    for (const [k, text, col] of [['gullsRest', "Gull's Rest", '#e8604c'], ['summit', 'Cloudtop', '#4a7ac8'], ['lookoutCave', 'Cave Lookout', '#8a5ab8']]) { const s = SPOTS[k], y = walkH(s.x, s.z);
      part('trunk', Cy(.06, .08, 3.6, 6), M4(s.x, y + 1.8, s.z)); part('flat', new THREE.ConeGeometry(.34, 1, 3), M4(s.x + .52, y + 3.25, s.z, 0, 1, 1, .12, 0, -Math.PI / 2), Cc(col)); COLLIDERS.push({ x: s.x, z: s.z, r: .3 });
      sign(s.x, y + 1.5, s.z + .12, text, '#fff3d8', '#6a4a2a', 1.9); }
    // the Festival Green: a low stone dais where the bandstand will stand
    { const s = SPOTS.green, y = H(s.x, s.z); part('stone', Cy(2.7, 2.9, .34, 18), M4(s.x, y + .12, s.z), Cc('#e4dccb')); COLLIDERS.push({ x: s.x, z: s.z, r: 2.8 }); postSign(s.x + 4.6, s.z + 3.4, 'Festival Green', 2.7); }
    // the project board beside the Town Hall
    { const s = SPOTS.projectBoard, y = H(s.x, s.z); for (const dx of [-.8, .8]) part('trunk', Cy(.08, .08, 2, 6), M4(s.x + dx, y + 1, s.z)); part('wood', Bx(1.9, 1.1, .1), M4(s.x, y + 1.5, s.z)); capParts.push({ geo: Bx(2.0, .1, .2), m: M4(s.x, y + 2.1, s.z) });
      sign(s.x, y + 1.5, s.z + .07, 'Projects', '#ffe9a8', '#7a5a1a', 1.6); COLLIDERS.push({ x: s.x, z: s.z, r: .9 }); }
    // the hot spring: a ring of stones and a sign
    { let sd = 613; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 11; i++) { const a = i / 11 * 6.283 + r() * .3, d = HOT.r + .75 + r() * .3, x = HOT.x + Math.cos(a) * d, z = HOT.z + Math.sin(a) * d, s = .35 + r() * .3; part('rock', new THREE.DodecahedronGeometry(s, 1), M4(x, H(x, z) + s * .3, z, a, 1, .7, 1)); }
      COLLIDERS.push({ x: HOT.x, z: HOT.z, r: HOT.r + .5 }); postSign(HOT.x + .4, HOT.z - 4.4, 'Hot Spring', 2.1); }
    // the ferry dock
    { const d = W.FERRY; postSign(d.x1 + 1.9, d.z0 - .2, 'Ferry Dock', 2.3, '#e8e4ff', '#4a3a7a'); for (const x of [d.x0 + .14, d.x1 - .14]) part('deckpost', Cy(.13, .15, .6, 7), M4(x, d.y + .32, d.z1 - .5)); }
  }
  function buildSky() {
    skyMat = new THREE.ShaderMaterial({
      uniforms: { top: { value: new THREE.Color('#4f86c6') }, mid: { value: new THREE.Color('#9cc4e4') }, hor: { value: new THREE.Color('#ffd9a8') } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 hor; varying vec3 vP; void main(){ float y = vP.y; vec3 c = y > .18 ? mix(mid, top, smoothstep(.18,.8,y)) : mix(hor, mid, smoothstep(-.05,.18,y)); gl_FragColor = vec4(c,1.0);\n#include <colorspace_fragment>\n}',
      side: THREE.BackSide, depthWrite: false, fog: false
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 24, 16), skyMat); sky.renderOrder = -10; sky.frustumCulled = false; SC.add(sky); W.sky = sky;
    sunSpr = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glow, blending: THREE.AdditiveBlending, fog: false, depthWrite: false, transparent: true })); sunSpr.scale.set(60, 60, 1); SC.add(sunSpr);
    moonSpr = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glow, color: '#cfe0ff', blending: THREE.AdditiveBlending, fog: false, depthWrite: false, transparent: true })); moonSpr.scale.set(26, 26, 1); SC.add(moonSpr);
    const sg = new THREE.BufferGeometry(), sp = [];
    for (let i = 0; i < 700; i++) { const a = rnd() * Math.PI * 2, y = .1 + rnd() * .9, r = Math.sqrt(1 - y * y); sp.push(Math.cos(a) * r * 380, y * 380, Math.sin(a) * r * 380); }
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: '#ffffff', size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false })); SC.add(stars);
    { const g2 = new THREE.BufferGeometry(), p2 = []; let sd = 90210; const r2 = () => (sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0) / 4294967296;   // the faint stars, only drawn while the player looks up at the sky (game.js G.sky): a fuller field, thicker along one band
      for (let i = 0; i < 1100; i++) { const a = rnd() * Math.PI * 2, band = i % 3 === 0, y = band ? clamp(.55 + Math.sin(a * 1 + .6) * .38 + (rnd() - .5) * .22, .06, .99) : .05 + rnd() * .95, r = Math.sqrt(1 - y * y); p2.push(Math.cos(a) * r * 385, y * 385, Math.sin(a) * r * 385); }
      g2.setAttribute('position', new THREE.Float32BufferAttribute(p2, 3)); stars2 = new THREE.Points(g2, new THREE.PointsMaterial({ color: '#cfdcff', size: 1.5, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false })); stars2.visible = false; SC.add(stars2); }
    for (let i = 0; i < 14; i++) { const m = new THREE.SpriteMaterial({ map: TX.cloud, transparent: true, opacity: .7, fog: false, depthWrite: false });
      const s = new THREE.Sprite(m); const a = rnd() * Math.PI * 2, r = 140 + rnd() * 160; s.position.set(Math.cos(a) * r, 55 + rnd() * 50, Math.sin(a) * r); s.scale.set(90 + rnd() * 70, 40 + rnd() * 20, 1); s.userData.a = a; s.userData.r = r; SC.add(s); clouds.push(s); }
  }

  function buildBuildings() {
    const woodM = fadeable(lam({ map: TX.wood })), strawM = fadeable(lam({ map: TX.straw })), stoneM = fadeable(lam({ map: TX.stone })), roofM = fadeable(lam({ map: TX.roof })), darkM = fadeable(lam({ color: '#4a2e1a' }));
    const add = (geo, mat, x, y, z, ry = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
    // flatten ground under buildings is approximated: use the height at the centre
    // --- shop: round hut with a counter and awning
    { const s = SPOTS.shop, y = H(s.x, s.z);
      add(new THREE.CylinderGeometry(2.6, 2.75, 2.6, 10), woodM, s.x, y + 1.2, s.z);
      add(new THREE.ConeGeometry(3.6, 2.4, 10), strawM, s.x, y + 3.6, s.z, .2);
      capParts.push({ geo: new THREE.ConeGeometry(3.6 * .72, 2.4 * .72, 10), m: M4(s.x, y + 3.6 + 1.2 * .28 + .07, s.z, .2) }, { geo: new THREE.BoxGeometry(3.7, .1, 1.5), m: M4(s.x, y + 2.42, s.z + 3.0, 0, 1, 1, 1, .25) });
      add(new THREE.BoxGeometry(3.4, 1.0, .9), woodM, s.x, y + .5, s.z + 2.9);
      const aw = add(new THREE.BoxGeometry(3.8, .1, 1.6), lam({ color: '#e0704a' }), s.x, y + 2.35, s.z + 3.0); aw.rotation.x = .25;
      sign(s.x, y + 2.9, s.z + 2.65, 'Sell here', '#f6e6b4', '#7a4a28');
      for (const [dx, c] of [[-1.1, '#f2a35e'], [-.4, '#9fd6f0'], [.5, '#8cbf7a'], [1.2, '#e8604c']]) add(new THREE.BoxGeometry(.4, .3, .4), lam({ color: c }), s.x + dx, y + 1.15, s.z + 2.9);
      COLLIDERS.push({ x: s.x, z: s.z, r: 2.8 }, { x: s.x - 1.2, z: s.z + 2.9, r: .6 }, { x: s.x + 1.2, z: s.z + 2.9, r: .6 }, { x: s.x, z: s.z + 2.9, r: .6 }); }
    // --- museum: a stone hall with columns and a pediment, a red roof, and a glass dome over the Rotunda with a fish weathervane
    { const s = SPOTS.museum, y = H(s.x, s.z), K = grandKit(), R = K.REG, St = [], Wo = [], Rf = [], Gl = [], Bn = [], Vn = [], dk = new THREE.Color('#6a4630');
      const put = (list, geo, dx, dy, dz, o = {}) => list.push({ geo, m: M4(s.x + dx, y + dy, s.z + dz, o.ry || 0, o.sx || 1, o.sy || 1, o.sz || 1, o.rx || 0, o.rz || 0), c: o.c });
      put(St, Bx(10, 4.2, 8), 0, 2, 0); put(St, Bx(11, .5, 9), 0, .1, 0); put(St, Bx(9.6, .3, 1), 0, -.03, 5); put(St, Bx(10.4, .5, 1.4), 0, 4.4, 4.4); put(St, triGeo(10.4, 1.5), 0, 4.65, 5.1); put(St, triGeo(10.4, 1.5), 0, 4.65, 3.5, { ry: Math.PI }); put(St, Cy(1.85, 1.85, 1.2, 16), 0, 6.0, 0);
      for (const dx of [-3.6, -1.2, 1.2, 3.6]) { put(St, Cy(.32, .36, 3.8, 10), dx, 2.2, 4.4); put(St, Bx(.86, .18, .86), dx, 4.08, 4.4); put(St, Bx(.86, .22, .86), dx, .44, 4.4); }
      put(Rf, Cy(2.4, 6.4, 1.7, 4), 0, 4.95, 0, { ry: Math.PI / 4, sx: 1.12, sz: .88 }); put(Rf, gableGeo(11.2, 1.9, 1.62), 0, 4.64, 3.45);
      capParts.push({ geo: Cy(2, 5.3, 1.3, 4), m: M4(s.x, y + 5.21, s.z, Math.PI / 4, 1.12, 1, .88) }, { geo: gableGeo(11.2 * .78, 1.8, 1.62 * .78), m: M4(s.x, y + 4.64 + 1.62 * .22 + .06, s.z + 3.5) }, { geo: new THREE.SphereGeometry(1.84, 12, 3, 0, 6.2832, 0, .8), m: M4(s.x, y + 6.6, s.z) });
      // the entrance: tall arched glass doors, lit windows, banners
      put(Gl, K.archGeo(1.9, 3.1, R.B), 0, .35, 4.03); put(Wo, To(.95, .1, 14, Math.PI), 0, 2.5, 4.06, { c: dk }); for (const sx of [-1, 1]) put(Wo, Bx(.16, 2.15, .16), sx * 1.02, 1.42, 4.05, { c: dk });
      const win = (dx, dz, ry, w, h) => { put(Gl, K.archGeo(w, h, R.C), dx, 1.05, dz, { ry }); put(Wo, To(w / 2, .07, 10, Math.PI), dx, 1.05 + h - w / 2, dz, { ry, c: dk }); put(Wo, Bx(w + .16, .1, .2), dx, 1.02, dz, { ry, c: dk }); };
      for (const sx of [-1, 1]) { win(sx * 2.4, 4.02, 0, 1, 2.3); win(sx * 5.02, -1.9, sx * Math.PI / 2, 1.1, 2.4); win(sx * 5.02, 1.3, sx * Math.PI / 2, 1.1, 2.4); win(sx * 2.5, -4.02, Math.PI, 1.1, 2.4); put(Bn, K.bannerGeo(.56, 1.75, 2), sx * 4.46, 2.95, 4.08); }
      // the dome over the Rotunda
      for (let k = 0; k < 8; k++) { const a = k / 8 * 6.2832 + .3927; put(Gl, K.reUV(new THREE.CircleGeometry(.3, 12), K.sub(R.C, .45, .6)), Math.sin(a) * 1.87, 6.05, Math.cos(a) * 1.87, { ry: a }); put(Wo, To(.3, .05, 10), Math.sin(a) * 1.87, 6.05, Math.cos(a) * 1.87, { ry: a, c: dk }); put(Wo, To(1.8, .045, 8, Math.PI / 2), 0, 6.6, 0, { ry: k / 8 * 6.2832, c: dk }); }
      put(Wo, To(1.9, .09, 18), 0, 6.6, 0, { rx: Math.PI / 2, c: dk }); put(Wo, Sp(.14, 8, 6), 0, 8.42, 0, { c: dk }); put(Gl, K.domeGeo(1.8), 0, 6.6, 0);
      put(Vn, K.vaneGeo(), 0, 9.6, 0, { ry: .5 }); put(Vn, Cy(.52, .52, .07, 18), 0, 5.25, 5.13, { rx: Math.PI / 2 }); put(Vn, Sp(.2, 10, 6), 0, 5.25, 5.15, { sx: 1.5, sy: .8, sz: .3 }); put(Vn, new THREE.ConeGeometry(.17, .26, 4), -.36, 5.25, 5.16, { sz: .3, rz: -Math.PI / 2 });
      GR.museum = K.glass(); grandMesh(St, stoneM, 1); grandMesh(Rf, roofM, 1); grandMesh(Wo, K.woodM, 1); grandMesh(Gl, GR.museum, 0); grandMesh(Bn, K.bannerM, 0); grandMesh(Vn, new THREE.MeshPhongMaterial({ color: '#e0b860', shininess: 60, emissive: '#3a2600' }), 0);
      sign(s.x, y + 4.4, s.z + 5.15, 'Museum', '#fff3d8', '#6a4a2a');
      COLLIDERS.push({ x: s.x - 2.6, z: s.z, r: 4.1 }, { x: s.x + 2.6, z: s.z, r: 4.1 }); }
    // --- your nook: built by cabin() so it can be repainted (W.myCabin)
    W.myCabin = cabin(SPOTS.nook.x, SPOTS.nook.z, null, { name: 'Your Nook' });
    // --- notice board for the weekly tourney
    { const s = SPOTS.board, y = H(s.x, s.z);
      for (const dx of [-.8, .8]) add(new THREE.CylinderGeometry(.08, .08, 2, 6), lam({ map: TX.bark }), s.x + dx, y + 1, s.z);
      add(new THREE.BoxGeometry(1.9, 1.1, .1), woodM, s.x, y + 1.5, s.z); capParts.push({ geo: new THREE.BoxGeometry(2.0, .1, .2), m: M4(s.x, y + 2.1, s.z) });
      sign(s.x, y + 1.5, s.z + .07, 'Tourney', '#fff3d8', '#7a4a28', 1.6);
      COLLIDERS.push({ x: s.x, z: s.z, r: .9 }); }
  }
  function sign(x, y, z, text, bg, fg, w = 2.6) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
    g.fillStyle = bg; g.beginPath(); g.roundRect(4, 4, 248, 56, 14); g.fill(); g.strokeStyle = fg; g.lineWidth = 4; g.stroke();
    g.fillStyle = fg; g.font = 'bold 30px "Trebuchet MS", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 128, 34);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4), lam({ map: t, transparent: true })); m.position.set(x, y, z); scene.add(m); return m;
  }

  /* ---------------- house signs: one small board by each cabin's front path ----------------
     A cabin's sign rides in its style as `sign: { k, t, e }` (k = style 0..5, or -1 for no sign; t = a short line of the
     owner's own, empty for "<Name>'s Nook"; e = emblem 0..8). Whatever arrives is cleaned by signClean (family snapshots are
     not trusted): wrong types, long text or odd characters fall back to the default. Text is only ever painted on a canvas.
     One 256 x 256 sheet per sign: the front of the board, the back without words, and a strip of flat colours for the posts. */
  const SIGN = { MAX: 22, styles: ['Plank on a post', 'Hanging shingle', 'Painted shell', 'Carved driftwood', 'Lantern sign', 'Flower-box sign'], emblems: ['None', 'Fish', 'Shell', 'Star', 'Flower', 'Anchor', 'Heart', 'Crab', 'Moon'],
    LOOK: [
      { bg: '#e6c184', edge: '#5a3a22', fg: '#3a2414', sw: ['#8a6240', '#5a3a22', '#b88a54'] },
      { bg: '#2f5d4a', edge: '#f0d080', fg: '#ffe9a8', sw: ['#6a4a30', '#3a3a44', '#24483a'] },
      { bg: '#f8c4b8', edge: '#a85a5a', fg: '#6a2438', sw: ['#b89a78', '#5a3a22', '#e8a89a', '#fff', '#fff', '#fff', '#5aa04a', '#bdb6a8'] },
      { bg: '#d2c2a8', edge: '#7a6a58', fg: '#3e3024', sw: ['#9a8a74', '#5a4a3a', '#b8a890', '#fff', '#fff', '#fff', '#5aa04a', '#bdb6a8'] },
      { bg: '#2c3e66', edge: '#f0c060', fg: '#ffe9b0', sw: ['#4a3020', '#2a2a34', '#22304e', '#ffe0a0'] },
      { bg: '#fbf6ea', edge: '#4a8a4a', fg: '#2f5a2a', sw: ['#f6efe0', '#4a8a4a', '#8a6240', '#ff8ab0', '#ffe070', '#c8a8ff', '#4a8a3a'] }] };
  function signText(t) { if (typeof t !== 'string' || t.length > SIGN.MAX || !/^[\p{L}\p{N} .,!?'&-]+$/u.test(t)) return ''; return t.replace(/ +/g, ' ').trim(); }
  function signClean(raw) { const o = { k: 0, t: '', e: 0 }; if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return o;
    if (Number.isInteger(raw.k) && raw.k >= -1 && raw.k < SIGN.styles.length) o.k = raw.k; if (Number.isInteger(raw.e) && raw.e > 0 && raw.e < SIGN.emblems.length) o.e = raw.e; o.t = signText(raw.t); return o; }
  function signOwner(name, mine) {   // the default line: "<Name>'s Nook"
    if (mine) { let n = ''; try { n = (window.ONLINE && ONLINE.myName && ONLINE.myName()) || ''; } catch (e) {} return n && n !== 'Angler' ? String(n).slice(0, 16) + "'s Nook" : 'My Nook'; }
    return typeof name === 'string' && name ? name.slice(0, 24) : 'A Nook'; }
  function signEmblem(g, e, cx, cy, s, col, bg) {   // eight little one-colour pictures, each drawn in a box s wide round (cx, cy)
    const u = s / 100; g.save(); g.translate(cx, cy); g.scale(u, u); g.fillStyle = g.strokeStyle = col; g.lineCap = g.lineJoin = 'round'; g.beginPath();
    if (e === 1) { g.ellipse(-8, 0, 32, 20, 0, 0, 6.2832); g.moveTo(18, 0); g.lineTo(46, -22); g.lineTo(40, 0); g.lineTo(46, 22); g.closePath(); g.fill(); g.fillStyle = g.strokeStyle = bg; g.beginPath(); g.arc(-24, -5, 4.5, 0, 6.2832); g.fill(); }
    else if (e === 2) { g.moveTo(-10, 40); g.lineTo(-44, 2); for (let i = 0; i < 5; i++) { const a0 = Math.PI + i * Math.PI / 5, a1 = a0 + Math.PI / 5, am = (a0 + a1) / 2; g.quadraticCurveTo(Math.cos(am) * 56, 2 + Math.sin(am) * 54, Math.cos(a1) * 44, 2 + Math.sin(a1) * 42); } g.lineTo(10, 40); g.closePath(); g.fill();
      g.fillStyle = g.strokeStyle = bg; g.lineWidth = 3.5; g.beginPath(); for (let i = 1; i < 5; i++) { const a = Math.PI + i * Math.PI / 5; g.moveTo(0, 34); g.lineTo(Math.cos(a) * 40, 2 + Math.sin(a) * 38); } g.stroke(); }
    else if (e === 3) { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i & 1 ? 19 : 44; g.lineTo(Math.cos(a) * r, Math.sin(a) * r + 3); } g.closePath(); g.fill(); }
    else if (e === 4) { for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * 1.2566; g.moveTo(Math.cos(a) * 24 + 17, Math.sin(a) * 24); g.arc(Math.cos(a) * 24, Math.sin(a) * 24, 17, 0, 6.2832); } g.fill(); g.fillStyle = g.strokeStyle = bg; g.beginPath(); g.arc(0, 0, 9, 0, 6.2832); g.fill(); }
    else if (e === 5) { g.lineWidth = 9; g.arc(0, -30, 9, 0, 6.2832); g.moveTo(0, -21); g.lineTo(0, 38); g.moveTo(-20, -6); g.lineTo(20, -6); g.moveTo(-34, 8); g.quadraticCurveTo(-30, 38, 0, 38); g.quadraticCurveTo(30, 38, 34, 8); g.stroke(); }
    else if (e === 6) { g.moveTo(0, 38); g.bezierCurveTo(-58, -2, -36, -46, 0, -18); g.bezierCurveTo(36, -46, 58, -2, 0, 38); g.fill(); }
    else if (e === 7) { g.ellipse(0, 12, 32, 19, 0, 0, 6.2832); g.fill(); g.lineWidth = 6; g.beginPath(); for (const sx of [-1, 1]) { g.moveTo(sx * 24, 6); g.quadraticCurveTo(sx * 44, 2, sx * 36, -16); for (let j = 0; j < 3; j++) { g.moveTo(sx * (26 - j * 6), 24 + j * 3); g.quadraticCurveTo(sx * (42 - j * 5), 26 + j * 5, sx * (40 - j * 6), 40); } g.moveTo(sx * 9, -4); g.lineTo(sx * 10, -16); } g.stroke();
      g.beginPath(); for (const sx of [-1, 1]) { g.moveTo(sx * 36, -24); g.arc(sx * 36, -24, 14, sx > 0 ? -1.2 : -2.6, sx > 0 ? 5.7 - 1.2 : 5.7 - 2.6); g.closePath(); g.moveTo(sx * 10 + 5, -18); g.arc(sx * 10, -18, 5, 0, 6.2832); } g.fill(); }
    else if (e === 8) { g.arc(0, 0, 40, 0, 6.2832); g.fill(); g.fillStyle = g.strokeStyle = bg; g.beginPath(); g.arc(18, -10, 34, 0, 6.2832); g.fill(); }
    g.restore(); }
  /* paints one board in the box (x, y, w, h): its shape, its face, and (unless back) the emblem and the line */
  function signPaint(g, x, y, w, h, s, line, back) {
    const k = s.k >= 0 && s.k < SIGN.LOOK.length ? s.k : 0, L = SIGN.LOOK[k], p = 6; let A = [p + 10, p + 6, w - 2 * p - 20, h - 2 * p - 12];   // A = where the words go
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); g.lineJoin = 'round'; const pth = new Path2D();
    if (k === 1) { const b = h * .8; pth.moveTo(p + 12, p); pth.lineTo(w - p - 12, p); pth.quadraticCurveTo(w - p, p, w - p, p + 12); pth.lineTo(w - p, b); pth.quadraticCurveTo(w * .72, b + 2, w / 2, h - p); pth.quadraticCurveTo(w * .28, b + 2, p, b); pth.lineTo(p, p + 12); pth.quadraticCurveTo(p, p, p + 12, p); A = [p + 12, p + 8, w - 2 * p - 24, b - p - 12]; }
    else if (k === 2) { const cx = w / 2, cy = h * .6, rx = w / 2 - p - 4, ry = cy - p - 5, n = 7; pth.moveTo(cx - 26, h - p); pth.quadraticCurveTo(cx - rx * .8, h - p - 2, cx - rx, cy);
      for (let i = 0; i < n; i++) { const a1 = Math.PI + (i + 1) * Math.PI / n, am = a1 - Math.PI / n / 2; pth.quadraticCurveTo(cx + Math.cos(am) * (rx + 5), cy + Math.sin(am) * (ry + 9), cx + Math.cos(a1) * rx, cy + Math.sin(a1) * ry); }
      pth.quadraticCurveTo(cx + rx * .8, h - p - 2, cx + 26, h - p); A = [w * .14, h * .24, w * .72, h * .52]; }
    else if (k === 3) { const top = q => p + 7 + 3.5 * Math.sin(q / 21), bot = q => h - p - 7 + 3.5 * Math.sin(q / 16 + 1); pth.moveTo(p + 20, top(p + 20)); for (let q = p + 30; q <= w - p - 20; q += 10) pth.lineTo(q, top(q));
      pth.lineTo(w - p - 6, h * .3); pth.lineTo(w - p - 14, h * .46); pth.lineTo(w - p, h * .62); pth.lineTo(w - p - 20, bot(w - p - 20)); for (let q = w - p - 30; q >= p + 20; q -= 10) pth.lineTo(q, bot(q)); pth.lineTo(p, h * .6); pth.lineTo(p + 12, h * .42); pth.lineTo(p + 4, h * .26); A = [p + 22, p + 14, w - 2 * p - 44, h - 2 * p - 28]; }
    else pth.roundRect(p, p, w - 2 * p, h - 2 * p, k === 5 ? 18 : 10);
    pth.closePath(); g.fillStyle = L.bg; g.fill(pth); g.save(); g.clip(pth); g.globalAlpha = .16; g.strokeStyle = L.edge; g.lineWidth = 2;
    if (k === 3) { g.globalAlpha = .1; g.beginPath(); for (let i = 1; i < 5; i++) { const yy = h * i / 5; g.moveTo(p, yy); g.bezierCurveTo(w * .3, yy + 5, w * .7, yy - 5, w - p, yy); } g.stroke(); }
    if (k === 2) { g.beginPath(); for (let i = 1; i < 7; i++) { const a = Math.PI + i * Math.PI / 7; g.moveTo(w / 2, h - p); g.lineTo(w / 2 + Math.cos(a) * w * .5, h * .6 + Math.sin(a) * h * .6); } g.stroke(); }
    g.restore(); g.strokeStyle = L.edge; g.lineWidth = 5; g.stroke(pth);
    if (k === 1 || k === 4) { g.save(); g.globalAlpha = .55; g.lineWidth = 1.5; g.beginPath(); if (k === 4) g.roundRect(p + 7, p + 7, w - 2 * p - 14, h - 2 * p - 14, 6); else { g.moveTo(p + 9, p + 8); g.lineTo(w - p - 9, p + 8); } g.stroke(); g.restore(); }
    if (k === 0 && !back) { g.fillStyle = L.edge; for (const [nx, ny] of [[p + 9, p + 9], [w - p - 9, p + 9], [p + 9, h - p - 9], [w - p - 9, h - p - 9]]) { g.beginPath(); g.arc(nx, ny, 2.6, 0, 6.2832); g.fill(); } }
    if (k === 5 && !back) for (const [nx, c] of [[p + 15, '#ff8ab0'], [w - p - 15, '#ffc040']]) { g.fillStyle = c; for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(nx + Math.cos(i * 1.2566) * 4.5, p + 15 + Math.sin(i * 1.2566) * 4.5, 3.4, 0, 6.2832); g.fill(); } g.fillStyle = '#fff6c8'; g.beginPath(); g.arc(nx, p + 15, 2.4, 0, 6.2832); g.fill(); }
    if (!back) { let [ax, ay, aw, ah] = A; const e = s.e | 0;
      if (e > 0) { const es = Math.min(ah * .72, 50); if (k === 5) { ax += 16; aw -= 32; } if (line) { signEmblem(g, e, ax + es / 2, ay + ah / 2, es, L.fg, L.bg); ax += es + 6; aw -= es + 6; } else signEmblem(g, e, ax + aw / 2, ay + ah / 2, Math.min(ah, 76), L.fg, L.bg); }
      else if (k === 5) { ax += 20; aw -= 40; }
      if (line) { const F = sz => `bold ${sz}px "Trebuchet MS", "Baloo 2", sans-serif`, fit = ls => { let sz = Math.min(46, Math.floor(ah / (ls.length * 1.1))); for (; sz > 12; sz -= 2) { g.font = F(sz); if (Math.max(...ls.map(l => g.measureText(l).width)) <= aw) break; } return sz; };
        let ls = [line], sz = fit(ls); const sp = []; for (let i = 0; i < line.length; i++) if (line[i] === ' ') sp.push(i);
        if (sp.length && sz < 40) { const at = sp.reduce((a, b) => Math.abs(b - line.length / 2) < Math.abs(a - line.length / 2) ? b : a), two = [line.slice(0, at), line.slice(at + 1)], s2 = fit(two); if (s2 > sz) { ls = two; sz = s2; } }
        g.font = F(sz); g.fillStyle = L.fg; g.textAlign = 'center'; g.textBaseline = 'middle'; ls.forEach((l, i) => g.fillText(l, ax + aw / 2, ay + ah / 2 + (i - (ls.length - 1) / 2) * sz * 1.08 + 1, aw)); } }
    g.restore(); }
  /* where a cabin's sign stands (in the cabin's own measure, its front wall at z = 2.4): the first place in front of the house that is off the paths and clear of lamps,
     trees, the garden plot and the pond; further out when there is a porch, because the garden steps forward with it. The same for everyone, since the island is. */
  function signSpot(x, z, sc, porch, spot) {
    const f = porch ? 6.55 : 5, C = [[-2.3, f], [2.3, f], [-2.3, f + 1.4], [2.3, f + 1.4], [-3.8, f], [3.8, f], [-2.3, f + 2.8], [2.3, f + 2.8], [-4.7, f - 1.5], [4.7, f - 1.5]]; let best = null, bs = -1;
    for (const [lx, lz] of C) { const wz = z + lz * sc; let ok = true, d = 99;
      for (const dx of [-1.3, 0, 1.3]) { const wx = x + lx * sc + dx; if (paved(wx, wz)) ok = false; d = Math.min(d, pathDist(wx, wz)); }
      const wx = x + lx * sc; for (const c of COLLIDERS) if (c.r > 0 && Math.hypot(c.x - wx, c.z - wz) < c.r + 1.3) { ok = false; d = -1; break; }
      if (spot) for (const q of [spot.plot, spot.pond, spot.door && { x: spot.door.x, z: spot.door.z + 1.2 }]) if (q && Math.hypot(q.x - wx, q.z - wz) < 2.6) { ok = false; d = -1; }
      if (ok) return { x: lx, z: lz }; if (d > bs) { bs = d; best = { x: lx, z: lz }; } }
    return best; }
  /* the board, its posts and its snow, as one group: { g, tex, mat } */
  function signBuild(s, line) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256; const cg = c.getContext('2d'), L = SIGN.LOOK[s.k], k = s.k;
    signPaint(cg, 0, 0, 256, 120, s, line, false); signPaint(cg, 0, 120, 256, 120, s, line, true); for (let i = 0; i < 8; i++) { cg.fillStyle = L.sw[i] || L.sw[0]; cg.fillRect(i * 32, 240, 32, 16); }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const mat = lam({ map: tex, alphaTest: .5, emissive: new THREE.Color('#6a5a44'), emissiveMap: tex }); winMats.push(mat);   // like a window: a little of its own light by day, warmer after dark
    const K = kit(0, 0, 0), BW = 1.9, BH = BW * 120 / 256;
    const sw = (geo, i) => { const uv = geo.attributes.uv; for (let j = 0; j < uv.count; j++) uv.setXY(j, (i * 32 + 16) / 256, 8 / 256); return geo; };
    const P = (geo, i, px, py, pz, ry = 0, rx = 0, rz = 0) => K('sign', sw(geo, i), px, py, pz, null, ry, 1, 1, 1, rx, rz);
    const board = (bx, by, bz, tilt, slab, cw = .94) => { const f = new THREE.PlaneGeometry(BW, BH), b = new THREE.PlaneGeometry(BW, BH), fu = f.attributes.uv, bu = b.attributes.uv;
      for (let j = 0; j < fu.count; j++) { fu.setY(j, (136 + fu.getY(j) * 120) / 256); bu.setXY(j, 1 - bu.getX(j), (16 + bu.getY(j) * 120) / 256); }
      K('sign', f, bx, by, bz + .032, null, 0, 1, 1, 1, tilt); K('sign', b, bx, by, bz - .032, null, Math.PI, 1, 1, 1, tilt); if (slab) P(Bx(BW - .12, BH - .12, .05), 2, bx, by, bz, 0, tilt);
      if (cw) K('cap', Bx(BW * cw, .07, .15), bx, by + BH / 2 * Math.cos(tilt) + (cw < .9 ? -.03 : .02), bz + BH / 2 * Math.sin(tilt), null, 0, 1, 1, 1, tilt); };
    if (k === 1 || k === 4) { P(Cy(.08, .1, 2.45, 6), 0, -1.2, 1.225, 0); P(Bx(2.45, .09, .09), 1, -.02, 2.3, 0); for (const dx of [-.5, .7]) P(Bx(.03, .2, .03), 1, dx, 2.18, 0); board(.1, 1.66, 0, -.2, k === 4, 0); K('cap', Bx(2.4, .06, .13), -.02, 2.37, 0);
      if (k === 4) { P(Bx(.25, .28, .25), 3, -1.2, 2.6, 0); P(new THREE.ConeGeometry(.25, .2, 4), 1, -1.2, 2.84, 0, Math.PI / 4); K('cap', new THREE.ConeGeometry(.2, .12, 4), -1.2, 2.92, 0, null, Math.PI / 4); K.glow(-1.2, 2.6, 0); }
      else P(Sp(.12, 6, 5), 1, -1.2, 2.5, 0); }
    else if (k === 2) { P(Cy(.06, .08, .95, 6), 0, 0, .47, -.14); board(0, 1.05, 0, -.42, false, .42); P(new THREE.DodecahedronGeometry(.2, 0), 7, -.55, .1, .16); P(new THREE.DodecahedronGeometry(.14, 0), 7, .62, .07, .1); }
    else if (k === 3) { for (const sx of [-1, 1]) P(Cy(.07, .09, .95, 5), 0, sx * .62, .47, -.14, 0, 0, sx * -.08); board(0, .98, 0, -.42, false, .7); P(new THREE.DodecahedronGeometry(.18, 0), 7, -1, .09, .2); for (let i = 0; i < 3; i++) P(new THREE.ConeGeometry(.05, .4, 4), 6, .92 + i * .09, .2, .18 - i * .06, 0, 0, (i - 1) * .25); }
    else { const top = k === 5 ? 2.12 : 2; for (const sx of [-1, 1]) P(Cy(.07, .085, top, 6), 0, sx * .78, top / 2, -.1); board(0, k === 5 ? 1.62 : 1.5, 0, -.3, true);
      if (k === 5) { P(Bx(1.66, .24, .3), 2, 0, .98, .06); for (let i = 0; i < 7; i++) { P(Sp(.12, 5, 4), 3 + i % 3, -.66 + i * .22, 1.17 + (i & 1) * .04, .08); if (i < 6) P(Sp(.09, 4, 3), 6, -.55 + i * .22, 1.1, .17); } } }
    const grp = K.done({ sign: mat }); grp.userData.nnSign = 1; return { g: grp, tex, mat };
  }
  function signDrop(S) { if (!S) return; const i = winMats.indexOf(S.mat); if (i >= 0) winMats.splice(i, 1); dropGroup(S.g); S.tex.dispose(); S.mat.dispose(); }

  /* ---------------- cabins: yours and the family's, each painted its owner's way ---------------- */
  const CABIN = {
    wall: ['#b88858', '#f6e2bc', '#f4b8b0', '#b8d8f0', '#c0e4b0', '#e4c8f0', '#fff0a8', '#8a9ab0'], wallN: ['Timber', 'Cream', 'Blossom', 'Sky', 'Mint', 'Lilac', 'Butter', 'Slate'],
    roof: ['#a44c3c', '#4a7ac8', '#4a9a5a', '#e0a838', '#8a5ab8', '#4a4a54', '#e87a9a', '#d8c08a'], roofN: ['Clay', 'Harbour', 'Moss', 'Honey', 'Plum', 'Charcoal', 'Rose', 'Thatch'],
    door: ['#4a2e1a', '#c8443a', '#3f6fb0', '#4a8a4a', '#f0c040', '#f6f0e0', '#8a5aa8'], doorN: ['Walnut', 'Red', 'Blue', 'Green', 'Sunny', 'White', 'Violet'],
    gardenN: ['Lawn', 'Flower beds', 'Picket fence', 'Pumpkin patch', 'Beach garden', 'Lantern path']
  };
  function cabin(x, z, style, opt = {}) {
    const sc = opt.scale || 1, y = H(x, z), g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(sc); scene.add(g);
    const wallM = fadeable(lam({ map: TX.plank })), roofM = fadeable(lam({ map: TX.shingle })), doorM = fadeable(lam({ color: '#4a2e1a' })), stoneM = fadeable(lam({ map: TX.stone })), trimM = fadeable(lam({ color: '#f6efe0' }));
    const add = (geo, mat, px, py, pz, ry = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(px, py, pz); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; g.add(m); return m; };
    add(new THREE.BoxGeometry(5.6, 3, 4.8), wallM, 0, 1.4, 0);
    const r = add(new THREE.CylinderGeometry(.01, 4.4, 2.2, 4, 1), roofM, 0, 3.9, 0, Math.PI / 4); r.scale.set(1, 1, .82);
    const chim = add(new THREE.BoxGeometry(.7, 1.6, .7), stoneM, 1.6, 4.6, -.6);
    add(new THREE.BoxGeometry(1.4, 2.25, .1), trimM, 0, 1.08, 2.4); add(new THREE.BoxGeometry(1.2, 2.1, .12), doorM, 0, 1.05, 2.43);
    add(new THREE.SphereGeometry(.07, 8, 6), lam({ color: '#f0c850' }), .42, 1.05, 2.52);
    const winM = new THREE.MeshLambertMaterial({ color: '#ffe8a8', emissive: '#ffb860', emissiveIntensity: .25 }); winMats.push(winM);   // the windows glow warmer after dark and in winter
    for (const dx of [-1.8, 1.8]) { add(new THREE.BoxGeometry(1.16, 1.06, .08), trimM, dx, 1.7, 2.4); add(new THREE.BoxGeometry(1, .9, .1), winM, dx, 1.7, 2.42); }
    const capRoof = snowCap(capGeo('cab', () => merge([{ geo: new THREE.CylinderGeometry(.01, 4.4, 2.2, 4, 1), m: M4(0, 3.9 + 1.1 * .28 + .06, 0, Math.PI / 4, .72, .72, .82 * .72) }, { geo: new THREE.BoxGeometry(.82, .14, .82), m: M4(1.6, 5.46, -.6) }])), g, 0, 0, 0);   // the roof's and chimney's snow rise with them when the cabin grows a storey
    snowCap(capGeo('cabd', () => merge([{ geo: new THREE.BoxGeometry(1.5, .08, .16), m: M4(0, 2.24, 2.44) }])), g, 0, 0, 0);
    const garden = new THREE.Group(); g.add(garden);
    let sg = null, stepG = null, stepKey = '', porchOn = false, sgn = null, sgnKey = null, sgnRaw = null, sgnName = opt.name || 'Your Nook', sgnCols = null; const sgnAt = [null, null];
    const mine = x === SPOTS.nook.x && z === SPOTS.nook.z;
    /* the sign by the front path: rebuilt only when what it shows changes; it steps forward when a porch is built */
    const signSet = () => { const s = signClean(sgnRaw), line = s.t || signOwner(sgnName, mine), key = s.k < 0 ? '' : s.k + '|' + s.e + '|' + line;
      if (key !== sgnKey) { sgnKey = key; if (sgn) { signDrop(sgn); sgn = null; } if (key) { sgn = signBuild(s, line); g.add(sgn.g); } }
      if (!sgn) { if (sgnCols) colSet(sgnCols, false); return; }
      if (!sgnAt[+porchOn]) { const p = signSpot(x, z, sc, porchOn, SPOTS.lane.find(c => c.x === x && c.z === z) || (mine ? SPOTS.nook : null)); p.col = solid(x + p.x * sc, z + p.z * sc, .6); sgnAt[+porchOn] = p; (sgnCols || (sgnCols = [])).push(p.col); }
      const p = sgnAt[+porchOn]; colSet(sgnCols, false); p.col.r = p.col.R; sgn.g.position.set(p.x, (H(x + p.x * sc, z + p.z * sc) - y) / sc, p.z); sgn.g.scale.setScalar(1.35 / sc); };   // every sign is the same size, whatever the size of its cabin
    const api = { g, x, z, smoke: null,
      setName(text) { sgnName = text; signSet(); },
      setSign(raw) { sgnRaw = raw; signSet(); },
      sign: () => { const s = signClean(sgnRaw); return { k: s.k, t: s.t, e: s.e, def: signOwner(sgnName, mine), line: s.t || signOwner(sgnName, mine), at: sgn ? { x: x + sgn.g.position.x * sc, z: z + sgn.g.position.z * sc } : null }; },
      /* the outside home steps that change the cabin itself: a front porch (bench and lamp) and a second storey (taller, smoke from the chimney, a weathervane) */
      setSteps(st) { st = st || {}; const key = (st.porch ? 'p' : '') + (st.cottage ? 'c' : ''); if (key === stepKey) return; stepKey = key;
        if (stepG) { dropGroup(stepG); stepG = null; } api.smoke = null; porchOn = !!st.porch; const up = st.cottage ? 2.3 : 0;
        r.position.y = 3.9 + up; chim.position.y = 4.6 + up; capRoof.position.y = up; garden.position.z = porchOn ? 1.55 : 0; signSet();
        if (!key) return; const K = kit(0, 0, 0);
        if (st.porch) homePorch(K); if (st.cottage) api.smoke = homeStorey(K);
        stepG = K.done({ wall: wallM, trim: trimM, win: winM, roofc: roofM }, { trim: 1 }); g.add(stepG); },
      setStyle(s) { s = s || {}; sgnRaw = s.sign; signSet(); wallM.color.set(CABIN.wall[s.wall | 0] || CABIN.wall[0]); roofM.color.set(CABIN.roof[s.roof | 0] || CABIN.roof[0]); doorM.color.set(CABIN.door[s.door | 0] || CABIN.door[0]);
        while (garden.children.length) garden.remove(garden.children[0]);
        const k = s.garden | 0, put = (geo, col, px, py, pz, ry = 0, em) => { const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial(Object.assign({ color: col }, em ? { emissive: em, emissiveIntensity: .6 } : {}))); m.position.set(px, py, pz); m.rotation.y = ry; m.castShadow = true; garden.add(m); return m; };
        if (k === 1) for (const sd of [-1, 1]) { put(new THREE.BoxGeometry(1.7, .22, .6), '#7a5030', sd * 1.85, .1, 2.95); for (let i = 0; i < 5; i++) { put(new THREE.SphereGeometry(.14, 8, 6), ['#ff8ab0', '#ffe070', '#ffffff', '#c8a8ff', '#ff9a60'][i], sd * 1.85 + (i - 2) * .32, .42, 2.95); put(new THREE.CylinderGeometry(.02, .02, .24, 4), '#4a8a3a', sd * 1.85 + (i - 2) * .32, .28, 2.95); } }
        if (k === 2) { for (let i = -7; i <= 7; i++) if (Math.abs(i) > 1) { put(new THREE.BoxGeometry(.16, .7, .06), '#fbf6ea', i * .42, .35, 3.9); } for (const sd of [-1, 1]) put(new THREE.BoxGeometry(2.4, .08, .05), '#fbf6ea', sd * 1.9, .42, 3.92);
          for (const sd of [-1, 1]) for (let i = 0; i < 4; i++) put(new THREE.BoxGeometry(.06, .7, .16), '#fbf6ea', sd * 3.05, .35, 2.5 + i * .42); }
        if (k === 3) for (const [px, pz, r2] of [[-2.1, 3.2, .34], [-1.5, 3.6, .26], [1.7, 3.3, .3], [2.3, 3.7, .22], [2.5, 3.0, .18]]) { const p = put(new THREE.SphereGeometry(r2, 10, 8), '#e8842a', px, r2 * .8, pz); p.scale.y = .8; put(new THREE.CylinderGeometry(.03, .04, .12, 5), '#4a7a2a', px, r2 * 1.6, pz); }
        if (k === 4) { for (const [px, pz, c] of [[-2.2, 3.2, '#f6d8c0'], [-1.6, 3.7, '#f4a8a0'], [1.6, 3.5, '#fff6e6'], [2.3, 3.1, '#c8e0f0']]) put(new THREE.ConeGeometry(.2, .3, 7), c, px, .12, pz, 0).rotation.z = 1.2; const d = put(new THREE.CylinderGeometry(.09, .12, 1.6, 6), '#b89a78', 2.2, .25, 3.8); d.rotation.z = 1.45; put(new THREE.SphereGeometry(.5, 10, 6, 0, 6.3, 0, 1.2), '#e8604c', -2.3, 1.5, 3.6); put(new THREE.CylinderGeometry(.03, .03, 1.7, 5), '#f6f0e0', -2.3, .85, 3.6); }
        if (k === 5) for (const sd of [-1, 1]) for (let i = 0; i < 3; i++) { put(new THREE.CylinderGeometry(.04, .05, .6, 5), '#4a3020', sd * .95, .3, 2.9 + i * .8); put(new THREE.BoxGeometry(.2, .24, .2), '#ffe0a0', sd * .95, .7, 2.9 + i * .8, 0, '#ffb050'); }
      } };
    api.setStyle(style);
    COLLIDERS.push({ x: x - 1.4 * sc, z, r: 2.6 * sc }, { x: x + 1.4 * sc, z, r: 2.6 * sc });
    { const li = SPOTS.lane.findIndex(c => c.x === x && c.z === z), hk = x === SPOTS.nook.x && z === SPOTS.nook.z ? 'me' : li >= 0 ? li : null;   // your own nook and the family cabins on the lane take home steps
      if (hk !== null) { const h = homeOf(hk); h.cab = api; h.sc = sc; h.dirty = true; homesDirty = true; } }
    return api;
  }

  /* ---------------- the grand outsides (ninth pass): a shared kit for the museum and the Family Aquarium hall ----------------
     Each building is a handful of merged meshes: stone, timber, roof, one sheet of painted glowing glass, banners and a
     weathervane. The glass is one small painted atlas (aqua window, warm door, warm window, dome), used as its own glow map. */
  const inGrand = (x, z, pad = 0) => Math.abs(x - AQ.x) < AQ.hw + pad && Math.abs(z - AQ.z) < AQ.hd + pad;
  const offGrand = (x, z) => inGrand(x, z, .7) || pathDist(x, z, AQP) < 1.3;
  const Bx = (w, h, d) => new THREE.BoxGeometry(w, h, d), Cy = (a, b, h, n = 10) => new THREE.CylinderGeometry(a, b, h, n, 1), To = (r, t, n = 12, arc = 6.2832) => new THREE.TorusGeometry(r, t, 5, n, arc), Sp = (r, a = 10, b = 7) => new THREE.SphereGeometry(r, a, b);
  function flatGeo(v) { const g = new THREE.BufferGeometry(), n = v.length / 5, p = new Float32Array(n * 3), u = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { p[i * 3] = v[i * 5]; p[i * 3 + 1] = v[i * 5 + 1]; p[i * 3 + 2] = v[i * 5 + 2]; u[i * 2] = v[i * 5 + 3]; u[i * 2 + 1] = v[i * 5 + 4]; }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); g.computeVertexNormals(); return g; }
  const quad = (v, A, B, C, D) => v.push(...A, ...B, ...C, ...A, ...C, ...D);
  function hipGeo(w, d, h) { const a = w / 2, b = d / 2, r = Math.max(0, a - b), t = Math.hypot(b, h) * .5, v = [];   // a hipped roof: eaves at y = 0, ridge along x at y = h
    quad(v, [-a, 0, b, -a * .5, 0], [a, 0, b, a * .5, 0], [r, h, 0, r * .5, t], [-r, h, 0, -r * .5, t]);
    quad(v, [a, 0, -b, a * .5, 0], [-a, 0, -b, -a * .5, 0], [-r, h, 0, -r * .5, t], [r, h, 0, r * .5, t]);
    v.push(-a, 0, -b, -b * .5, 0, -a, 0, b, b * .5, 0, -r, h, 0, 0, t, a, 0, b, -b * .5, 0, a, 0, -b, b * .5, 0, r, h, 0, 0, t); return flatGeo(v); }
  function gableGeo(w, len, h) { const a = w / 2, t = Math.hypot(a, h) * .5, v = [];                               // a pitched roof: ridge along z from 0 to len
    quad(v, [-a, 0, 0, 0, 0], [-a, 0, len, len * .5, 0], [0, h, len, len * .5, t], [0, h, 0, 0, t]);
    quad(v, [a, 0, len, 0, 0], [a, 0, 0, len * .5, 0], [0, h, 0, len * .5, t], [0, h, len, 0, t]); return flatGeo(v); }
  const triGeo = (w, h) => flatGeo([-w / 2, 0, 0, 0, 0, w / 2, 0, 0, w * .4, 0, 0, h, 0, w * .2, h * .4]);
  let KIT = null;
  function grandKit() {
    if (KIT) return KIT;
    const cv = (w, h, paint) => { const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
    const grad = (g, x, y, w, h, stops) => { const gr = g.createLinearGradient(0, y, 0, y + h); stops.forEach(([o, c]) => gr.addColorStop(o, c)); g.fillStyle = gr; g.fillRect(x, y, w, h); };
    const atlas = cv(512, 512, g => {
      // A: a tall window on to the water (0..192)
      grad(g, 0, 0, 192, 512, [[0, '#e6feff'], [.38, '#78e0ee'], [1, '#1a86b6']]);
      g.fillStyle = 'rgba(255,255,255,.17)'; for (const [a, b] of [[30, 46], [96, 28], [150, 40]]) { g.beginPath(); g.moveTo(a, 0); g.lineTo(a + b, 0); g.lineTo(a + b - 70, 512); g.lineTo(a - 70 - b * .5, 512); g.fill(); }
      g.strokeStyle = 'rgba(14,92,104,.72)'; g.lineCap = 'round'; for (let i = 0; i < 7; i++) { const x = 14 + i * 27, hh = 90 + (i * 53) % 90; g.lineWidth = 7 + (i % 3) * 2; g.beginPath(); g.moveTo(x, 512); g.bezierCurveTo(x - 16, 512 - hh * .4, x + 18, 512 - hh * .7, x + (i % 2 ? 9 : -9), 512 - hh); g.stroke(); }
      g.fillStyle = 'rgba(16,72,96,.82)'; for (const [x, r] of [[30, 26], [98, 34], [162, 24]]) { g.beginPath(); g.ellipse(x, 518, r * 1.3, r, 0, 0, 7); g.fill(); }
      g.fillStyle = 'rgba(255,255,255,.6)'; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(20 + (i * 41) % 160, 110 + (i * 67) % 290, 2 + (i % 3), 0, 7); g.fill(); }
      // B: the warm glass doors (192..352)
      grad(g, 192, 0, 160, 512, [[0, '#fffbe0'], [.5, '#ffe69a'], [1, '#ffbe58']]);
      g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(272, 150, 60, 120, 0, 0, 7); g.fill();
      g.fillStyle = '#6a4226'; g.fillRect(268, 0, 8, 512); g.fillRect(192, 150, 160, 6); g.fillRect(192, 330, 160, 6); g.fillRect(192, 496, 160, 16); g.fillRect(228, 156, 4, 340); g.fillRect(312, 156, 4, 340);
      g.fillStyle = '#f0c850'; g.beginPath(); g.arc(258, 300, 5, 0, 7); g.arc(286, 300, 5, 0, 7); g.fill();
      // C: a warm lit window (352..512, top half)
      grad(g, 352, 0, 160, 256, [[0, '#fff8d8'], [1, '#ffcc70']]); g.fillStyle = '#6a4226'; g.fillRect(428, 0, 8, 256); g.fillRect(352, 96, 160, 7); g.fillRect(352, 176, 160, 7);
      // D: dome glass (352..512, bottom half): pale at the crown, sea-green at the rim
      grad(g, 352, 256, 160, 256, [[0, '#f4ffff'], [.5, '#a8ecf4'], [1, '#52c4dc']]); g.fillStyle = 'rgba(255,255,255,.3)'; for (let i = 0; i < 4; i++) g.fillRect(362 + i * 40, 256, 12, 256);
    });
    const fish = cv(512, 192, g => { for (const [x, y, s] of [[44, 40, 26], [150, 122, 36], [262, 58, 22], [334, 150, 26], [430, 88, 40], [92, 164, 17], [478, 30, 15], [214, 166, 19], [372, 34, 17]]) {
      g.fillStyle = `rgba(10,62,92,${.4 + (s % 7) * .03})`; g.beginPath(); g.ellipse(x, y, s, s * .4, 0, 0, 7); g.fill();
      g.beginPath(); g.moveTo(x + s * .8, y); g.lineTo(x + s * 1.5, y - s * .42); g.lineTo(x + s * 1.3, y); g.lineTo(x + s * 1.5, y + s * .42); g.fill();
      g.beginPath(); g.moveTo(x - s * .15, y - s * .36); g.lineTo(x + s * .35, y - s * .72); g.lineTo(x + s * .42, y - s * .3); g.fill(); } });
    fish.wrapS = THREE.RepeatWrapping;
    const banner = cv(512, 256, g => { ['#3f6fb0', '#c8443a', '#7a4aa8', '#2f8a6a'].forEach((col, i) => { const x = i * 128; g.save(); g.translate(x, 0);
      g.beginPath(); g.moveTo(8, 0); g.lineTo(120, 0); g.lineTo(120, 250); g.lineTo(64, 212); g.lineTo(8, 250); g.closePath(); g.fillStyle = col; g.fill(); g.save(); g.clip(); g.lineWidth = 12; g.strokeStyle = '#f4cf62'; g.stroke(); g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(8, 0, 40, 256); g.restore();
      g.fillStyle = '#ffdc78'; g.beginPath(); g.ellipse(60, 78, 30, 16, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(84, 78); g.lineTo(106, 62); g.lineTo(100, 78); g.lineTo(106, 94); g.fill(); g.fillStyle = col; g.beginPath(); g.arc(44, 74, 3.5, 0, 7); g.fill();
      g.strokeStyle = '#ffdc78'; g.lineWidth = 5; g.lineCap = 'round'; for (const yy of [132, 160]) { g.beginPath(); g.moveTo(30, yy); g.bezierCurveTo(46, yy - 14, 52, yy + 14, 64, yy); g.bezierCurveTo(78, yy - 14, 84, yy + 14, 98, yy); g.stroke(); }
      g.restore(); }); });
    const reg = (x, y, w, h) => [(x + 2) / 512, 1 - (y + h - 2) / 512, (x + w - 2) / 512, 1 - (y + 2) / 512];
    const REG = { A: reg(0, 0, 192, 512), B: reg(192, 0, 160, 512), C: reg(352, 0, 160, 256), D: reg(352, 256, 160, 256) };
    const sub = (R, a, b) => [R[0], R[1] + (R[3] - R[1]) * a, R[2], R[1] + (R[3] - R[1]) * b];
    const reUV = (g, R) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, R[0] + u.getX(i) * (R[2] - R[0]), R[1] + u.getY(i) * (R[3] - R[1])); return g; };
    const archGeo = (w, h, R) => { const s = new THREE.Shape(), r = w / 2; s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, h - r); s.absarc(0, h - r, r, 0, Math.PI, false); s.lineTo(-r, 0);
      const g = new THREE.ShapeGeometry(s, 8), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, R[0] + (p.getX(i) / w + .5) * (R[2] - R[0]), R[1] + p.getY(i) / h * (R[3] - R[1])); return g; };
    const domeGeo = r => reUV(new THREE.SphereGeometry(r, 18, 6, 0, 6.2832, 0, Math.PI / 2), REG.D);
    const bannerGeo = (w, h, i) => reUV(new THREE.PlaneGeometry(w, h), [i / 4 + .004, 0, (i + 1) / 4 - .004, 1]);
    const vaneGeo = () => merge([{ geo: Sp(.3, 12, 8), m: M4(.08, 0, 0, 0, 1.5, .8, .34) }, { geo: new THREE.ConeGeometry(.26, .42, 4), m: M4(-.52, 0, 0, 0, 1, 1, .3, 0, -Math.PI / 2) }, { geo: new THREE.ConeGeometry(.14, .26, 4), m: M4(.05, .28, 0, 0, 1, 1, .3) },
      { geo: Cy(.03, .03, .9, 5), m: M4(0, -.72, 0) }, { geo: Cy(.022, .022, 1.5, 5), m: M4(0, -.5, 0, 0, 1, 1, 1, 0, Math.PI / 2) }, { geo: new THREE.ConeGeometry(.07, .2, 5), m: M4(.84, -.5, 0, 0, 1, 1, 1, 0, -Math.PI / 2) }, { geo: Sp(.07, 6, 5), m: M4(0, -.5, 0) }]);
    const glass = () => fadeable(new THREE.MeshLambertMaterial({ map: atlas, color: '#c8c8c8', emissive: '#ffffff', emissiveMap: atlas, emissiveIntensity: .3 }));
    KIT = { atlas, fish, REG, sub, reUV, archGeo, domeGeo, bannerGeo, vaneGeo, glass, bannerM: fadeable(lam({ map: banner, alphaTest: .5, side: THREE.DoubleSide })), woodM: fadeable(lam({ map: TX.wood, vertexColors: true })) };
    return KIT;
  }
  const grandMesh = (parts, mat, shadow) => { const m = new THREE.Mesh(merge(parts), mat); m.castShadow = !!shadow; m.receiveShadow = shadow !== 0; scene.add(m); return m; };

  /* the Family Aquarium hall: stone and timber against the hillside north-west of the pavilion tank, tall windows on to the
     water, a warm arched doorway, a glass dome and a fish weathervane. Then the later family milestones (town 7 to 12). */
  const GR = { t: 0 };
  function buildGrand() {
    const K = grandKit(), ox = AQ.x, oz = AQ.z, yb = H(ox + AQ.ex, oz + 3.6) + .36, C = c => new THREE.Color(c), R = K.REG;
    const St = [], Wo = [], Rf = [], Gl = [], Fi = [], Bn = [], wood = C('#9a6846'), dark = C('#7a5034'), cream = C('#fff6e6'), grey = C('#c4bcae');
    const put = (list, geo, x, y, z, o = {}) => list.push({ geo, m: M4(ox + x, yb + y, oz + z, o.ry || 0, o.sx || 1, o.sy || 1, o.sz || 1, o.rx || 0, o.rz || 0), c: o.c });
    const F = AQ.hd, HW = AQ.hw, WH = 4.1, DY = WH + 2.3, EX = AQ.ex;                 // front wall z, half width, wall height, dome base; EX = where the entrance (and the dome over it) sits along the front
    // stone: plinth, steps, walls, gable, drum
    put(St, Bx(HW * 2 + .7, 1.8, F * 2 + .7), 0, -.9, 0, { c: grey }); put(St, Bx(3.4, .4, .4), EX, -.3, F + .55, { c: grey }); put(St, Bx(4, .4, .4), EX, -.42, F + .9, { c: grey });
    put(St, Bx(HW * 2, WH, F * 2), 0, WH / 2, 0, { c: cream }); put(St, triGeo(4.4, 1.7), EX, WH, F + .01, { c: cream }); put(St, Cy(1.75, 1.75, 1.8, 16), EX, WH + 1.4, 0, { c: cream });
    // timber frame
    for (const sx of [-1, 1]) { for (const sz of [-1, 1]) put(Wo, Bx(.22, WH, .22), sx * HW, WH / 2, sz * F, { c: dark });
      put(Wo, Bx(.17, WH, .12), EX + sx * 1.25, WH / 2, F + .03, { c: wood }); put(Wo, Bx(.12, 2.25, .14), EX + sx * 1.0, 1.125, F + .05, { c: dark }); put(Wo, Bx(2.8, .13, .12), EX + sx * 1.1, WH + .86, F + .08, { c: dark, rz: -sx * .658 }); }
    for (const px of [.225, 1.375, 2.525, 3.675]) put(Wo, Bx(.17, WH, .12), px, WH / 2, F + .03, { c: wood });
    put(Wo, Bx(HW * 2 + .1, .16, .14), 0, .08, F + .05, { c: dark }); put(Wo, Bx(HW * 2 + .2, .26, .2), 0, WH - .13, F + .06, { c: dark }); put(Wo, Bx(HW * 2 + .2, .26, .2), 0, WH - .13, -F - .06, { c: dark });
    for (const sz of [-1, 1]) put(Wo, Bx(.2, .26, F * 2 + .2), sz * (HW + .06), WH - .13, 0, { c: dark });
    put(Wo, To(.95, .09, 14, Math.PI), EX, 2.25, F + .07, { c: dark });
    const WB = .35, RH = 2.4, WW = .9, win = (x, z, ry) => { const o = { ry }, cs = Math.cos(ry), sn = Math.sin(ry), at = (dx, dy, dz) => [x + dx * cs + dz * sn, WB + dy, z - dx * sn + dz * cs];
      put(Gl, K.archGeo(WW, RH + WW / 2, R.A), ...at(0, 0, .01), o); put(Wo, To(WW / 2, .05, 10, Math.PI), ...at(0, RH, .05), { ry, c: dark });
      put(Wo, Bx(.05, RH, .05), ...at(0, RH / 2, .05), { ry, c: dark }); for (const hy of [.8, 1.6, RH]) put(Wo, Bx(WW, .05, .05), ...at(0, hy, .05), { ry, c: dark }); put(Wo, Bx(WW + .14, .09, .16), ...at(0, -.03, .07), { ry, c: wood });
      const u0 = (ry ? z : x) / 5; put(Fi, K.reUV(new THREE.PlaneGeometry(WW, RH), [u0 - WW / 10, .02, u0 + WW / 10, .98]), ...at(0, RH / 2, .03), o); };
    for (const wx of [-4.25, -.35, .8, 1.95, 3.1, 4.25]) win(wx, F, 0); for (const sx of [-1, 1]) for (const wz of [-1, 1]) win(sx * HW, wz, sx * Math.PI / 2);
    put(Gl, K.archGeo(1.9, 3.2, R.B), EX, 0, F + .02);
    const port = (x, y, z, ry, r) => { put(Gl, K.reUV(new THREE.CircleGeometry(r, 14), K.sub(R.A, .42, .72)), x, y, z, { ry }); put(Wo, To(r, .05, 12), x, y, z, { ry, c: dark }); };
    for (const px of [-3.6, -1.3, 1.3, 3.6]) port(px, 3.35, -F - .02, Math.PI, .4);
    for (let k = 0; k < 8; k++) { const a = k / 8 * 6.2832 + .3927; port(EX + Math.sin(a) * 1.77, WH + 1.72, Math.cos(a) * 1.77, a, .33); }
    put(Wo, To(1.8, .09, 18), EX, DY, 0, { rx: Math.PI / 2, c: dark }); for (let k = 0; k < 8; k++) put(Wo, To(1.7, .045, 8, Math.PI / 2), EX, DY, 0, { ry: k / 8 * 6.2832, c: dark });
    put(Wo, Sp(.14, 8, 6), EX, DY + 1.72, 0, { c: dark });
    // wall lanterns either side of the door
    for (const sx of [-1, 1]) { put(Wo, Bx(.06, .06, .34), EX + sx * 1.25, 1.98, F + .22, { c: dark }); put(Wo, new THREE.ConeGeometry(.17, .14, 4), EX + sx * 1.25, 1.95, F + .4, { ry: Math.PI / 4, c: dark }); put(Gl, K.reUV(Bx(.2, .26, .2), K.sub(R.C, .1, .3)), EX + sx * 1.25, 1.75, F + .4);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })); glow.position.set(ox + EX + sx * 1.25, yb + 1.75, oz + F + .45); scene.add(glow); lanternGlows.push({ glow, box: { id: sx, material: {} } }); }
    // roofs
    put(Rf, hipGeo(HW * 2 + 1, F * 2 + 1, 1.5), 0, WH, 0); put(Rf, gableGeo(4.9, 2.8, 1.9), EX, WH - .02, F - 2.45);
    capParts.push({ geo: hipGeo((HW * 2 + 1) * .8, (F * 2 + 1) * .8, 1.2), m: M4(ox, yb + WH + .37, oz) }, { geo: gableGeo(4.9 * .74, 2.7, 1.9 * .74), m: M4(ox + EX, yb + WH + .55, oz + F - 2.45) }, { geo: new THREE.SphereGeometry(1.74, 12, 3, 0, 6.2832, 0, .8), m: M4(ox + EX, yb + DY, oz) });
    // banners by the door
    put(Bn, K.bannerGeo(.62, 1.7, 0), EX - 1.25, 2.85, F + .24); put(Bn, K.bannerGeo(.62, 1.7, 1), EX + 1.25, 2.85, F + .24);
    const stoneM = fadeable(lam({ map: TX.stone, vertexColors: true })), roofM = fadeable(lam({ map: TX.shingle, color: '#b8814e', side: THREE.DoubleSide }));
    grandMesh(St, stoneM, 1); grandMesh(Wo, K.woodM, 1); grandMesh(Rf, roofM, 1); GR.glass = K.glass(); grandMesh(Gl, GR.glass, 0); grandMesh(Bn, K.bannerM, 0);
    const fm = grandMesh(Fi, fadeable(lam({ map: K.fish, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })), 0); fm.renderOrder = 3;
    GR.dome = K.glass(); const dm = new THREE.Mesh(K.domeGeo(1.7), GR.dome); dm.position.set(ox + EX, yb + DY, oz); scene.add(dm);
    GR.iron = lam({ color: '#6a5a4a' }); GR.gold = new THREE.MeshPhongMaterial({ color: '#ffd24a', shininess: 110, emissive: '#7a5200' });
    GR.vane = new THREE.Mesh(K.vaneGeo(), GR.iron); GR.vane.position.set(ox + EX, yb + DY + 2.9, oz); scene.add(GR.vane);
    const sg = sign(ox + EX, yb + WH + .44, oz + F + .1, 'Family Aquarium', '#f6d98a', '#5a3a1a', 2.4); sg.renderOrder = 4;
    for (const dx of [-2.8, -1.4, 0, 1.4, 2.8]) COLLIDERS.push({ x: ox + dx, z: oz, r: 2.2 }); for (const sx of [-1, 1]) for (const sz of [-1, 1]) COLLIDERS.push({ x: ox + sx * 4.05, z: oz + sz * 1.3, r: 1.05 }); for (let x = -HW - .1; x <= HW + .11; x += .5) COLLIDERS.push({ x: ox + x, z: oz + F + .15, r: .5 });   // the plinth along the front; the lowest step stays walkable
    W.aquaHall = { x: ox, z: oz, y: yb, hw: HW, hd: F, domeX: ox + EX, domeY: yb + DY };

    /* later milestones the family earns together (town[6..11]; the first six are built in buildPlaces) */
    const mk = () => { const g = new THREE.Group(); g.visible = false; chunkAt(ox, oz).g.add(g); town.push(g); return g; }, wput = (list, geo, x, y, z, o = {}) => list.push({ geo, m: M4(x, y, z, o.ry || 0, o.sx || 1, o.sy || 1, o.sz || 1, o.rx || 0, o.rz || 0), c: o.c });
    const unlit = new THREE.MeshBasicMaterial({ vertexColors: true }), ax = ox, ay = yb, az = oz, ex = ox + EX;
    { const g = mk(), P = [];                                                                               // 7: jelly lamps at the corners, and the windows shine brighter
      for (const sx of [-1, 1]) { const x = ax + sx * (HW + .32), y = ay + 3.1, z = az + F + .5; wput(P, Bx(.07, .07, .7), x, y + .42, z - .3, { c: C('#5a3a2a') }); wput(P, Cy(.012, .012, .2, 4), x, y + .32, z, { c: C('#5a3a2a') });
        wput(P, new THREE.SphereGeometry(.27, 12, 6, 0, 6.2832, 0, Math.PI / 2), x, y - .02, z, { c: C('#f4c4ff') }); wput(P, Sp(.15, 8, 6), x, y + .02, z, { c: C('#ffffff') });
        for (let k = 0; k < 6; k++) { const a = k / 6 * 6.2832; wput(P, Cy(.016, .01, .36 + (k % 2) * .16, 4), x + Math.cos(a) * .16, y - .2 - (k % 2) * .08, z + Math.sin(a) * .16, { c: C(k % 2 ? '#d49aff' : '#ffb8e8') }); } }
      g.add(new THREE.Mesh(merge(P), unlit)); }
    { const g = mk(), P = [], cc = ['#ff7a6a', '#ff9ab0', '#ffb070', '#f06a9a', '#ffd0a0', '#e85a70'];           // 8: a coral garden along the front
      for (const [cx, n] of [[ax - 4.36, 3], [ax + 2.05, 17]]) { const len = n * .31 + .2; wput(P, Bx(len + .1, .55, .46), cx, ay - .5, az + F + .6, { c: C('#a08468') }); wput(P, Bx(len, .08, .36), cx, ay - .21, az + F + .6, { c: C('#6a4a34') });
        for (let i = 0; i < n; i++) { const sx = n > 5 ? 1 : -1, x = cx - (n - 1) * .155 + i * .31, z = az + F + .6 + ((i * 7) % 3 - 1) * .07, col = C(cc[(i + (sx > 0 ? 2 : 0)) % 6]);
          if (i % 3 === 0) for (const [dx, hh, rz] of [[0, .5, 0], [-.09, .36, .5], [.09, .4, -.45]]) wput(P, Cy(.03, .055, hh, 5), x + dx, ay - .17 + hh / 2, z, { rz, c: col });
          else if (i % 3 === 1) wput(P, Sp(.15, 8, 6), x, ay - .08, z, { sy: .8, c: col }); else { wput(P, new THREE.ConeGeometry(.13, .34, 6), x, ay - .02, z, { rx: Math.PI, c: col }); wput(P, Sp(.06, 6, 5), x + .1, ay - .12, z + .08, { c: C('#8adf9a') }); } } }
      const m = new THREE.Mesh(merge(P), lam({ vertexColors: true })); m.castShadow = true; g.add(m); }
    { const g = mk(), P = [], lc = ['#ffd27a', '#ff9a6a', '#9fe8ff', '#fff2b0', '#ffb0d0'];                      // 9: paper lanterns strung along the eaves
      const run = (x0, z0, x1, z1, n, y) => { for (let k = 0; k < n; k++) { const u = (k + .5) / n, x = lerp(x0, x1, u), z = lerp(z0, z1, u), yy = y - Math.sin(u * Math.PI) * .3; wput(P, Sp(.13, 8, 6), x, yy, z, { sy: 1.25, c: C(lc[(k + n) % 5]) }); wput(P, Cy(.05, .05, .05, 6), x, yy + .17, z, { c: C('#5a3a2a') }); } };
      run(ax - HW - .5, az + F + .55, ex - 2.1, az + F + .55, 2, ay + WH - .12); run(ex + 2.1, az + F + .55, ax + HW + .5, az + F + .55, 10, ay + WH - .12); run(ax - HW - .55, az - F - .3, ax - HW - .55, az + F + .3, 5, ay + WH - .12);
      g.add(new THREE.Mesh(merge(P), unlit)); }
    { const g = mk(); GR.domeGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glow, color: '#8ff4ff', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0, fog: false })); GR.domeGlow.scale.set(8.5, 8.5, 1); GR.domeGlow.position.set(ex, ay + DY + .7, az); g.add(GR.domeGlow); }   // 10: the dome aglow
    { const g = mk(); GR.glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glow, color: '#fff4c0', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0, fog: false })); GR.glint.position.set(ex, ay + DY + 2.95, az); g.add(GR.glint); }   // 11: the gold weathervane (setTown swaps the metal)
    { const g = mk(), P = [], fc = ['#ff8ab0', '#ffe070', '#ffffff', '#c8a8ff', '#ff9a60', '#7fd8f0'], T = SPOTS.tank, top = [T.x, H(T.x, T.z) + 6.6, T.z], PZ = SPOTS.plaza;                // 12: the grand parade
      const line = (a, b, sag) => { const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(4, Math.round(len / .46)), ry = Math.atan2(b[2] - a[2], b[0] - a[0]);
        for (let k = 0; k < n; k++) { const u = (k + .5) / n; wput(P, new THREE.ConeGeometry(.19, .4, 3), lerp(a[0], b[0], u), lerp(a[1], b[1], u) - Math.sin(u * Math.PI) * sag - .2, lerp(a[2], b[2], u), { ry, rx: Math.PI, sz: .15, c: C(fc[k % 6]) }); } };
      const poles = [[ax - HW - .7, az + F + 6.6], [ax + HW + .7, az + F + 6.6]].map(([x, z]) => [x, H(x, z) + 4.7, z]), CT = SPOTS.court, brown = C('#8a6a4a');   /* strung from the hall to two tall poles on its forecourt, and from the pavilion top to four posts round Lantern Court: nothing longer than a few steps */
      for (const p of poles) wput(P, Cy(.08, .1, 4.7, 6), p[0], p[1] - 2.35, p[2], { c: brown });
      line([ax - HW - .4, ay + WH + .1, az + F + .5], poles[0], .5); line([ax + HW + .4, ay + WH + .1, az + F + .5], poles[1], .5); line([ex, ay + DY + .1, az + 1.75], poles[0], .8); line([ex, ay + DY + .1, az + 1.75], poles[1], .8); line(poles[0], poles[1], .7);
      for (const [dx, dz] of [[-6.3, -5.4], [6.3, -5.4], [6.3, 5.6], [-6.3, 5.6]]) { const x = CT.x + dx, z = CT.z + dz, y = H(x, z); wput(P, Cy(.07, .09, 3.6, 6), x, y + 1.8, z, { c: brown }); line(top, [x, y + 3.5, z], .7); }
      const pm = new THREE.Mesh(merge(P), lam({ vertexColors: true, side: THREE.DoubleSide })); g.add(pm);
      const N = 110, cg = new THREE.BufferGeometry(), cp = new Float32Array(N * 3), cl = new Float32Array(N * 3), tc = new THREE.Color(); let sd = 5; const rr = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < N; i++) { cp.set([(rr() - .5) * 26, rr() * 11, (rr() - .5) * 22], i * 3); tc.set(fc[i % 6]); cl.set([tc.r, tc.g, tc.b], i * 3); }
      cg.setAttribute('position', new THREE.BufferAttribute(cp, 3)); cg.setAttribute('color', new THREE.BufferAttribute(cl, 3));
      GR.confetti = new THREE.Points(cg, new THREE.PointsMaterial({ map: TX.dot, vertexColors: true, size: .24, transparent: true, opacity: .95, depthWrite: false })); GR.confetti.frustumCulled = false; GR.confetti.position.set(ox + 2, 1, oz + 9); g.add(GR.confetti);
      GR.fire = []; for (let i = 0; i < 4; i++) { const fg = new THREE.BufferGeometry(), n = 90, dir = []; for (let k = 0; k < n; k++) { const a = rr() * 6.283, b = Math.acos(2 * rr() - 1), sp = k % 3 ? 1 : .55; dir.push(Math.sin(b) * Math.cos(a) * sp, Math.cos(b) * sp, Math.sin(b) * Math.sin(a) * sp); }
        fg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); const pts = new THREE.Points(fg, new THREE.PointsMaterial({ map: TX.dot, color: fc[i], size: 1.5, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); pts.frustumCulled = false; pts.userData = { dir, t: 9, wait: .5 + i * .8 }; g.add(pts); GR.fire.push(pts); } }
  }
  function updateGrand(dt, night, oc) {
    if (!GR.glass) return; const t = GR.t += dt, lv = W.townLevel | 0, lit = clamp(night * 1.3 + oc * .4 + (env.snowCover || 0) * .3, 0, 1), wet = env.weather === 'rain' || env.weather === 'storm';
    KIT.fish.offset.x = t * .011; if (GR.museum) GR.museum.emissiveIntensity = .22 + lit * .5;
    GR.glass.emissiveIntensity = lv >= 7 ? .46 + lit * .42 : .38 + lit * .32; GR.dome.emissiveIntensity = lv >= 10 ? .24 + lit * .46 : .2 + lit * .22;
    GR.vane.rotation.y = .5 + Math.sin(t * .31) * .45 + Math.sin(t * 1.3) * .05;
    if (town[9].visible) GR.domeGlow.material.opacity = lit * .42 * (.9 + .1 * Math.sin(t * 1.3));
    if (town[10].visible) { const k = Math.pow(.5 + .5 * Math.sin(t * 2.1) * Math.sin(t * .63 + 1), 3); GR.glint.material.opacity = (.25 + .7 * k) * (1 - oc * .6); GR.glint.scale.setScalar(.7 + 1.9 * k); }
    if (town[11].visible) { const cf = GR.confetti; cf.visible = !wet; if (!wet) { const p = cf.geometry.attributes.position; for (let k = 0; k < p.count; k++) { let y = p.getY(k) - dt * (.7 + (k % 5) * .12); if (y < 0) y += 11; p.setY(k, y); p.setX(k, p.getX(k) + Math.sin(t * 1.4 + k) * dt * .5); } p.needsUpdate = true; }
      for (const p of GR.fire) { const u = p.userData; u.t += dt;
        if (u.t > 2.6 && night > .8 && oc < .3 && (u.wait -= dt) < 0) { u.t = 0; u.wait = .4 + Math.random() * 2.4; p.position.set(SPOTS.court.x + (Math.random() - .5) * 46, 24 + Math.random() * 12, SPOTS.court.z - 14 - Math.random() * 26); p.material.color.setHSL(Math.random(), .95, .66); }
        const pa = p.geometry.attributes.position, r = (1 - Math.pow(1 - Math.min(1, u.t / 1.3), 2)) * 13, drop = u.t * u.t * .7; for (let k = 0; k < pa.count; k++) pa.setXYZ(k, u.dir[k * 3] * r, u.dir[k * 3 + 1] * r - drop, u.dir[k * 3 + 2] * r); pa.needsUpdate = true; p.material.opacity = u.t < 2.6 ? Math.max(0, 1 - u.t / 2.6) : 0; } }
  }

  /* ---------------- new places: lighthouse, coral cove, the family aquarium, plaza upgrades ---------------- */
  const town = [];
  function buildPlaces() {
    const add = (geo, mat, x, y, z, ry = 0, par = scene) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; par.add(m); return m; };
    // --- lighthouse on its islet
    { const P = POINT, y = H(P.x, P.z + 1.2) - .1, white = fadeable(lam({ color: '#fbf6ea' })), red = fadeable(lam({ color: '#d84a3a' })), x = P.x, z = P.z + 1.2;
      add(new THREE.CylinderGeometry(1.75, 1.95, .7, 14), fadeable(lam({ map: TX.stone })), x, y + .35, z);
      for (let k = 0; k < 4; k++) { const r0 = 1.5 - k * .16, r1 = r0 - .16; add(new THREE.CylinderGeometry(r1, r0, 1.7, 14), k % 2 ? red : white, x, y + .7 + .85 + k * 1.7, z); }
      add(new THREE.CylinderGeometry(1.25, 1.25, .14, 14), fadeable(lam({ color: '#4a4a54' })), x, y + 7.57, z);
      const lampM = new THREE.MeshLambertMaterial({ color: '#fff0b0', emissive: '#ffc850', emissiveIntensity: .3 }); add(new THREE.CylinderGeometry(.6, .6, 1, 10), lampM, x, y + 8.14, z);
      add(new THREE.ConeGeometry(1.05, .9, 14), red, x, y + 9.1, z); capParts.push({ geo: new THREE.ConeGeometry(1.05 * .74, .9 * .74, 14), m: M4(x, y + 9.1 + .45 * .26 + .05, z) }, { geo: new THREE.TorusGeometry(1.12, .09, 5, 14), m: M4(x, y + 7.68, z, 0, 1, 1, 1, Math.PI / 2) }); add(new THREE.BoxGeometry(.8, 1.5, .12), fadeable(lam({ color: '#4a2e1a' })), x, y + 1.4, z + 1.52);
      beam = new THREE.Group(); beam.position.set(x, y + 8.14, z); scene.add(beam);
      const bm = new THREE.MeshBasicMaterial({ color: '#fff2c0', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
      for (const sd of [1, -1]) { const c = new THREE.Mesh(new THREE.ConeGeometry(3.4, 34, 12, 1, true), bm); c.rotation.z = sd * Math.PI / 2; c.position.x = sd * 17; beam.add(c); }
      beam.userData = { mat: bm, lamp: lampM }; COLLIDERS.push({ x, z, r: 2.05 });
      lantern(P.x - 1.3, H(P.x - 1.3, P.z - 3), P.z - 3); sign(P.x, y + 3.2, z + 1.7, 'Lighthouse', '#fff3d8', '#6a4a2a', 2.2); }
    // --- sea cave islet: a ring of rock round an open grotto pool, a dark cave mouth at the back, a rock arch over the channel,
    //     glowing crystals, and the two rowboats (one here, one at the pier). Nothing roofs over where you walk or fish.
    { const C = CAVE, Q = C.pool; let sd = 7331; const rr = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
      const rockM = fadeable(lam({ map: TX.rock, vertexColors: true })), parts = [], tint = () => new THREE.Color().setHSL(.68 + rr() * .06, .1 + rr() * .08, .56 + rr() * .14);
      const rock = (x, z, s, sy = 1, y, col) => { parts.push({ geo: new THREE.DodecahedronGeometry(s, 1), m: M4(x, y === undefined ? Math.max(H(x, z), -.3) + s * sy * .45 : y, z, rr() * 6.28, 1, sy, 1), c: tint() }); if (col !== false) COLLIDERS.push({ x, z, r: s * .82 }); };
      // the back wall: tall rocks in an arc round the north side of the pool (the default camera looks north, so it faces you)
      for (let a = 222; a <= 334; a += 14) { const r = a > 250 && a < 290 ? 6.9 : 6.1 + rr() * .5, t = a * Math.PI / 180, x = C.x + Math.cos(t) * r, z = C.z + Math.sin(t) * r, s = (1.75 + rr() * .55) * (a > 320 || a < 230 ? .8 : 1);
        rock(x, z, s, 1.5 + rr() * .5); rock(x + Math.cos(t) * 1.5, z + Math.sin(t) * 1.5, s * .8, 1, undefined, false); }
      // the cave mouth: two shoulders, a heavy lintel and a dark hollow the pool runs into
      const mz = Q.z - Q.r + .1;
      rock(C.x - 2.7, mz + .3, 1.5, 1.7); rock(C.x + 2.7, mz + .3, 1.5, 1.7); rock(C.x, mz - 2.5, 2.4, 1.2, 1.9, false);
      parts.push({ geo: new THREE.DodecahedronGeometry(1.5, 1), m: M4(C.x, 3.6, mz + .35, .4, 2.05, .62, 1.05), c: tint() });
      const dark = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), fadeable(lam({ color: '#120f22' }))); dark.scale.set(1.9, 3, .8); dark.position.set(C.x, .1, mz - .1); scene.add(dark);
      for (let x = C.x - 2; x <= C.x + 2; x += 1) COLLIDERS.push({ x, z: mz - .6, r: 1 });
      // the rock arch where the channel leaves to the west
      const ax = C.x - C.r + .9; rock(ax, Q.z - 2.9, 1.25, 1.9); rock(ax, Q.z + 2.9, 1.25, 1.9);
      parts.push({ geo: new THREE.DodecahedronGeometry(1.2, 1), m: M4(ax, 3.3, Q.z, 0, .95, .6, 3.3), c: tint() });
      // loose boulders on the ledge and in the shallows
      for (const [dx, dz, s] of [[4.6, 4.2, .55], [-4.9, 3.6, .7], [-1.8, 5.6, .4], [9.4, -3.2, 1.1], [-9.8, 6.4, 1.3], [3.2, 10.2, 1], [-3.6, -10.4, 1.2]]) rock(C.x + dx, C.z + dz, s, .75, undefined, s > .5 && Math.hypot(dx, dz) < C.r);
      const rm = new THREE.Mesh(merge(parts), rockM); rm.castShadow = rm.receiveShadow = true; scene.add(rm);
      // crystals: clusters of glowing shards on the wall, round the mouth, inside the hollow and on the pool's edge
      const cols = ['#7af0ff', '#b48aff', '#ff9ae0', '#8affc8'], cp = [];
      const cluster = (x, y, z, s, ci, lean = 0) => { const col = new THREE.Color(cols[ci % 4]);
        for (let k = 0; k < 4; k++) { const hh = s * (k ? .55 + rr() * .5 : 1.25), a = rr() * 6.28, off = k ? s * .3 : 0;
          cp.push({ geo: new THREE.ConeGeometry(s * (k ? .16 : .22), hh, 5), m: M4(x + Math.cos(a) * off, y + hh * .42, z + Math.sin(a) * off, rr() * 6, 1, 1, 1, lean + (k ? (rr() - .5) * .9 : 0), k ? (rr() - .5) * .9 : 0), c: col }); }
        const g = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glow, color: cols[ci % 4], blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: .5 })); g.scale.set(s * 3.4, s * 3.4, 1); g.position.set(x, y + s * .6, z); g.userData.p = rr() * 6.28; scene.add(g); caveGlows.push(g); };
      cluster(C.x - 1.45, .5, mz + .75, .8, 0); cluster(C.x + 1.5, .5, mz + .7, .7, 1); cluster(C.x - .5, 3.75, mz + .7, .6, 2, .5); cluster(C.x + .75, 3.7, mz + .75, .5, 0, .5);
      cluster(C.x - .3, .05, mz + .2, .55, 3); cluster(C.x + .55, .05, mz - .1, .45, 1);
      cluster(C.x - 4.15, .62, Q.z - 1.2, .75, 1); cluster(C.x + 4.2, .62, Q.z - .9, .8, 3); cluster(C.x + 3.7, .62, Q.z + 2.6, .5, 0); cluster(C.x - 3.9, .62, Q.z + 4.3, .55, 2);
      cluster(ax + .2, 3.95, Q.z, .55, 0); cluster(C.x - 4.6, 3.1, C.z - 4.9, .6, 2); cluster(C.x + 4.9, 3.2, C.z - 3.9, .6, 1); cluster(C.x + 1.9, .6, C.z + 4.6, .4, 3);
      const cm = new THREE.Mesh(merge(cp), fadeable(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#6a74b4', emissiveIntensity: .4 }))); scene.add(cm); W.caveCrystals = cm;
      for (const [dx, dz, r] of [[-4.15, -3, .5], [4.2, -2.7, .5]]) COLLIDERS.push({ x: C.x + dx, z: C.z + dz, r });
      // the pool glows softly from below, brighter after dark
      caveMat = new THREE.MeshBasicMaterial({ color: '#a8a0ff', transparent: true, opacity: .3, depthWrite: false, map: TX.glow, blending: THREE.AdditiveBlending });
      const gl = new THREE.Mesh(new THREE.CircleGeometry(Q.r + 2.2, 28), caveMat); gl.rotation.x = -Math.PI / 2; gl.position.set(Q.x, .08, Q.z - .4); gl.renderOrder = 2; scene.add(gl);
      const pl = new THREE.PointLight('#9ad8ff', 0, 13, 1.6); pl.position.set(C.x, 2.2, Q.z - 1); SC.add(pl); W.caveLight = pl;
      const s = SPOTS.cave; sign(s.x - .4, H(s.x, s.z + 2.3) + 1.55, s.z + 2.3, 'Sea Cave', '#e8e4ff', '#4a3a7a', 2.1); for (const dx of [-.85, .85]) add(new THREE.CylinderGeometry(.07, .07, 1.9, 6), lam({ map: TX.bark }), s.x - .4 + dx, H(s.x, s.z + 2.3) + .95, s.z + 2.3 - .04); COLLIDERS.push({ x: s.x - .4, z: s.z + 2.3, r: .8 });
      // rowboats: one moored at the pier, one drawn up at the islet
      const hullM = new THREE.MeshLambertMaterial({ map: TX.wood, color: '#e89a5a', side: THREE.DoubleSide }), trimM = lam({ color: '#f6efe0' }), oarM = lam({ map: TX.bark });
      const rowboat = (x, z, ry) => { const g = new THREE.Group(); g.position.set(x, .42, z); g.rotation.y = ry;
        const hull = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), hullM); hull.scale.set(1.55, .62, .72); hull.castShadow = true; g.add(hull);
        const deck = new THREE.Mesh(new THREE.CircleGeometry(1, 14), lam({ map: TX.wood, color: '#f0c890' })); deck.rotation.x = -Math.PI / 2; deck.scale.set(1.55 * .87, .72 * .87, 1); deck.position.y = -.3; g.add(deck);   // boards inside, above the waterline, so the sea doesn't show through
        const rim = new THREE.Mesh(new THREE.TorusGeometry(1, .07, 6, 18), trimM); rim.rotation.x = Math.PI / 2; rim.scale.set(1.55, .72, 1); g.add(rim);
        for (const bx of [-.55, .45]) { const b = new THREE.Mesh(new THREE.BoxGeometry(.3, .07, 1.3 * (bx < 0 ? .95 : 1)), trimM); b.position.set(bx, -.1, 0); g.add(b); }
        for (const sz of [-1, 1]) { const o = new THREE.Group(); o.position.set(-.05, .04, sz * .7); o.rotation.y = sz * .5;
          const sh = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, 1.7, 5), oarM); sh.rotation.x = Math.PI / 2; sh.position.z = sz * .35; o.add(sh);
          const bl = new THREE.Mesh(new THREE.BoxGeometry(.2, .03, .5), trimM); bl.position.z = sz * 1.3; o.add(bl); g.add(o); }
        g.userData.p = x; scene.add(g); boats.push(g); return g; };
      const B = SPOTS.boat; rowboat(B.at.x, B.at.z, Math.PI / 2 + .08); rowboat(s.at.x, s.at.z, .35);
      { const y = PIER.y, x = PIER.x0 - .12, z = B.z - 1.9; sign(x, y + 1.8, z, 'Boat', '#e8e4ff', '#4a3a7a', 1.8); for (const dx of [-.7, .7]) add(new THREE.CylinderGeometry(.06, .06, 3.2, 6), lam({ map: TX.bark }), x + dx, y + .35, z - .04);
        add(new THREE.CylinderGeometry(.11, .13, .55, 7), lam({ map: TX.bark }), PIER.x0 + .12, y + .3, B.z + 1.1); } }
    // --- coral cove: coral heads and rocks in the shallows
    { const cols = ['#ff8aa8', '#ffb060', '#c890f0', '#60d0c0', '#ffd860', '#ff7a6a'], parts = [];
      for (let i = 0; i < 26; i++) { const a = rnd() * 6.28, d = 2 + rnd() * (REEF.r - 1), x = REEF.x + Math.cos(a) * d, z = REEF.z + Math.sin(a) * d, h = H(x, z); if (h > -.5 || h < -3.4) continue;
        const c = new THREE.Color(cols[i % 6]), top = Math.min(-.12, h + 1 + rnd() * 1.6), s = .45 + rnd() * .5;
        for (let k = 0; k < 3; k++) parts.push({ geo: k ? new THREE.IcosahedronGeometry(s * (.5 + rnd() * .4), 1) : new THREE.CylinderGeometry(s * .5, s * .8, top - h, 7), m: M4(x + (k ? (rnd() - .5) * s : 0), k ? top - rnd() * .2 : (top + h) / 2, z + (k ? (rnd() - .5) * s : 0), rnd() * 3, 1, k ? .7 : 1, 1), c }); }
      const cm = new THREE.Mesh(merge(parts), lam({ vertexColors: true })); scene.add(cm);
      const rk = []; for (const [dx, dz, s] of [[-3, 4, 1.1], [2, -5, .9], [6, 2, 1.3]]) { const x = REEF.x + dx, z = REEF.z + dz; rk.push({ geo: new THREE.DodecahedronGeometry(s, 1), m: M4(x, .1, z, dx, 1, .7, 1) }); }
      scene.add(new THREE.Mesh(merge(rk), lam({ map: TX.rock })));
      const s = SPOTS.reef; sign(s.x, H(s.x, s.z) + 1.5, s.z, 'Coral Cove', '#fff3d8', '#6a4a2a', 2.2).rotation.y = Math.PI / 2; for (const dz of [-.9, .9]) add(new THREE.CylinderGeometry(.07, .07, 1.9, 6), lam({ map: TX.bark }), s.x, H(s.x, s.z) + .95, s.z + dz); COLLIDERS.push({ x: s.x, z: s.z, r: .9 });
      const L = LAKE; sign(L.x + L.r + 2.2, H(L.x + L.r + 2.2, L.z + 4) + 1.5, L.z + 4, 'Mountain Lake', '#fff3d8', '#6a4a2a', 2.6); for (const dx of [-1, 1]) add(new THREE.CylinderGeometry(.07, .07, 1.9, 6), lam({ map: TX.bark }), L.x + L.r + 2.2 + dx, H(L.x + L.r + 2.2, L.z + 4) + .95, L.z + 4); COLLIDERS.push({ x: L.x + L.r + 2.2, z: L.z + 4, r: 1 });
      // a few reeds and stones round the lake
      const st = []; for (let i = 0; i < 9; i++) { const a = rnd() * 6.28, d = L.r + .6 + rnd() * 1.2, x = L.x + Math.cos(a) * d, z = L.z + Math.sin(a) * d, s2 = .3 + rnd() * .5; st.push({ geo: new THREE.DodecahedronGeometry(s2, 1), m: M4(x, H(x, z) + s2 * .2, z, a, 1, .6, 1) }); }
      scene.add(new THREE.Mesh(merge(st), lam({ map: TX.rock }))); }
    // --- the family aquarium: a great round tank under a straw roof
    { const s = SPOTS.tank, y = H(s.x, s.z), g = new THREE.Group(); g.position.set(s.x, y, s.z); scene.add(g);
      const stone = lam({ map: TX.stone }), wood = fadeable(lam({ map: TX.wood })), straw = fadeable(lam({ map: TX.straw }));
      add(new THREE.CylinderGeometry(3.3, 3.5, .5, 20), stone, 0, .25, 0, 0, g); add(new THREE.CylinderGeometry(2.75, 2.75, .35, 20), stone, 0, .6, 0, 0, g);
      const sand = add(new THREE.CylinderGeometry(2.55, 2.55, .12, 20), lam({ map: TX.sand }), 0, .82, 0, 0, g); sand.castShadow = false;
      const glass = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 3, 24, 1, true), new THREE.MeshPhongMaterial({ color: '#7fd0e8', transparent: true, opacity: .3, shininess: 90, depthWrite: false, side: THREE.DoubleSide })); glass.position.y = 2.28; glass.renderOrder = 5; g.add(glass);
      add(new THREE.TorusGeometry(2.62, .09, 6, 24), wood, 0, 3.8, 0, 0, g).rotation.x = Math.PI / 2;
      for (let k = 0; k < 6; k++) { const a = k / 6 * 6.283 + .52; add(new THREE.CylinderGeometry(.13, .15, 4.3, 7), wood, Math.cos(a) * 3.05, 2.4, Math.sin(a) * 3.05, 0, g); }
      add(new THREE.ConeGeometry(4.3, 2, 12), straw, 0, 5.5, 0, 0, g); snowCap(new THREE.ConeGeometry(4.3 * .72, 2 * .72, 12), g, 0, 5.5 + .28 + .07, 0);
      for (let k = 0; k < 7; k++) { const a = rnd() * 6.28, d = rnd() * 2, w = add(new THREE.ConeGeometry(.12, .7 + rnd() * .9, 5), lam({ color: k % 2 ? '#4a9a5a' : '#6ab86a' }), Math.cos(a) * d, 1.2, Math.sin(a) * d, 0, g); w.castShadow = false; }
      const sg = sign(0, 4.25, 3.3, 'Family Aquarium', '#fff3d8', '#6a4a2a', 3); scene.remove(sg); g.add(sg);
      COLLIDERS.push({ x: s.x, z: s.z, r: 3.5 }); W.bigTank = { g, x: s.x, z: s.z, y: y + .95, r: 2.2, h: 2.6 }; }
    // --- upgrades the family earns together (shown by setTown): each stands where it belongs, none strung across the island
    { const P = SPOTS.plaza, T = SPOTS.tank, mk = (x, z) => { const g = new THREE.Group(); g.visible = false; if (x === undefined) SC.add(g); else chunkAt(x, z).g.add(g); town.push(g); return g; };
      const fc = ['#ff8ab0', '#ffe070', '#ffffff', '#c8a8ff', '#ff9a60'], mesh = (parts, mat, g, shadow) => { const m = new THREE.Mesh(merge(parts), mat); m.castShadow = !!shadow; g.add(m); return m; };
      const g1 = mk(P.x, P.z), R1 = [];                                                                       // 1: flower rings round the Old Plaza
      for (let i = 0; i < 46; i++) { const a = i / 46 * 6.283, d = 7.8 + (i % 2) * .55, x = P.x + Math.cos(a) * d, z = P.z + Math.sin(a) * d; if (pathDist(x, z) < 1.7) continue; const yy = H(x, z);
        R1.push({ geo: new THREE.SphereGeometry(.2, 8, 6), m: M4(x, yy + .42, z), c: Cc(fc[i % 5]) }, { geo: new THREE.CylinderGeometry(.03, .03, .4, 4), m: M4(x, yy + .2, z), c: Cc('#4a8a3a') }); }
      mesh(R1, lam({ vertexColors: true }), g1, 1);
      const g2 = mk(P.x, P.z), PP = [], BB = [], posts = [[-6.3, -6.1], [6.3, -6.1], [6.3, 6.1], [-6.3, 6.1]].map(([dx, dz]) => [P.x + dx, P.z + dz]);   // 2: string lanterns over the plaza
      posts.forEach(([x, z], i) => { PP.push({ geo: new THREE.CylinderGeometry(.07, .09, 3.4, 6), m: M4(x, H(x, z) + 1.7, z) }); const [nx, nz] = posts[(i + 1) % 4];
        for (let k = 1; k < 12; k++) { const u = k / 12; BB.push({ geo: new THREE.SphereGeometry(.14, 8, 6), m: M4(lerp(x, nx, u), H(x, z) + 3.3 - Math.sin(u * Math.PI) * .8, lerp(z, nz, u)), c: Cc(fc[(i + k) % 5]) }); } });
      mesh(PP, MAT.trunk, g2, 1); W.bulbMat = new THREE.MeshBasicMaterial({ vertexColors: true }); mesh(BB, W.bulbMat, g2); W.bulbs = [];
      const g3 = mk(P.x, P.z), fx = P.x, fz = P.z, fy = H(fx, fz);                                         // 3: fountain
      add(new THREE.CylinderGeometry(1.5, 1.6, .5, 16), lam({ map: TX.stone }), fx, fy + .25, fz, 0, g3); add(new THREE.CylinderGeometry(1.3, 1.3, .1, 16), new THREE.MeshPhongMaterial({ color: '#7fd0e8', transparent: true, opacity: .8, shininess: 80 }), fx, fy + .5, fz, 0, g3);
      add(new THREE.CylinderGeometry(.18, .26, 1.3, 8), lam({ map: TX.stone }), fx, fy + 1, fz, 0, g3); add(new THREE.SphereGeometry(.5, 12, 6, 0, 6.3, 1.57, 1.57), lam({ map: TX.stone }), fx, fy + 1.8, fz, 0, g3);
      W.fountain = []; for (let i = 0; i < 8; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.dot, color: '#dff6ff', transparent: true, opacity: .8, depthWrite: false })); sp.userData = { p: i / 8, a: i / 8 * 6.283 }; g3.add(sp); W.fountain.push(sp); } W.fountainAt = { x: fx, y: fy + 1.8, z: fz }; g3.userData.col = { x: fx, z: fz, r: 1.7 };
      const g4 = mk(T.x, T.z), sx = T.x + 5.5, sz = T.z + 3.4, sy = H(sx, sz), gold = new THREE.MeshPhongMaterial({ color: '#f0c040', shininess: 90, emissive: '#5a3a00' });   // 4: golden fish statue
      add(new THREE.CylinderGeometry(.7, .8, 1, 10), lam({ map: TX.stone }), sx, sy + .5, sz, 0, g4); const fb = add(new THREE.SphereGeometry(.55, 14, 10), gold, sx, sy + 1.75, sz, 0, g4); fb.scale.set(1.5, 1, .6); fb.rotation.z = .5;
      const ft = add(new THREE.ConeGeometry(.42, .6, 4), gold, sx - .78, sy + 1.3, sz, 0, g4); ft.rotation.z = -1.05; ft.scale.z = .3; g4.userData.col = { x: sx, z: sz, r: .9 };
      const g5 = mk();                                                                                       // 5: bunting on the buildings (one merged string each)
      for (const [b, by, dz, w] of [[SPOTS.shop, 2.3, 3.85, 3.6], [SPOTS.museum, 4.05, 5.2, 9.6], [SPOTS.board, 2.25, .1, 1.9]]) { const yy = H(b.x, b.z), n = Math.round(w / .45), B5 = [];
        for (let k = 0; k < n; k++) B5.push({ geo: new THREE.ConeGeometry(.17, .34, 3), m: M4(b.x - w / 2 + (k + .5) * .45, yy + by - Math.sin((k + .5) / n * Math.PI) * .25, b.z + dz, 0, 1, 1, .15, Math.PI), c: Cc(fc[k % 5]) });
        mesh(B5, MAT.flat, g5); }
      const g6 = mk(); W.fireworks = [];                                                                     // 6: fireworks on clear nights
      for (let i = 0; i < 3; i++) { const fg = new THREE.BufferGeometry(), n = 60, pp = new Float32Array(n * 3), dir = []; for (let k = 0; k < n; k++) { const a = rnd() * 6.283, b = Math.acos(2 * rnd() - 1); dir.push(Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)); }
        fg.setAttribute('position', new THREE.BufferAttribute(pp, 3)); const pts = new THREE.Points(fg, new THREE.PointsMaterial({ map: TX.dot, color: fc[i], size: 1.1, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); pts.frustumCulled = false; pts.userData = { dir, t: 9, wait: 1 + i * 1.3 }; g6.add(pts); W.fireworks.push(pts); } }
    // --- shooting stars for meteor nights
    /* one mesh for all of them: each shooting star is a tapering tail and a soft head, written into the same arrays every frame
       it shows (no sprites, nothing made per frame). On a meteor night a few cross the sky wherever you stand; while the player
       looks up (env.sky, from game.js) they come thicker and on the side of the sky in view, all streaming away from one point
       of the sky as a real shower does, and now and then a bright one comes down where a fallen star lies (env.starAt). */
    for (let i = 0; i < 4; i++) rnd();   // the four sprites this replaces each drew one number here: keep the island's seeded build exactly as it was
    { const g = new THREE.BufferGeometry(), n = MET_N * 8, uv = new Float32Array(n * 2), ix = [];
      for (let i = 0; i < MET_N; i++) { const o = i * 8; uv.set([0, .5, 1, .5, .5, .5, .5, .5, 0, 0, 1, 0, 0, 1, 1, 1], o * 2); ix.push(o, o + 1, o + 2, o + 2, o + 1, o + 3, o + 4, o + 5, o + 6, o + 6, o + 5, o + 7); meteors.push({ on: false, t: 0, life: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, len: 30, w: 1, br: 1, r: 1, g: 1, b: 1 }); }
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(ix);
      metMesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: TX.glow, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide })); metMesh.frustumCulled = false; metMesh.visible = false; metMesh.renderOrder = 2; SC.add(metMesh); }
  }
  /* how far the family's shared plaza has grown (0..12; 7 to 12 are built in buildGrand), and whether today is a festival (bunting out) */
  function setTown(level, festival) { town.forEach((g, i) => { const on = i < level || (i === 4 && festival) || (i === 1 && festival); if (on && !g.visible && g.userData.col && !g.userData.done) { g.userData.done = true; COLLIDERS.push(g.userData.col); } g.visible = on; }); W.townLevel = level; if (GR.vane) GR.vane.material = level >= 11 ? GR.gold : GR.iron; }
  const MET_N = 14, MET_R = 250; let metMesh = null, metWait = 1, metBig = 6, skyK = 0;
  function meteorSpawn(m, cam, big) {
    const k = skyK, rad = env.hour * .9 + 1.3, rx = Math.cos(rad) * .5, ry = .82, rz = Math.sin(rad) * .5;   // where the shower seems to come from: high up, drifting round through the night
    let az, el; if (k > .5) { const e = cam.matrixWorld.elements, vh = cam.fov * Math.PI / 360, hh = Math.atan(Math.tan(vh) * cam.aspect), up = Math.asin(Math.max(-1, Math.min(1, -e[9])));   // the part of the sky in view, and a little round it
      az = Math.atan2(-e[8], -e[10]) + (Math.random() - .5) * 2 * (hh + .22); el = Math.max(.07, up - vh * .75) + Math.random() * Math.min(1.25, vh * 1.75 + .12); } else { az = Math.random() * 6.2832; el = .3 + Math.random() * .9; }
    let px = Math.sin(az) * Math.cos(el), py = Math.sin(el), pz = Math.cos(az) * Math.cos(el);
    const dt0 = px * rx + py * ry + pz * rz; let dx = px - rx * dt0 + (Math.random() - .5) * .16, dy = py - ry * dt0 + (Math.random() - .5) * .1 - .12, dz = pz - rz * dt0 + (Math.random() - .5) * .16; let dl = Math.hypot(dx, dy, dz);
    if (dl < .15) { dx = Math.random() - .5; dy = -.5; dz = Math.random() - .5; dl = Math.hypot(dx, dy, dz); } dx /= dl; dy /= dl; dz /= dl;
    const sp = 70 + Math.random() * 120; m.on = true; m.t = 0; m.life = .55 + Math.random() * .6; m.br = .38 + Math.random() * Math.random() * .75; m.w = 1 + m.br * 1.1; m.len = sp * (.22 + Math.random() * .4);
    m.x = cam.position.x + px * MET_R; m.y = cam.position.y + py * MET_R; m.z = cam.position.z + pz * MET_R; m.vx = dx * sp; m.vy = dy * sp; m.vz = dz * sp;
    const tint = Math.random(); m.r = 1; m.g = tint < .2 ? 1 : .95; m.b = tint < .2 ? .85 : tint < .4 ? 1 : .78; if (tint > .85) { m.r = .8; m.g = 1; }
    if (big) { m.br = 1.7; m.w = 2.6; m.life = 1.5; const s = env.starAt;
      if (s && k > .5) { const ex = s.x, ey = s.y + .4, ez = s.z, sx = ex + dx * -120 + (Math.random() - .5) * 40, sy = ey + 150, sz = ez + dz * -120 + (Math.random() - .5) * 40; m.x = sx; m.y = sy; m.z = sz; m.vx = (ex - sx) / m.life; m.vy = (ey - sy) / m.life; m.vz = (ez - sz) / m.life; m.len = 46; m.w = 1.5; }
      else { m.len *= 1.8; m.vx *= .8; m.vy *= .8; m.vz *= .8; } }
  }
  function meteorStep(dt, cam, night, oc) {
    skyK += ((env.sky || 0) - skyK) * Math.min(1, dt * 2.5); if (skyK < .002) skyK = 0;
    const can = !!env.meteor && night > .7 && oc < .4, cap = lite > 1 ? 7 : MET_N; let live = 0;
    for (const m of meteors) if (m.on) live++;
    if (can && (metWait -= dt) < 0 && live < cap) { metBig -= 1; const big = metBig <= 0; if (big) metBig = 7 + Math.floor(Math.random() * 9);
      for (const m of meteors) if (!m.on) { meteorSpawn(m, cam, big); live++; break; } metWait = skyK > .5 ? .12 + Math.random() * .75 : .5 + Math.random() * 1.6; }
    if (!live) { if (metMesh.visible) metMesh.visible = false; return; }
    metMesh.visible = true; const P = metMesh.geometry.attributes.position, Cc = metMesh.geometry.attributes.color, pa = P.array, ca = Cc.array, cx = cam.position.x, cy = cam.position.y, cz = cam.position.z;
    for (let i = 0; i < MET_N; i++) { const m = meteors[i], o = i * 24; if (m.on) { m.t += dt; if (m.t >= m.life) m.on = false; }
      if (!m.on) { for (let j = 0; j < 24; j++) ca[o + j] = 0; continue; }
      const u = m.t / m.life, a = Math.pow(Math.sin(u * Math.PI), .7) * m.br, hx = m.x + m.vx * m.t, hy = m.y + m.vy * m.t, hz = m.z + m.vz * m.t, sp = Math.hypot(m.vx, m.vy, m.vz) || 1, dx = m.vx / sp, dy = m.vy / sp, dz = m.vz / sp, len = Math.min(m.len, sp * m.t + 2);
      let ex = hx - cx, ey = hy - cy, ez = hz - cz; const el = Math.hypot(ex, ey, ez) || 1, sc = el / MET_R; ex /= el; ey /= el; ez /= el;
      let wx = dy * ez - dz * ey, wy = dz * ex - dx * ez, wz = dx * ey - dy * ex; const wl = Math.hypot(wx, wy, wz) || 1, w = m.w * sc / wl; wx *= w; wy *= w; wz *= w;
      pa[o] = hx - wx; pa[o + 1] = hy - wy; pa[o + 2] = hz - wz; pa[o + 3] = hx + wx; pa[o + 4] = hy + wy; pa[o + 5] = hz + wz;
      const tx = hx - dx * len * sc, ty = hy - dy * len * sc, tz = hz - dz * len * sc; pa[o + 6] = tx - wx * .1; pa[o + 7] = ty - wy * .1; pa[o + 8] = tz - wz * .1; pa[o + 9] = tx + wx * .1; pa[o + 10] = ty + wy * .1; pa[o + 11] = tz + wz * .1;
      const hs = (2.2 + m.br * 1.6), ux = dx * m.w * sc * hs, uy = dy * m.w * sc * hs, uz = dz * m.w * sc * hs, vx = wx * hs, vy = wy * hs, vz = wz * hs;
      pa[o + 12] = hx - ux - vx; pa[o + 13] = hy - uy - vy; pa[o + 14] = hz - uz - vz; pa[o + 15] = hx + ux - vx; pa[o + 16] = hy + uy - vy; pa[o + 17] = hz + uz - vz; pa[o + 18] = hx - ux + vx; pa[o + 19] = hy - uy + vy; pa[o + 20] = hz - uz + vz; pa[o + 21] = hx + ux + vx; pa[o + 22] = hy + uy + vy; pa[o + 23] = hz + uz + vz;
      const r = m.r * a, g = m.g * a, b = m.b * a; ca[o] = r; ca[o + 1] = g; ca[o + 2] = b; ca[o + 3] = r; ca[o + 4] = g; ca[o + 5] = b; for (let j = 6; j < 12; j++) ca[o + j] = 0;
      const h = Math.min(1, a * .8); for (let j = 12; j < 24; j += 3) { ca[o + j] = m.r * h; ca[o + j + 1] = m.g * h; ca[o + j + 2] = m.b * h; } }
    P.needsUpdate = true; Cc.needsUpdate = true;
  }
  function updatePlaces(dt, cam, night, oc) {
    const lit = clamp(night * 1.3, 0, 1); beam.rotation.y += dt * .5; beam.userData.mat.opacity = lit * .13 * (beam.userData.k || 1); beam.userData.lamp.emissiveIntensity = .3 + lit * 1.6;
    if (town[1].visible) W.bulbMat.color.setScalar(.72 + clamp(night * 1.3 + oc * .4, 0, 1) * .5);
    if (town[2].visible) for (const s of W.fountain) { const u = s.userData; u.p = (u.p + dt * .7) % 1; const F = W.fountainAt; s.position.set(F.x + Math.cos(u.a) * u.p * .9, F.y + .1 + Math.sin(u.p * Math.PI) * .9 - u.p * 1.2, F.z + Math.sin(u.a) * u.p * .9); s.scale.setScalar(.22); s.material.opacity = .85 * (1 - u.p * .6); }
    if (town[5].visible) for (const p of W.fireworks) { const u = p.userData; u.t += dt;
      if (u.t > 2.2 && night > .8 && oc < .3 && (u.wait -= dt) < 0) { u.t = 0; u.wait = 2 + Math.random() * 5; p.position.set(SPOTS.plaza.x + (Math.random() - .5) * 40, 26 + Math.random() * 10, SPOTS.plaza.z - 20 - Math.random() * 20); p.material.color.setHSL(Math.random(), .9, .65); }
      const pa = p.geometry.attributes.position, r = Math.min(1, u.t / 1.1) * 9, drop = u.t * u.t * .8; for (let k = 0; k < pa.count; k++) pa.setXYZ(k, u.dir[k * 3] * r, u.dir[k * 3 + 1] * r - drop, u.dir[k * 3 + 2] * r); pa.needsUpdate = true; p.material.opacity = u.t < 2.2 ? Math.max(0, 1 - u.t / 2.2) : 0; }
    meteorStep(dt, cam, night, oc);
  }

  function buildWeather() {
    const N = 1400, g = new THREE.BufferGeometry(), p = new Float32Array(N * 6);
    for (let i = 0; i < N; i++) { const x = (rnd() - .5) * 50, y = rnd() * 30, z = (rnd() - .5) * 50; p.set([x, y, z, x + .05, y - .7, z], i * 6); }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.userData.base = p.slice();
    rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#cfe3f0', transparent: true, opacity: 0, depthWrite: false })); rain.frustumCulled = false; SC.add(rain);
    const sg = new THREE.BufferGeometry(), sp = new Float32Array(1200 * 3); for (let i = 0; i < 1200; i++) sp.set([(rnd() - .5) * 50, rnd() * 30, (rnd() - .5) * 50], i * 3);
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    snow = new THREE.Points(sg, new THREE.PointsMaterial({ map: TX.dot, color: '#ffffff', size: .28, transparent: true, opacity: 0, depthWrite: false })); snow.frustumCulled = false; SC.add(snow);
  }

  /* winter dressing: a frosted rim round the pond and the lake (the snow caps are merged per chunk, or instanced with the trees) */
  function buildWinter() {
    const pos = [], col = [], idx = []; let v = 0;
    for (const P of PONDS) { const N = 44, base = v;
      for (let i = 0; i <= N; i++) { const a = i / N * 6.2832, cx = Math.cos(a), sz = Math.sin(a); let rs = P.r + 2;
        for (let r = P.r - 2.5; r < P.r + 2.4; r += .1) if (H(P.x + cx * r, P.z + sz * r) >= P.y - .03) { rs = r; break; }
        const wob = .25 * Math.sin(i * 2.7) + .15 * Math.sin(i * 5.3 + 1);
        for (const [dr, al] of [[-1.5 + wob, 0], [-.75 + wob * .5, .55], [.12, .95]]) { pos.push(P.x + cx * (rs + dr), P.y + .035, P.z + sz * (rs + dr)); col.push(1, 1, 1, al); v++; }
        if (i) { const b = base + (i - 1) * 3; for (const o of [0, 1]) idx.push(b + o, b + o + 1, b + o + 3, b + o + 1, b + o + 4, b + o + 3); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx); g.computeVertexNormals();
    frostMat = new THREE.MeshBasicMaterial({ color: '#eaf5ff', vertexColors: true, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    const fm = new THREE.Mesh(g, frostMat); fm.renderOrder = 2; fm.visible = false; SC.add(fm); W.frost = fm;
  }

  /* ---------------- environment: time of day, season, weather ---------------- */
  // key frames by hour: sky top, sky mid, horizon, sun colour, sun intensity, hemi intensity, fog
  const KEYS = [
    [0, '#0b1430', '#1a2a52', '#2a3a62', '#8fb0ff', 0, .35],
    [4.5, '#0f1a3a', '#24345e', '#3a4670', '#8fb0ff', 0, .38],
    [6, '#4a6aa8', '#e8a8a0', '#ffc890', '#ffb070', 1.3, .65],
    [8, '#5a92d0', '#a8d0ee', '#ffe8c8', '#fff0d0', 2.3, .9],
    [13, '#4a8ad0', '#a4d4f6', '#cfeafc', '#fff8e8', 2.6, 1.0],
    [17, '#4f86c6', '#9cc4e4', '#ffd9a8', '#ffd08a', 2.4, .9],
    [19, '#3a4f90', '#d88a7a', '#ffa060', '#ff9050', 1.4, .65],
    [20.5, '#1a2450', '#4a4070', '#7a5070', '#a080c0', .2, .45],
    [22, '#0b1430', '#1a2a52', '#2a3a62', '#8fb0ff', 0, .35],
    [24, '#0b1430', '#1a2a52', '#2a3a62', '#8fb0ff', 0, .35]
  ].map(k => [k[0], new THREE.Color(k[1]), new THREE.Color(k[2]), new THREE.Color(k[3]), new THREE.Color(k[4]), k[5], k[6]]);
  const SEASON = {
    grass: ['#9ed468', '#86c250', '#d8ae58', '#d0d4c4'].map(c => new THREE.Color(c)),
    leaf: ['#a4e878', '#7cc858', '#f0a04a', '#d2e0ea'].map(c => new THREE.Color(c)),
    pine: ['#8fd86c', '#6cb850', '#9fae4a', '#3c8460'].map(c => new THREE.Color(c)),
    tuft: ['#8cc85a', '#6aa840', '#c8a450', '#e2ecf2'].map(c => new THREE.Color(c))
  };
  const env = { hour: 12, season: 0, weather: 'sunny', flash: 0, wet: 0, snowCover: 0, cloud: 0 };
  const tmpC = new THREE.Color(), tmpC2 = new THREE.Color(), grey = new THREE.Color('#8a94a0'), fogGrey = new THREE.Color('#b8c0c8');
  const WHITE = new THREE.Color('#ffffff'), EARTH = new THREE.Color('#6a5a3a'), SNOWSHADE = new THREE.Color('#7f9ad8');
  function setEnv(o) { Object.assign(env, o); }
  function nightness() { const h = env.hour; return h < 5 ? 1 : h < 6.5 ? 1 - (h - 5) / 1.5 : h < 19.5 ? 0 : h < 21 ? (h - 19.5) / 1.5 : 1; }

  let time = 0;
  function update(dt, cam, focus) {
    time += dt;
    const h = env.hour; let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1][0] <= h) i++;
    const a = KEYS[i], b = KEYS[i + 1], t = clamp((h - a[0]) / (b[0] - a[0]), 0, 1);
    const wx = env.weather, overcast = wx === 'cloudy' ? .45 : wx === 'rain' ? .65 : wx === 'storm' ? .85 : wx === 'fog' ? .55 : wx === 'snow' ? .5 : 0;
    if (!env.ready) env.cloud = overcast;   // the first frame starts in today's real weather and season, not on a summer's day
    env.cloud += (overcast - env.cloud) * Math.min(1, dt * .5);
    const oc = env.cloud;
    const top = tmpC.copy(a[1]).lerp(b[1], t).lerp(tmpC2.copy(grey).multiplyScalar(1 - nightness() * .8), oc * .8); skyMat.uniforms.top.value.copy(top);
    skyMat.uniforms.mid.value.copy(a[2]).lerp(b[2], t).lerp(tmpC2.copy(grey).multiplyScalar(1 - nightness() * .8), oc * .85);
    const hor = skyMat.uniforms.hor.value.copy(a[3]).lerp(b[3], t).lerp(tmpC2.copy(fogGrey).multiplyScalar(1 - nightness() * .8), oc * .8);
    const night = nightness();
    // lightning flashes
    if (wx === 'storm' && Math.random() < dt * .08) { env.flash = 1; if (W.onThunder) W.onThunder(); }
    env.flash = Math.max(0, env.flash - dt * 3);
    SC.fog.color.copy(hor).multiplyScalar(1 + env.flash * .8);
    const vk = vistaStep(dt, focus), qv = quality === 'high' ? 1 : lite > 1 ? .7 : .8, far = Math.max(0, (env.camD || 9) - 9) + (W.seaView || 0), fogNear = (wx === 'fog' ? 6 : 30 - oc * 12) * qv + far + vk * 60, fogFar = (wx === 'fog' ? 42 : 95 - oc * 30) * qv + far * 1.3 + vk * 170 * qv - (env.low || 0) * (1 - vk) * (wx === 'fog' ? 0 : 30) * qv;   // env.low (game.js): the camera is tilted toward the horizon, so far more ground is in the picture: the haze comes in a little to keep the frame's cost near a normal one   // a far-off camera shouldn't drown the player in haze
    SC.fog.near += (fogNear - SC.fog.near) * Math.min(1, dt); SC.fog.far += (fogFar - SC.fog.far) * Math.min(1, dt);
    // sun & moon
    const ang = (h - 6) / 12 * Math.PI, sx = Math.cos(ang), sy = Math.sin(ang);
    const f = focus || { x: 0, z: 0 };
    if (!warmed) { warmed = true; warm(RN, cam); }
    airUpdate(dt, f, nightness(), oc, wx); farUpdate(f, nightness());
    if (!W.qualitySet && (qT -= dt) < 0) { qT = 1; const q = readQuality(); if (q !== quality) setQuality(q, true); }
    stream(f.x, f.z, quality === 'high' ? 3 : 2.5);   // the ground ahead is built a little each frame; far ground is let go
    { const ox = -sx * 40, oy = Math.max(6, sy * 50), oz = 26, ol = Math.hypot(ox, oy, oz), dx = ox / ol, dy = oy / ol, dz = oz / ol;   // the shadow area follows you in whole texels, so shadow edges do not crawl
      let rx = dz, rz = -dx; const rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl; const ux = dy * rz, uy = dz * rx - dx * rz, uz = -dy * rx, tex = 60 / sun.shadow.mapSize.x;
      const a = f.x * rx + f.z * rz, b = f.x * ux + f.z * uz, da = Math.round(a / tex) * tex - a, db = Math.round(b / tex) * tex - b, tx = f.x + rx * da + ux * db, ty = uy * db, tz = f.z + rz * da + uz * db;
      sun.target.position.set(tx, ty, tz); sun.position.set(tx + ox, ty + oy, tz + oz); }
    sun.color.copy(a[4]).lerp(b[4], t); sun.intensity = lerp(a[5], b[5], t) * 1.12 * (1 - oc * .55) + env.flash * 3;
    moon.position.set(f.x + sx * 40, 40, f.z - 20); moon.target.position.set(f.x, 0, f.z); moon.intensity = night * 1.5 * (1 - oc * .5);
    hemi.intensity = lerp(a[6], b[6], t) * 1.95 * (1 - oc * .12) + .3 + env.flash * 2;
    hemi.color.setRGB(.74 + (1 - night) * .1, .84, 1).lerp(grey, oc * .3);
    const cp = cam.position; fill.position.set(cp.x, cp.y + 2, cp.z); fill.target.position.set(f.x, 1.5, f.z); fill.intensity = lerp(.75, .5, night);   // soft light from the viewer keeps faces readable
    sunSpr.position.set(cp.x - sx * 300, sy * 300 + 20, cp.z - 150); sunSpr.material.opacity = clamp(sy * 3, 0, 1) * (1 - oc);
    moonSpr.position.set(cp.x + sx * 300, Math.max(30, -sy * 300 + 40), cp.z - 150); moonSpr.material.opacity = night * (1 - oc * .7);
    stars.position.copy(cp); stars.material.opacity = night * (1 - oc) * (.9 + skyK * .1); stars.material.size = 2.2 + skyK * .9; W.sky.position.copy(cp);
    { const o2 = night * (1 - oc) * skyK * .8; stars2.visible = o2 > .02; if (stars2.visible) { stars2.position.copy(cp); stars2.material.opacity = o2; } }
    for (const c of clouds) { c.userData.a += dt * .004; c.position.x = cp.x + Math.cos(c.userData.a) * c.userData.r; c.position.z = cp.z + Math.sin(c.userData.a) * c.userData.r;
      c.material.opacity = (.45 + oc * .5) * (1 - skyK * night * (1 - oc) * .55); c.material.color.copy(hor).lerp(new THREE.Color(1, 1, 1), .5 - night * .4).lerp(grey, oc * .5); }
    // seasons
    const s = env.season, snowTarget = s === 3 ? (wx === 'snow' ? 1 : .92) : 0;
    if (!env.ready) { env.ready = true; env.snowCover = snowTarget; }
    env.snowCover += (snowTarget - env.snowCover) * Math.min(1, dt * .2);
    const sc = env.snowCover;
    terrainMat.userData.u.uGrass.value.copy(SEASON.grass[s]); terrainMat.userData.u.uSnow.value = env.snowCover;
    leafMat.color.copy(SEASON.leaf[s]).lerp(WHITE, sc * .25); pineMat.color.copy(SEASON.pine[s]); MAT.frond.color.copy(FROND).lerp(FROST, sc * .4);   /* palms keep their fronds, frosted pale in snow */
    tuftMat.color.copy(SEASON.tuft[s]);
    snowM().userData.cover.value = sc * 1.12; const capsOn = sc > .02; for (const m of snowCaps) m.visible = capsOn;
    { const lk = s + ':' + capsOn + ':' + quality + lite; if (lk !== lastLook) { lastLook = lk; for (const c of chunkList) if (c.wild && c.job === 3) look(c); } }   // most of the grass sleeps under the snow; no flowers in winter
    frostMat.opacity = sc * .85; W.frost.visible = capsOn;
    hemi.groundColor.copy(EARTH).lerp(SNOWSHADE, sc * .85); if (sc > .01) hemi.color.lerp(tmpC2.setRGB(.62, .78, 1), sc * .6);   // snow throws blue light back up into the shadows
    // water
    const wc = tmpC.set('#5fb8cc').lerp(new THREE.Color('#1a3050'), night * .8).lerp(grey, oc * .3);
    seaMat.color.copy(wc); riverMat.color.copy(wc).lerp(new THREE.Color('#ffffff'), .12); lakeMat.color.copy(riverMat.color); lakeMat.map.offset.set(time * .003, time * .004); reefMat.opacity = .3 * (1 - night * .7); caveMat.opacity = .22 + night * .38 + Math.sin(time * 1.3) * .04; W.caveLight.intensity = night * 2.2; W.caveCrystals.material.emissiveIntensity = .35 + night * .45;
    for (const g of caveGlows) g.material.opacity = (.3 + night * .45) * (.8 + .2 * Math.sin(time * 1.7 + g.userData.p)); for (const b of boats) { b.position.y = .42 + Math.sin(time * 1.4 + b.userData.p) * .035; b.rotation.z = Math.sin(time * 1.1 + b.userData.p) * .04; } pondMat.color.copy(wc).lerp(new THREE.Color('#4a9a70'), .25);
    pondMat.map.offset.set(time * .004, -time * .003); riverMat.map.offset.set(0, -time * .25); fallMat.map.offset.y = time * 1.4;
    const sp = seaGeo.attributes.position, amp = wx === 'storm' ? .22 : .07;
    const sxo = Math.round(f.x / SEAC) * SEAC, szo = Math.round(f.z / SEAC) * SEAC; seaMesh.position.set(sxo, 0, szo); seaMat.map.offset.set(time * .006 + sxo / SEAP, time * .004 - szo / SEAP);
    for (let k = 0; k < sp.count; k++) { const x = seaBase[k * 3] + sxo, z = seaBase[k * 3 + 2] + szo; sp.setY(k, Math.sin(x * .3 + time * 1.2) * amp + Math.cos(z * .35 + time) * amp); }
    sp.needsUpdate = true;
    for (const fo of foam) { fo.userData.p = (fo.userData.p + dt * .5) % 1; const p = fo.userData.p; fo.position.set(fo.userData.x, fo.userData.y + p * .9, fo.userData.z + p * 1.2); fo.scale.setScalar(.6 + p * 1.4); fo.material.opacity = .6 * (1 - p); }
    for (const st of steam) { const u = st.userData; u.p = (u.p + dt * .22) % 1; st.position.set(HOT.x + Math.cos(u.a + u.p * 2) * (.4 + u.p * .8), HOT.y + .2 + u.p * 2.6, HOT.z + Math.sin(u.a) * .9); st.scale.setScalar(.8 + u.p * 1.8); st.material.opacity = .36 * Math.sin(u.p * Math.PI); }
    // lanterns & fireflies
    const lit = clamp(night * 1.3 + oc * .4 + sc * .3, 0, 1), gs = 2.2 + sc * (.5 + night * .5);   // lanterns stay softly lit all through a winter's day
    for (const l of lanternGlows) { l.glow.material.opacity = lit * (.75 + .1 * Math.sin(time * 3 + l.box.id)); l.glow.scale.set(gs, gs, 1); l.box.material.emissiveIntensity = .2 + lit * 1.2; }
    for (const m of winMats) m.emissiveIntensity = .25 + lit * .95;
    fireflies.material.opacity = (s === 1 || s === 0 ? night : 0) * (wx === 'rain' || wx === 'storm' ? 0 : .9);
    fireflies.visible = fireflies.material.opacity > 0;
    if (fireflies.material.opacity > 0) { const fp = fireflies.geometry.attributes.position, fb = fireflies.geometry.userData.base;
      for (let k = 0; k < fp.count; k++) fp.setXYZ(k, fb[k * 3] + Math.sin(time * .5 + k) * .8, fb[k * 3 + 1] + Math.sin(time * .9 + k * 2) * .4, fb[k * 3 + 2] + Math.cos(time * .4 + k) * .8); fp.needsUpdate = true; }
    // rain & snow follow the camera focus
    const rainOn = wx === 'rain' ? .55 : wx === 'storm' ? .8 : 0;
    rain.material.opacity += (rainOn - rain.material.opacity) * Math.min(1, dt * 2);
    if (rain.material.opacity > .02) { const p = rain.geometry.attributes.position, base = rain.geometry.userData.base, sp2 = wx === 'storm' ? 34 : 24;
      for (let k = 0; k < p.count; k += 2) { const by = base[k * 3 + 1]; const y = ((by - time * sp2) % 30 + 30) % 30;
        p.setXYZ(k, f.x + base[k * 3] + (wx === 'storm' ? y * .15 : 0), y, f.z + base[k * 3 + 2]); p.setXYZ(k + 1, f.x + base[k * 3] + .05 + (wx === 'storm' ? y * .15 - .15 : 0), y - .7, f.z + base[k * 3 + 2]); }
      p.needsUpdate = true; }
    const snowOn = wx === 'snow' ? .9 : 0; snow.material.opacity += (snowOn - snow.material.opacity) * Math.min(1, dt * 2);
    if (snow.material.opacity > .02) { const p = snow.geometry.attributes.position; snow.position.set(f.x, 0, f.z);
      for (let k = 0; k < p.count; k++) { let y = p.getY(k) - dt * 1.6; if (y < 0) y += 30; p.setY(k, y); p.setX(k, p.getX(k) + Math.sin(time + k) * dt * .3); } p.needsUpdate = true; }
    updatePlaces(dt, cam, night, oc); updateGrand(dt, night, oc); worksUpdate(dt, focus, lit, wx);
    // shadow camera follows the player
    sun.shadow.camera.updateProjectionMatrix();
    return { night, overcast: oc };
  }

  /* ---------------- family projects and home steps (twelfth pass) ----------------
     NNWorld.setProject(id, state) switches one of the seven family projects between its marked plot (false), a tidy
     "being planned" site ('planning') and its finished form (true). The rules of the land change at once and work before
     the island is drawn (decks, colliders, the bridge's trail, the lift); the pictures are made one project a frame, as a
     handful of merged meshes filed under the chunk they stand in, so they hide with distance like every other fixed thing
     and are never let go when the wild ground round them is. NNWorld.setHomeSteps(which, steps) does the same for the
     outside of a home: porch, garden bed, second storey and garden pond. Lit things use the shared lamp and window
     materials and the lanterns' own glow list, snow uses the shared snow caps, so night and winter come for free. */
  const colC = {}, colOf = c => c == null ? undefined : c.isColor ? c : colC[c] || (colC[c] = new THREE.Color(c));
  const _kq = new THREE.Quaternion(), _kx = new V3(1, 0, 0), _ka = new V3(), _kb = new V3();
  function kit(x, y, z) {   // gathers pieces by material; done() makes one mesh of each kind in a group standing at (x, y, z)
    const L = {}, g = new THREE.Group(); g.position.set(x, y, z);
    const K = (kind, geo, px, py, pz, c, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) => { (L[kind] || (L[kind] = [])).push({ geo, m: M4(px, py, pz, ry, sx, sy, sz, rx, rz), c: colOf(c) }); };
    K.g = g; K.h = (dx, dz) => H(x + dx, z + dz) - y;
    K.beam = (kind, a, b, w, h, c) => { _ka.set(a[0], a[1], a[2]); _kb.set(b[0], b[1], b[2]); const len = _ka.distanceTo(_kb); _kb.sub(_ka).normalize(); _kq.setFromUnitVectors(_kx, _kb);
      (L[kind] || (L[kind] = [])).push({ geo: Bx(len, h, w), m: new THREE.Matrix4().compose(new V3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), _kq.clone(), new V3(1, 1, 1)), c: colOf(c) }); };
    K.glow = (px, py, pz, par) => { const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })); glow.scale.set(2.2, 2.2, 1); glow.position.set(px, py, pz);
      const e = { glow, box: { id: lanternGlows.length, material: MAT.lamp } }; glow.userData.lg = e; lanternGlows.push(e); (par || g).add(glow); return glow; };
    K.lamp = (px, py, pz, par) => { K('lamp', Bx(.26, .3, .26), px, py, pz); K('wood', new THREE.ConeGeometry(.25, .18, 4), px, py + .25, pz, '#5a3a26', Math.PI / 4); K('cap', new THREE.ConeGeometry(.21, .13, 4), px, py + .31, pz, null, Math.PI / 4); return K.glow(px, py, pz, par); };
    K.sign = (px, py, pz, text, w, bg, fg) => { const s = sign(0, 0, 0, text, bg || '#ffe9a8', fg || '#7a5a1a', w || 2.4); if (s.parent) s.parent.remove(s); s.position.set(px, py, pz); s.userData.sign = 1; g.add(s); return s; };
    K.done = (mats, dull) => { for (const k in L) { const geo = merge(L[k]); delete L[k]; if (k === 'cap') { snowCap(geo, g, 0, 0, 0); continue; }
      const m = new THREE.Mesh(geo, (mats && mats[k]) || MAT[k]); m.castShadow = !NOCAST[k] && k !== 'glass' && k !== 'water' && !(dull && dull[k]); m.receiveShadow = true; if (k === 'water') m.renderOrder = 1; g.add(m); } return g; };
    return K;
  }
  function dropGroup(g) {   // takes a kit's group away for good: shapes, signs, glows and snow caps
    if (!g) return;
    g.traverse(o => { if (o.isSprite) { const i = lanternGlows.indexOf(o.userData.lg); if (i >= 0) lanternGlows.splice(i, 1); o.material.dispose(); return; }
      if (o.geometry && !o.userData.keepGeo) o.geometry.dispose(); if (o.userData.sign) { o.material.map.dispose(); o.material.dispose(); } const i = snowCaps.indexOf(o); if (i >= 0) snowCaps.splice(i, 1); });
    if (g.parent) g.parent.remove(g);
  }
  const solid = (x, z, r) => { const c = { x, z, r }; COLLIDERS.push(c); c.R = r; c.r = 0; return c; };   // a collider that can be switched on and off (off = no size)
  const colSet = (list, on) => { for (const c of list || []) c.r = on ? c.R : 0; };

  const PROJ = {}, PROJ_IDS = ['bridge', 'lift', 'boathouse', 'greenhouse', 'lamp', 'windmill', 'observatory'], PLOT_OF = { lamp: 'lampClimb' }, YEL = '#f0c040', FLAGS = ['#e8604c', '#f0c040', '#4a7ac8', '#5aa860'], BLOOM = ['#ff8ab0', '#ffe070', '#ffffff', '#c8a8ff', '#ff9a60', '#ff6a6a'];
  let BR = null, LF = null, JT = null, projDirty = false, homesDirty = false, mapT = 0, lastF = null; const RESV = [], HOMES = {};
  const RB = [0, 0, 0, 0];
  function resv(x, z) { return x > RB[0] && x < RB[1] && z > RB[2] && z < RB[3] ? pathDist(x, z, RESV) : 99; }   // how far a point is from a trail kept clear for a project that is not built yet
  /* where each project stands, worked out once from the real ground (this runs before the island is drawn) */
  function makeWorks() {
    const PL = SPOTS.plots, box = (x, z, hw, hd) => BOXES.push([x - hw, x + hw, z - hd, z + hd]);
    for (const id of PROJ_IDS) { const p = PL[PLOT_OF[id] || id], o = p.off || [0, 0]; PROJ[id] = { id, p, x: p.x + o[0], z: p.z + o[1], state: 0, g: null, cols: [[], [], []], wait: false, a: null, dirty: false }; }
    { const P = PROJ.bridge, p = P.p, z = p.z + (p.dz || 0); let cx = p.x, best = 1e9; for (let x = p.x - 8; x < p.x + 8; x += .1) { const d = riverDist(x, z)[0]; if (d < best) { best = d; cx = x; } }   // the Family Bridge: a real deck over the river, with a bay for its bench
      const hl = riverW(z) + 3.3, x0 = cx - hl, x1 = cx + hl, y = Math.max(H(x0 + .4, z), H(x1 - .4, z)) + .16, arch = x => y + .5 * Math.sin(Math.PI * clamp((x - x0) / (x1 - x0), 0, 1)), T = D.PROJECT_PATHS.bridge;
      T[3] = [+(x1 + .3).toFixed(2), z]; T[4] = [+(x0 - .3).toFixed(2), z];
      BR = { cx, z, x0, x1, y, arch, hw: 1.5, path: T, bench: { x: +cx.toFixed(2), z: +(z - 2.45).toFixed(2) }, site: { x: x1 + 3.2, z: z - 3.6 },
        decks: [{ x0, x1, z0: z - 1.5, z1: z + 1.5, y, arch, proj: 'bridge', span: true }, { x0: cx - 1.8, x1: cx + 1.8, z0: z - 2.9, z1: z - 1.5, y, arch, proj: 'bridge' }] };
      RESV.push(T); P.x = cx; P.z = z; RB[0] = Math.min(...T.map(q => q[0])) - 3; RB[1] = Math.max(...T.map(q => q[0])) + 3; RB[2] = Math.min(...T.map(q => q[1])) - 3; RB[3] = Math.max(...T.map(q => q[1])) + 3;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) P.cols[0].push(solid(cx + sx * (hl - .3), z + sz * 1.4, .3));
      P.cols[1] = P.cols[0].concat([solid(BR.site.x - .75, BR.site.z + .6, .9), solid(BR.site.x + .9, BR.site.z + .66, .6), solid(BR.site.x + 2.5, BR.site.z + 1.1, .5)]); box(BR.site.x, BR.site.z, 2.6, 2.2); }
    { const P = PROJ.lift, p = P.p, x = p.x; let zf = p.z; while (zf > p.z - 12 && slope(x, zf) < .5 && H(x, zf) < LAWN + 1) zf -= .1;   // the Old Lift: a cage at the cliff foot, a gangway onto the terrace
      let zt = zf; while (zt > zf - 6 && (H(x, zt) < UP - .25 || slope(x, zt) > .3)) zt -= .1;
      const zc = zf + 1.2, yb = H(x, zc) + .14, yt = Math.max(H(x, zt - .6), H(x, zt - 1.2)) + .05;
      LF = { x, zc, zf, zt, yb, yt, y: yb, t: 0, want: 0, ride: null, dur: 4.5, site: { x: x - 5, z: zc + 1.7 } };
      LF.decks = [{ x0: x - 1.1, x1: x + 1.1, z0: zc - 1.1, z1: zc + 1.1, y: yb, arch: () => LF.y, proj: 'lift', lift: true, cage: true }, { x0: x - .9, x1: x + .9, z0: zt - 1.3, z1: zc - 1.1, y: yt, proj: 'lift', lift: true }];
      Object.assign(SPOTS.liftBottom, { x, z: +(zc + 2.1).toFixed(2) }); Object.assign(SPOTS.liftTop, { x, z: +(zt - 2.2).toFixed(2) }); P.x = x; P.z = zc;
      const sg = solid(p.x + 2.4, p.z + 1.2, .8); P.cols[0] = [solid(x - 1.35, zc, .35), solid(x + 1.35, zc, .35), sg];
      P.cols[1] = P.cols[0].concat([solid(LF.site.x - .75, LF.site.z + .6, .9), solid(LF.site.x + .9, LF.site.z + .66, .6), solid(LF.site.x + 2.5, LF.site.z + 1.1, .5)]);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) P.cols[2].push(solid(x + sx * 1.3, zc + sz * 1.3, .26)); P.cols[2].push(solid(x + 1.9, zc + 1.9, .3), solid(x + 1.3, zt - 1.7, .3));
      box(x, zc - 1.5, 2.7, 4.3); box(LF.site.x, LF.site.z, 2.6, 2.2); }
    { const P = PROJ.boathouse, p = P.p; let z = p.z; while (islandInland(p.x, z) > -3 && z < BOUNDS.z1) z += .25;   // the boathouse jetty: a real deck out over the water
      JT = { x0: p.x - 1, x1: p.x + 1, z0: p.z + p.d / 2 - .2, z1: z + 3.5, y: .95, proj: 'boathouse', jetty: true }; box(p.x, (JT.z0 + JT.z1) / 2, 1.4, (JT.z1 - JT.z0) / 2);
      P.cols[2] = [solid(p.x - 1.25, p.z - .4, 2.45), solid(p.x + 1.25, p.z - .4, 2.45), solid(p.x + 3.55, p.z - .4, 1)]; }
    PROJ.greenhouse.cols[2] = [solid(PROJ.greenhouse.x - 1.4, PROJ.greenhouse.z, 2.35), solid(PROJ.greenhouse.x + 1.4, PROJ.greenhouse.z, 2.35)];
    PROJ.windmill.cols[2] = [solid(PROJ.windmill.x, PROJ.windmill.z, 2.75), solid(PROJ.windmill.x + 2.3, PROJ.windmill.z + 1.9, .6), solid(PROJ.windmill.x - 2.3, PROJ.windmill.z + 1.75, .5)];
    box(PROJ.observatory.x, PROJ.observatory.z, 3.9, 3.9); box(PROJ.observatory.x, PROJ.observatory.z + 4.6, 1.8, 1.5);
    PROJ.observatory.cols[2] = [solid(PROJ.observatory.x, PROJ.observatory.z, 3.2), solid(PROJ.observatory.x, PROJ.observatory.z + 3.5, 1)];
    for (const id of ['boathouse', 'greenhouse', 'windmill', 'observatory']) { const P = PROJ[id], p = P.p, w = p.w, d = p.d, sg = solid(p.x, p.z + d / 2 + 1, .8); P.cols[0] = [sg];
      P.cols[1] = [sg, solid(p.x - w * .25, p.z + d * .2, .9), solid(p.x + w * .3, p.z + d * .22, .6), solid(p.x + w / 2 + 1, p.z + d / 2 - .4, .5)]; }
    { const P = PROJ.lamp; P.x = POINT.x; P.z = POINT.z + 1.2; P.cols[2] = [solid(P.x + Math.sin(.35) * 2.35, P.z + Math.cos(.35) * 2.35, .5)]; }
    for (const id of PROJ_IDS) colSet(PROJ[id].cols[0], true);
  }
  function addPath(p, tag) { if (PATHS.includes(p)) return; PATHS.push(p); XPATHS.push(p); filePath(p, 1, tag); if (pathTx) pathTexture(); }
  function dropPath(p, tag) { const i = PATHS.indexOf(p); if (i < 0) return; PATHS.splice(i, 1); XPATHS.splice(XPATHS.indexOf(p), 1); for (const [k, l] of PSEG) PSEG.set(k, l.filter(s => s[5] !== tag)); if (pathTx) pathTexture(); }
  function mapSoon() { clearTimeout(mapT); mapT = setTimeout(() => { try { if (window.NNMap && NNMap.reset) NNMap.reset(); } catch (e) {} }, 250); }
  /* the rules of the land for a project's state: decks, colliders, paths. Safe before the island is drawn. */
  function projLogic(P, old) {
    colSet(P.cols[old], false);
    if (P.state === 2 && lastF && P.cols[2].some(c => Math.hypot(lastF.x - c.x, lastF.z - c.z) < c.R + .5)) P.wait = true; else { P.wait = false; colSet(P.cols[P.state], true); }   // nobody is ever walled in: a finished building turns solid once you have stepped out of its plot
    const dk = P.id === 'bridge' ? BR.decks : P.id === 'lift' ? LF.decks : P.id === 'boathouse' ? [JT] : null;
    if (dk) for (const d of dk) { const i = DECKS.indexOf(d); if (P.state === 2 && i < 0) DECKS.push(d); else if (P.state !== 2 && i >= 0) DECKS.splice(i, 1); }
    if (P.id === 'bridge') { if (P.state === 2) { addPath(BR.path, 'bridge'); SPOTS.bridgeBench = BR.bench; } else { dropPath(BR.path, 'bridge'); delete SPOTS.bridgeBench; } }
    if (P.id === 'lift') { const F = LF; if (F.ride) { F.ride = null; W.lift.riding = false; } F.t = F.want = lastF && walkH(lastF.x, lastF.z) > (F.yb + F.yt) / 2 ? 1 : 0; F.y = F.t ? F.yt : F.yb; }
  }
  function setProject(id, st) {
    const P = PROJ[id === 'lampClimb' ? 'lamp' : id]; if (!P) return false;
    const s = st === true || st === 'built' || st === 2 ? 2 : st === 'planning' || st === 1 ? 1 : 0; if (P.state === s) return true;
    const old = P.state; P.state = s; projLogic(P, old); P.dirty = true; projDirty = true; mapSoon(); return true;
  }
  const projectState = id => { const P = PROJ[id === 'lampClimb' ? 'lamp' : id]; return P ? (P.state === 2 ? 'built' : P.state === 1 ? 'planning' : 'plot') : null; };

  /* ---- the pictures ---- */
  function projBuild(P) {
    P.dirty = false; if (!built) return; if (P.g) { dropGroup(P.g); P.g = null; } P.a = null;
    let K = null;
    try { K = P.state === 2 ? BUILT[P.id](P) : PLOT[P.id] ? PLOT[P.id](P, P.state === 1) : plotBuild(P, P.state === 1); } catch (e) { console.error(e); if (window.NNSafe && NNSafe.errors) NNSafe.errors.push('world project ' + P.id + ': ' + (e && e.message)); return; }
    if (!K) return; P.g = K.done(K.mats); chunkAt(P.x, P.z).g.add(P.g);
    if (P.id === 'lamp' && beam) beam.userData.k = P.state === 2 ? 2.2 : 1;
  }
  /* a tidy "being planned" site: pegs and string with a row of little flags, a drawing board, stacked timber, cut stone, a sawhorse and a barrel */
  function siteDress(K, ox, oz, w, d) {
    const h = (dx, dz) => K.h(ox + dx, oz + dz), Pp = (kind, geo, dx, dy, dz, c, ...r) => K(kind, geo, ox + dx, h(dx, dz) + dy, oz + dz, c, ...r), ys = h(0, 0) + .62;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) Pp('trunk', Cy(.06, .07, .9, 5), sx * w / 2, .45, sz * d / 2);
    for (const sz of [-1, 1]) K('flat', Bx(w, .05, .05), ox, ys, oz + sz * d / 2, '#f6f0e0'); for (const sx of [-1, 1]) K('flat', Bx(.05, .05, d), ox + sx * w / 2, ys, oz, '#f6f0e0');
    for (let i = 0, n = Math.round(w / .6); i < n; i++) K('flat', new THREE.ConeGeometry(.11, .26, 3), ox - w / 2 + (i + .5) * w / n, ys - .14, oz + d / 2, FLAGS[i % 4], 0, 1, 1, .2, Math.PI);
    { const bx = w / 2 + 1, bz = d / 2 - .4, g0 = h(bx, bz), X = ox + bx, Z = oz + bz;   // the drawing board on its easel
      for (const [lx, lz] of [[-.45, .3], [.45, .3], [0, -.42]]) K.beam('wood', [X + lx, g0, Z + lz], [X + lx * .25, g0 + 1.32, Z + lz * .2 - .06], .07, .07, '#8a6240');
      K('wood', Bx(1.25, .9, .06), X, g0 + 1.02, Z + .06, '#f6efe0', 0, 1, 1, 1, -.3); K('flat', Bx(1.05, .7, .03), X, g0 + 1.035, Z + .105, '#3f78c8', 0, 1, 1, 1, -.3);
      for (const [lx, ly, lw] of [[0, .16, .7], [0, -.02, .5], [-.14, -.18, .34]]) K('flat', Bx(lw, .035, .02), X + lx, g0 + 1.045 + ly, Z + .135 + ly * .3, '#eaf4ff', 0, 1, 1, 1, -.3); }
    for (let l = 0; l < 3; l++) for (let j = 0; j < 3 - (l === 2 ? 1 : 0); j++) Pp('wood', Bx(2.2, .14, .2), -w * .25, .08 + l * .15, d * .2 + (j - 1 + (l === 2 ? .5 : 0)) * .24, (j + l) % 2 ? '#e0c08a' : '#d0a870', .12 + l * .03);
    for (const [bx, by, bz] of [[-.52, 0, 0], [0, 0, 0], [.52, 0, 0], [-.26, 1, .02], [.26, 1, .02], [0, 2, 0]]) Pp('stone', Bx(.48, .3, .36), w * .3 + bx, .15 + by * .31, d * .22 + bz, by % 2 ? '#d6cfc0' : '#c4bcae');
    { const sx = -w * .28, sz = -d * .28; Pp('wood', Bx(1.3, .1, .16), sx, .72, sz, '#a8703c'); const g0 = h(sx, sz); for (const ex of [-.5, .5]) for (const ez of [-.28, .28]) K.beam('wood', [ox + sx + ex, g0 + .7, oz + sz], [ox + sx + ex * 1.15, g0, oz + sz + ez], .06, .06, '#8a6240');
      Pp('wood', Bx(1.9, .05, .26), sx + .1, .8, sz, '#e0c08a', .5); }
    Pp('wood', Cy(.3, .26, .72, 10), w * .36, .36, -d * .32, '#a8703c'); for (const dy of [.16, .56]) Pp('flat', Cy(.31, .31, .05, 10), w * .36, dy, -d * .32, '#5a4636');
  }
  /* the four staked plots (boathouse, greenhouse, windmill, observatory): pegs, string and a name board */
  function plotBuild(P, plan) {
    const p = P.p, K = kit(p.x, H(p.x, p.z), p.z), w = p.w, d = p.d;
    if (plan) siteDress(K, 0, 0, w, d); else { for (const sx of [-1, 1]) for (const sz of [-1, 1]) K('trunk', Cy(.06, .07, .9, 5), sx * w / 2, K.h(sx * w / 2, sz * d / 2) + .45, sz * d / 2);
      for (const sz of [-1, 1]) K('flat', Bx(w, .05, .05), 0, .62, sz * d / 2, YEL); for (const sx of [-1, 1]) K('flat', Bx(.05, .05, d), sx * w / 2, .62, 0, YEL); }
    const sz = d / 2 + 1, sy = K.h(0, sz); for (const dx of [-1.03, 1.03]) K('trunk', Cy(.07, .07, 1.9, 6), dx, sy + .95, sz - .04); K.sign(0, sy + 1.55, sz, p.label, 2.7);
    return K;
  }
  const PLOT = {
    bridge(P, plan) { const B = BR, K = kit(B.cx, 0, B.z), L = (B.x1 - B.x0) / 2;   // marked posts on both banks
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x = sx * (L - .3), z = sz * 1.4, y = K.h(x, z); K('trunk', Cy(.09, .11, 1.5, 6), x, y + .75, z); K('flat', Bx(.26, .2, .26), x, y + 1.3, z, YEL); }
      if (plan) { siteDress(K, B.site.x - B.cx, B.site.z - B.z, 3, 2.6); K.beam('flat', [-(L - .3), K.h(-(L - .3), 1.4) + 1.2, 1.4], [L - .3, K.h(L - .3, 1.4) + 1.2, 1.4], .04, .04, '#f6f0e0'); K.beam('flat', [-(L - .3), K.h(-(L - .3), -1.4) + 1.2, -1.4], [L - .3, K.h(L - .3, -1.4) + 1.2, -1.4], .04, .04, '#f6f0e0'); }
      return K; },
    lift(P, plan) { const F = LF, p = P.p, K = kit(F.x, 0, F.zc), y = H(F.x, F.zc);   // two tall posts and a beam at the cliff foot
      for (const sx of [-1, 1]) K('trunk', Cy(.12, .15, 3.4, 6), sx * 1.35, y + 1.7, 0); K('wood', Bx(3.1, .2, .2), 0, y + 3.3, 0); K('flat', Bx(2, .08, 1.6), 0, y + .06, .2, '#9a7a54');
      const sz = p.z + 1.2 - F.zc, sy = K.h(2.4, sz); for (const dx of [-1.03, 1.03]) K('trunk', Cy(.07, .07, 1.9, 6), 2.4 + dx, sy + .95, sz - .04); K.sign(2.4, sy + 1.55, sz, p.label, 2.7);   /* beside the trail, not on it */
      if (plan) { siteDress(K, F.site.x - F.x, F.site.z - F.zc, 3, 2.6); K('wood', Cy(.34, .34, .1, 12), .5, y + 2.75, 0, '#a8703c', 0, 1, 1, 1, Math.PI / 2); K('flat', Cy(.025, .025, 2.3, 4), .5, y + 1.6, .32, '#c8b088'); }
      return K; },
    lamp(P, plan) { if (!plan) return null; const K = kit(P.x, H(P.x, P.z) - .1, P.z), dk = '#8a6240';   // scaffolding going up the lighthouse
      const at = (a, r, y) => [Math.sin(a) * r, y, Math.cos(a) * r], A = [.75, 1.45, 2.15, 2.85];
      for (const a of A) K.beam('wood', at(a, 2.2, 0), at(a, 2.1, 5.2), .09, .09, dk);
      for (let i = 0; i < A.length - 1; i++) for (const y of [1.9, 3.6]) { K.beam('wood', at(A[i], 2.18, y), at(A[i + 1], 2.18, y), .5, .06, '#e0c08a'); K.beam('wood', at(A[i], 2.2, y + .8), at(A[i + 1], 2.2, y + .8), .06, .06, dk); }
      K.beam('wood', at(.75, 2.5, 0), at(.8, 2.2, 1.9), .06, .06, dk); K.beam('wood', at(.45, 2.5, 0), at(.5, 2.2, 1.9), .06, .06, dk); for (let i = 1; i < 6; i++) K.beam('wood', at(.75, 2.5 - i * .05, i * .31), at(.45, 2.5 - i * .05, i * .31), .05, .05, dk);
      for (let i = 0, n = 5; i < n; i++) K('flat', new THREE.ConeGeometry(.11, .26, 3), Math.sin(A[0] + i * .5) * 2.3, 5.05, Math.cos(A[0] + i * .5) * 2.3, FLAGS[i % 4], 0, 1, 1, .2, Math.PI);
      return K; }
  };
  const BUILT = {
    /* the Family Bridge: an arched timber deck on piles, railed, with four lanterns and a bay with a bench to fish the woodland reach from */
    bridge() {
      const B = BR, K = kit(B.cx, 0, B.z), L = (B.x1 - B.x0) / 2, A = dx => B.arch(B.cx + dx), dk = '#7a5232', md = '#b07a44', lt = ['#dcb47c', '#cca26a'], hw = B.hw - .08, tilt = dx => Math.atan2(A(dx + .3) - A(dx - .3), .6);
      let i = 0; for (let dx = -L + .3; dx < L; dx += .6, i++) { const y = A(dx), rz = tilt(dx);
        K('plank', Bx(.58, .12, B.hw * 2), dx, y, 0, lt[i & 1], 0, 1, 1, 1, 0, rz); if (Math.abs(dx) < 1.8) K('plank', Bx(.58, .12, 1.4), dx, y, -B.hw - .7, lt[(i + 1) & 1], 0, 1, 1, 1, 0, rz);
        for (const sz of [-1, 1]) K('wood', Bx(.62, .3, .16), dx, y - .2, sz * hw, dk, 0, 1, 1, 1, 0, rz); }
      const post = (x, z) => { K('wood', Bx(.14, 1.1, .14), x, A(x) + .5, z, dk); K('wood', new THREE.ConeGeometry(.12, .14, 4), x, A(x) + 1.12, z, dk, Math.PI / 4); };
      const rail = pts => { for (let k = 0; k < pts.length - 1; k++) { const [ax, az] = pts[k], [bx, bz] = pts[k + 1], n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / .62));
        for (let s = 0; s < n; s++) { const xa = ax + (bx - ax) * s / n, za = az + (bz - az) * s / n, xb = ax + (bx - ax) * (s + 1) / n, zb = az + (bz - az) * (s + 1) / n;
          K.beam('wood', [xa, A(xa) + .98, za], [xb, A(xb) + .98, zb], .12, .1, md); K.beam('wood', [xa, A(xa) + .52, za], [xb, A(xb) + .52, zb], .07, .07, md); K.beam('cap', [xa, A(xa) + 1.05, za], [xb, A(xb) + 1.05, zb], .13, .05);
          if (s % 2 === 0 && (k || s)) post(xa, za);
          if (s % 2 === 0 && s + 2 <= n) { const xc = ax + (bx - ax) * (s + 2) / n, zc = az + (bz - az) * (s + 2) / n; K.beam('wood', [xa, A(xa) + .54, za], [xc, A(xc) + .96, zc], .05, .05, md); K.beam('wood', [xa, A(xa) + .96, za], [xc, A(xc) + .54, zc], .05, .05, md); } } } };
      const E = L - .12; rail([[-E, hw], [E, hw]]); rail([[-E, -hw], [-1.74, -hw], [-1.74, -hw - 1.36], [1.74, -hw - 1.36], [1.74, -hw], [E, -hw]]);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x = sx * E, z = sz * hw, y = A(x); K('wood', Bx(.24, 1.75, .24), x, y + .78, z, dk); K.lamp(x, y + 1.8, z); }   // four lantern posts
      for (const dx of [-2.1, 2.1]) { for (const sz of [-1, 1]) { K('wood', Cy(.15, .18, 2.6, 7), dx, A(dx) - 1.4, sz * (hw - .12), dk); for (const sd of [-1, 1]) K.beam('wood', [dx, A(dx) - 1.25, sz * (hw - .12)], [dx + sd * 1.1, A(dx + sd * 1.1) - .32, sz * (hw - .12)], .12, .12, dk); }
        K('wood', Bx(.2, .2, hw * 2 + .5), dx, A(dx) - .44, 0, dk); }
      for (const sx of [-1, 1]) K('plank', Bx(1, .1, B.hw * 2), sx * (L + .42), A(sx * L) - .15, 0, lt[0], 0, 1, 1, 1, 0, -sx * .3);
      { const zb = -hw - .98, y = A(0); K('wood', Bx(1.5, .1, .46), 0, y + .52, zb, '#c89a64'); K('wood', Bx(1.5, .42, .08), 0, y + .88, zb - .22, '#c89a64', 0, 1, 1, 1, -.12); for (const sx of [-1, 1]) K('wood', Bx(.1, .5, .42), sx * .64, y + .27, zb, '#8a6240'); K('cap', Bx(1.5, .05, .4), 0, y + .6, zb); }
      return K;
    },
    /* the Old Lift: a timber tower at the cliff foot with a cage on a rope, a great wheel under a little roof, a counterweight, and a gangway onto the terrace */
    lift(P) {
      const F = LF, K = kit(F.x, 0, F.zc), top = F.yt + 4.25, wy = F.yt + 3.35, dk = '#6a4630', md = '#a8703c', lt = ['#dcb47c', '#cca26a'], c = 1.3, gy = (dx, dz) => H(F.x + dx, F.zc + dz);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const b = Math.min(gy(sx * c, sz * c), F.yt) - .25; K('wood', Bx(.24, top - b, .24), sx * c, (top + b) / 2, sz * c, dk); }
      for (const sx of [-1, 1]) { K.beam('wood', [sx * c, F.yb + .35, c], [sx * c, F.yt - .35, -c], .1, .1, md); K.beam('wood', [sx * c, F.yb + .35, -c], [sx * c, F.yt - .35, c], .1, .1, md);
        K.beam('wood', [sx * c, F.yt + .25, c], [sx * c, top - .5, -c], .1, .1, md); K.beam('wood', [sx * c, F.yt + .25, -c], [sx * c, top - .5, c], .1, .1, md);
        for (const y of [F.yt - .1, top - .12]) K('wood', Bx(.16, .16, c * 2), sx * c, y, 0, dk); }
      for (const sz of [-1, 1]) K('wood', Bx(c * 2 + .24, .22, .22), 0, top - .12, sz * c, dk); K('wood', Bx(c * 2, .16, .16), 0, F.yt - .1, c, dk);
      K('shingle', gableGeo(3.5, 3.5, 1.05), 0, top, -1.75, '#a8583a'); K('cap', gableGeo(3.5 * .8, 3.3, 1.05 * .8), 0, top + .27, -1.65); for (const [z, ry] of [[c + .02, 0], [-c - .02, Math.PI]]) K('wood', triGeo(2.84, .86), 0, top, z, '#dcb47c', ry);
      K('wood', Bx(.18, .18, c * 2), .8, wy, 0, dk); for (const z of [-.3, .3]) K('wood', Bx(.07, top - F.yb, .07), 1.72, (top + F.yb) / 2, z, dk);
      K.sign(0, top - .62, c + .14, P.p.label, 2.2);
      { const z0 = F.zt - 1.3 - F.zc, z1 = -1.1; let i = 0; for (let z = z0; z < z1 - .05; z += .5, i++) K('wood', Bx(1.8, .1, .48), 0, F.yt, Math.min(z + .25, z1 - .24), lt[i & 1]);   // the gangway
        for (const sx of [-1, 1]) { K.beam('wood', [sx * .88, F.yt + .95, z0], [sx * .88, F.yt + .95, z1 - .2], .09, .09, md); K.beam('wood', [sx * .88, F.yt + .5, z0], [sx * .88, F.yt + .5, z1 - .2], .06, .06, md); K.beam('cap', [sx * .88, F.yt + 1.02, z0], [sx * .88, F.yt + 1.02, z1 - .2], .1, .05);
          for (let z = z0; z < z1 - .3; z += 1) K('wood', Bx(.1, 1.05, .1), sx * .88, F.yt + .48, z, dk); K.beam('wood', [sx * .8, F.yt - .08, (z0 + z1) / 2], [sx * c, F.yt - 1.5, -c], .1, .1, dk); } }
      K('wood', Bx(2.6, .08, 1.3), 0, gy(0, 1.8) + .05, 1.8, lt[1]);
      { const y = gy(1.9, 1.9); K('wood', Cy(.06, .08, 1.9, 6), 1.9, y + .95, 1.9); K.lamp(1.9, y + 2, 1.9); const z = F.zt - 1.7 - F.zc, y2 = gy(1.3, z); K('wood', Cy(.06, .08, 1.9, 6), 1.3, y2 + .95, z); K.lamp(1.3, y2 + 2, z); }
      /* the moving parts: cage, wheel, two ropes and the counterweight */
      const C = kit(0, F.y, 0); for (let k = 0; k < 4; k++) C('wood', Bx(2.2, .1, .53), 0, 0, -.825 + k * .55, lt[k & 1]); for (const sz of [-1, 1]) C('wood', Bx(2.3, .12, .14), 0, -.1, sz, dk);
      for (const sx of [-1, 1]) { for (const sz of [-1, 1]) C('wood', Bx(.1, 1.05, .1), sx * 1.04, .52, sz, md); C('wood', Bx(.1, .1, 2.1), sx * 1.04, 1.02, 0, md); C('wood', Bx(.07, .07, 2), sx * 1.04, .55, 0, md); C('wood', Bx(.1, 2.3, .1), sx * 1.04, 1.15, 0, dk); C('cap', Bx(.12, .05, 2.1), sx * 1.04, 1.09, 0); }
      C('wood', Bx(2.2, .14, .14), 0, 2.3, 0, dk); C('wood', To(.1, .03, 8), 0, 2.44, 0, '#4a4a54'); C('wood', Bx(.03, .3, .03), -.7, 2.1, 0, '#4a3020'); C.lamp(-.7, 1.82, 0); C.done(); K.g.add(C.g);
      const Wk = kit(.8, wy, 0); Wk('wood', To(.8, .07, 18), 0, 0, 0, md); for (let k = 0; k < 4; k++) Wk('wood', Bx(1.6, .07, .07), 0, 0, 0, dk, 0, 1, 1, 1, 0, k * Math.PI / 4); Wk('wood', Cy(.15, .15, .34, 8), 0, 0, 0, dk, 0, 1, 1, 1, Math.PI / 2); Wk.done(); K.g.add(Wk.g);
      const Cw = kit(1.72, F.yt, 0); Cw('stone', Bx(.5, .8, .5), 0, 0, 0, '#9a9488'); Cw('stone', Bx(.56, .08, .56), 0, .2, 0, '#5a5a64'); Cw('stone', Bx(.56, .08, .56), 0, -.2, 0, '#5a5a64'); Cw.done(); K.g.add(Cw.g);
      const rope = x => { const m = new THREE.Mesh(GEO.rope || (GEO.rope = new THREE.CylinderGeometry(.03, .03, 1, 5)), MAT.rope || (MAT.rope = lam({ color: '#cdb78c' }))); m.position.x = x; m.userData.keepGeo = 1; K.g.add(m); return m; };
      P.a = { cage: C.g, wheel: Wk.g, cw: Cw.g, r1: rope(0), r2: rope(1.6), wy }; liftPose(P.a);
      return K;
    },
    /* the Boathouse on Long Strand: a weatherboard shed with boat doors, an upturned boat on trestles, and a jetty you can walk and fish from */
    boathouse(P) {
      const y0 = H(P.x, P.z), K = kit(P.x, y0, P.z), wallC = '#c4dce8', trim = '#f6f0e0', roofC = '#3f6fb0', dk = '#5a3a22';
      K('stone', Bx(5.4, .6, 4), 0, .2, -.4, '#cfc8ba'); K('plank', Bx(5, 2.5, 3.6), 0, 1.7, -.4, wallC);
      K('shingle', gableGeo(5.9, 4.4, 1.7), 0, 2.95, -2.6, roofC); K('cap', gableGeo(5.9 * .8, 4.2, 1.7 * .8), 0, 2.95 + 1.7 * .2 + .06, -2.5); K('plank', triGeo(5, 1.45), 0, 2.95, 1.4, wallC); K('plank', triGeo(5, 1.45), 0, 2.95, -2.2, wallC, Math.PI);
      for (const sx of [-1, 1]) { K('flat', Bx(1.45, 2.1, .1), sx * .76, 1.55, 1.43, trim); for (const y of [.95, 2.15]) K('flat', Bx(1.45, .12, .05), sx * .76, y, 1.5, '#8ab0c8'); K.beam('flat', [sx * .08, .95, 1.5], [sx * 1.44, 2.15, 1.5], .05, .12, '#8ab0c8');
        K('win', Bx(.1, .8, 1), sx * 2.52, 1.9, -.4); K('flat', Bx(.08, .96, 1.16), sx * 2.5, 1.9, -.4, trim); }
      K('flat', Bx(3.3, .2, .14), 0, 2.72, 1.45, dk); K('win', Cy(.36, .36, .08, 14), 0, 3.52, 1.42, null, 0, 1, 1, 1, Math.PI / 2); K('flat', To(.39, .06, 14), 0, 3.52, 1.46, trim);
      K('flat', To(.3, .09, 12), 2.05, 1.7, 1.46, '#e8604c'); K.beam('wood', [-2.15, .5, 1.75], [-1.95, 2.7, 1.5], .07, .07, '#d8b078'); K.beam('wood', [-2.4, .5, 1.75], [-2.2, 2.7, 1.5], .07, .07, '#d8b078'); for (const x of [-1.95, -2.2]) K('wood', Bx(.2, .5, .04), x, 2.85, 1.48, '#d8b078');
      K('flat', new THREE.SphereGeometry(1, 10, 6, 0, 6.2832, 0, Math.PI / 2), 3.55, .62, -.4, '#e8604c', 0, .62, .55, 1.7); K('flat', Bx(.08, .08, 3.2), 3.55, 1.17, -.4, trim);
      for (const dz of [-.9, .9]) { K('wood', Bx(1.5, .1, .14), 3.55, .58, -.4 + dz, dk); for (const sx of [-1, 1]) K('wood', Bx(.1, .6, .1), 3.55 + sx * .65, .3, -.4 + dz, dk); }
      for (const [dx, dy, col] of [[0, 0, '#f0c850'], [.2, -.3, '#e8604c'], [-.1, -.6, '#4a7ac8']]) K('flat', Sp(.17, 7, 5), 2.62 + dx * .3, 1.5 + dy, 1.55, col);
      K('flat', Bx(.5, .06, .06), -2.3, 2.5, 1.62, dk); K.lamp(-2.1, 2.25, 1.75); K.sign(0, 3.0, 1.56, P.p.label, 2.1);
      /* the jetty */
      const jy = JT.y - y0, z0 = JT.z0 - P.z, z1 = JT.z1 - P.z; for (let z = z0; z < z1; z += .6) K('deck', Bx(2, .14, .55), 0, jy, z + .3); for (let z = z0 + 1.2; z < z1; z += 2.4) for (const sx of [-1, 1]) K('deckpost', Cy(.12, .14, 3, 6), sx * .92, jy - 1.2, z);
      for (const sx of [-1, 1]) K('deckpost', Cy(.14, .16, .7, 7), sx * .85, jy + .36, z1 - .35); K('flat', To(.22, .07, 10), -.55, jy + .1, z1 - 1.3, '#e8dcc0', 0, 1, 1, 1, Math.PI / 2);
      K('trunk', Cy(.07, .09, 2.2, 6), .86, jy + 1.1, z1 - 2.4); K.lamp(.86, jy + 2.3, z1 - 2.4);
      K('flat', new THREE.SphereGeometry(1, 10, 5, 0, 6.2832, Math.PI / 2, Math.PI / 2), -1.95, .34 - y0, z1 - 3.2, '#f0c850', 0, .62, .5, 1.55); K('flat', Bx(1.05, .06, .22), -1.95, .28 - y0, z1 - 3.2, '#a8703c'); K('flat', Cy(.6, .6, .04, 12), -1.95, .12 - y0, z1 - 3.2, '#c89a40', 0, 1, 1, 2.3);
      return K;
    },
    /* the Greenhouse by Nook Lane: a glass house on a brick footing, full of green, softly lit from inside after dark */
    greenhouse(P) {
      const K = kit(P.x, H(P.x, P.z), P.z), wh = '#f6f4ec', X2 = 2.7, Z2 = 1.95, th = Math.atan2(1.1, Z2), gr = ['#5aa04a', '#4a8a3a', '#7ab85a'];
      if (!MAT.glass) MAT.glass = new THREE.MeshPhongMaterial({ color: '#d4f2ec', transparent: true, opacity: .3, shininess: 90, depthWrite: false, side: THREE.DoubleSide, emissive: '#ffd890', emissiveIntensity: 0 });
      K('stone', Bx(5.6, .62, 4.1), 0, .26, 0, '#c88a6a'); K('flat', Bx(5.3, .06, 3.8), 0, .59, 0, '#6a5038');
      for (const sz of [-1, 1]) { K('glass', Bx(5.4, 1.62, .04), 0, 1.4, sz * Z2); K('glass', Bx(5.5, .04, 2.26), 0, 2.76, sz * Z2 / 2, null, 0, 1, 1, 1, sz * th); K('flat', Bx(5.5, .1, .1), 0, 2.2, sz * Z2, wh); K('flat', Bx(5.5, .08, .12), 0, .62, sz * Z2, wh);
        for (let k = 0; k <= 6; k++) { const x = -X2 + k * .9; if (sz < 0 || Math.abs(x) > .7) K('flat', Bx(.07, 1.6, .07), x, 1.4, sz * Z2, wh); K.beam('flat', [x, 2.2, sz * Z2], [x, 3.3, 0], .06, .06, wh); }
        K('cap', Bx(5.6, .06, .5), 0, 2.36, sz * (Z2 - .24), null, 0, 1, 1, 1, sz * th); }
      for (const sx of [-1, 1]) { K('glass', Bx(.04, 1.62, 3.9), sx * X2, 1.4, 0); K('glass', triGeo(3.9, 1.1), sx * X2, 2.2, 0, null, sx * Math.PI / 2); K('flat', Bx(.1, .1, 3.9), sx * X2, 2.2, 0, wh); K('flat', Bx(.07, 1.1, .07), sx * X2, 2.75, 0, wh); for (const z of [-.98, .98]) K('flat', Bx(.07, 1.6, .07), sx * X2, 1.4, z, wh); }
      K('flat', Bx(5.6, .1, .1), 0, 3.3, 0, wh); K('cap', Bx(5.6, .07, .32), 0, 3.37, 0);
      for (const sx of [-1, 1]) K('flat', Bx(.09, 1.85, .1), sx * .52, 1.5, Z2 + .03, wh); K('flat', Bx(1.13, .09, .1), 0, 2.42, Z2 + .03, wh); K('flat', Bx(.95, .75, .06), 0, 1, Z2 + .03, '#4a8a5a'); K('flat', Sp(.05, 6, 5), .34, 1.45, Z2 + .08, '#f0c850'); K('stone', Bx(1.5, .2, .6), 0, .08, Z2 + .42, '#c88a6a');
      K('wood', Bx(5, .7, .8), 0, .94, -1.4, '#8a6240'); for (let k = 0; k < 9; k++) { const x = -2.2 + k * .55; K('flat', Sp(.25, 6, 5), x, 1.47, -1.4, gr[k % 3], 0, 1, 1.15, 1); if (k % 2) K('flat', Sp(.1, 5, 4), x + .08, 1.74, -1.3, BLOOM[k % 6]); }
      K('wood', Bx(2.6, .92, 1.2), .6, 1.05, -.2, '#a87848'); for (const [x, hh] of [[-.3, .9], [.6, 1.1], [1.5, .8]]) { K('flat', Cy(.16, .13, .26, 8), x, 1.64, -.2, '#c86a4a'); K('flat', new THREE.ConeGeometry(.3, hh, 6), x, 1.77 + hh / 2, -.2, gr[1]); for (let j = 0; j < 3; j++) K('flat', Sp(.07, 5, 4), x + Math.sin(j * 2.1) * .2, 1.95 + j * .2, -.2 + Math.cos(j * 2.1) * .2, '#e8483a'); }
      for (const [x, z] of [[-2, .9], [-1.2, 1.2]]) { K('wood', Cy(.26, .22, .4, 8), x, .8, z, '#a8703c'); K('trunk', Cy(.04, .05, .7, 5), x, 1.3, z); K('flat', Sp(.38, 7, 5), x, 1.85, z, gr[2]); }
      K('flat', Bx(.03, .4, .03), 0, 3.05, 0, '#4a3020'); K.lamp(0, 2.74, 0); K.sign(0, 2.56, Z2 + .1, P.p.label, 2);
      K('wood', Cy(.34, .3, .8, 10), X2 + .55, .4, -1.2, '#a8703c'); K('flat', Cy(.3, .3, .04, 10), X2 + .55, .79, -1.2, '#7ab8d8'); for (const [dx, dy] of [[0, 0], [.34, 0], [.17, .26]]) K('flat', Cy(.17, .13, .26, 8), -X2 - .5 + dx, .13 + dy, 1, '#c86a4a');
      for (const sx of [-1, 1]) { K('wood', Bx(1.5, .34, .44), sx * 1.75, .19, Z2 + .46, '#a8703c'); for (let j = 0; j < 4; j++) { K('flat', Sp(.13, 5, 4), sx * 1.75 + (j - 1.5) * .34, .5, Z2 + .46, BLOOM[(j + (sx > 0 ? 2 : 0)) % 6]); K('flat', Sp(.11, 5, 4), sx * 1.75 + (j - 1.5) * .34 + .1, .4, Z2 + .52, gr[j % 3]); } }
      return K;
    },
    /* the Lamp Room: an outside stair winding up the lighthouse, a railed gallery and a properly lit lamp */
    lamp(P) {
      const K = kit(P.x, H(P.x, P.z) - .1, P.z), iron = '#4a4a54', dk = '#7a5232', rT = h => 1.5 - clamp((h - .7) / 6.8, 0, 1) * .64, N = 36, th0 = .6, dth = .2, y0 = .82, rise = (7.5 - y0) / N; let prev = null;
      K('stone', Bx(.95, .26, .55), Math.sin(th0 - .5) * 2.5, .1, Math.cos(th0 - .5) * 2.5, '#cfc8ba', th0 - .5 - Math.PI / 2); K('stone', Bx(.95, .26, .55), Math.sin(th0 - .25) * 2.38, .36, Math.cos(th0 - .25) * 2.38, '#d6cfc0', th0 - .25 - Math.PI / 2); K('stone', Bx(.95, .26, .55), Math.sin(th0 - .02) * 2.1, .6, Math.cos(th0 - .02) * 2.1, '#cfc8ba', th0 - .02 - Math.PI / 2);
      for (let i = 0; i <= N; i++) { const th = th0 + i * dth, y = y0 + i * rise, r0 = rT(y), ro = r0 + .8, rm = (r0 - .05 + ro) / 2, sx = Math.sin(th), cz = Math.cos(th), o = [sx * (ro - .05), y, cz * (ro - .05)];
        K('wood', Bx(ro - r0 + .05, .08, .46), sx * rm, y, cz * rm, i & 1 ? '#c89a64' : '#b88858', th - Math.PI / 2); if (i % 3 === 0) K.beam('wood', [sx * (ro - .12), y - .05, cz * (ro - .12)], [sx * (rT(y - .6) + .02), y - .62, cz * (rT(y - .6) + .02)], .07, .07, dk);
        if (i % 2 === 0) K('flat', Cy(.03, .03, .86, 5), o[0], y + .43, o[2], iron); if (prev) K.beam('flat', [prev[0], prev[1] + .86, prev[2]], [o[0], o[1] + .86, o[2]], .05, .05, iron); prev = o; }
      for (let k = 0; k < 12; k++) { const a = k / 12 * 6.2832; K('flat', Cy(.03, .03, .86, 5), Math.sin(a) * 1.2, 8.07, Math.cos(a) * 1.2, iron); } for (const y of [8.5, 8.08]) K('flat', To(1.2, .03, 18), 0, y, 0, iron, 0, 1, 1, 1, Math.PI / 2);
      K('lamp', Cy(.64, .64, .56, 12), 0, 8.14, 0); for (let k = 0; k < 8; k++) { const a = k / 8 * 6.2832; K('flat', Cy(.035, .035, 1.02, 4), Math.sin(a) * .66, 8.14, Math.cos(a) * .66, iron); } for (const y of [7.68, 8.6]) K('flat', Cy(.7, .7, .07, 12), 0, y, 0, iron);
      for (const [th, y] of [[-.55, 2.5], [2.4, 4.3], [-.9, 5.9]]) { const r = rT(y) * .985; K('win', Bx(.36, .52, .12), Math.sin(th) * r, y + .7, Math.cos(th) * r, null, th); }
      K('flat', Bx(.06, .06, .4), -.7, 2.62, 1.62, iron); K.lamp(-.7, 2.36, 1.78);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glow, color: '#ffe6a8', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0, fog: false })); halo.scale.set(9, 9, 1); halo.position.set(0, 8.14, 0); K.g.add(halo); P.a = { halo };
      return K;
    },
    /* the Windmill at West Point: a white tower with a gallery, a shingled cap and four sails that turn with the wind */
    windmill(P) {
      const K = kit(P.x, H(P.x, P.z), P.z), dk = '#6a4630', wh = '#f6efe0', rT = y => (2.35 - clamp((y - .6) / 6.4, 0, 1) * .8) * .924, e8 = Math.PI / 8;
      K('stone', Cy(2.5, 2.65, .7, 8), 0, .25, 0, '#cfc8ba', e8); K('plank', Cy(1.55, 2.35, 6.4, 8), 0, 3.8, 0, wh, e8);
      K('wood', Cy(2.6, 2.5, .12, 8), 0, 2.7, 0, '#a8703c', e8); for (let k = 0; k < 8; k++) { const a = k / 8 * 6.2832 + e8; K('wood', Bx(.09, .8, .09), Math.sin(a) * 2.5, 3.14, Math.cos(a) * 2.5, dk); K.beam('wood', [Math.sin(a) * 2.5, 3.52, Math.cos(a) * 2.5], [Math.sin(a + .7854) * 2.5, 3.52, Math.cos(a + .7854) * 2.5], .08, .08, dk); K.beam('wood', [Math.sin(a) * 2.4, 2.64, Math.cos(a) * 2.4], [Math.sin(a) * 2, 1.7, Math.cos(a) * 2], .08, .08, dk); }
      K('shingle', new THREE.ConeGeometry(1.95, 1.7, 8), 0, 7.85, 0, '#a8583a', e8); K('cap', new THREE.ConeGeometry(1.95 * .74, 1.7 * .74, 8), 0, 7.85 + .85 * .26 + .06, 0, null, e8); K('flat', Sp(.14, 7, 5), 0, 8.74, 0, '#f0c850');
      K('flat', Bx(1.14, 2.02, .1), 0, 1.56, rT(1.5) + .02, wh); K('flat', Bx(1, 1.9, .12), 0, 1.5, rT(1.5) + .05, '#7a5030'); K('flat', Sp(.06, 6, 5), .34, 1.5, rT(1.5) + .13, '#f0c850');
      for (const [a, y] of [[0, 4.5], [.7854, 3.9], [-.7854, 5.2], [1.5708, 2]]) { const r = rT(y) + .02; K('flat', Bx(.66, .86, .08), Math.sin(a) * r, y, Math.cos(a) * r, wh, a); K('win', Bx(.52, .72, .1), Math.sin(a) * (r + .02), y, Math.cos(a) * (r + .02), null, a); }
      K('wood', Cy(.17, .17, 1.7, 8), 0, 6.2, 2.2, dk, 0, 1, 1, 1, Math.PI / 2);
      const S = kit(0, 6.2, 2.98); for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, c = Math.cos(a), s = Math.sin(a), at = (x, y) => [x * c - y * s, x * s + y * c];
        { const [x, y] = at(0, 2); S('wood', Bx(.13, 3.9, .09), x, y, 0, dk, 0, 1, 1, 1, 0, a); } { const [x, y] = at(.5, 2.35); S('flat', Bx(.86, 3, .04), x, y, -.02, '#f6ecd2', 0, 1, 1, 1, 0, a); }
        for (let j = 0; j < 6; j++) { const [x, y] = at(.5, .95 + j * .56); S('wood', Bx(.9, .05, .07), x, y, .02, dk, 0, 1, 1, 1, 0, a); } { const [x, y] = at(.94, 2.35); S('wood', Bx(.05, 3, .07), x, y, .02, dk, 0, 1, 1, 1, 0, a); } }
      S('wood', Sp(.24, 8, 6), 0, 0, .06, dk); S.done(); K.g.add(S.g); P.a = { sails: S.g };
      K('stone', Cy(.7, .7, .2, 14), -2.3, .62, 1.75, '#bdb5a6', 0, 1, 1, 1, 0, -1.22); for (const [dx, dy, dz] of [[0, 0, 0], [.5, 0, -.1], [.24, .36, -.04]]) K('flat', Sp(.32, 7, 5), 2.2 + dx, .24 + dy, 1.9 + dz, '#e8dcc0', dx * 2, 1, .72, .82);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 9; j++) { const x = 3.75 + i * .5 + (j & 1) * .12, z = -2.6 + j * .55; K('flat', new THREE.ConeGeometry(.15, .62, 4), x, K.h(x, z) + .3, z, (i + j) & 1 ? '#e8c860' : '#dcb850', j * .7); }
      K('flat', Bx(.06, .06, .4), .95, 2.45, rT(2.4) + .2, dk); K.lamp(.95, 2.2, rT(2.4) + .36); K.sign(0, 3.12, 2.62, P.p.label, 2.2);
      return K;
    },
    /* the Observatory in the far Highlands: a stone drum on a plinth under a verdigris dome, its telescope looking out of the slit */
    observatory(P) {
      const K = kit(P.x, H(P.x, P.z), P.z), st = '#ece6d8', iron = '#5e6e80', brass = '#d8a850';
      K('stone', Cy(3, 3.2, 2.6, 20), 0, -.8, 0, '#d8d0c0'); K('stone', Cy(2.4, 2.4, 2.5, 20), 0, 1.75, 0, st); K('stone', Cy(2.52, 2.52, .22, 20), 0, 3, 0, '#bdb5a6');
      K('flat', new THREE.SphereGeometry(2.4, 20, 8, 0, 6.2832, 0, Math.PI / 2), 0, 3.1, 0, '#8fbcb4'); K('flat', new THREE.SphereGeometry(2.44, 3, 8, Math.PI / 2 - .17, .34, .1, 1.34), 0, 3.1, 0, '#27323e'); for (const d of [-.2, .2]) K('flat', new THREE.SphereGeometry(2.46, 1, 8, Math.PI / 2 + d - .02, .04, .08, 1.38), 0, 3.1, 0, '#6f9a94');
      K('cap', new THREE.SphereGeometry(2.46, 20, 4, 0, 6.2832, 0, .8), 0, 3.1, 0); K('flat', Sp(.15, 8, 6), 0, 5.56, 0, brass);
      K('flat', Cy(.2, .27, 2.3, 10), 0, 4.75, 1.72, brass, 0, 1, 1, 1, .86); K('flat', Cy(.24, .24, .12, 10), 0, 5.5, 2.59, '#3a4a6a', 0, 1, 1, 1, .86);
      K('stone', Bx(1.7, 2.2, 1.1), 0, 1.6, 2.75, st); K('shingle', gableGeo(2.1, 1.35, .6), 0, 2.7, 2.08, iron); K('cap', gableGeo(2.1 * .8, 1.3, .6 * .8), 0, 2.84, 2.1); K('stone', triGeo(1.7, .5), 0, 2.7, 3.31, st);
      K('flat', Bx(.95, 1.7, .1), 0, 1.4, 3.32, '#3a4a6a'); K('flat', Sp(.09, 6, 5), 0, 1.75, 3.38, '#f0c850', 0, 1, 1, .4); for (const [y, z] of [[.35, 3.55], [.1, 4], [-.15, 4.45]]) K('stone', Bx(1.9, .3, .5), 0, y, z, '#d8d0c0');
      for (const a of [.95, -.95, 2.2, -2.2, Math.PI]) { K('win', Cy(.34, .34, .1, 12), Math.sin(a) * 2.38, 1.95, Math.cos(a) * 2.38, null, a - Math.PI / 2, 1, 1, 1, 0, Math.PI / 2); K('stone', Cy(.42, .42, .06, 12), Math.sin(a) * 2.36, 1.95, Math.cos(a) * 2.36, '#bdb5a6', a - Math.PI / 2, 1, 1, 1, 0, Math.PI / 2); }
      for (let k = 0; k < 16; k++) { const a = k / 16 * 6.2832 + .196; if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < .5) continue; K('flat', Cy(.04, .04, .72, 5), Math.sin(a) * 2.85, .86, Math.cos(a) * 2.85, iron); }
      K('flat', To(2.85, .035, 28, 6.2832 - 1.1), 0, 1.2, 0, iron, 0, 1, 1, 1, Math.PI / 2, Math.PI / 2 + .55);
      for (const sx of [-1, 1]) K.lamp(sx * .72, 2.15, 3.42);
      { const x = 2.15, z = 1.45; for (let k = 0; k < 3; k++) K.beam('flat', [x + Math.sin(k * 2.09) * .3, .5, z + Math.cos(k * 2.09) * .3], [x, 1.45, z], .04, .04, iron); K.beam('flat', [x - .3, 1.36, z - .25], [x + .34, 1.7, z + .3], .12, .12, brass); }
      K.sign(0, 3.62, 3.2, P.p.label, 2.3, '#e8e4ff', '#4a3a7a');
      return K;
    }
  };
  function liftPose(a) { const F = LF; a.cage.position.y = F.y; a.wheel.rotation.z = -(F.y - F.yb) / .8; const cw = F.yb + .95 + (F.yt - F.y), t1 = F.y + 2.47, t2 = cw + .4; a.cw.position.y = cw;
    a.r1.position.y = (a.wy + t1) / 2; a.r1.scale.y = Math.max(.05, a.wy - t1); a.r2.position.y = (a.wy + t2) / 2; a.r2.scale.y = Math.max(.05, a.wy - t2); }
  /* the lift's ride: stand on the cage, call liftRide, and the cage (a moving deck) carries whoever stands on it. While it moves
     nothing off the cage is at the rider's height, so blocked() keeps them aboard without any help from the game. */
  function liftAt(x, z) { const F = LF; if (PROJ.lift.state !== 2 || F.ride || (F.t !== 0 && F.t !== 1) || Math.abs(x - F.x) > 1.05 || Math.abs(z - F.zc) > 1.05) return null; return F.t === 0 ? { dir: 'up', label: 'Ride up' } : { dir: 'down', label: 'Ride down' }; }
  function liftRide(dir, onDone) { const F = LF; if (PROJ.lift.state !== 2 || F.ride) return false; if (typeof dir === 'function') { onDone = dir; dir = null; } dir = dir || (F.t < .5 ? 'up' : 'down');
    if ((dir === 'up' && F.t !== 0) || (dir === 'down' && F.t !== 1)) return false; F.ride = { dir, done: onDone }; F.want = dir === 'up' ? 1 : 0; W.lift.riding = true; W.lift.dir = dir; return true; }

  /* Someone else's ride: the game hands over where the family members nearby stand (anything with x, y, z). While one of them
     stands on the cage's footprint, and you are not riding yourself, the cage stays under the nearest of them, so nobody is
     seen rising through the air or left standing on nothing. When they step off, the cage carries on as usual. */
  function liftFollow(pts) { const F = LF; if (PROJ.lift.state !== 2 || F.ride || !pts) { F.peer = false; return false; } let best = null, bd = 1e9;
    for (const p of pts) { if (!p || Math.abs(p.x - F.x) > 1.15 || Math.abs(p.z - F.zc) > 1.15 || p.y < F.yb - .4 || p.y > F.yt + .5) continue; const d = Math.hypot(p.x - F.x, p.z - F.zc); if (d < bd) { bd = d; best = p; } }
    if (!best) { F.peer = false; return false; }
    F.peer = true; F.y = clamp(best.y - .08, F.yb, F.yt); const u = clamp((F.y - F.yb) / Math.max(.01, F.yt - F.yb), 0, 1); F.t = u < .02 ? 0 : u > .98 ? 1 : clamp(.5 - Math.sin(Math.asin(1 - 2 * u) / 3), .001, .999); F.want = u > .5 ? 1 : 0; if (F.t === 0) F.y = F.yb; else if (F.t === 1) F.y = F.yt;
    if (PROJ.lift.a) liftPose(PROJ.lift.a); W.lift.y = F.y; W.lift.t = F.t; return true; }

  /* ---- homes: the outside of your own nook and of the family cabins ---- */
  const STEP_AS = { porch: 'porch', garden: 'garden', cottage: 'cottage', storey: 'cottage', pond: 'pond' }, GARDEN_LOOKS = ['Cottage flowers', 'Tulip rows', 'Kitchen garden', 'Lavender and herbs', 'Sunflowers'];
  function homeOf(which) { const k = which === 'me' ? 'me' : typeof which === 'number' || /^\d+$/.test(which) ? +which : null, spot = k === 'me' ? SPOTS.nook : k === null ? null : SPOTS.lane[k]; if (!spot) return null;
    return HOMES[k] || (HOMES[k] = { k, spot, cab: null, sc: k === 'me' ? 1 : .86, st: {}, look: 0, g: null, key: '', cols: null, dirty: false }); }
  function setHomeSteps(which, steps, opt) {
    const h = homeOf(which); if (!h) return false; const st = {}; let look = opt && opt.look != null ? opt.look : null;
    for (let s of Array.isArray(steps) ? steps : []) { if (s && typeof s === 'object') { if (s.id === 'garden' && s.look != null) look = s.look; s = s.id; } if (typeof s !== 'string') continue; const q = s.split(':'), n = STEP_AS[q[0]]; if (!n) continue; st[n] = 1; if (n === 'garden' && q[1]) look = q[1]; }
    h.st = st; if (look != null) h.look = clamp(look | 0, 0, GARDEN_LOOKS.length - 1); h.dirty = true; homesDirty = true; return true;
  }
  function homePond(which) { const h = homeOf(which); if (!h || !h.st.pond || !h.spot.pond) return null; const p = h.spot.pond; return { x: p.x, z: p.z, y: +(H(p.x, p.z) + .2).toFixed(3), r: 1 }; }
  /* where a home's outside things stand, for whoever puts furniture, fish or visitors there: { plot, pond (null until built), porch (null until built): { bench, lamp, spots: two free places for a piece } } */
  function homeSpots(which) { const h = homeOf(which); if (!h) return null; const s = h.spot, sc = h.sc, y = H(s.x, s.z);
    return { plot: s.plot || null, pond: homePond(which), porch: h.st.porch ? { y: +(y + .1 * sc).toFixed(3), bench: { x: s.x - 1.8 * sc, z: s.z + 2.84 * sc }, lamp: { x: s.x + 1.8 * sc, y: y + 1.84 * sc, z: s.z + 3.68 * sc }, spots: [{ x: s.x + 1.8 * sc, z: s.z + 3.1 * sc }, { x: s.x - 3.6 * sc, z: s.z + 3.2 * sc }] } : null }; }
  function homePorch(K) {   // local to the cabin: its front wall is at z = 2.4
    K('wood', Bx(5.6, .12, 1.5), 0, .04, 3.15, '#c8a070'); for (const x of [-2.65, -.95, .95, 2.65]) K('trim', Bx(.14, 2.3, .14), x, 1.15, 3.8); K('trim', Bx(5.6, .14, .14), 0, 2.32, 3.8);
    K('roofc', Bx(5.9, .1, 1.78), 0, 2.62, 3.24, null, 0, 1, 1, 1, .26); K('cap', Bx(5.7, .06, 1.5), 0, 2.7, 3.24, null, 0, 1, 1, 1, .26);
    for (const sx of [-1, 1]) { K('trim', Bx(1.7, .08, .08), sx * 1.8, .86, 3.8); K('trim', Bx(.08, .08, 1.4), sx * 2.65, .86, 3.1); for (let j = 0; j < 4; j++) K('trim', Bx(.05, .76, .05), sx * (1.26 + j * .36), .48, 3.8); for (let j = 0; j < 3; j++) K('trim', Bx(.05, .76, .05), sx * 2.65, .48, 2.72 + j * .36); }
    K('wood', Bx(1.3, .1, .42), -1.8, .52, 2.84, '#c89a64'); K('wood', Bx(1.3, .4, .08), -1.8, .88, 2.62, '#c89a64', 0, 1, 1, 1, -.1); for (const dx of [-.56, .56]) K('wood', Bx(.1, .5, .38), -1.8 + dx, .27, 2.84, '#8a6240');
    K('wood', Bx(.03, .3, .03), 1.8, 2.12, 3.68, '#4a3020'); K.lamp(1.8, 1.84, 3.68); K('wood', Bx(.9, .03, .5), 0, .115, 3.2, '#c8443a');
  }
  function homeStorey(K) {   // a second storey under the lifted roof, flower boxes, a weathervane, and smoke from the chimney
    K('wall', Bx(5.8, 2.3, 5), 0, 4.05, 0); K('trim', Bx(6, .16, 5.2), 0, 2.95, 0);
    for (const dx of [-1.5, 1.5]) { K('trim', Bx(1.16, 1.06, .08), dx, 4.15, 2.5); K('win', Bx(1, .9, .1), dx, 4.15, 2.52); K('wood', Bx(1.2, .2, .26), dx, 3.52, 2.64, '#8a6240'); for (let j = 0; j < 4; j++) K('wood', Sp(.09, 5, 4), dx + (j - 1.5) * .28, 3.7, 2.66, BLOOM[(j + (dx > 0 ? 3 : 0)) % 6]); }
    for (const sx of [-1, 1]) { K('trim', Bx(.08, 1.06, 1.16), sx * 2.9, 4.15, 0); K('win', Bx(.1, .9, 1), sx * 2.92, 4.15, 0); }
    K('wood', Cy(.035, .035, 1, 5), 0, 7.7, 0, '#4a4a54'); K('wood', Bx(.95, .05, .05), 0, 8.02, 0, '#d8a850', .6); K('wood', new THREE.ConeGeometry(.12, .26, 4), Math.cos(.6) * .52, 8.02, -Math.sin(.6) * .52, '#d8a850', .6, 1, 1, .3, 0, -Math.PI / 2);
    K('wood', Sp(.17, 6, 4), -Math.cos(.6) * .2, 8.24, Math.sin(.6) * .2, '#d8a850', .6, 1.5, .9, .3); for (const ry of [0, Math.PI / 2]) K('wood', Bx(.5, .035, .035), 0, 7.62, 0, '#4a4a54', ry);
    const sm = []; for (let i = 0; i < 2; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.dot, color: '#f4f2ee', transparent: true, opacity: 0, depthWrite: false })); s.position.set(1.6, 7.8, -.6); s.userData = { p: i / 2, a: i * 2.1 }; K.g.add(s); sm.push(s); }
    return sm;
  }
  function homeApply(h) {
    h.dirty = false; const st = h.st, sc = h.sc, s = h.spot;
    if (!h.cols) h.cols = { porch: [solid(s.x - 2.65 * sc, s.z + 3.8 * sc, .2), solid(s.x + 2.65 * sc, s.z + 3.8 * sc, .2), solid(s.x - 1.8 * sc, s.z + 2.9 * sc, .55)], pond: s.pond ? [solid(s.pond.x, s.pond.z, 1.25)] : [] };
    if (h.cab) h.cab.setSteps(st); colSet(h.cols.porch, !!st.porch && !!h.cab); colSet(h.cols.pond, !!st.pond && !!h.cab);
    const key = !h.cab ? '' : (st.garden ? 'g' + h.look : '') + (st.pond ? 'p' : ''); if (key === h.key) return; h.key = key; if (h.g) { dropGroup(h.g); h.g = null; } if (!key) return;
    const p = s.plot, K = kit(p.x, H(p.x, p.z), p.z), gr = ['#5aa04a', '#4a8a3a', '#7ab85a']; let sd = 97 + (h.k === 'me' ? 0 : (h.k + 1) * 131); const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    if (st.garden) { const lk = h.look;   // a bed inside the staked plot: timber edging, dark earth, and its planting
      for (const sz of [-1, 1]) K('flat', Bx(2.56, .2, .09), 0, .09, sz * .95, '#8a6240'); for (const sx of [-1, 1]) K('flat', Bx(.09, .2, 1.9), sx * 1.24, .09, 0, '#8a6240'); K('flat', Bx(2.4, .12, 1.82), 0, .08, 0, '#6a4a30');
      const stem = (x, z, hh) => K('flat', Cy(.02, .025, hh, 3), x, .14 + hh / 2, z, gr[1]);
      if (lk === 1) for (let i = 0; i < 3; i++) for (let j = 0; j < 7; j++) { const x = -1 + j * .33, z = -.6 + i * .6; stem(x, z, .34); K('flat', Sp(.085, 5, 4), x, .52, z, ['#e8483a', '#ffd040', '#ff8ab0'][i], 0, 1, 1.5, 1); K('flat', new THREE.ConeGeometry(.07, .26, 3), x + .07, .26, z, gr[0]); }
      else if (lk === 2) { for (let j = 0; j < 5; j++) { K('flat', Sp(.2, 6, 4), -1 + j * .5, .24, -.6, j & 1 ? '#8ac86a' : '#9ad07a', j, 1, .7, 1); K('flat', new THREE.ConeGeometry(.1, .3, 5), -1 + j * .5, .28, 0, gr[2]); K('flat', new THREE.ConeGeometry(.05, .12, 4), -1 + j * .5, .14, .06, '#f08a3a', 0, 1, 1, 1, Math.PI); }
        for (const [x, s2] of [[-.85, .24], [-.2, .19]]) { K('flat', Sp(s2, 8, 6), x, s2 * .78 + .1, .62, '#e8842a', 0, 1, .8, 1); K('flat', Cy(.03, .04, .1, 5), x, s2 * 1.6 + .1, .62, '#4a7a2a'); }
        for (const x of [.5, 1]) { K('flat', Cy(.025, .025, .9, 4), x, .56, .62, '#8a6240'); K('flat', new THREE.ConeGeometry(.2, .7, 5), x, .56, .62, gr[1]); for (let j = 0; j < 3; j++) K('flat', Sp(.06, 5, 4), x + Math.sin(j * 2.2) * .14, .4 + j * .16, .62 + Math.cos(j * 2.2) * .14, '#e8483a'); } }
      else if (lk === 3) for (let i = 0; i < 2; i++) for (let j = 0; j < 4; j++) { const x = -.93 + j * .62, z = -.45 + i * .9; K('flat', Sp(.24, 6, 4), x, .28, z, i ? '#7a9a78' : '#8aa888', j, 1, .8, 1); if ((i + j) % 3) for (let k = 0; k < 4; k++) K('flat', new THREE.ConeGeometry(.035, .3, 4), x + Math.sin(k * 1.7 + j) * .15, .6, z + Math.cos(k * 1.7 + j) * .15, k & 1 ? '#a88ae0' : '#8a6ad0'); }
      else if (lk === 4) { for (let j = 0; j < 5; j++) { const x = -1 + j * .5, hh = 1.1 + r() * .35; stem(x, -.55, hh); K('flat', Cy(.2, .2, .05, 10), x, .2 + hh, -.5, '#ffd040', 0, 1, 1, 1, 1.2); K('flat', Cy(.1, .1, .07, 8), x, .2 + hh, -.47, '#6a4020', 0, 1, 1, 1, 1.2); K('flat', new THREE.ConeGeometry(.1, .3, 3), x + .1, .2 + hh * .5, -.55, gr[0], 0, 1, 1, 1, 0, -1); }
        for (let j = 0; j < 7; j++) { K('flat', Sp(.11, 5, 4), -1 + j * .33, .24, .5, j & 1 ? '#ff9a30' : '#ffc040'); K('flat', Sp(.1, 5, 4), -.92 + j * .33, .17, .38, gr[j % 3]); } }
      else for (let i = 0; i < 4; i++) for (let j = 0; j < 6; j++) { const x = -.98 + j * .39 + (r() - .5) * .16, z = -.66 + i * .44 + (r() - .5) * .14, hh = .2 + r() * .22; stem(x, z, hh); K('flat', Sp(.1, 5, 4), x, .18 + hh, z, BLOOM[Math.floor(r() * 6)], 0, 1, .8, 1); if ((i + j) & 1) K('flat', Sp(.09, 4, 3), x + .1, .17, z + .05, gr[(i + j) % 3]); } }
    if (st.pond && s.pond) { const dx = s.pond.x - p.x, dz = s.pond.z - p.z, y = K.h(dx, dz);   // a raised garden pond: a ring of stones, still water, lily pads and a few reeds
      for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832 + r() * .2, q = .3 + r() * .14; K('rock', new THREE.DodecahedronGeometry(q, 0), dx + Math.cos(a) * 1.16, y + q * .42, dz + Math.sin(a) * 1.16, i & 1 ? '#d6d0c4' : '#bdb6a8', a, 1, .78, 1); }
      K('flat', Cy(1.08, 1.02, .08, 16), dx, y + .0, dz, '#5f8a84'); K('water', new THREE.CircleGeometry(1.06, 18), dx, y + .2, dz, null, 0, 1, 1, 1, -Math.PI / 2);
      for (const [ax, az, q] of [[.35, .3, .2], [-.4, .1, .17], [.05, -.5, .15]]) { const pg = new THREE.CircleGeometry(q, 8, .3, 5.9); K('flat', pg, dx + ax, y + .215, dz + az, '#5aa04a', ax * 5, 1, 1, 1, -Math.PI / 2); } K('flat', Sp(.07, 5, 4), dx + .38, y + .25, dz + .3, '#ff9ac0');
      for (let i = 0; i < 5; i++) { const a = -2.2 + i * .28, hh = .7 + r() * .5; K('flat', new THREE.ConeGeometry(.04, hh, 4), dx + Math.cos(a) * .92, y + .2 + hh / 2, dz + Math.sin(a) * .92, gr[i % 3]); if (i % 2 === 0) K('flat', Cy(.05, .05, .22, 5), dx + Math.cos(a) * .92, y + .2 + hh, dz + Math.sin(a) * .92, '#6a4a2a'); } }
    h.g = K.done({ water: homePondMat || pondMat }, { flat: 1, rock: 1 }); chunkAt(p.x, p.z).g.add(h.g);
  }
  /* every frame: at most one project or home is (re)drawn; the lift, the sails, the lamp and chimney smoke move only while their chunk is in view */
  function worksUpdate(dt, f, lit, wx) {
    lastF = f || lastF;
    if (projDirty) { projDirty = false; let one = false; for (const id of PROJ_IDS) { const P = PROJ[id]; if (!P.dirty) continue; if (one) { projDirty = true; break; } projBuild(P); one = true; } }
    else if (homesDirty) { homesDirty = false; let one = false; for (const k in HOMES) { const h = HOMES[k]; if (!h.dirty) continue; if (one) { homesDirty = true; break; } homeApply(h); one = true; } }
    for (const id of PROJ_IDS) { const P = PROJ[id]; if (P.wait && f && !P.cols[2].some(c => Math.hypot(f.x - c.x, f.z - c.z) < c.R + .5)) { P.wait = false; if (P.state === 2) colSet(P.cols[2], true); } }
    { const P = PROJ.lift, F = LF; if (P.state === 2) {
      if (!F.ride && !F.peer && f && Math.hypot(f.x - F.x, f.z - F.zc) < 60 && !(Math.abs(f.x - F.x) < 1.15 && Math.abs(f.z - F.zc) < 1.15)) F.want = walkH(f.x, f.z) > (F.yb + F.yt) / 2 ? 1 : 0;   // the empty cage comes to whichever level you are on
      if (F.t !== F.want && !F.peer) { F.t = clamp(F.t + (F.want > F.t ? 1 : -1) * dt / F.dur, 0, 1); F.y = lerp(F.yb, F.yt, F.t * F.t * (3 - 2 * F.t)); if (P.a) liftPose(P.a);
        if (F.t === F.want && F.ride) { const rd = F.ride; F.ride = null; W.lift.riding = false; if (rd.done) try { rd.done(rd.dir); } catch (e) { console.error(e); } } }
      W.lift.y = F.y; W.lift.t = F.t; } }
    { const P = PROJ.windmill; if (P.a && P.g.parent.visible) P.a.sails.rotation.z -= dt * (wx === 'storm' ? 1.5 : wx === 'fog' ? .16 : wx === 'rain' ? .8 : .45); }
    { const P = PROJ.lamp; if (P.a) P.a.halo.material.opacity = lit * .8; }
    if (MAT.glass) MAT.glass.emissiveIntensity = lit * .5;
    for (const k in HOMES) { const c = HOMES[k].cab; if (!c || !c.smoke || !c.g.parent || !c.g.parent.visible) continue;
      for (const s of c.smoke) { const u = s.userData; u.p = (u.p + dt * .16) % 1; s.position.set(1.6 + Math.sin(u.a + u.p * 3) * .25 + u.p * .7, 7.85 + u.p * 2.6, -.6 + Math.cos(u.a) * .12); s.scale.setScalar(.5 + u.p * 1.5); s.material.opacity = .5 * Math.sin(u.p * Math.PI); } }
  }

  Object.assign(W, { AQUA_PATHS: AQP, CABIN, cabin: (...a) => cabin(...a), setTown, FADE, fadeable, PATHS, build, update, setEnv, env, nightness, PIER: () => PIER, DECKS, cliffZ, riverLevel, riverW, sign: (...a) => sign(...a), lantern: (...a) => lantern(...a), LAWN, UP, TOP,
    BOUNDS, SPEED: D.SPEED, PONDS, CLOUD, HOT, WATERS, waterLevels: [0, POND.y, LAKE.y, UP - .45, TOP - .45], place, addCollider: c => { COLLIDERS.push(c); return c; }, collidersNear, near, addBuilding, areaAt, districtAt, townAt, paved, vista, COVES: D.COVES, LANDMARKS: D.LANDMARKS, pathDist, fbm,
    setQuality, setLite, lite: 0, warm, quality, chunkInfo: () => ({ alive, pending, total: chunkList.length, cap: CAP() }),
    setProject, projectState, projects: () => { const o = {}; for (const id of PROJ_IDS) o[id] = projectState(id); return o; }, setHomeSteps, homePond, homeSpots, GARDEN_LOOKS, SIGN: Object.assign(SIGN, { clean: signClean, text: signText, paint: signPaint }), liftAt, liftRide, liftFollow, lift: { riding: false, dir: null, y: 0, t: 0 },
    works: () => ({ bridge: BR, lift: LF, jetty: JT, at: id => { const P = PROJ[id === 'lampClimb' ? 'lamp' : id]; return P ? { x: P.x, z: P.z } : null; } }) });
  prepare();
  W.falls = FALLS.map(F => ({ x: F.x, z: F.z })); W.fall = W.falls[0];
  window.NNWorld = W;
})();
