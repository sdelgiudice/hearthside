'use strict';
/* ============ Buzzed In: screens, saving, solo, daily and live play ============
   The rules live in rules.js (no drawing). This file draws G, the public game state, and passes on what players do.
   Solo and daily: this device runs the rules. Live: one device is the judge (the room's host, or the writer of a
   family pack, who sits out), runs the rules and shares G; everyone else sends what they do with room.send. */
const GAME = 'buzzedin';
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clone = o => JSON.parse(JSON.stringify(o));
const num = n => Number(n || 0).toLocaleString();
const PACKS = {
  classic: { n: 'Classic', d: 'Typed answers. A miss costs points.', typed: true, pen: true },
  kids: { n: 'Kids', d: 'Four choices. Never lose points.', typed: false, pen: false },
  pub: { n: 'Pub trivia', d: 'General knowledge from free question packs.', typed: false, pen: true, lazy: true }
};

/* ---------- save ---------- */
const LOCAL_KEY = GAME + '-save';
let save = { v: 1, seen: {}, best: {}, plays: 0, wins: 0, run: null, runAt: 0, drun: null, daily: {}, dsum: 0, fam: [], famDel: [], set: { sound: true, pubTyped: false }, setAt: 0, posted: [] };
function writeSave() {
  if (X && G && G.mode === 'solo' && G.ph !== 'over') { save.run = { G, P: X.P }; save.runAt = Date.now(); }
  if (X && G && G.mode === 'daily' && G.ph !== 'over') { save.drun = { day: G.dayNo, G }; save.runAt = Date.now(); }
  if (window.ONLINE) ONLINE.save(save);
  else try { localStorage.setItem(LOCAL_KEY, JSON.stringify(save)); } catch (e) {}
}
window.writeSave = writeSave;

/* ---------- state ---------- */
let me = { id: 'me', name: 'You' };
let S = { screen: 'menu' };            // which screen, plus that screen's own bits
let G = null, X = null, room = null;   // the game everyone sees; the rules context (only when this device judges); the live room
let paused = false, tEnd = 0, lastN = -1, lastKey = '', seenAll = {}, matches = [], stopWatch = null;
let bz = { seq: 0, openAt: 0, early: false, sent: false };
const today = () => { const d = new Date(); return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(2027, 0, 1)) / 864e5) + 1000; };

/* ---------- where clues come from ---------- */
const index = {};
function builtin(pack) {
  const P = window.BZPACK && BZPACK[pack]; if (!P) return null;
  if (!index[pack]) { const m = {}; for (const c of P.cats) m[c.i] = c; const f = {}; for (const x of P.finals || []) f[x.i] = x; index[pack] = { m, f }; }
  const days = (BZPACK.daily || { days: [] }).days;
  return { cat: i => index[pack].m[i], final: i => index[pack].f[i], daily: d => days[((d % days.length) + days.length) % days.length] };
}
function famClean(p) {               // a family pack as the rules want it: blank or half-written clues become gaps
  const ok = c => c && String(c.q || '').trim() && String(c.a || '').trim() && (p.typed || (c.w || []).filter(w => String(w || '').trim()).length === 3);
  const mk = c => ({ q: c.q.trim(), a: c.a.trim(), alt: String(c.alt || '').split(',').map(s => s.trim()).filter(Boolean), w: (c.w || []).map(w => String(w || '').trim()) });
  const cats = (p.cats || []).map((c, i) => ({ i: String(i), n: String(c.n || '').trim() || 'Category ' + (i + 1), c: (c.c || []).map(q => ok(q) ? mk(q) : null) })).filter(c => c.c.some(Boolean));
  const fin = p.fin && ok(p.fin) ? Object.assign({ n: String(p.fin.n || '').trim() || 'Final' }, mk(p.fin)) : null;
  return { cats, fin };
}
function famSrc(p) { const F = famClean(p), m = {}; for (const c of F.cats) m[c.i] = c; return { cat: i => m[i], final: () => F.fin, daily: () => [] }; }
/* AI boards (game night only): written on the server by the hub's quiz function, read back by id once they're done.
   Every phone in the game loads the board, so whichever one becomes the judge can carry on. */
const AIB = {}, aiFail = {}; let aiSeq = 0;
function aiSrc(id) { const b = AIB[id]; if (!b) return null; const m = {}; b.cats.forEach((c, i) => { m[String(i)] = c; }); return { cat: i => m[i], final: () => b.final, daily: () => [] }; }
function aiWatch(id) {
  if (id == null || AIB[id] || aiFail[id] || aiWatch.on === id || !window.Hub || !Hub.quizBoard) return; aiWatch.on = id; const t0 = Date.now();
  const look = async () => {
    if (aiWatch.on !== id) return; let r = null; try { r = await Hub.quizBoard(id); } catch (e) {}
    if (r && r.status === 'done' && r.board && Array.isArray(r.board.cats)) { AIB[id] = r.board; aiWatch.on = null; aiSeq++; if (G && G.o && G.o.aiId === id && amJudge() && !X && G.ph !== 'lobby' && G.ph !== 'over') adopt(); render(); return; }
    if ((r && r.status === 'failed') || Date.now() - t0 > 240000) { aiFail[id] = (r && r.note) || 'That board took too long. Try again.'; aiWatch.on = null; aiSeq++; render(); return; }
    setTimeout(look, 2500);
  };
  look();
}
const isAI = g => !!g && (g.pack === 'ai' || (g.o && g.o.pack === 'ai'));
function srcFor(g) { if (isAI(g)) return aiSrc(g.o.aiId); if (g.pack === 'family') { const p = save.fam.find(f => f.id === g.famId); return p ? famSrc(p) : null; } return builtin(g.pack); }
function loadPack(pack) {
  if (window.BZPACK && BZPACK[pack]) return Promise.resolve(true);
  return new Promise(res => { const s = document.createElement('script'); s.src = 'packs/' + pack + '.js'; s.onload = () => res(!!(window.BZPACK && BZPACK[pack])); s.onerror = () => res(false); document.head.appendChild(s); });
}

/* ---------- sound: a few cheesy beeps, made on the spot ---------- */
let AC = null;
function tone(f, at, dur, type, vol) {
  if (!save.set.sound) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume();
    const cl = document.body.classList, kids = cl.contains('pk-kids'), pub = cl.contains('pk-pub');          // kids: soft and high. pub: buzzy arcade. classic: cheesy game show
    const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime + at; o.type = kids ? (type === 'sawtooth' ? 'triangle' : 'sine') : pub ? (type === 'sine' || type === 'triangle' ? 'square' : type || 'square') : type || 'square'; o.frequency.value = f * (kids ? 1.5 : pub ? .84 : 1); if (pub) vol = (vol || .08) * .7;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol || .08, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + dur + .02);
  } catch (e) {}
}
const SFX = {
  pick() { tone(520, 0, .08, 'triangle'); }, open() { tone(880, 0, .12, 'sine', .12); tone(1320, .1, .18, 'sine', .12); },
  buzz() { tone(180, 0, .25, 'sawtooth', .1); }, right() { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * .09, .16, 'triangle', .1)); },
  wrong() { tone(160, 0, .35, 'sawtooth', .09); tone(120, .12, .4, 'sawtooth', .09); }, time() { tone(330, 0, .12); tone(247, .14, .25); },
  bet() { [392, 494, 587, 784, 587, 784].forEach((f, i) => tone(f, i * .1, .14, 'square', .07)); }, win() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, i * .12, .2, 'triangle', .1)); }
};
function note(text) { const n = $('note'); n.textContent = text; n.classList.add('on'); clearTimeout(note.t); note.t = setTimeout(() => n.classList.remove('on'), 2600); }

/* ---------- running a game ---------- */
const live = () => !!room;
const amJudge = () => !!G && (room ? (G.host ? G.host === me.id : room.isHost) : true);
const amPlayer = () => !!G && !!G.pl && G.pl.indexOf(me.id) >= 0;
const hereSet = () => new Set(room ? room.players().filter(p => !p.away).map(p => p.id) : [me.id]);
const newId = () => Math.random().toString(36).slice(2, 10);

function act(kind, data) {            // something this player does
  if (!G) return;
  if (X && amJudge()) { if (BZ.input(X, me.id, kind, data)) changed(); }
  else if (room) room.send(kind, data || {});
}
function changed() {                  // the judge's copy moved on
  G = X.G;
  if (room) publish(); else writeSave();
  render();
}
function publish() { if (!room || !G) return; if (room.isHost) room.share(G); else room.send('G', G); }
setInterval(() => {
  const now = performance.now(), dt = Math.min(1000, now - (setInterval.last || now)); setInterval.last = now;
  if (!X || !G || !amJudge() || G.ph === 'lobby' || G.ph === 'over') return;
  if (!room && paused) return;
  if (room) X.here = hereSet();
  if (BZ.tick(X, dt)) changed();
}, 100);

function markSeen(g) {
  if (!g.rounds || g.pack === 'family' || g.pack === 'ai') return;
  const L = save.seen[g.pack] = save.seen[g.pack] || [];
  for (const r of g.rounds) for (const c of r.cats) if (L.indexOf(c.i) < 0) L.push(c.i);
  if (g.finalId != null) { const F = save.seen.fin = save.seen.fin || []; if (F.indexOf(g.finalId) < 0) F.push(g.finalId); }
  const all = (builtin(g.pack) && BZPACK[g.pack].cats.length) || 0;
  if (all && L.length > all - 12) save.seen[g.pack] = L.slice(-Math.floor(all / 3));      // nearly everything seen: let the oldest come round again
}
function pickFinal(pack, seedG, seenFin, boards) {     // not one whose answer is already on tonight's boards
  let F = (window.BZPACK && BZPACK[pack] && BZPACK[pack].finals) || []; if (!F.length) return null;
  const src = builtin(pack), on = []; for (const ids of boards || []) for (const i of ids) for (const q of src.cat(i).c) on.push(BZ.norm(q.a), BZ.norm(q.q));
  const ok = F.filter(f => { const a = BZ.norm(f.a); return !on.some(t => t === a || (a.length >= 5 && t.indexOf(a) >= 0)); }); if (ok.length) F = ok;
  const S2 = new Set(seenFin || []), fresh = F.filter(f => !S2.has(f.i)), L = fresh.length ? fresh : F;
  return L[Math.floor(BZ.rnd(seedG) * L.length)].i;
}
function deal(pack, len, seen, typed) {      // typed games only use sets whose answers are short enough to type (pub sets are marked ty)
  const seedG = { rs: (Math.random() * 2 ** 31) | 0 }, list = BZPACK[pack].cats.filter(c => !typed || c.ty !== 0);
  return { boards: BZ.deal(seedG, list.map(c => ({ i: c.i, n: c.n, t: c.t, a: c.c.map(q => BZ.norm(q.a)), x: c.c.map(q => BZ.norm(q.q)).join(' | ') })), seen, len), seedG };
}

async function startSolo(pack, len, typed) {
  if (!(await loadPack(pack))) return note('That pack could not be loaded. Check your connection.');
  const d = deal(pack, len, save.seen[pack], typed), src = builtin(pack);
  const g = BZ.newGame({ mode: 'solo', pack, typed, pen: PACKS[pack].pen, len, seed: d.seedG.rs, players: [me], boards: d.boards, final: pickFinal(pack, d.seedG, save.seen.fin, d.boards) }, src);
  g.gid = newId(); G = g; X = BZ.ctx(G, src); X.here = null; markSeen(G); save.plays++; paused = false; S = { screen: 'game' }; writeSave(); render(); status('solo');
}
function resumeSolo() {
  const r = save.run; if (!r) return; const src = srcFor(r.G); if (!src) { loadPack(r.G.pack).then(ok => ok ? resumeSolo() : note('That pack could not be loaded.')); return; }
  G = r.G; X = BZ.ctx(G, src, r.P || {}); paused = false; S = { screen: 'game' }; render(); status('solo');
}
function startDaily() {
  const day = today(), src = builtin('classic'); if (!src || !src.daily(day)) return note('No daily board today.');
  if (save.drun && save.drun.day === day) { G = save.drun.G; X = BZ.ctx(G, src); }
  else { G = BZ.newGame({ mode: 'daily', pack: 'daily', players: [me], seed: day, day: day - 1000 }, src); G.gid = 'd' + day; G.dayNo = day; X = BZ.ctx(G, src); save.daily[day] = { s: 0, k: 0 }; }
  paused = false; S = { screen: 'game' }; writeSave(); render(); status('daily');
}
function status(kind) { if (window.ONLINE) ONLINE.setStatus('Buzzed In · ' + ({ solo: 'playing solo', daily: 'on the daily board', live: 'at a game night', menu: 'in the basement' }[kind] || '')); }

/* a game ended: scores, bests, the feed. Once per game. */
function finished(g) {
  if (save.posted.indexOf(g.gid) >= 0) return; save.posted.push(g.gid); save.posted = save.posted.slice(-30);
  const mine = g.sc[me.id];
  if (g.mode === 'solo') {
    const nb = mine > (save.best[g.pack] || 0); if (nb) save.best[g.pack] = mine; save.run = null;
    if (window.ONLINE) ONLINE.event('solo', { pack: g.pack, len: g.len, score: mine, newBest: nb });
  } else if (g.mode === 'daily') {
    const right = g.res.filter(Boolean).length; save.daily[g.dayNo] = { s: mine, res: g.res, done: 1 }; save.dsum = (save.dsum || 0) + mine; save.drun = null;
    const keys = Object.keys(save.daily).sort((a, b) => a - b); while (keys.length > 60) delete save.daily[keys.shift()];
    if (window.ONLINE) ONLINE.event('daily', { day: g.dayNo, score: mine, right, sum: save.dsum });
  } else if (amPlayer()) {
    save.plays++; const won = g.win.indexOf(me.id) >= 0 && g.pl.length > 1; if (won) save.wins++;
    if (window.ONLINE) ONLINE.event('live', { won, wins: save.wins, score: mine, players: g.pl.length, shared: g.win.length > 1 });
  }
  if ((g.win || []).indexOf(me.id) >= 0 || g.mode !== 'live') SFX.win();
  writeSave();
}

/* ---------- live play ---------- */
function watch() { if (stopWatch || !window.Hub || !Hub.watchMatches) return; stopWatch = Hub.watchMatches(list => { matches = (list || []).filter(m => m.game === GAME); if (S.screen === 'night') render(); }); }
function unwatch() { if (stopWatch) { stopWatch(); stopWatch = null; } }
function enter(r, lobby) {
  if (!r) return note('Live play is not available right now.');
  room = r; G = lobby || null; X = null; seenAll = {}; S = { screen: 'game', rs: 'connecting' }; unwatch(); status('live'); if (isAI(G)) aiWatch(G.o.aiId);
  r.on('status', (s, why) => {
    S.rs = s;
    if (s === 'full' || s === 'started' || s === 'gone' || s === 'closed') { const msg = { full: 'That game is full.', started: 'That game has already started.', gone: 'That game is no longer there.' }[s]; if (room === r) { room = null; G = null; X = null; S = { screen: 'night' }; watch(); if (msg) note(msg); } }
    render();
  });
  r.on('open', () => { if (G && G.ph === 'lobby' && amJudge()) publish(); sendSeen(); });
  r.on('players', () => { if (X) X.here = hereSet(); render(); });
  r.on('host', (id, isMe) => { if (isMe) takeOver(); render(); });
  r.on('shared', g => recv(g));
  r.on('msg', (kind, data, p) => {
    if (kind === 'G') { if (data && typeof data === 'object' && (data.host ? p.id === data.host : p.id === r.host)) { recv(data); if (r.isHost) r.share(data); } return; }
    if (kind === 'seen') { if (Array.isArray(data)) seenAll[p.id] = data.slice(0, 900).map(String); return; }
    if (X && amJudge() && G.ph !== 'lobby' && typeof kind === 'string') { if (BZ.input(X, p.id, kind, data)) changed(); }
  });
  render();
}
function sendSeen() { if (!room || !G || !G.o || G.o.pack === 'family' || G.o.pack === 'ai') return; room.send('seen', (save.seen[G.o.pack] || []).concat(save.seen.fin || []).slice(-900)); }
function recv(g) {
  if (!g || typeof g !== 'object' || !g.ph) return;
  if (X && amJudge() && G && g.gid === G.gid && (g.n || 0) <= (G.n || 0)) return;        // my own copy is newer
  const fresh = !G || g.gid !== G.gid; G = g; X = null;
  if (fresh) { sendSeen(); if (g.o && PACKS[g.o.pack] && PACKS[g.o.pack].lazy) loadPack(g.o.pack); }
  if (isAI(g)) aiWatch(g.o.aiId);
  if (amJudge() && g.ph !== 'lobby' && g.ph !== 'over') adopt();
  render();
}
function adopt() {                    // this device is now the judge of a game already going
  const src = srcFor(G); if (!src) return;
  X = BZ.ctx(clone(G), src); X.here = hereSet(); BZ.resume(X); G = X.G; publish();
}
function takeOver() { if (!G) return; if (G.host && G.host !== me.id) return; if (G.ph === 'lobby' || G.ph === 'over') return publish(); if (!X) adopt(); render(); }
async function openNight(o) {
  if (!window.Hub || !Hub.openMatch) return note('Open Buzzed In from Hearthside to play live.');
  if (o.pack !== 'family' && o.pack !== 'ai' && !(await loadPack(o.pack))) return note('That pack could not be loaded.');
  const fam = o.pack === 'family' ? save.fam.find(f => f.id === o.famId) : null;
  const pname = fam ? fam.n : o.pack === 'ai' ? 'AI board' : PACKS[o.pack].n, title = pname + ' · ' + (o.len === 2 ? 'Full' : 'Quick');
  const lobby = { ph: 'lobby', gid: newId(), n: 0, o: { pack: o.pack, typed: o.typed, len: o.len, name: pname, aiId: o.aiId == null ? null : o.aiId, level: o.level || null }, host: fam ? me.id : null, famId: fam ? fam.id : null };
  enter(Hub.openMatch(GAME, { seats: fam ? 7 : 6, title, info: {} }), lobby);
}
function startNight() {
  if (!room || !G || G.ph !== 'lobby' || !amJudge()) return;
  const o = G.o; let players = room.players().map(p => ({ id: p.id, name: p.name })); if (G.host) players = players.filter(p => p.id !== G.host);
  if (players.length < (G.host || o.pack === 'ai' ? 1 : 2)) return note(G.host ? 'Wait for at least one player to join.' : 'Wait for at least one more player to join.');      // an AI board may be played alone
  let g, src;
  if (o.pack === 'family') {
    const p = save.fam.find(f => f.id === G.famId), F = p && famClean(p); if (!F || !F.cats.length) return note('That pack has no finished clues yet.');
    src = famSrc(p); const ids = F.cats.map(c => c.i), boards = ids.length > 6 && o.len === 2 ? [ids.slice(0, 6), ids.slice(6, 12)] : [ids.slice(0, 6)];
    g = BZ.newGame({ mode: 'live', pack: 'family', typed: !!p.typed, pen: true, len: boards.length, seed: (Math.random() * 2 ** 31) | 0, players, boards, final: F.fin ? 0 : null, host: me.id }, src);
  } else if (o.pack === 'ai') {
    const b = AIB[o.aiId]; src = aiSrc(o.aiId); if (!b || !src) return note('The board is still being written.');
    const ids = b.cats.map((c, i) => String(i)), boards = ids.length > 6 && o.len === 2 ? [ids.slice(0, 6), ids.slice(6, 12)] : [ids.slice(0, 6)];
    g = BZ.newGame({ mode: 'live', pack: 'ai', typed: !!o.typed, pen: o.level !== 'kids', len: boards.length, seed: (Math.random() * 2 ** 31) | 0, players, boards, final: b.final ? 0 : null }, src);
  } else {
    src = builtin(o.pack); if (!src) return note('Still loading that pack. Try again in a moment.');
    let seen = (save.seen[o.pack] || []).concat(save.seen.fin || []); for (const k in seenAll) seen = seen.concat(seenAll[k]);
    const d = deal(o.pack, o.len, seen, o.typed);
    g = BZ.newGame({ mode: 'live', pack: o.pack, typed: o.typed, pen: PACKS[o.pack].pen, len: o.len, seed: d.seedG.rs, players, boards: d.boards, final: pickFinal(o.pack, d.seedG, seen, d.boards) }, src);
  }
  g.gid = newId(); g.o = o; g.famId = G.famId || null; G = g; X = BZ.ctx(G, src); X.here = hereSet(); room.lock(true); changed();
}
function againNight() { if (!room || !G || G.ph !== 'over' || !amJudge()) return; X = null; G = { ph: 'lobby', gid: newId(), n: 0, o: G.o, host: G.host || null, famId: G.famId || null }; room.lock(false); publish(); render(); }
function leaveNight() { if (room) { const r = room; room = null; try { r.leave(); } catch (e) {} } G = null; X = null; }

/* ---------- drawing ---------- */
function toMenu() { if (room) leaveNight(); else if (G) writeSave(); G = null; X = null; paused = false; document.body.classList.remove('paused'); $('ovPause').classList.remove('on'); S = { screen: 'menu' }; status('menu'); render(); }
function pause(v) {
  if (S.screen !== 'game' || !G) return; paused = v; document.body.classList.toggle('paused', v && !room);
  if (v) { writeSave(); $('ans').blur(); }
  $('savedNote').textContent = room ? 'The game carries on while you are here.' : 'Saved';
  $('bSound').textContent = 'Sound: ' + (save.set.sound ? 'on' : 'off');
  $('ovPause').classList.toggle('on', v); if (!v) render();
}
const scoreStrip = () => `<div class="scores">${G.pl.map(id => { const p = room && room.players().find(p => p.id === id), c = G.cur; return `<div class="sc${id === me.id ? ' me' : ''}${(G.ph === 'pick' && G.picker === id) || (c && c.who === id) ? ' turn' : ''}${room && (!p || p.away) ? ' away' : ''}${G.sc[id] < 0 ? ' neg' : ''}">${esc(id === me.id && !room ? 'You' : G.nm[id])}<b>${num(G.sc[id])}</b></div>`; }).join('')}</div>`;
const timeBar = () => { if (!G.t) return ''; const left = Math.max(0, amJudge() && X ? G.t.ms : tEnd - performance.now()); return `<div class="time"><i style="transform:scaleX(${Math.min(1, left / G.t.of).toFixed(3)});animation-duration:${Math.round(left)}ms"></i></div>`; };
const name = id => esc(id === me.id ? 'You' : (G.nm && G.nm[id]) || (room && (room.players().find(p => p.id === id) || {}).name) || 'Someone');
const btn = (act, label, cls, extra) => `<button class="btn ${cls || ''}" data-act="${act}" ${extra || ''}>${label}</button>`;

function render() {
  const app = $('app'), view = $('view'); let top = '', rest = '', title = '', typing = false, split = false;
  const inGame = S.screen === 'game' && G;
  if (inGame) { ({ top, rest, title, typing } = drawGame()); split = true; }
  else {
    const D = SCREENS[S.screen] || SCREENS.menu, r = D(); title = r.title || ''; rest = `<div class="scroll" style="flex:1"><div class="menu">${r.html}</div></div>`;
  }
  // keep what someone is typing, and where the cursor is, across a redraw
  const keep = {}, act0 = document.activeElement && document.activeElement.id; view.querySelectorAll('input[id],textarea[id],select[id]').forEach(e => { keep[e.id] = e.value; });
  const key = S.screen + '|' + (G ? G.gid + '|' + G.n + '|' + (room ? S.rs + room.players().map(p => p.id + (p.away ? 'a' : '')).join() + room.host : '') : '') + '|' + (S.k || 0) + '|' + bz.sent + bz.seq + '|' + paused + '|' + aiSeq;
  if (key !== lastKey || !inGame) {
    lastKey = key;
    view.innerHTML = (top ? `<div class="s-top">${top}</div>` : '') + `<div class="s-rest${split ? ' split' : ''}">${rest}</div>`;
    for (const id in keep) { const e = $(id); if (e && e.dataset.keep !== '0') e.value = keep[id]; }
    if (act0 && act0 !== 'ans' && $(act0)) { try { $(act0).focus({ preventScroll: true }); } catch (e) {} }
  }
  let pk = inGame ? (G.pack || (G.o && G.o.pack)) : null; if (pk === 'ai') pk = G.o && G.o.level === 'kids' ? 'kids' : 'ai';                 // each pack has its own look; menus and family packs keep the basement
  if (pk !== render0.pk) { render0.pk = pk; document.body.classList.toggle('pk-pub', pk === 'pub'); document.body.classList.toggle('pk-kids', pk === 'kids'); }
  $('title').innerHTML = title ? `<span class="tape">${title}</span>` : '';
  $('bPause').hidden = !inGame;
  app.classList.toggle('typing', !!typing);
  if (!typing && document.activeElement === $('ans')) $('ans').blur();
}

function drawGame() {
  const g = G, c = g.cur, mine = c && c.who === me.id, player = amPlayer(), judgeOut = !!g.host && g.host === me.id;
  let top = '', rest = '', title = '', typing = false;
  if (room && S.rs && S.rs !== 'open') {
    const m = { connecting: 'Connecting…', down: 'Connection lost. Reconnecting…', off: 'Live play is not available right now.', elsewhere: 'You opened this game on another device.' }[S.rs] || 'Connecting…';
    return { title: 'Game night', top: '', rest: `<div class="stage"><div class="say">${m}</div>${S.rs === 'elsewhere' ? btn('here', 'Play here', 'primary') : ''}${btn('menu', 'Main menu', 'plain')}</div>`, typing: false };
  }
  if (!g || !g.ph) return { title: 'Game night', top: '', rest: `<div class="stage"><div class="say">Joining…</div>${btn('menu', 'Main menu', 'plain')}</div>` };
  if (g.ph === 'lobby') {
    const ai = g.o.pack === 'ai', L = room.players(), need = ai ? 1 : 2, canStart = amJudge(), aiReady = !ai || !!AIB[g.o.aiId], aiBad = ai && aiFail[g.o.aiId];
    title = esc(g.o.name) + ' · ' + (g.o.len === 2 ? 'Full' : 'Quick');
    rest = `<div class="stage"><div class="say">Game night</div><p class="sub">${g.o.pack === 'family' ? (g.host === me.id ? 'Your family pack. You host and sit out.' : 'A family pack. ' + name(g.host) + ' wrote it and hosts.') : ai ? 'A fresh board written by AI for tonight. ' + ({ kids: 'Kids level, no points lost.', family: 'Family level.', buffs: 'Trivia buff level.' }[g.o.level] || '') : esc(PACKS[g.o.pack].d)}${g.o.pack === 'pub' || ai ? (g.o.typed ? ' Typed answers.' : ' Four choices.') : ''}</p>
      ${ai ? `<div class="panel"><b>${aiBad ? esc(aiBad) : aiReady ? 'The board is ready.' : 'The AI is writing and checking your board. This takes about a minute…'}</b></div>` : ''}
      <div class="rank">${L.map(p => `<div class="try"><span>${esc(p.name)}${p.me ? ' (you)' : ''}</span><b>${g.host === p.id ? 'host' : p.away ? 'away' : 'ready'}</b></div>`).join('')}</div>
      <p class="sub small">Others join from the Hearthside TV, or from Game night in this game.${room.code ? ' Code ' + esc(room.code) + '.' : ''}</p>
      ${canStart ? btn('start', 'Start the game', 'primary', L.length < need || !aiReady ? 'disabled' : '') : `<p class="say">Waiting for ${g.host ? name(g.host) : 'the host'} to start</p>`}${btn('menu', 'Leave', 'plain')}</div>`;
    return { title, top, rest, typing };
  }
  if (g.host && room && !room.players().some(p => p.id === g.host && !p.away) && g.ph !== 'over')
    top = `<div class="panel"><b>Waiting for ${name(g.host)} to come back. They hold the answers.</b></div>`;
  const tv = (lbl, text, answer) => `<div class="tv">${lbl ? `<span class="lbl">${lbl}</span>` : ''}<p>${text}</p>${answer ? `<span class="ansr">${answer}</span>` : ''}</div>`;
  const secret = judgeOut && X && c && !c.a && g.ph !== 'bet' ? esc(srcFor(g).cat(g.rounds[g.rd].cats[c.c].i).c[c.r].a) : '';
  const choiceBtns = (list, gone, on, right, picked) => `<div class="choices">${list.map((t, i) => `<button class="ch${gone.indexOf(i) >= 0 ? ' gone' : ''}${right != null && t === right ? ' right' : ''}${picked === i ? ' picked' : ''}" data-act="${on}" data-i="${i}" ${on && gone.indexOf(i) < 0 ? '' : 'disabled'}>${esc(t)}</button>`).join('')}</div>`;

  if (g.ph === 'pick') {
    const R = g.rounds[g.rd], my = g.picker === me.id;
    title = g.mode === 'live' ? (my ? 'Your pick' : name(g.picker) + ' is picking') : g.rounds.length > 1 ? 'Round ' + (g.rd + 1) + ' of ' + g.rounds.length : 'Pick a clue';
    rest = `<div class="board${my ? ' mine' : ''}">${R.cats.map((cat, ci) => `<div class="brow"><div class="cat">${esc(cat.n)}</div><div class="cells">${[0, 1, 2, 3, 4].map(r => R.taken[ci * 5 + r] ? '<button class="cell u" disabled></button>' : `<button class="cell" data-act="pick" data-c="${ci}" data-r="${r}" ${my ? '' : 'disabled'}>${BZ.VALS[r] * (g.rd + 1)}</button>`).join('')}</div></div>`).join('')}</div>${g.t ? timeBar() : ''}${scoreStrip()}`;
    return { title, top, rest, typing };
  }
  if (g.ph === 'over') {
    const order = g.pl.slice().sort((a, b) => g.sc[b] - g.sc[a]); title = 'Final scores';
    let extra = '';
    if (g.mode === 'daily') { const d = save.daily[g.dayNo] || {}; extra = `<div class="dots">${(g.res || []).map(r => `<i class="${r ? 'y' : 'n'}"></i>`).join('')}</div><p class="sub">Come back tomorrow for a new board.</p>`; }
    if (g.mode === 'solo') extra = `<p class="sub">Your best in ${esc(PACKS[g.pack].n)}: ${num(save.best[g.pack])}</p>`;
    rest = `<div class="stage scroll"><div class="say">${g.mode === 'live' ? (g.win.length > 1 ? 'A tie!' : name(g.win[0]) + (g.win[0] === me.id ? ' win!' : ' wins!')) : g.mode === 'daily' ? 'Daily board done' : 'Game over'}</div>
      <div class="rank">${order.map(id => `<div class="try"><span>${name(id)}</span><b>${num(g.sc[id])}</b></div>`).join('')}</div>${extra}
      ${g.mode === 'live' ? (g.pack === 'ai' ? '<p class="sub">For another AI board, start a new game from Game night.</p>' : amJudge() ? btn('again', 'Play again', 'primary') : '<p class="sub">The host can start another game.</p>') : g.mode === 'solo' ? btn('solo', 'Play again', 'primary') : btn('daily', 'See today\'s scores', 'primary')}${btn('menu', 'Main menu', 'plain')}</div>`;
    return { title, top, rest, typing };
  }
  if (g.ph === 'fbet' || g.ph === 'fclue' || g.ph === 'freveal') {
    const F = g.fin, inn = F.in.indexOf(me.id) >= 0; title = 'Final clue · ' + esc(F.n);
    const waiting = `<p class="sub">${g.pl.map(id => name(id) + (F.in.indexOf(id) >= 0 ? ' ✓' : ' …')).join(' &nbsp; ')}</p>`;
    if (g.ph === 'fbet') {
      top = tv('The final clue', 'The category is<br>' + esc(F.n), '') + timeBar();
      const max = BZ.finalMax(g, me.id);
      rest = `<div class="stage">${player && !inn ? `<div class="say">Bet in secret, up to ${num(max)}</div><div class="betbox"><input id="betIn" type="number" inputmode="numeric" min="0" max="${max}" placeholder="0"><div class="chips"><button data-act="chip" data-n="0">0</button><button data-act="chip" data-n="${Math.floor(max / 2)}">Half</button><button data-act="chip" data-n="${max}">All ${num(max)}</button></div>${btn('fbet', 'Lock in my bet', 'primary')}</div>` : `<div class="say">${player ? 'Bet locked in' : 'Bets are going in'}</div>`}${g.mode === 'live' ? waiting : ''}</div>${scoreStrip()}`;
    } else if (g.ph === 'fclue') {
      top = tv(esc(F.n), esc(F.q), '') + timeBar(); typing = player && !inn && g.typed;
      rest = `<div class="stage">${F.lost && player && !inn ? '<p class="sub">The host changed, so bets were reset to 0.</p>' : ''}${player && !inn ? (g.typed ? '<div class="say">Type your answer above</div>' : choiceBtns(F.ch, [], 'fans')) : `<div class="say">${player ? 'Answer locked in' : 'Everyone is answering'}</div>`}${g.mode === 'live' ? waiting : ''}</div>${scoreStrip()}`;
    } else {
      top = tv(esc(F.n), esc(F.q), esc(F.a));
      rest = `<div class="stage scroll"><div class="tries">${F.res.slice(0, F.shown).map(r => `<div class="try"><span>${name(r.id)}: ${r.text ? '"' + esc(r.text) + '"' : 'no answer'}</span><b class="${r.ok ? 'ok' : 'no'}">${r.ok ? '+' : '−'}${num(r.bet)}</b></div>`).join('')}</div></div>${scoreStrip()}`;
    }
    return { title, top, rest, typing };
  }
  /* one clue: bet, read, buzz, answer, reveal */
  title = esc(c.n) + (g.mode === 'daily' ? '' : ' · ' + (c.bet && c.amt ? 'bet ' + num(c.amt) : c.val));
  const daily = g.mode === 'daily' ? `<div class="dots">${[0, 1, 2, 3, 4, 5].map(i => `<i class="${i < g.res.length ? (g.res[i] ? 'y' : 'n') : ''}${i === g.k ? ' c' : ''}"></i>`).join('')}</div>` : '';
  if (g.ph === 'bet') {
    const [lo, hi] = BZ.betRange(g, c.who);
    top = tv('Hidden bet!', mine ? 'Only you answer this one.<br>How much will you bet?' : name(c.who) + ' found a hidden bet', '') + timeBar();
    rest = `<div class="stage">${mine ? `<div class="betbox"><input id="betIn" type="number" inputmode="numeric" min="${lo}" max="${hi}" placeholder="${c.val}"><div class="chips"><button data-act="chip" data-n="${lo}">${lo}</button><button data-act="chip" data-n="${c.val}">${c.val}</button><button data-act="chip" data-n="${hi}">All ${num(hi)}</button></div>${btn('bet', 'Place my bet', 'primary')}</div>` : `<div class="say">${name(c.who)} ${c.who === me.id ? 'are' : 'is'} deciding…</div>`}</div>${scoreStrip()}`;
    return { title, top, rest, typing };
  }
  const hide = paused && !room;                                         // no peeking at the clue while a solo game is paused
  top = tv('', hide ? 'Paused' : esc(c.q), c.a ? esc(c.a) : secret ? 'Answer: ' + secret : '') + (g.ph === 'reveal' && g.mode !== 'live' ? '' : timeBar());
  if (g.ph === 'clue' || g.ph === 'buzz') {
    const out = c.out.indexOf(me.id) >= 0, open = g.ph === 'buzz';
    rest = `<div class="stage">${!g.typed && c.ch ? choiceBtns(c.ch, c.gone, '', null) : ''}${player ? `<button class="buzz ${out ? 'off' : open ? (bz.sent && bz.seq === c.seq ? 'down' : 'open') : 'wait'}" data-buzz="1">${out ? 'Out' : open ? (bz.sent && bz.seq === c.seq ? 'Buzzed!' : 'Buzz!') : 'Wait…'}</button>` : `<div class="say">${open ? 'Buzzers are open' : 'Reading…'}</div>`}${c.tries.length ? `<p class="sub">${c.tries.map(t => name(t.id) + ' missed').join(', ')}</p>` : ''}</div>${scoreStrip()}`;
  } else if (g.ph === 'ans') {
    typing = mine && g.typed && !hide;
    const who = g.mode === 'live' ? `<div class="say">${mine ? 'You buzzed in!' : name(c.who) + ' buzzed in'}${c.ms && !c.bet ? ' <small>(' + (c.ms / 1000).toFixed(2) + ' s)</small>' : ''}</div>` : '';
    rest = `<div class="stage">${daily}${who}${g.typed ? (mine ? (g.mode === 'live' ? '' : '<p class="sub">Type your answer above</p>') : '<p class="sub">They are typing…</p>') : choiceBtns(c.ch, c.gone, mine ? 'choice' : '', null)}${mine && g.mode !== 'live' && !c.bet ? btn('pass', 'Skip this one', 'plain') : ''}</div>${scoreStrip()}`;
  } else {                                                              // reveal
    const amt = c.bet ? c.amt : c.val, mineTry = c.tries.find(t => t.id === me.id && !t.ok && !t.pass && t.text && !t.asked), v = g.vote;
    let voteBox = '';
    if (v) {
      const canVote = !v.done && v.id !== me.id && (player || judgeOut) && v.yes.indexOf(me.id) < 0 && v.no.indexOf(me.id) < 0;
      voteBox = `<div class="panel"><h2>${name(v.id)} ${v.id === me.id ? 'say' : 'says'} "${esc(v.text)}" should count</h2>${v.done ? `<b>${v.ok ? 'Accepted' : 'Turned down'} (${v.yes.length} yes, ${v.no.length} no)</b>` : canVote ? `<div class="rowb">${btn('vote', 'Yes, count it', 'primary', 'data-y="1"')}${btn('vote', 'No', '', 'data-y="0"')}</div>` : `<span>${v.yes.length + v.no.length} voted…</span>`}</div>`;
    }
    rest = `<div class="stage scroll">${daily}${!g.typed && c.ch ? choiceBtns(c.ch, c.gone, '', c.a) : ''}<div class="tries">${c.tries.length ? c.tries.map(t => `<div class="try"><span>${name(t.id)}: ${t.pass ? 'skipped' : t.text ? '"' + esc(t.text) + '"' : 'no answer'}</span><b class="${t.ok ? 'ok' : 'no'}">${t.ok ? '+' + num(amt) : t.pass || !g.pen ? '0' : '−' + num(amt)}${t.over ? ' ✓' : ''}</b></div>`).join('') : '<div class="try"><span>Nobody buzzed in</span><b></b></div>'}</div>
      ${voteBox}${mineTry && g.typed && !v && g.mode !== 'daily' ? btn('challenge', g.mode === 'live' ? 'Challenge: I was right' : 'I was right, count it', 'plain') : ''}${g.mode !== 'live' ? btn('next', g.mode === 'daily' && g.k >= 5 ? 'See my score' : 'Next', 'primary') : ''}</div>${scoreStrip()}`;
  }
  return { title, top, rest, typing };
}

/* ---------- menus ---------- */
const back = btn('menu', 'Back', 'plain');
const SCREENS = {
  menu() {
    const day = today(), d = save.daily[day], hub = !!(window.Hub && Hub.openMatch), dr = save.drun && save.drun.day === day;
    return { html: `<div class="logo">Buzzed In</div><p class="sub">The family quiz show, live from the basement.</p>
      ${save.run ? btn('continue', 'Continue <small>' + esc(PACKS[save.run.G.pack].n) + ' · ' + num(save.run.G.sc[save.run.G.pl[0]]) + '</small>', 'primary') : ''}
      ${btn('night', 'Game night <small>2 to 6 players, live</small>', save.run ? '' : 'primary', hub ? '' : 'disabled')}
      ${btn('solo', 'Play solo <small>chase a high score</small>')}
      ${btn('daily', 'Daily board <small>' + (d && d.done ? 'done: ' + num(d.s) : dr ? 'carry on' : '6 clues, one try') + '</small>')}
      ${btn('fam', 'Family packs <small>write your own</small>')}
      <div class="rowb">${btn('how', 'How to play', 'plain')}${btn('credits', 'Credits', 'plain')}</div>
      <div class="rowb">${btn('sound', 'Sound: ' + (save.set.sound ? 'on' : 'off'), 'plain')}${window.Hub && Hub.openFeedback ? btn('fb', 'Send feedback', 'plain') : ''}</div>
      ${btn('hub', 'Back to hub', 'plain onl')}${hub ? '' : '<p class="sub small dim">Open Buzzed In from Hearthside for game nights and score boards.</p>'}` };
  },
  solo() {
    const p = S.pack || 'classic', len = S.len || 1;
    return { title: 'Play solo', html: `<div class="panel"><h2>Pick a pack</h2>${Object.keys(PACKS).map(k => btn('setpack', esc(PACKS[k].n) + ' <small>' + esc(PACKS[k].d) + (save.best[k] ? '<br>Best ' + num(save.best[k]) : '') + '</small>', k === p ? 'on' : '', `data-p="${k}"`)).join('')}</div>
      ${p === 'pub' ? `<div class="panel"><h2>Answers</h2><div class="rowb">${btn('pubtyped', 'Four choices', save.set.pubTyped ? '' : 'on', 'data-v="0"')}${btn('pubtyped', 'Type them', save.set.pubTyped ? 'on' : '', 'data-v="1"')}</div></div>` : ''}
      <div class="panel"><h2>How long?</h2><div class="rowb">${btn('setlen', 'Quick', len === 1 ? 'on' : '', 'data-l="1"')}${btn('setlen', 'Full', len === 2 ? 'on' : '', 'data-l="2"')}</div><span class="small dim">${len === 1 ? 'One board, then the final clue.' : 'Two boards, then the final clue.'}</span></div>
      ${btn('gosolo', 'Start', 'primary')}${back}` };
  },
  night() {
    watch(); const p = S.pack || 'classic', len = S.len || 1, fams = save.fam.filter(f => famClean(f).cats.length);
    if (S.quota === undefined && window.Hub && Hub.quizQuota) { S.quota = null; Hub.quizQuota().then(q => { if (S.screen === 'night') { S.quota = q || null; render(); } }).catch(() => {}); }
    const Q = S.quota || {}, aiOn = !!(Q.on && window.Hub && Hub.quizStart);
    return { title: 'Game night', html: `<div class="panel"><h2>Join a game</h2>${matches.length ? matches.map(m => btn('join', esc(m.host) + '\'s game <small>' + esc(m.title) + ' · ' + m.players + ' in</small>', m.full ? '' : 'primary', `data-code="${esc(m.code)}" ${m.full ? 'disabled' : ''}`)).join('') : '<span class="dim">Nobody has a game open right now.</span>'}</div>
      <div class="panel"><h2>Or start one</h2>${Object.keys(PACKS).map(k => btn('setpack', esc(PACKS[k].n) + ' <small>' + esc(PACKS[k].d) + '</small>', k === p ? 'on' : '', `data-p="${k}"`)).join('')}${fams.map(f => btn('setpack', esc(f.n) + ' <small>Your family pack. You host and sit out.</small>', p === 'fam:' + f.id ? 'on' : '', `data-p="fam:${esc(f.id)}"`)).join('')}${aiOn ? btn('setpack', 'AI board <small>' + (Q.pot_empty ? 'This month\'s budget is used up' : Q.left > 0 ? 'Pick the topics. ' + Q.left + ' left today' : 'No more today') + '</small>', p === 'ai' ? 'on' : '', 'data-p="ai"' + (Q.pot_empty || Q.left < 1 ? ' disabled' : '')) : ''}</div>
      ${p === 'ai' ? `<div class="panel"><h2>Topics</h2><span class="small dim">Type up to six, like "90s cartoons" or "Italian food". Leave some blank and the AI picks.</span>${[0, 1, 2, 3, 4, 5].map(i => `<label class="field"><input id="ai-t${i}" maxlength="40" placeholder="Topic ${i + 1} (optional)" autocomplete="off"></label>`).join('')}</div>
      <div class="panel"><h2>Level</h2><div class="rowb">${[['kids', 'Kids'], ['family', 'Family'], ['buffs', 'Trivia buffs']].map(([k, n]) => btn('ailevel', n, (S.level || 'family') === k ? 'on' : '', `data-v="${k}"`)).join('')}</div></div>
      <div class="panel"><h2>Answers</h2><div class="rowb">${btn('aityped', 'Type them', S.aiTyped !== false ? 'on' : '', 'data-v="1"')}${btn('aityped', 'Four choices', S.aiTyped === false ? 'on' : '', 'data-v="0"')}</div><span class="small dim">AI clues can be wrong now and then. Each board is double-checked, and the Challenge vote covers the rest. You can start alone or wait for others.</span>${Q.owner && Q.spent != null ? `<span class="small dim">Only you see this: $${Number(Q.spent).toFixed(2)} of $${Number(Q.month_cap)} spent this month${Q.average != null ? ', about $' + Number(Q.average).toFixed(2) + ' a board' : ''}.</span>` : ''}</div>` : ''}
      ${p === 'pub' ? `<div class="panel"><h2>Answers</h2><div class="rowb">${btn('pubtyped', 'Four choices', save.set.pubTyped ? '' : 'on', 'data-v="0"')}${btn('pubtyped', 'Type them', save.set.pubTyped ? 'on' : '', 'data-v="1"')}</div></div>` : ''}
      <div class="panel"><h2>How long?</h2><div class="rowb">${btn('setlen', 'Quick', len === 1 ? 'on' : '', 'data-l="1"')}${btn('setlen', 'Full', len === 2 ? 'on' : '', 'data-l="2"')}</div><span class="small dim">${len === 1 ? 'One board and a final clue. About 20 minutes.' : 'Two boards and a final clue. About 40 minutes.'}</span></div>
      ${btn('gonight', 'Open the game', 'primary')}${back}` };
  },
  daily() {
    const day = today(), d = save.daily[day], dr = save.drun && save.drun.day === day;
    if (d && d.done) {
      if (S.board === undefined && window.Hub && Hub.board && Hub.me && Hub.me()) { S.board = null; Hub.board(GAME, 'd' + day, false, 20).then(rows => { S.board = rows || []; if (S.screen === 'daily') render(); }).catch(() => { S.board = []; }); }
      return { title: 'Daily board', html: `<div class="panel" style="align-items:center"><h2>Today: ${num(d.s)} points</h2><div class="dots">${(d.res || []).map(r => `<i class="${r ? 'y' : 'n'}"></i>`).join('')}</div><span class="dim">A new board arrives at midnight.</span></div>
        <div class="panel"><h2>Today's scores</h2>${S.board && S.board.length ? S.board.map((r, i) => `<div class="try"><span>${i + 1}. ${esc((r.profiles && r.profiles.display) || r.hero || 'Player')}</span><b>${num(r.value)}</b></div>`).join('') : `<span class="dim">${S.board ? 'Nobody else has played yet.' : window.Hub ? 'Loading…' : 'Open from Hearthside to compare scores.'}</span>`}</div>${back}` };
    }
    return { title: 'Daily board', html: `<div class="paper"><h2>Six clues, one try</h2><p>Everyone in the family gets the same six clues today, from easy (200) to hard (1,200).</p><p>You type each answer and have about 30 seconds a clue. No points are lost for a miss. You can't replay it, so make it count.</p></div>${btn('godaily', dr ? 'Carry on' : 'Start today\'s board', 'primary')}${back}` };
  },
  fam() {
    return { title: 'Family packs', html: `<div class="paper"><h2>Write your own</h2><p>Inside jokes, family history, whatever you like. Only you can see your pack's answers.</p><p>On game night you host your pack and sit out, since you know the answers.</p></div>
      ${save.fam.map(f => { const F = famClean(f), n = F.cats.reduce((a, c) => a + c.c.filter(Boolean).length, 0); return btn('famedit', esc(f.n || 'Untitled pack') + ' <small>' + n + ' clue' + (n === 1 ? '' : 's') + ' ready</small>', '', `data-id="${esc(f.id)}"`); }).join('')}
      ${btn('famnew', 'New pack', 'primary')}${back}` };
  },
  famedit() {
    const p = save.fam.find(f => f.id === S.famId); if (!p) { S = { screen: 'fam' }; return SCREENS.fam(); }
    const ci = Math.min(S.cat || 0, p.cats.length - 1), cat = p.cats[ci], fld = (label, path, val, area, ph) => `<label class="field"><span>${label}</span>${area ? `<textarea id="f-${path}" data-path="${path}" maxlength="160" placeholder="${ph || ''}">${esc(val)}</textarea>` : `<input id="f-${path}" data-path="${path}" maxlength="60" value="${esc(val)}" placeholder="${ph || ''}">`}</label>`;
    const clueEd = (base, c, label) => `<div class="clueEd"><b>${label}</b>${fld('Clue', base + '.q', c.q, true, 'This is what players read')}${fld('Answer', base + '.a', c.a, false, 'Short and typeable')}${p.typed ? fld('Also accept (commas between)', base + '.alt', c.alt || '', false, 'Other right answers') : [0, 1, 2].map(i => fld('Wrong choice ' + (i + 1), base + '.w.' + i, (c.w || [])[i] || '')).join('')}</div>`;
    return { title: 'Edit pack', html: `${fld('Pack name', 'n', p.n, false, 'Summer at the lake')}
      <div class="panel"><h2>Answers</h2><div class="rowb">${btn('famtyped', 'Typed', p.typed ? 'on' : '', 'data-v="1"')}${btn('famtyped', 'Four choices', p.typed ? '' : 'on', 'data-v="0"')}</div></div>
      <div class="panel"><h2>Categories</h2><div class="chips" style="flex-wrap:wrap">${p.cats.map((c, i) => `<button data-act="famcat" data-i="${i}" style="${i === ci ? 'outline:3px solid #ffd766' : ''}">${i + 1}</button>`).join('')}${p.cats.length < 12 ? '<button data-act="famadd">+</button>' : ''}<button data-act="famcat" data-i="-1" style="${S.cat === -1 ? 'outline:3px solid #ffd766' : ''}">Final</button></div><span class="small dim">Six categories make one board. Twelve make a full game. Blank clues are left off the board.</span></div>
      ${S.cat === -1 ? clueEd('fin', p.fin, 'The final clue (optional)').replace('<b>', fld('Final category', 'fin.n', p.fin.n || '', false, 'Family history') + '<b>') : fld('Category ' + (ci + 1) + ' name', 'cats.' + ci + '.n', cat.n, false, 'Grandma\'s kitchen') + cat.c.map((c, k) => clueEd('cats.' + ci + '.c.' + k, c, 'Clue for ' + BZ.VALS[k] + (k === 0 ? ' (easiest)' : k === 4 ? ' (hardest)' : ''))).join('')}
      <p class="sub small">Saved as you type.</p>${btn('fam', 'Done', 'primary')}${btn('famdel', S.sure ? 'Tap again to delete this pack' : 'Delete this pack', 'plain')}` };
  },
  how() {
    return { title: 'How to play', html: `<div class="paper"><h2>The board</h2><p>Six categories, five clues each. Bigger numbers are harder and worth more. Pick one and the clue shows on the TV.</p>
      <h2>Buzzing in</h2><p>On game night, wait for the red buzzer to light up, then hit it. The quickest reaction answers. Each phone times its own buzzer, so a slow connection does not hurt you. Hit it too early and you are held back for half a second.</p>
      <p>Get it right and you win the points and pick next. Miss and you lose the points (never in Kids packs) and the others get a chance.</p>
      <h2>Close calls</h2><p>Small typos are fine. If the game turns down a typed answer you think was right, tap Challenge and the other players vote.</p>
      <h2>Bets</h2><p>A few clues hide a bet: only the person who found it answers, for as much as they dare. The game ends with one final clue where everyone bets in secret.</p>
      <h2>On your own</h2><p>Play solo for a high score, or try the daily board: six clues, the same for everyone, once a day.</p></div>${back}` };
  },
  credits() {
    return { title: 'Credits', html: `<div class="paper"><h2>Buzzed In</h2><p>An original family quiz show made for Hearthside. Inspired by a lifetime of watching quiz shows together.</p>
      <h2>Questions</h2><p>The Classic, Kids and Daily clues were written for this game.</p>
      <p>The Pub trivia pack uses questions from these free collections, edited and filtered for this game. They are shared under the licenses shown, and our edited versions of them are shared under the same licenses:</p>
      <ul><li>Open Trivia Database, opentdb.com, by its contributors. Creative Commons Attribution-ShareAlike 4.0.</li><li>OpenTriviaQA, github.com/uberspot/OpenTriviaQA, by its contributors. Creative Commons Attribution-ShareAlike 4.0.</li></ul>
      <p>License text: creativecommons.org/licenses/by-sa/4.0</p><p>AI boards are written on the spot by Claude, an AI made by Anthropic. They are double-checked by a second pass but can still contain mistakes.</p><h2>Spot a mistake?</h2><p>Use Send feedback and tell us the clue. We will fix it.</p></div>${back}` };
  }
};

/* ---------- taps ---------- */
function buzzPress() {
  if (!G || !G.cur || !amPlayer() || paused) return; const c = G.cur, now = performance.now();
  if (c.out.indexOf(me.id) >= 0) return;
  if (G.ph === 'clue') { bz.early = c.seq + 1; note('Too soon! Wait for the light.'); return; }
  if (G.ph !== 'buzz' || bz.seq !== c.seq || bz.sent) return;
  if (bz.early === c.seq && now < bz.openAt + 500) return;
  bz.sent = true; SFX.buzz();
  if (G.typed) { $('app').classList.add('typing'); $('ans').value = ''; try { $('ans').focus({ preventScroll: true }); } catch (e) {} }   // open the keyboard now, while iOS still counts this as a tap
  act('buzz', { seq: c.seq, ms: Math.round(now - bz.openAt) }); render();
}
document.addEventListener('pointerdown', e => { const b = e.target.closest('[data-buzz]'); if (b) { e.preventDefault(); buzzPress(); } });
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b || b.disabled) return; const a = b.dataset.act, d = b.dataset;
  if (a === 'menu') { if (room && G && G.ph !== 'lobby' && G.ph !== 'over' && !S.sureLeave) { S.sureLeave = 1; S.k = (S.k || 0) + 1; note('The game will carry on without you. Tap again to leave.'); return; } toMenu(); }
  else if (a === 'solo') { G = null; X = null; S = { screen: 'solo', pack: S.pack && PACKS[S.pack] ? S.pack : 'classic', len: S.len || 1 }; render(); }
  else if (a === 'night') { S = { screen: 'night', pack: 'classic', len: 1 }; render(); }
  else if (a === 'daily') { G = null; X = null; S = { screen: 'daily' }; render(); }
  else if (a === 'fam' || a === 'how' || a === 'credits') { S = { screen: a }; render(); }
  else if (a === 'continue') resumeSolo();
  else if (a === 'setpack') { S.pack = d.p; render(); }
  else if (a === 'setlen') { S.len = +d.l; render(); }
  else if (a === 'pubtyped') { save.set.pubTyped = d.v === '1'; save.setAt = Date.now(); writeSave(); render(); }
  else if (a === 'gosolo') { if (save.run && !S.sure) { S.sure = 1; note('This replaces your saved solo game. Tap Start again to go ahead.'); return; } save.run = null; startSolo(S.pack, S.len, S.pack === 'pub' ? save.set.pubTyped : PACKS[S.pack].typed); }
  else if (a === 'godaily') startDaily();
  else if (a === 'ailevel') { S.level = d.v; render(); }
  else if (a === 'aityped') { S.aiTyped = d.v === '1'; render(); }
  else if (a === 'gonight' && S.pack === 'ai') {
    if (S.asking) return; const topics = [0, 1, 2, 3, 4, 5].map(i => ($('ai-t' + i) || {}).value || '').map(t => t.trim()).filter(Boolean), level = S.level || 'family', len = S.len || 1, typed = S.aiTyped !== false;
    S.asking = 1; note('Asking the AI for your board…');
    Hub.quizStart({ topics, level, rounds: len }).then(id => openNight({ pack: 'ai', aiId: id, level, len, typed })).catch(e => { S.asking = 0; note(e && e.user ? e.message : 'The quiz writer is not answering. Try again in a minute.'); });
  }
  else if (a === 'gonight') { const fam = String(S.pack).indexOf('fam:') === 0; openNight(fam ? { pack: 'family', famId: S.pack.slice(4), len: S.len, typed: true } : { pack: S.pack, len: S.len, typed: S.pack === 'pub' ? save.set.pubTyped : PACKS[S.pack].typed }); }
  else if (a === 'join') enter(Hub.joinMatch(GAME, d.code, { info: {} }));
  else if (a === 'here') { if (room) room.takeOver(); }
  else if (a === 'start') startNight();
  else if (a === 'again') againNight();
  else if (a === 'pick') { SFX.pick(); if (G.typed && !room) { const R = G.rounds[G.rd]; if (R.bets.indexOf(+d.c * 5 + +d.r) < 0) { $('app').classList.add('typing'); $('ans').value = ''; try { $('ans').focus({ preventScroll: true }); } catch (e2) {} } } act('pick', { c: +d.c, r: +d.r }); }
  else if (a === 'chip') { const i = $('betIn'); if (i) i.value = d.n; }
  else if (a === 'bet' || a === 'fbet') { const i = $('betIn'), n = i && i.value !== '' ? +i.value : (a === 'bet' ? G.cur.val : 0); if (i) i.dataset.keep = '0'; if (a === 'bet' && G.typed) { $('app').classList.add('typing'); $('ans').value = ''; try { $('ans').focus({ preventScroll: true }); } catch (e2) {} } act(a, { n }); if (room && !amJudge()) note('Bet sent'); }
  else if (a === 'choice') act('ans', { seq: G.cur.seq, i: +d.i });
  else if (a === 'fans') act('fans', { i: +d.i });
  else if (a === 'pass') act('pass');
  else if (a === 'next') { if (G.typed && G.mode === 'daily' && G.k < 5) { $('app').classList.add('typing'); $('ans').value = ''; try { $('ans').focus({ preventScroll: true }); } catch (e2) {} } act('next'); }
  else if (a === 'challenge') act('challenge');
  else if (a === 'vote') act('vote', { y: d.y === '1' });
  else if (a === 'sound') { save.set.sound = !save.set.sound; save.setAt = Date.now(); writeSave(); SFX.pick(); render(); }
  else if (a === 'fb') Hub.openFeedback(GAME);
  else if (a === 'hub') { writeSave(); if (window.ONLINE) ONLINE.exit(); }
  else if (a === 'famnew') { const blank = () => ({ q: '', a: '', alt: '', w: ['', '', ''] }), p = { id: newId(), n: '', typed: true, at: Date.now(), cats: [{ n: '', c: [0, 1, 2, 3, 4].map(blank) }], fin: Object.assign({ n: '' }, blank()) }; save.fam.push(p); writeSave(); S = { screen: 'famedit', famId: p.id, cat: 0 }; render(); }
  else if (a === 'famedit') { S = { screen: 'famedit', famId: d.id, cat: 0 }; render(); }
  else if (a === 'famcat') { S.cat = +d.i; S.sure = 0; render(); $('view').querySelector('.scroll').scrollTop = 0; }
  else if (a === 'famadd') { const p = save.fam.find(f => f.id === S.famId); p.cats.push({ n: '', c: [0, 1, 2, 3, 4].map(() => ({ q: '', a: '', alt: '', w: ['', '', ''] })) }); p.at = Date.now(); S.cat = p.cats.length - 1; writeSave(); render(); }
  else if (a === 'famtyped') { const p = save.fam.find(f => f.id === S.famId); p.typed = d.v === '1'; p.at = Date.now(); writeSave(); render(); }
  else if (a === 'famdel') { if (!S.sure) { S.sure = 1; render(); return; } save.fam = save.fam.filter(f => f.id !== S.famId); save.famDel.push(S.famId); writeSave(); S = { screen: 'fam' }; render(); }
});
document.addEventListener('input', e => {          // the family pack writer saves as you type
  const path = e.target.dataset && e.target.dataset.path; if (!path || S.screen !== 'famedit') return;
  const p = save.fam.find(f => f.id === S.famId); if (!p) return; const keys = path.split('.'); let o = p;
  for (let i = 0; i < keys.length - 1; i++) { if (o[keys[i]] == null) o[keys[i]] = /^\d+$/.test(keys[i + 1]) ? [] : {}; o = o[keys[i]]; }
  o[keys[keys.length - 1]] = e.target.value; p.at = Date.now(); clearTimeout(writeSave.t); writeSave.t = setTimeout(writeSave, 800);
});
$('ansForm').addEventListener('submit', e => {
  e.preventDefault(); const text = $('ans').value.trim(); if (!G || !text) return;
  if (G.ph === 'ans' && G.cur.who === me.id) act('ans', { seq: G.cur.seq, text });
  else if (G.ph === 'fclue') { act('fans', { text }); if (room && !amJudge()) { G.fin.in.push(me.id); lastKey = ''; render(); } }
  else return;
  $('ans').value = '';
});
$('bPause').onclick = () => pause(!paused); $('bResume').onclick = () => pause(false);
$('bMenu').onclick = () => { if (room && G && G.ph !== 'lobby' && G.ph !== 'over' && !S.sureLeave) { S.sureLeave = 1; $('savedNote').textContent = 'The game will carry on without you. Tap Main menu again to leave.'; return; } toMenu(); };
$('bSound').onclick = () => { save.set.sound = !save.set.sound; save.setAt = Date.now(); writeSave(); $('bSound').textContent = 'Sound: ' + (save.set.sound ? 'on' : 'off'); };
$('bFb').hidden = !(window.Hub && Hub.openFeedback); $('bFb').onclick = () => Hub.openFeedback(GAME);
$('bHub').onclick = () => { writeSave(); if (room) leaveNight(); if (window.ONLINE) ONLINE.exit(); };
addEventListener('keydown', e => {
  const typingNow = /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '');
  if (e.code === 'Escape' || (e.code === 'KeyP' && !typingNow)) { if (S.screen === 'game' && G) pause(!paused); }
  else if ((e.code === 'Space' || e.code === 'Enter') && !typingNow && G && (G.ph === 'buzz' || G.ph === 'clue')) { e.preventDefault(); buzzPress(); }
});
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (G && !room && S.screen === 'game' && G.ph !== 'over') pause(true); writeSave(); } });
addEventListener('pagehide', writeSave);
function resize() { document.body.classList.toggle('port', innerHeight > innerWidth); }
addEventListener('resize', resize); resize();

/* things that happen when the game moves on: the buzzer lights, sounds, the end of a game */
const render0 = render;
render = function () {
  if (G && G.n !== lastN) {
    const c = G.cur; lastN = G.n;
    if (G.t && !(X && amJudge())) tEnd = performance.now() + G.t.ms;
    if (G.ph === 'buzz' && c && bz.seq !== c.seq) { bz = { seq: c.seq, openAt: performance.now(), early: bz.early, sent: false }; if (amPlayer() && c.out.indexOf(me.id) < 0) SFX.open(); }
    if (G.ph === 'reveal' && c && render.seq !== c.seq + ':' + c.tries.length) { render.seq = c.seq + ':' + c.tries.length; const last = c.tries[c.tries.length - 1]; if (last && last.ok) SFX.right(); else if (last && !last.pass) SFX.wrong(); else SFX.time(); }
    if (G.ph === 'bet' && render.bet !== c.seq) { render.bet = c.seq; SFX.bet(); }
    if (G.ph === 'fbet' && render.fin !== G.gid) { render.fin = G.gid; SFX.bet(); }
    if (G.ph === 'over') finished(G);
    if (room && G.rounds && render.seen !== G.gid) { render.seen = G.gid; markSeen(G); writeSave(); }
    S.sureLeave = 0;
  }
  try { render0(); } catch (e) { console.error(e); }
};

/* ---------- boot ---------- */
if (window.ONLINE) { ONLINE.busy = () => !!G && S.screen === 'game' && (G.ph === 'buzz' || G.ph === 'ans' || G.ph === 'clue' || G.ph === 'fclue'); ONLINE.pause = () => { if (G && !room) pause(true); }; }
(async () => {
  if (window.ONLINE) { const s = await ONLINE.boot(); if (s) save = Object.assign(save, s); const p = window.Hub && Hub.me && Hub.me(); if (p) me = { id: p.id, name: p.display || 'Player' }; }
  else { try { save = Object.assign(save, JSON.parse(localStorage.getItem(LOCAL_KEY)) || {}); } catch (e) {} }
  save.set = Object.assign({ sound: true, pubTyped: false }, save.set); save.seen = save.seen || {}; save.best = save.best || {}; save.daily = save.daily || {}; save.fam = save.fam || []; save.famDel = save.famDel || []; save.posted = save.posted || [];
  if (save.run && save.run.G && save.run.G.pl && save.run.G.pl[0] !== me.id) save.run = null;     // someone else's game on a shared device
  if (save.drun && (save.drun.day !== today() || save.drun.G.pl[0] !== me.id)) save.drun = null;
  render(); status('menu');
  const code = window.Hub && Hub.linkedMatch ? Hub.linkedMatch(GAME) : null;
  if (code) enter(Hub.joinMatch(GAME, code, { info: {} }));
})();
