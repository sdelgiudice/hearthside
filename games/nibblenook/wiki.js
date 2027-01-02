'use strict';
/* ============ Nibble Nook · the island wiki ============
   A full, open, searchable reference inside the game. Every page is made from the game's own tables when it is asked for
   (NN_FISH, NN_FINDS, NN_ECON, X.FIGHT, NNWorld ...), so a new row in a data file is a new page here with no edit.

   HOW TO ADD THINGS
   - A new kind of page (say "seeds"): one entry in KINDS at the bottom of the file: { kind, cat, each() }.
   - A hand-written guide: one entry in GUIDES. Those are the only pages whose words are typed by hand; where a guide
     quotes a number, it reads it from the data. Numbers that live inside another file and are not exported are kept in
     HAND, in one place, each with the file it was copied from.
   - A new front-page tile: one row in CATS.
   Text markup inside pages: [[page id]] or [[page id|words]] is a link, **words** is bold. Nothing else.

   Exposes window.NNWiki = { init, search, page, open, openSearch, ids, idFor, dbg } (contract in the stage rules).
   Cost: nothing per frame. The list of pages is made on first use; the search text of each page is filled in small
   slices afterwards; one page is drawn at a time; pictures come from the game's own cached portraits. */
(function () {
  const W = window, D = document;
  let X = null;
  const $ = id => D.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const soft = (fn, d) => { try { const v = fn(); return v == null ? d : v; } catch (e) { return d; } };
  const num = n => Math.round(n).toLocaleString('en-US');
  const sh = n => num(n) + ' shells';
  const pct = v => Math.round(v * 100) + '%';
  const sec = v => (Math.round(v * 10) / 10) + ' s';
  const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
  const list = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0] || '';
  const lk = (id, words) => words ? `[[${id}|${words}]]` : `[[${id}]]`;
  const oops = (e, where) => { if (W.NNSafe && NNSafe.oops) NNSafe.oops(e, 'wiki ' + (where || '')); else console.error(e); };

  /* ---------- the game's tables, always read through these (so a missing module only leaves a page shorter) ---------- */
  const FISH = () => W.NN_FISH || [], FINDS = () => W.NN_FINDS || [], FI = () => W.NN_FISHINFO || {}, NI = () => W.NN_FINDINFO || {};
  const EC = () => W.NN_ECON || {}, WD = () => W.NNWorld || {}, SPOTS = () => WD().SPOTS || {};
  const DIST = () => WD().DISTRICTS || (W.NN_WORLDDATA || {}).DISTRICTS || [];   // the names written large on the map
  const RODS = () => (X && X.RODS) || [], save = () => (X && X.save) || {};
  const fishBy = id => soft(() => X.BYID[id], null) || FISH().find(f => f.id === id) || null;
  const findBy = id => soft(() => NI().byId(id), null) || FINDS().find(f => f.id === id) || null;
  const PARTN = () => (X && X.PART_NAME) || { morning: 'Morning', day: 'Midday', evening: 'Evening', night: 'Night' };

  /* ---------- pages ---------- */
  /* ALL[id] = { id, kind, cat, title, sum, keys, pic, build }. build() returns the page's content:
     { box: [[label, text]], secs: [{ h, p: [text], ul: [text], table: { cols, rows, filters } }], see: [ids] }. */
  let ALL = null, ORDER = [];
  const KIND_NAME = { fish: 'Fish', find: 'Find', water: 'Water', stretch: 'Stretch', district: 'District', place: 'Place', rod: 'Rod', lure: 'Lure', way: 'Way of fishing', charm: 'Rod charm',
    season: 'Season', part: 'Time of day', weather: 'Weather', person: 'Islander', project: 'Family project', home: 'Home step', line: 'Collection', room: 'Museum room', shop: 'Shop', topic: 'Guide', list: 'List', cat: 'Contents' };
  function add(id, kind, cat, title, sum, build, o) {
    if (!title || ALL[id]) return; o = o || {};
    ALL[id] = { id, kind, cat, title, sum: sum || '', keys: o.keys || '', alt: o.alt || '', pic: o.pic || null, build, hand: !!o.hand, rec: o.rec || null }; ORDER.push(id);
  }
  function ensure() {
    if (ALL) return; ALL = {}; ORDER = [];
    for (const K of KINDS) try { K(); } catch (e) { oops(e, 'kind'); }
    for (const c of CATS) addCat(c);
    add('list:all', 'list', 'how', 'Every page, A to Z', 'The whole wiki as one list.', () => ({ secs: [{ ul: ORDER.filter(i => i !== 'list:all').sort((a, b) => ALL[a].title.localeCompare(ALL[b].title)).map(i => `${lk(i)} · ${KIND_NAME[ALL[i].kind] || ''}`) }] }), { pic: ['e', '🔤'] });
    indexStart();
  }
  const docs = new Map();   // the last few built pages (Back and Forward are instant); never more than DOC_KEEP
  const DOC_KEEP = 6;
  function doc(id) {
    ensure(); const p = ALL[id]; if (!p) return null;
    if (docs.has(id)) return docs.get(id);
    let d; try { d = p.build ? p.build() : {}; } catch (e) { oops(e, id); d = { secs: [{ p: ['This page could not be put together just now.'] }] }; }
    d = d || {}; d.box = (d.box || []).filter(r => r && r[1] != null && r[1] !== ''); d.secs = (d.secs || []).filter(Boolean); d.see = (d.see || []).filter(i => ALL[i] && i !== id);
    docs.set(id, d); if (docs.size > DOC_KEEP) docs.delete(docs.keys().next().value);
    return d;
  }

  /* ---------- markup: to HTML, to plain text, and the links inside ---------- */
  const LINK = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g;
  const idOnly = t => String(t).split('?')[0];
  function html(s) {
    return esc(s == null ? '' : s).replace(LINK, (m, id, words) => { const p = ALL[idOnly(id)]; const w = words || (p ? esc(p.title) : id); return p ? `<a class="wk-a" data-wk="${id}">${w}</a>` : w; }).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
  }
  function plain(s) { return String(s == null ? '' : s).replace(LINK, (m, id, words) => words || (ALL[idOnly(id)] ? ALL[idOnly(id)].title : '')).replace(/\*\*/g, ''); }
  const cellT = c => c == null ? '' : typeof c === 'object' ? (c.t != null ? c.t : '') : String(c);
  function linksOf(d) {
    const out = [], take = s => { String(s).replace(LINK, (m, id) => { out.push(idOnly(id)); return ''; }); };
    for (const r of d.box) take(r[1]);
    for (const s of d.secs) { (s.p || []).forEach(take); (s.ul || []).forEach(take); if (s.table) for (const r of s.table.rows) r.forEach(c => take(cellT(c))); }
    return out.concat(d.see);
  }
  /* the page as plain text for the Info Booth: title, summary, facts, then the sections, cut at about 350 words */
  const TEXT_MAX = 2300, TABLE_TEXT_ROWS = 14;
  function text(id) {
    const p = ALL[id], d = doc(id); if (!p || !d) return '';
    const out = [p.title + '. ' + p.sum];
    if (d.box.length) out.push(d.box.map(r => r[0] + ': ' + plain(r[1])).join('. ') + '.');
    for (const s of d.secs) {
      let t = s.h ? s.h + ': ' : '';
      if (s.p) t += s.p.map(plain).join(' ');
      if (s.ul) t += ' ' + s.ul.map(x => plain(x).replace(/[.;]+$/, '')).join('; ') + '.';
      if (s.table) { const T = s.table, rows = T.rows.slice(0, TABLE_TEXT_ROWS).map(r => r.map(c => plain(cellT(c))).filter(Boolean).join(' | ')); t += ' (' + T.cols.filter(Boolean).join(' | ') + ') ' + rows.join('; ') + (T.rows.length > TABLE_TEXT_ROWS ? `; and ${T.rows.length - TABLE_TEXT_ROWS} more on the page.` : '.'); }
      out.push(t.trim());
    }
    let all = out.join('\n').replace(/[ \t]+/g, ' ');
    if (all.length > TEXT_MAX) all = all.slice(0, all.lastIndexOf(' ', TEXT_MAX)) + ' …';
    return all;
  }

  /* ---------- search ---------- */
  const STOP = new Set('a an the to of in on at is are do does i my me you can how what where when why which get find it its for and or with from be there much many that this make best way need want work should will would have has any some about into out up'.split(' '));
  /* words a player might type -> the word the wiki uses */
  const SYN = { pole: ['rod'], money: ['shells', 'selling'], cash: ['shells'], coins: ['shells'], currency: ['shells'], rich: ['selling'], insect: ['bug'], insects: ['bugs'], butterfly: ['bug'], critter: ['creature'], critters: ['creatures'],
    npc: ['islander'], npcs: ['islanders'], villager: ['islander'], villagers: ['islanders'], character: ['islander'], characters: ['islanders'], people: ['islanders'], house: ['home'], cabin: ['home'], cottage: ['home'], nook: ['home'],
    clothes: ['wardrobe', 'tailor'], outfit: ['wardrobe'], outfits: ['wardrobe'], hat: ['wardrobe'], hats: ['wardrobe'], furniture: ['workshop'], decor: ['workshop', 'decorating'], decorate: ['decorating'], loan: ['bank'], debt: ['bank'], savings: ['bank'], interest: ['bank'], owe: ['bank'],
    sell: ['selling'], price: ['selling'], prices: ['selling'], time: ['clock'], hours: ['clock'], day: ['clock'], tides: ['tide'], rowboat: ['boat'], row: ['boat'], rowing: ['boat'], dive: ['snorkelling'], diving: ['snorkelling'], swim: ['snorkelling'], snorkel: ['snorkelling'],
    store: ['shop'], keys: ['controls'], keyboard: ['controls'], buttons: ['controls'], sprint: ['running'], run: ['running'], tension: ['fight'], reel: ['fight'], reeling: ['fight'], snap: ['fight'], snapped: ['fight'], escape: ['fight'], escaped: ['fight'], meter: ['fight'],
    legendary: ['legends'], trap: ['pot'], traps: ['pots'], crab: ['pots'], friends: ['friendship'], friend: ['friendship'], hearts: ['friendship'], heart: ['friendship'], gift: ['gifts'], present: ['gifts'], presents: ['gifts'], gold: ['golden'], shiny: ['golden'],
    record: ['medals'], records: ['medals'], biggest: ['medals'], camera: ['photo'], picture: ['photo'], pictures: ['photo'], photos: ['photo'], rain: ['weather'], snow: ['weather'], storm: ['weather'], fog: ['weather'], spell: ['hourglass'], skip: ['hourglass'],
    upgrade: ['home', 'rods'], level: ['ranks'], rank: ['ranks'], xp: ['ranks'], achievements: ['stamps'], achievement: ['stamps'], multiplayer: ['together'], coop: ['together'], online: ['together'], chat: ['together'], whale: ['big'], lighthouse: ['deep'], ocean: ['sea'], stream: ['river'], beach: ['shells', 'sea'],
    cast: ['casting'], hook: ['casting'], bite: ['casting'], start: ['started'], begin: ['started'], beginner: ['started'], tutorial: ['started'], help: ['started'], donate: ['museum'], donation: ['museum'], tank: ['tanks'], aquarium: ['aquarium'], scare: ['running', 'calm'], scared: ['running'], spawn: ['calm'], tournament: ['tourney'], lamp: ['lantern'] };
  const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\u2019']/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const stem = w => w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w;
  const words = s => norm(s).split(' ').filter(Boolean).map(stem);
  const IDX = {};            // id -> { tw: [title words], fw: ' facts ', bw: ' body ' }
  let VOC = null, idxAt = 0, idxTimer = 0, idxDone = false;
  const SLICE = 10;          // pages whose search text is built per slice
  const pad = a => ' ' + a.join(' ') + ' ';
  function indexStart() {
    for (const id of ORDER) { const p = ALL[id]; IDX[id] = { tw: words(p.title).concat(words(p.alt)), tt: words(p.title).filter(w => !STOP.has(w)).join(' '), at: p.alt.split('|').map(a => words(a).join(' ')).filter(Boolean), fw: pad(words(p.keys + ' ' + p.sum)), bw: ' ' }; }
    VOC = null; idxAt = 0; idxDone = false;
  }
  function indexSlice(n) {
    const keep = new Set(docs.keys());
    for (let i = 0; i < n && idxAt < ORDER.length; i++, idxAt++) {
      const id = ORDER[idxAt], p = ALL[id], d = doc(id);
      IDX[id].fw = pad(words(p.keys + ' ' + p.sum + ' ' + d.box.map(r => plain(r[1])).join(' ')));
      IDX[id].bw = pad(words(text(id)));
      if (!keep.has(id)) docs.delete(id);
    }
    if (idxAt >= ORDER.length) { idxDone = true; VOC = null; }
  }
  function indexLater() {
    if (idxDone || idxTimer) return;
    idxTimer = setTimeout(() => { idxTimer = 0; try { indexSlice(SLICE); } catch (e) { oops(e, 'index'); idxAt++; } if (!idxDone) indexLater(); else if (view && view.v === 'search') paintMain(); }, 30);
  }
  function lev(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev = []; for (let j = 0; j <= b.length; j++) prev[j] = j;
    for (let i = 1; i <= a.length; i++) { const cur = [i]; let low = i; for (let j = 1; j <= b.length; j++) { cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (cur[j] < low) low = cur[j]; } if (low > max) return max + 1; prev = cur; }
    return prev[b.length];
  }
  function vocab() { if (VOC) return VOC; VOC = new Set(); for (const id of ORDER) { for (const w of IDX[id].tw) VOC.add(w); for (const w of IDX[id].fw.split(' ')) if (w.length > 3) VOC.add(w); } return VOC; }
  function nearest(t) { if (t.length < 4) return null; const max = t.length >= 7 ? 2 : 1; let best = null, bd = max + 1; for (const w of vocab()) { if (w[0] !== t[0] && max === 1) continue; const d = lev(t, w, max); if (d < bd) { bd = d; best = w; } } return best; }
  function tokScore(t, P) {
    let s = 0;
    for (const w of P.tw) { if (w === t) { s = 10; break; } if (t.length >= 2 && w.startsWith(t)) s = Math.max(s, 7); }
    if (s < 4) { if (P.fw.includes(' ' + t + ' ')) s = 4; else if (s < 3 && t.length >= 3 && P.fw.includes(' ' + t)) s = 3; }
    if (!s && t.length >= 3 && P.bw.includes(' ' + t)) s = 1.5;
    return s;
  }
  const KBOOST = { topic: 3, water: 2, part: 2, season: 2, weather: 2, project: 1.5, shop: 1.5, person: 1, list: .5 };
  function search(query, n, partial) {
    ensure(); if (!partial && !idxDone) indexSlice(1e9);
    const qn = norm(query), raw = qn.split(' ').filter(Boolean); if (!raw.length) return [];
    let toks = raw.filter(w => !STOP.has(w)); if (!toks.length) toks = raw;
    const known = t => ORDER.some(id => tokScore(t, IDX[id]) > 0);
    const alts = toks.map(t0 => {
      const t = stem(t0), a = [[t, 1]];
      for (const s of SYN[t0] || SYN[t] || []) a.push([stem(s), .85]);
      if (a.length === 1 && !known(t)) { const fix = nearest(t); if (fix) a.push([fix, .6]); }
      return a;
    });
    const qs = toks.filter(w => !STOP.has(w)).map(stem).join(' ') || toks.map(stem).join(' '), out = [];
    for (const id of ORDER) {
      const P = IDX[id]; let sc = 0, hit = 0, th = false;
      for (const a of alts) { let b = 0; for (const [t, k] of a) { const v = tokScore(t, P); if (v >= 7) th = true; b = Math.max(b, v * k); } if (b > 0) hit++; sc += b; }
      if (!hit) continue;
      const tt = P.tt;
      if (ALL[id].kind === 'cat') sc -= 6; else if (tt === qs || P.at.includes(qs)) sc += 40; else if (tt.startsWith(qs)) sc += 15; else if ((' ' + tt + ' ').includes(' ' + qs + ' ')) sc += 8;
      sc += (KBOOST[ALL[id].kind] || 0) - Math.min(2, P.tw.length * .3);
      out.push({ id, sc, hit, th });
    }
    const by = (x, y) => y.sc - x.sc, full = out.filter(r => r.hit === alts.length).sort(by), part = out.filter(r => r.hit < alts.length).map(r => (r.sc *= r.hit / alts.length * .6, r)).sort(by);
    /* pages with every word first; when those are few, pages whose title has some of the words follow */
    const cut = l => { const top = l.length ? l[0].sc : 0; return l.filter((r, i) => i < 2 || r.th || r.sc >= top * .55); };   // drop the long tail of pages that only mention the words in passing
    let keep = cut(full); if (keep.length < 6) keep = keep.concat(cut(part.filter(r => r.th || !full.length)).slice(0, full.length ? 6 : 24));
    return keep.slice(0, n || 8).map(r => { const p = ALL[r.id]; return { id: r.id, title: p.title, kind: p.kind, snippet: p.sum, score: Math.round(r.sc * 10) / 10 }; });
  }

  /* ---------- the screen: one page at a time, Back / Forward, the search box ---------- */
  let view = { v: 'home' }, hist = [{ v: 'home' }], hi = 0;
  const HIST_MAX = 60, RECENT_KEY = 'nibblenook-wikirecent', RECENT_MAX = 6;
  const FSTATE = {};          // page id -> { filter key: value } chosen in a filterable table
  const SORTS = {};           // page id -> [column, direction]
  const body = () => $('pBody');
  const showing = () => !!(X && X.cur && X.cur.tab === 'wiki' && $('panel') && $('panel').classList.contains('on') && body() && body().querySelector('.wk'));
  const recent = () => soft(() => JSON.parse(localStorage.getItem(RECENT_KEY)) || [], []).filter(s => typeof s === 'string').slice(0, RECENT_MAX);
  function remember(q) { q = String(q || '').trim().slice(0, 40); if (q.length < 2) return; const r = recent().filter(s => s.toLowerCase() !== q.toLowerCase()); r.unshift(q); try { localStorage.setItem(RECENT_KEY, JSON.stringify(r.slice(0, RECENT_MAX))); } catch (e) {} }

  function picHTML(pic, big) {
    if (!pic) return '';
    try {
      if (pic[0] === 'fish' && X && fishBy(pic[1])) return X.portraitTag(pic[1], big ? 180 : 92);
      if (pic[0] === 'find' && X && findBy(pic[1])) return X.findTag(pic[1], big ? 140 : 64);
      if (pic[0] === 'shop' && big) { const src = W.NNShops && NNShops.picture ? NNShops.picture(pic[1]) : ''; if (src) return `<img alt="" src="${esc(src)}">`; }
      if (pic[0] === 'shop' || pic[0] === 'e') return `<span class="wk-emo">${esc(pic[pic[0] === 'shop' ? 2 : 1] || '📖')}</span>`;
    } catch (e) {}
    return '';
  }
  const BESIDE_ROWS = 8;   // a table this short may sit beside the infobox; a longer one starts below it
  function tableHTML(T, pid, ti) {
    const tk = pid + '#' + ti, fs = FSTATE[pid] || {};
    const filt = (T.filters || []).map(f => `<label class="wk-f"><span>${esc(f.label)}</span><select data-wkf="${esc(f.k)}"><option value="">Any</option>${f.opts.map(o => `<option value="${esc(o[0])}"${String(fs[f.k]) === String(o[0]) ? ' selected' : ''}>${esc(o[1])}</option>`).join('')}</select></label>`).join('');
    const head = T.cols.map((c, i) => `<th data-wks="${i}" tabindex="0">${esc(c)}<i></i></th>`).join('');
    const rows = T.rows.map((r, ri) => {
      const at = T.tags ? Object.keys(T.tags[ri]).map(k => ` data-f-${k}=" ${esc(T.tags[ri][k])} "`).join('') : '';
      return `<tr${at}>${r.map(c => { if (c && c.pic) return `<td class="wk-tp">${picHTML(c.pic)}</td>`; const v = c != null && typeof c === 'object' && c.v != null ? ` data-v="${esc(c.v)}"` : '', tx = cellT(c); return `<td${v}${plain(tx).length > 30 ? ' class="wk-w"' : ''}>${html(tx)}</td>`; }).join('')}</tr>`;
    }).join('');
    return `${filt ? `<div class="wk-fs">${filt}<span class="wk-fn"></span></div>` : ''}<div class="wk-tw${T.rows.length > BESIDE_ROWS ? ' wk-big' : ''}"><table class="wk-t" data-wkt="${esc(tk)}"><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>`;
  }
  function recHTML(p) {
    const rows = soft(() => p.rec && p.rec(), null); if (!rows || !rows.length) return '';
    return `<aside class="wk-rec"><b>Your record</b>${rows.map(r => `<span>${esc(r)}</span>`).join('')}</aside>`;
  }
  function pageHTML(id) {
    const p = ALL[id], d = doc(id); if (!p || !d) return `<div class="wk-page"><h3>No such page</h3><p>That page is not in the wiki. <a class="wk-a" data-wkn="home">Back to the front page</a></p></div>`;
    const cat = CATS.find(c => c.id === p.cat), crumb = `<div class="wk-crumb"><a class="wk-a" data-wkn="home">Wiki</a>${cat && p.kind !== 'cat' ? ` › <a class="wk-a" data-wk="cat:${cat.id}">${esc(cat.name)}</a>` : ''} › ${esc(KIND_NAME[p.kind] || '')}</div>`;
    const pic = picHTML(p.pic, true), map = d.map ? `<button class="btn wk-map" data-wkmap="${d.map.x},${d.map.z}" data-wkml="${esc(p.title || '')}">🗺️ Show on map</button>` : '';
    const box = pic || d.box.length || map ? `<aside class="wk-box">${pic ? `<div class="wk-pic">${pic}</div>` : ''}${d.box.length ? `<dl>${d.box.map(r => `<dt>${esc(r[0])}</dt><dd>${html(r[1])}</dd>`).join('')}</dl>` : ''}${map}</aside>` : '';
    let ti = 0;
    const secs = d.secs.map(s => `${s.h ? `<h4${s.table && s.table.rows.length > BESIDE_ROWS ? ' class="wk-cl"' : ''}>${esc(s.h)}</h4>` : ''}${(s.p || []).map(t => `<p>${html(t)}</p>`).join('')}${s.ul ? `<ul>${s.ul.map(t => `<li>${html(t)}</li>`).join('')}</ul>` : ''}${s.table ? tableHTML(s.table, id, ti++) : ''}`).join('');
    const see = d.see.length ? `<div class="wk-see"><b>See also</b> ${d.see.map(i => `<a class="wk-chip" data-wk="${i}">${esc(ALL[i].title)}</a>`).join('')}</div>` : '';
    return `<article class="wk-page" data-wkp="${esc(id)}">${crumb}<h3>${esc(p.title)}</h3><p class="wk-sum">${html(p.sum)}</p>${box}${secs}${recHTML(p)}${see}<div class="wk-end"></div></article>`;
  }
  function resHTML(r) { const p = ALL[r.id]; return `<a class="wk-res" data-wk="${esc(r.id)}"><span class="wk-rp">${picHTML(p.pic) || '<span class="wk-emo">📖</span>'}</span><span class="wk-rt"><b>${esc(p.title)}</b><i>${esc(KIND_NAME[p.kind] || '')}</i><small>${esc(plain(r.snippet))}</small></span></a>`; }
  function searchHTML(q) {
    const res = search(q, 24, true);
    return `<div class="wk-list">${res.length ? res.map(resHTML).join('') : `<p class="wk-none">Nothing found for “${esc(q)}”. Try one plain word, such as <a class="wk-a" data-wkq="rod">rod</a>, <a class="wk-a" data-wkq="river">river</a> or <a class="wk-a" data-wkq="bank">bank</a>.</p>`}</div>`;
  }
  function homeHTML() {
    const rc = recent();
    return `<div class="wk-home"><h3>The Island Wiki</h3><p class="wk-sum">Everything about the island, written down. ${ORDER.length} pages, made from the island itself, so they are never out of date.</p>
      <div class="wk-tiles">${CATS.map(c => `<a class="wk-tile" data-wk="cat:${c.id}"><span>${c.icon}</span><b>${esc(c.name)}</b><small>${esc(c.sum)}</small></a>`).join('')}</div>
      <div class="wk-row"><a class="btn" data-wk="topic:start">🌱 Getting started</a><a class="btn" data-wkn="random">🎲 A random page</a><a class="btn" data-wk="list:fish">📋 Fish table</a></div>
      ${rc.length ? `<div class="wk-see"><b>Recent searches</b> ${rc.map(s => `<a class="wk-chip" data-wkq="${esc(s)}">${esc(s)}</a>`).join('')}</div>` : ''}</div>`;
  }
  const mainHTML = () => view.v === 'page' ? pageHTML(view.id) : view.v === 'search' ? searchHTML(view.q) : homeHTML();
  function screenHTML() {
    ensure(); indexLater();
    setTimeout(() => { if (showing()) settle(body()); }, 0);   // the menu draws this text itself: put filters and sorting back once it is on the page
    const q = view.v === 'search' ? view.q : '';
    return `<div class="wk"><div class="wk-bar"><button class="wk-nb" data-wkn="back"${hi > 0 ? '' : ' disabled'} aria-label="Back">‹</button><button class="wk-nb" data-wkn="fwd"${hi < hist.length - 1 ? '' : ' disabled'} aria-label="Forward">›</button><button class="wk-nb" data-wkn="home" aria-label="Wiki front page">⌂</button><input class="wk-q" type="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Search the wiki" aria-label="Search the wiki" value="${esc(q)}"></div><div class="wk-main">${mainHTML()}</div></div>`;
  }
  /* after any draw: put the filters and the sort back as they were */
  function settle(root) {
    if (view.v !== 'page' || !root) return;
    root.querySelectorAll('table.wk-t').forEach(t => { const s = SORTS[t.dataset.wkt]; if (s) sortTable(t, s[0], s[1]); });
    if (root.querySelector('.wk-fs')) applyFilters(root);
  }
  function paintMain() {
    if (!showing()) return; const m = body().querySelector('.wk-main'); if (!m) return;
    m.innerHTML = mainHTML(); soft(() => X.paintPortraits(m)); settle(m);
    const b = body().querySelectorAll('.wk-nb'); if (b[0]) b[0].disabled = hi <= 0; if (b[1]) b[1].disabled = hi >= hist.length - 1;
  }
  function draw(scroll) {
    if (!X) return false;
    if (showing()) { const inp = body().querySelector('.wk-q'); if (inp && D.activeElement !== inp) inp.value = view.v === 'search' ? view.q : ''; paintMain(); }
    else { soft(() => X.openMenu('wiki')); if (!showing()) return false; settle(body()); }
    body().scrollTop = scroll || 0; return true;
  }
  const same = (a, b) => a.v === b.v && a.id === b.id && a.q === b.q;
  function go(v, keep) {
    if (hist[hi]) hist[hi].y = showing() ? body().scrollTop : 0;
    if (!keep && !same(hist[hi] || {}, v)) { hist = hist.slice(0, hi + 1); hist.push(v); if (hist.length > HIST_MAX) hist.shift(); hi = hist.length - 1; }
    view = hist[hi]; return draw(0);
  }
  function step(n) { const to = hi + n; if (to < 0 || to >= hist.length) return; hist[hi].y = showing() ? body().scrollTop : 0; hi = to; view = hist[hi]; draw(view.y || 0); }
  /* 'fish:reed_pike', or 'list:fish?season=1&water=river' to open a table already filtered */
  function target(t) {
    const [id, qs] = String(t).split('?'); if (!ALL[id]) return null;
    if (qs) { const f = FSTATE[id] = {}; qs.split('&').forEach(kv => { const [k, v] = kv.split('='); if (k) f[k] = v; }); }
    return { v: 'page', id };
  }
  function open(id) { if (!X || !soft(() => X.welcomed(), true)) return false; ensure(); const v = id == null || id === 'home' ? { v: 'home' } : target(id); if (!v) return false; return go(v); }
  function openSearch(q) { if (!X || !soft(() => X.welcomed(), true)) return false; ensure(); q = String(q || '').trim(); return go(q ? { v: 'search', q } : { v: 'home' }); }

  function sortTable(t, col, dir) {
    const tb = t.tBodies[0]; if (!tb) return; const val = tr => { const c = tr.cells[col]; if (!c) return ''; const v = c.dataset.v != null ? c.dataset.v : c.textContent.trim(); const n = parseFloat(String(v).replace(/,/g, '')); return c.dataset.v != null && !isNaN(n) ? n : isNaN(n) || /[a-z]/i.test(v) ? v.toLowerCase() : n; };
    const rows = Array.from(tb.rows).map((tr, i) => [val(tr), i, tr]);
    rows.sort((a, b) => (typeof a[0] === 'number' && typeof b[0] === 'number' ? a[0] - b[0] : String(a[0]).localeCompare(String(b[0]))) * dir || a[1] - b[1]);
    const fr = D.createDocumentFragment(); rows.forEach(r => fr.appendChild(r[2])); tb.appendChild(fr);
    t.querySelectorAll('th').forEach((th, i) => { th.classList.toggle('up', i === col && dir > 0); th.classList.toggle('dn', i === col && dir < 0); });
  }
  function applyFilters(root) {
    const pg = root.closest('.wk-page') || root.querySelector('.wk-page'); if (!pg) return; const fs = FSTATE[pg.dataset.wkp] || {};
    pg.querySelectorAll('.wk-fs').forEach(box => {
      const t = box.nextElementSibling && box.nextElementSibling.querySelector('table'); if (!t) return; let n = 0, all = 0;
      for (const tr of t.tBodies[0].rows) { let ok = true; for (const k in fs) if (fs[k] !== '' && fs[k] != null) { const a = tr.getAttribute('data-f-' + k); if (a != null && !a.includes(' ' + fs[k] + ' ') && !a.includes(' * ')) { ok = false; break; } } tr.hidden = !ok; all++; if (ok) n++; }
      const c = box.querySelector('.wk-fn'); if (c) c.textContent = n === all ? `${all} rows` : `${n} of ${all} rows`;
    });
  }
  /* "Show on map": the large map opens centred on the spot with a pulsing pin and the page's name (NNMap.show) */
  function showOnMap(x, z, label) {
    if (!X || !W.NNMap || !NNMap.show) return;
    if (soft(() => X.G.area, '') !== 'island') { soft(() => X.toast('Step outside to open the map.')); return; }
    soft(() => X.closeAll()); soft(() => NNMap.show(x, z, label));
  }
  function click(e) {
    const el = e.target.closest ? e.target.closest('[data-wk],[data-wkn],[data-wkq],[data-wkmap],th[data-wks]') : null; if (!el) return;
    const d = el.dataset; soft(() => X.AU.sfx('ui'));
    if (d.wk) { if (view.v === 'search') remember(view.q); const v = target(d.wk); if (v) go(v); return; }
    if (d.wkq) { remember(d.wkq); go({ v: 'search', q: d.wkq }); return; }
    if (d.wkmap) { const p = d.wkmap.split(','); showOnMap(+p[0], +p[1], d.wkml || ''); return; }
    if (d.wks != null) { const t = el.closest('table'), col = +d.wks, cur = SORTS[t.dataset.wkt], dir = cur && cur[0] === col ? -cur[1] : 1; SORTS[t.dataset.wkt] = [col, dir]; sortTable(t, col, dir); return; }
    if (d.wkn === 'back') step(-1); else if (d.wkn === 'fwd') step(1); else if (d.wkn === 'home') go({ v: 'home' });
    else if (d.wkn === 'random') { const pool = ORDER.filter(i => ALL[i].kind !== 'cat' && ALL[i].kind !== 'list'); go({ v: 'page', id: pool[Math.floor(Math.random() * pool.length)] }); }
  }
  let typeT = 0;
  function onInput(e) {
    const t = e.target; if (!t || !t.classList || !t.classList.contains('wk-q')) return;
    clearTimeout(typeT); typeT = setTimeout(() => {
      const q = t.value.trim(); if (!showing()) return;
      if (!q) { if (view.v === 'search') { view = hist[hi] = { v: 'home' }; paintMain(); } return; }
      if (view.v === 'search') { view.q = q; paintMain(); body().scrollTop = 0; } else go({ v: 'search', q });
    }, 90);
  }
  function onChange(e) {
    const t = e.target; if (!t || !t.dataset || t.dataset.wkf == null) return; const pg = t.closest('.wk-page'); if (!pg) return;
    (FSTATE[pg.dataset.wkp] = FSTATE[pg.dataset.wkp] || {})[t.dataset.wkf] = t.value; applyFilters(pg);
  }
  /* typing in the search box must not walk the player or cast */
  function onKey(e) {
    const t = e.target; if (!t || !t.closest || !t.closest('.wk') || !/^(INPUT|SELECT)$/.test(t.tagName)) return;
    e.stopPropagation();
    if (e.type === 'keydown' && t.classList.contains('wk-q')) { if (e.key === 'Enter') { remember(t.value); t.blur(); } else if (e.key === 'Escape') t.blur(); }
  }

  function init(x) {
    X = x;
    const wel = () => soft(() => X.welcomed(), true);
    X.menuTabs.push({ k: 'wiki', n: 'Wiki', tab: 'notebook', chip: 'Wiki', order: 60, when: wel, render: screenHTML, click });
    D.addEventListener('input', onInput); D.addEventListener('change', onChange); D.addEventListener('keydown', onKey); D.addEventListener('keyup', onKey);
  }

  /* =====================================================================================================
     CONTENT. Everything below is a table of pages. Words shared by many pages first.
     ===================================================================================================== */
  /* Numbers and names copied by hand because the file that owns them does not export them (each says where it lives).
     If one of these changes in the game, change it here; everything else on the pages is read from the data. */
  const HAND = {
    baitSecs: 60, buddyR: 14,                  // game.js useBait / buddyNear (the tier table and every luck number are read live from X.ODDS and NNTackle.LUCK)
    streakLuck: .25, wayLuck: .15, huntTier: 1.5, huntW: 5, signUp: 1,   // angling.js STREAK_RARE, SIGN_UP; ways.js LUCK; kin.js HUNT_TIER, HUNT_MUL
    goldOdds: 55, goldBait: 1.5,               // game.js makeShadow
    hook: r => Math.min(.82, Math.max(.5, .88 - r * .075)), hookFirst: 2.2, easyFish: 3,   // game.js, where a bite starts
    homeUp: [1.5, 2.5, 5, 5, 5], homeSay: 'one and a half times as likely for a common fish, two and a half for an uncommon one and five times for anything rarer', awayMul: .15,   // game.js HOME_UP, homeMul
    medal: [.5, .75, .9], sizeBonus: .25, sizeFrom: .5,     // progress.js MEDAL, SIZE_BONUS, SIZE_FROM
    hearts: [3, 8, 15, 25, 40],                // social.js HEARTS
    bigOdds: .09, bigWait: 80, bigNear: 26,    // social.js BIG_ODDS and the Big One's fight
    mile: [5, 12, 25, 40, 60, 80, 100, 130, 170, 210, 250],  // town.js MILE (the twelfth is "every kind")
    mileName: ['Flower rings in the Old Plaza', 'Lantern strings', 'An Old Plaza fountain', 'The Great Catch statue', 'Festival bunting everywhere', 'Fireworks on clear nights', 'The jelly column lights up', 'A coral garden in the Great Tank', 'Lanterns over the Surface Walk', 'The glass dome glows', 'A gold weathervane', 'The grand parade'],   // town.js MNAME
    potMin: 12, potOwn: 3,                     // finds.js POT_MS, POT_OWN
    lure: [1.6, .8], mulMax: 4, bugBaitSecs: 120, bugBait: 2.2,   // tackle.js LURE_FAVOR, LURE_REST, MAX_MUL, BUG_SECS, BUG_FAVOR
    holeMax: 2, holeLife: 240,                 // ways.js HOLE_MAX, HOLE_LIFE
    meteor: .4, meteorGold: 3, goldenHour: 2, derbyDay: 4, festivalDay: 1,   // town.js events()
    rooms: {                                   // museum.js: which waters and finds each room shows
      'museum': { name: 'Rotunda', what: 'The entrance hall, where Odalie stands and every other room begins.' },
      'museum:river': { name: 'River & Pond', waters: ['lake', 'cliff', 'river', 'pond', 'mouth'] },
      'museum:coral': { name: 'Coral Cove', waters: ['reef'] },
      'museum:tunnel': { name: 'Ocean Tunnel', waters: ['sea', 'pier', 'open'] },
      'museum:deep': { name: 'The Deep', waters: ['deep', 'cave'] },
      'museum:shells': { name: 'Collection', finds: ['shell', 'creature', 'treasure'] },
      'museum:bugs': { name: 'Bug House', finds: ['bug'] },
      'museum:records': { name: 'Hall of Records', what: 'The family\u2019s biggest catches of every kind.' }
    }
  };
  const SEASONS = () => FI().seasons || ['Spring', 'Summer', 'Autumn', 'Winter'];
  const allYear = s => !s || s.length >= 4, anyTime = p => !p || p === 'any' || p.length >= 4;
  const seasonsT = (s, l) => allYear(s) ? 'All year' : s.map(i => l ? lk('season:' + i, SEASONS()[i]) : SEASONS()[i]).join(', ');
  const partsT = (p, l) => anyTime(p) ? 'Any time' : p.map(k => l ? lk('part:' + k, PARTN()[k]) : PARTN()[k]).join(', ');
  const wxT = (w, l) => !w ? 'Any weather' : w.map(k => l ? lk('weather:' + k, cap(k)) : cap(k)).join(', ');
  const rarT = r => (FI().rarities || [])[r - 1] || '';
  /* the odds table (game.js ODDS), read live; pts(.25) = "+25", and what that many luck points alone do to the rare-and-better shares */
  const OD = () => soft(() => X.ODDS, null) || { tier: [[78, 18, 4, 0, 0], [70, 21, 7.5, 1.5, 0], [64, 23, 9.5, 3, .5], [60, 24, 11, 4.4, .6]], cap: 2.2, capU: 1.4, unc: .4, weather: { rain: .25, storm: .5, fog: .15, snow: .05 }, bait: .3, buddy: .25, legendW: 8, legend: 1.5, legendMax: 2, fin: { dry: .3, w: { rain: 4, storm: 6 }, lean: { rain: 1.2, storm: 1.35 }, leanLeg: { rain: 2, storm: 2.5 } }, dry: 20, long: 60 };
  const TL = () => soft(() => W.NNTackle.LUCK, null) || { bug: [.15, .25, .35, .5, .65], place: .2, lure: .25, lures: { reed: [], plumb: [] }, clover: .2 };
  const pts = v => '+' + Math.round(v * 100), bendT = v => { const c = OD().cap; return '×' + (Math.round((1 + (c - 1) * (1 - Math.exp(-v / (c - 1)))) * 100) / 100); };
  const shareT = v => (Math.round(v * 10) / 10) + '%', isFin = f => soft(() => X.isFin(f), false);
  const waterN = k => (FI().waters || {})[k] || k;
  const BANDS = ['the Shallows', 'Blue water', 'The deep'];
  const WAYS = { fly: 'Fly fishing', ice: 'Ice fishing', lantern: 'Lantern fishing' };
  const sellFish = (f, g) => Math.round(soft(() => EC().sellFish(f, g), f.price));
  const sellFind = f => soft(() => EC().sellFind(f), f.price);
  const xz = p => p && typeof p.x === 'number' && typeof p.z === 'number' ? { x: p.x, z: p.z } : null;
  const spot = k => xz(SPOTS()[k]) || xz(soft(() => WD().place(k), null));
  const slug = s => norm(s).replace(/ /g, '_');
  function districtAt(p) { if (!p) return null; let best = null, bd = 1e9; for (const d of DIST()) { const q = Math.hypot(d.x - p.x, d.z - p.z); if (q < bd) { bd = q; best = d; } } return best ? 'district:' + slug(best.label) : null; }
  const roomOfWater = w => Object.keys(HAND.rooms).find(k => (HAND.rooms[k].waters || []).includes(w));
  const roomOfFind = kind => Object.keys(HAND.rooms).find(k => (HAND.rooms[k].finds || []).includes(kind));
  const thingLink = id => fishBy(id) ? lk('fish:' + id) : findBy(id) ? lk('find:' + id) : id;
  /* a NEEDS row in plain words, with links (not the player's own numbers: X.needText does that in "Your record") */
  function needsT(key) {
    const row = (EC().NEEDS || {})[key]; if (!row) return '';
    const WHEN = { alone: 'nobody else on the island', winter: lk('season:3', 'winter'), lowtide: lk('topic:tide', 'low tide'), snorkel: 'daylight from spring to autumn, and no storm' };
    return list((row.needs || []).map(n => n.cost ? sh(EC().cost(key)) : n.shells ? sh(n.shells) : n.kinds ? `${n.kinds} kinds of fish found` : n.finds ? `${n.finds} kinds of finds found` : n.caught ? `${n.caught} fish caught` :
      n.has ? 'the ' + ((EC().NEEDS[n.has] || {}).name || n.has) : n.proj ? `the ${lk('project:' + n.proj)} built` : n.home ? `the ${lk('home:' + n.home)} built` : n.book ? `the ${lk('topic:bank', 'home book')} clear` : n.hearts ? `${n.hearts} hearts with ${n.who ? cap(n.who) : 'an islander'}` : n.when ? (WHEN[n.when] || n.when) : '').filter(Boolean));
  }
  const mine = key => soft(() => X.owns(key) ? 'You have it.' : (t => t ? 'You still need: ' + t + '.' : 'Nothing stands in your way.')(X.needText(key, { plain: 1 })), '');

  /* ---------- fish ---------- */
  function fishRows(fs, o) {
    o = o || {}; const pics = fs.length <= 60, cols = (pics ? [''] : []).concat(['Fish'], o.water ? ['Water'] : [], ['Rarity', 'Seasons', 'Time', 'Weather', 'Rod', 'Biggest', 'Sells']);
    const rows = fs.map(f => (pics ? [{ pic: ['fish', f.id] }] : []).concat([lk('fish:' + f.id)], o.water ? [lk('water:' + f.water)] : [], [{ t: rarT(f.rarity), v: f.rarity }, { t: seasonsT(f.seasons), v: allYear(f.seasons) ? 9 : f.seasons[0] }, partsT(f.parts), wxT(f.weather), { t: (RODS()[f.rod] || {}).name || '', v: f.rod }, { t: f.size[1] + ' cm', v: f.size[1] }, { t: num(sellFish(f)), v: sellFish(f) }]));
    const tags = fs.map(f => ({ water: f.water, season: allYear(f.seasons) ? '*' : f.seasons.join(' '), part: anyTime(f.parts) ? '*' : f.parts.join(' '), weather: f.weather ? f.weather.join(' ') : '*', rod: [0, 1, 2, 3].filter(i => i >= f.rod).join(' '), rarity: f.rarity }));
    const filters = (o.water ? [{ k: 'water', label: 'Water', opts: Object.keys(FI().waters || {}).map(k => [k, waterN(k)]) }] : []).concat([
      { k: 'season', label: 'Season', opts: SEASONS().map((n, i) => [i, n]) }, { k: 'part', label: 'Time', opts: (FI().parts || []).map(k => [k, PARTN()[k]]) },
      { k: 'weather', label: 'Weather', opts: (FI().weathers || []).map(k => [k, cap(k)]) }, { k: 'rod', label: 'Rod you hold', opts: RODS().map((r, i) => [i, r.name]) }, { k: 'rarity', label: 'Rarity', opts: (FI().rarities || []).map((n, i) => [i + 1, n]) }]);
    return { cols, rows, tags, filters: fs.length > 8 ? filters : null };
  }
  function fishDoc(f) {
    const K = soft(() => X.FIGHT, null), r = f.rarity - 1, BIG = soft(() => X.BIG_ID, 'the_big_one'), home = (FI().homes || {})[f.id], only = home && home.endsWith('!'), hk = home ? home.replace('!', '') : null;
    const st = hk ? 'stretch:' + f.water + ':' + hk : null, sell = sellFish(f), gold = sellFish(f, true), big = f.id === BIG;
    const box = [['Water', lk('water:' + f.water)], st ? ['Home stretch', lk(st) + (only ? ' (only here)' : ' (mostly here)')] : null, ['Seasons', seasonsT(f.seasons, 1)], ['Time of day', partsT(f.parts, 1)], ['Weather', wxT(f.weather, 1)],
      ['Rarity', `${rarT(f.rarity)} ${'★'.repeat(f.rarity)}`], ['Rod', lk('rod:' + f.rod) + (f.rod < RODS().length - 1 ? ' or better' : '')], f.need ? ['Way', lk('way:' + f.need)] : null, f.band != null ? ['Depth', BANDS[f.band]] : null,
      ['Size', `${f.size[0]} to ${f.size[1]} cm`], ['Shadow', (FI().shadows || [])[f.shadow - 1] || ''], ['Fight', `${f.fight} out of 10`], ['Sells for', `${num(sell)} shells`], ['Golden one', `${num(gold)} shells`]];
    const how = [];
    if (big) how.push(`This one never turns up like other fish. Read ${lk('topic:bigone')} for how the whole family lands it together.`);
    how.push(`**Where.** ${f.water === 'open' ? `Row out to the ${lk('water:open')}` : f.water === 'cave' ? `Row to the ${lk('water:cave')} at ${lk('topic:tide', 'low tide')}` : `Fish in the ${lk('water:' + f.water)}`}` + (f.band != null ? ` and lower your line to **${BANDS[f.band]}**.` : '.') +
      (f.water === 'cave' && !anyTime(f.parts) && f.parts.some(k => !soft(() => W.NNVoyage.lowTide({ part: k }), true)) ? (f.parts.some(k => soft(() => W.NNVoyage.lowTide({ part: k }), false)) ? ' You may stay on the islet after the tide comes in, so its other hours can be fished by waiting there.' : ' It is never out at low tide itself: row over at low tide and wait on the islet until its hour comes (staying is allowed, and so is rowing home).') : '') +
      (st ? (only ? ` It is only ever met in ${lk(st)}.` : ` It swims the whole water, but it is ${HAND.homeUp[f.rarity - 1]} times as likely in ${lk(st)} and scarce (about ${pct(HAND.awayMul)} as likely) anywhere else.`) : ''));
    how.push(`**When.** ${allYear(f.seasons) ? 'All year round' : 'In ' + list(f.seasons.map(i => lk('season:' + i, SEASONS()[i].toLowerCase())))}, ${anyTime(f.parts) ? 'at any time of day' : 'in the ' + list(f.parts.map(k => lk('part:' + k, PARTN()[k].toLowerCase())))}, ${f.weather ? 'and only in ' + list(f.weather.map(k => lk('weather:' + k, k))) + ' weather' : 'in any weather'}.`);
    how.push(`**With what.** ${f.rod ? `It only bites for the ${lk('rod:' + f.rod)}${f.rod < RODS().length - 1 ? ' or a better rod' : ''}.` : 'Any rod will do.'}` + (f.need === 'fly' ? ` It feeds at the surface, so it only takes a fly: you need the ${lk('way:fly', 'Fly Rod kit')}.` : f.need === 'ice' ? ` It is only caught ${lk('way:ice', 'through a hole in the ice')}, in winter.` : f.need === 'lantern' ? ` It only comes to the light of the ${lk('way:lantern', 'Fishing Lantern')} at night.` : ''));
    how.push(`**What to look for.** A ${((FI().shadows || [])[f.shadow - 1] || '').toLowerCase()} shadow${f.shadow >= 6 ? ' with a fin above the water' : ''}. ` + (() => { const rows = OD().tier.map((t, i) => [i, t[r]]).filter(q => q[0] >= f.rod && q[1] > 0 && RODS()[q[0]]); return rows.length ? `${cap(rarT(f.rarity).toLowerCase())} fish are ${list(rows.map(q => `${shareT(q[1])} of what swims up with the ${RODS()[q[0]].name}`))}, shared among the ${rarT(f.rarity).toLowerCase()} kinds that are out in that water at that moment (see ${lk('topic:rarity')}).` : `See ${lk('topic:rarity')} for the odds.`; })());
    if (isFin(f) && (!f.weather || f.weather.includes('rain') || f.weather.includes('storm'))) how.push(`**A big fin.** When it rains, the big fins come close to shore: in dry weather it keeps out deep and is met far less often, in ${lk('weather:rain', 'rain')} it counts ${OD().fin.w.rain} times among the ${rarT(f.rarity).toLowerCase()} fish out with it, in a ${lk('weather:storm', 'storm')} ${OD().fin.w.storm} times, and ${rarT(f.rarity).toLowerCase()} fish as a whole turn up more often there (see ${lk('topic:rarity')}).`);
    if (K && !big) { const hi = K.hi[r] - K.sizeHi * (f.shadow - 1); how.push(`**The fight.** You have about ${sec(HAND.hook(f.rarity))} to hook the bite. With the ${lk('rod:0')} the green part of the meter runs from ${pct(K.lo[r])} to ${pct(hi)}; about ${pct(K.surgeP[r])} of its pulls are runs, each with roughly ${sec(K.tell[r])} of warning, and a slack line lets the hook work loose after ${sec(K.slack[r])}. More in ${lk('topic:fight')}.`); }
    if (f.rarity >= 5 && !big) how.push(`It is a legend. Islanders give clues to it, and with all three it is far more likely: see ${lk('topic:legends')}.`);
    const proj = (EC().PROJECTS || []).filter(p => (p.gather || []).some(g => g.ids.includes(f.id))), room = roomOfWater(f.water);
    const uses = [room ? `Museum: once you give one to Odalie it swims in the ${lk('room:' + room, HAND.rooms[room].name + ' room')}.` : null, `Collection: it counts toward ${lk('line:w_' + f.water, 'the ' + waterN(f.water) + ' line')}.`].concat(proj.map(p => `Family project: the ${lk('project:' + p.id)} asks for it.`), [`Family aquarium: any one of the family can give one (${lk('topic:aquarium')}).`]).filter(Boolean);
    return { box, secs: [{ h: 'How to catch it', p: how }, { h: 'What it is worth', p: [`Barnaby pays ${sh(sell)} for an ordinary one and up to ${sh(sell * (1 + HAND.sizeBonus))} for one at the very top of its size range. A ${lk('topic:golden', 'golden')} one is worth ${sh(gold)}. On the ${lk('topic:wanted', 'wanted list')} it pays double. Details in ${lk('topic:selling')}.`] },
      { h: 'Where it belongs', ul: uses }, f.fact ? { h: 'Odalie\u2019s note', p: [f.fact] } : null],
      see: ['water:' + f.water, 'rod:' + f.rod, f.need ? 'way:' + f.need : null, 'topic:fight', 'list:fish'] };
  }
  function fishRec(f) { const j = save().journal && save().journal[f.id]; if (!j) return ['Not caught yet.']; const m = soft(() => X.medalOf(f.id), 0);
    return [`Caught: ${j.n || 1}`, `Biggest: ${j.best} cm`, j.small ? `Smallest: ${j.small} cm` : null, j.gold ? `Golden: ${j.gold}` : null, m ? `Medal: ${['', 'bronze', 'silver', 'gold'][m]}` : null, (save().museum || []).includes(f.id) ? 'In the museum' : 'Not in the museum yet'].filter(Boolean); }
  function kFish() {
    for (const f of FISH()) add('fish:' + f.id, 'fish', 'fish', f.name, `A ${rarT(f.rarity).toLowerCase()} fish of the ${waterN(f.water)}. ${seasonsT(f.seasons)} · ${partsT(f.parts)} · ${wxT(f.weather)}.`, () => fishDoc(f), { pic: ['fish', f.id], keys: waterN(f.water) + ' fish ' + (f.art ? f.art.body : ''), rec: () => fishRec(f) });
    add('list:fish', 'list', 'fish', 'Fish table', 'Every fish on the island in one table. Filter it by water, season, time, weather, rod and rarity, and sort any column.', () => ({ secs: [{ p: [`${FISH().length} fish in ${Object.keys(FI().waters || {}).length} waters.`, 'Choose filters to narrow the table. “Rod you hold” shows everything that rod can catch.'], table: fishRows(FISH(), { water: 1 }) }], see: ['topic:rarity', 'topic:clock', 'topic:rods'] }), { pic: ['e', '📋'], keys: 'all fish list by water season time weather every species catch' });
    add('list:legends', 'list', 'fish', 'The legends', 'The legendary fish of the island, one or two to a water.', () => ({ secs: [{ table: fishRows(FISH().filter(f => f.rarity >= 5), { water: 1 }) }], see: ['topic:legends', 'rod:3'] }), { pic: ['e', '👑'], keys: 'legendary fish list' });
  }

  /* ---------- finds: bugs, sea creatures, shells, treasures ---------- */
  /* GUIDE WORDS (hand-written): how each place and each way of moving is dealt with */
  const FIND_HOW = {
    beach: 'It lies on the sand. Walk the beaches and pick it up; the sand is re-laid twice in every part of the day (roughly every half hour to an hour), with more after rain.', flowers: 'It visits flowers. Tiptoe up and swing the net.', trees: 'It sits on a tree trunk. Come at it slowly from the side it is on.', water: 'It skims over ponds and rivers. Wait on the bank for it to come close.',
    grass: 'It sits in the grass. Tiptoe up and swing the net.', lights: 'It circles the lanterns after dark.', ground: 'It walks on paths and open ground.', rocks: 'It suns itself on stones.', logs: 'It hides under small stones and logs. Nudge one that wobbles, then net it quickly.', pondtop: 'It rides on the surface of the pond and the river; none are about when the water is frozen.',
    tidepool: `It potters at the water\u2019s edge in the mornings and evenings. Walk up calmly and catch it by hand (see ${lk('topic:handcatch', 'Catching sea creatures')}).`, rockpool: `It sits in a rock pool, which only shows at ${lk('topic:tide', 'low tide')}. Kneel at the pool and catch it by hand.`, wrack: 'It shelters under heaps of washed-up seaweed and driftwood, which appear in rain or a storm and stay for the part of the day after. Nudge a heap, then catch what was hiding by hand.', bank: 'It creeps along river, pond and lake edges by day. Catch it by hand at the water\u2019s edge.', glow: 'It glows at the sea\u2019s edge at night. Catch it by hand.',
    pot_salt: `It climbs into a ${lk('topic:pots', 'crab pot')} left in the sea.`, pot_fresh: `It climbs into a ${lk('topic:pots', 'crab pot')} left in a river, pond or lake.`, pot_open: `It climbs into a ${lk('topic:pots', 'crab pot')} dropped on the ${lk('water:open')}.`, pot_cave: `It climbs into a ${lk('topic:pots', 'crab pot')} left in the ${lk('water:cave')} pool.`,
    dig: `It is buried. A ${lk('topic:bottles', 'map from a bottle')} marks the spot with an X; stand on it and dig.`, star: `It falls on ${lk('topic:meteor', 'meteor nights')} and lies glowing on the grass.`
  };
  const MOVE_HOW = { crawl: 'Walks about in little runs. Get ahead of it, or wait for it to pause.', snail: 'Slow and shy. Rush it and it tucks itself in for a while.', climb: 'Climbs up, down and round the trunk. Wait until it is low and on your side.', hop: 'Hops away when you come near, but tires after a few hops.',
    patrol: 'Flies a round between perches. Wait by one, or net it as it passes low.', skate: 'Glides about on the water. Wait on the bank until it drifts close.', hide: 'Hides under stones and logs. Nudge one that wobbles, then be quick.', rustle: 'A shiver in the grass. Tiptoe up until it peeks out.', swarm: 'Dances in a little cloud. One swing catches one.' };
  const FIND_LIST = { bug: 'list:bugs', creature: 'list:creatures', shell: 'list:shells', treasure: 'list:treasures' }, FIND_LINE = { bug: 'bugs', creature: 'creatures', shell: 'shells', treasure: 'treasures' };
  const HAND_WHERE = { tidepool: 1, rockpool: 1, wrack: 1, bank: 1, glow: 1 };   // sea creatures caught by hand (NNFinds.tp), not from a pot
  const KIND1 = { bug: 'bug', creature: 'sea creature', shell: 'beach find', treasure: 'treasure' };
  const whereT = f => (((NI().wheres || {})[f.kind]) || {})[f.where] || '';
  function findDoc(f) {
    const lives = soft(() => W.NNFinds.homeOf(f.id), ''), sell = sellFind(f), room = roomOfFind(f.kind);
    const proj = (EC().PROJECTS || []).filter(p => (p.gather || []).some(g => g.ids.includes(f.id)));
    const how = [FIND_HOW[f.where] || whereT(f) + '.'];
    if (lives) how.push(`It turns up ${lives}.`);
    how.push(`It is about ${allYear(f.seasons) ? 'all year' : 'in ' + list(f.seasons.map(i => lk('season:' + i, SEASONS()[i].toLowerCase())))}, ${anyTime(f.parts) ? 'at any time of day' : 'in the ' + list(f.parts.map(k => lk('part:' + k, PARTN()[k].toLowerCase())))}, ${f.weather ? 'only in ' + list(f.weather.map(k => lk('weather:' + k, k))) + ' weather' : 'in any weather'}.`);
    if (f.kind === 'bug') how.push((f.move ? MOVE_HOW[f.move] + ' ' : 'It sits still until it notices you. ') + (f.rarity >= 3 ? 'It is a wary one: tiptoe yourself, and expect it to dodge a swing now and then.' : 'Close up you tiptoe by yourself.') + ` More in ${lk('topic:bugs')}.`);
    if (f.kind === 'creature' && HAND_WHERE[f.where]) { const tk = soft(() => W.NNFinds.tp.kind(f), ''); if (tk === 'line' || tk === 'hands') how.push(`Caught with ${tk === 'line' ? 'a hand line' : 'gentle hands'}. More in ${lk('topic:handcatch')}.`); }
    return { box: [['Kind', lk(FIND_LIST[f.kind], (NI().kinds || {})[f.kind] || f.kind)], ['Found', whereT(f)], lives ? ['Lives', cap(lives)] : null, ['Seasons', seasonsT(f.seasons, 1)], ['Time of day', partsT(f.parts, 1)], ['Weather', wxT(f.weather, 1)], ['Rarity', `${(NI().rarities || [])[f.rarity - 1] || ''} ${'★'.repeat(f.rarity)}`], f.move ? ['Behaviour', cap(f.move)] : null, ['Sells for', sh(sell)]],
      secs: [{ h: f.kind === 'bug' ? 'How to catch it' : 'How to find it', p: how }, { h: 'What it is for', ul: [`Barnaby pays ${sh(sell)}, double when it is on the ${lk('topic:wanted', 'wanted list')}.`, room ? `Museum: Odalie shows it in the ${lk('room:' + room, HAND.rooms[room].name + ' room')}.` : null, `Collection: it counts toward ${lk('line:' + FIND_LINE[f.kind], 'its collection line')}.`,
        f.kind === 'bug' ? `Bait: a netted bug can go on your hook (${lk('topic:tackle')}).` : null, f.kind === 'creature' ? `It can live on the floor of a tank at home, and be given to the ${lk('topic:aquarium', 'family aquarium')}.` : null, f.kind === 'shell' || f.kind === 'treasure' ? `It can sit in a tank as an ornament, or on a pedestal or shelf at home.` : null].concat(proj.map(p => `Family project: the ${lk('project:' + p.id)} asks for it.`)).filter(Boolean) }, f.fact ? { h: 'Odalie\u2019s note', p: [f.fact] } : null],
      see: [FIND_LIST[f.kind], f.kind === 'bug' ? 'topic:bugs' : f.kind === 'creature' ? 'topic:creatures' : f.kind === 'shell' ? 'topic:beach' : 'topic:bottles', 'topic:selling'] };
  }
  function findRows(fs) {
    const pics = fs.length <= 70;
    return { cols: (pics ? [''] : []).concat(['Name', 'Rarity', 'Found', 'Seasons', 'Time', 'Weather', 'Behaviour', 'Sells']),
      rows: fs.map(f => (pics ? [{ pic: ['find', f.id] }] : []).concat([lk('find:' + f.id), { t: (NI().rarities || [])[f.rarity - 1] || '', v: f.rarity }, whereT(f), { t: seasonsT(f.seasons), v: allYear(f.seasons) ? 9 : f.seasons[0] }, partsT(f.parts), wxT(f.weather), f.move ? cap(f.move) : '', { t: num(sellFind(f)), v: sellFind(f) }])),
      tags: fs.map(f => ({ season: allYear(f.seasons) ? '*' : f.seasons.join(' '), part: anyTime(f.parts) ? '*' : f.parts.join(' '), weather: f.weather ? f.weather.join(' ') : '*', where: f.where })),
      filters: [{ k: 'season', label: 'Season', opts: SEASONS().map((n, i) => [i, n]) }, { k: 'part', label: 'Time', opts: (NI().parts || []).map(k => [k, PARTN()[k]]) }, { k: 'weather', label: 'Weather', opts: (NI().weathers || []).map(k => [k, cap(k)]) },
        { k: 'where', label: 'Found', opts: Object.keys((NI().wheres || {})[fs[0] ? fs[0].kind : 'bug'] || {}).map(k => [k, (NI().wheres[fs[0].kind])[k]]) }] };
  }
  function kFinds() {
    for (const f of FINDS()) add('find:' + f.id, 'find', 'finds', f.name, `A ${((NI().rarities || [])[f.rarity - 1] || '').toLowerCase()} ${KIND1[f.kind] || 'find'}. ${whereT(f)}. ${seasonsT(f.seasons)} · ${partsT(f.parts)} · ${wxT(f.weather)}.`, () => findDoc(f),
      { pic: ['find', f.id], keys: (KIND1[f.kind] || '') + ' ' + ((NI().kinds || {})[f.kind] || '') + ' ' + (f.move || ''), rec: () => { const j = save().finds && save().finds[f.id]; return j ? [`Found: ${j.n || 1}`, (save().museumF || []).includes(f.id) ? 'In the museum' : 'Not in the museum yet'] : ['Not found yet.']; } });
    const L = [['bugs', 'bug', 'Bug table', 'Every bug, where it lives and how it behaves.', '🦋'], ['creatures', 'creature', 'Sea creature table', 'Every sea creature and where to look for it.', '🦀'], ['shells', 'shell', 'Shell and beach find table', 'Everything that washes up on the sand.', '🐚'], ['treasures', 'treasure', 'Treasure table', 'Buried treasure and fallen stars.', '💎']];
    for (const [id, kind, title, sum, e] of L) add('list:' + id, 'list', 'finds', title, sum, () => { const fs = FINDS().filter(f => f.kind === kind); return { secs: [{ p: [`${fs.length} kinds.`], table: findRows(fs) }], see: ['line:' + FIND_LINE[kind], kind === 'bug' ? 'topic:bugs' : kind === 'creature' ? 'topic:creatures' : kind === 'shell' ? 'topic:beach' : 'topic:bottles'] }; }, { pic: ['e', e], keys: kind + ' list all every' });
  }

  /* ---------- waters, stretches, districts, places ---------- */
  /* GUIDE WORDS (hand-written): one line on reaching each water */
  const WATER_HOW = { sea: 'Cast from any beach on the island.', pier: 'Walk out along the pier in the harbour and cast from the boards.', mouth: 'Where the river runs into the sea, by the marsh.', river: 'The river crosses the lower island; cast from either bank or from a bridge.', pond: 'A small, still pond. It keeps only a fish or two at a time.',
    cliff: `The river on the upper island. Walk up the long way round, or ride the ${lk('project:lift')} once the family has mended it.`, lake: 'A still lake on the upper island. It freezes in winter.', reef: 'The warm shallows of the cove on the east shore.', deep: 'The deep water round the lighthouse, reached by the boardwalk.',
    cave: `A grotto pool on a rocky islet. Row there from the pier, at ${lk('topic:tide', 'low tide')} only (${lk('topic:boat')}). Once there you may stay as long as you like, through the high tide too, so every cave fish can be caught whatever hours it keeps.`, open: `Far out from the pier by rowboat, at any tide. There are no shadows: you lower a line through three depths (${lk('topic:boat')}).` };
  const WATER_ICON = { sea: '🌊', pier: '⚓', mouth: '🌾', river: '🏞️', pond: '🪷', cliff: '⛰️', lake: '🏔️', reef: '🪸', deep: '🗼', cave: '💎', open: '⛵' };
  function waterDoc(k) {
    const fs = FISH().filter(f => f.water === k), by = [1, 2, 3, 4, 5].map(r => fs.filter(f => f.rarity === r).length), st = (FI().stretches || {})[k], p = xz(((WD().WATERS || {})[k] || {}).label), dist = districtAt(p), room = roomOfWater(k);
    const ways = Object.keys(WAYS).filter(w => fs.some(f => f.need === w)), rods = RODS().map((r, i) => [i, fs.filter(f => f.rod === i).length]).filter(a => a[1]);
    return { map: p, box: [['Fish', fs.length], ['By rarity', by.map((n, i) => n ? `${n} ${rarT(i + 1).toLowerCase()}` : '').filter(Boolean).join(', ')], dist ? ['Nearest district', lk(dist)] : null, ['Rods', rods.map(a => `${lk('rod:' + a[0])} ${a[1]}`).join(', ')], ways.length ? ['Special ways', ways.map(w => lk('way:' + w)).join(', ')] : null, room ? ['Museum room', lk('room:' + room)] : null, ['Collection', lk('line:w_' + k)]],
      secs: [{ h: 'Getting there', p: [WATER_HOW[k] || ''] }, st ? { h: 'Stretches', p: [`Some fish of this water belong to one stretch of it. A fish at home is likelier there: ${HAND.homeSay}.`], ul: Object.keys(st).map(s => `${lk('stretch:' + k + ':' + s)}: ${list(fs.filter(f => ((FI().homes || {})[f.id] || '').replace('!', '') === s).map(f => lk('fish:' + f.id))) || 'no fish of its own'}`) } : null,
        { h: 'Fish of this water', table: fishRows(fs) }], see: ['list:fish', 'topic:calm', 'topic:casting'] };
  }
  function kPlaces() {
    for (const k of Object.keys(FI().waters || {})) add('water:' + k, 'water', 'places', waterN(k), `One of the island\u2019s ${Object.keys(FI().waters).length} waters, with ${FISH().filter(f => f.water === k).length} kinds of fish of its own.`, () => waterDoc(k), { pic: ['e', WATER_ICON[k] || '🌊'], keys: 'water fishing spot where ' + k, rec: () => soft(() => { const c = X.coll('w_' + k); return [`Kinds found here: ${c.n} of ${c.total}`]; }, null) });
    const ST = FI().stretches || {};
    for (const w of Object.keys(ST)) for (const s of Object.keys(ST[w])) { const row = ST[w][s];
      add('stretch:' + w + ':' + s, 'stretch', 'places', cap(row.name.replace(/^the /, '')), `A stretch of the ${waterN(w)} with fish of its own.`, () => {
        const fs = FISH().filter(f => f.water === w && ((FI().homes || {})[f.id] || '').replace('!', '') === s), marks = (row.at || []).map(n => n.indexOf('water:') === 0 ? xz((((WD().WATERS || {})[n.slice(6)]) || {}).label) : spot(n) || xz((SPOTS().plots || {})[n])).filter(Boolean);
        return { map: marks[0] || null, box: [['Water', lk('water:' + w)], ['Fish at home', fs.length], marks[0] && districtAt(marks[0]) ? ['Near', lk(districtAt(marks[0]))] : null, row.tier ? ['Where', row.tier === 'top' ? 'Above the upper falls' : 'Below the upper falls'] : null],
          secs: [{ p: [`A fish whose home is here is likelier on this stretch than its rarity alone would make it (${HAND.homeSay}), and only about ${pct(HAND.awayMul)} as likely on the rest of the ${lk('water:' + w)}. A few fish are never met anywhere else; they are marked “only here” on their own pages.`, `Fish with no home stretch swim the whole water, this stretch included.`] }, { h: 'Fish at home here', table: fishRows(fs) }], see: ['water:' + w] }; }, { pic: ['e', WATER_ICON[w] || '🌊'], keys: 'stretch reach home ' + waterN(w) }); }
    for (const d of DIST()) { const id = 'district:' + slug(d.label);
      add(id, 'district', 'places', d.label, 'A district of the island.', () => {
        const here = ORDER.filter(i => ALL[i].kind === 'place' && ALL[i].at && districtAt(ALL[i].at) === id), waters = Object.keys(FI().waters || {}).filter(k => districtAt(xz(((WD().WATERS || {})[k] || {}).label)) === id), projs = (EC().PROJECTS || []).filter(p => districtAt(xz((SPOTS().plots || {})[p.plot])) === id);
        return { map: xz(d), box: [['Places', here.length], waters.length ? ['Waters', waters.map(k => lk('water:' + k)).join(', ')] : null], secs: [here.length ? { h: 'Places here', ul: here.map(i => `${lk(i)}: ${ALL[i].sum}`) } : null, projs.length ? { h: 'Family projects here', ul: projs.map(p => `${lk('project:' + p.id)}: ${p.what}`) } : null,
          { p: [`Districts are the names written large on the ${lk('topic:map', 'map')}. A place is listed under the district whose name is nearest to it.`] }], see: ['topic:map'] }; }, { pic: ['e', '🧭'], keys: 'district area part of the island where' }); }
    for (const k of Object.keys(PLACES)) { const at = spot(k); if (!at) continue; const P = PLACES[k];
      add('place:' + k, 'place', 'places', P[0], P[1], () => ({ map: at, box: [districtAt(at) ? ['District', lk(districtAt(at))] : null], secs: [{ p: [P[2] || P[1]] }], see: P[3] || [] }), { pic: ['e', P[4] || '📍'], keys: 'place where ' + (P[5] || '') }); ALL['place:' + k] && (ALL['place:' + k].at = at); }
  }
  /* GUIDE WORDS (hand-written): the named places. key = a name in NNWorld.SPOTS (the position comes from there).
     [title, one line, longer words, see also, icon, extra search words] */
  const PLACES = {
    plaza: ['Old Plaza', 'The square at the heart of the island, with the notice board.', `The square where a new islander first arrives. The ${lk('place:board')} stands here, and the family aquarium\u2019s gifts to the island (flower rings, lanterns, a fountain, a statue) appear here as it fills.`, ['place:board', 'topic:aquarium'], '⛲', 'square centre town'],
    board: ['Notice Board', 'Today\u2019s events, the weather ahead, the tourney, the derby and the family quest.', `Read it for what is on today and what is coming: the island calendar, the weather ahead, the weekly tourney fish, the derby, the family quest and Barnaby\u2019s wanted list.`, ['topic:events', 'topic:tourney', 'topic:quests', 'topic:wanted'], '📌', 'events calendar'],
    shop: ['Barnaby\u2019s General Store', 'A walk-in store beside his old stall in Harbour Village: sell your catch, and buy bait, crab pots and the Hourglass Spell.', null, ['shop:barnaby', 'person:barnaby'], '🏪', 'sell store'],
    tackle: ['Tackle Shop', 'Bramble\u2019s shop: rods, lures and kits.', null, ['shop:tackle'], '🎣', 'rods lures'],
    tailor: ['Needle & Thread', 'Fennel\u2019s tailor shop: hats, outfits and accessories, and a dressing room at the mirror.', null, ['shop:tailor'], '🧵', 'tailor clothes wardrobe'],
    workshop: ['The Workshop', 'Oakley\u2019s furniture workshop, and where your home grows.', null, ['shop:workshop', 'topic:home'], '🪑', 'furniture oakley'],
    bank: ['Shell Bank', 'Penny Thistle keeps your savings and your home book.', null, ['topic:bank'], '🏦', 'savings loan'],
    hall: ['Town Hall', 'Mayor Quill and the family projects.', null, ['topic:projects', 'place:projectBoard'], '🏛️', 'mayor projects'],
    projectBoard: ['Project Board', 'Shows the family project under way and how far along it is.', null, ['topic:projects'], '📋', 'projects'],
    booth: ['Info Booth', 'Dot the mouse answers questions about the island.', `Ask Dot anything. For how the island works she answers plainly; for things you have not found yet she gives a nudge and names the wiki page to read.`, ['person:booth'], 'ℹ️', 'help ask dot questions'],
    museum: ['Museum', 'Odalie\u2019s museum: tanks for every water, cabinets for every find.', null, ['topic:museum'], '🏛️', 'odalie donate'],
    aqua: ['Family Aquarium', 'The aquarium the whole family fills together.', null, ['topic:aquarium'], '🐠', 'aquarium family tank'],
    nook: ['Your home', 'Your own cabin on Nook Lane.', null, ['topic:home', 'topic:decorating', 'topic:together'], '🏡', 'house cabin nook'],
    pierEnd: ['The Pier', 'The long pier in the harbour: deeper water, and the rowboat.', null, ['water:pier', 'topic:boat', 'topic:bigone'], '⚓', 'pier harbour'],
    boat: ['The rowboat', 'Tied up at the pier. It rows to the Sea Cave and the Open Sea.', null, ['topic:boat'], '🚣', 'row boat'],
    ferry: ['Ferry landing', 'Skipper Gus\u2019s ferry is tied up for now.', `The ferry is not running yet. Skipper Gus will tell you so himself.`, ['person:ferry'], '⛴️', 'ferry'],
    inn: ['The Inn', 'Rosalind\u2019s inn. No guests yet.', `The inn is not open to visitors yet. Rosalind is airing the beds.`, ['person:inn'], '🛏️', 'inn rosalind'],
    green: ['Festival Green', 'The green where Banjo tunes up for festival days.', null, ['person:green', 'topic:festival'], '🎪', 'festival music'],
    teaHut: ['Tea Hut', 'Mirabel\u2019s tea hut. The tea is still steeping.', null, ['person:teaHut'], '🍵', 'tea'],
    hotSpring: ['Hot Spring', 'A warm pool high on the island, kept by Yuzu. Stand by the edge and rest.', null, ['person:hotSpring'], '♨️', 'rest spring'],
    snorkel: ['Snorkel rack', 'On the Coral Cove beach: take a mask and look under the water.', null, ['topic:snorkel', 'water:reef'], '🤿', 'snorkel swim'],
    lake: ['Mountain Lake shore', 'The still lake of the upper island.', null, ['water:lake', 'way:ice'], '🏔️', ''],
    reef: ['Coral Cove', 'The warm cove on the east shore.', null, ['water:reef', 'topic:snorkel'], '🪸', 'cove'],
    point: ['Lighthouse', 'The lighthouse and the deep water round it.', null, ['water:deep', 'project:lamp'], '🗼', 'lighthouse'],
    cave: ['Sea Cave landing', 'Where the rowboat lands on the cave islet.', null, ['water:cave', 'topic:boat', 'topic:tide'], '💎', 'cave islet'],
    riverbank: ['Riverbank', 'The river bank by the plaza.', null, ['water:river'], '🏞️', ''],
    marshBridge: ['Marsh Bridge', 'The bridge over the river in the Reedy Marsh.', null, ['water:river', 'water:mouth'], '🌉', ''],
    longStrand: ['Long Strand', 'The long beach of the south-east shore.', null, ['water:sea', 'topic:beach'], '🏖️', 'beach'],
    westPoint: ['West Point', 'The far western headland.', null, ['water:sea', 'project:windmill'], '🧭', ''],
    northCape: ['North Cape', 'The north-eastern headland.', null, ['water:sea'], '🧭', ''],
    marshShore: ['Marsh shore', 'The shore below the Reedy Marsh.', null, ['water:sea', 'topic:beach'], '🌾', ''],
    northShore: ['North shore', 'The quiet shore of the north.', null, ['water:sea', 'topic:beach'], '🏖️', ''],
    gullsRest: ['Gull\u2019s Rest', 'A lookout over the east coast.', `A lookout. Stand there and choose “Look out” for the view.`, [], '🔭', 'lookout view'],
    lookoutCave: ['Cave Lookout', 'A lookout toward the Sea Cave islet.', `A lookout. At low tide you can see the islet\u2019s dark doorway from here.`, ['water:cave'], '🔭', 'lookout view'],
    summit: ['The Summit', 'The highest ground, up in Cloudtop.', null, [], '⛰️', 'peak top'],
    greatTree: ['The Great Tree', 'The old giant of Whisper Woods.', null, [], '🌳', 'landmark'],
    standingStone: ['The Standing Stone', 'A lone stone on the North Cape.', null, [], '🗿', 'landmark'],
    liftBottom: ['Old Lift (foot)', 'The foot of the lift up to the Highlands.', null, ['project:lift'], '🛗', 'lift'],
    liftTop: ['Old Lift (top)', 'The top of the lift, in the Highlands.', null, ['project:lift'], '🛗', 'lift']
  };

  /* ---------- rods, lures, charms, ways ---------- */
  function kTackle() {
    const K = () => soft(() => X.FIGHT, null), shopL = lk('shop:tackle');
    RODS().forEach((r, i) => add('rod:' + i, 'rod', 'fishing', r.name, r.blurb || 'A fishing rod.', () => {
      const F = K(), fs = FISH().filter(f => f.rod === i), nd = needsT('rod:' + i), base = RODS()[0];
      const eff = F ? [`The green part of the meter is ${Math.round(r.zone * (F.rodLo + F.rodHi) * 100)} points wider than with the ${base.name} (${Math.round(r.zone * F.rodLo * 100)} at the bottom, ${Math.round(r.zone * F.rodHi * 100)} at the top).`, `The line tightens ${pct(1 - 1 / Math.pow(r.power, F.rodEase))} more slowly and comes in ${pct(Math.pow(r.power, F.rodReel) - 1)} faster.`] : [];
      return { box: [['Price', i ? sh(EC().cost('rod:' + i)) : 'Yours from the start'], i ? ['Sold at', shopL] : null, nd ? ['Needs', nd] : null, ['Power', '×' + r.power], ['Fish that need it', fs.length]],
        secs: [{ h: 'What it does', p: [i ? `A fish that asks for this rod will not bite for a lesser one. Every rod also catches everything the rods before it can.` : 'The rod every islander starts with. It catches every fish that does not ask for a better one.'].concat(i ? eff : []) }, { h: 'Fish that need this rod', table: fishRows(fs, { water: 1 }) }], see: ['topic:rods', 'topic:fight', 'shop:tackle'] };
    }, { pic: i ? ['shop', 'rod:' + i, '🎣'] : ['e', '🎣'], keys: 'rod pole fishing rod', rec: () => [i === 0 || soft(() => X.owns('rod:' + i), false) ? ((save().rod | 0) === i ? 'You have it, and it is the rod in your hand.' : 'You have it.') : mine('rod:' + i)] }));
    for (const l of soft(() => W.NNTackle.LURES, [])) add('lure:' + l.id, 'lure', 'fishing', l.name, l.say, () => {
      const fs = FISH().filter(f => soft(() => l.fits(f), false));
      return { box: [['Price', sh(soft(() => EC().cost('lure:' + l.id), l.price))], ['Sold at', shopL], ['Fish it favours', fs.length]], secs: [{ h: 'What it does', p: [`While it is on your line, the fish it favours are ${HAND.lure[0]} times as likely to be the one that turns up, and every other fish ${HAND.lure[1]} times, among fish of the same rarity.${(TL().lures[l.id] || []).length ? ` In its own waters it also brings luck: ${pts(TL().lure)} toward uncommon fish and everything rarer (see ${lk('topic:rarity')}).` : ''} One lure at a time; change it in the ${lk('topic:tackle', 'tackle box')}.`] }, fs.length ? { h: 'Fish it favours', table: fishRows(fs, { water: 1 }) } : null], see: ['topic:tackle', 'shop:tackle'] };
    }, { pic: ['shop', 'lure:' + l.id, '🪝'], keys: 'lure tackle', rec: () => [mine('lure:' + l.id)] });
    for (const c of soft(() => W.NNTackle.CHARMS, [])) add('charm:' + c.id, 'charm', 'fishing', c.name, c.say, () => ({ box: [['Kind', 'Rod charm'], ['Sold', 'Never. Charms are found.']], secs: [{ p: [c.say, `Wear one charm at a time, chosen in the ${lk('topic:tackle', 'tackle box')}. How charms are found is on the ${lk('topic:charms')} page.`] }], see: ['topic:charms', 'topic:tackle'] }), { pic: ['e', '🧿'], keys: 'charm rod charm', rec: () => [(save().charms || []).includes(c.id) ? 'You have it.' : 'Not found yet.'] });
    /* GUIDE WORDS (hand-written): the three special ways */
    const WAY = {
      fly: ['kit:fly', '🪶', `On the river and the clifftop river some fish feed at the surface and ignore a bobber. With the kit, press the feather button (F on a laptop) and flick three times in time; the fly lands by the nearest fish.`],
      ice: ['way:ice', '🧊', `In winter the pond and the Mountain Lake freeze, and you can walk on them. Hold the button to cut a hole (up to ${HAND.holeMax} at a time; each freezes over after ${HAND.holeLife / 60} minutes), choose Drop line, jig when the ring is wide, then reel as usual. The ice only forms once you have caught ${HAND.easyFish} fish.`],
      lantern: ['kit:lantern', '🏮', `At night, on still or salt water, set the lantern down (the lantern button, or L on a laptop). Up to three fish gather in its light, among them fish that come to nothing else. It burns for about four minutes, then needs a few minutes to cool before it will light again.`] };
    for (const w of Object.keys(WAY)) add('way:' + w, 'way', 'fishing', WAYS[w], ((EC().NEEDS || {})[WAY[w][0]] || {}).opens || 'A special way of fishing.', () => {
      const key = WAY[w][0], fs = FISH().filter(f => f.need === w), price = soft(() => EC().cost(key), null), nd = needsT(key);
      return { box: [['Needs', nd || 'Nothing'], price ? ['Sold at', shopL] : null, ['Fish caught only this way', fs.length]], secs: [{ h: 'How it works', p: [WAY[w][2], 'Fish that need this way never turn up as ordinary shadows.'] }, { h: 'Fish caught only this way', table: fishRows(fs, { water: 1 }) }], see: ['topic:ways', 'shop:tackle'] };
    }, { pic: ['e', WAY[w][1]], keys: 'way kit ' + w, rec: () => [mine(WAY[w][0])] });
  }

  /* ---------- seasons, times of day, weather ---------- */
  function kTime() {
    const dayMin = () => soft(() => X.DAY_MS / 60000, 340), WX = () => soft(() => X.WX_TABLE, []), ICON = ['🌱', '☀️', '🍂', '❄️'];
    const hrs = k => { const P = soft(() => X.partOf, null); if (!P) return null; let a = -1, n = 0; for (let h = 0; h < 48; h++) { const on = P((h % 48) / 2) === k, was = P(((h + 47) % 48) / 2) === k; if (on && !was) a = h / 2; if (on) n++; } return { from: a, len: n / 2 }; };
    const clockT = h => { const H = Math.floor(h) % 24; return (H % 12 || 12) + (H >= 12 ? ' pm' : ' am'); };
    SEASONS().forEach((n, i) => add('season:' + i, 'season', 'how', n, `One of the four island seasons. Each lasts seven island days, about ${Math.round(dayMin() * 7 / 60)} real hours.`, () => {
      const only = FISH().filter(f => !allYear(f.seasons) && f.seasons.includes(i)), out = FISH().filter(f => f.seasons.includes(i)), fo = FINDS().filter(f => f.seasons.includes(i)), wx = WX()[i] || {};
      return { box: [['Lasts', `7 island days (about ${Math.round(dayMin() * 7 / 60)} real hours)`], ['Fish about', `${out.length} of ${FISH().length}`], ['Finds about', `${fo.length} of ${FINDS().length}`], ['Follows', lk('season:' + (i + 3) % 4)], ['Then comes', lk('season:' + (i + 1) % 4)]],
        secs: [{ h: 'Weather', p: [`Each island day draws its weather from the season\u2019s odds, and about a third of the parts of a day draw again on their own, so a day can change.`], table: { cols: ['Weather', 'Chance'], rows: Object.keys(wx).map(k => [lk('weather:' + k, cap(k)), { t: pct(wx[k]), v: wx[k] }]) } },
          { h: 'What is about', ul: [`${lk('list:fish?season=' + i, 'Fish table for ' + n.toLowerCase())}: ${out.length} kinds, ${only.length} of them not about all year.`].concat(Object.keys(FI().waters || {}).map(k => `${lk('water:' + k)}: ${out.filter(f => f.water === k).length} kinds`)) },
          { h: 'What happens', ul: [`Day ${HAND.festivalDay}: the ${lk('topic:festival', n + ' Festival')}.`, `Day ${HAND.derbyDay}: the ${lk('topic:derby', 'fishing derby')}.`, `Twice a season: a ${lk('topic:runs', 'fish run')} in the river.`, i === 3 ? `The pond and the Mountain Lake freeze: ${lk('way:ice')}. No ${lk('topic:snorkel', 'snorkelling')}.` : null, `The Tailor and the Workshop each set out a ${lk('topic:shelf', 'seasonal corner')}.`].filter(Boolean) },
          only.length ? { h: 'Fish with a season', table: fishRows(only, { water: 1 }) } : null], see: ['topic:clock', 'topic:events'] };
    }, { pic: ['e', ICON[i]], keys: 'season time of year calendar' }));
    for (const k of (FI().parts || [])) add('part:' + k, 'part', 'how', PARTN()[k], 'One of the four parts of an island day.', () => {
      const h = hrs(k), out = FISH().filter(f => anyTime(f.parts) || f.parts.includes(k)), only = FISH().filter(f => !anyTime(f.parts) && f.parts.includes(k)), low = soft(() => W.NNVoyage.lowTide({ part: k }), null);
      return { box: [h ? ['Island hours', `${clockT(h.from)} to ${clockT(h.from + h.len)}`] : null, h ? ['Real time', `about ${Math.round(h.len / 24 * dayMin())} minutes`] : null, low != null ? ['Tide', lk('topic:tide', low ? 'Low' : 'High')] : null, ['Fish about', `${out.length} of ${FISH().length}`]],
        secs: [{ ul: [`${lk('list:fish?part=' + k, 'Fish table for the ' + PARTN()[k].toLowerCase())}: ${out.length} kinds, ${only.length} of them choosy about the time.`, k === 'evening' ? `A sunny evening is a ${lk('topic:goldenhour', 'golden hour')}.` : null, k === 'night' ? `A clear night may be a ${lk('topic:meteor', 'meteor night')}. The ${lk('way:lantern', 'Fishing Lantern')} works now. No ${lk('topic:snorkel', 'snorkelling')}.` : null, `The sand is re-laid with ${lk('topic:beach', 'beach finds')} at the start of every part of the day.`].filter(Boolean) }, only.length ? { h: 'Fish that keep these hours', table: fishRows(only, { water: 1 }) } : null], see: ['topic:clock'] };
    }, { pic: ['e', { morning: '🌅', day: '🌞', evening: '🌇', night: '🌙' }[k] || '🕰️'], keys: 'time of day part hours ' + k });
    /* GUIDE WORDS (hand-written): what each weather changes besides which fish are out */
    const WXN = { sunny: `A sunny evening is a ${lk('topic:goldenhour', 'golden hour')}; a clear night may be a ${lk('topic:meteor', 'meteor night')}.`, cloudy: 'Nothing special beyond the fish that like it.', rain: `Wet weather is fishing weather: rarer fish are about (${pts(OD().weather.rain)} luck, see ${lk('topic:rarity')}), and the big fins come close to shore (sharks, hammerheads, billfish and the finned giants of the salt waters are ${OD().fin.w.rain} times as likely among their tier). More ${lk('topic:beach', 'beach finds')} lie on the sand afterwards, and heaps of seaweed wash up with creatures under them. The islanders shelter under the aquarium eaves.`,
      storm: `The best fishing weather there is: ${pts(OD().weather.storm)} luck toward rarer fish (see ${lk('topic:rarity')}), and the big fins hunt right off the rocks (${OD().fin.w.storm} times as likely among their tier). No ${lk('topic:snorkel', 'snorkelling')}. Seaweed heaps wash up, as in rain.`, fog: `A quiet, soft day. A few fish only show in fog, and rarer fish drift in a little more often (${pts(OD().weather.fog)} luck).`, snow: `Winter only. A touch of luck for the patient (${pts(OD().weather.snow)}). No ${lk('topic:snorkel', 'snorkelling')}.` };
    for (const k of (FI().weathers || [])) add('weather:' + k, 'weather', 'how', cap(k), 'One of the island\u2019s kinds of weather.', () => {
      const fs = FISH().filter(f => f.weather && f.weather.includes(k)), fo = FINDS().filter(f => f.weather && f.weather.includes(k)), wx = WX();
      return { box: [['Seen in', SEASONS().map((n, i) => wx[i] && wx[i][k] ? `${lk('season:' + i, n)} ${pct(wx[i][k])}` : '').filter(Boolean).join(', ') || 'Never'], ['Fish that need it', fs.length], ['Finds that need it', fo.length]],
        secs: [{ p: [WXN[k] || '', `Most fish do not mind the weather. The ones below only come out in ${k} weather (some of them in other kinds too).`] }, fs.length ? { h: 'Fish that need this weather', table: fishRows(fs, { water: 1 }) } : null, fo.length ? { h: 'Finds that need this weather', ul: fo.map(f => lk('find:' + f.id)) } : null], see: ['topic:clock', 'list:fish'] };
    }, { pic: ['e', soft(() => X.WX_ICON[k], '🌤️')], keys: 'weather sky ' + k });
  }

  /* ---------- people ---------- */
  /* GUIDE WORDS (hand-written): who everyone is. Keepers come from NNBuildings.WHO (name) and this table (what they do). */
  const ROLE = { tackle: ['keeps the Tackle Shop', ['shop:tackle']], bank: ['keeps the Shell Bank: your savings and your home book', ['topic:bank']], inn: ['keeps the inn, which has no guests yet', ['place:inn']], booth: ['keeps the Info Booth and answers questions about the island', ['place:booth']], ferry: ['minds the ferry, which is tied up for now', ['place:ferry']],
    tailor: ['keeps Needle & Thread, the tailor\u2019s shop', ['shop:tailor']], workshop: ['keeps the Workshop: furniture, and the building of your home', ['shop:workshop', 'topic:home']], hall: ['is the mayor, and looks after the family projects at Town Hall', ['topic:projects']], teaHut: ['keeps the Tea Hut, where the tea is still steeping', ['place:teaHut']],
    green: ['tunes up on the Festival Green', ['place:green', 'topic:festival']], hotSpring: ['keeps the Hot Spring high on the island', ['place:hotSpring']] };
  function kPeople() {
    add('person:barnaby', 'person', 'people', 'Barnaby', 'The otter who keeps the general store. He buys everything you catch.', () => ({ map: spot('shop'), box: [['Kind', 'Otter'], ['Found at', lk('place:shop')], ['Buys', 'Fish and finds'], ['Sells', 'Bait, crab pots, the Hourglass Spell']], secs: [{ p: [`Barnaby greets every new islander and teaches the first cast. He stands at the door of his store in Harbour Village and at its long counter inside. He buys fish and finds at that one counter (or at the door, if you are in a hurry), chalks up the ${lk('topic:wanted', 'wanted list')}, and sells bait, ${lk('topic:pots', 'crab pots')} and the ${lk('topic:spell')}. Rods, clothes and furniture are sold in the three other shops.`] }], see: ['shop:barnaby', 'topic:selling'] }), { pic: ['e', '🦦'], keys: 'shopkeeper otter store sell' });
    add('person:odalie', 'person', 'people', 'Odalie', 'The heron who keeps the museum. She takes one of everything.', () => ({ map: spot('museum'), box: [['Kind', 'Heron'], ['Found at', lk('place:museum')]], secs: [{ p: [`Odalie takes one of each kind of fish and find for the ${lk('topic:museum', 'museum')}, tells you something about each new one, and will walk you round on a tour. Her notes are quoted on every fish and find page.`] }], see: ['topic:museum'] }), { pic: ['e', '🪶'], keys: 'curator heron museum donate' });
    const V = { pip: ['Frog', 'Lily Pond', 'Mostly by the pond.'], marigold: ['Duck', 'Sunny Garden', 'Among the flowers in the morning.'], tuck: ['Turtle', 'Old Mariner', 'By the river at midday, and fast asleep at night.'] };
    for (const v of soft(() => X.VILLAGERS, [])) { const h = V[v.id] || [cap(v.kind), '', '']; add('person:' + v.id, 'person', 'people', v.name, `A wandering islander (${h[0].toLowerCase()}) you can befriend.`, () => {
      const set = (W.NN_DECOR || []).filter(d => d.src === v.id);
      return { box: [['Kind', h[0]], ['Usually', h[2]], h[1] ? ['Gift set', h[1]] : null, ['Hearts', 'Up to 5']], secs: [{ p: [`${v.name} wanders the island. ${h[2]} In rain all three shelter under the aquarium eaves, and on derby day they gather at the notice board. Say hello once an island day, and bring what ${v.name} asks for: see ${lk('topic:friendship')} and ${lk('topic:requests')}.`] },
        set.length ? { h: `The ${h[1]} set`, p: [`Each favour brings one piece you do not have yet (${lk('topic:giftsets')}).`], ul: set.map(d => d.name + (d.kind === 'wall' ? ' (wall)' : '')) } : null], see: ['topic:friendship', 'topic:requests', 'topic:giftsets'] };
    }, { pic: ['e', { frog: '🐸', duck: '🦆', turtle: '🐢' }[v.kind] || '🙂'], keys: 'islander villager friend ' + v.kind, rec: () => soft(() => [`Hearts: ${W.NNSocial.hearts(v.id)} of 5`], null) }); }
    const WHO = soft(() => W.NNBuildings.WHO, {});
    for (const k of Object.keys(WHO)) { const r = ROLE[k] || ['keeps a place on the island', []]; add('person:' + k, 'person', 'people', WHO[k].name, `${WHO[k].name} ${r[0]}.`, () => ({ map: spot(k), box: [ALL['place:' + k] ? ['Found at', lk('place:' + k)] : null, spot(k) && districtAt(spot(k)) ? ['District', lk(districtAt(spot(k)))] : null], secs: [{ p: [`${WHO[k].name} ${r[0]}. Walk up and choose Talk.`] }], see: r[1] }), { pic: ['e', '🙂'], keys: 'keeper islander ' + k }); }
  }

  /* ---------- family projects, home steps, collections, museum rooms, shops ---------- */
  const OPENS = { bridge: 'the bridge over the river', lift: 'the lift up to the Highlands', coastboats: 'coast boats between three jetties', pots5: 'a fourth and fifth crab pot', freebait: 'bait grown for free', winterbugs: 'meadow bugs all year', lampclimb: 'the climb up the lighthouse', lamplight: 'a lamp to light for night fishing', groundbait: 'ground bait', fieldbugs: 'fields where field bugs live', dome: 'the dome and telescope', meteors: 'more meteor nights' };
  function kFamily() {
    const P = EC().PROJECTS || [];
    P.forEach((p, i) => add('project:' + p.id, 'project', 'family', p.name, p.what, () => {
      const at = xz((SPOTS().plots || {})[p.plot]), pot = soft(() => EC().pot(p.id), p.pot);
      return { map: at, box: [['Order', `${i + 1} of ${P.length}`], ['Shells needed', sh(pot)], at && districtAt(at) ? ['District', lk(districtAt(at))] : null, ['Opens', cap(list((p.opens || []).map(o => OPENS[o] || o)))], p.party ? ['Party', p.party] : null, i ? ['Comes after', lk('project:' + P[i - 1].id)] : null, !p.built ? ['State', 'Can be funded now; its building comes later'] : null],
        secs: [{ h: 'What the family gathers', table: { cols: ['How many', 'What', 'Where to look'], rows: (p.gather || []).map(g => [{ t: String(g.n), v: g.n }, g.ids.map(thingLink).join(' or '), g.where]) } },
          { h: 'How it works', p: [`One project is under way at a time, in order. Anyone in the family can give shells and things at the ${lk('place:projectBoard')} or to Mayor Quill; a plain fish is taken before a golden one, and never more than is still needed. When the pot is full and everything is gathered the ribbon is cut for everyone, with a party, the next project opens, and everyone who gave may claim a keepsake for their home. Its title goes to whoever gave the most (a tie shares it).` + (p.built ? '' : ` This one's building is not in the game yet. Funding it counts in full all the same (keepsake, title, stamps, the next project), and it shows as “funded: the builders are on their way”. ${(() => { const O = EC().PROJ_OPENS || {}, now = (p.opens || []).filter(o => O[o] && O[o].live).map(o => OPENS[o] || o), later = (p.opens || []).filter(o => !(O[o] && O[o].live)).map(o => OPENS[o] || o); return (now.length ? `Given the day it is funded: ${list(now)}. ` : '') + (later.length ? `Still to come, and then given automatically to every family that funded it: ${list(later)}.` : ''); })()}`)] }], see: ['topic:projects', i + 1 < P.length ? 'project:' + P[i + 1].id : null] };
    }, { pic: ['e', '🏗️'], keys: 'family project build ' + (p.opens || []).join(' '), rec: () => [soft(() => X.owns('proj:' + p.id), false) ? (p.built ? 'Built.' : 'Funded. The builders are on their way.') : 'Not funded yet.'] }));
    const S = EC().HOME_STEPS || [];
    S.forEach((s, i) => add('home:' + s.id, 'home', 'home', s.name, s.what, () => ({ box: [['Step', `${i + 1} of ${S.length}`], ['Price', sh(s.price)], ['Needs', (i ? `the ${lk('home:' + S[i - 1].id)} and ` : '') + `the ${lk('topic:bank', 'home book')} clear`], ['Built by', lk('person:workshop')]],
      secs: [{ p: [s.what, `Oakley builds it at once. The price is written into your home book at the ${lk('place:bank')}, to pay off whenever you like, with no interest and no deadline. The next step opens when the book is clear.`] }], see: ['topic:home', 'topic:bank', i + 1 < S.length ? 'home:' + S[i + 1].id : null] }), { pic: ['e', '🏡'], keys: 'home house upgrade step room', rec: () => [soft(() => X.owns('home:' + s.id), false) ? 'Built.' : 'Not built yet.'] }));
    const C = EC().COLLECTIONS || { lines: [], pips: [] };
    for (const l of C.lines) add('line:' + l.id, 'line', 'how', 'Collection: ' + l.name, 'A line in your collections, with five seals to fill.', () => {
      const total = soft(() => EC().lineIds(l).length, 0), c = l.count, src = c.fish ? lk('water:' + c.fish) : c.find ? lk(FIND_LIST[c.find]) : c.shop ? lk('shop:' + c.shop) : c.gold ? lk('topic:golden') : lk('topic:medals');
      return { box: [['Counts', c.fish ? 'Kinds of fish found in this water' : c.find ? 'Kinds found' : c.shop ? 'Pieces owned of everything the shop sells' : c.gold ? 'Kinds caught golden' : 'Kinds with a size medal'], ['Out of', total], ['See', src]],
        secs: [{ h: 'The five seals', table: { cols: ['Seal', 'At', 'Found', 'Gift'], rows: C.pips.map((p, i) => { const g = soft(() => EC().lineGift(l, i), {}) || {}; return [String(i + 1), pct(p), { t: String(soft(() => EC().pipAt(total, i), 0)), v: soft(() => EC().pipAt(total, i), 0) }, [g.shells ? sh(g.shells) : '', g.bait ? g.bait + ' bait' : '', g.keep ? 'a keepsake for your home' : '', g.plaque ? 'a plaque' : '', g.trophy ? 'a trophy' : '', g.title ? 'a title' : ''].filter(Boolean).join(', ')]; }) } }], see: ['topic:collections'] };
    }, { pic: ['e', '🔖'], keys: 'collection seal pip line', rec: () => soft(() => { const c = X.coll(l.id); return [`Found: ${c.n} of ${c.total}`, `Seals: ${c.pip} of 5`]; }, null) });
    for (const id of Object.keys(HAND.rooms)) { const r = HAND.rooms[id]; add('room:' + id, 'room', 'places', 'Museum: ' + r.name, r.what || 'A room of the museum.', () => {
      const fs = FISH().filter(f => (r.waters || []).includes(f.water)), fo = FINDS().filter(f => (r.finds || []).includes(f.kind));
      return { map: spot('museum'), box: [['In', lk('place:museum')], r.waters ? ['Waters', r.waters.map(w => lk('water:' + w)).join(', ')] : null, fs.length ? ['Fish', fs.length] : null, fo.length ? ['Finds', fo.length] : null, r.finds ? ['Shows', r.finds.map(k => lk(FIND_LIST[k], (NI().kinds || {})[k])).join(', ')] : null],
        secs: [{ p: [r.what || `Everything you donate from ${r.waters ? 'these waters' : 'these kinds'} is shown here. Walk up to a tank or cabinet and choose Look for a close view: kinds you have given in colour, the rest as shapes.`, r.waters ? 'A tank shows a handful of its fish at a time and swaps them round.' : ''] }], see: ['topic:museum'] }; }, { pic: ['e', '🏛️'], keys: 'museum room wing hall' }); }
    /* the shops */
    const SH = EC().SHOPS || {}, SF = EC().SHELF || {};
    add('shop:barnaby', 'shop', 'shops', 'Barnaby\u2019s General Store', 'Walk in and sell your catch at the counter. Bait is in the barrel, crab pots are by the door and the Hourglass Spell is under its glass dome.', () => { const P = EC().PRICES || {}; return { map: spot('shop'), box: [['Keeper', lk('person:barnaby')], ['Place', lk('place:shop')]],
      secs: [{ p: ['A store you walk into, beside Barnaby\u2019s old round stall. Walk up to anything, or tap it: the long counter to sell, the chalkboard for what is wanted today, the bait barrel, the crab pots by the door, the Hourglass Spell on its velvet stand, and the notices by the door that say where rods, clothes and furniture are sold.'] }, { h: 'For sale', table: { cols: ['Thing', 'Price', 'Notes'], rows: [['Bait', { t: num(P.bait), v: P.bait }, lk('topic:bait')], ['Five bait', { t: num(P.bait5), v: P.bait5 }, ''], [lk('topic:spell'), { t: num(P.spell), v: P.spell }, 'Only when you are alone on the island']].concat((P.pots || []).map((n, i) => [lk('topic:pots', ['First', 'Second', 'Third', 'Fourth', 'Fifth'][i] + ' crab pot'), { t: num(n), v: n }, i >= P.potMax ? `After the ${lk('project:boathouse')}` : ''])) } }, { h: 'Selling', p: [`One counter takes everything sellable in your bag, fish and finds together. See ${lk('topic:selling')} and the ${lk('topic:wanted', 'wanted list')}.`] }], see: ['topic:selling', 'topic:wanted'] }; }, { pic: ['e', '🏪'], keys: 'general store shop sell buy bait', alt: 'general store|shop|store' });
    for (const id of Object.keys(SH)) { const s = SH[id]; add('shop:' + id, 'shop', 'shops', s.name, s.hello || 'A shop.', () => {
      const items = soft(() => EC().shopItems(), []).filter(k => (soft(() => EC().tag(k), null) || {}).shop === id), tg = k => soft(() => EC().tag(k), {}) || {}, n = fn => items.filter(k => fn(tg(k))).length;
      const ord = items.filter(k => { const t = tg(k); return !t.staple && !t.season && !t.festival && !t.rare; }), kindOf = k => (soft(() => EC().itemRow(k), null) || {}).kind;
      const groups = (s.groups || []).map(g => { const N = ord.filter(k => !g.kinds || g.kinds.includes(kindOf(k))).length, cyc = Math.min(N, Math.max(SF.cycleMin || 2, Math.min(SF.cycleMax || 10, Math.ceil(N / g.slots)))); return [g.name, { t: String(N), v: N }, { t: cyc ? `about ${Math.ceil(N / cyc)}` : '0', v: N / (cyc || 1) }, { t: cyc ? `${2 * cyc - 1} days` : '', v: cyc }]; });
      const tackle = id === 'tackle';
      return { map: spot(s.place), box: [['Keeper', lk('person:' + s.keeper, s.who)], ALL['place:' + s.place] ? ['Place', lk('place:' + s.place)] : null, ['Sells', list(s.types.map(t => ({ rod: 'rods', lure: 'lures', kit: 'kits', wear: 'hats, outfits and accessories', decor: 'furniture, wall things, wallpaper, floors and tank things' })[t] || t))], ['Pieces in all', items.length], !tackle ? ['Always there', n(t => t.staple)] : null, !tackle ? ['Seasonal', n(t => t.season)] : null, !tackle ? ['Rare', n(t => t.rare)] : null, !tackle && n(t => t.festival) ? ['Festival only', n(t => t.festival)] : null],
        secs: [tackle ? { h: 'On the wall', p: ['Everything is always here, and each piece says what it needs.'], table: { cols: ['Thing', 'Price', 'Needs'], rows: items.map(k => { const pid = k.split(':')[0] === 'kit' ? 'way:' + k.split(':')[1] : k; return [ALL[pid] ? lk(pid) : ((EC().NEEDS[k] || {}).name || k), { t: num(EC().cost(k)), v: EC().cost(k) }, needsT(k)]; }) } }
          : { h: 'The daily shelf', p: [`Walk in and browse: the shelf changes every real day and is the same for the whole family. Anything you miss comes round again, and the catalogue inside shows what exists. The wiki never lists what is in stock on any day. How the turns work is on ${lk('topic:shelf')}.`], table: { cols: ['Part of the shelf', 'Ordinary pieces', 'On show each day', 'Longest wait'], rows: groups } },
          id === 'workshop' ? { p: [`On a ${lk('topic:festival', 'festival day')} everything here is 20% off. Oakley also builds your ${lk('topic:home', 'home')}.`] } : null], see: ['topic:shelf', id === 'tailor' ? 'line:wardrobe' : id === 'workshop' ? 'line:furniture' : 'topic:rods', id === 'workshop' ? 'topic:decorating' : null] };
    }, { pic: ['e', s.icon || '🛍️'], keys: 'shop store buy ' + s.who + ' ' + s.types.join(' '), alt: { tailor: 'tailor|clothes|wardrobe|dressing room|accessories', workshop: 'workshop|furniture' }[id] || '' }); }
  }

  /* ---------- the front-page tiles and their contents pages ---------- */
  const CATS = [
    { id: 'fishing', name: 'Fishing', icon: '🎣', sum: 'Casting, the fight, rods and tackle' },
    { id: 'fish', name: 'Fish', icon: '🐟', sum: 'Every fish, and tables to sift them' },
    { id: 'finds', name: 'Bugs and finds', icon: '🦋', sum: 'Bugs, sea creatures, shells, treasure' },
    { id: 'places', name: 'Places', icon: '🗺️', sum: 'Waters, districts and buildings' },
    { id: 'people', name: 'People', icon: '🦦', sum: 'Islanders, keepers and friendship' },
    { id: 'home', name: 'Your home', icon: '🏡', sum: 'Growing it, the bank, decorating' },
    { id: 'family', name: 'Family', icon: '👪', sum: 'Projects, the aquarium, playing together' },
    { id: 'shops', name: 'Shops', icon: '🛍️', sum: 'What is sold where, and selling' },
    { id: 'how', name: 'How things work', icon: '⚙️', sum: 'Clock, weather, events, controls' }
  ];
  const BIG_KIND = { fish: ['list:fish', 'list:legends'], find: ['list:bugs', 'list:creatures', 'list:shells', 'list:treasures'] };
  function addCat(c) {
    add('cat:' + c.id, 'cat', c.id, c.name, c.sum + '.', () => {
      const mine = ORDER.filter(i => ALL[i].cat === c.id && ALL[i].kind !== 'cat'), kinds = []; for (const i of mine) if (!kinds.includes(ALL[i].kind)) kinds.push(ALL[i].kind);
      kinds.sort((a, b) => (a === 'topic' ? -2 : a === 'list' ? -1 : 0) - (b === 'topic' ? -2 : b === 'list' ? -1 : 0));
      return { secs: kinds.map(k => { const ids = mine.filter(i => ALL[i].kind === k), h = { topic: 'Guides', list: 'Tables', fish: 'Fish', find: 'Finds', water: 'Waters', stretch: 'Stretches', district: 'Districts', place: 'Places', room: 'Museum rooms', person: 'People', project: 'Family projects', home: 'Home steps', line: 'Collections', shop: 'Shops', rod: 'Rods', lure: 'Lures', charm: 'Rod charms', way: 'Ways of fishing', season: 'Seasons', part: 'Times of day', weather: 'Weather' }[k] || k;
        if (ids.length > 45) return { h, p: [`${ids.length} pages. Use the tables: ${(BIG_KIND[k] || []).map(i => lk(i)).join(', ')}, or search by name.`] };
        return k === 'topic' || k === 'list' ? { h, ul: ids.map(i => `${lk(i)}: ${ALL[i].sum}`) } : { h, p: [ids.map(i => lk(i)).join(' · ')] }; }) };
    }, { pic: ['e', c.icon], keys: 'contents index ' + c.name });
  }

  /* =====================================================================================================
     GUIDES: the hand-written pages. One entry each: [id, tile, icon, title, one line, search words, build].
     Keep them short. Every number is read from the game's tables (or from HAND above) inside build().
     To add a guide, add an entry; it appears on its tile, in search and under idFor('topic', id) by itself.
     ===================================================================================================== */
  const T = id => 'topic:' + id;
  const GUIDES = [
    ['start', 'fishing', '🌱', 'Getting started', 'Your first day on the island, in six steps.', 'begin new player tutorial help first what to do next goal', () => { const R = RODS()[1], st = (EC().HOME_STEPS || [])[0], pj = (EC().PROJECTS || [])[0];
      return { secs: [{ ul: [`**Catch a fish.** Walk to water, look for a shadow, and cast beside it (${lk(T('casting'))}). Your first ${HAND.easyFish} fish cannot get away.`, `**Sell or keep.** ${lk('person:barnaby')} buys everything (${lk(T('selling'))}); ${lk('person:odalie')} wants one of each kind for the ${lk(T('museum'), 'museum')}.`,
        R ? `**Save for the ${lk('rod:1')}** (${sh(EC().cost('rod:1'))}) at the ${lk('shop:tackle')}. It opens bigger fish; see ${lk(T('rods'))}.` : '', `**Look down as well as out.** ${lk(T('beach'), 'Shells')} on the sand and ${lk(T('bugs'), 'bugs')} in the grass sell too, and fill collections.`,
        st ? `**Grow your home.** ${lk('person:workshop')} builds the ${lk('home:' + st.id)} at once and you pay it off at the ${lk(T('bank'), 'bank')}.` : '', pj ? `**Build the island together.** The family\u2019s first project is the ${lk('project:' + pj.id)} (${lk(T('projects'))}).` : ''].filter(Boolean) },
        { p: [`Your ${lk(T('notebook'), 'notebook')} always shows what is closest to done. Nothing on the island can be failed or lost for good; the worst that happens is a fish getting away.`] }], see: [T('casting'), T('fight'), T('controls'), T('clock')] }; }],
    ['casting', 'fishing', '🎯', 'Casting and hooking', 'From a shadow in the water to a fish on the line.', 'cast hook bite nibble bobber shadow aim wait', () => ({ box: [['Cast reaches', `${soft(() => X.REACH, 11)} paces`], ['Time to hook', `${sec(HAND.hook(1))} (common) to ${sec(HAND.hook(5))} (legendary)`]],
      secs: [{ h: 'Step by step', ul: ['**Find a shadow.** Fish are never automatic: an empty cast stays empty. The size of the shadow hints at the fish (' + (FI().shadows || []).join(', ').toLowerCase() + ', the last with a fin showing). Each body shape has its own outline and way of swimming.',
        '**Cast.** On a phone, tap the water where you want the bobber; it snaps to a fish close by. Or tap Cast for the nearest fish you face, or hold it and slide to aim. On a laptop tap Space, or hold it to aim.', '**Wait.** The button reads “Wait…”. The bite may come at once, or after a long tease of four or five nibbles. Now and then there is a stronger false bite that does not go fully under: still wait. Tapping now scares it off, and once in a while a fish loses interest and swims away by itself.',
        `**Hook!** On the big dip the button reads “Hook!” and the screen rings. You have about ${sec(HAND.hook(1))} for a common fish, down to ${sec(HAND.hook(5))} for a legendary one. For your first ${HAND.easyFish} fish ever you get ${sec(HAND.hookFirst)}.`, `**Reel.** Now it is ${lk(T('fight'), 'the fight')}.`] },
        { p: [`Walking away while you wait reels the line in. More fish only come as you walk along the water: see ${lk(T('calm'))}.`] }], see: [T('fight'), T('calm'), T('signs'), T('bait')] })],
    ['fight', 'fishing', '🐟', 'The fight', 'Reeling in: what the meter does, runs, slack and how rods help.', 'reel tension meter green zone red snap line slack run surge stamina tire lose lost escape', () => { const K = soft(() => X.FIGHT, null); if (!K) return { secs: [{ p: ['Hold to reel and keep the meter in the green.'] }] }; const R = (FI().rarities || []);
      return { box: [['Lost when', 'the line snaps, goes slack too long, or runs out'], ['Line runs out at', `${pct(K.away[0] - 1)} further than where it started (up to ${pct(K.away[K.away.length - 1] - 1)} for a legend)`]],
        secs: [{ h: 'The meter', ul: [`**Hold to reel.** Tension climbs while you hold (the whole meter in about ${sec(1 / K.up)} if the fish did nothing) and falls when you let go (in about ${sec(1 / K.down)}).`, `**Stay in the green.** You win line fastest at the top of the green and only ${pct(K.effLo)} as fast at its bottom. Above the green the meter is red: reach the very end and the line snaps.`,
          `**Do not go slack.** Below the green the line is slack. Too long there (see the table) and the hook works loose.`, `**Tugs.** An ordinary tug adds a little tension and you still win ${pct(K.reelPull)} of the line you would. Keep reeling if there is room.`,
          `**Runs.** Before a run the fish turns, the line sings and the edge of the meter pulses. Then tension shoots up, the whole meter in about ${sec(1 / K.surge[0])} if you keep holding. **Let go** and let it run: it takes back some line, and the run lasts ${sec(K.surgeT[0])} to ${sec(K.surgeT[0] + K.surgeT[1])}.`, `**Read the warning.** Let go within about ${sec(K.quick)} of the fish turning, and stay off until the run ends (the line cannot go slack while it turns and runs, so letting go is always safe), and the run is cut short: it takes only ${pct(K.cut[0])} of the line it would (${pct(K.cut[K.cut.length - 1])} for a legend). This is what lands the big ones.`, `**Rarer fish are bigger fights, not crueller ones.** They warn for longer, the red has more give, and there is more line to lose before they are gone. A common fish is mostly lost to a snapped line; a rare one by running off with the line, run after run.`,
          `**It tires.** Reeling in the green wears the fish down, and each run costs it ${pct(K.surgeCost)} of its strength. A spent fish runs less often, less hard, and comes in up to ${pct(K.tired)} faster.`, `**Bad luck is forgiven.** After each fish lost in a row, the next one runs ${pct(K.mercy)} more gently (up to ${K.mercyMax} in a row); landing one ends it.`] },
          { h: 'By rarity (with the starter rod)', table: { cols: ['Rarity', 'Green zone', 'Pulls that are runs', 'Warning', 'Tightening in the red', 'Line a run takes each second', 'Gone at', 'Slack allowed', 'Line to win'], rows: R.map((n, r) => [{ t: n, v: r }, `${pct(K.lo[r])} to ${pct(K.hi[r])}`, { t: pct(K.surgeP[r]), v: K.surgeP[r] }, { t: (Math.round(K.tell[r] * 100) / 100) + ' s', v: K.tell[r] }, { t: pct(K.red[r]), v: K.red[r] }, { t: pct(K.take[r]), v: K.take[r] }, { t: '+' + pct(K.away[r] - 1), v: K.away[r] }, { t: sec(K.slack[r]), v: K.slack[r] }, { t: '×' + K.len[r], v: K.len[r] }]) } },
          { p: [`A warning lasts anywhere from ${pct(1 - K.tellVar / 2)} to ${pct(1 + K.tellVar / 2)} of the time shown, so a few runs come almost unannounced. A bigger shadow lowers the top of the green by ${Math.round(K.sizeHi * 1000) / 10} points for each size above the smallest. After a run a rare fish may run again at once (up to ${pct(Math.max.apply(null, K.again))} of the time for a legend).`] },
          { h: 'How rods help', table: { cols: ['Rod', 'Green zone wider by', 'Line tightens', 'Line comes in'], rows: RODS().map((r, i) => [lk('rod:' + i), { t: Math.round(r.zone * (K.rodLo + K.rodHi) * 100) + ' points', v: r.zone }, { t: pct(1 - 1 / Math.pow(r.power, K.rodEase)) + ' slower', v: r.power }, { t: pct(Math.pow(r.power, K.rodReel) - 1) + ' faster', v: r.power }]) } },
          { p: [`Your first ${HAND.easyFish} fish ever cannot snap the line or escape. ${lk(T('charms'), 'Rod charms')} can slow the tension or widen the green a little. The ${lk(T('bigone'), 'Big One')} has rules of its own.`] }], see: [T('casting'), T('rods'), T('charms')] }; }],
    ['calm', 'fishing', '🌊', 'Calm water: where fish come from', 'Only a few fish are near you at once, and new ones come as you walk.', 'spawn shadows how many fish appear walk no fish empty water', () => { const C = soft(() => X.CALM, null) || {}; return { box: [['Fish near you', C.near], ['With bait', C.bait], ['In a pond', C.pond], ['Steps per new fish', C.walk]],
      secs: [{ ul: [`At most **${C.near}** fish swim near you at once (**${C.bait}** with ${lk(T('bait'), 'bait')} on the water). A pond keeps **${C.pond}**.`, `New fish come only as you **walk**: every ${C.walk} steps earns one, and up to ${C.saved} can be saved up. Arriving somewhere new fills the count. Standing still, the water does not refill.`,
        `Each fish turns up between ${C.ring ? C.ring[0] : 5} and ${C.ring ? C.ring[1] : 16} paces from you (a cast reaches ${soft(() => X.REACH, 11)}), and they keep about ${C.apart} paces apart.`, `Bait, a bug on the hook and the Fishing Lantern bring fish without walking.`, `${lk(T('running'), 'Running')} near the water scatters them.`] }], see: [T('running'), T('bait'), T('rarity')] }; }],
    ['running', 'fishing', '🏃', 'Running', 'Quick travel that scatters fish and bugs.', 'run sprint fast speed scare scared scatter tiptoe', () => { const R = soft(() => X.RUN, null) || {}, sc = R.scare || [.7, 9]; return { box: [['Speed', `×${R.mul} walking`], ['Scares fish within', `${R.scareR} paces`], ['Water stays empty', `${R.quiet} s`]],
      secs: [{ ul: ['On a phone, tap **Run** on and off. On a laptop, hold **V**.', `Running is ${R.mul} times walking speed.`, `A fish within ${R.scareR} paces of a runner may bolt: at that distance the chance is ${pct(Math.min(1, sc[0]))} each second, and right beside you it is certain. The stretch then stays empty for about ${R.quiet} seconds.`,
        `Special fish (a ${lk(T('signs'), 'sign on the water')}, the one that got away, a ${lk(T('tags'), 'tagged fish')}) hide and come back after about ${R.back} seconds.`, 'Bugs scatter from a runner too. Tiptoeing always wins over running.', 'Run switches itself off when you cast, tiptoe, talk, sit, board a boat, go indoors or open a menu. There is no running indoors or at sea.'] }], see: [T('calm'), T('bugs'), T('controls')] }; }],
    ['rods', 'fishing', '🎣', 'Rods', 'The four rods, what each needs and what each opens.', 'rod pole upgrade better rod unlock how to get next rod', () => ({ secs: [{ table: { cols: ['Rod', 'Price', 'Needs', 'Fish that need it', 'Opens'], rows: RODS().map((r, i) => [lk('rod:' + i), { t: i ? num(EC().cost('rod:' + i)) : 'free', v: i ? EC().cost('rod:' + i) : 0 }, i ? needsT('rod:' + i) : 'Yours from the start', { t: String(FISH().filter(f => f.rod === i).length), v: FISH().filter(f => f.rod === i).length }, ((EC().NEEDS || {})['rod:' + i] || {}).opens || '']) } },
      { p: [`Rods are bought from Bramble at the ${lk('shop:tackle')}, in order. “Kinds of fish found” counts the kinds in your journal, not fish caught. A better rod catches everything a lesser one can, and makes ${lk(T('fight'), 'the fight')} easier. Switch rods under Bag in the menu.`] }], see: ['shop:tackle', T('fight'), T('tackle')] })],
    ['bait', 'fishing', '🪱', 'Bait', 'Scatter it on the water to draw fish and better odds.', 'bait scatter worms', () => { const P = EC().PRICES || {}, C = soft(() => X.CALM, {}) || {}; return { box: [['Price', `${sh(P.bait)}, or five for ${num(P.bait5)}`], ['Sold by', lk('shop:barnaby')], ['Lasts', HAND.baitSecs + ' s']],
      secs: [{ ul: [`Face the water and use it (the bait button, or B). It works for ${HAND.baitSecs} seconds.`, `Up to ${C.bait} fish gather instead of ${C.near}, and they come without walking.`, `Rarer fish are more likely while it lasts: ${pts(OD().bait)} luck, which by itself makes rare fish and better about ${bendT(OD().bait).slice(1)} times as likely (see ${lk(T('rarity'))}).`, `${lk(T('golden'), 'Golden fish')} are ${HAND.goldBait} times as likely.`, `A netted bug can be used as bait instead: see ${lk(T('tackle'))}.`] }], see: [T('tackle'), T('rarity')] }; }],
    ['tackle', 'fishing', '🧰', 'The tackle box', 'One bait, one lure and one charm on your line at a time.', 'tackle box lure charm bug bait hook', () => ({ box: [['Opens after', `${HAND.easyFish} fish caught`], ['Where', 'Menu, Bag, Tackle box']],
      secs: [{ ul: [`**Bug as bait.** Any bug you have netted can go on the hook for ${HAND.bugBaitSecs / 60} minutes. Fish come without walking, and what that bug favours (worked out from where and when the bug itself lives) is ${HAND.bugBait} times as likely among fish of the same rarity. A bug also brings luck toward rarer fish, more the rarer the bug is: ${TL().bug.map(pts).join(', ')} for a common to a legendary bug (see ${lk(T('rarity'))}).`, `**Lure.** ${soft(() => W.NNTackle.LURES, []).map(l => lk('lure:' + l.id)).join(', ')}. Each favours some fish (×${HAND.lure[0]}) at the cost of the rest (×${HAND.lure[1]}) among fish of the same rarity; the two that speak of “less common fish” also bring ${pts(TL().lure)} luck in their waters.`,
        `**Charm.** One ${lk(T('charms'), 'rod charm')}, each changing one small thing.`, `All together can never make one fish more than ${HAND.mulMax} times as likely among its rarity.`, 'The top of the tackle box says what is helping your luck right now.'] }], see: [T('charms'), T('bait'), 'shop:tackle'] })],
    ['charms', 'fishing', '🧿', 'Rod charms', 'Small found things that each change one rule a little.', 'charm rod charm lucky', () => ({ secs: [{ table: { cols: ['Charm', 'What it does'], rows: soft(() => W.NNTackle.CHARMS, []).map(c => [lk('charm:' + c.id), c.say]) } },
      { h: 'Where they come from', p: ['Charms are never sold. One comes the first time you open the tackle box, and one each at 25, 100 and 300 fish caught. Others turn up in sunken sea chests, in a shared net haul and as Snapshot Book gifts.'] }], see: [T('tackle'), T('signs')] })],
    ['ways', 'fishing', '🪶', 'Special ways of fishing', 'Fly, ice and lantern: fish that come to nothing else.', 'fly ice lantern kit auger special', () => ({ secs: [{ table: { cols: ['Way', 'Needs', 'Only this way'], rows: Object.keys(WAYS).map(w => [lk('way:' + w), needsT(w === 'ice' ? 'way:ice' : 'kit:' + w), { t: FISH().filter(f => f.need === w).length + ' fish', v: FISH().filter(f => f.need === w).length }]) } }, { p: [`Fish that need a special way never turn up as ordinary shadows, and are left out of the tourney, the wanted list and islanders\u2019 requests.`] }], see: ['shop:tackle'] })],
    ['rarity', 'fishing', '⭐', 'How rare is rare?', 'How the island decides which fish a shadow is, and everything that moves the odds.', 'rarity rare common uncommon legendary odds chance roll weight luck tier table how rare rain storm shark fin boost', () => { const O = OD(), L = TL(), R = (FI().rarities || []), up = row => row[2] + row[3] + row[4];
      return { box: [['Decided', 'when the shadow appears'], ['Most luck can do', `×${O.cap} for rare fish and better`]],
      secs: [{ p: [`When a shadow appears the island first draws **how rare** it is, from this table, by the rod you hold. Then it draws **which kind**, evenly among the fish of that rarity that are out in that water right then (season, time of day, weather) and that your rod can catch.`],
        table: { cols: ['Rod'].concat(R), rows: O.tier.map((row, i) => [RODS()[i] ? lk('rod:' + i) : 'Rod ' + (i + 1)].concat(row.map(v => ({ t: v ? shareT(v) : 'none', v })))) } },
      { ul: [`**Nothing of that rarity out?** Then the draw goes to the next rarity down that has a fish out. So the table is the most you will see: a water with no legend out today has no legends, and its share goes to the very rare fish, and so on down. Waters and hours with many rare kinds come closest to the table.`,
        `**Within a rarity** every kind out counts the same, except: a fish on its ${lk(T('homes'), 'home stretch')} counts ${HAND.homeUp[0]} to ${HAND.homeUp[4]} times (and ${HAND.awayMul} times away from it), a ${lk(T('tackle'), 'lure or bug')} favours some kinds, and the ${lk(T('legends'), 'legend of the week')} counts ${O.legendW} times among the legends.`,
        `**Rods** matter twice: many fish need a better rod before they are out for you at all (see ${lk(T('rods'))}), and the table above improves with each rod.`] },
      { h: 'Luck: what makes rarer fish more likely', p: [`Weather and what you bring each add **luck points**. The points are added up, and the rare, very rare and legendary shares are multiplied by what the total is worth. More luck always helps, but less and less: ${[.25, .5, 1, 1.5, 2.5].map(v => `${pts(v)} is worth ${bendT(v)}`).join(', ')}, and nothing goes past ×${O.cap}. Uncommon fish get ${pct(O.unc)} of the points (never past ×${O.capU}). What the rarer fish gain, common fish lose.`],
        table: { cols: ['What', 'Luck', 'Alone it is worth'], rows: [
          [lk('weather:rain', 'Rain'), { t: pts(O.weather.rain), v: O.weather.rain }, bendT(O.weather.rain)], [lk('weather:storm', 'A storm'), { t: pts(O.weather.storm), v: O.weather.storm }, bendT(O.weather.storm)], [lk('weather:fog', 'Fog'), { t: pts(O.weather.fog), v: O.weather.fog }, bendT(O.weather.fog)], [lk('weather:snow', 'Snow'), { t: pts(O.weather.snow), v: O.weather.snow }, bendT(O.weather.snow)],
          [lk(T('bait'), 'Bait on the water'), { t: pts(O.bait), v: O.bait }, bendT(O.bait)],
          [`A bug on the hook (${lk(T('tackle'))}), by the bug’s rarity`, { t: L.bug.map(pts).join(' / '), v: L.bug[0] }, bendT(L.bug[0]) + ' to ' + bendT(L.bug[4])],
          ['A bug that draws “the less common fish” of a water, there', { t: pts(L.place), v: L.place }, bendT(L.place) + ' (uncommon fish in full)'],
          [`${lk('lure:reed')} and ${lk('lure:plumb')}, in their waters`, { t: pts(L.lure), v: L.lure }, bendT(L.lure) + ' (uncommon fish in full)'],
          [lk('charm:clover'), { t: pts(L.clover), v: L.clover }, bendT(L.clover)],
          [`Family fishing within ${HAND.buddyR} paces (${lk(T('together'), 'buddy bonus')})`, { t: pts(O.buddy), v: O.buddy }, bendT(O.buddy)],
          [`A perfect-hook streak (${lk(T('signs'))}), at five in a row`, { t: pts(HAND.streakLuck), v: HAND.streakLuck }, bendT(HAND.streakLuck)],
          [`A fish drawn by a lantern, a well-laid fly or a jig through the ice (${lk(T('ways'))})`, { t: pts(HAND.wayLuck), v: HAND.wayLuck }, bendT(HAND.wayLuck)]] } },
      { p: [`With the best rod, rare fish and better are ${shareT(up(O.tier[O.tier.length - 1]))} of the table; with every kind of luck at once they top out near ${shareT(up(O.tier[O.tier.length - 1]) * O.cap)}. The top of the ${lk(T('tackle'), 'tackle box')} lists what is helping you at the moment. Lures and bugs that favour a *kind* of fish (big, small, night fish) do not change how rare the catch is, only which fish of that rarity comes.`] },
      { h: 'When it rains, the big fins come close to shore', p: [`Sharks, hammerheads, billfish and the other giants that show a fin (${FISH().filter(isFin).length} kinds, in ${list([...new Set(FISH().filter(isFin).map(f => f.water))].map(w => lk('water:' + w)))}) keep out deep in dry weather: each counts as only ${pct(O.fin.dry)} of a fish of its rarity, and the rest of what would have been its share goes to the rarity below. In rain each counts ${O.fin.w.rain} times among the fish of its rarity, in a storm ${O.fin.w.storm} times, and a rarity that holds one turns up ${O.fin.lean.rain} times as often in rain and ${O.fin.lean.storm} times in a storm (legendary ones ${O.fin.leanLeg.rain} and ${O.fin.leanLeg.storm} times), on top of the weather’s own luck. Each still keeps to its own season and hours, and a few keep to their own weather.`], ul: [list(FISH().filter(isFin).map(f => lk('fish:' + f.id)))] },
      { h: 'Legends', ul: [`The ${lk(T('legends'), 'legend of the week')} and a finished legend hunt each make legendary fish ${O.legend} times as common where that legend is out (together never more than ×${O.legendMax}), besides making that legend the likeliest of them.`, `A sign’s “rarer fish” and a long run of bad luck can lift a fish as far as very rare, never to legendary: a legend is always a true draw.`] },
      { h: 'Long runs of plain fish', p: [`Nobody should fish all evening and see nothing special. After ${O.dry} fish hooked in a row with nothing above common, the next shadows are drawn one rarity higher until you hook something better; after ${O.long} hooked with nothing rare, the next are at least rare wherever a rare fish is out. Nothing on screen says so.`] },
      { h: 'Golden fish', p: [`${lk(T('golden'), 'Golden')} is a separate draw (1 shadow in ${HAND.goldOdds}) on top of all this, so a golden common fish is rarer than most rare fish, and luck points do not touch it.`] }], see: ['list:fish', T('golden'), T('medals'), T('fight')] }; }],
    ['golden', 'fishing', '✨', 'Golden fish', 'Any fish can turn up golden. It glitters in the water and sells for far more.', 'gold golden shiny glitter', () => ({ box: [['Chance', `1 in ${HAND.goldOdds}`], ['Sells for', `×${(EC().SELL || {}).gold} the usual`]],
      secs: [{ ul: [`Any new shadow has 1 chance in ${HAND.goldOdds} of being golden.`, `Bait: ×${HAND.goldBait}. ${lk(T('goldenhour'), 'Golden hour')} (a sunny evening): ×${HAND.goldenHour}. A ${lk(T('meteor'), 'meteor night')}: ×${HAND.meteorGold}. They multiply.`, `A golden fish sells for ${(EC().SELL || {}).gold} times the price. Selling everything at once keeps golden fish back, and donations take a plain fish first.`, `Your journal counts golden catches for each kind; they fill the ${lk('line:golden')} line.`] }], see: [T('selling'), 'line:golden'] })],
    ['medals', 'fishing', '🥇', 'Sizes and medals', 'Every catch has a size. Big ones earn medals and sell for more.', 'size big biggest record medal bronze silver gold cm length', () => ({ secs: [{ p: [`Each kind has its own size range (on its page). A catch rolls somewhere inside it, more often toward the small end. Your biggest of each kind is your record.`],
      table: { cols: ['Medal', 'Your best is at least'], rows: ['Bronze', 'Silver', 'Gold'].map((n, i) => [n, { t: `${pct(HAND.medal[i])} of the way up the range`, v: HAND.medal[i] }]) } },
      { ul: [`Selling: nothing extra below the middle of the range, rising to +${pct(HAND.sizeBonus)} at the very top.`, `Kinds with any medal fill the ${lk('line:records')} line. The family\u2019s biggest of every kind hang in the ${lk('room:museum:records')}.`, `A perfectly timed hook rolls the size twice and keeps the bigger (${lk(T('signs'))}).`] }], see: [T('selling'), T('tourney'), T('derby')] })],
    ['signs', 'fishing', '❔', 'Signs, grudges and surprises', 'Gulls, bubbles, the one that got away, perfect hooks and odd catches.', 'sign gulls bubbles swirl got away grudge perfect hook streak boot chest surprise', () => ({ secs: [{ h: 'Signs on the water', p: [`Once you have caught ${HAND.easyFish} fish, long walks now and then earn a sign: gulls, bubbles or a dark swirl over one surprise (an unusually big fish, a rarer fish, a school, or something sunken). The “rarer fish” is drawn one tier above what the ${lk(T('rarity'), 'odds')} gave: never a common fish, and as far as very rare. One at a time; it stays about a minute and a half and shows as ❔ on the map.`] },
      { h: 'The one that got away', p: ['A fish that snapped your line or escaped may circle the same spot later, marked by a pulsing ring, a little bigger each time it gets away, but never harder to land than the first time. Up to three are remembered, for two real weeks; when a fourth escapes, the least rare of them is let go, so a rare fish that beat you always comes back.'] },
      { h: 'Perfect hook', p: [`Hook the instant it bites and the size is rolled twice, keeping the bigger. Perfect hooks in a row build a streak (to five) that brings luck toward rarer fish (up to ${pts(HAND.streakLuck)} at five) and makes golden fish a little more likely.`] },
      { h: 'Surprise catches', p: ['Signs can bring up things that are not fish: a boot, a kettle, a sea chest that fights back. They pay out on the spot.'] }], see: [T('casting'), T('charms')] })],
    ['legends', 'fishing', '👑', 'Legends and legend hunts', 'The legendary fish, the clues to each, and the legend of the week.', 'legend legendary clue hunt week', () => ({ box: [['Legends', FISH().filter(f => f.rarity >= 5).length], ['Rod', lk('rod:' + (RODS().length - 1)) + ' for most']],
      secs: [{ ul: [`Every legend but the ${lk(T('bigone'), 'Big One')} has three clues: where, when, and in what weather. Islanders give one a day, at one heart or for a favour. Read them under Menu, Collections, Legends. The wiki tells you the same things outright on each legend\u2019s page.`, `With all three clues the hunt is on: whenever its conditions hold, legendary fish turn up ${HAND.huntTier} times as often where it lives, and it counts ${HAND.huntW} times among the legends that are out.`, `Each real week one legend is the **legend of the week**: legendary fish turn up ${OD().legend} times as often where it lives when its conditions are met, and it counts ${OD().legendW} times among the legends out. The notice board names it. Together the two never more than double the legendary share (see ${lk(T('rarity'))}).`, `Most legends keep to one ${lk(T('homes'), 'home stretch')} and are never met elsewhere.`] }], see: ['list:legends', T('rarity')] })],
    ['homes', 'fishing', '🏠', 'Home stretches', 'Some fish belong to one part of a long water.', 'home stretch reach where exactly part of river sea coast', () => { const ST = FI().stretches || {}; return { secs: [{ p: [`The river, the clifftop river and the sea are long. Some of their fish have a home stretch: likelier there (${HAND.homeSay}), about ${pct(HAND.awayMul)} as likely elsewhere, and a few never leave it. While an islander is asking you for a fish, it loses that handicap.`] },
      { table: { cols: ['Stretch', 'Water', 'Fish at home'], rows: [].concat.apply([], Object.keys(ST).map(w => Object.keys(ST[w]).map(s => [lk('stretch:' + w + ':' + s), lk('water:' + w), { t: String(FISH().filter(f => ((FI().homes || {})[f.id] || '').replace('!', '') === s && f.water === w).length), v: 0 }]))) } }], see: [T('rarity'), T('map')] }; }],
    /* ---- selling and shops ---- */
    ['selling', 'shops', '🐚', 'Selling and shells', 'What Barnaby pays, and why.', 'sell price money shells earn worth value pay rich', () => { const S = EC().SELL || {}, R = FI().rarities || []; return { box: [['Golden', '×' + S.gold], ['Wanted list', '×' + S.hot], ['Size bonus', 'up to +' + pct(HAND.sizeBonus)]],
      secs: [{ p: [`Shells are the island\u2019s money. ${lk('person:barnaby')} pays the “Sells for” price on each page, which is already worked out like this:`], table: { cols: ['Rarity', 'Share of its listed worth'], rows: R.map((n, i) => [n, { t: pct(S.rar[i]), v: S.rar[i] }]) } },
        { ul: [`A ${lk(T('golden'), 'golden')} fish: ×${S.gold}.`, `On the ${lk(T('wanted'), 'wanted list')}: ×${S.hot}.`, `A big one for its kind: up to +${pct(HAND.sizeBonus)} (${lk(T('medals'))}).`, 'Nothing precious leaves on one tap: releasing, selling a golden or museum-needed fish, and “Sell all” each ask first, and Sell all keeps golden fish and one of each kind the museum still needs.', `Shells sit in your pocket; the ${lk(T('bank'), 'bank')} keeps savings, and shops can take the rest of a price from savings (they ask once).`] }], see: [T('wanted'), T('bank'), 'shop:barnaby'] }; }],
    ['wanted', 'shops', '📜', 'The wanted list', 'Each island day Barnaby pays double for three things.', 'wanted list hot double barnaby today', () => ({ secs: [{ ul: [`Every island day Barnaby names one fish and two finds and pays ${(EC().SELL || {}).hot} times for them.`, 'The picks are the same for the whole family. They are always rare or commoner, never need special weather, and are never treasures, Open Sea fish or fish that need a special way.', 'See today\u2019s on the chalkboard in his store, in his greeting, on the Sell screen and on the notice board. The wiki does not list them: they change.'] }], see: [T('selling'), 'place:board'] })],
    ['shelf', 'shops', '🗓️', 'How the daily shelf works', 'The Tailor and the Workshop change their stock every real day.', 'daily stock rotation shelf rotate come back missed item when return seasonal rare', () => { const F = EC().SHELF || {}, rare = (F.rare || []).slice(1); return { secs: [{ ul: ['The shelf changes each real day and is the same for everyone in the family.', '**Always there:** staples such as tanks and display pieces, and everything at the Tackle Shop.',
      `**Ordinary pieces** take turns. Each comes round once in a cycle of ${F.cycleMin} to ${F.cycleMax} days, so the longest wait for anything ordinary is ${2 * F.cycleMax - 1} days. No shelf is the same two days running. More pieces make the shelf longer, never the wait.`, `**Rare pieces** come once in ${list(rare.map(String))} days by rarity, so at most ${list(rare.map(n => String(2 * n - 1)))} days apart.`,
      `**Seasonal pieces** show in their season\u2019s corner, a different part each island year; every one has its turn within ${F.seasonYears} island years. **Festival pieces** show only on a ${lk(T('festival'), 'festival day')}.`, 'Miss something? It comes back. Each shop\u2019s catalogue shows what exists and what you have seen; it never says when a piece is next in, and neither does the wiki.'] }], see: ['shop:tailor', 'shop:workshop', 'shop:tackle'] }; }],
    ['spell', 'shops', '⏳', 'Hourglass Spell', 'Skip to the next part of the day, when you are alone.', 'time skip magic spell hourglass night morning change time', () => ({ box: [['Price', sh((EC().PRICES || {}).spell)], ['Sold by', lk('shop:barnaby')]], secs: [{ ul: ['It moves your own clock to the next part of the day.', 'It only works while nobody else is on the island. If family arrive, your clock eases back to the shared time.', 'Seasons, events and weekly things stay on the shared clock.'] }], see: [T('clock')] })],
    /* ---- how things work ---- */
    ['clock', 'how', '🕰️', 'The island clock', 'Days, seasons and years, shared by the whole family.', 'time clock day length season year calendar real time hours how long', () => { const m = soft(() => X.DAY_MS / 60000, 340), h = Math.floor(m / 60); return { box: [['Island day', `${h} h ${Math.round(m - h * 60)} min real time`], ['Season', `7 island days (about ${Math.round(m * 7 / 60)} real hours)`], ['Year', `4 seasons (about ${(m * 28 / 1440).toFixed(1)} real days)`]],
      secs: [{ ul: ['The clock always runs and is the same for everyone, wherever they are.', `An island day is ${h} hours ${Math.round(m - h * 60)} minutes: not a neat slice of a real day, so mornings and seasons drift through your own week and nobody is shut out of one.`, `Four parts: ${(FI().parts || []).map(k => lk('part:' + k)).join(', ')}. Four seasons: ${SEASONS().map((n, i) => lk('season:' + i)).join(', ')}.`,
        `${lk('weather:sunny', 'Weather')} is drawn for each island day and is shared too.`, `Weekly things (the ${lk(T('tourney'), 'tourney')}, the ${lk(T('quests'), 'family quest')}, the legend of the week, the Big One\u2019s limit) run on real weeks. Shop shelves and bank interest run on real days.`, `The ${lk(T('spell'))} moves only your own clock.`] }], see: [T('tide'), T('events'), T('spell')] }; }],
    ['tide', 'how', '🌙', 'The tide', 'Low in the mornings and evenings.', 'tide low high cave rock pools', () => { const low = (FI().parts || []).filter(k => soft(() => W.NNVoyage.lowTide({ part: k }), false)); return { box: [['Low tide', low.map(k => lk('part:' + k)).join(', ') || 'Mornings and evenings']],
      secs: [{ ul: [`The tide is low in the ${list(low.map(k => PARTN()[k].toLowerCase()))} and high the rest of the day.`, `Only at low tide can you row to the ${lk('water:cave')}. Rowing home is always allowed.`, `Rock pools on the beaches show only at low tide (${lk(T('creatures'))}).`] }], see: [T('boat'), T('clock')] }; }],
    ['events', 'how', '🎉', 'Island events', 'What happens on which days.', 'event events calendar special day', () => ({ secs: [{ table: { cols: ['Event', 'When', 'What'], rows: [[lk(T('festival')), `Day ${HAND.festivalDay} of each season`, 'Bunting, 20% off at the Workshop, a gift from Marigold'], [lk(T('derby')), `Day ${HAND.derbyDay} of each season`, 'Points for size; prize cups'], [lk(T('meteor')), 'Some clear nights', 'Golden fish and fallen stars'], [lk(T('goldenhour')), 'Sunny evenings', 'Golden fish twice as likely'],
      [lk(T('runs')), 'Twice a season', 'The river fills with one kind'], [lk(T('legends'), 'Legend of the week'), 'Each real week', 'One legend far more likely'], [lk(T('tourney')), 'Each real week', 'Biggest of one kind wins'], [lk(T('quests')), 'Each real week', 'One goal for the whole family'], [lk(T('bigone')), 'Now and then, with family on', 'A giant at the pier']] } },
      { p: [`The ${lk('place:board')} shows today\u2019s events and what is coming.`] }], see: [T('clock'), 'place:board'] })],
    ['festival', 'how', '🎪', 'Season festivals', 'Day 1 of every season.', 'festival bunting discount marigold gift', () => ({ secs: [{ ul: [`On day ${HAND.festivalDay} of each season the island is hung with bunting.`, `Everything at the ${lk('shop:workshop')} is 20% off, and festival-only pieces are on the shelves.`, `${lk('person:marigold')} has a gift for you.`] }], see: [T('events'), T('shelf')] })],
    ['derby', 'how', '🏆', 'The fishing derby', 'Day 4 of every season: every fish scores by how big it is for its kind.', 'derby competition points prize cup', () => ({ secs: [{ ul: [`On day ${HAND.derbyDay} of each season every catch scores from 40 to 100 points by where its size falls in its kind\u2019s range, so any rod can win. Rarer fish score a fifth more for each step of rarity.`, 'Your best catch of the day counts, on the family\u2019s derby board.', 'Prizes are given once the derby day has ended, the next time you play: the Gold Cup for first place, the Silver Cup for second, the Ribbon Stand for everyone else who scored, and a laurel hat for all. Each derby gives one prize, for your final place.'] }], see: [T('medals'), T('events')] })],
    ['meteor', 'how', '🌠', 'Meteor nights', 'Some clear nights the stars fall.', 'meteor star shooting stars night star piece', () => ({ secs: [{ ul: [`About ${pct(HAND.meteor)} of clear (sunny) nights are meteor nights.`, `Golden fish are ${HAND.meteorGold} times as likely.`, 'On a clear night “Look up” turns the view to the sky, so you can watch the shower.', `Star pieces land on the grass: ${FINDS().filter(f => f.where === 'star').map(f => lk('find:' + f.id)).join(', ')}.`, `The ${lk('project:observatory')} brings them a little more often (once its dome is built; see its page).`, 'When you have picked up three star pieces in all, a Fallen Star is yours: a glowing piece for your home.', 'Cosimo the star-catcher visits on some meteor nights. The first time you help him with what he asks for, he leaves you a Star Telescope for your home.'] }], see: [T('golden'), 'list:treasures'] })],
    ['goldenhour', 'how', '🌇', 'Golden hour', 'A sunny evening.', 'golden hour evening sunny', () => ({ secs: [{ p: [`Whenever the ${lk('part:evening', 'evening')} is ${lk('weather:sunny', 'sunny')}, ${lk(T('golden'), 'golden fish')} are ${HAND.goldenHour} times as likely.`] }], see: [T('golden')] })],
    ['runs', 'family', '🐟', 'Fish runs and the shared net', 'Twice a season the river fills with one kind of fish.', 'run fish run net haul river mouth posts together', () => ({ secs: [{ ul: ['Twice a season (around days 2 to 3 and 5 to 7) one common river or river-mouth fish runs, and the river is full of it. The notice board says which.', 'During a run two players can work the **shared net** between the two posts at the river mouth: both hold the button for 12 seconds. Each gets a haul of four to seven run fish, once per run.'] }], see: [T('events'), 'water:river', 'water:mouth'] })],
    ['tourney', 'family', '🏅', 'The weekly tourney', 'Each real week one kind of fish: biggest catch wins.', 'tourney tournament weekly contest board', () => ({ secs: [{ ul: ['Each real week (from Monday) one fish that can be caught that week is featured. The family board ranks the biggest one each player lands.', 'The winner is posted on the family feed when the week ends.', 'Find it on the notice board under Tourney.'] }], see: [T('medals'), 'place:board'] })],
    ['controls', 'how', '🎮', 'Controls', 'Phone and laptop.', 'controls keys keyboard buttons how to move walk camera zoom rotate', () => ({ secs: [{ h: 'Phone', ul: ['**Walk:** the stick, bottom left.', '**Look round:** drag on the right side. **Zoom:** pinch.', '**Tilt:** drag up or down on the island to tip the view toward the horizon.', '**Indoors:** drag to look around the room and pinch to zoom.', '**Reset view:** a button appears once you have changed the view; tap it to snap back.', '**Look up:** on a clear night, “Look up” shows the sky and any meteor shower.', '**Cast:** tap the water, or the Cast button (hold it to aim).', '**Hook and reel:** the same button; hold to reel, let go to ease off.', '**Talk, use, net:** the second button, or tap the thing.', '**Run:** tap Run on and off.', '**Map:** tap the corner map. **Menu:** the menu button.'] },
      { h: 'Laptop', table: { cols: ['Key', 'Does'], rows: [['W A S D or arrows', 'Walk'], ['Mouse drag, Q, R', 'Turn the camera (drag up or down to tilt; indoors, drag to look around)'], ['Mouse wheel', 'Zoom'], ['Space', 'Cast (hold to aim), hook, hold to reel'], ['E', 'Talk, use, swing the net'], ['Shift', 'Tiptoe'], ['V (hold)', 'Run'], ['B', 'Scatter bait'], ['M', 'Map'], ['Esc', 'Menu, or close'], ['Enter', 'Type to family who are here'], ['C', 'Camera (photo mode)'], ['P', 'Crab pot'], ['F / L / J', 'Fly rod, lantern, jig through the ice']] } }], see: [T('settings'), T('running')] })],
    ['settings', 'how', '🔧', 'Settings', 'Menu, Settings.', 'settings options music sound mute graphics quiet zoom feedback', () => ({ secs: [{ ul: ['**Music** and **Sound:** on or off.', '**Corner map:** show or hide.', '**Quiet island:** hides family news, the “on the island” strip and your pinned line.', '**Camera:** closer or further (remembered). A reset-view button appears whenever the view has been changed.', '**Graphics:** Pretty or Fast.', '**Send feedback** and **Back to Hearthside**.'] }], see: [T('controls')] })],
    ['dressing', 'how', '👒', 'Getting dressed', 'Change clothes at your closet or in the Tailor\u2019s dressing room.', 'dress clothes closet wardrobe accessories accessory accessorize extras hat outfit hair colour color mirror dressing room outfits saved wear paint', () => { const SP = soft(() => W.NNActors.SPOTS, []), ST = soft(() => W.NNActors.sets(), {}); return { secs: [
      { ul: [`Clothes, hair and colours are changed in two places: the closet in your own home (walk up to it: Open closet) and the dressing room at the mirror in the ${lk('shop:tailor')}. The menu only shows what you have on.`, 'Everyone has a Plain Closet at home. If it is ever put away, a coat hook by the door opens the same closet.', `You wear one hat, one outfit, and one accessory in each of ${SP.length || 10} places, all at once: ${SP.map(q => q.name.toLowerCase()).join(', ')}.`, 'Tap a piece to put it on and tap it again to take it off. The closet says so when two pieces get in each other\u2019s way; nothing is forbidden.', 'Four hangers keep whole looks (hat, outfit, accessories, hair and colours): save one, then put it back on with one tap.', 'At the Tailor, trying a piece on adds it to what you are already wearing, so you see the whole look before you buy.', 'A piece you carry is put away while you fish, use the net or hold up a catch.'] },
      { h: 'Sets', ul: Object.keys(ST).map(n => `${n}: ${ST[n].map(q => q.name).join(', ')}.`).concat(['Wearing every piece of a set at once earns a little sparkle, nothing more.']) },
      { h: 'Paint and floors', ul: [`The cabin\u2019s paint (walls, roof, door, garden) is chosen at the paint pot by your own front door, or at the paint corner in the ${lk('shop:workshop')}.`, 'The same screen has a Sign tab: six free styles of sign for your front path, your name or a short line of your own, and a small emblem. Family see your sign by your cabin on Nook Lane.', `Wallpaper and flooring are set with the tool button at home, under Room, or at the same paint corner. See ${lk(T('decorating'))}.`] }], see: ['shop:tailor', 'line:wardrobe', T('decorating')] }; }],
    ['photo', 'how', '📷', 'Photo mode', 'A free camera, poses and a framed picture.', 'photo camera picture snapshot album share', () => ({ secs: [{ ul: ['Open it from Menu, Me, Photos, or press C.', 'Drag to look round you, pinch or scroll to zoom. Poses: stand, or hold up your latest catch.', 'The shutter frames the picture with your name, the place and the island date. Save or share it from there.', 'The last eight photos are kept on this device only.'] }], see: [T('snorkel')] })],
    ['map', 'places', '🗺️', 'The map', 'The corner map and the large map.', 'map where am i find place lost', () => ({ secs: [{ ul: ['Tap the corner map (or press M) for the large one. Pinch or scroll to zoom, drag to move.', 'It shows places, districts, islanders, family, bugs nearby (🦋), signs on the water (❔) and the Big One (🐋).', 'Pages for places and waters have a “Show on map” button.', 'It only opens outdoors.'] }, { h: 'Districts', p: [DIST().map(d => lk('district:' + slug(d.label))).join(' · ')] }], see: ['cat:places'] })],
    ['ranks', 'how', '🎖️', 'Angler ranks', 'Fifteen ranks earned by everything you do.', 'rank level xp points progress angler', () => { const R = soft(() => W.NNProgress.RANKS, []), G = EC().GIFTS || {}; return { secs: [{ p: ['Your rank is worked out afresh from your whole journal: catches (rarer ones count more), first catches, golden fish, size medals and finds. See it under Menu, Notebook, Ranks.'], table: { cols: ['Rank', 'Points', 'Gift'], rows: R.map((r, i) => [`${r.i} ${r.n}`, { t: num(r.at), v: r.at }, { t: (G.rank || [])[i] ? `${sh(G.rank[i])}, ${(G.rankBait || [])[i]} bait` : '', v: (G.rank || [])[i] || 0 }]) } }], see: [T('stamps'), T('collections')] }; }, () => soft(() => { const r = W.NNProgress.rank(); return r && r.n ? [`Your rank: ${r.n}`] : null; }, null)],
    ['stamps', 'how', '📮', 'Keepsake stamps', 'A book of stamps for things done.', 'stamp stamps achievements keepsakes book', () => { const s = soft(() => W.NNProgress.stamps(), null); return { box: s ? [['Stamps', s.total]] : [], secs: [{ p: ['Stamps mark firsts and feats: catches, collections, friendships, family things. Each pays a few shells. The book is under Menu, Notebook, Keepsakes, and it shows what each stamp is for.'] }], see: [T('ranks'), T('titles')] }; }, () => soft(() => { const s = W.NNProgress.stamps(); return [`Stamps: ${s.n} of ${s.total}`]; }, null)],
    ['titles', 'how', '🏷️', 'Titles', 'A line under your name that family can see.', 'title name tag', () => { const Tt = soft(() => W.NNProgress.TITLES, {}), P = (EC().PRICES || {}).titles || {}; return { secs: [{ p: ['Choose one under Menu, Me, Titles. Most are earned; a few can be bought there.'], table: { cols: ['Title', 'How'], rows: Object.keys(Tt).map(k => [Tt[k], P[k] ? { t: sh(P[k]), v: P[k] } : { t: 'Earned', v: 0 }]) } }], see: [T('stamps'), T('collections')] }; }],
    ['collections', 'how', '🔖', 'Collections and seals', 'A line for every kind of thing, five seals on each.', 'collection collections seals pips complete', () => { const C = EC().COLLECTIONS || { lines: [], pips: [] }; return { secs: [{ p: [`Each line counts what you have found of one kind. Seals fill at ${list(C.pips.map(pct))}, and each pays a gift. See them under Menu, Collections.`], table: { cols: ['Line', 'Out of'], rows: C.lines.map(l => [lk('line:' + l.id, l.name), { t: String(soft(() => EC().lineIds(l).length, 0)), v: soft(() => EC().lineIds(l).length, 0) }]) } }], see: [T('museum'), T('ranks')] }; }, () => soft(() => [`Seals: ${W.NNNotebook.seals()}`], null)],
    ['notebook', 'how', '📓', 'The notebook and the pinned line', 'A quiet pointer to what is closest to done.', 'notebook pin pinned line next goal what to do', () => ({ secs: [{ ul: ['Menu, Notebook has five rows: the island, your home, your collections, your gear and this week. Each says where you stand and the next step.', 'Pin one row and it shows as a single quiet line under the corner map. Tap the line to open the notebook.', 'The line hides during a fight, in menus, indoors and at sea, and Settings, Quiet island turns it off.', 'The wiki lives beside it, under the Wiki chip.'] }], see: [T('start'), T('settings')] })],
    ['bag', 'how', '🎒', 'The bag', 'One bag for everything you carry.', 'bag inventory full space carry pockets slots stack stacks bigger size sort swap', () => { const P = EC().PRICES || {}, bags = P.bags || [], size = soft(() => X.bagSize(), 20), stack = soft(() => X.STACK_MAX, 99); return { box: [['Slots', `${size} now`], ['Bigger bags', bags.length ? `30 for ${sh(bags[0])}, 40 for ${sh(bags[1])}` : '30, then 40'], ['Sold by', lk('shop:barnaby')], ['Where', 'Menu, Bag']],
      secs: [{ ul: [`Everything you carry sits in one grid. **One slot each:** a fish, a stack of one kind of find (up to ${stack} to a stack), a packed piece of clothing, a treasure map.`, `Bait, lures and charms live in ${lk('topic:tackle', 'the Tackle box')} and take no room. Rods, the net, kits and crab pots are tools on the ${lk('topic:gear', 'Gear screen')} and take none either.`, 'Tap a slot to see what you can do with it: show it off, let it go, put a bug on the hook, put clothes on, read a map, and, in the right place, sell, donate, give or store it.', 'Sort by kind, by value or by newest. Empty slots show as empty, so you can see your room at a glance.'] },
        { h: 'When it is full', ul: ['A fresh catch offers a swap: pick something to let go (cheapest first) and the fish takes its place.', 'A find whose kind you already carry tops up its stack and needs no slot.', 'A new kind of find is left where it is: the shell stays on the sand, the bug is left in peace, a crab pot keeps its catch in the water. Come back with room.', 'At home, anything that will not fit goes into storage and a line says so. Nothing is ever thrown away.'] },
        { h: 'More room', ul: [bags.length ? `Barnaby sells the Roomy Bag (30 slots, ${sh(bags[0])}) and then the Voyager\u2019s Bag (40 slots, ${sh(bags[1])}).` : 'Barnaby sells two bigger bags.', `The cellar (${lk('topic:home', 'a home step')}) adds five more slots.`, `Spare things live in ${lk('topic:storage', 'home storage')}, which never fills.`] }], see: [T('storage'), T('gear'), T('tackle'), T('selling')] }; }],
    ['gear', 'how', '🎣', 'Gear', 'Your tools, on one screen. They take no room.', 'gear equip equipment tools rod net kit lantern fly auger crab pots rack', () => ({ box: [['Where', 'Menu, Bag, Gear'], ['Bag room used', 'None']],
      secs: [{ ul: ['**Rod:** choose among the rods you own. A better rod widens the green and reaches harder fish.', `**Line end** and **bait on the hook** show what ${lk('topic:tackle', 'the Tackle box')} has fitted; change them there.`, '**Net:** the bug net is always with you.', `**Ways of fishing:** the fly rod, the fishing lantern and the ice auger, and where each is used. They are used from their own buttons by the water (${lk('topic:ways', 'other ways to fish')}).`, '**Crab pots:** how many you own, how many are in the water, and whether one is ready.', 'The tool rack lists what you own and are not using. A tool bought at a shop goes straight here.'] }], see: [T('bag'), T('tackle'), T('rods')] })],
    ['storage', 'home', '📦', 'Home storage', 'A chest at home that never fills.', 'storage chest store keep stash home unlimited larder cellar safe', () => ({ map: spot('nook'), box: [['Room', 'No limit'], ['Where', 'The Storage Chest in your home'], ['Holds', 'Fish and finds']],
      secs: [{ ul: ['Every home is given a **Storage Chest**. Walk up to it and open it. If you ever put the chest away, a hatch by the door opens storage just the same.', 'Two panes: your bag and your storage. Tap a thing to move it; a stack can move one at a time or all at once. "Store all fish" and "Store all finds" empty the bag in one go.', 'Things in storage are safe: they are never sold, given away or counted against your bag.', 'The museum, the family aquarium, islanders, visitors and family projects only look **in your bag**. When something they want is in storage a line tells you, so you can fetch it.', 'The cellar adds a second way in, by your front door, and five bag slots.'] }], see: [T('bag'), T('home')] })],
    /* ---- bugs and finds ---- */
    ['bugs', 'finds', '🦋', 'Bugs and the net', 'Tiptoe, watch the ring, swing the net.', 'bug bugs net catch insect tiptoe ring flee butterfly', () => ({ box: [['Kinds', FINDS().filter(f => f.kind === 'bug').length], ['Table', lk('list:bugs')]],
      secs: [{ ul: ['Bugs appear as you walk, like fish. Each has a ring on the ground: white, **green** when your net reaches, **orange** when it is nervous, pale blue for “wait”.', 'Go slowly. Close to a common or uncommon bug you tiptoe by yourself; for rarer ones hold Shift or push the stick gently.', 'Swing with the Net button, E, or a tap on the bug. A ❗ gives about a second of warning before it flees.', 'Rarer bugs get nervous sooner and from further off, will not sit long, and may dodge a swing. Your first three bugs are easy.', 'Running scatters them.'] },
        { h: 'How they move', table: { cols: ['Behaviour', 'What to do', 'Bugs'], rows: Object.keys(MOVE_HOW).map(m => [cap(m), MOVE_HOW[m], { t: String(FINDS().filter(f => f.move === m).length), v: FINDS().filter(f => f.move === m).length }]) } },
        { h: 'Where they live', table: { cols: ['Place', 'Bugs'], rows: Object.keys(((NI().wheres || {}).bug) || {}).map(k => [NI().wheres.bug[k], { t: String(FINDS().filter(f => f.kind === 'bug' && f.where === k).length), v: 0 }]) } }], see: ['list:bugs', T('tackle'), 'line:bugs'] })],
    ['beach', 'finds', '🐚', 'Beach finds', 'Shells and other things on the sand.', 'shell shells beach sand pick up beachcombing driftwood', () => ({ box: [['Kinds', FINDS().filter(f => f.kind === 'shell').length], ['Table', lk('list:shells')]], secs: [{ ul: ['Walk the beaches and tap or walk onto anything lying on the sand.', 'The sand is re-laid twice in every part of the day, roughly every half hour to an hour, with more after rain.', 'Some kinds only wash up on certain shores; each page says where.', 'Shells can decorate a tank or a shelf at home.'] }], see: ['list:shells', T('bottles'), T('creatures')] })],
    ['creatures', 'finds', '🦀', 'Sea creatures', 'Tide pools, rock pools, seaweed heaps, banks and crab pots.', 'creature creatures crab starfish tide pool rock pool seaweed wrack hermit', () => ({ box: [['Kinds', FINDS().filter(f => f.kind === 'creature').length], ['Table', lk('list:creatures')]],
      secs: [{ table: { cols: ['Where', 'Creatures'], rows: Object.keys(((NI().wheres || {}).creature) || {}).map(k => [NI().wheres.creature[k], { t: String(FINDS().filter(f => f.kind === 'creature' && f.where === k).length), v: 0 }]) } },
        { ul: [`Creatures are not simply picked up. The lively ones (crabs, hermits, newts, tadpoles, brittle stars) take a hand line; the still ones (stars, anemones, urchins, snails, slugs, jellies) take gentle hands. See ${lk(T('handcatch'), 'Catching sea creatures')}.`, 'Running up spooks them first: crabs sidle off, hermits tuck in and peek out when you stand still. A calm approach helps.', `Rock pools show only at ${lk(T('tide'), 'low tide')}. Seaweed heaps come with rain and storms.`, `Some only climb into ${lk(T('pots'), 'crab pots')}.`, `Creatures can live in a tank at home or be given to the ${lk(T('aquarium'), 'family aquarium')}.`] }], see: [T('handcatch'), 'list:creatures', T('pots'), T('tide')] })],
    ['handcatch', 'finds', '🤲', 'Catching sea creatures', 'A hand line for the lively ones, gentle hands for the still ones.', 'catch creature crab hermit starfish anemone urchin snail jelly hand line gentle hands cup lift tug grab stir yank tide pool rock pool lost hide bait', () => ({
      secs: [{ h: 'The hand line (Drop a line)', ul: ['You kneel and lower a morsel. The creature comes over and may tug once, twice or several times: do nothing. Sometimes it grabs straight away, sometimes after a long tease.', 'When it grabs, the line goes tight, a ring spreads and the button reads Lift! Start lifting within about a second.', 'Lift slowly: hold and let go to keep the mark in the green. When the meter flashes it is about to yank: let go until it stops.', 'Too fast and it lets go. Too slow, or lifting too soon, and it backs off to be coaxed again; after two or three of those it goes to hide.', 'A hermit grabs and tucks into its shell: wait until it peeks out before lifting.', 'One bait from your bag goes on the line if you have any (a quicker bite and one more chance). It works without.'] },
        { h: 'Gentle hands (Cup your hands)', ul: ['Hold to fill the calm bar.', 'When the water ripples and the bar trembles, the creature is about to stir: let go for that moment, then hold again.', 'Holding through a stir, or leaving your hands slack for too long, lets it slip away.', 'An anemone closes up instead: take your hands off and wait for it to open. It will do that once.', 'An urchin is lifted by letting go inside the green zone near the end of the bar. Too late and you get prickled.'] },
        { h: 'Good to know', ul: ['A creature that gets away only hides for a little while (about 20 to 45 seconds, longer for rare ones), so try again.', 'Your first three creatures cannot get away.', 'Rarer creatures tease longer, stir more often and give less warning.', 'After one gets away, the next gives a little more warning.', 'Hold with the button, Space or E, or a finger on the lower right of the screen. Walk away or tap Leave it to stop.', 'Crab pots, shells and treasures are as before.'] }], see: [T('creatures'), 'list:creatures', T('tide'), T('pots')] })],
    ['pots', 'finds', '🪤', 'Crab pots', 'Drop one in the water and come back later.', 'crab pot trap pots', () => { const P = EC().PRICES || {}; return { box: [['Sold by', lk('shop:barnaby')], ['Ready after', HAND.potMin + ' real minutes'], ['Most you can own', `${P.potMax} (${P.potMaxBoathouse} after the Boathouse)`]],
      secs: [{ ul: [`Each pot costs more than the last: ${list((P.pots || []).map(num))} shells.`, 'Set one with the pot button (P) at the water\u2019s edge. It is ready after ' + HAND.potMin + ' real minutes, whether you are playing or not.', `What climbs in depends on the water: sea, fresh water, the ${lk('water:cave')} pool and the ${lk('water:open')} each have creatures of their own, ${HAND.potOwn} times as likely there.`, `Pots four and five need the ${lk('project:boathouse')}.`] }], see: [T('creatures'), 'list:creatures'] }; }],
    ['bottles', 'finds', '🍾', 'Bottles, maps and treasure', 'One bottle a day, and where X marks the spot.', 'bottle message map treasure dig x marks buried', () => ({ box: [['Treasures', FINDS().filter(f => f.kind === 'treasure').length], ['Table', lk('list:treasures')]], secs: [{ ul: ['One bottle may wash up on a beach each island day. Inside: a note, some shells, or a treasure map.', 'You can hold three maps. Each marks an X on the large map; stand there and choose Dig.', `Buried treasure: ${FINDS().filter(f => f.where === 'dig').map(f => lk('find:' + f.id)).join(', ')}.`, `Star pieces are treasures too, but they fall on ${lk(T('meteor'), 'meteor nights')}.`] }], see: ['list:treasures', T('beach')] })],
    /* ---- places ---- */
    ['museum', 'places', '🏛️', 'The museum', 'One of everything, in rooms you can walk through.', 'museum donate donation curator tank cabinet wing', () => ({ map: spot('museum'), box: [['Keeper', lk('person:odalie')], ['Rooms', Object.keys(HAND.rooms).length]], secs: [{ ul: ['Give Odalie one of each kind of fish and find. Donate lists both together; a plain fish is taken before a golden one.', 'Walk up to a tank or cabinet and choose Look for a close view, or ask Odalie for the tour.', 'Finishing a room, and every 25 donations, is told to the family.'] },
      { h: 'Rooms', ul: Object.keys(HAND.rooms).map(id => `${lk('room:' + id)}${HAND.rooms[id].waters ? ': ' + HAND.rooms[id].waters.map(waterN).join(', ') : ''}`) }], see: [T('collections'), T('aquarium')] }), () => [`Fish given: ${(save().museum || []).length} of ${FISH().length}`, `Finds given: ${(save().museumF || []).length} of ${FINDS().length}`]],
    ['boat', 'places', '🚣', 'The rowboat', 'From the pier to the Sea Cave and the Open Sea.', 'boat row rowboat voyage sail trip sea cave open sea', () => ({ map: spot('boat'), secs: [{ ul: [`The rowboat is tied to the ${lk('place:pierEnd', 'pier')}.`, `**${lk('water:cave')}:** only at ${lk(T('tide'), 'low tide')}. Land on the islet and fish the grotto pool. Rowing home is always allowed.`, `**${lk('water:open')}:** at any tide. You stay in the boat. Hold “Drop line” to lower it through ${list(BANDS)}; each depth has its own fish, and a shape passing your hook comes up as a shadow to cast at.`,
      `**${lk(T('seat'), 'A second seat')}:** a family member at the pier can climb aboard.`, 'Crab pots can be dropped in both places.'] }], see: [T('tide'), T('seat'), T('pots')] })],
    ['snorkel', 'places', '🤿', 'Snorkelling', 'Look under the water at Coral Cove, and photograph what you see.', 'snorkel swim dive underwater snaps snapshot book reef', () => { const ok = (o) => soft(() => W.NNSnorkel.canGo(Object.assign({ season: 1, part: 'day', weather: 'sunny' }, o)).ok, true);
      const se = SEASONS().filter((n, i) => ok({ season: i })), pa = (FI().parts || []).filter(k => ok({ part: k })), wx = (FI().weathers || []).filter(k => !ok({ weather: k }));
      return { map: spot('snorkel'), box: [['Where', lk('place:snorkel')], ['Seasons', se.join(', ')], ['Times', pa.map(k => PARTN()[k]).join(', ')], wx.length ? ['Not in', wx.map(cap).join(', ')] : null], secs: [{ ul: ['Take a mask from the rack on the Coral Cove beach.', 'You swim in a scene of its own. Rarer fish are shyer: drift, do not chase.', 'The shutter rates each subject one to three stars for size, centring and a side-on view.', 'Snaps fill the Snapshot Book (Menu, Collections, Snaps), with gifts at 5, 15 and 30 kinds.'] }], see: ['water:reef', T('photo')] }; }],
    /* ---- people ---- */
    ['friendship', 'people', '❤️', 'Friendship and hearts', 'Five hearts with each wandering islander.', 'friend friendship hearts heart befriend talk daily', () => { const G = EC().GIFTS || {}, d = G.daily || {}; return { secs: [{ p: [`${list(soft(() => X.VILLAGERS, []).map(v => lk('person:' + v.id)))} each have five hearts. Say hello once an island day for 1 point; bring what they ask for 3 points.`],
      table: { cols: ['Hearts', 'Points', 'What it gives'], rows: HAND.hearts.map((p, i) => [{ t: '❤️'.repeat(i + 1), v: i + 1 }, { t: String(p), v: p }, ['A piece of their story', `A small present each day (${d.base} shells plus ${d.perHeart} a heart, and ${d.bait} bait)`, 'Tips about fish you have not caught that are out now', 'They sometimes visit your home', `Best friends: ${sh(G.bestFriends)} and a note on the family feed`][i]]) } },
      { p: ['Every heart also tells another piece of their story. Until two hearts, they only ask for easy things from the pond, river, sea and beach.'] }], see: [T('requests'), T('giftsets')] }; }],
    ['requests', 'people', '🙏', 'Favours', 'An islander asks for a fish or a find.', 'request favour favor ask bring quest islander wants', () => { const G = EC().GIFTS || {}, a = G.favourFish || {}, b = G.favourFind || {}; return { secs: [{ ul: ['Each wandering islander may ask for one thing an island day: usually a fish, sometimes a common find. They say where to look.', `Reward for a fish: its price ×${a.mul} plus ${a.add} shells; for a find: ×${b.mul} plus ${b.add}. Also ${G.favourBait} bait, 3 friendship points and one piece of their ${lk(T('giftsets'), 'gift set')}.`, 'They take a plain fish before a golden one.', `Fish they are asking for lose their ${lk(T('homes'), 'home stretch')} handicap while the request stands.`] }], see: [T('friendship'), T('giftsets')] }; }],
    ['giftsets', 'people', '🎁', 'Gift sets', 'Each islander has a set of furniture and a hat that cannot be bought.', 'gift set furniture hat pip marigold tuck lily sunny mariner', () => { const G = EC().GIFTS || {}; return { secs: [{ p: [`Every favour gives one piece you do not have yet. A whole set pays ${sh(G.setWhole)} and is told to the family; after that a favour pays ${sh(G.favourSetDone)} instead.`], table: { cols: ['Islander', 'Pieces'], rows: soft(() => X.VILLAGERS, []).map(v => [lk('person:' + v.id), (W.NN_DECOR || []).filter(d => d.src === v.id).map(d => d.name).join(', ')]) } }, { p: ['Each set also has a hat. An islander\u2019s “Gift set” button shows how far you are.'] }], see: [T('requests'), T('decorating')] }; }],
    /* ---- your home ---- */
    ['home', 'home', '🏡', 'Growing your home', 'Nine steps, built at once and paid off at the bank.', 'home house cabin upgrade bigger room grow expand steps ladder', () => { const S = EC().HOME_STEPS || [], sh0 = (EC().HOME_SHARE || []).filter(Boolean); return { map: spot('nook'), box: [['Steps', S.length], ['In all', sh(S.reduce((a, s) => a + s.price, 0))], ['Builder', lk('person:workshop')]],
      secs: [{ ul: ['Steps come in order. Oakley builds each at once; nothing is paid up front.', `The price goes into your home book at the ${lk(T('bank'), 'bank')}: no interest, no deadline. The next step opens when the book is clear.`, sh0.length ? `If you like, ${list(sh0.map(pct))} of each sale can go toward the book by itself.` : ''].filter(Boolean) },
        { h: 'The ladder', table: { cols: ['#', 'Step', 'Price', 'What you get'], rows: S.map((s, i) => [{ t: String(i + 1), v: i + 1 }, lk('home:' + s.id), { t: num(s.price), v: s.price }, s.what]) } }], see: [T('bank'), T('decorating'), T('charmscore')] }; }, () => soft(() => { const n = W.NNHome.next(); return [n ? `Your next step: ${n.name}` : 'Every step is built.', `Home book: ${num(W.NNBank.loan())} shells owed`]; }, null)],
    ['bank', 'home', '🏦', 'The Shell Bank', 'Savings that grow a little, and the home book.', 'bank savings interest loan debt owe penny deposit withdraw', () => { const B = EC().BANK || {}; return { map: spot('bank'), box: [['Keeper', lk('person:bank')], ['Interest', `${B.rate * 100}% a real day`], ['At most', `${B.dayMax} shells a day`]],
      secs: [{ h: 'Savings', ul: ['Put shells in and take them out freely. Any shop can take the rest of a price from savings; it asks once first.', `Savings grow ${B.rate * 100}% each real day, counted on the lowest balance since the last payment, at most ${B.dayMax} shells a day and ${B.daysMax} days at once.`, `All the interest you are ever paid cannot pass ${pct(B.lifeCap)} of the shells you have earned by playing. Leaving the game open earns nothing extra.`] },
        { h: 'The home book', ul: [`What you still owe on your ${lk(T('home'), 'home')}. Pay any amount, any time, from pocket or savings.`, 'No interest and no deadline.', (EC().HOME_SHARE || []).filter(Boolean).length ? `You may send ${list((EC().HOME_SHARE || []).filter(Boolean).map(pct))} of each sale toward it. It is off unless you choose it.` : ''].filter(Boolean) },
        { p: [`When the new shops, bank and family projects opened, the island\u2019s shells were recounted once: everyone who was here before started again from ${num(B.resetStart)} shells. Nothing else was touched.`] }], see: [T('home'), T('selling')] }; }, () => soft(() => [`Savings: ${num(W.NNBank.savings())} shells`, `Home book: ${num(W.NNBank.loan())} shells owed`], null)],
    ['decorating', 'home', '🛋️', 'Decorating and tanks', 'Arrange your rooms and put your catch on show.', 'decorate furniture tank display place move nook room wallpaper floor', () => { const tanks = (W.NN_DECOR || []).filter(d => d.kind === 'tank'), SZ = soft(() => W.NNNook.SIZES, []), SN = soft(() => W.NNNook.SIZE_NAME, []); return { secs: [{ ul: ['At home, press the tool button. Pick a piece from the tray, drag it on the floor, then Turn, Put away or Place. On a laptop: R turns, Enter places, Esc cancels, Delete puts away.', 'Tap a tank to choose its fish, creatures, ornaments, floor, backdrop and light. Shells and treasures can be ornaments.', 'Pedestals, shelves, terrariums and plaques show finds, bugs or a mounted fish.', `Furniture comes from the ${lk('shop:workshop')}, from islanders\u2019 ${lk(T('giftsets'), 'gift sets')}, and as prizes and keepsakes.`] },
      { h: 'Tanks', table: { cols: ['Tank', 'Fish', 'Ornaments', 'Floor space', 'Workshop price'], rows: tanks.map(d => [d.name, { t: String(d.cap || ''), v: d.cap || 0 }, { t: String(d.slots || ''), v: d.slots || 0 }, `${d.w} × ${d.d}`, d.src === 'shop' ? { t: num(soft(() => EC().cost('decor:' + d.id), d.price)), v: d.price } : { t: 'Not sold', v: 0 }]) } },
      SZ.length ? { h: 'Room sizes', p: [SZ.map((s, i) => `${SN[i] || ''} ${s[0]} × ${s[1]}`).join(' · ') + `. Bigger rooms are steps of ${lk(T('home'))}.`] } : null], see: [T('home'), T('charmscore'), 'shop:workshop'] }; }],
    ['charmscore', 'home', '💖', 'Charm score', 'How lovely your home is, as a number the family can compare.', 'charm score nook rating points', () => ({ secs: [{ ul: ['Every piece you have placed adds charm, dearer pieces more.', 'Every fish on show adds by its rarity, a legendary far more than a common one, and three times as much if it is golden.', 'Creatures and ornaments in tanks count as well, and a loft counts both rooms.', 'Your score is on the family\u2019s charm board, and visitors see your real rooms.'] }], see: [T('decorating')] }), () => soft(() => [`Your charm: ${num(W.NNNook.charm(save().nook))}`], null)],
    /* ---- family ---- */
    ['projects', 'family', '🏗️', 'Family projects', 'Seven things the whole family builds, one at a time.', 'project projects build bridge lift boathouse greenhouse lamp windmill observatory town hall give donate pot', () => { const P = EC().PROJECTS || []; return { map: spot('projectBoard'), box: [['Projects', P.length], ['Keeper', lk('person:hall')]],
      secs: [{ table: { cols: ['#', 'Project', 'Shells', 'Opens'], rows: P.map((p, i) => [{ t: String(i + 1), v: i + 1 }, lk('project:' + p.id), { t: num(soft(() => EC().pot(p.id), p.pot)), v: p.pot }, cap(list((p.opens || []).map(o => OPENS[o] || o)))]) } },
        { ul: ['One is under way at a time, in this order. Each needs a pot of shells and a list of things to gather; each page has the list and where to look.', `Give at the ${lk('place:projectBoard')} or to Mayor Quill at ${lk('place:hall')}. Everyone\u2019s gifts add up.`, 'When the pot and the list are full the ribbon is cut, there is a party, the next project opens, and each giver may claim a keepsake. The title goes to whoever gave the most (a tie shares it).', 'The bridge and the lift are built the same day. The later projects can be funded now and count in full, but their buildings are not in the game yet: they show as “funded: the builders are on their way”, and what they bring arrives automatically for every family that funded them. Each project page says what is given at once and what is still to come.', 'Never more than a pot needs is taken. If two gifts cross and a pot gets more than it holds, the extra shells come back to the newest giver by themselves.'] }], see: ['place:hall', T('aquarium')] }; }, () => soft(() => { const c = W.NNProjects.current(); return [c ? `Under way: ${c.row.name}` : 'Every project is funded.']; }, null)],
    ['aquarium', 'family', '🐠', 'The family aquarium', 'Every kind needs giving once, by anyone. The island grows as it fills.', 'aquarium family tank give milestone fountain statue fireworks', () => { const G = (EC().GIFTS || {}).aquarium || []; return { map: spot('aqua'), secs: [{ ul: ['Each kind of fish, and each sea creature, needs giving once by anyone in the family. A plain fish is taken before a golden one.', 'Inside are the entrance, a gallery and an upper walk. Choose Look inside for a close view that says who gave each one.'] },
      { h: 'The twelve milestones', table: { cols: ['Kinds given', 'What appears', 'Thank-you gift'], rows: HAND.mileName.map((n, i) => [{ t: i < HAND.mile.length ? String(HAND.mile[i]) : 'Every kind', v: i < HAND.mile.length ? HAND.mile[i] : 9999 }, n, { t: G[i] ? sh(G[i]) : '', v: G[i] || 0 }]) } }, { p: ['Each milestone also brings a piece for your home. Everyone claims their own gift, for the milestones the family reaches from their own first gift on: milestones reached before you first gave are not counted.', 'The list is checked again just before a gift is taken, so if someone has just given that kind yours stays with you. Giving a golden fish, or the Big One, asks for a second tap.'] }], see: [T('museum'), T('projects')] }; }],
    ['quests', 'family', '🌟', 'The family quest', 'One goal a real week for everyone together.', 'quest weekly goal family star', () => { const Q = ((EC().GIFTS || {}).quest) || {}, a = Q.first || {}, b = Q.second || {}; return { secs: [{ ul: ['Each real week has one goal: so many fish, fish from one water, metres of fish, rare fish, bugs, beach finds, museum gifts or favours. Everyone\u2019s count adds up.', `Everyone who helped claims ${sh(a.shells)}, ${a.bait} bait and a quest star.`, `Reach twice the goal for a second star and ${sh(b.shells)}, ${b.bait} bait.`, 'The goal grows with how many of you helped last week. A finished quest you did not claim pays out on your next visit.', 'It is on the notice board under Quest.'] }], see: ['place:board', T('events')] }; }],
    ['bigone', 'family', '🐋', 'The Big One', 'A giant that takes a family to land.', 'big one whale giant help reel together pier', () => { const f = fishBy(soft(() => X.BIG_ID, 'the_big_one')); return { box: [f ? ['Fish', lk('fish:' + f.id)] : null, ['Seen', `about ${pct(HAND.bigOdds)} of day parts`], ['Needs', 'another family member on the island']],
      secs: [{ ul: [`On about one part of the day in eleven, and only while another family member is on the island, a giant finned shadow circles off the end of the ${lk('place:pierEnd', 'pier')}. It shows as 🐋 on the map.`, `Anyone can hook it, but the line only comes in while at least one other player within ${HAND.bigNear} paces holds “Help reel!”.`, `Alone it holds its distance and slips away after ${HAND.bigWait} seconds. It never snaps the line.`,
        `Each player can land one a real week; helping is unlimited and pays ${sh((EC().GIFTS || {}).bigHelp)}.`, f ? `It sells for ${sh(sellFish(f))}, and belongs in the museum like any fish.` : ''].filter(Boolean) }], see: ['water:pier', T('together')] }; }],
    ['tags', 'family', '🏷️', 'Tag and release', 'Let a fish go with your tag on it for family to catch later.', 'tag release let go tagged float', () => ({ secs: [{ ul: ['On the catch card choose “Tag & let go”.', 'Now and then a family member meets a tagged fish waiting under a small orange float. It has grown a little (1.5% an island day, up to 15%).', 'Their catch card says who tagged it, and you hear about it.'] }], see: [T('together')] })],
    ['seat', 'family', '🛶', 'The second seat', 'Two in the rowboat.', 'second seat passenger boat two together climb aboard', () => ({ secs: [{ ul: [`When someone is rowing out to the ${lk('water:open')}, a family member at the pier can choose “Climb aboard”.`, 'The passenger goes where the rower goes, fishes alongside, and is set back on the pier if the rower leaves.'] }], see: [T('boat')] })],
    ['together', 'family', '👋', 'Playing together', 'Seeing each other, chat, visits and the buddy bonus.', 'together multiplayer family online chat emote visit live coop buddy say', () => ({ secs: [{ ul: ['Family who play at the same time see each other walk and fish. Alone, the island is just as whole.', `Talk in the ${lk('topic:chat', 'family chat')}: the speech button opens it (Enter on a laptop). What you say also shows over your head.`, 'Hold up a fresh catch and people nearby see it.', ...(window.NNShared && NNShared.ON ? ['**One shared island:** a shell, a piece of driftwood, a star piece, a bottle or a sea creature is there once for everybody. Whoever reaches it first keeps it and it is gone for the rest, until the beaches are next re-stocked (twice in each part of the day).', 'A sea creature someone is already coaxing out with a hand line or gentle hands is theirs to try first; if it gets away, it is anyone\u2019s again.', 'A bug is seen by everybody near it, and whoever nets it first keeps it. Run at it and it is frightened off for everyone.', 'Family see your fishing lantern, your ice holes, your crab-pot floats and your bait on the water, and how you are fishing. They may fish by your lantern\u2019s light (no lantern of their own needed) and drop a line in your ice holes, one angler at a hole at a time. A crab pot is only its owner\u2019s to pull.'] : []), `**Buddy bonus:** fishing within ${HAND.buddyR} paces of someone brings ${pts(OD().buddy)} luck toward rarer fish (see ${lk(T('rarity'))}).`, `Up to five family cabins stand on ${lk('district:nook_lane', 'Nook Lane')}, each painted its owner\u2019s way. Walk in to visit, live or as it was last left.`, 'Everyone keeps their own shells, bag, museum and home.', 'Settings, Quiet island hides the news of others.'] }], see: [T('chat'), T('bigone'), T('runs'), T('tags'), T('quests')] })],
    ['chat', 'family', '💬', 'Family chat', 'Talking with family who are on the island with you.', 'chat talk say type message speech emote quick history dock keyboard enter notes quiet', () => ({ secs: [{ ul: ['The speech button opens and closes the chat. It shows while family are on the island, or while there is something from today to read back.', 'On a laptop the chat sits bottom-left: a one-line bar, a few lines or tall (drag its top edge, or use the arrow). Enter puts the cursor in the box, Enter sends, Esc leaves it.', 'On a phone it hangs under the clock and the map. Pull its handle down for more, and it keeps clear of the keyboard. Held sideways it sits down the right-hand side.', 'The smiley beside the box has emotes and ready-made lines, your most used first. They work even when nobody is near: they show over your head.', 'Everyone has their own colour and the face of their own character. Arrivals, show-offs and other island news are thin lines in between; the bell hides them.', 'When the chat is closed, a family line shows as a small note by the speech button, and as a count. Notes wait while you are fighting a fish, reading a card or talking to someone.', 'Settings, Chat notes: Quiet keeps only the count. Quiet island does the same.', 'Nothing said here is stored on a server. The last day of it is kept on this device only, and Settings, Chat history can forget it.'] }], see: [T('together')] })]
  ];
  function kGuides() { for (const g of GUIDES) add(T(g[0]), 'topic', g[1], g[3], g[4], g[6], { pic: ['e', g[2]], keys: g[5], hand: true, rec: g[7] || null }); }

  /* Every kind of page. To add a kind, write a function that calls add(...) for each of its pages and list it here. */
  const KINDS = [kGuides, kTackle, kPlaces, kPeople, kFamily, kTime, kFish, kFinds];

  /* ---------- what other files call ---------- */
  const KIND_ALIAS = { bug: 'find', creature: 'find', shell: 'find', treasure: 'find', finds: 'find', guide: 'topic', how: 'topic', keeper: 'person', islander: 'person', villager: 'person', proj: 'project', collection: 'line', coll: 'line', kit: 'way', step: 'home' };
  function idFor(kind, key) {
    ensure(); if (kind == null) return null; let k = String(kind), v = key == null ? '' : String(key);
    if (key == null && ALL[k]) return k;
    if (k === 'item' || k === 'key') { const p = v.split(':'); k = p[0]; v = p.slice(1).join(':'); if (k === 'wear') return ALL['shop:tailor'] ? 'shop:tailor' : null; if (k === 'decor') return ALL['shop:workshop'] ? 'shop:workshop' : null; if (k === 'pot') return T('pots'); if (k === 'spell' || p[0] === 'spell') return T('spell'); if (k === 'bait' || k === 'bait5') return T('bait'); }
    if (k === 'thing') return ALL['fish:' + v] ? 'fish:' + v : ALL['find:' + v] ? 'find:' + v : null;   // a fish or a find, whichever the id is
    k = KIND_ALIAS[k] || k;
    for (const id of [k + ':' + v, k + ':' + v.replace(/s$/, ''), k + ':' + v + 's', k + ':' + slug(v)]) if (ALL[id]) return id;
    if (k === 'stretch') { const f = fishBy(v), h = f && (FI().homes || {})[f.id]; if (h) return 'stretch:' + f.water + ':' + h.replace('!', ''); }
    const t = norm(v); for (const id of ORDER) if (ALL[id].kind === k && norm(ALL[id].title) === t) return id;
    return null;
  }
  function page(id) { ensure(); const p = ALL[id]; if (!p) return null; const keep = docs.has(id), t = text(id); if (!keep) docs.delete(id); return { id, title: p.title, kind: p.kind, text: t }; }
  /* tests: every link that points nowhere, and every page that fails to build */
  function check() {
    ensure(); const dead = [], bad = [];
    for (const id of ORDER) { let d; try { d = ALL[id].build ? ALL[id].build() : {}; d.box = (d.box || []).filter(Boolean); d.secs = (d.secs || []).filter(Boolean); d.see = d.see || []; for (const l of linksOf(d)) if (l && !ALL[l]) dead.push(id + ' -> ' + l); } catch (e) { bad.push(id + ': ' + e.message); } }
    return { pages: ORDER.length, dead, bad };
  }
  W.NNWiki = { init, search: (q, n) => soft(() => search(q, n), []), page: id => soft(() => page(id), null), open: id => soft(() => open(id), false), openSearch: q => soft(() => openSearch(q), false), ids: () => { ensure(); return ORDER.slice(); }, idFor: (k, v) => soft(() => idFor(k, v), null),
    dbg: { check, html: id => { ensure(); return pageHTML(id); }, state: () => ({ view, hist: hist.length, hi, docs: docs.size, indexed: idxAt, done: idxDone }), hand: () => { ensure(); return ORDER.filter(i => ALL[i].hand); } } };
})();
