'use strict';
/* ============ No Gimmes ============
   FIRST PLAYABLE: the putting feel on two practice holes. Tours, matches, chips and the rest build on this.
   sim.js = where the ball goes (deterministic) · holes.js = hole shapes · view.js = 3D drawing · audio.js = sound.
   This file: rules of a hole, pull-back-and-release input, camera turning, menus, pause and saving. */
const $ = id => document.getElementById(id);
const cv = $('cv'), fx = $('fx'), fg = fx.getContext('2d');
const MAX_STROKES = 8, TOUCH = matchMedia('(pointer:coarse)').matches;
let W = 0, H = 0;

/* ---------- save ---------- */
const LOCAL_KEY = 'nogimmes-save';
/* best = fewest strokes per hole · cb = best 9-hole total per course · run = the hole or round in progress, so leaving never loses it */
/* mm = my side of each match · led = ledger of settled matches {id: [chips, won, when]} · loans, earned, chipsHi = bankroll (see match.js) */
let save = { v: 2, best: {}, cb: {}, run: null, runAt: 0, plays: 0, mute: false, mm: {}, led: {}, loans: 0, earned: 0, chipsHi: 500, turns: 0,
  look: null, own: {}, rv: {}, tr: {}, music: true,
  card: null, st: { aces: 0, water: 0, close: 0, over: 0, under: 0 }, fav: [], cups: [] };   // card = who wears the Champion's Cardigan (as last seen) · st = what the announcer remembers · fav = saved highlights   // look/own = the pro shop (drip.js) · rv = rivals beaten · tr = fewest tries per trick shot
/* Problems are remembered (and shown small on the pause screen) instead of being allowed to stop the game. */
const HICCUPS = []; let hicT = 0;
function hiccup(where, e) {
  const m = where + ': ' + (e && e.message || e); if (HICCUPS[0] !== m) { HICCUPS.unshift(m); HICCUPS.length = Math.min(HICCUPS.length, 4); } try { console.error('[No Gimmes]', where, e); } catch (_) {}
  if (Date.now() - hicT > 15000) { hicT = Date.now(); try { sayText('Something hiccuped. The game carried on.'); } catch (_) {} }
}
addEventListener('error', e => hiccup('error', e.error || e.message)); addEventListener('unhandledrejection', e => hiccup('promise', e.reason));
function writeSave() { try { writeSaveNow(); } catch (e) { hiccup('save', e); } if (window.ONLINE && ONLINE.localFailed && !writeSave.told) { writeSave.told = true; try { sayText('This device is out of room for saves. Your progress is still saved to your account.'); } catch (_) {} } }
function writeSaveNow() {
  if (S.mode !== 'menu' && !S.live && !S.trick) save.run = snapshot(); save.runAt = Date.now();   // a live match is not resumable from here: the hub holds your seat
  if (window.ONLINE) ONLINE.save(save); else try { localStorage.setItem(LOCAL_KEY, JSON.stringify(save)); } catch (e) {}
}
window.writeSave = writeSave;                                // the hub's update notice calls this before reloading
function record(id, score) { if (!(save.best[id] <= score)) save.best[id] = score; }
/* A round is the front nine ('f', the default), the back nine ('b') or all 18 ('a') of a course. Each has its own record:
   save.cb['club'] is the front nine (as it always was), save.cb['club:b'] the back, save.cb['club:a'] all 18. */
const SPAN = { f: 'front 9', b: 'back 9', a: 'all 18' }, spanOf = s => s === 'b' || s === 'a' ? s : 'f', rkey = (course, span) => spanOf(span) === 'f' ? course : course + ':' + spanOf(span), boardOf = (w, span) => w.board + (spanOf(span) === 'f' ? '' : '-' + spanOf(span));
function recordRound(course, total, span, scores) { const k = rkey(course, span); if (save.cb[k] <= total) return false; save.cb[k] = total; if (Array.isArray(scores)) (save.cbs = save.cbs || {})[k] = { t: total, sc: scores.slice(), ts: Date.now() }; /* the card itself, for the trophy cabinet */ return true; }

/* ---------- worlds, stars, unlocking ---------- */
const worldOf = id => WORLDS.find(w => w.id === id), allHoles = id => HOLES.filter(h => h.world === id), holesOf = (id, span) => { const H = allHoles(id); return span === 'a' ? H : span === 'b' ? H.slice(9, 18) : H.slice(0, 9); }, hasBack = id => allHoles(id).length >= 18;
const holeIndex = id => Math.max(0, HOLES.findIndex(h => h.id === id));
function stars(h) { const b = save.best[h.id]; return b == null || b >= MAX_STROKES ? 0 : b < h.par ? 3 : b === h.par ? 2 : 1; }
const worldStars = id => allHoles(id).reduce((n, h) => n + stars(h), 0);
const unlocked = w => !w.need || worldStars(w.after) >= w.need;
const trickStars = h => { const t = save.tr[h.id]; return t == null ? 0 : t === 1 ? 3 : t <= 3 ? 2 : 1; };
const TRICKS = () => HOLES.filter(h => h.world === 'trick');
const starStr = n => '★'.repeat(n) + '☆'.repeat(3 - n);
const vsPar = d => d === 0 ? 'level par' : (d > 0 ? '+' : '') + d;
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* ---------- state ---------- */
const S = { mode: 'menu', paused: false, hi: 0, hole: null, sim: null, round: null, strokes: 0, last: null, drag: null, power: 0, ax: 0, az: -1, kb: false, kbPower: .35, acc: 0, turn: 0, over: false, score: 0, capT: 0, hinted: false, clock: 0, clockF: 0, match: null, shots: [], ghosts: [], live: false, trick: null, trickNext: false, cnt: null };
const keys = {};

/* What a finished putt means. Used for the real thing and for saving mid-roll (the save plays the putt out). */
function resolve(sim, strokes, last) {
  const r = sim.result, b = sim.b;
  if (r === 'holed') return { done: true, score: strokes, x: b.x, z: b.z };
  const pen = r !== 'rest'; let x = b.x, z = b.z; if (pen) { strokes++; x = last.x; z = last.z; }
  if (strokes >= MAX_STROKES) return { done: true, score: MAX_STROKES, picked: true, x, z };
  return { done: false, strokes, x, z, pen: pen ? r : null };
}
function afterHole(base, score) {                              // a round moves on to its next hole, or ends
  if (base.course == null) return null; base.scores.push(score); base.idx++;
  const H = holesOf(base.course, base.span); if (base.idx >= H.length) { recordRound(base.course, base.scores.reduce((a, b) => a + b, 0), base.span, base.scores); return null; }
  return Object.assign(base, { hole: H[base.idx].id, fresh: true });
}
function snapshot() {
  const M = S.match;
  if (M) {                                                     // a match hole: my row in the match is the record, so only the putts so far are kept here
    const mb = { match: M.id, hole: S.hole.id, shots: S.shots.slice() };
    if (S.mode === 'aim') return Object.assign(mb, { strokes: S.strokes, x: S.sim.b.x, z: S.sim.b.z });
    if (S.mode === 'done') return null;
    const q = resolve(Sim.settle(Sim.clone(S.sim)), S.strokes, S.last);
    if (!q.done) return Object.assign(mb, { strokes: q.strokes, x: q.x, z: q.z });
    record(S.hole.id, q.score); finishMatchHole(M.id, M.k, q.score, mb.shots); pushMatch(M.id); return null;
  }
  const R = S.round, base = R ? { course: R.course, idx: R.idx, scores: R.scores.slice(), span: spanOf(R.span) } : {};
  if (S.mode === 'aim') return Object.assign(base, { hole: S.hole.id, strokes: S.strokes, x: S.sim.b.x, z: S.sim.b.z });
  if (S.mode === 'done') return R && R.idx < holesOf(R.course, R.span).length ? Object.assign(base, { hole: holesOf(R.course, R.span)[R.idx].id, fresh: true }) : null;
  const o = resolve(Sim.settle(Sim.clone(S.sim)), S.strokes, S.last);
  if (!o.done) return Object.assign(base, { hole: S.hole.id, strokes: o.strokes, x: o.x, z: o.z });
  record(S.hole.id, o.score); return afterHole(base, o.score);
}

/* ---------- playing a hole ---------- */
function startHole(i, run) {
  Live.unwatch();
  S.trick = S.trickNext ? { tries: 0 } : null; S.trickNext = false; S.cnt = null;
  S.hi = i; S.hole = Sim.prep(HOLES[i]); View.loadHole(S.hole); Snd.music(S.trick ? 'trick' : S.hole.world);
  const x = run ? run.x : S.hole.tee.x, z = run ? run.z : S.hole.tee.z;
  S.sim = Sim.create(S.hole, x, z); S.strokes = run ? run.strokes : 0; S.last = { x, z }; S.mode = 'aim'; S.paused = false; S.drag = null; S.power = 0; S.kb = false; S.over = false; View.cam.over = 0; S.clock = 0; S.clockF = 0;
  View.resetBall(); View.cam.yaw = View.aimYawToCup(S.sim.b); View.setBall(S.sim.b, 0);
  for (const o of ['ovStart', 'ovPause', 'ovDone']) $(o).classList.remove('on'); document.body.classList.add('play'); document.body.classList.toggle('inround', !!(S.round || S.match)); document.body.classList.remove('peek'); View.cam.shop = 0; dripLeave();
  dropOffer(null); S.lastFrom = null;
  S.shots = run && run.shots ? run.shots.slice() : []; S.ghosts = S.match ? ghostsFor(S.match.id, S.match.k) : [];
  for (const gh of S.ghosts) { gh.sim = Sim.create(S.hole, S.hole.tee.x, S.hole.tee.z); for (let n = 0; n < S.shots.length / 4; n++) { ghostShoot(gh); ghostRest(gh); } }
  if (!run) { save.plays++; if (S.hinted) say('tee'); } hud(); writeSave(); Snd.birds(true);
  if (window.ONLINE) ONLINE.setStatus('No Gimmes · ' + (S.trick ? 'trick shots' : worldOf(S.hole.world).short + ' ' + S.hole.n));
  introCard();
  if (!S.hinted) { S.hinted = true; $('hint').textContent = TOUCH ? 'Pull back anywhere, then let go · two fingers turn the view' : 'Pull back and let go · two-finger swipe turns the view · or arrow keys, then Space'; $('hint').classList.add('on'); }
}
function ghostShoot(gh) {
  while (!gh.gone && gh.i * 4 < gh.shots.length && gh.shots[gh.i * 4 + 2] === 0 && gh.shots[gh.i * 4 + 3] < 0) { const k = gh.shots[gh.i * 4 + 3], p = k === -1 ? gh.drop : gh.last; if (p) gh.sim = Sim.create(S.hole, p.x, p.z); gh.i++; }   // a drop marker
  if (gh.gone || gh.i * 4 >= gh.shots.length) return; gh.last = { x: gh.sim.b.x, z: gh.sim.b.z }; const j = gh.i++ * 4; Sim.shoot(gh.sim, { dx: gh.shots[j], dz: gh.shots[j + 1], sp: gh.shots[j + 2], t: gh.shots[j + 3] }); }
function ghostRest(gh) { if (gh.gone) return; Sim.settle(gh.sim); const r = gh.sim.result; if (r === 'holed') gh.gone = true; else if (r && r !== 'rest') { gh.drop = gh.sim.drop; gh.sim = Sim.create(S.hole, gh.last.x, gh.last.z); } }
/* As a hole loads: on the first hole of a course, the course record and my best round; on any hole, my best there. */
function introCard() {
  const h = S.hole, el = $('intro'); if (!S.hinted || h.world === 'trick' || S.live) return el.classList.remove('on');
  const first = S.round ? S.round.idx === 0 : S.match ? S.match.k === 0 : h.n === 1, isp = S.round ? S.round.span : S.match && save.mm[S.match.id] ? save.mm[S.match.id].span : 'f', best = save.best[h.id], mine = best != null ? `Your best on this hole: ${best >= MAX_STROKES ? 'picked up' : best} (par ${h.par})` : `First time on this hole · par ${h.par}`;
  const fill = () => { const cr = first ? courseRecord(h.world, isp) : []; el.innerHTML = cr.map(esc).concat(esc(mine)).map((t, i) => i === 0 && first ? `<b>${t}</b>` : `<span>${t}</span>`).join(''); };
  fill(); el.classList.add('on'); clearTimeout(introCard.t); introCard.t = setTimeout(() => el.classList.remove('on'), first ? 7000 : 4000);
  if (first && window.ONLINE && (!REC || Date.now() - recAt > 30000)) ensureRecords().then(() => { if (S.hole === h && el.classList.contains('on')) fill(); });
}
function startRound(course, span) { S.match = null; S.round = { course, idx: 0, scores: [], span: spanOf(span) }; startHole(holeIndex(holesOf(course, span)[0].id)); }
function startSingle(i) { S.round = null; S.match = null; startHole(i); }
function startTrick(i) { S.round = null; S.match = null; S.trickNext = true; startHole(i); }
function resume() {
  const r = save.run; if (!r) return;
  const p = !r.fresh && Array.isArray(r.pend) && r.pend.length === 4 && r.pend.every(Number.isInteger) ? r.pend : null;
  const again = () => { if (p && S.mode === 'aim') { S.paused = false; putt(0, 0, 0, { dx: p[0], dz: p[1], sp: p[2], t: p[3] }); sayText('That putt was already on its way. No gimmes, no do-overs.'); } };
  if (r.match) { S.round = null; S.match = { id: r.match, k: save.mm[r.match].sc.length }; startHole(holeIndex(r.hole), r); return again(); }
  S.match = null;
  S.round = r.course ? { course: r.course, idx: r.idx, scores: r.scores.slice(), span: spanOf(r.span) } : null; startHole(holeIndex(r.hole), r.fresh ? null : r); again();
}
/* No re-dos. The moment a putt is struck it is written into the saved hole as "on its way" (`pend`). If the game is closed
   before the ball stops, coming back plays that same putt out instead of handing the ball back for another go. */
function putt(dx, dz, power, struck) {
  if (S.live) return Live.putt(dx, dz, power);
  if (S.mode !== 'aim' || S.paused) return;
  const shot = struck || { dx: Math.round(dx * 10000), dz: Math.round(dz * 10000), sp: Math.round(Sim.VMAX * Math.pow(Math.max(.03, power), .85) * 1000), t: S.clock };
  if (!S.trick && save.run && !save.run.fresh && save.run.hole === S.hole.id) { save.run.pend = [shot.dx, shot.dz, shot.sp, shot.t]; try { if (window.ONLINE) ONLINE.save(save); else localStorage.setItem(LOCAL_KEY, JSON.stringify(save)); } catch (e) {} }
  if (S.trick) { S.trick.tries++; S.cnt = {}; }
  dropOffer(null); $('intro').classList.remove('on'); S.lastFrom = { x: S.sim.b.x, z: S.sim.b.z };
  S.last = { x: S.sim.b.x, z: S.sim.b.z }; S.lastShot = { h: S.hole.id, x: S.sim.b.x, z: S.sim.b.z, s: [shot.dx, shot.dz, shot.sp, shot.t] }; S.strokes++; Sim.shoot(S.sim, shot); S.shots.push(shot.dx, shot.dz, shot.sp, shot.t); S.ghosts.forEach(ghostShoot); S.mode = 'roll'; S.acc = 0; S.power = 0; S.drag = null; View.setAim(S.sim.b, 0, 0, 0);
  Snd.putt(power); $('hint').classList.remove('on'); hud();
}
function events() {
  for (const e of S.sim.ev) {
    if (S.cnt) S.cnt[e.k] = (S.cnt[e.k] || 0) + 1;
    if (e.k === 'wall') { Snd.wall(e.v); if (e.v > 6 && Math.random() < .3) say('bank'); }
    else if (e.k === 'bonk') { Snd.wall(e.v + 3); if (Math.random() < .5) say('bonk'); }
    else if (e.k === 'hop') say('lipout'); else if (e.k === 'lip') Snd.lip(); else if (e.k === 'land') Snd.land(e.v); else if (e.k === 'air') say('air');
    else if (e.k === 'tunnel') { Snd.tunnel(); say('tunnel'); }
    else if (e.k === 'cannon') { Snd.land(9); Snd.wall(9); say('cannon'); } else if (e.k === 'void') Snd.tunnel();
    else if (e.k === 'surf' && e.s === 'sand') { Snd.sand(); say('sand'); } else if (e.k === 'surf' && e.s === 'tar') { Snd.sand(); say('tar'); }
    else if (e.k === 'water' || e.k === 'lava') Snd.splash(); else if (e.k === 'holed') Snd.cup();
  }
  S.sim.ev.length = 0;
}
/* Replays: a putt is only a few numbers, so replaying one means playing it out again, slowly, from down by the cup. */
function replay(R, after) {
  const def = HOLES[holeIndex(R.h)]; if (!def || def.id !== R.h) return after();
  if (!S.hole || S.hole.id !== R.h) { S.hole = Sim.prep(def); S.hi = holeIndex(R.h); View.loadHole(S.hole); }
  S.rep = { after, prev: S.mode, keep: S.sim, t: 0, in: false }; S.sim = Sim.create(S.hole, R.x, R.z); Sim.shoot(S.sim, { dx: R.s[0], dz: R.s[1], sp: R.s[2], t: R.s[3] });
  S.mode = 'replay'; S.acc = 0; S.paused = false; View.resetBall(); View.setBall(S.sim.b, 0); View.cam.cine = 1; $('repTag').classList.add('on');
}
function endReplay() { const r = S.rep; if (!r) return; S.rep = null; View.cam.cine = 0; $('repTag').classList.remove('on'); S.mode = r.prev; if (r.keep) S.sim = r.keep; r.after(); }
function showHighlights() {
  screen = { k: 'fav' }; let h = '<div class="col">' + (save.fav.length ? save.fav.map((f, n) => `<button class="big wide" data-a="fav" data-v="${n}">${esc(f.n || 'Highlight')}<small>${new Date(f.ts || 0).toLocaleDateString()}</small></button>`).join('') : '<p class="dim">Nothing saved yet. After a good one, tap "Save highlight".</p>') + '</div>';
  menu(h + '<div class="row"><button data-a="main">Back</button></div>', '<b>Highlights</b> · your saved putts, in slow motion');
}
function trickEnd() {                                          // a trick shot: one putt, in the cup, doing what was asked. Otherwise back to the tee.
  const h = S.hole, r = S.sim.result, ok = r === 'holed' && needMet(h.need, S.cnt || {}); S.clock = S.sim.clock;
  if (ok) { S.mode = 'done'; const t = S.trick.tries, was = trickStars(h); if (!(save.tr[h.id] <= t)) save.tr[h.id] = t; S.trick.won = (trickStars(h) - was) * TRICK_CHIPS; if (S.trick.won > 0) chipsChanged(); writeSave(); View.dropBall(); say('trickyes'); Snd.good(2); Snd.clap(10); cheer(); setTimeout(showTrickDone, 1300); return; }
  say(r === 'holed' ? 'tricknope' : r !== 'rest' ? r : 'trickmiss'); if (r !== 'holed') Snd.groan();
  S.sim = Sim.create(h, h.tee.x, h.tee.z); S.sim.clock = S.clock; View.resetBall(); S.mode = 'aim'; S.last = { x: h.tee.x, z: h.tee.z }; View.cam.yaw = View.aimYawToCup(S.sim.b); hud();
}
function showTrickDone() {
  if (S.mode !== 'done' || !S.trick) return; $('bCard').hidden = true; $('bReplay').hidden = $('bFav').hidden = false; $('bFav').textContent = 'Save highlight'; $('bFav').disabled = false; const h = S.hole, t = S.trick.tries, nx = HOLES[S.hi + 1];
  $('doneT').textContent = t === 1 ? 'First try!' : 'Nailed it!'; $('doneS').textContent = `${h.name} · ${t} ${t === 1 ? 'try' : 'tries'} · ${starStr(trickStars(h))}` + (S.trick.won > 0 ? ` · +${S.trick.won} chips` : ''); $('doneCard').innerHTML = '';
  const next = nx && nx.world === 'trick'; $('bNext').hidden = !next; if (next) $('bNext').textContent = 'Next: ' + nx.name; $('bAgain').hidden = false; $('bAgain').textContent = 'Again'; $('bAgain').classList.toggle('primary', !next); $('bCourse').hidden = false; $('bCourse').textContent = 'Trick shots'; $('bCourse').classList.remove('primary');
  $('ovDone').classList.add('on');
}
function putEnd() {
  if (S.trick) return trickEnd();
  const o = resolve(S.sim, S.strokes, S.last), b = S.sim.b, hole = S.hole;
  S.clock = S.sim.clock; S.ghosts.forEach(ghostRest);
  if (o.done) {
    const before = stars(hole); S.mode = 'done'; S.score = o.score; record(hole.id, o.score); o.gain = stars(hole) > before;
    if (S.round) { S.round.scores.push(o.score); S.round.idx++; if (S.round.idx >= holesOf(S.round.course, S.round.span).length) { o.total = S.round.scores.reduce((a, c) => a + c, 0); o.newBest = recordRound(S.round.course, o.total, S.round.span, S.round.scores); const w = worldOf(S.round.course); if (window.ONLINE) ONLINE.event('round', { board: boardOf(w, S.round.span), name: w.name + (hasBack(w.id) ? ' (' + SPAN[spanOf(S.round.span)] + ')' : ''), total: o.total }); } }
    if (S.match) { finishMatchHole(S.match.id, S.match.k, o.score, S.shots.slice()); pushMatch(S.match.id); }
    { const more = stars(hole) - before; if (more > 0 && hole.world !== 'trick') { o.earned = more * STAR_CHIPS; chipsChanged(); } }
    writeSave();
    const d = o.score - hole.par;
    if (o.picked) { say('pickup'); Snd.groan(); } else { View.dropBall(); cheer(); if (o.score === 1) { mem().aces++; mem().close = 0; if (mem().aces > 1) sayText(`Career ace number ${mem().aces}. They will mention it. Constantly.`); else say('ace'); Snd.good(2); Snd.clap(14); } else if (d < 0) { say('birdie'); Snd.good(1); Snd.clap(9); } else if (d === 0) { say('par'); Snd.clap(5); } else say(d === 1 ? 'bogey' : 'worse');
      const st = mem(); if (d > 0) { st.under = 0; if (++st.over >= 3) sayText(`${st.over} holes over par in a row. The slump is official.`); } else if (d < 0) { st.over = 0; if (++st.under >= 3) sayText(`${st.under} holes under par running. Who are you, and what have you done with them?`); } else st.over = st.under = 0; }
    const big = !o.picked && S.lastShot && (o.score === 1 || Math.hypot(hole.cup.x - S.lastShot.x, hole.cup.z - S.lastShot.z) > 5.5);   // a long one or an ace earns a slow-motion replay
    setTimeout(() => { if (S.mode !== 'done') return; if (big) replay(S.lastShot, () => showDone(o)); else showDone(o); }, o.picked ? 900 : 1300); return;
  }
  const dp = o.pen && S.sim.drop && Math.hypot(S.sim.drop.x - o.x, S.sim.drop.z - o.z) > .7 ? S.sim.drop : null;
  if (o.pen) { say(o.pen); if (o.pen !== 'oob' && ++mem().water % 5 === 0) sayText(`That is ball number ${mem().water} lost to a hazard, lifetime. We keep count.`); S.strokes = o.strokes; S.sim = Sim.create(hole, o.x, o.z); S.sim.clock = S.clock; View.resetBall(); }
  else { const dc = Math.hypot(hole.cup.x - b.x, hole.cup.z - b.z); if (dc < .75) { if (++mem().close >= 3) sayText(`That is ${mem().close} agonizing misses without a one-putt. It is becoming a thing.`); else say('close'); Snd.groan(); } else if (S.sim.t < 240 * .5 && dc > 3) say('weak'); }
  S.mode = 'aim'; S.last = { x: S.sim.b.x, z: S.sim.b.z }; S.sim.b.lip = false; View.cam.yaw = View.aimYawToCup(S.sim.b); hud(); dropOffer(dp ? { drop: dp, back: { x: o.x, z: o.z }, at: 'back' } : null); writeSave();
}
/* Drops. After water, lava or leaving the course you are back where you hit from (one stroke), and may choose to drop by
   the hazard instead. A drop is written into the list of putts as a marker (0,0,0,-1) so ghosts follow it; (0,0,0,-2)
   marks an unplayable-lie drop from the pause screen (back to where you last hit from, one stroke). */
function dropOffer(d) { S.dropO = d; const bar = $('dropBar'); bar.classList.toggle('on', !!d); if (d) $('bDropAt').textContent = d.at === 'back' ? 'Drop by the hazard instead' : 'Go back where I hit from'; }
function dropSwap() {
  const d = S.dropO; if (!d || S.mode !== 'aim' || S.paused) return; d.at = d.at === 'back' ? 'drop' : 'back'; const p = d.at === 'drop' ? d.drop : d.back;
  if (d.at === 'drop') S.shots.push(0, 0, 0, -1); else S.shots.length -= 4;
  S.sim = Sim.create(S.hole, p.x, p.z); S.sim.clock = S.clock; S.last = { x: p.x, z: p.z }; View.resetBall(); View.cam.yaw = View.aimYawToCup(S.sim.b); Snd.ui(); dropOffer(d); writeSave();
}
function stuckDrop() {                                          // pause screen: unplayable, back to where I last hit from, one stroke
  if (S.mode !== 'aim' || S.live || S.trick || !S.lastFrom) return; const p = S.lastFrom; pause(false); S.strokes++; S.shots.push(0, 0, 0, -2); dropOffer(null);
  if (S.strokes >= MAX_STROKES) { S.sim.result = 'rest'; S.strokes = MAX_STROKES - 0; return putEnd(); }
  S.sim = Sim.create(S.hole, p.x, p.z); S.sim.clock = S.clock; S.last = { x: p.x, z: p.z }; View.resetBall(); View.cam.yaw = View.aimYawToCup(S.sim.b); sayText('A drop. One stroke. Nobody saw anything.'); hud(); writeSave();
}

const NAMES = { '-3': 'Albatross', '-2': 'Eagle', '-1': 'Birdie', 0: 'Par', 1: 'Bogey', 2: 'Double bogey', 3: 'Triple bogey' };
function card(course, scores, label, cur, span) {                /* one table per nine */
  let t = '', o = 0;
  for (const sp of spanOf(span) === 'a' ? ['f', 'b'] : [spanOf(span)]) { const H = holesOf(course, sp), sc = scores.slice(o, o + H.length);
    t += '<table class="sc"><tr><th>Hole</th>' + H.map((h, i) => `<td${i + o === cur ? ' class="now"' : ''}>${h.n}</td>`).join('') + '<td>Total</td></tr><tr><th>Par</th>' + H.map(h => `<td>${h.par}</td>`).join('') + `<td>${H.reduce((a, h) => a + h.par, 0)}</td></tr><tr><th>${label || 'You'}</th>`;
    t += H.map((h, i) => sc[i] == null ? '<td></td>' : `<td class="${sc[i] < h.par ? 'under' : sc[i] > h.par ? 'over' : ''}">${sc[i]}</td>`).join('') + `<td><b>${sc.reduce((a, b) => a + (b || 0), 0) || ''}</b></td></tr></table>`; o += H.length; }
  return t;
}
function showDone(o) {
  if (S.mode !== 'done') return; $('bCard').hidden = true; const rp = !!S.lastShot && !o.picked; $('bReplay').hidden = $('bFav').hidden = !rp; $('bFav').textContent = 'Save highlight'; $('bFav').disabled = false; const h = S.hole, d = o.score - h.par, best = save.best[h.id], R = S.round, H = R ? holesOf(R.course, R.span) : allHoles(h.world), over = R && R.idx >= H.length;
  $('doneT').textContent = over ? 'Round complete' : o.picked ? 'Picked up' : o.score === 1 ? 'Hole in one!' : NAMES[d] || '+' + d;
  let sub = `${h.n}. ${h.name} · ${o.score} stroke${o.score === 1 ? '' : 's'} · par ${h.par}`;
  if (!R) sub += ` · ${starStr(stars(h))}` + (o.gain ? ' new!' : '') + (best != null && best < o.score ? ` · your best ${best}` : '');
  if (over) { const par = H.reduce((a, x) => a + x.par, 0); sub = `${worldOf(h.world).name}${hasBack(h.world) ? ' · ' + SPAN[spanOf(R.span)] : ''} · ${o.total} strokes (${vsPar(o.total - par)})` + (o.newBest ? ' · your best round!' : ` · your best ${save.cb[rkey(R.course, R.span)]}`); }
  if (o.earned) sub += ` · +${o.earned} chips`;
  $('bCourse').textContent = S.match ? 'Match' : 'Course'; $('bAgain').textContent = 'Play again';
  if (S.match && mview(S.match.id)) {                          // a match hole: show everyone's card, and whether the next hole is open
    botsSuddenDeath(save.mm[S.match.id]); const v = mview(S.match.id), r = closeOut(v), st = statusOf(v);
    if (r.done) { $('doneT').textContent = r.win.includes(v.me) ? r.win.length > 1 ? 'Match tied' : 'You win the match!' : `${v.P.find(p => p.id === r.win[0]).name} wins`; sub = st.t; }
    $('doneS').textContent = sub; $('doneCard').innerHTML = (tnOf(v.base) ? ttable(v) : '') + mtable(v);
    const go = canPlay(v); $('bNext').hidden = !go; if (go) $('bNext').textContent = r.po ? 'Sudden death: play on' : `Play hole ${v.mine.sc.length + 1}`; if (r.po && !r.done) { $('doneT').textContent = 'All square'; sub = st.t; $('doneS').textContent = sub; } $('bAgain').hidden = true; $('bCourse').hidden = false; $('bCourse').classList.toggle('primary', !go);
    $('ovDone').classList.add('on'); return;
  }
  $('bCourse').classList.remove('primary');
  if (over) { const w = worldOf(R.course), top = REC && (REC[boardOf(w, R.span)] || [])[0], fam = !!o.newBest && (window.ONLINE ? !!REC && (!top || o.total < top.v || top.uid === meId().id) : true); S.card = o.card = o.card || roundCard(rkey(R.course, R.span), o.total, R.scores, { id: 'k' + Date.now().toString(36), fam, fresh: !!o.newBest, best: !!o.newBest }); $('bCard').hidden = !S.card; }
  $('doneS').textContent = sub; $('doneCard').innerHTML = R ? card(R.course, R.scores, 'You', -1, R.span) : '';
  const nx = R ? H[R.idx] : H[h.n], next = !over && !!nx; $('bNext').hidden = !next; if (next) $('bNext').textContent = `Next: ${nx.n}. ${nx.name}`;
  $('bAgain').hidden = R && !over; $('bAgain').textContent = over ? 'Play the round again' : 'Play again'; $('bAgain').classList.toggle('primary', !next); $('bCourse').hidden = R && !over;
  $('ovDone').classList.add('on');
}
function leavePlay() { dropOffer(null); $('intro').classList.remove('on'); Snd.music('menu'); writeSave(); if (S.live) Live.leave(); document.body.classList.remove('inround'); S.mode = 'menu'; S.paused = false; document.body.classList.remove('play'); for (const o of ['ovPause', 'ovDone']) $(o).classList.remove('on'); Snd.birds(false); if (window.ONLINE) ONLINE.setStatus('No Gimmes · in the clubhouse'); }
function toMenu() { leavePlay(); showMenu(); }

/* ---------- menus: clubhouse, tour, course ---------- */
const TOURS = { wacky: { name: 'Wacky Tour', blurb: 'Mini golf with things that bite back.', soon: '' }, real: { name: 'Real Tour', blurb: 'Proper greens. Read the slope, judge the pace.', soon: '' } };
let screen = { k: 'main' };
const WICON = { carnival: '🎡', manor: '👻', mine: '⛏️', robots: '🤖', rooftops: '🏙️', arcade: '🕹️', candy: '🍭', yeti: '❄️', sunken: '🐙', castle: '🏰', blossom: '🌸', aurora: '🌌', vineyard: '🍇', terraces: '🌾', bayou: '🐊', club: '🏌️', dino: '🌋', pines: '🌲', park: '🍂', house: '🏠', pirate: '🏴‍☠️', space: '🚀', links: '🌊', canyon: '🌵', island: '🏝️' };
function iconFor(b) { const a = b.dataset.a, v = b.dataset.v; if (b.disabled && a !== 'round') return '🔒';
  return ({ resume: '▶', h2h: '🆚', tricks: '🎯', locker: '✨', round: '▶', rival: '😈', newm: '🆚', newcup: '🏆', newtn: '🏟️', lnew: '📡', ljoin: '📡', fav: '🎬', mopen: '⛳', records: '📋' })[a] || (a === 'ntt' && TOURNEYS[v] ? TOURNEYS[v].icon : a === 'tour' ? (v === 'wacky' ? '🎡' : '⛳') : a === 'course' ? WICON[v] : '⛳'); }
/* Every menu screen goes through here: `sub` is "<b>Screen title</b> · the line under it". The title goes in the slim
   header, the screen's own Back button moves up to the arrow in that header, and the big cards get their pictures. */
function menu(html, sub) { if (screen.k !== 'h2h') Live.unwatch(); if (screen.k !== 'locker') { document.body.classList.remove('peek'); View.cam.shop = 0; dripLeave(); } $('menuBody').innerHTML = html; const mt = /^<b>([\s\S]*?)<\/b>(?: · )?([\s\S]*)$/.exec(sub), home = screen.k === 'main';
  document.body.classList.toggle('home', home); $('mTitle').innerHTML = mt ? mt[1] : ''; $('startSub').innerHTML = mt ? mt[2] : sub; $('startSub').hidden = !$('startSub').innerHTML;
  const bk = [...$('menuBody').querySelectorAll('button[data-a]')].reverse().find(b => /^(Back|Done)$/.test(b.textContent.trim())), mb = $('mBack');
  if (bk) { mb.dataset.a = bk.dataset.a; mb.dataset.v = bk.dataset.v || ''; if (bk.textContent.trim() === 'Back') { const row = bk.parentNode; bk.remove(); if (!row.children.length) row.remove(); } }
  for (const b of $('menuBody').querySelectorAll('button.big')) b.dataset.i = iconFor(b);
  $('ovStart').classList.add('on'); $('ovStart').scrollTop = 0; }
function showMenu() {
  screen = { k: 'main' }; const r = save.run; let h = '';
  if (r) { const hh = HOLES[holeIndex(r.hole)]; h += `<div class="row"><button class="primary big" data-a="resume">Continue<small>${esc(worldOf(hh.world).short)} · ${r.match ? (save.mm[r.match] && save.mm[r.match].cup ? 'cup' : 'match') + ', hole ' + hh.n : r.course ? 'round, hole ' + (r.idx + 1) : esc(hh.name)}</small></button></div>`; }
  const tc = turnCount(); save.turns = tc;
  h += `<div class="row"><button class="big${tc ? ' due' : ''}" data-a="h2h">Head to Head<small>Live on your phones, or a full round each on your own time.</small><small>${chips().toLocaleString()} chips${tc ? ` · your turn in ${tc}` : ''}</small></button></div>`;
  h += '<div class="row">' + Object.keys(TOURS).map((k, i) => { const ws = WORLDS.filter(w => w.tour === k), n = ws.reduce((a, w) => a + worldStars(w.id), 0); return `<button class="big${!r && !i && !tc ? ' primary' : ''}" data-a="tour" data-v="${k}">${TOURS[k].name}<small>${TOURS[k].blurb}</small><small>★ ${n} of ${ws.reduce((a, w) => a + allHoles(w.id).length * 3, 0)}</small></button>`; }).join('') + '</div>';
  h += `<div class="row"><button class="big" data-a="tricks">Trick Shots<small>One putt. Make it count.</small><small>★ ${TRICKS().reduce((a, x) => a + trickStars(x), 0)} of ${TRICKS().length * 3}</small></button><button class="big" data-a="locker">Pro Shop<small>Deck out your ball.</small><small>${Math.max(0, shopChips()).toLocaleString()} chips to spend</small></button></div>`;
  if (save.fav.length) h += `<div class="row"><button data-a="favs">Highlights (${save.fav.length})</button></div>`;
  if (save.cups.length) h += `<p class="dim">🏆 ${save.cups.length} Family Cup${save.cups.length === 1 ? '' : 's'} in your cabinet.</p>`;
  h += `<div class="row"><button class="big gold" data-a="records">Clubhouse Board<small>${save.card && save.card.name ? '🧥 ' + cardLine() : 'Records, win-loss tally and the Champion\'s Cardigan'}</small><small>You: ${wins()}–${losses()} against people</small></button></div>`;
  h += '<div class="row"><button class="fb" data-a="fb">Send feedback</button><button class="onl" data-a="hub">Back to hub</button></div>';
  menu(h, '<i>Every last one has to drop.</i>');
  if (window.ONLINE && Date.now() - fetchedAt > 20000) fetchMatches().then(() => { if (screen.k === 'main' && turnCount() !== tc) showMenu(); });
}
function showTour(k) {
  screen = { k: 'tour', v: k }; const T = TOURS[k]; let h = '<div class="col">';
  for (const w of WORLDS.filter(w => w.tour === k)) { const open = unlocked(w), n = worldStars(w.id), cb = save.cb[w.id], par = holesOf(w.id).reduce((a, x) => a + x.par, 0);
    h += open ? `<button class="big wide" data-a="course" data-v="${w.id}">${w.name}<small>${w.blurb}</small><small>★ ${n} of ${allHoles(w.id).length * 3}${cb != null ? ` · best ${hasBack(w.id) ? 'front 9' : 'round'} ${cb} (${vsPar(cb - par)})` : ''}</small></button>`
      : `<button class="big wide" disabled>${w.name}<small>Locked: earn ${w.need} stars at ${worldOf(w.after).short}. You have ${worldStars(w.after)}.</small></button>`; }
  h += `</div><div class="row"><button data-a="main">Back</button></div>`;
  menu(h, `<b>${T.name}</b> · ${T.blurb}`);
}
function showCourse(id) {
  screen = { k: 'course', v: id }; const w = worldOf(id), H = allHoles(id);
  const cr = courseRecord(id, hasBack(id) ? 'a' : 'f'); let h = `<div class="crown"><b>${esc(cr[0])}</b><small>${esc(cr[1])}</small></div>`;
  if (window.ONLINE && (!REC || Date.now() - recAt > 30000)) ensureRecords().then(() => { if (screen.k === 'course' && screen.v === id) showCourse(id); });
  const rb = (sp, label, pri) => { const p = holesOf(id, sp).reduce((a, x) => a + x.par, 0), b = save.cb[rkey(id, sp)]; return `<button class="${pri ? 'primary ' : ''}big" data-a="round" data-v="${id}:${sp}">${label}<small>${b != null ? `Your best: ${b} (${vsPar(b - p)})` : `Par ${p}`}</small><small>${esc(courseRecord(id, sp)[0].replace(/^[^:]*: /, 'Record: '))}</small></button>`; };
  h += '<div class="row">' + (hasBack(id) ? rb('a', 'Play all 18', 1) + rb('f', 'Front 9') + rb('b', 'Back 9') : rb('f', 'Play all 9', 1)) + '</div><div class="tiles">';
  h += H.map(x => `<button data-a="hole" data-v="${x.id}"><b>${x.n}</b><small>${esc(x.name)}</small><small>par ${x.par}</small><span class="st${stars(x) ? '' : ' none'}">${starStr(stars(x))}</span></button>`).join('');
  const rk = RIVAL[id], need = 10, ok = worldStars(id) >= need;
  h += `</div><div class="row"><button class="big${save.rv[id] ? '' : ok ? ' due' : ''}" data-a="rival" data-v="${id}"${ok ? '' : ' disabled'}>${save.rv[id] ? 'Rematch' : 'Rival'}: ${BOTS[rk].name}<small>${save.rv[id] ? 'Beaten. They want another go.' : ok ? BOTS[rk].line : `Earn ${need} stars here to be noticed. You have ${worldStars(id)}.`}</small></button></div>`;
  h += `<p class="dim">Stars: ★ finish the hole · ★★ make par · ★★★ beat par.</p><div class="row"><button data-a="tour" data-v="${w.tour}">Back</button></div>`;
  menu(h, `<b>${w.name}</b> · ★ ${worldStars(id)} of ${H.length * 3}`);
}
const onMenu = e => {
  const b = e.target.closest('button[data-a]'); if (!b) return; const a = b.dataset.a, v = b.dataset.v; Snd.unlock(); Snd.ui();
  if (a === 'resume') resume(); else if (a === 'tour') showTour(v); else if (a === 'course') showCourse(v); else if (a === 'main') showMenu();
  else if (a === 'round') { const q = v.split(':'); startRound(q[0], q[1]); } else if (a === 'hole') startSingle(holeIndex(v)); else if (a === 'hub') { writeSave(); if (window.ONLINE) ONLINE.exit(); } else if (a === 'fb') feedback(); else if (a === 'favs') showHighlights(); else if (a === 'fav') { const f = save.fav[+v]; if (f) { $('ovStart').classList.remove('on'); S.mode = 'menu'; replay(f, () => { S.sim = Sim.create(S.hole, S.hole.tee.x, S.hole.tee.z); View.resetBall(); showHighlights(); }); } } else if (a === 'grudge') showGrudge(); else if (a === 'records') showRecords(); else if (a === 'tricks') showTricks(); else if (a === 'trick') startTrick(holeIndex(v)); else if (a === 'locker') showLocker(); else if (a === 'dset') dripAct(v); else if (a === 'dbuy') dripAct('buy'); else if (a === 'dno') dripAct('no'); else if (a === 'rival') rivalAct(v); else if (/^(snap|sback|spic|skeep|sdrop)$/.test(a)) snapAct(a, v); else matchAct(a, v);
};
$('menuBody').addEventListener('click', onMenu); $('mHead').addEventListener('click', onMenu);
/* "Send feedback": the hub draws the whole form. Only offered when the hub has it. */
let fbOpen = false;
async function feedback() { if (fbOpen || !(window.Hub && Hub.openFeedback)) return; fbOpen = true; try { await Hub.openFeedback('nogimmes'); } catch (e) {} fbOpen = false; }
function showTricks() {
  screen = { k: 'tricks' }; const L = TRICKS();
  let h = '<div class="tiles">' + L.map(x => `<button data-a="trick" data-v="${x.id}"><b>${x.n}</b><small>${esc(x.name)}</small><small>${esc(x.tip)}</small><span class="st${trickStars(x) ? '' : ' none'}">${starStr(trickStars(x))}</span></button>`).join('');
  h += '</div><p class="dim">Stars: ★★★ first try · ★★ within three · ★ got there in the end.</p><div class="row"><button data-a="main">Back</button></div>';
  menu(h, `<b>Trick Shots</b> · ★ ${L.reduce((a, x) => a + trickStars(x), 0)} of ${L.length * 3}`);
}
function pause(v) { if (S.mode === 'menu' || S.mode === 'done' && v) return; S.paused = v; S.drag = null; S.power = 0; if (v) { writeSave(); $('bDrop').hidden = !(S.mode === 'aim' && !S.live && !S.trick && S.lastFrom && S.strokes > 0); $('errNote').textContent = HICCUPS.length ? 'Last hiccup: ' + HICCUPS[0].slice(0, 140) : ''; $('bSound').textContent = save.mute ? 'Sound: off' : 'Sound: on'; $('bMusic').textContent = save.music === false ? 'Music: off' : 'Music: on'; $('pauseCard').innerHTML = pauseCard(); } $('ovPause').classList.toggle('on', v); }
function pauseCard() {                                        // the scorecard on the pause screen
  if (S.live) return Live.table();
  if (S.trick) return `<p>${esc(S.hole.tip)}</p><p class="dim">One putt, in the cup. Miss and it goes back to the tee.</p>`;
  if (S.match) { const v = mview(S.match.id); return v ? mtable(v, true) : ''; }
  if (S.round) return card(S.round.course, S.round.scores, 'You', S.round.idx, S.round.span);
  return (sp => card(S.hole.world, holesOf(S.hole.world, sp).map(h => save.best[h.id]), 'Best', (S.hole.n - 1) % 9, sp))(S.hole.n > 9 ? 'b' : 'f');
}
function hud() {
  { const mv = S.match && !S.live ? mview(S.match.id) : null; $('hMatch').textContent = mv ? matchLine(mv) : ''; }
  if (S.trick) { $('hName').textContent = `Trick ${S.hole.n} · ${S.hole.name}`; $('hSub').textContent = `${S.hole.tip} · try ${S.trick.tries + 1}`; return; }
  const R = S.round; $('hName').textContent = `${S.hole.n}. ${S.hole.name}`; let t = `Par ${S.hole.par} · ` + (S.mode === 'aim' ? `stroke ${S.strokes + 1}` : `${S.strokes} played`);
  if (R && R.scores.length) { const H = holesOf(R.course, R.span), tot = R.scores.reduce((a, b) => a + b, 0), par = H.slice(0, R.scores.length).reduce((a, h) => a + h.par, 0); t += ` · round ${vsPar(tot - par)}`; }
  $('hSub').textContent = t;
}

/* ---------- the whispering announcer ---------- */
const LINES = {
  tee: ['Quiet, please. They are thinking. Or stalling.', 'A fresh hole. Hope springs eternal.', 'Hushed crowd here. Mostly squirrels.'],
  ace: ['In one. There will be no living with them.', 'One putt. Somebody frame it.', 'In one. Somewhere, the group chat stirs.'],
  birdie: ['Birdie. Try to look like you expected that.', 'Under par, and visibly smug about it.'],
  par: ['Par. Perfectly respectable. Nobody will remember it.', 'Par. The beige cardigan of scores.'],
  bogey: ['Bogey. We do not need to talk about it.', 'One over. The cup was right there the whole time.', 'Bogey. Bold strategy, losing.'],
  worse: ['That took a while. We all aged together.', 'It is in, eventually. Like a tax return.', 'Somewhere, a putter is asking to be traded.', 'You could have walked it in faster.', 'They read that putt from four sides. They learned nothing.'],
  pickup: ['Eight. That is plenty. Pick it up and never speak of it.'],
  water: ['It is wet. One stroke for the swim.', 'A bold line. Also a pond.'],
  oob: ['Off the edge of the known world. One stroke.', 'That one has left the building. One stroke.'],
  lava: ['Lava. The ball is now a memory. One stroke.', 'It melted. One stroke, and a moment of silence.'],
  tar: ['Tar. Things that go in there stay in there.', 'Sticky. Dinosaurs had the same problem.'],
  bonk: ['Oof. That had the right of way.', 'Bonk. Nature is undefeated.', 'A collision. Neither party will apologise.'],
  tunnel: ['Down the hole it goes. We wait.', 'Gone underground. Bold.'],
  cannon: ['Fire in the hole.', 'Boom. It has left the deck.', 'That is one way to cross water.'],
  void: ['Lost in space. One stroke.', 'It will orbit forever. One stroke.'],
  air: ['It is airborne. Nobody panic.', 'Liftoff.', 'Full send. No plan. Respect.'],
  lipout: ['A lip-out. The cup has standards.', 'Too hot. It hopped the cup. That one had a family.', 'Over the top. The cup wanted nothing to do with it.'],
  yourturn: ['Your putt. Everyone is watching. Most are hoping.', 'You are up. Try to ignore them.', 'Your turn. The trash talk writes itself.'],
  livein: ['In. Somebody owes somebody an apology.', 'Drained it. Look at their faces.', 'Bottom of the cup. Collect your respect.'],
  theirin: ['It dropped. Sickening.', 'In. You will never hear the end of it.', 'They made it. Act like you are happy for them.'],
  knock: ['Contact. That is going in the group chat.', 'Bumped. No apology offered, none expected.'],
  sand: ['The beach. Lovely this time of year.', 'Sand. It gets everywhere.'],
  bank: ['Off the boards. Entirely on purpose, I am sure.', 'A firm knock. The boards have feelings too.'],
  close: ['Agonizing. A gimme anywhere else. Not here.', 'That is a gimme in any decent group. Not this one.', 'So close. And yet: no gimmes.', 'Inches. They will have to tap it in like everyone else.'],
  trickyes: ['Filthy. Do that again with people watching.', 'That is the one you tell everybody about.', 'Called it. You did call it, right?'],
  tricknope: ['It went in, but not like that. Back to the tee.', 'In the cup, out of the rules. Again.'],
  trickmiss: ['No. Back to the tee.', 'Not that. Again.', 'Close does not count. Again.', 'The tee missed you.'],
  weak: ['Timid. The ball barely noticed.', 'A cautious little nudge there.', 'Hit it. It will not bite.', 'Never up, never in.']
};
const mem = () => save.st && typeof save.st === 'object' ? save.st : (save.st = { aces: 0, water: 0, close: 0, over: 0, under: 0 });   // what the announcer remembers; never missing
function sayText(t) { const c = $('cap'); c.textContent = t; c.classList.add('on'); S.capT = 5; }
function say(k) { const L = LINES[k]; if (!L) return; const c = $('cap'); c.textContent = L[Math.random() * L.length | 0]; c.classList.add('on'); S.capT = 4.2; }

/* ---------- input: pull back and release ---------- */
/* One finger pulls back to putt. Two fingers (or a two-finger swipe on a trackpad) turn the view, and a second finger
   landing calls off any putt in progress. A putt is also called off by sliding back to where you started, or onto Cancel. */
const CANCEL_R = 26, touches = new Map(); let look = null;
const avgX = () => { let n = 0; for (const t of touches.values()) n += t.x; return n / (touches.size || 1); };
function overCancel(d) { const r = $('bCancel').getBoundingClientRect(); return r.width > 0 && d.x >= r.left - 8 && d.x <= r.right + 8 && d.y >= r.top - 8 && d.y <= r.bottom + 8; }
function aimFromDrag() {
  const d = S.drag, dx = d.x - d.x0, dy = d.y - d.y0, len = Math.hypot(dx, dy), max = Math.max(130, Math.min(260, Math.min(W, H) * .42));
  d.cancel = overCancel(d); if (len < CANCEL_R || d.cancel) { S.power = 0; return; }
  const f = View.dirOf(S.over ? 0 : View.cam.yaw), rx = -f.z, rz = f.x, ax = -dx * rx + dy * f.x, az = -dx * rz + dy * f.z, L = Math.hypot(ax, az) || 1;
  const p = Math.min(1, (len - CANCEL_R) / max); if (Math.abs(p - S.power) > .08) Snd.tick(p); S.ax = ax / L; S.az = az / L; S.power = p;
}
cv.addEventListener('pointerdown', e => {
  Snd.unlock(); if (S.mode === 'replay') return endReplay();
  if (e.pointerType === 'touch') { touches.set(e.pointerId, { x: e.clientX }); try { cv.setPointerCapture(e.pointerId); } catch (_) {} if (touches.size >= 2) { S.drag = null; S.power = 0; look = { x: avgX() }; return; } }
  if (look || S.mode !== 'aim' || S.paused || S.drag || e.button > 0) return;
  S.kb = false; S.drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, cancel: false }; try { cv.setPointerCapture(e.pointerId); } catch (_) {}
});
addEventListener('pointermove', e => {
  const t = touches.get(e.pointerId); if (t) { t.x = e.clientX; if (look) { if (touches.size >= 2 && S.mode !== 'menu' && !S.paused) { const x = avgX(); View.cam.yaw -= (x - look.x) * .008; look.x = x; } return; } }
  const d = S.drag; if (!d || e.pointerId !== d.id) return; if (e.pointerType === 'mouse' && e.buttons === 0) return release(); d.x = e.clientX; d.y = e.clientY; aimFromDrag();
});
function release() { const d = S.drag; if (!d) return; S.drag = null; if (S.power > 0 && !d.cancel) putt(S.ax, S.az, S.power); S.power = 0; }
function lift(e, cancelled) {
  touches.delete(e.pointerId); if (look) { if (!touches.size) look = null; return; }
  if (S.drag && e.pointerId === S.drag.id) { if (cancelled) { S.drag = null; S.power = 0; } else release(); }
}
addEventListener('pointerup', e => lift(e, false)); addEventListener('pointercancel', e => lift(e, true));
cv.addEventListener('wheel', e => { if (S.mode === 'menu' || S.paused || S.drag) return; e.preventDefault(); const dx = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : 0; if (dx) View.cam.yaw += dx * .004; }, { passive: false });
addEventListener('keydown', e => {
  if (e.repeat || fbOpen) return; keys[e.code] = true; Snd.unlock();
  if (e.code === 'Escape' || e.code === 'KeyP') { if (S.drag) { S.drag = null; S.power = 0; } else pause(!S.paused); return; }
  if (S.mode !== 'aim' || S.paused) return;
  if (/^Arrow|^Key[WASD]$/.test(e.code)) { S.kb = true; e.preventDefault(); }
  if (e.code === 'KeyM') toggleMap();
  if ((e.code === 'Space' || e.code === 'Enter') && !S.drag) { e.preventDefault(); S.kb = true; const f = View.dirOf(View.cam.yaw); if (S.over) toggleMap(); putt(f.x, f.z, S.kbPower); }
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; S.turn = 0; });
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (S.mode === 'aim' || S.mode === 'roll') pause(true); else writeSave(); } });
addEventListener('pagehide', () => writeSave());
function hold(id, dir) { const b = $(id), on = e => { e.preventDefault(); S.turn = dir; try { b.setPointerCapture(e.pointerId); } catch (_) {} }, off = () => { if (S.turn === dir) S.turn = 0; }; b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('lostpointercapture', off); }
hold('bL', -1); hold('bR', 1);
function toggleMap() { S.over = !S.over; $('bMap').classList.toggle('lit', S.over); }
$('bMap').onclick = () => { Snd.ui(); toggleMap(); };
$('bPause').onclick = () => pause(!S.paused); $('bResume').onclick = () => pause(false); $('bMenu').onclick = toMenu; $('bMenu2').onclick = toMenu;
$('bRestart').onclick = () => S.trick ? startTrick(S.hi) : startHole(S.hi);
$('bMusic').onclick = () => { save.music = save.music === false; Snd.musicOn(save.music); $('bMusic').textContent = save.music ? 'Music: on' : 'Music: off'; writeSave(); };
$('bAgain').onclick = () => S.trick ? startTrick(S.hi) : S.round ? startRound(S.round.course, S.round.span) : startHole(S.hi);
$('bNext').onclick = () => { if (S.trick) return startTrick(S.hi + 1); if (S.match) return startMatchHole(S.match.id); if (S.round) startHole(holeIndex(holesOf(S.round.course, S.round.span)[S.round.idx].id)); else startSingle(holeIndex(allHoles(S.hole.world)[S.hole.n].id)); };
$('bCard').onclick = () => { const C = S.card; if (!C) return; leavePlay(); SNAPS[C.id] = C; showSnap(C.id, 'course'); };
$('bCourse').onclick = () => { const w = S.hole.world, mt = S.match, tk = S.trick; leavePlay(); tk ? showTricks() : mt ? showMatch(mt.id) : showCourse(w); };
$('bFb').onclick = feedback; $('bCardOk').onclick = () => $('ovCard').classList.remove('on'); $('bDrop').onclick = stuckDrop; $('bDropAt').onclick = dropSwap;
$('bReplay').onclick = () => { if (!S.lastShot || S.mode !== 'done') return; $('ovDone').classList.remove('on'); replay(S.lastShot, () => $('ovDone').classList.add('on')); };
$('bFav').onclick = () => { if (!S.lastShot) return; save.fav.unshift(Object.assign({ pv: Sim.PV, n: `${S.hole.name} · ${$('doneT').textContent}`, ts: Date.now() }, S.lastShot)); save.fav.length = Math.min(save.fav.length, 12); writeSave(); $('bFav').textContent = 'Saved'; $('bFav').disabled = true; };
$('repTag').onclick = endReplay;
for (const id of ['ovLive', 'liveCtl', 'hkList']) $(id).addEventListener('click', Live.click);
$('bSound').onclick = () => { save.mute = !save.mute; Snd.mute(save.mute); $('bSound').textContent = save.mute ? 'Sound: off' : 'Sound: on'; writeSave(); };
for (const b of ['bHub2', 'bHub3']) $(b).onclick = () => { writeSave(); if (window.ONLINE) ONLINE.exit(); };

/* ---------- loop ---------- */
function resize() { W = innerWidth; H = innerHeight; document.body.classList.toggle('port', H > W); const d = Math.min(2, devicePixelRatio || 1); fx.width = W * d; fx.height = H * d; fg.setTransform(d, 0, 0, d, 0, 0); View.resize(); }
function update(dt) {
  if (S.capT > 0 && (S.capT -= dt) <= 0) $('cap').classList.remove('on');
  View.cam.over += ((S.over ? 1 : 0) - View.cam.over) * Math.min(1, dt * 6);
  if (S.live) Live.update(dt);
  if (S.mode !== 'roll') { S.clockF += dt * 240; const n = S.clockF | 0; S.clock += n; S.clockF -= n; }
  if (S.mode === 'aim') {
    const slow = keys.ShiftLeft || keys.ShiftRight ? .25 : 1, t = S.turn + ((keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0)) * slow;
    if (t) View.cam.yaw += t * dt * 1.15;
    const pw = (keys.ArrowUp || keys.KeyW ? 1 : 0) - (keys.ArrowDown || keys.KeyS ? 1 : 0); if (pw) S.kbPower = Math.max(.03, Math.min(1, S.kbPower + pw * dt * .55 * slow));
    if (S.drag) View.setAim(S.sim.b, S.ax, S.az, S.power); else if (S.kb) { const f = View.dirOf(View.cam.yaw); View.setAim(S.sim.b, f.x, f.z, S.kbPower); } else View.setAim(S.sim.b, 0, 0, 0);
  } else if (S.mode === 'replay') {
    const r = S.rep, b = S.sim.b; if (!b.rest) { S.acc += dt * .45; let n = 0; while (S.acc >= Sim.DT && n++ < 40 && !b.rest) { Sim.step(S.sim); S.acc -= Sim.DT; for (const e of S.sim.ev) { if (e.k === 'wall' || e.k === 'bonk') Snd.wall(e.v); else if (e.k === 'lip') Snd.lip(); } S.sim.ev.length = 0; } }
    else { if (!r.in && S.sim.result === 'holed') { r.in = true; View.dropBall(); Snd.cup(); cheer(); } if ((r.t += dt) > 1.3) endReplay(); }
  } else if (S.mode === 'roll' && !S.live) {
    S.acc += dt; let n = 0; while (S.acc >= Sim.DT && n++ < 60 && !S.sim.b.rest) { Sim.step(S.sim); S.acc -= Sim.DT; if (S.sim.ev.length) events(); for (const gh of S.ghosts) if (!gh.gone && !gh.sim.b.rest) { Sim.step(gh.sim); if (gh.sim.b.rest) ghostRest(gh); } }
    if (S.sim.b.rest) putEnd();
  }
}
function overlay() {
  fg.clearRect(0, 0, W, H); const d = S.drag, p = S.drag ? S.power : S.kb && S.mode === 'aim' ? S.kbPower : 0;
  document.body.classList.toggle('pulling', !!d); $('bCancel').classList.toggle('hot', !!d && d.cancel);
  if (d) { const off = S.power <= 0;
    fg.setLineDash([4, 6]); fg.strokeStyle = off ? 'rgba(255,255,255,.9)' : 'rgba(255,255,255,.4)'; fg.lineWidth = 2; fg.beginPath(); fg.arc(d.x0, d.y0, CANCEL_R, 0, 7); fg.stroke(); fg.setLineDash([]);
    if (off && Math.hypot(d.x - d.x0, d.y - d.y0) > 4) { fg.font = '600 14px Fredoka, system-ui, sans-serif'; fg.textAlign = 'center'; fg.fillStyle = '#fff'; fg.fillText('Let go to cancel', d.x0, d.y0 - CANCEL_R - 10); }
    fg.lineCap = 'round'; fg.strokeStyle = 'rgba(255,255,255,.35)'; fg.lineWidth = 3; fg.setLineDash([2, 9]); fg.beginPath(); fg.moveTo(d.x0, d.y0); fg.lineTo(d.x, d.y); fg.stroke(); fg.setLineDash([]);
    fg.fillStyle = 'rgba(255,255,255,.25)'; fg.beginPath(); fg.arc(d.x0, d.y0, 7, 0, 7); fg.fill(); fg.strokeStyle = off ? 'rgba(255,140,120,.9)' : 'rgba(255,255,255,.8)'; fg.lineWidth = 2.5; fg.beginPath(); fg.arc(d.x, d.y, 20, 0, 7); fg.stroke(); }
  const pb = $('pow'); pb.classList.toggle('on', p > 0 && S.mode === 'aim' && !S.paused); if (p > 0) { $('powFill').style.width = (p * 100).toFixed(0) + '%'; $('powFill').style.background = `hsl(${120 - 120 * p},75%,52%)`; }
}
function cheer() { const c = S.hole.cup; View.burst(c.x, Sim.heightAt(S.hole, c.x, c.z), c.z, save.look.fx); }   // the sink celebration from the pro shop
let last = performance.now();
function frame(t) {
  requestAnimationFrame(frame);                                 // first, so nothing that goes wrong below can stop the game drawing
  const dt = Math.min(.05, (t - last) / 1000); last = t;
  try { frameNow(dt); } catch (e) { hiccup('frame', e); if (S.mode === 'roll' && !S.live && S.sim && S.sim.b.rest) { S.mode = 'aim'; try { hud(); } catch (_) {} } }   // never leave a finished putt hanging
}
function frameNow(dt) {
  if (S.hole) { if ((S.mode !== 'menu' || S.rep) && (!S.paused || S.live)) update(dt); View.setBall(S.sim.b, dt); View.ghosts(S.mode === 'menu' ? [] : S.live ? Live.balls() : S.ghosts); View.frame(S.paused ? 0 : dt, S.sim.b, S.mode === 'roll', S.mode === 'roll' || S.mode === 'replay' ? S.sim.clock : S.clock); overlay(); }
}

/* ---------- boot ---------- */
(async () => {
  try { View.init(cv); } catch (e) { $('startSub').textContent = 'This device could not start the 3D view. Try updating your browser.'; $('ovStart').classList.add('on'); return; }
  addEventListener('resize', resize); resize();
  document.body.classList.toggle('hasfb', !!(window.Hub && Hub.openFeedback));
  if (window.ONLINE) { const s = await ONLINE.boot(); if (s) save = Object.assign(save, s); }
  else { try { save = Object.assign(save, JSON.parse(localStorage.getItem(LOCAL_KEY)) || {}); } catch (e) {} }
  if (!save.best || typeof save.best !== 'object') save.best = {};          // the starter game kept a number here
  if (!Array.isArray(save.fav)) save.fav = []; save.fav = save.fav.filter(f => f && f.pv === Sim.PV);   /* a highlight only replays true under the physics it was hit with */
  if (!Array.isArray(save.cups)) save.cups = []; if (!Array.isArray(save.tro)) save.tro = []; save.tro = save.tro.filter(x => x && typeof x.id === 'string' && typeof x.t === 'string'); save.st = Object.assign({ aces: 0, water: 0, close: 0, over: 0, under: 0 }, save.st);
  for (const k of ['cb', 'cbs', 'mm', 'led', 'own', 'rv', 'tr']) if (!save[k] || typeof save[k] !== 'object') save[k] = {}; save.keep = cleanKeep(save.keep);
  const r = save.run;                                                       // drop a half-finished hole this version can't resume
  if (r && !(HOLES.some(h => h.id === r.hole) && (r.fresh || isFinite(r.x) && isFinite(r.z) && r.strokes >= 0) && (!r.match || save.mm[r.match] && save.mm[r.match].full && !save.mm[r.match].out && (v0 => !v0 || holeAt(v0, save.mm[r.match].sc.length) === HOLES[holeIndex(r.hole)])(mview(r.match))) && (!r.course || worldOf(r.course) && Array.isArray(r.scores) && r.scores.length === r.idx && r.idx < holesOf(r.course, r.span).length))) save.run = null;
  Snd.mute(!!save.mute); Snd.musicOn(save.music !== false); Snd.music('menu'); fixLook(); View.setLook(myLook());
  if (window.ONLINE) ONLINE.event('sync', { rounds: Object.keys(save.cb).map(k => { const q = k.split(':'), w = worldOf(q[0]); return w && typeof save.cb[k] === 'number' ? { board: boardOf(w, q[1]), total: save.cb[k] } : null; }).filter(Boolean) });
  /* a hole on screen behind the menu */
  const i = save.run ? holeIndex(save.run.hole) : 0; S.hole = Sim.prep(HOLES[i]); S.hi = i; View.loadHole(S.hole); S.sim = Sim.create(S.hole, S.hole.tee.x, S.hole.tee.z); View.cam.yaw = View.aimYawToCup(S.sim.b); S.over = false;
  showMenu(); requestAnimationFrame(frame);
  let stash = ''; try { stash = sessionStorage.getItem('ng-link') || ''; sessionStorage.removeItem('ng-link'); } catch (e) {}   // a link followed before signing in
  const qs = new URLSearchParams(location.search.length > 1 ? location.search : stash), ml = qs.get('m'), sj = new URLSearchParams(stash).get('join');
  let code = window.ONLINE && Live.available() && Hub.linkedMatch && Hub.linkedMatch('nogimmes');   // opened from a Join button or an invite link, or reloaded mid-match
  if (!code && sj && /^[A-Za-z0-9]{4}$/.test(sj) && window.ONLINE && Live.available()) code = sj.toUpperCase();
  if (code) Live.open(code);
  else if (ml && /^[a-z0-9]{6,16}$/.test(ml) && window.ONLINE) {   // a challenge link: go straight to that match
    try { history.replaceState(history.state, '', location.pathname); } catch (e) {}
    fetchMatches().then(() => { if (S.mode !== 'menu' || S.live) return; if (mview(ml)) showMatch(ml); else showH2H(); });
  }
})();
