'use strict';
/* ============ Shows: the show arena ============
   A big building by a path. With a trainer on staff and a star species in the park, shows run at 11 am, 2 pm
   and 4 pm while the zoo is open. Around each show the arena's attraction is open (guests.js sends guests in),
   and a trainer and the star perform in the ring.

   Owns park.shows = { v: 1, first: bool, a: { [arena object uid]: { price, star (species id or null = best),
                       today, total, incToday, inc, shows } } }
   The arena object itself is saved by world.js (id show_arena). Upkeep is the object's `upkeep`, which world.js
   bills every morning through CC.econ.charge(x, 'upkeep'). */
(function () {
  const W = CC.world, S = CC.state;
  const SH = CC.shows = {};
  const TIMES = [11, 14, 16], LENGTH = 1.5, DOORS = .5, LAST_ENTRY = 1.2;   // game hours; seats are open from DOORS before to LAST_ENTRY after the start
  const ARENA = { id: 'show_arena', cost: 6000, upkeep: 150, price: 10, cap: 30, secs: .6 };
  const RING = { x: .6, z: .45, y: .27, r: .6 }, LAP = 3.9, JUMP = .9, SPIN = Math.PI * 2 / LAP;

  /* ---------- model ---------- */
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const geos = {};
  const geo = (key, build) => geos[key] || (geos[key] = CC.lowpoly.merge(build(CC.lowpoly.part)));
  function arenaParts(p) {
    const out = [p(B(3.9, .08, 2.9), '#c9a86a', 0, .04),
      p(new THREE.CylinderGeometry(.97, .97, .22, 12), '#d9822b', RING.x, .15, RING.z), p(new THREE.CylinderGeometry(.86, .86, .24, 12), '#e2cc8e', RING.x, .15, RING.z),
      p(B(3.8, 1.5, .12), '#f4c430', 0, .75, -1.42), p(B(3.8, .18, .14), '#e8481c', 0, 1.5, -1.42)];
    [['#3a78c9', -.7, .3], ['#e8481c', -1.0, .55], ['#3a78c9', -1.28, .8]].forEach(([c, z, h]) => out.push(p(B(3.6, h, .3), c, 0, h / 2, z)));
    // side stand, entrance arch (guests walk up to the tile in front of it) and flags
    out.push(p(B(.3, .3, 1.2), '#3a78c9', -1.5, .15, .1), p(B(.3, .55, 1.2), '#e8481c', -1.8, .275, .1));
    out.push(p(B(.12, 1.6, .12), '#7a4e28', -.95, .8, 1.4), p(B(.12, 1.6, .12), '#7a4e28', -.1, .8, 1.4), p(B(1.1, .3, .1), '#f4c430', -.52, 1.55, 1.4), p(B(.5, .1, .11), '#e8481c', -.52, 1.55, 1.4));
    for (const x of [-1.85, 1.85]) out.push(p(B(.06, 2.4, .06), '#7a4e28', x, 1.2, -1.42), p(B(.4, .22, .03), x < 0 ? '#5fb83a' : '#e8481c', x + .22 * (x < 0 ? 1 : -1), 2.25, -1.42));
    // the hoop the star jumps through
    const a = SPIN * JUMP / 2, hoop = new THREE.TorusGeometry(.45, .04, 5, 10); hoop.rotateY(-a);
    const hx = RING.x + Math.cos(a) * RING.r, hz = RING.z + Math.sin(a) * RING.r;
    out.push(p(hoop, '#e8481c', hx, RING.y + .75, hz), p(B(.06, .32, .06), '#7a4e28', hx, RING.y + .15, hz));
    return out;
  }
  function crowdParts(row) {
    const z = [-.7, -1.0, -1.28][row], y = [.3, .55, .8][row], cols = ['#e8481c', '#f4c430', '#5fb83a', '#3a78c9', '#d45ab0', '#fff3c4'];
    return p => { const out = []; for (let i = 0; i < 9; i++) { const x = -1.6 + i * .4 + (row % 2) * .12; out.push(p(B(.18, .24, .14), cols[(i + row * 2) % cols.length], x, y + .12, z), p(new THREE.IcosahedronGeometry(.09, 0), '#e8b890', x, y + .33, z)); } return out; };
  }

  /* ---------- state ---------- */
  let D = null;                          // park.shows while a park is open
  const rts = new Map();                 // arena uid → { o, ent, act, crowd, why }
  const rec = o => D.a[o.u] || (D.a[o.u] = { price: ARENA.price, star: null, today: 0, total: 0, incToday: 0, inc: 0, shows: 0 });
  const spName = id => (CC.SPECIES && CC.SPECIES[id] ? CC.SPECIES[id].name : id);
  const appeal = id => (CC.SPECIES && CC.SPECIES[id] && CC.SPECIES[id].appeal) || 6;
  const clock = h => ((h + 11) % 12 + 1) + (h < 12 ? ' am' : ' pm');

  /* Species in the park that can star in a show (cached for a second; guests ask often). */
  let starList = [], starAt = -1e9;
  function stars() {
    const now = performance.now(); if (now - starAt < 1000) return starList;
    const A = CC.animals; let ids = null;
    try { if (A && A.showStars) ids = A.showStars(); } catch (e) { ids = null; }
    if (!Array.isArray(ids)) {
      ids = [];
      try { const had = new Set(); for (const a of (A && A.list ? A.list() : [])) { if (!a || a.escaped || had.has(a.sp)) continue; had.add(a.sp); if (appeal(a.sp) >= 6 && CC.SPECIES[a.sp]) ids.push(a.sp); } } catch (e) {}
    }
    starList = ids.filter(id => CC.SPECIES && CC.SPECIES[id]).sort((a, b) => appeal(b) - appeal(a)); starAt = now;
    return starList;
  }
  const trainers = () => { try { return (CC.staff && CC.staff.stats && CC.staff.stats().byRole.trainer) || 0; } catch (e) { return 0; } };
  /* A well-paid, well-trained trainer puts on a better show (0.9 to 1.15). */
  const quality = () => { try { const v = CC.staff && CC.staff.roleSpeed ? +CC.staff.roleSpeed('trainer') : 1; return v > 0 ? CC.clamp(.75 + v * .25, .9, 1.15) : 1; } catch (e) { return 1; } };
  const starOf = o => { const c = stars(), r = rec(o); return c.includes(r.star) ? r.star : c[0] || null; };
  /* What is stopping the shows, if anything: { key, text, btn, fn } */
  function problem(o) {
    if (!trainers()) return { key: 'trainer', text: 'Hire a trainer to start shows.', btn: 'Hire a trainer', fn: () => CC.ui.openTray('staff') };
    if (!starOf(o)) return { key: 'star', text: 'Shows need a star. Adopt a clever or impressive animal first.', btn: 'See animals', fn: () => CC.ui.openTray('animals') };
    if (CC.gates && !CC.gates.isOpen()) return { key: 'closed', text: 'Open the zoo and the shows will start.' };
    return null;
  }
  /* Where we are in the day's programme. on = performance playing, doors = guests may still come in. */
  function phase() {
    const h = S.park ? S.park.hour : 0, out = { on: false, doors: false, next: -1 };
    for (const t of TIMES) {
      if (h >= t - DOORS && h < t + LENGTH) { out.on = true; out.doors = h < t + LAST_ENTRY; }
      if (out.next < 0 && h < t - DOORS) out.next = t;
    }
    return out;
  }
  const funOf = o => CC.clamp((.3 + appeal(starOf(o)) * .02) * quality(), .25, .55);
  const ownFair = o => Math.round(6 + appeal(starOf(o)) * .6);
  /* guests.js decides what guests will really pay; ask it when it can tell us, so the panel matches how guests act. */
  function fairPrice(o) {
    try { const r = rts.get(o.u); if (r && r.ent && CC.guests && CC.guests.attractionFair) { const f = +CC.guests.attractionFair(r.ent); if (f > 0) return f; } } catch (e) {}
    return ownFair(o);
  }
  const feel = ratio => ratio <= .8 ? 'a bargain' : ratio <= 1.2 ? 'fair' : ratio <= 1.6 ? 'too high' : 'way too high';
  function priceFeel(o) {
    const price = rec(o).price || 0;
    try { const r = rts.get(o.u); if (r && r.ent && CC.guests && CC.guests.attractionFeel) { const f = CC.guests.attractionFeel(r.ent, price); if (f) return f; } } catch (e) {}
    return feel(price / Math.max(.5, fairPrice(o)));
  }

  /* ---------- the performance ---------- */
  function start(r) {
    const o = r.o, sp = starOf(o), host = o.mesh && o.mesh.children[0]; if (!host || !sp || !CC.models) return;
    const act = { sp, t: 0, cre: null, tr: null, lap: -1 };
    try {
      act.cre = CC.models.creature(sp, { seed: o.u });
      act.cre.root.scale.multiplyScalar(Math.min(1, .9 / Math.max(.3, CC.SPECIES[sp].size || 1)));
      host.add(act.cre.root);
    } catch (e) { act.cre = null; }
    try { act.tr = CC.models.human({ role: 'trainer', seed: o.u }); } catch (e) { try { act.tr = CC.models.human({ role: 'keeper', seed: o.u }); } catch (e2) { act.tr = null; } }
    if (act.tr) { act.tr.root.position.set(RING.x, RING.y, RING.z); host.add(act.tr.root); }
    r.act = act; perform(r, 0);
    const d = rec(o); d.shows = (d.shows || 0) + 1;
    CC.sfx('fanfare', { x: o.x, z: o.z });
    if (CC.fx) CC.fx.float('Showtime!', o.x + .5, o.z + .5, 'good');
    if (!D.first) { D.first = true; CC.news(`The first show is on at the arena, starring your ${spName(sp).toLowerCase()}!`, 'good', { x: o.x, z: o.z }); }
  }
  function stop(r) {
    const a = r.act; if (!a) return; r.act = null;
    if (a.cre) a.cre.dispose();
    if (a.tr) a.tr.dispose();
  }
  /* The star runs laps around the trainer and jumps through the hoop once a lap. */
  function perform(r, sdt) {
    const a = r.act; a.t += sdt;
    const ang = a.t * SPIN, inLap = a.t % LAP, jumping = inLap < JUMP;
    const px = RING.x + Math.cos(ang) * RING.r, pz = RING.z + Math.sin(ang) * RING.r;
    if (a.cre) {
      const c = a.cre.root; c.position.set(px, RING.y + (jumping ? Math.sin(inLap / JUMP * Math.PI) * .7 : 0), pz); c.rotation.y = -ang;
      a.cre.anim(jumping ? 'happy' : 'run', a.t, 1.2);
    }
    if (a.tr) { a.tr.root.rotation.y = Math.atan2(px - RING.x, pz - RING.z); a.tr.anim(jumping ? 'cheer' : 'idle', a.t, 1); }
    const lap = Math.floor(a.t / LAP);
    if (lap !== a.lap) { a.lap = lap; if (lap % 2 === 1 && r.ent && r.ent.busy > 0) CC.sfx('cheer', { x: r.o.x, z: r.o.z }); }
  }
  const ROW_AT = [0, 8, 18];
  function crowd(r, sdt) {
    const b = r.ent ? r.ent.busy || 0 : 0, host = r.o.mesh && r.o.mesh.children[0];
    if (!b && !r.crowd) return;
    if (!r.crowd) {
      if (!host) return;
      r.crowd = [0, 1, 2].map(i => { const m = new THREE.Mesh(geo('crowd' + i, crowdParts(i)), CC.lowpoly.mat); m.visible = false; host.add(m); return m; });
      r.ct = 0;
    }
    r.ct += sdt;
    for (let i = 0; i < 3; i++) { const m = r.crowd[i]; m.visible = b > ROW_AT[i]; if (m.visible) m.position.y = r.act ? Math.abs(Math.sin(r.ct * 6 + i * 1.3)) * .05 : 0; }
  }

  /* ---------- attraction (guests.js sends guests) ---------- */
  function setup(o) {
    if (!D || rts.has(o.u)) return;
    const d = rec(o), r = { o, ent: null, act: null, crowd: null, ct: 0, why: null };
    rts.set(o.u, r);
    if (CC.attractions) {
      const f = W.frontTile(o);
      const a = r.ent = { id: 'show:' + o.u, kind: 'show', cat: 'shows', name: 'Show arena', x: f[0], z: f[1], busy: 0, obj: o.u,
        fee: d.price, fair: ownFair(o), fun: funOf(o), secs: ARENA.secs, cap: ARENA.cap, onLeave: null };
      a.open = () => !!D && !problem(o) && phase().doors;
      a.sees = () => { const s = D ? starOf(o) : null; return s ? [s] : []; };
      a.onBoard = () => { if (!D) return; const q = rec(o); q.today++; q.total++; q.incToday += a.fee || 0; q.inc += a.fee || 0; };
      CC.attractions.add(a);
    }
    check(r);
  }
  function teardown(u) {
    const r = rts.get(u); if (!r) return;
    stop(r); rts.delete(u);
    if (CC.attractions) CC.attractions.remove('show:' + u);
    if (CC.alerts) CC.alerts.clear('show:' + u);
  }
  /* Twice a second: start or end the performance, keep the attraction's numbers and the alert current. */
  function check(r) {
    const o = r.o, pb = problem(o), ph = phase(), want = !pb && ph.on;
    if (r.act && (!want || r.act.sp !== starOf(o))) stop(r);
    if (want && !r.act) start(r);
    if (r.ent) { r.ent.fee = rec(o).price; r.ent.fair = ownFair(o); r.ent.fun = funOf(o); }
    const key = pb ? pb.key : '';
    if (key !== r.why) {
      const first = r.why === null; r.why = key;
      if (CC.alerts) {
        // staff.js raises its own "no trainer" alert, so this one only covers the missing star
        if (key === 'star') CC.alerts.set('show:' + o.u, { text: 'The show arena needs a star animal.', kind: 'info', focus: { x: o.x, z: o.z }, open: () => CC.ui.inspect('object', o) });
        else CC.alerts.clear('show:' + o.u);
      }
      if (!first && CC.ui.panelOpen && CC.ui.panelOpen()) CC.ui.refreshPanel();
    }
  }

  /* ---------- arena panel ---------- */
  function stats(o) {
    const d = rec(o), r = rts.get(o.u), out = { today: d.today || 0, total: d.total || 0, income: d.incToday || 0, busy: r && r.ent ? r.ent.busy || 0 : 0 };
    try { const s = CC.guests && CC.guests.attractionStats && CC.guests.attractionStats('show:' + o.u); if (s) { out.today = Math.max(out.today, s.today || 0); out.total = Math.max(out.total, s.total || 0); out.income = Math.max(out.income, s.income || 0); } } catch (e) {}
    return out;
  }
  function statusText(o) {
    const pb = problem(o); if (pb) return pb.text;
    const ph = phase(), r = rts.get(o.u);
    if (ph.on) return r && r.ent && r.ent.busy ? `Show on now! ${r.ent.busy} watching.` : 'Show on now!';
    return ph.next >= 0 ? `Next show at ${clock(ph.next)}.` : `Next show tomorrow at ${clock(TIMES[0])}.`;
  }
  function setPrice(o, d) { const q = rec(o); q.price = CC.clamp((q.price || 0) + d, 0, 60); const r = rts.get(o.u); if (r && r.ent) r.ent.fee = q.price; CC.ui.refreshPanel(); CC.save.soon(); }
  function inspect(o) {
    if (!D) return {};
    const U = CC.ui, d = rec(o), pb = problem(o), cands = stars(), star = starOf(o);
    const priceText = () => d.price ? CC.fmtMoney(d.price) : 'Free';
    const feelText = () => { const f = priceFeel(o); return `<span class="${f === 'a bargain' || f === 'fair' ? 'pos' : 'negv'}">${f}</span>`; };
    const html =
      `<p><b data-live="hs">${U.esc(statusText(o))}</b></p>` +
      (pb && pb.btn ? `<div class="row" style="margin:6px 0"><button class="btn sm primary" data-show="fix">${U.esc(pb.btn)}</button></div>` : '') +
      U.stat('Ticket', priceText(), 'hp') +
      U.stat('Guests think this price is', feelText(), 'hf') +
      `<p class="dim small">About ${CC.fmtMoney(fairPrice(o))} is fair. A more exciting star is worth a higher price.</p>` +
      U.stat('Star of the show', star ? U.esc(spName(star)) : 'Nobody yet') +
      (cands.length > 1 ? `<div class="row" style="margin:6px 0;justify-content:flex-start">${cands.slice(0, 12).map(id => `<button class="btn sm${id === star ? ' primary' : ''}" data-star="${U.esc(id)}">${U.esc(spName(id))}</button>`).join('')}</div>` : '') +
      U.stat('Show times', TIMES.map(clock).join(', ')) +
      U.stat('Watched today', String(stats(o).today), 'ht') +
      U.stat('Income today', CC.fmtMoney(stats(o).income), 'hi') +
      U.stat('Shows so far', String(d.shows || 0), 'hn') +
      U.stat('Upkeep', CC.fmtMoney(ARENA.upkeep) + ' a day') +
      `<p class="dim small">Up to ${ARENA.cap} guests can watch at once. Seats open half an hour before each show. Shows need a trainer on staff and the zoo to be open.</p>`;
    return {
      html,
      actions: [{ label: 'Ticket − $1', fn: () => setPrice(o, -1) }, { label: 'Ticket + $1', fn: () => setPrice(o, 1) }],
      wire(root) {
        root.onclick = e => {
          const t = e.target.closest && e.target.closest('[data-show],[data-star]'); if (!t || !D) return;
          CC.sfx('click');
          if (t.dataset.show === 'fix') { const now = problem(o); if (now && now.fn) now.fn(); return; }
          if (t.dataset.star) { rec(o).star = t.dataset.star; const r = rts.get(o.u); if (r) check(r); CC.ui.refreshPanel(); CC.save.soon(); }
        };
      },
      update(root) {
        const s = stats(o);
        U.live(root, 'hs', U.esc(statusText(o))); U.live(root, 'hp', priceText()); U.live(root, 'hf', feelText());
        U.live(root, 'ht', String(s.today)); U.live(root, 'hi', CC.fmtMoney(s.income)); U.live(root, 'hn', String(d.shows || 0));
      },
    };
  }

  /* ---------- object ---------- */
  W.defineObject({
    id: ARENA.id, name: 'Show arena', desc: 'A trainer and one of your star animals put on a show three times a day. Guests buy tickets to watch.',
    cat: 'building', tab: 'attractions', cost: ARENA.cost, upkeep: ARENA.upkeep, size: [4, 3], tags: ['arena', 'show'], needsPath: true, rotatable: true, research: 'shows',
    model: () => { const g = new THREE.Group(); g.add(new THREE.Mesh(geo('arena', arenaParts), CC.lowpoly.mat)); return g; },
    inspect,
    onPlace(o) { if (!D) return; setup(o); const pb = problem(o), bad = pb && pb.key !== 'closed'; CC.ui.toast(bad ? pb.text : `Show arena built. Shows are at ${TIMES.map(clock).join(', ')}.`, bad ? '' : 'good'); },
    onRemove(o) { teardown(o.u); if (D) delete D.a[o.u]; },
  });

  /* ---------- lifecycle ---------- */
  let slow = 0;
  CC.systems.push({
    name: 'shows',
    init(p) { p.shows = { v: 1, first: false, a: {} }; },
    load(p) {
      for (const u of [...rts.keys()]) teardown(u);
      const d = p.shows = Object.assign({ v: 1, first: false, a: {} }, p.shows);
      if (!d.a || typeof d.a !== 'object') d.a = {};
      D = d; starAt = -1e9;
      const live = new Set();
      for (const o of W.objectsOfType(ARENA.id)) {
        live.add(String(o.u)); const q = rec(o);
        if (typeof q.price !== 'number') q.price = ARENA.price;
        q.today = q.today || 0; q.total = q.total || 0; q.incToday = q.incToday || 0; q.inc = q.inc || 0;
        setup(o);
      }
      for (const k of Object.keys(d.a)) if (!live.has(k)) delete d.a[k];
    },
    save(p) { if (D) p.shows = D; },
    unload() { for (const r of rts.values()) stop(r); rts.clear(); D = null; starAt = -1e9; },
    day() { if (D) for (const k in D.a) { D.a[k].today = 0; D.a[k].incToday = 0; } },
    frame(dt) {
      if (!D || !rts.size || (slow -= dt) > 0) return; slow = .5;
      for (const r of rts.values()) check(r);
    },
    tick(sdt) {
      if (!D) return;
      for (const r of rts.values()) { if (r.act) perform(r, sdt); crowd(r, sdt); }
    },
  });

  /* ---------- for other modules ---------- */
  SH.TIMES = TIMES; SH.LENGTH = LENGTH;
  SH.arenas = () => [...rts.values()].map(r => r.o);
  SH.stars = () => stars().slice();                    // species that can star right now
  SH.starOf = o => D ? starOf(o) : null;
  SH.problem = o => { if (!D) return null; const pb = problem(o); return pb ? pb.text : null; };   // a sentence, or null when shows can run
  SH.running = () => { for (const r of rts.values()) if (r.act) return true; return false; };
  SH.status = o => D ? statusText(o) : '';
  SH.arenaStats = o => D ? stats(o) : null;            // { today, total, income, busy }
  SH.stats = () => {                                   // whole park: { arenas, running, today, total, income }
    const out = { arenas: 0, running: 0, today: 0, total: 0, income: 0 };
    if (D) for (const r of rts.values()) { const s = stats(r.o); out.arenas++; if (r.act) out.running++; out.today += s.today; out.total += s.total; out.income += s.income; }
    return out;
  };
})();
