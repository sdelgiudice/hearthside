/* Library card + leaderboards for No Gimmes. The hub loads this file and adds it to the game list. */
GAMES.push({
  id: 'nogimmes',
  name: 'No Gimmes',
  tagline: 'Putt, bet and heckle your way across tiny toy worlds. Every last one has to drop.',
  url: 'games/nogimmes/index.html',
  colors: ['#3f9a5c', '#0c2a1a'],            // card gradient: light, dark
  classes: {},
  diffs: [],
  boards: [
    { id: 'c-club', n: 'Country Club', low: true, fmt: v => v + ' strokes' },
    { id: 'c-dino', n: 'Dinosaur Volcano', low: true, fmt: v => v + ' strokes' },
    { id: 'c-pines', n: 'Mountain Pines', low: true, fmt: v => v + ' strokes' },
    { id: 'c-park', n: 'Fall Parkland', low: true, fmt: v => v + ' strokes' },
    { id: 'c-house', n: 'Giant House', low: true, fmt: v => v + ' strokes' },
    { id: 'c-pirate', n: 'Pirate Cove', low: true, fmt: v => v + ' strokes' },
    { id: 'c-space', n: 'Outer Space', low: true, fmt: v => v + ' strokes' },
    { id: 'c-links', n: 'Seaside Links', low: true, fmt: v => v + ' strokes' },
    { id: 'c-canyon', n: 'Desert Canyon', low: true, fmt: v => v + ' strokes' },
    { id: 'c-island', n: 'Tropical Island', low: true, fmt: v => v + ' strokes' },
    { id: 'bankroll', n: 'Biggest bankroll', fmt: v => Number(v).toLocaleString() + ' chips' },
    { id: 'wins', n: 'Match wins', fmt: v => Number(v).toLocaleString() },
    { id: 'cups', n: 'Family Cups won', fmt: v => Number(v).toLocaleString() },
    { id: 'cardigan', n: "Champion's Cardigan", fmt: v => 'took it ' + new Date(v * 1000).toLocaleDateString() }   // the top row is wearing it
  ],
  summary(save) {
    const n = save && save.best && typeof save.best === 'object' ? Object.keys(save.best).length : 0, base = n ? `${n} of 90 holes played` : null;
    try {
      const me = window.Hub && Hub.me && Hub.me(); if (!me || !save) return base;
      const K = 'nogimmes-turns-' + me.id; let c = null; try { c = JSON.parse(localStorage.getItem(K)); } catch (e) {}
      if (!c || !(Date.now() - c.at < 60000)) {                 /* older than a minute: look again in the background, and redraw the room if it changed */
        const was = c ? c.n : save.turns || 0; try { localStorage.setItem(K, JSON.stringify({ n: was, at: Date.now() })); } catch (e) {}
        nogimmesTurns(save, me.id).then(t => { try { localStorage.setItem(K, JSON.stringify({ n: t, at: Date.now() })); } catch (e) {} if (t !== was && typeof render === 'function') try { render(); } catch (e) {} }).catch(() => {});
      }
      const t = c ? c.n : save.turns || 0; return t ? `Your turn in ${t} match${t === 1 ? '' : 'es'}` : base;
    } catch (e) { return base; }
  }
});
/* How many No Gimmes matches are waiting on this player right now: invitations, holes they can play, and requests to call
   a match off. A small copy of the rules in the game's match.js, so the hub can show it without loading the game.
   Everything in other players' rows is untrusted, so it is only ever counted, never shown. */
async function nogimmesTurns(save, me) {
  const rows = await Hub.board('nogimmes', 'm', false, 400), R = {}, mm = save.mm && typeof save.mm === 'object' ? save.mm : {}, now = Date.now(), WEEK = 7 * 864e5;
  for (const r of rows || []) { const m = r && r.meta; if (m && typeof m.id === 'string' && m.host && r.user_id !== me) (R[m.id] = R[m.id] || {})[r.user_id] = m; }
  let n = 0;
  for (const id of new Set(Object.keys(mm).concat(Object.keys(R)))) {
    try {
      const mine = mm[id], all = Object.assign({}, R[id]); if (mine) all[me] = mine;
      const base = Object.keys(all).map(u => all[u]).find(m => m.host && all[m.host.id] === m && Array.isArray(m.players)); if (!base || (mine && mine.out)) continue;
      const P = base.players.filter(p => p && !(all[p.id] && all[p.id].out)), people = P.filter(p => p.bot == null), joined = people.filter(p => all[p.id]);
      if (joined.length && joined.every(p => all[p.id].del)) continue;                       /* called off */
      if (!mine) { if (people.some(p => p.id === me)) n++; continue; }                        /* an invitation */
      const len = p => { const r = p.bot != null ? (base.bots || {})[p.id] : all[p.id]; return r && Array.isArray(r.sc) ? r.sc.length : 0; };
      const quiet = p => p.bot == null && now - ((all[p.id] || {}).ts || base.created || 0) > WEEK;
      const N = 9 * (base.cup && Array.isArray(base.cup.courses) ? base.cup.courses.length : 1), k = Array.isArray(mine.sc) ? mine.sc.length : 0;
      if (!mine.del && joined.some(p => p.id !== me && all[p.id].del) && P.some(p => len(p) < N && !quiet(p))) { n++; continue; }   /* someone asked to call it off */
      if (k < N && P.every(p => p.id === me || len(p) >= k || quiet(p))) n++;                 /* my hole to play */
    } catch (e) {}
  }
  return n;
}
