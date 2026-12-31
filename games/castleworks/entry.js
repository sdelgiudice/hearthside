/* Library card + leaderboards for Castleworks. The hub loads this file and adds it to the game list. */
GAMES.push({
  id: 'castleworks',
  name: 'Castleworks',
  tagline: 'Feed your people, build your walls, and find out if they hold.',
  url: 'games/castleworks/index.html',
  colors: ['#5a6a34', '#140e07'],
  classes: {},
  diffs: [],
  boards: [
    { id: 'castle', n: 'Biggest castle now', fmt: v => Number(v) + ' people' },
    { id: 'stars', n: 'Trail stars', fmt: v => Number(v) + ' of 18' },
    { id: 'hoarder', n: 'Fastest win over Oswin', low: true, fmt: v => Number(v).toFixed(1) + ' months' }
  ],
  summary(save) {
    if (!save) return null; const n = Object.keys(save.stars || {}).length, f = save.free && save.free.S;
    const r = ['Homestead', 'Hamlet', 'Village', 'Walled Village', 'Market Town', 'Garrison Town', 'Great Castle', 'Pride of the Valley'];
    return [f ? r[f.rank] || null : null, n ? n + ' of 6 missions won' : null].filter(Boolean).join(' · ') || null;
  }
});
