'use strict';
/* ============ Tank Assault: the game ============
   Menus, campaign map, garage, squads, battle controls (touch, trackpad, keyboard), saving and the hub hooks.
   The battle rules are in sim.js, the drawing in render.js and tanks*.js, the numbers in data.js. */
(function () {
  const D = TA.D, S = TA.Sim, R = TA.R, A = TA.A;
  const $ = id => document.getElementById(id);
  const cv = $('cv'), g = cv.getContext('2d');
  const LOCAL_KEY = 'tankassault-save';
  let W = 0, H = 0, DPR = 1, safeTop = 0, barSeen = 0;
  let save = fresh(), B = null, demo = null, screen = 'menu', paused = false, endAt = 0, acc = 0, lastBusy = false;
  const ui = { sel: 0, aim: null, drag: null, deploy: null, top: 50, shell: 'std', special: false, pick: null, pickX: null, userCam: false };
  let brief = { mid: 'm1', diff: 0 }, garSel = 'ft', garEra = 1, tut = { ang: 0, pow: 0 }, shot = null, autoAt = 0, autoHold = false, slow = 0, freeze = 0, streak = 0, boost = false, skipAt = 0;

  /* ---------- save ---------- */
  function fresh() { return { v: 2, earned: 0, tanks: {}, looks: {}, bought: {}, gift: {}, squad: [], calls: [], missions: {}, kills: 0, weekly: {}, set: { sfx: true, music: true, fast: false }, battle: null, battleAt: 0, tut: 0, vet: {} }; }
  /* Bring any older save up to today's shape. The first version had four garage slots that refitted by era. */
  function normalize(s) {
    s = s || {}; const old = !(s.v >= 2), o = Object.assign(fresh(), s); o.v = 2;
    o.set = Object.assign({ sfx: true, music: true, fast: false }, s.set || {});
    const tanks = {}; o.gift = Object.assign({}, s.gift || {}); o.bought = Object.assign({}, s.bought || {}); o.looks = Object.assign({}, s.looks || {});
    for (const k in (s.tanks || {})) {
      const r = s.tanks[k] || {};
      if (D.OLD[k]) { if (!old && !(r.a || r.b)) continue; const id = D.OLD[k][r.era === 2 ? 1 : 0]; if (r.era === 2) o.gift[id] = 1; if (!tanks[id]) tanks[id] = { a: Math.min(3, r.a | 0), b: Math.min(3, r.b | 0), c: 0 }; }
      else if (D.TANKS[k]) tanks[k] = { a: Math.min(4, r.a | 0), b: Math.min(4, r.b | 0), c: Math.min(4, r.c | 0) };
    }
    for (const id of D.TANK_ORDER) if (!tanks[id]) tanks[id] = { a: 0, b: 0, c: 0 };
    o.tanks = tanks; o.squad = (Array.isArray(s.squad) ? s.squad : []).filter(id => D.TANKS[id]); o.calls = (Array.isArray(s.calls) ? s.calls : []).filter(k => D.CALLS[k]);
    const b = o.battle;
    if (b && (!b.h || b.mid === 'train' || !D.mission(b.mid))) o.battle = null;
    else if (b && !(b.v >= 2)) {                           // a battle saved by the first version: rename its tanks
      const map = {}, load = {};
      for (const k in b.load) { const id = D.OLD[k] ? D.OLD[k][b.load[k].era >= 2 ? 1 : 0] : k; map[k] = id; if (D.TANKS[id]) load[id] = D.stats(id, tanks[id]); }
      b.units.forEach(u => { if (u.side === 0) { u.type = map[u.type] || u.type; u.cd = 0; } });
      if (b.units.some(u => u.side === 0 && !load[u.type])) o.battle = null;
      else { b.load = load; b.v = 2; b.calls = {}; b.traps = []; b.zones = []; b.screen = 0; for (const k of D.SHELL_ORDER) b.stock[k] = b.stock[k] || 0; }
    }
    return o;
  }
  const doneCount = () => D.MISSIONS.filter(m => save.missions[m.id] && save.missions[m.id].s > 0).length;
  const totalStars = () => D.MISSIONS.reduce((n, m) => n + ((save.missions[m.id] || {}).s || 0), 0);
  const owned = id => { const T = D.TANKS[id]; return !!(save.gift[id] || save.bought[id] || (!T.price && doneCount() >= T.unlock)); };
  const parts = () => Math.max(0, save.earned - D.TANK_ORDER.reduce((n, t) => n + D.spent(save.tanks[t]) + (save.bought[t] && !save.gift[t] ? D.TANKS[t].price : 0), 0));
  const look = id => save.looks[id] || {};
  const tname = (id, short) => { const T = D.TANKS[id]; return short ? T.short : T.name; };
  /* The squad to take: what the player chose, topped up with their newest tanks. */
  function squad() {
    const have = D.TANK_ORDER.filter(owned), sq = save.squad.filter(id => have.includes(id)).slice(0, D.SQUAD);
    if (!sq.length) { const byNew = have.slice().sort((a, b) => D.TANKS[b].era - D.TANKS[a].era); for (const id of byNew) { if (sq.length >= D.SQUAD) break; if (!sq.some(x => D.TANKS[x].role === D.TANKS[id].role)) sq.push(id); } for (const id of byNew) { if (sq.length >= D.SQUAD) break; if (!sq.includes(id)) sq.push(id); } }
    return sq;
  }
  function callsFor(M) { const ok = D.CALL_ORDER.filter(k => M.weekly || M.idx >= D.CALLS[k].unlock), c = save.calls.filter(k => ok.includes(k)).slice(0, 2); for (const k of ok) { if (c.length >= 2) break; if (!c.includes(k)) c.push(k); } return c; }
  function persist() { if (window.ONLINE) ONLINE.save(save); else try { localStorage.setItem(LOCAL_KEY, JSON.stringify(save)); } catch (e) {} }
  /* Save everything, including the battle exactly as it will stand once the shot in the air has landed. */
  function writeSave() {
    if (B && !B.done && B.mid !== 'train') {
      let o = S.pack(B);
      if (S.busy(B)) { const c = S.unpack(JSON.parse(JSON.stringify(o))); S.settle(c); o = S.pack(c); }
      o.shells = []; save.battle = o; save.battleAt = Date.now();
    }
    persist();
  }
  window.writeSave = writeSave; window.pauseBattle = () => { if (screen === 'battle') pause(true); };
  TA.peek = { get B() { return B; }, get save() { return save; }, get ui() { return ui; }, step(dt) { if (B && screen === 'battle') stepBattle(dt || .016); } };   // for testing from the console

  /* ---------- layout ---------- */
  function resize() {
    DPR = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    document.body.classList.toggle('port', H > W); document.body.classList.toggle('land', H <= W);
    safeTop = parseFloat(getComputedStyle($('safe')).paddingTop) || 0; ui.top = safeTop + (H > W ? 92 : 44);
    const barH = screen === 'battle' ? $('bar').offsetHeight : 0;
    R.resize(W, H, DPR, barH);
    $('hint').style.bottom = (barH + 10) + 'px'; $('toast').style.bottom = (barH + 64) + 'px'; $('shellPop').style.bottom = (barH + 8) + 'px';
  }
  addEventListener('resize', resize);

  function show(name) {
    screen = name;
    for (const id of ['ovMenu', 'ovMap', 'ovBrief', 'ovGarage', 'ovPause', 'ovSet', 'ovHelp', 'ovEnd']) $(id).classList.remove('on');
    $('shSupply').classList.remove('on');
    const ov = { menu: 'ovMenu', map: 'ovMap', brief: 'ovBrief', garage: 'ovGarage', end: 'ovEnd' }[name];
    if (ov) $(ov).classList.add('on');
    const inB = name === 'battle';
    $('hud').hidden = !inB; $('bar').hidden = !inB; if (!inB) $('hint').hidden = true;
    if (name === 'menu') buildMenu(); if (name === 'map') buildMap(); if (name === 'garage') buildGarage(); if (name === 'brief') buildBrief();
    if (!inB && name !== 'end') { A.music('menu'); if (window.ONLINE) ONLINE.setStatus('Tank Assault · ' + (name === 'garage' ? 'in the garage' : 'at headquarters')); }
    resize();
  }
  let toastT = 0;
  function toast(s, ms) { const t = $('toast'); t.textContent = s; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms || 3200); }
  let banT = 0;
  function banner(a, b) { const t = $('banner'); t.innerHTML = ''; t.append(a); if (b) { const s = document.createElement('small'); s.textContent = b; t.append(s); } t.classList.add('on'); clearTimeout(banT); banT = setTimeout(() => t.classList.remove('on'), 1900); }
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const tick = () => A.sfx('click');

  /* ---------- menus ---------- */
  function buildMenu() {
    const st = totalStars(), b = save.battle;
    $('bContinue').hidden = !b;
    if (b) { const M = D.mission(b.mid); $('bContinue').textContent = 'Continue: ' + M.name; }
    const nb = D.MISSIONS[doneCount()]; $('bNextB').hidden = !!b || !nb; if (nb) $('bNextB').textContent = (doneCount() ? 'Next battle: ' : 'Start: ') + nb.name;
    $('bCampaign').classList.remove('primary');
    const green = !st && !save.tut && !b, bt = $('bTrain');          // a brand new player is pointed at the training ground first
    bt.textContent = green ? 'Start here: training' : 'Training ground'; bt.classList.toggle('primary', green); bt.style.order = green ? -1 : ''; $('bNextB').classList.toggle('primary', !green);
    $('menuSub').textContent = st ? `★ ${st} of ${D.MISSIONS.length * 3} · ${save.kills.toLocaleString()} destroyed · ${D.TANK_ORDER.filter(owned).length} of ${D.TANK_ORDER.length} tanks` : 'Dig in on the ridge and turn back the Dominion.';
    const w = D.weekNow(), wb = save.weekly[w];
    $('bWeekly').textContent = wb ? `Weekly battle · best ${wb.toLocaleString()}` : 'Weekly battle';
    $('bWeekly').disabled = doneCount() < 1;
    if (!demo || demo.mid !== demoMid()) makeDemo();
  }
  const demoMid = () => D.MISSIONS[Math.min(D.MISSIONS.length - 1, doneCount())].id;
  function loadFor(ids, M) { const load = {}, looks = {}; for (const t of ids) { load[t] = M && M.weekly ? D.LOANER : save.tanks[t]; if (!(M && M.weekly)) looks[t] = look(t); } return { load, looks }; }
  function makeDemo() {
    const L = loadFor(squad());
    demo = S.create({ mid: demoMid(), diff: 0, seed: 7, load: L.load }); demo.looks = L.looks; demo.cash = 99999; demo.wind = 6;
    squad().slice(0, 3).forEach((t, i) => { const id = S.deploy(demo, t, i + 1); const u = S.unit(demo, id); if (u) u.ang = 30 + i * 9; });
    demo.ev = []; R.setBattle(demo); R.look(420, R.defaultZ() * 1.15, true);
  }
  /* The campaign map: a painted sheet with a route winding from battle to battle, one stretch per era. */
  function buildMap() {
    const L = $('mapList'); L.innerHTML = ''; $('mapParts').textContent = '⚙ ' + parts();
    const dn = doneCount(), w = Math.min(L.clientWidth - 28, 520), n = D.MISSIONS.length, h = Math.round(w * 4.5), XS = [.26, .7, .34, .72, .48];
    const box = el('div', 'map'); box.style.width = w + 'px'; box.style.height = h + 'px';
    const c = document.createElement('canvas'); box.append(c);
    const pos = D.MISSIONS.map((M, i) => { const e = Math.floor(i / 5), k = i % 5; return [XS[k] * w, (e + .1 + k * .19) / 4 * h]; });
    for (let e = 1; e <= 4; e++) { const t = el('div', 'maptitle', D.ERAS[e]); t.style.left = '4%'; t.style.top = ((e - 1) * 25 + .25) + '%'; box.append(t); }
    D.MISSIONS.forEach((M, i) => {
      const rec = save.missions[M.id] || {}, open = M.idx <= dn, b = el('button', 'node' + (M.boss ? ' boss' : '') + (open ? '' : ' shut') + (M.idx === dn ? ' next' : ''));
      b.style.left = pos[i][0] + 'px'; b.style.top = pos[i][1] + 'px'; b.disabled = !open;
      b.append(el('b', null, open ? String(i + 1) : '🔒'));
      const lab = el('span', 'lab'); lab.append(el('i', null, M.name), el('u', null, open ? '★'.repeat(rec.s || 0) + '☆'.repeat(3 - (rec.s || 0)) : '')); b.append(lab);
      b.onclick = () => { tick(); brief = { mid: M.id, diff: brief.diff, from: 'map' }; show('brief'); };
      box.append(b);
    });
    L.append(box);
    requestAnimationFrame(() => {
      const dpr = Math.min(2, devicePixelRatio || 1); c.width = w * dpr; c.height = h * dpr; const q = c.getContext('2d'); q.setTransform(dpr, 0, 0, dpr, 0, 0);
      const r = D.rng(41), bg = q.createLinearGradient(0, 0, 0, h); [[0, '#cdbb8c'], [.24, '#c6b283'], [.27, '#b9b0a0'], [.49, '#a9a9a2'], [.52, '#c8b48a'], [.74, '#bfa878'], [.77, '#9aa0a8'], [1, '#868c98']].forEach(s => bg.addColorStop(s[0], s[1]));
      q.fillStyle = bg; q.fillRect(0, 0, w, h);
      for (let i = 0; i < 160; i++) { q.fillStyle = `rgba(${r() < .5 ? '90,70,40' : '255,245,210'},${.03 + r() * .05})`; q.beginPath(); q.ellipse(r() * w, r() * h, 20 + r() * 60, 10 + r() * 30, r() * 3, 0, 7); q.fill(); }
      q.strokeStyle = 'rgba(70,90,110,.5)'; q.lineWidth = 5; q.lineCap = 'round';
      for (const f of [.25, .5, .75]) { q.beginPath(); for (let k = 0; k <= 20; k++) { const t = k / 20, y = h * (f + .004 * Math.sin(t * 9 + f * 20)); k ? q.lineTo(w * t, y) : q.moveTo(0, y); } q.stroke(); }   // rivers between the eras
      q.strokeStyle = 'rgba(80,62,36,.5)'; q.lineWidth = 1.3;
      for (let i = 0; i < 110; i++) { const x = r() * w, y = r() * h; if (pos.some(p => Math.hypot(p[0] - x, p[1] - y) < 46)) continue; if (i % 3 === 0) { q.beginPath(); q.moveTo(x - 9, y + 4); q.lineTo(x, y - 7); q.lineTo(x + 9, y + 4); q.moveTo(x + 4, y + 4); q.lineTo(x + 11, y - 3); q.lineTo(x + 18, y + 4); q.stroke(); } else { q.fillStyle = 'rgba(70,84,50,.5)'; q.beginPath(); q.arc(x, y, 4, 0, 7); q.arc(x + 6, y + 2, 3.4, 0, 7); q.fill(); } }
      for (let i = 0; i < n - 1; i++) {                                                                     // the route
        const a = pos[i], b = pos[i + 1], mx = (a[0] + b[0]) / 2 + (b[1] - a[1]) * .18, my = (a[1] + b[1]) / 2 - (b[0] - a[0]) * .18, done = i < dn;
        q.strokeStyle = done ? '#8a2f22' : 'rgba(60,46,28,.55)'; q.lineWidth = done ? 4 : 3; q.setLineDash(done ? [] : [3, 9]); q.beginPath(); q.moveTo(a[0], a[1]); q.quadraticCurveTo(mx, my, b[0], b[1]); q.stroke();
      }
      q.setLineDash([]);
      const nx = box.querySelector('.node.next'); if (nx) L.scrollTop = Math.max(0, nx.offsetTop - L.clientHeight / 2);
    });
  }
  function foeList(M) { const s = []; for (const w of M.waves) for (const gp of w) if (!s.includes(gp[0])) s.push(gp[0]); return s; }
  function buildBrief() {
    const M = D.mission(brief.mid); if (M.weekly) brief.diff = 1;
    $('brName').textContent = M.name; $('brBlurb').textContent = M.blurb;
    const F = $('brFoes'); F.innerHTML = '';
    for (const t of foeList(M)) { const d = el('div', 'foe'), c = document.createElement('canvas'); d.append(c, el('span', null, D.ENEMIES[t].name)); F.append(d); requestAnimationFrame(() => R.icon(c, t, 1)); }
    $('brDiffWrap').hidden = !!M.weekly;
    const sg = $('brDiff'); sg.innerHTML = '';
    D.DIFFS.forEach((n, i) => { const b = el('button', i === brief.diff ? 'on' : '', n); b.onclick = () => { tick(); brief.diff = i; save.set.diff = i; persist(); buildBrief(); }; sg.append(b); });
    /* squad: up to five tanks to bring */
    const sq = M.weekly ? D.LOAN_SQUAD : squad(), SQ = $('brSquad'); SQ.innerHTML = '';
    $('brSquadTitle').textContent = M.weekly ? 'Loaner tanks (the same for everyone)' : `Your squad (${sq.length} of ${D.SQUAD})`;
    for (const t of M.weekly ? sq : D.TANK_ORDER.filter(owned).sort((a, b) => D.TANKS[b].era - D.TANKS[a].era)) {
      const on = sq.includes(t), b = el('button', 'pick' + (on ? ' on' : '')), c = document.createElement('canvas'), st = D.stats(t, M.weekly ? D.LOANER : save.tanks[t]);
      b.append(c, el('span', null, tname(t, 1)), el('small', null, D.ROLES[D.TANKS[t].role].name + ' · $' + st.cost)); b.disabled = !!M.weekly;
      b.onclick = () => { let s = squad(); if (s.includes(t)) { if (s.length <= 1) return toast('Keep at least one tank in the squad.'); s = s.filter(x => x !== t); } else { if (s.length >= D.SQUAD) return toast('The squad is full. Tap a tank to take it out first.'); s.push(t); } tick(); save.squad = s; persist(); buildBrief(); };
      SQ.append(b); requestAnimationFrame(() => R.icon(c, t, 0, M.weekly ? D.LOANER : save.tanks[t], M.weekly ? null : look(t)));
    }
    /* call-ins: bring two */
    const okCalls = D.CALL_ORDER.filter(k => M.weekly || M.idx >= D.CALLS[k].unlock), cs = M.weekly ? ['barrage', 'smoke'] : callsFor(M), CW = $('brCalls'); CW.innerHTML = '';
    $('brCallsWrap').hidden = !okCalls.length; $('brCallsTitle').textContent = okCalls.length > 2 ? 'Call-ins (bring two)' : 'Call-ins';
    for (const k of okCalls) {
      const C = D.CALLS[k], on = cs.includes(k), b = el('button', 'pick wide' + (on ? ' on' : '')); b.append(el('span', null, C.name + ' ×' + C.uses), el('small', null, C.d)); b.disabled = !!M.weekly || okCalls.length <= 2;
      b.onclick = () => { let c = callsFor(M); if (c.includes(k)) c = c.filter(x => x !== k); else { if (c.length >= 2) c.shift(); c.push(k); } tick(); save.calls = c; persist(); buildBrief(); };
      CW.append(b);
    }
    if (M.weekly) $('brInfo').textContent = `${M.waves.length} waves on Normal. Your best score this week goes on the family board${save.weekly[M.week] ? ' (yours: ' + save.weekly[M.week].toLocaleString() + ')' : ''}. A new battlefield arrives every Monday.`;
    else $('brInfo').textContent = `${M.waves.length} waves · reward ⚙ ${Math.round(M.parts * D.DIFF[brief.diff].parts)} parts. ` + ['Easy shows the whole path of your shot and where it will land, and tells you how to adjust after a miss.', 'Normal shows about half the path of your shot.', 'Hard shows only the start of the shot, with stronger wind and a tougher enemy.'][brief.diff];
    $('bStart').textContent = save.battle ? 'Start battle (replaces your saved one)' : 'Start battle';
  }

  /* ---------- garage: collect, upgrade and paint real tanks ---------- */
  function buildGarage() {
    const L = $('garList'), keep = L.scrollTop; L.innerHTML = ''; $('garParts').textContent = '⚙ ' + parts();
    const p = parts(), dn = doneCount(), stars = totalStars(), eras = el('div', 'seg eras');
    for (let e = 1; e <= 4; e++) { const b = el('button', e === garEra ? 'on' : '', D.ERA_SHORT[e]); b.onclick = () => { tick(); garEra = e; garSel = D.TANK_ORDER.find(t => D.TANKS[t].era === e); buildGarage(); L.scrollTop = 0; }; eras.append(b); }
    L.append(eras);
    const tabs = el('div', 'gtabs');
    for (const t of D.TANK_ORDER.filter(t => D.TANKS[t].era === garEra)) {
      const b = el('button', 'gtab' + (t === garSel ? ' on' : '') + (owned(t) ? '' : ' shut')), c = document.createElement('canvas');
      b.append(c, el('span', null, owned(t) ? tname(t, 1) : '🔒 ' + tname(t, 1))); b.onclick = () => { tick(); garSel = t; buildGarage(); };
      tabs.append(b); requestAnimationFrame(() => R.icon(c, t, 0, save.tanks[t], look(t)));
    }
    L.append(tabs);
    const t = garSel, T = D.TANKS[t], Ro = D.ROLES[T.role], rec = save.tanks[t], st = D.stats(t, rec), has = owned(t), lk = look(t);
    const box = el('div', 'tank' + (has ? '' : ' locked')), sc = document.createElement('canvas'); sc.className = 'showcase';
    box.append(sc); requestAnimationFrame(() => R.showcase(sc, t, rec, lk));
    box.append(el('h2', null, T.name + (lk.nick ? ` “${lk.nick}”` : '')), el('p', 'from', `${Ro.name} · ${T.from}, ${T.year}`), el('p', 'fact', T.fact));
    const perks = el('div', 'perks'); perks.append(el('p', null, `★ ${T.sig.n}: ${T.sig.d}.`), el('p', null, `⚡ ${T.abn}: ${D.ABIL[T.ab].d}`)); box.append(perks);
    if (!has) {
      if (T.price) { const ok = dn >= T.unlock, b = el('button', 'refit big', ok ? `Requisition · ⚙ ${T.price}` : `Open after battle ${T.unlock}`); b.disabled = !ok || p < T.price; b.onclick = () => { save.bought[t] = 1; A.sfx('deploy'); persist(); buildGarage(); toast(`The ${T.name} has joined your garage.`); }; box.append(b); if (ok && p < T.price) box.append(el('p', 'dim', `You need ${T.price - p} more parts.`)); }
      else box.append(el('p', 'dim', `Joins your garage when you win battle ${T.unlock}.`));
    } else {
      const s = el('div', 'stats');
      for (const [k, v] of [['Health', st.hp], ['Damage', Math.round(st.dmg) + (st.shots > 1 ? ' ×' + st.shots : '')], ['Blast', st.blast], ['Reach', Math.round(st.vmax * st.vmax / D.G / st.grav)], ['Armor', st.armor], ['Deploy', '$' + st.cost]]) { const sp = el('span', null, k + ' '); sp.append(el('b', null, String(v))); s.append(sp); }
      const used = (rec.a || 0) + (rec.b || 0) + (rec.c || 0), vk = (save.vet || {})[t] || 0;
      if (vk) box.append(el('p', 'from', `Service record: ${vk.toLocaleString()} destroyed`));
      box.append(s, el('h3', null, `Upgrades · ${used} of ${D.MAXUP} fitted`));
      Ro.tree.forEach((P, pi) => {
        const k = 'abc'[pi], lv = rec[k] || 0, row = el('div', 'branch'), head = el('div', 'bhead');
        head.append(el('b', null, P.n), el('span', 'pips', '●'.repeat(lv) + '○'.repeat(4 - lv))); row.append(head);
        if (lv >= 4) row.append(el('p', 'dim', 'Complete.'));
        else {
          const ti = P.tiers[lv], can = D.canTier(rec, k, lv), cost = D.TIER_COST[lv], line = el('div', 'bnext'), tx = el('span');
          tx.append(el('b', null, ti.n), document.createTextNode(' · ' + ti.d));
          const b = el('button', can ? 'buy' : '', can ? '⚙ ' + cost : 'Full'); b.disabled = !can || p < cost;
          b.onclick = () => { rec[k] = lv + 1; A.sfx('deploy'); persist(); buildGarage(); };
          line.append(tx, b); row.append(line);
        }
        box.append(row);
      });
      if (used >= D.MAXUP) box.append(el('p', 'dim', 'This tank has all six upgrades. Refund them to choose again.'));
      if (rec.a || rec.b || rec.c) { const b = el('button', 'small', 'Refund all upgrades'); b.onclick = () => { rec.a = rec.b = rec.c = 0; A.sfx('cash'); persist(); buildGarage(); }; box.append(b); }
      /* looks */
      box.append(el('h3', null, `Looks · you have ★ ${stars}`));
      const set = (k, v) => { save.looks[t] = Object.assign({}, lk, { [k]: v }); tick(); persist(); buildGarage(); };
      const rowP = el('div', 'swatches'); for (const [hex, name, need] of D.PAINTS) { const ok = stars >= need, b = el('button', 'sw' + ((lk.paint || '') === hex ? ' on' : '')); b.style.background = hex || 'linear-gradient(135deg,#7d8652 50%,#5f6b3a 50%)'; b.title = name; b.disabled = !ok; if (!ok) b.textContent = '★' + need; b.onclick = () => set('paint', hex); rowP.append(b); } box.append(rowP);
      const rowC = el('div', 'chipsrow'); for (const [key, name, need] of D.CAMOS) { const ok = stars >= need, b = el('button', (lk.camo || '') === key ? 'on' : '', ok ? name : `${name} ★${need}`); b.disabled = !ok; b.onclick = () => set('camo', key); rowC.append(b); } box.append(rowC);
      const rowM = el('div', 'chipsrow'); for (const [key, name, need] of D.MARKS) { const ok = stars >= need, on = (lk.mark || 'chevron') === key, b = el('button', on ? 'on' : '', ok ? (key === 'number' && on ? `Number ${lk.num || 7}` : name) : `${name} ★${need}`); b.disabled = !ok; b.onclick = () => { if (key === 'number' && on) set('num', ((lk.num || 7) % 9) + 1); else set('mark', key); }; rowM.append(b); } box.append(rowM);
      const nb = el('button', 'small', lk.nick ? 'Change nickname' : 'Give it a nickname'); nb.onclick = () => { const v = prompt('A nickname for this tank (up to 12 letters). Leave empty for none.', lk.nick || ''); if (v != null) set('nick', v.replace(/[^\w '\-]/g, '').trim().slice(0, 12)); }; box.append(nb);
    }
    L.append(box); L.scrollTop = keep;
  }
  function buildSet() {
    $('tSfx').textContent = 'Sound effects: ' + (save.set.sfx ? 'On' : 'Off'); $('tMusic').textContent = 'Music: ' + (save.set.music ? 'On' : 'Off'); $('tFast').textContent = 'Fast enemy turns: ' + (save.set.fast ? 'On' : 'Off');
    A.on.sfx = save.set.sfx; A.on.music = save.set.music; A.apply();
  }

  /* ---------- battle: start, resume, finish ---------- */
  function startBattle(mid, diff) {
    const M = D.mission(mid), L = loadFor(M.weekly ? D.LOAN_SQUAD : squad(), M);
    B = S.create({ mid, diff: M.weekly ? 1 : diff, seed: M.weekly ? M.week * 101 + 7 : (Math.random() * 2147483647) | 0, load: L.load, calls: M.weekly ? ['barrage', 'smoke'] : callsFor(M) });
    B.looks = L.looks;
    digIn(5);                                                 // dig in as many tanks as the opening cash covers
    B.ev = []; enterBattle(true);
    const idx = M.idx, fresh1 = !M.weekly && !(save.missions[M.id] || {}).s, news = [];
    if (fresh1) { for (const k of D.SHELL_ORDER) if (D.SHELLS[k].unlock === idx && idx) news.push(D.SHELLS[k].name + ' shells (tap Shell)'); if (idx === D.ABIL_FROM) news.push('special attacks (the blue button)'); for (const k of D.CALL_ORDER) if (D.CALLS[k].unlock === idx) news.push(D.CALLS[k].name + ' (in Support)'); for (const k of D.TRAP_ORDER) if (D.TRAPS[k].unlock === idx) news.push(D.TRAPS[k].name + ' (in Support)'); }
    if (news.length) setTimeout(() => { if (B && !B.done) toast('New this battle: ' + news.join(', ') + '.', 6000); }, 2200);
  }
  /* The training ground: two tanks, wooden targets that never shoot, and a lesson that waits for each step to be done. Never saved as a battle. */
  function startTraining() {
    B = S.create({ mid: 'train', diff: 0, seed: 77, load: { ft: { a: 0, b: 0, c: 0 } }, calls: [] });
    B.looks = { ft: look('ft') }; digIn(2); B.cash = 0;
    for (const x of D.TRAIN.targets) S.spawn(B, 'target', x);
    B.ev = []; enterBattle(true);
  }
  function trainGo(n) { tr.step = n; tr.shots = B.st.shots; tr.round = B.round; tr.sw = 0; tr.paused = 0; ui.userCam = false; tut = { ang: 0, pow: 0 }; if (n > 0) A.sfx('repair'); refresh(); }
  function trainTick() {                                     // has the step in hand been done?
    const my = B.phase === 'player' && !S.busy(B), n = tr.step, left = S.enemies(B).length;
    if (my && n < 8 && left < 2) { const x = D.TRAIN.targets.find(x => !S.enemies(B).some(e => Math.abs(e.x - x) < 40)); if (x) { S.spawn(B, 'target', x); refresh(); } }
    if (n === 1 && (tut.ang || tut.pow)) trainGo(2);
    else if (n === 2 && my && B.st.shots > tr.shots) trainGo(3);
    else if (n === 3 && tr.sw) trainGo(4);
    else if (n === 4 && my && B.round > tr.round) trainGo(5);
    else if (n === 5 && ui.userCam) trainGo(6);
    else if (n === 7 && tr.paused && !paused) { trainGo(8); if (!S.enemies(B).length) for (const x of D.TRAIN.targets.slice(0, 2)) S.spawn(B, 'target', x); refresh(); }
    else if (n === 8 && my && !left && !B.done) finishTraining();
  }
  /* What the lesson says now: [words, what glows, button label]. */
  function trainSay() {
    const my = B.phase === 'player', left = S.enemies(B).length, u = selU();
    if (!my && tr.step > 0 && tr.step !== 6) return [B.phase === 'enemy' ? 'Every tank has fired, so now it is the enemy\'s turn. In a real battle they roll toward you and shoot back.' : ''];
    switch (tr.step) {
      case 0: return ['Welcome to the training ground, Commander. Nothing here shoots back, so take all the time you like.', null, 'Begin'];
      case 1: return ['Your tank is on the left. The round wooden targets are on the right. Tap the ground at the nearest target: the dotted line shows where your shell will fly.'];
      case 2: return u && u.fired ? ['Tap Next tank.', '#bFire'] : ['Good. Angle ▲ ▼ and Power − + move the landing mark a little at a time. When the mark sits on a target, tap Fire.', '#bFire'];
      case 3: return ['Each tank fires once per round, and the game moves to your next tank by itself. The buttons just above the controls are your tanks. A tick means that tank has fired. Tap a tank button to pick one yourself.', '#chips'];
      case 4: return [u && !u.fired ? 'Now aim this tank and tap Fire. When every tank has fired, the round ends by itself.' : 'Tap Next tank, then aim and fire.', '#bFire'];
      case 5: return ['To look around, slide the battlefield with one finger. Pinch with two fingers to zoom in and out. Try it now.', null, 'Next'];
      case 6: return ['Top left: the Line is your command post. Every enemy that gets past your tanks wears it down, and at zero the battle is lost. Wave shows how far through the battle you are.', '#hudL', 'Next'];
      case 7: return ['Top right: Menu pauses the battle. A real battle is saved after every shot, so you can leave at any time and carry on later. Tap Menu now, then Resume.', '#bPause'];
      default: return [left ? `Last job: destroy ${left === 1 ? 'the last target' : 'every target'} to finish your training. ${left} to go.` : 'Fine shooting.'];
    }
  }
  function finishTraining() {
    save.tut = 1; B.done = true; persist(); tr = null; A.music(null); A.sfx('win');
    $('endTitle').textContent = 'Training complete'; $('endStars').hidden = true; $('endStars').innerHTML = ''; $('endUnlock').innerHTML = '';
    $('endLine').textContent = 'You know everything you need, Commander.'; $('endSub').textContent = 'You can come back to the training ground from the main menu at any time.';
    const nb = D.MISSIONS[doneCount()], go = !save.battle && nb;
    $('bNext').hidden = !go; $('bNext').textContent = doneCount() ? 'Next battle' : 'Start battle 1'; $('bRetry').textContent = 'Train again'; $('bRetry').classList.toggle('primary', !go); $('bEndGarage').hidden = true;
    $('bNext').onclick = () => { B = null; brief = { mid: nb.id, diff: brief.diff, from: 'menu' }; show('brief'); };
    $('bRetry').onclick = () => startTraining();
    show('end');
  }
  /* Put tanks in free dugouts while the cash lasts, taking the squad in turn so the mix stays even. Returns the names placed. */
  function digIn(max) {
    const order = [2, 1, 3, 0, 4], types = Object.keys(B.load), placed = []; let guard = 0;
    while (S.mine(B).length < max && guard++ < 10) {
      const slot = order.find(i => !B.slots[i].u); if (slot == null) break;
      const count = t => S.mine(B).filter(u => u.type === t).length, t = types.filter(t => B.cash >= B.load[t].cost).sort((a, b) => count(a) - count(b))[0]; if (!t) break;
      if (!S.deploy(B, t, slot)) break; placed.push(tname(t));
    }
    return placed;
  }
  /* On Easy, reinforcements arrive by themselves when there is cash and a free dugout. */
  function reinforce() {
    if (!B || B.phase !== 'player' || B.diff !== 0 || D.mission(B.mid).weekly || tr) return;
    const got = digIn(4); if (got.length) { A.sfx('deploy'); toast('Reinforcements: ' + got.join(' and ') + (got.length > 1 ? ' have' : ' has') + ' dug in.'); refresh(); }
  }
  function enterBattle(isNew) {
    demo = null; paused = false; endAt = 0; acc = 0; lastBusy = false; B.ev = [];
    Object.assign(ui, { sel: 0, aim: null, drag: null, deploy: null, shell: 'std', special: false, pick: null, pickX: null, userCam: false }); tut = { ang: 0, pow: 0 }; shot = null; autoAt = 0; autoHold = false; slow = freeze = streak = 0; boost = false;
    const M = D.mission(B.mid); tr = M.train ? { step: 0, shots: 0, round: 1, sw: 0, paused: 0 } : null; chipSig = '';
    show('battle'); R.setBattle(B); R.look(380, R.defaultZ(), true);
    A.music('battle', Math.min(2, M.era));
    if (window.ONLINE) ONLINE.setStatus('Tank Assault · ' + (M.weekly ? 'weekly battle' : M.name));
    if (B.phase === 'won' || B.phase === 'lost') { finishBattle(); return; }
    pickNext(); refresh();
    if (isNew) { banner(M.name, M.train ? 'Nothing here shoots back' : `Hold for ${M.waves.length} waves`); A.sfx('wave'); writeSave(); }
    else banner('Welcome back', `Wave ${B.wave + 1} of ${M.waves.length}`);
  }
  function finishBattle() {
    const M = D.mission(B.mid), won = B.phase === 'won', stars = S.stars(B); let got = 0, unlock = [], boss = null;
    save.kills += B.kills;
    if (M.weekly) {
      if (B.score > (save.weekly[M.week] || 0)) save.weekly[M.week] = B.score;
      for (const k in save.weekly) if (+k < M.week - 8) delete save.weekly[k];
      got = Math.min(120, Math.floor(B.score / 60));
    } else {
      const rec = save.missions[M.id] || (save.missions[M.id] = { s: 0, d: 0, b: 0 });
      if (won) {
        got = Math.round(M.parts * D.DIFF[B.diff].parts) + Math.max(0, stars - rec.s) * 15;
        if (!rec.s) {                                       // first win: say what it opens up
          for (const t of M.unlock) { unlock.push({ tank: t }); if (save.squad.length && !save.squad.includes(t)) { if (save.squad.length < D.SQUAD) save.squad.push(t); else { let w = 0; save.squad.forEach((x, i) => { if (D.TANKS[x].era < D.TANKS[save.squad[w]].era) w = i; }); save.squad[w] = t; } } }
          const n = M.idx + 1, list = (O, order, word) => order.filter(k => O[k].unlock === n).map(k => ({ text: `${word} next battle: ${O[k].name}` }));
          unlock.push(...list(D.SHELLS, D.SHELL_ORDER, 'New shell'), ...list(D.CALLS, D.CALL_ORDER, 'New call-in'), ...list(D.TRAPS, D.TRAP_ORDER, 'New defense'));
          const req = D.TANK_LIST.filter(t => t.price && t.unlock === n).map(t => t.name); if (req.length) unlock.push({ text: 'Now in the garage for parts: ' + req.join(', ') }); if (n === D.ABIL_FROM) unlock.push({ text: 'New next battle: special attacks' });
        }
        if (M.boss && rec.d < B.diff + 1) boss = { name: D.ENEMIES[M.boss].name, diff: D.DIFFS[B.diff] };
        rec.s = Math.max(rec.s, stars); rec.d = Math.max(rec.d, B.diff + 1);
      } else got = Math.round(M.parts * .25 * B.wave / M.waves.length);
      rec.b = Math.max(rec.b || 0, B.score);
    }
    save.earned += got; save.battle = null; save.battleAt = Date.now(); B.done = true; persist();
    if (window.ONLINE) ONLINE.event('result', { stars: totalStars(), kills: save.kills, weekly: M.weekly ? { week: M.week, score: save.weekly[M.week] } : null, boss });
    A.music(null); A.sfx(won ? 'win' : 'lose');
    $('endTitle').textContent = won ? 'Victory' : (M.weekly ? 'Overrun' : 'The line broke');
    const es = $('endStars'), eu = $('endUnlock'), eline = $('endLine'); es.innerHTML = ''; eu.innerHTML = ''; es.hidden = !!M.weekly || !won;
    if (!M.weekly && won) for (let i = 0; i < 3; i++) setTimeout(() => { if (i < stars) { const sp = el('span', null, '★'); es.append(sp); A.sfx('star', 1 + i * .12); } else es.append(el('i', null, '★')); }, 500 + i * 420);
    const t0 = performance.now() + (won && !M.weekly ? 1900 : 500), sc = B.score, kl = B.kills; eline.textContent = '';
    (function count() { const k = Math.max(0, Math.min(1, (performance.now() - t0) / 900)); if (k > 0) { eline.textContent = `Score ${Math.round(sc * k).toLocaleString()} · ${kl} destroyed · ⚙ +${Math.round(got * k)} parts`; if (k < 1 && Math.random() < .5) A.sfx('count'); } if (k < 1 && screen === 'end') requestAnimationFrame(count); else eline.textContent = `Score ${sc.toLocaleString()} · ${kl} destroyed · ⚙ +${got} parts`; })();
    $('endSub').textContent = M.weekly ? `Your best this week: ${(save.weekly[M.week] || 0).toLocaleString()}. Play again any time to beat it.` : won ? (stars === 3 ? 'The line never bent.' : stars === 2 ? 'Three stars: let nothing through.' : 'Two stars: keep at least half the line.') : 'Upgrade in the garage, try another squad, or drop the difficulty.';
    unlock.forEach((u, i) => setTimeout(() => {
      if (screen !== 'end') return; A.sfx('deploy');
      if (u.tank) { const T = D.TANKS[u.tank], card = el('div', 'ucard'), c = document.createElement('canvas'), tx = el('div'); tx.append(el('small', null, 'New tank'), el('b', null, T.name), el('small', null, `${D.ROLES[T.role].name} · ${T.from}, ${T.year}`)); card.append(c, tx); eu.append(card); requestAnimationFrame(() => R.showcase(c, u.tank, save.tanks[u.tank], look(u.tank))); }
      else eu.append(el('div', 'line', u.text));
    }, 3000 + i * 600));
    const nx = !M.weekly && won ? D.MISSIONS[M.idx + 1] : null;
    $('bNext').hidden = !nx; $('bRetry').classList.toggle('primary', !nx); $('bNext').textContent = 'Next battle'; $('bRetry').textContent = 'Play again'; $('bEndGarage').hidden = false;
    $('bNext').onclick = () => { brief = { mid: nx.id, diff: brief.diff, from: 'map' }; show('brief'); };
    $('bRetry').onclick = () => { brief = { mid: M.id, diff: B.diff, from: M.weekly ? 'menu' : 'map' }; show('brief'); };
    show('end');
  }
  function leaveBattle() { writeSave(); B = null; paused = false; show('menu'); }
  function pause(v) {
    if (screen !== 'battle' && !paused) return;
    if (v === paused) return; paused = v;
    if (v) { holdTurn(); writeSave(); if (tr) tr.paused = 1; const t = !!tr; $('savedNote').textContent = t ? 'Training is not saved. You can start it again any time.' : '✓ Your game is saved'; $('savedNote').classList.toggle('ok', !t); $('bMenu').textContent = t ? 'Exit to main menu' : 'Save and exit to main menu'; $('bHub2').textContent = t ? 'Exit to Hearthside' : 'Save and exit to Hearthside'; $('bRestart').textContent = t ? 'Restart training' : 'Restart battle'; $('banner').classList.remove('on'); $('ovPause').classList.add('on'); $('shSupply').classList.remove('on'); } else $('ovPause').classList.remove('on');
  }

  /* ---------- battle: controls ---------- */
  const selU = () => B && ui.sel ? S.unit(B, ui.sel) : null;
  function select(id) {
    const u = B && S.unit(B, id); if (!u || u.side) return;
    ui.sel = id; ui.aim = { ang: u.ang, pow: u.pow }; ui.special = false; ui.userCam = false;
    frameView(true); refresh();
  }
  /* Point the camera so the selected tank, the nearest enemy it could reach and (on Easy) the landing spot are all in view. */
  function frameView(force) {
    const u = selU(); if (!u || !B || (ui.userCam && !force)) return;
    const st = B.load[u.type], reach = st.vmax * st.vmax / D.G / st.grav + 120; let lo = u.x - 70, hi = u.x + 260;
    const en = S.enemies(B).filter(e => e.x > u.x && e.x < u.x + reach && e.x < D.WW); if (en.length) hi = Math.max(hi, Math.min(...en.map(e => e.x)) + 80);
    const land = B.phase === 'player' && !u.fired && ui.aim ? S.preview(B, u, ui.aim.ang, ui.aim.pow).land : null; if (land) hi = Math.max(hi, Math.min(land[0], u.x + reach) + 60);
    if (!force) { const a = R.wx(W * .04), b = R.wx(W * .96); if (!land || (land[0] > a && land[0] < b)) return; }
    R.look((lo + hi) / 2, Math.min(R.defaultZ(), W / (hi - lo)));
  }
  function pickNext() {                                  // move on to a tank that hasn't fired
    const cur = selU(); if (cur && !cur.fired) { ui.aim = { ang: cur.ang, pow: cur.pow }; return; }
    const m = S.mine(B), n = m.find(u => !u.fired) || cur || m[0];
    if (n) select(n.id); else { ui.sel = 0; ui.aim = null; }
  }
  function setAim(ang, pow) {
    const u = selU(); if (!u || u.fired || B.phase !== 'player') return;
    [ang, pow] = S.clampAim(ang, pow); ang = Math.round(ang * 10) / 10; pow = Math.round(pow * 10) / 10;
    if (Math.abs(ang - u.ang) > .4) tut.ang = 1; if (Math.abs(pow - u.pow) > .4) tut.pow = 1;
    ui.aim = { ang, pow }; u.ang = ang; u.pow = pow;
    $('vAng').textContent = Math.round(ang) + '°'; $('vPow').textContent = Math.round(pow); $('powFill').style.width = pow + '%';
    if (guided()) hints();
    frameView(false);
  }
  function fire() {
    if (!B || B.phase !== 'player' || paused) return;
    const u = selU(); A.init(); cancelPick();
    if (autoAt) { holdTurn(); refresh(); return toast('Holding. Tap End turn when you are ready.'); }
    if (!S.mine(B).length && B.cash >= cheapest()) return $('bSupply').click();
    if (u && !u.fired) {
      if (S.fire(B, u.id, ui.aim.ang, ui.aim.pow, ui.shell, ui.special)) { shot = ui.special && B.load[u.type].ab === 'fortify' ? null : { hit: 0, x: null }; tut.ang = tut.pow = 1; ui.special = false; if (ui.shell !== 'std' && !B.stock[ui.shell]) ui.shell = 'std'; if (!S.busy(B)) { A.sfx('repair'); pickNext(); writeSave(); maybeAuto(); } refresh(); }
    } else if (S.mine(B).some(m => !m.fired)) pickNext();
    else endTurn();
  }
  /* When every tank has fired the turn ends by itself after a short beat. Tapping Wait (or opening Supply, or picking a call-in) holds it. */
  function maybeAuto() { autoAt = 0; if (B && B.phase === 'player' && !autoHold && S.mine(B).length && !S.mine(B).some(m => !m.fired) && S.enemies(B).length) autoAt = performance.now() + 1300; }
  function holdTurn() { if (autoAt) { autoAt = 0; autoHold = true; } }
  function endTurn() {
    if (!B || B.phase !== 'player' || paused) return;
    ui.deploy = null; cancelPick(); autoAt = 0; autoHold = false; if (S.end(B)) { A.sfx('treads'); refresh(); }
  }
  const cheapest = () => Math.min(...Object.values(B.load).map(s => s.cost));
  function cancelPick() { ui.pick = null; ui.pickX = null; }
  function refresh() {
    if (!B || screen !== 'battle') return;
    const M = D.mission(B.mid), u = selU(), my = B.phase === 'player', st = u ? B.load[u.type] : null;
    $('hWave').textContent = M.train ? 'Training' : `Wave ${Math.min(B.wave + 1, M.waves.length)}/${M.waves.length}`;
    buildChips();
    $('hLine').firstChild.style.width = (B.line / B.lineMax * 100) + '%'; $('hLine').firstChild.style.background = B.line > B.lineMax / 2 ? '#8fc45a' : B.line > B.lineMax / 4 ? '#e0b040' : '#e06040';
    $('hCash').textContent = '$' + B.cash;
    const hw = $('hWind'); hw.innerHTML = ''; if (!B.wind) hw.textContent = 'No wind'; else { const ar = el('i', B.wind > 0 ? 'r' : 'l'); ar.style.width = (8 + Math.abs(B.wind) * .9) + 'px'; hw.append('Wind', ar); }
    if (ui.aim) { $('vAng').textContent = Math.round(ui.aim.ang) + '°'; $('vPow').textContent = Math.round(ui.aim.pow); $('powFill').style.width = ui.aim.pow + '%'; }
    const canFire = my && u && !u.fired, anyLeft = my && S.mine(B).some(m => !m.fired);
    if (!canFire) ui.special = false;
    const f = $('bFire'); f.textContent = !my ? (B.phase === 'enemy' ? 'Enemy turn' : '…') : autoAt ? 'Wait' : !S.mine(B).length && B.cash >= cheapest() ? 'Place a tank' : canFire ? (ui.special ? (st.ab === 'fortify' ? 'Brace' : 'Fire special') : 'Fire') : anyLeft ? 'Next tank' : 'End turn'; f.disabled = !my;
    $('bSkip').hidden = !my || !!autoAt; $('bSupply').disabled = !my; $('bView').hidden = R.defaultZ() <= R.minZ() * 1.05;
    for (const b of document.querySelectorAll('.nud button')) b.disabled = !canFire;
    if (ui.shell !== 'std' && !B.stock[ui.shell]) ui.shell = 'std';
    const sh = $('bShell'), anyShell = D.SHELL_ORDER.some(k => B.stock[k] > 0); sh.hidden = !anyShell && ui.shell === 'std'; sh.textContent = ui.special ? 'Shell' : ui.shell === 'std' ? 'Shell' : `${D.SHELLS[ui.shell].name} ×${B.stock[ui.shell]}`; sh.classList.toggle('on', ui.shell !== 'std' && !ui.special); sh.disabled = !canFire || ui.special; if (!canFire) $('shellPop').hidden = true;
    const ab = $('bAbil'); ab.hidden = !u || !S.open(B, D.ABIL_FROM);
    if (u) { const T = D.TANKS[u.type]; ab.textContent = u.cd > 0 ? `Special in ${u.cd}` : 'Special'; ab.disabled = !canFire || u.cd > 0; ab.classList.toggle('on', ui.special); }
    if ($('shSupply').classList.contains('on')) buildSupply();
    hints();
    const bh = $('bar').offsetHeight; if (bh !== barSeen) { barSeen = bh; resize(); }      // the bar grows as tanks are added
  }
  /* One large button per tank, just above the controls: tap to switch. A tick marks a tank that has fired this round. */
  let chipSig = '', tr = null;
  function buildChips() {
    const box = $('chips'), mine = S.mine(B).slice().sort((a, b) => a.x - b.x), sig = mine.map(u => u.id + u.type).join(',');
    if (sig !== chipSig) {
      chipSig = sig; box.innerHTML = '';
      const M = D.mission(B.mid), many = t => mine.filter(u => u.type === t).length > 1, seen = {};
      for (const u of mine) {
        const b = el('button', 'chip'), c = document.createElement('canvas'), lk = (B.looks || {})[u.type] || {}; seen[u.type] = (seen[u.type] || 0) + 1;
        b.dataset.id = u.id; b.append(c, el('b', null, lk.nick && !many(u.type) ? lk.nick : tname(u.type, true) + (many(u.type) ? ' ' + seen[u.type] : '')), el('small'), el('i')); b.lastChild.append(el('u'));
        b.onclick = () => { A.init(); tick(); if (tr) tr.sw = 1; select(u.id); };
        box.append(b); requestAnimationFrame(() => R.icon(c, u.type, 0, M.weekly ? D.LOANER : M.train ? { a: 0, b: 0, c: 0 } : save.tanks[u.type], lk));
      }
    }
    const my = B.phase === 'player';
    for (const b of box.children) {
      const u = S.unit(B, +b.dataset.id); if (!u) continue;
      b.classList.toggle('sel', u.id === ui.sel); b.classList.toggle('fired', !!u.fired && my);
      b.children[2].textContent = !my ? '' : u.fired ? '✓ Fired' : u.id === ui.sel ? 'Aiming' : 'Ready';
      const hp = u.hp / u.hpMax; b.lastChild.firstChild.style.width = (hp * 100) + '%'; b.lastChild.firstChild.style.background = hp > .6 ? '#8fc45a' : hp > .3 ? '#e0b040' : '#e06040';
    }
  }
  /* The first battle is guided: one instruction at a time, with the button to press glowing. */
  const guided = () => !!B && !tr && D.mission(B.mid).idx === 0 && !save.tut && !(save.missions.m1 || {}).s;
  function hints() {
    const h = $('hint'), my = B.phase === 'player', u = selU(), mine = S.mine(B), sup = $('shSupply').classList.contains('on'); let s = '', tgt = null, btn = '';
    if (ui.pick) s = ui.pick === 'trap:bags' ? 'Tap one of your tanks to sandbag it.' : ui.pick.startsWith('trap') ? `Tap the battlefield where the ${D.TRAPS[ui.pick.slice(5)].name.toLowerCase()} should go.` : `Tap the battlefield where the ${D.CALLS[ui.pick.slice(5)].name.toLowerCase()} should land.`;
    else if (tr) { if (!sup) [s, tgt, btn] = trainSay(); }
    else if (guided()) {
      if (B.round >= 4 || B.wave >= 2) { save.tut = 1; }
      else if (!my) s = B.phase === 'enemy' ? 'Now the enemy moves and shoots back. Stop them before they reach your command post on the left.' : '';
      else if (ui.deploy) s = 'Tap a glowing dugout to dig your tank in.';
      else if (!mine.length) { if (sup) tgt = '#supDeploy .tile'; else { s = 'Tap Support to bring up a tank.'; tgt = '#bSupply'; } }
      else if (sup) s = '';
      else if (u && !u.fired) {
        const st = B.load[u.type], reach = st.vmax * st.vmax / D.G / st.grav, near = S.enemies(B).some(e => e.x < u.x + reach);
        if (!tut.ang && !tut.pow) s = 'Welcome, Commander. Your tank is dug in. Tap the ground where you want the shell to land.';
        else { s = !near ? 'The enemy is still out of range, far to the right. Take a practice shot: tap Fire.' : 'Put the target mark on the enemy: tap the ground, or fine-tune with Angle and Power. Then tap Fire.'; tgt = '#bFire'; }
      } else if (mine.some(m => !m.fired)) { s = 'Tap Next tank.'; tgt = '#bFire'; }
      else s = 'Every tank has fired, so the enemy moves next. To look around, slide the battlefield with one finger.';
    } else if (ui.deploy) s = `Tap a glowing dugout to place your ${tname(ui.deploy)}.`;
    else if (my && !mine.length && B.cash >= cheapest() && !sup) { s = 'Tap Support to bring up a tank.'; tgt = '#bSupply'; }
    else if (my && !sup && B.diff > 0 && mine.length < 3 && B.cash >= cheapest() && B.slots.some(x => !x.u)) { s = 'You can afford another tank. Tap Support to bring it up.'; tgt = '#bSupply'; }
    for (const e of document.querySelectorAll('.pulse')) e.classList.remove('pulse');
    if (tgt) { const e = document.querySelector(tgt); if (e) e.classList.add('pulse'); }
    $('hintTx').textContent = s || ''; $('hintBtn').hidden = !btn; $('hintBtn').textContent = btn || ''; h.hidden = !s; h.classList.toggle('guide', !!tr || guided() || !!ui.pick);
  }
  function buildSupply() {
    $('supCash').textContent = '$' + B.cash;
    const M = D.mission(B.mid), dep = $('supDeploy'), rep = $('supRepair'), shl = $('supShells'), trp = $('supTraps'); dep.innerHTML = ''; rep.innerHTML = ''; shl.innerHTML = ''; trp.innerHTML = '';
    const cw = $('supCalls'); cw.innerHTML = ''; $('supCallsWrap').hidden = !Object.keys(B.calls).length;
    for (const k in B.calls) { const Cl = D.CALLS[k], b = el('button', 'tile'); b.append(document.createTextNode(`${Cl.name} ×${B.calls[k]}`), el('small', null, Cl.d)); b.disabled = !(B.calls[k] > 0); b.onclick = () => { $('shSupply').classList.remove('on'); useCall(k); }; cw.append(b); }
    const free = B.slots.some(s => !s.u);
    for (const t in B.load) {
      const st = B.load[t], b = el('button', 'tile'), c = document.createElement('canvas');
      b.append(c, document.createTextNode(tname(t)), el('small', null, D.ROLES[st.role].name), el('em', null, '$' + st.cost)); b.disabled = !free || B.cash < st.cost;
      b.onclick = () => { tick(); cancelPick(); ui.deploy = t; $('shSupply').classList.remove('on'); R.look(320); refresh(); };
      dep.append(b); requestAnimationFrame(() => R.icon(c, t, 0, M.weekly ? D.LOANER : save.tanks[t], (B.looks || {})[t]));
    }
    if (!free) dep.append(el('p', 'dim', 'Every dugout is taken.'));
    const hurt = S.mine(B).filter(u => u.hp < u.hpMax);
    for (const u of hurt) { const c = S.repairCost(B, u), b = el('button', 'tile'); b.append(document.createTextNode(tname(u.type)), el('small', null, `${Math.round(u.hp)} of ${u.hpMax} health`), el('em', null, '$' + c)); b.disabled = B.cash < c; b.onclick = () => { if (S.repair(B, u.id)) { A.sfx('repair'); refresh(); } }; rep.append(b); }
    if (!hurt.length) rep.append(el('p', 'dim', 'No tanks need repair.'));
    for (const k of D.SHELL_ORDER) {
      const sh = D.SHELLS[k]; if (!sh.cost || !S.open(B, sh.unlock)) continue;
      const b = el('button', 'tile'); b.append(document.createTextNode(`${sh.name} ×${B.stock[k] || 0}`), el('small', null, sh.d), el('em', null, '+1 · $' + sh.cost)); b.disabled = B.cash < sh.cost;
      b.onclick = () => { if (S.buy(B, k)) { A.sfx('cash'); ui.shell = k; refresh(); } }; shl.append(b);
    }
    if (!shl.children.length) shl.append(el('p', 'dim', 'Special shells arrive from the second battle.'));
    const traps = D.TRAP_ORDER.filter(k => S.open(B, D.TRAPS[k].unlock)); $('supTrapsWrap').hidden = !traps.length;
    for (const k of traps) { const T = D.TRAPS[k], b = el('button', 'tile'); b.append(document.createTextNode(T.name), el('small', null, T.d), el('em', null, '$' + T.cost)); b.disabled = B.cash < T.cost; b.onclick = () => { tick(); ui.deploy = null; ui.pick = 'trap:' + k; ui.pickX = null; $('shSupply').classList.remove('on'); refresh(); }; trp.append(b); }
  }
  function useCall(k) {
    if (!B || B.phase !== 'player') return; tick(); holdTurn(); ui.deploy = null;
    if (D.CALLS[k].aim) { ui.pick = ui.pick === 'call:' + k ? null : 'call:' + k; ui.pickX = null; if (ui.pick) R.look(D.WW / 2, R.minZ()); refresh(); return; }
    if (S.call(B, k)) { A.sfx(k === 'repair' ? 'repair' : 'deploy'); toast(D.CALLS[k].name + ': ' + D.CALLS[k].d); refresh(); writeSave(); }
  }
  /* The shell picker: only what is loaded, full names, one tap. */
  function shellPop() {
    const P = $('shellPop'); if (!P.hidden) { P.hidden = true; return; } P.innerHTML = '';
    for (const k of D.SHELL_ORDER) { if (k !== 'std' && !(B.stock[k] > 0)) continue; const sh = D.SHELLS[k], b = el('button', ui.shell === k ? 'on' : ''); b.append(document.createTextNode(k === 'std' ? 'Standard' : `${sh.name} ×${B.stock[k]}`), el('small', null, sh.d)); b.onclick = () => { tick(); ui.shell = k; ui.special = false; P.hidden = true; refresh(); }; P.append(b); }
    P.hidden = false;
  }
  function skipTurn() {
    if (!B || B.phase !== 'player') return; const left = S.mine(B).filter(m => !m.fired).length;
    if (left && performance.now() > skipAt) { skipAt = performance.now() + 3500; return toast(`${left} tank${left > 1 ? 's have' : ' has'} not fired. Tap Skip turn again to end the turn.`); }
    skipAt = 0; endTurn();
  }
  function toggleView() { ui.userCam = true; if (R.cam.tz > R.minZ() * 1.05) R.look(D.WW / 2, R.minZ()); else { const u = selU(); R.look(u ? u.x + W / R.defaultZ() * .24 : R.cam.x, R.defaultZ()); } }

  /* ---------- touch and mouse: one finger slides the view, two fingers pinch, a tap acts ---------- */
  const ptr = new Map(); let gest = null;
  cv.addEventListener('pointerdown', e => {
    A.init(); if (screen !== 'battle' || paused || !B) return; $('shellPop').hidden = true;
    try { cv.setPointerCapture(e.pointerId); } catch (_) {}
    ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptr.size === 2) { const [a, b] = [...ptr.values()]; gest = { k: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, z: R.cam.z, cx: R.cam.x }; }
    else if (ptr.size === 1) gest = { k: 'tap', x: e.clientX, y: e.clientY, cx: R.cam.x };
  });
  cv.addEventListener('pointermove', e => {
    const p = ptr.get(e.pointerId); if (!p || !gest || !B) return;
    if (e.pointerType === 'mouse' && e.buttons === 0) { ptr.delete(e.pointerId); gest = null; return; }
    p.x = e.clientX; p.y = e.clientY;
    if (gest.k === 'pinch' && ptr.size >= 2) {
      const [a, b] = [...ptr.values()], d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2;
      const z = gest.z * d / Math.max(20, gest.d); ui.userCam = true; R.look(gest.cx - (mx - gest.mx) / z, z, true); return;
    }
    const dx = e.clientX - gest.x;
    if (gest.k === 'tap' && Math.hypot(dx, e.clientY - gest.y) > 9) gest.k = 'pan';
    if (gest.k === 'pan') { ui.userCam = true; R.look(gest.cx - dx / R.cam.z, 0, true); }
  });
  function up(e) {
    const had = ptr.delete(e.pointerId); if (!had || !B) { if (!ptr.size) gest = null; return; }
    if (gest && gest.k === 'tap' && screen === 'battle' && !paused) tap(gest.x, gest.y);
    if (!ptr.size) gest = null; else if (gest && gest.k === 'pinch') gest = { k: 'done' };
  }
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
  function tap(sx, sy) {
    const mm = R.minimapHit(sx, sy, ui.top); if (mm != null) { ui.userCam = true; R.look(mm); return; }
    const wx = R.wx(sx), wy = R.wy(sy), my = B.phase === 'player';
    if (B.phase === 'enemy') { boost = true; return; }                // a tap hurries the enemy's turn along
    let hit = null, hd = Math.max(40, 30 / R.cam.z);
    for (const u of S.mine(B)) { const d = Math.hypot(u.x - wx, S.uy(B, u) - wy); if (d < hd) { hd = d; hit = u; } }
    if (ui.deploy && my) {
      let best = -1, bd = 60; B.slots.forEach((s, i) => { const d = Math.abs(s.x - wx); if (!s.u && d < bd) { bd = d; best = i; } });
      if (best >= 0) { const id = S.deploy(B, ui.deploy, best); if (id) { A.sfx('deploy'); ui.deploy = null; select(id); writeSave(); } else A.sfx('deny'); }
      else { ui.deploy = null; refresh(); }
      return;
    }
    if (ui.pick && my) {
      const [kind, k] = ui.pick.split(':'); let ok = false;
      if (kind === 'trap') ok = S.place(B, k, D.TRAPS[k].onTank ? (hit ? hit.id : -1) : wx);
      else ok = S.call(B, k, Math.max(0, Math.min(D.WW, wx)));
      if (ok) { A.sfx('deploy'); cancelPick(); writeSave(); } else { A.sfx('deny'); toast(kind === 'trap' && D.TRAPS[k].onTank ? 'Tap one of your own tanks.' : 'That spot will not work. Try another.'); }
      refresh(); return;
    }
    if (hit) { tick(); select(hit.id); return; }
    const u = selU();                                      // tap the battlefield: the gun swings to point there
    if (u && !u.fired && my && sy > ui.top) {
      tick(); const st = B.load[u.type]; ui.userCam = false;
      if (B.diff === 0 && wx > u.x + 40) {                    // Easy: tap the ground and the crew works out the shot to land there
        const tx = Math.min(D.WW, wx), sol = S.solve(B, u.x, S.uy(B, u) - 6, tx, S.gy(B, tx), 1, st.vmax, st.grav, false);
        if (sol.miss < 80) setAim(sol.ang, sol.v / st.vmax * 100); else { setAim(45, 100); toast('That is beyond this tank\'s reach.'); }
      } else setAim(Math.atan2(S.uy(B, u) - 6 - wy, wx - u.x) * 180 / Math.PI, ui.aim.pow);
      tut.ang = tut.pow = 1; refresh();
    }
  }
  cv.addEventListener('pointermove', e => { if (ui.pick && B && e.pointerType === 'mouse') ui.pickX = R.wx(e.clientX); });
  cv.addEventListener('wheel', e => {
    if (screen !== 'battle' || paused) return; e.preventDefault(); ui.userCam = true;
    if (e.ctrlKey || Math.abs(e.deltaY) > Math.abs(e.deltaX)) { const z = R.cam.z * Math.exp(-e.deltaY * (e.ctrlKey ? .012 : .0025)), wx = R.wx(e.clientX); R.look(R.cam.x, z, true); R.look(R.cam.x + (wx - R.wx(e.clientX)), 0, true); }
    else R.look(R.cam.x + e.deltaX / R.cam.z, 0, true);
  }, { passive: false });
  addEventListener('gesturestart', e => e.preventDefault());

  /* ---------- buttons and keys ---------- */
  let nudT = 0, nudI = 0;
  function nudge(n, d) { if (!ui.aim) return; ui.userCam = false; n === 'ang' ? setAim(ui.aim.ang + d, ui.aim.pow) : setAim(ui.aim.ang, ui.aim.pow + d); }
  for (const b of document.querySelectorAll('.nud button')) {
    const n = b.dataset.n, d = +b.dataset.d, stop = () => { clearTimeout(nudT); clearInterval(nudI); };
    b.addEventListener('pointerdown', e => { e.preventDefault(); A.init(); stop(); nudge(n, d); tick(); nudT = setTimeout(() => { nudI = setInterval(() => nudge(n, d), 60); }, 350); });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, stop);
  }
  const on = (id, fn) => { $(id).onclick = () => { A.init(); tick(); fn(); }; };
  on('bFire', fire); on('bSkip', skipTurn); on('bView', toggleView); on('bNextB', () => { const nb = D.MISSIONS[doneCount()]; if (nb) { brief = { mid: nb.id, diff: brief.diff, from: 'menu' }; show('brief'); } });
  on('bAbil', () => { const u = selU(); if (!u || u.fired || u.cd > 0) return; ui.special = !ui.special; cancelPick(); if (ui.special) toast(D.TANKS[u.type].abn + ': ' + D.ABIL[D.TANKS[u.type].ab].d); refresh(); });
  const openSupply = () => { if (B.phase !== 'player') return; holdTurn(); ui.deploy = null; cancelPick(); $('shellPop').hidden = true; buildSupply(); $('shSupply').classList.add('on'); refresh(); $('shSupply').firstElementChild.scrollTop = 0; };
  on('bSupply', () => openSupply(false)); on('bShell', () => { if (B && B.phase === 'player') shellPop(); });
  on('bSupClose', () => $('shSupply').classList.remove('on'));
  $('shSupply').addEventListener('pointerdown', e => { if (e.target === $('shSupply')) $('shSupply').classList.remove('on'); });
  on('bPause', () => pause(!paused)); on('bResume', () => pause(false));
  on('bMenu', leaveBattle);
  on('bRestart', () => { const mid = B.mid, df = B.diff; paused = false; $('ovPause').classList.remove('on'); if (mid === 'train') return startTraining(); B = null; save.battle = null; startBattle(mid, df); });
  for (const id of ['bHub1', 'bHub2']) on(id, () => { writeSave(); if (window.ONLINE) ONLINE.exit(); });
  /* Send feedback: the hub draws the whole form. Only offered when the hub provides it. */
  const canFb = () => !!(window.ONLINE && window.Hub && typeof Hub.openFeedback === 'function');
  for (const id of ['bFb1', 'bFb2']) on(id, async () => {
    if (!canFb()) return; if (screen === 'battle') pause(true);
    try { if (await Hub.openFeedback('tankassault')) toast('Thank you. Your feedback was sent.'); } catch (e) { toast('Could not open feedback just now.'); }
  });
  on('bContinue', () => { if (!save.battle) return show('menu'); B = S.unpack(JSON.parse(JSON.stringify(save.battle))); if (!B.looks) B.looks = {}; enterBattle(false); });
  on('bCampaign', () => show('map')); on('bTrain', startTraining); on('hintBtn', () => { if (tr && B) trainGo(tr.step + 1); }); on('bGarage', () => { const sq = squad(); if (!owned(garSel)) garSel = sq[0]; garEra = D.TANKS[garSel].era; show('garage'); });
  on('bWeekly', () => { brief = { mid: 'wk' + D.weekNow(), diff: 1, from: 'menu' }; show('brief'); });
  on('bBriefBack', () => show(brief.from || 'map'));
  on('bStart', () => { save.battle = null; startBattle(brief.mid, brief.diff); });
  on('bEndGarage', () => { B = null; $('bGarage').onclick(); }); on('bEndMenu', () => { B = null; show('menu'); });
  for (const b of document.querySelectorAll('[data-go]')) b.onclick = () => { A.init(); tick(); show(b.dataset.go); };
  on('bHelp1', () => $('ovHelp').classList.add('on')); on('bHelp2', () => $('ovHelp').classList.add('on'));
  on('bHelpClose', () => $('ovHelp').classList.remove('on'));
  on('bSet1', () => { buildSet(); $('ovSet').classList.add('on'); }); on('bSet2', () => { buildSet(); $('ovSet').classList.add('on'); });
  on('bSetClose', () => { $('ovSet').classList.remove('on'); persist(); });
  on('tSfx', () => { save.set.sfx = !save.set.sfx; buildSet(); }); on('tMusic', () => { save.set.music = !save.set.music; buildSet(); }); on('tFast', () => { save.set.fast = !save.set.fast; buildSet(); });

  addEventListener('keydown', e => {
    A.init(); const c = e.code;
    if (c === 'Escape' || c === 'KeyP') {
      if ($('ovHelp').classList.contains('on')) return $('ovHelp').classList.remove('on');
      if ($('ovSet').classList.contains('on')) return $('ovSet').classList.remove('on');
      if ($('shSupply').classList.contains('on')) return $('shSupply').classList.remove('on');
      if (ui.deploy || ui.pick) { ui.deploy = null; cancelPick(); return refresh(); }
      if (screen === 'battle') pause(!paused); return;
    }
    if (screen !== 'battle' || paused || !B || $('shSupply').classList.contains('on')) return;
    const k = e.shiftKey ? 5 : 1;
    if (c === 'ArrowLeft') nudge('ang', k); else if (c === 'ArrowRight') nudge('ang', -k); else if (c === 'ArrowUp') nudge('pow', k); else if (c === 'ArrowDown') nudge('pow', -k);
    else if (c === 'Space' || c === 'Enter') { if (!e.repeat) fire(); }
    else if (c === 'Tab') { const m = S.mine(B), i = m.findIndex(u => u.id === ui.sel); if (m.length) select(m[(i + 1) % m.length].id); }
    else if (c === 'KeyS') $('bSupply').click(); else if (c === 'KeyV') toggleView(); else if (c === 'KeyE') skipTurn(); else if (c === 'KeyQ') $('bAbil').click();
    else if (/^Digit[1-9]$/.test(c)) { const sk = D.SHELL_ORDER[+c.slice(5) - 1]; if (sk === 'std' || B.stock[sk] > 0) { ui.shell = sk; ui.special = false; refresh(); } }
    else return;
    e.preventDefault();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (screen === 'battle') pause(true); else persist(); A.suspend(true); } else A.suspend(false); });
  addEventListener('pagehide', () => writeSave());

  /* ---------- what the battle reports back ---------- */
  function onEvent(e) {
    R.event(B, e);
    const t = e.t;
    if (t === 'fire') A.sfx('shot', e.small ? .45 : e.big ? 1.2 : .9); else if (t === 'boom') A.sfx('boom', Math.min(1.4, e.r / 40)); else if (t === 'hit') A.sfx('hit');
    else if (t === 'bomb' || t === 'incoming') A.sfx('bomb'); else if (t === 'leak') { A.sfx('leak'); refresh(); }
    else if (t === 'wave') { const M = D.mission(B.mid), last = e.n === M.waves.length; banner(last && M.boss ? D.ENEMIES[M.boss].name : `Wave ${e.n} of ${M.waves.length}`, last ? (M.boss ? 'Final wave' : 'Final wave · +$' + e.bonus) : '+$' + e.bonus + ' supply bonus'); A.sfx('wave'); }
    else if (t === 'die' && e.side === 0) { toast('We lost a tank.'); flash(); }
    else if (t === 'round' || t === 'enemyturn') { autoHold = false; streak = 0; boost = false; }
    if (t === 'leak') flash();
    if (t === 'hit' && e.side === 1 && e.direct) { freeze = .07; A.sfx('clang'); }
    if (t === 'die' && e.side === 1) {
      const by = e.by ? S.unit(B, e.by) : null; if (by && !tr) save.vet[by.type] = (save.vet[by.type] || 0) + 1;
      streak++; if (streak >= 2) { banner(['', '', 'Double!', 'Triple!', 'Four in a row!', 'Unstoppable!'][Math.min(5, streak)], streak >= 3 ? 'Fine shooting' : ''); A.sfx('streak', streak); B.score += 25 * streak; }
      if (e.boss) banner(D.ENEMIES[e.type].name + ' destroyed');
      if (e.boss || !S.enemies(B).length) slow = e.boss ? 1.4 : .7;                     // the last one falls in slow motion
    }
    if (t === 'fire' && e.side === 0 && !e.small && Math.random() < .12) R.text(e.x, e.y - 26, CREW[Math.floor(Math.random() * CREW.length)], '#e8e0c8');
    if (shot && t === 'hit' && e.side === 1) shot.hit = 1; if (shot && t === 'boom' && e.side === 0) shot.x = e.x;
  }
  const CREW = ['On the way!', 'Shot out!', 'Firing!', 'Send it!', 'Away!'];
  let flashT = 0;
  function flash() { const f = $('flash'); f.classList.add('on'); clearTimeout(flashT); flashT = setTimeout(() => f.classList.remove('on'), 120); }
  function stepBattle(dt) {
    if (freeze > 0) { freeze -= dt; dt = 0; } if (slow > 0) slow -= dt;
    const busy = S.busy(B), speed = (B.phase === 'enemy' ? (save.set.fast || boost ? 2.8 : 1.5) : 1.15) * (slow > 0 ? .3 : 1);
    if (busy) { acc += dt * 60 * speed; let n = Math.min(12, Math.floor(acc)); acc -= n; while (n-- > 0 && S.busy(B)) S.step(B); }
    if (B.ev.length) { const evs = B.ev; B.ev = []; for (const e of evs) onEvent(e); refresh(); }
    const now = S.busy(B);
    if (lastBusy && !now && B.phase === 'player' && shot) {       // Easy and the guided battle say how a miss missed
      if (!shot.hit && shot.x != null && (B.diff === 0 || guided())) {
        const en = S.enemies(B).filter(e => !e.fly); if (en.length) { const n = en.reduce((a, b) => Math.abs(b.x - shot.x) < Math.abs(a.x - shot.x) ? b : a), d = shot.x - n.x, near = Math.abs(d) < 45;
          toast((near ? 'So close! ' : '') + (d < 0 ? 'That fell short. Add a little power.' : 'That went long. Take off a little power.')); R.text(shot.x, S.gy(B, Math.max(0, Math.min(D.WW, shot.x))) - 26, d < 0 ? 'Short' : 'Long', '#ffe6a8'); }
      }
      shot = null;
    }
    if (lastBusy && !now && B.phase === 'player') { ui.userCam = false; reinforce(); pickNext(); writeSave(); maybeAuto(); refresh(); frameView(true); }
    if (tr) trainTick(); if (!B || B.done) return;
    if (autoAt && B.phase === 'player' && performance.now() > autoAt) endTurn();
    if (!lastBusy && now) refresh();
    lastBusy = now;
    if (now) {                                           // keep the action in view
      const sh = B.shells.find(s => !s.sky) || B.shells[0];
      if (sh) R.look(sh.x); else if (B.phase === 'enemy') { const en = S.enemies(B); if (en.length) R.look(Math.min(...en.map(u => u.x)) - 40); }
    }
    if ((B.phase === 'won' || B.phase === 'lost') && !B.done) { if (!endAt) endAt = performance.now() + (B.phase === 'won' ? 1500 : 1900); else if (performance.now() > endAt) finishBattle(); }
    const en = S.enemies(B); A.heat(en.length ? Math.max(1 - (Math.min(...en.map(u => u.x)) - 500) / 800, 1 - B.line / B.lineMax, en.length / 12) : .1);
  }

  /* ---------- loop ---------- */
  let last = performance.now();
  function frame(t) {
    const dt = Math.min(.05, (t - last) / 1000); last = t;
    try {
      if (B) {
        if (screen === 'battle' && !paused) stepBattle(dt);
        R.draw(g, B, ui, paused ? 0 : dt, t / 1000);
      } else if (demo) {
        R.look(420 + Math.sin(t / 9000) * 160);
        R.draw(g, demo, { top: -200 }, dt, t / 1000);
      }
    } catch (err) { if (!frame.warned) { frame.warned = 1; console.error(err); } }   // one bad frame must never freeze the game
    requestAnimationFrame(frame);
  }

  /* ---------- boot ---------- */
  (async () => {
    resize();
    let s = null;
    if (window.ONLINE) s = await ONLINE.boot();
    else { try { s = JSON.parse(localStorage.getItem(LOCAL_KEY)); } catch (e) {} }
    save = normalize(s); buildSet(); brief.diff = save.set.diff != null ? save.set.diff : 0;       // new players start on Easy
    for (const id of ['bFb1', 'bFb2']) $(id).hidden = !canFb();
    show('menu'); requestAnimationFrame(frame);
  })();
})();
