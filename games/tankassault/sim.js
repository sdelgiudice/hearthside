'use strict';
/* ============ Tank Assault: battle rules ============
   The whole battle lives in one plain object (B) that can be saved as JSON. Nothing here draws or reads input.
   A round's outcome depends only on B (which holds the random seed) and the actions played, so the same
   actions always give the same result. That is what lets a battle resume exactly, and what live play will use later.
   Actions: Sim.fire / deploy / repair / buy / call / place / end.  Advance time with Sim.step(B) (1/60 s per step).
   Things worth showing or hearing are pushed onto B.ev for the game to read and clear. */
var TA = globalThis.TA || (globalThis.TA = {});
(function () {
  const D = TA.D, S = TA.Sim = {};
  const DT = 1 / 60, MOVE_T = 54;

  function rnd(B) { B.rng = (B.rng + 0x6D2B79F5) | 0; let t = B.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  function gauss(B) { return (rnd(B) + rnd(B) + rnd(B) + rnd(B) - 2) * 1.732; }
  const ev = (B, e) => { if (B.ev && B.ev.length < 400) B.ev.push(e); };
  const eraK = B => D.ERA[D.mission(B.mid).era || 1];
  const open = (B, n) => { const M = D.mission(B.mid); return !!M.weekly || M.idx >= n; };   // is something that unlocks after n battles usable here?
  S.open = open;

  /* ground height at x */
  S.gy = function (B, x) {
    const f = Math.max(0, Math.min(D.N - 1.001, x / D.DX)), i = Math.floor(f), k = f - i;
    return B.h[i] * (1 - k) + B.h[i + 1] * k;
  };
  /* where a unit's body centre is */
  S.uy = function (B, u) { return u.fly ? u.y : S.gy(B, u.x) - u.r * .62; };
  S.unit = (B, id) => B.units.find(u => u.id === id);
  S.enemies = B => B.units.filter(u => u.side === 1);
  S.mine = B => B.units.filter(u => u.side === 0);

  /* ---------- starting a battle ---------- */
  S.create = function (cfg) {
    const M = D.mission(cfg.mid), df = D.DIFF[cfg.diff];
    const B = { v: 2, mid: cfg.mid, diff: cfg.diff, rng: (cfg.seed | 0) || 1, tick: 0, h: D.terrain(M), units: [], shells: [], q: [], nid: 1,
      slots: M.slots.map(x => ({ x, u: 0 })), phase: 'player', ep: null, round: 1, wave: 0, wr: 0, sp: [],
      cash: Math.round(M.cash * df.cash), line: M.line, lineMax: M.line, wind: 0, stock: {}, calls: {}, traps: [], zones: [], screen: 0,
      score: 0, kills: 0, st: { shots: 0, hits: 0, direct: 0, lost: 0, far: 0 }, load: {}, scorch: [], wrecks: [], ev: [] };
    for (const t in cfg.load) B.load[t] = D.stats(t, cfg.load[t]);
    for (const k of D.SHELL_ORDER) B.stock[k] = open(B, D.SHELLS[k].unlock) ? (D.SHELLS[k].free || 0) : 0;
    for (const k of cfg.calls || []) if (D.CALLS[k] && open(B, D.CALLS[k].unlock)) B.calls[k] = D.CALLS[k].uses;
    spawnWave(B); newWind(B);
    return B;
  };
  S.pack = function (B) { const o = Object.assign({}, B); delete o.ev; return o; };
  S.unpack = function (o) { const B = Object.assign({ calls: {}, traps: [], zones: [], screen: 0 }, o); B.ev = []; return B; };

  function newWind(B) {
    const M = D.mission(B.mid), mx = M.wind ? D.DIFF[B.diff].wind : 0;
    B.wind = Math.round((rnd(B) * 2 - 1) * mx);
  }

  /* ---------- waves ---------- */
  function spawnWave(B) {            // bring on everything due this wave-round
    const M = D.mission(B.mid), W = M.waves[B.wave]; if (!W) return;
    if (!B.sp.length) B.sp = W.map(() => 0);
    let n = 0; const lead = S.enemies(B).length ? 0 : 1;      // onto an empty field they arrive at speed, so there is no round of waiting
    W.forEach((g, gi) => {
      while (B.sp[gi] < g[1] && g[2] + B.sp[gi] * g[3] <= B.wr) { addEnemy(B, g[0], D.SPAWN_X + n * 34 + rnd(B) * 10 - lead * Math.min(220, D.ENEMIES[g[0]].spd * 1.1)); B.sp[gi]++; n++; if (g[3] > 0) break; }
    });
    return n;
  }
  function pending(B) { const W = D.mission(B.mid).waves[B.wave]; return !!W && W.some((g, gi) => (B.sp[gi] || 0) < g[1]); }
  function addEnemy(B, type, x) {
    const E = D.ENEMIES[type], df = D.DIFF[B.diff];
    const u = { id: B.nid++, side: 1, type, x, r: E.r, hp: Math.round(E.hp * df.hp), armor: E.armor || 0 };
    u.hpMax = u.hp; if (E.fly) { u.fly = 1; u.y = D.GROUND - E.fly - rnd(B) * 30; }
    if (E.boss) u.esc = 2;
    B.units.push(u); ev(B, { t: 'spawn', id: u.id, type });
    return u;
  }
  S.spawn = addEnemy;
  /* After anything dies: has the wave (or the battle) been won? */
  function checkWave(B) {
    if (B.phase === 'won' || B.phase === 'lost') return;
    if (S.enemies(B).length || pending(B)) return;
    const M = D.mission(B.mid);
    if (B.wave >= M.waves.length - 1) { finish(B, true); return; }
    nextWave(B);
  }
  function nextWave(B) {
    B.wave++; B.wr = 0; B.sp = [];
    const bonus = Math.round((30 + B.wave * 6) * eraK(B).cost); B.cash += bonus;
    ev(B, { t: 'wave', n: B.wave + 1, bonus });
    spawnWave(B);
  }
  function finish(B, won) {
    B.phase = won ? 'won' : 'lost'; B.shells = []; B.q = [];
    B.score += B.line * 40 + (won ? 400 + B.diff * 200 : 0) + Math.max(0, Math.floor(B.cash / 4));
    ev(B, { t: won ? 'won' : 'lost' });
  }

  /* ---------- what the player can do ---------- */
  S.canFire = (B, u) => B.phase === 'player' && u && u.side === 0 && !u.fired;
  S.clampAim = function (ang, pow) { return [Math.max(-8, Math.min(140, ang)), Math.max(5, Math.min(100, pow))]; };
  /* Fire a tank. sk = shell key. special = use the tank's special attack instead. */
  S.fire = function (B, id, ang, pow, sk, special) {
    const u = S.unit(B, id); if (!S.canFire(B, u)) return false;
    [ang, pow] = S.clampAim(ang, pow); const st = B.load[u.type];
    u.ang = ang; u.pow = pow;
    if (special) {
      if (u.cd > 0 || !open(B, D.ABIL_FROM)) return false;
      u.cd = st.cd; u.fired = 1; const ab = st.ab;
      if (ab === 'fortify') { u.hp = Math.min(u.hpMax, u.hp + Math.round(u.hpMax * .35)); u.brace = 1; ev(B, { t: 'fortify', id }); return true; }
      B.st.shots++; const push = (i, gap, a, p, mode) => B.q.push({ at: B.tick + 1 + i * gap, id, ang: a, pow: p, sk: 'std', mode });
      if (ab === 'burst') for (let i = 0; i < 6; i++) push(i, 5, ang + (rnd(B) - .5) * 2, pow * (1 + (rnd(B) - .5) * .05), 'burst');
      else if (ab === 'salvo') [.93, 1, 1.07].forEach((k, i) => push(i, 9, ang, pow * k, 'salvo'));
      else push(0, 1, ang, pow, ab);                                  // heavy, snipe
      ev(B, { t: 'special', id, ab }); B.phase = 'shots'; return true;
    }
    if (sk && sk !== 'std' && B.stock[sk] > 0) B.stock[sk]--; else sk = 'std';
    u.fired = 1; B.st.shots++;
    if (sk === 'tri') [-4, 0, 4].forEach((da, i) => B.q.push({ at: B.tick + 1 + i * 6, id, ang: ang + da, pow, sk }));
    else { const n = sk === 'std' ? st.shots : 1; for (let i = 0; i < n; i++) B.q.push({ at: B.tick + 1 + i * 15, id, ang, pow: pow * (1 - .035 * i), sk }); }
    B.phase = 'shots'; return true;
  };
  S.deployCost = (B, type) => B.load[type] ? B.load[type].cost : 9999;
  S.deploy = function (B, type, si) {
    const sl = B.slots[si], st = B.load[type];
    if (B.phase !== 'player' || !sl || sl.u || !st || B.cash < st.cost) return false;
    const u = { id: B.nid++, side: 0, type, x: sl.x, r: st.role === 'heavy' ? 20 : 17, hp: st.hp, hpMax: st.hp, armor: st.armor, slot: si, ang: 45, pow: 60, fired: 0, cd: 0 };
    B.units.push(u); sl.u = u.id; B.cash -= st.cost; ev(B, { t: 'deploy', id: u.id });
    return u.id;
  };
  S.repairCost = (B, u) => u ? Math.ceil((u.hpMax - u.hp) * .45 / Math.sqrt(D.ERA[B.load[u.type].era || 1].hp)) : 0;
  S.repair = function (B, id) {
    const u = S.unit(B, id), c = S.repairCost(B, u);
    if (B.phase !== 'player' || !u || u.side || c <= 0 || B.cash < c) return false;
    B.cash -= c; u.hp = u.hpMax; ev(B, { t: 'repair', id }); return true;
  };
  S.buy = function (B, sk) {
    const sh = D.SHELLS[sk]; if (B.phase !== 'player' || !sh || !sh.cost || !open(B, sh.unlock) || B.cash < sh.cost) return false;
    B.cash -= sh.cost; B.stock[sk] = (B.stock[sk] || 0) + 1; return true;
  };
  /* Defenses. x is where on the field (mine, wire), or the id of one of your tanks (sandbags). */
  S.place = function (B, k, x) {
    const T = D.TRAPS[k]; if (B.phase !== 'player' || !T || !open(B, T.unlock) || B.cash < T.cost) return false;
    if (T.onTank) { const u = S.unit(B, x); if (!u || u.side) return false; u.shield = (u.shield || 0) + Math.round(60 * eraK(B).hp); ev(B, { t: 'bags', id: u.id }); }
    else { x = Math.round(x); if (!(x > D.BASE_X + 30 && x < D.WW - 40) || B.traps.length >= 12) return false; B.traps.push({ k, x, n: k === 'wire' ? 2 : 1 }); ev(B, { t: 'trap', k, x }); }
    B.cash -= T.cost; return true;
  };
  /* Commander call-ins. x = the spot picked, for the ones that need one. */
  S.call = function (B, k, x) {
    const C = D.CALLS[k]; if (B.phase !== 'player' || !C || !(B.calls[k] > 0)) return false;
    const E = eraK(B), sky = (i, gap, sx, dmg, blast, o) => B.q.push({ at: B.tick + 20 + i * gap, sky: Object.assign({ x: sx, dmg: dmg * E.dmg, blast }, o || {}) });
    if (C.aim && !(x >= 0)) return false;
    if (k === 'barrage') for (let i = 0; i < 5; i++) sky(i, 11, x + (rnd(B) * 2 - 1) * 85, 50, 40);
    else if (k === 'airstrike') for (let i = 0; i < 5; i++) sky(i, 7, x - 130 + i * 65, 95, 50);
    else if (k === 'smoke') B.screen = 1;
    else if (k === 'repair') for (const u of S.mine(B)) u.hp = Math.min(u.hpMax, u.hp + Math.round(u.hpMax * .5));
    else if (k === 'missile') { const en = S.enemies(B); if (!en.length) return false; const t = en.reduce((a, b) => Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a); sky(0, 1, t.x, 240, 30, { on: t.id, pierce: 1 }); }
    else if (k === 'drone') { const en = S.enemies(B).sort((a, b) => b.hp - a.hp).slice(0, 3); if (!en.length) return false; en.forEach((t, i) => sky(i, 14, t.x, 170, 30, { on: t.id, pierce: 1 })); }
    B.calls[k]--; ev(B, { t: 'call', k, x });
    if (B.q.length) B.phase = 'shots';
    return true;
  };
  S.end = function (B) {
    if (B.phase !== 'player') return false;
    B.phase = 'enemy';
    for (const u of S.mine(B)) { const rg = B.load[u.type].regen; if (rg && u.hp < u.hpMax) { u.hp = Math.min(u.hpMax, u.hp + Math.round(u.hpMax * rg)); ev(B, { t: 'repair', id: u.id }); } }
    const mine = S.mine(B);
    for (const u of S.enemies(B)) {
      const E = D.ENEMIES[u.type]; let d = E.spd;
      if (E.hold && mine.length) { const near = Math.min(...mine.map(m => u.x - m.x)); d = Math.max(0, Math.min(d, near - E.hold)); }
      u.fx = u.x; u.tx = u.x - d;
      if (!u.fly) {                                           // barbed wire stops whoever reaches it first
        const w = B.traps.filter(t => t.k === 'wire' && t.n > 0 && t.x < u.x && t.x >= u.tx).sort((a, b) => b.x - a.x)[0];
        if (w) { u.tx = w.x; w.n--; }
      }
    }
    B.ep = { s: 'move', t: 0 }; ev(B, { t: 'enemyturn' });
    return true;
  };

  /* ---------- shells ---------- */
  function launch(B, u, ang, pow, sk, mode) {
    const st = B.load[u.type], a = ang * Math.PI / 180; let v = st.vmax * pow / 100; const y0 = S.uy(B, u) - 6;
    const sh = { side: 0, from: u.id, ox: u.x, dmg: st.dmg * (st.shots > 1 && sk === 'std' && !mode ? .72 : 1), blast: st.blast, grav: st.grav, pierce: st.pierce, thru: st.thru, crit: st.crit, first: st.first, giant: st.giant,
      far: st.far, burn: st.burn, salv: st.salvage, split: st.split, sm: st.split > 3 ? .55 : .66, sk };
    if (sk === 'he') { sh.dmg *= 1.6; sh.blast *= 1.9; sh.split = 0; }
    else if (sk === 'ap') { sh.dmg *= 2.2; sh.blast *= .5; sh.pierce = 1; sh.split = 0; }
    else if (sk === 'cluster') { sh.split = Math.max(4, sh.split + 2); sh.sm = .6; }
    else if (sk === 'bounce') { sh.bounce = 1; sh.dmg *= 1.25; sh.split = 0; }
    else if (sk === 'fire') { sh.zone = 'fire'; sh.dmg *= .7; sh.split = 0; }
    else if (sk === 'flak') { sh.flak = 1; sh.split = 0; }
    else if (sk === 'bunker') { sh.giant = Math.max(sh.giant, 1); sh.blast *= .7; sh.deep = 1; sh.pierce = 1; sh.split = 0; }
    else if (sk === 'smoke') { sh.zone = 'smoke'; sh.dmg = 0; sh.split = 0; }
    else if (sk === 'tri') { sh.dmg *= .75; sh.split = 0; }
    if (mode === 'burst') { sh.dmg *= .3; sh.blast = Math.max(10, sh.blast * .4); sh.split = 0; sh.small = 1; }
    else if (mode === 'salvo') { sh.dmg *= .8; }
    else if (mode === 'heavy') { sh.dmg *= 2; sh.blast *= 1.5; }
    else if (mode === 'snipe') { sh.dmg *= 1.6; sh.grav *= .35; v *= 1.35; sh.pierce = 1; sh.split = 0; }
    sh.x = u.x + Math.cos(a) * 24; sh.y = y0 - Math.sin(a) * 24; sh.vx = Math.cos(a) * v; sh.vy = -Math.sin(a) * v;
    B.shells.push(sh); ev(B, { t: 'fire', x: sh.x, y: sh.y, ang, side: 0, id: u.id, big: sh.blast > 44, small: !!sh.small });
  }
  /* Find a launch angle and speed that lands a shell on a target. dir is +1 (firing right) or -1. */
  S.solve = function (B, x0, y0, tx, ty, dir, vmax, grav, high) {
    const g = D.G * (grav || 1), dx = Math.abs(tx - x0), dy = y0 - ty;
    const angs = high ? [66, 58, 72, 50] : [22, 30, 38, 46, 56, 66];
    let best = null;
    for (const A of angs) {
      const a = A * Math.PI / 180, den = 2 * Math.cos(a) * Math.cos(a) * (dx * Math.tan(a) - dy);
      if (den <= 0) continue;
      const v = Math.sqrt(g * dx * dx / den); if (v > vmax) continue;
      const end = S.trace(B, x0, y0, dir * Math.cos(a) * v, -Math.sin(a) * v, grav, 0, 600);
      const miss = Math.abs(end.x - tx);
      if (!best || miss < best.miss) best = { ang: A, v, miss };
      if (miss < 26) break;
    }
    return best || { ang: 45, v: vmax, miss: 999 };
  };
  /* Follow a shell's path over the ground (no targets). Returns where it lands; calls cb(x,y,i) along the way. */
  S.trace = function (B, x, y, vx, vy, grav, wind, max, cb) {
    const g = D.G * (grav || 1);
    for (let i = 0; i < max; i++) {
      vx += wind * DT; vy += g * DT; x += vx * DT; y += vy * DT;
      if (cb && cb(x, y, i) === false) break;
      if (x < -60 || x > D.WW + 260 || y > S.gy(B, x)) break;
    }
    return { x, y };
  };
  function enemyShot(B, u) {
    const E = D.ENEMIES[u.type], df = D.DIFF[B.diff], mine = S.mine(B);
    if (B.zones.some(z => z.k === 'smoke' && Math.abs(z.x - u.x) < z.r)) return;       // blinded by smoke
    if (E.fly && !E.gunship) {                             // bombers: drop on whatever is underneath
      const t = mine.find(m => Math.abs(m.x - u.x) < 46); if (!t) return;
      B.shells.push({ side: 1, from: u.id, ox: u.x, x: u.x, y: u.y + 14, vx: (t.x - u.x) * .6 + gauss(B) * 8 * df.err, vy: 30, dmg: E.dmg * df.dmg, blast: E.blast, grav: 1, bomb: 1 });
      ev(B, { t: 'bomb', x: u.x, y: u.y }); return;
    }
    const inr = mine.filter(m => u.x - m.x <= E.range && u.x > m.x + 30); if (!inr.length) return;
    const t = E.high ? inr[Math.floor(rnd(B) * inr.length)] : inr.reduce((a, b) => (b.x > a.x ? b : a));
    const err = df.err * ((B.load[t.type] || {}).evade || 1) * (B.screen ? 2.6 : 1);
    const y0 = S.uy(B, u) - (u.fly ? -8 : 8), s = S.solve(B, u.x, y0, t.x, S.uy(B, t), -1, E.vmax, 1, E.high);
    const v = s.v * (1 + gauss(B) * E.acc * err), a = (s.ang + gauss(B) * E.acc * 30 * err) * Math.PI / 180;
    B.shells.push({ side: 1, from: u.id, ox: u.x, x: u.x - Math.cos(a) * 22, y: y0 - Math.sin(a) * 22, vx: -Math.cos(a) * v, vy: -Math.sin(a) * v, dmg: E.dmg * df.dmg, blast: E.blast, grav: 1 });
    ev(B, { t: 'fire', x: u.x - Math.cos(a) * 22, y: y0 - Math.sin(a) * 22, ang: 180 - s.ang, side: 1, id: u.id, big: E.blast > 36 });
  }

  function hurt(B, u, d, sh, direct) {
    const E = u.side ? D.ENEMIES[u.type] : null;
    if (direct && sh.crit > 1) d *= sh.crit;
    if (sh.first && u.hp >= u.hpMax) d *= 1 + sh.first;
    if (sh.giant && E && E.heavy) d *= 1 + sh.giant;
    if (sh.far && Math.abs(u.x - (sh.ox || u.x)) > 600) d *= 1 + sh.far;
    if (sh.flak && u.fly) d *= 2;
    if (u.brace) d *= .5;
    d = Math.max(d * .3, d - (sh.pierce ? 0 : (u.armor || 0)));
    d = Math.round(d); if (d <= 0) return;
    if (u.shield > 0) { const a = Math.min(u.shield, d); u.shield -= a; d -= a; ev(B, { t: 'bagshit', id: u.id, x: u.x, y: S.uy(B, u), gone: u.shield <= 0 }); if (d <= 0) return; }
    u.hp -= d; const y = S.uy(B, u);
    ev(B, { t: 'hit', id: u.id, x: u.x, y, d, direct, side: u.side });
    if (u.side === 1 && sh.side === 0) { B.st.hits++; if (direct) B.st.direct++; if (sh.burn && !u.fly) u.burn = [Math.round(sh.burn), 2]; }
    if (E && E.boss && u.esc && u.hp > 0 && u.hp < u.hpMax * (u.esc === 2 ? .66 : .33)) {   // bosses call out an escort as they weaken
      u.esc--; for (let i = 0; i < 2; i++) addEnemy(B, E.escort, u.x - 30 - i * 34);
      ev(B, { t: 'escort', x: u.x });
    }
    if (u.hp <= 0) kill(B, u, sh, direct);
  }
  function kill(B, u, sh, direct) {
    B.units.splice(B.units.indexOf(u), 1);
    B.wrecks.push({ x: Math.round(u.x), type: u.type, side: u.side, fly: u.fly ? Math.round(u.y) : 0 }); if (B.wrecks.length > 14) B.wrecks.shift();
    const y = S.uy(B, u);
    if (u.side === 1) {
      const E = D.ENEMIES[u.type], far = Math.abs(u.x - (sh.ox || u.x)), cash = Math.round(E.cash * (1 + (sh.salv || 0)));
      let pts = E.pts * (direct ? 1.25 : 1) * (far > 700 ? 1.2 : 1);
      B.score += Math.round(pts); B.cash += cash; B.kills++; if (far > B.st.far) B.st.far = Math.round(far);
      ev(B, { t: 'die', id: u.id, x: u.x, y, type: u.type, side: 1, cash, boss: !!E.boss, far: far > 700, by: sh.from || 0 });
    } else {
      B.slots[u.slot].u = 0; B.st.lost++;
      ev(B, { t: 'die', id: u.id, x: u.x, y, type: u.type, side: 0 });
    }
  }
  function explode(B, sh, x, y, hitU) {
    const R = sh.blast, onGround = y > S.gy(B, x) - 16;
    ev(B, { t: 'boom', x, y, r: R, side: sh.side, air: !onGround, smoke: sh.zone === 'smoke' });
    if (sh.dmg > 0) for (const u of B.units.slice()) {
      if (u.side === sh.side) continue;
      if (u === hitU) { hurt(B, u, sh.dmg * 1.15, sh, true); continue; }
      const d = Math.max(0, Math.hypot(u.x - x, S.uy(B, u) - y) - u.r * .8);
      if (d < R) hurt(B, u, sh.dmg * (1 - d / R) * .9, sh, false);
    }
    if (sh.zone) { B.zones.push({ k: sh.zone, x: Math.round(x), r: sh.zone === 'smoke' ? 95 : Math.round(Math.max(46, R * 1.3)), t: 2, d: Math.round(14 * eraK(B).dmg) }); if (B.zones.length > 8) B.zones.shift(); }
    if (onGround && sh.zone !== 'smoke') {                // dig a crater
      const cr = Math.max(10, R * (sh.deep ? 1.3 : .8)), dep = Math.min(sh.deep ? 34 : 22, cr * .4), i0 = Math.max(26, Math.floor((x - cr) / D.DX)), i1 = Math.min(D.N - 1, Math.ceil((x + cr) / D.DX));
      for (let i = i0; i <= i1; i++) { const k = (i * D.DX - x) / cr; if (Math.abs(k) < 1) B.h[i] = Math.min(D.GROUND + 110, Math.round((B.h[i] + dep * Math.sqrt(1 - k * k) * .5) * 10) / 10); }
      B.scorch.push([Math.round(x), Math.round(cr)]); if (B.scorch.length > 40) B.scorch.shift();
      B.dirty = (B.dirty || 0) + 1;
    }
  }
  function stepShells(B) {
    for (let n = B.shells.length - 1; n >= 0; n--) {
      const sh = B.shells[n], g = D.G * sh.grav; let gone = false;
      for (let s = 0; s < 2 && !gone; s++) {
        const dt = DT / 2, pvy = sh.vy;
        sh.vx += (sh.sky ? 0 : B.wind) * dt; sh.vy += g * dt; sh.x += sh.vx * dt; sh.y += sh.vy * dt;
        if (sh.split && pvy < 0 && sh.vy >= 0) {         // breaks apart at the top of its arc
          for (let i = 0; i < sh.split; i++) { const k = (i - (sh.split - 1) / 2); B.shells.push(Object.assign({}, sh, { split: 0, vx: sh.vx * (1 + k * .09), vy: sh.vy + Math.abs(k) * 6, dmg: sh.dmg * sh.sm, blast: sh.blast * .82, kid: 1 })); }
          ev(B, { t: 'split', x: sh.x, y: sh.y }); gone = true; break;
        }
        let hitU = null;
        for (const u of B.units) {
          if (u.side === sh.side || u.id === sh.skip) continue; const r = u.r * .95, uyy = S.uy(B, u);
          if (Math.abs(u.x - sh.x) < r * 1.25 && Math.abs(uyy - sh.y) < r) { hitU = u; break; }
          if (sh.flak && u.fly && Math.hypot(u.x - sh.x, uyy - sh.y) < 58) { hitU = u; sh.blast = Math.max(sh.blast, 64); break; }   // sky burst: close is enough
        }
        if (hitU) {
          if (sh.thru > 0) { sh.thru--; sh.skip = hitU.id; ev(B, { t: 'boom', x: sh.x, y: sh.y, r: 12, side: sh.side, air: 1 }); hurt(B, hitU, sh.dmg * 1.15, sh, true); }
          else { explode(B, sh, sh.x, sh.y, hitU); gone = true; }
        } else if (sh.y >= S.gy(B, sh.x)) {
          if (sh.bounce > 0 && sh.x > 0 && sh.x < D.WW) { sh.bounce--; sh.y = S.gy(B, sh.x) - 2; sh.vy = -Math.abs(sh.vy) * .5; sh.vx *= .8; ev(B, { t: 'skip', x: sh.x, y: sh.y }); }
          else { explode(B, sh, sh.x, S.gy(B, sh.x), null); gone = true; }
        }
        else if (sh.x < -80 || sh.x > D.WW + 300 || sh.y > D.GROUND + 300) gone = true;
      }
      if (gone) B.shells.splice(B.shells.indexOf(sh), 1);
    }
  }

  /* ---------- one tick of time ---------- */
  S.busy = B => B.phase === 'shots' || B.phase === 'enemy';
  S.step = function (B) {
    if (!S.busy(B)) return;
    B.tick++;
    for (let i = 0; i < B.q.length; i++) {
      const q = B.q[i]; if (q.at > B.tick) continue;
      B.q.splice(i--, 1);
      if (q.sky) {                                         // support fire arriving from above
        const k = q.sky, t = k.on ? S.unit(B, k.on) : null, x = t ? t.x : k.x, top = Math.min(S.gy(B, Math.max(0, Math.min(D.WW, x))), t ? S.uy(B, t) : 9999) - 420;
        B.shells.push({ side: 0, from: 0, ox: x, x, y: top, vx: 0, vy: 420, dmg: k.dmg, blast: k.blast, grav: 1, pierce: k.pierce || 0, crit: 1, sky: 1 });
        ev(B, { t: 'incoming', x, y: top }); continue;
      }
      const u = S.unit(B, q.id); if (!u) continue;
      if (u.side === 0) launch(B, u, q.ang, q.pow, q.sk, q.mode); else enemyShot(B, u);
    }
    if (B.shells.length) stepShells(B);
    if (B.phase === 'won' || B.phase === 'lost') return;
    const idle = !B.shells.length && !B.q.length;
    if (B.phase === 'shots') { if (idle) { B.phase = 'player'; checkWave(B); } return; }
    const ep = B.ep;
    if (ep.s === 'move') {
      ep.t++; const k = ep.t / MOVE_T, e = k < .5 ? 2 * k * k : 1 - 2 * (1 - k) * (1 - k);
      for (const u of S.enemies(B)) if (u.tx != null) u.x = u.fx + (u.tx - u.fx) * e;
      if (ep.t >= MOVE_T) {
        let at = B.tick + 10; const trapSh = { side: 0, crit: 1, pierce: 0 }, dot = x => ({ side: 0, pierce: 1, crit: 1, ox: x });
        for (const u of S.enemies(B).sort((a, b) => a.x - b.x)) {
          const from = u.fx != null ? u.fx : u.x;
          if (u.tx != null) { u.x = Math.round(u.tx * 10) / 10; delete u.tx; delete u.fx; }
          const E = D.ENEMIES[u.type];
          if (!u.fly) {
            const m = B.traps.find(t => t.k === 'mine' && t.x >= u.x - 8 && t.x <= from);                   // drove over a mine
            if (m) { B.traps.splice(B.traps.indexOf(m), 1); explode(B, Object.assign({ dmg: 70 * eraK(B).dmg, blast: 44, ox: m.x }, trapSh), m.x, S.gy(B, m.x), null); if (!S.unit(B, u.id)) continue; }
            const z = B.zones.find(z => z.k === 'fire' && Math.abs(z.x - u.x) < z.r);
            if (z) { hurt(B, u, z.d, dot(u.x), false); if (!S.unit(B, u.id)) continue; }
            if (u.burn) { const d = u.burn[0]; if (--u.burn[1] <= 0) delete u.burn; hurt(B, u, d, dot(u.x), false); if (!S.unit(B, u.id)) continue; }
          }
          if (u.x <= D.BASE_X) {                           // broke through
            B.units.splice(B.units.indexOf(u), 1); B.line = Math.max(0, B.line - E.leak);
            ev(B, { t: 'leak', type: u.type, x: u.x, n: E.leak }); continue;
          }
          if (E.range || E.fly) for (let i = 0; i < (E.shots || 1); i++) { B.q.push({ at, id: u.id }); at += E.shots ? 9 : 16; }
        }
        B.traps = B.traps.filter(t => t.n > 0);
        if (B.line <= 0) { finish(B, false); return; }
        ep.s = 'fire';
      }
    } else if (ep.s === 'fire') {
      if (idle) {
        B.wr++; spawnWave(B);
        let guard = 0; while (!S.enemies(B).length && pending(B) && guard++ < 12) { B.wr++; spawnWave(B); }
        const M = D.mission(B.mid), W = M.waves[B.wave];          // on Normal and Hard the next wave rolls in on a timer; on Easy it waits until the field is clear
        const rush = D.DIFF[B.diff].rush;
        if (rush && !pending(B) && S.enemies(B).length && B.wave < M.waves.length - 1 && B.wr >= Math.max(...W.map(g => g[2] + (g[1] - 1) * g[3])) + rush) nextWave(B);
        B.round++; B.ep = null; B.phase = 'player'; newWind(B); B.screen = 0;
        for (const z of B.zones) z.t--; B.zones = B.zones.filter(z => z.t > 0);
        for (const u of S.mine(B)) { u.fired = 0; if (u.cd > 0) u.cd--; delete u.brace; }
        checkWave(B);
        if (B.phase === 'player') ev(B, { t: 'round' });
      }
    }
  };
  /* Run the battle forward until it is the player's turn again (used before saving). */
  S.settle = function (B) { const keep = B.ev; B.ev = null; let n = 0; while (S.busy(B) && n++ < 30000) S.step(B); B.ev = keep || []; };

  /* The dotted aiming line. How much of the arc you see depends on difficulty: all of it on Easy (with the landing spot), about half on Normal, a short stub on Hard. */
  S.preview = function (B, u, ang, pow) {
    const st = B.load[u.type], a = ang * Math.PI / 180, v = st.vmax * pow / 100, y0 = S.uy(B, u) - 6, all = [];
    let px = u.x + Math.cos(a) * 24, py = y0 - Math.sin(a) * 24, acc = 0;
    const end = S.trace(B, px, py, Math.cos(a) * v, -Math.sin(a) * v, st.grav, B.wind, 900, (x, y) => {
      const s = Math.hypot(x - px, y - py); acc += s; px = x; py = y;
      if (acc >= 16) { acc = 0; all.push(x, y); }
    });
    const frac = Math.min(1, D.DIFF[B.diff].prev * st.prev), n = Math.max(4, Math.round(all.length / 2 * frac)) * 2;
    return { pts: all.slice(0, n), land: frac >= 1 && end.x > 0 && end.x < D.WW ? [end.x, S.gy(B, end.x)] : null };
  };
  S.stars = B => B.phase !== 'won' ? 0 : B.line >= B.lineMax ? 3 : B.line >= B.lineMax / 2 ? 2 : 1;
})();
