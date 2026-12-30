'use strict';
/* ============ Game library ============
   To add a game later: put it in games/<id>/ and add an entry here. */
window.GAMES = [
  {
    id: 'wildheart',
    name: 'Wildheart',
    tagline: 'Descend through four cursed acts as a Druid, Barbarian, Rogue, Mage or Necromancer.',
    url: 'games/wildheart/index.html',
    colors: ['#7a2a10', '#1a0a04'],
    classes: { druid: 'Druid', barb: 'Barbarian', rogue: 'Rogue', mage: 'Mage', necro: 'Necromancer' },
    diffs: ['Normal', 'Veteran', 'Nightmare', 'Hell'],
    boards: [
      { id: 'deepest', n: 'Deepest floor', fmt: v => 'Floor ' + v },
      { id: 'deepest_hc', n: 'Hardcore', fmt: v => 'Floor ' + v },
      { id: 'level', n: 'Highest level', fmt: v => 'Level ' + v },
      { id: 'bosses', n: 'Bosses slain', fmt: v => v + ' bosses' },
      { id: 'act1', n: 'Act I speedrun', low: true, fmt: fmtTime },
      { id: 'act2', n: 'Act II speedrun', low: true, fmt: fmtTime },
      { id: 'act3', n: 'Act III speedrun', low: true, fmt: fmtTime },
      { id: 'act4', n: 'Act IV speedrun', low: true, fmt: fmtTime },
    ],
    // summary of a cloud save for the library card
    summary(save) {
      if (!save || !save.chars || !save.chars.length) return null;
      const c = save.chars.slice().sort((a, b) => (b.lvl - a.lvl) || ((b.deepest || 0) - (a.deepest || 0)))[0];
      return `${save.chars.length} hero${save.chars.length > 1 ? 'es' : ''} · best: ${c.name}, level ${c.lvl} ${this.classes[c.cls || 'druid'] || ''}, floor ${c.deepest || 0}`;
    }
  }
];
function fmtTime(s) { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); }
