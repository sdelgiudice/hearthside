'use strict';
/* ============ Nibble Nook · game ============
   Ties everything together: renderer, shared clock & weather, player and camera, controls,
   fishing (shadows, cast, nibble, bite, reel), catch card, bag, journal, shop, museum, nook,
   villagers, tourney board, live family play, saving and hub events. */
(function(){
  const $ = id => document.getElementById(id);
  const FISH = window.NN_FISH || [], INFO = window.NN_FISHINFO || { waters: {}, seasons: ['Spring', 'Summer', 'Autumn', 'Winter'], rarities: [], parts: [] };
  const BYID = {}; for (const f of FISH) BYID[f.id] = f;
  const BIG_ID = 'the_big_one';   // only social.js puts this one in the water
  const FINDS = {}; for (const f of window.NN_FINDS || []) FINDS[f.id] = f;
  const Wd = window.NNWorld, A = window.NNActors, NET = window.NNNet;
  const AU = window.NNAudio || { unlock() {}, setScene() {}, sfx() {}, reel() {}, music() {}, sound() {}, state: () => ({ music: false, sound: false }) };
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
  const TOUCH = matchMedia('(pointer:coarse)').matches;
  document.body.classList.toggle('touch', TOUCH); document.body.classList.toggle('desk', !TOUCH);

  /* ================= constants ================= */
  const RODS = [
    { name: 'Willow Rod', price: 0, power: 1, zone: .0, blurb: 'A trusty starter rod.' },
    { name: 'Bamboo Rod', price: 900, power: 1.3, zone: .05, blurb: 'Light and springy. Hooks bigger river and pier fish.' },
    { name: 'Reef Rod', price: 3500, power: 1.6, zone: .1, blurb: 'Strong line for deep water and heavy fighters.' },
    { name: 'Moonwood Rod', price: 9000, power: 2, zone: .15, blurb: 'Said to be carved from driftwood that glows at night. For legends.' }
  ];
  const HIGH = .76;   // the camera sits high above and looks down on the island, like a little diorama
  const BAIT_PRICE = 30, SPELL_PRICE = 250, BAG_MAX = 20;
  const DAY_MS = 340 * 60 * 1000;                     // one in-game day = 5 h 40 min real time: not a neat slice of 24 h, so day parts and seasons drift through everyone's habits (was 6 h)
  const PARTS = ['morning', 'day', 'evening', 'night'], PART_NAME = { morning: 'Morning', day: 'Midday', evening: 'Evening', night: 'Night' };
  const WX_ICON = { sunny: '☀️', cloudy: '☁️', rain: '🌧️', storm: '⛈️', fog: '🌫️', snow: '❄️' };
  const RAR = ['Common', 'Uncommon', 'Rare', 'Very rare', 'Legendary'];
  const VILLAGERS = [
    { id: 'pip', name: 'Pip', kind: 'frog', home: [-4, -4], hello: 'Ribbit! Oh, hi! Have you been fishing today?' },
    { id: 'marigold', name: 'Marigold', kind: 'duck', home: [16, 14], hello: 'Why hello, dear! Lovely day for the water, isn\u2019t it?' },
    { id: 'tuck', name: 'Tuck', kind: 'turtle', home: [-20, 16], hello: 'Mm... hello there. No rush. Never any rush.' }
  ];
  const chat = (id, base) => window.NNChatter ? NNChatter.line(id, base) : base;   // islander small talk (chatter.js)
  const SAYS = ['👋', '😊', '❤️', '🎣', 'Nice catch!', 'Over here!', 'Come see!', 'What a day!', 'Good night!', 'Hehe'];

  /* ================= renderer & camera ================= */
  const cv = $('cv');
  const R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
  R.outputColorSpace = THREE.SRGBColorSpace; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
  let quality = localStorage.getItem('nibblenook-quality') || (TOUCH ? 'low' : 'high');
  const cam = new THREE.PerspectiveCamera(50, 1, .1, 900);
  function resize() {
    const pr = Math.min(devicePixelRatio || 1, quality === 'high' ? 2 : 1.5);
    R.setPixelRatio(pr); R.setSize(innerWidth, innerHeight, false);
    cam.aspect = innerWidth / innerHeight; cam.fov = innerHeight > innerWidth ? 50 : 36; cam.updateProjectionMatrix();
    document.body.classList.toggle('port', innerHeight > innerWidth);
  }
  addEventListener('resize', resize); resize();
  const island = Wd.build(R);
  /* Close-ups sit low, so grass tufts, lantern posts and other small props can stand right in front of the lens:
     let them dissolve like trees and roofs do (must happen before the first frame compiles their shaders). */
  { const bx = new THREE.Box3(), sz = new THREE.Vector3(), plain = THREE.Material.prototype.onBeforeCompile; island.updateMatrixWorld(true);
    island.traverse(o => { const m = o.material; if (!o.isMesh || !m || !m.isMeshLambertMaterial || m.transparent || m.onBeforeCompile !== plain) return;
      if (o.isInstancedMesh ? m.map === Wd.TX.tuft : (bx.setFromObject(o).getSize(sz), sz.y > .5 && sz.y < 7 && sz.x < 4 && sz.z < 4)) Wd.fadeable(m); }); }
  function applyQuality() { R.shadowMap.enabled = quality === 'high' || !TOUCH; const s = quality === 'high' ? 2048 : 1024; const sh = island.children.find(o => o.isDirectionalLight && o.castShadow);
    if (sh && sh.shadow.mapSize.x !== s) { sh.shadow.mapSize.set(s, s); if (sh.shadow.map) { sh.shadow.map.dispose(); sh.shadow.map = null; } } resize(); }
  applyQuality();

  /* ================= save ================= */
  const LOCAL_KEY = 'nibblenook-save';
  function fresh() { return { v: 1, shells: 200, rods: [0], rod: 0, bait: 3, bag: [], journal: {}, museum: [], nook: null, decor: {}, finds: {}, pack: {}, museumF: [], pots: [], potN: 0, maps: [], picked: { k: 0, ids: [] }, bottleDay: -1, look: null, wear: [], cabin: { wall: 0, roof: 0, door: 0, garden: 0 }, famGiven: [], setGot: [], famClaim: 0, derby: {}, gifts: {}, stats: { caught: 0, playSec: 0 }, requests: {}, tourney: {}, clockOffset: 0, seenIntro: false, updated: 0 }; }
  let save = fresh();
  function normalize(s) {
    const d = fresh(); if (!s || typeof s !== 'object') return d;
    for (const k in d) if (s[k] === undefined) s[k] = d[k];
    s.bag = (s.bag || []).filter(b => b && BYID[b.f]); s.museum = (s.museum || []).filter(id => BYID[id]);
    if (window.NNNook) NNNook.migrate(s); for (const k of ['museumF', 'pots', 'maps', 'wear', 'famGiven', 'setGot']) if (!Array.isArray(s[k])) s[k] = [];
    s.museumF = s.museumF.filter(id => FINDS[id]); for (const k of Object.keys(s.pack)) if (!FINDS[k] || s.pack[k] <= 0) delete s.pack[k];
    s.stats = Object.assign({ caught: 0, playSec: 0 }, s.stats); if (!s.rods.includes(0)) s.rods.unshift(0);
    return s;
  }
  window.NN_MERGE = function (a, b) {   // used by online.js: combine this device's save with the cloud's
    if (!a) return b; if (!b) return a; a = normalize(a); b = normalize(b);
    const main = (b.stats.playSec || 0) > (a.stats.playSec || 0) ? b : a, other = main === a ? b : a;
    const out = JSON.parse(JSON.stringify(main));
    out.museum = [...new Set([...a.museum, ...b.museum])];
    for (const [id, j] of Object.entries(other.journal)) { const m = out.journal[id]; out.journal[id] = m ? { n: Math.max(m.n, j.n), best: Math.max(m.best, j.best), small: Math.min(m.small || m.best, j.small || j.best), last: Math.max(m.last || 0, j.last || 0), first: Math.min(m.first || Infinity, j.first || Infinity) } : j; }
    out.stats.caught = Math.max(a.stats.caught, b.stats.caught); out.rods = [...new Set([...a.rods, ...b.rods])].sort();
    for (const k of ['museumF', 'famGiven', 'wear', 'setGot', 'lures', 'charms']) out[k] = [...new Set([...(a[k] || []), ...(b[k] || [])])];
    for (const [id, j] of Object.entries(other.finds)) { const m = out.finds[id]; out.finds[id] = m ? { n: Math.max(m.n, j.n), first: Math.min(m.first, j.first) } : j; }
    for (const [id, n] of Object.entries(other.decor)) out.decor[id] = Math.max(out.decor[id] || 0, n);
    for (const [id, j] of Object.entries(out.journal)) { const o = other.journal[id]; if (o && o.gold) j.gold = Math.max(j.gold || 0, o.gold); }
    out.stars = Math.max(a.stars || 0, b.stars || 0); out.bigHelps = Math.max(a.bigHelps || 0, b.bigHelps || 0); out.bigWeek = Math.max(a.bigWeek || 0, b.bigWeek || 0) || undefined; out.friend = Object.assign({}, a.friend || {}); for (const [k, v] of Object.entries(b.friend || {})) out.friend[k] = Math.max(out.friend[k] || 0, v);
    out.story = Object.assign({}, a.story || {}); for (const [k, v] of Object.entries(b.story || {})) out.story[k] = Math.max(out.story[k] || 0, v);
    { const qa = a.quest, qb = b.quest; out.quest = !qa ? qb : !qb ? qa : qa.w !== qb.w ? (qa.w > qb.w ? qa : qb) : { w: qa.w, n: Math.max(qa.n || 0, qb.n || 0), claimed: !!(qa.claimed || qb.claimed) }; if (!out.quest) delete out.quest; }
    out.seaTrips = Math.max(a.seaTrips || 0, b.seaTrips || 0) || undefined; out.seaTold = a.seaTold || b.seaTold || undefined;   /* voyage.js: trips out to the Open Sea, and whether an islander has suggested one */
    out.famClaim = Math.max(a.famClaim || 0, b.famClaim || 0); if (a.kit || b.kit) out.kit = Object.assign({}, a.kit || {}, b.kit || {});   /* ways.js: kits owned, a union */
    out.charmGot = (a.charmGot || 0) | (b.charmGot || 0); out.potN = Math.max(a.potN || 0, b.potN || 0);
    if ((a.seenIntro && a.intro == null) || (b.seenIntro && b.intro == null)) { delete out.intro; delete out.introV; out.seenIntro = true; }   // the welcome: furthest step wins; a save from before it existed never gets it
    else if (a.intro != null || b.intro != null) { out.intro = Math.max(a.intro || 0, b.intro || 0); out.introV = (a.introV || 0) | (b.introV || 0); out.seenIntro = true; }
    for (const k of ['awayWon', 'perfects', 'signs', 'sunk']) { const v = Math.max(a[k] || 0, b[k] || 0); if (v) out[k] = v; }   /* angling.js counters */
    if (window.NNProgress && NNProgress.merge) NNProgress.merge(out, a, b);
    if (window.NNSnorkel && NNSnorkel.merge) NNSnorkel.merge(out, a, b);
    if (window.NNKin && NNKin.merge) NNKin.merge(out, a, b);
    return out;
  };
  let saveTimer = null, saveLoaded = false;   // nothing is written until the player's save has been read, so a half-started game can never replace it with an empty one
  function writeSave(now) {
    if (!saveLoaded) return; save.updated = Date.now();
    const doit = () => { saveTimer = null; if (window.ONLINE) ONLINE.save(save); else try { localStorage.setItem(LOCAL_KEY, JSON.stringify(save)); } catch (e) { if (window.NNSafe) NNSafe.storageFail(false); } };
    if (now) { clearTimeout(saveTimer); doit(); } else if (!saveTimer) saveTimer = setTimeout(doit, 600);
  }
  window.writeSave = () => writeSave(true);
  addEventListener('visibilitychange', () => { if (document.hidden) writeSave(true); });
  addEventListener('pagehide', () => writeSave(true));

  /* ================= shared clock & weather ================= */
  function hash32(n) { n = (n ^ 61) ^ (n >>> 16); n = Math.imul(n, 9); n ^= n >>> 4; n = Math.imul(n, 0x27d4eb2d); n ^= n >>> 15; return (n >>> 0) / 4294967296; }
  const WX_TABLE = [
    { sunny: .45, cloudy: .25, rain: .22, fog: .08 },
    { sunny: .55, cloudy: .15, rain: .12, storm: .13, fog: .05 },
    { sunny: .35, cloudy: .3, rain: .18, storm: .07, fog: .1 },
    { sunny: .3, cloudy: .25, snow: .35, fog: .1 }
  ];
  function pick(table, r) { let acc = 0; for (const [k, w] of Object.entries(table)) { acc += w; if (r < acc) return k; } return Object.keys(table)[0]; }
  function partOf(h) { return h >= 5 && h < 10 ? 'morning' : h >= 10 && h < 17 ? 'day' : h >= 17 && h < 21 ? 'evening' : 'night'; }
  let offsetLive = 0; // personal time-skip offset currently applied (eases to 0 with company)
  function clock() {
    if (G.test) return Object.assign({ ms: Date.now(), day: 1, dayOfSeason: 1, part: partOf(G.test.hour) }, G.test);   // debug only
    const ms = Date.now() + offsetLive, day = Math.floor(ms / DAY_MS), hour = (ms % DAY_MS) / DAY_MS * 24;
    const season = Math.floor(day / 7) % 4, part = partOf(hour), pi = PARTS.indexOf(part);
    const base = pick(WX_TABLE[season], hash32(day * 7 + 3));
    const weather = hash32(day * 13 + pi * 101) < .35 ? pick(WX_TABLE[season], hash32(day * 31 + pi)) : base;
    return { ms, day, hour, season, part, weather, dayOfSeason: day % 7 + 1 };
  }
  function clockText(c) {
    let h = Math.floor(c.hour), m = Math.floor((c.hour - h) * 60 / 10) * 10; const ap = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12;
    return `${INFO.seasons[c.season]} · Day ${c.dayOfSeason} · ${h}:${String(m).padStart(2, '0')} ${ap} ${c.weather === 'sunny' && c.part === 'night' ? '🌙' : WX_ICON[c.weather] || ''}`;
  }
  function msToNextPart(c) {
    const bounds = [5, 10, 17, 21, 29]; const h = c.hour < 5 ? c.hour + 24 : c.hour; const nb = bounds.find(b => b > h);
    return (nb - h) / 24 * DAY_MS + 60000;
  }

  /* ================= state ================= */
  const G = {
    me: { id: 'local-' + Math.random().toString(36).slice(2, 8), name: 'You' },
    area: 'island', interior: null, scene: island,
    px: 0, pz: 9, py: 1, ry: Math.PI, speed: 0, yaw: 0, pitch: HIGH, camD: +localStorage.getItem('nibblenook-zoom2') || 24, aim: null, showing: false, side: 1, adjY: 0, adjP: 0,
    fish: null, shadows: [], baitT: 0, holding: false, deco: false, looking: false, netOut: false, ev: {}, ui: null, t: 0, clock: null, started: false, visiting: null
  };
  const keys = {};
  /* the door the add-on modules (finds, nook, style, town) come in through */
  const X = window.NNX = { G, hooks: { update: [], interact: [], marks: [] }, tapHooks: [], boardTabs: [], shopTabs: [], menuTabs: [], cur: {}, subs: {}, on(k, f) { (this.subs[k] = this.subs[k] || []).push(f); }, emit(k, ...a) { for (const f of this.subs[k] || []) try { f(...a); } catch (e) { console.error(e); } }, panelTab() { return this.cur.tab; },
    /* Add-on modifiers: X.addMod('tension', (v, ctx) => v * .9). Kinds are listed in BUILD_API.md ("Fishing hooks"). */
    mods: {}, need: {}, addMod(k, f) { (this.mods[k] = this.mods[k] || []).push(f); }, mod(k, v, a) { for (const f of this.mods[k] || []) try { const r = f(v, a); if (r !== undefined) v = r; } catch (e) { console.error(e); } return v; } };
  let me = null; // my avatar
  const netInfo = {};
  let museumRoom = null, nookRoom = null;
  const npcs = [];

  /* ================= toasts & hints ================= */
  /* Your own messages queue up (each gets at least a moment on screen) instead of overwriting each other. What other
     players are up to goes to news(): a smaller, quieter line under the HUD that panels cover, and that the
     "Quiet island" setting turns off. */
  let toastT = null, toastAt = 0, toastCur = null; const toastQ = [];
  function toastShow() { const q = toastQ.shift(), t = $('toast'); if (!q) { t.classList.remove('on'); toastCur = null; return; } toastCur = q[0]; toastAt = performance.now(); t.textContent = q[0]; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(toastShow, toastQ.length ? Math.min(q[1], 1600) : q[1]); }
  function toast(msg, ms = 2200) {
    if (msg === toastCur && !toastQ.length) { clearTimeout(toastT); toastT = setTimeout(toastShow, ms); return; } if (toastQ.some(q => q[0] === msg)) return;
    if (toastQ.length >= 3) toastQ.shift(); toastQ.push([msg, ms]); if (toastCur === null) return toastShow();
    clearTimeout(toastT); toastT = setTimeout(toastShow, Math.max(0, 1300 - (performance.now() - toastAt)));
  }
  let newsT = null; if (localStorage.getItem('nibblenook-quiet') === 'on') document.body.classList.add('quiet');
  function news(msg, ms = 3800) { const t = $('news'); if (!t || document.body.classList.contains('quiet')) return; t.textContent = msg; t.classList.add('on'); clearTimeout(newsT); newsT = setTimeout(() => t.classList.remove('on'), ms); }
  const buzz = p => { try { const ua = navigator.userActivation; if (navigator.vibrate && (!ua || ua.hasBeenActive)) navigator.vibrate(p); } catch (e) {} };   // no vibrate on iPhones; browsers refuse (and grumble) before the first tap

  /* ================= people: avatars, residents ================= */
  function spawnMe() {
    if (!save.look) { const q = A.paletteFor(G.me.id); save.look = { skin: q.skin, hair: q.hair, hs: q.hs, shirt: q.shirt, overalls: q.overalls, hat: q.hat, hatK: 'sun', body: 'overalls', acc: 'creel' }; }
    me = A.avatar(A.paletteFor(G.me.id, save.look)); A.setRodLook(me, save.rod); island.add(me);
    const sp = Wd.SPOTS.spawn; G.px = sp.x; G.pz = sp.z; let hs = 0; for (const ch of String(G.me.id)) hs = (Math.imul(hs, 31) + ch.charCodeAt(0)) | 0;   // everyone lands on their own spot of a small ring, not inside each other
    for (let i = 0; i < 12; i++) { const a = hash32(hs + i * 7) * 6.283, r = 1.4 + hash32(hs + i * 7 + 3) * 1.8, x = sp.x + Math.sin(a) * r, z = sp.z + Math.cos(a) * r; if (!Wd.waterAt(x, z) && !Wd.blocked(x, z, Wd.walkH(sp.x, sp.z)) && Math.abs(Wd.walkH(x, z) - Wd.walkH(sp.x, sp.z)) < .5) { G.px = x; G.pz = z; break; } }
    G.py = Wd.walkH(G.px, G.pz);
  }
  const tags = [];   // floating names, hidden during close-ups
  function addNPC(kind, name, x, z, ry, scene) {
    const g = A.npc(kind); g.position.set(x, scene === island ? Wd.walkH(x, z) : 0, z); g.rotation.y = ry || 0; scene.add(g);
    const tag = A.label(name, { h: .36 }); tag.position.y = kind === 'heron' ? 3.1 : kind === 'otter' ? 2.45 : 1.75; g.add(tag); tags.push(tag);
    const n = { g, kind, name, x, z, scene, tx: x, tz: z, wait: 2 + Math.random() * 4 }; npcs.push(n); return n;
  }
  let barnaby, odalie, odalieIn;
  function spawnNPCs() {
    const s = Wd.SPOTS.shop; barnaby = addNPC('otter', 'Barnaby', s.x + 2.5, s.z + 3.3, 0, island); barnaby.fixed = true; barnaby.post = { x: s.x + 2.5, z: s.z + 3.3 };
    const m = Wd.SPOTS.museum; odalie = addNPC('heron', 'Odalie', m.x + 3.2, m.z + 6.4, -.4, island); odalie.fixed = true;
    for (const v of VILLAGERS) { const n = addNPC(v.kind, v.name, v.home[0], v.home[1], 0, island); n.v = v; n.home = v.home; }
  }
  function updateNPCs(dt) {
    for (const n of npcs) {
      if (n.scene !== G.scene) continue;
      let moving = false;
      if (n.away && !(G.ui && G.ui.npc === n)) { const p = n.g.position, dx = n.post.x - p.x, dz = n.post.z - p.z, d = Math.hypot(dx, dz);
        if (d < .15) n.away = false; else { const st = Math.min(d, 2.2 * dt); p.x += dx / d * st; p.z += dz / d * st; p.y = Wd.walkH(p.x, p.z); n.g.rotation.y = Math.atan2(dx, dz); moving = true; } A.animateNPC(n.g, G.t, moving); continue; }
      if (!n.fixed && n.home) {
        if (G.ui && G.ui.npc === n) { n.g.rotation.y = Math.atan2(G.px - n.g.position.x, G.pz - n.g.position.z); }
        else {
          const dx = n.tx - n.g.position.x, dz = n.tz - n.g.position.z, d = Math.hypot(dx, dz);
          if (d > .3) { const sp = (n.kind === 'turtle' ? .6 : 1.3) * dt; const nx = n.g.position.x + dx / d * sp, nz = n.g.position.z + dz / d * sp;
            if (!Wd.blocked(nx, nz, n.g.position.y)) { n.g.position.x = nx; n.g.position.z = nz; n.g.position.y = Wd.walkH(nx, nz); moving = true; n.g.rotation.y = Math.atan2(dx, dz); } else { n.tx = n.g.position.x; n.tz = n.g.position.z; } }
          else if ((n.wait -= dt) < 0) { n.wait = 3 + Math.random() * 6; const a = Math.random() * 6.28, r = Math.random() * 7; n.tx = n.home[0] + Math.cos(a) * r; n.tz = n.home[1] + Math.sin(a) * r; }
        }
      } else if (n.fixed && Math.hypot(G.px - n.g.position.x, G.pz - n.g.position.z) < 6) {
        const want = Math.atan2(G.px - n.g.position.x, G.pz - n.g.position.z); n.g.rotation.y += angTo(n.g.rotation.y, want) * Math.min(1, dt * 3);
      }
      A.animateNPC(n.g, G.t, moving);
    }
  }

  /* ================= controls ================= */
  const joy = { id: null, x: 0, y: 0, dx: 0, dy: 0 }, camDrag = { id: null, x: 0, y: 0 }, pinch = { id: null }, taps = {};
  function uiOpen() { return G.showing || G.deco || !!G.view || !!G.photo || !!G.fb || !!document.querySelector('.ov.on') || $('dialog').classList.contains('on'); }
  cv.addEventListener('pointerdown', e => {
    AU.unlock(); if (!G.started) return;
    if (G.deco) { NNNook.pointer('down', e); try { cv.setPointerCapture(e.pointerId); } catch (_) {} return; }
    taps[e.pointerId] = { x: e.clientX, y: e.clientY, t: performance.now() };
    if (TOUCH && e.clientX < innerWidth * .5 && joy.id === null && e.pointerType !== 'mouse') {
      joy.id = e.pointerId; joy.x = e.clientX; joy.y = e.clientY; joy.dx = joy.dy = 0; if (document.body.classList.contains('joyghost')) { document.body.classList.remove('joyghost'); try { localStorage.setItem('nibblenook-joyed', '1'); } catch (_) {} }
      const j = $('joy'); j.style.left = e.clientX + 'px'; j.style.top = e.clientY + 'px'; j.classList.add('on'); $('knob').style.transform = '';
    } else if (camDrag.id === null) { camDrag.id = e.pointerId; camDrag.x = e.clientX; camDrag.y = e.clientY; }
    else if (pinch.id === null && e.pointerType !== 'mouse') { pinch.id = e.pointerId; pinch.x = e.clientX; pinch.y = e.clientY; pinch.d0 = Math.hypot(pinch.x - camDrag.x, pinch.y - camDrag.y) || 1; pinch.z0 = G.camD; }   // second finger: pinch to zoom
    try { cv.setPointerCapture(e.pointerId); } catch (_) {}
  });
  cv.addEventListener('pointermove', e => {
    if (G.deco) { NNNook.pointer('move', e); return; }
    if (e.pointerId === joy.id) { let dx = e.clientX - joy.x, dy = e.clientY - joy.y; const d = Math.hypot(dx, dy), m = 56;
      if (d > m) { joy.x += dx * (1 - m / d); joy.y += dy * (1 - m / d); dx *= m / d; dy *= m / d; const j = $('joy'); j.style.left = joy.x + 'px'; j.style.top = joy.y + 'px'; }   // the stick follows your thumb, so you never run out of room
      const k = d < 9 ? 0 : Math.min(1, (Math.min(d, m) - 9) / (m * .62 - 9)) / (Math.min(d, m) || 1); joy.dx = dx * k; joy.dy = dy * k; $('knob').style.transform = `translate(${dx}px,${dy}px)`; }
    else if (e.pointerId === pinch.id || (pinch.id !== null && e.pointerId === camDrag.id)) { if (e.pointerId === pinch.id) { pinch.x = e.clientX; pinch.y = e.clientY; } else { camDrag.x = e.clientX; camDrag.y = e.clientY; }
      setZoom(pinch.z0 * pinch.d0 / (Math.hypot(pinch.x - camDrag.x, pinch.y - camDrag.y) || 1)); }
    else if (e.pointerId === camDrag.id) { if (e.pointerType === 'mouse' && e.buttons === 0) { camDrag.id = null; return; }
      const dy = (e.clientX - camDrag.x) * .008, dp = (e.clientY - camDrag.y) * .004; if (cineMode()) { G.adjY -= dy; G.adjP += dp; } else { G.yaw -= dy; G.pitch = clamp(G.pitch + dp, .45, 1.2); } camDrag.x = e.clientX; camDrag.y = e.clientY; }
  });
  function endPtr(e) { if (G.deco) NNNook.pointer('up', e); if (e.pointerId === joy.id) { joy.id = null; joy.dx = joy.dy = 0; $('joy').classList.remove('on'); } if (e.pointerId === camDrag.id) { camDrag.id = null; pinch.id = null; } if (e.pointerId === pinch.id) pinch.id = null;
    const tp = taps[e.pointerId]; delete taps[e.pointerId]; if (tp && e.type === 'pointerup' && performance.now() - tp.t < 320 && Math.hypot(e.clientX - tp.x, e.clientY - tp.y) < 12) { if (G.view) X.emit('viewtap', e.clientX, e.clientY); else if (G.interior && !uiOpen()) X.emit('roomtap', e.clientX, e.clientY); else if (uiOpen() || !X.tapHooks.some(h => h(e.clientX, e.clientY))) tapCast(e.clientX, e.clientY); } }
  addEventListener('pointerup', endPtr); addEventListener('pointercancel', endPtr);
  const setZoom = d => { G.camD = clamp(d, 11, 38); localStorage.setItem('nibblenook-zoom2', G.camD.toFixed(1)); };
  cv.addEventListener('wheel', e => setZoom(G.camD + e.deltaY * .01), { passive: true });
  addEventListener('keydown', e => {
    if (e.repeat && (e.code === 'Space' || e.code === 'KeyE')) return;
    keys[e.code] = true; AU.unlock();
    if (!G.started) { if (e.code === 'Space' || e.code === 'Enter') $('bStart').click(); return; }
    if (G.deco) { NNNook.key(e.code); return; }
    if (e.code === 'Enter' && !uiOpen() && !G.fish && !e.repeat && NET && NET.count() && NET.openChat()) { e.preventDefault(); return; }   // type to family who are here
    if (e.code === 'KeyM' && !uiOpen()) { toggleMap(); return; }
    if (e.code === 'Escape') { if (document.body.classList.contains('mapbig')) toggleMap(false); else if (uiOpen()) closeAll(); else openMenu(); }
    if (uiOpen()) { if (e.code === 'Space' && $('dialog').classList.contains('on')) { const b = $('dBtns').querySelector('.p') || $('dBtns').querySelector('button'); if (b) b.click(); } if (e.code === 'Space' && $('catch').classList.contains('on')) { const b = $('cBtns').querySelector('.p'); if (b) b.click(); } return; }
    if (e.code === 'Space') { G.holding = true; action(true); e.preventDefault(); }
    if (e.code === 'KeyE') interact();
    if (e.code === 'KeyB') useBait();
  });
  addEventListener('keyup', e => { keys[e.code] = false; if (e.code === 'Space') { G.holding = false; releaseAim(); } });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; G.holding = false; G.aim = null; });
  const bAct = $('bAct');
  bAct.addEventListener('pointerdown', e => { e.preventDefault(); AU.unlock(); G.holding = true; bAct.classList.add('held'); try { bAct.setPointerCapture(e.pointerId); } catch (_) {} action(true); if (G.aim) { G.aim.sx = e.clientX; G.aim.sy = e.clientY; G.aim.touch = e.pointerType !== 'mouse'; } });
  bAct.addEventListener('pointermove', e => { const a = G.aim; if (!a || !a.touch) return; a.mx = e.clientX - a.sx; a.my = e.clientY - a.sy; if (Math.hypot(a.mx, a.my) > 10) a.drag = true; });
  const relAct = () => { G.holding = false; bAct.classList.remove('held'); releaseAim(); };
  bAct.addEventListener('pointerup', relAct); bAct.addEventListener('pointercancel', relAct);
  $('bBait').onclick = () => useBait();
  $('bSay').onclick = () => { if (!(NET && NET.openChat())) openSay(); };
  $('bMenu').onclick = () => { AU.sfx('ui'); openMenu(); };

  /* ================= areas (island / museum / nook) ================= */
  function areaBlocked(x, z, fromY) {
    if (G.area === 'island') return Wd.blocked(x, z, fromY);
    const r = G.interior; if (x < r.bounds.x0 || x > r.bounds.x1 || z < r.bounds.z0 || z > r.bounds.z1) return true;
    for (const c of r.colliders) if (x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1) return true;
    return false;
  }
  function groundY(x, z) { return G.area === 'island' ? Wd.walkH(x, z) : 0; }
  function enter(kind, opts = {}) {
    stopFishing(true);
    let room;
    if (kind === 'museum') { museumRoom = museumRoom || NNInteriors.buildMuseum(); room = museumRoom; room.setFish(save.museum, BYID); room.setFinds(save.museumF, FINDS);
      if (!odalieIn) { odalieIn = addNPC('heron', 'Odalie', room.curator.x, room.curator.z, -.6, room.scene); odalieIn.fixed = true; } }
    else { nookRoom = nookRoom || NNNook.room(); room = nookRoom; const v = opts.visit;
      G.visiting = v || null; room.load(v ? v.nook : save.nook, !!v); room.setOwner(v ? `${v.name}'s Nook` : 'Your Nook'); }
    if (!room.faded) { room.faded = true; const bx = new THREE.Box3(), sz = new THREE.Vector3(); room.scene.updateMatrixWorld(true);   // walls and doors dissolve when they'd hide you
      room.scene.traverse(o => { if (o.isMesh && o.material.isMeshLambertMaterial && !o.material.transparent && bx.setFromObject(o).getSize(sz).y > .8 && !npcs.some(n => { let p = o; while (p && p !== n.g) p = p.parent; return p; })) { o.material = Wd.fadeable(o.material.clone()); } }); }
    island.remove(me); room.scene.add(me);
    if (!room.outTag) { room.outTag = A.label('Way out ▼', { h: .5 }); room.scene.add(room.outTag); } room.outTag.position.set(room.exit.x, .3, room.exit.z + 1.1);   // the door is easy to miss from above
    G.snapCam = true;
    G.interior = room; G.scene = room.scene; G.area = kind === 'museum' ? 'museum' : 'nook:' + (opts.visit ? opts.visit.id : G.me.id);
    G.px = room.spawn.x; G.pz = room.spawn.z; G.py = 0; G.ry = room.spawn.ry; G.yaw = 0; G.pitch = kind === 'museum' ? .33 : HIGH;   // the museum is looked at more level, so the cabinets on the back wall are in view
    document.body.classList.add('inside'); toggleMap(false);
    AU.sfx('door'); for (const p of peerViews.values()) placePeer(p);
    if (window.ONLINE) ONLINE.setStatus(kind === 'museum' ? 'Nibble Nook · in the Museum' : opts.visit ? `Nibble Nook · visiting ${opts.visit.name}'s nook` : 'Nibble Nook · at home');
  }
  function leave() {
    const was = G.interior; if (!was) return; was.scene.remove(me); island.add(me);
    const spot = was.kind === 'museum' ? Wd.SPOTS.museum.door : G.visitDoor || Wd.SPOTS.nook.door; G.visitDoor = null;
    G.interior = null; G.scene = island; G.area = 'island'; G.visiting = null;
    G.px = spot.x; G.pz = spot.z + 1.2; G.py = Wd.walkH(G.px, G.pz); G.ry = 0; G.yaw = 0; G.pitch = HIGH; document.body.classList.remove('inside');
    AU.sfx('door'); for (const p of peerViews.values()) placePeer(p); statusNow();
  }

  /* ================= movement & camera ================= */
  function move(dt) {
    let ix = 0, iz = 0;
    if (keys.KeyW || keys.ArrowUp) iz -= 1; if (keys.KeyS || keys.ArrowDown) iz += 1; if (keys.KeyA || keys.ArrowLeft) ix -= 1; if (keys.KeyD || keys.ArrowRight) ix += 1;
    if (joy.id !== null) { ix = joy.dx; iz = joy.dy; }
    if (keys.KeyQ) G.yaw += dt * 2; if (keys.KeyR) G.yaw -= dt * 2;
    const mag = Math.min(G.tiptoe ? .42 : 1, Math.hypot(ix, iz)) * (keys.ShiftLeft || keys.ShiftRight ? .38 : 1);   // near a bug you tiptoe by yourself (finds.js)
    const busy = uiOpen() || (G.aim && (G.aim.t > .22 || G.aim.drag)) || (G.fish && G.fish.state !== 'wait');   // walking off while waiting just reels in
    if (mag > .12 && !busy) {
      if (G.fish) stopFishing();
      const s = Math.sin(G.yaw), c = Math.cos(G.yaw);
      const wx = ix * c + iz * s, wz = -ix * s + iz * c; const ang = Math.atan2(wx, wz);
      let dr = ang - G.ry; while (dr > Math.PI) dr -= 6.283; while (dr < -Math.PI) dr += 6.283; G.ry += dr * Math.min(1, dt * 12);
      const sp = 5.2 * mag * dt, nx = G.px + wx / Math.max(1, Math.hypot(wx, wz)) * sp * (Math.hypot(ix, iz) > 0 ? 1 / mag * mag : 0), nz = G.pz + wz / Math.max(1, Math.hypot(wx, wz)) * sp;
      if (!areaBlocked(nx, nz, G.py)) { G.px = nx; G.pz = nz; }
      else if (!areaBlocked(nx, G.pz, G.py)) G.px = nx; else if (!areaBlocked(G.px, nz, G.py)) G.pz = nz;
      G.speed = mag;
      if ((G.stepT = (G.stepT || 0) + dt * mag) > .32) { G.stepT = 0; AU.sfx('step'); }
    } else G.speed = Math.max(0, G.speed - dt * 6);
    const gy = groundY(G.px, G.pz); G.py += (gy - G.py) * Math.min(1, dt * 14);
    me.position.set(G.px, G.py, G.pz); me.rotation.y = G.ry;
  }
  /* The camera follows from behind while you walk, then frames the moment: a side view while fishing (you, the
     line and the fish), a two-shot when talking, and a front close-up when you hold up a catch. Dragging still
     turns it in those shots; it returns to your own angle afterwards. */
  const C = { yaw: 0, pitch: .4, d: 9, tx: 0, ty: 1, tz: 0, ox: 0, oy: 0 };
  const angTo = (a, b) => { let d = (b - a) % 6.28319; if (d > Math.PI) d -= 6.28319; if (d < -Math.PI) d += 6.28319; return d; };
  function cineMode() { return G.deco ? 'deco' : G.view ? 'view' : G.photo ? 'photo' : G.looking ? 'look' : G.showing || $('catch').classList.contains('on') ? 'catch' : $('dialog').classList.contains('on') && G.ui && G.ui.npc && G.ui.npc.scene === G.scene ? 'talk' : G.fish || (G.aim && !G.aim.touch && G.aim.t > .22) ? 'fish' : null; }
  let lastCine = null; const _vw = new THREE.Vector3();
  function updateCamera(dt) {
    const port = innerHeight > innerWidth, mode = G.started ? cineMode() : null;
    if (me) me.visible = mode !== 'view' && mode !== 'deco';   // step out of the picture while looking closely at an exhibit
    if (mode !== lastCine) { lastCine = mode; G.adjY = G.adjP = 0; const show = !mode || mode === 'fish'; for (const t of tags) t.visible = show; document.body.classList.toggle('closeup', mode === 'talk' || mode === 'catch' || mode === 'look'); }
    { const close = mode === 'talk' || mode === 'catch' || mode === 'look'; for (const p of peerViews.values()) p.g.visible = !close || Math.hypot(p.g.position.x - G.px, p.g.position.z - G.pz) > 9; }   // nobody else's back fills a close-up
    let yaw = G.yaw, pitch = G.pitch, d = (G.interior ? Math.min(G.camD, G.interior.camMax || 14) : G.camD) * (port ? 1.22 : 1), tx = G.px, ty = G.py + 1.1, tz = G.pz, ox = 0, oy = 0;
    if (mode === 'deco') { const q = NNNook.cam(port); yaw = 0; pitch = q.pitch; d = q.d; tx = 0; ty = 0; tz = q.z; }
    else if (mode === 'view') { const v = G.view; yaw = v.yaw; pitch = v.pitch; d = port ? v.dp || v.d * 1.3 : v.d; tx = v.tx; ty = v.ty; tz = v.tz; if (port) oy = .2; else oy = .15;   // looking closely at an exhibit (tour.js)
      if (v.follow) { v.follow.getWorldPosition(_vw); tx = _vw.x; ty = _vw.y; tz = _vw.z; } }
    else if (mode === 'photo') { const p = G.photo; yaw = p.yaw; pitch = p.pitch; d = p.d * (G.camD / 24) * (port ? 1.25 : 1); ty = G.py + 1.25; }   // photo mode: a free camera round you (social.js)
    else if (mode === 'look') { G.ry = G.yaw - .25; yaw = G.yaw; pitch = .08;   // you turn to face the camera, so nobody you were talking to stands in the way
      d = port ? 8.2 : 6.2; ty = G.py + 1.5; if (port) oy = .24; else ox = .22; }
    else if (mode === 'catch') { yaw = G.ry + .22; pitch = .08; d = port ? 8.6 : 6.4; ty = G.py + 1.75; if (port) oy = .23; else ox = .19; }
    else if (mode === 'talk') { const n = G.ui.npc.g.position, dx = n.x - G.px, dz = n.z - G.pz, a = Math.atan2(dx, dz);
      const s1 = a + 1.8, s2 = a - 1.8; if (G.ui.side == null) G.ui.side = Math.abs(angTo(C.yaw, s1)) < Math.abs(angTo(C.yaw, s2)) ? 1 : -1;
      yaw = a + 1.57 * G.ui.side; pitch = .2; d = (port ? 9 : 6.4) + Math.hypot(dx, dz) * (port ? .8 : .25); tx += dx / 2; tz += dz / 2; ty = G.py + 1.5; oy = port ? .13 : .16; if (G.ui.npc.g.userData.kind === 'heron') { d += 1.6; ty += .45; } }
    else if (mode === 'fish') { const t = G.fish ? G.fish.tg : { x: G.px + Math.sin(G.ry) * 7, z: G.pz + Math.cos(G.ry) * 7 }, reach = Math.hypot(t.x - G.px, t.z - G.pz);   // stay overhead, framing you and the bobber together
      tx = lerp(G.px, t.x, .45); tz = lerp(G.pz, t.z, .45); ty = G.py + .6; d = Math.max(d * .9, (port ? 15 : 12) + reach * .5); }
    if (!mode && G.interior) {   // indoors the picture stays on the room: standing at the door no longer leaves the lower part of an upright screen black
      const b = G.interior.bounds, L = Math.cos(pitch) * d - (ty + Math.sin(pitch) * d) / Math.tan(Math.min(1.5, pitch + cam.fov * Math.PI / 360)), lim = Math.max(b.z1 + (port ? 4.5 : 2.5) - L, b.z0 + (b.z1 - b.z0) * .35);
      if (tz > lim) tz = lerp(tz, lim, Math.max(0, Math.cos(yaw))); }
    if (!mode && G.bugK > .01 && G.bugAt && !G.interior) { const k = G.bugK; tx = lerp(tx, lerp(G.px, G.bugAt.x, .45), k); tz = lerp(tz, lerp(G.pz, G.bugAt.z, .45), k); d = lerp(d, Math.min(d, port ? 17 : 13), k); pitch = lerp(pitch, Math.min(pitch, .62), k); }   // lean in when a bug is close
    if (mode && mode !== 'deco') { yaw += G.adjY; pitch = clamp(pitch + G.adjP, .05, 1.2); }
    const k = G.snapCam ? 1 : 1 - Math.exp(-dt * (mode ? 3.6 : 7));
    C.yaw += angTo(C.yaw, yaw) * (mode || lastCine !== mode ? k : Math.max(k, G.snapCam ? 1 : 1 - Math.exp(-dt * 9)));
    C.pitch += (pitch - C.pitch) * k; C.d += (d - C.d) * k; C.tx += (tx - C.tx) * k; C.ty += (ty - C.ty) * k; C.tz += (tz - C.tz) * k; C.ox += (ox - C.ox) * k; C.oy += (oy - C.oy) * k; G.snapCam = false;
    const cx = C.tx + Math.sin(C.yaw) * Math.cos(C.pitch) * C.d, cz = C.tz + Math.cos(C.yaw) * Math.cos(C.pitch) * C.d; let cy = C.ty + Math.sin(C.pitch) * C.d;
    if (G.area === 'island') cy = Math.max(cy, Wd.H(cx, cz) + .7, (Wd.waterAt(cx, cz) || { y: -9 }).y + .6); else cy = Math.max(cy, .6);
    cam.position.set(cx, cy, cz); cam.lookAt(C.tx, C.ty, C.tz);
    { const close = mode === 'talk' || mode === 'catch' || mode === 'look', ax = G.px - cx, az = G.pz - cz, al = ax * ax + az * az || 1;   // an islander standing between the lens and you steps out of a close-up
      for (const n of npcs) { if (n.scene !== G.scene) continue; let hide = false; if (close && !(G.ui && G.ui.npc === n)) { const p = n.g.position, t = clamp(((p.x - cx) * ax + (p.z - cz) * az) / al, 0, .9); hide = Math.hypot(cx + ax * t - p.x, cz + az * t - p.z) < 1.8; }
        if (hide) { if (n.g.visible) { n.g.visible = false; n.hidCam = true; } } else if (n.hidCam) { n.hidCam = false; n.g.visible = true; } } }
    if (Math.abs(C.ox) > .002 || Math.abs(C.oy) > .002) cam.setViewOffset(innerWidth, innerHeight, C.ox * innerWidth, C.oy * innerHeight, innerWidth, innerHeight); else if (cam.view && cam.view.enabled) cam.clearViewOffset();
    cam.updateMatrixWorld(); if (mode === 'talk') Wd.FADE.uP.value.set(C.tx, G.py + 1.3, C.tz); else Wd.FADE.uP.value.set(G.px, G.py + 1.3, G.pz); Wd.FADE.uP.value.applyMatrix4(cam.matrixWorldInverse); Wd.FADE.uR.value = mode === 'talk' ? 3.2 : mode === 'catch' || mode === 'look' ? 2.4 : 1.8;
  }

  /* ================= fish availability & shadows ================= */
  function available(water, c, rod) {
    return FISH.filter(f => f.id !== BIG_ID && f.water === water && f.seasons.includes(c.season) && (f.parts === 'any' || f.parts.includes(c.part)) && (!f.weather || f.weather.includes(c.weather)) && f.rod <= rod && (!f.need || X.need[f.need]));
  }
  const isOut = f => f.id !== BIG_ID && f.seasons.includes(G.clock.season) && (f.parts === 'any' || f.parts.includes(G.clock.part)) && (!f.weather || f.weather.includes(G.clock.weather)) && f.rod <= save.rod && (!f.need || X.need[f.need]);
  function buddyNear() { for (const p of peerViews.values()) if (p.area === G.area && Math.hypot(p.g.position.x - G.px, p.g.position.z - G.pz) < 14) return true; return false; }
  function rollFish(water) {
    const list = available(water, G.clock, save.rod); if (!list.length) return null;
    const bait = G.baitT > 0, buddy = buddyNear();
    const base = [60, 25, 10, 4, 1.2], boost = [1, 1.3, 1.8, 2.2, 2.6];
    let tot = 0; const w = list.map(f => { let x = base[f.rarity - 1] || 1; if (bait) x *= boost[f.rarity - 1]; if (buddy && f.rarity >= 3) x *= 1.25; if (G.ev.legend === f.id) x *= 8; x = Math.max(0, X.mod('weight', x, { f, water })); tot += x; return x; }); if (tot <= 0) return null;
    let r = Math.random() * tot; for (let i = 0; i < list.length; i++) { r -= w[i]; if (r <= 0) return list[i]; } return list[0];
  }
  function rollSize(f) { return Math.round((f.size[0] + (f.size[1] - f.size[0]) * Math.pow(Math.random(), 1.8)) * 10) / 10; }
  /* Silhouettes: a flat, dark fish shape per body type, drawn just on top of the water. What you see is what you
     can catch: nothing bites unless a fish is really there. */
  const SIL = {};
  /* One outline per body type, so sixteen kinds of fish read differently from above: whiskers on a catfish, a bill on a
     swordfish, spikes on a puffer, a lure on a deep-sea fish. `wob` is how much the body sways, `tw` the tail, `mv` the way it moves. */
  function silGeo(body) {
    if (SIL[body]) return SIL[body];
    const D = {            // w = half width, hx = where it is widest, tail, side fins [where, length, sweep], sway, tail swing
      trout:   { w: .14, hx: .1,  tail: 'fork', fins: [[.12, .1, .14]], wob: .05, tw: .45 },
      darter:  { w: .1,  hx: .16, tail: 'deepfork', fins: [], wob: .08, tw: .6, len: .8 },
      carp:    { w: .22, hx: .08, tail: 'fan', fins: [[.14, .13, .12], [-.12, .09, .1]], wob: .04, tw: .35 },
      catfish: { w: .2,  hx: .3,  tail: 'paddle', fins: [[.2, .12, .16]], wob: .07, tw: .4, whisk: 1 },
      pike:    { w: .095, hx: .05, tail: 'fork', fins: [[-.2, .13, .1]], wob: .06, tw: .4, len: 1.25 },
      long:    { w: .065, hx: .1, tail: 'deepfork', fins: [], wob: .1, tw: .5, len: 1.3 },
      eel:     { tail: 'none', wob: .2, tw: 0, mv: 'eel' },
      sword:   { w: .12, hx: .12, tail: 'moon', fins: [[.12, .16, .2]], wob: .04, tw: .4, bill: 1, len: 1.1 },
      shark:   { w: .15, hx: .18, tail: 'moon', fins: [[.14, .26, .26]], wob: .07, tw: .5, len: 1.1 },
      ray:     { tail: 'whip', wob: .02, tw: .2, mv: 'glide' },
      jelly:   { tail: 'trail', wob: 0, tw: .15, mv: 'pulse' },
      puffer:  { tail: 'paddle', wob: .09, tw: .7, spikes: 1 },
      round:   { w: .27, hx: .08, tail: 'fan', fins: [[.1, .1, .08]], wob: .05, tw: .45 },
      sunfish: { w: .3,  hx: -.02, tail: 'stub', fins: [[-.14, .3, .04]], wob: .03, tw: .2, mv: 'glide' },
      flat:    { w: .36, hx: .06, tail: 'paddle', fins: [], wob: .02, tw: .3, mv: 'glide' },
      deep:    { w: .25, hx: .28, tail: 'rag', fins: [[.16, .1, .12]], wob: .05, tw: .35, lure: 1 },
      /* eighth pass: the eight new bodies (their outlines are drawn below) */
      box:     { tail: 'paddle', wob: .03, tw: .75 },
      moon:    { tail: 'moon', wob: .03, tw: .25, mv: 'glide' },
      angler:  { tail: 'fan', wob: .05, tw: .3, lure: 1 },
      ribbon:  { tail: 'none', wob: .16, tw: 0, mv: 'eel' },
      squid:   { tail: 'arms', wob: .02, tw: .3, mv: 'pulse' },
      lobster: { tail: 'fan', wob: .03, tw: .2, mv: 'glide' },
      hammer:  { w: .11, hx: .14, tail: 'moon', fins: [[.14, .22, .22]], wob: .08, tw: .5, len: 1.1, bar: 1 },
      horse:   { tail: 'none', wob: .05, tw: 0, mv: 'glide' }
    }, d = D[body] || D.trout, w = d.w || .2, hx = d.hx || 0, parts = [], t = new THREE.Shape(); let tx = -.31;
    const tri = (x1, y1, x2, y2, x3, y3) => { const f = new THREE.Shape(); f.moveTo(x1, y1); f.lineTo(x2, y2); f.lineTo(x3, y3); parts.push(f); };
    const b = new THREE.Shape();
    if (body === 'ray') { b.moveTo(.42, 0); b.quadraticCurveTo(.2, .12, 0, .46); b.quadraticCurveTo(-.12, .2, -.3, 0); b.quadraticCurveTo(-.12, -.2, 0, -.46); b.quadraticCurveTo(.2, -.12, .42, 0); tx = -.28; }
    else if (body === 'jelly') { b.absarc(.1, 0, .3, 0, Math.PI * 2); tx = 0; }
    else if (body === 'puffer') { for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2, r = i % 2 ? .25 : .36, x = .1 + Math.cos(a) * r, y = Math.sin(a) * r; i ? b.lineTo(x, y) : b.moveTo(x, y); } tx = -.14; }
    else if (body === 'eel') {   // a ribbon in a lazy S, tapering to a point
      const N = 16, up = [], dn = []; for (let i = 0; i <= N; i++) { const k = i / N, x = .6 - k * 1.25, c = Math.sin(k * 7.2) * .13 * (.3 + k), h = .07 * Math.sin(Math.min(1, k * 5) * Math.PI / 2) * (1 - k * .85); up.push([x, c + h]); dn.push([x, c - h]); }
      b.moveTo(up[0][0], up[0][1]); for (const q of up) b.lineTo(q[0], q[1]); for (const q of dn.reverse()) b.lineTo(q[0], q[1]);
    }
    else if (body === 'box') {   // a rounded square with two little horns
      b.moveTo(.42, .14); b.quadraticCurveTo(.42, .21, .34, .21); b.lineTo(-.16, .21); b.quadraticCurveTo(-.24, .21, -.24, .12); b.lineTo(-.24, -.12); b.quadraticCurveTo(-.24, -.21, -.16, -.21); b.lineTo(.34, -.21); b.quadraticCurveTo(.42, -.21, .42, -.14);
      for (const q of [-1, 1]) tri(.38, q * .1, .58, q * .25, .3, q * .19); tx = -.23;
    }
    else if (body === 'moon') {   // a disc with two long swept fins
      b.absarc(.14, 0, .3, 0, Math.PI * 2); for (const q of [-1, 1]) tri(.24, q * .24, -.4, q * .56, -.04, q * .27); tx = -.14;
    }
    else if (body === 'angler') {   // a round lump with its mouth open, a lure out in front
      b.moveTo(.1 + .34 * Math.cos(.5), .34 * Math.sin(.5)); b.absarc(.1, 0, .34, .5, Math.PI * 2 - .5); b.lineTo(.2, 0); tx = -.22;
    }
    else if (body === 'ribbon') {   // a very long ribbon, nearly straight, with plumes at its head
      const N = 18, up = [], dn = []; for (let i = 0; i <= N; i++) { const k = i / N, x = .7 - k * 1.5, c = Math.sin(k * 9) * .06 * (.25 + k), h = .06 * Math.sin(Math.min(1, k * 8) * Math.PI / 2) * (1 - k * .75); up.push([x, c + h]); dn.push([x, c - h]); }
      b.moveTo(up[0][0], up[0][1]); for (const q of up) b.lineTo(q[0], q[1]); for (const q of dn.reverse()) b.lineTo(q[0], q[1]);
      for (const q of [-1, 1]) { tri(.66, q * .04, .44, q * .24, .58, q * .05); tri(.6, q * .05, .3, q * .19, .52, q * .05); }
    }
    else if (body === 'squid') {   // a pointed mantle with two fins at the tip; the arms trail behind
      b.moveTo(.56, 0); b.lineTo(.36, .21); b.lineTo(.2, .1); b.lineTo(-.12, .12); b.lineTo(-.2, .07); b.lineTo(-.2, -.07); b.lineTo(-.12, -.12); b.lineTo(.2, -.1); b.lineTo(.36, -.21); tx = -.2;
    }
    else if (body === 'lobster') {   // a shield, a jointed tail, legs and two long feelers
      b.moveTo(.44, 0); b.lineTo(.38, .1); b.lineTo(.2, .13); b.lineTo(.06, .11); b.lineTo(0, .09); b.lineTo(-.26, .07); b.lineTo(-.26, -.07); b.lineTo(0, -.09); b.lineTo(.06, -.11); b.lineTo(.2, -.13); b.lineTo(.38, -.1);
      for (const q of [-1, 1]) { tri(.4, q * .04, .92, q * .3, .37, q * .08); for (const x of [.1, .2, .3]) tri(x + .035, q * .1, x - .01, q * .27, x - .03, q * .1); } tx = -.25;
    }
    else if (body === 'horse') {   // a little S with a snout at one end and a curl at the other
      const P = [[.54, .1, .022], [.42, .11, .03], [.31, .13, .075], [.2, .08, .07], [.12, 0, .09], [0, -.06, .11], [-.14, -.04, .08], [-.26, .03, .05], [-.34, .13, .036], [-.3, .24, .026], [-.2, .25, .02], [-.16, .17, .012]], up = [], dn = [];
      for (let i = 0; i < P.length; i++) { const a = P[Math.max(0, i - 1)], c = P[Math.min(P.length - 1, i + 1)], dx = c[0] - a[0], dy = c[1] - a[1], l = Math.hypot(dx, dy) || 1, r = P[i][2]; up.push([P[i][0] - dy / l * r, P[i][1] + dx / l * r]); dn.push([P[i][0] + dy / l * r, P[i][1] - dx / l * r]); }
      b.moveTo(up[0][0], up[0][1]); for (const q of up) b.lineTo(q[0], q[1]); for (const q of dn.reverse()) b.lineTo(q[0], q[1]);
      tri(.34, .19, .26, .27, .22, .14);
    }
    else { b.moveTo(.5, 0); b.bezierCurveTo(.44, w * 1.1, hx + .1, w * 1.3, hx - .1, w); b.quadraticCurveTo(-.2, w * .55, -.32, .035); b.lineTo(-.32, -.035); b.quadraticCurveTo(-.2, -w * .55, hx - .1, -w); b.bezierCurveTo(hx + .1, -w * 1.3, .44, -w * 1.1, .5, 0); }
    parts.unshift(b);
    for (const f of d.fins || []) for (const q of [-1, 1]) tri(f[0] + .07, q * w * .8, f[0] - f[2], q * (w + f[1]), f[0] - .06, q * w * .7);
    if (d.whisk) for (const q of [-1, 1]) { tri(.46, q * .04, .62, q * .3, .43, q * .07); tri(.4, q * .1, .44, q * .36, .37, q * .12); }
    if (d.bill) tri(.46, .03, .95, 0, .46, -.03);
    if (d.bar) { const h = new THREE.Shape(); h.moveTo(.4, .27); h.lineTo(.5, .25); h.quadraticCurveTo(.54, 0, .5, -.25); h.lineTo(.4, -.27); h.quadraticCurveTo(.44, 0, .4, .27); parts.push(h); }
    if (d.lure) { const l = new THREE.Shape(); l.absarc(.72, .1, .055, 0, Math.PI * 2); parts.push(l); tri(.44, .05, .7, .1, .44, .08); }
    const T = d.tail;
    if (T === 'whip') { t.moveTo(0, .02); t.lineTo(-.5, 0); t.lineTo(0, -.02); }
    else if (T === 'trail') for (const y of [-.16, -.05, .05, .16]) { t.moveTo(.1, y - .02); t.lineTo(-.42 - Math.abs(y), y); t.lineTo(.1, y + .02); }
    else if (T === 'fork') { t.moveTo(.03, .03); t.lineTo(-.24, .16); t.quadraticCurveTo(-.13, 0, -.24, -.16); t.lineTo(.03, -.03); }
    else if (T === 'deepfork') { t.moveTo(.03, .025); t.lineTo(-.26, .13); t.lineTo(-.06, 0); t.lineTo(-.26, -.13); t.lineTo(.03, -.025); }
    else if (T === 'moon') { t.moveTo(.03, .03); t.quadraticCurveTo(-.08, .1, -.3, .27); t.quadraticCurveTo(-.1, 0, -.3, -.27); t.quadraticCurveTo(-.08, -.1, .03, -.03); }
    else if (T === 'fan') { t.moveTo(.03, .03); t.quadraticCurveTo(-.1, .08, -.2, .2); t.quadraticCurveTo(-.3, 0, -.2, -.2); t.quadraticCurveTo(-.1, -.08, .03, -.03); }
    else if (T === 'paddle') { t.moveTo(.03, .035); t.quadraticCurveTo(-.12, .12, -.2, .07); t.quadraticCurveTo(-.25, 0, -.2, -.07); t.quadraticCurveTo(-.12, -.12, .03, -.035); }
    else if (T === 'stub') { t.moveTo(.04, .2); t.quadraticCurveTo(-.1, .12, -.07, 0); t.quadraticCurveTo(-.1, -.12, .04, -.2); }
    else if (T === 'arms') for (const y of [-.085, -.045, 0, .045, .085]) { t.moveTo(.04, y - .022); t.lineTo(-.3 - (Math.abs(y) > .03 && Math.abs(y) < .06 ? .2 : .05), y * 1.9); t.lineTo(.04, y + .022); }
    else if (T === 'rag') { t.moveTo(.03, .03); t.lineTo(-.2, .17); t.lineTo(-.14, .07); t.lineTo(-.24, .04); t.lineTo(-.15, 0); t.lineTo(-.24, -.04); t.lineTo(-.14, -.07); t.lineTo(-.2, -.17); t.lineTo(.03, -.03); }
    else { t.moveTo(0, .001); t.lineTo(-.001, 0); t.lineTo(0, -.001); }
    const bg = new THREE.ShapeGeometry(parts, 8), tg = new THREE.ShapeGeometry(t, 6); bg.rotateX(-Math.PI / 2); tg.rotateX(-Math.PI / 2);
    if (d.len) { bg.scale(d.len, 1, 1); tx *= d.len; }
    return SIL[body] = { b: bg, t: tg, tx, wob: d.wob, tw: d.tw, mv: d.mv || '' };
  }
  const SIZE = [.6, .85, 1.2, 1.7, 2.4, 2.9], finGeo = new THREE.ConeGeometry(.16, .6, 3), finMat = new THREE.MeshLambertMaterial({ color: '#4a5a6a' });
  function makeShadow(x, z, w, f) {
    const q = silGeo(f.art.body), mat = new THREE.MeshBasicMaterial({ color: '#0b2a3a', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    const m = new THREE.Group(), b = new THREE.Mesh(q.b, mat), t = new THREE.Mesh(q.t, mat); t.position.x = q.tx; m.add(b, t); b.renderOrder = t.renderOrder = 2;
    m.scale.setScalar(SIZE[f.shadow - 1] || 1); island.add(m); const sc = m.scale.x;
    let fin = null, glint = null;
    if (f.shadow === 6) { fin = new THREE.Mesh(finGeo, finMat); island.add(fin); }
    if (f.rarity >= 4) { glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: Wd.TX.glow, color: f.rarity === 5 ? '#ffd860' : '#d8a8ff', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); glint.renderOrder = 3; island.add(glint); }
    const gold = Math.random() < X.mod('gold', (1 / 55) * (G.baitT > 0 ? 1.5 : 1) * (G.ev.goldMul || 1), { f });
    if (gold && !glint) { glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: Wd.TX.glow, color: '#ffd860', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); glint.renderOrder = 3; island.add(glint); }
    if (gold) { glint.material.color.set('#ffe070'); mat.color.set('#6a4a08'); }
    const s = { m, t, mat, q, sc, fin, glint, gold, x, z, water: w.type, wy: w.y, f, dir: Math.random() * 6.28, face: 0, sp: .35 + Math.random() * .5, state: 'swim', t0: Math.random() * 9, tm: 0, a: 0, rise: 3 + Math.random() * 12, life: 70 + Math.random() * 70 };
    s.face = s.dir; return s;
  }
  function removeShadow(s) { island.remove(s.m); s.mat.dispose(); if (s.fin) island.remove(s.fin); if (s.glint) { island.remove(s.glint); s.glint.material.dispose(); } G.shadows = G.shadows.filter(o => o !== s); }
  /* little rings where a fish touches the surface, so you can spot good water from the bank */
  const rings = [], ringGeo = new THREE.RingGeometry(.8, 1, 28); ringGeo.rotateX(-Math.PI / 2);
  function surfaceRing(x, y, z, size) { const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .8, depthWrite: false })); m.position.set(x, y + .04, z); m.renderOrder = 3; island.add(m); rings.push({ m, t: 0, size }); }
  let spawnT = 0; const WALK_FISH = 5;
  function updateShadows(dt) {
    for (let i = rings.length - 1; i >= 0; i--) { const o = rings[i]; o.t += dt; const u = o.t / 1.4; o.m.scale.setScalar(.15 + u * o.size); o.m.material.opacity = .8 * (1 - u); if (u >= 1) { island.remove(o.m); o.m.material.dispose(); rings.splice(i, 1); } }
    if (G.area !== 'island') return;
    // fish arrive a little way off, never right on top of your bobber
    // New fish only turn up as you walk (owner: "make movement necessary for spawn as well like most other games").
    // Every WALK_FISH steps earns one new fish, up to 4 saved up; arriving somewhere (start, boat, leaving a building) fills it.
    // Standing still, the water does not refill: move along the bank, or scatter bait, which draws fish without walking.
    { const mv = G.area === 'island' && G.fishFrom ? Math.hypot(G.px - G.fishFrom.x, G.pz - G.fishFrom.z) : 99; G.fishFrom = G.area === 'island' ? { x: G.px, z: G.pz } : null;
      if (G.area === 'island') G.fishCred = mv > 6 ? 4 : Math.min(4, (G.fishCred || 0) + mv / WALK_FISH); }
    spawnT -= dt;
    if (spawnT <= 0) {
      spawnT = .45; const calm = G.shadows.filter(s => s.state === 'swim');
      // the little pond keeps its own small stock, so a busy river next door can't leave it empty
      const PD = Wd.POND, atPond = Math.hypot(G.px - PD.x, G.pz - PD.z) < 14 && calm.filter(s => s.water === 'pond').length < 2;
      const CP = Wd.CAVE && Wd.CAVE.pool, atCave = !atPond && CP && Math.hypot(G.px - CP.x, G.pz - CP.z) < 12 && calm.filter(s => Math.hypot(s.x - CP.x, s.z - CP.z) < CP.r).length < 2;   // the grotto pool keeps a couple of its own, like the pond
      const own = atPond ? { x: PD.x, z: PD.z, r: 5.5 } : atCave ? { x: CP.x, z: CP.z, r: CP.r * .8 } : null;
      // Fewer fish, and the water refills slowly (owner: the spawn rate felt too high). Up to 4 shadows near you (6 with bait),
      // a new one only every 4 to 10 seconds (1 to 3 with bait, or while the water is nearly empty).
      const cap = X.mod('cap', G.baitT > 0 ? 6 : 4), free = G.baitT > 0 || X.mod('free', false);   // 'free' = fish come without walking (bait, a lantern, a fish run)
      if ((calm.length < cap || own) && G.t >= (G.fishAt || 0) && (free || G.fishCred >= 1)) { const a = Math.random() * 6.28, d = own ? Math.random() * own.r : 6 + Math.random() * 18, x = (own ? own.x : G.px) + Math.cos(a) * d, z = (own ? own.z : G.pz) + Math.sin(a) * d, w = Wd.waterAt(x, z);
        const roomy = calm.every(s => Math.hypot(s.x - x, s.z - z) > 3.2) && (!G.fish || Math.hypot(G.fish.tg.x - x, G.fish.tg.z - z) > 5);
        const few = w && (w.type === 'pond' || w.type === 'river' || w.type === 'cliff') && calm.filter(s => s.water === w.type).length >= X.mod('few', 2, w.type);
        if (w && w.type !== 'fall' && w.depth > .45 && roomy && !few && !Wd.deckAt(x, z)) { const f = rollFish(w.type); if (f) { const ns = makeShadow(x, z, w, f); G.shadows.push(ns); X.emit('spawn', ns); if (!free) G.fishCred -= 1; G.fishAt = G.t + (free || calm.length < 2 ? 1 + Math.random() * 1.5 : 2 + Math.random() * 3); } } }
    }
    for (const s of [...G.shadows]) {
      s.life -= dt; if (Math.hypot(s.x - G.px, s.z - G.pz) > 34 && s.state === 'swim') { removeShadow(s); continue; }
      let quick = 1;
      if (s.state === 'swim') {
        s.dir += (Math.random() - .5) * dt * 2.4; const nx = s.x + Math.cos(s.dir) * s.sp * dt, nz = s.z + Math.sin(s.dir) * s.sp * dt, look = Wd.waterAt(s.x + Math.cos(s.dir) * 1.1, s.z + Math.sin(s.dir) * 1.1), w = Wd.waterAt(nx, nz);
        if (look && look.type === s.water && look.depth > .4 && w) { s.x = nx; s.z = nz; s.wy = w.y; } else s.dir += dt * 3.2;
        if ((s.rise -= dt) < 0) { s.rise = 7 + Math.random() * 14; surfaceRing(s.x, s.wy, s.z, .8 + SIZE[s.f.shadow - 1] * .5); }
      } else if (s.state === 'flee') { quick = 3; const nx = s.x + Math.cos(s.dir) * 3.4 * dt, nz = s.z + Math.sin(s.dir) * 3.4 * dt; if (Wd.waterAt(nx, nz)) { s.x = nx; s.z = nz; } s.tm += dt; if (s.tm > 1.1) { removeShadow(s); continue; } }
      else quick = 1.6;
      const gone = s.state === 'flee' || (s.state === 'swim' && s.life < 1.5); s.a += ((gone ? 0 : 1) - s.a) * Math.min(1, dt * 1.8); if (s.state === 'swim' && s.life < 0) { removeShadow(s); continue; }
      s.face += angTo(s.face, s.dir) * Math.min(1, dt * 5); s.mat.opacity = s.a * .62;
      s.m.position.set(s.x, s.wy + .05, s.z); { const q = s.q, slow = q.mv === 'glide' ? .45 : q.mv === 'eel' ? .7 : 1, ph = G.t * 5 * quick * slow + s.t0;
        s.m.rotation.y = -s.face + Math.sin(ph) * q.wob; s.t.rotation.y = Math.sin(ph + 1) * q.tw;
        if (q.mv === 'pulse') { const k = Math.sin(G.t * 2.4 + s.t0); s.m.scale.set(s.sc * (1 - k * .12), s.sc, s.sc * (1 + k * .12)); } }
      if (s.fin) { s.fin.position.set(s.x, s.wy + .22 * s.a - .1, s.z); s.fin.rotation.y = -s.face; }
      if (s.glint) { s.glint.position.set(s.x, s.wy + .15, s.z); const tw = Math.max(0, Math.sin(G.t * (s.gold ? 4 : 1.7) + s.t0)); s.glint.scale.setScalar(.5 + tw * 1.2); s.glint.material.opacity = s.a * tw * .9; }
    }
  }

  /* ================= fishing ================= */
  const bobber = new THREE.Group();
  { const w = new THREE.Mesh(new THREE.SphereGeometry(.13, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#ffffff' }));
    const r = new THREE.Mesh(new THREE.SphereGeometry(.13, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#e8402e' }));
    const st = new THREE.Mesh(new THREE.CylinderGeometry(.015, .015, .16, 4), new THREE.MeshLambertMaterial({ color: '#333' })); st.position.y = .18; bobber.add(w, r, st); }
  const lineGeo = new THREE.BufferGeometry(); lineGeo.setFromPoints(new Array(14).fill(0).map(() => new THREE.Vector3()));
  const fishLine = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: '#f4f0e6' })); fishLine.frustumCulled = false;
  const ringMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false });
  const ripple = new THREE.Mesh(new THREE.RingGeometry(.25, .32, 24), ringMat); ripple.rotation.x = -Math.PI / 2;
  const tipV = new THREE.Vector3();
  const REACH = 11, okWater = (x, z) => { const w = Wd.waterAt(x, z); return w && w.type !== 'fall' && w.depth > .3 && !Wd.deckAt(x, z) ? w : null; };
  /* castable point ahead, as close as possible to the wanted distance */
  function castTarget(want = 5) {
    const fx = Math.sin(G.ry), fz = Math.cos(G.ry); let best = null, bd = 99;
    for (let d = 2; d <= REACH; d += .25) { const x = G.px + fx * d, z = G.pz + fz * d, w = okWater(x, z); if (w && Math.abs(d - want) < bd) { bd = Math.abs(d - want); best = { x, z, w }; } }
    return best;
  }
  /* a quick tap helps you out: it lands just in front of the nearest fish you're roughly facing */
  function assistTarget() {
    let best = null, bs = 99;
    for (const s of G.shadows) { if (s.state !== 'swim' || s.a < .3) continue; const dx = s.x - G.px, dz = s.z - G.pz, d = Math.hypot(dx, dz), off = Math.abs(angTo(G.ry, Math.atan2(dx, dz))); if (d > REACH || off > 2) continue;
      const score = d + off * 2.5; if (score < bs) { const k = 1.2, x = s.x + Math.cos(s.dir) * k, z = s.z + Math.sin(s.dir) * k, w = okWater(x, z), w2 = w && w.type === s.water ? w : okWater(s.x, s.z); if (!w2) continue; bs = score; best = w2 === w ? { x, z, w } : { x: s.x, z: s.z, w: w2 }; } }
    return best;
  }
  function facingWater() { return G.area === 'island' && !!castTarget(); }
  function nearWater() { for (let a = 0; a < 6.2; a += .785) for (const d of [2.5, 4.5]) if (okWater(G.px + Math.sin(a) * d, G.pz + Math.cos(a) * d)) return true; return false; }
  const aimGeo = new THREE.RingGeometry(.5, 1, 32); aimGeo.rotateX(-Math.PI / 2);
  const aimRing = new THREE.Mesh(aimGeo, new THREE.MeshBasicMaterial({ color: '#ffd84a', transparent: true, opacity: .9, depthWrite: false, depthTest: false })); aimRing.renderOrder = 6; aimRing.visible = false; island.add(aimRing);
  function aimDist() { const u = ((G.aim.t - .22) / 2.4) % 2; return 2.5 + (u < 1 ? u : 2 - u) * (REACH - 2.5); }
  /* the spot nearest to (x, z) you can really cast to: in reach, on open water */
  function reachable(x, z) {
    let dx = x - G.px, dz = z - G.pz, d = Math.hypot(dx, dz) || 1; const k = clamp(d, 2, REACH) / d; dx *= k; dz *= k;
    for (let u = 1; u > .15; u -= .06) { const w = okWater(G.px + dx * u, G.pz + dz * u); if (w) return { x: G.px + dx * u, z: G.pz + dz * u, w }; } return null;
  }
  function updateAim(dt) {
    const a = G.aim; if (!a) { aimRing.visible = false; return; } a.t += dt; if (a.t < .22 && !a.drag) return;
    let tg;
    if (a.touch) {   // on a phone: the ring starts on the nearest fish; drag your thumb to move it
      if (!a.base) a.base = assistTarget() || castTarget(5) || { x: G.px, z: G.pz };
      const s = Math.sin(C.yaw), c = Math.cos(C.yaw), mx = (a.mx || 0) * .06, my = (a.my || 0) * .06; tg = reachable(a.base.x + mx * c + my * s, a.base.z - mx * s + my * c) || a.tg;
      if (tg) { a.tg = tg; G.ry += angTo(G.ry, Math.atan2(tg.x - G.px, tg.z - G.pz)) * Math.min(1, dt * 10); }
    } else tg = castTarget(aimDist());
    aimRing.visible = !!tg; if (tg) { aimRing.position.set(tg.x, tg.w.y + .08, tg.z); aimRing.scale.setScalar((a.touch ? 1.15 : .8) + Math.sin(G.t * 8) * .07); }
  }
  function releaseAim() {
    const a = G.aim; if (!a) return; const quick = a.t < .22 && !a.drag, tg = quick ? assistTarget() || castTarget() : a.touch ? a.tg : castTarget(aimDist()); G.aim = null; aimRing.visible = false;
    if (tg && !G.fish && !uiOpen()) startCast(tg);
  }
  /* tap (or click) the water itself to cast right there; a tap beside a fish lands just in front of it */
  const tapRay = new THREE.Raycaster(), tapV = new THREE.Vector3(), tapN = new THREE.Vector2();
  function tapCast(cx, cy) {
    if (!G.started || uiOpen() || G.area !== 'island' || G.fish || G.aim) return;
    tapN.set(cx / innerWidth * 2 - 1, -(cy / innerHeight) * 2 + 1); tapRay.setFromCamera(tapN, cam); const o = tapRay.ray.origin, d = tapRay.ray.direction; if (d.y > -.02) return;
    let w = null; for (const y of [0, Wd.POND.y, Wd.LAKE.y, G.py - .3]) { const t = (y - o.y) / d.y; tapV.copy(o).addScaledVector(d, t); const q = Wd.waterAt(tapV.x, tapV.z); if (q && Math.abs(q.y - y) < .6) { const t2 = (q.y - o.y) / d.y; tapV.copy(o).addScaledVector(d, t2); w = q; break; } }
    if (!w || w.type === 'fall' || Wd.H(tapV.x, tapV.z) > w.y) return;
    if (Math.hypot(tapV.x - G.px, tapV.z - G.pz) > REACH + 4) { toast('Too far to cast. Walk a little closer.'); return; }
    let x = tapV.x, z = tapV.z, bd = 2.6; for (const s of G.shadows) { if (s.state !== 'swim' || s.a < .3) continue; const dd = Math.hypot(s.x - x, s.z - z); if (dd < bd) { bd = dd; x = s.x + Math.cos(s.dir) * 1.1; z = s.z + Math.sin(s.dir) * 1.1; } }
    const tg = reachable(x, z); if (tg) startCast(tg);
  }
  function pickSide() { const back = G.ry + Math.PI; G.side = angTo(C.yaw, back - 1.2) ** 2 < angTo(C.yaw, back + 1.2) ** 2 ? 1 : -1; }   // view from whichever side the camera is already nearer
  function startCast(tg) {
    G.ry = Math.atan2(tg.x - G.px, tg.z - G.pz); pickSide();
    G.fish = { state: 'cast', t: 0, tg, water: tg.w.type, wy: tg.w.y, from: null, target: null, wait: 0, nibbles: 0 };
    island.add(bobber, fishLine, ripple); bobber.visible = false; AU.sfx('cast'); X.emit('cast', tg);
  }
  function stopFishing(silent) {
    if (!G.fish) return; const F = G.fish;
    if (F.target && (F.state === 'approach' || F.state === 'nibble' || F.state === 'bite')) { F.target.state = 'flee'; F.target.tm = 0; F.target.dir += Math.PI; }
    island.remove(bobber, fishLine, ripple); G.fish = null; AU.reel(false); $('reel').classList.remove('on');
    if (!silent) AU.sfx('ui');
  }
  function action(press) {
    if (!G.started || uiOpen()) return;
    const F = G.fish;
    if (F) {
      if (F.state === 'bite') { hook(); return; }
      if (F.state === 'reel') return;               // holding handled in update
      if (F.state === 'nibble' || F.state === 'approach') { if (save.stats.caught < 3) { toast('Not yet… wait for the big tug!', 1600); return; } tooSoon(); return; }   // a new angler's early tap doesn't scare the fish
      if (F.state === 'wait') { stopFishing(); return; }
      return;
    }
    const it = nearInteract(); if (it) { it.go(); return; }
    if (G.interior) return;
    if (!castTarget()) { toast('Walk up to the water and face it to cast.'); return; }
    pickSide(); G.aim = { t: 0 };   // released in releaseAim(): tap = helpful cast, hold = choose the distance
  }
  function interact() { const it = nearInteract(); if (it) it.go(); }
  function tooSoon() { const F = G.fish; if (F.target) { F.target.state = 'flee'; F.target.tm = 0; F.target.dir += Math.PI; } AU.sfx('escape'); toast('Too soon! It swam off.'); X.emit('lost', null, 'soon'); F.state = 'wait'; F.target = null; F.wait = 0; F.idle = 0; }
  function hook() {
    const F = G.fish; F.q = F.biteT0 ? clamp(F.biteT / F.biteT0, 0, 1) : 0; F.state = 'reel'; F.tension = .35; F.dist = 1; F.pull = 0; F.pullT = 1 + Math.random(); F.fight = F.target.f.fight; F.hot = 0;
    AU.sfx('hook'); buzz(30); $('reel').classList.add('on');
    const rod = RODS[save.rod]; const lo = .18, hi = Math.min(.95, X.mod('zone', Math.min(.92, .72 + rod.zone), F.target));
    X.emit('hooked', F.target, F.q);   // F.q: 1 = hooked the instant it bit, 0 = at the last moment
    F.lo = lo; F.hi = hi; $('rZone').style.left = lo * 100 + '%'; $('rZone').style.width = (hi - lo) * 100 + '%';
  }
  function updateFishing(dt) {
    const F = G.fish; if (!F) return;
    F.t += dt;
    me.userData.tip.getWorldPosition(tipV);
    if (F.state === 'cast') {
      const c = clamp(F.t / .55, 0, 1);
      if (c >= .4 && !bobber.visible) { bobber.visible = true; F.from = tipV.clone(); F.fly = 0; }
      if (bobber.visible) { F.fly += dt / .55; const u = clamp(F.fly, 0, 1);
        bobber.position.set(lerp(F.from.x, F.tg.x, u), lerp(F.from.y, F.wy, u) + Math.sin(u * Math.PI) * 2.2, lerp(F.from.z, F.tg.z, u));
        if (u >= 1) { F.state = 'wait'; F.wait = 0; F.idle = 0; AU.sfx('plop'); ringMat.opacity = .8; F.ring = 0; } }
    } else {
      const bob = F.state === 'bite' ? -.22 : F.dip > 0 ? -.08 : 0; F.dip = Math.max(0, (F.dip || 0) - dt);
      if (F.state !== 'reel') bobber.position.set(F.tg.x, F.wy + .05 + Math.sin(G.t * 2.5) * .025 + bob, F.tg.z);
      F.ring = (F.ring || 0) + dt; ripple.position.set(bobber.position.x, F.wy + .02, bobber.position.z); const rs = 1 + F.ring * 1.5; ripple.scale.set(rs, rs, rs); ringMat.opacity = Math.max(0, .7 - F.ring * .5);
    }
    if (F.state === 'wait') {
      F.wait += dt; F.idle += dt;
      // only a real fish close to the bobber can notice it
      const near = G.shadows.filter(s => s.state === 'swim' && s.a > .3 && (s.water === F.water || s.f.id === BIG_ID) && Math.hypot(s.x - F.tg.x, s.z - F.tg.z) < (s.f.id === BIG_ID ? 4.6 : 3.4));   // the Big One roams between the pier's waters and is easier to reach
      F.near = near.length;
      if (near.length && F.wait > .5 && Math.random() < dt * .9) { const s = near[Math.floor(Math.random() * near.length)]; s.state = 'approach'; F.target = s; F.state = 'approach'; F.nibbles = 1 + Math.floor(Math.random() * 3); }
    } else if (F.state === 'approach') {
      const s = F.target, dx = F.tg.x - s.x, dz = F.tg.z - s.z, d = Math.hypot(dx, dz);
      s.dir = Math.atan2(dz, dx); const stop = .35 + SIZE[s.f.shadow - 1] * .5;
      if (d > stop) { s.x += dx / d * dt * 1.1; s.z += dz / d * dt * 1.1; } else { F.state = 'nibble'; F.next = .5 + Math.random() * .8; }
    } else if (F.state === 'nibble') {
      F.next -= dt;
      if (F.next <= 0) {
        if (F.nibbles > 0) { F.nibbles--; F.dip = .18; F.ring = 0; AU.sfx('nibble'); buzz(8); F.next = .7 + Math.random() * 1.1; }
        // seconds to hook: about .8 for a common fish down to .5 for a legendary (longer for your first three fish)
        else { F.state = 'bite'; F.biteT = (save.stats.caught < 3 ? 2.2 : F.target.f.id === BIG_ID ? .95 : clamp(.88 - F.target.f.rarity * .075, .5, .82)); F.biteT = F.biteT0 = X.mod('biteT', F.biteT, F.target); F.ring = 0; AU.sfx('bite'); buzz([40, 30, 40]); }
      }
    } else if (F.state === 'bite') {
      F.biteT -= dt; if (F.biteT <= 0) { const s = F.target; s.state = 'flee'; s.tm = 0; s.dir += Math.PI; F.target = null; F.state = 'wait'; F.wait = 0; F.idle = 0; AU.sfx('escape'); toast('It got away…'); X.emit('lost', s, 'missed'); }
    } else if (F.state === 'reel') reelUpdate(dt);
    // fishing line from rod tip to bobber with a gentle sag
    const p = lineGeo.attributes.position, bp = bobber.visible ? bobber.position : tipV;
    const sag = F.state === 'reel' ? .05 : .6;
    for (let k = 0; k < 14; k++) { const u = k / 13; p.setXYZ(k, lerp(tipV.x, bp.x, u), lerp(tipV.y, bp.y + .12, u) - Math.sin(u * Math.PI) * sag, lerp(tipV.z, bp.z, u)); }
    p.needsUpdate = true;
  }
  function reelUpdate(dt) {
    const F = G.fish, rod = RODS[save.rod], fight = F.fight;
    const rar = F.target ? F.target.f.rarity : 1, newbie = save.stats.caught < 3, hard = newbie ? 1 : 1.12 + (rar - 1) * .07;   // 1.12 for a common fish up to 1.4 for a legendary
    F.pullT -= dt; if (F.pullT <= 0) { F.pull = F.pull ? 0 : 1; F.pullT = F.pull ? .5 + Math.random() * (.6 + fight * .08) : (1 + Math.random() * 1.6) / (newbie ? 1 : 1 + (rar - 1) * .08); F.surge = F.pull && !newbie && rar >= 3 && Math.random() < .2 + (rar - 3) * .1 ? 1.7 : 1; if (F.pull) buzz(F.surge > 1 ? [30, 20, 30] : 15); }   // rare fish rest less, and now and then surge
    const hold = G.holding, big = !!(F.target && F.target.f.id === BIG_ID), team = big ? (X.bigHelp ? X.bigHelp() : 0) : 0;   // the Big One only comes in while family reel with you
    if (big) { F.alone = team ? 0 : (F.alone || 0) + dt; G.bigMsg = team ? `Heave! ${team + 1} of you are reeling!` : 'It\u2019s too strong alone! Family nearby can hold Help reel!'; if (F.alone > 80) { lost('The Big One slipped away. It takes two of you!'); return; } }
    const tough = big ? 1 : X.mod('tension', hard * (F.target && F.target.hard || 1), F.target), pullK = F.pull * (F.surge || 1);
    if (hold) { F.tension += (.32 + pullK * fight * .075) * tough * dt / Math.sqrt(rod.power) / (big ? 1.5 + team * .4 : 1); F.dist -= (.27 * rod.power / (1 + fight * .07)) * dt * (F.pull ? .35 : 1) * (big ? (team ? .25 + team * .3 : 0) : 1); }
    else { F.tension -= .5 * dt; F.tension += pullK * fight * .03 * dt; if (F.pull) F.dist += .05 * dt * (1 + fight * .05) * (big || newbie ? 1 : 1.5 * hard); }   // let go too long and it takes line back
    F.tension = clamp(F.tension, 0, 1.05);
    const hot = F.tension > F.hi; $('rMark').classList.toggle('hot', hot); $('reel').classList.toggle('hot', hot);
    $('rMark').style.left = clamp(F.tension, 0, 1) * 100 + '%'; $('rDist').style.width = clamp(1 - F.dist, 0, 1) * 100 + '%';
    AU.reel(hold, F.tension);
    // the bobber & shadow are pulled toward the player
    const s = F.target, k = clamp(F.dist, 0, 1.3), tx = lerp(G.px + Math.sin(G.ry) * 1.6, F.tg.x, k), tz = lerp(G.pz + Math.cos(G.ry) * 1.6, F.tg.z, k);
    const jx = Math.sin(G.t * 9) * .15 * (F.pull ? 1 : .3);
    const w = Wd.waterAt(tx, tz); bobber.position.set(tx + jx, F.wy - .05, tz); if (s && w) { const sd = .3 + SIZE[s.f.shadow - 1] * .5, ux = tx - G.px, uz = tz - G.pz, ul = Math.hypot(ux, uz) || 1; s.x = tx + jx + ux / ul * sd; s.z = tz + uz / ul * sd; s.dir = Math.atan2(-uz, -ux); }
    if (!big && save.stats.caught < 3) { F.tension = Math.min(F.tension, .97); F.dist = Math.min(F.dist, 1.15); }   // your first few fish can't snap the line or slip away
    if (big && F.tension >= 1) { F.tension = .7; F.dist = Math.min(1.2, F.dist + .1); buzz([40, 30, 40]); toast('Whoa! Ease off when it pulls, or it takes line back.', 2200); }   // the Big One never snaps the line, it just wins some back
    if (F.tension >= 1) { F.why = 'snap'; lineSnap(); return; }
    if (big) F.dist = Math.min(F.dist, 1.2);
    if (F.dist >= 1.3) { F.why = 'away'; lost('It swam away with the bait.'); return; }
    if (F.dist <= 0) landed();
  }
  function lineSnap() { AU.sfx('snap'); buzz([80, 40, 80]); lost('Snap! The line was too tight. Let go when the bar turns red.'); }
  function lost(msg) { const F = G.fish, ls = F.target; if (ls) { ls.at = { x: F.tg.x, z: F.tg.z }; X.emit('lost', ls, F.why || 'away'); } if (F.target) removeShadow(F.target); stopFishing(true); AU.sfx('escape'); toast(msg, 3000); }
  function landed() {
    const F = G.fish, s = F.target, f = s.f; s.at = { x: F.tg.x, z: F.tg.z }; s.q = F.q || 0;
    if (s.onLand) { removeShadow(s); stopFishing(true); AU.sfx('catch'); buzz([20, 40, 60]); try { s.onLand(s); } catch (e) { console.error(e); } return; }   // a sunken thing, not a fish: the add-on that made it decides what you get
    const cm = s.cm || Math.round(clamp(X.mod('size', rollSize(f), s), f.size[0], f.size[1] * 1.15) * 10) / 10; removeShadow(s); stopFishing(true); if (f.id === BIG_ID) X.emit('bigLanded', cm);
    G.landS = s; X.emit('landed', s, cm);
    AU.sfx(f.rarity >= 3 || s.gold ? 'rare' : 'catch'); buzz([20, 40, 60]); catchFish(f, cm, s.gold); G.landS = null;
  }

  /* ================= catches, bag, journal ================= */
  function catchFish(f, cm, gold) {
    const j = save.journal[f.id]; const first = !j; const record = !j || cm > j.best;
    const old = j ? j.best : 0, now = Date.now();
    const e = save.journal[f.id] = { n: (j ? j.n : 0) + 1, best: Math.max(old, cm), small: j ? Math.min(j.small || j.best, cm) : cm, first: j ? j.first : now, last: now };
    const firstGold = gold && !(j && j.gold); if (gold || (j && j.gold)) e.gold = (j && j.gold || 0) + (gold ? 1 : 0);
    if (G.ev.derby) X.emit('derby', f, cm); X.emit('caught', f, cm, gold);
    save.stats.caught++; writeSave();
    if (NET) NET.event('show', { f: f.id, cm, g: gold ? 1 : 0 });
    showOff(me, f, gold); me.userData.heldT = 1e9; G.showing = true;
    if (window.ONLINE) ONLINE.event('catch', { fish: f, cm, first, record, caught: save.stats.caught, gold: firstGold, golds: Object.values(save.journal).filter(x => x.gold).length });
    if (firstGold && Object.values(save.journal).filter(x => x.gold).length >= 10 && !save.wear.includes('hat:crown')) { save.wear.push('hat:crown'); setTimeout(() => toast('👑 Ten golden species! A Golden Crown is in your wardrobe.', 4000), 2500); }
    // card
    const pct = (cm - f.size[0]) / (f.size[1] - f.size[0]), rate = pct < .12 ? 'On the small side' : pct < .45 ? 'Good size' : pct < .75 ? 'A big one' : 'Whopper!';
    $('cCard').className = 'ccard rar' + f.rarity + (gold ? ' gold' : ''); $('cRar').textContent = (gold ? 'Golden · ' : '') + RAR[f.rarity - 1]; $('cStars').innerHTML = '★'.repeat(f.rarity) + '<i>' + '★'.repeat(5 - f.rarity) + '</i>';
    $('cBadges').innerHTML = (gold ? '<span class="g">✨ Golden!</span>' : '') + (first ? '<span>New species!</span>' : record ? '<span>New record!</span>' : '');
    const c = $('cFish'), g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height);
    c.width = 300; c.height = 180; try { const p = NNFishArt.portrait(f, 300, gold); g.drawImage(p, (c.width - p.width) / 2, (c.height - p.height) / 2); } catch (err) {}
    $('cName').textContent = f.name; $('cSize').innerHTML = `${cm} cm <small>· ${rate}${!first && record ? ` · beat ${old}` : ''}</small>`;
    const day = new Date(e.first).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), seen = Object.keys(save.journal).length;
    $('cStats').innerHTML = `<div><b>${e.n}</b>caught ever</div><div class="${record ? 'up' : ''}"><b>${e.best}</b>your biggest</div><div><b>${e.small}</b>your smallest</div><div><b>${first ? 'Today' : day}</b>first caught</div><div><b>🐚 ${(f.price * (gold ? 5 : 1)).toLocaleString()}</b>Barnaby pays</div><div class="${first ? 'up' : ''}" id="cFam"><b>${e.gold ? '✨ ' + e.gold : seen + '/' + FISH.length}</b>${e.gold ? 'golden ones caught' : 'species found'}</div>`;
    $('cFact').textContent = f.fact; { const m = $('cMus'); if (m) m.textContent = save.museum.includes(f.id) ? '🏛️ Already in the museum' : '🏛️ The museum would love one'; }
    if (window.ONLINE && ONLINE.familyBest) { const n = save.stats.caught; ONLINE.familyBest(f.id).then(b => { if (b && n === save.stats.caught && b.user_id !== ONLINE.myId()) $('cFact').textContent = `${b.value >= cm ? 'Family record' : 'You beat the family record'}: ${b.name}, ${b.value} cm. ${f.fact}`; }).catch(() => {}); }
    const full = save.bag.length >= BAG_MAX;
    $('cBtns').innerHTML = `<button class="btn" id="cRel">Let it go</button><button class="btn p" id="cKeep" ${full ? 'disabled' : ''}>${full ? 'Bag full' : 'Keep'}</button>`;
    const done = () => { $('catch').classList.remove('on'); me.userData.heldT = 0; };
    $('cKeep').onclick = () => { if (save.bag.length >= BAG_MAX) return; save.bag.push(gold ? { f: f.id, cm, g: 1 } : { f: f.id, cm }); writeSave(); AU.sfx('pop'); done(); requestsCheck(f.id); };
    $('cRel').onclick = () => { const why = careWhy({ f: f.id, g: gold }, true); if (why.length && !sure($('cRel'), `Sure? It\u2019s ${why.join(', ')}`)) return; AU.sfx('splash'); done(); toast(`Bye bye, ${f.name}!`); X.emit('released', f, cm, gold); };
    X.emit('card', { f, cm, gold, s: G.landS, first, record, done, box: $('cBtns'), fact: $('cFact') });   // add-ons may add buttons to box or a line to fact
    setTimeout(() => { G.showing = false; $('catch').classList.add('on'); tourneyCatch(f, cm); }, f.rarity >= 4 ? 1500 : 1000);
  }
  { const mb = $('cMore'), set = on => { document.body.classList.toggle('cardmore', on); mb.textContent = on ? 'Less ▴' : 'More ▾'; };   // the numbers are tucked behind "More"; the choice is remembered
    if (mb) { set(localStorage.getItem('nibblenook-cardmore') === 'on'); mb.onclick = () => { const on = !document.body.classList.contains('cardmore'); localStorage.setItem('nibblenook-cardmore', on ? 'on' : 'off'); set(on); AU.sfx('ui'); }; } }
  function showOff(av, f, gold) {
    if (av.userData.held) { av.remove(av.userData.held); av.userData.held = null; }
    if (!window.NNFishArt) return; let m; try { m = NNFishArt.model(f, gold); } catch (e) { return; }
    const hs = clamp(.75 + (f.size[0] + f.size[1]) / 2 / 90, .8, 2.1); m.scale.setScalar(hs); m.position.set(0, 1.12 - hs * .08, .62 + hs * .06); av.add(m); av.userData.held = m; av.userData.heldT = 3;
  }
  function updateHeld(av, dt) { const m = av.userData.held; if (!m) return; av.userData.heldT -= dt; if (window.NNFishArt) NNFishArt.swim(m, G.t * 1.5, 1.5); if (av.userData.heldT <= 0) { av.remove(m); av.userData.held = null; } }

  /* ================= bait ================= */
  function useBait() {
    if (G.area !== 'island') return; if (save.bait <= 0) { toast('No bait left. Barnaby sells some.'); return; }
    const tg = G.fish ? G.fish.tg : castTarget(); if (!tg) { toast('Face the water to scatter bait.'); return; }
    save.bait--; G.baitT = 60; writeSave(); AU.sfx('splash');
    const w = Wd.waterAt(tg.x, tg.z) || tg.w;
    for (let i = 0; i < 3; i++) { const a = Math.random() * 6.28, x = tg.x + Math.cos(a) * 2.5, z = tg.z + Math.sin(a) * 2.5, ww = Wd.waterAt(x, z);
      if (ww && ww.type === w.type && ww.depth > .4) { const f = rollFish(ww.type); if (f) G.shadows.push(makeShadow(x, z, ww, f)); } }
    toast('Bait scattered. Fish are gathering… (rarer fish for a minute)');
  }

  /* ================= interactions ================= */
  function nearInteract() {
    for (const h of X.hooks.interact) { const r = h(); if (r) return r; }
    if (G.interior) {
      const r = G.interior;
      if (Math.hypot(G.px - r.exit.x, G.pz - r.exit.z) < r.exit.r) return { label: 'Leave', go: leave };
      if (r.kind === 'museum' && Math.hypot(G.px - r.curator.x, G.pz - r.curator.z) < 2.6) return { label: 'Talk', go: talkOdalie };
      if (r.kind === 'nook') {
        if (Math.hypot(G.px - r.visit.x, G.pz - r.visit.z) < 1.8) return { label: 'Visit', go: openVisit };
        const it = r.interact(G.px, G.pz, !!G.visiting); if (it) return it;
      }
      return null;
    }
    const S = Wd.SPOTS;
    if (Math.hypot(G.px - barnaby.g.position.x, G.pz - barnaby.g.position.z) < 3.2) return { label: 'Talk', go: talkBarnaby };
    if (Math.hypot(G.px - odalie.g.position.x, G.pz - odalie.g.position.z) < 2.4) return { label: 'Talk', go: talkOdalieOutside };
    if (Math.hypot(G.px - S.museum.door.x, G.pz - S.museum.door.z) < 2.4) return { label: 'Enter', go: () => enter('museum') };
    if (Math.hypot(G.px - S.nook.door.x, G.pz - S.nook.door.z) < 2.2) return { label: 'Enter', go: () => enter('nook') };
    if (Math.hypot(G.px - S.board.x, G.pz - (S.board.z + .6)) < 2.2) return { label: 'Read', go: () => openBoard() };
    for (const n of npcs) if (n.v && n.scene === island && Math.hypot(G.px - n.g.position.x, G.pz - n.g.position.z) < 2.2) return { label: 'Talk', go: () => talkVillager(n) };
    return null;
  }

  /* ================= dialog ================= */
  function say(who, text, buttons, npc) {
    $('dWho').textContent = who; $('dTxt').textContent = text; const b = $('dBtns'); b.innerHTML = '';
    (buttons && buttons.length ? buttons : [{ t: 'OK', p: true }]).forEach(o => { const e = document.createElement('button'); e.className = 'btn' + (o.p ? ' p' : ''); e.textContent = o.t; e.disabled = !!o.off;
      e.onclick = () => { AU.sfx('ui'); if (!o.keep) closeDialog(); o.go && o.go(); }; b.appendChild(e); });
    $('dialog').classList.add('on'); const sd = G.ui && G.ui.npc === npc ? G.ui.side : null; G.ui = { npc, side: sd }; if (npc && npc.scene === G.scene) G.ry = Math.atan2(npc.g.position.x - G.px, npc.g.position.z - G.pz);
  }
  function closeDialog() { $('dialog').classList.remove('on'); G.ui = null; }
  /* "Send feedback": the hub draws the whole form (Hub.openFeedback). The island's clock is shared and never stops,
     so "pausing" here means your own game holds still (G.fb counts as a panel being open) until the form closes. */
  const canFeedback = () => !!(window.Hub && typeof Hub.openFeedback === 'function');
  async function feedback() {
    if (!canFeedback() || G.fb) return; if (G.started) { closeAll(); if (G.fish) stopFishing(true); } G.fb = true; G.holding = false; let sent = false;
    try { sent = await Hub.openFeedback('nibblenook'); } catch (e) {} G.fb = false; if (sent && G.started) toast('💌 Thank you! Your note is on its way.', 3000);
  }
  function closeAll() { if (G.view && window.NNTour) NNTour.close(); if (G.photo && window.NNSocial) NNSocial.closePhoto(); closeDialog(); $('panel').classList.remove('on'); if ($('catch').classList.contains('on')) { if (!$('cKeep').disabled) $('cKeep').click(); else if (!$('cRel').dataset.sure) $('cRel').click(); } }   // Esc keeps the catch; with a full bag it can ask "Sure?" but never answers it

  /* ---------- Barnaby & the shop ---------- */
  function talkBarnaby() {
    const n = save.bag.length + Object.values(save.pack).reduce((a, b) => a + b, 0), hot = hotToday().map(thingName).join(', ');
    const greet = chat('barnaby', n ? `Ahoy! ${n} thing${n > 1 ? 's' : ''} in your bag and pockets, I see. ` : `Ahoy there! Barnaby's Shells & Lines. `) + `Today I'm paying double for: ${hot}.`;
    say('Barnaby', greet, [{ t: 'Sell', p: !!n, go: () => openShop('sell') }, { t: 'Buy', go: () => openShop('buy') }, { t: 'Bye' }], barnaby);
  }
  /* Barnaby's wanted list: one fish and two finds a day (same for everyone) fetch double */
  let hotC = null;
  function hotToday() { const d = (G.clock || clock()).day; if (hotC && hotC.d === d) return hotC.ids; const fs = FISH.filter(f => f.rarity <= 3 && !f.weather && !f.need && f.water !== 'open'), fl = Object.values(FINDS).filter(f => f.rarity <= 3 && f.kind !== 'treasure' && !f.weather);
    const ids = [fs[Math.floor(hash32(d * 211 + 1) * fs.length)], fl[Math.floor(hash32(d * 223 + 2) * fl.length)], fl[Math.floor(hash32(d * 227 + 3) * fl.length)]].filter(Boolean).map(f => f.id); hotC = { d, ids: [...new Set(ids)] }; return hotC.ids; }
  const thingName = id => (BYID[id] || FINDS[id] || { name: '?' }).name;
  function price(it) { return Math.round(BYID[it.f].price * (it.g ? 5 : 1) * (hotToday().includes(it.f) ? 2 : 1) * (X.sizeMul ? X.sizeMul(it) : 1)); }
  const findPrice = id => FINDS[id].price * (hotToday().includes(id) ? 2 : 1);
  const fishName = it => (it.g ? '✨ Golden ' : '') + BYID[it.f].name;
  /* Fish worth a second thought before they leave the bag: golden ones, rare ones, and kinds the museum still needs. */
  function careWhy(it, rare) { const f = BYID[it.f], w = []; if (it.g) w.push('golden'); if (rare && f.rarity >= 3) w.push(RAR[f.rarity - 1].toLowerCase()); if (!save.museum.includes(it.f)) w.push('new to the museum'); return w; }
  /* A button that asks once more: the first tap turns it into the question for a few seconds, the second tap does it. */
  function sure(b, text) { if (b.dataset.sure) return true; const old = b.innerHTML; b.dataset.sure = 1; b.classList.add('sure'); b.textContent = text; AU.sfx('ui');
    setTimeout(() => { if (b.dataset.sure) { delete b.dataset.sure; b.classList.remove('sure'); b.innerHTML = old; } }, 4500); return false; }
  /* What "Sell all" leaves in the bag: every golden fish, and one (plain) of each kind the museum still needs. */
  function keepers() { const keep = new Set(), seen = new Set(); save.bag.forEach((it, i) => { if (it.g) keep.add(i); else if (!save.museum.includes(it.f) && !seen.has(it.f)) { seen.add(it.f); keep.add(i); } }); return keep; }
  const plainFirst = id => { const i = save.bag.findIndex(it => it.f === id && !it.g); return i >= 0 ? i : save.bag.findIndex(it => it.f === id); };   // never hand over a golden fish while a plain one would do
  function openShop(tab) {
    openPanel('Shells & Lines', [['sell', 'Sell'], ['buy', 'Gear'], ...X.shopTabs.map(t => [t.k, t.n])], tab, t => {
      const xt = X.shopTabs.find(x => x.k === t); if (xt) return xt.render();
      if (t === 'sell') {
        const extra = `<p class="small">🔥 <b>Wanted today, double price:</b> ${hotToday().map(thingName).join(', ')}</p>` + (window.NNFinds ? NNFinds.sellHTML() : '');
        if (!save.bag.length) return (extra ? '' : '<p>Your bag is empty. Go catch something!</p>') + extra;
        const keep = keepers(), spare = save.bag.length - keep.size, total = save.bag.reduce((a, it, i) => a + (keep.has(i) ? 0 : price(it)), 0);
        return extra + `<div class="btns" style="justify-content:space-between;align-items:center;margin:0 0 10px"><b>${save.bag.length}/${BAG_MAX} in bag</b><button class="btn p" data-sellall ${spare ? '' : 'disabled'}>${spare ? `Sell ${keep.size ? 'the other ' + spare : 'all'} · 🐚 ${total.toLocaleString()}` : 'Nothing spare to sell'}</button></div>` +
          (keep.size ? `<p class="small keepnote">🧺 Sell all keeps <b>${keep.size}</b> for you: golden fish, and one of each kind the museum still needs. You can still sell those one at a time.</p>` : '') +
          save.bag.map((it, i) => `<div class="row">${portraitTag(it.f, 72, it.g)}<div class="grow"><b>${fishName(it)}</b><small>${it.cm} cm${save.museum.includes(it.f) ? '' : ' · 🏛️ museum needs one'}${hotToday().includes(it.f) ? ' · 🔥 wanted' : ''}${X.sizeNote ? X.sizeNote(it) : ''}</small></div><button class="btn" data-sell="${i}">🐚 ${price(it).toLocaleString()}</button></div>`).join('');
      }
      const next = RODS[save.rod + 1];
      const alone = NET ? NET.count() === 0 : true; const c = G.clock || clock();
      return `<div class="sec">Bait</div><div class="row"><div class="grow"><b>Wriggly bait</b><small>Scatter near the water: draws fish and raises rare odds for a minute. You have ${save.bait}.</small></div><button class="btn" data-bait="1" ${save.shells < BAIT_PRICE ? 'disabled' : ''}>1 · 🐚 ${BAIT_PRICE}</button><button class="btn" data-bait="5" ${save.shells < BAIT_PRICE * 5 - 10 ? 'disabled' : ''}>5 · 🐚 ${BAIT_PRICE * 5 - 10}</button></div>
        <div class="row"><div class="grow"><b>Crab pot</b><small>Drop it in any water, come back in a while and see what crawled in. You own ${save.potN} of 3.</small></div><button class="btn" data-pot ${save.potN >= 3 || save.shells < 400 ? 'disabled' : ''}>${save.potN >= 3 ? 'Got 3' : '🐚 400'}</button></div>
        <div class="sec">Rods</div>${RODS.map((r, i) => `<div class="row"><div class="grow"><b>${r.name}${i === save.rod ? ' (using)' : ''}</b><small>${r.blurb}</small></div>${save.rods.includes(i) ? (i === save.rod ? '<span class="tag2">Equipped</span>' : `<button class="btn" data-equip="${i}">Use</button>`) : i === save.rod + 1 || (next && i === Math.max(...save.rods) + 1) ? `<button class="btn p" data-rod="${i}" ${save.shells < r.price ? 'disabled' : ''}>🐚 ${r.price.toLocaleString()}</button>` : '<span class="tag2">Later</span>'}</div>`).join('')}
        <div class="sec">Magic</div><div class="row"><div class="grow"><b>Hourglass Spell</b><small>${alone ? `Skip ahead to ${PART_NAME[partOf((c.hour + msToNextPart(c) / DAY_MS * 24) % 24)]}. Only works when you're alone on the island.` : 'The spell won\u2019t take while family are on the island.'}</small></div><button class="btn" data-spell ${!alone || save.shells < SPELL_PRICE ? 'disabled' : ''}>🐚 ${SPELL_PRICE}</button></div>`;
    }, (e, rerender) => {
      const xt = X.shopTabs.find(x => x.k === X.panelTab()); if (xt) { xt.click(e, rerender); return; }
      const d = e.target.closest('button'); if (!d) return; const ds = d.dataset;
      if (ds.pot !== undefined && save.potN < 3 && save.shells >= 400) { save.shells -= 400; save.potN++; AU.sfx('coin'); writeSave(); rerender(); toast('A crab pot! Face any water and tap the 🧺 button to drop it.', 3600); }
      if (ds.fsell !== undefined || ds.fsellall !== undefined) { NNFinds.sell(ds.fsell); rerender(); return; }
      if (ds.sell !== undefined) { const it = save.bag[+ds.sell]; if (!it) return; const why = careWhy(it); if (why.length && !sure(d, `Sell? It\u2019s ${why.join(' and ')}`)) return;
        save.bag.splice(+ds.sell, 1); save.shells += price(it); AU.sfx('coin'); writeSave(); rerender(); return; }
      if (ds.sellall !== undefined) { const keep = keepers(), n = save.bag.length - keep.size, tot = save.bag.reduce((a, it, i) => a + (keep.has(i) ? 0 : price(it)), 0); if (!n) return;
        if (!sure(d, `Sell ${n} fish for 🐚 ${tot.toLocaleString()}?`)) return;
        save.bag = save.bag.filter((it, i) => keep.has(i)); save.shells += tot; AU.sfx('coin'); writeSave(); rerender(); toast(`Sold ${n} for 🐚 ${tot.toLocaleString()}.${keep.size ? ` Kept ${keep.size}: golden, or new to the museum.` : ''}`, 3600); return; }
      if (ds.bait) { const n = +ds.bait, cost = n === 5 ? BAIT_PRICE * 5 - 10 : BAIT_PRICE; if (save.shells >= cost) { save.shells -= cost; save.bait += n; AU.sfx('coin'); writeSave(); rerender(); } }
      if (ds.rod) { const i = +ds.rod; if (save.shells >= RODS[i].price) { save.shells -= RODS[i].price; save.rods.push(i); save.rod = i; A.setRodLook(me, i); AU.sfx('rare'); writeSave(); rerender(); toast(`New rod: ${RODS[i].name}!`);
        if (window.ONLINE) ONLINE.event('rod', { name: RODS[i].name, level: i }); } }
      if (ds.equip) { save.rod = +ds.equip; A.setRodLook(me, save.rod); writeSave(); rerender(); }
      if (ds.spell !== undefined) { if (NET && NET.count() > 0) return; save.shells -= SPELL_PRICE; const c = clock(); save.clockOffset = (save.clockOffset || 0) + msToNextPart(c); offsetLive = save.clockOffset; writeSave(); AU.sfx('chime'); closeAll();
        G.flash = 1; toast(`✨ The hourglass spins… it's now ${PART_NAME[clock().part]}.`); }
    });
  }

  /* ---------- Odalie & the museum ---------- */
  function talkOdalieOutside() { say('Odalie', chat('odalie', save.museum.length + save.museumF.length ? `Welcome back! ${save.museum.length} fish and ${save.museumF.length} curiosities in our collection, thanks to you. Do come in.` : 'Oh! A visitor. I am Odalie, keeper of the island museum. Bring me fish, shells, bugs, sea creatures and treasures we don\u2019t have yet and I\u2019ll give them a lovely home.'), [{ t: 'Go inside', p: true, go: () => enter('museum') }, { t: 'Later' }], odalie); }
  function tour() { if (window.NNTour) NNTour.museum(0, 'Welcome to the tour! Use the arrows to walk on.'); }
  function talkOdalie() {
    const can = [...new Set(save.bag.filter(it => !save.museum.includes(it.f)).map(it => it.f))];
    const canF = Object.keys(save.pack).filter(id => !save.museumF.includes(id));
    const nF = Object.keys(FINDS).length, all = can.length + canF.length;
    if (!all) { say('Odalie', chat('odalieIn', save.museum.length >= FISH.length && save.museumF.length >= nF ? 'The collection is complete. Simply marvellous. Thank you, truly.' : `We have ${save.museum.length} of ${FISH.length} fish and ${save.museumF.length} of ${nF} curiosities: shells, bugs, sea creatures and treasures. Bring me anything we don't have yet!`), [{ t: 'Take the tour', p: true, go: tour }, { t: 'Fish journal', go: () => openJournal() }, { t: 'Bye' }], odalieIn); return; }
    say('Odalie', chat('odalieIn', `Ooh, you have ${all === 1 ? 'something' : all + ' things'} we don't have yet!`), [{ t: 'Donate', p: true, go: () => openDonate() }, { t: 'Take the tour', go: tour }, { t: 'Not now' }], odalieIn);
  }
  function openDonate() {
    openPanel('Donate to the museum', null, null, () => { const ids = [...new Set(save.bag.filter(it => !save.museum.includes(it.f)).map(it => it.f))], fids = Object.keys(save.pack).filter(id => !save.museumF.includes(id));
      return (ids.map(id => { const og = !!save.bag[plainFirst(id)].g; return `<div class="row">${portraitTag(id, 72, og)}<div class="grow"><b>${og ? '✨ Golden ' : ''}${BYID[id].name}</b><small>${INFO.waters[BYID[id].water]} · ${RAR[BYID[id].rarity - 1]}${og ? ' · your only one is golden' : ''}</small></div><button class="btn p" data-don="${id}">Donate</button></div>`; }).join('') +
        fids.map(id => `<div class="row">${findTag(id, 56)}<div class="grow"><b>${FINDS[id].name}</b><small>${NN_FINDINFO.kinds[FINDS[id].kind]} · ${RAR[FINDS[id].rarity - 1]}</small></div><button class="btn p" data-donf="${id}">Donate</button></div>`).join('')) || '<p>All donated. Thank you!</p>'; },
      (e, rerender) => { const b = e.target.closest('[data-don],[data-donf]'); if (!b) return; if (b.dataset.don) { const i = plainFirst(b.dataset.don); if (i >= 0 && save.bag[i].g && !sure(b, 'Give your golden one?')) return; donate(b.dataset.don); } else donateF(b.dataset.donf); });
  }
  function donateF(id) {
    if (!save.pack[id] || save.museumF.includes(id)) return; const f = FINDS[id];
    if (--save.pack[id] <= 0) delete save.pack[id]; save.museumF.push(id); writeSave(); X.emit('donated'); AU.sfx('donate'); museumRoom && museumRoom.setFinds(save.museumF, FINDS);
    const kindAll = Object.values(FINDS).filter(x => x.kind === f.kind), done = kindAll.every(x => save.museumF.includes(x.id));
    if (window.ONLINE) ONLINE.event('donate', { count: save.museum.length + save.museumF.length, wing: done ? NN_FINDINFO.kinds[f.kind] : null, total: FISH.length + Object.keys(FINDS).length });
    if (save.museum.length + save.museumF.length >= 60 && !save.gifts.bust) { save.gifts.bust = 1; setTimeout(() => X.giveDecor('f_museum_bust'), 2500); }
    const more = save.bag.some(it => !save.museum.includes(it.f)) || Object.keys(save.pack).some(k => !save.museumF.includes(k));
    closeAll(); say('Odalie', `The ${f.name}! ${f.fact}${done ? ` And that completes our ${NN_FINDINFO.kinds[f.kind]} cabinet!` : ''}`, more ? [{ t: 'Donate more', p: true, go: openDonate }, { t: 'Lovely' }] : [{ t: 'Lovely', p: true }], odalieIn);
  }
  function donate(id) {
    const i = plainFirst(id); if (i < 0 || save.museum.includes(id)) return;
    save.bag.splice(i, 1); save.museum.push(id); writeSave(); X.emit('donated'); AU.sfx('donate');
    const f = BYID[id]; museumRoom && museumRoom.setFish(save.museum, BYID);
    const wingTotal = FISH.filter(x => x.water === f.water).length, wingHave = save.museum.filter(x => BYID[x].water === f.water).length;
    if (window.ONLINE) ONLINE.event('donate', { fish: f, count: save.museum.length + save.museumF.length, wing: wingHave === wingTotal ? INFO.waters[f.water] : null, total: FISH.length + Object.keys(FINDS).length });
    if (save.museum.length + save.museumF.length >= 60 && !save.gifts.bust) { save.gifts.bust = 1; setTimeout(() => X.giveDecor('f_museum_bust'), 2500); }
    const more = save.bag.some(it => !save.museum.includes(it.f)) || Object.keys(save.pack).some(k => !save.museumF.includes(k));
    closeAll(); say('Odalie', `The ${f.name}! ${f.fact}${wingHave === wingTotal ? ` And that completes the ${INFO.waters[f.water]} wing!` : ''}`, more ? [{ t: 'Donate more', p: true, go: openDonate }, { t: 'Lovely' }] : [{ t: 'Lovely', p: true }], odalieIn);
  }

  /* ---------- your nook ---------- */
  async function openVisit() {
    if (!window.ONLINE) { say('Signpost', 'Visiting family works when you play from Hearthside.', []); return; }
    openPanel('Visit family', null, null, () => '<p>Looking up nooks…</p>', () => {});
    let rows = []; try { rows = await ONLINE.nooks(); } catch (e) {}
    const others = rows.filter(r => r.user_id !== ONLINE.myId());
    $('pBody').innerHTML = (G.visiting ? '<div class="row"><div class="grow"><b>Go home</b></div><button class="btn p" data-home>Home</button></div>' : '') +
      (others.length ? others.map((r, i) => `<div class="row"><div class="grow"><b>${esc(r.name)}'s Nook</b><small>✨ ${r.charm || 0} charm · ${NNNook.fishCount(r.nook)} fish on display</small></div><button class="btn p" data-v="${i}">Visit</button></div>`).join('') : '<p>No one else has set up their nook yet.</p>');
    $('pBody').onclick = e => { const b = e.target.closest('button'); if (!b) return; closeAll();
      if (b.dataset.home !== undefined) { enter('nook'); return; }
      const r = others[+b.dataset.v]; enter('nook', { visit: { id: r.user_id, name: r.name, nook: r.nook } }); };
  }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  /* ---------- villagers & their requests ---------- */
  function requestFor(v) {
    const day = G.clock.day; let r = save.requests[v.id];
    if (!r || (r.done && r.day !== day) || (!r.done && day - r.day > 2)) {
      const easy = !!(window.NNChatter && NNChatter.easy(v.id)), near = f => !easy || (f.rarity <= 2 && ['pond', 'river', 'sea'].includes(f.water));   // first favours are for things close to home
      const pool0 = FISH.filter(f => f.rarity <= 3 && f.rod <= save.rod && f.seasons.includes(G.clock.season) && !f.weather && !f.need && f.water !== 'open'), pool = pool0.some(near) ? pool0.filter(near) : pool0;
      const seed = day * 97 + v.id.length * 13 + v.id.charCodeAt(0), fpool = Object.values(FINDS).filter(x => x.rarity <= 2 && !x.weather && x.seasons.includes(G.clock.season) && (easy ? x.where === 'beach' && x.kind === 'shell' : ['beach', 'tidepool', 'flowers', 'trees', 'water', 'grass', 'lights', 'ground', 'rocks', 'logs', 'pondtop', 'rockpool', 'bank'].includes(x.where)));
      const wantFind = fpool.length && hash32(seed + 5) < .4, f = wantFind ? fpool[Math.floor(hash32(seed) * fpool.length)] : pool[Math.floor(hash32(seed) * pool.length)];
      if (!f) return null; r = save.requests[v.id] = { f: f.id, day, done: false }; writeSave();
    }
    return r;
  }
  function whenHint(f) { const parts = f.parts === 'any' ? 'any time' : f.parts.map(p => PART_NAME[p].toLowerCase()).join(' or '); const way = { fly: ' (with a fly rod)', ice: ' (through the ice)', lantern: ' (by lantern light)' }[f.need] || ''; return `in the ${INFO.waters[f.water]}, ${parts}${way}`; }
  function talkVillager(n) {
    const v = n.v; if (window.NNSocial && NNSocial.meet(v, n)) return; const hi = chat(v.id, v.hello);
    const vn = window.NNSocial ? `${v.name} ${NNSocial.heartStr(v.id)}` : v.name, tipTx = window.NNSocial ? NNSocial.tip(v) : '';
    const r = requestFor(v); if (!r) { say(vn, hi + tipTx, [], n); return; }
    if (FINDS[r.f]) { const f = FINDS[r.f], reward = Math.round(f.price * 2 + 80);
      if (r.done) { say(vn, `Thank you again for the ${f.name}! It\u2019s on my windowsill.`, [{ t: 'OK', p: true }, { t: 'Gift set', go: () => openSet(v) }], n); return; }
      if (save.pack[r.f]) { say(vn, `Is that a ${f.name}?! I\u2019ve been hoping for one! Could I have it? I\u2019ll give you 🐚 ${reward}, some bait and a little gift.`, [{ t: 'Give it', p: true, go: () => { if (--save.pack[r.f] <= 0) delete save.pack[r.f]; save.shells += reward; save.bait += 2; r.done = true; writeSave(); AU.sfx('coin'); setGift(v, n); } }, { t: 'Not yet' }], n); return; }
      say(vn, `${hi} I\u2019d love a ${f.name}. Look ${window.NNFinds ? NNFinds.whereText(f) : 'around the island'}.${tipTx}`, [{ t: 'OK', p: true }, { t: 'Gift set', go: () => openSet(v) }], n); return; }
    const f = BYID[r.f]; if (!f) { delete save.requests[v.id]; say(vn, hi, [], n); return; }
    if (r.done) { say(vn, `Thank you again for the ${f.name}! ${v.kind === 'turtle' ? 'Slow and steady, friend.' : 'You\u2019re the best!'}`, [{ t: 'OK', p: true }, { t: 'Gift set', go: () => openSet(v) }], n); return; }
    const has = plainFirst(r.f);
    if (has >= 0) { const reward = Math.round(f.price * 1.6 + 60), og = !!save.bag[has].g;
      say(vn, `Is that a ${f.name}?! I've been hoping for one! Could I have it? I'll give you 🐚 ${reward}, some bait and a little gift.${og ? '\n(Your only one is a golden one. A plain one would make me just as happy!)' : ''}`, [{ t: og ? 'Give my golden one' : 'Give it', p: !og, go: () => { const k = plainFirst(r.f); if (k < 0) return; save.bag.splice(k, 1); save.shells += reward; save.bait += 2; r.done = true; writeSave(); AU.sfx('coin'); setGift(v, n); } }, { t: 'Not yet' }], n);
      return; }
    say(vn, `${hi} I'd love a ${f.name}. I hear they turn up ${whenHint(f)}.${tipTx}`, [{ t: 'OK', p: true }, { t: 'Gift set', go: () => openSet(v) }], n);
  }
  /* Each islander has a gift set of their own. Every request you fulfil earns one piece you don't have yet, picked at random;
     since an islander asks for one thing a day, that is one piece per islander per day. save.setGot lists the pieces. */
  const SETS = {
    pip: { name: 'Lily Pond', hat: 'lily', decor: ['f_pip_lilyrug', 'f_pip_toadstool', 'f_pip_reedlamp', 'f_pip_fountain', 'f_pip_fireflies', 'w_pip_cattails'] },
    marigold: { name: 'Sunny Garden', hat: 'sunflower', decor: ['f_mar_cart', 'f_mar_sunflower', 'f_mar_bench', 'f_mar_blanket', 'f_mar_cans', 'w_mar_pressed'] },
    tuck: { name: 'Old Mariner', hat: 'souwester', decor: ['f_tuck_chest', 'f_tuck_scope', 'f_tuck_bottle', 'f_tuck_barrel', 'f_tuck_anchor', 'w_tuck_wheel'] } };
  const setOf = v => SETS[v.id] || SETS[v.name.toLowerCase()];
  function setPieces(v) { const s = setOf(v); if (!s) return []; const D = (window.NN_DECORINFO || {}).byId || {};
    return [{ k: 'hat:' + s.hat, name: (A.WEAR.hat.find(h => h.id === s.hat) || {}).name || 'Hat', hat: s.hat }, ...s.decor.filter(id => D[id]).map(id => ({ k: id, name: D[id].name, decor: id }))]; }
  function setGift(v, n) {
    X.emit('helped', v);
    const s = setOf(v), all = setPieces(v), left = all.filter(p => !save.setGot.includes(p.k));
    if (!s || !left.length) { save.shells += 150; writeSave(); say(v.name, 'Yay! Thank you thank you! You already have everything I make, so here are some extra shells. 🐚 150', [], n); return; }
    const p = left[Math.floor(Math.random() * left.length)]; save.setGot.push(p.k);
    if (p.hat) { if (!save.wear.includes(p.k)) save.wear.push(p.k); } else save.decor[p.decor] = (save.decor[p.decor] || 0) + 1;
    const done = left.length === 1; if (done) save.shells += 500; writeSave(); AU.sfx('rare');
    if (done && window.ONLINE) ONLINE.event('set', { who: v.name, set: s.name });
    say(v.name, `Yay! Thank you thank you! I ${p.hat ? 'made' : 'saved'} this for you: ${/^[AEIOU]/.test(p.name) ? 'an' : 'a'} ${p.name}! ${p.hat ? 'Find it under Menu, Me.' : 'It\u2019s waiting in your nook.'}\n${done ? `🎉 That\u2019s my whole ${s.name} set! Here are 🐚 500 too.` : `That\u2019s ${all.length - left.length + 1} of ${all.length} from my ${s.name} set. Bring what I ask for tomorrow and there\u2019ll be another.`}`, [{ t: 'Thank you!', p: true }, { t: 'See the set', go: () => openSet(v) }], n);
  }
  function openSet(v) { const s = setOf(v), all = setPieces(v), got = all.filter(p => save.setGot.includes(p.k)).length;
    openPanel(`${v.name}\u2019s ${s.name} set`, null, null, () => `<p>${v.name} gives you one piece, picked at random, each time you bring what ${v.name} asks for. That is one a day. ${got >= all.length ? '<b>You have the whole set!</b>' : `<b>${got} of ${all.length}</b> so far.`}</p>` +
      all.map(p => { const has = save.setGot.includes(p.k); return `<div class="row${has ? '' : ' locked'}">${p.decor && window.NNNook ? `<img class="th${has ? '' : ' unk'}" data-thumb="${p.decor}" width="56" height="56" alt="">` : `<span class="seticon">${has ? '👒' : '❔'}</span>`}<div class="grow"><b>${has ? p.name : '???'}</b><small>${has ? (p.hat ? 'Hat · wear it under Menu, Me' : 'For your nook · place it with the 🛠 button at home') : p.hat ? 'A hat' : p.decor[0] === 'w' ? 'Something for the wall' : 'Something for the floor'}</small></div><b>${has ? '✅' : ''}</b></div>`; }).join(''), () => {}); }
  function requestsCheck(id) { for (const v of VILLAGERS) { const r = save.requests[v.id]; if (r && !r.done && r.f === id) { toast(`${v.name} was hoping for a ${thingName(r.f)}!`, 2600); return; } } }

  /* ---------- weekly tourney ---------- */
  function weekIdx() { return Math.floor((Date.now() - 345600000) / 604800000); }
  /* Weeks up to PIN_WEEK pick from the first 136 fish only, so the tourney already running did not change when the eighth pass added species. */
  const PIN_WEEK = 2974, PIN_N = 136;
  function tourneyFish(w) { const pool = (w <= PIN_WEEK ? FISH.slice(0, PIN_N) : FISH).filter(f => f.id !== BIG_ID && f.rarity >= 1 && f.rarity <= 3 && !f.weather && f.rod <= 1 && !f.need && f.water !== 'open'); return pool[Math.floor(hash32(w * 7919 + 11) * pool.length)]; }
  function tourneyCatch(f, cm) {
    const w = weekIdx(), tf = tourneyFish(w); if (!tf || tf.id !== f.id) return;
    const t = save.tourney; if (t.week !== w) { t.week = w; t.best = 0; }
    if (cm > t.best) { t.best = cm; writeSave(); toast(`Tourney: new best ${tf.name}, ${cm} cm!`, 2800); if (window.ONLINE) ONLINE.event('tourney', { board: 'tw-' + w, cm, fish: f }); }
  }
  function openTourneyHTML() {
    const w = weekIdx(), tf = tourneyFish(w), mine = save.tourney.week === w ? save.tourney.best : 0;
    const end = new Date((w + 1) * 604800000 + 345600000); const days = Math.max(0, Math.ceil((end - Date.now()) / 86400000));
    return `<div class="detail">${portraitTag(tf.id, 180)}<div class="info"><b style="font-size:20px">Biggest ${tf.name}</b><br>Find it ${whenHint(tf)}.<br>Your best: <b>${mine ? mine + ' cm' : 'none yet'}</b><br><small>Ends in ${days} day${days === 1 ? '' : 's'}.</small></div></div><div class="sec">Family standings</div><div id="tBoard">${window.ONLINE ? 'Loading…' : '<p class="dim">Play from Hearthside to compete with family.</p>'}</div>`;
  }
  async function tourneyLoad(board, unit) {
    if (!window.ONLINE) return; let rows = []; try { rows = await ONLINE.board(board); } catch (e) {}
    const el = $('tBoard'); if (el) el.innerHTML = rows.length ? `<table class="board">${rows.map((r, i) => `<tr><td>${['🥇', '🥈', '🥉'][i] || i + 1}</td><td>${esc(r.profiles ? r.profiles.display : r.hero)}</td><td style="text-align:right"><b>${r.value} ${unit}</b></td></tr>`).join('')}</table>` : '<p class="dim">Nothing yet. Be the first!</p>';
  }
  function openBoard(tab) { if (window.NNTown) NNTown.openBoard(tab); else { openPanel('Weekly Tourney', null, null, openTourneyHTML, () => {}); tourneyLoad('tw-' + weekIdx(), 'cm'); } }

  /* ================= panels ================= */
  function portraitTag(id, px, gold) { return `<canvas data-portrait="${id}" data-px="${px}" ${gold ? 'data-gold="1"' : ''} width="${px}" height="${Math.round(px * .6)}"></canvas>`; }
  function findTag(id, px) { return `<canvas data-find="${id}" data-px="${px}" width="${px}" height="${px}"></canvas>`; }
  function paintPortraits(root) {
    root.querySelectorAll('canvas[data-portrait]').forEach(c => { const f = BYID[c.dataset.portrait]; if (!f || !window.NNFishArt) return;
      try { const p = NNFishArt.portrait(f, +c.dataset.px, !!c.dataset.gold); c.width = p.width; c.height = p.height; c.getContext('2d').drawImage(p, 0, 0); } catch (e) {} });
    root.querySelectorAll('canvas[data-find]').forEach(c => { const f = FINDS[c.dataset.find]; if (!f || !window.NNFindArt) return;
      try { const p = NNFindArt.portrait(f, +c.dataset.px * 2); c.width = p.width; c.height = p.height; c.style.width = c.dataset.px + 'px'; c.style.height = c.dataset.px + 'px'; c.getContext('2d').drawImage(p, 0, 0); } catch (e) {} });
    if (window.NNNook) NNNook.paintThumbs(root);
  }
  function openPanel(title, tabs, tab, render, onclick) {
    $('pTitle').textContent = title; const tb = $('pTabs'); tb.innerHTML = '';
    let cur = tab; X.cur = { title, tab: cur };
    const rerender = () => { X.cur.tab = cur; $('pBody').innerHTML = render(cur); paintPortraits($('pBody')); $('shells').textContent = '🐚 ' + save.shells.toLocaleString(); };
    if (tabs) tabs.forEach(([k, n]) => { const b = document.createElement('button'); b.textContent = n; b.classList.toggle('on', k === cur); b.onclick = () => { cur = k; tb.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); AU.sfx('ui'); rerender(); }; tb.appendChild(b); });
    rerender(); $('pBody').onclick = e => onclick(e, rerender); X.rerender = rerender; $('panel').classList.add('on'); $('pBody').scrollTop = 0;
  }
  $('pClose').onclick = () => { AU.sfx('ui'); $('panel').classList.remove('on'); };
  $('panel').addEventListener('pointerdown', e => { if (e.target === $('panel')) $('panel').classList.remove('on'); });

  function openMenu(tab) {
    openPanel('Menu', [['bag', 'Bag'], ['journal', 'Fish'], ...X.menuTabs.map(t => [t.k, t.n]), ['say', 'Say'], ['settings', 'Settings']], tab || 'bag', t => {
      const xt = X.menuTabs.find(x => x.k === t); if (xt) return xt.render();
      if (t === 'bag') return `<p><b>${save.bag.length}/${BAG_MAX}</b> fish · 🪱 ${save.bait} bait · ${RODS[save.rod].name}</p>` + (save.bag.length ? `<div class="grid">${save.bag.map((it, i) => `<div class="cell rar${BYID[it.f].rarity}${it.g ? ' gold' : ''}">${portraitTag(it.f, 92, it.g)}${fishName(it)}<span class="stars">${"★".repeat(BYID[it.f].rarity)}</span><small>${it.cm} cm</small><button class="btn rel" data-rel="${i}">Release</button></div>`).join('')}</div>` : '<p class="dim">Empty. Cast a line near any water!</p>') + (window.NNFinds ? NNFinds.packHTML() : '');
      if (t === 'journal') return journalHTML();
      if (t === 'say') return sayHTML();
      const st = AU.state();
      return `<div class="toggle">Music <button class="btn" data-set="music">${st.music ? 'On' : 'Off'}</button></div><div class="toggle">Sound <button class="btn" data-set="sound">${st.sound ? 'On' : 'Off'}</button></div>
        <div class="toggle">Corner map <button class="btn" data-set="map">${document.body.classList.contains('nomap') ? 'Off' : 'On'}</button></div>
        <div class="toggle"><span>Quiet island<small class="tsub">Hides family news and the "on the island" strip</small></span> <button class="btn" data-set="quiet">${document.body.classList.contains('quiet') ? 'On' : 'Off'}</button></div>
        <div class="toggle">Camera <span><button class="btn" data-set="zin">Closer</button> <button class="btn" data-set="zout">Further</button></span></div>
        <div class="toggle">Graphics <button class="btn" data-set="q">${quality === 'high' ? 'Pretty' : 'Fast'}</button></div>
        <p class="small dim">${save.stats.caught} fish caught · ${save.museum.length}/${FISH.length} in the museum · ${Object.keys(save.journal).length} species found</p>
        <div class="btns" style="justify-content:flex-start">${canFeedback() ? '<button class="btn" data-feedback>💌 Send feedback</button>' : ''}<button class="btn onl" data-hub>Back to Hearthside</button></div>`;
    }, (e, rerender) => {
      const xt = X.menuTabs.find(x => x.k === X.cur.tab); if (xt) { xt.click(e, rerender); return; }
      const b = e.target.closest('button,.cell'); if (!b) return; const d = b.dataset;
      if (d.rel !== undefined) { const it0 = save.bag[+d.rel]; if (!it0) return; const why = careWhy(it0, true); if (!sure(b, why.length ? `Sure? It\u2019s ${why.join(', ')}` : 'Sure?')) return;
        const it = save.bag.splice(+d.rel, 1)[0]; AU.sfx('splash'); toast(`Released the ${BYID[it.f].name}.`); writeSave(); rerender(); }
      if (d.set === 'music') { AU.music(!AU.state().music); rerender(); }
      if (d.set === 'sound') { AU.sound(!AU.state().sound); rerender(); }
      if (d.set === 'map') { const off = document.body.classList.toggle('nomap'); localStorage.setItem('nibblenook-map', off ? 'off' : 'on'); rerender(); }
      if (d.set === 'quiet') { const on = document.body.classList.toggle('quiet'); localStorage.setItem('nibblenook-quiet', on ? 'on' : 'off'); if (on) $('news').classList.remove('on'); rerender(); }
      if (d.set === 'zin' || d.set === 'zout') { setZoom(G.camD + (d.set === 'zin' ? -2 : 2)); toast(G.camD <= 11 ? 'As close as it goes.' : G.camD >= 38 ? 'As far as it goes.' : 'Camera moved. Pinch with two fingers works too.'); }
      if (d.set === 'q') { quality = quality === 'high' ? 'low' : 'high'; localStorage.setItem('nibblenook-quality', quality); applyQuality(); rerender(); }
      if (d.feedback !== undefined) { feedback(); return; }
      if (d.hub !== undefined) { writeSave(true); window.ONLINE && ONLINE.exit(); }
      if (d.j) showFishDetail(d.j);
      if (d.say) { sayIt(d.say); $('panel').classList.remove('on'); }
    });
  }
  function journalHTML() {
    const n = Object.keys(save.journal).length;
    const jump = `<div class="jchips">${Object.keys(INFO.waters).map(w => { const all = FISH.filter(f => f.water === w); return `<button class="jchip" onclick="document.getElementById('jw-${w}').scrollIntoView({behavior:'smooth',block:'start'})">${INFO.waters[w]} <small>${all.filter(f => save.journal[f.id]).length}/${all.length}</small></button>`; }).join('')}</div>`;
    const byWater = Object.keys(INFO.waters).map(w => `<div class="sec" id="jw-${w}">${INFO.waters[w]}</div><div class="grid">${FISH.filter(f => f.water === w).map(f => { const j = save.journal[f.id];
      return `<div class="cell ${j ? 'rar' + f.rarity : 'unk'}${j && j.gold ? ' gold' : ''}" data-j="${f.id}">${!j && isOut(f) ? '<span class="now">✨</span>' : ''}${save.museum.includes(f.id) ? '<span class="tick">🏛️</span>' : ''}${X.medalTag ? X.medalTag(f.id) : ''}${portraitTag(f.id, 92)}${j ? `${f.name}<span class="stars">${'★'.repeat(f.rarity)}</span>` : '???'}</div>`; }).join('')}</div>`).join('');
    return `<p><b>${n}/${FISH.length}</b> species found · <b>${Object.values(save.journal).filter(j => j.gold).length}</b> golden · 🏛️ = donated · ✨ = new to you and around right now · gold frame = you've caught a golden one</p>${jump}${byWater}`;
  }
  function openJournal() { openMenu('journal'); }
  function showFishDetail(id) {
    const f = BYID[id], j = save.journal[id];
    const parts = f.parts === 'any' ? 'Any time' : f.parts.map(p => PART_NAME[p]).join(', ');
    const seasons = f.seasons.length === 4 ? 'All year' : f.seasons.map(s => INFO.seasons[s]).join(', ');
    $('pBody').innerHTML = `<button class="btn" data-back>← Back</button><div class="detail" style="margin-top:10px">${portraitTag(id, 180)}<div class="info">${j ? `<b style="font-size:20px">${f.name}</b><br>` : '<b style="font-size:20px">???</b><br>'}
      <span class="tag2 r${f.rarity}">${RAR[f.rarity - 1]}</span><span class="tag2">${INFO.waters[f.water]}</span>${j ? `<span class="tag2">${seasons}</span><span class="tag2">${parts}</span>${f.weather ? `<span class="tag2">${f.weather.map(w => WX_ICON[w] + ' ' + w).join(', ')}</span>` : ''}<span class="tag2">${RODS[f.rod].name}+</span><br>
      Caught: <b>${j.n}</b>${j.gold ? ` · Golden: <b>✨ ${j.gold}</b>` : ''} · Biggest: <b>${j.best} cm</b> · Smallest: <b>${j.small || j.best} cm</b>${X.medalNote ? X.medalNote(id) : ''}<br>First caught: <b>${new Date(j.first).toLocaleDateString()}</b> · Sells for 🐚 ${f.price}<br>${save.museum.includes(id) ? '🏛️ In the museum' : 'Not donated yet'}<p class="small">${f.fact}</p>` : '<p>Not caught yet. Try fishing here at different times, seasons and weather.</p>'}</div></div>`;
    paintPortraits($('pBody')); const c = $('pBody').querySelector('canvas'); if (c && !j) c.style.filter = 'brightness(0) opacity(.35)';
    $('pBody').querySelector('[data-back]').onclick = () => { $('pBody').innerHTML = journalHTML(); paintPortraits($('pBody')); };
  }

  /* ================= live family play ================= */
  const peerViews = new Map();
  function sayHTML() { return `<p>Say something to family nearby:</p><div class="grid">${SAYS.map(s => `<button class="cell" data-say="${esc(s)}" style="font-size:${s.length < 3 ? 26 : 14}px;padding:10px 4px">${esc(s)}</button>`).join('')}</div>`; }
  function openSay() { openMenu('say'); }
  function bubbleOn(av, text) { if (av.userData.bub) av.remove(av.userData.bub); const b = A.bubble(text); b.position.y = 3.3; av.add(b); av.userData.bub = b; av.userData.bubT = 4; }
  /* typed chat (the hub's box, NNNet.onChat): over the speaker's head. False = they couldn't be seen, so the hub shows it by its button. */
  function chatOver(m) {
    const p = m.me ? null : peerViews.get(m.id), av = m.me ? me : p && p.g; if (!av || !G.started) return false;
    if (av.userData.bub) av.remove(av.userData.bub); const b = A.speech(m.text); b.position.y = m.me ? 2.9 : 3.2; av.add(b); av.userData.bub = b; av.userData.bubT = Math.min(10, 4 + m.text.length * .07);
    if (m.me) { AU.sfx('pop'); return true; } if (p.area !== G.area) return false; AU.sfx('pop'); if (uiOpen()) return false;
    const v = new THREE.Vector3(av.position.x, av.position.y + 3, av.position.z).project(cam); return v.z < 1 && Math.abs(v.x) < .85 && Math.abs(v.y) < .9 && Math.hypot(av.position.x - G.px, av.position.z - G.pz) < 24;
  }
  /* where the typing bubble goes: just above your own head, in screen pixels */
  function headAt() { const v = new THREE.Vector3(me.position.x, me.position.y + 2.9, me.position.z).project(cam); return { x: (v.x + 1) / 2 * cv.clientWidth, y: (1 - v.y) / 2 * cv.clientHeight }; }
  function sayIt(text) { if (!SAYS.includes(text)) return; bubbleOn(me, text); AU.sfx('pop'); if (NET) NET.event('say', { text }); }
  function placePeer(p) { const sc = p.area === G.area ? G.scene : null; if (p.g.parent && p.g.parent !== sc) p.g.parent.remove(p.g); if (sc && p.g.parent !== sc) sc.add(p.g); }
  function peerView(id) {
    let p = peerViews.get(id); if (p) return p;
    const info = NET.peers().get(id) || {}; const g = A.avatar(A.paletteFor(id, info.pal)); const tag = A.label(info.name || 'Friend', { h: .38 }); tag.position.y = 2.95; g.add(tag); tags.push(tag);
    p = { id, g, tag, area: null, name: info.name, palKey: JSON.stringify(info.pal || 0) }; peerViews.set(id, p); return p;
  }
  function updatePeers(dt) {
    if (!NET || !NET.live()) return;
    NET.tick();
    for (const [id, info] of NET.peers()) {
      const st = info.state; if (!st) continue; const p = peerView(id);
      { const pk = JSON.stringify(info.pal || 0); if (pk !== p.palKey) { p.palKey = pk; const ng = A.avatar(A.paletteFor(id, info.pal)); ng.position.copy(p.g.position); ng.rotation.y = p.g.rotation.y; ng.add(p.tag); if (p.g.parent) { p.g.parent.add(ng); p.g.parent.remove(p.g); } A.free(p.g); p.g = ng; } }
      if (p.area !== st.a) { p.area = st.a; placePeer(p); p.g.position.set(st.x, st.y, st.z); }
      const g = p.g; g.position.x += (st.x - g.position.x) * Math.min(1, dt * 10); g.position.z += (st.z - g.position.z) * Math.min(1, dt * 10); g.position.y += (st.y - g.position.y) * Math.min(1, dt * 10);
      let dr = st.r - g.rotation.y; while (dr > Math.PI) dr -= 6.283; while (dr < -Math.PI) dr += 6.283; g.rotation.y += dr * Math.min(1, dt * 10);
      A.animate(g, dt, { speed: st.s, fishing: st.f, reel: st.re, bite: false, show: !!g.userData.held, net: st.n });
      if (A.setRodLook && g.userData.rodLv !== st.rl) { g.userData.rodLv = st.rl; A.setRodLook(g, st.rl || 0); }
      // their bobber
      if (st.b && p.area === G.area) { if (!p.bob) { p.bob = bobber.clone(); } if (p.bob.parent !== G.scene) G.scene.add(p.bob); p.bob.position.set(st.b[0], st.b[1], st.b[2]); }
      else if (p.bob && p.bob.parent) p.bob.parent.remove(p.bob);
      updateHeld(g, dt); if (g.userData.bub && (g.userData.bubT -= dt) < 0) { g.remove(g.userData.bub); g.userData.bub = null; }
    }
    for (const [id, p] of peerViews) if (!NET.peers().has(id)) { if (p.g.parent) p.g.parent.remove(p.g); if (p.bob && p.bob.parent) p.bob.parent.remove(p.bob); A.free(p.g); { const ti = tags.indexOf(p.tag); if (ti >= 0) tags.splice(ti, 1); } peerViews.delete(id); }
    const n = NET.count(); const ch = $('people'); ch.classList.toggle('on', n > 0); ch.textContent = n ? `🏝️ ${n} family member${n > 1 ? 's' : ''} on the island${buddyNear() ? ' · buddy bonus!' : ''}` : '';
    NET.send(X.mod('state', { a: G.area, x: +G.px.toFixed(2), y: +G.py.toFixed(2), z: +G.pz.toFixed(2), r: +G.ry.toFixed(2), s: +G.speed.toFixed(1), f: !!G.fish, re: !!(G.fish && G.fish.state === 'reel' && G.holding), rl: save.rod, n: G.netOut ? 1 : 0, bg: G.fish && G.fish.state === 'reel' && G.fish.target && G.fish.target.f.id === BIG_ID ? 1 : 0, hb: G.helpBig ? 1 : 0,
      b: G.fish && bobber.visible ? [+bobber.position.x.toFixed(2), +bobber.position.y.toFixed(2), +bobber.position.z.toFixed(2)] : null }));   // add-ons may add short flags with X.addMod('state', st => { st.k = 1; })
  }
  function netEvents(kind, id, d) {
    const p = peerViews.get(id) || (NET.peers().has(id) ? peerView(id) : null); const name = (NET.peers().get(id) || {}).name || 'Someone';
    if (kind === 'join') news(`${name} arrived on the island`);
    if (kind === 'leave') news(`${name} headed home`);
    if (kind === 'status') { X.emit('net', kind, null, d, ''); return; }
    if (!p) return;
    if (kind === 'say' && d && SAYS.includes(d.text)) { bubbleOn(p.g, d.text); if (p.area === G.area) AU.sfx('pop'); }
    if (kind === 'show' && d && BYID[d.f]) { showOff(p.g, BYID[d.f], !!d.g); if (p.area === G.area && Math.hypot(p.g.position.x - G.px, p.g.position.z - G.pz) < 25) news(`${name} caught a ${d.g ? '✨ golden ' : ''}${BYID[d.f].name} (${d.cm} cm)`); }
    X.emit('net', kind, p, d, name);
  }

  /* ================= map: small in the corner, large on tap or M ================= */
  let mapT = 0; if (localStorage.getItem('nibblenook-map') === 'off') document.body.classList.add('nomap');
  function toggleMap(v) { const b = document.body.classList, on = v === undefined ? !b.contains('mapbig') : v; if (on && G.area !== 'island') return; if (on !== b.contains('mapbig')) AU.sfx('ui'); b.toggle('mapbig', on); mapT = 0; }
  $('mini').onclick = () => toggleMap(true); $('mapX').onclick = () => toggleMap(false); $('bigCv').onclick = () => toggleMap(false);
  function updateMap(dt) {
    if (G.area !== 'island' || (mapT -= dt) > 0) return; mapT = .1; const big = document.body.classList.contains('mapbig'); if (!big && document.body.classList.contains('nomap')) return;
    const o = { season: G.clock.season, x: G.px, z: G.pz, ry: G.ry, folk: npcs.filter(n => n.scene === island).map(n => ({ x: n.g.position.x, z: n.g.position.z, name: n.name })), peers: [...peerViews.values()].filter(p => p.area === 'island').map(p => ({ x: p.g.position.x, z: p.g.position.z, name: p.name || 'Friend' })) };
    o.marks = []; for (const h of X.hooks.marks) h(o.marks, big);
    // the map no longer says how many uncaught kinds each water holds: the owner found it spoiled the suspense of hoping for a new one
    NNMap.draw($(big ? 'bigCv' : 'miniCv'), o, big);
  }

  /* ================= HUD ================= */
  function updateHUD() {
    const c = G.clock; $('clock').textContent = clockText(c); $('shells').textContent = '🐚 ' + save.shells.toLocaleString();
    const F = G.fish; let lab = 'Cast', dim = false, none = false, hint = '';
    document.body.classList.toggle('bite', !!(F && F.state === 'bite'));   // a strong picture cue for the bite: iPhones don't vibrate for web games
    if (F) { lab = F.state === 'reel' ? 'Reel!' : F.state === 'bite' ? 'Hook!' : F.state === 'cast' ? '…' : F.state === 'wait' ? 'Reel in' : 'Wait…'; if (F.state === 'reel') hint = F.tension > F.hi ? 'Too tight! Let go for a moment' : !G.holding && F.tension < F.lo + .06 ? (TOUCH ? 'Hold the button to reel' : 'Hold Space to reel') : ''; if (F.state === 'wait') hint = F.near ? 'A fish is looking…' : F.wait > 2.5 ? 'No fish near your bobber. Cast close to a shadow!' : ''; if (F.state === 'approach') hint = 'Here it comes… hold still'; if (F.state === 'nibble') hint = 'Nibbling… wait for the big tug!'; if (F.state === 'bite') hint = 'NOW!'; }
    else { const it = nearInteract(); if (it) { lab = it.label; if (it.label === 'Leave') hint = TOUCH ? 'The door. Tap Leave to go outside' : 'The door. Press E to go outside'; } else if (G.interior) { lab = ''; none = true; } else if (!facingWater()) { dim = true; if (G.area === 'island' && G.speed < .1 && nearWater()) hint = 'Turn to face the water to cast'; } }
    if (F && F.state === 'reel' && F.target && F.target.f.id === BIG_ID && G.bigMsg) hint = G.bigMsg;
    if (!F && !hint && G.area === 'island' && G.speed < .1 && !(G.fishCred >= 1) && !(G.baitT > 0) && nearWater() && !G.shadows.some(s => s.state === 'swim' && Math.hypot(s.x - G.px, s.z - G.pz) < 13)) hint = 'No fish here just now. Walk along the water to find more.';
    if (!F && !hint && G.bugHint && !(G.aim && G.aim.t > .22)) hint = G.bugHint;
    if (G.aim && (G.aim.t > .22 || G.aim.drag)) { lab = 'Let go!'; hint = G.aim.touch ? 'Slide your thumb to move the ring, let go to cast' : 'Let go when the ring is where you want it'; }
    else if (!F && !hint && !G.guide && G.area === 'island' && facingWater() && save.stats.caught < 3) hint = TOUCH ? 'Tap the water to cast there' : 'Tap Space to cast at the nearest fish';
    if (bAct.firstChild.textContent !== lab) bAct.firstChild.textContent = lab; bAct.classList.toggle('dim', dim); bAct.classList.toggle('none', none);
    if (uiOpen() || (G.guide && F && F.state !== 'reel' && F.state !== 'bite')) hint = '';   // not over a card or a chat, and not twice while the welcome's guide line is saying it
    if ($('hint').textContent !== hint) $('hint').textContent = hint;
    $('bBait').classList.toggle('on', G.area === 'island' && save.bait > 0 && (!!G.fish || facingWater()) && !(F && F.state === 'reel'));
    $('bBait').innerHTML = `🪱<b>${save.bait}</b>`;
    $('bSay').classList.toggle('on', !!(NET && NET.count() > 0));
    const ev = $('event'); if (ev.textContent !== (G.ev.label || '')) ev.textContent = G.ev.label || ''; ev.classList.toggle('on', !!G.ev.label && G.area === 'island');
    const lk = $('panel').classList.contains('on') && (X.cur.tab === 'me' || X.cur.tab === 'wear'); if (lk !== G.looking) { G.looking = lk; document.body.classList.toggle('looking', lk); }
  }
  let lastStatus = '';
  function statusNow() {
    if (!window.ONLINE) return; let s;
    if (G.area === 'museum') s = 'Nibble Nook · in the Museum'; else if (G.area.startsWith('nook')) s = 'Nibble Nook · at a nook';
    else { const w = G.fish ? G.fish.water : null; s = w ? `Nibble Nook · fishing at the ${INFO.waters[w]}` : 'Nibble Nook · wandering the island'; }
    if (G.netOut) s = 'Nibble Nook · chasing bugs'; if (G.deco) s = 'Nibble Nook · decorating the nook'; if (G.ev.derby && G.area === 'island') s = 'Nibble Nook · in the fishing derby';
    s = X.mod('status', s);   /* add-ons may reword the status line (voyage.js: out on the Open Sea) */
    if (s !== lastStatus) { lastStatus = s; ONLINE.setStatus(s); }
  }

  /* ================= main loop ================= */
  let last = performance.now(), statusT = 0, saveT = 0;
  function loop(now) {   // a frame that goes wrong is noted once and the picture is still drawn, so the game never just freezes
    requestAnimationFrame(loop); const S = window.NNSafe; if (S && S.lost) { last = now; return; }   // the 3D picture is gone for a moment: wait
    try { frame(now); } catch (e) { if (S) S.oops(e, 'frame'); try { R.render(G.scene, cam); } catch (_) {} }
  }
  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000); last = now; G.t += dt;
    // personal time offset only while alone; eases back with company
    const alone = !NET || NET.count() === 0;
    if (!alone && save.clockOffset) { save.clockOffset *= Math.exp(-dt / 2); if (save.clockOffset < 60000) save.clockOffset = 0; }
    offsetLive = save.clockOffset || 0;
    const c = G.clock = clock(); if (window.NNTown) G.ev = NNTown.events(c);
    if (G.started) {
      save.stats.playSec += dt; move(dt); updateFishing(dt); updateShadows(dt); updateNPCs(dt); updatePeers(dt); updateAim(dt); for (const h of X.hooks.update) try { h(dt, c); } catch (e) { if (window.NNSafe) NNSafe.oops(e, 'add-on'); } updateMap(dt); updateHUD();
      A.animate(me, dt, { speed: G.speed, fishing: !!G.fish, cast: G.fish && G.fish.state === 'cast' ? G.fish.t / .55 : null, reel: !!(G.fish && G.fish.state === 'reel' && G.holding), bite: !!(G.fish && G.fish.state === 'bite'), show: !!me.userData.held, net: G.netOut });
      updateHeld(me, dt); if (me.userData.bub && (me.userData.bubT -= dt) < 0) { me.remove(me.userData.bub); me.userData.bub = null; }
      if (G.baitT > 0) G.baitT -= dt;
      if ((statusT += dt) > 5) { statusT = 0; statusNow(); }
      if ((saveT += dt) > 30) { saveT = 0; writeSave(); }
    } else { G.yaw += dt * .05; }
    updateCamera(dt);
    // world environment
    Wd.setEnv({ hour: c.hour, season: c.season, weather: c.weather, meteor: !!G.ev.meteor, camD: C.d });
    const envr = Wd.update(dt, cam, { x: G.px, z: G.pz });
    if (G.interior) G.interior.update(dt, G.t);
    // sound scene
    let sea = 0, river = 0; if (G.area === 'island') { for (const [dx, dz] of [[0, 0], [6, 0], [-6, 0], [0, 6], [0, -6]]) { const w = Wd.waterAt(G.px + dx, G.pz + dz); if (w) { if (['sea', 'pier', 'deep', 'reef', 'cave', 'open'].includes(w.type)) sea += .2; else if (w.type !== 'pond' && w.type !== 'lake') river += .2; } }
      sea = Math.max(sea, clamp(1 - Wd.islandInland(G.px, G.pz) / 14, 0, 1) * .8); const fd = Math.hypot(G.px - Wd.fall.x, G.pz - Wd.fall.z); river = Math.max(river, clamp(1 - fd / 18, 0, 1)); }
    AU.setScene({ part: c.part, weather: c.weather, season: c.season, sea: clamp(sea, 0, 1), river: clamp(river, 0, 1), indoors: G.area !== 'island' });
    if (!window.NNSafe || NNSafe.draw(now)) R.render(G.scene, cam);   // skipped or slowed while a panel covers the view
  }
  Wd.onThunder = () => {};

  /* ================= boot ================= */
  async function boot() {
    let loaded = null;
    if (window.ONLINE) { try { loaded = await ONLINE.boot(); } catch (e) {} const id = ONLINE.myId && ONLINE.myId(); if (id) { G.me.id = id; G.me.name = ONLINE.myName(); } }
    else { try { loaded = JSON.parse(localStorage.getItem(LOCAL_KEY)); } catch (e) {} let lid = localStorage.getItem('nibblenook-localid'); if (!lid) { lid = 'local-' + Math.random().toString(36).slice(2, 9); localStorage.setItem('nibblenook-localid', lid); } G.me.id = lid + (sessionStorage.getItem('nn-tab') || (sessionStorage.setItem('nn-tab', Math.random().toString(36).slice(2, 5)), sessionStorage.getItem('nn-tab'))); }
    save = normalize(loaded); saveLoaded = true;
    offsetLive = save.clockOffset || 0;
    spawnMe(); spawnNPCs(); G.snapCam = true;
    Wd.myCabin.setStyle(save.cabin);
    Object.assign(X, { toast, news, wxIcon: (wx, part) => wx === 'sunny' && part === 'night' ? '🌙' : WX_ICON[wx] || '', say, openPanel, closeAll, closeDialog, writeSave, AU, Wd, A, NET, island, BYID, FISH, FINDS, RAR, RODS, INFO, hash32, clock, esc, portraitTag, paintPortraits, findTag, castTarget, okWater, REACH, peerViews, npcs, addNPC, enter, leave, weekIdx, partOf, DAY_MS, PARTS, PART_NAME, WX_ICON, WX_TABLE, pick, BAG_MAX, buzz, TOUCH, tags, cam, R, VILLAGERS, isOut, whenHint, openTourneyHTML, tourneyLoad, angTo, uiOpen, openMenu,
      hotToday, findPrice, thingName, requestsCheck, showOff, talkVillager, makeShadow, removeShadow, BIG_ID,
      catchFish, rollFish, rollSize, available, stopFishing, startCast, useBait, surfaceRing, SIZE, buddyNear, sure,
      giveDecor(id, n = 1, quiet) { const d = window.NN_DECORINFO && NN_DECORINFO.byId[id]; if (!d) return; save.decor[id] = (save.decor[id] || 0) + n; writeSave(); if (!quiet) { AU.sfx('rare'); toast(`🎁 New for your nook: ${d.name}!`, 3600); } },
      rebuildMe(preview) { const ng = A.avatar(A.paletteFor(G.me.id, preview || save.look)); ng.position.copy(me.position); ng.rotation.y = me.rotation.y; const par = me.parent; par.remove(me); A.free(me); par.add(ng); me = ng; A.setRodLook(me, save.rod); if (!preview) netInfo.pal = save.look; },
      postNook() { if (window.ONLINE) ONLINE.event('nook', { nook: save.nook, look: save.look, cabin: save.cabin, charm: NNNook.charm(save.nook) }); } });
    Object.defineProperty(X, 'save', { get: () => save }); Object.defineProperty(X, 'me', { get: () => me });
    for (const m of [window.NNNook, window.NNFinds, window.NNStyle, window.NNTown, window.NNTour, window.NNVoyage, window.NNSocial, window.NNProgress, window.NNChatter, window.NNAngling, window.NNTackle, window.NNKin, window.NNWays, window.NNSnorkel]) if (m && m.init) try { m.init(X); } catch (e) { if (window.NNSafe) NNSafe.oops(e, 'add-on start'); else console.error(e); }   // one add-on failing must not stop the rest
    if (NET) { netInfo.id = G.me.id; netInfo.name = G.me.name; netInfo.pal = save.look; netInfo.says = SAYS; netInfo.head = headAt; NET.onChat = chatOver; NET.start(netInfo); NET.on(netEvents); }
    if (window.ONLINE) { ONLINE.tourneyCheck && ONLINE.tourneyCheck(weekIdx() - 1, tourneyFish(weekIdx() - 1)); }
    X.emit('ready'); $('bStart').disabled = false; $('bStart').textContent = 'Play';
  }
  $('bStart').onclick = () => {
    AU.unlock(); AU.sfx('chime'); $('boot').classList.remove('on'); G.started = true; G.yaw = 0; G.snapCam = true; statusNow();
    if (TOUCH && !localStorage.getItem('nibblenook-joyed')) document.body.classList.add('joyghost');
    if (!save.seenIntro) { save.seenIntro = true; save.intro = 0; writeSave(); }
    if (save.intro === 0) {   // a brand-new islander: the welcome (tour.js) takes it one idea at a time
      { const ux = G.px - Wd.POND.x, uz = G.pz - Wd.POND.z, ul = Math.hypot(ux, uz) || 1, bx = G.px + ux / ul * 1.5 + uz / ul * 1.4, bz = G.pz + uz / ul * 1.5 - ux / ul * 1.4; barnaby.g.position.set(bx, Wd.walkH(bx, bz), bz); barnaby.g.rotation.y = Math.atan2(G.px - bx, G.pz - bz); barnaby.away = true; }   // he comes to greet you, then strolls back to the shop
      if (window.NNTour && NNTour.welcome) NNTour.welcome(barnaby); else { save.intro = 9; say('Barnaby', `Welcome to the island, friend! Look for fish shadows in the water, then ${TOUCH ? 'tap the water' : 'face the water and tap Space'} to cast. When the bobber dips hard, hook it, then hold to reel. Let go when the bar turns red!`, [{ t: 'Let\u2019s fish!', p: true }], barnaby); } }
  };
  $('bHub0').onclick = () => window.ONLINE && ONLINE.exit();
  { const b = $('bFeed0'); if (b) { b.style.display = canFeedback() ? '' : 'none'; b.onclick = feedback; } }
  { const c0 = clock(); if (c0.season === 3 && Wd.env) Wd.env.snowCover = c0.weather === 'snow' ? 1 : .75; }   // the title screen opens in the real season, no easing in
  requestAnimationFrame(loop);
  boot().catch(e => { if (window.NNSafe) { NNSafe.oops(e, 'boot'); NNSafe.fail('boot'); } else console.error(e); });
  window.NN_DEBUG = { G, save: () => save, clock, Wd, BYID, X, catchFish, available };
})();
