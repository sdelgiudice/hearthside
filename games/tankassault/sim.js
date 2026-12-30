'use strict';
/* ============ Tank Assault: battle rules ============
   The whole battle lives in one plain object (B) that can be saved as JSON. Nothing here draws or reads input.
   A round's outcome depends only on B (which holds the random seed) and the actions played, so the same
   shots always give the same result. That is what lets a battle resume exactly, and what live play will use later.
   Actions: Sim.fire / deploy / repair / buy / end.  Advance time with Sim.step(B) (1/60 s per step).
   Things worth showing or hearing are pushed onto B.ev for the game to read and clear. */
var TA = globalThis.TA || (globalThis.TA = {});
(function () {
  const D = TA.D, S = TA.Sim = {};
  const DT = 1 / 60, MOVE_T = 54;

  function rnd(B) { B.rng = (B.rng + 0x6D2B79F5) | 0; let t = B.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  function gauss(B) { return (rnd(B) + rnd(B) + rnd(B) + rnd(B) - 2) * 1.732; }
  const ev = (B, e) => { if (B.ev && B.ev.length < 400) B.ev.push(e); };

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
    const B = { v: 1, mid: cfg.mid, diff: cfg.diff, rng: (cfg.seed | 0) || 1, tick: 0, h: D.terrain(M), units: [], shells: [], q: [], nid: 1,
      slots: M.slots.map(x => ({ x, u: 0 })), phase: 'player', ep: null, round: 1, wave: 0, wr: 0, sp: [],
      cash: Math.round(M.cash * df.cash), line: M.line, lineMax: M.line, wind: 0, stock: { he: 0, ap: 0, cluster: 0 },
      score: 0, kills: 0, st: { shots: 0, hits: 0, direct: 0, lost: 0, far: 0 }, load: {}, scorch: [], wrecks: [], ev: [] };
    for (const t in cfg.load) B.load[t] = D.stats(t, cfg.load[t]);
    spawnWave(B); newWind(B);
    return B;
  };
  S.pack = function (B) { const o = Object.assign({}, B); delete o.ev; return o; };
  S.unpack = function (o) { const B = Object.assign({}, o); B.ev = []; return B; };

  function newWind(B) {
    const M = D.mission(B.mid), mx = M.wind ? D.DIFF[B.diff].wind : 0;
    B.wind = Math.round((rnd(B) * 2 - 1) * mx);
  }

  /* ---------- waves ---------- */
  function spawnWave(B) {            // bring on everything due this wave-round
    const M = D.mission(B.mid), W = M.waves[B.wave]; if (!W) return;
    if (!B.sp.length) B.sp = W.map(() => 0);
    let n = 0;
    W.forEach((g, gi) => {
      while (B.sp[gi] < g[1] && g[2] + B.sp[gi] * g[3] <= B.wr) { addEnemy(B, g[0], D.SPAWN_X + n * 34 + rnd(B) * 10); B.sp[gi]++; n++; if (g[3] > 0) break; }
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
    const bonus = 30 + B.wave * 6; B.cash += bonus;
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
  S.fire = function (B, id, ang, pow, sk) {
    const u = S.unit(B, id); if (!S.canFire(B, u)) return false;
    [ang, pow] = S.clampAim(ang, pow);
    if (sk && sk !== 'std' && B.stock[sk] > 0) B.stock[sk]--; else sk = 'std';
    u.ang = ang; u.pow = pow; u.fired = 1; B.st.shots++;
    const n = sk === 'std' ? B.load[u.type].shots : 1;
    for (let i = 0; i < n; i++) B.q.push({ at: B.tick + 1 + i * 15, id, ang, pow: pow * (1 - .035 * i), sk });
    B.phase = 'shots'; return true;
  };
  S.deployCost = (B, type) => D.TANKS[type].cost;
  S.deploy = function (B, type, si) {
    const sl = B.slots[si], c = S.deployCost(B, type);
    if (B.phase !== 'player' || !sl || sl.u || !B.load[type] || B.cash < c) return false;
    const st = B.load[type];
    const u = { id: B.nid++, side: 0, type, x: sl.x, r: type === 'ironside' ? 20 : 17, hp: st.hp, hpMax: st.hp, armor: st.armor, slot: si, ang: 45, pow: 60, fired: 0 };
    B.units.push(u); sl.u = u.id; B.cash -= c; ev(B, { t: 'deploy', id: u.id });
    return u.id;
  };
  S.repairCost = (B, u) => u ? Math.ceil((u.hpMax - u.hp) * .45) : 0;
  S.repair = function (B, id) {
    const u = S.unit(B, id), c = S.repairCost(B, u);
    if (B.phase !== 'player' || !u || u.side || c <= 0 || B.cash < c) return false;
    B.cash -= c; u.hp = u.hpMax; ev(B, { t: 'repair', id }); return true;
  };
  S.buy = function (B, sk) {
    const sh = D.SHELLS[sk]; if (B.phase !== 'player' || !sh || !sh.cost || B.cash < sh.cost) return false;
    B.cash -= sh.cost; B.stock[sk] = (B.stock[sk] || 0) + 1; return true;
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
    }
    B.ep = { s: 'move', t: 0 }; ev(B, { t: 'enemyturn' });
    return true;
  };

  /* ---------- shells ---------- */
  function launch(B, u, ang, pow, sk) {
    const st = B.load[u.type], a = ang * Math.PI / 180, v = st.vmax * pow / 100, y0 = S.uy(B, u) - 6;
    const sh = { side: 0, from: u.id, ox: u.x, x: u.x + Math.cos(a) * 24, y: y0 - Math.sin(a) * 24, vx: Math.cos(a) * v, vy: -Math.sin(a) * v,
      dmg: st.dmg * (st.shots > 1 && sk === 'std' ? .72 : 1), blast: st.blast, grav: st.grav, pierce: st.pierce, thru: st.thru, crit: st.crit, first: st.first, giant: st.giant, split: st.split, sm: st.split > 3 ? .55 : .66, sk };
    if (sk === 'he') { sh.dmg *= 1.6; sh.blast *= 1.9; sh.split = 0; }
    if (sk === 'ap') { sh.dmg *= 2.2; sh.blast *= .5; sh.pierce = 1; sh.split = 0; }
    if (sk === 'cluster') { sh.split = Math.max(4, sh.split + 2); sh.sm = .6; }
    B.shells.push(sh); ev(B, { t: 'fire', x: sh.x, y: sh.y, ang, side: 0, id: u.id, big: sh.blast > 44 });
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
    if (E.fly) {                                           // bombers: drop on whatever is underneath
      const t = mine.find(m => Math.abs(m.x - u.x) < 46); if (!t) return;
      B.shells.push({ side: 1, from: u.id, ox: u.x, x: u.x, y: u.y + 14, vx: (t.x - u.x) * .6 + gauss(B) * 8 * df.err, vy: 30, dmg: E.dmg * df.dmg, blast: E.blast, grav: 1, bomb: 1 });
      ev(B, { t: 'bomb', x: u.x, y: u.y }); return;
    }
    const inr = mine.filter(m => u.x - m.x <= E.range && u.x > m.x + 30); if (!inr.length) return;
    const t = E.high ? inr[Math.floor(rnd(B) * inr.length)] : inr.reduce((a, b) => (b.x > a.x ? b : a));
    const y0 = S.uy(B, u) - 8, s = S.solve(B, u.x, y0, t.x, S.uy(B, t), -1, E.vmax, 1, E.high);
    const v = s.v * (1 + gauss(B) * E.acc * df.err), a = (s.ang + gauss(B) * E.acc * 30 * df.err) * Math.PI / 180;
    B.shells.push({ side: 1, from: u.id, ox: u.x, x: u.x - Math.cos(a) * 22, y: y0 - Math.sin(a) * 22, vx: -Math.cos(a) * v, vy: -Math.sin(a) * v, dmg: E.dmg * df.dmg, blast: E.blast, grav: 1 });
    ev(B, { t: 'fire', x: u.x - Math.cos(a) * 22, y: y0 - Math.sin(a) * 22, ang: 180 - s.ang, side: 1, id: u.id, big: E.blast > 36 });
  }

  function hurt(B, u, d, sh, direct) {
    const E = u.side ? D.ENEMIES[u.type] : null;
    if (direct && sh.crit > 1) d *= sh.crit;
    if (sh.first && u.hp >= u.hpMax) d *= 1 + sh.first;
    if (sh.giant && E && E.heavy) d *= 1 + sh.giant;
    d = Math.max(d * .3, d - (sh.pierce ? 0 : (u.armor || 0)));
    d = Math.round(d); if (d <= 0) return;
    u.hp -= d; const y = S.uy(B, u);
    ev(B, { t: 'hit', id: u.id, x: u.x, y, d, direct, side: u.side });
    if (u.side === 1 && sh.side === 0) { B.st.hits++; if (direct) B.st.direct++; }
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
      const E = D.ENEMIES[u.type], far = Math.abs(u.x - (sh.ox || u.x));
      let pts = E.pts * (direct ? 1.25 : 1) * (far > 700 ? 1.2 : 1);
      B.score += Math.round(pts); B.cash += E.cash; B.kills++; if (far > B.st.far) B.st.far = Math.round(far);
      ev(B, { t: 'die', id: u.id, x: u.x, y, type: u.type, side: 1, cash: E.cash, boss: !!E.boss, far: far > 700 });
    } else {
      B.slots[u.slot].u = 0; B.st.lost++;
      ev(B, { t: 'die', id: u.id, x: u.x, y, type: u.type, side: 0 });
    }
  }
  function explode(B, sh, x, y, hitU) {
    const R = sh.blast;
    ev(B, { t: 'boom', x, y, r: R, side: sh.side, air: y < S.gy(B, x) - 14 });
    for (const u of B.units.slice()) {
      if (u.side === sh.side) continue;
      if (u === hitU) { hurt(B, u, sh.dmg * 1.15, sh, true); continue; }
      const d = Math.max(0, Math.hypot(u.x - x, S.uy(B, u) - y) - u.r * .8);
      if (d < R) hurt(B, u, sh.dmg * (1 - d / R) * .9, sh, false);
    }
    if (y > S.gy(B, x) - 16) {                            // dig a crater
      const cr = Math.max(10, R * .8), dep = Math.min(22, cr * .4), i0 = Math.max(26, Math.floor((x - cr) / D.DX)), i1 = Math.min(D.N - 1, Math.ceil((x + cr) / D.DX));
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
        sh.vx += B.wind * dt; sh.vy += g * dt; sh.x += sh.vx * dt; sh.y += sh.vy * dt;
        if (sh.split && pvy < 0 && sh.vy >= 0) {         // breaks apart at the top of its arc
          for (let i = 0; i < sh.split; i++) { const k = (i - (sh.split - 1) / 2); B.shells.push(Object.assign({}, sh, { split: 0, vx: sh.vx * (1 + k * .09), vy: sh.vy + Math.abs(k) * 6, dmg: sh.dmg * sh.sm, blast: sh.blast * .82, kid: 1 })); }
          ev(B, { t: 'split', x: sh.x, y: sh.y }); gone = true; break;
        }
        let hitU = null;
        for (const u of B.units) { if (u.side === sh.side || u.id === sh.skip) continue; const r = u.r * .95; if (Math.abs(u.x - sh.x) < r * 1.25 && Math.abs(S.uy(B, u) - sh.y) < r) { hitU = u; break; } }
        if (hitU) {
          if (sh.thru > 0) { sh.thru--; sh.skip = hitU.id; ev(B, { t: 'boom', x: sh.x, y: sh.y, r: 12, side: sh.side, air: 1 }); hurt(B, hitU, sh.dmg * 1.15, sh, true); }
          else { explode(B, sh, sh.x, sh.y, hitU); gone = true; }
        } else if (sh.y >= S.gy(B, sh.x)) { explode(B, sh, sh.x, S.gy(B, sh.x), null); gone = true; }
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
      B.q.splice(i--, 1); const u = S.unit(B, q.id); if (!u) continue;
      if (u.side === 0) launch(B, u, q.ang, q.pow, q.sk); else enemyShot(B, u);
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
        let at = B.tick + 10;
        for (const u of S.enemies(B).sort((a, b) => a.x - b.x)) {
          if (u.tx != null) { u.x = Math.round(u.tx * 10) / 10; delete u.tx; delete u.fx; }
          const E = D.ENEMIES[u.type];
          if (u.x <= D.BASE_X) {                           // broke through
            B.units.splice(B.units.indexOf(u), 1); B.line = Math.max(0, B.line - E.leak);
            ev(B, { t: 'leak', type: u.type, x: u.x, n: E.leak }); continue;
          }
          if (E.range || E.fly) for (let i = 0; i < (E.shots || 1); i++) { B.q.push({ at, id: u.id }); at += E.shots ? 9 : 16; }
        }
        if (B.line <= 0) { finish(B, false); return; }
        ep.s = 'fire';
      }
    } else if (ep.s === 'fire') {
      if (idle) {
        B.wr++; spawnWave(B);
        let guard = 0; while (!S.enemies(B).length && pending(B) && guard++ < 12) { B.wr++; spawnWave(B); }
        const M = D.mission(B.mid), W = M.waves[B.wave];          // waves don't wait forever: the next one rolls in on a timer
        if (!pending(B) && S.enemies(B).length && B.wave < M.waves.length - 1 && B.wr >= Math.max(...W.map(g => g[2] + (g[1] - 1) * g[3])) + 1) nextWave(B);
        B.round++; B.ep = null; B.phase = 'player'; newWind(B);
        for (const u of S.mine(B)) u.fired = 0;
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
