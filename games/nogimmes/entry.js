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
    { id: 'c-club-a', n: 'Country Club · 18 holes', low: true, fmt: v => v + ' strokes' },
    { id: 'c-club', n: 'Country Club · front 9', low: true, fmt: v => v + ' strokes' },
    { id: 'c-club-b', n: 'Country Club · back 9', low: true, fmt: v => v + ' strokes' },
    { id: 'c-dino-a', n: 'Dinosaur Volcano · 18 holes', low: true, fmt: v => v + ' strokes' },
    { id: 'c-dino', n: 'Dinosaur Volcano · front 9', low: true, fmt: v => v + ' strokes' },
    { id: 'c-dino-b', n: 'Dinosaur Volcano · back 9', low: true, fmt: v => v + ' strokes' },
    { id: 'c-pines-a', n: 'Mountain Pines · 18 holes', low: true, fmt: v => v + ' strokes' },
    { id: 'c-pines', n: 'Mountain Pines · front 9', low: true, fmt: v => v + ' strokes' },
    { id: 'c-pines-b', n: 'Mountain Pines · back 9', low: true, fmt: v => v + ' strokes' },
    { id: 'c-park-a', n: 'Fall Parkland · 18 holes', low: true, fmt: v => v + ' strokes' },
    { id: 'c-park', n: 'Fall Parkland · front 9', low: true, fmt: v => v + ' strokes' },
    { id: 'c-park-b', n: 'Fall Parkland · back 9', low: true, fmt: v => v + ' strokes' },
    { id: 'c-house-a', n: 'Giant House · 18 holes', low: true, fmt: v => v + ' strokes' },
    { id: 'c-house', n: 'Giant House · front 9', low: true, fmt: v => v + ' strokes' },
    { id: 'c-house-b', n: 'Giant House · back 9', low: true, fmt: v => v + ' strokes' },
    { id: 'c-pirate-a', n: 'Pirate Cove · 18 holes', low: true, fmt: v => v + ' strokes' },
    { id: 'c-pirate', n: 'Pirate Cove · front 9', low: true, fmt: v => v + ' strokes' },
    { id: 'c-pirate-b', n: 'Pirate Cove · back 9', low: true, fmt: v => v + ' strokes' },
    { id: 'c-space-a', n: 'Outer Space · 18 holes', low: true, fmt: v => v + ' strokes' },
    { id: 'c-space', n: 'Outer Space · front 9', low: true, fmt: v => v + ' strokes' },
    { id: 'c-space-b', n: 'Outer Space · back 9', low: true, fmt: v => v + ' strokes' },
    { id: 'c-links-a', n: 'Seaside Links · 18 holes', low: true, fmt: v => v + ' strokes' },
    { id: 'c-links', n: 'Seaside Links · front 9', low: true, fmt: v => v + ' strokes' },
    { id: 'c-links-b', n: 'Seaside Links · back 9', low: true, fmt: v => v + ' strokes' },
    { id: 'c-canyon-a', n: 'Desert Canyon · 18 holes', low: true, fmt: v => v + ' strokes' },
    { id: 'c-canyon', n: 'Desert Canyon · front 9', low: true, fmt: v => v + ' strokes' },
    { id: 'c-canyon-b', n: 'Desert Canyon · back 9', low: true, fmt: v => v + ' strokes' },
    { id: 'c-island-a', n: 'Tropical Island · 18 holes', low: true, fmt: v => v + ' strokes' },
    { id: 'c-island', n: 'Tropical Island · front 9', low: true, fmt: v => v + ' strokes' },
    { id: 'c-island-b', n: 'Tropical Island · back 9', low: true, fmt: v => v + ' strokes' },
    { id: 'c-arcade-a', n: 'Neon Arcade · 18 holes', low: true, fmt: v => v + ' strokes' },
    { id: 'c-arcade', n: 'Neon Arcade · front 9', low: true, fmt: v => v + ' strokes' },
    { id: 'c-arcade-b', n: 'Neon Arcade · back 9', low: true, fmt: v => v + ' strokes' },
    { id: 'c-candy-a', n: 'Candy Factory · 18 holes', low: true, fmt: v => v + ' strokes' },
    { id: 'c-candy', n: 'Candy Factory · front 9', low: true, fmt: v => v + ' strokes' },
    { id: 'c-candy-b', n: 'Candy Factory · back 9', low: true, fmt: v => v + ' strokes' },
    { id: 'c-yeti-a', n: 'Yeti Peak · 18 holes', low: true, fmt: v => v + ' strokes' },
    { id: 'c-yeti', n: 'Yeti Peak · front 9', low: true, fmt: v => v + ' strokes' },
    { id: 'c-yeti-b', n: 'Yeti Peak · back 9', low: true, fmt: v => v + ' strokes' },
    { id: 'c-blossom-a', n: 'Cherry Blossom · 18 holes', low: true, fmt: v => v + ' strokes' },
    { id: 'c-blossom', n: 'Cherry Blossom · front 9', low: true, fmt: v => v + ' strokes' },
    { id: 'c-blossom-b', n: 'Cherry Blossom · back 9', low: true, fmt: v => v + ' strokes' },
    { id: 'c-aurora-a', n: 'Northern Lights · 18 holes', low: true, fmt: v => v + ' strokes' },
    { id: 'c-aurora', n: 'Northern Lights · front 9', low: true, fmt: v => v + ' strokes' },
    { id: 'c-aurora-b', n: 'Northern Lights · back 9', low: true, fmt: v => v + ' strokes' },
    { id: 'c-carnival-a', n: 'Midnight Carnival · 18 holes', low: true, fmt: v => v + ' strokes' },
    { id: 'c-carnival', n: 'Midnight Carnival · front 9', low: true, fmt: v => v + ' strokes' },
    { id: 'c-carnival-b', n: 'Midnight Carnival · back 9', low: true, fmt: v => v + ' strokes' },
    { id: 'c-manor-a', n: 'Haunted Manor · 18 holes', low: true, fmt: v => v + ' strokes' },
    { id: 'c-manor', n: 'Haunted Manor · front 9', low: true, fmt: v => v + ' strokes' },
    { id: 'c-manor-b', n: 'Haunted Manor · back 9', low: true, fmt: v => v + ' strokes' },
    { id: 'c-mine-a', n: 'Wild West Mine · 18 holes', low: true, fmt: v => v + ' strokes' },
    { id: 'c-mine', n: 'Wild West Mine · front 9', low: true, fmt: v => v + ' strokes' },
    { id: 'c-mine-b', n: 'Wild West Mine · back 9', low: true, fmt: v => v + ' strokes' },
    { id: 'c-robots-a', n: 'Robot Factory · 18 holes', low: true, fmt: v => v + ' strokes' },
    { id: 'c-robots', n: 'Robot Factory · front 9', low: true, fmt: v => v + ' strokes' },
    { id: 'c-robots-b', n: 'Robot Factory · back 9', low: true, fmt: v => v + ' strokes' },
    { id: 'c-rooftops-a', n: 'Rooftops · 18 holes', low: true, fmt: v => v + ' strokes' },
    { id: 'c-rooftops', n: 'Rooftops · front 9', low: true, fmt: v => v + ' strokes' },
    { id: 'c-rooftops-b', n: 'Rooftops · back 9', low: true, fmt: v => v + ' strokes' },
    { id: 'bankroll', n: 'Biggest bankroll', fmt: v => Number(v).toLocaleString() + ' chips' },
    { id: 'wins', n: 'Match wins', fmt: v => Number(v).toLocaleString() },
    { id: 'cups', n: 'Family Cups won', fmt: v => Number(v).toLocaleString() },
    { id: 'cardigan', n: "Champion's Cardigan", fmt: v => 'took it ' + new Date(v * 1000).toLocaleDateString() }   // the top row is wearing it
  ],
  summary(save) {
    const n = save && save.best && typeof save.best === 'object' ? Object.keys(save.best).length : 0, base = n ? `${n} of 180 holes played` : null;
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
      const base = Object.keys(all).map(u => all[u]).find(m => m.host && all[m.host.id] === m && Array.isArray(m.players)); if (!base || !base.full || (mine && mine.out)) continue;   /* only full-round matches exist now */
      const P = base.players.filter(p => p && !(all[p.id] && all[p.id].out)), people = P.filter(p => p.bot == null), joined = people.filter(p => all[p.id]);
      if (joined.length && joined.every(p => all[p.id].del)) continue;                       /* called off */
      if (base.tn && now > (base.created || 0) + (base.days || 0) * 864e5) continue;          /* a tournament past its closing time */
      if (!mine) { if (people.some(p => p.id === me)) n++; continue; }                        /* an invitation */
      const len = p => { const r = p.bot != null ? (base.bots || {})[p.id] : all[p.id]; return r && Array.isArray(r.sc) ? r.sc.length : 0; };
      const quiet = p => p.bot == null && now - ((all[p.id] || {}).ts || base.created || 0) > WEEK;
      const TN = { gopher: 27, timber: 27, brawl: 27, marathon: 36, grand: 72 }[base.tn]; if (TN && now > (base.created || 0) + (base.days || 0) * 864e5) continue;   /* a tournament past its closing time */
      const N = TN ? TN : base.cup && Array.isArray(base.cup.courses) ? 9 * base.cup.courses.length : base.span === 'a' ? 18 : 9, k = Array.isArray(mine.sc) ? mine.sc.length : 0;
      if (!mine.del && joined.some(p => p.id !== me && all[p.id].del) && P.some(p => len(p) < N && !quiet(p))) { n++; continue; }   /* someone asked to call it off */
      /* match play is over once nobody can catch the leader (same rule as settle() in match.js) */
      let over = false; if (base.fmt === 'match' && P.length > 1) { const sc = p => { const r = p.bot != null ? (base.bots || {})[p.id] : all[p.id]; return r && Array.isArray(r.sc) ? r.sc : []; }, up = Math.min.apply(null, P.map(p => quiet(p) ? N : len(p))), pts = P.map(() => 0);
        for (let i = 0; i < Math.min(up, N - 1) && !over; i++) { let lo = 99, who = -1, tie = false; P.forEach((p, j) => { const s = sc(p)[i] || 8; if (s < lo) { lo = s; who = j; tie = false; } else if (s === lo) tie = true; }); if (!tie) pts[who]++; const o = pts.slice().sort((a, b) => b - a); if (o[0] - o[1] > N - 1 - i) over = true; } }
      if (k < N && !over) n++;                                                               /* my round to play or finish */
    } catch (e) {}
  }
  return n;
}
