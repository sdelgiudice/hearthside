'use strict';
/* ============ Nibble Nook · make it yours, and the island we share ============
   NNStyle: your look (skin, hair, hats, outfits) and how your cabin is painted.
   NNTown:  the family aquarium everyone fills together and the plaza upgrades it earns, family cabins along
            the lanes, island events on the shared clock (meteor nights, festival days, the fishing derby, the
            legend of the week, golden hour) and the notice board that explains them. */
(function(){
  const $ = id => document.getElementById(id);
  let X, G, save, postT = null;
  const later = () => { clearTimeout(postT); postT = setTimeout(() => X.postNook(), 4000); };

  /* ================= NNStyle ================= */
  const owns = (slot, it) => (!it.price && !it.src) || save.wear.includes(slot + ':' + it.id);
  /* the front porch (home ladder) brings two more door looks. The world paints a door from its CABIN lists, so the two are
     added to those lists here, once, for everybody (a family cabin with one of them is painted right on every device);
     only somebody with a porch is offered them. */
  const DOOR_BASE = 7, PORCH_DOORS = [['Sea Glass', '#6fc2b0'], ['Midnight', '#26365c']];
  const porchOn = () => { try { return !!(window.NNHome && NNHome.has && NNHome.has('porch')); } catch (e) { return false; } };
  function porchDoors() { const C = X.Wd && X.Wd.CABIN; if (!C || !Array.isArray(C.door) || !Array.isArray(C.doorN) || C.door.length !== DOOR_BASE) return; for (const [n, c] of PORCH_DOORS) { C.door.push(c); C.doorN.push(n); } }
  function meHTML() {
    /* twenty-first pass: clothes are changed at a closet or in the Tailor's dressing room, paint at home or at the Workshop; this tab only shows what you are wearing (shops.js). What follows is the old screen, kept as a fallback. */
    if (window.NNShops && NNShops.meCard) return NNShops.meCard();
    const W = X.A.WEAR, L = save.look, C = X.Wd.CABIN, cb = save.cabin;
    const sw = (key, cols) => `<div class="sws">${cols.map(c => `<button class="sw ${L[key] === c ? 'on' : ''}" style="background:${c}" data-look="${key}:${c}" aria-label="${c}"></button>`).join('')}</div>`;
    const chips = (key, list, cur) => `<div class="chips">${list.map((n, i) => `<button class="chip2 ${cur === i ? 'on' : ''}" data-look="${key}:${i}">${n}</button>`).join('')}</div>`;
    /* yours to wear, then the prizes still to earn; what the Tailor sells and you do not own is left to the Tailor (dozens of locked chips would bury your own things) */
    const wear = (slot, key) => `<div class="chips">${W[slot].map(it => owns(slot, it) ? `<button class="chip2 ${L[key] === it.id ? 'on' : ''}" data-look="${key}:${it.id}">${it.name}</button>` : it.src && !it.visitor ? `<button class="chip2 lock" disabled>🔒 ${it.name}</button>` : '').join('')}</div>`;
    const porch = porchOn(), doors = C.door.length > DOOR_BASE && !porch ? DOOR_BASE : C.door.length;
    const cab = (key, names, cols) => `<div class="sws">${names.map((n, i) => cols ? `<button class="sw ${cb[key] === i ? 'on' : ''}" style="background:${cols[i]}" data-cab="${key}:${i}" aria-label="${n}"></button>` : `<button class="chip2 ${cb[key] === i ? 'on' : ''}" data-cab="${key}:${i}">${n}</button>`).join('')}</div>`;
    return `<div class="sec">Skin</div>${sw('skin', W.skin)}<div class="sec">Hair</div>${chips('hs', W.hs, L.hs | 0)}${sw('hair', W.hair)}
      <div class="sec">Hat</div>${wear('hat', 'hatK')}${sw('hat', W.colors)}<div class="sec">Outfit</div>${wear('body', 'body')}<small class="dim">Top</small>${sw('shirt', W.colors)}<small class="dim">Bottom</small>${sw('overalls', W.colors)}
      <div class="sec">Extra</div>${wear('acc', 'acc')}<p class="small dim">🔒 Fennel has more at the Tailor; a few are prizes.</p>
      <div class="sec">Your cabin (outside)</div><small class="dim">Walls</small>${cab('wall', C.wallN, C.wall)}<small class="dim">Roof</small>${cab('roof', C.roofN, C.roof)}<small class="dim">Door</small>${cab('door', C.doorN.slice(0, doors), C.door.slice(0, doors))}${C.door.length > DOOR_BASE && !porch ? '<p class="small dim">🔒 A front porch brings two more door looks.</p>' : ''}<small class="dim">Garden</small>${cab('garden', C.gardenN)}`;
  }
  function meClick(e, rerender) {
    if (window.NNShops && NNShops.meCard) return NNShops.meClick(e, rerender);
    const b = e.target.closest('[data-look],[data-cab]'); if (!b) return; const top = $('pBody').scrollTop;
    if (b.dataset.look) { const [k, v] = b.dataset.look.split(/:(.*)/); save.look[k] = k === 'hs' ? +v : v; X.rebuildMe(); }
    else { const [k, v] = b.dataset.cab.split(':'); if (k === 'door' && +v >= DOOR_BASE && !porchOn()) return; save.cabin[k] = +v; X.Wd.myCabin.setStyle(save.cabin); }
    X.AU.sfx('pop'); X.writeSave(); later(); rerender(); $('pBody').scrollTop = top;
  }
  /* Barnaby's wardrobe: try anything on first (it shows on you, nothing is bought until you say so) */
  let trying = null;   // { slot, key, it }
  const tryLook = () => trying ? Object.assign({}, save.look, { [trying.key]: trying.it.id }) : null;
  const wprice = (slot, it) => { const n = X.cost('wear:' + slot + ':' + it.id, it.price); return n == null ? it.price : n; };   // the row's own price through the one door for prices
  function wearHTML() {
    const W = X.A.WEAR, row = (slot, key, it) => { const on = trying && trying.slot === slot && trying.it.id === it.id;
      return `<div class="row${on ? ' trying' : ''}"><div class="grow"><b>${it.name}${on ? ' <span class="tag2">trying on</span>' : ''}</b><small>${it.src ? it.src : slot === 'hat' ? 'Hat' : slot === 'body' ? 'Outfit' : 'Extra'}</small></div>${owns(slot, it) ? `<button class="btn" data-try="${key}:${it.id}">${save.look[key] === it.id && !trying ? 'Wearing' : 'Wear'}</button>` : `<button class="btn" data-peek="${slot}:${key}:${it.id}">${on ? 'Take off' : 'Try on'}</button>${it.src ? '<span class="tag2">Prize</span>' : `<button class="btn p" data-wbuy="${slot}:${it.id}" ${X.wallet.canPay(wprice(slot, it)) ? '' : 'disabled'}>${X.wallet.label(wprice(slot, it))}</button>`}`}</div>`; };
    return `<p>${trying ? `You're trying on the <b>${trying.it.name}</b>. ${trying.it.src ? 'It\u2019s a prize: ' + trying.it.src.toLowerCase() + '.' : 'Like it? Buy it, or take it off.'}` : 'Tap <b>Try on</b> to see anything on you before you buy. Colours are always free under Menu → Me.'}</p>` + [['hat', 'hatK', 'Hats'], ['body', 'body', 'Outfits'], ['acc', 'acc', 'Extras']].map(([s, k, n]) => `<div class="sec">${n}</div>` + W[s].filter(it => (it.price || it.src) && (!it.visitor || owns(s, it))).map(it => row(s, k, it)).join('')).join('');
  }
  function wearClick(e, rerender) {
    const b = e.target.closest('[data-wbuy],[data-try],[data-peek]'); if (!b || b.disabled) return; const top = $('pBody').scrollTop;
    if (b.dataset.peek) { const [slot, key, id] = b.dataset.peek.split(':'), it = X.A.WEAR[slot].find(x => x.id === id); trying = trying && trying.slot === slot && trying.it.id === id ? null : { slot, key, it }; X.AU.sfx('pop'); X.rebuildMe(tryLook()); rerender(); $('pBody').scrollTop = top; return; }
    if (b.dataset.wbuy) { const [slot, id] = b.dataset.wbuy.split(':'), it = X.A.WEAR[slot].find(x => x.id === id); if (!it || owns(slot, it) || !X.wallet.pay(wprice(slot, it), 'wear', b)) return; save.wear.push(slot + ':' + id); save.look[slot === 'hat' ? 'hatK' : slot] = id; X.AU.sfx('coin'); X.toast(`${it.name}: looking good!`); }
    else { const [k, id] = b.dataset.try.split(':'); save.look[k] = id; X.AU.sfx('pop'); }
    trying = null; X.rebuildMe(); X.writeSave(); later(); rerender(); $('pBody').scrollTop = top;
  }
  window.NNStyle = { init(x) { X = x; G = X.G; save = X.save; try { porchDoors(); if (save.cabin && (save.cabin.door | 0) >= DOOR_BASE && X.Wd.myCabin) X.Wd.myCabin.setStyle(save.cabin); } catch (e) {} X.menuTabs.push({ k: 'me', n: 'Me', tab: 'me', chip: 'My look', order: 10, render: meHTML, click: meClick }); X.shopTabs.push({ k: 'wear', n: 'Wardrobe', render: wearHTML, click: wearClick }); X.hooks.update.push(() => { save = X.save; if (trying && !($('panel').classList.contains('on') && X.cur.tab === 'wear')) { trying = null; X.rebuildMe(); } }); } };

  /* ================= NNTown ================= */
  /* Twelve steps. The last is "every fish and sea creature there is": its number is worked out in init (setAll), never written down.
     Steps 7 to 12 change the inside of the aquarium (aquarium.js) and, for some, the outside of the building (world.js setTown). */
  const MILE = [5, 12, 25, 40, 60, 80, 100, 130, 170, 210, 250, 1e9],
    MNAME = ['Flower rings in the Old Plaza', 'Lantern strings', 'An Old Plaza fountain', 'The Great Catch statue', 'Festival bunting everywhere', 'Fireworks on clear nights', 'Jelly column lit', 'Coral garden', 'Surface lanterns', 'Dome aglow', 'Gold weathervane', 'Grand parade'],
    MSAY = [0, 0, 0, 0, 0, 0, 'New in the aquarium: the jelly column lights up and slowly changes colour', 'New in the aquarium: a coral garden grows in the Great Tank', 'New in the aquarium: the lanterns over the Surface Walk are lit', 'New in the aquarium: the glass dome glows with a thousand little lights', 'New on the aquarium roof: a gold weathervane', 'Every kind there is! New in the aquarium: the grand parade in the Great Tank'],
    MGIFT = [[300, null], [600, 'f_lantern'], [1000, 'f_fountain'], [1500, 'f_statue_fish'], [2500, 'w_bunting'], [5000, 'o_goldfish'], [3000, 'o_helmet'], [3500, 'o_braincoral'], [4000, 'f_lantern'], [5000, 'w_porthole'], [6500, 'o_chest'], [15000, 'f_chest_big']];
  const mileN = i => i === 11 ? 'every kind' : MILE[i] + ' species', mileSay = i => MSAY[i] || 'New on the island: ' + MNAME[i];
  function setAll() { MILE[11] = Math.max(251, X.FISH.length + Object.values(X.FINDS).filter(f => f.kind === 'creature').length); }
  let fam = [], famIds = new Set(), famBy = {}, famGold = new Set(), level = 0, tankFish = [], tankCrit = [], cabins = [], lastFest = null, fake = null;
  /* famOk: the family's list was really read this session (a gift is only taken when it was read a moment ago).
     hints: kinds a family member said (live) they just gave, until the board shows them. recent: my own gifts of the last
     minute and a half, so a gift that crossed with someone else's of the same kind can come back. */
  let famOk = false, giving = false; const hints = new Map(), recent = [], liveLv = [];
  const myUid = () => (window.ONLINE && ONLINE.myId && ONLINE.myId()) || 'me';
  const crit = id => X.FINDS[id] && X.FINDS[id].kind === 'creature' ? X.FINDS[id] : null, thing = id => X.BYID[id] || crit(id), pic = (id, px) => X.BYID[id] ? X.portraitTag(id, px) : X.findTag(id, Math.round(px * .7));
  const hash = n => X.hash32(n);
  /* what's happening right now, from the shared clock (everyone sees the same) */
  function events(c) {
    const ev = { goldMul: 1 }, labels = []; if (!X) return ev;
    if (c.dayOfSeason === 1) { ev.festival = true; labels.push(`🎉 ${X.INFO.seasons[c.season]} Festival`); }
    if (c.dayOfSeason === 4) { ev.derby = c.day; labels.push('🏆 Fishing derby today'); }
    if (c.part === 'night' && c.weather === 'sunny' && hash(c.day * 53 + 7) < .4) { ev.meteor = true; ev.goldMul *= 3; labels.push('🌠 Meteor night'); }
    if (c.part === 'evening' && c.weather === 'sunny') { ev.goldMul *= 2; labels.push('✨ Golden hour'); }
    const lg = legend(); if (lg && lg.seasons.includes(c.season) && (lg.parts === 'any' || lg.parts.includes(c.part)) && (!lg.weather || lg.weather.includes(c.weather))) { ev.legend = lg.id; labels.push(`👑 The ${lg.name} stirs…`); }
    if (window.NNKin && NNKin.event) NNKin.event(c, ev, labels);
    ev.label = labels.join('  ·  '); return ev;
  }
  function legend() { const l = (X.weekIdx() <= 2974 ? X.FISH.slice(0, 136) : X.FISH).filter(f => f.rarity === 5 && f.id !== X.BIG_ID && !f.need && f.water !== 'open'); return l[Math.floor(hash(X.weekIdx() * 911 + 3) * l.length)]; }
  function derbyPoints(f, cm) { return Math.round(((cm - f.size[0]) / (f.size[1] - f.size[0]) * 60 + 40) * (1 + (f.rarity - 1) * .2)); }

  /* ---------- the family aquarium ---------- */
  /* reads the family's list; true when it really was read (always true with no hub: then the list is only mine) */
  async function loadFamily() {
    let rows = [], ok = !(window.ONLINE && ONLINE.family); if (!ok) try { rows = await ONLINE.family(); ok = Array.isArray(rows); if (!ok) rows = []; } catch (e) { rows = []; }
    if (fake) { rows = fake; ok = true; }
    save = X.save; if (!ok && famOk) return false;   /* keep the last good list rather than forget the family */
    const mine = window.ONLINE ? ONLINE.myId() : 'me'; fam = rows.filter(r => r && r.user_id !== mine); fam.push({ user_id: mine, name: 'You', ids: save.famGiven, gold: save.famGold || [], me: true });
    if (ok) { famOk = true; const now = Date.now(); for (const [id, h] of hints) if (now - h.at > 20000 || fam.some(r => !r.me && (r.ids || []).includes(id))) hints.delete(id); }
    tally(); return ok;
  }
  function tally() {
    famIds = new Set(); famBy = {}; famGold = new Set(); for (const r of fam) { for (const id of r.ids || []) if (thing(id)) { famIds.add(id); (famBy[id] = famBy[id] || []).push(r.name); } for (const id of r.gold || []) if (X.BYID[id] && (r.ids || []).includes(id)) famGold.add(id); }
    for (const [id, h] of hints) if (thing(id) && !famIds.has(id)) { famIds.add(id); famBy[id] = [h.name]; }
    level = MILE.filter(m => famIds.size >= m).length; X.Wd.setTown(level, !!G.ev.festival); lastFest = !!G.ev.festival; stock(); X.emit('fam');
  }
  function stock() {
    const T = X.Wd.bigTank; if (!T || !T.g) { tankFish = []; tankCrit = []; return; }   /* the old pavilion tank; the grand building may not have one */
    for (const o of tankFish) T.g.remove(o.m); for (const s of tankCrit) { T.g.remove(s); s.material.dispose(); } tankFish = []; tankCrit = []; if (!window.NNFishArt) return;
    (l => { const k = l.length > 12 ? Math.floor(Date.now() / 3600000) % l.length : 0; return l.slice(k).concat(l.slice(0, k)); })([...famIds].filter(crit)).slice(0, 12).forEach((id, i, a) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: NNFindArt.texture(crit(id)), transparent: true })); s.scale.set(.55, .55, 1); s.userData = { id, a: i / a.length * 6.283, r: 1.1 + (i % 3) * .45 }; T.g.add(s); tankCrit.push(s); });   // sea creatures on the sand
    const ids = [...famIds].filter(id => X.BYID[id]).sort((a, b) => hash(a.length * 31 + a.charCodeAt(0) * 7 + a.charCodeAt(a.length - 1)) - hash(b.length * 31 + b.charCodeAt(0) * 7 + b.charCodeAt(b.length - 1))).slice(0, 26);
    ids.forEach((id, i) => { const f = X.BYID[id]; let m; try { m = NNFishArt.model(f); } catch (e) { return; } m.scale.setScalar(Math.max(.55, Math.min(1.5, (f.size[0] + f.size[1]) / 2 / 42))); T.g.add(m);
      tankFish.push({ id, m, r: .7 + (i % 4) * .42, y: 1.15 + (i * .37 % 1) * 2.2, ph: i * 2.4, sp: (.18 + (i % 5) * .05) * (i % 2 ? 1 : -1) }); });
  }
  /* Giving. The family's list is read again just before anything is taken, so a kind somebody gave a moment ago is
     refused kindly and the fish stays in the bag. A golden fish (offered only when it is the only one of its kind you
     carry) and the Big One ask for a second tap on the button, as selling does. give(i, rerender, button). */
  async function fresh(name) {
    if (await loadFamily()) return true;
    X.toast(`The aquarium\u2019s list can\u2019t be read just now, so your ${name} stays with you. Try again in a moment.`, 4200); return false;
  }
  const taken = (name, rerender) => { X.AU.sfx('ui'); X.toast(`Someone in the family has just given a ${name}! Yours stays with you.`, 4200); if (rerender) rerender(); };
  /* thank-you gifts are for milestones reached from your first gift on: the first gift marks where you joined in */
  function joinIn(before) { if (save.famGiven.length === 0 && (save.famClaim || 0) < before) save.famClaim = before; }
  function gave(id, it, before) {
    X.writeSave(); X.AU.sfx('donate'); recent.push({ id, it, at: Date.now() }); while (recent.length > 12) recent.shift();
    if (window.ONLINE) ONLINE.event('fam', { ids: save.famGiven, gold: save.famGold || [] }); tally();
    const up = level > before;
    try { if (X.NET && X.NET.count && X.NET.count() > 0) X.NET.event('famg', { id, lv: up ? level : 0 }); } catch (e) {}
    if (window.ONLINE && ONLINE.family) setTimeout(crossed, 5000);
    return up;
  }
  async function give(i, rerender, btn) {
    save = X.save; const it = save.bag[i]; if (!it || giving) return; const f = X.BYID[it.f]; if (!f) return;
    if (famIds.has(it.f)) { taken(f.name, rerender); return; }
    if (btn && (it.g || it.f === X.BIG_ID) && X.sure && !X.sure(btn, it.g ? 'Give your golden one?' : 'Give the Big One?')) return;
    giving = true; let ok = false; try { ok = await fresh(f.name); } catch (e) {} giving = false; if (!ok) return;
    save = X.save; let j = save.bag.indexOf(it); if (j < 0) j = save.bag.findIndex(q => q.f === it.f && q.cm === it.cm && !q.g === !it.g); if (j < 0) return;
    if (famIds.has(it.f)) { taken(f.name, rerender); return; }
    const before = level; joinIn(before); save.bag.splice(j, 1); save.famGiven.push(it.f); if (it.g) { if (!Array.isArray(save.famGold)) save.famGold = []; save.famGold.push(it.f); }
    if (gave(it.f, it, before)) levelUp(it.f); else X.toast(`The ${it.g ? 'golden ' : ''}${f.name} joins the family aquarium!`); if (rerender) rerender();
  }
  async function giveCrit(id, rerender) {
    save = X.save; if (!save.pack[id] || !crit(id) || giving) return; const name = crit(id).name;
    if (famIds.has(id)) { taken(name, rerender); return; }
    giving = true; let ok = false; try { ok = await fresh(name); } catch (e) {} giving = false; if (!ok) return;
    save = X.save; if (!save.pack[id]) return; if (famIds.has(id)) { taken(name, rerender); return; }
    const before = level; joinIn(before); if (--save.pack[id] <= 0) delete save.pack[id]; save.famGiven.push(id);
    if (gave(id, null, before)) levelUp(id); else X.toast(`The ${name} settles into the family aquarium!`); if (rerender) rerender();
  }
  /* Two people can still give the same kind in the same breath, each on their own device. A few seconds later the list is
     read again: if someone whose player id sorts before mine gave it too, mine comes back to my bag or pockets. (Each kind is
     only needed once; the other giver's device works out the same thing and keeps theirs.) */
  async function crossed() {
    if (!recent.length || !(await loadFamily())) return; save = X.save; const me = String(myUid()), now = Date.now(); let back = 0;
    for (let k = recent.length - 1; k >= 0; k--) { const r = recent[k]; if (now - r.at > 90000) { recent.splice(k, 1); continue; }
      if (!fam.some(q => !q.me && String(q.user_id) < me && (q.ids || []).includes(r.id)) || !save.famGiven.includes(r.id)) continue;
      recent.splice(k, 1); r.undone = true; save.famGiven.splice(save.famGiven.indexOf(r.id), 1);
      if (r.it) { if (r.it.g && Array.isArray(save.famGold)) { const g = save.famGold.indexOf(r.id); if (g >= 0) save.famGold.splice(g, 1); } save.bag.push(r.it); } else save.pack[r.id] = (save.pack[r.id] || 0) + 1;
      back++; X.toast(`Someone in the family gave a ${thing(r.id).name} at the very same moment, so yours has come back to you.`, 5200); }
    if (!back) return; X.writeSave(); if (window.ONLINE) ONLINE.event('fam', { ids: save.famGiven, gold: save.famGold || [] }); fam.find(q => q.me).ids = save.famGiven; tally();
    if (X.cur && X.cur.title === 'Family Aquarium' && $('panel').classList.contains('on')) X.rerender();
  }
  /* A new milestone. Everyone who sees it happen is told; the one feed post waits a moment and is made only by one device:
     not if my gift came back, and not if the milestone stands without my gift and a family member whose id sorts before
     mine said (live) in the last few seconds that their gift reached it too. */
  function levelUp(id) {
    const i = level - 1, rec = recent.find(r => r.id === id); X.AU.sfx('rare'); X.toast(`🎉 The family reached ${mileN(i)}! ${mileSay(i)}.`, 6000);
    if (!window.ONLINE) return; if (!Array.isArray(save.famPosted)) save.famPosted = []; if (save.famPosted.includes(i)) return; save.famPosted.push(i); X.writeSave();
    setTimeout(async () => { try { await loadFamily(); } catch (e) {}
      try { if ((rec && rec.undone) || level <= i) return; const me = String(myUid()), now = Date.now();
        let without = 0; for (const k of famIds) if (k !== id) without++;
        if (without >= MILE[i] && liveLv.some(l => l.lv > i && now - l.at < 15000 && String(l.id) < me)) return;
        ONLINE.event('famLevel', { n: MILE[i], what: i > 5 ? MNAME[i] + ' at the aquarium' : MNAME[i] }); } catch (e) { console.error(e); } }, 1200 + Math.random() * 1800);
  }
  /* a family member on the island just gave a kind: it counts at once here, and the board is read again shortly */
  function famLive(kind, p, d, name) {
    if (kind !== 'famg' || !p || !d || typeof d.id !== 'string' || !thing(d.id)) return;
    hints.set(d.id, { at: Date.now(), name: String(name || 'Family').slice(0, 24) }); const lv = Math.floor(+d.lv) || 0; if (lv > 0 && lv <= MILE.length) { liveLv.push({ id: p.id, lv, at: Date.now() }); while (liveLv.length > 8) liveLv.shift(); }
    tally(); setTimeout(() => loadFamily().then(() => { if (X.cur && X.cur.title === 'Family Aquarium' && $('panel').classList.contains('on')) X.rerender(); }), 1500);
  }
  function famHTML() {
    const n = famIds.size, next = MILE[level], can = save.bag.map((it, i) => [it, i]).filter(([it]) => !famIds.has(it.f)).sort((a, b) => (a[0].g ? 1 : 0) - (b[0].g ? 1 : 0)), seen = new Set(), joined = save.famGiven.length > 0, claim = joined && save.famClaim < level, canC = Object.keys(save.pack).filter(id => crit(id) && !famIds.has(id));
    return `<p>One great tank the whole family fills together with fish and sea creatures. Each kind only needs to be given once, by anyone.</p>
      ${X.rooms.aqua && !(G.interior && G.interior.kind === 'aqua') ? '<div class="row"><div class="grow"><b>🚪 Go inside</b><small>Walk in: the Great Tank, the Surface Walk upstairs and the Family Wall.</small></div><button class="btn p" data-goin>Go in</button></div>' : ''}
      <div class="row"><div class="grow"><b>👀 Look inside</b><small>Watch the fish up close and see who gave each one.</small></div><button class="btn p" data-look>Look</button></div>
      <div class="prog"><i style="width:${Math.min(100, n / (next || n) * 100)}%"></i><b>${n} species${next ? ` · ${next - n} more for: ${MNAME[level]}` : ' · every upgrade unlocked!'}</b></div>
      ${claim ? `<div class="row"><div class="grow"><b>🎁 A thank-you is waiting</b><small>For reaching ${mileN(save.famClaim)} together.</small></div><button class="btn p" data-claim>Open</button></div>` : ''}
      <p class="small dim">🎁 Thank-you gifts are for the milestones the family reaches from your first gift on${joined ? '' : ': give one kind to join in. Milestones reached before that are not counted'}.</p>
      <div class="sec">Give from your bag</div>${can.length ? can.filter(([it]) => !seen.has(it.f) && seen.add(it.f)).map(([it, i]) => `<div class="row">${X.portraitTag(it.f, 72, !!it.g)}<div class="grow"><b>${it.g ? '✨ Golden ' : ''}${X.BYID[it.f].name}</b><small>${it.cm} cm · not in the aquarium yet${it.g ? ' · your only one is golden' : it.f === X.BIG_ID ? ' · the Big One itself' : ''}</small></div><button class="btn p" data-give="${i}">Give</button></div>`).join('') : ''}${canC.map(id => `<div class="row">${X.findTag(id, 56)}<div class="grow"><b>${crit(id).name}</b><small>sea creature · not in the aquarium yet</small></div><button class="btn p" data-givec="${id}">Give</button></div>`).join('')}${can.length + canC.length ? '' : '<p class="dim">Nothing new in your bag. Any fish or sea creature the aquarium doesn\u2019t have yet can go in.</p>'}${(() => { const q = save.store, ids = new Set(); if (!q) return ''; for (const a of q.f || []) if (a && X.BYID[a[0]] && !famIds.has(a[0])) ids.add(a[0]); for (const id in q.p || {}) if (crit(id) && !famIds.has(id)) ids.add(id); return ids.size ? `<p class="small dim">\ud83d\udce6 ${ids.size === 1 ? 'One kind' : ids.size + ' kinds'} in your storage at home would be new here. Fetch ${ids.size === 1 ? 'it' : 'them'} to give.</p>` : ''; })()}
      <div class="sec">Who has helped</div>${fam.filter(r => (r.ids || []).length).map(r => `<div class="row"><div class="grow"><b>${X.esc(r.name)}</b></div><b>${r.ids.length} species</b></div>`).join('') || '<p class="dim">No one yet. Be the first!</p>'}
      <div class="sec">Upgrades you unlock together</div>${MILE.map((m, i) => `<div class="row"><div class="grow"><b>${i < level ? '✅' : '⬜'} ${MNAME[i]}</b></div><small>${mileN(i)}</small></div>`).join('')}
      <div class="sec">In the tank</div><div class="grid">${[...famIds].map(id => `<div class="cell rar${thing(id).rarity}">${pic(id, 80)}${thing(id).name}<small>${X.esc(famBy[id][0])}</small></div>`).join('') || '<p class="dim">Empty so far.</p>'}</div>`;
  }
  /* shells for milestone i: the economy table (only gifts not yet claimed use it; nothing claimed is touched) */
  const mileShells = i => { const a = X.ECON && X.ECON.GIFTS && X.ECON.GIFTS.aquarium; return a && a[i] != null ? a[i] : MGIFT[i][0]; };
  function famClick(e, rerender) {
    const b = e.target.closest('[data-give],[data-givec],[data-claim],[data-look],[data-goin]'); if (!b) return;
    if (b.dataset.goin !== undefined) { X.closeAll(); X.AU.sfx('ui'); X.goRoom('aqua'); return; }
    if (b.dataset.look !== undefined) { look(); return; }
    if (b.dataset.give !== undefined) give(+b.dataset.give, rerender, b); else if (b.dataset.givec) giveCrit(b.dataset.givec, rerender);
    else if (save.famGiven.length > 0 && save.famClaim < level) { const dec = MGIFT[save.famClaim][1], sh = mileShells(save.famClaim); save.famClaim++; X.wallet.earn(sh, 'gift'); X.writeSave(); X.AU.sfx('coin'); X.toast(`🐚 ${sh.toLocaleString()} from a grateful island!`); if (dec) setTimeout(() => X.giveDecor(dec), 1500); rerender(); }
  }
  /* the close-up view of the big tank (tour.js does the camera and the card) */
  function look() {
    if (X.rooms.aqua && window.NNAquarium && NNAquarium.look) { NNAquarium.look(); return; }   /* the grand building: step into the hall and look at the Great Tank */
    if (!window.NNTour) return; const T = X.Wd.bigTank, ids = [...famIds]; if (!T) return;
    NNTour.open([{ title: 'Family Aquarium', things: ids.map(id => ({ id, on: true, by: (famBy[id] || []).join(', ') })),
      objs: () => [...tankFish.map(o => ({ id: o.id, o: o.m })), ...tankCrit.map(s => ({ id: s.userData.id, o: s }))],
      cam: { tx: T.x, ty: T.y + 1.35, tz: T.z, yaw: G.yaw, pitch: .1, d: 7.6, dp: 11, fd: 2.8, fdp: 3.8 }, spin: .07,
      line: ids.length ? `${ids.length} kinds given by the family so far. Tap a picture or a fish to follow it and see who gave it.${ids.length > 38 ? ' The tank shows a few dozen at a time.' : ''}` : 'Empty so far. Give the first fish and watch it swim here.' }]);
  }
  function openTank() { X.openPanel('Family Aquarium', null, null, famHTML, famClick); loadFamily().then(() => { if (X.cur.title === 'Family Aquarium' && $('panel').classList.contains('on')) X.rerender(); }); }

  /* ---------- notice board ---------- */
  function todayHTML() {
    const c = G.clock, pi = X.PARTS.indexOf(c.part), lg = legend(), rows = [];
    for (let k = 1; k <= 4; k++) { const ms = c.ms + k * X.DAY_MS / 4, day = Math.floor(ms / X.DAY_MS), hr = (ms % X.DAY_MS) / X.DAY_MS * 24, part = X.partOf(hr), q = X.PARTS.indexOf(part), season = Math.floor(day / 7) % 4;
      const base = X.pick(X.WX_TABLE[season], hash(day * 7 + 3)), wx = hash(day * 13 + q * 101) < .35 ? X.pick(X.WX_TABLE[season], hash(day * 31 + q)) : base; rows.push(`<span class="tag2">${X.PART_NAME[part]} ${part === 'night' && wx === 'sunny' ? '🌙' : X.WX_ICON[wx]}</span>`); }
    const toDerby = ((4 - c.dayOfSeason) + 7) % 7, toFest = (8 - c.dayOfSeason) % 7;
    /* an island day is six real hours, so say both: "in 2 island days (about 9 hours)" */
    const inDays = n => { const hrs = (n * X.DAY_MS - c.ms % X.DAY_MS) / 3600000, real = hrs < 1 ? `${Math.max(1, Math.round(hrs * 60))} minutes` : hrs < 1.5 ? 'an hour' : hrs < 21 ? `${Math.round(hrs)} hours` : hrs < 28 ? 'a day' : `${Math.round(hrs / 12) / 2} days`; return `in ${n} island day${n > 1 ? 's' : ''}<br>(about ${real})`; };
    const nw = window.NNFinds ? NNFinds.newNow() : {}, hot = X.hotToday().map(X.thingName).join(', ');
    /* the weather's own word on the fishing (game.js ODDS.weather and ODDS.fin): said in the island's voice, the wiki has the numbers */
    const WXF = { rain: '🌧️ Rain on the water: rarer fish are about. And when it rains, the big fins come close to shore.', storm: '⛈️ A storm stirs everything up: the rarest fish are bolder than on any other day, and the big fins hunt right off the rocks.', fog: '🌫️ Fog: shy fish feel safe, and a few rarer ones drift in.', snow: '❄️ Snow hushes the island. The fishing is a touch better for it.' }, wxf = G.area === 'island' || !G.test ? WXF[c.weather] : '';
    return `<div class="sec">Right now</div><p>${G.ev.label ? G.ev.label.split('  ·  ').join('<br>') : 'A quiet, lovely day on the island.'}</p>${wxf ? `<p>${wxf}</p>` : ''}${window.NNKin && NNKin.nowHTML ? NNKin.nowHTML() : ''}
      <p>🔥 <b>Barnaby pays double today for:</b> ${hot}${X.homeLine ? X.hotToday().map(id => X.homeLine(id, true)).filter(Boolean).map(t => `<br><span class="dim">${t}</span>`).join('') : ''}</p>
      <p>✨ <b>New to you and around right now:</b> ${[['bug', 'bugs'], ['shell', 'beach finds'], ['creature', 'sea creatures']].map(([k, n]) => `${nw[k] || 0} ${n}`).join(' · ')}</p>
      <div class="sec">Weather coming up</div><p>${G.test ? '' : rows.join(' ')}</p><p class="small dim">Wet weather is fishing weather: rarer fish in the rain, more still in a storm.</p>
      <div class="sec">Island calendar</div>
      <div class="row"><div class="grow"><b>🏆 Fishing derby</b><small>Every Day 4. Each catch scores by how big it is for its kind, so any rod can win. Prizes for your nook.</small></div><small style="text-align:right">${G.ev.derby ? 'today!' : inDays(toDerby)}</small></div>
      <div class="row"><div class="grow"><b>🎉 Season festival</b><small>Day 1 of each season: bunting, 20% off at the Workshop, and a gift from Marigold.</small></div><small style="text-align:right">${G.ev.festival ? 'today!' : inDays(toFest)}</small></div>
      <div class="row"><div class="grow"><b>🌠 Meteor nights</b><small>Some clear nights. Golden fish are three times as likely, and fallen stars land on the grass.</small></div><small>${G.ev.meteor ? 'tonight!' : 'watch the sky'}</small></div>
      <div class="row"><div class="grow"><b>✨ Golden hour</b><small>Sunny evenings: golden fish twice as likely. A golden shadow glitters.</small></div></div>${window.NNKin && NNKin.nextRunHTML ? NNKin.nextRunHTML() : ''}
      <div class="sec">Legend of the week</div><div class="detail ${save.journal[lg.id] ? '' : 'sil'}">${X.portraitTag(lg.id, 150)}<div class="info"><b style="font-size:18px">${save.journal[lg.id] ? lg.name : 'A legend'}</b><br>Whispers say something enormous has been seen ${X.whenHint(lg)}${lg.weather ? ', in ' + lg.weather.join(' or ') : ''}, in ${lg.seasons.map(s => X.INFO.seasons[s]).join(' or ')}. It needs the ${X.RODS[lg.rod].name}. This week it is far easier to meet.</div></div>`;
  }
  function derbyHTML() {
    const d = G.ev.derby, mine = save.derby.day === d ? save.derby.best : 0, last = save.derby.day && save.derby.day !== d ? save.derby : null;
    return (d ? `<p><b>The derby is on!</b> Every fish scores points for how big it is for its kind (rarer fish score a little more). Your best catch counts.</p><p>Your best today: <b>${mine ? mine + ' points' : 'nothing yet'}</b></p>` : `<p>The next derby is on Day 4. Every fish scores by how big it is for its kind, so everyone has a chance.</p>${last ? `<p>Your last derby: <b>${last.best} points</b>.</p>` : ''}`) +
      `<div class="sec">${d ? 'Standings' : 'Last standings'}</div><div id="tBoard">${window.ONLINE ? 'Loading…' : '<p class="dim">Play from Hearthside to compete with family.</p>'}</div>`;
  }
  function openBoard(tab) {
    X.openPanel('Notice Board', [['today', 'Today'], ...X.boardTabs.map(b => [b.k, b.n]), ['tourney', 'Tourney'], ['derby', 'Derby']], tab || (G.ev.derby ? 'derby' : 'today'), t => {
      { const bt = X.boardTabs.find(b => b.k === t); if (bt) return bt.render(); }
      if (t === 'tourney') { setTimeout(() => X.tourneyLoad('tw-' + X.weekIdx(), 'cm'), 0); return X.openTourneyHTML(); }
      if (t === 'derby') { const day = G.ev.derby || (save.derby.day || 0); if (day) setTimeout(() => X.tourneyLoad('derby-' + day, 'pts'), 0); else setTimeout(() => { const el = $('tBoard'); if (el && window.ONLINE) el.innerHTML = '<p class="dim">No derby yet.</p>'; }, 0); return derbyHTML(); }
      return todayHTML(); }, (e, rr) => { const bt = X.boardTabs.find(b => b.k === X.cur.tab); if (bt && bt.click) bt.click(e, rr); });
  }
  /* The prize for a derby you entered. It is decided only when that derby day has really ended, on the island's clock and
     on yours (a time spell can run your clock ahead of the family's), and only while you are playing: never on the title
     screen, never before the day's events are known. Each derby day pays once (save.derbyGot lists the days paid).
       first place  the Gold Derby Cup, and the one feed post      second  the Silver Cup      anyone else  the Ribbon Stand
     Everyone also gets the laurel hat. save.derby = { day, best, claimed }; save.derbyDue = a finished derby not yet paid,
     set aside when the next derby's first catch would have replaced it.
     Repairs for saves from before this rule (the prize used to be handed over on a reload in the middle of the derby):
       - marked claimed while that derby is still on: un-marked, so the real result pays when it ends;
       - marked claimed for a derby that has ended since: the final standings are read once more, and if the final place
         earned a gold or silver cup the player does not own, it is given now. Nothing is taken back. */
  let derbyBusy = false, derbyT = 2;
  const cupFor = rank => rank === 0 ? 'f_trophy_gold' : rank === 1 ? 'f_trophy_silver' : 'f_trophy_bronze';
  const derbyGot = () => Array.isArray(save.derbyGot) ? save.derbyGot : (save.derbyGot = []);
  const derbyEnded = day => { const c = G.clock; if (!c || !(day > 0) || !G.ev || G.ev.derby === day || !isFinite(c.day)) return false; return Math.min(c.day, G.test ? c.day : Math.floor(Date.now() / X.DAY_MS)) > day; };
  async function derbyRank(day) { if (!window.ONLINE) return 0; const rows = await ONLINE.board('derby-' + day, 10); if (!Array.isArray(rows)) throw new Error('no board'); const i = rows.findIndex(r => r.user_id === ONLINE.myId()); return i >= 0 ? i : 9; }
  async function derbyPrize() {
    save = X.save; if (derbyBusy || !G.started || !G.clock || !G.ev) return;
    const due = save.derbyDue && save.derbyDue.day > 0 ? 'derbyDue' : 'derby', d = save[due]; if (!d || !(d.day > 0)) return; const day = d.day;
    if (d.claimed && G.ev.derby === day && !derbyGot().includes(day)) { d.claimed = false; X.writeSave(); return; }   /* claimed in the middle of the derby by the old rule */
    if (!derbyEnded(day)) return;
    if (d.claimed && (d.fix || derbyGot().includes(day))) return;
    if (!d.claimed && derbyGot().includes(day)) { d.claimed = true; if (due === 'derbyDue') delete save.derbyDue; X.writeSave(); return; }
    if ((X.uiOpen && X.uiOpen()) || G.fish || G.aim || (X.welcomed && !X.welcomed())) return;
    derbyBusy = true; let rank; try { rank = await derbyRank(day); } catch (e) { derbyBusy = false; derbyT = 40; return; }
    derbyBusy = false; save = X.save; const e = save[due]; if (!e || e.day !== day || derbyGot().includes(day)) return;
    const prize = cupFor(rank), name = NN_DECORINFO.byId[prize].name;
    if (e.claimed) {   /* the repair: only a better cup than the early one, and only if it is not owned */
      e.fix = 1; if (rank <= 1 && !(save.decor[prize] > 0)) { X.giveDecor(prize, 1, true); setTimeout(() => X.say('Pip', `I counted the last derby again, right to the end. You finished ${['first', 'second'][rank]} with ${e.best} points, so this ${name} is yours too!`, [{ t: 'Hooray!', p: true }]), 1500); }
      X.writeSave(); return; }
    e.claimed = true; derbyGot().push(day); while (save.derbyGot.length > 12) save.derbyGot.shift(); if (due === 'derbyDue') delete save.derbyDue;
    X.giveDecor(prize, 1, true); if (!save.wear.includes('hat:derby')) save.wear.push('hat:derby'); X.writeSave(true);
    setTimeout(() => X.say('Pip', `The derby results are in! You came ${['first', 'second', 'third'][rank] || 'along and had a splash'} with ${e.best} points. Here\u2019s your ${name} for your nook${rank === 0 ? ', champion' : ''}!`, [{ t: 'Hooray!', p: true }]), 1500);
    if (rank === 0 && window.ONLINE) ONLINE.event('derbyWin', { pts: e.best });
  }

  /* ---------- family cabins ---------- */
  const TANK_SEE = 60;   // the pavilion's fish only swim while you are this close (the island is big; nobody can see them from further)
  /* a family cabin shows its owner's home steps (porch, garden, two-storey cottage, pond); the ids ride in the hidden
     `nook` board's meta as `home: [step ids]` */
  function homeSteps(i, r) { const st = r.home || (r.nook && r.nook.home) || null; if (!Array.isArray(st) || !X.Wd.setHomeSteps) return; const bed = r.cabin && typeof r.cabin === 'object' && isFinite(r.cabin.bed) ? r.cabin.bed | 0 : null;   /* the owner's flower bed look rides in the snapshot's cabin (postNook); older snapshots have none and keep look 0 */
    try { X.Wd.setHomeSteps(i, st.filter(x => typeof x === 'string'), bed != null ? { look: bed } : undefined); } catch (e) { if (window.NNSafe && NNSafe.note) NNSafe.note(e); } }
  async function loadCabins(test) {
    let rows = test || []; if (!test) { if (!window.ONLINE) return; try { rows = await ONLINE.nooks(); } catch (e) { return; } }
    rows.filter(r => !window.ONLINE || r.user_id !== ONLINE.myId()).slice(0, X.Wd.SPOTS.lane.length).forEach((r, i) => { const s = X.Wd.SPOTS.lane[i]; cabins.push({ r, s, c: X.Wd.cabin(s.x, s.z, r.cabin, { scale: .86, name: `${r.name}'s Nook` }) }); homeSteps(i, r); });
  }

  /* a family member repainted or changed their sign while you were playing: the cabins already standing take the new look (checked every few minutes; nobody moves house) */
  let cabT = 300;
  async function freshCabins(test) {
    let rows = test || null; if (!rows) { if (!window.ONLINE || !cabins.length) return; try { rows = await ONLINE.nooks(); } catch (e) { return; } }
    for (const c of cabins) { const r = (rows || []).find(q => q && q.user_id === c.r.user_id); if (!r) continue; let same = false; try { same = JSON.stringify(r.cabin || null) === JSON.stringify(c.r.cabin || null); } catch (e) {}
      if (!same) { c.r.cabin = r.cabin; try { c.c.setStyle(r.cabin); } catch (e) { if (window.NNSafe && NNSafe.note) NNSafe.note(e); } } }
  }

  window.NNTown = {
    events, openBoard, legend, openTank, loadFamily, give, giveCrit,
    /* for aquarium.js: who gave what, and how far the family has come */
    fam: () => ({ rows: fam, ids: famIds, by: famBy, gold: famGold, level, MILE, MNAME, total: MILE[11] }),
    /* testing only: pretend family rows [{user_id, name, ids, gold}], or null for the real ones again */
    dbgFam(rows) { fake = rows || null; return loadFamily(); },
    /* testing only: stand pretend family cabins [{user_id, name, cabin, nook}] on Nook Lane when none stand there yet; returns the cabins standing */
    dbgCabins(rows, again) { if (rows && !cabins.length) loadCabins(rows); else if (rows && again) freshCabins(rows); return cabins; },
    init(x) {
      X = x; G = X.G; save = X.save; setAll(); tally(); loadFamily(); loadCabins();
      X.on('derby', (f, cm) => { save = X.save; const pts = derbyPoints(f, cm), d = save.derby || {}; if (d.day !== G.ev.derby) { if (d.day > 0 && d.best > 0 && !d.claimed && !derbyGot().includes(d.day)) save.derbyDue = { day: d.day, best: d.best }; save.derby = { day: G.ev.derby, best: 0 }; } if (pts > save.derby.best) { save.derby.best = pts; X.writeSave(); setTimeout(() => X.toast(`🏆 Derby: ${pts} points!`, 2800), 2200); if (window.ONLINE) ONLINE.event('derby', { board: 'derby-' + G.ev.derby, pts, fish: f }); } });
      X.on('net', famLive);
      X.hooks.interact.push(() => {
        if (G.area !== 'island') return null; const T = X.Wd.SPOTS.tank, AQ = X.Wd.SPOTS.aqua;
        if (AQ && AQ.door && X.rooms.aqua && Math.hypot(G.px - AQ.door.x, G.pz - AQ.door.z) < 2.4) return { label: 'Enter', go: () => X.goRoom('aqua') };
        if (Math.hypot(G.px - T.x, G.pz - T.z) < (AQ && AQ.door ? (T.r || 3.6) + 1.2 : 5.7)) return { label: "Aquarium", go: openTank };
        for (const c of cabins) if (Math.hypot(G.px - c.s.door.x, G.pz - c.s.door.z) < 1.9) return { label: 'Visit', go: () => { G.visitDoor = { x: c.s.door.x, z: c.s.door.z - .6 }; X.enter('nook', { visit: { id: c.r.user_id, name: c.r.name, nook: c.r.nook } }); } };
        const mg = X.npcs.find(n => n.name === 'Marigold'); if (mg && G.ev.festival && save.gifts.fest !== G.clock.day && Math.hypot(G.px - mg.g.position.x, G.pz - mg.g.position.z) < 2.4) return { label: 'Gift!', go: () => festGift(mg) };
        return null;
      });
      X.hooks.update.push(dt => { cabT -= dt; if (cabT > 0 || G.area !== 'island') return; cabT = 300; freshCabins(); });
      X.hooks.update.push(dt => { derbyT -= dt; if (derbyT > 0) return; derbyT = 6; derbyPrize().catch(e => { derbyBusy = false; console.error(e); }); });
      X.hooks.update.push((dt, c) => { save = X.save; if (lastFest !== !!G.ev.festival) { lastFest = !!G.ev.festival; X.Wd.setTown(level, lastFest); }
        if (G.area !== 'island') return;
        { const T = X.Wd.SPOTS.tank; if (Math.hypot(G.px - T.x, G.pz - T.z) > TANK_SEE) return; }
        const t = G.t; for (const s of tankCrit) { const u = s.userData, a = u.a + t * .05; s.position.set(Math.cos(a) * u.r, 1.22 + Math.abs(Math.sin(t * 1.5 + u.a)) * .03, Math.sin(a) * u.r); }
        for (const o of tankFish) { const a = o.ph + t * o.sp; o.m.position.set(Math.cos(a) * o.r, o.y + Math.sin(a * 1.7) * .15, Math.sin(a) * o.r); o.m.rotation.y = Math.atan2(-Math.cos(a) * Math.sign(o.sp), -Math.sin(a) * Math.sign(o.sp)); NNFishArt.swim(o.m, t + o.ph, 1); } });
      X.hooks.marks.push((m, big) => { const T = X.Wd.SPOTS.tank; m.push({ x: T.x, z: T.z, i: '🐠', n: 'Pavilion tank' }); for (const c of cabins) m.push({ x: c.s.x, z: c.s.z, i: '🏡', n: c.r.name, s: .85 }); });
    }
  };
  function festGift(mg) {
    save.gifts.fest = G.clock.day; const pool = ['f_lantern', 'w_bunting', 'f_plant_fern', 'f_rug_round', 'w_lights', 'o_coral_pink', 'f_stool'], id = pool[Math.floor(Math.random() * pool.length)]; save.bait += 5; X.writeSave();
    X.say('Marigold', `Happy ${X.INFO.seasons[G.clock.season]} Festival, dear! I\u2019ve a little something for your nook, and some bait for luck.`, [{ t: 'Thank you!', p: true, go: () => X.giveDecor(id) }], mg);
  }
})();
