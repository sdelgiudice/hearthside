'use strict';
/* ============ Zones: the Grand Zoo (expanding-zoo campaign) ============
   The second campaign style. One zoo on the "Grand Zoo" map (CC.MAPS.grand, defined here) that starts as a
   meadow by the entrance. Reaching goals opens five more lands, one after the other:
     Jungle Wing (west) → Lagoon Shore (east) → Frozen Ridge (north-west) → Volcano Corner (north-east)
     → Dino Valley (north, the far side).
   Every land's ground and plants are made up front; locked land is covered by a dark striped sheet with a
   yellow rope line and a signpost that says what opens it. Nothing can be built on locked land.

   Zones only lock land when the park is a CAMPAIGN park on the grand map (CC.zones.active()). The same map in
   freeform or sandbox is simply one big map with six lands, all open.

   Saved: park.zones = { open: ['meadow', …zone ids], at: { zoneId: day opened } }
   Medals: opened lands count as this park's medals, but on the medals leaderboard the Grand Zoo is worth the
   same as one tour map: 1 land = bronze, 3 lands = silver, all 5 = gold (CC.save.data.medals.grand, 0–3).

   CC.zones.locked(x, z) → bool      CC.zones.why(x, z) → sentence for a toast
   CC.zones.active() → bool          CC.zones.list() → [{ id, name, open, next, goals, rect }]
   CC.zones.zoneAt(x, z) → zone def or null     CC.zones.next() → the next zone def to open, or null
   CC.zones.goals() → goals object for the on-screen tracker (CC.park.goals() uses it), or null
   CC.zones.html() → progress list for the Park window      CC.zones.unlock(id) → open a land now (true if it did)
   CC.zones.lockedRect(x0, z0, x1, z1) → true if any tile in the box (inclusive) is locked */
(function () {
  const S = CC.state, N = CC.N, V = N + 1, T = CC.terrain;
  const esc = s => CC.ui.esc(s);
  const W = () => CC.world;

  /* ---------- the six lands (tile boxes, inclusive) ---------- */
  const ZONES = [
    { id: 'meadow', name: 'Entrance Meadow', the: 'the Entrance Meadow', icon: '🌼', x0: 16, x1: 47, z0: 28, z1: 63, sign: [32, 44],
      blurb: 'Gentle grass and a pond, right by the gate.', plants: ['oak', 'oak', 'bush', 'flowers', 'tallgrass'], count: 14 },
    { id: 'jungle', name: 'Jungle Wing', the: 'the Jungle Wing', icon: '🌴', x0: 0, x1: 15, z0: 28, z1: 63, sign: [14, 46],
      blurb: 'Steamy green hills with muddy hollows.', plants: ['palm', 'fern', 'bamboo', 'fern', 'bush'], count: 20,
      goals: { stars: 2, species: 3, guestsTotal: 150 }, bonus: 3000, grant: 'fence_chain' },
    { id: 'lagoon', name: 'Lagoon Shore', the: 'the Lagoon Shore', icon: '🏖', x0: 48, x1: 63, z0: 28, z1: 63, sign: [49, 54],
      blurb: 'A blue lagoon ringed with sand and palms.', plants: ['palm', 'palm', 'tallgrass', 'bush', 'rocks'], count: 14,
      goals: { stars: 2.5, species: 6, guestsTotal: 600 }, bonus: 5000, grant: 'exhibit_tank' },
    { id: 'frost', name: 'Frozen Ridge', the: 'the Frozen Ridge', icon: '❄️', x0: 0, x1: 20, z0: 0, z1: 27, sign: [17, 25],
      blurb: 'A snowy ridge with a frozen pond.', plants: ['icepine', 'icepine', 'pine', 'boulder', 'rocks'], count: 16,
      goals: { stars: 3, species: 9, guestsTotal: 1500, money: 20000 }, bonus: 8000, grant: 'enrich_shelters' },
    { id: 'volcano', name: 'Volcano Corner', the: 'the Volcano Corner', icon: '🌋', x0: 43, x1: 63, z0: 0, z1: 27, sign: [46, 25],
      blurb: 'Ash, rock and a rumbling little volcano.', plants: ['deadtree', 'rocks', 'boulder', 'crystal', 'deadtree'], count: 14,
      goals: { stars: 3.5, species: 12, guestsTotal: 3000, creatures: 3 }, bonus: 10000, grant: 'paleo' },
    { id: 'dino', name: 'Dino Valley', the: 'Dino Valley', icon: '🦕', x0: 21, x1: 42, z0: 0, z1: 27, sign: [32, 25],
      blurb: 'A wide, wild valley made for dinosaurs.', plants: ['fern', 'palm', 'tallgrass', 'boulder', 'acacia'], count: 16,
      goals: { stars: 4, species: 15, guestsTotal: 6000, money: 50000 }, bonus: 15000, grant: 'fence_electric', fossils: 2 },
  ];
  const ZD = {}; ZONES.forEach((z, i) => { z.i = i; ZD[z.id] = z; });
  const ORDER = ZONES.slice(1).map(z => z.id);            // the order lands open in
  const zoneOf = new Uint8Array(N * N);                    // zone index per tile
  for (const z of ZONES) for (let zz = z.z0; zz <= z.z1; zz++) for (let xx = z.x0; xx <= z.x1; xx++) zoneOf[zz * N + xx] = z.i;
  const lockMask = new Uint8Array(N * N);                  // 1 = locked right now
  let on = false, bypass = false;

  const isGrand = p => !!p && p.map === 'grand' && p.mode === 'campaign';
  const st = () => S.park && S.park.zones;
  const isOpen = id => { const d = st(); return !on || !d || d.open.includes(id); };
  const nextZone = () => { if (!on) return null; for (const id of ORDER) if (!isOpen(id)) return ZD[id]; return null; };
  const openedCount = () => { const d = st(); return d ? d.open.filter(id => id !== 'meadow' && ZD[id]).length : 0; };
  const medalTier = n => n >= ORDER.length ? 3 : n >= 3 ? 2 : n >= 1 ? 1 : 0;
  function remask() {
    lockMask.fill(0); if (!on) return;
    for (let i = 0; i < N * N; i++) if (!isOpen(ZONES[zoneOf[i]].id)) lockMask[i] = 1;
  }
  const tileLocked = (x, z) => on && !bypass && x >= 0 && z >= 0 && x < N && z < N && lockMask[z * N + x] === 1;

  /* ---------- goal text ---------- */
  const label = (k, need) => { try { return CC.park.goalLabel(k, need); } catch (e) { return k + ' ' + need; } };
  const SHORT = {
    stars: v => `${v} stars`, species: v => `${v} species`, guestsTotal: v => `${v.toLocaleString()} visitors`,
    money: v => `${CC.fmtMoney(v)} saved`, creatures: v => `${v} creatures`, dinos: v => `${v} dinosaurs`, animals: v => `${v} animals`,
  };
  const shortGoals = z => Object.keys(z.goals || {}).map(k => (SHORT[k] || (v => k + ' ' + v))(z.goals[k]));
  const items = z => Object.keys(z.goals || {}).map(k => { try { return CC.park.goalItem(k, z.goals[k]); } catch (e) { return { key: k, label: label(k, z.goals[k]), cur: 0, need: z.goals[k], done: false, text: '' }; } });
  const rewardText = z => {
    const out = []; if (z.bonus) out.push(CC.fmtMoney(z.bonus));
    const r = z.grant && CC.research && CC.research.def && CC.research.def(z.grant); if (r) out.push(r.name);
    if (z.fossils) out.push(`${z.fossils} fossils`);
    return out.join(', ');
  };

  /* ================= Public API ================= */
  const zones = CC.zones = {
    ZONES, ORDER,
    active: () => on,
    locked: (x, z) => tileLocked(Math.floor(x), Math.floor(z)),
    lockedRect(x0, z0, x1, z1) {
      if (!on) return false;
      for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) if (tileLocked(x, z)) return true;
      return false;
    },
    zoneAt: (x, z) => { x = Math.floor(x); z = Math.floor(z); return x >= 0 && z >= 0 && x < N && z < N ? ZONES[zoneOf[z * N + x]] : null; },
    why(x, z) {
      const zn = zones.zoneAt(x, z), nx = nextZone();
      if (!zn || !zones.locked(x, z)) return '';
      if (nx && zn === nx) return `${cap(zn.the)} isn't yours yet. To open it, reach: ${shortGoals(zn).join(', ')}.`;
      return `${cap(zn.the)} opens later. Open ${nx ? nx.the : 'the land before it'} first.`;
    },
    next: () => nextZone(),
    list: () => ZONES.map(z => ({ id: z.id, name: z.name, icon: z.icon, blurb: z.blurb, open: isOpen(z.id), next: nextZone() === z, goals: z.goals || null, rect: { x0: z.x0, z0: z.z0, x1: z.x1, z1: z.z1 } })),
    goals() {
      const z = nextZone(); if (!z) return null;
      return { title: 'Open ' + z.the, tier: '', done: false, zone: z.id, map: 'Grand Zoo', items: items(z) };
    },
    html() {
      if (!on) return '';
      const d = st(), nx = nextZone(), n = openedCount();
      let h = `<div class="pk-h">Lands of your Grand Zoo</div><p class="dim small">${n} of ${ORDER.length} new lands opened${n ? ' · ' + ['', '🥉 bronze', '🥈 silver', '🥇 gold'][medalTier(n)] : ''}. One land earns bronze, three silver, all five gold.</p>`;
      for (const z of ZONES) {
        const open = isOpen(z.id);
        h += `<div class="pk-goal${open ? ' won' : ''}"><b>${open ? '✔' : '🔒'} ${z.icon} ${esc(z.name)}${open ? (z.goals ? ` · opened${d && d.at && d.at[z.id] ? ' on day ' + d.at[z.id] : ''}` : ' · your first land') : z === nx ? ' · next' : ''}</b>`;
        if (!open && z === nx) h += items(z).map(it => `<div><span>${it.done ? '✔' : '•'} ${esc(it.label)}</span><span class="${it.done ? 'pos' : ''}">${esc(it.text)}</span></div>`).join('') + `<div><span class="dim">Reward: ${esc(rewardText(z))}</span><span></span></div>`;
        else if (!open) h += `<div><span class="dim">${esc(z.blurb)} Needs ${esc(shortGoals(z).join(', '))}.</span><span></span></div>`;
        h += '</div>';
      }
      return h;
    },
    unlock: id => unlock(id),
  };
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

  /* ================= The Grand Zoo map ================= */
  const edge = (z, x, zc) => Math.min(x - z.x0, z.x1 + 1 - x, zc - z.z0, z.z1 + 1 - zc);
  const POND = { x: 23, z: 39, r: 3 }, LAGOON = { x: 56, z: 44, r: 5.5 }, ICE = { x: 8, z: 21, r: 2.8 }, HOLE = { x: 32, z: 11, r: 3.5 }, CONE = { x: 54, z: 12 };
  function genGrand(seed) {
    const G = CC.park && CC.park.mapgen;
    if (!G || !G.shape) { T.generate(seed); return; }
    const B = CC.BASE, Ty = CC.T, hyp = Math.hypot;
    const jn = (c, x, z) => c.n[0](x / 6, z / 6) * .6 + c.n[1](x / 3.5, z / 3.5) * .4;
    G.shape(seed, (x, z, c) => {
      const zn = ZONES[zoneOf[Math.min(z, N - 1) * N + Math.min(x, N - 1)]];
      const ef = CC.clamp(edge(zn, x, z) / 3, 0, 1);       // every land meets its neighbours at ground level
      switch (zn.id) {
        case 'meadow': {
          const d = hyp(x - POND.x, z - POND.z); if (d < POND.r) return d < POND.r - 1.3 ? 0 : 1;
          return B + Math.max(0, c.n[0](x / 10, z / 10) - .64) * 9 * ef * CC.clamp((d - POND.r) / 3, 0, 1);
        }
        case 'jungle': {
          const l = B + (jn(c, x, z) - .42) * 13 * ef;
          if (l >= B) return l;
          return l < B - 2.3 ? Math.max(0, l + 1.8) : B;      // most hollows stay dry mud; the deepest hold pools
        }
        case 'lagoon': {
          const d = hyp(x - LAGOON.x, z - LAGOON.z); if (d < LAGOON.r) return d < LAGOON.r - 1.5 ? 0 : 1;
          return B + Math.max(0, c.n[0](x / 7, z / 7) - .6) * 6 * ef * CC.clamp((d - LAGOON.r) / 3, 0, 1);
        }
        case 'frost': {
          const d = hyp(x - ICE.x, z - ICE.z); if (d < ICE.r) return d < ICE.r - 1.3 ? 0 : 1;
          const ridge = CC.clamp((18 - hyp(x - 9, z - 9)) / 18, 0, 1) * CC.clamp((Math.min(x, z) - 1) / 8, 0, 1);   // the peak sits back from the map edge, so no cliff wall
          return B + (ridge * 9 + Math.max(0, c.n[0](x / 8, z / 8) - .4) * 4 * CC.clamp((Math.min(x, z) - 1) / 6, 0, 1)) * ef * CC.clamp((d - ICE.r) / 2.5, 0, 1);
        }
        case 'volcano': {
          const d = hyp(x - CONE.x, z - CONE.z);
          let l = Math.max(0, 9 - d * 1.1); if (d < 2.2) l -= (2.2 - d) * 2;
          return B + (l + Math.max(0, c.n[0](x / 6, z / 6) - .55) * 3) * ef;
        }
        default: {   // dino valley: low in the middle with a watering hole, rising at the sides
          const d = hyp(x - HOLE.x, z - HOLE.z); if (d < HOLE.r) return d < HOLE.r - 1.4 ? 0 : 1;
          const side = Math.max(0, Math.abs(x - 32) / 11 - .45);
          return B + (side * 9 + Math.max(0, c.n[0](x / 7, z / 7) - .58) * 5) * ef * CC.clamp((d - HOLE.r) / 3, 0, 1);
        }
      }
    }, (x, z, c) => {
      const zn = ZONES[zoneOf[z * N + x]], cx = x + .5, cz = z + .5;
      switch (zn.id) {
        case 'meadow':
          if (hyp(cx - POND.x, cz - POND.z) < POND.r + 1.4) return Ty.sand;
          return c.n[3](x / 2.5, z / 2.5) > .86 ? Ty.dirt : Ty.grass;
        case 'jungle':
          if (jn(c, cx, cz) < .45) return Ty.mud;
          return c.n[2](x / 3, z / 3) > .8 ? Ty.dirt : Ty.grass;
        case 'lagoon':
          if (hyp(cx - LAGOON.x, cz - LAGOON.z) < LAGOON.r + 2.4 || c.n[2](x / 5, z / 5) > .66) return Ty.sand;
          return Ty.grass;
        case 'frost': {
          const lvl = (T.H(x, z) + T.H(x + 1, z + 1)) / 2, k = c.n[2](x / 5, z / 5);
          if (hyp(cx - ICE.x, cz - ICE.z) < ICE.r + 1.2) return Ty.dirt;
          if (c.n[3](x / 3, z / 3) > .78) return Ty.rock;
          return lvl >= B + 2 || k > .3 ? Ty.snow : Ty.grass;
        }
        case 'volcano': {
          const d = hyp(cx - CONE.x, cz - CONE.z);
          if (d < 10) return c.n[1](x / 3, z / 3) > .6 ? Ty.rock : Ty.ash;
          return c.n[2](x / 5, z / 5) > .45 ? Ty.ash : Ty.dirt;
        }
        default:
          if (hyp(cx - HOLE.x, cz - HOLE.z) < HOLE.r + 1.6) return Ty.sand;
          if (c.n[3](x / 2.5, z / 2.5) > .8) return Ty.dirt;
          return c.n[2](x / 6, z / 6) > .5 ? Ty.savanna : Ty.grass;
      }
    });
  }
  /* Starting plants for every land (also the locked ones, so you can see what's waiting). */
  function decorateGrand(seed) {
    const w = W(), G = CC.park && CC.park.mapgen; if (!w || !w.DEFS || !w.addObject) return;
    const r = CC.rng(seed ^ 0x6a2d);
    bypass = true;
    try {
      for (const zn of ZONES) {
        let placed = 0;
        for (let i = 0; i < zn.count * 14 && placed < zn.count; i++) {
          const x = zn.x0 + 1 + (r() * (zn.x1 - zn.x0 - 1) | 0), z = zn.z0 + 1 + (r() * (zn.z1 - zn.z0 - 1) | 0);
          const id = zn.plants[r() * zn.plants.length | 0], def = w.DEFS[id];
          if (!def || x < 2 || z < 2 || x > N - 3 || z > N - 3) continue;
          if (G && G.entDist && G.entDist(x, z) < 3) continue;
          if (Math.abs(x - zn.sign[0]) < 2 && Math.abs(z - zn.sign[1]) < 2) continue;
          if (T.flooded(x, z) || T.steep(x, z) || (w.path && w.path(x, z))) continue;
          if (w.placeProblem && w.placeProblem(def, x, z, 0)) continue;
          if (w.addObject(id, x, z, 0)) placed++;
        }
      }
    } finally { bypass = false; }
  }
  const newMode = () => { try { return CC.park.mapgen.newParkMode(); } catch (e) { return ''; } };
  const grandMap = {
    id: 'grand', name: 'Grand Zoo', campaign: true, zones: true, startMoney: 45000, research: [], music: 'meadow',
    generate: genGrand, decorate: decorateGrand, unlocked: () => true, lockText: '',
  };
  Object.defineProperty(grandMap, 'blurb', { enumerable: true, configurable: true, get: () => newMode() === 'campaign' || !newMode()
    ? 'One zoo that grows · Start in a meadow and reach goals to open 5 new lands: jungle, lagoon, ice, volcano and dino valley.'
    : 'One big map with six lands: meadow, jungle, lagoon, ice, volcano and dino valley.' });
  CC.MAPS = CC.MAPS || {};
  CC.MAPS.grand = grandMap;

  /* ================= Locked-land look: striped sheet, rope line, signposts ================= */
  let group = null, sheetMat = null, lineMat = null, postMat = null, postGeo = null;
  const signs = [];   // { zone, sprite, tex, root }
  function mats() {
    if (sheetMat) return;
    const cv = document.createElement('canvas'); cv.width = cv.height = 32; const g = cv.getContext('2d');
    g.fillStyle = '#262c3a'; g.fillRect(0, 0, 32, 32);
    g.strokeStyle = '#4a5368'; g.lineWidth = 5;
    for (let i = -32; i < 64; i += 16) { g.beginPath(); g.moveTo(i, 32); g.lineTo(i + 32, 0); g.stroke(); }
    const tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.NearestFilter; tex.colorSpace = THREE.SRGBColorSpace;
    sheetMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: .62, depthWrite: false });
    lineMat = new THREE.LineBasicMaterial({ color: 0xffd23a });
    postMat = new THREE.MeshLambertMaterial({ color: 0x7a5230 });
    postGeo = new THREE.CylinderGeometry(.13, .16, 2.6, 6);
  }
  const lift = (x, z) => Math.max(T.H(x, z) * CC.STEP, CC.WATER_Y) + .08;
  function sheet(zn) {
    const w = zn.x1 - zn.x0 + 1, d = zn.z1 - zn.z0 + 1, vw = w + 1;
    const pos = new Float32Array(vw * (d + 1) * 3), uv = new Float32Array(vw * (d + 1) * 2), idx = new Uint16Array(w * d * 6);
    for (let j = 0; j <= d; j++) for (let i = 0; i <= w; i++) {
      const k = j * vw + i, x = zn.x0 + i, z = zn.z0 + j;
      pos[k * 3] = x; pos[k * 3 + 1] = lift(x, z); pos[k * 3 + 2] = z; uv[k * 2] = x / 2; uv[k * 2 + 1] = z / 2;
    }
    let q = 0;
    for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) {
      const a = j * vw + i, b = a + 1, c = a + vw + 1, e = a + vw;                 // a b / e c, like the terrain mesh
      if (Math.abs(pos[a * 3 + 1] - pos[c * 3 + 1]) <= Math.abs(pos[b * 3 + 1] - pos[e * 3 + 1])) { idx[q++] = a; idx[q++] = e; idx[q++] = c; idx[q++] = a; idx[q++] = c; idx[q++] = b; }
      else { idx[q++] = a; idx[q++] = e; idx[q++] = b; idx[q++] = b; idx[q++] = e; idx[q++] = c; }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
    const m = new THREE.Mesh(geo, sheetMat); m.renderOrder = 3;
    return m;
  }
  /* A yellow rope line along every edge between locked and open land. */
  function ropes() {
    const pts = [], y = (x, z) => lift(x, z) + .3;
    const lk = (x, z) => x >= 0 && z >= 0 && x < N && z < N && lockMask[z * N + x] === 1;
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      if (!lk(x, z)) continue;
      if (x > 0 && !lk(x - 1, z)) pts.push(x, y(x, z), z, x, y(x, z + 1), z + 1);
      if (x < N - 1 && !lk(x + 1, z)) pts.push(x + 1, y(x + 1, z), z, x + 1, y(x + 1, z + 1), z + 1);
      if (z > 0 && !lk(x, z - 1)) pts.push(x, y(x, z), z, x + 1, y(x + 1, z), z);
      if (z < N - 1 && !lk(x, z + 1)) pts.push(x, y(x, z + 1), z + 1, x + 1, y(x + 1, z + 1), z + 1);
    }
    if (!pts.length) return null;
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
    return new THREE.LineSegments(geo, lineMat);
  }
  function signTexture(zn, isNext, nx) {
    const cv = document.createElement('canvas'); cv.width = 320; cv.height = 200; const g = cv.getContext('2d');
    g.fillStyle = '#3a2a14'; g.fillRect(0, 0, 320, 200);
    g.fillStyle = isNext ? '#fff0b8' : '#efe6d0'; g.fillRect(8, 8, 304, 184);
    g.fillStyle = '#3a2a14'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '800 30px Nunito, Arial, sans-serif'; g.fillText('🔒 ' + zn.name, 160, 38, 290);
    g.fillRect(30, 62, 260, 3);
    g.font = '800 22px Nunito, Arial, sans-serif';
    const lines = isNext ? ['To open, reach:'].concat(shortGoals(zn)) : ['Opens after', nx ? nx.name : 'the land before'];
    const step = Math.min(30, 118 / lines.length);
    lines.forEach((t, i) => { g.fillStyle = i === 0 ? '#7a5a2a' : '#3a2a14'; g.fillText(t, 160, 84 + i * step, 290); });
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
  function clearLook() {
    const w = W();
    for (const s of signs) { if (w && w.removeSelectable) w.removeSelectable(s.root); s.tex.dispose(); s.sprite.material.dispose(); }
    signs.length = 0;
    if (group) {
      if (CC.scene) CC.scene.remove(group);
      group.traverse(o => { if (o.geometry && o.geometry !== postGeo) o.geometry.dispose(); });
      group = null;
    }
  }
  function buildLook() {
    clearLook();
    if (!on || !CC.scene || !window.THREE) return;
    const nx = nextZone(); if (!nx) return;
    mats();
    group = new THREE.Group(); group.name = 'zones';
    const w = W();
    for (const zn of ZONES) {
      if (isOpen(zn.id)) continue;
      group.add(sheet(zn));
      const [sx, sz] = zn.sign, gy = Math.max(T.heightAt(sx + .5, sz + .5), CC.WATER_Y);
      const root = new THREE.Group(); root.position.set(sx + .5, gy, sz + .5);
      const post = new THREE.Mesh(postGeo, postMat); post.position.y = 1.3; root.add(post);
      const tex = signTexture(zn, zn === nx, nx);
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false }));
      sprite.scale.set(zn === nx ? 7.2 : 5.6, zn === nx ? 4.5 : 3.5, 1); sprite.position.y = zn === nx ? 4.6 : 4.1; sprite.renderOrder = 4; root.add(sprite);
      group.add(root); signs.push({ zone: zn, sprite, tex, root });
      if (w && w.addSelectable) try { w.addSelectable(root, 'zone', zn); } catch (e) {}
    }
    const rope = ropes(); if (rope) { rope.renderOrder = 4; group.add(rope); }
    CC.scene.add(group);
  }

  /* Tap a signpost: what this land is and what opens it. */
  CC.inspectors = CC.inspectors || {};
  CC.inspectors.zone = zn => {
    if (!zn || !on || isOpen(zn.id)) return null;
    const nx = nextZone(), isNext = zn === nx;
    return {
      title: `${zn.icon} ${zn.name}`, sub: isNext ? 'Your next land' : 'Locked land',
      html: `<p>${esc(zn.blurb)}</p>` + (isNext
        ? '<p><b>Reach these goals and it opens by itself:</b></p>' + items(zn).map(it => CC.ui.bar(it.label + ' (' + it.text + ')', it.need ? it.cur / it.need : 0)).join('') + `<p class="dim small">Reward: ${esc(rewardText(zn))}.</p>`
        : `<p class="dim">Opens after ${esc(nx ? nx.the : 'the land before it')}. It will need: ${esc(shortGoals(zn).join(', '))}.</p>`) +
        '<p class="dim small">You can\'t build on locked land yet.</p>',
      actions: [{ label: 'All lands', fn: () => { try { CC.park.openPark(); } catch (e) {} } }],
    };
  };

  /* ================= Opening a land ================= */
  function unlock(id) {
    const p = S.park, d = st(), zn = ZD[id];
    if (!on || !p || !d || !zn || !zn.goals || d.open.includes(id)) return false;
    d.open.push(id); d.at = d.at || {}; d.at[id] = p.day;
    remask(); buildLook();
    const n = openedCount(), tier = medalTier(n), was = medalTier(n - 1), cx = (zn.x0 + zn.x1 + 1) / 2, cz = (zn.z0 + zn.z1 + 1) / 2;
    const got = [];
    if (zn.bonus) { try { CC.econ.earn(zn.bonus, 'other'); got.push(CC.fmtMoney(zn.bonus)); } catch (e) {} }
    if (zn.grant && CC.research && CC.research.grant) { try { if (CC.research.grant(zn.grant)) got.push(CC.research.def(zn.grant).name + ' (research, free)'); } catch (e) {} }
    if (zn.fossils && CC.animals && CC.animals.grantFossil) { try { CC.animals.grantFossil(zn.fossils); got.push(`${zn.fossils} fossils for your lab`); } catch (e) {} }
    CC.news(`${cap(zn.the)} is open! You have new land to build on.${got.length ? ' You got: ' + got.join(', ') + '.' : ''}`, 'good', { x: cx, z: cz });
    CC.sfx('fanfare');
    if (CC.fx && CC.fx.banner) CC.fx.banner(`${zn.name} is open!`, n >= ORDER.length ? 'Your Grand Zoo is complete!' : 'New land to build on', 'gold');
    if (CC.park && CC.park.addFame) try { CC.park.addFame(3); } catch (e) {}
    CC.hub.feed('level', n >= ORDER.length ? 'opened every land in their Grand Zoo!' : `opened ${zn.the} in their Grand Zoo!`);
    if (CC.park && CC.park.setMedal) try { CC.park.setMedal('grand', tier); } catch (e) {}
    if (tier > was) CC.news(`Your Grand Zoo earned a ${['', 'bronze', 'silver', 'gold'][tier]} medal!`, 'good');
    try { CC.park.goalsChanged(); CC.park.postScores(); } catch (e) {}
    try { if (CC.world && CC.world.terrainChanged) CC.world.terrainChanged(); } catch (e) {}
    if (CC.save.soon) CC.save.soon();
    const nx = nextZone();
    try {
      CC.ui.openPanel(() => ({
        title: `${zn.name} is open!`, sub: 'Grand Zoo',
        html: `<div style="font-size:48px;text-align:center;line-height:1.1">${zn.icon}</div><p>${esc(zn.blurb)} It's all yours to build on now.</p>` +
          (got.length ? `<p><b>You got:</b> ${esc(got.join(', '))}.</p>` : '') +
          (tier > was ? `<p>${['', '🥉', '🥈', '🥇'][tier]} That earns your Grand Zoo a <b>${['', 'bronze', 'silver', 'gold'][tier]} medal</b>.</p>` : '') +
          (nx ? `<p><b>Next, ${esc(nx.the)}:</b></p><ul style="margin:4px 0;padding-left:18px">${Object.keys(nx.goals).map(k => `<li>${esc(label(k, nx.goals[k]))}</li>`).join('')}</ul>`
            : '<p class="dim small">That\'s every land. The whole map is yours. Keep growing as long as you like!</p>'),
        actions: [{ label: 'Show me', primary: true, fn: () => { CC.ui.closePanel(); CC.cam.set({ tx: cx, tz: cz, dist: 34 }); } }, { label: 'Hooray!', fn: () => CC.ui.closePanel() }],
      }), 'zn-open');
    } catch (e) {}
    return true;
  }
  function check() {
    const zn = nextZone(); if (!zn || !CC.park || !CC.park.goalValue) return;
    for (const k in zn.goals) { let v = 0; try { v = CC.park.goalValue(k); } catch (e) { return; } if (!(v >= zn.goals[k])) return; }
    unlock(zn.id);
  }

  /* ================= Last line of defence: nothing gets built on locked land =================
     The tool dispatch (tools.js) already refuses strokes that start or move over locked tiles. Big brushes and
     boxes can still reach over the line, so the low-level setters ignore locked tiles too. */
  function guard(obj, name, test, result) {
    if (!obj || typeof obj[name] !== 'function' || obj[name].znGuard) return;
    const orig = obj[name];
    const f = function () { if (on && !bypass && test.apply(null, arguments)) return typeof result === 'function' ? result.apply(null, arguments) : result; return orig.apply(this, arguments); };
    f.znGuard = true; obj[name] = f;
  }
  function installGuards() {
    const w = W();
    guard(T, 'setType', (x, z) => tileLocked(x, z));
    guard(T, 'setH', (x, z) => {   // a corner is off limits when every tile around it is locked
      let any = false;
      for (let dz = -1; dz <= 0; dz++) for (let dx = -1; dx <= 0; dx++) { const xx = x + dx, zz = z + dz; if (xx < 0 || zz < 0 || xx >= N || zz >= N) continue; any = true; if (!lockMask[zz * N + xx]) return false; }
      return any;
    });
    if (!w) return;
    guard(w, 'setPath', (x, z, ty) => !!ty && tileLocked(x, z));
    guard(w, 'setFence', (d, x, z, t) => t != null && tileLocked(x, z) && (x < 1 || tileLocked(x - 1, z)) && (z < 1 || tileLocked(x, z - 1)));
    guard(w, 'placeProblem', (def, x, z, r) => {
      try { const f = w.footprintAt ? w.footprintAt(def, x, z, r) : { x0: x, z0: z, x1: x + 1, z1: z + 1 }; return zones.lockedRect(f.x0, f.z0, f.x1 - 1, f.z1 - 1); } catch (e) { return tileLocked(x, z); }
    }, (def, x, z) => zones.why(x, z) || "This land isn't yours yet.");
  }
  try { installGuards(); } catch (e) { console.error('[zones.guards]', e); }

  /* ================= System ================= */
  CC.systems.push({
    name: 'zones',
    init(p) { if (isGrand(p)) p.zones = { open: ['meadow'], at: {} }; },
    load(p) {
      on = isGrand(p);
      if (on) {
        const d = p.zones = Object.assign({ open: ['meadow'], at: {} }, p.zones);
        d.open = [...new Set(['meadow'].concat(Array.isArray(d.open) ? d.open : []))].filter(id => ZD[id]);
        d.at = d.at || {};
        try { installGuards(); } catch (e) {}
      }
      remask(); buildLook();
    },
    unload() { on = false; bypass = false; lockMask.fill(0); clearLook(); },
    hour() { if (on) check(); },
    day() { if (on && S.park && CC.park && CC.park.setMedal) { const t = medalTier(openedCount()); if (t) try { CC.park.setMedal('grand', t); } catch (e) {} } },
  });
})();
