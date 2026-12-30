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
    { id: 'bankroll', n: 'Biggest bankroll', fmt: v => Number(v).toLocaleString() + ' chips' },
    { id: 'wins', n: 'Match wins', fmt: v => Number(v).toLocaleString() },
    { id: 'cups', n: 'Family Cups won', fmt: v => Number(v).toLocaleString() },
    { id: 'cardigan', n: "Champion's Cardigan", fmt: v => 'took it ' + new Date(v * 1000).toLocaleDateString() }   // the top row is wearing it
  ],
  summary(save) { if (save && save.turns) return `Your turn in ${save.turns} match${save.turns === 1 ? '' : 'es'}`; const n = save && save.best && typeof save.best === 'object' ? Object.keys(save.best).length : 0; return n ? `${n} of 36 holes played` : null; }
});
