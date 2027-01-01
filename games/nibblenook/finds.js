'use strict';
/* ============ Nibble Nook · finds ============
   Everything you collect that isn't a fish: shells and beach finds, tide-pool creatures, bugs you sneak up on
   with a net, crab pots you leave and come back to, messages in bottles and the buried treasure their maps
   lead to, and star fragments on meteor nights. Exposes window.NNFinds; game.js calls init(X). */
(function(){
  const LIST = window.NN_FINDS || [], INFO = window.NN_FINDINFO || { kinds: {} };
  const $ = id => document.getElementById(id);
  const W8 = [60, 25, 10, 4, 1.2], POT_MS = 12 * 60000;
  const NOTES = ['"To whoever finds this: the fish bite best when you hum." — a happy sailor', '"I buried something shiny. I drew you a map. I am very good at maps." — P.', '"Dear stranger, today I saw a cloud shaped like a trout. That is all." ',
    '"If you find this bottle, please wave at the sea. I will know."', '"Roses are red, the ocean is blue, I lost my left boot, and a treasure or two."', '"Captain\u2019s log: ate the last biscuit. Regret nothing."',
    '"The lighthouse keeper says golden fish love a gentle cast."', '"Greetings from a very small island with exactly one coconut."', '"Whoever reads this is officially a friend of the sea."', '"I counted the stars. I lost count. I started again. It was a lovely night."',
    '"Tip from a crab: sideways is a perfectly good direction."', '"Somewhere under the grass, something sparkles. Follow the X."'];
  const WHERE = { beach: 'on the beach', tidepool: 'at the water\u2019s edge, mornings and evenings', flowers: 'fluttering over flowers', trees: 'resting on tree trunks', water: 'skimming over ponds and rivers', grass: 'in the grass', lights: 'around lanterns after dark',
    pot_salt: 'in a crab pot left in the sea', pot_fresh: 'in a crab pot left in a river, pond or lake', dig: 'buried treasure (follow a bottle map)', star: 'fallen on a meteor night' };
  let X, G, Wd, save, items = [], itemKey = '', bugs = [], bugT = 2, potMeshes = [], digMeshes = [], bottles = [], tipped = false;
  /* how many pots I may have out (X.potLimit(): three, five once the Boathouse stands) and what the next one takes */
  const potsMine = () => Math.min(save.potN || 0, X.potLimit ? X.potLimit() : 3);
  const potSay = () => { const key = 'pot:' + ((save.potN || 0) + 1); if (!X.needText || !X.ECON || !X.ECON.NEEDS[key]) return ''; const t = X.needText(key, { plain: true }); return t ? `; the next one needs ${t}` : ''; };
  const rng = seed => { let a = (seed >>> 0) || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  const out = (f, c) => f.seasons.includes(c.season) && (f.parts === 'any' || f.parts.includes(c.part)) && (!f.weather || f.weather.includes(c.weather));
  function weighted(list, r, boost) { let tot = 0; const w = list.map(f => { const x = (W8[f.rarity - 1] || 1) * (boost && f.rarity >= 3 ? boost : 1); tot += x; return x; }); let v = r * tot; for (let i = 0; i < list.length; i++) { v -= w[i]; if (v <= 0) return list[i]; } return list[0]; }
  const count = () => Object.keys(save.finds).length;

  function sprite(tex, h) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false })); s.scale.set(h, h, 1); return s; }
  let bottleTex, xTex, buoyGeo;
  function textures() {
    const c = document.createElement('canvas'); c.width = c.height = 128; let g = c.getContext('2d'); g.lineJoin = g.lineCap = 'round'; g.translate(64, 66); g.rotate(-.5);
    g.fillStyle = '#9fe0d0'; g.strokeStyle = '#4a3526'; g.lineWidth = 6; g.beginPath(); g.roundRect(-22, -14, 44, 58, 16); g.fill(); g.stroke(); g.beginPath(); g.rect(-9, -40, 18, 28); g.fill(); g.stroke();
    g.fillStyle = '#c89a58'; g.beginPath(); g.roundRect(-11, -52, 22, 14, 4); g.fill(); g.stroke(); g.fillStyle = '#fff6e6'; g.beginPath(); g.roundRect(-11, 0, 22, 32, 4); g.fill(); g.lineWidth = 3; g.stroke(); g.fillStyle = 'rgba(255,255,255,.7)'; g.fillRect(-16, -6, 5, 36);
    bottleTex = new THREE.CanvasTexture(c); bottleTex.colorSpace = THREE.SRGBColorSpace;
    const c2 = document.createElement('canvas'); c2.width = c2.height = 64; g = c2.getContext('2d'); g.lineCap = 'round'; g.strokeStyle = '#fff6e6'; g.lineWidth = 16; for (const k of [0, 1]) { g.beginPath(); g.moveTo(12, k ? 52 : 12); g.lineTo(52, k ? 12 : 52); g.stroke(); } g.strokeStyle = '#d8402e'; g.lineWidth = 9; for (const k of [0, 1]) { g.beginPath(); g.moveTo(12, k ? 52 : 12); g.lineTo(52, k ? 12 : 52); g.stroke(); }
    xTex = new THREE.CanvasTexture(c2); xTex.colorSpace = THREE.SRGBColorSpace;
  }

  /* ---------- homes: who lives where (the bigger island) ----------
     Every find may have a home: kinds of ground (NNWorld.areaAt), fresh waters, and named stretches of coast (worked
     out from the nearest named place, see STRETCH). "!" in front means it lives ONLY there; without it the find turns
     up everywhere but FAV times as often at home. A find with no row is at home everywhere, so every district always
     has its plain shells, ladybirds and ants, and walking somewhere new means new things to find.
     Format: '[!]a:areas|d:districts|w:waters|s:shores' (d = the finer names from NNWorld.districtAt). Keyed by find id; finddata.js rows are not touched. */
  const KNOWN = { woods: 1, pines: 1, meadow: 1, marsh: 1, field: 1, beach: 1, lawn: 1, high: 1, peak: 1 };
  const A_NAME = { woods: 'the woods', pines: 'the pine woods', meadow: 'the flower meadows', marsh: 'Reedy Marsh', field: 'the fields at West Point', lawn: 'the open lawns', high: 'the Highlands', peak: 'Cloudtop', beach: 'the beaches' };
  const D_NAME = { birchwood: 'the birch wood', cloudtop: 'Cloudtop', pinewood: 'the pine woods', cape: 'the high capes', westpoint: 'the fields at West Point', highlands: 'the Highlands' };
  const W_NAME = { pond: 'the pond', lake: 'Mountain Lake', river: 'the river', cliff: 'the clifftop river', mouth: 'the river mouth' };
  /* a stretch of coast = the shore nearest one of these named places (names from NNWorld.place) */
  const STRETCH = { harbour: ['the harbour beaches', ['pierEnd', 'ferry', 'harbour']], strand: ['Long Strand', ['longStrand'], ['boathouse', 'lampClimb']], cove: ['Coral Cove', ['reef', 'snorkel']], cape: ['North Cape', ['northCape', 'standingStone'], ['hiddenCove', 'gullsRest']],
    west: ['West Point', ['westPoint'], ['windmill']], marsh: ['the marsh shore', ['marshShore'], ['lookoutCave', 'a', 'b']], north: ['the north shore', ['northShore'], ['observatory', 'summit']], cave: ['the Sea Cave islet', []], light: ['the Lighthouse islet', []] };
  const HOME = {
    // shells and beach finds (the plain ones have no row: they wash up everywhere)
    sand_penny: 's:strand,harbour', seafoam_glass: 's:harbour', gull_feather: 's:cape,north', driftwood_knot: 's:west,marsh,north',
    speckled_cowrie: '!s:cove,strand,harbour', candystripe_cone: '!s:strand,harbour,west', frost_tusk: '!s:cape,north,strand,harbour',
    rosy_coral_twig: '!s:cove', sunrise_conch: '!s:strand', stormblue_glass: '!s:west,cape', aurora_scallop: '!s:cape,north',
    midnight_scarab: '!s:west,marsh', comet_flick: '!s:strand,cove',
    // the sea's edge, rock pools, heaps, glow
    marzipan_limpet: 's:cape,west,north', button_crab: 's:marsh,harbour', peony_anemone: '!s:cove,west', jellybean_sea_slug: '!s:cove,strand', frostfern_star: '!s:cape,north',
    gumdrop_anemone: 's:cove,west', snoozy_sea_pickle: '!s:west,marsh,cave', maypole_brittle_star: '!s:cape,north,cove', moonlace_sea_slug: '!s:west,cave',
    plum_pudding_cucumber: 's:north,cape', stormpetal_sea_slug: '!s:west,strand', nightlight_jelly: '!s:cove,harbour,strand', hushabye_jelly: '!s:marsh,west',
    // fresh-water banks
    wiggle_tadpole: 'a:marsh|w:pond', emberbelly_newt: '!a:pines|w:cliff,lake', sunspot_newt: '!a:meadow|w:pond',
    // stars
    great_star_heart: 'a:high,peak',
    // flowers
    marmalade_wing: 'a:meadow', plum_petalwing: '!a:meadow', gossamer_lacewing: '!a:woods,pines,high', stained_glass_wing: '!d:cloudtop', dawn_empress: '!a:meadow',
    // trees
    acorn_beetle: 'a:woods', summer_drummer: 'a:woods,lawn', golden_antler_beetle: '!a:woods', woolly_hazel: 'a:woods', twiggy_stilts: '!a:woods', thimble_spinner: 'a:pines',
    leafblade_mantis: '!a:woods,marsh', silverbark_longhorn: '!d:birchwood', ghostwood_stilts: '!a:pines,high',
    // over and on fresh water
    ruby_darner: '!w:pond,lake', moonglass_dragonfly: '!a:marsh|w:mouth', harvest_skimmer: '!w:river,cliff', dusk_dancer: 'a:marsh',
    lily_boatman: 'w:pond', copper_skater: '!w:river,cliff', mistwalker: '!a:marsh|w:lake',
    // grass and open ground
    fiddle_cricket: 'a:field,meadow', puddle_snail: 'a:marsh', snowberry_ladybird: '!a:high,peak,pines', meadow_springer: 'a:meadow', hayfield_hopper: '!a:field,meadow', rosy_springer: '!a:meadow',
    hush_moth: '!a:woods,pines', whisper_mantis: '!a:woods', meadow_twinkle: '!a:marsh,meadow',
    honeypot_ant: '!a:field,high', frostback_beetle: 'a:high,pines', emberhorn_beetle: '!a:pines,high', dewdrop_slug: '!a:marsh,woods', hearth_cricket: 'a:lawn',
    // stones and logs
    mossy_longhorn: 'a:woods,marsh', basking_hornbeetle: '!a:high,peak,field', opal_snail: '!a:high,peak,pines',
    parlour_spinner: 'a:lawn', ember_roly: '!a:pines,high', burrow_baron: '!a:woods', glowroot_grub: '!a:woods,marsh'
  };
  for (const id in HOME) { const t = HOME[id], h = { only: t[0] === '!' }; for (const part of t.replace('!', '').split('|')) { const [k, v] = part.split(':'); h[k] = v.split(','); } HOME[id] = h; }
  const FAV = 3, LOCAL = 6, ELSE = .6, SOFT = .15;
  let anchors = [];
  function buildAnchors() { anchors = []; if (!Wd.place) return; for (const k in STRETCH) { let n0 = anchors.length; for (const n of STRETCH[k][1]) { const p = Wd.place(n); if (p) anchors.push({ k, x: p.x, z: p.z }); }
      if (anchors.length === n0) for (const n of STRETCH[k][2] || []) { const p = Wd.place(n); if (p) anchors.push({ k, x: p.x, z: p.z }); } } }   // the shore's own named spot, or (on an older world) the nearest places that stood in for it
  function stretchAt(x, z) {
    const C = Wd.CAVE, P = Wd.POINT; if (C && Math.hypot(x - C.x, z - C.z) < C.r + 5) return 'cave'; if (P && Math.hypot(x - P.x, z - P.z) < P.r + 6) return 'light';
    let best = null, bd = 1e9; for (const a of anchors) { const d = Math.hypot(a.x - x, a.z - z); if (d < bd) { bd = d; best = a.k; } } return best;
  }
  /* what kind of place a spot is: a = kind of ground, w = the water it is on or beside, s = stretch of coast (worked out only when asked) */
  function ctxAt(x, z, wt) { let a; try { a = Wd.areaAt ? Wd.areaAt(x, z) : undefined; } catch (e) {} return { x, z, a, w: wt || null, s: undefined, d: undefined }; }
  function isHome(h, k) {
    if (h.a) { if (k.a === undefined || (k.a && !KNOWN[k.a])) return true; if (h.a.includes(k.a)) return true; }   // a kind of ground this table has never heard of counts as anywhere
    if (h.d) { if (k.d === undefined) { try { k.d = Wd.districtAt ? Wd.districtAt(k.x, k.z) : null; } catch (e) { k.d = null; } } if (!Wd.districtAt || h.d.includes(k.d)) return true; }   // d = a finer district name (NNWorld.districtAt)
    if (h.w && k.w && h.w.includes(k.w)) return true;
    if (h.s) { if (k.s === undefined) k.s = stretchAt(k.x, k.z); if (!k.s || h.s.includes(k.s)) return true; }
    return false;
  }
  function homeK(f, k) { const h = HOME[f.id]; if (!h || !k) return 1; return isHome(h, k) ? (h.only && f.rarity >= 3 ? LOCAL : FAV) : h.only ? 0 : ELSE; }   // a rare thing that lives in only a few places is that much likelier there, so it is no harder to find than it was on the small island
  /* like weighted(), but only what lives at this spot, and more of what is at home here; null when nothing does */
  function pickAt(list, u, boost, k) { let tot = 0; const w = list.map(f => { const x = (W8[f.rarity - 1] || 1) * (boost && f.rarity >= 3 ? boost : 1) * homeK(f, k); tot += x; return x; }); if (!(tot > 0)) return null;
    let v = u * tot; for (let i = 0; i < list.length; i++) { if (!w[i]) continue; v -= w[i]; if (v <= 0) return list[i]; } for (let i = list.length - 1; i >= 0; i--) if (w[i]) return list[i]; return null; }
  /* which bug to try for, judged from where you stand (the spot it lands on has the last word, in spawnBug) */
  function pickSoft(list, u, k) { let tot = 0; const w = list.map(f => { const h = HOME[f.id], x = (W8[f.rarity - 1] || 1) * (!h ? 1 : isHome(h, k) ? FAV : h.w || h.d ? 1 : h.only ? SOFT : ELSE); tot += x; return x; }); let v = u * tot; for (let i = 0; i < list.length; i++) { v -= w[i]; if (v <= 0) return list[i]; } return list[0] || null; }
  function homeNames(h) { const n = []; for (const a of h.a || []) if (A_NAME[a]) n.push(A_NAME[a]); for (const d of h.d || []) if (D_NAME[d] && !n.includes(D_NAME[d])) n.push(D_NAME[d]); for (const w of h.w || []) if (W_NAME[w]) n.push(W_NAME[w]); for (const s of h.s || []) if (STRETCH[s]) n.push(STRETCH[s][0]); return n.length > 1 ? n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1] : n[0] || 'the island'; }
  /* where a find lives, in plain words (for islanders and anyone else who needs to say where to look) */
  function homeOf(id) { const h = HOME[id]; return !h ? 'all over the island' : h.only ? 'only around ' + homeNames(h) : 'all over the island, most of all around ' + homeNames(h); }
  function homeLine(f) { const h = HOME[f.id]; return !h ? '' : h.only ? ` It lives only around ${homeNames(h)}.` : ` It turns up all over, most of all around ${homeNames(h)}.`; }

  /* ---------- where things can turn up: the island in cells ----------
     The island is far too big to look over in one go, so it is cut into squares of CELL units. A cell is looked over
     once, the first time you come near (a fixed seed per cell, so it is the same for everyone), and that gives its
     beach, waterline, open ground and bank spots, its rock pool (if it has one) and its few stones and logs.
     Each part of the day a cell near you is "woken": its shells, creatures, heaps, stars and bottle are rolled from
     the shared clock and the cell (so two family members see the same shells), and put away again when you are far.
     Only one cell is woken per frame, and nothing here ever loops over the whole island. */
  const SPREAD = [11, 7, 4, 1.3], VIEW_R = 15, VIEW_MAX = 2, VIEW_KEEP = 26;   // pickups: gaps tried inside a cell; never more than VIEW_MAX + 1 within VIEW_R of each other (see thin)
  const CELL = 26, R_IN = 52, R_OUT = 76, SAMPLES = 300, FIND_AREA = 500, FIND_MAX = 5, STAR_P = .3, BOTTLE_P = .1, PROP_PER = 4, PROP_CAP = 40, ROCK_CAP = 14;
  const SHORE_K = { harbour: 1.6, cape: 3.4, north: 1.8, marsh: 1.3 }, ROCK_K = { cape: 2.2, north: 1.8, west: 1.2 };   // the beaches nearest the Old Plaza keep close to the old island's rate, the small beaches get a little more per stretch: the harbour so a first favour's shell is never a long hunt, the northern coves so their own shells turn up at a fair pace; ROCK_K = where the shore is rockier
  const GROUPS = { homes: 1, plots: 1, grow: 1, net: 1, shelter: 1, benches: 1 }, D0 = window.NN_WORLDDATA || {};
  const cells = new Map(), awake = new Map(); let keep = [], wakeQ = [], tendT = 0, KEY = 0, ofMemo = {};
  const hsh = (a, b, c) => (Math.imul(a | 0, 73856093) ^ Math.imul(b | 0, 19349663) ^ Math.imul(c | 0, 83492791)) >>> 0;
  const free = s => { X.island.remove(s); if (s.material && s.material.dispose) s.material.dispose(); };
  const nearList = (kind, x, z, r) => { if (Wd.near) return Wd.near(kind, x, z, r); const src = kind === 'trees' ? Wd.trees : kind === 'flowers' ? Wd.flowerSpots : Wd.lanterns; return (src || []).filter(o => Math.hypot((o.x !== undefined ? o.x : o[0]) - x, (o.z !== undefined ? o.z : o[1]) - z) < r); };
  const paved = (x, z, pad) => { if (Wd.paved) { if (Wd.paved(x, z)) return true; for (let a = 0; pad > .3 && a < 6.2; a += 1.571) if (Wd.paved(x + Math.cos(a) * pad, z + Math.sin(a) * pad)) return true; return false; } for (const P of D0.PAVED || []) if (Math.hypot(x - P.x, z - P.z) < P.r + pad) return true; return false; };
  const offPath = (x, z) => !paved(x, z, .8) && (!Wd.pathDist || Wd.pathDist(x, z) > 1.7);
  const liveSpots = k => { const o = []; for (const L of awake.values()) for (const p of L.c[k]) o.push(p); return o; };
  /* every named place, door and plot, with the room to leave round it */
  function buildKeep() {
    keep = []; const S = Wd.SPOTS || {};
    const walk = (v, r) => { if (!v || typeof v !== 'object') return; if (Array.isArray(v)) { if (typeof v[0] === 'number') keep.push({ x: v[0], z: v[1], r }); else for (const q of v) walk(q, r); return; }
      if (typeof v.x === 'number' && typeof v.z === 'number') keep.push({ x: v.x, z: v.z, r: Math.max(v.r || 0, r) }); for (const k in v) if (v[k] && typeof v[k] === 'object') walk(v[k], k === 'door' ? 2.2 : r); };
    for (const k in S) walk(S[k], GROUPS[k] ? 2.4 : 1.6);
  }
  /* clear of paving, paths, buildings, lanterns, trees and named places (pad = extra room) */
  function clearAt(x, z, pad, kn) {
    if (paved(x, z, pad + .6)) return false; if (Wd.pathDist && Wd.pathDist(x, z) < 1.5 + pad) return false;
    if (Wd.collidersNear && Wd.collidersNear(x, z, .5 + pad).length) return false;
    for (const s of kn || keep) if (Math.hypot(s.x - x, s.z - z) < s.r + pad) return false; return true;
  }
  /* the sea's edge is where the ground meets sea level, which on the wide strands is a good way in from the island's outline; river banks are not beach */
  const SHORE_IN = 14, byRiver = (x, z) => !!(Wd.riverDist && Wd.riverW) && Wd.riverDist(x, z)[0] < Wd.riverW(z) + 3;
  const marshy = (x, z) => { try { return !!Wd.areaAt && Wd.areaAt(x, z) === 'marsh'; } catch (e) { return false; } };
  function cellOf(cx, cz) {
    const key = cx * 4096 + cz; let c = cells.get(key); if (c) return c;
    const x0 = cx * CELL, z0 = cz * CELL, B = Wd.BOUNDS, r = rng(hsh(cx, cz, 4242)), C = Wd.CAVE, FW = { river: 1, pond: 1, cliff: 1, lake: 1, mouth: 1 };
    c = { key, cx, cz, x: x0 + CELL / 2, z: z0 + CELL / 2, idb: ((cx + 64) * 128 + (cz + 64)) * 64, beach: [], pools: [], lawn: [], bank: [], rocks: [], props: [] }; cells.set(key, c);
    if (B && (x0 + CELL < B.x0 || x0 > B.x1 || z0 + CELL < B.z0 || z0 > B.z1)) return c;
    const kn = keep.filter(s => Math.abs(s.x - c.x) < CELL / 2 + s.r + 3 && Math.abs(s.z - c.z) < CELL / 2 + s.r + 3);
    for (let i = 0; i < SAMPLES; i++) { const x = x0 + r() * CELL, z = z0 + r() * CELL, inl = Wd.islandInland(x, z); if (inl < -1 || Wd.deckAt(x, z)) continue;
      const h = Wd.H(x, z), sl = Wd.slope(x, z), wt = Wd.waterAt(x, z);
      if (inl > .8 && inl < SHORE_IN && h > .16 && h < .72 && sl < .5 && !wt && !Wd.blocked(x, z) && !byRiver(x, z)) { if (clearAt(x, z, .4, kn)) c.beach.push([x, z]); }
      else if (inl < SHORE_IN && h > -.07 && h < .15 && sl < .6 && !wt && !byRiver(x, z)) { if (!Wd.blocked(x, z) && clearAt(x, z, .3, kn)) c.pools.push([x, z]); }
      else if (h > .45 && sl < .25 && inl > 9 && !wt && !Wd.blocked(x, z) && (h > .88 || (inl > SHORE_IN && marshy(x, z)))) { if (clearAt(x, z, .6, kn)) c.lawn.push([x, z]); }
      if ((i & 1) && !wt && inl > 2 && sl <= .7 && c.bank.length < 8 && !Wd.blocked(x, z)) for (let k = 0; k < 6; k++) { const a = k * 1.047, w = Wd.waterAt(x + Math.sin(a) * 1.1, z + Math.cos(a) * 1.1);
        if (w && FW[w.type]) { const bx = x + Math.sin(a) * .5, bz = z + Math.cos(a) * .5; if (c.bank.every(q => Math.hypot(q[0] - bx, q[1] - bz) > 5) && !Wd.deckAt(bx, bz)) c.bank.push([bx, bz, Math.max(Wd.H(bx, bz), w.y - .05), w.type]); break; } } }
    /* a rock pool: likelier on a rocky shore with little sand than on a wide strand */
    { const u = r(), v = r(), cand = c.pools.filter(p => (!C || Math.hypot(p[0] - C.x, p[1] - C.z) > C.r + 6) && clearAt(p[0], p[1], .8, kn));
      if (cand.length >= 3 && u < (c.beach.length < cand.length * 2 ? ROCK_P[0] : ROCK_P[1]) * (ROCK_K[stretchAt(c.x, c.z)] || 1)) { const p = cand[Math.floor(v * cand.length)]; c.rocks.push([p[0], p[1], Math.max(Wd.H(p[0], p[1]), 0), hsh(cx, cz, 9191)]); } }
    /* stones and logs: a few on open ground, fewer in the tidy middle of a village, now and then a stone on the sand */
    { const town = (x, z) => { if (Wd.townAt) return Wd.townAt(x, z) >= 0 && hsh(x * 7, z * 7, 31) % 10 < 7; for (const T of D0.TOWNS || []) if (Math.hypot(x - T[0], z - T[1]) < T[2] * .6) return true; return false; };
      const ok = p => clearAt(p[0], p[1], 1, kn) && (!Wd.pathDist || Wd.pathDist(p[0], p[1]) > 3.4) && kn.every(s => Math.hypot(s.x - p[0], s.z - p[1]) > s.r + 2.6) && !town(p[0], p[1]) && c.props.every(q => Math.hypot(q.x - p[0], q.z - p[1]) > 5.5) && Wd.slope(p[0], p[1]) < .2;
      const mk = (p, kind) => c.props.push({ x: p[0], z: p[1], kind, rot: r() * 6.28, sc: .85 + r() * .4, bug: null, y: Wd.H(p[0], p[1]) + (kind === 'stone' ? .1 : .17), i: -1, m: null });
      const lam = c.lawn.length / SAMPLES * PROP_PER, n = Math.floor(lam) + (r() < lam % 1 ? 1 : 0);
      for (let i = 0, k = 0; i < 24 && k < n && c.lawn.length; i++) { const p = c.lawn[Math.floor(r() * c.lawn.length)]; if (ok(p)) { mk(p, (cx + cz + k) & 1 ? 'log' : 'stone'); k++; } }
      if (c.beach.length > 6 && r() < .22) { const p = c.beach[Math.floor(r() * c.beach.length)]; if (ok(p)) mk(p, 'stone'); } }
    return c;
  }
  /* the Sea Cave islet is not part of the mainland, so it is a cell of its own with its two rock pools */
  function caveCell() {
    let c = cells.get('cave'); if (c) return c; const C = Wd.CAVE, S = Wd.SPOTS && Wd.SPOTS.cave, r = rng(9191);
    c = { key: 'cave', cave: 1, cx: 127, cz: 127, x: C.x, z: C.z, idb: (191 * 128 + 191) * 64, beach: [], pools: [], lawn: [], bank: [], rocks: [], props: [] }; cells.set('cave', c);
    for (let i = 0, n = 0; i < 400 && n < ROCK_ISLET && S; i++) { const a = r() * 6.283, d = C.r - 3 + r() * 3, x = C.x + Math.sin(a) * d, z = C.z + Math.cos(a) * d, h = Wd.H(x, z);
      if (h > .05 && h < .8 && !Wd.waterAt(x, z) && !Wd.blocked(x, z) && Wd.slope(x, z) < .6 && c.rocks.every(q => Math.hypot(q[0] - x, q[1] - z) > 4) && Math.hypot(x - S.x, z - S.z) > 2.2 && !(Wd.collidersNear && Wd.collidersNear(x, z, 1).length)) { c.rocks.push([x, z, Math.max(h, 0), 9191 + n]); n++; } }
    return c;
  }

  /* ---------- pickups: shells, tide-pool creatures, star fragments, bottles ---------- */
  function wake(c, ck) {
    awake.set(c.key, { c }); const cx = c.cx, cz = c.cz, r = rng(hsh(cx, cz, KEY * 7919 + 13)), wet = ck.weather === 'rain' || ck.weather === 'storm', low = ck.part === 'morning' || ck.part === 'evening';
    const of = w => ofMemo[w] || (ofMemo[w] = LIST.filter(f => f.where === w && (w === 'star' || out(f, ck)) && (w !== 'beach' || f.kind !== 'bug'))), gone = id => save.picked.ids.includes(id);
    /* no two finds on the same spot, and as far apart as the cell's sand allows (the widest gap that still fits, so nothing sits in a little heap and the count stays the same); rock pools count as taken */
    const taken = c.rocks.slice(), spot = (src, u, gap) => { const k = Math.floor(u * src.length); for (const g of SPREAD) { if (g < gap && g !== SPREAD[SPREAD.length - 1]) continue; const gg = Math.max(g, gap); for (let j = 0; j < src.length; j++) { const p = src[(k + j) % src.length]; if (taken.every(q => Math.hypot(q[0] - p[0], q[1] - p[1]) > gg)) { taken.push(p); return p; } } } return null; };
    const add = (f, p, id) => { if (!f || !p || gone(id)) return; const s = sprite(NNFindArt.texture(f), f.where === 'star' ? .95 : .78), y = Math.max(Wd.H(p[0], p[1]), 0) + .36; s.position.set(p[0], y, p[1]); X.island.add(s); items.push({ id, f, s, x: p[0], z: p[1], y, t0: id * 2.3 % 6, ck: c.key }); };
    /* about half as many per stretch of sand as the small island had (FIND_AREA = sand per find), a few more after rain */
    { const shells = of('beach'), tide = of('tidepool'), lam = c.beach.length / SAMPLES * CELL * CELL / FIND_AREA * (wet ? 1.35 : 1) * (SHORE_K[stretchAt(c.x, c.z)] || 1), n = Math.min(FIND_MAX, Math.floor(lam) + (r() < lam % 1 ? 1 : 0));
      for (let i = 0; i < n; i++) { const u = [r(), r(), r()], tp = low && tide.length && c.pools.length && u[0] < .4, p = spot(tp ? c.pools : c.beach, u[2], 1.3); if (p) add(pickAt(tp ? tide : shells, u[1], wet ? 2 : 1, ctxAt(p[0], p[1])), p, c.idb + i); } }
    { const u = [r(), r(), r()]; if (G.ev.meteor && c.lawn.length && u[0] < STAR_P * Math.min(1, c.lawn.length / (SAMPLES * .5))) { const p = spot(c.lawn, u[2], 1.3); if (p) add(pickAt(of('star'), u[1], 1, ctxAt(p[0], p[1])), p, c.idb + 16); } }
    /* bottles: a few wash up round the island each day, and the first one you open is your bottle for the day */
    if (c.beach.length > 2 && save.bottleDay !== ck.day) { const seed = hsh(cx, cz, ck.day * 104729 + 7), b = rng(seed); if (b() < BOTTLE_P) { const p = c.beach[Math.floor(b() * c.beach.length)], s = sprite(bottleTex, .8); s.position.set(p[0], Wd.H(p[0], p[1]) + .36, p[1]); X.island.add(s); bottles.push({ s, x: p[0], z: p[1], day: ck.day, seed: seed + 5, ck: c.key }); } }
    if (cReady) wakeC(c, ck, r, of, gone, spot);
  }
  function sleep(key) {
    const L = awake.get(key); if (!L) return; awake.delete(key); for (const p of L.c.props) { p.m = null; p.i = -1; }
    items = items.filter(it => it.ck !== key || (free(it.s), false)); bottles = bottles.filter(b => b.ck !== key || (free(b.s), false));
    crits = crits.filter(o => { if (o.ck !== key) return true; for (const k of ['s', 'cover', 'halo']) if (o[k]) free(o[k]); return false; });
  }
  /* hand the shared stones, logs and rock pools to whatever is near you now */
  /* Plentiful, not cluttered: no screen should show a little heap of pickups. Every shell, creature, heap and bottle near
     you has a fixed rank (from its id, so it is the same for everyone); one with VIEW_MAX higher-ranked neighbours inside
     VIEW_R keeps out of sight until one of them has been picked up. Worked out only when cells wake or sleep, and never
     changed for something close enough to be on screen, so nothing pops in or out in front of you. */
  const rank = o => hsh(o.id != null ? o.id : o.seed, 77, 5);
  function hush(o, q) { o.q = q; if (o.s) o.s.visible = !q && (!o.pile || !!o.shown); if (o.cover) o.cover.visible = !q; if (o.halo) o.halo.visible = !q; }
  function thin() {
    const all = []; for (const it of items) all.push(it); for (const o of crits) if (!cDead(o)) all.push(o); for (const b of bottles) all.push(b);
    for (const o of all) { if (o.qd && Math.hypot(o.x - G.px, o.z - G.pz) < VIEW_KEEP) continue; const pr = rank(o); let n = 0;
      for (const p of all) if (p !== o && Math.hypot(p.x - o.x, p.z - o.z) < VIEW_R && rank(p) > pr) n++;
      o.qd = 1; if (!!o.q !== (n >= VIEW_MAX)) hush(o, n >= VIEW_MAX); }
  }
  let _rm = null;
  function layout() {
    try { thin(); } catch (e) {}
    props = []; rockAt = []; const cnt = { stone: 0, log: 0 };
    for (const L of awake.values()) { for (const p of L.c.props) { const m = propM[p.kind]; if (!m || cnt[p.kind] >= PROP_CAP) { p.m = null; p.i = -1; continue; } p.m = m; p.i = cnt[p.kind]++; props.push(p); setProp(p, 0); } for (const q of L.c.rocks) if (rockAt.length < ROCK_CAP) rockAt.push(q); }
    for (const k in propM) { propM[k].count = cnt[k]; propM[k].instanceMatrix.needsUpdate = true; }
    if (!rockIM) return; _rm = _rm || { M: new THREE.Matrix4(), Q: new THREE.Quaternion(), S: new THREE.Vector3(), P: new THREE.Vector3(), E: new THREE.Euler() }; const { M, Q, S, P, E } = _rm, per = 6;
    rockAt.forEach((p, i) => { const r = rng(p[3]);
      for (let k = 0; k < per; k++) { const a = k / per * 6.283 + r() * .5, d = .8 + r() * .16, s = .8 + r() * .7, x = p[0] + Math.sin(a) * d, z = p[1] + Math.cos(a) * d; E.set(r() * 3, r() * 3, r() * 3); Q.setFromEuler(E); P.set(x, Math.max(Wd.H(x, z), 0) + .04, z); S.set(s, s * .62, s); M.compose(P, Q, S); rockIM.setMatrixAt(i * per + k, M); }
      E.set(-Math.PI / 2, 0, 0); Q.setFromEuler(E); P.set(p[0], p[2] + .08, p[1]); S.set(1, 1, 1); M.compose(P, Q, S); rockWM.setMatrixAt(i, M); });
    rockIM.count = rockAt.length * per; rockWM.count = rockAt.length; rockIM.instanceMatrix.needsUpdate = rockWM.instanceMatrix.needsUpdate = true;
  }
  /* each frame: a new part of the day puts everything away; a few times a second, see which cells are near; wake at most one cell a frame */
  function tend(dt, ck) {
    if (G.area !== 'island') return;
    if ((tendT -= dt) <= 0 || !itemKey) { tendT = .4; const px = G.px, pz = G.pz, C = Wd.CAVE; let changed = false;
      const key = ck.day + '|' + ck.part + '|' + (G.ev.meteor ? 1 : 0) + '|' + ck.season + ck.weather + (cReady && lowNow(ck) ? 'L' : '') + (cReady && wetNow(ck) ? 'W' : '');
      if (key !== itemKey) { itemKey = key; ofMemo = {}; KEY = ck.day * 4 + X.PARTS.indexOf(ck.part); if (!save.picked || save.picked.k !== KEY) save.picked = { k: KEY, ids: [] }; for (const k of Array.from(awake.keys())) sleep(k); changed = true; }
      for (const [k, L] of awake) if (Math.hypot(L.c.x - px, L.c.z - pz) > R_OUT) { sleep(k); changed = true; }
      wakeQ = []; for (let cx = Math.floor((px - R_IN) / CELL); cx <= Math.floor((px + R_IN) / CELL); cx++) for (let cz = Math.floor((pz - R_IN) / CELL); cz <= Math.floor((pz + R_IN) / CELL); cz++) {
        const d = Math.hypot((cx + .5) * CELL - px, (cz + .5) * CELL - pz); if (d < R_IN && !awake.has(cx * 4096 + cz)) wakeQ.push([d, cx, cz]); }
      if (C && !awake.has('cave') && Math.hypot(C.x - px, C.z - pz) < R_IN) wakeQ.push([0, 'cave']);
      wakeQ.sort((a, b) => a[0] - b[0]); if (changed) layout(); }
    if (wakeQ.length) { const q = wakeQ.shift(); wake(q[1] === 'cave' ? caveCell() : cellOf(q[1], q[2]), ck); layout(); }
  }
  /* a treasure X: open ground a fair walk (30 to 85) from a point, never on a path, a plot or another X */
  function mapSpot(x, z, r) {
    const far = p => save.maps.every(m => Math.hypot(m.x - p[0], m.z - p[1]) > 8);
    for (let i = 0; i < 14; i++) { const a = r() * 6.283, d = 30 + r() * 55, c = cellOf(Math.floor((x + Math.sin(a) * d) / CELL), Math.floor((z + Math.cos(a) * d) / CELL)); if (!c.lawn.length) continue;
      const p = c.lawn[Math.floor(r() * c.lawn.length)]; if (far(p) && clearAt(p[0], p[1], 1.2)) return p; }
    const l = liveSpots('lawn').filter(far); return l.length ? l[Math.floor(r() * l.length)] : null;
  }
  /* ---------- the island grew: crab pots and treasure maps left on the old island are moved, once ----------
     (save.isleMig.pots / .maps from the core, or a save from before save.isle existed.) A pot whose spot is no longer
     water of its own kind within reach of the shore goes to that kind of water near its known fishing point, keeping
     what is inside and its timer; an X that is no longer on open ground is redrawn. Anything still good stays put,
     so running this twice changes nothing. */
  const walkable = (x, z) => !!Wd.deckAt(x, z) || (!Wd.waterAt(x, z) && !Wd.blocked(x, z));
  function shoreNear(x, z) { for (const R of [3, 5.5]) for (let a = 0; a < 6.2; a += .524) if (walkable(x + Math.sin(a) * R, z + Math.cos(a) * R)) return true; return false; }
  function potOK(x, z, type, others) { const w = Wd.waterAt(x, z); if (!w || w.type !== type || Wd.deckAt(x, z) || (type !== 'open' && !shoreNear(x, z))) return false; for (const o of others) if (Math.hypot(o.x - x, o.z - z) < 2.5) return false; return true; }
  function seatPot(p, others) {
    const WS = Wd.WATERS || {}; for (const type of [p.w, 'sea']) { const d0 = WS[type] && WS[type].drop; if (!d0) continue;
      for (let R = 0; R <= 48; R += 1.5) for (let a = 0; a < 6.283; a += R ? 1.5 / R : 7) { const x = d0.x + Math.cos(a) * R, z = d0.z + Math.sin(a) * R; if (potOK(x, z, type, others)) { p.x = +x.toFixed(2); p.z = +z.toFixed(2); return true; } } }
    return false;
  }
  const mapOK = p => groundOK(p.x, p.z) && Wd.islandInland(p.x, p.z) > 6 && clearAt(p.x, p.z, .6);
  const moveDue = () => save.isleMig ? !!(save.isleMig.pots || save.isleMig.maps) : save.isle !== 2 && !save.findsIsle;
  function reseat(force) {
    if (!force && !moveDue()) return null; let np = 0, nm = 0;
    if (force || !save.isleMig || save.isleMig.pots) { const done = []; for (const p of save.pots || []) { if (!potOK(p.x, p.z, p.w, done) && seatPot(p, done)) np++; done.push(p); } }
    if (force || !save.isleMig || save.isleMig.maps) { const home = (Wd.place && (Wd.place('plaza') || Wd.place('spawn'))) || { x: G.px, z: G.pz }, list = save.maps || []; for (let i = 0; i < list.length; i++) { const m = list[i]; if (mapOK(m)) continue;
        const q = mapSpot(home.x, home.z, rng(hsh(i, list.length, 5309))); if (q) { m.x = +q[0].toFixed(1); m.z = +q[1].toFixed(1); nm++; } } }
    if (save.isleMig) { delete save.isleMig.pots; delete save.isleMig.maps; if (!Object.keys(save.isleMig).length) delete save.isleMig; } else save.findsIsle = 1;
    if (np || nm) { try { X.writeSave(); } catch (e) {} if (np) setTimeout(() => X.toast('Your crab pots drifted with the tide. They are marked on the map.', 4600), 5000); if (nm) setTimeout(() => X.toast('The island grew, so your treasure maps were redrawn. Each ❌ is on your map.', 4600), np ? 10500 : 5000); }
    return { pots: np, maps: nm };
  }
  function got(f, quiet) {
    const j = save.finds[f.id], first = !j; save.finds[f.id] = { n: (j ? j.n : 0) + 1, first: j ? j.first : Date.now() }; save.pack[f.id] = (save.pack[f.id] || 0) + 1;
    if (f.where === 'star' && !save.wear.includes('hat:star')) { save.wear.push('hat:star'); setTimeout(() => X.toast('⭐ A Star Clip is in your wardrobe!', 3500), 2600); }
    X.writeSave(); X.emit('foundme', f); if (window.ONLINE) ONLINE.event('find', { find: f, first, count: count() });
    if (f.rarity >= 3 && X.NET) X.NET.event('found', { id: f.id }); X.requestsCheck(f.id);
    if (!quiet) card(f, first); return first;
  }
  function card(f, first, opts = {}) {
    const total = LIST.filter(x => x.kind === f.kind).length, have = LIST.filter(x => x.kind === f.kind && save.finds[x.id]).length, e = save.finds[f.id];
    $('cCard').className = 'ccard find rar' + f.rarity; $('cRar').textContent = X.RAR[f.rarity - 1]; $('cStars').innerHTML = '★'.repeat(f.rarity) + '<i>' + '★'.repeat(5 - f.rarity) + '</i>';
    $('cBadges').innerHTML = first ? '<span>New find!</span>' : '';
    const c = $('cFish'), g = c.getContext('2d'); c.width = 300; c.height = 180; try { g.drawImage(NNFindArt.portrait(f, 256), 60, 0, 180, 180); } catch (err) {}
    $('cName').textContent = f.name; $('cSize').innerHTML = `<small>${INFO.kinds[f.kind]}</small>`;
    $('cStats').innerHTML = `<div><b>${e.n}</b>found ever</div><div><b>🐚 ${X.findPrice(f.id).toLocaleString()}</b>${X.hotToday().includes(f.id) ? '🔥 wanted today' : 'sells for'}</div><div class="${first ? 'up' : ''}"><b>${have}/${total}</b>${f.kind === 'bug' ? 'bugs' : f.kind === 'shell' ? 'beach finds' : f.kind === 'creature' ? 'creatures' : 'treasures'}</div>`;
    $('cFact').textContent = f.fact + (first ? homeLine(f) + ' ' + (save.museumF.includes(f.id) ? '' : 'Odalie would love one for the museum. ') + (f.kind === 'creature' ? 'It can live in a tank at home, or Barnaby will buy it.' : f.kind === 'bug' ? 'It can live in a terrarium at home, or Barnaby will buy it.' : 'You can show it off at home, even inside a tank, or sell it to Barnaby.') : save.museumF.includes(f.id) ? '' : ' Odalie would love one for the museum.');
    $('cBtns').innerHTML = opts.release ? '<button class="btn" id="cRel">Let it go</button><button class="btn p" id="cKeep">Keep</button>' : '<button class="btn p" id="cKeep">Lovely!</button><button id="cRel" hidden></button>';
    const done = () => $('catch').classList.remove('on');
    $('cKeep').onclick = () => { X.AU.sfx('pop'); done(); opts.after && opts.after(); };
    $('cRel').onclick = () => { if (--save.pack[f.id] <= 0) delete save.pack[f.id]; X.writeSave(); done(); X.toast(`Off you go, ${f.name}!`); };
    X.AU.sfx(f.rarity >= 3 ? 'rare' : 'catch'); $('catch').classList.add('on');
  }

  /* ---------- bottles, maps and digging ---------- */
  function openBottle(b) {
    if (!b || !bottles.includes(b)) return; for (const o of bottles) free(o.s); bottles = []; save.bottleDay = b.day; const r = rng(b.seed), note0 = NOTES[Math.floor(r() * NOTES.length)], note = note0; X.AU.sfx('pop');
    const p = save.maps.length < 3 && r() < .65 ? mapSpot(b.x, b.z, r) : null;
    if (p) { save.maps.push({ x: +p[0].toFixed(1), z: +p[1].toFixed(1) }); digs(); X.writeSave();
      X.say('Message in a bottle', `${note}\n\n🗺️ There's a treasure map rolled up inside! An ❌ is now on your map (press M).`, [{ t: 'Ooh!', p: true }]); }
    else { const sh = 60 + Math.floor(r() * 10) * 20, note = /map|the X/.test(note0) ? NOTES[0] : note0; X.wallet.earn(sh, 'find'); save.bait += 2; X.writeSave(); X.say('Message in a bottle', `${note}\n\nTucked inside: 🐚 ${sh} and a pinch of bait.`, [{ t: 'Lovely', p: true }]); }
  }
  function digs() { for (const m of digMeshes) X.island.remove(m); digMeshes = save.maps.map(p => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshBasicMaterial({ map: xTex, transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.set(p.x, Wd.H(p.x, p.z) + .06, p.z); m.renderOrder = 2; X.island.add(m); return m; }); }
  function dig(i) {
    const p = save.maps[i]; save.maps.splice(i, 1); digs(); X.AU.sfx('splash'); X.buzz([30, 30, 60]);
    const f = weighted(LIST.filter(x => x.where === 'dig'), Math.random(), 1.6), sh = 50 + Math.floor(Math.random() * 11) * 20; X.wallet.earn(sh, 'find');
    const ex = (window.NN_DECOR || []).filter(d => d.src === 'treasure' && !save.decor[d.id]);
    got(f, true); card(f, save.finds[f.id].n === 1, { after: () => { X.toast(`Also in the chest: 🐚 ${sh}`, 2600); if (ex.length && Math.random() < .4) setTimeout(() => X.giveDecor(ex[Math.floor(Math.random() * ex.length)].id), 1800); } });
  }

  /* ---------- bugs ---------- */
  /* Pass 8: not every bug sits still any more. A bug row may carry a move (finddata.js MV):
       crawl   walks the ground (or round a sunny stone) in little runs and pauses; scuttles if you run at it.
               Get ahead of it or wait for a pause: a swing at a walking bug from behind may miss.
       snail   very slow; rush it and it tucks itself in for a moment (you cannot net it then). Never flees.
       climb   goes up, down and round a tree trunk; out of reach when high up or round the far side.
       hop     leaps away when you come near, in arcs, and is puffed out after a few hops.
       patrol  flies a round between perches; net it on a perch or as it passes low.
       skate   glides about on the pond or river, in and out of reach of the bank.
       hide    sits under a stone or log (props built here) until you nudge it, then scurries about for a moment.
       rustle  only a shiver in the grass until you tiptoe close, then it peeks out.
       swarm   a little cloud; one swing catches one.
     Slow, sit-about bugs (SLOW) have their own small cap so they never use up the lively slots.
     Tuning: speeds in startMove; REST, MOVING, SPOOKS, HOPS, PERCH, OUT_T below are by rarity 1..5. */
  const SIDE = { bee: 1, cricket: 1, snail: 1, caterpillar: 1, hopper: 1, slug: 1, mantis: 1, flea: 1 };
  const SLOW = { snail: 1, hide: 1, rustle: 1 }, GND = { crawl: 1, snail: 1, hop: 1, hide: 1, rustle: 1 };
  const MAX_LIVE = 1, MAX_SLOW = 1, MAX_ALL = 2, NUDGE_R = 2.2, CLIMB_REACH = 2.05, PROP_SEED = 6161;
  const REST = [2.6, 2.2, 1.7, 1.3, 1.0], MOVING = [.1, .18, .25, .3, .35], SPOOKS = [4, 3, 3, 2, 2], HOPS = [2, 3, 4, 5, 6], PERCH = [6, 5, 3.6, 2.8, 2.2], OUT_T = [5, 4.2, 3.4, 2.8, 2.3];
  const WHY = { high: 'Too high to reach. Wait for it to climb down.', far: 'It is round the far side of the trunk. Wait, or tiptoe round.', tuck: 'It has tucked itself in. Keep still a moment.', air: 'Wait for it to come down.' };
  const MOVE_SAY = { crawl: 'It walks about in little runs. Get ahead of it, or wait for it to pause.', snail: 'Slow and shy: rush it and it tucks itself in for a while.', climb: 'It climbs up, down and round the trunk. Wait until it is low and on your side.',
    hop: 'It hops away when you come near, but it tires after a few hops.', patrol: 'It flies a round between perches. Wait by one, or net it as it passes low.', skate: 'It glides about on the water. Wait on the bank until it drifts close.',
    hide: 'It hides under stones and logs. Nudge one that wobbles, then be quick.', rustle: 'Look for a shiver in the grass and tiptoe up until it peeks out.', swarm: 'They dance in a little cloud. One swing catches one.' };
  Object.assign(WHERE, { ground: 'walking over open ground', rocks: 'on the sunny stones dotted about the island', logs: 'under stones and logs (give one a nudge)', pondtop: 'gliding on the pond, the lake and the rivers' });
  const rnd = Math.random, fresh = w => w.type !== 'sea' && w.type !== 'pier' && w.type !== 'deep' && w.type !== 'reef' && w.type !== 'cave' && w.type !== 'open' && w.type !== 'fall';
  const groundOK = (x, z) => !Wd.waterAt(x, z) && !Wd.blocked(x, z) && !Wd.deckAt(x, z) && Wd.slope(x, z) < .5 && Wd.H(x, z) > .2;
  let props = [], propM = {}, flips = {}, _o3 = null;
  /* small flat stones and logs for bugs to sun on and hide under: two instanced meshes shared by all the ones near you
     (each cell of the island has its own few, always in the same places; see cellOf and layout) */
  function buildProps() {
    const geo = { stone: new THREE.DodecahedronGeometry(.44, 1), log: new THREE.CylinderGeometry(.2, .23, 1.05, 8) }; geo.stone.scale(1, .5, 1); geo.log.rotateZ(Math.PI / 2);
    const mat = { stone: Wd.lam({ map: Wd.TX.rock }), log: Wd.lam({ map: Wd.TX.bark }) };
    for (const k of ['stone', 'log']) { const m = new THREE.InstancedMesh(geo[k], mat[k], PROP_CAP); m.count = 0; m.receiveShadow = true; m.frustumCulled = false; X.island.add(m); propM[k] = m; }
  }
  function setProp(p, tip) { if (!p.m || p.i < 0) return; _o3 = _o3 || new THREE.Object3D(); _o3.rotation.order = 'YXZ'; _o3.position.set(p.x, p.y + tip * .2, p.z); _o3.rotation.set(tip * .55, p.rot, 0); _o3.scale.setScalar(p.sc); _o3.updateMatrix(); p.m.setMatrixAt(p.i, _o3.matrix); p.m.instanceMatrix.needsUpdate = true; }
  function flipTex(f) { if (flips[f.id]) return flips[f.id]; const t = NNFindArt.texture(f).clone(); t.wrapS = THREE.RepeatWrapping; t.repeat.x = -1; t.offset.x = 1; t.needsUpdate = true; return (flips[f.id] = t); }
  const nearLand = (x, z) => { for (let k = 0; k < 6; k++) { const a = k * 1.047, lx = x + Math.sin(a) * 2, lz = z + Math.cos(a) * 2; if (!Wd.waterAt(lx, lz) && !Wd.blocked(lx, lz)) return true; } return false; };

  /* force = a bug row to put next to you (for testing); mode 1 = lively kinds only, 2 = slow kinds only; cred = walking credit in hand */
  function spawnBug(c, force, mode, cred) {
    const dbg = !!force; let f = force;
    if (!f) { const avail = LIST.filter(x => x.kind === 'bug' && out(x, c) && (mode === 1 ? !SLOW[x.move] : mode === 2 ? !!SLOW[x.move] : true) && (cred == null || cred >= 1 || SLOW[x.move])); if (!avail.length) return null; f = pickSoft(avail, Math.random(), ctxAt(G.px, G.pz)); if (!f) return null; }
    const mv = f.move || null, dist = p => Math.hypot(p[0] - G.px, p[1] - G.pz);
    const near = a => dbg ? a.slice().sort((p, q) => dist(p) - dist(q)).slice(0, 1) : a.filter(p => { const d = dist(p); return d > BUG_AT[0] && d < BUG_AT[1]; });
    let p = null, y = 0, r = 1, tree = null, ang = 0, prop = null, wy = null, wtp = null;
    if (f.where === 'flowers') { const l = near(nearList('flowers', G.px, G.pz, 30)); p = l[Math.floor(Math.random() * l.length)]; if (p) y = Wd.H(p[0], p[1]) + .8; }
    else if (f.where === 'trees') { const l = near(nearList('trees', G.px, G.pz, 30).map(t => [t.x, t.z, t.s])); const t = l[Math.floor(Math.random() * l.length)]; if (t) { const a = Math.atan2(G.px - t[0], G.pz - t[1]) + (Math.random() - .5); p = [t[0] + Math.sin(a) * .42 * t[2], t[1] + Math.cos(a) * .42 * t[2]]; y = Wd.H(t[0], t[1]) + 1.1 + Math.random() * .5; r = 0; tree = t; ang = a; } }
    else if (f.where === 'lights') { const l = near(nearList('lanterns', G.px, G.pz, 30)); p = l[Math.floor(Math.random() * l.length)]; if (p) { let fl = null; try { fl = window.NNWays && NNWays.lantern && NNWays.lantern(); } catch (e) {} y = Wd.H(p[0], p[1]) + (fl && Math.hypot((fl.px != null ? fl.px : fl.x) - p[0], (fl.pz != null ? fl.pz : fl.z) - p[1]) < .6 ? 1 : 1.9); r = .7; } }
    else if (f.where === 'beach') { const l = near(liveSpots('beach')); p = l[Math.floor(Math.random() * l.length)]; if (p) { y = Wd.H(p[0], p[1]) + .34; r = 0; } }
    else if (f.where === 'rocks' || f.where === 'logs') { const l = near(props.filter(q => !q.bug && (f.where === 'logs' || q.kind === 'stone')).map(q => [q.x, q.z, q])), q = l[Math.floor(Math.random() * l.length)]; if (q) { prop = q[2]; p = [q[0], q[1]]; y = prop.y + .26; r = 0; } }
    else for (let i = 0; i < (dbg ? 60 : 14) && !p; i++) { const a = Math.random() * 6.28, d = dbg ? 3 + Math.random() * 3.5 : BUG_AT[0] + Math.random() * (BUG_AT[1] - BUG_AT[0]), x = G.px + Math.cos(a) * d, z = G.pz + Math.sin(a) * d, w = Wd.waterAt(x, z);
      if (f.where === 'water' || f.where === 'pondtop') { if (w && fresh(w) && !(f.where === 'pondtop' && (w.type === 'pond' || w.type === 'lake') && window.NNWays && NNWays.frozen && NNWays.frozen()) && !Wd.blocked(x + Math.cos(a + 3.14) * 2.2, z + Math.sin(a + 3.14) * 2.2)) { p = [x, z]; wtp = w.type; wy = w.y; y = w.y + (f.where === 'pondtop' ? .2 : .5); r = f.where === 'pondtop' ? 0 : 1.3; } }
      else if (!w && Wd.H(x, z) > (f.where === 'ground' || marshy(x, z) ? .45 : .85) && !Wd.blocked(x, z) && Wd.slope(x, z) < .3 && (f.where !== 'ground' || !Wd.deckAt(x, z)) && (dbg || offPath(x, z))) { p = [x, z]; y = Wd.H(x, z) + .28; r = .5; } }
    if (!p || (!dbg && bugs.some(b => Math.hypot(b.bx - p[0], b.bz - p[1]) < 9))) return null;
    if (!dbg && quietAt.some(q => q.t > G.t && Math.hypot(q.x - p[0], q.z - p[1]) < QUIET_R)) return null;   // a spot a runner emptied stays quiet for a while
    if (!dbg && homeK(f, ctxAt(p[0], p[1], wtp)) === 0) return null;   // not its home: it does not live here
    const s = sprite(NNFindArt.texture(f), f.rarity >= 4 ? 1.05 : .85); s.material.opacity = 0; s.position.set(p[0], y, p[1]); X.island.add(s);
    /* a bug on a trunk is drawn over the leaves, or the high camera would never see it */
    if (f.where === 'trees') { s.material.depthTest = false; s.renderOrder = 5; }
    const b = { f, s, bx: p[0], bz: p[1], by: y, x: p[0], z: p[1], r, t0: Math.random() * 9, a: 0, state: 'idle', life: (45 + Math.random() * 50) * (SLOW[mv] ? 2 : 1), size: s.scale.x, wing: mv ? mv === 'swarm' : f.where === 'flowers' || f.where === 'lights' || f.where === 'water', mv, dbg };
    bugs.push(b); dress(b, wy != null ? wy : Wd.H(p[0], p[1]));
    if (mv) startMove(b, tree, ang, prop, wy);
    return b;
  }
  function startMove(b, tree, ang, prop, wy) {
    const j = b.f.jumpy || 0, mv = b.mv; b.r = mv === 'swarm' ? 1.1 : 0; b.ph = 'rest'; b.pt = .5 + rnd() * 1.5; b.h = rnd() * 6.28; b.ox = b.bx; b.oz = b.bz; b.spooks = 0; b.va = 1; b.sq = 1; b.nosit = mv !== 'rustle' && mv !== 'swarm'; b.gnd = !!GND[mv];
    if (mv === 'crawl' || mv === 'snail') { b.v = mv === 'snail' ? .14 + j : .55 + j * 1.1; b.calm = mv === 'snail'; if (prop) { b.prop = prop; prop.bug = b; b.th = rnd() * 6.28; b.dir = rnd() < .5 ? 1 : -1; } }
    else if (mv === 'climb') { if (!tree) { b.mv = null; return; } b.tree = tree; b.th = ang; b.ty = Wd.H(tree[0], tree[1]); b.cy = b.by - b.ty; b.v = .4 + j * .5; b.du = 0; b.dth = 0; b.hd = null; b.rot = 0; }
    else if (mv === 'hop') { b.calm = true; b.hopN = 0; b.pt = 0; }
    else if (mv === 'patrol') { b.perch = perches(b); b.pi = 0; b.ph = 'perch'; b.pt = 2 + rnd() * 3; b.leg = 0; }
    else if (mv === 'skate') { b.v = 0; b.tx = b.bx; b.tz = b.bz; }
    else if (mv === 'hide') { if (!prop) { b.mv = null; return; } b.calm = true; b.prop = prop; prop.bug = b; b.hid = true; b.off = true; b.va = 0; b.v = .9 + j * 1.2; b.out = 0; b.tipT = 0; b.wt = rnd() * 3; }
    else if (mv === 'rustle') { b.hid = true; b.off = true; b.va = 0; b.tuft = sprite(Wd.TX.tuft, .95); b.tuft.material.opacity = 0; b.tuft.position.set(b.bx, b.gy + .3, b.bz); X.island.add(b.tuft); }
    else if (mv === 'swarm') { b.n = 3; b.extra = [0, 1].map(() => { const e = sprite(NNFindArt.texture(b.f), b.size * .8); e.material.opacity = 0; e.position.copy(b.s.position); X.island.add(e); return e; }); }
  }
  /* where a patrolling flyer rests: [x, z, y, ground y] */
  function perches(b) {
    const w = b.f.where, list = [[b.bx, b.bz, b.by, b.gy]], far = (x, z) => list.every(q => Math.hypot(q[0] - x, q[1] - z) > 2.5);
    if (w === 'flowers' || w === 'lights') { const R = w === 'flowers' ? 11 : 26, up = w === 'flowers' ? .8 : 1.9, src = nearList(w === 'flowers' ? 'flowers' : 'lanterns', b.bx, b.bz, R);
      for (const p of src) { if (list.length >= 4) break; const d = Math.hypot(p[0] - b.bx, p[1] - b.bz); if (d > 2.5 && d < R && far(p[0], p[1])) { const h = Wd.H(p[0], p[1]); list.push([p[0], p[1], h + up, h + .09]); } } }
    for (let i = 0; i < 40 && list.length < 3; i++) { const a = rnd() * 6.28, d = 2.5 + rnd() * 3.5, x = b.bx + Math.sin(a) * d, z = b.bz + Math.cos(a) * d, wt = Wd.waterAt(x, z); if (!far(x, z)) continue;
      if (w === 'water') { if (wt && fresh(wt) && nearLand(x, z)) list.push([x, z, wt.y + .5, wt.y + .09]); } else if (!wt && !Wd.blocked(x, z)) { const h = Wd.H(x, z); list.push([x, z, h + .7, h + .09]); } }
    return list;
  }
  function fly(b, high) { const P = b.perch; b.pj = (b.pi + 1 + (P.length > 2 && rnd() < .3 ? 1 : 0)) % P.length; if (b.pj === b.pi) b.pj = (b.pi + 1) % P.length; const a = P[b.pi], z = P[b.pj];
    b.ph = 'fly'; b.pt = 0; b.dur = Math.max(1.2, Math.hypot(z[0] - a[0], z[1] - a[1]) / 2.8); b.leg++; b.lift = high || b.leg % 2 ? 1.8 : .5; b.h = Math.atan2(z[0] - a[0], z[1] - a[1]); }
  function hop(b) {
    const j = b.f.jumpy || 0, away = Math.atan2(b.bx - G.px, b.bz - G.pz), L = 2.6 + j * 2.2;
    for (let k = 0; k < 5; k++) { const a = away + (rnd() - .5) * 1.8 + k * 1.1, x = b.bx + Math.sin(a) * L, z = b.bz + Math.cos(a) * L; if (!groundOK(x, z)) continue;
      b.x0 = b.bx; b.z0 = b.bz; b.x1 = x; b.z1 = z; b.h = a; b.ph = 'air'; b.pt = 0; b.sq = 1; if (Math.hypot(b.bx - G.px, b.bz - G.pz) < 10) X.AU.sfx('pop'); return; }
    b.ph = 'tired'; b.pt = 6;
  }
  function nudgeBug(b) {
    if (!b.hid || b.mv !== 'hide') return; if (b.shy > 0) { X.toast('It has gone very still under there. Give it a moment.', 2400); return; } const rr = Math.min(5, Math.max(1, b.f.rarity || 1)) - 1, j = b.f.jumpy || 0, p = b.prop;
    b.hid = false; b.off = false; b.tipT = .6; b.out = OUT_T[rr] * (bugsFound() < 3 ? 1.8 : 1); b.ph = 'run'; b.pt = .6 + j * .5; b.h = Math.atan2(p.x - G.px, p.z - G.pz) + (rnd() - .5) * 1.6; b.ox = p.x; b.oz = p.z;
    X.me.userData.swing = 1; X.AU.sfx('pop'); X.buzz([15]); G.ry = Math.atan2(p.x - G.px, p.z - G.pz);
  }
  /* each frame, for a bug with a move: where it is (bx, bz, by, gy), whether it can be netted (off, why), whether it is on the move (mov) */
  function moveBug(b, dt, d, rr, easy) {
    const mv = b.mv, j = b.f.jumpy || 0, rush = G.speed > .5; b.mov = false;
    if (mv === 'hide') { const p = b.prop;
      if (b.tipT > 0) { b.tipT -= dt; setProp(p, Math.sin(Math.PI * Math.max(0, b.tipT) / .6)); }
      else if (b.hid && b.shy > 0) { if (b.wk) { setProp(p, 0); b.wk = false; } }
      else if (b.hid) { b.wt += dt; const k = Math.pow(Math.max(0, Math.sin(b.wt * 1.9)), 10); if (k > .01 || b.wk) { setProp(p, k * .3 * Math.sin(b.wt * 30)); b.wk = k > .01; } }
      if (b.hid) return;
      b.out -= dt; if (b.out <= 0) b.ph = 'home';
      if (b.ph === 'home') { b.h = Math.atan2(p.x - b.bx, p.z - b.bz); if (Math.hypot(p.x - b.bx, p.z - b.bz) < .3) { b.hid = true; b.off = true; b.bx = p.x; b.bz = p.z; b.gy = Wd.H(p.x, p.z) + .09; if (++b.spooks >= (easy ? 9 : SPOOKS[rr])) b.life = -1; return; } } }
    if (mv === 'crawl' || mv === 'snail' || mv === 'hide') {
      b.pt -= dt;
      if (mv === 'snail') {
        if (b.ph === 'tuck') { b.off = true; b.why = 'tuck'; b.sq += (.68 - b.sq) * Math.min(1, dt * 8); if (d < 3 && rush) b.pt = Math.max(b.pt, 1.2); if (b.pt <= 0) { b.ph = 'rest'; b.pt = .6; b.off = false; } return; }
        b.sq += (1 - b.sq) * Math.min(1, dt * 5); if (!easy && d < 2.2 + rr * .35 && rush) { b.ph = 'tuck'; b.pt = 2.4 + rr * .7; if (d < 6) X.AU.sfx('pop'); return; } }
      else if (mv === 'crawl' && b.ph !== 'run' && rush && !easy && d < 3.6 + j) { b.ph = 'run'; b.pt = .8 + j; if (b.prop) b.dir = -b.dir; else b.h = Math.atan2(b.bx - G.px, b.bz - G.pz) + (rnd() - .5); }
      if (b.pt <= 0 && b.ph !== 'home') {
        if (b.ph === 'rest') { b.ph = 'go'; b.pt = 1.2 + rnd() * 1.8; b.h += (rnd() - .5) * 1.8; if (b.prop && mv !== 'hide' && rnd() < .3) b.dir = -b.dir; }
        else { b.ph = 'rest'; b.pt = (mv === 'hide' ? .55 : REST[rr]) * (.6 + rnd() * .8) * (easy ? 1.6 : 1); } }
      const v = b.ph === 'rest' ? 0 : b.v * (b.ph === 'run' ? 2.4 : b.ph === 'home' ? 1.7 : 1); if (v <= 0) return; b.mov = true;
      if (b.prop && mv !== 'hide') { const p = b.prop, R = .52 * p.sc; b.th += b.dir * v * .6 / R * dt; b.bx = p.x + Math.sin(b.th) * R; b.bz = p.z + Math.cos(b.th) * R; b.h = b.th + b.dir * Math.PI / 2; const gh = Wd.H(b.bx, b.bz); b.gy = gh + .09; b.by = gh + .34; return; }
      const nx = b.bx + Math.sin(b.h) * v * dt, nz = b.bz + Math.cos(b.h) * v * dt, far = Math.hypot(nx - b.ox, nz - b.oz) > (mv === 'hide' ? 4 : 7);
      if ((far && b.ph !== 'home') || !groundOK(nx, nz)) { b.h = far ? Math.atan2(b.ox - b.bx, b.oz - b.bz) + (rnd() - .5) * .8 : b.h + 2.4 + rnd() * 1.5; if (b.ph === 'run') b.ph = 'go'; if (b.ph === 'home') { b.bx = nx; b.bz = nz; } }
      else { b.bx = nx; b.bz = nz; const gh = Wd.H(nx, nz); b.gy = gh + .09; b.by = gh + .34; }
      return; }
    if (mv === 'climb') { const t = b.tree, top = Math.max(2.45, 2.4 * t[2]); b.pt -= dt;
      if (b.ph === 'scoot') { b.cy = Math.min(top, b.cy + dt * 1.8); b.hd = null; b.rot = 0; b.mov = true; if (b.cy >= top) { b.ph = 'rest'; b.pt = 2.5 + rnd() * 2; } }
      else if (b.pt <= 0) {
        if (b.ph === 'rest') { b.ph = 'go'; b.pt = 1 + rnd() * 2; const k = rnd(); b.du = b.cy > 1.9 ? -1 : k < .35 ? 1 : k < .7 ? -1 : 0; b.dth = b.du ? (rnd() - .5) * .5 : rnd() < .5 ? 1 : -1; }
        else { b.ph = 'rest'; b.pt = REST[rr] * (.6 + rnd() * .8) * (easy ? 1.6 : 1); } }
      if (b.ph === 'go') { b.cy += b.du * b.v * dt; b.th += b.dth * (.5 + j * .5) * dt; if (b.cy < .55) { b.cy = .55; b.du = 1; } if (b.cy > top) { b.cy = top; b.du = -1; } b.mov = true;
        if (b.du) { b.hd = null; b.rot = b.du > 0 ? 0 : Math.PI; } else b.hd = b.th + (b.dth > 0 ? 1 : -1) * Math.PI / 2; }
      const rad = (.34 - .12 * b.cy / (2.6 * t[2])) * t[2] + .1; b.bx = t[0] + Math.sin(b.th) * rad; b.bz = t[1] + Math.cos(b.th) * rad; b.by = b.ty + b.cy;
      const high = b.cy > CLIMB_REACH; b.off = high || Math.abs(X.angTo(b.th, Math.atan2(G.px - t[0], G.pz - t[1]))) > 1.9; b.why = high ? 'high' : 'far'; return; }
    if (mv === 'hop') {
      if (b.ph === 'air') { b.pt += dt; const u = Math.min(1, b.pt / .5); b.bx = b.x0 + (b.x1 - b.x0) * u; b.bz = b.z0 + (b.z1 - b.z0) * u; const gh = Wd.H(b.bx, b.bz); b.gy = gh + .09; b.by = gh + .3 + Math.sin(u * Math.PI) * 1.3; b.off = true; b.why = 'air'; b.mov = true;
        if (u >= 1 && b.bolt) { b.life = -1; b.fv = 8; return; }
        if (u >= 1) { b.off = false; b.hopN++; b.spooks++; if (b.hopN >= (easy ? 1 : HOPS[rr])) { b.ph = 'tired'; b.pt = easy ? 12 : 5 + (4 - rr) * .8; } else { b.ph = 'rest'; b.pt = .25; } } return; }
      b.pt -= dt;
      if (b.ph === 'tired') { b.sq = 1 + Math.sin(G.t * 9) * .06; if (b.pt <= 0) { b.ph = 'rest'; b.hopN = 0; b.sq = 1; if (b.spooks > HOPS[rr] * 3) b.life = -1; } return; }
      if (b.ph === 'crouch') { b.alert = .3; b.sq = .84; if (b.pt <= 0) { b.alert = 0; hop(b); } return; }
      if (b.pt <= 0 && d < (2.3 + j * 1.4) * (rush ? 1 : .75)) { b.ph = 'crouch'; b.pt = .35 + (4 - rr) * .05; }
      return; }
    if (mv === 'patrol') { const P = b.perch; if (P.length < 2) return;
      if (b.ph === 'perch') { b.pt -= dt; b.wing = false; if (b.pt <= 0) fly(b); return; }
      b.pt += dt; const u = Math.min(1, b.pt / b.dur), a = P[b.pi], z = P[b.pj], e = u * u * (3 - 2 * u), up = Math.sin(u * Math.PI) * b.lift;
      b.bx = a[0] + (z[0] - a[0]) * e; b.bz = a[1] + (z[1] - a[1]) * e; b.gy = a[3] + (z[3] - a[3]) * e; b.by = a[2] + (z[2] - a[2]) * e + up; b.off = up > .75; b.why = 'air'; b.wing = true; b.mov = true;
      if (u >= 1) { b.pi = b.pj; b.ph = 'perch'; b.pt = PERCH[rr] * (.7 + rnd() * .6) * (easy ? 1.6 : 1); b.off = false; }
      return; }
    if (mv === 'skate') { b.pt -= dt;
      if (b.pt <= 0 || b.dart) { const away = Math.atan2(b.ox - G.px, b.oz - G.pz);
        for (let k = 0; k < 6; k++) { const a = b.dart ? away + (rnd() - .5) : rnd() * 6.28, R = b.dart ? 2.6 : rnd() * 2.6, x = b.ox + Math.sin(a) * R, z = b.oz + Math.cos(a) * R, w = Wd.waterAt(x, z); if (w && fresh(w)) { b.tx = x; b.tz = z; b.v = b.dart ? 4.6 : 2.2 + j; b.h = Math.atan2(x - b.bx, z - b.bz); break; } }
        b.dart = false; b.pt = 1 + rnd() * (2.2 - rr * .3); }
      if (b.v > .05) { const dx = b.tx - b.bx, dz = b.tz - b.bz, L = Math.hypot(dx, dz); if (L < .08) b.v = 0; else { const st = Math.min(L, b.v * dt); b.bx += dx / L * st; b.bz += dz / L * st; b.v *= Math.pow(.25, dt); b.mov = b.v > 1; } }
      return; }
    if (mv === 'rustle') {
      if (b.sl) { b.sl.t += dt; const u = Math.min(1, b.sl.t / .5); b.bx = b.sl.x0 + (b.sl.x1 - b.sl.x0) * u; b.bz = b.sl.z0 + (b.sl.z1 - b.sl.z0) * u; const gh = Wd.H(b.bx, b.bz); b.gy = gh + .09; b.by = gh + .28; if (u >= 1) b.sl = null; }
      const tm = b.tuft.material;
      if (b.hid) { b.tuft.position.set(b.bx, b.gy + .3, b.bz); tm.rotation = b.shy > 0 && !b.sl ? 0 : Math.sin(G.t * 15) * .16 * (b.sl || Math.sin(G.t * 1.7 + b.t0) > -.3 ? 1 : .12); tm.opacity = b.a;
        /* run at it and it slips away under the grass; tiptoe and it peeks out */
        if (!b.sl && rush && !easy && d < 2.6 + j * 1.6) { if (!spook(b)) b.life = -1; }
        else if (!b.sl && d < 2.3 && !rush && !(b.shy > 0)) { b.hid = false; b.off = false; b.sat = 0; X.AU.sfx('pop'); } }
      else tm.opacity += (0 - tm.opacity) * Math.min(1, dt * 6);
      return; }
    if (mv === 'swarm') { for (let k = 0; k < b.extra.length; k++) { const e = b.extra[k], a = G.t * (1.3 + k * .5) + k * 2.4; e.position.set(b.x + Math.cos(a) * .55, b.s.position.y + Math.sin(G.t * 2.2 + k * 2) * .28, b.z + Math.sin(a) * .55); e.scale.copy(b.s.scale).multiplyScalar(.8); e.material.opacity = b.a; } }
  }
  /* a frightened mover has its own way out before it leaves for good: true = it dealt with it and stays on the island */
  function spook(b) {
    const rr = Math.min(5, Math.max(1, b.f.rarity || 1)) - 1, j = b.f.jumpy || 0, mv = b.mv, away = Math.atan2(b.bx - G.px, b.bz - G.pz);
    if (mv === 'swarm') return false;
    if (mv === 'snail') { b.ph = 'tuck'; b.pt = 2.4 + rr * .7; b.alert = 0; return true; }
    if (mv === 'hop') { if (b.ph !== 'air') hop(b); b.alert = 0; return true; }
    if (mv === 'hide') { if (!b.hid) { b.ph = 'run'; b.pt = .8 + j * .6; b.h = away + (rnd() - .5); } return true; }
    if (++b.spooks > (bugsFound() < 3 ? 9 : SPOOKS[rr])) return false;
    if (mv === 'crawl') { b.ph = 'run'; b.pt = 1 + j; if (b.prop) b.dir = -b.dir; else b.h = away + (rnd() - .5) * 1.2; }
    else if (mv === 'climb') b.ph = 'scoot';
    else if (mv === 'patrol') { if (b.perch.length < 2) return false; if (b.ph === 'perch') fly(b, true); }
    else if (mv === 'skate') b.dart = true;
    else if (mv === 'rustle') { let to = null; for (let k = 0; k < 6 && !to; k++) { const a = away + (rnd() - .5) * 1.6 + k, L = 3 + rnd() * 1.5, x = b.bx + Math.sin(a) * L, z = b.bz + Math.cos(a) * L; if (groundOK(x, z) && Wd.H(x, z) > (marshy(x, z) ? .45 : .85)) to = [x, z]; }
      if (!to) return false; b.hid = true; b.off = true; b.sl = { t: 0, x0: b.bx, z0: b.bz, x1: to[0], z1: to[1] }; }
    if (Math.hypot(b.bx - G.px, b.bz - G.pz) < 9) X.AU.sfx('pop'); b.alert = 0; b.sat = 0; return true;
  }
  /* walking bugs face the way they go: pictures drawn from above turn, pictures drawn from the side flip */
  function orient(b, dt) {
    const m = b.s.material, e = X.cam.matrixWorld.elements, climbV = b.mv === 'climb' && b.hd == null, hd = b.mv === 'climb' ? b.hd : b.h, still = b.mv === 'swarm' || (b.mv === 'patrol' && b.ph === 'perch') || (b.mv === 'rustle');
    let rot = 0;
    if (SIDE[b.f.art.shape]) {
      if (climbV) rot = b.rot ? -Math.PI / 2 : Math.PI / 2;
      else if (hd != null && !still) { const sx = Math.sin(hd) * e[0] + Math.cos(hd) * e[2]; if (Math.abs(sx) > .2 && (sx < 0) !== !!b.flip) { b.flip = sx < 0; m.map = b.flip ? flipTex(b.f) : NNFindArt.texture(b.f); } }
      if (b.flip) rot = -rot;
    } else if (climbV) rot = b.rot || 0;
    else if (hd != null && !still) rot = Math.atan2(Math.sin(hd) * e[4] + Math.cos(hd) * e[6], Math.sin(hd) * e[0] + Math.cos(hd) * e[2]) - Math.PI / 2;
    let dr = (rot - m.rotation) % 6.28319; if (dr > Math.PI) dr -= 6.28319; if (dr < -Math.PI) dr += 6.28319; m.rotation += dr * Math.min(1, dt * 9);
  }
  /* how much likelier a swing is to miss because the bug is on the move (nothing if you are in front of it) */
  function movePen(b, rr) { if (!b.mov) return 0; if (b.mv === 'climb') return MOVING[rr] * .6; return Math.abs(X.angTo(b.h, Math.atan2(G.px - b.x, G.pz - b.z))) < 1 ? 0 : MOVING[rr]; }
  function hintFor(b, nd) {
    if (b.hid && b.shy > 0) return 'It has gone very quiet. Stand still a moment\u2026';
    if (b.hid) return b.mv === 'hide' ? (nd < NUDGE_R ? (X.TOUCH ? 'Tap it or press Nudge!' : 'Press Nudge! (E)') : 'Something is hiding under there. Walk up and give it a nudge.') : 'Something is rustling in the grass. Tiptoe closer\u2026';
    if (b.off) return WHY[b.why] || 'Wait a moment\u2026';
    if (b.mv === 'hop' && b.ph === 'tired') return nd < REACH_B ? (X.TOUCH ? 'It is puffed out. Tap it or press Net!' : 'It is puffed out. Press Net! (E)') : 'It is puffed out. Now is your chance!';
    if (nd < REACH_B) return X.TOUCH ? 'Tap the bug or press Net!' : 'Press Net! (E)';
    if (b.mv === 'skate') return 'It is skating about. Wait on the bank until it drifts close.';
    if (b.mv === 'patrol') return b.ph === 'perch' ? 'It has settled. Walk up until its ring turns green.' : 'It is on its rounds. Wait by a perch, or net it as it passes low.';
    return b.mv === 'hop' ? 'A hopper! Follow it until it tires.' : b.mov ? 'A bug on the move! Get ahead of it, or wait for it to pause.' : 'A bug! Walk up until its ring turns green.';
  }
  /* Bugs are small and the camera is high, so each one gets help being seen: it is drawn bigger the further out the
     camera is, a ring on the ground shows where it is (white, green when your net can reach, orange when it is
     getting nervous), a ❗ pops up before it flees so you have time to slow down, the camera leans in when one is
     close, and near a bug you tiptoe by yourself. Jumpy bugs notice you from further off than the tiptoe zone. */
  const REACH_B = 2.6, TIP_R = 3.2, WALK_BUG = 30, BUG_SAVED = 1.5, BUG_GAP = [9, 18], BUG_AT = [10, 26]; let bugFrom = null, bugCred = 0;
  /* Running (game.js: G.running is true while the run button is on and you are moving) is the quick way about, and the
     price is that it startles things. A runner within RUN_R (a little more for rarer bugs) makes a bug nervous at once;
     fright builds faster the nearer you are and at RUN_FR it is gone for good, each kind in its own way. Hidden bugs
     stay hidden and keep still (shy) until you have stopped running near them for SHY_T seconds. Where a bug was
     frightened off stays empty for QUIET_T seconds. Walking and tiptoeing are exactly as before. */
  const RUN_R = 9, RUN_RR = .5, RUN_FR = .5, SHY_T = 5, QUIET_T = 70, QUIET_R = 14, RUN_KEY = 'nibblenook-runtold'; let quietAt = [], runSaid = null;
  function runTold(bit, msg) { if (runSaid === null) { try { runSaid = +localStorage.getItem(RUN_KEY) || 0; } catch (e) { runSaid = 0; } } if (runSaid & bit) return; runSaid |= bit; try { localStorage.setItem(RUN_KEY, runSaid); } catch (e) {} X.toast(msg, 4600); }
  function runNear(b, dt, d, rr, easy) {
    const R = (RUN_R + rr * RUN_RR) * (easy ? .7 : 1); if (d > R) { if (b.fr) b.fr = Math.max(0, b.fr - dt); return false; }
    if (b.hid) { b.shy = SHY_T; return false; }
    if (b.mv === 'snail') { if (b.ph === 'tuck') b.pt = Math.max(b.pt, 1.2); else if (d < R * .5) { b.ph = 'tuck'; b.pt = 2.4 + rr * .7; } return false; }
    if (b.mv === 'hide') { b.ph = 'home'; b.out = 0; b.shy = SHY_T; return false; }
    if (b.bolt) return false;
    b.alert = Math.max(b.alert, .2); b.fr = (b.fr || 0) + dt * (.6 + 3.2 * (1 - d / R)); if (b.fr < RUN_FR) return false;
    runTold(1, 'Running startles the bugs. Slow down when you see one.');
    quietAt = quietAt.filter(q => q.t > G.t); quietAt.push({ x: b.bx, z: b.bz, t: G.t + QUIET_T }); if (quietAt.length > 6) quietAt.shift(); bugT = Math.max(bugT, 12 + Math.random() * 8);
    if (b.mv === 'rustle') { if (spook(b)) { b.shy = SHY_T; b.fr = 0; return false; } return true; }
    if (b.mv === 'hop') { if (b.ph !== 'air') hop(b); if (b.ph === 'air') { b.bolt = true; return false; } }
    if (b.mv === 'skate') b.gnd = true;
    b.fv = 8; return true;
  }
  /* How hard a bug is, by rarity 1..5 (owner: "slightly harder... especially rarer bugs. I shouldn't have a 100% success rate").
     Rarer bugs get nervous sooner and from further off, don't let you tiptoe automatically, won't sit still under the net
     for long, and may dodge a swing. Your first three bugs ever are as easy as before. */
  const NERVE = [.75, .68, .58, .48, .4], DODGE = [0, .08, .16, .25, .33], SIT = [9, 5, 3.2, 2.4, 1.8];
  const bugsFound = () => Object.keys(save.finds || {}).filter(id => X.FINDS[id] && X.FINDS[id].kind === 'bug').reduce((a, id) => a + (save.finds[id].n || 1), 0);
  /* hop to a new perch a few steps away (true), or give up and fly off (false) */
  function flit(b) {
    if (b.mv && b.mv !== 'swarm') return spook(b);
    if (!b.r) return false;   // a bug on a tree trunk has nowhere to hop to
    const a = Math.atan2(b.bx - G.px, b.bz - G.pz) + (Math.random() - .5) * 1.6, d = 2.8 + Math.random() * 1.4, x = b.bx + Math.sin(a) * d, z = b.bz + Math.cos(a) * d, w = Wd.waterAt(x, z), wet = b.f.where === 'water';
    if (wet ? !w : (w || Wd.blocked(x, z))) return false;
    const g0 = b.gy, g1 = (wet ? w.y : Wd.H(x, z)) + .09; b.by += g1 - g0; b.gy = g1; b.bx = x; b.bz = z; b.sat = 0; b.alert = Math.max(0, b.alert - .2); X.AU.sfx('pop'); return true;
  }
  let ringGeo = null, dotGeo = null, bangTex = null, ptrTex = null, focusK = 0;
  function dress(b, gy) {
    ringGeo = ringGeo || new THREE.RingGeometry(.62, .92, 28); dotGeo = dotGeo || new THREE.CircleGeometry(.3, 16);
    if (!bangTex) { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.beginPath(); g.arc(32, 32, 28, 0, 6.3); g.fill(); g.lineWidth = 5; g.strokeStyle = '#4a3526'; g.stroke(); g.fillStyle = '#e8483a'; g.font = '900 44px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('!', 32, 35); bangTex = new THREE.CanvasTexture(cv); bangTex.colorSpace = THREE.SRGBColorSpace; }
    const mk = (geo, col) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.renderOrder = 3; return m; };
    b.mark = new THREE.Group(); b.ring = mk(ringGeo, '#ffffff'); b.dot = mk(dotGeo, '#2a2018'); b.mark.add(b.ring, b.dot); b.gy = gy + .09; b.mark.position.set(b.x, b.gy, b.z); X.island.add(b.mark);
    if (!ptrTex) { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d'); g.beginPath(); g.moveTo(10, 12); g.lineTo(54, 12); g.lineTo(32, 54); g.closePath(); g.fillStyle = '#ffd84a'; g.fill(); g.lineWidth = 6; g.lineJoin = 'round'; g.strokeStyle = '#4a3526'; g.stroke(); ptrTex = new THREE.CanvasTexture(cv); ptrTex.colorSpace = THREE.SRGBColorSpace; }
    b.ptr = sprite(ptrTex, .5); b.ptr.material.opacity = 0; b.ptr.renderOrder = 6; X.island.add(b.ptr);
    b.bang = sprite(bangTex, .7); b.bang.visible = false; b.bang.renderOrder = 6; X.island.add(b.bang); b.alert = 0;
  }
  function fleeExtras(b) { if (b.tuft) b.tuft.material.opacity = Math.min(b.tuft.material.opacity, b.a); if (b.extra) for (const e of b.extra) { e.position.copy(b.s.position); e.material.opacity = b.a * .8; } }
  function drop(b) { if (b.prop) { if (b.prop.bug === b) b.prop.bug = null; if (b.mv === 'hide') setProp(b.prop, 0); } if (b.tuft) { X.island.remove(b.tuft); b.tuft.material.dispose(); } if (b.extra) for (const e of b.extra) { X.island.remove(e); e.material.dispose(); }
    X.island.remove(b.s); b.s.material.dispose(); if (b.mark) { X.island.remove(b.mark); b.ring.material.dispose(); b.dot.material.dispose(); } if (b.bang) { X.island.remove(b.bang); b.bang.material.dispose(); } if (b.ptr) { X.island.remove(b.ptr); b.ptr.material.dispose(); } }
  function updateBugs(dt, c) {
    if (G.area !== 'island') { bugFrom = null; G.netOut = false; G.tiptoe = false; G.bugHint = ''; G.bugK = focusK = 0; return; }
    // like fish, new bugs only turn up as you walk (not run): one for every WALK_BUG steps, up to BUG_SAVED saved up (arriving somewhere gives one)
    { const mv = bugFrom ? Math.hypot(G.px - bugFrom.x, G.pz - bugFrom.z) : 99; bugFrom = { x: G.px, z: G.pz }; bugCred = mv > 6 ? Math.max(bugCred, 1) : G.running ? bugCred : Math.min(BUG_SAVED, bugCred + mv / WALK_BUG); }
    /* one lively bug at a time, and at most one slow or hidden one beside it (snails, hiders, rustlers; a swarm is one lively bug); a slow one costs half a walking credit */
    if ((bugT -= dt) < 0) { bugT = 1; let nS = 0; for (const b of bugs) if (SLOW[b.mv]) nS++; const nL = bugs.length - nS, mode = nL < MAX_LIVE ? (nS < MAX_SLOW ? 0 : 1) : (nS < MAX_SLOW ? 2 : -1);
      if (bugs.length < MAX_ALL && mode >= 0 && bugCred >= .5 && !G.running) { const nb = spawnBug(c, null, mode, bugCred); if (nb) { bugCred -= SLOW[nb.mv] ? .5 : 1; bugT = BUG_GAP[0] + Math.random() * (BUG_GAP[1] - BUG_GAP[0]); } } }   // a bug is a small event: one now and then (owner: 1 or 2 near you)
    const easyNow = bugsFound() < 3, run = !!G.running;
    let close = false, near = null, nd = 8, tip = false; const big = Math.max(1, Math.min(1.9, (G.camD + (Math.min(G.camD, 13) - G.camD) * focusK) / 13));   // bigger from further away
    for (let i = bugs.length - 1; i >= 0; i--) { const b = bugs[i], t = G.t + b.t0; b.life -= dt;
      const d = Math.hypot(b.x - G.px, b.z - G.pz), j = b.f.jumpy || 0;
      if (b.state === 'idle') {
        const rr = Math.min(5, Math.max(1, b.f.rarity || 1)) - 1, easy = easyNow; if (b.mv) moveBug(b, dt, d, rr, easy);
        b.x = b.bx + Math.sin(t * .7) * b.r; b.z = b.bz + Math.cos(t * .53) * b.r; b.s.position.set(b.x, b.by + (b.r ? Math.sin(t * 2.1) * .12 : 0), b.z);
        if (b.mv) { orient(b, dt); b.va += ((b.hid ? 0 : b.mv === 'climb' && b.off && b.why === 'far' ? .4 : 1) - b.va) * Math.min(1, dt * 8); }
        if (d < 7) close = true; if (d < nd) { nd = d; near = b; }
        const nudgy = b.hid && b.mv === 'hide', reach = d < (nudgy ? NUDGE_R : REACH_B) && (!b.off || nudgy), fast = !b.calm && d < 2 + j * 3 + (easy ? 0 : rr * .4) && G.speed > Math.max(.45, .8 - j * .4);
        if (b.shy > 0) b.shy -= dt; const bolt = run ? runNear(b, dt, d, rr, easy) : (b.fr && (b.fr = Math.max(0, b.fr - dt)), false);
        b.alert = fast ? b.alert + dt * (1 + j * .5) * (easy ? 1 : 1 + rr * .15) : Math.max(0, b.alert - dt * 1.3);
        b.sat = reach && !b.nosit ? (b.sat || 0) + dt : 0; if (!easy && b.sat > SIT[rr] * (b.sitK || (b.sitK = .8 + Math.random() * .5)) && !flit(b)) b.alert = 9;   // it won't wait under the net for ever
        if ((easy || rr < 2) && b.mv !== 'hide' && d < TIP_R && Math.abs(X.angTo(G.ry, Math.atan2(b.x - G.px, b.z - G.pz))) < 1.3) tip = true;   // rare bugs: tiptoe yourself (gentle stick, or Shift)
        if (b.mv && b.life >= 0 && b.alert > (easy ? .75 : NERVE[rr]) && spook(b)) b.alert = 0;
        if (bolt || b.alert > (easy ? .75 : NERVE[rr]) || (d < .45 && !b.mv) || b.life < 0 || (!b.dbg && !out(b.f, c))) { b.state = 'flee'; b.tm = 0; b.dir = Math.atan2(b.x - G.px, b.z - G.pz); if (bolt) { if (d < 12) X.AU.sfx('escape'); } else if (d < 6 && b.life > 0 && !b.hid) { X.AU.sfx('escape'); if (!tipped) { tipped = true; X.toast('It flew off! When you see the ❗, slow right down.', 3600); } } }
        b.a = Math.min(1, b.a + dt * 1.5);
        b.ring.material.color.set(b.alert > .05 ? '#ff9a3a' : b.off && !b.hid ? '#8fd0ff' : reach ? '#7be36a' : '#ffffff'); const sc = (reach ? 1.25 : 1) * (b.hid ? 1.3 : 1) * (1 + Math.sin(t * 3.4) * .07); b.ring.scale.set(sc, sc, 1);
        b.ring.material.opacity = b.a * (d < 16 ? 1 : .6) * (b.shy > 0 && b.hid ? .3 : 1); b.dot.material.opacity = b.a * .22; b.mark.position.set(b.x, b.gy, b.z);
        { const ps = .5 * big, show = b.alert <= .05 && !reach && !(b.shy > 0 && b.hid) && !document.body.classList.contains('closeup'); b.ptr.material.opacity += ((show ? b.a : 0) - b.ptr.material.opacity) * Math.min(1, dt * 6); b.ptr.scale.set(ps, ps, 1); b.ptr.position.set(b.x, b.s.position.y + (.7 + Math.abs(Math.sin(t * 3)) * .25) * big, b.z); }   // a bouncing pointer so it catches the eye
        b.bang.visible = b.alert > .05; if (b.bang.visible) { b.bang.position.set(b.x, b.s.position.y + .75 * big, b.z); const bs = .7 * big * (1 + Math.sin(G.t * 18) * .08); b.bang.scale.set(bs, bs, 1); }
      } else { b.tm += dt; b.x += Math.sin(b.dir) * dt * (b.fv || 5); b.z += Math.cos(b.dir) * dt * (b.fv || 5); b.s.position.set(b.x, b.s.position.y + (b.gnd ? 0 : dt * 2.6), b.z); b.a = Math.max(0, 1 - b.tm / 1.2); if (b.extra || b.tuft) fleeExtras(b); b.bang.visible = false; b.ptr.material.opacity = 0; b.ring.material.opacity = b.a * .5; b.dot.material.opacity = 0; if (b.tm > 1.2 || d > 40) { drop(b); bugs.splice(i, 1); continue; } }
      if (d > 44) { drop(b); bugs.splice(i, 1); continue; }
      const sz = b.size * big * (b.sq || 1); b.s.material.opacity = b.mv ? b.a * b.va : b.a; b.s.scale.set(sz * (b.wing ? .5 + .5 * Math.abs(Math.sin(t * 13)) : 1), sz, 1);
    }
    const free = !G.fish && !X.uiOpen(); G.netOut = close && free; G.tiptoe = tip && free;
    focusK += ((near && free ? 1 : 0) - focusK) * Math.min(1, dt * 2.5); G.bugK = focusK; if (near) G.bugAt = { x: near.x, z: near.z };
    G.bugHint = near && free ? (near.alert > .05 ? (near.mv === 'hop' ? 'It is about to hop!' : 'Shh… slow down!') : near.mv ? hintFor(near, nd) : nd < REACH_B ? (X.TOUCH ? 'Tap the bug or press Net!' : 'Press Net! (E)') : 'A bug! Walk up until its ring turns green.') : '';
  }
  function swing(b) {
    X.me.userData.swing = 1; X.AU.sfx('cast'); G.ry = Math.atan2(b.x - G.px, b.z - G.pz);
    setTimeout(() => { if (b.state !== 'idle' || Math.hypot(b.x - G.px, b.z - G.pz) > REACH_B + .7) { X.toast('Swish! Missed it.'); return; }
      if (b.off || b.hid) { X.toast('Swish! ' + (WHY[b.why] || 'Not just yet.'), 2400); return; }
      const rr = Math.min(5, Math.max(1, b.f.rarity || 1)) - 1, pen = movePen(b, rr);
      if (bugsFound() >= 3 && Math.random() < DODGE[rr] + Math.min(.3, b.alert * .4) + pen) { if (flit(b)) X.toast(pen ? 'Swish! It slipped past. Get ahead of it, or wait for it to pause.' : 'Swish! It dodged. Creep up and try again.', 2600); else { b.alert = 9; X.toast('Swish! It dodged and ' + (b.gnd ? 'scurried' : 'flew') + ' off.', 2400); } return; }
      /* a swarm gives up one at a time */
      if (b.mv === 'swarm' && --b.n > 0) { const e = b.extra.pop(); if (e) { X.island.remove(e); e.material.dispose(); } b.alert += .2; b.sat = 0; }
      else { drop(b); bugs = bugs.filter(o => o !== b); }
      X.buzz([20, 40]); const first = got(b.f, true); card(b.f, first, { release: true }); }, 260);
  }
  /* tapping a bug on the screen swings at it (or says to come closer) */
  let _bv = null;
  function tapBug(cx, cy) {
    if (G.area !== 'island' || G.fish || !bugs.length) return false; _bv = _bv || new THREE.Vector3(); let best = null, bp = 52;
    for (const b of bugs) { if (b.state !== 'idle') continue; _bv.copy(b.s.position).project(X.cam); if (_bv.z > 1) continue; const d = Math.hypot((_bv.x + 1) / 2 * innerWidth - cx, (1 - _bv.y) / 2 * innerHeight - cy); if (d < bp) { bp = d; best = b; } }
    if (!best) return false;
    const bd = Math.hypot(best.x - G.px, best.z - G.pz);
    if (best.hid) { if (best.mv === 'hide' && bd < NUDGE_R) nudgeBug(best); else X.toast(best.mv === 'hide' ? 'Walk right up to it, then give it a nudge.' : 'Tiptoe closer until it peeks out.', 2600); }
    else if (bd < REACH_B) { if (best.off) X.toast(WHY[best.why] || 'Wait a moment\u2026', 2400); else swing(best); } else X.toast('Too far for the net. Walk up until its ring turns green.', 2600);
    return true;
  }

  /* ---------- crab pots ---------- */
  function potMesh(p) {
    const g = new THREE.Group(), lam = c => new THREE.MeshLambertMaterial({ color: c });
    const a = new THREE.Mesh(buoyGeo, lam('#f08a3a')); a.scale.y = .9; g.add(a); const b = new THREE.Mesh(new THREE.CylinderGeometry(.19, .19, .09, 12), lam('#fff6e6')); g.add(b);
    const st = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, .7, 5), lam('#4a3526')); st.position.y = .4; g.add(st);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(.3, .2), new THREE.MeshBasicMaterial({ color: '#58c060', side: THREE.DoubleSide })); fl.position.set(.16, .64, 0); g.add(fl); g.userData.flag = fl;
    const w = Wd.waterAt(p.x, p.z); g.position.set(p.x, w ? w.y : 0, p.z); g.userData.y = g.position.y; X.island.add(g); return g;
  }
  function pots() { for (const m of potMeshes) X.island.remove(m); potMeshes = save.pots.map(potMesh); }
  function dropPot() {
    const tg = X.castTarget(4.5); if (!tg || save.pots.length >= potsMine() || G.area !== 'island') return;
    save.pots.push({ x: +tg.x.toFixed(2), z: +tg.z.toFixed(2), w: tg.w.type, t: Date.now() }); pots(); X.writeSave(); X.AU.sfx('plop'); X.toast('Pot dropped. Come back in about 12 minutes; the little flag goes up when something is inside.', 4200);
  }
  function pullPot(i) {
    const p = save.pots[i], left = POT_MS - (Date.now() - p.t);
    if (left > 0) { X.say('Crab pot', `Nothing yet. Give it about ${Math.ceil(left / 60000)} more minute${left > 60000 ? 's' : ''}.`, [{ t: 'Leave it', p: true }, { t: 'Take the pot back', go: () => { save.pots.splice(i, 1); pots(); X.writeSave(); } }]); return; }
    save.pots.splice(i, 1); pots(); X.AU.sfx('splash');
    const salt = ['sea', 'pier', 'reef', 'deep', 'cave', 'open'].includes(p.w), both = p.w === 'mouth', list = potOwn(p.w, LIST.filter(f => (f.where === 'pot_salt' && (salt || both)) || (f.where === 'pot_fresh' && (!salt || both)) || f.where === 'pot_' + p.w).filter(f => out(f, G.clock)));
    const f = weighted(list.length ? list : LIST.filter(x => x.where === (salt ? 'pot_salt' : 'pot_fresh')), Math.random(), 1.3); if (!f) { X.toast('Empty! Try another spot.'); return; }
    const first = got(f, true); card(f, first, { release: true, after: () => { if (Math.random() < .35) { save.bait += 2; X.writeSave(); X.toast('A few wrigglers came up with it: +2 bait.'); } } });
  }

  /* ---------- sea creatures: more places to find them, and a little life of their own (pass 8) ----------
     Rock pools (fixed rocky rings on the beaches and the Sea Cave islet) hold a creature or two at low tide.
     Rain and storms wash up heaps of seaweed and driftwood: nudge one to see what is hiding underneath.
     Fresh-water creatures sit at the edge of the rivers, the pond and the lake by day. At night a few glow at the
     sea's edge. Crab pots on the Open Sea and in the Sea Cave pool have creatures of their own.
     Crabs sidle off along the shore in short runs if you rush them (they tire after a few), a hermit tucks into
     its shell when rushed and peeks out again if you keep still, and everything else just sits.
     All of it is re-seeded from the shared clock each part of the day, like the shells. */
  const C_REACH = 1.8, C_RUSH = .55, C_NEAR = 3.2, C_RUN_NEAR = 7.5, C_RUNS = 3, C_RUN_D = [1.6, 2.7], C_RUN_SPEED = 3.4, C_TUCK = 2.2;
  const ROCK_P = [.5, .28], ROCK_ISLET = 2, ROCK_FULL = .65, ROCK_TWO = .25, WRACK_P = .2, WRACK_FULL = .75, BANK_K = .065, BANK_MAX = .6, GLOW_P = .15, POT_OWN = 3;
  const SIDLES = /^(crab|spidercrab)$/, TUCKS = /^hermit$/;
  Object.assign(WHERE, { tidepool: 'at the sea\u2019s edge, mornings and evenings', rockpool: 'in rock pools on the beaches and the Sea Cave islet, at low tide (mornings and evenings)', wrack: 'under seaweed and driftwood washed up by rain and storms (give it a nudge)',
    bank: 'at the edge of the rivers, the pond and the lake', glow: 'at the sea\u2019s edge at night, where it glows softly', pot_open: 'in a crab pot dropped from the boat on the Open Sea', pot_cave: 'in a crab pot left in the Sea Cave pool' });
  let crits = [], cReady = false, rockAt = [], coverTexs = null, haloTex = null, cTold = {}, _cv = null;
  const lowNow = c => window.NNVoyage && NNVoyage.lowTide ? !!NNVoyage.lowTide(c) : c.part === 'morning' || c.part === 'evening';
  /* has it rained or stormed this part of the day, or the one before? (the heaps stay a while after the rain) */
  function wetNow(c) {
    const rough = w => w === 'rain' || w === 'storm'; if (rough(c.weather)) return true;
    if (G.test) return !!G.test.wasWet;
    try { let pi = X.PARTS.indexOf(c.part) - 1, day = c.day; if (pi < 0) { pi = 3; day--; } const T = X.WX_TABLE[Math.floor(day / 7) % 4], base = X.pick(T, X.hash32(day * 7 + 3));
      return rough(X.hash32(day * 13 + pi * 101) < .35 ? X.pick(T, X.hash32(day * 31 + pi)) : base); } catch (e) { return false; }
  }
  /* out(), plus what the place itself needs (a low tide, a recent downpour) */
  function around(f, c) { return out(f, c) && ((f.where !== 'rockpool' && f.where !== 'tidepool') || lowNow(c)) && (f.where !== 'wrack' || wetNow(c)); }
  /* a crab pot's own water gets first say: its creatures are POT_OWN times as likely as the rest of the list */
  function potOwn(w, list) { const own = list.filter(f => f.where === 'pot_' + w); let l = list; for (let i = 1; i < POT_OWN && own.length; i++) l = l.concat(own); return l; }
  function tell(k, msg) { if (cTold[k]) return; cTold[k] = 1; X.toast(msg, 3800); }
  let rockIM = null, rockWM = null;
  function initC() {
    cReady = true; NNFinds.around = around; NNFinds.dbgC = () => ({ crits, rockAt, bankAt: liveSpots('bank'), lowNow, wetNow, refreshC: () => { itemKey = ''; } });
    /* the rock pools themselves: two instanced meshes shared by every pool near you (a ring of stones and a little pool) */
    rockIM = new THREE.InstancedMesh(new THREE.SphereGeometry(.3, 7, 5), new THREE.MeshLambertMaterial({ color: '#8f8b84' }), ROCK_CAP * 6);
    rockWM = new THREE.InstancedMesh(new THREE.CircleGeometry(.7, 14), new THREE.MeshBasicMaterial({ color: '#2f7f98', transparent: true, opacity: .82, depthWrite: false }), ROCK_CAP);
    rockIM.count = rockWM.count = 0; rockIM.frustumCulled = rockWM.frustumCulled = false; rockWM.renderOrder = 1; X.island.add(rockIM, rockWM);
    /* painted once: a heap of seaweed, the same heap on a driftwood plank, and a soft glow */
    const heap = wood => { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d'); g.lineJoin = g.lineCap = 'round'; g.translate(64, 78);
      if (wood) { g.save(); g.rotate(-.16); g.fillStyle = '#b89a78'; g.strokeStyle = '#4a3526'; g.lineWidth = 6; g.beginPath(); g.roundRect(-56, 2, 112, 24, 10); g.fill(); g.stroke(); g.strokeStyle = 'rgba(74,53,38,.45)'; g.lineWidth = 3; g.beginPath(); g.moveTo(-40, 11); g.lineTo(16, 9); g.moveTo(-8, 19); g.lineTo(40, 17); g.stroke(); g.restore(); }
      const cols = wood ? ['#6a7a34', '#4f7a3a', '#7a6a34'] : ['#4f7a3a', '#3f6a44', '#6a8a3a'];
      for (let i = 0; i < 8; i++) { const k = (i * 5) % 8, x1 = -48 + k * 13.5, top = -40 - (k % 3) * 9 + Math.abs(k - 3.5) * 9, path = () => { g.beginPath(); g.moveTo((x1) * .35, 18); g.quadraticCurveTo(x1 * .8, top, x1, 20 + (k % 2) * 5); };
        path(); g.strokeStyle = '#3a2a1e'; g.lineWidth = 19; g.stroke(); path(); g.strokeStyle = cols[i % 3]; g.lineWidth = 12; g.stroke(); }
      g.fillStyle = '#c8d870'; g.strokeStyle = '#3a2a1e'; g.lineWidth = 3; for (const p of [[-30, -6], [-6, -22], [22, -10], [38, 8], [-44, 12]]) { g.beginPath(); g.arc(p[0], p[1], 5.5, 0, 6.3); g.fill(); g.stroke(); }
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; };
    coverTexs = [heap(false), heap(true)];
    { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(.4, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); haloTex = new THREE.CanvasTexture(cv); }
  }
  /* one cell's creatures for this part of the day (rock pools, heaps, banks, glow); r is the cell's own seeded dice, so everyone sees the same */
  function wakeC(c, ck, r, of, gone, spot) {
    const put = (id, f, x, z, y, more) => { const o = Object.assign({ id, f, x, z, y, ck: c.key, t0: id * 1.7 % 6, runs: 0, tuck: 0 }, more); if (f) { o.s = sprite(NNFindArt.texture(f), .78); o.s.position.set(x, y, z); o.s.visible = !o.pile; o.s.renderOrder = 2; X.island.add(o.s); } crits.push(o); return o; };
    /* rock pools at low tide (the two on the cave islet always have someone in) */
    { const L = of('rockpool'), low = lowNow(ck); c.rocks.forEach((p, i) => { const u = [r(), r(), r(), r(), r()]; if (!low || !L.length || (!c.cave && u[0] > ROCK_FULL)) return; const k = ctxAt(p[0], p[1]), a = pickAt(L, u[1], 1.4, k), b = pickAt(L, u[3], 1.4, k);
        if (a && !gone(c.idb + 20 + i * 2)) put(c.idb + 20 + i * 2, a, p[0] + .1, p[1], p[2] + .34, { pool: 1 });
        if (b && u[2] < ROCK_TWO && !gone(c.idb + 21 + i * 2)) put(c.idb + 21 + i * 2, b, p[0] - .3 + u[4] * .2, p[1] + .32, p[2] + .34, { pool: 1 }); }); }
    /* seaweed and driftwood heaps after rain */
    { const u = [r(), r(), r(), r(), r()], L = of('wrack'); if (wetNow(ck) && c.beach.length > 2 && u[4] < WRACK_P) { const p = spot(c.beach, u[0], 3); if (p) { const id = c.idb + 24, done = gone(id), f = !done && L.length && u[1] < WRACK_FULL ? pickAt(L, u[2], 1.6, ctxAt(p[0], p[1])) : null, y = Math.max(Wd.H(p[0], p[1]), 0);
        const o = put(id, f, p[0], p[1], y + .34, { pile: 1, shown: false, nud: done ? 1 : null, cx: p[0], cz: p[1], cy: y + .42, dx: Math.sin(u[3] * 6.283) * .95, dz: Math.cos(u[3] * 6.283) * .95 });
        o.cover = sprite(coverTexs[(c.cx + c.cz) & 1], 1.5); X.island.add(o.cover); slide(o); } } }
    /* fresh-water creatures at the banks */
    { const u = [r(), r(), r()], L = of('bank'); if (L.length && c.bank.length && u[1] < Math.min(BANK_MAX, c.bank.length * BANK_K) && !gone(c.idb + 28)) { const p = c.bank[Math.floor(u[0] * c.bank.length)], f = pickAt(L, u[2], 1.4, ctxAt(p[0], p[1], p[3])); if (f) put(c.idb + 28, f, p[0], p[1], p[2] + .34); } }
    /* glowing ones at the sea's edge at night */
    { const u = [r(), r(), r()], L = of('glow'); if (L.length && c.pools.length > 2 && u[1] < GLOW_P && !gone(c.idb + 32)) { const p = c.pools[Math.floor(u[0] * c.pools.length)], f = pickAt(L, u[2], 1.4, ctxAt(p[0], p[1]));
        if (f) { const o = put(c.idb + 32, f, p[0], p[1], Math.max(Wd.H(p[0], p[1]), 0) + .36); o.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color: o.f.art.c1, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); o.halo.scale.set(1.9, 1.9, 1); o.halo.position.set(o.x, o.y, o.z); o.halo.renderOrder = 1; X.island.add(o.halo); } } }
  }
  function slide(o) { const k = o.nud == null ? 0 : o.nud * (2 - o.nud); o.cover.position.set(o.cx + o.dx * k, o.cy - .1 * k, o.cz + o.dz * k); o.cover.material.rotation = .55 * k; o.cover.material.opacity = 1 - .45 * k; }
  function sidle(o) {
    const away = Math.atan2(o.x - G.px, o.z - G.pz), h0 = Wd.H(o.x, o.z); let best = null, bs = -99;
    for (let i = 0; i < 10; i++) { const a = away + (i % 2 ? 1 : -1) * (1.57 - (i >> 1) * .24), dd = C_RUN_D[0] + (C_RUN_D[1] - C_RUN_D[0]) * Math.random(), x = o.x + Math.sin(a) * dd, z = o.z + Math.cos(a) * dd, h = Wd.H(x, z);
      if (Math.abs(h - h0) > .16 || h < -.12 || Wd.blocked(x, z) || Wd.deckAt(x, z)) continue; const s = Math.hypot(x - G.px, z - G.pz) - Math.abs(h - h0) * 4 - (i >> 1) * .15; if (s > bs) { bs = s; best = [x, z, h, dd]; } }
    if (!best) return false; o.runs = (o.runs || 0) + 1; o.run = { x0: o.x, z0: o.z, y0: o.y, x1: best[0], z1: best[1], y1: o.y + Math.max(best[2], 0) - Math.max(h0, 0), d: best[3], t: 0 }; X.AU.sfx('step');
    tell('sidle', 'It scuttled off sideways! Creep up slowly' + (X.TOUCH ? ' (push the stick gently).' : ' (hold Shift).')); return true;
  }
  /* one creature's little life: o is one of mine or one of the tide-line pickups (both have f, s, x, z, y) */
  function live(o, dt, rush, near) {
    const sh = o.f.art.shape, d = Math.hypot(o.x - G.px, o.z - G.pz);
    if (o.run) { const R = o.run; R.t = Math.min(1, R.t + dt * C_RUN_SPEED / R.d); o.x = R.x0 + (R.x1 - R.x0) * R.t; o.z = R.z0 + (R.z1 - R.z0) * R.t; o.y = R.y0 + (R.y1 - R.y0) * R.t; if (R.t >= 1) o.run = null; }
    else if (rush && d < near && d > .2) {
      if (SIDLES.test(sh)) { if ((o.runs || 0) < C_RUNS && !o.pool) sidle(o); }
      else if (TUCKS.test(sh) && !(o.tuck > 0)) { o.tuck = C_TUCK; X.AU.sfx('pop'); tell('tuck', 'It tucked itself into its shell! Keep still a moment and it will peek out again.'); }
    }
    if (o.tuck > 0) { if (rush && d < near) o.tuck = C_TUCK; else if (G.speed < .2) o.tuck -= dt; }
    const k = o.tuck > 0 ? .6 : 1; o.sk = (o.sk || 1) + (k - (o.sk || 1)) * Math.min(1, dt * 10); const z = .78 * o.sk; o.s.scale.set(z, z, 1);
  }
  function updateC(dt, c) {
    if (G.area !== 'island' || !cReady) return;

    const run = !!G.running, rush = run || G.speed > C_RUSH, near = run ? C_RUN_NEAR : C_NEAR; let hint = '';
    for (const o of crits) { const t = G.t + o.t0; if (o.q) continue;
      if (o.pile) { if (o.nud != null && o.nud < 1) { o.nud = Math.min(1, o.nud + dt * 2.6); slide(o); } else if (o.nud == null && !hint && Math.hypot(o.x - G.px, o.z - G.pz) < 4) hint = 'Seaweed washed up by the rain. Give it a nudge and see who is hiding.'; if (!o.shown) continue; }
      if (o.taken || !o.s) continue;
      live(o, dt, rush, near); o.s.position.set(o.x, o.y + (o.run ? Math.abs(Math.sin(o.run.t * o.run.d * 5)) * .1 : o.tuck > 0 ? -.08 : Math.sin(t * 2) * .05), o.z);
      if (o.tuck > 0 && !hint && Math.hypot(o.x - G.px, o.z - G.pz) < C_NEAR) hint = 'Shh… keep still and it will peek out.';
      if (o.halo) { o.halo.position.set(o.x, o.s.position.y, o.z); o.halo.material.opacity = .42 + Math.sin(t * 1.7) * .16; }
    }
    for (const it of items) if (it.f.kind === 'creature' && !it.q) { live(it, dt, rush, near); it.s.position.x = it.x; it.s.position.z = it.z; if (it.tuck > 0 && !hint && Math.hypot(it.x - G.px, it.z - G.pz) < C_NEAR) hint = 'Shh… keep still and it will peek out.'; }
    if (hint && !G.bugHint && !G.fish && !X.uiOpen()) G.bugHint = hint;
  }
  const cDead = o => o.taken || (o.pile && o.nud != null && !o.shown);
  function nudge(o) {
    o.nud = 0; X.AU.sfx('pop'); X.buzz([20]); G.ry = Math.atan2(o.x - G.px, o.z - G.pz);
    if (o.f) { o.shown = true; o.s.visible = true; if (SIDLES.test(o.f.art.shape)) sidle(o); }
    else { save.picked.ids.push(o.id); save.bait += 1; X.writeSave(); X.toast('Only a few sandhoppers under this one: +1 bait.', 2800); }
  }
  function pickC(o) { o.taken = true; for (const k of ['s', 'halo']) if (o[k]) { X.island.remove(o[k]); o[k].material.dispose(); o[k] = null; } if (o.pile) o.shown = false; else crits = crits.filter(q => q !== o); save.picked.ids.push(o.id); got(o.f); }
  function pickItem(it) { free(it.s); items = items.filter(o => o !== it); save.picked.ids.push(it.id); got(it.f); }
  function actC(o) {
    if (o.pile && o.nud == null) return { label: 'Nudge', go: () => nudge(o) };
    if (o.tuck > 0) return { label: 'Wait…', go: () => X.toast('It is hiding in its shell. Keep still a moment and it will peek out.', 2600) };
    return { label: 'Pick up', go: () => pickC(o) };
  }
  function critAct() {
    let best = null, bd = C_REACH; for (const o of crits) { if (cDead(o) || o.q) continue; const d = Math.hypot(o.x - G.px, o.z - G.pz); if (d < bd) { bd = d; best = o; } } if (best) return actC(best);
    for (const it of items) if (!it.q && it.tuck > 0 && Math.hypot(it.x - G.px, it.z - G.pz) < 1.7) return actC(it);
    return null;
  }
  /* tapping a creature, a heap or anything else lying on the sand picks it up (or says to come closer) */
  function tapC(cx, cy) {
    if (G.area !== 'island' || G.fish || !cReady) return false; _cv = _cv || new THREE.Vector3(); let best = null, bp = 44, item = false;
    const see = (o, sp, isItem) => { _cv.copy(sp.position).project(X.cam); if (_cv.z > 1) return; const d = Math.hypot((_cv.x + 1) / 2 * innerWidth - cx, (1 - _cv.y) / 2 * innerHeight - cy); if (d < bp) { bp = d; best = o; item = isItem; } };
    for (const o of crits) { if (cDead(o) || o.q) continue; see(o, o.pile && o.nud == null ? o.cover : o.s, false); }
    for (const it of items) if (!it.q) see(it, it.s, true);
    if (!best) return false;
    if (Math.hypot(best.x - G.px, best.z - G.pz) > C_REACH + .4) { X.toast('Walk a little closer to reach it.', 2200); return true; }
    if (item && !(best.tuck > 0)) pickItem(best); else actC(best).go(); return true;
  }

  /* ---------- panels ---------- */
  function cell(f) { const j = save.finds[f.id]; return `<div class="cell ${j ? 'rar' + f.rarity : 'unk'}" data-fj="${f.id}">${!j && f.kind !== 'treasure' && around(f, G.clock) ? '<span class="now">✨</span>' : ''}${save.museumF.includes(f.id) ? '<span class="tick">🏛️</span>' : ''}${X.findTag(f.id, 64)}${j ? `${f.name}<span class="stars">${'★'.repeat(f.rarity)}</span>` : '???'}</div>`; }
  function journalHTML() {
    return `<p><b>${count()}/${LIST.length}</b> curiosities found · 🏛️ = donated · ✨ = new to you and around right now</p>` + Object.keys(INFO.kinds).map(k => `<div class="sec">${INFO.kinds[k]} · ${LIST.filter(f => f.kind === k && save.finds[f.id]).length}/${LIST.filter(f => f.kind === k).length}</div><div class="grid">${LIST.filter(f => f.kind === k).map(cell).join('')}</div>`).join('') +
      `<p class="small dim">What to do with them: sell to Barnaby, donate one of each to Odalie, give islanders the ones they ask for, and show the rest off at home (shells and treasures on pedestals, shelves or inside tanks; bugs in terrariums; sea creatures in tanks or the family aquarium). Beach finds wash up fresh every part of the day (more after rain). Some things turn up all over the island and some have a home of their own, a wood, a marsh, a hilltop or one stretch of shore, so somewhere new means new things to find; once you have found one, its page says where it lives. Tiptoe up to bugs${X.TOUCH ? ' by pushing the stick gently' : ' by holding Shift'}. Not every bug sits still: some crawl, climb, hop, skate or hide, and each entry says how to catch it. Barnaby sells crab pots${potSay()}. A few bottles wash ashore every day; the first you open is yours.</p>`;
  }
  function detail(id, rerender) {
    const f = X.FINDS[id], j = save.finds[id], seasons = f.seasons.length === 4 ? 'All year' : f.seasons.map(s => X.INFO.seasons[s]).join(', '), parts = f.parts === 'any' ? 'Any time' : f.parts.map(p => X.PART_NAME[p]).join(', ');
    $('pBody').innerHTML = `<button class="btn" data-back>← Back</button><div class="detail" style="margin-top:10px">${X.findTag(id, 140)}<div class="info"><b style="font-size:20px">${j ? f.name : '???'}</b><br><span class="tag2 r${f.rarity}">${X.RAR[f.rarity - 1]}</span><span class="tag2">${INFO.kinds[f.kind]}</span>
      ${j ? `<span class="tag2">${seasons}</span><span class="tag2">${parts}</span>${f.weather ? `<span class="tag2">${f.weather.join(', ')}</span>` : ''}<br>Found: <b>${j.n}</b> · First: <b>${new Date(j.first).toLocaleDateString()}</b> · Sells for 🐚 ${X.findPrice(id).toLocaleString()}<br>${save.museumF.includes(id) ? '🏛️ In the museum' : 'Not donated yet'}<p class="small">${f.fact}</p>` : ''}<p class="small">Look ${WHERE[f.where] || 'around the island'}.${j ? homeLine(f) : ''}${f.move && MOVE_SAY[f.move] ? ' ' + MOVE_SAY[f.move] : ''}</p></div></div>`;
    X.paintPortraits($('pBody')); const c = $('pBody').querySelector('canvas'); if (c && !j) c.style.filter = 'brightness(0) opacity(.35)';
    $('pBody').querySelector('[data-back]').onclick = rerender;
  }
  const NNFinds = {
    list: LIST, card, got, out,
    /* dbg() lists what is out; dbg(bugId) puts that bug next to you, whatever the season (dbg(bugId, 'drop') takes them all away again) */
    dbg: (id, what) => { if (what === 'drop') { for (const b of bugs) drop(b); bugs = []; return 0; } return id ? spawnBug(G.clock, X.FINDS[id]) : { items, bugs, bottle: bottles[0] || null, bottles, beach: liveSpots('beach'), pools: liveSpots('pools'), lawn: liveSpots('lawn'), props, cells, live: awake, cellOf, ctxAt, stretchAt, homeK, HOME, reseat, mapSpot, refresh: () => { itemKey = ''; } }; },
    packHTML() { const ids = Object.keys(save.pack); return `<div class="sec">Pockets${save.potN ? ` · 🧺 ${Math.max(0, potsMine() - save.pots.length)}/${potsMine()} pots free` : ''}${save.maps.length ? ` · 🗺️ ${save.maps.length} map${save.maps.length > 1 ? 's' : ''}` : ''}</div>` + (ids.length ? `<div class="grid">${ids.map(id => `<div class="cell rar${X.FINDS[id].rarity}">${X.findTag(id, 64)}${X.FINDS[id].name}<small>× ${save.pack[id]}</small></div>`).join('')}</div>` : '<p class="dim">Shells, bugs and treasures you pick up go here.</p>'); },
    sellHTML() { const ids = Object.keys(save.pack); if (!ids.length) return ''; const spare = ids.filter(id => save.museumF.includes(id)), tot = spare.reduce((a, id) => a + X.findPrice(id) * save.pack[id], 0);
      return `<div class="sec">Pockets</div>${spare.length ? `<div class="btns" style="justify-content:flex-end;margin:0 0 8px"><button class="btn" data-fsellall>Sell all already in the museum · 🐚 ${tot.toLocaleString()}</button></div>` : ''}` + ids.map(id => `<div class="row">${X.findTag(id, 48)}<div class="grow"><b>${X.FINDS[id].name}${save.pack[id] > 1 ? ' × ' + save.pack[id] : ''}</b><small>${INFO.kinds[X.FINDS[id].kind]}${save.museumF.includes(id) ? '' : ' · not in museum yet'}${X.hotToday().includes(id) ? ' · 🔥 wanted' : ''}</small></div><button class="btn" data-fsell="${id}">🐚 ${X.findPrice(id).toLocaleString()}</button></div>`).join('') + '<div class="sec">Fish</div>'; },
    whereText: f => (WHERE[f.where] || 'around the island') + (save && save.finds && save.finds[f.id] && HOME[f.id] && HOME[f.id].only ? ', ' + homeOf(f.id) : ''),
    homeOf, homeInfo: id => { const h = HOME[id]; return h ? { only: !!h.only, districts: h.d || [], areas: h.a || [], waters: h.w || [], shores: h.s || [], text: homeOf(id) } : { only: false, areas: [], waters: [], shores: [], text: homeOf(id) }; },
    newNow() { const o = {}; for (const f of LIST) if (!save.finds[f.id] && f.kind !== 'treasure' && around(f, G.clock)) o[f.kind] = (o[f.kind] || 0) + 1; return o; },
    potsMine: () => potsMine(),
    sell(id) { let tot = 0; const one = k => { tot += X.findPrice(k); if (--save.pack[k] <= 0) delete save.pack[k]; };
      if (id) { if (save.pack[id]) one(id); } else for (const k of Object.keys(save.pack)) if (save.museumF.includes(k)) while (save.pack[k]) one(k);
      X.wallet.earn(tot, 'sell'); X.AU.sfx('coin'); X.writeSave(); },
    init(x) {
      X = x; G = X.G; Wd = X.Wd; save = X.save; if (!LIST.length || !window.NNFindArt) return;
      textures(); buoyGeo = new THREE.SphereGeometry(.2, 12, 8); buildKeep(); buildAnchors(); try { buildProps(); } catch (e) { propM = {}; } try { initC(); } catch (e) { console.error(e); } try { reseat(); } catch (e) { console.error(e); } pots(); digs();
      X.menuTabs.push({ k: 'finds', n: 'Finds', tab: 'coll', chip: 'Finds', order: 20, render: journalHTML, click(e, rerender) { const c = e.target.closest('[data-fj]'); if (c) detail(c.dataset.fj, rerender); } });
      X.hooks.update.push((dt, c) => {
        save = X.save; tend(dt, c);
        for (const it of items) { it.s.position.y = it.y + Math.sin(G.t * 2 + it.t0) * .05; }
        for (const b of bottles) b.s.material.rotation = Math.sin(G.t * 1.6) * .15;
        const now = Date.now(); potMeshes.forEach((m, i) => { const p = save.pots[i]; if (!p) return; const rdy = now - p.t >= POT_MS; m.position.y = m.userData.y + Math.sin(G.t * 1.8 + i) * .05; m.rotation.z = Math.sin(G.t * 1.3 + i) * .12; m.userData.flag.visible = rdy; });
        updateBugs(dt, c);
        updateC(dt, c);
        const bp = $('bPot'); if (bp) { const free = Math.max(0, potsMine() - save.pots.length); bp.classList.toggle('on', G.area === 'island' && free > 0 && !G.fish && !!X.castTarget()); bp.innerHTML = `🧺<b>${free}</b>`; }
      });
      X.hooks.interact.push(() => {
        if (G.area !== 'island' || G.fish) return null;
        let best = null, bd = REACH_B; for (const b of bugs) { if (b.state !== 'idle') continue; const d = Math.hypot(b.x - G.px, b.z - G.pz); if (b.hid ? b.mv !== 'hide' || d > NUDGE_R : b.off) continue; if (d < bd) { bd = d; best = b; } } if (best) return best.hid ? { label: 'Nudge', go: () => nudgeBug(best) } : { label: 'Net!', go: () => swing(best) };
        { const ca = critAct(); if (ca) return ca; }
        for (const it of items) if (!it.q && Math.hypot(it.x - G.px, it.z - G.pz) < 1.7) return { label: 'Pick up', go: () => pickItem(it) };
        for (const b of bottles) if (!b.q && Math.hypot(b.x - G.px, b.z - G.pz) < 1.8) return { label: 'Open', go: () => openBottle(b) };
        for (let i = 0; i < save.maps.length; i++) if (Math.hypot(save.maps[i].x - G.px, save.maps[i].z - G.pz) < 1.7) return { label: 'Dig!', go: () => dig(i) };
        for (let i = 0; i < save.pots.length; i++) { const p = save.pots[i], dx = p.x - G.px, dz = p.z - G.pz, d = Math.hypot(dx, dz); if (d < 8.5 && Math.abs(X.angTo(G.ry, Math.atan2(dx, dz))) < .55) return { label: Date.now() - p.t >= POT_MS ? 'Pull pot' : 'Pot', go: () => pullPot(i) }; }
        return null;
      });
      X.tapHooks.push(tapBug);
      X.tapHooks.push(tapC);
      X.hooks.marks.push((m, big) => { for (const b of bugs) if (b.state === 'idle') m.push({ x: b.x, z: b.z, i: '🦋', s: .7 }); for (const p of save.maps) m.push({ x: p.x, z: p.z, i: '❌' }); for (const p of save.pots) m.push({ x: p.x, z: p.z, i: Date.now() - p.t >= POT_MS ? '🧺' : '⏳', s: .8 }); });
      X.on('net', (kind, p, d, name) => { if (kind === 'found' && d && typeof d.id === 'string' && Object.prototype.hasOwnProperty.call(X.FINDS, d.id) && p.area === G.area) (X.news || X.toast)(`${name} found a ${X.FINDS[d.id].name}!`); });
      const bp = $('bPot'); if (bp) bp.onclick = dropPot;
      addEventListener('keydown', e => { if (e.code === 'KeyP' && G.started && !X.uiOpen()) dropPot(); });
    }
  };
  window.NNFinds = NNFinds;
})();
