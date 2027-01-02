'use strict';
/* ============ Nibble Nook · ways ============
   Three more ways to fish, each a small, gentle game of its own that ends in the ordinary bite, hook, reel and catch card.
     1. Fly fishing (river and clifftop river; needs the Fly Rod kit from Barnaby): flick in rhythm, three good flicks
        lay the fly down softly, the nearest fish swims straight to it and a surface feeder may rise there.
     2. Ice fishing (winter; free for everyone): the pond and the mountain lake freeze, you walk out, cut a hole,
        drop a line and jig gently in time with the fish's interest.
     3. Lantern fishing (night; needs the Fishing Lantern from Barnaby): stand a lantern at the water's edge and fish
        gather in its pool of light without you walking.
   Fish with need 'fly' | 'ice' | 'lantern' (fishdata.js, WAYS-FISH markers) are rolled only here: roll() switches
   X.need[name] on for the length of one X.rollFish call, so they never turn up in ordinary fishing.
   Save: save.kit = { fly:1, lantern:1, sf:1, si:1, sl:1 } (owned kits, and which first-time explanations were seen).
   Exposes window.NNWays = { init(X), frozen(), lantern(), holes(), pose(), dbg }.
   One shared world (world2p.js, NNShared): my lantern and my ice holes are told to family (they ride in my room info),
   and theirs are drawn here (glans, gholes) and may be used: fish gather in a family lantern's light for whoever stands
   by it, and anyone may drop a line in anyone's hole, one angler at a hole at a time (the first to start; the hole's
   owner has no priority). pose() = 'fly' | 'cut' | 'jig' | '' is what family see me doing. */
(function () {
  /* ---------------- numbers to tune (first guesses) ---------------- */
  const FLY_PRICE = 3000, LAN_PRICE = 2500;   // only used if the economy table is missing: the real prices come from X.cost('kit:fly' | 'kit:lantern')
  const kitCost = id => { const n = X.cost ? X.cost('kit:' + id) : null; return n == null ? (id === 'fly' ? FLY_PRICE : LAN_PRICE) : n; };
  const BOOST = { fly: 3, ice: 2, lantern: 2.5 };      // how much likelier a way's own fish (rarity 1 to 3) are in that way's rolls, within their tier
  const LUCK = { fly: .15, ice: .15, lantern: .15 }, LUCK_SAY = { fly: 'a well-laid fly', ice: 'jigging through the ice', lantern: 'the lantern' };   // luck points toward the rarer tiers for a fish drawn that way (game.js ODDS; the 'tier' modifier)
  // fly
  const FLY_SWEEP = [1.25, 1.1, .95];                  // seconds for the feather to cross the bar, for flick 1, 2, 3
  const FLY_ZONE = [.32, .28, .25];                    // width of the gold sweet spot (share of the bar)
  const FLY_REACH = 12;                                // how far a laid fly can land (an ordinary cast reaches 11)
  const FLY_RISE = .55;                                // chance that a surface feeder rises by a soft landing
  const FLY_DRAW = 8;                                  // the nearest fish within this of the fly swims straight to it
  // ice
  const ICE_TILE = 5.5, ICE_FAR = 110;                 // one tile of the ice picture covers this many units; the ice is only drawn within this distance of its shore
  const CUT_T = 1.4;                                   // seconds of holding to cut a hole
  const HOLE_MAX = 2, HOLE_LIFE = 240;                 // holes at a time; seconds before one freezes over
  const HOLE_NEAR = 2.1;                               // "Drop line" within this of a hole
  const JIG_WAIT = [2, 5];                             // seconds before a shadow drifts under the hole
  const JIG_PERIOD = 2.0;                              // seconds for the interest ring to swell and fade (rarer fish a little quicker)
  const JIG_GOOD = .55;                                // the ring counts as wide above this (0..1)
  const JIG_STEP = .27;                                // how much closer one well-timed jig draws the fish (it starts at 1)
  const JIG_OFF = .06, JIG_DRIFT = .025;               // a badly timed jig pushes it this far; it drifts this much a second
  const JIG_FRANTIC = [3, 1.2, .3];                    // this many taps within this many seconds scares it this far
  const JIG_GONE = 1.35;                               // further than this and it drifts off (another comes along)
  // lantern
  const LAN_OUT = 4.2, LAN_R = 4;                      // how far out the pool of light lies, and its radius
  const LAN_NEAR = 16;                                 // fish gather only while you are this close
  const LAN_MAX = 3;                                   // fish it gathers in the light at once
  const LAN_EVERY = [5, 9], LAN_FIRST = 4;             // seconds between arrivals
  const LAN_BURN = 240, LAN_REST = 180; let lanRestAt = 0;   // a lantern burns for four minutes, then needs three before it will light again (owner: lanterns should burn out after a little while)
  const LAN_WATERS = { sea: 1, pier: 1, pond: 1, lake: 1, reef: 1, deep: 1, cave: 1 };

  let X, G, Wd, T, root = null, bFly = null, bLan = null, rolling = null, ownCast = false, uiT = 0, lastTap = 0;
  const $ = id => document.getElementById(id);
  const kit = () => { const s = X.save; if (!s.kit || typeof s.kit !== 'object') s.kit = {}; return s.kit; };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const turn = (from, to) => { let d = to - from; while (d > Math.PI) d -= 6.2832; while (d < -Math.PI) d += 6.2832; return d; };
  let ICE = { pond: 1, lake: 1 }, PONDS = [];          // the still fresh waters that freeze: whatever the world lists in PONDS (the hot spring is not one, and never freezes)
  const isIce = t => !!ICE[t];
  const quiet = () => !G.started || G.area !== 'island' || G.interior || X.uiOpen() || G.view || G.photo || G.deco;

  /* one roll that may include this way's own fish (and only for this one call) */
  function roll(need, water) {
    let f = null; rolling = need; X.need[need] = true;
    try { f = X.rollFish(water); } catch (e) { console.error(e); }
    X.need[need] = false; rolling = null; return f;
  }

  /* ================= the little box in the middle of the screen ================= */
  let mode = '', cap = '';
  function buildUI() {
    root = document.createElement('div'); root.id = 'ways';
    root.innerHTML = '<div id="waysCap"></div>' +
      '<div id="waysFly"><div class="wbar"><i class="wzone"></i><b class="wmark">🪶</b></div><div class="wpips"><i></i><i></i><i></i></div></div>' +
      '<canvas id="waysJig" width="300" height="300"></canvas>' +
      '<div id="waysCut"><i></i></div>' +
      '<button id="waysX" aria-label="Stop">✕ Stop</button>';
    document.body.appendChild(root);
    const press = fn => e => { e.preventDefault(); e.stopPropagation(); X.AU.unlock && X.AU.unlock(); fn(); };
    $('waysFly').addEventListener('pointerdown', press(flick));
    $('waysJig').addEventListener('pointerdown', press(jigTap));
    $('waysX').addEventListener('pointerdown', press(() => { if (fly) flyStop(); else if (G.fish && G.fish.ice) X.stopFishing(); }));
    const side = document.createElement('div'); side.id = 'waysBtns';
    side.innerHTML = '<button id="bFly"></button><button id="bLan"></button>'; document.body.appendChild(side);
    bFly = $('bFly'); bLan = $('bLan');
    bFly.addEventListener('pointerdown', press(flyStart)); bLan.addEventListener('pointerdown', press(lanButton));
  }
  function show(m, text) {
    if (m !== mode) { mode = m; root.className = m ? 'on ' + m : ''; }
    if (text !== undefined && text !== cap) { cap = text; $('waysCap').textContent = text; }
  }

  /* ================= 1. fly fishing ================= */
  let fly = null, flyLine = null, flyDot = null; const tipV = { x: 0, y: 0, z: 0 };
  function flyWater() { const tg = X.castTarget(5); return tg && (tg.w.type === 'river' || tg.w.type === 'cliff') ? tg : null; }
  function flyCan() { return !!kit().fly && !quiet() && !G.fish && !G.aim && !cut && !!flyWater(); }
  function flyStart() {
    if (fly) { flyStop(); return; } if (!flyCan()) return;
    fly = { t: 0, n: 0, px: G.px, pz: G.pz, flash: 0, miss: 0 }; X.AU.sfx('ui');
    if (!flyLine) {
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(36), 3));
      flyLine = new T.Line(g, new T.LineBasicMaterial({ color: '#fff6dc' })); flyLine.frustumCulled = false;
      flyDot = new T.Mesh(new T.SphereGeometry(.07, 6, 5), new T.MeshBasicMaterial({ color: '#ff9a4a' }));
    }
    X.island.add(flyLine, flyDot); paintPips();
  }
  function flyStop() { if (!fly) return; fly = null; if (flyLine) X.island.remove(flyLine, flyDot); show(''); }
  function flyPos() { const u = (fly.t / FLY_SWEEP[Math.min(fly.n, 2)]) % 2; return u < 1 ? u : 2 - u; }
  function paintPips() { const p = root.querySelectorAll('.wpips i'); for (let i = 0; i < p.length; i++) p[i].className = fly && i < fly.n ? 'on' : ''; const z = root.querySelector('.wzone'), w = FLY_ZONE[Math.min(fly ? fly.n : 0, 2)]; z.style.left = (50 - w * 50) + '%'; z.style.width = w * 100 + '%'; }
  function flick() {
    if (!fly || performance.now() - lastTap < 90) return; lastTap = performance.now();
    const n = Math.min(fly.n, 2);
    if (Math.abs(flyPos() - .5) <= FLY_ZONE[n] / 2) {
      fly.n++; fly.flash = .35; X.AU.sfx('cast'); X.buzz && X.buzz(12); paintPips();
      if (fly.n >= 3) flyLay();
    } else { fly.miss = fly.n ? 1.6 : .8; fly.n = 0; X.AU.sfx('ui'); paintPips(); }
  }
  /* three good flicks: the fly settles in front of the nearest fish (or straight ahead), and something may rise to it */
  function flyLay() {
    let tg = null, bd = FLY_REACH;
    for (const s of G.shadows) {
      if (s.state !== 'swim' || (s.water !== 'river' && s.water !== 'cliff')) continue;
      const d = Math.hypot(s.x - G.px, s.z - G.pz); if (d >= bd || d < 1.8) continue;
      const x = s.x + Math.cos(s.dir) * 1.1, z = s.z + Math.sin(s.dir) * 1.1, w = X.okWater(x, z), w2 = w && w.type === s.water ? null : X.okWater(s.x, s.z);
      if (w && !w2) { bd = d; tg = { x, z, w }; } else if (w2) { bd = d; tg = { x: s.x, z: s.z, w: w2 }; }
    }
    if (!tg) tg = X.castTarget(6.5);
    flyStop(); if (!tg) { X.toast('Face the stream and try again.'); return; }
    if (Math.random() < FLY_RISE) {
      const f = roll('fly', tg.w.type);
      if (f) for (let k = 0; k < 6; k++) {
        const a = Math.random() * 6.2832, r = 1.5 + Math.random() * 1.2, x = tg.x + Math.cos(a) * r, z = tg.z + Math.sin(a) * r, w = X.okWater(x, z);
        if (w && w.type === tg.w.type && w.depth > .4) { const s = X.makeShadow(x, z, w, f); s.fly = 1; G.shadows.push(s); X.surfaceRing(x, w.y, z, 1.3); break; }
      }
    }
    X.startCast(tg); if (G.fish) G.fish.laid = 1;
    X.toast('🪶 A soft landing…', 1500);
  }
  function flyUpdate(dt) {
    const F = G.fish;
    if (F && F.laid === 1 && F.state === 'wait' && F.wait > .7 && !F.target) {      // the nearest fish swims straight to a well-laid fly
      let best = null, bd = FLY_DRAW;
      for (const s of G.shadows) { if (s.state !== 'swim' || s.water !== F.water) continue; const d = Math.hypot(s.x - F.tg.x, s.z - F.tg.z) - (s.fly ? 3 : 0); if (d < bd) { bd = d; best = s; } }
      if (best) { best.state = 'approach'; F.target = best; F.state = 'approach'; F.nibbles = 1 + Math.floor(Math.random() * 2); F.nibMax = 2; F.laid = 2; }   // a well-laid fly is taken sooner: at most two nibbles (game.js rolls the tease, see NIBBLE)
    }
    if (!fly) return;
    if (quiet() || G.fish || Math.hypot(G.px - fly.px, G.pz - fly.pz) > .35) { flyStop(); return; }
    fly.t += dt; fly.flash = Math.max(0, fly.flash - dt); fly.miss = Math.max(0, fly.miss - dt);
    const p = flyPos(), mk = root.querySelector('.wmark'); mk.style.left = p * 100 + '%'; mk.className = fly.flash > 0 ? 'wmark hit' : 'wmark';
    show('fly', fly.miss > 0 ? (fly.miss > .8 ? 'A little off. The count starts again, no harm done.' : 'Not yet… wait for the gold.') : fly.n === 0 ? (X.TOUCH ? 'Tap as the feather crosses the gold' : 'Press Space as the feather crosses the gold') : fly.n === 1 ? 'Lovely! Two more…' : 'One more and it lands!');
    // the line swishing back and forth over your head, a little longer with every good flick
    const me = X.me, tip = me && me.userData.tip; if (!tip) return;
    tip.getWorldPosition(flyDot.position); tipV.x = flyDot.position.x; tipV.y = flyDot.position.y; tipV.z = flyDot.position.z;
    const sw = p * 2 - 1, len = 1.8 + fly.n * 1.5, fx = Math.sin(G.ry), fz = Math.cos(G.ry), a = flyLine.geometry.attributes.position;
    for (let k = 0; k < 12; k++) { const u = k / 11, out = sw * len * u; a.setXYZ(k, tipV.x + fx * out, tipV.y + Math.sin(u * Math.PI) * len * .22 + u * .5 * (1 - Math.abs(sw) * .6), tipV.z + fz * out); }
    a.needsUpdate = true; flyDot.position.set(a.getX(11), a.getY(11), a.getZ(11));
  }

  /* ================= 2. ice fishing ================= */
  let frozen = false, iceMeshes = null, iceMat = null, blocked0 = null, walkH0 = null, cut = null, auger = null, jig = null, holeGeo = null, rimGeo = null, edgeGeo = null, edgeMat = null, holeMat = null, rimMat = null;
  const holes = [], gholes = [], spot = { x: 0, z: 0, y: 0, type: '' };   // gholes = holes family have cut (same shape, plus guest = whose, name, until)
  const SHW = () => { const s = window.NNShared; return s && s.ready && s.ready() ? s : null; }, nowS = () => Date.now() / 1000;
  function byIce(x, z) { for (const P of PONDS) { const dx = x - P.x, dz = z - P.z, r = P.r + 1.5; if (dx * dx + dz * dz < r * r) return P; } return null; }   // a cheap test first: most of the island is nowhere near ice
  function iceW(x, z) { if (!byIce(x, z)) return null; const w = Wd.waterAt(x, z); return w && isIce(w.type) ? w : null; }
  function iceTex() {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    const gr = g.createRadialGradient(128, 128, 20, 128, 128, 180); gr.addColorStop(0, '#cfe8f6'); gr.addColorStop(1, '#e6f4fb'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 26; i++) { const x = r() * 256, y = r() * 256, rad = 10 + r() * 26, sg = g.createRadialGradient(x, y, 1, x, y, rad); sg.addColorStop(0, 'rgba(255,255,255,.95)'); sg.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = sg; g.beginPath(); g.arc(x, y, rad, 0, 6.3); g.fill(); }   // snow patches
    g.lineCap = 'round';
    for (let i = 0; i < 9; i++) { let x = r() * 256, y = r() * 256, a = r() * 6.28; g.strokeStyle = i % 3 ? 'rgba(120,170,205,.55)' : 'rgba(255,255,255,.8)'; g.lineWidth = i % 3 ? 1.2 : 1.8; g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 6; k++) { a += (r() - .5) * 1.3; x += Math.cos(a) * (10 + r() * 18); y += Math.sin(a) * (10 + r() * 18); g.lineTo(x, y); if (r() < .3) { g.lineTo(x + Math.cos(a + 1.2) * 12, y + Math.sin(a + 1.2) * 12); g.moveTo(x, y); } } g.stroke(); }   // cracks
    for (let i = 0; i < 14; i++) { g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.ellipse(r() * 256, r() * 256, 8 + r() * 22, 1.2, -.6, 0, 6.3); g.fill(); }   // a few shiny streaks
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(1, 1); if ('colorSpace' in t) t.colorSpace = T.SRGBColorSpace; return t;
  }
  function buildIce() {
    iceMat = new T.MeshPhongMaterial({ map: iceTex(), color: '#f2faff', specular: '#9fc4dc', shininess: 70, transparent: true, opacity: 0, depthWrite: false });
    iceMeshes = [];
    for (const P of PONDS) { const R = P.r + 1.3, g = new T.CircleGeometry(R, 40), uv = g.attributes.uv, k = 2 * R / ICE_TILE; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * k, uv.getY(i) * k); g.rotateX(-Math.PI / 2); const m = new T.Mesh(g, iceMat); m.position.set(P.x, P.y + .06, P.z); m.renderOrder = 3; m.receiveShadow = true; m.visible = false; m.userData.P = P; X.island.add(m); iceMeshes.push(m); }
    holeGeo = new T.CircleGeometry(.5, 20); holeGeo.rotateX(-Math.PI / 2); rimGeo = new T.RingGeometry(.47, .7, 20); rimGeo.rotateX(-Math.PI / 2); edgeGeo = new T.RingGeometry(.69, .77, 20); edgeGeo.rotateX(-Math.PI / 2); edgeMat = new T.MeshBasicMaterial({ color: '#8fb6cf', transparent: true, opacity: .8, depthWrite: false });
    holeMat = new T.MeshBasicMaterial({ color: '#0b2233', transparent: true, depthWrite: false }); rimMat = new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .95, depthWrite: false });
    auger = new T.Group();
    { const m = new T.MeshLambertMaterial({ color: '#8a9aa8' }), wood = new T.MeshLambertMaterial({ color: '#a8703a' });
      const shaft = new T.Mesh(new T.CylinderGeometry(.035, .035, 1.15, 6), m); shaft.position.y = .6;
      const bit = new T.Mesh(new T.ConeGeometry(.2, .32, 5), m); bit.position.y = .1; bit.rotation.x = Math.PI;
      const bar = new T.Mesh(new T.BoxGeometry(.5, .06, .06), wood); bar.position.y = 1.15; auger.add(shaft, bit, bar); }
  }
  /* the pond and the lake freeze: walkable, no ordinary fish, no ordinary casting */
  function setFrozen(on) {
    if (on === frozen) return; frozen = on;
    if (on) {
      if (!iceMeshes) buildIce(); if (SHW()) setTimeout(syncGuests, 0);
      for (const s of [...G.shadows]) if (isIce(s.water) && s.state === 'swim') X.removeShadow(s);
      if (G.fish && isIce(G.fish.water) && !G.fish.ice) X.stopFishing(true);
    } else {
      if (G.fish && G.fish.ice) X.stopFishing(true);
      cutStop(); jig = null; while (holes.length) dropHole(holes[0]); while (gholes.length) dropHole(gholes[0]);
      const w = G.area === 'island' && iceW(G.px, G.pz);
      if (w && w.depth > .3) {                                    // standing out on the ice as it melts: hop back to the bank
        const P = byIce(G.px, G.pz) || PONDS[0]; let done = false, wade = null;
        const a0 = P ? Math.atan2(G.pz - P.z, G.px - P.x) : 0, d = P ? Math.hypot(G.px - P.x, G.pz - P.z) : 0;
        /* straight out from the middle is the nearest bank of a round pond; if a tree or rock stands there, fan out to either side */
        if (P) for (let k = 0; k < 13 && !done; k++) { const a = a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * .26, dx = Math.cos(a), dz = Math.sin(a);
          for (let r = k ? P.r - 1 : d; r < P.r + 6; r += .25) { const x = P.x + dx * r, z = P.z + dz * r; if (blocked0(x, z)) { if (r > P.r) break; continue; }
            if (Wd.waterAt(x, z)) { if (!wade) wade = [x, z]; continue; }
            G.px = x; G.pz = z; G.py = walkH0(x, z); done = true; break; }
        }
        if (!done && wade) { G.px = wade[0]; G.pz = wade[1]; G.py = walkH0(G.px, G.pz); }   /* no dry step anywhere: the shallows will do */
        if (G.started) X.toast('The ice is melting! You hop back to the bank.', 3000);
      }
    }
  }
  function patchWorld() {
    blocked0 = Wd.blocked; walkH0 = Wd.walkH;
    /* only your own small steps may go out on the ice (islanders stay on the bank, so a thaw never strands them) */
    Wd.blocked = function (x, z, fromY) {
      if (frozen && G.area === 'island' && Math.abs(x - G.px) < 1 && Math.abs(z - G.pz) < 1) {
        const w = iceW(x, z);
        if (w && !Wd.deckAt(x, z)) { for (const c of (Wd.collidersNear ? Wd.collidersNear(x, z, 0) : Wd.COLLIDERS)) { const dx = x - c.x, dz = z - c.z; if (dx * dx + dz * dz < c.r * c.r) return true; } for (const h of holes) if (Math.hypot(x - h.x, z - h.z) < .45) return true; for (const h of gholes) if (Math.hypot(x - h.x, z - h.z) < .45) return true; return false; }
      }
      return blocked0(x, z, fromY);
    };
    Wd.walkH = function (x, z) { const h = walkH0(x, z); if (frozen) { const w = iceW(x, z); if (w && w.y + .08 > h) return w.y + .08; } return h; };
  }
  function nearHole() { let b = null, bd = HOLE_NEAR; for (const h of holes) { const d = Math.hypot(h.x - G.px, h.z - G.pz); if (d < bd && h.life > 4) { bd = d; b = h; } } for (const h of gholes) { const d = Math.hypot(h.x - G.px, h.z - G.pz); if (d < bd && h.until - nowS() > 4) { bd = d; b = h; } } return b; }
  /* where a hole would go: one step ahead, on ice with enough water under it */
  function cutSpot() {
    const x = G.px + Math.sin(G.ry) * 1.05, z = G.pz + Math.cos(G.ry) * 1.05, w = iceW(x, z); if (!w || w.depth < .5 || Wd.deckAt(x, z)) return null;
    spot.x = x; spot.z = z; spot.y = w.y; spot.type = w.type; return spot;
  }
  function startCut(sp) {
    if (cut || G.fish) return; cut = { x: sp.x, z: sp.z, y: sp.y, type: sp.type, t: 0, auto: !G.holding, px: G.px, pz: G.pz };
    auger.position.set(cut.x, cut.y + .08, cut.z); X.island.add(auger); X.AU.sfx('ui');
  }
  function cutStop() { if (!cut) return; cut = null; X.AU.reel(false); if (auger) X.island.remove(auger); if (mode === 'cut') show(''); }
  function addHole(c, guest) {
    if (!guest) while (holes.length >= HOLE_MAX) dropHole(holes[0]);
    const g = new T.Group(), d = new T.Mesh(holeGeo, holeMat), r = new T.Mesh(rimGeo, rimMat); const ed = new T.Mesh(edgeGeo, edgeMat); d.position.y = .012; r.position.y = .008; ed.position.y = .006; d.renderOrder = 5; r.renderOrder = ed.renderOrder = 4; g.add(ed, r, d); g.position.set(c.x, c.y + .07, c.z); X.island.add(g);
    if (guest) { gholes.push({ x: c.x, z: c.z, y: c.y, type: c.type, life: HOLE_LIFE, g, guest: guest.pid, name: guest.name, until: c.until }); return; }
    holes.push({ x: c.x, z: c.z, y: c.y, type: c.type, life: HOLE_LIFE, g, until: nowS() + HOLE_LIFE });   // until = when it freezes over, as family are told (kept within 20 s of the truth, see iceUpdate)
  }
  function dropHole(h) { const L = h.guest ? gholes : holes, i = L.indexOf(h); if (i < 0) return; L.splice(i, 1); X.island.remove(h.g); if (G.fish && G.fish.ice === h) X.stopFishing(true); }
  /* family's holes, as NNShared says they stand now: cut the new ones into my ice, take away the ones that have gone */
  function syncHoles() {
    const S = SHW(), want = []; if (S && frozen) for (const o of S.placed()) for (const h of o.h) { const w = iceW(h.x, h.z); if (w && w.depth >= .5 && !Wd.deckAt(h.x, h.z) && want.length < 8) want.push({ pid: o.pid, name: o.name, x: h.x, z: h.z, y: w.y, type: w.type, until: h.until }); }
    for (const h of gholes.slice()) { const m = want.find(q => q.pid === h.guest && Math.hypot(q.x - h.x, q.z - h.z) < .3); if (m) { h.until = m.until; h.name = m.name; m.have = true; } else if (G.fish && G.fish.ice === h) h.until = Math.min(h.until, nowS() + 6);   /* its owner's hole has closed, but I have a line down it: it stays open for me until I am done */ else dropHole(h); }
    for (const q of want) if (!q.have) { if (!iceMeshes) buildIce(); addHole(q, q); }
  }
  function dropLine(h) {
    if (G.fish || cut) return;
    { const S = SHW(), who = S && S.busyAt(h.x, h.z, 'jig', 2.6); if (who) { X.toast(`${who} is fishing at this hole. Cut one beside it, or wait a moment.`, 3200); return; } }   /* one angler at a hole at a time: the first to start */
    G.ry = Math.atan2(h.x - G.px, h.z - G.pz);
    ownCast = true; try { X.startCast({ x: h.x, z: h.z, w: { type: h.type, y: h.y, depth: 1 } }); } finally { ownCast = false; }
    if (G.fish) { G.fish.ice = h; jig = { born: G.t, ph: 'empty', t: rnd(JIG_WAIT[0], JIG_WAIT[1]), d: 1, f: null, ip: 0, lift: 0, taps: [-9, -9, -9], used: false, msg: '', msgT: 0, a: Math.random() * 6.28, handed: false, flash: 0 }; }
  }
  const jigOn = () => !!(jig && G.fish && G.fish.ice && G.fish.state === 'wait' && !X.uiOpen());
  const jigInterest = () => .5 - .5 * Math.cos(jig.ip * 6.2832);
  function jigSay(m, t) { jig.msg = m; jig.msgT = t || 2; }
  function jigTap() {
    if (!jigOn() || performance.now() - lastTap < 90) return false; lastTap = performance.now();
    const J = jig; J.lift = 1; J.taps[0] = J.taps[1]; J.taps[1] = J.taps[2]; J.taps[2] = G.t;
    if (J.ph !== 'fish') { X.AU.sfx('ui'); J.t -= .4; return true; }
    if (G.t - J.taps[3 - JIG_FRANTIC[0]] < JIG_FRANTIC[1]) { J.d += JIG_FRANTIC[2]; X.AU.sfx('ui'); jigSay('Too jumpy! Slow and gentle…', 2.2); return true; }
    if (jigInterest() >= JIG_GOOD && !J.used) { J.used = true; J.d -= JIG_STEP; J.flash = .4; X.AU.sfx('nibble'); X.buzz && X.buzz(10); jigSay(J.d > .35 ? 'It likes that. Closer…' : 'Nearly… one more!', 1.6); }
    else { J.d += JIG_OFF; X.AU.sfx('ui'); if (!J.used) jigSay('Wait for the ring to grow wide.', 1.6); }
    return true;
  }
  function jigUpdate(dt) {
    const F = G.fish; if (!F || !F.ice) { if (jig) { jig = null; if (mode === 'jig') show(''); } return; }
    const J = jig; if (!J) return;
    if (F.state !== 'wait') { J.handed = F.state !== 'cast'; if (mode === 'jig') show(''); return; }
    if (J.handed) { J.handed = false; J.ph = 'empty'; J.f = null; J.d = 1; J.t = rnd(JIG_WAIT[0], JIG_WAIT[1]); }   // it got away at the hook: another will come
    F.wait = Math.min(F.wait, 1);                                   // (keeps the ordinary "no fish near your bobber" hint quiet)
    J.lift = Math.max(0, J.lift - dt * 3.2); J.msgT -= dt; J.flash = Math.max(0, J.flash - dt); J.a += dt * .5;
    if (J.ph === 'empty') {
      J.t -= dt; if (J.t <= 0) { const f = roll('ice', F.water); if (f) { J.f = f; J.ph = 'fish'; J.d = 1; J.ip = 0; J.used = false; J.per = Math.max(1.3, JIG_PERIOD - (f.rarity - 1) * .12); } else J.t = 4; }
    } else {
      const was = J.ip % 1; J.ip += dt / J.per; if (J.ip % 1 < was) J.used = false;
      J.d += JIG_DRIFT * dt;
      if (J.d >= JIG_GONE) { J.ph = 'empty'; J.f = null; J.t = rnd(JIG_WAIT[0], JIG_WAIT[1]); jigSay('It lost interest and drifted off. Another will come.', 3); X.AU.sfx('escape'); }
      else if (J.d <= 0) {                                          // it takes the lure: the ordinary bite, hook and reel bring it up
        const h = F.ice, s = X.makeShadow(h.x, h.z, { type: h.type, y: h.y }, J.f); s.ice = 1; s.state = 'approach'; s.dir = Math.atan2(G.pz - h.z, G.px - h.x); G.shadows.push(s);
        F.target = s; F.state = 'nibble'; F.nibbles = 0; F.next = .05; J.handed = true; J.ph = 'empty'; J.f = null; show(''); return;
      }
    }
    show('jig', J.msgT > 0 ? J.msg : J.ph === 'empty' ? 'The line is down. Waiting for a shadow…' : (X.TOUCH ? 'Tap the hole when the ring is wide' : 'Space or click when the ring is wide'));
    drawJig(J);
  }
  /* the view down the hole: lure in the middle, the shadow drifting below, the ring of interest */
  function drawJig(J) {
    const c = $('waysJig'), g = c.getContext('2d'), R = 150; g.clearRect(0, 0, 300, 300);
    g.fillStyle = '#f4fbff'; g.beginPath(); g.arc(R, R, 148, 0, 6.3); g.fill();
    g.strokeStyle = '#b9d6e8'; g.lineWidth = 3; g.beginPath(); g.arc(R, R, 146, 0, 6.3); g.stroke();
    const w = g.createRadialGradient(R, R, 10, R, R, 126); w.addColorStop(0, '#3a86a8'); w.addColorStop(1, '#1a4f6c'); g.fillStyle = w; g.beginPath(); g.arc(R, R, 124, 0, 6.3); g.fill();
    g.save(); g.beginPath(); g.arc(R, R, 124, 0, 6.3); g.clip();
    if (J.ph === 'fish') {
      const near = Math.max(0, Math.min(1, 1 - J.d)), orbit = 26 + J.d * 62, fx = R + Math.cos(J.a) * orbit, fy = R + Math.sin(J.a) * orbit * .8, sz = (24 + (J.f.shadow || 2) * 6) * (.6 + near * .55);
      g.save(); g.translate(fx, fy); g.rotate(J.a + Math.PI / 2 + Math.sin(G.t * 3) * .15); g.fillStyle = `rgba(6,24,38,${.5 + near * .42})`;
      g.beginPath(); g.ellipse(0, 0, sz, sz * .36, 0, 0, 6.3); g.fill(); g.beginPath(); g.moveTo(-sz * .8, 0); g.lineTo(-sz * 1.4, -sz * .34); g.lineTo(-sz * 1.4, sz * .34); g.closePath(); g.fill(); g.restore();
      const it = jigInterest(), good = it >= JIG_GOOD && !J.used;
      g.strokeStyle = good ? '#ffd84a' : 'rgba(255,255,255,.55)'; g.lineWidth = good ? 9 : 4; g.beginPath(); g.arc(R, R, 22 + it * 84, 0, 6.3); g.stroke();
      if (J.flash > 0) { g.strokeStyle = `rgba(255,240,160,${J.flash * 2})`; g.lineWidth = 14; g.beginPath(); g.arc(R, R, 112, 0, 6.3); g.stroke(); }
    }
    g.restore();
    const ly = R - J.lift * 16 + Math.sin(G.t * 2) * 2;
    g.strokeStyle = '#fff6dc'; g.lineWidth = 2; g.beginPath(); g.moveTo(R, 0); g.lineTo(R, ly - 10); g.stroke();
    g.fillStyle = '#e8402e'; g.beginPath(); g.arc(R, ly - 4, 9, Math.PI, 0); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(R, ly - 4, 9, 0, Math.PI); g.fill();
    if (J.ph === 'fish') { const near = Math.max(0, Math.min(1, 1 - J.d)); g.fillStyle = 'rgba(46,32,22,.8)'; g.fillRect(95, 238, 110, 13); g.fillStyle = '#ffd84a'; g.fillRect(98, 241, 104 * near, 7); }
  }
  function iceUpdate(dt, c) {
    /* a brand-new angler learns at the pond, so it stays open water until their first three fish are caught */
    setFrozen(c.season === 3 && X.save.stats.caught >= 3);
    if (iceMat) { const want = frozen ? .9 : 0; iceMat.opacity += (want - iceMat.opacity) * Math.min(1, dt * 1.5); const vis = iceMat.opacity > .02; for (const m of iceMeshes) { const P = m.userData.P; m.visible = vis && G.area === 'island' && Math.hypot(G.px - P.x, G.pz - P.z) < P.r + ICE_FAR; } if (vis) rimMat.opacity = .95; }
    if (!frozen) return;
    if (G.area === 'island' && !G.fish && iceW(G.px, G.pz)) G.fishCred = Math.max(G.fishCred || 0, 1);   // (keeps the "walk along the water" hint quiet out on the ice)
    for (let i = holes.length - 1; i >= 0; i--) { const h = holes[i]; if (!(G.fish && G.fish.ice === h)) h.life -= dt; const k = Math.min(1, Math.max(0, h.life / 5)); h.g.scale.setScalar(.25 + k * .75); if (Math.abs(nowS() + h.life - h.until) > 20) h.until = nowS() + h.life; if (h.life <= 0) dropHole(h); }
    { const t = nowS(); for (let i = gholes.length - 1; i >= 0; i--) { const h = gholes[i], left = G.fish && G.fish.ice === h ? Math.max(6, h.until - t) : h.until - t, k = Math.min(1, Math.max(0, left / 5)); h.g.scale.setScalar(.25 + k * .75); if (left <= 0) dropHole(h); } }
    /* two of us dropped a line in the same hole in the same instant: the one whose id sorts first keeps it, the other steps back kindly */
    if (jig && G.fish && G.fish.ice && G.t - jig.born < 3 && G.t - jig.born > .6) { const S = SHW(), who = S && S.busyAt(G.fish.ice.x, G.fish.ice.z, 'jig', 2.6, true); if (who) { X.stopFishing(true); X.toast(`${who} dropped a line here just before you. Cut a hole beside theirs.`, 3400); } }
    if (gholes.length && !G.fish && !cut) { const h = nearHole(); if (h && h.guest && X.once) X.once('ghole', `${h.name} cut this hole, and it is yours to fish in too. One angler at a hole at a time.`, 4600); }
    if (cut) {
      if (quiet() || G.fish || Math.hypot(G.px - cut.px, G.pz - cut.pz) > .3) { cutStop(); return; }
      if (!cut.auto && !G.holding) { const short = cut.t > .15; cutStop(); if (short) X.toast('Keep holding until the auger is through.', 2000); return; }
      cut.t += dt; X.AU.reel(true, .2 + .6 * cut.t / CUT_T); auger.rotation.y += dt * 11; auger.position.y = cut.y + .08 - .28 * cut.t / CUT_T;
      show('cut', 'Cutting a hole…'); $('waysCut').firstChild.style.width = Math.min(100, cut.t / CUT_T * 100) + '%';
      if (cut.t >= CUT_T) { const c2 = cut; cutStop(); addHole(c2); X.AU.sfx('splash'); X.buzz && X.buzz([20, 30, 20]); X.surfaceRing(c2.x, c2.y + .05, c2.z, .7); }
    }
    jigUpdate(dt);
  }

  /* ================= 3. lantern fishing ================= */
  let lan = null, lanG = null, lanDisc = null, lanLight = null, lanGlow = null, lanBox = null, lanWhere = null; const lanP = { px: 0, pz: 0, y: 0, x: 0, z: 0, wy: 0, type: '' };
  function buildLantern() {
    lanLight = new T.PointLight('#ffc070', 0, 10, 1.6); lanLight.position.set(0, -50, 0); X.island.add(lanLight);   // made once at the start and left dark, so lighting it later costs nothing
    lanG = new T.Group();
    const wood = new T.MeshLambertMaterial({ color: '#7a5232' }), pole = new T.Mesh(new T.CylinderGeometry(.04, .055, 1.55, 6), wood); pole.position.y = .78;
    const arm = new T.Mesh(new T.BoxGeometry(.05, .05, .42), wood); arm.position.set(0, 1.55, .18);
    lanBox = new T.Mesh(new T.BoxGeometry(.24, .3, .24), new T.MeshLambertMaterial({ color: '#ffe0a0', emissive: '#ffb050', emissiveIntensity: 1.3 })); lanBox.position.set(0, 1.32, .36);
    const cap2 = new T.Mesh(new T.ConeGeometry(.2, .14, 4), new T.MeshLambertMaterial({ color: '#4a3020' })); cap2.position.set(0, 1.54, .36); cap2.rotation.y = Math.PI / 4;
    lanGlow = new T.Sprite(new T.SpriteMaterial({ map: Wd.TX.glow, color: '#ffd9a0', blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: .8 })); lanGlow.scale.set(2.4, 2.4, 1); lanGlow.position.set(0, 1.32, .36);
    lanG.add(pole, arm, lanBox, cap2, lanGlow);
    const dg = new T.CircleGeometry(1, 36); dg.rotateX(-Math.PI / 2);
    lanDisc = new T.Mesh(dg, new T.MeshBasicMaterial({ map: Wd.TX.glow, color: '#ffc870', blending: T.AdditiveBlending, transparent: true, opacity: 0, depthWrite: false })); lanDisc.renderOrder = 4;
  }
  /* where the lantern would stand (the last dry step toward the water) and where its light would fall */
  /* ---- family's lanterns (one shared world): drawn for everyone, and fish gather in their light for whoever stands by ---- */
  const glans = []; let gT = 0;
  function glanDrop(L) { const i = glans.indexOf(L); if (i < 0) return; glans.splice(i, 1); X.island.remove(L.g, L.disc); L.disc.material.dispose(); if (Wd.lanterns) { const k = Wd.lanterns.indexOf(L.where); if (k >= 0) Wd.lanterns.splice(k, 1); } }
  function syncLans() {
    const S = SHW(), want = [], night = G.clock && G.clock.part === 'night';
    if (S && night && lanG) for (const o of S.placed()) { const l = o.l; if (!l || want.length >= 4) continue; const w = Wd.waterAt(l.x, l.z); if (!w || !LAN_WATERS[w.type] || (frozen && isIce(w.type)) || w.depth < .1) continue; want.push({ pid: o.pid, name: o.name, px: l.px, pz: l.pz, x: l.x, z: l.z, wy: w.y, type: w.type }); }
    for (const L of glans.slice()) { const m = want.find(q => q.pid === L.pid && Math.hypot(q.px - L.px, q.pz - L.pz) < .3 && Math.hypot(q.x - L.x, q.z - L.z) < .3); if (m) { m.have = true; L.name = m.name; } else glanDrop(L); }
    for (const q of want) if (!q.have) { const L = Object.assign({ y: Wd.walkH(q.px, q.pz), t: 0, next: LAN_FIRST, k: 0, guest: 1, where: [q.px, q.pz] }, q);
      L.g = lanG.clone(); L.g.position.set(L.px, L.y, L.pz); L.g.rotation.y = Math.atan2(L.x - L.px, L.z - L.pz);
      L.disc = new T.Mesh(lanDisc.geometry, lanDisc.material.clone()); L.disc.renderOrder = 4; L.disc.position.set(L.x, L.wy + .07, L.z); L.disc.scale.setScalar(LAN_R * 1.35); L.disc.material.opacity = 0;
      X.island.add(L.g, L.disc); if (Wd.lanterns) Wd.lanterns.push(L.where); glans.push(L); }
  }
  function syncGuests() { try { syncHoles(); syncLans(); } catch (e) { console.error(e); } }
  /* the lantern whose light I am fishing by: my own if I am near it, else a family member's */
  function lanFor() {
    if (G.area !== 'island') return null; if (lan && Math.hypot(G.px - lan.x, G.pz - lan.z) < LAN_NEAR) return lan;
    let b = null, bd = LAN_NEAR; for (const L of glans) { const d = Math.hypot(G.px - L.x, G.pz - L.z); if (d < bd) { bd = d; b = L; } } return b;
  }
  function lanSpot() {
    if (quiet() || G.clock.part !== 'night') return null;
    const tg = X.castTarget(LAN_OUT); if (!tg || !LAN_WATERS[tg.w.type] || (frozen && isIce(tg.w.type))) return null;
    const fx = Math.sin(G.ry), fz = Math.cos(G.ry); let px = G.px + fx * .5, pz = G.pz + fz * .5;
    for (let d = .7; d <= 1.5; d += .2) { const x = G.px + fx * d, z = G.pz + fz * d, w = Wd.waterAt(x, z); if (!Wd.deckAt(x, z) && w && w.depth > .1) break; if (!Wd.deckAt(x, z) && Math.abs(Wd.walkH(x, z) - G.py) > .6) break; px = x; pz = z; }
    lanP.px = px; lanP.pz = pz; lanP.y = Wd.walkH(px, pz); lanP.x = tg.x; lanP.z = tg.z; lanP.wy = tg.w.y; lanP.type = tg.w.type; return lanP;
  }
  function lanSet(p) {
    if (lanRestAt > Date.now()) { const m = Math.ceil((lanRestAt - Date.now()) / 60000); X.toast(`🏮 The lantern is still cooling. Give it about ${m} more minute${m === 1 ? '' : 's'}.`, 3000); return; }
    lanTake(true);
    lan = { px: p.px, pz: p.pz, y: p.y, x: p.x, z: p.z, wy: p.wy, type: p.type, t: 0, next: LAN_FIRST, k: 0 };
    lanG.position.set(lan.px, lan.y, lan.pz); lanG.rotation.y = Math.atan2(lan.x - lan.px, lan.z - lan.pz); lanDisc.position.set(lan.x, lan.wy + .07, lan.z); lanDisc.scale.setScalar(LAN_R * 1.35);
    X.island.add(lanG, lanDisc); lanLight.position.set(lan.px + Math.sin(lanG.rotation.y) * .5, lan.y + 1.5, lan.pz + Math.cos(lanG.rotation.y) * .5);
    lanWhere = [lan.px, lan.pz]; if (Wd.lanterns) Wd.lanterns.push(lanWhere);       // moths that love lanterns (finds.js) may find this one too
    X.AU.sfx('chime'); X.toast('🏮 The lantern is lit. Wait a little: fish will gather in the light.', 3200);
  }
  function lanTake(silent) {
    if (!lan) return; lan = null; X.island.remove(lanG, lanDisc); lanLight.intensity = 0; lanLight.position.y = -50; lanDisc.material.opacity = 0;
    if (lanWhere && Wd.lanterns) { const i = Wd.lanterns.indexOf(lanWhere); if (i >= 0) Wd.lanterns.splice(i, 1); } lanWhere = null;
    for (const s of G.shadows) s.lan = 0;
    if (!silent) X.AU.sfx('pop');
  }
  const lanClose = () => !!lan && Math.hypot(G.px - lan.px, G.pz - lan.pz) < 2.4;
  const lanLit = () => !!lanFor();   // by my own lantern, or by one a family member has standing
  function lanButton() {
    if (!kit().lantern || quiet() || G.fish) return;
    if (lanClose()) { lanTake(); X.toast('🏮 Lantern packed away.', 1600); return; }
    const p = lanSpot(); if (p) lanSet(p); else if (G.clock.part === 'night') X.toast('Stand at the edge of the sea, the pier, the pond or the lake, and face the water.', 3000);
  }
  function lanUpdate(dt, c) {
    if (lan && c.part !== 'night') { lanTake(true); if (G.started) X.toast('🌅 Dawn. The lantern goes out and tucks itself back in your pack.', 3600); }
    if (glans.length && c.part !== 'night') while (glans.length) glanDrop(glans[0]);
    if (G.area !== 'island') return;
    if (lan) {
      lan.t += dt; lan.k += (1 - lan.k) * Math.min(1, dt * 1.2);
      if (lan.t > LAN_BURN) { lanRestAt = Date.now() + LAN_REST * 1000; lanTake(true); if (G.started) X.toast('🏮 The lantern has burned right down and gone out. It will light again in a few minutes.', 3800); return; }
      const low = lan.t > LAN_BURN - 30 ? .55 + .45 * Math.abs(Math.sin(lan.t * 5)) : 1;   /* it gutters for the last half minute */
      const fl = (.9 + .1 * Math.sin(lan.t * 7) * Math.sin(lan.t * 2.3)) * low;
      lanLight.intensity = 1.5 * lan.k * fl; lanDisc.material.opacity = .42 * lan.k * fl; lanGlow.material.opacity = .85 * fl;
    }
    for (const g of glans) { g.t += dt; g.k += (1 - g.k) * Math.min(1, dt * 1.2); g.disc.material.opacity = .42 * g.k * (.9 + .1 * Math.sin(g.t * 7) * Math.sin(g.t * 2.3)); if (!lan) lanGlow.material.opacity = .85; }   // a family lantern: the glow and the pool of light, no lamp of its own (one real light is enough for a phone)
    const L = lanFor(); if (!L) return;                               // my own lantern, or a family member's that I am standing by
    if (L.guest && X.once) X.once('glan', `${L.name} has a fishing lantern here. Fish gather in its light for you too: cast into the glow.`, 4600);
    let inside = 0;
    for (const s of G.shadows) {                                     // fish nearby drift toward the light and linger in it
      if (s.state !== 'swim' || s.water !== L.type) continue;
      const dx = L.x - s.x, dz = L.z - s.z, d = Math.hypot(dx, dz); if (d > LAN_R + 7) continue;
      if (d < LAN_R + .5) { inside++; if (s.lan && s.life < 20) s.life = 20; }
      if (d > LAN_R * .55) s.dir += turn(s.dir, Math.atan2(dz, dx)) * Math.min(1, dt * 2.5);
    }
    L.next -= dt;
    if (L.next <= 0 && !G.running) {
      L.next = rnd(LAN_EVERY[0], LAN_EVERY[1]);
      if (inside < LAN_MAX) for (let k = 0; k < 5; k++) {
        const a = Math.random() * 6.2832, r = LAN_R + 1.5 + Math.random() * 2, x = L.x + Math.cos(a) * r, z = L.z + Math.sin(a) * r, w = X.okWater(x, z);
        if (!w || w.type !== L.type || w.depth < .45) continue;
        const f = roll('lantern', w.type); if (f) { const s = X.makeShadow(x, z, w, f); s.lan = 1; s.dir = Math.atan2(L.z - z, L.x - x); s.face = s.dir; G.shadows.push(s); } break;
      }
    }
  }

  /* ================= Barnaby's shelf ================= */
  function shopHTML() {
    const k = kit(), E = X.ECON || {}, opens = id => ((E.NEEDS || {})['kit:' + id] || {}).opens || '';
    const need = id => { const key = 'kit:' + id, t = X.needText ? X.needText(key) : ''; return t ? `<span class="need${X.meets(key) ? ' ok' : ''}">Needs ${t}.</span>` : ''; };
    const row = (id, icon, name, text) => { const price = kitCost(id); return `<div class="row"><div class="wayic">${icon}</div><div class="grow"><b>${name}${k[id] ? ' <span class="tag2">Yours</span>' : ''}</b><small>${text}${opens(id) ? ' <i>Opens: ' + opens(id).charAt(0).toLowerCase() + opens(id).slice(1) + '</i>' : ''}${k[id] ? '' : need(id)}</small></div>${k[id] ? '' : `<button class="btn p" data-way="${id}" ${X.wallet.canPay(price) ? '' : 'disabled'}>${X.wallet.label(price)}</button>`}</div>`; };
    const iceNeeds = X.needs ? X.needs('way:ice').filter(n => !n.ok && n.text) : [], iceSay = iceNeeds.length ? `<span class="need">Needs ${iceNeeds.map(n => n.text).join(' and ')}.</span>` : (X.needs ? '<span class="need ok">The ice is in now.</span>' : '');
    return '<p>Three more ways to fish. Each has a few fish that can be caught no other way.</p>' +
      row('fly', '🪶', 'Fly Rod kit', 'For the river and the clifftop river. Tap 🪶 Fly by running water, flick in time three times, and the fly lands so softly that the nearest fish swims straight to it.') +
      row('lantern', '🏮', 'Fishing Lantern', 'For night time. Tap 🏮 at the edge of the sea, the pier, the pond or the lake, and fish gather in its warm light while you wait.') +
      `<div class="row"><div class="wayic">⛄</div><div class="grow"><b>Ice auger <span class="tag2">Yours</span></b><small>Everybody has one. In winter the pond and the mountain lake freeze: walk out, cut a hole, drop a line and jig gently.${iceSay}</small></div></div>`;
  }
  function shopClick(e, rerender) {
    const b = e.target.closest('[data-way]'); if (!b) return; const id = b.dataset.way, k = kit();
    if ((id !== 'fly' && id !== 'lantern') || k[id] || b.disabled) return;
    if (!X.wallet.pay(kitCost(id), 'kit', b)) return;
    k[id] = 1; X.writeSave(); X.AU.sfx('coin'); rerender();
    X.toast(id === 'fly' ? '🪶 A Fly Rod kit! Stand by the river and tap 🪶 Fly.' : '🏮 A Fishing Lantern! Take it to the water’s edge after dark.', 4000);
  }

  /* ================= side buttons and first-time explanations ================= */
  function buttons() {
    const k = kit(), idle = !quiet() && !G.fish && !cut && !(G.aim && G.aim.t > .22);
    const f = !fly && idle && !!k.fly && !!flyWater(); bFly.className = f ? 'on' : ''; if (f && bFly.textContent !== '🪶 Fly') bFly.textContent = '🪶 Fly';
    let l = false, t = '';
    if (idle && !fly && k.lantern && G.clock.part === 'night') { if (lanClose()) { l = true; t = '🏮 Pick up'; } else if (lanSpot()) { l = true; t = lan ? '🏮 Move here' : '🏮 Set lantern'; } }
    bLan.className = l ? 'on' : ''; if (l && bLan.textContent !== t) bLan.textContent = t;
    firstTime(k, idle);
  }
  function firstTime(k, idle) {
    if (!idle || G.guide || (X.save.stats.caught || 0) < 3 || G.speed > .1) return;
    if (frozen && !k.si) { for (const P of PONDS) if (Math.hypot(G.px - P.x, G.pz - P.z) < P.r + 2.5) { k.si = 1; X.writeSave();
      X.say('Tuck', 'The water has frozen right over, and the ice is good and thick. Walk out on it, hold the button to cut a hole, then drop a line and give it a gentle jig whenever the ring grows wide.'); return; } }
    if (k.fly && !k.sf && flyWater()) { k.sf = 1; X.writeSave();
      X.say('Barnaby', 'Running water! Just the place for your fly rod. Tap 🪶 Fly, then flick each time the feather crosses the gold: three good flicks in a row and the fly lands soft as a leaf.'); return; }
    if (k.lantern && !k.sl && G.clock.part === 'night' && lanSpot()) { k.sl = 1; X.writeSave();
      X.say('Barnaby', 'Dark enough for your lantern now. Tap 🏮 Set lantern at the water’s edge, wait a little while the fish gather in the light, then cast into the glow as usual.'); }
  }

  window.NNWays = {
    frozen: () => frozen, lantern: () => lan, holes: () => holes,
    /* what family see me doing (a short flag in my position state): flicking a fly, cutting a hole, jigging through the ice */
    pose: () => fly ? 'fly' : cut ? 'cut' : G && G.fish && G.fish.ice ? 'jig' : '', guests: () => ({ glans, gholes }),
    lanAt: () => { const L = G ? lanFor() : null; return L ? { x: L.x, z: L.z } : null; },   /* where the light I am fishing by falls (its fish keep to it on every screen) */
    init(x) {
      X = x; G = X.G; Wd = X.Wd; T = window.THREE; if (!T || !Wd || !X.island || !X.addMod) return;
      PONDS = (Wd.PONDS || [Object.assign({ type: 'pond' }, Wd.POND), Object.assign({ type: 'lake' }, Wd.LAKE)]).filter(P => P && isFinite(P.x) && isFinite(P.r) && P.type); ICE = {}; for (const P of PONDS) ICE[P.type] = 1;
      buildUI(); buildLantern(); patchWorld();
      X.addMod('weight', (v, c) => { if (rolling) return c.f.need === rolling && c.f.rarity < 4 ? v * BOOST[rolling] : v; if (frozen && isIce(c.water)) return 0; });
      X.addMod('tier', B => { const k = rolling || (lanLit() ? 'lantern' : G.fish && G.fish.ice ? 'ice' : null); if (k) B.add(LUCK_SAY[k], LUCK[k]); });
      X.addMod('free', v => v || (lanLit() && !G.running)); X.addMod('cap', v => lanLit() ? v + 2 : v);
      X.on('scared', s => { const L = s && s.lan ? lanFor() : null; if (L) L.next = Math.max(L.next, LAN_EVERY[1]); });
      try { if (window.NNShared && NNShared.ON && NNShared.onPlaced) NNShared.onPlaced(syncGuests); } catch (e) {}   /* family's lanterns and ice holes changed */
      X.on('cast', tg => { if (frozen && !ownCast && tg && tg.w && isIce(tg.w.type)) { X.stopFishing(true); X.toast('It’s frozen solid! Walk out on the ice and cut a hole to fish here.', 3200); } });
      X.shopTabs.push({ k: 'ways', n: 'Ways', render: shopHTML, click: shopClick });
      X.hooks.interact.push(() => {
        if (G.area !== 'island' || G.fish || G.aim) return null;
        if (fly) return { label: 'Flick!', go: flick };
        if (!frozen) return null;
        if (cut) return { label: 'Cutting…', go() {} };
        const h = nearHole(); if (h) return { label: 'Drop line', go: () => dropLine(h) };
        const sp = cutSpot(); if (sp) return { label: 'Cut hole', go: () => startCut(sp) };
        return null;
      });
      X.tapHooks.push(() => { if (fly) { flick(); return true; } if (jigOn()) { jigTap(); return true; } return false; });
      X.hooks.update.push((dt, c) => {
        iceUpdate(dt, c); flyUpdate(dt); lanUpdate(dt, c);
        if (!fly && !cut && mode && !(mode === 'jig' && jigOn())) show('');
        if ((uiT -= dt) <= 0) { uiT = .2; buttons(); if ((gT -= .2) <= 0) { gT = 2; const S = SHW(); if (S && (glans.length || gholes.length || S.placed().length)) syncGuests(); } }   /* family's lanterns and holes are looked over again now and then: night falls, the pond freezes */
      });
      X.hooks.marks.push(m => { if (lan) m.push({ x: lan.px, z: lan.pz, i: '🏮', n: 'Your lantern', s: .9 }); for (const L of glans) m.push({ x: L.px, z: L.pz, i: '🏮', s: .8 }); });
      /* laptop keys: F = fly, L = lantern; while jigging, Space (or J) jigs instead of reeling in */
      addEventListener('keydown', e => {
        if (!G.started || X.uiOpen() || G.deco) return;
        { const el = e.target; if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return; }   /* typing to family */
        if ((e.code === 'Space' || e.code === 'KeyJ') && jigOn()) { if (!e.repeat) jigTap(); e.preventDefault(); e.stopImmediatePropagation(); return; }
        if (e.repeat) return;
        if (e.code === 'KeyF' && (fly || flyCan())) flyStart();
        if (e.code === 'KeyL') lanButton();
      }, true);
    },
    /* for testing from the console */
    dbg: { roll, flick, jigTap, state: () => ({ frozen, fly, cut, jig, lan, holes: holes.length, mode, cap }), startCut: () => { const s = cutSpot(); if (s) startCut(s); return !!s; }, dropLine: () => { const h = nearHole(); if (h) dropLine(h); return !!h; }, flyStart: () => flyStart(), lanButton: () => lanButton(), flyPos: () => fly ? flyPos() : null }
  };
})();
