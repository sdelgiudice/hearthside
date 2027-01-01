'use strict';
/* Nibble Nook: the tackle box. Exposes window.NNTackle.
   One place to choose what is on your line:
   1. Bait   a bug from your pockets goes on the hook for a couple of minutes. What it attracts is worked out from the
             bug's own data (when and where it lives, how rare it is), not from a hand-written list.
   2. Lures  five permanent lures from Barnaby (shop tab "Lures"); wear one. Each leans the odds one way.
   3. Charms ten small prizes, never sold; wear one. Each changes exactly one thing a little.
   Everything works through X.addMod (see BUILD_API.md, "Fishing hooks"), so nothing here can make a fish appear that
   could not appear anyway: weights are only ever multiplied. What raises RARER fish (a bug by its rarity, the Clover Pin,
   the two "less common fish" lures and bugs) does it through the 'tier' modifier, as luck points (game.js ODDS).
   Save: lures [ids], lure id|null, charms [ids], charm id|null, charmGot (bits: 1 starter, 2/4/8 the catch milestones),
   tbait { id, t } (the bug on the hook and the real time it runs out). All optional. */
(function () {
  /* ---- numbers to tune ---- */
  const BUG_SECS = 120;                         // how long a bug stays on the hook
  const BUG_FAVOR = 2.2;                        // weight of the fish a bug favours
  const BUG_RARE = [.15, .25, .35, .5, .65];    // by bug rarity: luck points toward the rare-and-better tiers (game.js ODDS; the 'tier' modifier)
  const PLACE_LUCK = .2, LURE_LUCK = .25;       // a bug or lure that draws "the less common fish" of some waters: luck points there, for uncommon fish as much as for rare ones
  const BUG_GOLD = [1, 1.12, 1.25, 1.38, 1.5];  // by bug rarity: golden odds
  const LURE_FAVOR = 1.6, LURE_REST = 0.8;      // a lure: what it favours, and everything else
  const MAX_MUL = 4;                            // bait x lure x charm for any one fish never goes past this
  const CH_TENSION = 0.88, CH_BITE = 0.12, CH_ZONE = 0.04, CH_SIZE = 1.05, CH_GOLD = 1.3, CH_CAP = 1, CH_FEW = 1,
    CH_SELL = 1.05, CH_RARE = .2, CH_KEEP = 30;   // CH_RARE: the Clover Pin's luck points
  const MILESTONES = [25, 100, 300];            // fish caught: a charm each
  const STARTER = 'snail';

  const FRESH = ['river', 'pond', 'cliff', 'lake'], SALT = ['sea', 'pier', 'mouth', 'reef'];
  const nightOnly = p => Array.isArray(p) && p.length > 0 && p.every(x => x === 'evening' || x === 'night');
  const byDay = p => p === 'any' || p.includes('morning') || p.includes('day');

  /* What a bug attracts: tags worked out from its data. A fish is favoured if it fits any of the bug's tags.
     A fish is always rolled among the fish of the water it is in, so "favours river fish" on its own would change
     nothing. The tags and lures that are about a place therefore favour the less common fish (rarity 2 and up) there. */
  const TAGS = {
    rain: { say: 'rainy-day fish', fits: (f, bug) => !!f.weather && f.weather.some(w => bug.weather.includes(w)) },
    night: { say: 'night fish', fits: f => nightOnly(f.parts) },
    fresh: { say: 'the less common river, pond and lake fish', fits: f => FRESH.includes(f.water) && f.rarity >= 2 },
    meadow: { say: 'the less common pond and river fish', fits: f => (f.water === 'pond' || f.water === 'river') && f.rarity >= 2 && byDay(f.parts) },
    big: { say: 'big fish', fits: f => f.shadow >= 4 },
    salt: { say: 'the less common sea and pier fish', fits: f => SALT.includes(f.water) && f.rarity >= 2 }
  };
  const WHERE = { water: 'fresh', flowers: 'meadow', grass: 'meadow', trees: 'big', beach: 'salt', pondtop: 'fresh', ground: 'meadow', rocks: 'big', logs: 'big' };
  function bugTags(bug) {
    const t = [];
    if (bug.weather) t.push('rain');
    if (nightOnly(bug.parts)) t.push('night');
    const w = WHERE[bug.where]; if (w && t.length < 2 && !(w === 'meadow' && t.includes('night'))) t.push(w);   /* a night bug is not a daytime treat */
    return t;
  }
  function bugLine(bug) {
    const t = bugTags(bug).map(k => TAGS[k].say), s = t.join(' and ');
    const who = s ? s.charAt(0).toUpperCase() + s.slice(1) + ' love it.' : 'Fish come over for a look.';
    return who + (bug.rarity >= 4 ? ' A real treat: rare and golden fish are much more likely.' : bug.rarity >= 2 ? ' Rare fish are more likely too.' : '');
  }
  const bugFits = (bug, f) => bugTags(bug).some(k => TAGS[k].fits(f, bug));

  const LURES = [
    { id: 'flicker', name: 'Flicker Fly', price: 1000, say: 'Small, quick fish dart at it.', fits: f => f.shadow <= 2 },
    { id: 'reed', name: 'Reed Spinner', price: 2000, say: 'In the river, the river mouth and the clifftop river, the less common fish bite more often.', fits: f => (f.water === 'river' || f.water === 'mouth' || f.water === 'cliff') && f.rarity >= 2 },
    { id: 'thumper', name: 'Thumper Spoon', price: 3000, say: 'Big fish come to see what the thumping is.', fits: f => f.shadow >= 4 },
    { id: 'plumb', name: 'Plumb Jig', price: 4000, say: 'Sinks a long way. At the pier, the lighthouse and the lake, the less common fish bite more often.', fits: f => (f.water === 'pier' || f.water === 'deep' || f.water === 'lake') && f.rarity >= 2 },
    { id: 'moon', name: 'Moonbeam Minnow', price: 5000, say: 'Glows softly. Fish that only come out in the evening or at night love it.', fits: f => nightOnly(f.parts) }
  ];
  const CHARMS = [
    { id: 'snail', name: 'Patient Snail', say: 'A little longer to hook a bite.' },
    { id: 'knot', name: 'Stillwater Knot', say: 'A calmer line: tension builds more slowly.' },
    { id: 'bead', name: 'Meadow Bead', say: 'A wider safe zone when you reel.' },
    { id: 'acorn', name: 'Hearty Acorn', say: 'Your fish turn out a little bigger.' },
    { id: 'sequin', name: 'Sunbeam Sequin', say: 'Golden fish turn up a little more often.' },
    { id: 'bell', name: 'Friendly Bell', say: 'One more fish comes near you.' },
    { id: 'feather', name: 'Drift Feather', say: 'One more fish in ponds and rivers.' },
    { id: 'button', name: 'Lucky Shell Button', say: 'Barnaby pays a little more for your fish.' },
    { id: 'clover', name: 'Clover Pin', say: 'Rare fish are a touch more likely.' },
    { id: 'bobber', name: 'Twin Bobber', say: 'A bug stays on the hook half a minute longer.' }
  ];
  const LBY = {}, CBY = {}; LURES.forEach(l => { LBY[l.id] = l; }); CHARMS.forEach(c => { CBY[c.id] = c; });

  let X, G, hud = null, hudKey = '', lastBaitT = 0, secShown = -1;
  const $ = id => document.getElementById(id);

  /* The save, with the new fields filled in and checked (old saves lack them; a merged save may hold anything). */
  function S() {
    const s = X.save;
    if (!Array.isArray(s.lures)) s.lures = []; if (!Array.isArray(s.charms)) s.charms = [];
    if (s.lure && !(LBY[s.lure] && s.lures.includes(s.lure))) s.lure = null;
    if (s.charm && !(CBY[s.charm] && s.charms.includes(s.charm))) s.charm = null;
    const b = s.tbait; if (b && !(X.FINDS[b.id] && b.t > Date.now() && b.t - Date.now() < 400000)) delete s.tbait;
    return s;
  }
  const bugOn = () => { const b = S().tbait; return b ? X.FINDS[b.id] : null; };
  const secsLeft = () => { const b = S().tbait; return b ? Math.max(0, Math.ceil((b.t - Date.now()) / 1000)) : 0; };
  const mmss = n => Math.floor(n / 60) + ':' + ('0' + (n % 60)).slice(-2);
  const worn = id => S().charm === id;

  /* ---- icons: small canvas drawings, made once each ---- */
  const ICON = {};
  function icon(id) {
    if (ICON[id]) return ICON[id];
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    g.lineJoin = g.lineCap = 'round'; g.strokeStyle = '#4a3526'; g.lineWidth = 3;
    const fs = (col) => { g.fillStyle = col; g.fill(); g.stroke(); };
    const circ = (x, y, r, col) => { g.beginPath(); g.arc(x, y, r, 0, 6.3); fs(col); };
    const dot = (x, y, r, col) => { g.beginPath(); g.arc(x, y, r, 0, 6.3); g.fillStyle = col; g.fill(); };
    const line = (...p) => { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
    const hookAt = (x, y) => { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 9); g.arc(x - 5, y + 9, 5, 0, Math.PI * .9); g.stroke(); };
    if (CBY[id]) { g.save(); g.lineWidth = 2.5; g.strokeStyle = '#b0563e'; g.beginPath(); g.arc(32, 11, 6, 0, 6.3); g.stroke(); g.restore(); }   // the cord loop every charm hangs from
    if (id === 'snail') { g.beginPath(); g.moveTo(12, 50); g.quadraticCurveTo(10, 36, 18, 34); g.lineTo(22, 46); g.lineTo(52, 46); g.quadraticCurveTo(56, 52, 48, 52); g.lineTo(14, 52); g.closePath(); fs('#f3d9a0'); circ(36, 36, 13, '#e89a5a'); g.beginPath(); g.arc(36, 36, 6, 0, 4.6); g.stroke(); line(15, 34, 12, 27); line(19, 34, 21, 27); }
    else if (id === 'knot') { g.lineWidth = 7; g.strokeStyle = '#4a3526'; g.beginPath(); g.ellipse(25, 38, 11, 8, .5, 0, 6.3); g.stroke(); g.beginPath(); g.ellipse(39, 38, 11, 8, -.5, 0, 6.3); g.stroke(); g.lineWidth = 3.5; g.strokeStyle = '#7fc4e8'; g.beginPath(); g.ellipse(25, 38, 11, 8, .5, 0, 6.3); g.stroke(); g.beginPath(); g.ellipse(39, 38, 11, 8, -.5, 0, 6.3); g.stroke(); }
    else if (id === 'bead') { circ(32, 38, 15, '#7cc060'); dot(27, 32, 4, '#d8f2b8'); g.beginPath(); g.ellipse(32, 38, 15, 5, 0, 0, Math.PI); g.stroke(); }
    else if (id === 'acorn') { g.beginPath(); g.moveTo(19, 34); g.quadraticCurveTo(20, 56, 32, 58); g.quadraticCurveTo(44, 56, 45, 34); g.closePath(); fs('#d9a35c'); g.beginPath(); g.moveTo(15, 35); g.quadraticCurveTo(32, 14, 49, 35); g.closePath(); fs('#8a5a34'); line(32, 24, 32, 18); }
    else if (id === 'sequin') { for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; line(32 + Math.cos(a) * 15, 38 + Math.sin(a) * 15, 32 + Math.cos(a) * 21, 38 + Math.sin(a) * 21); } circ(32, 38, 12, '#ffd34a'); dot(28, 34, 3.5, '#fff6c8'); }
    else if (id === 'bell') { g.beginPath(); g.moveTo(16, 50); g.quadraticCurveTo(20, 46, 20, 36); g.quadraticCurveTo(21, 22, 32, 22); g.quadraticCurveTo(43, 22, 44, 36); g.quadraticCurveTo(44, 46, 48, 50); g.closePath(); fs('#f2b84a'); circ(32, 54, 4, '#b0563e'); }
    else if (id === 'feather') { g.beginPath(); g.moveTo(18, 56); g.quadraticCurveTo(14, 30, 40, 20); g.quadraticCurveTo(52, 34, 26, 54); g.closePath(); fs('#9ad8e8'); line(16, 58, 40, 22); line(27, 43, 36, 42); line(31, 36, 41, 33); }
    else if (id === 'button') { circ(32, 39, 16, '#f7b9a0'); g.beginPath(); g.arc(32, 39, 11, 0, 6.3); g.stroke(); dot(27, 35, 2.6, '#4a3526'); dot(37, 35, 2.6, '#4a3526'); dot(27, 44, 2.6, '#4a3526'); dot(37, 44, 2.6, '#4a3526'); }
    else if (id === 'clover') { line(32, 44, 38, 58); [[24, 32], [40, 32], [32, 44]].forEach(p => circ(p[0], p[1], 9, '#5aa04a')); dot(32, 36, 3, '#cdebbd'); }
    else if (id === 'bobber') { circ(23, 40, 11, '#fffaf0'); g.beginPath(); g.arc(23, 40, 11, Math.PI, 0); g.closePath(); fs('#e8483a'); circ(42, 44, 9, '#fffaf0'); g.beginPath(); g.arc(42, 44, 9, Math.PI, 0); g.closePath(); fs('#3f74b8'); }
    else if (id === 'flicker') { hookAt(34, 40); g.beginPath(); g.ellipse(32, 34, 13, 5, -.2, 0, 6.3); fs('#f0c040'); g.beginPath(); g.moveTo(26, 30); g.quadraticCurveTo(14, 8, 34, 20); g.closePath(); fs('#f7b9a0'); g.beginPath(); g.moveTo(34, 29); g.quadraticCurveTo(46, 6, 48, 26); g.closePath(); fs('#fff3e0'); line(44, 32, 56, 26); }
    else if (id === 'reed') { line(32, 6, 32, 44); hookAt(32, 44); g.beginPath(); g.ellipse(32, 26, 9, 15, .35, 0, 6.3); fs('#8fd0a0'); dot(29, 20, 3, '#e4f8e0'); circ(32, 44, 4, '#e8483a'); }
    else if (id === 'thumper') { line(32, 4, 32, 12); g.beginPath(); g.ellipse(32, 30, 12, 19, 0, 0, 6.3); fs('#d8dde6'); g.beginPath(); g.ellipse(28, 26, 4, 9, 0, 0, 6.3); g.fillStyle = '#ffffff'; g.fill(); hookAt(32, 49); }
    else if (id === 'plumb') { line(32, 4, 32, 14); g.beginPath(); g.moveTo(32, 12); g.quadraticCurveTo(48, 30, 32, 44); g.quadraticCurveTo(16, 30, 32, 12); g.closePath(); fs('#5a78b8'); dot(28, 26, 3, '#c8d8f8'); hookAt(32, 44); }
    else if (id === 'moon') { g.beginPath(); g.moveTo(8, 32); g.quadraticCurveTo(28, 14, 46, 30); g.lineTo(58, 22); g.lineTo(58, 44); g.lineTo(46, 36); g.quadraticCurveTo(28, 50, 8, 32); g.closePath(); fs('#c9b8f8'); dot(18, 30, 2.6, '#4a3526'); g.beginPath(); g.arc(32, 31, 7, .9, 5.3); g.strokeStyle = '#fff6c8'; g.stroke(); g.strokeStyle = '#4a3526'; hookAt(34, 42); }
    return (ICON[id] = c.toDataURL());
  }
  const img = (id, px, cls) => `<img class="tkic${cls ? ' ' + cls : ''}" src="${icon(id)}" width="${px}" height="${px}" alt="">`;

  /* ---- the mods ---- */
  function weightMul(f) {
    const s = S(), bug = bugOn(); let m = 1;
    if (bug) { if (bugFits(bug, f)) m *= BUG_FAVOR; }
    if (s.lure) m *= LBY[s.lure].fits(f) ? LURE_FAVOR : LURE_REST;
    return Math.min(MAX_MUL, m);
  }
  /* Luck: what on the line raises the rarer tiers of a roll (game.js picks a tier first, then a kind within it, so "rarer
     fish" can only be said here). B.add(label, points for rare and better, points for uncommon). */
  const PLACE_TAGS = ['fresh', 'meadow', 'salt'], PLACE_LURES = { reed: ['river', 'mouth', 'cliff'], plumb: ['pier', 'deep', 'lake'] };
  function luck(B, c) {
    const s = S(), bug = bugOn(), any = (c && c.list) || [];
    if (bug) { B.add(bug.name, BUG_RARE[bug.rarity - 1] || 0); if (bugTags(bug).some(k => PLACE_TAGS.includes(k) && any.some(f => TAGS[k].fits(f, bug)))) B.add(bug.name, PLACE_LUCK, PLACE_LUCK); }
    if (s.lure && PLACE_LURES[s.lure] && c && PLACE_LURES[s.lure].includes(c.water)) B.add(LBY[s.lure].name, LURE_LUCK, LURE_LUCK);
    if (s.charm === 'clover') B.add(CBY.clover.name, CH_RARE);
  }
  /* one line for the tackle box: what is helping right now, weather and company included (X.luckNow) */
  function luckLine() {
    let L = null; try { L = X.luckNow ? X.luckNow() : null; } catch (e) {} if (!L) return '';
    const why = L.why.slice(); if (L.fins) why.push('big fins close to shore');
    return why.length ? `<p class="small tkluck">🍀 <b>Helping your luck now:</b> ${why.map(x => X.esc(x)).join(', ')}.</p>` : '<p class="small dim tkluck">🍀 Nothing is helping your luck just now. Rain, bait, a bug on the hook, company and some charms and lures all bring rarer fish closer.</p>';
  }
  function addMods() {
    X.addMod('weight', (v, c) => (c && c.f ? v * weightMul(c.f) : v));
    X.addMod('tier', (B, c) => { luck(B, c); });
    X.addMod('free', v => v || !!bugOn());
    X.addMod('gold', v => { const bug = bugOn(); return v * (bug ? BUG_GOLD[bug.rarity - 1] || 1 : 1) * (worn('sequin') ? CH_GOLD : 1); });
    X.addMod('tension', v => (worn('knot') ? v * CH_TENSION : v));
    X.addMod('biteT', v => (worn('snail') ? v + CH_BITE : v));
    X.addMod('zone', v => (worn('bead') ? v + CH_ZONE : v));
    X.addMod('size', v => (worn('acorn') ? Math.round(v * CH_SIZE * 10) / 10 : v));
    X.addMod('cap', v => (worn('bell') ? v + CH_CAP : v));
    X.addMod('few', v => (worn('feather') ? v + CH_FEW : v));
    const old = X.sizeMul;   // the selling bonus goes through the same door as the size medals' (price() in game.js reads X.sizeMul)
    X.sizeMul = it => (old ? old(it) : 1) * (worn('button') ? CH_SELL : 1);
  }

  /* ---- charms ---- */
  function giveCharm(id) {
    if (!X) return null; const s = S();
    let c = id && CBY[id] && !s.charms.includes(id) ? CBY[id] : null;
    if (!c) { const left = CHARMS.filter(x => !s.charms.includes(x.id)); if (!left.length) return null; c = left[Math.floor(Math.random() * left.length)]; }
    s.charms.push(c.id); const first = !s.charm; if (first) s.charm = c.id;
    X.writeSave(); X.AU.sfx('rare');
    X.toast(`🎐 A rod charm: ${c.name}! ${first ? 'It is on your rod now.' : 'Wear it from your Tackle box (Menu > Bag).'}`, 3800);
    hudKey = ''; return c.name;
  }
  function milestones() {
    const s = S(), n = (s.stats && s.stats.caught) || 0; let got = s.charmGot || 0;
    MILESTONES.forEach((m, i) => { const bit = 2 << i; if (n >= m && !(got & bit)) { got |= bit; s.charmGot = got; giveCharm(); } });
  }
  function starter() { const s = S(); if (!((s.charmGot || 0) & 1)) { s.charmGot = (s.charmGot || 0) | 1; giveCharm(STARTER); } }

  /* ---- bait ---- */
  function careBug(id) {
    const s = S(), w = []; if ((s.pack[id] || 0) !== 1) return w;
    if (!(s.museumF || []).includes(id)) w.push('The museum still needs one');
    for (const v of X.VILLAGERS || []) { const r = s.requests && s.requests[v.id]; if (r && !r.done && r.f === id) w.push(v.name + ' is hoping for one'); }
    return w;
  }
  function useBug(id, b) {
    const s = S(), bug = X.FINDS[id]; if (!bug || bug.kind !== 'bug' || !(s.pack[id] > 0)) return false;
    const why = careBug(id), on = bugOn();
    if (b && why.length && !X.sure(b, 'Use it? ' + why.join(', and ') + '.')) return false;
    if (b && !why.length && on && !X.sure(b, `Swap? The ${on.name} has ${mmss(secsLeft())} left.`)) return false;
    if (--s.pack[id] <= 0) delete s.pack[id];
    s.tbait = { id, t: Date.now() + (BUG_SECS + (worn('bobber') ? CH_KEEP : 0)) * 1000 };
    G.baitT = 0; lastBaitT = 0; hudKey = '';
    X.writeSave(); X.AU.sfx('plop'); X.toast(`${bug.name} on the hook! ${bugLine(bug).split('.')[0]}.`, 3200);
    return true;
  }

  /* ---- the tackle box (Menu > Tackle) ---- */
  const stars = n => '<span class="stars">' + '★'.repeat(n) + '</span>';
  function tackleHTML() {
    starter(); milestones();
    const s = S(), on = bugOn(), bugs = Object.keys(s.pack || {}).filter(id => X.FINDS[id] && X.FINDS[id].kind === 'bug').sort((a, b) => X.FINDS[b].rarity - X.FINDS[a].rarity);
    let h = '<p class="small tknote">Choose what goes on your line: one bait, one lure and one charm. None of it takes room in your bag.</p>' + luckLine() + '<div class="sec">🪱 Bait</div>';
    if (on) h += `<div class="row tkon">${X.findTag(on.id, 56)}<div class="grow"><b>${X.esc(on.name)} <span class="tag2">On the hook · <span id="tkLeft">${mmss(secsLeft())}</span></span></b><small>${bugLine(on)} Fish come to you without walking.</small></div></div>`;
    h += `<div class="row"><span class="tkemo">🪱</span><div class="grow"><b>Wriggly bait × ${s.bait || 0}</b><small>${on ? 'Waits its turn while a bug is on the hook.' : 'Scatter it with the 🪱 button when you face the water. Barnaby sells it.'}</small></div></div>`;
    h += bugs.length ? bugs.map(id => { const f = X.FINDS[id]; return `<div class="row">${X.findTag(id, 56)}<div class="grow"><b>${X.esc(f.name)} × ${s.pack[id]} ${stars(f.rarity)}</b><small>${bugLine(f)}</small></div><button class="btn p" data-tkbug="${id}">Use</button></div>`; }).join('')
      : '<p class="small dim">No bugs in your bag. Net one and you can put it on your hook here, or from its slot in the bag: each kind draws different fish for about two minutes.</p>';
    h += '<div class="sec">🎣 Lure</div>';
    h += s.lures.length ? '<div class="tkgrid">' + LURES.filter(l => s.lures.includes(l.id)).map(l => card(l, s.lure === l.id, 'tklure')).join('') + '</div>'
      + '<p class="small dim">A lure leans the odds toward some fish and a little away from the rest. It never brings a fish that is not out.</p>'
      : '<p class="small dim">No lures yet. Bramble keeps them in a drawer at the Tackle Shop.</p>';
    h += `<div class="sec">🎐 Charm <small class="tkcount">${s.charms.length} of ${CHARMS.length} found</small></div>`;
    h += '<div class="tkgrid">' + CHARMS.filter(c => s.charms.includes(c.id)).map(c => card(c, s.charm === c.id, 'tkcharm')).join('') + '</div>';
    if (s.charms.length < CHARMS.length) h += '<p class="small dim">Charms are never sold. They turn up as prizes all over the island, and for catching lots of fish.</p>';
    return h;
  }
  function card(it, on, key) {
    return `<button class="tkcard${on ? ' on' : ''}" data-${key}="${it.id}">${img(it.id, 52)}<span class="tkname">${it.name}</span><span class="tksay">${it.say}</span><span class="tkuse">${on ? '✓ In use · tap to take off' : 'Tap to use'}</span></button>`;
  }
  function tackleClick(e, rerender) {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset, s = S();
    if (d.tkbug) { if (useBug(d.tkbug, b)) rerender(); return; }
    if (d.tklure && s.lures.includes(d.tklure)) { s.lure = s.lure === d.tklure ? null : d.tklure; }
    else if (d.tkcharm && s.charms.includes(d.tkcharm)) { s.charm = s.charm === d.tkcharm ? null : d.tkcharm; }
    else return;
    hudKey = ''; X.AU.sfx('pop'); X.writeSave(); rerender();
  }

  /* ---- Barnaby's shelf (shop tab "Lures") ---- */
  /* a lure's price comes from the economy table (X.cost); the row's own price is only the fallback */
  const lprice = l => { const n = X.cost ? X.cost('lure:' + l.id) : null; return n == null ? l.price : n; };
  const needLine = key => { const t = X.needText ? X.needText(key) : ''; return t ? `<span class="need${X.meets(key) ? ' ok' : ''}">Needs ${t}.</span>` : ''; };
  function shopHTML() {
    const s = S();
    return '<p class="small">A lure stays on your line for good. Wear one at a time; change it in your Tackle box (Menu > Bag).</p>' + LURES.map(l => {
      const have = s.lures.includes(l.id), on = s.lure === l.id;
      return `<div class="row${on ? ' tkon' : ''}">${img(l.id, 52)}<div class="grow"><b>${l.name}</b><small>${l.say}${have ? '' : needLine('lure:' + l.id)}</small></div>${have ? `<button class="btn" data-tkwear="${l.id}">${on ? '✓ In use' : 'Use'}</button>` : `<button class="btn p" data-tkbuy="${l.id}" ${X.wallet.canPay(lprice(l)) ? '' : 'disabled'}>${X.wallet.label(lprice(l))}</button>`}</div>`;
    }).join('');
  }
  function shopClick(e, rerender) {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset, s = S();
    if (d.tkbuy) { const l = LBY[d.tkbuy]; if (!l || s.lures.includes(l.id)) return; const p = lprice(l), sav = X.wallet.fromSavings(p); if (!X.wallet.canPay(p)) return;
      if (!X.sure(b, sav > 0 ? `Pay 🐚 ${sav.toLocaleString()} from savings?` : `Buy for 🐚 ${p.toLocaleString()}?`)) return;
      if (!X.wallet.pay(p, 'lure', b)) return;
      s.lures.push(l.id); s.lure = l.id; hudKey = ''; X.AU.sfx('coin'); X.writeSave(); rerender(); X.toast(`${l.name}! It is on your line now.`, 3000); }
    else if (d.tkwear && s.lures.includes(d.tkwear)) { s.lure = s.lure === d.tkwear ? null : d.tkwear; hudKey = ''; X.AU.sfx('pop'); X.writeSave(); rerender(); }
  }

  /* ---- the little corner of the HUD: lure, charm, and the bug on the hook ---- */
  function makeHud() {
    hud = document.createElement('button'); hud.id = 'tkHud'; hud.setAttribute('aria-label', 'Open the tackle box');
    hud.onclick = () => { X.AU.sfx('ui'); X.openMenu('tackle'); };
    document.body.appendChild(hud);
  }
  function update() {
    const s = S(), now = Date.now();
    /* ordinary bait waits while a bug is on the hook: hand it back if it was scattered anyway */
    if (s.tbait) {
      if (G.baitT > lastBaitT + 1) { s.bait = (s.bait || 0) + 1; G.baitT = 0; X.toast(`Your ${X.FINDS[s.tbait.id].name} is still on the hook. The bait waits its turn.`, 2800); }
      else if (G.baitT > 0) G.baitT = 0;
    } else if (hudKey.indexOf('|b1') >= 0) { hudKey = ''; X.toast('The bug bait is used up.', 2200); X.writeSave(); }
    lastBaitT = G.baitT || 0;
    if (!hud) return;
    const show = G.started && G.area === 'island' && (s.lures.length || s.charms.length || s.tbait) && !(s.intro != null && s.intro < 9)
      && !document.body.classList.contains('closeup') && !X.uiOpen();
    const key = (show ? 1 : 0) + '|' + (s.lure || '') + '|' + (s.charm || '') + '|b' + (s.tbait ? 1 + s.tbait.id : 0);
    if (key !== hudKey) {
      hudKey = key; hud.classList.toggle('on', !!show); secShown = -1;
      if (show) hud.innerHTML = (s.tbait ? '<span class="tkb">🪲 <i id="tkHudT"></i></span>' : '') + (s.lure ? img(s.lure, 26) : '<span class="tkno"></span>') + (s.charm ? img(s.charm, 26) : '<span class="tkno"></span>');
    }
    if (s.tbait) { const n = Math.ceil((s.tbait.t - now) / 1000); if (n !== secShown) { secShown = n; const t = mmss(Math.max(0, n)), a = $('tkHudT'), c = $('tkLeft'); if (a) a.textContent = t; if (c) c.textContent = t; } }
  }

  window.NNTackle = {
    LURES, CHARMS, icon, LUCK: { bug: BUG_RARE, place: PLACE_LUCK, lure: LURE_LUCK, lures: PLACE_LURES, clover: CH_RARE },
    init(x) {
      X = x; G = X.G;
      addMods();
      X.menuTabs.push({ k: 'tackle', n: 'Tackle', tab: 'bag', chip: 'Tackle box', order: 20, when: () => !X.meets || X.meets('menu:tackle'), render: tackleHTML, click: tackleClick });
      X.shopTabs.push({ k: 'lures', n: 'Lures', render: shopHTML, click: shopClick });
      X.on('caught', () => { try { milestones(); } catch (e) { console.error(e); } });
      makeHud(); X.hooks.update.push(update);
    },
    giveCharm,
    lure() { return X ? S().lure || null : null; },
    bait() { return X && S().tbait ? S().tbait.id : null; },
    useBug(id) { return X ? useBug(id, null) : false; },
    bugLine(id) { const f = X && X.FINDS[id]; return f && f.kind === 'bug' ? bugLine(f) : ''; },
    weightMul(f) { return X ? weightMul(f) : 1; }
  };
})();
