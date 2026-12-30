'use strict';
/* ============ Base services: systems, money, hub, news ============
   See docs/API.md for the full contract every module follows. */
(function () {
  const S = CC.state;

  /* ---------- systems: modules hook into the park lifecycle and game loop ----------
     CC.systems.push({ name, init(park), load(park), save(park), unload(), tick(sdt, hrs), frame(dt),
                       hour(h), day(d), enclosures() })   (all hooks optional) */
  CC.systems = [];
  CC.run = (hook, ...args) => {
    for (const s of CC.systems) if (s[hook]) {
      try { s[hook](...args); } catch (e) { console.error(`[${s.name}.${hook}]`, e); }
    }
  };

  /* ---------- money ---------- */
  const CATS = ['admissions', 'shops', 'rides', 'shows', 'donations', 'animals', 'construction', 'staff', 'research', 'expeditions', 'upkeep', 'loan', 'other'];
  const econ = CC.econ = {
    CATS,
    CAT_NAMES: { admissions: 'Admissions', shops: 'Shops and food', rides: 'Rides', shows: 'Shows', expeditions: 'Expeditions', donations: 'Donations', animals: 'Animals', construction: 'Construction', staff: 'Staff wages', research: 'Research', upkeep: 'Upkeep', loan: 'Loan', other: 'Other' },
    sandbox: () => !!S.park && S.park.mode === 'sandbox',
    money: () => S.park ? S.park.money : 0,
    /* Could the player afford this right now? */
    can(a) { return econ.sandbox() || a <= 0 || (S.park && S.park.money >= a); },
    /* Pay for something the player chose to buy. Shows "not enough money" and returns false if short. */
    spend(a, cat = 'other', silent = false) {
      if (!S.park) return false;
      if (!econ.can(a)) { if (!silent) { CC.ui.toast('Not enough money for that.', 'bad'); CC.sfx('error'); } return false; }
      econ.charge(a, cat); return true;
    },
    /* Bills that must be paid even if it means going negative (wages, upkeep, loan interest). */
    charge(a, cat = 'other') { if (!S.park || !a) return; if (!econ.sandbox()) S.park.money -= a; ledger(cat, -a); CC.ui.money(); },
    earn(a, cat = 'other') { if (!S.park || !a) return; if (!econ.sandbox()) S.park.money += a; ledger(cat, a); CC.ui.money(); },
  };
  function ledger(cat, a) {
    const e = S.park.econ; if (!e) return;
    e.today[cat] = (e.today[cat] || 0) + a;
  }
  CC.systems.push({
    name: 'econ',
    init(p) { p.econ = { today: {}, history: [], entryFee: 20, loan: 0 }; },
    load(p) { p.econ = Object.assign({ today: {}, history: [], entryFee: 20, loan: 0 }, p.econ); },
    day(d) {   // close yesterday's books
      const e = S.park.econ; e.history.push({ day: d - 1, ...e.today }); if (e.history.length > 56) e.history.shift(); e.today = {};
    },
  });

  /* ---------- research (park.js replaces this; everything is unlocked until then) ---------- */
  CC.research = { has: () => true };

  /* ---------- sound (audio.js replaces these; safe no-ops until then) ---------- */
  CC.sfx = (name, opts) => { if (CC.audio && CC.audio.sfx) CC.audio.sfx(name, opts); };

  /* ---------- Hearthside hookups (no-ops standalone; never for sandbox parks) ---------- */
  CC.hub = {
    feed(kind, text) {   // activity feed post, third person: "hatched their first T. rex!"
      if (!window.ONLINE || !S.park || S.park.mode === 'sandbox') return;
      ONLINE.event('feed', { kind, text });
    },
    scores(d) { if (window.ONLINE && S.park) ONLINE.event('scores', Object.assign({ park: S.park.name, mode: S.park.mode, hard: !!S.park.hard }, d)); },
  };

  /* ---------- alerts: lasting problems the player can tap to jump to ---------- */
  const alertMap = new Map();
  CC.alerts = {
    set(key, a) { const o = alertMap.get(key); if (o && o.text === a.text && o.kind === a.kind) { o.focus = a.focus; o.open = a.open; return; } alertMap.set(key, a); if (!o && a.kind === 'bad') CC.sfx('alarm'); CC.ui.alertsChanged(); },
    clear(key) { if (alertMap.delete(key)) CC.ui.alertsChanged(); },
    clearPrefix(p) { let n = 0; for (const k of [...alertMap.keys()]) if (k.startsWith(p)) { alertMap.delete(k); n++; } if (n) CC.ui.alertsChanged(); },
    list() { const rank = { bad: 0, warn: 1, info: 2 }; return [...alertMap.entries()].map(([key, a]) => Object.assign({ key }, a)).sort((x, y) => (rank[x.kind] || 0) - (rank[y.kind] || 0)); },
    go(a) { if (a.focus) CC.cam.set({ tx: a.focus.x, tz: a.focus.z, dist: Math.min(CC.cam.dist, 22) }); if (a.open) try { a.open(); } catch (e) { console.error(e); } },
  };

  /* ---------- undo: the last few build actions ---------- */
  const undoStack = [];
  CC.undo = {
    push(e) { if (!S.park) return; e.at = S.park.day * 24 + S.park.hour; undoStack.push(e); if (undoStack.length > 25) undoStack.shift(); CC.ui.undoChanged(); },
    pop() {
      const e = undoStack.pop(); CC.ui.undoChanged(); if (!e) return;
      try { e.undo(); CC.ui.toast('Undid: ' + e.label); CC.sfx('bulldoze'); CC.save.soon(); } catch (err) { console.error(err); }
    },
    top() { return undoStack[undoStack.length - 1] || null; },
    clear() { undoStack.length = 0; CC.ui.undoChanged(); },
  };

  /* ---------- zoo gates: guests only arrive while open ---------- */
  CC.gates = {
    isOpen: () => !!(S.park && S.park.open),
    set(v) { if (!S.park || S.park.open === !!v) return; S.park.open = !!v; CC.run('gates', !!v); CC.ui.gatesChanged(); CC.sfx(v ? 'fanfare' : 'click'); CC.save.soon(); },
  };
  CC.systems.push({
    name: 'services',
    init(p) { p.open = false; },
    load(p) { if (p.open === undefined) p.open = true; alertMap.clear(); undoStack.length = 0; CC.ui.alertsChanged(); CC.ui.undoChanged(); CC.ui.gatesChanged(); },
    unload() { alertMap.clear(); undoStack.length = 0; },
    hour() { if (!S.park) return; const now = S.park.day * 24 + S.park.hour; while (undoStack.length && now - undoStack[0].at > 3) undoStack.shift(); CC.ui.undoChanged(); },
  });

  /* ---------- v3: hardcore, attractions (rides, shows, viewing spots) ---------- */
  CC.hard = () => !!(S.park && S.park.hard);
  const attr = new Map();
  CC.attractions = {
    add(a) { a.busy = a.busy || 0; attr.set(a.id, a); return a; },
    remove(id) { attr.delete(id); },
    get: id => attr.get(id) || null,
    list: () => [...attr.values()],
  };
  CC.systems.push({ name: 'attractions', unload() { attr.clear(); } });

  /* ---------- news: toast + a log the player can read later ----------
     CC.news(text, kind, focus)  kind: 'good' | 'bad' | 'info';  focus: {x, z} to fly the camera there */
  CC.news = (text, kind = 'info', focus = null) => {
    const p = S.park; if (!p) return;
    p.news = p.news || []; p.news.unshift({ day: p.day, hour: Math.floor(p.hour), text, kind, focus });
    if (p.news.length > 40) p.news.length = 40;
    CC.ui.toast(text, kind === 'bad' ? 'bad' : kind === 'good' ? 'good' : '', focus);
  };
})();
