/* ============ Staff: keepers, maintenance workers, vets, trainers, explorers ============
   Owns park.staff = { v: 2, next, tip, list: [{ i, r, n, w, zn, x, z, u, aw? }] }
     i id, r role, n name, w wage per day, zn zone (null | enclosure id | [x0,z0,x1,z1]), x/z position, u days underpaid,
     aw (only while away on an expedition) the park day they come back.
   v3: trainers (research "shows"; needed for shows, wait by the show arena) and explorers (research "expeditions";
   lead expeditions, see expeditions.js). An explorer who is away has no figure in the park, takes no jobs, is still
   paid, and cannot be fired or quit until they are back. Staff bring themselves back on the morning of day `aw`.
   Staff pick jobs from CC.world / CC.animals / CC.guests (see docs/API.md "Jobs"), claim them so two workers
   never take the same one, walk there, work for job.time game hours, then call provider.doJob(job, worker).

   Balance (v2): standard pay per day is keeper $160, maintenance $110, vet $220 (hiring costs one day's pay, and
   wages are charged every midnight, open or closed). Work speed = pay factor × 1.25 with Staff training
   (× 1.4 more for vets with Better medicine). Pay factor: 0.5–1 below standard pay, up to 1.3 above it.
   Saves from v1 (keeper $45, maintenance $35, vet $70) have their wages scaled up once on load.
   Alerts: "nokeeper" when animals have nobody, "understaffed:<role>" when a role has had more than 3 open jobs
   per worker for over 4 game hours.
   v4: paleontologists (research "paleo"; wait at the fossil lab, animals.js reads count('paleo') and roleSpeed('paleo')),
   security guards (patrol the paths, zone = a small area like maintenance; also take any job flagged guardOk, such as
   bringing an escaped animal home; guests.js reads guardNear) and tour guides (stand on a path beside an enclosure
   with animals for a few game hours, then move on; zone = one enclosure like keepers; guests.js reads guides()).
   Nothing new is saved: a guide's zone is an enclosure id and a guard's zone is a box, both in the old `zn` field.
   Late opening (CC.guests.late()) adds 20% to the wages charged at midnight.
   Alerts added: "nolab" (a paleontologist with no fossil lab) and "noguidespot" (a guide with nowhere to stand). */
(function () {
  'use strict';
  const S = CC.state, W = CC.world, N = CC.N;

  const ROLES = {
    keeper:      { id: 'keeper',      name: 'Keeper',             wage: 160, glyph: '🧺', desc: 'Feeds animals, cleans enclosures and catches escapees.' },
    maintenance: { id: 'maintenance', name: 'Maintenance worker', wage: 110, glyph: '🧹', desc: 'Sweeps litter, empties bins, fixes things and repairs fences.' },
    vet:         { id: 'vet',         name: 'Vet',                wage: 220, glyph: '✚', desc: 'Treats sick and hurt animals.' },
    trainer:     { id: 'trainer',     name: 'Trainer',            wage: 190, glyph: '🎪', desc: 'Runs the animal shows. A show arena needs one.', research: 'shows' },
    explorer:    { id: 'explorer',    name: 'Explorer',           wage: 180, glyph: '🧭', desc: 'Leads expeditions to find new animals, creatures and fossils.', research: 'expeditions' },
    paleo:       { id: 'paleo',       name: 'Paleontologist',     wage: 210, glyph: '🦴', desc: 'Works at the fossil lab. Fossil work and hatching go faster.', research: 'paleo' },
    guard:       { id: 'guard',       name: 'Security guard',     wage: 150, glyph: '🛡', tile: 'Guard', desc: 'Patrols the paths. Stops vandals and litterbugs, and helps catch escaped animals.' },
    guide:       { id: 'guide',       name: 'Tour guide',         wage: 140, glyph: '📣', desc: 'Gives talks beside an enclosure. Guests there are happier and donate more.' },
  };
  const ROLE_IDS = ['keeper', 'maintenance', 'vet', 'trainer', 'explorer', 'paleo', 'guard', 'guide'];
  const ENC_ZONE = { keeper: 1, guide: 1 }, AREA_ZONE = { maintenance: 1, guard: 1 };   // who can be told to stay with one enclosure / one small area
  const LATE_PAY = 1.2;                // wages cost 20% more while the zoo stays open late
  const JOB_ROLES = ['keeper', 'maintenance', 'vet'];   // roles whose work comes as jobs (used for the "can't keep up" alerts)
  const OLD_WAGE = { keeper: 45, maintenance: 35, vet: 70 };   // v1 standard pay, for upgrading old saves
  const MAX_STAFF = 30, WALK = 1.8, UNREACH_SECS = 20;
  const NAMES = ['Rosa', 'Milo', 'Juniper', 'Otis', 'Hazel', 'Gus', 'Mabel', 'Felix', 'Ivy', 'Rufus', 'Nell', 'Arlo', 'Pearl', 'Teddy', 'Wren', 'Bo', 'Dot', 'Ezra', 'Fern', 'Hank',
    'Lulu', 'Moe', 'Nina', 'Ozzie', 'Pip', 'Quinn', 'Rita', 'Sid', 'Tess', 'Vera', 'Walt', 'Yara', 'Zeke', 'Cleo', 'Dale', 'Etta', 'Lou', 'Marge', 'Ned', 'Opal'];
  const INITIALS = 'ABCDEFGHJKLMNPRSTVW';

  /* ---------- runtime state ---------- */
  let list = [];                       // staff members (runtime objects)
  const claims = new Map();            // claim key → worker
  const cache = {}; for (const r of ROLE_IDS) cache[r] = [];   // [{ job, prov, ck, score }]
  const byCk = new Map();              // claim key → cache entry
  const cand = [];                     // scratch list for picking jobs
  let refreshT = 0, simT = 0, fireArm = null, alertT = 0, floatT = -9;
  const over = { keeper: 0, maintenance: 0, vet: 0 };   // game hours each role has been swamped
  let guards = [];                     // guards on duty (for guardNear, which guests.js calls a lot)
  let guideList = [];                  // guides on duty
  const guidesOut = [];                // what guides() hands out: one reused array of reused objects
  function reindex() {
    guards = list.filter(s => s.role === 'guard' && !s.away);
    guideList = list.filter(s => s.role === 'guide' && !s.away);
    guidesOut.length = 0;
    for (const s of guideList) { if (!s.pub) s.pub = { x: s.x, z: s.z, encId: null, wx: s.px, wz: s.pz, id: s.id }; guidesOut.push(s.pub); }
    for (const s of guideList) pubGuide(s);
  }
  function pubGuide(s) {
    const g = s.pub; if (!g) return;
    g.x = s.x; g.z = s.z; g.wx = s.px; g.wz = s.pz;
    g.encId = s.tour && s.tour.on && s.state === 'idle' ? s.tour.enc : null;
  }

  /* ---------- job providers ---------- */
  const PROVIDERS = [['animals', () => CC.animals], ['guests', () => CC.guests], ['world', () => CC.world], ['shows', () => CC.shows]];
  function refreshJobs() {
    for (const r of ROLE_IDS) cache[r].length = 0;
    byCk.clear();
    for (const [name, get] of PROVIDERS) {
      const prov = get(); if (!prov || typeof prov.jobs !== 'function') continue;
      let jobs; try { jobs = prov.jobs() || []; } catch (e) { console.error('[staff] jobs from ' + name, e); continue; }
      for (const job of jobs) {
        if (!job || !cache[job.role] || job.x == null || job.z == null) continue;
        const ck = name + '|' + (job.key != null ? job.key : job.type + ':' + job.x + ',' + job.z);
        if (byCk.has(ck)) continue;
        const e = { job, prov, ck, score: 0 };
        cache[job.role].push(e); byCk.set(ck, e);
        if (job.guardOk && job.role !== 'guard') cache.guard.push(e);   // guards may take it too (the claim keeps it to one worker)
      }
    }
  }

  /* ---------- helpers ---------- */
  const has = id => !!(CC.research && CC.research.has(id));
  const encName = id => { const e = id != null && W.encById.get(id); return e ? e.name : ''; };
  const jobPlace = job => job.enc != null ? encName(job.enc) : (W.enclosureAt(job.x, job.z) || {}).name || '';
  /* Pay factor: underpaid staff work slower, well-paid staff a bit faster. */
  function payFactor(s) {
    const r = s.wage / ROLES[s.role].wage;
    return r < 1 ? CC.clamp(.5 + .5 * r, .5, 1) : Math.min(1.3, 1 + .4 * (r - 1));
  }
  const speedOf = s => payFactor(s) * (has('staff_training') ? 1.25 : 1);
  /* '' when the role can be hired, or the reason it can't yet. */
  const lockOf = role => { const R = ROLES[role]; return R && R.research && !has(R.research) ? 'Needs research' : ''; };
  const lockToast = role => { CC.ui.toast(`${ROLES[role].name}s need research first. See Manage → Research.`, 'bad'); CC.sfx('error'); };
  const isAway = s => !!(s && s.away);
  function awayText(s) {
    const d = s.away - ((S.park && S.park.day) || 0);
    return 'Away on an expedition, back ' + (d <= 0 ? 'any moment now' : d === 1 ? 'tomorrow' : `in ${d} days`);
  }
  function arenas() {
    try { return (W.objectsWithTag && W.objectsWithTag('arena')) || []; } catch (e) { return []; }
  }
  function labs() {
    try { return (W.objectsWithTag && W.objectsWithTag('lab')) || []; } catch (e) { return []; }
  }
  const isLate = () => { try { return !!(CC.guests && CC.guests.late && CC.guests.late()); } catch (e) { return false; } };
  const lateNote = () => (isLate() ? ' (20% extra for opening late)' : '');
  const workSpeed = s => speedOf(s) * (s.role === 'vet' && has('vet_med') ? 1.4 : 1);
  function inZone(s, job) {
    const z = s.zone; if (z == null) return true;
    if (typeof z !== 'object') {
      if (s.role !== 'keeper') return true;
      if (job.enc != null) return job.enc === z;
      const e = W.enclosureAt(job.x, job.z); return !!e && e.id === z;
    }
    if (typeof z === 'object') return job.x >= z.x0 && job.x < z.x1 && job.z >= z.z0 && job.z < z.z1;
    return true;
  }
  function randomName() {
    for (let k = 0; k < 20; k++) {
      const n = NAMES[Math.random() * NAMES.length | 0] + ' ' + INITIALS[Math.random() * INITIALS.length | 0] + '.';
      if (!list.some(s => s.name === n)) return n;
    }
    return NAMES[Math.random() * NAMES.length | 0];
  }
  const TASKS = {
    feed: 'Feeding the animals', clean: 'Cleaning up', heal: 'Treating a sick animal', recapture: 'Catching an escaped animal',
    litter: 'Sweeping litter', bin: 'Emptying a bin', fix: 'Fixing something broken', repair: 'Repairing a fence',
  };
  function jobText(job) {
    if (job.label) return job.label;
    const base = TASKS[job.type] || 'Working', where = jobPlace(job);
    return where && (job.type === 'feed' || job.type === 'clean') ? `${base} in ${where}` : base;
  }
  function taskText(s) {
    if (s.away) return awayText(s);
    if (s.state === 'work' && s.job) return jobText(s.job);
    if (s.state === 'walk' && s.job) { if (s.job.type === 'recapture' && !s.job.label) return 'Chasing an escaped animal'; const w = jobPlace(s.job); return w ? `Walking to ${w}` : 'On the way: ' + jobText(s.job).toLowerCase(); }
    if (s.role === 'keeper') return s.zone != null ? `All done in ${encName(s.zone) || 'their area'}. Keeping watch` : 'All caught up. Checking on the animals';
    if (s.role === 'trainer') return arenas().length ? 'Getting ready for the next show' : 'Waiting for a show arena to be built';
    if (s.role === 'explorer') return 'Ready to lead an expedition';
    if (s.role === 'paleo') return labs().length ? 'Working at the fossil lab' : 'Waiting for a fossil lab to be built';
    if (s.role === 'guard') return 'On patrol. Keeping an eye on things';
    if (s.role === 'guide') {
      const t = s.tour, nm = t ? encName(t.enc) : '';
      if (t && nm) return t.on && s.state === 'idle' ? `Giving a tour at ${nm}` : `Walking to ${nm} to give a tour`;
      if (s.zone != null && encName(s.zone)) return `Waiting for a spot on a path beside ${encName(s.zone)}`;
      return animalCount() ? 'Looking for a path beside an enclosure with animals' : 'Waiting for animals to show to guests';
    }
    return s.role === 'vet' ? 'No patients. On call' : 'All tidy. Walking the paths';
  }
  function zoneText(s) {
    if (s.zone == null) return 'Everywhere';
    if (ENC_ZONE[s.role]) { const e = W.encById.get(s.zone); return e ? 'Only ' + e.name + (e.gates || s.role !== 'keeper' ? '' : ' (it has no gate!)') : 'Everywhere'; }
    return 'Only a small area (where you set it)';
  }

  /* ---------- models ---------- */
  const fallbackGeo = {};
  const ROLE_COLOR = { keeper: '#4f8a3a', maintenance: '#e08a2a', vet: '#e8eef2', trainer: '#c8324a', explorer: '#b89a5a', paleo: '#8a6a42', guard: '#2f4a7a', guide: '#2aa39a' };
  function fallbackModel(role) {
    if (!fallbackGeo[role]) {
      const P = CC.lowpoly.part;
      fallbackGeo[role] = CC.lowpoly.merge([
        P(new THREE.BoxGeometry(.24, .34, .16), '#4a3a2a', 0, .17),
        P(new THREE.BoxGeometry(.32, .36, .2), ROLE_COLOR[role] || '#888888', 0, .52),
        P(new THREE.IcosahedronGeometry(.15, 0), '#e8b890', 0, .84),
        P(new THREE.CylinderGeometry(.17, .17, .05, 7), ROLE_COLOR[role] || '#888888', 0, .95),
      ]);
    }
    const root = new THREE.Group(), body = new THREE.Mesh(fallbackGeo[role], CC.lowpoly.mat); root.add(body);
    return {
      root,
      anim(state, t, speed) { body.position.y = state === 'walk' ? Math.abs(Math.sin(t * 9 * (speed || 1))) * .05 : state === 'work' ? Math.abs(Math.sin(t * 5)) * .03 : 0; body.rotation.x = state === 'work' ? .25 : 0; },
      dispose() {},
    };
  }
  function makeModel(s) {
    let m = null;
    if (CC.models && CC.models.human) try { m = CC.models.human({ role: s.role, seed: s.seed }); } catch (e) { console.error('[staff] model', e); }
    if (!m || !m.root) m = fallbackModel(s.role);
    s.model = m;
    m.root.position.set(s.px, CC.terrain.heightAt(s.px, s.pz), s.pz); m.root.rotation.y = s.ry;
    if (CC.scene) CC.scene.add(m.root);
    W.addSelectable(m.root, 'staff', s);
  }
  function dropModel(s) {
    if (!s.model) return;
    W.removeSelectable(s.model.root);
    if (CC.scene) CC.scene.remove(s.model.root);
    try { s.model.dispose && s.model.dispose(); } catch (e) {}
    s.model = null;
  }

  /* ---------- members ---------- */
  function member(d) {
    const role = ROLES[d.r] ? d.r : 'keeper';
    let zone = d.zn == null ? null : d.zn;
    if (Array.isArray(zone)) zone = { x0: zone[0], z0: zone[1], x1: zone[2], z1: zone[3] };
    const x = CC.clamp(+d.x || W.ENTRANCE.x + .5, .5, N - .5), z = CC.clamp(+d.z || W.ENTRANCE.z + .5, .5, N - .5);
    return {
      id: d.i, role, name: d.n || randomName(), wage: d.w || ROLES[role].wage, zone, under: d.u || 0, away: +d.aw || 0, seed: d.i * 7919,
      px: x, pz: z, x: Math.floor(x), z: Math.floor(z), ry: Math.PI, state: 'idle', job: null, ck: null,
      fpos: { x, z }, path: null, pi: 0, gx: 0, gz: 0, left: 0, think: Math.random(), retarget: 0, animT: Math.random() * 10, unreach: new Map(), model: null, tour: null, lastEnc: null, pub: null,
    };
  }
  function hire(role, x, z, pay = true) {
    const p = S.park; if (!p || !ROLES[role]) return null;
    if (pay && lockOf(role)) { lockToast(role); return null; }
    if (list.length >= MAX_STAFF) { CC.ui.toast(`Your park can manage up to ${MAX_STAFF} staff.`, 'bad'); CC.sfx('error'); return null; }
    if (pay && !CC.econ.spend(ROLES[role].wage, 'staff')) return null;
    const st = p.staff, s = member({ i: st.next++, r: role, x: x + .5, z: z + .5 });
    list.push(s); makeModel(s); reindex();
    CC.sfx('build', { x: s.px, z: s.pz });
    CC.ui.toast(`${s.name} joined as a ${ROLES[role].name.toLowerCase()}.`, 'good');
    if (pay && CC.undo) {
      const cost = ROLES[role].wage;
      CC.undo.push({ label: 'Hire ' + ROLES[role].name.toLowerCase(), undo() { if (list.includes(s)) { fire(s); CC.econ.earn(cost, 'staff'); } } });
    }
    checkAlerts();
    CC.save.soon();
    return s;
  }
  function release(s) {
    if (s.ck && claims.get(s.ck) === s) claims.delete(s.ck);
    s.ck = null; s.job = null;
  }
  function idle(s, rest) { release(s); s.state = 'idle'; s.path = null; if (s.tour && !s.tour.on) s.tour = null; s.think = rest == null ? .3 + Math.random() * .5 : rest; }
  function fire(s) {
    const i = list.indexOf(s); if (i < 0) return;
    release(s); dropModel(s); list.splice(i, 1); s.tour = null; reindex();
    CC.ui.inspectClosed('staff', s);
    CC.save.soon();
  }
  /* Send a member away until the morning of park day `untilDay` (their figure leaves the park), or bring them back
     early with 0. Takes an id or the member itself. Returns false if there is no such member. */
  function setAway(who, untilDay) {
    const s = who && typeof who === 'object' ? who : list.find(q => q.id === who);
    if (!s || !list.includes(s)) return false;
    const until = Math.max(0, Math.floor(+untilDay || 0));
    if (until > 0) {
      if (!s.away) { idle(s); s.tour = null; dropModel(s); }
      s.away = until;
    } else if (s.away) {
      s.away = 0;
      const E = W.ENTRANCE || { x: N / 2, z: N - 1 };
      s.px = E.x + .5; s.pz = E.z + .5; s.x = E.x; s.z = E.z; s.fpos.x = s.px; s.fpos.z = s.pz; s.ry = Math.PI;
      idle(s, 1);
      if (!s.model) try { makeModel(s); } catch (e) { console.error('[staff] back', e); }
    }
    reindex();
    if (CC.ui.panelOpen && CC.ui.panelOpen()) CC.ui.refreshPanel();
    CC.save.soon();
    return true;
  }

  /* ---------- alerts ---------- */
  function animalCount() {
    const A = CC.animals; if (!A) return 0;
    try { if (A.stats) return +(A.stats() || {}).count || 0; if (typeof A.list === 'function') return A.list().length; } catch (e) {}
    return 0;
  }
  const openStaffTab = () => CC.ui.openTray('staff');
  const SWAMPED = {
    keeper: ['Your keepers can\'t keep up. Hire another keeper.', 'Animals are waiting for a keeper. Hire one.'],
    maintenance: ['Your maintenance workers can\'t keep up. Hire another.', 'There\'s sweeping and fixing to do. Hire a maintenance worker.'],
    vet: ['Your vets can\'t keep up. Hire another vet.', 'A sick animal needs a vet. Hire one.'],
  };
  /* hrs = game hours since the last check (0 when called just to refresh after hiring or firing). */
  function checkAlerts(hrs) {
    const AL = CC.alerts; if (!AL || !S.park) return;
    const st = stats();
    const E = W.ENTRANCE || { x: N / 2, z: N - 1 };
    if (!st.byRole.keeper && animalCount() > 0) AL.set('nokeeper', { text: 'Your animals have no keeper. Hire one to feed them and clean up.', kind: 'bad', focus: { x: E.x + .5, z: E.z + .5 }, open: openStaffTab });
    else AL.clear('nokeeper');
    if (!st.byRole.trainer && arenas().length) {
      const a = arenas()[0];
      AL.set('notrainer', lockOf('trainer')
        ? { text: 'Your show arena needs a trainer. Research "Show arena and trainers" first.', kind: 'warn', focus: { x: a.x + .5, z: a.z + .5 }, open: () => { if (CC.park && CC.park.openResearch) CC.park.openResearch(); } }
        : { text: 'Your show arena needs a trainer. Hire one to start the shows.', kind: 'warn', focus: { x: a.x + .5, z: a.z + .5 }, open: openStaffTab });
    } else AL.clear('notrainer');
    const openBuildings = () => { CC.ui.openTray('buildings'); };
    if (st.byRole.paleo && !labs().length) AL.set('nolab', { text: 'Your paleontologist has no fossil lab to work in. Build one (Build → Guests → Buildings).', kind: 'warn', focus: { x: E.x + .5, z: E.z + .5 }, open: openBuildings });
    else AL.clear('nolab');
    if (guideList.length && animalCount() > 0 && !anyTourSpot()) {
      noSpot += hrs || 0;
      if (noSpot > 2) AL.set('noguidespot', { text: 'Your tour guide has nowhere to give a tour. Lay a path beside an enclosure with animals.', kind: 'warn', focus: { x: guideList[0].px, z: guideList[0].pz }, open: () => CC.ui.inspect('staff', guideList[0]) });
    } else { noSpot = 0; AL.clear('noguidespot'); }
    for (const r of JOB_ROLES) {
      const jobs = st.openJobs[r], have = st.byRole[r];
      const swamped = r === 'keeper' && !have ? false : have ? jobs > have * 3 : jobs > 3 || (r === 'vet' && jobs > 0);
      if (!swamped) { over[r] = 0; AL.clear('understaffed:' + r); continue; }
      over[r] += hrs || 0;
      if (over[r] > 4) {
        const e = cache[r].find(q => !q.job.blocked), j = e ? e.job : null;
        AL.set('understaffed:' + r, { text: SWAMPED[r][have ? 0 : 1], kind: 'warn', focus: j ? { x: j.x + .5, z: j.z + .5 } : { x: E.x + .5, z: E.z + .5 }, open: openStaffTab });
      }
    }
  }

  /* ---------- choosing work ---------- */
  function setPath(s, p, gx, gz) { s.path = p; s.pi = 1; s.gx = gx; s.gz = gz; s.state = 'walk'; }
  function routeTo(s, job) {
    let p = W.findPath(s.x, s.z, job.x, job.z, { mode: 'staff' });
    if (p) { setPath(s, p, job.x, job.z); return true; }
    if (job.alt) { p = W.findPath(s.x, s.z, job.alt[0], job.alt[1], { mode: 'staff' }); if (p) { setPath(s, p, job.alt[0], job.alt[1]); return true; } }
    return false;
  }
  function pickJob(s) {
    const arr = cache[s.role]; if (!arr.length) return false;
    cand.length = 0;
    for (const e of arr) {
      const j = e.job;
      if (j.blocked) continue;
      const c = claims.get(e.ck); if (c && c !== s) continue;
      const u = s.unreach.get(e.ck); if (u !== undefined) { if (u > simT) continue; s.unreach.delete(e.ck); }
      if (!inZone(s, j)) continue;
      e.score = (j.pri || 1) * 1000 - (Math.abs(j.x - s.x) + Math.abs(j.z - s.z));
      cand.push(e);
    }
    if (!cand.length) return false;
    cand.sort((a, b) => b.score - a.score);
    const tries = Math.min(3, cand.length);
    for (let i = 0; i < tries; i++) {
      const e = cand[i];
      if (!routeTo(s, e.job)) { s.unreach.set(e.ck, simT + UNREACH_SECS); continue; }
      release(s); s.ck = e.ck; s.job = e.job; claims.set(e.ck, s); s.retarget = 2.5;
      cand.length = 0; return true;
    }
    cand.length = 0; return false;
  }
  /* Nothing to do: look useful. Keepers stroll to the enclosures they look after, maintenance workers walk the
     paths, vets wait near the animals. */
  function nearEnclosure(e) {
    if (!e || !e.tiles || !e.tiles.length) return null;
    for (let k = 0; k < 8; k++) {
      const t = e.tiles[Math.random() * e.tiles.length | 0], x0 = t % N, z0 = (t / N) | 0;
      const x = CC.clamp(x0 + (Math.random() * 7 | 0) - 3, 0, N - 1), z = CC.clamp(z0 + (Math.random() * 7 | 0) - 3, 0, N - 1);
      if (W.inPark(x, z) && W.walkable(x, z, 'staff')) return [x, z];
    }
    return null;
  }
  function wander(s) {
    let tx, tz;
    if (s.role === 'trainer' || s.role === 'explorer' || s.role === 'paleo') {
      // trainers wait by the show arena, paleontologists by the fossil lab, explorers by the front gate
      // (all fall back to strolling the paths)
      let cx = null, cz = null, spread = 4;
      if (s.role === 'trainer') { const as = arenas(); if (as.length) { const a = as[Math.random() * as.length | 0]; cx = a.x; cz = a.z; } }
      else if (s.role === 'paleo') {
        const ls = labs();
        if (ls.length) {   // the nearest lab; they stay close to its front door
          let l = ls[0], bd = 1e9; for (const q of ls) { const d = Math.abs(q.x - s.x) + Math.abs(q.z - s.z); if (d < bd) { bd = d; l = q; } }
          let f = null; try { f = W.frontTile ? W.frontTile(l) : null; } catch (e) {}
          cx = f ? f[0] : l.x; cz = f ? f[1] : l.z; spread = f ? 2 : 4;
        }
      }
      else { const E = W.ENTRANCE; if (E) { cx = E.x; cz = E.z - 3; spread = 5; } }
      for (let k = 0; cx != null && k < 10 && tx == null; k++) {
        const x = CC.clamp(Math.round(cx + (Math.random() * 2 - 1) * spread), 0, N - 1), z = CC.clamp(Math.round(cz + (Math.random() * 2 - 1) * spread), 0, N - 1);
        if (W.inPark(x, z) && (W.path(x, z) || (k > 5 && W.walkable(x, z, 'staff')))) { tx = x; tz = z; }
      }
    } else if (s.role === 'guide') {   // nowhere to give a tour right now: stroll the paths near the animals
      const e = s.zone != null ? W.encById.get(s.zone) : W.enclosures[Math.random() * W.enclosures.length | 0];
      const t = nearEnclosure(e); if (t && W.path(t[0], t[1])) { tx = t[0]; tz = t[1]; }
    } else if (s.role === 'keeper' && s.zone != null && W.encById.get(s.zone)) { const t = W.randomTileIn(W.encById.get(s.zone)); if (t) { tx = t[0]; tz = t[1]; } }
    else if (s.zone && typeof s.zone === 'object') {
      for (let k = 0; k < 8 && tx == null; k++) {
        const x = s.zone.x0 + (Math.random() * (s.zone.x1 - s.zone.x0) | 0), z = s.zone.z0 + (Math.random() * (s.zone.z1 - s.zone.z0) | 0);
        if (W.path(x, z) || (k > 5 && W.walkable(x, z, 'staff'))) { tx = x; tz = z; }
      }
    } else if ((s.role === 'keeper' || s.role === 'vet') && W.enclosures.length) {
      // an enclosure close by, so keepers and vets hang around the animals instead of drifting off
      let best = null, bd = 1e9;
      for (const e of W.enclosures) {
        if (!e.center) continue;
        const d = Math.abs(e.center.x - s.px) + Math.abs(e.center.z - s.pz) + Math.random() * 14;
        if (d < bd) { bd = d; best = e; }
      }
      const t = nearEnclosure(best); if (t) { tx = t[0]; tz = t[1]; }
    }
    if (tx == null) {   // a spot on a path nearby (maintenance workers patrol the paths)
      let fx, fz;
      const reach = s.role === 'guard' ? 29 : 17, half = reach >> 1;   // guards cover more ground on patrol
      for (let k = 0; k < 12; k++) {
        const x = CC.clamp(s.x + (Math.random() * reach | 0) - half, 0, N - 1), z = CC.clamp(s.z + (Math.random() * reach | 0) - half, 0, N - 1);
        if (W.path(x, z)) { tx = x; tz = z; break; }
        if (fx == null && W.walkable(x, z, 'staff')) { fx = x; fz = z; }
      }
      if (tx == null && fx != null && !W.path(s.x, s.z)) { tx = fx; tz = fz; }   // already on a path with none nearby: stay put
    }
    if (tx == null) { s.think = 3 + Math.random() * 3; return; }
    const p = W.findPath(s.x, s.z, tx, tz, { mode: 'staff', max: 600 });
    if (p && p.length > 1) { release(s); setPath(s, p, tx, tz); s.think = 2; }
    else s.think = 2 + Math.random() * 3;
  }

  /* ---------- tour guides ---------- */
  /* Guests get a view of an enclosure from any path tile within three tiles of it (guests.js), so a guide stands
     on one of those, as close to the fence as the paths allow, with their back to the animals. */
  const TOUR_MIN = 3, TOUR_MAX = 5;    // game hours at one enclosure
  const spotCache = new Map();         // enclosure id → { tiles, ver, spots: [[x, z, ry]…] }
  const homes = new Set(); let homesT = -9, noSpot = 0;
  function occupied() {                // ids of enclosures with animals at home (refreshed every couple of seconds)
    if (simT - homesT < 2 && simT >= homesT) return homes;
    homesT = simT; homes.clear();
    let L = null; try { const A = CC.animals; L = A && typeof A.list === 'function' ? A.list() : null; } catch (e) {}
    if (L) for (let i = 0; i < L.length; i++) { const a = L[i]; if (a && !a.escaped && a.home != null && W.encById.has(a.home)) homes.add(a.home); }
    return homes;
  }
  function tourSpots(enc) {
    if (!enc || !enc.tiles || !enc.set) return [];
    const c = spotCache.get(enc.id);
    if (c && c.tiles === enc.tiles && c.ver === W.pathVersion) return c.spots;
    let x0 = N, z0 = N, x1 = 0, z1 = 0;
    for (const i of enc.tiles) { const x = i % N, z = (i / N) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    let best = 9; const found = [];
    for (let z = Math.max(0, z0 - 3); z <= Math.min(N - 1, z1 + 3); z++) for (let x = Math.max(0, x0 - 3); x <= Math.min(N - 1, x1 + 3); x++) {
      if (!W.path(x, z) || !W.inPark(x, z)) continue;
      let d = 9, nx = 0, nz = 0;
      for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
        const xx = x + dx, zz = z + dz; if (xx < 0 || zz < 0 || xx >= N || zz >= N || !enc.set.has(zz * N + xx)) continue;
        const q = Math.max(Math.abs(dx), Math.abs(dz)) + (dx && dz ? .5 : 0);
        if (q < d) { d = q; nx = dx; nz = dz; }
      }
      if (d > 3.5) continue;
      if (d < best) best = d;
      found.push([x, z, Math.atan2(-nx, -nz), d]);   // facing away from the enclosure, towards the guests on the path
    }
    const spots = found.filter(f => f[3] <= best + .5);
    spotCache.set(enc.id, { tiles: enc.tiles, ver: W.pathVersion, spots });
    return spots;
  }
  function anyTourSpot() {
    for (const id of occupied()) if (tourSpots(W.encById.get(id)).length) return true;
    return false;
  }
  /* Choose the next enclosure for a guide: one with animals and a path beside it, in their zone, preferring one
     no other guide is at and not the one they just left. Returns true when they set off (or are already there). */
  function startTour(s) {
    const occ = occupied(); let opts = [];
    if (s.zone != null) { if (occ.has(s.zone)) opts.push(s.zone); }
    else for (const id of occ) opts.push(id);
    if (!opts.length) return false;
    const taken = id => guideList.some(q => q !== s && q.tour && q.tour.enc === id);
    opts = opts.map(id => ({ id, w: Math.random() + (taken(id) ? 3 : 0) + (id === s.lastEnc ? 1.5 : 0) })).sort((a, b) => a.w - b.w);
    for (let k = 0; k < Math.min(3, opts.length); k++) {
      const enc = W.encById.get(opts[k].id), spots = tourSpots(enc); if (!spots.length) continue;
      for (let j = 0; j < 2; j++) {
        const sp = spots[Math.random() * spots.length | 0];
        if (guideList.some(q => q !== s && q.tour && q.tour.x === sp[0] && q.tour.z === sp[1])) continue;   // not shoulder to shoulder
        const tour = { enc: enc.id, x: sp[0], z: sp[1], ry: sp[2], left: TOUR_MIN + Math.random() * (TOUR_MAX - TOUR_MIN), on: false };
        if (s.x === sp[0] && s.z === sp[1]) { release(s); s.tour = tour; tour.on = true; s.state = 'idle'; s.path = null; s.ry = tour.ry; return true; }
        const p = W.findPath(s.x, s.z, sp[0], sp[1], { mode: 'staff', max: 900 });
        if (p && p.length > 1) { release(s); setPath(s, p, sp[0], sp[1]); s.tour = tour; s.think = 2; return true; }
      }
    }
    return false;
  }
  /* A guide standing at their spot. Returns true while the tour goes on. */
  function onTour(s, sdt, hrs) {
    const t = s.tour; if (!t || !t.on) return false;
    t.left -= hrs;
    let ok = t.left > 0;
    if (ok && (s.think -= sdt) <= 0) {   // now and then: is this still a good place to stand?
      s.think = 2;
      ok = occupied().has(t.enc) && !!W.path(t.x, t.z) && (s.zone == null || s.zone === t.enc);
    }
    if (!ok) { s.lastEnc = t.enc; s.tour = null; s.think = .3 + Math.random() * .5; return false; }
    s.ry = t.ry;
    return true;
  }

  /* ---------- moving ---------- */
  /* Move along the path; returns 1 arrived, 0 still walking, -1 the way got blocked. */
  function step(s, dist) {
    const path = s.path;
    while (dist > 0 && s.pi < path.length) {
      const n = path[s.pi], tx = n[0] + .5, tz = n[1] + .5, dx = tx - s.px, dz = tz - s.pz, d = Math.sqrt(dx * dx + dz * dz);
      if (d > 1e-4) s.ry = Math.atan2(dx, dz);
      if (d <= dist) {
        s.px = tx; s.pz = tz; dist -= d; s.x = n[0]; s.z = n[1]; s.pi++;
        if (s.pi < path.length) {
          const m = path[s.pi];
          if (W.edgeBlocked(n[0], n[1], m[0], m[1], 'staff') || (s.pi < path.length - 1 && !W.walkable(m[0], m[1], 'staff'))) return -1;
        }
      } else { s.px += dx / d * dist; s.pz += dz / d * dist; dist = 0; }
    }
    return s.pi >= path.length ? 1 : 0;
  }
  function placeModel(s) {
    s.fpos.x = s.px; s.fpos.z = s.pz;
    if (!s.model) return;
    s.model.root.position.set(s.px, CC.terrain.heightAt(s.px, s.pz), s.pz);
  }

  const DONE = { feed: 'Fed', clean: 'Cleaned', litter: 'Cleaned', bin: 'Emptied', heal: 'Healed', repair: 'Fixed', fix: 'Fixed', recapture: 'Caught!' };
  const SFX = { feed: 'chomp', clean: 'sweep', litter: 'sweep', bin: 'sweep', heal: 'heal', repair: 'build', fix: 'build' };
  function finish(s, e) {
    let ok = true;
    try { ok = e.prov.doJob(e.job, s) !== false; } catch (err) { console.error('[staff] doJob', err); }
    if (ok) {
      if (SFX[e.job.type]) CC.sfx(SFX[e.job.type], { x: s.px, z: s.pz });
      const word = DONE[e.job.type];
      if (word && CC.fx && simT - floatT >= .5) { floatT = simT; CC.fx.float(word, s.px, s.pz, 'good'); }   // at most two a second
      byCk.delete(e.ck);
      for (const r of e.job.role === s.role ? [s.role] : [s.role, e.job.role]) { const arr = cache[r], i = arr ? arr.indexOf(e) : -1; if (i >= 0) arr.splice(i, 1); }
      if (e.job.guardOk && s.role !== 'guard') { const i = cache.guard.indexOf(e); if (i >= 0) cache.guard.splice(i, 1); }
    }
    idle(s, .4);
  }

  function update(s, sdt, hrs) {
    if (s.state === 'walk') {
      let e = null;
      if (s.ck) {
        e = byCk.get(s.ck);
        if (!e) { idle(s); return; }
        s.job = e.job;
        if ((s.retarget -= sdt) <= 0) {   // the target may move (escaped animals): re-plan if it did
          s.retarget = 2.5;
          if (Math.abs(e.job.x - s.gx) + Math.abs(e.job.z - s.gz) > 1 && !(e.job.alt && e.job.alt[0] === s.gx && e.job.alt[1] === s.gz)) {
            if (!routeTo(s, e.job)) { s.unreach.set(s.ck, simT + UNREACH_SECS); idle(s); return; }
          }
        }
      } else if ((s.think -= sdt) <= 0) {   // wandering: keep an eye out for work
        s.think = 1.5;
        if (pickJob(s)) return;
      }
      const r = step(s, sdt * WALK * speedOf(s));
      placeModel(s);
      if (r < 0) { if (!e || !routeTo(s, e.job)) { if (e) s.unreach.set(s.ck, simT + UNREACH_SECS); idle(s); } return; }
      if (r > 0) {
        if (e) { s.state = 'work'; s.left = Math.max(.05, +e.job.time || .5); s.path = null; }
        else if (s.tour && s.x === s.tour.x && s.z === s.tour.z) { s.tour.on = true; s.state = 'idle'; s.path = null; s.ry = s.tour.ry; s.think = 2; }
        else idle(s, 3 + Math.random() * 4);
      }
    } else if (s.state === 'work') {
      const e = byCk.get(s.ck);
      if (!e) { idle(s); return; }
      s.job = e.job;
      const j = e.job, dx = j.x + .5 - s.px, dz = j.z + .5 - s.pz;
      if (Math.abs(dx) + Math.abs(dz) > 2.5 && !(j.alt && j.alt[0] === s.x && j.alt[1] === s.z)) {   // it moved away
        if (routeTo(s, j)) { s.retarget = 2.5; return; }
        s.unreach.set(s.ck, simT + UNREACH_SECS); idle(s); return;
      }
      if (Math.abs(dx) + Math.abs(dz) > .1) s.ry = Math.atan2(dx, dz);
      s.left -= hrs * workSpeed(s);
      if (s.left <= 0) finish(s, e);
    } else if (s.role === 'guide' && onTour(s, sdt, hrs)) {
      /* standing at the enclosure, talking to guests */
    } else if ((s.think -= sdt) <= 0) {
      s.think = 1 + Math.random();
      if (!pickJob(s) && !(s.role === 'guide' && startTour(s))) wander(s);
    }
  }

  /* ---------- hire tool ---------- */
  function hireProblem(hit) {
    if (!hit) return 'Pick a spot in the park.';
    if (!W.walkable(hit.x, hit.z, 'staff')) return 'Staff need a clear spot to start (not water or a building).';
    if (list.length >= MAX_STAFF) return `Your park can manage up to ${MAX_STAFF} staff.`;
    return '';
  }
  CC.tools.kinds.hire = {
    label: t => 'Hire a ' + ROLES[t.role].name.toLowerCase(),
    costText: t => `${CC.fmtMoney(ROLES[t.role].wage)} to hire, then ${CC.fmtMoney(ROLES[t.role].wage)} a day` + (isLate() ? ' (+20% while you open late)' : ''),
    status: 'hiring staff', brush: false, rotatable: false,
    hover(hit, t) {
      if (!hit) { CC.tools.outline(null); CC.ui.hint(''); return; }
      const p = hireProblem(hit);
      CC.tools.outline({ x0: hit.x, z0: hit.z, x1: hit.x + 1, z1: hit.z + 1 }, p ? 0xff6a5a : 0xfff27a);
      CC.ui.hint(p || `Tap where the new ${ROLES[t.role].name.toLowerCase()} should start.`);
    },
    down(hit, t) { this.hover(hit, t); },
    move(hit, t) { this.hover(hit, t); },
    up(hit, t) {
      const p = hireProblem(hit);
      if (p) { CC.ui.toast(p, 'bad'); CC.sfx('error'); return; }
      hire(t.role, hit.x, hit.z);
    },
    clear() { CC.tools.outline(null); CC.ui.hint(''); },
  };
  function roleIcon(role) {
    if (CC.models && CC.models.human && CC.thumb) {
      let src = null;
      try { src = CC.thumb('staff:' + role, () => CC.models.human({ role }).root); } catch (e) { src = null; }   // a role with no outfit yet must not break the tab
      if (src) return `<img src="${src}" alt="">`;
    }
    return `<i class="gly">${ROLES[role].glyph}</i>`;
  }
  CC.ui.addBuildTab({ id: 'staff', name: 'Staff', order: 60, items: () => ROLE_IDS.map(r => ({
    tool: { kind: 'hire', role: r }, name: ROLES[r].tile || ROLES[r].name, icon: roleIcon(r), sub: CC.fmtMoney(ROLES[r].wage) + '/day', locked: lockOf(r), desc: ROLES[r].desc,
  })) });

  /* ---------- stats and "what needs doing" ---------- */
  function stats() {
    const byRole = {}, openJobs = {};
    for (const r of ROLE_IDS) byRole[r] = openJobs[r] = 0;
    let base = 0, away = 0;
    for (const s of list) { byRole[s.role]++; base += s.wage; if (s.away) away++; }
    for (const r of ROLE_IDS) for (const e of cache[r]) if (!e.job.blocked && e.job.role === r) openJobs[r]++;   // a job guards may also take counts once, for its own role
    const late = isLate();
    /* wages = what midnight really costs (20% more while the zoo opens late); baseWages = the sum of everyone's pay. */
    return { count: list.length, byRole, wages: late ? Math.round(base * LATE_PAY) : base, baseWages: base, late, openJobs, away };
  }
  const NEEDS = {
    feed: n => `${n} ${n === 1 ? 'enclosure needs' : 'enclosures need'} feeding`,
    clean: n => `${n} ${n === 1 ? 'enclosure needs' : 'enclosures need'} cleaning`,
    heal: n => `${n} sick or hurt ${n === 1 ? 'animal' : 'animals'}`,
    recapture: n => `${n} escaped ${n === 1 ? 'animal' : 'animals'}!`,
    litter: n => `Litter: ${n} ${n === 1 ? 'spot' : 'spots'}`,
    bin: n => `${n} full ${n === 1 ? 'bin' : 'bins'}`,
    fix: n => `${n} broken ${n === 1 ? 'thing' : 'things'} to fix`,
    repair: n => `${n} ${n === 1 ? 'fence needs' : 'fences need'} repair`,
  };
  function summaryHtml() {
    const counts = {}, other = {}; let blocked = 0, stuck = 0;
    for (const r of ROLE_IDS) other[r] = 0;
    const st = stats();
    for (const r of ROLE_IDS) for (const e of cache[r]) {
      if (e.job.role !== r) continue;   // listed for guards as well: count it once
      if (e.job.blocked) { blocked++; continue; }
      if (NEEDS[e.job.type]) counts[e.job.type] = (counts[e.job.type] || 0) + 1; else other[r]++;
      const ws = list.filter(s => (s.role === r || (s.role === 'guard' && e.job.guardOk)) && !s.away);
      if (ws.length && ws.every(s => { const u = s.unreach.get(e.ck); return u !== undefined && u > simT; })) stuck++;
    }
    const lines = Object.keys(NEEDS).filter(k => counts[k]).map(k => NEEDS[k](counts[k]));
    for (const r of ROLE_IDS) if (other[r]) lines.push(`${other[r]} other ${ROLES[r].name.toLowerCase()} ${other[r] === 1 ? 'job' : 'jobs'}`);
    if (blocked) lines.push(`${blocked} ${blocked === 1 ? 'job' : 'jobs'} on hold (an enclosure may need a gate)`);
    if (stuck) lines.push(`${stuck} ${stuck === 1 ? 'job' : 'jobs'} staff can't reach. Check gates and paths.`);
    const advice = [];
    for (const r of ROLE_IDS) {
      const n = st.openJobs[r], have = st.byRole[r], nm = ROLES[r].name.toLowerCase();
      if (n && !have) advice.push(`Nobody is doing ${nm} work. Hire a ${nm}.`);
      else if (n > have * 3) advice.push(`Your ${nm}s can't keep up. Hire another.`);
    }
    return (lines.length ? '<ul class="st-sum">' + lines.map(l => `<li>${CC.ui.esc(l)}</li>`).join('') + '</ul>' : '<p class="dim small">All caught up. Nice!</p>')
      + advice.map(a => `<p class="st-adv">${CC.ui.esc(a)}</p>`).join('');
  }

  /* ---------- Manage → Staff ---------- */
  function hireAtEntrance(role) {
    const E = W.ENTRANCE, s = hire(role, E.x, E.z);
    if (s) CC.ui.refreshPanel();
    return s;
  }
  const expedBtn = () => CC.expeditions && typeof CC.expeditions.open === 'function';
  const managePanel = () => {
    const st = stats();
    /* One block per role: its name and head count with the hire button beside it, then the people (or one line
       saying what the role is for). Eight roles stay readable on a phone this way. */
    const rows = ROLE_IDS.map(r => {
      const ms = list.filter(s => s.role === r), lock = lockOf(r);
      return `<div class="st-head"><h4 class="st-h">${CC.ui.esc(ROLES[r].name)}s (${ms.length})</h4>`
        + `<button class="btn sm${lock ? ' st-lock' : ''}" data-hire="${r}">${lock ? '🔒 Needs research' : 'Hire · ' + CC.fmtMoney(ROLES[r].wage)}</button></div>`
        + (ms.map(s =>
        `<button class="st-row${s.away ? ' st-away' : ''}" data-sid="${s.id}"><b>${CC.ui.esc(s.name)}</b><small data-live="st-t-${s.id}">${CC.ui.esc(taskText(s))}</small></button>`).join('')
        || `<p class="dim small st-none">${CC.ui.esc(ROLES[r].desc)}</p>`);
    }).join('');
    return {
      title: 'Staff', sub: `${st.count} staff · ${CC.fmtMoney(st.wages)} a day in wages${lateNote()}`, wide: true,
      html: `<h4 class="st-h">What needs doing</h4><div data-live="st-sum">${summaryHtml()}</div>`
        + (st.late && st.count ? `<p class="st-late">Opening late: wages cost 20% more (${CC.fmtMoney(st.baseWages)} becomes ${CC.fmtMoney(st.wages)} a day).</p>` : '')
        + `<p class="dim small">New staff start at the entrance and cost one day's pay to hire. You can also hire from Build → Staff and tap where they should start.</p>`
        + (st.byRole.explorer && expedBtn() ? '<div class="st-hire"><button class="btn sm" data-exped="1">🧭 Plan an expedition</button></div>' : '') + rows,
      wire(root) {
        root.querySelectorAll('[data-hire]').forEach(b => { b.onclick = () => { CC.sfx('click'); hireAtEntrance(b.dataset.hire); }; });
        root.querySelectorAll('[data-sid]').forEach(b => { b.onclick = () => {
          const s = list.find(q => q.id === +b.dataset.sid); if (!s) return;
          if (!s.away) CC.cam.set({ tx: s.px, tz: s.pz });
          CC.ui.inspect('staff', s);
        }; });
        const xb = root.querySelector('[data-exped]'); if (xb) xb.onclick = () => { CC.sfx('click'); CC.expeditions.open(); };
      },
      update(root) {
        CC.ui.live(root, 'st-sum', summaryHtml());
        for (const s of list) CC.ui.live(root, 'st-t-' + s.id, CC.ui.esc(taskText(s)));
      },
    };
  };
  CC.ui.addManage({ id: 'staff', name: 'Staff', icon: '👷', order: 50, open: () => CC.ui.openPanel(managePanel, 'staff-manage') });

  /* ---------- staff inspector ---------- */
  function cycleZone(s) {
    if (ENC_ZONE[s.role]) {
      const guide = s.role === 'guide', occ = guide ? occupied() : null;
      const opts = [null, ...W.enclosures.filter(e => guide ? occ.has(e.id) : e.gates > 0).map(e => e.id)];
      if (opts.length === 1) { CC.ui.toast(guide ? 'There are no enclosures with animals yet.' : 'Build an enclosure with a gate first.', 'bad'); return; }
      const i = opts.indexOf(s.zone);
      s.zone = opts[(i + 1) % opts.length];
      if (guide && s.tour && s.zone != null && s.tour.enc !== s.zone) { s.tour = null; if (s.state === 'walk' && !s.ck) idle(s, .2); else s.think = .2; }
    } else if (AREA_ZONE[s.role]) {
      if (s.zone) s.zone = null;
      else { const x0 = CC.clamp(s.x - 6, 0, N - 12), z0 = CC.clamp(s.z - 6, 0, N - 12); s.zone = { x0, z0, x1: x0 + 12, z1: z0 + 12 }; }
    }
    if (s.job && !inZone(s, s.job)) idle(s);
    CC.ui.refreshPanel(); CC.save.soon();
  }
  const lateLine = s => `Opening late: ${CC.ui.esc(s.name)} costs ${CC.fmtMoney(Math.round(s.wage * LATE_PAY))} a day (20% extra).`;
  const moodText = s => s.wage < ROLES[s.role].wage ? (s.under >= 3 ? 'Thinking about quitting' : 'Unhappy with pay') : s.wage > ROLES[s.role].wage ? 'Delighted with pay' : 'Happy with pay';
  CC.inspectors = CC.inspectors || {};
  CC.inspectors.staff = s => {
    if (!list.includes(s)) return null;
    const R = ROLES[s.role], armed = fireArm && fireArm.s === s && performance.now() - fireArm.t < 4000;
    const zoned = !!(ENC_ZONE[s.role] || AREA_ZONE[s.role]), away = !!s.away;
    const panel = {
      title: s.name, sub: R.name + ' · ' + R.desc,
      html: CC.ui.stat('Doing', CC.ui.esc(taskText(s)), 'st-task')
        + `<div class="stat"><span>Wage</span><b><button class="btn sm st-w" data-w="-10" aria-label="Lower wage">−</button> <span data-live="st-wage">${CC.fmtMoney(s.wage)}/day</span> <button class="btn sm st-w" data-w="10" aria-label="Raise wage">+</button></b></div>`
        + CC.ui.stat('Mood', moodText(s), 'st-mood')
        + CC.ui.stat('Work speed', Math.round(workSpeed(s) * 100) + '%', 'st-speed')
        + (zoned ? CC.ui.stat('Works', CC.ui.esc(zoneText(s)), 'st-zone') : '')
        + `<p class="dim small">Standard pay is ${CC.fmtMoney(R.wage)} a day. Underpaid staff work slower and may quit.</p>`
        + `<p class="st-late" data-live="st-late"${isLate() ? '' : ' hidden'}>${lateLine(s)}</p>`
        + (s.role === 'paleo' ? '<p class="dim small">Paleontologists speed up everything at the fossil lab. Two is the most that helps. Better-paid ones work faster.</p>' : '')
        + (s.role === 'guard' ? '<p class="dim small">Vandals and litterbugs behave when a guard is close by. Guards also help bring escaped animals home.</p>' : '')
        + (s.role === 'guide' ? '<p class="dim small">Guests watching the animals beside a guide are happier, learn something and donate a little more. The guide needs a path next to the enclosure.</p>' : '')
        + (s.role === 'trainer' ? '<p class="dim small">Trainers run the shows at your show arena. Slow trainers put on weaker shows.</p>' : '')
        + (s.role === 'explorer' ? `<p class="dim small">${away ? 'Explorers are still paid while they are away.' : 'Send explorers out from Manage → Expeditions. Faster explorers get home sooner.'}</p>` : ''),
      actions: [
        away ? null : { label: 'Follow', primary: true, fn: () => { CC.cam.set({ tx: s.px, tz: s.pz }); if (CC.cam.follow) CC.cam.follow(() => list.includes(s) && !s.away ? s.fpos : null); } },
        s.role === 'explorer' && expedBtn() ? { label: 'Expeditions', primary: away, fn: () => CC.expeditions.open() } : null,
        zoned ? { label: ENC_ZONE[s.role] ? (s.zone == null ? 'Pick one enclosure' : 'Next enclosure') : (s.zone ? 'Work everywhere' : 'Only work near here'), fn: () => cycleZone(s) } : null,
        { label: armed ? 'Tap again to fire' : 'Fire', fn: () => {
          if (s.away) { CC.ui.toast(`${s.name} is away on an expedition. You can let them go once they are back.`, 'bad'); CC.sfx('error'); return; }
          if (armed) { fireArm = null; const nm = s.name; fire(s); checkAlerts(); CC.ui.toast(`${nm} has left the park.`); return; }
          fireArm = { s, t: performance.now() }; CC.ui.refreshPanel();
        } },
      ].filter(Boolean),
      wire(root) {
        root.querySelectorAll('.st-w').forEach(b => { b.onclick = () => {
          s.wage = CC.clamp(s.wage + +b.dataset.w, 10, R.wage * 3); CC.sfx('click');
          if (s.wage >= R.wage) s.under = 0;
          CC.save.soon(); upd(root);
        }; });
      },
      update: upd,
    };
    function upd(root) {
        CC.ui.live(root, 'st-task', CC.ui.esc(taskText(s)));
        CC.ui.live(root, 'st-wage', CC.fmtMoney(s.wage) + '/day');
        CC.ui.live(root, 'st-mood', moodText(s));
        CC.ui.live(root, 'st-speed', Math.round(workSpeed(s) * 100) + '%');
        if (zoned) CC.ui.live(root, 'st-zone', CC.ui.esc(zoneText(s)));
        const ln = root.querySelector && root.querySelector('[data-live="st-late"]');
        if (ln) { const late = isLate(); ln.hidden = !late; if (late) CC.ui.live(root, 'st-late', lateLine(s)); }
    }
    return panel;
  };

  /* ---------- styles ---------- */
  const css = document.createElement('style');
  css.textContent = `.st-h{margin:10px 0 4px;font-size:15px}.st-row{display:flex;justify-content:space-between;align-items:center;gap:8px;width:100%;padding:6px 8px;margin:2px 0;border:2px solid #d8c49a;border-radius:6px;background:#fff8e6;font:inherit;text-align:left;cursor:pointer}
.st-row small{color:#6b5434;text-align:right}.st-sum{margin:2px 0 6px;padding-left:18px}.st-sum li{margin:2px 0}.st-adv{margin:4px 0;color:#a0402a;font-weight:800}.st-hire{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0 4px}.st-row.st-away{background:#eee6d2;border-style:dashed}.btn.st-lock{opacity:.6}
.st-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:10px 0 3px}.st-head .st-h{margin:0;min-width:0}.st-head .btn{flex:none;white-space:nowrap}
.st-none{margin:0 0 2px}.st-late{margin:6px 0;padding:5px 8px;border:2px dashed #c89a3a;border-radius:6px;background:#fff3cf;font-size:13px}.st-late[hidden]{display:none}
.st-row b{flex:none;max-width:45%}.st-row small{min-width:0}`;
  document.head.appendChild(css);

  /* ---------- the system ---------- */
  CC.systems.push({
    name: 'staff',
    init(p) { p.staff = { v: 2, next: 1, tip: 0, list: [] }; },
    load(p) {
      const st = p.staff = Object.assign({ v: 2, next: 1, tip: 0, list: [] }, p.staff);
      if (!Array.isArray(st.list)) st.list = [];
      if ((st.v || 1) < 2) {   // older save: pay scales changed, so keep everyone's pay at the same level relative to standard
        for (const d of st.list) if (d && ROLES[d.r] && OLD_WAGE[d.r] && d.w) d.w = Math.round(d.w / OLD_WAGE[d.r] * ROLES[d.r].wage / 5) * 5;
        st.v = 2;
      }
      list = []; claims.clear(); simT = 0; refreshT = 0; alertT = 1; floatT = -9; over.keeper = over.maintenance = over.vet = 0;
      for (const d of st.list) { if (!d || d.i == null) continue; const s = member(d); list.push(s); st.next = Math.max(st.next, s.id + 1); }
      for (const s of list) if (!s.away) makeModel(s);
      spotCache.clear(); homes.clear(); homesT = -9; noSpot = 0;
      reindex(); refreshJobs();
    },
    save(p) {
      if (!p.staff) p.staff = { v: 2, next: 1, tip: 0, list: [] };
      p.staff.list = list.map(s => ({
        i: s.id, r: s.role, n: s.name, w: s.wage,
        zn: s.zone == null ? null : typeof s.zone === 'object' ? [s.zone.x0, s.zone.z0, s.zone.x1, s.zone.z1] : s.zone,
        x: Math.round(s.px * 10) / 10, z: Math.round(s.pz * 10) / 10, u: s.under || 0,
      })).map((d, i) => { if (list[i].away) d.aw = list[i].away; return d; });
    },
    unload() {
      for (const s of list) { release(s); dropModel(s); }
      list = []; claims.clear(); byCk.clear(); for (const r of ROLE_IDS) cache[r].length = 0; fireArm = null;
      spotCache.clear(); homes.clear(); reindex();
    },
    tick(sdt, hrs) {
      simT += sdt;
      if ((refreshT -= sdt) <= 0) { refreshT = .5; refreshJobs(); }
      if ((alertT -= sdt) <= 0) { alertT = 2; checkAlerts(2 / (CC.HOUR_SECONDS || 6)); }
      for (let i = 0; i < list.length; i++) if (!list[i].away) update(list[i], sdt, hrs);
      for (let i = 0; i < guideList.length; i++) pubGuide(guideList[i]);
    },
    frame(dt) {
      const paused = S.paused;
      for (let i = 0; i < list.length; i++) {
        const s = list[i], m = s.model; if (!m) continue;
        s.animT += dt;
        let d = s.ry - m.root.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
        m.root.rotation.y += d * Math.min(1, dt * 10);
        if (m.anim) try { m.anim(paused ? 'idle' : s.state === 'walk' ? 'walk' : s.state === 'work' ? 'work' : 'idle', s.animT, speedOf(s) * S.speed); } catch (e) {}
      }
    },
    day(d) {
      const p = S.park; if (!p) return;
      let total = 0;
      for (const s of list) s.unreach.clear();
      for (const s of list.slice()) {
        total += s.wage;
        const std = ROLES[s.role].wage;
        if (s.away) {   // away on an expedition: still paid, never quits out there, and walks back in on the day
          if (d >= s.away) setAway(s, 0);
          if (s.wage < std) s.under = (s.under || 0) + 1;
          continue;
        }
        if (s.wage < std) {
          s.under = (s.under || 0) + 1;
          if (s.under === 3) CC.news(`${s.name} the ${ROLES[s.role].name.toLowerCase()} is unhappy with their pay.`, 'bad', { x: s.px, z: s.pz });
          else if (s.under > 3 && Math.random() < (std - s.wage) / std * 1.2) { const nm = s.name; fire(s); CC.news(`${nm} quit over low pay.`, 'bad'); }
        } else s.under = Math.max(0, (s.under || 0) - 2);
      }
      if (total) CC.econ.charge(isLate() ? Math.round(total * LATE_PAY) : total, 'staff');   // opening late costs 20% more in wages
    },
    enclosures() {
      for (const s of list) {
        if (ENC_ZONE[s.role] && s.zone != null && typeof s.zone !== 'object' && !W.encById.get(s.zone)) s.zone = null;
        if (s.tour && !W.encById.get(s.tour.enc)) { s.tour = null; if (s.state === 'walk' && !s.ck) idle(s, .3); }
      }
      for (const id of spotCache.keys()) if (!W.encById.get(id)) spotCache.delete(id);
      homesT = -9;
    },
  });

  CC.staff = {
    ROLES,
    list: () => list,
    stats,
    hire,                                  // hire(role, tileX, tileZ, pay = true)
    fire,
    member: id => list.find(s => s.id === id) || null,
    taskText,
    /* v3 */
    locked: lockOf,                        // locked(role) → '' | 'Needs research'
    hireAtEntrance,                        // hireAtEntrance(role) → member | null (pays one day's wage, shows its own toasts)
    explorers: free => list.filter(s => s.role === 'explorer' && (!free || !s.away)),   // explorers(onlyAvailable = false)
    trainers: () => list.filter(s => s.role === 'trainer'),
    setAway,                               // setAway(idOrMember, untilDay) → bool; untilDay 0 brings them back now
    isAway,                                // isAway(member) → bool
    speed: s => (s && ROLES[s.role] ? speedOf(s) : 1),   // speed(member) → 0.5 … 1.6 (pay and Staff training); 1 is normal
    roleSpeed(role) {                      // roleSpeed(role) → best speed among staff of that role who are in the park, 0 if none
      let best = 0; for (const s of list) if (s.role === role && !s.away) best = Math.max(best, speedOf(s)); return best;
    },
    /* v4 */
    count(role) {                          // count(role) → staff of that role on duty (in the park, not away); no role = everyone on duty
      let n = 0; for (const s of list) if (!s.away && (role == null || s.role === role)) n++; return n;
    },
    guardNear(x, z, r = 6) {               // guardNear(worldX, worldZ, r = 6) → bool: is a guard on duty within r tiles? (cheap)
      const r2 = r * r;
      for (let i = 0; i < guards.length; i++) { const g = guards[i], dx = g.px - x, dz = g.pz - z; if (dx * dx + dz * dz <= r2) return true; }
      return false;
    },
    /* guides() → [{ x, z (tile), encId (enclosure id while giving a tour there, null while walking), wx, wz (exact
       position), id }], one per guide on duty. The array and its objects are reused: read them, don't keep or change them. */
    guides: () => guidesOut,
    wageFactor: () => (isLate() ? LATE_PAY : 1),   // wageFactor() → 1, or 1.2 while the zoo opens late
  };
})();
