'use strict';
/* ============ Pandora's Deck: the rules ============
   No drawing, no input, no clock. One plain JSON state `S`, so a match can be saved, resumed, simulated and (later) played live.
   PD.newMatch(opts) -> S       PD.pick(S, side, uid, steps?)       PD.choose(S, side, uid, steps?)
   `steps` (optional array) collects {msg, hi, S} snapshots for the screen to play back.
   opts.mods (journey matches) bends the rules for side 1, the rival: fix (a Place rule that is always on), pre (cards already on their table),
   lead (points ahead each round), star (their abilities always first), boost (their cards arrive with +n), noflip, stayAll,
   feed (your cards printed 5+ give theirs +2), hands ([yours, theirs] starting cards).
   Order: both cards are revealed together, then Arrive abilities happen, the side in S.first going first. S.first swaps each round. */
(function (root) {
  const { BY } = root.PD;
  const TURNS = 3;
  function rnd(S) { S.seed = (S.seed + 0x6D2B79F5) | 0; let t = S.seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  function shuffle(S, a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd(S) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  const mk = (S, id) => ({ u: S.uid++, id });

  function newMatch(o) {
    const S = { v: 1, seed: (o.seed != null ? o.seed : Math.floor(Math.random() * 2 ** 31)) | 0, uid: 1, round: 1, turn: 1, first: 0,
      need: o.rounds === 1 ? 1 : 2, maxRounds: o.rounds === 1 ? 1 : 3, plain: !!o.plain, place: null, picks: [null, null], now: [null, null],
      todo: [], choice: null, over: false, winner: null, history: [], p: [], m: o.mods || null };
    const M = S.m || {};
    for (let s = 0; s < 2; s++) {
      const ids = o.decks[s].slice(), order = o.stack && o.stack[s];
      let deck = shuffle(S, ids).map(id => mk(S, id));
      if (order) { const top = []; for (const id of order) { const k = deck.findIndex(c => c.id === id); if (k >= 0) top.push(deck.splice(k, 1)[0]); } deck = top.concat(deck); }   // lessons: fixed opening cards
      S.p.push({ deck, hand: deck.splice(0, M.hands ? M.hands[s] : 5), row: [], wins: 0, total: 0, next: 0 });
    }
    for (const id of M.pre || []) S.p[1].row.push({ u: S.uid++, id, n: BY[id].n, b: 0, up: true, r: 1, st: M.stayAll ? 1 : 0 });
    S.first = M.star ? 1 : o.first != null ? o.first : (rnd(S) < .5 ? 0 : 1);
    return S;
  }

  /* ---------- numbers ---------- */
  const raw = c => Math.max(0, c.n + c.b);
  function placeRule(S) { return S.m && S.m.fix ? S.m.fix : S.place ? BY[S.place.id].place : null; }
  const hasStay = c => (!!BY[c.id].stay || !!c.st) && !c.cut;
  function parts(S, side, c) {     // why a card is worth what it's worth: [[label, amount], ...]
    const d = BY[c.id], out = [['Its number', c.n]]; if (!c.up) return [['Flipped', 0]]; if (S.plain) return out;
    if (c.b) out.push(['Extra from abilities', c.b]);
    const mine = S.p[side].row, theirs = S.p[1 - side].row;
    if (d.aura === 'pack2' || d.aura === 'pal2') { const k = mine.filter(x => x !== c && x.up && BY[x.id].fam === 'norse').length, v = d.aura === 'pack2' ? 2 * k : k ? 2 : 0; if (v) out.push(['Norse pack', v]); }
    if (d.aura === 'theirFlipped2') { const k = theirs.filter(x => !x.up).length; if (k) out.push(['Their flipped cards', 2 * k]); }
    const r = placeRule(S);
    if (r === 'big-2' && d.n >= 5) out.push(['The Labyrinth', -2]);
    if (r === 'small+2' && d.n <= 2) out.push(['The Crossroads', 2]);
    if (r === 'stay+2' && hasStay(c)) out.push(['Standing Stones', 2]);
    return out;
  }
  function val(S, side, c) {
    if (!c.up) return 0; if (S.plain) return c.n;
    const d = BY[c.id]; let v = c.n + c.b;
    if (d.aura) {
      if (d.aura === 'theirFlipped2') { for (const x of S.p[1 - side].row) if (!x.up) v += 2; }
      else if (d.aura !== 'guard') { let k = 0; for (const x of S.p[side].row) if (x !== c && x.up && BY[x.id].fam === 'norse') k++; v += d.aura === 'pack2' ? 2 * k : k ? 2 : 0; }
    }
    const r = placeRule(S); if (r) { if (r === 'big-2' && d.n >= 5) v -= 2; else if (r === 'small+2' && d.n <= 2) v += 2; else if (r === 'stay+2' && hasStay(c)) v += 2; }
    return Math.max(0, v);
  }
  const score = (S, side) => { let t = side === 1 && S.m && S.m.lead || 0; for (const c of S.p[side].row) t += val(S, side, c); return t; };
  function steadfast(S, side, c) { return !S.plain && (!!BY[c.id].steadfast || (side === 1 && !!S.m && !!S.m.noflip) || S.p[side].row.some(x => x !== c && x.up && BY[x.id].aura === 'guard')); }
  const stays = c => hasStay(c) && c.up;

  /* ---------- playback ---------- */
  const clone = S => ({ ...S, picks: S.picks.slice(), now: S.now.slice(), todo: S.todo.slice(), place: S.place && { ...S.place }, choice: S.choice && { ...S.choice }, history: S.history.slice(),
    p: S.p.map(p => ({ ...p, deck: p.deck.slice(), hand: p.hand.slice(), row: p.row.map(c => ({ ...c })) })) });
  const step = (S, st, kind, msg, hi) => { if (st) st.push({ kind, msg, hi: hi || [], S: clone(S) }); };

  /* ---------- actions ---------- */
  function draw(S, side, k) { const p = S.p[side]; let n = 0; while (k-- > 0 && p.deck.length) { p.hand.push(p.deck.shift()); n++; } return n; }
  function highest(S, side, not) { let b = null, bv = -1; for (const c of S.p[side].row) if (c.up && c !== not) { const v = val(S, side, c); if (v >= bv) { b = c; bv = v; } } return b; }
  const own = (s, c) => (s ? 'Their ' : 'Your ') + BY[c.id].name.replace('The ', ''), low = (s, c) => (s ? 'their ' : 'your ') + BY[c.id].name.replace('The ', '');   // messages are written from side 0's seat
  function flip(S, side, c, by, st) {
    const nm = own(side, c);
    if (!c.up) return;
    if (placeRule(S) === 'noflip') return step(S, st, 'hold', `The Fairy Ring protects ${low(side, c)}.`, [c.u]);
    if (steadfast(S, side, c)) return step(S, st, 'hold', `${nm} is Steadfast and can't be flipped.`, [c.u]);
    if (BY[c.id].regrow && !c.saved) { c.saved = true; c.b += BY[c.id].regrow; return step(S, st, 'up', `${nm} grows a new head: +${BY[c.id].regrow}!`, [c.u]); }
    c.up = false; if (S.place && S.place.u === c.u) S.place = null;
    step(S, st, 'flip', `${by} flips ${low(side, c)}.`, [c.u]);
  }
  const ACT = {
    flipHigh(S, s, c, st) { const t = highest(S, 1 - s); if (t) flip(S, 1 - s, t, own(s, c), st); },
    flipOpp4(S, s, c, st, o) { if (o && o.up && val(S, 1 - s, o) >= 4) flip(S, 1 - s, o, own(s, c), st); },
    'opp-2'(S, s, c, st, o) { if (o && o.up) { o.b = Math.max(-o.n, o.b - 2) + 0; step(S, st, 'down', `${own(s, c)}: ${low(1 - s, o)} gets -2.`, [o.u]); } },
    packUp(S, s, c, st) { const t = S.p[s].row.filter(x => x !== c && x.up && BY[x.id].fam === 'norse'); if (t.length) { t.forEach(x => x.b += 2); step(S, st, 'up', `${own(s, c)}: +2 to the pack.`, t.map(x => x.u)); } },
    unflip(S, s, c, st) { const t = S.p[s].row.filter(x => !x.up); if (t.length) { t.forEach(x => x.up = true); step(S, st, 'up', `${own(s, c)} wakes ${s ? 'their' : 'your'} flipped cards.`, t.map(x => x.u)); } },
    draw1(S, s, c, st) { if (draw(S, s, 1)) step(S, st, 'draw', `${own(s, c)}: draw a card.`, [c.u]); },
    'all-1'(S, s, c, st) { const t = S.p[1 - s].row.filter(x => x.up); if (t.length) { t.forEach(x => { x.b = Math.max(-x.n, x.b - 1) + 0; }); step(S, st, 'down', `${own(s, c)}: -1 to all ${s ? 'your' : 'their'} cards.`, t.map(x => x.u)); } },
    noStay(S, s, c, st) { const t = S.p[1 - s].row.filter(stays); if (t.length) { t.forEach(x => x.cut = true); step(S, st, 'down', `${own(s, c)}'s wail: ${s ? 'your' : 'their'} cards lose Stay.`, t.map(x => x.u)); } },
    copyOpp(S, s, c, st, o) { if (o && o.up && val(S, 1 - s, o) > c.n) { c.n = val(S, 1 - s, o); c.b = Math.max(0, c.b); step(S, st, 'up', `${own(s, c)} copies ${low(1 - s, o)}: ${c.n}.`, [c.u, o.u]); } },
    copyMine(S, s, c, st) { const t = highest(S, s, c); if (t) { const v = val(S, s, t); if (v > c.n) { c.n = v; step(S, st, 'up', `${own(s, c)} copies ${BY[t.id].name}: ${v}.`, [c.u, t.u]); } } },
    steal2(S, s, c, st, o) { if (o && o.up) { const k = Math.min(2, raw(o)); o.b -= k; c.b += k; if (k) step(S, st, 'up', `${own(s, c)} takes ${k} from ${low(1 - s, o)}.`, [c.u, o.u]); } },
    swapOpp(S, s, c, st, o) { if (o && o.up) { const a = raw(c), b = raw(o); c.n = b; c.b = 0; o.n = a; o.b = 0; step(S, st, 'swap', `${own(s, c)} swaps numbers with ${low(1 - s, o)}.`, [c.u, o.u]); } },
    echo(S, s, c, st, o) { const row = S.p[s].row, i = row.indexOf(c), t = row[i - 1]; if (t && t.r === S.round && t.up && BY[t.id].arrive && BY[t.id].arrive !== 'echo') { step(S, st, 'echo', `${own(s, c)} repeats ${BY[t.id].name}.`, [c.u, t.u]); return ACT[BY[t.id].arrive](S, s, c, st, o); } },
    reset(S, s, c, st) { const t = S.p[1 - s].row.filter(x => x.up && x.n + x.b > BY[x.id].n); if (t.length) { t.forEach(x => { x.n = BY[x.id].n; x.b = Math.min(0, x.b); }); step(S, st, 'down', `${own(s, c)} eats the extra on ${s ? 'your' : 'their'} cards.`, t.map(x => x.u)); } },
    plan(S, s, c, st) { draw(S, s, 2); step(S, st, 'draw', `${own(s, c)}: draw 2 cards.`, [c.u]); if (S.p[s].hand.length) S.choice = { side: s, kind: 'under' }; },
    handUp(S, s, c, st) { const k = S.p[s].hand.length; if (k) { c.b += k; step(S, st, 'up', `${own(s, c)}: ${k} card${k > 1 ? 's' : ''} in hand, +${k}.`, [c.u]); } },
    next3(S, s, c, st) { S.p[s].next += 4; step(S, st, 'up', `${own(s, c)}: the next card gets +4.`, [c.u]); },
    more3(S, s, c, st) { if (S.p[s].hand.length > S.p[1 - s].hand.length) { c.b += 4; step(S, st, 'up', `${own(s, c)}: the bigger hand, +4.`, [c.u]); } },
    spook(S, s, c, st) { const q = S.p[1 - s]; if (q.hand.length) { q.deck.push(q.hand.splice(Math.floor(rnd(S) * q.hand.length), 1)[0]); step(S, st, 'down', `${own(s, c)} spooks a card from ${s ? 'your' : 'their'} hand.`, [c.u]); } },
    top3(S, s, c, st) { const t = highest(S, s, c); if (t) { t.b += 3; step(S, st, 'up', `${own(s, c)}: ${BY[t.id].name} gets +3.`, [t.u]); } },
    flipOpp3(S, s, c, st, o) { if (o && o.up && val(S, 1 - s, o) <= 3) flip(S, 1 - s, o, own(s, c), st); },
    tableUp(S, s, c, st) { let k = 0; for (const x of S.p[1 - s].row) if (x.up) k++; if (k) { c.b += k; step(S, st, 'up', `${own(s, c)} circles ${k} card${k > 1 ? 's' : ''}: +${k}.`, [c.u]); } },
    copyTop(S, s, c, st) { let v = 0, t = null; for (const q of [0, 1]) for (const x of S.p[q].row) if (x !== c && x.up) { const w = val(S, q, x); if (w > v) { v = w; t = x; } } if (t && v > c.n) { c.n = v; c.b = Math.max(0, c.b); step(S, st, 'up', `${own(s, c)} copies ${BY[t.id].name}: ${v}.`, [c.u, t.u]); } },
    spookDraw(S, s, c, st) { ACT.spook(S, s, c, st); if (draw(S, s, 1)) step(S, st, 'draw', `${own(s, c)}: draw a card.`, [c.u]); },
    behind5(S, s, c, st) { if (score(S, s) < score(S, 1 - s)) { c.b += 5; step(S, st, 'up', `${own(s, c)} shines brightest when behind: +5.`, [c.u]); } },
    flipMine(S, s, c, st) { let t = null, v = 99; for (const x of S.p[s].row) if (x !== c && x.up) { const w = val(S, s, x); if (w < v) { v = w; t = x; } } if (t) flip(S, s, t, own(s, c), st); },
    packDraw(S, s, c, st) { const k = S.p[s].row.filter(x => x !== c && x.up && BY[x.id].fam === 'norse').length, n = draw(S, s, k); if (n) step(S, st, 'draw', `${own(s, c)}: draw ${n} card${n > 1 ? 's' : ''}.`, [c.u]); },
    mimic(S, s, c, st, o) { const a = o && o.up && BY[o.id].arrive; if (a && a !== 'echo' && a !== 'mimic') { step(S, st, 'echo', `${own(s, c)} borrows the trick of ${low(1 - s, o)}.`, [c.u, o.u]); return ACT[a](S, s, c, st, o); } },
    drawNext2(S, s, c, st) { draw(S, s, 1); S.p[s].next += 2; step(S, st, 'draw', `${own(s, c)}: draw a card, and the next card gets +2.`, [c.u]); },
    lucky(S, s, c, st) { const k = 1 + Math.floor(rnd(S) * 7); c.n = k; step(S, st, 'up', `${own(s, c)} opens: ${k}!`, [c.u]); }
  };

  function pick(S, side, u, st) {
    if (S.over || S.choice || S.todo.length || S.picks[side] != null || !S.p[side].hand.some(c => c.u === u)) return false;
    S.picks[side] = u; if (S.picks[0] == null || S.picks[1] == null) return true;
    const hi = [];
    for (let s = 0; s < 2; s++) {
      const p = S.p[s], i = p.hand.findIndex(c => c.u === S.picks[s]), h = p.hand.splice(i, 1)[0];
      const c = { u: h.u, id: h.id, n: BY[h.id].n, b: p.next + (s === 1 && S.m && S.m.boost || 0), up: true, r: S.round }; p.next = 0; if (s === 1 && S.m && S.m.stayAll) c.st = 1;
      p.row.push(c); S.now[s] = c.u; hi.push(c.u);
    }
    S.picks = [null, null];
    S.todo = S.plain ? ['end'] : ['a' + S.first, 'a' + (1 - S.first), 'end'];
    step(S, st, 'reveal', 'Reveal!', hi);
    if (!S.plain && S.m && S.m.feed) { const a = S.p[0].row.at(-1), b = S.p[1].row.at(-1); if (BY[a.id].n >= 5) { b.b += 2; step(S, st, 'up', `Your big card feeds ${low(1, b)}: +2.`, [b.u]); } }
    run(S, st); return true;
  }
  function choose(S, side, u, st) {
    if (!S.choice || S.choice.side !== side) return false; const p = S.p[side], i = p.hand.findIndex(c => c.u === u); if (i < 0) return false;
    p.deck.push(p.hand.splice(i, 1)[0]); S.choice = null; run(S, st); return true;
  }
  function run(S, st) {
    while (S.todo.length && !S.choice) {
      const t = S.todo.shift();
      if (t === 'end') endTurn(S, st);
      else {
        const s = +t[1], c = S.p[s].row.find(x => x.u === S.now[s]), o = S.p[1 - s].row.find(x => x.u === S.now[1 - s]), d = c && BY[c.id];
        if (!c || !c.up) continue;
        if (d.place) { if (S.m && S.m.fix) step(S, st, 'hold', `The rule of this land holds. ${d.name} changes nothing.`, [c.u]); else { S.place = { u: c.u, id: c.id, side: s }; step(S, st, 'place', `${d.name}: ${d.text.replace('Place. ', '')}`, [c.u]); } }
        if (d.arrive) ACT[d.arrive](S, s, c, st, o);
      }
    }
  }
  function endTurn(S, st) {
    if (S.turn < TURNS) { S.turn++; draw(S, 0, 1); draw(S, 1, 1); step(S, st, 'turn', '', []); return; }
    const a = score(S, 0), b = score(S, 1), tie = a === b;
    S.p[0].total += a; S.p[1].total += b; if (a >= b) S.p[0].wins++; if (b >= a) S.p[1].wins++;
    S.history.push([a, b]);
    step(S, st, 'round', tie ? 'A tie! You both get the round.' : a > b ? 'You win the round!' : 'They win the round.', []);
    const [x, y] = [S.p[0].wins, S.p[1].wins];
    if (x >= S.need || y >= S.need || S.round >= S.maxRounds) {
      S.over = true; S.winner = x !== y ? (x > y ? 0 : 1) : S.p[0].total !== S.p[1].total ? (S.p[0].total > S.p[1].total ? 0 : 1) : null;
      step(S, st, 'over', '', []); return;
    }
    for (const p of S.p) {
      const keep = []; for (const c of p.row) { if (stays(c)) keep.push(c); else if (c.up && BY[c.id].home) p.hand.push({ u: c.u, id: c.id }); }
      p.row = keep;
    }
    S.place = null; S.now = [null, null]; S.round++; S.turn = 1; S.first = S.m && S.m.star ? 1 : 1 - S.first;
    for (const p of S.p) { for (const c of p.row) if (BY[c.id].grow) c.b += BY[c.id].grow; const k = p.row.reduce((n, c) => n + (BY[c.id].tend || 0), 0); if (k) for (const c of p.row) c.b += k; }
    for (let s = 0; s < 2; s++) { const k = S.p[s].row.reduce((n, c) => n + (c.up && BY[c.id].wilt || 0), 0); if (k) for (const x of S.p[1 - s].row) if (x.up) x.b = Math.max(-x.n, x.b - k) + 0; }
    draw(S, 0, 1); draw(S, 1, 1);
    step(S, st, 'newround', `Round ${S.round}`, S.p.flatMap(p => p.row.map(c => c.u)));
  }
  Object.assign(root.PD, { newMatch, pick, choose, val, parts, score, stays, steadfast, clone, TURNS });
})(typeof window === 'undefined' ? globalThis : window);
