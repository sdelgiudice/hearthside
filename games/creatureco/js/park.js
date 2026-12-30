/* ============ Park: research, star rating and fame, money window, maps, goals and medals, hub scores ============
   Owns park.parkd = { research: { done: [ids], cur: id|null, prog: {id: days} }, fame, medal, star (best whole stars so far), guestsTotal }
   and park.rating (top level, shown in the park list). See docs/API.md.
   v3: park.hard (hardcore on right now) and park.hardTag (hardcore since day 1 and never switched off; this is
   what leaderboards get). The Grand Zoo map (expanding zoo) and its zones live in zones.js; this file gives it
   the map tools (CC.park.mapgen) and the goal helpers, and asks CC.zones for that park's goals.

   Rating (v2): seven parts, each 0–1: Animals 25% (average animal happiness), Guests 20% (average guest happiness),
   Variety 20% (species ÷ 14, + 0.1 per extra theme, + 0.1 for a legendary), Cleanliness 10%, Looks 10%, Staffing 7%,
   Money 8%. Stars = 5 × the weighted sum, but a small zoo can only go so far: the most stars a zoo can have is
   1.5 + 0.25 × species (2 species → 2★, 6 → 3★, 10 → 4★, 14 → 5★; half a star with no animals). Loans and debt
   take a little off. A zoo with no animals is not marked down for staffing, and a zoo with no guests yet scores
   "okay" for guests. Every weak part gives exactly one tip with a button (CC.park.tips()).
   Fame drifts toward stars × 20 each day (plus VIP reviews). Guests' fair entry fee lives in guests.js.
   Research costs $200–$1,200 a day for 3–6 days; the dinosaur path (fences → fossil lab → giants) takes about
   23 days of research and roughly $20,000, plus the lab itself. */
(function () {
  'use strict';
  const S = CC.state, N = CC.N, V = N + 1, T = CC.terrain;
  const esc = s => CC.ui.esc(s);
  const sandbox = () => !!S.park && S.park.mode === 'sandbox';
  const num = (...vals) => { for (const v of vals) { if (typeof v === 'number' && isFinite(v)) return v; } return 0; };
  const frac01 = v => { v = num(v); return v > 1.001 ? CC.clamp(v / 100, 0, 1) : CC.clamp(v, 0, 1); };
  const MEDAL_NAMES = ['', 'bronze', 'silver', 'gold'], MEDAL_ICONS = ['', '🥉', '🥈', '🥇'];

  /* ---------- styles (injected once, lazily) ---------- */
  let styled = false;
  function style() {
    if (styled) return; styled = true;
    const s = document.createElement('style');
    s.textContent = `
.pk-stars{font:400 26px "Lilita One",sans-serif;color:#d99a10;text-align:center;letter-spacing:2px}
.pk-stars small{font:800 14px Nunito,sans-serif;color:#6b5434;letter-spacing:0;margin-left:6px}
.pk-h{font:400 16px "Lilita One",sans-serif;color:var(--green2);margin:10px 0 4px}
.pk-tips{margin:4px 0;padding-left:18px}.pk-tips li{margin:2px 0}
.pk-chart{display:flex;align-items:stretch;height:70px;gap:2px;border:2px solid var(--ink);border-radius:6px;background:#fffaf0;padding:2px;margin:4px 0}
.pk-col{flex:1;position:relative}
.pk-col i{position:absolute;left:0;right:0;border-radius:2px}
.pk-col i.p{bottom:50%;background:#5fb83a}.pk-col i.n{top:50%;background:#e0553a}
.pk-mid{position:absolute;left:0;right:0;top:50%;border-top:1px dashed #b89a6a}
.pk-row{display:flex;align-items:center;gap:6px;justify-content:space-between;margin:6px 0}
.pk-row .btn{flex:none}
.pk-fee{font:400 22px "Lilita One",sans-serif;min-width:64px;text-align:center}
.pk-rs{border:2px solid var(--ink);border-radius:8px;padding:6px 8px;margin:4px 0;background:#fffaf0}
.pk-rs.done{background:#e3f5d6}.pk-rs.locked{opacity:.6}.pk-rs.active{background:#fff0b8}
.pk-rs b{display:block}.pk-rs .pk-rl{display:flex;justify-content:space-between;align-items:center;gap:6px;margin-top:4px}
.pk-goal{border:2px solid var(--ink);border-radius:8px;padding:6px 8px;margin:4px 0;background:#fffaf0}
.pk-goal.won{background:#fff0b8}
.pk-goal div{display:flex;justify-content:space-between;font-size:13px}
.pk-big{font-size:48px;text-align:center;line-height:1.1}
.pk-un{display:flex;flex-wrap:wrap;gap:4px;margin:4px 0 2px}
.pk-un span{display:inline-flex;align-items:center;gap:3px;padding:1px 7px;border:1.5px solid #c9b388;border-radius:10px;background:#fff;font-size:12px;font-weight:800}
.pk-un img{width:22px;height:22px;object-fit:contain}
.pk-tip{display:flex;align-items:center;justify-content:space-between;gap:8px;border:2px solid var(--ink);border-radius:8px;padding:6px 8px;margin:4px 0;background:#fffaf0;font-size:14px}
.pk-tip .btn{flex:none}
.pk-head{border:2px solid var(--ink);border-radius:8px;padding:8px 10px;margin:6px 0;background:#fffaf0}
.pk-head b{font-size:15px}.pk-head.good{background:#e3f5d6}.pk-head.bad{background:#fde0d6}
.pk-part{display:flex;align-items:center;gap:6px}.pk-part .bar{flex:1}
.pk-feel{text-align:center;font-weight:800;margin:2px 0}
.pk-hard{display:inline-block;padding:0 7px;border-radius:9px;background:#c8401a;color:#fff;font-size:12px;font-weight:800}
`;
    document.head.appendChild(s);
  }

  /* ================= Research ================= */
  const GROUPS = ['Fences', 'Habitats', 'Exhibits', 'Food and shops', 'Rides and shows', 'Creatures', 'Dinosaurs', 'Expeditions', 'Staff'];
  const RS = [
    { id: 'fence_chain',     group: 'Fences',         name: 'Chain-link fences',    cost: 200, days: 3, req: [], desc: 'Tougher fences that hold big cats and bears.' },
    { id: 'fence_stone',     group: 'Fences',         name: 'Stone walls',          cost: 400, days: 4, req: ['fence_chain'], desc: 'Very strong walls for heavy, pushy animals.' },
    { id: 'fence_electric',  group: 'Fences',         name: 'Electric fences',      cost: 700, days: 5, req: ['fence_stone'], desc: 'Shocking fences strong enough for dinosaurs.' },
    { id: 'enrich_shelters', group: 'Habitats',       name: 'Animal shelters',      cost: 200, days: 3, req: [], desc: 'Shelters and caves where animals can rest and hide.' },
    { id: 'enrich_toys',     group: 'Habitats',       name: 'Toys and climbing',    cost: 300, days: 3, req: ['enrich_shelters'], desc: 'Toys and climbing frames that keep animals busy and happy.' },
    { id: 'food_more',       group: 'Food and shops', name: 'Bigger menu',          cost: 200, days: 3, req: [], desc: 'More food stands for hungry guests.' },
    { id: 'gift_shop',       group: 'Food and shops', name: 'Gift shops',           cost: 350, days: 4, req: ['food_more'], desc: 'Souvenir shops that bring in extra money.' },
    { id: 'marketing',       group: 'Food and shops', name: 'Advertising',          cost: 500, days: 4, req: [], desc: 'Posters and radio ads bring a quarter more visitors.', perk: 'A quarter more visitors every day' },
    { id: 'creature_lore',   group: 'Creatures',      name: 'Creature studies',     cost: 300, days: 4, req: [], desc: 'Learn to care for more kinds of creatures.' },
    { id: 'creature_lore2',  group: 'Creatures',      name: 'Advanced creature studies', cost: 700, days: 6, req: ['creature_lore'], desc: 'Unlocks the rarest and most powerful creatures.' },
    { id: 'paleo',           group: 'Dinosaurs',      name: 'Fossil lab',           cost: 600, days: 5, req: [], desc: 'Build a fossil lab and hatch your first dinosaurs.' },
    { id: 'paleo_big',       group: 'Dinosaurs',      name: 'Giant dinosaurs',      cost: 1200, days: 6, req: ['paleo', 'fence_electric'], desc: 'Hatch the biggest and fiercest dinosaurs.' },
    { id: 'vet_med',         group: 'Staff',          name: 'Better medicine',      cost: 300, days: 3, req: [], desc: 'Vets heal sick animals faster.', perk: 'Vets work 40% faster' },
    { id: 'staff_training',  group: 'Staff',          name: 'Staff training',       cost: 400, days: 4, req: [], desc: 'All staff work faster and better.', perk: 'All staff work 25% faster' },
    // v3
    { id: 'exhibit_tank',    group: 'Exhibits',        name: 'Aquarium tanks',       cost: 400, days: 4, req: [], desc: 'Glass tanks full of water for swimmers and sea life.' },
    { id: 'exhibit_aviary',  group: 'Exhibits',        name: 'Aviaries',             cost: 400, days: 4, req: [], desc: 'Big netted homes for birds and other flyers.' },
    { id: 'exhibit_themes',  group: 'Exhibits',        name: 'Themed creature biomes', cost: 600, days: 5, req: ['creature_lore'], desc: 'Special centerpieces, like a volcano vent or a crystal cave, that creatures love.' },
    { id: 'viewing',         group: 'Exhibits',        name: 'Viewing towers and glass walls', cost: 350, days: 4, req: [], desc: 'Give guests a much better look at your animals.' },
    { id: 'rides_jeep',      group: 'Rides and shows', name: 'Jeep safari',          cost: 500, days: 4, req: [], desc: 'A bumpy jeep tour past your enclosures. Guests pay to ride.' },
    { id: 'rides_monorail',  group: 'Rides and shows', name: 'Monorail',             cost: 800, days: 5, req: ['rides_jeep'], desc: 'A smooth train on a rail above the zoo.' },
    { id: 'rides_sky',       group: 'Rides and shows', name: 'Skyride',              cost: 900, days: 5, req: ['rides_jeep'], desc: 'Cable cars that float over the park.' },
    { id: 'shows',           group: 'Rides and shows', name: 'Show arena and trainers', cost: 600, days: 5, req: [], desc: 'Build an arena and hire trainers to put on animal shows.', perk: 'Hire trainers' },
    { id: 'expeditions',     group: 'Expeditions',     name: 'Expeditions',          cost: 500, days: 4, req: [], desc: 'Send explorers out to find wild animals and fossils.', perk: 'Hire explorers' },
  ];
  const RSD = {}; RS.forEach(r => RSD[r.id] = r);
  let done = new Set();
  const rd = () => S.park && S.park.parkd && S.park.parkd.research;

  const research = CC.research = {
    DEFS: RSD, GROUPS,
    def: id => RSD[id] || null,
    has(id) {
      if (!id || !RSD[id]) return true;               // null, or an id this tree doesn't know: never block
      if (sandbox()) return true;
      return done.has(id);
    },
    ready(id) { const r = RSD[id]; return !!r && !research.has(id) && r.req.every(q => research.has(q)); },
    state(id) {
      if (research.has(id)) return 'done';
      const d = rd(); if (d && d.cur === id) return 'active';
      return research.ready(id) ? 'ready' : 'locked';
    },
    progress(id) { const d = rd(); return d ? num((d.prog || {})[id]) : 0; },
    list: () => RS.map(r => ({ ...r, state: research.state(r.id), progress: research.progress(r.id) })),
    current() {
      const d = rd(); if (!d || !d.cur || !RSD[d.cur]) return null;
      const r = RSD[d.cur], prog = research.progress(r.id);
      return { id: r.id, name: r.name, cost: r.cost, days: r.days, prog, frac: CC.clamp(prog / r.days, 0, 1) };
    },
    start(id) {
      const d = rd(); if (!d || !research.ready(id)) return false;
      if (!CC.econ.can(RSD[id].cost)) { CC.ui.toast('Not enough money to start research.', 'bad'); CC.sfx('error'); return false; }
      d.cur = id; CC.news(`Research started: ${RSD[id].name}.`, 'info'); return true;
    },
    cancel() { const d = rd(); if (!d || !d.cur) return; CC.news(`Research paused: ${RSD[d.cur].name}. Progress is kept.`, 'info'); d.cur = null; },
    finish(id) {
      const d = rd(); if (!d) return;
      if (!d.done.includes(id)) d.done.push(id); done.add(id);
      if (d.cur === id) d.cur = null; delete d.prog[id];
      const got = unlocks(id).map(u => u.name);
      const what = got.length ? 'New: ' + got.slice(0, 4).join(', ') + (got.length > 4 ? ` and ${got.length - 4} more` : '') : RSD[id].desc;
      CC.news(`Research done: ${RSD[id].name}! ${what}${got.length ? '.' : ''}`, 'good'); CC.sfx('unlock');
      if (CC.fx && CC.fx.banner) CC.fx.banner('Research done', `${RSD[id].name}. ${what}`, 'good');
      CC.ui.refreshTray(); if (CC.ui.panelOpen()) CC.ui.refreshPanel();
    },
    unlocks: id => unlocks(id),
    /* A free gift of a finished project (zone rewards). Returns true if it was new. */
    grant(id) {
      const d = rd(); if (!d || !RSD[id] || done.has(id)) return false;
      if (!d.done.includes(id)) d.done.push(id); done.add(id);
      if (d.cur === id) d.cur = null; if (d.prog) delete d.prog[id];
      try { CC.ui.refreshTray(); } catch (e) {}
      return true;
    },
  };
  /* What a project gives you: [{ name, icon (picture URL or '') }]. Looked up from what the other files define. */
  const unlockCache = {};
  function unlocks(id) {
    if (unlockCache[id]) return unlockCache[id];
    const out = [], r = RSD[id]; if (!r) return out;
    try {
      const W = CC.world;
      for (const f of (W && W.FENCES) || []) if (f.research === id) out.push({ name: f.name, icon: '' });
      for (const k in (W && W.DEFS) || {}) { const d = W.DEFS[k]; if (d.research === id) out.push({ name: d.name, icon: '' }); }
      for (const sid of CC.SPECIES_ORDER || Object.keys(CC.SPECIES || {})) { const sp = CC.SPECIES[sid]; if (sp && sp.research === id && (sp.buyable !== false || sp.theme === 'dino')) out.push({ name: sp.name, sp: sid, icon: '' }); }
    } catch (e) {}
    if (r.perk) out.push({ name: r.perk, icon: '' });
    if (CC.SPECIES && CC.world && Object.keys(CC.world.DEFS || {}).length) unlockCache[id] = out;
    return out;
  }
  function unlocksHtml(id, pictures) {
    const u = unlocks(id); if (!u.length) return '';
    return '<div class="pk-un">' + u.map(x => {
      let pic = '';
      if (pictures && x.sp && CC.models && CC.models.icon) { try { const src = CC.models.icon(x.sp); if (src) pic = `<img src="${src}" alt="">`; } catch (e) {} }
      return `<span>${pic}${esc(x.name)}</span>`;
    }).join('') + '</div>';
  }
  function researchHour() {
    const d = rd(); if (!d || !d.cur || sandbox()) return;
    const r = RSD[d.cur]; if (!r) { d.cur = null; return; }
    if (S.park.money < 0) { CC.news(`Research stopped: ${r.name}. You're out of money.`, 'bad'); d.cur = null; return; }
    CC.econ.charge(r.cost / 24, 'research');
    d.prog[r.id] = num(d.prog[r.id]) + 1 / 24;
    if (d.prog[r.id] >= r.days - 1e-6) research.finish(r.id);
  }

  /* ================= Stats from other modules (all guarded) ================= */
  function animalInfo() {
    const out = { count: 0, species: 0, ids: [], happy: 0, value: 0, dung: 0, dinos: 0, creatures: 0, animals: 0, legendary: 0, themes: 0, worst: null };
    const A = CC.animals; if (!A || !A.stats) return out;
    let s; try { s = A.stats() || {}; } catch (e) { return out; }
    out.count = num(s.count, s.total, s.n);
    out.happy = frac01(num(s.avgHappy, s.happy));
    out.value = num(s.value);
    out.dung = num(s.dung, s.poop, s.mess);
    let ids = s.species instanceof Set ? [...s.species] : Array.isArray(s.species) ? s.species : Array.isArray(s.speciesIds) ? s.speciesIds : null;
    if (!ids && s.species && typeof s.species === 'object') ids = Object.keys(s.species);
    if (!ids && A.list) { try { ids = [...new Set((A.list() || []).map(a => a.sp || a.species || a.s).filter(Boolean))]; } catch (e) {} }
    if (ids) { out.ids = ids; out.species = ids.length; } else out.species = num(s.species, s.speciesCount);
    const SP = CC.SPECIES || {}, themes = new Set();
    let dS = 0, cS = 0, aS = 0, legS = 0;
    for (const id of out.ids) { const sp = SP[id]; if (!sp) continue; themes.add(sp.theme); if (sp.theme === 'dino') dS++; else if (sp.theme === 'creature') cS++; else aS++; if (sp.legendary) legS++; }
    out.themes = num(s.themes) || themes.size || (out.species ? 1 : 0);
    out.dinos = num(s.dinos, dS); out.creatures = num(s.creatures, cS); out.animals = num(s.animalsCount, aS);
    out.legendary = num(s.legendary, s.legendaries, legS);
    const w = s.worstEnc || s.unhappyEnc || null;
    if (w) out.worst = typeof w === 'string' ? { name: w } : w;
    return out;
  }
  function guestInfo() {
    const out = { count: 0, today: 0, total: 0, happy: 0, litter: 0, has: false };
    const G = CC.guests; if (!G || !G.stats) return out;
    let s; try { s = G.stats() || {}; } catch (e) { return out; }
    out.has = true;
    out.count = num(s.count, s.inPark, s.n);
    out.today = num(s.today, s.visitorsToday);
    out.total = num(s.total, s.totalVisitors, s.guestsTotal);
    out.happy = frac01(num(s.avgHappy, s.happy));
    out.litter = num(s.litter, s.trash);
    return out;
  }
  function staffInfo() {
    const out = { count: 0, openJobs: 0 };
    const St = CC.staff; if (!St || !St.stats) return out;
    try {
      const s = St.stats() || {}; out.count = num(s.count, s.total, s.n);
      const oj = s.openJobs;
      out.openJobs = oj && typeof oj === 'object' ? Object.values(oj).reduce((t, v) => t + num(v), 0) : num(oj, s.jobs);
      out.byRole = s.byRole || null;
    } catch (e) {}
    return out;
  }
  function worldInfo() { try { return CC.world.stats(); } catch (e) { return { value: 0, decor: 0, paths: 0 }; } }
  /* Count placed buildings whose id or tags match a pattern (food stands, restrooms…). */
  function countBuildings(re) {
    let n = 0; try { for (const o of CC.world.objects()) if (o.def.cat === 'building' && re.test(o.t + ' ' + (o.def.tags || []).join(' '))) n++; } catch (e) {}
    return n;
  }
  function guestsTotal() {
    const p = S.park; if (!p || !p.parkd) return 0;
    const g = guestInfo(); if (g.total > p.parkd.guestsTotal) p.parkd.guestsTotal = g.total;
    return p.parkd.guestsTotal;
  }
  function zooValue() {
    const p = S.park; if (!p) return 0;
    return Math.round(worldInfo().value + Math.max(0, p.mode === 'sandbox' ? 0 : p.money) + animalInfo().value);
  }
  const dexTotal = () => Math.max(Object.keys(CC.SPECIES || {}).length, 1);

  /* ================= Rating and fame ================= */
  /* Each part is 0–1. Stars = 5 × weighted sum, capped by the size of the zoo, then a few penalties.
     (The full recipe is at the top of this file.) */
  const PARTS = [
    { id: 'animals', name: 'Animals',     w: .25 },
    { id: 'guests',  name: 'Guests',      w: .20 },
    { id: 'variety', name: 'Variety',     w: .20 },
    { id: 'clean',   name: 'Cleanliness', w: .10 },
    { id: 'looks',   name: 'Looks',       w: .10 },
    { id: 'staff',   name: 'Staffing',    w: .07 },
    { id: 'money',   name: 'Money',       w: .08 },
  ];
  const starCap = species => species ? Math.min(5, 1.5 + .25 * species) : .5;
  const tray = id => () => { CC.ui.closePanel(); CC.ui.openTray(id); };
  const flyTo = (x, z) => CC.cam.set({ tx: x, tz: z, dist: Math.min(CC.cam.dist || 30, 24) });
  /* The enclosure whose animals are least happy: { enc, happy } or null. */
  function worstEnclosure() {
    const A = CC.animals, W = CC.world; if (!A || !A.list || !W) return null;
    let best = null;
    try {
      const sums = new Map();
      for (const a of A.list()) {
        if (!a || a.escaped || a.home == null || typeof a.happy !== 'number') continue;
        let e = sums.get(a.home); if (!e) sums.set(a.home, e = { n: 0, h: 0 }); e.n++; e.h += a.happy;
      }
      for (const [id, e] of sums) { const enc = W.encById.get(id), h = e.h / e.n; if (enc && (!best || h < best.happy)) best = { enc, happy: h }; }
    } catch (e) {}
    return best;
  }
  /* The one thing bothering guests most, as a tip with a button. */
  const GUEST_TIPS = {
    nofood:   ['Guests can\'t find food. Build a food stand next to a path.', 'Buildings', 'buildings'],
    hungry:   ['Guests are hungry. Build another food stand.', 'Buildings', 'buildings'],
    nodrink:  ['Guests can\'t find a drink. Build a drink stand next to a path.', 'Buildings', 'buildings'],
    thirsty:  ['Guests are thirsty. Build another drink stand.', 'Buildings', 'buildings'],
    notoilet: ['Guests can\'t find a restroom. Build one next to a path.', 'Buildings', 'buildings'],
    nobench:  ['Guests have nowhere to sit. Put a few benches on your paths.', 'Buildings', 'buildings'],
    queue:    ['Lines are too long. Build more food and drink stands.', 'Buildings', 'buildings'],
    litter:   ['Guests see too much litter. Add trash cans and hire a maintenance worker.', 'Hire staff', 'staff'],
    pricey:   ['Guests think your stands cost too much. Tap a stand and lower its price.', '', ''],
    ouch:     ['Guests think your stands cost too much. Tap a stand and lower its price.', '', ''],
    fee:      ['Guests think the entry fee is too high. Lower it a little.', 'Money', 'money'],
    feeouch:  ['Guests think the entry fee is too high. Lower it a little.', 'Money', 'money'],
    empty:    ['Guests can\'t find animals to look at. Run a path right past your enclosures.', 'Paths', 'paths'],
    nothing:  ['Guests have nothing to see. Adopt some animals!', 'Adopt animals', 'animals'],
    fewanimals: ['Guests want more kinds of animals. Adopt a new species.', 'Adopt animals', 'animals'],
    bored:    ['Guests are bored. Give them more animals to see.', 'Adopt animals', 'animals'],
    sad:      ['Guests notice unhappy animals. Tap an enclosure to see what it needs.', '', ''],
    dark:     ['Paths are dark at dusk. Add a few lamp posts.', 'Buildings', 'buildings'],
  };
  function guestTip() {
    let th = []; try { th = CC.guests && CC.guests.thoughts ? CC.guests.thoughts(12) || [] : []; } catch (e) {}
    for (const t of th) {
      const d = !t.good && GUEST_TIPS[t.key]; if (!d) continue;
      return { text: d[0], action: !d[2] ? null : d[2] === 'money' ? { label: d[1], fn: openMoney } : { label: d[1], fn: tray(d[2]) } };
    }
    return { text: 'Guests are a bit grumpy. Tap a guest to see what they\'re thinking.', action: null };
  }
  function breakdown() {
    const p = S.park, a = animalInfo(), g = guestInfo(), st = staffInfo(), w = worldInfo();
    const v = {}, tips = [];
    v.animals = a.count ? a.happy : 0;
    v.guests = g.has ? g.happy : .6;
    v.variety = a.species ? Math.min(.7, a.species / 14 * .7) + Math.min(.2, Math.max(0, a.themes - 1) * .1) + (a.legendary ? .1 : 0) : 0;
    v.clean = CC.clamp(1 - (g.litter + a.dung * .5) / 40, 0, 1);
    v.looks = CC.clamp(w.decor / 25, 0, 1) * .7 + CC.clamp(w.paths / 60, 0, 1) * .3;
    v.staff = !a.count ? 1 : !st.count ? 0 : CC.clamp(1 - st.openJobs / (st.count * 3 + 2), 0, 1);   // an empty zoo needs no staff yet
    const loan = p && p.econ ? num(p.econ.loan) : 0, money = p && !sandbox() ? p.money : 0;
    v.money = CC.clamp(1 - (money < 0 ? Math.min(.6, -money / 20000) : 0) - Math.min(.5, loan / 100000), 0, 1);
    let sum = 0; for (const pt of PARTS) sum += pt.w * CC.clamp(v[pt.id], 0, 1);
    const cap = starCap(a.species), raw = sum * 5, capped = !!a.count && raw > cap + .05;
    let stars = Math.min(raw, cap);
    stars -= Math.min(.3, loan / 50000 * .3);
    if (money < 0) stars -= Math.min(.5, -money / 40000);
    stars = CC.clamp(stars, 0, 5);

    // one plain tip per weak part, each with something to tap
    const add = (part, text, action) => tips.push({ part, text, action: action || null, loss: PARTS.find(q => q.id === part).w * (1 - CC.clamp(v[part], 0, 1)) });
    if (!a.count) add('animals', 'Build an enclosure and adopt some animals. Guests come to see them!', { label: 'Adopt animals', fn: tray('animals') });
    else if (v.animals < .6) {
      const we = worstEnclosure();
      if (we && we.happy < .7) add('animals', `Animals in ${we.enc.name} are unhappy. Open it to see what they need.`, { label: 'Show me', fn: () => { CC.ui.closePanel(); if (we.enc.center) flyTo(we.enc.center.x, we.enc.center.z); CC.ui.inspect('enclosure', we.enc); } });
      else add('animals', 'Some animals are unhappy. Tap an enclosure to see what it needs.', null);
    }
    if (g.count >= 5 && v.guests < .6) { const t = guestTip(); add('guests', t.text, t.action); }
    if (a.count && capped) add('variety', `A zoo with ${a.species} species can earn ${cap.toFixed(1).replace('.0', '')} stars at most. Adopt a new kind of animal to go higher.`, { label: 'Adopt animals', fn: tray('animals') });
    else if (a.count && v.variety < .5) add('variety', 'More kinds of animals bring more guests and more stars.', { label: 'Adopt animals', fn: tray('animals') });
    if (v.clean < .7) {
      if (a.dung * .5 > g.litter) add('clean', 'Enclosures need cleaning. Hire another keeper.', { label: 'Hire staff', fn: tray('staff') });
      else add('clean', 'Litter is piling up. Add trash cans and hire a maintenance worker.', { label: 'Hire staff', fn: tray('staff') });
    }
    if (v.looks < .4) add('looks', w.paths < 20 ? 'Lay more paths and plant trees and flowers beside them.' : 'Plant trees and flowers beside your paths. Guests love a pretty zoo.', { label: 'Plants', fn: tray('scenery') });
    if (a.count && !st.count) add('staff', 'Hire a keeper so your animals get fed and cleaned.', { label: 'Hire staff', fn: tray('staff') });
    else if (a.count && v.staff < .6) add('staff', 'Your staff can\'t keep up with the work. Hire a few more.', { label: 'Hire staff', fn: tray('staff') });
    if (money < 0) add('money', 'You\'re out of money. Check what costs the most.', { label: 'Money', fn: openMoney });
    else if (loan > 20000) add('money', 'Your big loan worries visitors. Pay some back when you can.', { label: 'Money', fn: openMoney });
    tips.sort((x, y) => (y.part === 'animals' && !a.count ? 9 : y.loss) - (x.part === 'animals' && !a.count ? 9 : x.loss));
    return { stars, cap, capped, parts: PARTS.map(pt => ({ id: pt.id, name: pt.name, v: CC.clamp(v[pt.id], 0, 1) })), tips: tips.slice(0, 4) };
  }

  const park = CC.park = {
    rating: 0, fame: 0, medal: 0,
    breakdown,
    /* What to do next to earn more stars: [{ part, text, action: { label, fn } | null }], most useful first. */
    tips: () => S.park ? breakdown().tips : [],
    goals: () => goals(),
    value: zooValue,
    guestsTotal,
    fairFee: () => { try { if (CC.guests && CC.guests.fairFee) return Math.max(1, Math.round(CC.guests.fairFee())); } catch (e) {} return Math.round(12 + park.rating * 5); },
    openPark: () => openPark(), openMoney: () => openMoney(), openResearch: () => openResearch(),
    /* v3 helpers for zones.js and challenges.js */
    info: () => ({ animals: animalInfo(), guests: guestInfo(), staff: staffInfo() }),
    dexTotal: () => dexTotal(),
    goalValue: k => goalValue(k),
    goalItem: (k, need, a) => goalItem(k, need, a),
    goalLabel: (k, need) => (GOAL_LABEL[k] || (v => k + ' ' + v))(need),
    goalsChanged() { goalCache = null; exCache = null; },
    postScores: () => postScores(),
    /* Record a medal level (0–3) for this park's map. Returns true when it beats the player's best on that map. */
    setMedal(mapId, tier) {
      const p = S.park; if (!p || !p.parkd || p.mode === 'sandbox') return false;
      tier = CC.clamp(tier | 0, 0, 3);
      if (tier > num(p.parkd.medal)) p.parkd.medal = park.medal = tier;
      CC.save.data.medals = CC.save.data.medals || {};
      const was = CC.save.data.medals[mapId] || 0;
      if (tier > was) CC.save.data.medals[mapId] = tier;
      goalCache = null;
      return tier > was;
    },
    setHard: on => setHard(on),
    addFame(n, reason) {
      park.fame = CC.clamp(park.fame + num(n), 0, 100);
      if (S.park && S.park.parkd) S.park.parkd.fame = park.fame;
      if (reason && n > 0) CC.news(`${/[.!?]$/.test(reason) ? reason : reason + '.'} Fame +${Math.round(n)}.`, 'good');
    },
  };
  function updateRating(rate) {
    if (!S.park) return;
    const b = breakdown();
    park.rating = rate >= 1 ? b.stars : park.rating + (b.stars - park.rating) * rate;
    S.park.rating = Math.round(park.rating * 100) / 100;
    CC.ui.setRating(park.rating);
    // a new whole star is worth a little party (only ever once per star)
    const d = S.park.parkd, whole = Math.floor(park.rating + .001);
    if (d && rate < 1 && whole > num(d.star) && whole >= 1) {
      d.star = whole;
      CC.news(`Your zoo is now a ${whole}-star zoo!`, 'good'); CC.sfx('fanfare');
      if (CC.fx && CC.fx.banner) CC.fx.banner(`${whole} star${whole > 1 ? 's' : ''}!`, whole >= 5 ? 'A world-famous zoo. Incredible!' : 'More guests will hear about your zoo', 'gold');
      goalCache = null;
    }
  }

  /* ================= Maps ================= */
  function valueNoise(r, size = 32) {
    const g = new Float32Array(size * size); for (let i = 0; i < g.length; i++) g[i] = r();
    const at = (x, z) => g[((z % size + size) % size) * size + ((x % size + size) % size)];
    const s = t => t * t * (3 - 2 * t);
    return (x, z) => {
      const x0 = Math.floor(x), z0 = Math.floor(z), fx = s(x - x0), fz = s(z - z0);
      return CC.lerp(CC.lerp(at(x0, z0), at(x0 + 1, z0), fx), CC.lerp(at(x0, z0 + 1), at(x0 + 1, z0 + 1), fx), fz);
    };
  }
  /* Entrance zone (kept flat, dry and plain): corners x 26..38, z 50..64. */
  const ENT = { x0: 26, x1: 38, z0: 50 };
  const entDist = (x, z) => Math.max(0, ENT.x0 - x, x - ENT.x1, ENT.z0 - z);
  /* Shared generator: heightFn(x, z, c) → level (float ok) per corner; typeFn(x, z, c) → type index per tile. */
  function shape(seed, heightFn, typeFn, fade = 4) {
    const r = CC.rng(seed), c = { r, n: [valueNoise(r), valueNoise(r), valueNoise(r), valueNoise(r)] };
    for (let z = 0; z < V; z++) for (let x = 0; x < V; x++) {
      if (T.border(x, z)) { T.h[z * V + x] = CC.BASE; continue; }
      let l = heightFn(x, z, c);
      const e = Math.min(x, z, N - x, N - z);
      if (e < fade) l = CC.BASE + (l - CC.BASE) * e / fade;
      const ed = entDist(x, z);
      if (ed < 4) l = CC.BASE + (l - CC.BASE) * ed / 4;
      T.h[z * V + x] = CC.clamp(Math.round(l), CC.MINL, CC.MAXL);
    }
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      let ty = typeFn(x, z, c);
      if (T.steep(x, z)) ty = CC.T.rock;
      T.t[z * N + x] = ty;
    }
    T.dirty = true;
  }
  /* Distance from (x,z) to a polyline given as [[x,z]…]. */
  function lineDist(pts, x, z) {
    let best = 1e9;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz;
      const t = L ? CC.clamp(((x - ax) * dx + (z - az) * dz) / L, 0, 1) : 0;
      const d = Math.hypot(x - ax - dx * t, z - az - dz * t); if (d < best) best = d;
    }
    return best;
  }

  /* Savanna Springs: a spring-fed river winds down from the north into a watering hole. */
  function genSavanna(seed) {
    const r0 = CC.rng(seed ^ 0x5a5a), ph = r0() * 6.28, sx = 18 + r0() * 10, lx = 34 + r0() * 8, lz = 37, lr = 5;
    const pts = []; for (let z = 4; z <= lz; z += 1) { const t = (z - 4) / (lz - 4); pts.push([CC.lerp(sx, lx, t) + Math.sin(z * .19 + ph) * 6 * (1 - t * .7), z]); }
    const water = (x, z) => Math.min(lineDist(pts, x, z) - 1.4, Math.hypot(x - lx, z - lz) - lr + 1.2);
    shape(seed, (x, z, c) => {
      const w = water(x, z);
      if (w < 0) return w < -1 ? 0 : 1;
      if (w < 1) return 1;
      const n = c.n[0](x / 12, z / 12) * .7 + c.n[1](x / 5, z / 5) * .3;
      return CC.BASE + Math.max(0, n - .5) * 8 * CC.clamp((w - 1) / 4, 0, 1);
    }, (x, z, c) => {
      const w = water(x + .5, z + .5);
      if (w < 1.6) return CC.T.sand;
      if (w < 5 || c.n[2](x / 6, z / 6) > .68) return CC.T.grass;
      if (c.n[3](x / 2.5, z / 2.5) > .82) return CC.T.dirt;
      return CC.T.savanna;
    });
  }
  /* Jungle Ruins: steep green hills with muddy pools in the hollows. */
  function genJungle(seed) {
    shape(seed, (x, z, c) => {
      const n = c.n[0](x / 10, z / 10) * .6 + c.n[1](x / 4, z / 4) * .4;
      const l = CC.BASE + (n - .42) * 16;
      if (l >= CC.BASE) return l;
      return l < CC.BASE - 2.5 ? Math.max(0, l + 2) : CC.BASE;   // most hollows stay dry mud; the deepest hold pools
    }, (x, z, c) => {
      const n = c.n[0]((x + .5) / 10, (z + .5) / 10) * .6 + c.n[1]((x + .5) / 4, (z + .5) / 4) * .4;
      if (n < .45) return CC.T.mud;
      if (c.n[2](x / 3, z / 3) > .8) return CC.T.dirt;
      return CC.T.grass;
    });
  }
  /* Frostpeak Valley: snowy peaks around a long valley with a frozen lake. */
  function genFrost(seed) {
    const r0 = CC.rng(seed ^ 0x77), lx = 28 + r0() * 8, lz = 22 + r0() * 6;
    shape(seed, (x, z, c) => {
      const d = Math.hypot(x - lx, z - lz);
      if (d < 4.5) return d < 3 ? 0 : 1;
      const ridge = Math.max(0, Math.abs(x - 32) - 8) / 22, north = Math.max(0, 16 - z) / 16;
      const n = c.n[0](x / 9, z / 9);
      return CC.BASE + ridge * 10 + north * 5 + Math.max(0, n - .4) * 4 * (ridge + north + .2);
    }, (x, z, c) => {
      const lvl = (T.H(x, z) + T.H(x + 1, z + 1)) / 2, d = Math.hypot(x + .5 - lx, z + .5 - lz);
      if (d < 6) return CC.T.dirt;
      if (lvl >= CC.BASE + 3 || c.n[2](x / 5, z / 5) > .55) return CC.T.snow;
      return c.n[3](x / 3, z / 3) > .75 ? CC.T.rock : CC.T.grass;
    }, 3);
  }
  /* Volcano Isle: a big ash volcano in the north, a lagoon to the east. */
  function genVolcano(seed) {
    const r0 = CC.rng(seed ^ 0x99), vx = 26 + r0() * 12, vz = 20 + r0() * 4, gx = 52, gz = 32 + r0() * 8;
    shape(seed, (x, z, c) => {
      const g = Math.hypot(x - gx, z - gz);
      if (g < 6.5) return g < 5 ? 0 : 1;
      const d = Math.hypot(x - vx, z - vz);
      let l = CC.BASE + Math.max(0, 13 - d * .95);
      if (d < 3) l -= 3 - d;                              // crater
      return l + Math.max(0, c.n[0](x / 6, z / 6) - .5) * 3;
    }, (x, z, c) => {
      const g = Math.hypot(x + .5 - gx, z + .5 - gz), d = Math.hypot(x + .5 - vx, z + .5 - vz);
      if (g < 8) return CC.T.sand;
      if (d < 14) return c.n[1](x / 3, z / 3) > .6 ? CC.T.rock : CC.T.ash;
      if (c.n[2](x / 7, z / 7) > .55) return CC.T.grass;
      return c.n[3](x / 4, z / 4) > .5 ? CC.T.ash : CC.T.dirt;
    });
  }
  /* Desert Oasis: dunes, flat-topped mesas and a palm-ringed pool. */
  function genDesert(seed) {
    const r0 = CC.rng(seed ^ 0x33), ox = 24 + r0() * 16, oz = 24 + r0() * 8;
    shape(seed, (x, z, c) => {
      const d = Math.hypot(x - ox, z - oz);
      if (d < 5.5) return d < 4 ? 0 : 1;
      if (c.n[0](x / 9, z / 9) > .7 && d > 9) return CC.BASE + 5;
      return CC.BASE + Math.max(0, c.n[1](x / 5, z / 5) - .45) * 6;
    }, (x, z, c) => {
      const d = Math.hypot(x + .5 - ox, z + .5 - oz);
      if (d < 8) return CC.T.grass;
      if (c.n[0]((x + .5) / 9, (z + .5) / 9) > .7) return CC.T.rock;
      return c.n[3](x / 3, z / 3) > .8 ? CC.T.dirt : CC.T.sand;
    });
  }

  /* Starting scenery for a map: plants near water and scattered around, never near the entrance. */
  function decorate(seed, near, far) {
    const r = CC.rng(seed ^ 0xdec0), W = CC.world; if (!W || !W.DEFS) return;
    const wet = new Uint8Array(N * N);
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) if (T.flooded(x, z))
      for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) { const xx = x + dx, zz = z + dz; if (T.inside(xx, zz)) wet[zz * N + xx] = 1; }
    let placed = 0;
    const tryPut = (list, x, z) => {
      const id = list[r() * list.length | 0], def = W.DEFS[id]; if (!def) return;
      if (entDist(x, z) < 3 || T.flooded(x, z) || T.steep(x, z) || W.path(x, z)) return;
      if (W.placeProblem(def, x, z, 0)) return;
      if (W.addObject(id, x, z, 0)) placed++;
    };
    for (let i = 0; i < 1400 && placed < 70; i++) {
      const x = 2 + (r() * (N - 4) | 0), z = 2 + (r() * (N - 4) | 0);
      if (near && wet[z * N + x] && !T.flooded(x, z)) { if (r() < .35) tryPut(near, x, z); }
      else if (far && r() < .05) tryPut(far, x, z);
    }
  }

  /* ---------- v4 map tools: ramps and a general plant scatterer (new maps only) ---------- */
  /* Ramps: [{ a: [x, z], b: [x, z], h0, h1, w }]. Returns the level of the ramp at a corner, or null when off every ramp. */
  function rampH(ramps, x, z) {
    for (const R of ramps) {
      const dx = R.b[0] - R.a[0], dz = R.b[1] - R.a[1], L = dx * dx + dz * dz;
      const t = L ? CC.clamp(((x - R.a[0]) * dx + (z - R.a[1]) * dz) / L, 0, 1) : 0;
      if (Math.hypot(x - R.a[0] - dx * t, z - R.a[1] - dz * t) <= R.w) return CC.BASE + CC.lerp(R.h0, R.h1, t);
    }
    return null;
  }
  /* Scatter starting scenery. pick(x, z, r) → a list of object ids to choose from, or null to leave the tile bare.
     Ids the game doesn't have are skipped, and nothing lands on water, cliffs, paths or the entrance. */
  function scatter(seed, max, tries, pick) {
    const r = CC.rng(seed ^ 0x5ca7), W = CC.world; if (!W || !W.DEFS || !W.addObject) return 0;
    let placed = 0;
    for (let i = 0; i < tries && placed < max; i++) {
      const x = 2 + (r() * (N - 4) | 0), z = 2 + (r() * (N - 4) | 0);
      if (entDist(x, z) < 3 || T.flooded(x, z) || T.steep(x, z) || (W.path && W.path(x, z))) continue;
      const list = (pick(x, z, r) || []).filter(id => W.DEFS[id]); if (!list.length) continue;
      const id = list[r() * list.length | 0];
      if (W.placeProblem && W.placeProblem(W.DEFS[id], x, z, 0)) continue;
      if (W.addObject(id, x, z, 0)) placed++;
    }
    return placed;
  }
  /* 1 for every dry tile within `reach` tiles of water. */
  function nearWater(reach) {
    const wet = new Uint8Array(N * N);
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) if (T.flooded(x, z))
      for (let dz = -reach; dz <= reach; dz++) for (let dx = -reach; dx <= reach; dx++) { const xx = x + dx, zz = z + dz; if (T.inside(xx, zz)) wet[zz * N + xx] = 1; }
    return wet;
  }

  /* Coral Coast: the sea along the north, two deep bays, sandy islets, a rocky headland and a lagoon. */
  function coastGeo(seed) {
    const r0 = CC.rng(seed ^ 0xc0a57), ph = r0() * 6.28;
    const bays = [{ x: 13 + r0() * 7, d: 9 + r0() * 5, w: 4.5 + r0() * 2 }, { x: 45 + r0() * 7, d: 10 + r0() * 6, w: 5 + r0() * 2 }];
    const isles = []; for (let i = 0; i < 3; i++) isles.push({ x: 10 + i * 20 + r0() * 8, z: 5 + r0() * 3.5, r: 2 + r0() * 1.2 });
    const side = r0() < .5 ? -1 : 1, lag = { x: 32 + side * (17 + r0() * 5), z: 38 + r0() * 6, r: 3.6 + r0() * 1.2 };
    const shore = x => { let s = 12.5 + Math.sin(x * .21 + ph) * 2 + Math.sin(x * .47 + ph * 2) * .8; for (const b of bays) { const k = (x - b.x) / b.w; s += b.d * Math.exp(-k * k); } return s; };
    const hx = (bays[0].x + bays[1].x) / 2 + (r0() - .5) * 4, head = { x: hx, z: shore(hx) + 4.5 };
    return { isles, lag, shore, head };
  }
  function genCoast(seed) {
    const G = coastGeo(seed), B = CC.BASE, hyp = Math.hypot;
    shape(seed, (x, z, c) => {
      for (const i of G.isles) { const d = hyp(x - i.x, z - i.z); if (d < i.r) return B; if (d < i.r + 1.3) return 1; }
      const dl = hyp(x - G.lag.x, z - G.lag.z); if (dl < G.lag.r) return dl < G.lag.r - 1.4 ? 0 : 1;
      const w = z - G.shore(x);
      if (w < .6) return w < -1.5 ? 0 : 1;
      const dunes = Math.max(0, c.n[0](x / 9, z / 9) * .65 + c.n[1](x / 4, z / 4) * .35 - .56) * 9;
      const headland = Math.max(0, 5 - hyp(x - G.head.x, z - G.head.z) * 1.1);
      return B + dunes * CC.clamp((w - 3) / 5, 0, 1) * CC.clamp((dl - G.lag.r - 1) / 3, 0, 1) + headland;
    }, (x, z, c) => {
      const cx = x + .5, cz = z + .5, w = cz - G.shore(cx);
      for (const i of G.isles) if (hyp(cx - i.x, cz - i.z) < i.r + 1.6) return CC.T.sand;
      if (hyp(cx - G.lag.x, cz - G.lag.z) < G.lag.r + 2.2) return CC.T.sand;
      if (w < 3 + c.n[2](x / 5, z / 5) * 3.5) return CC.T.sand;
      if (c.n[3](x / 2.5, z / 2.5) > .86) return CC.T.dirt;
      return c.n[2](x / 7, z / 7) > .62 ? CC.T.savanna : CC.T.grass;
    }, 2);
  }
  function decorCoast(seed) {
    const wet = nearWater(3);
    scatter(seed, 75, 1800, (x, z, r) => wet[z * N + x] ? (r() < .3 ? ['palm', 'palm', 'palm', 'rocks', 'tallgrass'] : null)
      : r() < .045 ? ['palm', 'bush', 'tallgrass', 'flowers', 'bush'] : null);
  }

  /* Crystal Cavern: a winding valley between tall rock walls, with side chambers, a still pool and ramps up to the cliff tops. */
  function cavernGeo(seed) {
    const r0 = CC.rng(seed ^ 0xca7e), ph = r0() * 6.28, ph2 = r0() * 6.28, s0 = r0() < .5 ? -1 : 1;
    const cx = z => 32 + Math.sin(z * .1 + ph) * 5.5 * CC.clamp((46 - z) / 12, 0, 1);
    const hw = z => 11.5 + Math.sin(z * .16 + ph2) * 2.2 + Math.max(0, z - 48) * .5;
    const alc = [14, 26, 38].map((zz, i) => { const z = zz + (r0() - .5) * 4, s = i % 2 ? -s0 : s0; return { x: cx(z) + s * (hw(z) + 2.5), z, r: 5.5 + r0() * 1.5 }; });
    const pz = 10 + r0() * 3, pool = { x: cx(pz) + (r0() - .5) * 6, z: pz, r: 3 + r0() };
    const ramp = (z, s) => ({ a: [cx(z) + s * (hw(z) - .5), z], b: [cx(z) + s * (hw(z) + 7.5), z], h0: 0, h1: 6, w: 1.7 });
    const ramps = [ramp(26 + (r0() - .5) * 2, s0), ramp(40 + r0() * 2, -s0)];
    /* below 0 = valley floor, above 0 = how far into the rock */
    const wall = (x, z) => { let d = Math.abs(x - cx(z)) - hw(z); for (const a of alc) d = Math.min(d, Math.hypot(x - a.x, z - a.z) - a.r); return Math.max(d, 4.5 - z); };
    return { pool, ramps, wall };
  }
  function genCavern(seed) {
    const G = cavernGeo(seed), B = CC.BASE, hyp = Math.hypot;
    shape(seed, (x, z, c) => {
      const rh = rampH(G.ramps, x, z); if (rh != null) return rh;
      const d = G.wall(x, z);
      if (d > 0) return B + Math.min(6 + (c.n[0](x / 9, z / 9) > .55 ? 2 : 0), d * 3.4);
      const dp = hyp(x - G.pool.x, z - G.pool.z); if (dp < G.pool.r) return dp < G.pool.r - 1.4 ? 0 : 1;
      return B + (d < -3 && dp > G.pool.r + 2 && c.n[1](x / 4, z / 4) > .84 ? 1 : 0);
    }, (x, z, c) => {
      const cx = x + .5, cz = z + .5, d = G.wall(cx, cz);
      if (rampH(G.ramps, cx, cz) != null) return CC.T.dirt;
      if (d > 0) return c.n[3](x / 6, z / 6) > .62 ? CC.T.dirt : c.n[2](x / 5, z / 5) > .72 ? CC.T.grass : CC.T.rock;
      if (hyp(cx - G.pool.x, cz - G.pool.z) < G.pool.r + 1.6) return CC.T.mud;
      if (c.n[2](x / 5, z / 5) > .62) return CC.T.rock;
      return c.n[3](x / 4, z / 4) > .64 ? CC.T.grass : CC.T.dirt;
    }, 3);
  }
  function decorCavern(seed) {
    const G = cavernGeo(seed);
    scatter(seed, 85, 2600, (x, z, r) => {
      const cx = x + .5, cz = z + .5, d = G.wall(cx, cz);
      if (rampH(G.ramps, cx, cz) != null) return null;
      if (Math.hypot(cx - G.pool.x, cz - G.pool.z) < G.pool.r + 3) return r() < .3 ? ['fern', 'crystal', 'fern', 'rocks'] : null;
      if (d <= 0 && d > -2.6) return r() < .4 ? ['crystal', 'crystal', 'crystal', 'boulder', 'rocks'] : null;   // crystals line the foot of the walls
      if (d <= 0) return r() < .035 ? ['rocks', 'boulder', 'fern', 'bush', 'crystal'] : null;
      return r() < .04 ? ['crystal', 'boulder', 'pine', 'rocks'] : null;
    });
  }

  /* Haunted Marsh: low, muddy ground full of pools, two wide meres dotted with islets, and grassy hummocks. */
  function marshGeo(seed) {
    const r0 = CC.rng(seed ^ 0x3a55), ph = r0() * 6.28;
    const meres = [{ x: 11 + r0() * 7, z: 16 + r0() * 12, r: 5.5 + r0() * 1.5 }, { x: 46 + r0() * 7, z: 24 + r0() * 14, r: 5.5 + r0() * 1.5 }];
    /* how boggy a spot is: low = pool, high = hummock. A drier spine runs north from the gate. */
    const bog = (x, z, c) => c.n[0](x / 9, z / 9) * .6 + c.n[1](x / 4, z / 4) * .4 + CC.clamp(1 - Math.abs(x - 32 - Math.sin(z * .13 + ph) * 4) / 7, 0, 1) * .2
      + CC.clamp(1 - entDist(x, z) / 11, 0, 1) * .35;                // and the ground by the gate is always firm
    return { meres, bog };
  }
  function genMarsh(seed) {
    const G = marshGeo(seed), B = CC.BASE, hyp = Math.hypot;
    shape(seed, (x, z, c) => {
      if (entDist(x, z) > 9) for (const m of G.meres) { const d = hyp(x - m.x, z - m.z); if (d < m.r) return c.n[2](x / 3, z / 3) > .7 ? B : d < m.r - 1.3 ? 0 : 1; }
      const b = G.bog(x, z, c);
      if (b < .39) return b < .33 ? 0 : 1;
      return b > .62 ? B + Math.min(3, (b - .62) * 12) : B;
    }, (x, z, c) => {
      const cx = x + .5, cz = z + .5, b = G.bog(cx, cz, c);
      for (const m of G.meres) if (hyp(cx - m.x, cz - m.z) < m.r + 1.6) return CC.T.mud;
      if (b < .5) return CC.T.mud;
      if (b > .62) return CC.T.grass;
      if (c.n[3](x / 3, z / 3) > .74) return CC.T.dirt;
      return c.n[2](x / 6, z / 6) > .5 ? CC.T.grass : CC.T.mud;
    });
  }
  function decorMarsh(seed) {
    const wet = nearWater(2);
    scatter(seed, 85, 2200, (x, z, r) => wet[z * N + x] ? (r() < .22 ? ['deadtree', 'tallgrass', 'fern', 'fern', 'tallgrass'] : null)
      : r() < .05 ? ['deadtree', 'deadtree', 'bush', 'tallgrass', 'boulder', 'fern'] : null);
  }

  /* Sky Plateau: three flat-topped mesas high above a sheltered valley, joined by ramps. */
  function plateauGeo(seed) {
    const r0 = CC.rng(seed ^ 0x9e7a), j = () => (r0() - .5) * 3;
    const mesas = [
      { id: 'w', x: 13 + j(), z: 33 + j(), hx: 9, hz: 15, top: 5 },
      { id: 'e', x: 51 + j(), z: 33 + j(), hx: 9, hz: 15, top: 5 },
      { id: 'n', x: 32 + j(), z: 12 + j() * .6, hx: 18, hz: 7, top: 8 },
    ];
    const pond = { x: 32 + (r0() - .5) * 4, z: 27 + r0() * 3, r: 2.8 + r0() };
    const zw = 34 + r0() * 7, ze = 34 + r0() * 7;
    const ramps = [
      { a: [29.5, zw], b: [20.5, zw], h0: 0, h1: 5, w: 1.7 }, { a: [34.5, ze], b: [43.5, ze], h0: 0, h1: 5, w: 1.7 },   // valley → west and east mesas
      { a: [17, 26], b: [17, 17.5], h0: 5, h1: 8, w: 1.7 }, { a: [47, 26], b: [47, 17.5], h0: 5, h1: 8, w: 1.7 },       // → the high north mesa
    ];
    /* how far inside a mesa a spot is (above 0 = on it) */
    const inside = (m, x, z, c) => Math.min(m.hx - Math.abs(x - m.x), m.hz - Math.abs(z - m.z)) + (c.n[0](x / 5, z / 5) - .5) * 3;
    const on = (x, z, c) => { let best = null, top = 0; for (const m of mesas) if (inside(m, x, z, c) > .4 && m.top > top) { best = m; top = m.top; } return best; };
    return { mesas, pond, ramps, inside, on };
  }
  function genPlateau(seed) {
    const G = plateauGeo(seed), B = CC.BASE, hyp = Math.hypot;
    shape(seed, (x, z, c) => {
      const rh = rampH(G.ramps, x, z); if (rh != null) return rh;
      let l = 0; for (const m of G.mesas) { const d = G.inside(m, x, z, c); if (d > 0) l = Math.max(l, Math.min(m.top, d * 4)); }
      if (l > 0) return B + l;
      const dp = hyp(x - G.pond.x, z - G.pond.z); if (dp < G.pond.r) return dp < G.pond.r - 1.4 ? 0 : 1;
      return B;
    }, (x, z, c) => {
      const cx = x + .5, cz = z + .5, m = G.on(cx, cz, c);
      if (rampH(G.ramps, cx, cz) != null) return CC.T.dirt;
      if (m) {
        if (c.n[3](x / 3, z / 3) > .8) return CC.T.rock;
        if (m.id === 'n') return c.n[2](x / 5, z / 5) > .47 ? CC.T.snow : CC.T.grass;
        return c.n[2](x / 6, z / 6) > .6 ? CC.T.savanna : CC.T.grass;
      }
      if (hyp(cx - G.pond.x, cz - G.pond.z) < G.pond.r + 1.5) return CC.T.sand;
      if (c.n[3](x / 3, z / 3) > .76) return CC.T.rock;
      return c.n[2](x / 6, z / 6) > .48 ? CC.T.grass : CC.T.dirt;
    }, 3);
  }
  function decorPlateau(seed) {
    const G = plateauGeo(seed), c = { n: [null] };
    { const r = CC.rng(seed); c.n[0] = valueNoise(r); }          // the same first noise layer the terrain used
    scatter(seed, 80, 2400, (x, z, r) => {
      const cx = x + .5, cz = z + .5, m = G.on(cx, cz, c);
      if (rampH(G.ramps.map(R => Object.assign({}, R, { w: 2.6 })), cx, cz) != null) return null;
      if (m) return r() > .05 ? null : m.id === 'n' ? ['icepine', 'icepine', 'pine', 'boulder', 'rocks'] : ['pine', 'pine', 'boulder', 'rocks', 'tallgrass', 'bush'];
      if (Math.hypot(cx - G.pond.x, cz - G.pond.z) < G.pond.r + 3) return r() < .3 ? ['tallgrass', 'bush', 'flowers'] : null;
      return r() < .035 ? ['bush', 'tallgrass', 'rocks', 'oak', 'boulder'] : null;
    });
  }

  const maps = [
    { id: 'meadow', name: 'Green Meadows', blurb: 'Rolling grassland with a pond.', campaign: false, startMoney: CC.START_MONEY.freeform, research: [], music: 'meadow',
      generate: seed => T.generate(seed) },
    { id: 'desert', name: 'Desert Oasis', blurb: 'Sand dunes, mesas and a shady pool.', campaign: false, startMoney: CC.START_MONEY.freeform, research: [], music: 'desert',
      generate: genDesert, decorate: seed => decorate(seed, ['palm', 'palm', 'bush', 'tallgrass'], ['cactus', 'cactus', 'rocks', 'deadtree']) },
    { id: 'savanna', name: 'Savanna Springs', blurb: 'Sunny grassland with a winding river. A gentle start.', campaign: true, startMoney: 40000, research: [], music: 'savanna',
      generate: genSavanna, decorate: seed => decorate(seed, ['acacia', 'acacia', 'tallgrass', 'tallgrass', 'bush'], ['acacia', 'baobab', 'tallgrass', 'rocks']),
      goals: { bronze: { stars: 2, species: 4 }, silver: { stars: 3, guestsTotal: 300, species: 8 }, gold: { stars: 4, guestsTotal: 1000, species: 14, money: 50000 } } },
    { id: 'jungle', name: 'Jungle Ruins', blurb: 'Steep, steamy hills and muddy pools.', campaign: true, startMoney: 35000, research: ['fence_chain'], music: 'jungle', prev: 'savanna',
      generate: genJungle, decorate: seed => decorate(seed, ['fern', 'palm', 'bamboo'], ['palm', 'fern', 'bush', 'bamboo', 'boulder']),
      goals: { bronze: { stars: 2.5, species: 6, animals: 12 }, silver: { stars: 3.5, guestsTotal: 600, species: 10, creatures: 3 }, gold: { stars: 4.5, guestsTotal: 1500, species: 16, money: 75000 } } },
    { id: 'frost', name: 'Frostpeak Valley', blurb: 'Snowy mountains around a frozen lake. Chilly and tough.', campaign: true, startMoney: 30000, research: ['fence_chain', 'enrich_shelters'], music: 'frost', prev: 'jungle',
      generate: genFrost, decorate: seed => decorate(seed, ['pine', 'rocks'], ['icepine', 'icepine', 'pine', 'boulder']),
      goals: { bronze: { stars: 3, species: 6 }, silver: { stars: 3.5, guestsTotal: 800, species: 12, creatures: 5 }, gold: { stars: 4.5, guestsTotal: 2000, species: 18, money: 100000 } } },
    { id: 'volcano', name: 'Volcano Isle', blurb: 'Ash, rock and a rumbling volcano. Home of dinosaurs.', campaign: true, startMoney: 30000, research: ['fence_chain', 'fence_stone'], music: 'volcano', prev: 'frost',
      generate: genVolcano, decorate: seed => decorate(seed, ['palm', 'fern'], ['deadtree', 'rocks', 'boulder', 'crystal']),
      goals: { bronze: { stars: 3, species: 8, dinos: 1 }, silver: { stars: 4, guestsTotal: 1000, dinos: 3, creatures: 4 }, gold: { stars: 4.5, guestsTotal: 2500, species: 20, dinos: 6, money: 150000 } } },
    // v4: the tour goes on. Each map leans on one special kind of exhibit.
    { id: 'coast', name: 'Coral Coast', blurb: 'Sandy bays, islets and warm sea. Made for aquarium tanks.', campaign: true, startMoney: 30000, research: ['fence_chain', 'exhibit_tank'], music: 'coast', climate: 'coast', prev: 'volcano',
      generate: genCoast, decorate: decorCoast,
      goals: { bronze: { stars: 3, species: 8, tankSpecies: 1 }, silver: { stars: 4, guestsTotal: 1200, species: 12, tankSpecies: 2 }, gold: { stars: 4.5, guestsTotal: 3000, species: 20, tankSpecies: 3, tunnels: 1, money: 150000 } } },
    { id: 'cavern', name: 'Crystal Cavern', blurb: 'A valley between rock walls that glitter with crystals.', campaign: true, startMoney: 30000, research: ['fence_chain', 'fence_stone', 'creature_lore', 'exhibit_themes'], music: 'cavern', climate: 'cavern', prev: 'coast',
      generate: genCavern, decorate: decorCavern,
      goals: { bronze: { stars: 3, species: 8, creatures: 2, themedSpecies: 1 }, silver: { stars: 4, guestsTotal: 1500, species: 13, creatures: 5, themedSpecies: 2 }, gold: { stars: 4.5, guestsTotal: 3200, species: 21, creatures: 8, themedSpecies: 4, money: 160000 } } },
    { id: 'marsh', name: 'Haunted Marsh', blurb: 'Misty mud flats, pools and islets. Best after dark.', campaign: true, startMoney: 28000, research: ['fence_chain', 'enrich_shelters', 'creature_lore', 'creature_lore2'], music: 'marsh', climate: 'marsh', prev: 'cavern',
      generate: genMarsh, decorate: decorMarsh,
      goals: { bronze: { stars: 3, species: 9, nocturnal: 1 }, silver: { stars: 4, guestsTotal: 1800, species: 14, nocturnal: 3 }, gold: { stars: 4.5, guestsTotal: 3500, species: 22, nocturnal: 5, money: 175000 } } },
    { id: 'plateau', name: 'Sky Plateau', blurb: 'Windy flat-topped cliffs joined by ramps. The last and hardest map.', campaign: true, startMoney: 28000, research: ['fence_chain', 'fence_stone', 'exhibit_aviary', 'rides_jeep', 'rides_sky'], music: 'plateau', climate: 'plateau', prev: 'marsh',
      generate: genPlateau, decorate: decorPlateau,
      goals: { bronze: { stars: 3, species: 9, aviarySpecies: 1 }, silver: { stars: 4, guestsTotal: 2000, species: 15, aviarySpecies: 2, rides: 1 }, gold: { stars: 4.5, guestsTotal: 4000, species: 24, aviarySpecies: 3, rides: 2, money: 200000 } } },
  ];
  /* Which mode the new-park screen is showing right now ('' when it can't be told). The map list there is
     drawn from these definitions, so the blurbs say which campaign style a map belongs to. */
  const newParkMode = () => { try { const b = document.querySelector('#newMode .on'); return (b && b.dataset.m) || ''; } catch (e) { return ''; } };
  const TOUR = maps.filter(m => m.campaign);
  TOUR.forEach((m, i) => {
    const text = m.blurb;
    Object.defineProperty(m, 'blurb', { enumerable: true, configurable: true, get: () => newParkMode() === 'campaign' ? `Map tour ${i + 1} of ${TOUR.length} · ${text}` : text });
  });
  /* A goal never asks for more kinds than the game has (the species list can change between versions). */
  const KIND_OF = { tankSpecies: sp => sp.habitat === 'tank', aviarySpecies: sp => sp.habitat === 'aviary', nocturnal: sp => !!sp.nocturnal };
  for (const m of maps) for (const t in m.goals || {}) for (const k in KIND_OF) {
    if (!(k in m.goals[t]) || !CC.SPECIES) continue;
    const have = Object.values(CC.SPECIES).filter(KIND_OF[k]).length;
    if (!have) delete m.goals[t][k]; else if (m.goals[t][k] > have) m.goals[t][k] = have;
  }
  CC.MAPS = {};
  for (const m of maps) {
    if (m.campaign) {
      const prev = m.prev && maps.find(q => q.id === m.prev);
      m.unlocked = sd => !m.prev || (((sd && sd.medals) || {})[m.prev] || 0) >= 1;
      m.lockText = prev ? `Earn bronze on ${prev.name} first` : '';
    } else m.unlocked = () => true;
    CC.MAPS[m.id] = m;
  }
  CC.MAP_ORDER = maps.filter(m => m.campaign).map(m => m.id);
  /* Map-making tools for zones.js (the Grand Zoo map). */
  park.mapgen = { shape, lineDist, valueNoise, entDist, newParkMode, rampH, scatter, nearWater };

  /* ================= Goals and medals ================= */
  const GOAL_TEXT = {
    stars: v => `★ ${v} rating`, species: v => `${v} species`, guestsTotal: v => `${v.toLocaleString()} visitors in total`,
    money: v => `${CC.fmtMoney(v)} in the bank`, animals: v => `${v} animals`, dinos: v => `${v} dinosaurs`, creatures: v => `${v} creatures`,    // v4
    tankSpecies: v => `${v} species in aquarium tanks`, aviarySpecies: v => `${v} species in aviaries`,
    themedSpecies: v => `${v} creature${v === 1 ? '' : 's'} in a themed biome they love`, nocturnal: v => `${v} species that wake at night`,
    rides: v => `${v} ride${v === 1 ? '' : 's'} running`, tunnels: v => `${v} underwater tunnel${v === 1 ? '' : 's'}`,
  };
  /* Short labels for the on-screen goal tracker. */
  const GOAL_LABEL = {
    stars: v => `Reach ${v} star${v === 1 ? '' : 's'}`, species: v => `Have ${v} species`, guestsTotal: v => `Welcome ${v.toLocaleString()} visitors`,
    money: v => `Have ${CC.fmtMoney(v)} in the bank`, animals: v => `Have ${v} animals`, dinos: v => `Have ${v} dinosaur${v === 1 ? '' : 's'}`, creatures: v => `Have ${v} creature${v === 1 ? '' : 's'}`,    // v4
    tankSpecies: v => v === 1 ? 'Keep a species in an aquarium tank' : `Keep ${v} species in aquarium tanks`,
    aviarySpecies: v => v === 1 ? 'Keep a species in an aviary' : `Keep ${v} species in aviaries`,
    themedSpecies: v => v === 1 ? 'Give a creature a themed biome it loves' : `Give ${v} kinds of creature a themed biome they love`,
    nocturnal: v => v === 1 ? 'Have a species that wakes at night' : `Have ${v} species that wake at night`,
    rides: v => v === 1 ? 'Have a ride running' : `Have ${v} rides running`,
    tunnels: v => v === 1 ? 'Build an underwater tunnel' : `Build ${v} underwater tunnels`,
  };
  /* v4 goal counts that depend on where animals live. One pass over the animals, kept for a moment.
     tank / aviary: species living in that kind of exhibit. themed: creature species living in an enclosure whose
     centerpiece is the theme they like best. noct: species in the zoo that wake at night. */
  let exCache = null, exAt = 0;
  function exhibitInfo() {
    const p = S.park, now = Date.now();
    if (exCache && exCache.park === p && now - exAt < 700) return exCache;
    const out = { park: p, tank: new Set(), aviary: new Set(), themed: new Set(), noct: new Set(), rides: 0, tunnels: 0 };
    try {
      const A = CC.animals, W = CC.world, SP = CC.SPECIES || {};
      for (const a of (A && A.list ? A.list() : []) || []) {
        const sp = a && SP[a.sp]; if (!sp) continue;
        if (sp.nocturnal) out.noct.add(a.sp);
        if (a.escaped || a.home == null) continue;
        const enc = W && W.encById && W.encById.get(a.home); if (!enc) continue;
        if (enc.kind === 'tank') out.tank.add(a.sp); else if (enc.kind === 'aviary') out.aviary.add(a.sp);
        if (sp.theme === 'creature' && sp.etheme && enc.theme === sp.etheme) out.themed.add(a.sp);
      }
      for (const e of (W && W.enclosures) || []) if (e.tunnel) out.tunnels++;
      if (!out.tunnels && CC.attractions && CC.attractions.list) for (const t of CC.attractions.list() || []) if (/^tunnel:/.test(String(t.id))) out.tunnels++;
    } catch (e) {}
    try { if (CC.rides && CC.rides.stats) out.rides = num((CC.rides.stats() || {}).open); } catch (e) {}
    exCache = out; exAt = now;
    return out;
  }
  function goalValue(k, a) {
    const p = S.park; a = a || animalInfo();
    switch (k) {
      case 'stars': return Math.round(park.rating * 10) / 10;
      case 'species': return a.species;
      case 'guestsTotal': return guestsTotal();
      case 'money': return p ? Math.max(0, p.money) : 0;
      case 'animals': return a.count;
      case 'dinos': return a.dinos;
      case 'creatures': return a.creatures;
      case 'tankSpecies': return exhibitInfo().tank.size;
      case 'aviarySpecies': return exhibitInfo().aviary.size;
      case 'themedSpecies': return exhibitInfo().themed.size;
      case 'nocturnal': return exhibitInfo().noct.size;
      case 'rides': return exhibitInfo().rides;
      case 'tunnels': return exhibitInfo().tunnels;
    }
    return 0;
  }
  const campaignMap = () => { const p = S.park; return p && p.mode === 'campaign' && p.map && CC.MAPS[p.map] && CC.MAPS[p.map].goals ? CC.MAPS[p.map] : null; };
  function tierMet(goal, a) { for (const k in goal) if (goalValue(k, a) < goal[k]) return false; return true; }
  function goalItem(k, need, a) {
    const cur = goalValue(k, a), fmt = v => k === 'money' ? CC.fmtMoney(v) : k === 'stars' ? String(Math.round(v * 10) / 10) : Math.round(v).toLocaleString();
    return { key: k, label: (GOAL_LABEL[k] || (v => k + ' ' + v))(need), cur, need, done: cur >= need, text: `${fmt(cur)} / ${fmt(need)}` };
  }
  const NEXT_SPECIES = [2, 4, 6, 8, 10, 14, 18, 24, 30, 40, 50, 60, 70, 80, 100, 120, 150], NEXT_VISITORS = [100, 300, 1000, 2500, 5000, 10000, 25000, 50000, 100000];
  const nextOf = (list, cur) => { for (const v of list) if (cur < v) return v; return 0; };
  /* Goals for the on-screen tracker (see docs/API.md). Cached for a moment because the tracker asks often. */
  let goalCache = null, goalAt = 0;
  function goals() {
    const p = S.park; if (!p || !p.parkd || p.mode === 'sandbox') return null;
    const now = Date.now();
    if (goalCache && goalCache.park === p && now - goalAt < 900) return goalCache.out;
    const a = animalInfo(), m = campaignMap();
    let out, zg = null;
    if (CC.zones && CC.zones.active && CC.zones.goals) { try { zg = CC.zones.active() ? CC.zones.goals() : null; } catch (e) { zg = null; } }
    if (zg) out = zg;                                  // Grand Zoo: the goals of the next land
    else if (m) {
      const medal = p.parkd.medal || 0, i = Math.min(medal, 2), t = MEDAL_NAMES[i + 1], g = m.goals[t];
      out = { title: t[0].toUpperCase() + t.slice(1) + ' medal', tier: t, done: medal >= 3, map: m.name, items: Object.keys(g).map(k => goalItem(k, g[k], a)) };
      if (out.done) for (const it of out.items) it.done = true;
    } else {
      const items = [];
      const star = Math.min(5, Math.max(Math.floor(park.rating + .001), num(p.parkd.star)) + 1);
      if (Math.max(Math.floor(park.rating + .001), num(p.parkd.star)) < 5) items.push(goalItem('stars', star, a));
      const ns = nextOf(NEXT_SPECIES.filter(v => v <= dexTotal()), a.species); if (ns) items.push(goalItem('species', ns, a));
      const nv = nextOf(NEXT_VISITORS, guestsTotal()); if (nv) items.push(goalItem('guestsTotal', nv, a));
      out = items.length ? { title: 'Grow your zoo', tier: '', done: false, items } : null;
    }
    goalCache = { park: p, out }; goalAt = now;
    return out;
  }
  function checkGoals() {
    const m = campaignMap(); if (!m) return;
    const p = S.park, a = animalInfo();
    let tier = 0; for (const [i, t] of ['bronze', 'silver', 'gold'].entries()) { if (tierMet(m.goals[t], a)) tier = i + 1; else break; }
    if (tier <= (p.parkd.medal || 0)) return;
    const was = (CC.save.data.medals || {})[m.id] || 0;
    p.parkd.medal = park.medal = tier; goalCache = null;
    CC.save.data.medals = CC.save.data.medals || {};
    CC.save.data.medals[m.id] = Math.max(was, tier);
    const name = MEDAL_NAMES[tier], Name = name[0].toUpperCase() + name.slice(1);
    CC.news(`You earned a ${name} medal on ${m.name}!`, 'good'); CC.sfx('fanfare');
    if (CC.fx && CC.fx.banner) CC.fx.banner(`${Name} medal!`, m.name, 'gold');
    if (tier > was) CC.hub.feed('level', `earned a ${name} medal on ${m.name}!`);
    const next = maps.find(q => q.prev === m.id), newlyOpen = next && was < 1 && tier >= 1;
    if (newlyOpen) CC.news(`${next.name} is now unlocked. Start it from New park.`, 'good');
    postScores();
    if (CC.save.soon) CC.save.soon();
    style();
    const ng = tier < 3 ? m.goals[MEDAL_NAMES[tier + 1]] : null;
    CC.ui.openPanel(() => ({
      title: `${Name} medal!`, sub: m.name,
      html: `<div class="pk-big">${MEDAL_ICONS[tier]}</div><p>Your zoo reached the ${name} goals on ${esc(m.name)}. Great work!</p>` +
        (newlyOpen ? `<p><b>${esc(next.name)}</b> is now unlocked.</p>` : '') +
        (ng ? `<p><b>Next, the ${MEDAL_NAMES[tier + 1]} medal:</b></p><ul class="pk-tips">${Object.keys(ng).map(k => `<li>${esc((GOAL_LABEL[k] || GOAL_TEXT[k])(ng[k]))}</li>`).join('')}</ul>` : '<p class="dim small">That\'s every medal on this map. Keep playing as long as you like!</p>'),
      actions: [{ label: 'Hooray!', primary: true, fn: () => CC.ui.closePanel() }],
    }), 'pk-medal');
  }

  /* ================= Hub scores ================= */
  function postScores() {
    const p = S.park; if (!p || p.mode === 'sandbox') return;
    // Medals board: every map counts 0–3 (bronze, silver, gold). The Grand Zoo counts as one map too
    // (1 land opened = bronze, 3 = silver, all 5 = gold; see zones.js), so no single park can run away with it.
    const medals = Object.values(CC.save.data.medals || {}).reduce((s, v) => s + CC.clamp(num(v), 0, 3), 0);
    CC.hub.scores({ hard: !!p.hardTag, rating: Math.round(park.rating * 10), value: zooValue(), dex: (CC.save.data.dex || []).length, medals });
  }

  /* ================= Windows ================= */
  const happyWord = h => `${h > .78 ? 'thrilled' : h > .62 ? 'happy' : h > .45 ? 'okay' : h > .3 ? 'grumpy' : 'miserable'} (${Math.round(h * 100)}%)`;
  const starText = s => { const f = Math.round(s); return '★'.repeat(f) + '☆'.repeat(5 - f); };
  function thoughtsHtml() {
    let th = []; try { th = CC.guests && CC.guests.thoughts ? CC.guests.thoughts() || [] : []; } catch (e) {}
    if (!th.length) return '<p class="dim small">No thoughts yet.</p>';
    return '<ul class="pk-tips">' + th.slice(0, 5).map(t => {
      if (typeof t === 'string') return `<li>${esc(t)}</li>`;
      const n = num(t.count, t.n); return `<li>${esc(t.text || t.t || '')}${n > 1 ? ` <span class="dim">(${n})</span>` : ''}</li>`;
    }).join('') + '</ul>';
  }
  let shownTips = [];
  const tipsHtml = b => {
    shownTips = b.tips;
    return b.tips.length ? b.tips.map((t, i) => `<div class="pk-tip"><span>${esc(t.text)}</span>${t.action ? `<button class="btn sm" data-tip="${i}">${esc(t.action.label)}</button>` : ''}</div>`).join('')
      : '<p class="dim small">Everything looks great. Keep it up!</p>';
  };
  const capHtml = b => b.capped ? `<p class="dim small">A zoo with ${animalInfo().species} species can earn ${b.cap.toFixed(1).replace('.0', '')} stars at most. More kinds of animals raise the limit.</p>` : '';
  const MODE_WORDS = { campaign: 'Campaign', freeform: 'Freeform', sandbox: 'Sandbox' };
  function modeText() {
    const p = S.park; if (!p) return '';
    const grand = CC.zones && CC.zones.active && CC.zones.active();
    return (grand ? 'Grand Zoo' : p.mode === 'campaign' ? 'Map tour' : MODE_WORDS[p.mode] || '') + (p.hard ? ' · <span class="pk-hard">Hardcore</span>' : '');
  }
  function goalsHtml() {
    if (CC.zones && CC.zones.active && CC.zones.html) { try { if (CC.zones.active()) return CC.zones.html(); } catch (e) {} }
    const m = campaignMap(); if (!m) return '';
    const a = animalInfo(), medal = S.park.parkd.medal || 0;
    return `<div class="pk-h">Goals on ${esc(m.name)}</div>` + ['bronze', 'silver', 'gold'].map((t, i) => {
      const g = m.goals[t], won = medal > i;
      return `<div class="pk-goal${won ? ' won' : ''}"><b>${MEDAL_ICONS[i + 1]} ${t[0].toUpperCase() + t.slice(1)}${won ? ' · earned!' : ''}</b>` +
        Object.keys(g).map(k => { const v = goalValue(k, a), ok = v >= g[k]; return `<div><span>${ok ? '✔' : '•'} ${esc(GOAL_TEXT[k] ? GOAL_TEXT[k](g[k]) : k)}</span><span class="${ok ? 'pos' : ''}">${k === 'money' ? CC.fmtMoney(v) : v.toLocaleString()}</span></div>`; }).join('') + '</div>';
    }).join('');
  }
  function openPark() {
    style();
    CC.ui.openPanel(() => {
      if (!S.park) return null;
      const b = breakdown(), g = guestInfo();
      return {
        title: 'Your park', sub: S.park.name + (S.park.hard ? ' · Hardcore' : ''), wide: true,
        html: `<div class="pk-stars" data-live="pk-st">${starText(park.rating)} <small>${park.rating.toFixed(1)}</small></div>` +
          b.parts.map(pt => CC.ui.bar(pt.name, pt.v, 'pk-b-' + pt.id)).join('') +
          `<div data-live="pk-cap">${capHtml(b)}</div>` +
          `<div class="pk-h">How to earn more stars</div><div data-live="pk-tips">${tipsHtml(b)}</div>` +
          `<div class="pk-h">Visitors</div>` +
          CC.ui.stat('In the park now', g.count, 'pk-gn') + CC.ui.stat('Today', g.today, 'pk-gt') + CC.ui.stat('All time', guestsTotal().toLocaleString(), 'pk-ga') +
          CC.ui.stat('Guests are', happyWord(g.happy), 'pk-gh') +
          `<div class="pk-h">What guests are thinking</div><div data-live="pk-th">${thoughtsHtml()}</div>` +
          `<div class="pk-h">Your zoo</div>` +
          CC.ui.stat('Zoo value', CC.fmtMoney(zooValue()), 'pk-val') + CC.ui.stat('Fame', Math.round(park.fame) + ' / 100', 'pk-fame') +
          CC.ui.stat('Zoodex', `${(CC.save.data.dex || []).length} / ${dexTotal()}`, 'pk-dex') +
          CC.ui.stat('Park type', modeText(), 'pk-mode') +
          `<div data-live="pk-goals">${goalsHtml()}</div>`,
        wire(root) {
          root.onclick = ev => {
            const bt = ev.target.closest('[data-tip]'); if (!bt) return;
            const t = shownTips[+bt.dataset.tip]; if (!t || !t.action) return;
            CC.sfx('click'); try { t.action.fn(); } catch (e) { console.error('[park.tip]', e); }
          };
        },
        update(root) {
          const b2 = breakdown(), g2 = guestInfo(), L = (id, v) => CC.ui.live(root, id, v);
          L('pk-st', `${starText(park.rating)} <small>${park.rating.toFixed(1)}</small>`);
          for (const pt of b2.parts) CC.ui.liveBar(root, 'pk-b-' + pt.id, pt.v);
          L('pk-tips', tipsHtml(b2)); L('pk-cap', capHtml(b2)); L('pk-gn', g2.count); L('pk-gt', g2.today); L('pk-ga', guestsTotal().toLocaleString());
          L('pk-th', thoughtsHtml()); L('pk-gh', happyWord(g2.happy)); L('pk-val', CC.fmtMoney(zooValue())); L('pk-fame', Math.round(park.fame) + ' / 100');
          L('pk-dex', `${(CC.save.data.dex || []).length} / ${dexTotal()}`); L('pk-mode', modeText()); L('pk-goals', goalsHtml());
        },
      };
    }, 'pk-park');
  }

  const sumEntry = e => { let s = 0; for (const k in e) if (k !== 'day') s += e[k] || 0; return s; };
  function ledgerHtml() {
    const e = S.park.econ, week = e.history.slice(-7), rows = [];
    let tT = 0, tW = 0;
    for (const c of CC.econ.CATS) {
      const t = e.today[c] || 0, w = week.reduce((s, h) => s + (h[c] || 0), 0);
      tT += t; tW += w; if (!t && !w) continue;
      rows.push(`<tr><td>${esc(CC.econ.CAT_NAMES[c] || c)}</td><td class="${t >= 0 ? 'pos' : 'negv'}">${CC.fmtMoney(t)}</td><td class="${w >= 0 ? 'pos' : 'negv'}">${CC.fmtMoney(w)}</td></tr>`);
    }
    return `<table class="ledger"><tr><td class="dim">Category</td><td class="dim">Today</td><td class="dim">Last 7 days</td></tr>${rows.join('') || '<tr><td colspan="3" class="dim">No money in or out yet.</td></tr>'}` +
      `<tr><td><b>Profit</b></td><td class="${tT >= 0 ? 'pos' : 'negv'}"><b>${CC.fmtMoney(tT)}</b></td><td class="${tW >= 0 ? 'pos' : 'negv'}"><b>${CC.fmtMoney(tW)}</b></td></tr></table>`;
  }
  function chartHtml() {
    const h = S.park.econ.history.slice(-14).map(sumEntry);
    if (!h.length) return '<p class="dim small">The chart fills in after your first day.</p>';
    const mx = Math.max(1, ...h.map(Math.abs));
    return '<div class="pk-chart">' + h.map(v => `<div class="pk-col"><div class="pk-mid"></div><i class="${v >= 0 ? 'p' : 'n'}" style="height:${Math.round(Math.abs(v) / mx * 50)}%" title="${CC.fmtMoney(v)}"></i></div>`).join('') + '</div>';
  }
  /* Yesterday in one sentence: what came in, what went out, and whether that's okay. */
  const ONE_OFF = { construction: 1, animals: 1, research: 1 };
  function splitEntry(e) {
    let inn = 0, out = 0, big = '', bigV = 0, run = 0;
    for (const c of CC.econ.CATS) {
      const v = num(e[c]); if (!v) continue;
      if (v > 0) inn += v; else { out -= v; if (-v > bigV) { bigV = -v; big = c; } }
      if (!ONE_OFF[c]) run += v;
    }
    return { inn, out, profit: inn - out, big, bigV, run };
  }
  const COST_WORDS = { staff: 'staff wages', upkeep: 'upkeep of your buildings', animals: 'animals and their food', construction: 'building', research: 'research', loan: 'loan interest', shops: 'shop supplies', other: 'other costs' };
  function headlineHtml() {
    const p = S.park, e = p.econ, h = e.history, sb = sandbox();
    if (sb) return '<div class="pk-head"><b>Sandbox</b><br>Money is unlimited here. Build whatever you like!</div>';
    if (!h.length) {
      const t = splitEntry(e.today);
      return `<div class="pk-head"><b>Today so far: earned ${CC.fmtMoney(t.inn)}, spent ${CC.fmtMoney(t.out)}.</b><br><span class="small">Your first full-day report shows up tomorrow. Spending on building and animals is normal at the start.</span></div>`;
    }
    const y = splitEntry(h[h.length - 1]);
    let verdict, cls = '';
    if (y.profit >= 0) { cls = 'good'; verdict = y.inn > 0 ? 'Your zoo is making money.' : 'Nothing earned and nothing spent.'; }
    else if (y.run >= 0) { verdict = `You spent more than you earned, mostly on ${COST_WORDS[y.big] || 'building'}. That's fine while you're growing: day to day, your zoo pays for itself.`; }
    else {
      cls = 'bad';
      let big = '', bigV = 0; const last = h[h.length - 1];
      for (const c of CC.econ.CATS) { const v = num(last[c]); if (!ONE_OFF[c] && -v > bigV) { bigV = -v; big = c; } }
      verdict = `You're losing money each day. Biggest cost: ${COST_WORDS[big] || 'running costs'}.` + (p.open === false ? ' Your zoo is closed, so no guests are paying. Open the gates!' : y.inn < 50 ? ' Hardly any guests are paying to get in.' : '');
    }
    return `<div class="pk-head ${cls}"><b>Yesterday: earned ${CC.fmtMoney(y.inn)}, spent ${CC.fmtMoney(y.out)}, ${y.profit >= 0 ? 'profit' : 'loss'} <span class="${y.profit >= 0 ? 'pos' : 'negv'}">${CC.fmtMoney(Math.abs(y.profit))}</span>.</b><br><span class="small">${esc(verdict)}</span></div>`;
  }
  function shopsLine() {
    let g = null; try { g = CC.guests && CC.guests.stats ? CC.guests.stats() : null; } catch (e) {}
    if (!g || (!g.sales && !g.spend)) return '';
    return `<p class="dim small">Shops today: sold ${CC.fmtMoney(g.sales)}, supplies cost ${CC.fmtMoney(g.cogs)}. Each guest spends about ${CC.fmtMoney(g.spend)} in your shops.</p>`;
  }
  function feeHtml() {
    const fee = num(S.park.econ.entryFee), fair = park.fairFee();
    let feel = 'fair', exp = 0;
    try { if (CC.guests && CC.guests.feeFeel) feel = CC.guests.feeFeel(fee); if (CC.guests && CC.guests.expected) exp = CC.guests.expected(); } catch (e) {}
    const good = feel === 'fair' || feel === 'a bargain';
    const note = feel === 'a bargain' ? 'More guests come, and they arrive in a good mood. You could charge a bit more.'
      : feel === 'fair' ? 'A good price for your zoo right now.'
        : feel === 'too high' ? 'Some guests turn back at the gate, and the rest arrive grumpy.' : 'Most guests turn back at the gate.';
    return `<div class="pk-feel">Guests think: <span class="${good ? 'pos' : 'negv'}">${feel}</span></div>` +
      `<p class="dim small">${note} About ${CC.fmtMoney(fair)} feels fair for a ★ ${park.rating.toFixed(1)} zoo with your animals. Better zoos can charge more.` +
      (exp > 0 ? ` At this price, expect about ${exp} visitors on a full day.` : '') + '</p>';
  }
  const loanText = () => { const l = num(S.park.econ.loan); return l ? `${CC.fmtMoney(l)} owed · interest ${CC.fmtMoney(l * .01 / 7)} a day` : 'No loan'; };
  const LOAN_STEP = 10000, LOAN_MAX = 50000;
  function moneyAct(act) {
    const p = S.park, e = p.econ;
    if (act.slice(0, 3) === 'fee') e.entryFee = CC.clamp(num(e.entryFee) + (+act.slice(3) || 0), 0, 99);
    else if (act === 'loan') {
      if (num(e.loan) + LOAN_STEP > LOAN_MAX) { CC.ui.toast(`The bank won't lend more than ${CC.fmtMoney(LOAN_MAX)}.`, 'bad'); CC.sfx('error'); return; }
      e.loan = num(e.loan) + LOAN_STEP; p.money += LOAN_STEP; CC.ui.money(); CC.sfx('cash');
      CC.news(`You borrowed ${CC.fmtMoney(LOAN_STEP)} from the bank.`, 'info');
    } else if (act === 'repay' || act === 'repayAll') {
      const amt = act === 'repay' ? Math.min(LOAN_STEP, num(e.loan)) : num(e.loan);
      if (!amt) return;
      if (p.money < amt) { CC.ui.toast('Not enough money to pay that back.', 'bad'); CC.sfx('error'); return; }
      e.loan -= amt; p.money -= amt; CC.ui.money(); CC.sfx('cash');
      CC.news(e.loan ? `You paid back ${CC.fmtMoney(amt)}.` : 'Your loan is fully paid off!', 'good');
    }
    CC.sfx('click'); checkDebt(); CC.ui.refreshPanel(); if (CC.save.soon) CC.save.soon();
  }
  /* Out of money? Keep a lasting alert up until the balance is back above zero. */
  function checkDebt() {
    const p = S.park, AL = CC.alerts; if (!p || !AL) return;
    if (!sandbox() && p.money < 0) AL.set('debt', { text: `You're ${CC.fmtMoney(-p.money)} in debt. See what costs the most, or take a loan.`, kind: 'bad', focus: { x: N / 2, z: N - 3 }, open: openMoney });
    else AL.clear('debt');
  }
  function openMoney() {
    style();
    CC.ui.openPanel(() => {
      if (!S.park) return null;
      const p = S.park, e = p.econ, sb = sandbox();
      return {
        title: 'Money', sub: p.name, wide: true,
        html: CC.ui.stat('In the bank', sb ? 'Unlimited money' : CC.fmtMoney(p.money), 'pk-bal') +
          `<div data-live="pk-hl">${headlineHtml()}</div>` +
          `<div class="pk-h">Entry fee</div><div class="pk-row"><button class="btn sm" data-act="fee-5">− $5</button><button class="btn sm" data-act="fee-1">− $1</button><span class="pk-fee">${CC.fmtMoney(e.entryFee)}</span><button class="btn sm" data-act="fee1">+ $1</button><button class="btn sm" data-act="fee5">+ $5</button></div>` +
          `<div data-live="pk-fh">${feeHtml()}</div>` +
          `<div class="pk-h">Income and costs</div><div data-live="pk-led">${ledgerHtml()}</div><div data-live="pk-shops">${shopsLine()}</div>` +
          `<div class="pk-h">Daily profit, last 14 days</div><div data-live="pk-ch">${chartHtml()}</div>` +
          (sb ? '' : `<div class="pk-h">Bank loan</div>${CC.ui.stat('Loan', loanText(), 'pk-loan')}` +
            `<div class="pk-row"><button class="btn sm" data-act="loan">Borrow ${CC.fmtMoney(LOAN_STEP)}</button><button class="btn sm" data-act="repay"${e.loan ? '' : ' disabled'}>Pay back ${CC.fmtMoney(LOAN_STEP)}</button><button class="btn sm" data-act="repayAll"${e.loan ? '' : ' disabled'}>Pay all</button></div>` +
            `<p class="dim small">Loans cost about 1% a week. A big loan makes visitors worry and lowers your rating. You can borrow up to ${CC.fmtMoney(LOAN_MAX)}.</p>`),
        wire(root) { root.onclick = ev => { const b = ev.target.closest('[data-act]'); if (b && !b.disabled) moneyAct(b.dataset.act); }; },
        update(root) {
          const L = (id, v) => CC.ui.live(root, id, v);
          L('pk-bal', sandbox() ? 'Unlimited money' : CC.fmtMoney(S.park.money)); L('pk-led', ledgerHtml()); L('pk-ch', chartHtml());
          L('pk-hl', headlineHtml()); L('pk-shops', shopsLine()); L('pk-fh', feeHtml()); if (!sandbox()) L('pk-loan', loanText());
        },
      };
    }, 'pk-money');
  }

  function researchHtml() {
    const cur = research.current();
    let h = cur ? `<div class="pk-rs active"><b>Now researching: ${esc(cur.name)}</b>${unlocksHtml(cur.id, true)}${CC.ui.bar('Progress', cur.frac, 'pk-rp')}<div class="pk-rl"><small class="dim" data-live="pk-rd">${Math.max(0, cur.days - cur.prog).toFixed(1)} days to go · ${CC.fmtMoney(cur.cost)} a day</small><button class="btn sm" data-rs="cancel">Pause</button></div></div>`
      : '<p class="dim small">Pick a project to unlock new things. Only one runs at a time, and you pay for it day by day.</p>';
    for (const g of GROUPS) {
      h += `<div class="pk-h">${esc(g)}</div>`;
      for (const r of research.list().filter(x => x.group === g)) {
        const st = r.state, part = r.progress > 0 && st !== 'done';
        const needs = r.req.filter(q => !research.has(q)).map(q => RSD[q].name).join(' and ');
        h += `<div class="pk-rs ${st}"><b>${st === 'done' ? '✔ ' : st === 'locked' ? '🔒 ' : ''}${esc(r.name)}</b><small>${esc(r.desc)}</small>` +
          (st === 'done' ? '' : unlocksHtml(r.id, st !== 'locked')) +
          `<div class="pk-rl"><small class="dim">${st === 'done' ? 'Done' : st === 'active' ? 'In progress' : st === 'locked' ? 'Needs ' + esc(needs) : `${CC.fmtMoney(r.cost)} a day for ${r.days} days (${CC.fmtMoney(r.cost * r.days)} in all)${part ? ` · ${Math.round(r.progress / r.days * 100)}% done` : ''}`}</small>` +
          (st === 'ready' ? `<button class="btn sm${cur ? '' : ' primary'}" data-rs="${r.id}"${cur ? ' disabled' : ''}>${part ? 'Resume' : 'Start'}</button>` : '') + '</div></div>';
      }
    }
    return h;
  }
  function openResearch() {
    style();
    CC.ui.openPanel(() => {
      if (!S.park) return null;
      if (sandbox()) return { title: 'Research', sub: S.park.name, html: '<p>Everything is already unlocked in sandbox. Have fun!</p>' };
      return {
        title: 'Research', sub: S.park.name, wide: true, html: researchHtml(),
        wire(root) {
          root.onclick = ev => {
            const b = ev.target.closest('[data-rs]'); if (!b || b.disabled) return;
            CC.sfx('click');
            if (b.dataset.rs === 'cancel') research.cancel(); else research.start(b.dataset.rs);
            CC.ui.refreshPanel();
          };
        },
        update(root) {
          const cur = research.current(); if (!cur) return;
          CC.ui.liveBar(root, 'pk-rp', cur.frac);
          CC.ui.live(root, 'pk-rd', `${Math.max(0, cur.days - cur.prog).toFixed(1)} days to go · ${CC.fmtMoney(cur.cost)} a day`);
        },
      };
    }, 'pk-research');
  }

  /* ================= Hardcore switch (pause menu) =================
     park.hard    = hardcore is on right now (CC.hard() reads it).
     park.hardTag = on since the park's first day and never switched off. Only this earns the leaderboard tag. */
  function setHard(on) {
    const p = S.park; if (!p) return false;
    on = !!on; if (!!p.hard === on) return on;
    p.hard = on;
    p.hardTag = on && num(p.day) <= 1;
    CC.news(on ? 'Hardcore is on. Keep those fences strong!' : 'Hardcore is off. Back to the classic rules.', 'info');
    try { CC.run('hardcore', on); } catch (e) {}
    try { if (CC.ui.panelOpen()) CC.ui.refreshPanel(); } catch (e) {}
    if (CC.save.soon) CC.save.soon();
    return on;
  }
  CC.ui.addPauseButton({
    id: 'pk-hard',
    label: () => 'Hardcore: ' + (S.park && S.park.hard ? 'on' : 'off'),
    fn() {
      const p = S.park; if (!p) return;
      if (!p.hard) {
        const first = num(p.day) <= 1, sb = p.mode === 'sandbox';
        const board = sb ? '' : first ? '\n\nKeep it on from today and this park gets a Hardcore tag on the leaderboards.'
          : '\n\nThis park will not get the Hardcore tag on the leaderboards. That is only for parks that are Hardcore from day 1.';
        if (confirm('Turn on Hardcore?\n\n• Dangerous animals that escape can hurt guests.\n• Sickness can spread from one enclosure to the next.' + board + '\n\nYou can switch it off again any time.')) setHard(true);
      } else {
        const tag = p.hardTag && p.mode !== 'sandbox' ? '\n\nThis park will lose its Hardcore tag on the leaderboards for good.' : '';
        if (confirm('Turn off Hardcore?\n\nEscaped animals will no longer hurt guests, and sickness will stay inside one enclosure.' + tag)) setHard(false);
      }
    },
  });

  CC.ui.addManage({ id: 'park', name: 'Park', icon: '★', order: 10, open: openPark });
  CC.ui.addManage({ id: 'money', name: 'Money', icon: '💰', order: 20, open: openMoney });
  CC.ui.addManage({ id: 'research', name: 'Research', icon: '🔬', order: 30, open: openResearch });

  /* ================= System ================= */
  const defaults = () => ({ research: { done: [], cur: null, prog: {} }, fame: 0, medal: 0, guestsTotal: 0 });
  CC.systems.push({
    name: 'park',
    init(p) {
      const m = p.map && CC.MAPS[p.map];
      p.parkd = defaults();
      if (m && m.research) p.parkd.research.done = m.research.slice();
    },
    load(p) {
      const d = p.parkd = Object.assign(defaults(), p.parkd);
      p.hard = !!p.hard; p.hardTag = !!(p.hard && p.hardTag);   // older saves: classic, no tag
      d.research = Object.assign({ done: [], cur: null, prog: {} }, d.research);
      done = new Set(d.research.done);
      delete d.tips;                                  // old timed tip queue: the on-screen guide replaced it
      park.fame = num(d.fame); park.medal = num(d.medal); goalCache = null;
      if (typeof p.rating === 'number' && p.rating > 0) { park.rating = p.rating; CC.ui.setRating(park.rating); }
      else updateRating(1);
      if (typeof d.star !== 'number') d.star = Math.floor(park.rating + .001);   // older saves: don't re-celebrate stars they already have
      checkDebt();
    },
    created(p) {
      const m = p.map && CC.MAPS[p.map];
      if (p.mode === 'freeform' && m && p.money === m.startMoney) p.money = CC.START_MONEY.freeform;   // freeform always starts with the freeform amount
      if (m && m.decorate) try { m.decorate(p.seed); } catch (e) { console.error('[park.decorate]', e); }
      updateRating(1); CC.ui.money();
    },
    save(p) {
      p.parkd.fame = Math.round(park.fame * 10) / 10; p.parkd.medal = park.medal;
      p.parkd.research.done = [...done];
      p.rating = Math.round(park.rating * 100) / 100;
    },
    unload() { done = new Set(); park.rating = 0; park.fame = 0; park.medal = 0; goalCache = null; exCache = null; },
    hour(h) {
      if (!S.park || !S.park.parkd) return;
      researchHour();
      updateRating(.06);
      guestsTotal();
      checkDebt();
    },
    day() {
      const p = S.park; if (!p || !p.parkd) return;
      const loan = num(p.econ && p.econ.loan);
      if (loan > 0 && !sandbox()) CC.econ.charge(loan * .01 / 7, 'loan');
      updateRating(.25); checkDebt();
      park.fame = CC.clamp(park.fame + (park.rating * 20 - park.fame) * .08, 0, 100); p.parkd.fame = park.fame;
      checkGoals();
      postScores();
    },
  });
})();
