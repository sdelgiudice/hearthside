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
  let X, G, Wd, save, beach = [], pools = [], lawn = [], items = [], itemKey = '', bugs = [], bugT = 2, potMeshes = [], digMeshes = [], bottle = null, tipped = false;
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

  /* ---------- where things can turn up ---------- */
  function scout() {
    const r = rng(4242);
    for (let i = 0; i < 6000; i++) { const x = r() * 104 - 50, z = r() * 104 - 54; if (Wd.deckAt(x, z)) continue; const h = Wd.H(x, z), inl = Wd.islandInland(x, z);
      if (inl > .8 && inl < 7 && h > .2 && h < .6 && !Wd.waterAt(x, z) && !Wd.blocked(x, z) && Wd.slope(x, z) < .5) beach.push([x, z]);
      else if (inl > -1 && inl < 5 && h > -.07 && h < .15 && Wd.slope(x, z) < .6) pools.push([x, z]);
      else if (h > .88 && h < 1.5 && Wd.slope(x, z) < .25 && !Wd.blocked(x, z) && inl > 9 && !Wd.waterAt(x, z)) lawn.push([x, z]); }
  }

  /* ---------- pickups: shells, tide-pool creatures, star fragments, the daily bottle ---------- */
  function clearItems() { for (const it of items) X.island.remove(it.s); items = []; if (bottle) { X.island.remove(bottle.s); bottle = null; } }
  function refresh(c) {
    clearItems(); const pi = X.PARTS.indexOf(c.part), K = c.day * 4 + pi; if (save.picked.k !== K) { save.picked = { k: K, ids: [] }; }
    const r = rng(K * 7919 + 13), wet = c.weather === 'rain' || c.weather === 'storm', n = 8 + (wet ? 3 : 0), low = c.part === 'morning' || c.part === 'evening';
    const shells = LIST.filter(f => f.where === 'beach' && out(f, c)), tide = LIST.filter(f => f.where === 'tidepool' && out(f, c)), stars = LIST.filter(f => f.where === 'star');
    const add = (f, p, id) => { if (!f || !p || save.picked.ids.includes(id)) return; const s = sprite(NNFindArt.texture(f), f.where === 'star' ? .95 : .78); const y = Math.max(Wd.H(p[0], p[1]), 0) + .36; s.position.set(p[0], y, p[1]); X.island.add(s); items.push({ id, f, s, x: p[0], z: p[1], y, t0: r() * 6 }); };
    const taken = [], spot = (src, u) => { const k = Math.floor(u * src.length); for (let j = 0; j < src.length; j++) { const p = src[(k + j) % src.length]; if (taken.every(q => Math.hypot(q[0] - p[0], q[1] - p[1]) > 1.3)) { taken.push(p); return p; } } return null; };   // no two finds on the same spot
    for (let i = 0; i < n; i++) { const tp = low && tide.length && r() < .4, f = weighted(tp ? tide : shells, r(), wet ? 2 : 1), src = tp ? pools : beach; add(f, spot(src, r()), i); }
    if (G.ev.meteor) for (let i = 0; i < 4; i++) add(weighted(stars, r()), spot(lawn, r()), 100 + i);
    if (save.bottleDay !== c.day && beach.length) { const b = rng(c.day * 104729 + 7), p = spot(beach, b()) || beach[0], s = sprite(bottleTex, .8); s.position.set(p[0], Wd.H(p[0], p[1]) + .36, p[1]); X.island.add(s); bottle = { s, x: p[0], z: p[1], day: c.day }; }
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
    $('cFact').textContent = f.fact + (first ? ' ' + (save.museumF.includes(f.id) ? '' : 'Odalie would love one for the museum. ') + (f.kind === 'creature' ? 'It can live in a tank at home, or Barnaby will buy it.' : f.kind === 'bug' ? 'It can live in a terrarium at home, or Barnaby will buy it.' : 'You can show it off at home, even inside a tank, or sell it to Barnaby.') : save.museumF.includes(f.id) ? '' : ' Odalie would love one for the museum.');
    $('cBtns').innerHTML = opts.release ? '<button class="btn" id="cRel">Let it go</button><button class="btn p" id="cKeep">Keep</button>' : '<button class="btn p" id="cKeep">Lovely!</button><button id="cRel" hidden></button>';
    const done = () => $('catch').classList.remove('on');
    $('cKeep').onclick = () => { X.AU.sfx('pop'); done(); opts.after && opts.after(); };
    $('cRel').onclick = () => { if (--save.pack[f.id] <= 0) delete save.pack[f.id]; X.writeSave(); done(); X.toast(`Off you go, ${f.name}!`); };
    X.AU.sfx(f.rarity >= 3 ? 'rare' : 'catch'); $('catch').classList.add('on');
  }

  /* ---------- bottles, maps and digging ---------- */
  function openBottle() {
    const b = bottle; if (!b) return; X.island.remove(b.s); bottle = null; save.bottleDay = b.day; const r = rng(b.day * 31 + 5), note0 = NOTES[Math.floor(r() * NOTES.length)], note = note0; X.AU.sfx('pop');
    if (save.maps.length < 3 && r() < .65 && lawn.length) { const p = lawn[Math.floor(r() * lawn.length)]; save.maps.push({ x: +p[0].toFixed(1), z: +p[1].toFixed(1) }); digs(); X.writeSave();
      X.say('Message in a bottle', `${note}\n\n🗺️ There's a treasure map rolled up inside! An ❌ is now on your map (press M).`, [{ t: 'Ooh!', p: true }]); }
    else { const sh = 60 + Math.floor(r() * 10) * 20, note = /map|the X/.test(note0) ? NOTES[0] : note0; save.shells += sh; save.bait += 2; X.writeSave(); X.say('Message in a bottle', `${note}\n\nTucked inside: 🐚 ${sh} and a pinch of bait.`, [{ t: 'Lovely', p: true }]); }
  }
  function digs() { for (const m of digMeshes) X.island.remove(m); digMeshes = save.maps.map(p => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshBasicMaterial({ map: xTex, transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.set(p.x, Wd.H(p.x, p.z) + .06, p.z); m.renderOrder = 2; X.island.add(m); return m; }); }
  function dig(i) {
    const p = save.maps[i]; save.maps.splice(i, 1); digs(); X.AU.sfx('splash'); X.buzz([30, 30, 60]);
    const f = weighted(LIST.filter(x => x.where === 'dig'), Math.random(), 1.6), sh = 50 + Math.floor(Math.random() * 11) * 20; save.shells += sh;
    const ex = (window.NN_DECOR || []).filter(d => d.src === 'treasure' && !save.decor[d.id]);
    got(f, true); card(f, save.finds[f.id].n === 1, { after: () => { X.toast(`Also in the chest: 🐚 ${sh}`, 2600); if (ex.length && Math.random() < .4) setTimeout(() => X.giveDecor(ex[Math.floor(Math.random() * ex.length)].id), 1800); } });
  }

  /* ---------- bugs ---------- */
  function spawnBug(c) {
    const avail = LIST.filter(f => f.kind === 'bug' && out(f, c)); if (!avail.length) return;
    const f = weighted(avail, Math.random()), near = a => a.filter(p => { const d = Math.hypot(p[0] - G.px, p[1] - G.pz); return d > 7 && d < 30; });
    let p = null, y = 0, r = 1;
    if (f.where === 'flowers') { const l = near(Wd.flowerSpots); p = l[Math.floor(Math.random() * l.length)]; if (p) y = Wd.H(p[0], p[1]) + .8; }
    else if (f.where === 'trees') { const l = near(Wd.trees.map(t => [t.x, t.z, t.s])); const t = l[Math.floor(Math.random() * l.length)]; if (t) { const a = Math.atan2(G.px - t[0], G.pz - t[1]) + (Math.random() - .5); p = [t[0] + Math.sin(a) * .42 * t[2], t[1] + Math.cos(a) * .42 * t[2]]; y = Wd.H(t[0], t[1]) + 1.1 + Math.random() * .5; r = 0; } }
    else if (f.where === 'lights') { const l = near(Wd.lanterns); p = l[Math.floor(Math.random() * l.length)]; if (p) { y = Wd.H(p[0], p[1]) + 1.9; r = .7; } }
    else for (let i = 0; i < 14 && !p; i++) { const a = Math.random() * 6.28, d = 8 + Math.random() * 20, x = G.px + Math.cos(a) * d, z = G.pz + Math.sin(a) * d, w = Wd.waterAt(x, z);
      if (f.where === 'water') { if (w && w.type !== 'sea' && w.type !== 'pier' && w.type !== 'deep' && w.type !== 'reef' && w.type !== 'cave' && w.type !== 'open' && w.type !== 'fall' && !Wd.blocked(x + Math.cos(a + 3.14) * 2.2, z + Math.sin(a + 3.14) * 2.2)) { p = [x, z]; y = w.y + .5; r = 1.3; } }
      else if (!w && Wd.H(x, z) > .85 && !Wd.blocked(x, z) && Wd.slope(x, z) < .3) { p = [x, z]; y = Wd.H(x, z) + .28; r = .5; } }
    if (!p || bugs.some(b => Math.hypot(b.bx - p[0], b.bz - p[1]) < 3)) return;
    const s = sprite(NNFindArt.texture(f), f.rarity >= 4 ? 1.05 : .85); s.material.opacity = 0; s.position.set(p[0], y, p[1]); X.island.add(s);
    bugs.push({ f, s, bx: p[0], bz: p[1], by: y, x: p[0], z: p[1], r, t0: Math.random() * 9, a: 0, state: 'idle', life: 45 + Math.random() * 50, size: s.scale.x, wing: f.where === 'flowers' || f.where === 'lights' || f.where === 'water' }); { const b = bugs[bugs.length - 1], w = Wd.waterAt(p[0], p[1]); dress(b, w && f.where === 'water' ? w.y : Wd.H(p[0], p[1])); }
  }
  /* Bugs are small and the camera is high, so each one gets help being seen: it is drawn bigger the further out the
     camera is, a ring on the ground shows where it is (white, green when your net can reach, orange when it is
     getting nervous), a ❗ pops up before it flees so you have time to slow down, the camera leans in when one is
     close, and near a bug you tiptoe by yourself. Jumpy bugs notice you from further off than the tiptoe zone. */
  const REACH_B = 2.6, TIP_R = 3.2, WALK_BUG = 9; let bugFrom = null, bugCred = 0;
  /* How hard a bug is, by rarity 1..5 (owner: "slightly harder... especially rarer bugs. I shouldn't have a 100% success rate").
     Rarer bugs get nervous sooner and from further off, don't let you tiptoe automatically, won't sit still under the net
     for long, and may dodge a swing. Your first three bugs ever are as easy as before. */
  const NERVE = [.75, .68, .58, .48, .4], DODGE = [0, .08, .16, .25, .33], SIT = [9, 5, 3.2, 2.4, 1.8];
  const bugsFound = () => Object.keys(save.finds || {}).filter(id => X.FINDS[id] && X.FINDS[id].kind === 'bug').reduce((a, id) => a + (save.finds[id].n || 1), 0);
  /* hop to a new perch a few steps away (true), or give up and fly off (false) */
  function flit(b) {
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
  function drop(b) { X.island.remove(b.s); b.s.material.dispose(); if (b.mark) { X.island.remove(b.mark); b.ring.material.dispose(); b.dot.material.dispose(); } if (b.bang) { X.island.remove(b.bang); b.bang.material.dispose(); } if (b.ptr) { X.island.remove(b.ptr); b.ptr.material.dispose(); } }
  function updateBugs(dt, c) {
    if (G.area !== 'island') { bugFrom = null; G.netOut = false; G.tiptoe = false; G.bugHint = ''; G.bugK = focusK = 0; return; }
    // like fish, new bugs only turn up as you walk: one for every WALK_BUG steps, up to 2 saved up (arriving somewhere fills it)
    { const mv = bugFrom ? Math.hypot(G.px - bugFrom.x, G.pz - bugFrom.z) : 99; bugFrom = { x: G.px, z: G.pz }; bugCred = mv > 6 ? 2 : Math.min(2, bugCred + mv / WALK_BUG); }
    if ((bugT -= dt) < 0) { bugT = 1; if (bugs.length < 3 && bugCred >= 1) { const n0 = bugs.length; spawnBug(c); if (bugs.length > n0) { bugCred -= 1; bugT = 5 + Math.random() * 6; } } }   // fewer bugs, turning up now and then (was up to 5, one every 2 seconds)
    const easyNow = bugsFound() < 3;
    let close = false, near = null, nd = 8, tip = false; const big = Math.max(1, Math.min(1.9, (G.camD + (Math.min(G.camD, 13) - G.camD) * focusK) / 13));   // bigger from further away
    for (let i = bugs.length - 1; i >= 0; i--) { const b = bugs[i], t = G.t + b.t0; b.life -= dt;
      const d = Math.hypot(b.x - G.px, b.z - G.pz), j = b.f.jumpy || 0;
      if (b.state === 'idle') {
        b.x = b.bx + Math.sin(t * .7) * b.r; b.z = b.bz + Math.cos(t * .53) * b.r; b.s.position.set(b.x, b.by + (b.r ? Math.sin(t * 2.1) * .12 : 0), b.z);
        if (d < 7) close = true; if (d < nd) { nd = d; near = b; }
        const rr = Math.min(5, Math.max(1, b.f.rarity || 1)) - 1, easy = easyNow;
        const reach = d < REACH_B, fast = d < 2 + j * 3 + (easy ? 0 : rr * .4) && G.speed > Math.max(.45, .8 - j * .4);
        b.alert = fast ? b.alert + dt * (1 + j * .5) * (easy ? 1 : 1 + rr * .15) : Math.max(0, b.alert - dt * 1.3);
        b.sat = reach ? (b.sat || 0) + dt : 0; if (!easy && b.sat > SIT[rr] * (b.sitK || (b.sitK = .8 + Math.random() * .5)) && !flit(b)) b.alert = 9;   // it won't wait under the net for ever
        if ((easy || rr < 2) && d < TIP_R && Math.abs(X.angTo(G.ry, Math.atan2(b.x - G.px, b.z - G.pz))) < 1.3) tip = true;   // rare bugs: tiptoe yourself (gentle stick, or Shift)
        if (b.alert > (easy ? .75 : NERVE[rr]) || d < .45 || b.life < 0 || !out(b.f, c)) { b.state = 'flee'; b.tm = 0; b.dir = Math.atan2(b.x - G.px, b.z - G.pz); if (d < 6 && b.life > 0) { X.AU.sfx('escape'); if (!tipped) { tipped = true; X.toast('It flew off! When you see the ❗, slow right down.', 3600); } } }
        b.a = Math.min(1, b.a + dt * 1.5);
        b.ring.material.color.set(b.alert > .05 ? '#ff9a3a' : reach ? '#7be36a' : '#ffffff'); const sc = (reach ? 1.25 : 1) * (1 + Math.sin(t * 3.4) * .07); b.ring.scale.set(sc, sc, 1);
        b.ring.material.opacity = b.a * (d < 16 ? 1 : .6); b.dot.material.opacity = b.a * .22; b.mark.position.set(b.x, b.gy, b.z);
        { const ps = .5 * big, show = b.alert <= .05 && !reach && !document.body.classList.contains('closeup'); b.ptr.material.opacity += ((show ? b.a : 0) - b.ptr.material.opacity) * Math.min(1, dt * 6); b.ptr.scale.set(ps, ps, 1); b.ptr.position.set(b.x, b.s.position.y + (.7 + Math.abs(Math.sin(t * 3)) * .25) * big, b.z); }   // a bouncing pointer so it catches the eye
        b.bang.visible = b.alert > .05; if (b.bang.visible) { b.bang.position.set(b.x, b.s.position.y + .75 * big, b.z); const bs = .7 * big * (1 + Math.sin(G.t * 18) * .08); b.bang.scale.set(bs, bs, 1); }
      } else { b.tm += dt; b.x += Math.sin(b.dir) * dt * 5; b.z += Math.cos(b.dir) * dt * 5; b.s.position.set(b.x, b.s.position.y + dt * 2.6, b.z); b.a = Math.max(0, 1 - b.tm / 1.2); b.bang.visible = false; b.ptr.material.opacity = 0; b.ring.material.opacity = b.a * .5; b.dot.material.opacity = 0; if (b.tm > 1.2 || d > 40) { drop(b); bugs.splice(i, 1); continue; } }
      if (d > 44) { drop(b); bugs.splice(i, 1); continue; }
      const sz = b.size * big; b.s.material.opacity = b.a; b.s.scale.set(sz * (b.wing ? .5 + .5 * Math.abs(Math.sin(t * 13)) : 1), sz, 1);
    }
    const free = !G.fish && !X.uiOpen(); G.netOut = close && free; G.tiptoe = tip && free;
    focusK += ((near && free ? 1 : 0) - focusK) * Math.min(1, dt * 2.5); G.bugK = focusK; if (near) G.bugAt = { x: near.x, z: near.z };
    G.bugHint = near && free ? (near.alert > .05 ? 'Shh… slow down!' : nd < REACH_B ? (X.TOUCH ? 'Tap the bug or press Net!' : 'Press Net! (E)') : 'A bug! Walk up until its ring turns green.') : '';
  }
  function swing(b) {
    X.me.userData.swing = 1; X.AU.sfx('cast'); G.ry = Math.atan2(b.x - G.px, b.z - G.pz);
    setTimeout(() => { if (b.state !== 'idle' || Math.hypot(b.x - G.px, b.z - G.pz) > REACH_B + .7) { X.toast('Swish! Missed it.'); return; }
      const rr = Math.min(5, Math.max(1, b.f.rarity || 1)) - 1;
      if (bugsFound() >= 3 && Math.random() < DODGE[rr] + Math.min(.3, b.alert * .4)) { if (flit(b)) X.toast('Swish! It dodged. Creep up and try again.', 2400); else { b.alert = 9; X.toast('Swish! It dodged and flew off.', 2400); } return; }
      drop(b); bugs = bugs.filter(o => o !== b); X.buzz([20, 40]); const first = got(b.f, true); card(b.f, first, { release: true }); }, 260);
  }
  /* tapping a bug on the screen swings at it (or says to come closer) */
  let _bv = null;
  function tapBug(cx, cy) {
    if (G.area !== 'island' || G.fish || !bugs.length) return false; _bv = _bv || new THREE.Vector3(); let best = null, bp = 52;
    for (const b of bugs) { if (b.state !== 'idle') continue; _bv.copy(b.s.position).project(X.cam); if (_bv.z > 1) continue; const d = Math.hypot((_bv.x + 1) / 2 * innerWidth - cx, (1 - _bv.y) / 2 * innerHeight - cy); if (d < bp) { bp = d; best = b; } }
    if (!best) return false;
    if (Math.hypot(best.x - G.px, best.z - G.pz) < REACH_B) swing(best); else X.toast('Too far for the net. Walk up until its ring turns green.', 2600);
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
    const tg = X.castTarget(4.5); if (!tg || save.pots.length >= save.potN || G.area !== 'island') return;
    save.pots.push({ x: +tg.x.toFixed(2), z: +tg.z.toFixed(2), w: tg.w.type, t: Date.now() }); pots(); X.writeSave(); X.AU.sfx('plop'); X.toast('Pot dropped. Come back in about 12 minutes; the little flag goes up when something is inside.', 4200);
  }
  function pullPot(i) {
    const p = save.pots[i], left = POT_MS - (Date.now() - p.t);
    if (left > 0) { X.say('Crab pot', `Nothing yet. Give it about ${Math.ceil(left / 60000)} more minute${left > 60000 ? 's' : ''}.`, [{ t: 'Leave it', p: true }, { t: 'Take the pot back', go: () => { save.pots.splice(i, 1); pots(); X.writeSave(); } }]); return; }
    save.pots.splice(i, 1); pots(); X.AU.sfx('splash');
    const salt = ['sea', 'pier', 'reef', 'deep', 'cave', 'open'].includes(p.w), both = p.w === 'mouth', list = LIST.filter(f => (f.where === 'pot_salt' && (salt || both)) || (f.where === 'pot_fresh' && (!salt || both))).filter(f => out(f, G.clock));
    const f = weighted(list.length ? list : LIST.filter(x => x.where === (salt ? 'pot_salt' : 'pot_fresh')), Math.random(), 1.3); if (!f) { X.toast('Empty! Try another spot.'); return; }
    const first = got(f, true); card(f, first, { release: true, after: () => { if (Math.random() < .35) { save.bait += 2; X.writeSave(); X.toast('A few wrigglers came up with it: +2 bait.'); } } });
  }

  /* ---------- panels ---------- */
  function cell(f) { const j = save.finds[f.id]; return `<div class="cell ${j ? 'rar' + f.rarity : 'unk'}" data-fj="${f.id}">${!j && f.kind !== 'treasure' && out(f, G.clock) ? '<span class="now">✨</span>' : ''}${save.museumF.includes(f.id) ? '<span class="tick">🏛️</span>' : ''}${X.findTag(f.id, 64)}${j ? `${f.name}<span class="stars">${'★'.repeat(f.rarity)}</span>` : '???'}</div>`; }
  function journalHTML() {
    return `<p><b>${count()}/${LIST.length}</b> curiosities found · 🏛️ = donated · ✨ = new to you and around right now</p>` + Object.keys(INFO.kinds).map(k => `<div class="sec">${INFO.kinds[k]} · ${LIST.filter(f => f.kind === k && save.finds[f.id]).length}/${LIST.filter(f => f.kind === k).length}</div><div class="grid">${LIST.filter(f => f.kind === k).map(cell).join('')}</div>`).join('') +
      `<p class="small dim">What to do with them: sell to Barnaby, donate one of each to Odalie, give islanders the ones they ask for, and show the rest off at home (shells and treasures on pedestals, shelves or inside tanks; bugs in terrariums; sea creatures in tanks or the family aquarium). Beach finds wash up fresh every part of the day (more after rain). Tiptoe up to bugs${X.TOUCH ? ' by pushing the stick gently' : ' by holding Shift'}. Barnaby sells crab pots. A bottle washes ashore every day.</p>`;
  }
  function detail(id, rerender) {
    const f = X.FINDS[id], j = save.finds[id], seasons = f.seasons.length === 4 ? 'All year' : f.seasons.map(s => X.INFO.seasons[s]).join(', '), parts = f.parts === 'any' ? 'Any time' : f.parts.map(p => X.PART_NAME[p]).join(', ');
    $('pBody').innerHTML = `<button class="btn" data-back>← Back</button><div class="detail" style="margin-top:10px">${X.findTag(id, 140)}<div class="info"><b style="font-size:20px">${j ? f.name : '???'}</b><br><span class="tag2 r${f.rarity}">${X.RAR[f.rarity - 1]}</span><span class="tag2">${INFO.kinds[f.kind]}</span>
      ${j ? `<span class="tag2">${seasons}</span><span class="tag2">${parts}</span>${f.weather ? `<span class="tag2">${f.weather.join(', ')}</span>` : ''}<br>Found: <b>${j.n}</b> · First: <b>${new Date(j.first).toLocaleDateString()}</b> · Sells for 🐚 ${f.price}<br>${save.museumF.includes(id) ? '🏛️ In the museum' : 'Not donated yet'}<p class="small">${f.fact}</p>` : ''}<p class="small">Look ${WHERE[f.where] || 'around the island'}.</p></div></div>`;
    X.paintPortraits($('pBody')); const c = $('pBody').querySelector('canvas'); if (c && !j) c.style.filter = 'brightness(0) opacity(.35)';
    $('pBody').querySelector('[data-back]').onclick = rerender;
  }
  const NNFinds = {
    list: LIST, card, got, out, dbg: () => ({ items, bugs, bottle, beach, pools, lawn }),
    packHTML() { const ids = Object.keys(save.pack); return `<div class="sec">Pockets${save.potN ? ` · 🧺 ${save.potN - save.pots.length}/${save.potN} pots free` : ''}${save.maps.length ? ` · 🗺️ ${save.maps.length} map${save.maps.length > 1 ? 's' : ''}` : ''}</div>` + (ids.length ? `<div class="grid">${ids.map(id => `<div class="cell rar${X.FINDS[id].rarity}">${X.findTag(id, 64)}${X.FINDS[id].name}<small>× ${save.pack[id]}</small></div>`).join('')}</div>` : '<p class="dim">Shells, bugs and treasures you pick up go here.</p>'); },
    sellHTML() { const ids = Object.keys(save.pack); if (!ids.length) return ''; const spare = ids.filter(id => save.museumF.includes(id)), tot = spare.reduce((a, id) => a + X.findPrice(id) * save.pack[id], 0);
      return `<div class="sec">Pockets</div>${spare.length ? `<div class="btns" style="justify-content:flex-end;margin:0 0 8px"><button class="btn" data-fsellall>Sell all already in the museum · 🐚 ${tot.toLocaleString()}</button></div>` : ''}` + ids.map(id => `<div class="row">${X.findTag(id, 48)}<div class="grow"><b>${X.FINDS[id].name}${save.pack[id] > 1 ? ' × ' + save.pack[id] : ''}</b><small>${INFO.kinds[X.FINDS[id].kind]}${save.museumF.includes(id) ? '' : ' · not in museum yet'}${X.hotToday().includes(id) ? ' · 🔥 wanted' : ''}</small></div><button class="btn" data-fsell="${id}">🐚 ${X.findPrice(id).toLocaleString()}</button></div>`).join('') + '<div class="sec">Fish</div>'; },
    whereText: f => WHERE[f.where] || 'around the island',
    newNow() { const o = {}; for (const f of LIST) if (!save.finds[f.id] && f.kind !== 'treasure' && out(f, G.clock)) o[f.kind] = (o[f.kind] || 0) + 1; return o; },
    sell(id) { const one = k => { save.shells += X.findPrice(k); if (--save.pack[k] <= 0) delete save.pack[k]; };
      if (id) { if (save.pack[id]) one(id); } else for (const k of Object.keys(save.pack)) if (save.museumF.includes(k)) while (save.pack[k]) one(k);
      X.AU.sfx('coin'); X.writeSave(); },
    init(x) {
      X = x; G = X.G; Wd = X.Wd; save = X.save; if (!LIST.length || !window.NNFindArt) return;
      textures(); buoyGeo = new THREE.SphereGeometry(.2, 12, 8); scout(); pots(); digs();
      X.menuTabs.push({ k: 'finds', n: 'Finds', render: journalHTML, click(e, rerender) { const c = e.target.closest('[data-fj]'); if (c) detail(c.dataset.fj, rerender); } });
      X.hooks.update.push((dt, c) => {
        save = X.save; const key = c.day + '|' + c.part + '|' + (G.ev.meteor ? 1 : 0) + '|' + c.season + c.weather; if (key !== itemKey) { itemKey = key; refresh(c); }
        for (const it of items) { it.s.position.y = it.y + Math.sin(G.t * 2 + it.t0) * .05; }
        if (bottle) bottle.s.material.rotation = Math.sin(G.t * 1.6) * .15;
        const now = Date.now(); potMeshes.forEach((m, i) => { const p = save.pots[i]; if (!p) return; const rdy = now - p.t >= POT_MS; m.position.y = m.userData.y + Math.sin(G.t * 1.8 + i) * .05; m.rotation.z = Math.sin(G.t * 1.3 + i) * .12; m.userData.flag.visible = rdy; });
        updateBugs(dt, c);
        const bp = $('bPot'); if (bp) { const free = save.potN - save.pots.length; bp.classList.toggle('on', G.area === 'island' && free > 0 && !G.fish && !!X.castTarget()); bp.innerHTML = `🧺<b>${free}</b>`; }
      });
      X.hooks.interact.push(() => {
        if (G.area !== 'island' || G.fish) return null;
        let best = null, bd = REACH_B; for (const b of bugs) { if (b.state !== 'idle') continue; const d = Math.hypot(b.x - G.px, b.z - G.pz); if (d < bd) { bd = d; best = b; } } if (best) return { label: 'Net!', go: () => swing(best) };
        for (const it of items) if (Math.hypot(it.x - G.px, it.z - G.pz) < 1.7) return { label: 'Pick up', go: () => { X.island.remove(it.s); items = items.filter(o => o !== it); save.picked.ids.push(it.id); got(it.f); } };
        if (bottle && Math.hypot(bottle.x - G.px, bottle.z - G.pz) < 1.8) return { label: 'Open', go: openBottle };
        for (let i = 0; i < save.maps.length; i++) if (Math.hypot(save.maps[i].x - G.px, save.maps[i].z - G.pz) < 1.7) return { label: 'Dig!', go: () => dig(i) };
        for (let i = 0; i < save.pots.length; i++) { const p = save.pots[i], dx = p.x - G.px, dz = p.z - G.pz, d = Math.hypot(dx, dz); if (d < 8.5 && Math.abs(X.angTo(G.ry, Math.atan2(dx, dz))) < .55) return { label: Date.now() - p.t >= POT_MS ? 'Pull pot' : 'Pot', go: () => pullPot(i) }; }
        return null;
      });
      X.tapHooks.push(tapBug);
      X.hooks.marks.push((m, big) => { for (const b of bugs) if (b.state === 'idle') m.push({ x: b.x, z: b.z, i: '🦋', s: .7 }); for (const p of save.maps) m.push({ x: p.x, z: p.z, i: '❌' }); for (const p of save.pots) m.push({ x: p.x, z: p.z, i: Date.now() - p.t >= POT_MS ? '🧺' : '⏳', s: .8 }); });
      X.on('net', (kind, p, d, name) => { if (kind === 'found' && d && X.FINDS[d.id] && p.area === G.area) (X.news || X.toast)(`${name} found a ${X.FINDS[d.id].name}!`); });
      const bp = $('bPot'); if (bp) bp.onclick = dropPot;
      addEventListener('keydown', e => { if (e.code === 'KeyP' && G.started && !X.uiOpen()) dropPot(); });
    }
  };
  window.NNFinds = NNFinds;
})();
