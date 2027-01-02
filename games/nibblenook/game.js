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
  const ECON = window.NN_ECON;   // every price, gift and requirement (econdata.js)
  RODS.forEach((r, i) => { r.price = ECON.cost('rod:' + i); });
  const HIGH = .76;   // the camera sits high above and looks down on the island, like a little diorama
  const TILT_LO = .06, DEF_D = 24;   // how low a drag may tilt the island camera (the horizon and the sky come into view), and the zoom the reset button goes back to
  /* THE BAG, counted in this one place (bagui.js draws it). One slot each: a fish (save.bag), a stack of one kind of find
     (save.pack, up to STACK_MAX to a stack), a packed piece of clothing (save.packed, shops.js), a treasure map (save.maps).
     Bait, lures, charms, rods, kits and crab pots take none. Size: 20, 30 or 40 (save.bagSize, bought from Barnaby), and
     five more with the cellar. bagRoom(id) = may one more of this be picked up (a find that tops up a stack needs no slot). */
  const STACK_MAX = 99, BAG_STEPS = [20, 30, 40], CELLAR_SLOTS = 5;
  const bagSize = () => { const n = +save.bagSize || 0; return (n >= 40 ? 40 : n >= 30 ? 30 : 20) + (save.home && Array.isArray(save.home.got) && save.home.got.includes('cellar') ? CELLAR_SLOTS : 0); };
  const findSlots = () => { let n = 0; const p = save.pack || {}; for (const k in p) n += Math.ceil((+p[k] || 0) / STACK_MAX); return n; };
  const bagUsed = () => save.bag.length + findSlots() + (Array.isArray(save.packed) ? save.packed.length : 0) + (Array.isArray(save.maps) ? save.maps.length : 0), bagFree = () => bagSize() - bagUsed();
  const bagRoom = id => id && FINDS[id] ? ((+save.pack[id] || 0) % STACK_MAX > 0 || bagFree() > 0) : bagFree() > 0;
  const BAIT_PRICE = ECON.cost('bait'), BAIT5_PRICE = ECON.cost('bait5'), SPELL_PRICE = ECON.cost('spell'), BAG_MAX = 20;
  const DAY_MS = 340 * 60 * 1000;                     // one in-game day = 5 h 40 min real time: not a neat slice of 24 h, so day parts and seasons drift through everyone's habits (was 6 h)
  const PARTS = ['morning', 'day', 'evening', 'night'], PART_NAME = { morning: 'Morning', day: 'Midday', evening: 'Evening', night: 'Night' };
  const WX_ICON = { sunny: '☀️', cloudy: '☁️', rain: '🌧️', storm: '⛈️', fog: '🌫️', snow: '❄️' };
  const RAR = ['Common', 'Uncommon', 'Rare', 'Very rare', 'Legendary'];
  const VILLAGERS = [
    { id: 'pip', name: 'Pip', kind: 'frog', home: null, hello: 'Ribbit! Oh, hi! Have you been fishing today?' },
    { id: 'marigold', name: 'Marigold', kind: 'duck', home: null, hello: 'Why hello, dear! Lovely day for the water, isn\u2019t it?' },
    { id: 'tuck', name: 'Tuck', kind: 'turtle', home: null, hello: 'Mm... hello there. No rush. Never any rush.' }
  ];
  { const hs = Wd.SPOTS.homes || {}, pz = Wd.SPOTS.plaza; for (const v of VILLAGERS) { const h = hs[v.id] || pz; v.home = [h.x, h.z]; } }   // every position comes from the world's SPOTS
  const SPEED = Wd.SPEED || 5.2;   // walking speed, units a second
  /* Running: quick travel that scatters fish (bugs are finds.js's business). `scare` = chance a second that a fish bolts,
     at the edge of `scareR` and right beside you; `quiet` = seconds a scared stretch stays empty; `back` = seconds before a
     special fish (a sign, the one that got away, a tagged fish) returns to its spot. */
  const RUN = { mul: 1.9, scareR: 9, scare: [.7, 9], quiet: 14, back: 16, cam: 1.5, lean: .2, step: 1.4, legs: 1.75 };
  /* Calm water: how many fish swim near you at once (`bait` with bait on the water), how many a pond keeps, steps of
     walking that earn one new fish and how many can be saved up, seconds between arrivals, how far apart they keep, and how far
     from you they turn up (`ring`: with so few fish, each should be within a cast or a short stroll). */
  const CALM = { near: 2, bait: 3, pond: 1, walk: 24, saved: 1, gap: [8, 18], apart: 6, ring: [5, 16], roam: 5, spentR: 20, spentFar: 38, spentT: 240 };   /* owner: the water need not always hold a fish; walking on, or walking away and coming back, is what brings more */
  /* ================= how rare is rare: every number that decides which fish swims up =================
     A roll first picks a rarity tier from `tier` (one row per rod: common, uncommon, rare, very rare, legendary; per cent),
     then a kind within that tier among the fish that are really out there and then (rollFishAt). A tier with nothing out
     hands its share to the next lower tier that has something (never upward, unless nothing lower is out at all).
     Luck: weather and the player's own tackle add bonus points (`weather`, `bait`, `buddy`, and whatever add-ons add through
     the 'tier' modifier: B.add(label, rare, uncommon)); the points are added up and bent so that more always helps but
     less and less: the rare-and-better shares are multiplied by 1 + (cap - 1) x (1 - e^(-points / (cap - 1))), never more
     than `cap`; the uncommon share the same way with `capU`. Whatever the upper tiers gain comes out of the common share.
     Big fins (`fin`): the sharks, hammerheads, billfish and finned giants of the salt waters keep out deep in dry weather
     (each counts only `dry` of a fish in its tier, and the part of the tier's share that would have been theirs goes to
     the tier below). In rain and storms they come inshore: each weighs `w` times as much within its tier, each tier that
     holds one leans `lean` further (`leanLeg` for the legendary ones; with the legend of the week and a hunt never more than `legTop`).
     Dry spells (save.dry, never shown): after `dry` hooks with nothing above common every roll is one tier up until
     something better is hooked; after `long` hooks with nothing rare or better every roll is at least rare where a rare is out. */
  const ODDS = {
    tier: [[78, 18, 4, 0, 0], [70, 21, 7.5, 1.5, 0], [64, 23, 9.5, 3, .5], [60, 24, 11, 4.4, .6]],
    cap: 2.2, capU: 1.4, unc: .4,                        // most the rare-and-better shares / the uncommon share can be multiplied by; a bonus counts this much toward uncommon unless it says otherwise
    weather: { rain: .19, storm: .38, fog: .11, snow: .04 },   // bonus points by weather (sunny and cloudy: none)
    bait: .2, buddy: .25,                                // wriggly bait on the water; family fishing within 14 units
    legendW: 8, legend: 1.5, legendMax: 2,               // the legend of the week: its weight among the legendaries, what it multiplies the legendary share by, and the most all such things together may
    fin: { dry: .3, w: { rain: 3, storm: 4.5 }, lean: { rain: 1.15, storm: 1.26 }, leanLeg: { rain: 1.75, storm: 2.1 }, legTop: 3, waters: ['sea', 'pier', 'reef', 'deep', 'open'], bodies: ['shark', 'hammer', 'sword'], shadow: 5 },   // a big fin: one of these bodies with a shadow of size 5 or 6, or any size-6 giant (its shadow shows a fin), in these waters
    dry: 20, long: 60, bumpTop: 4                        // the dry-spell guards (hooks), and the highest tier a bump can reach (a legendary is only ever a true roll)
  };
  const SPENT = [];   /* water just fished: no new fish within spentR of it until you have been spentFar away, or spentT seconds have passed */
  function spentAdd(x, z) { SPENT.push({ x, z, t: 0 }); if (SPENT.length > 8) SPENT.shift(); }
  function spentStep(dt, px, pz) { for (let i = SPENT.length - 1; i >= 0; i--) { const q = SPENT[i]; q.t += dt; if (q.t > CALM.spentT || Math.hypot(q.x - px, q.z - pz) > CALM.spentFar) SPENT.splice(i, 1); } }
  function spentNear(x, z) { for (const q of SPENT) if (Math.hypot(q.x - x, q.z - z) < CALM.spentR) return true; return false; }
  const chat = (id, base) => window.NNChatter ? NNChatter.line(id, base) : base;   // islander small talk (chatter.js)
  const SAYS = ['👋', '😊', '❤️', '🎣', '👏', '😂', '🐟', '⭐', 'Nice catch!', 'Over here!', 'Come see!', 'What a day!', 'Good night!', 'Hehe'];

  /* ================= renderer & camera ================= */
  const cv = $('cv');
  const R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
  R.outputColorSpace = THREE.SRGBColorSpace; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
  /* ---- the picture: Auto / Best / Lighter (see "picture quality" below the renderer for the automatic part) ----
     Five rungs, best first. Each rung keeps everything the one above it dropped.
       0 best       soft shadows, the far view, all the grass and flowers, up to 2 device pixels a point
       1            no shadows (one whole extra drawing of the scene saved every frame)
       2 balanced   the world's 'low': shorter view, half the grass, fewer squares of ground alive; up to 1.5 pixels a point
       3 lighter    up to 1.15 pixels a point, fewer squares still, islanders and family drawn only when nearer
       4 lightest   1 pixel a point, a slightly shorter view again, thin grass, islanders nearer still
     `pr` is only ever a ceiling on devicePixelRatio, exactly as before: a screen is never drawn above its own ratio. */
  const RUNGS = [
    { shadow: true, world: 'high', pr: 2, lite: 0, far: 80 },
    { shadow: false, world: 'high', pr: 2, lite: 0, far: 80 },
    { shadow: false, world: 'low', pr: 1.5, lite: 0, far: 80 },
    { shadow: false, world: 'low', pr: 1.15, lite: 1, far: 62 },
    { shadow: false, world: 'low', pr: 1, lite: 2, far: 48 }];
  const PIC_KEY = 'nibblenook-pic', AUTO_KEY = 'nibblenook-auto', OLD_Q = 'nibblenook-quality', LIGHTER = 3, AUTO0 = TOUCH ? 2 : 0;
  const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  /* the old Pretty / Fast switch: a choice that went against the device's default was made by hand, so it is kept as Best or
     Lighter; anything else (never touched, or put back to the default) becomes Auto */
  let pic = lsGet(PIC_KEY); if (pic !== 'auto' && pic !== 'best' && pic !== 'lighter') { const old = lsGet(OLD_Q); pic = old === 'high' && TOUCH ? 'best' : old === 'low' && !TOUCH ? 'lighter' : 'auto'; }
  /* what Auto has learned on this device: r = rung, told / memTold = the one-time lines were said, mem = when the picture was
     last lost (memory), fail = { rung: [times, when] } rungs that were tried and proved too much, cap = when a frame cap was seen */
  let au = null; try { au = JSON.parse(lsGet(AUTO_KEY)); } catch (e) {} if (!au || typeof au !== 'object' || !(au.r >= 0 && au.r <= 4)) au = { r: AUTO0 }; au.r |= 0; if (!au.fail || typeof au.fail !== 'object') au.fail = {};
  let memSess = false, rung = -1;
  const MEM_DAYS = 14, memOn = () => !!au.mem && Date.now() - au.mem < MEM_DAYS * 864e5;
  const rungNow = () => { let r = pic === 'best' ? 0 : pic === 'lighter' ? LIGHTER : memOn() ? Math.max(au.r, LIGHTER) : au.r; if (memSess) r = Math.max(r, pic === 'lighter' ? 4 : LIGHTER); return r; };
  const picSave = () => { lsSet(PIC_KEY, pic); lsSet(AUTO_KEY, JSON.stringify(au)); lsSet(OLD_Q, RUNGS[rungNow()].world); };   // the old key is kept in step: world.js reads it for its very first frame
  const cam = new THREE.PerspectiveCamera(50, 1, .1, 900);
  function resize() {
    const pr = Math.min(devicePixelRatio || 1, RUNGS[rung < 0 ? rungNow() : rung].pr);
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
  /* ================= picture quality ================= */
  const sunL = island.children.find(o => o.isDirectionalLight && o.castShadow) || null;
  let FAR_IN = 74, FAR_OUT = 80;   // islanders and family further off than this are not drawn or animated (the haze has them anyway); nearer on the lightest rungs
  /* Put a rung on. Shadows go by the sun's own castShadow, so three.js rebuilds the island's shaders without the shadow
     lookups (switching only renderer.shadowMap.enabled would leave the last shadows frozen on the ground); they are all rebuilt
     in one go here, at the quiet moment the caller chose, not one by one as things come into view. Rooms have no shadow light,
     so they only feel the pixel ratio. */
  function applyQuality() {
    const to = rungNow(), q = RUNGS[to], was = rung; rung = to;
    if (Wd.setQuality) Wd.setQuality(q.world); if (Wd.setLite) Wd.setLite(q.lite);
    FAR_OUT = q.far; FAR_IN = q.far - 6;
    if (sunL && (sunL.castShadow !== q.shadow || was < 0)) { sunL.castShadow = q.shadow; R.shadowMap.enabled = q.shadow;
      if (!q.shadow && sunL.shadow.map) { sunL.shadow.map.dispose(); sunL.shadow.map = null; }
      if (was >= 0 && Wd.warm) Wd.warm(R, cam); }
    resize(); picSave(); document.body.dataset.pic = pic + to;
  }
  applyQuality();
  /* ---- Auto: measure honestly, step down a rung at a time when the island clearly struggles, step up rarely ----
     Only frames of the open island with nothing in the way are timed (not panels, dialogs, cards, viewers, hidden tabs, the
     welcome, rooms, nor the seconds after starting, arriving, a room, a burst of ground being built or the picture coming
     back). Every WIN ms of such frames makes one window; its median is what counts, so single long frames mean nothing. */
  const PERF = { WIN: 5000, DOWN: [25, 25, 29.5, 35.7], NEED: 2, EASY: 18.6, EASY90: 26, UP: 36, UP_AFTER: 60, CAP: [30, 37], TIGHT: 5, GAIN: .95, MAXCH: 6, BAR_DAYS: 3 };
  const PF = { buf: new Float32Array(440), n: 0, span: 0, hold: 0, lastS: 0, bad: 0, good: 0, wins: [], log: [], pend: null, quietT: 0, changes: 0, ups: 0, downs: 0, lock: null, probe: null, trial: -1, tell: false, area: '', lx: 0, lz: 0, was: false, fps: 0, med: 0, clean: 0, skipped: 0 };
  const picLog = (from, to, why) => { PF.log.push({ at: Math.round(performance.now() / 1000), from, to, why }); if (PF.log.length > 40) PF.log.shift(); };
  const picHold = (now, ms) => { PF.hold = Math.max(PF.hold, now + ms); };
  const picReset = () => { PF.n = 0; PF.span = 0; PF.bad = 0; PF.good = 0; };
  const barred = r => { const f = au.fail[r]; return !!f && (f[0] >= 2 || Date.now() - f[1] < PERF.BAR_DAYS * 864e5); };
  const capSeen = () => !!au.cap && Date.now() - au.cap < 864e5;
  function picSet(mode) {   // Settings: the player's own choice. Picking Auto again forgets what it had learned and starts from this device's usual rung
    pic = mode; memSess = false; PF.pend = null; PF.probe = null; PF.lock = null; PF.trial = -1; PF.tell = false; PF.changes = PF.ups = PF.downs = 0; picReset();
    if (mode === 'auto') au = { r: AUTO0, told: au.told, memTold: au.memTold, fail: {} };
    const from = rung; applyQuality(); picLog(from, rung, 'chosen in Settings: ' + mode); picHold(performance.now(), 3000);
  }
  function picWindow(now) {
    const a = Array.prototype.slice.call(PF.buf, 0, PF.n).sort((x, y) => x - y), med = a[a.length >> 1], p10 = a[Math.floor(a.length * .1)], p90 = a[Math.floor(a.length * .9)];
    PF.n = 0; PF.span = 0; PF.med = med; PF.fps = Math.round(1000 / med); PF.wins.push([Math.round(now / 1000), +med.toFixed(1), +p10.toFixed(1), +p90.toFixed(1), rung]); if (PF.wins.length > 24) PF.wins.shift();
    if (pic !== 'auto' || memSess || PF.pend) return;
    const tight = p90 - p10 <= PERF.TIGHT, band = med >= PERF.CAP[0] && med <= PERF.CAP[1] && tight;
    if (PF.probe) {   // the first window after a step down taken at a steady 30 a second: did it help at all?
      const pb = PF.probe; PF.probe = null;
      if (band && med > pb.med * PERF.GAIN) { au.cap = Date.now(); PF.lock = 'frame cap'; PF.tell = false; PF.pend = { to: pb.from, why: `still a steady ${PF.fps} a second on the lighter picture (${med.toFixed(1)} ms, was ${pb.med.toFixed(1)}): a frame cap such as Low Power Mode, not the picture; put back`, undo: true }; return; }
    }
    if (PF.tell) { PF.tell = false; if (!au.told) { au.told = 1; picSave(); toast('Made the picture a little lighter so the island runs smoothly. You can change this in Settings.', 7000); } }
    if (PF.lock || PF.changes >= PERF.MAXCH) return;
    const lim = PERF.DOWN[rung];
    if (lim && med > lim && !(band && capSeen())) { PF.good = 0; if (++PF.bad >= PERF.NEED) { PF.bad = 0; PF.pend = { to: rung + 1, why: `median ${med.toFixed(1)} ms (${PF.fps} a second) for ${PERF.NEED * PERF.WIN / 1000} s, this rung wants ${Math.round(1000 / lim)}`, med, band }; } return; }
    PF.bad = 0;
    if (med < PERF.EASY && p90 < PERF.EASY90) {
      const need = PF.downs ? PERF.UP_AFTER : PERF.UP;   // one careful step up a session, after a longer calm if this session had to step down
      if (++PF.good >= need && rung > 0 && !PF.ups && !memOn() && !barred(rung - 1)) { PF.good = 0; PF.pend = { to: rung - 1, why: `comfortable for ${need * PERF.WIN / 1000} s (median ${med.toFixed(1)} ms): trying one rung up`, up: true }; } }
    else PF.good = 0;
  }
  function picApply(now) {
    const p = PF.pend, from = rung; PF.pend = null; PF.quietT = 0; if (pic !== 'auto' && !p.mem) return;
    if (p.mem) { if (pic === 'auto') { au.mem = Date.now(); au.r = Math.max(au.r, LIGHTER + (from >= LIGHTER ? 1 : 0)); if (au.r > 4) au.r = 4; } else memSess = true; PF.lock = 'memory'; PF.probe = null; PF.tell = false; }
    else { au.r = p.to; PF.changes++;
      if (p.undo) { PF.downs = Math.max(0, PF.downs - 1); }
      else if (p.up) { PF.ups++; PF.trial = p.to; }
      else { PF.downs++; if (PF.trial === from) { const f = au.fail[from] || [0, 0]; au.fail[from] = [f[0] + 1, Date.now()]; PF.trial = -1; }   // the rung tried this session proved too much: remembered, not tried again for days (twice: never, until Auto is picked afresh)
        if (p.band) PF.probe = { from, med: p.med }; PF.tell = true; } }
    applyQuality(); picLog(from, rung, p.why); picReset(); picHold(now, p.mem ? 6000 : 3000);
    if (p.mem && !(pic === 'auto' ? au.memTold : PF.memSaid)) { PF.memSaid = true; if (pic === 'auto') { au.memTold = 1; picSave(); }
      toast(pic === 'auto' ? 'Your device ran short of memory for a moment, so the picture is a little lighter now. You can change this in Settings.' : 'Your device ran short of memory for a moment, so the picture is lighter until you next open the game.', 8000); }
  }
  /* a change waits for a quiet moment: not in the welcome, a cast or a fight, a dialog, a card, a viewer or a room change; and
     the player has been in that calm for a moment (inside a room is best of all: the island is not in view) */
  function picQuiet() { return G.started && welcomed() && !G.fish && !G.aim && !G.guide && !fading && !uiOpen(); }
  function perfStep(now, raw, drew) {
    if (!G.started) return; if (!PF.was) { PF.was = true; picHold(now, 8000); PF.area = G.area; PF.lx = G.px; PF.lz = G.pz; }
    if (PF.area !== G.area || fading) { PF.area = G.area; picHold(now, 3000); }
    if (Math.hypot(G.px - PF.lx, G.pz - PF.lz) > 6) picHold(now, 3000); PF.lx = G.px; PF.lz = G.pz;
    const sm = Wd.streamMs || 0; if (sm > 6) picHold(now, 800);
    if (raw > 250 || !drew) picHold(now, 1200);
    if (PF.pend) { if (PF.pend.mem) picApply(now); else if (picQuiet() && now > PF.hold - 1800) { if ((PF.quietT += Math.min(raw, 100)) > (G.interior ? 300 : 1200)) picApply(now); } else PF.quietT = 0; return; }
    const open = !window.NNSafe || NNSafe.open;
    if (now < PF.hold || !drew || !open || G.area !== 'island' || sm > .5 || document.hidden || !welcomed() || uiOpen()) { PF.skipped++; return; }
    if (now - PF.lastS > 20000) picReset(); PF.lastS = now;   // a long gap: what was half measured is stale
    PF.clean++; PF.buf[PF.n++] = raw; PF.span += raw; if (PF.span >= PERF.WIN && PF.n >= 30 || PF.n >= PF.buf.length) picWindow(now);
  }
  /* a picture taken away while the game was in the background says little about this game (phones clear out resting pages);
     one lost while it was being played is the memory warning */
  cv.addEventListener('webglcontextlost', () => { PF.lostHid = document.hidden; });
  cv.addEventListener('webglcontextrestored', () => { picHold(performance.now(), 6000); if (PF.lostHid) { picLog(rung, rung, 'the 3D picture was lost while the game was in the background and came back: nothing changed'); return; } PF.pend = { mem: true, why: 'the 3D picture was lost and came back (the usual sign of memory running short): lighter picture, fewer squares of ground kept' }; });
  /* When the picture comes back three.js paints every texture again from its own canvas. All of ours keep their canvas, so
     that is normally exact (tested in every room). The one thing that could come back black is a canvas whose own 2D pixels
     the device threw away at the same moment: such a texture is dropped, so the thing shows in its flat colour instead.
     Runs once per return of the picture, over the island and the rooms built so far; nothing per frame. */
  function texturesBack() {
    const seen = new Set(), scenes = new Set([island, G.scene]); let dropped = 0;
    for (const k in X.rooms) { const r = X.rooms[k].room; if (r && r.scene) scenes.add(r.scene); }
    const gone = t => { if (!t || !t.isCanvasTexture || !t.image || !t.image.getContext) return false; if (seen.has(t)) return t.userData.nnGone === true; seen.add(t);
      let c2 = null; try { c2 = t.image.getContext('2d'); } catch (e) {} const g = !!(c2 && c2.isContextLost && c2.isContextLost()) || t.image.width === 0 || t.image.height === 0; if (g) t.userData.nnGone = true; return g; };
    for (const sc of scenes) { if (!sc) continue; if (sc.background && sc.background.isTexture && gone(sc.background)) { sc.background = new THREE.Color(0x10151c); dropped++; }
      sc.traverse(o => { const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; for (const m of ms) for (const slot of ['map', 'alphaMap', 'emissiveMap']) if (m[slot] && gone(m[slot])) { m[slot] = null; m.needsUpdate = true; dropped++; } }); }
    if (dropped && window.NNSafe && NNSafe.notes) NNSafe.notes.push('picture back: ' + dropped + ' painted surfaces had lost their paint and show a flat colour');
    return dropped;
  }
  if (window.NNSafe && NNSafe.onRestore) NNSafe.onRestore(texturesBack);
  function picForce(r) { pic = 'auto'; memSess = false; au.r = Math.max(0, Math.min(4, r | 0)); delete au.mem; PF.pend = null; PF.probe = null; PF.lock = 'forced (debug)'; const from = rung; applyQuality(); picLog(from, rung, 'forced (debug)'); }   // NN_DEBUG.rung(n): for measuring a rung; Auto makes no changes of its own afterwards this session
  const picSub = () => pic === 'best' ? 'Everything on, whatever it costs' : pic === 'lighter' ? 'A softer picture and a shorter view, for a smoother island' : 'Auto: ' + (rung <= 0 ? 'best picture' : rung <= 2 ? 'balanced picture' : 'lighter picture, for a smoother island');
  function perfInfo() { const q = RUNGS[rung], ci = Wd.chunkInfo ? Wd.chunkInfo() : {}, i = R.info;
    return { mode: pic, rung, names: ['best', 'no shadows', 'balanced', 'lighter', 'lightest'][rung], settings: Object.assign({}, q), pixelRatio: R.getPixelRatio(), devicePixelRatio: window.devicePixelRatio || 1, canvas: [cv.width, cv.height],
      fps: PF.fps, medianMs: PF.med, windows: PF.wins.slice(), window: { samples: PF.n, ms: Math.round(PF.span) }, bad: PF.bad, good: PF.good, pending: PF.pend, lock: PF.lock, changes: PF.changes, ups: PF.ups, downs: PF.downs, clean: PF.clean, skipped: PF.skipped,
      holdMs: Math.max(0, Math.round(PF.hold - performance.now())), learned: JSON.parse(JSON.stringify(au)), memory: memOn() || memSess, chunks: ci, draw: { calls: i.render.calls, triangles: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures }, thresholds: PERF, log: PF.log.slice() }; }

  /* ================= save ================= */
  const LOCAL_KEY = 'nibblenook-save';
  /* SAVE-CORE-START. fresh(), normalize() and NN_MERGE use only their arguments, BYID, FINDS, RODS and window, so the
     table tests can load this slice by itself. See BUILD_API.md, "Saves in step". */
  function fresh() { return { v: 1, shells: 200, rods: [0], rod: 0, bait: 3, bag: [], journal: {}, museum: [], nook: null, decor: {}, finds: {}, pack: {}, museumF: [], pots: [], potN: 0, maps: [], picked: { k: 0, ids: [] }, bottleDay: -1, look: null, wear: [], cabin: { wall: 0, roof: 0, door: 0, garden: 0 }, famGiven: [], setGot: [], famClaim: 0, derby: {}, gifts: {}, stats: { caught: 0, playSec: 0 }, requests: {}, tourney: {}, clockOffset: 0, seenIntro: false, updated: 0, rev: 0, act: 0, dev: '', vv: {}, at: null, home: { v: 1, got: [] }, proj: { v: 1, g: {}, done: [], got: [] } }; }
  /* Make any save safe to play. It repairs, it never throws and it never throws progress away: a list or a table of the
     wrong kind becomes an empty one and whatever is valid is kept; and nothing is ever filtered against a catalogue that is
     missing or empty (a fish, find or decor file that did not load must not empty a bag, a museum or a home). */
  function normalize(s) {
    const d = fresh(); if (!s || typeof s !== 'object' || Array.isArray(s)) { d.isle = 2; d.bank = { v: 1, sav: 0, loan: 0, low: 0, day: Math.floor(Date.now() / 86400000), paid: 0, share: 0 }; d.econ = 1; d.bagV = { v: 1, at: 0 }; return d; }   // a brand-new islander has nothing to move into savings: the book starts open and empty
    const isA = Array.isArray, obj = x => !!x && typeof x === 'object' && !isA(x), num = x => Math.max(0, Math.floor(+x) || 0);
    const haveFish = Object.keys(BYID).length > 0, haveFinds = Object.keys(FINDS).length > 0;
    for (const k in d) { const want = d[k], got = s[k]; if (got === undefined || (isA(want) ? !isA(got) : obj(want) ? !obj(got) : false)) s[k] = want; }   // missing, or the wrong kind of thing: the plain default
    for (const k of ['museumF', 'pots', 'maps', 'wear', 'famGiven', 'famGold', 'setGot']) if (!isA(s[k])) s[k] = [];
    for (const k of ['lures', 'charms']) if (s[k] !== undefined && !isA(s[k])) s[k] = [];
    /* clothes packed in the bag ('slot:id'; each takes one bag slot): only pieces that are owned, not being worn, once each. Empty = no field at all. */
    { const A = window.NNActors, W = A && A.WEAR, L = obj(s.look) ? s.look : {}, on = A && A.accIds ? A.accIds(L) : [L.acc], seen = new Set(), P = (isA(s.packed) ? s.packed : []).filter(k => { if (typeof k !== 'string' || seen.has(k)) return false; const q = k.split(':'), r = W && W[q[0]] ? W[q[0]].find(x => x.id === q[1]) : null;
        if (q.length !== 2 || !['hat', 'body', 'acc'].includes(q[0]) || q[1] === 'none' || (W && !r) || !(s.wear.includes(k) || (r && !r.price && !r.src))) return false; if (q[0] === 'hat' ? L.hatK === q[1] : q[0] === 'body' ? L.body === q[1] : on.includes(q[1])) return false; seen.add(k); return true; }).slice(0, 45);
      if (P.length) s.packed = P; else delete s.packed; }
    s.bag = s.bag.filter(b => obj(b) && typeof b.f === 'string' && (!haveFish || BYID[b.f])); s.museum = s.museum.filter(id => typeof id === 'string' && (!haveFish || BYID[id]));
    for (const t of [s.journal, s.finds]) for (const k of Object.keys(t)) if (!obj(t[k])) delete t[k];
    if (window.NNNook) NNNook.migrate(s);
    s.museumF = s.museumF.filter(id => typeof id === 'string' && (!haveFinds || FINDS[id])); for (const k of Object.keys(s.pack)) { const n = Math.floor(+s.pack[k]) || 0; if (n <= 0 || (haveFinds && !FINDS[k])) delete s.pack[k]; else s.pack[k] = n; }
    s.stats = Object.assign({ caught: 0, playSec: 0 }, s.stats); s.stats.caught = num(s.stats.caught); s.stats.playSec = Math.max(0, +s.stats.playSec || 0);
    s.rods = [...new Set(s.rods.map(r => typeof r === 'number' || typeof r === 'string' ? +r : -1).filter(r => Number.isInteger(r) && r >= 0 && r < RODS.length))].sort(); if (!s.rods.includes(0)) s.rods.unshift(0);
    if (!s.rods.includes(s.rod)) s.rod = s.rods.includes(+s.rod) ? +s.rod : s.rods[s.rods.length - 1];
    s.bait = num(s.bait); s.potN = num(s.potN);
    if (s.dry !== undefined) { if (!obj(s.dry)) delete s.dry; else s.dry = { n: Math.min(999, num(s.dry.n)), m: Math.min(999, num(s.dry.m)) }; }   // hooks since anything above common / anything rare (the dry-spell guards; they travel with the newer copy)
    /* the bag: its size only ever grows (20, 30, 40); bagui.js moves old pockets into the new bag and home storage once (s.bagV), and keeps s.store in shape */
    { const n = +s.bagSize || 0; if (n >= 40) s.bagSize = 40; else if (n >= 30) s.bagSize = 30; else delete s.bagSize; if (window.NNBag && NNBag.migrate) try { NNBag.migrate(s, FINDS, haveFish ? BYID : null); } catch (e) { if (window.NNSafe) NNSafe.oops(e, 'sorting the bag'); } }
    /* which copy is newer: a counter per device that only goes up (vv), their sum (rev), and when the player last really changed something (act) */
    { const vv = {}; if (obj(s.vv)) for (const k of Object.keys(s.vv)) { const n = num(s.vv[k]); if (n && k.length <= 24) vv[k] = n; } s.vv = vv; s.rev = Object.values(vv).reduce((a, n) => a + n, 0); s.act = num(s.act); s.updated = num(s.updated); s.dev = typeof s.dev === 'string' ? s.dev.slice(0, 24) : ''; }
    { const q = s.at; s.at = obj(q) && isFinite(q.x) && isFinite(q.z) && q.t > 0 ? { x: +q.x, z: +q.z, r: +q.r || 0, t: +q.t } : null; }   // where the player last stood on the island (see "coming back where you left")
    /* The bigger island (isle 2): a save from the old island still holds old positions in pots, maps and "got away" fish.
       Flag each once; finds.js and angling.js re-seat theirs when the world is ready and clear their own flag. */
    if (s.isle !== 2) { s.isle = 2; s.isleMig = { pots: 1, maps: 1, away: 1 }; }
    /* The economy stage: shapes only. bank.js does the one-time move of old shells into savings (a save without `bank`),
       home.js marks the room steps a save already has, notebook.js credits collection pips (a save without `coll`). */
    { if (!isA(s.home.got)) s.home.got = [];
      if (!obj(s.proj.g)) s.proj.g = {}; for (const k of ['done', 'got']) if (!isA(s.proj[k])) s.proj[k] = [];
      s.home.v = s.home.v || 1; s.proj.v = s.proj.v || 1; if (s.coll !== undefined && !obj(s.coll)) delete s.coll;
      if (s.bank !== undefined) { if (!obj(s.bank)) { delete s.bank; delete s.econ; } else { const b = s.bank; b.sav = num(b.sav); b.loan = num(b.loan); b.low = Math.min(num(b.low), b.sav); b.paid = num(b.paid); b.day = num(b.day); b.share = +b.share || 0; b.v = b.v || 1; } }
      s.shells = num(s.shells); }
    return s;
  }
  /* Which of two copies of one player's save is the newer one: the copy whose bag, shells, savings, rod in use, home
     layout, pockets and so on are kept whole. In order:
       1. a copy holding under half the other's play time, and over ten minutes less, is never the newer one (a fresh
          start on a new device can never replace an old game, whatever the clocks say);
       2. a copy that has already seen every change the other holds (its device counters are all at least as high) is newer;
       3. two copies that each changed apart: the one with more changes the other has not seen, then the later real change;
       4. copies from before any of this existed: more play time, as it always was.
     Returns true when b is the newer one. */
  function laterSave(a, b) {
    const pa = +(a.stats && a.stats.playSec) || 0, pb = +(b.stats && b.stats.playSec) || 0, lo = Math.min(pa, pb), hi = Math.max(pa, pb);
    if (lo < hi * .5 && hi - lo > 600) return pb > pa;
    const va = a.vv || {}, vb = b.vv || {}; let ua = 0, ub = 0;
    for (const k of new Set([...Object.keys(va), ...Object.keys(vb)])) { const x = va[k] | 0, y = vb[k] | 0; if (x > y) ua += x - y; else ub += y - x; }
    if (ua !== ub) return ub > ua;
    const aa = +a.act || 0, ba = +b.act || 0; if (aa !== ba) return ba > aa;
    return pb > pa;
  }
  window.NN_MERGE = function (a, b) {   // used by online.js: combine this device's save with the cloud's
    if (!a) return b; if (!b) return a; a = normalize(a); b = normalize(b);
    const main = laterSave(a, b) ? b : a, other = main === a ? b : a;
    const out = JSON.parse(JSON.stringify(main));   // pots, maps and "got away" fish come whole from this side, together with its isleMig flags: an old cloud copy arrives flagged and is re-seated, never trusted
    { const vv = {}; for (const s of [a, b]) for (const k of Object.keys(s.vv)) vv[k] = Math.max(vv[k] | 0, s.vv[k] | 0); out.vv = vv; out.rev = Object.values(vv).reduce((x, n) => x + n, 0);   // the result has seen everything both copies had
      out.act = Math.max(a.act, b.act); out.updated = Math.max(a.updated, b.updated); out.stats.playSec = Math.max(a.stats.playSec, b.stats.playSec);
      const la = a.at, lb = b.at; out.at = la && lb ? Object.assign({}, lb.t > la.t ? lb : la) : la || lb ? Object.assign({}, la || lb) : null; }   // where you last stood: simply the later of the two, whichever copy is the newer one
    out.isle = 2; if (main.isleMig && Object.keys(main.isleMig).length) out.isleMig = Object.assign({}, main.isleMig); else delete out.isleMig;
    out.museum = [...new Set([...a.museum, ...b.museum])];
    for (const [id, j] of Object.entries(other.journal)) { const m = out.journal[id]; out.journal[id] = m ? { n: Math.max(m.n, j.n), best: Math.max(m.best, j.best), small: Math.min(m.small || m.best, j.small || j.best), last: Math.max(m.last || 0, j.last || 0), first: Math.min(m.first || Infinity, j.first || Infinity) } : j; }
    out.stats.caught = Math.max(a.stats.caught, b.stats.caught); out.rods = [...new Set([...a.rods, ...b.rods])].sort();
    /* A rod only the older copy owns was paid for there, while the shells come from the newer copy: take its price back
       out of the result, but never below what the older copy held (pocket first, then savings). So a rod can never
       vanish, and the same shells cannot buy it and also be kept. */
    { const extra = other.rods.filter(r => !main.rods.includes(r)), sav = s => (s.bank && +s.bank.sav) || 0, cp = extra.reduce((n, r) => n + ((RODS[r] || {}).price || 0), 0);
      let due = Math.min(cp, Math.max(0, main.shells + sav(main) - other.shells - sav(other)));
      if (due > 0) { const p = Math.min(due, out.shells); out.shells -= p; due -= p; if (due > 0 && out.bank) { out.bank.sav = Math.max(0, out.bank.sav - due); out.bank.low = Math.min(out.bank.low, out.bank.sav); } } }
    if (a.findsIsle || b.findsIsle) out.findsIsle = 1; if (a.awayIsle || b.awayIsle) out.awayIsle = 1;
    for (const k of ['museumF', 'famGiven', 'famGold', 'wear', 'setGot', 'lures', 'charms']) out[k] = [...new Set([...(a[k] || []), ...(b[k] || [])])];
    for (const [id, j] of Object.entries(other.finds)) { const m = out.finds[id]; out.finds[id] = m ? { n: Math.max(m.n, j.n), first: Math.min(m.first, j.first) } : j; }
    for (const [id, n] of Object.entries(other.decor)) out.decor[id] = Math.max(+out.decor[id] || 0, +n || 0);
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
    /* The economy stage. Pocket and savings travel together, whole, from the newer copy (`main`), so a merge
       can never double them; if that side has no bank yet, bank.js simply does its one-time move on the result. */
    { const cp = x => JSON.parse(JSON.stringify(x));
      if (main.bank) { if (!out.bank) out.bank = cp(main.bank); if (main.econ) out.econ = main.econ; else delete out.econ; } else { delete out.bank; delete out.econ; }
      if (main.pin !== undefined) out.pin = main.pin; else delete out.pin;
      const ha = a.home || {}, hb = b.home || {}; out.home = Object.assign(out.home || {}, { v: Math.max(ha.v || 1, hb.v || 1), got: [...new Set([...(ha.got || []), ...(hb.got || [])])] });
      const pa = a.proj || {}, pb = b.proj || {}, g = {};   // my gifts to the family projects: they only ever grow
      for (const p of [pa, pb]) for (const [id, v] of Object.entries(p.g || {})) { const o = g[id] = g[id] || { s: 0, i: {} }; o.s = Math.max(o.s, +(v && v.s) || 0); for (const [t, n] of Object.entries((v && v.i) || {})) o.i[t] = Math.max(o.i[t] || 0, +n || 0); }
      out.proj = { v: Math.max(pa.v || 1, pb.v || 1), g, done: [...new Set([...(pa.done || []), ...(pb.done || [])])], got: [...new Set([...(pa.got || []), ...(pb.got || [])])] };
      if (a.coll || b.coll) { out.coll = Object.assign({}, a.coll || {}); for (const [k, v] of Object.entries(b.coll || {})) out.coll[k] = Math.max(out.coll[k] || 0, +v || 0); } else delete out.coll; }
    if (window.NNProgress && NNProgress.merge) NNProgress.merge(out, a, b);
    if (window.NNSnorkel && NNSnorkel.merge) NNSnorkel.merge(out, a, b);
    if (window.NNKin && NNKin.merge) NNKin.merge(out, a, b);
    for (const m of [window.NNBank, window.NNProjects, window.NNHome, window.NNNotebook, window.NNShops, window.NNWiki, window.NNBooth, window.NNVisitors, window.NNTour, window.NNBag]) if (m && m.merge) try { m.merge(out, a, b, main); } catch (e) { if (window.NNSafe) NNSafe.oops(e, 'merging saves'); }   // their own extra fields, if any
    out.shells = Math.max(0, Math.floor(+out.shells) || 0);
    return out;
  };
  window.NN_MERGE.later = laterSave;
  /* SAVE-CORE-END */
  let save = fresh();
  /* ---------- keeping copies in step: this tab, other tabs of this browser, other devices ----------
     Every real change bumps this device's counter in save.vv (stamp). A tab that finds a newer copy of the same player's
     save on this device (another tab wrote it) or in the cloud (another device did) stops writing and catches up by
     loading again, so a copy left open can never put old shells, an old bag or an old home back. Play time and the time
     of the "last real change" only move while the player is really playing (something pressed in the last 75 seconds). */
  const DEV = (() => { let d = lsGet('nibblenook-dev'); if (!d || !/^[a-z0-9]{4,12}$/.test(d)) { d = (Math.random().toString(36).slice(2, 8) + 'dev0').slice(0, 6); lsSet('nibblenook-dev', d); } return d; })();
  const IDLE_MS = 75000, unsafe = () => !!(window.NNSafe && NNSafe.partial);
  let inputAt = 0, saveTimer = null, saveLoaded = false;   // nothing is written until the player's save has been read, so a half-started game can never replace it with an empty one
  const recent = () => Date.now() - inputAt < IDLE_MS;
  const SY = { sig: null, dirty: false, over: false, gone: false, going: false, atSent: 0, status: '', local: null, checkAt: 0, checking: false, want: null, adopts: 0 };
  function sigOf() {   // the save as text, without the fields that say how new it is
    const st = save.stats, k = [save.updated, save.rev, save.act, save.dev, save.vv, st.playSec, save.at]; save.updated = 0; save.rev = 0; save.act = 0; save.dev = ''; save.vv = 0; st.playSec = 0; save.at = 0;
    try { return JSON.stringify(save); } catch (e) { return 'x' + Math.random(); } finally { save.updated = k[0]; save.rev = k[1]; save.act = k[2]; save.dev = k[3]; save.vv = k[4]; st.playSec = k[5]; save.at = k[6]; }
  }
  function stamp() {
    const s = sigOf(); if (s === SY.sig) return false; SY.sig = s; SY.dirty = true;
    const vv = save.vv && typeof save.vv === 'object' ? save.vv : (save.vv = {}); vv[DEV] = (vv[DEV] | 0) + 1; save.rev = Object.values(vv).reduce((a, n) => a + (n | 0), 0);
    if (recent()) { save.act = Date.now(); save.dev = DEV; } return true;
  }
  const localKey = () => window.ONLINE ? (ONLINE.key ? ONLINE.key() : null) : LOCAL_KEY;
  const rawLocal = () => { const k = localKey(); return k ? lsGet(k) : null; };
  /* has another tab of this browser written this player's save since this tab last read or wrote it, with a change this tab has not seen? */
  function tabCheck() {
    if (SY.over) return true; const cur = rawLocal(); if (cur == null || cur === SY.local) return false;
    let o = null; try { o = JSON.parse(cur); } catch (e) {} const ov = o && o.vv && typeof o.vv === 'object' ? o.vv : null, mv = save.vv || {};
    if (ov && Object.keys(ov).some(k => (ov[k] | 0) > (mv[k] | 0))) { SY.over = true; return true; }
    return false;
  }
  function veil(text) { const v = document.createElement('div'); v.style.cssText = 'position:fixed;inset:0;z-index:9997;background:rgba(207,227,230,.94);display:flex;align-items:center;justify-content:center;padding:20px';
    const c = document.createElement('div'); c.style.cssText = 'background:#fbf3de;color:#4a3526;border:4px solid #4a3526;border-radius:20px;padding:14px 22px;font:600 18px Fredoka,"Trebuchet MS",system-ui,sans-serif;text-align:center;box-shadow:0 6px 0 rgba(0,0,0,.3)'; c.textContent = text; v.setAttribute('role', 'status'); v.appendChild(c); document.body.appendChild(v); }
  /* Catch up with a newer copy: stop writing, then load again (the start-up merge joins this tab's own changes with it).
     Loading again is the one way to be sure every part of the running game, add-ons included, holds the newer save.
     Returns false when it did not (page hidden: it waits until looked at; or three catch-ups in two minutes, which means
     two copies are being played at the same moment: then play simply carries on here and every send still merges). */
  function adopt(why) {
    if (SY.gone) return true; if (!saveLoaded) return false; if (document.hidden) { SY.want = why; return false; }
    let g = []; try { g = JSON.parse(sessionStorage.getItem('nn-adopt') || '[]'); } catch (e) {} const now = Date.now(); g = (Array.isArray(g) ? g : []).filter(t => now - t < 120000);
    if (g.length >= 3) { SY.over = false; SY.want = null; SY.local = rawLocal(); return false; }
    if (why === 'cloud' && !tabCheck() && !unsafe()) { const act = save.act, dev = save.dev; stamp(); save.act = act; save.dev = dev; save.updated = now;   // this tab's own changes go into the device copy first, so nothing done here is lost in the merge (their time is not moved: catching up is not a change)
      if (window.ONLINE) ONLINE.save(save, { send: false }); else lsSet(LOCAL_KEY, JSON.stringify(save)); }
    SY.gone = true; g.push(now); try { sessionStorage.setItem('nn-adopt', JSON.stringify(g)); sessionStorage.setItem('nn-caught', '1'); } catch (e) {}
    veil('Catching up with where you last played\u2026'); setTimeout(() => location.reload(), 400); return true;
  }
  /* look for a newer copy: when the page is looked at again, gets the keyboard back, is used again after a quiet spell, or on "Play here" */
  function syncCheck(force) {
    if (!saveLoaded || SY.gone) return; if (tabCheck() || SY.want) { adopt(SY.want || 'tab'); return; }
    const O = window.ONLINE; if (!O || !O.check || SY.checking || document.hidden) return; const now = Date.now(); if (!force && now - SY.checkAt < 15000) return; SY.checkAt = now;
    if (O.behind && O.behind()) { adopt('cloud'); return; }
    SY.checking = true; O.check().then(r => { SY.checking = false; if (r === 'moved') adopt('cloud'); else if (SY.dirty) writeSave(true); }, () => { SY.checking = false; });
  }
  function writeSave(now) {
    if (!saveLoaded) return;
    const doit = () => { saveTimer = null; if (SY.gone || unsafe()) return;   // a session whose files did not all load never writes (NNSafe.partial)
      if (tabCheck()) { adopt('tab'); return; }
      let undo = null; try { undo = window.NNNook && NNNook.presave ? NNNook.presave() : null; } catch (e) {}   // a piece of furniture in the hand is written where it last stood properly
      try { const changed = stamp(); if (!changed && !recent()) return;   // a quiet tab with nothing new writes nothing at all
        save.updated = Date.now(); const atNew = (document.hidden || SY.going) && recent() && atOk(save.at) && save.at.t !== SY.atSent;   // leaving with nothing new but where you stand: that goes up once, so another device can start you there
        const send = !!((SY.dirty && recent()) || atNew); if (send && atOk(save.at)) SY.atSent = save.at.t;   // a tab nobody is using keeps what changed by itself on this device until someone plays in it again (and it has caught up first)
        let str = null; if (window.ONLINE) str = ONLINE.save(save, { send }); else try { str = JSON.stringify(save); localStorage.setItem(LOCAL_KEY, str); } catch (e) { str = null; if (window.NNSafe) NNSafe.storageFail(false); }
        if (str) SY.local = str; } finally { if (undo) try { undo(); } catch (e) {} } };
    if (now) { clearTimeout(saveTimer); doit(); } else if (!saveTimer) saveTimer = setTimeout(doit, 600);
  }
  window.writeSave = () => writeSave(true);
  window.NN_SYNC = { sent(rev) { if (save.rev === rev) SY.dirty = false; }, ahead(c) { const cv = c && c.vv && typeof c.vv === 'object' ? c.vv : null, mv = save.vv || {}; return !cv || !Object.keys(cv).length || Object.keys(cv).some(k => (cv[k] | 0) > (mv[k] | 0)); },   /* does that copy hold a change this page has not seen? (a copy with no counters is an old one: assume yes) */
    moved: () => adopt('cloud'), check: () => syncCheck(true), dev: DEV, state: () => ({ dev: DEV, rev: save.rev, act: save.act, vv: Object.assign({}, save.vv), dirty: SY.dirty, over: SY.over, gone: SY.gone, recent: recent() }) };
  { const poke = () => { const now = Date.now(), quiet = now - inputAt > IDLE_MS; inputAt = now; if (quiet && G.started) syncCheck(); };
    for (const ev of ['pointerdown', 'keydown', 'touchstart', 'wheel']) addEventListener(ev, poke, { capture: true, passive: true }); }
  addEventListener('visibilitychange', () => { if (document.hidden) { atNote(); writeSave(true); } else syncCheck(); });
  addEventListener('pagehide', () => { SY.going = true; atNote(); writeSave(true); }); addEventListener('pageshow', () => { SY.going = false; });
  /* ---------- coming back where you left ----------
     save.at = { x, z, r, t }: the last place you stood on the island in an ordinary way (on dry ground, outdoors, not in a
     boat out at sea, not riding the lift), and when. Indoors and on trips it simply stays what it was, which is the
     door you went in by, the pier by the rowboat, the snorkel rack or the lift foot. It is kept on the device
     ('nibblenook-at-<player>') and rides along in the save, so it follows you to another device; it never counts as a
     change (sigOf leaves it out). Pressing Play starts you there when the welcome is long done, the note is under 30 days
     old and the spot is still dry, free ground (or has such ground right beside it); otherwise you arrive as always. */
  const atOk = q => !!q && typeof q === 'object' && isFinite(q.x) && isFinite(q.z) && isFinite(q.t) && q.t > 0, atKey = () => 'nibblenook-at-' + (G.me.id || 'anon');
  const standAt = (x, z) => !Wd.blocked(x, z, Wd.walkH(x, z));   // somewhere a player can stand: ground, a pier or a bridge deck (open water is blocked)
  function atHere() { return G.area === 'island' && !G.interior && !(window.NNVoyage && NNVoyage.atSea && NNVoyage.atSea()) && !(Wd.lift && Wd.lift.riding) && standAt(G.px, G.pz); }
  function atNote() { try { if (!G.started || !saveLoaded || SY.gone || !atHere()) return; const o = save.at; if (atOk(o) && Math.hypot(o.x - G.px, o.z - G.pz) < .5 && Math.abs(angTo(o.r || 0, G.ry)) < .5) return;
    save.at = { x: +G.px.toFixed(1), z: +G.pz.toFixed(1), r: +G.ry.toFixed(2), t: Date.now() }; lsSet(atKey(), JSON.stringify(save.at)); } catch (e) {} }
  function atStart() { try { if (!(save.intro === 9 || (save.seenIntro && save.intro == null))) return false; let d = null; try { d = JSON.parse(lsGet(atKey())); } catch (e) {}
    let q = atOk(save.at) ? save.at : null; if (atOk(d) && (!q || d.t > q.t)) q = d; const now = Date.now(); if (!q || now - q.t > 30 * 86400000 || q.t > now + 86400000) return false;
    const B = Wd.BOUNDS; if (B && (q.x < B.x0 || q.x > B.x1 || q.z < B.z0 || q.z > B.z1)) return false;
    const p = standAt(q.x, q.z) ? q : clearSpot(q.x, q.z); if (!standAt(p.x, p.z) || Math.hypot(p.x - q.x, p.z - q.z) > 7) return false;   // something stands there now (or the pond has thawed): the nearest free, dry spot
    G.px = p.x; G.pz = p.z; G.py = Wd.walkH(p.x, p.z); G.ry = isFinite(q.r) ? +q.r : 0; me.position.set(G.px, G.py, G.pz); me.rotation.y = G.ry; return true; } catch (e) { return false; } }
  addEventListener('focus', () => syncCheck()); addEventListener('pageshow', () => syncCheck());
  addEventListener('storage', e => { if (!saveLoaded || SY.gone || !e || e.key !== localKey() || e.newValue == null) return; if (tabCheck()) adopt('tab'); });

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
    px: 0, pz: 9, py: 1, ry: Math.PI, speed: 0, yaw: 0, pitch: HIGH, camD: +localStorage.getItem('nibblenook-zoom2') || 24, aim: null, showing: false, side: 1, adjY: 0, adjP: 0, lk: { y: 0, p: 0, z: 1 }, lookOn: false, sky: null, skyT: 0, camHome: 0, camTouchT: -99, leanK: 0, calmT: 0,
    fish: null, shadows: [], baitT: 0, holding: false, runOn: false, running: false, runTog: false, runK: 0, mercy: 0, deco: false, looking: false, netOut: false, ev: {}, ui: null, t: 0, clock: null, started: false, visiting: null
  };
  const keys = {};
  /* the door the add-on modules (finds, nook, style, town) come in through */
  const X = window.NNX = { G, hooks: { update: [], interact: [], marks: [] }, tapHooks: [], boardTabs: [], shopTabs: [], menuTabs: [], menuLayout: null, cur: {}, subs: {}, on(k, f) { (this.subs[k] = this.subs[k] || []).push(f); }, emit(k, ...a) { for (const f of this.subs[k] || []) try { f(...a); } catch (e) { console.error(e); } }, panelTab() { return this.cur.tab; },
    /* Add-on modifiers: X.addMod('tension', (v, ctx) => v * .9). Kinds are listed in BUILD_API.md ("Fishing hooks"). */
    /* Rooms: X.addRoom(id, def) registers a walk-in room, X.goRoom(id, at) walks into it (BUILD_API.md, "Rooms"). */
    rooms: {}, addRoom(id, def) { def.id = id; this.rooms[id] = def; },
    mods: {}, need: {}, addMod(k, f) { (this.mods[k] = this.mods[k] || []).push(f); }, mod(k, v, a) { for (const f of this.mods[k] || []) try { const r = f(v, a); if (r !== undefined) v = r; } catch (e) { console.error(e); } return v; } };
  let me = null; // my avatar
  const netInfo = {};
  let museumRoom = null, nookRoom = null;
  const npcs = [];

  /* ================= toasts & hints ================= */
  /* Your own messages queue up (each gets at least a moment on screen) instead of overwriting each other. What other
     players are up to goes to news(): a smaller, quieter line under the HUD that panels cover, and that the
     "Quiet island" setting turns off. */
  /* Messages never sit on top of a panel or full-screen sheet (anything `.ov.on`): while one is open they wait their turn and
     show once it closes. The one exception is a message that answers a tap inside the sheet itself ("Not enough shells"),
     which shows at once so the sheet never feels deaf. */
  let toastT = null, toastW = null, toastAt = 0, toastCur = null, tapAt = -1e9; const toastQ = [];
  const covered = () => !!document.querySelector('.ov.on');
  { const own = e => { if (e.target && e.target.closest && e.target.closest('.ov.on')) tapAt = performance.now(); }; addEventListener('pointerdown', own, true); addEventListener('click', own, true); addEventListener('keydown', () => { if (covered()) tapAt = performance.now(); }, true); }
  function toastShow() {
    clearTimeout(toastT); const t = $('toast'), q = toastQ[0]; if (!q) { t.classList.remove('on'); toastCur = null; return; }
    if (!q[2] && covered()) { t.classList.remove('on'); toastCur = null; toastT = setTimeout(toastShow, 350); return; }
    toastQ.shift(); toastCur = q[0]; toastAt = performance.now(); t.textContent = q[0]; t.classList.add('on'); toastT = setTimeout(toastShow, toastQ.length ? Math.min(q[1], 1600) : q[1]);
    /* a sheet opened while this one was up: it steps back and takes its turn again once the sheet closes */
    clearInterval(toastW); if (!q[2]) toastW = setInterval(() => { if (toastCur !== q[0]) { clearInterval(toastW); return; } if (!covered()) return; clearInterval(toastW); if (performance.now() - toastAt < q[1] * .7) toastQ.unshift(q); toastShow(); }, 300);
  }
  function toast(msg, ms = 2200) {
    const cov = covered(), own = cov && performance.now() - tapAt < 900;
    if (msg === toastCur && !toastQ.length) { clearTimeout(toastT); toastT = setTimeout(toastShow, ms); return; } if (toastQ.some(q => q[0] === msg)) return;
    if (toastQ.length >= (cov ? 6 : 3)) toastQ.shift();
    if (own) { let k = toastQ.findIndex(q => !q[2]); if (k < 0) k = toastQ.length; toastQ.splice(k, 0, [msg, ms, true]); } else toastQ.push([msg, ms, false]);
    if (toastCur === null) return toastShow();
    clearTimeout(toastT); toastT = setTimeout(toastShow, Math.max(0, 1300 - (performance.now() - toastAt)));
  }
  let newsT = null, newsP = null; const newsQ = []; if (localStorage.getItem('nibblenook-quiet') === 'on') document.body.classList.add('quiet');
  function newsPump() {
    clearTimeout(newsP); newsP = null; if (!newsQ.length) return; if (covered()) { newsP = setTimeout(newsPump, 400); return; }
    const t = $('news'), q = newsQ.shift(), ms = newsQ.length && !q[2] ? Math.min(q[1], 2200) : q[1]; newsPut(t, q[0], q[2]); t.classList.add('on'); clearTimeout(newsT); newsT = setTimeout(() => newsOff(t), ms); if (newsQ.length) newsP = setTimeout(newsPump, ms + 250);
  }
  /* a news line may carry one small button (act = { label, go }), e.g. "Look" on a family member's show-off; the line takes taps only then */
  function newsPut(t, msg, act) { t.textContent = msg; t.classList.toggle('tap', !!act); if (act) { const b = document.createElement('button'); b.type = 'button'; b.className = 'newsb'; b.textContent = act.label; b.onclick = e => { e.stopPropagation(); newsOff(t); try { act.go(); } catch (err) { console.error(err); } }; t.appendChild(b); } }
  function newsOff(t) { t.classList.remove('on', 'tap'); }
  function news(msg, ms = 3800, act) {
    if (window.NNChat) try { NNChat.note(msg, act); } catch (e) {}   /* family news is also kept as a quiet line in the chat */
    const t = $('news'); if (!t || document.body.classList.contains('quiet')) return;
    if (!covered() && !newsQ.length) { newsPut(t, msg, act); t.classList.add('on'); clearTimeout(newsT); newsT = setTimeout(() => newsOff(t), ms); return; }
    if (newsQ.some(q => q[0] === msg)) return; if (newsQ.length >= 4) newsQ.shift(); newsQ.push([msg, ms, act]); if (!newsP) newsPump();
  }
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
    const S = Wd.SPOTS, hs = S.homes || {}, s = hs.barnaby || { x: S.shop.door.x + 2.5, z: S.shop.door.z }, m = hs.odalie || { x: S.museum.door.x + 3.2, z: S.museum.door.z + 1 };
    barnaby = addNPC('otter', 'Barnaby', s.x, s.z, 0, island); barnaby.fixed = true; barnaby.post = { x: s.x, z: s.z };
    odalie = addNPC('heron', 'Odalie', m.x, m.z, Math.atan2(S.museum.door.x - m.x, Math.abs(S.museum.door.z - m.z) + 6), island); odalie.fixed = true; odalie.post = { x: m.x, z: m.z };
    for (const v of VILLAGERS) { const n = addNPC(v.kind, v.name, v.home[0], v.home[1], 0, island); n.v = v; n.home = v.home; }
  }
  /* ---- a big island: who can be seen, and moving islanders about without anyone noticing ---- */
  const _sv = new THREE.Vector3();
  /* could the player see this spot of the island right now? (on screen, with a margin, and nearer than the hiding distance) */
  function seen(x, z, pad) {
    if (G.area !== 'island' || !G.started) return false; const d = Math.hypot(x - G.px, z - G.pz); if (d < 9) return true; if (d > FAR_IN) return false;
    _sv.set(x, Wd.H(x, z) + 1, z).project(cam); pad = pad == null ? .16 : pad; return _sv.z < 1 && Math.abs(_sv.x) < 1 + pad && Math.abs(_sv.y) < 1 + pad;
  }
  const dryAt = (x, z) => !Wd.waterAt(x, z) && !Wd.blocked(x, z, Wd.walkH(x, z));
  /* the nearest clear, dry ground to a point (the point itself if it is fine) */
  function clearSpot(x, z, a0) { if (dryAt(x, z)) return { x, z }; for (let r = .8; r <= 6.4; r += .8) for (let i = 0; i < 10; i++) { const a = (a0 || 0) + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * .628, qx = x + Math.sin(a) * r, qz = z + Math.cos(a) * r; if (dryAt(qx, qz) && Math.abs(Wd.walkH(qx, qz) - Wd.walkH(x, z)) < 1.2) return { x: qx, z: qz }; } return { x, z }; }
  function npcPut(n, x, z) { n.g.position.set(x, n.scene === island ? Wd.walkH(x, z) : 0, z); n.tx = x; n.tz = z; n.side = 0; }
  /* one step towards a point, slipping round whatever stands in the way; false when there is no way on */
  function npcStep(n, tx, tz, st) {
    const p = n.g.position, a0 = Math.atan2(tx - p.x, tz - p.z), sd = n.side || 1;
    for (const k of [0, .7, -.7, 1.3, -1.3, 1.9, -1.9]) { const a = a0 + k * sd, nx = p.x + Math.sin(a) * st, nz = p.z + Math.cos(a) * st; if (Wd.blocked(nx, nz, p.y)) continue;
      p.x = nx; p.z = nz; p.y = Wd.walkH(nx, nz); n.g.rotation.y += angTo(n.g.rotation.y, a) * .25; if (k) n.side = k * sd > 0 ? 1 : -1; return true; }
    return false;
  }
  /* send an islander somewhere far: at once if nobody can see either end; else they step in from just out of sight. Never a pop in plain view. Returns true if they were moved. */
  function npcSlip(n, x, z) {
    const p = n.g.position; if (n.scene !== island || seen(p.x, p.z)) return false;
    if (!seen(x, z)) { npcPut(n, x, z); return true; }
    const ux = x - G.px, uz = z - G.pz, ul = Math.hypot(ux, uz) || 1;
    for (let k = 4; k <= 64; k += 4) { const qx = x + ux / ul * k, qz = z + uz / ul * k; if (!seen(qx, qz) && dryAt(qx, qz)) { if (Math.hypot(qx - x, qz - z) < Math.hypot(p.x - x, p.z - z) - 4) { npcPut(n, qx, qz); n.tx = x; n.tz = z; return true; } break; } }
    return false;
  }
  function updateNPCs(dt) {
    for (const n of npcs) {
      if (n.scene !== G.scene) continue;
      let moving = false; const p = n.g.position, talking = G.ui && G.ui.npc === n, isle = n.scene === island;
      if (n.away && !talking) { const dx = n.post.x - p.x, dz = n.post.z - p.z, d = Math.hypot(dx, dz);   // on the way back to their post: a trot when it is far, and straight there once nobody is looking
        if (d < .2) { n.away = false; n.side = 0; } else if (d > 12 && (n.slipT = (n.slipT || 0) - dt) < 0 && (n.slipT = .4, npcSlip(n, n.post.x, n.post.z))) { if (Math.hypot(n.post.x - p.x, n.post.z - p.z) < .2) n.away = false; }
        else moving = npcStep(n, n.post.x, n.post.z, Math.min(d, (d > 14 ? 5.7 : 2.2) * dt)); }
      const far = isle && Math.hypot(G.px - p.x, G.pz - p.z) > (n.far ? FAR_IN : FAR_OUT);
      if (far !== !!n.far) { n.far = far; if (!n.hidCam) n.g.visible = !far; }
      if (n.away && !talking) { if (!far) A.animateNPC(n.g, G.t, moving); continue; }
      if (!n.fixed && n.home) {
        if (talking) { n.g.rotation.y = Math.atan2(G.px - p.x, G.pz - p.z); }
        else {
          const trip = isle ? Math.hypot(n.home[0] - p.x, n.home[1] - p.z) : 0;   // a routine spot far away (chatter.js moves `home`): hurry while watched, slip over when not
          if (trip > 14 && (n.slipT = (n.slipT || 0) - dt) < 0) { n.slipT = .5; npcSlip(n, n.home[0], n.home[1]); }
          if (far) continue;
          const dx = n.tx - p.x, dz = n.tz - p.z, d = Math.hypot(dx, dz);
          if (d > .3) { const sp = (n.kind === 'turtle' ? .6 : 1.3) * (trip > 14 ? 2 : 1) * dt; const nx = p.x + dx / d * sp, nz = p.z + dz / d * sp;
            if (!Wd.blocked(nx, nz, p.y)) { p.x = nx; p.z = nz; p.y = Wd.walkH(nx, nz); moving = true; n.g.rotation.y = Math.atan2(dx, dz); } else { n.tx = p.x; n.tz = p.z; } }
          else if ((n.wait -= dt) < 0) { n.wait = 3 + Math.random() * 6; const a = Math.random() * 6.28, r = Math.random() * 7; n.tx = n.home[0] + Math.cos(a) * r; n.tz = n.home[1] + Math.sin(a) * r; }
        }
      } else if (n.fixed && !far && Math.hypot(G.px - p.x, G.pz - p.z) < 6) {
        const want = Math.atan2(G.px - p.x, G.pz - p.z); n.g.rotation.y += angTo(n.g.rotation.y, want) * Math.min(1, dt * 3);
      }
      if (!far) A.animateNPC(n.g, G.t, moving);
    }
  }

  /* ================= controls ================= */
  const joy = { id: null, x: 0, y: 0, dx: 0, dy: 0 }, camDrag = { id: null, x: 0, y: 0 }, pinch = { id: null }, taps = {}, deadPtr = {};
  const PINCH_MS = 300, STICK_DEAD = 9, AXIS_PX = 14, TILT_RATIO = 1.8, LOOK_BAND = 24;   // two fingers down together are a pinch wherever they land; a drag on the island is a turn or a tilt, never both
  const joyOff = () => { joy.id = null; joy.dx = joy.dy = 0; $('joy').classList.remove('on'); $('knob').style.transform = ''; };
  /* a second finger joins the first (id a, now at ax, ay): the pair becomes a pinch. Whatever the first finger had begun (the walk stick, a camera turn) is dropped and its camera turn undone. */
  function pinchStart(a, ax, ay, e) {
    if (a === joy.id) joyOff();
    if (a === camDrag.id) { if (camDrag.c0 && performance.now() - camDrag.t0 < PINCH_MS * 2) { const c = camDrag.c0; G.yaw = c.yaw; G.pitch = c.pitch; G.adjY = c.adjY; G.adjP = c.adjP; G.lk.y = c.ly; G.lk.p = c.lp; if (G.sky && c.sp != null) G.sky.p = c.sp; } camDrag.id = null; }
    delete taps[a]; delete taps[e.pointerId];
    pinch.id = e.pointerId; pinch.a = a; pinch.x = e.clientX; pinch.y = e.clientY; pinch.ax = ax; pinch.ay = ay; pinch.d0 = Math.max(24, Math.hypot(pinch.x - ax, pinch.y - ay)); pinch.lk = G.lookOn; pinch.z0 = pinch.lk ? G.lk.z : G.camD;
  }
  function pinchEnd(id) { const other = id === pinch.id ? pinch.a : pinch.id; pinch.id = null; pinch.a = null; if (other != null) { deadPtr[other] = 1; delete taps[other]; } }   // the finger left on the glass does nothing until it lifts too
  function uiOpen() { return G.showing || G.deco || !!G.view || !!G.photo || !!G.fb || !!document.querySelector('.ov.on') || $('dialog').classList.contains('on'); }
  cv.addEventListener('pointerdown', e => {
    AU.unlock(); if (!G.started) return;
    if (G.deco) { NNNook.pointer('down', e); try { cv.setPointerCapture(e.pointerId); } catch (_) {} return; }
    const now = performance.now(), finger = e.pointerType !== 'mouse', stickable = TOUCH && finger && e.clientX < innerWidth * .5 && joy.id === null;
    delete deadPtr[e.pointerId];
    if (pinch.id !== null) { try { cv.setPointerCapture(e.pointerId); } catch (_) {} if (finger) deadPtr[e.pointerId] = 1; return; }   // a third finger during a pinch is ignored
    taps[e.pointerId] = { x: e.clientX, y: e.clientY, t: now };
    const joyNew = joy.id !== null && (now - joy.t0 < PINCH_MS || !joy.used), camNew = camDrag.id !== null && camDrag.touch && (now - camDrag.t0 < PINCH_MS || !camDrag.moved);   // is the finger already down still 'new' (just landed, or has not gone anywhere)?
    if (finger && joy.id !== null && camDrag.id === null && joyNew) pinchStart(joy.id, joy.lx, joy.ly, e);   // left finger then another: a pinch, not a walk
    else if (finger && camDrag.id !== null && camDrag.touch && (!stickable || camNew)) pinchStart(camDrag.id, camDrag.lx, camDrag.ly, e);   // a second finger beside a camera finger: a pinch, unless the camera is really being turned and this one can be the stick
    else if (stickable) {
      joy.id = e.pointerId; joy.x = joy.lx = joy.sx = e.clientX; joy.y = joy.ly = joy.sy = e.clientY; joy.dx = joy.dy = 0; joy.t0 = now; joy.used = false; if (document.body.classList.contains('joyghost')) { document.body.classList.remove('joyghost'); try { localStorage.setItem('nibblenook-joyed', '1'); } catch (_) {} }
      const j = $('joy'); j.style.left = e.clientX + 'px'; j.style.top = e.clientY + 'px'; j.classList.add('on'); $('knob').style.transform = '';
    } else if (camDrag.id === null) { camDrag.id = e.pointerId; camDrag.x = camDrag.sx = camDrag.lx = e.clientX; camDrag.y = camDrag.sy = camDrag.ly = e.clientY; camDrag.go = !G.lookOn; camDrag.t0 = now; camDrag.touch = finger; camDrag.moved = false; camDrag.axis = ''; camDrag.minor = 0;
      camDrag.c0 = { yaw: G.yaw, pitch: G.pitch, adjY: G.adjY, adjP: G.adjP, ly: G.lk.y, lp: G.lk.p, sp: G.sky ? G.sky.p : null }; }   // indoors a drag has to travel a little before it turns the room, so a tap on a piece stays a tap
    else if (finger) deadPtr[e.pointerId] = 1;
    try { cv.setPointerCapture(e.pointerId); } catch (_) {}
  });
  cv.addEventListener('pointermove', e => {
    if (G.deco) { NNNook.pointer('move', e); return; }
    if (deadPtr[e.pointerId]) return;
    if (e.pointerId === joy.id) { let dx = e.clientX - joy.x, dy = e.clientY - joy.y; const d = Math.hypot(dx, dy), m = 56; joy.lx = e.clientX; joy.ly = e.clientY; if (Math.hypot(e.clientX - joy.sx, e.clientY - joy.sy) > STICK_DEAD) joy.used = true;
      if (d > m) { joy.x += dx * (1 - m / d); joy.y += dy * (1 - m / d); dx *= m / d; dy *= m / d; const j = $('joy'); j.style.left = joy.x + 'px'; j.style.top = joy.y + 'px'; }   // the stick follows your thumb, so you never run out of room
      const k = d < 9 ? 0 : Math.min(1, (Math.min(d, m) - 9) / (m * .62 - 9)) / (Math.min(d, m) || 1); joy.dx = dx * k; joy.dy = dy * k; $('knob').style.transform = `translate(${dx}px,${dy}px)`; }
    else if (pinch.id !== null && (e.pointerId === pinch.id || e.pointerId === pinch.a)) { if (e.pointerId === pinch.id) { pinch.x = e.clientX; pinch.y = e.clientY; } else { pinch.ax = e.clientX; pinch.ay = e.clientY; }
      camZoom(pinch.z0 * pinch.d0 / Math.max(24, Math.hypot(pinch.x - pinch.ax, pinch.y - pinch.ay)), pinch.lk); }
    else if (e.pointerId === camDrag.id) { if (e.pointerType === 'mouse' && e.buttons === 0) { camDrag.id = null; return; }
      camDrag.lx = e.clientX; camDrag.ly = e.clientY; const sx = e.clientX - camDrag.sx, sy = e.clientY - camDrag.sy, far = Math.hypot(sx, sy); if (far > STICK_DEAD) camDrag.moved = true;
      if (!camDrag.go) { if (far < 8) return; camDrag.go = true; camDrag.x = e.clientX; camDrag.y = e.clientY; }
      let dy = (e.clientX - camDrag.x) * .008, dp = (e.clientY - camDrag.y) * .004; const mx = e.clientX - camDrag.x, my = e.clientY - camDrag.y; camDrag.x = e.clientX; camDrag.y = e.clientY;
      if (cineMode()) { G.adjY -= dy; G.adjP += dp; return; }
      if (G.sky && !G.interior) { camTurn(dy, dp); return; }   // looking up at the sky: free both ways
      if (G.lookOn) {   // indoors both ways are free, but a drag that set off along one way has to wander clearly across before the other way joins in
        if (!camDrag.axis) { if (far < AXIS_PX) return; camDrag.axis = Math.abs(sx) >= Math.abs(sy) * TILT_RATIO ? 'x' : Math.abs(sy) >= Math.abs(sx) * TILT_RATIO ? 'y' : 'f'; camDrag.minor = 0; }
        if (camDrag.axis === 'x') { camDrag.minor += my; if (Math.abs(camDrag.minor) > LOOK_BAND) camDrag.axis = 'f'; dp = 0; }
        else if (camDrag.axis === 'y') { camDrag.minor += mx; if (Math.abs(camDrag.minor) > LOOK_BAND) camDrag.axis = 'f'; dy = 0; }
        camTurn(dy, dp); return; }
      /* the island (and rooms without their own camera): a drag is a turn unless it sets off clearly up or down; then it is a tilt and nothing else */
      if (!camDrag.axis) { if (far < AXIS_PX) { camTurn(dy, 0); return; } camDrag.axis = Math.abs(sy) >= Math.abs(sx) * TILT_RATIO ? 'y' : 'x'; if (camDrag.axis === 'y') { camTurn(0, sy * .004); return; } }
      if (camDrag.axis === 'y') camTurn(0, dp); else camTurn(dy, 0); }
  });
  function endPtr(e) { if (G.deco) NNNook.pointer('up', e); if (deadPtr[e.pointerId]) { delete deadPtr[e.pointerId]; delete taps[e.pointerId]; return; }
    if (pinch.id !== null && (e.pointerId === pinch.id || e.pointerId === pinch.a)) { pinchEnd(e.pointerId); delete taps[e.pointerId]; return; }
    if (e.pointerId === joy.id) joyOff(); if (e.pointerId === camDrag.id) camDrag.id = null;
    const tp = taps[e.pointerId], held = tp ? performance.now() - tp.t : 0, slid = tp ? Math.hypot(e.clientX - tp.x, e.clientY - tp.y) : 0; delete taps[e.pointerId];
    if (tp && e.type === 'pointerup' && (held < 320 ? slid < 12 : held < 700 && slid <= 8)) {   /* a quick tap, or a slow careful press that stayed put */ if (G.view) X.emit('viewtap', e.clientX, e.clientY); else if (soTap(e.clientX, e.clientY)) {} else if (G.interior && !uiOpen()) X.emit('roomtap', e.clientX, e.clientY); else if (uiOpen() || !X.tapHooks.some(h => h(e.clientX, e.clientY))) tapCast(e.clientX, e.clientY); } }
  addEventListener('pointerup', endPtr); addEventListener('pointercancel', endPtr);
  const setZoom = d => { G.camD = clamp(d, 11, 38); localStorage.setItem('nibblenook-zoom2', G.camD.toFixed(1)); };
  /* ---- looking around (nineteenth pass) ----
     Indoors, while a room's own cam() is in charge (G.lookOn), the player's drag, pinch and wheel ride on top of the room's
     shot as G.lk: y = turned round the room's target, p = tilted (minus looks up), z = zoom (times the room's distance).
     A room may narrow or widen the range with look: { yaw, up, down, zoomIn, zoomOut } (BUILD_API.md "Rooms"). The zoom is
     remembered per kind of room on the device; the turn and tilt last while you stay in that room. On the island the same
     drag tilts G.pitch from the usual high angle down to TILT_LO, and the Look up view (G.sky) shows the night sky. */
  const LOOK0 = { yaw: 1.4, up: .55, down: .6, zoomIn: .5, zoomOut: 2.4 }, lookZ = (() => { try { const o = JSON.parse(localStorage.getItem('nibblenook-lookz') || '{}') || {}; let cut = 0; for (const k in o) if (!(o[k] > 1)) { delete o[k]; cut = 1; } if (cut) localStorage.setItem('nibblenook-lookz', JSON.stringify(o)); return o; } catch (e) { return {}; } })();   // only a zoom further out than a room's own is remembered; a closer one is forgotten
  function lookSet(y, p, z, keep) { const r = G.interior, L = (r && r.look) || LOOK0, K = G.lk; K.y = clamp(y, L.yawMin != null ? L.yawMin : -L.yaw, L.yawMax != null ? L.yawMax : L.yaw); K.p = clamp(p, -L.up, L.down); z = clamp(z, L.zoomIn, L.zoomOut);
    if (z !== K.z) { K.z = z; if (keep && r) { const kk = r.lookKind || 'room'; if (z > 1.005) lookZ[kk] = +z.toFixed(2); else delete lookZ[kk]; try { localStorage.setItem('nibblenook-lookz', JSON.stringify(lookZ)); } catch (e) {} } } }
  function camTurn(dy, dp) { G.camHome = 0; G.camTouchT = G.t;
    if (G.lookOn) lookSet(G.lk.y - dy, G.lk.p + dp, G.lk.z);
    else if (G.sky && !G.interior) { G.yaw -= dy; G.sky.p = clamp(G.sky.p + dp, -.5, .16); }
    else { G.yaw -= dy; G.pitch = clamp(G.pitch + dp, G.interior ? Math.min(G.pitch, .45) : TILT_LO, 1.2); } }
  function camZoom(v, lk) { G.camHome = 0; G.camTouchT = G.t; if (lk) { if (G.lookOn) lookSet(G.lk.y, G.lk.p, v, true); } else setZoom(v); }
  const atSea = () => !!(Wd.OPEN && Math.hypot(G.px - Wd.OPEN.x, G.pz - Wd.OPEN.z) < Wd.OPEN.r + 6), momOn = () => !!(window.NNBuildings && NNBuildings.moment && NNBuildings.moment());
  const homePitch = () => { const r = G.interior; return r ? (r.pitch != null ? r.pitch : r.kind === 'museum' ? .33 : HIGH) : HIGH; };
  /* Should the reset button show? 0 = no, 1 = a little off (the button fades after eight quiet seconds), 2 = clearly away (it stays).
     On the island turning is ordinary play and zoom is the player's own remembered choice, so only a tilt (or the sky view) counts.
     Indoors a turn or tilt in this room counts, and a zoom changed during this visit (G.lk.z0 = the zoom you came in with). */
  function camAway() {
    if (!G.started || G.fish || G.aim || G.camHome || lastCine || uiOpen() || (save.intro != null && save.intro < 9)) return 0;
    if (G.sky) return 2;
    if (G.lookOn) { const K = G.lk, dz = Math.abs(K.z - (K.z0 || 1)), ay = Math.abs(K.y), ap = Math.abs(K.p), came = Math.abs(K.z - 1) > .08 && G.t - (K.tIn || 0) < 9;   // came in with a remembered zoom: the way back is offered for the first few seconds
      return ay > .45 || ap > .25 || dz > .3 ? 2 : ay > .1 || ap > .06 || dz > .06 || came ? 1 : 0; }
    const r = G.interior; if (!r && (atSea() || momOn() || G.area !== 'island')) return 0;
    const dp = Math.abs(G.pitch - homePitch()), dy = r ? Math.abs(angTo(G.yaw, r.yaw || 0)) : 0; return dp > .2 || dy > .6 ? 2 : dp > .06 || dy > .15 ? 1 : 0;
  }
  /* the reset button (and H, and a double-click on the ground): ease back to the usual angle for where you are. On the island the
     button leaves your remembered zoom alone; Settings > Camera > Reset (full) puts the zoom back as well. Indoors the room's zoom goes back to its built-in default. */
  function camHome(full) { if (!G.started || G.deco) return; if (G.sky) skyOff(); G.camHome = full === true ? 2 : 1; G.camTouchT = G.t; AU.sfx('ui'); told.camhome = (told.camhome || 0) + 1; toldSave(); if (told.camhome >= 2) document.body.classList.add('camknown'); }
  function camHomeStep(dt) {
    const k = 1 - Math.exp(-dt * 5.5), r = G.interior, K = G.lk, y0 = (r && r.yaw) || 0, p0 = homePitch(), zoom = G.camHome === 2; let far = 0;
    if (G.lookOn) { K.y -= K.y * k; K.p -= K.p * k; K.z += (1 - K.z) * k; far = Math.abs(K.y) + Math.abs(K.p) + Math.abs(K.z - 1);
      if (far < .012) { K.y = K.p = 0; K.z = 0; lookSet(0, 0, 1, true); K.z0 = 1; G.camHome = 0; } return; }
    if (!r && (atSea() || momOn())) { G.camHome = 0; return; }
    const ay = angTo(G.yaw, y0); G.yaw += ay * k; G.pitch += (p0 - G.pitch) * k; if (zoom) G.camD += (DEF_D - G.camD) * k; far = Math.abs(ay) + Math.abs(p0 - G.pitch) + (zoom ? Math.abs(DEF_D - G.camD) * .05 : 0);
    if (far < .012) { G.yaw = y0; G.pitch = p0; if (zoom) setZoom(DEF_D); G.camHome = 0; }
  }
  /* Look up: on a clear night the camera drops low behind you and turns to the sky (stars, the moon, shooting stars on meteor nights) */
  function skyCan() { const c = G.clock; return !!(G.started && c && c.part === 'night' && c.weather === 'sunny' && G.area === 'island' && !G.interior && !G.fish && !G.aim && !atSea() && !(save.intro != null && save.intro < 9)); }
  function skyOn() { if (G.sky || !skyCan() || uiOpen()) return; G.sky = { p: 0 }; G.skyT = 1.6; G.camTouchT = G.t; G.runTog = false; G.camHome = 0; AU.sfx('ui'); document.body.classList.add('skyview'); told.sky = (told.sky || 0) + 1; toldSave(); }
  function skyOff() { if (!G.sky) return; G.sky = null; G.skyT = 1.2; document.body.classList.remove('skyview'); }
  const skyFlip = () => { if (G.sky) skyOff(); else skyOn(); };
  let bugLean = (() => { try { return localStorage.getItem('nibblenook-buglean') !== 'off'; } catch (e) { return true; } })();   // Settings > Camera: the gentle lean toward a bug you are creeping up on
  cv.addEventListener('wheel', e => { G.camHome = 0; G.camTouchT = G.t; if (G.lookOn) lookSet(G.lk.y, G.lk.p, G.lk.z * Math.exp(e.deltaY * .0012), true); else setZoom(G.camD + e.deltaY * .01); }, { passive: true });
  cv.addEventListener('dblclick', e => {   // laptops: a double-click on the ground (not the water, which casts) puts the camera back
    if (!G.started || TOUCH || uiOpen() || G.fish || G.aim || G.deco || lastCine) return;
    if (!G.interior) { tapN.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); tapRay.setFromCamera(tapN, cam); const o = tapRay.ray.origin, d = tapRay.ray.direction; if (d.y > -.02) return;
      tapV.copy(o).addScaledVector(d, (G.py - o.y) / d.y); const q = Wd.waterAt(tapV.x, tapV.z); if (q && Wd.H(tapV.x, tapV.z) < q.y) return; }
    camHome(); });
  const typing = e => { const t = e.target; return !!(t && t.tagName && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)); };   /* keys typed into a text box never walk, cast or close things */
  addEventListener('keydown', e => {
    if (typing(e)) return;
    if (e.repeat && (e.code === 'Space' || e.code === 'KeyE')) return;
    keys[e.code] = true; AU.unlock();
    if (!G.started) { if (e.code === 'Space' || e.code === 'Enter') $('bStart').click(); return; }
    if (G.deco) { NNNook.key(e.code); return; }
    if (e.code === 'Enter' && !uiOpen() && !G.fish && !e.repeat && window.NNChat && NNChat.focus()) { e.preventDefault(); return; }   // type to family who are here
    if (e.code === 'KeyM' && !uiOpen()) { toggleMap(); return; }
    if (e.code === 'Escape') { if (document.body.classList.contains('mapbig')) toggleMap(false); else if (uiOpen()) closeAll(); else openMenu(); }
    if (e.code === 'Escape' && $('soCard') && $('soCard').classList.contains('on')) { soClose(); return; }
    if (uiOpen()) { if (e.code === 'Space' && $('soCard') && $('soCard').classList.contains('on')) { const b = $('soNice'); if (b.disabled) soClose(); else b.click(); return; } if (e.code === 'Space' && $('dialog').classList.contains('on')) { const b = $('dBtns').querySelector('.p') || $('dBtns').querySelector('button'); if (b) b.click(); } if (e.code === 'Space' && $('catch').classList.contains('on')) { const b = $('cBtns').querySelector('.p'); if (b) b.click(); } return; }
    if (e.code === 'Space') { G.holding = true; action(true); e.preventDefault(); }
    if (e.code === 'KeyE') interact();
    if (e.code === 'KeyB') useBait();
    if (e.code === 'KeyH' && !e.repeat) camHome();
    if (e.code === 'KeyU' && !e.repeat) skyFlip();
    if (e.code === 'KeyT' && !e.repeat) soLatest();
    if (e.code === 'KeyG' && !e.repeat && SO.lookP && SO.lookP.shown) soOpen(SO.lookP.shown);
  });
  addEventListener('keyup', e => { if (typing(e)) return; keys[e.code] = false; if (e.code === 'Space') { G.holding = false; releaseAim(); } });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; G.holding = false; G.aim = null; });
  const bAct = $('bAct');
  /* Run: a button you tap on and off (phones), or hold V (laptops). G.runOn = the switch, G.running = on and really moving.
     It switches itself off when you cast, tiptoe, talk, sit, board a boat, go indoors or open a panel; tiptoe always wins. */
  const bRun = $('bRun') || (() => { const b = document.createElement('button'); b.className = 'act small'; b.id = 'bRun'; b.setAttribute('aria-label', 'Run'); b.innerHTML = '<span>Run</span><b>V</b>'; $('acts').insertBefore(b, bAct); return b; })();
  { const sm = $('reel').querySelector('.rtitle small'); if (sm) sm.textContent = 'Let go when it runs or the bar turns red.'; }
  /* One-time explanations are remembered per player, so a second family member on the same device still gets each one.
     The old device-wide list belongs to whoever plays here first after this change (nibblenook-told-owner); everyone else starts clean.
     finds.js keeps its own small list under 'nibblenook-runtold': toldLoad() swaps that key to the player who is playing. */
  const TOLD = 'nibblenook-told', RUNTOLD = 'nibblenook-runtold'; let told = {}, toldKey = TOLD;
  const toldSave = () => lsSet(toldKey, JSON.stringify(told));
  function toldLoad() { const id = G.me.id || 'anon'; toldKey = TOLD + '-' + id; let own = lsGet(TOLD + '-owner'); if (!own) { own = id; lsSet(TOLD + '-owner', own); }
    let t = null; try { t = JSON.parse(lsGet(toldKey) || (own === id ? lsGet(TOLD) : null) || '{}'); } catch (e) {} told = t && typeof t === 'object' && !Array.isArray(t) ? t : {}; document.body.classList.toggle('camknown', (told.camhome || 0) >= 2);
    const was = lsGet(RUNTOLD + '-who') || own; if (was !== id) { const cur = lsGet(RUNTOLD); if (cur != null) lsSet(RUNTOLD + '-' + was, cur); const mine = lsGet(RUNTOLD + '-' + id); if (mine != null) lsSet(RUNTOLD, mine); else try { localStorage.removeItem(RUNTOLD); } catch (e) {} } lsSet(RUNTOLD + '-who', id); }
  function once(k, msg, ms) { if (told[k]) return false; told[k] = 1; toldSave(); if (msg) toast(msg, ms || 4600); return true; }   // a quiet line the first time something new matters, then never again on this device
  function runAllowed() { return G.started && G.area === 'island' && !G.interior && !G.fish && !G.aim && !uiOpen() && !(Wd.OPEN && Math.hypot(G.px - Wd.OPEN.x, G.pz - Wd.OPEN.z) < Wd.OPEN.r + 6); }
  function runTick(tip) {
    const can = runAllowed(), ok = can && !tip; if (!ok) G.runTog = false;
    const want = ok && (G.runTog || !!keys.KeyV);
    if (want !== G.runOn) { G.runOn = want; bRun.classList.toggle('lit', want); X.emit('run', want); if (want && save.stats.caught >= 3) once('run', 'Running is quick, but fish and bugs scatter when you run close. Walk near the water.'); }
    const show = G.started && G.area === 'island' && !G.interior && !G.fish && !(Wd.OPEN && Math.hypot(G.px - Wd.OPEN.x, G.pz - Wd.OPEN.z) < Wd.OPEN.r + 6);
    if (show !== G.runShow) { G.runShow = show; bRun.classList.toggle('show', show); document.body.classList.toggle('runbtn', show); }
  }
  bRun.addEventListener('pointerdown', e => { e.preventDefault(); AU.unlock(); if (!G.started) return; const on = !G.runOn; G.runTog = on; AU.sfx('ui');
    if (on && !runAllowed()) { G.runTog = false; return; } if (on && (G.tiptoe || keys.ShiftLeft || keys.ShiftRight)) toast('Tiptoeing: you can\u2019t run this close to a bug.', 2200); });
  /* little dust puffs under running feet on paths and sand: six sprites, made once */
  const dust = []; let dustN = 0;
  function dustPuff(x, y, z) {
    if (!Wd.TX || !Wd.TX.glow) return; if (dust.length < 6) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: Wd.TX.glow, color: '#eadfc4', transparent: true, opacity: 0, depthWrite: false })); m.visible = false; island.add(m); dust.push({ m, t: 9 }); }
    const o = dust[dustN++ % dust.length]; o.t = 0; o.m.position.set(x + (Math.random() - .5) * .3, y + .12, z + (Math.random() - .5) * .3); o.m.visible = true;
  }
  function updateDust(dt) { for (const o of dust) { if (!o.m.visible) continue; o.t += dt; const u = o.t / .55; if (u >= 1) { o.m.visible = false; continue; } o.m.position.y += dt * .5; o.m.scale.setScalar(.35 + u * .9); o.m.material.opacity = .42 * (1 - u); } }
  bAct.addEventListener('pointerdown', e => { e.preventDefault(); AU.unlock(); G.holding = true; bAct.classList.add('held'); try { bAct.setPointerCapture(e.pointerId); } catch (_) {} action(true); if (G.aim) { G.aim.sx = e.clientX; G.aim.sy = e.clientY; G.aim.touch = e.pointerType !== 'mouse'; } });
  bAct.addEventListener('pointermove', e => { const a = G.aim; if (!a || !a.touch) return; a.mx = e.clientX - a.sx; a.my = e.clientY - a.sy; if (Math.hypot(a.mx, a.my) > 10) a.drag = true; });
  const relAct = () => { G.holding = false; bAct.classList.remove('held'); releaseAim(); };
  bAct.addEventListener('pointerup', relAct); bAct.addEventListener('pointercancel', relAct);
  $('bBait').onclick = () => useBait();
  $('bSay').onclick = () => { AU.sfx('ui'); if (window.NNChat) NNChat.toggle(); };   /* the speech button opens and closes the family chat (chat.js) */
  $('bMenu').onclick = () => { AU.sfx('ui'); openMenu(); };
  setTimeout(() => { try { fsButton(); } catch (e) {} }, 0);

  /* ================= areas (island / museum / nook) ================= */
  function areaBlocked(x, z, fromY) {
    if (G.area === 'island') return Wd.blocked(x, z, fromY);
    const r = G.interior; if (x < r.bounds.x0 || x > r.bounds.x1 || z < r.bounds.z0 || z > r.bounds.z1) return true;
    for (const c of r.colliders || []) if (x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1) return true;
    return false;
  }
  function groundY(x, z) { return G.area === 'island' ? Wd.walkH(x, z) : 0; }
  /* Room diet. A built room keeps big painted sheets (several megabytes of 2D canvas each), and an iPhone caps the total
     canvas memory of a page, so only the room you are in and the ROOM_KEEP rooms you used last stay built. A room whose def
     says canFree is let go whole: its islander leaves the lists, its geometries and textures are disposed properly (three.js
     uploads a shared one again by itself when it is next drawn), sheets marked _nnRoom (made by that room, used nowhere
     else) are shrunk so the phone gets the memory back at once, and def.room is cleared, so the next visit builds it again
     exactly as a first visit does. Runs only on a room change, behind the fade; nothing per frame. */
  const ROOM_KEEP = 2, CANVAS_SOFT = 150; let roomTick = 0;
  function freeRoom(def) {
    const room = def.room; if (!room || room === G.interior || !def.canFree || !room.scene) return false;
    if (def.onFree) try { def.onFree(room); } catch (e) { console.error(e); }
    const top = o => { while (o.parent) o = o.parent; return o; };
    for (let i = npcs.length - 1; i >= 0; i--) if (npcs[i].scene === room.scene) npcs.splice(i, 1);
    for (let i = tags.length - 1; i >= 0; i--) if (top(tags[i]) === room.scene) tags.splice(i, 1);
    const seen = new Set(), tex = t => { if (!t || !t.isTexture || seen.has(t)) return; seen.add(t); t.dispose(); const c = t.image; if (c && c._nnRoom && c.getContext) { t.image = null; c.width = c.height = 1; } };
    room.scene.traverse(o => { if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); o.geometry.dispose(); } if (o.isInstancedMesh && o.dispose) o.dispose();
      const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      for (const m of ms) { for (const slot of ['map', 'alphaMap', 'emissiveMap']) tex(m[slot]); if (m.uniforms) for (const u in m.uniforms) tex(m.uniforms[u] && m.uniforms[u].value); } });
    def.room = null; return true;
  }
  function trimRooms(keep) {
    const list = []; for (const k in X.rooms) { const d = X.rooms[k]; if (d.room && d.canFree && d.room !== G.interior) list.push(d); }
    list.sort((a, b) => (b.usedAt || 0) - (a.usedAt || 0)); let n = 0; for (let i = Math.max(0, keep); i < list.length; i++) if (freeRoom(list[i])) n++;
    if (n && window.NNFishArt && NNFishArt.trim) NNFishArt.trim(keep === 0);
    return n;
  }
  function roomDiet() {
    try { trimRooms(ROOM_KEEP);
      const mb = window.NNSafe && NNSafe.canvasMB ? NNSafe.canvasMB() : 0;
      if (mb > CANVAS_SOFT) { trimRooms(0); if (window.NNFindArt && NNFindArt.trim) NNFindArt.trim(); if (NNSafe.notes) NNSafe.notes.push('canvas memory at ' + Math.round(mb) + ' MB: rooms and picture caches let go'); }
    } catch (e) { console.error(e); if (window.NNSafe) NNSafe.errors.push('roomDiet: ' + e); }
  }
  function enter(kind, opts = {}) {
    stopFishing(true);
    let room; const def = X.rooms[kind];
    if (def) { room = def.room = def.room || Object.assign(def.build(), { id: kind, def }); room.kind = room.kind || def.place || kind; def.usedAt = ++roomTick;
      if (room.curator && !room.npc) { room.npc = addNPC('heron', 'Odalie', room.curator.x, room.curator.z, room.curator.ry == null ? -.6 : room.curator.ry, room.scene); room.npc.fixed = true; } }
    else if (kind === 'museum') { museumRoom = museumRoom || NNInteriors.buildMuseum(); room = museumRoom; room.setFish(save.museum, BYID); room.setFinds(save.museumF, FINDS);
      if (!(G.interior && G.interior.npc) || odalieIn) { odalieIn = addNPC('heron', 'Odalie', room.curator.x, room.curator.z, -.6, room.scene); odalieIn.fixed = true; } }
    else { nookRoom = nookRoom || NNNook.room(); room = nookRoom; const v = opts.visit;
      G.visiting = v || null; room.load(v ? v.nook : save.nook, !!v); room.setOwner(v ? `${v.name}'s Nook` : 'Your Nook'); }
    if (!room.faded) { room.faded = true; const bx = new THREE.Box3(), sz = new THREE.Vector3(); room.scene.updateMatrixWorld(true);   // walls and doors dissolve when they'd hide you
      room.scene.traverse(o => { if (o.isMesh && o.material.isMeshLambertMaterial && !o.material.transparent && bx.setFromObject(o).getSize(sz).y > .8 && !npcs.some(n => { let p = o; while (p && p !== n.g) p = p.parent; return p; })) { o.material = Wd.fadeable(o.material.clone()); } }); }
    island.remove(me); room.scene.add(me);
    if (G.interior && G.interior !== room) { G.interior.scene.remove(me); if (G.interior.onLeave) try { G.interior.onLeave(); } catch (e) { console.error(e); } }
    if (room.exit) { if (!room.outTag) { room.outTag = A.label('Way out ▼', { h: .5 }); room.scene.add(room.outTag); } room.outTag.position.set(room.exit.x, .3, room.exit.z + 1.1); }   // the door is easy to miss from above
    G.snapCam = true;
    const sp = def && opts.at && room.spawns && room.spawns[opts.at] || room.spawn;
    softBack(room.scene); G.interior = room; G.scene = room.scene; G.area = def ? def.area || kind : kind === 'museum' ? 'museum' : 'nook:' + (opts.visit ? opts.visit.id : G.me.id);
    G.px = sp.x; G.pz = sp.z; G.py = 0; G.ry = sp.ry; G.yaw = room.yaw || 0; G.pitch = room.pitch != null ? room.pitch : kind === 'museum' ? .33 : HIGH;
    if (!room.lookKind) { room.lookKind = (def && def.place) || room.kind || String(kind).split(':')[0]; room.look = Object.assign({}, LOOK0, room.look || {}); }   // each room starts from its own shot; only the zoom is remembered, per kind of room
    skyOff(); G.camHome = 0; G.lookOn = false; G.lk.z = 0; lookSet(0, 0, lookZ[room.lookKind] > 1 ? lookZ[room.lookKind] : 1); G.lk.z0 = G.lk.z; G.lk.tIn = G.t; G.camTouchT = Math.abs(G.lk.z - 1) > .08 ? G.t : -99;
    if (def && room.onEnter) try { room.onEnter(opts.from || null, opts); } catch (e) { console.error(e); if (window.NNSafe) NNSafe.errors.push(String(e)); }   // the museum is looked at more level, so the cabinets on the back wall are in view
    document.body.classList.add('inside'); toggleMap(false);
    AU.sfx('door'); for (const p of peerViews.values()) placePeer(p);
    if (def) { statusNow(); X.emit('room', kind, opts.from || null); }
    else if (window.ONLINE) ONLINE.setStatus(kind === 'museum' ? 'Nibble Nook · in the Museum' : opts.visit ? `Nibble Nook · visiting ${opts.visit.name}'s nook` : 'Nibble Nook · at home');
    roomDiet();
  }
  /* A room seen from a fixed camera leaves part of the screen outside its walls: the strip under the room on an upright phone,
     the space round a "dollhouse" view on a wide screen. Flat near-black there reads as a rendering gap, so a dark, fog-free
     room colour becomes a soft glow in the room's own key: lighter and warmer toward the floor, a hint of lamplight low in the
     middle. One 32 x 128 texture per colour, kept for good (a handful in all); rooms with a bright or fogged backdrop keep theirs. */
  const softBacks = {};
  function softBack(scene) {
    const b = scene && scene.background; if (!b || !b.isColor || scene.fog) return; const h = {}; b.getHSL(h); if (h.l > .22) return;
    const key = b.getHexString(); let t = softBacks[key];
    if (!t) { const c = document.createElement('canvas'); c.width = 32; c.height = 128; const g = c.getContext('2d'), col = (dl, ds, a) => { const q = new THREE.Color().setHSL(h.h, clamp(h.s * (ds || 1), 0, 1), clamp(h.l + dl, 0, 1)); return `rgba(${Math.round(q.r * 255)},${Math.round(q.g * 255)},${Math.round(q.b * 255)},${a == null ? 1 : a})`; };
      const lin = g.createLinearGradient(0, 0, 0, 128); lin.addColorStop(0, col(.075)); lin.addColorStop(.42, col(.11)); lin.addColorStop(.8, col(.18, .95)); lin.addColorStop(1, col(.14, .95)); g.fillStyle = lin; g.fillRect(0, 0, 32, 128);
      const rad = g.createRadialGradient(16, 100, 2, 16, 100, 44); rad.addColorStop(0, col(.26, .9, .5)); rad.addColorStop(1, col(.2, .9, 0)); g.fillStyle = rad; g.fillRect(0, 0, 32, 128);
      t = softBacks[key] = new THREE.CanvasTexture(c); if (THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
    scene.background = t;
  }
  function leave() {
    const was = G.interior; if (!was) return; was.scene.remove(me); island.add(me); if (was.def && was.onLeave) try { was.onLeave(); } catch (e) { console.error(e); }
    const spot = was.def && was.def.out ? was.def.out() : was.kind === 'museum' ? Wd.SPOTS.museum.door : G.visitDoor || Wd.SPOTS.nook.door; G.visitDoor = null;
    G.interior = null; G.scene = island; G.area = 'island'; G.visiting = null;
    { const q = clearSpot(spot.x, spot.z + 1.2); G.px = q.x; G.pz = q.z; } G.py = Wd.walkH(G.px, G.pz); G.ry = 0; G.yaw = 0; G.pitch = HIGH; G.lookOn = false; G.camHome = 0; document.body.classList.remove('inside');
    AU.sfx('door'); for (const p of peerViews.values()) placePeer(p); statusNow(); if (was.def) X.emit('room', null, was.id);
    roomDiet();
  }
  /* walking between rooms: a short fade, then the next room (a door of the room you are in, or X.goRoom from an add-on) */
  let fading = false;
  function goRoom(id, at) {
    if (fading) return; if (id && !X.rooms[id]) return; fading = true; let el = $('roomFade');
    if (!el) { el = document.createElement('div'); el.id = 'roomFade'; el.style.cssText = 'position:fixed;inset:0;background:#10151c;opacity:0;pointer-events:none;transition:opacity .16s;z-index:40'; document.body.appendChild(el); }
    el.style.opacity = 1; const from = G.interior ? G.interior.id || G.interior.kind : null;
    setTimeout(() => { try { if (id) enter(id, { at, from }); else leave(); } catch (e) { console.error(e); if (window.NNSafe) NNSafe.errors.push(String(e)); } fading = false; el.style.opacity = 0; }, 170);
  }
  X.goRoom = goRoom;

  /* ================= movement & camera ================= */
  function move(dt) {
    let ix = 0, iz = 0;
    if (keys.KeyW || keys.ArrowUp) iz -= 1; if (keys.KeyS || keys.ArrowDown) iz += 1; if (keys.KeyA || keys.ArrowLeft) ix -= 1; if (keys.KeyD || keys.ArrowRight) ix += 1;
    if (joy.id !== null) { ix = joy.dx; iz = joy.dy; }
    if (keys.KeyQ) camTurn(-dt * 2, 0); if (keys.KeyR) camTurn(dt * 2, 0); if (keys.KeyI) camTurn(0, -dt * .9); if (keys.KeyK) camTurn(0, dt * .9);   // Q and R turn, I and K tilt (indoors they turn and tilt the room's view)
    const tipKey = keys.ShiftLeft || keys.ShiftRight; runTick(G.tiptoe || tipKey);
    const mag = Math.min(G.tiptoe ? .42 : 1, Math.hypot(ix, iz)) * (tipKey ? .38 : 1);   // near a bug you tiptoe by yourself (finds.js)
    if (mag > .12 && !G.interior && !G.sky && !G.camHome && camDrag.id === null && pinch.id === null && G.t - G.camTouchT > 3 && Math.abs(G.pitch - HIGH) > .002) G.pitch += (HIGH - G.pitch) * (1 - Math.exp(-dt * .8));   // a tilt you forgot about eases back to the usual high angle once you walk on
    const busy = uiOpen() || (G.aim && (G.aim.t > .22 || G.aim.drag)) || (G.fish && G.fish.state !== 'wait');   // walking off while waiting just reels in
    G.running = G.runOn && mag > .12 && !busy; G.runK += ((G.running ? 1 : 0) - G.runK) * Math.min(1, dt * 6); updateDust(dt);
    if (mag > .12 && !busy) {
      if (G.fish) stopFishing(); if (G.sky) skyOff();
      const s = Math.sin(G.yaw), c = Math.cos(G.yaw);
      const wx = ix * c + iz * s, wz = -ix * s + iz * c; const ang = Math.atan2(wx, wz);
      let dr = ang - G.ry; while (dr > Math.PI) dr -= 6.283; while (dr < -Math.PI) dr += 6.283; G.ry += dr * Math.min(1, dt * 12);
      const sp = SPEED * mag * (1 + (RUN.mul - 1) * G.runK) * dt, nx = G.px + wx / Math.max(1, Math.hypot(wx, wz)) * sp * (Math.hypot(ix, iz) > 0 ? 1 / mag * mag : 0), nz = G.pz + wz / Math.max(1, Math.hypot(wx, wz)) * sp;
      if (!areaBlocked(nx, nz, G.py)) { G.px = nx; G.pz = nz; }
      else if (!areaBlocked(nx, G.pz, G.py)) G.px = nx; else if (!areaBlocked(G.px, nz, G.py)) G.pz = nz;
      G.speed = mag;
      if ((G.stepT = (G.stepT || 0) + dt * mag * (G.running ? RUN.step : 1)) > .32) { G.stepT = 0; AU.sfx('step'); if (G.running && !G.interior && ((Wd.paved && Wd.paved(G.px, G.pz)) || (Wd.areaAt && Wd.areaAt(G.px, G.pz) === 'beach'))) dustPuff(G.px - Math.sin(G.ry) * .3, G.py, G.pz - Math.cos(G.ry) * .3); }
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
    { const close = mode === 'talk' || mode === 'catch' || mode === 'look'; for (const p of peerViews.values()) p.g.visible = !p.far && (!close || Math.hypot(p.g.position.x - G.px, p.g.position.z - G.pz) > 9); }   // nobody else's back fills a close-up
    if (G.camHome) camHomeStep(dt); if (G.sky && !skyCan()) skyOff();
    let yaw = G.yaw, pitch = G.pitch, d = (G.interior ? Math.min(G.camD, G.interior.camMax || 14) : G.camD) * (port ? 1.22 : 1), tx = G.px, ty = G.py + 1.1, tz = G.pz, ox = 0, oy = 0;
    if (!G.interior && (!mode || mode === 'fish')) {
      if (G.sky && !mode) { const hf = cam.fov * Math.PI / 360; pitch = clamp(.115 - hf + G.sky.p, -.85, .14); d = port ? 22 : 18; ty = G.py + .9 - Math.sin(pitch) * d; }   // looking up: the lens sits low behind you and leans back, you stay small at the bottom of the picture
      else if (pitch < HIGH && !momOn()) { const low = (HIGH - pitch) / (HIGH - TILT_LO); d *= 1 - .4 * low; ty += 2.1 * low; } }   // tilted low: come closer and look a little over your head, so the horizon and the sky are in the picture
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
    if (!mode && !G.interior) d += G.runK * RUN.cam;   // running: the camera eases back a touch
    let roomCam = null; if (!mode && G.interior && G.interior.cam) { try { roomCam = G.interior.cam(port); } catch (e) { roomCam = null; } }
    if (!mode) G.lookOn = !!roomCam;
    if (roomCam) { const q = roomCam; if (q.yaw != null) yaw = q.yaw; if (q.pitch != null) pitch = q.pitch; if (q.d != null) d = q.d; if (q.tx != null) tx = q.tx; if (q.ty != null) ty = q.ty; if (q.tz != null) tz = q.tz; if (q.ox != null) ox = q.ox; if (q.oy != null) oy = q.oy;
      /* the player's own look rides on the room's shot: zoomed out the aim drifts to the middle of the room, zoomed in to you; tilting up also lifts the aim, so high things come into the picture */
      const K = G.lk, L = G.interior.look || LOOK0, b = G.interior.bounds;
      if (K.z > 1 && b) { const kz = Math.min(1, (K.z - 1) / Math.max(.01, L.zoomOut - 1) * 1.6) * (L.mid != null ? L.mid : .85); tx = lerp(tx, (b.x0 + b.x1) / 2, kz); if (L.midZ !== false) tz = lerp(tz, (b.z0 + b.z1) / 2, kz * .6); }
      else if (K.z < 1) { const kz = Math.min(1, (1 - K.z) / Math.max(.01, 1 - L.zoomIn)); tx = lerp(tx, G.px, kz); tz = lerp(tz, G.pz, kz * .7); ty = lerp(ty, Math.min(ty, 1.7), kz * .8); }
      d *= K.z; yaw += K.y; if (K.p < 0) ty -= K.p * d * .5; pitch = clamp(pitch + K.p, -.75, 1.45); if (q.yaw != null) G.yaw = yaw; }
    if (!mode && G.interior && !roomCam) {   // indoors the picture stays on the room: standing at the door no longer leaves the lower part of an upright screen black
      const b = G.interior.bounds, L = Math.cos(pitch) * d - (ty + Math.sin(pitch) * d) / Math.tan(Math.min(1.5, pitch + cam.fov * Math.PI / 360)), lim = Math.max(b.z1 + (port ? 4.5 : 2.5) - L, b.z0 + (b.z1 - b.z0) * .35);
      if (tz > lim) tz = lerp(tz, lim, Math.max(0, Math.cos(yaw))); }
    /* a gentle lean toward a bug you are creeping up on: never while running (it lets go at once), not until you have walked or stood for over a second
       and roughly face the bug, not for a few seconds after you moved the camera yourself, and not at all with Settings > Camera > Lean in near bugs off */
    { const run = G.running || G.runOn; G.calmT = run ? 0 : Math.min(9, G.calmT + dt); let want = 0;
      if (bugLean && !mode && !run && !G.interior && !G.sky && G.bugK > .01 && G.bugAt && G.calmT > 1.1 && G.t - G.camTouchT > 4 && Math.abs(angTo(G.ry, Math.atan2(G.bugAt.x - G.px, G.bugAt.z - G.pz))) < 1.05) want = G.bugK;
      G.leanK += (want - G.leanK) * Math.min(1, dt * (run ? 9 : want > G.leanK ? 1.1 : 3)); if (G.leanK < .004) G.leanK = 0;
      if (G.leanK && !mode && G.bugAt && !G.interior) { const k = G.leanK; tx = lerp(tx, lerp(G.px, G.bugAt.x, .3), k); tz = lerp(tz, lerp(G.pz, G.bugAt.z, .3), k); d = lerp(d, Math.min(d, Math.max(d * .8, port ? 19 : 15)), k); pitch = lerp(pitch, Math.min(pitch, .68), k * .6); } }
    if (mode && mode !== 'deco') { yaw += G.adjY; pitch = clamp(pitch + G.adjP, .05, 1.2); }
    if (G.skyT > 0) G.skyT -= dt;
    const k = G.snapCam ? 1 : 1 - Math.exp(-dt * (mode ? 3.6 : G.skyT > 0 ? 2.4 : 7));
    C.yaw += angTo(C.yaw, yaw) * (mode || lastCine !== mode ? k : Math.max(k, G.snapCam ? 1 : 1 - Math.exp(-dt * 9)));
    C.pitch += (pitch - C.pitch) * k; C.d += (d - C.d) * k; C.tx += (tx - C.tx) * k; C.ty += (ty - C.ty) * k; C.tz += (tz - C.tz) * k; C.ox += (ox - C.ox) * k; C.oy += (oy - C.oy) * k; G.snapCam = false;
    const cx = C.tx + Math.sin(C.yaw) * Math.cos(C.pitch) * C.d, cz = C.tz + Math.cos(C.yaw) * Math.cos(C.pitch) * C.d; let cy = C.ty + Math.sin(C.pitch) * C.d;
    if (G.area === 'island') cy = Math.max(cy, Wd.H(cx, cz) + .7, (Wd.waterAt(cx, cz) || { y: -9 }).y + .6); else cy = Math.max(cy, .6);
    cam.position.set(cx, cy, cz); cam.lookAt(C.tx, C.ty, C.tz);
    { const close = mode === 'talk' || mode === 'catch' || mode === 'look', ax = G.px - cx, az = G.pz - cz, al = ax * ax + az * az || 1;   // an islander standing between the lens and you steps out of a close-up
      for (const n of npcs) { if (n.scene !== G.scene) continue; let hide = false; if (close && !(G.ui && G.ui.npc === n)) { const p = n.g.position, t = clamp(((p.x - cx) * ax + (p.z - cz) * az) / al, 0, .9); hide = Math.hypot(cx + ax * t - p.x, cz + az * t - p.z) < 1.8; }
        if (hide) { if (n.g.visible) { n.g.visible = false; n.hidCam = true; } } else if (n.hidCam) { n.hidCam = false; n.g.visible = !n.far; } } }
    if (Math.abs(C.ox) > .002 || Math.abs(C.oy) > .002) cam.setViewOffset(innerWidth, innerHeight, C.ox * innerWidth, C.oy * innerHeight, innerWidth, innerHeight); else if (cam.view && cam.view.enabled) cam.clearViewOffset();
    cam.updateMatrixWorld(); if (mode === 'talk') Wd.FADE.uP.value.set(C.tx, G.py + 1.3, C.tz); else Wd.FADE.uP.value.set(G.px, G.py + 1.3, G.pz); Wd.FADE.uP.value.applyMatrix4(cam.matrixWorldInverse); Wd.FADE.uR.value = mode === 'talk' ? 3.2 : mode === 'catch' || mode === 'look' ? 2.4 : G.sky ? 4.5 : 1.8;
  }

  /* ================= fish availability & shadows ================= */
  function available(water, c, rod) {
    return FISH.filter(f => f.id !== BIG_ID && f.water === water && f.seasons.includes(c.season) && (f.parts === 'any' || f.parts.includes(c.part)) && (!f.weather || f.weather.includes(c.weather)) && f.rod <= rod && (!f.need || X.need[f.need]));
  }
  const isOut = f => f.id !== BIG_ID && f.seasons.includes(G.clock.season) && (f.parts === 'any' || f.parts.includes(G.clock.part)) && (!f.weather || f.weather.includes(G.clock.weather)) && f.rod <= save.rod && (!f.need || X.need[f.need]);
  function buddyNear() { for (const p of peerViews.values()) if (p.area === G.area && Math.hypot(p.g.position.x - G.px, p.g.position.z - G.pz) < 14) return true; return false; }
  /* Home stretches: a long water (the river, the sea, the clifftop river) runs through different parts of the island, and some
     of its fish belong to one stretch. The table is NN_FISHINFO.homes / .stretches (fishdata.js); positions come from the world's
     named places only. At home a local fish is more likely (HOME_UP: x1.5 common, x2.5 uncommon, x5 rarer), elsewhere rare (x.15), and an "only" fish is never met elsewhere.
     A fish an islander is asking you for is never made rare. Seeded shared picks and `available` / `isOut` do not look at any of this. */
  const HOMES = INFO.homes || {}, STRETCH = INFO.stretches || {}; let stretchPts = null;
  function stretchAt(x, z, water) {
    const def = STRETCH[water]; if (!def) return null;
    if (!stretchPts) { stretchPts = {}; for (const w in STRETCH) { const l = stretchPts[w] = []; for (const k in STRETCH[w]) for (const nm of STRETCH[w][k].at || []) { const q = nm.startsWith('water:') ? (Wd.WATERS && Wd.WATERS[nm.slice(6)] || {}).label : Wd.place ? Wd.place(nm) : Wd.SPOTS[nm]; if (q && isFinite(q.x)) l.push([k, q.x, q.z]); } } }
    let tiered = null; for (const k in def) if (def[k].tier) { tiered = tiered || {}; tiered[def[k].tier] = k; }
    if (tiered) { const w = Wd.waterAt(x, z), y = w && w.type === water ? w.y : Wd.walkH(x, z); return (y > ((Wd.UP || 4) + (Wd.TOP || 7)) / 2 ? tiered.top : tiered.up) || null; }   // told apart by height: above the upper falls, or below them
    let best = null, bd = 1e9; for (const q of stretchPts[water]) { const d = (q[1] - x) * (q[1] - x) + (q[2] - z) * (q[2] - z); if (d < bd) { bd = d; best = q[0]; } } return best;
  }
  const homeOf = f => { const h = HOMES[f.id]; return h && STRETCH[f.water] && STRETCH[f.water][h.replace('!', '')] ? h : null; };
  const HOME_UP = [1.5, 2.5, 5, 5, 5];   /* the boost at home by rarity: gentle for everyday fish so a stretch stays varied, strong for the rarer locals */
  function homeMul(f, st) { const h = homeOf(f); if (!h || !st) return 1; if (h.replace('!', '') === st) return HOME_UP[f.rarity - 1] || 5;
    for (const k in save.requests) { const r = save.requests[k]; if (r && r.f === f.id && !r.done) return 1; }
    return h.endsWith('!') ? 0 : .15; }
  /* a fish's home in plain words ("River · the marsh reach"), for fish the player has caught; null if it swims everywhere (or is still unknown, unless `any`) */
  function fishHome(id, any) { const f = BYID[id], h = f && homeOf(f); if (!h || (!any && !save.journal[id])) return null; return `${INFO.waters[f.water]} · ${STRETCH[f.water][h.replace('!', '')].name}`; }
  /* A quiet "Wiki" button for anything that has a page (X.wikiBtn(kind, key), the same arguments as NNWiki.idFor). It is '' until
     the welcome has ended, when the wiki is missing, or when there is no such page. One listener opens whichever is tapped. */
  function wikiBtn(kind, key, cls) { let id = null; try { if (welcomed() && window.NNWiki && NNWiki.idFor) id = NNWiki.idFor(kind, key); } catch (e) {} return id ? `<button type="button" class="wikib${cls ? ' ' + cls : ''}" data-wikigo="${esc(id)}" aria-label="Look this up in the wiki">📖 Wiki</button>` : ''; }
  document.addEventListener('click', e => {
    const b = e.target && e.target.closest ? e.target.closest('[data-wikigo]') : null;
    if (b) { e.stopPropagation(); e.preventDefault(); try { AU.sfx('ui'); if (window.NNWiki) NNWiki.open(b.dataset.wikigo); } catch (_) {} return; }
    /* a find's journal page is drawn by finds.js: once it is up, give it the same button */
    if (e.target && e.target.closest && e.target.closest('#pBody')) setTimeout(() => { try { const d = document.querySelector('#pBody .detail .info'), c = d && d.parentNode.querySelector('canvas[data-find]'); if (!d || !c || d.querySelector('[data-wikigo]') || !save.finds[c.dataset.find]) return; const h = wikiBtn('find', c.dataset.find); if (h) d.insertAdjacentHTML('beforeend', h); } catch (_) {} }, 0);
  }, true);
  /* one soft sentence for places where a local fish is pointed at (tourney, wanted list): "It keeps to the marsh reach (River)." or '' */
  function homeLine(id, named) { const f = BYID[id], h = f && homeOf(f), t = h && fishHome(id, true); if (!t) return ''; const [wn, sn] = t.split(' · '), who = named ? `The ${f.name}` : 'It'; return h.endsWith('!') ? `${who} is only ever met at ${sn} (${wn}).` : `${who} keeps to ${sn} (${wn}).`; }
  function rollFish(water, x, z, o) { return rollFishAt(water, stretchAt(x == null ? G.px : x, z == null ? G.pz : z, water), G.clock, save.rod, o); }
  /* a big fin: a large shark, hammerhead or billfish, or any giant that shows a fin in its shadow, in the salt waters (never the Big One; the small Squall Dogfish is left as it is, and so are the two that keep to weather of their own and never see rain: Old Anvilhead in fog, the Starback Sea Giant under clear night skies) */
  const FINS = {}; for (const f of FISH) if (f.id !== BIG_ID && ODDS.fin.waters.includes(f.water) && (!f.weather || f.weather.includes('rain') || f.weather.includes('storm')) && f.shadow >= ODDS.fin.shadow && (ODDS.fin.bodies.includes(f.art.body) || f.shadow === 6)) FINS[f.id] = 1;
  const isFin = f => !!(f && FINS[f.id]);
  const WX_LUCK = { rain: 'rain', storm: 'the storm', fog: 'fog', snow: 'snow' }, bend = (pts, cap) => pts > 0 ? 1 + (cap - 1) * (1 - Math.exp(-pts / (cap - 1))) : 1;
  /* The luck of one roll: bonus points toward the rare-and-better shares (B.r) and the uncommon share (B.u), a multiplier on
     the legendary share (B.leg) and the names of what is helping (B.why). `plain` leaves out everything the player brings
     (bait, a buddy, add-ons), for measuring. Add-ons: X.addMod('tier', (B, ctx) => { B.add('Clover Pin', .2); }) with
     ctx = { water, stretch, clock, rod, list (the fish that are out) }. */
  function luckOf(water, st, c, rod, list, plain) {
    const B = { r: 0, u: 0, leg: 1, why: [], add(name, r, u) { r = +r || 0; u = u == null ? r * ODDS.unc : +u || 0; if (r <= 0 && u <= 0) return; B.r += Math.max(0, r); B.u += Math.max(0, u); if (name && !B.why.includes(name)) B.why.push(name); } };
    const wx = ODDS.weather[c.weather]; if (wx) B.add(WX_LUCK[c.weather], wx);
    if (!plain) {
      if (G.baitT > 0) B.add('bait', ODDS.bait); if (buddyNear()) B.add('a fishing buddy', ODDS.buddy);
      if (G.ev.legend && list.some(f => f.id === G.ev.legend)) { B.leg *= ODDS.legend; B.why.push('the legend of the week'); }
      try { X.mod('tier', B, { water, stretch: st, clock: c, rod, list }); } catch (e) {}
    }
    B.mr = bend(B.r, ODDS.cap); B.mu = bend(B.u, ODDS.capU); B.leg = clamp(B.leg, 1, ODDS.legendMax); return B;
  }
  /* the tier shares of one roll, in per cent: the rod's row, lifted by luck, leaning to the big fins in the wet (fin[t] = a fin is out in tier t) */
  function tierShares(rod, B, fin, wx) {
    const row = ODDS.tier[clamp(rod | 0, 0, ODDS.tier.length - 1)], sh = row.slice(), lean = ODDS.fin.lean[wx] || 1;
    sh[1] *= B.mu; for (let t = 2; t < 4; t++) sh[t] *= B.mr; sh[4] *= B.mr * Math.min(ODDS.fin.legTop, B.leg * (fin && fin[4] ? ODDS.fin.leanLeg[wx] || 1 : 1));
    if (fin) for (let t = 1; t < 4; t++) if (fin[t]) sh[t] *= lean;
    let up = sh[1] + sh[2] + sh[3] + sh[4]; if (up > 92) { for (let t = 1; t < 5; t++) sh[t] *= 92 / up; up = 92; } sh[0] = 100 - up; return sh;
  }
  /* The odds of one roll, exactly: { list, w (each kind's weight within its tier), tot (weight out per tier), sh (the tier
     shares rolled, per cent), P (the chance of each tier once bumps, the dry-spell guards and empty tiers are settled, 0..1),
     luck, p(i) (the chance of list[i]) }, or null when nothing is out. rollFishAt draws from exactly this.
     o: plain (measuring: no bait, buddy, add-on luck or dry-spell guard), up (tiers to bump: a sign's "rarer fish"), dry ({ n, m } to use instead of the save's). */
  function rollOdds(water, st, c, rod, o) {
    o = o || {}; const list = available(water, c, rod); if (!list.length) return null;
    const wet = ODDS.fin.w[c.weather] || 0, tot = [0, 0, 0, 0, 0], full = [0, 0, 0, 0, 0], fin = [0, 0, 0, 0, 0];
    const w = list.map(f => { const t = clamp(f.rarity, 1, 5) - 1, isF = isFin(f), big = wet && isF; let x = 1; if (G.ev.legend === f.id) x *= ODDS.legendW; x *= homeMul(f, st); if (big) x *= wet; x = Math.max(0, X.mod('weight', x, { f, water, stretch: st })); full[t] += x; if (isF && !wet) x *= ODDS.fin.dry; tot[t] += x; if (big && x > 0) fin[t] = 1; return x; });
    if (tot[0] + tot[1] + tot[2] + tot[3] + tot[4] <= 0) return null;
    const B = luckOf(water, st, c, rod, list.filter((f, i) => w[i] > 0), o.plain), sh = tierShares(rod, B, fin, c.weather);
    const top = ODDS.bumpTop - 1, d = o.dry || (o.plain ? null : save.dry); let up0 = o.up | 0, least = 0;
    if (d) { if (d.n >= ODDS.dry) up0++; if (d.m >= ODDS.long) least = 2; }
    const P = [0, 0, 0, 0, 0];
    for (let t0 = 0; t0 < 5; t0++) { if (sh[t0] <= 0) continue; let t = t0;
      for (let up = up0; up > 0 && t < top; up--) { let k = t + 1; while (k <= top && tot[k] <= 0) k++; if (k > top) break; t = k; }          // one tier up, or the next one up that has anything out
      if (t < least) { let k = least; while (k <= top && tot[k] <= 0) k++; if (k <= top) t = k; }
      if (tot[t] <= 0) { let k = t - 1; while (k >= 0 && tot[k] <= 0) k--; if (k < 0) { k = t + 1; while (k < 5 && tot[k] <= 0) k++; } t = k; }   // nothing of that tier is out: the next lower tier that has something (upward only when nothing lower is out at all)
      P[t] += sh[t0] / 100; }
    for (let t = 4; t > 0; t--) if (full[t] > tot[t] && P[t] > 0) { let k = t - 1; while (k >= 0 && tot[k] <= 0) k--; if (k < 0) continue; const gone = P[t] * (1 - tot[t] / full[t]); P[t] -= gone; P[k] += gone; }   // dry weather: the big fins are mostly out deep, and what they leave goes to the tier below
    return { list, w, tot, sh, P, luck: B, p: i => { const t = clamp(list[i].rarity, 1, 5) - 1; return tot[t] > 0 ? P[t] * w[i] / tot[t] : 0; } };
  }
  function rollFishAt(water, st, c, rod, o) {
    const T = rollOdds(water, st, c, rod, o); if (!T) return null;
    let t = 0; { let r = Math.random(); for (; t < 4; t++) { r -= T.P[t]; if (r < 0) break; } } while (t > 0 && T.tot[t] <= 0) t--; if (T.tot[t] <= 0) { t = 0; while (t < 4 && T.tot[t] <= 0) t++; }
    let r = Math.random() * T.tot[t], pick = null; for (let i = 0; i < T.list.length; i++) { if (T.w[i] <= 0 || clamp(T.list[i].rarity, 1, 5) - 1 !== t) continue; pick = T.list[i]; r -= T.w[i]; if (r <= 0) break; }
    return pick;
  }
  /* What is helping the player's luck here and now, for the tackle box's one line: { why: [names], mr (rare-and-better multiplier), mu, fins (big fins are close) }. */
  function luckNow(water) {
    try { if (!water) { water = 'sea'; let bd = 1e9; for (const r of [3, 7, 11, 16]) for (let i = 0; i < 8; i++) { const q = Wd.waterAt(G.px + Math.cos(i * .7854) * r, G.pz + Math.sin(i * .7854) * r); if (q && q.type !== 'fall' && r < bd) { bd = r; water = q.type; } } }
      const c = G.clock || clock(), list = available(water, c, save.rod), B = luckOf(water, stretchAt(G.px, G.pz, water), c, save.rod, list, false);
      return { water, why: B.why, mr: B.mr, mu: B.mu, leg: B.leg, fins: !!ODDS.fin.w[c.weather] && list.some(isFin) }; } catch (e) { return { water, why: [], mr: 1, mu: 1, leg: 1, fins: false }; }
  }
  /* a hook counts toward the dry-spell guards (real fish only; the Big One and sunken things do not) */
  function dryHook(s) { const f = s && s.f; if (!f || s.onLand || f.id === BIG_ID) return; const d = save.dry && typeof save.dry === 'object' ? save.dry : (save.dry = { n: 0, m: 0 }); d.n = f.rarity >= 2 ? 0 : Math.min(999, (d.n | 0) + 1); d.m = f.rarity >= 3 ? 0 : Math.min(999, (d.m | 0) + 1); }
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
    const s = { m, t, mat, q, sc, fin, glint, gold, x, z, water: w.type, wy: w.y, f, dir: Math.random() * 6.28, face: 0, sp: .35 + Math.random() * .5, state: 'swim', t0: Math.random() * 9, tm: 0, a: 0, rise: 3 + Math.random() * 12, life: f && f.rarity >= 3 ? 420 + Math.random() * 240 : 110 + Math.random() * 90 };   /* a fish you can see waits for you: a rare one for many minutes, so a long way round never finds the water empty */
    s.face = s.dir; s.ox = x; s.oz = z; return s;   // (ox, oz): where it turned up; it keeps to that patch of water, so with few fish about each stays within reach
  }
  function removeShadow(s) { island.remove(s.m); s.mat.dispose(); if (s.fin) island.remove(s.fin); if (s.glint) { island.remove(s.glint); s.glint.material.dispose(); } G.shadows = G.shadows.filter(o => o !== s); }
  /* little rings where a fish touches the surface, so you can spot good water from the bank */
  const rings = [], ringGeo = new THREE.RingGeometry(.8, 1, 28); ringGeo.rotateX(-Math.PI / 2);
  function surfaceRing(x, y, z, size) { const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .8, depthWrite: false })); m.position.set(x, y + .04, z); m.renderOrder = 3; island.add(m); rings.push({ m, t: 0, size }); }
  let spawnT = 0, scareSnd = 0;
  /* a fish bolts from a runner: a quick dart away, a ring on the water and a soft plop. Ordinary fish are gone; special ones
     (a sign's fish, the one that got away, a tagged fish, anything with `comeBack`) hide and return to their spot after a pause. */
  function scareFish(s) {
    const back = !!(s.sign || s.grudge || s.tag || s.cm || s.hard || s.onLand || s.comeBack || (s.f && s.f.rarity >= 3));   /* a rare fish startled by a runner hides and comes back; it is not lost */
    s.hx = s.x; s.hz = s.z; s.state = back ? 'hide' : 'flee'; s.dart = 1; s.tm = 0; s.dir = Math.atan2(s.z - G.pz, s.x - G.px);
    surfaceRing(s.x, s.wy, s.z, 1.5); if (G.t - scareSnd > .5) { scareSnd = G.t; AU.sfx('plop'); }
    G.fishCred = 0; G.fishQuiet = G.t + RUN.quiet; X.emit('scared', s);
    once('scared', 'You ran and the fish scattered. Walk near the water.');
  }
  function updateShadows(dt) {
    for (let i = rings.length - 1; i >= 0; i--) { const o = rings[i]; o.t += dt; const u = o.t / 1.4; o.m.scale.setScalar(.15 + u * o.size); o.m.material.opacity = .8 * (1 - u); if (u >= 1) { island.remove(o.m); o.m.material.dispose(); rings.splice(i, 1); } }
    if (G.area !== 'island') return;
    // fish arrive a little way off, never right on top of your bobber
    // New fish only turn up as you walk (owner: "make movement necessary for spawn as well like most other games").
    // Every CALM.walk steps of walking earns one new fish, up to CALM.saved saved up; arriving somewhere (start, boat, leaving a
    // building) fills it. Running earns nothing. Standing still, the water does not refill: walk along the bank, or scatter bait.
    { const mv = G.area === 'island' && G.fishFrom ? Math.hypot(G.px - G.fishFrom.x, G.pz - G.fishFrom.z) : 99; G.fishFrom = G.area === 'island' ? { x: G.px, z: G.pz } : null;
      if (G.area === 'island') G.fishCred = mv > 6 ? CALM.saved : G.running ? G.fishCred || 0 : Math.min(CALM.saved, (G.fishCred || 0) + mv / CALM.walk); }
    spentStep(dt, G.px, G.pz);
    spawnT -= dt;
    if (spawnT <= 0) {
      spawnT = .45; const calm = G.shadows.filter(s => s.state === 'swim'), bait = G.baitT > 0, newbie = save.stats.caught < 3;
      // a pond keeps its own small stock (one fish; two with bait, or for a brand-new angler), so a busy river next door can't leave it empty
      const stock = bait || newbie ? 2 : CALM.pond;
      const PD = Wd.POND, atPond = Math.hypot(G.px - PD.x, G.pz - PD.z) < PD.r + 7.5 && calm.filter(s => s.water === 'pond').length < stock;
      const CP = Wd.CAVE && Wd.CAVE.pool, atCave = !atPond && CP && Math.hypot(G.px - CP.x, G.pz - CP.z) < 12 && calm.filter(s => Math.hypot(s.x - CP.x, s.z - CP.z) < CP.r).length < stock;   // the grotto pool keeps its own, like the pond
      const own = atPond ? { x: PD.x, z: PD.z, r: PD.r - 1 } : atCave ? { x: CP.x, z: CP.z, r: CP.r * .8 } : null;
      // Calm water (owner: "plentiful, not cluttered"): about CALM.near fish near you (CALM.bait with bait), a new one every few
      // seconds of walking at most, never two close together, and none where you have just run (G.fishQuiet).
      const cap = X.mod('cap', bait ? CALM.bait : newbie ? 3 : CALM.near), free = bait || X.mod('free', false) || (newbie && !!own);   // 'free' = fish come without walking (bait, a lantern, a fish run)
      const hush = G.running || (G.t < (G.fishQuiet || 0) && !bait);
      if (!hush && (calm.length < cap || own) && G.t >= (G.fishAt || 0) && (free || G.fishCred >= 1)) { const a = Math.random() * 6.28, d = own ? Math.random() * own.r : CALM.ring[0] + Math.random() * (CALM.ring[1] - CALM.ring[0]), x = (own ? own.x : G.px) + Math.cos(a) * d, z = (own ? own.z : G.pz) + Math.sin(a) * d, w = Wd.waterAt(x, z);
        const roomy = calm.every(s => Math.hypot(s.x - x, s.z - z) > (own ? 3.2 : CALM.apart)) && (!G.fish || Math.hypot(G.fish.tg.x - x, G.fish.tg.z - z) > 5);
        const few = w && (w.type === 'pond' || w.type === 'river' || w.type === 'cliff') && calm.filter(s => s.water === w.type).length >= X.mod('few', w.type === 'pond' ? stock : 2, w.type);
        if (w && w.type !== 'fall' && w.depth > .45 && roomy && !few && !Wd.deckAt(x, z) && (free || !spentNear(x, z))) { const f = rollFish(w.type, x, z); if (f) { const ns = makeShadow(x, z, w, f); G.shadows.push(ns); X.emit('spawn', ns); if (!free) G.fishCred -= 1; G.fishAt = G.t + (free || !calm.length ? 1 + Math.random() * 1.5 : CALM.gap[0] + Math.random() * (CALM.gap[1] - CALM.gap[0])); } } }
    }
    for (const s of [...G.shadows]) {
      { const dP = Math.hypot(s.x - G.px, s.z - G.pz), rare = s.f && s.f.rarity >= 3; if (!(rare && dP < 14)) s.life -= dt;   /* a rare fish does not time out while you are nearly there */
        if (dP > (rare ? 95 : 48) && s.state === 'swim') { removeShadow(s); continue; } }
      let quick = 1;
      if (s.state === 'swim' && G.running && s.f.id !== BIG_ID && !s.noScare) { const d = Math.hypot(s.x - G.px, s.z - G.pz); if (d < RUN.scareR) { const k = 1 - d / RUN.scareR; if (Math.random() < dt * (RUN.scare[0] + RUN.scare[1] * k * k)) scareFish(s); } }   // the nearer you run, the surer it bolts
      if (s.state === 'hide') {   // a special fish that bolted: it darts off, stays out of sight, then comes back to its spot
        s.life += dt; s.tm += dt;
        if (s.tm < 1.1) { quick = 3; const nx = s.x + Math.cos(s.dir) * 6 * dt, nz = s.z + Math.sin(s.dir) * 6 * dt, w = Wd.waterAt(nx, nz); if (w && w.type === s.water) { s.x = nx; s.z = nz; } }
        else if (s.tm > RUN.back && !(G.running && Math.hypot(s.hx - G.px, s.hz - G.pz) < RUN.scareR + 3)) { s.x = s.hx; s.z = s.hz; s.state = 'swim'; s.dart = 0; s.dir = Math.random() * 6.28; surfaceRing(s.x, s.wy, s.z, 1.2); }
      } else
      if (s.state === 'swim' && s.sw) s.sw(s, dt);   /* a shared shadow (world2p.js, only with the shared world switched on): every screen plays out the same wander, so it is moved from there */
      else if (s.state === 'swim') {
        s.dir += (Math.random() - .5) * dt * 2.4; if (s.f.id !== BIG_ID && !s.noHome && Math.hypot(s.x - s.ox, s.z - s.oz) > CALM.roam) s.dir += angTo(s.dir, Math.atan2(s.oz - s.z, s.ox - s.x)) * Math.min(1, dt * 1.6);
        const nx = s.x + Math.cos(s.dir) * s.sp * dt, nz = s.z + Math.sin(s.dir) * s.sp * dt, look = Wd.waterAt(s.x + Math.cos(s.dir) * 1.1, s.z + Math.sin(s.dir) * 1.1), w = Wd.waterAt(nx, nz);
        if (look && look.type === s.water && look.depth > .4 && w) { s.x = nx; s.z = nz; s.wy = w.y; } else s.dir += dt * 3.2;
        if ((s.rise -= dt) < 0) { s.rise = 7 + Math.random() * 14; surfaceRing(s.x, s.wy, s.z, .8 + SIZE[s.f.shadow - 1] * .5); }
      } else if (s.state === 'flee') { quick = 3; const v = s.dart ? 6 : 3.4, nx = s.x + Math.cos(s.dir) * v * dt, nz = s.z + Math.sin(s.dir) * v * dt; if (Wd.waterAt(nx, nz)) { s.x = nx; s.z = nz; } s.tm += dt; if (s.tm > 1.1) { removeShadow(s); continue; } }
      else quick = 1.6;
      const gone = s.state === 'flee' || s.state === 'hide' || (s.state === 'swim' && s.life < 1.5); s.a += ((gone ? 0 : 1) - s.a) * Math.min(1, dt * (s.dart ? 3.2 : 1.8)); if (s.state === 'swim' && s.life < 0) { removeShadow(s); continue; }
      s.face += angTo(s.face, s.dir) * Math.min(1, dt * 5); s.mat.opacity = s.a * .62;
      s.m.position.set(s.x, s.wy + .05, s.z); { const q = s.q, slow = q.mv === 'glide' ? .45 : q.mv === 'eel' ? .7 : 1, ph = G.t * 5 * quick * slow + s.t0;
        s.m.rotation.y = -s.face + Math.sin(ph) * q.wob; s.t.rotation.y = Math.sin(ph + 1) * q.tw;
        if (q.mv === 'pulse') { const k = Math.sin(G.t * 2.4 + s.t0); s.m.scale.set(s.sc * (1 - k * .12), s.sc, s.sc * (1 + k * .12)); } }
      if (s.fin) { s.fin.position.set(s.x, s.wy + .22 * s.a - .1, s.z); s.fin.rotation.y = -s.face; }
      if (s.glint) { s.glint.position.set(s.x, s.wy + .15, s.z); const tw = Math.max(0, Math.sin(G.t * (s.gold ? 4 : 1.7) + s.t0)); s.glint.scale.setScalar(.5 + tw * 1.2); s.glint.material.opacity = s.a * tw * .9; }
    }
  }

  /* ================= fishing ================= */
  /* FIGHT-MODEL-START */
  /* ================= the tease: how a fish behaves at the float before it takes the hook =================
     Rolled once per cast, when the fish reaches the float (nibblePlan), so nobody can count their way to the bite. One column
     (or row) per rarity: common, uncommon, rare, very rare, legendary. The hook window, the fight and all after are untouched.
     The first three fish ever and the Big One keep a plain one-to-three-nibble pattern. Add-ons: the 'nibble' modifier gets
     the plan ({ seq: [{ t: seconds before it, k: 'nib' | 'fake' }], last: seconds before the bite, quit }) and may change it;
     F.nibMax caps the nibbles of one cast (the fly rod uses it); a state handed over with no plan falls back to F.nibbles. */
  const NIBBLE = {
    n: [[24, 30, 24, 13, 6, 3], [20, 28, 26, 15, 8, 3], [15, 25, 27, 18, 10, 5], [11, 21, 27, 21, 13, 7], [8, 18, 26, 23, 16, 9]],   // how likely 0, 1, 2, 3, 4, 5 nibbles are before the bite
    kind: .5,                                 // how far a kind leans from its rarity's spread: each fish is a little bold (strikes sooner) or cautious (teases longer), always the same way
    first: [.35, 1.3],                        // seconds from reaching the float to the first nibble
    straight: [.12, .55],                     // ... or to the bite, when it takes the hook without a nibble
    gaps: [[35, .35, .7], [45, .7, 1.6], [20, 1.8, 3.4]],   // between nibbles, and before the bite: [weight, from, to] seconds: quick, ordinary, a long pause
    fake: [.035, .04, .05, .06, .07],         // chance that a nibble is a stronger "false bite" (at most one a cast): a deeper dip and a ring, but no splash and the button still says Wait
    quit: [.035, .04, .05, .06, .07],         // chance that a fish which has nibbled loses interest and swims off instead of biting
    longest: 9                                // the whole tease never lasts longer than this many seconds (longer ones are squeezed to fit)
  };
  const nibRnd = (a, b) => a + Math.random() * (b - a), nibPick = w => { let t = 0; for (const x of w) t += x; let r = Math.random() * t; for (let i = 0; i < w.length; i++) if ((r -= w[i]) < 0) return i; return w.length - 1; };
  const nibLean = f => { let h = 7; for (let i = 0; i < f.id.length; i++) h = Math.imul(h, 31) + f.id.charCodeAt(i) | 0; return (hash32(h) - .5) * 2 * NIBBLE.kind; };   // -kind (cautious) .. +kind (bold), fixed per species
  const nibGap = () => { const g = NIBBLE.gaps[nibPick(NIBBLE.gaps.map(x => x[0]))]; return nibRnd(g[1], g[2]); };
  function nibblePlan(sh, cap) {
    const f = sh.f, plain = save.stats.caught < 3 || f.id === BIG_ID, P = { seq: [], last: 0, quit: false, i: 0 };
    if (plain) { const n = save.stats.caught < 3 ? 1 + Math.floor(Math.random() * 2) : 1 + Math.floor(Math.random() * 3); for (let i = 0; i < n; i++) P.seq.push({ t: i ? nibRnd(.7, 1.8) : nibRnd(.5, 1.3), k: 'nib' }); P.last = nibRnd(.7, 1.8); return P; }
    const r = clamp((f.rarity || 1) - 1, 0, 4), lean = nibLean(f), w = NIBBLE.n[r].map((x, k) => x * Math.exp(-lean * (k - 1.6) * .6)); let n = nibPick(w); if (cap != null) n = Math.min(n, cap);
    let faked = false; for (let i = 0; i < n; i++) { const fk = !faked && Math.random() < NIBBLE.fake[r]; if (fk) faked = true; P.seq.push({ t: i ? nibGap() : nibRnd(NIBBLE.first[0], NIBBLE.first[1]), k: fk ? 'fake' : 'nib' }); }
    P.last = n ? nibGap() : nibRnd(NIBBLE.straight[0], NIBBLE.straight[1]); P.quit = n > 0 && Math.random() < NIBBLE.quit[r];
    { let tot = P.last; for (const e of P.seq) tot += e.t; if (tot > NIBBLE.longest) { const k = NIBBLE.longest / tot; P.last *= k; for (const e of P.seq) e.t *= k; } }
    return P;
  }
  function nibbleStart(F, sh) { let P = nibblePlan(sh, F.nibMax); try { P = X.mod('nibble', P, sh) || P; } catch (e) {} P.i = 0; F.plan = P; F.nibbles = P.seq.length; F.next = P.seq.length ? P.seq[0].t : P.last; }
  /* ================= the fight: every number that decides how often a hooked fish is lost =================
     One column per rarity: common, uncommon, rare, very rare, legendary. Tuned with the bot at the end of this block
     (NN_DEBUG.reelBot) so that an ordinary player loses about 1 everyday fish in 5 or 6, a quarter of the rare ones and a
     third of the legendaries, a careless one under half of any, and a quick-handed one far fewer. A rarer fish is a BIGGER
     fight, not a crueller one: its runs are announced for longer (`tell`), the line has more give above the green (`red`),
     there is more line to lose before it is gone (`away`), and what mostly loses it is the fish running off with the line
     over several runs (`take`), which letting go early in the warning cuts short (`quick`, `cut`). A common fish is still
     lost the old way, by a snapped line. To make every fight harder or easier, scale `surgeP` (commons) or `take` (rare and up).
     The first three fish ever and the Big One do not use this table. */
  const FIGHT = {
    tough:  [1.00, 1.06, 1.12, 1.18, 1.24],   // how fast the line tightens while you reel (the 'tension' modifier multiplies it)
    tell:   [.40, .42, .50, .58, .64],        // seconds of warning before a run: the fish turns, the line sings, the meter's edge pulses (longer for a rarer fish)
    tellVar: 1.6,                             // a warning lasts between 20% and 180% of that: most runs can be read, a few come almost unannounced
    surgeP: [.46, .48, .50, .50, .50],        // chance that a pull is a run and not an ordinary tug
    surge:  [3.6, 3.3, 2.8, 2.6, 2.4],        // how fast a run tightens a line you are still holding (tension a second; the bar is 1 long)
    red:    [1, .95, .55, .45, .42],          // how much of that (and of all tightening) still applies above the green: a heavy fish bends the rod, so the red has more give
    again:  [0, .08, .20, .22, .24],          // chance a run is followed at once by another, with a shorter warning
    take:   [.34, .37, .84, .84, .75],        // line a fish wins back each second of a run you let it have
    quick: .32, cut: [.6, .6, .5, .45, .4],   // let go within `quick` seconds of the warning starting (and stay off) and the run is cut short: it takes only this share of that line
    len:    [1, 1.25, 1.35, 1.42, 1.4],       // how much line there is to win: rarer fish are longer fights (their runs add the rest: a legendary takes about 42 s)
    lo:     [.16, .18, .20, .22, .24],        // bottom of the green zone: below it the line is slack
    hi:     [.78, .76, .74, .72, .70],        // top of the green zone with the starter rod
    slack:  [2.4, 2.2, 2.0, 2.0, 2.0],        // seconds of slack line (while the fish is not running) before the hook works loose
    tire:   [.11, .09, .075, .06, .05],       // stamina a fish loses each second you reel it inside the green zone
    sizeHi: .012,                             // the green zone's top drops by this for each shadow size above the smallest
    rodLo: .5, rodHi: .2,                     // a rod's `zone` widens the green: this share of it at the bottom, this share at the top
    rodEase: .2, rodReel: .5,                 // how much a rod's `power` slows the tightening and speeds the reeling (as powers of it)
    away: [1.4, 1.4, 1.5, 1.6, 1.7],          // the fight starts with the fish at 1; it is gone if it gets this far out (more line to give for a rarer fish)
    up: .34, down: .5,                        // tension gained a second while reeling, lost a second while letting go
    pull: .075,                               // an ordinary tug adds fight x this to the tension gain
    reel: .34, effLo: .15,                    // line won a second in the sweet spot (top of the green); the share of that at the bottom of the green
    reelPull: .45, reelSurge: 0,              // share of the line you still win during a tug, and during a run
    takePull: .04,                            // line a fish wins back each second of a tug you do not hold
    surgeT: [.5, .4], rest: [.9, 1.5],        // a run lasts .5 to .9 s; a rest .9 to 2.4 s (shorter for rare fish, longer for tired ones)
    surgeCost: .1, tired: .6,                 // stamina a run costs the fish; a spent fish comes in up to 60% faster and runs less
    mercy: .22, mercyMax: 3                   // after each fish lost in a row the next one runs this much more gently (up to three); landing one ends it
  };
  let fightRnd = Math.random;
  function fightStart(F, f, rod, tough, hiMod, mercy) {
    const K = FIGHT, r = clamp(f.rarity, 1, 5) - 1;
    F.r = r; F.fight = f.fight; F.power = rod.power; F.tough = tough == null ? K.tough[r] : tough;
    F.lo = Math.max(.06, K.lo[r] - rod.zone * K.rodLo); F.hi = Math.min(.84, K.hi[r] + rod.zone * K.rodHi - K.sizeHi * ((f.shadow || 1) - 1)); if (hiMod) F.hi = clamp(hiMod(F.hi), F.lo + .2, .9);
    F.tension = F.lo + .14; F.dist = 1; F.stam = 1; F.slackT = 0; F.ph = 'rest'; F.phT = 1 + fightRnd(); F.pw = 0; F.ev = null; F.surges = 0;
    F.ease = 1 - K.mercy * Math.min(K.mercyMax, mercy || 0);
  }
  /* one step of a fight. `hold` = the player is reeling. Returns 'land', 'snap' (line too tight), 'slack' (hook worked loose),
     'away' (it took all the line) or null. F.ev is set for one step when the fish changes what it is doing. */
  function fightStep(F, dt, hold) {
    const K = FIGHT, r = F.r, S = F.stam; F.ev = null; F.tension0 = F.tension;
    if (F.ph === 'tell') { F.tT = (F.tT || 0) + dt; if (hold) F.tH = F.tT; }   // how far into the warning the player was last still reeling
    F.phT -= dt;
    if (F.phT <= 0) {
      const rest = () => { F.ph = 'rest'; F.phT = (K.rest[0] + fightRnd() * K.rest[1]) / (1 + r * .08) * (1 + (1 - F.stam) * .5); F.pw = 0; F.ev = 'rest'; };
      if (F.ph === 'tell') { F.ph = 'surge'; F.phT = K.surgeT[0] + fightRnd() * K.surgeT[1]; F.pw = K.surge[r] * F.ease * (.85 + fightRnd() * .3) * (.55 + .45 * S); F.ev = 'surge'; F.tk = (F.tH || 0) <= K.quick ? K.cut[r] : 1; }
      else if (F.ph === 'surge') { F.stam = Math.max(0, S - K.surgeCost); F.surges++; if (fightRnd() < K.again[r] * S) { F.ph = 'tell'; F.phT = K.tell[r] * .65; F.ev = 'tell'; F.tT = F.tH = 0; } else rest(); }
      else if (F.ph === 'pull') rest();
      else if (!F.easy && fightRnd() < K.surgeP[r] * (.35 + .65 * S)) { F.ph = 'tell'; F.phT = K.tell[r] / F.ease * (1 - K.tellVar / 2 + fightRnd() * K.tellVar); F.ev = 'tell'; F.tT = F.tH = 0; }
      else { F.ph = 'pull'; F.phT = .5 + fightRnd() * (.6 + F.fight * .08); F.pw = .6 + fightRnd() * .8; F.ev = 'pull'; }
    }
    const pull = F.ph === 'pull' ? F.pw : 0, surge = F.ph === 'surge' ? F.pw : 0;
    if (hold) {
      F.tension += (K.up + pull * F.fight * K.pull + surge) * F.tough / Math.pow(F.power, K.rodEase) * (F.tension > F.hi ? K.red[r] : 1) * dt;
      const e = clamp((F.tension - F.lo) / (F.hi - F.lo), 0, 1);
      F.dist -= K.reel / K.len[r] * Math.pow(F.power, K.rodReel) / (1 + F.fight * .07) * (K.effLo + (1 - K.effLo) * e) * (surge ? K.reelSurge : pull ? K.reelPull : 1) * (1 + (1 - S) * K.tired) * dt;
      if (F.tension >= F.lo && !surge) F.stam = Math.max(0, F.stam - K.tire[r] * (.5 + .5 * e) * dt);
    } else {
      F.tension += (pull * F.fight * .03 + surge * .08 - K.down) * dt;
      if (pull) F.dist += K.takePull * (1 + F.fight * .05) * F.tough * dt; if (surge) F.dist += K.take[r] * (F.tk || 1) * F.ease * F.tough * dt;
    }
    F.tension = clamp(F.tension, F.ph === 'tell' || F.ph === 'surge' ? Math.min(F.tension0, F.lo + .02) : 0, 1.05);   // while it turns and runs the line cannot fall slack: it waits at the bottom of the green
    F.slackT = F.tension < F.lo && F.ph !== 'tell' && F.ph !== 'surge' ? F.slackT + dt : Math.max(0, F.slackT - dt * 1.5);   // a fish that is turning or running keeps the line taut by itself: letting go for the whole warning and run is always safe
    if (F.easy) { F.tension = Math.min(F.tension, .97); F.dist = Math.min(F.dist, K.away[r] - .15); F.slackT = 0; }
    if (F.dist <= 0) return 'land';
    if (F.tension >= 1) return 'snap';
    if (F.slackT > K.slack[r]) return 'slack';
    if (F.dist >= K.away[r]) return 'away';
    return null;
  }
  /* A pretend player for tuning: plays whole fights through fightStep at three skill levels and counts the losses.
     NN_DEBUG.reelBot({ n: 400 }) prints loss rates by rarity and rod. careless: reels until the bar is red and ignores
     the warnings; ordinary: reacts in about 350 ms and now and then is slow; expert: 200 ms, and lets go the moment a fish turns. */
  const BOTS = { careless: { rt: .6, sd: .4, see: .3, aim: .97, ride: 0 }, ordinary: { rt: .35, sd: .4, see: .15, aim: .72, ride: .2 }, expert: { rt: .2, sd: .35, see: .08, aim: .85, ride: 0 } };   /* ride: how far up the green a bot keeps reeling through a warning and a run. The expert used to ride (.4); since letting go early cuts a run short, the skilled play is to let go at once */
  const botGauss = () => Math.sqrt(-2 * Math.log(1 - fightRnd())) * Math.cos(6.2832 * fightRnd());
  function botFight(f, rodIx, skill, rods, mercy) {
    const B = BOTS[skill], F = {}, dt = 1 / 60, hist = []; fightStart(F, f, rods[rodIx], null, null, mercy);
    let t = 0, hold = true, danger = false, q = [], aim = B.aim;
    while (t < 240) {
      const res = fightStep(F, dt, hold); t += dt; if (res) return { res, t, surges: F.surges };
      if (F.ev) { const rt = B.rt * Math.exp(botGauss() * B.sd);   // reaction times have a long tail: now and then anyone is slow

        if (F.ev === 'tell' || F.ev === 'surge') q.push([t + rt, true]); else if (F.ev === 'rest') q.push([t + rt, false]); }
      while (q.length && q[0][0] <= t) danger = q.shift()[1];
      hist.push(F.tension); const Tp = hist[Math.max(0, hist.length - 1 - Math.round(B.see * 60))];
      if (F.ev === 'rest' || F.ev === 'pull') aim = B.aim + (fightRnd() - .5) * .16;
      const tg = F.lo + (F.hi - F.lo) * aim;
      if (danger) hold = !!B.ride && Tp < F.lo + .03 + (F.hi - F.lo) * B.ride; else if (hold) { if (Tp > tg + .03) hold = false; } else if (Tp < tg - .05) hold = true;
    }
    return { res: 'time', t, surges: F.surges };
  }
  function reelBot(o) {
    o = o || {}; const n = o.n || 300, rods = o.rods || RODS, out = {};
    const pool = (r, rod) => (o.fish || FISH).filter(f => f.rarity === r && f.rod <= rod && f.id !== BIG_ID && !f.need);
    for (const skill of o.skills || ['careless', 'ordinary', 'expert']) for (let rod = 0; rod < rods.length; rod++) {
      // a first pass over an everyday mix of fish gives how often this player loses one, and so how often the next fish is a "mercy" fish
      let p = 0; { let lostN = 0, streak = 0, m = Math.max(200, n); for (let i = 0; i < m; i++) { const W = ODDS.tier[Math.min(rod, ODDS.tier.length - 1)]; let x = fightRnd() * 100, r = 1; for (; r < 5; r++) { x -= W[r - 1]; if (x <= 0) break; } let fs = pool(r, rod); while (!fs.length && r > 1) fs = pool(--r, rod); const res = botFight(fs[i % fs.length], rod, skill, rods, streak).res; if (res === 'land') streak = 0; else { streak++; lostN++; } } p = lostN / m; }
      for (let r = 1; r <= 5; r++) { const fs = pool(r, rod); if (!fs.length) continue;
        const c = { n: 0, snap: 0, slack: 0, away: 0, time: 0, land: 0, t: 0 };
        for (let i = 0; i < n; i++) { let streak = 0; while (streak < 3 && fightRnd() < p) streak++; const x = botFight(fs[i % fs.length], rod, skill, rods, streak); c.n++; c[x.res]++; if (x.res === 'land') c.t += x.t; }
        out[`${skill} r${r} rod${rod}`] = { lost: Math.round((1 - c.land / c.n) * 100), snap: Math.round(c.snap / c.n * 100), slack: Math.round(c.slack / c.n * 100), away: Math.round((c.away + c.time) / c.n * 100), secs: +(c.t / Math.max(1, c.land)).toFixed(1) }; }
      out[`${skill} everyday rod${rod}`] = { lost: Math.round(p * 100) };
    }
    return out;
  }
  /* FIGHT-MODEL-END */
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
    let w = null; for (const y of [...(Wd.waterLevels || [0, Wd.POND.y, Wd.LAKE.y]), G.py - .3]) { const t = (y - o.y) / d.y; tapV.copy(o).addScaledVector(d, t); const q = Wd.waterAt(tapV.x, tapV.z); if (q && Math.abs(q.y - y) < .6) { const t2 = (q.y - o.y) / d.y; tapV.copy(o).addScaledVector(d, t2); w = q; break; } }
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
    island.remove(bobber, fishLine, ripple); G.fish = null; AU.reel(false); $('reel').classList.remove('on', 'tell', 'surge', 'slack', 'tired', 'hot');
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
    const it = nearInteract(); if (it) { G.runTog = false; it.go(); return; }
    if (G.interior) return;
    if (!castTarget()) { toast('Walk up to the water and face it to cast.'); return; }
    pickSide(); G.aim = { t: 0 };   // released in releaseAim(): tap = helpful cast, hold = choose the distance
  }
  const SKY_DOWN = { label: 'Look down', go: () => skyOff() };
  function interact() { const it = nearInteract(); if (it) { G.runTog = false; it.go(); } }
  function tooSoon() { const F = G.fish; if (F.target) { F.target.state = 'flee'; F.target.tm = 0; F.target.dir += Math.PI; } AU.sfx('escape'); toast('Too soon! It swam off.'); X.emit('lost', null, 'soon'); F.state = 'wait'; F.plan = null; F.target = null; F.wait = 0; F.idle = 0; }
  function hook() {
    const F = G.fish, s = F.target, f = s.f, rod = RODS[save.rod], newbie = save.stats.caught < 3; F.q = F.biteT0 ? clamp(F.biteT / F.biteT0, 0, 1) : 0; F.state = 'reel'; F.hot = 0;
    AU.sfx('hook'); buzz(30); const el = $('reel'); el.classList.add('on'); el.classList.remove('tell', 'surge', 'slack', 'tired', 'hot');
    if (f.id === BIG_ID) { F.tension = .35; F.dist = 1; F.pull = 0; F.pullT = 1 + Math.random(); F.fight = f.fight; F.lo = .18; F.hi = Math.min(.95, X.mod('zone', Math.min(.92, .72 + rod.zone), s)); }   // the Big One keeps its own rules (reelBig)
    else { fightStart(F, f, rod, null, v => X.mod('zone', v, s), newbie ? 0 : G.mercy); F.easy = newbie; F.sway = F.turn = 0; F.sgn = 1; }
    dryHook(s); X.emit('hooked', s, F.q);   // F.q: 1 = hooked the instant it bit, 0 = at the last moment
    $('rZone').style.left = F.lo * 100 + '%'; $('rZone').style.width = (F.hi - F.lo) * 100 + '%';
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
      const bob = F.state === 'bite' ? -.22 : F.dip > 0 ? (F.dipD || -.08) : 0; F.dip = Math.max(0, (F.dip || 0) - dt);
      if (F.state !== 'reel') bobber.position.set(F.tg.x, F.wy + .05 + Math.sin(G.t * 2.5) * .025 + bob, F.tg.z);
      F.ring = (F.ring || 0) + dt; ripple.position.set(bobber.position.x, F.wy + .02, bobber.position.z); const rs = 1 + F.ring * 1.5; ripple.scale.set(rs, rs, rs); ringMat.opacity = Math.max(0, .7 - F.ring * .5);
    }
    if (F.state === 'wait') {
      F.wait += dt; F.idle += dt;
      // only a real fish close to the bobber can notice it
      const near = G.shadows.filter(s => s.state === 'swim' && s.a > .3 && !s.noBite && (s.water === F.water || s.f.id === BIG_ID) && Math.hypot(s.x - F.tg.x, s.z - F.tg.z) < (s.f.id === BIG_ID ? 4.6 : 3.4));   // the Big One roams between the pier's waters and is easier to reach
      F.near = near.length;
      if (near.length && F.wait > .5 && Math.random() < dt * .9) { const s = near[Math.floor(Math.random() * near.length)]; s.state = 'approach'; F.target = s; F.state = 'approach'; F.nibbles = 1 + Math.floor(Math.random() * 3); }
    } else if (F.state === 'approach') {
      const s = F.target, dx = F.tg.x - s.x, dz = F.tg.z - s.z, d = Math.hypot(dx, dz);
      s.dir = Math.atan2(dz, dx); const stop = .35 + SIZE[s.f.shadow - 1] * .5;
      if (d > stop) { s.x += dx / d * dt * 1.1; s.z += dz / d * dt * 1.1; } else { F.state = 'nibble'; nibbleStart(F, s); }
    } else if (F.state === 'nibble') {
      F.next -= dt;
      if (F.next <= 0) {
        const P = F.plan;
        if (P && P.i < P.seq.length) { const fk = P.seq[P.i++].k === 'fake'; F.nibbles = P.seq.length - P.i; F.dip = fk ? .36 : .18; F.dipD = fk ? -.15 : -.08; F.ring = 0; AU.sfx('nibble'); buzz(fk ? 18 : 8); if (fk) surfaceRing(bobber.position.x, F.wy, bobber.position.z, .9); F.next = P.i < P.seq.length ? P.seq[P.i].t : P.last; }   // a false bite dips deeper and rings the water, but never goes under
        else if (P && P.quit) { const s = F.target; s.state = 'flee'; s.tm = 0; s.dir += Math.PI; F.target = null; F.plan = null; F.state = 'wait'; F.wait = 0; F.idle = 0; toast('It nibbled, then lost interest and swam off. Another will come.', 3000); X.emit('bored', s); }
        else if (!P && F.nibbles > 0) { F.nibbles--; F.dip = .18; F.dipD = -.08; F.ring = 0; AU.sfx('nibble'); buzz(8); F.next = .7 + Math.random() * 1.1; }
        // seconds to hook: about .8 for a common fish down to .5 for a legendary (longer for your first three fish)
        else { F.plan = null; F.state = 'bite'; F.biteT = (save.stats.caught < 3 ? 2.2 : F.target.f.id === BIG_ID ? .95 : clamp(.88 - F.target.f.rarity * .075, .5, .82)); F.biteT = F.biteT0 = X.mod('biteT', F.biteT, F.target); F.ring = 0; AU.sfx('bite'); buzz([40, 30, 40]); }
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
    const F = G.fish, s = F.target; if (s && s.f.id === BIG_ID) { reelBig(dt); return; }
    const K = FIGHT, hold = G.holding;
    F.tough = F.easy ? .9 : X.mod('tension', K.tough[F.r] * (s && s.hard || 1), s);
    const res = fightStep(F, dt, hold), ph = F.ph;
    // the tells: the fish turns side-on with a ring on the water, the line sings, the phone buzzes, the meter's edge pulses
    if (F.ev === 'tell') { F.sgn = Math.random() < .5 ? -1 : 1; buzz(20); AU.sfx('nibble'); if (s) surfaceRing(s.x, F.wy, s.z, 1.3); }
    else if (F.ev === 'surge') buzz([30, 20, 30]); else if (F.ev === 'pull') buzz(15);
    const el = $('reel'), hot = F.tension > F.hi;
    $('rMark').classList.toggle('hot', hot); el.classList.toggle('hot', hot); el.classList.toggle('tell', ph === 'tell'); el.classList.toggle('surge', ph === 'surge'); el.classList.toggle('slack', F.slackT > .35); el.classList.toggle('tired', F.stam < .35);
    $('rMark').style.left = clamp(F.tension, 0, 1) * 100 + '%'; $('rDist').style.width = clamp(1 - F.dist / K.away[F.r | 0], 0, 1) * 100 + '%';
    AU.reel(hold || ph === 'tell', ph === 'tell' ? 1 : F.tension);
    // the bobber and the fish are drawn in toward you; a running fish swings wide
    F.sway += ((ph === 'surge' ? F.sgn * 1.2 : 0) - F.sway) * Math.min(1, dt * 4); F.turn += ((ph === 'tell' ? F.sgn * .8 : ph === 'surge' ? F.sgn * 1.5 : 0) - F.turn) * Math.min(1, dt * 9);
    const k = clamp(F.dist, 0, K.away[F.r | 0]), bx = lerp(G.px + Math.sin(G.ry) * 1.6, F.tg.x, k), bz = lerp(G.pz + Math.cos(G.ry) * 1.6, F.tg.z, k), ux = bx - G.px, uz = bz - G.pz, ul = Math.hypot(ux, uz) || 1;
    const jig = Math.sin(G.t * (ph === 'surge' ? 17 : 9)) * (ph === 'surge' ? .28 : ph === 'pull' ? .15 : .05), off = F.sway + jig, tx = bx - uz / ul * off, tz = bz + ux / ul * off;
    const w = Wd.waterAt(tx, tz); bobber.position.set(tx, F.wy - (ph === 'surge' ? .16 : .05), tz);
    if (s && w) { const sd = .3 + SIZE[s.f.shadow - 1] * .5; s.x = tx + ux / ul * sd; s.z = tz + uz / ul * sd; s.dir = Math.atan2(-uz, -ux) + F.turn; }
    if (res === 'land') landed();
    else if (res === 'snap') { F.why = 'snap'; lineSnap(); }
    else if (res === 'slack') { F.why = 'away'; lost('The line went slack and it slipped the hook. Keep the bar in the green.'); }
    else if (res === 'away') { F.why = 'away'; lost('It ran off with all your line. Let go the moment it turns, and reel hard between its runs.'); }
  }
  /* the Big One: the old tug-of-war, which only comes in while family reel with you */
  function reelBig(dt) {
    const F = G.fish, rod = RODS[save.rod], fight = F.fight;
    F.pullT -= dt; if (F.pullT <= 0) { F.pull = F.pull ? 0 : 1; F.pullT = F.pull ? .5 + Math.random() * (.6 + fight * .08) : (1 + Math.random() * 1.6) / 1.32; F.surge = F.pull && Math.random() < .4 ? 1.7 : 1; if (F.pull) buzz(F.surge > 1 ? [30, 20, 30] : 15); }
    const hold = G.holding, team = X.bigHelp ? X.bigHelp() : 0;
    F.alone = team ? 0 : (F.alone || 0) + dt; G.bigMsg = team ? `Heave! ${team + 1} of you are reeling!` : 'It\u2019s too strong alone! Family nearby can hold Help reel!'; if (F.alone > 80) { lost('The Big One slipped away. It takes two of you!'); return; }
    const pullK = F.pull * (F.surge || 1);
    if (hold) { F.tension += (.32 + pullK * fight * .075) * dt / Math.sqrt(rod.power) / (1.5 + team * .4); F.dist -= (.27 * rod.power / (1 + fight * .07)) * dt * (F.pull ? .35 : 1) * (team ? .25 + team * .3 : 0); }
    else { F.tension -= .5 * dt; F.tension += pullK * fight * .03 * dt; if (F.pull) F.dist += .05 * dt * (1 + fight * .05); }
    F.tension = clamp(F.tension, 0, 1.05);
    const hot = F.tension > F.hi; $('rMark').classList.toggle('hot', hot); $('reel').classList.toggle('hot', hot);
    $('rMark').style.left = clamp(F.tension, 0, 1) * 100 + '%'; $('rDist').style.width = clamp(1 - F.dist, 0, 1) * 100 + '%';
    AU.reel(hold, F.tension);
    const s = F.target, k = clamp(F.dist, 0, 1.3), tx = lerp(G.px + Math.sin(G.ry) * 1.6, F.tg.x, k), tz = lerp(G.pz + Math.cos(G.ry) * 1.6, F.tg.z, k);
    const jx = Math.sin(G.t * 9) * .15 * (F.pull ? 1 : .3);
    const w = Wd.waterAt(tx, tz); bobber.position.set(tx + jx, F.wy - .05, tz); if (s && w) { const sd = .3 + SIZE[s.f.shadow - 1] * .5, ux = tx - G.px, uz = tz - G.pz, ul = Math.hypot(ux, uz) || 1; s.x = tx + jx + ux / ul * sd; s.z = tz + uz / ul * sd; s.dir = Math.atan2(-uz, -ux); }
    if (F.tension >= 1) { F.tension = .7; F.dist = Math.min(1.2, F.dist + .1); buzz([40, 30, 40]); toast('Whoa! Ease off when it pulls, or it takes line back.', 2200); }   // the Big One never snaps the line, it just wins some back
    F.dist = Math.min(F.dist, 1.2);
    if (F.dist <= 0) landed();
  }
  function lineSnap() { AU.sfx('snap'); buzz([80, 40, 80]); lost('Snap! The line was too tight. Let go when the fish runs or the bar turns red.'); }
  function fightTold(F) { if (F.surges && (told.runs || 0) < 3) { told.runs = (told.runs || 0) + 1; toldSave(); } }   // the hint about runs shows for the first three fights that had one
  function lost(msg) { const F = G.fish, ls = F.target; if (ls && ls.f && ls.f.id !== BIG_ID) spentAdd(ls.x, ls.z); fightTold(F); if (!ls || ls.f.id !== BIG_ID) G.mercy = Math.min(FIGHT.mercyMax, G.mercy + 1); if (ls) { ls.at = { x: F.tg.x, z: F.tg.z }; X.emit('lost', ls, F.why || 'away'); } if (F.target) removeShadow(F.target); stopFishing(true); AU.sfx('escape'); toast(msg, 3000); }
  function landed() {
    const F = G.fish, s = F.target, f = s.f; s.at = { x: F.tg.x, z: F.tg.z }; s.q = F.q || 0; G.mercy = 0; fightTold(F);
    if (s.onLand) { removeShadow(s); stopFishing(true); AU.sfx('catch'); buzz([20, 40, 60]); try { s.onLand(s); } catch (e) { console.error(e); } return; }   // a sunken thing, not a fish: the add-on that made it decides what you get
    const cm = s.cm || Math.round(clamp(X.mod('size', rollSize(f), s), f.size[0], f.size[1] * 1.15) * 10) / 10; removeShadow(s); stopFishing(true); if (f.id === BIG_ID) X.emit('bigLanded', cm);
    G.landS = s; if (s && s.f && s.f.id !== BIG_ID) spentAdd(s.x, s.z); X.emit('landed', s, cm);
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
    const soIt = { f: f.id, cm, g: gold ? 1 : 0, fl: first ? 1 : record ? 2 : 0, t: Math.floor(now / 1000) };
    if (NET && NET.count()) NET.event('show', soMsg(soIt, true));
    showOff(me, f, gold); me.userData.heldT = 1e9; G.showing = true;
    if (window.ONLINE) ONLINE.event('catch', { fish: f, cm, first, record, caught: save.stats.caught, gold: firstGold, golds: Object.values(save.journal).filter(x => x.gold).length });
    if (firstGold && Object.values(save.journal).filter(x => x.gold).length >= 10 && !save.wear.includes('hat:crown')) { save.wear.push('hat:crown'); setTimeout(() => toast('👑 Ten golden species! A Golden Crown is waiting in your closet.', 4000), 2500); }
    // card
    const pct = (cm - f.size[0]) / (f.size[1] - f.size[0]), rate = pct < .12 ? 'On the small side' : pct < .45 ? 'Good size' : pct < .75 ? 'A big one' : 'Whopper!';
    $('cCard').className = 'ccard rar' + f.rarity + (gold ? ' gold' : ''); $('cRar').textContent = (gold ? 'Golden · ' : '') + RAR[f.rarity - 1]; $('cStars').innerHTML = '★'.repeat(f.rarity) + '<i>' + '★'.repeat(5 - f.rarity) + '</i>';
    $('cBadges').innerHTML = (gold ? '<span class="g">✨ Golden!</span>' : '') + (first ? '<span>New species!</span>' : record ? '<span>New record!</span>' : '');
    const c = $('cFish'), g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height);
    c.width = 300; c.height = 180; try { const p = NNFishArt.portrait(f, 300, gold); g.drawImage(p, (c.width - p.width) / 2, (c.height - p.height) / 2); } catch (err) {}
    $('cName').textContent = f.name; $('cSize').innerHTML = `${cm} cm <small>· ${rate}${!first && record ? ` · beat ${old}` : ''}</small>`;
    const day = new Date(e.first).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), seen = Object.keys(save.journal).length;
    $('cStats').innerHTML = `<div><b>${e.n}</b>caught ever</div><div class="${record ? 'up' : ''}"><b>${e.best}</b>your biggest</div><div><b>${e.small}</b>your smallest</div><div><b>${first ? 'Today' : day}</b>first caught</div><div><b>🐚 ${Math.round(ECON.sellFish(f, gold)).toLocaleString()}</b>Barnaby pays</div><div class="${first ? 'up' : ''}" id="cFam"><b>${e.gold ? '✨ ' + e.gold : seen + '/' + FISH.length}</b>${e.gold ? 'golden ones caught' : 'species found'}</div>`;
    { let wb = $('cWiki'); if (!wb) { wb = document.createElement('span'); wb.id = 'cWiki'; $('cMore').insertAdjacentElement('afterend', wb); } wb.innerHTML = wikiBtn('fish', f.id); }
    $('cFact').textContent = f.fact; { const m = $('cMus'); if (m) { const fa = famNeeds(f.id), T = window.NNTown, F = T && T.fam && T.fam(), known = !!(F && F.rows.length);
      m.innerHTML = `<span class="need ${save.museum.includes(f.id) ? 'has' : 'wants'}">${save.museum.includes(f.id) ? '🏛️ In the museum' : '🏛️ Museum needs one'}</span><span class="need ${fa ? 'wants' : 'has'}">${fa ? '🐠 Family aquarium needs one' : known ? '🐠 In the family aquarium' : '🐠 Aquarium: checking…'}</span>` + (fishHome(f.id) ? `<span class="need home">🏠 ${esc(fishHome(f.id))}</span>` : ''); if (!known && T && T.loadFamily) T.loadFamily().then(() => { const n = save.stats.caught; if ($('catch').classList.contains('on') || G.showing) { const sp = m.children[1], fb = famNeeds(f.id); if (sp) { sp.className = 'need ' + (fb ? 'wants' : 'has'); sp.textContent = fb ? '🐠 Family aquarium needs one' : '🐠 In the family aquarium'; } } }).catch(() => {}); } }
    if (window.ONLINE && ONLINE.familyBest) { const n = save.stats.caught; ONLINE.familyBest(f.id).then(b => { if (b && n === save.stats.caught && b.user_id !== ONLINE.myId()) $('cFact').textContent = `${b.value >= cm ? 'Family record' : 'You beat the family record'}: ${b.name}, ${b.value} cm. ${f.fact}`; }).catch(() => {}); }
    const full = bagFree() <= 0;
    $('cBtns').innerHTML = `<button class="btn" id="cRel">Let it go</button><button class="btn p" id="cKeep">${full ? 'Bag full: swap' : 'Keep'}</button>`; { const o = $('cSwap'); if (o) o.remove(); }
    const done = () => { $('catch').classList.remove('on'); me.userData.heldT = 0; };
    const swapOpen = () => { let o = $('cSwap'); if (o) o.remove(); o = document.createElement('div'); o.id = 'cSwap';
      if (window.NNBag && NNBag.swap) { $('cBtns').insertAdjacentElement('afterend', o); NNBag.swap(o, `the ${f.name} (${cm} cm)`, () => { if (bagFree() <= 0) return; const it = gold ? { f: f.id, cm, g: 1 } : { f: f.id, cm }; it.t = soIt.t; if (soIt.fl) it.fl = soIt.fl; save.bag.push(it); writeSave(); o.remove(); done(); requestsCheck(f.id); }); o.scrollIntoView && o.scrollIntoView({ block: 'nearest' }); return; }
      o.innerHTML = `<p class="small" style="margin:8px 0 6px"><b>Your bag is full.</b> Tap a fish to let it go and keep the ${esc(f.name)} (${cm} cm) in its place.</p><div class="swaplist">` + save.bag.map((b, i) => [b, i]).sort((a, c) => price(a[0]) - price(c[0])).map(([b, i]) => `<button class="btn swaprow" data-sw="${i}"><span>${b.g ? '✨ ' : ''}${esc(BYID[b.f].name)} · ${b.cm} cm${save.museum.includes(b.f) ? '' : ' · 🏛️'}${famNeeds(b.f) ? ' · 🐠' : ''}</span><span>🐚 ${price(b).toLocaleString()}</span></button>`).join('') + `</div><button class="btn" data-swx style="width:100%;margin-top:6px">Never mind</button>`;
      $('cBtns').insertAdjacentElement('afterend', o); o.scrollIntoView && o.scrollIntoView({ block: 'nearest' });
      o.onclick = ev => { const b = ev.target.closest('button'); if (!b) return; if (b.dataset.swx !== undefined) { o.remove(); return; } const i = +b.dataset.sw, old = save.bag[i]; if (!old) return;
        const why = careWhy(old, true); if (why.length && !sure(b, `Let it go? It\u2019s ${why.join(', ')}`)) return;
        const it = gold ? { f: f.id, cm, g: 1 } : { f: f.id, cm }; it.t = soIt.t; if (soIt.fl) it.fl = soIt.fl; save.bag[i] = it; writeSave(); AU.sfx('splash'); o.remove(); done(); toast(`Swapped: bye bye, ${BYID[old.f].name}!`); X.emit('released', BYID[old.f], old.cm, !!old.g); requestsCheck(f.id); }; };
    $('cKeep').onclick = () => { if (bagFree() <= 0) { swapOpen(); return; } const it = gold ? { f: f.id, cm, g: 1 } : { f: f.id, cm }; it.t = soIt.t; if (soIt.fl) it.fl = soIt.fl; save.bag.push(it); writeSave(); AU.sfx('pop'); done(); requestsCheck(f.id); };
    soCardBtn(soIt);
    $('cRel').onclick = () => { const why = careWhy({ f: f.id, g: gold }, true); if (why.length && !sure($('cRel'), `Sure? It\u2019s ${why.join(', ')}`)) return; AU.sfx('splash'); done(); toast(`Bye bye, ${f.name}!`); X.emit('released', f, cm, gold); };
    X.emit('card', { f, cm, gold, s: G.landS, first, record, done, box: $('cBtns'), fact: $('cFact') });   // add-ons may add buttons to box or a line to fact
    setTimeout(() => { G.showing = false; $('catch').classList.add('on'); tourneyCatch(f, cm); }, f.rarity >= 4 ? 1500 : 1000);
  }
  { const mb = $('cMore'), set = on => { document.body.classList.toggle('cardmore', on); mb.textContent = on ? 'Less ▴' : 'More ▾'; };   // the numbers are tucked behind "More"; the choice is remembered
    if (mb) { set(localStorage.getItem('nibblenook-cardmore') === 'on'); mb.onclick = () => { const on = !document.body.classList.contains('cardmore'); localStorage.setItem('nibblenook-cardmore', on ? 'on' : 'off'); set(on); AU.sfx('ui'); }; } }
  function showOff(av, f, gold) {
    soDrop(av);
    if (!window.NNFishArt) return; let m; try { m = NNFishArt.model(f, gold); } catch (e) { return; }
    const hs = clamp(.75 + (f.size[0] + f.size[1]) / 2 / 90, .8, 2.1); m.scale.setScalar(hs); m.position.set(0, 1.12 - hs * .08, .62 + hs * .06); av.add(m); av.userData.held = m; av.userData.heldT = 3;
  }
  function updateHeld(av, dt) { const u = av.userData, m = u.held; if (u.spk) soSpark(av, dt); if (!m) { if (u.soTag) soTagOff(av); return; } u.heldT -= dt; if (m.userData.find) { m.position.y = m.userData.y0 + Math.sin(G.t * 3) * .05; } else if (window.NNFishArt) NNFishArt.swim(m, G.t * 1.5, 1.5); if (u.heldT <= 0) { av.remove(m); if (m.userData.find && m.material) m.material.dispose(); u.held = null; soTagOff(av); } }

  /* ================= showing off to family (co-op) =================
     You choose to hold something up: a fresh catch (the card's "Show off"), any fish in the Bag, or a find from your pockets
     (key T shows your latest). One small `show` message goes out ({ f, cm, g, fl, i, t }, or { k: 1, f, i } for a find), and
     nothing while you are alone. Everyone gets a quiet news line with "Look"; family near you see it held up and can tap it,
     you, or the Look button to open its card as you saw it. "Nice catch!" sends one `cheer` back ({ i }).
     Everything from another player is only ever drawn: it never touches the viewer's journal, finds, wiki record or save. */
  const SO = { HOLD: 5.5, ROOT: 1.3, COOL: 6, NEAR: 25, id: '', at: -1e9, it: null, cheers: new Set(), cheered: new Set(), last: null, lookP: null, tok: 0 };
  const soFind = it => !!(it && it.find);
  const soRow = it => it ? (it.find ? FINDS[it.find] : BYID[it.f]) : null;
  const soAn = w => /^[aeiou]/i.test(w) ? 'an' : 'a';
  function soText(it) { const r = soRow(it); if (!r) return ''; return it.find ? r.name : `${it.g ? '✨ golden ' : ''}${it.cm} cm ${r.name}`; }
  function soLine(it) { const t = soText(it); return it.find ? `${soAn(t)} ${t}` : `a ${t}`; }
  function soMedal(f, cm) { const span = f.size[1] - f.size[0], p = span > 0 ? clamp((cm - f.size[0]) / span, 0, 1) : 0; return p >= .9 ? 3 : p >= .75 ? 2 : p >= .5 ? 1 : 0; }   // the same lines as the Journey's size medals
  function soMsg(it, fresh) { const d = it.find ? { k: 1, f: it.find } : { f: it.f, cm: it.cm, g: it.g ? 1 : 0 }; if (!it.find && it.fl) d.fl = it.fl; if (!it.find && it.t) d.t = it.t; d.i = SO.id = Math.floor(Math.random() * 1679616).toString(36); SO.it = it; SO.cheers.clear(); if (fresh) d.c = 1; return d; }
  /* why you cannot show off right now ('' = you can). `quiet` reasons mean the buttons simply are not there. */
  function soWhy(fromCard) {
    if (!G.started || !welcomed()) return 'Not yet.';
    if (!NET || !NET.count()) return 'Nobody is on the island to show.';
    if (G.fish || G.aim) return 'Finish fishing first.';
    if (document.body.classList.contains('atsea') || (window.NNVoyage && NNVoyage.atSea && NNVoyage.atSea())) return 'Not from the boat. Show it off back on land.';
    if (Wd.lift && Wd.lift.riding) return 'Wait until the lift stops.';
    if (G.deco || G.view || G.photo || G.fb || G.looking || String(G.area).indexOf('snorkel') === 0) return 'Not just now.';
    if (!fromCard && (G.showing || $('catch').classList.contains('on') || $('dialog').classList.contains('on'))) return 'Not just now.';
    if (performance.now() - SO.at < SO.COOL * 1000) return 'Give it a moment, then show off again.';
    return '';
  }
  function soDrop(av) { const h = av.userData.held; if (!h) return; av.remove(h); if (h.userData.find && h.material) h.material.dispose(); av.userData.held = null; }   // put down whatever is held (a held find's sprite material is its own)
  /* hold a thing up on an avatar (mine or a family member's) */
  function soHold(av, it, secs) {
    const r = soRow(it); if (!r) return false;
    if (it.find) {
      soDrop(av);
      let tx = null; try { tx = window.NNFindArt && NNFindArt.texture(r); } catch (e) {} if (!tx) return false;
      const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, transparent: true, depthWrite: false })); m.scale.setScalar(.95); m.userData.find = 1; m.userData.y0 = 2.75; m.position.set(0, 2.75, .2); av.add(m); av.userData.held = m;
    } else showOff(av, r, !!it.g);
    if (!av.userData.held) return false; av.userData.heldT = secs; return true;
  }
  /* the little flourish: a ring of sparkles that lifts and fades (six sprites sharing one material, freed when done) */
  function soFlourish(av, gold) {
    if (!Wd.TX || !Wd.TX.glow) return; soSparkOff(av);
    const mat = new THREE.SpriteMaterial({ map: Wd.TX.glow, color: gold ? '#ffd84a' : '#fff6d8', transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending }), g = new THREE.Group();
    for (let i = 0; i < 6; i++) { const sp = new THREE.Sprite(mat); sp.userData.a = i / 6 * 6.283 + Math.random() * .5; sp.userData.v = .7 + Math.random() * .6; g.add(sp); }
    av.add(g); av.userData.spk = { g, mat, t: 0, T: gold ? 2.2 : 1.3, gold };
  }
  function soSpark(av, dt) {
    const k = av.userData.spk; k.t += dt; const u = k.t / k.T; if (u >= 1) { soSparkOff(av); return; }
    const loop = k.gold ? (k.t * 1.4) % 1 : u; k.mat.opacity = (1 - u) * (k.gold ? .95 : .85);
    for (const sp of k.g.children) { const r = .35 + loop * .75 * sp.userData.v, a = sp.userData.a + k.t * 1.6; sp.position.set(Math.cos(a) * r, 1.5 + loop * 1.3 * sp.userData.v, .45 + Math.sin(a) * r); sp.scale.setScalar(.26 + .3 * Math.abs(Math.sin(k.t * 9 + sp.userData.a))); }
  }
  function soSparkOff(av) { const k = av.userData.spk; if (!k) return; av.remove(k.g); k.mat.dispose(); av.userData.spk = null; }
  /* the name tag's second line: what is being held, for as long as it is held */
  function soTag(av, it, y) { soTagOff(av); const t = A.label(soText(it), it.g ? { h: .34, bg: 'rgba(150,98,0,.88)', fg: '#fff6c8' } : { h: .34 }); t.position.y = y; t.visible = !cineMode(); av.add(t); av.userData.soTag = t; tags.push(t); }
  function soTagOff(av) { const t = av.userData.soTag; if (!t) return; const i = tags.indexOf(t); if (i >= 0) tags.splice(i, 1); av.remove(t); av.userData.soTag = null; }
  /* show a thing off: it = a bag item { f, cm, g, fl, t } or { find: id }. From the catch card the fish is already in your hands. */
  function soStart(it, fromCard) {
    if (!soRow(it)) return false; const why = soWhy(fromCard); if (why) { toast(why, 2400); return false; }
    SO.at = performance.now(); NET.event('show', soMsg(it, false));
    if (!fromCard) { if (!soHold(me, it, SO.HOLD)) return false; G.runTog = false; G.showing = true; const tok = ++SO.tok; setTimeout(() => { if (tok === SO.tok) G.showing = false; }, SO.ROOT * 1000); soTag(me, it, 3.05); }
    soFlourish(me, !!it.g); AU.sfx(it.g ? 'rare' : 'chime'); return true;
  }
  /* key T: the newest fish in the bag, else something from your pockets */
  function soLatest() { if (uiOpen()) return; if (!welcomed()) return; const it = save.bag[save.bag.length - 1]; if (!NET || !NET.count()) { toast('Nobody is on the island to show.'); return; } if (!it) { const k = Object.keys(save.pack)[0]; if (k) soStart({ find: k }); else toast('Nothing to show yet. Catch a fish first!'); return; } soStart(it); }
  /* the catch card's own button, beside More and Wiki; only there while family are on the island */
  function soCardBtn(it) {
    let sp = $('cShow'); if (!sp) { sp = document.createElement('span'); sp.id = 'cShow'; ($('cWiki') || $('cMore')).insertAdjacentElement('afterend', sp); }
    sp.innerHTML = welcomed() ? '<button type="button" class="wikib sob">🎉 Show off</button>' : ''; sp.hidden = !(NET && NET.count()); const b = sp.firstChild; if (!b) return;
    b.onclick = () => { if (b.disabled || $('cCard').classList.contains('find')) return; if (soStart(it, true)) { b.disabled = true; b.textContent = '🎉 Shown!'; } };
  }
  /* --- what a family member sent: checked, cut down, and only ever drawn --- */
  function soRead(d) {
    if (!d || typeof d !== 'object' || Array.isArray(d) || typeof d.f !== 'string' || d.f.length > 40) return null; let n = 0; for (const k in d) if (++n > 8) return null;
    const i = typeof d.i === 'string' && /^[a-z0-9]{1,6}$/.test(d.i) ? d.i : '';
    const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k) && o[k] && o[k].id === k ? o[k] : null;   // a real row of ours, never something like 'constructor'
    if (d.k === 1) return own(FINDS, d.f) ? { find: d.f, i, fresh: false } : null;
    const f = own(BYID, d.f); if (!f || !Array.isArray(f.size)) return null; let cm = typeof d.cm === 'number' ? d.cm : NaN; if (!isFinite(cm) || cm <= 0 || cm > f.size[1] * 3 + 50) return null;
    cm = Math.round(clamp(cm, f.size[0] * .8, f.size[1] * 1.5) * 10) / 10; const fl = typeof d.fl === 'number' ? d.fl & 3 : 0, t = typeof d.t === 'number' && isFinite(d.t) && d.t > 1.6e9 && d.t * 1000 < Date.now() + 120000 ? Math.floor(d.t) : 0;
    return { f: f.id, cm, g: d.g === 1 || d.g === true ? 1 : 0, fl, t, i, fresh: d.c === 1 };
  }
  function soGot(p, name, d) {
    const it = soRead(d); if (!it) return; const now = performance.now(), prev = p.shown;
    if (prev && now - prev.at < (it.fresh ? 1200 : prev.fresh ? 0 : 3500)) return;   // nobody can flood the island with show-offs
    const here = p.area === G.area, dist = here ? Math.hypot(p.g.position.x - G.px, p.g.position.z - G.pz) : 1e9, near = here && dist < SO.NEAR, secs = it.fresh ? 3 : SO.HOLD;
    it.at = now; it.until = now + secs * 1000; it.name = String(name).slice(0, 24); it.pid = p.id; p.shown = it; SO.last = it;
    soHold(p.g, it, secs);
    if (it.fresh) { if (near) news(`${it.name} caught ${soLine(it)}`, 4200, { label: 'Look', go: () => soOpen(it) }); return; }
    soTag(p.g, it, 3.4); if (near && !p.far) { soFlourish(p.g, !!it.g); AU.sfx('chime'); }
    news(`${it.name} is showing off ${soLine(it)}`, 6500, { label: 'Look', go: () => soOpen(it) });
  }
  /* the card, as the catcher saw it, plus one line of your own. It reads your journal and never writes anything. */
  function soWhen(t) { if (!t) return ''; const s = Date.now() / 1000 - t; if (s < 120) return 'just now'; if (s < 3600) return `${Math.round(s / 60)} minutes ago`; const d = new Date(t * 1000); return d.toDateString() === new Date().toDateString() ? 'today' : 'on ' + d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); }
  function soOpen(it) {
    const r = soRow(it); if (!r || !G.started || G.fish || G.deco || G.view || G.photo || $('catch').classList.contains('on') || G.showing) return false;
    let ov = $('soCard'); if (!ov) { ov = document.createElement('div'); ov.className = 'ov'; ov.id = 'soCard';
      ov.innerHTML = '<div class="ccard" id="soC"><div class="ribbon"><span id="soStars"></span><b id="soRar"></b></div><div class="badges" id="soBadges"></div><div class="cpic"><canvas id="soFish" width="300" height="180"></canvas></div><h2 id="soName"></h2><div class="csize" id="soSize"></div><div class="sowho" id="soWho"></div><p class="sofact" id="soFact"></p><div class="somine" id="soMine"></div><div class="btns" id="soBtns"><button class="btn" id="soX">Close</button><button class="btn p" id="soNice"></button></div></div>';
      document.body.appendChild(ov); ov.addEventListener('click', e => { if (e.target === ov) soClose(); }); $('soX').onclick = () => { AU.sfx('ui'); soClose(); }; }
    $('panel').classList.remove('on'); closeDialog(); const find = soFind(it), gold = !find && !!it.g;
    $('soC').className = 'ccard so rar' + r.rarity + (gold ? ' gold' : '') + (find ? ' find' : ''); $('soRar').textContent = (gold ? 'Golden · ' : '') + RAR[r.rarity - 1]; $('soStars').innerHTML = '★'.repeat(r.rarity) + '<i>' + '★'.repeat(5 - r.rarity) + '</i>';
    $('soBadges').innerHTML = find ? '' : (gold ? '<span class="g">✨ Golden!</span>' : '') + (it.fl & 1 ? '<span>New species!</span>' : it.fl & 2 ? '<span>New record!</span>' : '');
    const c = $('soFish'), g = c.getContext('2d'); c.width = 300; c.height = 180; try { if (find) g.drawImage(NNFindArt.portrait(r, 256), 60, 0, 180, 180); else { const pp = NNFishArt.portrait(r, 300, gold); g.drawImage(pp, (c.width - pp.width) / 2, (c.height - pp.height) / 2); } } catch (err) {}
    $('soName').textContent = r.name;
    if (find) $('soSize').innerHTML = `<small>${esc((X.FINDINFO || window.NN_FINDINFO || { kinds: {} }).kinds[r.kind] || '')}</small>`;
    else { const pct = (it.cm - r.size[0]) / (r.size[1] - r.size[0]), rate = pct < .12 ? 'On the small side' : pct < .45 ? 'Good size' : pct < .75 ? 'A big one' : 'Whopper!', md = soMedal(r, it.cm); $('soSize').innerHTML = `${it.cm} cm <small>· ${rate}</small>${md ? ` <span class="somd" title="Size medal">${['', '🥉', '🥈', '🥇'][md]}</span>` : ''}`; }
    const when = soWhen(it.t); $('soWho').textContent = `${find ? 'Found' : 'Caught'} by ${it.name}${when ? ' · ' + when : ''}`;
    const j = find ? save.finds[r.id] : save.journal[r.id];
    $('soFact').textContent = j ? r.fact || '' : ''; $('soFact').hidden = !j;   // the story line only once you have met one yourself
    $('soMine').textContent = find ? (j ? `You have found ${j.n} of these.` : 'You have not found one yet.') : j ? `Your biggest: ${j.best} cm${it.cm > j.best ? '. Theirs is bigger!' : it.cm < j.best ? '. Yours is bigger!' : '. A tie!'}` : 'You have not caught one yet.';
    const nb = $('soNice'), did = !it.i || SO.cheered.has(it.pid + ':' + it.i), gone = !NET || !NET.peers().has(it.pid); nb.textContent = did && it.i ? '👏 Cheered!' : find ? '👏 Nice find!' : '👏 Nice catch!'; nb.disabled = did || gone;
    nb.onclick = () => { if (nb.disabled) return; nb.disabled = true; SO.cheered.add(it.pid + ':' + it.i); if (SO.cheered.size > 60) SO.cheered.clear(); if (NET && NET.peers().has(it.pid)) NET.event('cheer', { i: it.i }); bubbleOn(me, find ? '👏 Nice find!' : '👏 Nice catch!'); AU.sfx('pop'); soClose(); };
    AU.sfx('ui'); ov.classList.add('on'); return true;
  }
  function soClose() { const ov = $('soCard'); if (ov) ov.classList.remove('on'); }
  /* a cheer for the thing I showed: once per person per show, and only for my latest show */
  function soCheer(p, name, d) {
    if (!d || typeof d !== 'object' || typeof d.i !== 'string' || !SO.id || d.i !== SO.id || !SO.it || SO.cheers.has(p.id) || SO.cheers.size > 12) return; SO.cheers.add(p.id);
    const r = soRow(SO.it), find = soFind(SO.it); bubbleOn(p.g, find ? '👏 Nice find!' : '👏 Nice catch!'); if (p.area === G.area) AU.sfx('pop'); news(`${String(name).slice(0, 24)} cheered your ${r ? r.name : 'catch'}`, 4200);
  }
  /* who near me is holding something up right now (for the Look button, key G, and taps) */
  function soNearest() { let best = null, bd = SO.NEAR; const now = performance.now(); for (const p of peerViews.values()) { const s = p.shown; if (!s || now > s.until || p.area !== G.area || p.far || !p.g.parent) continue; const d = Math.hypot(p.g.position.x - G.px, p.g.position.z - G.pz); if (d < bd) { bd = d; best = p; } } return best; }
  let soBtn = null;
  { const bh = $('bootHint'); if (bh && bh.textContent.indexOf('Show off') < 0) bh.textContent += ' · Show off to family: T'; }
  function soTick() {
    const cs = $('cShow'); if (cs && $('catch').classList.contains('on')) { const hide = !(NET && NET.count()); if (cs.hidden !== hide) cs.hidden = hide; }
    let p = soBtn || SO.lookP || SO.last ? soNearest() : null; if (p && (G.fish || G.aim || uiOpen())) p = null; SO.lookP = p;   // nothing is looked up until somebody has shown something
    if (!p && !soBtn) return;
    if (!soBtn) { soBtn = document.createElement('button'); soBtn.type = 'button'; soBtn.id = 'soLook'; soBtn.onclick = () => { const q = SO.lookP; if (q && q.shown) soOpen(q.shown); }; document.body.appendChild(soBtn); }
    const key = p ? p.id + ':' + p.shown.i + ':' + p.shown.at : ''; if (soBtn.dataset.k !== key) { soBtn.dataset.k = key; soBtn.classList.toggle('on', !!p); if (p) soBtn.innerHTML = `<span>👀 Look</span><small>${esc(p.shown.name)}’s ${esc(soRow(p.shown).name)}</small>${TOUCH ? '' : '<b>G</b>'}`; }
  }
  /* a tap on someone who is holding something up, or on the thing itself */
  const _sov = new THREE.Vector3();
  function soTap(x, y) {
    if (uiOpen() || G.fish || G.aim) return false; const now = performance.now(), w = cv.clientWidth, h = cv.clientHeight;
    for (const p of peerViews.values()) { const s = p.shown; if (!s || now > s.until || p.area !== G.area || p.far || !p.g.parent) continue; if (Math.hypot(p.g.position.x - G.px, p.g.position.z - G.pz) > SO.NEAR + 10) continue;
      for (const dy of [1.1, 2.6]) { _sov.set(p.g.position.x, p.g.position.y + dy, p.g.position.z); const dist = _sov.distanceTo(cam.position); _sov.project(cam); if (_sov.z >= 1) continue; const r = Math.max(34, h * 1.5 / Math.max(4, dist) / Math.tan(cam.fov * Math.PI / 360) * .55); if (Math.hypot((_sov.x + 1) / 2 * w - x, (1 - _sov.y) / 2 * h - y) < r) return soOpen(s); } }
    return false;
  }

  /* ================= bait ================= */
  function useBait() {
    if (G.area !== 'island') return; if (save.bait <= 0) { toast('No bait left. Barnaby sells some.'); return; }
    const tg = G.fish ? G.fish.tg : castTarget(); if (!tg) { toast('Face the water to scatter bait.'); return; }
    save.bait--; G.baitT = 45; writeSave(); AU.sfx('splash');
    const w = Wd.waterAt(tg.x, tg.z) || tg.w;
    for (let i = 0; i < 3; i++) { const a = Math.random() * 6.28, x = tg.x + Math.cos(a) * 2.5, z = tg.z + Math.sin(a) * 2.5, ww = Wd.waterAt(x, z);
      if (ww && ww.type === w.type && ww.depth > .4) { const f = rollFish(ww.type); if (f) G.shadows.push(makeShadow(x, z, ww, f)); } }
    toast('Bait scattered. Fish are gathering… (a little luck for a short while)');
  }

  /* ================= interactions ================= */
  /* At the water, Cast comes before Talk: with a fish shadow in reach that you are roughly facing, an islander, keeper or
     visitor standing beside you does not take the action button (tapping them still talks). And a curator you are
     standing by and facing is talked to before the exhibit next to her is looked at. */
  function fishFaced() { if (G.area !== 'island' || G.interior || G.fish) return false; for (const s of G.shadows) { if (s.state !== 'swim' || s.a < .3) continue; const dx = s.x - G.px, dz = s.z - G.pz; if (Math.hypot(dx, dz) <= REACH && Math.abs(angTo(G.ry, Math.atan2(dx, dz))) < 1.1) return !!castTarget(); } return false; }
  function nearInteract() { const it = nearInteract0(); return it && it.label === 'Talk' && fishFaced() ? null : it; }
  function nearInteract0() {
    if (G.sky) return SKY_DOWN;
    { const r = G.interior, c = r && r.curator; if (c && !G.view && Math.hypot(G.px - c.x, G.pz - c.z) < 2.6 && Math.abs(angTo(G.ry, Math.atan2(c.x - G.px, c.z - G.pz))) < 1.1) return { label: 'Talk', go: talkOdalie }; }
    for (const h of X.hooks.interact) { const r = h(); if (r) return r; }
    if (G.interior) {
      const r = G.interior;
      if (r.exit && Math.hypot(G.px - r.exit.x, G.pz - r.exit.z) < r.exit.r) return { label: 'Leave', go: r.def ? () => goRoom(null) : leave };
      if (r.def) { for (const d of r.doors || []) if (Math.hypot(G.px - d.x, G.pz - d.z) < (d.r || 1.6)) return { label: d.label || 'Go through', go: () => goRoom(d.to, d.at) };
        if (r.interact) { const it = r.interact(G.px, G.pz); if (it) return it; } }
      if (r.curator && Math.hypot(G.px - r.curator.x, G.pz - r.curator.z) < 2.6) return { label: 'Talk', go: talkOdalie };
      if (r.kind === 'nook' && !r.def) {
        if (Math.hypot(G.px - r.visit.x, G.pz - r.visit.z) < 1.8) return { label: 'Visit', go: openVisit };
        const it = r.interact(G.px, G.pz, !!G.visiting); if (it) return it;
      }
      return null;
    }
    const S = Wd.SPOTS;
    if (Math.hypot(G.px - barnaby.g.position.x, G.pz - barnaby.g.position.z) < 3.2) return { label: 'Talk', go: talkBarnaby };
    if (Math.hypot(G.px - odalie.g.position.x, G.pz - odalie.g.position.z) < 2.4) return { label: 'Talk', go: talkOdalieOutside };
    if (Math.hypot(G.px - S.museum.door.x, G.pz - S.museum.door.z) < 2.4) return { label: 'Enter', go: () => X.rooms.museum ? goRoom('museum') : enter('museum') };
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
  function closeAll() { soClose(); if (G.view && window.NNTour) NNTour.close(); if (G.photo && window.NNSocial) NNSocial.closePhoto(); closeDialog(); $('panel').classList.remove('on'); if ($('catch').classList.contains('on')) { if (!$('cKeep').disabled) $('cKeep').click(); else if (!$('cRel').dataset.sure) $('cRel').click(); } }   // Esc keeps the catch; with a full bag it can ask "Sure?" but never answers it

  /* ---------- Barnaby & the shop ---------- */
  function talkBarnaby(at) {
    const who = at && at.g && at.scene ? at : barnaby, B = window.NNBuildings, canIn = who === barnaby && !!(B && B.canEnter && B.canEnter('general'));   /* at = Barnaby at his counter inside the store (shops.js); outside he asks you in, as the other keepers do */
    const n = save.bag.length + Object.values(save.pack).reduce((a, b) => a + b, 0), hot = hotToday().map(thingName).join(', ');
    const greet = chat('barnaby', n ? `Ahoy! ${n} thing${n > 1 ? 's' : ''} in your bag, I see. ` : `Ahoy there! Barnaby's General Store. `) + `Today I'm paying double for: ${hot}.`;
    const hello = () => say('Barnaby', greet, who !== barnaby ? [{ t: 'Sell', p: true, go: () => openShop('sell') }, { t: 'Bye' }] : canIn ? [{ t: 'Go inside', p: !n, go: () => B.goIn('general') }, { t: 'Sell', p: !!n, go: () => openShop('sell') }, { t: 'Bye' }] : [{ t: 'Sell', p: !!n, go: () => openShop('sell') }, { t: 'Buy', go: () => openShop('buy') }, { t: 'Bye' }], who);
    /* said once, kindly: he is the general store now, and this is where everything else went */
    if (welcomed() && !save.shopsTold) { save.shopsTold = 1; writeSave();
      const old = (save.rods || []).length > 1 || ((save.stats || {}).playSec || 0) > 5400;   /* "just as you left it" is only true, and only worth saying, to someone who knew the old shop */
      say('Barnaby', `Ahoy! A word before we trade. I’m the island’s general store: I buy your catch, and I keep bait, crab pots and the hourglass spell.\n${SHOPS_WHERE}${old ? ' Everything you own is just as you left it.' : ''}`, [{ t: 'Good to know', p: true, keep: true, go: hello }], who); return; }
    hello();
  }
  X.talkBarnaby = talkBarnaby;
  const SHOPS_WHERE = 'Rods, lures and kits are with Bramble at the Tackle Shop, clothes with Fennel at the Tailor, and furniture with Oakley at the Workshop.';
  /* Rods are sold at the Tackle Shop (shops.js) and changed there or in the Bag; the buying itself stays here, with the rod list. */
  function buyRod(i, button) { i = +i; if (!RODS[i] || save.rods.includes(i) || !meets('rod:' + i) || !wallet.pay(RODS[i].price, 'rod', button)) return false;   // short of shells or of kinds found: the row says which
    save.rods.push(i); save.rods.sort(); save.rod = i; A.setRodLook(me, i); AU.sfx('rare'); writeSave(); toast(`New rod: ${RODS[i].name}! It is in your hand, and on your Gear screen.`, 3800);
    if (window.ONLINE) ONLINE.event('rod', { name: RODS[i].name, level: i }); X.emit('bought', 'rod:' + i); return true; }
  function useRod(i) { i = +i; if (!save.rods.includes(i)) return false; save.rod = i; A.setRodLook(me, i); writeSave(); return true; }
  /* Barnaby's wanted list: one fish and two finds a day (same for everyone) fetch double */
  let hotC = null;
  function hotToday() { const d = (G.clock || clock()).day; if (hotC && hotC.d === d) return hotC.ids; const fs = FISH.filter(f => f.rarity <= 3 && !f.weather && !f.need && f.water !== 'open'), fl = Object.values(FINDS).filter(f => f.rarity <= 3 && f.kind !== 'treasure' && !f.weather);
    const ids = [fs[Math.floor(hash32(d * 211 + 1) * fs.length)], fl[Math.floor(hash32(d * 223 + 2) * fl.length)], fl[Math.floor(hash32(d * 227 + 3) * fl.length)]].filter(Boolean).map(f => f.id); hotC = { d, ids: [...new Set(ids)] }; return hotC.ids; }
  const thingName = id => (BYID[id] || FINDS[id] || { name: '?' }).name;
  /* What Barnaby pays: the row's price through NN_ECON.SELL (rarer fish and finds fetch a smaller share of their row price,
     golden x3), doubled on the wanted list, plus the size bonus. The fish and find rows themselves are never edited. */
  function price(it) { return Math.round(ECON.sellFish(BYID[it.f], it.g) * (hotToday().includes(it.f) ? ECON.SELL.hot : 1) * (X.sizeMul ? X.sizeMul(it) : 1)); }
  const findPrice = id => Math.round(FINDS[id].price * (ECON.SELL.find[FINDS[id].rarity - 1] || 1) * (hotToday().includes(id) ? ECON.SELL.hot : 1));
  /* ================= the economy: wallet, prices, needs, collections, the pinned line =================
     The contract the bank, projects, home and notebook modules build on (BUILD_API.md, "Economy"). Tables: econdata.js. */
  const soft = (fn, d) => { try { const v = fn(); return v === undefined ? d : v; } catch (e) { return d; } };   // a missing or broken module never breaks the game
  const welcomed = () => save.intro == null || save.intro >= 9;   // false while the welcome (tour.js) is still running: nothing new shows until it ends
  /* The wallet. Pocket = save.shells, exactly as before. bank.js adds savings as a second source with
     X.wallet.setSource({ savings(), take(n), put(n) }). Every sale and purchase goes through here and is announced:
     X.on('wallet', ({ kind: 'earn' | 'spend' | 'move', n, why, pocket, savings }) => ...) with the change to each. */
  let bankSrc = null;
  const whole = n => Math.max(0, Math.round(+n) || 0);
  const wallet = {
    pocket: () => save.shells,
    savings: () => bankSrc ? whole(soft(() => bankSrc.savings(), 0)) : 0,
    funds() { return save.shells + this.savings(); },
    canPay(n) { return whole(n) <= this.funds(); },
    fromSavings(n) { return Math.max(0, whole(n) - save.shells); },   // how much of this price would come out of savings
    label(n) { n = whole(n); const r = this.fromSavings(n); return `🐚 ${n.toLocaleString()}${r > 0 && this.canPay(n) ? ' <small class="fromsav">(' + r.toLocaleString() + ' from savings)</small>' : ''}`; },
    earn(n, why) { n = whole(n); if (!n) return 0; save.shells += n; X.emit('wallet', { kind: 'earn', n, why: why || '', pocket: n, savings: 0 }); writeSave(); return n; },
    spend(n, why) { n = whole(n); if (!n) return true; if (!this.canPay(n)) return false; const p = Math.min(save.shells, n), r = n - p;
      if (r > 0 && !soft(() => bankSrc.take(r) !== false, false)) return false;
      save.shells -= p; X.emit('wallet', { kind: 'spend', n, why: why || '', pocket: -p, savings: -r }); writeSave(); return true; },
    /* spend from a button: when part must come from savings the button asks once ("pay the rest from savings"), like sure() */
    pay(n, why, btn) { n = whole(n); if (!this.canPay(n)) return false; const r = this.fromSavings(n); if (r > 0 && btn && !sure(btn, `Pay 🐚 ${r.toLocaleString()} from savings?`)) return false; return this.spend(n, why); },
    /* between pocket and savings; never counts as earned or spent */
    move(n, to) { n = whole(n); if (!n || !bankSrc) return false;
      if (to === 'pocket') { if (this.savings() < n || !soft(() => bankSrc.take(n) !== false, false)) return false; save.shells += n; X.emit('wallet', { kind: 'move', n, why: 'pocket', pocket: n, savings: -n }); }
      else { if (save.shells < n || !soft(() => bankSrc.put(n) !== false, false)) return false; save.shells -= n; X.emit('wallet', { kind: 'move', n, why: 'savings', pocket: -n, savings: n }); }
      writeSave(); return true; },
    setSource(src) { bankSrc = src || null; }
  };
  /* one door for prices: X.cost('rod:2'), X.cost('pot') (the next pot), X.cost('decor:t_bowl'), X.cost('wear:hat:cap', 200) */
  const cost = (key, n) => ECON.cost(key, key === 'pot' && n == null ? save.potN : n, 'barnaby');
  const potLimit = () => projBuilt('boathouse') ? ECON.PRICES.potMaxBoathouse : ECON.PRICES.potMax;
  const projBuilt = id => !!soft(() => window.NNProjects && NNProjects.built ? NNProjects.built(id) : (save.proj.done || []).includes(id), false);
  const homeHas = id => !!soft(() => window.NNHome && NNHome.has ? NNHome.has(id) : (save.home.got || []).includes(id), false);
  const loanNow = () => whole(soft(() => window.NNBank && NNBank.loan ? NNBank.loan() : (save.bank && save.bank.loan) || 0, 0));
  const kindsFound = () => { let n = 0; for (const id in save.journal) if (BYID[id]) n++; return n; };
  const findsFound = () => { let n = 0; for (const id in save.finds) if (FINDS[id]) n++; return n; };
  const HEART_AT = [3, 8, 15, 25, 40];   // as in social.js
  const heartsOf = id => Math.max(HEART_AT.filter(h => ((save.friend || {})[id] || 0) >= h).length, Math.min(5, (save.story || {})[id] || 0));
  function owns(key) { const [a, b] = String(key).split(':');
    if (a === 'rod') return save.rods.includes(+b); if (a === 'pot') return save.potN >= +b; if (a === 'bag') return (+save.bagSize || 20) >= BAG_STEPS[+b]; if (a === 'kit') return !!(save.kit && save.kit[b]); if (a === 'lure') return (save.lures || []).includes(b);
    if (a === 'title') return (save.titles || []).includes(b); if (a === 'home') return homeHas(b); if (a === 'proj') return projBuilt(b); if (a === 'decor') return (save.decor[b] || 0) > 0; if (a === 'wear') return (save.wear || []).includes(b + ':' + String(key).split(':')[2]); return false; }
  /* Conditions a module answers for: X.needKind('lowtide', { ok: () => bool, text: () => 'low tide (the next one is in about 40 minutes)' }) */
  const needKinds = {
    alone: { ok: () => !NET || NET.count() === 0, text: () => 'the island to yourself' },
    winter: { ok: () => (G.clock || clock()).season === 3, text: () => 'winter' }
  };
  /* X.needs(key): one entry per need, { type, ok, text, short, want, have, you } with the player's own numbers */
  function needs(key) {
    const row = ECON.NEEDS[key]; if (!row) return [];
    const num = (type, want, have, text, short) => ({ type, want, have, ok: have >= want, text, short: short || text, you: have.toLocaleString() });
    return (row.needs || []).map(nd => {
      if (nd.cost || nd.shells != null) { const want = nd.cost ? cost(key) || 0 : nd.shells; return num('shells', want, wallet.funds(), `${want.toLocaleString()} shells`); }
      if (nd.kinds != null) return num('kinds', nd.kinds, kindsFound(), `${nd.kinds} kinds of fish found`, `${nd.kinds} kinds`);
      if (nd.finds != null) return num('finds', nd.finds, findsFound(), `${nd.finds} kinds of finds found`, `${nd.finds} finds`);
      if (nd.caught != null) return num('caught', nd.caught, save.stats.caught || 0, `${nd.caught} fish caught`);
      if (nd.hearts != null) { const have = nd.who ? heartsOf(nd.who) : Math.max(0, ...VILLAGERS.map(v => heartsOf(v.id))); return num('hearts', nd.hearts, have, `${nd.hearts} hearts${nd.who ? ' with ' + (VILLAGERS.find(v => v.id === nd.who) || { name: nd.who }).name : ' with an islander'}`, `${nd.hearts} hearts`); }
      if (nd.has) { const t = 'the ' + ((ECON.NEEDS[nd.has] || {}).name || nd.has); return { type: 'has', key: nd.has, ok: owns(nd.has), text: t, short: t, pre: true }; }
      if (nd.proj) { const t = `the ${(ECON.proj(nd.proj) || { name: nd.proj }).name} built`; return { type: 'proj', key: nd.proj, ok: projBuilt(nd.proj), text: t, short: t, pre: true }; }
      if (nd.home) { const t = `the ${(ECON.step(nd.home) || { name: nd.home }).name.toLowerCase()}`; return { type: 'home', key: nd.home, ok: homeHas(nd.home), text: t, short: t, pre: true }; }
      if (nd.book) { const owed = loanNow(); return { type: 'book', ok: owed <= 0, want: 0, have: owed, text: 'your home book clear', short: 'a clear home book', you: owed > 0 ? owed.toLocaleString() + ' left to pay' : null }; }
      if (nd.when) { const k = needKinds[nd.when], t = k ? String(soft(() => k.text(), nd.when)) : ''; return { type: 'when', key: nd.when, ok: k ? !!soft(() => k.ok(), true) : true, text: t, short: t, pre: !t }; }
      return { type: '?', ok: true, text: '', short: '', pre: true };
    });
  }
  const meets = key => needs(key).every(n => n.ok);
  const listWords = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
  /* X.needText(key): "9,000 shells and 40 kinds of fish found (you: 4,200 and 31)". Things already owned or built drop out
     of the sentence; { short: true } gives the notebook's shorter wording; '' when the row needs nothing more to be said. */
  function needText(key, o) {
    const all = needs(key), rows = all.filter(n => n.text && !(n.pre && n.ok)); if (!rows.length) return '';
    const words = listWords(rows.map(n => o && o.short ? n.short : n.text)), mine = rows.filter(n => n.you != null);
    if (!mine.length || (o && o.plain)) return words;
    return `${words} (${mine.length === 1 && mine[0].type === 'shells' ? 'you have ' + mine[0].you : 'you: ' + listWords(mine.map(n => n.you))})`;
  }
  /* Collections: X.coll('w_river') = { id, name, short, group, n, total, pip (0..5 reached), paid (pips already rewarded),
     next (found needed for the next pip, or null), more (how many more kinds that is) }. Counted from the save each time. */
  const lineIds = {};
  function coll(id) {
    const line = ECON.line(id); if (!line) return null; const c = line.count, ids = c.shop ? ECON.lineIds(line) : lineIds[id] || (lineIds[id] = ECON.lineIds(line)); let n = 0;   // a shop's line is counted afresh: pieces are added to shops over time
    if (c.fish) { for (const i of ids) if (save.journal[i]) n++; } else if (c.find) { for (const i of ids) if (save.finds[i]) n++; }
    else if (c.gold) { for (const i of ids) if (save.journal[i] && save.journal[i].gold) n++; } else if (c.medal) { if (X.medalOf) for (const i of ids) if (save.journal[i] && X.medalOf(i)) n++; }
    else if (c.shop) { for (const i of ids) if (owns(i)) n++; }
    const total = ids.length; let pip = 0; while (pip < 5 && n >= ECON.pipAt(total, pip)) pip++;
    const next = pip < 5 ? ECON.pipAt(total, pip) : null;
    return { id, name: line.name, short: line.short, group: line.group, n, total, pip, paid: (save.coll && save.coll[id]) || 0, next, more: next == null ? 0 : next - n };
  }
  const collAll = () => ECON.COLLECTIONS.lines.map(l => coll(l.id));
  const collOfFish = id => { const f = BYID[id]; return f ? coll('w_' + f.water) : null; };
  /* Family rows from the hub's boards, never throwing; [] standalone or offline. Each row carries `me` for my own. */
  const famRows = async fn => { if (!window.ONLINE || !ONLINE[fn]) return []; try { const me = ONLINE.myId && ONLINE.myId(); return ((await ONLINE[fn]()) || []).map(r => Object.assign({ me: r.user_id === me }, r)); } catch (e) { return []; } };
  const family = { proj: () => famRows('projRows'), fund: () => famRows('fundRows'), seals: () => famRows('sealRows') };

  /* The pinned line: one quiet line under the corner map for the one goal the player pinned. notebook.js drives it:
     X.pin.set('Bamboo Rod: 800 of 2,400 shells') (or '' to clear), X.pin.onTap(fn). It shows only on the open island, after the
     welcome, never over a fight, a close-up, a panel, the big map or photo mode; it dims after six seconds and
     brightens for four when its text changes. */
  const pinEl = $('pin'); let pinText = '', pinTap = null, pinLit = 0, pinOn = false;
  const pin = {
    set(text) { text = String(text == null ? '' : text); if (text === pinText) return; const had = !!pinText; pinText = text; if (pinEl) pinEl.textContent = text; pinLit = performance.now() + (had ? 4000 : 6000); },
    get: () => pinText, onTap(fn) { pinTap = fn; }, shown: () => pinOn, el: pinEl
  };
  if (pinEl) pinEl.onclick = () => { AU.sfx('ui'); pinLit = performance.now() + 4000; if (pinTap) soft(() => pinTap(), 0); else openMenu('notebook'); };
  function updatePin() {
    if (!pinEl || (!pinText && !pinOn)) return; const F = G.fish;
    const on = !!pinText && G.started && welcomed() && G.area === 'island' && !G.guide && !(F && (F.state === 'reel' || F.state === 'bite')) && !G.aim && !uiOpen();
    if (on !== pinOn) { pinOn = on; pinEl.classList.toggle('on', on); document.body.classList.toggle('pinned', on); if (on) pinLit = Math.max(pinLit, performance.now() + 2500); }
    if (on) pinEl.classList.toggle('dim', performance.now() > pinLit);
  }

  /* NN_DEBUG.econSim(opts): what a hooked fish and a find are worth, measured through the real code: rollFishAt (the same
     weights as rollFish), rollSize, the size bonus, the selling curve, and how often a fight is lost (the fight bot,
     an ordinary player). Clocks are drawn by how long each day part lasts and how likely each weather is in each season.
     opts: n (rolls per water and rod, 10,000), rods, waters, fights (bot fights per rarity and rod, 200), skill,
     sell (a curve to try instead of NN_ECON.SELL), relaxed / focused (hooks an hour: assumptions, 35 and 60),
     bugCatch (share of bugs netted by rarity: an assumption), quiet (do not print). Not left out: bait, a buddy, lures,
     the wanted list and the legend of the week are all off, so this is plain everyday fishing. */
  function econSim(o) {
    o = o || {}; const n = o.n || 10000, rodsL = o.rods || [0, 1, 2, 3], waters = o.waters || Object.keys(INFO.waters), skill = o.skill || 'ordinary', cur = o.sell || ECON.SELL, OLD = { rar: [1, 1, 1, 1, 1], find: [1, 1, 1, 1, 1], gold: 5 };
    const bot = o.loss || reelBot({ n: o.fights || 200, skills: [skill] }), land = rod => [1, 2, 3, 4, 5].map(r => { let x = null; for (let k = rod; k >= 0 && !x; k--) x = bot[`${skill} r${r} rod${k}`]; return x ? 1 - x.lost / 100 : .5; });
    const HOURS = { morning: 5, day: 7, evening: 4, night: 8 }, clocks = []; let cw = 0;
    for (let season = 0; season < 4; season++) for (const part of PARTS) for (const [weather, w] of Object.entries(WX_TABLE[season])) { cw += HOURS[part] * w; clocks.push({ c: { season, part, weather, day: 0, hour: 12, dayOfSeason: 2 }, at: cw }); }
    const anyClock = () => { const r = Math.random() * cw; for (const q of clocks) if (r <= q.at) return q.c; return clocks[0].c; };
    const keep = { baitT: G.baitT, ev: G.ev }; G.baitT = 0; G.ev = Object.assign({}, G.ev, { legend: null, goldMul: 1 });
    const fish = {}, t0 = performance.now(), PLAIN = { plain: true };
    try {
      for (const rod of rodsL) { const L = land(rod), row = fish['rod' + rod] = {};
        for (const w of waters) { const sts = Object.keys(STRETCH[w] || {}); if (!sts.length) sts.push(null);
          let hooks = 0, now = 0, was = 0, got = 0, rare = 0;
          for (let i = 0; i < n; i++) { const f = rollFishAt(w, sts[i % sts.length], anyClock(), rod, PLAIN); if (!f) continue; hooks++; if (f.rarity >= 3) rare++;
            if (Math.random() >= L[f.rarity - 1]) continue; got++;
            const gold = Math.random() < 1 / 55, size = X.sizeMul ? X.sizeMul({ f: f.id, cm: rollSize(f), g: gold ? 1 : 0 }) : 1;
            now += f.price * cur.rar[f.rarity - 1] * (gold ? cur.gold : 1) * size; was += f.price * (gold ? OLD.gold : 1) * size; }
          row[w] = { per100: hooks ? Math.round(now / hooks * 100) : 0, was100: hooks ? Math.round(was / hooks * 100) : 0, landed: hooks ? Math.round(got / hooks * 100) : 0, rare: hooks ? Math.round(rare / hooks * 100) : 0, empty: Math.round((n - hooks) / n * 100) }; } }
    } finally { G.baitT = keep.baitT; G.ev = keep.ev; }
    /* finds: finds.js keeps its weights to itself, so these come from the data with the same rarity weights (60 / 25 / 10 / 4 / 1.2) */
    const W8 = [60, 25, 10, 4, 1.2], bugCatch = o.bugCatch || [.9, .8, .7, .55, .45], finds = {}, out = (f, c) => f.seasons.includes(c.season) && (f.parts === 'any' || f.parts.includes(c.part)) && (!f.weather || f.weather.includes(c.weather));
    for (const kind of ['shell', 'bug', 'creature', 'treasure']) { const all = Object.values(FINDS).filter(f => f.kind === kind); let now = 0, was = 0, m = 0; const nf = Math.round(n / 2);
      for (let i = 0; i < nf; i++) { const c = anyClock(), list = all.filter(f => out(f, c)); if (!list.length) continue; let tot = 0; for (const f of list) tot += W8[f.rarity - 1]; let r = Math.random() * tot, f = list[0]; for (const x of list) { r -= W8[x.rarity - 1]; if (r <= 0) { f = x; break; } }
        m++; if (kind === 'bug' && Math.random() >= bugCatch[f.rarity - 1]) continue; now += f.price * cur.find[f.rarity - 1]; was += f.price; }
      finds[kind] = { per100: m ? Math.round(now / m * 100) : 0, was100: m ? Math.round(was / m * 100) : 0 }; }
    /* three sample players, with the pace as a stated assumption */
    const relaxed = o.relaxed || 35, focused = o.focused || 60, avg = (rod, ws, k) => { const r = fish['rod' + rod]; if (!r) return 0; const a = ws.filter(w => r[w] && r[w].per100); return a.length ? a.reduce((s, w) => s + r[w][k], 0) / a.length / 100 : 0; };
    const who = [['new: Willow Rod; pond, river, sea', 0, ['pond', 'river', 'sea'], 300], ['mid: Bamboo Rod; every water', 1, waters, 800], ['late: Moonwood Rod; deep, cave, open sea', 3, ['deep', 'cave', 'open'], 1000]], players = {};
    for (const [name, rod, ws, extras] of who) { const a = avg(rod, ws, 'per100'), b = avg(rod, ws, 'was100'); if (!a) continue; players[name] = { perHook: Math.round(a), wasPerHook: Math.round(b), relaxed: Math.round(a * relaxed + extras), focused: Math.round(a * focused + extras), wasRelaxed: Math.round(b * relaxed + extras), wasFocused: Math.round(b * focused + extras) }; }
    const p0 = players[who[0][0]], rod1 = ECON.cost('rod:1'), start = fresh().shells + ECON.GIFTS.welcome.shells;
    const res = { fish, finds, players, firstRod: p0 ? { price: rod1, startsWith: start, minutesRelaxed: Math.round((rod1 - start) / p0.relaxed * 60), minutesFocused: Math.round((rod1 - start) / p0.focused * 60) } : null,
      assumed: { hooksAnHour: { relaxed, focused }, extrasAnHour: { new: 300, mid: 800, late: 1000 }, bugCatch, skill, golden: '1 in 55', loss: rodsL.map(rod => land(rod).map(x => Math.round((1 - x) * 100))) }, ms: Math.round(performance.now() - t0) };
    if (!o.quiet && console.table) { console.log('shells per 100 hooks (per100 = with the curve tried, was100 = before the economy stage)'); for (const k in fish) { console.log(k); console.table(fish[k]); } console.log('shells per 100 finds'); console.table(finds); console.table(players); console.log(JSON.stringify(res.firstRod), JSON.stringify(res.assumed)); }
    return res;
  }
  const fishName = it => (it.g ? '✨ Golden ' : '') + BYID[it.f].name;
  /* Fish worth a second thought before they leave the bag: golden ones, rare ones, and kinds the museum still needs. */
  function famNeeds(id) { const T = window.NNTown, F = T && T.fam && T.fam(); return !!(F && F.rows.length && !F.ids.has(id) && !save.famGiven.includes(id)); }   /* true once the family's list is in and nobody has given this kind to the family aquarium */
  X.famNeeds = famNeeds;
  function careWhy(it, rare) { const f = BYID[it.f], w = []; if (it.g) w.push('golden'); if (rare && f.rarity >= 3) w.push(RAR[f.rarity - 1].toLowerCase()); if (!save.museum.includes(it.f)) w.push('new to the museum'); if (famNeeds(it.f)) w.push('new to the family aquarium'); return w; }
  /* A button that asks once more: the first tap turns it into the question for a few seconds, the second tap does it. */
  function sure(b, text) { if (b.dataset.sure) return true; const old = b.innerHTML; b.dataset.sure = 1; b.classList.add('sure'); b.textContent = text; AU.sfx('ui');
    setTimeout(() => { if (b.dataset.sure) { delete b.dataset.sure; b.classList.remove('sure'); b.innerHTML = old; } }, 4500); return false; }
  /* What "Sell all" leaves in the bag: every golden fish, and one (plain) of each kind the museum still needs. */
  function keepers() { const keep = new Set(), seen = new Set(); save.bag.forEach((it, i) => { if (it.g) keep.add(i); else if (!save.museum.includes(it.f) && !seen.has(it.f)) { seen.add(it.f); keep.add(i); } }); return keep; }
  const plainFirst = id => { const i = save.bag.findIndex(it => it.f === id && !it.g); return i >= 0 ? i : save.bag.findIndex(it => it.f === id); };   // never hand over a golden fish while a plain one would do
  /* what the store room (shops.js) shows on its price cards and name card: the same numbers the Buy screen uses */
  const STORE_ONE = { bait: 'The bait barrel', pot: 'Crab pots', spell: 'The Hourglass Spell', bag: 'Bags' };
  /* the next bigger bag Barnaby has for you, or null when yours is the biggest (prices and needs: econdata.js 'bag:1', 'bag:2') */
  function bagNext() { const cur = +save.bagSize >= 40 ? 2 : +save.bagSize >= 30 ? 1 : 0; if (cur >= BAG_STEPS.length - 1) return null; const key = 'bag:' + (cur + 1), c = ECON.cost(key, null, 'barnaby'); return c == null ? null : { key, cost: c, size: BAG_STEPS[cur + 1], name: (ECON.NEEDS[key] || {}).name || 'Bigger bag' }; }
  function storeInfo() { const potMax = potLimit(), potKey = 'pot:' + (save.potN + 1), c = G.clock || clock();
    return { bait: BAIT_PRICE, bait5: BAIT5_PRICE, spell: SPELL_PRICE, have: save.bait, alone: NET ? (NET.countAll ? NET.countAll() : NET.count()) === 0 : true, away: !!(NET && NET.countAll && NET.countAll() > 0 && NET.count() === 0), next: PART_NAME[partOf((c.hour + msToNextPart(c) / DAY_MS * 24) % 24)],
      potN: save.potN, potMax, potCost: save.potN < potMax ? X.cost(potKey) : null, potNeed: save.potN >= potMax && ECON.NEEDS[potKey] && !meets(potKey) ? needText(potKey) : '', where: SHOPS_WHERE, bagSize: bagSize(), bagNext: bagNext() }; }
  X.storeInfo = storeInfo;
  /* openShop('sell' | 'buy') is the whole store; openShop('buy', 'bait' | 'pot' | 'spell') is one thing from the Buy screen, for the store room */
  function openShop(tab, only) {
    if (!STORE_ONE[only]) only = null;
    openPanel(only ? STORE_ONE[only] : 'Barnaby’s General Store', only ? null : [['sell', 'Sell'], ['buy', 'Buy']], tab === 'sell' && !only ? 'sell' : 'buy', t => {
      if (t === 'sell' && window.NNBag && NNBag.sellHTML) return NNBag.sellHTML();
      if (t === 'sell') {
        const extra = `<p class="small">🔥 <b>Wanted today, double price:</b> ${hotToday().map(thingName).join(', ')}${hotToday().map(id => homeLine(id, true)).filter(Boolean).map(t => `<br><span class="dim">${t}</span>`).join('')}</p>` + (window.NNFinds ? NNFinds.sellHTML() : '');
        if (!save.bag.length) return (extra ? '' : '<p>Your bag is empty. Go catch something!</p>') + extra;
        const keep = keepers(), spare = save.bag.length - keep.size, total = save.bag.reduce((a, it, i) => a + (keep.has(i) ? 0 : price(it)), 0);
        return extra + `<div class="btns" style="justify-content:space-between;align-items:center;margin:0 0 10px"><b>${bagUsed()}/${BAG_MAX} in bag</b><button class="btn p" data-sellall ${spare ? '' : 'disabled'}>${spare ? `Sell ${keep.size ? 'the other ' + spare : 'all'} · 🐚 ${total.toLocaleString()}` : 'Nothing spare to sell'}</button></div>` +
          (keep.size ? `<p class="small keepnote">🧺 That keeps <b>${keep.size}</b> for you: golden fish, and one of each kind the museum still needs.<br><button class="btn" data-sellevery style="margin-top:6px">Sell everything, those too · 🐚 ${save.bag.reduce((a, it) => a + price(it), 0).toLocaleString()}</button></p>` : '') +
          save.bag.map((it, i) => `<div class="row">${portraitTag(it.f, 72, it.g)}<div class="grow"><b>${fishName(it)}</b><small>${it.cm} cm${save.museum.includes(it.f) ? '' : ' · 🏛️ museum needs one'}${famNeeds(it.f) ? ' · 🐠 aquarium needs one' : ''}${hotToday().includes(it.f) ? ' · 🔥 wanted' : ''}${X.sizeNote ? X.sizeNote(it) : ''}</small></div><button class="btn" data-sell="${i}">🐚 ${price(it).toLocaleString()}</button></div>`).join('');
      }
      const { alone, away, next, potMax, potCost, potNeed } = storeInfo();
      const payBtn = (attr, cost, label, ok, cls) => `<button class="btn${cls || ''}" ${attr} ${ok === false || !wallet.canPay(cost) ? 'disabled' : ''}>${label || ''}${wallet.label(cost)}</button>`;
      const rows = { bait: `<div class="row"><div class="grow"><b>Wriggly bait</b><small>Scatter near the water: draws a few fish and gives a little luck for a short while. You have ${save.bait}.</small></div>${payBtn('data-bait="1"', BAIT_PRICE, '1 · ')}${payBtn('data-bait="5"', BAIT5_PRICE, '5 · ')}</div>`,
        pot: `<div class="row"><div class="grow"><b>Crab pot</b><small>Drop it in any water, come back in a while and see what crawled in. You own ${save.potN} of ${potMax}.${potNeed ? `<span class="need">More pots need ${potNeed}.</span>` : ''}</small></div>${potCost == null ? `<span class="tag2">Got ${save.potN}</span>` : payBtn('data-pot', potCost)}</div>`,
        bag: (() => { const nx = bagNext(); return `<div class="row"><div class="grow"><b>${nx ? nx.name : 'Your bag'}</b><small>${nx ? `Room for ${nx.size} things instead of ${BAG_STEPS[BAG_STEPS.indexOf(nx.size) - 1]}: fish, stacks of finds, packed clothes and maps.${meets(nx.key) ? '' : `<span class="need">Needs ${needText(nx.key)}.</span>`}` : `The biggest bag there is: it holds ${bagSize()}. Anything more lives in your Storage Chest at home.`}</small></div>${nx ? payBtn('data-bagbuy', nx.cost, '', meets(nx.key), ' p') : '<span class="tag2">Biggest</span>'}</div>`; })(),
        spell: `<div class="row"><div class="grow"><b>Hourglass Spell</b><small>${alone ? `Skip ahead to ${next}. Only works when you're alone on the island.` : away ? 'The spell won\u2019t take while family are on the island, even when they have only stepped away for a moment (a locked phone still counts): it would be undone the moment they came back.' : 'The spell won\u2019t take while family are on the island.'}</small></div>${payBtn('data-spell', SPELL_PRICE, '', alone)}</div>` };
      if (only) return `<div class="gsone gs-${only}">${rows[only]}</div>`;
      return `<div class="sec">Bait</div>${rows.bait}
        ${rows.pot}
        <div class="sec">Bags</div>${rows.bag}
        <div class="sec">Magic</div>${rows.spell}
        <p class="small dim gswhere">${SHOPS_WHERE}</p>`;
    }, (e, rerender) => {
      if (window.NNBag && NNBag.sellClick && NNBag.sellClick(e, rerender)) return;
      const d = e.target.closest('button'); if (!d) return; const ds = d.dataset;
      if (ds.bagbuy !== undefined) { const nx = bagNext(); if (!nx || !meets(nx.key) || !wallet.pay(nx.cost, 'bag', d)) return; save.bagSize = nx.size; AU.sfx('rare'); writeSave(); X.emit('bought', nx.key); rerender(); toast(`${nx.name}! Your bag now holds ${bagSize()}.`, 3600); return; }
      if (ds.pot !== undefined) { if (save.potN >= potLimit() || !wallet.pay(X.cost('pot:' + (save.potN + 1)), 'pot', d)) return; save.potN++; AU.sfx('coin'); writeSave(); rerender(); toast('A crab pot! Face any water and tap the 🧺 button to drop it. It is on your Gear screen.', 4000); return; }
      if (ds.fsell !== undefined || ds.fsellall !== undefined) { NNFinds.sell(ds.fsell); rerender(); return; }
      if (ds.sell !== undefined) { const it = save.bag[+ds.sell]; if (!it) return; const why = careWhy(it); if (why.length && !sure(d, `Sell? It\u2019s ${why.join(' and ')}`)) return;
        save.bag.splice(+ds.sell, 1); wallet.earn(price(it), 'sell'); AU.sfx('coin'); writeSave(); rerender(); return; }
      if (ds.sellevery !== undefined) { const n = save.bag.length, tot = save.bag.reduce((a, it) => a + price(it), 0); if (!n) return; const gold = save.bag.filter(it => it.g).length;
        if (!sure(d, `Sell all ${n}${gold ? ', ' + gold + ' golden included' : ''}? Tap again`)) return;
        save.bag = []; wallet.earn(tot, 'sell'); AU.sfx('coin'); writeSave(); rerender(); toast(`Sold all ${n} for 🐚 ${tot.toLocaleString()}.`, 3600); return; }
      if (ds.sellall !== undefined) { const keep = keepers(), n = save.bag.length - keep.size, tot = save.bag.reduce((a, it, i) => a + (keep.has(i) ? 0 : price(it)), 0); if (!n) return;
        if (!sure(d, `Sell ${n} fish for 🐚 ${tot.toLocaleString()}?`)) return;
        save.bag = save.bag.filter((it, i) => keep.has(i)); wallet.earn(tot, 'sell'); AU.sfx('coin'); writeSave(); rerender(); toast(`Sold ${n} for 🐚 ${tot.toLocaleString()}.${keep.size ? ` Kept ${keep.size}: golden, or new to the museum.` : ''}`, 3600); return; }
      if (ds.bait) { const n = +ds.bait === 5 ? 5 : 1; if (!wallet.pay(n === 5 ? BAIT5_PRICE : BAIT_PRICE, 'bait', d)) return; save.bait += n; AU.sfx('coin'); writeSave(); rerender(); return; }
      if (ds.spell !== undefined) { if (!storeInfo().alone) { toast('The spell won\u2019t take while family are on the island, even ones who have only stepped away for a moment.', 4200); rerender(); return; } if (!wallet.pay(SPELL_PRICE, 'spell', d)) return; const c = clock(); save.clockOffset = (save.clockOffset || 0) + msToNextPart(c); offsetLive = save.clockOffset; writeSave(); AU.sfx('chime'); closeAll();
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
    if (!all) { say('Odalie', chat('odalieIn', save.museum.length >= FISH.length && save.museumF.length >= nF ? 'The collection is complete. Simply marvellous. Thank you, truly.' : `We have ${save.museum.length} of ${FISH.length} fish and ${save.museumF.length} of ${nF} curiosities: shells, bugs, sea creatures and treasures. Bring me anything we don't have yet!`) + (storeNeeds() ? `\n📦 ${storeNeeds() === 1 ? 'One thing' : storeNeeds() + ' things'} in your storage at home would be new to us, whenever you care to fetch ${storeNeeds() === 1 ? 'it' : 'them'}.` : ''), [{ t: 'Take the tour', p: true, go: tour }, { t: 'Fish journal', go: () => openJournal() }, { t: 'Bye' }], (G.interior && G.interior.npc) || odalieIn); return; }
    say('Odalie', chat('odalieIn', `Ooh, you have ${all === 1 ? 'something' : all + ' things'} we don't have yet!`), [{ t: 'Donate', p: true, go: () => openDonate() }, { t: 'Take the tour', go: tour }, { t: 'Not now' }], (G.interior && G.interior.npc) || odalieIn);
  }
  function openDonate() {
    openPanel('Donate to the museum', null, null, () => { const ids = [...new Set(save.bag.filter(it => !save.museum.includes(it.f)).map(it => it.f))], fids = Object.keys(save.pack).filter(id => !save.museumF.includes(id));
      return (ids.map(id => { const og = !!save.bag[plainFirst(id)].g; return `<div class="row">${portraitTag(id, 72, og)}<div class="grow"><b>${og ? '✨ Golden ' : ''}${BYID[id].name}</b><small>${INFO.waters[BYID[id].water]} · ${RAR[BYID[id].rarity - 1]}${og ? ' · your only one is golden' : ''}</small></div><button class="btn p" data-don="${id}">Donate</button></div>`; }).join('') +
        fids.map(id => `<div class="row">${findTag(id, 56)}<div class="grow"><b>${FINDS[id].name}</b><small>${NN_FINDINFO.kinds[FINDS[id].kind]} · ${RAR[FINDS[id].rarity - 1]}</small></div><button class="btn p" data-donf="${id}">Donate</button></div>`).join('')) || '<p>All donated. Thank you!</p>'; },
      (e, rerender) => { const b = e.target.closest('[data-don],[data-donf]'); if (!b) return; if (b.dataset.don) { const i = plainFirst(b.dataset.don); if (i >= 0 && save.bag[i].g && !sure(b, 'Give your golden one?')) return; donate(b.dataset.don); } else donateF(b.dataset.donf); });
  }
  function donateF(id) {
    if (!save.pack[id] || save.museumF.includes(id)) return; const f = FINDS[id];
    if (--save.pack[id] <= 0) delete save.pack[id]; save.museumF.push(id); writeSave(); X.emit('donated'); AU.sfx('donate'); museumRoom && museumRoom.setFinds(save.museumF, FINDS); X.emit('museum');
    const kindAll = Object.values(FINDS).filter(x => x.kind === f.kind), done = kindAll.every(x => save.museumF.includes(x.id));
    if (window.ONLINE) ONLINE.event('donate', { count: save.museum.length + save.museumF.length, wing: done ? NN_FINDINFO.kinds[f.kind] : null, total: FISH.length + Object.keys(FINDS).length });
    if (save.museum.length + save.museumF.length >= 60 && !save.gifts.bust) { save.gifts.bust = 1; setTimeout(() => X.giveDecor('f_museum_bust'), 2500); }
    const more = save.bag.some(it => !save.museum.includes(it.f)) || Object.keys(save.pack).some(k => !save.museumF.includes(k));
    closeAll(); say('Odalie', `The ${f.name}! ${f.fact}${done ? ` And that completes our ${NN_FINDINFO.kinds[f.kind]} cabinet!` : ''}`, more ? [{ t: 'Donate more', p: true, go: openDonate }, { t: 'Lovely' }] : [{ t: 'Lovely', p: true }], (G.interior && G.interior.npc) || odalieIn);
  }
  function donate(id) {
    const i = plainFirst(id); if (i < 0 || save.museum.includes(id)) return;
    save.bag.splice(i, 1); save.museum.push(id); writeSave(); X.emit('donated'); AU.sfx('donate');
    const f = BYID[id]; museumRoom && museumRoom.setFish(save.museum, BYID); X.emit('museum');
    const wingTotal = FISH.filter(x => x.water === f.water).length, wingHave = save.museum.filter(x => BYID[x].water === f.water).length;
    if (window.ONLINE) ONLINE.event('donate', { fish: f, count: save.museum.length + save.museumF.length, wing: wingHave === wingTotal ? INFO.waters[f.water] : null, total: FISH.length + Object.keys(FINDS).length });
    if (save.museum.length + save.museumF.length >= 60 && !save.gifts.bust) { save.gifts.bust = 1; setTimeout(() => X.giveDecor('f_museum_bust'), 2500); }
    const more = save.bag.some(it => !save.museum.includes(it.f)) || Object.keys(save.pack).some(k => !save.museumF.includes(k));
    closeAll(); say('Odalie', `The ${f.name}! ${f.fact}${wingHave === wingTotal ? ` And that completes the ${INFO.waters[f.water]} wing!` : ''}`, more ? [{ t: 'Donate more', p: true, go: openDonate }, { t: 'Lovely' }] : [{ t: 'Lovely', p: true }], (G.interior && G.interior.npc) || odalieIn);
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
  /* things kept in home storage are never taken or counted by anyone who asks for something: a kind line says one is there to fetch */
  const inStore = id => soft(() => (window.NNBag && NNBag.has ? NNBag.has(id) : 0), 0), storeHint = id => inStore(id) ? '\n📦 You have one in your storage at home.' : '';
  function storeNeeds() { const q = save.store; if (!q) return 0; const ids = new Set(); for (const a of q.f || []) if (a && BYID[a[0]] && !save.museum.includes(a[0])) ids.add(a[0]); for (const id in q.p || {}) if (FINDS[id] && !save.museumF.includes(id)) ids.add(id); return ids.size; }
  function talkVillager(n) {
    const v = n.v; if (window.NNSocial && NNSocial.meet(v, n)) return; const hi = chat(v.id, v.hello);
    const vn = window.NNSocial ? `${v.name} ${NNSocial.heartStr(v.id)}` : v.name, tipTx = window.NNSocial ? NNSocial.tip(v) : '';
    const r = requestFor(v); if (!r) { say(vn, hi + tipTx, [], n); return; }
    if (FINDS[r.f]) { const f = FINDS[r.f], reward = Math.round(f.price * ECON.GIFTS.favourFind.mul + ECON.GIFTS.favourFind.add);
      if (r.done) { say(vn, `Thank you again for the ${f.name}! It\u2019s on my windowsill.`, [{ t: 'OK', p: true }, { t: 'Gift set', go: () => openSet(v) }], n); return; }
      if (save.pack[r.f]) { say(vn, `Is that a ${f.name}?! I\u2019ve been hoping for one! Could I have it? I\u2019ll give you 🐚 ${reward}, some bait and a little gift.`, [{ t: 'Give it', p: true, go: () => { if (--save.pack[r.f] <= 0) delete save.pack[r.f]; wallet.earn(reward, 'favour'); save.bait += ECON.GIFTS.favourBait; r.done = true; writeSave(); AU.sfx('coin'); setGift(v, n); } }, { t: 'Not yet' }], n); return; }
      say(vn, `${hi} I\u2019d love a ${f.name}. Look ${window.NNFinds ? NNFinds.whereText(f) + (NNFinds.homeOf && NNFinds.homeOf(f.id) && !NNFinds.whereText(f).includes(NNFinds.homeOf(f.id)) ? ' (' + NNFinds.homeOf(f.id) + ')' : '') : 'around the island'}.${storeHint(r.f)}${tipTx}`, [{ t: 'OK', p: true }, { t: 'Gift set', go: () => openSet(v) }], n); return; }
    const f = BYID[r.f]; if (!f) { delete save.requests[v.id]; say(vn, hi, [], n); return; }
    if (r.done) { say(vn, `Thank you again for the ${f.name}! ${v.kind === 'turtle' ? 'Slow and steady, friend.' : 'You\u2019re the best!'}`, [{ t: 'OK', p: true }, { t: 'Gift set', go: () => openSet(v) }], n); return; }
    const has = plainFirst(r.f);
    if (has >= 0) { const reward = Math.round(f.price * ECON.GIFTS.favourFish.mul + ECON.GIFTS.favourFish.add), og = !!save.bag[has].g;
      say(vn, `Is that a ${f.name}?! I've been hoping for one! Could I have it? I'll give you 🐚 ${reward}, some bait and a little gift.${og ? '\n(Your only one is a golden one. A plain one would make me just as happy!)' : ''}`, [{ t: og ? 'Give my golden one' : 'Give it', p: !og, go: () => { const k = plainFirst(r.f); if (k < 0) return; save.bag.splice(k, 1); wallet.earn(reward, 'favour'); save.bait += ECON.GIFTS.favourBait; r.done = true; writeSave(); AU.sfx('coin'); setGift(v, n); } }, { t: 'Not yet' }], n);
      return; }
    say(vn, `${hi} I'd love a ${f.name}. I hear they turn up ${whenHint(f)}.${storeHint(r.f)}${tipTx}`, [{ t: 'OK', p: true }, { t: 'Gift set', go: () => openSet(v) }], n);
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
    if (!s || !left.length) { wallet.earn(ECON.GIFTS.favourSetDone, 'gift'); writeSave(); say(v.name, `Yay! Thank you thank you! You already have everything I make, so here are some extra shells. 🐚 ${ECON.GIFTS.favourSetDone}`, [], n); return; }
    const p = left[Math.floor(Math.random() * left.length)]; save.setGot.push(p.k);
    if (p.hat) { if (!save.wear.includes(p.k)) save.wear.push(p.k); } else save.decor[p.decor] = (save.decor[p.decor] || 0) + 1;
    const done = left.length === 1; if (done) wallet.earn(ECON.GIFTS.setWhole, 'gift'); writeSave(); AU.sfx('rare');
    if (done && window.ONLINE) ONLINE.event('set', { who: v.name, set: s.name });
    say(v.name, `Yay! Thank you thank you! I ${p.hat ? 'made' : 'saved'} this for you: ${/^[AEIOU]/.test(p.name) ? 'an' : 'a'} ${p.name}! ${p.hat ? 'It is waiting in your closet.' : 'It\u2019s waiting in your nook.'}\n${done ? `🎉 That\u2019s my whole ${s.name} set! Here are 🐚 ${ECON.GIFTS.setWhole} too.` : `That\u2019s ${all.length - left.length + 1} of ${all.length} from my ${s.name} set. Bring what I ask for tomorrow and there\u2019ll be another.`}`, [{ t: 'Thank you!', p: true }, { t: 'See the set', go: () => openSet(v) }], n);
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
    return `<div class="detail">${portraitTag(tf.id, 180)}<div class="info"><b style="font-size:20px">Biggest ${tf.name}</b><br>Find it ${whenHint(tf)}.${homeLine(tf.id) ? ' ' + homeLine(tf.id) : ''}<br>Your best: <b>${mine ? mine + ' cm' : 'none yet'}</b><br><small>Ends in ${days} day${days === 1 ? '' : 's'}.</small></div></div><div class="sec">Family standings</div><div id="tBoard">${window.ONLINE ? 'Loading…' : '<p class="dim">Play from Hearthside to compete with family.</p>'}</div>`;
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
    $('pTitle').textContent = title; const tb = $('pTabs'); tb.innerHTML = ''; $('panel').classList.remove('menu5', 'shop', 'shopitem');
    let cur = tab; X.cur = { title, tab: cur };
    const rerender = () => { X.cur.tab = cur; $('pBody').innerHTML = render(cur); paintPortraits($('pBody')); $('shells').textContent = '🐚 ' + save.shells.toLocaleString(); };
    if (tabs) tabs.forEach(([k, n]) => { const b = document.createElement('button'); b.textContent = n; b.classList.toggle('on', k === cur); b.onclick = () => { cur = k; tb.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); AU.sfx('ui'); rerender(); }; tb.appendChild(b); });
    rerender(); $('pBody').onclick = e => onclick(e, rerender); X.rerender = rerender; $('panel').classList.add('on'); $('pBody').scrollTop = 0;
  }
  $('pClose').onclick = () => { AU.sfx('ui'); $('panel').classList.remove('on'); };
  $('panel').addEventListener('pointerdown', e => { if (e.target === $('panel')) $('panel').classList.remove('on'); });

  /* The menu is built from a layout list: five tabs, each holding one or more screens shown as chips under the tabs.
     A screen is { k, n, render(), click(e, rerender), tab, chip, order, when() }: add-ons push theirs on X.menuTabs and say
     where it lives with `tab` (a key of X.menuLayout) and `chip` (its label there). A screen that has not said where it
     lives gets a home from MENU_HOME, so folding screens together never needs another edit here. A screen pushed with the
     key of a built-in one (notebook, bag, journal, settings) replaces it. X.cur.tab is always the screen's own key,
     X.cur.top the tab it sits under; X.openMenu(key) takes either. */
  const MENU = X.menuLayout = [{ k: 'notebook', n: 'Notebook', when: welcomed }, { k: 'bag', n: 'Bag' }, { k: 'coll', n: 'Collections' }, { k: 'me', n: 'Me' }, { k: 'settings', n: 'Settings' }];
  const MENU_HOME = { journey: ['notebook', 'Journey', 20], tackle: ['bag', 'Tackle box', 20], finds: ['coll', 'Finds', 20], legends: ['coll', 'Legends', 50], snaps: ['coll', 'Snaps', 60], me: ['me', 'My look', 10], photo: ['me', 'Photos', 30] };
  const MENU_OWN = [
    { k: 'notebook', tab: 'notebook', chip: 'Notebook', order: 10, render: notebookHTML, click: notebookClick },
    { k: 'bag', tab: 'bag', chip: 'Bag', order: 10, render: bagHTML, click: menuClick },
    { k: 'journal', tab: 'coll', chip: 'Fish', order: 10, render: journalHTML, click: menuClick },
    { k: 'settings', tab: 'settings', chip: 'Settings', order: 10, render: settingsHTML, click: menuClick }];
  const menuLast = {};
  function menuScreens() {
    const out = [], seen = {}, tops = {}; for (const t of MENU) tops[t.k] = 1;
    const add = (t, own) => { if (seen[t.k] || (t.when && !soft(() => t.when(), true))) return; const h = MENU_HOME[t.k] || [];
      let tab = t.tab || h[0] || 'notebook'; if (!tops[tab]) tab = 'notebook'; seen[t.k] = 1; out.push({ k: t.k, t, own, tab, chip: t.chip || h[1] || t.n || t.k, order: t.order != null ? t.order : h[2] != null ? h[2] : 90 }); };
    for (const t of X.menuTabs) add(t, false); for (const t of MENU_OWN) add(t, true);
    return out.sort((a, b) => a.order - b.order);
  }
  function openMenu(tab) {
    if (tab === 'say') return openSay();
    let scr = menuScreens(); const tops = () => MENU.filter(t => (!t.when || soft(() => t.when(), true)) && scr.some(x => x.tab === t.k));
    let top = null; { const sc = scr.find(x => x.k === tab), vis = tops(); if (sc && vis.some(t => t.k === sc.tab)) { top = sc.tab; menuLast[top] = sc.k; } else if (vis.some(t => t.k === tab)) top = tab; else { top = (vis[0] || MENU[1]).k; delete menuLast[top]; } }   // opened plainly: the first tab's first screen
    const leaf = t => { const mine = scr.filter(x => x.tab === t); return mine.find(x => x.k === menuLast[t]) || mine[0] || null; };
    openPanel('Menu', tops().map(t => [t.k, t.n]), top, t => {
      scr = menuScreens(); const mine = scr.filter(x => x.tab === t), sc = leaf(t); X.cur.top = t; X.cur.tab = sc ? sc.k : t; if (!sc) return '';
      const chips = mine.length > 1 ? `<div class="mchips">${mine.map(x => `<button class="mchip${x === sc ? ' on' : ''}" data-mscreen="${esc(x.k)}">${esc(x.chip)}</button>`).join('')}</div>` : '';
      return chips + (soft(() => sc.t.render(), null) || '');
    }, (e, rerender) => {
      const ch = e.target.closest('[data-mscreen]'); if (ch) { if (menuLast[X.cur.top] !== ch.dataset.mscreen || X.cur.tab !== ch.dataset.mscreen) { menuLast[X.cur.top] = ch.dataset.mscreen; AU.sfx('ui'); rerender(); $('pBody').scrollTop = 0; } return; }
      const sc = scr.find(x => x.k === X.cur.tab); if (sc && sc.t.click) sc.t.click(e, rerender);
    });
    $('panel').classList.add('menu5');
  }
  /* which rod is on your arm: chosen here in the Bag (or at the Tackle Shop), now that Barnaby no longer keeps rods */
  const rodPick = () => save.rods.length > 1 ? `<div class="rodpick"><small>Rod in use</small>${save.rods.map(i => `<button class="btn${i === save.rod ? ' p' : ''}" data-equip="${i}">${RODS[i].name}</button>`).join('')}</div>` : '';
  function bagHTML() { const pk = bagUsed() - save.bag.length; return `<p><b>${bagUsed()}/${BAG_MAX}</b> ${pk ? `in the bag (${save.bag.length} fish, ${pk} packed clothes)` : 'fish'} · 🪱 ${save.bait} bait · ${RODS[save.rod].name}</p>` + rodPick() + (save.bag.length ? `<div class="grid">${save.bag.map((it, i) => `<div class="cell rar${BYID[it.f].rarity}${it.g ? ' gold' : ''}">${portraitTag(it.f, 92, it.g)}${fishName(it)}<span class="stars">${"★".repeat(BYID[it.f].rarity)}</span><small>${it.cm} cm</small>${soBag() ? `<button class="btn rel so" data-so="${i}">Show off</button>` : ''}<button class="btn rel" data-rel="${i}">Release</button></div>`).join('')}</div>` : '<p class="dim">Empty. Cast a line near any water!</p>') + soft(() => (window.NNShops && NNShops.bagClothes ? NNShops.bagClothes() : ''), '') + (window.NNFinds ? soPack(NNFinds.packHTML()) : ''); }
  const soBag = () => welcomed() && !!NET && NET.count() > 0;   // the Bag's "Show off" buttons are only there while family are on the island
  /* the pockets list is drawn by finds.js; each of its cells gets a Show off button, in the same order as save.pack */
  function soPack(html) { if (!soBag()) return html; const ids = Object.keys(save.pack); let k = 0; const out = html.replace(/(<small>× \d+<\/small>)(<\/div>)/g, (m, a, b) => { const id = ids[k++]; return id ? `${a}<button class="btn rel so" data-sof="${esc(id)}">Show off</button>${b}` : m; }); return k === ids.length ? out : html; }
  /* full screen: a Settings row everywhere the browser allows it, and on laptops a small button beside the menu */
  function fsEl() { return document.fullscreenElement || document.webkitFullscreenElement || null; }
  function fsCan() { const e = document.documentElement; return !!(e.requestFullscreen || e.webkitRequestFullscreen) && document.fullscreenEnabled !== false; }
  function fsOn() { return !!fsEl(); }
  /* in full screen, keep Esc for the game (menus, dialogs) where the browser allows it (Chrome and Edge): leaving is then by the button, or by holding Esc */
  function fsKeys() { try { const k = navigator.keyboard; if (!k || !k.lock) return false; if (fsEl()) k.lock(['Escape']).catch(() => {}); else if (k.unlock) k.unlock(); return true; } catch (e) { return false; } }
  function fsLocks() { return !!(navigator.keyboard && navigator.keyboard.lock); }
  document.addEventListener('fullscreenchange', fsKeys);
  function fsToggle() { try { const e = document.documentElement; if (fsEl()) (document.exitFullscreen || document.webkitExitFullscreen).call(document); else { const p = (e.requestFullscreen || e.webkitRequestFullscreen).call(e); if (p && p.catch) p.catch(() => toast('This browser would not go full screen. Try F11.')); } } catch (err) { toast('This browser would not go full screen. Try F11.'); } }
  function fsButton() { if (TOUCH || !fsCan() || $('bFull')) return; const m = $('bMenu'); if (!m) return; const b = document.createElement('button'); b.id = 'bFull'; b.className = 'round'; b.setAttribute('aria-label', 'Full screen'); b.title = 'Full screen'; b.textContent = '⛶'; m.insertAdjacentElement('beforebegin', b);
    b.onclick = () => { fsToggle(); b.blur(); }; const sync = () => { b.classList.toggle('on', fsOn()); b.title = fsOn() ? 'Leave full screen' : 'Full screen'; }; document.addEventListener('fullscreenchange', sync); document.addEventListener('webkitfullscreenchange', sync); }
  function settingsHTML() { fsButton(); const st = AU.state();
    return `<div class="toggle">Music <button class="btn" data-set="music">${st.music ? 'On' : 'Off'}</button></div><div class="toggle">Sound <button class="btn" data-set="sound">${st.sound ? 'On' : 'Off'}</button></div>
        <div class="toggle">Corner map <button class="btn" data-set="map">${document.body.classList.contains('nomap') ? 'Off' : 'On'}</button></div>
        ${fsCan() ? `<div class="toggle"><span>Full screen<small class="tsub">Fills the whole screen. ${TOUCH ? '' : 'The ⛶ button by the menu does the same; click it again to leave. '}${fsLocks() ? 'Esc keeps working for menus (hold Esc to leave).' : 'In this browser Esc also leaves full screen.'}</small></span> <button class="btn" data-set="fs">${fsOn() ? 'On' : 'Off'}</button></div>` : ''}
        <div class="toggle"><span>Quiet island<small class="tsub">Hides family news, the "on the island" strip and your pinned line</small></span> <button class="btn" data-set="quiet">${document.body.classList.contains('quiet') ? 'On' : 'Off'}</button></div>
        ${window.NNChat ? NNChat.settingsRow() : ''}
        <div class="toggle">Camera <span><button class="btn" data-set="zin">Closer</button> <button class="btn" data-set="zout">Further</button> <button class="btn" data-set="zhome">Reset</button></span></div>
        <div class="toggle"><span>Lean in near bugs<small class="tsub">The camera eases a little closer when you creep up on a bug</small></span> <button class="btn" data-set="buglean">${bugLean ? 'On' : 'Off'}</button></div>
        <div class="toggle pic"><span>Picture<small class="tsub">${picSub()}</small></span> <span class="picsel">${[['auto', 'Auto'], ['best', 'Best'], ['lighter', 'Lighter']].map(m => `<button class="btn${pic === m[0] ? ' sel' : ''}" data-pic="${m[0]}" aria-pressed="${pic === m[0]}">${m[1]}${m[0] === 'auto' ? '<small>recommended</small>' : ''}</button>`).join('')}</span></div>
        <p class="small dim">${save.stats.caught} fish caught · ${save.museum.length}/${FISH.length} in the museum · ${Object.keys(save.journal).length} species found</p>
        <div class="btns" style="justify-content:flex-start">${canFeedback() ? '<button class="btn" data-feedback>💌 Send feedback</button>' : ''}<button class="btn onl" data-hub>Back to Hearthside</button></div>`; }
  function menuClick(e, rerender) {
      const b = e.target.closest('button,.cell'); if (!b) return; const d = b.dataset;
      if (d.pkon !== undefined || d.pkoff !== undefined) { if (window.NNShops && NNShops.bagClick) NNShops.bagClick(d, rerender); return; }
      if (d.rel !== undefined) { const it0 = save.bag[+d.rel]; if (!it0) return; const why = careWhy(it0, true); if (!sure(b, why.length ? `Sure? It\u2019s ${why.join(', ')}` : 'Sure?')) return;
        const it = save.bag.splice(+d.rel, 1)[0]; AU.sfx('splash'); toast(`Released the ${BYID[it.f].name}.`); writeSave(); rerender(); }
      if (d.so !== undefined || d.sof !== undefined) { const it = d.sof !== undefined ? (save.pack[d.sof] ? { find: d.sof } : null) : save.bag[+d.so]; if (!it) return; const why = soWhy(true); if (why) { toast(why, 2400); return; } $('panel').classList.remove('on'); soStart(it); return; }
      if (d.equip !== undefined) { if (+d.equip !== save.rod && useRod(d.equip)) { AU.sfx('pop'); rerender(); } return; }
      if (d.set === 'music') { AU.music(!AU.state().music); rerender(); }
      if (d.set === 'sound') { AU.sound(!AU.state().sound); rerender(); }
      if (d.set === 'map') { const off = document.body.classList.toggle('nomap'); localStorage.setItem('nibblenook-map', off ? 'off' : 'on'); rerender(); }
      if (d.set === 'fs') { fsToggle(); setTimeout(rerender, 350); }
      if (d.set === 'quiet') { const on = document.body.classList.toggle('quiet'); localStorage.setItem('nibblenook-quiet', on ? 'on' : 'off'); if (on) $('news').classList.remove('on'); rerender(); }
      if ((d.set === 'zin' || d.set === 'zout') && G.lookOn) { const L = G.interior.look || LOOK0; G.camHome = 0; lookSet(G.lk.y, G.lk.p, G.lk.z * (d.set === 'zin' ? .85 : 1.18), true); toast(G.lk.z <= L.zoomIn ? 'As close as it goes.' : G.lk.z >= L.zoomOut ? 'As far as it goes.' : 'Camera moved. Pinch with two fingers works too.'); }
      else if (d.set === 'zin' || d.set === 'zout') { G.camHome = 0; G.camTouchT = G.t; setZoom(G.camD + (d.set === 'zin' ? -2 : 2)); toast(G.camD <= 11 ? 'As close as it goes.' : G.camD >= 38 ? 'As far as it goes.' : 'Camera moved. Pinch with two fingers works too.'); }
      if (d.set === 'zhome') { camHome(true); toast(TOUCH ? 'Camera back to its usual angle. The round arrow button on screen does this too.' : 'Camera back to its usual angle. H does this too.', 3200); }
      if (d.set === 'buglean') { bugLean = !bugLean; try { localStorage.setItem('nibblenook-buglean', bugLean ? 'on' : 'off'); } catch (e) {} rerender(); }
      if (d.pic) { if (d.pic !== pic) picSet(d.pic); rerender(); return; }
      if (d.chat !== undefined) { if (window.NNChat && NNChat.setting(d.chat, b)) rerender(); return; }
      if (d.feedback !== undefined) { feedback(); return; }
      if (d.hub !== undefined) { SY.going = true; atNote(); writeSave(true); window.ONLINE && ONLINE.exit(); }
      if (d.j) showFishDetail(d.j);
  }
  /* The notebook's own page until notebook.js brings the real one (it registers a screen with the key 'notebook', which
     replaces this): the next rod with what it needs, and the collection nearest its next seal. Never names an unfound kind. */
  function notebookHTML() {
    const nr = RODS.findIndex((r, i) => i > 0 && !save.rods.includes(i)), lines = collAll().filter(c => c.next != null).sort((a, b) => a.more - b.more || (a.group === 'water' ? 0 : 1) - (b.group === 'water' ? 0 : 1)), c = lines[0];
    const gear = nr > 0 ? `<div class="row nbrow" data-nb="gear"><div class="nbk">Gear</div><div class="grow"><b>${RODS[nr].name}</b><small>${needText('rod:' + nr, { short: true }) || 'Ready at the Tackle Shop.'}</small></div></div>` : `<div class="row nbrow"><div class="nbk">Gear</div><div class="grow"><b>Every rod is yours</b><small>Nothing more to save for here.</small></div></div>`;
    const col = c ? `<div class="row nbrow" data-nb="coll"><div class="nbk">Collect</div><div class="grow"><b>${esc(c.name)} ${c.n} / ${c.total}</b><small>${c.more} more kind${c.more === 1 ? '' : 's'} for the next seal</small></div></div>` : `<div class="row nbrow"><div class="nbk">Collect</div><div class="grow"><b>Every collection complete</b><small>What a collector.</small></div></div>`;
    return `<p class="nbnote">What you are working toward, gathered in one place.</p>${gear}${col}`;
  }
  function notebookClick(e) { const r = e.target.closest('[data-nb]'); if (!r) return; if (r.dataset.nb === 'coll') openMenu('coll'); else if (r.dataset.nb === 'gear') toast('Bramble keeps the rods at the Tackle Shop, by the harbour.', 3200); }
  function journalHTML() {
    const n = Object.keys(save.journal).length;
    const jump = `<div class="jchips">${Object.keys(INFO.waters).map(w => { const all = FISH.filter(f => f.water === w); return `<button class="jchip" onclick="document.getElementById('jw-${w}').scrollIntoView({behavior:'smooth',block:'start'})">${INFO.waters[w]} <small>${all.filter(f => save.journal[f.id]).length}/${all.length}</small></button>`; }).join('')}</div>`;
    const byWater = Object.keys(INFO.waters).map(w => `<div class="sec" id="jw-${w}">${INFO.waters[w]}</div>${window.NNNotebook && NNNotebook.lineHTML ? NNNotebook.lineHTML('w_' + w) : ''}<div class="grid">${FISH.filter(f => f.water === w).map(f => { const j = save.journal[f.id];
      return `<div class="cell ${j ? 'rar' + f.rarity : 'unk'}${j && j.gold ? ' gold' : ''}" data-j="${f.id}">${!j && isOut(f) ? '<span class="now">✨</span>' : ''}${save.museum.includes(f.id) ? '<span class="tick">🏛️</span>' : ''}${X.medalTag ? X.medalTag(f.id) : ''}${portraitTag(f.id, 92)}${j ? `${f.name}<span class="stars">${'★'.repeat(f.rarity)}</span>` : '???'}</div>`; }).join('')}</div>`).join('');
    return `<p><b>${n}/${FISH.length}</b> species found · <b>${Object.entries(save.journal).filter(([id, j]) => j.gold && id !== BIG_ID).length}</b> golden · 🏛️ = donated · ✨ = new to you and around right now · gold frame = you've caught a golden one</p>${jump}${byWater}`;
  }
  function openJournal() { openMenu('journal'); }
  function showFishDetail(id) {
    const f = BYID[id], j = save.journal[id];
    const parts = f.parts === 'any' ? 'Any time' : f.parts.map(p => PART_NAME[p]).join(', ');
    const seasons = f.seasons.length === 4 ? 'All year' : f.seasons.map(s => INFO.seasons[s]).join(', ');
    $('pBody').innerHTML = `<button class="btn" data-back>← Back</button><div class="detail" style="margin-top:10px">${portraitTag(id, 180)}<div class="info">${j ? `<b style="font-size:20px">${f.name}</b><br>` : '<b style="font-size:20px">???</b><br>'}
      <span class="tag2 r${f.rarity}">${RAR[f.rarity - 1]}</span><span class="tag2">${INFO.waters[f.water]}</span>${j ? `${fishHome(id) ? `<span class="tag2">🏠 ${esc(STRETCH[f.water][homeOf(f).replace('!', '')].name)}</span>` : ''}<span class="tag2">${seasons}</span><span class="tag2">${parts}</span>${f.weather ? `<span class="tag2">${f.weather.map(w => WX_ICON[w] + ' ' + w).join(', ')}</span>` : ''}<span class="tag2">${RODS[f.rod].name}+</span><br>
      Caught: <b>${j.n}</b>${j.gold ? ` · Golden: <b>✨ ${j.gold}</b>` : ''} · Biggest: <b>${j.best} cm</b> · Smallest: <b>${j.small || j.best} cm</b>${X.medalNote ? X.medalNote(id) : ''}<br>First caught: <b>${new Date(j.first).toLocaleDateString()}</b> · Sells for 🐚 ${Math.round(ECON.sellFish(f)).toLocaleString()}<br>${save.museum.includes(id) ? '🏛️ In the museum' : 'Not donated yet'}<p class="small">${f.fact}</p>${wikiBtn('fish', id)}` : '<p>Not caught yet. Try fishing here at different times, seasons and weather.</p>'}</div></div>`;
    paintPortraits($('pBody')); const c = $('pBody').querySelector('canvas'); if (c && !j) c.style.filter = 'brightness(0) opacity(.35)';
    $('pBody').querySelector('[data-back]').onclick = () => { if (X.rerender) X.rerender(); };
  }

  /* ================= live family play ================= */
  const peerViews = new Map(); const liftPts = [];
  function openSay() { if (window.NNChat) NNChat.open(false); }   /* the quick lines and emotes live in the chat now (its smiley button) */
  function bubbleOn(av, text) { if (av.userData.bub) av.remove(av.userData.bub); const b = A.bubble(text); b.position.y = 3.3; av.add(b); av.userData.bub = b; av.userData.bubT = 4; }
  /* Typed chat and quick lines. The one chat is chat.js (NNChat): it keeps every line, so the hub is always told "seen" and never
     shows a box of its own. Here a line is only drawn over the speaker's head. */
  function chatOver(m) { if (!m || typeof m.text !== 'string') return true; if (window.NNChat) NNChat.said(m); try { chatOver0(m); } catch (e) {} return true; }
  function chatOver0(m) {
    const p = m.me ? null : peerViews.get(m.id), av = m.me ? me : p && p.g; if (!av || !G.started) return false;
    if (av.userData.bub) av.remove(av.userData.bub); const b = A.speech(m.text); b.position.y = m.me ? 2.9 : 3.2; av.add(b); av.userData.bub = b; av.userData.bubT = Math.min(10, 4 + m.text.length * .07);
    if (m.me) { AU.sfx('pop'); return true; } if (p.area !== G.area) return false; AU.sfx('pop'); if (uiOpen()) return false;
    const v = new THREE.Vector3(av.position.x, av.position.y + 3, av.position.z).project(cam); return v.z < 1 && Math.abs(v.x) < .85 && Math.abs(v.y) < .9 && Math.hypot(av.position.x - G.px, av.position.z - G.pz) < 24;
  }
  function sayIt(text) { if (!SAYS.includes(text)) return; if (window.NNChat) NNChat.quick(G.me.id, 'You', text, true); bubbleOn(me, text); AU.sfx('pop'); if (NET) NET.event('say', { text }); }
  function placePeer(p) { const sc = p.area === G.area ? G.scene : null; if (p.g.parent && p.g.parent !== sc) p.g.parent.remove(p.g); if (sc && p.g.parent !== sc) sc.add(p.g); }
  function peerView(id) {
    let p = peerViews.get(id); if (p) return p;
    const info = NET.peers().get(id) || {}; const g = A.avatar(A.paletteFor(id, info.pal)); const tag = A.label(info.name || 'Friend', { h: .38 }); tag.position.y = 2.95; g.add(tag); tags.push(tag);
    p = { id, g, tag, area: null, name: info.name, palKey: JSON.stringify(info.pal || 0) }; peerViews.set(id, p); return p;
  }
  let jumpN = 0; const jumpAt = { a: '', x: 0, z: 0 };
  function updatePeers(dt) {
    if (!NET || !NET.live()) return;
    NET.tick();
    for (const [id, info] of NET.peers()) {
      const st = info.state; if (!st) continue; const p = peerView(id);
      { const pk = JSON.stringify(info.pal || 0); if (pk !== p.palKey) { p.palKey = pk; const ng = A.avatar(A.paletteFor(id, info.pal)); ng.position.copy(p.g.position); ng.rotation.y = p.g.rotation.y; ng.add(p.tag); if (p.g.parent) { p.g.parent.add(ng); p.g.parent.remove(p.g); } A.free(p.g); p.g = ng; } }
      if (p.area !== st.a) { p.area = st.a; p.j = st.j; placePeer(p); p.g.position.set(st.x, st.y, st.z); }
      else if (p.j !== st.j) { p.j = st.j; p.g.position.set(st.x, st.y, st.z); p.g.rotation.y = st.r; }   // they stepped off a boat or out of a door somewhere else: be there, don't glide across the island
      const g = p.g; { const far = p.area === 'island' && G.area === 'island' && Math.hypot(st.x - G.px, st.z - G.pz) > (p.far ? FAR_IN : FAR_OUT);   // family a long way off: kept in place for the map, not drawn or animated
        p.far = far; if (far) { g.position.set(st.x, st.y, st.z); g.rotation.y = st.r; g.visible = false; if (p.bob && p.bob.parent) p.bob.parent.remove(p.bob); updateHeld(g, dt); if (g.userData.bub && (g.userData.bubT -= dt) < 0) { g.remove(g.userData.bub); g.userData.bub = null; } continue; } } g.position.x += (st.x - g.position.x) * Math.min(1, dt * 10); g.position.z += (st.z - g.position.z) * Math.min(1, dt * 10); g.position.y += (st.y - g.position.y) * Math.min(1, dt * 10);
      g.rotation.y += angTo(g.rotation.y, st.r) * Math.min(1, dt * 10);   /* no loops here: a facing angle from another player can be any number */
      { const b = g.userData.body; if (b) b.rotation.x += ((st.rn ? RUN.lean : 0) - b.rotation.x) * Math.min(1, dt * 8); }
      A.animate(g, dt, { speed: st.s * (st.rn ? RUN.legs : 1), fishing: st.f, reel: st.re, bite: false, show: !!g.userData.held, net: st.n, pose: st.po });
      if (A.setRodLook && g.userData.rodLv !== st.rl) { g.userData.rodLv = st.rl; A.setRodLook(g, st.rl || 0); }
      // their bobber
      if (st.b && p.area === G.area) { if (!p.bob) { p.bob = bobber.clone(); } if (p.bob.parent !== G.scene) G.scene.add(p.bob); p.bob.position.set(st.b[0], st.b[1] + (st.re ? 0 : Math.sin(G.t * 2.5 + st.b[0]) * .025), st.b[2]); }
      else if (p.bob && p.bob.parent) p.bob.parent.remove(p.bob);
      updateHeld(g, dt); if (g.userData.bub && (g.userData.bubT -= dt) < 0) { g.remove(g.userData.bub); g.userData.bub = null; }
    }
    for (const [id, p] of peerViews) if (!NET.peers().has(id)) { if (p.g.parent) p.g.parent.remove(p.g); if (p.bob && p.bob.parent) p.bob.parent.remove(p.bob); soTagOff(p.g); soSparkOff(p.g); A.free(p.g); { const ti = tags.indexOf(p.tag); if (ti >= 0) tags.splice(ti, 1); } peerViews.delete(id); }
    if (Wd.liftFollow) { liftPts.length = 0; if (G.area === 'island') for (const p of peerViews.values()) if (p.area === 'island' && !p.far && p.g.parent) liftPts.push(p.g.position); Wd.liftFollow(liftPts); }   /* a family member riding the Old Lift takes the cage with them on my screen too */
    soTick(); const n = NET.count(); const ch = $('people'); ch.classList.toggle('on', n > 0); ch.textContent = n ? `🏝️ ${n} family member${n > 1 ? 's' : ''} on the island${buddyNear() ? ' · buddy bonus!' : ''}` : '';
    if (jumpAt.a !== G.area || Math.hypot(G.px - jumpAt.x, G.pz - jumpAt.z) > 6) jumpN = (jumpN + 1) % 1000; jumpAt.a = G.area; jumpAt.x = G.px; jumpAt.z = G.pz;   // `j` ticks whenever I am suddenly somewhere else (a door, a boat trip), so others snap instead of gliding
    NET.send(X.mod('state', { a: G.area, j: jumpN, x: +G.px.toFixed(2), y: +G.py.toFixed(2), z: +G.pz.toFixed(2), r: +G.ry.toFixed(2), s: +G.speed.toFixed(1), rn: G.running ? 1 : 0, f: !!G.fish, re: !!(G.fish && G.fish.state === 'reel' && G.holding), rl: save.rod, n: G.netOut ? 1 : 0, bg: G.fish && G.fish.state === 'reel' && G.fish.target && G.fish.target.f.id === BIG_ID ? 1 : 0, hb: G.helpBig ? 1 : 0,
      b: G.fish && bobber.visible ? [+bobber.position.x.toFixed(2), +(G.fish.state === 'cast' || G.fish.state === 'reel' || !isFinite(G.fish.wy) ? bobber.position.y : G.fish.wy + .05).toFixed(2), +bobber.position.z.toFixed(2)] : null }));   /* while it waits for a bite the bobber is sent where it rests: its bobbing is drawn on each screen, so a still angler sends nothing */   // add-ons may add short flags with X.addMod('state', st => { st.k = 1; })
  }
  function netEvents(kind, id, d) {
    const p = peerViews.get(id) || (NET.peers().has(id) ? peerView(id) : null); const name = (NET.peers().get(id) || (kind === 'leave' && d) || {}).name || 'Someone';   /* net.js hands over the peer who left as the third argument */
    if (kind === 'join') { if (window.NNChat) NNChat.people('join', id, name); news(`${name} arrived on the island`); }
    if (kind === 'leave') { if (window.NNChat) NNChat.people('leave', id, name); news(`${name} headed home`); }
    if (kind === 'status') { if (id != null) return; if (SY.status === 'elsewhere' && d !== 'elsewhere') syncCheck(true); SY.status = d; X.emit('net', kind, null, d, ''); return; }   /* the room's own word only (never another player's message); back from "elsewhere": catch up with what the other device saved */
    if (!p) return;
    if (kind === 'say' && d && SAYS.includes(d.text)) { if (window.NNChat) NNChat.quick(id, name, d.text, false); bubbleOn(p.g, d.text); if (p.area === G.area) AU.sfx('pop'); }
    if (kind === 'show') { soGot(p, name, d); if (!soRead(d)) return; }
    if (kind === 'cheer') { soCheer(p, name, d); return; }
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
  /* the two small camera buttons: the reset button whenever the camera is away from its usual place, Look up on a clear night */
  const bHome = $('bCamHome'), bSky = $('bSky'); let camHudT = 0, skyDay = -1;
  if (bHome) { bHome.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); AU.unlock(); camHome(); }); if ((told.camhome || 0) >= 2) document.body.classList.add('camknown'); }
  if (bSky) bSky.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); AU.unlock(); skyFlip(); });
  function camHud(c) {
    if ((camHudT -= 1) > 0) return; camHudT = 8;   // a few times a second is plenty
    const lvl = camAway(), quiet = G.t - G.camTouchT, away = lvl > 0 && camDrag.id === null && pinch.id === null && quiet > .35 && (lvl > 1 || quiet < 8), sk = skyCan() && !uiOpen() && !lastCine;   // it waits for the drag to end, and a view only a little off lets it fade after eight quiet seconds
    if (bHome && away !== G.camAwayOn) { G.camAwayOn = away; bHome.classList.toggle('on', away); }
    if (bSky) { if (sk !== G.skyBtn) { G.skyBtn = sk; bSky.classList.toggle('on', sk); } const lab = G.sky ? 'Look down' : 'Look up', ic = G.ev.meteor ? '\u{1F320}' : '\u2728'; if (bSky.lastChild.textContent !== lab) bSky.lastChild.textContent = lab; if (bSky.firstChild.textContent !== ic) bSky.firstChild.textContent = ic; bSky.classList.toggle('lit', !!G.sky); }
    if (sk && !G.sky && c.day !== skyDay && !$('dialog').classList.contains('on')) { skyDay = c.day;   // a gentle word once a night, and only when there is something to see
      if (G.ev.meteor) news(TOUCH ? '\u{1F320} Shooting stars tonight. Tap Look up to watch them.' : '\u{1F320} Shooting stars tonight. Press U (or Look up) to watch them.', 6500);
      else if (!(told.sky > 0)) once('skyclear', TOUCH ? 'A clear night. Tap Look up to see the stars.' : 'A clear night. Press U to look up at the stars.', 5200); }
  }
  function updateHUD() {
    const c = G.clock; $('clock').textContent = clockText(c); $('shells').textContent = '🐚 ' + save.shells.toLocaleString();
    const F = G.fish; let lab = 'Cast', dim = false, none = false, hint = '';
    document.body.classList.toggle('bite', !!(F && F.state === 'bite'));   // a strong picture cue for the bite: iPhones don't vibrate for web games
    if (F) { lab = F.state === 'reel' ? 'Reel!' : F.state === 'bite' ? 'Hook!' : F.state === 'cast' ? '…' : F.state === 'wait' ? 'Reel in' : 'Wait…'; if (F.state === 'reel') hint = F.ph === 'surge' || F.ph === 'tell' ? (G.holding ? 'It\u2019s running! Let go!' : 'Let it run\u2026') : F.tension > F.hi ? 'Too tight! Let go for a moment' : F.slackT > .35 ? 'Too slack! Reel in before it slips the hook' : !G.holding && F.tension < F.lo + .06 ? (TOUCH ? 'Hold the button to reel' : 'Hold Space to reel') : F.stam < .35 ? 'It\u2019s tiring. Bring it in!' : !F.easy && F.ph && (told.runs || 0) < 3 ? 'Keep the bar in the green. Let go when the meter flashes!' : ''; if (F.state === 'wait') hint = F.near ? 'A fish is looking…' : F.wait > 2.5 ? 'No fish near your bobber. Cast close to a shadow!' : ''; if (F.state === 'approach') hint = 'Here it comes… hold still'; if (F.state === 'nibble') hint = 'Nibbling… wait for the big tug!'; if (F.state === 'bite') hint = 'NOW!'; }
    else { const it = nearInteract(); if (it) { lab = it.label; if (it.label === 'Leave') hint = TOUCH ? 'The door. Tap Leave to go outside' : 'The door. Press E to go outside'; } else if (G.interior) { lab = ''; none = true; } else if (!facingWater()) { dim = true; if (G.area === 'island' && G.speed < .1 && nearWater()) hint = 'Turn to face the water to cast'; } }
    if (F && F.state === 'reel' && F.target && F.target.f.id === BIG_ID && G.bigMsg) hint = G.bigMsg;
    if (!F && !hint && G.area === 'island' && G.speed < .1 && !(G.fishCred >= 1) && !(G.baitT > 0) && nearWater() && !G.shadows.some(s => s.state === 'swim' && Math.hypot(s.x - G.px, s.z - G.pz) < 13)) hint = G.runOn ? 'Fish hide from runners. Walk along the water to find them.' : 'No fish here just now. Walk on along the water, or come back to this spot later.';
    if (!F && !hint && G.bugHint && !(G.aim && G.aim.t > .22)) hint = G.bugHint;
    if (G.aim && (G.aim.t > .22 || G.aim.drag)) { lab = 'Let go!'; hint = G.aim.touch ? 'Slide your thumb to move the ring, let go to cast' : 'Let go when the ring is where you want it'; }
    else if (!F && !hint && !G.guide && G.area === 'island' && facingWater() && save.stats.caught < 3) hint = TOUCH ? 'Tap the water to cast there' : 'Tap Space to cast at the nearest fish';
    if (bAct.firstChild.textContent !== lab) bAct.firstChild.textContent = lab; bAct.classList.toggle('dim', dim); bAct.classList.toggle('none', none);
    if (uiOpen() || (G.guide && F && F.state !== 'reel' && F.state !== 'bite')) hint = '';   // not over a card or a chat, and not twice while the welcome's guide line is saying it
    if ($('hint').textContent !== hint) $('hint').textContent = hint;
    camHud(c);
    $('bBait').classList.toggle('on', G.area === 'island' && save.bait > 0 && (!!G.fish || facingWater()) && !(F && F.state === 'reel'));
    $('bBait').innerHTML = `🪱<b>${save.bait}</b>`;
    $('bSay').classList.toggle('on', !!(window.NNChat ? NNChat.wanted() : NET && NET.count() > 0));
    const ev = $('event'); if (ev.textContent !== (G.ev.label || '')) ev.textContent = G.ev.label || ''; ev.classList.toggle('on', !!G.ev.label && G.area === 'island');
    updatePin();
    const lk = $('panel').classList.contains('on') && (X.cur.tab === 'me' || X.cur.tab === 'wear' || !!X.cur.look); if (lk !== G.looking) { G.looking = lk; document.body.classList.toggle('looking', lk); }
  }
  let lastStatus = '';
  function statusNow() {
    if (!window.ONLINE) return; let s;
    if (G.interior && G.interior.def && G.interior.def.status) s = 'Nibble Nook · ' + G.interior.def.status; else if (G.area === 'museum') s = 'Nibble Nook · in the Museum'; else if (G.area.startsWith('nook')) s = 'Nibble Nook · at a nook';
    else { const w = G.fish ? G.fish.water : null; s = w ? `Nibble Nook · fishing at the ${INFO.waters[w]}` : 'Nibble Nook · wandering the island'; }
    if (G.netOut) s = 'Nibble Nook · chasing bugs'; if (G.deco) s = 'Nibble Nook · decorating the nook'; if (G.ev.derby && G.area === 'island') s = 'Nibble Nook · in the fishing derby';
    s = X.mod('status', s);   /* add-ons may reword the status line (voyage.js: out on the Open Sea) */
    if (s !== lastStatus) { lastStatus = s; ONLINE.setStatus(s); }
  }

  /* ================= main loop ================= */
  let last = performance.now(), statusT = 0, saveT = 0, atT = 0;
  function loop(now) {   // a frame that goes wrong is noted once and the picture is still drawn, so the game never just freezes
    requestAnimationFrame(loop); const S = window.NNSafe; if (S && S.lost) { last = now; return; }   // the 3D picture is gone for a moment: wait
    try { frame(now); } catch (e) { if (S) S.oops(e, 'frame'); try { R.render(G.scene, cam); } catch (_) {} }
  }
  function frame(now) {
    const raw = now - last, dt = Math.min(.05, raw / 1000), wdt = Math.max(dt, Math.min(.125, raw / 1000)); last = now; G.t += dt;   /* wdt: the real time since the last frame, up to an eighth of a second, for walking and play time (the rest of the game keeps its short steps) */
    // personal time offset only while alone; eases back with company
    const alone = !NET || NET.count() === 0;
    if (!alone && save.clockOffset) { save.clockOffset *= Math.exp(-dt / 2); if (save.clockOffset < 60000) save.clockOffset = 0; }
    offsetLive = save.clockOffset || 0;
    const c = G.clock = clock(); if (window.NNTown) G.ev = NNTown.events(c);
    if (G.started) {
      if (G.speed > .05 || G.holding || joy.id !== null) inputAt = Date.now(); if (!document.hidden && recent()) save.stats.playSec += wdt;   /* play time counts only while someone is really playing */
      { const n = Math.ceil(wdt / .05 - 1e-6); for (let i = 0; i < n; i++) move(wdt / n); }   /* walking keeps its true speed down to about 8 frames a second, in steps short enough that a slow frame cannot carry you through a wall */
      updateFishing(dt); updateShadows(dt); updateNPCs(dt); updatePeers(dt); updateAim(dt); for (const h of X.hooks.update) try { h(dt, c); } catch (e) { if (window.NNSafe) NNSafe.oops(e, 'add-on'); } updateMap(dt); updateHUD();
      A.animate(me, dt, { speed: G.speed * (1 + (RUN.legs - 1) * G.runK), fishing: !!G.fish, cast: G.fish && G.fish.state === 'cast' ? G.fish.t / .55 : null, reel: !!(G.fish && G.fish.state === 'reel' && G.holding), bite: !!(G.fish && G.fish.state === 'bite'), show: !!me.userData.held, net: G.netOut });
      { const b = me.userData.body; if (b) b.rotation.x += (RUN.lean * G.runK - b.rotation.x) * Math.min(1, dt * 10); }   // a little lean into the run
      updateHeld(me, dt); if (me.userData.bub && (me.userData.bubT -= dt) < 0) { me.remove(me.userData.bub); me.userData.bub = null; }
      if (G.baitT > 0) G.baitT -= dt;
      if ((statusT += dt) > 5) { statusT = 0; statusNow(); }
      if ((atT += dt) > 3) { atT = 0; atNote(); }
      if ((saveT += dt) > 30) { saveT = 0; writeSave(); }
    } else { G.yaw += dt * .05; }
    updateCamera(dt);
    // world environment
    if (G.sky && (G.skyStarT = (G.skyStarT || 0) - dt) < 0) { G.skyStarT = 2; G.skyStar = window.NNFinds && NNFinds.starAt ? NNFinds.starAt() : null; }
    Wd.setEnv({ hour: c.hour, season: c.season, weather: c.weather, meteor: !!G.ev.meteor, camD: G.sky ? 24 : C.d, low: G.interior || momOn() ? 0 : G.sky ? 1 : clamp((HIGH - C.pitch) / (HIGH - TILT_LO), 0, 1), sky: G.sky ? 1 : 0, starAt: G.sky ? G.skyStar : null });
    const envr = Wd.update(dt, cam, { x: G.px, z: G.pz });
    if (G.interior && G.interior.update) G.interior.update(dt, G.t);
    // sound scene
    let sea = 0, river = 0; if (G.area === 'island') { for (const [dx, dz] of [[0, 0], [6, 0], [-6, 0], [0, 6], [0, -6]]) { const w = Wd.waterAt(G.px + dx, G.pz + dz); if (w) { if (['sea', 'pier', 'deep', 'reef', 'cave', 'open'].includes(w.type)) sea += .2; else if (w.type !== 'pond' && w.type !== 'lake') river += .2; } }
      sea = Math.max(sea, clamp(1 - Wd.islandInland(G.px, G.pz) / 14, 0, 1) * .8); let fd = 99; for (const F of Wd.falls || [Wd.fall]) if (F) fd = Math.min(fd, Math.hypot(G.px - F.x, G.pz - F.z)); river = Math.max(river, clamp(1 - fd / 18, 0, 1)); }
    AU.setScene({ part: c.part, weather: c.weather, season: c.season, sea: clamp(sea, 0, 1), river: clamp(river, 0, 1), indoors: G.area !== 'island' });
    const drew = !window.NNSafe || NNSafe.draw(now); if (drew) R.render(G.scene, cam);   // skipped or slowed while a panel covers the view
    perfStep(now, raw, drew);
  }
  Wd.onThunder = () => {};

  /* ================= boot ================= */
  /* Every file of the game leaves one of these names behind when it has run. The loader in index.html retries a file
     that does not arrive and never starts game.js without the rest; this is the second lock, for a file that arrived
     but stopped half way, or an older page that loaded files the old way. */
  const FILES = { NN_FISH: 'fishdata.js', NN_FISHINFO: 'fishdata.js', NNFishArt: 'fishart.js', NN_FINDS: 'finddata.js', NN_FINDINFO: 'finddata.js', NNFindArt: 'findart.js', NN_DECOR: 'decordata.js', NN_DECORINFO: 'decordata.js', NN_ECON: 'econdata.js', NN_VISITORS: 'visitordata.js', NNDecorArt: 'decorart.js', NNAudio: 'audio.js', NN_WORLDDATA: 'worlddata.js', NNWorld: 'world.js', NNBuildings: 'buildings.js', NNActors: 'actors.js', NNNet: 'net.js', NNInteriors: 'interiors.js', NNMap: 'map.js', NNFinds: 'finds.js', NNNook: 'nook.js', NNTown: 'town.js', NNStyle: 'town.js', NNTour: 'tour.js', NNVoyage: 'voyage.js', NNSocial: 'social.js', NNProgress: 'progress.js', NNChatter: 'chatter.js', NNAngling: 'angling.js', NNTackle: 'tackle.js', NNKin: 'kin.js', NNWays: 'ways.js', NNSnorkel: 'snorkel.js', NNMuseum: 'museum.js', NNMuseum2: 'museum2.js', NNAquarium: 'aquarium.js', NNBank: 'bank.js', NNProjects: 'projects.js', NNHome: 'home.js', NNNotebook: 'notebook.js', NNShops: 'shops.js', NNBag: 'bagui.js', NNWiki: 'wiki.js', NNBooth: 'booth.js', NNVisitors: 'visitors.js', NNChat: 'chat.js', NNShared: 'world2p.js' };
  function missingFiles() { const out = []; for (const k in FILES) if (!window[k] && !out.includes(FILES[k])) out.push(FILES[k]);
    if (!FISH.length && !out.includes('fishdata.js')) out.push('fishdata.js'); if (!Object.keys(FINDS).length && !out.includes('finddata.js')) out.push('finddata.js');
    { const di = window.NN_DECORINFO, wr = window.NNActors && NNActors.WEAR; if (di && !Object.keys(di.byId || {}).length && !out.includes('decordata.js')) out.push('decordata.js'); if (window.NNActors && (!wr || !Object.keys(wr).length) && !out.includes('actors.js')) out.push('actors.js'); }   /* a list that is there but empty is as bad as a missing one */
    const L = window.NN_LOAD; if (L && L.failed && !out.includes(L.failed)) out.push(L.failed); return out; }
  async function boot() {
    let loaded = null;
    { const miss = missingFiles(); if (miss.length) { if (window.NNSafe) { NNSafe.partial = true; for (const m of miss) NNSafe.oops(m + ' did not load', 'files'); NNSafe.fail('load'); } return; } }   /* a game with a piece missing never starts and never saves */
    if (window.ONLINE) { loaded = await ONLINE.boot(); const id = ONLINE.myId && ONLINE.myId(); if (id) { G.me.id = id; G.me.name = ONLINE.myName(); } }
    else { try { loaded = JSON.parse(localStorage.getItem(LOCAL_KEY)); } catch (e) {} let lid = localStorage.getItem('nibblenook-localid'); if (!lid) { lid = 'local-' + Math.random().toString(36).slice(2, 9); localStorage.setItem('nibblenook-localid', lid); } G.me.id = lid + (sessionStorage.getItem('nn-tab') || (sessionStorage.setItem('nn-tab', Math.random().toString(36).slice(2, 5)), sessionStorage.getItem('nn-tab'))); }
    save = normalize(loaded); SY.sig = sigOf(); SY.local = rawLocal(); SY.dirty = !!(window.ONLINE && ONLINE.bootDirty && ONLINE.bootDirty()); saveLoaded = true; toldLoad();
    offsetLive = save.clockOffset || 0;
    spawnMe(); spawnNPCs(); G.snapCam = true;
    Wd.myCabin.setStyle(save.cabin);
    Object.assign(X, { NIBBLE, nibblePlan, look: lookSet, camHome, camAway, skyOn, skyOff, skyCan, tourneyFish, openShop, toast, news, wxIcon: (wx, part) => wx === 'sunny' && part === 'night' ? '🌙' : WX_ICON[wx] || '', say, openPanel, closeAll, closeDialog, writeSave, AU, Wd, A, NET, island, BYID, FISH, FINDS, RAR, RODS, INFO, hash32, clock, esc, portraitTag, paintPortraits, findTag, castTarget, okWater, REACH, peerViews, npcs, addNPC, enter, leave, weekIdx, partOf, DAY_MS, PARTS, PART_NAME, WX_ICON, WX_TABLE, pick, BAG_MAX, STACK_MAX, bagUsed, bagFree, bagSize, bagRoom, bagNext, keepers, careWhy, fishName, soBag, soWhy, buzz, TOUCH, tags, cam, R, VILLAGERS, isOut, whenHint, openTourneyHTML, tourneyLoad, angTo, uiOpen, openMenu,
      hotToday, findPrice, thingName, requestsCheck, showOff, showOffThing: soStart, lookAt: soOpen, talkVillager, makeShadow, removeShadow, spentAdd, BIG_ID,
      catchFish, rollFish, rollSize, available, ODDS, isFin, luckNow, luckOf, tierShares, rollOdds, stopFishing, startCast, useBait, surfaceRing, SIZE, buddyNear, sure,
      ECON, wallet, cost, needs, needText, meets, owns, buyRod, useRod, ask(mod, fn, d, ...a) { return soft(() => window[mod] && typeof window[mod][fn] === 'function' ? window[mod][fn](...a) : d, d); }, needKind(name, k) { needKinds[name] = k; }, coll, collAll, collOfFish, kindsFound, findsFound, welcomed, pin, family, price, sellBase: (id, gold) => BYID[id] ? Math.round(ECON.sellFish(BYID[id], gold)) : FINDS[id] ? ECON.sellFind(FINDS[id]) : 0, plainFirst, potLimit, rollFishAt, openSay, openDonate, inStore, storeHint,
      SPEED, RUN, CALM, FIGHT, scareFish, once, get FAR() { return FAR_OUT; }, get lite() { return RUNGS[rung].lite; }, seen, clearSpot, npcPut, npcSlip, npcStep, stretchAt, fishHome, homeMul, homeLine, wikiBtn,
      giveDecor(id, n = 1, quiet) { const d = window.NN_DECORINFO && NN_DECORINFO.byId[id]; if (!d) return; save.decor[id] = (save.decor[id] || 0) + n; writeSave(); if (!quiet) { AU.sfx('rare'); toast(`🎁 New for your nook: ${d.name}!`, 3600); } },
      rebuildMe(preview) { const ng = A.avatar(A.paletteFor(G.me.id, preview || save.look)); ng.position.copy(me.position); ng.rotation.y = me.rotation.y; const par = me.parent; par.remove(me); A.free(me); par.add(ng); me = ng; A.setRodLook(me, save.rod); if (!preview) netInfo.pal = save.look; },
      postNook() { if (window.ONLINE) ONLINE.event('nook', { nook: save.nook, look: save.look, cabin: Object.assign({}, save.cabin, { bed: (save.home && save.home.bed) | 0 }), charm: NNNook.charm(save.nook) }); } });
    Object.defineProperty(X, 'save', { get: () => save }); Object.defineProperty(X, 'me', { get: () => me });
    for (const m of [window.NNNook, window.NNFinds, window.NNStyle, window.NNTown, window.NNTour, window.NNVoyage, window.NNSocial, window.NNProgress, window.NNChatter, window.NNAngling, window.NNTackle, window.NNKin, window.NNWays, window.NNSnorkel, window.NNMuseum, window.NNMuseum2, window.NNAquarium, window.NNBuildings, window.NNBank, window.NNProjects, window.NNHome, window.NNNotebook, window.NNShops, window.NNWiki, window.NNBooth, window.NNVisitors, window.NNBag, window.NNShared]) if (m && m.init) try { m.init(X); } catch (e) { if (window.NNSafe) NNSafe.oops(e, 'add-on start'); else console.error(e); }   // one add-on failing must not stop the rest
    X.shopParts = X.shopTabs.slice(); X.shopTabs.length = 0;   // the old shop tabs (wardrobe, decor, lures, ways) are not sold from any more: the three shops sell through shops.js
    if (window.NNChat) try { NNChat.init(X, { says: SAYS, sayIt }); } catch (e) { if (window.NNSafe) NNSafe.oops(e, 'chat start'); else console.error(e); }
    if (NET) { netInfo.id = G.me.id; netInfo.name = G.me.name; netInfo.pal = save.look; NET.onChat = chatOver; NET.start(netInfo); NET.on(netEvents); }
    if (window.ONLINE) { ONLINE.tourneyCheck && ONLINE.tourneyCheck(weekIdx() - 1, tourneyFish(weekIdx() - 1)); }
    X.emit('ready'); if (unsafe()) return; $('bStart').disabled = false; $('bStart').textContent = 'Play';
    try { if (sessionStorage.getItem('nn-caught')) { sessionStorage.removeItem('nn-caught'); const p = document.createElement('p'); p.className = 'small'; p.textContent = 'Caught up with where you last played.'; $('bStart').parentNode.insertBefore(p, $('bStart')); } } catch (e) {}
  }
  $('bStart').onclick = () => {
    AU.unlock(); AU.sfx('chime'); $('boot').classList.remove('on'); atStart(); G.started = true; G.yaw = 0; G.snapCam = true; statusNow();   /* atStart: back where you left, if that still makes sense */
    if (TOUCH && !localStorage.getItem('nibblenook-joyed')) document.body.classList.add('joyghost');
    if (!save.seenIntro) { save.seenIntro = true; save.intro = 0; writeSave(); } else if (SY.dirty) writeSave();   /* this device's copy held something the cloud had not seen: send it now that someone is playing */
    if (save.intro === 0) {   // a brand-new islander: the welcome (tour.js) takes it one idea at a time
      { const ux = G.px - Wd.POND.x, uz = G.pz - Wd.POND.z, ul = Math.hypot(ux, uz) || 1, bx = G.px + ux / ul * 1.5 + uz / ul * 1.4, b0 = G.pz + uz / ul * 1.5 - ux / ul * 1.4, bq = clearSpot(bx, b0, Math.atan2(ux, uz)), bz = bq.z; barnaby.g.position.set(bq.x, Wd.walkH(bq.x, bz), bz); barnaby.g.rotation.y = Math.atan2(G.px - bq.x, G.pz - bz); barnaby.away = true; }   // he comes to greet you, then strolls back to the shop
      if (window.NNTour && NNTour.welcome) NNTour.welcome(barnaby); else { save.intro = 9; say('Barnaby', `Welcome to the island, friend! Look for fish shadows in the water, then ${TOUCH ? 'tap the water' : 'face the water and tap Space'} to cast. When the bobber dips hard, hook it, then hold to reel. Let go when the bar turns red!`, [{ t: 'Let\u2019s fish!', p: true }], barnaby); } }
  };
  $('bHub0').onclick = () => { SY.going = true; atNote(); window.ONLINE && ONLINE.exit(); };
  { const b = $('bFeed0'); if (b) { b.style.display = canFeedback() ? '' : 'none'; b.onclick = feedback; } }
  { const c0 = clock(); if (c0.season === 3 && Wd.env) Wd.env.snowCover = c0.weather === 'snow' ? 1 : .75; }   // the title screen opens in the real season, no easing in
  requestAnimationFrame(loop);
  boot().catch(e => { if (window.NNSafe) { NNSafe.oops(e, 'boot'); NNSafe.fail('boot'); } else console.error(e); });
  window.NN_DEBUG = { G, save: () => save, clock, Wd, BYID, X, NIBBLE, nibblePlan, catchFish, available, FIGHT, RUN, CALM, reelBot, botFight, econSim, ECON, tourneyFish, requestFor, normalize, perf: perfInfo, PF, picSet, rung: picForce };
})();
