'use strict';
/* ============ Pandora's Deck: screens and input ============
   The rules live in rules.js; this file draws the match state, plays back what happened, and runs menus, lessons and decks. */
const $ = id => document.getElementById(id), { BY, CARDS, FAMS, RIVALS, WORDS, LIMIT, LANDS, FOES, LORE } = PD;
const esc = s => String(s).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const wait = ms => new Promise(r => setTimeout(r, ms));
const LEVELS = ['Relaxed', 'Fair', 'Clever'], rivalOf = id => RIVALS.find(r => r.id === id) || FOES[id];
const lc = n => n.replace(/^The /, 'the ');
const faceOf = r => r.card ? PD.art(r.card).replace('viewBox="0 0 100 124"', 'viewBox="12 6 76 76"') : PD.face(r.id);   // journey opponents are cards: their portrait is the card's picture

/* ---------- save ---------- */
const LOCAL_KEY = 'pandorasdeck-save';
let save = { v: 1, learned: 0, skipped: false, started: false, coll: {}, decks: [], gone: [], active: null, wins: {}, clever: {}, camp: {}, seen: {}, level: 0, mute: false, run: null, runAt: 0 };
function writeSave() {
  if (G.S) { save.run = G.S.over ? null : { S: G.S, mode: G.mode }; save.runAt = Date.now(); }
  if (window.ONLINE) ONLINE.save(save); else try { localStorage.setItem(LOCAL_KEY, JSON.stringify(save)); } catch (e) {}
}
const status = s => { if (window.ONLINE) ONLINE.setStatus("Pandora's Deck · " + s); };
const free = () => save.skipped || save.learned >= 3 || /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && /[?&]preview=all\b/.test(location.search);              // decks and free matches are open
const met = r => save.skipped || RIVALS.indexOf(r) < save.learned;
const activeDeck = () => save.decks.find(d => d.id === save.active) || save.decks[0];
/* the journey: lessons first, then each land opens when the guardian before it is beaten */
/* Preview: on this computer only, adding ?preview=all to the address opens every land so the owner can look around. It never works on the family site. */
const PREVIEW = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && /[?&]preview=all\b/.test(location.search);
const openingDone = () => PREVIEW || save.skipped || save.learned >= 6;
const landOpen = k => PREVIEW || (k === 0 ? openingDone() : !!save.camp[LANDS[k - 1].boss.id]);
const stopOpen = f => PREVIEW || (landOpen(f.k) && (f.j === 0 || !!save.camp[LANDS[f.k].all[f.j - 1].id]));
const nextStop = () => { for (const l of LANDS) for (const f of l.all) if (!save.camp[f.id]) return stopOpen(f) ? f : null; return null; };
/* Deck points: 60 to start, and 2 more for every land guardian you have beaten, so the deck grows with the journey (70 at the end). */
const cap = () => LIMIT.points + 2 * LANDS.filter((l, k) => LANDS[k + 1] && save.camp[l.boss.id]).length;
const known = c => !!save.coll[c.id] || Object.values(FOES).some(f => f.card === c.id && save.camp[f.id]);
const newId = () => Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36);
function giveStarter() {
  if (save.started) return; save.started = true;
  for (const i of PD.STARTER) save.coll[i] = Math.min(2, (save.coll[i] || 0) + 1);
  const d = { id: newId(), name: 'Starter deck', cards: PD.STARTER.slice(), at: Date.now() }; save.decks.push(d); save.active = d.id;
}

/* ---------- sound: a few soft tones, off with one switch ---------- */
let AC = null;
function tone(f, t = .12, v = .05, type = 'triangle', d = 0) {
  if (save.mute) return; try { AC = AC || PD.music.ctx(); if (AC.state === 'suspended') AC.resume(); const o = AC.createOscillator(), g = AC.createGain(), n = AC.currentTime + d; o.type = type; o.frequency.setValueAtTime(f, n); g.gain.setValueAtTime(0, n); g.gain.linearRampToValueAtTime(v, n + .01); g.gain.exponentialRampToValueAtTime(.0001, n + t); o.connect(g).connect(AC.destination); o.start(n); o.stop(n + t + .02); } catch (e) {}
}
const SND = { reveal: () => { tone(240, .08); tone(330, .1, .05, 'triangle', .06); }, flip: () => { tone(300, .1, .06); tone(170, .2, .06, 'triangle', .08); }, up: () => { tone(520, .1, .04); tone(700, .14, .04, 'triangle', .07); }, down: () => tone(200, .18, .05), draw: () => tone(420, .07, .03), hold: () => tone(140, .15, .06, 'square'), place: () => { tone(260, .3, .04, 'sine'); tone(390, .4, .04, 'sine', .1); }, tap: () => tone(480, .04, .02), win: () => [392, 494, 587, 784].forEach((f, i) => tone(f, .3, .05, 'triangle', i * .11)), lose: () => [330, 277, 220].forEach((f, i) => tone(f, .3, .04, 'triangle', i * .14)) };
SND.swap = SND.echo = SND.up;
/* music (music.js): the game's own tune on the menus, each land's tune on the journey, and a bigger version for its guardian */
const tune = k => { try { PD.music.play(k); } catch (e) {} };
const tuneFor = m => { const f = m.kind === 'stop' && FOES[m.who]; return f ? f.land + (f.boss ? '!' : '') : m.kind === 'rival' ? 'free' : 'home'; };
const musicBtn = b => { if (save.music !== false && PD.music.fresh) return;   /* the first tap of a visit starts the music; don't let that same tap switch it off */
  save.music = save.music === false; PD.music.set(save.music); writeSave(); b.textContent = 'Music: ' + (save.music ? 'on' : 'off'); };

/* ---------- cards ---------- */
const uri = {}, img = (k, svg) => uri[k] || (uri[k] = 'data:image/svg+xml,' + encodeURIComponent(svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')));
const KW = {
  stay: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="11.500" fill="#f6ecd6"/><path d="M12 20C5 15 5 8 12 3C19 8 19 15 12 20Z" fill="#3f8a45"/><path d="M12 20V8" stroke="#f6ecd6" stroke-width="1.600"/></svg>',
  steadfast: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="11.500" fill="#f6ecd6"/><path d="M12 3.500L19 6V12C19 16 16 19 12 20.500C8 19 5 16 5 12V6Z" fill="#3d5f86"/><path d="M12 3.500V20.500C16 19 19 16 19 12V6Z" fill="#274260"/></svg>'
};
const STAR = '<svg viewBox="0 0 24 24"><path d="M12 2l3 6.600 7 .8-5.200 4.800 1.400 7-6.200-3.500-6.200 3.500 1.400-7L2 9.400l7-.8z" fill="#e8b954"/></svg>';
function card(id, o = {}) {
  if (o.back || o.up === false) return `<button class="c back${o.cls || ''}" ${o.u ? `data-u="${o.u}"` : 'tabindex="-1"'} aria-label="${o.up === false ? esc(BY[id].name) + ', flipped' : 'Face-down card'}"><img alt="" src="${img('back', PD.BACK)}"></button>`;
  const d = BY[id], v = o.v != null ? o.v : d.n, k = [];
  if (!o.plain) { if ((d.stay || o.stay) && !o.cut) k.push(KW.stay); if (d.steadfast || o.guard) k.push(KW.steadfast); }
  return `<button class="c f-${d.fam}${o.cls || ''}" ${o.u ? `data-u="${o.u}"` : ''} ${o.id ? `data-id="${id}"` : ''} aria-label="${esc(d.name)}, ${v}"><img alt="" src="${img(id, PD.art(id))}"><span class="nm">${esc(d.name)}</span><b class="n${v > d.n ? ' hi' : v < d.n ? ' lo' : ''}">${v}</b>${k.length ? `<span class="kw">${k.join('')}</span>` : ''}</button>`;
}
const words = d => { const t = d.text, out = []; for (const w of ['Arrive', 'Stay', 'Steadfast', 'Place']) if (t.includes(w)) out.push(w); if (/flip/i.test(t)) out.push('flip'); if (t.includes('opposite')) out.push('opposite'); return out; };
const rich = t => esc(t).replace(/\b(Arrive|Stay|Steadfast|Place|flipped|flip|opposite)\b/g, '<u>$1</u>');

/* ---------- overlay + coach ---------- */
function overlay(html, on = {}) { const o = $('ov'); o.innerHTML = `<div class="box">${html}</div>`; o.classList.add('on'); o.scrollTop = 0; for (const k in on) for (const b of o.querySelectorAll('[data-k="' + k + '"]')) b.onclick = () => { SND.tap(); on[k](b); }; }
function closeOv() { $('ov').classList.remove('on'); $('ov').innerHTML = ''; }
let coachDone = null;
function coach(tips) {             // Pandora speaks: one bubble at a time, pointing at something if asked
  if (coachDone) coachDone();
  return new Promise(res => {
    let i = 0; const el = $('coach'), b = el.querySelector('.bub'), sp = $('spot');
    const end = () => { el.hidden = true; coachDone = null; coachPlace = null; res(); };
    const place = () => {
      const t = tips[i] && tips[i][1] && document.querySelector(tips[i][1]), r = t && t.getBoundingClientRect();
      if (r && r.width) { Object.assign(sp.style, { left: r.left - 5 + 'px', top: r.top - 5 + 'px', width: r.width + 10 + 'px', height: r.height + 10 + 'px', outlineWidth: '3px' }); }
      else Object.assign(sp.style, { left: '50%', top: '-20px', width: 0, height: 0, outlineWidth: 0 });
      const H = innerHeight, bh = b.offsetHeight, insT = $('safe').offsetHeight ? parseFloat(getComputedStyle($('safe')).paddingTop) : 0;
      let y = (H - bh) / 2; if (r && r.width) { const above = r.top - 16 - bh, below = r.bottom + 16; y = above > insT + 8 ? above : below + bh < H - 8 ? below : Math.max(8 + insT, Math.min(H - bh - 8, above)); }
      b.style.top = Math.max(8, y) + 'px';
    };
    const show = () => { b.querySelector('p').textContent = tips[i][0]; b.querySelector('button').textContent = i < tips.length - 1 ? 'Next' : 'Got it'; place(); };
    b.querySelector('.pf').innerHTML = PD.face('pandora'); el.hidden = false; coachDone = end; coachPlace = place;
    b.querySelector('button').onclick = e => { e.stopPropagation(); SND.tap(); if (++i < tips.length) show(); else end(); };
    show();
  });
}
let coachPlace = null;

/* ================= the match ================= */
const G = { S: null, view: null, mode: null, sel: null, busy: false, paused: false, msg: '', fx: null, run: 0, tips: {}, fast: false };
const lesson = () => G.mode && G.mode.kind === 'lesson' ? rivalOf(G.mode.who).lesson : null;
function startMatch(mode) {
  const r = rivalOf(mode.who), L = mode.kind === 'lesson' ? r.lesson : null;
  G.mode = mode; G.tips = {};
  G.S = L ? PD.newMatch({ decks: [L.mine, L.theirs], stack: [L.my, L.their], first: L.first, plain: L.plain, rounds: L.rounds }) : PD.newMatch({ decks: [activeDeck().cards, r.deck], mods: mode.kind === 'stop' ? r.mods : null });
  enterTable(`${r.name}: “${r.hi}”`);
}
function resumeMatch() { G.mode = save.run.mode; G.S = save.run.S; G.tips = {}; enterTable('Welcome back.'); }
function enterTable(msg) {
  closeOv(); $('screen').innerHTML = ''; $('screen').hidden = true; $('table').hidden = false; layout();
  Object.assign(G, { view: G.S, sel: null, busy: false, paused: false, msg, fx: null }); G.run++; tune(tuneFor(G.mode)); setField(true);
  status((G.mode.kind === 'lesson' ? 'lesson with ' : G.mode.kind === 'stop' ? 'on the journey, facing ' : 'playing ') + rivalOf(G.mode.who).name); writeSave(); draw(); beginTurn();
}
async function beginTurn() {       // the rival commits in secret first, then you choose
  const S = G.S, run = G.run; G.busy = true; G.sel = null; draw();
  if (S.choice) { if (S.choice.side === 1) { const st = []; PD.choose(S, 1, PD.chooseDrop(S, 1), st); writeSave(); return playback(st); } G.busy = false; G.msg = 'Choose a card to put under your deck.'; return draw(); }
  if (S.picks[1] == null) { await wait(350); if (run !== G.run) return; PD.pick(S, 1, PD.choosePlay(S, 1, G.mode.kind === 'lesson' ? 0 : G.mode.level)); writeSave(); }
  const L = lesson(), k = `r${S.round}t${S.turn}`; draw();
  if (L) await tip(k); if (run !== G.run) return;
  G.busy = false; draw();
}
async function tip(k) { const L = lesson(); if (!L || !L.tips[k] || G.tips[k]) return; G.tips[k] = 1; await coach(L.tips[k]); }
function playCard() {
  const S = G.S, u = G.sel; if (G.busy || u == null || S.over) return; const st = [];
  if (S.choice) { if (!PD.choose(S, 0, u, st)) return; } else if (!PD.pick(S, 0, u, st)) return;
  G.sel = null; G.msg = ''; writeSave(); playback(st);
}
async function playback(steps) {   // the result is already saved; this only shows it, one step at a time
  const run = G.run; G.busy = true; G.fast = false;
  for (const s of steps) {
    G.view = s.S; G.fx = s; if (s.msg) G.msg = s.msg; (SND[s.kind] || (() => {}))();
    if (s.kind === 'round') (s.S.history.at(-1)[0] >= s.S.history.at(-1)[1] ? SND.up : SND.down)();
    draw(); const t = { reveal: 850, turn: 60, round: 1700, over: 60, newround: 900 }[s.kind] || 1150;
    await linger(t); if (run !== G.run) return; await tip(s.kind); if (run !== G.run) return;
  }
  G.view = G.S; G.fx = null; draw();
  if (G.S.over) return finish(); beginTurn();
}
let hurry = null;
function linger(t) { return new Promise(r => { const go = () => { clearTimeout(k); hurry = null; if (G.paused) { resumeWait = r; return; } r(); }, k = setTimeout(go, t); hurry = go; }); }
let resumeWait = null;

function finish() {
  const S = G.S, r = rivalOf(G.mode.who), L = lesson(), stop = G.mode.kind === 'stop', won = S.winner === 0, i = RIVALS.indexOf(r), land = stop && LANDS[r.k];
  let prize = null, rare = false, grad = false, opened = false, firstStop = false;
  G.busy = true; const first = L && i === save.learned && won;
  const lacks = c => (save.coll[c] || 0) < 2, any = a => a.length ? a[Math.floor(Math.random() * a.length)] : null, found = () => CARDS.filter(c => save.coll[c.id]).length;
  if (won) {
    if (stop) { firstStop = !save.camp[r.id]; save.camp[r.id] = (save.camp[r.id] || 0) + 1; if (firstStop) prize = r.boss && lacks(r.card) ? r.card : any(r.deck.filter(lacks)); }   // a journey stop pays once; after that the rival is in free play
    else if (!L || first) {
      const rc = !L && G.mode.level > 0 && CARDS.find(c => c.from === r.id);                    // a friend's rare prize: Fair or Clever only
      if (rc && lacks(rc.id) && Math.random() < (G.mode.level === 2 ? .5 : .25)) { prize = rc.id; rare = true; }
      else prize = any(r.deck.filter(lacks)) || any(CARDS.filter(c => !c.from && lacks(c.id)).map(c => c.id));
    }
    if (first) { save.learned++; if (save.learned === 3) { opened = !save.started; giveStarter(); } if (save.learned === 6) grad = true; }
    const before = found();
    if (prize) save.coll[prize] = Math.min(2, (save.coll[prize] || 0) + 1);
    if (!L) {
      save.wins[r.id] = (save.wins[r.id] || 0) + 1; const fc = !stop && G.mode.level === 2 && !save.clever[r.id]; if (!stop && G.mode.level === 2) save.clever[r.id] = (save.clever[r.id] || 0) + 1;
      const cards = found();
      if (window.ONLINE) ONLINE.event('win', { wins: Object.values(save.wins).reduce((a, b) => a + b, 0), cards, of: CARDS.length, level: G.mode.level, rival: lc(r.name), firstClever: fc, complete: cards === CARDS.length && before < CARDS.length,
        stops: Object.keys(save.camp).length, guardian: firstStop && r.boss ? { name: lc(r.name), land: land.name, last: !LANDS[r.k + 1] } : null });
    }
    if (grad && window.ONLINE) ONLINE.event('graduate');
  }
  writeSave(); (won ? SND.win : SND.lose)();
  const tot = S.history.map(h => h[1] + ' to ' + h[0]).join(', '), draw_ = S.winner == null, next = RIVALS[i + 1];
  const say = won ? r.win : draw_ ? 'Well, well. A perfect tie.' : r.lose;
  const onward = stop && won ? land.all[r.j + 1] || (LANDS[r.k + 1] && LANDS[r.k + 1].all[0]) : null, newLand = firstStop && r.boss && LANDS[r.k + 1];
  const btns = [];
  if (L) {
    if (won && next && i + 1 === save.learned) btns.push(`<button class="primary" data-k="next">Next: ${esc(next.title)}</button>`);
    if (won && !btns.length && openingDone()) btns.push('<button class="primary" data-k="jr">Begin the journey</button>'); else if (won && !btns.length && free()) btns.push('<button class="primary" data-k="map">Play the rivals</button>');
    if (!won) btns.push('<button class="primary" data-k="again">Try again</button>'); if (!won && i === save.learned) btns.push('<button data-k="skip1">Move on anyway</button>');
  } else if (stop) {
    if (won) { if (onward) btns.push(`<button class="primary" data-k="nx">Next: ${esc(onward.name)}</button>`); btns.push(`<button class="${onward ? '' : 'primary'}" data-k="jr">Back to the map</button>`); }
    else btns.push('<button class="primary" data-k="again">Try again</button>', '<button data-k="map">Win cards in free play</button>', '<button data-k="jr">Back to the map</button>');
  } else btns.push('<button class="primary" data-k="again">Play again</button>', '<button data-k="map">Choose a rival</button>');
  if ((prize || (stop && !won)) && free()) btns.push('<button data-k="decks">My decks</button>'); btns.push('<button data-k="menu">Main menu</button>');
  const got = prize ? `<div class="prize big">${card(prize, { id: 1 })}</div><p>${rare ? `<b>A rare card!</b> ${esc(r.name)} only parts with <b>${esc(BY[prize].name)}</b> for the best players.` : stop && r.boss && prize === r.card ? `${esc(r.name)} hands over a card nobody else has: <b>${esc(BY[prize].name)}</b>.` : `<b>${esc(BY[prize].name)}</b> flies out of Pandora's box. It's yours!`}</p><p class="rule"><b>${esc(BY[prize].name)}</b> · ${FAMS[BY[prize].fam].name} · worth ${BY[prize].n}<br>${BY[prize].text ? rich(BY[prize].text) : 'No ability, just a big number.'}${words(BY[prize]).map(k => `<br><small><b>${k === 'flip' ? 'Flipped' : k[0].toUpperCase() + k.slice(1)}:</b> ${esc(WORDS[k])}</small>`).join('')}${(save.coll[prize] || 0) > 1 ? '<br><small>You now have both copies.</small>' : ''}</p>` : won && !L && !stop ? '<p>You have every card they can give. Pandora is speechless.</p>' : '';
  const tale = !stop ? '' : won ? (newLand ? `<p><b>${esc(newLand.name)}</b> opens on the map, and your decks can now hold <b>${cap()} points</b>.</p>` : firstStop && r.boss ? '<p><b>You reached the bottom of the box.</b> Every creature is home, and Hope travels in your deck. Pandora promises to keep the lid shut this time.</p>' : firstStop ? `<p style="color:var(--dim)">${esc(r.name)} will now play you in free play, where every win earns a card.</p>` : '<p style="color:var(--dim)">You had already won here. Cards are won in free play.</p>')
    : `<p class="rule"><b>Pandora:</b> ${esc(r.hint || 'Stuck? Win a few cards from rivals you have already beaten in free play, then come back with a stronger deck.')}</p>`;
  overlay(`<div class="pfb">${faceOf(r)}</div><h1>${won ? 'You win!' : draw_ ? 'A draw' : r.name + ' wins'}</h1><p>“${esc(say)}”</p><p style="color:var(--dim)">${esc(r.name)} and you: ${tot}</p>
    ${got}${tale}
    ${opened ? '<p>You also have your own <b>starter deck</b> now. You can change it whenever you like.</p>' : ''}${grad ? '<p><b>That was the last lesson.</b> The journey begins: the creatures of myth are waiting, land by land.</p>' : ''}
    <div class="btns pair">${btns.join('')}</div>`, {
    next: () => startMatch({ kind: 'lesson', who: next.id }), again: () => startMatch(G.mode), map: () => leaveTo(mapScreen), decks: () => leaveTo(deckScreen), menu: () => leaveTo(menu), jr: () => leaveTo(journeyScreen),
    nx: () => leaveTo(() => { journeyScreen(); stopIntro(onward); }),
    skip1: () => { save.learned++; if (save.learned >= 3) giveStarter(); writeSave(); leaveTo(mapScreen); } });
  for (const c of $('ov').querySelectorAll('.prize .c')) c.onclick = () => {};
}
/* the table is drawn as a piece of the map: the land of whoever you are facing, or Pandora's workshop (art-map.js) */
let fieldKey = '';
function setField(fresh) { if (!G.mode || $('table').hidden) return; const f = FOES[G.mode.who], k = f ? f.k : -1, key = k + ':' + Math.round(40 * innerHeight / innerWidth); if (key === fieldKey && !fresh) return; fieldKey = key; $('field').innerHTML = PD.field(k, innerWidth, innerHeight); }
function leaveTo(fn) { G.run++; G.S = null; G.view = null; G.sel = null; G.paused = false; if (coachDone) coachDone(); closeOv(); $('table').hidden = true; $('screen').hidden = false; fn(); }

/* ---------- drawing the table ---------- */
function layout() {
  const W = innerWidth, H = innerHeight, port = H > W, cs = getComputedStyle($('safe')), pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom), px = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
  document.body.classList.toggle('port', port); let bw, hw;
  if (port) { const h = H - pad - 12 - 44 * 2 - 34 - 104 - 24 - 20 - 22; bw = Math.min(h / 3.12 / 1.4, (W - 44) / 3.35, 170); hw = Math.min(bw * 1.1, (W - 20) / 3.7); }
  else { const h = H - pad - 12 - 40 - 12 - 20 - 22; bw = Math.min(h / 3.05 / 1.4, W / 8, 150); hw = bw * 1.05; }
  const r = document.documentElement.style; r.setProperty('--bw', bw.toFixed(1) + 'px'); r.setProperty('--hw', hw.toFixed(1) + 'px'); G.bw = bw; G.hw = hw; G.avail = W - px - 28; G.port = port;
}
function squeeze(el, w, gap) { const n = el.children.length; if (!n) return; const W = el.clientWidth - 12, need = n * w + (n - 1) * gap, m = need > W ? (W - n * w) / (n - 1) - (getComputedStyle(el).columnGap === 'normal' ? 0 : parseFloat(getComputedStyle(el).columnGap)) : null; for (let i = 1; i < n; i++) el.children[i].style.marginLeft = m == null ? (el.id === 'hand' ? gap + 'px' : '') : m + 'px'; }
function draw() {
  const S = G.view; if (!S) return; const r = rivalOf(G.mode.who), hi = new Set(G.fx ? G.fx.hi : []), sc = [PD.score(S, 0), PD.score(S, 1)], me = window.Hub && Hub.me && Hub.me();
  const pips = s => `<span class="pips" aria-label="${S.p[s].wins} rounds won">${Array.from({ length: S.need }, (_, i) => `<i class="${i < S.p[s].wins ? 'w' : ''}"></i>`).join('')}</span>`;
  const star = s => S.plain ? '' : `<span class="star ${S.first === s ? 'on' : ''}" title="Abilities happen first this round">${STAR}</span>`;
  $('rival').innerHTML = `<span class="pf">${faceOf(r)}</span><div class="tx"><span class="nmx">${esc(r.name)}</span><small>${S.p[1].hand.length} cards in hand</small></div>${star(1)}${pips(1)}<button class="sc ${sc[1] < sc[0] ? 'behind' : ''}" data-side="1" aria-label="${esc(r.name)} has ${sc[1]}. Tap for details">${sc[1]}</button>`;
  $('me').innerHTML = `<div class="tx"><span class="nmx">${esc(me ? me.display : 'You')}</span><small>${S.p[0].deck.length} cards left in deck</small></div>${star(0)}${pips(0)}<button class="sc ${sc[0] < sc[1] ? 'behind' : ''}" data-side="0" aria-label="You have ${sc[0]}. Tap for details">${sc[0]}</button>`;
  for (const s of [0, 1]) {
    const el = $(s ? 'rrow' : 'mrow'), row = S.p[s].row; let h = row.map(c => card(c.id, { u: c.u, up: c.up, v: PD.val(S, s, c), plain: S.plain, cut: c.cut, stay: c.st, guard: PD.steadfast(S, s, c), cls: (hi.has(c.u) ? ` a-${G.fx.kind}` : '') + (S.now[s] === c.u ? ' now' : '') + (G.sel === c.u ? ' sel' : '') })).join('');
    const resolving = S.todo.length || S.choice || (G.fx && G.fx.kind === 'round') || S.over, waiting = s && S.picks[1] != null;
    if (waiting) h += card('minotaur', { back: 1 }); else if (!resolving) h += '<span class="slot"></span>';
    el.innerHTML = h; squeeze(el, G.bw, 7);
  }
  const pl = (S.m && S.m.fix && CARDS.find(c => c.place === S.m.fix)) || (S.place && BY[S.place.id]), rl = G.mode.kind === 'stop' && r.short;
  $('mid').innerHTML = `<span class="t" aria-label="Turn ${S.turn} of 3">${[1, 2, 3].map(i => `<i class="${i <= S.turn ? 'on' : ''}"></i>`).join('')}</span><span>${pl ? `<b>${esc(pl.name)}:</b> ${esc(pl.text.replace('Place. ', ''))}` : (S.maxRounds > 1 ? `Round ${S.round} of 3` : 'One round') + (rl ? ` · <b>${esc(rl)}</b>` : '')}</span>`;
  const H = $('hand'); H.classList.toggle('off', G.busy); H.innerHTML = S.p[0].hand.map(c => card(c.id, { u: c.u, plain: S.plain, v: BY[c.id].n + (S.plain ? 0 : S.p[0].next), cls: G.sel === c.u ? ' sel' : '' })).join(''); squeeze(H, G.hw, 6);
  info(S);
}
function find(u) { const S = G.view; for (const s of [0, 1]) { const c = S.p[s].row.find(c => c.u === u); if (c) return { c, s, row: true }; } const c = S.p[0].hand.find(c => c.u === u); return c && { c, s: 0 }; }
function info(S) {
  const el = $('info'), f = G.sel != null && find(G.sel);
  if (!f) { el.innerHTML = `<div class="tx"><p>${esc(G.msg || (G.busy ? '' : 'Tap a card to pick it.'))}</p></div>`; return; }
  const d = BY[f.c.id], hidden = f.row && !f.c.up, w = S.plain ? [] : words(d).filter(k => (save.seen[k] || 0) < 4);
  const body = S.plain ? `Worth ${d.n}.` : hidden ? 'Flipped: no number, no ability.' : d.text ? rich(d.text) : 'No ability, just a big number.';
  el.innerHTML = `<div class="tx" data-zoom="1"><h3>${esc(d.name)}</h3><p>${body}</p>${w.length && !hidden ? `<p class="def">${esc(w[0] === 'flip' ? 'Flipped' : w[0][0].toUpperCase() + w[0].slice(1))}: ${esc(WORDS[w[0]])}</p>` : ''}</div>` + (f.row ? '<button data-zoom="1">Details</button>' : `<button class="primary" id="bPlay" ${G.busy ? 'disabled' : ''}>${G.S.choice ? 'Put under' : 'Play'}</button>`);
}
function zoom(id, f) {
  const S = G.view, d = BY[id], plain = f && S.plain, w = plain ? [] : words(d);
  overlay(`<div class="big">${card(id, { v: f && f.row ? PD.val(S, f.s, f.c) : null, plain })}</div><h1 style="font-size:27px">${esc(d.name)}</h1><p style="color:var(--dim)">${FAMS[d.fam].name} · ${FAMS[d.fam].style}</p><p>${plain ? `Worth ${d.n}.` : d.text ? rich(d.text) : 'No ability, just a big number.'}</p>${!f && known(d) ? `<p class="lore">${esc(LORE[id][0])}. ${esc(LORE[id][1])}</p>` : ''}
    ${f && f.row ? `<table>${PD.parts(S, f.s, f.c).map(p => `<tr><td>${esc(p[0])}</td><td>${p[1] > 0 && p[0] !== 'Its number' ? '+' : ''}${p[1]}</td></tr>`).join('')}</table>` : ''}
    ${w.length ? `<dl>${w.map(k => `<div><dt>${k === 'flip' ? 'Flipped' : k[0].toUpperCase() + k.slice(1)}</dt><dd>${esc(WORDS[k])}</dd></div>`).join('')}</dl>` : ''}<div class="btns"><button class="primary" data-k="x">Close</button></div>`, { x: closeOv });
}
function ruleCard() {
  const r = rivalOf(G.mode.who); if (G.mode.kind !== 'stop' || !r.twist) return;
  overlay(`<div class="pfb">${faceOf(r)}</div><h1 style="font-size:27px">${esc(r.name)}</h1><p class="rule">${esc(r.twist)}</p><div class="btns"><button class="primary" data-k="x">Close</button></div>`, { x: closeOv });
}
function tally(s) {
  const S = G.view, row = S.p[s].row;
  overlay(`<h1 style="font-size:27px">${s ? esc(rivalOf(G.mode.who).name) + "'s total" : 'Your total'}</h1>${row.length ? `<table>${row.map(c => `<tr><td>${esc(BY[c.id].name)}${c.up ? '' : ' (flipped)'}</td><td>${PD.val(S, s, c)}</td></tr>`).join('')}${s === 1 && S.m && S.m.lead ? `<tr><td>Head start</td><td>${S.m.lead}</td></tr>` : ''}<tr><td><b>Total</b></td><td><b>${PD.score(S, s)}</b></td></tr></table>` : '<p>No cards on the table yet.</p>'}<p style="color:var(--dim)">Tap a card on the table, then Details, to see how its number was made.</p><div class="btns"><button class="primary" data-k="x">Close</button></div>`, { x: closeOv });
}

/* ---------- input ---------- */
$('table').addEventListener('click', e => {
  if (e.target.closest('#bPause')) return pause(true); if (G.paused) return;
  const sc = e.target.closest('.sc'); if (sc) return tally(+sc.dataset.side);
  if (e.target.closest('#rival .pf, #rival .tx')) return ruleCard();
  if (e.target.closest('#bPlay')) return playCard();
  if (e.target.closest('[data-zoom]')) { const f = find(G.sel); if (f) zoom(f.c.id, f); return; }
  const c = e.target.closest('.c[data-u]');
  if (c && !hurry) { const u = +c.dataset.u; SND.tap(); if (G.sel === u && c.closest('#hand')) G.sel = null; else { G.sel = u; const f = find(u); if (f && !G.view.plain) for (const w of words(BY[f.c.id]).slice(0, 1)) save.seen[w] = (save.seen[w] || 0) + 1; } return draw(); }
  if (hurry) return hurry();       // a tap during playback moves it along
  if (G.sel != null) { G.sel = null; draw(); }
});
addEventListener('keydown', e => {
  if (e.target.matches && e.target.matches('input')) return;
  if (!$('coach').hidden) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('coach').querySelector('button').click(); } return; }
  if ($('table').hidden) return; const open = $('ov').classList.contains('on');
  if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') { if (G.paused) return pause(false); if (open) { const x = $('ov').querySelector('[data-k="x"]'); if (x) x.click(); return; } return pause(true); }
  if (open || G.busy) return; const h = G.view.p[0].hand, i = h.findIndex(c => c.u === G.sel);
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { G.sel = h[(i + (e.key === 'ArrowRight' ? 1 : i < 0 ? 0 : -1) + h.length) % h.length].u; draw(); }
  else if (/^[1-9]$/.test(e.key) && h[e.key - 1]) { G.sel = h[e.key - 1].u; draw(); } else if (e.key === 'Enter' && i >= 0 && !e.target.closest('button')) playCard();
});
function pause(v) {
  if (!G.S || G.S.over) return; if (v && G.paused) return; G.paused = v;
  if (!v) { closeOv(); if (resumeWait) { const r = resumeWait; resumeWait = null; r(); } return; }
  writeSave();
  overlay(`<h1>Paused</h1><p style="color:var(--dim)">Saved. You can leave any time and carry on later.</p><div class="btns"><button class="primary" data-k="go">Resume</button><button data-k="how">How to play</button><button data-k="ask">Ask Pandora</button><button data-k="snd">Sound: ${save.mute ? 'off' : 'on'}</button><button data-k="mus">Music: ${save.music === false ? 'off' : 'on'}</button><button data-k="menu">Main menu</button><button class="onl" data-k="fb">Send feedback</button><button class="onl" data-k="hub">Back to hub</button></div>`,
    { go: () => pause(false), how: () => howTo(() => { G.paused = false; pause(true); }), ask: () => askPandora(() => { G.paused = false; pause(true); }, { match: 1 }), snd: b => { save.mute = !save.mute; writeSave(); b.textContent = 'Sound: ' + (save.mute ? 'off' : 'on'); }, mus: musicBtn, menu: () => leaveTo(menu), fb: feedback, hub: toHub });
}
function feedback() { if (window.Hub && Hub.openFeedback) Hub.openFeedback('pandorasdeck'); }
function toHub() { writeSave(); if (window.ONLINE) ONLINE.exit(); }
document.addEventListener('visibilitychange', () => { if (document.hidden) { writeSave(); if (!$('table').hidden && $('coach').hidden && !$('ov').classList.contains('on')) pause(true); } });
addEventListener('pagehide', () => writeSave());
addEventListener('resize', () => { layout(); draw(); fitMap(); setField(); if (coachPlace) coachPlace(); });

/* ================= menus ================= */
function screen(html, on = {}) { const s = $('screen'); s.innerHTML = html; s.scrollTop = 0; for (const k in on) for (const b of s.querySelectorAll('[data-k="' + k + '"]')) b.onclick = () => { SND.tap(); on[k](b); }; }
function menu() {
  status('at the main menu'); tune('home'); const fan = ['wolf', 'greenman', 'medusa', 'anansi', 'kitsune'], n = save.learned, fresh = !n && !save.skipped && !save.run && !PREVIEW, opening = n < 6 && !save.skipped && !PREVIEW, nx = nextStop();
  screen(`<div class="menu"><div class="fan">${fan.map((i, k) => `<div style="position:absolute;inset:0;transform:rotate(${(k - 2) * 9}deg);transform-origin:50% 190%">${card(i)}</div>`).join('')}</div><h1>Pandora's<br>Deck</h1>
    <div class="side"><div class="btns">${save.run ? `<button class="primary" data-k="cont">Continue against ${esc(lc(rivalOf(save.run.mode.who).name))}</button>` : ''}
    <button class="${save.run ? '' : 'primary'}" data-k="play">${fresh ? 'Learn to play' : opening ? `Lesson ${n + 1}: ${esc(RIVALS[n].title)}` : nx ? (Object.keys(save.camp).length ? 'Continue the journey' : 'Begin the journey') : 'Free play'}</button>
    ${fresh ? '' : (opening || !nx ? '<button data-k="jr">The journey</button>' : '') + (free() && !nx && !opening ? '' : `<button data-k="map">${free() ? 'Free play' : 'Lessons'}</button>`)}${free() ? '<button data-k="decks">My decks and cards</button>' : ''}</div>
    <div class="sml"><button class="quiet" data-k="how">How to play</button><button class="quiet" data-k="ask">Ask Pandora</button><button class="quiet" data-k="mus">Music: ${save.music === false ? 'off' : 'on'}</button>${fresh ? '<button class="quiet" data-k="skip">I know how to play</button>' : '<button class="quiet" data-k="book">Journal</button>'}<button class="quiet onl" data-k="fb">Send feedback</button><button class="quiet onl" data-k="hub">Back to hub</button></div></div></div>`,
    { cont: resumeMatch, map: mapScreen, jr: journeyScreen, book: journalScreen, decks: deckScreen, how: () => howTo(closeOv), ask: () => askPandora(closeOv, {}), skip: skipAll, fb: feedback, hub: toHub, mus: musicBtn,
      play: () => opening ? replaceRun(() => startMatch({ kind: 'lesson', who: RIVALS[n].id })) : nx ? journeyScreen() : mapScreen() });
  for (const c of $('screen').querySelectorAll('.fan .c')) { c.tabIndex = -1; c.style.pointerEvents = 'none'; }
}
function replaceRun(go) {
  if (!save.run) return go();
  overlay(`<h1>Start a new match?</h1><p>You have a match in progress against ${esc(lc(rivalOf(save.run.mode.who).name))}. Starting a new one ends it.</p><div class="btns"><button class="primary" data-k="c">Continue that match</button><button data-k="n">Start the new one</button><button data-k="x">Cancel</button></div>`, { c: resumeMatch, n: () => { closeOv(); go(); }, x: closeOv });
}
function skipAll() {
  overlay(`<h1>Skip the lessons?</h1><p>You get a starter deck and can set out on the journey right away. The lessons stay available if you want them.</p><div class="btns"><button class="primary" data-k="y">Skip them</button><button data-k="x">Keep the lessons</button></div>`,
    { y: () => { save.skipped = true; giveStarter(); writeSave(); closeOv(); journeyScreen(); }, x: closeOv });
}
function howTo(back) {
  overlay(`<h1>How to play</h1><dl><div><dt>Each turn</dt><dd>You both pick a card in secret, then reveal together. You draw one new card every turn.</dd></div><div><dt>Each round</dt><dd>After three turns, the higher total wins the round. Then the table is cleared, but you keep your hand.</dd></div><div><dt>The match</dt><dd>First to win two rounds. A tied round counts for both of you.</dd></div><div><dt>The gold star</dt><dd>That player's abilities happen first this round. It swaps every round.</dd></div>
    ${Object.entries(WORDS).map(([k, v]) => `<div><dt>${k === 'flip' ? 'Flipped' : k[0].toUpperCase() + k.slice(1)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl><div class="btns"><button class="primary" data-k="x">Close</button></div>`, { x: back });
}
function mapScreen() {
  status('choosing a rival'); tune('home'); const lv = save.level || 0;
  const row = (r, i) => { const human = i != null, m = human ? met(r) : true, cur = human && i === save.learned && !save.skipped, w = save.wins[r.id] || 0, left = [...new Set(r.deck)].filter(c => (save.coll[c] || 0) < 2).length, rc = human && CARDS.find(c => c.from === r.id), got = rc && (save.coll[rc.id] || 0);
    return `<div class="rv ${m || cur ? '' : 'lock'}"><span class="pf">${faceOf(r)}</span><div><h3>${esc(r.name)}</h3><p>${m ? (free() ? `${w} win${w === 1 ? '' : 's'}${save.clever[r.id] ? ', beaten at Clever' : ''}. ${left ? `${left} card${left > 1 ? 's' : ''} left to win` : 'You have all their cards'}${rc ? `<br>Rare card: ${got ? esc(rc.name) : '???'} (Fair or Clever)` : ''}` : esc(r.role)) : `Lesson ${i + 1}: ${esc(r.teach)}`}</p></div>
      <div class="act">${m ? (free() ? `<button class="primary" data-k="vs" data-r="${r.id}">Play</button>` : '') + (human ? `<button class="quiet" data-k="les" data-r="${r.id}">Lesson</button>` : '') : cur ? `<button class="primary" data-k="les" data-r="${r.id}">Start</button>` : ''}</div></div>`; };
  const lands = free() ? LANDS.map(l => [l, l.all.filter(f => save.camp[f.id])]).filter(x => x[1].length) : [];
  screen(`<div class="wrap"><div class="top"><button data-k="back">Menu</button><h2>${free() ? 'Free play' : 'Lessons'}</h2>${free() ? '<button data-k="jr">Journey</button>' : ''}</div>${free() ? `<div class="seg" role="group" aria-label="Difficulty">${LEVELS.map((l, i) => `<button data-k="lv" data-i="${i}" class="${i === lv ? 'on' : ''}">${l}</button>`).join('')}</div>` : ''}
    ${free() ? '<h3 class="fh">Friends</h3>' : ''}<div class="list">${RIVALS.map(row).join('')}</div>
    ${lands.map(([l, fs]) => `<h3 class="fh">${esc(l.name)}</h3><div class="list">${fs.map(f => row(f)).join('')}</div>`).join('')}
    ${free() ? `<p style="color:var(--dim)">You're playing with <b style="color:var(--ink)">${esc(activeDeck().name)}</b>. Every win earns a card from that rival's deck. Each rival you beat on the journey joins this list.</p>` : '<p style="color:var(--dim)">After lesson 3 you get your own deck and can play these rivals freely.</p>'}</div>`,
    { back: menu, jr: journeyScreen, lv: b => { save.level = +b.dataset.i; writeSave(); mapScreen(); }, les: b => replaceRun(() => startMatch({ kind: 'lesson', who: b.dataset.r })),
      vs: b => { if (deckProblem()) return; replaceRun(() => startMatch({ kind: 'rival', who: b.dataset.r, level: save.level || 0 })); } });
}
function deckProblem() {
  const e = PD.check(activeDeck().cards, cap()); if (!e) return false;
  overlay(`<h1>Your deck isn't ready</h1><p>${esc(activeDeck().name)}: ${esc(e)}.</p><div class="btns"><button class="primary" data-k="d">Fix it</button><button data-k="x">Close</button></div>`, { d: () => { closeOv(); editDeck(activeDeck()); }, x: closeOv }); return true;
}

/* ---------- the journey ---------- */
function journeyScreen() {       // one illustrated map; the stops are buttons laid over the drawing (art-map.js says where)
  status('on the journey'); const cur = nextStop(), M = PD.MAP, opening = !openingDone(), at = opening ? Math.min(5, save.learned) : 6 + Object.values(FOES).filter(f => save.camp[f.id]).length;
  const pin = ([x, y]) => `style="left:${(x / M.W * 100).toFixed(2)}%;top:${(y / M.H * 100).toFixed(3)}%"`;
  const node = (f, i) => { const done = !!save.camp[f.id], open = stopOpen(f); return `<button class="nd ${done ? 'done' : open ? 'cur' : 'lock'}${f.boss ? ' boss' : ''}" ${pin(M.lands[f.k][i])} data-k="stop" data-s="${f.id}" ${open ? '' : 'disabled'} aria-label="${open ? esc(f.name) : 'Locked stop'}${done ? ', beaten' : ''}"><span class="pf">${open ? faceOf(f) : '<i>?</i>'}</span><small>${open ? esc(BY[f.card].name) : ''}</small></button>`; };
  const les = RIVALS.map((r, i) => { const ok = save.skipped || i <= save.learned; return `<button class="nd ${save.skipped || i < save.learned ? 'done' : ok ? 'cur' : 'lock'}" ${pin(M.lessons[i])} data-k="les" data-r="${r.id}" ${ok ? '' : 'disabled'} aria-label="Lesson with ${esc(r.name)}"><span class="pf">${PD.face(r.id)}</span><small>${esc(r.name)}</small></button>`; }).join('');
  const title = [['The opening', opening ? `${save.learned} of 6 lessons` : 'Done']].concat(LANDS.map((l, k) => { const n = l.all.filter(f => save.camp[f.id]).length; return [landOpen(k) || k < LANDS.length - 1 ? l.name : '???', !landOpen(k) ? 'Uncharted' : n === l.all.length ? 'Done' : `${n} of ${l.all.length}`]; }));
  const here = cur ? LANDS[cur.k] : null; tune(here && !opening ? here.id : 'home'); const line = opening ? 'Six lessons with friends first. Then we set sail.' : here ? here.say : 'Every creature is home. Thank you, traveller.';
  screen(`<div class="wrap"><div class="top"><button data-k="back">Menu</button><h2>Journey</h2><button data-k="book">Journal</button></div>
    <div class="mapbox" id="mapbox">${PD.map({ open: LANDS.map((l, k) => landOpen(k)), cur: opening ? -1 : cur ? cur.k : -2, at, title, all: PREVIEW })}${les}${LANDS.map(l => l.all.map(node).join('')).join('')}</div>
    <div class="guide"><span class="pf">${PD.face('pandora')}</span><p>${esc(line)}</p>${opening ? `<button class="primary" data-k="les" data-r="${RIVALS[Math.min(5, save.learned)].id}">Lesson ${Math.min(6, save.learned + 1)}</button>` : cur ? `<button class="primary" data-k="stop" data-s="${cur.id}">Next stop</button>` : ''}</div></div>`,
    { back: menu, book: journalScreen, les: b => replaceRun(() => startMatch({ kind: 'lesson', who: b.dataset.r })), stop: b => stopIntro(FOES[b.dataset.s]) });
  fitMap();
  const s = $('screen'), box = $('mapbox'), pt = opening ? M.lessons[at] : cur ? M.lands[cur.k][cur.j] : M.lands[5][0], y = k => box.offsetTop + k / M.H * box.offsetHeight - s.clientHeight * .52;
  box.style.setProperty('--oy', (pt[1] / M.H * 100).toFixed(1) + '%'); s.scrollTop = y(pt[1] - 230); requestAnimationFrame(() => s.scrollTo({ top: y(pt[1]), behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }));   // drift down to where you are
}
function fitMap() { const b = $('mapbox'); if (!b) return; const u = b.clientWidth / PD.MAP.W; b.style.setProperty('--tk', Math.round(Math.max(36, 46 * u)) + 'px'); b.style.setProperty('--lb', Math.max(10, 10.5 * u).toFixed(1) + 'px'); }
function stopIntro(f) {
  const d = activeDeck(), e = PD.check(d.cards, cap()), l = LANDS[f.k], done = save.camp[f.id];
  overlay(`<div class="pfb">${faceOf(f)}</div><h1>${esc(f.name)}</h1><p style="color:var(--dim)">${f.boss ? (LANDS[f.k + 1] ? 'Guardian of ' + esc(l.name) : 'The last one in the box') : `${esc(l.name)}, stop ${f.j + 1} of ${l.all.length}`} · plays ${LEVELS[f.lv]}</p><p>“${esc(f.hi)}”</p>
    ${f.twist ? `<p class="rule"><b>${f.boss ? "The guardian's rule" : 'Here'}:</b> ${esc(f.twist)}</p>` : ''}
    <p style="color:var(--dim)">${done ? 'Already beaten. Play again for fun: cards are won in free play.' : f.boss ? `Win to earn <b style="color:var(--ink)">${esc(BY[f.card].name)}</b>, a card nobody else has${LANDS[f.k + 1] ? ', and 2 more deck points' : ''}.` : 'Win to earn one of their cards.'}<br>Your deck: <b style="color:var(--ink)">${esc(d.name)}</b>${e ? ` <span style="color:#ffb39c">(${esc(e)})</span>` : ''}</p>
    <div class="btns"><button class="primary" data-k="go">Start</button><button data-k="dk">Change my deck</button><button data-k="x">Back</button></div>`,
    { go: () => { if (deckProblem()) return; replaceRun(() => startMatch({ kind: 'stop', who: f.id, level: f.lv })); }, dk: () => { closeOv(); deckScreen(); }, x: closeOv });
}
function journalScreen() {
  status('reading the journal'); const k = CARDS.filter(known).length;
  screen(`<div class="wrap"><div class="top"><button data-k="back">Menu</button><h2>Journal</h2><button data-k="jr">Journey</button></div><p style="color:var(--dim)">${k} of ${CARDS.length} pages filled. Each one tells where a creature or curio comes from.</p>
    ${Object.entries(FAMS).map(([f, F]) => `<h3 class="fh">${F.name}</h3><div class="list">${CARDS.filter(c => c.fam === f).map(c => known(c) ? `<div class="jl">${card(c.id, { id: 1 })}<div><h3>${esc(c.name)}</h3><small>${esc(LORE[c.id][0])}</small><p>${esc(LORE[c.id][1])}</p></div></div>`
      : `<div class="jl un"><span class="q">?</span><div><h3>Not found yet</h3><p>${c.from ? (c.from[1] === '_' ? 'A guardian keeps this one.' : 'A rare prize from a friend.') : 'Win this card to fill the page.'}</p></div></div>`).join('')}</div>`).join('')}</div>`,
    { back: menu, jr: journeyScreen });
  for (const c of $('screen').querySelectorAll('.jl .c')) c.onclick = () => zoom(c.dataset.id);
}

/* ---------- decks ---------- */
function deckScreen() {
  status('building a deck'); const own = CARDS.filter(c => save.coll[c.id]).length;
  screen(`<div class="wrap"><div class="top"><button data-k="back">Menu</button><h2>My decks</h2><button data-k="map">Rivals</button></div><p>You have ${own} of ${CARDS.length} different cards.</p>
    <div class="list">${save.decks.map(d => { const e = PD.check(d.cards, cap()), on = d === activeDeck(), f = {}; d.cards.forEach(i => { const k = BY[i].fam; if (k !== 'any') f[k] = (f[k] || 0) + 1; }); const top = Object.entries(f).sort((a, b) => b[1] - a[1]).slice(0, 2).map(x => FAMS[x[0]].name).join(' and ');
      return `<div class="dk ${on ? 'on' : ''}"><div><h3>${esc(d.name)}</h3><p>${top || 'Empty'} · ${PD.points(d.cards)} of ${cap()} points${e ? ` · <span style="color:#ffb39c">${esc(e)}</span>` : ''}</p></div><div class="btns">${on ? '<button disabled style="opacity:.8">In use</button>' : `<button class="primary" data-k="use" data-d="${d.id}">Use this</button>`}<button data-k="edit" data-d="${d.id}">Change</button>${save.decks.length > 1 ? `<button class="quiet" data-k="del" data-d="${d.id}">Delete</button>` : ''}</div></div>`; }).join('')}</div>
    <div class="top">${save.decks.length < 8 ? '<button data-k="new">New deck</button><button data-k="auto">Build one for me</button>' : ''}</div></div>`,
    { back: menu, map: mapScreen, use: b => { save.active = b.dataset.d; writeSave(); deckScreen(); }, edit: b => editDeck(save.decks.find(d => d.id === b.dataset.d)),
      new: () => editDeck(addDeck('New deck', [])), auto: pickLean,
      del: b => { const d = save.decks.find(d => d.id === b.dataset.d); overlay(`<h1>Delete ${esc(d.name)}?</h1><p>You keep all the cards in it.</p><div class="btns"><button class="primary" data-k="y">Delete deck</button><button data-k="x">Keep it</button></div>`, { x: closeOv, y: () => { save.decks = save.decks.filter(x => x !== d); save.gone.push(d.id); if (save.active === d.id) save.active = save.decks[0].id; writeSave(); closeOv(); deckScreen(); } }); } });
}
function addDeck(name, cards) { const d = { id: newId(), name, cards, at: Date.now() }; save.decks.push(d); writeSave(); return d; }
function pickLean() {
  const fs = Object.keys(FAMS).filter(f => f !== 'any').map(f => [f, CARDS.filter(c => c.fam === f).reduce((n, c) => n + (save.coll[c.id] || 0), 0)]).filter(x => x[1] > 2);
  overlay(`<h1>Build one for me</h1><p>Which family should it lean on? I'll use the best of what you own.</p><div class="btns">${fs.map(([f, n]) => `<button data-k="f" data-f="${f}">${FAMS[f].name} (${n} cards)</button>`).join('')}<button class="quiet" data-k="x">Cancel</button></div>`,
    { x: closeOv, f: b => { closeOv(); editDeck(addDeck(FAMS[b.dataset.f].name + ' deck', PD.autoDeck(save.coll, b.dataset.f, cap()))); } });
}
/* What is wrong with a deck, in plain words (used by the deck builder and by Ask Pandora). */
function deckWhy(d) {
  const C = cap(), n = i => d.cards.filter(x => x === i).length, sp = CARDS.flatMap(c => Array(Math.max(0, Math.min(2, save.coll[c.id] || 0) - n(c.id))).fill(c)).sort((a, b) => a.n - b.n);
  const e = PD.check(d.cards, C), p = PD.points(d.cards), room = C - p, need = 20 - d.cards.length, least = sp.slice(0, Math.max(0, need)).reduce((a, c) => a + c.n, 0), free0 = sp.filter(c => c.n === 0), big = d.cards.map(i => BY[i]).sort((a, b) => b.n - a.n)[0];
  const why = p > C ? `You are ${p - C} point${p - C > 1 ? 's' : ''} over. Take out a big card${big ? `, like ${big.name} (${big.n})` : ''}, or swap it for something smaller.`
    : need < 0 ? `That is ${-need} card${need < -1 ? 's' : ''} too many. A deck is exactly 20.`
    : need > 0 && sp.length < need ? `You need ${need} more card${need > 1 ? 's' : ''}, but you don't own enough yet. Win some in free play.`
    : need > 0 && least > room ? `You need ${need} more card${need > 1 ? 's' : ''} but only have ${room} point${room === 1 ? '' : 's'} left. ${free0.length ? `Cards that cost 0, like ${free0[0].name}, always fit. Or t` : 'T'}ake out one big card${big ? ` (${big.name} is ${big.n})` : ''} and add two small ones.`
    : need > 0 ? `${need} more to go, with ${room} point${room === 1 ? '' : 's'} to spend.` : e ? e + '.' : '';
  return { e, why, p, C, canFix: !!e && sp.length >= need, label: need > 0 && p <= C && least <= room ? 'Finish it for me' : 'Fix it for me' };
}
function editDeck(d, fam = 'all', cheap = false) {
  const n = i => d.cards.filter(x => x === i).length, C = cap(); let undo = null, told = '';
  const bar = () => {
    const w = deckWhy(d);
    $('meter').innerHTML = `<span><b class="${d.cards.length === 20 ? 'ok' : ''}">${d.cards.length}</b> of 20 cards</span><span><b class="${w.p > C ? 'bad' : 'ok'}">${w.p}</b> of ${C} points</span><span class="${w.e ? 'bad' : 'ok'}">${w.e ? esc(w.e) : 'Ready to play'}</span>`;
    $('fix').innerHTML = (told ? `<p>${esc(told)}</p>` : w.why ? `<p>${esc(w.why)}</p>` : '') + `<div>${w.canFix ? `<button class="primary" data-k="fix">${w.label}</button>` : ''}${undo ? '<button data-k="undo">Undo</button>' : ''}</div>`;
  };
  const list = () => CARDS.filter(c => fam === 'all' ? true : fam === 'in' ? n(c.id) : c.fam === fam).sort((a, b) => (save.coll[b.id] ? 1 : 0) - (save.coll[a.id] ? 1 : 0) || (cheap ? a.n - b.n : 0));
  const cell = c => { const o = Math.min(2, save.coll[c.id] || 0); return `<div class="cell" data-c="${c.id}">${card(c.id, { id: 1, cls: o ? '' : ' none' })}${o ? `<div class="stepr"><button data-k="m" aria-label="Remove one ${esc(c.name)}" ${n(c.id) ? '' : 'disabled style="opacity:.35"'}>−</button><span>${n(c.id)}/${o}</span><button data-k="p" aria-label="Add one ${esc(c.name)}" ${n(c.id) < o ? '' : 'disabled style="opacity:.35"'}>+</button></div>` : '<span style="color:var(--dim);font-size:14px;min-height:44px">Not won yet</span>'}</div>`; };
  const grid = () => { $('grid').innerHTML = list().map(cell).join(''); };
  screen(`<div class="wrap"><div class="edbar"><div class="l"><input id="dname" maxlength="24" value="${esc(d.name)}" aria-label="Deck name"><button data-k="ask" aria-label="Ask Pandora">?</button><button class="primary" data-k="done">Done</button></div><div class="meter" id="meter"></div><div class="fix" id="fix"></div>
    <div class="tabs">${[['all', 'All'], ['in', 'In this deck'], ...Object.entries(FAMS).map(([k, f]) => [k, f.name])].map(([k, t]) => `<button data-k="tab" data-f="${k}" class="${k === fam ? 'on' : ''}">${t}</button>`).join('')}<button data-k="sort" class="${cheap ? 'on' : ''}" aria-pressed="${cheap}">Smallest first</button></div></div><div class="grid" id="grid"></div></div>`,
    { done: () => { writeSave(); deckScreen(); }, tab: b => editDeck(d, b.dataset.f, cheap), sort: () => editDeck(d, fam, !cheap), ask: () => askPandora(closeOv, { deck: d }) });
  grid(); bar(); $('dname').oninput = e => { d.name = e.target.value.trim() || 'My deck'; d.at = Date.now(); writeSave(); };
  $('fix').onclick = e => {
    const b = e.target.closest('[data-k]'); if (!b) return; SND.tap();
    if (b.dataset.k === 'undo') { d.cards = undo; undo = null; told = ''; }
    else { const was = d.cards.slice(), now = PD.fixDeck(d.cards, save.coll, C), diff = (a, z) => { const r = z.slice(); return a.filter(i => { const k = r.indexOf(i); if (k < 0) return true; r.splice(k, 1); return false; }).map(i => BY[i].name); }, out = diff(was, now), inn = diff(now, was);
      d.cards = now; undo = was; told = (out.length ? `Took out ${out.join(', ')}. ` : '') + (inn.length ? `Added ${inn.join(', ')}.` : '') || 'Nothing needed changing.'; }
    d.at = Date.now(); writeSave(); grid(); bar();
  };
  $('grid').onclick = e => {
    const c = e.target.closest('.cell'); if (!c) return; const id = c.dataset.c, b = e.target.closest('[data-k]'); if (!b) { if (e.target.closest('.c')) zoom(id); return; }
    if (b.dataset.k === 'p') d.cards.push(id); else d.cards.splice(d.cards.lastIndexOf(id), 1);
    SND.tap(); d.at = Date.now(); undo = null; told = ''; writeSave(); c.outerHTML = cell(BY[id]); bar();
  };
  if (!save.seen.builder) { save.seen.builder = 1; writeSave(); coach([['This is where you build a deck: exactly 20 cards, and no more than 2 of the same one.'], [`Add up the numbers on your cards. That total can't go over ${C}, so mix big cards with small clever ones. Every guardian you beat adds 2 more points.`, '#meter'], ['Tip: pick one or two families that help each other. Tap any card to read it up close.', '#grid .cell'], ['Stuck? I will tell you why up here, and Fix it for me sorts it out. You can always undo.', '#fix']]); }
}

/* ---------- boot ---------- */
window.PDTEST = { G, startMatch, get save() { return save; } };
(async () => {
  layout(); let s = null;
  if (window.ONLINE) { try { s = await ONLINE.boot(); } catch (e) {} } else try { s = JSON.parse(localStorage.getItem(LOCAL_KEY)); } catch (e) {}
  if (s) save = Object.assign(save, s); if (free() || PREVIEW) giveStarter();
  if (save.run && (!save.run.S || !save.run.mode || !rivalOf(save.run.mode.who))) save.run = null;
  PD.music.set(save.music !== false); menu();
})();
