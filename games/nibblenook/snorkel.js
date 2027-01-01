'use strict';
/* ============ Nibble Nook · snorkel ============
   Snorkelling at Coral Cove: a calm second way to collect fish, by photographing them instead of catching them.
   A little rack on the cove beach (mask, flippers, buoy, towel) offers "Go snorkelling" by daylight in spring,
   summer and autumn when there is no storm. Under water is a scene of its own (the island is not drawn
   meanwhile): sand, coral, weed, light shafts, and real fish as their 3D models: reef kinds that are out right
   now, a few visitors from the sea and the pier, sea creatures on the bed, and now and then something big in
   the blue. Rarer fish are shyer. The shutter rates each picture one to three stars (size, centring, side-on)
   and names the fish. The Snapshot Book (Menu > Snaps) keeps the best stars per kind.

   Nothing is used up and nothing can go wrong. "Back to shore" is always on screen.

   How it sits in the game without touching game.js: while under water G.scene is this scene, G.area is
   'snorkel:<my id>' (so family on the island simply don't see the snorkeller, and nobody is drawn down here),
   G.fb is held true (the game's own "a panel is open, hold still" flag) and the camera is placed in the scene's
   onBeforeRender. Everything is put back on leaving.

   Save: save.snaps = { id: { s: best stars 1..3, n: photos, t: first time, g: 1 if a golden one } },
         save.snapM = bits for milestone gifts already given. Merged by NNSnorkel.merge (called from NN_MERGE).
   Exposes window.NNSnorkel = { init(X), merge(out, a, b), active(), canGo(c), kinds(), enter(), leave() }. */
(function () {
  /* ---------- numbers to tune (first guesses) ---------- */
  const UNLOCK = 3;                 // fish caught before the rack offers snorkelling
  const NEAR = 2.1;                 // how close to the rack the action button becomes "Snorkel"
  const SURF = 5.6;                 // height of the water surface above the sand
  const ARENA = 25;                 // how far from the middle of the reef you can swim
  const SWIM = 3.0, SLOW = 1.0;     // swimming speed, and the gentle speed (Shift, or a light push of the stick)
  const CALM = 1.25;                // swimming slower than this never startles a fish by itself
  const MAX_FISH = 14;              // fish models at once (schools 4 + 3, singles 4, visitors 2, the special one)
  const WEIGHT = [60, 25, 10, 4, 1.2];          // how likely each rarity is to turn up
  const GOLD = 1 / 60;              // chance a single fish or visitor is golden
  const ALERT = [2.2, 3.6, 5, 6.5, 8];          // by rarity: how far away a fast swimmer starts to worry a fish
  const NERVK = [.5, .9, 1.3, 1.8, 2.4];        // by rarity: how quickly it gets nervous
  const CLOSE = [.45, .9, 1.3, 1.7, 2.1];       // by rarity: nearer than this it edges away even from a slow swimmer
  const FLEE_T = 2.4, FLEE_X = 3.2;             // a startled fish darts for this long, this many times its speed
  const SEE = 21;                   // furthest a fish can be and still count in a photo (the fog hides it beyond)
  const MIN_FRAC = .055;            // smallest a fish may be in the frame (its length / frame width) to be the subject
  const BIG_FRAC = .34;             // this large or larger is "nice and close"
  const STAR3 = .8, STAR2 = .5;     // photo score needed for three and two stars (three also needs it fairly close)
  const SPECIAL_EVERY = [45, 100];  // seconds between something big gliding by
  const SINGLE_LIFE = [50, 110];    // seconds a single fish stays before another kind may take its place
  const MILES = [                   // Snapshot Book gifts: [bit, kinds needed, three-star kinds needed, shells, charm?, text]
    [1, 5, 0, 300, false, '5 kinds photographed'], [2, 15, 0, 800, true, '15 kinds photographed'],
    [4, 30, 0, 2000, true, '30 kinds photographed'], [8, 0, 10, 1200, true, 'three stars on 10 kinds']];
  const STATUS = 'Nibble Nook · snorkelling at Coral Cove';
  const SALT_BED = ['tidepool', 'pot_salt', 'rockpool', 'wrack', 'glow', 'pot_open'];    // sea creatures that make sense on the reef floor
  const HINT_KEY = 'nibblenook-snorkel-tip';

  let X, G, T = null, S = null, eye = null, active = false, busyT = false, spot = null, rack = null;
  let saved = null, fade = null, ui = null, el = {}, lastStatus = null, setNow = null;
  const P = { x: -15, y: 2.2, z: 0, yaw: -Math.PI / 2, pitch: -.08, vx: 0, vy: 0, vz: 0, sp: 0, t: 0 };
  const keys = {}, stick = { id: null, x: 0, y: 0, dx: 0, dy: 0 }, look = { id: null, x: 0, y: 0 };
  let fish = [], crit = [], heads = [], shafts = [], specks = null, speckBase = null, uT = { value: 0 };
  let coralMeshes = [], surfMat = null, caus = [], hemi = null, sunL = null, fogC = null, fogT = null, lightK = 1;
  let specialT = 30, scanT = 0, cool = 0, cardT = 0, shots = 0, lastPart = null, fov0 = 50, critMats = {};
  let _v = null, _v2 = null, _q = null, _e = null, _ray = null, rng = Math.random;

  const $ = id => document.getElementById(id);
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const wrapA = a => { while (a > Math.PI) a -= 6.2832; while (a < -Math.PI) a += 6.2832; return a; };
  const rnd = (a, b) => a + Math.random() * (b - a);
  function seeded(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const bedH = (x, z) => .32 * Math.sin(x * .21 + 1.3) * Math.cos(z * .17) + .16 * Math.sin(x * .53 + z * .41) + Math.max(0, -x - 15) * .24;

  /* ================= when you may go in ================= */
  function canGo(c) {
    c = c || X.clock();
    if (c.season === 3 || c.weather === 'snow') return { ok: false, why: 'The water\u2019s too cold today. Come back in spring, when the cove warms up again.' };
    if (c.weather === 'storm') return { ok: false, why: 'Too rough today. The waves are tumbling in the cove. Try again when the storm has passed.' };
    if (c.part === 'night') return { ok: false, why: 'It\u2019s too dark to see anything down there now. Come back when it\u2019s light.' };
    return { ok: true };
  }
  /* when the cove next opens, in plain words (for the rack and for X.needText('area:snorkel')) */
  const realSpan = m => m < 2 ? 'a minute or so' : m < 60 ? `about ${Math.round(m / 5) * 5 || m} minutes` : `about ${Math.round(m / 60)} hour${Math.round(m / 60) > 1 ? 's' : ''}`;
  function nextOpen(c) {
    c = c || X.clock(); if (canGo(c).ok) return 'open now'; const dayMin = (X.DAY_MS || 20400000) / 60000;
    if (c.season === 3) { const d = Math.max(1, 8 - (c.dayOfSeason || 1)); return `spring is ${d === 1 ? 'one island day' : d + ' island days'} away, ${realSpan(Math.max(1, (d - (c.hour || 0) / 24)) * dayMin)}`; }
    if (c.part === 'night') { const h = ((5 - (c.hour || 0)) % 24 + 24) % 24; return `morning comes in ${realSpan(Math.max(1, h * dayMin / 24))}`; }
    return 'the weather may turn with the next part of the day';
  }
  const unlocked = () => { const s = X.save; return !!s && s.stats && s.stats.caught >= UNLOCK; };
  const snaps = () => { const s = X.save; if (!s.snaps || typeof s.snaps !== 'object') s.snaps = {}; return s.snaps; };
  const kinds = () => Object.keys(snaps()).filter(id => X.BYID[id] || X.FINDS[id]).length;
  const threes = () => Object.entries(snaps()).filter(([id, j]) => (X.BYID[id] || X.FINDS[id]) && j && j.s >= 3).length;
  const outNow = (f, c) => f.seasons.includes(c.season) && (f.parts === 'any' || f.parts.includes(c.part)) && (!f.weather || f.weather.includes(c.weather));
  const bedList = () => Object.values(X.FINDS).filter(f => f.kind === 'creature' && SALT_BED.includes(f.where));

  /* ================= the rack on the beach ================= */
  function stripes(a, b, n, vertical) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? b : a; if (vertical) g.fillRect(i * 64 / n, 0, 64 / n + 1, 64); else g.fillRect(0, i * 64 / n, 64, 64 / n + 1); }
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
  }
  function findSpot() {
    /* The rack stands at SPOTS.snorkel (or, on a world without one, on the beach beside SPOTS.reef), on the nearest dry, open sand.
       Which way the beach faces is worked out from where the reef lies, so it suits a cove on any shore. */
    const Wd = X.Wd, S = Wd.SPOTS, reef = Wd.REEF || S.reef, s = S.snorkel || S.reef; if (!s || !reef) return null;
    let sx = reef.x - s.x, sz = reef.z - s.z; const sl = Math.hypot(sx, sz) || 1; sx /= sl; sz /= sl;          // seaward
    const ok = (x, z) => { const h = Wd.H(x, z); return !Wd.waterAt(x, z) && h > .2 && h < 2.5 && !Wd.blocked(x, z, Wd.walkH(x, z)) && !(Wd.deckAt && Wd.deckAt(x, z)); };
    const cands = [[0, 0]]; for (let back = S.snorkel ? .8 : 3; back <= 7; back += .8) for (const side of [0, 1.6, -1.6, 3.2, -3.2]) cands.push([back, side]);   // step inland, then along the beach
    for (const [back, side] of cands) { const x = s.x - sx * back - sz * side, z = s.z - sz * back + sx * side; if (ok(x, z)) return { x, z, y: Wd.H(x, z), sx, sz, ok }; }
    return null;
  }
  function buildRack() {
    const g = new T.Group(), lam = o => new T.MeshLambertMaterial(o), wood = lam({ color: '#a9794a' });
    const add = (geo, mat, x, y, z, rx, ry, rz) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx || 0, ry || 0, rz || 0); m.castShadow = true; g.add(m); return m; };
    const post = new T.CylinderGeometry(.06, .07, 1.25, 6);
    add(post, wood, -.55, .62, 0); add(post, wood, .55, .62, 0); add(new T.CylinderGeometry(.045, .045, 1.3, 6), wood, 0, 1.12, 0, 0, 0, Math.PI / 2);
    // mask: a rounded frame, a pale lens, and a little snorkel tube
    const rub = lam({ color: '#2a8f9a' });
    add(new T.TorusGeometry(.16, .045, 6, 14), rub, -.22, .9, .04).scale.set(1.35, 1, 1);
    add(new T.CircleGeometry(.15, 14), new T.MeshBasicMaterial({ color: '#cfeff5', transparent: true, opacity: .7 }), -.22, .9, .05).scale.set(1.35, 1, 1);
    add(new T.CylinderGeometry(.03, .03, .42, 6), lam({ color: '#f2c14a' }), -.47, 1.0, .04, 0, 0, .12);
    // flippers hanging by their heels
    const fl = new T.BoxGeometry(.17, .5, .04), flm = lam({ color: '#f08a4a' });
    add(fl, flm, .2, .82, .03, 0, 0, .08).scale.set(1, 1, 1); add(fl, flm, .42, .8, .03, 0, 0, -.1);
    // striped buoy and a towel on the sand
    const buoy = add(new T.SphereGeometry(.27, 12, 9), lam({ map: stripes('#e8483a', '#fff6e4', 4) }), .95, .2, .5); buoy.scale.y = .9;
    add(new T.CylinderGeometry(.03, .03, .2, 5), wood, .95, .48, .5);
    g.scale.setScalar(1.35); return g;
  }

  /* ================= painted textures (made once) ================= */
  function tex(c, rep) { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; if (rep) t.repeat.set(rep, rep); return t; }
  function canvas(n, m) { const c = document.createElement('canvas'); c.width = n; c.height = m || n; return c; }
  function causticCanvas(n, r) {      // a tiling net of light, from the gaps between scattered points
    const c = canvas(n), g = c.getContext('2d'), im = g.createImageData(n, n), pts = [];
    for (let i = 0; i < 13; i++) pts.push([r() * n, r() * n]);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      let d1 = 1e9, d2 = 1e9;
      for (const p of pts) { let dx = Math.abs(x - p[0]), dy = Math.abs(y - p[1]); if (dx > n / 2) dx = n - dx; if (dy > n / 2) dy = n - dy; const d = dx * dx + dy * dy; if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
      const e = Math.sqrt(d2) - Math.sqrt(d1), v = Math.max(0, 1 - e / (n * .05)), k = (y * n + x) * 4, b = Math.round(255 * (v * v * .9 + .04));
      im.data[k] = im.data[k + 1] = im.data[k + 2] = b; im.data[k + 3] = 255;
    }
    g.putImageData(im, 0, 0); return c;
  }
  function sandCanvas(r) {
    const c = canvas(128), g = c.getContext('2d'); g.fillStyle = '#e9d7a4'; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 900; i++) { g.fillStyle = r() < .5 ? 'rgba(255,246,214,.5)' : 'rgba(176,146,96,.35)'; g.fillRect(r() * 128, r() * 128, 1 + r() * 1.5, 1 + r() * 1.5); }
    g.strokeStyle = 'rgba(190,160,110,.35)'; g.lineWidth = 2.2;
    for (let j = 0; j < 8; j++) { g.beginPath(); for (let x = -4; x <= 132; x += 4) { const y = j * 16 + 6 + Math.sin(x / 128 * 6.2832 * 2 + j) * 3; if (x < 0) g.moveTo(x, y); else g.lineTo(x, y); } g.stroke(); }
    return c;
  }
  function poreCanvas(r, lines) {     // pale, so the coral's own colour shows through
    const c = canvas(64), g = c.getContext('2d'); g.fillStyle = '#f4f1ec'; g.fillRect(0, 0, 64, 64);
    if (lines) { g.strokeStyle = 'rgba(90,60,70,.45)'; g.lineWidth = 2; for (let j = 0; j < 7; j++) { g.beginPath(); for (let x = -2; x <= 66; x += 3) { const y = j * 9.14 + 4 + Math.sin(x / 64 * 6.2832 * 3 + j * 1.7) * 2.6; if (x < 0) g.moveTo(x, y); else g.lineTo(x, y); } g.stroke(); } }
    else for (let i = 0; i < 70; i++) { const x = r() * 64, y = r() * 64, q = 1 + r() * 1.8; g.fillStyle = 'rgba(90,60,70,.4)'; g.beginPath(); g.arc(x, y, q, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.arc(x - .6, y - .6, q * .45, 0, 7); g.fill(); }
    return c;
  }
  function fanCanvas(r) {             // a lacy sea fan, see-through between the branches
    const c = canvas(128), g = c.getContext('2d'); g.strokeStyle = '#fff'; g.lineCap = 'round';
    const br = (x, y, a, len, w, d) => { const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke(); if (d > 0) { br(x2, y2, a - .28 - r() * .25, len * .78, w * .72, d - 1); br(x2, y2, a + .28 + r() * .25, len * .78, w * .72, d - 1); } };
    br(64, 127, -Math.PI / 2, 30, 7, 5); return c;
  }
  function shaftCanvas() {
    const c = canvas(32, 128), g = c.getContext('2d'), v = g.createLinearGradient(0, 0, 0, 128); v.addColorStop(0, 'rgba(255,255,255,1)'); v.addColorStop(.75, 'rgba(255,255,255,.18)'); v.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = v; g.fillRect(0, 0, 32, 128); g.globalCompositeOperation = 'destination-in'; const h = g.createLinearGradient(0, 0, 32, 0); h.addColorStop(0, 'rgba(0,0,0,0)'); h.addColorStop(.5, 'rgba(0,0,0,1)'); h.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = h; g.fillRect(0, 0, 32, 128);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
  }
  function dotCanvas() { const c = canvas(16), g = c.getContext('2d'), v = g.createRadialGradient(8, 8, 0, 8, 8, 8); v.addColorStop(0, 'rgba(255,255,255,1)'); v.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = v; g.fillRect(0, 0, 16, 16); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; }

  /* ================= geometry helpers ================= */
  function merge(list) {             // [[geometry, Matrix4], ...] -> one plain geometry (the parts are thrown away)
    const parts = list.map(([g, m]) => { const q = g.index ? g.toNonIndexed() : g.clone(); q.applyMatrix4(m); g.dispose(); return q; });
    let n = 0; for (const q of parts) n += q.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2); let o = 0;
    for (const q of parts) { pos.set(q.attributes.position.array, o * 3); nor.set(q.attributes.normal.array, o * 3); uv.set(q.attributes.uv.array, o * 2); o += q.attributes.position.count; q.dispose(); }
    const out = new T.BufferGeometry(); out.setAttribute('position', new T.BufferAttribute(pos, 3)); out.setAttribute('normal', new T.BufferAttribute(nor, 3)); out.setAttribute('uv', new T.BufferAttribute(uv, 2)); return out;
  }
  const M4 = (x, y, z, rx, rz, sx, sy, sz) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx || 0, 0, rz || 0)), new T.Vector3(sx || 1, sy || sx || 1, sz || sx || 1));
  function lumpy(geo, amt, r) {      // push the points of a ball in and out a little, the same way for points that share a place
    const p = geo.attributes.position, a = r() * 9, b = r() * 9;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + amt * (Math.sin(x * 4.1 + a) * Math.cos(y * 3.7 + b) + Math.sin(z * 5.3 + a * 2) * .6); p.setXYZ(i, x * k, y * k, z * k); }
    geo.computeVertexNormals(); return geo;
  }
  function fadeFar(mat) {            // glowing layers fade into the blue with distance instead of brightening it
    mat.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', '#ifdef USE_FOG\n gl_FragColor.rgb *= 1.0 - smoothstep( fogNear, fogFar, vFogDepth );\n#endif'); };
    return mat;
  }
  function sway(mat, amp) {          // weed and fans lean to and fro with the swell
    mat.onBeforeCompile = sh => { sh.uniforms.uT = uT;
      sh.vertexShader = 'uniform float uT;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\n float swPh = instanceMatrix[3].x * .9 + instanceMatrix[3].z * .7;\n#else\n float swPh = 0.0;\n#endif\n transformed.x += sin( uT * 1.3 + swPh + position.y * 2.2 ) * ' + amp.toFixed(3) + ' * position.y * position.y;'); };
    return mat;
  }

  /* ================= the underwater scene (built once, kept) ================= */
  function build() {
    if (S) return; const r = rng = seeded(40417);
    _v = new T.Vector3(); _v2 = new T.Vector3(); _q = new T.Quaternion(); _e = new T.Euler(0, 0, 0, 'YXZ'); _ray = new T.Raycaster();
    S = new T.Scene(); fogC = new T.Color('#3fb0bd'); fogT = new T.Color('#3fb0bd'); S.background = fogC; S.fog = new T.Fog(fogC, 2.5, 30); S.fog.color = fogC;
    eye = new T.PerspectiveCamera(60, 1, .1, 200);
    hemi = new T.HemisphereLight('#d8fbff', '#c9b88a', 2.2); S.add(hemi);
    sunL = new T.DirectionalLight('#fff6d8', 1.5); sunL.position.set(3, 12, 5); S.add(sunL);

    // sand, with two nets of light sliding over it
    const bed = new T.PlaneGeometry(130, 130, 44, 44); bed.rotateX(-Math.PI / 2);
    { const p = bed.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, bedH(p.getX(i), p.getZ(i))); bed.computeVertexNormals(); }
    S.add(new T.Mesh(bed, new T.MeshLambertMaterial({ map: tex(sandCanvas(r), 26) })));
    const cc = causticCanvas(128, r);
    for (let i = 0; i < 2; i++) { const m = fadeFar(new T.MeshBasicMaterial({ map: tex(cc, i ? 31 : 23), color: i ? '#bff7ff' : '#fff3c8', transparent: true, opacity: .2, blending: T.AdditiveBlending, depthWrite: false })); const me = new T.Mesh(bed, m); me.position.y = .03 + i * .01; me.renderOrder = 1; S.add(me); caus.push(m); }
    // the surface overhead
    { const sc2 = canvas(128), sg = sc2.getContext('2d'); sg.fillStyle = '#8fdde8'; sg.fillRect(0, 0, 128, 128); sg.globalCompositeOperation = 'lighter'; sg.globalAlpha = .75; sg.drawImage(cc, 0, 0); surfMat = new T.MeshBasicMaterial({ map: tex(sc2, 24), color: '#c9fbff', side: T.DoubleSide }); } const sf = new T.Mesh(new T.PlaneGeometry(150, 150), surfMat); sf.rotation.x = Math.PI / 2; sf.position.y = SURF; S.add(sf);

    // coral in a handful of shapes; one mesh per shape, tinted per piece
    const pore = tex(poreCanvas(r)), brainT = tex(poreCanvas(r, true), 2), lam = o => new T.MeshLambertMaterial(o);
    const brainG = lumpy(new T.SphereGeometry(1, 12, 8), .07, r); brainG.scale(1, .72, 1);
    const rockG = lumpy(new T.IcosahedronGeometry(1, 1), .16, r); rockG.scale(1, .6, 1);
    const twig = () => new T.CylinderGeometry(.045, .1, 1, 5); const bl = [];
    for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28 + r(), tilt = .25 + r() * .5, len = .7 + r() * .6, rx = Math.cos(a) * tilt, rz = Math.sin(a) * tilt; bl.push([twig(), M4(-Math.sin(rz) * len / 2, Math.cos(tilt) * len / 2, Math.sin(rx) * len / 2, rx, rz, 1, len, 1)]);
      bl.push([new T.SphereGeometry(.07, 5, 4), M4(-Math.sin(rz) * len, Math.cos(tilt) * len, Math.sin(rx) * len, 0, 0, 1)]); }
    const branchG = merge(bl);
    const tableG = merge([[new T.CylinderGeometry(.16, .26, .7, 6), M4(0, .35, 0)], [new T.CylinderGeometry(1, .82, .13, 12), M4(0, .76, 0)]]);
    const tl = []; for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28, q = i ? .3 : 0, h = .5 + r() * .8; tl.push([new T.CylinderGeometry(.15, .12, h, 7, 1, true), M4(Math.cos(a) * q, h / 2, Math.sin(a) * q, (r() - .5) * .3, (r() - .5) * .3)]); }
    const tubeG = merge(tl);
    const fanG = new T.PlaneGeometry(1, 1, 1, 4); fanG.translate(0, .5, 0);
    const weedG = new T.PlaneGeometry(.2, 1, 1, 6); weedG.translate(0, .5, 0); { const p = weedG.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (1 - p.getY(i) * .75)); }
    const WARM = ['#ff8a6a', '#ffb24a', '#ff6f91', '#f6d05a', '#e98ad0', '#ff9e7a', '#c58af0', '#ffd0a0', '#7fd8c0'];
    const shapes = { brain: [brainG, lam({ map: brainT })], branch: [branchG, lam({ map: pore })], table: [tableG, lam({ map: pore })], tube: [tubeG, lam({ map: pore, side: T.DoubleSide })],
      rock: [rockG, lam({ map: pore, color: '#b9b3a6' })], fan: [fanG, sway(lam({ map: new T.CanvasTexture(fanCanvas(r)), alphaTest: .35, side: T.DoubleSide }), .05)], weed: [weedG, sway(lam({ side: T.DoubleSide }), .22)] };
    shapes.fan[1].map.colorSpace = T.SRGBColorSpace;
    const put = { brain: [], branch: [], table: [], tube: [], rock: [], fan: [], weed: [] };
    const place = (k, x, z, s, sy, col, ry) => put[k].push([x, bedH(x, z) - .05, z, s, sy || s, col, ry == null ? r() * 6.28 : ry]);
    for (let i = 0; i < 17; i++) {      // clusters: a main head with smaller pieces, a fan and weed round it
      const a = i * 2.4 + r() * .6, d = 3.5 + Math.sqrt(i / 17) * 17 + r() * 2, x = Math.cos(a) * d + 2, z = Math.sin(a) * d, big = ['brain', 'table', 'tube', 'branch'][i % 4], s = 1 + r() * .9;
      place(big, x, z, s, s, WARM[i % WARM.length]); heads.push({ x, z, r: s * (big === 'table' ? .9 : .95), h: bedH(x, z) + s * (big === 'brain' ? .72 : big === 'table' ? .85 : 1.1) });
      place('rock', x + (r() - .5) * 2.4, z + (r() - .5) * 2.4, .5 + r() * .6, 0, ['#b9b3a6', '#a8a79c', '#c2b9a2'][i % 3]);
      const n = 2 + (r() * 3 | 0); for (let j = 0; j < n; j++) { const b = r() * 6.28, q = s + .5 + r() * 1.3; place(['branch', 'tube', 'brain', 'branch'][(i + j) % 4], x + Math.cos(b) * q, z + Math.sin(b) * q, .4 + r() * .5, 0, WARM[(i * 3 + j * 2 + 1) % WARM.length]); }
      if (i % 3 !== 2) { const b = r() * 6.28; place('fan', x + Math.cos(b) * (s + .6), z + Math.sin(b) * (s + .6), 1.1 + r() * .9, 1.2 + r() * .9, ['#ff7f9c', '#ffb86a', '#c98af0', '#ff9a70'][i % 4]); }
      const w = 3 + (r() * 4 | 0); for (let j = 0; j < w; j++) { const b = r() * 6.28, q = s + .3 + r() * 2; place('weed', x + Math.cos(b) * q, z + Math.sin(b) * q, 1, .9 + r() * 1.4, ['#4fae6a', '#6fbf5a', '#3f9a78', '#8fc46a'][j % 4]); }
    }
    for (let i = 0; i < 26; i++) { const x = (r() - .5) * 52, z = (r() - .5) * 52; place('weed', x, z, 1, .7 + r() * 1.2, ['#4fae6a', '#6fbf5a', '#3f9a78'][i % 3]); if (i % 4 === 0) place('rock', x + 1, z - .6, .3 + r() * .4, 0, '#b3ad9e'); }
    const mt = new T.Matrix4(), ps = new T.Vector3(), sc = new T.Vector3(), col = new T.Color();
    for (const k of Object.keys(put)) { const [geo, mat] = shapes[k], L = put[k], im = new T.InstancedMesh(geo, mat, L.length);
      L.forEach((o, i) => { _e.set(0, o[6], 0); _q.setFromEuler(_e); ps.set(o[0], o[1], o[2]); sc.set(o[3], o[4], o[3]); mt.compose(ps, _q, sc); im.setMatrixAt(i, mt); im.setColorAt(i, col.set(o[5])); });
      im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.frustumCulled = false; S.add(im); if (k !== 'weed' && k !== 'fan') coralMeshes.push(im); }

    // shafts of light from above
    const shG = new T.PlaneGeometry(1.9, SURF + .6), shM = fadeFar(new T.MeshBasicMaterial({ map: shaftCanvas(), color: '#fffbe0', transparent: true, opacity: .2, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
    for (let i = 0; i < 11; i++) { const g = new T.Group(), m = new T.Mesh(shG, shM); m.rotation.z = (r() - .5) * .5; m.scale.x = .6 + r() * 1.1; m.renderOrder = 2; g.add(m); g.position.set((r() - .5) * 46, SURF / 2 + .2, (r() - .5) * 46); g.userData.ph = r() * 6; S.add(g); shafts.push(g); }
    // drifting specks
    const N = 150, pa = new Float32Array(N * 3); speckBase = new Float32Array(N * 3); for (let i = 0; i < N * 3; i++) speckBase[i] = r() * 24;
    const pg = new T.BufferGeometry(); pg.setAttribute('position', new T.BufferAttribute(pa, 3)); specks = new T.Points(pg, new T.PointsMaterial({ size: .07, map: dotCanvas(), color: '#f2ffff', transparent: true, opacity: .6, depthWrite: false })); specks.frustumCulled = false; S.add(specks);

    S.onBeforeRender = (rr, s2, cam) => { fov0 = cam.fov; cam.fov = eye.fov; cam.updateProjectionMatrix(); cam.position.copy(eye.position); cam.quaternion.copy(eye.quaternion); cam.updateMatrixWorld(true); };
    S.onAfterRender = (rr, s2, cam) => { cam.fov = fov0; cam.updateProjectionMatrix(); };
    rng = Math.random;
  }

  /* ================= who is down here ================= */
  function pickW(list) { let tot = 0; for (const f of list) tot += WEIGHT[f.rarity - 1] || 1; let q = Math.random() * tot; for (const f of list) { q -= WEIGHT[f.rarity - 1] || 1; if (q <= 0) return f; } return list[list.length - 1] || null; }
  const lenOf = cm => clamp(.5 + cm / 40, .6, 3.4);
  function reefNow(c) { let l = X.available('reef', c, 3); if (!l.length) l = X.FISH.filter(f => f.water === 'reef' && f.rarity === 1); return l; }
  function visitorsNow(c) { return X.available('sea', c, 3).concat(X.available('pier', c, 3)).filter(f => f.shadow <= 4); }
  function bigNow(c) { let l = X.available('sea', c, 3).concat(X.available('pier', c, 3), X.available('deep', c, 3)).filter(f => f.shadow >= 5); if (!l.length) l = X.FISH.filter(f => (f.water === 'deep' || f.water === 'pier') && f.shadow >= 5 && f.id !== X.BIG_ID && !f.need && f.seasons.includes(c.season)); return l; }
  function waypoint(o, far) {
    for (let i = 0; i < 6; i++) { const a = Math.random() * 6.28, d = 3 + Math.random() * 17; o.tx = Math.cos(a) * d + 2; o.tz = Math.sin(a) * d; if (!far || Math.hypot(o.tx - P.x, o.tz - P.z) > 9) break; }
    o.ty = o.low ? bedH(o.tx, o.tz) + .55 + Math.random() * .5 : rnd(1.7, SURF - 1.5);
  }
  function setKind(o, f, gold) {       // give a swimmer its species (and model); the old model is only unhooked, fishart keeps the shapes
    if (o.m) o.g.remove(o.m);
    o.f = f; o.id = f.id; o.gold = !!gold; o.cm = X.rollSize(f); o.L = lenOf(o.cm); o.m = NNFishArt.model(f, o.gold); o.m.scale.setScalar(o.L); o.g.add(o.m);
    const b = f.art.body; o.body = b; o.low = b === 'ray' || b === 'flat' || b === 'catfish' || b === 'lobster'; o.jelly = b === 'jelly';
    o.sp = o.jelly ? .25 : (b === 'eel' || b === 'ribbon' ? .7 : b === 'horse' || b === 'lobster' || b === 'box' ? .5 : 1.05) * (.8 + Math.random() * .4) * (f.rarity > 2 ? 1.15 : 1); o.turn = o.jelly ? .5 : 1.6;
    o.nerv = 0; o.flee = 0; o.life = rnd(SINGLE_LIFE[0], SINGLE_LIFE[1]);
  }
  function swimmer(mode) { const g = new T.Group(); g.rotation.order = 'YZX'; S.add(g); const o = { kind: 'fish', mode, g, m: null, x: 0, y: 2, z: 0, a: Math.random() * 6.28, pf: 0, tx: 0, ty: 2, tz: 0, t: Math.random() * 9, lead: null, ox: 0, oy: 0, oz: 0, home: null, wait: 0, side: 1 }; fish.push(o); return o; }
  function dropAt(o, far) { for (let i = 0; i < 8; i++) { const a = Math.random() * 6.28, d = 4 + Math.random() * 16; o.x = Math.cos(a) * d + 2; o.z = Math.sin(a) * d; if (Math.hypot(o.x - P.x, o.z - P.z) > (far ? 13 : 6)) break; } o.y = o.low ? bedH(o.x, o.z) + .7 : rnd(1.6, SURF - 1.6); waypoint(o); }
  function rollSingle(o, c, far) {
    const list = reefNow(c), f = pickW(list); setKind(o, f, Math.random() < GOLD);
    const peeky = o.body === 'eel' || o.body === 'long' || o.body === 'puffer' || o.body === 'horse' || o.body === 'angler' || (!o.jelly && !o.low && Math.random() < .3);
    o.mode = peeky ? 'peek' : 'roam';
    if (peeky) { let h = heads[Math.random() * heads.length | 0]; if (far) for (let i = 0; i < 6 && Math.hypot(h.x - P.x, h.z - P.z) < 11; i++) h = heads[Math.random() * heads.length | 0]; o.home = h; o.side = Math.random() < .5 ? 1 : -1; o.x = h.x; o.z = h.z + h.r + .4; o.y = Math.min(h.h + .1, SURF - 1.5); o.wait = 0; peekTarget(o); }
    else dropAt(o, far);
  }
  function peekTarget(o) { const h = o.home, a = Math.random() * 6.28, q = h.r + .35 + Math.random() * .5; o.tx = h.x + Math.cos(a) * q; o.tz = h.z + Math.sin(a) * q; o.ty = clamp(bedH(o.tx, o.tz) + .35 + Math.random() * (h.h - bedH(h.x, h.z)), .4, SURF - 1.4); o.wait = 2.5 + Math.random() * 4; }
  function rollSchool(list, c, far) {
    let commons = reefNow(c).filter(f => f.rarity === 1 && f.art.body !== 'puffer'); if (!commons.length) commons = reefNow(c);
    const f = commons[Math.random() * commons.length | 0], lead = list[0];
    list.forEach((o, i) => { setKind(o, f, false); o.life = rnd(120, 200); o.mode = i ? 'school' : 'roam'; o.lead = i ? lead : null; if (!i) dropAt(o, far); else { o.ox = rnd(-1, 1) * 1.1; o.oy = rnd(-.5, .5); o.oz = rnd(-1, 1) * 1.1; o.x = lead.x + o.ox; o.y = lead.y + o.oy; o.z = lead.z + o.oz; o.a = lead.a; } });
  }
  function rollPass(o, c, big) {       // a visitor crosses the reef from one side to the other, then another kind comes
    const list = big ? bigNow(c) : visitorsNow(c); if (!list.length) { o.g.visible = false; o.off = true; o.life = 30; return; }
    o.off = false; o.g.visible = true; setKind(o, pickW(list), !big && Math.random() < GOLD); o.mode = 'pass'; o.big = !!big;
    if (big) { o.L = Math.max(o.L, 2.4); o.m.scale.setScalar(o.L); o.sp = 1.5; o.turn = .5;      // out in the blue: its path passes well to one side of you
      const a = Math.random() * 6.28, n = a + Math.PI / 2, off = 14 + Math.random() * 4; o.x = P.x + Math.cos(n) * off - Math.cos(a) * 30; o.z = P.z + Math.sin(n) * off - Math.sin(a) * 30; o.tx = o.x + Math.cos(a) * 60; o.tz = o.z + Math.sin(a) * 60; o.y = o.ty = rnd(2.2, 3.6); o.a = a; }
    else { const a = Math.random() * 6.28, b = a + Math.PI + rnd(-.9, .9); o.x = Math.cos(a) * 30 + 2; o.z = Math.sin(a) * 30; o.tx = Math.cos(b) * 31 + 2; o.tz = Math.sin(b) * 31; o.y = o.low ? 1 : rnd(1.8, 3.8); o.ty = o.low ? bedH(0, 0) + .9 : rnd(1.8, 3.8); o.a = Math.atan2(o.tz - o.z, o.tx - o.x); }
  }
  function populate() {
    const c = X.clock(); lastPart = c.part;
    const A = [0, 1, 2, 3].map(() => swimmer('school')), B = [0, 1, 2].map(() => swimmer('school')); rollSchool(A, c); rollSchool(B, c); A[0].group = A; B[0].group = B;
    for (let i = 0; i < 4; i++) rollSingle(swimmer('roam'), c);
    for (let i = 0; i < 2; i++) { const o = swimmer('pass'); rollPass(o, c, false); const k = Math.random(); o.x = lerp(o.x, o.tx, k * .6); o.z = lerp(o.z, o.tz, k * .6); }
    const sp = swimmer('pass'); sp.special = true; sp.off = true; sp.g.visible = false; specialT = rnd(18, 40);
    while (fish.length > MAX_FISH) { const o = fish.pop(); S.remove(o.g); }
    // sea creatures pottering on the sand by the coral
    const beds = bedList().filter(f => outNow(f, c)), used = {};
    for (let i = 0; i < 4 && beds.length; i++) { const f = pickW(beds); if (used[f.id]) continue; used[f.id] = 1;
      const mat = critMats[f.id] || (critMats[f.id] = new T.SpriteMaterial({ map: NNFindArt.texture(f), transparent: true, alphaTest: .08 })), sp2 = new T.Sprite(mat), h = heads[(i * 5 + (Math.random() * heads.length | 0)) % heads.length], a = Math.random() * 6.28, L = f.art && /octopus|lobster|nautilus|squidlet/.test(f.art.shape) ? .8 : .55;
      const x = h.x + Math.cos(a) * (h.r + .9), z = h.z + Math.sin(a) * (h.r + .9); sp2.scale.set(L, L, 1); sp2.position.set(x, bedH(x, z) + L * .42, z); S.add(sp2);
      crit.push({ kind: 'find', f, id: f.id, g: sp2, x, y: sp2.position.y, z, x0: x, z0: z, L: L * .9, t: Math.random() * 9, walk: f.art && /crab|hermit|lobster|shrimp|prawn/.test(f.art.shape) }); }
  }
  function clearLife() { for (const o of fish) S.remove(o.g); for (const o of crit) S.remove(o.g); fish = []; crit = []; }

  /* ================= each frame under water ================= */
  function steer(o, dt, spd) {
    const want = Math.atan2(o.tz - o.z, o.tx - o.x), da = wrapA(want - o.a), lim = o.turn * dt * (o.flee > 0 ? 3 : 1); o.a += clamp(da, -lim, lim);
    o.x += Math.cos(o.a) * spd * dt; o.z += Math.sin(o.a) * spd * dt; const dy = (o.ty - o.y) * Math.min(1, dt * (o.flee > 0 ? 1.6 : .7)); o.y += dy; o.pf = lerp(o.pf, clamp(dy / Math.max(.001, spd * dt), -.5, .5), Math.min(1, dt * 3));
  }
  function updateFish(dt, c) {
    const fast = clamp((P.sp - CALM) / (SWIM - CALM), 0, 1);
    for (let i = 0; i < fish.length; i++) {
      const o = fish[i]; o.t += dt; if (o.off) { continue; }
      const dx = o.x - P.x, dy = o.y - P.y, dz = o.z - P.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz), ri = o.f.rarity - 1;
      // shyness
      if (o.flee > 0) o.flee -= dt;
      else {
        const al = ALERT[ri] + o.L * .4;
        if (d < al) o.nerv += dt * fast * NERVK[ri] * (1.3 - d / al); else o.nerv = Math.max(0, o.nerv - dt * .35);
        if (d < CLOSE[ri] + o.L * .3) o.nerv += dt * .55;
        if (o.nerv >= 1) { o.nerv = 0; o.flee = FLEE_T; const k = 9 / Math.max(.3, Math.hypot(dx, dz)); o.tx = clamp(o.x + dx * k, -ARENA, ARENA); o.tz = clamp(o.z + dz * k, -ARENA, ARENA); o.ty = clamp(o.y + rnd(-.6, 1), bedH(o.tx, o.tz) + .5, SURF - 1.2); o.a = Math.atan2(dz, dx) + rnd(-.4, .4); if (d < 7) X.AU.sfx('plop'); if (o.mode === 'peek') { o.mode = 'roam'; } }
      }
      const boost = o.flee > 0 ? FLEE_X : 1; let spd = o.sp * boost;
      if (o.mode === 'school' && o.flee <= 0) {
        const l = o.lead, ca = Math.cos(l.a), sa = Math.sin(l.a); o.tx = l.x + o.ox * ca - o.oz * sa - ca * .6; o.tz = l.z + o.ox * sa + o.oz * ca - sa * .6; o.ty = l.y + o.oy + Math.sin(o.t * .9) * .12;
        const q = Math.hypot(o.tx - o.x, o.tz - o.z); spd = l.sp * clamp(q / .9, .55, 2.2); if (q < .25) o.a += wrapA(l.a - o.a) * Math.min(1, dt * 2); steer(o, dt, spd);
      } else if (o.mode === 'peek' && o.flee <= 0) {
        const q = Math.hypot(o.tx - o.x, o.tz - o.z);
        if (q < .2) { o.wait -= dt; o.a += Math.sin(o.t * .45) * dt * .5 * o.side; o.y += (o.ty - o.y) * Math.min(1, dt); o.pf *= 1 - Math.min(1, dt * 2); if (o.wait <= 0) peekTarget(o); }
        else steer(o, dt, o.sp * clamp(q / .8, .25, 1));
      } else if (o.mode === 'pass') {
        steer(o, dt, spd); if (Math.hypot(o.tx - o.x, o.tz - o.z) < 2) { if (o.special) { o.off = true; o.g.visible = false; specialT = rnd(SPECIAL_EVERY[0], SPECIAL_EVERY[1]); } else rollPass(o, c, false); }
      } else {
        if (o.jelly) { o.x += Math.cos(o.a) * spd * dt; o.z += Math.sin(o.a) * spd * dt; o.y += (o.ty + Math.sin(o.t * .7) * .35 - o.y) * Math.min(1, dt * .6); if (Math.hypot(o.tx - o.x, o.tz - o.z) < 1.5) waypoint(o); else o.a += clamp(wrapA(Math.atan2(o.tz - o.z, o.tx - o.x) - o.a), -dt * .4, dt * .4); }
        else { steer(o, dt, spd); if (Math.hypot(o.tx - o.x, o.tz - o.z) < 1.3) { if (o.flee > 0) o.flee = 0; waypoint(o, o.f.rarity > 2); } }
      }
      if (d < .7 && d > .001) { o.x += dx / d * dt * 1.5; o.z += dz / d * dt * 1.5; }      // never through your mask
      if (o.y < bedH(o.x, o.z) + .3) o.y = bedH(o.x, o.z) + .3; if (o.y > SURF - .6) o.y = SURF - .6;
      o.g.position.set(o.x, o.y, o.z); o.g.rotation.y = -o.a; o.g.rotation.z = o.jelly ? 0 : o.pf * .8; NNFishArt.swim(o.m, o.t, clamp(spd / 1.1, .5, 2.6));
      // now and then another kind takes its place, out of sight
      if (o.mode !== 'pass' && o.mode !== 'school' && (o.life -= dt) < 0 && d > 15) rollSingle(o, c, true);
      if (o.group && (o.life -= dt) < 0 && d > 17) rollSchool(o.group, c, true);
    }
    // something big in the blue
    if ((specialT -= dt) < 0) { const o = fish.find(q => q.special); if (o && o.off) { rollPass(o, c, true); o.special = true; specialT = 1e9; } else specialT = 20; }
    for (let i = 0; i < crit.length; i++) { const o = crit[i]; o.t += dt; if (o.walk) { o.x = o.x0 + Math.sin(o.t * .35) * .5; o.g.position.x = o.x; o.g.position.y = bedH(o.x, o.z) + o.L * .46; o.y = o.g.position.y; } o.g.material.color.setScalar(Math.min(1, .55 + lightK * .45)); }
    if (c.part !== lastPart) { lastPart = c.part; for (const o of fish) o.life = Math.min(o.life || 0, rnd(2, 20)); if (c.part === 'night') X.toast('🌙 It\u2019s getting dark down here. Head back up whenever you like.', 3600); }
  }
  function frameRect() { const vw = innerWidth, vh = innerHeight, w = Math.min(vw * .8, vh * .6 * 4 / 3, 680); return { w, h: w * .75, vw, vh }; }
  function updateMe(dt, c) {
    P.t += dt; const paused = uiBusy();
    let ix = 0, iz = 0, slow = false;
    if (!paused) {
      if (keys.KeyW || keys.ArrowUp) iz += 1; if (keys.KeyS || keys.ArrowDown) iz -= 1; if (keys.KeyD) ix += 1; if (keys.KeyA) ix -= 1;
      if (keys.ArrowLeft || keys.KeyQ) P.yaw += dt * 1.5; if (keys.ArrowRight || keys.KeyR) P.yaw -= dt * 1.5;
      slow = !!(keys.ShiftLeft || keys.ShiftRight);
      if (stick.id !== null) { ix = stick.dx; iz = -stick.dy; }
    }
    const mag = Math.min(1, Math.hypot(ix, iz)), top = slow ? SLOW : SWIM, cy = Math.cos(P.yaw), sy = Math.sin(P.yaw), cp = Math.cos(P.pitch), sp = Math.sin(P.pitch);
    let tx = 0, ty = 0, tz = 0; if (mag > .05) { const k = top / Math.max(1, Math.hypot(ix, iz)); tx = (-sy * cp * iz + cy * ix) * k; ty = sp * iz * k; tz = (-cy * cp * iz - sy * ix) * k; }
    const e = Math.min(1, dt * 2.6); P.vx += (tx - P.vx) * e; P.vy += (ty - P.vy) * e; P.vz += (tz - P.vz) * e;
    P.x += P.vx * dt; P.y += P.vy * dt; P.z += P.vz * dt; P.sp = Math.sqrt(P.vx * P.vx + P.vy * P.vy + P.vz * P.vz);
    { const q = Math.hypot(P.x - 2, P.z); if (q > ARENA) { P.x = 2 + (P.x - 2) / q * ARENA; P.z = P.z / q * ARENA; } }
    for (let i = 0; i < heads.length; i++) { const h = heads[i]; if (P.y < h.h + .45) { const dx = P.x - h.x, dz = P.z - h.z, q = Math.hypot(dx, dz), m = h.r + .55; if (q < m && q > .001) { P.x = h.x + dx / q * m; P.z = h.z + dz / q * m; } } }
    P.y = clamp(P.y, bedH(P.x, P.z) + .75, SURF - .75); if (bedH(P.x, P.z) + .75 > SURF - .75) { P.x += dt * 2; }
    // the eye: a gentle bob and sway
    const port = innerHeight > innerWidth; eye.fov = port ? 74 : 58; eye.aspect = innerWidth / innerHeight; eye.updateProjectionMatrix();
    eye.position.set(P.x, P.y + Math.sin(P.t * 1.15) * .05, P.z); _e.set(P.pitch, P.yaw, Math.sin(P.t * .8) * .012 - clamp(ix, -1, 1) * .02, 'YXZ'); eye.quaternion.setFromEuler(_e); eye.updateMatrixWorld(true);
    // light and colour of the water follow the island's sky
    const wx = c.weather, grey = wx === 'cloudy' || wx === 'rain' || wx === 'fog' || wx === 'storm';
    fogT.set(c.part === 'night' ? '#0f3550' : c.part === 'evening' ? '#3b7f9c' : c.part === 'morning' ? '#4fb3b0' : '#3fb0bd'); if (grey) { fogT.r = lerp(fogT.r, .22, .35); fogT.g = lerp(fogT.g, .42, .35); fogT.b = lerp(fogT.b, .5, .35); }
    fogC.lerp(fogT, Math.min(1, dt * .8)); const k = (c.part === 'night' ? .38 : c.part === 'evening' ? .8 : 1) * (grey ? .82 : 1); lightK += (k - lightK) * Math.min(1, dt);
    hemi.intensity = 2.2 * lightK; sunL.intensity = 1.5 * lightK * (grey ? .6 : 1); sunL.color.set(c.part === 'evening' ? '#ffd2a0' : '#fff6d8');
    uT.value = P.t; caus[0].map.offset.set(P.t * .012, P.t * .008); caus[1].map.offset.set(-P.t * .009, P.t * .013); caus[0].opacity = caus[1].opacity = .2 * lightK * (grey ? .55 : 1);
    surfMat.map.offset.set(P.t * .01, -P.t * .006); surfMat.color.copy(fogC).lerp(_white, .55 * lightK);
    for (let i = 0; i < shafts.length; i++) { const g = shafts[i]; g.rotation.y = Math.atan2(P.x - g.position.x, P.z - g.position.z); g.children[0].material.opacity = .2 * lightK * (grey ? .35 : 1); g.scale.x = 1 + Math.sin(P.t * .5 + g.userData.ph) * .25; }
    { const a = specks.geometry.attributes.position, arr = a.array, n = arr.length / 3; for (let i = 0; i < n; i++) { const j = i * 3; let x = speckBase[j] + P.t * .05 - P.x, y = speckBase[j + 1] + Math.sin(P.t * .3 + i) * .2 - P.y, z = speckBase[j + 2] + P.t * .03 - P.z; x = ((x % 24) + 24) % 24 - 12; y = ((y % 24) + 24) % 24 - 12; z = ((z % 24) + 24) % 24 - 12; arr[j] = P.x + x; arr[j + 1] = P.y + y; arr[j + 2] = P.z + z; } a.needsUpdate = true; }
  }
  let _white = null;

  /* ================= the camera: who is in the picture, and how good is it ================= */
  const rated = { o: null, s1: 0, s2: 0, s3: 0, score: 0, frac: 0 };
  function judge(o, fr, out) {
    _v.set(o.x, o.y, o.z); const dx = o.x - eye.position.x, dy = o.y - eye.position.y, dz = o.z - eye.position.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d > (o.big ? SEE + 6 : SEE) || d < .05) return false; _v.project(eye); if (_v.z > 1 || _v.z < -1) return false;
    const fx = fr.w / fr.vw, fy = fr.h / fr.vh, nx = _v.x / fx, ny = _v.y / fy; if (Math.abs(nx) > .96 || Math.abs(ny) > .96) return false;
    const px = (o.L / d) / (2 * Math.tan(eye.fov * Math.PI / 360)) * fr.vh, frac = px / fr.w; if (frac < (o.big ? MIN_FRAC * .8 : MIN_FRAC)) return false;
    const dc = Math.hypot(nx, ny); let side = 1; if (o.kind === 'fish' && !o.jelly) { const dot = (dx * Math.cos(o.a) + dz * Math.sin(o.a)) / d; side = Math.sqrt(Math.max(0, 1 - dot * dot)); }
    out.o = o; out.dc = dc; out.d = d; out.frac = frac; out.s1 = frac > .9 ? .45 : clamp((frac - MIN_FRAC) / (BIG_FRAC - MIN_FRAC), 0, 1); out.s2 = clamp(1 - (dc - .15) / .7, 0, 1); out.s3 = clamp((side - .3) / .6, 0, 1);
    out.score = .4 * out.s1 + .3 * out.s2 + .3 * out.s3; return true;
  }
  const _try = { o: null };
  function subject(check) {            // the one nearest the middle that is big enough (and, for a real photo, not behind coral)
    const fr = frameRect(); let best = null; rated.o = null;
    const all = fish.length + crit.length;
    for (let i = 0; i < all; i++) { const o = i < fish.length ? fish[i] : crit[i - fish.length]; if (o.off) continue; if (!judge(o, fr, _try)) continue; if (best !== null && _try.dc >= best) continue;
      if (check) { _v.set(o.x, o.y, o.z); _v2.copy(_v).sub(eye.position); const d = _v2.length(); _ray.set(eye.position, _v2.normalize()); _ray.far = d - Math.max(.35, o.L * .5); _ray.near = 0; if (_ray.far > 0 && _ray.intersectObjects(coralMeshes, false).length) continue; }
      best = _try.dc; Object.assign(rated, _try); }
    return rated.o ? rated : null;
  }
  function snap() {
    if (!active || cool > 0 || uiBusy()) return; cool = .9; X.AU.sfx('ui');
    const R = X.R, cv = $('cv'), fr = frameRect(), sub = subject(true);
    // the picture itself: draw this very moment, then copy the part inside the frame
    const W = 480, H = 360, pc = el.pic, g = pc.getContext('2d'); pc.width = W; pc.height = H;
    try { R.render(S, X.cam); const kx = cv.width / fr.vw, ky = cv.height / fr.vh; g.drawImage(cv, (fr.vw - fr.w) / 2 * kx, (fr.vh - fr.h) / 2 * ky, fr.w * kx, fr.h * ky, 0, 0, W, H); } catch (e) { g.fillStyle = '#3fb0bd'; g.fillRect(0, 0, W, H); }
    el.flash.classList.remove('go'); void el.flash.offsetWidth; el.flash.classList.add('go');
    if (!sub) { card(null, 0, 'Nothing in the picture yet. Swim a little closer to a fish and try again.', '', false); return; }
    const o = sub.o, stars = sub.score >= STAR3 && sub.s1 >= .6 ? 3 : sub.score >= STAR2 ? 2 : 1, f = o.f, bk = snaps(), j = bk[o.id], first = !j;
    let better = false; if (first) bk[o.id] = { s: stars, n: 1, t: Date.now() }; else { j.n = (j.n || 0) + 1; if (stars > (j.s || 0)) { j.s = stars; better = true; } }
    if (o.gold) bk[o.id].g = 1; shots++;
    let say; if (stars === 3) say = sub.frac > .5 ? 'Wonderful! So close you can count its scales.' : 'Lovely, right in the middle!';
    else if (sub.frac > .9) say = 'A bit too close! Some of it is outside the picture.';
    else if (sub.s1 <= sub.s2 && sub.s1 <= sub.s3) say = (f.rarity || 1) >= 3 ? 'A little far away. This one is shy: creep up slowly.' : 'A little far away. Swim closer for a bigger picture.';
    else if (sub.s2 <= sub.s3) say = 'A bit off to one side. Try to get it in the middle.';
    else say = 'It was swimming away from you. Wait for it to turn side-on.';
    const name = (o.gold ? 'Golden ' : '') + f.name;
    card(name, stars, say, first ? 'New!' : better ? 'Best yet!' : '', o.gold);
    X.AU.sfx(first ? ((f.rarity || 1) >= 3 || o.gold ? 'rare' : 'catch') : stars === 3 ? 'chime' : 'pop');
    if (o.kind === 'fish' && (f.rarity || 1) >= 2) { o.nerv += .25; }      // the click makes shy ones a touch wary
    X.emit('snap', o.id, stars, first, !!o.gold); X.writeSave(); hud(); setTimeout(milestones, 1500);
  }
  function card(name, stars, say, badge, gold) {
    el.name.textContent = name || 'Just the blue'; el.stars.textContent = stars ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : ''; el.say.textContent = say; el.badge.textContent = badge || ''; el.badge.style.display = badge ? '' : 'none';
    el.card.classList.toggle('gold', !!gold); el.card.classList.add('on'); cardT = name ? 3.4 : 2.4;
  }
  function milestones() {
    const s = X.save, k = kinds(), t3 = threes(); let m = s.snapM | 0;
    for (const [bit, nk, n3, shells, charm, text] of MILES) {
      if (m & bit) continue; if ((nk && k < nk) || (n3 && t3 < n3)) continue; m |= bit; s.snapM = m; X.wallet.earn(shells, 'gift');
      let extra = ''; if (charm && window.NNTackle && NNTackle.giveCharm) { try { const nm = NNTackle.giveCharm(); if (nm) extra = ' and a rod charm'; } catch (e) {} }
      X.AU.sfx('rare'); X.toast(`📷 Snapshot Book: ${text}! A gift of 🐚 ${shells.toLocaleString()}${extra}.`, 4200); X.writeSave(true);
    }
  }

  /* ================= on-screen bits ================= */
  function buildUI() {
    if (ui) return; _white = new T.Color('#ffffff');
    ui = document.createElement('div'); ui.id = 'snk';
    ui.innerHTML = '<div id="snkPad"></div><div id="snkMask"></div><div id="snkFrame"><i></i><i></i><i></i><i></i></div>' +
      '<div id="snkTop"><div class="pill" id="snkWhere">🤿 Coral Cove</div><div class="pill" id="snkCount"></div></div>' +
      '<div id="snkSide"><button class="btn p" id="snkOut">🏖️ Back to shore</button><button class="btn" id="snkBook">📖 Snapshot Book</button></div>' +
      '<div id="snkTip"></div><div id="snkJoy"><div></div></div>' +
      '<button id="snkShot" aria-label="Take a photo"><span>📷</span></button>' +
      '<div id="snkFlash"></div><div id="snkCard"><canvas id="snkPic" width="480" height="360"></canvas><em id="snkBadge"></em><b id="snkName"></b><span id="snkStars"></span><small id="snkSay"></small></div>';
    document.body.appendChild(ui);
    for (const k of ['Pad', 'Frame', 'Count', 'Out', 'Book', 'Tip', 'Joy', 'Shot', 'Flash', 'Card', 'Pic', 'Badge', 'Name', 'Stars', 'Say']) el[k.toLowerCase()] = $('snk' + k);
    el.out.onclick = () => { X.AU.sfx('ui'); leave(); };
    el.book.onclick = () => { X.AU.sfx('ui'); X.openMenu('snaps'); };
    el.shot.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); snap(); });
    el.card.addEventListener('pointerdown', () => { cardT = 0; el.card.classList.remove('on'); });
    const pad = el.pad;
    pad.addEventListener('pointerdown', e => {
      X.AU.unlock && X.AU.unlock(); if (!active) return;
      if (e.pointerType !== 'mouse' && e.clientX < innerWidth * .45 && stick.id === null) { stick.id = e.pointerId; stick.x = e.clientX; stick.y = e.clientY; stick.dx = stick.dy = 0; el.joy.style.left = e.clientX + 'px'; el.joy.style.top = e.clientY + 'px'; el.joy.classList.add('on'); el.joy.firstChild.style.transform = ''; }
      else if (look.id === null) { look.id = e.pointerId; look.x = e.clientX; look.y = e.clientY; }
      try { pad.setPointerCapture(e.pointerId); } catch (_) {}
    });
    pad.addEventListener('pointermove', e => {
      if (e.pointerId === stick.id) { let dx = e.clientX - stick.x, dy = e.clientY - stick.y; const d = Math.hypot(dx, dy), m = 56; if (d > m) { dx *= m / d; dy *= m / d; }
        const q = Math.min(d, m), k = q < 8 ? 0 : (q - 8) / (m - 8) / (q || 1); stick.dx = dx * k; stick.dy = dy * k; el.joy.firstChild.style.transform = `translate(${dx}px,${dy}px)`; }
      else if (e.pointerId === look.id) { if (e.pointerType === 'mouse' && e.buttons === 0) { look.id = null; return; } const k = e.pointerType === 'mouse' ? .0042 : .0058; P.yaw -= (e.clientX - look.x) * k; P.pitch = clamp(P.pitch - (e.clientY - look.y) * k * .8, -1.1, 1.0); look.x = e.clientX; look.y = e.clientY; }
    });
    const end = e => { if (e.pointerId === stick.id) { stick.id = null; stick.dx = stick.dy = 0; el.joy.classList.remove('on'); } if (e.pointerId === look.id) look.id = null; };
    pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);
    // keys: capture phase, so we see what was open before the game's own handler closes it
    addEventListener('keydown', e => {
      if (!active) return; keys[e.code] = true; if (e.repeat) return;
      if (uiBusy()) return;
      if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); snap(); }
      else if (e.code === 'Escape') { e.stopPropagation(); leave(); }
      else if (e.code === 'KeyB') X.openMenu('snaps');
    }, true);
    addEventListener('keyup', e => { keys[e.code] = false; }, true);
    addEventListener('blur', () => { for (const k in keys) keys[k] = false; stick.id = null; stick.dx = stick.dy = 0; look.id = null; });
  }
  const uiBusy = () => busyT || $('panel').classList.contains('on') || $('dialog').classList.contains('on');
  function hud() { if (el.count) { const k = kinds(); el.count.textContent = `📷 ${k} kind${k === 1 ? '' : 's'}`; } }
  function veil() {
    if (fade) return fade; fade = document.createElement('div'); fade.id = 'snkVeil'; document.body.appendChild(fade); return fade;
  }

  /* ================= in and out ================= */
  function ask() {
    const c = X.clock(), ok = canGo(c);
    if (!ok.ok) { const n = nextOpen(c); X.say('Coral Cove', ok.why + '\n' + n.charAt(0).toUpperCase() + n.slice(1) + '.', [{ t: 'OK', p: true }]); return; }
    X.say('Coral Cove', kinds() ? 'The water is clear and calm. Slip on the mask and take your camera down to the reef?' : 'A mask, flippers and a little waterproof camera. The reef is just off the beach. Fancy a swim to photograph the fish? You can come back up whenever you like.',
      [{ t: 'Go snorkelling', p: true, go: enter }, { t: 'Not now' }]);
  }
  function hookStatus() {
    const O = window.ONLINE; if (!O || !O.setStatus || setNow) return; const orig = O.setStatus.bind(O);
    O.setStatus = s => { lastStatus = s; orig(active ? STATUS : s); }; setNow = orig;
  }
  function enter() {
    if (active || busyT || G.area !== 'island' || !window.NNFishArt) return; busyT = true;
    if (G.fish) X.stopFishing(true); X.closeAll && X.closeAll();
    const v = veil(); v.textContent = '🤿 Slipping into the water…'; v.classList.add('on'); X.AU.sfx('splash');
    setTimeout(() => {
      try {
        build(); buildUI(); hookStatus();
        saved = { px: G.px, pz: G.pz, py: G.py, ry: G.ry, yaw: G.yaw, scene: G.scene };
        P.x = -14; P.z = rnd(-2, 2); P.y = 2.6; P.yaw = -Math.PI / 2; P.pitch = -.1; P.vx = P.vy = P.vz = 0; P.t = 0; shots = 0; cool = .5; cardT = 0;
        populate(); fogC.copy(fogT);
        G.scene = S; G.area = 'snorkel:' + ((G.me && G.me.id) || 'me'); G.fb = true; G.speed = 0; active = true;
        document.body.classList.add('snk'); ui.classList.add('on'); el.card.classList.remove('on'); hud();
        let seen = 0; try { seen = +localStorage.getItem(HINT_KEY) || 0; } catch (e) {}
        el.tip.textContent = X.TOUCH ? 'Left thumb swims, right thumb looks around. A light push swims gently, so shy fish stay.' : 'WASD to swim, drag to look, Space for a photo. Hold Shift to swim gently, so shy fish stay.';
        el.tip.classList.toggle('on', seen < 3); try { localStorage.setItem(HINT_KEY, String(seen + 1)); } catch (e) {}
        setTimeout(() => el.tip.classList.remove('on'), 9000);
        if (setNow) setNow(STATUS);
        updateMe(0, X.clock());
      } catch (e) { if (window.NNSafe) NNSafe.oops(e, 'snorkel'); restore(); }
      setTimeout(() => { v.classList.remove('on'); busyT = false; X.AU.sfx('plop'); }, 500);
    }, 480);
  }
  function restore() {                 // put the island game back exactly as it was
    active = false; clearLife();
    if (saved) { G.scene = saved.scene || X.island; G.px = saved.px; G.pz = saved.pz; G.py = saved.py; G.ry = saved.ry; G.yaw = saved.yaw; } else G.scene = X.island;
    G.area = 'island'; G.fb = false; G.snapCam = true; G.speed = 0; saved = null;
    for (const p of X.peerViews.values()) if (p.area === 'island' && p.g && p.g.parent !== X.island) X.island.add(p.g);     // family who arrived meanwhile
    document.body.classList.remove('snk'); if (ui) { ui.classList.remove('on'); el.card.classList.remove('on'); el.joy.classList.remove('on'); }
    for (const k in keys) keys[k] = false; stick.id = null; stick.dx = stick.dy = 0; look.id = null;
    if (setNow) setNow(lastStatus || 'Nibble Nook · wandering the island');
  }
  function leave() {
    if (!active || busyT) return; busyT = true;
    const v = veil(); v.textContent = '🏖️ Swimming back to shore…'; v.classList.add('on'); X.AU.sfx('splash');
    setTimeout(() => {
      const n = shots; restore(); X.writeSave();
      setTimeout(() => { v.classList.remove('on'); busyT = false; X.toast(n ? `🏖️ Back on the warm sand with ${n} new photo${n === 1 ? '' : 's'}. The Snapshot Book is in the menu.` : '🏖️ Back on the warm sand.', 3400); X.emit('snorkel', 'out'); }, 450);
    }, 480);
  }

  /* ================= the Snapshot Book ================= */
  function cellHTML(f, isFind) {
    const j = snaps()[f.id], pic = isFind ? X.findTag(f.id, 64) : X.portraitTag(f.id, 96, !!(j && j.g));
    return `<div class="cell snkc ${j ? 'rar' + f.rarity : 'unk'}${isFind ? ' fnd' : ''}">${pic}${j ? `${X.esc(f.name)}<span class="stars">${'★'.repeat(clamp(j.s | 0, 1, 3))}<i>${'★'.repeat(3 - clamp(j.s | 0, 1, 3))}</i></span><small>×${j.n | 0}${j.g ? ' · golden ✨' : ''}</small>` : '???'}</div>`;
  }
  function bookHTML() {
    const bk = snaps(), k = kinds(), t3 = threes(), m = X.save.snapM | 0;
    const reef = X.FISH.filter(f => f.water === 'reef'), vis = X.FISH.filter(f => f.water !== 'reef' && bk[f.id]), beds = bedList();
    const got = l => l.filter(f => bk[f.id]).length;
    const goals = MILES.map(([bit, nk, n3, shells, , text]) => `<span class="tag2${m & bit ? ' done' : ''}">${m & bit ? '✓ ' : ''}${X.esc(text)}${m & bit ? '' : ` · ${nk ? Math.min(k, nk) + '/' + nk : Math.min(t3, n3) + '/' + n3}`}</span>`).join('');
    const first = Object.values(bk).reduce((a, j) => j && j.t && j.t < a ? j.t : a, Infinity);
    return `<p><b>📷 ${k}</b> kind${k === 1 ? '' : 's'} photographed · <b>${t3}</b> with three stars${isFinite(first) ? ` · first photo ${new Date(first).toLocaleDateString()}` : ''}</p>` +
      (unlocked() ? '' : '<p class="dim">Catch three fish first; then look for the mask and flippers on the beach at Coral Cove.</p>') +
      `<div class="snkGoals">${goals}</div>` +
      `<div class="sec">Coral Cove · ${got(reef)}/${reef.length}</div><div class="grid">${reef.map(f => cellHTML(f)).join('')}</div>` +
      `<div class="sec">Visitors from the open sea · ${vis.length}</div>${vis.length ? `<div class="grid">${vis.map(f => cellHTML(f)).join('')}</div>` : ''}<p class="small dim">Fish from the sea and the pier pass over the reef now and then, and sometimes something big glides by in the blue.</p>` +
      `<div class="sec">On the sea bed · ${got(beds)}/${beds.length}</div><div class="grid">${beds.map(f => cellHTML(f, true)).join('')}</div>` +
      '<p class="small dim">Snorkel from the beach at Coral Cove by daylight, spring to autumn, when there is no storm. For three stars, get close, keep the fish in the middle of the frame, and wait for it to swim side-on. Different fish come out at different times and in different weather, just as they do for fishing.</p>';
  }

  /* ================= saves ================= */
  function merge2(out, a, b) {
    const A = a && a.snaps, B = b && b.snaps;
    if (A || B) { const o = {}; for (const src of [A || {}, B || {}]) for (const id of Object.keys(src)) { const j = src[id]; if (!j || typeof j !== 'object') continue; const m = o[id], s = clamp(j.s | 0, 1, 3), n = Math.max(1, j.n | 0), t = +j.t || 0;
        if (!m) { o[id] = { s, n, t }; if (j.g) o[id].g = 1; } else { m.s = Math.max(m.s, s); m.n = Math.max(m.n, n); m.t = m.t && t ? Math.min(m.t, t) : m.t || t; if (j.g) m.g = 1; } }
      out.snaps = o; }
    const sm = ((a && a.snapM) | 0) | ((b && b.snapM) | 0); if (sm) out.snapM = sm;
  }

  window.NNSnorkel = {
    merge: merge2, active: () => active, canGo: c => canGo(c), kinds: () => (X ? kinds() : 0), enter: () => enter(), leave: () => leave(),
    dbg: () => ({ P, fish, crit, heads, subject: () => { const s = subject(true); return s ? { id: s.o.id, score: +s.score.toFixed(2), s1: +s.s1.toFixed(2), s2: +s.s2.toFixed(2), s3: +s.s3.toFixed(2), frac: +s.frac.toFixed(3), d: +s.d.toFixed(2) } : null; }, snap, S: S, eye }),
    init(x) {
      X = x; G = X.G; T = window.THREE; if (!T || !X.Wd || !X.Wd.SPOTS || !X.island) return;
      spot = findSpot();
      if (spot) { rack = new T.Group(); const rk = buildRack(); rk.position.set(spot.x, spot.y, spot.z); rk.rotation.y = Math.atan2(spot.sx, spot.sz) - Math.PI; rack.add(rk); rack.visible = false; X.island.add(rack);
        /* a towel laid on the sand, following the slope of the beach */
        let tx = spot.x - spot.sx * 1.5 - spot.sz * 1.5, tz = spot.z - spot.sz * 1.5 + spot.sx * 1.5; if (!spot.ok(tx, tz)) { tx = spot.x - spot.sx * 1.5 + spot.sz * 1.5; tz = spot.z - spot.sz * 1.5 - spot.sx * 1.5; }   /* a step inland and to one side, whichever side is dry */
        const H = X.Wd.H, tw = new T.Mesh(new T.PlaneGeometry(1.1, 1.8), new T.MeshLambertMaterial({ map: stripes('#5ab6c8', '#fff6e4', 7, true) }));
        const nrm = new T.Vector3(H(tx - .4, tz) - H(tx + .4, tz), .8, H(tx, tz - .4) - H(tx, tz + .4)).normalize(); tw.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), nrm); tw.rotateZ(.5); tw.position.set(tx, H(tx, tz) + .05, tz); tw.receiveShadow = true; rack.add(tw); }
      if (X.needKind) X.needKind('snorkel', { ok: () => canGo().ok, text: () => { const c = X.clock(); return 'daylight between spring and autumn, in calm weather' + (canGo(c).ok ? '' : ' (' + nextOpen(c) + ')'); } });
      X.hooks.interact.push(() => {
        if (!spot || active || busyT || G.area !== 'island' || G.fish || G.aim || !unlocked()) return null;
        return Math.hypot(G.px - spot.x, G.pz - spot.z) < NEAR ? { label: 'Snorkel', go: ask } : null;
      });
      X.hooks.update.push((dt, c) => {
        if (rack) rack.visible = unlocked();
        if (!active) return;
        if (G.scene !== S) { restore(); return; }      // something else took the picture over: step out cleanly
        G.fb = true; G.speed = 0; if (saved) { G.px = saved.px; G.pz = saved.pz; }
        if (cool > 0) cool -= dt; if (cardT > 0 && (cardT -= dt) <= 0) el.card.classList.remove('on');
        updateMe(dt, c); updateFish(dt, c);
        if ((scanT -= dt) < 0) { scanT = .14; el.frame.classList.toggle('lock', !uiBusy() && !!subject(false)); }
      });
      X.hooks.marks.push(m => { if (spot && unlocked()) m.push({ x: spot.x, z: spot.z, i: '🤿', n: 'Snorkel', s: .9 }); });
      X.menuTabs.push({ k: 'snaps', n: 'Snaps', tab: 'coll', chip: 'Snaps', order: 60, when: () => !X.meets || X.meets('menu:snaps'), render: bookHTML, click() {} });
    }
  };
})();
