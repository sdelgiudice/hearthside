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

  /* ---------------- island layout ---------------- */
  const LAWN = 1.0, UP = 4.0;
  const cliffZ = x => -10 + 1.6 * Math.sin(x * .15) + .8 * Math.sin(x * .37 + 1);
  const RAMP = { x0: 21, x1: 26 };
  const POND = { x: 13, z: 3, r: 6.5, y: .72, type: 'pond' };
  const LAKE = { x: 10, z: -26.5, r: 5.5, y: UP - .32, type: 'lake' };      // mountain lake on the terrace
  const PONDS = [POND, LAKE];
  const POINT = { x: 28, z: 41, r: 4.6, y: 1.15 };                        // lighthouse islet off the south shore
  // sea cave islet, out to sea off the south-west shore (rowed to from the pier). r = the rocky islet, wr = how far its 'cave' water reaches,
  // pool = the open-topped grotto pool in its middle, fed by a channel that runs out west under a rock arch
  const CAVE = { x: -37, z: 48, r: 7.5, y: .6, wr: 15, pool: { x: -37, z: 46.2, r: 3.1 } };
  /* the Open Sea: a wide round patch of deep water well off the south shore, reached only by rowboat (voyage.js). Inside it a boat
     may go anywhere (blocked() is false there), walkH is the seat of the boat, and the water type is 'open'. hold = true keeps a passenger still. */
  const OPEN = { x: 6, z: 104, r: 21, y: -.15, hold: false };
  const REEF = { x: 48, z: -1, r: 10.5 };                                   // coral cove, set against the east shore in makeDecks()
  const RIVER = [[-6, -31], [-8, -28], [-13, -24], [-11, -16], [-12, -10], [-13, -4], [-15, 3], [-11, 11], [-13, 18], [-16, 26], [-17, 34], [-18, 46]];
  const riverW = z => z < -27 ? 2.1 + (-27 - z) * .5 : z < -11 ? 2.1 : z > 18 ? 2.6 + (z - 18) * .12 : 2.6;
  // river water level by z: clifftop, then pool under the falls, then gently down to sea level at the mouth
  function riverLevel(z) {
    const cz = cliffZ(-12);
    if (z < cz - .4) return UP - .45;
    if (z < cz + 1.2) return lerp(UP - .45, LAWN - .28, sstep(cz - .4, cz + 1.2, z));
    return lerp(LAWN - .28, .02, sstep(cz + 2, 26, z));
  }
  function islandInland(x, z) {
    const dx = x / 1.12, dz = z + 3, a = Math.atan2(dz, dx), d = Math.hypot(dx, dz);
    const edge = 38 + 3.5 * Math.sin(3 * a + 1) + 2.2 * Math.sin(5 * a + 2) + 1.2 * Math.sin(7 * a + .5);
    return edge - d;
  }
  function riverDist(x, z) {   // distance to river centreline (and the z of the closest point)
    let best = 1e9, bz = z;
    for (let i = 0; i < RIVER.length - 1; i++) {
      const [ax, az] = RIVER[i], [bx, bz2] = RIVER[i + 1]; const vx = bx - ax, vz = bz2 - az;
      const t = clamp(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz), 0, 1); const px = ax + vx * t, pz = az + vz * t;
      const d = Math.hypot(x - px, z - pz); if (d < best) { best = d; bz = pz; }
    }
    return [best, bz];
  }
  function baseH(x, z) {
    const inl = islandInland(x, z);
    let h;
    if (inl < 0) h = Math.max(-4, -.45 + inl * .35);
    else if (inl < 6) h = lerp(-.45, .55, sstep(0, 6, inl));
    else h = .55 + (LAWN - .55) * sstep(6, 9, inl) + .25 * Math.sin(x * .21) * Math.cos(z * .17) * sstep(9, 14, inl);
    // upper terrace in the north, dropping as cliffs to the sea
    const cz = cliffZ(x), up = sstep(cz + .55, cz - .55, z) * sstep(1.5, 4, inl);
    h = lerp(h, UP + .3 * Math.sin(x * .3) * Math.sin(z * .25), up);
    // ramp up to the terrace
    if (x > RAMP.x0 - 1 && x < RAMP.x1 + 1 && z > cz - .5 && z < cz + 7) {
      const side = sstep(RAMP.x0 - 1, RAMP.x0, x) * sstep(RAMP.x1 + 1, RAMP.x1, x);
      const rh = lerp(UP, LAWN, clamp((z - cz) / 6.5, 0, 1));
      h = Math.max(h, lerp(h, rh, side));
    }
    const qd = Math.hypot(x - POINT.x, z - POINT.z); if (qd < POINT.r + 3.2) h = Math.max(h, lerp(POINT.y, -3, sstep(POINT.r - 1.3, POINT.r + 3, qd)));
    const cd = Math.hypot(x - CAVE.x, z - CAVE.z);
    if (cd < CAVE.r + 3.2) { const Q = CAVE.pool; let ch = lerp(CAVE.y, -3, sstep(CAVE.r - 1.3, CAVE.r + 3, cd));
      ch = Math.min(ch, lerp(-1.8, ch, sstep(Q.r - 1.3, Q.r + .7, Math.hypot(x - Q.x, z - Q.z))));                    // the grotto pool
      if (x < Q.x) ch = Math.min(ch, lerp(-1.5, ch, sstep(.8, 2.1, Math.abs(z - Q.z))));                              // its channel out to the west
      h = Math.max(h, ch); }
    return h;
  }
  function H(x, z) {
    let h = baseH(x, z);
    const [rd, rz] = riverDist(x, z), w = riverW(rz), L = riverLevel(rz);
    if (rd < w + 2) h = Math.min(h, lerp(L - .9, h, sstep(w * .55, w + 2, rd)));
    for (const P of PONDS) { const pd = Math.hypot(x - P.x, z - P.z); if (pd < P.r + 2) h = Math.min(h, lerp(P.y - 1.1, h, sstep(P.r - 2.5, P.r + 1.5, pd))); }
    return h;
  }
  function slope(x, z) { const e = .35; return Math.hypot(H(x + e, z) - H(x - e, z), H(x, z + e) - H(x, z - e)) / (2 * e); }

  // pier and bridges: walkable decks
  const DECKS = [];
  let PIER = null;
  function makeDecks() {
    let z = 10; while (islandInland(10, z) > 2.5 && z < 60) z += .25;
    PIER = { x0: 8.9, x1: 11.1, z0: z - 1.5, z1: z + 15, y: .95 }; PIER.end = { x: 10, z: PIER.z1 };
    DECKS.push(PIER);
    Object.assign(SPOTS.boat, { x: PIER.x0 + .5, z: PIER.z1 - 5, at: { x: PIER.x0 - .95, z: PIER.z1 - 5 } });
    // boardwalk out to the lighthouse islet, and the coral cove hugging the east shore
    { let bz = 15; while (islandInland(POINT.x, bz) > 2 && bz < 60) bz += .25; DECKS.push({ x0: POINT.x - 1, x1: POINT.x + 1, z0: bz - 1.2, z1: POINT.z - POINT.r + 1.4, y: .95, walk: true });
      let rx = 30; while (islandInland(rx, REEF.z) > 0 && rx < 60) rx += .25; REEF.x = rx + 6.5; SPOTS.reef.x = rx - 2; }
    // bridges where paths cross the river
    for (const bz of [-20, 1, 15]) {
      let cx = -12, best = 1e9; for (let x = -25; x < 0; x += .1) { const d = riverDist(x, bz)[0]; if (d < best) { best = d; cx = x; } }
      const w = riverW(bz), top = Math.max(H(cx - w - 2.2, bz), H(cx + w + 2.2, bz));
      DECKS.push({ x0: cx - w - 2.4, x1: cx + w + 2.4, z0: bz - 1.2, z1: bz + 1.2, y: top + .18, bridge: true, cx });
    }
  }
  function deckAt(x, z) { for (const d of DECKS) if (x >= d.x0 && x <= d.x1 && z >= d.z0 && z <= d.z1) return d; return null; }
  function walkH(x, z) { if (Math.hypot(x - OPEN.x, z - OPEN.z) < OPEN.r + 1) return OPEN.y; const d = deckAt(x, z); const h = H(x, z); if (!d) return h; return Math.max(h, (d.arch ? d.arch(x) : d.y) + .08); }

  /* water lookup: what water (if any) is at this point, and its surface height */
  function waterAt(x, z) {
    const h = H(x, z);
    for (const P of PONDS) { const pd = Math.hypot(x - P.x, z - P.z); if (pd < P.r + 1 && h < P.y - .08) return { type: P.type, y: P.y, depth: P.y - h }; }
    const [rd, rz] = riverDist(x, z), w = riverW(rz);
    if (rd < w + 1.2 && Math.hypot(x - CAVE.x, z - CAVE.z) > CAVE.r + 3.5) { const L = riverLevel(rz); if (h < L - .08) {   // (right round the cave islet it is cave water, not the wide river mouth)
      const cz = cliffZ(-12);
      if (rz > cz - .4 && rz < cz + 1.2) return { type: 'fall', y: L, depth: L - h };
      return { type: rz < cz ? 'cliff' : rz > 18 ? 'mouth' : 'river', y: L, depth: L - h }; } }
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

  /* ---------------- buildings & spots ---------------- */
  const SPOTS = {
    spawn: { x: 5, z: 4 },
    shop: { x: 3, z: 15, door: { x: 3, z: 18.2 }, r: 3.2 },
    museum: { x: -29, z: 2, door: { x: -29, z: 7.4 }, r: 5.6 },
    nook: { x: 28, z: 10, door: { x: 28, z: 13.1 }, r: 3.4 },
    board: { x: -2, z: 5, r: .9 },
    plaza: { x: 0, z: 6 },
    tank: { x: 0, z: -2.5, r: 3.6 },                 // the family aquarium pavilion
    lake: { x: LAKE.x, z: LAKE.z }, point: { x: POINT.x, z: POINT.z }, reef: { x: 42, z: -1 },
    boat: { x: 9.4, z: 39.5, ry: Math.PI, at: { x: 7.9, z: 39.5 } },                                                 // mooring on the pier (set properly in makeDecks); at = where the rowboat floats
    cave: { x: CAVE.x + 6.3, z: CAVE.z + 1.6, ry: -Math.PI / 2, at: { x: CAVE.x + 8.2, z: CAVE.z + 1.6 } },         // landing on the sea cave islet
    lane: [{ x: 34, z: 2 }, { x: 33, z: -6 }, { x: 19, z: 19 }, { x: 17, z: -5 }, { x: 9, z: -6.5 }]   // family cabins
  };
  for (const c of SPOTS.lane) { c.r = 3; c.door = { x: c.x, z: c.z + 2.5 }; }
  const PATHS = [
    [[0, 6], [3, 13]], [[0, 6], [-10, 3], [-29, 6]], [[0, 6], [12, 9], [28, 12]], [[0, 6], [7, 14], [10, PIER ? PIER.z0 : 24]],
    [[12, 9], [23.5, 6], [23.5, -4]], [[23.5, -12], [10, -20], [-12, -20]], [[-29, 6], [-26, 18]],
    [[0, 6], [0, 1.4]], [[28, 12], [28, 22]], [[28, 12], [36, 8], [41, 0]]
  ];
  function pathDist(x, z) {
    let best = 1e9;
    for (const p of PATHS) for (let i = 0; i < p.length - 1; i++) {
      const [ax, az] = p[i], [bx, bz] = p[i + 1]; const vx = bx - ax, vz = bz - az;
      const t = clamp(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz || 1), 0, 1);
      best = Math.min(best, Math.hypot(x - ax - vx * t, z - az - vz * t));
    }
    return best;
  }
  const COLLIDERS = [];   // {x,z,r}
  function blocked(x, z, fromY) {
    { const od = Math.hypot(x - OPEN.x, z - OPEN.z); if (od < OPEN.r + 1) return od > OPEN.r || !!OPEN.hold; }   /* out at sea the boat goes anywhere inside the patch */
    const d = deckAt(x, z);
    if (d) { // decks: block the long open sides of bridges are fine; just stay on top
      return false;
    }
    if (islandInland(x, z) < -1.5 && Math.hypot(x - POINT.x, z - POINT.z) > POINT.r + 1.5 && Math.hypot(x - CAVE.x, z - CAVE.z) > CAVE.r + 1.5) return true;
    const w = waterAt(x, z); if (w && w.depth > .3) return true;
    if (slope(x, z) > 1.25) return true;
    if (fromY !== undefined && Math.abs(H(x, z) - fromY) > .9) return true;
    for (const c of COLLIDERS) { const dx = x - c.x, dz = z - c.z; if (dx * dx + dz * dz < c.r * c.r) return true; }
    return false;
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
  const W = { flowerSpots: [], lanterns: [], TX, H, walkH, waterAt, blocked, slope, deckAt, islandInland, riverDist, SPOTS, POND, LAKE, POINT, REEF, CAVE, OPEN, COLLIDERS, merge, M4, canvasTex, lam, clamp, lerp, sstep };
  let scene, sun, fill, moon, hemi, skyMat, sunSpr, moonSpr, stars, clouds = [], seaMat, riverMat, pondMat, lakeMat, reefMat, caveMat, caveGlows = [], boats = [], beam, meteors = [], fallMat, terrainMat, leafMat, tuftMat, flowerMesh;
  let rain, snow, lanternGlows = [], lanternLights = [], fireflies, foam = [];
  let snowMat = null, pineMat, frostMat, tuftMesh, tuftN = 0, capGeos = {}; const snowCaps = [], capParts = [], winMats = [];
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

  function build(renderer) {
    makeTextures(); makeDecks();
    PATHS[3][2] = [10, PIER.z0];
    scene = new THREE.Scene(); scene.fog = new THREE.Fog('#f2c896', 30, 95);
    hemi = new THREE.HemisphereLight('#bcd6ff', '#6a5a3a', .9); scene.add(hemi);
    sun = new THREE.DirectionalLight('#ffcf8f', 2.4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .02;
    Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 120 }); scene.add(sun); scene.add(sun.target);
    fill = new THREE.DirectionalLight('#ffe2c4', .7); scene.add(fill); scene.add(fill.target); moon = new THREE.DirectionalLight('#8fb0ff', 0); scene.add(moon); scene.add(moon.target);

    buildSky(); buildTerrain(); buildWater(); buildNature(); buildDecks(); buildBuildings(); buildPlaces(); buildWeather(); buildWinter();
    return scene;
  }

  function buildSky() {
    skyMat = new THREE.ShaderMaterial({
      uniforms: { top: { value: new THREE.Color('#4f86c6') }, mid: { value: new THREE.Color('#9cc4e4') }, hor: { value: new THREE.Color('#ffd9a8') } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 hor; varying vec3 vP; void main(){ float y = vP.y; vec3 c = y > .18 ? mix(mid, top, smoothstep(.18,.8,y)) : mix(hor, mid, smoothstep(-.05,.18,y)); gl_FragColor = vec4(c,1.0);\n#include <colorspace_fragment>\n}',
      side: THREE.BackSide, depthWrite: false, fog: false
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 24, 16), skyMat); sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky); W.sky = sky;
    sunSpr = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glow, blending: THREE.AdditiveBlending, fog: false, depthWrite: false, transparent: true })); sunSpr.scale.set(60, 60, 1); scene.add(sunSpr);
    moonSpr = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glow, color: '#cfe0ff', blending: THREE.AdditiveBlending, fog: false, depthWrite: false, transparent: true })); moonSpr.scale.set(26, 26, 1); scene.add(moonSpr);
    const sg = new THREE.BufferGeometry(), sp = [];
    for (let i = 0; i < 700; i++) { const a = rnd() * Math.PI * 2, y = .1 + rnd() * .9, r = Math.sqrt(1 - y * y); sp.push(Math.cos(a) * r * 380, y * 380, Math.sin(a) * r * 380); }
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: '#ffffff', size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false })); scene.add(stars);
    for (let i = 0; i < 14; i++) { const m = new THREE.SpriteMaterial({ map: TX.cloud, transparent: true, opacity: .7, fog: false, depthWrite: false });
      const s = new THREE.Sprite(m); const a = rnd() * Math.PI * 2, r = 140 + rnd() * 160; s.position.set(Math.cos(a) * r, 55 + rnd() * 50, Math.sin(a) * r); s.scale.set(90 + rnd() * 70, 40 + rnd() * 20, 1); s.userData.a = a; s.userData.r = r; scene.add(s); clouds.push(s); }
  }

  function buildTerrain() {
    const SZ = 130, SEG = 150, geo = new THREE.PlaneGeometry(SZ, SZ, SEG, SEG); geo.rotateX(-Math.PI / 2);
    const p = geo.attributes.position, n = p.count, aw = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const x = p.getX(i), z = p.getZ(i) - 4, h = H(x, z); p.setZ(i, z); p.setY(i, h);
      const sl = slope(x, z), pd = pathDist(x, z);
      const sand = Math.max(1 - sstep(.5, .8, h), h < LAWN - .2 && (waterAt(x, z) || riverDist(x, z)[0] < riverW(z) + 1) ? .9 : 0);
      const rock = Math.max(sstep(.75, 1.4, sl), (1 - sstep(CAVE.r - 2.6, CAVE.r - 1, Math.hypot(x - CAVE.x, z - CAVE.z))) * sstep(.1, .5, h) * .85);   // the cave islet is bare rock
      const path = (1 - sstep(.9, 1.6, pd)) * (1 - rock);
      aw[i * 3] = sand; aw[i * 3 + 1] = rock; aw[i * 3 + 2] = path;
    }
    geo.setAttribute('aw', new THREE.BufferAttribute(aw, 3)); geo.computeVertexNormals();
    const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * SZ / 4, uv.getY(i) * SZ / 4);
    terrainMat = lam({ map: TX.grass });
    terrainMat.userData.u = { tSand: { value: TX.sand }, tRock: { value: TX.rock }, tSnow: { value: TX.snow }, uGrass: { value: new THREE.Color(1, 1, 1) }, uSnow: { value: 0 } };
    terrainMat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, terrainMat.userData.u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aw; varying vec3 vAw; varying float vH; varying float vNy;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAw = aw; vH = position.y; vNy = normal.y;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tSand; uniform sampler2D tRock; uniform sampler2D tSnow; uniform vec3 uGrass; uniform float uSnow; varying vec3 vAw; varying float vH; varying float vNy;')
        .replace('#include <map_fragment>', `
          vec4 cg = texture2D(map, vMapUv); cg.rgb *= uGrass;
          vec3 cs = texture2D(tSand, vMapUv * 1.3).rgb;
          vec3 cr = texture2D(tRock, vMapUv * .7).rgb;
          vec3 cp = texture2D(tSand, vMapUv * .9).rgb * vec3(.86,.74,.58);
          vec3 c = mix(cg.rgb, cs, clamp(vAw.x,0.,1.));
          c = mix(c, cp, clamp(vAw.z,0.,1.) * (1. - vAw.x));
          c = mix(c, cr, clamp(vAw.y,0.,1.));
          float sn = uSnow * smoothstep(.55,.85,vNy) * smoothstep(.2,.7,vH) * (1. - vAw.z*.5);
          c = mix(c, texture2D(tSnow, vMapUv).rgb, sn);
          diffuseColor.rgb *= c;`);
    };
    const t = new THREE.Mesh(geo, terrainMat); t.receiveShadow = true; scene.add(t); W.terrain = t;
  }

  function waterMaterial(color, opacity, rep) {
    const tx = TX.water.clone(); tx.needsUpdate = true; tx.repeat.set(rep, rep);
    return new THREE.MeshPhongMaterial({ map: tx, color, transparent: true, opacity, shininess: 50, specular: '#6a6050', depthWrite: false });
  }
  let seaGeo, seaBase;
  function buildWater() {
    seaGeo = new THREE.PlaneGeometry(500, 500, 60, 60); seaGeo.rotateX(-Math.PI / 2); seaBase = seaGeo.attributes.position.array.slice();
    seaMat = waterMaterial('#5fb8cc', .86, 60); const sea = new THREE.Mesh(seaGeo, seaMat); sea.position.y = 0; sea.renderOrder = 1; scene.add(sea);
    // river ribbon following the centreline with per-vertex level
    const pts = []; for (let i = 0; i < RIVER.length - 1; i++) for (let k = 0; k < 8; k++) { const t = k / 8; pts.push([lerp(RIVER[i][0], RIVER[i + 1][0], t), lerp(RIVER[i][1], RIVER[i + 1][1], t)]); }
    pts.push(RIVER[RIVER.length - 1]);
    while (pts.length > 2 && islandInland(pts[pts.length - 2][0], pts[pts.length - 2][1]) < -4) pts.pop();
    const pos = [], uv = [], idx = []; let v = 0;
    const cz = cliffZ(-12);
    for (let i = 0; i < pts.length; i++) {
      const [x, z] = pts[i], [nx, nz] = pts[Math.min(i + 1, pts.length - 1)], [px, pz] = pts[Math.max(i - 1, 0)];
      let dx = nx - px, dz = nz - pz; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const w = riverW(z) + 1.6, y = (z > cz - .6 && z < cz + 1.4) ? riverLevel(z) : riverLevel(z);
      pos.push(x - dz * w, y, z + dx * w, x + dz * w, y, z - dx * w); uv.push(0, v, 1, v); v += l / 4 * .5;
      if (i) { const a = (i - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); rg.setIndex(idx); rg.computeVertexNormals();
    riverMat = waterMaterial('#6cc6d6', .84, 1); riverMat.map.repeat.set(1, 1); const river = new THREE.Mesh(rg, riverMat); river.renderOrder = 1; scene.add(river);
    pondMat = waterMaterial('#62b4a8', .86, 3); const pond = new THREE.Mesh(new THREE.CircleGeometry(POND.r + 1.4, 32), pondMat); pond.rotation.x = -Math.PI / 2; pond.position.set(POND.x, POND.y, POND.z); pond.renderOrder = 1; scene.add(pond);
    lakeMat = waterMaterial('#6cc6e0', .86, 3); const lake = new THREE.Mesh(new THREE.CircleGeometry(LAKE.r + 1.4, 32), lakeMat); lake.rotation.x = -Math.PI / 2; lake.position.set(LAKE.x, LAKE.y, LAKE.z); lake.renderOrder = 1; scene.add(lake);
    reefMat = new THREE.MeshBasicMaterial({ color: '#8ff0dc', transparent: true, opacity: .3, depthWrite: false, map: TX.glow }); const reef = new THREE.Mesh(new THREE.CircleGeometry(REEF.r + 2, 32), reefMat); reef.rotation.x = -Math.PI / 2; reef.position.set(REEF.x, .1, REEF.z); reef.renderOrder = 2; scene.add(reef);
    // waterfall over the cliff
    let fx = -12; { let best = 1e9; for (let x = -20; x < -4; x += .1) { const d = riverDist(x, cz)[0]; if (d < best) { best = d; fx = x; } } }
    const fw = riverW(cz - 1) * 2 + 1.2; fallMat = new THREE.MeshLambertMaterial({ map: TX.fall, transparent: true, opacity: .9, emissive: '#2a4a55' }); fallMat.map.repeat.set(2, 1);
    const fall = new THREE.Mesh(new THREE.PlaneGeometry(fw, UP - LAWN + .4, 1, 4), fallMat); fall.position.set(fx, (UP + LAWN) / 2 - .3, cz + .35); fall.rotation.x = -.18; scene.add(fall);
    for (let i = 0; i < 10; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.dot, color: '#ffffff', transparent: true, opacity: .6, depthWrite: false })); s.userData = { x: fx + (rnd() - .5) * fw * .8, z: cz + 1.4, p: rnd() }; scene.add(s); foam.push(s); }
    W.fall = { x: fx, z: cz };
  }

  function buildNature() {
    // trees: trunks merged, canopies merged (season tints the canopy material)
    const trunks = [], leaves = [], pines = [], trees = [];
    const okTree = (x, z) => islandInland(x, z) > 9 && riverDist(x, z)[0] > riverW(z) + 3.5 && PONDS.every(P => Math.hypot(x - P.x, z - P.z) > P.r + 3) && Math.hypot(x - POINT.x, z - POINT.z) > 12 && pathDist(x, z) > 2.5 && slope(x, z) < .35 &&
      !deckAt(x, z) && [...Object.values(SPOTS), ...SPOTS.lane].every(s => !s.r || Math.hypot(x - s.x, z - s.z) > s.r + 3.5) && Math.hypot(x, z - 6) > 6 && trees.every(t => Math.hypot(x - t.x, z - t.z) > 4.6);
    let tries = 0; while (trees.length < 58 && tries++ < 12000) { const x = (rnd() - .5) * 90, z = (rnd() - .5) * 85 - 4; if (okTree(x, z)) trees.push({ x, z, s: .85 + rnd() * .5, kind: rnd() < .3 ? 1 : 0 }); }
    for (const t of trees) {
      const y = H(t.x, t.z), s = t.s;
      trunks.push({ geo: new THREE.CylinderGeometry(.22 * s, .34 * s, 2.6 * s, 7), m: M4(t.x, y + 1.3 * s, t.z) });
      const tint = new THREE.Color(['#ffffff', '#fff4d8', '#ffe0d0', '#e8ffe0', '#fff0b0'][Math.floor(rnd() * 5)]).multiplyScalar(.82 + rnd() * .18);
      if (t.kind === 1) { // tall conifer-ish
        for (let k = 0; k < 3; k++) { const ry = rnd() * 3, R = (1.7 - k * .45) * s, hh = 1.9 * s, cy = y + (2.2 + k * 1.1) * s; pines.push({ geo: new THREE.ConeGeometry(R, hh, 8), m: M4(t.x, cy, t.z, ry), c: tint });
          capParts.push({ geo: new THREE.ConeGeometry(R * .66, hh * .6, 8), m: M4(t.x, cy + hh * .2 + .05, t.z, ry) }); }
      } else {
        for (const [dx, dy, dz, r] of [[0, 3, 0, 1.55], [-.85, 2.5, .3, 1.1], [.85, 2.6, -.2, 1.15], [0, 3.75, .1, 1.0], [.2, 2.4, .9, .9]])
          { leaves.push({ geo: new THREE.IcosahedronGeometry(r * s, 1), m: M4(t.x + dx * s, y + dy * s, t.z + dz * s, rnd() * 3, 1, 1, 1, rnd() * 3), c: tint });
            capParts.push({ geo: new THREE.SphereGeometry(r * s * 1.05, 8, 3, 0, 6.2832, 0, .95), m: M4(t.x + dx * s, y + dy * s + .03, t.z + dz * s) }); }
      }
      COLLIDERS.push({ x: t.x, z: t.z, r: .55 * s });
    }
    const tm = new THREE.Mesh(merge(trunks), fadeable(lam({ map: TX.bark }))); tm.castShadow = true; tm.receiveShadow = true; scene.add(tm);
    leafMat = fadeable(lam({ map: TX.leaf, vertexColors: true, color: '#5fa046' }));
    const lm = new THREE.Mesh(merge(leaves), leafMat); lm.castShadow = true; lm.receiveShadow = true; scene.add(lm);
    pineMat = fadeable(lam({ map: TX.leaf, vertexColors: true, color: '#5fa046' }));   // the conifers keep their needles: dark evergreen in winter
    if (pines.length) { const pm = new THREE.Mesh(merge(pines), pineMat); pm.castShadow = true; pm.receiveShadow = true; scene.add(pm); }
    W.trees = trees;
    // rocks
    const rocks = []; for (let i = 0; i < 26; i++) { const x = (rnd() - .5) * 85, z = (rnd() - .5) * 80 - 4; if (islandInland(x, z) < 3 || waterAt(x, z) || pathDist(x, z) < 2 || deckAt(x, z) || [SPOTS.tank, ...SPOTS.lane].some(s => Math.hypot(x - s.x, z - s.z) < s.r + 1.5)) continue;
      const s = .4 + rnd() * .8; rocks.push({ geo: new THREE.DodecahedronGeometry(s, 1), m: M4(x, H(x, z) + s * .25, z, rnd() * 3, 1, .65, 1) }); if (s > .6) COLLIDERS.push({ x, z, r: s * .9 }); }
    const rm = new THREE.Mesh(merge(rocks), fadeable(lam({ map: TX.rock }))); rm.castShadow = true; rm.receiveShadow = true; scene.add(rm);
    // grass tufts: instanced crossed quads
    const q1 = new THREE.PlaneGeometry(.9, .7); q1.translate(0, .35, 0); const q2 = q1.clone(); q2.rotateY(Math.PI / 2);
    const tuftGeo = merge([q1, q2].flatMap(q => [{ geo: q, m: new THREE.Matrix4() }, { geo: q, m: new THREE.Matrix4().makeRotationY(Math.PI) }]));
    { const nn = tuftGeo.attributes.normal; for (let i = 0; i < nn.count; i++) nn.setXYZ(i, 0, 1, 0); }
    tuftMat = lam({ map: TX.tuft, alphaTest: .5, color: '#7fb04a' });
    const N = 900, tufts = new THREE.InstancedMesh(tuftGeo, tuftMat, N); let k = 0;
    for (let i = 0; i < 5000 && k < N; i++) { const x = (rnd() - .5) * 90, z = (rnd() - .5) * 85 - 4, h = H(x, z); if (h < .8 || slope(x, z) > .5 || pathDist(x, z) < 1.3 || waterAt(x, z) || deckAt(x, z)) continue;
      tufts.setMatrixAt(k++, M4(x, h - .05, z, rnd() * 3, .8 + rnd() * .6, .7 + rnd() * .7, .8 + rnd() * .6)); }
    tufts.count = k; scene.add(tufts); tuftMesh = tufts; tuftN = k;
    // flowers: instanced little blossoms with per-instance colour
    const petals = [], pw = new THREE.Color('#ffffff'), pc = new THREE.Color('#ffd040'), pg = new THREE.Color('#5a9a3a');
    for (let k = 0; k < 5; k++) { const a = k / 5 * 6.283; petals.push({ geo: new THREE.SphereGeometry(.075, 7, 5), m: M4(Math.cos(a) * .085, .3, Math.sin(a) * .085, 0, 1, .45, 1), c: pw }); }
    petals.push({ geo: new THREE.SphereGeometry(.05, 7, 5), m: M4(0, .325, 0, 0, 1, .7, 1), c: pc }, { geo: new THREE.CylinderGeometry(.014, .018, .3, 5), m: M4(0, .15, 0, 0, 1, 1, 1), c: pg });
    const fg = merge(petals);
    const NF = 380; flowerMesh = new THREE.InstancedMesh(fg, lam({ vertexColors: true }), NF); const fc = ['#ff9ab8', '#ffe88a', '#ffffff', '#c8b0ff', '#ffb080']; let f = 0;
    for (let i = 0; i < 4000 && f < NF; i++) { const x = (rnd() - .5) * 90, z = (rnd() - .5) * 85 - 4, h = H(x, z); if (h < .85 || slope(x, z) > .4 || pathDist(x, z) < 1.2 || waterAt(x, z)) continue;
      if (f % 4 === 0) W.flowerSpots.push([x, z]);
      flowerMesh.setMatrixAt(f, M4(x, h, z)); flowerMesh.setColorAt(f++, new THREE.Color(fc[f % 5])); }
    flowerMesh.count = f; scene.add(flowerMesh);
    // lily pads on the pond
    const pads = []; for (let i = 0; i < 9; i++) { const a = rnd() * 6.28, r = 2 + rnd() * (POND.r - 2.5); const g = new THREE.CircleGeometry(.45 + rnd() * .25, 10, .3, 5.9); g.rotateX(-Math.PI / 2);
      pads.push({ geo: g, m: M4(POND.x + Math.cos(a) * r, POND.y + .02, POND.z + Math.sin(a) * r, rnd() * 6) }); }
    scene.add(new THREE.Mesh(merge(pads), lam({ color: '#5aa04a', side: THREE.DoubleSide })));
    // fireflies near the pond at night (summer)
    const ffg = new THREE.BufferGeometry(), fp = []; for (let i = 0; i < 40; i++) fp.push(POND.x + (rnd() - .5) * 18, 1.2 + rnd() * 1.5, POND.z + (rnd() - .5) * 18);
    ffg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); ffg.userData.base = fp.slice();
    fireflies = new THREE.Points(ffg, new THREE.PointsMaterial({ map: TX.dot, color: '#fff2a0', size: .35, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); scene.add(fireflies);
  }

  function buildDecks() {
    const woodM = lam({ map: TX.wood }), barkM = lam({ map: TX.bark });
    const planks = [], posts = [];
    for (const d of DECKS) {
      if (d.bridge) {
        const len = d.x1 - d.x0; const arch = (x) => d.y + .35 * Math.sin(Math.PI * (x - d.x0) / len);
        for (let x = d.x0 + .3; x < d.x1; x += .6) planks.push({ geo: new THREE.BoxGeometry(.55, .14, d.z1 - d.z0), m: M4(x, arch(x), (d.z0 + d.z1) / 2) });
        for (const zz of [d.z0 + .1, d.z1 - .1]) { for (let x = d.x0 + .3; x <= d.x1; x += 1.6) posts.push({ geo: new THREE.CylinderGeometry(.07, .07, .8, 6), m: M4(x, arch(x) + .4, zz) });
          for (let x = d.x0 + .3; x < d.x1 - .3; x += .5) planks.push({ geo: new THREE.BoxGeometry(.52, .08, .1), m: M4(x + .25, arch(x + .25) + .75, zz) }); }
        d.arch = arch;
      } else {
        for (let z = d.z0; z < d.z1; z += .6) planks.push({ geo: new THREE.BoxGeometry(d.x1 - d.x0, .16, .55), m: M4((d.x0 + d.x1) / 2, d.y, z + .3) });
        for (let z = d.z0 + 1; z < d.z1; z += 2.2) for (const x of [d.x0 + .1, d.x1 - .1]) posts.push({ geo: new THREE.CylinderGeometry(.12, .14, 3, 6), m: M4(x, d.y - 1.2, z) });
      }
    }
    const pm = new THREE.Mesh(merge(planks), woodM); pm.castShadow = pm.receiveShadow = true; scene.add(pm);
    const qm = new THREE.Mesh(merge(posts), barkM); qm.castShadow = true; scene.add(qm);
    // lanterns at the pier end and plaza
    for (const [x, z, y] of [[PIER.x0 + .1, PIER.z1 - .6, PIER.y], [PIER.x1 - .1, PIER.z1 - .6, PIER.y], [-1, 2.5, H(-1, 2.5)], [5, 18.5, H(5, 18.5)], [-26, 8, H(-26, 8)], [30, 13.5, H(30, 13.5)]]) lantern(x, y, z);
  }
  function lantern(x, y, z) {
    const g = new THREE.Group(); g.position.set(x, y, z);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.06, .08, 1.6, 6), lam({ map: TX.bark })); post.position.y = .8; post.castShadow = true; g.add(post);
    const box = new THREE.Mesh(new THREE.BoxGeometry(.28, .34, .28), new THREE.MeshLambertMaterial({ color: '#ffe0a0', emissive: '#ffb050', emissiveIntensity: .2 })); box.position.y = 1.75; g.add(box);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(.25, .18, 4), lam({ color: '#4a3020' })); cap.position.y = 2.0; cap.rotation.y = Math.PI / 4; g.add(cap);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: .0 })); glow.scale.set(2.2, 2.2, 1); glow.position.y = 1.75; g.add(glow);
    snowCap(capGeo('lan', () => new THREE.ConeGeometry(.21, .13, 4)), g, 0, 2.06, 0, Math.PI / 4);
    lanternGlows.push({ glow, box }); scene.add(g); COLLIDERS.push({ x, z, r: .3 }); W.lanterns.push([x, z]);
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
      sign(s.x, y + 2.9, s.z + 2.65, 'Shells & Lines', '#f6e6b4', '#7a4a28');
      for (const [dx, c] of [[-1.1, '#f2a35e'], [-.4, '#9fd6f0'], [.5, '#8cbf7a'], [1.2, '#e8604c']]) add(new THREE.BoxGeometry(.4, .3, .4), lam({ color: c }), s.x + dx, y + 1.15, s.z + 2.9);
      COLLIDERS.push({ x: s.x, z: s.z, r: 2.8 }, { x: s.x - 1.2, z: s.z + 2.9, r: .6 }, { x: s.x + 1.2, z: s.z + 2.9, r: .6 }, { x: s.x, z: s.z + 2.9, r: .6 }); }
    // --- museum: stone hall with columns and a red roof and a fish weathervane
    { const s = SPOTS.museum, y = H(s.x, s.z);
      add(new THREE.BoxGeometry(10, 4.2, 8), stoneM, s.x, y + 2, s.z);
      add(new THREE.BoxGeometry(11, .5, 9), stoneM, s.x, y + .1, s.z);
      const roof = add(new THREE.CylinderGeometry(.01, 6.4, 2.4, 4, 1), roofM, s.x, y + 5.3, s.z, Math.PI / 4); roof.scale.set(1.12, 1, .88);
      for (const dx of [-3.6, -1.2, 1.2, 3.6]) add(new THREE.CylinderGeometry(.32, .36, 4, 10), stoneM, s.x + dx, y + 2.2, s.z + 4.4);
      add(new THREE.BoxGeometry(10.4, .5, 1.4), stoneM, s.x, y + 4.4, s.z + 4.4);
      capParts.push({ geo: new THREE.CylinderGeometry(.01, 6.4, 2.4, 4, 1), m: M4(s.x, y + 5.3 + 1.2 * .28 + .07, s.z, Math.PI / 4, 1.12 * .72, .72, .88 * .72) }, { geo: new THREE.BoxGeometry(10.3, .14, 1.3), m: M4(s.x, y + 4.72, s.z + 4.4) });
      add(new THREE.BoxGeometry(1.8, 2.6, .15), darkM, s.x, y + 1.5, s.z + 4.05);
      const vane = add(new THREE.ConeGeometry(.25, 1.1, 4), lam({ color: '#d4ae66' }), s.x, y + 7.2, s.z); vane.rotation.z = Math.PI / 2;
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
    add(new THREE.BoxGeometry(.7, 1.6, .7), stoneM, 1.6, 4.6, -.6);
    add(new THREE.BoxGeometry(1.4, 2.25, .1), trimM, 0, 1.08, 2.4); add(new THREE.BoxGeometry(1.2, 2.1, .12), doorM, 0, 1.05, 2.43);
    add(new THREE.SphereGeometry(.07, 8, 6), lam({ color: '#f0c850' }), .42, 1.05, 2.52);
    const winM = new THREE.MeshLambertMaterial({ color: '#ffe8a8', emissive: '#ffb860', emissiveIntensity: .25 }); winMats.push(winM);   // the windows glow warmer after dark and in winter
    for (const dx of [-1.8, 1.8]) { add(new THREE.BoxGeometry(1.16, 1.06, .08), trimM, dx, 1.7, 2.4); add(new THREE.BoxGeometry(1, .9, .1), winM, dx, 1.7, 2.42); }
    snowCap(capGeo('cab', () => merge([{ geo: new THREE.CylinderGeometry(.01, 4.4, 2.2, 4, 1), m: M4(0, 3.9 + 1.1 * .28 + .06, 0, Math.PI / 4, .72, .72, .82 * .72) }, { geo: new THREE.BoxGeometry(.82, .14, .82), m: M4(1.6, 5.46, -.6) }, { geo: new THREE.BoxGeometry(1.5, .08, .16), m: M4(0, 2.24, 2.44) }])), g, 0, 0, 0);
    const garden = new THREE.Group(); g.add(garden);
    let sg = null;
    const api = { g, x, z,
      setName(text) { if (sg) { g.remove(sg); sg.material.map.dispose(); } sg = sign(0, 2.78, 2.5, text, '#f6e6b4', '#7a4a28'); scene.remove(sg); g.add(sg); },
      setStyle(s) { s = s || {}; wallM.color.set(CABIN.wall[s.wall | 0] || CABIN.wall[0]); roofM.color.set(CABIN.roof[s.roof | 0] || CABIN.roof[0]); doorM.color.set(CABIN.door[s.door | 0] || CABIN.door[0]);
        while (garden.children.length) garden.remove(garden.children[0]);
        const k = s.garden | 0, put = (geo, col, px, py, pz, ry = 0, em) => { const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial(Object.assign({ color: col }, em ? { emissive: em, emissiveIntensity: .6 } : {}))); m.position.set(px, py, pz); m.rotation.y = ry; m.castShadow = true; garden.add(m); return m; };
        if (k === 1) for (const sd of [-1, 1]) { put(new THREE.BoxGeometry(1.7, .22, .6), '#7a5030', sd * 1.85, .1, 2.95); for (let i = 0; i < 5; i++) { put(new THREE.SphereGeometry(.14, 8, 6), ['#ff8ab0', '#ffe070', '#ffffff', '#c8a8ff', '#ff9a60'][i], sd * 1.85 + (i - 2) * .32, .42, 2.95); put(new THREE.CylinderGeometry(.02, .02, .24, 4), '#4a8a3a', sd * 1.85 + (i - 2) * .32, .28, 2.95); } }
        if (k === 2) { for (let i = -7; i <= 7; i++) if (Math.abs(i) > 1) { put(new THREE.BoxGeometry(.16, .7, .06), '#fbf6ea', i * .42, .35, 3.9); } for (const sd of [-1, 1]) put(new THREE.BoxGeometry(2.4, .08, .05), '#fbf6ea', sd * 1.9, .42, 3.92);
          for (const sd of [-1, 1]) for (let i = 0; i < 4; i++) put(new THREE.BoxGeometry(.06, .7, .16), '#fbf6ea', sd * 3.05, .35, 2.5 + i * .42); }
        if (k === 3) for (const [px, pz, r2] of [[-2.1, 3.2, .34], [-1.5, 3.6, .26], [1.7, 3.3, .3], [2.3, 3.7, .22], [2.5, 3.0, .18]]) { const p = put(new THREE.SphereGeometry(r2, 10, 8), '#e8842a', px, r2 * .8, pz); p.scale.y = .8; put(new THREE.CylinderGeometry(.03, .04, .12, 5), '#4a7a2a', px, r2 * 1.6, pz); }
        if (k === 4) { for (const [px, pz, c] of [[-2.2, 3.2, '#f6d8c0'], [-1.6, 3.7, '#f4a8a0'], [1.6, 3.5, '#fff6e6'], [2.3, 3.1, '#c8e0f0']]) put(new THREE.ConeGeometry(.2, .3, 7), c, px, .12, pz, 0).rotation.z = 1.2; const d = put(new THREE.CylinderGeometry(.09, .12, 1.6, 6), '#b89a78', 2.2, .25, 3.8); d.rotation.z = 1.45; put(new THREE.SphereGeometry(.5, 10, 6, 0, 6.3, 0, 1.2), '#e8604c', -2.3, 1.5, 3.6); put(new THREE.CylinderGeometry(.03, .03, 1.7, 5), '#f6f0e0', -2.3, .85, 3.6); }
        if (k === 5) for (const sd of [-1, 1]) for (let i = 0; i < 3; i++) { put(new THREE.CylinderGeometry(.04, .05, .6, 5), '#4a3020', sd * .95, .3, 2.9 + i * .8); put(new THREE.BoxGeometry(.2, .24, .2), '#ffe0a0', sd * .95, .7, 2.9 + i * .8, 0, '#ffb050'); }
      } };
    api.setStyle(style); api.setName(opt.name || 'Your Nook');
    COLLIDERS.push({ x: x - 1.4 * sc, z, r: 2.6 * sc }, { x: x + 1.4 * sc, z, r: 2.6 * sc });
    return api;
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
      const pl = new THREE.PointLight('#9ad8ff', 0, 13, 1.6); pl.position.set(C.x, 2.2, Q.z - 1); scene.add(pl); W.caveLight = pl;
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
    // --- plaza upgrades the family earns together (shown by setTown)
    { const P = SPOTS.plaza, mk = () => { const g = new THREE.Group(); g.visible = false; scene.add(g); town.push(g); return g; };
      const g1 = mk(), fc = ['#ff8ab0', '#ffe070', '#ffffff', '#c8a8ff', '#ff9a60'];                       // 1: flower rings
      for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283, d = 4.6 + (i % 2) * .5, x = P.x + Math.cos(a) * d, z = P.z + Math.sin(a) * d; if (pathDist(x, z) < 1.3) continue; const yy = H(x, z);
        add(new THREE.SphereGeometry(.2, 8, 6), lam({ color: fc[i % 5] }), x, yy + .42, z, 0, g1); add(new THREE.CylinderGeometry(.03, .03, .4, 4), lam({ color: '#4a8a3a' }), x, yy + .2, z, 0, g1).castShadow = false; }
      const g2 = mk(), bulbs = []; W.bulbs = bulbs;                                                           // 2: string lanterns
      const posts = [[-4.5, 2.2], [4.6, 2.4], [5.2, 9.8], [-4.2, 10.2]].map(([dx, dz]) => [P.x + dx, P.z - 6 + dz]);
      const postM = fadeable(lam({ map: TX.bark }));
      posts.forEach(([x, z], i) => { add(new THREE.CylinderGeometry(.07, .09, 3.4, 6), postM, x, H(x, z) + 1.7, z, 0, g2); const [nx, nz] = posts[(i + 1) % 4];
        for (let k = 1; k < 8; k++) { const u = k / 8, m = add(new THREE.SphereGeometry(.14, 8, 6), new THREE.MeshLambertMaterial({ color: fc[(i + k) % 5], emissive: fc[(i + k) % 5], emissiveIntensity: .2 }), lerp(x, nx, u), H(x, z) + 3.3 - Math.sin(u * Math.PI) * .7, lerp(z, nz, u), 0, g2); m.castShadow = false; bulbs.push(m); } });
      const g3 = mk(), fx = P.x + 3.4, fz = P.z - 3.2, fy = H(fx, fz);                                         // 3: fountain
      add(new THREE.CylinderGeometry(1.5, 1.6, .5, 16), lam({ map: TX.stone }), fx, fy + .25, fz, 0, g3); add(new THREE.CylinderGeometry(1.3, 1.3, .1, 16), new THREE.MeshPhongMaterial({ color: '#7fd0e8', transparent: true, opacity: .8, shininess: 80 }), fx, fy + .5, fz, 0, g3);
      add(new THREE.CylinderGeometry(.18, .26, 1.3, 8), lam({ map: TX.stone }), fx, fy + 1, fz, 0, g3); add(new THREE.SphereGeometry(.5, 12, 6, 0, 6.3, 1.57, 1.57), lam({ map: TX.stone }), fx, fy + 1.8, fz, 0, g3);
      W.fountain = []; for (let i = 0; i < 8; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.dot, color: '#dff6ff', transparent: true, opacity: .8, depthWrite: false })); sp.userData = { p: i / 8, a: i / 8 * 6.283 }; g3.add(sp); W.fountain.push(sp); } W.fountainAt = { x: fx, y: fy + 1.8, z: fz }; g3.userData.col = { x: fx, z: fz, r: 1.7 };
      const g4 = mk(), sx = SPOTS.tank.x + 5.2, sz = SPOTS.tank.z + 2.2, sy = H(sx, sz), gold = new THREE.MeshPhongMaterial({ color: '#f0c040', shininess: 90, emissive: '#5a3a00' });   // 4: golden fish statue
      add(new THREE.CylinderGeometry(.7, .8, 1, 10), lam({ map: TX.stone }), sx, sy + .5, sz, 0, g4); const fb = add(new THREE.SphereGeometry(.55, 14, 10), gold, sx, sy + 1.75, sz, 0, g4); fb.scale.set(1.5, 1, .6); fb.rotation.z = .5;
      const ft = add(new THREE.ConeGeometry(.42, .6, 4), gold, sx - .78, sy + 1.3, sz, 0, g4); ft.rotation.z = -1.05; ft.scale.z = .3; g4.userData.col = { x: sx, z: sz, r: .9 };
      const g5 = mk();                                                                                       // 5: bunting on the buildings
      for (const [bx, by, bz, w] of [[SPOTS.shop.x, 2.3, SPOTS.shop.z + 3.85, 3.6], [SPOTS.museum.x, 4.05, SPOTS.museum.z + 5.2, 9.6], [SPOTS.board.x, 2.25, SPOTS.board.z + .1, 1.9]]) { const yy = H(bx, bz > 10 ? bz - 3 : bz);
        for (let k = 0; k < Math.round(w / .45); k++) { const m = add(new THREE.ConeGeometry(.17, .34, 3), lam({ color: fc[k % 5], side: THREE.DoubleSide }), bx - w / 2 + (k + .5) * .45, yy + by - Math.sin((k + .5) / Math.round(w / .45) * Math.PI) * .25, bz, 0, g5); m.rotation.x = Math.PI; m.scale.z = .15; m.castShadow = false; } }
      const g6 = mk(); W.fireworks = [];                                                                     // 6: fireworks on clear nights
      for (let i = 0; i < 3; i++) { const fg = new THREE.BufferGeometry(), n = 60, pp = new Float32Array(n * 3), dir = []; for (let k = 0; k < n; k++) { const a = rnd() * 6.283, b = Math.acos(2 * rnd() - 1); dir.push(Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)); }
        fg.setAttribute('position', new THREE.BufferAttribute(pp, 3)); const pts = new THREE.Points(fg, new THREE.PointsMaterial({ map: TX.dot, color: fc[i], size: 1.1, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); pts.frustumCulled = false; pts.userData = { dir, t: 9, wait: 1 + i * 1.3 }; g6.add(pts); W.fireworks.push(pts); } }
    // --- shooting stars for meteor nights
    for (let i = 0; i < 4; i++) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glow, color: '#fff6d0', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); m.userData = { t: 9, wait: rnd() * 3 }; scene.add(m); meteors.push(m); }
  }
  /* how far the family's shared plaza has grown (0..6), and whether today is a festival (bunting out) */
  function setTown(level, festival) { town.forEach((g, i) => { const on = i < level || (i === 4 && festival) || (i === 1 && festival); if (on && !g.visible && g.userData.col && !g.userData.done) { g.userData.done = true; COLLIDERS.push(g.userData.col); } g.visible = on; }); W.townLevel = level; }
  function updatePlaces(dt, cam, night, oc) {
    const lit = clamp(night * 1.3, 0, 1); beam.rotation.y += dt * .5; beam.userData.mat.opacity = lit * .13; beam.userData.lamp.emissiveIntensity = .3 + lit * 1.6;
    if (W.bulbs && town[1].visible) for (const b of W.bulbs) b.material.emissiveIntensity = .15 + clamp(night * 1.3 + oc * .4, 0, 1) * 1.3;
    if (town[2].visible) for (const s of W.fountain) { const u = s.userData; u.p = (u.p + dt * .7) % 1; const F = W.fountainAt; s.position.set(F.x + Math.cos(u.a) * u.p * .9, F.y + .1 + Math.sin(u.p * Math.PI) * .9 - u.p * 1.2, F.z + Math.sin(u.a) * u.p * .9); s.scale.setScalar(.22); s.material.opacity = .85 * (1 - u.p * .6); }
    if (town[5].visible) for (const p of W.fireworks) { const u = p.userData; u.t += dt;
      if (u.t > 2.2 && night > .8 && oc < .3 && (u.wait -= dt) < 0) { u.t = 0; u.wait = 2 + Math.random() * 5; p.position.set(SPOTS.plaza.x + (Math.random() - .5) * 40, 26 + Math.random() * 10, SPOTS.plaza.z - 20 - Math.random() * 20); p.material.color.setHSL(Math.random(), .9, .65); }
      const pa = p.geometry.attributes.position, r = Math.min(1, u.t / 1.1) * 9, drop = u.t * u.t * .8; for (let k = 0; k < pa.count; k++) pa.setXYZ(k, u.dir[k * 3] * r, u.dir[k * 3 + 1] * r - drop, u.dir[k * 3 + 2] * r); pa.needsUpdate = true; p.material.opacity = u.t < 2.2 ? Math.max(0, 1 - u.t / 2.2) : 0; }
    for (const m of meteors) { const u = m.userData; u.t += dt;
      if (u.t > 1 && env.meteor && night > .7 && oc < .4 && (u.wait -= dt) < 0) { u.t = 0; u.wait = .6 + Math.random() * 3.5; const a = Math.random() * 6.283; u.x = Math.cos(a) * 170; u.z = Math.sin(a) * 170; u.y = 110 + Math.random() * 70; u.vx = (Math.random() - .5) * 190; u.vz = (Math.random() - .5) * 190; }
      if (u.t < 1) { m.position.set(cam.position.x + u.x + u.vx * u.t, u.y - u.t * 60, cam.position.z + u.z + u.vz * u.t); m.material.opacity = Math.sin(u.t * Math.PI); m.scale.set(9, 9, 1); } else m.material.opacity = 0; }
  }

  function buildWeather() {
    const N = 1400, g = new THREE.BufferGeometry(), p = new Float32Array(N * 6);
    for (let i = 0; i < N; i++) { const x = (rnd() - .5) * 50, y = rnd() * 30, z = (rnd() - .5) * 50; p.set([x, y, z, x + .05, y - .7, z], i * 6); }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.userData.base = p.slice();
    rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#cfe3f0', transparent: true, opacity: 0, depthWrite: false })); rain.frustumCulled = false; scene.add(rain);
    const sg = new THREE.BufferGeometry(), sp = new Float32Array(1200 * 3); for (let i = 0; i < 1200; i++) sp.set([(rnd() - .5) * 50, rnd() * 30, (rnd() - .5) * 50], i * 3);
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    snow = new THREE.Points(sg, new THREE.PointsMaterial({ map: TX.dot, color: '#ffffff', size: .28, transparent: true, opacity: 0, depthWrite: false })); snow.frustumCulled = false; scene.add(snow);
  }

  /* winter dressing: every treetop and fixed roof cap in one merged mesh, and a frosted rim round the pond and the lake */
  function buildWinter() {
    if (capParts.length) snowCap(merge(capParts), scene, 0, 0, 0);
    const pos = [], col = [], idx = []; let v = 0;
    for (const P of PONDS) { const N = 44, base = v;
      for (let i = 0; i <= N; i++) { const a = i / N * 6.2832, cx = Math.cos(a), sz = Math.sin(a); let rs = P.r + 2;
        for (let r = P.r - 2.5; r < P.r + 2.4; r += .1) if (H(P.x + cx * r, P.z + sz * r) >= P.y - .03) { rs = r; break; }
        const wob = .25 * Math.sin(i * 2.7) + .15 * Math.sin(i * 5.3 + 1);
        for (const [dr, al] of [[-1.5 + wob, 0], [-.75 + wob * .5, .55], [.12, .95]]) { pos.push(P.x + cx * (rs + dr), P.y + .035, P.z + sz * (rs + dr)); col.push(1, 1, 1, al); v++; }
        if (i) { const b = base + (i - 1) * 3; for (const o of [0, 1]) idx.push(b + o, b + o + 1, b + o + 3, b + o + 1, b + o + 4, b + o + 3); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx); g.computeVertexNormals();
    frostMat = new THREE.MeshBasicMaterial({ color: '#eaf5ff', vertexColors: true, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    const fm = new THREE.Mesh(g, frostMat); fm.renderOrder = 2; fm.visible = false; scene.add(fm); W.frost = fm;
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
    scene.fog.color.copy(hor).multiplyScalar(1 + env.flash * .8);
    const far = Math.max(0, (env.camD || 9) - 9) + (W.seaView || 0), fogNear = (wx === 'fog' ? 6 : 30 - oc * 12) + far, fogFar = (wx === 'fog' ? 42 : 95 - oc * 30) + far * 1.3;   // a far-off camera shouldn't drown the player in haze
    scene.fog.near += (fogNear - scene.fog.near) * Math.min(1, dt); scene.fog.far += (fogFar - scene.fog.far) * Math.min(1, dt);
    // sun & moon
    const ang = (h - 6) / 12 * Math.PI, sx = Math.cos(ang), sy = Math.sin(ang);
    const f = focus || { x: 0, z: 0 };
    sun.position.set(f.x - sx * 40, Math.max(6, sy * 50), f.z + 26); sun.target.position.set(f.x, 0, f.z);
    sun.color.copy(a[4]).lerp(b[4], t); sun.intensity = lerp(a[5], b[5], t) * 1.12 * (1 - oc * .55) + env.flash * 3;
    moon.position.set(f.x + sx * 40, 40, f.z - 20); moon.target.position.set(f.x, 0, f.z); moon.intensity = night * 1.5 * (1 - oc * .5);
    hemi.intensity = lerp(a[6], b[6], t) * 1.95 * (1 - oc * .12) + .3 + env.flash * 2;
    hemi.color.setRGB(.74 + (1 - night) * .1, .84, 1).lerp(grey, oc * .3);
    const cp = cam.position; fill.position.set(cp.x, cp.y + 2, cp.z); fill.target.position.set(f.x, 1.5, f.z); fill.intensity = lerp(.75, .5, night);   // soft light from the viewer keeps faces readable
    sunSpr.position.set(cp.x - sx * 300, sy * 300 + 20, cp.z - 150); sunSpr.material.opacity = clamp(sy * 3, 0, 1) * (1 - oc);
    moonSpr.position.set(cp.x + sx * 300, Math.max(30, -sy * 300 + 40), cp.z - 150); moonSpr.material.opacity = night * (1 - oc * .7);
    stars.position.copy(cp); stars.material.opacity = night * (1 - oc) * .9; W.sky.position.copy(cp);
    for (const c of clouds) { c.userData.a += dt * .004; c.position.x = cp.x + Math.cos(c.userData.a) * c.userData.r; c.position.z = cp.z + Math.sin(c.userData.a) * c.userData.r;
      c.material.opacity = .45 + oc * .5; c.material.color.copy(hor).lerp(new THREE.Color(1, 1, 1), .5 - night * .4).lerp(grey, oc * .5); }
    // seasons
    const s = env.season, snowTarget = s === 3 ? (wx === 'snow' ? 1 : .92) : 0;
    if (!env.ready) { env.ready = true; env.snowCover = snowTarget; }
    env.snowCover += (snowTarget - env.snowCover) * Math.min(1, dt * .2);
    const sc = env.snowCover;
    terrainMat.userData.u.uGrass.value.copy(SEASON.grass[s]); terrainMat.userData.u.uSnow.value = env.snowCover;
    leafMat.color.copy(SEASON.leaf[s]).lerp(WHITE, sc * .25); pineMat.color.copy(SEASON.pine[s]);
    tuftMat.color.copy(SEASON.tuft[s]); tuftMesh.count = s === 3 ? Math.round(tuftN * .4) : tuftN;   // most of the grass sleeps under the snow
    snowM().userData.cover.value = sc * 1.12; const capsOn = sc > .02; for (const m of snowCaps) m.visible = capsOn;
    frostMat.opacity = sc * .85; W.frost.visible = capsOn;
    hemi.groundColor.copy(EARTH).lerp(SNOWSHADE, sc * .85); if (sc > .01) hemi.color.lerp(tmpC2.setRGB(.62, .78, 1), sc * .6);   // snow throws blue light back up into the shadows
    flowerMesh.visible = s !== 3;
    // water
    const wc = tmpC.set('#5fb8cc').lerp(new THREE.Color('#1a3050'), night * .8).lerp(grey, oc * .3);
    seaMat.color.copy(wc); riverMat.color.copy(wc).lerp(new THREE.Color('#ffffff'), .12); lakeMat.color.copy(riverMat.color); lakeMat.map.offset.set(time * .003, time * .004); reefMat.opacity = .3 * (1 - night * .7); caveMat.opacity = .22 + night * .38 + Math.sin(time * 1.3) * .04; W.caveLight.intensity = night * 2.2; W.caveCrystals.material.emissiveIntensity = .35 + night * .45;
    for (const g of caveGlows) g.material.opacity = (.3 + night * .45) * (.8 + .2 * Math.sin(time * 1.7 + g.userData.p)); for (const b of boats) { b.position.y = .42 + Math.sin(time * 1.4 + b.userData.p) * .035; b.rotation.z = Math.sin(time * 1.1 + b.userData.p) * .04; } pondMat.color.copy(wc).lerp(new THREE.Color('#4a9a70'), .25);
    seaMat.map.offset.set(time * .006, time * .004); pondMat.map.offset.set(time * .004, -time * .003); riverMat.map.offset.set(0, -time * .25); fallMat.map.offset.y = time * 1.4;
    const sp = seaGeo.attributes.position, amp = wx === 'storm' ? .22 : .07;
    for (let k = 0; k < sp.count; k++) { const x = seaBase[k * 3], z = seaBase[k * 3 + 2]; sp.setY(k, Math.sin(x * .3 + time * 1.2) * amp + Math.cos(z * .35 + time) * amp); }
    sp.needsUpdate = true;
    for (const fo of foam) { fo.userData.p = (fo.userData.p + dt * .5) % 1; const p = fo.userData.p; fo.position.set(fo.userData.x, LAWN - .2 + p * .9, fo.userData.z + p * 1.2); fo.scale.setScalar(.6 + p * 1.4); fo.material.opacity = .6 * (1 - p); }
    // lanterns & fireflies
    const lit = clamp(night * 1.3 + oc * .4 + sc * .3, 0, 1), gs = 2.2 + sc * (.5 + night * .5);   // lanterns stay softly lit all through a winter's day
    for (const l of lanternGlows) { l.glow.material.opacity = lit * (.75 + .1 * Math.sin(time * 3 + l.box.id)); l.glow.scale.set(gs, gs, 1); l.box.material.emissiveIntensity = .2 + lit * 1.2; }
    for (const m of winMats) m.emissiveIntensity = .25 + lit * .95;
    fireflies.material.opacity = (s === 1 || s === 0 ? night : 0) * (wx === 'rain' || wx === 'storm' ? 0 : .9);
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
    updatePlaces(dt, cam, night, oc);
    // shadow camera follows the player
    sun.shadow.camera.updateProjectionMatrix();
    return { night, overcast: oc };
  }

  Object.assign(W, { CABIN, cabin: (...a) => cabin(...a), setTown, FADE, fadeable, PATHS, build, update, setEnv, env, nightness, PIER: () => PIER, DECKS, cliffZ, riverLevel, sign: (...a) => sign(...a), lantern: (...a) => lantern(...a), LAWN, UP });
  window.NNWorld = W;
})();
