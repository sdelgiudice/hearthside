'use strict';
/* ============ Nibble Nook · the bag, the gear screen and home storage (window.NNBag) ============
   One bag for everything you carry, an equip screen for tools, and a chest at home that never fills.

   WHAT IS WHERE IN THE SAVE (nothing was renamed, so every other file keeps working):
     save.bag     [{ f, cm, g?, t?, fl? }]   fish, one slot each
     save.pack    { findId: n }              finds carried, one slot per kind (99 to a stack, then another slot)
     save.packed  ['slot:id']                packed clothes, one slot each (shops.js)
     save.maps    [{ x, z }]                 treasure maps, one slot each (finds.js)
     save.bagSize 30 | 40                    bought from Barnaby; absent = 20. Only ever grows (merged as the larger).
     save.store   { f: [[id, cm, g, t, fl]], p: { findId: n } }   home storage: fish as short lists, finds as counts.
                                             Travels whole with the bag, from the newer copy (game.js NN_MERGE copies it).
     save.bagV    { v: 1, at, kept, moved, n, chest, told }       the one-time move of old pockets (see migrate()).
     save.nook.chestS  1 = the Storage Chest piece was given, 2 = it has been opened once.
   The counting itself (X.bagUsed / bagFree / bagSize / bagRoom) lives in game.js, in one place.
   Bait, lures and charms are the Tackle box's (tackle.js); rods, the net, kits and crab pots are tools on the Gear
   screen here and take no room.

   Exports: migrate, merge, init, open(), openGear(), openStore(), sellHTML, sellClick, swap(host, label, onRoom),
   has(id) (how many of a fish or find are in storage), putFind(id, n), putFish(it), storeCount(), dbg. */
(function () {
  let X = null, G = null, T = null;
  const S = () => X.save, $ = id => document.getElementById(id), esc = s => X.esc(String(s == null ? '' : s));
  const STACK = 99, PAGE = 40, CHEST = 'f_storechest';
  const isA = Array.isArray, obj = x => !!x && typeof x === 'object' && !isA(x), whole = n => Math.max(0, Math.floor(+n) || 0);
  const fmt = n => Math.round(n).toLocaleString();
  const sfx = k => { try { X.AU.sfx(k); } catch (e) {} };

  /* ---------- home storage: shape ---------- */
  const packFish = it => { const a = [it.f, it.cm]; if (it.g || it.t || it.fl) a.push(it.g ? 1 : 0); if (it.t || it.fl) a.push(it.t || 0); if (it.fl) a.push(it.fl); return a; };
  const openFish = a => { const it = { f: a[0], cm: a[1] }; if (a[2]) it.g = 1; if (a[3]) it.t = a[3]; if (a[4]) it.fl = a[4]; return it; };
  const EMPTY = { f: [], p: {} };
  const st = s => { s = s || S(); return obj(s.store) ? s.store : EMPTY; };                       // to read
  const stW = s => { s = s || S(); if (!obj(s.store)) s.store = { f: [], p: {} }; if (!isA(s.store.f)) s.store.f = []; if (!obj(s.store.p)) s.store.p = {}; return s.store; };   // to change
  const tidy = s => { s = s || S(); if (obj(s.store) && !s.store.f.length && !Object.keys(s.store.p).length) delete s.store; };

  /* ---------- the one-time move, and keeping the shape right (called from normalize() in game.js; pure) ----------
     An old save had twenty fish in the bag and any number of finds in "pockets". The fish stay where they are. Pocket
     finds stay in the bag as stacks while there are free slots, the ones somebody is waiting for first (an islander's
     request, then the museum, then the rarest); every stack that does not fit goes to home storage, whole. What was in
     the cellar's larder chest goes to home storage too. Nothing is dropped, and running it twice changes nothing. */
  function migrate(s, FINDS, BYID) {
    const haveFinds = FINDS && Object.keys(FINDS).length > 0, haveFish = BYID && Object.keys(BYID).length > 0;
    if (s.store !== undefined) {
      if (!obj(s.store)) delete s.store;
      else { const q = s.store; q.f = (isA(q.f) ? q.f : []).filter(a => isA(a) && typeof a[0] === 'string' && (!haveFish || BYID[a[0]])); if (!obj(q.p)) q.p = {};
        for (const k of Object.keys(q.p)) { const n = whole(q.p[k]); if (!n || (haveFinds && !FINDS[k])) delete q.p[k]; else q.p[k] = n; }
        if (!q.f.length && !Object.keys(q.p).length) delete s.store; }
    }
    if (obj(s.bagV) && s.bagV.v >= 1) return false;
    const size = (+s.bagSize >= 40 ? 40 : +s.bagSize >= 30 ? 30 : 20) + (s.home && isA(s.home.got) && s.home.got.includes('cellar') ? 5 : 0);
    let chest = 0;
    if (s.home && isA(s.home.chest)) { for (const o of s.home.chest) { if (!obj(o)) continue; if (typeof o.f === 'string') { stW(s).f.push(packFish(o)); chest++; } else if (typeof o.k === 'string') { const p = stW(s).p; p[o.k] = (p[o.k] || 0) + 1; chest++; } } delete s.home.chest; }
    const pack = obj(s.pack) ? s.pack : (s.pack = {}), ids = Object.keys(pack), asked = new Set();
    if (obj(s.requests)) for (const k of Object.keys(s.requests)) { const r = s.requests[k]; if (r && !r.done && typeof r.f === 'string') asked.add(r.f); }
    const musF = isA(s.museumF) ? s.museumF : [], rank = id => (asked.has(id) ? 100 : 0) + (musF.includes(id) ? 0 : 10) + ((FINDS && FINDS[id] && FINDS[id].rarity) || 1);
    ids.sort((a, b) => rank(b) - rank(a) || (a < b ? -1 : 1));
    let used = (isA(s.bag) ? s.bag.length : 0) + (isA(s.packed) ? s.packed.length : 0) + (isA(s.maps) ? s.maps.length : 0), kept = 0, moved = 0, n = 0;
    for (const id of ids) { const c = whole(pack[id]); if (!c) { delete pack[id]; continue; } const need = Math.ceil(c / STACK);
      if (used + need <= size) { used += need; kept++; } else { const p = stW(s).p; p[id] = (p[id] || 0) + c; delete pack[id]; moved++; n += c; } }
    s.bagV = { v: 1, at: Date.now(), kept, moved, n, chest, told: ids.length || chest ? 0 : 1 };
    return true;
  }
  /* bagSize is the only field of mine that is joined; store and bagV came over whole with the newer copy already */
  function merge(out, a, b) { const n = Math.max(+(a && a.bagSize) || 0, +(b && b.bagSize) || 0); if (n >= 30) out.bagSize = n >= 40 ? 40 : 30; else delete out.bagSize; }

  /* ---------- what is carried, and small pictures ---------- */
  const ICON = new Map(); let fillTok = 0;
  function iconURL(key) {
    if (ICON.has(key)) return ICON.get(key); const q = key.split('|'); let u = '';
    try {
      if (q[0] === 'fish' && X.BYID[q[1]] && window.NNFishArt) u = NNFishArt.portrait(X.BYID[q[1]], 96, q[2] === 'g').toDataURL('image/png');
      else if (q[0] === 'find' && X.FINDS[q[1]] && window.NNFindArt) { const p = NNFindArt.portrait(X.FINDS[q[1]], 96), c = document.createElement('canvas'); c.width = c.height = 96; c.getContext('2d').drawImage(p, 0, 0, 96, 96); u = c.toDataURL('image/png'); c.width = c.height = 0; }
      else if (q[0] === 'wear' && window.NNShops && NNShops.picture) u = NNShops.picture('wear:' + q[1], false) || '';
    } catch (e) { u = ''; }
    if (u && u.length > 200) ICON.set(key, u); return u;
  }
  /* a picture tag: at once when the little picture is already made, otherwise filled in a few at a time */
  const pic = (key, cls) => { const u = ICON.get(key); return u ? `<img class="bg-pic${cls ? ' ' + cls : ''}" src="${u}" alt="">` : `<img class="bg-pic${cls ? ' ' + cls : ''}" data-bgi="${esc(key)}" alt="">`; };
  function fill() {
    const tok = ++fillTok, step = () => { if (tok !== fillTok) return; const list = document.querySelectorAll('img[data-bgi]'); if (!list.length) return; const t0 = performance.now(); let i = 0;
      while (i < list.length && performance.now() - t0 < 8) { const im = list[i++], u = iconURL(im.dataset.bgi); im.removeAttribute('data-bgi'); if (u) im.src = u; }
      if (i < list.length) setTimeout(step, 30); };
    setTimeout(step, 0);
  }
  const fishKey = it => 'fish|' + it.f + (it.g ? '|g' : ''), findKey = id => 'find|' + id;
  const wearRow = k => { const q = String(k).split(':'), W = X.A && X.A.WEAR; return (W && W[q[0]] ? W[q[0]].find(r => r.id === q[1]) : null) || null; };
  const kindName = f => (window.NN_FINDINFO && NN_FINDINFO.kinds && NN_FINDINFO.kinds[f.kind]) || 'Find';
  const KORD = { shell: 0, creature: 1, bug: 2, treasure: 3 };
  function carried() {
    const s = S(), out = [];
    s.bag.forEach((it, i) => { const f = X.BYID[it.f]; if (f) out.push({ k: 'fish', i, it, f, id: it.f, key: 'f' + i, val: X.price(it), t: it.t || i, name: (it.g ? 'Golden ' : '') + f.name, pk: fishKey(it) }); });
    let o = 0;
    for (const id of Object.keys(s.pack || {})) { const f = X.FINDS[id]; if (!f) continue; let n = whole(s.pack[id]); o++;
      for (let j = 0; n > 0; j++, n -= STACK) { const c = Math.min(n, STACK); out.push({ k: 'find', id, f, n: c, all: whole(s.pack[id]), key: 'p' + id + (j ? '~' + j : ''), val: X.findPrice(id) * c, t: o, name: f.name, pk: findKey(id) }); } }
    (isA(s.packed) ? s.packed : []).forEach(k => { const r = wearRow(k); out.push({ k: 'wear', id: k, key: 'w' + k, val: 0, t: 0, name: r ? r.name : 'Clothes', pk: 'wear|' + k }); });
    (isA(s.maps) ? s.maps : []).forEach((m, i) => out.push({ k: 'map', i, m, key: 'm' + i, val: 0, t: 0, name: 'Treasure map' }));
    return out;
  }
  const ORD = { fish: 0, find: 1, wear: 2, map: 3 };
  let sortBy = 'kind';
  function sorted(list) {
    const L = list.slice();
    if (sortBy === 'value') L.sort((a, b) => b.val - a.val || ORD[a.k] - ORD[b.k]);
    else if (sortBy === 'new') L.sort((a, b) => ORD[a.k] - ORD[b.k] || b.t - a.t);
    else L.sort((a, b) => ORD[a.k] - ORD[b.k] || (a.k === 'fish' ? (a.f.water < b.f.water ? -1 : a.f.water > b.f.water ? 1 : a.name < b.name ? -1 : a.name > b.name ? 1 : b.it.cm - a.it.cm) : a.k === 'find' ? (KORD[a.f.kind] - KORD[b.f.kind]) || (a.name < b.name ? -1 : a.name > b.name ? 1 : b.n - a.n) : 0));
    return L;
  }
  /* why a find is worth a second thought before the last one goes */
  function findCare(id) { const s = S(), f = X.FINDS[id], w = []; if (!f) return w; if (!s.museumF.includes(id)) w.push('new to the museum'); if (f.kind === 'creature' && X.famNeeds && X.famNeeds(id)) w.push('new to the family aquarium');
    for (const v of X.VILLAGERS || []) { const r = s.requests && s.requests[v.id]; if (r && !r.done && r.f === id) w.push('what ' + v.name + ' is hoping for'); } return w; }
  const marks = e => e.k === 'fish' ? (S().museum.includes(e.id) ? '' : '🏛️') : e.k === 'find' ? (S().museumF.includes(e.id) ? '' : '🏛️') : '';
  function slot(e, sel, attr) {
    const rar = e.f ? ' rar' + e.f.rarity : '', gold = e.k === 'fish' && e.it.g ? ' gold' : '';
    const inner = e.k === 'map' ? '<span class="bg-emo">🗺️</span>' : pic(e.pk);
    const n = e.k === 'find' && e.n > 1 ? `<i class="bg-n">×${e.n}</i>` : e.k === 'fish' ? `<i class="bg-cm">${Math.round(e.it.cm)}</i>` : '', m = marks(e);
    return `<button class="bg-slot ${e.k}${rar}${gold}${sel ? ' sel' : ''}" ${attr || 'data-bg'}="${esc(e.key)}" aria-label="${esc(e.name)}${e.k === 'find' && e.n > 1 ? ' times ' + e.n : ''}">${inner}${n}${m ? `<i class="bg-m">${m}</i>` : ''}</button>`;
  }
  const empties = n => n > 0 ? '<span class="bg-slot empty"></span>'.repeat(Math.min(n, 60)) : '';

  /* ---------- where you are standing decides what a thing can do ---------- */
  function place() {
    const a = String(G.area || ''), W = X.Wd, sp = W && W.SPOTS && W.SPOTS.shop, p = sp && (sp.door || sp);
    return { store: a === 'shop:general' || (a === 'island' && !!p && Math.hypot(G.px - p.x, G.pz - p.z) < 7), museum: a.indexOf('museum') === 0, aqua: a.indexOf('aqua') === 0, home: a.indexOf('nook') === 0 && !G.visiting && !!G.interior };
  }

  /* ---------- selling (the Bag's own Sell buttons and Barnaby's Sell screen share these) ---------- */
  function sellFish(i, btn) { const s = S(), it = s.bag[i]; if (!it) return false; const why = X.careWhy(it); if (why.length && btn && !X.sure(btn, `Sell? It\u2019s ${why.join(' and ')}`)) return false;
    s.bag.splice(i, 1); X.wallet.earn(X.price(it), 'sell'); sfx('coin'); X.writeSave(); return true; }
  function sellFind(id, all, btn) { const s = S(), n = whole(s.pack[id]); if (!n || !X.FINDS[id]) return false; const k = all ? n : 1, why = k >= n ? findCare(id) : [];
    if (why.length && btn && !X.sure(btn, `Sell ${k > 1 ? 'them all' : 'it'}? It\u2019s ${why.join(' and ')}`)) return false;
    if (!why.length && k > 1 && btn && !X.sure(btn, `Sell all ${k} for 🐚 ${fmt(X.findPrice(id) * k)}?`)) return false;
    if ((s.pack[id] -= k) <= 0) delete s.pack[id]; X.wallet.earn(X.findPrice(id) * k, 'sell'); sfx('coin'); X.writeSave(); return true; }
  /* what "Sell all" would take: every fish that is not a keeper (golden, or one of a kind the museum needs), and every find but one of each kind somebody still wants */
  function spare() { const s = S(), keep = X.keepers(), finds = {}, asked = new Set();
    for (const v of X.VILLAGERS || []) { const r = s.requests && s.requests[v.id]; if (r && !r.done && X.BYID[r.f]) asked.add(r.f); }
    { const have = new Set(); s.bag.forEach((it, i) => { if (keep.has(i)) have.add(it.f); }); s.bag.forEach((it, i) => { if (!have.has(it.f) && asked.has(it.f)) { have.add(it.f); keep.add(X.plainFirst ? X.plainFirst(it.f) : i); } }); }   // also one of each kind an islander asked for (not aquarium-wanted ones: that kept nearly the whole bag; they are flagged instead)
    let n = 0, total = 0, kept = keep.size;
    s.bag.forEach((it, i) => { if (!keep.has(i)) { n++; total += X.price(it); } });
    for (const id of Object.keys(s.pack)) { if (!X.FINDS[id]) continue; const c = whole(s.pack[id]), k = findCare(id).length ? c - 1 : c; if (k < c) kept++; if (k > 0) { finds[id] = k; n += k; total += X.findPrice(id) * k; } }
    return { keep, finds, n, total, kept }; }
  function everything() { const s = S(); let n = s.bag.length, total = s.bag.reduce((a, it) => a + X.price(it), 0); for (const id of Object.keys(s.pack)) if (X.FINDS[id]) { n += whole(s.pack[id]); total += X.findPrice(id) * whole(s.pack[id]); } return { n, total }; }
  function sellHTML() {
    const s = S(), hot = X.hotToday(), list = carried().filter(e => e.k === 'fish' || e.k === 'find'), seen = {};
    let h = `<p class="small">🔥 <b>Wanted today, double price:</b> ${hot.map(X.thingName).join(', ')}${hot.map(id => X.homeLine ? X.homeLine(id, true) : '').filter(Boolean).map(t => `<br><span class="dim">${t}</span>`).join('')}</p>`;
    if (!list.length) return h + `<p>Nothing to sell in your bag just now. Go and catch something!</p>${storeCount() ? '<p class="small dim">📦 There are things in your storage at home; fetch them if you mean to sell them.</p>' : ''}`;
    const sp = spare(), ev = everything();
    h += `<div class="btns" style="justify-content:space-between;align-items:center;margin:0 0 10px"><b>🎒 ${X.bagUsed()}/${X.bagSize()}</b><button class="btn p" data-sellall ${sp.n ? '' : 'disabled'}>${sp.n ? `Sell ${sp.kept ? 'the other ' + sp.n : 'all ' + sp.n} · 🐚 ${fmt(sp.total)}` : 'Nothing spare to sell'}</button></div>`;
    if (sp.kept) h += `<p class="small keepnote">🧺 That keeps <b>${sp.kept}</b> for you: golden fish, and one of each kind the museum, the aquarium or an islander is still waiting for.<br><button class="btn" data-sellevery style="margin-top:6px">Sell everything, those too · 🐚 ${fmt(ev.total)}</button></p>`;
    for (const e of list) {
      if (e.k === 'fish') { const it = e.it; h += `<div class="row">${pic(e.pk, 'sl')}<div class="grow"><b>${it.g ? '✨ ' : ''}${esc(e.name)}</b><small>${it.cm} cm${s.museum.includes(it.f) ? '' : ' · 🏛️ museum needs one'}${X.famNeeds(it.f) ? ' · 🐠 aquarium needs one' : ''}${hot.includes(it.f) ? ' · 🔥 wanted' : ''}${X.sizeNote ? X.sizeNote(it) : ''}</small></div><button class="btn" data-sell="${e.i}">🐚 ${fmt(e.val)}</button></div>`; continue; }
      if (seen[e.id]) continue; seen[e.id] = 1; const n = e.all, p = X.findPrice(e.id);
      h += `<div class="row">${pic(e.pk, 'sl')}<div class="grow"><b>${esc(e.name)}${n > 1 ? ' × ' + n : ''}</b><small>${esc(kindName(e.f))}${s.museumF.includes(e.id) ? '' : ' · 🏛️ museum needs one'}${hot.includes(e.id) ? ' · 🔥 wanted' : ''}</small></div><span class="sl-btns"><button class="btn" data-fsell="${esc(e.id)}">${n > 1 ? '1 · ' : ''}🐚 ${fmt(p)}</button>${n > 1 ? `<button class="btn" data-fsellall="${esc(e.id)}">All · 🐚 ${fmt(p * n)}</button>` : ''}</span></div>`;
    }
    fill(); return h;
  }
  /* true when the click was one of mine (game.js then does nothing more) */
  function sellClick(e, rerender) {
    const d = e.target.closest('button'); if (!d) return false; const ds = d.dataset, s = S();
    if (ds.sell !== undefined) { if (sellFish(+ds.sell, d)) rerender(); return true; }
    if (ds.fsell !== undefined) { if (sellFind(ds.fsell, false, d)) rerender(); return true; }
    if (ds.fsellall !== undefined && ds.fsellall) { if (sellFind(ds.fsellall, true, d)) rerender(); return true; }
    if (ds.sellall !== undefined) { const sp = spare(); if (!sp.n) return true; if (!X.sure(d, `Sell ${sp.n} for 🐚 ${fmt(sp.total)}?`)) return true;
      s.bag = s.bag.filter((it, i) => sp.keep.has(i)); for (const id of Object.keys(sp.finds)) if ((s.pack[id] -= sp.finds[id]) <= 0) delete s.pack[id];
      X.wallet.earn(sp.total, 'sell'); sfx('coin'); X.writeSave(); rerender(); X.toast(`Sold ${sp.n} for 🐚 ${fmt(sp.total)}.${sp.kept ? ` Kept ${sp.kept}: golden, or still wanted by someone.` : ''}`, 3600); return true; }
    if (ds.sellevery !== undefined) { const ev = everything(); if (!ev.n) return true; const gold = s.bag.filter(it => it.g).length; if (!X.sure(d, `Sell all ${ev.n}${gold ? ', ' + gold + ' golden included' : ''}? Tap again`)) return true;
      s.bag = []; for (const id of Object.keys(s.pack)) if (X.FINDS[id]) delete s.pack[id]; X.wallet.earn(ev.total, 'sell'); sfx('coin'); X.writeSave(); rerender(); X.toast(`Sold all ${ev.n} for 🐚 ${fmt(ev.total)}.`, 3600); return true; }
    return false;
  }

  /* ---------- a full bag at the catch card: let something go to make room (game.js calls swap) ---------- */
  function swap(host, label, onRoom) {
    const draw = () => { const s = S(), list = carried().filter(e => e.k !== 'map').sort((a, b) => a.val - b.val);
      host.innerHTML = `<p class="small" style="margin:8px 0 6px"><b>Your bag is full (${X.bagUsed()}/${X.bagSize()}).</b> Tap something to let it go and keep ${esc(label)} in its place.</p><div class="swaplist">` +
        list.map(e => e.k === 'wear' ? `<button class="btn swaprow" data-sww="${esc(e.id)}"><span>👕 ${esc(e.name)}</span><span>back to your closet</span></button>`
          : e.k === 'fish' ? `<button class="btn swaprow" data-sw="${e.i}"><span>${e.it.g ? '✨ ' : ''}${esc(e.f.name)} · ${e.it.cm} cm${s.museum.includes(e.id) ? '' : ' · 🏛️'}${X.famNeeds(e.id) ? ' · 🐠' : ''}</span><span>🐚 ${fmt(e.val)}</span></button>`
          : `<button class="btn swaprow" data-swf="${esc(e.id)}"><span>${esc(e.name)}${e.all > 1 ? ' × ' + e.all : ''}${s.museumF.includes(e.id) ? '' : ' · 🏛️'}</span><span>🐚 ${fmt(X.findPrice(e.id) * e.all)}</span></button>`).filter((x, i, a) => a.indexOf(x) === i).join('') +
        `</div><button class="btn" data-swx style="width:100%;margin-top:6px">Never mind</button>`; };
    draw();
    host.onclick = ev => { const b = ev.target.closest('button'); if (!b) return; const ds = b.dataset, s = S();
      if (ds.swx !== undefined) { host.remove(); return; }
      if (ds.sww) { if (window.NNShops && NNShops.unpack) NNShops.unpack(ds.sww); else s.packed = (s.packed || []).filter(k => k !== ds.sww); X.toast('Sent back to your closet.', 2200); }
      else if (ds.sw !== undefined) { const old = s.bag[+ds.sw]; if (!old) return; const why = X.careWhy(old, true); if (why.length && !X.sure(b, `Let it go? It\u2019s ${why.join(', ')}`)) return;
        s.bag.splice(+ds.sw, 1); sfx('splash'); X.toast(`Swapped: bye bye, ${X.BYID[old.f].name}!`); X.emit('released', X.BYID[old.f], old.cm, !!old.g); }
      else if (ds.swf) { const n = whole(s.pack[ds.swf]); if (!n) return; const why = findCare(ds.swf); if (!X.sure(b, why.length ? `Let ${n > 1 ? 'all ' + n : 'it'} go? It\u2019s ${why.join(', ')}` : n > 1 ? `Let all ${n} go?` : 'Let it go?')) return; delete s.pack[ds.swf]; sfx('pop'); X.toast(`You put the ${X.FINDS[ds.swf].name} back where ${n > 1 ? 'they' : 'it'} belong${n > 1 ? '' : 's'}.`, 2400); }
      else return;
      X.writeSave(); if (X.bagFree() > 0) onRoom(); else draw(); };
  }

  /* ---------- putting things in the bag from somewhere at home: what does not fit goes to storage, never nowhere ---------- */
  let overT = 0;
  const overSay = what => { const now = Date.now(); if (now - overT < 4000) return; overT = now; X.toast(`Your bag is full, so ${what} went into your storage at home. 📦`, 3400); };
  function putFind(id, n, quiet) { const s = S(); n = whole(n == null ? 1 : n); let home = 0; if (!s.pack) s.pack = {};
    for (let i = 0; i < n; i++) { if (X.bagRoom(id)) s.pack[id] = (s.pack[id] || 0) + 1; else { const p = stW().p; p[id] = (p[id] || 0) + 1; home++; } }
    if (home && !quiet) overSay(home > 1 ? 'some things' : 'the ' + ((X.FINDS[id] || {}).name || 'find')); return home; }
  function putFish(it, quiet) { const s = S(); if (X.bagFree() > 0) { s.bag.push(it); return 0; } stW().f.push(packFish(it)); if (!quiet) overSay('the ' + ((X.BYID[it.f] || {}).name || 'fish')); return 1; }
  const has = id => { const q = st(); return X.BYID[id] ? q.f.reduce((a, x) => a + (x[0] === id ? 1 : 0), 0) : whole(q.p[id]); };
  function storeCount() { const q = st(); let n = q.f.length; for (const k in q.p) n += q.p[k]; return n; }

  /* ================= the Bag screen (Menu > Bag) ================= */
  let sel = null, sheetMsg = '';
  const wornList = () => { const L = S().look, A = X.A, out = []; if (!L || !A || !A.accIds) return out; if (L.hatK && L.hatK !== 'none') out.push('hat:' + L.hatK); for (const id of A.accIds(L)) if (id && id !== 'none') out.push('acc:' + id); return out; };
  function sheetHTML(e) {
    const s = S(), at = place(), B = []; let small = '', wiki = '';
    if (e.k === 'fish') { const it = e.it, needM = !s.museum.includes(e.id), needA = X.famNeeds(e.id);
      small = `${it.cm} cm · ${X.RAR[e.f.rarity - 1]} · 🐚 ${fmt(e.val)}${needM ? ' · 🏛️ the museum needs one' : ''}${needA ? ' · 🐠 the aquarium needs one' : ''}`;
      if (at.store) B.push(`<button class="btn p" data-bga="sell">Sell · 🐚 ${fmt(e.val)}</button>`);
      if (at.museum && needM) B.push('<button class="btn p" data-bga="donate">Donate</button>');
      if (at.aqua && needA) B.push('<button class="btn p" data-bga="give">Give to the aquarium</button>');
      if (at.home) B.push('<button class="btn p" data-bga="store">Store</button>');
      if (X.soBag && X.soBag()) B.push('<button class="btn" data-bga="show">Show off</button>');
      B.push('<button class="btn" data-bga="go">Let go</button>'); wiki = X.wikiBtn ? X.wikiBtn('fish', e.id) : ''; }
    else if (e.k === 'find') { const n = e.all, p = X.findPrice(e.id), needM = !s.museumF.includes(e.id);
      small = `${esc(kindName(e.f))}${n > 1 ? ' · × ' + n : ''} · 🐚 ${fmt(p)}${n > 1 ? ' each' : ''}${needM ? ' · 🏛️ the museum needs one' : ''}`;
      if (at.store) { B.push(`<button class="btn p" data-bga="sell">Sell${n > 1 ? ' one' : ''} · 🐚 ${fmt(p)}</button>`); if (n > 1) B.push(`<button class="btn" data-bga="sellall">Sell all · 🐚 ${fmt(p * n)}</button>`); }
      if (at.museum && needM) B.push('<button class="btn p" data-bga="donate">Donate</button>');
      if (at.aqua && e.f.kind === 'creature' && X.famNeeds(e.id)) B.push('<button class="btn p" data-bga="give">Give to the aquarium</button>');
      if (at.home) B.push(`<button class="btn p" data-bga="store">Store${n > 1 ? ' all' : ''}</button>`);
      if (e.f.kind === 'bug' && window.NNTackle && (!X.meets || X.meets('menu:tackle'))) B.push('<button class="btn" data-bga="hook">Put on the hook</button>');
      if (X.soBag && X.soBag()) B.push('<button class="btn" data-bga="show">Show off</button>');
      B.push(`<button class="btn" data-bga="go">Let ${n > 1 ? 'one ' : ''}go</button>`); wiki = X.wikiBtn ? X.wikiBtn('find', e.id) : ''; }
    else if (e.k === 'wear') { const r = wearRow(e.id), q = e.id.split(':'); small = (q[0] === 'hat' ? 'Hat' : q[0] === 'body' ? 'Outfit' : 'Accessory') + ' · packed, so you can change anywhere';
      if (r) B.push('<button class="btn p" data-bga="wear">Put on</button>'); B.push('<button class="btn" data-bga="unpack">Send back to the closet</button>'); }
    else { small = 'An ❌ marks the spot. Walk there and dig.'; B.push('<button class="btn p" data-bga="map">Show on the map</button>'); }
    return `<div class="bg-sheet" id="bgSheet"><div class="bg-sh-top">${e.k === 'map' ? '<span class="bg-emo bgbig">🗺️</span>' : pic(e.pk, 'bgbig')}<div class="grow"><b>${e.k === 'fish' && e.it.g ? '✨ ' : ''}${esc(e.name)}</b><small>${small}</small></div><button class="bg-x" data-bgx aria-label="Close">✕</button></div>${sheetMsg ? `<p class="bg-msg">${esc(sheetMsg)}</p>` : ''}<div class="bg-acts">${B.join('')}${wiki}</div></div>`;
  }
  function bagHTML() {
    const s = S(), list = sorted(carried()), used = X.bagUsed(), size = X.bagSize(), free = size - used, cur = sel ? list.find(e => e.key === sel) : null; if (!cur) { sel = null; sheetMsg = ''; }
    const told = obj(s.bagV) ? s.bagV : {}, first = !told.seen && X.welcomed(); if (first && obj(s.bagV)) { s.bagV.seen = 1; setTimeout(() => { try { X.writeSave(); } catch (e) {} }, 0); }
    const worn = wornList(), over = free < 0;
    let h = `<div class="bgw${cur ? ' has' : ''}"><div class="bg-main"><div class="bg-head"><b class="${over ? 'over' : free === 0 ? 'full' : ''}">🎒 ${used} / ${size}</b>${list.length > 2 ? `<span class="bg-sort">${[['kind', 'Kind'], ['value', 'Value'], ['new', 'Newest']].map(m => `<button class="bg-sb${sortBy === m[0] ? ' on' : ''}" data-bgsort="${m[0]}">${m[1]}</button>`).join('')}</span>` : ''}${X.welcomed() ? '<button class="bg-gear" data-bggear aria-label="Gear">🎣<span> Gear</span></button>' : ''}</div>`;
    if (first) h += '<p class="bg-new">✨ One bag for everything you carry. Tap a thing to see what you can do with it. Spare things live in the Storage Chest at home, which never fills.</p>';
    if (over) h += `<p class="bg-msg">Your bag is holding more than it has room for, so nothing new fits. Put some things in the Storage Chest at home, or sell a few.</p>`;
    h += `<div class="bg-grid">${list.map(e => slot(e, e.key === sel)).join('')}${empties(free)}</div>`;
    if (!list.length) h += '<p class="dim bg-none">Empty. Cast a line near any water, or pick something up off the sand!</p>';
    h += `<p class="bg-rule">One slot each: a fish, a stack of one kind of find (up to ${STACK}), a packed piece of clothing, a treasure map. Bait, lures, charms and tools take no room.${free <= 3 && size < 40 && X.bagNext && X.bagNext() ? ' Barnaby sells a bigger bag.' : ''}</p>`;
    if (worn.length) h += `<div class="bg-worn"><small>Wearing (tap to take off into the bag)</small>${worn.map(k => `<button class="chip2" data-pkoff="${esc(k)}" ${free > 0 ? '' : 'disabled'}>${esc((wearRow(k) || {}).name || k)} ✕</button>`).join('')}</div>`;
    h += '</div>' + (cur ? sheetHTML(cur) : '') + '</div>';
    fill(); return h;
  }
  function closeMenu() { $('panel').classList.remove('on'); }
  function bagClick(e, rerender) {
    const t = e.target, s = S();
    if (t.closest('[data-wikigo]')) return;
    const off = t.closest('[data-pkoff]'); if (off) { if (window.NNShops && NNShops.bagClick) NNShops.bagClick(off.dataset, rerender); return; }
    const sb = t.closest('[data-bgsort]'); if (sb) { sortBy = sb.dataset.bgsort; try { localStorage.setItem('nibblenook-bagsort', sortBy); } catch (er) {} sfx('ui'); rerender(); return; }
    if (t.closest('[data-bggear]')) { sfx('ui'); X.openMenu('gear'); return; }
    if (t.closest('[data-bgx]')) { sel = null; sheetMsg = ''; rerender(); return; }
    const sl = t.closest('[data-bg]'); if (sl) { sel = sel === sl.dataset.bg ? null : sl.dataset.bg; sheetMsg = ''; sfx('ui'); const y = $('pBody').scrollTop; rerender(); $('pBody').scrollTop = y; const sh = $('bgSheet'); if (sh && sh.scrollIntoView) sh.scrollIntoView({ block: 'nearest' }); return; }
    const b = t.closest('[data-bga]'); if (!b || !sel) return; const a = b.dataset.bga, e2 = carried().find(x => x.key === sel); if (!e2) { sel = null; rerender(); return; }
    const keep = () => { const y = $('pBody').scrollTop; rerender(); $('pBody').scrollTop = y; };
    if (e2.k === 'fish') { const it = e2.it;
      if (a === 'sell') { if (sellFish(e2.i, b)) { sel = null; keep(); } }
      else if (a === 'go') { const why = X.careWhy(it, true); if (!X.sure(b, why.length ? `Sure? It\u2019s ${why.join(', ')}` : 'Sure?')) return; s.bag.splice(e2.i, 1); sfx('splash'); X.toast(`Released the ${e2.f.name}.`); X.emit('released', e2.f, it.cm, !!it.g); X.writeSave(); sel = null; keep(); }
      else if (a === 'store') { s.bag.splice(e2.i, 1); stW().f.push(packFish(it)); sfx('pop'); X.writeSave(); sel = null; keep(); }
      else if (a === 'show') { const why = X.soWhy ? X.soWhy(true) : ''; if (why) { X.toast(why, 2400); return; } closeMenu(); X.showOffThing(it); }
      else if (a === 'donate') { closeMenu(); X.ask('NNX', 'openDonate'); }
      else if (a === 'give') { closeMenu(); X.ask('NNTown', 'openTank'); } }
    else if (e2.k === 'find') { const id = e2.id, n = e2.all;
      if (a === 'sell' || a === 'sellall') { if (sellFind(id, a === 'sellall', b)) { if (!s.pack[id]) sel = null; keep(); } }
      else if (a === 'go') { const why = n <= 1 ? findCare(id) : []; if (why.length && !X.sure(b, `Sure? It\u2019s ${why.join(', ')}`)) return; if (--s.pack[id] <= 0) { delete s.pack[id]; sel = null; } sfx('pop'); X.toast(`Off you go, ${e2.name}!`, 2000); X.writeSave(); keep(); }
      else if (a === 'store') { const p = stW().p; p[id] = (p[id] || 0) + n; delete s.pack[id]; sfx('pop'); X.writeSave(); sel = null; keep(); }
      else if (a === 'hook') { const why = n <= 1 ? findCare(id) : []; if (why.length && !X.sure(b, `Use it? It\u2019s ${why.join(', ')}`)) return; if (NNTackle.useBug(id)) { if (!s.pack[id]) sel = null; keep(); } }
      else if (a === 'show') { const why = X.soWhy ? X.soWhy(true) : ''; if (why) { X.toast(why, 2400); return; } closeMenu(); X.showOffThing({ find: id }); }
      else if (a === 'donate') { closeMenu(); X.ask('NNX', 'openDonate'); }
      else if (a === 'give') { closeMenu(); X.ask('NNTown', 'openTank'); } }
    else if (e2.k === 'wear') {
      if (a === 'wear') { sel = null; if (window.NNShops && NNShops.bagClick) NNShops.bagClick({ pkon: e2.id }, rerender); }
      else if (a === 'unpack') { if (window.NNShops && NNShops.unpack) NNShops.unpack(e2.id); else s.packed = (s.packed || []).filter(k => k !== e2.id); X.writeSave(); X.toast('Back in your closet at home.', 2200); sel = null; keep(); } }
    else if (a === 'map') { closeMenu(); try { NNMap.show(e2.m.x, e2.m.z, 'Treasure: dig here'); } catch (er) {} }
  }

  /* ================= the Gear screen (Menu > Bag > Gear): tools, which take no room ================= */
  const WAYS = [['fly', '🪶', 'Fly rod', 'For the river and the clifftop river: tap the 🪶 pill by the water, then three flicks in time.'], ['lantern', '🏮', 'Fishing lantern', 'At night by still or salt water: tap the 🏮 pill and fish gather in its light.'], ['ice', '🧊', 'Ice auger', 'In winter the pond and the Mountain Lake freeze: walk out, hold to cut a hole, and drop a line.']];
  const ownsWay = id => id === 'ice' ? (!X.meets || X.meets('way:ice') || (S().stats.caught || 0) >= 3) : !!(S().kit && S().kit[id]);
  function gearHTML() {
    const s = S(), R = X.RODS, Tk = window.NNTackle, lure = Tk && s.lure ? (Tk.LURES || []).find(l => l.id === s.lure) : null, charm = Tk && s.charm ? (Tk.CHARMS || []).find(c => c.id === s.charm) : null;
    const bug = s.tbait && X.FINDS[s.tbait.id] && s.tbait.t > Date.now() ? X.FINDS[s.tbait.id] : null, tkOn = !X.meets || X.meets('menu:tackle');
    const potsOwn = window.NNFinds && NNFinds.potsMine ? NNFinds.potsMine() : whole(s.potN), out = (s.pots || []).length, ready = (s.pots || []).filter(p => Date.now() - p.t >= 12 * 60000).length;
    X.cur.look = 'gear';
    const row = (ico, title, name, say, extra, cls) => `<div class="gr-slot${cls ? ' ' + cls : ''}"><span class="gr-ico">${ico}</span><div class="grow"><small>${title}</small><b>${name}</b><span class="gr-say">${say}</span>${extra || ''}</div></div>`;
    let h = '<div class="gr"><p class="gr-note">Your tools. They are always with you and take no room in the bag.</p>';
    h += row('🎣', 'Rod', esc(R[s.rod].name), esc(R[s.rod].blurb || ''), s.rods.length > 1 ? `<span class="gr-pick">${s.rods.map(i => `<button class="btn${i === s.rod ? ' p' : ''}" data-equip="${i}">${esc(R[i].name)}</button>`).join('')}</span>` : '<span class="gr-hint">Bramble sells better rods at the Tackle Shop.</span>');
    if (tkOn) {
      h += row('🪝', 'Line end', `${lure ? esc(lure.name) : 'No lure'} · ${charm ? esc(charm.name) : 'no charm'}`, esc([lure && lure.say, charm && charm.say].filter(Boolean).join(' ') || 'A lure leans the odds toward some fish; a charm changes one small thing.'), '<button class="btn" data-grtk>Open the Tackle box</button>');
      h += row('🪱', 'Bait on the hook', bug ? esc(bug.name) : s.bait ? `Wriggly bait × ${s.bait}` : 'None', bug ? 'A netted bug: fish come to you without walking, for about two minutes.' : s.bait ? 'Scatter it with the 🪱 button when you face the water.' : 'Barnaby sells wriggly bait; a netted bug works too.', '<button class="btn" data-grtk>Open the Tackle box</button>');
    }
    h += row('🦋', 'Net', 'Bug net', 'Walk up to a bug (tiptoe for the jumpy ones) and tap Net.');
    h += row('🧭', 'Ways of fishing', WAYS.filter(w => ownsWay(w[0])).map(w => w[2]).join(' · ') || 'None yet', '', `<span class="gr-ways">${WAYS.map(w => `<span class="gr-way${ownsWay(w[0]) ? '' : ' no'}">${w[1]} <b>${w[2]}</b> ${ownsWay(w[0]) ? esc(w[3]) : w[0] === 'ice' ? 'Yours after three fish; it works in winter.' : 'Bramble sells it at the Tackle Shop.'}</span>`).join('')}</span>`);
    h += row('🧺', 'Crab pots', potsOwn ? `${potsOwn} owned · ${out} in the water${ready ? ` · ${ready} ready` : ''}` : 'None yet', potsOwn ? 'Face any water and tap the 🧺 button to drop one; come back in about 12 minutes.' : 'Barnaby sells crab pots at the General Store.', out ? '<button class="btn" data-grpot>Show a pot on the map</button>' : '');
    const rack = s.rods.filter(i => i !== s.rod).map(i => `<span class="tag2">🎣 ${esc(R[i].name)}</span>`).concat(WAYS.filter(w => ownsWay(w[0])).map(w => `<span class="tag2">${w[1]} ${w[2]}</span>`), potsOwn - out > 0 ? [`<span class="tag2">🧺 ${potsOwn - out} crab pot${potsOwn - out > 1 ? 's' : ''}</span>`] : []);
    h += `<div class="sec">Tool rack</div><div class="gr-rack">${rack.join('') || '<span class="dim small">Nothing spare yet. Tools you buy wait here.</span>'}</div><button class="btn gr-back" data-grbag>🎒 Back to the bag</button></div>`;
    return h;
  }
  function gearClick(e, rerender) {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.equip !== undefined) { if (+d.equip !== S().rod && X.useRod(d.equip)) { sfx('pop'); rerender(); } return; }
    if (d.grtk !== undefined) { sfx('ui'); X.openMenu('tackle'); return; }
    if (d.grbag !== undefined) { sfx('ui'); X.openMenu('bag'); return; }
    if (d.grpot !== undefined) { const p = (S().pots || []).find(q => Date.now() - q.t >= 12 * 60000) || (S().pots || [])[0]; if (p) { closeMenu(); try { NNMap.show(p.x, p.z, 'Your crab pot'); } catch (er) {} } }
  }

  /* ================= home storage ================= */
  const SV = { filter: 'all', q: '', page: 0, pick: null };
  const FILTERS = [['all', 'All'], ['fish', 'Fish'], ['shell', 'Beach finds'], ['creature', 'Creatures'], ['bug', 'Bugs'], ['treasure', 'Treasures']];
  const passes = e => (SV.filter === 'all' || (SV.filter === 'fish' ? e.k === 'fish' : e.k === 'find' && e.f.kind === SV.filter)) && (!SV.q || e.name.toLowerCase().indexOf(SV.q) >= 0);
  function stored() {
    const q = st(), out = [];
    q.f.forEach((a, i) => { const f = X.BYID[a[0]]; if (f) out.push({ k: 'fish', i, it: openFish(a), f, id: a[0], key: 'F' + i, name: (a[2] ? 'Golden ' : '') + f.name, pk: 'fish|' + a[0] + (a[2] ? '|g' : ''), val: 0, t: i }); });
    for (const id of Object.keys(q.p)) { const f = X.FINDS[id]; if (f) out.push({ k: 'find', id, f, n: q.p[id], all: q.p[id], key: 'P' + id, name: f.name, pk: findKey(id), val: 0, t: 0 }); }
    return out;
  }
  /* how many more of a find the bag can take right now */
  const roomFor = id => { const n = whole(S().pack[id]); return (n % STACK ? STACK - n % STACK : 0) + Math.max(0, X.bagFree()) * STACK; };
  function pickBar() {
    const p = SV.pick; if (!p) return ''; const inBag = p.side === 'bag', e = (inBag ? carried() : stored()).find(x => x.key === p.key); if (!e) { SV.pick = null; return ''; }
    const verb = inBag ? 'Store' : 'Take', n = e.k === 'find' ? e.all : 1;
    return `<div class="bg-sheet st-bar" id="bgSheet"><div class="bg-sh-top">${pic(e.pk, 'bgbig')}<div class="grow"><b>${e.k === 'fish' && e.it.g ? '✨ ' : ''}${esc(e.name)}</b><small>${e.k === 'fish' ? e.it.cm + ' cm · ' + X.RAR[e.f.rarity - 1] : esc(kindName(e.f)) + ' · × ' + n} · ${inBag ? 'in your bag' : 'in storage'}</small></div><button class="bg-x" data-bgx aria-label="Close">✕</button></div><div class="bg-acts"><button class="btn p" data-stmv="1">${verb}${n > 1 ? ' one' : ''}</button>${n > 1 ? `<button class="btn" data-stmv="all">${verb} all ${n}</button>` : ''}${X.wikiBtn ? X.wikiBtn(e.k === 'fish' ? 'fish' : 'find', e.id) : ''}</div></div>`;
  }
  function storeHTML() {
    const s = S(), q = st(), mine = sorted(carried().filter(e => e.k === 'fish' || e.k === 'find')).filter(passes), all = sorted(stored()), list = all.filter(passes);
    const pages = Math.max(1, Math.ceil(list.length / PAGE)); SV.page = Math.min(SV.page, pages - 1); const shown = list.slice(SV.page * PAGE, SV.page * PAGE + PAGE);
    let nf = 0; for (const k in q.p) nf += q.p[k];
    const nFish = s.bag.length, nFinds = Object.keys(s.pack).filter(id => X.FINDS[id]).length;
    if (s.nook && s.nook.chestS === 1) { s.nook.chestS = 2; setTimeout(() => { try { X.writeSave(); } catch (e) {} }, 0); }
    let h = `<div class="st"><div class="st-head"><span><b>🎒 ${X.bagUsed()} / ${X.bagSize()}</b> in your bag</span><span><b>📦 ${fmt(q.f.length)}</b> fish · <b>${fmt(nf)}</b> finds stored</span></div>`;
    h += `<div class="st-chips">${FILTERS.map(f => `<button class="bg-sb${SV.filter === f[0] ? ' on' : ''}" data-stf="${f[0]}">${f[1]}</button>`).join('')}<input class="st-q" id="stQ" type="search" placeholder="Search" value="${esc(SV.q)}" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Search your bag and storage"></div>`;
    h += `<div class="st-two"><div class="st-pane"><div class="st-cap"><b>In your bag</b><span><button class="btn" data-stall="fish" ${nFish ? '' : 'disabled'}>Store all fish</button><button class="btn" data-stall="finds" ${nFinds ? '' : 'disabled'}>Store all finds</button></span></div>`;
    h += mine.length ? `<div class="bg-grid">${mine.map(e => slot(e, SV.pick && SV.pick.side === 'bag' && SV.pick.key === e.key, 'data-stb')).join('')}</div>` : `<p class="dim small st-none">${SV.q || SV.filter !== 'all' ? 'Nothing like that in your bag.' : 'No fish or finds in your bag just now.'}</p>`;
    h += `</div><div class="st-pane"><div class="st-cap"><b>In storage</b><span class="st-pg">${pages > 1 ? `<button class="btn" data-stpg="-1" ${SV.page ? '' : 'disabled'} aria-label="Earlier">‹</button><i>${SV.page + 1} / ${pages}</i><button class="btn" data-stpg="1" ${SV.page < pages - 1 ? '' : 'disabled'} aria-label="Later">›</button>` : ''}</span></div>`;
    h += shown.length ? `<div class="bg-grid">${shown.map(e => slot(e, SV.pick && SV.pick.side === 'store' && SV.pick.key === e.key, 'data-sts')).join('')}</div>` : `<p class="dim small st-none">${all.length ? 'Nothing like that in storage.' : 'Empty. Anything you store here is safe: it is never sold, given or counted against your bag. There is no limit.'}</p>`;
    h += `</div></div><p class="bg-rule">Tap a thing to move it. Storage never fills. The museum, the aquarium, islanders and projects only look in your bag, so fetch what they ask for.</p>${pickBar()}</div>`;
    fill(); return h;
  }
  function moveToStore(e, all) { const s = S(); if (e.k === 'fish') { const i = s.bag.indexOf(e.it); if (i < 0) return 0; s.bag.splice(i, 1); stW().f.push(packFish(e.it)); return 1; }
    const n = whole(s.pack[e.id]), k = all ? n : Math.min(1, n); if (!k) return 0; const p = stW().p; p[e.id] = (p[e.id] || 0) + k; if ((s.pack[e.id] -= k) <= 0) delete s.pack[e.id]; return k; }
  function moveToBag(e, all) { const s = S(), q = stW();
    if (e.k === 'fish') { if (X.bagFree() <= 0) return -1; const a = q.f[e.i]; if (!a || a[0] !== e.id) return 0; q.f.splice(e.i, 1); s.bag.push(openFish(a)); tidy(); return 1; }
    const n = whole(q.p[e.id]), k = Math.min(all ? n : 1, roomFor(e.id)); if (!n) return 0; if (k <= 0) return -1; s.pack[e.id] = (s.pack[e.id] || 0) + k; if ((q.p[e.id] -= k) <= 0) delete q.p[e.id]; tidy(); return k < (all ? n : 1) ? -2 - k : k; }
  function storeClick(e, rerender) {
    const t = e.target, s = S(), keep = () => { const y = $('pBody').scrollTop; rerender(); $('pBody').scrollTop = y; };
    if (t.closest('[data-wikigo]') || t.id === 'stQ') return;
    const f = t.closest('[data-stf]'); if (f) { SV.filter = f.dataset.stf; SV.page = 0; SV.pick = null; sfx('ui'); rerender(); return; }
    const pg = t.closest('[data-stpg]'); if (pg) { SV.page = Math.max(0, SV.page + (+pg.dataset.stpg)); SV.pick = null; sfx('ui'); keep(); return; }
    if (t.closest('[data-bgx]')) { SV.pick = null; keep(); return; }
    const sa = t.closest('[data-stall]'); if (sa) { const fish = sa.dataset.stall === 'fish', n = fish ? s.bag.length : Object.keys(s.pack).filter(id => X.FINDS[id]).length; if (!n) return;
      if (!X.sure(sa, fish ? `Store all ${n} fish?` : `Store all ${n} kinds of finds?`)) return; const q = stW();
      if (fish) { for (const it of s.bag) q.f.push(packFish(it)); s.bag = []; } else for (const id of Object.keys(s.pack)) if (X.FINDS[id]) { q.p[id] = (q.p[id] || 0) + whole(s.pack[id]); delete s.pack[id]; }
      SV.pick = null; sfx('pop'); X.writeSave(); keep(); return; }
    const one = (side, key) => { const e2 = (side === 'bag' ? carried() : stored()).find(x => x.key === key); if (!e2) return;
      if (e2.k === 'find' && e2.all > 1) { SV.pick = SV.pick && SV.pick.key === key && SV.pick.side === side ? null : { side, key }; sfx('ui'); keep(); const sh = $('bgSheet'); if (sh && sh.scrollIntoView) sh.scrollIntoView({ block: 'nearest' }); return; }
      go(side, e2, false); };
    const go = (side, e2, all) => { const r = side === 'bag' ? moveToStore(e2, all) : moveToBag(e2, all);
      if (r === -1) { X.toast('Your bag is full. Store or sell something first.', 2600); return; } if (r < -1) X.toast(`Your bag had room for ${-2 - r}. The rest stayed in storage.`, 3000);
      if (!r) return; sfx(side === 'bag' ? 'pop' : 'plop'); X.writeSave(); const left = (side === 'bag' ? carried() : stored()).find(x => x.key === e2.key && x.id === e2.id); if (!left || e2.k === 'fish') SV.pick = null; keep(); };
    const b = t.closest('[data-stb]'); if (b) { one('bag', b.dataset.stb); return; }
    const c = t.closest('[data-sts]'); if (c) { one('store', c.dataset.sts); return; }
    const mv = t.closest('[data-stmv]'); if (mv && SV.pick) { const e2 = (SV.pick.side === 'bag' ? carried() : stored()).find(x => x.key === SV.pick.key); if (e2) go(SV.pick.side, e2, mv.dataset.stmv === 'all'); }
  }
  function openStore() {
    SV.page = 0; SV.pick = null; SV.q = ''; SV.filter = 'all'; sfx('door');
    X.openPanel('Home storage', null, null, storeHTML, storeClick);
    const body = $('pBody'); if (!body.dataset.stq) { body.dataset.stq = 1; body.addEventListener('input', e => { if (e.target.id !== 'stQ' || X.cur.title !== 'Home storage') return; SV.q = e.target.value.trim().toLowerCase(); SV.page = 0; SV.pick = null; const at = e.target.selectionStart; X.rerender(); const n = $('stQ'); if (n) { n.focus(); try { n.setSelectionRange(at, at); } catch (er) {} } }); }
  }

  /* ---------- the Storage Chest at home: given once, like the closet (shops.js) ---------- */
  const D = () => (window.NN_DECORINFO && NN_DECORINFO.byId) || {};
  const inNook = () => !!G.interior && G.interior.kind === 'nook' && String(G.area).indexOf('nook') === 0;
  const hasChest = nook => [nook, nook && nook.loft].some(rm => rm && isA(rm.items) && rm.items.some(it => it && it.id === CHEST));
  function giveChest() {
    const s = S(), nook = s && s.nook, N = window.NNNook; if (!nook || nook.v !== 2 || nook.chestS || !D()[CHEST] || !N) return; nook.chestS = 1; s.decor = s.decor || {}; s.decor[CHEST] = Math.max(s.decor[CHEST] || 0, 1);
    if (!hasChest(nook) && N.freeSpot) { const [w, dp] = (N.SIZES && N.SIZES[nook.size]) || [12, 9]; let it = null; try { it = N.freeSpot(nook, CHEST, [[-(w / 2 - 1.25), dp / 2 - 1.5], [-(w / 2 - 1.25), 0], [w / 2 - 1.25, dp / 2 - 1.5], [0, -dp / 2 + .75]]); } catch (e) {} if (it) { nook.items.push(it); if (inNook() && !G.visiting && N.stepsChanged) try { N.stepsChanged(); } catch (e) {} } }
    try { X.writeSave(); } catch (e) {}
  }
  const hatchAt = R => ({ x: -(R.W / 2 - .75), z: R.Dp / 2 - .8 });   // the fixed spot by the door, used only while no chest stands in the house
  function chestNear(R) { let best = null, bd = 1.25; for (const o of R.objs || []) { if (!o.it || o.it.id !== CHEST) continue; const w = (o.it.r & 1) ? o.d.d : o.d.w, dd = (o.it.r & 1) ? o.d.w : o.d.d, d = Math.hypot(Math.max(o.it.x - w / 2 - G.px, 0, G.px - o.it.x - w / 2), Math.max(o.it.z - dd / 2 - G.pz, 0, G.pz - o.it.z - dd / 2)); if (d < bd) { bd = d; best = o; } } return best; }
  function homeInteract() {
    if (!inNook() || G.deco || G.view) return null; const R = G.interior, o = chestNear(R);
    if (o) return G.visiting ? { label: 'Their storage', go: () => X.toast('That chest is theirs. Yours is waiting at home.', 2600) } : { label: 'Open storage', go: openStore };
    if (!G.visiting && R.nnHatch && R.nnHatch.visible) { const h = hatchAt(R); if (Math.hypot(G.px - h.x, G.pz - h.z) < 1.2) return { label: 'Open storage', go: openStore }; }
    return null;
  }
  let homeT = 0, twk = null;
  function hatchModel() { const g = new T.Group(), m = (w, h, d, c, x, y, z) => { const o = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshLambertMaterial({ color: c })); o.position.set(x, y, z); g.add(o); return o; };
    m(1.1, .05, .9, '#b88858', 0, .03, 0); m(1.0, .03, .8, '#d8b584', 0, .06, 0); m(.06, .04, .8, '#8a6240', -.25, .08, 0); m(.06, .04, .8, '#8a6240', .25, .08, 0); m(.2, .05, .08, '#d8a040', 0, .09, .3);
    try { const l = X.A.label('Storage', { h: .36, bg: '#f6e6b4', fg: '#4a3526', border: '#4a3526' }); l.position.set(0, 1.1, 0); g.add(l); } catch (e) {} return g; }
  function homeStep(dt) {
    homeT -= dt; if (homeT > 0) { if (twk && twk.g.visible) { const tt = performance.now() / 1000; twk.g.children.forEach((sp, i) => { sp.position.set(Math.cos(tt * 1.3 + i * 2.1) * .6, 1.2 + Math.sin(tt * 2 + i * 1.7) * .4, Math.sin(tt * 1.1 + i * 2.1) * .5); sp.material.opacity = .55 + .45 * Math.sin(tt * 3 + i * 2); }); } return; } homeT = .3;
    const s = S(); if (s && s.nook && !s.nook.chestS) giveChest();
    const R = inNook() && !G.visiting ? G.interior : null;
    if (!R || !R.scene || !R.layout || !T) { if (twk) twk.g.visible = false; return; }
    const want = !R.up && !hasChest(s.nook);
    if (want && (!R.nnHatch || R.nnHatch.parent !== R.scene)) { try { R.nnHatch = hatchModel(); R.scene.add(R.nnHatch); } catch (e) { R.nnHatch = null; } }
    if (R.nnHatch) { R.nnHatch.visible = want; const h = hatchAt(R); R.nnHatch.position.set(h.x, 0, h.z); }
    const fresh = s.nook.chestS === 1, o = fresh ? (R.objs || []).find(q => q.it && q.it.id === CHEST) : null, at = o ? o.g.position : fresh && want && R.nnHatch ? R.nnHatch.position : null;
    if (at && !twk) { const tx = X.Wd.TX && (X.Wd.TX.glow || X.Wd.TX.dot); if (tx) { const g = new T.Group(); for (let i = 0; i < 4; i++) { const sp = new T.Sprite(new T.SpriteMaterial({ map: tx, color: '#ffe890', transparent: true, depthWrite: false })); sp.scale.setScalar(.3); g.add(sp); } twk = { g }; } }
    if (twk) { twk.g.visible = !!at && !G.deco; if (at) { if (twk.g.parent !== R.scene) R.scene.add(twk.g); twk.g.position.set(at.x, 0, at.z); } }
  }

  /* ---------- told once, kindly: where the old pockets went ---------- */
  let tellT = 6;
  function tell(dt) {
    const s = S(), v = s && s.bagV; if (!obj(v) || v.told) return; if (!G.started || !X.welcomed() || X.uiOpen() || G.fish || G.area !== 'island') { tellT = Math.max(tellT, 2); return; }
    if ((tellT -= dt) > 0) return; v.told = 1; X.writeSave();
    const parts = []; if (v.kept) parts.push(`${v.kept} kind${v.kept > 1 ? 's' : ''} of finds from your pockets ${v.kept > 1 ? 'are' : 'is'} in the bag, one slot each.`);
    if (v.moved) parts.push(`${v.moved} more kind${v.moved > 1 ? 's' : ''} (${fmt(v.n)} thing${v.n > 1 ? 's' : ''}) did not fit, so ${v.n > 1 ? 'they are' : 'it is'} safe in your Storage Chest at home.`);
    if (v.chest) parts.push(`The ${v.chest} thing${v.chest > 1 ? 's' : ''} from your larder ${v.chest > 1 ? 'are' : 'is'} in the chest too.`);
    X.say('Your new bag', `Everything you carry now lives in one bag: fish, finds, packed clothes and maps. Your fish are just where they were. ${parts.join(' ')}${parts.length ? ' ' : ''}Nothing was lost.\n\nThe Storage Chest is in your home. It never fills, so it is the place for anything you want to keep.`, [{ t: 'Open my bag', p: true, go: () => X.openMenu('bag') }, { t: 'Lovely' }]);
  }

  window.NNBag = {
    migrate, merge, sellHTML, sellClick, swap, has, putFind, putFish, storeCount, openStore, STACK,
    open() { X.openMenu('bag'); }, openGear() { X.openMenu('gear'); },
    init(x) {
      X = x; G = X.G; T = window.THREE;
      try { const k = localStorage.getItem('nibblenook-bagsort'); if (k === 'value' || k === 'new') sortBy = k; } catch (e) {}
      X.bagPutFind = putFind; X.bagPutFish = putFish; X.inStore = has;
      X.menuTabs.push({ k: 'bag', n: 'Bag', tab: 'bag', chip: 'Bag', order: 10, render: bagHTML, click: bagClick });
      X.menuTabs.push({ k: 'gear', n: 'Gear', tab: 'bag', chip: 'Gear', order: 30, when: () => X.welcomed(), render: gearHTML, click: gearClick });
      X.hooks.interact.push(() => { try { return homeInteract(); } catch (e) { return null; } });
      X.hooks.update.push(dt => { if (X.cur && X.cur.look === 'gear' && (X.cur.tab !== 'gear' || !$('panel').classList.contains('on'))) delete X.cur.look; try { homeStep(dt); tell(dt); } catch (e) { if (window.NNSafe) NNSafe.oops(e, 'bag'); homeT = 5; } });
      try { giveChest(); } catch (e) { console.error(e); }
    },
    dbg: () => ({ carried: carried(), stored: stored(), icons: ICON.size, store: st(), sv: SV, place: place() })
  };
})();
