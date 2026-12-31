'use strict';
/* ============ Buzzed In: the rules ============
   No drawing, no input, no network. One plain JSON-able state object G, a seeded random number, and time that only
   moves when tick(ms) is called. So node can play thousands of games, save-and-resume is exact, and the same
   rules run solo, daily and live (where one device, the judge, runs them and shares G).

   G is public: every player sees it. Anything secret (bets before they're shown, the answer before the reveal)
   stays in P, which only the judge holds. P can be lost (the judge changed): the current step then starts over. */
(function (root) {
  const VALS = [200, 400, 600, 800, 1000];
  const TIME = { pick: 30000, bet: 25000, buzz: 7000, rebuzz: 5000, gather: 450, type: 22000, choice: 12000, solo: 30000,
    reveal: 4500, soloReveal: 8000, vote: 14000, fbet: 35000, fans: 45000, fstep: 4000, daily: 30000 };

  /* ---------- typed answers ---------- */
  const NUMS = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13,
    fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100, thousand: 1000 };
  function norm(s) {
    s = String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ')
      .replace(/['\u2019`.]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
    s = s.replace(/^(what|who|where|when)\s+(is|are|was|were)\s+/, '').replace(/^(the|a|an)\s+/, '');
    return s.split(' ').map(w => (w in NUMS ? String(NUMS[w]) : w)).join(' ').trim();
  }
  function dist(a, b) {                       // edit distance; swapping two neighbors counts as one slip
    const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
    let p2 = null, p = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
      const c = [i];
      for (let j = 1; j <= n; j++) {
        c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (p2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], p2[j - 2] + 1);
      }
      p2 = p; p = c;
    }
    return p[n];
  }
  function same(g, t) {
    if (!g || !t) return false; if (g === t) return true;
    const gs = g.replace(/ /g, ''), ts = t.replace(/ /g, ''); if (gs === ts) return true;
    if (/\d/.test(t) || /\d/.test(g)) return false;          // numbers must be exactly right
    if (gs + 's' === ts || ts + 's' === gs || gs + 'es' === ts || ts + 'es' === gs) return true;
    const L = ts.length, slack = L <= 4 ? 0 : L <= 8 ? 1 : 2;
    return slack > 0 && Math.abs(gs.length - L) <= slack && dist(gs, ts) <= slack;
  }
  /* Is what they typed right for this clue? clue = {a, alt?} */
  function match(given, clue) {
    const g = norm(given); if (!g) return false;
    const list = [clue.a].concat(clue.alt || []);
    for (const raw of list) {
      if (same(g, norm(raw))) return true;
      const bare = String(raw).replace(/\s*\([^)]*\)\s*/g, ' '); if (bare !== raw && same(g, norm(bare))) return true;
    }
    return false;
  }

  /* ---------- seeded random, kept inside G so a resumed game deals the same cards ---------- */
  function rnd(G) { let t = (G.rs = (G.rs + 0x6D2B79F5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  function shuffle(G, a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd(G) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  /* Pick categories for a game. list = [{i, n, t?, a?, x?}], seen = ids already played (by anyone at the table).
     Unseen first; when a pack has topics (t), a board gets six different topics where it can.
     a = the category's answers (normalized), x = its clues as one normalized string: two categories are kept out of
     the same game when they share an answer, or when one's clue would give away the other's answer. */
  function clash(c, p) {
    if (!c.a || !p.a) return false;
    for (const s of c.a) if (p.a.indexOf(s) >= 0 || (s.length >= 5 && p.x && p.x.indexOf(s) >= 0)) return true;
    for (const s of p.a) if (s.length >= 5 && c.x && c.x.indexOf(s) >= 0) return true;
    return false;
  }
  function deal(G, list, seen, rounds) {
    const S = new Set(seen || []), fresh = shuffle(G, list.filter(c => !S.has(c.i))), old = shuffle(G, list.filter(c => S.has(c.i))), pool = fresh.concat(old), out = [], used = new Set(), picked = [];
    for (let r = 0; r < rounds; r++) {
      const pick = [], topics = new Set();
      for (const pass of [0, 1, 2]) for (const c of pool) {            // 0: everything holds. 1: topics may repeat. 2: take what's left.
        if (pick.length >= 6) break; if (used.has(c.i)) continue;
        if (!pass && c.t && topics.has(c.t)) continue;
        if (pass < 2 && picked.some(p => clash(c, p))) continue;
        pick.push(c); picked.push(c); used.add(c.i); if (c.t) topics.add(c.t);
      }
      out.push(pick.map(c => c.i));
    }
    return out;
  }

  /* ---------- a game ----------
     o = { mode:'solo'|'live'|'daily', pack, typed, pen, len:1|2, seed, players:[{id,name}], boards:[[cat ids] per round],
           final: id or null, host: id of a judge who sits out (family packs) or null, day (daily) }
     src = { cat(id) -> {n, c:[{q,a,alt?,w?}]}, final(id) -> {n,q,a,alt?,w?}, daily(day) -> [6 clues] } */
  function newGame(o, src) {
    const G = { v: 1, mode: o.mode, pack: o.pack, typed: !!o.typed, pen: !!o.pen, len: o.len || 1, rs: (o.seed | 0) || 1, n: 0,
      ph: 'pick', rd: 0, rounds: [], pl: o.players.map(p => p.id), nm: {}, sc: {}, picker: null, cur: null, t: null, vote: null, fin: null,
      host: o.host || null, finalId: o.final == null ? null : o.final, stats: {} };
    for (const p of o.players) { G.nm[p.id] = String(p.name || 'Player').slice(0, 24); G.sc[p.id] = 0; G.stats[p.id] = { ok: 0, no: 0 }; }
    if (o.mode === 'daily') { G.typed = true; G.pen = false; G.day = o.day; G.k = 0; G.dn = src.daily(o.day).map(c => c.n); G.res = []; const X = ctx(G, src); dailyClue(X); return G; }
    (o.boards || []).forEach((ids, r) => {
      const cats = ids.map(i => ({ i, n: src.cat(i).n })), taken = [];
      ids.forEach((i, c) => { const cl = src.cat(i).c || []; for (let k = 0; k < 5; k++) taken[c * 5 + k] = cl[k] && cl[k].q ? 0 : 2; });
      const open = []; taken.forEach((t, x) => { if (!t && x % 5 > 0) open.push(x); });
      const bets = shuffle(G, open).slice(0, r ? 2 : 1);
      G.rounds.push({ cats, taken, bets });
    });
    G.picker = G.pl[Math.floor(rnd(G) * G.pl.length)];
    const X = ctx(G, src); toPick(X); return G;
  }
  const ctx = (G, src, P) => ({ G, src, P: P || {}, here: null });
  const timer = (X, k, ms) => { X.G.t = { k, ms, of: ms }; };
  const val = (G, r) => VALS[r] * (G.rd + 1);
  const players = X => X.here ? X.G.pl.filter(id => X.here.has(id)) : X.G.pl;
  const topVal = G => 1000 * (G.rd + 1);

  function toPick(X) {
    const G = X.G, R = G.rounds[G.rd];
    if (!R || R.taken.every(t => t)) {
      if (G.rd + 1 < G.rounds.length) {
        G.rd++; let low = G.pl[0]; for (const id of G.pl) if (G.sc[id] < G.sc[low]) low = id; G.picker = low; return toPick(X);
      }
      return toFinal(X);
    }
    G.ph = 'pick'; G.cur = null; G.vote = null; X.P = {};
    if (G.mode === 'live') timer(X, 'pick', TIME.pick); else G.t = null;
  }
  function clueAt(X, c, r) { const G = X.G; return X.src.cat(G.rounds[G.rd].cats[c].i).c[r]; }
  function choices(X, clue) { return shuffle(X.G, [clue.a].concat(clue.w || []).slice(0, 4)); }
  function pick(X, c, r) {
    const G = X.G, R = G.rounds[G.rd], x = c * 5 + r; if (!R || R.taken[x] !== 0) return;
    const clue = clueAt(X, c, r), bet = R.bets.indexOf(x) >= 0;
    G.cur = { c, r, val: val(G, r), n: R.cats[c].n, q: bet ? null : clue.q, seq: (G.cur && G.cur.seq || 0) + 1 + G.n, bet, amt: 0, who: null, out: [], tries: [], gone: [], a: null };
    if (!G.typed) G.cur.ch = bet ? null : choices(X, clue);
    X.P = {};
    if (bet) { G.ph = 'bet'; G.cur.who = G.picker; timer(X, 'bet', TIME.bet); if (G.mode !== 'live') G.t = null; return; }
    if (G.mode === 'live') { G.ph = 'clue'; timer(X, 'clue', readTime(clue.q)); }
    else toAnswer(X, G.pl[0], true);
  }
  const readTime = q => Math.max(1800, Math.min(5500, 1200 + String(q).length * 42));
  function betRange(G, id) { return [5, Math.max(G.sc[id] || 0, topVal(G))]; }
  function placeBet(X, n) {
    const G = X.G, c = G.cur, [lo, hi] = betRange(G, c.who), clue = clueAt(X, c.c, c.r);
    c.amt = Math.max(lo, Math.min(hi, Math.round(Number(n) || lo))); c.q = clue.q; if (!G.typed) c.ch = choices(X, clue);
    toAnswer(X, c.who, true);
  }
  function toAnswer(X, id, withRead) {
    const G = X.G, c = G.cur; G.ph = 'ans'; c.who = id;
    const base = G.mode === 'daily' ? TIME.daily : G.mode === 'solo' ? TIME.solo : G.typed ? TIME.type : TIME.choice;
    timer(X, 'ans', base + (withRead ? readTime(c.q) : 0));
  }
  function openBuzz(X, again) { const G = X.G; G.ph = 'buzz'; G.cur.who = null; G.cur.seq++; X.P.buzzes = []; X.P.gather = null; timer(X, 'buzz', again ? TIME.rebuzz : TIME.buzz); }
  function answerOf(X) { const G = X.G; return G.mode === 'daily' ? X.src.daily(G.day)[G.k] : clueAt(X, G.cur.c, G.cur.r); }
  function judge(X, text, passed) {
    const G = X.G, c = G.cur, id = c.who, clue = answerOf(X), amt = c.bet ? c.amt : c.val;
    let ok = false, shown = String(text == null ? '' : text).slice(0, 60);
    if (!passed && text != null && text !== '') {
      if (G.typed) ok = match(shown, clue);
      else { const i = Number(text); shown = c.ch && c.ch[i] != null ? c.ch[i] : ''; ok = shown !== '' && shown === clue.a; if (!ok && shown !== '') c.gone.push(i); }
    }
    c.tries.push({ id, text: shown, ok, pass: !!passed });
    if (ok) { G.sc[id] += amt; G.stats[id].ok++; if (G.mode === 'live') G.picker = id; return reveal(X); }
    if (!passed || c.bet) { G.stats[id].no++; if (G.pen && G.mode !== 'daily') G.sc[id] -= amt; }
    c.out.push(id);
    if (G.mode !== 'live' || c.bet || players(X).every(p => c.out.indexOf(p) >= 0)) return reveal(X);
    openBuzz(X, true);
  }
  function reveal(X) {
    const G = X.G, c = G.cur, clue = answerOf(X); G.ph = 'reveal'; c.a = clue.a; c.who = null;
    if (G.mode === 'daily') G.res.push(c.tries.length && c.tries[0].ok ? 1 : 0);
    else G.rounds[G.rd].taken[c.c * 5 + c.r] = 1;
    timer(X, 'reveal', G.mode === 'live' ? TIME.reveal : TIME.soloReveal);
  }
  function next(X) {
    const G = X.G;
    if (G.mode === 'daily') { G.k++; if (G.k >= 6) return over(X); return dailyClue(X); }
    toPick(X);
  }
  function dailyClue(X) {
    const G = X.G, clue = X.src.daily(G.day)[G.k], id = G.pl[0];
    G.cur = { c: 0, r: G.k, val: 200 * (G.k + 1), n: clue.n, q: clue.q, seq: G.k + 1, bet: false, amt: 0, who: id, out: [], tries: [], gone: [], a: null };
    G.ph = 'ans'; timer(X, 'ans', TIME.daily + readTime(clue.q));
  }
  /* a typed answer the computer turned down: the others decide */
  function challenge(X, id) {
    const G = X.G, c = G.cur; if (G.ph !== 'reveal' || !G.typed || G.vote || !c) return;
    const t = c.tries.find(t => t.id === id && !t.ok && !t.pass && t.text && !t.asked); if (!t) return;
    t.asked = true;
    if (G.mode !== 'live') { if (G.mode === 'solo') accept(X, t); return; }      // solo: honor system. daily: no second look.
    G.vote = { id, text: t.text, yes: [], no: [] }; timer(X, 'vote', TIME.vote);
  }
  function accept(X, t) { const G = X.G, c = G.cur, amt = c.bet ? c.amt : c.val; t.ok = true; t.over = true; G.sc[t.id] += amt + (G.pen ? amt : 0); G.stats[t.id].ok++; G.stats[t.id].no--; }
  function voters(X) { const G = X.G, L = players(X).filter(id => id !== G.vote.id); if (G.host && (!X.here || X.here.has(G.host))) L.push(G.host); return L; }
  function closeVote(X) {
    const G = X.G, v = G.vote, c = G.cur; v.done = true; v.ok = v.yes.length > 0 && v.yes.length >= v.no.length;
    if (v.ok) accept(X, c.tries.find(t => t.id === v.id && t.asked && !t.ok));
    timer(X, 'reveal', 3000);
  }

  /* ---------- the last clue: everyone bets in secret ---------- */
  function toFinal(X) {
    const G = X.G; if (G.finalId == null) return over(X);
    const f = X.src.final(G.finalId); if (!f || !f.q) return over(X);
    G.ph = 'fbet'; G.cur = null; G.vote = null; X.P = { bets: {}, ans: {} };
    G.fin = { n: f.n, q: null, ch: null, in: [], res: null, shown: 0, a: null };
    if (G.mode === 'live') timer(X, 'fbet', TIME.fbet); else G.t = null;
  }
  const finalMax = (G, id) => Math.max(G.sc[id] || 0, 1000);
  function finalClue(X) {
    const G = X.G, f = X.src.final(G.finalId); for (const id of G.pl) if (X.P.bets[id] == null) X.P.bets[id] = 0;
    G.ph = 'fclue'; G.fin.q = f.q; G.fin.in = []; if (!G.typed) G.fin.ch = choices(X, f); X.P.ans = {};
    timer(X, 'fclue', (G.typed ? TIME.fans : 25000) + readTime(f.q));
  }
  function finalReveal(X) {
    const G = X.G, f = X.src.final(G.finalId), order = G.pl.slice().sort((a, b) => G.sc[a] - G.sc[b]);
    G.fin.res = order.map(id => {
      const raw = X.P.ans[id]; let text = '', ok = false;
      if (raw != null) { if (G.typed) { text = String(raw).slice(0, 60); ok = match(text, f); } else { text = G.fin.ch[Number(raw)] || ''; ok = text === f.a; } }
      return { id, text, ok, bet: X.P.bets[id] || 0 };
    });
    G.fin.a = f.a; G.fin.shown = 0; G.ph = 'freveal'; timer(X, 'fstep', G.mode === 'live' ? TIME.fstep : 2500);
  }
  function finalStep(X) {
    const G = X.G, F = G.fin;
    if (F.shown < F.res.length) { const r = F.res[F.shown++]; G.sc[r.id] += r.ok ? r.bet : -r.bet; G.stats[r.id][r.ok ? 'ok' : 'no']++; timer(X, 'fstep', G.mode === 'live' ? TIME.fstep : 3500); }
    else over(X);
  }
  function over(X) {
    const G = X.G; G.ph = 'over'; G.t = null; G.cur = null; G.vote = null;
    let best = -Infinity; for (const id of G.pl) best = Math.max(best, G.sc[id]);
    G.win = G.pl.filter(id => G.sc[id] === best);
  }

  /* ---------- what players do ---------- */
  function input(X, id, kind, d) {
    const G = X.G, c = G.cur; d = d && typeof d === 'object' ? d : {};
    const before = JSON.stringify(G);
    if (kind === 'pick' && G.ph === 'pick' && id === G.picker) pick(X, d.c | 0, d.r | 0);
    else if (kind === 'bet' && G.ph === 'bet' && id === c.who) placeBet(X, d.n);
    else if (kind === 'buzz' && G.ph === 'buzz' && d.seq === c.seq && G.pl.indexOf(id) >= 0 && c.out.indexOf(id) < 0) {
      X.P.buzzes = X.P.buzzes || [];
      if (!X.P.buzzes.some(b => b.id === id)) { X.P.buzzes.push({ id, ms: Math.max(90, Math.min(TIME.buzz, Number(d.ms) || TIME.buzz)) }); if (X.P.gather == null) X.P.gather = TIME.gather; }
    }
    else if (kind === 'ans' && G.ph === 'ans' && id === c.who && d.seq === c.seq) judge(X, G.typed ? d.text : d.i, false);
    else if (kind === 'pass' && G.ph === 'ans' && id === c.who && G.mode !== 'live') judge(X, '', true);
    else if (kind === 'next' && G.ph === 'reveal' && G.mode !== 'live') next(X);
    else if (kind === 'challenge') challenge(X, id);
    else if (kind === 'vote' && G.vote && !G.vote.done && id !== G.vote.id && voters(X).indexOf(id) >= 0) {
      const v = G.vote; if (v.yes.indexOf(id) < 0 && v.no.indexOf(id) < 0) { (d.y ? v.yes : v.no).push(id); if (v.yes.length + v.no.length >= voters(X).length) closeVote(X); }
    }
    else if (kind === 'fbet' && G.ph === 'fbet' && G.pl.indexOf(id) >= 0 && X.P.bets && X.P.bets[id] == null) {
      X.P.bets[id] = Math.max(0, Math.min(finalMax(G, id), Math.round(Number(d.n) || 0))); G.fin.in.push(id);
      if (G.pl.every(p => X.P.bets[p] != null || (X.here && !X.here.has(p)))) finalClue(X);
    }
    else if (kind === 'fans' && G.ph === 'fclue' && G.pl.indexOf(id) >= 0 && X.P.ans && X.P.ans[id] == null) {
      X.P.ans[id] = G.typed ? String(d.text == null ? '' : d.text) : d.i | 0; G.fin.in.push(id);
      if (G.pl.every(p => X.P.ans[p] != null || (X.here && !X.here.has(p)))) finalReveal(X);
    }
    return bump(X, before);
  }
  /* time passes (the judge calls this a few times a second; solo stops calling it while paused) */
  function tick(X, ms) {
    const G = X.G, c = G.cur; if (!G.t && X.P.gather == null) return false;
    const before = JSON.stringify(G);
    if (X.P.gather != null && G.ph === 'buzz') {
      X.P.gather -= ms;
      if (X.P.gather <= 0) {
        const L = X.P.buzzes.slice().sort((a, b) => a.ms - b.ms), tie = L.filter(b => b.ms === L[0].ms), w = tie[Math.floor(rnd(G) * tie.length)];
        X.P.gather = null; X.P.buzzes = []; c.ms = w.ms; toAnswer(X, w.id, false); return bump(X, before);
      }
    }
    if (!G.t) return false;
    G.t.ms -= ms; if (G.t.ms > 0) return false;
    const k = G.t.k; G.t = null;
    if (k === 'pick') { const R = G.rounds[G.rd], open = []; R.taken.forEach((t, x) => { if (!t) open.push(x); }); const x = open[Math.floor(rnd(G) * open.length)]; pick(X, Math.floor(x / 5), x % 5); }
    else if (k === 'bet') placeBet(X, Math.min(c.val, betRange(G, c.who)[1]));
    else if (k === 'clue') openBuzz(X, false);
    else if (k === 'buzz') { if (X.P.gather == null) reveal(X); else G.t = { k: 'buzz', ms: 1, of: 1 }; }
    else if (k === 'ans') judge(X, '', G.mode !== 'live' && !c.bet ? true : false);
    else if (k === 'reveal') next(X);
    else if (k === 'vote') closeVote(X);
    else if (k === 'fbet') finalClue(X);
    else if (k === 'fclue') finalReveal(X);
    else if (k === 'fstep') finalStep(X);
    return bump(X, before);
  }
  function bump(X, before) { if (JSON.stringify(X.G) === before) return false; X.G.n++; return true; }
  /* the judge changed, or a game was loaded: secrets are gone, so start the current step again */
  function resume(X) {
    const G = X.G, c = G.cur; X.P = {};
    if (G.ph === 'buzz' || G.ph === 'clue') openBuzz(X, c.out.length > 0);
    else if (G.ph === 'fbet') { X.P = { bets: {}, ans: {} }; G.fin.in = []; if (G.mode === 'live') timer(X, 'fbet', TIME.fbet); }
    else if (G.ph === 'fclue') { X.P = { bets: {}, ans: {} }; for (const id of G.pl) X.P.bets[id] = 0; G.fin.in = []; timer(X, 'fclue', TIME.fans); G.fin.lost = true; }
    else if (G.ph === 'pick' && G.mode === 'live') timer(X, 'pick', TIME.pick);
    else if (G.t) G.t.ms = Math.max(G.t.ms, 3000);
    G.n++;
  }

  const BZ = { VALS, TIME, norm, match, deal, clash, newGame, ctx, input, tick, resume, betRange, finalMax, topVal, rnd, shuffle };
  if (typeof module !== 'undefined' && module.exports) module.exports = BZ; else root.BZ = BZ;
})(typeof window !== 'undefined' ? window : globalThis);
