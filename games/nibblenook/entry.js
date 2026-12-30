/* Library card + leaderboards for Nibble Nook. The hub loads this file and adds it to the game list. */
GAMES.push({
  id: 'nibblenook',
  name: 'Nibble Nook',
  tagline: 'A cozy island where every nibble could be something rare. Fish, collect and show off with family.',
  url: 'games/nibblenook/index.html',
  colors: ['#5fb8cc', '#14324a'],           // card gradient: light, dark
  classes: { sea: 'Sea', pier: 'Pier', mouth: 'River Mouth', river: 'River', pond: 'Pond', cliff: 'Clifftop', lake: 'Mountain Lake', reef: 'Coral Cove', deep: 'Lighthouse', cave: 'Sea Cave' },
  diffs: [],
  boards: [
    { id: 'biggest', n: 'Biggest catch', fmt: v => Number(v) + ' cm' },
    { id: 'museum', n: 'Museum donations', fmt: v => Number(v) + ' species' },
    { id: 'caught', n: 'Fish caught', fmt: v => Number(v).toLocaleString() },
    { id: 'golden', n: 'Golden species', fmt: v => '✨ ' + Number(v) },
    { id: 'finds', n: 'Curiosities found', fmt: v => Number(v) + ' finds' },
    { id: 'charm', n: 'Coziest nook', fmt: v => Number(v).toLocaleString() + ' charm' },
    { id: 'famtank', n: 'Aquarium gifts', fmt: v => Number(v) + ' species' },
    { id: 'tw-' + Math.floor((Date.now() - 345600000) / 604800000), n: 'This week\'s tourney', fmt: v => Number(v) + ' cm' }
  ],
  summary(save) {
    if (!save || !save.stats) return null;
    return `${(save.museum || []).length} in the museum · ${save.stats.caught || 0} caught · 🐚 ${(save.shells || 0).toLocaleString()}`;
  }
});
