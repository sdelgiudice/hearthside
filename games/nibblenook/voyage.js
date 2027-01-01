'use strict';
/* ============ Nibble Nook · voyage ============
   The rowboat: the Sea Cave, and the Open Sea.
   A boat is moored on the pier (NNWorld.SPOTS.boat) and another waits on the cave islet (SPOTS.cave). The cave can be
   rowed to only at low tide, which is the morning and the evening of the shared island clock; rowing home is always
   allowed and nothing is ever forced.

   The Open Sea (NNWorld.OPEN, water type 'open') is a wide round patch far off the south shore, reached at any tide.
   Out there you stay seated in a two-seat boat and row it about with the walk stick. There are no shadows to cast at:
   "Drop line" runs the line down past three depth bands on a side panel (hold to let line out, let go to stop). Dim
   shapes drift across the panel at their depths; one passing your hook comes up beside the boat as an ordinary shadow
   and the normal nibble, hook and reel take over, so everything else in the game works out here too.
   A second family member can climb aboard from the pier and fish from the other seat: the rower's place is the boat's,
   the passenger's place follows it. Only short flags go on the live state (sb, sh); nothing is sent while alone.

   Save: save.seaTrips (trips out to sea), save.seaTold (an islander has suggested the trip). Both merge in NN_MERGE.
   Exposes window.NNVoyage = { init(X), lowTide(c), nextLow(c), onIslet(), row(to), atSea(), heading(), sea() }. */
(function(){
  let X, G, Wd, fade = null, rowing = false, pin = null, wasLow = null;
  const NEAR = 1.6;                                    // how close to a mooring the action button becomes "Boat"

  /* ---- Open Sea numbers (first guesses, not tuned by play) ---- */
  const ROW_SPEED = .42;         // the boat moves at this share of walking speed
  const SEAT = 1.2;              // how far the second seat is in front of the rower
  const LINE_SPEED = .24;        // share of the full depth the line runs out each second while the button is held
  const LINE_MIN = .1;           // a quick tap stops here, in the Shallows
  const DEPTH_M = 60;            // metres shown at full depth
  const LINE_X = .72;            // where the line hangs across the panel (0 left .. 1 right), clear of the band names
  const BITE_TOL = .075;         // how close (as a share of the full depth) a shape must pass to the hook
  const SHAPE_GAP = [2.6, 5.5];  // seconds between new shapes on the panel (halved while bait is out)
  const SHAPE_MAX = 5;           // most shapes drifting at once
  const BAND_SHARE = [.46, .32, .22];   // how often a new shape belongs to Shallows / Blue water / The deep
  const GHOST = .3;              // chance a new shape is one your rod can't tempt yet (it only looks, and swims on)
  const HAUL = 1;                // the haul from the very bottom is (1 + HAUL) times as long as from the surface
  const SEA_PITCH = .45;         // the camera looks more level out there, so the island shows on the horizon
  const SEA_VIEW = 28;           // how much further the haze starts out at sea, when the Open Sea is SEA_GAP beyond the pier end (more when it is further)
  const SEA_GAP = 56;
  const ROW_PACE = 60;           // a trip takes one second on the veil for every this many units rowed, between ROW_MIN and ROW_MAX: a short pleasant voyage, never a wait
  const ROW_MIN = .9, ROW_MAX = 2.4;
  const BANDS = ['Shallows', 'Blue water', 'The deep'];
  const RAR_W = [60, 25, 10, 4, 1.2];

  let sea = null;                // null on land; out there: { role:'row'|'ride', owner, h, x, z, line, ld, ... }
  let rollBand = -1, ghostT = 0, mates = '', hintT = 0;
  const shapes = [];             // the dim shapes on the depth panel: { x, y, v, f, ghost, ph }
  let shapeT = 1.5;
  let ui = null, cv = null, ctx = null, tip = null, homeBtn = null, drawT = 0;
  let myBoat = null, parts = null, buoy = null, gulls = [];
  const pboats = new Map();      // other rowers' boats, by player id

  const lowTide = c => { c = c || X.clock(); return c.part === 'morning' || c.part === 'evening'; };
  /* when the tide is next low: { part, hours (in-game), mins (real minutes; an in-game hour is 15 real minutes) } */
  function nextLow(c) {
    c = c || X.clock(); if (lowTide(c)) return { part: c.part, hours: 0, mins: 0 };
    const h = c.hour, at = h >= 10 && h < 17 ? 17 : 5, hours = (at - h + 24) % 24;
    return { part: at === 17 ? 'evening' : 'morning', hours, mins: Math.max(1, Math.round(hours * (X.DAY_MS || 21600000) / 24 / 60000)) };
  }
  const onIslet = () => { const C = Wd.CAVE; return G.area === 'island' && Math.hypot(G.px - C.x, G.pz - C.z) < C.r + 3; };
  const near = s => Math.hypot(G.px - s.x, G.pz - s.z) < NEAR || Math.hypot(G.px - s.at.x, G.pz - s.at.z) < NEAR + .9;
  const span = m => { if (m < 2) return 'a minute or so'; if (m < 60) return `about ${m} minutes`; const h = Math.floor(m / 60), r = Math.round((m % 60) / 5) * 5; return `about ${h} hour${h > 1 ? 's' : ''}${r ? ` and ${r} minutes` : ''}`; };
  const angTo = (a, b) => { let d = (b - a) % 6.28319; if (d > Math.PI) d -= 6.28319; if (d < -Math.PI) d += 6.28319; return d; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  /* where things are, read from the world every time: the pier end, how far out the Open Sea lies, and which way is out to sea from the pier */
  const pierEnd = () => Wd.SPOTS.pierEnd || Wd.SPOTS.boat;
  const seaGap = () => { const O = Wd.OPEN, e = pierEnd(); return O ? Math.hypot(O.x - e.x, O.z - e.z) : 0; };
  const seaward = () => { const O = Wd.OPEN, e = pierEnd(), d = seaGap() || 1; return O ? [(O.x - e.x) / d, (O.z - e.z) / d] : [0, 1]; };
  const seaView = () => SEA_VIEW + Math.max(0, seaGap() - SEA_GAP) * .5;
  /* a passenger steps out beside the rower, not on top of them: a little away from the boat and a step toward the shore */
  function stepOut() { const S = Wd.SPOTS.boat, u = seaward(), ax = S.x - S.at.x, az = S.z - S.at.z, al = Math.hypot(ax, az) || 1;
    for (const k of [1, .6, .3, 0]) { const x = S.x + ax / al * .5 * k - u[0] * 1.2 * k, z = S.z + az / al * .5 * k - u[1] * 1.2 * k; if (!Wd.waterAt(x, z) || Wd.deckAt(x, z)) return { x, z, ry: S.ry }; }
    return S; }

  function veil() {
    if (fade) return fade;
    fade = document.createElement('div');
    fade.style.cssText = 'position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;text-align:center;padding:24px;' +
      'background:linear-gradient(#17405a,#0c2233);color:#fff6e4;font:600 clamp(18px,5vmin,28px) Fredoka,"Trebuchet MS",sans-serif;' +
      'opacity:0;pointer-events:none;transition:opacity .45s ease;';
    fade.innerHTML = '<div><div data-t></div><div data-s style="margin-top:14px;font-size:.62em;font-weight:500;opacity:.8;letter-spacing:.35em"></div></div>';
    document.body.appendChild(fade); return fade;
  }
  /* every trip: fade out, be moved, fade back in */
  function trip(text, move, done, far) {
    if (rowing || G.area !== 'island') return false; rowing = true;
    const v = veil(), vt = v.querySelector('[data-t]'), vs = v.querySelector('[data-s]'); X.closeAll && X.closeAll(); if (G.fish) X.stopFishing(true);
    const hold = clamp((far || 0) / ROW_PACE, ROW_MIN, ROW_MAX), strokes = Math.max(1, Math.round(hold / .62));   // the further the row, the more strokes of the oars you hear
    vt.textContent = text; vs.textContent = ''; v.style.pointerEvents = 'auto'; v.style.opacity = '1'; X.AU.sfx('splash');
    for (let i = 1; i <= strokes; i++) setTimeout(() => { if (!rowing) return; vs.textContent = '\u3030'.repeat(i); X.AU.sfx('plop'); }, 380 + (i - 1) * 620);
    setTimeout(() => {
      try { move(); } catch (e) { if (window.NNSafe) NNSafe.oops(e, 'voyage'); }
      G.py = Wd.walkH(G.px, G.pz); G.yaw = 0; G.speed = 0; G.snapCam = true;
      X.AU.sfx('plop'); setTimeout(() => X.AU.sfx('splash'), 380);
      setTimeout(() => { v.style.opacity = '0'; v.style.pointerEvents = 'none'; rowing = false; pin = null; wasLow = lowTide(); try { done && done(); } catch (e) { if (window.NNSafe) NNSafe.oops(e, 'voyage'); } }, 850);
    }, 520 + hold * 1000 - ROW_MIN * 1000 + 380);
    return true;
  }
  /* to the cave islet or back to the pier */
  function row(to) {
    if (to === 'sea') { toSea('row'); return; }
    if (sea) { leaveSea('home'); return; }
    const S = Wd.SPOTS, s = to === 'cave' ? S.cave : S.boat;
    trip(to === 'cave' ? '🚣 Rowing out to the Sea Cave…' : '🚣 Rowing home…',
      () => { G.px = s.x; G.pz = s.z; G.ry = s.ry; pin = s; },
      () => { X.toast(to === 'cave' ? '💎 The Sea Cave! Strange fish live in the glowing pool.' : '🏝️ Back on the pier, safe and dry.', 3200); X.emit('voyage', to); },
      Math.hypot(S.cave.x - S.boat.x, S.cave.z - S.boat.z));
  }

  /* ================= the Open Sea ================= */
  const fwd = h => [Math.sin(h), Math.cos(h)];
  /* family who are out there rowing a boat with its second seat free */
  function boatsOut() {
    const out = []; if (!X.NET || !X.NET.count()) return out; const P = X.NET.peers();
    for (const [id, p] of P) { const st = p.state; if (!st || p.away || st.a !== 'island' || st.sb !== 1) continue;
      let taken = false; for (const [id2, q] of P) if (q.state && q.state.sb === id) taken = true;
      if (!taken) out.push({ id, name: p.name || 'Friend' }); }
    return out;
  }
  function seatOf(owner) {   // where the passenger sits: just in front of the rower, as the rower is drawn here
    const p = X.NET && X.NET.peers().get(owner), v = X.peerViews.get(owner); if (!p || !p.state || p.state.sb !== 1 || p.state.a !== 'island') return null;
    const h = isFinite(p.state.sh) ? +p.state.sh : 0, f = fwd(h), at = v && v.area === 'island' ? v.g.position : p.state;
    return { x: at.x + f[0] * SEAT, z: at.z + f[1] * SEAT, h };
  }
  function toSea(role, owner) {
    if (sea) return; const O = Wd.OPEN; let name = '';
    if (role === 'ride') { const p = X.NET && X.NET.peers().get(owner); if (!seatOf(owner)) { X.toast('The boat has moved on. Try again in a moment.'); return; } name = p.name || 'Friend'; }
    trip(role === 'ride' ? `🚣 Rowing out to join ${name}…` : '🚣 Rowing out to sea…', () => {
      const keep = G.pitch; let at = null;
      if (role === 'ride') at = seatOf(owner);
      if (role === 'ride' && !at) { const s = Wd.SPOTS.boat; G.px = s.x; G.pz = s.z; G.ry = s.ry; pin = s; return; }   // they rowed home meanwhile
      if (!at) { const u = seaward(); at = { x: O.x - u[0] * O.r * .5, z: O.z - u[1] * O.r * .5, h: Math.atan2(u[0], u[1]) }; }   /* arrive on the island's side of the patch, bow to the open water */
      G.px = at.x; G.pz = at.z; G.ry = at.h; G.pitch = SEA_PITCH; O.hold = role === 'ride';
      sea = { role, owner: owner || null, h: at.h, x: at.x, z: at.z, line: null, ld: null, keep, oar: 0, wake: 0, gone: 0, t: 0, k: 0 };
      shapes.length = 0; shapeT = 1.2; mates = '';
      document.body.classList.add('atsea'); buildSea(); if (myBoat) myBoat.visible = role === 'row';
    }, () => {
      if (!sea) { X.toast('The boat rowed home before you reached it.', 3200); return; }
      const save = X.save, first = !save.seaTrips; save.seaTrips = (save.seaTrips || 0) + 1; save.seaTold = 1; X.writeSave();
      X.toast(role === 'ride' ? `🌊 You climbed aboard with ${name}. Drop a line from your seat!` : first ? '🌊 The Open Sea! No shadows out here: drop your line and watch the depths.' : '🌊 The Open Sea. Row about, then drop a line.', 4200);
      X.emit('voyage', 'sea');
    }, seaGap());
  }
  function leaveSea(why) {
    if (!sea || rowing) return; const S = Wd.SPOTS.boat;
    trip(why === 'drift' ? '🚣 The boat is heading home…' : '🚣 Rowing home…', () => {
      const s = sea; sea = null; Wd.OPEN.hold = false; if (s) G.pitch = s.keep || G.pitch;
      const ride = s && s.role === 'ride', at = ride ? stepOut() : S;
      G.px = at.x; G.pz = at.z; G.ry = at.ry; pin = at; if (myBoat) myBoat.visible = false; document.body.classList.remove('atsea', 'seaidle'); showUI(false);
    }, () => { X.toast(why === 'drift' ? '🏝️ The boat brought you back to the pier.' : why === 'seat' ? '🏝️ That seat was taken, so you rowed back to the pier.' : '🏝️ Back on the pier, safe and dry.', 3400); X.emit('voyage', 'home'); }, seaGap());
  }

  /* ---- things out there: my boat, other rowers' boats, a buoy and a few gulls ---- */
  function boatParts() {
    if (parts) return parts; const T = Wd.TX, lam = o => new THREE.MeshLambertMaterial(o);
    parts = {
      hullG: new THREE.SphereGeometry(1, 14, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), deckG: new THREE.CircleGeometry(1, 16), rimG: new THREE.TorusGeometry(1, .06, 6, 20),
      benchG: new THREE.BoxGeometry(.34, .07, 1.36), shaftG: new THREE.CylinderGeometry(.035, .035, 1.9, 5), bladeG: new THREE.BoxGeometry(.22, .03, .55), postG: new THREE.CylinderGeometry(.03, .03, .5, 5), lampG: new THREE.SphereGeometry(.11, 8, 6),
      hullM: lam({ map: T.wood, color: '#5fa0c8', side: THREE.DoubleSide }), deckM: lam({ map: T.wood, color: '#f0c890' }), trimM: lam({ color: '#f6efe0' }), oarM: lam({ map: T.bark }),
      lampM: new THREE.MeshBasicMaterial({ color: '#ffe9a0' })
    };
    return parts;
  }
  /* a two-seat rowboat, about 4.4 long, bow toward +X; userData.oars = the two oar pivots */
  function makeBoat() {
    const P = boatParts(), g = new THREE.Group(), L = 2.2, Wd2 = .86;
    const hull = new THREE.Mesh(P.hullG, P.hullM); hull.scale.set(L, .7, Wd2); g.add(hull);
    const deck = new THREE.Mesh(P.deckG, P.deckM); deck.rotation.x = -Math.PI / 2; deck.scale.set(L * .88, Wd2 * .88, 1); deck.position.y = -.32; g.add(deck);
    const rim = new THREE.Mesh(P.rimG, P.trimM); rim.rotation.x = Math.PI / 2; rim.scale.set(L, Wd2, 1); g.add(rim);
    for (const bx of [-SEAT / 2 - .32, SEAT / 2 - .32]) { const b = new THREE.Mesh(P.benchG, P.trimM); b.position.set(bx, -.12, 0); g.add(b); }
    const oars = [];
    for (const sz of [-1, 1]) { const o = new THREE.Group(); o.position.set(-SEAT / 2 + .15, .05, sz * .8); o.userData.sz = sz;
      const sh = new THREE.Mesh(P.shaftG, P.oarM); sh.rotation.x = Math.PI / 2; sh.position.z = sz * .45; o.add(sh);
      const bl = new THREE.Mesh(P.bladeG, P.trimM); bl.position.z = sz * 1.5; o.add(bl); g.add(o); oars.push(o); }
    const post = new THREE.Mesh(P.postG, P.oarM); post.position.set(L - .35, .25, 0); g.add(post);
    const lamp = new THREE.Mesh(P.lampG, P.lampM); lamp.position.set(L - .35, .55, 0); g.add(lamp);
    g.userData.oars = oars; return g;
  }
  /* put a boat under a rower: (x, z) is the rower's seat, h the heading, k how hard they are rowing (0..1) */
  function poseBoat(b, x, z, h, k, t) {
    const f = fwd(h); b.position.set(x + f[0] * SEAT / 2, .44 + Math.sin(t * 1.4) * .04, z + f[1] * SEAT / 2);
    b.rotation.set(Math.sin(t * 1.1) * .035, h - Math.PI / 2, Math.sin(t * .9 + 1) * .03, 'YXZ');
    for (const o of b.userData.oars) { const sz = o.userData.sz, a = Math.sin(t * 3.2) * k; o.rotation.y = sz * (.25 + a * .55); o.rotation.x = sz * (.1 + Math.max(0, Math.cos(t * 3.2)) * .22 * k); }
  }
  function buildSea() {
    if (!myBoat) { myBoat = makeBoat(); myBoat.visible = false; X.island.add(myBoat); }
    if (buoy) return; const O = Wd.OPEN, lam = o => new THREE.MeshLambertMaterial(o);
    buoy = new THREE.Group(); buoy.position.set(O.x + 6, 0, O.z + 4);
    { const red = lam({ color: '#d8483a' }), white = lam({ color: '#f6efe0' });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(.55, .7, .7, 12), red); base.position.y = .2; buoy.add(base);
      const mid = new THREE.Mesh(new THREE.CylinderGeometry(.34, .55, .8, 12), white); mid.position.y = .95; buoy.add(mid);
      const top = new THREE.Mesh(new THREE.ConeGeometry(.34, .6, 12), red); top.position.y = 1.65; buoy.add(top);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: Wd.TX.glow, color: '#ffd86a', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); glow.scale.set(2.6, 2.6, 1); glow.position.y = 2.05; buoy.add(glow); buoy.userData.glow = glow; }
    X.island.add(buoy);
    const wingG = new THREE.BoxGeometry(.9, .04, .3); wingG.translate(.45, 0, 0); const bodyG = new THREE.SphereGeometry(.16, 8, 6), gullM = new THREE.MeshLambertMaterial({ color: '#fbfaf4', emissive: '#55585c' });
    for (let i = 0; i < 4; i++) { const g = new THREE.Group(), b = new THREE.Mesh(bodyG, gullM); b.scale.set(1, .8, 2.1); g.add(b); g.scale.setScalar(.75);
      const l = new THREE.Mesh(wingG, gullM), r = new THREE.Mesh(wingG, gullM); r.rotation.y = Math.PI; g.add(l, r);
      g.userData = { l, r, a: i * 1.7, rad: 10 + i * 3.2, y: 2.3 + i * .45, sp: (i % 2 ? -1 : 1) * (.32 - i * .04), cx: O.x + (i - 1.5) * 5, cz: O.z + (i % 2 ? 4 : -5) }; X.island.add(g); gulls.push(g); }
  }
  function updateScenery(dt) {
    if (!buoy) return; const t = G.t, night = Wd.nightness ? Wd.nightness() : 0;
    buoy.position.y = Math.sin(t * 1.3) * .08; buoy.rotation.z = Math.sin(t * .9) * .09; buoy.rotation.x = Math.sin(t * 1.1 + 1) * .07; buoy.userData.glow.material.opacity = night * (.55 + .35 * Math.sin(t * 2.2));
    for (const g of gulls) { const u = g.userData; u.a += dt * u.sp; if (sea) { u.cx += (sea.x - u.cx) * dt * .12; u.cz += (sea.z - u.cz) * dt * .12; }
      g.position.set(u.cx + Math.cos(u.a) * u.rad, u.y + Math.sin(t * .7 + u.rad) * .5, u.cz + Math.sin(u.a) * u.rad); g.rotation.y = -u.a + (u.sp > 0 ? -Math.PI : 0);
      const fl = Math.sin(t * 5 + u.rad) * .45; u.l.rotation.z = fl; u.r.rotation.z = -fl; }
  }
  /* other rowers' boats: one under every family member whose state says they are rowing */
  function updatePeerBoats() {
    const live = X.NET && X.NET.count() > 0 && G.area === 'island';
    if (live) for (const [id, p] of X.NET.peers()) { const st = p.state, v = X.peerViews.get(id);
      if (!st || st.sb !== 1 || st.a !== 'island' || !v || v.area !== 'island') continue;
      let b = pboats.get(id); if (!b) { b = makeBoat(); X.island.add(b); pboats.set(id, b); }
      b.userData.seen = G.t; poseBoat(b, v.g.position.x, v.g.position.z, isFinite(st.sh) ? +st.sh : 0, clamp(+st.s || 0, 0, 1), G.t + (b.id % 7)); }
    for (const [id, b] of pboats) if (!live || b.userData.seen !== G.t) { X.island.remove(b); pboats.delete(id); }
  }

  /* ---- the depth panel ---- */
  function buildUI() {
    if (ui) return;
    ui = document.createElement('div'); ui.id = 'seaUI'; ui.innerHTML = '<div class="sp"><canvas></canvas></div><button class="btn" type="button"></button>';
    document.body.appendChild(ui); cv = ui.querySelector('canvas'); ctx = cv.getContext('2d'); homeBtn = ui.querySelector('button');
    homeBtn.onclick = () => { X.AU.sfx('ui'); leaveSea('home'); };
    tip = document.createElement('div'); tip.id = 'seaTip'; document.body.appendChild(tip);
  }
  function showUI(on) { if (!ui) { if (!on) return; buildUI(); } ui.classList.toggle('on', on); if (!on && tip.textContent) tip.textContent = ''; }
  const bandOf = d => d < 1 / 3 ? 0 : d < 2 / 3 ? 1 : 2;
  function drawPanel() {
    const w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return; const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const g = ctx; g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const top = 20, H = h - top, cols = ['#62c2dc', '#2f7fb8', '#143458'], F = G.fish, L = sea.line;
    g.fillStyle = '#bfe6f2'; g.fillRect(0, 0, w, top);
    for (let b = 0; b < 3; b++) { g.fillStyle = cols[b]; g.fillRect(0, top + H * b / 3, w, H / 3 + 1); }
    g.font = '600 13px Fredoka,"Trebuchet MS",sans-serif'; g.textBaseline = 'top'; g.textAlign = 'left';
    for (let b = 0; b < 3; b++) { const y = top + H * b / 3; if (b) { g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(0, y, w, 1.5); } g.fillStyle = 'rgba(8,24,44,.5)'; g.fillText(BANDS[b], 6, y + 5); g.fillStyle = '#fff'; g.fillText(BANDS[b], 5, y + 4); }
    /* the dim shapes: sizes only, never what they are */
    for (const s of shapes) { const r = 5 + (s.f.shadow || 1) * 2.6, x = s.x * w, y = top + s.y * H + Math.sin(G.t * 1.3 + s.ph) * 2, dir = s.v > 0 ? 1 : -1;
      g.fillStyle = s.y > .6 ? 'rgba(190,220,255,.3)' : 'rgba(6,26,48,.4)';
      g.beginPath(); g.ellipse(x, y, r, r * .42, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(x - dir * r * .8, y); g.lineTo(x - dir * r * 1.55, y - r * .42); g.lineTo(x - dir * r * 1.55, y + r * .42); g.closePath(); g.fill(); }
    /* the boat on top, the line and the hook */
    const cx = w * LINE_X; g.fillStyle = '#8a5a34'; g.beginPath(); g.moveTo(cx - 16, top - 9); g.quadraticCurveTo(cx, top + 5, cx + 16, top - 9); g.closePath(); g.fill();
    if (L) { const on = F && F.target && F.target.deep != null, d = L.d * (F && F.state === 'reel' ? clamp(F.dist, 0, 1) : 1), y = top + d * H;
      g.strokeStyle = '#fff8e6'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(cx, top - 4); g.lineTo(cx, y); g.stroke();
      if (on) { const r = 5 + (F.target.f.shadow || 1) * 2.6; g.fillStyle = 'rgba(255,236,150,.9)'; g.beginPath(); g.ellipse(cx, y + 2, r, r * .42, Math.sin(G.t * 9) * .25, 0, 7); g.fill(); }
      g.fillStyle = '#ffd84a'; g.strokeStyle = '#4a3526'; g.lineWidth = 1.5; g.beginPath(); g.arc(cx, y, 4, 0, 7); g.fill(); g.stroke();
      g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = '#1f4a6a'; g.fillText(Math.round(d * DEPTH_M) + ' m', 6, top / 2 + 1); }
  }

  /* ---- shapes in the depths ---- */
  function rollFor(band) { rollBand = band; let f = null; try { f = X.rollFish('open'); } catch (e) {} rollBand = -1; return f; }
  function ghostFor(band) {   // something down there that this rod cannot tempt yet
    const save = X.save, list = X.available('open', G.clock, 3).filter(f => f.band === band && f.rod > save.rod); if (!list.length) return null;
    let tot = 0; for (const f of list) tot += RAR_W[f.rarity - 1] || 1; let r = Math.random() * tot; for (const f of list) { r -= RAR_W[f.rarity - 1] || 1; if (r <= 0) return f; } return list[0];
  }
  function updateShapes(dt) {
    shapeT -= dt * (G.baitT > 0 ? 2 : 1);
    if (shapeT <= 0 && shapes.length < SHAPE_MAX) {
      shapeT = SHAPE_GAP[0] + Math.random() * (SHAPE_GAP[1] - SHAPE_GAP[0]);
      let r = Math.random(), band = 0; while (band < 2 && r > BAND_SHARE[band]) { r -= BAND_SHARE[band]; band++; }
      let f = rollFor(band), ghost = false; const gf = ghostFor(band); if (gf && (!f || Math.random() < GHOST)) { f = gf; ghost = true; }
      if (f) { const left = Math.random() < .5; shapes.push({ x: left ? -.3 : 1.3, y: clamp((band + .14 + Math.random() * .72) / 3, .05, .97), v: (left ? 1 : -1) * (.07 + Math.random() * .08) * (1.25 - (f.shadow || 1) * .06), f, ghost, ph: Math.random() * 6 }); }
    }
    const L = sea.line, F = G.fish, fishing = !!(L && !L.run && F && F.state === 'wait' && F.t > 1);
    for (let i = shapes.length - 1; i >= 0; i--) { const s = shapes[i]; s.x += s.v * dt;
      if (s.x < -.35 || s.x > 1.35) { shapes.splice(i, 1); continue; }
      if (!fishing) continue; const dy = L.d - s.y, ahead = (LINE_X - s.x) * (s.v > 0 ? 1 : -1);
      if (ahead > 0 && ahead < .34 && Math.abs(dy) < BITE_TOL * 2.4) s.y += clamp(dy, -.05 * dt, .05 * dt);   // a curious one drifts toward your hook
      if (Math.abs(s.x - LINE_X) < .05 && Math.abs(dy) < BITE_TOL) {
        if (s.ghost) { if (G.t > ghostT) { ghostT = G.t + 25; X.toast('Something big looked at your hook and drifted on. A stronger rod might tempt it.', 3600); } continue; }
        shapes.splice(i, 1); rise(s.f, L.d); return; }
    }
  }
  /* a shape took an interest: it comes up beside the boat as an ordinary shadow and the usual nibble, hook and reel follow */
  function rise(f, d) {
    const F = G.fish; if (!F || F.state !== 'wait') return; const a = Math.random() * 6.28, x = F.tg.x + Math.cos(a) * 1.7, z = F.tg.z + Math.sin(a) * 1.7;
    const s = X.makeShadow(x, z, Wd.waterAt(x, z) || F.tg.w, f); s.deep = d; s.life = 90; G.shadows.push(s);
    s.state = 'approach'; F.target = s; F.state = 'approach'; F.nibbles = 1 + Math.floor(Math.random() * 3); X.AU.sfx('nibble');
  }
  function drop() {
    if (!sea || sea.line || G.fish || rowing) return;
    sea.line = { d: LINE_MIN, run: true, t: 0 }; X.AU.sfx('cast');
  }
  function setLine() {
    const L = sea.line, side = sea.role === 'row' ? 1 : -1, x = G.px + Math.cos(sea.h) * side * 2.6, z = G.pz - Math.sin(sea.h) * side * 2.6;
    L.run = false; const w = Wd.waterAt(x, z) || { type: 'open', y: 0, depth: 4 }; X.startCast({ x, z, w });
  }
  function tipText() {
    const L = sea.line, F = G.fish; if (rowing) return '';
    if (!L) return sea.t < 14 || !X.save.journal || !X.FISH.some(f => f.water === 'open' && X.save.journal[f.id]) ? (X.TOUCH ? 'Hold Drop line to let your line down. Let go at the depth you want.' : 'Hold Space to let your line down. Let go at the depth you want.') : '';
    const m = Math.round(L.d * DEPTH_M);
    if (L.run) return `Line going down… ${m} m. Let go to stop.`;
    if (F && F.state === 'wait') return `Waiting at ${m} m, in ${BANDS[bandOf(L.d)].toLowerCase()}. Watch for a shape passing your hook.`;
    return '';
  }

  /* ---- every frame out at sea ---- */
  function updateSea(dt) {
    const O = Wd.OPEN, s = sea; s.t += dt; G.stepT = 0; G.fishCred = 4;
    if (s.role === 'row') {
      const dx = (G.px - s.x) * ROW_SPEED, dz = (G.pz - s.z) * ROW_SPEED, v = Math.hypot(dx, dz) / Math.max(dt, .001);
      G.px = s.x + dx; G.pz = s.z + dz; s.x = G.px; s.z = G.pz;
      const k = clamp(v / (5.2 * ROW_SPEED), 0, 1); s.k += (k - s.k) * Math.min(1, dt * 5);
      if (k > .08) { s.h += angTo(s.h, Math.atan2(dx, dz)) * Math.min(1, dt * 2.2); s.oar += dt; if ((s.wake -= dt) < 0) { s.wake = .55; const f = fwd(s.h); X.surfaceRing(G.px - f[0] * 1.3, 0, G.pz - f[1] * 1.3, 1.1); }
        if (s.oar > 1.95) { s.oar = 0; X.AU.sfx('plop'); } }
      G.speed = Math.min(G.speed, .5);
      if (myBoat) poseBoat(myBoat, G.px, G.pz, s.h, s.k, G.t);
      /* who is in my other seat */
      if (X.NET && X.NET.count()) { let now = ''; for (const [id, p] of X.NET.peers()) if (p.state && p.state.sb === G.me.id) now = p.name || 'Friend';
        if (now !== mates) { if (now) X.news(`🚣 ${now} climbed aboard`); else if (mates) X.news(`${mates} stepped off the boat`); mates = now; } } else mates = '';
    } else {
      const at = seatOf(s.owner);
      if (!at) { s.gone += dt; if (s.gone > 2.2) { leaveSea('drift'); return; } }
      else { s.gone = 0; const dx = at.x - G.px, dz = at.z - G.pz; G.px = at.x; G.pz = at.z; s.x = at.x; s.z = at.z; s.h += angTo(s.h, at.h) * Math.min(1, dt * 6);
        const F = G.fish; if (F) { F.tg.x += dx; F.tg.z += dz; if (F.target && F.state !== 'wait') { F.target.x += dx; F.target.z += dz; } } else G.ry += angTo(G.ry, s.h) * Math.min(1, dt * 4);
        /* two of us reached for the same seat: the one with the later id steps back */
        for (const [id, p] of X.NET.peers()) if (p.state && p.state.sb === s.owner && id < G.me.id) { leaveSea('seat'); return; } }
      G.speed = 0;
    }
    G.py = O.y; const me = X.me; me.position.set(G.px, O.y + Math.sin(G.t * 1.4) * .04, G.pz); me.rotation.y = G.ry;
    /* the line */
    const L = s.line, F = G.fish;
    if (L) {
      if (L.run) { L.t += dt; if (G.holding && !X.uiOpen()) { L.d = Math.min(1, L.d + LINE_SPEED * dt); if (L.d >= 1 && !L.end) { L.end = 1; X.AU.sfx('plop'); } } else if (L.t > .05) setLine(); }
      else if (!F) s.line = null;
      else { if (F.state === 'wait') F.wait = Math.min(F.wait, 2);   // game.js would say "cast close to a shadow"; the panel is the guide out here
        if (F.state === 'reel' && F.target && F.target.deep != null) { const haul = 1 + F.target.deep * HAUL; if (s.ld != null && F.dist < s.ld) F.dist = s.ld - (s.ld - F.dist) / haul; s.ld = F.dist; } else s.ld = null; }
    }
    updateShapes(dt); if (!sea) return;
    const open = !X.uiOpen() && !rowing && !document.body.classList.contains('mapbig'); showUI(open);
    document.body.classList.toggle('seaidle', !G.fish);   /* with no line down, game.js's own hints (cast at a shadow) do not apply out here */
    if (open) { const want = s.role === 'row' ? '🏝️ Row home' : '🏝️ Back to pier'; if (homeBtn.textContent !== want) homeBtn.textContent = want;
      const t = tipText(); if (tip.textContent !== t) tip.textContent = t; if ((drawT -= dt) <= 0) { drawT = .033; drawPanel(); } }
  }

  /* once the second rod is owned, an islander you walk up to mentions the trip (never during the welcome) */
  function seaHint(dt) {
    if ((hintT -= dt) > 0) return; hintT = 1.2; const save = X.save;
    if (save.seaTold || save.seaTrips || !(save.rod >= 1 || (save.rods || []).some(r => r >= 1)) || (save.intro != null && save.intro < 9)) { if (save.seaTrips || save.seaTold) hintT = 600; return; }
    if (G.area !== 'island' || X.uiOpen() || G.fish || G.aim || G.guide || rowing || G.speed > .6) return;
    for (const n of X.npcs) { if (!n.v || n.scene !== X.island || !n.g.visible || Math.hypot(n.g.position.x - G.px, n.g.position.z - G.pz) > 4.2) continue;
      save.seaTold = 1; X.writeSave();
      X.say(n.name, 'Oh! With a springy rod like yours, you should take the rowboat by the pier and choose "Row out to sea". The water is deep and blue out there, and the fish are ones you will never meet from the shore. There is a second seat too, if family want to come along.', [{ t: 'I\u2019ll try it!', p: true }], n);
      return; }
  }

  function ask() {
    const c = X.clock();
    if (onIslet()) {
      X.say('Rowboat', lowTide(c) ? 'The tide is low and the water is calm. Row back to the pier?' : 'The tide has come in, but the boat floats just fine. Row back to the pier?',
        [{ t: 'Row home', p: true, go: () => row('home') }, { t: 'Not yet' }]);
      return;
    }
    const btns = [], out = Wd.OPEN ? boatsOut() : [];
    for (const b of out.slice(0, 2)) btns.push({ t: `Climb aboard with ${b.name}`, p: true, go: () => toSea('ride', b.id) });
    if (Wd.OPEN) btns.push({ t: 'Row out to sea', p: !out.length, go: () => toSea('row') });
    let text;
    if (lowTide(c)) { text = 'The tide is low. You could row out to the Sea Cave, where crystals glow and pale fish swim in the grotto pool' + (Wd.OPEN ? ', or out to the Open Sea, where the water is deep and blue.' : '.'); btns.push({ t: 'Row to the Sea Cave', p: !Wd.OPEN, go: () => row('cave') }); }
    else { const n = nextLow(c); text = `The Sea Cave shows at low tide, and the tide is too high just now. The next one is ${n.part === 'evening' ? 'this evening' : 'in the morning'}, in ${span(n.mins)}.` + (Wd.OPEN ? ' The Open Sea can be rowed to at any tide.' : ' (Low tide is every morning and evening.)'); }
    if (out.length) text += ` ${out[0].name} is out there now, with a seat free.`;
    btns.push({ t: btns.length ? 'Not now' : 'OK', p: !btns.length });
    X.say('Rowboat', text, btns);
  }

  window.NNVoyage = {
    lowTide, nextLow, onIslet: () => !!G && onIslet(), row,
    atSea: () => !!sea, heading: () => sea ? sea.h : 0, sea: () => sea, shapes: () => shapes,
    init(x) {
      X = x; G = X.G; Wd = X.Wd; if (!Wd || !Wd.CAVE || !Wd.SPOTS.boat || !Wd.SPOTS.cave) return;
      if (X.needKind) X.needKind('lowtide', { ok: () => lowTide(), text: () => { const c = X.clock(); if (lowTide(c)) return 'low tide (it is low now)'; const n = nextLow(c); return `low tide (the next is ${n.part === 'evening' ? 'this evening' : 'in the morning'}, in ${span(n.mins)})`; } });
      X.hooks.interact.push(() => {
        if (G.area !== 'island' || rowing) return null;
        if (sea) { if (G.fish) return null; return sea.line && sea.line.run ? { label: 'Let go', go() {} } : { label: 'Drop line', go: drop }; }
        if (G.fish || G.aim) return null;
        const S = Wd.SPOTS; if (near(S.boat) || near(S.cave)) return { label: 'Boat', go: ask };
        return null;
      });
      if (Wd.OPEN) try { buildSea(); } catch (e) { if (window.NNSafe) NNSafe.oops(e, 'voyage'); }
      X.tapHooks.push(() => !!sea);                                         // out there a tap on the water does not cast: the line goes down, not out
      if (Wd.OPEN) {
        X.addMod('weight', (v, c) => { if (!c || !c.f || c.f.water !== 'open') return; return rollBand >= 0 && c.f.band === rollBand ? v : 0; });   // open-sea fish only come up from the depths
        X.addMod('state', st => { if (sea) { if (sea.role === 'row') { st.sb = 1; st.sh = +sea.h.toFixed(2); } else st.sb = sea.owner; } });
        X.addMod('status', () => sea ? (G.fish ? 'Nibble Nook · fishing out on the Open Sea' : 'Nibble Nook · out on the Open Sea') : undefined);
      }
      X.hooks.update.push((dt, c) => {
        if (pin) { G.px = pin.x; G.pz = pin.z; G.ry = pin.ry; }          // sit still until the boat has landed
        const low = lowTide(c);
        if (wasLow !== null && low !== wasLow && !rowing && onIslet() && !X.uiOpen()) X.toast(low ? '🌊 The tide is going out again.' : '🌊 The tide is coming in. Stay as long as you like; the boat will take you home.', 3600);
        wasLow = low;
        if (!Wd.OPEN) return;
        if (sea && G.area !== 'island') { sea = null; Wd.OPEN.hold = false; document.body.classList.remove('atsea', 'seaidle'); showUI(false); if (myBoat) myBoat.visible = false; }
        if (sea) updateSea(dt); else seaHint(dt);
        Wd.seaView = (Wd.seaView || 0) + ((sea ? seaView() : 0) - (Wd.seaView || 0)) * Math.min(1, dt * 1.5); if (!sea && Wd.seaView < .05) Wd.seaView = 0;
        updatePeerBoats(); if (buoy && (sea || pboats.size || Math.hypot(G.px - Wd.OPEN.x, G.pz - Wd.OPEN.z) < seaGap() + 40)) updateScenery(dt);
      });
      X.hooks.marks.push((m, big) => {
        const S = Wd.SPOTS, C = Wd.CAVE, low = lowTide(G.clock && G.clock.part ? G.clock : undefined);
        m.push({ x: S.boat.at.x - .6, z: S.boat.at.z, i: '🚣', n: 'Boat', s: .9 });
        m.push({ x: C.x, z: C.z - .5, i: '💎', n: low ? 'Low tide' : 'High tide' });
        if (Wd.OPEN && buoy && !big) m.push({ x: buoy.position.x, z: buoy.position.z, i: '🔴', s: .7 });
      });
    }
  };
})();
