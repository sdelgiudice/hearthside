'use strict';
/* ============ Tank Assault: the game ============
   Menus, campaign map, garage, battle controls (touch, trackpad, keyboard), saving and the hub hooks.
   The battle rules are in sim.js, the drawing in render.js, the numbers in data.js. */
(function () {
  const D = TA.D, S = TA.Sim, R = TA.R, A = TA.A;
  const $ = id => document.getElementById(id);
  const cv = $('cv'), g = cv.getContext('2d');
  const LOCAL_KEY = 'tankassault-save';
  let W = 0, H = 0, DPR = 1, safeTop = 0, barSeen = 0;
  let save = fresh(), B = null, demo = null, screen = 'menu', paused = false, endAt = 0, acc = 0, lastBusy = false, hintOn = false;
  const ui = { sel: 0, aim: null, drag: null, deploy: null, top: 50, shell: 'std' };
  let brief = { mid: 'm1', diff: 1 }, helpBack = 'menu', setBack = 'menu', garSel = 'badger', tut = { ang: 0, pow: 0 }, shot = null;

  /* ---------- save ---------- */
  function fresh() { return { v: 1, earned: 0, tanks: {}, missions: {}, kills: 0, weekly: {}, set: { sfx: true, music: true, fast: false }, battle: null, battleAt: 0, tut: 0 }; }
  function normalize(s) {
    const f = fresh(); s = Object.assign(f, s || {});
    s.set = Object.assign({ sfx: true, music: true, fast: false }, s.set || {});
    for (const t of D.TANK_ORDER) { const r = s.tanks[t] || {}; s.tanks[t] = { era: r.era === 2 ? 2 : 1, a: Math.min(3, r.a | 0), b: Math.min(3, r.b | 0) }; }
    if (s.battle && (!s.battle.h || !D.mission(s.battle.mid))) s.battle = null;
    return s;
  }
  const parts = () => Math.max(0, save.earned - D.TANK_ORDER.reduce((n, t) => n + D.spent(save.tanks[t]), 0));
  const doneCount = () => D.MISSIONS.filter(m => save.missions[m.id] && save.missions[m.id].s > 0).length;
  const totalStars = () => D.MISSIONS.reduce((n, m) => n + ((save.missions[m.id] || {}).s || 0), 0);
  const owned = t => doneCount() >= D.TANKS[t].unlock;
  const era2 = () => doneCount() >= 5;
  const tname = (t, short) => { const m = D.model(t, B && B.load[t] ? B.load[t].era : save.tanks[t].era); return short ? m.short : m.name; };
  function persist() { if (window.ONLINE) ONLINE.save(save); else try { localStorage.setItem(LOCAL_KEY, JSON.stringify(save)); } catch (e) {} }
  /* Save everything, including the battle exactly as it will stand once the shot in the air has landed. */
  function writeSave() {
    if (B && !B.done) {
      let o = S.pack(B);
      if (S.busy(B)) { const c = S.unpack(JSON.parse(JSON.stringify(o))); S.settle(c); o = S.pack(c); }
      o.shells = []; save.battle = o; save.battleAt = Date.now();
    }
    persist();
  }
  window.writeSave = writeSave;
  TA.peek = { get B() { return B; }, get save() { return save; }, get ui() { return ui; } };   // for testing from the console

  /* ---------- layout ---------- */
  function resize() {
    DPR = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    document.body.classList.toggle('port', H > W); document.body.classList.toggle('land', H <= W);
    safeTop = parseFloat(getComputedStyle($('safe')).paddingTop) || 0; ui.top = safeTop + (H > W ? 76 : 44);
    const barH = screen === 'battle' ? $('bar').offsetHeight : 0;
    R.resize(W, H, DPR, barH);
    $('hint').style.bottom = (barH + 10) + 'px';
    $('bView').hidden = R.defaultZ() <= R.minZ() * 1.05;
  }
  addEventListener('resize', resize);

  function show(name) {
    screen = name;
    for (const id of ['ovMenu', 'ovMap', 'ovBrief', 'ovGarage', 'ovPause', 'ovSet', 'ovHelp', 'ovEnd']) $(id).classList.remove('on');
    $('shSupply').classList.remove('on');
    const ov = { menu: 'ovMenu', map: 'ovMap', brief: 'ovBrief', garage: 'ovGarage', end: 'ovEnd', help: 'ovHelp', set: 'ovSet' }[name];
    if (ov) $(ov).classList.add('on');
    const inB = name === 'battle';
    $('hud').hidden = !inB; $('bar').hidden = !inB; if (!inB) $('hint').hidden = true;
    if (name === 'menu') buildMenu(); if (name === 'map') buildMap(); if (name === 'garage') buildGarage(); if (name === 'brief') buildBrief(); if (name === 'set') buildSet();
    if (!inB && name !== 'end') { A.music('menu'); if (window.ONLINE) ONLINE.setStatus('Tank Assault · ' + (name === 'garage' ? 'in the garage' : 'at headquarters')); }
    resize();
  }
  let toastT = 0;
  function toast(s) { const t = $('toast'); t.textContent = s; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2200); }
  let banT = 0;
  function banner(a, b) { const t = $('banner'); t.innerHTML = ''; t.append(a); if (b) { const s = document.createElement('small'); s.textContent = b; t.append(s); } t.classList.add('on'); clearTimeout(banT); banT = setTimeout(() => t.classList.remove('on'), 1900); }
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

  /* ---------- menus ---------- */
  function buildMenu() {
    const st = totalStars(), b = save.battle;
    $('bContinue').hidden = !b;
    if (b) { const M = D.mission(b.mid); $('bContinue').textContent = 'Continue: ' + M.name; }
    $('bCampaign').classList.toggle('primary', !b);
    $('menuSub').textContent = st ? `★ ${st} of ${D.MISSIONS.length * 3} · ${save.kills.toLocaleString()} destroyed` : 'Dig in on the ridge and turn back the Dominion.';
    const w = D.weekNow(), wb = save.weekly[w];
    $('bWeekly').textContent = wb ? `Weekly battle · best ${wb.toLocaleString()}` : 'Weekly battle';
    $('bWeekly').disabled = doneCount() < 1;
    if (!demo || demo.mid !== demoMid()) makeDemo();
  }
  const demoMid = () => D.MISSIONS[Math.min(D.MISSIONS.length - 1, doneCount())].id;
  function makeDemo() {
    const load = {}; for (const t of D.TANK_ORDER) load[t] = save.tanks[t];
    demo = S.create({ mid: demoMid(), diff: 0, seed: 7, load }); demo.cash = 9999; demo.wind = 6;
    D.TANK_ORDER.filter(owned).slice(0, 3).forEach((t, i) => { const id = S.deploy(demo, t, i + 1); const u = S.unit(demo, id); if (u) u.ang = 30 + i * 9; });
    demo.ev = []; R.setBattle(demo); R.look(420, R.defaultZ() * 1.15, true);
  }
  /* The campaign map: a painted sheet with a route winding from battle to battle. */
  const NODE = [[.26, .08], [.7, .15], [.34, .24], [.72, .32], [.48, .41], [.25, .58], [.68, .66], [.33, .76], [.72, .84], [.48, .93]];
  function buildMap() {
    const L = $('mapList'); L.innerHTML = ''; $('mapParts').textContent = '⚙ ' + parts();
    const dn = doneCount(), w = Math.min(L.clientWidth - 28, 640), wide = w > 520, h = Math.round(wide ? w * .68 : w * 2.2);
    const box = el('div', 'map'); box.style.width = w + 'px'; box.style.height = h + 'px';
    const c = document.createElement('canvas'); box.append(c);
    const pos = NODE.map(([x, y]) => wide ? [(.05 + y * .92) * w, (.2 + (1 - x) * .58) * h] : [x * w, y * h]);
    for (const era of [1, 2]) { const t = el('div', 'maptitle', D.ERAS[era]); const p = pos[era === 1 ? 0 : 5]; if (wide) { t.style.left = (era === 1 ? 2 : 52) + '%'; t.style.top = '3%'; } else { t.style.left = '4%'; t.style.top = (era === 1 ? .6 : 50.6) + '%'; } box.append(t); }
    D.MISSIONS.forEach((M, i) => {
      const rec = save.missions[M.id] || {}, open = M.idx <= dn, b = el('button', 'node' + (M.boss ? ' boss' : '') + (open ? '' : ' shut') + (M.idx === dn ? ' next' : ''));
      b.style.left = pos[i][0] + 'px'; b.style.top = pos[i][1] + 'px'; b.disabled = !open;
      b.append(el('b', null, open ? String(i + 1) : '🔒'));
      const lab = el('span', 'lab'); lab.append(el('i', null, M.name), el('u', null, open ? '★'.repeat(rec.s || 0) + '☆'.repeat(3 - (rec.s || 0)) : '')); b.append(lab);
      b.onclick = () => { A.sfx('click'); brief = { mid: M.id, diff: brief.diff, from: 'map' }; show('brief'); };
      box.append(b);
    });
    L.append(box);
    requestAnimationFrame(() => {
      const dpr = Math.min(2, devicePixelRatio || 1); c.width = w * dpr; c.height = h * dpr; const q = c.getContext('2d'); q.setTransform(dpr, 0, 0, dpr, 0, 0);
      const r = D.rng(41), bg = q.createLinearGradient(0, 0, wide ? w : 0, wide ? 0 : h); bg.addColorStop(0, '#cdbb8c'); bg.addColorStop(.46, '#c6b283'); bg.addColorStop(.54, '#b9b0a0'); bg.addColorStop(1, '#a9a9a2');
      q.fillStyle = bg; q.fillRect(0, 0, w, h);
      for (let i = 0; i < 70; i++) { q.fillStyle = `rgba(${r() < .5 ? '90,70,40' : '255,245,210'},${.03 + r() * .05})`; q.beginPath(); q.ellipse(r() * w, r() * h, 20 + r() * 60, 10 + r() * 30, r() * 3, 0, 7); q.fill(); }
      q.strokeStyle = 'rgba(70,90,110,.55)'; q.lineWidth = 5; q.lineCap = 'round'; q.beginPath();            // the river between the two wars
      for (let k = 0; k <= 20; k++) { const t = k / 20, a = (wide ? w : h) * (.5 + .018 * Math.sin(t * 9)), bb = (wide ? h : w) * t; k ? q.lineTo(wide ? a : bb, wide ? bb : a) : q.moveTo(wide ? a : bb, wide ? bb : a); } q.stroke();
      q.strokeStyle = 'rgba(80,62,36,.5)'; q.lineWidth = 1.3;
      for (let i = 0; i < 46; i++) { const x = r() * w, y = r() * h; if (pos.some(p => Math.hypot(p[0] - x, p[1] - y) < 46)) continue; if (i % 3 === 0) { q.beginPath(); q.moveTo(x - 9, y + 4); q.lineTo(x, y - 7); q.lineTo(x + 9, y + 4); q.moveTo(x + 4, y + 4); q.lineTo(x + 11, y - 3); q.lineTo(x + 18, y + 4); q.stroke(); } else { q.fillStyle = 'rgba(70,84,50,.5)'; q.beginPath(); q.arc(x, y, 4, 0, 7); q.arc(x + 6, y + 2, 3.4, 0, 7); q.fill(); } }
      for (let i = 0; i < pos.length - 1; i++) {                                                             // the route
        const a = pos[i], b = pos[i + 1], mx = (a[0] + b[0]) / 2 + (b[1] - a[1]) * .18, my = (a[1] + b[1]) / 2 - (b[0] - a[0]) * .18, done = i < dn;
        q.strokeStyle = done ? '#8a2f22' : 'rgba(60,46,28,.55)'; q.lineWidth = done ? 4 : 3; q.setLineDash(done ? [] : [3, 9]); q.beginPath(); q.moveTo(a[0], a[1]); q.quadraticCurveTo(mx, my, b[0], b[1]); q.stroke();
      }
      q.setLineDash([]); const vg = q.createRadialGradient(w / 2, h / 2, Math.min(w, h) * .3, w / 2, h / 2, Math.max(w, h) * .75); vg.addColorStop(0, 'rgba(60,40,20,0)'); vg.addColorStop(1, 'rgba(60,40,20,.4)'); q.fillStyle = vg; q.fillRect(0, 0, w, h);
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
    D.DIFFS.forEach((n, i) => { const b = el('button', i === brief.diff ? 'on' : '', n); b.onclick = () => { A.sfx('click'); brief.diff = i; buildBrief(); }; sg.append(b); });
    if (M.weekly) $('brInfo').textContent = `${M.waves.length} waves on Normal, with loaner tanks. Your best score this week goes on the family board${save.weekly[M.week] ? ' (yours: ' + save.weekly[M.week].toLocaleString() + ')' : ''}. A new battlefield arrives every Monday.`;
    else $('brInfo').textContent = `${M.waves.length} waves · reward ⚙ ${Math.round(M.parts * D.DIFF[brief.diff].parts)} parts. ` + ['Easy shows the whole path of your shot and where it will land, and tells you how to adjust after a miss.', 'Normal shows about half the path of your shot.', 'Hard shows only the start of the shot, with stronger wind and a tougher enemy.'][brief.diff];
    $('bStart').textContent = save.battle ? 'Start battle (replaces your saved one)' : 'Start battle';
  }
  /* The garage: pick a tank, see it large, read what it really was, and spend parts on it. */
  function buildGarage() {
    const L = $('garList'); L.innerHTML = ''; $('garParts').textContent = '⚙ ' + parts();
    const p = parts(), tabs = el('div', 'gtabs');
    for (const t of D.TANK_ORDER) {
      const b = el('button', 'gtab' + (t === garSel ? ' on' : '') + (owned(t) ? '' : ' shut')), c = document.createElement('canvas');
      b.append(c, el('span', null, owned(t) ? tname(t, 1) : '🔒')); b.onclick = () => { A.sfx('click'); garSel = t; buildGarage(); };
      tabs.append(b); requestAnimationFrame(() => R.icon(c, t, 0, save.tanks[t]));
    }
    L.append(tabs);
    const t = garSel, T = D.TANKS[t], rec = save.tanks[t], st = D.stats(t, rec), has = owned(t), m = D.model(t, rec.era), nx = T.models[1];
    const box = el('div', 'tank' + (has ? '' : ' locked')), show = document.createElement('canvas'); show.className = 'showcase';
    box.append(show); requestAnimationFrame(() => R.showcase(show, t, rec));
    box.append(el('h2', null, m.name), el('p', 'from', `${T.role} · ${m.from}, ${m.year}`), el('p', 'fact', m.fact));
    if (!has) box.append(el('p', 'dim', `Joins your garage after battle ${T.unlock}.`));
    else {
      const s = el('div', 'stats');
      for (const [k, v] of [['Health', st.hp], ['Damage', Math.round(st.dmg) + (st.shots > 1 ? ' ×' + st.shots : '')], ['Blast', st.blast], ['Reach', Math.round(st.vmax * st.vmax / D.G / st.grav)], ['Deploy', '$' + T.cost]]) { const sp = el('span', null, k + ' '); sp.append(el('b', null, String(v))); s.append(sp); }
      box.append(s);
      const ps = el('div', 'paths');
      T.paths.forEach((P, pi) => {
        const k = pi ? 'b' : 'a', ok = pi ? 'a' : 'b', col = el('div', 'path'); col.append(el('h3', null, P.n));
        P.tiers.forEach((ti, i) => {
          const own = rec[k] > i, next = rec[k] === i, blocked = i >= 1 && rec[ok] > 1, cost = D.TIER_COST[i];
          const b = el('button', 'tier' + (own ? ' own' : next && !blocked ? ' buy' : ''));
          if (!own) b.append(el('em', null, blocked ? '—' : '⚙ ' + cost));
          b.append(document.createTextNode(ti.n), el('small', null, blocked && !own ? 'Other path chosen' : ti.d));
          b.disabled = own || !next || blocked || p < cost;
          b.onclick = () => { rec[k]++; A.sfx('deploy'); persist(); buildGarage(); };
          col.append(b);
        });
        ps.append(col);
      });
      box.append(ps);
      const ft = el('div', 'tfoot');
      if (rec.era < 2) { const b = el('button', 'refit', era2() ? `Refit to the ${nx.name} (${nx.year}) · ⚙ ${D.ERA_COST}` : `Beat The Juggernaut to unlock the ${nx.name}`); b.disabled = !era2() || p < D.ERA_COST; b.onclick = () => { rec.era = 2; A.sfx('deploy'); persist(); buildGarage(); toast(`Refitted: the ${nx.name} is tougher, hits harder and reaches further.`); }; ft.append(b); }
      if (rec.a || rec.b) { const b = el('button', null, 'Refund upgrades'); b.onclick = () => { rec.a = 0; rec.b = 0; A.sfx('cash'); persist(); buildGarage(); }; ft.append(b); }
      if (ft.children.length) box.append(ft);
    }
    L.append(box);
  }
  function buildSet() {
    $('tSfx').textContent = 'Sound effects: ' + (save.set.sfx ? 'On' : 'Off'); $('tMusic').textContent = 'Music: ' + (save.set.music ? 'On' : 'Off'); $('tFast').textContent = 'Fast enemy turns: ' + (save.set.fast ? 'On' : 'Off');
    A.on.sfx = save.set.sfx; A.on.music = save.set.music; A.apply(); $('bFast').classList.toggle('on', !!save.set.fast);
  }

  /* ---------- battle: start, resume, finish ---------- */
  function startBattle(mid, diff) {
    const M = D.mission(mid), load = {};
    for (const t of D.TANK_ORDER) { if (M.weekly) load[t] = D.LOANER; else if (owned(t)) load[t] = save.tanks[t]; }
    B = S.create({ mid, diff: M.weekly ? 1 : diff, seed: M.weekly ? M.week * 101 + 7 : (Math.random() * 2147483647) | 0, load });
    enterBattle(true);
  }
  function enterBattle(isNew) {
    demo = null; paused = false; endAt = 0; acc = 0; lastBusy = false; B.ev = [];
    ui.sel = 0; ui.aim = null; ui.drag = null; ui.deploy = null; ui.shell = 'std'; tut = { ang: 0, pow: 0 }; shot = null;
    const M = D.mission(B.mid);
    show('battle'); R.setBattle(B); R.look(380, R.defaultZ(), true);
    A.music('battle', M.era);
    if (window.ONLINE) ONLINE.setStatus('Tank Assault · ' + (M.weekly ? 'weekly battle' : M.name));
    if (B.phase === 'won' || B.phase === 'lost') { finishBattle(); return; }
    pickNext(); refresh();
    if (isNew) { banner(M.name, `Wave 1 of ${M.waves.length}`); A.sfx('wave'); writeSave(); }
    else banner('Welcome back', `Wave ${B.wave + 1} of ${M.waves.length}`);
  }
  function finishBattle() {
    const M = D.mission(B.mid), won = B.phase === 'won', stars = S.stars(B); let got = 0, unlock = '', boss = null;
    save.kills += B.kills;
    if (M.weekly) {
      if (B.score > (save.weekly[M.week] || 0)) save.weekly[M.week] = B.score;
      for (const k in save.weekly) if (+k < M.week - 8) delete save.weekly[k];
      got = Math.min(120, Math.floor(B.score / 60));
    } else {
      const rec = save.missions[M.id] || (save.missions[M.id] = { s: 0, d: 0, b: 0 });
      if (won) {
        got = Math.round(M.parts * D.DIFF[B.diff].parts) + Math.max(0, stars - rec.s) * 15;
        if (!rec.s) { if (M.unlockTank) unlock = `New tank: the ${D.TANKS[M.unlockTank].models[0].name} has joined your garage.`; if (M.idx === 4) unlock += ' Wartime refits are now open in the garage: Sherman, Priest, SU-85 and Churchill.'; }
        if (M.boss && rec.d < B.diff + 1) boss = { name: D.ENEMIES[M.boss].name, diff: D.DIFFS[B.diff] };
        rec.s = Math.max(rec.s, stars); rec.d = Math.max(rec.d, B.diff + 1);
      } else got = Math.round(M.parts * .25 * B.wave / M.waves.length);
      rec.b = Math.max(rec.b || 0, B.score);
    }
    save.earned += got; save.battle = null; save.battleAt = Date.now(); B.done = true; persist();
    if (window.ONLINE) ONLINE.event('result', { stars: totalStars(), kills: save.kills, weekly: M.weekly ? { week: M.week, score: save.weekly[M.week] } : null, boss });
    A.music(null); A.sfx(won ? 'win' : 'lose');
    $('endTitle').textContent = won ? 'Victory' : (M.weekly ? 'Overrun' : 'The line broke');
    const es = $('endStars'); es.innerHTML = ''; es.hidden = !!M.weekly || !won;
    if (!M.weekly && won) { es.append(document.createTextNode('★'.repeat(stars))); if (stars < 3) es.append(el('i', null, '★'.repeat(3 - stars))); }
    $('endLine').textContent = `Score ${B.score.toLocaleString()} · ${B.kills} destroyed · ⚙ +${got} parts`;
    $('endSub').textContent = M.weekly ? `Your best this week: ${(save.weekly[M.week] || 0).toLocaleString()}. Play again any time to beat it.` : won ? (stars === 3 ? 'The line never bent.' : stars === 2 ? 'Three stars: let nothing through.' : 'Two stars: keep at least half the line.') : 'Upgrade in the garage, try another mix of tanks, or drop the difficulty.';
    $('endUnlock').textContent = unlock;
    const nx = !M.weekly && won ? D.MISSIONS[M.idx + 1] : null;
    $('bNext').hidden = !nx; $('bRetry').classList.toggle('primary', !nx);
    $('bNext').onclick = () => { brief = { mid: nx.id, diff: brief.diff, from: 'map' }; show('brief'); };
    $('bRetry').onclick = () => { brief = { mid: M.id, diff: B.diff, from: M.weekly ? 'menu' : 'map' }; show('brief'); };
    show('end');
  }
  function leaveBattle() { writeSave(); B = null; paused = false; show('menu'); }
  function pause(v) {
    if (screen !== 'battle' && !paused) return;
    if (v === paused) return; paused = v;
    if (v) { writeSave(); $('banner').classList.remove('on'); $('ovPause').classList.add('on'); $('shSupply').classList.remove('on'); } else $('ovPause').classList.remove('on');
  }

  /* ---------- battle: controls ---------- */
  const selU = () => B && ui.sel ? S.unit(B, ui.sel) : null;
  function select(id) {
    const u = B && S.unit(B, id); if (!u || u.side) return;
    ui.sel = id; ui.aim = { ang: u.ang, pow: u.pow };
    frameView(true);
    refresh();
  }
  /* Point the camera so the selected tank, the nearest enemy it could reach and (on Easy) the landing spot are all in view. */
  function frameView(force) {
    const u = selU(); if (!u || !B) return;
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
    if (!ui.drag) frameView(false);
  }
  function fire() {
    if (!B || B.phase !== 'player' || paused) return;
    const u = selU(); A.init();
    if (!S.mine(B).length && B.cash >= 60) return $('bSupply').click();
    if (u && !u.fired) {
      if (S.fire(B, u.id, ui.aim.ang, ui.aim.pow, ui.shell)) { shot = { hit: 0, x: null }; tut.ang = tut.pow = 1; if (ui.shell !== 'std' && !B.stock[ui.shell]) ui.shell = 'std'; ui.drag = null; refresh(); }
    } else if (S.mine(B).some(m => !m.fired)) pickNext();
    else endTurn();
  }
  function endTurn() {
    if (!B || B.phase !== 'player' || paused) return;
    ui.deploy = null; if (S.end(B)) { A.sfx('treads'); refresh(); }
  }
  function refresh() {
    if (!B || screen !== 'battle') return;
    const M = D.mission(B.mid), u = selU(), my = B.phase === 'player';
    $('hWave').textContent = `Wave ${Math.min(B.wave + 1, M.waves.length)}/${M.waves.length}`;
    $('hLine').firstChild.style.width = (B.line / B.lineMax * 100) + '%'; $('hLine').firstChild.style.background = B.line > B.lineMax / 2 ? '#8fc45a' : B.line > B.lineMax / 4 ? '#e0b040' : '#e06040';
    $('hCash').textContent = '$' + B.cash;
    $('hWind').textContent = B.wind === 0 ? 'Calm' : (B.wind < 0 ? '◀ ' : '') + 'Wind ' + Math.abs(B.wind) + (B.wind > 0 ? ' ▶' : '');
    const C = $('chips'); C.innerHTML = '';
    for (const m of S.mine(B)) {
      const b = el('button', 'chip' + (m.id === ui.sel ? ' sel' : '') + (m.fired ? ' fired' : ''), tname(m.type, 1));
      const i = el('i'), bar = el('u'); bar.style.width = Math.max(0, m.hp / m.hpMax * 100) + '%'; bar.style.background = m.hp > m.hpMax / 2 ? '#8fc45a' : '#e0b040'; i.append(bar); b.append(i);
      b.onclick = () => { A.sfx('click'); select(m.id); }; C.append(b);
    }
    if (ui.aim) { $('vAng').textContent = Math.round(ui.aim.ang) + '°'; $('vPow').textContent = Math.round(ui.aim.pow); $('powFill').style.width = ui.aim.pow + '%'; }
    const canFire = my && u && !u.fired, anyLeft = my && S.mine(B).some(m => !m.fired);
    const f = $('bFire'); f.textContent = !my ? (B.phase === 'enemy' ? 'Enemy turn' : '…') : !S.mine(B).length && B.cash >= 60 ? 'Place a tank' : canFire ? 'Fire' : anyLeft ? 'Next tank' : 'End turn'; f.disabled = !my;
    $('bEnd').hidden = !(my && anyLeft); $('bSupply').disabled = !my;
    for (const b of document.querySelectorAll('.nud button')) b.disabled = !canFire;
    if (ui.shell !== 'std' && !B.stock[ui.shell]) ui.shell = 'std';
    const sh = $('bShell'); sh.textContent = D.SHELLS[ui.shell].short + (ui.shell === 'std' ? '' : ' ×' + B.stock[ui.shell]); sh.disabled = !canFire || !D.SHELL_ORDER.some(k => B.stock[k] > 0);
    if ($('shSupply').classList.contains('on')) buildSupply();
    hints();
    const bh = $('bar').offsetHeight; if (bh !== barSeen) { barSeen = bh; resize(); }      // the bar grows as tanks are added
  }
  /* The first battle is guided: one instruction at a time, with the button to press glowing. */
  const guided = () => !!B && D.mission(B.mid).idx === 0 && !save.tut && !(save.missions.m1 || {}).s;
  function hints() {
    const h = $('hint'), my = B.phase === 'player', u = selU(), mine = S.mine(B), sup = $('shSupply').classList.contains('on'); let s = '', tgt = null;
    if (guided()) {
      if (B.round >= 4 || B.wave >= 2) { save.tut = 1; }
      else if (!my) s = B.phase === 'enemy' ? 'Now the enemy moves and shoots back. Stop them before they reach your command post on the left.' : '';
      else if (ui.deploy) s = 'Tap a glowing dugout to dig your tank in.';
      else if (!mine.length) { if (sup) tgt = '#supDeploy .tile'; else { s = 'Welcome, Commander. Tap Supply to bring up your first tank.'; tgt = '#bSupply'; } }
      else if (sup) s = '';
      else if (u && !u.fired) {
        if (!tut.ang) { s = 'Set the angle. Tap ▲ or ▼, or tap the sky where the gun should point.'; tgt = '#nudAng'; }
        else if (!tut.pow) { s = 'Now the power. Tap − or +. The dotted line shows where the shell will fall.'; tgt = '#nudPow'; }
        else {
          const st = B.load[u.type], reach = st.vmax * st.vmax / D.G / st.grav, near = S.enemies(B).some(e => e.x < u.x + reach);
          s = !near ? 'The enemy is still out of range, far to the right. Take a practice shot: tap Fire.' : B.st.shots ? 'Move the target mark onto the enemy with Angle and Power, then tap Fire.' : 'When the target mark sits on the enemy, tap Fire.'; tgt = '#bFire';
        }
      } else if (mine.some(m => !m.fired)) { s = 'Tap Next tank.'; tgt = '#bFire'; }
      else if (mine.length < 2 && B.cash >= 60) { s = 'You can afford another tank. Tap Supply to place it.'; tgt = '#bSupply'; }
      else { s = 'Every tank has fired. Tap End turn.'; tgt = '#bFire'; }
    } else if (ui.deploy) s = `Tap a glowing dugout to place your ${tname(ui.deploy)}.`;
    else if (my && !mine.length && B.cash >= 60 && !sup) { s = 'Tap Supply to put a tank in a dugout.'; tgt = '#bSupply'; }
    for (const e of document.querySelectorAll('.pulse')) e.classList.remove('pulse');
    if (tgt) { const e = document.querySelector(tgt); if (e) e.classList.add('pulse'); }
    hintOn = !!s; h.textContent = s; h.hidden = !s; h.classList.toggle('guide', guided());
  }
  function buildSupply() {
    $('supCash').textContent = '$' + B.cash;
    const M = D.mission(B.mid), dep = $('supDeploy'), rep = $('supRepair'), shl = $('supShells'); dep.innerHTML = ''; rep.innerHTML = ''; shl.innerHTML = '';
    const free = B.slots.some(s => !s.u);
    for (const t of D.TANK_ORDER) {
      if (!B.load[t]) continue; const T = D.TANKS[t], b = el('button', 'tile'), c = document.createElement('canvas');
      b.append(c, document.createTextNode(tname(t)), el('small', null, T.role), el('em', null, '$' + T.cost)); b.disabled = !free || B.cash < T.cost;
      b.onclick = () => { A.sfx('click'); ui.deploy = t; $('shSupply').classList.remove('on'); R.look(320); refresh(); };
      dep.append(b); requestAnimationFrame(() => R.icon(c, t, 0, M.weekly ? D.LOANER : save.tanks[t]));
    }
    if (!free) dep.append(el('p', 'dim', 'Every dugout is taken.'));
    const hurt = S.mine(B).filter(u => u.hp < u.hpMax);
    for (const u of hurt) { const c = S.repairCost(B, u), b = el('button', 'tile'); b.append(document.createTextNode(tname(u.type)), el('small', null, `${Math.round(u.hp)} of ${u.hpMax} health`), el('em', null, '$' + c)); b.disabled = B.cash < c; b.onclick = () => { if (S.repair(B, u.id)) { A.sfx('repair'); refresh(); } }; rep.append(b); }
    if (!hurt.length) rep.append(el('p', 'dim', 'No tanks need repair.'));
    for (const k of D.SHELL_ORDER) {
      const sh = D.SHELLS[k]; if (!sh.cost || M.idx < sh.unlock) continue;
      const b = el('button', 'tile'); b.append(document.createTextNode(sh.name + (B.stock[k] ? ' ×' + B.stock[k] : '')), el('small', null, sh.d), el('em', null, '$' + sh.cost)); b.disabled = B.cash < sh.cost;
      b.onclick = () => { if (S.buy(B, k)) { A.sfx('cash'); ui.shell = k; refresh(); } }; shl.append(b);
    }
    if (!shl.children.length) shl.append(el('p', 'dim', 'Special shells arrive from the second battle on.'));
  }
  function cycleShell() {
    const have = D.SHELL_ORDER.filter(k => k === 'std' || B.stock[k] > 0); ui.shell = have[(have.indexOf(ui.shell) + 1) % have.length];
    A.sfx('click'); refresh(); if (ui.shell !== 'std') toast(D.SHELLS[ui.shell].name + ': ' + D.SHELLS[ui.shell].d);
  }
  function toggleView() { if (R.cam.tz > R.minZ() * 1.05) R.look(D.WW / 2, R.minZ()); else { const u = selU(); R.look(u ? u.x + W / R.defaultZ() * .24 : R.cam.x, R.defaultZ()); } }

  /* ---------- pointer input: drag to aim, two fingers to look around ---------- */
  const ptr = new Map(); let gest = null;
  cv.addEventListener('pointerdown', e => {
    A.init(); if (screen !== 'battle' || paused || !B) return;
    try { cv.setPointerCapture(e.pointerId); } catch (_) {}
    ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptr.size === 2) { const [a, b] = [...ptr.values()]; gest = { k: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, z: R.cam.z, cx: R.cam.x }; ui.drag = null; }
    else if (ptr.size === 1) gest = { k: 'tap', x: e.clientX, y: e.clientY, cx: R.cam.x };
  });
  cv.addEventListener('pointermove', e => {
    const p = ptr.get(e.pointerId); if (!p || !gest || !B) return;
    if (e.pointerType === 'mouse' && e.buttons === 0) { ptr.delete(e.pointerId); gest = null; ui.drag = null; return; }
    p.x = e.clientX; p.y = e.clientY;
    if (gest.k === 'pinch' && ptr.size >= 2) {
      const [a, b] = [...ptr.values()], d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2;
      const z = gest.z * d / Math.max(20, gest.d); R.look(gest.cx - (mx - gest.mx) / z, z, true); return;
    }
    const dx = e.clientX - gest.x, dy = e.clientY - gest.y, len = Math.hypot(dx, dy);
    if (gest.k === 'tap' && len > 10) { const u = selU(); gest.k = (B.phase === 'player' && u && !u.fired && !ui.deploy) ? 'aim' : 'pan'; }
    if (gest.k === 'aim') {
      const max = Math.max(110, Math.min(190, Math.min(W, H) * .42));
      ui.drag = { dx, dy }; setAim(Math.atan2(dy, -dx) * 180 / Math.PI, len / max * 100);
    } else if (gest.k === 'pan') R.look(gest.cx - dx / R.cam.z, 0, true);
  });
  function up(e) {
    const had = ptr.delete(e.pointerId); if (!had || !B) { if (!ptr.size) gest = null; return; }
    if (gest && gest.k === 'tap' && screen === 'battle' && !paused) tap(gest.x, gest.y);
    if (gest && gest.k === 'aim') { ui.drag = null; refresh(); frameView(false); }
    if (!ptr.size) gest = null; else if (gest && gest.k === 'pinch') gest = { k: 'done' };
  }
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
  function tap(sx, sy) {
    const mm = R.minimapHit(sx, sy, ui.top); if (mm != null) { R.look(mm); return; }
    const wx = R.wx(sx), wy = R.wy(sy);
    if (ui.deploy && B.phase === 'player') {
      let best = -1, bd = 60; B.slots.forEach((s, i) => { const d = Math.abs(s.x - wx); if (!s.u && d < bd) { bd = d; best = i; } });
      if (best >= 0) { const id = S.deploy(B, ui.deploy, best); if (id) { A.sfx('deploy'); ui.deploy = null; select(id); writeSave(); } else A.sfx('deny'); }
      else { ui.deploy = null; refresh(); }
      return;
    }
    let hit = null, hd = Math.max(34, 26 / R.cam.z);
    for (const u of S.mine(B)) { const d = Math.hypot(u.x - wx, S.uy(B, u) - wy); if (d < hd) { hd = d; hit = u; } }
    if (hit) { A.sfx('click'); select(hit.id); return; }
    const u = selU();                                      // tap the battlefield: the gun swings to point there
    if (u && !u.fired && B.phase === 'player' && sy > ui.top) { const a = Math.atan2(S.uy(B, u) - 6 - wy, wx - u.x) * 180 / Math.PI; A.sfx('click'); setAim(a, ui.aim.pow); refresh(); }
  }
  cv.addEventListener('wheel', e => {
    if (screen !== 'battle' || paused) return; e.preventDefault();
    if (e.ctrlKey || Math.abs(e.deltaY) > Math.abs(e.deltaX)) { const z = R.cam.z * Math.exp(-e.deltaY * (e.ctrlKey ? .012 : .0025)), wx = R.wx(e.clientX); R.look(R.cam.x, z, true); R.look(R.cam.x + (wx - R.wx(e.clientX)), 0, true); }
    else R.look(R.cam.x + e.deltaX / R.cam.z, 0, true);
  }, { passive: false });
  addEventListener('gesturestart', e => e.preventDefault());

  /* ---------- buttons and keys ---------- */
  let nudT = 0, nudI = 0;
  function nudge(n, d) { if (!ui.aim) return; n === 'ang' ? setAim(ui.aim.ang + d, ui.aim.pow) : setAim(ui.aim.ang, ui.aim.pow + d); }
  for (const b of document.querySelectorAll('.nud button')) {
    const n = b.dataset.n, d = +b.dataset.d, stop = () => { clearTimeout(nudT); clearInterval(nudI); };
    b.addEventListener('pointerdown', e => { e.preventDefault(); A.init(); stop(); nudge(n, d); A.sfx('click'); nudT = setTimeout(() => { nudI = setInterval(() => nudge(n, d), 60); }, 350); });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, stop);
  }
  const on = (id, fn) => { $(id).onclick = () => { A.init(); A.sfx('click'); fn(); }; };
  on('bFire', fire); on('bEnd', endTurn); on('bShell', cycleShell); on('bView', toggleView);
  on('bSupply', () => { if (B.phase !== 'player') return; ui.deploy = null; buildSupply(); $('shSupply').classList.add('on'); refresh(); });
  on('bSupClose', () => $('shSupply').classList.remove('on'));
  $('shSupply').addEventListener('pointerdown', e => { if (e.target === $('shSupply')) $('shSupply').classList.remove('on'); });
  on('bFast', () => { save.set.fast = !save.set.fast; buildSet(); persist(); toast('Fast enemy turns ' + (save.set.fast ? 'on' : 'off')); });
  on('bPause', () => pause(!paused)); on('bResume', () => pause(false));
  on('bMenu', leaveBattle);
  on('bRestart', () => { const mid = B.mid, df = B.diff; paused = false; B = null; save.battle = null; startBattle(mid, df); });
  for (const id of ['bHub1', 'bHub2']) on(id, () => { writeSave(); if (window.ONLINE) ONLINE.exit(); });
  /* Send feedback: the hub draws the whole form. Only offered when the hub provides it. */
  const canFb = () => !!(window.ONLINE && window.Hub && typeof Hub.openFeedback === 'function');
  for (const id of ['bFb1', 'bFb2']) on(id, async () => {
    if (!canFb()) return; if (screen === 'battle') pause(true);
    try { if (await Hub.openFeedback('tankassault')) toast('Thank you. Your feedback was sent.'); } catch (e) { toast('Could not open feedback just now.'); }
  });
  on('bContinue', () => { if (!save.battle) return show('menu'); B = S.unpack(JSON.parse(JSON.stringify(save.battle))); enterBattle(false); });
  on('bCampaign', () => show('map')); on('bGarage', () => show('garage'));
  on('bWeekly', () => { brief = { mid: 'wk' + D.weekNow(), diff: 1, from: 'menu' }; show('brief'); });
  on('bBriefBack', () => show(brief.from || 'map'));
  on('bStart', () => { save.battle = null; startBattle(brief.mid, brief.diff); });
  on('bEndGarage', () => { B = null; show('garage'); }); on('bEndMenu', () => { B = null; show('menu'); });
  for (const b of document.querySelectorAll('[data-go]')) b.onclick = () => { A.init(); A.sfx('click'); show(b.dataset.go); };
  on('bHelp1', () => { helpBack = 'menu'; $('ovHelp').classList.add('on'); }); on('bHelp2', () => { helpBack = 'pause'; $('ovHelp').classList.add('on'); });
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
      if (ui.deploy) { ui.deploy = null; return refresh(); }
      if (screen === 'battle') pause(!paused); return;
    }
    if (screen !== 'battle' || paused || !B || $('shSupply').classList.contains('on')) return;
    const k = e.shiftKey ? 5 : 1;
    if (c === 'ArrowLeft') nudge('ang', k); else if (c === 'ArrowRight') nudge('ang', -k); else if (c === 'ArrowUp') nudge('pow', k); else if (c === 'ArrowDown') nudge('pow', -k);
    else if (c === 'Space' || c === 'Enter') { if (!e.repeat) fire(); }
    else if (c === 'Tab') { const m = S.mine(B), i = m.findIndex(u => u.id === ui.sel); if (m.length) select(m[(i + 1) % m.length].id); }
    else if (c === 'KeyS') $('bSupply').click(); else if (c === 'KeyF') $('bFast').click(); else if (c === 'KeyV') toggleView(); else if (c === 'KeyE') endTurn();
    else if (/^Digit[1-4]$/.test(c)) { const sk = D.SHELL_ORDER[+c.slice(5) - 1]; if (sk === 'std' || B.stock[sk] > 0) { ui.shell = sk; refresh(); } }
    else return;
    e.preventDefault();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (screen === 'battle') pause(true); else persist(); A.suspend(true); } else A.suspend(false); });
  addEventListener('pagehide', () => writeSave());

  /* ---------- what the battle reports back ---------- */
  function onEvent(e) {
    R.event(B, e);
    const t = e.t;
    if (t === 'fire') A.sfx('shot', e.big ? 1.2 : .9); else if (t === 'boom') A.sfx('boom', Math.min(1.4, e.r / 40)); else if (t === 'hit') A.sfx('hit');
    else if (t === 'bomb') A.sfx('bomb');
    if (shot && t === 'hit' && e.side === 1) shot.hit = 1; if (shot && t === 'boom' && e.side === 0) shot.x = e.x; else if (t === 'leak') { A.sfx('leak'); refresh(); }
    else if (t === 'wave') { const M = D.mission(B.mid), last = e.n === M.waves.length; banner(last && M.boss ? D.ENEMIES[M.boss].name : 'Wave ' + e.n, last ? (M.boss ? 'Final wave' : 'Final wave · +$' + e.bonus) : '+$' + e.bonus + ' supply bonus'); A.sfx('wave'); }
    else if (t === 'die' && e.side === 0) toast('We lost a tank.');
    else if (t === 'die' && e.boss) banner(D.ENEMIES[e.type].name + ' destroyed');
  }
  function stepBattle(dt) {
    const busy = S.busy(B), speed = B.phase === 'enemy' ? (save.set.fast ? 2.6 : 1.25) : 1.15;
    if (busy) { acc += dt * 60 * speed; let n = Math.min(12, Math.floor(acc)); acc -= n; while (n-- > 0 && S.busy(B)) S.step(B); }
    if (B.ev.length) { const evs = B.ev; B.ev = []; for (const e of evs) onEvent(e); refresh(); }
    const now = S.busy(B);
    if (lastBusy && !now && B.phase === 'player' && shot) {       // Easy and the guided battle say how a miss missed
      if (!shot.hit && shot.x != null && (B.diff === 0 || guided())) {
        const en = S.enemies(B).filter(e => !e.fly); if (en.length) { const n = en.reduce((a, b) => Math.abs(b.x - shot.x) < Math.abs(a.x - shot.x) ? b : a), d = shot.x - n.x, near = Math.abs(d) < 45;
          const msg = (near ? 'So close! ' : '') + (d < 0 ? 'That fell short. Add a little power.' : 'That went long. Take off a little power.'); toast(msg); R.text(shot.x, S.gy(B, Math.max(0, Math.min(D.WW, shot.x))) - 26, d < 0 ? 'Short' : 'Long', '#ffe6a8'); }
      }
      shot = null;
    }
    if (lastBusy && !now && B.phase === 'player') { pickNext(); writeSave(); refresh(); frameView(true); }
    if (!lastBusy && now) refresh();
    lastBusy = now;
    if (now) {                                           // keep the action in view
      const sh = B.shells[0];
      if (sh) R.look(sh.x); else if (B.phase === 'enemy') { const en = S.enemies(B); if (en.length) R.look(Math.min(...en.map(u => u.x)) - 40); }
    }
    if ((B.phase === 'won' || B.phase === 'lost') && !B.done) { if (!endAt) endAt = performance.now() + (B.phase === 'won' ? 1500 : 1900); else if (performance.now() > endAt) finishBattle(); }
    const en = S.enemies(B); A.heat(en.length ? Math.max(1 - (Math.min(...en.map(u => u.x)) - 500) / 800, 1 - B.line / B.lineMax, en.length / 12) : .1);
  }

  /* ---------- loop ---------- */
  let last = performance.now(), slow = 0;
  function frame(t) {
    const dt = Math.min(.05, (t - last) / 1000); last = t;
    if (B) {
      if (screen === 'battle' && !paused) stepBattle(dt);
      R.draw(g, B, ui, paused ? 0 : dt, t / 1000);
    } else if (demo) {
      R.look(420 + Math.sin(t / 9000) * 160);
      R.draw(g, demo, { top: -200 }, dt, t / 1000);
    }
    requestAnimationFrame(frame);
  }

  /* ---------- boot ---------- */
  (async () => {
    resize();
    let s = null;
    if (window.ONLINE) s = await ONLINE.boot();
    else { try { s = JSON.parse(localStorage.getItem(LOCAL_KEY)); } catch (e) {} }
    save = normalize(s); buildSet();
    for (const id of ['bFb1', 'bFb2']) $(id).hidden = !canFb();
    show('menu'); requestAnimationFrame(frame);
  })();
})();
