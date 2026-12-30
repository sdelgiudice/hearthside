/* Library card + leaderboards for Creature Co. The hub loads this file and adds it to the game list. */
GAMES.push({
  id: 'creatureco',
  name: 'Creature Co',
  tagline: 'Build the wildest zoo around: animals, elemental creatures and dinosaurs.',
  url: 'games/creatureco/index.html',
  colors: ['#3f8f2f', '#0d1f12'],             // card gradient: light, dark
  classes: { campaign: 'Campaign', freeform: 'Freeform' },
  diffs: ['Classic', 'Hardcore'],
  boards: [
    { id: 'rating', n: 'Zoo rating', fmt: v => (v / 10).toFixed(1) + '★' },     // posted as stars × 10
    { id: 'value', n: 'Zoo value', fmt: v => '$' + Number(v).toLocaleString() },
    { id: 'zoodex', n: 'Zoodex', fmt: v => v + ' species' },
    { id: 'medals', n: 'Campaign medals', fmt: v => v + ' medals' },
  ],
  summary(save) {
    if (!save || !Array.isArray(save.parks) || !save.parks.length) return null;
    const p = save.parks.slice().sort((a, b) => (b.saved || 0) - (a.saved || 0))[0];
    return `${save.parks.length} park${save.parks.length > 1 ? 's' : ''} · latest: ${p.name}, day ${p.day}`;
  }
});
