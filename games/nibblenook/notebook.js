'use strict';
/* ============ Nibble Nook · the notebook, the pinned line, collection lines ============
   NNNotebook is the first tab of the menu: one screen (no scrolling on a phone) with five rows, each saying softly what
   could come next and where. Nothing here is ever needed, timed or lost; a row with nothing left says so and stops asking.
     Island     the family project under way (NNProjects)        Home     your home book or the next step (NNBank, NNHome)
     Collect    the collection line nearest its next seal         Gear     the next rod, then the cheapest lure or kit
     This week  the family quest and the tourney fish
   How each "next" is chosen is fixed (see the row functions), so it never jumps about.
   The pinned line (X.pin, drawn by game.js under the corner map) shows the one row the player pinned: save.pin =
   'island' | 'home' | 'collect' | 'gear' | '' (hidden); absent until the welcome has ended, then set once (a new angler
   gets Gear, an established one Island). Tapping it opens a small sheet to choose.
   Collections: every line of NN_ECON.COLLECTIONS is shown the same way everywhere by lineHTML(id): name, found / total,
   five pips. A filled pip is a "collector's seal" and pays its small gift once: save.coll = { lineId: pips paid },
   save.collGot = keepsake / plaque / trophy pieces already handed over (so a piece whose decor row arrives later is still
   given). A save without `coll` is credited for every pip it has already reached in one go, with one message.
   Every call into another module is guarded: a module that is missing shows a kind placeholder row.
   Cost: one countdown a frame; every 2.5 s (only on the open island, no panel up) the pinned row is worked out again. */
(function () {
  const $ = id => document.getElementById(id);
  let X, G, save, E;
  const num = n => Math.round(n).toLocaleString();
  const esc = s => X.esc(String(s == null ? '' : s));
  const has = (m, f) => !!(window[m] && typeof window[m][f] === 'function');
  const soft = (fn, d) => { try { const v = fn(); return v === undefined ? d : v; } catch (e) { return d; } };
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const PINS = ['island', 'home', 'collect', 'gear'], ORDER = ['island', 'home', 'collect', 'gear', 'week'];
  const LABEL = { island: 'Island', home: 'Home', collect: 'Collect', gear: 'Gear', week: 'This week' };
  const SHOP = 'At Bramble\u2019s Tackle Shop.';
  const menuOn = k => !!(X.cur && X.cur.tab === k && $('panel') && $('panel').classList.contains('on'));

  /* ================= collection lines: the same everywhere ================= */
  function lineHTML(id) {
    const c = X && soft(() => X.coll(id), null); if (!c) return '';
    let pips = ''; for (let i = 0; i < 5; i++) pips += i < c.pip ? '<i class="on"></i>' : '<i></i>';
    return `<span class="nb-line" data-line="${esc(id)}"><b>${esc(c.name)}</b><span class="nb-n">${c.n} / ${c.total}</span><span class="nb-pips" role="img" aria-label="${c.pip} of 5 seals">${pips}</span></span>`;
  }
  const seals = () => { let n = 0; const c = (save && save.coll) || {}; for (const k in c) n += Math.max(0, Math.min(5, +c[k] || 0)); return n; };
  const giftText = g => !g ? '' : [g.shells ? '🐚 ' + num(g.shells) : '', g.bait ? `${g.bait} bait` : '', g.keep ? 'a keepsake for your nook' : '', g.plaque ? 'a framed plaque' : '', g.trophy ? 'a trophy' : '', g.title ? 'a title' : ''].filter(Boolean).join(', ');
  /* what a line counts, in a few plain words that name no kind */
  const moreText = c => plural(c.more, c.group === 'shop' ? 'more piece' : 'more kind'), allText = c => c.group === 'shop' ? 'Every piece on that line is yours.' : 'Every kind on that line is found.';
  function lineHint(c) {
    if (c.group === 'water') return `Any fish new to you from the ${c.short} counts.`;
    return ({ bugs: 'Any bug you have not netted before counts.', creatures: 'Any sea creature new to you counts. The rock pools and the tide line are good places.', shells: 'Anything new from the beaches counts.',
      treasures: 'Any treasure new to you counts. A bottle sometimes holds a map.', wardrobe: 'Any piece from the Tailor you do not own yet counts.', furniture: 'Any piece from the Workshop you do not own yet counts.', golden: 'A golden catch of any kind not yet golden counts.', records: 'A size medal on any kind without one counts.' })[c.id] || 'Anything new to you counts.';
  }
  /* pieces and titles that go with pips already paid: handed over whenever their rows exist, once each */
  function givePieces() {
    const got = Array.isArray(save.collGot) ? save.collGot : (save.collGot = []), by = (window.NN_DECORINFO && NN_DECORINFO.byId) || {}, out = [];
    for (const l of E.COLLECTIONS.lines) {
      const paid = (save.coll && save.coll[l.id]) || 0;
      for (let i = 0; i < paid; i++) { const g = E.lineGift(l, i) || {};
        for (const k of ['keep', 'plaque', 'trophy']) { const id = g[k] && l[k]; if (id && by[id] && X.giveDecor && !got.includes(id)) { got.push(id); X.giveDecor(id, 1, true); out.push(by[id].name || 'a piece for your nook'); } }
        if (g.title && l.title && has('NNProgress', 'giveTitle') && soft(() => NNProgress.giveTitle(l.title, true), false)) out.push(`the title “${(NNProgress.TITLES || {})[l.title] || l.name}”`);
      }
    }
    return out;
  }
  let wantSeal = true;
  function sealCheck() {
    wantSeal = false; save = X.save; const first = !save.coll || typeof save.coll !== 'object'; if (first) save.coll = {};
    let shells = 0, bait = 0, pips = 0, one = null; const whole = [];
    for (const c of X.collAll()) { const paid = save.coll[c.id] || 0; if (c.pip <= paid) continue;
      for (let i = paid; i < c.pip; i++) { const g = E.lineGift(c.id, i) || {}; shells += g.shells || 0; bait += g.bait || 0; pips++; }
      save.coll[c.id] = c.pip; one = c; if (c.pip === 5) whole.push(c); }
    const pieces = givePieces();
    if (!pips && !pieces.length) { if (first) X.writeSave(); return; }
    if (bait) save.bait = (save.bait || 0) + bait;
    const extra = pieces.length ? ` Also yours: ${pieces.slice(0, 3).join(', ')}${pieces.length > 3 ? ' and more' : ''}.` : '';
    const wiped = first && !!(save.reset && save.reset.at > 0); if (wiped) shells = 0;
    if (first && pips > 2) {   // an established player: everything reached so far, paid once, kindly, in one message
        /* the island's shells were just recounted (bank.js): seals, bait and pieces, but no shells */
      if (shells) X.wallet.earn(shells, 'seal'); const saved = shells > 0 && !!soft(() => X.wallet.move(shells, 'savings'), false);
      X.toast(`📔 Your collections so far have earned ${plural(pips, 'collector\u2019s seal')}. ${shells ? `A thank-you of 🐚 ${num(shells)}${bait ? ` and ${bait} bait` : ''} is ${saved ? 'waiting in your savings at the Shell Bank' : 'yours'}.` : bait ? `A thank-you of ${bait} bait is yours.` : ''} The lines are all in your notebook.${extra}`, 9000);
    } else {
      if (shells) X.wallet.earn(shells, 'seal');
      const gift = [shells ? '🐚 ' + num(shells) : '', bait ? `${bait} bait` : ''].filter(Boolean).join(' and ');
      if (pips) X.toast(pips === 1 ? `📔 A collector\u2019s seal: ${one.name}, ${one.pip} of 5.${gift ? ' ' + gift + '.' : ''}${whole.length ? ' ' + allText(whole[0]) : ''}${extra}` : `📔 ${pips} new collector\u2019s seals.${gift ? ' ' + gift + '.' : ''}${extra}`, 5200);
      else X.toast(`📔 Something to keep for the collector\u2019s seals you have earned:${extra.replace(' Also yours:', '')}`, 5200);
      if (window.ONLINE && ONLINE.event) for (const c of whole) ONLINE.event('sealLine', { name: c.name });
    }
    soft(() => X.AU.sfx('chime'), 0);
    if (pips && window.ONLINE && ONLINE.event) ONLINE.event('seals', { n: seals() });
    X.writeSave(true); X.emit('seals', seals()); lineSnap(); tick = Math.min(tick, .3);
    if ((menuOn('notebook') || menuOn('seals')) && X.rerender) X.rerender();
  }
  /* the small line on the catch card when a catch moves its water's line ("River 13 / 30") */
  const lineN = {};
  function lineSnap() { for (const l of E.COLLECTIONS.lines) if (l.group === 'water') { const c = X.coll(l.id); if (c) lineN[l.id] = c.n; } }
  function onCaught(f) {
    save = X.save; wantSeal = true; tick = Math.min(tick, 1.6); if (!f || !X.welcomed()) return;
    const c = soft(() => X.collOfFish(f.id), null); if (!c) return; const was = lineN[c.id]; lineN[c.id] = c.n; if (was == null || c.n <= was) return;
    setTimeout(() => { const el = $('cBadges'); if (el) el.insertAdjacentHTML('beforeend', `<span class="nb-cb">${esc(c.short)} ${c.n} / ${c.total}</span>`); }, 0);
  }

  /* ================= the five rows =================
     Each is { title, value, next, pin (the pinned line's words, '' when there is nothing to pin), go(), done, idle, line }. */
  const say = msg => () => X.toast(msg, 3600);
  const around = id => { const f = X.BYID[id]; if (f) return !!soft(() => X.isOut(f), true); const d = X.FINDS[id]; if (!d) return false; if (d.kind === 'treasure') return true;
    return has('NNFinds', 'out') ? !!soft(() => NNFinds.out(d, G.clock || X.clock()), true) : true; };

  /* Island: carrying something the project needs; else the gather line furthest from done that is around right now;
     else the pot; else whatever line is left. */
  function rowIsland() {
    const wait = { title: 'Family projects', value: '', next: 'Mayor Quill is still drawing up the plans at the Town Hall.', pin: '', idle: true, go: say('Mayor Quill is still drawing up the plans. The Town Hall will have them soon.') };
    if (!has('NNProjects', 'current')) return wait;
    const cur = soft(() => NNProjects.current(), undefined); if (cur === undefined) return wait;
    const go = () => { if (has('NNProjects', 'open')) NNProjects.open(); };
    if (!cur) return { title: 'Every project built', value: '', next: 'What a family.', pin: '', done: true, go };
    const name = (cur.row && cur.row.name) || 'Family project', pot = Math.max(0, +cur.pot || 0), sh = Math.min(pot, Math.max(0, +cur.shells || 0));
    if (cur.planned) return { title: name, value: 'being planned', next: 'The drawings are still on Mayor Quill\u2019s desk. Nothing to gather just yet.', pin: '', idle: true, go };
    const value = `pot ${num(sh)} / ${num(pot)}`, open = (cur.lines || []).filter(l => l && (+l.have || 0) < l.n);
    const far = list => list.slice().sort((a, b) => (a.have || 0) / a.n - (b.have || 0) / b.n)[0];
    const carry = open.find(l => l.carry > 0);
    if (carry) return { title: name, value, next: `You are carrying ${Math.min(carry.carry, carry.n - (carry.have || 0))} × ${carry.name} it could use. Mayor Quill at the Town Hall will take them.`, pin: `${name}: you are carrying ${carry.name}`, go };
    const line = far(open.filter(l => (l.ids || []).some(around)));
    const lineRow = l => ({ title: name, value, next: `Next: ${l.name} (${l.have || 0} of ${l.n}). ${l.where || 'Mayor Quill at the Town Hall knows where to look.'}`, pin: `${name}: ${l.name} ${l.have || 0} of ${l.n}`, go });
    if (line) return lineRow(line);
    if (sh < pot) return { title: name, value, next: `The pot could use ${num(pot - sh)} more shells. The Town Hall takes any amount. No hurry.`, pin: `${name}: pot ${num(sh)} of ${num(pot)}`, go };
    if (open.length) return lineRow(far(open));
    return { title: name, value, next: 'Everything is gathered. The Town Hall has the news.', pin: `${name}: ready at the Town Hall`, go };
  }

  /* Home: a balance in the home book first; else the next step and its price. */
  function rowHome() {
    const loan = Math.max(0, Math.round(+X.ask('NNBank', 'loan', (save.bank && save.bank.loan) || 0) || 0));
    const built = E.HOME_STEPS.filter(s => soft(() => X.owns('home:' + s.id), false));
    if (loan > 0) return { title: built.length ? built[built.length - 1].name : 'Your home', value: `${num(loan)} left in your home book`, next: 'Penny at the Shell Bank will take any amount. No hurry.', pin: `Home book: ${num(loan)} left`,
      go: () => { if (has('NNBank', 'open')) NNBank.open('home'); else X.toast('Penny keeps the home book at the Shell Bank.', 3600); } };
    const wait = { title: 'Your home', value: '', next: 'Oakley is still unpacking his tools at the Workshop.', pin: '', idle: true, go: say('Oakley is still unpacking his tools. The Workshop will open soon.') };
    if (!has('NNHome', 'next')) return wait;
    const nx = soft(() => NNHome.next(), undefined); if (nx === undefined) return wait;
    const go = () => { if (has('NNHome', 'open')) NNHome.open(); };
    if (!nx) return { title: 'Your home has every step', value: '', next: 'It looks lovely.', pin: '', done: true, go };
    const knows = X.wallet.funds() >= ((E.BANK || {}).tellAt || 1000) || X.wallet.savings() > 0 || built.length > 0;
    return { title: nx.name, value: `${num(nx.price)} shells`, next: knows ? 'Oakley at the Workshop builds it at once. You pay it off at the Shell Bank as you please.' : (nx.what || 'Oakley at the Workshop can tell you more.'),
      pin: `${nx.name}: ${num(nx.price)} shells, at Oakley\u2019s Workshop`, go };
  }

  /* Collect: the line nearest its next pip. Ties go to the water you are standing closest to, and a pick is kept while it
     is still among the nearest, so walking about does not shuffle it. */
  let near = { x: 1e9, z: 1e9, d: {} }, collPick = null;
  function waterDist() {
    const Wd = X.Wd; if (!Wd || !Wd.waterAt || G.area !== 'island') return near.d;
    if (Math.hypot(G.px - near.x, G.pz - near.z) < 6) return near.d;
    const d = {}; for (let r = 2; r <= 41; r += 3) for (let i = 0; i < 12; i++) { const a = i * .5236 + r, w = soft(() => Wd.waterAt(G.px + Math.cos(a) * r, G.pz + Math.sin(a) * r), null); if (w && w.type && d[w.type] == null) d[w.type] = r; }
    near = { x: G.px, z: G.pz, d }; return d;
  }
  function pickLine(fresh) {
    const all = X.collAll().filter(c => c && c.next != null); if (!all.length) return null;
    /* a line already begun comes before one not yet started (else the rarest things, one find from a seal, would always lead);
       with nothing begun, the fish lines lead */
    const begun = all.filter(c => c.n > 0), pool = begun.length ? begun : all.some(c => c.group === 'water') ? all.filter(c => c.group === 'water') : all;
    const best = Math.min(...pool.map(c => c.more)), tied = begun.length ? pool.filter(c => c.more === best) : pool;   // nothing begun: simply the nearest water (the pond, from the plaza)
    const kept = !fresh && collPick && tied.find(c => c.id === collPick); if (kept) return kept;
    let pick = tied[0];
    if (tied.length > 1) { const d = waterDist(); let bd = Infinity; for (const c of tied) { const l = E.line(c.id), w = l && l.count && l.count.fish, dd = w && d[w] != null ? d[w] : Infinity; if (dd < bd) { bd = dd; pick = c; } } }
    collPick = pick.id; return pick;
  }
  function rowCollect(fresh) {
    const go = () => X.openMenu('seals'), c = pickLine(fresh);
    if (!c) return { title: 'Every collection complete', value: '', next: 'What a collector.', pin: '', done: true, go };
    return { title: `${c.name} ${c.n} / ${c.total}`, line: c.id, value: `${moreText(c)} for the next seal`, next: lineHint(c), pin: `${c.name}: ${c.n} of ${c.total}, ${c.more} more for a seal`, go };
  }

  /* Gear: the next rod; when every rod is owned, the cheapest lure or kit not yet owned; then nothing. */
  function gearKey() {
    const nr = X.RODS.findIndex((r, i) => i > 0 && !save.rods.includes(i)); if (nr > 0) return 'rod:' + nr;
    const P = E.PRICES || {}, list = [];
    if (soft(() => X.meets('menu:tackle'), true)) for (const id in (P.lures || {})) list.push('lure:' + id);
    for (const id in (P.kits || {})) list.push('kit:' + id);
    return list.filter(k => E.NEEDS[k] && (E.cost(k) || 0) > 0 && !soft(() => X.owns(k), false)).sort((a, b) => E.cost(a) - E.cost(b))[0] || null;
  }
  function rowGear() {
    const key = gearKey(), go = openGear;
    if (!key) return { title: 'Every rod, lure and kit is yours', value: '', next: 'Nothing more to save for here.', pin: '', done: true, go };
    const nd = E.NEEDS[key], ok = X.meets(key), parts = X.needs(key).filter(n => n.want > 0 && (n.type === 'shells' || n.type === 'kinds' || n.type === 'finds' || n.type === 'caught'))
      .map(n => `${num(Math.min(n.have, n.want))} of ${num(n.want)} ${n.type === 'caught' ? 'fish' : n.type}`);
    return { title: nd.name, value: ok ? 'ready whenever you are' : X.needText(key, { short: true }), next: (nd.opens ? nd.opens + ' ' : '') + SHOP, pin: ok ? `${nd.name}: ready at the Tackle Shop` : `${nd.name}: ${parts.join(' · ')}`, go };
  }

  /* This week: the family quest (everyone's count, read from its board now and then) and the tourney fish. */
  let famQ = { w: -1, n: 0, at: 0, busy: false };
  async function loadQuest() {
    if (famQ.busy || !window.ONLINE || !ONLINE.board || !X.weekIdx) return; const w = X.weekIdx(); if (famQ.w === w && Date.now() - famQ.at < 120000) return;
    famQ.busy = true;
    try { const rows = (await ONLINE.board('quest-' + w, 50)) || [], me = ONLINE.myId && ONLINE.myId(); let n = 0; for (const r of rows) if (r.user_id !== me) n += Math.max(0, Number(r.value) || 0) / 10;
      const was = famQ.w === w ? famQ.n : -1; famQ.w = w; famQ.n = n; famQ.at = Date.now(); if (n !== was && menuOn('notebook') && X.rerender) X.rerender(); } catch (e) { famQ.at = Date.now(); famQ.w = w; }
    famQ.busy = false;
  }
  function rowWeek() {
    const q = has('NNSocial', 'quest') ? soft(() => NNSocial.quest(), null) : null, w = X.weekIdx ? X.weekIdx() : 0;
    const tf = soft(() => window.NN_DEBUG && NN_DEBUG.tourneyFish ? NN_DEBUG.tourneyFish(w) : null, null), shopNews = String(soft(() => X.ask('NNShops', 'today', ''), '') || ''), visNews = String(soft(() => X.ask('NNVisitors', 'line', ''), '') || ''), tour = [visNews ? visNews.replace(/[.!]?$/, '.') : '', tf ? `Tourney: biggest ${tf.name}.` : '', shopNews ? shopNews.replace(/[.!]?$/, '.') : ''].filter(Boolean).join(' ');
    const go = () => { if (has('NNTown', 'openBoard')) NNTown.openBoard(q ? 'quest' : 'tourney'); else X.toast('The notice board on the plaza has this week\u2019s news.', 3600); };
    if (!q) return { title: tf ? 'Weekly tourney' : 'A quiet week', value: tf ? `biggest ${tf.name}` : '', next: shopNews ? shopNews.replace(/[.!]?$/, '.') : 'The notice board on the plaza has the news.', pin: '', idle: !tf && !shopNews, go };
    const mine = save.quest && save.quest.w === w ? +save.quest.n || 0 : 0, all = mine + (famQ.w === w ? famQ.n : 0), sh = n => Math.floor(n * 10) / 10;
    if (all >= q.goal) return { title: 'Family quest', value: 'done for this week', next: `Lovely work, everyone. ${tour}`.trim(), pin: '', done: true, go };
    return { title: 'Family quest', value: `${sh(all)} / ${q.goal} ${q.unit}`, next: `${q.text}. ${tour}`.trim(), pin: '', go };
  }
  function rows(fresh) { save = X.save; return { island: soft(rowIsland, null) || blank(), home: soft(rowHome, null) || blank(), collect: soft(() => rowCollect(fresh), null) || blank(), gear: soft(rowGear, null) || blank(), week: soft(rowWeek, null) || blank() }; }
  const blank = () => ({ title: 'Nothing to note just now', value: '', next: 'This page will fill in soon.', pin: '', idle: true, go() {} });
  const rowOf = k => (k === 'island' ? soft(rowIsland, null) : k === 'home' ? soft(rowHome, null) : k === 'collect' ? soft(() => rowCollect(false), null) : k === 'gear' ? soft(rowGear, null) : null) || blank();

  /* ================= the notebook screen ================= */
  function rowHTML(k, r) {
    const on = save.pin === k, can = PINS.includes(k) && !!r.pin;
    return `<div class="nb-row${r.done ? ' rest' : ''}${r.idle ? ' idle' : ''}" data-nb="${k}" role="button" tabindex="0"><span class="nb-k">${LABEL[k]}</span><span class="nb-m">${r.line ? lineHTML(r.line) : `<b>${esc(r.title)}</b>`}${r.value ? `<span class="nb-v">${esc(r.value)}</span>` : ''}<small>${esc(r.next)}</small></span>` +
      (can ? `<button class="nb-pin${on ? ' on' : ''}" data-nbpin="${k}" aria-pressed="${on}" aria-label="${on ? 'Unpin' : 'Pin'} ${LABEL[k]}">📌</button>` : '<span class="nb-nopin"></span>') + `</div>`;
  }
  function notebookHTML() {
    save = X.save; const R = rows(true); loadQuest();
    return `<div class="nb"><p class="nb-note">What you could turn to next. None of it is in a hurry.</p>${ORDER.map(k => rowHTML(k, R[k])).join('')}</div>`;
  }
  function notebookClick(e, rerender) {
    save = X.save; const p = e.target.closest('[data-nbpin]');
    if (p) { pin(save.pin === p.dataset.nbpin ? '' : p.dataset.nbpin); soft(() => X.AU.sfx('pop'), 0); rerender(); return; }
    const r = e.target.closest('[data-nb]'); if (!r) return; const row = rows(false)[r.dataset.nb]; if (row && row.go) { soft(() => X.AU.sfx('ui'), 0); soft(() => row.go(), 0); }
  }

  /* the Gear row's detail: every rod with what it needs in your own numbers. Looking only; Bramble does the selling. */
  function gearHTML() {
    save = X.save; const item = key => { const nd = E.NEEDS[key]; if (!nd) return ''; const own = soft(() => X.owns(key), false), ok = X.meets(key), t = X.needText(key);
      return `<div class="row"><div class="grow"><b>${esc(nd.name)}</b><small>${esc(nd.opens || '')}${own ? '' : `<span class="need${ok ? ' ok' : ''}">${t ? `Needs ${t}.` : 'Ready whenever you are.'}</span>`}</small></div>${own ? '<span class="tag2">Yours</span>' : ''}</div>`; };
    const P = E.PRICES || {}, rods = X.RODS.map((r, i) => i ? item('rod:' + i) : '').join('');
    const more = [...(soft(() => X.meets('menu:tackle'), true) ? Object.keys(P.lures || {}).map(id => 'lure:' + id) : []), ...Object.keys(P.kits || {}).map(id => 'kit:' + id)].filter(k => E.NEEDS[k] && (E.cost(k) || 0) > 0).sort((a, b) => E.cost(a) - E.cost(b));
    return `<p class="small dim">Bramble keeps all of this at the Tackle Shop. Each line shows what it asks for, with your own numbers beside it.</p><div class="sec">Rods</div>${rods}${more.length ? `<div class="sec">Lures and kits</div>${more.map(item).join('')}` : ''}<div class="btns"><button class="btn" data-nbback>Back to the notebook</button></div>`;
  }
  function openGear() { X.openPanel('Gear', null, null, gearHTML, e => { if (e.target.closest('[data-nbback]')) X.openMenu('notebook'); }); }

  /* every collection line, under Collections */
  function sealsHTML() {
    save = X.save; const all = X.collAll().filter(Boolean), row = c => { const g = c.next != null ? E.lineGift(c.id, c.pip) : null;
      return `<div class="row nb-seal">${lineHTML(c.id)}<small>${c.next != null ? `${moreText(c)} for the next seal${g ? ': ' + giftText(g) : ''}. ${lineHint(c)}` : c.group === 'shop' ? 'Every piece yours, every seal earned.' : 'Every kind found, every seal earned.'}</small></div>`; };
    return `<p class="small dim">One line for each collection. A pip fills as the line grows, and each filled pip is a collector\u2019s seal with a small thank-you. You have ${plural(seals(), 'seal')}.</p>
      <div class="sec">Fish, water by water</div>${all.filter(c => c.group === 'water').map(row).join('')}<div class="sec">Everything else</div>${all.filter(c => c.group !== 'water').map(row).join('')}`;
  }

  /* ================= the pinned line ================= */
  let tick = 1, lastPinRow = null;
  const quiet = () => document.body.classList.contains('quiet');
  function pinNow() { save = X.save; if (!X.pin) return; const k = save.pin; X.pin.set(k && PINS.includes(k) ? (rowOf(k).pin || '') : ''); lastPinRow = k; }
  function pin(row) { save = X.save; row = PINS.includes(row) ? row : ''; if (save.pin === row) return; save.pin = row; X.writeSave(); pinNow(); }
  function firstPin() {   // once, when the welcome has ended: a new angler looks toward the Bamboo Rod, an established one toward the island
    const old = (save.rods || []).some(r => r > 0) || ((save.stats && save.stats.caught) || 0) >= 40;
    save.pin = old ? 'island' : 'gear'; X.writeSave();
  }
  function sheetHTML() {
    save = X.save;
    return `<p class="small dim">One quiet line stays in the corner for the row you choose. Change it whenever you like.</p>` + PINS.map(k => { const r = rowOf(k), on = save.pin === k;
      return `<div class="row nb-choice${on ? ' trying' : ''}${r.pin ? '' : ' rest'}" data-nbset="${k}" role="button" tabindex="0"><span class="nb-k">${LABEL[k]}</span><div class="grow"><b>${esc(r.pin || r.title)}</b>${r.pin ? '' : `<small>${esc(r.next)}</small>`}</div>${on ? '<span class="tag2">Pinned</span>' : ''}</div>`; }).join('') +
      `<div class="btns"><button class="btn" data-nbopen>Open the notebook</button><button class="btn${save.pin ? '' : ' p'}" data-nbset="">Hide the line</button></div>`;
  }
  function openSheet() {
    X.openPanel('Pinned line', null, null, sheetHTML, e => {
      if (e.target.closest('[data-nbopen]')) return X.openMenu('notebook');
      const b = e.target.closest('[data-nbset]'); if (!b) return; pin(b.dataset.nbset); soft(() => X.AU.sfx('pop'), 0); $('panel').classList.remove('on');
    });
  }
  function refresh() { if (!X) return; save = X.save; if (X.welcomed() && !quiet()) pinNow(); if ((menuOn('notebook') || menuOn('seals')) && X.rerender) X.rerender(); }

  /* two devices' saves: pieces already handed over are a union (coll and pin are merged in game.js) */
  function merge(out, a, b) { const u = [...new Set([...(Array.isArray(a.collGot) ? a.collGot : []), ...(Array.isArray(b.collGot) ? b.collGot : [])])]; if (u.length) out.collGot = u; else delete out.collGot; }

  window.NNNotebook = {
    refresh, rows: () => (X ? rows(false) : {}), pin, open: () => X && X.openMenu('notebook'), lineHTML, seals, merge, openSheet, sealsHTML: () => (X ? sealsHTML() : ''),
    init(x) {
      X = x; G = X.G; save = X.save; E = X.ECON || window.NN_ECON; if (!E || !X.coll || !X.pin) return;
      const wel = () => X.welcomed();
      X.menuTabs.push({ k: 'notebook', n: 'Notebook', tab: 'notebook', chip: 'Notebook', order: 10, when: wel, render: notebookHTML, click: notebookClick });
      X.menuTabs.push({ k: 'seals', n: 'Seals', tab: 'coll', chip: 'Seals', order: 70, when: wel, render: sealsHTML, click() {} });
      X.pin.onTap(openSheet);
      X.on('ready', () => { save = X.save; lineSnap(); wantSeal = true; });
      X.on('caught', onCaught);
      X.on('foundme', () => { wantSeal = true; tick = Math.min(tick, 1.6); });
      for (const ev of ['wallet', 'proj', 'bank', 'home', 'donated']) X.on(ev, () => { tick = Math.min(tick, .4); });
      X.hooks.update.push(dt => {
        tick -= dt; if (tick > 0) return; tick = 2.5; save = X.save;
        if (!G.started || !X.welcomed()) { if (X.pin.get()) X.pin.set(''); return; }
        if (save.pin === undefined) firstPin();
        if (X.uiOpen()) { tick = .6; return; }
        if (wantSeal) sealCheck();
        if (G.area === 'island' && !quiet()) pinNow();
      });
    }
  };
})();
