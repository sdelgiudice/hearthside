'use strict';
/* ============ Animals: residents, needs, suitability, breeding, evolution, escapes, fossil lab ============
   Owns park.animals:
     { next, list: [{ id, sp, name, sex 'f'|'m', age (days), baby, shiny, hp, hunger, energy, happy, sick, home (enc id),
                      x, z, state ('idle'|'sleep'), escaped, born (day), bred (day of last litter; set ahead for new arrivals) }],
       encs: { encId: { food 0–1, dung: [[x, z]…] } }, eggs: [{ id, sp, x, z, days, total, shiny, src }],
       crates: [{ id, sp, x, z, left (game hours), sex, enc, shiny }], fossils: { spId: count },
       lab: { work: { sp, left, total } | null, ready: [spId…], gap (days since a find), found, focus (spId dug for) },
       flags: { escFeed, born: { spId: 1 }, spread (hardcore: the first cross-enclosure sickness was explained) },
       grants: [{ sp, why }] (free adoptions waiting to be placed; v3) }
     v4 adds only flags.noct (the "awake at night" tip was shown) and lab.dig (spare part of a digging day, 0–1), and lets
     lab.work.left and egg days hold fractions.
   hunger: 0 = full, 1 = starving. energy, hp, happy: 1 = best.

   Player feedback (v2): species cards before adopting, a live "72% right for zebras" prediction while placing,
   up to 3 fixes per species in the enclosure panel, each with a shortcut button that hands over the right tool
   (the player still places things), mood bubbles, alerts, floats and banners (CC.fx, CC.alerts, CC.undo, CC.cam.follow).

   Balance (checked with a headless simulation; tune in playtesting):
   - Suitability: ground counts for how much of the ideal mix is present (one Fill of the favourite ground ≈ 70%),
     plants and rocks are a handful (2–8 plants, 1–5 rocks by enclosure size). A sensible starter enclosure scores
     75–85%, a bare grass one about 45–55%.
   - Hunger fills over ~14 game hours; an animal goes to eat past 0.35. A full food bin (food = 1) feeds an enclosure for
     about one day whatever the head count. Keepers refill below 0.5 and the bill is sum(foodCost) × amount refilled,
     so food costs about sum(foodCost) a day.
   - Energy lasts ~17 awake hours. Sleep 20:00–6:00 (nocturnal species 6:00–19:00), ~7 hours to recover; hunger grows half as fast asleep.
     A sleeper that is properly hungry (> 0.7) gets up for a bite when there is food, so food left by day feeds the night shift.
   - Health: sick −1/40 per game hour (≈ 1.7 days untreated), starving −1/60 per game hour, recovers 1/30 when fed.
   - Sickness chance per game hour: 0.0001 base (about one case per 10 animals a season), + up to 0.005 when unhappy,
     + up to 0.004 when dirty (halved by vet_med). It spreads inside an enclosure (0.3% an hour per sick neighbour;
     hardcore 3%). Hardcore also lets it jump enclosures:
     each sick animal has 4% an hour (half with vet_med) to infect the nearest healthy animal in another enclosure within
     8 tiles, less likely the further away. Tanks are sealed: nothing spreads in or out of them.
   - Fights: hostile species sharing an enclosure clash 4% (enemies) / 6% (predator → prey) per game hour, 0.08–0.5 health a hit.
   - Escapes: when the weakest fence is below the needed strength (danger, min 1; deadly dinos need electric), each animal has
     3% per missing level per game hour to push a fence for 2 game hours (a push every 15 game minutes doing sp.strength
     damage), and it keeps working on the same weak spot, so a too-weak fence fails in about 1–3 days. Fences that are
     strong enough take 30% and are only pushed by animals that have been miserable (< 0.25) for 36 hours.
     Electric fences shock: 10% damage and the animal backs off. Broken fences let animals walk out.
   - Breeding: a happy (≥ 0.7) healthy adult pair with room (space for one more adult, group below its maximum) has a 35%
     chance a day once the mother is ready: 5 days after arriving, then 0.8 × breed.every days after each litter. So the
     first baby comes about a week in, then roughly every breed.every days. Shiny: 3% born/hatched, 1% from the market.
   - Old age: from 90% of lifespan, (age − 0.9L) / (0.25L) chance a day.
   - Fossil lab: a fossil every day or two (the first within 2 days), about 2 in 3 of the kind being dug for, so a first
     dinosaur's 3 fossils take about 8 days. Bringing it back takes 8 days (10 for deadly ones), the lab egg hatches in 8.
   Hardcore (park.hard): guests.js calls CC.animals.attackCheck(wx, wz) to see if an escaped danger ≥ 2 animal bites a guest
   (one bite per animal per 2 game hours). Everyone uses CC.animals.threats(wx, wz, r) to flee.
   Sandbox parks don't add to the Zoodex or use up "first time" feed posts.

   v3: special exhibits (sp.habitat 'tank' | 'aviary' must match enc.kind; in a tank the ground, water, plants, rocks and
   shelter needs count as met, residents swim, there is no dung and keepers feed from outside the glass, so a tank needs
   no gate), themes (a matching enc.theme adds 6% to the home score and 15% guest appeal), free adoptions (A.grant),
   weather comfort (CC.weather.comfort, a nudge of at most ±0.08 happiness), hardcore sickness between enclosures.

   v4: nocturnal species (sp.nocturnal: asleep 6:00–19:00, a lasting 💤 by day; guest appeal ×0.4 for any sleeper, ×1.3 for
   a nocturnal animal awake after dark; never a wish, a fix or an alert), paleontologists speed up the fossil lab
   (finds, bringing back and lab eggs: × 1 + 0.5 × min(2, paleontologists) × their work speed), guards may bring escaped
   animals home (guardOk on recapture jobs), underwater tunnels (enc.tunnel: appeal ×1.15), and a filter row on the
   Animals tab so 110+ species stay easy to browse. */
(function () {
  'use strict';
  const N = CC.N, S = CC.state, W = CC.world, T = CC.terrain, ui = CC.ui;
  const A = CC.animals = {};
  const esc = s => ui.esc(s);
  const rnd = Math.random;
  const pick = arr => arr[(rnd() * arr.length) | 0];
  const r2 = v => Math.round(v * 100) / 100, r1 = v => Math.round(v * 10) / 10;
  const tileOf = v => CC.clamp(Math.floor(v), 0, N - 1);
  const spOf = id => (CC.SPECIES && CC.SPECIES[id]) || null;
  const spName = id => { const s = spOf(id); return s ? s.name : 'Mystery animal'; };
  const plural = n => /(s|fish|sheep|deer)$/i.test(n) ? n : /(x|sh|ch)$/i.test(n) ? n + 'es' : n + 's';
  const art = n => /^[aeiou]/i.test(n) ? 'an' : 'a';
  const low = sp => sp.theme === 'animal' ? sp.name.toLowerCase() : sp.name;   // "a baby zebra", but "a baby Emberpup", "a baby T. rex"
  const aName = n => (/^[aeiou]/i.test(n) ? 'An ' : 'A ') + n;
  const hourNow = () => S.park ? S.park.day * 24 + S.park.hour : 0;
  const pos = a => ({ x: a.x, z: a.z });
  const EMPTY = new Map();

  /* ---------- special exhibits and themes (v3) ---------- */
  const kindOf = enc => (enc && enc.kind) || 'open';
  const KIND_A = { tank: 'an aquarium tank', aviary: 'an aviary' };
  const TYPE_THEME = { fire: 'volcano', water: 'lagoon', grass: 'garden', electric: 'storm', sky: 'storm', ice: 'glacier', rock: 'crystal', ghost: 'grove' };
  /* The exhibit theme a species loves (sp.etheme; sp.theme still means animal/creature/dino), or null.
     Creatures without one fall back to their element (the contract's type → theme list). */
  const themeOf = sp => sp.etheme || (sp.ctype && TYPE_THEME[sp.ctype]) || null;
  const isCreature = sp => sp.theme === 'creature' || (!!sp.ctype && sp.theme !== 'animal' && sp.theme !== 'dino');
  const flyer = sp => sp.habitat === 'aviary' || !!sp.flies || !!(sp.model && sp.model.plan === 'bird');
  /* Is this the wrong kind of home?  '' fine, 'needs' (the species needs a tank or aviary and this isn't one),
     'cant' (an ordinary species in a tank), 'odd' (an ordinary walker under an aviary net: allowed, a little worse). */
  function kindProblem(sp, enc) {
    const need = sp.habitat === 'tank' || sp.habitat === 'aviary' ? sp.habitat : '', kind = kindOf(enc);
    if (need) return kind === need ? '' : 'needs';
    return kind === 'tank' ? 'cant' : kind === 'aviary' && !flyer(sp) ? 'odd' : '';
  }
  const canSwim = (sp, enc) => !!sp.swim || sp.habitat === 'tank' || kindOf(enc) === 'tank';
  const usableArea = (enc, sp) => canSwim(sp, enc) ? enc.area : enc.area - enc.water;
  const exFence = kind => W.FENCES.find(f => f.exhibit === kind) || null;
  /* The water surface of a tank whose floor is dry land (a tank dug below the water line uses the normal water sheet). */
  function tankTop(enc) {
    if (typeof enc.waterY === 'number') return enc.waterY;
    const f = exFence('tank');
    return T.heightAt(enc.center.x, enc.center.z) + ((f && f.h) || 1.2) * .8;
  }
  const aviaryRoom = () => { const f = exFence('aviary'); return Math.max(.6, ((f && f.h) || 2.4) * .7); };
  /* What the weather does for a species right now: a small nudge, never a problem to fix. */
  function comfortOf(sp) {
    try { const c = CC.weather && CC.weather.comfort ? +CC.weather.comfort(sp) : 0; return isFinite(c) ? CC.clamp(c, -.08, .08) : 0; }
    catch (e) { return 0; }
  }
  function weatherNote(sp, enc) {
    if (kindOf(enc) === 'tank') return '';
    const c = comfortOf(sp); if (Math.abs(c) < .03) return '';
    const w = CC.weather, k = w.kind, t = +w.temp || 0;
    if (c > 0) return k === 'snow' ? '❄️ Enjoying the snow.' : k === 'heat' ? '☀️ Loving the heat.' : k === 'rain' || k === 'storm' ? '🌧️ Enjoying the rain.' :
      t < -.15 ? '❄️ Enjoying the cool weather.' : t > .15 ? '☀️ Enjoying the warm weather.' : '🌤️ Enjoying the weather.';
    return k === 'heat' || t > .15 ? '🥵 Finding it a bit hot today.' : k === 'snow' || t < -.15 ? '🥶 Finding it a bit chilly today.' :
      k === 'rain' || k === 'storm' ? '🌧️ Not keen on the rain today.' : '☁️ Not loving the weather today.';
  }

  /* ---------- species info with defaults (species.js may leave fields out) ---------- */
  const TOY_LOVERS = ['gorilla', 'grizzly', 'redpanda', 'tiger', 'lion', 'elephant', 'penguin', 'raptor'];
  const INFO = new WeakMap();
  function info(sp) {
    let n = INFO.get(sp); if (n) return n;
    const b = sp.breed || {}, danger = sp.danger || 0;
    const lit = Array.isArray(b.litter) ? b.litter : [1, 1], grp = Array.isArray(sp.group) ? sp.group : [1, 4];
    n = {
      size: sp.size || 1, space: sp.space || 8, group: grp, danger, fence: sp.theme === 'dino' && danger >= 3 ? 4 : Math.max(1, Math.min(4, danger)),   // wood 1, chain-link 2, stone 3, electric 4
      push: sp.strength || (danger + 1) * 6,   // fence damage per push (species.js scale: 2 tiny … 50 T. rex)
      lifespan: sp.lifespan || 300, adult: sp.adultAge || 12,
      kind: b.kind || 'live', every: b.every || 20, litter: lit, incubate: b.incubate || 8,
      appeal: sp.appeal || 5, foodCost: sp.foodCost || 10, price: sp.price || 1000,
      speed: CC.clamp(.55 + .12 * (sp.size || 1), .5, 1.4),
      toys: sp.toys != null ? !!sp.toys : isCreature(sp) || TOY_LOVERS.includes(sp.id),
      foliageWant: sp.foliageWant != null ? sp.foliageWant : .1,
      rocksWant: sp.rocksWant != null ? sp.rocksWant : .03,
    };
    INFO.set(sp, n); return n;
  }
  /* Does species sa attack sb?  0 no, 1 fights (enemies), 2 hunts (predator → prey). */
  function hostile(sa, sb) {
    if (!sa || !sb || sa.id === sb.id) return 0;
    if ((sa.predatorOf || []).some(k => k === sb.id || k === sb.theme)) return 2;
    if ((sa.enemies || []).some(k => k === sb.id || k === sb.theme || (sb.ctype && k === sb.ctype))) return 1;
    return 0;
  }
  /* Ordinary fences, weakest first (list order is not strength order; tank glass and aviary netting are not ordinary fences). */
  const plainFences = () => { const fs = W.FENCES.filter(f => !f.exhibit); return (fs.length ? fs : W.FENCES.slice()).sort((a, b) => a.strength - b.strength); };
  const fenceFor = s => { const fs = plainFences(); return fs.find(f => f.strength >= s) || fs[fs.length - 1]; };
  const fenceName = s => fenceFor(s).name.toLowerCase();
  /* Fence strength a species needs here. The right tank or aviary always holds its residents. */
  const fenceNeed = (sp, enc) => sp.habitat && kindOf(enc) === sp.habitat ? 0 : info(sp).fence;

  /* ---------- runtime state ---------- */
  let ad = null, loaded = false;
  let list = [], eggs = [], crates = [], orphans = [];
  const byId = new Map(), suitCache = new Map(), dayFlags = new Set();
  let dungMesh = null, dungBase = null, dungDirty = true;
  let callT = 4, propT = 1, lastAlarm = 0, lastSickNews = -99, sexFlip = false;
  let moodT = .5, following = null, fixActs = [], lastEscBanner = -1e9;
  let spreadNote = null;   // hardcore: { text, x, z, until (game hour) } shown in the alerts bell after sickness jumps enclosures
  const gateCache = new WeakMap();
  const alertText = new Map();   // alert key → text we last sent (so alerts are only touched when they change)

  /* ---------- effects (fx.js): floats, banners, mood bubbles ---------- */
  const floatAt = (text, x, z, kind) => { if (CC.fx && loaded) CC.fx.float(text, x, z, kind || ''); };
  const banner = (title, sub, kind) => { if (CC.fx && loaded) CC.fx.banner(title, sub, kind || 'good'); };
  const realNow = () => performance.now() / 1000;
  /* A short-lived bubble (sleepy, in love, cross). Lasting moods (sick, hungry…) are set by moodTick and win over these. */
  function flash(a, emoji, secs) {
    if (!CC.fx || !loaded || a.dead || a.bub) return;
    a.flash = realNow() + secs; CC.fx.bubble('an:' + a.id, emoji, a.getPos, secs);
  }
  function unbubble(a) { if (CC.fx && (a.bub || a.flash)) CC.fx.unbubble('an:' + a.id); a.bub = null; a.flash = 0; }

  const NAMES = ['Biscuit', 'Mango', 'Pepper', 'Noodle', 'Ziggy', 'Clover', 'Pickles', 'Rosie', 'Bruno', 'Taffy', 'Waffles', 'Kiki',
    'Gus', 'Olive', 'Maple', 'Pip', 'Daisy', 'Bongo', 'Sunny', 'Tater', 'Juniper', 'Fig', 'Scout', 'Hazel', 'Mochi', 'Rocco',
    'Peaches', 'Dash', 'Luna', 'Boomer', 'Nugget', 'Tiki', 'Marble', 'Pudding', 'Ginger', 'Ollie', 'Jasper', 'Sprout', 'Cocoa',
    'Zara', 'Mabel', 'Chomp', 'Bubbles', 'Thistle', 'Ember', 'Pebble', 'Echo', 'Sable', 'Comet', 'Waldo', 'Twinkle', 'Basil',
    'Moose', 'Poppy', 'Rumble', 'Snickers', 'Tofu', 'Wiggles', 'Duke', 'Bean', 'Cupcake', 'Gizmo', 'Lulu', 'Marshmallow', 'Fudge'];
  function randomName() {
    for (let i = 0; i < 6; i++) { const n = pick(NAMES); if (!list.some(a => a.name === n)) return n; }
    return pick(NAMES);
  }
  function first(key) {   // a "first time" flag across all parks (for feed posts)
    if (CC.econ.sandbox()) return false;
    const f = CC.save.data.firsts || (CC.save.data.firsts = {});
    if (f[key]) return false; f[key] = 1; return true;
  }
  function dexAdd(id) {
    if (CC.econ.sandbox()) return;
    const d = CC.save.data.dex || (CC.save.data.dex = []);
    if (!d.includes(id)) d.push(id);
  }
  const encState = id => ad.encs[id] || (ad.encs[id] = { food: 1, dung: [] });
  const members = id => list.filter(a => !a.escaped && a.home === id);
  function membersMap() {
    const m = new Map();
    for (const a of list) if (!a.escaped && a.home != null) { let l = m.get(a.home); if (!l) m.set(a.home, l = []); l.push(a); }
    return m;
  }

  /* ---------- models ---------- */
  let fbGeo = null, fbEgg = null, fbCrate = null;
  const LP = () => CC.lowpoly;
  function fallbackModel(sp, baby) {
    if (!fbGeo) {
      const { part, merge } = LP(), B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
      fbGeo = merge([part(B(.45, .4, 1), '#b08a5a', 0, .5, 0), part(B(.32, .32, .36), '#c49a6a', 0, .78, .55),
        ...[[-.15, .3], [.15, .3], [-.15, -.3], [.15, -.3]].map(([x, z]) => part(B(.1, .32, .1), '#7a5a3a', x, .16, z))]);
    }
    const root = new THREE.Group(), m = new THREE.Mesh(fbGeo, LP().mat); root.add(m);
    m.scale.setScalar((sp ? info(sp).size : 1) * (baby ? .5 : 1));
    return {
      root,
      anim(st, t) { m.position.y = st === 'walk' || st === 'run' ? Math.abs(Math.sin(t * 9)) * .06 : 0; m.rotation.z = st === 'sleep' ? 1.3 : 0; },
      dispose() {},
    };
  }
  function makeModel(a) {
    let m = null;
    try { if (CC.models && CC.models.creature) m = CC.models.creature(a.sp, { baby: !!a.baby, shiny: !!a.shiny, seed: a.id }); }
    catch (e) { console.error('[animals] model', a.sp, e); }
    return m && m.root ? m : fallbackModel(spOf(a.sp), a.baby);
  }
  function attach(a) {
    a.m = makeModel(a); CC.scene.add(a.m.root); W.addSelectable(a.m.root, 'animal', a);
    a.m.root.position.set(a.x, T.heightAt(a.x, a.z), a.z); a.m.root.rotation.y = a.yaw;
  }
  function detach(a) {
    if (!a.m) return;
    CC.scene.remove(a.m.root); W.removeSelectable(a.m.root);
    try { if (a.m.dispose) a.m.dispose(); } catch (e) { /* ignore */ }
    a.m = null;
  }
  function remodel(a) { detach(a); attach(a); }
  function eggObj(spId) {
    try { if (CC.models && CC.models.egg) { const o = CC.models.egg(spId); if (o) return o; } } catch (e) { console.error(e); }
    if (!fbEgg) fbEgg = LP().merge([LP().part(new THREE.IcosahedronGeometry(.22, 1), '#f3eccf', 0, .26, 0, 1, 1.3, 1)]);
    return new THREE.Mesh(fbEgg, LP().mat);
  }
  function crateObj() {
    try { if (CC.models && CC.models.crate) { const o = CC.models.crate(); if (o) return o; } } catch (e) { console.error(e); }
    if (!fbCrate) { const { part, merge } = LP(), B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
      fbCrate = merge([part(B(.75, .6, .75), '#b0804a', 0, .3, 0), part(B(.8, .08, .08), '#7a4e28', 0, .58, .36), part(B(.8, .08, .08), '#7a4e28', 0, .58, -.36)]); }
    return new THREE.Mesh(fbCrate, LP().mat);
  }

  /* ---------- dung piles: one instanced mesh for the whole park ---------- */
  const tmpM = new THREE.Matrix4(), tmpR = new THREE.Matrix4(), DUNG_MAX = 320;
  function ensureDung() {
    if (dungMesh) return;
    let geo = null, mat = null; dungBase = new THREE.Matrix4();
    try {
      const o = CC.models && CC.models.dung ? CC.models.dung() : null;
      if (o) { o.updateMatrixWorld(true); o.traverse(c => { if (!geo && c.isMesh) { geo = c.geometry; mat = c.material; dungBase.copy(c.matrixWorld); } }); }
    } catch (e) { console.error(e); }
    if (!geo) {
      const { part, merge } = LP(), D = r => new THREE.DodecahedronGeometry(r, 0);
      geo = merge([part(D(.16), '#6b4a2a', 0, .08, 0, 1, .6, 1), part(D(.1), '#5a3d22', .06, .15, .03)]); mat = LP().mat;
    }
    dungMesh = new THREE.InstancedMesh(geo, mat, DUNG_MAX); dungMesh.count = 0; dungMesh.frustumCulled = false;
  }
  function rebuildDung() {
    dungDirty = false; if (!CC.scene) return;
    ensureDung(); if (!dungMesh.parent) CC.scene.add(dungMesh);
    let n = 0;
    if (ad) for (const k in ad.encs) for (const d of ad.encs[k].dung) {
      if (n >= DUNG_MAX) break;
      tmpR.makeRotationY(CC.hash((d[0] * 10) | 0, (d[1] * 10) | 0, 3) * 6.28);
      tmpM.makeTranslation(d[0], T.heightAt(d[0], d[1]), d[1]).multiply(tmpR).multiply(dungBase);
      dungMesh.setMatrixAt(n++, tmpM);
    }
    dungMesh.count = n; dungMesh.instanceMatrix.needsUpdate = true;
  }
  function dropDung(a) {
    const tx = tileOf(a.x), tz = tileOf(a.z); if (T.flooded(tx, tz)) return;
    const enc = W.enclosureAt(tx, tz); if (!enc || kindOf(enc) === 'tank') return;   // tank water is filtered
    const st = encState(enc.id); if (st.dung.length >= Math.min(15, 3 + ((enc.area / 6) | 0))) return;
    st.dung.push([r1(CC.clamp(a.x + (rnd() - .5) * .3, tx + .1, tx + .9)), r1(CC.clamp(a.z + (rnd() - .5) * .3, tz + .1, tz + .9))]);
    dungDirty = true;
  }
  const cleanOf = enc => { const st = ad && ad.encs[enc.id]; return st ? CC.clamp(1 - st.dung.length / Math.max(1, enc.area / 10) * .35, 0, 1) : 1; };

  /* ---------- enclosure helpers ---------- */
  function edgeSide(enc, key, inside) {   // the tile on one side of a fence edge: inside or outside this enclosure
    const e = W.ekeyDecode(key), t = e.d === 0 ? [[e.x, e.z - 1], [e.x, e.z]] : [[e.x - 1, e.z], [e.x, e.z]];
    for (const [x, z] of t) if (W.inside(x, z) && enc.set.has(z * N + x) === inside) return [x, z];
    return null;
  }
  /* A tile just inside a gate that staff can stand on (null = no usable gate: keepers and vets can't get in). */
  function gateTile(enc) {
    if (kindOf(enc) === 'tank') return tankServe(enc);
    for (const k of enc.fenceKeys || []) {
      const f = W.fence(k); if (!f || !f.gate) continue;
      const t = edgeSide(enc, k, true); if (t && !T.flooded(t[0], t[1]) && !W.blocked(t[0], t[1])) return t;
    }
    return null;
  }
  /* Tanks are looked after from outside the glass: a dry tile next to the wall (beside a gate if there is one). */
  function tankServe(enc) {
    const now = realNow(), c = gateCache.get(enc);
    if (c && now - c.at < 5) return c.t;
    let best = null, bv = -1;
    for (const k of enc.fenceKeys || []) {
      const f = W.fence(k); if (!f) continue;
      const t = edgeSide(enc, k, false); if (!t || !W.inPark(t[0], t[1]) || T.flooded(t[0], t[1]) || W.blocked(t[0], t[1])) continue;
      const v = (f.gate ? 4 : 0) + (W.path(t[0], t[1]) ? 2 : 0) + (W.enclosureAt(t[0], t[1]) ? 0 : 1);
      if (v > bv) { bv = v; best = t; if (v >= 7) break; }
    }
    gateCache.set(enc, { at: now, t: best });
    return best;
  }
  function pickKey(enc, broken) {
    const ks = (enc.fenceKeys || []).filter(k => { const f = W.fence(k); return f && (broken ? f.broken : !f.broken); });
    return ks.length ? pick(ks) : null;
  }
  /* The fence an animal goes for: the one it was already working on, else the weakest, most damaged section. */
  function pushTarget(enc, a) {
    const keys = enc.fenceKeys || [];
    if (a.pushKey != null && keys.includes(a.pushKey)) { const f = W.fence(a.pushKey); if (f && !f.broken) return a.pushKey; }
    let best = null, bv = 1e9;
    for (const k of keys) {
      const f = W.fence(k); if (!f || f.broken) continue;
      const ft = W.FENCES[f.t], v = ft.strength * 10 + f.hp / ft.hp + rnd() * .2;
      if (v < bv) { bv = v; best = k; }
    }
    return best;
  }
  const brokenCount = enc => (enc.fenceKeys || []).filter(k => { const f = W.fence(k); return f && f.broken; }).length;
  function tagTile(enc, tag) {
    const os = (enc.objects || []).filter(o => o.def.tags && o.def.tags.includes(tag));
    if (!os.length) return null; const o = pick(os); return [o.x, o.z];
  }
  function waterTile(enc) {
    if (!enc.water) return null;
    for (let i = 0; i < 8; i++) { const k = pick(enc.tiles), x = k % N, z = (k / N) | 0; if (T.flooded(x, z)) return [x, z]; }
    return null;
  }
  function spaceNeed(encId, extra) {
    let need = 0; for (const a of members(encId)) { const sp = spOf(a.sp); if (sp) need += info(sp).space * (a.baby ? .5 : 1); }
    return need + (extra ? info(extra).space : 0);
  }
  const hasRoom = (enc, sp) => usableArea(enc, sp) >= spaceNeed(enc.id, sp);

  /* ---------- suitability ---------- */
  const PART_W = { terrain: .24, plants: .12, rocks: .06, water: .08, space: .16, social: .1, toys: .05, shelter: .07, clean: .06, food: .06 };
  const PARTS = ['terrain', 'plants', 'rocks', 'water', 'space', 'social', 'toys', 'shelter', 'clean', 'food', 'company'];
  const PART_NAMES = { terrain: 'Ground', plants: 'Plants', rocks: 'Rocks', water: 'Water', space: 'Space', social: 'Group size', toys: 'Toys', shelter: 'Shelter', clean: 'Cleanliness', food: 'Food', company: 'Neighbours', exhibit: 'Right kind of home', theme: 'Theme' };
  const DETAILS = PARTS.concat(['exhibit', 'theme']);   // exhibit and theme only exist on the species they matter to
  const PART_ICON = { terrain: '🟫', plants: '🌿', rocks: '🪨', water: '💧', space: '📏', social: '👥', toys: '🎾', shelter: '🏠', clean: '🧹', food: '🍖', company: '⚔️' };
  const FIRST_BABY = 5, REST = .8;   // days before a new arrival can breed; share of breed.every a mother rests
  const plantCache = {};
  /* Scenery plants (object defs) a species likes, in menu order. */
  function plantsFor(sp) {
    const likes = sp.foliage || [], key = likes.join(','); if (plantCache[key]) return plantCache[key];
    const ds = likes.length ? Object.values(W.DEFS).filter(d => d.tags && d.tags.includes('foliage') && likes.some(t => d.tags.includes(t))) : [];
    if (ds.length) plantCache[key] = ds;
    return ds;
  }
  /* How many liked plants and rocks make an enclosure of this size feel right (a handful, never a forest). */
  const plantNeed = (I, area, sp) => I.foliageWant > 0 && (!sp || (sp.foliage || []).length) ? CC.clamp(Math.round(area * I.foliageWant * .45), 2, 8) : 0;
  const rockNeed = (I, area) => I.rocksWant > 0 ? CC.clamp(Math.round(area * I.rocksWant * .35), 1, 5) : 0;
  const unlocked = d => !d.research || CC.research.has(d.research);
  const researchName = id => { const r = CC.research.def ? CC.research.def(id) : null; return r && r.name ? r.name : 'the right project'; };
  const keeperCount = () => { try { return CC.staff && CC.staff.stats ? CC.staff.stats().byRole.keeper || 0 : 0; } catch (e) { return 0; } };
  /* Shortcut buttons ("acts") hand the player the right tool; they still place things themselves. */
  function placeAct(ids, label) {
    let d = null; for (const id of ids) { const x = W.DEFS[id]; if (x && unlocked(x)) { d = x; break; } }
    if (d) return { label: label || d.name, tool: { kind: 'place', id: d.id } };
    d = W.DEFS[ids[0]]; return d ? { label: 'Research first', locked: researchName(d.research) } : null;
  }
  function shelterAct(sp) {
    const t = sp.terrain || {};
    return placeAct((t.snow || 0) >= .3 ? ['hab_icecave', 'hab_cave', 'hab_hut'] : (t.mud || 0) >= .2 ? ['hab_wallow', 'hab_hut', 'hab_cave'] :
      (t.rock || 0) + (t.ash || 0) >= .3 ? ['hab_cave', 'hab_hut'] : ['hab_hut', 'hab_cave']);
  }
  const toyAct = sp => placeAct(['gorilla', 'redpanda'].includes(sp.id) ? ['toy_climb', 'toy_logs', 'toy_ball'] :
    ['lion', 'tiger', 'grizzly'].includes(sp.id) ? ['toy_post', 'toy_logs', 'toy_ball'] : ['toy_ball', 'toy_logs']);
  const pondAct = () => ({ label: 'Dig a pond', tool: { kind: 'lower' }, size: 2, hint: 'Dig a pond: lower the land until water appears.' });
  const keeperAct = gate => gate ? { label: 'Hire a keeper', tray: 'staff' } : { label: 'Add a gate', tool: { kind: 'gate' }, hint: 'Tap a fence to add a gate, so keepers can get in.' };
  /* Hands over the one-drag tool for a tank or an aviary (or says what to research first). */
  function exhibitAct(kind) {
    const i = W.FENCES.findIndex(f => f.exhibit === kind);
    if (i < 0) return { label: 'Special exhibits', tray: 'exhibits' };
    const rid = W.FENCES[i].research || 'exhibit_' + kind;
    if (!CC.research.has(rid)) return { label: 'Research first', locked: researchName(rid) };
    return { label: kind === 'tank' ? 'Build a tank' : 'Build an aviary', tool: { kind: 'pen', type: i },
      hint: `Drag a box to build ${KIND_A[kind]}. Then pick the animal and tap inside it.` };
  }
  function adoptAct(sp) {
    if (sp.theme === 'dino') return { label: 'Fossil lab', lab: true };
    if (sp.buyable === false || lockReason(sp)) return null;
    return { label: `Adopt ${art(sp.name)} ${sp.name.toLowerCase()}`, tool: { kind: 'adopt', sp: sp.id } };
  }
  /* Per species in the enclosure: { sp, n, score 0–1, parts: {…}, tips: [sentences], fixes: [{ k, gain, icon, text, acts }], foe,
       extras: [nice-to-have rows, same shape as fixes], note (a neutral weather line or '') }.
     parts.exhibit (0–1) only exists for species that need a tank or aviary, or sit in one; parts.theme (1) only when the
     enclosure's theme matches the species.
     fixes are the (up to 3) changes that would raise the score most, each with shortcut buttons.
     extra: a species id to preview as if one more of it moved in. */
  A.suitability = (enc, extra) => {
    if (!enc || !ad) return [];
    const mem = members(enc.id), groups = new Map();
    for (const a of mem) { let g = groups.get(a.sp); if (!g) groups.set(a.sp, g = []); g.push(a); }
    if (extra && !groups.has(extra)) groups.set(extra, []);
    let toys = 0, shelters = 0, rocks = 0, troughs = 0;
    for (const o of enc.objects || []) {
      const tg = o.def.tags || [];
      if (tg.includes('toy')) toys++; if (tg.includes('shelter')) shelters++; if (tg.includes('rock')) rocks++; if (tg.includes('water')) troughs++;
    }
    let need = 0; for (const a of mem) { const sp = spOf(a.sp); if (sp) need += info(sp).space * (a.baby ? .5 : 1); }
    const st = encState(enc.id), area = Math.max(1, enc.area), gate = !!gateTile(enc), kc = keeperCount(), kind = kindOf(enc);
    const clean = cleanOf(enc), food = st.food >= .25 ? 1 : st.food / .25;
    const out = [];
    for (const [id, g] of groups) {
      const sp = spOf(id); if (!sp) continue;
      const I = info(sp), more = id === extra ? 1 : 0, cnt = g.length + more;
      // ground: how much of the ideal mix is here. One good Fill gets most of the way; mixing in the rest is the polish.
      const tw = sp.terrain || null, fw = enc.water / area, dry = 1 - fw;
      let terrain = 1, want = -2, wantD = .08, over = 0, fillOK = false;
      if (tw) {
        for (let i = 0; i < CC.TYPES.length; i++) {
          const f = (enc.terrain[i] || 0) / area, w = tw[CC.TYPES[i].id] || 0; over += Math.min(f, w);
          if (w - f > wantD) { wantD = w - f; want = i; }
        }
        const ww = tw.water || 0, wOver = Math.min(fw, ww); over += wOver;
        if (ww - fw > wantD) { wantD = ww - fw; want = -1; }
        terrain = CC.clamp(over / .85, 0, 1);
        if (want >= 0) fillOK = Math.min(dry, tw[CC.TYPES[want].id]) + wOver > over + .03;
      }
      const likes = sp.foliage || []; let liked = 0;
      if (likes.length) for (const o of enc.objects || []) { const tg = o.def.tags || []; if (tg.includes('foliage') && likes.some(t => tg.includes(t))) liked++; }
      const kp = kindProblem(sp, enc), inTank = kind === 'tank' && !kp;   // a fish in its tank: the tank is the whole home
      if (inTank) { terrain = 1; want = -2; }
      const pN = inTank ? 0 : plantNeed(I, area, sp), rN = inTank ? 0 : rockNeed(I, area);
      const plants = pN ? Math.min(1, liked / pN) : 1;
      const rocksS = rN ? Math.min(1, rocks / rN) : 1;
      const water = inTank || enc.water > 0 || troughs > 0 ? 1 : sp.needsWater ? 0 : .5;
      const usable = Math.max(1, usableArea(enc, sp));
      const space = Math.min(1, usable / Math.max(1, need + more * I.space));
      const [mn, mx] = I.group;
      const social = cnt < mn ? cnt / mn : cnt > mx ? Math.max(.3, mx / cnt) : 1;
      const toysS = I.toys && !(inTank && sp.toys !== true) ? Math.min(1, toys / Math.max(1, Math.ceil(cnt / 4))) : 1;
      const shelter = inTank || (shelters > 0 && shelters >= Math.ceil(mem.length / 6)) ? 1 : shelters > 0 ? .7 : .3;
      let company = 1, foe = null;
      for (const id2 of groups.keys()) {
        if (id2 === id) continue; const s2 = spOf(id2); if (!s2) continue;
        if (hostile(s2, sp) === 2) { company = Math.min(company, .15); foe = s2; }
        else if ((hostile(s2, sp) || hostile(sp, s2)) && company > .35) { company = .35; foe = foe || s2; }
      }
      const parts = { terrain, plants, rocks: rocksS, water, space, social, toys: toysS, shelter, clean, food, company };
      let score = 0; for (const k in PART_W) score += parts[k] * PART_W[k];
      score *= .5 + .5 * company;
      if (sp.habitat || kind !== 'open') parts.exhibit = kp === 'odd' ? .6 : kp ? 0 : 1;
      if (kp) score *= kp === 'odd' ? .9 : .35;
      const thm = themeOf(sp), themed = !!thm && enc.theme === thm;
      if (themed) { parts.theme = 1; score += .06; }
      const P = plural(sp.name), cand = [];
      const add = (k, text, acts, icon) => { if (parts[k] < .8) cand.push({ k, gain: (1 - parts[k]) * PART_W[k], icon: icon || PART_ICON[k], text, acts: (acts || []).filter(Boolean) }); };
      if (want >= 0) {
        const ty = CC.TYPES[want], nm = ty.name.toLowerCase();
        add('terrain', `${P} want more ${nm}.`, [fillOK ? { label: 'Fill', tool: { kind: 'fill', type: want }, hint: `Tap inside ${enc.name} to cover it with ${nm}.` } : null,
          { label: 'Brush', tool: { kind: 'paint', type: want }, size: 3, hint: `Paint some ${nm} inside ${enc.name}.` }],
          T.swatches && T.swatches[want] ? `<img src="${T.swatches[want]}" alt="">` : '');
      } else if (want === -1) add('terrain', enc.water ? `${P} want a bigger pond.` : `${P} need a pond to splash in.`, [pondAct()], '💧');
      else add('terrain', `${P} want ground more like home.`);
      const pl = plantsFor(sp), cheap = pl.slice().sort((a, b) => a.cost - b.cost)[0];
      add('plants', `${P} want ${Math.max(1, pN - liked)} more plant${pN - liked > 1 ? 's' : ''} from home.`,
        pl.length ? [placeAct([pl[0].id]), cheap && cheap !== pl[0] ? placeAct([cheap.id]) : null] : []);
      add('rocks', rN - rocks > 1 ? `${P} want ${rN - rocks} more rocks.` : `${P} want a rock or two.`, [placeAct(['boulder'])]);
      if (want === -1 && terrain < .8) { const c = cand.find(x => x.k === 'terrain'); if (c && parts.water < .8) c.gain += (1 - parts.water) * PART_W.water; }   // the pond tip above covers it
      else if (sp.needsWater) add('water', sp.swim || (tw && tw.water >= .1) ? `${P} need a pond.` : `${P} need water to drink.`, [sp.swim || (tw && tw.water >= .1) ? pondAct() : null, placeAct(['hab_trough'])]);
      else add('water', `${P} would like a drink of water.`, [placeAct(['hab_trough'])]);
      add('space', `Too crowded for the ${P}. Make the enclosure bigger.`, [{ label: 'Fences', tray: 'fences', hint: 'Fence in more land next to this enclosure, then bulldoze the fence between.' }]);
      add('social', cnt < mn ? `${P} get lonely. They like a group of ${mn} or more.` : `Too many ${P} together. ${mx > 1 ? `Up to ${mx} is best.` : 'They like to live alone.'}`, cnt < mn ? [adoptAct(sp)] : []);
      add('toys', `${P} are bored. Add a toy.`, [toyAct(sp)]);
      add('shelter', `${P} want a shelter to rest in.`, [shelterAct(sp)]);
      add('clean', !gate ? "It's dirty, and keepers can't get in." : kc ? "It's dirty. Your keepers could use some help." : "It's dirty. Keepers clean up the dung.", [keeperAct(gate)]);
      add('food', !gate ? "The food is running out, and keepers can't get in." : kc ? 'The food is running low. Your keepers could use some help.' : 'The food is running low. Keepers bring the food.', [keeperAct(gate)]);
      if (foe) cand.push({ k: 'company', gain: .5 * (1 - company), icon: PART_ICON.company, text: `${P} don't get along with the ${plural(low(foe))}. Give them separate homes.`, acts: [] });
      if (kp === 'needs') cand.push({ k: 'exhibit', gain: 9, icon: sp.habitat === 'tank' ? '🐟' : '🪶', text: `${P} need ${KIND_A[sp.habitat]}. This is the wrong kind of home for them.`, acts: [exhibitAct(sp.habitat)] });
      else if (kp === 'cant') cand.push({ k: 'exhibit', gain: 9, icon: '🐟', text: `${P} can't live in a tank. Give them an ordinary enclosure.`, acts: [{ label: 'Fences', tray: 'fences' }] });
      else if (kp === 'odd') cand.push({ k: 'exhibit', gain: .02, icon: '🪶', text: `${P} don't need an aviary. An ordinary enclosure suits them better.`, acts: [] });
      cand.sort((p, q) => q.gain - p.gain);
      const fixes = cand.slice(0, 3), extras = [];
      if (thm && !themed && !kp && kind !== 'tank' && CC.research.has('exhibit_themes'))
        extras.push({ k: 'theme', gain: 0, icon: '✨', text: `${P} would love ${art(thm)} ${thm} theme here. A nice extra, not a must.`, acts: [{ label: 'Special exhibits', tray: 'exhibits', hint: `Place ${art(thm)} ${thm} centerpiece inside the enclosure.` }] });
      out.push({ sp: id, n: g.length, score: CC.clamp(score, 0, 1), parts, tips: fixes.map(c => c.text), fixes, extras, note: weatherNote(sp, enc), foe: foe ? foe.id : null });
    }
    return out;
  };
  const homeWord = s => s >= .75 ? 'Great home' : s >= .5 ? 'OK home' : 'Poor home';
  const scoreCls = s => s >= .75 ? 'good' : s >= .5 ? 'ok' : 'poor';
  const pct = v => Math.round(CC.clamp(v, 0, 1) * 100) + '%';
  function recomputeSuit() {
    suitCache.clear(); if (!ad) return;
    for (const id of membersMap().keys()) {
      const enc = W.encById.get(id); if (!enc) continue;
      const m = new Map(); for (const s of A.suitability(enc)) m.set(s.sp, s); suitCache.set(id, m);
    }
    for (const a of list) mark(a, a.escaped ? null : W.encById.get(a.home));
  }
  /* Cache what the frame loop and A.near need to know about an animal's home (kind, tank water level, theme match). */
  function mark(a, enc) {
    const k = kindOf(enc), sp = spOf(a.sp);
    a.hk = k; a.wy = k === 'tank' ? tankTop(enc) : 0; a.sw = !!sp && canSwim(sp, enc);
    a.fly = k === 'aviary' && !!sp && flyer(sp) ? aviaryRoom() : 0;
    const t = sp && enc ? themeOf(sp) : null; a.themed = !!t && enc.theme === t;
    a.tun = !!enc && enc.tunnel === true;   // an underwater tunnel runs through its tank
  }
  const suitOf = a => a.escaped ? null : (suitCache.get(a.home) || EMPTY).get(a.sp) || null;
  function targetHappy(a) {
    const s = suitOf(a), env = a.escaped ? .3 : s ? s.score : .5;
    const sp = spOf(a.sp), wx = sp && a.hk !== 'tank' ? comfortOf(sp) : 0;
    return CC.clamp(.62 * env + .12 * (1 - a.hunger) + .08 * a.energy + .18 * a.hp - (a.sick ? .15 : 0) + wx, 0, 1);
  }

  /* ---------- creating and removing residents ---------- */
  function prep(a) {
    a.path = null; a.pi = 0; a.then = null; a.wait = rnd() * .8; a.st = a.state === 'sleep' ? 'sleep' : 'idle';
    a.t = rnd() * 10; a.yaw = rnd() * 6.28; a.tyaw = a.yaw; a.dungT = 3 + rnd() * 6; a.target = a.happy;
    a.biteCd = 0; a.run = false; a.wantOut = null; a.pushKey = null; a.pushLeft = 0; a.pushAcc = 0; a.dead = false;
    a.bub = null; a.flash = 0; a.zzz = false; a.sad = 0;
    a.hk = 'open'; a.wy = 0; a.sw = false; a.fly = 0; a.themed = false; a.tun = false; a.alt = 0; a.altNow = 0;
    const bp = { x: a.x, y: 0, z: a.z };   // reused every frame by the mood bubble and the follow camera
    a.getPos = () => {
      const sp = spOf(a.sp);
      bp.x = a.x; bp.z = a.z; bp.y = (a.m ? a.m.root.position.y : T.heightAt(a.x, a.z)) + (sp ? info(sp).size : 1) * (a.baby ? .5 : 1) * .8 + .35;
      return bp;
    };
  }
  function newAnimal(spId, x, z, o = {}) {
    const sp = spOf(spId); if (!sp || !ad) return null;
    const I = info(sp);
    const a = {
      id: ad.next++, sp: spId, name: o.name || randomName(), sex: o.sex || (rnd() < .5 ? 'f' : 'm'),
      age: o.baby ? 0 : I.adult + ((rnd() * I.adult * .5) | 0), baby: o.baby ? 1 : 0, shiny: o.shiny ? 1 : 0,
      hp: 1, hunger: .2, energy: .9, happy: .6, sick: 0, home: null,
      x: CC.clamp(x, .05, N - .05), z: CC.clamp(z, .05, N - .05), state: 'idle', escaped: 0, born: S.park.day,
      bred: o.baby ? 0 : S.park.day + FIRST_BABY - Math.round(I.every * REST),   // ready to breed FIRST_BABY days after arriving
    };
    prep(a); a.target = .6; list.push(a); byId.set(a.id, a); attach(a);
    const here = W.enclosureAt(tileOf(a.x), tileOf(a.z));
    if (here) a.home = here.id; else escape(a);
    mark(a, here);
    dexAdd(spId);
    if (sp.nocturnal && loaded && !ad.flags.noct) {   // explain it once per park
      ad.flags.noct = 1;
      let late = false; try { late = !!(CC.guests && CC.guests.late); } catch (e) { /* guests.js not there */ }
      CC.news(`${plural(sp.name)} are awake at night and sleep through the day. That is normal for them.` +
        (late ? ' Stay open late (Manage → Opening hours) and guests can see them at their best.' : ''), 'info', pos(a));
    }
    if (sp.legendary) {
      if (CC.park && CC.park.addFame) try { CC.park.addFame(5, `A legendary ${sp.name} arrived`); } catch (e) { console.error(e); }
      if (!o.noFeed && first('legend:' + spId)) CC.hub.feed('loot', `welcomed a legendary ${sp.name}!`);
    }
    return a;
  }
  function removeAnimal(a) {
    a.dead = true; detach(a); unbubble(a);
    if (following === a) { following = null; if (CC.cam.follow) CC.cam.follow(null); }
    const i = list.indexOf(a); if (i >= 0) list.splice(i, 1);
    byId.delete(a.id); ui.inspectClosed('animal', a);
  }
  function die(a) {
    if (a.dead) return;
    const sp = spOf(a.sp), nm = `${a.name} the ${sp ? sp.name : 'animal'}`, r = a.hurt || '';
    const text = r === 'old' ? `${nm} passed away of old age.` : r === 'sick' ? `${nm} died of an illness. Vets can treat sick animals.` :
      r === 'hunger' ? `${nm} starved. Keepers feed the animals.` : r.indexOf('fight:') === 0 ? `${nm} was killed by ${r.slice(6)}.` : `${nm} died.`;
    CC.news(text, r === 'old' ? 'info' : 'bad', pos(a));
    removeAnimal(a);
  }
  function escape(a) {
    const sp = spOf(a.sp); a.escaped = 1; a.path = null; a.then = null; a.st = 'idle'; a.wait = 0; a.wantOut = null;
    if (!loaded || !sp) return;
    const now = performance.now();
    if (now - lastAlarm > 4000) {
      lastAlarm = now; CC.news(`${aName(sp.name)} has escaped!`, 'bad', pos(a)); CC.sfx('alarm', pos(a));
      if (info(sp).danger >= 2 && now - lastEscBanner > 30000) { lastEscBanner = now; banner(`${aName(low(sp))} is loose!`, 'Keepers will bring it back. Guests are running!', 'bad'); }
    }
    if (info(sp).danger >= 2 && !ad.flags.escFeed) { ad.flags.escFeed = 1; CC.hub.feed('death', `had ${art(sp.name)} ${sp.name} escape. Guests fled!`); }
  }
  /* Keep home/escaped in step with where the animal stands. */
  function syncHome(a, here) {
    if (here) {
      if (a.escaped) {
        a.escaped = 0;
        if (loaded) CC.news(`${a.name} the ${spName(a.sp)} wandered into ${here.name}.`, 'info', pos(a));
      }
      a.home = here.id;
    } else if (!a.escaped) escape(a);
  }
  function makeSick(a, sp) {
    if (a.sick || !sp) return; a.sick = 1;
    if (hourNow() - lastSickNews > 2) { lastSickNews = hourNow(); CC.news(`${a.name} the ${sp.name} is sick. Vets can help.`, 'bad', pos(a)); CC.sfx('sick', pos(a)); }
  }

  /* ---------- movement and decisions ---------- */
  /* Is it this species' time to sleep?  Day species 20:00–6:00 (as always); nocturnal ones 6:00–19:00. */
  const isNight = (sp, h) => sp.nocturnal ? h >= 6 && h < 19 : h >= 20 || h < 6;
  const DUSK = 19, DAWN = 6;
  const darkNow = () => { const h = S.park ? S.park.hour : 12; return h >= DUSK || h < DAWN; };
  function goTo(a, t, then, sp, enc) {
    if (!t) return false;
    const tx = tileOf(a.x), tz = tileOf(a.z);
    if (t[0] === tx && t[1] === tz) { a.path = null; a.then = then; arrive(a); return true; }
    const p = W.findPath(tx, tz, t[0], t[1], { mode: 'animal', swim: enc ? canSwim(sp, enc) : !!sp.swim, enc: enc ? enc.id : undefined, max: enc ? 1200 : 700 });
    if (!p || p.length < 2) return false;
    a.path = p; a.pi = 1; a.then = then; a.st = a.run ? 'run' : 'walk';
    a.alt = a.fly && rnd() < .7 ? (.25 + rnd() * .75) * a.fly : 0;   // aviary: flutter across at some height, or hop along the ground
    return true;
  }
  /* Move along the path. Returns true on arrival. */
  function step(a, sdt, sp) {
    const p = a.path; if (a.pi >= p.length) return true;
    const nx = p[a.pi][0], nz = p[a.pi][1];
    const gx = nx + .5 + (CC.hash(nx, nz, a.id) - .5) * .5, gz = nz + .5 + (CC.hash(nz, nx, a.id + 9) - .5) * .5;
    const dx = gx - a.x, dz = gz - a.z, d = Math.sqrt(dx * dx + dz * dz);
    const v = info(sp).speed * (a.run ? 2.2 : 1) * (a.baby ? .8 : 1) * sdt;
    if (d > .001) a.tyaw = Math.atan2(dx, dz);
    if (d > v) { a.x += dx / d * v; a.z += dz / d * v; return false; }
    a.x = gx; a.z = gz; a.pi++;
    if (a.pi >= p.length) return true;
    const qx = p[a.pi][0], qz = p[a.pi][1];
    if (W.edgeBlocked(nx, nz, qx, qz, 'animal') || (a.pi < p.length - 1 && !W.walkable(qx, qz, 'animal', !!sp.swim || a.sw))) {
      a.path = null; a.then = null; a.st = 'idle'; a.wait = .2;   // something was built in the way
    }
    return false;
  }
  function arrive(a) {
    const then = a.then; a.then = null; a.path = null;
    const here = W.enclosureAt(tileOf(a.x), tileOf(a.z));
    syncHome(a, here);
    a.st = 'idle'; a.wait = .3 + rnd();
    if (a.escaped) return;
    if (then === 'eat' && here) {
      const st = encState(here.id);
      if (st.food > 0) { st.food = Math.max(0, st.food - a.hunger * .55 / Math.max(1, members(here.id).length)); a.hunger = 0; a.st = 'eat'; a.wait = .6; }
    } else if (then === 'sleep') { a.st = 'sleep'; a.wait = 1; nod(a); }
    else if (then === 'play') { a.st = 'happy'; a.wait = .7; a.happy = Math.min(1, a.happy + .05); }
    else if (then === 'push') { a.st = 'push'; a.pushLeft = 2; a.pushAcc = 0; }
  }
  function nod(a) { if (!a.zzz) { a.zzz = true; flash(a, '💤', 5); } }
  function walkOut(a, key, sp) {
    const enc = W.enclosureAt(tileOf(a.x), tileOf(a.z)); if (!enc) return false;
    const out = edgeSide(enc, key, false); if (!out) return false;
    a.run = true; return goTo(a, out, 'out', sp, null);
  }
  function wanderOpen(a, sp, tx, tz) {
    a.run = rnd() < .3;
    for (let i = 0; i < 5; i++) {
      const x = tx + ((rnd() * 13) | 0) - 6, z = tz + ((rnd() * 13) | 0) - 6;
      if (!W.inPark(x, z) || !W.walkable(x, z, 'animal', !!sp.swim)) continue;
      if (goTo(a, [x, z], null, sp, null)) return;
    }
    a.st = 'idle'; a.wait = .5;
  }
  function think(a) {
    const sp = spOf(a.sp); if (!sp) { a.wait = 5; return; }
    const tx = tileOf(a.x), tz = tileOf(a.z), here = W.enclosureAt(tx, tz);
    syncHome(a, here);
    a.run = false; a.wait = .3 + rnd() * 1.2;
    const night = isNight(sp, S.park.hour);
    if (a.st === 'sleep') {
      const peckish = a.hunger > .7 && !a.escaped && !!here && encState(here.id).food > .02;   // up for a bite, then back to bed
      if (!peckish && (night || a.energy < .7)) { a.wait = .5; return; }
      a.st = 'idle'; a.zzz = false;
    }
    if (a.escaped || !here) { wanderOpen(a, sp, tx, tz); return; }
    const enc = here, st = encState(enc.id), swim = canSwim(sp, enc), tank = kindOf(enc) === 'tank';
    mark(a, enc);
    if (tank) a.wantOut = null;   // nobody climbs out of a tank
    if (a.wantOut === 'leave') { a.wantOut = null; const k = pickKey(enc, true); if (k != null && walkOut(a, k, sp)) return; }
    if (a.wantOut === 'push') {
      a.wantOut = null; const k = pushTarget(enc, a);
      if (k != null && goTo(a, edgeSide(enc, k, true), 'push', sp, enc)) { a.pushKey = k; return; }
      a.pushKey = null;
    }
    if (a.hunger > .35 && st.food > .02 && goTo(a, (tank ? null : gateTile(enc)) || W.randomTileIn(enc, swim), 'eat', sp, enc)) return;
    if (a.energy < .15 || (night && a.energy < .95)) {
      if (goTo(a, tagTile(enc, 'shelter'), 'sleep', sp, enc)) return;
      a.st = 'sleep'; a.wait = 1; nod(a); return;
    }
    const r = rnd();
    if (r < .15 && info(sp).toys && goTo(a, tagTile(enc, 'toy'), 'play', sp, enc)) return;
    if (swim && r > .7 && goTo(a, waterTile(enc), null, sp, enc)) return;
    if (r < (tank ? .12 : a.fly ? .3 : .45)) { a.st = 'idle'; return; }   // swimmers keep cruising, birds flit about
    if (goTo(a, W.randomTileIn(enc, swim), null, sp, enc)) return;
    a.st = 'idle';
  }
  function pushTick(a, hrs) {
    const sp = spOf(a.sp), f = W.fence(a.pushKey);
    if (!sp || !f) { a.st = 'idle'; a.wait = .3; return; }
    const e = W.ekeyDecode(a.pushKey), mx = e.d === 0 ? e.x + .5 : e.x, mz = e.d === 0 ? e.z : e.z + .5;
    a.tyaw = Math.atan2(mx - a.x, mz - a.z);
    if (f.broken) { if (!walkOut(a, a.pushKey, sp)) { a.st = 'idle'; a.wait = .3; } return; }
    a.pushLeft -= hrs; a.pushAcc += hrs;
    if (a.pushAcc >= .25) {
      a.pushAcc = 0;
      const ft = W.FENCES[f.t], I = info(sp), dmg = I.push * (I.fence > ft.strength ? 1 : .3);
      if (ft.shock) {   // zap! back off
        W.damageFence(a.pushKey, dmg * .1); a.happy = Math.max(0, a.happy - .04); a.st = 'idle'; a.wait = .2; a.run = true; a.pushKey = null;
        const enc = W.enclosureAt(tileOf(a.x), tileOf(a.z)); if (enc) goTo(a, W.randomTileIn(enc, canSwim(sp, enc)), null, sp, enc);
        return;
      }
      if (W.damageFence(a.pushKey, dmg)) {
        CC.news(`${aName(sp.name)} broke through a fence!`, 'bad', pos(a)); CC.sfx('alarm', pos(a));
        if (!walkOut(a, a.pushKey, sp)) { a.st = 'idle'; a.wait = .3; }
        return;
      }
    }
    if (a.pushLeft <= 0) { a.st = 'idle'; a.wait = .4; }
  }
  function needs(a, hrs) {
    const sleeping = a.st === 'sleep';
    a.hunger = Math.min(1, a.hunger + hrs / (sleeping ? 28 : 14));
    a.energy = sleeping ? Math.min(1, a.energy + hrs / 7) : Math.max(0, a.energy - hrs / 17);
    if (a.sick) { a.hp -= hrs / 40; a.hurt = 'sick'; }
    else if (a.hunger >= 1) { a.hp -= hrs / 60; a.hurt = 'hunger'; }
    else if (a.hunger < .7 && a.hp < 1) a.hp = Math.min(1, a.hp + hrs / 30);
    a.happy += (a.target - a.happy) * Math.min(1, hrs * .35);
    if (!a.escaped && (a.dungT -= hrs) <= 0) { a.dungT = 6 + rnd() * 5; dropDung(a); }
  }

  /* ---------- hourly: happiness, sickness, fights, escape urges ---------- */
  function fights(enc, mem) {
    if (mem.length < 2) return;
    const by = new Map(); for (const a of mem) { let l = by.get(a.sp); if (!l) by.set(a.sp, l = []); l.push(a); }
    if (by.size < 2) return;
    for (const [ia, la] of by) {
      const sa = spOf(ia); if (!sa) continue;
      for (const [ib, lb] of by) {
        if (ia === ib) continue; const sb = spOf(ib); if (!sb) continue;
        const h = hostile(sa, sb); if (!h || rnd() > (h === 2 ? .06 : .04)) continue;
        const att = pick(la.filter(a => !a.baby && !a.dead && a.st !== 'sleep')), vic = pick(lb.filter(a => !a.dead));
        if (!att || !vic) continue;
        const dmg = CC.clamp(.18 + .1 * info(sa).danger - .05 * info(sb).danger, .08, .5) * (h === 2 ? 1.3 : 1);
        vic.hp -= dmg; vic.hurt = `fight:${att.name} the ${sa.name}`; vic.happy = Math.max(0, vic.happy - .1);
        if (h === 1) { att.hp -= dmg * .4; att.hurt = `fight:${vic.name} the ${sb.name}`; }
        flash(att, '💢', 6); flash(vic, '💢', 6);
        if (vic.hp <= 0) die(vic);
        else if (!dayFlags.has('fight' + enc.id)) {
          dayFlags.add('fight' + enc.id);
          CC.news(h === 2 ? `${att.name} the ${sa.name} attacked ${vic.name} the ${sb.name}!` : `Fight in ${enc.name}! ${plural(sa.name)} and ${plural(sb.name)} don't get along.`, 'bad', pos(vic));
        }
        if (att.hp <= 0) die(att);
      }
    }
  }
  function hourly() {
    if (!ad || !loaded) return;
    recomputeSuit();
    const mm = membersMap(), hard = !!S.park.hard, vet = CC.research.has('vet_med');
    for (const a of list.slice()) {
      const sp = spOf(a.sp); if (!sp) continue; const I = info(sp);
      a.target = targetHappy(a);
      if (a.escaped) continue;
      const enc = W.encById.get(a.home); if (!enc) continue;
      if (!a.sick) {
        const s = suitOf(a), clean = s ? s.parts.clean : 1;
        let p = .0001 + Math.max(0, .45 - a.happy) * .012 + Math.max(0, .8 - clean) * .005 + (a.hunger > .9 ? .003 : 0);
        if (vet) p *= .5;
        if (rnd() < p) makeSick(a, sp);
      }
      if (!a.wantOut && a.st !== 'push' && kindOf(enc) !== 'tank') {
        let p = 0; const fn = fenceNeed(sp, enc);
        if (enc.weakest < fn) p += .03 * (fn - enc.weakest);
        a.sad = a.happy < .25 ? (a.sad || 0) + 1 : 0;
        if (a.sad >= 36) p += .04;   // miserable for a day and a half: even a good fence gets tested
        if (a.baby) p *= .3;
        if (rnd() < p) { a.wantOut = 'push'; a.wait = 0; }
      }
    }
    for (const [id, mem] of mm) {
      const enc = W.encById.get(id); if (!enc) continue;
      const sick = mem.filter(a => a.sick && !a.dead).length;
      if (sick) for (const a of mem) if (!a.sick && rnd() < (hard ? .03 : .003) * sick) makeSick(a, spOf(a.sp));
      if (kindOf(enc) !== 'tank' && brokenCount(enc)) for (const a of mem) {
        const sp = spOf(a.sp);
        if (sp && !a.wantOut && (info(sp).danger >= 1 || a.happy < .5) && rnd() < .3) { a.wantOut = 'leave'; a.wait = 0; }
      }
      fights(enc, mem);
      const st = encState(id);
      if (st.food <= .01 && !dayFlags.has('hungry' + id)) {
        dayFlags.add('hungry' + id);
        CC.news(gateTile(enc) ? `The animals in ${enc.name} are out of food. Keepers refill it.` : `The animals in ${enc.name} are hungry, but keepers can't get in. Add a gate.`, 'bad', enc.center);
      }
    }
    if (hard) spread(vet);
  }
  /* Hardcore: a sick animal can pass it to the nearest healthy animal in another enclosure within SPREAD_R tiles.
     Closer is likelier; healing the animal (vets) ends the risk; tanks are sealed. */
  const SPREAD_R = 8;
  function spread(vetMed) {
    let sick = null;
    for (const a of list) if (a.sick && !a.dead && !a.escaped && a.hk !== 'tank') (sick || (sick = [])).push(a);
    if (!sick) return;
    const p = vetMed ? .02 : .04;
    for (const s of sick) {
      if (rnd() > p) continue;
      let best = null, bd = SPREAD_R * SPREAD_R;
      for (const b of list) {
        if (b.sick || b.dead || b.escaped || b.home === s.home || b.hk === 'tank') continue;
        const dx = b.x - s.x, dz = b.z - s.z, d = dx * dx + dz * dz;
        if (d < bd) { bd = d; best = b; }
      }
      if (!best || rnd() > 1 - Math.sqrt(bd) / (SPREAD_R + 1)) continue;   // distance stops it
      const sp = spOf(best.sp), e1 = W.encById.get(s.home), e2 = W.encById.get(best.home); if (!sp) continue;
      best.sick = 1; CC.sfx('sick', pos(best));
      const from = e1 ? e1.name : 'next door', to = e2 ? e2.name : 'another enclosure';
      if (!ad.flags.spread) {
        ad.flags.spread = 1;
        CC.news(`Hardcore: the sickness in ${from} has spread to ${to}! Sick animals can pass it on to enclosures close by. Vets stop it.`, 'bad', pos(best));
      } else CC.news(`The sickness in ${from} spread to ${best.name} the ${sp.name} in ${to}.`, 'bad', pos(best));
      spreadNote = { text: `Sickness is spreading between enclosures. Vets stop it`, x: best.x, z: best.z, until: hourNow() + 24 };
    }
  }

  /* ---------- daily: growing up, evolution, old age, breeding, eggs, fossils ---------- */
  function evolve(a, from) {
    const to = spOf(from.evolve.to); if (!to) return;
    a.sp = to.id; remodel(a); dexAdd(to.id);
    CC.news(`${a.name} the ${from.name} evolved into ${art(to.name)} ${to.name}!`, 'good', pos(a)); CC.sfx('evolve', pos(a));
    unbubble(a); floatAt('Evolved!', a.x, a.z, 'good');
    banner(`${a.name} evolved!`, `Your ${from.name} is now ${art(to.name)} ${to.name}${to.legendary ? ', a legendary creature' : ''}.`, 'gold');
    if (first('evolve:' + to.id)) CC.hub.feed('boss', `saw their ${from.name} evolve into ${to.name}!`);
    if (to.legendary && CC.park && CC.park.addFame) try { CC.park.addFame(5, `A legendary ${to.name} appeared`); } catch (e) { console.error(e); }
  }
  const inEnc = (enc, o) => enc.set.has(tileOf(o.z) * N + tileOf(o.x));
  /* How many more grown animals of this species fit. Babies and eggs count as grown-ups, because they will be. */
  function roomLeft(enc, sp) {
    let need = 0; for (const a of members(enc.id)) { const s = spOf(a.sp); if (s) need += info(s).space; }
    for (const e of eggs) if (inEnc(enc, e)) { const s = spOf(e.sp); if (s) need += info(s).space; }
    return Math.floor((usableArea(enc, sp) - need) / info(sp).space + .001);
  }
  /* Can this group have babies?  code: pair (no grown male + female), full (group at its biggest), room (no space),
     sick, sad (not happy enough), wait (mother resting, `days` to go) or ready. */
  function breedState(enc, sp, g, d) {
    const I = info(sp), grown = g.filter(a => !a.baby);
    if (!grown.some(a => a.sex === 'f') || !grown.some(a => a.sex === 'm')) return { code: 'pair' };
    let eg = 0; for (const e of eggs) if (e.sp === sp.id && inEnc(enc, e)) eg++;
    if (g.length + eg >= I.group[1]) return { code: 'full' };
    const room = Math.min(roomLeft(enc, sp), I.group[1] - g.length - eg);
    if (room < 1) return { code: 'room' };
    const ok = a => !a.sick && a.happy >= .7;
    const fem = grown.filter(a => a.sex === 'f' && ok(a));
    if (!fem.length || !grown.some(a => a.sex === 'm' && ok(a))) return { code: grown.some(a => a.sick) ? 'sick' : 'sad' };
    let wait = 1e9; for (const a of fem) wait = Math.min(wait, (a.bred || 0) + I.every * REST - d);
    return { code: wait <= 0 ? 'ready' : 'wait', days: Math.max(1, Math.ceil(wait)), room, fem: fem.filter(a => (a.bred || 0) + I.every * REST - d <= 0) };
  }
  function babyText(enc, sp, g) {
    const b = breedState(enc, sp, g, S.park.day), eggy = info(sp).kind === 'egg';
    switch (b.code) {
      case 'pair': return g.length < 2 ? '' : `No ${eggy ? 'eggs' : 'babies'} without a grown-up male and female.`;
      case 'full': return `The group is as big as it gets, so no more ${eggy ? 'eggs' : 'babies'}.`;
      case 'room': return `No room for babies. Make the enclosure bigger.`;
      case 'sick': return 'No babies while they are sick.';
      case 'sad': return `They need to be happier (70%) to have ${eggy ? 'eggs' : 'babies'}.`;
      case 'wait': return `${eggy ? 'Eggs' : 'A baby'} could come in about ${b.days} day${b.days === 1 ? '' : 's'}.`;
      default: return `${eggy ? 'Eggs' : 'A baby'} could come any day now!`;
    }
  }
  /* A float for every newcomer; the big banner only for a park's first of each species, and for dinosaurs and legendaries. */
  function welcome(a, sp, hatched) {
    floatAt(hatched ? 'Hatched!' : 'New baby!', a.x, a.z, 'good');
    const seen = ad.flags.born || (ad.flags.born = {});
    if (seen[sp.id] && ((sp.theme !== 'dino' && !sp.legendary) || dayFlags.has('ban' + sp.id))) return;
    seen[sp.id] = 1; dayFlags.add('ban' + sp.id);   // several hatching together share one banner
    banner(`${aName('baby ' + low(sp))}!`, `Welcome, ${a.name}${a.shiny ? '. Rare colors!' : ''}`, sp.theme === 'dino' || sp.legendary ? 'gold' : 'good');
  }
  function breeding(d) {
    for (const [id, mem] of membersMap()) {
      const enc = W.encById.get(id); if (!enc) continue;
      const groups = new Map();
      for (const a of mem) { let g = groups.get(a.sp); if (!g) groups.set(a.sp, g = []); g.push(a); }
      for (const [spId, g] of groups) {
        const sp = spOf(spId); if (!sp) continue;
        const I = info(sp), b = breedState(enc, sp, g, d);
        if (b.code !== 'ready' || rnd() > .35) continue;
        const mom = pick(b.fem); mom.bred = d;
        const n = CC.clamp(I.litter[0] + ((rnd() * (I.litter[1] - I.litter[0] + 1)) | 0), 1, b.room);
        const mx = tileOf(mom.x), mz = tileOf(mom.z);
        const dad = g.find(a => !a.baby && a.sex === 'm' && !a.sick && a.happy >= .7);
        flash(mom, '❤️', 8); if (dad) flash(dad, '❤️', 8);
        if (I.kind === 'egg') {
          const nest = tagTile(enc, 'nest') || [mx, mz];
          for (let i = 0; i < n; i++) addEgg(spId, nest[0] + .5 + (rnd() - .5) * .5, nest[1] + .5 + (rnd() - .5) * .5, I.incubate, rnd() < .03, 'nest');
          CC.news(`${mom.name} the ${sp.name} laid ${n > 1 ? n + ' eggs' : 'an egg'}!`, 'good', pos(mom));
          floatAt(n > 1 ? `${n} eggs!` : 'An egg!', mom.x, mom.z, 'good');
        } else {
          let firstBaby = null;
          for (let i = 0; i < n; i++) { const k = newAnimal(spId, mx + .5 + (rnd() - .5) * .5, mz + .5 + (rnd() - .5) * .5, { baby: 1, shiny: rnd() < .03 }); firstBaby = firstBaby || k; }
          CC.news(`${mom.name} the ${sp.name} had ${n > 1 ? n + ' babies' : 'a baby'}!`, 'good', pos(mom));
          if (firstBaby) welcome(firstBaby, sp, false);
        }
        CC.sfx('baby', pos(mom));
      }
    }
  }
  function hatch(e) {
    const sp = spOf(e.sp); removeEgg(e); if (!sp) return;
    const a = newAnimal(e.sp, e.x, e.z, { baby: 1, shiny: e.shiny, noFeed: true }); if (!a) return;
    CC.news(`${a.name}, a baby ${sp.name}, just hatched!${a.shiny ? ' It has rare colors!' : ''}`, 'good', pos(a)); CC.sfx('hatch', pos(a));
    welcome(a, sp, true);
    if (sp.theme === 'dino' && first('hatch:' + sp.id)) CC.hub.feed('loot', `hatched their first ${sp.name}!`);
    else if (sp.legendary && first('legend:' + sp.id)) CC.hub.feed('loot', `welcomed a legendary ${sp.name}!`);
  }
  function daily(d) {
    if (!ad || !loaded) return;
    dayFlags.clear();
    for (const a of list.slice()) {
      const sp = spOf(a.sp); if (!sp) continue; const I = info(sp);
      a.age++;
      if (a.baby && a.age >= I.adult) { a.baby = 0; remodel(a); ui.toast(`${a.name} the ${sp.name} is all grown up!`, 'good'); }
      if (a.age > I.lifespan * .9 && rnd() < (a.age - I.lifespan * .9) / (I.lifespan * .25)) { a.hurt = 'old'; die(a); continue; }
      const ev = sp.evolve;
      if (ev && !a.baby && !a.escaped && a.age >= (ev.age || 0) && a.happy >= (ev.happy || 0) && spOf(ev.to)) evolve(a, sp);
    }
    breeding(d);
    const eggMult = eggs.some(e => e.src === 'lab') ? labMult() : 1;   // paleontologists tend the lab's eggs
    for (const e of eggs.slice()) {
      if (!W.enclosureAt(tileOf(e.x), tileOf(e.z))) continue;   // eggs only hatch inside an enclosure
      e.days -= e.src === 'lab' ? eggMult : 1; if (e.days <= 0) hatch(e);
    }
    labDay();
  }

  /* ---------- eggs and crates ---------- */
  function showEgg(e) {
    const g = new THREE.Group(); g.add(eggObj(e.sp)); g.position.set(e.x, T.heightAt(e.x, e.z), e.z);
    CC.scene.add(g); W.addSelectable(g, 'egg', e); e.mesh = g;
  }
  function addEgg(spId, x, z, days, shiny, src) {
    const e = { id: ad.next++, sp: spId, x: r1(x), z: r1(z), days, total: days, shiny: shiny ? 1 : 0, src: src || '' };
    showEgg(e); eggs.push(e); return e;
  }
  function removeEgg(e) {
    if (e.mesh) { CC.scene.remove(e.mesh); W.removeSelectable(e.mesh); }
    const i = eggs.indexOf(e); if (i >= 0) eggs.splice(i, 1);
    ui.inspectClosed('egg', e);
  }
  function showCrate(c) {
    const g = new THREE.Group(); g.add(crateObj()); g.position.set(c.x, T.heightAt(c.x, c.z), c.z); g.rotation.y = CC.hash(c.id, 1, 2) * .6 - .3;
    CC.scene.add(g); c.mesh = g;
  }
  function addCrate(spId, x, z, sex, encId) {
    const c = { id: ad.next++, sp: spId, x: r1(x), z: r1(z), left: 1, sex, enc: encId, shiny: rnd() < .01 ? 1 : 0 };
    showCrate(c); crates.push(c); return c;
  }
  function removeCrate(c) {
    if (c.mesh) CC.scene.remove(c.mesh);
    const i = crates.indexOf(c); if (i >= 0) crates.splice(i, 1);
  }
  function openCrate(c) {
    removeCrate(c);
    const a = newAnimal(c.sp, c.x, c.z, { sex: c.sex, shiny: c.shiny });
    if (a) { ui.toast(`${a.name} the ${spName(a.sp)} has arrived!${a.shiny ? ' Rare colors!' : ''}`, 'good'); CC.sfx('crate', pos(a)); floatAt(a.name + (a.shiny ? ' ✨' : ''), a.x, a.z, 'good'); }
  }
  function pickSex(spId, encId) {
    let f = 0, m = 0;
    for (const a of list) if (a.sp === spId && a.home === encId && !a.escaped) { if (a.sex === 'f') f++; else m++; }
    for (const c of crates) if (c.sp === spId && c.enc === encId) { if (c.sex === 'f') f++; else m++; }
    if (f !== m) return f > m ? 'm' : 'f';
    sexFlip = !sexFlip; return sexFlip ? 'f' : 'm';
  }

  /* ---------- fossil lab ---------- */
  const dinos = () => (CC.SPECIES_ORDER || Object.keys(CC.SPECIES || {})).map(spOf).filter(s => s && s.theme === 'dino');
  const dinoOK = sp => !sp.research || CC.research.has(sp.research);
  const fossilNeed = sp => sp.fossils || (info(sp).danger >= 3 || sp.legendary ? 4 : 3);
  const fossilPrice = sp => Math.max(500, Math.round(info(sp).price * .08 / 100) * 100);
  const reviveCost = sp => Math.max(1000, Math.round(info(sp).price * .25 / 100) * 100);
  function labPos() { const o = W.objectsOfType('fossil_lab')[0]; return o ? { x: o.x + .5, z: o.z + .5 } : null; }
  const labDays = sp => sp.labDays || (info(sp).danger >= 3 || sp.legendary ? 10 : 8);
  const LAB_HATCH = 8;   // days a lab egg takes to hatch (eggs laid in the park take the species' own time)
  /* Paleontologists on duty and how much faster they make the lab: { n, mult } with mult = 1 + 0.5 × min(2, n) × work speed. */
  function paleo() {
    let n = 0, speed = 1;
    try {
      const st = CC.staff;
      if (st) {
        n = typeof st.count === 'function' ? +st.count('paleo') || 0 : st.stats ? +((st.stats() || {}).byRole || {}).paleo || 0 : 0;
        if (n > 0 && typeof st.roleSpeed === 'function') { const v = +st.roleSpeed('paleo'); if (isFinite(v) && v > 0) speed = CC.clamp(v, .5, 1.6); }
      }
    } catch (e) { n = 0; }
    n = Math.max(0, Math.floor(n));
    return { n, mult: n ? 1 + .5 * Math.min(2, n) * speed : 1 };
  }
  const labMult = () => paleo().mult;
  /* The dinosaur the team digs for: the player's pick, else the cheapest one they can bring back. */
  function digFocus(pool) {
    const L = ad.lab; let f = pool.find(sp => sp.id === L.focus);
    if (!f) for (const sp of pool) if (!f || info(sp).price < info(f).price) f = sp;
    return f || null;
  }
  function labDay() {
    const labs = W.objectsOfType('fossil_lab').length; if (!labs) return;
    const L = ad.lab, pool = dinos().filter(dinoOK), mult = labMult();
    // A find every day or two: the very first within 2 days, later ones within 3. About two in three finds are the kind being dug for.
    // Paleontologists fit more digging into a day: the spare part of a day is kept in L.dig until it adds up to a whole one.
    L.dig = pool.length ? (+L.dig || 0) + mult : 0;
    for (let turn = 0; L.dig >= 1 && turn < 4; turn++) {
      L.dig = r2(L.dig - 1);
      L.gap = Math.floor(+L.gap || 0) + 1;
      const odds = L.found ? [.25, .55, 1] : [.6, 1];
      if (rnd() < odds[Math.min(L.gap, odds.length) - 1] + .1 * (labs - 1)) {
        L.gap = 0; L.found = (L.found || 0) + 1;
        let sp = digFocus(pool);
        if (!sp || rnd() > .65) {
          let tot = 0; const w = pool.map(s => { const v = s.legendary ? .3 : info(s).danger >= 3 ? .6 : 1; tot += v; return v; });
          let k = rnd() * tot; sp = pool[0]; for (let i = 0; i < pool.length; i++) { k -= w[i]; if (k <= 0) { sp = pool[i]; break; } }
        }
        const have = ad.fossils[sp.id] = (ad.fossils[sp.id] || 0) + 1, need = fossilNeed(sp), lp = labPos();
        CC.news(have === need ? `Your team dug up ${art(sp.name)} ${sp.name} fossil. That's enough to bring one back! Tap the fossil lab.` :
          `Your team dug up ${art(sp.name)} ${sp.name} fossil! (${have} of ${need})`, 'good', lp); CC.sfx('unlock');
        if (lp) floatAt('🦴 Fossil found!', lp.x, lp.z, 'good');
      }
    }
    const work = L.work;
    if (work) {
      work.left = r2(work.left - mult);
      if (work.left <= 0) {
        L.work = null; L.ready.push(work.sp);
        CC.news(`The fossil lab brought back ${art(spName(work.sp))} ${spName(work.sp)} egg! Tap the lab to place it.`, 'good', labPos()); CC.sfx('fanfare');
        banner(`${aName(spName(work.sp))} egg is ready!`, 'Tap the fossil lab, then place the egg in an enclosure.', 'gold');
      }
    }
  }
  const daysLeft = n => { const d = Math.max(1, Math.ceil(n)); return `${d} day${d === 1 ? '' : 's'} left`; };
  function labHtml() {
    if (!ad) return '';
    const L = ad.lab, rows = [], ds = dinos(), pool = ds.filter(dinoOK), focus = digFocus(pool), pal = paleo();
    if (L.ready.length) rows.push('<p class="small"><b>Eggs ready</b></p>' + L.ready.map((id, i) =>
      `<div class="an-lrow"><span>🥚 <b>${esc(spName(id))} egg</b></span><button class="btn sm primary" data-place="${i}">Place egg</button></div>`).join(''));
    if (L.work) rows.push(`<div class="an-card"><p class="small"><b>🧪 Bringing back ${art(spName(L.work.sp))} ${esc(spName(L.work.sp))}</b></p>${ui.bar('Progress', 1 - L.work.left / L.work.total, 'labw')}<p class="dim small" data-live="labd">${daysLeft(L.work.left / pal.mult)}</p></div>`);
    rows.push(pal.n ? `<p class="an-love small">🧑‍🔬 ${pal.n} paleontologist${pal.n > 1 ? 's' : ''} on the team: digging, lab work and lab eggs go ${Math.round((pal.mult - 1) * 100)}% faster.${pal.n === 1 ? ' A second one helps even more.' : ''}</p>` :
      `<div class="an-fix"><i>🧑‍🔬</i><span>Hire a paleontologist to work faster. They speed up digging, lab work and lab eggs.</span><div class="an-fbtns"><button class="btn sm" data-hire="1">Staff</button></div></div>`);
    rows.push(`<p class="an-how small"><b>How it works:</b> 1. Your team digs up fossils, about one every two days. Most are the kind you dig for. 2. With enough fossils of one kind, the lab brings it back (one at a time). 3. Place the egg in an enclosure and wait for it to hatch.</p>`);
    for (const sp of pool) {
      const have = ad.fossils[sp.id] || 0, need = fossilNeed(sp), can = have >= need && !L.work, dig = sp === focus;
      rows.push(`<div class="an-dino${dig ? ' on' : ''}"><div class="an-dhead"><button class="an-link" data-card="${esc(sp.id)}">${iconHtml(sp.id)}<b>${esc(sp.name)}</b></button>` +
        `<span class="small">🦴 ${Math.min(have, need)} of ${need}${have > need ? ` (+${have - need})` : ''}</span></div>` +
        `<div class="bar an-fbar"><i><em style="width:${Math.round(Math.min(1, have / need) * 100)}%;background:${have >= need ? '#5fb83a' : '#f4c430'}"></em></i></div><div class="an-dbtns">` +
        (dig ? '<span class="an-dig small">⛏ Digging for this</span>' : `<button class="btn sm" data-dig="${esc(sp.id)}">Dig for this</button>`) +
        (have >= need ? '' : `<button class="btn sm" data-buy="${esc(sp.id)}">Buy fossil ${CC.fmtMoney(fossilPrice(sp))}</button>`) +
        `<button class="btn sm${can ? ' primary' : ''}" data-rev="${esc(sp.id)}"${can ? '' : ' disabled'}>Bring back ${CC.fmtMoney(reviveCost(sp))}</button></div>` +
        (have >= need && L.work ? '<p class="dim small">Ready when the lab is free.</p>' : '') + '</div>');
    }
    const locked = ds.length - pool.length;
    if (locked) rows.push(`<p class="dim small">${locked} more dinosaur${locked > 1 ? 's unlock' : ' unlocks'} with research.</p>`);
    if (!ds.length) rows.push('<p class="dim">No dinosaurs known yet.</p>');
    return `<div class="an-lab">${rows.join('')}</div>`;
  }
  function labClick(e) {
    const b = e.target.closest('button'); if (!b || !ad || b.disabled) return;
    CC.sfx('click');
    if (b.dataset.card) { openCard(b.dataset.card, 'lab'); return; }
    if (b.dataset.hire) { ui.closePanel(); ui.openTray('staff'); return; }
    if (b.dataset.place != null) { const id = ad.lab.ready[+b.dataset.place]; if (id) { ui.closePanel(); CC.tools.set({ kind: 'egg', sp: id }); } return; }
    if (b.dataset.dig) { if (spOf(b.dataset.dig)) { ad.lab.focus = b.dataset.dig; ui.refreshPanel(); CC.save.soon(); } return; }
    if (b.dataset.buy) {
      const sp = spOf(b.dataset.buy);
      if (sp && CC.econ.spend(fossilPrice(sp), 'animals')) { ad.fossils[sp.id] = (ad.fossils[sp.id] || 0) + 1; CC.sfx('cash'); ui.refreshPanel(); CC.save.soon(); }
      return;
    }
    if (b.dataset.rev) {
      const sp = spOf(b.dataset.rev); if (!sp || ad.lab.work) return;
      const need = fossilNeed(sp); if ((ad.fossils[sp.id] || 0) < need) return;
      if (!CC.econ.spend(reviveCost(sp), 'animals')) return;
      ad.fossils[sp.id] -= need;
      const days = labDays(sp); ad.lab.work = { sp: sp.id, left: days, total: days };
      CC.news(`The lab started bringing back ${art(sp.name)} ${sp.name}. It takes about ${days} days.`, 'good');
      ui.refreshPanel(); CC.save.soon();
    }
  }
  function labWire(root) { const box = root.querySelector('.an-lab'); if (box && !box._anWired) { box._anWired = 1; box.onclick = labClick; } }
  function labInspect() {
    const was = paleo();
    return {
      sub: 'Digs up fossils and brings dinosaurs back to life.',
      html: labHtml(),
      wire: labWire,
      update(root) {
        labWire(root);
        const now = paleo(); if (now.n !== was.n) { ui.refreshPanel(); return; }   // someone was hired or left: redraw once
        const w = ad && ad.lab.work;
        if (w) { ui.liveBar(root, 'labw', 1 - w.left / w.total); ui.live(root, 'labd', daysLeft(w.left / now.mult)); }
      },
    };
  }
  /* Where dinosaurs come from: fly to the lab if there is one, else explain and offer to build it. */
  function openLab() {
    const o = W.objectsOfType('fossil_lab')[0];
    if (o) { CC.cam.set({ tx: o.x + 1.5, tz: o.z + 1.5 }); ui.inspect('object', o); return; }
    const d = W.DEFS.fossil_lab, ok = unlocked(d);
    ui.openPanel(() => ({
      title: 'Dinosaurs', sub: 'From the fossil lab',
      html: `<div class="an-wrap"><p>Dinosaurs can't be adopted. They are brought back to life in a <b>fossil lab</b>.</p>` +
        `<p class="an-how small">1. Build a fossil lab (${CC.fmtMoney(d.cost)}). 2. Your team digs up fossils. 3. The lab turns fossils into an egg. 4. Place the egg in a strong enclosure and wait for it to hatch.</p>` +
        (ok ? '' : `<p class="an-warn">🔒 Research "${esc(researchName(d.research))}" first. See Manage → Research.</p>`) + '</div>',
      actions: [ok ? { label: `Build a fossil lab (${CC.fmtMoney(d.cost)})`, primary: true, fn: () => { CC.tools.set({ kind: 'place', id: 'fossil_lab' }); ui.closePanel(); } } : null,
        { label: 'Back', fn: () => ui.openTray('animals') }],
    }), 'labintro');
  }

  /* ---------- object definitions: habitat items and the fossil lab ---------- */
  const hgeo = {};
  const hmesh = (id, build) => new THREE.Mesh(hgeo[id] || (hgeo[id] = LP().merge(build(LP().part))), LP().mat);
  const Bx = (w, h, d) => new THREE.BoxGeometry(w, h, d), Cy = (rt, rb, h, s = 7) => new THREE.CylinderGeometry(rt, rb, h, s);
  const Do = r => new THREE.DodecahedronGeometry(r, 0), Ic = (r, d = 0) => new THREE.IcosahedronGeometry(r, d);
  const Co = (r, h, s = 6) => new THREE.ConeGeometry(r, h, s), To = (r, t) => new THREE.TorusGeometry(r, t, 4, 8);
  const Hemi = r => new THREE.SphereGeometry(r, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2);
  const HABITAT = [
    { id: 'hab_cave', name: 'Rock cave', cost: 450, upkeep: 2, size: [2, 2], tags: ['shelter'], desc: 'A cool, shady den. Every animal likes somewhere to hide.',
      build: p => [p(Do(.95), '#8e8b85', 0, .55, -.1, 1.05, .8, 1), p(Do(.55), '#7d7a74', .6, .35, .3), p(Do(.45), '#a09d97', -.65, .3, .35),
        p(Bx(.6, .55, .2), '#2a241e', 0, .3, .8), p(Do(.22), '#6f8a2e', -.3, 1.05, -.2)] },
    { id: 'hab_hut', name: 'Wooden hut', cost: 350, upkeep: 2, size: [2, 2], tags: ['shelter'], desc: 'A snug hut with a straw roof.',
      build: p => [p(Bx(1.4, .08, 1.2), '#7a4e28', 0, .04, 0), p(Bx(1.3, .8, 1.1), '#a06a38', 0, .45, 0), p(Co(1.15, .7, 4).rotateY(Math.PI / 4), '#e2c070', 0, 1.2, 0),
        p(Bx(.45, .55, .06), '#3a2614', 0, .33, .56), p(Bx(.3, .2, .06), '#4aa3d8', .4, .6, .56)] },
    { id: 'hab_icecave', name: 'Ice cave', cost: 600, upkeep: 3, size: [2, 2], tags: ['shelter', 'cold'], research: 'enrich_shelters', desc: 'A frosty den for snow lovers.',
      build: p => [p(Ic(.95), '#dff0fa', 0, .5, -.05, 1.1, .75, 1), p(Ic(.45), '#bfe0f2', .6, .3, .35), p(Bx(.55, .5, .2), '#4a6a7a', 0, .28, .78), p(Co(.12, .4, 4), '#ffffff', -.5, .95, .1)] },
    { id: 'hab_wallow', name: 'Mud wallow', cost: 300, upkeep: 1, size: [2, 2], tags: ['shelter', 'mud'], research: 'enrich_shelters', rotatable: false, desc: 'A cool mud bath. Big animals love a good wallow.',
      build: p => [p(Cy(1.05, 1.05, .08, 9), '#5a4a30', 0, .04, 0), p(Cy(.8, .8, .1, 9), '#4a3a22', 0, .07, 0),
        ...[0, 1, 2, 3, 4].map(i => p(Do(.16), '#8e8b85', Math.cos(i * 1.3) * .95, .1, Math.sin(i * 1.3) * .95))] },
    { id: 'toy_ball', name: 'Big ball', cost: 60, tags: ['toy'], desc: 'Something to push around.',
      build: p => [p(Ic(.3, 1), '#e8481c', 0, .3, 0), p(Cy(.31, .31, .08, 10), '#f4c430', 0, .3, 0)] },
    { id: 'toy_logs', name: 'Log pile', cost: 80, tags: ['toy'], desc: 'Logs to climb, scratch and sniff.',
      build: p => [p(Cy(.14, .14, .9, 6).rotateZ(Math.PI / 2), '#7a5532', 0, .14, -.15), p(Cy(.14, .14, .9, 6).rotateZ(Math.PI / 2), '#8a6038', 0, .14, .15),
        p(Cy(.13, .13, .8, 6).rotateZ(Math.PI / 2), '#6b4a2a', 0, .38, 0)] },
    { id: 'toy_post', name: 'Scratching post', cost: 90, tags: ['toy'], research: 'enrich_toys', desc: 'Big cats and bears love a good scratch.',
      build: p => [p(Bx(.6, .1, .6), '#7a4e28', 0, .05, 0), p(Cy(.13, .15, 1.2, 6), '#c4a064', 0, .65, 0), p(Cy(.2, .2, .08, 6), '#7a4e28', 0, 1.28, 0)] },
    { id: 'toy_tire', name: 'Tire swing', cost: 120, tags: ['toy'], research: 'enrich_toys', desc: 'Swings, spins and bounces.',
      build: p => [p(Cy(.06, .07, 1.6, 5), '#7a5532', -.42, .8, 0), p(Cy(.06, .07, 1.6, 5), '#7a5532', .42, .8, 0), p(Bx(1, .1, .1), '#7a5532', 0, 1.6, 0),
        p(Bx(.03, .5, .03), '#c4b05a', 0, 1.33, 0), p(To(.22, .08), '#2a2a2a', 0, .85, 0)] },
    { id: 'toy_climb', name: 'Climbing frame', cost: 250, upkeep: 1, size: [2, 2], tags: ['toy'], research: 'enrich_toys', desc: 'Ropes and platforms for climbers like gorillas.',
      build: p => [...[[-.7, -.7], [.7, -.7], [-.7, .7], [.7, .7]].map(([x, z]) => p(Cy(.07, .08, 1.8, 5), '#8a6038', x, .9, z)),
        p(Bx(1.6, .1, 1.6), '#a06a38', 0, 1.2, 0), p(Bx(1.5, .06, .06), '#c4b05a', 0, .6, .7), p(Bx(.06, .06, 1.5), '#c4b05a', -.7, .7, 0), p(Bx(.03, 1.2, .03), '#c4b05a', .3, .6, .3)] },
    { id: 'hab_trough', name: 'Water trough', cost: 120, upkeep: 1, tags: ['water'], desc: 'Fresh drinking water.',
      build: p => [p(Bx(.8, .35, .45), '#7d7366', 0, .18, 0), p(Bx(.7, .04, .35), '#4aa3d8', 0, .34, 0)] },
    { id: 'hab_nest', name: 'Nest', cost: 50, tags: ['nest'], rotatable: false, desc: 'A cozy spot to lay eggs.',
      build: p => [p(Cy(.3, .3, .05, 8), '#8a6a3a', 0, .03, 0), p(To(.3, .1).rotateX(Math.PI / 2), '#a08050', 0, .1, 0),
        p(Ic(.1), '#f3eccf', -.08, .14, 0, 1, 1.3, 1), p(Ic(.1), '#f3eccf', .1, .14, .06, 1, 1.3, 1)] },
  ];
  for (const h of HABITAT) W.defineObject({
    id: h.id, name: h.name, desc: h.desc, cat: 'habitat', tab: 'habitat', cost: h.cost, upkeep: h.upkeep || 0, size: h.size || [1, 1],
    tags: h.tags, inEnclosure: 'only', blocks: false, rotatable: h.rotatable !== false, research: h.research || null, model: () => hmesh(h.id, h.build),
  });
  const labBuild = p => [
    p(Bx(2.9, .15, 2.9), '#b5afa2', 0, .075, 0),
    p(Bx(2.2, 1.3, 1.6), '#e8e2d0', 0, .8, -.5), p(Bx(2.22, .18, 1.62), '#3f8f2f', 0, 1.2, -.5),
    p(Hemi(.75), '#9ad8ff', .4, 1.45, -.5), p(Cy(.78, .78, .08, 10), '#6f7a82', .4, 1.47, -.5),
    p(Bx(.5, .8, .06), '#5a3a1c', -.5, .55, .32), p(Bx(.5, .35, .06), '#4aa3d8', .45, .85, .32), p(Bx(.9, .3, .06), '#f4c430', -.5, 1.65, .32),
    p(Cy(.03, .03, .6, 4), '#6f7a82', -.8, 1.75, -.9),
    p(Bx(.9, .2, .6), '#8b6640', .6, .25, .95),   // fossil on display out front
    p(Bx(.7, .06, .06), '#f3eccf', .6, .68, .95), p(Bx(.18, .14, .12), '#f3eccf', 1.02, .72, .95), p(Bx(.3, .04, .04), '#f3eccf', .12, .62, .95),
    ...[0, 1, 2].map(i => p(Bx(.04, .2, .25), '#f3eccf', .45 + i * .12, .56, .95)),
    p(Bx(.05, .3, .05), '#f3eccf', .4, .45, .95), p(Bx(.05, .3, .05), '#f3eccf', .8, .45, .95),
  ];
  W.defineObject({
    id: 'fossil_lab', name: 'Fossil lab', cat: 'building', tab: 'buildings', cost: 15000, upkeep: 80, size: [3, 3], needsPath: true,
    research: 'paleo', tags: ['lab'], desc: 'Digs up fossils and brings dinosaurs back to life.',
    model: () => hmesh('fossil_lab', labBuild), inspect: labInspect,
  });
  ui.addBuildTab({ id: 'habitat', name: 'Habitat', order: 35, items: W.objectItems(d => d.tab === 'habitat') });

  /* ---------- adopting (market) and placing eggs ---------- */
  function lockReason(sp) {
    if (sp.research && !CC.research.has(sp.research)) return 'Needs research';
    if (!CC.econ.sandbox() && sp.fame && CC.park && typeof CC.park.rating === 'number' && CC.park.rating < sp.fame) return `Needs ${sp.fame} star${sp.fame > 1 ? 's' : ''}`;
    return '';
  }
  /* The long version, for the species card. */
  function lockLong(sp) {
    const out = [];
    if (sp.research && !CC.research.has(sp.research)) out.push(`Research "${researchName(sp.research)}" first (Manage → Research).`);
    if (!CC.econ.sandbox() && sp.fame && CC.park && typeof CC.park.rating === 'number' && CC.park.rating < sp.fame)
      out.push(`Your zoo needs ${sp.fame} star${sp.fame > 1 ? 's' : ''}. It has ${(Math.round(CC.park.rating * 10) / 10).toFixed(1)} now.`);
    return out.join(' ');
  }
  function iconHtml(id) {
    let src = '';
    try { if (CC.models && CC.models.icon) src = CC.models.icon(id) || ''; } catch (e) { console.error(e); }
    return src ? `<img src="${src}" alt="">` : '<i class="gly">🐾</i>';
  }
  const GREEN = 0x6fdc5a, YELLOW = 0xffd23a, RED = 0xff6a5a;
  let peek = { key: '', at: 0, v: null };
  /* What would happen if this species (or its egg) went on this tile?
     { err } = can't go here, else { enc, score, color, text, warn (worth a toast after placing) }. */
  function placeCheck(hit, spId, eggMode) {
    const sp = spOf(spId); if (!sp) return { err: 'Unknown animal.' };
    const one = `${art(low(sp))} ${low(sp)}`, many = plural(low(sp));
    const enc = W.enclosureAt(hit.x, hit.z);
    if (!enc) return { err: eggMode ? 'Eggs go inside an enclosure. Fence one in first.' : `Put the ${low(sp)} inside an enclosure. Fence one in first.` };
    const kp = kindProblem(sp, enc), P = plural(sp.name);
    if (kp === 'cant') return { err: `${P} can't live in a tank. Pick an ordinary enclosure.` };
    if (kp === 'needs' && sp.habitat === 'tank') return { err: `${P} need an aquarium tank. Build one from Build → Enclosures → Special exhibits.` };
    const swims = canSwim(sp, enc);
    if (T.flooded(hit.x, hit.z) && (eggMode ? kindOf(enc) !== 'tank' : !swims)) return { err: eggMode ? "Can't put an egg in water." : `Can't put ${one} in water.` };
    if (!W.walkable(hit.x, hit.z, 'animal', eggMode ? kindOf(enc) === 'tank' : swims)) return { err: 'Something is in the way.' };
    const now = realNow(), key = enc.id + ':' + spId;
    if (peek.key === key && now - peek.at < .4 && peek.v.enc === enc) return peek.v;   // hovering: don't redo the sums on every mouse move
    const I = info(sp), s = A.suitability(enc, spId).find(x => x.sp === spId), score = s ? s.score : 0;
    const v = { enc, score, warn: '', color: score >= .7 ? GREEN : score >= .4 ? YELLOW : RED };
    v.text = `${enc.name}: ${pct(score)} right for ${many}` + (score < .7 && s && s.tips[0] ? `. ${s.tips[0]}` : score >= .7 ? '. Tap to drop the crate.' : '');
    let foe = null;
    for (const a of members(enc.id)) { const s2 = spOf(a.sp); if (s2 && (hostile(s2, sp) || hostile(sp, s2))) { foe = s2; break; } }
    const fNeed = fenceNeed(sp, enc);
    if (kp === 'needs') { v.warn = `${P} need ${KIND_A[sp.habitat]}. They won't be happy here.`; v.color = RED; }
    else if (enc.weakest < fNeed) { const fn = fenceName(fNeed); v.warn = `Fence too weak for ${one}. Use ${art(fn)} ${fn} or stronger.`; v.color = RED; }
    else if (foe) { v.warn = `${plural(sp.name)} and ${plural(low(foe))} will fight. Give them separate homes.`; v.color = RED; }
    else if (!eggMode && s && s.parts.space < 1) { v.warn = `Too crowded for another ${low(sp)}. Make ${enc.name} bigger.`; if (v.color === GREEN) v.color = YELLOW; }
    else if (kp === 'odd') { v.warn = `${P} don't need an aviary. An ordinary enclosure suits them better.`; if (v.color === GREEN) v.color = YELLOW; }
    else if (!gateTile(enc)) { v.warn = kindOf(enc) === 'tank' ? "Keepers can't reach this tank. Leave a dry square beside it." : "No gate: keepers can't get in. Add a gate to the fence."; if (v.color === GREEN) v.color = YELLOW; }
    if (v.warn) v.text = `${v.warn} (${pct(score)} right for ${many})`;
    if (eggMode && !v.warn) v.text = `${enc.name}: ${pct(score)} right for ${many}. Tap to place the egg.`;
    peek = { key, at: now, v };
    return v;
  }
  const tapped = (hit, s) => hit && !(s && s.start && (s.start.x !== hit.x || s.start.z !== hit.z));
  function placeHover(hit, spId, eggMode, idleText) {
    if (!hit) { CC.tools.outline(null); ui.hint(idleText); return; }
    const c = placeCheck(hit, spId, eggMode);
    CC.tools.outline({ x0: hit.x, z0: hit.z, x1: hit.x + 1, z1: hit.z + 1 }, c.err ? RED : c.color);
    ui.hint(c.err || c.text);
  }
  CC.tools.kinds.adopt = {
    label: t => spName(t.sp),
    costText: t => { const sp = spOf(t.sp); return t.free ? 'Free' : sp ? CC.fmtMoney(info(sp).price) : ''; },
    status: 'adopting animals',
    hover(hit, t) { placeHover(hit, t.sp, false, 'Tap inside an enclosure to drop off the crate.'); },
    up(hit, t, s) {
      if (!tapped(hit, s)) return;
      const sp = spOf(t.sp); if (!sp || !ad) return;
      const gi = t.free ? ad.grants.findIndex(g => g.sp === t.sp) : -1;
      if (t.free && gi < 0) { CC.tools.set(null); return; }   // the free one was already used
      const lock = t.free ? '' : lockReason(sp);   // a gift needs no research or stars
      if (lock) { ui.toast(lock === 'Needs research' ? `${sp.name} needs research first.` : `${sp.name} ${lock.toLowerCase()}.`, 'bad'); CC.sfx('error'); return; }
      const c = placeCheck(hit, t.sp, false);
      if (c.err) { ui.toast(c.err, 'bad'); CC.sfx('error'); return; }
      const price = t.free ? 0 : info(sp).price;
      if (price && !CC.econ.spend(price, 'animals')) return;
      const grant = t.free ? ad.grants.splice(gi, 1)[0] : null;
      const crate = addCrate(t.sp, hit.x + .5, hit.z + .5, pickSex(t.sp, c.enc.id), c.enc.id);
      peek.key = '';
      CC.sfx(price ? 'cash' : 'build'); if (c.warn) ui.toast(c.warn, 'bad');
      if (grant) floatAt('Free!', hit.x + .5, hit.z + .5, 'good');
      else if (!CC.econ.sandbox()) floatAt('-' + CC.fmtMoney(price), hit.x + .5, hit.z + .5, 'bad');
      const myAd = ad;
      if (CC.undo) CC.undo.push({ label: `Adopt ${low(sp)}`, undo() {
        if (!ad || ad !== myAd || !crates.includes(crate)) return;   // the crate already opened (or the park changed): nothing to take back
        removeCrate(crate); peek.key = '';
        if (grant) { ad.grants.unshift(grant); if (ui.refreshTray) ui.refreshTray(); } else CC.econ.earn(price, 'animals');
      } });
      if (grant) { if (!ad.grants.some(g => g.sp === t.sp)) CC.tools.set(null); if (ui.refreshTray) ui.refreshTray(); }
      CC.save.soon();
    },
    clear() { CC.tools.outline(null); ui.hint(''); },
  };
  CC.tools.kinds.egg = {
    label: t => `${spName(t.sp)} egg`, costText: () => 'Place it in an enclosure', status: 'hatching a dinosaur',
    hover(hit, t) { placeHover(hit, t.sp, true, 'Tap inside an enclosure to place the egg.'); },
    up(hit, t, s) {
      if (!tapped(hit, s) || !ad) return;
      const i = ad.lab.ready.indexOf(t.sp); if (i < 0) { CC.tools.set(null); return; }
      const c = placeCheck(hit, t.sp, true);
      if (c.err) { ui.toast(c.err, 'bad'); CC.sfx('error'); return; }
      const sp = spOf(t.sp), days = Math.min(info(sp).incubate, LAB_HATCH);
      ad.lab.ready.splice(i, 1);
      addEgg(t.sp, hit.x + .5, hit.z + .5, days, rnd() < .03, 'lab');
      CC.news(`The ${sp.name} egg is in ${c.enc.name}. It hatches in about ${days} days.`, 'good');
      if (c.warn) ui.toast(c.warn, 'bad');
      CC.sfx('build'); CC.tools.set(null); CC.save.soon();
    },
    clear() { CC.tools.outline(null); ui.hint(''); },
  };

  /* ---------- species cards: what an animal needs, before you buy ---------- */
  const DANGER = ['Gentle', 'Can be dangerous', 'Dangerous', 'Deadly'];
  const THEME = { animal: 'Animal', creature: 'Creature', dino: 'Dinosaur' };
  const listWords = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
  function fenceLine(I) {
    const fs = plainFences(), f = fenceFor(I.fence), nm = f.name.toLowerCase();
    const top = f.strength >= fs[fs.length - 1].strength;
    let t = I.fence <= 1 ? `${aName(nm)} is fine` : top ? `Needs ${art(nm)} ${nm}` : `Needs ${art(nm)} ${nm} or stronger`;
    if (I.fence > 1 && f.research && !CC.research.has(f.research)) t += ' (research it first)';
    return t + '.';
  }
  function foesOf(sp) {
    const out = [];
    for (const id of CC.SPECIES_ORDER || Object.keys(CC.SPECIES)) { const s2 = spOf(id); if (s2 && (hostile(s2, sp) || hostile(sp, s2))) out.push(plural(low(s2))); }
    return out;
  }
  function needRows(sp) {
    const I = info(sp), rows = [], row = (icon, label, text) => rows.push(`<div class="an-need"><i>${icon}</i><span><b>${label}</b>${text}</span></div>`);
    const hab = sp.habitat === 'tank' || sp.habitat === 'aviary' ? sp.habitat : '', tankSp = hab === 'tank';
    if (hab) {
      const act = exhibitAct(hab);
      row(tankSp ? '🐟' : '🪶', 'Home', `<b class="an-must">Needs ${KIND_A[hab]}.</b> ${tankSp ? "It can't live on land." : 'It needs room to fly under a net.'}` +
        (act.locked ? ` Research "${esc(act.locked)}" first.` : ' Find it in Build → Enclosures → Special exhibits.'));
    }
    const tw = tankSp ? [] : Object.entries(sp.terrain || {}).filter(([k, v]) => k !== 'water' && CC.T[k] != null && v >= .1).sort((a, b) => b[1] - a[1]).slice(0, 3);
    if (tw.length) row(tw.map(([k]) => `<img src="${(T.swatches || [])[CC.T[k]] || ''}" alt="">`).join(''), 'Ground',
      esc(tw.length === 1 ? CC.TYPES[CC.T[tw[0][0]]].name : `Mostly ${CC.TYPES[CC.T[tw[0][0]]].name.toLowerCase()}, with some ${listWords(tw.slice(1).map(([k]) => CC.TYPES[CC.T[k]].name.toLowerCase()))}`));
    const wf = (sp.terrain || {}).water || 0;
    if (!tankSp && (sp.needsWater || wf >= .1)) row('💧', 'Water', wf >= .3 ? 'A big pond. It lives in the water.' : sp.swim || wf >= .1 ? 'A pond to splash in.' : 'A pond or a water trough.');
    const pl = plantsFor(sp);
    if (!tankSp && pl.length && I.foliageWant > 0) row('🌿', 'Plants', esc(listWords(pl.slice(0, 3).map(d => d.name.toLowerCase())).replace(/^./, c => c.toUpperCase())) + (I.foliageWant >= .2 ? '. Lots of them.' : '.'));
    if (!tankSp && I.rocksWant > 0) row('🪨', 'Rocks', I.rocksWant >= .08 ? 'Likes plenty of rocks.' : 'A rock or two.');
    const [mn, mx] = I.group;
    row('👥', 'Friends', mx <= 1 ? 'Lives alone.' : mn <= 1 ? `Happy alone, or in a group of up to ${mx}.` : `Lives in groups of ${mn}–${mx}.`);
    row('📏', 'Room', `About ${I.space} squares each.`);
    if (hab) row('🚧', 'Walls', tankSp ? 'The glass tank keeps it safe. No fence or gate needed.' : 'The aviary net keeps it in.');
    else row('🚧', 'Fence', esc(fenceLine(I)));
    const thm = themeOf(sp);
    if (thm && !tankSp) row('✨', 'Loves', `${aName(thm)} theme. Happier there, and guests like it more. Not a must.`);
    row('🍖', 'Food', `${CC.fmtMoney(I.foodCost)} a day each. Keepers bring it.`);
    if (I.toys) row('🎾', 'Fun', 'Loves toys.');
    row(I.danger >= 2 ? '⚠️' : '🙂', 'Temper', DANGER[Math.min(3, I.danger)] + (I.danger >= 2 ? '. Guests run if it gets out.' : '.'));
    const foes = foesOf(sp);
    if (foes.length) row('⚔️', 'Keep apart from', esc(foes.length > 4 ? foes.slice(0, 4).join(', ') + ' and others' : listWords(foes)) + '.');
    if (sp.nocturnal) row('🌙', 'Sleep', 'Awake at night. It sleeps through the day, and that is fine. Guests love to see it up after dark.');
    row(I.kind === 'egg' ? '🥚' : '🍼', 'Babies', I.kind === 'egg' ? `Happy pairs lay eggs about every ${I.every} days.` : `Happy pairs have a baby about every ${I.every} days.`);
    const ev = sp.evolve && spOf(sp.evolve.to);
    if (ev) row('⭐', 'Evolves', `Into ${art(ev.name)} ${esc(ev.name)} at ${sp.evolve.age} days old, if happy.`);
    return rows.join('');
  }
  /* from: 'tray' (Animals tab), 'lab' (fossil lab), or '' (just close). */
  function speciesCard(spId, from) {
    const sp = spOf(spId); if (!sp) return null;
    const free = from === 'free' && ad ? ad.grants.filter(g => g.sp === spId) : [];
    if (from === 'free' && !free.length) from = 'tray';
    const I = info(sp), lock = sp.theme === 'dino' || free.length ? '' : lockLong(sp), buy = sp.buyable !== false && sp.theme !== 'dino';
    const own = list.filter(a => a.sp === spId).length;
    const html = `<div class="an-wrap an-cardp"><div class="an-hero">${iconHtml(spId)}<div><p>${esc(sp.desc || '')}</p>` +
      `<p class="an-price">${free.length ? `Free${free.length > 1 ? ' × ' + free.length : ''}` : buy ? CC.fmtMoney(I.price) : sp.theme === 'dino' ? 'From the fossil lab' : 'Evolved form'}${own ? ` <span class="dim small">· you have ${own}</span>` : ''}</p></div></div>` +
      (free.length ? `<p class="an-gift">🎁 Free: ${esc(free[0].why || 'a gift for your zoo')}. Place it in an enclosure whenever you like.</p>` : '') +
      (lock ? `<p class="an-warn">🔒 ${esc(lock)}</p>` : '') +
      (!buy && !free.length && sp.theme !== 'dino' ? '<p class="dim small">You can\'t adopt this one. It appears when its younger form grows up happy.</p>' : '') +
      `<p class="small an-h"><b>What it needs</b></p>${needRows(sp)}</div>`;
    const back = from === 'lab' ? { label: 'Back', fn: openLab } : from === 'tray' || from === 'free' ? { label: 'Back', fn: () => ui.openTray('animals') } : { label: 'Close', fn: () => ui.closePanel() };
    return {
      title: sp.name, sub: `${THEME[sp.theme] || ''}${sp.ctype ? ' · ' + sp.ctype + ' type' : ''}${sp.legendary ? ' · legendary' : ''}`, html,
      actions: [free.length ? { label: 'Place it (free)', primary: true, fn: () => {
        CC.tools.set({ kind: 'adopt', sp: spId, free: 1 }); ui.closePanel(); ui.hint('Tap inside an enclosure to drop off the crate.');
      } } : buy && !lock ? { label: `Adopt for ${CC.fmtMoney(I.price)}`, primary: true, fn: () => {
        CC.tools.set({ kind: 'adopt', sp: spId }); ui.closePanel(); ui.hint('Tap inside an enclosure to drop off the crate.');
      } } : null, back].filter(Boolean),
    };
  }
  function openCard(spId, from) { ui.openPanel(() => speciesCard(spId, from), 'species'); }
  A.card = openCard;
  /* The Animals tab, easy to browse however long the roster gets (110+): free ones first, then everything you can adopt
     right now (animals, then creatures, in species.js order), then the fossil lab, then what is still locked.
     A row of filter pills sits above the tiles (All / Animals / Creatures / Tanks and aviaries / Night); picking an animal
     is still one tap. ui.js has no slot for such a row, so it is slipped in above the tile grid whenever this tab draws
     and taken away when any other tab draws (a MutationObserver on the grid tells the two apart). */
  const HAB_TAG = { tank: ' · tank', aviary: ' · aviary' };
  const FILTERS = [
    { id: 'all', name: 'All', ok: () => true },
    { id: 'animal', name: 'Animals', ok: sp => sp.theme === 'animal' },
    { id: 'creature', name: 'Creatures', ok: sp => isCreature(sp) },
    { id: 'home', name: 'Tanks and aviaries', ok: sp => sp.habitat === 'tank' || sp.habitat === 'aviary' },
    { id: 'night', name: '🌙 Night', ok: sp => !!sp.nocturnal },
  ];
  let filt = 'all', trayMine = false, filtEl = null, filtWatch = null;
  const adoptable = () => { const sps = CC.SPECIES || {}; return (CC.SPECIES_ORDER || Object.keys(sps)).map(id => sps[id]).filter(sp => sp && sp.theme !== 'dino' && sp.buyable !== false); };
  function filterRow(show) {
    const grid = document.getElementById('toolGrid'); if (!grid || !grid.parentNode) return;
    if (!show) { if (filtEl) filtEl.style.display = 'none'; return; }
    if (!filtEl) {
      filtEl = document.createElement('div'); filtEl.className = 'an-filt';
      filtEl.onclick = e => {
        const b = e.target.closest('button'); if (!b || b.dataset.f === filt) return;
        filt = b.dataset.f; CC.sfx('click'); grid.scrollTop = 0;
        if (ui.refreshTray) ui.refreshTray();
      };
    }
    if (filtEl.parentNode !== grid.parentNode || filtEl.nextSibling !== grid) grid.parentNode.insertBefore(filtEl, grid);
    const all = adoptable();
    const sl = filtEl.scrollLeft;
    filtEl.innerHTML = FILTERS.map(f => { const n = all.filter(f.ok).length; return n || f.id === 'all' ? `<button data-f="${f.id}"${f.id === filt ? ' class="on"' : ''}>${f.name} <small>${n}</small></button>` : ''; }).join('');
    filtEl.style.display = ''; filtEl.scrollLeft = sl;   // keep the picked pill in view on a narrow phone
  }
  function watchTray() {
    if (filtWatch || typeof MutationObserver === 'undefined') return;
    const grid = document.getElementById('toolGrid'); if (!grid) return;
    filtWatch = new MutationObserver(() => { const mine = trayMine; trayMine = false; filterRow(mine); });
    filtWatch.observe(grid, { childList: true });
  }
  ui.addBuildTab({ id: 'animals', name: 'Animals', order: 40, items: () => {
    const sps = CC.SPECIES || {}, order = CC.SPECIES_ORDER || Object.keys(sps), out = [], locked = [], seen = new Set();
    watchTray(); trayMine = !!filtWatch;
    if (trayMine) setTimeout(() => { trayMine = false; }, 0);   // the grid redraw is seen first; this covers a call that draws nothing
    let F = FILTERS.find(f => f.id === filt) || FILTERS[0];
    if (!filtWatch || (F.id !== 'all' && !adoptable().some(F.ok))) { filt = 'all'; F = FILTERS[0]; }   // no filter row (or nothing left in it): show everything
    if (ad) for (const g of ad.grants) {   // gifts always show, whatever the filter
      const sp = sps[g.sp]; if (!sp || seen.has(g.sp)) continue; seen.add(g.sp);
      const n = ad.grants.filter(x => x.sp === g.sp).length, id = g.sp;
      out.push({ tool: { kind: 'adopt', sp: id, free: 1 }, name: sp.name + (n > 1 ? ' × ' + n : ''), sub: '🎁 Free: ' + (g.why || 'a gift'), icon: iconHtml(id), pick: () => openCard(id, 'free') });
    }
    const themes = ['animal', 'creature'];
    for (const id of order) { const sp = sps[id]; if (sp && sp.theme !== 'dino' && !themes.includes(sp.theme)) themes.push(sp.theme); }   // any theme added later still shows
    for (const theme of themes) for (const id of order) {
      const sp = sps[id]; if (!sp || sp.theme !== theme || sp.buyable === false || !F.ok(sp)) continue;
      const lock = lockReason(sp);   // locked ones still open their card, so the lock sits in the price line instead of blocking the tap
      (lock ? locked : out).push({ tool: { kind: 'adopt', sp: id }, name: sp.name, sub: (lock ? '🔒 ' + lock : CC.fmtMoney(info(sp).price)) + (HAB_TAG[sp.habitat] || '') + (sp.nocturnal ? ' 🌙' : ''), icon: iconHtml(id), pick: () => openCard(id, 'tray') });
    }
    if (F.id === 'all' && dinos().length) out.push({ tool: { kind: 'none' }, name: 'Dinosaurs', sub: 'From the fossil lab', icon: '<i class="gly">🦴</i>', pick: openLab });
    return out.concat(locked);
  } });

  /* ---------- panels ---------- */
  /* Shortcut buttons: each inspector render refills fixActs; a button carries its index. */
  function fixRow(f) {
    const btns = f.acts.map(a => `<button class="btn sm${a.locked ? ' an-off' : ''}" data-fix="${fixActs.push(a) - 1}">${esc(a.label)}</button>`).join('');
    return `<div class="an-fix"><i>${f.icon}</i><span>${esc(f.text)}</span>${btns ? `<div class="an-fbtns">${btns}</div>` : ''}</div>`;
  }
  function runFix(a) {
    if (!a) return;
    if (a.locked) { ui.toast(`Research "${a.locked}" first. See Manage → Research.`, 'bad'); CC.sfx('error'); return; }
    CC.sfx('click');
    if (a.lab) { openLab(); return; }
    if (a.tray) { ui.closePanel(); ui.openTray(a.tray); if (a.hint) ui.toast(a.hint, ''); return; }
    if (a.size) CC.tools.setSize(a.size);
    CC.tools.set(a.tool); ui.closePanel();
    if (a.hint) { ui.hint(a.hint); ui.toast(a.hint, ''); }
  }
  function panelClick(e) {
    const f = e.target.closest('[data-fix]'); if (f) { runFix(fixActs[+f.dataset.fix]); return; }
    const c = e.target.closest('[data-card]'); if (c) { CC.sfx('click'); openCard(c.dataset.card, ''); return; }
    const b = e.target.closest('[data-a]'); if (!b) return;
    const a = byId.get(+b.dataset.a); if (!a) return;
    CC.cam.set({ tx: a.x, tz: a.z }); ui.inspect('animal', a);
  }
  const wireWrap = root => { const w = root.querySelector('.an-wrap'); if (w) w.onclick = panelClick; };
  const shortStatus = a => a.escaped ? '❗ Escaped' : a.sick ? '🤒 Sick' : a.hunger > .8 ? '🍖 Hungry' : a.st === 'sleep' ? '💤 Asleep' : `${a.happy >= .7 ? '😀' : a.happy >= .4 ? '🙂' : '☹️'} ${Math.round(a.happy * 100)}%`;
  const row = a => `<button class="an-row" data-a="${a.id}"><b>${esc(a.name)}${a.shiny ? ' ✨' : ''}</b><span>${esc(spName(a.sp))}${a.baby ? ' (baby)' : ''}</span><em>${esc(shortStatus(a))}</em></button>`;
  const homeName = a => { if (a.escaped) return 'Escaped!'; const e = W.encById.get(a.home); return e ? e.name : 'Nowhere'; };
  const ageText = a => `${a.age} day${a.age === 1 ? '' : 's'}${a.baby ? ' (baby)' : ''}`;
  const sellPrice = (a, sp) => Math.round(info(sp).price * .4 * (a.baby ? .6 : 1) * (a.shiny ? 1.5 : 1));
  function complaint(k, s, sp) {
    switch (k) {
      case 'company': return s.foe && spOf(s.foe) ? `Doesn't feel safe with the ${plural(low(spOf(s.foe)))}.` : "Doesn't like the neighbours.";
      case 'space': return 'Feels cramped.';
      case 'food': return 'Worried about food.';
      case 'terrain': return 'Misses the ground back home.';
      case 'social': return s.n < info(sp).group[0] ? 'Lonely.' : 'Too many of its own kind here.';
      case 'water': return 'Thirsty. Needs water.';
      case 'clean': return 'Its home is dirty.';
      case 'shelter': return 'Wants somewhere to hide.';
      case 'toys': return 'Bored. Wants a toy.';
      case 'plants': return 'Misses the plants from home.';
      case 'exhibit': return sp.habitat ? `Needs ${KIND_A[sp.habitat] || 'a different home'}.` : 'This is the wrong kind of home.';
      default: return 'Wants a few rocks.';
    }
  }
  /* One line on how the animal feels right now. */
  function thought(a) {
    const sp = spOf(a.sp); if (!sp) return '';
    if (a.escaped) return info(sp).danger >= 2 ? '❗ Free! Guests had better watch out.' : '❗ Out of the enclosure and exploring!';
    if (a.sick) return '🤒 Feeling sick. A vet can help.';
    const st = ad && ad.encs[a.home];
    if (a.hunger > .8) return st && st.food <= .02 ? '🍖 Hungry, and the food is all gone!' : '🍖 Hungry!';
    if (a.st === 'sleep') return sp.nocturnal && !darkNow() ? '💤 Fast asleep. It wakes up when it gets dark.' : '💤 Sleeping. Zzz…';
    if (a.st === 'push' || a.wantOut) return '❗ Trying to get out!';
    if (a.energy < .2) return '🥱 Sleepy.';
    const s = suitOf(a), face = a.happy >= .7 ? '😀' : a.happy >= .4 ? '🙂' : '☹️';
    if (s) {
      let worst = null, wv = .5;
      if (s.parts.exhibit === 0) return `☹️ ${complaint('exhibit', s, sp)}`;
      for (const k of PARTS) if (s.parts[k] < wv) { wv = s.parts[k]; worst = k; }
      if (worst) return `${face} ${complaint(worst, s, sp)}`;
      if (a.happy > .75) {
        if (sp.nocturnal && darkNow()) return '🌙 Wide awake and loving the night.';
        if (s.parts.theme) return '😀 Loves the theme of this place!';
        if (s.parts.terrain > .85 && s.parts.plants >= .9) return '😀 Feels right at home here.';
        return '😀 Very happy here!';
      }
    }
    return a.happy > .5 ? '🙂 Doing fine.' : '☹️ Not very happy.';
  }
  /* The single most useful thing the player could do for this animal, as a row with a shortcut button. */
  function topFix(a) {
    if (a.escaped) return { icon: '🧑‍🌾', text: 'Keepers catch escaped animals and bring them home.', acts: [{ label: 'Hire a keeper', tray: 'staff' }] };
    if (a.sick) return { icon: '🩺', text: 'Vets treat sick animals. Without one it gets worse.', acts: [{ label: 'Hire a vet', tray: 'staff' }] };
    const enc = W.encById.get(a.home); if (!enc) return null;
    const s = A.suitability(enc).find(x => x.sp === a.sp);
    return s && s.fixes.length ? s.fixes[0] : null;
  }
  const evoProg = (a, ev) => .7 * Math.min(1, a.age / Math.max(1, ev.age || 1)) + .3 * Math.min(1, a.happy / Math.max(.01, ev.happy || .01));
  function evoText(a, ev) {
    const to = spName(ev.to), left = (ev.age || 0) - a.age;
    if (a.baby) return `Grows up first, then can evolve into ${art(to)} ${to}.`;
    if (left > 0) return `Evolves into ${art(to)} ${to} in ${left} day${left === 1 ? '' : 's'}, if happy.`;
    if (a.happy < (ev.happy || 0)) return `Old enough to become ${art(to)} ${to}. Needs to be ${pct(ev.happy)} happy.`;
    return `⭐ Ready to evolve into ${art(to)} ${to}!`;
  }

  CC.inspectors.animal = a => {
    if (!a || byId.get(a.id) !== a) return null;
    const sp = spOf(a.sp); if (!sp) return null;
    fixActs = [];
    const ev = sp.evolve && spOf(sp.evolve.to) ? sp.evolve : null, fix = topFix(a), key = fix ? fix.text : '';
    let html = `<div class="an-wrap"><p class="an-thought" data-live="th">${esc(thought(a))}</p>` + (fix ? fixRow(fix) : '') +
      ui.bar('Happiness', a.happy, 'hap') + ui.bar('Food', 1 - a.hunger, 'food') + ui.bar('Energy', a.energy, 'en') + ui.bar('Health', a.hp, 'hp') +
      ui.stat('Home', esc(homeName(a)), 'home') + ui.stat('Age', esc(ageText(a)), 'age');
    if (ev) html += ui.bar('Evolution', evoProg(a, ev), 'evo') + `<p class="dim small" data-live="evt">${esc(evoText(a, ev))}</p>`;
    html += `<p class="dim small">${esc(sp.desc || '')} <button class="an-link" data-card="${esc(sp.id)}">What ${esc(plural(low(sp)))} need</button></p></div>`;
    const refund = sellPrice(a, sp);
    return {
      title: a.name + (a.shiny ? ' ✨' : ''),
      sub: `${a.baby ? 'Baby ' + low(sp) : sp.name}${sp.legendary ? ' (legendary)' : ''} · ${a.sex === 'f' ? 'female' : 'male'}`,
      html,
      actions: [
        { label: 'Follow', primary: true, fn: () => {
          following = a; CC.cam.set({ tx: a.x, tz: a.z, dist: Math.min(CC.cam.dist, 14) });
          if (CC.cam.follow) CC.cam.follow(a.getPos);
        } },
        { label: 'Rename', fn: () => { const n = prompt('Name this animal', a.name); if (n != null && n.trim()) { a.name = n.trim().slice(0, 18); ui.refreshPanel(); CC.save.soon(); } } },
        { label: `Sell (+${CC.fmtMoney(refund)})`, fn: () => {
          if (!confirm(`Sell ${a.name} the ${sp.name} for ${CC.fmtMoney(refund)}?`)) return;
          CC.econ.earn(refund, 'animals'); floatAt('+' + CC.fmtMoney(refund), a.x, a.z, 'money'); removeAnimal(a); CC.sfx('cash'); ui.closePanel(); CC.save.soon();
        } },
      ],
      wire: wireWrap,
      update(root) {
        if (byId.get(a.id) !== a) return;
        const f2 = topFix(a); if ((f2 ? f2.text : '') !== key || a.sp !== sp.id) { ui.refreshPanel(); return; }   // the advice changed: redraw once
        ui.live(root, 'th', esc(thought(a)));
        ui.liveBar(root, 'hap', a.happy); ui.liveBar(root, 'food', 1 - a.hunger); ui.liveBar(root, 'en', a.energy); ui.liveBar(root, 'hp', a.hp);
        ui.live(root, 'home', esc(homeName(a))); ui.live(root, 'age', esc(ageText(a)));
        if (ev) { ui.liveBar(root, 'evo', evoProg(a, ev)); ui.live(root, 'evt', esc(evoText(a, ev))); }
      },
    };
  };

  /* Problems with the enclosure itself (not one species): [{ text, act }] */
  function encWarnings(e, res) {
    const out = []; let needF = 0, needSp = null;
    for (const a of res) { const sp = spOf(a.sp), f = sp ? fenceNeed(sp, e) : 0; if (f > needF) { needF = f; needSp = sp; } }
    if (needSp && e.weakest < needF) { const fn = fenceName(needF); out.push({ text: `The fence is too weak for the ${plural(low(needSp))}. They need ${art(fn)} ${fn} or stronger.`, act: { label: 'Fences', tray: 'fences', hint: 'Draw the stronger fence right over the old one.' } }); }
    const broken = brokenCount(e);
    if (broken) out.push({ text: `${broken} fence section${broken > 1 ? 's are' : ' is'} broken! Maintenance workers fix fences.`, act: { label: 'Hire maintenance', tray: 'staff' } });
    if (kindOf(e) !== 'tank' ? !gateTile(e) : res.length && !gateTile(e)) out.push(kindOf(e) === 'tank' ? { text: "Keepers can't reach this tank. Clear a dry square beside the glass.", act: { label: 'Bulldozer', tool: { kind: 'bulldoze' } } } :
      { text: "No gate, so keepers and vets can't get in.", act: keeperAct(false) });
    return out;
  }
  /* For an empty enclosure: the animals it would suit best as it stands. */
  function bestFor(e) {
    const out = [];
    for (const id of CC.SPECIES_ORDER || []) {
      const sp = spOf(id); if (!sp || sp.buyable === false || sp.theme === 'dino' || kindProblem(sp, e) || lockReason(sp) || e.weakest < fenceNeed(sp, e)) continue;
      const s = A.suitability(e, id)[0]; if (s) out.push([s.score, sp]);
    }
    return out.sort((a, b) => b[0] - a[0]).slice(0, 3);
  }
  CC.inspectors.enclosure = e => {
    if (!e || W.encById.get(e.id) !== e || !ad) return null;
    fixActs = [];
    const res = members(e.id), st = encState(e.id), suit = A.suitability(e), warns = encWarnings(e, res);
    const groups = new Map(); for (const a of res) { let g = groups.get(a.sp); if (!g) groups.set(a.sp, g = []); g.push(a); }
    const eg = eggs.filter(x => inEnc(e, x)).length, cr = crates.filter(c => c.enc === e.id).length;
    const sig = () => A.suitability(e).map(s => s.sp + s.n + s.tips.join('') + s.extras.length + s.note).join('|') + encWarnings(e, members(e.id)).length + (e.tunnel === true ? 't' : '');
    const kind = kindOf(e), kindText = kind === 'tank' ? 'Aquarium tank' : kind === 'aviary' ? 'Aviary' : '';
    const key = sig();
    let html = '<div class="an-wrap">' + warns.map(w => `<div class="an-warn an-fix"><i>⚠️</i><span>${esc(w.text)}</span><div class="an-fbtns"><button class="btn sm" data-fix="${fixActs.push(w.act) - 1}">${esc(w.act.label)}</button></div></div>`).join('');
    if (!res.length) {
      const best = cr ? [] : bestFor(e);
      html += cr ? '<p class="dim small">A crate is being opened…</p>' : `<p class="small">Nobody lives here yet. ${kind === 'tank' ? 'A tank is for swimmers that need one. Look for "tank" under the price.' : kind === 'aviary' ? 'An aviary is for birds and other flyers. Look for "aviary" under the price.' : 'Pick an animal, then tap inside this enclosure.'}</p>`;
      if (best.length) html += '<p class="small an-h"><b>Good for right now</b></p>' + best.map(([sc, sp]) =>
        `<button class="an-row" data-card="${esc(sp.id)}">${iconHtml(sp.id)}<b>${esc(sp.name)}</b><em class="an-${scoreCls(sc)}">${pct(sc)} · ${homeWord(sc)}</em></button>`).join('');
      html += `<div class="an-fbtns an-big"><button class="btn sm primary" data-fix="${fixActs.push({ label: 'Pick an animal', tray: 'animals' }) - 1}">Pick an animal</button></div>`;
    }
    suit.forEach((s, i) => {
      const sp = spOf(s.sp), baby = babyText(e, sp, groups.get(s.sp) || []);
      html += `<div class="an-sp"><div class="an-shead">${iconHtml(s.sp)}<div class="an-sname"><b>${esc(plural(sp.name))} (${s.n})</b>` +
        `<small data-live="bb${i}">${esc(baby)}</small></div>` +
        `<div class="an-score an-${scoreCls(s.score)}" data-live="sc${i}"><b>${pct(s.score)}</b><span>${homeWord(s.score)}</span></div></div>` +
        ui.bar('Home', s.score, 's' + i) +
        (s.fixes.length ? s.fixes.map(fixRow).join('') : '<p class="an-love small">💚 They love it here!</p>') +
        (s.parts.theme ? `<p class="an-love small">✨ They love the ${esc(e.theme)} theme. Guests do too.</p>` : '') +
        (s.note ? `<p class="an-note small">${esc(s.note)}</p>` : '') +
        (sp.nocturnal ? '<p class="an-note small">🌙 Awake at night. They sleep through the day, and that is fine.</p>' : '') +
        (s.extras.length ? s.extras.map(x => fixRow(x).replace('an-fix', 'an-fix an-extra')).join('') : '') +
        `<details><summary class="small">All the details</summary>${DETAILS.filter(k => s.parts[k] != null).map(k => ui.bar(PART_NAMES[k], s.parts[k])).join('')}</details></div>`;
    });
    html += '<div class="an-sp">' + (kindText ? ui.stat('Kind', kindText + (e.theme ? ` · ${esc(e.theme)} theme` : '')) : e.theme ? ui.stat('Theme', esc(e.theme)) : '') +
      ui.stat('Size', `${e.area} squares${e.water && kind !== 'tank' ? ` (${e.water} water)` : ''}`) + ui.bar('Food', st.food, 'food') + ui.bar('Cleanliness', cleanOf(e), 'clean') + (eg ? ui.stat('Eggs', eg) : '') +
      (e.tunnel === true ? '<p class="an-love small">🌊 Underwater tunnel: guests walk right through the water, so everyone living here draws a bigger crowd.</p>' : '') + '</div>';
    if (res.length) html += `<p class="small an-h"><b>Who lives here</b></p><div class="an-list">${res.map(row).join('')}</div>`;
    html += '</div>';
    return {
      title: e.name, sub: `${kindText ? kindText + ' · ' : ''}${res.length} resident${res.length === 1 ? '' : 's'} · ${e.area} squares`, html,
      actions: [res.length ? { label: 'Add an animal', fn: () => ui.openTray('animals') } : null,
        { label: 'Rename', fn: () => { const n = prompt('Name this enclosure', e.name); if (n != null) { W.renameEnclosure(e, n); ui.refreshPanel(); CC.save.soon(); } } }].filter(Boolean),
      wire: wireWrap,
      update(root) {
        const s2 = ad && ad.encs[e.id]; if (!s2 || W.encById.get(e.id) !== e) return;
        if (sig() !== key) { ui.refreshPanel(); return; }   // something was fixed, or someone moved in: redraw once
        ui.liveBar(root, 'food', s2.food); ui.liveBar(root, 'clean', cleanOf(e));
        const mm = new Map(); for (const a of members(e.id)) { let g = mm.get(a.sp); if (!g) mm.set(a.sp, g = []); g.push(a); }
        A.suitability(e).forEach((s, i) => {
          ui.liveBar(root, 's' + i, s.score); ui.live(root, 'sc' + i, `<b>${pct(s.score)}</b><span>${homeWord(s.score)}</span>`);
          const el = root.querySelector(`[data-live="sc${i}"]`); if (el) el.className = 'an-score an-' + scoreCls(s.score);
          ui.live(root, 'bb' + i, esc(babyText(e, spOf(s.sp), mm.get(s.sp) || [])));
        });
      },
    };
  };

  CC.inspectors.egg = e => {
    if (!e || !eggs.includes(e)) return null;
    const sp = spOf(e.sp), inside = () => !!W.enclosureAt(tileOf(e.x), tileOf(e.z));
    const total = () => Math.max(e.total || 0, e.days, 1), was = inside();
    const left = () => daysLeft(e.days / (e.src === 'lab' ? labMult() : 1));
    return {
      title: `${sp ? sp.name : 'Mystery'} egg`, sub: e.shiny ? 'It sparkles a little…' : 'Keep it safe and warm.',
      html: `<div class="an-wrap">${was ? '' : '<p class="an-warn">Eggs only hatch inside an enclosure. Build a fence around it.</p>'}` +
        ui.bar('Hatching', 1 - e.days / total(), 'egb') + `<p class="an-days" data-live="egd">🥚 ${left()}</p>` +
        (sp ? `<p class="dim small">${esc(sp.desc || '')} <button class="an-link" data-card="${esc(sp.id)}">What ${esc(plural(low(sp)))} need</button></p>` : '') + '</div>',
      wire: wireWrap,
      update(root) {
        if (inside() !== was) { ui.refreshPanel(); return; }
        ui.liveBar(root, 'egb', 1 - e.days / total()); ui.live(root, 'egd', `🥚 ${left()}`);
      },
    };
  };

  function managePanel() {
    const total = Object.keys(CC.SPECIES || {}).length, dex = (CC.save.data.dex || []).length;
    const th = { animal: 0, creature: 0, dino: 0 };
    for (const a of list) { const sp = spOf(a.sp); if (sp && th[sp.theme] != null) th[sp.theme]++; }
    const sorted = list.slice().sort((x, y) => spName(x.sp).localeCompare(spName(y.sp)) || x.name.localeCompare(y.name));
    const fossils = ad ? Object.values(ad.fossils).reduce((s, v) => s + v, 0) : 0;
    let html = ui.stat('Residents', list.length) + ui.stat('Animals · creatures · dinosaurs', `${th.animal} · ${th.creature} · ${th.dino}`) +
      ui.bar('Zoodex', total ? dex / total : 0) + `<p class="dim small">Zoodex: ${dex} of ${total} species collected across all your parks.</p>`;
    if (eggs.length) html += ui.stat('Eggs', eggs.length);
    if (crates.length) html += ui.stat('Crates arriving', crates.length);
    if (fossils) html += ui.stat('Fossils', fossils);
    html = `<div class="an-wrap">${html}<div class="an-list">${sorted.map(row).join('') || '<p class="dim">No residents yet. Pick some from Build → Animals.</p>'}</div></div>`;
    return {
      title: 'Animals', sub: S.park ? S.park.name : '', wide: true, html,
      wire: wireWrap,
    };
  }
  ui.addManage({ id: 'animals', name: 'Animals', icon: '🦁', order: 40, open: () => ui.openPanel(managePanel, 'animals') });

  const css = document.createElement('style');
  css.textContent = `
.an-thought{font-size:15px;background:#fffaf0;border:2px solid #d8c49a;border-radius:8px;padding:7px 9px;margin:4px 0 8px}
.an-warn{background:#ffe1d6;border:2px solid #d9452b;border-radius:8px;padding:6px 8px;margin:4px 0;font-size:13px}
.an-sp{border-top:2px dashed #d8c49a;padding-top:8px;margin-top:8px}
.an-sp details{margin:4px 0}.an-sp summary{cursor:pointer;color:#6b5434;padding:6px 0}
.an-shead{display:flex;align-items:center;gap:8px;margin-bottom:4px}
.an-shead>img,.an-row>img,.an-link>img{width:40px;height:40px;object-fit:contain;flex:none}
.an-sname{flex:1;min-width:0;display:flex;flex-direction:column}.an-sname small{color:#6b5434;font-size:12px;line-height:1.25}
.an-score{flex:none;display:flex;flex-direction:column;align-items:center;min-width:76px;border-radius:10px;padding:3px 8px;border:2px solid;line-height:1.15}
.an-score b{font-size:22px}.an-score span{font-size:11px;font-weight:700;white-space:nowrap}
.an-good{background:#e2f6d3;border-color:#5fb83a;color:#2f6b1a}.an-ok{background:#fff3c4;border-color:#e0ac1a;color:#7a5a08}.an-poor{background:#ffe1d6;border-color:#d9452b;color:#8a2a16}
em.an-good,em.an-ok,em.an-poor{border-radius:6px;padding:2px 6px;border:0}
.an-fix{display:flex;align-items:center;gap:8px;background:#fffaf0;border:2px solid #d8c49a;border-radius:8px;padding:6px 8px;margin:5px 0;font-size:13px;line-height:1.3}
.an-fix.an-warn{background:#ffe1d6;border-color:#d9452b}
.an-fix>i{flex:none;width:28px;text-align:center;font-style:normal;font-size:20px;line-height:1}
.an-fix>i img,.an-need>i img{width:28px;height:28px;border-radius:5px;border:1px solid #6b5434;display:block}
.an-fix>span{flex:1;min-width:0}
.an-fbtns{flex:none;display:flex;flex-direction:column;gap:4px}.an-fbtns .btn{min-height:36px;white-space:nowrap}
.an-fbtns.an-big{flex-direction:row;justify-content:center;margin:8px 0}.an-fbtns.an-big .btn{min-height:44px;padding-left:18px;padding-right:18px}
.btn.an-off{opacity:.55}
.an-love{color:#2f6b1a;margin:6px 0}.an-note{color:#6b5434;margin:6px 0}.an-must{display:inline!important;font-size:13px!important;text-transform:none!important;letter-spacing:0!important;color:#8a2a16!important}
.an-fix.an-extra{border-style:dashed;background:#f6f1ff;border-color:#b9a6e0}
.an-gift{background:#e2f6d3;border:2px solid #5fb83a;border-radius:8px;padding:6px 8px;margin:4px 0;font-size:13px}.an-h{margin:10px 0 4px}
.an-list{display:flex;flex-direction:column;gap:4px;margin:6px 0}
.an-row{display:flex;gap:8px;align-items:center;text-align:left;font:inherit;font-size:14px;background:#fffaf0;border:2px solid #d8c49a;border-radius:8px;padding:6px 8px;cursor:pointer;color:inherit;min-height:44px;width:100%;margin:3px 0}
.an-list .an-row{margin:0}
.an-row span{color:#6b5434;font-size:13px}.an-row em{margin-left:auto;font-size:12px;font-style:normal;color:#6b5434;white-space:nowrap}
.an-link{font:inherit;color:#1d5fa8;background:none;border:0;padding:4px 0;text-decoration:underline;cursor:pointer;display:inline-flex;align-items:center;gap:6px;text-align:left}
.an-hero{display:flex;gap:10px;align-items:center;margin-bottom:6px}
.an-hero>img,.an-hero>.gly{width:96px;height:96px;flex:none;object-fit:contain;background:#fffaf0;border:2px solid #d8c49a;border-radius:12px}
.an-hero p{margin:0 0 4px;font-size:13px;line-height:1.35}.an-price{font-size:18px!important;font-weight:700}
.an-need{display:flex;align-items:center;gap:8px;padding:5px 0;border-bottom:1px dashed #d8c49a;font-size:13px;line-height:1.3}
.an-need>i{flex:none;min-width:30px;display:flex;gap:2px;justify-content:center;font-style:normal;font-size:20px}
.an-need>span{flex:1;min-width:0}.an-need b{display:block;font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:#6b5434}
.an-days{font-size:16px;font-weight:700;margin:4px 0 8px}
.an-how{background:#eef6ff;border:2px solid #9cc0e8;border-radius:8px;padding:6px 8px;margin:6px 0;line-height:1.4}
.an-card{background:#fffaf0;border:2px solid #d8c49a;border-radius:8px;padding:4px 8px;margin:6px 0}
.an-lrow{display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:5px 0;border-bottom:1px dashed #d8c49a}
.an-lrow>span{flex:1 1 100px}
.an-dino{border:2px solid #d8c49a;border-radius:8px;padding:6px 8px;margin:6px 0;background:#fffaf0}.an-dino.on{border-color:#5fb83a;background:#f2fbe9}
.an-dhead{display:flex;align-items:center;justify-content:space-between;gap:8px}
.an-fbar{margin:2px 0 6px}.an-fbar i{flex:1}
.an-dbtns{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.an-dbtns .btn{min-height:36px}.an-dig{color:#2f6b1a;font-weight:700;padding:0 4px}
.an-lab .btn[disabled]{opacity:.45;cursor:default}
.an-filt{flex:none;display:flex;gap:5px;overflow-x:auto;padding:0 2px 6px;-webkit-overflow-scrolling:touch;scrollbar-width:none}
.an-filt::-webkit-scrollbar{display:none}
.an-filt button{flex:none;white-space:nowrap;min-height:36px;padding:4px 11px;border:2px solid #6b5434;border-radius:999px;background:#fffaf0;color:inherit;cursor:pointer;font:800 13px Nunito,sans-serif}
.an-filt button.on{background:#f4c430}
.an-filt small{font-weight:700;opacity:.65}`;
  document.head.appendChild(css);

  /* ---------- jobs for staff ---------- */
  A.jobs = () => {
    const out = []; if (!ad || !loaded) return out;
    const mm = membersMap(), now = hourNow();
    for (const enc of W.enclosures) {
      const gate = gateTile(enc); if (!gate) continue;   // no gate: staff can't get in (the enclosure panel says so)
      const mem = mm.get(enc.id), st = ad.encs[enc.id];
      if (mem && mem.length && st && st.food < .5)
        out.push({ key: 'feed:' + enc.id, type: 'feed', role: 'keeper', x: gate[0], z: gate[1], pri: st.food < .15 ? 3 : st.food < .3 ? 2 : 1, time: 1, enc: enc.id });
      if (st && st.dung.length && kindOf(enc) === 'tank') { st.dung = []; dungDirty = true; }   // became a tank: the filter takes care of it
      if (st && st.dung.length) {
        const d = st.dung[0], dx = tileOf(d[0]), dz = tileOf(d[1]), okT = !T.flooded(dx, dz) && !W.blocked(dx, dz);
        const n = st.dung.length;
        out.push({ key: 'clean:' + enc.id, type: 'clean', role: 'keeper', x: okT ? dx : gate[0], z: okT ? dz : gate[1], pri: n >= 8 ? 3 : n >= 4 ? 2 : 1, time: Math.min(3, .5 + n * .15), enc: enc.id });
      }
    }
    for (const a of list) {
      const sp = spOf(a.sp); if (!sp) continue;
      const tx = tileOf(a.x), tz = tileOf(a.z);
      if (a.escaped && !(a.noRoom > now))
        out.push({ key: 'recapture:' + a.id, type: 'recapture', role: 'keeper', x: tx, z: tz, pri: info(sp).danger >= 2 ? 3 : 2, time: 1, animal: a.id, guardOk: true });
      if (a.sick) {
        let x = tx, z = tz;
        if (!a.escaped) {
          const enc = W.encById.get(a.home), gate = enc && gateTile(enc); if (!gate) continue;
          if (kindOf(enc) === 'tank' || T.flooded(tx, tz) || W.blocked(tx, tz)) { x = gate[0]; z = gate[1]; }
        }
        out.push({ key: 'heal:' + a.id, type: 'heal', role: 'vet', x, z, pri: a.hp < .4 ? 3 : 2, time: 1.5, animal: a.id });
      }
    }
    return out;
  };
  A.doJob = (job, worker) => {
    if (!ad || !job) return true;
    if (job.type === 'feed') {
      const st = ad.encs[job.enc]; if (!st) return true;
      let cost = 0; for (const a of members(job.enc)) { const sp = spOf(a.sp); if (sp) cost += info(sp).foodCost * (a.baby ? .5 : 1); }
      cost *= 1 - st.food; st.food = 1;
      cost = Math.round(cost);
      if (cost > 0) { CC.econ.charge(cost, 'animals'); if (!CC.econ.sandbox()) floatAt('-' + CC.fmtMoney(cost), job.x + .5, job.z + .5, 'bad'); }
      return true;
    }
    if (job.type === 'clean') {
      const st = ad.encs[job.enc]; if (st && st.dung.length) { st.dung = []; dungDirty = true; CC.sfx('sweep', { x: job.x + .5, z: job.z + .5 }); }
      return true;
    }
    const a = byId.get(job.animal); if (!a) return true;
    const sp = spOf(a.sp); if (!sp) return true;
    if (job.type === 'heal') {
      if (a.sick) { a.sick = 0; a.hp = Math.max(a.hp, .5); a.hurt = null; CC.sfx('heal', pos(a)); }
      return true;
    }
    if (job.type === 'recapture') {
      if (!a.escaped) return true;
      let enc = W.encById.get(a.home) || null;
      if (!enc) {
        let bd = 1e9;
        for (const e of W.enclosures) { if (!hasRoom(e, sp) || /needs|cant/.test(kindProblem(sp, e))) continue; const d = (e.center.x - a.x) ** 2 + (e.center.z - a.z) ** 2; if (d < bd) { bd = d; enc = e; } }
      }
      if (!enc) { a.noRoom = hourNow() + 12; ui.toast(`No room for ${a.name} the ${sp.name}. Build an enclosure for it.`, 'bad'); return true; }
      const t = W.randomTileIn(enc, canSwim(sp, enc)); if (!t) return true;
      a.x = t[0] + .5; a.z = t[1] + .5; a.path = null; a.then = null; a.st = 'idle'; a.wait = .5; a.run = false; a.wantOut = null;
      a.escaped = 0; a.home = enc.id; mark(a, enc);
      CC.news(`${a.name} the ${sp.name} is safely back in ${enc.name}.`, 'good', pos(a));
      return true;
    }
    return true;
  };

  /* ---------- queries for other modules ---------- */
  A.list = () => list;
  A.get = id => byId.get(id) || null;
  A.eggs = () => eggs;
  /* Is this animal awake right now? (Nocturnal species sleep by day and are up from about 19:00 to 6:00.) */
  A.awake = a => !!a && !a.dead && a.st !== 'sleep';
  /* Is it dark (19:00–6:00), the hours nocturnal species are up and worth more to guests? */
  A.dark = darkNow;
  /* Residents in enclosures within r of (wx, wz), for guests looking at animals: [{ a, sp, happy, awake, appeal }].
     appeal already counts sleeping (×0.4), nocturnal and awake after dark (×1.3), babies, rare colors, legendaries, a matching
     theme and an underwater tunnel (×1.15 each). The array and its objects are reused: copy if you keep them. */
  const nearOut = [], nearPool = [];
  A.near = (wx, wz, r) => {
    nearOut.length = 0; const rr = r * r, dark = darkNow(); let k = 0;
    for (const a of list) {
      if (a.escaped) continue;
      const dx = a.x - wx, dz = a.z - wz; if (dx * dx + dz * dz > rr) continue;
      const sp = spOf(a.sp); if (!sp) continue;
      const o = nearPool[k] || (nearPool[k] = {}); k++;
      const up = a.st !== 'sleep';
      o.a = a; o.sp = sp; o.happy = a.happy; o.awake = up;
      o.appeal = info(sp).appeal * (!up ? .4 : sp.nocturnal && dark ? 1.3 : 1) * (a.baby ? 1.2 : 1) * (a.shiny ? 1.3 : 1) * (sp.legendary ? 1.5 : 1) *
        (a.themed ? 1.15 : 1) * (a.tun ? 1.15 : 1);
      nearOut.push(o);
    }
    return nearOut;
  };
  /* Escaped animals with danger ≥ 1 within r (guests should flee). Reused array. */
  const threatOut = [];
  A.threats = (wx, wz, r) => {
    threatOut.length = 0; const rr = r * r;
    for (const a of list) {
      if (!a.escaped) continue; const sp = spOf(a.sp); if (!sp || info(sp).danger < 1) continue;
      const dx = a.x - wx, dz = a.z - wz; if (dx * dx + dz * dz <= rr) threatOut.push(a);
    }
    return threatOut;
  };
  /* Hardcore only: an escaped danger ≥ 2 animal within 1 tile bites (returns it, then rests 2 game hours), else null. */
  A.attackCheck = (wx, wz) => {
    if (!S.park || !S.park.hard) return null;
    for (const a of list) {
      if (!a.escaped || a.biteCd > 0 || a.st === 'sleep') continue;
      const sp = spOf(a.sp); if (!sp || info(sp).danger < 2) continue;
      const dx = a.x - wx, dz = a.z - wz;
      if (dx * dx + dz * dz < 1) { a.biteCd = 2; return a; }
    }
    return null;
  };
  A.stats = () => {
    const species = new Set(), themes = { animal: 0, creature: 0, dino: 0 };
    let hap = 0, sick = 0, escaped = 0, babies = 0, legendary = 0, value = 0;
    for (const a of list) {
      const sp = spOf(a.sp); if (!sp) continue;
      species.add(a.sp); if (themes[sp.theme] != null) themes[sp.theme]++;
      hap += a.happy; if (a.sick) sick++; if (a.escaped) escaped++; if (a.baby) babies++; if (sp.legendary) legendary++;
      value += info(sp).price * (a.baby ? .5 : 1) * (a.shiny ? 1.5 : 1);
    }
    for (const e of eggs) { const sp = spOf(e.sp); if (sp) value += info(sp).price * .5; }
    let dung = 0, worstEnc = null;
    if (ad) for (const k in ad.encs) dung += ad.encs[k].dung.length;
    for (const [id, m] of suitCache) {   // refreshed every game hour
      const e = W.encById.get(id); if (!e) continue;
      for (const s of m.values()) if (s.n && (!worstEnc || s.score < worstEnc.score)) worstEnc = { id, name: e.name, score: s.score, sp: s.sp, tip: s.tips[0] || '' };
    }
    return { count: list.length, species: [...species], themes, avgHappy: list.length ? hap / list.length : 0, sick, escaped, babies, legendary, value: Math.round(value),
      dung, worstEnc, eggs: eggs.length, crates: crates.length };
  };
  A.info = sp => info(sp);

  /* ---------- v3: free adoptions, fossil gifts, show stars, species near a point ---------- */
  /* Give the player a free adoption (expeditions, challenge rewards). It waits at the top of the Animals tab until placed.
     why: a short reason shown on the tile, e.g. 'from your expedition'. quiet: skip the toast (the caller tells the player).
     Returns true, or false for an unknown species or when no park is open. */
  A.grant = (spId, why, quiet) => {
    const sp = spOf(spId); if (!sp || !ad) return false;
    ad.grants.push({ sp: spId, why: String(why || 'a gift for your zoo').slice(0, 60) });
    if (!quiet && loaded) ui.toast(`A free ${low(sp)} is waiting in Build → Animals.`, 'good');
    if (ui.refreshTray) ui.refreshTray();
    CC.save.soon(); return true;
  };
  A.grants = () => ad ? ad.grants.slice() : [];
  /* Add n fossils to the fossil lab's stock. Fossils are kept per dinosaur, so they go to spId if given, else the kind
     the lab is digging for, else the cheapest dinosaur (kept until a lab is built). Returns { sp, n, have, need } or null. */
  A.grantFossil = (n = 1, spId) => {
    if (!ad) return null;
    n = Math.max(1, Math.round(+n || 1));
    const all = dinos(), pool = all.filter(dinoOK);
    let sp = spId ? spOf(spId) : null; if (sp && sp.theme !== 'dino') sp = null;
    if (!sp) sp = digFocus(pool.length ? pool : all);
    if (!sp) return null;
    const have = ad.fossils[sp.id] = (ad.fossils[sp.id] || 0) + n;
    if (ui.refreshPanel && W.objectsOfType('fossil_lab').length) try { ui.refreshPanel(); } catch (e) { /* no panel open */ }
    CC.save.soon();
    return { sp: sp.id, n, have, need: fossilNeed(sp) };
  };
  /* Species in the park that can star in a show: clever or impressive ones (sp.show true/false overrides), with at
     least one healthy grown-up at home in an enclosure. */
  const showOK = sp => sp.show != null ? !!sp.show : info(sp).danger < 3 && (info(sp).toys || sp.habitat === 'aviary' || !!sp.legendary || info(sp).appeal >= 7);
  A.showStars = () => {
    const out = [];
    for (const a of list) {
      if (a.escaped || a.baby || a.sick || out.includes(a.sp)) continue;
      const sp = spOf(a.sp); if (sp && showOK(sp)) out.push(a.sp);
    }
    return out;
  };
  A.canPerform = spId => { const sp = spOf(spId); return !!sp && showOK(sp); };
  /* Species living in enclosures within r tiles of a point (rides, viewing towers). An enclosure counts when its edge is
     roughly within reach, or one of its residents is. */
  A.speciesNear = (x, z, r) => {
    const out = [], rr = r * r, encOK = new Map();
    for (const a of list) {
      if (a.escaped || a.home == null || out.includes(a.sp)) continue;
      const dx = a.x - x, dz = a.z - z; let ok = dx * dx + dz * dz <= rr;
      if (!ok) {
        ok = encOK.get(a.home);
        if (ok === undefined) {
          const e = W.encById.get(a.home), reach = e ? r + Math.sqrt(e.area) * .5 : 0;
          ok = !!e && (e.center.x - x) ** 2 + (e.center.z - z) ** 2 <= reach * reach; encOK.set(a.home, ok);
        }
      }
      if (ok) out.push(a.sp);
    }
    return out;
  };
  A.kindProblem = (spId, enc) => { const sp = spOf(spId); return sp ? kindProblem(sp, enc) : ''; };
  A.themeOf = spId => { const sp = spOf(spId); return sp ? themeOf(sp) : null; };

  /* ---------- mood bubbles and alerts (checked about once a second) ---------- */
  function moodOf(a, sp) {   // one lasting bubble per animal, most urgent first
    if (a.sick) return '🤒';
    if (a.escaped || a.st === 'push' || a.wantOut) return '❗';
    const st = ad.encs[a.home];
    if (a.hunger > .85 || (a.hunger > .5 && st && st.food <= .02)) return '🍖';
    if (a.happy < .3) return '💢';
    const ev = sp.evolve;
    if (ev && !a.baby && a.age >= (ev.age || 0) - 2 && a.happy >= (ev.happy || 0) && spOf(ev.to)) return '⭐';
    if (sp.nocturnal && a.st === 'sleep' && !darkNow()) return '💤';   // asleep for the day: shown, never a problem
    return null;
  }
  function moodTick() {
    if (!CC.fx) return;
    const now = realNow();
    for (const a of list) {
      const sp = spOf(a.sp); if (!sp) continue;
      const m = moodOf(a, sp);
      if (m === a.bub) continue;
      if (m) { CC.fx.bubble('an:' + a.id, m, a.getPos, Infinity); a.flash = 0; }
      else if (a.flash <= now) CC.fx.unbubble('an:' + a.id);
      a.bub = m;
    }
  }
  function setAlert(seen, key, text, kind, at, open) {
    seen.add(key);
    const old = alertText.get(key);
    if (old && old.text === text && Math.abs(old.x - at.x) + Math.abs(old.z - at.z) < 2) return;
    alertText.set(key, { text, x: at.x, z: at.z });
    CC.alerts.set(key, { text, kind, focus: { x: at.x, z: at.z }, open });
  }
  function alertTick() {
    if (!CC.alerts || !ad) return;
    const seen = new Set();
    for (const a of list) {
      if (!a.escaped && !a.sick) continue;
      const sp = spOf(a.sp); if (!sp) continue;
      const who = `${a.name} the ${low(sp)}`, open = () => { if (byId.get(a.id) === a) ui.inspect('animal', a); };
      if (a.escaped) setAlert(seen, 'escape:' + a.id, `${who} has escaped!`, 'bad', a, open);
      if (a.sick) setAlert(seen, 'sick:' + a.id, `${who} is sick and needs a vet`, 'warn', a, open);
    }
    for (const [id, mem] of membersMap()) {
      const enc = W.encById.get(id); if (!enc) continue;
      const st = ad.encs[id], open = () => { if (W.encById.get(id) === enc) ui.inspect('enclosure', enc); };
      if (!gateTile(enc)) setAlert(seen, 'nogate:' + id, kindOf(enc) === 'tank' ? `Keepers can't reach ${enc.name}. Clear a dry square beside it` : `${enc.name} has no gate, so keepers can't get in`, 'warn', enc.center, open);
      if (st && st.food <= .05) setAlert(seen, 'food:' + id, `${enc.name} is out of food`, 'warn', enc.center, open);
      let needF = 0, needSp = null;
      let wrong = null;
      for (const a of mem) { const sp = spOf(a.sp); if (!sp) continue; const f = fenceNeed(sp, enc); if (f > needF) { needF = f; needSp = sp; } if (!wrong && sp.habitat && kindOf(enc) !== sp.habitat) wrong = sp; }
      if (wrong) setAlert(seen, 'home:' + id, `The ${plural(low(wrong))} in ${enc.name} need ${KIND_A[wrong.habitat] || 'a different home'}`, 'warn', enc.center, open);
      if (needSp && enc.weakest < needF) setAlert(seen, 'fence:' + id, `Fence too weak for the ${plural(low(needSp))} in ${enc.name}`, 'warn', enc.center, open);
      else if (brokenCount(enc)) setAlert(seen, 'fence:' + id, `A fence is broken in ${enc.name}`, 'warn', enc.center, open);
    }
    if (spreadNote) {
      if (hourNow() > spreadNote.until || !CC.hard() || !list.some(a => a.sick)) spreadNote = null;
      else setAlert(seen, 'spread', spreadNote.text, 'warn', spreadNote, null);
    }
    for (const k of [...alertText.keys()]) if (!seen.has(k)) { alertText.delete(k); CC.alerts.clear(k); }
  }
  function clearSignals() {
    for (const a of list) unbubble(a);
    if (CC.alerts) for (const k of alertText.keys()) CC.alerts.clear(k);
    alertText.clear();
    if (following) { following = null; if (CC.cam.follow) CC.cam.follow(null); }
  }

  /* ---------- lifecycle ---------- */
  const FLY_ST = () => CC.models && CC.models.hasFly ? 'fly' : 'run';   // models.js may add a 'fly' pose; until then flapping uses 'run'
  const blank = () => ({ next: 1, list: [], encs: {}, eggs: [], crates: [], fossils: {}, lab: { work: null, ready: [], gap: 0, found: 0, focus: null }, flags: {}, grants: [] });
  function clearRuntime() {
    clearSignals(); spreadNote = null;
    for (const a of list) detach(a);
    for (const e of eggs) if (e.mesh) { CC.scene.remove(e.mesh); W.removeSelectable(e.mesh); }
    for (const c of crates) if (c.mesh) CC.scene.remove(c.mesh);
    list = []; eggs = []; crates = []; orphans = []; byId.clear(); suitCache.clear(); dayFlags.clear();
    if (dungMesh) { dungMesh.count = 0; dungMesh.instanceMatrix.needsUpdate = true; }
  }
  CC.systems.push({
    name: 'animals',
    init(p) { p.animals = blank(); },
    load(p) {
      clearRuntime();
      ad = p.animals = Object.assign(blank(), p.animals || {});
      ad.lab = Object.assign({ work: null, ready: [], gap: 0, found: 0, focus: null }, ad.lab || {}); if (!Array.isArray(ad.lab.ready)) ad.lab.ready = []; ad.fossils = ad.fossils || {}; ad.flags = ad.flags || {}; ad.encs = ad.encs || {};
      ad.grants = (Array.isArray(ad.grants) ? ad.grants : []).filter(g => g && typeof g.sp === 'string');   // old saves have none; unknown species stay saved but hidden
      for (const k in ad.encs) { const s = ad.encs[k]; if (!Array.isArray(s.dung)) s.dung = []; if (typeof s.food !== 'number') s.food = 1; }
      let maxId = 0;
      for (const s of ad.list || []) {
        if (!s || !spOf(s.sp)) { if (s) orphans.push(s); continue; }   // unknown species: keep the data untouched
        const a = Object.assign({ hp: 1, hunger: .3, energy: .8, happy: .6, sick: 0, home: null, escaped: 0, age: 0, baby: 0, shiny: 0, sex: 'f', born: p.day || 1, bred: 0 }, s);
        if (!a.name) a.name = randomName();
        a.x = isFinite(a.x) ? a.x : N / 2; a.z = isFinite(a.z) ? a.z : N / 2;
        prep(a); list.push(a); byId.set(a.id, a); attach(a); maxId = Math.max(maxId, a.id);
      }
      for (const s of ad.eggs || []) { const e = Object.assign({}, s); if (!e.total) e.total = Math.max(e.days || 1, spOf(e.sp) ? Math.min(info(spOf(e.sp)).incubate, e.src === 'lab' ? LAB_HATCH : 99) : 1); showEgg(e); eggs.push(e); maxId = Math.max(maxId, e.id || 0); }
      for (const s of ad.crates || []) { const c = Object.assign({}, s); showCrate(c); crates.push(c); maxId = Math.max(maxId, c.id || 0); }
      for (const o of orphans) maxId = Math.max(maxId, o.id || 0);
      ad.next = Math.max(ad.next || 1, maxId + 1);
      for (const a of list) {   // quietly match homes to the current enclosures
        const here = W.enclosureAt(tileOf(a.x), tileOf(a.z));
        if (here) { a.home = here.id; a.escaped = 0; } else a.escaped = 1;
      }
      loaded = true;
      recomputeSuit(); for (const a of list) a.target = targetHappy(a);
      dungDirty = true; moodT = .5; peek.key = ''; filt = 'all';
    },
    save(p) {
      if (!ad) return;
      ad.list = list.map(a => ({
        id: a.id, sp: a.sp, name: a.name, sex: a.sex, age: a.age, baby: a.baby, shiny: a.shiny,
        hp: r2(CC.clamp(a.hp, 0, 1)), hunger: r2(a.hunger), energy: r2(a.energy), happy: r2(a.happy), sick: a.sick,
        home: a.home, x: r1(a.x), z: r1(a.z), state: a.st === 'sleep' ? 'sleep' : 'idle', escaped: a.escaped, born: a.born, bred: a.bred || 0,
      })).concat(orphans);
      ad.eggs = eggs.map(e => ({ id: e.id, sp: e.sp, x: e.x, z: e.z, days: r1(e.days), total: e.total || 0, shiny: e.shiny, src: e.src }));
      ad.crates = crates.map(c => ({ id: c.id, sp: c.sp, x: c.x, z: c.z, left: r2(c.left), sex: c.sex, enc: c.enc, shiny: c.shiny }));
      for (const k in ad.encs) ad.encs[k].food = r2(ad.encs[k].food);
      p.animals = ad;
    },
    unload() { clearRuntime(); ad = null; loaded = false; },
    tick(sdt, hrs) {
      if (!ad || !loaded) return;
      let budget = 3;   // path searches per tick
      for (let i = list.length - 1; i >= 0; i--) {
        const a = list[i], sp = spOf(a.sp); if (!sp) continue;
        needs(a, hrs);
        if (a.hp <= 0) { die(a); continue; }
        if (a.biteCd > 0) a.biteCd -= hrs;
        if (a.path) { if (step(a, sdt, sp)) arrive(a); }
        else if (a.st === 'push') pushTick(a, hrs);
        else if ((a.wait -= hrs) <= 0 && budget > 0) { budget--; think(a); }
      }
      for (let i = crates.length - 1; i >= 0; i--) { const c = crates[i]; if ((c.left -= hrs) <= 0) openCrate(c); }
    },
    frame(dt) {
      if (!ad) return;
      const k = S.paused || !S.playing ? 0 : dt * S.speed;
      for (let i = 0; i < list.length; i++) {
        const a = list[i], m = a.m; if (!m) continue;
        a.t += k;
        let d = a.tyaw - a.yaw; d = ((d + Math.PI) % 6.283185 + 6.283185) % 6.283185 - Math.PI;
        a.yaw += d * Math.min(1, dt * 8);
        const sp = spOf(a.sp), tank = a.hk === 'tank' && !a.escaped, wet = T.flooded(tileOf(a.x), tileOf(a.z));
        const swimming = !!sp && (tank || (wet && (sp.swim || a.sw)));
        const g = T.heightAt(a.x, a.z);
        let y = g, flying = false;
        if (swimming) {
          const sz = info(sp).size * (a.baby ? .5 : 1), top = (tank && !wet ? a.wy : CC.WATER_Y) - .12 * sz;   // body low in the water
          y = Math.max(g, top);
          if (tank) {   // roam the whole depth of the tank, with a gentle bob
            const deep = Math.max(0, top - g - .25 * sz);
            y = Math.max(g, top - deep * (.5 + .5 * Math.sin(a.t * .23 + a.id * 1.7)) * (sp.habitat === 'tank' ? .85 : .25) + Math.sin(a.t * 1.3 + a.id) * .03);
          }
        } else if (a.fly && !a.escaped) {   // aviary: flutter up while crossing, hop when on the ground
          const want = a.path ? a.alt : 0;
          a.altNow += (want - a.altNow) * Math.min(1, dt * (want > a.altNow ? 1.6 : 2.4) * (k > 0 ? 1 : 0));
          flying = a.altNow > .12;
          y = g + a.altNow + (flying ? Math.sin(a.t * 6 + a.id) * .05 : a.path ? Math.abs(Math.sin(a.t * 7)) * .1 : 0);
        } else if (a.altNow) a.altNow = 0;
        m.root.position.set(a.x, y, a.z); m.root.rotation.y = a.yaw;
        const st = a.st === 'push' ? 'walk' : flying ? FLY_ST() : a.path ? (swimming ? 'swim' : a.run ? 'run' : 'walk') : swimming && (a.st === 'idle' || (tank && a.st === 'sleep')) ? 'swim' : a.st;
        try { m.anim(st, a.t, a.run || flying ? 2 : 1); } catch (e) { /* model problem: keep going */ }
      }
      if (dungDirty) rebuildDung();
      if (loaded && (moodT -= dt) <= 0) { moodT = 1; moodTick(); alertTick(); }
      if ((propT -= dt) <= 0) {   // terrain can change under eggs and crates
        propT = 1;
        for (const e of eggs) if (e.mesh) e.mesh.position.y = T.heightAt(e.x, e.z);
        for (const c of crates) if (c.mesh) c.mesh.position.y = T.heightAt(c.x, c.z);
      }
      if (k > 0 && list.length && (callT -= dt) <= 0) {   // the odd animal call near the camera
        callT = 4 + rnd() * 7;
        const cx = CC.cam.tx, cz = CC.cam.tz;
        for (let i = 0; i < 4; i++) {
          const a = list[(rnd() * list.length) | 0]; if (!a || a.st === 'sleep') continue;
          const sp = spOf(a.sp); if (!sp || !sp.call || Math.abs(a.x - cx) + Math.abs(a.z - cz) > 30) continue;
          CC.sfx(sp.call, { x: a.x, z: a.z }); break;
        }
      }
    },
    hour() { hourly(); },
    day(d) { daily(d); },
    enclosures() {
      if (!ad || !loaded) return;
      const old = ad.encs, nw = {};
      for (const k in old) {   // enclosure ids change when shapes change: carry food over by position
        const id = +k, e = W.encById.get(id) || W.enclosureAt(id % N, (id / N) | 0); if (!e) continue;
        if (!nw[e.id]) nw[e.id] = { food: old[k].food, dung: [] }; else nw[e.id].food = Math.max(nw[e.id].food, old[k].food);
      }
      for (const k in old) for (const d of old[k].dung) {
        const e = W.enclosureAt(tileOf(d[0]), tileOf(d[1])); if (!e) continue;
        (nw[e.id] || (nw[e.id] = { food: 1, dung: [] })).dung.push(d);
      }
      ad.encs = nw; dungDirty = true;
      for (const a of list.slice()) {
        syncHome(a, W.enclosureAt(tileOf(a.x), tileOf(a.z)));
        if (a.path) { a.path = null; a.then = null; a.st = a.st === 'push' ? 'idle' : a.st === 'walk' || a.st === 'run' ? 'idle' : a.st; a.wait = .2; }
      }
      recomputeSuit();
    },
  });
})();
