'use strict';
/* ============ Game library ============
   Each game adds itself with games/<id>/entry.js (GAMES.push), loaded by index.html.
   tools/add_game.py wires that up; nothing to edit here. */
window.GAMES = [
];
function fmtTime(s) { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); }
