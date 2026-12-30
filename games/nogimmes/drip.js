'use strict';
/* ============ No Gimmes: the pro shop (drip) ============
   Everything is about the ball: paint, trim, pattern, trail, a topper that rides on it, the celebration when it drops, the aim arrow. Bought with chips, or earned by beating a tour rival.
   A price that is a number = chips. A price that is a world id = beat that world's rival. 'all' = beat all four.
   What you own is a set (save.own), and chips spent is worked out from it, so two devices can never disagree. */
const DRIP = {
  col: { white: 0, red: 0, blue: 0, green: 0, khaki: 0, navy: 0, yellow: 80, pink: 80, orange: 80, black: 80, purple: 80, lime: 80, teal: 80, gold: 1200 },
  bp: { plain: 0, stripe: 0, dots: 120, checker: 200, swirl: 200, stars: 350, flame: 500, argyle: 'pines' },
  bt: { none: 0, dust: 150, sparkle: 400, rainbow: 900, fire: 'club' },
  hat: { none: 0, cap: 100, visor: 120, bucket: 180, halo: 300, horns: 300, cowboy: 450, beanie: 'pines', tophat: 'park', crown: 'all' },
  fx: { pop: 0, confetti: 150, coins: 400, fireworks: 600, lava: 'dino' },
  ar: { classic: 0, neon: 120, gold: 300, rainbow: 500 }
};
const DSLOT = { bc: ['col', 'Ball color'], ba: ['col', 'Trim color'], bp: ['bp', 'Pattern'], bt: ['bt', 'Trail'], hat: ['hat', 'Topper'], fx: ['fx', 'When it drops'], ar: ['ar', 'Aim arrow'] };
const LOOK0 = { bc: 'white', ba: 'red', bp: 'stripe', bt: 'none', hat: 'none', fx: 'pop', ar: 'classic' };
/* someone else's look (live matches): untrusted, so every value must be one we know */
/* the look actually worn: whoever holds the Champion's Cardigan wears it over their own pattern, like it or not */
function myLook() { const L = Object.assign({}, save.look); if (save.card && save.card.id === meId().id) L.bp = 'cardigan'; return L; }
function cleanLook(o) { const L = {}; for (const s in DSLOT) L[s] = o && typeof o[s] === 'string' && o[s] in DRIP[DSLOT[s][0]] ? o[s] : LOOK0[s]; if (o && o.bp === 'cardigan') L.bp = 'cardigan'; return L; }
function owns(kind, v) { const c = DRIP[kind][v]; if (c === 0) return true; if (typeof c === 'string') return c === 'all' ? WORLDS.every(w => save.rv[w.id]) : !!save.rv[c]; return !!save.own[kind + ':' + v]; }
function spent() { let n = 0; for (const k in save.own) { const i = k.indexOf(':'), c = DRIP[k.slice(0, i)] && DRIP[k.slice(0, i)][k.slice(i + 1)]; if (typeof c === 'number') n += c; } return n; }
function fixLook() { const L = save.look = Object.assign({}, LOOK0, save.look); for (const s in DSLOT) if (!(L[s] in DRIP[DSLOT[s][0]]) || !owns(DSLOT[s][0], L[s])) L[s] = LOOK0[s]; return L; }
function showLocker() {
  screen = { k: 'locker' }; document.body.classList.add('peek'); const L = save.look, c = chips(); let h = '';
  for (const s in DSLOT) { const kind = DSLOT[s][0]; h += `<p class="dim">${DSLOT[s][1]}</p><div class="row">` + Object.keys(DRIP[kind]).map(v => { const cost = DRIP[kind][v], have = owns(kind, v), on = L[s] === v, lock = typeof cost === 'string' && !have;
      const sw = kind === 'col' ? `<i class="sw" style="background:${View.COL[v]}"></i>` : '', tag = on ? '' : have ? '' : lock ? `<small>${cost === 'all' ? 'Beat all four rivals' : 'Beat the ' + worldOf(cost).short + ' rival'}</small>` : `<small>${cost} chips</small>`;
      return `<button data-a="dset" data-v="${s}:${v}" class="${on ? 'lit' : ''}"${lock || (!have && cost > c) ? ' disabled' : ''}>${sw}${v[0].toUpperCase() + v.slice(1)}${tag}</button>`; }).join('') + '</div>'; }
  h += '<div class="row"><button class="primary" data-a="main">Done</button></div>';
  menu(h, `<b>Pro shop</b> · ${c.toLocaleString()} chips to spend`);
}
function dripAct(v) {
  const i = v.indexOf(':'), s = v.slice(0, i), val = v.slice(i + 1), kind = DSLOT[s] && DSLOT[s][0]; if (!kind || !(val in DRIP[kind])) return;
  if (!owns(kind, val)) { const cost = DRIP[kind][val]; if (typeof cost !== 'number' || cost > chips()) return; save.own[kind + ':' + val] = 1; Snd.good(0); }
  save.look[s] = val; View.setLook(myLook()); writeSave(); showLocker();
}
