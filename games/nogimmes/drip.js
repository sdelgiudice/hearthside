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
function owns(kind, v) { const c = DRIP[kind][v]; if (c === 0) return true; if (typeof c === 'string') return c === 'all' ? WORLDS.slice(0, 10).every(w => save.rv[w.id]) : !!save.rv[c]; return !!save.own[kind + ':' + v]; }
function spent() { let n = 0; for (const k in save.own) { const i = k.indexOf(':'), c = DRIP[k.slice(0, i)] && DRIP[k.slice(0, i)][k.slice(i + 1)]; if (typeof c === 'number') n += c; } return n; }
function fixLook() { const L = save.look = Object.assign({}, LOOK0, save.look); for (const s in DSLOT) if (!(L[s] in DRIP[DSLOT[s][0]]) || !owns(DSLOT[s][0], L[s])) L[s] = LOOK0[s]; return L; }
/* Loan chips are for betting, not shopping: what you can spend here leaves them out. */
const shopChips = () => chips() - LOAN * (save.loans || 0);
let TRY = null;                                                // an item being tried on before buying: {s: slot, val}
function dripLeave() { if (TRY) { TRY = null; View.setLook(myLook()); } }
const nice = v => v[0].toUpperCase() + v.slice(1);
function showLocker() {
  screen = { k: 'locker' }; document.body.classList.add('peek'); View.cam.shop = 1;
  if (S.mode === 'menu' && (S.sim.result === 'holed' || !S.sim.b.rest)) { S.sim = Sim.create(S.hole, S.hole.tee.x, S.hole.tee.z); View.resetBall(); }   /* the ball on show sits on the tee, not down the cup */
  const L = save.look, c = shopChips(); let h = '';
  if (TRY) { const cost = DRIP[DSLOT[TRY.s][0]][TRY.val]; h += `<div class="buy"><b>Trying on: ${nice(TRY.val)} ${DSLOT[TRY.s][1].toLowerCase()}</b><div class="row"><button class="primary" data-a="dbuy">Buy for ${cost} chips</button><button data-a="dno">Put it back</button></div></div>`; }
  for (const s in DSLOT) { const kind = DSLOT[s][0]; h += `<p class="dim">${DSLOT[s][1]}</p><div class="row">` + Object.keys(DRIP[kind]).map(v => { const cost = DRIP[kind][v], have = owns(kind, v), on = TRY && TRY.s === s ? TRY.val === v : L[s] === v, lock = typeof cost === 'string' && !have;
      const sw = kind === 'col' ? `<i class="sw" style="background:${View.COL[v]}"></i>` : '', tag = have ? '' : lock ? `<small>${cost === 'all' ? 'Beat the first ten rivals' : 'Beat the ' + worldOf(cost).short + ' rival'}</small>` : `<small>${cost} chips</small>`;
      return `<button data-a="dset" data-v="${s}:${v}" class="${on ? 'lit' : ''}"${lock || (!have && cost > c) ? ' disabled' : ''}>${sw}${nice(v)}${tag}</button>`; }).join('') + '</div>'; }
  h += '<div class="row"><button class="primary" data-a="main">Done</button></div>';
  menu(h, `<b>Pro shop</b> · ${Math.max(0, c).toLocaleString()} chips to spend` + (save.loans ? ' · loan chips cannot be spent here' : ''));
}
function dripAct(v) {
  if (v === 'buy') { if (!TRY) return; const kind = DSLOT[TRY.s][0], cost = DRIP[kind][TRY.val]; if (typeof cost !== 'number' || cost > shopChips()) return; save.own[kind + ':' + TRY.val] = 1; save.look[TRY.s] = TRY.val; TRY = null; Snd.good(0); View.setLook(myLook()); writeSave(); return showLocker(); }
  if (v === 'no') { dripLeave(); return showLocker(); }
  const i = v.indexOf(':'), s = v.slice(0, i), val = v.slice(i + 1), kind = DSLOT[s] && DSLOT[s][0]; if (!kind || !(val in DRIP[kind])) return;
  if (!owns(kind, val)) { const cost = DRIP[kind][val]; if (typeof cost !== 'number' || cost > shopChips()) return; TRY = { s, val }; const P = myLook(); P[s] = val; View.setLook(P); return showLocker(); }   // not owned: try it on first, buying is a second tap
  TRY = null; save.look[s] = val; View.setLook(myLook()); writeSave(); showLocker();
}
