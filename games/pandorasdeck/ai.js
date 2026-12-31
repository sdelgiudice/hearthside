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
  function autoDeck(own, lean) {   // "Build one for me": best legal deck from the cards you own
    const have = Object.entries(own).filter(([i, n]) => BY[i] && n > 0), str = {};
    for (const [i, n] of have) str[BY[i].fam] = (str[BY[i].fam] || 0) + BY[i].w * Math.min(2, n);
    const main = lean || Object.keys(str).filter(f => f !== 'any').sort((a, b) => str[b] - str[a])[0];
    const pool = have.flatMap(([i, n]) => Array(Math.min(2, n)).fill(i)).map(i => ({ i, v: BY[i].w - BY[i].n * .55 + (BY[i].fam === main ? 2.2 : BY[i].fam === 'any' ? .4 : 0) })).sort((a, b) => b.v - a.v).map(x => x.i);
    const d = pool.slice(0, 20), rest = pool.slice(20);
    for (let guard = 0; guard < 60 && PD.points(d) > 60; guard++) {   // swap the priciest cards for cheaper spares until it fits
      const hi = d.reduce((m, x, k) => BY[x].n > BY[d[m]].n ? k : m, 0), r = rest.map((x, k) => [BY[x].n, k]).sort((a, b) => a[0] - b[0])[0]; if (!r || r[0] >= BY[d[hi]].n) break;
      const out = d[hi]; d[hi] = rest.splice(r[1], 1)[0]; rest.push(out);
    }
    return d;
  }
  Object.assign(root.PD, { choosePlay, chooseDrop: drop, autoDeck });
})(typeof window === 'undefined' ? globalThis : window);
