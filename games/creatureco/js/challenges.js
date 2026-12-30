'use strict';
/* ============ Challenges: now-and-then objectives with a reward ============
   Every few days (never in the first week, never two at once, never in sandbox, never during the getting-started
   guide) the zoo is offered one challenge sized to the park: Accept or No thanks. Winning is a little party and
   pays a reward (money, fame or a free animal). Running out of time costs nothing.

   Saved: park.chal = {
     next:  day the next offer may arrive,
     offer: null | challenge (waiting for an answer; goes away by itself after 2 days),
     cur:   null | challenge (accepted),
     won, lost, declined: counts,   last: id of the latest template (so the same one doesn't repeat) }
   challenge = { id, title, text, need, days, start (day + hour/24), end, base (number or null), best,
                 reward: { kind: 'money'|'fame'|'animal', amount, sp, text } }

   CC.challenges.current() → null | { title, text, cur, need, daysLeft, reward }   (goals tracker)
   CC.challenges.offered() → null | { title, text, need, days, reward }
   CC.challenges.accept() / .decline() → answer the waiting offer
   CC.challenges.open()   → the Challenges window (also in the Manage menu)
   CC.challenges.offerNow(id) → make an offer right away (testing; id optional). Returns the offer or null.
   CC.challenges.TEMPLATES → [{ id, name }] */
(function () {
  const S = CC.state;
  const esc = s => CC.ui.esc(s);
  const num = v => typeof v === 'number' && isFinite(v) ? v : 0;
  const sandbox = () => !!S.park && S.park.mode === 'sandbox';
  const now = () => S.park ? S.park.day + num(S.park.hour) / 24 : 0;
  const cd = () => S.park && S.park.chal;
  const FIRST_DAY = 7, OFFER_DAYS = 2;

  /* ---------- a guarded look at the zoo ---------- */
  function look() {
    const p = S.park, c = { p, stars: 0, species: 0, animals: 0, happy: 0, guestHappy: 0, today: 0, total: 0, perDay: 0, list: [], ids: [], dinos: 0, money: p ? p.money : 0 };
    try { c.stars = num(CC.park.rating); } catch (e) {}
    try { const i = CC.park.info(); c.species = i.animals.species; c.animals = i.animals.count; c.happy = i.animals.happy; c.ids = i.animals.ids || []; c.guestHappy = i.guests.happy; c.today = i.guests.today; } catch (e) {}
    try { c.total = num(CC.park.guestsTotal()); } catch (e) {}
    try { c.list = (CC.animals && CC.animals.list && CC.animals.list()) || []; } catch (e) {}
    try { const s = CC.animals.stats(); c.dinos = num(s.themes && s.themes.dino); c.babiesNow = num(s.babies); } catch (e) {}
    try { const h = (p.guests && p.guests.history) || []; const l = h.slice(-3); c.perDay = l.length ? l.reduce((s, d) => s + num(d.visitors), 0) / l.length : c.today; } catch (e) {}
    return c;
  }
  const SP = id => (CC.SPECIES || {})[id];
  const has = id => { try { return CC.research.has(id); } catch (e) { return false; } };
  const round = (v, step) => Math.max(step, Math.round(v / step) * step);
  const INCOME = ['admissions', 'shops', 'rides', 'shows', 'donations'];
  /* Money that came in from guests since day `from` (whole days from the books, plus today). */
  function incomeSince(from) {
    const e = S.park && S.park.econ; if (!e) return 0;
    let s = 0;
    for (const h of e.history || []) if (h.day >= Math.floor(from)) for (const k of INCOME) s += Math.max(0, num(h[k]));
    for (const k of INCOME) s += Math.max(0, num((e.today || {})[k]));
    return s;
  }
  function weekIncome() {
    const e = S.park && S.park.econ; if (!e) return 0;
    const l = (e.history || []).slice(-7); if (!l.length) return 0;
    let s = 0; for (const h of l) for (const k of INCOME) s += Math.max(0, num(h[k]));
    return s / l.length * 7;
  }
  function attractions(kind) { try { return CC.attractions.list().filter(a => a.kind === kind); } catch (e) { return []; } }
  function attractionTotal(kind) {
    let t = 0; try { for (const a of attractions(kind)) t += num((CC.guests.attractionStats(a.id) || {}).total); } catch (e) {}
    return t;
  }
  const canCountRides = () => !!(CC.guests && CC.guests.attractionStats && CC.attractions);
  const litterAlert = () => { try { return CC.alerts.list().some(a => a.key === 'litter'); } catch (e) { return false; } };
  /* Creatures living in an enclosure with a theme (a volcano vent, a crystal cave…). */
  function themedCreatures(c) {
    let n = 0;
    try { for (const a of c.list) { const sp = SP(a.sp); if (!sp || sp.theme !== 'creature' || a.escaped || a.home == null) continue; const e = CC.world.encById.get(a.home); if (e && e.theme) n++; } } catch (e) {}
    return n;
  }
  const evolvedCount = c => { let n = 0; for (const a of c.list) { const sp = SP(a.sp); if (sp && sp.theme === 'creature' && sp.buyable === false) n++; } return n; };
  const babiesSince = (c, start) => { let n = 0; for (const a of c.list) if (a.baby && num(a.born) >= Math.floor(start)) n++; return n; };
  /* Species the player could adopt right now but doesn't have. */
  function adoptable(c, maxPrice) {
    const out = [];
    for (const id of CC.SPECIES_ORDER || Object.keys(CC.SPECIES || {})) {
      const sp = SP(id); if (!sp || sp.buyable === false || sp.theme === 'dino' || sp.legendary) continue;
      if (sp.research && !has(sp.research)) continue;
      if (num(sp.fame) > c.stars + .01) continue;
      if (sp.habitat === 'tank' && !has('exhibit_tank')) continue;
      if (sp.habitat === 'aviary' && !has('exhibit_aviary')) continue;
      if (maxPrice && num(sp.price) > maxPrice) continue;
      if (!c.ids.includes(id)) out.push(sp);
    }
    return out;
  }

  /* ---------- templates ----------
     ok(c)        can it be offered right now (achievable with what the player has)?
     make(c)      → { need, days, title, text, base }
     cur(ch, c)   progress number (compared with ch.need)
     hold         true: progress is "the best seen so far" (babies grow up, numbers wobble)
     reward       preferred reward kind */
  const TEMPLATES = [
    { id: 'vip', name: 'VIP visit', reward: 'fame',
      ok: c => c.species >= 2 && c.stars < 4.4 && Math.min(5, 1.5 + .25 * c.species) >= Math.ceil((c.stars + .3) * 2) / 2,
      make: c => { const need = Math.ceil((c.stars + .3) * 2) / 2; return { need, days: 10, title: 'A VIP is coming', text: `A VIP visits in 10 days. Reach ${need} stars before they arrive.` }; },
      cur: (ch, c) => Math.round(c.stars * 10) / 10 },
    { id: 'school', name: 'School trip', reward: 'money',
      ok: c => c.species >= 1 && c.p.open !== false && c.perDay >= 8,
      make: c => { const need = round(Math.max(60, c.perDay * 7 * 1.2), 10); return { need, days: 7, base: c.total, title: 'School trip', text: `Schools are planning their trips. Welcome ${need.toLocaleString()} visitors this week.` }; },
      cur: (ch, c) => c.total - num(ch.base) },
    { id: 'babies', name: 'Baby boom', reward: 'animal', hold: true,
      ok: c => { const n = {}; for (const a of c.list) if (!a.baby) n[a.sp] = (n[a.sp] || 0) + 1; return Object.values(n).some(v => v >= 2) && c.happy >= .55; },
      make: c => { const need = c.animals >= 16 ? 3 : 2; return { need, days: 14, title: 'Baby boom', text: `Have ${need} babies born or hatched in the next 14 days. Happy pairs with room to grow do the rest.` }; },
      cur: (ch, c) => babiesSince(c, ch.start) },
    { id: 'clean', name: 'Clean sweep', reward: 'money',
      ok: c => c.perDay >= 20,
      make: () => ({ need: 5, days: 9, title: 'Clean sweep', text: 'Keep your zoo tidy: 5 days in a row with no litter warning.' }),
      cur: ch => Math.floor(Math.max(0, now() - num(ch.base == null ? ch.start : ch.base)) + 1e-6),
      hourly(ch) { if (litterAlert()) ch.base = now(); } },
    { id: 'photo', name: 'Photo contest', reward: 'fame',
      ok: c => !sandbox() && has('exhibit_themes') && !!(CC.research.def && CC.research.def('exhibit_themes')) && themedCreatures(c) === 0 && (c.list.some(a => (SP(a.sp) || {}).theme === 'creature') || adoptable(c).some(sp => sp.theme === 'creature')),
      make: () => ({ need: 1, days: 12, title: 'Photo contest', text: 'A magazine wants a great picture. House a creature in a themed exhibit within 12 days.' }),
      cur: (ch, c) => themedCreatures(c) },
    { id: 'newkinds', name: 'New arrivals', reward: 'money', hold: true,
      ok: c => c.species >= 1 && adoptable(c).length >= 3,
      make: c => ({ need: 2, days: 10, base: c.species, title: 'New arrivals', text: 'Guests love something new. Add 2 new kinds of animals in 10 days.' }),
      cur: (ch, c) => c.species - num(ch.base) },
    { id: 'happy', name: 'Happy homes', reward: 'animal',
      ok: c => c.animals >= 4 && c.happy < .78 && c.happy > .35,
      make: c => { const need = c.happy < .6 ? 70 : 80; return { need, days: 7, title: 'Happy homes', text: `An animal care group is checking in. Get your animals' average happiness to ${need}% within 7 days.` }; },
      cur: (ch, c) => Math.round(c.happy * 100) },
    { id: 'smiles', name: 'Smiles all round', reward: 'fame',
      ok: c => c.perDay >= 20 && c.guestHappy < .74 && c.guestHappy > .3,
      make: c => { const need = c.guestHappy < .58 ? 65 : 75; return { need, days: 7, title: 'Smiles all round', text: `A travel writer is asking around. Get guest happiness to ${need}% within 7 days.` }; },
      cur: (ch, c) => c.today >= 5 || c.p.hour < 9 ? Math.round(c.guestHappy * 100) : 0 },
    { id: 'earner', name: 'Big week', reward: 'fame',
      ok: c => weekIncome() >= 1200 && c.p.open !== false,
      make: () => { const need = round(Math.max(1500, weekIncome() * 1.25), 100); return { need, days: 7, title: 'Big week', text: `Take in ${CC.fmtMoney(need)} from tickets, shops and rides over the next 7 days.`, money: true }; },
      cur: ch => Math.round(incomeSince(ch.start)) - num(ch.base),
      begin(ch) { ch.base = Math.round(incomeSince(ch.start)); } },
    { id: 'savings', name: 'Rainy day fund', reward: 'animal',
      ok: c => c.money >= 2000 && c.species >= 2 && weekIncome() > 0,
      make: c => { const need = round(c.money + Math.max(4000, weekIncome() * .6), 1000); return { need, days: 10, title: 'Rainy day fund', text: `Save up. Have ${CC.fmtMoney(need)} in the bank within 10 days.`, money: true }; },
      cur: (ch, c) => Math.max(0, Math.round(c.money)) },
    { id: 'dino', name: 'Dino day', reward: 'money', hold: true,
      ok: c => !sandbox() && has('paleo') && !!(CC.world && CC.world.objectsWithTag) && (() => { try { return CC.world.objects().some(o => /fossil|lab/.test(o.t + ' ' + (o.def.tags || []).join(' '))); } catch (e) { return false; } })(),
      make: c => ({ need: 1, days: 30, base: c.dinos, title: 'Dino day', text: 'The newspapers want a dinosaur story. Hatch a new dinosaur within 30 days.' }),
      cur: (ch, c) => c.dinos - num(ch.base) },
    { id: 'rides', name: 'Ride rush', reward: 'money',
      ok: c => canCountRides() && attractions('ride').length > 0 && c.perDay >= 15,
      make: c => { const need = round(Math.max(30, c.perDay * 7 * .3), 10); return { need, days: 7, base: attractionTotal('ride'), title: 'Ride rush', text: `Everybody on board! Give ${need} rides in the next 7 days.` }; },
      cur: ch => attractionTotal('ride') - num(ch.base) },
    { id: 'showtime', name: 'Full house', reward: 'fame',
      ok: c => canCountRides() && attractions('show').length > 0 && c.perDay >= 15,
      make: c => { const need = round(Math.max(30, c.perDay * 7 * .25), 10); return { need, days: 7, base: attractionTotal('show'), title: 'Full house', text: `Pack the arena. Have ${need} guests watch a show in the next 7 days.` }; },
      cur: ch => attractionTotal('show') - num(ch.base) },
    { id: 'evolve', name: 'Growing up', reward: 'fame', hold: true,
      ok: c => c.list.some(a => { const sp = SP(a.sp); return sp && sp.evolve && num(a.happy) >= .6; }),
      make: c => ({ need: 1, days: 21, base: evolvedCount(c), title: 'Growing up', text: 'Keep a creature happy and it changes into its grown form. See one evolve within 21 days.' }),
      cur: (ch, c) => evolvedCount(c) - num(ch.base) },
    { id: 'bigfamily', name: 'Big family', reward: 'money', hold: true,
      ok: c => c.animals >= 3 && c.animals < 60,
      make: c => { const need = c.animals + Math.max(3, Math.round(c.animals * .3)); return { need, days: 12, title: 'Big family', text: `Grow your zoo family to ${need} animals within 12 days. Adopting and babies both count.` }; },
      cur: (ch, c) => c.animals },
  ];
  const TD = {}; TEMPLATES.forEach(t => TD[t.id] = t);

  /* ---------- rewards ---------- */
  function makeReward(t, c) {
    const size = 1 + c.species * .35 + Math.min(4, c.perDay / 80);
    let kind = t.reward;
    if (kind === 'animal') {
      const A = CC.animals;
      const pool = A && typeof A.grant === 'function' ? adoptable(c, 2500 + c.stars * 2500).filter(sp => !sp.habitat || sp.habitat === 'open') : [];
      if (pool.length) { const sp = pool[Math.random() * pool.length | 0]; return { kind, sp: sp.id, text: 'a free ' + sp.name }; }
      kind = 'money';
    }
    if (kind === 'fame') { const amount = CC.clamp(Math.round(3 + c.stars), 3, 8), cash = round(400 * size, 100); return { kind, amount, cash, text: `fame +${amount} and ${CC.fmtMoney(cash)}` }; }
    const amount = round(900 * size, 100);
    return { kind: 'money', amount, text: CC.fmtMoney(amount) };
  }
  function payReward(r) {
    if (!r) return;
    try {
      if (r.kind === 'animal' && CC.animals && typeof CC.animals.grant === 'function' && SP(r.sp)) { CC.animals.grant(r.sp, 'from your challenge'); try { CC.ui.refreshTray(); } catch (e) {} return; }
      if (r.kind === 'animal') { const sp = SP(r.sp); CC.econ.earn(Math.max(500, num(sp && sp.price)), 'other'); return; }   // can't hand it over: pay its price instead
      if (r.kind === 'fame') { if (CC.park && CC.park.addFame) CC.park.addFame(r.amount); if (r.cash) CC.econ.earn(r.cash, 'other'); return; }
      CC.econ.earn(num(r.amount), 'other');
    } catch (e) { console.error('[challenges.reward]', e); }
  }

  /* ---------- progress ---------- */
  function progress(ch, c) {
    const t = TD[ch.id]; if (!t) return 0;
    let v = 0; try { v = num(t.cur(ch, c || look())); } catch (e) { v = 0; }
    v = Math.max(0, v);
    if (t.hold) { ch.best = Math.max(num(ch.best), v); return ch.best; }
    return v;
  }
  const fmt = (ch, v) => ch.money ? CC.fmtMoney(v) : ch.id === 'happy' || ch.id === 'smiles' ? Math.round(v) + '%' : String(Math.round(v * 10) / 10);
  const daysLeft = ch => Math.max(0, Math.ceil(ch.end - now() - 1e-6));

  /* ---------- offers ---------- */
  function build(id) {
    const c = look(); let t = id ? TD[id] : null;
    if (!t) {
      const d = cd(), pool = TEMPLATES.filter(q => { try { return q.id !== (d && d.last) && q.ok(c); } catch (e) { return false; } });
      if (!pool.length) return null;
      t = pool[Math.random() * pool.length | 0];
    }
    let m; try { m = t.make(c); } catch (e) { return null; }
    if (!m || !(m.need > 0)) return null;
    return Object.assign({ id: t.id, base: null, best: 0 }, m, { reward: makeReward(t, c) });
  }
  const quiet = () => { try { return !CC.ui.panelOpen() && !CC.ui.trayOpen() && !CC.tools.cur && !S.paused; } catch (e) { return false; } };
  function offer(id) {
    const d = cd(); if (!d || d.cur || sandbox()) return null;
    const ch = build(id); if (!ch) { d.next = Math.floor(now()) + 2; return null; }
    ch.until = now() + OFFER_DAYS; d.offer = ch; d.last = ch.id;
    CC.sfx('select');
    if (CC.alerts) CC.alerts.set('challenge', { text: `New challenge: ${ch.title}. Tap to see it.`, kind: 'info', open: openWindow });
    if (quiet()) openWindow(); else CC.ui.toast(`New challenge: ${ch.title}. Find it under ★ Manage, Challenges.`, 'good');
    if (CC.save.soon) CC.save.soon();
    return ch;
  }
  function accept() {
    const d = cd(); if (!d || !d.offer || d.cur) return false;
    const ch = d.offer; d.offer = null;
    ch.start = now(); ch.end = ch.start + ch.days; delete ch.until;
    const t = TD[ch.id]; if (t && t.begin) try { t.begin(ch); } catch (e) {}
    if (ch.id === 'clean') ch.base = ch.start;
    d.cur = ch;
    if (CC.alerts) CC.alerts.clear('challenge');
    CC.news(`Challenge accepted: ${ch.title}. You have ${ch.days} days.`, 'info'); CC.sfx('click');
    if (CC.save.soon) CC.save.soon();
    return true;
  }
  function decline(silent) {
    const d = cd(); if (!d || !d.offer) return false;
    d.offer = null; d.declined = num(d.declined) + 1; d.next = Math.floor(now()) + 3 + (Math.random() * 3 | 0);
    if (CC.alerts) CC.alerts.clear('challenge');
    if (!silent) CC.ui.toast('No problem. Another challenge will come along.', '');
    if (CC.save.soon) CC.save.soon();
    return true;
  }
  function win(ch) {
    const d = cd(); d.cur = null; d.won = num(d.won) + 1; d.next = Math.floor(now()) + 4 + (Math.random() * 4 | 0);
    payReward(ch.reward);
    const got = ch.reward ? ch.reward.text : '';
    CC.news(`Challenge won: ${ch.title}! Your reward: ${got}.`, 'good'); CC.sfx('fanfare');
    if (CC.fx && CC.fx.banner) CC.fx.banner('Challenge won!', `${ch.title} · ${got}`, 'gold');
    d.lastWon = { title: ch.title, reward: got, day: S.park.day };
    try { if (CC.ui.panelOpen()) CC.ui.refreshPanel(); } catch (e) {}
    if (CC.save.soon) CC.save.soon();
  }
  function lose(ch) {
    const d = cd(); d.cur = null; d.lost = num(d.lost) + 1; d.next = Math.floor(now()) + 3 + (Math.random() * 3 | 0);
    CC.news(`Time's up on "${ch.title}". No harm done. Another challenge will come along soon.`, 'info');
    try { if (CC.ui.panelOpen()) CC.ui.refreshPanel(); } catch (e) {}
    if (CC.save.soon) CC.save.soon();
  }
  function hourly() {
    const p = S.park, d = cd(); if (!p || !d || sandbox()) return;
    if (d.cur) {
      const ch = d.cur, t = TD[ch.id];
      if (!t) { d.cur = null; return; }
      if (t.hourly) try { t.hourly(ch); } catch (e) {}
      const v = progress(ch);
      if (v >= ch.need) win(ch); else if (now() >= ch.end) lose(ch);
      return;
    }
    if (d.offer) { if (now() >= num(d.offer.until)) decline(true); return; }
    const h = Math.floor(p.hour);
    if (p.day >= Math.max(FIRST_DAY, num(d.next)) && h >= 9 && h <= 16 && (!p.guide || p.guide.done)) offer();
  }

  /* ---------- window ---------- */
  function cardHtml(ch, live) {
    const v = live ? progress(ch) : 0;
    return `<div class="ch-card"><b>⭐ ${esc(ch.title)}</b><p>${esc(ch.text)}</p>` +
      (live ? CC.ui.bar(`${fmt(ch, v)} / ${fmt(ch, ch.need)}`, ch.need ? v / ch.need : 0, 'ch-bar') + `<p class="dim small" data-live="ch-left">${leftText(ch)}</p>` : `<p class="dim small">You get ${ch.days} days from when you accept.</p>`) +
      `<p><b>Reward:</b> ${esc(ch.reward ? ch.reward.text : '')}</p></div>`;
  }
  const leftText = ch => { const n = daysLeft(ch); return `${n} ${n === 1 ? 'day' : 'days'} left`; };
  let styled = false;
  function style() {
    if (styled) return; styled = true;
    const s = document.createElement('style');
    s.textContent = '.ch-card{border:2px solid var(--ink);border-radius:8px;padding:8px 10px;margin:6px 0;background:#fff0b8}.ch-card p{margin:4px 0}.ch-card b{font-size:15px}';
    document.head.appendChild(s);
  }
  function openWindow() {
    style();
    CC.ui.openPanel(() => {
      const d = cd(); if (!S.park) return null;
      if (sandbox() || !d) return { title: 'Challenges', sub: S.park.name, html: '<p>There are no challenges in sandbox. Just have fun!</p>' };
      const tally = `<p class="dim small">Won ${num(d.won)} · ran out of time ${num(d.lost)}${d.lastWon ? ` · last win: ${esc(d.lastWon.title)} (${esc(d.lastWon.reward)})` : ''}</p>`;
      if (d.offer) return {
        title: 'New challenge', sub: S.park.name,
        html: cardHtml(d.offer, false) + '<p class="dim small">Nothing bad happens if you say no, or if you run out of time.</p>',
        actions: [{ label: 'Accept', primary: true, fn: () => { accept(); CC.ui.closePanel(); } }, { label: 'No thanks', fn: () => { decline(); CC.ui.closePanel(); } }],
      };
      if (d.cur) return {
        title: 'Challenge', sub: S.park.name, html: cardHtml(d.cur, true) + tally,
        update(root) {
          const ch = cd() && cd().cur; if (!ch) return;
          const v = progress(ch); CC.ui.liveBar(root, 'ch-bar', ch.need ? v / ch.need : 0); CC.ui.live(root, 'ch-left', leftText(ch));
        },
      };
      const wait = Math.max(FIRST_DAY, num(d.next)) - S.park.day;
      return { title: 'Challenges', sub: S.park.name,
        html: `<p>No challenge right now. ${S.park.guide && !S.park.guide.done ? 'Finish getting started first.' : wait > 1 ? 'The next one should turn up in a few days.' : 'One should turn up soon.'}</p><p class="dim small">Challenges are small goals with a reward: money, fame or a free animal. You can always say no.</p>` + tally };
    }, 'ch-main');
  }

  /* ---------- public ---------- */
  CC.challenges = {
    TEMPLATES: TEMPLATES.map(t => ({ id: t.id, name: t.name })),
    current() {
      const d = cd(); if (!d || !d.cur || sandbox()) return null;
      const ch = d.cur, v = progress(ch);
      return { id: ch.id, title: ch.title, text: ch.text, cur: Math.min(v, ch.need), need: ch.need, daysLeft: daysLeft(ch), reward: ch.reward ? ch.reward.text : '' };
    },
    offered() { const d = cd(); if (!d || !d.offer) return null; const ch = d.offer; return { id: ch.id, title: ch.title, text: ch.text, need: ch.need, days: ch.days, reward: ch.reward ? ch.reward.text : '' }; },
    accept, decline: () => decline(false), open: openWindow,
    offerNow(id) { const d = cd(); if (!d || sandbox()) return null; d.cur = null; d.offer = null; return offer(id); },
  };
  CC.ui.addManage({ id: 'challenges', name: 'Challenges', icon: '🎯', order: 35, open: openWindow });

  const defaults = () => ({ next: FIRST_DAY, offer: null, cur: null, won: 0, lost: 0, declined: 0, last: '' });
  CC.systems.push({
    name: 'challenges',
    init(p) { p.chal = defaults(); },
    load(p) {
      const fresh = !p.chal;
      const d = p.chal = Object.assign(defaults(), p.chal);
      if (fresh) d.next = Math.max(FIRST_DAY, num(p.day) + 2);          // older parks: first offer a couple of days after they come back
      if (d.cur && !TD[d.cur.id]) d.cur = null;
      if (d.offer && !TD[d.offer.id]) d.offer = null;
      if (d.offer && p.mode !== 'sandbox' && CC.alerts) CC.alerts.set('challenge', { text: `New challenge: ${d.offer.title}. Tap to see it.`, kind: 'info', open: openWindow });
    },
    hour() { try { hourly(); } catch (e) { console.error('[challenges.hour]', e); } },
  });
})();
