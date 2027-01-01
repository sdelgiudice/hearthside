'use strict';
/* ============ Nibble Nook · kin: fishing that ties the family together ============
   NNKin holds three add-ons:
   1. Tag and release. "Tag & let go" on the catch card: the fish swims off wearing your tag. Everyone's tags are shared
      through a hidden board, `tags` (one row per player, value = a time stamp so the newest wins, meta = { tags, got }).
      A tagged fish can turn up for anyone fishing the same water; it has grown a little. Nobody can change another
      player's row, so whoever lands a tagged fish lists its id in their own row's `got`, and everyone ignores tags
      found in anyone's `got`. Nothing is given between players: it is the same wild fish.
   2. Fish runs and the shared net. About twice an island season, for one day part, one kind of fish runs up the river
      mouth and river (shared clock, so everyone sees the same). Two posts stand at the river mouth; when two family
      members each hold one, a net fills over a few seconds and both get a haul.
   3. Legend hunts. Each legendary fish has three clues (where, when, in what weather), told by islanders as hearsay,
      one a day at most. With all three the hunt is on: its odds are far better for you when the signs are right.
   Save (all optional): tags [{id,f,cm,w,d,g,by}], tagGot [ids], tagDone [ids], tagged, tagsCaught, haulRun,
                        clues {fishId: bits 1 where | 2 when | 4 weather}, clueDay, legends [ids].
   Everything read from other players (board rows, live messages) is checked, clamped and escaped. */
(function () {
  const $ = id => document.getElementById(id);
  let X, G, save;

  /* ---------- numbers to tune (first guesses) ---------- */
  const TAG_MAX = 12, TAG_GOT_MAX = 60, TAG_DONE_MAX = 60, TAG_CHAIN = 3;
  const TAG_ODDS = 1 / 12;          // share of ordinary spawns that become a tagged fish, where one is waiting in that water
  const TAG_GROW = .015, TAG_GROW_MAX = .15;   // growth per island day, and the most it grows over its tagged size
  const TAG_OWN_DAYS = 2;           // island days before you can meet your own tagged fish again
  const TAG_REFRESH = 6 * 60;       // seconds between reads of the family's tags
  const RUN_SHARE = .75;            // share of river and river-mouth fish that are the run fish during a run
  const RUN_TEEM = 4;               // during a run, the water near you is topped up to this many shadows in all, the game's own included (generous, not a crowd; it was 8)
  const RUN_FEW = 4;                // shadows allowed in the river stretch during a run
  const RUN_OTHER = 1;              // during a run, the most shadows in other water near you (the rest of the room is kept for the run)
  const RUN_PACE = [2, 4.5];        // seconds between arrivals while the run tops the river up
  const RUN_HUSH = 8;               // seconds the run holds off after a runner frightens a fish
  const TAG_BACK = 25;              // seconds before a tagged fish frightened off by a runner swims back
  const RUN_NEAR = 16;              // how close to the river or its mouth you must be for the run to count
  const NET_R = 2.4, NET_SECS = 12; // how close to a post you stand, and how long a haul takes
  const HAUL_MIN = 4, HAUL_MAX = 7, HAUL_RARE = .12, HAUL_CHARM = .06;
  const HUNT_MUL = 5;               // a hunted legend weighs this much among the legendaries that are out when its conditions are met
  const HUNT_TIER = 1.5;            // ...and the legendary share of the roll is multiplied by this (game.js caps all such things together at ODDS.legendMax)

  const EMPTY = new Map();
  const peers = () => (X.NET && X.NET.peers ? X.NET.peers() : EMPTY);
  const cut = (n, d) => (typeof n === 'string' && n.trim() ? n.trim().slice(0, 24) : d || 'Someone');
  const uniq = (a, max) => [...new Set(a)].slice(-max);
  const dayName = d => `${X.INFO.seasons[((Math.floor(d / 7) % 4) + 4) % 4]} Day ${((d % 7) + 7) % 7 + 1}`;
  const myId = () => (G.me && G.me.id) || 'me';
  const online = () => !!(window.ONLINE && ONLINE.event);

  /* ---------- what water am I standing by? (looked up twice a second) ---------- */
  let at = null, nearRun = false, lookT = 0;
  const DIRS = []; for (let i = 0; i < 8; i++) DIRS.push([Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)]);
  function lookAround() {
    at = null; nearRun = false; if (G.area !== 'island') return;
    for (const r of [3, 7, 11, RUN_NEAR]) for (const d of DIRS) { const w = X.Wd.waterAt(G.px + d[0] * r, G.pz + d[1] * r); if (!w || w.type === 'fall') continue;
      if (!at && r <= 11) at = w.type; if (w.type === 'river' || w.type === 'mouth') nearRun = true; }
  }

  /* swap a freshly spawned shadow for one of a chosen fish (same place, same water) */
  let forceGold = null;
  function swap(ns, f, gold) {
    forceGold = gold; let s = null; try { s = X.makeShadow(ns.x, ns.z, { type: ns.water, y: ns.wy }, f); } catch (e) { s = null; } forceGold = null;
    if (!s) return null; s.dir = ns.dir; s.face = ns.face; X.removeShadow(ns); G.shadows.push(s); return s;
  }

  /* ================= 1. tag and release ================= */
  let pool = [];                 // other players' tags that are still out there: { id, f, cm, w, d, g, by, name, uid }
  let gone = new Set();          // tag ids someone has landed
  const heard = new Set();       // ...the ones I landed or heard about live this session (a board read must not forget them)
  let tagBack = null, tagS = null, mark = null, tagT = 30, tagBusy = false, told = [], toldT = 6;
  function cleanTag(t, today) {
    if (!t || typeof t !== 'object' || typeof t.id !== 'string' || !/^[\w-]{3,40}$/.test(t.id)) return null;
    const f = X.BYID[t.f]; if (!f || f.id === X.BIG_ID || !isFinite(t.cm) || !isFinite(t.d)) return null;
    const cm = Math.round(Math.max(f.size[0], Math.min(f.size[1] * 1.15, +t.cm)) * 10) / 10;
    const by = Array.isArray(t.by) ? t.by.filter(n => typeof n === 'string' && n.trim()).slice(-TAG_CHAIN).map(n => cut(n)) : [];
    return { id: t.id, f: f.id, cm, w: f.water, d: Math.min(today, Math.floor(+t.d)), g: t.g ? 1 : 0, by };
  }
  function myTags() { const today = G.clock ? G.clock.day : 0, done = save.tagDone || []; return (save.tags || []).map(t => cleanTag(t, today)).filter(t => t && !done.includes(t.id) && !gone.has(t.id)); }
  function grown(t) { const f = X.BYID[t.f], days = Math.max(0, (G.clock ? G.clock.day : t.d) - t.d);
    return Math.round(Math.min(t.cm * (1 + Math.min(TAG_GROW_MAX, days * TAG_GROW)), f.size[1] * 1.15) * 10) / 10; }
  function publish() { if (online()) ONLINE.event('tags', { tags: (save.tags || []).slice(-TAG_MAX), got: (save.tagGot || []).slice(-TAG_GOT_MAX) }); }
  function finish(id) {     // one of my own tags is over: it was landed
    save.tags = (save.tags || []).filter(t => t.id !== id); save.tagDone = uniq([...(save.tagDone || []), id], TAG_DONE_MAX); X.writeSave(); publish();
  }
  async function loadTags() {
    if (tagBusy || !window.ONLINE || !ONLINE.tagRows) return; tagBusy = true; let rows = null;
    try { rows = await ONLINE.tagRows(); } catch (e) { rows = null; }
    tagBusy = false; if (!Array.isArray(rows)) return; save = X.save;
    const me = myId(), today = G.clock ? G.clock.day : 0, next = [], g2 = new Set();
    for (const r of rows) { if (!r || typeof r !== 'object') continue; const name = cut(r.name, 'Family');
      if (Array.isArray(r.got)) for (const id of r.got.slice(-TAG_GOT_MAX)) if (typeof id === 'string') { g2.add(id);
        if (r.user_id !== me) { const mine = (save.tags || []).find(t => t.id === id); if (mine) { const f = X.BYID[mine.f]; told.push(`🏷️ ${name} caught the ${f ? f.name : 'fish'} you tagged!`); finish(id); } } }
      if (r.user_id === me || !Array.isArray(r.tags)) continue;
      for (const t of r.tags.slice(-TAG_MAX)) { const c = cleanTag(t, today); if (c) { c.name = name; c.uid = r.user_id; next.push(c); } } }
    for (const id of heard) g2.add(id); gone = g2; pool = next.filter(t => !g2.has(t.id));
  }
  /* a tag waiting in this water that I could meet now */
  function waiting(water) {
    const today = G.clock.day, own = myTags().filter(t => today - t.d >= TAG_OWN_DAYS).map(t => Object.assign({ own: 1 }, t));
    const list = pool.filter(t => !gone.has(t.id) && !(save.tagGot || []).includes(t.id)).concat(own).filter(t => t.w === water && X.BYID[t.f].rod <= save.rod);
    return list.length ? list[Math.floor(Math.random() * list.length)] : null;
  }
  function tagSpawn(ns, force) {
    if (tagS && G.shadows.includes(tagS)) return false;
    /* one a runner frightened right off (game.js normally hides it and swims it back itself) comes back to the same water after a pause, instead of waiting on the dice again */
    let back = null; if (tagBack) { if (gone.has(tagBack.t.id) || (save.tagGot || []).includes(tagBack.t.id) || G.t > tagBack.at + 600) tagBack = null; else if (G.t >= tagBack.at && !G.running && ns.water === tagBack.t.w) { back = tagBack.t; tagBack = null; } }
    if (!back && !force && Math.random() >= TAG_ODDS) return false;
    const t = back || waiting(ns.water); if (!t) return false; const s = swap(ns, X.BYID[t.f], !!t.g); if (!s) return false;
    s.gold = !!t.g; s.cm = grown(t); s.tag = t; s.life = Math.max(s.life, 120); tagS = s; return true;
  }
  function markMesh() {
    if (mark) return mark; const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: '#ff7a3a', transparent: true, opacity: 0, depthWrite: false }), top = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false });
    const a = new THREE.Mesh(new THREE.SphereGeometry(.11, 10, 8), mat), b = new THREE.Mesh(new THREE.SphereGeometry(.065, 8, 6), top); b.position.y = .1; a.renderOrder = b.renderOrder = 3; g.add(a, b); g.userData = { mat, top }; g.visible = false; X.island.add(g); mark = g; return g;
  }
  function tagUpdate(dt) {
    if (tagS && !G.shadows.includes(tagS)) tagS = null;
    if (tagS) { const m = markMesh(), s = tagS, L = .6 * s.sc + .3; m.visible = true; m.position.set(s.x - Math.cos(s.face) * L, s.wy + .07 + Math.sin(G.t * 2.2) * .025, s.z - Math.sin(s.face) * L); m.userData.mat.opacity = m.userData.top.opacity = s.a * .95; }
    else if (mark && mark.visible) mark.visible = false;
    if ((tagT -= dt) < 0) { tagT = TAG_REFRESH; loadTags(); }
    if (told.length && G.started && (toldT -= dt) < 0) { toldT = 6; (X.news || X.toast)(told.shift(), 6000); }
  }
  let line = null;
  function cardLine(ev, html) { if (!line) { line = document.createElement('div'); line.className = 'kinline'; } if (!line.parentNode || line.nextSibling !== ev.box) ev.box.parentNode.insertBefore(line, ev.box); line.innerHTML += `<p>${html}</p>`; }
  function tagCard(ev) {
    save = X.save; if (line) { line.innerHTML = ''; if (line.parentNode) line.parentNode.removeChild(line); }
    const f = ev.f, t = ev.s && ev.s.tag; let chain = [];
    if (t) {
      const grew = Math.round((ev.cm - t.cm) * 10) / 10, when = `on ${dayName(t.d)} at ${t.cm} cm`, growTx = grew > 0 ? ` It has grown ${grew} cm!` : ' It has hardly had time to grow.';
      const before = t.by.length ? ` Before that it wore a tag from ${t.by.map(n => X.esc(n)).join(', then ')}.` : '';
      cardLine(ev, t.own ? `🏷️ <b>Your own tag!</b> You let this one go ${when}.${growTx}${before}` : `🏷️ <b>Tagged by ${X.esc(t.name)}</b> ${when}.${growTx}${before}`);
      chain = t.own ? t.by.slice() : [...t.by, t.name].slice(-TAG_CHAIN);
      gone.add(t.id); heard.add(t.id); pool = pool.filter(o => o.id !== t.id); save.tagsCaught = (save.tagsCaught || 0) + 1;
      if (t.own) finish(t.id); else { save.tagGot = uniq([...(save.tagGot || []), t.id], TAG_GOT_MAX); X.writeSave(); publish(); if (X.NET && X.NET.count && X.NET.count() > 0) X.NET.event('tagc', { id: t.id }); }
    }
    if (f.id === X.BIG_ID || !ev.box) return;
    if ((X.save.stats.caught || 0) < 3 || (X.welcomed && !X.welcomed())) return;   /* nothing new on the card until three fish are caught and the welcome is over */
    const b = document.createElement('button'); b.className = 'btn kintag'; b.textContent = t ? '🏷️ Tag again & let go' : '🏷️ Tag & let go'; ev.box.insertBefore(b, ev.box.firstChild ? ev.box.firstChild.nextSibling : null);
    b.onclick = () => {
      save = X.save; const care = []; if (ev.gold) care.push('golden'); if (ev.first) care.push('your first'); else if (!save.museum.includes(f.id) && !save.bag.some(o => o.f === f.id)) care.push('one the museum needs');
      if (care.length && !X.sure(b, `Sure? It\u2019s ${care.join(', ')}`)) return;
      const tag = { id: (String(myId()).replace(/[^\w]/g, '').slice(-6) || 'me') + '-' + Date.now().toString(36), f: f.id, cm: ev.cm, w: f.water, d: G.clock.day, g: ev.gold ? 1 : 0, by: chain };
      save.tags = [...(save.tags || []), tag].slice(-TAG_MAX); save.tagged = (save.tagged || 0) + 1; X.writeSave(); publish();
      X.AU.sfx('splash'); ev.done(); X.toast(`🏷️ Off it swims, wearing your tag. ${online() ? 'Maybe one of the family will meet it!' : 'Perhaps you\u2019ll meet again in a few days.'}`, 3800); X.emit('released', f, ev.cm, ev.gold);
    };
  }
  function tagNews(kind, p, d, name) {
    if (kind !== 'tagc' || !d || typeof d.id !== 'string') return; save = X.save; const id = d.id.slice(0, 40);
    const mine = (save.tags || []).find(t => t.id === id); gone.add(id); heard.add(id); pool = pool.filter(o => o.id !== id);
    if (tagS && tagS.tag && tagS.tag.id === id && !(G.fish && G.fish.target === tagS)) { X.removeShadow(tagS); tagS = null; }
    if (mine) { const f = X.BYID[mine.f]; (X.news || X.toast)(`🏷️ ${X.esc(cut(name))} caught the ${f ? f.name : 'fish'} you tagged!`, 6000); finish(id); }
  }

  /* ================= 2. fish runs and the shared net ================= */
  let RUNFISH = [], posts = null, postG = null, netM = null, bar = null, run = null, prog = 0, fullT = 0, teemT = 0, holdT = -99, partner = null, doneWith = {}, doneKey = 0;
  const START = { morning: 5, day: 10, evening: 17, night: 21 };
  const runMemo = {};
  /* Eighth pass (many more species): the run fish is picked by its place in a list, so new river fish would change runs
     already posted on the notice board. Island seasons up to RUN_PIN_S (ends 5 Jan 2027) still pick among the first
     RUN_PIN_N rows of the fish list (the 136 kinds from before that pass); later seasons pick among all of them. */
  const RUN_PIN_S = 12598, RUN_PIN_N = 136;
  function runsOf(S) { return runMemo[S] || (runMemo[S] = runsMake(S)); }
  function runsMake(S) {
    const season = ((S % 4) + 4) % 4, out = [], h = X.hash32;
    for (let k = 0; k < 2; k++) {
      const day = S * 7 + (k ? 4 + Math.min(2, Math.floor(h(S * 613 + 17) * 3)) : 1 + Math.min(1, Math.floor(h(S * 977 + 5) * 2)));   // days 2-3 and 5-7 of a season: never the festival or the derby
      const pi = Math.min(2, Math.floor(h(S * 389 + k * 71 + 9) * 3)), part = X.PARTS[pi];
      const list = (S <= RUN_PIN_S ? RUNFISH.filter(f => X.FISH.indexOf(f) < RUN_PIN_N) : RUNFISH).filter(f => f.seasons.includes(season) && (f.parts === 'any' || f.parts.includes(part))); if (!list.length) continue;
      out.push({ day, part, pi, f: list[Math.min(list.length - 1, Math.floor(h(S * 211 + k * 37 + 3) * list.length))], key: day * 4 + pi });
    }
    return out;
  }
  function runNow(c) { if (!X || !c) return null; const S = Math.floor(c.day / 7); return runsOf(S).find(r => r.day === c.day && r.part === c.part) || null; }
  function nextRun(c) { const S = Math.floor(c.day / 7), now = c.day * 4 + X.PARTS.indexOf(c.part); return [...runsOf(S), ...runsOf(S + 1), ...runsOf(S + 2)].find(r => r.key > now) || null; }
  function event(c, ev, labels) {
    if (!X) return; const r = runNow(c); if (!r) return; ev.run = r.key; ev.runFish = r.f.id;
    labels.push(X.save.journal[r.f.id] ? `🐟 ${r.f.name} run in the river` : '🐟 A fish run in the river');
  }
  /* the two posts stand where the world says (SPOTS.net), one on each bank of the river mouth. Each is nudged along the line
     between them until it is on dry ground beside the water, so the net always spans the river whatever the bank does there. */
  function findPosts() {
    const W = X.Wd, N = W.SPOTS && W.SPOTS.net; if (!N || !N.a || !N.b) return null;
    const dx = N.b.x - N.a.x, dz = N.b.z - N.a.z, len = Math.hypot(dx, dz); if (len < 2) return null; const ux = dx / len, uz = dz / len;
    const wet = (x, z) => { const w = W.waterAt(x, z); return !!(w && w.depth > .05); };
    const dry = (x, z) => !wet(x, z) && !W.deckAt(x, z) && W.H(x, z) > -.05 && !(W.collidersNear ? W.collidersNear(x, z, .5).length : 0);
    let t0 = null, t1 = null; for (let t = -6; t <= len + 6; t += .2) { const x = N.a.x + ux * t, z = N.a.z + uz * t, w = W.waterAt(x, z); if (w && (w.type === 'mouth' || w.type === 'river') && w.depth > .05) { if (t0 === null) t0 = t; t1 = t; } }
    if (t0 === null) return null;                                                     /* no river between them: no net */
    const seat = (t, dir) => { for (let k = 0; k < 40; k++, t += dir * .2) { const x = N.a.x + ux * t, z = N.a.z + uz * t; if (dry(x, z)) return { x, z, y: W.H(x, z) }; } return null; };
    const a = seat(t0 - 1.1, -1), b = seat(t1 + 1.1, 1); if (!a || !b) return null;
    return { a, b, w: t1 - t0 };
  }
  function buildPosts() {
    if (postG || !posts) return; const g = new THREE.Group(), wood = new THREE.MeshLambertMaterial({ color: '#8a5a34' }), rope = new THREE.MeshLambertMaterial({ color: '#e8d8a8' }), flag = new THREE.MeshLambertMaterial({ color: '#f08a4a', side: THREE.DoubleSide });
    const pg = new THREE.CylinderGeometry(.13, .16, 1.7, 8), rg = new THREE.TorusGeometry(.2, .06, 6, 12), fg = new THREE.PlaneGeometry(.5, .3); rg.rotateX(Math.PI / 2);
    for (const p of [posts.a, posts.b]) { const m = new THREE.Mesh(pg, wood); m.position.set(p.x, p.y + .8, p.z); const r = new THREE.Mesh(rg, rope); r.position.set(p.x, p.y + 1.2, p.z); const f = new THREE.Mesh(fg, flag); f.position.set(p.x + posts.nx * .27, p.y + 1.5, p.z + posts.nz * .27); f.rotation.y = posts.ry; g.add(m, r, f); }
    // the net: a strip between the post tops that sags into the water
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d'); c.strokeStyle = '#f4ead0'; c.lineWidth = 3; for (let i = -64; i <= 64; i += 16) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + 64, 64); c.stroke(); c.beginPath(); c.moveTo(i + 64, 0); c.lineTo(i, 64); c.stroke(); }
    const tx = new THREE.CanvasTexture(cv); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(10, 2);
    const geo = new THREE.PlaneGeometry(1, 1, 12, 2), pos = geo.attributes.position, A = posts.a, B = posts.b;
    for (let i = 0; i < pos.count; i++) { const u = pos.getX(i) + .5, v = pos.getY(i) + .5, sag = Math.sin(u * Math.PI); pos.setXYZ(i, A.x + (B.x - A.x) * u, (A.y + (B.y - A.y) * u + 1.15) * (1 - sag * .75) + v * .9 - .55 * sag, A.z + (B.z - A.z) * u + sag * .5 * (v - .5) * posts.nz); if (posts.nx) pos.setX(i, pos.getX(i) + sag * .5 * (v - .5) * posts.nx); }
    geo.computeVertexNormals(); netM = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tx, transparent: true, opacity: .9, side: THREE.DoubleSide, depthWrite: false })); netM.renderOrder = 3; netM.visible = false; g.add(netM);
    postG = g; g.userData.free = [pg, rg, fg, geo, wood, rope, flag, tx, netM.material]; X.island.add(g);
  }
  function freePosts() { if (!postG) return; X.island.remove(postG); for (const o of postG.userData.free) o.dispose(); postG = null; netM = null; }
  const postOf = () => { if (!posts || G.area !== 'island') return 0; return Math.hypot(G.px - posts.a.x, G.pz - posts.a.z) < NET_R ? 1 : Math.hypot(G.px - posts.b.x, G.pz - posts.b.z) < NET_R ? 2 : 0; };
  /* someone else holding post `code` */
  function holder(code) { const P = code === 1 ? posts.a : posts.b; for (const [id, p] of peers()) { const st = p.state; if (st && !p.away && st.nh === code && st.a === 'island' && Math.hypot(st.x - P.x, st.z - P.z) < NET_R + 2.5) return p; } return null; }
  function haul(name, helpOnly) {
    save = X.save; const r = run; if (!r) return; name = cut(name);
    if (helpOnly || save.haulRun === r.key) { X.toast(`🥅 You helped ${X.esc(name)} haul the net!`, 4200); return; }
    save.haulRun = r.key; const f = r.f, n = HAUL_MIN + Math.floor(Math.random() * (HAUL_MAX - HAUL_MIN + 1)), now = Date.now(); let kept = 0, sold = 0, extra = '';
    for (let i = 0; i < n; i++) { const cm = X.rollSize(f);
      if (X.bagFree() > 0) { save.bag.push({ f: f.id, cm }); kept++; const j = save.journal[f.id];
        save.journal[f.id] = j ? Object.assign(j, { n: j.n + 1, best: Math.max(j.best, cm), small: Math.min(j.small || j.best, cm), last: now }) : { n: 1, best: cm, small: cm, first: now, last: now }; save.stats.caught++; }
      else sold += X.sellBase ? X.sellBase(f.id) : f.price; }
    sold = Math.round(sold); X.wallet.earn(sold, 'sell'); const roll = Math.random();
    if (roll < HAUL_CHARM && window.NNTackle && NNTackle.giveCharm) { let c = null; try { c = NNTackle.giveCharm(); } catch (e) {} if (c) extra = ` And tangled in the net: a rod charm, the ${c}!`; }
    else if (roll < HAUL_CHARM + HAUL_RARE && X.bagFree() > 0) { const rares = X.FISH.filter(o => (o.water === 'river' || o.water === 'mouth') && o.rarity === 3 && o.rod <= save.rod && X.isOut(o)), o = rares[Math.floor(Math.random() * rares.length)];
      if (o) { const cm = X.rollSize(o), j = save.journal[o.id]; save.bag.push({ f: o.id, cm }); save.journal[o.id] = j ? Object.assign(j, { n: j.n + 1, best: Math.max(j.best, cm), small: Math.min(j.small || j.best, cm), last: now }) : { n: 1, best: cm, small: cm, first: now, last: now }; save.stats.caught++; extra = ` And something special came up with them: a ${o.name}!`; } }
    X.writeSave(); X.AU.sfx('rare'); if (X.buzz) X.buzz([30, 60, 30]);
    X.say('The shared net', `You and ${name} hauled the net together! ${n} ${f.name}${kept ? `: ${kept} in your bag` : ''}${sold ? `${kept ? ', and' : ':'} ${n - kept} sold to Barnaby for 🐚 ${sold.toLocaleString()} because your bag is full` : ''}.${extra}`, [{ t: 'Hooray!', p: true }]);
  }
  function explain() { X.say('The shared net', 'Two posts, one on each bank. When two of the family each stand at a post and hold the button, a net stretches across the river and fills with the run. It takes two, so call someone over!', [{ t: 'OK', p: true }]); }
  function runUpdate(dt, c) {
    const r = G.ev && G.ev.run ? runNow(c) : null;
    if ((r && r.key) !== (run && run.key)) { run = r; prog = 0; partner = null; doneWith = {}; if (r) { buildPosts(); if (G.started && G.area === 'island') X.toast(save.journal[r.f.id] ? `🐟 The ${r.f.name} are running up the river!` : '🐟 A great run of fish is coming up the river!', 4600); } else freePosts(); }
    if (!run || !posts) { G.netHold = 0; if (bar && bar.classList.contains('on')) bar.classList.remove('on'); return; }
    // the run itself: the river and its mouth fill up near you, mostly with the run fish, without any walking
    if (nearRun && G.area === 'island' && (teemT -= dt) < 0 && !G.running) { teemT = RUN_PACE[0] + Math.random() * (RUN_PACE[1] - RUN_PACE[0]); let n = 0; for (const s of G.shadows) if (s.state === 'swim' && Math.hypot(s.x - G.px, s.z - G.pz) < 24) n++;
      if (n < RUN_TEEM) for (let i = 0; i < 8; i++) { const a = Math.random() * 6.28, d = 4 + Math.random() * 18, x = G.px + Math.cos(a) * d, z = G.pz + Math.sin(a) * d, w = X.Wd.waterAt(x, z);
        if (!w || (w.type !== 'river' && w.type !== 'mouth') || w.depth <= .45 || X.Wd.deckAt(x, z) || (G.fish && Math.hypot(G.fish.tg.x - x, G.fish.tg.z - z) < 4)) continue;
        let free = true; for (const s of G.shadows) if (Math.hypot(s.x - x, s.z - z) < 2.4) { free = false; break; } if (!free) continue;
        const f = Math.random() < RUN_SHARE ? run.f : X.rollFish(w.type); if (f) G.shadows.push(X.makeShadow(x, z, w, f)); break; } }
    const code = postOf(), holding = !!(code && G.holding && !G.fish && !X.uiOpen()); G.netHold = holding ? code : 0; if (holding) holdT = G.t;
    const other = holding ? holder(3 - code) : null, ok = other && !doneWith[other.id];
    if (ok) { prog = Math.min(1, prog + dt / NET_SECS); partner = other; } else prog = Math.max(0, prog - dt / 3);
    if (prog >= 1 && partner) { fullT += dt;
      if (String(myId()) < String(partner.id) || fullT > 6) {     // the lower id judges; if their word never comes, take the haul anyway (it is once a run either way)
        const mine = String(myId()) < String(partner.id); if (mine && X.NET) X.NET.event('haul', { k: run.key, to: partner.id });
        if (mine && save.haulRun !== run.key && online()) ONLINE.event('haul', { fish: run.f.name, who: cut(partner.name) });
        doneWith[partner.id] = 1; prog = 0; fullT = 0; haul(partner.name); partner = null; } }
    else fullT = 0;
    // the net shows whenever both posts are held, by anyone
    if (netM) { const a = (holding && code === 1) || holder(1), b = (holding && code === 2) || holder(2); netM.visible = !!(a && b); if (netM.visible) netM.material.map.offset.x = Math.sin(G.t * 1.3) * .03; }
    if (bar) { const show = !!(code && (holding || prog > 0)) && !X.uiOpen(); if (show !== bar.classList.contains('on')) bar.classList.toggle('on', show);
      if (show) { const tx = ok ? `Hauling with ${cut(other.name)}…` : other ? 'You two have already hauled this run.' : peers().size ? 'Holding… someone needs to hold the other post.' : 'It takes two. Call someone over!';
        if (bar._tx !== tx) { bar._tx = tx; bar.lastChild.textContent = tx; } bar.firstChild.firstChild.style.width = Math.round(prog * 100) + '%'; } }
  }
  function haulNews(kind, p, d, name) {
    if (kind !== 'haul' || !d || !run || d.k !== run.key || d.to !== myId() || !p) return; if (G.t - holdT > 8 || doneWith[p.id]) return;
    doneWith[p.id] = 1; prog = 0; fullT = 0; partner = null; haul(name);
  }
  function nextRunHTML() {
    const c = G.clock, on = runNow(c), n = on ? null : nextRun(c); let when = 'watch this space';
    if (on) when = 'now!'; else if (n) { const hrs = ((n.day - c.day) * X.DAY_MS + (START[n.part] / 24) * X.DAY_MS - (c.ms % X.DAY_MS)) / 3600000;
      when = `${dayName(n.day)}, ${X.PART_NAME[n.part].toLowerCase()}${G.test ? '' : `<br>(about ${hrs < 1 ? Math.max(1, Math.round(hrs * 60)) + ' minutes' : hrs < 1.5 ? 'an hour' : hrs < 36 ? Math.round(hrs) + ' hours' : Math.round(hrs / 12) / 2 + ' days'})`}`; }
    return `<div class="row"><div class="grow"><b>🐟 Fish run</b><small>About twice a season, for one part of a day, the river and river mouth teem with one kind of fish. Two of you can stretch the shared net between the posts at the river mouth, down in Reedy Marsh.</small></div><small style="text-align:right">${when}</small></div>`;
  }

  /* ================= 3. legend hunts ================= */
  let LEG = [], huntTold = '';
  const PLACE = { sea: 'off the open beach', pier: 'off the end of the pier', mouth: 'where the river meets the sea, down past Reedy Marsh', river: 'in the river', pond: 'in the pond by the Old Plaza', cliff: 'up in the Highlands, where the river runs along the clifftop', lake: 'in the Mountain Lake, up in the Highlands', reef: 'out at Coral Cove', deep: 'under the lighthouse, off the end of Long Strand', cave: 'in the Sea Cave pool' };
  const AT = { sea: 'on the beach', pier: 'at the pier', mouth: 'at the river mouth, below Reedy Marsh', river: 'on the river', pond: 'at the pond', cliff: 'on the clifftop river, up in the Highlands', lake: 'at the Mountain Lake', reef: 'at Coral Cove', deep: 'by the lighthouse', cave: 'in the Sea Cave' };
  const PART_TX = { morning: 'in the morning', day: 'around midday', evening: 'in the evening', night: 'at night' };
  const WX_TX = { storm: 'a storm', fog: 'thick fog', snow: 'falling snow', rain: 'the rain', sunny: 'bright sunshine', cloudy: 'grey cloud' };
  /* a little hand-written colour for each legend: what somebody glimpsed (never its name) */
  const GLIMPSE = { stormcaller_marlin: 'a fin like a ship\u2019s sail', mistwraith_koi: 'a pale shape, white as milk', frostcrown_huchen: 'something long with a glittering crown', old_lullaby: 'a long neck and a low humming song',
    rainbow_empress_ray: 'a great flat shadow trailing colours', lightkeeper_leviathan: 'a back like an island, rising and sinking', crystal_cavern_wyrm: 'a long coil that made the stones hum',
    grandfather_willow: 'a mossy back as broad as a rowboat', lilypad_monarch: 'a crown of lily pads gliding against the wind',
    old_anvilhead: 'a head as wide as a rowing boat is long', tidewarden_seasteed: 'a tall curled shape wearing a little gold crown',
    great_white_shark: 'a tall grey fin cutting the water without a sound' };
  const orList = a => a.length < 2 ? a[0] : a.slice(0, -1).join(', ') + ' or ' + a[a.length - 1];
  const placeOf = f => PLACE[f.water] || `in the ${X.INFO.waters[f.water] || 'water'}`;
  const whenOf = f => `${f.seasons.length >= 4 ? 'all year round' : 'in ' + orList(f.seasons.map(s => X.INFO.seasons[s].toLowerCase()))}, ${f.parts === 'any' ? 'at any hour' : orList(f.parts.map(p => PART_TX[p] || p))}`;
  const condOf = f => f.weather && f.weather.length ? 'in ' + orList(f.weather.map(w => WX_TX[w] || w)) : 'in any weather at all, so long as the line is strong';
  const cap1 = s => s.charAt(0).toUpperCase() + s.slice(1);
  const VOICE = ['pip', 'marigold', 'tuck', 'barnaby', 'odalie'], VNAME = { pip: 'Pip', marigold: 'Marigold', tuck: 'Tuck', barnaby: 'Barnaby', odalie: 'Odalie' };
  /* each islander's way of telling each kind of clue: [where, when, weather] */
  const TELL = {
    pip: [(g, p) => `I saw ${g} ${p}! It was THIS big. No, bigger! Ribbit!`, (g, w) => `That giant thing? It only shows up ${w}. I stayed awake to check. Mostly.`, (g, c) => `It only ever comes ${c}. I was out ${c} once and my knees went all wobbly.`],
    marigold: [(g, p) => `I was hanging out the washing, dear, and there was ${g} ${p}. I nearly dropped a sock.`, (g, w) => `It keeps its own calendar, dear. ${cap1(w)}, and never otherwise.`, (g, c) => `It likes it best ${c}, dear. Do wrap up if you go looking.`],
    tuck: [(g, p) => `Mm. ${cap1(g)}, ${p}. I saw it once. Sixty years ago, or last Tuesday.`, (g, w) => `No rush. But be there ${w}. It keeps better time than I do.`, (g, c) => `It waits for the weather. ${cap1(c)}, mm. Then it comes.`],
    barnaby: [(g, p) => `A customer swore blind there was ${g} ${p}. Paid in wet shells, so I believe it.`, (g, w) => `If I were after it I\u2019d shut the shop ${w}. Not that I\u2019m telling you how to fish.`, (g, c) => `Folk only come in talking about it after they\u2019ve been out ${c}. Funny, that.`],
    odalie: [(g, p) => `The museum\u2019s oldest ledger has one line about it: \u201c${cap1(g)}, seen ${p}.\u201d No drawing, alas.`, (g, w) => `My notes are quite clear. Every sighting was ${w}.`, (g, c) => `One must be precise: it has only ever been recorded ${c}.`]
  };
  const RELAY = { pip: (w, t) => `Ooh! ${w} told me a secret and I remembered ALL of it: \u201c${t}\u201d`, marigold: (w, t) => `${w} was saying just the other day, dear: \u201c${t}\u201d`, tuck: (w, t) => `Mm. ${w} said a thing worth keeping. \u201c${t}\u201d` };
  /* clue k (0 where, 1 when, 2 weather) of legend f: who tells it, and their words */
  function clue(f, k) { const i = LEG.indexOf(f), who = VOICE[Math.min(4, Math.floor(X.hash32(i * 71 + k * 29 + 11) * 5))], g = GLIMPSE[f.id] || 'something enormous';
    return { who, name: VNAME[who], text: TELL[who][k](g, k === 0 ? placeOf(f) : k === 1 ? whenOf(f) : condOf(f)) }; }
  const bits = f => (save.clues && save.clues[f.id]) | 0, caughtL = f => !!save.journal[f.id] || (save.legends || []).includes(f.id);
  const hunting = f => (bits(f) & 7) === 7 && !caughtL(f);
  /* give the next clue (one legend at a time); returns { f, k } or null when there is nothing left to learn */
  function grant() {
    save = X.save; const open = LEG.filter(f => !caughtL(f) && (bits(f) & 7) !== 7); if (!open.length) return null;
    const f = open.find(o => bits(o)) || open[Math.floor(Math.random() * open.length)], left = [0, 1, 2].filter(k => !(bits(f) & (1 << k))), k = left[Math.floor(Math.random() * left.length)];
    save.clues = save.clues || {}; save.clues[f.id] = bits(f) | (1 << k); save.clueDay = G.clock.day; X.writeSave();
    setTimeout(() => { X.AU.sfx('chime'); X.toast(hunting(f) ? '📜 That\u2019s every clue for one legend. The hunt is on! See Menu > Legends.' : '📜 A new legend clue! It\u2019s written down under Menu > Legends.', 4600); }, 900);
    return { f, k };
  }
  /* chatter.js asks this for every greeting: an islander who likes you may pass on a clue instead (one an island day) */
  function clueLine(id) {
    if (!X || !G.clock || !RELAY[id] || !G.started) return null; save = X.save; if (save.clueDay === G.clock.day) return null;
    if (window.NNSocial && NNSocial.hearts && NNSocial.hearts(id) < 1) return null;
    const got = grant(); if (!got) return null; const c = clue(got.f, got.k); return c.who === id ? c.text : RELAY[id](c.name, c.text);
  }
  function legendsHTML() {
    save = X.save; let have = 0, done = 0; for (const f of LEG) { if (caughtL(f)) done++; for (let k = 0; k < 3; k++) if (bits(f) & (1 << k)) have++; }
    const ICON = ['📍', '🕰️', '☁️'], WHAT = ['Where', 'When', 'Weather'];
    return `<p>The island\u2019s legends are only ever whispered about. Islanders who like you (one heart or more) pass on what they\u2019ve heard: one clue an island day at most, and sometimes one for bringing what they ask for.</p>
      <p class="small dim">Clues: <b>${have}</b> · Legends caught: <b>${done} / ${LEG.length}</b></p>` + LEG.map((f, i) => { const got = caughtL(f), b = got ? 7 : bits(f), on = hunting(f);
      return `<div class="kleg${got ? ' got' : ''}${on ? ' hunt' : ''}"><div class="kpic${got ? '' : ' sil'}">${X.portraitTag(f.id, 150)}</div><div class="kinfo"><b>${got ? X.esc(f.name) : 'Legend ' + (i + 1) + ': unknown'}</b>
        ${got ? `<span class="tag2">${(save.legends || []).includes(f.id) ? '🏆 Hunt complete' : '✅ Caught'}</span>` : on ? `<span class="tag2">🔥 The hunt is on</span>` : ''}
        ${[0, 1, 2].map(k => { const c = b & (1 << k) ? clue(f, k) : null; return `<div class="kclue${c ? '' : ' no'}"><i>${ICON[k]}</i><span>${c ? `<b>${c.name}:</b> ${X.esc(c.text)}` : `${WHAT[k]}: ?`}</span></div>`; }).join('')}
        ${on ? `<small>You know all there is to know. When the signs are right it is far more likely to come to you. You will want the ${X.esc(X.RODS[f.rod].name)}.</small>` : ''}</div></div>`; }).join('');
  }
  /* hunts whose signs are right this very moment */
  const signs = () => LEG.filter(f => hunting(f) && X.isOut(f));
  function huntUpdate() { if (!at || !G.started) return; for (const f of LEG) if (f.water === at && hunting(f) && X.isOut(f)) { const k = f.id + G.clock.day + G.clock.part; if (huntTold !== k) { huntTold = k; (X.news || X.toast)(`👑 The signs are right for a legend ${AT[f.water] || 'here'}…`, 6000); } } }
  function nowHTML() { if (!X || !G.clock) return ''; save = X.save; return signs().map(f => `<p>👑 <b>The signs are right for a legend ${AT[f.water] || 'somewhere'}…</b></p>`).join(''); }
  function legendCard(ev) { const f = ev.f; if (f.rarity !== 5 || f.id === X.BIG_ID) return; save = X.save; const all = (bits(f) & 7) === 7, first = !(save.legends || []).includes(f.id) && ev.first;
    if (all && !(save.legends || []).includes(f.id)) { save.legends = [...(save.legends || []), f.id]; X.writeSave(); cardLine(ev, '🏆 <b>Legend hunt complete!</b> You followed every clue, and here it is.'); }
    else if (first) cardLine(ev, '👑 <b>A legend, found without all its clues!</b> The islanders will hardly believe it.'); }

  /* ---------- joining two saves (called from NN_MERGE) ---------- */
  function merge(out, a, b) {
    for (const k of ['tagged', 'tagsCaught', 'clueDay', 'haulRun']) { const v = Math.max(a[k] || 0, b[k] || 0); if (v) out[k] = v; }
    for (const [k, max] of [['tagGot', TAG_GOT_MAX], ['tagDone', TAG_DONE_MAX], ['legends', 99]]) if (a[k] || b[k]) out[k] = uniq([...(a[k] || []), ...(b[k] || [])].filter(x => typeof x === 'string'), max);
    if (a.tags || b.tags) { const seen = {}, done = out.tagDone || []; for (const t of [...(a.tags || []), ...(b.tags || [])]) if (t && typeof t.id === 'string' && !done.includes(t.id)) seen[t.id] = t;
      out.tags = Object.values(seen).sort((x, y) => (x.d - y.d) || (x.id < y.id ? -1 : 1)).slice(-TAG_MAX); }
    if (a.clues || b.clues) { out.clues = Object.assign({}, a.clues || {}); for (const [k, v] of Object.entries(b.clues || {})) out.clues[k] = ((out.clues[k] | 0) | (v | 0)) & 7; }
  }

  window.NNKin = {
    merge, event, clueLine, nowHTML, nextRunHTML, runNow, nextRun, runsOf, legendsHTML, grant, loadTags, tagSpawn,
    hunting: id => !!(X && X.BYID[id] && hunting(X.BYID[id])), posts: () => posts, pool: () => pool, clue,
    init(x) {
      X = x; G = X.G; save = X.save;
      LEG = X.FISH.filter(f => f.rarity === 5 && f.id !== X.BIG_ID);
      RUNFISH = X.FISH.filter(f => (f.water === 'river' || f.water === 'mouth') && f.rarity <= 2 && f.rod === 0 && !f.weather && !f.need);
      try { posts = findPosts(); if (posts) { const l = Math.hypot(posts.b.x - posts.a.x, posts.b.z - posts.a.z) || 1; posts.nx = -(posts.b.z - posts.a.z) / l; posts.nz = (posts.b.x - posts.a.x) / l; posts.ry = Math.atan2(posts.nx, posts.nz) + Math.PI / 2; } } catch (e) { posts = null; }
      bar = document.createElement('div'); bar.id = 'kinnet'; bar.innerHTML = '<div class="prog"><i></i><b>🥅 The shared net</b></div><span></span>'; document.body.appendChild(bar);

      X.addMod('gold', v => (forceGold === null ? undefined : forceGold ? 1 : 0));
      X.addMod('cap', v => (run && nearRun ? Math.max(v, RUN_TEEM) : undefined));
      X.addMod('few', (v, w) => (run && w === 'river' ? Math.max(v, RUN_FEW) : undefined));
      X.addMod('free', v => (run && nearRun && !G.running ? true : undefined));
      X.addMod('weight', (v, c) => (c && c.f && c.f.rarity === 5 && hunting(c.f) ? v * HUNT_MUL : undefined));
      X.addMod('tier', (B, c) => { if (c && c.list && c.list.some(f => f.rarity === 5 && hunting(f))) { B.leg *= HUNT_TIER; if (!B.why.includes('a legend hunt')) B.why.push('a legend hunt'); } });
      X.addMod('state', st => { if (G.netHold) st.nh = G.netHold; });

      X.on('spawn', ns => { save = X.save; if (!ns || !G.clock || ns.onLand || ns.f.id === X.BIG_ID) return; if (tagSpawn(ns)) return;
        if (!run) return; const inRun = ns.water === 'river' || ns.water === 'mouth';
        if (inRun) { if (ns.f !== run.f && Math.random() < RUN_SHARE) swap(ns, run.f, null); }
        else if (nearRun) { let n = 0; for (const s of G.shadows) if (s !== ns && s.state === 'swim' && s.water !== 'river' && s.water !== 'mouth') n++; if (n >= RUN_OTHER) X.removeShadow(ns); } });
      X.on('scared', s => { teemT = Math.max(teemT, RUN_HUSH); if (s && s.tag && s.state !== 'hide') tagBack = { t: s.tag, at: G.t + TAG_BACK }; });
      X.on('card', ev => { try { tagCard(ev); legendCard(ev); } catch (e) { if (window.NNSafe) NNSafe.oops(e, 'kin card'); } });
      X.on('net', (kind, p, d, name) => { tagNews(kind, p, d, name); haulNews(kind, p, d, name); });
      X.on('helped', v => { save = X.save; if (G.clock && save.clueDay !== G.clock.day) grant(); });
      X.on('ready', () => { save = X.save; tagT = 4; });

      X.hooks.update.push((dt, c) => { save = X.save; c = c || G.clock; if (!c) return; if ((lookT -= dt) < 0) { lookT = .5; lookAround(); huntUpdate(); } tagUpdate(dt); runUpdate(dt, c); });
      X.hooks.interact.unshift(() => { if (!run || G.fish || !postOf()) return null; return peers().size ? { label: 'Hold the net!', go() {} } : { label: 'Net post', go: explain }; });
      X.hooks.marks.push(m => { if (run && posts) m.push({ x: (posts.a.x + posts.b.x) / 2, z: (posts.a.z + posts.b.z) / 2, i: '🐟', n: 'Fish run' }); });
      X.menuTabs.push({ k: 'legends', n: 'Legends', tab: 'coll', chip: 'Legends', order: 50, when: () => !X.meets || X.meets('menu:legends'), render: legendsHTML, click() {} });
    }
  };
})();
