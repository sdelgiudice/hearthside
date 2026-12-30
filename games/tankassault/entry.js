/* Library card + leaderboards for Tank Assault. The hub loads this file and adds it to the game list. */
GAMES.push({
  id: 'tankassault',
  name: 'Tank Assault',
  tagline: 'Dig in on the ridge, lob shells at the enemy waves, and command real tanks from 1917 to today.',
  url: 'games/tankassault/index.html',
  colors: ['#6b7a3a', '#14160c'],            // card gradient: light, dark
  classes: {},
  diffs: [],
  boards: [
    { id: 'wk' + Math.floor((Date.now() - 345600000) / 604800000), n: 'This week\'s battle', fmt: v => Number(v).toLocaleString() },   // a new board every Monday
    { id: 'stars', n: 'Campaign stars', fmt: v => '★ ' + Number(v) },
    { id: 'kills', n: 'Tanks destroyed', fmt: v => Number(v).toLocaleString() }
  ],
  summary(save) {
    if (!save || !save.v) return null;
    const m = save.missions || {}, stars = Object.keys(m).reduce((n, k) => n + (m[k].s || 0), 0);
    return `★ ${stars} of 60 · ${(save.kills || 0).toLocaleString()} destroyed`;
  }
});
