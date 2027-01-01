'use strict';
/* ============ Nibble Nook · family projects: giving at the Town Hall, plaques, celebrations ============
   One project is under way at a time, in the order of NN_ECON.PROJECTS; the next one is shown in pencil.

   Where the numbers come from (no server changes, and everyone works it out the same way, so everyone agrees):
     my own gifts        save.proj.g = { projectId: { s: shells, i: { thingId: n } } }
     everyone else's     their row on the hidden board `proj` (meta g, the same shape; g._fund.s = their old Island Fund gifts)
     the old Island Fund my save.fund.n, plus the others' numbers (from their proj row, else their row on board `fund`).
                         Those shells pour into the shell pots in order from the first project, filling only what gifts
                         have not filled. Gather lists always need real things.
   A project is DONE the moment its pot and every line are full: the ribbon is cut, the feed post made, keepsakes, the
   title and the "given" stamps count, and the next project opens. Whether its piece of the island can be seen yet is a
   separate thing (the row's `built` flag, or `ready`): a done project without it is "funded: the builders are on their
   way", drawn with the tidy building-site look, and says so everywhere. What a project brings is listed in its `opens`
   keys (NN_ECON.PROJ_OPENS): NNProjects.has(key) is true once its project is done AND that reward is marked `live`
   there. So a reward built in a later version is switched on by setting `live: true` (and `built: true` on the row once
   its building is drawn), and every family that already funded the project has it at once, with nothing to migrate.
   Done projects are remembered in save.proj.done, so a finished bridge never disappears when the board cannot be read
   (offline, standalone).

   Never more than a pot holds. Before a gift is taken the family's board is read again, and only what the pot still
   lacks is charged. Two gifts can still cross (each device reads, then both give). Then the pot holds more than it
   needs, and the extra goes back: the newest gift gives it up first (every gift is posted with its time as g._last),
   and that giver's own device puts the shells back in their pocket the next time it reads the board. What came back is
   remembered as `b` beside `s` in save.proj.g[id], so it is returned once, whatever devices are merged.

   Save: save.proj = { v, g: { id: { s, b, i } }, last: { id, n, t }, done, got (keepsakes claimed), seen (ribbon
   moments watched), sent (feed posts made) }.
   Cost per frame: one timer; twice a second a handful of distance checks, and only while a ribbon moment is waiting.
   No island coordinates live here: places come from NNWorld.SPOTS and NNBuildings.POINTS. */
(function () {
  let X = null, G = null, save = null, E = null;
  let rows = [], funds = [], loaded = false, busy = null, loadedAt = 0, stale = true, lastOk = false, going = false;
  const liveG = {};    // player id -> { name, g, last, at }: what a family member on the island said (live) they just gave; shown at once, trusted for nothing
  const LIVE_MS = 20000;
  let T = {}, F = { total: 0, mine: 0 }, told = {}, mode = 'hall', tick = 0, fwOn = false, ribbon = null;
  const doneBy = {};   // project id -> player ids who said (live) that their gift finished it
  const FW_KEY = 'nibblenook-projfw', REFRESH_MS = 90000, NEAR = 11;
  const whole = n => { n = Math.floor(Number(n)); return n > 0 && isFinite(n) ? n : 0; };
  const num = n => whole(n).toLocaleString();
  const esc = s => (X && X.esc ? X.esc(String(s)) : String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])));
  const ROWS = () => E.PROJECTS;
  const row = id => E.proj(id);
  const ready = r => !!(r && (r.built || r.ready));
  const myId = () => (window.ONLINE && ONLINE.myId && ONLINE.myId()) || (G && G.me && G.me.id) || 'me';
  const P = () => { save = X.save; const p = save.proj; if (!p.g || typeof p.g !== 'object') p.g = {}; for (const k of ['done', 'got', 'seen', 'sent']) if (!Array.isArray(p[k])) p[k] = []; return p; };
  const mineOf = id => { const p = P(); let o = p.g[id]; if (!o || typeof o !== 'object') o = p.g[id] = { s: 0, i: {} }; if (!o.i || typeof o.i !== 'object') o.i = {}; o.s = whole(o.s); o.b = Math.min(o.s, whole(o.b)); return o; };
  const lastOf = l => l && typeof l === 'object' && typeof l.id === 'string' && whole(l.n) && isFinite(l.t) && l.t > 0 ? { id: l.id, n: whole(l.n), t: +l.t } : null;
  const oldFund = () => whole(save && save.fund && save.fund.n);
  const isDone = id => P().done.includes(id);
  const isFish = id => !!X.BYID[id], isFind = id => !!X.FINDS[id];
  const known = id => isFish(id) ? !!save.journal[id] : !!(save.finds && save.finds[id]);
  const nameOf = id => (X.BYID[id] || X.FINDS[id] || { name: '?' }).name;
  const carried = id => isFish(id) ? save.bag.filter(it => it.f === id).length : whole(save.pack && save.pack[id]);
  const plainCarried = id => isFish(id) ? save.bag.filter(it => it.f === id && !it.g).length : carried(id);
  const welcomed = () => !X.welcomed || X.welcomed();

  /* ---------- the sums ---------- */
  /* one player's gifts, cleaned: only real projects and things on their lists, whole numbers, never more than a line or pot holds */
  function clean(g) { const out = {}; if (!g || typeof g !== 'object') return out;
    for (const r of ROWS()) { const v = g[r.id]; if (!v || typeof v !== 'object') continue; const o = { s: Math.min(E.pot(r.id), whole(v.s)), b: 0, i: {} }; o.b = Math.min(o.s, whole(v.b));
      for (const l of r.gather) for (const t of l.ids) { const n = Math.min(l.n, whole(v.i && v.i[t])); if (n) o.i[t] = n; }
      if (o.s || Object.keys(o.i).length) out[r.id] = o; }
    return out; }
  function players(solid) { const me = myId(), list = [{ user_id: me, name: 'You', me: true, g: clean(P().g), fund: oldFund(), last: lastOf(P().last) }], by = {}, now = Date.now();
    for (const r of rows) { if (!r || r.me || r.user_id === me || by[r.user_id]) continue; const f = r.g && r.g._fund; const p = { user_id: r.user_id, name: String(r.name || 'Family').slice(0, 24), me: false, g: clean(r.g), fund: f && typeof f === 'object' ? whole(f.s) : null, last: lastOf(r.g && r.g._last) }; by[r.user_id] = p; list.push(p); }
    if (!solid) for (const uid in liveG) { const L = liveG[uid]; if (now - L.at > LIVE_MS) { delete liveG[uid]; continue; } if (String(uid) === String(me)) continue;   /* what was said live only ever adds to what the board shows */
      let p = by[uid]; if (!p) { p = by[uid] = { user_id: L.uid, name: L.name, me: false, g: {}, fund: null, last: null }; list.push(p); }
      const g = clean(L.g); for (const id in g) { const o = p.g[id] || (p.g[id] = { s: 0, b: 0, i: {} }); if (g[id].s - g[id].b > o.s - o.b) { o.s = g[id].s; o.b = g[id].b; } for (const t in g[id].i) if (g[id].i[t] > whole(o.i[t])) o.i[t] = g[id].i[t]; }
      const l = lastOf(L.last); if (l && (!p.last || l.t > p.last.t)) p.last = l; }
    for (const p of list) for (const id in p.g) { const v = p.g[id]; v.s = Math.max(0, v.s - v.b); }   /* from here on `s` is what the gift is worth now: given, less what came back */
    for (const f of funds) { if (!f || f.me || f.user_id === me) continue; const p = by[f.user_id];
      if (p) { if (p.fund == null) { let s = 0; for (const id in p.g) s += p.g[id].s; p.fund = Math.max(0, whole(f.n) - s); } }
      else if (whole(f.n)) { const q = { user_id: f.user_id, name: String(f.name || 'Family').slice(0, 24), me: false, g: {}, fund: whole(f.n) }; by[f.user_id] = q; list.push(q); } }
    for (const p of list) if (p.fund == null) p.fund = 0;
    return list; }
  function calc(solid) { const PL = players(solid); let carry = 0; for (const p of PL) carry += p.fund; F = { total: carry, mine: oldFund(), people: PL };
    T = {};
    for (const r of ROWS()) { const pot = E.pot(r.id), items = {}, by = []; let gifts = 0, sum = 0, over = 0;
      /* more in the pot than it holds (two gifts crossed): the newest gift gives the extra up first, then (when no time is
         known) the giver whose id sorts last. Worked out the same way on every device; each device returns only its own. */
      for (const p of PL) if (p.g[r.id]) sum += p.g[r.id].s;
      if (sum > pot) { let ex = sum - pot; const c = PL.filter(p => p.g[r.id] && p.g[r.id].s > 0).map(p => ({ p, v: p.g[r.id], t: p.last && p.last.id === r.id ? p.last.t : 0, n: p.last && p.last.id === r.id ? p.last.n : 0 }));
        c.sort((a, b) => b.t - a.t || (String(a.p.user_id) < String(b.p.user_id) ? 1 : -1));
        for (const pass of [0, 1]) for (const q of c) { if (ex <= 0) break; const k = Math.min(ex, q.v.s, pass ? q.v.s : q.n); if (k > 0) { q.v.s -= k; q.n -= Math.min(q.n, k); ex -= k; if (q.p.me) over += k; } } }
      for (const p of PL) { const v = p.g[r.id]; if (!v) continue; let tn = 0; for (const t in v.i) { items[t] = (items[t] || 0) + v.i[t]; tn += v.i[t]; } gifts += v.s; if (v.s || tn) by.push({ user_id: p.user_id, name: p.name, me: p.me, s: v.s, things: Object.assign({}, v.i), tn }); }
      const pour = Math.min(carry, Math.max(0, pot - gifts)); carry -= pour;
      const lines = r.gather.map(l => { let n = 0; for (const t of l.ids) n += items[t] || 0; return Math.min(l.n, n); });
      by.sort((a, b) => (b.s + b.tn * E.PROJ_THING) - (a.s + a.tn * E.PROJ_THING) || (a.name < b.name ? -1 : 1));
      const shells = Math.min(pot, gifts + pour);
      T[r.id] = { pot, shells, lines, items, by, fund: pour, over, full: shells >= pot && lines.every((n, i) => n >= r.gather[i].n) }; }
    return T; }
  /* Walk the ladder: a full project is done, whether or not its building can be drawn yet; the first that is not done is
     the one under way. Only what the board and my own save show counts here, never what was only said live. */
  function sync(quiet) { const p = P(), fresh = []; calc(true);
    for (const r of ROWS()) { if (p.done.includes(r.id)) continue; if (T[r.id] && T[r.id].full) { p.done.push(r.id); fresh.push(r.id); continue; } break; }
    calc();
    if (fresh.length) { X.writeSave(); for (const id of fresh) { X.emit('proj', 'done', id); if (!quiet && !p.seen.includes(id) && X.news && G.started) X.news(`🎀 The family ${ready(row(id)) ? 'finished' : 'funded'} the ${row(id).name}!`, 5200); } }
    tell(); return fresh; }
  /* Shells of mine that a pot could not hold come back to my pocket, once. Only after the board itself was read. */
  function settle() { if (!lastOk) return 0; const p = P(); calc(true); let back = 0; const names = [];
    for (const r of ROWS()) { const k = whole(T[r.id] && T[r.id].over); if (!k) continue; const o = mineOf(r.id), n = Math.min(k, o.s - o.b); if (!n) continue;
      o.b += n; back += n; names.push(r.name); const l = lastOf(p.last); if (l && l.id === r.id) { l.n -= Math.min(l.n, n); p.last = l.n ? l : null; } }
    if (back) { try { X.wallet.earn(back, 'refund'); } catch (e) { console.error(e); save.shells = whole(save.shells) + back; }
      X.writeSave(true); post(); X.emit('proj', 'back', null);
      X.toast(`🐚 ${num(back)} came back to you: the pot for the ${names.join(' and the ')} was filled by someone else\u2019s gift at the same moment, and it could not hold both. Nothing was lost.`, 7000); }
    calc(); return back; }
  /* tell the island which projects stand, and each plot's sign what to say; only when something changed.
     A done project whose building is not drawn yet keeps the tidy building-site look and the "plans" sign. */
  function tell() { const W = X.Wd, B = window.NNBuildings, cur = currentRow(), nx = cur ? nextRow() : null;
    for (const r of ROWS()) { const d = isDone(r.id), st = d ? (ready(r) ? 'built' : 'plan') : cur && r.id === cur.id ? 'now' : 'later', key = st + (d ? 'd' : '') + (W && W.setProject ? 1 : 0) + (B && B.setPlot ? 1 : 0); if (told[r.id] === key) continue; told[r.id] = key;
      try { if (W && W.setProject) W.setProject(r.id, d && ready(r) ? true : (d || st === 'now') ? 'planning' : false); } catch (e) { console.error(e); }
      try { if (B && B.setPlot) B.setPlot(r.plot, st); } catch (e) { console.error(e); } }
    return nx; }
  /* what a project brings: [{ key, name, live }] from its `opens` keys; has(key) = its project is done and the reward is in the game */
  const opensOf = r => (r.opens || []).map(k => { const o = (E.PROJ_OPENS || {})[k] || {}; return { key: k, name: o.name || k, live: !!o.live }; });
  const has = key => { const r = ROWS().find(q => (q.opens || []).includes(key)), o = (E.PROJ_OPENS || {})[key]; return !!(r && o && o.live && isDone(r.id)); };
  const currentRow = () => ROWS().find(r => !isDone(r.id)) || null;
  const nextRow = () => { const c = currentRow(), L = ROWS(); return c ? L[L.indexOf(c) + 1] || null : null; };

  /* ---------- reading the board ---------- */
  /* the board only takes a row whose value went up, so the value never goes down: shells given, plus what came back, plus things */
  function myValue() { let v = 0; const g = P().g; for (const id in g) { if (!row(id)) continue; v += whole(g[id].s) + whole(g[id].b); for (const t in g[id].i || {}) v += whole(g[id].i[t]) * E.PROJ_THING; } return v; }
  function given() { let s = oldFund(); const g = P().g; for (const id in g) if (row(id)) s += Math.max(0, whole(g[id].s) - whole(g[id].b)); return s; }
  function famGiven() { let s = 0; for (const p of (F.people || players())) { s += p.fund; for (const id in p.g) s += p.g[id].s; } return s; }
  function post() { if (!window.ONLINE || !ONLINE.event) return; const g = JSON.parse(JSON.stringify(clean(P().g))); g._fund = { s: oldFund() }; const l = lastOf(P().last); if (l) g._last = l;
    try { ONLINE.event('proj', { value: myValue(), g, given: given() }); } catch (e) { console.error(e); } }
  function refresh(force) { if (busy) return busy; if (!X || !X.family) return Promise.resolve(T);
    if (!force && loaded && performance.now() - loadedAt < 4000) return Promise.resolve(T);
    busy = (async () => { let ok = false;
      try { const [a, b] = await Promise.all([X.family.proj(), X.family.fund()]);
        if (Array.isArray(a) && Array.isArray(b) && (a.length || b.length || (window.ONLINE && ONLINE.projRows))) { ok = !!(window.ONLINE && ONLINE.projRows);
          if (a.length || b.length || !loaded) { rows = a; funds = b; }
          const mine = a.find(r => r.me);
          if (mine) { const g = clean(mine.g), p = P(); let grew = false;   // another device of mine gave more than this save knows: gifts only ever grow
            for (const id in g) { const o = mineOf(id); if (g[id].s > o.s) { o.s = g[id].s; grew = true; } if (g[id].b > o.b) { o.b = Math.min(o.s, g[id].b); grew = true; } for (const t in g[id].i) if (g[id].i[t] > whole(o.i[t])) { o.i[t] = g[id].i[t]; grew = true; } }
            if (grew) X.writeSave(); void p; }
          if (ok && myValue() > 0 && (!mine || whole(mine.value) < myValue())) post();   // a gift made while the board could not be reached is sent now
        } } catch (e) { console.error(e); }
      loaded = loaded || ok; lastOk = ok; loadedAt = performance.now(); stale = false; busy = null; calc(); sync(); if (ok) settle(); X.emit('proj', 'rows', null);
      if (panelOn() && X.rerender) X.rerender();
      return T; })();
    return busy; }
  const panelOn = () => { const p = document.getElementById('panel'); return !!(p && p.classList.contains('on') && X.cur && (X.cur.tab === 'pjnow' || X.cur.tab === 'pjbuilt' || X.cur.tab === 'proj')); };

  /* ---------- giving ---------- */
  /* give(id, { shells }) or give(id, { thing, n, gold }) -> what was really given. Never more than the project still needs;
     a golden fish only when the caller says so (the panel asks first) and there is no plain one; the smallest fish goes first. */
  function give(id, o) { const r = row(id), cur = currentRow(); if (!r || !cur || cur.id !== id || !o || !welcomed()) return 0; calc(); const t = T[id], mine = mineOf(id); let n = 0, what = '';
    if (o.shells != null) { n = Math.min(whole(o.shells), t.pot - t.shells); if (!n || !X.wallet || !X.wallet.canPay(n)) return 0;
      if (!(o.btn ? X.wallet.pay(n, 'proj', o.btn) : X.wallet.spend(n, 'proj'))) return 0; mine.s += n; P().last = { id, n, t: Date.now() }; what = `🐚 ${num(n)}`; }
    else if (o.thing) { const th = String(o.thing), li = r.gather.findIndex((l, i) => l.ids.includes(th) && t.lines[i] < l.n); if (li < 0) return 0; const room = r.gather[li].n - t.lines[li]; let want = Math.min(Math.max(1, whole(o.n)), room);
      if (isFish(th)) { const plain = save.bag.map((it, i) => ({ it, i })).filter(q => q.it.f === th && !q.it.g).sort((a, b) => (a.it.cm || 0) - (b.it.cm || 0)).slice(0, want);
        if (plain.length) { for (const i of plain.map(q => q.i).sort((a, b) => b - a)) save.bag.splice(i, 1); n = plain.length; }
        else if (o.gold) { const i = save.bag.findIndex(it => it.f === th); if (i >= 0) { save.bag.splice(i, 1); n = 1; } } }
      else if (isFind(th)) { n = Math.min(want, whole(save.pack[th])); if (n) { save.pack[th] -= n; if (save.pack[th] <= 0) delete save.pack[th]; } }
      if (!n) return 0; mine.i[th] = whole(mine.i[th]) + n; what = `${n} ${nameOf(th)}`; }
    else return 0;
    X.writeSave(true); try { X.AU.sfx(o.shells != null ? 'coin' : 'chime'); } catch (e) {}
    calc(); const fresh = sync(true), fin = fresh.includes(id), last = o.shells != null ? { shells: n } : { thing: String(o.thing), n }; post(); X.emit('proj', 'gave', id);
    /* family on the island hear at once what I have now given to this project, so their panel is never seconds behind */
    if (X.NET && X.NET.count && X.NET.count() > 0) try { const m = mineOf(id); X.NET.event('proj', { id, done: fin ? 1 : 0, g: { s: m.s, b: m.b, i: Object.assign({}, m.i) }, last: lastOf(P().last) }); } catch (e) {}
    if (fin) finished(id, last); else { if (!o.quiet) X.toast(`Thank you! ${what} for the ${r.name}.`, 2600);
      /* full only together with what a family member said live a moment ago: the board decides, then the ribbon */
      if (T[id] && T[id].full) setTimeout(() => refresh(true).then(() => { if (isDone(id) && !P().sent.includes(id)) finished(id, last); }), 1800); }
    return n; }
  /* The panel's way in. The family's board is read again first, so only what the pot (or the list) still lacks is taken;
     if it filled meanwhile nothing is taken, and the giver is told so. */
  async function giveFresh(id, o, rerender) { if (going) return 0; going = true; let n = 0;
    try { if (window.ONLINE && ONLINE.projRows) try { await refresh(true); } catch (e) {}
      save = X.save; calc(); const r = row(id), cur = currentRow(), t = T[id];
      if (!r || !cur || cur.id !== id || !t) { X.toast(r ? `The ${r.name} got everything it needed while you were reaching for your gift, so nothing was taken. Thank you all the same!` : 'Nothing was taken.', 5200); }
      else if (o.shells != null) { const left = t.pot - t.shells, want = whole(o.shells);
        if (left <= 0) X.toast(`The pot for the ${r.name} filled up while you were reaching for your shells, so nothing was taken. Thank you all the same!`, 5200);
        else { n = give(id, { shells: Math.min(want, left), quiet: want > left }); if (n && want > left) X.toast(`Thank you! The pot for the ${r.name} only needed 🐚 ${num(n)} more, so that is all that was taken.`, 5200); } }
      else { const th = String(o.thing); if (!r.gather.some((l, i) => l.ids.includes(th) && t.lines[i] < l.n)) X.toast(`The ${r.name} has all of those it needs now, so yours stays with you. Thank you all the same!`, 5200); else n = give(id, o); }
    } catch (e) { console.error(e); } going = false;
    if (rerender && panelOn()) rerender(); return n; }
  /* my gift finished it: one feed post, the ribbon at once */
  function finished(id, last) { const p = P(), r = row(id);
    /* Two gifts can finish a project at the same moment, each on its own device. So the post waits a short random moment, the
       board is read again, and I stay quiet if someone whose player id sorts before mine also finished it (they said so live, or
       the board shows the project full without my last gift). The hub has no "post once" of its own, so this is as sure as it gets. */
    if (!p.sent.includes(id)) { p.sent.push(id); X.writeSave(true);
      setTimeout(async () => { try { await refresh(true); } catch (e) {}
        try { const me = String(myId()), first = a => a.some(u => String(u) < me); if (first(doneBy[id] || [])) return;
          if (last && T[id]) { const t = T[id], oth = t.by.filter(b => !b.me), mine = t.by.find(b => b.me) || { s: 0, things: {} }, sh = oth.reduce((a, b) => a + b.s, 0) + t.fund + mine.s - (last.shells || 0);
            const linesOk = r.gather.every(l => l.ids.reduce((a, th) => a + oth.reduce((c, b) => c + whole(b.things[th]), 0) + whole(mine.things[th]) - (last.thing === th ? last.n : 0), 0) >= l.n);
            if (sh >= t.pot && linesOk && first(oth.map(b => b.user_id))) return; }
          if (window.ONLINE && ONLINE.event) ONLINE.event('projDone', { name: r.name }); } catch (e) { console.error(e); } }, 900 + Math.random() * 1800); }
    const pn = document.getElementById('panel'); if (pn) pn.classList.remove('on'); setTimeout(() => celebrate(id), 350); }

  /* ---------- keepsakes ---------- */
  const gaveTo = id => { const o = P().g[id]; if (o && (whole(o.s) - whole(o.b) > 0 || Object.keys(o.i || {}).some(t => whole(o.i[t])))) return true; return !!(T[id] && T[id].fund > 0 && oldFund() > 0); };
  const canClaim = id => isDone(id) && !P().got.includes(id) && gaveTo(id);
  function claim(id) { calc(); if (!canClaim(id)) return false; const r = row(id), p = P(); p.got.push(id); let got = '';
    const d = window.NN_DECORINFO && NN_DECORINFO.byId[r.keep]; if (d && X.giveDecor) { X.giveDecor(r.keep, 1, true); got = d.name; }
    const by = T[id] ? T[id].by : [], worth = b => b.s + b.tn * E.PROJ_THING, best = by.reduce((m, b) => Math.max(m, worth(b)), 0), top = best > 0 && by.some(b => b.me && worth(b) >= best); let title = '';   /* the title goes to the biggest giver alone; givers who tie share it */
    if (r.title && top && window.NNProgress && NNProgress.giveTitle && NNProgress.TITLES && NNProgress.TITLES[r.title]) { if (NNProgress.giveTitle(r.title, true)) title = NNProgress.TITLES[r.title]; }
    X.writeSave(true); try { X.AU.sfx('rare'); } catch (e) {} confetti(26);
    X.toast(got ? `🎁 A keepsake for your nook: ${got}!${title ? ` And a title: “${title}”.` : ''}` : `🎀 Thank you for helping build the ${r.name}!`, 4600); X.emit('proj', 'claimed', id); return true; }

  /* ---------- words ---------- */
  const join = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
  function whereOf(l) { let s = l.where || ''; if (l.ids.length === 1) { const id = l.ids[0]; let h = '';
      try { if (isFind(id) && window.NNFinds && NNFinds.homeOf) { const t = NNFinds.homeOf(id); if (t && /^only /.test(t)) h = 'Look ' + t + '.'; } else if (isFish(id) && X.fishHome) { const t = X.fishHome(id, true); if (t) h = 'Home water: ' + t + '.'; } } catch (e) {}
      if (h) s += (s ? ' ' : '') + h; }
    return s; }
  function stillNeeded(id) { const r = row(id), t = T[id], out = []; r.gather.forEach((l, i) => { const m = l.n - t.lines[i]; if (m > 0) out.push(`${m} ${l.name}`); }); return out; }
  const names = id => { const t = T[id], a = t ? t.by.map(b => b.me ? 'you' : b.name) : []; if (t && t.fund > 0) a.push('the old Island Fund jar'); if (!a.length && gaveTo(id)) a.push('you'); return a; };
  function giftText(id, b) { const r = row(id), parts = []; if (b.s) parts.push('🐚 ' + num(b.s)); for (const l of r.gather) for (const t of l.ids) if (b.things[t]) parts.push(`${b.things[t]} ${nameOf(t)}`); return parts.join(' · '); }

  /* what a project brings, said honestly: what is in the game today and what the builders still owe */
  function bringsHTML(r, done) { const o = opensOf(r); if (!o.length) return ''; const now = o.filter(q => q.live), later = o.filter(q => !q.live);
    return '<ul class="pjBrings" style="margin:6px 0 2px;padding-left:1.2em;text-align:left">' + now.map(q => `<li>✅ ${esc(q.name)}${done ? ': here now' : ': as soon as it is funded'}</li>`).join('') + later.map(q => `<li>⏳ ${esc(q.name)}: coming when the builders finish. ${done ? 'It is yours automatically, nothing more to pay.' : 'Everyone who funded it gets it automatically then.'}</li>`).join('') + '</ul>'; }
  function bringsText(r) { const o = opensOf(r), now = o.filter(q => q.live).map(q => q.name), later = o.filter(q => !q.live).map(q => q.name); return (now.length ? `Here now: ${join(now)}.` : '') + (now.length && later.length ? '\n' : '') + (later.length ? `Still to come, automatically: ${join(later)}.` : ''); }
  /* the title goes to the single biggest giver (givers who tie share it) */
  function titleHolders(id) { const by = T[id] ? T[id].by : [], worth = b => b.s + b.tn * E.PROJ_THING, best = by.reduce((m, b) => Math.max(m, worth(b)), 0); return best > 0 ? by.filter(b => worth(b) >= best) : []; }
  const titleName = r => (r.title && window.NNProgress && NNProgress.TITLES && NNProgress.TITLES[r.title]) || '';

  /* ---------- the panel ---------- */
  function pic(id) { return known(id) ? (isFish(id) ? X.portraitTag(id, 64) : X.findTag(id, 48)) : '<div class="pjQ">?</div>'; }
  function potHTML(r, t, can) { const left = t.pot - t.shells, pct = Math.round(t.shells / t.pot * 100); let h = `<div class="pjPot"><div class="prog pjBar${left ? '' : ' full'}"><i style="width:${pct}%"></i><b>🐚 ${num(t.shells)} of ${num(t.pot)}${left ? '' : ' · full!'}</b></div>`;
    const jar = t.fund > 0 ? `<p class="small pjNote2">🏺 ${num(t.fund)} of this came from the old Island Fund jar. Nothing the family gave was lost.</p>` : '';
    if (can && left > 0 && X.wallet) { const opts = E.PROJ_GIVE.filter(n => n < left), funds = X.wallet.funds ? X.wallet.funds() : save.shells, low = Math.min(left, opts.length ? opts[0] : left);
      h += '<div class="pjGive">' + (funds < low && funds >= 50 ? `<button class="btn p" data-pjs="${Math.floor(funds / 50) * 50}">Give what I have <br>${X.wallet.label(Math.floor(funds / 50) * 50)}</button>` : '') +
        opts.map(n => `<button class="btn" data-pjs="${n}" ${X.wallet.canPay(n) ? '' : 'disabled'}>Give <br>${X.wallet.label(n)}</button>`).join('') +
        `<button class="btn p" data-pjs="${left}" ${X.wallet.canPay(left) ? '' : 'disabled'}><span class="pjLong">All it still needs</span><span class="pjShort">The rest</span> <br>${X.wallet.label(left)}</button></div>`; }
    return h + jar + '</div>'; }
  function lineHTML(r, t, l, i, can) { const have = t.lines[i], done = have >= l.n, room = l.n - have; let carry = '';
    if (!done && X.inStore && !l.ids.some(carried)) { const st = l.ids.reduce((a, id) => a + (known(id) ? X.inStore(id) : 0), 0); if (st) carry += `<div class="pjCarry"><span>\ud83d\udce6 You have ${st} in your storage at home. Fetch ${st > 1 ? 'them' : 'it'} to give.</span></div>`; }
    if (!done) for (const id of l.ids) { const c = carried(id); if (!c) continue; const pl = plainCarried(id), k = Math.min(pl, room);
      carry += `<div class="pjCarry"><span>You carry ${c}${l.ids.length > 1 ? ' ' + esc(nameOf(id)) : ''}${isFish(id) && !pl ? ' (golden)' : isFish(id) && pl < c ? ` (${c - pl} golden)` : ''}</span>` + (can ? (pl ? `<button class="btn p" data-pjt="${id}" data-pjn="1">Give 1</button>${k > 1 ? `<button class="btn" data-pjt="${id}" data-pjn="${k}">Give ${k}</button>` : ''}` : `<button class="btn" data-pjt="${id}" data-pjgold="1">Give 1</button>`) : '') + '</div>'; }
    return `<div class="row pjLine${done ? ' done' : ''}">${pic(l.ids[0])}<div class="grow"><b>${esc(l.name)} <span class="pjN">${done ? '✓ ' : ''}${have} / ${l.n}</span></b><div class="pjMeter"><i style="width:${Math.round(have / l.n * 100)}%"></i></div>${done ? '' : `<small>${esc(whereOf(l))}</small>`}${!done && X.wikiBtn ? X.wikiBtn('thing', (l.ids.find(known) || l.ids[0])) : ''}${carry}</div></div>`; }
  function pencilHTML(nx) { return nx ? `<div class="pjNext"><span>Next, in pencil</span><b>${esc(nx.name)}</b><small>${esc(nx.what)}</small></div>` : ''; }
  function nowHTML(can) { save = X.save; calc(); const cur = currentRow(); if (stale || performance.now() - loadedAt > REFRESH_MS) setTimeout(() => refresh(true), 0);
    if (!cur) { const wait = ROWS().filter(r => !ready(r)); return `<div class="pj"><div class="pjHead"><div class="pjName">Every project is ${wait.length ? 'funded' : 'built'}</div><p>${wait.length ? `The family has paid for every project on the list. The builders are still on their way for ${esc(join(wait.map(r => 'the ' + r.name)))}; what each one brings is listed under Finished.` : 'The bridge, the lift and all the rest stand because the family built them together.'} Thank you, all of you.</p></div></div>`; }
    const t = T[cur.id], plan = !ready(cur), mine = P().g[cur.id], mt = mine ? Object.keys(mine.i || {}).reduce((a, k) => a + whole(mine.i[k]), 0) : 0;
    let h = `<div class="pj"><div class="pjHead"><div class="pjName">${esc(cur.name)}${plan ? ' <span class="tag2 pjTag">builders to follow</span>' : ''}</div><p>${esc(cur.what)}</p></div>`;
    if (plan) h += `<div class="pjPlan">✏️ The family can fund this one now. The moment the pot and the list are full the ribbon is cut, keepsakes are handed out and the next project opens. The building itself follows when the builders arrive:${bringsHTML(cur, false)}</div>`;
    if (!can) h += '<p class="small pjNote2">Shells and things go to Mayor Quill, just inside the Town Hall.</p>';
    h += potHTML(cur, t, can) + '<div class="sec">Things to gather</div><div class="pjList">' + cur.gather.map((l, i) => lineHTML(cur, t, l, i, can)).join('') + '</div>';
    { const tn = titleName(cur); if (tn) h += `<p class="small pjNote2">🎁 Everyone who gives gets the keepsake. The title “${esc(tn)}” goes to whoever gives the most (a tie shares it).</p>`; }
    if (mine && (whole(mine.s) - whole(mine.b) > 0 || mt)) h += `<p class="small pjMine">You have given ${[whole(mine.s) - whole(mine.b) > 0 ? '🐚 ' + num(mine.s - whole(mine.b)) : '', mt ? `${mt} thing${mt > 1 ? 's' : ''}` : ''].filter(Boolean).join(' and ')} to this project. Thank you.</p>`;
    if (!loaded && window.ONLINE) h += '<p class="small dim">The family\u2019s gifts are still being counted. These are yours so far.</p>';
    return h + pencilHTML(nextRow()) + '</div>'; }
  function builtHTML() { save = X.save; calc(); const done = ROWS().filter(r => isDone(r.id)); if (stale) setTimeout(() => refresh(true), 0);
    if (!done.length) return '<div class="pj"><div class="pjEmpty">🪧<br>Nothing finished yet.<br><small>The first plaque will hang here, with the name of everyone who helped.</small></div></div>';
    return '<div class="pj">' + done.slice().reverse().map(r => { const t = T[r.id], got = P().got.includes(r.id), d = window.NN_DECORINFO && NN_DECORINFO.byId[r.keep];
      let by = t.by.map(b => `<li><b>${b.me ? 'You' : esc(b.name)}</b><span>${esc(giftText(r.id, b))}</span></li>`).join('');
      if (t.fund > 0) by += `<li><b>The old Island Fund jar</b><span>🐚 ${num(t.fund)}</span></li>`;
      if (!by) by = '<li><span>The family\u2019s names appear here when the island can be reached.</span></li>';
      const keep = canClaim(r.id) ? `<button class="btn p pjClaim" data-pjclaim="${r.id}">🎁 Take your keepsake${d ? ': ' + esc(d.name) : ''}</button>` : got ? `<p class="small pjKept">🎁 Your keepsake${d ? ', the ' + esc(d.name) + ',' : ''} is with your nook things, ready to place.</p>` : '';
      const tn = titleName(r), th = titleHolders(r.id), tl = tn ? `<p class="small pjKept">🏷️ The title “${esc(tn)}” goes to whoever gave the most${th.length ? ': ' + esc(join(th.map(b => b.me ? 'you' : b.name))) : ''}${th.length > 1 ? ', who tied' : ''}.</p>` : '';
      const rd = ready(r), br = rd && opensOf(r).every(q => q.live) ? '' : `<div class="small pjKept">${rd ? '' : '🚧 The builders are on their way. '}What it brings:${bringsHTML(r, true)}</div>`;
      return `<div class="pjPlaque"><div class="pjPlName">${esc(r.name)}</div><div class="pjPlSub">${rd ? 'Built' : 'Funded'} by the family · ${esc(r.party || 'a happy day')}</div><ol class="pjBy">${by}</ol>${br}${tl}${keep}</div>`; }).join('') + '</div>'; }
  function click(e, rerender) { const b = e.target.closest('button'); if (!b) return; const d = b.dataset, cur = currentRow();
    if (d.pjclaim) { if (claim(d.pjclaim)) rerender(); return; }
    if (!cur || mode !== 'hall') return;
    if (going) return;
    if (d.pjs) { const n = whole(+d.pjs), fs = X.wallet && X.wallet.fromSavings ? X.wallet.fromSavings(n) : 0; if (!n || !X.wallet || !X.wallet.canPay(n)) return;
      if (fs > 0 && !X.sure(b, `Pay 🐚 ${num(fs)} from savings?`)) return;   /* asked before the board is read, because reading it redraws the panel */
      b.disabled = true; giveFresh(cur.id, { shells: n }, rerender); return; }
    if (d.pjt) { if (d.pjgold && !X.sure(b, 'Give your golden one?')) return; b.disabled = true; giveFresh(cur.id, { thing: d.pjt, n: +d.pjn || 1, gold: !!d.pjgold }, rerender); } }
  function openPanel(m, tab) { if (!welcomed()) return false; if (ribbon) return true; mode = m; save = X.save; calc(); sync(); const wait = pendingMoment(); if (wait) { celebrate(wait); return true; }
    const unclaimed = ROWS().some(r => canClaim(r.id));
    X.openPanel(m === 'hall' ? 'Family projects' : 'Project Board', [['pjnow', 'Under way'], ['pjbuilt', 'Finished' + (unclaimed ? ' 🎁' : '')]], tab || (unclaimed && m !== 'hall' ? 'pjbuilt' : 'pjnow'), k => k === 'pjbuilt' ? builtHTML() : nowHTML(m === 'hall'), click);
    refresh(stale || performance.now() - loadedAt > 20000); return true; }

  /* ---------- signs ---------- */
  function readPlot(key) { if (!welcomed()) return null; const r = ROWS().find(q => q.plot === key); if (!r) return null; calc(); const cur = currentRow(), nx = nextRow();
    if (isDone(r.id)) { const a = names(r.id), rd = ready(r), bt = rd && opensOf(r).every(q => q.live) ? '' : '\n' + bringsText(r); return { title: r.name, text: `${rd ? 'Built' : 'Funded'} by the family${a.length ? ': ' + join(a) : ''}.${rd ? '' : '\nThe builders are on their way.'}\n${r.what}${bt}`, buttons: canClaim(r.id) ? [{ t: 'OK' }, { t: 'My keepsake', p: true, go: () => openPanel('board', 'pjbuilt') }] : null }; }
    if (cur && cur.id === r.id) { const t = T[r.id], need = stillNeeded(r.id), left = t.pot - t.shells;
      return { title: r.name, text: `The family is ${ready(r) ? 'building' : 'gathering for'} this now.${ready(r) ? '' : ' Once it is funded the builders set off.'}\nPot: 🐚 ${num(t.shells)} of ${num(t.pot)}${left ? '' : ' (full)'}.\n${need.length ? 'Still to gather: ' + join(need) + '.' : 'Every thing on the list is here.'}\nGifts go to Mayor Quill at the Town Hall.` }; }
    if (nx && nx.id === r.id) return { title: r.name, text: `Pencilled in: the family\u2019s next project, after the ${cur.name}.\n${r.what}` };
    return { title: r.name, text: `A family project for one day.\n${r.what}` }; }

  /* ---------- Mayor Quill ---------- */
  function quill() { if (!welcomed()) return null; save = X.save; calc(); sync(); const cur = currentRow(), B = [{ t: 'Family projects', p: true, go: () => openPanel('hall') }]; let line = '';
    if (pendingMoment()) line = 'There you are! I have been keeping the scissors warm. Come and see what the family has built.';
    else if (!cur) line = ROWS().some(r => !ready(r)) ? 'Every project on my list is paid for, down to the last shell. The builders have a great deal of hammering ahead of them. Thank you, truly, all of you.' : 'Every project on my list is built. I have had to buy a new list. Thank you, truly, all of you.';
    else { const t = T[cur.id], carry = []; cur.gather.forEach((l, i) => { if (t.lines[i] < l.n) for (const id of l.ids) if (plainCarried(id)) carry.push(nameOf(id)); });
      const pick = Math.floor(Math.random() * 3);
      if (carry.length) line = `Oh! Is that ${/^[aeiou]/i.test(carry[0]) ? 'an' : 'a'} ${carry[0]} you are carrying? The ${cur.name} could use it, if you can spare it.`;
      else if (t.full) line = `The ${cur.name} has everything it needs!`;
      else if (pick === 0) line = `The family is building the ${cur.name}. The pot holds ${num(t.shells)} of ${num(t.pot)} shells. Every little helps, and nothing is hurried.`;
      else if (pick === 1) { const need = stillNeeded(cur.id); if (need.length) line = `For the ${cur.name} we are still looking for ${join(need.slice(0, 2))}. No rush at all. They turn up.`; }
      else if (!ready(cur)) line = `The ${cur.name} is the family\u2019s project now. Fund it and I cut the ribbon that very day; the builders follow with their hammers as soon as they can.`; }
    return { line, buttons: B }; }

  /* ---------- the ribbon moment ---------- */
  const pendingMoment = () => { const p = P(); return p.done.find(id => !p.seen.includes(id) && row(id)) || null; };
  function confetti(n) { const box = document.createElement('div'); box.className = 'pjConfetti'; const cols = ['#ffd24a', '#ff8a6a', '#7ad0f0', '#9ae07a', '#f0a0e0', '#fff3c8'];
    for (let i = 0; i < (n || 40); i++) { const s = document.createElement('i'); s.style.left = Math.random() * 100 + '%'; s.style.background = cols[i % cols.length]; s.style.animationDelay = (Math.random() * .9).toFixed(2) + 's'; s.style.transform = `rotate(${Math.floor(Math.random() * 360)}deg)`; box.appendChild(s); }
    document.body.appendChild(box); setTimeout(() => box.remove(), 3800); }
  function celebrate(id) { const r = row(id), p = P(); if (!r || ribbon) return; if (!p.seen.includes(id)) { p.seen.push(id); X.writeSave(true); }
    if (X.closeDialog) X.closeDialog(); if (G.fish && X.stopFishing) try { X.stopFishing(true); } catch (e) {}
    calc(); const a = names(id), keep = canClaim(id), d = window.NN_DECORINFO && NN_DECORINFO.byId[r.keep];
    try { localStorage.setItem(FW_KEY, String(Date.now() + (X.DAY_MS || 2.04e7))); } catch (e) {}
    const el = ribbon = document.createElement('div'); el.className = 'ov on'; el.id = 'pjRibbon';
    el.innerHTML = `<div class="pjCard"><div class="pjBand"><i></i><i></i><u>✂️</u></div><div class="pjWho">Mayor Quill</div><div class="pjBig">${esc(r.name)}</div><div class="pjOpen">${ready(r) ? 'is open!' : 'is funded!'} It is ${esc(r.party || 'a happy day')}.</div>
      <p>${esc(r.what)}</p>${ready(r) && opensOf(r).every(q => q.live) ? '' : `<div class="small">${ready(r) ? '' : 'Every shell and every thing it needed is here, and the builders are on their way. '}What it brings:${bringsHTML(r, true)}</div>`}${a.length ? `<p class="pjBuilt">${ready(r) ? 'Built' : 'Funded'} by ${esc(join(a))}.</p>` : ''}<p class="small">Fireworks over the plaza tonight, if the sky is clear.${keep ? ` Your keepsake${d ? ', the ' + esc(d.name) + ',' : ''} is waiting at the Project Board.` : ''}</p>
      <div class="btns"><button class="btn p" data-pjok>Hooray!</button></div></div>`;
    el.addEventListener('click', e => { if (e.target.closest('[data-pjok]')) { el.remove(); ribbon = null; } });
    document.body.appendChild(el); try { X.AU.sfx('rare'); } catch (e) {} setTimeout(() => confetti(46), 700); if (X.buzz) try { X.buzz(40); } catch (e) {} }
  function nearSomething() { const W = X.Wd, S = W && W.SPOTS, p = P(), B = window.NNBuildings, pts = []; if (!S) return false;
    if (S.projectBoard) pts.push(S.projectBoard); if (S.hall) pts.push(S.hall);
    for (const id of p.done) { if (p.seen.includes(id)) continue; const r = row(id); if (!r) continue; const q = B && B.POINTS && B.POINTS.find(o => o.k === 'plot' && o.id === r.plot); if (q) pts.push(q); else if (S.plots && S.plots[r.plot]) pts.push(S.plots[r.plot]); }
    for (const q of pts) if (Math.abs(q.x - G.px) < NEAR && Math.hypot(q.x - G.px, q.z - G.pz) < NEAR) return true; return false; }
  function update(dt) { tick += dt; if (tick < .5) return; tick = 0; save = X.save; if (!G.started) return;
    /* fireworks on the night of a celebration: the plaza's own rockets, shown for one island day whatever the plaza level */
    const W = X.Wd, fg = W && W.fireworks && W.fireworks[0] && W.fireworks[0].parent;
    if (fg) { let until = 0; try { until = +localStorage.getItem(FW_KEY) || 0; } catch (e) {} if (until > Date.now()) { fwOn = true; if (!fg.visible) fg.visible = true; } else if (fwOn) { fwOn = false; fg.visible = (W.townLevel || 0) >= 6; } }
    if (ribbon || !welcomed() || G.area !== 'island' || G.fish || !pendingMoment()) return;
    if (X.uiOpen && X.uiOpen()) return; if (nearSomething()) celebrate(pendingMoment()); }

  /* ---------- for the rest of the game ---------- */
  function current() { if (!X) return null; save = X.save; calc(); const r = currentRow(); if (!r) return null; const t = T[r.id], mine = P().g[r.id] || { i: {} };
    return { id: r.id, row: r, pot: t.pot, shells: t.shells, planned: false, later: !ready(r), full: t.full,   /* planned stays false: a project under way can always be given to (later = its building is not drawn yet) */
      lines: r.gather.map((l, i) => ({ n: l.n, have: t.lines[i], mine: l.ids.reduce((a, id) => a + whole((mine.i || {})[id]), 0), carry: l.ids.reduce((a, id) => a + carried(id), 0), ids: l.ids.slice(), name: l.name, where: l.where })) }; }
  function totals(id) { if (!X || !row(id)) return null; save = X.save; calc(); const t = T[id]; return { pot: t.pot, shells: t.shells, lines: t.lines.slice(), items: Object.assign({}, t.items), fund: t.fund, by: t.by.map(b => ({ user_id: b.user_id, name: b.name, me: b.me, s: b.s, things: Object.assign({}, b.things) })) }; }
  function merge(out, a, b) { const pa = (a && a.proj) || {}, pb = (b && b.proj) || {}; if (!out.proj) return; for (const k of ['seen', 'sent']) out.proj[k] = [...new Set([...(Array.isArray(pa[k]) ? pa[k] : []), ...(Array.isArray(pb[k]) ? pb[k] : [])])];
    /* shells that came back from an over-full pot are remembered on both sides (the larger number), and the newest gift's time */
    const og = out.proj.g; if (og && typeof og === 'object') for (const id in og) { const k = Math.max(whole(pa.g && pa.g[id] && pa.g[id].b), whole(pb.g && pb.g[id] && pb.g[id].b)); if (k) og[id].b = Math.min(whole(og[id].s), k); }
    const la = lastOf(pa.last), lb = lastOf(pb.last), l = la && lb ? (la.t >= lb.t ? la : lb) : la || lb; if (l) out.proj.last = l; else delete out.proj.last; }

    /* the Old Lift, once built: stand on the platform and ride (world.js does the ride itself) */
  function liftHook(X) { X.hooks.interact.push(() => { const W = X.Wd, G = X.G, L = W && W.liftAt && G.area === 'island' ? W.liftAt(G.px, G.pz) : null;
    return L ? { label: L.label, go: () => W.liftRide(L.dir, () => { try { X.AU.sfx('door'); } catch (e) {} }) } : null; }); }
window.NNProjects = {
    current, next: () => (X ? nextRow() : null), totals, built: id => !!(X && isDone(id)), give, given: () => (X ? given() : 0), famGiven: () => (X ? (calc(), famGiven()) : 0),
    refresh: () => refresh(true), has: key => !!(X && has(key)), rewards: id => (X && row(id) ? opensOf(row(id)) : []), funded: id => !!(X && isDone(id) && !ready(row(id))), open: () => openPanel('hall'), openBoard: () => openPanel('board'), readPlot, claim, canClaim: id => !!(X && canClaim(id)), merge,
    init(x) { X = x; G = X.G; save = X.save; E = window.NN_ECON; if (!E || !E.PROJECTS) return; P(); calc(); sync(true);
      if (window.NNBuildings && NNBuildings.setTalk) NNBuildings.setTalk('hall', quill);
      X.boardTabs.unshift({ k: 'proj', n: 'Projects', render: () => { mode = 'board'; return nowHTML(false); }, click });
      X.hooks.update.push(update); liftHook(X);
      X.on('ready', () => { save = X.save; P(); told = {}; calc(); sync(true); refresh(true); });
      X.on('net', (kind, p, d, name) => { if (kind !== 'proj' || !d || typeof d !== 'object') return; stale = true; const r = row(String(d.id));
        if (r && p && p.id != null && d.g && typeof d.g === 'object') { liveG[p.id] = { uid: p.id, name: String(name || 'Family').slice(0, 24), g: { [r.id]: d.g }, last: d.last, at: Date.now() }; calc(); if (panelOn() && !going && X.rerender) X.rerender(); } if (d.done && r && p != null) (doneBy[r.id] = doneBy[r.id] || []).push(p && p.id != null ? p.id : p); if (d.done && r && X.news) X.news(`🎀 ${name} finished the ${r.name} for the family!`, 5200); setTimeout(() => refresh(true), d.done ? 1500 : 2500); });
    },
    dbg: cmd => { if (cmd === 'forget') { rows = []; funds = []; loaded = false; stale = true; told = {}; } return ({ T: calc(), F, rows, funds, loaded, done: P().done.slice(), seen: P().seen.slice(), got: P().got.slice(), told: Object.assign({}, told) }); }
  };
})();
