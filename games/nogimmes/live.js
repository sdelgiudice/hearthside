'use strict';
/* ============ No Gimmes: live matches ============
   2 to 4 players on their own devices, taking turns while the others watch and heckle. Chips are between the players
   only (antes, doubling, the match bet): there are no side bets and nothing is ever won from or lost to the house.
   Runs on the hub's shared live-play system (Hub.openMatch / joinMatch; ADDING_A_GAME.md section 9). No networking of our own.

   WHO JUDGES: THE HOST. A putt is sent once ('putt': aim, speed, hazard clock) and every device plays it out with the
   same physics. When the host's copy stops rolling, the host writes the outcome into the shared state `G` (positions,
   strokes, whose turn, chips) and everyone takes that as the truth. Devices wait for their own animation before showing it.
   Host duties can move: every device keeps its own result for the current putt, and a new host applies it.
   Everything arriving from other players is untrusted: checked for type and range, names escaped.

   G = { ph: lobby|bet|play|end|done, course, ante, bet, k (hole), n (putt counter), P:[{id,name}], turn, d (putter's distance),
         balls:{id:[x,z,strokes,state]} state 0 not teed · 1 in play · 2 holed · 3 picked up,
         sc:{id:[..]}, net:{id}, pot, stake, dbl:[ids], rdy:{}, out:{}, until (ms), last, id }
   Sudden death: tied leaders after the last hole play on (G.po = {ids, n}), hole 1 onwards, until one wins a hole outright.
   Messages: putt {n,dx,dz,sp,t} · dbl · rdy · hk {i}.   Player state (cheap path): {a: aim angle x1000, p: power x100}. */
const HECKLES = ['Miss it. Miss it. Miss it.', '*loud cough*', 'My nan hits it harder.', 'Bold. Wrong, but bold.', 'You have got this. You do not.', 'Is that your real grip?', 'Take your time. We are all aging.', 'Choke.', 'That is a gimme. Oh wait.', 'Double it. Coward.', 'Putt it like you owe me money. You do.', 'That read was a guess.', 'Lag it. You always do.', 'I have seen better strokes at the car wash.', 'Hole is the round thing.', 'Screenshotting this.', 'Three-putt incoming.', 'Tell your chips I said hello.', 'Cardigan looks better on me.', 'Rent free. In your head.', 'Read it like a book. A bad one.', 'Pay up.'];
const LCSS = ['#ff5a4f', '#4aa8ff', '#ffc93a', '#6fe07a'], LHEX = [0xff5a4f, 0x4aa8ff, 0xffc93a, 0x6fe07a];
const Live = (() => {
  let room = null, G = null, sims = {}, roll = null, lastRes = null, queued = null, waiting = false, holeKey = '', honKey = '', setup = { course: 'club', span: 'f', ante: 10, bet: 0, fmt: 'stroke' }, list = [], stopWatch = null, wrote = '', hkAt = 0, uiT = 0, sbN = -1, lastSeen = -1, panel = '';
  const now = () => Date.now(), me = () => room && room.id, seat = id => Math.max(0, G.P.findIndex(p => p.id === id)), nameOf = id => { const p = G.P.find(p => p.id === id); return p ? p.name : '?'; };
  const act = () => G.P.filter(p => !G.out[p.id] && (!G.po || G.po.ids.includes(p.id))), LH = () => holesOf(G.course, G.span), /* the round: front 9, back 9 or all 18 */ def = () => LH()[G.k], tot = id => (G.sc[id] || []).reduce((a, b) => a + b, 0);
  const gap = id => { const d = G.fmt === 'match' ? (G.hwins[me()] || 0) - (G.hwins[id] || 0) : tot(id) - tot(me()), w = G.win || []; return d || !w.length ? d : w.includes(me()) && !w.includes(id) ? 1 : w.includes(id) && !w.includes(me()) ? -1 : 0; };   // how far I beat them by
  const lookOf = id => { if (id === me()) return myLook(); const p = room.players().find(p => p.id === id); return cleanLook(p && p.info && p.info.look); };
  const available = () => !!(window.Hub && Hub.openMatch && window.ONLINE);

  /* ---------- joining and leaving ---------- */
  function open(code) {
    if (!available()) return false; const o = { seats: 4, title: 'No Gimmes', rate: 3, info: { look: myLook() } };
    room = code ? Hub.joinMatch('nogimmes', code, o) : Hub.openMatch('nogimmes', o); if (!room) return false;
    unwatch(); screen = { k: 'live' }; G = null; sims = {}; roll = lastRes = queued = null; holeKey = ''; wrote = ''; lastSeen = -1; S.live = true; S.round = S.match = null; S.mode = 'watch'; S.paused = false; S.ghosts = [];
    for (const o of ['ovStart', 'ovPause', 'ovDone']) $(o).classList.remove('on'); document.body.classList.add('play', 'live', 'inround'); Snd.birds(true);
    room.on('shared', g => { take(g); }); room.on('players', () => ui()); room.on('status', () => ui());
    room.on('host', (id, mine) => { if (mine && G && lastRes && lastRes.n === G.n && G.ph === 'play') hostApply(lastRes.res); ui(); });
    room.on('leave', p => { if (!room.isHost || !G || G.ph === 'lobby' || G.ph === 'done' || !G.P.some(q => q.id === p.id)) return; G.out[p.id] = 1; if (act().length < 2) finish(); else if (G.ph === 'play' && G.turn === p.id && !roll) setTurn(); else if (G.ph === 'bet') tryEndBet(); commit(); });
    room.on('msg', onMsg); if (room.shared) take(room.shared); ui(); return true;
  }
  function leave() {
    if (!room) return; if (G && G.ph !== 'lobby' && G.ph !== 'done') ledger(true);
    try { room.leave(); } catch (e) {} Snd.music('menu'); room = null; G = null; S.live = false; document.body.classList.remove('live'); $('ovLive').classList.remove('on'); View.setLook(myLook()); View.ghosts([]);
  }
  function ledger(quit) {                                       // my chips from this match go into the bankroll, once
    if (!G || !G.id || wrote === G.id || save.led['L' + G.id] || !(me() in G.net)) return; wrote = G.id;
    const net = Math.round(G.net[me()] - (quit ? G.bet : 0)), won = !quit && G.win && G.win.length === 1 && G.win[0] === me();
    const opp = G.P.filter(p => p.id !== me()).map(p => [p.id, p.name, gap(p.id), 0]);
    save.led['L' + G.id] = [net, won ? 1 : 0, now(), quit ? [] : opp]; chipsChanged(); writeSave(); if (won) cardiganCheck(opp.map(x => x[0]), opp.map(x => x[1]).join(' and '));
    if (won) { const others = G.P.filter(p => p.id !== me()), d = Math.min.apply(null, others.map(p => gap(p.id))); ONLINE.event('matchwon', { text: `beat ${others.map(p => p.name).join(' and ')} ${G.po ? 'in sudden death' : G.dec ? `${G.dec[0]} and ${G.dec[1]}` : `by ${d} ${G.fmt === 'match' ? 'hole' : 'stroke'}${d === 1 ? '' : 's'}`} live at ${worldOf(G.course).name}${spanOf(G.span) === 'f' ? '' : ' (' + SPAN[G.span] + ')'}` + (net > 0 ? ` and took ${net} chips.` : '.') + (others[0] ? lowPoint(others[0].name, G.sc[others[0].id] || [], LH()) : '') }); }
  }

  /* ---------- the shared state arrives ---------- */
  function clean(g) {
    try {
      if (!g || typeof g !== 'object' || !['lobby', 'bet', 'play', 'end', 'done'].includes(g.ph) || !worldOf(g.course) || !ANTES.includes(g.ante) || !BETS.includes(g.bet)) return null;
      g.fmt = g.fmt === 'match' ? 'match' : 'stroke'; if (!g.hwins || typeof g.hwins !== 'object') g.hwins = {};
      g.span = spanOf(g.span); if (g.span !== 'f' && !hasBack(g.course)) g.span = 'f';
      if (g.ph === 'lobby') return { ph: 'lobby', course: g.course, span: g.span, ante: g.ante, bet: g.bet, fmt: g.fmt };
      if (!Array.isArray(g.P) || g.P.length < 2 || g.P.length > 4 || !isInt(g.k, 0, holesOf(g.course, g.span).length - 1) || !isInt(g.n, 0, 9999)) return null;
      g.P = g.P.map(p => ({ id: String(p.id), name: String(p.name || '?').slice(0, 16) }));
      for (const k of ['balls', 'sc', 'net', 'side', 'out', 'rdy', 'sb']) if (!g[k] || typeof g[k] !== 'object') g[k] = {};
      for (const p of g.P) { const b = g.balls[p.id]; if (!Array.isArray(b) || !b.every(Number.isFinite)) g.balls[p.id] = [0, 0, 0, 0]; if (!Array.isArray(g.sc[p.id])) g.sc[p.id] = []; g.sc[p.id] = g.sc[p.id].filter(n => isInt(n, 1, 8)).slice(0, 18); g.net[p.id] = +g.net[p.id] || 0; }
      if (g.po) { if (!Array.isArray(g.po.ids) || !isInt(g.po.n, 0, 9)) g.po = null; else g.po.ids = g.po.ids.map(String); }
      g.pot = +g.pot || 0; g.stake = +g.stake || 0; g.until = +g.until || 0; g.d = +g.d || 0; if (!Array.isArray(g.dbl)) g.dbl = []; g.id = String(g.id || '').slice(0, 24); return g;
    } catch (e) { return null; }
  }
  function take(g) { g = clean(g); if (!g) return; if (roll) { waiting = g; return; } G = g; sync(); }
  function commit() { if (room && room.isHost) { room.share(G); sync(); } }
  function sync() {
    waiting = false; if (!G || G.ph === 'lobby') return ui();
    const key = G.id + ':' + G.k + ':' + (G.po ? G.po.n : '');
    if (key !== holeKey) { holeKey = key; S.hole = Sim.prep(def()); S.hi = holeIndex(S.hole.id); View.loadHole(S.hole); S.clock = 0; sims = {}; lastSeen = -1; Snd.music('live'); }
    if (G.ph === 'play' && G.turn && honKey !== key && G.P.every(p => G.balls[p.id][3] === 0)) { honKey = key; if (G.k > 0 || G.po) sayText(G.turn === me() ? 'You have the honors. Lowest score on the last hole tees off first.' : nameOf(G.turn) + ' has the honors.'); }
    const h = S.hole; sims = {};
    for (const p of G.P) { const b = G.balls[p.id]; if (G.out[p.id]) continue; if (b[3] === 1) sims[p.id] = Sim.create(h, b[0], b[1]); else if (b[3] === 0 && G.turn === p.id && G.ph === 'play') sims[p.id] = Sim.create(h, h.tee.x, h.tee.z); }
    const mine = G.ph === 'play' && G.turn === me(); S.sim = sims[G.turn] || Sim.create(h, h.cup.x, h.cup.z); S.sim.clock = S.clock;
    S.mode = mine ? 'aim' : 'watch'; S.drag = null; S.power = 0; S.kb = false; View.resetBall(); View.setLook(G.turn && G.ph === 'play' ? lookOf(G.turn) : myLook()); View.setBall(S.sim.b, 0);
    if (G.ph === 'play' && G.n !== lastSeen) { lastSeen = G.n; View.cam.yaw = View.aimYawToCup(S.sim.b); S.over = false; if (mine) { Snd.ui(); say('yourturn'); } announce(); }
    if (G.ph === 'done') ledger(false);
    if (queued && queued.n === G.n) { const q = queued; queued = null; startRoll(q); }
    ui();
  }
  function announce() {                                         // what the last putt did, for everyone
    const L = G.last; if (!L || L.n !== G.n - 1 || L.said) return; L.said = 1;
  }

  /* ---------- host: running the match ---------- */
  function start() {
    if (!room.isHost) return; const P = room.players().slice(0, 4).map(p => ({ id: p.id, name: String(p.name || '?').slice(0, 16) })); if (P.length < 2) return;
    G = { v: 1, ph: 'play', id: (room.code || 'M') + now().toString(36), course: setup.course, span: hasBack(setup.course) ? spanOf(setup.span) : 'f', ante: setup.ante, bet: setup.bet, fmt: setup.fmt, hwins: {}, k: 0, n: 0, P, turn: null, d: 0, balls: {}, sc: {}, net: {}, side: {}, out: {}, pot: 0, stake: 0, dbl: [], rdy: {}, sb: {}, until: 0, last: null, win: null };
    for (const p of P) { G.sc[p.id] = []; G.net[p.id] = 0; } room.lock(true); beginHole(0); commit();
  }
  function beginHole(k) { G.k = k; G.turn = null; G.stake = G.ante; G.dbl = []; G.rdy = {}; G.sb = {}; for (const p of G.P) G.balls[p.id] = [0, 0, 0, 0]; if (G.ante) { G.ph = 'bet'; G.until = now() + 12000; } else { G.ph = 'play'; setTurn(); } }
  function tryEndBet() { if (G.ph === 'bet' && act().every(p => G.rdy[p.id])) endBet(); }
  function endBet() { for (const p of act()) { G.net[p.id] -= G.stake; G.pot += G.stake; } G.ph = 'play'; setTurn(); }
  /* Honors: the lowest score on the hole just played tees off first. A tie there is settled by the hole before, and so on
     back to the first tee, where it is the order people sat down in. Worked out from the scores, so nothing extra is stored. */
  function honors() {
    const L = G.po && G.po.last, sd = id => L && isInt(L[id], 1, 8) ? L[id] : 0;
    return G.P.slice().sort((a, b) => { let d = sd(a.id) && sd(b.id) ? sd(a.id) - sd(b.id) : 0; const x = G.sc[a.id] || [], y = G.sc[b.id] || []; for (let i = Math.min(x.length, y.length) - 1; i >= 0 && !d; i--) d = x[i] - y[i]; return d || seat(a.id) - seat(b.id); });
  }
  function setTurn() {
    const h = Sim.prep(def()), A = act().filter(p => G.balls[p.id][3] < 2); if (!A.length) return endHole();
    const n = G.P.length; let next = null;
    for (const p of honors()) if (!next && A.includes(p) && G.balls[p.id][3] === 0) next = p;       /* tee off by honors */
    if (!next) { let far = -1; for (const p of A) { const b = G.balls[p.id], d = Math.hypot(h.cup.x - b[0], h.cup.z - b[1]); if (d > far) { far = d; next = p; } } }   // then farthest from the cup
    const b = G.balls[next.id], x = b[3] ? b[0] : h.tee.x, z = b[3] ? b[1] : h.tee.z;
    G.turn = next.id; G.n++; G.sb = {}; G.d = +Math.hypot(h.cup.x - x, h.cup.z - z).toFixed(2); G.until = now() + 45000;
  }
  function hostApply(res) {
    if (!room.isHost || !G || G.ph !== 'play') return; const id = G.turn, h = Sim.prep(def()); let sunk = false; lastRes = null;
    for (const p of G.P) { const r = res[p.id], b = G.balls[p.id]; if (!r) continue; const pen = r[2] !== 'rest' && r[2] !== 'holed';
      if (p.id === id) { b[2]++; if (b[3] === 0) { b[0] = h.tee.x; b[1] = h.tee.z; b[3] = 1; } if (r[2] === 'holed') { b[3] = 2; sunk = true; } else if (pen) b[2]++; else { b[0] = r[0]; b[1] = r[1]; } if (b[3] !== 2 && b[2] >= 8) { b[2] = 8; b[3] = 3; } }
      else if (r[2] === 'holed') { b[3] = 2; if (b[2] < 1) b[2] = 1; } else if (!pen) { b[0] = r[0]; b[1] = r[1]; } }
    { const bs = lastBs || []; lastBs = null; if (!G.bs) G.bs = {}; const t = G.bs[id] || (G.bs[id] = [0, 0, 0]); for (const x of bs) { if (x[1] === 'away') t[0]++; else if (x[1] === 'off') t[1]++; else if (x[1] === 'carom') t[2]++; } }
    G.last = { n: G.n, id, sunk, res: res[id] ? res[id][2] : 'rest' }; setTurn(); commit();
  }
  function suddenHole() { G.k = G.po.n % 9; G.turn = null; G.stake = 0; G.dbl = []; G.rdy = {}; G.sb = {}; for (const p of G.P) G.balls[p.id] = [0, 0, 0, 0]; G.ph = 'play'; setTurn(); }
  function payOut(win) { const n = G.P.length; if (!G.paid) { G.paid = 1; for (const p of G.P) G.net[p.id] -= G.bet; } const each = Math.floor((G.bet * n + G.pot) / (win.length || 1)); win.forEach(id => G.net[id] += each); G.pot = 0; G.win = win; G.turn = null; G.ph = 'done'; }
  function endHole() {
    if (G.po) {                                                 // an extra hole: lowest alone wins it all, anyone beaten drops out
      let lo = 99, who = []; const sc = {}; for (const p of act()) { const s = Math.max(1, Math.min(8, G.balls[p.id][2])); sc[p.id] = s; if (s < lo) { lo = s; who = [p.id]; } else if (s === lo) who.push(p.id); }
      G.po.last = sc; G.po.n++; if (who.length === 1 || G.po.n >= 9) return payOut(who);
      G.po.ids = who; G.hw = null; G.hp = 0; G.turn = null; G.ph = 'end'; G.until = now() + 6000; return;
    }
    let lo = 99, who = []; for (const p of G.P) { const b = G.balls[p.id], s = G.out[p.id] ? 8 : Math.max(1, Math.min(8, b[2])); G.sc[p.id][G.k] = s; if (G.out[p.id]) continue; if (s < lo) { lo = s; who = [p.id]; } else if (s === lo) who.push(p.id); }
    G.hw = who.length === 1 ? who[0] : null; G.hp = G.pot; if (G.hw) { G.net[G.hw] += G.pot; G.pot = 0; G.hwins[G.hw] = (G.hwins[G.hw] || 0) + 1; }
    if (G.fmt === 'match') { const o = act().map(p => G.hwins[p.id] || 0).sort((a, b) => b - a), left = LH().length - 1 - G.k; if (o.length > 1 && left > 0 && o[0] - o[1] > left) G.dec = [o[0] - o[1], left]; }   /* real match play: over once nobody can catch the leader */
    G.turn = null; G.ph = 'end'; G.until = now() + 7000;
  }
  function finish() {
    const A = act(); let lo = 1e9, win = [];
    if (G.po) return payOut(A.map(p => p.id));                  // someone left mid sudden death: whoever is still here takes it
    for (const p of A) { const t = G.fmt === 'match' ? -(G.hwins[p.id] || 0) : tot(p.id); /* match play: most holes won */ if (t < lo) { lo = t; win = [p.id]; } else if (t === lo) win.push(p.id); }
    if (win.length > 1 && G.k >= LH().length - 1) { G.po = { ids: win, n: 0, last: null }; G.hw = null; G.hp = 0; G.turn = null; G.ph = 'end'; G.until = now() + 6000; return; }   // all square: sudden death
    payOut(win);
  }
  function hostTick() {
    if (!room.isHost || !G || roll || waiting) return; const t = now();
    if (G.ph === 'bet' && t > G.until) { endBet(); commit(); }
    else if (G.ph === 'end' && t > G.until) { if (G.po) { if (act().length < 2) finish(); else suddenHole(); } else if (G.k >= LH().length - 1 || act().length < 2 || G.dec) finish(); else beginHole(G.k + 1); commit(); }
    else if (G.ph === 'play' && t > G.until) { const s = sims[G.turn], h = S.hole; if (!s) { setTurn(); return commit(); }       // shot clock ran out: a gentle nudge at the cup
      const q = { n: G.n, dx: Math.round((h.cup.x - s.b.x) * 1000) || 1, dz: Math.round((h.cup.z - s.b.z) * 1000), sp: 4500, t: S.clock }; room.send('putt', q); startRoll(q); talk(`${nameOf(G.turn)} ran out of time.`); }
  }

  /* ---------- putts ---------- */
  function putt(dx, dz, power) {
    if (!G || G.ph !== 'play' || G.turn !== me() || roll) return;
    const q = { n: G.n, dx: Math.round(dx * 10000), dz: Math.round(dz * 10000), sp: Math.round(Sim.VMAX * Math.pow(Math.max(.03, power), .85) * 1000), t: S.clock };
    room.send('putt', q); startRoll(q); Snd.putt(power); $('hint').classList.remove('on');
  }
  function startRoll(q) {
    if (!G || roll) return; if (q.n !== G.n || G.ph !== 'play') { if (q.n > G.n) queued = q; return; }
    const s = sims[G.turn]; if (!s) return; roll = { n: q.n, id: G.turn, L: G.P.map(p => sims[p.id]).filter(Boolean), ids: G.P.filter(p => sims[p.id]).map(p => p.id) };
    for (const x of roll.L) { x.result = null; x.knocked = false; x.pre = [x.b.x, x.b.z]; } Sim.shoot(s, q); S.sim = s; S.mode = 'roll'; S.acc = 0; S.drag = null; S.power = 0; View.setAim(s.b, 0, 0, 0); if (G.turn !== me()) Snd.putt(.5); ui();
  }
  function rolled() {
    const res = {}; roll.L.forEach((s, i) => { res[roll.ids[i]] = [+s.b.x.toFixed(3), +s.b.z.toFixed(3), s.result || 'rest']; });
    const roll_id = roll.id, mineRes = res[roll.id][2], mine = roll.id === me(), n = roll.n, bs = bashes(roll, mineRes); lastRes = { n, res, bs }; roll = null; S.mode = 'watch'; S.clock = S.sim.clock;
    bashShow(roll_id, bs);
    if (mineRes === 'holed') { View.dropBall(); Snd.cup(); { const c = S.hole.cup; View.burst(c.x, Sim.heightAt(S.hole, c.x, c.z), c.z, lookOf(roll_id).fx); } if (mine) { Snd.clap(8); say('livein'); } else say('theirin'); } else if (mineRes !== 'rest') say(mineRes); else { const h = S.hole, d = Math.hypot(h.cup.x - S.sim.b.x, h.cup.z - S.sim.b.z); if (d < .75) { say('close'); Snd.groan(); } }
    if (room.isHost && G.n === n) setTimeout(() => { if (room && G && G.n === n) { lastBs = bs; hostApply(res); } }, mineRes === 'holed' ? 900 : 350);
    else if (waiting) setTimeout(() => { if (waiting) { G = waiting; sync(); } }, mineRes === 'holed' ? 900 : 350);
  }
  function onMsg(kind, d, pl) {
    if (!G || !pl || !d && kind !== 'dbl' && kind !== 'rdy') return; const id = pl.id;
    if (kind === 'hk') { if (isInt(d.i, 0, HECKLES.length - 1)) talk(HECKLES[d.i], id); return; }
    if (kind === 'putt') { if ((id === G.turn || id === room.host || roll || waiting) && isInt(d.n, 0, 9999) && isInt(d.dx, -2e5, 2e5) && isInt(d.dz, -2e5, 2e5) && isInt(d.sp, 0, 15000) && isInt(d.t, 0, 1e9)) { if (roll || waiting) queued = d; else startRoll(d); } return; }
    if (!room.isHost || !(id in G.net) || G.out[id]) return;
    if (kind === 'dbl') double(id); else if (kind === 'rdy') { if (G.ph === 'bet') { G.rdy[id] = 1; tryEndBet(); commit(); } }
  }
  /* ---------- bashing: what a putt did to the other balls ----------
     A ball knocked somewhere else on the course stays there. One knocked into water or off the course goes back where it
     was, at no cost, so a wild smash gains nothing and a measured nudge does. Holing out off another ball is a carom. */
  let lastBs = null;
  function bashes(R, mineRes) {
    const h = S.hole, out = []; let touched = null;
    R.L.forEach((s, i) => { const id = R.ids[i]; if (id === R.id || !s.knocked || !s.pre) return; touched = touched || id; const d0 = Math.hypot(h.cup.x - s.pre[0], h.cup.z - s.pre[1]), d1 = Math.hypot(h.cup.x - s.b.x, h.cup.z - s.b.z), r = s.result || 'rest';
      out.push([id, r === 'holed' ? 'in' : r !== 'rest' ? 'off' : d1 - d0 > .3 ? 'away' : d0 - d1 > .3 ? 'closer' : 'nudge', +(d1 - d0).toFixed(1)]); });
    if (touched && mineRes === 'holed') out.push([touched, 'carom', 0]);
    return out;
  }
  function bashShow(by, bs) {
    if (!bs.length) return; const pr = { carom: 6, off: 5, in: 4, away: 3, closer: 2, nudge: 1 }, x = bs.slice().sort((a, b) => pr[b[1]] - pr[a[1]])[0], v = nameOf(x[0]), p = nameOf(by), k = x[1]; if (k === 'nudge') return;
    const big = k === 'carom' ? 'CAROM!' : k === 'off' ? 'BASHED OFF!' : k === 'away' ? 'BASHED!' : k === 'in' ? 'CHARITY' : 'TOO KIND';
    const line = k === 'carom' ? `${p} holes it off ${v}. Filthy.` : k === 'off' ? `${v} went for a swim and gets put back. All that muscle for nothing, ${p}.` : k === 'away' ? `${p} sends ${v} ${x[2]} paces further from the cup. It stays there.` : k === 'in' ? `${p} knocked ${v} into the cup. It counts.` : `${p} bumped ${v} ${-x[2]} paces closer. Thanks, pal.`;
    let el = $('bashPop'); if (!el) { el = document.createElement('div'); el.id = 'bashPop'; document.body.appendChild(el); }
    el.innerHTML = `<b>${big}</b><span>${esc(line)}</span>`; el.className = ''; void el.offsetWidth; el.className = 'on ' + k; clearTimeout(bashShow.t); bashShow.t = setTimeout(() => { el.className = ''; }, 3600);
    if (k === 'carom') { Snd.clap(14); const c = S.hole.cup, y = Sim.heightAt(S.hole, c.x, c.z); for (let i = 0; i < 2; i++) setTimeout(() => View.burst(c.x, y, c.z, 'fireworks'), 250 + i * 350); } else if (k === 'away') Snd.clap(5); else if (k === 'off' || k === 'closer') Snd.groan();
  }
  function bashLine() { const B = G.bs || {}, L = G.P.map(p => [p, B[p.id] || [0, 0, 0]]).filter(x => x[1][0] + x[1][1] + x[1][2]); if (!L.length) return ''; L.sort((a, b) => b[1][0] + b[1][2] * 2 - a[1][0] - a[1][2] * 2);
    return '<p class="dim">Bashing: ' + L.map(x => `<b style="color:${LCSS[seat(x[0].id)]}">${esc(x[0].name)}</b> ${x[1][0]} bashed away` + (x[1][2] ? `, ${x[1][2]} carom${x[1][2] === 1 ? '' : 's'}` : '') + (x[1][1] ? `, ${x[1][1]} wasted off the course` : '')).join(' · ') + '</p>'; }
  function double(id) { if (G.ph !== 'bet' || G.dbl.length >= 2 || G.dbl.includes(id)) return; G.dbl.push(id); G.stake *= 2; G.rdy = {}; G.until = now() + 8000; commit(); }


  /* ---------- every frame ---------- */
  function update(dt) {
    if (!room) return; hostTick();
    if (roll) { S.acc += dt; let n = 0; while (S.acc >= Sim.DT && n++ < 60 && roll.L.some(s => !s.b.rest)) { Sim.stepAll(roll.L); S.acc -= Sim.DT; for (const s of roll.L) { for (const e of s.ev) if (e.k === 'click') { Snd.wall(e.v + 2); say('knock'); } if (s !== S.sim) s.ev.length = 0; } if (S.sim.ev.length) { for (const e of S.sim.ev) if (e.k === 'holed') e.k = 'x'; events(); } }
      if (roll.L.every(s => s.b.rest)) rolled(); }
    else if (G && G.ph === 'play') {
      if (G.turn === me()) { const p = S.drag ? S.power : S.kb ? S.kbPower : 0, f = S.drag ? { x: S.ax, z: S.az } : View.dirOf(View.cam.yaw); room.state({ a: Math.round(Math.atan2(f.x, -f.z) * 1000), p: Math.round(p * 100) }); }
      else { const pl = room.players().find(p => p.id === G.turn), st = pl && pl.state; if (st && isInt(st.a, -7000, 7000) && isInt(st.p, 1, 100) && sims[G.turn]) View.setAim(S.sim.b, Math.sin(st.a / 1000), -Math.cos(st.a / 1000), st.p / 100); else View.setAim(S.sim.b, 0, 0, 0); }
    }
    if ((uiT -= dt) <= 0) { uiT = .25; tick(); }
  }
  function balls() { if (!G || !G.P) return []; return G.P.filter(p => sims[p.id] && sims[p.id] !== S.sim).map(p => ({ sim: sims[p.id], color: LHEX[seat(p.id)], look: lookOf(p.id), solid: true, gone: sims[p.id].result === 'holed' })); }

  /* ---------- screens ---------- */
  function talk(text, from) { const t = $('talk'); t.innerHTML = (from ? `<b style="color:${LCSS[seat(from)]}">${esc(nameOf(from))}:</b> ` : '') + esc(text); t.classList.add('on'); clearTimeout(talk.t); talk.t = setTimeout(() => t.classList.remove('on'), 3800); if (from) Snd.ui(); }
  function table() {
    if (!G || !G.P) return ''; const all = LH(), mp = G.fmt === 'match'; let t = '';
    for (let o = 0; o < all.length; o += 9) {                    /* one table per nine; the totals and chips sit on the last one */
      const H = all.slice(o, o + 9), last = o + 9 >= all.length, two = all.length > 9, sum = A => A.reduce((a, b) => a + (b || 0), 0);
      t += '<table class="sc"><tr><th>Hole</th>' + H.map((h, i) => `<td${o + i === G.k && G.ph !== 'done' && !G.po ? ' class="now"' : ''}>${h.n}</td>`).join('') + (two && !mp ? `<td>${o ? 'In' : 'Out'}</td>` : '') + (last ? `<td>${mp ? 'Won' : 'Tot'}</td><td>Chips</td>` : '') + '</tr><tr><th>Par</th>' + H.map(h => `<td>${h.par}</td>`).join('') + (two && !mp ? `<td>${sum(H.map(h => h.par))}</td>` : '') + (last ? `<td>${mp ? '' : sum(all.map(h => h.par))}</td><td></td>` : '') + '</tr>';
      for (const p of G.P) { const sc = G.sc[p.id], n = Math.round(G.net[p.id]); t += `<tr${G.out[p.id] ? ' class="outp"' : ''}><th style="color:${LCSS[seat(p.id)]}">${esc(p.name)}${cardTag(p.id)}</th>` + H.map((h, i) => sc[o + i] == null ? '<td></td>' : `<td class="${sc[o + i] < h.par ? 'under' : sc[o + i] > h.par ? 'over' : ''}">${sc[o + i]}</td>`).join('') + (two && !mp ? `<td>${sum(sc.slice(o, o + 9)) || ''}</td>` : '') + (last ? `<td><b>${mp ? G.hwins[p.id] || 0 : tot(p.id) || ''}</b></td><td class="${n > 0 ? 'under' : n < 0 ? 'over' : ''}">${n > 0 ? '+' : ''}${n}</td>` : '') + '</tr>'; }
      t += '</table>'; }
    return t;
  }
  function tick() {                                             // the bits that count down
    if (!G) return; const left = Math.max(0, Math.ceil((G.until - now()) / 1000));
    if (G.ph === 'play') $('liveClock').textContent = roll ? '' : left <= 20 ? left + 's' : ''; else $('liveClock').textContent = '';
    const c = $('liveCount'); if (c) c.textContent = left;
  }
  function ui() {
    if (!room) return; const st = room.status, ov = $('ovLive'), body = $('liveBody'), P = room.players(), host = P.find(p => p.host), iAm = room.isHost;
    if (iAm && !G && st === 'open') { G = { ph: 'lobby', course: setup.course, span: setup.span, ante: setup.ante, bet: setup.bet, fmt: setup.fmt }; room.share(G); }
    const bad = { off: 'Live play is not available right now.', full: 'That match is full.', started: 'That match has already started.', gone: 'That match is no longer there.', closed: 'The match has closed.' }[st];
    let h = '', title = 'Live match', sub = '', key = '';
    if (bad) { title = 'Live match'; sub = bad; h = '<div class="row"><button class="primary" data-l="quit">Back</button></div>'; key = 'bad' + st; }
    else if (st === 'elsewhere') { sub = 'You have this match open on another device.'; h = '<div class="row"><button class="primary" data-l="here">Play here</button><button data-l="quit">Leave</button></div>'; key = 'else'; }
    else if (!G || G.ph === 'lobby') {
      const L = G || setup; sub = st === 'connecting' ? 'Connecting…' : `Code ${esc(room.code || '')} · others tap Join in the Hearthside room, or in Head to Head here`;
      h = '<p>' + P.map((p, i) => `<b style="color:${LCSS[i % 4]}">${esc(String(p.name).slice(0, 16))}</b>`).join(' · ') + '</p>';
      const opt = (a, v, label, on) => `<button data-l="${a}" data-v="${v}" class="${on ? 'lit' : ''}"${iAm ? '' : ' disabled'}>${label}</button>`;
      h += '<p class="dim">Balls bash. Knock a rival further from the cup and it stays there. Knock them off the course and they just get put back, so use some touch. Hole it off their ball for a carom.</p><p class="dim">Course</p><div class="row">' + WORLDS.map(w => opt('course', w.id, w.short, L.course === w.id)).join('') + '</div><p class="dim">Holes</p><div class="row">' + opt('span', 'f', 'Front 9', spanOf(L.span) === 'f') + (hasBack(L.course) ? opt('span', 'b', 'Back 9', L.span === 'b') + opt('span', 'a', 'All 18', L.span === 'a') : '') + '</div><p class="dim">Scoring</p><div class="row">' + opt('fmt', 'stroke', 'Stroke play', L.fmt !== 'match') + opt('fmt', 'match', 'Match play', L.fmt === 'match') + `</div><p class="dim">${L.fmt === 'match' ? 'Most holes won takes the match. A tied hole goes to nobody.' : 'Fewest total strokes wins.'}</p>` + '<p class="dim">Chips on each hole (can be doubled before every hole)</p><div class="row">' + ANTES.map(a => opt('ante', a, a || 'None', L.ante === a)).join('') + '</div><p class="dim">Chips on the whole match</p><div class="row">' + BETS.map(a => opt('bet', a, a || 'None', L.bet === a)).join('') + '</div>';
      h += '<div class="row">' + (iAm ? `<button class="primary" data-l="start"${P.length < 2 ? ' disabled' : ''}>${P.length < 2 ? 'Waiting for players' : 'Start with ' + P.length}</button>` : `<span class="dim">Waiting for ${esc(host ? host.name : 'the host')} to start.</span>`) + '<button data-l="link">Send invite link</button><button data-l="quit">Leave</button></div>';
      key = 'lobby' + P.map(p => p.id).join() + JSON.stringify(L) + iAm + st;
    } else if (G.ph === 'bet') {
      const d = def(), n = act().length; title = `Hole ${d.n} · ${d.name}`; sub = `Par ${d.par} · ${G.stake} chips each` + (G.pot ? ` · ${G.pot} carried over` : '');
      h = `<p class="big2">${G.stake * n + G.pot} in the pot</p>` + (G.dbl.length ? `<p>${G.dbl.map(id => `<b style="color:${LCSS[seat(id)]}">${esc(nameOf(id))}</b>`).join(' and ')} doubled it.</p>` : '') + '<div class="row">' + (G.dbl.length < 2 && !G.dbl.includes(me()) ? `<button data-l="dbl">Double it</button>` : '') + `<button class="primary" data-l="rdy"${G.rdy[me()] ? ' disabled' : ''}>${G.rdy[me()] ? 'Ready' : 'I am ready'}</button></div><p class="dim">Starting in <span id="liveCount"></span>s</p>` + table();
      key = 'bet' + G.k + G.stake + JSON.stringify(G.rdy);
    } else if (G.ph === 'end' && G.po) {
      title = 'Sudden death'; const L = G.po.last; sub = (L ? Object.keys(L).map(id => `${nameOf(id)} ${L[id]}`).join(' · ') + '. Still tied. ' : `All square after ${LH().length}. `) + G.po.ids.map(nameOf).join(' and ') + ' play on: first to win a hole takes it.'; h = table() + '<p class="dim">Next hole in <span id="liveCount"></span>s</p>'; key = 'sd' + G.po.n;
    } else if (G.ph === 'end') {
      const d = def(); title = `Hole ${d.n} done`; sub = G.hw ? `${nameOf(G.hw)} takes it` + (G.hp ? ` and ${G.hp} chips` : '') : 'Tied' + (G.hp ? `: ${G.hp} chips carry over` : ''); h = table() + '<p class="dim">Next hole in <span id="liveCount"></span>s</p>'; key = 'end' + G.k;
    } else if (G.ph === 'done') {
      const w = G.win || []; title = w.includes(me()) ? w.length > 1 ? 'Match tied' : 'You win!' : w.length ? `${nameOf(w[0])} wins` : 'Match over'; const n = Math.round(G.net[me()] || 0); sub = (G.dec ? `Won ${G.dec[0]} and ${G.dec[1]} · ` : '') + (n ? `You ${n > 0 ? 'won' : 'lost'} ${Math.abs(n)} chips` : 'No chips changed hands');
      h = table() + bashLine() + '<div class="row"><button class="primary" data-l="quit">Main menu</button></div>'; key = 'done';
    }
    const show = !!h; ov.classList.toggle('on', show); if (show && key !== panel) { $('liveT').textContent = title; body.innerHTML = h; } if (show) $('liveS').textContent = sub; panel = show ? key : ''; if (show) tick();
    /* the strip of players, and what a watcher can do */
    const bar = $('liveBar'), ctl = $('liveCtl'); if (!G || !G.P || G.ph === 'lobby') { bar.innerHTML = ''; ctl.innerHTML = ''; return; }
    bar.innerHTML = G.P.map(p => { const b = G.balls[p.id], s = b[3] === 2 ? 'in ' + b[2] : b[3] === 3 ? 'picked up' : b[2] ? b[2] + ' played' : ''; return `<span class="lp${G.turn === p.id && G.ph === 'play' ? ' on' : ''}${G.out[p.id] ? ' outp' : ''}"><i style="background:${LCSS[seat(p.id)]}"></i>${esc(p.id === me() ? 'You' : p.name)}${cardTag(p.id)}<small>${s || '&nbsp;'}</small></span>`; }).join('');
    const d = def(); $('hName').textContent = `${d.n}. ${d.name}`; $('hSub').textContent = (G.po ? 'Sudden death · ' : '') + `Par ${d.par}` + (G.pot ? ` · pot ${G.pot}` : '') + (st === 'down' ? ' · reconnecting…' : '');
    let c = ''; if (G.ph === 'play') c += '<button data-l="hk">Trash talk</button>';
    const ck = c + (G.ph === 'play' ? G.n : ''); if (ctl.dataset.k !== ck) { ctl.dataset.k = ck; ctl.innerHTML = c; }
  }
  function click(e) {
    const b = e.target.closest('button[data-l]'); if (!b || !room) return; const a = b.dataset.l, v = b.dataset.v; Snd.unlock(); Snd.ui();
    if (a === 'quit') { leave(); document.body.classList.remove('play'); S.mode = 'menu'; Snd.birds(false); showH2H(); }
    else if (a === 'link') { if (room.code) shareLink(`${meId().name} has a live No Gimmes match open. Get in here.`, gameUrl() + '?join=' + room.code, b); }
    else if (a === 'here') room.takeOver(); else if (a === 'start') start();
    else if (a === 'course' || a === 'span' || a === 'ante' || a === 'bet' || a === 'fmt') { if (!room.isHost) return; setup[a] = a === 'course' || a === 'fmt' || a === 'span' ? v : +v; setup.span = hasBack(setup.course) ? spanOf(setup.span) : 'f'; G = { ph: 'lobby', course: setup.course, span: setup.span, ante: setup.ante, bet: setup.bet, fmt: setup.fmt }; room.share(G); ui(); }
    else if (a === 'dbl') { if (room.isHost) double(me()); else room.send('dbl', {}); b.disabled = true; }
    else if (a === 'rdy') { if (room.isHost) { G.rdy[me()] = 1; tryEndBet(); commit(); } else room.send('rdy', {}); b.disabled = true; b.textContent = 'Ready'; }

    else if (a === 'hk') { const l = $('hkList'); l.innerHTML = HECKLES.map((t, i) => `<button data-l="say" data-v="${i}">${esc(t)}</button>`).join('') + '<button data-l="hkx">Close</button>'; l.classList.toggle('on'); }
    else if (a === 'hkx') $('hkList').classList.remove('on');
    else if (a === 'say') { $('hkList').classList.remove('on'); if (now() - hkAt < 1500) return; hkAt = now(); room.send('hk', { i: +v }); talk(HECKLES[+v], me()); }
  }
  /* open matches, for the Join list in Head to Head */
  function watch(cb) { if (!available() || !Hub.watchMatches || stopWatch) return; stopWatch = Hub.watchMatches(L => { list = (L || []).filter(m => m.game === 'nogimmes' && /^[A-Z0-9]{4}$/.test(m.code)).map(m => ({ code: m.code, host: String(m.host || '?').slice(0, 16), players: +m.players || 1, seats: +m.seats || 4, full: !!m.full })); cb(); }); }
  function unwatch() { if (stopWatch) stopWatch(); stopWatch = null; }
  return { available, open, leave, update, putt, balls, table, watch, unwatch, click, joinable: () => list, _test: () => ({ room, commit, setTurn, sims }), get on() { return !!room; }, get G() { return G; } };
})();
