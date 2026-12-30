'use strict';
/* ============ Game library ============
   Each game adds itself with games/<id>/entry.js (GAMES.push), loaded by index.html.
   tools/add_game.py wires that up; nothing to edit here. */
window.GAMES = [
];
/* Games still being made: their box sits on the shelf marked "coming soon" until the real one is installed. */
window.COMING = [
  { id: 'creatureco', name: 'Creature Co', tagline: 'Build the wildest zoo around: animals, elemental creatures and dinosaurs.' },
  { id: 'nibblenook', name: 'Nibble Nook', tagline: 'A cozy island where every nibble could be something rare.' },
];
function fmtTime(s) { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); }
