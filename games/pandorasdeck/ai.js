'use strict';
/* ============ Pandora's Deck: computer players ============
   They never look at your hand or your secret pick: unknown cards are replaced by guesses before thinking.
   level 0 Relaxed: plays by feel, often not its best card. 1 Fair: thinks about this round. 2 Clever: imagines the rest of the match many times. */
(function (root) {
  const { BY, CARDS } = root.PD, PD = root.PD;
  const POOL = CARDS.map(c => c.id), R = Math.random;
  function guess(S, me) {          // a copy where everything hidden from `me` is made up
    const G = PD.clone(S), q = G.p[1 - me], p = G.p[me]; G.picks = [null, null]; G.seed = (R() * 2 ** 31) | 0;
    const fams = new Set(q.row.map(c => BY[c.id].fam)); fams.delete('any');
    const likely = fams.size ? POOL.filter(i => fams.has(BY[i].fam)) : POOL;
    const mk = c => { const L = R() < .65 ? likely : POOL; return { u: c.u, id: L[Math.floor(R() * L.length)] }; };
    q.hand = q.hand.map(mk); q.deck = q.deck.map(mk);
    p.deck = p.deck.slice(); for (let i = p.deck.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [p.deck[i], p.deck[j]] = [p.deck[j], p.deck[i]]; }
    return G;
  }
  const worth = (S, c) => S.plain ? BY[c.id].n : BY[c.id].w;
  function loose(S, side) {        // quick believable play used inside imagined games
    let b = null, bv = -1; for (const c of S.p[side].hand) { const v = worth(S, c) + R() * 2.5; if (v > bv) { bv = v; b = c; } } return b;
  }
  function settle(S) { while (S.choice) { const s = S.choice.side; PD.choose(S, s, drop(S, s)); } }
  function drop(S, side) { let b = null, bv = 99; for (const c of S.p[side].hand) { const v = worth(S, c); if (v < bv) { bv = v; b = c; } } return b.u; }
  function imagine(G0, me, u, o, whole) {   // same guessed cards for every option, so options are compared fairly
    const G = PD.clone(G0), start = G.round;
    PD.pick(G, me, u); PD.pick(G, 1 - me, o); settle(G);
    while (!G.over && (whole || G.round === start)) { const a = loose(G, 0), b = loose(G, 1); if (!a || !b) break; PD.pick(G, 0, a.u); PD.pick(G, 1, b.u); settle(G); }
    if (whole) return (G.winner === me ? 1 : G.winner == null ? .5 : 0) + .004 * (G.p[me].total - G.p[1 - me].total);
    const h = G.history[start - 1]; return (h[me] > h[1 - me] ? 1 : h[me] === h[1 - me] ? .8 : 0) + .01 * (h[me] - h[1 - me]) + (G.over ? 0 : .045 * (PD.score(G, me) - PD.score(G, 1 - me)) + .03 * G.p[me].hand.length);   // what stays on the table counts too
  }
  function choosePlay(S, me, level, tries) {
    const hand = S.p[me].hand; if (hand.length === 1) return hand[0].u;
    if (level === 0 && R() < .7) return hand[Math.floor(R() * hand.length)].u;
    const N = tries || (level === 0 ? 4 : level === 1 ? 14 : 160), ids = {}, opts = hand.filter(c => !ids[c.id] && (ids[c.id] = 1)), t = opts.map(() => 0);
    for (let i = 0; i < N; i++) { const G = guess(S, me), o = loose(G, 1 - me); if (!o) continue; opts.forEach((c, k) => { t[k] += imagine(G, me, c.u, o.u, level === 2); }); }
    return opts[t.indexOf(Math.max(...t))].u;
  }
  function autoDeck(own, lean, cap = 60) {   // "Build one for me": best legal deck from the cards you own
    const have = Object.entries(own).filter(([i, n]) => BY[i] && n > 0), str = {};
    for (const [i, n] of have) str[BY[i].fam] = (str[BY[i].fam] || 0) + BY[i].w * Math.min(2, n);
    const main = lean || Object.keys(str).filter(f => f !== 'any').sort((a, b) => str[b] - str[a])[0];
    const pool = have.flatMap(([i, n]) => Array(Math.min(2, n)).fill(i)).map(i => ({ i, v: BY[i].w - BY[i].n * .55 + (BY[i].fam === main ? 2.2 : BY[i].fam === 'any' ? .4 : 0) })).sort((a, b) => b.v - a.v).map(x => x.i);
    const d = pool.slice(0, 20), rest = pool.slice(20);
    for (let guard = 0; guard < 60 && PD.points(d) > cap; guard++) {   // swap the priciest cards for cheaper spares until it fits
      const hi = d.reduce((m, x, k) => BY[x].n > BY[d[m]].n ? k : m, 0), r = rest.map((x, k) => [BY[x].n, k]).sort((a, b) => a[0] - b[0])[0]; if (!r || r[0] >= BY[d[hi]].n) break;
      const out = d[hi]; d[hi] = rest.splice(r[1], 1)[0]; rest.push(out);
    }
    for (let guard = 0; guard < 40 && cap > 60; guard++) {            // points earned on the journey: trade weak cards up for stronger spares that now fit
      let best = null; const room = cap - PD.points(d);
      d.forEach((x, k) => rest.forEach((y, j) => { const gain = BY[y].w - BY[x].w; if (gain > 0 && BY[y].n - BY[x].n <= room && (!best || gain > best[2])) best = [k, j, gain]; }));
      if (!best) break; const out = d[best[0]]; d[best[0]] = rest.splice(best[1], 1)[0]; rest.push(out);
    }
    return d;
  }
  /* The deck builder's "Fix it for me": the fewest changes that make a deck legal. Takes out the biggest cards while it is over,
     then fills the gaps with the best cards you own that still leave room for the rest. Returns the new list (the old one is untouched). */
  function fixDeck(cards, own, cap = 60) {
    const d = cards.filter(i => BY[i]), n = i => d.filter(x => x === i).length, left = i => Math.min(2, own[i] || 0) - n(i), keep = c => c.w - c.n * .55;
    const dropBig = () => { let k = 0; d.forEach((x, j) => { const a = BY[x], b = BY[d[k]]; if (a.n > b.n || (a.n === b.n && a.w < b.w)) k = j; }); d.splice(k, 1); };
    for (let g = 0; g < 300; g++) {
      const extra = d.findIndex(i => n(i) > Math.min(2, own[i] || 0)); if (extra >= 0) { d.splice(extra, 1); continue; }
      if (d.length > 20) { let k = 0; d.forEach((x, j) => { if (keep(BY[x]) < keep(BY[d[k]])) k = j; }); d.splice(k, 1); continue; }
      if (PD.points(d) > cap) { dropBig(); continue; }
      if (d.length === 20) break;
      const need = 20 - d.length, room = cap - PD.points(d), pool = CARDS.filter(c => left(c.id) > 0), costs = pool.flatMap(c => Array(left(c.id)).fill(c.n)).sort((a, b) => a - b);
      if (costs.length < need) break;                                  // you do not own enough cards yet
      const fits = c => { const rest = costs.slice(); rest.splice(rest.indexOf(c.n), 1); return c.n + rest.slice(0, need - 1).reduce((a, b) => a + b, 0) <= room; };
      const pick = pool.filter(fits).sort((a, b) => (b.w - b.n * .2) - (a.w - a.n * .2))[0];
      if (pick) d.push(pick.id); else if (d.length) dropBig(); else break;
    }
    return d;
  }
  Object.assign(root.PD, { choosePlay, chooseDrop: drop, autoDeck, fixDeck });
})(typeof window === 'undefined' ? globalThis : window);
