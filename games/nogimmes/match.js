'use strict';
/* ============ No Gimmes: head to head ============
   Computer golfers, any-time matches, chips and the bankroll. Uses game.js's globals (save, S, menu, ...) when called.

   HOW AN ANY-TIME MATCH IS STORED. Players cannot read each other's saves, but every member can read leaderboard rows.
   So each player keeps ONE row per match on the hidden board 'm' (not listed in entry.js, so the hub never shows it):
   their own scores and putts. Nobody writes anyone else's row. Every device works the match out from all the rows.
   The host's row is the match itself (course, players, stakes) and also carries the computer golfers' results.
   Rows live in numbered slots that are reused once a match is long finished, so they never pile up.
   Everything in another player's row is untrusted: clean() checks types and ranges before use.

   SCORING. fmt 'stroke' (default): lowest total strokes wins. fmt 'match': match play, each hole is won by the lowest
   score alone (a tie is halved, nobody gets it) and most holes won takes the match. All holes are always played.
   SUDDEN DEATH. If the leaders are tied after the last hole, only they play on, one extra hole at a time (the first
   course's holes again, from hole 1): lowest alone wins, anyone beaten on an extra hole drops out. After nine extra holes
   still tied, it is shared. Extra-hole scores sit in the same `sc` list after the regular holes. No antes on extra holes.
   CALLING IT OFF. Any player can ask to call an unfinished match off (`del` in their row). Once every person who has
   joined has asked, the match is void: no chips, no win or loss, and it drops off everyone's list.
   RULES (owner, 2026-12-30: "two versions - live and then full round. No more turn by turn"). A match is a FULL ROUND
   (`full: 1` in the host's row): the front nine, back nine or all 18 (`span` f/b/a), or a cup's courses. Each player plays
   their whole round whenever they like; nobody waits on anybody. Other players' scores stay hidden until you have played
   that hole yourself (their ghost balls do show). Chips are on the match only (`ante` is always 0), and a tie is a tie:
   no sudden death, the tied players get their chips back. A player silent for 7 days takes 8s.
   Rows without `full` are old hole-by-hole matches: finished ones still count, unfinished ones are treated as called off.
   Chips are between PEOPLE only. Computer golfers put nothing in and win nothing; with fewer than two people there are no chips.
   Chips: every person antes `ante` per hole; the lowest score alone takes the pot, a tie carries it over.
   `bet` is a side bet on the whole match: lowest total takes it (ties split). Leftover pot goes with it.
   Bankroll = 500 + every settled match + loans + chips earned. It is worked out from a ledger, so two devices can never disagree. */
const BOTS = { nan: { name: 'Old Nan', skill: .92 }, agatha: { name: 'Dame Agatha', skill: .8 }, colonel: { name: 'The Colonel', skill: .65 }, biff: { name: 'Biff Mulligan', skill: .5 }, pip: { name: 'Little Pip', skill: .38 }, gary: { name: 'Gary from Accounts', skill: .22 } };
/* Tour rivals: one per world, challenged from the course screen once you have 10 stars there. Beating one unlocks drip. */
Object.assign(BOTS, { chad: { name: 'Chadwick Sterling III', skill: .58, rival: 'club', line: 'He has never carried his own bag. Beat him over nine.' }, rex: { name: 'Rex Bogey', skill: .66, rival: 'dino', line: 'Tiny arms, huge ego. Beat him over nine.' }, lars: { name: 'Lumberjack Lars', skill: .72, rival: 'pines', line: 'Putts with an axe handle. Beat him over nine.' }, edna: { name: 'Edna Divot', skill: .8, rival: 'park', line: 'Eighty years of course records. Beat her over nine.' } });
Object.assign(BOTS, { whiskers: { name: 'Mr. Whiskers', skill: .7, rival: 'house', line: 'The cat. It knocks things off tables for fun. Beat it over nine.' }, slice: { name: 'Captain Slice', skill: .74, rival: 'pirate', line: 'Has never hit it straight in his life, and still wins. Beat him over nine.' }, zorp: { name: 'Zorp', skill: .82, rival: 'space', line: 'Came four light years for this. Beat it over nine.' },
  angus: { name: 'Angus McPutt', skill: .76, rival: 'links', line: 'Born on this course. Possibly in a bunker. Beat him over nine.' }, sandy: { name: 'Sandy Gulch', skill: .8, rival: 'canyon', line: 'Reads greens like a map of water. Beat her over nine.' }, kai: { name: 'Kai Breakwater', skill: .86, rival: 'island', line: 'Putts barefoot and never misses. Beat him over nine.' } });
Object.assign(BOTS, { tilt: { name: 'Tilt McGee', skill: .78, rival: 'arcade', line: 'Has the high score on every machine and will tell you so. Beat him over nine.' }, fudge: { name: 'Baron von Fudge', skill: .8, rival: 'candy', line: 'Owns the factory. Eats the profits. Beat him over nine.' }, yeti: { name: 'Big Gus the Yeti', skill: .84, rival: 'yeti', line: 'Eight feet tall, soft hands round the cup. Beat him over nine.' },
  hana: { name: 'Hana Stillwater', skill: .84, rival: 'blossom', line: 'Has not three-putted since the last century. Beat her over nine.' }, bjorn: { name: 'Bjorn Coldsnap', skill: .88, rival: 'aurora', line: 'Putts in the dark, in mittens, and still beats you. Beat him over nine.' } });
Object.assign(BOTS, { bam: { name: 'The Great Bamboozle', skill: .8, rival: 'carnival', line: 'Ringmaster. Every game on his midway is rigged, and so is this one. Beat him over nine.' }, graves: { name: 'Lady Graves', skill: .84, rival: 'manor', line: 'Dead two hundred years and still will not concede a putt. Beat her over nine.' }, zeke: { name: 'Dynamite Zeke', skill: .8, rival: 'mine', line: 'Nine fingers, no patience, plenty of fuse. Beat him over nine.' },
  putt3k: { name: 'PUTT-3000', skill: .9, rival: 'robots', line: 'Calculates every break to nine decimal places. Gloats in binary. Beat it over nine.' }, eddie: { name: 'Fast Eddie Ledge', skill: .84, rival: 'rooftops', line: 'Learned to putt on a fire escape. Beat him over nine.' } });
const RIVAL = { carnival: 'bam', manor: 'graves', mine: 'zeke', robots: 'putt3k', rooftops: 'eddie', arcade: 'tilt', candy: 'fudge', yeti: 'yeti', blossom: 'hana', aurora: 'bjorn', club: 'chad', dino: 'rex', pines: 'lars', park: 'edna', house: 'whiskers', pirate: 'slice', space: 'zorp', links: 'angus', canyon: 'sandy', island: 'kai' };
/* A Family Cup is an any-time match over two to four courses, with a named trophy for the winner.
   mholes(m) = the holes a match is played over, in order: nine for a normal match, 18 to 36 for a cup. */
const CUP_NAMES = ['The Family Cup', 'The Grudge Cup', 'The Backyard Open', 'The Big One', 'The Holiday Classic', 'The Loser Buys Cup'];
/* Tournaments (owner asked 2026-12-31): a themed event over several rounds for invited players, no chips, with a trophy
   that travels to whoever won it last. In the host's row: `tn` (a key of TOURNEYS) and `days` (how long it stays open).
   Everything else is a full-round match: play straight through, scores hidden until you have played the hole. */
const TOURNEYS = {
  gopher: { name: 'The Gopher Open', trophy: 'The Golden Gopher', icon: '🐹', blurb: 'Three wacky front nines', rounds: [['club', 'f'], ['dino', 'f'], ['house', 'f']] },
  timber: { name: 'The Timberline Classic', trophy: 'The Pinecone Jug', icon: '🌲', blurb: 'Three proper front nines', rounds: [['pines', 'f'], ['park', 'f'], ['links', 'f']] },
  brawl: { name: 'The Back Nine Brawl', trophy: 'The Rusty Wedge', icon: '🥊', blurb: 'Three back nines, none of them friendly', rounds: [['dino', 'b'], ['park', 'b'], ['pirate', 'b']] },
  marathon: { name: 'The Marathon', trophy: 'The Iron Flask', icon: '🏃', blurb: 'Two full 18s', rounds: [['space', 'a'], ['island', 'a']] },
  grand: { name: 'The Grand Tour', trophy: 'The Big Ugly Cup', icon: '🏆', blurb: 'Four full 18s. Clear your diary', rounds: [['club', 'a'], ['pines', 'a'], ['pirate', 'a'], ['canyon', 'a']] } };
const TN_DAYS = [1, 3, 7], TN_MAX = 8, tnOf = m => m && m.tn && TOURNEYS[m.tn] || null;
function tnRounds(m) { const T = tnOf(m), out = []; let o = 0; for (const q of T ? T.rounds : []) { const n = holesOf(q[0], q[1]).length; out.push({ course: q[0], span: q[1], o, n, label: worldOf(q[0]).short + (q[1] === 'f' ? '' : q[1] === 'b' ? ' back 9' : ' 18') }); o += n; } return out; }
const tnHolder = k => { const r = REC && REC['tz-' + k]; return r && r[0] ? r[0] : null; };
function mholes(m) { if (tnOf(m)) { let H = []; for (const q of tnOf(m).rounds) H = H.concat(holesOf(q[0], q[1])); return H; } if (!(m.cup && Array.isArray(m.cup.courses))) return holesOf(m.course, m.span); let H = []; for (const c of m.cup.courses) H = H.concat(holesOf(c)); return H; }
const mspan = m => m.cup || !hasBack(m.course) ? '' : ' · ' + SPAN[spanOf(m.span)];
const mlabel = m => tnOf(m) ? tnOf(m).name : m.cup ? m.cup.name : worldOf(m.course).name + mspan(m), mshort = m => tnOf(m) ? tnOf(m).name : m.cup ? m.cup.name : worldOf(m.course).short + mspan(m);
const ANTES = [0, 10, 25, 50], BETS = [0, 50, 100, 250], STALE = 7 * 864e5, START_CHIPS = 500, LOAN = 200;

/* ---- a computer golfer plays a whole hole. Returns {score, shots:[dx,dz,sp,t, ...]} ---- */
function botPlay(h, skill, seed) {
  let a = 2166136261; for (let i = 0; i < seed.length; i++) a = Math.imul(a ^ seed.charCodeAt(i), 16777619);
  const rnd = () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) * 1.73;
  let x = h.tee.x, z = h.tee.z, strokes = 0, clock = 240; const shots = [];
  const tryShot = (ang, v) => { const s = Sim.create(h, x, z), sh = { dx: Math.round(Math.sin(ang) * 10000), dz: Math.round(-Math.cos(ang) * 10000), sp: Math.round(Math.max(1, Math.min(15, v)) * 1000), t: clock }; Sim.shoot(s, sh); Sim.settle(s); return { s, sh }; };
  while (strokes < 8) {
    const dx = h.cup.x - x, dz = h.cup.z - z, dist = Math.hypot(dx, dz), base = Math.atan2(dx, -dz), v0 = Math.sqrt(2 * 4.2 * h.drag * dist) + .6;
    let best = { ang: base, v: v0 }, bs = 1e9;
    const consider = (ang, v) => { const r = tryShot(ang, v), res = r.s.result, sc = res === 'holed' ? -1 : res !== 'rest' ? 60 : Math.hypot(h.cup.x - r.s.b.x, h.cup.z - r.s.b.z) + (r.s.b.surf === 'sand' || r.s.b.surf === 'tar' ? 1.5 : 0); if (sc < bs) { bs = sc; best = { ang, v }; } };
    for (let o = -60; o <= 60; o += 5) for (const m of [.75, .9, 1, 1.1, 1.25, 1.5, 1.9]) consider(base + o * Math.PI / 180, v0 * m);
    if (bs > dist - .5) for (let o = 0; o < 360; o += 15) for (const v of [5, 8, 11, 14]) consider(o * Math.PI / 180, v);
    const k = 1 - skill, r = tryShot(best.ang + gauss() * (k * .14 + .006), best.v * (1 + gauss() * (k * .28 + .012)));
    strokes++; shots.push(r.sh.dx, r.sh.dz, r.sh.sp, r.sh.t); clock = r.s.clock + 600;
    if (r.s.result === 'holed') return { score: strokes, shots };
    if (r.s.result !== 'rest') strokes++; else { x = r.s.b.x; z = r.s.b.z; }
  }
  return { score: 8, shots };
}

/* ---- chips ---- */
/* Chips only ever change hands between people (owner's rule, 2026-12-30). Settled matches that were against computer
   golfers alone no longer count. The tours pay one-time rewards instead: 10 chips a star, 5 a trick-shot star, 150 a rival. */
const STAR_CHIPS = 10, TRICK_CHIPS = 5, RIVAL_CHIPS = 150;
function campaignChips() { let c = 0; for (const h of HOLES) c += h.world === 'trick' ? trickStars(h) * TRICK_CHIPS : stars(h) * STAR_CHIPS; for (const w in save.rv) if (save.rv[w]) c += RIVAL_CHIPS; return c; }
const houseOnly = x => Array.isArray(x[3]) && x[3].length > 0 && x[3].every(q => q[3]);
function chips() { let c = START_CHIPS + LOAN * (save.loans || 0) + (save.earned || 0) + campaignChips() - spent(); for (const k in save.led) if (!houseOnly(save.led[k])) c += save.led[k][0] || 0; return c; }
function wins() { let n = 0; for (const k in save.led) n += save.led[k][1] ? 1 : 0; return n; }
/* a loss = a settled match with people in it where at least one of them beat me */
function losses() { let n = 0; for (const k in save.led) { const x = save.led[k]; if (!x[1] && Array.isArray(x[3]) && x[3].some(q => !q[3] && q[2] < 0)) n++; } return n; }
function chipsChanged() { const c = chips(); if (!(save.chipsHi >= c)) save.chipsHi = c; if (window.ONLINE) ONLINE.event('chips', { hi: save.chipsHi, wins: wins(), losses: losses() }); }
/* ---- the Champion's Cardigan, worn with pride ---- */
const cardTag = id => save.card && save.card.id === id ? ' 🧥' : '';
const cardDays = () => save.card && save.card.ts ? Math.max(1, Math.floor((Date.now() / 1000 - save.card.ts) / 86400) + 1) : 0;
function cardLine() { const k = save.card; if (!k || !k.name) return ''; const mine = k.id === meId().id, d = cardDays(), n = k.d || 0; return (mine ? 'You are wearing it' : `Worn by ${esc(k.name)}`) + ` · day ${d}` + (n ? ` · ${n} defense${n === 1 ? '' : 's'}` : '') + (mine ? '' : ' · beat them to take it'); }
function cardParty(title, line, icon, ok) { document.querySelector('#ovCard .knit').textContent = icon || '🧥'; $('bCardOk').textContent = ok || 'Wear it'; $('cardT').textContent = title; $('cardS').textContent = line; $('ovCard').classList.add('on'); Snd.good(2); Snd.clap(16); if (S.hole && View.burst) { const c = S.hole.cup, y = Sim.heightAt(S.hole, c.x, c.z); for (let n = 0; n < 3; n++) setTimeout(() => View.burst(c.x, y, c.z, 'fireworks'), n * 350); } }
const meId = () => window.ONLINE && ONLINE.me && ONLINE.me() || { id: 'me', name: 'You' };

/* ---- the grudge book: my record against each opponent, worked out from the ledger of settled matches ---- */
function grudges() {
  const R = {}, L = Object.keys(save.led).map(k => save.led[k]).filter(x => Array.isArray(x[3])).sort((a, b) => a[2] - b[2]);
  for (const x of L) for (const q of x[3]) { const r = R[q[0]] = R[q[0]] || { id: q[0], name: q[1], bot: !!q[3], w: 0, l: 0, t: 0, chips: 0, best: 0, worst: 0, run: 0 }; r.name = q[1]; const d = q[2];
    if (d > 0) { r.w++; r.run = r.run > 0 ? r.run + 1 : 1; if (d > r.best) r.best = d; } else if (d < 0) { r.l++; r.run = r.run < 0 ? r.run - 1 : -1; if (-d > r.worst) r.worst = -d; } else { r.t++; r.run = 0; } r.chips += x[3].length === 1 ? x[0] : 0; }
  return Object.values(R).sort((a, b) => a.bot - b.bot || (b.w + b.l + b.t) - (a.w + a.l + a.t));
}
function showGrudge() {
  screen = { k: 'grudge' }; const G = grudges();
  let h = '<div class="col">' + (G.length ? G.map(r => `<div class="gr"><b>${esc(r.name)}</b><span>${r.w}–${r.l}${r.t ? '–' + r.t : ''}</span><small>${r.chips ? (r.chips > 0 ? 'up ' : 'down ') + Math.abs(r.chips) + ' chips head to head · ' : ''}${r.best ? 'best win by ' + r.best + ' · ' : ''}${r.worst ? 'worst loss by ' + r.worst + ' · ' : ''}${r.run > 1 ? 'won the last ' + r.run : r.run < -1 ? 'lost the last ' + -r.run : r.run === 1 ? 'won the last one' : r.run === -1 ? 'lost the last one' : 'all square lately'}</small></div>`).join('') : '<p class="dim">No finished matches yet. Go and start a feud.</p>') + '</div>';
  menu(h + '<div class="row"><button data-a="h2h">Back</button></div>', '<b>Grudge book</b> · wins–losses against everyone you have played');
}
/* ---- the Champion's Cardigan: one for the whole group. Beat the wearer in a match and it is yours. The wearer is the
   newest row on the 'cardigan' board; a claim is a new row with the time as its value. ---- */
async function cardiganCheck(beaten, names) {
  if (!window.ONLINE || !ONLINE.cardigan) return; try { const me = meId(), holder = await ONLINE.cardigan();
    if (holder && holder.id === me.id) {                        /* I already wear it and just beat people: a successful defense */
      holder.d = (holder.d || 0) + 1; save.card = holder; writeSave(); await ONLINE.defendCardigan(holder.ts, holder.d, names || 'all comers');
      return cardParty('Cardigan defended', `That is ${holder.d} in a row. They will have to try harder.`); }
    if (!holder || beaten.includes(holder.id)) { await ONLINE.claimCardigan(holder ? holder.name : ''); save.card = { id: me.id, name: me.name, ts: Date.now() / 1000, d: 0 }; View.setLook(myLook()); writeSave();
      cardParty('The Cardigan is yours', holder ? `Taken off ${holder.name}. It is hideous. Wear it loudly.` : 'First to earn it. It is hideous. Wear it loudly.'); }
    else save.card = holder; } catch (e) {}
}
async function cardiganSeen() {
  if (!window.ONLINE || !ONLINE.cardigan) return; try { const h = await ONLINE.cardigan(), me = meId().id, was = save.card && save.card.id, changed = (h && h.id) !== was; save.card = h;
    if (changed) { View.setLook(myLook()); writeSave(); if (was === me && h) sayText(`${h.name} took the Cardigan off you. Go and get it back.`); } } catch (e) {} }

/* ---- the clubhouse board: who is up on whom, and who owns each course ---- */
let REC = null, recAt = 0;
const REC_BOARDS = () => [['wins'], ['losses'], ['cups'], ['bankroll']].concat(Object.keys(TOURNEYS).map(k => ['tz-' + k]), ...WORLDS.map(w => hasBack(w.id) ? [[w.board, 1], [w.board + '-b', 1], [w.board + '-a', 1]] : [[w.board, 1]]));
function ensureRecords() { if (!window.ONLINE || !ONLINE.boards) return Promise.resolve(REC); if (REC && Date.now() - recAt < 30000) return Promise.resolve(REC); recAt = Date.now(); return ONLINE.boards(REC_BOARDS()).then(r => { REC = r; return r; }).catch(() => REC); }
/* The course record and my own best round, for showing before a course starts. Returns two short lines. */
function courseRecord(wid, span) {
  const w = worldOf(wid), sp = spanOf(span), par = holesOf(wid, sp).reduce((a, x) => a + x.par, 0), vs = n => n === 0 ? 'level par' : (n > 0 ? '+' : '') + n, top = REC && (REC[boardOf(w, sp)] || [])[0], mine = save.cb[rkey(wid, sp)], L = hasBack(wid) ? `Record, ${SPAN[sp]}` : 'Course record';
  const rec = top ? `${L}: ${top.v} (${vs(top.v - par)}) by ${top.uid === meId().id ? 'you' : top.name}${cardTag(top.uid)}` : window.ONLINE ? (REC ? `${L}: nobody has posted a full round yet` : `${L}: checking…`) : mine != null ? `${L}: ${mine} (${vs(mine - par)}), yours` : `${L}: not set yet`;
  return [rec, mine != null ? `Your best: ${mine} (${vs(mine - par)})` : 'Your best: no full round yet'];
}
function showRecords() {
  screen = { k: 'records' }; const me = meId(), R = REC || {}, par = w => holesOf(w).reduce((a, x) => a + x.par, 0), vs = n => n === 0 ? 'E' : (n > 0 ? '+' : '') + n;
  let h = save.card && save.card.name ? `<div class="crown"><b>🧥 The Champion's Cardigan</b><small>${cardLine()}</small></div>` : '<div class="crown"><b>🧥 The Champion\'s Cardigan</b><small>Nobody has earned it yet. Win a match against a friend and it is yours.</small></div>';
  /* win-loss tally */
  const P = {}; const put = (rows, key) => { for (const r of rows || []) { (P[r.uid] = P[r.uid] || { name: r.name, w: 0, l: 0, cups: 0, bank: 0 })[key] = r.v; P[r.uid].name = r.name; } };
  put(R.wins, 'w'); put(R.losses, 'l'); put(R.cups, 'cups'); put(R.bankroll, 'bank');
  P[me.id] = Object.assign(P[me.id] || { name: me.name, cups: 0 }, { name: me.name, w: wins(), l: losses(), cups: Math.max((P[me.id] || {}).cups || 0, 0), bank: save.chipsHi || chips() });
  const L = Object.keys(P).map(id => Object.assign({ id }, P[id])).sort((a, b) => b.w - a.w || a.l - b.l || b.bank - a.bank);
  h += '<p class="dim">Match record against people</p><table class="sc rk"><tr><th>Player</th><td>W</td><td>L</td><td>Cups</td><td>Top bankroll</td></tr>' + L.map(p => `<tr${p.id === me.id ? ' class="me"' : ''}><th>${esc(p.name)}${cardTag(p.id)}</th><td class="under">${p.w || 0}</td><td class="over">${p.l || 0}</td><td>${p.cups || 0}</td><td>${(p.bank || 0).toLocaleString()}</td></tr>`).join('') + '</table>';
  /* course records */
  const cell = (w, sp) => { const top = (R[boardOf(w, sp)] || [])[0], mine = save.cb[rkey(w.id, sp)]; return `<td>${top ? `<b>${top.v}</b> ${esc(top.name)}${cardTag(top.uid)}` : '—'}${mine != null ? `<br><small class="${top && mine <= top.v ? 'under' : ''}">you ${mine}</small>` : ''}</td>`; };
  h += '<p class="dim">Course records (a full round, start to finish, fewest strokes)</p><table class="sc rk"><tr><th>Course</th><td>Front 9</td><td>Back 9</td><td>All 18</td></tr>' + WORLDS.map(w => `<tr><th>${WICON[w.id]} ${esc(w.short)}</th>${cell(w, 'f')}${hasBack(w.id) ? cell(w, 'b') + cell(w, 'a') : '<td></td><td></td>'}</tr>`).join('') + '</table>';
  const G = grudges().filter(r => !r.bot);
  if (G.length) h += '<p class="dim">You against each of them</p><table class="sc rk"><tr><th>Opponent</th><td>W</td><td>L</td><td>Chips</td><td>Lately</td></tr>' + G.map(r => `<tr><th>${esc(r.name)}${cardTag(r.id)}</th><td class="under">${r.w}</td><td class="over">${r.l}</td><td>${r.chips > 0 ? '+' : ''}${r.chips}</td><td>${r.run > 0 ? 'won ' + r.run : r.run < 0 ? 'lost ' + -r.run : 'even'}</td></tr>`).join('') + '</table>';
  h += `<p class="dim">${window.ONLINE ? (REC ? 'Everyone\'s numbers update as they play.' : 'Fetching everyone\'s numbers…') : 'Play inside Hearthside to see everyone else here.'}</p><div class="row"><button data-a="grudge">Grudge book</button><button data-a="cups">Trophy cabinet</button><button data-a="main">Back</button></div>`;
  menu(h, '<b>Clubhouse board</b> · who is up, and who owns each course');
  if (window.ONLINE && ONLINE.boards && Date.now() - recAt > 30000) Promise.all([ensureRecords(), cardiganSeen()]).then(() => { if (screen.k === 'records') showRecords(); }).catch(() => {});
}

/* ---- reading matches ---- */
let otherRows = {}, family = null, fetchedAt = 0;                 // otherRows[matchId][playerId] = that player's cleaned row
const isInt = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;
function clean(m, uid) {                                       // returns a safe copy of someone else's row, or null
  try {
    if (!m || typeof m.id !== 'string' || m.id.length > 16 || !m.host || typeof m.host.id !== 'string') return null;
    const o = { id: m.id, host: { id: m.host.id, name: String(m.host.name || '').slice(0, 24) }, ts: +m.ts || 0, created: +m.created || 0, out: !!m.out, del: !!m.del, sc: [], sh: [], bots: {} };
    const arr = (sc, sh, to) => { if (!Array.isArray(sc)) return; for (let i = 0; i < Math.min(72, sc.length); i++) { if (!isInt(sc[i], 1, 8)) break; const s = Array.isArray(sh) && Array.isArray(sh[i]) ? sh[i].slice(0, 32) : []; to.sc.push(sc[i]); to.sh.push(s.length % 4 === 0 && s.every(n => isInt(n, -2e6, 2e7)) ? s : []); } };
    arr(m.sc, m.sh, o);
    if (m.host.id === uid) {
      if (!worldOf(m.course) || !ANTES.includes(m.ante) || !BETS.includes(m.bet) || !Array.isArray(m.players) || m.players.length < 2 || m.players.length > (m.tn ? TN_MAX : 4)) return null;
      if (m.tn) { if (!TOURNEYS[m.tn] || !TN_DAYS.includes(m.days)) return null; o.tn = m.tn; o.days = m.days; }
      if (m.cup) { const cs = m.cup.courses; if (!Array.isArray(cs) || cs.length < 2 || cs.length > 4 || !cs.every(c => worldOf(c))) return null; o.cup = { name: String(m.cup.name || 'The Family Cup').slice(0, 24), courses: cs.slice() }; }
      o.full = !!m.full; o.span = spanOf(m.span); if (o.span !== 'f' && !hasBack(m.course)) return null;
      o.fmt = m.fmt === 'match' ? 'match' : 'stroke'; o.course = m.course; o.ante = m.ante; o.bet = m.bet; o.players = m.players.map(p => ({ id: String(p.id).slice(0, 48), name: String(p.name || '?').slice(0, 24), bot: typeof p.bot === 'number' ? Math.max(0, Math.min(1, p.bot)) : undefined }));
      if (new Set(o.players.map(p => p.id)).size !== o.players.length) return null;
      for (const p of o.players) if (p.bot != null && m.bots && m.bots[p.id]) { o.bots[p.id] = { sc: [], sh: [] }; arr(m.bots[p.id].sc, m.bots[p.id].sh, o.bots[p.id]); }
    }
    return o;
  } catch (e) { return null; }
}
async function fetchMatches() {
  if (!window.ONLINE || !ONLINE.matchRows) return;
  try { const rows = await ONLINE.matchRows(), R = {}; for (const r of rows) { const m = clean(r.meta, r.uid); if (m) (R[m.id] = R[m.id] || {})[r.uid] = m; } otherRows = R; fetchedAt = Date.now(); } catch (e) {}
  if (!family) try { family = await ONLINE.members(); } catch (e) {}
  cardiganSeen();
  for (const id in save.mm) if (save.mm[id].dirty) pushMatch(id);
}
/* One match as this device sees it: players still in, everyone's scores and putts, who has gone quiet. */
function mview(mid) {
  const me = meId().id, rows = Object.assign({}, otherRows[mid]); if (save.mm[mid]) rows[me] = save.mm[mid];
  let base = null; for (const u in rows) if (rows[u].host.id === u && rows[u].players) base = rows[u]; if (!base) return null;
  const now = Date.now(), dead = tnOf(base) ? (base.created || 0) + base.days * 864e5 : 0, late = dead > 0 && now > dead;   /* a tournament closes on time: whoever never joined is left out, whoever has not finished takes an 8 on every hole left */
  const P = base.players.filter(p => !(rows[p.id] && rows[p.id].out) && !(late && p.bot == null && !rows[p.id])), sc = {}, sh = {}, stale = {}, H = mholes(base), N = H.length;
  for (const p of P) { const r = p.bot != null ? base.bots && base.bots[p.id] : rows[p.id]; sc[p.id] = r && r.sc || []; sh[p.id] = r && r.sh || [];
    if (p.bot == null && p.id !== me && sc[p.id].length < N && now - (rows[p.id] ? rows[p.id].ts : base.created) > STALE) stale[p.id] = true; if (late && sc[p.id].length < N) stale[p.id] = true; }
  const joined = P.filter(p => p.bot == null && rows[p.id]), del = joined.filter(p => rows[p.id].del).map(p => p.id), isVoid = joined.length > 0 && del.length === joined.length;
  const v = { id: mid, base, P, sc, sh, stale, H, N, del, void: isVoid, mine: save.mm[mid] || null, me, dead, late, poLate: dead > 0 && now > Math.max(dead, Math.max.apply(null, [0].concat(Object.keys(rows).map(u => +rows[u].ts || 0)))) + 864e5, /* a tournament playoff: a day after the last hole anyone played (or after closing time), a no-show takes an 8 */ invited: !late && !save.mm[mid] && base.players.some(p => p.id === me) };
  /* Hole-by-hole matches are gone (owner, 2026-12-30): one that had not finished under the old rules is called off. */
  if (!base.full && !v.void) v.void = !settle(v).done;
  return v;
}
const holeDone = (v, id, k) => k < 0 || v.sc[id].length > k || !!v.stale[id];
const laggards = (v, k) => v.P.filter(p => p.id !== v.me && !holeDone(v, p.bot != null ? v.base.host.id : p.id, k));
const holeAt = (v, k) => k < v.N ? v.H[k] : v.H[(k - v.N) % 9];   // extra holes go round the first course again
function canPlay(v) { if (!v.mine || v.mine.out || v.void || v.stale[v.me]) return false; const k = v.mine.sc.length; if (k < v.N) return !settle(v).dec; /* a full round: play it whenever you like, start to finish; match play stops once it is decided */ const r = settle(v); return !!r.po && r.po.ids.includes(v.me) && k === r.po.hole; }
function settle(v) {
  const HP = v.P.filter(p => p.bot == null), n = HP.length >= 2 ? HP.length : 0, ante = n && !v.base.full ? v.base.ante : 0, bet = n ? v.base.bet : 0, net = {}, tot = {}, pts = {}, mp = v.base.fmt === 'match'; v.P.forEach(p => { net[p.id] = p.bot == null ? -bet : 0; tot[p.id] = 0; pts[p.id] = 0; });
  let dec = null, upto = Math.min(v.N, Math.min.apply(null, v.P.map(p => v.stale[p.id] ? v.N : v.sc[p.id].length))), pot = 0, win = [], po = null, sd = false;
  for (let k = 0; k < upto; k++) { pot += ante * n; let lo = 99, who = [], hlo = 99, hwho = [];
    for (const p of v.P) { const s = v.sc[p.id][k] || 8; tot[p.id] += s; if (s < lo) { lo = s; who = [p.id]; } else if (s === lo) who.push(p.id); if (p.bot == null) { net[p.id] -= ante; if (s < hlo) { hlo = s; hwho = [p.id]; } else if (s === hlo) hwho.push(p.id); } }
    if (who.length === 1) pts[who[0]]++; if (n && hwho.length === 1) { net[hwho[0]] += pot; pot = 0; }
    /* real match play: it is over as soon as nobody can catch the leader with the holes that are left */
    if (mp && v.P.length > 1 && k < v.N - 1) { const o = v.P.map(p => pts[p.id]).sort((a, b) => b - a), left = v.N - 1 - k; if (o[0] - o[1] > left) { dec = [o[0] - o[1], left]; upto = k + 1; break; } } }
  const reg = upto >= v.N || !!dec, rank = p => mp ? -pts[p.id] : tot[p.id];   // lower rank is better
  let done = false;
  if (reg) { let lo = 1e9; for (const p of v.P) { if (rank(p) < lo) { lo = rank(p); win = [p.id]; } else if (rank(p) === lo) win.push(p.id); }
    let j = v.N; const cap = v.N + 9;                           // sudden death among the tied leaders
    const sdOk = !v.base.full || !!tnOf(v.base);                /* tournaments settle a tie with a sudden-death playoff (owner, 2026-12-31) */
    while (sdOk && win.length > 1 && j < cap && win.every(id => v.sc[id].length > j || v.stale[id] || v.poLate)) { let b = 99, who = []; for (const id of win) { const s = v.sc[id][j] || 8; if (s < b) { b = s; who = [id]; } else if (s === b) who.push(id); } win = who; j++; sd = true; }
    if (win.length === 1 || j >= cap || !sdOk) { done = true;   /* a full round has no sudden death: a tie is a tie, and the tied players split what is on it */
      if (n) { let b = 1e9, pay = []; for (const p of HP) { const r = rank(p); if (r < b) { b = r; pay = [p.id]; } else if (r === b) pay.push(p.id); } const both = pay.filter(id => win.includes(id)); if (both.length) pay = both;
        /* the match bet and any carried pot go to the best of the people */
        const each = Math.floor((pot + bet * n) / pay.length); pay.forEach(id => net[id] += each); } pot = 0; } else { po = { hole: j, ids: win.slice() }; sd = true; } }
  /* gap(id) = how far I beat that player by: strokes, or holes in match play. Positive means I am ahead. */
  const gap = id => { const d = mp ? pts[v.me] - pts[id] : tot[id] - tot[v.me]; return d || !done ? d : win.includes(v.me) && !win.includes(id) ? 1 : win.includes(id) && !win.includes(v.me) ? -1 : 0; };   // level on the card but settled in sudden death still counts as a win
  return { done, reg, po, sd, net, tot, pts, mp, pot, win, upto, gap, nh: n, ante, bet, dec };
}
/* A finished tournament: no chips, no win or loss on the match record, no cardigan. The winner takes the
   travelling trophy (the newest row on the hidden board 'tz-<theme>' is the holder, like the cardigan). A tie goes to a playoff. */
function closeTourney(v, r) {
  const T = tnOf(v.base), others = v.P.filter(p => p.id !== v.me), sole = r.win.length === 1 && r.win[0] === v.me; save.led[v.id] = [0, 0, Date.now(), []];
  if (sole && others.length && !save.tro.some(x => x.id === v.id)) {
    const d = Math.min.apply(null, others.map(p => r.tot[p.id] - r.tot[v.me])), by = d > 0 ? `by ${d} stroke${d === 1 ? '' : 's'}` : 'in a sudden-death playoff', was = tnHolder(v.base.tn), from = was && was.uid !== v.me && others.some(p => p.id === was.uid) ? was.name : '';
    save.tro.unshift({ id: v.id, t: v.base.tn, ts: Date.now(), tot: r.tot[v.me], field: others.map(p => p.name) }); save.tro = save.tro.slice(0, 60);
    try { const C = matchCard(v); if (C) keepCard(C); } catch (e) {}
    if (window.ONLINE) ONLINE.event('trophy', { board: 'tz-' + v.base.tn, text: `won ${T.name} ${by} over ${others.map(p => p.name).join(', ')}${from ? ` and took ${T.trophy} off ${from}.` : `. ${T.trophy} is theirs.`}` });
    if (REC) REC['tz-' + v.base.tn] = [{ uid: v.me, name: meId().name, v: Math.floor(Date.now() / 1000) }];
    try { cardParty(T.trophy, `${T.name} is yours, ${d > 0 ? 'by ' + d : 'in a playoff'}. Hold on to it if you can.`, T.icon, 'Lift it'); } catch (e) {}
  }
  writeSave(); return r;
}
function lowPoint(name, sc, H) {                                // the loser's worst hole, for the feed
  let k = -1; for (let i = 0; i < sc.length; i++) if (sc[i] >= H[i].par + 2 && (k < 0 || sc[i] - H[i].par > sc[k] - H[k].par)) k = i;
  return k < 0 ? '' : ` ${name}'s low point: ${sc[k] >= 8 ? 'picked up' : 'a ' + sc[k]} on ${H[k].name}.`;
}
function closeOut(v) {                                         // a finished match pays into (or out of) my bankroll, once
  const r = settle(v); if (v.void || !r.done || !v.mine || v.mine.out || save.led[v.id]) return r;
  if (tnOf(v.base)) return closeTourney(v, r);
  const net = r.net[v.me], sole = r.win.length === 1 && r.win[0] === v.me, human = v.P.some(p => p.bot == null && p.id !== v.me); save.led[v.id] = [net, sole && human ? 1 : 0, Date.now(), v.P.filter(p => p.id !== v.me).map(p => [p.id, p.name, r.gap(p.id), p.bot != null ? 1 : 0])];
  if (sole && human) { const hp = v.P.filter(p => p.bot == null && p.id !== v.me); cardiganCheck(hp.map(p => p.id), hp.map(p => p.name).join(' and ')); }   // only wins over people count as match wins
  if (sole && v.mine.rival && !save.rv[v.mine.rival]) { save.rv[v.mine.rival] = 1; if (window.ONLINE) ONLINE.event('matchwon', { text: `beat ${BOTS[RIVAL[v.mine.rival]].name}, the rival at ${worldOf(v.mine.rival).name}.` }); }
  chipsChanged(); writeSave();
  if (sole && window.ONLINE && v.P.some(p => p.bot == null && p.id !== v.me)) { const others = v.P.filter(p => p.id !== v.me), d = Math.min.apply(null, others.map(p => r.gap(p.id)));
    ONLINE.event('matchwon', { text: `beat ${others.map(p => p.name).join(' and ')} ${r.sd ? 'in sudden death' : r.dec ? `${r.dec[0]} and ${r.dec[1]}` : `by ${d} ${r.mp ? 'hole' : 'stroke'}${d === 1 ? '' : 's'}`} at ${v.base.cup ? 'in ' + v.base.cup.name : worldOf(v.base.course).name}`.replace('at in ', 'in ') + (net > 0 ? ` and took ${net} chips.` : '.') + (p0 => p0 ? lowPoint(p0.name, v.sc[p0.id], v.H) : '')(others.find(p => p.bot == null)) }); }
  if (sole && v.base.cup && !save.cups.some(c => c.id === v.id)) {   // a cup won: a trophy for the cabinet
    save.cups.unshift({ id: v.id, name: v.base.cup.name, ts: Date.now(), tot: r.tot[v.me], field: v.P.filter(p => p.id !== v.me).map(p => p.name), courses: v.base.cup.courses.slice() }); try { const C = matchCard(v); if (C) keepCard(C); } catch (e) {} /* a cup won hangs its scorecard beside the trophy */ writeSave();
    if (window.ONLINE) ONLINE.event('cup', { n: save.cups.length, human, text: `won ${v.base.cup.name} over ${v.N} holes, beating ${v.P.filter(p => p.id !== v.me).map(p => p.name).join(' and ')}.` }); }
  return r;
}

/* ---- writing my side of a match ---- */
function freeSlot() { const used = new Set(Object.values(save.mm).map(m => m.slot)); for (let i = 0; i < 40; i++) if (!used.has(i)) return i; return 0; }
function pushMatch(mid) {
  const m = save.mm[mid]; if (!m || !window.ONLINE || !ONLINE.postMatch || !m.players.some(p => p.bot == null && p.id !== meId().id)) return;
  const row = Object.assign({}, m); delete row.dirty; m.dirty = 1; ONLINE.postMatch(row).then(() => { delete m.dirty; }).catch(() => {});
}
function createMatch(N) {
  const me = meId(), id = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4), now = Date.now();
  const players = [{ id: me.id, name: me.name }].concat(N.opp.map(o => ({ id: o.id, name: o.name })), N.bots.map(k => ({ id: 'bot:' + k, name: BOTS[k].name, bot: BOTS[k].skill })));
  save.mm[id] = { v: 1, full: 1, id, slot: freeSlot(), created: now, ts: now, host: { id: me.id, name: me.name }, course: N.course, ante: 0, bet: N.opp.length ? N.bet : 0, players, sc: [], sh: [], bots: {} }; if (N.rival) save.mm[id].rival = N.rival; if (!N.cup && spanOf(N.span) !== 'f' && hasBack(N.course)) save.mm[id].span = spanOf(N.span); if (N.fmt === 'match') save.mm[id].fmt = 'match'; if (N.cup) { save.mm[id].cup = { name: N.cupName, courses: N.courses.slice() }; save.mm[id].course = N.courses[0]; } if (N.tn && TOURNEYS[N.tn]) { const x = save.mm[id]; x.tn = N.tn; x.days = TN_DAYS.includes(N.days) ? N.days : 3; x.course = TOURNEYS[N.tn].rounds[0][0]; x.bet = 0; delete x.span; delete x.fmt; delete x.cup; } ensureBots(save.mm[id]); writeSave(); pushMatch(id); nudge(N.opp.map(x => x.id), `${me.name} has challenged you at ${mlabel(save.mm[id])}.`, id); return id;
}
function answerInvite(mid, yes) { const v = mview(mid); if (!v || !v.invited) return; save.mm[mid] = { v: 1, id: mid, slot: freeSlot(), ts: Date.now(), host: v.base.host, players: v.base.players, course: v.base.course, cup: v.base.cup, tn: v.base.tn, days: v.base.days, created: v.base.created, fmt: v.base.fmt, full: 1, span: v.base.span, out: !yes, sc: [], sh: [] }; writeSave(); pushMatch(mid); }
function ensureBots(m) {                                       // the host's device plays the computer golfers, hole by hole
  if (m.host.id !== meId().id) return; m.bots = m.bots || {};
  for (const p of m.players) if (p.bot != null) { const b = m.bots[p.id] = m.bots[p.id] || { sc: [], sh: [] }; const H = mholes(m); while (b.sc.length < Math.min(H.length, m.sc.length + 1)) {   /* one hole ahead of me, so their ghosts are ready when I tee off */ const k = b.sc.length, r = botPlay(Sim.prep(H[k]), p.bot, m.id + p.id + k); b.sc.push(r.score); b.sh.push(r.shots); } }
}
function botsSuddenDeath(m) {                                   // computer golfers in a sudden death play their extra hole straight away
  if (m.host.id !== meId().id) return;
  for (let guard = 0; guard < 12; guard++) { const v = mview(m.id); if (!v) return; const r = settle(v); if (!r.po) return; let any = false;
    for (const p of m.players) if (p.bot != null && r.po.ids.includes(p.id)) { const b = m.bots[p.id] = m.bots[p.id] || { sc: [], sh: [] }; while (b.sc.length <= r.po.hole) { const k = b.sc.length, x = botPlay(Sim.prep(holeAt(v, k)), p.bot, m.id + p.id + k); b.sc.push(x.score); b.sh.push(x.shots); any = true; } }
    if (!any) return; }
}
/* Tell the hub that these players now have something to do in this match. The hub decides how (a notice on its home
   page, a push to their phone). Until the hub offers that, this quietly does nothing. */
function nudge(ids, text, mid) { ids = (ids || []).filter(id => id && id !== meId().id); if (ids.length && window.ONLINE && ONLINE.nudge) ONLINE.nudge(ids, text, mid); }
function nudgeAfterHole(mid) {                                  /* I just finished a hole: who was waiting on me and can now play? */
  const v = mview(mid); if (!v || v.void) return; const me = meId(), r = settle(v), mine = v.mine.sc.length;
  if (r.po) return nudge(r.po.ids.filter(id => v.sc[id].length <= r.po.hole && !/^bot:/.test(id)), `Sudden death at ${mlabel(v.base)}. Your putt.`, mid);
  if (r.done) return nudge(v.P.filter(p => p.bot == null).map(p => p.id), `${me.name} has finished your match at ${mlabel(v.base)}. See how it ended.`, mid);
  if (mine === v.N) nudge(v.P.filter(p => p.bot == null && p.id !== me.id && v.sc[p.id].length < v.N).map(p => p.id), `${me.name} has posted a round at ${mlabel(v.base)}. Your turn to beat it.`, mid);
}
function finishMatchHole(mid, k, score, shots) { const m = save.mm[mid]; if (!m || m.sc.length !== k) return;   // k guards against counting a hole twice
  m.sc.push(score); m.sh.push(shots); m.ts = Date.now(); ensureBots(m); botsSuddenDeath(m); try { nudgeAfterHole(mid); } catch (e) {} }
function prune() { const now = Date.now(); for (const id in save.mm) { const m = save.mm[id], v = mview(id); if ((save.led[id] || m.out || !v || v.void) && now - m.ts > 14 * 864e5) delete save.mm[id]; } }
function ghostsFor(mid, k) { const v = mview(mid), cols = [0x4aa8ff, 0xff7ab8, 0xffc23a]; if (!v) return []; return v.P.filter(p => p.id !== v.me && v.sh[p.id][k] && v.sh[p.id][k].length).slice(0, 3).map((p, i) => ({ name: p.name, shots: v.sh[p.id][k], i: 0, color: cols[i], sim: null, last: null, gone: false })); }

/* ---- a link to send: opens the game straight at this match (?m=<id>) or live match (?join=<code>).
   Uses the phone's share sheet when there is one, otherwise copies the link. Only the match id or code is in the link. */
const gameUrl = () => location.origin + location.pathname;
async function shareLink(text, url, btn) {
  const done = t => { if (btn) { const was = btn.textContent; btn.textContent = t; setTimeout(() => { btn.textContent = was; }, 2500); } };
  try { if (navigator.share) { await navigator.share({ title: 'No Gimmes', text, url }); return done('Sent'); } } catch (e) { if (e && e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(text + ' ' + url); done('Link copied'); } catch (e) { window.prompt('Copy this link and send it:', url); }
}

/* ---- screens ---- */
const namesOf = (v, list) => list.map(p => p.name + cardTag(p.id)).join(', ');
function statusOf(v) {
  if (v.invited) return { t: `Invitation from ${v.base.host.name}`, turn: 1 };
  if (v.void) return { t: 'Called off', over: 1 };
  if (v.mine.out) return { t: 'You sat this one out', over: 1 };
  { const asked = v.P.filter(p => p.id !== v.me && v.del.includes(p.id)); if (asked.length && !v.del.includes(v.me) && !settle(v).done) return { t: `${namesOf(v, asked)} want${asked.length === 1 ? 's' : ''} to call it off`, turn: 1 }; }
  const r = settle(v); if (r.done) { const n = save.led[v.id] ? save.led[v.id][0] : r.net[v.me]; return { t: 'Finished · ' + (r.win.includes(v.me) ? r.win.length > 1 ? 'tied' : 'you won' : `${v.P.find(p => p.id === r.win[0]).name} won`) + (n ? ` · ${n > 0 ? '+' : ''}${n} chips` : ''), over: 1 }; }
  if (r.po) { const who = v.P.filter(p => r.po.ids.includes(p.id)), slow = who.filter(p => p.id !== v.me && p.bot == null && !(v.sc[p.id].length > r.po.hole || v.stale[p.id]));
    if (canPlay(v)) return { t: `Sudden death · your putt, extra hole ${r.po.hole - v.N + 1}`, turn: 1 }; if (!r.po.ids.includes(v.me)) return { t: 'Sudden death: ' + namesOf(v, who) }; return { t: 'Sudden death · waiting for ' + (namesOf(v, slow) || 'the computer') }; }
  if (canPlay(v) && tnOf(v.base)) { const k = v.mine.sc.length, R = tnRounds(v.base), i = R.findIndex(x => k < x.o + x.n); return { t: `Round ${i + 1} of ${R.length} · ${R[i].label}` + (k > R[i].o ? ` · carry on from hole ${v.H[k].n}` : k ? ' · ready when you are' : ' · tee off') + ' · ' + tnLeft(v), turn: 1 }; }
  if (canPlay(v)) return { t: v.mine.sc.length ? `Your round · carry on from hole ${v.mine.sc.length + 1} of ${v.N}` : `Your round to play · ${v.N} holes`, turn: 1 };
  const k = v.mine.sc.length, L = k >= v.N ? v.P.filter(p => p.id !== v.me && !holeDone(v, p.bot != null ? v.base.host.id : p.id, v.N - 1)) : laggards(v, k - 1);
  return { t: 'Waiting for ' + namesOf(v, L.filter(p => p.bot == null)) + ' to play' };
}
function tnLeft(v) { const ms = v.dead - Date.now(); if (!(ms > 0)) return 'closed'; const h = Math.ceil(ms / 36e5); return h > 48 ? `closes in ${Math.ceil(h / 24)} days` : `closes in ${h} hour${h === 1 ? '' : 's'}`; }
/* The leaderboard of a tournament: one column a round. Somebody else's round shows only once I have played that round. */
function ttable(v) {
  const R = tnRounds(v.base), r = settle(v), mine = v.mine && !v.mine.out ? v.mine.sc.length : r.done ? v.N : 0, vs = n => n === 0 ? 'E' : (n > 0 ? '+' : '') + n;
  const rows = v.P.map(p => { const sc = v.sc[p.id], full = v.stale[p.id] || r.done; let par = 0, tot = 0, seen = 0; const cells = R.map(x => { const n = Math.min(x.n, Math.max(0, sc.length - x.o)), show = p.id === v.me || r.done || mine >= x.o + x.n;
      if (n < x.n && !full) return n ? (p.id === v.me ? 'thru ' + n : 'on course') : ''; if (!show) return '✓';
      let s = 0; for (let i = x.o; i < x.o + x.n; i++) { s += sc[i] || 8; par += v.H[i].par; } tot += s; seen++; return String(s); });
    return { p, cells, tot, par, seen }; }).sort((a, b) => (b.seen > 0) - (a.seen > 0) || (a.tot - a.par) - (b.tot - b.par) || b.seen - a.seen);
  return '<table class="sc rk"><tr><th>Player</th>' + R.map((x, i) => `<td>R${i + 1}<br><small>${esc(x.label)}</small></td>`).join('') + '<td>Total</td><td>Par</td></tr>' + rows.map(x => `<tr${x.p.id === v.me ? ' class="me"' : ''}><th>${r.done && r.win.includes(x.p.id) ? '🏆 ' : ''}${esc(x.p.id === v.me ? 'You' : x.p.name)}${cardTag(x.p.id)}</th>` + x.cells.map(c => `<td>${c}</td>`).join('') + `<td><b>${x.seen ? x.tot : ''}</b></td><td class="${x.tot < x.par ? 'under' : x.tot > x.par ? 'over' : ''}">${x.seen ? vs(x.tot - x.par) : ''}</td></tr>`).join('') + '</table>';
}
function allMatches() { const ids = new Set(Object.keys(save.mm).concat(Object.keys(otherRows))); return [...ids].map(mview).filter(v => v && !v.void && (v.mine || v.invited)); }
function turnCount() { return allMatches().filter(v => statusOf(v).turn).length; }
/* Where I stand in chips. Until the match ends, the match bet and my share of a pot still riding are not lost yet. */
function standing(v, r) { const n = Math.round(r.net[v.me] + (r.done || !r.nh ? 0 : r.bet + r.pot / r.nh)); return n === 0 ? 'you are level' : `you are ${n > 0 ? 'up' : 'down'} ${Math.abs(n)}${r.done ? '' : ' so far'}`; }
/* The line under the hole name while putting in a match: everyone's score through the holes I have finished, and the pot. */
function matchLine(v) {
  const r = settle(v), seen = Math.min(v.N, v.mine ? v.mine.sc.length : 0), n = r.nh, pot = r.po ? r.pot + r.bet * n : r.pot + r.ante * n;
  if (r.po) return `Sudden death · extra hole ${r.po.hole - v.N + 1}` + (pot ? ` · ${pot} on it` : '');
  const won = id => { let k = 0; for (let i = 0; i < Math.min(seen, r.upto); i++) { let lo = 99, who = null; for (const q of v.P) { const s = v.sc[q.id][i] || 8; if (s < lo) { lo = s; who = q.id; } else if (s === lo) who = null; } if (who === id) k++; } return k; };
  return v.P.map(p => `${p.id === v.me ? 'You' : p.name.split(' ')[0]} ${r.mp ? won(p.id) : v.sc[p.id].slice(0, seen).reduce((a, b) => a + b, 0)}`).join(' · ') + (r.mp ? ' holes' : '') + (pot ? ` · ${pot} in the pot` : '');
}
function mtable(v, live) {
  const r = settle(v), seen = v.mine && !v.mine.out ? v.mine.sc.length : v.invited ? 0 : v.N;   // no peeking at holes I have not played
  const cur = v.mine ? Math.min(v.N - 1, v.mine.sc.length) : 0, parts = v.N / 9; let t = '';
  for (let c = 0; c < parts; c++) {                             // one card per course; a cup shows the ones reached so far
    const o = c * 9, H = v.H.slice(o, o + 9); if (parts > 1 && c > Math.floor(cur / 9) && !r.done) continue; if (tnOf(v.base) && (r.done || c !== Math.floor(cur / 9))) continue;
    if (parts > 1) t += `<p class="dim">${esc(worldOf(H[0].world).short)}${v.base.cup ? '' : H[0].n > 9 ? ' · back 9' : ' · front 9'}</p>`;
    t += '<table class="sc"><tr><th>Hole</th>' + H.map(h => `<td>${h.n}</td>`).join('') + `<td>${r.mp ? 'Won' : 'Tot'}</td></tr><tr><th>Par</th>` + H.map(h => `<td>${h.par}</td>`).join('') + `<td>${r.mp ? '' : H.reduce((a, h) => a + h.par, 0)}</td></tr>`;
    const won = (id, a, b) => { let n = 0; for (let i = a; i < Math.min(b, r.upto, seen); i++) { let lo = 99, who = null; for (const q of v.P) { const s = v.sc[q.id][i] || 8; if (s < lo) { lo = s; who = q.id; } else if (s === lo) who = null; } if (who === id) n++; } return n; };
    for (const p of v.P) { const sc = v.sc[p.id]; t += `<tr><th>${esc(p.id === v.me ? 'You' : p.name)}${cardTag(p.id)}</th>` + H.map((h, j) => { const i = o + j, s = sc[i] != null ? sc[i] : v.stale[p.id] ? 8 : null, hide = s != null && p.id !== v.me && seen <= i;
        return s == null ? `<td>${live && p.id === v.me && i === sc.length ? '…' : ''}</td>` : hide ? '<td>✓</td>' : `<td class="${s < h.par ? 'under' : s > h.par ? 'over' : ''}">${s}</td>`; }).join('') + `<td><b>${r.mp ? won(p.id, o, o + 9) : seen < Math.min(sc.length, o + 9) && p.id !== v.me ? '' : sc.slice(o, o + 9).reduce((a, b) => a + b, 0) || ''}</b></td></tr>`; }
    t += '</table>';
  }
  for (let j = v.N; j < v.N + 9 && v.P.some(p => v.sc[p.id].length > j); j++) { const mineDone = !v.mine || v.mine.sc.length > j || !(r.po && r.po.ids.includes(v.me)); t += `<p><b>Sudden death ${j - v.N + 1}</b> · ${esc(holeAt(v, j).name)}: ` + v.P.filter(p => v.sc[p.id].length > j).map(p => `${esc(p.id === v.me ? 'You' : p.name)} ${p.id === v.me || mineDone ? v.sc[p.id][j] : '✓'}`).join(' · ') + '</p>'; }
  if (r.mp) t += `<p class="dim">Match play: the lowest score alone wins the hole. Most holes won takes it.</p>`;
  if (parts > 1 && !tnOf(v.base)) t += '<p>' + v.P.map(p => `${esc(p.id === v.me ? 'You' : p.name)} <b>${r.mp ? (() => { let n = 0; for (let c2 = 0; c2 < parts; c2++) n += (function (id, a, b) { let k = 0; for (let i = a; i < Math.min(b, r.upto, seen); i++) { let lo = 99, who = null; for (const q of v.P) { const s = v.sc[q.id][i] || 8; if (s < lo) { lo = s; who = q.id; } else if (s === lo) who = null; } if (who === id) k++; } return k; })(p.id, c2 * 9, c2 * 9 + 9); return n; })() : v.sc[p.id].slice(0, p.id === v.me ? v.N : seen).reduce((a, b) => a + b, 0) || 0}</b>`).join(' · ') + ` <span class="dim">after ${Math.min(seen, v.N)} of ${v.N}</span></p>`;
  if (r.nh && (v.base.ante || v.base.bet)) { const mine = r.net[v.me]; t += `<p class="dim">${v.base.ante ? v.base.ante + ' chips a hole' : ''}${v.base.ante && v.base.bet ? ' · ' : ''}${v.base.bet ? v.base.bet + ' on the match' : ''}` + (r.done ? '' : r.pot ? ` · ${r.pot} riding on the next hole` : '') + (v.mine && !v.mine.out && r.upto && (r.done || !v.base.full) ? ' · ' + standing(v, r) : '') + '</p>'; }
  return t;
}
let NEW = null;
function showH2H() {
  screen = { k: 'h2h', all: screen.k === 'h2h' && screen.all }; prune(); const c = chips(), L = allMatches().map(v => ({ v, s: statusOf(v) })).sort((a, b) => (b.s.turn || 0) - (a.s.turn || 0) || (a.s.over || 0) - (b.s.over || 0) || (b.v.mine ? b.v.mine.ts : 0) - (a.v.mine ? a.v.mine.ts : 0));
  const lv = Live.available(); let h = '<div class="row">' + (lv ? '<button class="primary big" data-a="lnew">Live match<small>Everyone on their own phone, taking turns</small><small>Chips a hole, doubling, trash talk</small></button>' : '') + `<button class="${lv ? '' : 'primary '}big" data-a="newm">Full round<small>Challenge them to 9 or 18. You play your round, then they play theirs</small><small>Chips on the match</small></button><button class="big" data-a="newtn">Tournament<small>Invite the group to a themed event over several rounds</small><small>No chips. The trophy goes to whoever won it last</small></button></div>`;
  if (c < 100) h += `<div class="row"><button data-a="loan">Take a clubhouse loan (+${LOAN} chips)</button></div><p class="dim">Chips also come from the tours: ${STAR_CHIPS} for every star, and ${RIVAL_CHIPS} for beating a rival.</p>`;
  /* matches in play are the big cards; finished ones sit underneath as a quiet results list (owner asked 2026-12-31) */
  const act = L.filter(x => !x.s.over), fin = L.filter(x => x.s.over), vsNames = v => esc(namesOf(v, v.P.filter(p => p.id !== v.me)) || 'nobody');
  h += '<p class="dim">In play</p><div class="col">' + (act.length ? act.map(({ v, s }) => `<button class="big wide${s.turn ? ' due' : ''}" data-a="mopen" data-v="${v.id}">${esc(mshort(v.base))} · ${vsNames(v)}<small>${esc(s.t)}</small></button>`).join('') : `<p class="dim">${fin.length ? 'Nothing in play. Start one above.' : 'No matches yet.'}</p>`) + '</div>';
  if (fin.length) { const show = screen.all ? fin : fin.slice(0, 4);
    h += '<p class="dim">Finished</p><div class="fins">' + show.map(({ v }) => { const r = settle(v), out = !v.mine || v.mine.out || !r.done, k = out ? 'o' : r.win.includes(v.me) ? r.win.length > 1 ? 't' : 'w' : 'l', n = out ? 0 : save.led[v.id] ? save.led[v.id][0] : r.net[v.me];
      return `<button class="fin" data-a="mopen" data-v="${v.id}"><i class="${k}">${{ w: 'W', l: 'L', t: 'T', o: '–' }[k]}</i><span>${esc(mshort(v.base))} · ${vsNames(v)}</span><em>${n ? (n > 0 ? '+' : '') + n : ''}</em></button>`; }).join('') + (fin.length > show.length ? `<button class="fin more" data-a="hall">Show all ${fin.length} finished</button>` : '') + '</div>'; }
  if (lv) { const J = Live.joinable(); if (J.length) h += '<p class="dim">Live matches waiting for players</p><div class="row">' + J.map(j => `<button class="big due" data-a="ljoin" data-v="${j.code}"${j.full ? ' disabled' : ''}>Join ${esc(j.host)}<small>${j.players} of ${j.seats} players${j.full ? ' · full' : ''}</small></button>`).join('') + '</div>'; Live.watch(() => { if (screen.k === 'h2h' && !S.live) showH2H(); }); }
  h += '<div class="row"><button data-a="newcup">Family Cup</button><button data-a="grudge">Grudge book</button><button data-a="cups">Trophy cabinet' + (save.cups.length + save.keep.length ? ' (' + (save.cups.length + save.keep.length) + ')' : '') + '</button><button data-a="main">Back</button></div>';
  menu(h, `<b>Head to Head</b> · bankroll ${c.toLocaleString()} chips` + (save.loans ? ` · ${save.loans} loan${save.loans === 1 ? '' : 's'}` : ''));
  if (Date.now() - fetchedAt > 8000) fetchMatches().then(() => { allMatches().forEach(closeOut); if (screen.k === 'h2h') showH2H(); });
}
function showNew() {
  screen = { k: 'new' }; const N = NEW = NEW || { course: 'club', courses: [], cupName: CUP_NAMES[0], fmt: 'stroke', span: 'f', opp: [], bots: [], ante: 0, bet: 0 }, me = meId().id, fam = (family || []).filter(f => f.id !== me), n = 1 + N.opp.length + N.bots.length, holes = N.cup ? N.courses.length * 9 : N.span === 'a' ? 18 : 9, people = N.opp.length > 0, risk = people ? N.bet : 0, c = chips();
  const opt = (a, v, label, on, dis) => `<button data-a="${a}" data-v="${esc(v)}" class="${on ? 'lit' : ''}"${dis ? ' disabled' : ''}>${label}</button>`;
  if (N.tn) { const T = TOURNEYS[N.tn], R = tnRounds({ tn: N.tn }), hold = k => { const x = tnHolder(k); return x ? `Held by ${x.uid === me ? 'you' : esc(x.name)}` : 'Nobody has won it yet'; };
    let t = '<div class="col">' + Object.keys(TOURNEYS).map(k => `<button class="big wide${N.tn === k ? ' due' : ''}" data-a="ntt" data-v="${k}" data-i="${TOURNEYS[k].icon}">${TOURNEYS[k].name}<small>${TOURNEYS[k].blurb} · ${TOURNEYS[k].rounds.reduce((a, q) => a + (q[1] === 'a' ? 18 : 9), 0)} holes</small><small>${TOURNEYS[k].trophy} · ${hold(k)}</small></button>`).join('') + '</div>';
    t += `<p class="dim">${esc(T.name)}: ${R.map((x, i) => `R${i + 1} ${esc(x.label)}`).join(' · ')}</p>`;
    t += '<p class="dim">Who is in (up to ' + (TN_MAX - 1) + ' friends)</p><div class="row">' + (fam.length ? fam.map(f => opt('no', f.id, esc(f.name), N.opp.some(o => o.id === f.id), n >= TN_MAX && !N.opp.some(o => o.id === f.id))).join('') : `<span class="dim">${window.ONLINE ? 'No other family members yet.' : 'Tournaments need the Hearthside hub.'}</span>`) + '</div>';
    t += '<p class="dim">How long it stays open</p><div class="row">' + TN_DAYS.map(d => opt('ntd', d, d === 1 ? '1 day' : d + ' days', N.days === d)).join('') + '</div><p class="dim">It finishes the moment everyone has played. When time runs out, anyone who never joined is left out and anyone unfinished takes an 8 on every hole left. Lowest total wins the trophy. A tie goes to a sudden-death playoff: one extra hole at a time, with a day to play each.</p>';
    t += `<div class="row act"><button class="primary" data-a="mstart"${N.opp.length < 1 ? ' disabled' : ''}>Tee it up</button><button data-a="h2h">Back</button></div>`;
    menu(t, '<b>Tournament</b> · play every round whenever you like, scores stay hidden until you have played');
    if (!family && window.ONLINE) fetchMatches().then(() => { if (screen.k === 'new') showNew(); }); if (window.ONLINE && !REC) ensureRecords().then(() => { if (screen.k === 'new') showNew(); }); return; }
  let h = N.cup ? '<p class="dim">Which cup</p><div class="row">' + CUP_NAMES.map(x => opt('ncn', x, x, N.cupName === x)).join('') + '</div><p class="dim">Courses, in the order you tap them (2 to 4)</p><div class="row">' + WORLDS.map(w => opt('ncc', w.id, (N.courses.indexOf(w.id) + 1 ? N.courses.indexOf(w.id) + 1 + '. ' : '') + w.short, N.courses.includes(w.id), !unlocked(w))).join('') + '</div>'
    : '<p class="dim">Course</p><div class="row">' + WORLDS.map(w => opt('nc', w.id, w.short, N.course === w.id, !unlocked(w))).join('') + '</div><p class="dim">Holes</p><div class="row">' + opt('ns', 'f', 'Front 9', N.span === 'f') + opt('ns', 'b', 'Back 9', N.span === 'b', !hasBack(N.course)) + opt('ns', 'a', 'All 18', N.span === 'a', !hasBack(N.course)) + '</div><p class="dim">' + courseRecord(N.course, N.span).map(esc).join(' · ') + '</p>';
  h += '<p class="dim">Friends (up to 3 opponents in all)</p><div class="row">' + (fam.length ? fam.map(f => opt('no', f.id, esc(f.name), N.opp.some(o => o.id === f.id), n >= 4 && !N.opp.some(o => o.id === f.id))).join('') : `<span class="dim">${window.ONLINE ? 'No other family members yet.' : 'Family matches need the Hearthside hub.'}</span>`) + '</div>';
  h += '<p class="dim">Computer golfers</p><div class="row">' + Object.keys(BOTS).filter(k => !BOTS[k].rival || save.rv[BOTS[k].rival]).map(k => opt('nb', k, BOTS[k].name, N.bots.includes(k), n >= 4 && !N.bots.includes(k))).join('') + '</div><p class="dim">Best to worst: Old Nan is deadly, Gary is not.</p>';
  h += '<p class="dim">Scoring</p><div class="row">' + opt('nf', 'stroke', 'Stroke play', N.fmt !== 'match') + opt('nf', 'match', 'Match play', N.fmt === 'match') + `</div><p class="dim">${N.fmt === 'match' ? 'Win holes, not strokes: the lowest score alone takes each hole, ties are halved, most holes wins. One blow-up hole only costs you one.' : 'Fewest total strokes wins. Every putt counts.'}</p>`;
  if (people) h += '<p class="dim">Chips on the match</p><div class="row">' + BETS.map(a => opt('nt', a, a || 'None', N.bet === a)).join('') + '</div><p class="dim">Winner takes it. A tie is a tie: everyone gets their chips back.</p>';
  else h += '<p class="dim">No chips on this one: chips are only played for against friends. Add a friend to put chips on it.</p>';
  h += `<p class="dim">${risk ? `The most you can lose is ${risk} chips. You have ${c}.` + (N.bots.length ? ' Computer golfers play for pride: chips are between the people only.' : '') : 'Playing for pride.'}${risk > c ? ' Not enough chips for these stakes.' : ''}</p>`;
  h += `<div class="row act"><button class="primary" data-a="mstart"${n < 2 || risk > Math.max(0, c) || N.cup && N.courses.length < 2 ? ' disabled' : ''}>${N.cup ? 'Start the cup' : 'Start match'}</button><button data-a="h2h">Back</button></div>`;
  menu(h, N.cup ? `<b>Family Cup</b> · ${holes || 18} holes, played over as many days as it takes` : '<b>Full round</b> · you play your whole round, then they play theirs');
  if (!family && window.ONLINE) fetchMatches().then(() => { if (screen.k === 'new') showNew(); });
  if (window.ONLINE && !REC) ensureRecords().then(() => { if (screen.k === 'new') showNew(); });
}
function showMatch(mid) {
  let v = mview(mid); if (!v) return showH2H(); screen = { k: 'match', v: mid }; if (v.mine) { ensureBots(v.mine); botsSuddenDeath(v.mine); v = mview(mid); closeOut(v); } const s = statusOf(v);
  const SC = s.over && v.mine && !v.mine.out && !v.void ? matchCard(v) : null;   /* a finished match is shown as its scorecard, ready to send */
  const TN = tnOf(v.base);
  let h = (TN ? `<p class="dim">${TN.icon} ${esc(TN.trophy)} · ${(x => x ? 'held by ' + (x.uid === v.me ? 'you' : esc(x.name)) : 'nobody has won it yet')(tnHolder(v.base.tn))}${s.over || s.turn ? '' : ' · ' + tnLeft(v)}</p>` + (SC ? '' : ttable(v)) : '') + (SC ? snapEl(SC, 1) : mtable(v)) + '<div class="row">';
  if (SC) h += `<button class="primary" data-a="spic" data-v="${esc(SC.id)}">Send the scorecard</button>` + (kept(SC.id) ? `<button data-a="sdrop" data-v="${esc(SC.id)}">In your cabinet ✓ (take it out)</button>` : `<button data-a="skeep" data-v="${esc(SC.id)}">Keep in trophy cabinet</button>`);
  if (v.invited) { const risk = v.P.filter(p => p.bot == null).length >= 2 ? v.base.bet : 0; h += `<button class="primary" data-a="mjoin" data-v="${mid}"${risk > Math.max(0, chips()) ? ' disabled' : ''}>Join${risk ? ` (risk ${risk} chips)` : ''}</button><button data-a="mdecline" data-v="${mid}">No thanks</button>`; }
  else if (canPlay(v)) h += `<button class="primary" data-a="mplay" data-v="${mid}">${TN ? (k => { const R = tnRounds(v.base), i = R.findIndex(x => k < x.o + x.n); return k > R[i].o ? `Carry on round ${i + 1}, hole ${v.H[k].n}` : `Play round ${i + 1}: ${esc(R[i].label)}`; })(v.mine.sc.length) : v.mine.sc.length ? 'Carry on from hole ' + (v.mine.sc.length + 1) : 'Play your round'}</button>`;
  if (v.mine && !v.mine.out && !s.over) {                      /* calling it off needs everyone who has joined to agree */
    const asked = v.P.filter(p => p.id !== v.me && v.del.includes(p.id)), iAsked = v.del.includes(v.me), waiting = v.P.filter(p => p.bot == null && p.id !== v.me && !v.del.includes(p.id) && (otherRows[mid] || {})[p.id]);
    if (asked.length && !iAsked) h = `<div class="crown"><b>${esc(namesOf(v, asked))} want${asked.length === 1 ? 's' : ''} to call this match off</b><small>No chips change hands and it will not count for anyone.</small></div><div class="row"><button class="primary" data-a="mdel" data-v="${mid}">Agree, call it off</button></div>` + h;
    else if (iAsked) h += `<button data-a="mundel" data-v="${mid}">Keep playing after all</button>`;
    else h += `<button data-a="mdel" data-v="${mid}">Call it off</button>`;
    if (iAsked && waiting.length) h = `<p class="dim">You asked to call this off. Waiting for ${esc(namesOf(v, waiting))} to agree.</p>` + h;
  }
  if (!v.invited && !s.over && v.P.some(p => p.bot == null && p.id !== v.me)) h += `<button data-a="mlink" data-v="${mid}">Send them a link</button>`;
  h += '<button data-a="h2h">Back</button></div>';
  if (!v.invited && !s.over && !s.turn) h += `<p class="dim">${TN ? 'The trophy is handed over once everyone has played, or when time runs out.' : 'The result shows here once everyone has played their round.'}</p>`;
  menu(h, `<b>${esc(mlabel(v.base))}</b> · ${esc(s.t)}`); if (SC) paintSnaps();
}
function matchAct(a, v) {
  const N = NEW, tog = (arr, x) => { const i = arr.indexOf(x); i < 0 ? arr.push(x) : arr.splice(i, 1); };
  if (a === 'h2h') showH2H(); else if (a === 'newtn') { NEW = null; showNew(); NEW.tn = 'gopher'; NEW.days = 3; NEW.bots = []; showNew(); } else if (a === 'ntt') { if (TOURNEYS[v]) N.tn = v; showNew(); } else if (a === 'ntd') { N.days = +v; showNew(); } else if (a === 'newm') { NEW = null; showNew(); } else if (a === 'newcup') { NEW = null; showNew(); NEW.cup = true; showNew(); }
  else if (a === 'nf') { N.fmt = v; showNew(); } else if (a === 'ncn') { N.cupName = v; showNew(); } else if (a === 'ncc') { tog(N.courses, v); if (N.courses.length > 4) N.courses.shift(); showNew(); } else if (a === 'cups') showCups(); else if (a === 'hall') { screen.all = 1; showH2H(); } else if (a === 'mopen') showMatch(v);
  else if (a === 'loan') { save.loans = (save.loans || 0) + 1; chipsChanged(); writeSave(); if (window.ONLINE) ONLINE.event('broke', {}); showH2H(); }
  else if (a === 'nc') { N.course = v; if (!hasBack(v)) N.span = 'f'; showNew(); } else if (a === 'ns') { N.span = spanOf(v); showNew(); } else if (a === 'na') { N.ante = +v; showNew(); } else if (a === 'nt') { N.bet = +v; showNew(); }
  else if (a === 'nb') { tog(N.bots, v); showNew(); }
  else if (a === 'no') { const i = N.opp.findIndex(o => o.id === v); if (i >= 0) N.opp.splice(i, 1); else { const f = (family || []).find(f => f.id === v); if (f && 1 + N.opp.length + N.bots.length < (N.tn ? TN_MAX : 4)) N.opp.push(f); } showNew(); }
  else if (a === 'mstart') { const people = N.opp.length > 0, id = createMatch(N); NEW = null; if (people) showMatch(id); else startMatchHole(id); }   // against people: stop at the match screen, where the link to send is
  else if (a === 'mlink') { const x = mview(v); if (x) shareLink(`${meId().name} has challenged you at No Gimmes: ${mlabel(x.base)}${x.base.ante || x.base.bet ? ', for chips' : ''}. Your putt.`, gameUrl() + '?m=' + v, document.querySelector('#menuBody [data-a=mlink]')); }
  else if (a === 'mjoin') { answerInvite(v, true); showMatch(v); } else if (a === 'mdecline') { answerInvite(v, false); showH2H(); }
  else if (a === 'mplay') startMatchHole(v);
  else if (a === 'mdel' || a === 'mundel') { const x = save.mm[v]; if (!x) return; if (a === 'mdel') x.del = 1; else delete x.del; x.ts = Date.now(); writeSave(); pushMatch(v); const w = mview(v);
    if (a === 'mdel' && w && !w.void) nudge(w.P.filter(p => p.bot == null && p.id !== w.me && !w.del.includes(p.id)).map(p => p.id), `${meId().name} wants to call off your match at ${mlabel(w.base)}.`, v);
    if (!w || w.void) { sayText('Match called off. Nobody owes anybody.'); showH2H(); } else showMatch(v); }
  else if (a === 'lnew' || a === 'ljoin') { Live.unwatch(); if (!Live.open(a === 'ljoin' ? v : null)) showH2H(); }
}
function rivalAct(w) {                                         // carry on the rival match for this world, or start one
  for (const id in save.mm) { const x = save.mm[id]; if (x.full && x.rival === w && x.sc.length < 9) return startMatchHole(id); }
  startMatchHole(createMatch({ course: w, opp: [], bots: [RIVAL[w]], ante: 0, bet: 0, rival: w }));
}
function showCups() {
  screen = { k: 'cups' }; const L = save.cups, R = recordCards(), K = save.keep, wall = (A, none) => A.length ? '<div class="snaps">' + A.map(C => `<button class="snapb" data-a="snap" data-v="${esc(C.id)}">${snapEl(C)}</button>`).join('') + '</div>' : `<p class="dim">${none}</p>`;
  let h = '<p class="dim">Travelling trophies</p><div class="col">' + Object.keys(TOURNEYS).map(k => { const T = TOURNEYS[k], x = tnHolder(k), n = save.tro.filter(w => w.t === k).length, mine = x && x.uid === meId().id; return `<div class="gr${mine ? ' held' : ''}"><b>${T.icon} ${esc(T.trophy)}</b><span>${n ? '×' + n : ''}</span><small>${esc(T.name)} · ${x ? (mine ? 'In your hands' : 'Held by ' + esc(x.name)) : window.ONLINE && !REC ? 'checking…' : 'Nobody has won it yet'}${n ? ` · you have won it ${n} time${n === 1 ? '' : 's'}` : ''}</small></div>`; }).join('') + '</div><p class="dim">Cups</p><div class="col">' + (L.length ? L.map(c => `<div class="gr"><b>🏆 ${esc(c.name)}</b><span>${c.tot}</span><small>${new Date(c.ts).toLocaleDateString()} · beat ${esc((c.field || []).join(', '))} · ${(c.courses || []).map(w => worldOf(w) ? worldOf(w).short : '').join(', ')}</small></div>`).join('') : '<p class="dim">Empty. Start a Family Cup and win it.</p>') + '</div>';
  h += '<p class="dim">Your course records and best rounds</p>' + wall(R, 'Play a full round, start to finish, and its card hangs here.') + '<p class="dim">Scorecards you kept</p>' + wall(K, 'None yet. Open a finished match and tap Keep in trophy cabinet.') + '<p class="dim">Tap a card to send it.</p>';
  menu(h + '<div class="row"><button data-a="h2h">Back</button></div>', `<b>Trophy cabinet</b> · ${L.length} cup${L.length === 1 ? '' : 's'} · ${R.length + K.length} scorecard${R.length + K.length === 1 ? '' : 's'}`); paintSnaps();
  if (window.ONLINE && !REC) ensureRecords().then(() => { if (screen.k === 'cups') showCups(); });
}
function startMatchHole(mid) {
  const v = mview(mid); if (!v || !canPlay(v)) return showMatch(mid); const k = v.mine.sc.length; S.round = null; S.match = { id: mid, k }; startHole(holeIndex(holeAt(v, k).id));
  if (k === 0) { const G = grudges(), r = v.P.map(p => G.find(x => x.id === p.id)).find(x => x && x.w + x.l > 0), wearer = v.P.find(p => p.id !== v.me && cardTag(p.id));
    if (wearer) sayText(`${wearer.name} is wearing the Cardigan. Win this and it is yours.`); else if (cardTag(v.me) && v.P.some(p => p.bot == null && p.id !== v.me)) sayText('You are wearing the Cardigan. They are all coming for it.'); else if (r) sayText(`You are ${r.w} and ${r.l} against ${r.name}. Just saying.`); }   // the announcer remembers
}
