/* Library card + leaderboards for Nibble Nook. The hub loads this file and adds it to the game list. */
GAMES.push({
  id: 'nibblenook',
  name: 'Nibble Nook',
  tagline: 'A cozy island where every nibble could be something rare. Fish, collect and show off with family.',
  url: 'games/nibblenook/index.html',
  colors: ['#5fb8cc', '#14324a'],           // card gradient: light, dark
  classes: { sea: 'Sea', pier: 'Pier', mouth: 'River Mouth', river: 'River', pond: 'Pond', cliff: 'Clifftop', lake: 'Mountain Lake', reef: 'Coral Cove', deep: 'Lighthouse', cave: 'Sea Cave', open: 'Open Sea' },
  diffs: [],
  boards: [
    { id: 'biggest', n: 'Biggest catch', fmt: v => Number(v) + ' cm' },
    { id: 'museum', n: 'Museum donations', fmt: v => Number(v) + ' species' },
    { id: 'caught', n: 'Fish caught', fmt: v => Number(v).toLocaleString() },
    { id: 'golden', n: 'Golden species', fmt: v => '✨ ' + Number(v) },
    { id: 'finds', n: 'Curiosities found', fmt: v => Number(v) + ' finds' },
    { id: 'charm', n: 'Coziest nook', fmt: v => Number(v).toLocaleString() + ' charm' },
    { id: 'famtank', n: 'Aquarium gifts', fmt: v => Number(v) + ' species' },
    // angler rank: the names and points are a copy of RANKS in progress.js, keep the two in step
    { id: 'rank', n: 'Angler rank', fmt: v => { const R = [[0, 'Barefoot Beginner'], [30, 'Pond Dabbler'], [100, 'Minnow Minder'], [250, 'Reed Rambler'], [500, 'Brook Wanderer'], [900, 'Tide Watcher'], [1500, 'Pier Regular'], [2400, 'River Reader'], [3800, 'Reef Rover'], [5800, 'Lantern Angler'], [8500, 'Storm Caster'], [12500, 'Deepwater Hand'], [18000, 'Moonwood Master'], [27000, 'Keeper of the Cove'], [40000, 'Island Legend']]; let name = R[0][1]; for (const r of R) if (Number(v) >= r[0]) name = r[1]; return name + ' · ⭐ ' + Number(v).toLocaleString(); } },
    { id: 'fund', n: 'Given to the island', fmt: v => '🐚 ' + Number(v).toLocaleString() },
    { id: 'seals', n: 'Collector\'s seals', fmt: v => '🔖 ' + Number(v) },
    { id: 'tw-' + Math.floor((Date.now() - 345600000) / 604800000), n: 'This week\'s tourney', fmt: v => Number(v) + ' cm' }
  ],
  summary(save) {
    if (!save || !save.stats) return null;
    return `${(save.museum || []).length} in the museum · ${save.stats.caught || 0} caught · 🐚 ${(save.shells || 0).toLocaleString()}`;
  }
});
