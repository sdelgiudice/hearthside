'use strict';
/* ============ Game library ============
   Each game adds itself with games/<id>/entry.js (GAMES.push), loaded by index.html.
   tools/add_game.py wires that up; nothing to edit here. */
window.GAMES = [
];
/* Games still being made: their box sits on the shelf marked "coming soon" until the real one is installed. */
window.COMING = [
  { id: 'creatureco', name: 'Creature Co', tagline: 'Build the wildest zoo around: animals, elemental creatures and dinosaurs.', colors: ['#3f8f2f', '#0d1f12'] },
  { id: 'nibblenook', name: 'Nibble Nook', tagline: 'A cozy island where every nibble could be something rare.', colors: ['#5fb8cc', '#14324a'] },
];
/* Games you can play live together, for "Want to play?". drop: you can walk straight in. Otherwise the asker opens a match (how: where to find that)
   and the other person is taken to it. A new game says so itself with the same thing in its entry.js: live: { drop: true } or live: { how: '…' }. */
window.PLAYS = { nibblenook: { drop: true }, nogimmes: { how: 'Pick Head to Head, then Start a live match.' } };
function fmtTime(s) { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); }
