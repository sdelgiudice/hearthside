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
  /* ---------- one shared world (world2p.js, NNShared): ONE FOR ALL ----------
     A shell, creature, heap, star piece or bottle taken by one player is gone for everyone. The thing leaves my screen
     the moment I reach for it; claim() asks the room's host, and only a yes puts it in my bag (alone, or as host, the
     answer is immediate, so solo play is as before). shGone() = somebody has already taken it this stock. */
  const SH = () => { const s = window.NNShared; return s && s.ready && s.ready() ? s : null; };
  const shGone = (id, list) => { const s = SH(); return !!s && s.has(id, list); };
  const mine = (P, id) => { if (P && Array.isArray(P.ids) && !P.ids.includes(id)) P.ids.push(id); };   /* written in my own list of what is gone this stock, once */
  function claim(id, list, yes, no) { const s = SH(); if (!s) { yes(); return; } s.take(id, ok => { try { if (ok) yes(); else no(); } catch (e) { console.error(e); } }, list); }
  function beaten(what, id, list) { const s = SH(), who = s && s.takenBy(id, list); X.toast(`${who || 'Someone else'} reached ${what} a moment before you. There will be more along the way.`, 3400); try { X.AU.sfx('pop'); } catch (e) {} }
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
    const of = w => ofMemo[w] || (ofMemo[w] = LIST.filter(f => f.where === w && (w === 'star' || out(f, ck)) && (w !== 'beach' || f.kind !== 'bug'))), gone = id => save.picked.ids.includes(id) || shGone(id);
    /* no two finds on the same spot, and as far apart as the cell's sand allows (the widest gap that still fits, so nothing sits in a little heap and the count stays the same); rock pools count as taken */
    const taken = c.rocks.slice(), spot = (src, u, gap) => { const k = Math.floor(u * src.length); for (const g of SPREAD) { if (g < gap && g !== SPREAD[SPREAD.length - 1]) continue; const gg = Math.max(g, gap); for (let j = 0; j < src.length; j++) { const p = src[(k + j) % src.length]; if (taken.every(q => Math.hypot(q[0] - p[0], q[1] - p[1]) > gg)) { taken.push(p); return p; } } } return null; };
    const add = (f, p, id) => { if (!f || !p || gone(id)) return; const s = sprite(NNFindArt.texture(f), f.where === 'star' ? .95 : .78), y = Math.max(Wd.H(p[0], p[1]), 0) + .36; s.position.set(p[0], y, p[1]); X.island.add(s); items.push({ id, f, s, x: p[0], z: p[1], y, t0: id * 2.3 % 6, ck: c.key }); };
    /* about half as many per stretch of sand as the small island had (FIND_AREA = sand per find), a few more after rain */
    { const shells = of('beach'), tide = of('tidepool'), lam = c.beach.length / SAMPLES * CELL * CELL / FIND_AREA * (wet ? 1.35 : 1) * (SHORE_K[stretchAt(c.x, c.z)] || 1), n = Math.min(FIND_MAX, Math.floor(lam) + (r() < lam % 1 ? 1 : 0));
      for (let i = 0; i < n; i++) { const u = [r(), r(), r()], tp = low && tide.length && c.pools.length && u[0] < .4, p = spot(tp ? c.pools : c.beach, u[2], 1.3); if (p) add(pickAt(tp ? tide : shells, u[1], wet ? 2 : 1, ctxAt(p[0], p[1])), p, c.idb + i); } }
    { const u = [r(), r(), r()]; if (G.ev.meteor && c.lawn.length && u[0] < STAR_P * Math.min(1, c.lawn.length / (SAMPLES * .5))) { const p = spot(c.lawn, u[2], 1.3); if (p) add(pickAt(of('star'), u[1], 1, ctxAt(p[0], p[1])), p, c.idb + 16); } }
    /* bottles: a few wash up round the island each day, and the first one you open is your bottle for the day */
    if (c.beach.length > 2 && save.bottleDay !== ck.day) { const seed = hsh(cx, cz, ck.day * 104729 + 7), b = rng(seed); if (b() < BOTTLE_P && !shGone(c.idb + 40, 'b')) { const p = c.beach[Math.floor(b() * c.beach.length)], s = sprite(bottleTex, .8); s.position.set(p[0], Wd.H(p[0], p[1]) + .36, p[1]); X.island.add(s); bottles.push({ s, x: p[0], z: p[1], day: ck.day, seed: seed + 5, ck: c.key, bid: c.idb + 40 }); } }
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
  /* the stock number of a moment on the shared clock (the same sum tend() does; here so the shared list of what is gone is right even for someone indoors or still on the title screen) */
  const stockOf = ck => ck.day * 8 + X.PARTS.indexOf(ck.part) * 2 + ((ck.part === 'morning' ? ck.hour >= 7.5 : ck.part === 'day' ? ck.hour >= 13.5 : ck.part === 'evening' ? ck.hour >= 19 : (ck.hour >= 1 && ck.hour < 5)) ? 1 : 0);
  function tend(dt, ck) {
    if (G.area !== 'island') return;
    if ((tendT -= dt) <= 0 || !itemKey) { tendT = .4; const px = G.px, pz = G.pz, C = Wd.CAVE; let changed = false;
      const half = ck.part === 'morning' ? ck.hour >= 7.5 : ck.part === 'day' ? ck.hour >= 13.5 : ck.part === 'evening' ? ck.hour >= 19 : (ck.hour >= 1 && ck.hour < 5);   /* the beaches are re-stocked twice in each part of the day (owner: a little more often), about every 30 to 55 real minutes */
      const key = ck.day + '|' + ck.part + (half ? 'b' : 'a') + '|' + (G.ev.meteor ? 1 : 0) + '|' + ck.season + ck.weather + (cReady && lowNow(ck) ? 'L' : '') + (cReady && wetNow(ck) ? 'W' : '');
      if (key !== itemKey) { itemKey = key; ofMemo = {}; KEY = ck.day * 8 + X.PARTS.indexOf(ck.part) * 2 + (half ? 1 : 0); if (!save.picked || save.picked.k !== KEY) save.picked = { k: KEY, ids: [] }; for (const k of Array.from(awake.keys())) sleep(k); changed = true; }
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
  /* The Fallen Star (a glowing piece for the nook) is given once, when STAR_GIFT star pieces have been picked up in all.
     save.gifts.fallenStar marks it; somebody who already had that many gets it the next time they play. */
  const STAR_GIFT = 3;
  const starCount = () => { let n = 0; for (const id in save.finds) { const f = X.FINDS[id]; if (f && f.where === 'star') n += Math.max(0, Math.floor(+save.finds[id].n) || 0); } return n; };
  function starGift(wait) { if (!save.gifts || save.gifts.fallenStar || starCount() < STAR_GIFT || !(window.NN_DECORINFO && NN_DECORINFO.byId.o_star)) return false; save.gifts.fallenStar = 1;
    X.giveDecor('o_star', 1, true); setTimeout(() => { try { X.AU.sfx('rare'); } catch (e) {} X.toast('🌠 Three star pieces found! One of them is still glowing: a Fallen Star for your nook.', 5200); }, wait || 0); return true; }
  /* The bag (game.js X.bagRoom): a find needs a free slot unless its kind already has a stack with room. When there is
     none the thing is simply left where it is, with a kind line; nothing is ever thrown away. */
  function noRoom(f, stays, what) { if (!f || !X.bagRoom || X.bagRoom(f.id)) return false; X.toast(`Your bag is full, so ${save.finds[f.id] ? 'the ' + f.name : what || 'it'} ${stays}. Make some room and come back for it.`, 3400); try { X.AU.sfx('escape'); } catch (e) {} return true; }
  function got(f, quiet) {
    const j = save.finds[f.id], first = !j; save.finds[f.id] = { n: (j ? j.n : 0) + 1, first: j ? j.first : Date.now() }; save.pack[f.id] = (save.pack[f.id] || 0) + 1;
    if (f.where === 'star' && !save.wear.includes('hat:star')) { save.wear.push('hat:star'); setTimeout(() => X.toast('⭐ A Star Clip is waiting in your closet!', 3500), 2600); }
    if (f.where === 'star') starGift(5200);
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
    { const m = $('cMus'); if (m) { const inM = save.museumF.includes(f.id), fa = f.kind === 'creature' && X.famNeeds && X.famNeeds(f.id), T = window.NNTown, F = T && T.fam && T.fam(), known = !!(F && F.rows.length);
      m.innerHTML = `<span class="need ${inM ? 'has' : 'wants'}">${inM ? '🏛️ In the museum' : '🏛️ Museum needs one'}</span>` + (f.kind === 'creature' ? `<span class="need ${fa ? 'wants' : 'has'}">${fa ? '🐠 Family aquarium needs one' : known ? '🐠 In the family aquarium' : ''}</span>` : ''); if (m.lastChild && !m.lastChild.textContent) m.lastChild.remove(); } }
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
    if (!b || !bottles.includes(b) || b.pend) return; b.pend = true; b.s.visible = false;   /* one for all: the bottle is mine only if nobody opened it first */
    claim(b.bid, 'b', () => openBottle2(b), () => { bottles = bottles.filter(o => o !== b); free(b.s); beaten('that bottle', b.bid, 'b'); });
  }
  function openBottle2(b) {
    free(b.s); for (const o of bottles) free(o.s); bottles = []; save.bottleDay = b.day; const r = rng(b.seed), note0 = NOTES[Math.floor(r() * NOTES.length)], note = note0; X.AU.sfx('pop');
    const p = save.maps.length < 3 && (!X.bagFree || X.bagFree() > 0) && r() < .65 ? mapSpot(b.x, b.z, r) : null;   // a map takes a slot in the bag: with none free the bottle holds shells instead
    if (p) { save.maps.push({ x: +p[0].toFixed(1), z: +p[1].toFixed(1) }); digs(); X.writeSave();
      X.say('Message in a bottle', `${note}\n\n🗺️ There's a treasure map rolled up inside! An ❌ is now on your map (press M).`, [{ t: 'Ooh!', p: true }]); }
    else { const sh = 60 + Math.floor(r() * 10) * 20, note = /map|the X/.test(note0) ? NOTES[0] : note0; X.wallet.earn(sh, 'find'); save.bait += 2; X.writeSave(); X.say('Message in a bottle', `${note}\n\nTucked inside: 🐚 ${sh} and a pinch of bait.`, [{ t: 'Lovely', p: true }]); }
  }
  function digs() { for (const m of digMeshes) X.island.remove(m); digMeshes = save.maps.map(p => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshBasicMaterial({ map: xTex, transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.set(p.x, Wd.H(p.x, p.z) + .06, p.z); m.renderOrder = 2; X.island.add(m); return m; }); }
  function dig(i) {
    const p = save.maps[i]; if (!p) return;
    const f = weighted(LIST.filter(x => x.where === 'dig'), X.hash32(Math.round(p.x * 31 + p.z * 17) * 7 + 3), 1.6); if (X.bagFree && X.bagFree() < 0 && noRoom(f, 'stays buried', 'the treasure')) return;   // the map's own slot is freed by digging, so the treasure always fits unless the bag is over-full; what lies under an X is settled by the map, so it can wait
    save.maps.splice(i, 1); digs(); X.AU.sfx('splash'); X.buzz([30, 30, 60]);
    const sh = 50 + Math.floor(Math.random() * 11) * 20; X.wallet.earn(sh, 'find');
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
  const MAX_LIVE = 1, MAX_SLOW = 1, MAX_ALL = 1, NUDGE_R = 2.2, CLIMB_REACH = 2.05, PROP_SEED = 6161;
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
    b.sn = bugN = bugN % 900 + 1; b.fi = LIST.indexOf(f);   /* its number and kind, as family are told (bugState) */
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
  /* by = { x, z } when a family member gave the nudge (it runs from them, and my own character does nothing) */
  function nudgeBug(b, by) {
    if (!b.hid || b.mv !== 'hide') return; if (b.shy > 0) { if (!by) X.toast('It has gone very still under there. Give it a moment.', 2400); return; } const rr = Math.min(5, Math.max(1, b.f.rarity || 1)) - 1, j = b.f.jumpy || 0, p = b.prop, fx = by ? by.x : G.px, fz = by ? by.z : G.pz;
    b.hid = false; b.off = false; b.tipT = .6; b.out = OUT_T[rr] * (bugsFound() < 3 ? 1.8 : 1); b.ph = 'run'; b.pt = .6 + j * .5; b.h = Math.atan2(p.x - fx, p.z - fz) + (rnd() - .5) * 1.6; b.ox = p.x; b.oz = p.z;
    if (by) { if (Math.hypot(p.x - G.px, p.z - G.pz) < 12) X.AU.sfx('pop'); return; }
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
  const REACH_B = 2.6, TIP_R = 3.2, WALK_BUG = 70, BUG_SAVED = 1, BUG_GAP = [25, 50], BUG_AT = [10, 26]; let bugFrom = null, bugCred = 0;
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
    { const mv = bugFrom ? Math.hypot(G.px - bugFrom.x, G.pz - bugFrom.z) : 99; bugFrom = { x: G.px, z: G.pz }; bugCred = mv > 6 ? Math.max(bugCred, .5) : G.running ? bugCred : Math.min(BUG_SAVED, bugCred + mv / WALK_BUG); }
    /* one lively bug at a time, and at most one slow or hidden one beside it (snails, hiders, rustlers; a swarm is one lively bug); a slow one costs half a walking credit */
    if ((bugT -= dt) < 0) { bugT = 1; let nS = 0; for (const b of bugs) if (SLOW[b.mv]) nS++; const nL = bugs.length - nS, mode = nL < MAX_LIVE ? (nS < MAX_SLOW ? 0 : 1) : (nS < MAX_SLOW ? 2 : -1);
      if (bugs.length < MAX_ALL && mode >= 0 && bugCred >= .5 && !G.running && !guestBugNear(GUEST_CALM)) { const nb = spawnBug(c, null, mode, bugCred); if (nb) { bugCred -= SLOW[nb.mv] ? .5 : 1; bugT = BUG_GAP[0] + Math.random() * (BUG_GAP[1] - BUG_GAP[0]); } } }   // a bug is a small event: one now and then (owner: 1 or 2 near you)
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
  /* ---------- one shared world: bugs ----------
     A bug belongs to the player whose walking brought it out, and only that player's game moves it (all the little
     behaviours above). Family see the very same bug: its number, kind, place and mood ride in its owner's position
     state (`bu`, bugState), refreshed a few times a second while the owner walks or the bug moves and once a second otherwise,
     so it costs no messages of its own while they walk. On other screens it is a "guest" bug (gbugs): drawn where its
     owner says, glided between reports. Anyone may net it: a guest's swing is a claim sent to the owner (`bn`), who
     answers once (`br`); the first claim to reach the owner wins, and the owner's own net always counts as first.
     Running or hurrying up to a guest bug, a swing it dodged, or a nudge, is told to its owner once (`bs`) and the
     owner's game makes it flee, hop or scurry for everyone. One bug near you at a time still holds: nobody's walking
     brings out another while somebody else's bug is within GUEST_CALM. Nothing is sent while alone. */
  const GUEST_CALM = 40, GUEST_SEE = 60; let bugN = 0, buC = null, buT = -9, brAt = new Map(); const gbugs = new Map();
  const r1 = v => Math.round(v * 10) / 10;
  function bugState() {
    const b = bugs[0]; if (!b || G.area !== 'island') { buC = null; return null; }
    const fl = (b.off ? 1 : 0) | (b.hid ? 2 : 0) | (b.alert > .05 ? 4 : 0) | (b.state !== 'idle' ? 8 : 0);
    if (!buC || buC[0] !== b.sn || buC[5] !== fl || G.t - buT > (G.speed > .1 ? .2 : Math.hypot(b.x - buC[2], b.z - buC[3]) > .3 ? .4 : 1)) {   /* told again: while I walk (my place is being sent anyway), a little while it moves, and once a second otherwise */
      buT = G.t; let near = false; try { for (const p of X.NET.peers().values()) { const st = p.state; if (!p.away && st && st.a === 'island' && Math.hypot(st.x - b.x, st.z - b.z) < GUEST_SEE + 10) { near = true; break; } } } catch (e) {}
      buC = near ? [b.sn, b.fi, r1(b.x), r1(b.z), r1(b.s.position.y), fl] : null; }
    return buC;
  }
  const okBu = (bu, st) => Array.isArray(bu) && bu.length === 6 && Number.isInteger(bu[0]) && bu[0] > 0 && bu[0] <= 900 && Number.isInteger(bu[1]) && bu[1] >= 0 && bu[1] < LIST.length && LIST[bu[1]].kind === 'bug' && isFinite(bu[2]) && isFinite(bu[3]) && isFinite(bu[4]) && Math.hypot(bu[2] - st.x, bu[3] - st.z) < 60 && Math.abs(bu[4] - st.y) < 40 && Number.isInteger(bu[5]) && bu[5] >= 0 && bu[5] < 16;
  const guestBugNear = r => { for (const g of gbugs.values()) if (!g.end && !g.got && Math.hypot(g.x - G.px, g.z - G.pz) < r) return true; return false; };
  const gFloor = (x, z) => { const w = Wd.waterAt(x, z); return (w ? w.y : Wd.H(x, z)) + .09; };
  function gMake(pid, bu) {
    const f = LIST[bu[1]], s = sprite(NNFindArt.texture(f), f.rarity >= 4 ? 1.05 : .85); s.material.opacity = 0; s.position.set(bu[2], bu[4], bu[3]); X.island.add(s); if (f.where === 'trees') { s.material.depthTest = false; s.renderOrder = 5; }
    const g = { guest: 1, pid, sn: bu[0], f, s, x: bu[2], z: bu[3], y: bu[4], tx: bu[2], tz: bu[3], ty: bu[4], fl: bu[5], a: 0, al: 0, fr: 0, said: -9, t0: bu[0] * 1.3 % 9, size: s.scale.x, fx: bu[2], fz: bu[3], wing: f.move ? f.move === 'swarm' : f.where === 'flowers' || f.where === 'lights' || f.where === 'water' };
    dress(g, gFloor(g.x, g.z) - .09); return g;
  }
  function gScare(g, k) { if (G.t - g.said < 3) return; g.said = G.t; g.al = 0; g.fr = 0; const s = SH(); if (s) s.send('bs', { n: g.sn, k }); }
  function updateGuests(dt, c) {
    if (!gbugs.size && !SH()) return;   /* the shared world is off: nothing to draw, nothing to ask */
    let P = null; try { P = X.NET && X.NET.live() ? X.NET.peers() : null; } catch (e) {} const on = G.area === 'island'; if (!P && !gbugs.size) return;
    if (P) for (const [pid, p] of P) { const st = p.state, ok = on && !p.away && st && st.a === 'island' && okBu(st.bu, st), bu = ok && out(LIST[st.bu[1]], c) && Math.hypot(st.bu[2] - G.px, st.bu[3] - G.pz) < GUEST_SEE ? st.bu : null; let g = gbugs.get(pid);
      if (g && bu && bu[0] !== g.sn) { drop(g); gbugs.delete(pid); g = null; } if (g && !bu) g.end = true;
      if (bu && !g) { if (gbugs.size >= 6) continue; g = gMake(pid, bu); gbugs.set(pid, g); }
      if (bu && g) { g.end = false; g.tx = bu[2]; g.tz = bu[3]; g.ty = bu[4]; g.fl = bu[5]; } }
    if (!gbugs.size) return;
    const big = Math.max(1, Math.min(1.9, G.camD / 13)), easy = bugsFound() < 3, free = !G.fish && !X.uiOpen(); let near = null, nd = 8;
    for (const [pid, g] of gbugs) { if (!P || !P.has(pid) || !on) g.end = true;
      const k = Math.min(1, dt * 7), flee = g.end || g.got || !!(g.fl & 8), hid = !!(g.fl & 2), off = !!(g.fl & 1), t = G.t + g.t0, rr = Math.min(5, Math.max(1, g.f.rarity || 1)) - 1, j = g.f.jumpy || 0;
      g.x += (g.tx - g.x) * k; g.z += (g.tz - g.z) * k; g.y += (g.ty - g.y) * k; g.a = flee ? Math.max(0, g.a - dt * 1.3) : Math.min(1, g.a + dt * 1.5);
      if ((g.end || g.got) && g.a <= 0) { drop(g); gbugs.delete(pid); continue; }
      if (Math.hypot(g.x - g.fx, g.z - g.fz) > .5) { g.fx = g.x; g.fz = g.z; g.gy = gFloor(g.x, g.z); }
      const d = Math.hypot(g.x - G.px, g.z - G.pz), reach = d < REACH_B && !off && !hid && !flee, sz = g.size * big, warn = !flee && (!!(g.fl & 4) || g.al > .05);
      g.s.position.set(g.x, g.y, g.z); g.s.material.opacity = hid ? 0 : g.a; g.s.scale.set(sz * (g.wing ? .5 + .5 * Math.abs(Math.sin(t * 13)) : 1), sz, 1);
      g.ring.material.color.set(warn ? '#ff9a3a' : off && !hid ? '#8fd0ff' : reach ? '#7be36a' : '#ffffff'); const sc = (reach ? 1.25 : 1) * (hid ? 1.3 : 1) * (1 + Math.sin(t * 3.4) * .07); g.ring.scale.set(sc, sc, 1);
      g.ring.material.opacity = g.a * (flee ? .5 : d < 16 ? 1 : .6); g.dot.material.opacity = flee ? 0 : g.a * .22; g.mark.position.set(g.x, g.gy, g.z); g.ptr.material.opacity = 0;
      g.bang.visible = warn; if (warn) { g.bang.position.set(g.x, g.y + .75 * big, g.z); const bs = .7 * big * (1 + Math.sin(G.t * 18) * .08); g.bang.scale.set(bs, bs, 1); }
      if (flee) continue;
      /* my own feet near somebody else's bug: running at it or hurrying up to it frightens it, and its owner is told once */
      if (G.running && d < RUN_R + rr * RUN_RR) { g.fr += dt * (.6 + 3.2 * (1 - d / (RUN_R + rr * RUN_RR))); if (g.fr >= RUN_FR) { runTold(1, 'Running startles the bugs. Slow down when you see one.'); gScare(g, 'run'); } }
      else { g.fr = Math.max(0, g.fr - dt); const fast = !hid && d < 2 + j * 3 + (easy ? 0 : rr * .4) && G.speed > Math.max(.45, .8 - j * .4); g.al = fast ? g.al + dt * (1 + j * .5) * (easy ? 1 : 1 + rr * .15) : Math.max(0, g.al - dt * 1.3); if (g.al > (easy ? .75 : NERVE[rr])) gScare(g, 'near'); }
      if (d < nd) { nd = d; near = g; } }
    if (!near || !free) return; let od = 99; for (const b of bugs) if (b.state === 'idle') od = Math.min(od, Math.hypot(b.x - G.px, b.z - G.pz)); if (od <= nd) return;
    const rr = Math.min(5, Math.max(1, near.f.rarity || 1)) - 1, hid = !!(near.fl & 2); if (nd < 7) G.netOut = true; G.bugAt = { x: near.x, z: near.z };
    if ((easy || rr < 2) && !hid && nd < TIP_R && Math.abs(X.angTo(G.ry, Math.atan2(near.x - G.px, near.z - G.pz))) < 1.3) G.tiptoe = true;
    G.bugHint = (near.fl & 4) || near.al > .05 ? 'Shh… slow down!' : hid ? (near.f.move === 'hide' ? (nd < NUDGE_R ? 'Something is hiding under here. Give it a nudge.' : 'Something is hiding under there. Walk right up to it.') : 'A shiver in the grass. Its finder has to coax it out.') : (near.fl & 1) ? 'Wait until it comes within reach.' : nd < REACH_B ? (X.TOUCH ? 'Tap the bug or press Net!' : 'Press Net! (E)') : 'A bug! Whoever nets it first keeps it. Walk up until its ring turns green.';
  }
  function guestAct() {
    let best = null, bd = REACH_B; for (const g of gbugs.values()) { if (g.end || g.got || (g.fl & 8)) continue; const d = Math.hypot(g.x - G.px, g.z - G.pz), hider = (g.fl & 2) && g.f.move === 'hide'; if (hider ? d > NUDGE_R : (g.fl & 3)) continue; if (d < bd) { bd = d; best = g; } }
    return !best ? null : (best.fl & 2) ? { label: 'Nudge', go: () => gNudge(best) } : { label: 'Net!', go: () => gSwing(best) };
  }
  function gNudge(g) { X.me.userData.swing = 1; X.AU.sfx('pop'); G.ry = Math.atan2(g.x - G.px, g.z - G.pz); if (G.t - (g.nudT || -9) > 1) { g.nudT = G.t; const s = SH(); if (s) s.send('bs', { n: g.sn, k: 'nudge' }); } }
  function gSwing(g) {
    if (g.claim || noRoom(g.f, 'is left in peace')) return;
    X.me.userData.swing = 1; X.AU.sfx('cast'); G.ry = Math.atan2(g.x - G.px, g.z - G.pz);
    setTimeout(() => { const s = SH(); if (!s || g.end || g.got || (g.fl & 8) || gbugs.get(g.pid) !== g || Math.hypot(g.x - G.px, g.z - G.pz) > REACH_B + .7) { X.toast('Swish! Missed it.'); return; }
      if (g.fl & 3) { X.toast('Swish! Not just yet.', 2400); return; }
      const rr = Math.min(5, Math.max(1, g.f.rarity || 1)) - 1;
      if (bugsFound() >= 3 && Math.random() < DODGE[rr] + Math.min(.3, g.al * .4)) { g.said = -9; gScare(g, 'dodge'); X.toast('Swish! It dodged. Creep up and try again.', 2600); return; }
      g.claim = 1 + Math.floor(Math.random() * 1e6); s.send('bn', { n: g.sn, q: g.claim });
      g.claimT = setTimeout(() => { if (g.claim) { g.claim = 0; X.toast('Swish! It slipped away.', 2400); } }, 2500); }, 260);
  }
  let _gv = null;
  function tapGuest(cx, cy) {
    if (G.area !== 'island' || G.fish || !gbugs.size) return false; _gv = _gv || new THREE.Vector3(); let best = null, bp = 52;
    for (const g of gbugs.values()) { if (g.end || g.got || (g.fl & 8)) continue; _gv.copy((g.fl & 2) ? g.mark.position : g.s.position).project(X.cam); if (_gv.z > 1) continue; const d = Math.hypot((_gv.x + 1) / 2 * innerWidth - cx, (1 - _gv.y) / 2 * innerHeight - cy); if (d < bp) { bp = d; best = g; } }
    if (!best) return false; const bd = Math.hypot(best.x - G.px, best.z - G.pz);
    if (best.fl & 2) { if (best.f.move === 'hide' && bd < NUDGE_R) gNudge(best); else X.toast(best.f.move === 'hide' ? 'Walk right up to it, then give it a nudge.' : 'It is hiding. Its finder has to coax it out.', 2600); }
    else if (bd < REACH_B) { if (best.fl & 1) X.toast('Wait a moment\u2026', 2400); else gSwing(best); } else X.toast('Too far for the net. Walk up until its ring turns green.', 2600);
    return true;
  }
  /* what family may tell me about my bug, and what its owner may tell me about theirs (all checked in world2p.js first: known kind, rate, these shapes) */
  function shareBugs(s) {
    const mine = n => bugs.find(b => b.sn === n && b.state === 'idle'), at = p => p && p.state && p.state.a === 'island' && isFinite(p.state.x) && isFinite(p.state.z) ? p.state : null;
    s.def('bs', d => !!d && Number.isInteger(d.n) && (d.k === 'run' || d.k === 'near' || d.k === 'dodge' || d.k === 'nudge'), 8, 10000);
    s.on('bs', (pid, d, p) => { const b = mine(d.n), st = at(p); if (!b || !st || G.area !== 'island') return; const dist = Math.hypot(st.x - b.x, st.z - b.z);
      if (d.k === 'nudge') { if (dist < NUDGE_R + 2) nudgeBug(b, st); return; }
      if (d.k === 'dodge') { if (dist < REACH_B + 3 && !flit(b)) b.alert = 9; return; }
      if (d.k === 'near') { if (dist < 8) b.alert = 9; return; }
      if (dist > RUN_R + 6) return; if (b.hid) { b.shy = SHY_T; if (b.mv === 'hide') { b.ph = 'home'; b.out = 0; } return; } if (b.mv === 'snail') { b.ph = 'tuck'; b.pt = 3; return; }
      quietAt = quietAt.filter(q => q.t > G.t); quietAt.push({ x: b.bx, z: b.bz, t: G.t + QUIET_T }); if (quietAt.length > 6) quietAt.shift();
      if (b.mv === 'skate') b.gnd = true; b.fv = 8; b.state = 'flee'; b.tm = 0; b.dir = Math.atan2(b.x - st.x, b.z - st.z); if (Math.hypot(b.x - G.px, b.z - G.pz) < 12) X.AU.sfx('escape'); });
    s.def('bn', d => !!d && Number.isInteger(d.n) && Number.isInteger(d.q), 6, 10000);
    s.on('bn', (pid, d, p) => { const b = mine(d.n), st = at(p), ok = !!(b && st && G.area === 'island' && !b.off && !b.hid && !b.given && Math.hypot(st.x - b.x, st.z - b.z) < REACH_B + 3);
      if (ok) { if (b.mv === 'swarm' && --b.n > 0) { const e = b.extra.pop(); if (e) { X.island.remove(e); e.material.dispose(); } b.alert += .2; b.sat = 0; } else { b.given = true; drop(b); bugs = bugs.filter(o => o !== b); }
        (X.news || X.toast)(`${s.nameOf(pid)} netted the bug near you.`); }
      s.send('br', { to: pid, q: d.q, ok: ok ? 1 : 0 }); });
    s.def('br', d => !!d && Number.isInteger(d.q) && typeof d.to === 'string', 6, 10000);
    s.on('br', (pid, d) => { const g = gbugs.get(pid); if (d.to !== s.myId() || !g || !g.claim || g.claim !== d.q) return; g.claim = 0; clearTimeout(g.claimT);
      if (!d.ok) { X.toast('Swish! Somebody else\u2019s net was there first.', 2600); return; }
      const t = performance.now(); if (t - (brAt.get(pid) || -1e9) < 5000) return; brAt.set(pid, t);   /* one bug from one player every few seconds at the very most */
      if (g.f.move !== 'swarm') g.got = true; X.buzz([20, 40]); const first = got(g.f, true); card(g.f, first, { release: true }); });
    /* a heap of seaweed somebody else nudged open */
    s.def('nd', (d, pid) => !!d && Number.isInteger(d.i), 6, 10000);
    s.on('nd', (pid, d) => { const o = crits.find(q => q.pile && q.id === d.i && q.nud == null); if (!o || !s.peerNear(pid, o.x, o.z, 8)) return; o.nud = 0; if (o.f && o.s) { o.shown = true; o.s.visible = !o.q; } if (G.area === 'island' && Math.hypot(o.x - G.px, o.z - G.pz) < 12) X.AU.sfx('pop'); });
    s.onGone(sweep); s.onPlaced(guestPots);
  }
  /* ---------- one shared world: family's crab-pot floats (seen, not usable; tapping one says whose it is) ---------- */
  let gPots = [], gPotM = [];
  function guestPots() {
    for (const m of gPotM) { X.island.remove(m); m.traverse(o => { if (o.isMesh) { o.material.dispose(); if (o.geometry !== buoyGeo) o.geometry.dispose(); } }); } gPots = []; gPotM = [];
    const s = SH(); if (!s) return; for (const o of s.placed()) for (const p of o.p) { const w = Wd.waterAt(p.x, p.z); if (!w || gPots.length >= 20) continue; gPots.push({ x: p.x, z: p.z, name: o.name, col: o.pal && typeof o.pal.hat === 'string' ? o.pal.hat : o.pal && typeof o.pal.shirt === 'string' ? o.pal.shirt : '#5a9ad8' });   /* the float is the colour of its owner's hat */ }
    gPotM = gPots.map(p => { const g = potMesh(p, p.col); g.userData.flag.visible = false; return g; });
  }
  function tapPot(cx, cy) {
    if (G.area !== 'island' || !gPotM.length) return false; _gv = _gv || new THREE.Vector3();
    for (let i = 0; i < gPotM.length; i++) { const p = gPots[i]; if (Math.hypot(p.x - G.px, p.z - G.pz) > 40) continue; _gv.copy(gPotM[i].position).project(X.cam); if (_gv.z > 1) continue; if (Math.hypot((_gv.x + 1) / 2 * innerWidth - cx, (1 - _gv.y) / 2 * innerHeight - cy) < 36) { X.toast(`🧺 That float marks ${p.name}\u2019s crab pot.`, 2600); return true; } }
    return false;
  }
  function swing(b) {
    if (noRoom(b.f, 'is left in peace')) return;
    X.me.userData.swing = 1; X.AU.sfx('cast'); G.ry = Math.atan2(b.x - G.px, b.z - G.pz);
    setTimeout(() => { if (b.given) { X.toast('Swish! Somebody else\u2019s net was there first.', 2600); return; } if (b.state !== 'idle' || Math.hypot(b.x - G.px, b.z - G.pz) > REACH_B + .7) { X.toast('Swish! Missed it.'); return; }
      if (b.off || b.hid) { X.toast('Swish! ' + (WHY[b.why] || 'Not just yet.'), 2400); return; }
      const rr = Math.min(5, Math.max(1, b.f.rarity || 1)) - 1, pen = movePen(b, rr);
      if (bugsFound() >= 3 && Math.random() < DODGE[rr] + Math.min(.3, b.alert * .4) + pen) { if (flit(b)) X.toast(pen ? 'Swish! It slipped past. Get ahead of it, or wait for it to pause.' : 'Swish! It dodged. Creep up and try again.', 2600); else { b.alert = 9; X.toast('Swish! It dodged and ' + (b.gnd ? 'scurried' : 'flew') + ' off.', 2400); } return; }
      /* a swarm gives up one at a time */
      if (b.mv === 'swarm' && --b.n > 0) { const e = b.extra.pop(); if (e) { X.island.remove(e); e.material.dispose(); } b.alert += .2; b.sat = 0; }
      else { b.given = true; drop(b); bugs = bugs.filter(o => o !== b); }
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
  function potMesh(p, col) {
    const g = new THREE.Group(), lam = c => { const m = new THREE.MeshLambertMaterial({ color: '#f08a3a' }); try { m.color.set(c); } catch (e) {} return m; };   /* col = a family member's float, in their own colour (mine is orange) */
    const a = new THREE.Mesh(buoyGeo, lam(col || '#f08a3a')); a.scale.y = .9; g.add(a); const b = new THREE.Mesh(new THREE.CylinderGeometry(.19, .19, .09, 12), lam('#fff6e6')); g.add(b);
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
    const salt = ['sea', 'pier', 'reef', 'deep', 'cave', 'open'].includes(p.w), both = p.w === 'mouth', list = potOwn(p.w, LIST.filter(f => (f.where === 'pot_salt' && (salt || both)) || (f.where === 'pot_fresh' && (!salt || both)) || f.where === 'pot_' + p.w).filter(f => out(f, G.clock)));
    const f = weighted(list.length ? list : LIST.filter(x => x.where === (salt ? 'pot_salt' : 'pot_fresh')), X.hash32(Math.floor(p.t / 1000) % 1000003 + (G.clock ? G.clock.day * 4 + X.PARTS.indexOf(G.clock.part) : 0) * 13), 1.3);   // settled by the pot and the part of the day, so a full bag cannot be used to pull again for something better
    if (f && noRoom(f, 'stays in the pot, safe in the water', 'whatever is inside')) return;
    save.pots.splice(i, 1); pots(); X.AU.sfx('splash'); if (!f) { X.writeSave(); X.toast('Empty! Try another spot.'); return; }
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
    if (rush && d < near) { o.rushT = G.t; if (G.running) o.ranT = G.t; }   // remembered: a calm arrival helps in the little catching games, a run-up does the opposite
    if (o.tuck > 0) { if (rush && d < near) o.tuck = C_TUCK; else if (G.speed < .2) o.tuck -= dt; }
    const k = o.tuck > 0 ? .6 : 1; o.sk = (o.sk || 1) + (k - (o.sk || 1)) * Math.min(1, dt * 10); const z = .78 * o.sk; o.s.scale.set(z, z, 1);
  }
  function updateC(dt, c) {
    if (G.area !== 'island' || !cReady) return;

    const run = !!G.running, rush = run || G.speed > C_RUSH, near = run ? C_RUN_NEAR : C_NEAR; let hint = '';
    for (const o of crits) { const t = G.t + o.t0; if (o.q) continue;
      if (o.pile) { if (o.nud != null && o.nud < 1) { o.nud = Math.min(1, o.nud + dt * 2.6); slide(o); } else if (o.nud == null && !hint && Math.hypot(o.x - G.px, o.z - G.pz) < 4) hint = 'Seaweed washed up by the rain. Give it a nudge and see who is hiding.'; if (!o.shown) continue; }
      if (o.taken || !o.s) continue;
      if (o.hideT) { tpFade(o, dt); if (o.halo) o.halo.material.opacity = o.s.material.opacity * .4; if (o.hideT > G.t) { if (!hint && Math.hypot(o.x - G.px, o.z - G.pz) < C_NEAR) hint = 'It is hiding. It will creep out again in a little while.'; continue; } }
      if (!tpSaid && Math.hypot(o.x - G.px, o.z - G.pz) < C_NEAR) tpTell();
      live(o, dt, rush, near); o.s.position.set(o.x, o.y + (o.run ? Math.abs(Math.sin(o.run.t * o.run.d * 5)) * .1 : o.tuck > 0 ? -.08 : Math.sin(t * 2) * .05), o.z);
      if (o.tuck > 0 && !hint && Math.hypot(o.x - G.px, o.z - G.pz) < C_NEAR) hint = 'Shh… keep still and it will peek out.';
      if (o.halo) { o.halo.position.set(o.x, o.s.position.y, o.z); o.halo.material.opacity = (.42 + Math.sin(t * 1.7) * .16) * o.s.material.opacity; }
    }
    for (const it of items) if (it.f.kind === 'creature' && !it.q) { if (it.hideT) { tpFade(it, dt); if (it.hideT > G.t) { if (!hint && Math.hypot(it.x - G.px, it.z - G.pz) < C_NEAR) hint = 'It is hiding. It will creep out again in a little while.'; continue; } } live(it, dt, rush, near); it.s.position.x = it.x; it.s.position.z = it.z; if (it.tuck > 0 && !hint && Math.hypot(it.x - G.px, it.z - G.pz) < C_NEAR) hint = 'Shh… keep still and it will peek out.'; }
    if (hint && !G.bugHint && !G.fish && !X.uiOpen()) G.bugHint = hint;
  }
  const cDead = o => o.taken || (o.pile && o.nud != null && !o.shown);
  function nudge(o) {
    o.nud = 0; X.AU.sfx('pop'); X.buzz([20]); G.ry = Math.atan2(o.x - G.px, o.z - G.pz);
    { const s = SH(); if (s) s.send('nd', { i: o.id }); }   /* family see the heap slide open too */
    if (o.f) { o.shown = true; o.s.visible = true; if (SIDLES.test(o.f.art.shape)) sidle(o); }
    else { const P = save.picked, id = o.id; claim(id, 'g', () => { mine(P, id); save.bait += 1; X.writeSave(); X.toast('Only a few sandhoppers under this one: +1 bait.', 2800); }, () => { mine(P, id); X.toast('Somebody has already looked under this one.', 2600); }); }
  }
  /* takeC = the creature leaves the island (whoever took it); pickC / pickItem = I reach for it: gone from my screen at once, mine once the host says nobody was first */
  function takeC(o) { o.taken = true; for (const k of ['s', 'halo']) if (o[k]) { X.island.remove(o[k]); o[k].material.dispose(); o[k] = null; } if (o.pile) o.shown = false; else crits = crits.filter(q => q !== o); }
  function pickC(o) { if (noRoom(o.f, 'stays where it is')) return; const f = o.f, id = o.id, P = save.picked; takeC(o); claim(id, 'g', () => { mine(P, id); got(f); }, () => { mine(P, id); beaten('it', id); }); }
  function pickItem(it) { if (noRoom(it.f, 'stays where it is')) return; const f = it.f, id = it.id, P = save.picked; free(it.s); items = items.filter(o => o !== it); claim(id, 'g', () => { mine(P, id); got(f); }, () => { mine(P, id); beaten('it', id); }); }
  /* somebody else took these (the host's list just grew): they leave my island too, with a quiet word if I was close enough to see */
  function sweep() {
    const s = SH(); if (!s) return; let ch = false;
    const say = (o, what, id, list) => { if (G.area !== 'island' || Math.hypot(o.x - G.px, o.z - G.pz) > 16) return; const who = s.takenBy(id, list); if (tp && tp.o === o) X.toast(`${who || 'Someone else'} lifted it out first.`, 2800); else (X.news || X.toast)(`${who || 'Someone'} ${what} nearby.`); };
    for (const it of items.slice()) if (s.has(it.id)) { say(it, it.f.kind === 'creature' ? 'caught a little creature' : it.f.where === 'star' ? 'picked up a star piece' : 'picked something up off the sand', it.id); free(it.s); items = items.filter(o => o !== it); ch = true; }
    for (const o of crits.slice()) if (!o.taken && s.has(o.id) && (o.f || (o.pile && o.nud == null))) { say(o, o.f ? 'caught a little creature' : 'looked under the seaweed', o.id); if (o.pile && o.nud == null) o.nud = 0; takeC(o); ch = true; }
    for (const b of bottles.slice()) if (!b.pend && s.has(b.bid, 'b')) { say(b, 'opened a bottle', b.bid, 'b'); free(b.s); bottles = bottles.filter(o => o !== b); ch = true; }
    if (ch) try { thin(); } catch (e) {}
  }
  /* what the button does for a creature. Since pass 19 a sea creature is not simply picked up: the lively ones take a
     hand line and the still ones gentle hands (tpStart). Until the welcome is over it is still a plain pick-up. */
  function actC(o, isItem) {
    if (o.pile && o.nud == null) return { label: 'Nudge', go: () => nudge(o) };
    if (o.hideT > G.t) return { label: 'Hiding…', go: () => X.toast('It is hiding. Give it a little while and it will creep out again.', 2800) };
    if (o.tuck > 0) return { label: 'Wait…', go: () => X.toast('It is hiding in its shell. Keep still a moment and it will peek out.', 2600) };
    if (o.run) return { label: 'Wait…', go() {} };
    { const s = SH(), who = s && s.heldBy(o.id); if (who) return { label: 'Busy…', go: () => X.toast(`${who} is coaxing this one out. Let them have it, or wait and see.`, 3200) }; }   /* the first to start holds it */
    if (!tpOn()) return { label: 'Pick up', go: () => isItem ? pickItem(o) : pickC(o) };
    return { label: tpKind(o.f) === 'line' ? 'Drop a line' : 'Cup your hands', go: () => tpStart(o, isItem) };
  }
  function critAct() {
    let best = null, bd = C_REACH, hid = null; for (const o of crits) { if (cDead(o) || o.q) continue; const d = Math.hypot(o.x - G.px, o.z - G.pz); if (d >= C_REACH) continue; if (o.hideT > G.t) { hid = hid || [o, false]; continue; } if (d < bd) { bd = d; best = o; } } if (best) return actC(best);   // one that is hiding never stands in the way of its neighbour
    for (const it of items) if (!it.q && it.f.kind === 'creature' && Math.hypot(it.x - G.px, it.z - G.pz) < 1.7) { if (it.hideT > G.t) hid = hid || [it, true]; else return actC(it, true); }
    return hid ? actC(hid[0], hid[1]) : null;
  }
  /* tapping a creature, a heap or anything else lying on the sand picks it up (or says to come closer) */
  function tapC(cx, cy) {
    if (G.area !== 'island' || G.fish || !cReady) return false; _cv = _cv || new THREE.Vector3(); let best = null, bp = 44, item = false;
    const see = (o, sp, isItem) => { _cv.copy(sp.position).project(X.cam); if (_cv.z > 1) return; const d = Math.hypot((_cv.x + 1) / 2 * innerWidth - cx, (1 - _cv.y) / 2 * innerHeight - cy); if (d < bp) { bp = d; best = o; item = isItem; } };
    for (const o of crits) { if (cDead(o) || o.q) continue; see(o, o.pile && o.nud == null ? o.cover : o.s, false); }
    for (const it of items) if (!it.q) see(it, it.s, true);
    if (!best) return false;
    if (Math.hypot(best.x - G.px, best.z - G.pz) > C_REACH + .4) { X.toast('Walk a little closer to reach it.', 2200); return true; }
    if (item && best.f.kind !== 'creature') pickItem(best); else actC(best, item).go(); return true;
  }

  /* TP-MODEL-START */
  /* ================= catching sea creatures by hand: the hand line and gentle hands =================
     (owner: "There should be some kind of fishing style mini game for getting the tidepool creatures. Just picking
     them up feels strange." Chosen: mix by creature.) Movers take a HAND LINE: lower a morsel, let it tug (do nothing),
     lift when it grabs, then lift slowly with the mark in the green and let go when it yanks. Still ones take GENTLE
     HANDS: hold to fill the calm bar, ease off for the moment the creature stirs, hold again.
     Everything that decides how often a creature gets away is in TP (one column per rarity: common .. legendary) and
     the two small character tables. The step functions below are pure (no drawing, no game state), so the robot at the
     end of this block plays exactly what a person plays: NNFinds.tpBot({ n: 400 }) gives loss rates. Tuned so an
     ordinary player loses about one creature in six overall (15% of the common ones, 23 / 28 / 35% of the rarer) and about a third
     of the rarest. A creature that gets away only hides for TP.hide seconds. The first three creatures ever cannot be lost. */
  const TP = {
    mercy: .2, mercyMax: 3,                   // after each creature lost in a row the next one gives 20% longer warnings and leeway (up to three); a catch ends it
    hide: [18, 24, 30, 38, 46],               // seconds a creature that got away stays hidden before you can try again
    line: {
      notice: [[.5, 1.3], [.6, 1.6], [.8, 2.1], [1.1, 2.7], [1.4, 3.2]],   // seconds before it first touches the morsel (bait: x .55; after running up: x 1.5)
      tease: [.18, .27, .27, .16, .12],       // chance of 0, 1, 2, 3 or 4 tugs before the grab: sometimes at once, sometimes a long tease
      teaseRare: .12,                         // rarer ones lean toward the longer teases
      gap: [.35, 1.6], dip: .26,              // a pause between tugs lasts .35 to 1.6 s (uneven, mostly short); a tug lasts .26 s
      win: [1.5, 1.3, 1.15, 1.0, .9],         // seconds you have to start lifting once it has grabbed, before it eats the morsel and backs off
      pat: [3, 3, 3, 2, 2],                   // how many times it will back off and come again before it hides (one more with bait)
      lo: .30, band: [.40, .36, .32, .28, .25],   // the green band on the meter: its bottom, and how wide it is
      up: .42, down: .55,                     // the mark climbs this much a second while you lift, and falls this much when you let go
      len: [2.6, 2.8, 3.0, 3.1, 3.2],         // seconds of steady lifting to bring it out
      jerk: [.36, .35, .34, .34, .34],          // seconds above the green before it lets go
      bore: [1.7, 1.5, 1.3, 1.15, 1.0],       // seconds below the green before it loses interest and has to be coaxed again
      rest: [.8, 1.2],                        // between its wriggles while you lift: .8 to 2 s
      yankP: [.58, .62, .62, .60, .60],       // chance a wriggle is a hard yank (you must let go for it) and not a harmless one
      tell: [.42, .41, .40, .39, .38], tellVar: 1.8,   // warning before a yank; it lasts 10% to 190% of this, so a few come almost unannounced
      yank: [2.4, 2.45, 2.5, 2.55, 2.6], yankT: [.45, .35]   // how fast a yank runs the mark up if you are still lifting; it lasts .45 to .8 s
    },
    hands: {
      fill: [4.0, 4.5, 5.0, 5.5, 6.0],        // seconds of holding to fill the calm bar
      gap: [[1.0, 3.5], [.95, 3.0], [1.0, 3.0], [1.1, 3.2], [1.1, 3.1]],   // seconds of calm holding before it next stirs: sometimes never, sometimes three times
      tell: [.42, .41, .40, .39, .38], tellVar: 1.8,   // warning (ripples, the bar trembles) before a stir
      stir: [.7, .4],                         // a stir lasts .7 to 1.1 s
      grace: [.22, .21, .20, .19, .18],       // seconds you may still be holding once it is really stirring
      idle: [1.6, 1.4, 1.2, 1.05, .9],        // seconds you may leave your hands slack (outside a stir) before it slips away
      z0: .78, uz: [.42, .38, .34, .31, .28]  // prickly ones: the bar's lifting zone starts here and lasts this many seconds; past the end, ow
    }
  };
  /* which game each kind of creature is (by its painted shape; TP_ID overrides by find id) and its own character.
     line: yank = how often it yanks, quick = how lively the mark is, len = how long the lift is, beat = seconds it tucks in
     after grabbing (lift only when it peeks out), tease = leans toward more (+) or fewer (-) tugs, win = grab window.
     hands: gap = calm stretches longer (>1) or shorter, stir / tell = lengths, len = how long to fill, closes = times it
     may close up and be waited for instead of slipping away, zone = lifted by letting go inside the zone. */
  const TP_LINE = {
    crab: { yank: 1.35, say: 'Crabs tug hard. Let go the moment it yanks.' }, spidercrab: { yank: 1.15, len: 1.15, say: 'Long legs, a long lift. Keep it steady.' },
    hermit: { beat: .8, yank: 1, tease: 1, say: 'A hermit grabs, then tucks in. Wait until it peeks out, then lift.' },
    shrimp: { quick: 1.5, len: .8, yank: 1.1, tease: -1, win: .8, say: 'Quick and light: small touches.' }, prawn: { quick: 1.4, len: .85, yank: 1.1, tease: -1, win: .85, say: 'Quick and light: small touches.' },
    lobster: { quick: .85, len: 1.25, yank: 1.3, say: 'Heavy and strong. Let go when it yanks.' }, crayfish: { quick: .9, len: 1.15, yank: 1.2, say: 'Strong claws. Let go when it yanks.' },
    tadpole: { quick: 1.35, len: .8, yank: .95, tease: -1, say: 'A wriggler: small, quick touches.' }, newt: { quick: 1.15, yank: 1.1, tease: 1, say: 'Newts dither before they bite. Wait for the real grab.' },
    brittlestar: { yank: 1, tease: 1, len: 1.05, say: 'It feels the morsel over with every arm first. Wait for the grab.' }, octopus: { yank: 1.1, tease: 1 }, squidlet: { quick: 1.3, len: .85, yank: 1 }
  };
  const TP_HANDS = {
    starfish: { say: 'Ease off when the water ripples, then hold again.' }, brittlestar: {},
    anemone: { closes: 1, gap: .75, grace: .55, say: 'It closes up if it is hurried, and opens again when you wait.' },
    urchin: { zone: 1, gap: .9, len: 1.1, say: 'Prickly! Let go inside the green to lift it. Too late and you get prickled.' },
    seaslug: { tell: .9, say: 'Soft and slippery. Ease off whenever it squirms.' }, cucumber: { gap: 1.25, stir: 1.35, len: 1.1, say: 'Sleepy, but when it rolls over it takes its time.' },
    seasnail: { gap: 1.2, len: 1.15, say: 'It clings on. Slow and patient does it.' }, limpet: { gap: 1.25, len: 1.25, say: 'Limpets cling hard. Slow and patient does it.' }, barnacle: { gap: 1.25, len: 1.2, say: 'Stuck fast. Slow and patient does it.' },
    ramshorn: { gap: 1.15, len: 1.1, say: 'It pulls into its shell now and then. Ease off, then hold again.' }, mussel: { gap: 1.25, len: 1.2 }, nautilus: { gap: .8 },
    jelly: { gap: .85, stir: .7, tell: .9, len: .95, say: 'It pulses as it drifts. Ease off with each pulse.' }
  };
  const TP_ID = {}, TP_WHERE = { tidepool: 1, rockpool: 1, wrack: 1, bank: 1, glow: 1 };
  const tpKind = f => TP_ID[f.id] || (TP_LINE[f.art.shape] ? 'line' : 'hands');
  let tpRnd = Math.random;
  const tpR = f => Math.min(5, Math.max(1, f.rarity || 1)) - 1;
  function lineNew(f, o) {
    o = o || {}; const K = TP.line, r = tpR(f), ch = Object.assign({ yank: 1, quick: 1, len: 1, beat: 0, tease: 0, win: 1 }, TP_LINE[f.art.shape]);
    return { kind: 'line', r, ch, ease: 1 + TP.mercy * Math.min(TP.mercyMax, o.mercy || 0), easy: !!o.easy, bait: !!o.bait, calm: !!o.calm, rushed: !!o.rushed, st: 'lower', t: .7, pat: K.pat[r] + (o.bait ? 1 : 0), coax: 0, v: 0, p: 0, jerkT: 0, boreT: 0, heldT: 0, was: true, ev: null, why: '',
      lo: K.lo, hi: Math.min(.92, K.lo + K.band[r] + (o.bait ? .04 : 0) + (o.calm ? .03 : 0)) };
  }
  /* how this try will go: a grab straight away, or one to four tugs first, after a wait of its own */
  function linePlan(S) {
    const K = TP.line, r = S.r, tz = S.ch.tease; let n = 1;
    if (!S.easy) { const w = K.tease.map((x, i) => x * (1 + K.teaseRare * r * i) * (tz > 0 ? 1 + tz * i * .35 : tz < 0 ? 1 / (1 - tz * i * .35) : 1)); let tot = 0; for (const x of w) tot += x; let u = tpRnd() * tot; n = w.length - 1; for (let i = 0; i < w.length; i++) { u -= w[i]; if (u <= 0) { n = i; break; } } }
    const N = K.notice[r]; S.tugs = n; S.st = 'notice'; S.heldT = 0; S.ev = 'notice';
    S.t = S.easy ? 1 : (N[0] + tpRnd() * (N[1] - N[0])) * (S.bait ? .55 : 1) * (S.rushed ? 1.5 : 1) * (1 + Math.min(2, S.coax) * .2);
  }
  /* one step of the hand line. hold = the button is down. Returns 'win', 'lose' (S.why: early | slow | shook | bored | jerk) or null.
     S.ev is set for one step when something happens: notice, tug, grab, peek, lift, notyet, tell, yank, wig, rest, and the
     reasons above when it only backs off to be coaxed again. */
  function lineStep(S, dt, hold) {
    const K = TP.line, r = S.r, ch = S.ch, press = hold && !S.was; S.was = hold; S.ev = null; S.t -= dt;
    const back = why => { S.coax++; if (!S.easy && --S.pat <= 0) { S.why = why; return 'lose'; } S.st = 'back'; S.t = 1.1; S.ev = why; S.v = 0; S.p = 0; S.jerkT = S.boreT = 0; return null; };
    if (S.st === 'lower' || S.st === 'back') { if (S.t <= 0) linePlan(S); return null; }
    if (S.st === 'notice' || S.st === 'gap' || S.st === 'tug') {
      S.heldT = hold ? S.heldT + dt : 0;
      if (press || S.heldT > .3) { S.heldT = 0; if (S.easy) S.ev = 'notyet'; else return back('early'); }
      if (S.t <= 0) {
        if (S.st === 'tug') { S.st = 'gap'; const u = tpRnd(); S.t = S.easy ? .9 : K.gap[0] + (K.gap[1] - K.gap[0]) * u * Math.sqrt(u); }
        else if (S.tugs > 0) { S.tugs--; S.st = 'tug'; S.t = K.dip; S.ev = 'tug'; }
        else { S.ev = 'grab'; S.v = S.lo + .08; S.heldT = 0; if (ch.beat) { S.st = 'tuck'; S.t = ch.beat * (.7 + tpRnd() * .8); } else { S.st = 'grab'; S.t = S.easy ? 1e9 : K.win[r] * ch.win; } }
      }
      return null;
    }
    if (S.st === 'tuck') {   // a hermit holds on from inside its shell for a beat: lifting now shakes it off
      if (hold && !S.easy) { S.heldT += dt; if (S.heldT > .2) return back('shook'); } else if (hold && S.easy) S.ev = 'notyet';
      if (S.t <= 0) { S.st = 'grab'; S.t = S.easy ? 1e9 : K.win[r] * ch.win; S.ev = 'peek'; }
      return null;
    }
    if (S.st === 'grab') { if (hold) { S.st = 'lift'; S.ph = 'rest'; S.phT = .7 + tpRnd() * .8; S.ev = 'lift'; } else if (S.t <= 0) return back('slow'); return null; }
    /* lifting */
    S.phT -= dt;
    if (S.phT <= 0) {
      if (S.ph === 'tell') { S.ph = 'yank'; S.phT = K.yankT[0] + tpRnd() * K.yankT[1]; S.ev = 'yank'; }
      else if (S.ph !== 'rest') { S.ph = 'rest'; S.phT = (K.rest[0] + tpRnd() * K.rest[1]) / Math.sqrt(ch.quick); S.ev = 'rest'; }
      else if (!S.easy && tpRnd() < Math.min(.9, K.yankP[r] * ch.yank)) { S.ph = 'tell'; S.phT = K.tell[r] * S.ease * (S.calm ? 1.1 : 1) * (1 - K.tellVar / 2 + tpRnd() * K.tellVar); S.ev = 'tell'; }
      else { S.ph = 'wig'; S.phT = .35 + tpRnd() * .4; S.ev = 'wig'; }
    }
    S.v = Math.min(1, Math.max(0, S.v + (hold ? (S.ph === 'yank' ? K.yank[r] : K.up * ch.quick) : -K.down * ch.quick) * dt));
    const over = S.v > S.hi, under = S.v < S.lo;
    S.jerkT = over ? S.jerkT + dt * (S.v >= 1 ? 3 : 1) : Math.max(0, S.jerkT - dt * .5);
    S.boreT = under && S.ph !== 'yank' && S.ph !== 'tell' ? S.boreT + dt : under ? S.boreT : Math.max(0, S.boreT - dt);
    S.p += dt / (K.len[r] * ch.len) * (over ? .5 : under ? 0 : 1);
    if (S.easy) { S.jerkT = S.boreT = 0; if (over) S.v = Math.min(S.v, S.hi + .06); }
    if (S.jerkT > K.jerk[r] * S.ease) { S.why = 'jerk'; return 'lose'; }
    if (S.boreT > K.bore[r]) return back('bored');
    return S.p >= 1 ? 'win' : null;
  }
  function handsNew(f, o) {
    o = o || {}; const K = TP.hands, r = tpR(f), ch = Object.assign({ gap: 1, stir: 1, tell: 1, len: 1, grace: 1, closes: 0, zone: 0 }, TP_HANDS[f.art.shape]);
    const S = { kind: 'hands', r, ch, ease: 1 + TP.mercy * Math.min(TP.mercyMax, o.mercy || 0), easy: !!o.easy, calm: !!o.calm, rushed: !!o.rushed, st: 'reach', t: .6, c: 0, T: K.fill[r] * ch.len, idleT: 0, roughT: 0, began: false, closes: ch.closes, lock: ch.closes && o.rushed ? 1.2 : 0, ph: 'calm', n: 0, ev: null, why: '' };
    if (ch.zone) { S.z0 = K.z0; S.z1 = Math.min(.985, K.z0 + K.uz[r] * (o.calm ? 1.1 : 1) * (S.easy ? 1.6 : 1) / S.T); }
    handsGap(S); return S;
  }
  /* how much calm holding until it next stirs (a new player's first three: once, near the middle) */
  function handsGap(S) { const g = TP.hands.gap[S.r]; S.phT = S.easy ? (S.n ? 1e9 : S.T * .45) : (g[0] + tpRnd() * (g[1] - g[0])) * S.ch.gap; }
  /* one step of gentle hands. hold = the button is down. Returns 'win', 'lose' (S.why: rough | idle | prick) or null.
     S.ev for one step: ready, tell, stir, settle, closed, open, ease, almost. */
  function handsStep(S, dt, hold) {
    const K = TP.hands, r = S.r, ch = S.ch; S.ev = null;
    if (S.st === 'reach') { S.t -= dt; if (S.t <= 0) { S.st = 'hold'; S.ev = 'ready'; } return null; }
    if (S.lock > 0) { if (!hold) { S.lock -= dt; if (S.lock <= 0) S.ev = 'open'; } return null; }   // closed up: take your hands off and it opens again
    if (S.ph === 'calm') {
      const top = S.z1 ? S.z0 - .14 : .9;
      if (hold) { S.began = true; S.c += dt / S.T; S.idleT = Math.max(0, S.idleT - dt * .5); S.phT -= dt;
        if (S.phT <= 0 && S.c < top) { S.ph = 'tell'; S.n++; S.phT = K.tell[r] * ch.tell * S.ease * (S.calm ? 1.1 : 1) * (S.easy ? 1.6 : 1 - K.tellVar / 2 + tpRnd() * K.tellVar); S.ev = 'tell'; } }
      else if (S.began) {
        if (S.z1 && S.c >= S.z0 && S.c <= S.z1) return 'win';   // a prickly one comes up when you let go inside the zone
        S.c = Math.max(0, S.c - dt / S.T * .6); S.idleT += dt; if (!S.easy && S.idleT > K.idle[r]) { S.why = 'idle'; return 'lose'; } }
      if (S.z1) { if (S.c > S.z1) { if (S.easy) { S.c = S.z0 - .16; S.ev = 'almost'; } else { S.why = 'prick'; return 'lose'; } } }
      else if (S.c >= 1) return 'win';
      return null;
    }
    S.phT -= dt;
    if (S.ph === 'tell') { if (hold) S.c = Math.min(.99, S.c + dt / S.T * .5); if (S.phT <= 0) { S.ph = 'stir'; S.phT = (K.stir[0] + tpRnd() * K.stir[1]) * ch.stir; S.roughT = 0; S.ev = 'stir'; } return null; }
    if (hold) { S.roughT += dt;
      if (S.roughT > K.grace[r] * ch.grace * S.ease * (S.calm ? 1.1 : 1)) {
        if (S.easy) { S.c = Math.max(0, S.c - dt / S.T); S.ev = 'ease'; }
        else if (S.closes > 0) { S.closes--; S.c *= .6; S.lock = 1.2; S.ph = 'calm'; S.idleT = 0; handsGap(S); S.ev = 'closed'; return null; }
        else { S.why = 'rough'; return 'lose'; } } }
    if (S.phT <= 0) { S.ph = 'calm'; S.idleT = 0; handsGap(S); S.ev = 'settle'; }
    return null;
  }
  /* ---- the robot: plays both games through the step functions above ----
     careless: slow hands, often jumps at a tug, sometimes sits through a warning. ordinary: reacts in about 350 ms.
     expert: about 240 ms and never fooled. NNFinds.tpBot({ n, skills, list }) -> rows of loss rate and seconds per catch. */
  const TP_SKILL = { careless: { rt: .52, sd: .16, fooled: .2, miss: .3, aim: .2 }, ordinary: { rt: .35, sd: .09, fooled: .05, miss: .04, aim: .09 }, expert: { rt: .24, sd: .04, fooled: .005, miss: 0, aim: .04 } };
  function tpPlay(f, sk, o) {
    const g = () => { let s = 0; for (let i = 0; i < 6; i++) s += tpRnd(); return (s - 3) * 1.414; }, rt = () => Math.max(.14, sk.rt + sk.sd * g());
    const line = tpKind(f) === 'line', S = line ? lineNew(f, o) : handsNew(f, o), dt = 1 / 60; let t = 0, hold = false, at = -1, to = false, res = null, off = 0, due = -1;
    const set = (v, d) => { at = t + d; to = v; };
    while (!res && t < 90) {
      t += dt; if (at >= 0 && t >= at) { hold = to; at = -1; }
      res = line ? lineStep(S, dt, hold) : handsStep(S, dt, hold); const ev = S.ev;
      if (line) {
        if (ev === 'tug' && tpRnd() < sk.fooled) set(true, rt());
        if (ev === 'grab') { if (!S.ch.beat || tpRnd() < sk.miss) set(true, rt()); }
        if (ev === 'peek' && !hold) set(true, rt());
        if (ev === 'early' || ev === 'slow' || ev === 'shook' || ev === 'bored') { hold = false; at = -1; }
        if (S.st === 'lift') {
          if (ev === 'tell' && tpRnd() >= sk.miss) { off = 1; set(false, rt()); }
          if (ev === 'yank' && off !== 1) { off = 1; set(false, rt()); }           // missed the warning: reacts to the yank itself
          if (ev === 'rest' && off) { off = 0; set(true, rt() * .6); }
          if (!off && at < 0) { const mid = (S.lo + S.hi) / 2 + sk.aim * .3 * Math.sin(t * 2.3); if (hold && S.v > mid + .03) set(false, .1); else if (!hold && S.v < mid - .03) set(true, .1); }
        } else if (S.st === 'back' && hold) hold = false;
      } else {
        if ((ev === 'ready' && !S.lock) || ev === 'open' || ev === 'settle' || ev === 'almost') set(true, rt() * (ev === 'ready' ? .5 : 1));
        if (ev === 'tell') { if (tpRnd() >= sk.miss) set(false, rt()); else off = 2; }
        if (ev === 'stir' && off === 2) { off = 0; set(false, rt()); }
        if (ev === 'closed' || (S.lock > 0 && hold)) { hold = false; at = -1; }
        if (S.z1 && S.ph === 'calm' && hold && due < 0 && S.c >= S.z0 - .06) due = t + (S.z0 + (S.z1 - S.z0) * .4 - S.c) * S.T + sk.aim * g();   // aims a little before the middle of the zone
        if (due >= 0 && t >= due) { due = -1; if (S.ph === 'calm') { hold = false; at = -1; } }
        if (S.st === 'hold' && S.ph === 'calm' && !S.lock && !hold && at < 0 && S.began) set(true, rt());
      }
    }
    return { res: res || 'lose', why: S.why || (res ? '' : 'time'), t };
  }
  function tpBot(o) {
    o = o || {}; const n = o.n || 300, out = {}, shapes = o.shapes || Object.keys(TP_LINE).concat(Object.keys(TP_HANDS).filter(k => !TP_LINE[k]));
    for (const sn of o.skills || ['careless', 'ordinary', 'expert']) for (const sh of shapes) for (const r of o.rar || [1, 2, 3, 4, 5]) {
      const f = { id: 'bot', rarity: r, art: { shape: sh } }; let lost = 0, secs = 0; const why = {};
      for (let i = 0; i < n; i++) { const q = tpPlay(f, TP_SKILL[sn], o.opt); secs += q.t; if (q.res !== 'win') { lost++; why[q.why] = (why[q.why] || 0) + 1; } }
      out[`${sn} ${tpKind(f)} ${sh} r${r}`] = { lost: +(lost / n).toFixed(3), secs: +(secs / n).toFixed(1), why };
    }
    return out;
  }
  /* TP-MODEL-END */

  /* ---------- the two little games, drawn and played (the rules are in the TP-MODEL block above) ----------
     Starting one takes the camera for a close side-on look at the pool (G.view, as the museum viewer does) and gives it
     back the moment it ends. game.js hides your character in a close view, so its body kneels in a stand-in of mine
     meanwhile and goes back afterwards. One small kit of meshes (arms, hands, line, morsel) is made once and reused.
     Nothing here runs unless a game is on. Hold = the action button, Space or E, or a finger on the lower right of the
     screen; walking off, Esc or "Leave it" ends it with the creature still there. */
  const TP_HINT = { line: ['Do nothing while it tugs. When the line goes tight, lift.', 'Lift slowly: hold and let go to keep the mark in the green.', 'Later ones yank. When the meter flashes, let go for a moment.'],
    hands: ['Hold to fill the bar. When the water ripples, let go for a moment.', 'Ease off whenever it stirs, then hold again.', 'Rarer creatures stir more often. Watch the ripples.'] };
  const TP_GONE = { jerk: 'Too fast! It let go and scuttled off to hide. Try again in a little while.', early: 'It has had enough of being jumped at and has gone to hide. Try again in a little while.', slow: 'It ate its fill and wandered off to hide. Try again in a little while.',
    shook: 'Shaken off once too often: it has gone to hide. Try again in a little while.', bored: 'It lost interest and crept away to hide. Try again in a little while.',
    rough: 'It slipped away to hide. Ease off sooner next time; it will be out again in a little while.', idle: 'It drifted out of your hands and hid. It will be out again in a little while.', prick: 'Ow! Prickly. You let go and it rolled away to hide. Try again in a little while.' };
  const TP_BACK = { early: 'Too soon! It backed off. Keep still and it will come again.', slow: 'It nibbled the morsel and wandered off. Here it comes again\u2026', shook: 'It was still tucked in and let go. Next time wait until it peeks out.', bored: 'Too slow: it let go. Here it comes again\u2026' };
  let tp = null, tpUI = null, kit = null, tpLost = 0, tpSaid = false;
  /* said once per device, as you first walk up to a creature after this update (not to a brand-new player: the first three catches carry their own hints) */
  function tpTell() { tpSaid = true; if (tpOn() && critsFound() >= 3 && X.once && !tp && !X.uiOpen()) X.once('tpool', 'Sea creatures are not simply picked up any more: the lively ones take a hand line, the still ones gentle hands.', 5200); } const tpIn = { key: false, ptr: null };
  const critsFound = () => { let n = 0; for (const id in save.finds || {}) if (X.FINDS[id] && X.FINDS[id].kind === 'creature') n += save.finds[id].n || 1; return n; };
  const tpOn = () => !X.welcomed || X.welcomed();
  const tpHeld = () => !!(G.holding || tpIn.key || tpIn.ptr != null);
  function tpDom() {
    if (tpUI) return tpUI; const el = document.createElement('div'); el.id = 'tpool';
    el.innerHTML = '<div class="rtitle"><span id="tpT"></span> <small id="tpS"></small></div><div class="bar"><div class="zone" id="tpZone"></div><div id="tpFill"></div><div class="mark" id="tpMark"></div></div><div class="dist" id="tpDw"><div id="tpDist"></div><span id="tpI0">🌊</span><span class="fishi">🤲</span></div><div class="tprow"><span id="tpTip"></span><button type="button" class="btn" id="tpLeave">Leave it</button></div>';
    const hold = document.createElement('div'); hold.id = 'tpHold'; document.body.append(hold, el);
    hold.addEventListener('pointerdown', e => { if (!tp) return; e.preventDefault(); tpIn.ptr = e.pointerId; try { hold.setPointerCapture(e.pointerId); } catch (_) {} });
    const up = e => { if (tpIn.ptr === e.pointerId) tpIn.ptr = null; }; hold.addEventListener('pointerup', up); hold.addEventListener('pointercancel', up);
    el.querySelector('#tpLeave').onclick = () => tpEnd('leave');
    return (tpUI = { el, hold, T: el.querySelector('#tpT'), S: el.querySelector('#tpS'), zone: el.querySelector('#tpZone'), fill: el.querySelector('#tpFill'), mark: el.querySelector('#tpMark'), dist: el.querySelector('#tpDist'), tip: el.querySelector('#tpTip'), cls: '', msg: '' });
  }
  function tpListen() {
    const WALK = { KeyW: 1, KeyA: 1, KeyS: 1, KeyD: 1, ArrowUp: 1, ArrowDown: 1, ArrowLeft: 1, ArrowRight: 1 };
    addEventListener('keydown', e => { if (!tp) return; if (e.code === 'Space' || e.code === 'KeyE') { tpIn.key = true; e.preventDefault(); } else if (WALK[e.code]) tpEnd('leave'); }, true);
    addEventListener('keyup', e => { if (e.code === 'Space' || e.code === 'KeyE') tpIn.key = false; }, true);
    /* a thumb that starts to push the walk stick (the left half of the picture) walks you away */
    addEventListener('pointerdown', e => { if (tp && e.pointerType !== 'mouse' && e.target && e.target.tagName === 'CANVAS' && e.clientX < innerWidth * .5) tp.joy = { id: e.pointerId, x: e.clientX, y: e.clientY }; }, true);
    addEventListener('pointermove', e => { const j = tp && tp.joy; if (j && j.id === e.pointerId && Math.hypot(e.clientX - j.x, e.clientY - j.y) > 22) tpEnd('leave'); }, true);
    addEventListener('blur', () => { tpIn.key = false; tpIn.ptr = null; });
  }
  function tpKit() {
    if (kit) return kit; const grp = new THREE.Group(), px = new THREE.Group(); px.rotation.order = 'YXZ';
    const ag = new THREE.CylinderGeometry(.085, .1, 1, 8); ag.translate(0, .5, 0); const lg = new THREE.CylinderGeometry(.016, .016, 1, 5); lg.translate(0, .5, 0);
    const skin = new THREE.MeshLambertMaterial({ color: '#f0c8a0' }), sleeve = new THREE.MeshLambertMaterial({ color: '#ffffff' }), hg = new THREE.SphereGeometry(.13, 10, 8);
    const arms = [0, 1].map(() => { const m = new THREE.Mesh(ag, sleeve); grp.add(m); return m; }), hands = [0, 1].map(() => { const m = new THREE.Mesh(hg, skin); m.scale.set(1, .8, 1.15); grp.add(m); return m; });
    const line = new THREE.InstancedMesh(lg, new THREE.MeshBasicMaterial({ color: '#3a2a1e' }), 8); line.frustumCulled = false; grp.add(line);
    const morsel = new THREE.Mesh(new THREE.SphereGeometry(.075, 8, 6), new THREE.MeshLambertMaterial({ color: '#f29a8e' })); grp.add(morsel);
    grp.visible = px.visible = false; X.island.add(grp, px);
    return (kit = { grp, px, arms, hands, line, morsel, skin, sleeve, a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), d: new THREE.Vector3(), h: [new THREE.Vector3(), new THREE.Vector3()], Q: new THREE.Quaternion(), UP: new THREE.Vector3(0, 1, 0), M: new THREE.Matrix4(), S: new THREE.Vector3() });
  }
  /* stretch a unit rod from a to b: returns the length, leaves the turn in kit.Q */
  function tpAim(a, b) { const K = kit, L = Math.max(.001, a.distanceTo(b)); K.d.copy(b).sub(a).divideScalar(L); K.Q.setFromUnitVectors(K.UP, K.d); return L; }
  function tpStart(o, isItem) {
    if (noRoom(o.f, 'stays where it is')) return;
    if (tp || G.fish || X.uiOpen() || !o || !o.s || G.area !== 'island') return;
    const f = o.f, line = tpKind(f) === 'line', n0 = critsFound(), easy = n0 < 3, rushed = !!(o.ranT && G.t - o.ranT < 8), calm = !rushed && !(o.rushT && G.t - o.rushT < 6) && !(o.runs > 0);
    const bait = line && save.bait > 0; if (bait) save.bait--;
    const opt = { easy, bait, calm, rushed, mercy: tpLost }, S = line ? lineNew(f, opt) : handsNew(f, opt), me = X.me, K = tpKit(), U = tpDom();
    const dx = G.px - o.x, dz = G.pz - o.z, dl = Math.hypot(dx, dz) || 1, a = Math.atan2(dx, dz), s1 = a + 1.57, s2 = a - 1.57, yaw = Math.abs(X.angTo(G.yaw, s1)) < Math.abs(X.angTo(G.yaw, s2)) ? s1 : s2, wy = o.y - .3, mk = Math.min(.25, dl * .25);
    G.ry = Math.atan2(-dx, -dz); G.runTog = false;
    tp = { o, isItem, f, S, me, body: me.userData.body, arms: me.userData.arms || [], wy, mx: o.x + dx / dl * mk, mz: o.z + dz / dl * mk, ux: dx / dl, uz: dz / dl, k: 0, app: 0, dipT: 0, ringT: 0, out: null, bait, joy: null, lab: 'Wait…',
      step: Math.max(-.6, Math.min(.5, dl - 1.3)), view: { yaw, pitch: .56, d: 8, dp: 10.5, tx: o.x + dx * .3, ty: wy + (innerHeight < 480 ? 3.4 : 2.3), tz: o.z + dz * .3, spin: 0 } };   // aimed above the pool so it sits below the meter, lower still on a short sideways screen
    G.view = tp.view; G.adjY = G.adjP = 0; tpIn.key = false; tpIn.ptr = null;
    tp.ro = o.s.renderOrder; tp.dt = o.s.material.depthTest; o.s.renderOrder = 6; o.s.material.depthTest = false;   // drawn over the water while it is being lifted out of it
    const pal = me.userData.pal || {}; try { if (pal.skin) K.skin.color.set(pal.skin); if (pal.shirt) K.sleeve.color.set(pal.shirt); } catch (e) {}
    if (tp.body) K.px.add(tp.body); for (const m of tp.arms) m.visible = false; K.px.visible = K.grp.visible = true; K.line.visible = K.morsel.visible = line;
    U.el.className = 'on ' + (line ? 'line' : 'hands') + (S.z1 ? ' zoned' : ''); U.cls = ''; document.body.classList.add('tpool');
    U.S.textContent = [bait ? '🪱 baited' : '', calm ? 'a calm approach' : ''].filter(Boolean).join(' · ');
    U.tip.textContent = easy ? TP_HINT[S.kind][Math.min(2, n0)] : (line ? TP_LINE : TP_HANDS)[f.art.shape] && (line ? TP_LINE : TP_HANDS)[f.art.shape].say || (line ? 'Wait for the grab, then lift slowly.' : 'Hold still. Ease off when it stirs.');
    if (S.z1) { U.zone.style.left = S.z0 * 100 + '%'; U.zone.style.width = (S.z1 - S.z0) * 100 + '%'; }
    tpSay(line ? 'Lowering the line\u2026' : 'Reaching in\u2026'); X.AU.sfx(line ? 'plop' : 'ui');
    tpDraw(0, false);
    { const s = SH(); if (s) s.hold(o.id, (ok, by) => { if (ok || !tp || tp.o !== o) return; const who = by || s.heldBy(o.id); tpEnd('leave'); X.toast(`${who || 'Someone else'} started on this one a moment before you. Let them have it, or wait and see.`, 3600); }); }   /* two starting at once: the host says who was first, the other is told kindly (the morsel comes back) */
  }
  function tpSay(msg) { const U = tpUI; if (U && U.msg !== msg) { U.msg = msg; U.T.textContent = msg; } }
  function tpRing(x, z, size) { try { X.surfaceRing(x, tp.wy + .08, z, size); } catch (e) {} }
  /* what the step just did: sounds, ripples, words */
  function tpEvent(ev) {
    const T = tp, S = T.S, o = T.o, B = document.body.classList;
    if (S.kind === 'line') {
      if (ev === 'notice') tpSay('Keep still. Let it come\u2026');
      else if (ev === 'tug') { T.dipT = .26; X.AU.sfx('nibble'); tpRing(T.mx, T.mz, .45); tpSay('A tug\u2026 not yet!'); }
      else if (ev === 'grab') { X.AU.sfx('bite'); X.buzz([60]); tpRing(T.mx, T.mz, 1.2); if (S.st === 'tuck') tpSay('It grabbed and tucked in. Wait\u2026'); else { B.add('tpgrab'); tpSay('It has grabbed! Lift!'); } }
      else if (ev === 'peek') { X.AU.sfx('pop'); B.add('tpgrab'); tpSay('It is peeking out. Lift!'); }
      else if (ev === 'lift') { B.remove('tpgrab'); tpSay('Lift slowly. Keep the mark in the green.'); }
      else if (ev === 'notyet') { X.toast('Not yet\u2026 wait for the grab!', 1600); }
      else if (ev === 'tell') { X.AU.sfx('zing'); tpSay('It is about to yank. Let go!'); }
      else if (ev === 'yank') { X.AU.sfx('nibble'); tpRing(T.mx, T.mz, .7); tpSay(tpHeld() ? 'It is yanking! Let go!' : 'Let it yank\u2026'); }
      else if (ev === 'rest') tpSay('Lift slowly. Keep the mark in the green.');
      else if (TP_BACK[ev]) { B.remove('tpgrab'); X.AU.sfx('pop'); tpRing(T.mx, T.mz, .6); tpSay(TP_BACK[ev]); }
    } else {
      if (ev === 'ready') tpSay(S.lock > 0 ? 'It has closed up. Wait for it to open\u2026' : 'Hold still to cup it in your hands.');
      else if (ev === 'tell') { X.AU.sfx('nibble'); T.ringT = 0; tpSay('It is stirring. Ease off!'); }
      else if (ev === 'stir') { T.ringT = 0; tpSay(tpHeld() ? 'Ease off! Let go!' : 'Let it settle\u2026'); }
      else if (ev === 'settle') { X.AU.sfx('ui'); tpSay(S.z1 ? 'Calm again. Hold, and let go in the green.' : 'Calm again. Hold.'); }
      else if (ev === 'closed') { X.AU.sfx('pop'); tpRing(o.x, o.z, .7); tpSay('It closed up! Hands off, and wait for it to open.'); }
      else if (ev === 'open') { X.AU.sfx('ui'); tpSay('It has opened again. Gently now\u2026'); }
      else if (ev === 'ease') tpSay('Ease off while it stirs\u2026');
      else if (ev === 'almost') { X.AU.sfx('pop'); tpSay('Nearly prickled! Let go inside the green.'); }
    }
  }
  function tpLabel() {
    const S = tp.S; if (tp.out) return '…';
    if (S.kind === 'line') return S.st === 'grab' ? 'Lift!' : S.st !== 'lift' ? 'Wait…' : S.ph === 'tell' || S.ph === 'yank' ? 'Let go!' : 'Lift';
    return S.st === 'reach' || S.lock > 0 ? 'Wait…' : S.ph !== 'calm' ? 'Ease off' : S.z1 && S.c >= S.z0 ? 'Let go!' : 'Hold';
  }
  function tpDraw(dt, hold) {
    const T = tp, S = T.S, o = T.o, K = kit, U = tpUI, t = G.t, line = S.kind === 'line', fx = Math.sin(G.ry), fz = Math.cos(G.ry), sx = fz, sz = -fx, out = T.out, won = out && out.res === 'win', lost = out && out.res !== 'win', wy = T.wy, ou = out ? Math.min(1, out.t / .5) : 0;
    T.k = Math.min(1, T.k + dt * 3); const k = T.k * (2 - T.k);
    K.px.position.set(G.px + fx * T.step * k, G.py - .3 * k, G.pz + fz * T.step * k); K.px.rotation.set(.42 * k, G.ry, 0); K.px.updateMatrixWorld(true);   // kneeling and leaning in (the stand-in only: where you stand does not change)
    let cx = o.x, cy = o.y, cz = o.z, rot = 0, sc = .78, al = 1; const h0 = K.h[0], h1 = K.h[1];
    if (line) {
      const hx = G.px + fx * (.78 + T.step), hz = G.pz + fz * (.78 + T.step), hy = G.py + .62 + (S.st === 'lift' || out ? S.p * .45 : 0) + (won ? ou * .25 : 0);
      h0.set(hx - sx * .07, hy + .09, hz - sz * .07); h1.set(hx + sx * .07, hy, hz + sz * .07);
      T.app += ((S.st === 'back' || S.st === 'lower' ? 0 : 1) - T.app) * Math.min(1, dt * (S.st === 'back' ? 3.5 : 1.5));
      let my = wy + .06 + Math.sin(t * 2.2) * .015, taut = 0; const held = S.st === 'grab' || S.st === 'tuck' || S.st === 'lift' || won;
      if (S.st === 'lower') my += (hy - .3 - my) * Math.max(0, S.t) / .7;
      if (T.dipT > 0) { T.dipT -= dt; my -= Math.sin(Math.PI * Math.max(0, 1 - T.dipT / .26)) * .09; }
      if (S.st === 'grab' || S.st === 'tuck') { my -= .07; taut = 1; }
      if (S.st === 'lift' || out) { my = wy + .06 + S.p * (hy - wy - .55) + (S.ph === 'yank' && !out ? -.07 : 0) + (won ? ou * .2 : 0); taut = lost ? 0 : 1; }
      K.morsel.position.set(T.mx, my, T.mz); K.morsel.visible = !lost && S.st !== 'back';
      if (held && !lost) { cx = T.mx; cz = T.mz; cy = my + .24 - .16 * Math.min(1, S.p * 4); rot = S.ph === 'yank' ? Math.sin(t * 40) * .3 : S.ph === 'tell' ? Math.sin(t * 30) * .2 : S.st === 'lift' ? Math.sin(t * 5) * .12 : 0; if (S.st === 'tuck') sc = .5; }
      else if (lost) { const q = 1 - ou; cx = o.x + (T.mx - o.x) * q * .5; cz = o.z + (T.mz - o.z) * q * .5; al = q; }
      else { const q = T.app * .8; cx = o.x + (T.mx - o.x) * q; cz = o.z + (T.mz - o.z) * q; cy = o.y + (T.dipT > 0 ? .08 : 0) + (S.st === 'notice' || S.st === 'gap' ? Math.abs(Math.sin(t * 6)) * .03 * T.app : 0); }
      /* the line: eight short pieces from the hands to the morsel, sagging while it is slack */
      const sag = (1 - taut) * .16 + (taut ? 0 : Math.sin(t * 3) * .02); K.a.copy(h1);
      for (let i = 0; i < 8; i++) { const u = (i + 1) / 8; K.b.set(h1.x + (T.mx - h1.x) * u, h1.y + (my - h1.y) * u - sag * 4 * u * (1 - u), h1.z + (T.mz - h1.z) * u); K.S.set(1, tpAim(K.a, K.b), 1); K.M.compose(K.a, K.Q, K.S); K.line.setMatrixAt(i, K.M); K.a.copy(K.b); }
      K.line.instanceMatrix.needsUpdate = true; K.line.visible = !lost;
      if (S.st === 'lift' && S.ph === 'yank' && (T.ringT -= dt) <= 0) { T.ringT = .3; tpRing(T.mx, T.mz, .5); }
    } else {
      const re = S.st === 'reach' ? 1 - Math.max(0, S.t) / .6 : 1, e = re * re * (3 - 2 * re), gap = .38 - .17 * Math.min(1, S.c) + (hold ? 0 : .08), up = won ? ou * .6 : 0, hy = wy + .22 + (hold ? 0 : .1) + up;
      for (let i = 0; i < 2; i++) { const s = i ? 1 : -1, h = K.h[i], rx = G.px + fx * (.7 + T.step) + sx * s * .22, rz = G.pz + fz * (.7 + T.step) + sz * s * .22, ry = G.py + .7; h.set(rx + (o.x + sx * s * gap - rx) * e, ry + (hy - ry) * e, rz + (o.z + sz * s * gap - rz) * e); }
      if (S.lock > 0) sc = .5;
      if (S.ph === 'stir' && !out) { cx += Math.sin(t * 23) * .05; cz += Math.cos(t * 19) * .05; rot = Math.sin(t * 17) * .16; if ((T.ringT -= dt) <= 0) { T.ringT = .24; tpRing(o.x, o.z, .75); } }
      else if (S.ph === 'tell' && !out) { rot = Math.sin(t * 15) * .1; if ((T.ringT -= dt) <= 0) { T.ringT = .3; tpRing(o.x, o.z, .42); } }
      if (won) cy += up; else if (lost) { cx -= T.ux * ou * .9; cz -= T.uz * ou * .9; al = 1 - ou; }
    }
    o.s.position.set(cx, cy, cz); o.s.scale.set(sc, sc, 1); o.s.material.rotation = rot; o.s.material.opacity = al;
    for (let i = 0; i < 2; i++) { K.a.set(i ? .37 : -.37, 1.2, .04); K.px.localToWorld(K.a); const m = K.arms[i]; m.position.copy(K.a); m.scale.set(1, tpAim(K.a, K.h[i]), 1); m.quaternion.copy(K.Q); K.hands[i].position.copy(K.h[i]); }
    /* the meter */
    let cls;
    if (line) { const lift = S.st === 'lift'; U.mark.style.left = (lift ? S.v : S.lo + .08) * 100 + '%'; U.zone.style.left = S.lo * 100 + '%'; U.zone.style.width = (S.hi - S.lo) * 100 + '%'; U.dist.style.width = Math.min(1, S.p) * 100 + '%'; U.mark.classList.toggle('hot', lift && S.v > S.hi);
      cls = lift ? (S.ph === 'tell' ? ' tell' : S.ph === 'yank' ? ' surge' : '') : S.st === 'grab' ? ' idle grab' : ' idle'; }
    else { U.fill.style.width = Math.min(1, S.c) * 100 + '%'; cls = S.st === 'reach' || S.lock > 0 ? ' idle' : S.ph === 'tell' ? ' tell' : S.ph === 'stir' ? ' surge' : ''; }
    if (cls !== U.cls) { U.cls = cls; U.el.className = 'on ' + (line ? 'line' : 'hands') + (S.z1 ? ' zoned' : '') + cls; }
  }
  function tpTick(dt) {
    const T = tp, o = T.o, S = T.S;
    if (!o.s || !(T.isItem ? items : crits).includes(o)) { tpEnd('cut', true); return; }   // the tide turned under us
    if (o.q || G.view !== T.view || G.area !== 'island' || G.fish || G.showing || G.fb || G.photo || G.deco || document.hidden || document.querySelector('.ov.on') || $('dialog').classList.contains('on') || $('catch').classList.contains('on')) { tpEnd('cut'); return; }
    if (T.out) { T.out.t += dt; tpDraw(dt, false); if (T.out.t >= .5) tpEnd(T.out.res); return; }
    const hold = tpHeld(), res = S.kind === 'line' ? lineStep(S, dt, hold) : handsStep(S, dt, hold);
    if (S.st === 'lift') T.used = true; if (S.ev) tpEvent(S.ev);
    if (res) { T.out = { res, t: 0 }; document.body.classList.remove('tpgrab'); if (res === 'win') { X.AU.sfx('splash'); tpSay('Got it!'); } else { X.AU.sfx(S.why === 'prick' ? 'pop' : 'escape'); tpRing(o.x, o.z, 1); tpSay(S.why === 'prick' ? 'Ow!' : 'It got away\u2026'); } }
    tpDraw(dt, hold);
  }
  /* how: win | lose | leave (walked off, Leave it) | cut (something else needs the screen). gone = the creature itself is no longer there */
  function tpEnd(how, gone) {
    const T = tp; if (!T) return; tp = null; tpIn.key = false; tpIn.ptr = null; const o = T.o, K = kit, U = tpUI, S = T.S;
    if (T.body && T.me) T.me.add(T.body); for (const m of T.arms) m.visible = true; K.px.visible = K.grp.visible = false;
    if (G.view === T.view) G.view = null; document.body.classList.remove('tpool', 'tpgrab'); U.el.className = ''; U.cls = '';
    if (how !== 'win') { const s = SH(); if (s) s.release(o.id); }   /* winning takes it (which ends the hold); anything else lets family try */
    if (!gone && o.s) { o.s.position.set(o.x, o.y, o.z); o.s.scale.set(.78, .78, 1); o.s.material.rotation = 0; o.s.material.opacity = how === 'lose' ? 0 : 1; o.s.renderOrder = T.ro; o.s.material.depthTest = T.dt; }
    if (how === 'win') { tpLost = 0; if (T.isItem) pickItem(o); else pickC(o); return; }
    if (how === 'lose') { tpLost++; o.hideT = G.t + TP.hide[S.r]; o.tuck = 0; X.toast(TP_GONE[S.why] || TP_GONE.bored, 4200); if (T.bait) X.writeSave(); return; }
    if (T.bait && !T.used) save.bait++; else if (T.bait) X.writeSave();   // the morsel comes back with the line unless it was already being lifted
  }
  /* a creature that got away keeps out of sight for a while, then creeps back */
  function tpFade(o, dt) { const m = o.s.material, a = o.hideT > G.t ? 0 : 1; m.opacity += (a - m.opacity) * Math.min(1, dt * 3); if (a && m.opacity > .97) { m.opacity = 1; o.hideT = 0; } }

  /* ---------- panels ---------- */
  function cell(f) { const j = save.finds[f.id]; return `<div class="cell ${j ? 'rar' + f.rarity : 'unk'}" data-fj="${f.id}">${!j && f.kind !== 'treasure' && around(f, G.clock) ? '<span class="now">✨</span>' : ''}${save.museumF.includes(f.id) ? '<span class="tick">🏛️</span>' : ''}${X.findTag(f.id, 64)}${j ? `${f.name}<span class="stars">${'★'.repeat(f.rarity)}</span>` : '???'}</div>`; }
  function journalHTML() {
    return `<p><b>${count()}/${LIST.length}</b> curiosities found · 🏛️ = donated · ✨ = new to you and around right now</p>` + Object.keys(INFO.kinds).map(k => `<div class="sec">${INFO.kinds[k]} · ${LIST.filter(f => f.kind === k && save.finds[f.id]).length}/${LIST.filter(f => f.kind === k).length}</div><div class="grid">${LIST.filter(f => f.kind === k).map(cell).join('')}</div>`).join('') +
      `<p class="small dim">What to do with them: sell to Barnaby, donate one of each to Odalie, give islanders the ones they ask for, and show the rest off at home (shells and treasures on pedestals, shelves or inside tanks; bugs in terrariums; sea creatures in tanks or the family aquarium). Beach finds wash up fresh every part of the day (more after rain). Some things turn up all over the island and some have a home of their own, a wood, a marsh, a hilltop or one stretch of shore, so somewhere new means new things to find; once you have found one, its page says where it lives. Sea creatures are not simply picked up: the lively ones (crabs, hermits, newts) take a hand line, where you wait for the grab and lift slowly, and the still ones (stars, anemones, snails, jellies) take gentle hands, where you hold still and ease off when they stir. One that gets away only hides for a little while. Tiptoe up to bugs${X.TOUCH ? ' by pushing the stick gently' : ' by holding Shift'}. Not every bug sits still: some crawl, climb, hop, skate or hide, and each entry says how to catch it. Barnaby sells crab pots${potSay()}. A few bottles wash ashore every day; the first you open is yours.</p>`;
  }
  function detail(id, rerender) {
    const f = X.FINDS[id], j = save.finds[id], seasons = f.seasons.length === 4 ? 'All year' : f.seasons.map(s => X.INFO.seasons[s]).join(', '), parts = f.parts === 'any' ? 'Any time' : f.parts.map(p => X.PART_NAME[p]).join(', ');
    $('pBody').innerHTML = `<button class="btn" data-back>← Back</button><div class="detail" style="margin-top:10px">${X.findTag(id, 140)}<div class="info"><b style="font-size:20px">${j ? f.name : '???'}</b><br><span class="tag2 r${f.rarity}">${X.RAR[f.rarity - 1]}</span><span class="tag2">${INFO.kinds[f.kind]}</span>
      ${j ? `<span class="tag2">${seasons}</span><span class="tag2">${parts}</span>${f.weather ? `<span class="tag2">${f.weather.join(', ')}</span>` : ''}<br>Found: <b>${j.n}</b> · First: <b>${new Date(j.first).toLocaleDateString()}</b> · Sells for 🐚 ${X.findPrice(id).toLocaleString()}<br>${save.museumF.includes(id) ? '🏛️ In the museum' : 'Not donated yet'}<p class="small">${f.fact}</p>` : ''}<p class="small">Look ${WHERE[f.where] || 'around the island'}.${j ? homeLine(f) : ''}${f.move && MOVE_SAY[f.move] ? ' ' + MOVE_SAY[f.move] : ''}${f.kind === 'creature' && TP_WHERE[f.where] ? (tpKind(f) === 'line' ? ' Caught with a hand line: wait for the grab, then lift slowly.' : ' Caught with gentle hands: hold still, and ease off when it stirs.') : ''}</p></div></div>`;
    X.paintPortraits($('pBody')); const c = $('pBody').querySelector('canvas'); if (c && !j) c.style.filter = 'brightness(0) opacity(.35)';
    $('pBody').querySelector('[data-back]').onclick = rerender;
  }
  const starPos = { x: 0, y: 0, z: 0 };
  const NNFinds = {
    /* the nearest fallen star still lying on the grass within 90 units (one shared object, or null): the sky view lets a bright shooting star come down there */
    starAt() { let best = null, bd = 90; for (const it of items) { if (!it.f || it.f.where !== 'star') continue; const d = Math.hypot(it.x - G.px, it.z - G.pz); if (d < bd) { bd = d; best = it; } } if (!best) return null; starPos.x = best.x; starPos.y = best.y; starPos.z = best.z; return starPos; },
    list: LIST, card, got, out,
    /* for the one shared world (world2p.js): the stock number the beaches were last re-stocked under, the middle of the cell a thing's id belongs to, and my bug as family are told of it */
    stock: () => { try { return G.clock ? stockOf(G.clock) : KEY; } catch (e) { return KEY; } }, bugState,
    cellXZ(id) { const idb = Math.floor(id / 64), cx = Math.floor(idb / 128) - 64, cz = idb % 128 - 64; if (cx === 127 && cz === 127) return Wd.CAVE ? [Wd.CAVE.x, Wd.CAVE.z] : null; return [(cx + .5) * CELL, (cz + .5) * CELL]; },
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
      X.on('ready', () => { const go = () => { if (!G.started) { setTimeout(go, 4000); return; } try { save = X.save; if (starGift()) X.writeSave(); } catch (e) { console.error(e); } }; setTimeout(go, 7000); });
      X.hooks.update.push((dt, c) => {
        save = X.save; tend(dt, c);
        for (const it of items) { it.s.position.y = it.y + Math.sin(G.t * 2 + it.t0) * .05; }
        for (const b of bottles) b.s.material.rotation = Math.sin(G.t * 1.6) * .15;
        const now = Date.now(); potMeshes.forEach((m, i) => { const p = save.pots[i]; if (!p) return; const rdy = now - p.t >= POT_MS; m.position.y = m.userData.y + Math.sin(G.t * 1.8 + i) * .05; m.rotation.z = Math.sin(G.t * 1.3 + i) * .12; m.userData.flag.visible = rdy; });
        updateBugs(dt, c);
        updateGuests(dt, c);
        for (let i = 0; i < gPotM.length; i++) { const m = gPotM[i]; m.position.y = m.userData.y + Math.sin(G.t * 1.8 + i * 1.7) * .05; m.rotation.z = Math.sin(G.t * 1.3 + i * 1.7) * .12; }
        updateC(dt, c);
        if (tp) tpTick(dt);
        const bp = $('bPot'); if (bp) { const free = Math.max(0, potsMine() - save.pots.length); bp.classList.toggle('on', G.area === 'island' && free > 0 && !G.fish && !!X.castTarget()); bp.innerHTML = `🧺<b>${free}</b>`; }
      });
      X.hooks.interact.push(() => {
        if (tp) return { label: tpLabel(), go() {} };
        if (G.area !== 'island' || G.fish) return null;
        let best = null, bd = REACH_B; for (const b of bugs) { if (b.state !== 'idle') continue; const d = Math.hypot(b.x - G.px, b.z - G.pz); if (b.hid ? b.mv !== 'hide' || d > NUDGE_R : b.off) continue; if (d < bd) { bd = d; best = b; } } if (best) return best.hid ? { label: 'Nudge', go: () => nudgeBug(best) } : { label: 'Net!', go: () => swing(best) };
        { const ga = guestAct(); if (ga) return ga; }
        { const ca = critAct(); if (ca) return ca; }
        for (const it of items) if (!it.q && Math.hypot(it.x - G.px, it.z - G.pz) < 1.7) return { label: 'Pick up', go: () => pickItem(it) };
        for (const b of bottles) if (!b.q && !b.pend && Math.hypot(b.x - G.px, b.z - G.pz) < 1.8) return { label: 'Open', go: () => openBottle(b) };
        for (let i = 0; i < save.maps.length; i++) if (Math.hypot(save.maps[i].x - G.px, save.maps[i].z - G.pz) < 1.7) return { label: 'Dig!', go: () => dig(i) };
        for (let i = 0; i < save.pots.length; i++) { const p = save.pots[i], dx = p.x - G.px, dz = p.z - G.pz, d = Math.hypot(dx, dz); if (d < 8.5 && Math.abs(X.angTo(G.ry, Math.atan2(dx, dz))) < .55) return { label: Date.now() - p.t >= POT_MS ? 'Pull pot' : 'Pot', go: () => pullPot(i) }; }
        return null;
      });
      X.tapHooks.push(tapBug); X.tapHooks.push(tapGuest);
      X.tapHooks.push(tapC); X.tapHooks.push(tapPot);
      try { if (window.NNShared && NNShared.ON && NNShared.def) shareBugs(NNShared); } catch (e) { console.error(e); }
      tpListen(); NNFinds.tp = { TP, LINE: TP_LINE, HANDS: TP_HANDS, kind: tpKind, bot: tpBot, play: tpPlay, start: tpStart, end: tpEnd, now: () => tp, found: critsFound, lost: v => (v == null ? tpLost : (tpLost = v)) };
      X.hooks.marks.push((m, big) => { for (const b of bugs) if (b.state === 'idle') m.push({ x: b.x, z: b.z, i: '🦋', s: .7 }); for (const p of save.maps) m.push({ x: p.x, z: p.z, i: '❌' }); for (const p of save.pots) m.push({ x: p.x, z: p.z, i: Date.now() - p.t >= POT_MS ? '🧺' : '⏳', s: .8 }); });
      X.on('net', (kind, p, d, name) => { if (kind === 'found' && d && typeof d.id === 'string' && Object.prototype.hasOwnProperty.call(X.FINDS, d.id) && p.area === G.area) (X.news || X.toast)(`${name} found a ${X.FINDS[d.id].name}!`); });
      const bp = $('bPot'); if (bp) bp.onclick = dropPot;
      addEventListener('keydown', e => { if (e.code === 'KeyP' && G.started && !X.uiOpen()) dropPot(); });
    }
  };
  window.NNFinds = NNFinds;
})();
