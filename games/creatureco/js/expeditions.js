'use strict';
/* ============ Expeditions: send an explorer out to find new residents and fossils ============
   Owns park.exped = { v: 1, next, sent, trips: [{ id, d, w, n, s, r, k }], results: [{ id, d, n, day, kind, sp, cnt, cash, t, x, h, wn, seen }], fed: [spId] }
     trips:   d destination id, w explorer's staff id, n explorer's name, s day sent, r day they return, k story seed.
     results: the last few trips. kind 'animal' | 'fossil' | 'cash' | 'none'; sp species id; cnt fossils; cash money found;
              t title, x story text, h "what home it needs", wn warning (research still missing), seen 0/1.
     fed:     species already posted to the Hearthside feed from this park (one post per species).
   Needs research "expeditions" and an explorer (staff.js). Cost goes through CC.econ.spend(cost, 'expeditions').
   Finds are given with CC.animals.grant(spId, why) and CC.animals.grantFossil(n); when those are missing the find
   becomes cash, so the trip is never wasted. Explorers who work faster (pay, Staff training) get home sooner. */
(function () {
  const S = CC.state;
  const esc = s => CC.ui.esc(s);
  const has = id => !!(CC.research && CC.research.has(id));
  const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const lower = s => String(s || '').toLowerCase();

  /* odds: chance of looking for a creature / an animal / fossils once the trip is not empty-handed.
     lands: ground types an animal from there mostly lives on. cap: dearest market price it can bring home. */
  const DESTS = [
    { id: 'jungle', name: 'Misty jungle', icon: '🌿', cost: 2500, days: 2, risk: 0, fame: 0, cap: 7000,
      desc: 'A warm, dripping forest just a short trip away. A good first outing.',
      finds: 'grass and water creatures, forest animals, birds',
      types: ['grass', 'water'], lands: ['grass', 'mud'], habitats: ['aviary'], odds: [.45, .5, .05], fossils: [1, 1], legend: 0,
      story: ['the team hacks a trail through wet leaves.', 'tracks in the mud lead uphill.', 'something is rustling in the canopy above camp.',
        'a waterfall hides a quiet green valley.', 'glowing eyes watch the campfire, then blink away.', 'fresh nibbled fruit means something lives close by.'] },
    { id: 'badlands', name: 'Desert badlands', icon: '🏜', cost: 4000, days: 3, risk: 0, fame: 0, cap: 8000,
      desc: 'Hot, dusty canyons where old bones poke out of the rock.',
      finds: 'fossils, fire and rock creatures, desert and grassland animals',
      types: ['fire', 'rock'], lands: ['sand', 'savanna', 'dirt'], habitats: [], odds: [.3, .25, .45], fossils: [1, 2], legend: 0,
      story: ['the jeep rattles down a dry riverbed.', 'a strange shape sticks out of the canyon wall.', 'the team digs carefully in the midday heat.',
        'warm rocks seem to move when nobody is looking.', 'a dust storm keeps everyone in the tents.', 'hoof prints cross the sand toward a hidden spring.'] },
    { id: 'peaks', name: 'Frozen peaks', icon: '🏔', cost: 6000, days: 3, risk: 1, fame: 20, cap: 12000,
      desc: 'Snowy mountains above the clouds. Cold, steep and very quiet.',
      finds: 'ice and sky creatures, cold-weather animals',
      types: ['ice', 'sky'], lands: ['snow', 'rock'], habitats: [], odds: [.5, .4, .1], fossils: [1, 1], legend: .04,
      story: ['the climb begins at dawn, breath steaming.', 'small round footprints dot the fresh snow.', 'a blizzard pins the team in an ice cave.',
        'something slides down the slope, squeaking happily.', 'the clouds part over a frozen lake.', 'a shadow glides between the peaks.'] },
    { id: 'ruins', name: 'Old ruins', icon: '🏛', cost: 8500, days: 4, risk: 1, fame: 35, cap: 16000,
      desc: 'Crumbling stone halls swallowed by vines. Lanterns flicker by themselves.',
      finds: 'ghost and rock creatures, lots of fossils',
      types: ['ghost', 'rock'], lands: ['rock', 'dirt'], habitats: [], odds: [.45, .1, .45], fossils: [2, 3], legend: .05,
      story: ['a stone door grinds open after a hard push.', 'the torches keep going out, one by one.', 'old carvings show beasts nobody has seen in ages.',
        'a cold giggle echoes down the hallway.', 'the floor of the great hall is full of old bones.', 'a small light follows the team at a polite distance.'] },
    { id: 'trench', name: 'Deep-sea trench', icon: '🌊', cost: 11000, days: 5, risk: 2, fame: 50, cap: 25000,
      desc: 'A little submarine dives where the sunlight ends. Risky, but full of wonders.',
      finds: 'water and electric creatures, sea animals for aquarium tanks',
      types: ['water', 'electric'], lands: ['water'], habitats: ['tank'], odds: [.55, .4, .05], fossils: [1, 2], legend: .08,
      story: ['the submarine sinks into the blue.', 'tiny lights drift past the window like stars.', 'something big bumps the hull, gently.',
        'the sonar pings on a shape circling below.', 'a glowing reef appears out of the dark.', 'the lights flicker as something crackles nearby.'] },
    { id: 'plateau', name: 'Thunder plateau', icon: '⚡', cost: 15000, days: 6, risk: 2, fame: 65, cap: 60000,
      desc: 'A high tableland where the storm never stops. Legends are said to nest here.',
      finds: 'electric, sky and fire creatures, rare animals, and maybe a legend',
      types: ['electric', 'sky', 'fire'], lands: ['savanna', 'rock', 'ash'], habitats: ['aviary'], odds: [.6, .25, .15], fossils: [2, 3], legend: .16,
      story: ['the cliff path is slick with rain.', 'lightning strikes the same rock again and again.', 'huge feathers lie scattered across the grass.',
        'the team waits out the worst of the storm.', 'sparks dance over the puddles at night.', 'a great cry rolls across the plateau.'] },
  ];
  const DEST = {}; DESTS.forEach(d => DEST[d.id] = d);
  const RISK = ['Low', 'Medium', 'High'], EMPTY = [.08, .18, .28];
  const place = d => 'the ' + lower(d.name);

  let pick = null;   // staff id of the explorer chosen to lead the next trip
  const ex = () => S.park && S.park.exped;
  const blank = () => ({ v: 1, next: 1, sent: 0, trips: [], results: [], fed: [] });

  /* ---------- guarded lookups into other modules ---------- */
  const fame = () => (CC.park && +CC.park.fame) || 0;
  const rating = () => (CC.park && +CC.park.rating) || 0;
  const sandbox = () => !!(CC.econ && CC.econ.sandbox && CC.econ.sandbox());
  function explorers(free) { try { return (CC.staff && CC.staff.explorers) ? CC.staff.explorers(free) : []; } catch (e) { return []; } }
  function speedOf(s) { try { return CC.clamp((CC.staff && CC.staff.speed) ? CC.staff.speed(s) : 1, .6, 1.5); } catch (e) { return 1; } }
  const daysFor = (d, s) => Math.max(1, Math.round(d.days / (s ? speedOf(s) : 1)));
  const dexHas = id => ((CC.save && CC.save.data && CC.save.data.dex) || []).includes(id);
  function inPark() { try { return (CC.animals && CC.animals.stats) ? (CC.animals.stats().species || []) : []; } catch (e) { return []; } }
  function infoOf(sp) { try { if (CC.animals && CC.animals.info) return CC.animals.info(sp) || sp; } catch (e) {} return sp; }
  const kindOf = sp => sp.kind || (sp.ctype ? 'creature' : sp.theme === 'dino' ? 'dino' : sp.theme === 'creature' ? 'creature' : 'animal');
  const isRare = sp => !!(sp.legendary || sp.rare || sp.rarity === 'rare' || sp.rarity === 'legendary' || (sp.fame || 0) >= 3);
  function topLand(sp) {
    let best = null, bv = 0;
    for (const k in sp.terrain || {}) if (sp.terrain[k] > bv) { bv = sp.terrain[k]; best = k; }
    return best;
  }
  const landName = id => { const t = (CC.TYPES || []).find(q => q.id === id); return t ? lower(t.name) : id === 'water' ? 'water' : ''; };

  /* Why the screen is locked: '' or a short reason (also shown on the Manage tile). */
  function lockReason() {
    if (!has('expeditions')) return 'Needs research';
    if (!explorers(false).length) return 'Hire an explorer';
    return '';
  }

  /* ---------- what home a find will need ---------- */
  function homeNote(sp) {
    const bits = [], missing = [];
    const I = infoOf(sp);
    if (sp.habitat === 'tank') { bits.push('an aquarium tank'); if (!has('exhibit_tank')) missing.push('aquarium tanks'); }
    else if (sp.habitat === 'aviary') { bits.push('an aviary'); if (!has('exhibit_aviary')) missing.push('aviaries'); }
    else {
      const need = Math.max(1, +I.danger || +sp.danger || 0);
      const F = ((CC.world && CC.world.FENCES) || []).filter(f => f && !f.exhibit && f.strength >= need).sort((a, b) => a.strength - b.strength)[0];
      if (F) {
        bits.push(need > 1 ? `an enclosure with a ${lower(F.name)} or stronger` : 'an ordinary fenced enclosure');
        if (F.research && !has(F.research)) missing.push(lower(F.name) + 's');
      } else bits.push('a fenced enclosure');
      const land = landName(topLand(sp)); if (land) bits.push('mostly ' + land);
    }
    if (sp.space) bits.push(`about ${sp.space} squares of room each`);
    const g = sp.group && sp.group[0];
    const home = `It needs ${bits.join(', ')}.` + (g > 1 ? ` It is happiest in a group of ${g} or more.` : '');
    const warn = missing.length ? `Heads up: you have not researched ${missing.join(' or ')} yet (Manage → Research). Your find will wait until its home is ready.` : '';
    return { home, warn };
  }

  /* ---------- choosing what the team finds ---------- */
  let evoCache = null;
  function evoTargets() {
    const n = Object.keys(CC.SPECIES || {}).length;
    if (evoCache && evoCache.n === n) return evoCache.set;
    const set = new Set();
    for (const id in CC.SPECIES || {}) { const e = CC.SPECIES[id].evolve; const to = e && (e.to || e.into || (typeof e === 'string' ? e : null)); if (to) set.add(to); }
    evoCache = { n, set }; return set;
  }
  function matches(sp, d, kind) {
    const k = kindOf(sp);
    if (k !== kind) return false;
    if (kind === 'creature') return d.types.includes(sp.ctype);
    if (sp.habitat === 'tank' || sp.habitat === 'aviary') return d.habitats.includes(sp.habitat);
    return d.lands.includes(topLand(sp));
  }
  /* kind: 'creature' | 'animal' | 'legend'. Returns a species or null. */
  function pickSpecies(d, kind) {
    const evo = evoTargets(), here = inPark(), stars = rating(), sand = sandbox();
    const cands = []; let total = 0;
    for (const id of CC.SPECIES_ORDER || Object.keys(CC.SPECIES || {})) {
      const sp = CC.SPECIES[id]; if (!sp || !sp.name) continue;
      if (kindOf(sp) === 'dino') continue;                       // dinosaurs come back as fossils, never alive
      if (kind === 'legend') { if (!sp.legendary) continue; }
      else {
        if (sp.legendary || evo.has(id)) continue;               // grown-up forms have to be raised, legends need the legend roll
        if (!matches(sp, d, kind)) continue;
        if ((+infoOf(sp).price || +sp.price || 0) > d.cap) continue;
        if (!sand && (sp.fame || 0) > stars + 2) continue;       // a little beyond the market, never wildly beyond the player's stage
      }
      let w = 1;
      if (!dexHas(id)) w *= 4;                                   // mostly species the player has never owned
      else if (!here.includes(id)) w *= 1.5;
      if (homeNote(sp).warn) w *= .4;                            // less often something they can't house yet
      cands.push([sp, w]); total += w;
    }
    if (!cands.length) return null;
    let r = Math.random() * total;
    for (const [sp, w] of cands) { if ((r -= w) <= 0) return sp; }
    return cands[cands.length - 1][0];
  }
  /* How many kinds from this destination the player has never owned (for the "might find" line). */
  function newKinds(d) {
    const evo = evoTargets(); let n = 0;
    for (const id in CC.SPECIES || {}) {
      const sp = CC.SPECIES[id];
      if (!sp || sp.legendary || evo.has(id) || dexHas(id)) continue;
      if (matches(sp, d, 'creature') || matches(sp, d, 'animal')) n++;
    }
    return n;
  }

  /* ---------- coming home ---------- */
  const an = w => (/^[aeiou]/i.test(w) ? 'an ' : 'a ') + w;
  function giveCash(amount) { const v = Math.max(50, Math.round(amount / 50) * 50); if (CC.econ) CC.econ.earn(v, 'expeditions'); return v; }
  function resolve(t) {
    const E = ex(), d = DEST[t.d] || DESTS[0];
    const res = { id: t.id, d: d.id, n: t.n, day: S.park.day, kind: 'none', sp: null, cnt: 0, cash: 0, t: '', x: '', h: '', wn: '', seen: 0 };
    let want = null, sp = null;
    if (Math.random() >= EMPTY[d.risk]) {
      if (Math.random() < d.legend) { sp = pickSpecies(d, 'legend'); if (sp) want = 'animal'; }
      if (!want) {
        const r = Math.random();
        want = r < d.odds[0] ? 'creature' : r < d.odds[0] + d.odds[1] ? 'animal' : 'fossil';
        if (want !== 'fossil') {
          sp = pickSpecies(d, want) || pickSpecies(d, want === 'creature' ? 'animal' : 'creature');
          want = sp ? 'animal' : 'fossil';
        }
      }
    }
    if (want === 'animal' && sp) {
      let ok = false;
      try { ok = !!(CC.animals && typeof CC.animals.grant === 'function') && CC.animals.grant(sp.id, 'From your expedition') !== false; } catch (e) { console.error('[exped] grant', e); }
      if (ok) {
        const note = homeNote(sp), rare = isRare(sp);
        res.kind = 'animal'; res.sp = sp.id;
        res.t = sp.legendary ? `A legendary ${sp.name}!` : rare ? `A rare ${sp.name}!` : `${t.n} found ${an(sp.name)}!`;
        res.x = `${t.n} came home from ${place(d)} with ${an(sp.name)}. It is yours for free: pick it from Build → Animals and place it in a good home.`
          + (dexHas(sp.id) ? '' : ' That is a new kind for your Zoodex.');
        res.h = note.home; res.wn = note.warn;
        if ((rare || sp.legendary) && !sandbox() && !E.fed.includes(sp.id)) {
          E.fed.push(sp.id);
          try { CC.hub.feed('loot', `found ${sp.legendary ? 'a legendary' : 'a rare'} ${sp.name} on an expedition to ${place(d)}!`); } catch (e) {}
        }
      } else {   // the animals module can't take it (still being built): a sanctuary adopts it and thanks the zoo
        res.kind = 'cash'; res.cash = giveCash((+sp.price || d.cost) * .5);
        res.t = 'A thank-you reward';
        res.x = `${t.n} rescued ${an(sp.name)} in ${place(d)} and took it to a wildlife sanctuary. They sent ${CC.fmtMoney(res.cash)} to say thanks.`;
      }
    } else if (want === 'fossil') {
      const n = rnd(d.fossils[0], d.fossils[1]);
      let ok = false;
      try { ok = !!(CC.animals && typeof CC.animals.grantFossil === 'function') && CC.animals.grantFossil(n) !== false; } catch (e) { console.error('[exped] grantFossil', e); }
      if (ok) {
        res.kind = 'fossil'; res.cnt = n;
        res.t = n === 1 ? 'A fossil!' : `${n} fossils!`;
        res.x = `${t.n} dug up ${n === 1 ? 'a fossil' : n + ' fossils'} in ${place(d)}. ${n === 1 ? 'It has' : 'They have'} been sent to your fossil lab.`;
        res.h = has('paleo') ? 'Open your fossil lab to see what you can bring back to life.' : 'Fossils become dinosaurs in a fossil lab. Research "Fossil lab" to build one. Your fossils will keep.';
      } else {
        res.kind = 'cash'; res.cash = giveCash(n * 900);
        res.t = 'Old bones for the museum';
        res.x = `${t.n} dug up old bones in ${place(d)}. A museum paid ${CC.fmtMoney(res.cash)} for them.`;
      }
    } else {
      res.cash = giveCash(d.cost * .2);
      res.t = 'No luck this time';
      res.x = `${t.n} searched ${place(d)} from end to end and found only footprints. A nature magazine paid ${CC.fmtMoney(res.cash)} for the photos, and people are talking about your zoo.`;
      try { if (CC.park && CC.park.addFame) CC.park.addFame(1); } catch (e) {}
    }
    return res;
  }
  function setBackAlert() {
    const E = ex(); if (!CC.alerts) return;
    const r = E && E.results.find(q => !q.seen);
    if (r) CC.alerts.set('exped:back', { text: `${r.n} is back from an expedition. Tap to see what they found.`, kind: 'info', open: open });
    else CC.alerts.clear('exped:back');
  }
  function comeHome(t) {
    const E = ex();
    let res = null;
    try { res = resolve(t); } catch (e) { console.error('[exped] resolve', e); }
    const i = E.trips.indexOf(t); if (i >= 0) E.trips.splice(i, 1);
    try { if (CC.staff && CC.staff.setAway) CC.staff.setAway(t.w, 0); } catch (e) { console.error('[exped] setAway', e); }
    if (!res) return;
    E.results.unshift(res); if (E.results.length > 6) E.results.length = 6;
    const good = res.kind !== 'none';
    CC.news(`${t.n} is back from ${place(DEST[res.d] || DESTS[0])}. ${res.t}`, good ? 'good' : 'info');
    if (good) {
      const sp = res.sp && CC.SPECIES[res.sp];
      if (CC.fx && CC.fx.banner) CC.fx.banner(res.t, 'Your expedition is home', sp && (sp.legendary || isRare(sp)) ? 'gold' : 'good');
      CC.sfx('fanfare');
    }
    setBackAlert();
  }

  /* ---------- sending a team ---------- */
  function leader() {
    const free = explorers(true);
    return free.find(s => s.id === pick) || free[0] || null;
  }
  function destLock(d) {
    if (sandbox()) return '';
    return fame() < d.fame ? `Needs ${d.fame} fame. Your zoo has ${Math.floor(fame())}.` : '';
  }
  function send(destId, staffId) {
    const E = ex(), d = DEST[destId]; if (!E || !d) return false;
    const why = lockReason();
    if (why) { CC.ui.toast(why === 'Needs research' ? 'Research "Expeditions" first. See Manage → Research.' : 'Hire an explorer to lead the trip.', 'bad'); CC.sfx('error'); return false; }
    const dl = destLock(d); if (dl) { CC.ui.toast(dl, 'bad'); CC.sfx('error'); return false; }
    const free = explorers(true), s = (staffId != null && free.find(q => q.id === staffId)) || leader();
    if (!s) { CC.ui.toast('All your explorers are away. Wait for one to come home, or hire another.', 'bad'); CC.sfx('error'); return false; }
    if (!CC.staff || !CC.staff.setAway) return false;
    if (!CC.econ.spend(d.cost, 'expeditions')) return false;
    const days = daysFor(d, s), day = S.park.day;
    const t = { id: E.next++, d: d.id, w: s.id, n: s.name, s: day, r: day + days, k: rnd(0, 999) };
    E.trips.push(t); E.sent = (E.sent || 0) + 1;
    CC.staff.setAway(s.id, t.r);
    CC.news(`${s.name} set off for ${place(d)}. Back in ${days} day${days > 1 ? 's' : ''}.`, 'info');
    CC.sfx('build');
    if (CC.save && CC.save.soon) CC.save.soon();
    return true;
  }

  /* ---------- the screen ---------- */
  const backText = t => { const n = t.r - S.park.day; return n <= 0 ? 'Home any moment now' : n === 1 ? 'Back tomorrow' : `Back in ${n} days`; };
  const fracOf = t => CC.clamp((S.park.day + (S.park.hour || 0) / 24 - t.s) / Math.max(1, t.r - t.s), 0, 1);
  function storyOf(t) {
    const d = DEST[t.d] || DESTS[0], total = t.r - t.s, upTo = CC.clamp(S.park.day - t.s + 1, 1, total);
    const out = [];
    for (let n = Math.max(1, upTo - 1); n <= upTo; n++) {
      const line = n >= total && total > 1 ? 'the team packs up and heads for home.' : d.story[(t.k + n * 5) % d.story.length];
      out.push(`<p class="ex-story${n === upTo ? '' : ' dim'}"><b>Day ${n}:</b> ${esc(line)}</p>`);
    }
    return out.join('');
  }
  function tripHtml(t) {
    const d = DEST[t.d] || DESTS[0];
    return `<div class="ex-card ex-away"><div class="ex-top"><i>${d.icon}</i><div><b>${esc(t.n)} · ${esc(d.name)}</b><small data-live="ex-b-${t.id}">${esc(backText(t))}</small></div></div>`
      + `<div class="ex-bar"><em data-live="ex-p-${t.id}" style="width:${Math.round(fracOf(t) * 100)}%"></em></div><div data-live="ex-s-${t.id}">${storyOf(t)}</div></div>`;
  }
  function resultHtml(r) {
    const d = DEST[r.d] || DESTS[0];
    return `<div class="ex-card ex-res ${r.kind === 'none' ? 'ex-none' : 'ex-win'}"><div class="ex-top"><i>${r.kind === 'animal' ? '🎁' : r.kind === 'fossil' ? '🦴' : r.kind === 'cash' ? '💰' : '👣'}</i><div><b>${esc(r.t)}</b><small>${esc(r.n)} · ${esc(d.name)}</small></div></div>`
      + `<p class="small">${esc(r.x)}</p>` + (r.h ? `<p class="small"><b>${esc(r.h)}</b></p>` : '') + (r.wn ? `<p class="small ex-warn">${esc(r.wn)}</p>` : '')
      + `<div class="ex-acts">${r.kind === 'animal' ? `<button class="btn sm primary" data-place="${r.id}">Place it now</button>` : ''}<button class="btn sm" data-seen="${r.id}">${r.kind === 'animal' ? 'Later' : 'OK'}</button></div></div>`;
  }
  function destHtml(d, lead, locked) {
    const dl = destLock(d), days = daysFor(d, lead), nk = newKinds(d);
    const slow = lead && days > d.days ? ` (${esc(lead.name)} is slow: low pay)` : '';
    let btn;
    if (dl) btn = `<p class="small ex-lock">🔒 ${esc(dl)}</p>`;
    else if (locked) btn = '';
    else if (!lead) btn = '<p class="small dim">All your explorers are away.</p>';
    else btn = `<button class="btn sm primary" data-go="${d.id}">Send ${esc(lead.name)} · ${CC.fmtMoney(d.cost)}</button>`;
    return `<div class="ex-card${dl ? ' ex-off' : ''}"><div class="ex-top"><i>${d.icon}</i><div><b>${esc(d.name)}</b><small>${esc(d.desc)}</small></div></div>`
      + `<div class="ex-facts"><span>${CC.fmtMoney(d.cost)}</span><span>${days} day${days > 1 ? 's' : ''}${slow}</span><span class="ex-r${d.risk}">${RISK[d.risk]} risk</span></div>`
      + `<p class="small"><b>Might find:</b> ${esc(d.finds)}.${nk ? ` <span class="ex-new">${nk} kind${nk > 1 ? 's' : ''} you have never had.</span>` : ''}</p>${btn}</div>`;
  }
  const panel = () => {
    const E = ex() || blank(), why = lockReason(), lead = leader(), free = explorers(true), all = explorers(false);
    const fresh = E.results.filter(r => !r.seen), old = E.results.filter(r => r.seen).slice(0, 3);
    let html = '<p class="small ex-intro"><b>Send an explorer on a trip to find new animals, creatures and fossils.</b> You pay once, wait a few days, and keep whatever they bring home for free. Some trips find nothing, and riskier places hide better finds.</p>';
    if (why) {
      const r = has('expeditions');
      html += '<div class="ex-card ex-steps"><b>Two things to do first</b>'
        + `<div class="ex-step"><span>${r ? '✅' : '1.'} Research "Expeditions"</span>${r ? '' : '<button class="btn sm" data-res="1">Open research</button>'}</div>`
        + `<div class="ex-step"><span>${all.length ? '✅' : '2.'} Hire an explorer${CC.staff && CC.staff.ROLES && CC.staff.ROLES.explorer ? ` (${CC.fmtMoney(CC.staff.ROLES.explorer.wage)} a day)` : ''}</span>${all.length ? '' : `<button class="btn sm" data-hire="1">${r ? 'Hire explorer' : '🔒 Hire explorer'}</button>`}</div></div>`;
    }
    html += fresh.map(resultHtml).join('');
    if (E.trips.length) html += '<h4 class="ex-h">Away right now</h4>' + E.trips.map(tripHtml).join('');
    if (!why) {
      html += '<h4 class="ex-h">Where to?</h4>';
      if (lead) html += `<div class="ex-lead"><span>Leader: <b>${esc(lead.name)}</b></span>${free.length > 1 ? '<button class="btn sm" data-next="1">Change</button>' : ''}</div>`;
      else html += `<div class="ex-lead"><span>Everyone is away.</span><button class="btn sm" data-hire="1">Hire another explorer</button></div>`;
    } else html += '<h4 class="ex-h">Places to explore</h4>';
    html += DESTS.map(d => destHtml(d, lead, !!why)).join('');
    html += '<p class="dim small">More fame opens more places. Fame grows as your star rating grows.</p>';
    if (old.length) html += '<h4 class="ex-h">Earlier trips</h4>' + old.map(r => `<p class="small dim">Day ${r.day}: ${esc((DEST[r.d] || DESTS[0]).name)}. ${esc(r.t)}</p>`).join('');
    return {
      title: 'Expeditions', wide: true,
      sub: why ? '🔒 ' + why : `${E.trips.length ? E.trips.length + ' away' : 'Nobody away'} · ${E.sent || 0} trip${E.sent === 1 ? '' : 's'} so far · Fame ${Math.floor(fame())}`,
      html,
      wire(root) {
        const on = (sel, fn) => root.querySelectorAll(sel).forEach(b => { b.onclick = () => fn(b); });
        on('[data-go]', b => { if (send(b.dataset.go, lead && lead.id)) CC.ui.refreshPanel(); });
        on('[data-next]', () => { const i = free.indexOf(lead); pick = free[(i + 1) % free.length].id; CC.sfx('click'); CC.ui.refreshPanel(); });
        on('[data-res]', () => { CC.sfx('click'); if (CC.park && CC.park.openResearch) CC.park.openResearch(); else CC.ui.toast('Open Manage → Research.'); });
        on('[data-hire]', () => {
          if (!has('expeditions')) { CC.ui.toast('Research "Expeditions" first. See Manage → Research.', 'bad'); CC.sfx('error'); return; }
          CC.sfx('click');
          if (CC.staff && CC.staff.hireAtEntrance) { CC.staff.hireAtEntrance('explorer'); if (CC.ui.panelOpen()) CC.ui.refreshPanel(); }
          else if (CC.ui.openTray) CC.ui.openTray('staff');
        });
        const mark = id => { const r = E.results.find(q => q.id === +id); if (r) r.seen = 1; setBackAlert(); if (CC.save && CC.save.soon) CC.save.soon(); };
        on('[data-seen]', b => { CC.sfx('click'); mark(b.dataset.seen); CC.ui.refreshPanel(); });
        on('[data-place]', b => { CC.sfx('click'); mark(b.dataset.place); if (CC.ui.openTray) CC.ui.openTray('animals'); else CC.ui.refreshPanel(); });
      },
      update(root) {
        for (const t of E.trips) {
          CC.ui.live(root, 'ex-b-' + t.id, esc(backText(t)));
          CC.ui.live(root, 'ex-s-' + t.id, storyOf(t));
          const bar = root.querySelector(`[data-live="ex-p-${t.id}"]`); if (bar) bar.style.width = Math.round(fracOf(t) * 100) + '%';
        }
      },
    };
  };
  function open() { if (!S.park) return; CC.ui.openPanel(panel, 'expeditions'); }

  CC.ui.addManage({ id: 'expeditions', get name() { const w = S.park ? lockReason() : ''; return w ? 'Expeditions 🔒' : 'Expeditions'; }, icon: '🧭', order: 45, open });

  /* ---------- styles ---------- */
  const css = document.createElement('style');
  css.textContent = `.ex-intro{margin:0 0 8px}.ex-h{margin:12px 0 4px;font-size:15px}
.ex-card{border:2px solid #d8c49a;border-radius:8px;background:#fff8e6;padding:8px;margin:6px 0}.ex-card p{margin:6px 0 0}
.ex-card.ex-off{opacity:.75;background:#f0e8d4}.ex-card.ex-win{border-color:#5fb83a;background:#eefbe2}.ex-card.ex-none{border-color:#b9a57c}.ex-card.ex-away{border-style:dashed}
.ex-top{display:flex;gap:8px;align-items:flex-start}.ex-top i{font-style:normal;font-size:26px;line-height:1.1}.ex-top b{display:block}.ex-top small{display:block;color:#6b5434;font-size:13px}
.ex-facts{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}.ex-facts span{font-size:13px;font-weight:800;padding:2px 8px;border-radius:10px;background:#f0dfb4}
.ex-facts .ex-r0{background:#cdeab8}.ex-facts .ex-r1{background:#f8e08a}.ex-facts .ex-r2{background:#f5b8a4}
.ex-new{color:#2f7a1a;font-weight:800}.ex-lock,.ex-warn{color:#a0402a;font-weight:800}
.ex-card .btn{margin-top:8px}.ex-acts{display:flex;flex-wrap:wrap;gap:8px}
.ex-bar{height:12px;border:2px solid #3a2a1a;border-radius:6px;background:#fffaf0;overflow:hidden;margin-top:8px}.ex-bar em{display:block;height:100%;background:#5fb83a;transition:width .4s}
.ex-story{font-size:13px}.ex-lead,.ex-step{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin:6px 0}.ex-step .btn,.ex-lead .btn{margin-top:0}`;
  document.head.appendChild(css);

  /* ---------- the system ---------- */
  CC.systems.push({
    name: 'expeditions',
    init(p) { p.exped = blank(); pick = null; },
    load(p) {
      const E = p.exped = Object.assign(blank(), p.exped);
      for (const k of ['trips', 'results', 'fed']) if (!Array.isArray(E[k])) E[k] = [];
      E.trips = E.trips.filter(t => t && DEST[t.d] && t.r != null);
      for (const t of E.trips) E.next = Math.max(E.next, t.id + 1);
      pick = null;
      // keep the staff side in step: whoever leads a trip is away until it ends
      try { if (CC.staff && CC.staff.setAway && CC.staff.member) for (const t of E.trips) { const s = CC.staff.member(t.w); if (s && !s.away && t.r > p.day) CC.staff.setAway(s.id, t.r); } } catch (e) {}
      setBackAlert();
    },
    unload() { pick = null; },
    day(d) {
      const E = ex(); if (!E) return;
      const due = E.trips.filter(t => d >= t.r);
      if (!due.length) return;
      const idle = !CC.ui.panelOpen() && !(CC.tools && CC.tools.cur);
      for (const t of due) comeHome(t);
      if (CC.save && CC.save.soon) CC.save.soon();
      if (idle && E.results.some(r => !r.seen)) open();   // nothing else on screen: show what they found
      else if (CC.ui.panelOpen()) CC.ui.refreshPanel();
    },
  });

  CC.expeditions = {
    DESTS,
    open,                                   // open() shows the Expeditions screen
    send,                                   // send(destId, staffId?) → bool (pays, explorer leaves)
    locked: lockReason,                     // locked() → '' | 'Needs research' | 'Hire an explorer'
    active: () => (ex() ? ex().trips : []), // trips in progress: [{ id, d, w, n, s, r, k }]
    /* Short text for the hub status line, or '' when nobody is away. */
    status() { const E = ex(); if (!E || !E.trips.length) return ''; const t = E.trips[0]; return `exploring ${place(DEST[t.d] || DESTS[0])}`; },
  };
})();
