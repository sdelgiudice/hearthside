'use strict';
/* ============ Nibble Nook · family projects: giving at the Town Hall, plaques, celebrations ============
   One project is under way at a time, in the order of NN_ECON.PROJECTS; the next one is shown in pencil.

   Where the numbers come from (no server changes, and everyone works it out the same way, so everyone agrees):
     my own gifts        save.proj.g = { projectId: { s: shells, i: { thingId: n } } }
     everyone else's     their row on the hidden board `proj` (meta g, the same shape; g._fund.s = their old Island Fund gifts)
     the old Island Fund my save.fund.n, plus the others' numbers (from their proj row, else their row on board `fund`).
                         Those shells pour into the shell pots in order from the first project, filling only what gifts
                         have not filled. Gather lists always need real things.
   A project is done when its pot and every line are full AND its piece of the island exists (the row's `built` flag, or
   `ready`). Until then a full project waits, kindly: "the builders are drawing up plans". Done projects are remembered in
   save.proj.done, so a finished bridge never disappears when the board cannot be read (offline, standalone).

   Save: save.proj = { v, g, done, got (keepsakes claimed), seen (ribbon moments watched), sent (feed posts made) }.
   Cost per frame: one timer; twice a second a handful of distance checks, and only while a ribbon moment is waiting.
   No island coordinates live here: places come from NNWorld.SPOTS and NNBuildings.POINTS. */
(function () {
  let X = null, G = null, save = null, E = null;
  let rows = [], funds = [], loaded = false, busy = null, loadedAt = 0, stale = true;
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
  const mineOf = id => { const p = P(); let o = p.g[id]; if (!o || typeof o !== 'object') o = p.g[id] = { s: 0, i: {} }; if (!o.i || typeof o.i !== 'object') o.i = {}; o.s = whole(o.s); return o; };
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
    for (const r of ROWS()) { const v = g[r.id]; if (!v || typeof v !== 'object') continue; const o = { s: Math.min(E.pot(r.id), whole(v.s)), i: {} };
      for (const l of r.gather) for (const t of l.ids) { const n = Math.min(l.n, whole(v.i && v.i[t])); if (n) o.i[t] = n; }
      if (o.s || Object.keys(o.i).length) out[r.id] = o; }
    return out; }
  function players() { const me = myId(), list = [{ user_id: me, name: 'You', me: true, g: clean(P().g), fund: oldFund() }], by = {};
    for (const r of rows) { if (!r || r.me || r.user_id === me || by[r.user_id]) continue; const f = r.g && r.g._fund; const p = { user_id: r.user_id, name: String(r.name || 'Family').slice(0, 24), me: false, g: clean(r.g), fund: f && typeof f === 'object' ? whole(f.s) : null }; by[r.user_id] = p; list.push(p); }
    for (const f of funds) { if (!f || f.me || f.user_id === me) continue; const p = by[f.user_id];
      if (p) { if (p.fund == null) { let s = 0; for (const id in p.g) s += p.g[id].s; p.fund = Math.max(0, whole(f.n) - s); } }
      else if (whole(f.n)) { const q = { user_id: f.user_id, name: String(f.name || 'Family').slice(0, 24), me: false, g: {}, fund: whole(f.n) }; by[f.user_id] = q; list.push(q); } }
    for (const p of list) if (p.fund == null) p.fund = 0;
    return list; }
  function calc() { const PL = players(); let carry = 0; for (const p of PL) carry += p.fund; F = { total: carry, mine: oldFund(), people: PL };
    T = {};
    for (const r of ROWS()) { const pot = E.pot(r.id), items = {}, by = []; let gifts = 0;
      for (const p of PL) { const v = p.g[r.id]; if (!v) continue; let tn = 0; for (const t in v.i) { items[t] = (items[t] || 0) + v.i[t]; tn += v.i[t]; } gifts += v.s; by.push({ user_id: p.user_id, name: p.name, me: p.me, s: v.s, things: Object.assign({}, v.i), tn }); }
      const pour = Math.min(carry, Math.max(0, pot - gifts)); carry -= pour;
      const lines = r.gather.map(l => { let n = 0; for (const t of l.ids) n += items[t] || 0; return Math.min(l.n, n); });
      by.sort((a, b) => (b.s + b.tn * E.PROJ_THING) - (a.s + a.tn * E.PROJ_THING) || (a.name < b.name ? -1 : 1));
      const shells = Math.min(pot, gifts + pour);
      T[r.id] = { pot, shells, lines, items, by, fund: pour, full: shells >= pot && lines.every((n, i) => n >= r.gather[i].n) }; }
    return T; }
  /* walk the ladder: a full, ready project is done; the first that is not done is the one under way */
  function sync(quiet) { const p = P(), fresh = [];
    for (const r of ROWS()) { if (p.done.includes(r.id)) continue; if (T[r.id] && T[r.id].full && ready(r)) { p.done.push(r.id); fresh.push(r.id); continue; } break; }
    if (fresh.length) { X.writeSave(); for (const id of fresh) { X.emit('proj', 'done', id); if (!quiet && !p.seen.includes(id) && X.news && G.started) X.news(`🎀 The family finished the ${row(id).name}!`, 5200); } }
    tell(); return fresh; }
  /* tell the island which projects stand, and each plot's sign what to say; only when something changed */
  function tell() { const W = X.Wd, B = window.NNBuildings, cur = currentRow(), nx = cur ? nextRow() : null;
    for (const r of ROWS()) { const d = isDone(r.id), st = d ? 'built' : cur && r.id === cur.id ? (ready(r) ? 'now' : 'plan') : 'later', key = st + (W && W.setProject ? 1 : 0) + (B && B.setPlot ? 1 : 0); if (told[r.id] === key) continue; told[r.id] = key;
      try { if (W && W.setProject) W.setProject(r.id, d ? true : (st === 'plan' || st === 'now') ? 'planning' : false); } catch (e) { console.error(e); }
      try { if (B && B.setPlot) B.setPlot(r.plot, st); } catch (e) { console.error(e); } }
    return nx; }
  const currentRow = () => ROWS().find(r => !isDone(r.id)) || null;
  const nextRow = () => { const c = currentRow(), L = ROWS(); return c ? L[L.indexOf(c) + 1] || null : null; };

  /* ---------- reading the board ---------- */
  function myValue() { let v = 0; const g = P().g; for (const id in g) { if (!row(id)) continue; v += whole(g[id].s); for (const t in g[id].i || {}) v += whole(g[id].i[t]) * E.PROJ_THING; } return v; }
  function given() { let s = oldFund(); const g = P().g; for (const id in g) if (row(id)) s += whole(g[id].s); return s; }
  function famGiven() { let s = 0; for (const p of (F.people || players())) { s += p.fund; for (const id in p.g) s += p.g[id].s; } return s; }
  function post() { if (!window.ONLINE || !ONLINE.event) return; const g = JSON.parse(JSON.stringify(clean(P().g))); g._fund = { s: oldFund() };
    try { ONLINE.event('proj', { value: myValue(), g, given: given() }); } catch (e) { console.error(e); } }
  function refresh(force) { if (busy) return busy; if (!X || !X.family) return Promise.resolve(T);
    if (!force && loaded && performance.now() - loadedAt < 4000) return Promise.resolve(T);
    busy = (async () => { let ok = false;
      try { const [a, b] = await Promise.all([X.family.proj(), X.family.fund()]);
        if (Array.isArray(a) && Array.isArray(b) && (a.length || b.length || (window.ONLINE && ONLINE.projRows))) { ok = !!(window.ONLINE && ONLINE.projRows);
          if (a.length || b.length || !loaded) { rows = a; funds = b; }
          const mine = a.find(r => r.me);
          if (mine) { const g = clean(mine.g), p = P(); let grew = false;   // another device of mine gave more than this save knows: gifts only ever grow
            for (const id in g) { const o = mineOf(id); if (g[id].s > o.s) { o.s = g[id].s; grew = true; } for (const t in g[id].i) if (g[id].i[t] > whole(o.i[t])) { o.i[t] = g[id].i[t]; grew = true; } }
            if (grew) X.writeSave(); void p; }
          if (ok && myValue() > 0 && (!mine || whole(mine.value) < myValue())) post();   // a gift made while the board could not be reached is sent now
        } } catch (e) { console.error(e); }
      loaded = loaded || ok; loadedAt = performance.now(); stale = false; busy = null; calc(); sync(); X.emit('proj', 'rows', null);
      if (panelOn() && X.rerender) X.rerender();
      return T; })();
    return busy; }
  const panelOn = () => { const p = document.getElementById('panel'); return !!(p && p.classList.contains('on') && X.cur && (X.cur.tab === 'pjnow' || X.cur.tab === 'pjbuilt' || X.cur.tab === 'proj')); };

  /* ---------- giving ---------- */
  /* give(id, { shells }) or give(id, { thing, n, gold }) -> what was really given. Never more than the project still needs;
     a golden fish only when the caller says so (the panel asks first) and there is no plain one; the smallest fish goes first. */
  function give(id, o) { const r = row(id), cur = currentRow(); if (!r || !cur || cur.id !== id || !o || !welcomed()) return 0; calc(); const t = T[id], mine = mineOf(id); let n = 0, what = '';
    if (o.shells != null) { n = Math.min(whole(o.shells), t.pot - t.shells); if (!n || !X.wallet || !X.wallet.canPay(n)) return 0;
      if (!(o.btn ? X.wallet.pay(n, 'proj', o.btn) : X.wallet.spend(n, 'proj'))) return 0; mine.s += n; what = `🐚 ${num(n)}`; }
    else if (o.thing) { const th = String(o.thing), li = r.gather.findIndex((l, i) => l.ids.includes(th) && t.lines[i] < l.n); if (li < 0) return 0; const room = r.gather[li].n - t.lines[li]; let want = Math.min(Math.max(1, whole(o.n)), room);
      if (isFish(th)) { const plain = save.bag.map((it, i) => ({ it, i })).filter(q => q.it.f === th && !q.it.g).sort((a, b) => (a.it.cm || 0) - (b.it.cm || 0)).slice(0, want);
        if (plain.length) { for (const i of plain.map(q => q.i).sort((a, b) => b - a)) save.bag.splice(i, 1); n = plain.length; }
        else if (o.gold) { const i = save.bag.findIndex(it => it.f === th); if (i >= 0) { save.bag.splice(i, 1); n = 1; } } }
      else if (isFind(th)) { n = Math.min(want, whole(save.pack[th])); if (n) { save.pack[th] -= n; if (save.pack[th] <= 0) delete save.pack[th]; } }
      if (!n) return 0; mine.i[th] = whole(mine.i[th]) + n; what = `${n} ${nameOf(th)}`; }
    else return 0;
    X.writeSave(true); try { X.AU.sfx(o.shells != null ? 'coin' : 'chime'); } catch (e) {}
    calc(); const fresh = sync(true); post(); X.emit('proj', 'gave', id);
    if (X.NET && X.NET.count && X.NET.count() > 0) try { X.NET.event('proj', { id, done: fresh.includes(id) ? 1 : 0 }); } catch (e) {}
    if (fresh.includes(id)) finished(id, o.shells != null ? { shells: n } : { thing: String(o.thing), n }); else if (!o.quiet) X.toast(`Thank you! ${what} for the ${r.name}.`, 2600);
    return n; }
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
  const gaveTo = id => { const o = P().g[id]; if (o && (whole(o.s) || Object.keys(o.i || {}).some(t => whole(o.i[t])))) return true; return !!(T[id] && T[id].fund > 0 && oldFund() > 0); };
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
    if (!done) for (const id of l.ids) { const c = carried(id); if (!c) continue; const pl = plainCarried(id), k = Math.min(pl, room);
      carry += `<div class="pjCarry"><span>You carry ${c}${l.ids.length > 1 ? ' ' + esc(nameOf(id)) : ''}${isFish(id) && !pl ? ' (golden)' : isFish(id) && pl < c ? ` (${c - pl} golden)` : ''}</span>` + (can ? (pl ? `<button class="btn p" data-pjt="${id}" data-pjn="1">Give 1</button>${k > 1 ? `<button class="btn" data-pjt="${id}" data-pjn="${k}">Give ${k}</button>` : ''}` : `<button class="btn" data-pjt="${id}" data-pjgold="1">Give 1</button>`) : '') + '</div>'; }
    return `<div class="row pjLine${done ? ' done' : ''}">${pic(l.ids[0])}<div class="grow"><b>${esc(l.name)} <span class="pjN">${done ? '✓ ' : ''}${have} / ${l.n}</span></b><div class="pjMeter"><i style="width:${Math.round(have / l.n * 100)}%"></i></div>${done ? '' : `<small>${esc(whereOf(l))}</small>`}${!done && X.wikiBtn ? X.wikiBtn('thing', (l.ids.find(known) || l.ids[0])) : ''}${carry}</div></div>`; }
  function pencilHTML(nx) { return nx ? `<div class="pjNext"><span>Next, in pencil</span><b>${esc(nx.name)}</b><small>${esc(nx.what)}</small></div>` : ''; }
  function nowHTML(can) { save = X.save; calc(); const cur = currentRow(); if (stale || performance.now() - loadedAt > REFRESH_MS) setTimeout(() => refresh(true), 0);
    if (!cur) return `<div class="pj"><div class="pjHead"><div class="pjName">Every project is built</div><p>The bridge, the lift and all the rest stand because the family built them together. Thank you, all of you.</p></div></div>`;
    const t = T[cur.id], plan = !ready(cur), mine = P().g[cur.id], mt = mine ? Object.keys(mine.i || {}).reduce((a, k) => a + whole(mine.i[k]), 0) : 0;
    let h = `<div class="pj"><div class="pjHead"><div class="pjName">${esc(cur.name)}${plan ? ' <span class="tag2 pjTag">being planned</span>' : ''}</div><p>${esc(cur.what)}</p></div>`;
    if (plan) h += `<p class="pjPlan">${t.full ? '✏️ Everything is gathered. The builders are drawing up plans, and will start as soon as they are ready. Nothing more is needed just now.' : '✏️ The builders are still drawing up plans for this one. The family can already fill the pot and the list; it will be built when the plans are ready.'}</p>`;
    else if (!can) h += '<p class="small pjNote2">Shells and things go to Mayor Quill, just inside the Town Hall.</p>';
    h += potHTML(cur, t, can) + '<div class="sec">Things to gather</div><div class="pjList">' + cur.gather.map((l, i) => lineHTML(cur, t, l, i, can)).join('') + '</div>';
    if (mine && (whole(mine.s) || mt)) h += `<p class="small pjMine">You have given ${[whole(mine.s) ? '🐚 ' + num(mine.s) : '', mt ? `${mt} thing${mt > 1 ? 's' : ''}` : ''].filter(Boolean).join(' and ')} to this project. Thank you.</p>`;
    if (!loaded && window.ONLINE) h += '<p class="small dim">The family\u2019s gifts are still being counted. These are yours so far.</p>';
    return h + pencilHTML(nextRow()) + '</div>'; }
  function builtHTML() { save = X.save; calc(); const done = ROWS().filter(r => isDone(r.id)); if (stale) setTimeout(() => refresh(true), 0);
    if (!done.length) return '<div class="pj"><div class="pjEmpty">🪧<br>Nothing built yet.<br><small>The first plaque will hang here, with the name of everyone who helped.</small></div></div>';
    return '<div class="pj">' + done.slice().reverse().map(r => { const t = T[r.id], got = P().got.includes(r.id), d = window.NN_DECORINFO && NN_DECORINFO.byId[r.keep];
      let by = t.by.map(b => `<li><b>${b.me ? 'You' : esc(b.name)}</b><span>${esc(giftText(r.id, b))}</span></li>`).join('');
      if (t.fund > 0) by += `<li><b>The old Island Fund jar</b><span>🐚 ${num(t.fund)}</span></li>`;
      if (!by) by = '<li><span>The family\u2019s names appear here when the island can be reached.</span></li>';
      const keep = canClaim(r.id) ? `<button class="btn p pjClaim" data-pjclaim="${r.id}">🎁 Take your keepsake${d ? ': ' + esc(d.name) : ''}</button>` : got ? `<p class="small pjKept">🎁 Your keepsake${d ? ', the ' + esc(d.name) + ',' : ''} is with your nook things, ready to place.</p>` : '';
      return `<div class="pjPlaque"><div class="pjPlName">${esc(r.name)}</div><div class="pjPlSub">Built by the family · ${esc(r.party || 'a happy day')}</div><ol class="pjBy">${by}</ol>${keep}</div>`; }).join('') + '</div>'; }
  function click(e, rerender) { const b = e.target.closest('button'); if (!b) return; const d = b.dataset, cur = currentRow();
    if (d.pjclaim) { if (claim(d.pjclaim)) rerender(); return; }
    if (!cur || mode !== 'hall') return;
    if (d.pjs) { if (give(cur.id, { shells: +d.pjs, btn: b })) { if (panelOn()) rerender(); } return; }
    if (d.pjt) { if (d.pjgold && !X.sure(b, 'Give your golden one?')) return; if (give(cur.id, { thing: d.pjt, n: +d.pjn || 1, gold: !!d.pjgold }) && panelOn()) rerender(); } }
  function openPanel(m, tab) { if (!welcomed()) return false; if (ribbon) return true; mode = m; save = X.save; calc(); sync(); const wait = pendingMoment(); if (wait) { celebrate(wait); return true; }
    const unclaimed = ROWS().some(r => canClaim(r.id));
    X.openPanel(m === 'hall' ? 'Family projects' : 'Project Board', [['pjnow', 'Building now'], ['pjbuilt', 'Built' + (unclaimed ? ' 🎁' : '')]], tab || (unclaimed && m !== 'hall' ? 'pjbuilt' : 'pjnow'), k => k === 'pjbuilt' ? builtHTML() : nowHTML(m === 'hall'), click);
    refresh(stale || performance.now() - loadedAt > 20000); return true; }

  /* ---------- signs ---------- */
  function readPlot(key) { if (!welcomed()) return null; const r = ROWS().find(q => q.plot === key); if (!r) return null; calc(); const cur = currentRow(), nx = nextRow();
    if (isDone(r.id)) { const a = names(r.id); return { title: r.name, text: `Built by the family${a.length ? ': ' + join(a) : ''}.\n${r.what}`, buttons: canClaim(r.id) ? [{ t: 'OK' }, { t: 'My keepsake', p: true, go: () => openPanel('board', 'pjbuilt') }] : null }; }
    if (cur && cur.id === r.id) { const t = T[r.id], need = stillNeeded(r.id), left = t.pot - t.shells;
      if (!ready(r)) return { title: r.name, text: `It is this project\u2019s turn, and the builders are drawing up plans.\n${t.full ? 'Everything it needs is gathered already.' : 'The family can already bring shells and things to Mayor Quill at the Town Hall.'}` };
      return { title: r.name, text: `The family is building this now.\nPot: 🐚 ${num(t.shells)} of ${num(t.pot)}${left ? '' : ' (full)'}.\n${need.length ? 'Still to gather: ' + join(need) + '.' : 'Every thing on the list is here.'}\nGifts go to Mayor Quill at the Town Hall.` }; }
    if (nx && nx.id === r.id) return { title: r.name, text: `Pencilled in: the family\u2019s next project, after the ${cur.name}.\n${r.what}` };
    return { title: r.name, text: `A family project for one day.\n${r.what}` }; }

  /* ---------- Mayor Quill ---------- */
  function quill() { if (!welcomed()) return null; save = X.save; calc(); sync(); const cur = currentRow(), B = [{ t: 'Family projects', p: true, go: () => openPanel('hall') }]; let line = '';
    if (pendingMoment()) line = 'There you are! I have been keeping the scissors warm. Come and see what the family has built.';
    else if (!cur) line = 'Every project on my list is built. I have had to buy a new list. Thank you, truly, all of you.';
    else { const t = T[cur.id], carry = []; cur.gather.forEach((l, i) => { if (t.lines[i] < l.n) for (const id of l.ids) if (plainCarried(id)) carry.push(nameOf(id)); });
      const pick = Math.floor(Math.random() * 3);
      if (!ready(cur)) line = t.full ? `Everything for the ${cur.name} is gathered. The builders are drawing up plans. Good things take a little drawing.` : `The ${cur.name} is next on my list. The builders are still drawing it up, but the family can start gathering whenever it likes.`;
      else if (carry.length) line = `Oh! Is that ${/^[aeiou]/i.test(carry[0]) ? 'an' : 'a'} ${carry[0]} you are carrying? The ${cur.name} could use it, if you can spare it.`;
      else if (t.full) line = `The ${cur.name} has everything it needs!`;
      else if (pick === 0) line = `The family is building the ${cur.name}. The pot holds ${num(t.shells)} of ${num(t.pot)} shells. Every little helps, and nothing is hurried.`;
      else if (pick === 1) { const need = stillNeeded(cur.id); if (need.length) line = `For the ${cur.name} we are still looking for ${join(need.slice(0, 2))}. No rush at all. They turn up.`; } }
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
    el.innerHTML = `<div class="pjCard"><div class="pjBand"><i></i><i></i><u>✂️</u></div><div class="pjWho">Mayor Quill</div><div class="pjBig">${esc(r.name)}</div><div class="pjOpen">is open! It is ${esc(r.party || 'a happy day')}.</div>
      <p>${esc(r.what)}</p>${a.length ? `<p class="pjBuilt">Built by ${esc(join(a))}.</p>` : ''}<p class="small">Fireworks over the plaza tonight, if the sky is clear.${keep ? ` Your keepsake${d ? ', the ' + esc(d.name) + ',' : ''} is waiting at the Project Board.` : ''}</p>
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
    return { id: r.id, row: r, pot: t.pot, shells: t.shells, planned: !ready(r), full: t.full,
      lines: r.gather.map((l, i) => ({ n: l.n, have: t.lines[i], mine: l.ids.reduce((a, id) => a + whole((mine.i || {})[id]), 0), carry: l.ids.reduce((a, id) => a + carried(id), 0), ids: l.ids.slice(), name: l.name, where: l.where })) }; }
  function totals(id) { if (!X || !row(id)) return null; save = X.save; calc(); const t = T[id]; return { pot: t.pot, shells: t.shells, lines: t.lines.slice(), items: Object.assign({}, t.items), fund: t.fund, by: t.by.map(b => ({ user_id: b.user_id, name: b.name, me: b.me, s: b.s, things: Object.assign({}, b.things) })) }; }
  function merge(out, a, b) { const pa = (a && a.proj) || {}, pb = (b && b.proj) || {}; if (!out.proj) return; for (const k of ['seen', 'sent']) out.proj[k] = [...new Set([...(Array.isArray(pa[k]) ? pa[k] : []), ...(Array.isArray(pb[k]) ? pb[k] : [])])]; }

    /* the Old Lift, once built: stand on the platform and ride (world.js does the ride itself) */
  function liftHook(X) { X.hooks.interact.push(() => { const W = X.Wd, G = X.G, L = W && W.liftAt && G.area === 'island' ? W.liftAt(G.px, G.pz) : null;
    return L ? { label: L.label, go: () => W.liftRide(L.dir, () => { try { X.AU.sfx('door'); } catch (e) {} }) } : null; }); }
window.NNProjects = {
    current, next: () => (X ? nextRow() : null), totals, built: id => !!(X && isDone(id)), give, given: () => (X ? given() : 0), famGiven: () => (X ? (calc(), famGiven()) : 0),
    refresh: () => refresh(true), open: () => openPanel('hall'), openBoard: () => openPanel('board'), readPlot, claim, canClaim: id => !!(X && canClaim(id)), merge,
    init(x) { X = x; G = X.G; save = X.save; E = window.NN_ECON; if (!E || !E.PROJECTS) return; P(); calc(); sync(true);
      if (window.NNBuildings && NNBuildings.setTalk) NNBuildings.setTalk('hall', quill);
      X.boardTabs.unshift({ k: 'proj', n: 'Projects', render: () => { mode = 'board'; return nowHTML(false); }, click });
      X.hooks.update.push(update); liftHook(X);
      X.on('ready', () => { save = X.save; P(); told = {}; calc(); sync(true); refresh(true); });
      X.on('net', (kind, p, d, name) => { if (kind !== 'proj' || !d) return; stale = true; const r = row(String(d.id)); if (d.done && r && p != null) (doneBy[r.id] = doneBy[r.id] || []).push(p && p.id != null ? p.id : p); if (d.done && r && X.news) X.news(`🎀 ${name} finished the ${r.name} for the family!`, 5200); setTimeout(() => refresh(true), d.done ? 1500 : 4000); });
    },
    dbg: cmd => { if (cmd === 'forget') { rows = []; funds = []; loaded = false; stale = true; told = {}; } return ({ T: calc(), F, rows, funds, loaded, done: P().done.slice(), seen: P().seen.slice(), got: P().got.slice(), told: Object.assign({}, told) }); }
  };
})();
