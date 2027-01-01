'use strict';
/* ============ Nibble Nook · looking closely ============
   NNTour: a close-up viewer for the museum's tanks and cabinets and for the family aquarium.
   The camera leaves you and frames one exhibit; a card at the bottom lists what lives there.
   Tap a picture (or the fish itself) to follow it round the tank and read about it; the arrows walk
   on to the next exhibit, which is also Odalie's tour. Things you haven't found show as shadows with a hint.
   A "stop" is { title, cam:{tx,ty,tz,yaw,pitch,d,dp}, things:[{id, on, by}], objs:()=>[{id,o}], spin, line }.
   game.js reads G.view for the camera and sends taps through X.emit('viewtap' | 'roomtap'). */
(function () {
  const $ = id => document.getElementById(id);
  let X, G, el, stops = [], idx = 0, sel = null, base = null, ray = null, v2 = null, tmp = null, onClose = null;
  const stars = n => '★'.repeat(n) + '☆'.repeat(5 - n);
  const SHADOW = ['tiny', 'small', 'medium-sized', 'large', 'huge', 'finned'];

  function thing(id) { return X.BYID[id] || X.FINDS[id]; }
  function seasonsText(f) { const s = f.seasons || [0, 1, 2, 3]; return s.length >= 4 ? 'all year' : s.map(i => X.INFO.seasons[i]).join(', '); }
  function whereFind(f) { return window.NNFinds ? NNFinds.whereText(f) : 'around the island'; }

  function detailHTML(t) {
    const f = thing(t.id), save = X.save, fish = !!X.BYID[t.id], j = fish ? save.journal[t.id] : save.finds[t.id];
    const out = fish ? X.isOut(f) : (window.NNFinds && NNFinds.out ? NNFinds.out(f, G.clock) : false);
    const when = fish ? `${X.whenHint(f)} · ${seasonsText(f)}${f.weather ? ' · only in ' + f.weather.join(' or ') : ''}` : `${whereFind(f)} · ${seasonsText(f)}${f.weather ? ' · only in ' + f.weather.join(' or ') : ''}`;
    const now = out ? '<span class="vnow">✨ Around right now</span>' : '';
    if (!t.on && !j) return `<div class="vd"><div class="vpic unk">${pic(t.id, 96)}</div><div class="vtx"><b>???</b><small class="rar${f.rarity}t">${stars(f.rarity)} ${X.RAR[f.rarity - 1]}</small>
      <p>${fish ? `A ${SHADOW[f.shadow - 1] || ''} shadow somewhere in the ${X.INFO.waters[f.water]}.` : `Something to look for ${whereFind(f)}.`} ${now}</p></div></div>`;
    const mine = j ? (fish ? `Caught <b>${j.n}</b> · biggest <b>${j.best} cm</b>${j.gold ? ` · ✨ golden <b>${j.gold}</b>` : ''}` : `Found <b>${j.n || 1}</b>`) : 'You haven\u2019t found one yourself yet.';
    return `<div class="vd"><div class="vpic${t.on ? '' : ' dim'}">${pic(t.id, 96)}</div><div class="vtx"><b>${f.name}</b><small class="rar${f.rarity}t">${stars(f.rarity)} ${X.RAR[f.rarity - 1]}</small>
      <p>${t.by ? `Given by <b>${X.esc(t.by)}</b>. ` : ''}${t.on ? '' : '<i>Not here yet.</i> '}${mine}<br>${fish ? 'Lives' : 'Look'} ${when}. ${now}</p>${t.on || j ? `<p class="vfact">${f.fact || ''}</p>` : ''}</div></div>`;
  }
  function pic(id, px) { return X.BYID[id] ? X.portraitTag(id, px) : X.findTag(id, Math.round(px * .7)); }

  function render() {
    const s = stops[idx], have = s.things.filter(t => t.on).length;
    $('vTitle').innerHTML = `${X.esc(s.title)} <small>${have}/${s.things.length}</small>`;
    $('vPrev').style.visibility = $('vNext').style.visibility = stops.length > 1 ? 'visible' : 'hidden';
    $('vStrip').innerHTML = s.things.map(t => { const known = t.on || (X.BYID[t.id] ? X.save.journal[t.id] : X.save.finds[t.id]);
      return `<button class="vc ${t.on ? 'rar' + thing(t.id).rarity : known ? 'dim' : 'unk'}${sel === t.id ? ' on' : ''}" data-v="${t.id}">${pic(t.id, 60)}</button>`; }).join('') || '<p class="dim">Nothing here yet.</p>';
    const t = s.things.find(t => t.id === sel);
    $('vInfo').innerHTML = t ? detailHTML(t) : `<p class="vline">${s.line || ''}</p>`;
    X.paintPortraits(el);
    const on = $('vStrip').querySelector('.on'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest', inline: 'center' });
  }
  function frame() { const s = stops[idx]; base = s.cam; sel = null; if (s.tk && s.tk.bring) s.tk.bring(null); G.view = Object.assign({ spin: s.spin || 0 }, base); G.adjY = G.adjP = 0; }
  function go(i) { idx = (i + stops.length) % stops.length; frame(); X.AU.sfx('ui'); render(); }
  function pick(id) {
    const s = stops[idx]; if (sel === id) id = null; sel = id; X.AU.sfx('pop');
    if (s.tk && s.tk.bring) s.tk.bring(id);   /* a crowded museum tank shows some fish at a time: fetch this one */
    const o = id && s.objs ? (s.objs().find(o => o.id === id) || {}).o : null;
    G.view = Object.assign({ spin: 0 }, base, o ? { follow: o, d: base.fd || 3.4, dp: base.fdp || 4.4, pitch: Math.min(base.pitch, .12) } : { spin: id ? 0 : stops[idx].spin || 0 });
    render();
  }
  function open(list, i, done) {
    if (!list.length) return; X.closeAll(); stops = list; idx = Math.max(0, Math.min(list.length - 1, i || 0)); onClose = done || null;
    frame(); document.body.classList.add('viewing'); el.classList.add('on'); render();
  }
  function close() { if (!G.view) return; G.view = null; el.classList.remove('on'); document.body.classList.remove('viewing'); G.snapCam = false; const f = onClose; onClose = null; if (f) f(); }

  /* a tap on the picture itself: did it land on one of this exhibit's creatures? */
  function hit(cx, cy, objs, exact) {
    if (!ray) { ray = new THREE.Raycaster(); v2 = new THREE.Vector2(); }
    v2.set(cx / innerWidth * 2 - 1, -(cy / innerHeight) * 2 + 1); ray.setFromCamera(v2, X.cam);
    let best = null, bd = 1e9;
    for (const it of objs) { const h = ray.intersectObject(it.o, true)[0]; if (h && h.distance < bd) { bd = h.distance; best = it; } }
    if (best || exact) return best;
    // fish are small on a phone: accept the nearest one within a thumb's width
    tmp = tmp || new THREE.Vector3(); let bp = Math.max(34, Math.min(innerWidth, innerHeight) * .06);
    for (const it of objs) { it.o.getWorldPosition(tmp).project(X.cam); if (tmp.z > 1) continue; const d = Math.hypot((tmp.x + 1) / 2 * innerWidth - cx, (1 - tmp.y) / 2 * innerHeight - cy); if (d < bp) { bp = d; best = it; } }
    return best;
  }

  /* ---------- the museum's stops: the tanks (eleven now, one per water), then the four cabinets ---------- */
  function museumStops() {
    const r = G.interior, save = X.save; if (!r || r.kind !== 'museum') return [];
    const out = r.tanks.map(tk => {
      const all = X.FISH.filter(f => f.water === tk.water), have = all.filter(f => save.museum.includes(f.id)).length, side = tk.w < tk.d;
      const outNow = all.filter(f => !save.museum.includes(f.id) && X.isOut(f)).length, x = tk.g.position.x, z = tk.g.position.z;
      return { tk, title: X.INFO.waters[tk.water] + ' wing', things: all.map(f => ({ id: f.id, on: save.museum.includes(f.id) })),
        objs: () => tk.fish.map(o => ({ id: o.sp.id, o: o.m })),
        cam: { tx: x, ty: tk.y0 + tk.h * .5, tz: z, yaw: side ? (x < 0 ? Math.PI / 2 : -Math.PI / 2) : 0, pitch: .14, d: 8, dp: 9.5 },
        line: have >= all.length ? `Every fish of the ${X.INFO.waters[tk.water]} is here. A complete wing!` : have ? `${have} of ${all.length} so far.${outNow ? ` ${outNow} we still need ${outNow > 1 ? 'are' : 'is'} out there right now.` : ''} Tap a fish to follow it.` : `This tank is waiting for its first fish from the ${X.INFO.waters[tk.water]}.${outNow ? ` ${outNow} kind${outNow > 1 ? 's are' : ' is'} out there right now.` : ''}` };
    });
    for (const c of r.cabs || []) { const all = Object.values(X.FINDS).filter(f => f.kind === c.kind), have = all.filter(f => save.museumF.includes(f.id)).length;
      out.push({ cab: c, title: 'Cabinet of ' + NN_FINDINFO.kinds[c.kind], things: all.map(f => ({ id: f.id, on: save.museumF.includes(f.id) })), objs: () => c.sprites,
        cam: { tx: c.x, ty: 5.4, tz: c.z, yaw: 0, pitch: .03, d: Math.max(6.5, c.w * .95), dp: Math.max(9, c.w * 1.9), fd: 3, fdp: 4 },
        line: have >= all.length ? 'Complete! Every one found and framed.' : `${have} of ${all.length} so far. Shadows are the ones still to find.` }); }
    return out;
  }
  /* a registered room (X.addRoom) lists its own exhibits with room.stops(); the old hall builds them from its tanks and cabinets */
  function roomStops() { const r = G.interior; if (!r) return []; if (r.stops) { try { return r.stops() || []; } catch (e) { console.error(e); return []; } } return museumStops(); }
  function museum(i, intro) { const s = roomStops(); if (!s.length) return; open(s, i || 0); if (intro) { s[idx].line = intro + ' ' + s[idx].line; render(); } }

  /* ---------- the welcome: a new islander's first few minutes ----------
     One idea at a time, every step skippable, never in the way for long. save.intro is the step:
     0 an islander says hello at the Old Plaza · 1 walk to the pond · 2 catch a first fish · 3 say hello round the island · 9 done.
     The island is big, so the three visits are proper walks (12 to 20 seconds each). They are made a pleasure, and impossible
     to get lost on: a ribbon of sparkles runs ahead of you along the island's own paths (over the bridges, round the water),
     a small arrow bobs at the far end of it, the big arrow waits over the place itself, and whoever you have just met says
     which way the next place lies. One place is suggested at a time (the nearest), but any of them counts whenever you get there.
     save.introV remembers which of the three places have been seen (bits: 1 shop, 2 museum, 4 cabin).
     Old saves have seenIntro without intro and never see any of this. A line at the top says what to try next,
     a bouncing arrow (and a star on the map) shows where, and it ends with a small housewarming gift. */
  const GIFT = (window.NN_ECON && NN_ECON.GIFTS && NN_ECON.GIFTS.welcome) || { shells: 150, bait: 5 }, arrows = [];
  let wOn = false, wTxt = '', wT = 0, wLeak = false;
  function arrowAt(i) {
    if (arrows[i]) return arrows[i];
    const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d');
    g.lineJoin = 'round'; g.lineWidth = 9; g.strokeStyle = '#4a3526'; g.fillStyle = '#ffd84a';
    g.beginPath(); g.moveTo(34, 8); g.lineTo(62, 8); g.lineTo(62, 44); g.lineTo(84, 44); g.lineTo(48, 88); g.lineTo(12, 44); g.lineTo(34, 44); g.closePath(); g.stroke(); g.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); s.renderOrder = 19; s.scale.setScalar(1.25); X.island.add(s); return arrows[i] = s;
  }
  /* ---- the way there ---- */
  const TRAIL_N = 10, TRAIL_GAP = 1.8, TRAIL_FROM = 1.5;     // how many sparkles, how far apart, how far ahead of your feet the first one is
  const SPARK = 1.3;                                        // how big a sparkle is, in world units (the camera is high up)
  const ROUTE_EVERY = 1.2;                                  // seconds between looking the route up again
  const NODE_STEP = 3, NODE_JOIN = 2.3, ENTER_R = 30;       // the paths are sampled this often; two paths this close are joined; how far from a path you may be and still be led onto it
  let net = null, route = null, routeT = 0, routeK = -1, goal = 0, trail = [], trailM = null, said = -1, pendSay = -1;
  const DISTRICT = { 1: 'in Harbour Village', 2: 'in Lantern Court', 4: 'on Nook Lane' }, PLACE = { 1: '🐚 Barnaby\u2019s shop', 2: '🏛️ the museum', 4: '🏠 your cabin' };
  const compass = (dx, dz) => ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'][((Math.round(Math.atan2(dz, dx) / (Math.PI / 4)) % 8) + 8) % 8];
  /* the island's paths as a web of points, made once when the walk begins and dropped when the welcome ends */
  function roadNet() {
    if (net) return net; const N = [], link = (a, b) => { const d = Math.hypot(N[a].x - N[b].x, N[a].z - N[b].z); N[a].e.push([b, d]); N[b].e.push([a, d]); };
    (X.Wd.PATHS || []).forEach((p, pi) => { let prev = -1;
      for (let i = 0; i < p.length - 1; i++) { const a = p[i], b = p[i + 1], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / NODE_STEP));
        for (let k = i ? 1 : 0; k <= n; k++) { const t = k / n; N.push({ x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, p: pi, e: [] }); if (prev >= 0) link(prev, N.length - 1); prev = N.length - 1; } } });
    for (let i = 0; i < N.length; i++) for (let j = i + 1; j < N.length; j++) if (N[i].p !== N[j].p && Math.abs(N[i].x - N[j].x) < NODE_JOIN && Math.hypot(N[i].x - N[j].x, N[i].z - N[j].z) < NODE_JOIN) link(i, j);
    return net = N;
  }
  /* can you walk straight from a to b: no water, no walls, no trees in the way? (the last `slack` units are not looked at: a door stands against its own house) */
  function dryLine(ax, az, bx, bz, slack) { const Wd = X.Wd, d = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(d / 1.2)), stop = d - (slack || 0);
    for (let i = 1; i < n; i++) { if (d * i / n > stop) break; const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n; if ((Wd.waterAt(x, z) && !Wd.deckAt(x, z)) || Wd.blocked(x, z, Wd.walkH(x, z))) return false; } return true; }
  /* the walk from where you stand to (tx, tz): onto the nearest sensible path, along the paths, and off at the door */
  function findRoute(tx, tz) {
    const N = roadNet(), px = G.px, pz = G.pz, direct = Math.hypot(tx - px, tz - pz), straight = [[px, pz], [tx, tz]];
    if (!N.length || (direct < 14 && dryLine(px, pz, tx, tz, 3.5))) return straight;
    const D = new Float32Array(N.length).fill(1e9), prev = new Int32Array(N.length).fill(-1), done = new Uint8Array(N.length); let any = false, nearI = -1, nearD = 1e9;
    for (let i = 0; i < N.length; i++) { const d = Math.hypot(N[i].x - px, N[i].z - pz); if (d < nearD) { nearD = d; nearI = i; } if (d < ENTER_R && dryLine(px, pz, N[i].x, N[i].z)) { D[i] = d * 1.15; any = true; } }
    if (!any) D[nearI] = nearD;
    let end = -1, endC = 1e9;
    for (;;) { let u = -1, bd = 1e9; for (let i = 0; i < N.length; i++) if (!done[i] && D[i] < bd) { bd = D[i]; u = i; } if (u < 0) break; done[u] = 1;
      const off = Math.hypot(N[u].x - tx, N[u].z - tz); if (off < 14 && bd + off * 1.15 < endC && dryLine(N[u].x, N[u].z, tx, tz, 3.5)) { endC = bd + off * 1.15; end = u; }
      if (bd > endC) break;
      for (const [v, w] of N[u].e) if (bd + w < D[v]) { D[v] = bd + w; prev[v] = u; } }
    if (end < 0 || (endC > direct * 3 + 40 && dryLine(px, pz, tx, tz, 3.5))) return straight;
    const out = [[tx, tz]]; for (let u = end; u >= 0; u = prev[u]) out.push([N[u].x, N[u].z]); out.push([px, pz]); return out.reverse();
  }
  function sparkleTex() {
    const c = document.createElement('canvas'); c.width = c.height = 48; const g = c.getContext('2d'), gr = g.createRadialGradient(24, 24, 0, 24, 24, 22);
    gr.addColorStop(0, 'rgba(255,250,214,1)'); gr.addColorStop(.3, 'rgba(255,221,96,.9)'); gr.addColorStop(1, 'rgba(255,200,60,0)'); g.fillStyle = gr; g.fillRect(0, 0, 48, 48);
    g.fillStyle = '#fffdf0'; g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = i % 2 ? 3.5 : 15; g.lineTo(24 + Math.cos(a) * r, 24 + Math.sin(a) * r); } g.closePath(); g.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  function trailShow(pts, lead) {   // pts: the way as [[x, z], ...] starting at your feet; lead: put the small arrow at the far end
    const Wd = X.Wd;
    if (!trailM) { trailM = new THREE.SpriteMaterial({ map: sparkleTex(), depthTest: false, transparent: true, opacity: .92 }); for (let i = 0; i < TRAIL_N; i++) { const sp = new THREE.Sprite(trailM); sp.renderOrder = 18; sp.visible = false; X.island.add(sp); trail.push(sp); } }
    const flow = (wT * 1.5) % TRAIL_GAP; let seg = 0, acc = 0, last = null;
    for (let i = 0; i < TRAIL_N; i++) { const want = TRAIL_FROM + i * TRAIL_GAP + flow, sp = trail[i]; let ok = false;
      while (seg < pts.length - 1) { const a = pts[seg], b = pts[seg + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (acc + L >= want) { const t = (want - acc) / (L || 1), x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
          const edge = Math.min(1, (i + flow / TRAIL_GAP) / 1.5, (TRAIL_N - i - flow / TRAIL_GAP) / 2.5), tw = .8 + .2 * Math.sin(wT * 5 + i * 1.7);
          sp.position.set(x, Wd.walkH(x, z) + .45, z); sp.scale.setScalar(Math.max(.01, SPARK * edge * tw)); ok = true; last = sp.position; break; }
        acc += L; seg++; }
      sp.visible = ok; }
    const ar = arrowAt(3); ar.visible = !!(lead && last && trail[TRAIL_N - 1].visible); if (ar.visible) { ar.scale.setScalar(.8); ar.position.set(last.x, last.y + 2.1 + Math.sin(wT * 4) * .22, last.z); }
  }
  function trailHide() { for (const sp of trail) sp.visible = false; if (arrows[3]) arrows[3].visible = false; }
  function trailFree() { for (const sp of trail) X.island.remove(sp); trail.length = 0; if (trailM) { trailM.map.dispose(); trailM.dispose(); trailM = null; }
    for (let i = 0; i < arrows.length; i++) if (arrows[i]) { X.island.remove(arrows[i]); arrows[i].material.map.dispose(); arrows[i].material.dispose(); arrows[i] = null; } arrows.length = 0; net = null; route = null; }
  /* which place to lead to: the nearest one not yet seen, kept until you get there (or until you have plainly set off for another) */
  function pickGoal(ts) {
    let cur = ts.find(t => t.k === goal), best = null, bd = 1e9; for (const t of ts) { const d = Math.hypot(t.x - G.px, t.z - G.pz); if (d < bd) { bd = d; best = t; } }
    if (!cur || (best !== cur && bd < Math.hypot(cur.x - G.px, cur.z - G.pz) * .55)) { cur = best; goal = best ? best.k : 0; route = null; }
    return cur;
  }
  /* a kind "this way" from whoever you are with */
  function thisWay(from, t) {
    const way = `${PLACE[t.k].replace(/^(\S+) (.)/, (m, e, ch) => e + ' ' + ch.toUpperCase())} is ${compass(t.x - G.px, t.z - G.pz)} of here, ${DISTRICT[t.k]}.`;
    const msg = from === 0 ? `🐸 Pip: \u201CRibbit! Lovely catch! Now go and say hello around the island. ${way} Just follow the sparkles!\u201D`
      : from === 1 ? `🐚 Barnaby: \u201CAhoy, and welcome! ${way} The sparkles know the way. Enjoy the walk!\u201D`
      : from === 2 ? `🏛️ Odalie: \u201CWelcome, welcome! ${way} Follow the sparkles, and do look about you as you go.\u201D`
      : from === 4 ? `🏠 Home sweet home! ${way} Follow the sparkles when you are ready.`
      : `✨ ${way} Follow the sparkles when you are ready.`;
    X.toast(msg, 6500);
  }
  function wTargets() {
    const save = X.save, Wd = X.Wd, S = Wd.SPOTS, s = save.intro, v = save.introV || 0, out = [];
    if (s === 1 || (s === 2 && !G.fish)) { const P = Wd.POND, dx = G.px - P.x, dz = G.pz - P.z, dl = Math.hypot(dx, dz) || 1, k = Math.min(dl, P.r - 2.2) / dl;   // over the near side of the pond, so it is on screen upright too
      out.push({ x: P.x + dx * k, z: P.z + dz * k, y: P.y + 2.4, i: '⭐', n: 'Your first fish' }); }
    if (s === 3) { const b = X.npcs.find(n => n.name === 'Barnaby'), bp = b ? b.post || b.g.position : S.shop;
      if (!(v & 1)) out.push({ x: bp.x, z: bp.z, y: Wd.walkH(bp.x, bp.z) + 4, k: 1, r: 4.5 });
      if (!(v & 2)) out.push({ x: S.museum.door.x, z: S.museum.door.z, y: Wd.walkH(S.museum.door.x, S.museum.door.z + 1) + 4.6, k: 2, r: 5.5 });
      if (!(v & 4)) out.push({ x: S.nook.door.x, z: S.nook.door.z, y: Wd.walkH(S.nook.door.x, S.nook.door.z + 1) + 4.2, k: 4, r: 4 }); }
    return out;
  }
  function wLine() {
    const save = X.save, s = save.intro, T = X.TOUCH, F = G.fish, v = save.introV || 0;
    if (s === 1) return T ? 'Walk to the pond, just over there. Drag on the left of the screen.' : 'Walk to the pond, just over there. Use W A S D or the arrow keys.';
    if (s === 2) { if (!F) return T ? 'See the fish shadows? Tap the water near one to cast.' : 'See the fish shadows? Face the pond and tap Space to cast.';
      if (F.state === 'reel') return T ? 'Hold the button to reel. Let go when the bar turns red.' : 'Hold Space to reel. Let go when the bar turns red.';
      if (F.state === 'bite') return T ? 'A big tug! Tap Hook!' : 'A big tug! Press Space!';
      if (F.state === 'nibble' || F.state === 'approach') return 'A fish is coming. Wait for the big tug…';
      return F.near === 0 && F.wait > 3 ? 'No fish near your bobber. Reel in and cast closer to a shadow.' : 'Lovely cast. Now wait for a fish to notice…'; }
    if (s === 3) { const d = bit => v & bit ? `<s>${PLACE[bit]} ✓</s>` : bit === goal ? `<b>✨ ${PLACE[bit]}</b>` : PLACE[bit]; return `Say hello around the island: ${d(1)} · ${d(2)} · ${d(4)}`; }
    return '';
  }
  function wFinish(skipped) {
    const save = X.save; if (save.intro == null || save.intro >= 9) return; save.intro = 9; X.wallet.earn(GIFT.shells, 'gift'); save.bait += GIFT.bait; X.writeSave(); X.AU.sfx('rare'); X.emit('welcome', 'done');
    letGo(); trailFree(); goal = 0; pendSay = -1;
    const gift = `🐚 ${GIFT.shells} and ${GIFT.bait} bait`;
    if (skipped) X.toast(`🎁 A welcome gift from the islanders: ${gift}. Have fun!`, 4200);
    else X.say('A note from the islanders', `Welcome home! You have met everyone now.\nHere is a little housewarming gift from all of us: ${gift}.\nYour cabin is yours to decorate, and the museum is waiting for its first fish.`, [{ t: 'Thank you!', p: true }]);
  }
  function wStep(n) { X.save.intro = n; X.writeSave(); }
  function wUpdate(dt) {
    const save = X.save; if (save.intro === 0 && G.started && !$('dialog').classList.contains('on')) wStep(1);   // closed Barnaby's hello some other way: carry on
    const s = save.intro, live = s != null && s >= 1 && s < 9 && G.started; G.guide = live && s <= 2;
    /* welcome-safe check: nothing from the economy stage (the pinned line, the notebook tab) may show until the welcome has ended. They all ask X.welcomed(); this notes it once, quietly, if one ever does not. */
    if (live && !wLeak && X.welcomed && (X.welcomed() || (X.pin && X.pin.shown && X.pin.shown()))) { wLeak = true; console.warn('Nibble Nook: something showed before the welcome ended'); }
    const ts = live && G.area === 'island' ? wTargets() : []; wT += dt;
    for (let i = 0; i < 3; i++) { const t = ts[i]; if (!t) { if (arrows[i]) arrows[i].visible = false; continue; } const a = arrowAt(i); a.visible = true; a.position.set(t.x, t.y + Math.sin(wT * 4 + i) * .28, t.z); }
    /* the ribbon of sparkles: straight to the pond for the first cast, then along the paths to the next place to visit */
    if (!ts.length || (s === 2 && G.fish)) trailHide();
    else if (s < 3) trailShow([[G.px, G.pz], [ts[0].x, ts[0].z]], false);
    else { const t = pickGoal(ts); if (!t) trailHide(); else {
        if (!route || routeK !== t.k || (routeT -= dt) < 0) { route = findRoute(t.x, t.z); routeK = t.k; routeT = ROUTE_EVERY; }
        route[0][0] = G.px; route[0][1] = G.pz;
        while (route.length > 2 && (Math.hypot(route[1][0] - G.px, route[1][1] - G.pz) < 2.5 || Math.hypot(route[2][0] - G.px, route[2][1] - G.pz) < Math.hypot(route[2][0] - route[1][0], route[2][1] - route[1][1]))) route.splice(1, 1);
        trailShow(route, Math.hypot(t.x - G.px, t.z - G.pz) > TRAIL_FROM + TRAIL_N * TRAIL_GAP + 4);
        if (said !== t.k && !X.uiOpen() && !G.showing && !G.fish) { thisWay(pendSay, t); said = t.k; pendSay = -1; } } }
    if (live && !X.uiOpen()) {
      if (s === 1 && G.area === 'island') { const tg = X.castTarget(); if (Math.hypot(G.px - X.Wd.POND.x, G.pz - X.Wd.POND.z) < X.Wd.POND.r + 3 && tg && tg.w.type === 'pond') wStep(2); else if (G.fish) wStep(2); }
      if (s === 3) { let v = save.introV || 0; if (G.area === 'museum') v |= 2; if (G.area === 'nook:' + G.me.id) v |= 4; for (const t of ts) if (Math.hypot(G.px - t.x, G.pz - t.z) < t.r) v |= t.k;
        if (v !== (save.introV || 0)) { const got = v & ~(save.introV || 0); pendSay = got & 1 ? 1 : got & 2 ? 2 : 4; save.introV = v; X.writeSave(); X.AU.sfx('chime'); } if (v === 7) wFinish(false); }
    }
    const tst = $('toast'), under = !!(tst && tst.classList.contains('on')) && !document.body.classList.contains('port');   /* sideways and on laptops a message sits where the guide line is: let it speak, then come back */
    const show = live && !X.uiOpen() && !G.interior && !under, el = $('guide'); if (!el) return;
    if (show !== wOn) { wOn = show; el.classList.toggle('on', show); }
    if (show) { const tx = wLine(); if (tx !== wTxt) { wTxt = tx; $('gTxt').innerHTML = tx; } }
  }
  /* Who says hello. New players arrive at the Old Plaza beside the pond, a good walk from Barnaby's counter in Harbour Village,
     so the hello comes from whoever is close: the greeter game.js passes if they are near, otherwise Pip, who lives by the pond
     and hops over to meet you. He then walks to the pond ahead of you (chatter.js keeps its hands off him while n.greet is set). */
  const GREET_R = 14; let host = null;
  function letGo() { if (host) { host.greet = false; host.walkOff = true; host = null; } }
  function meetAt(n) {
    const Wd = X.Wd, P = Wd.POND, dx = P.x - G.px, dz = P.z - G.pz, dl = Math.hypot(dx, dz) || 1, ok = (x, z) => !Wd.waterAt(x, z) && !Wd.blocked(x, z, Wd.walkH(x, z)) && !Wd.deckAt(x, z);
    for (const [f, sd] of [[2.6, .9], [2.6, -.9], [2.2, 0], [1.8, 1.6], [1.8, -1.6], [-2.4, 0]]) { const x = G.px + dx / dl * f - dz / dl * sd, z = G.pz + dz / dl * f + dx / dl * sd; if (!ok(x, z)) continue;
      n.g.position.set(x, Wd.walkH(x, z), z); n.tx = x; n.tz = z; n.wait = 99; n.g.rotation.y = Math.atan2(G.px - x, G.pz - z); return true; }
    return false;
  }
  function welcome(greeter) {
    const save = X.save; if (save.intro == null || save.intro >= 9) return;
    if (save.intro > 0) return;   // coming back part-way: the guide line just carries on
    const name = G.me.name && G.me.name !== 'You' ? ', ' + G.me.name : '', skip = { t: 'Skip the welcome', go: () => { letGo(); wFinish(true); } };
    const S = X.Wd.SPOTS, close = n => n && n.scene === X.island && Math.hypot(n.g.position.x - G.px, n.g.position.z - G.pz) < GREET_R;
    const cabinWay = compass(S.nook.x - G.px, S.nook.z - G.pz), pip = X.npcs.find(n => n.v && n.v.id === 'pip' && n.scene === X.island);
    if (!close(greeter) && pip && meetAt(pip)) {
      host = pip; pip.greet = true;
      X.say('Pip', `Ribbit! You\u2019re here! Welcome to the island${name}! I\u2019m Pip. This is the Old Plaza, the middle of everything.\nThe whole island is yours to share with your family, and there\u2019s a cabin away to the ${cabinWay}, on Nook Lane, that\u2019s ALL yours.`, [skip, { t: 'Next', p: true, keep: true, go: () =>
        X.say('Pip', 'Want to catch your very first fish? My pond is right here. This way!\nFollow the sparkles and the bouncing arrow. I\u2019ll hop ahead and save you the good side.', [skip, { t: 'Let\u2019s fish!', p: true, go: () => { letGo(); wStep(1); } }], pip) }], pip);
      return;
    }
    const who = close(greeter) ? greeter : undefined;
    X.say('Barnaby', `Welcome to the island${name}! I\u2019m Barnaby. I keep the shop down in Harbour Village.\nThis island is yours to share with your family, and the cabin away to the ${cabinWay}, on Nook Lane, is your very own.`, [skip, { t: 'Next', p: true, keep: true, go: () =>
      X.say('Barnaby', 'Fancy catching your first fish? The pond is close by, here in the Old Plaza.\nFollow the sparkles and the bouncing arrow. I\u2019ll be at my shop when you want me.', [skip, { t: 'Let\u2019s fish!', p: true, go: () => wStep(1) }], who) }], who);
  }

  /* ---------- welcome back: Mayor Quill and his list ----------
     For islanders who were here before the island grew (the bigger island, the shops, the bank, projects, notebook, visitors).
     Who: save.reset.at > 0, the mark bank.js leaves on a save from before the new economy (a brand-new islander has at: 0 and
     gets the ordinary welcome above, never this). When: once Penny's apology has been read (save.reset.told) and closed, on the
     open island with nothing else up. Quill says the island has grown and offers "Show me round" / "I'll find my own way".
     The round is a list, not a lesson: seven places, each ticking itself off when you get there (any order, any day), and three
     small notes. Tapping a place pins it on the large map and lays the welcome's own sparkle trail to it. When all seven are
     ticked Quill says thank you with a little bait.
     save.back = { v: 1, s, seen }: s 1 = the list is open, 2 = declined or put away, 3 = finished and thanked; seen = bits of BACK.
     NNTour.merge joins two devices (furthest s, seen OR-ed). Until game.js calls it, s is also mirrored in save.story.quillBack,
     which the old merge already joins by "largest wins", so the greeting and the gift cannot repeat on a second device.
     Nothing is made until the list is open, the only per-frame work is the trail while one is laid, and it is all freed at the end. */
  const BACK_BAIT = 5, BACK_CALM = 1.4, BACK_ALL = 127;
  const BACK = [
    { k: 1, i: '🏦', n: 'The Shell Bank', d: 'Harbour Village', t: 'Penny keeps your savings here, and the book for growing your home.', at: ['bank'], r: 4.5 },
    { k: 2, i: '🧵', n: 'Three new shops', d: 'Harbour Village and Makers\u2019 Row', t: 'Rods and lures at the Tackle Shop, clothes at the Tailor, furniture at the Workshop. Barnaby keeps the general store and still buys your catch.', at: ['tackle', 'tailor', 'workshop'], names: ['The Tackle Shop', 'The Tailor', 'The Furniture Workshop'], r: 4, area: /^shop:/ },
    { k: 4, i: '🏛️', n: 'The Town Hall', d: 'Old Plaza', t: 'Family projects: things the whole family builds together, one at a time.', at: ['hall', 'projectBoard'], r: 3.6 },
    { k: 8, i: '💬', n: 'The Info Booth', d: 'Harbour Village', t: 'Dot answers questions. Her wiki is in your notebook too.', at: ['booth'], r: 4.5 },
    { k: 16, i: '⛴️', n: 'The Ferry Dock', d: 'south of the harbour', t: 'Visitors come and go by ferry. The chalk board says who is staying.', at: ['ferry', '@ferry'], r: 7 },
    { k: 32, i: '🐟', n: 'Lantern Court', d: 'over the west bridge', t: 'The museum and the family aquarium, both much grown, with rooms to walk through.', at: ['museum', 'aqua', 'court'], names: ['The museum', 'The family aquarium', 'Lantern Court'], r: 6, area: /^(museum|aqua)/ },
    { k: 64, i: '🏠', n: 'Your home', d: 'Nook Lane', t: 'Your cabin stands here now, with everything in it.', at: ['nook'], r: 4.2, mine: 1 }];
  let bT = 0, bCalmT = 0, bAsked = false, bGoal = null, bChip = null, bChipTxt = '', bChipOn = false, bRouteT = 0, bSync = false;
  const bSt = () => { const b = X.save && X.save.back; return b && typeof b === 'object' ? b : null; };
  const bReturning = () => { const r = X.save && X.save.reset; return !!(r && typeof r === 'object' && r.at > 0); };
  const bQuiet = () => document.body.classList.contains('quiet');
  const bCount = st => { let n = 0; for (const p of BACK) if (st.seen & p.k) n++; return n; };
  function bSet(s) { const save = X.save, st = save.back = bSt() || { v: 1, s: 0, seen: 0 }; st.s = Math.max(st.s | 0, s); save.story = save.story || {}; save.story.quillBack = st.s; X.writeSave(true); return st; }
  /* where a place on the list is: its greeter if it has one, else its door, else the spot itself */
  function bPoint(key) {
    const S = X.Wd.SPOTS, Bd = window.NNBuildings; if (key[0] === '@') { const raw = S[key.slice(1)]; return raw ? { x: raw.x, z: raw.z } : null; }   // '@name' = the spot itself (the dock, not its greeter)
    const sp = S[key]; if (!sp) return null;
    if (Bd && Bd.doors && Bd.doors[key]) return { x: Bd.doors[key].x, z: Bd.doors[key].z + .8 };
    const g = key !== 'museum' && key !== 'aqua' && key !== 'nook' && Bd && Bd.greeters ? Bd.greeters.find(n => n.key === key && n.scene === X.island) : null;
    if (g) return { x: g.x, z: g.z }; return sp.door ? { x: sp.door.x, z: sp.door.z } : { x: sp.x, z: sp.z };
  }
  function bPoints(p) { const out = []; p.at.forEach((key, i) => { const q = bPoint(key); if (q) { q.n = (p.names && p.names[i]) || p.n; q.r = key === 'court' ? (X.Wd.SPOTS.court.r || 8) : p.r; out.push(q); } }); return out; }
  /* Quill himself, when he is close enough for the talking close-up to hold you both (an upright phone sees a narrow slice); further off you simply turn his way */
  const bQuill = () => { const Bd = window.NNBuildings, q = Bd && Bd.greeters ? Bd.greeters.find(n => n.key === 'hall') : null; if (!q || !q.g || q.scene !== X.island || G.scene !== X.island) return undefined;
    const d = Math.hypot(q.x - G.px, q.z - G.pz); if (d < (document.body.classList.contains('port') ? 5 : 12)) return q; if (d < 30 && !G.fish) G.ry = Math.atan2(q.x - G.px, q.z - G.pz); return undefined; };
  /* free to be spoken to: on the open island, nothing else on screen, not fishing or aiming, the first welcome long over */
  function bCalm() { const B = document.body.classList; return G.started && G.area === 'island' && !G.interior && !G.fish && !G.aim && !G.guide && !G.view && !X.uiOpen() && X.welcomed() && !B.contains('mapbig') && !B.contains('atsea') && !B.contains('bite'); }

  function bGreet() {
    bAsked = true; const name = G.me.name && G.me.name !== 'You' ? ', ' + G.me.name : '', q = bQuill(); X.AU.sfx('chime');
    X.say('Mayor Quill', `Ah${name}. Welcome back. You are on my list of islanders I hoped to see again, which is a short list and a fond one.\nThe island has grown while you were away. It is about three times as far across, and nearly everything has moved. I have checked twice.`, [{ t: 'Next', p: true, keep: true, go: () =>
      X.say('Mayor Quill', 'I keep a list of what is new: seven places and three small notes. It is shorter than it sounds.\nWould you like it? There is no order to it and no hurry. Or wander, and find it all for yourself. Some islanders prefer that. I have a list of them, too.', [
        { t: 'I\u2019ll find my own way', go: () => { bSet(2); bEnd(); X.say('Mayor Quill', 'Quite right. An island is best learned on foot.\nIf you ever want a hand, Dot at the Info Booth in Harbour Village answers questions, and there is a wiki in your notebook. It is good to have you home.', [{ t: 'Thank you', p: true }], bQuill()); } },
        { t: 'Show me round', p: true, go: () => { bSet(1); X.say('Mayor Quill', 'Splendid. Tap a place on the list and I will mark your map and lay a trail of sparkles to it. Each one ticks itself off when you get there, today or any other day.\nThe list keeps in your notebook, under Quill\u2019s list.', [{ t: 'See the list', p: true, go: bOpen }], bQuill()); } }], bQuill()) }], q);
  }
  function bListHTML() {
    const st = bSt() || { seen: 0 }, T = X.TOUCH, n = bCount(st);
    const rows = BACK.map(p => { const done = !!(st.seen & p.k), on = bGoal && bGoal.k === p.k;
      return `<button type="button" class="wbRow${done ? ' done' : ''}${on ? ' on' : ''}" data-wb="${p.k}"><i>${p.i}</i><span><b>${p.n}</b><em>${p.d}</em><small>${p.t}</small></span><u>${done ? '✓' : on ? '✨' : '›'}</u></button>`; }).join('');
    return `<div class="wb"><p class="wbTop">${n >= BACK.length ? 'Every place is ticked.' : `Tap a place to mark it on your map and lay a trail of sparkles to it. Any order, no hurry. <b>${n} of ${BACK.length}</b> ticked.`}</p>${rows}
      <h4>Three small notes</h4>
      <p class="wbTip"><i>🏃</i><span>${T ? 'A Run button sits above Cast: tap it on and off.' : 'Hold V to run.'} Running scares fish and bugs, so slow to a walk near the water.</span></p>
      <p class="wbTip"><i>🎣</i><span>Hooking is as it was. The fight is new: when the meter pulses amber the fish is about to run, so let go, then reel again.</span></p>
      <p class="wbTip"><i>📌</i><span>Pin one goal in your notebook and it stays as a quiet line under the map.</span></p>
      ${bGoal ? '<button type="button" class="btn wbBtn" data-wb="stop">Take the trail away</button>' : ''}<button type="button" class="btn wbBtn" data-wb="away">Put the list away for good</button></div>`;
  }
  function bListClick(e, rerender) {
    const b = e.target.closest('[data-wb]'); if (!b) return; const v = b.dataset.wb, st = bSt(); X.AU.sfx('ui');
    if (v === 'stop') { bClear(); rerender(); return; }
    if (v === 'away') { X.closeAll(); X.say('Mayor Quill\u2019s list', 'Put the list away for good? Nothing is lost by it. The places will still be there, and Dot at the Info Booth can always point the way.', [{ t: 'Keep it', go: bOpen }, { t: 'Put it away', p: true, go: () => { bSet(2); bEnd(); X.toast('🦉 The list is put away. Enjoy the island.', 3600); } }]); return; }
    const p = BACK.find(p => p.k === +v); if (!p || !st) return;
    const pts = bPoints(p); if (!pts.length) return; let t = pts[0], bd = 1e9; if (p.k === 2) for (const q of pts) { const d = Math.hypot(q.x - G.px, q.z - G.pz); if (d < bd) { bd = d; t = q; } }
    if (!(st.seen & p.k)) { bGoal = { k: p.k, x: t.x, z: t.z, n: t.n }; route = null; bRouteT = 0; }
    X.closeAll(); let shown = false; try { shown = !!(window.NNMap && NNMap.show && NNMap.show(t.x, t.z, t.n)); } catch (err) { console.error(err); }
    if (!shown && !(st.seen & p.k)) X.toast(G.area === 'island' ? `✨ A trail of sparkles leads to ${bLow(t.n)}.` : `✨ The trail to ${bLow(t.n)} starts when you step outside.`, 4200);
  }
  const bLow = n => n.replace(/^The /, 'the ').replace(/^Your /, 'your ').replace(/^Three /, 'three ');
  function bOpen() { const st = bSt(); if (!st || st.s !== 1) return; X.closeAll(); X.openPanel('Mayor Quill\u2019s list', null, 'quill', bListHTML, bListClick); }
  function bClear() { if (!bGoal) return; bGoal = null; if (X.save.intro == null || X.save.intro >= 9) trailFree(); }
  function bChipSet(on, txt) {
    if (on && !bChip) { bChip = document.createElement('button'); bChip.id = 'wbChip'; bChip.type = 'button'; bChip.setAttribute('aria-label', 'Mayor Quill\u2019s list'); bChip.onclick = () => { X.AU.sfx('ui'); bOpen(); }; document.body.appendChild(bChip); bChipOn = false; bChipTxt = ''; }
    if (!bChip) return; if (on !== bChipOn) { bChipOn = on; bChip.classList.toggle('on', on); } if (on && txt !== bChipTxt) { bChipTxt = txt; bChip.innerHTML = txt; }
  }
  /* everything this drew goes: the trail and arrows, the chip */
  function bEnd() { bClear(); if (bChip) { bChip.remove(); bChip = null; bChipOn = false; } }
  function bTick(p, st) {
    st.seen |= p.k; X.writeSave(); if (bGoal && bGoal.k === p.k) bClear(); const n = bCount(st);
    if (!bQuiet()) { X.AU.sfx('chime'); if (n < BACK.length) X.toast(`✓ ${p.n}. ${n} of ${BACK.length} on Quill\u2019s list.`, 3200); }
    if (X.rerender && X.cur && (X.cur.tab === 'quill') && document.getElementById('panel').classList.contains('on')) X.rerender();
  }
  function bCheck(st) {
    if (G.fish || G.view) return; const isle = G.area === 'island' && !G.interior, area = String(G.area || '');
    for (const p of BACK) { if (st.seen & p.k) continue; let hit = false;
      if (!isle) hit = !!(p.area && p.area.test(area)) || !!(p.mine && area === 'nook:' + G.me.id);
      else for (const q of bPoints(p)) if (Math.abs(q.x - G.px) < q.r && Math.hypot(q.x - G.px, q.z - G.pz) < q.r) { hit = true; break; }
      if (hit) bTick(p, st); }
  }
  function bThanks() {
    const st = bSet(3); X.save.bait = (X.save.bait || 0) + BACK_BAIT; X.writeSave(true); bEnd(); X.AU.sfx('rare'); X.emit('welcomeback', 'done');
    X.say('Mayor Quill', `That is every place on my list, ticked. I shall have to start a new one.\nThank you for walking the island again. Here is a little bait for your next cast, with the Town Hall\u2019s compliments: ${BACK_BAIT} bait.\nIt is good to have you home.`, [{ t: 'Thank you', p: true }], bQuill());
    return st;
  }
  function bUpdate(dt) {
    if (!G.started || !X.save) return; const save = X.save;
    if (!bSync) { bSync = true; const m = (save.story && save.story.quillBack) | 0, st = bSt(); if (m > (st ? st.s | 0 : 0)) { save.back = { v: 1, s: m, seen: st ? st.seen | 0 : 0 }; } }   // another device got further (see the note at the top)
    const st = bSt(), s = st ? st.s | 0 : 0;
    if (s >= 2) { if (bChip || bGoal) bEnd(); return; }
    if (!bReturning() || (save.intro != null && save.intro < 9)) return;
    if (!s) { if (bAsked || !save.reset.told || !bCalm()) { bCalmT = 0; return; } if ((bCalmT += dt) > BACK_CALM) bGreet(); return; }
    /* the list is open */
    if ((bT -= dt) <= 0) { bT = .4; bCheck(st);
      if ((st.seen & BACK_ALL) === BACK_ALL) { bChipSet(false); if (bCalm() && !bQuiet()) { if ((bCalmT += .4) > BACK_CALM) bThanks(); } else bCalmT = 0; return; }
      const F = G.fish, tst = $('toast'), under = !!(tst && tst.classList.contains('on')) && !document.body.classList.contains('port');
      const on = G.area === 'island' && !G.interior && !X.uiOpen() && !G.aim && !(F && (F.state === 'reel' || F.state === 'bite')) && !under;
      bChipSet(on, on ? `${bGoal ? `<span>✨ ${bGoal.n}</span>` : '<span>🦉 Quill\u2019s list</span>'}<small>${bCount(st)} of ${BACK.length}</small>` : ''); }
    /* the trail to the place you tapped */
    if (!bGoal) return;
    if (G.area !== 'island' || G.interior || G.fish || G.view) { trailHide(); if (arrows[0]) arrows[0].visible = false; return; }
    if (!route || (bRouteT -= dt) < 0) { route = findRoute(bGoal.x, bGoal.z); bRouteT = ROUTE_EVERY; }
    route[0][0] = G.px; route[0][1] = G.pz;
    while (route.length > 2 && (Math.hypot(route[1][0] - G.px, route[1][1] - G.pz) < 2.5 || Math.hypot(route[2][0] - G.px, route[2][1] - G.pz) < Math.hypot(route[2][0] - route[1][0], route[2][1] - route[1][1]))) route.splice(1, 1);
    const far = Math.hypot(bGoal.x - G.px, bGoal.z - G.pz); trailShow(route, far > TRAIL_FROM + TRAIL_N * TRAIL_GAP + 4);
    const a = arrowAt(0); a.visible = true; a.position.set(bGoal.x, X.Wd.walkH(bGoal.x, bGoal.z) + 4.2 + Math.sin(wT * 4) * .28, bGoal.z);
  }
  function bMerge(out, a, b) {
    const A = a && a.back && typeof a.back === 'object' ? a.back : null, Bk = b && b.back && typeof b.back === 'object' ? b.back : null; if (!out || (!A && !Bk)) return;
    out.back = { v: 1, s: Math.max(A ? A.s | 0 : 0, Bk ? Bk.s | 0 : 0), seen: ((A ? A.seen | 0 : 0) | (Bk ? Bk.seen | 0 : 0)) & BACK_ALL };
  }

  window.NNTour = {
    open, close, museum, welcome, isOpen: () => !!(G && G.view),
    /* true while the welcome is still running (other modules stay quiet until it is false; the same answer as X.welcomed(), the other way up) */
    running: () => { const s = X && X.save && X.save.intro; return s != null && s < 9; },
    dbgWay: () => ({ route, goal, trail, net, findRoute }),
    /* welcome back (Mayor Quill's list): joining two devices, reopening the list, and a look inside for tests */
    merge: bMerge, backList: () => bOpen(), dbgBack: () => ({ st: bSt(), goal: bGoal, chip: !!bChip, chipOn: bChipOn, asked: bAsked, trail: trail.length, arrows: arrows.filter(Boolean).length, net: !!net, stops: BACK.map(p => ({ k: p.k, n: p.n, pts: bPoints(p) })) }),
    init(x) {
      X = x; G = X.G;
      el = document.createElement('div'); el.id = 'viewer';
      el.innerHTML = `<div class="vhead"><button class="round" id="vPrev" aria-label="Previous">◀</button><h3 id="vTitle"></h3><button class="round" id="vNext" aria-label="Next">▶</button><button class="round x" id="vX" aria-label="Close">✕</button></div>
        <div class="vstrip" id="vStrip"></div><div class="vinfo" id="vInfo"></div>`;
      document.body.appendChild(el);
      $('vPrev').onclick = () => go(idx - 1); $('vNext').onclick = () => go(idx + 1); $('vX').onclick = () => { X.AU.sfx('ui'); close(); };
      $('vStrip').onclick = e => { const b = e.target.closest('[data-v]'); if (b) pick(b.dataset.v); };
      addEventListener('keydown', e => { if (!G.view) return; if (e.code === 'ArrowRight' || e.code === 'KeyD') go(idx + 1); else if (e.code === 'ArrowLeft' || e.code === 'KeyA') go(idx - 1); });
      X.on('viewtap', (cx, cy) => { const s = stops[idx]; if (!s || !s.objs) return; const h = hit(cx, cy, s.objs()); if (h) { if (h.id !== sel) pick(h.id); } else if (sel) pick(sel); });
      // in the museum, tapping a tank or a cabinet opens it
      X.on('roomtap', (cx, cy) => { const r = G.interior; if (!r || !(r.stops || r.kind === 'museum')) return; const s = roomStops();
        const h = hit(cx, cy, s.map((st, i) => ({ id: i, o: st.tap || (st.tk ? st.tk.g : st.cab && st.cab.back) })).filter(x => x.o), true); if (h) open(s, h.id); });
      X.hooks.interact.push(() => { const r = G.interior; if (!r || G.view) return null;
        if (r.stops) { const s = roomStops(); for (let i = 0; i < s.length; i++) { const n = s[i].near; if (n && Math.hypot(G.px - n.x, G.pz - n.z) < (n.r || 2)) return { label: 'Look', go: () => open(roomStops(), i) }; } return null; }
        if (r.kind !== 'museum' || !r.tanks) return null;
        for (let i = 0; i < r.tanks.length; i++) { const c = r.colliders[i], dx = Math.max(c.x0 - G.px, 0, G.px - c.x1), dz = Math.max(c.z0 - G.pz, 0, G.pz - c.z1); if (Math.hypot(dx, dz) < 1.5) return { label: 'Look', go: () => museum(i) }; }
        return null; });
      X.hooks.update.push(dt => { if (G.view && G.view.spin) G.adjY += dt * G.view.spin; });
      X.hooks.update.push(wUpdate); X.on('caught', () => { const s = X.save.intro; if (s === 1 || s === 2) { wStep(3); pendSay = 0; } });
      X.hooks.marks.push((marks, big) => { const s = X.save.intro; if (s == null || s >= 9 || !G.started) return; for (const t of wTargets()) marks.push(t.k ? { x: t.x + (big ? 9 : 4.5), z: t.z - (big ? 7 : 3.5), i: '⭐', s: t.k === goal ? 1.05 : .8 } : { x: t.x, z: t.z, i: t.i, n: t.n, top: 1 }); });
      X.hooks.update.push(dt => { try { bUpdate(dt); } catch (e) { if (!bUpdate.bad) { bUpdate.bad = 1; console.error(e); } } });
      X.hooks.marks.push((marks, big) => { if (bGoal && G.started) marks.push({ x: bGoal.x + (big ? 9 : 4.5), z: bGoal.z - (big ? 7 : 3.5), i: '⭐', s: 1.05 }); });
      X.menuTabs.push({ k: 'quill', n: 'Quill\u2019s list', tab: 'notebook', chip: 'Quill\u2019s list', order: 95, when: () => { const st = bSt(); return !!(st && st.s === 1); }, render: bListHTML, click: bListClick });
      { const b = $('gSkip'); if (b) b.onclick = () => { X.AU.sfx('ui'); letGo(); wFinish(true); }; }
    }
  };
})();
