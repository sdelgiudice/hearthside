'use strict';
/* ============ Nibble Nook · shops ============
   The three shops (Tackle Shop, Tailor, Furniture Workshop): what each sells, the shelf that changes every real day,
   the catalogue, buying, and the three screens (today's shelf, the catalogue, one piece seen large).
   Exposes window.NNShops. The whole contract is in BUILD_API.md ("Shops"); the tables are in econdata.js
   (NN_ECON.SHOPS, SHELF, TAGS). Barnaby's general store stays in game.js.

   The shelf is a seeded draw from the real UTC day, so the whole family sees the same one:
     - staples are always there;
     - an ordinary piece is dealt from a shuffled deck, one deck per cycle of C days (C = pieces / slots, 2..10), so it
       comes round exactly once a cycle: never more than 2C - 1 = 19 days between two showings;
     - a rare piece has a longer cycle of its own (12, 16 or 21 days): never more than 23, 31 or 41 days;
     - a seasonal piece stands in the seasonal corner while its island season is on, in turns, at least once every
       three island years (about 20 real days); a festival piece only on a festival day.
   The three walk-in rooms are built here too (see "the shop rooms"): 'shop:tackle', 'shop:tailor', 'shop:workshop',
   and a fourth on the same scaffolding, 'shop:general': Barnaby's General Store (his prices and his Sell and Buy
   screens stay in game.js: the room only calls X.openShop, X.storeInfo and X.talkBarnaby).
   Outside a shop room nothing here runs every frame except one small check (is a try-on still wanted?). */
(function () {
  let X = null, G = null, T = null;
  const $ = id => document.getElementById(id);
  const E = () => window.NN_ECON;
  const DAY = 86400000;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ================= the seeded draw (no game state) ================= */
  /* the game's own hash (X.hash32); the copy below is the same function, used only before the game has started */
  const h32 = n => { n = (n ^ 61) ^ (n >>> 16); n = Math.imul(n, 9); n ^= n >>> 4; n = Math.imul(n, 0x27d4eb2d); n ^= n >>> 15; return (n >>> 0) / 4294967296; };
  const H = n => X && X.hash32 ? X.hash32(n) : h32(n);
  const sh = s => { let h = 2166136261 | 0; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h | 0; };
  const seedOf = label => sh(label) ^ E().SHELF.seed;
  function shuffle(keys, label) { const a = keys.slice(), b = seedOf(label); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(H((b + Math.imul(i, 0x9e3779b1)) | 0) * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const dayOfPos = (p, C, N) => Math.floor(p * C / N);          // which day of a cycle a place in the deck is dealt on
  const todayIdx = () => dbg.day != null ? dbg.day : Math.floor(Date.now() / DAY);
  const dayMs = () => (X && X.DAY_MS) || 340 * 60 * 1000;

  /* every sellable thing of each shop, sorted into what the draw needs; rebuilt when the number of things changes */
  let POOLS = null, poolN = -1, memo = new Map();
  function pools() {
    const all = E().shopItems(); if (POOLS && all.length === poolN) return POOLS; poolN = all.length; POOLS = {}; memo = new Map(); itemMemo = {};
    for (const id in E().SHOPS) POOLS[id] = { all: [], staples: [], groups: E().SHOPS[id].groups.map(g => ({ g, tiers: [[], [], [], []] })), season: [[], [], [], []], fest: [] };
    for (const key of all) {
      const t = E().tag(key), P = t && POOLS[t.shop]; if (!P) continue; P.all.push(key);
      if (t.staple || !P.groups.length) P.staples.push(key);
      else if (t.festival) P.fest.push(key);
      else if (t.season) { for (const s of t.season) if (P.season[s]) P.season[s].push(key); }
      else { const kind = (E().itemRow(key) || {}).kind, gr = P.groups.find(x => x.g.kinds && x.g.kinds.includes(kind)) || P.groups.find(x => !x.g.kinds) || P.groups[0]; gr.tiers[clamp(t.rare | 0, 0, 3)].push(key); }
    }
    for (const id in POOLS) { const P = POOLS[id]; for (const gr of P.groups) for (const l of gr.tiers) l.sort(); for (const l of P.season) l.sort(); P.fest.sort(); }
    return POOLS;
  }
  /* how long an ordinary cycle is for n pieces in a group with this many slots */
  const cycleOf = (n, slots) => Math.min(n, clamp(Math.ceil(n / slots), E().SHELF.cycleMin, E().SHELF.cycleMax));
  /* ordinary pieces of one group on one day. Each cycle has its own shuffle; the first day of a cycle never repeats a
     piece from the last day of the cycle before (those pieces swap places with ones from the middle of the cycle). */
  function ordinary(keys, slots, day, label) {
    const N = keys.length; if (!N) return []; const C = cycleOf(N, slots);
    const d = day + Math.floor(H(seedOf(label + '|phase')) * C), c = Math.floor(d / C), i = d - c * C;
    let deck;
    if (C < 3) deck = shuffle(keys, label);
    else {
      deck = shuffle(keys, label + '|' + c); const before = shuffle(keys, label + '|' + (c - 1)), tail = new Set(before.filter((k, p) => dayOfPos(p, C, N) === C - 1));
      let q = 0; for (let p = 0; p < N && dayOfPos(p, C, N) === 0; p++) { if (!tail.has(deck[p])) continue;
        while (q < N && (dayOfPos(q, C, N) < 1 || tail.has(deck[q]))) q++; if (q >= N || dayOfPos(q, C, N) > C - 2) break; const t = deck[p]; deck[p] = deck[q]; deck[q] = t; q++; }
    }
    return deck.filter((k, p) => dayOfPos(p, C, N) === i);
  }
  /* rare pieces of one tier on one day: once in every cycle of C days, on a day of its own that nobody can guess */
  function rare(keys, C, day, label) {
    const N = keys.length; if (!N) return []; const d = day + Math.floor(H(seedOf(label + '|phase')) * C), c = Math.floor(d / C), i = d - c * C, deck = shuffle(keys, label + '|' + c), span = Math.max(1, Math.floor(C / N));
    return deck.filter((k, p) => Math.min(C - 1, dayOfPos(p, C, N) + Math.floor(H(seedOf(label + '|' + c + '|' + p)) * span)) === i);
  }
  /* the seasonal corner: this season's pieces in a fixed order, shown a part at a time, the next part each island year */
  function seasonal(P, shop, isl) {
    const keys = P.season[isl.season] || [], K = keys.length, slots = shop.seasonal | 0; if (!K || slots < 1) return [];
    const parts = clamp(Math.ceil(K / slots), 1, E().SHELF.seasonYears), size = Math.ceil(K / parts), at = ((Math.floor(isl.sn / 4) % parts) + parts) % parts;
    return shuffle(keys, 'season|' + isl.season).slice(at * size, at * size + size);
  }
  /* the island calendar that goes with a real day: today's is the clock the player sees; any other day's is worked out
     from the shared clock at noon UTC (sn = seasons since the start of time, season = sn % 4) */
  function isleOf(day) {
    if (day == null || day === todayIdx()) { const c = (G && G.clock) || (X && X.clock ? X.clock() : null); if (c) return { sn: Math.floor(c.day / 7), season: c.season, festival: c.dayOfSeason === 1 }; }
    const d = Math.floor(((day == null ? todayIdx() : day) * DAY + DAY / 2) / dayMs()), sn = Math.floor(d / 7); return { sn, season: ((sn % 4) + 4) % 4, festival: d % 7 === 0 };
  }
  /* NNShops.shelf(shopId, day?, isle?) -> { shop, day, season, festival, staples, groups: [{ id, name, keys }], seasonal,
     rotating (every key that is not a staple), keys (everything, staples first) } or null for an unknown shop.
     day = real UTC day index (default today). The same call gives the same answer for everyone. */
  function shelf(shopId, day, isl) {
    const shop = E().SHOPS[shopId]; if (!shop) return null; const P = pools()[shopId]; if (day == null) day = todayIdx(); isl = isl || isleOf(day);
    const mk = shopId + '|' + day + '|' + isl.sn + '|' + isl.season + '|' + (isl.festival ? 1 : 0); let r = memo.get(mk); if (r) return r;
    const groups = P.groups.map(gr => { const label = shopId + '|' + gr.g.id; let keys = ordinary(gr.tiers[0], gr.g.slots, day, label);
      for (let t = 1; t <= 3; t++) keys = keys.concat(rare(gr.tiers[t], E().SHELF.rare[t], day, label + '|r' + t)); return { id: gr.g.id, name: gr.g.name, keys }; });
    const seas = seasonal(P, shop, isl).concat(isl.festival ? P.fest.filter(k => { const t = E().tag(k); return !t.season || t.season.includes(isl.season); }) : []);
    const rotating = [].concat(...groups.map(g => g.keys), seas);
    r = { shop: shopId, day, season: isl.season, festival: !!isl.festival, staples: P.staples.slice(), groups, seasonal: seas, rotating, keys: P.staples.concat(rotating) };
    if (memo.size > 400) memo = new Map(); memo.set(mk, r); return r;
  }
  /* the longest anyone can wait for a piece to come round again, in real days (for the notes and the tests) */
  function waits(shopId) {
    const P = pools()[shopId], S = E().SHELF, out = {}; if (!P) return out;
    for (const gr of P.groups) { out[gr.g.id] = { pieces: gr.tiers[0].length, cycle: gr.tiers[0].length ? cycleOf(gr.tiers[0].length, gr.g.slots) : 0 }; out[gr.g.id].worst = Math.max(0, out[gr.g.id].cycle * 2 - 1); }
    out.rare = [0, S.rare[1] * 2 - 1, S.rare[2] * 2 - 1, S.rare[3] * 2 - 1]; out.seasonal = Math.ceil(S.seasonYears * 28 * dayMs() / DAY); return out;
  }

  /* ================= one item ================= */
  const LOOK_KEY = slot => slot === 'hat' ? 'hatK' : slot;
  const ONCE = ['sub', 'back', 'light', 'paper', 'flr'];          // decor that is owned once (a look), not counted
  const SLOT_NAME = { hat: 'Hat', body: 'Outfit', acc: 'Extra' };
  const SLOT_SAY = { hat: 'A hat. Its colour is yours to choose under Me.', body: 'An outfit. Its colours are yours to choose under Me.', acc: 'A little extra to wear.' };
  const KIT_SAY = { fly: 'For the river and the clifftop river. Three flicks in time and the fly lands as softly as a leaf.', lantern: 'For night time. Set it at the water\u2019s edge and fish gather in its warm light.' };
  const TYPE_NAME = { rod: 'Rods', lure: 'Lures', kit: 'Kits' };
  let itemMemo = {};
  /* the part of an item that never changes: { key, type, slot, id, name, what, tag, shop, kind, once, row } */
  function base(key) {
    if (itemMemo[key]) return itemMemo[key]; const k = String(key).split(':'), type = k[0], tag = E().tag(key); let o = null;
    if (type === 'rod') { const r = X.RODS[+k[1]]; if (r) o = { id: +k[1], name: r.name, what: r.blurb }; }
    else if (type === 'lure') { const l = ((window.NNTackle && NNTackle.LURES) || []).find(x => x.id === k[1]); o = { id: k[1], name: l ? l.name : (E().NEEDS[key] || {}).name || k[1], what: l ? l.say : '' }; }
    else if (type === 'kit') o = { id: k[1], name: (E().NEEDS[key] || {}).name || k[1], what: KIT_SAY[k[1]] || (E().NEEDS[key] || {}).opens || '' };
    else if (type === 'wear') { const r = E().itemRow(key); if (r) o = { id: k[2], slot: k[1], name: r.name, what: r.blurb || SLOT_SAY[k[1]] || '', row: r }; }
    else if (type === 'decor') { const d = E().itemRow(key); if (d) o = { id: k[1], name: d.name, what: (d.blurb || '') + (d.cap ? ` Holds ${d.cap} fish and ${d.slots} ornament${d.slots > 1 ? 's' : ''}.` : ''), kind: d.kind, once: ONCE.includes(d.kind), row: d }; }
    if (!o) return null; o.key = key; o.type = type; o.tag = tag || {}; o.shop = (tag && tag.shop) || E().shopOfType(type);
    return (itemMemo[key] = o);
  }
  function price(key) {
    const b = base(key); if (!b) return null; let n = E().cost(key, b.row ? b.row.price : undefined, b.shop); if (n == null) return null;
    if (b.type === 'decor' && G && G.ev && G.ev.festival) n = Math.round(n * .8 / 10) * 10;   // festival day: 20% off at the Workshop, as it always was for decor
    return n;
  }
  function owned(key) {
    const b = base(key), s = X.save; if (!b) return 0;
    if (b.type === 'rod') return s.rods.includes(b.id) ? 1 : 0; if (b.type === 'lure') return (s.lures || []).includes(b.id) ? 1 : 0; if (b.type === 'kit') return s.kit && s.kit[b.id] ? 1 : 0;
    if (b.type === 'wear') return (s.wear || []).includes(b.slot + ':' + b.id) ? 1 : 0; return s.decor[b.id] || 0;
  }
  const inUse = b => b.type === 'rod' ? X.save.rod === b.id : b.type === 'lure' ? X.save.lure === b.id : b.type === 'wear' ? X.save.look[LOOK_KEY(b.slot)] === b.id : false;
  const needKey = b => b.type === 'rod' || b.type === 'lure' || b.type === 'kit' ? b.key : null;
  /* NNShops.item(key): everything a screen or a shop room needs to show one piece */
  function item(key) {
    const b = base(key); if (!b) return null; const t = b.tag, n = owned(key), sf = shelf(b.shop), nk = needKey(b);
    return { key, type: b.type, slot: b.slot || null, id: b.id, name: b.name, what: b.what, shop: b.shop, kind: b.kind || null, once: !!b.once,
      price: price(key), owned: n, using: n > 0 && inUse(b), canBuy: !!sf && sf.keys.includes(key) && (n === 0 || (b.type === 'decor' && !b.once)),
      onShelf: !!sf && sf.keys.includes(key), staple: !!t.staple || (!!sf && sf.staples.includes(key)), season: t.season || null, festival: !!t.festival, rare: t.rare || 0, set: t.set || null,
      needs: nk && !n ? X.needText(nk) : '', meets: nk && !n ? X.meets(nk) : true, opens: (nk && (E().NEEDS[nk] || {}).opens) || '',
      w: b.row && b.row.w || 0, d: b.row && b.row.d || 0, model: b.type === 'decor' && !['sub', 'back', 'light', 'paper', 'flr'].includes(b.kind) ? 'decor' : b.type === 'wear' ? 'wear' : null,
      fresh: isFresh(b.shop, key) };
  }

  /* ================= what you have seen (save.seen) ================= */
  const seenList = () => { const s = X.save; if (!Array.isArray(s.seen)) s.seen = []; return s.seen; };
  let seenSet = null, seenOf = null;
  const seen = () => { const l = seenList(); if (seenOf !== l || !seenSet || seenSet.size !== l.length) { seenSet = new Set(l); seenOf = l; } return seenSet; };
  /* the pieces that were new to you when you first looked at today's shelf keep their "New to you" mark all day */
  const freshOf = {};
  const isFresh = (shopId, key) => { const f = freshOf[shopId]; return !!(f && f.day === todayIdx() && f.set.has(key)); };
  /* NNShops.visit(shopId): the player has looked at today's shelf (a screen opened, or they walked into the room) */
  function visit(shopId) {
    const sf = shelf(shopId); if (!sf || !X) return 0; const S = seen(), L = seenList(); let n = 0;
    if (!freshOf[shopId] || freshOf[shopId].day !== sf.day) freshOf[shopId] = { day: sf.day, set: new Set() };
    for (const k of sf.keys) if (!S.has(k)) { L.push(k); S.add(k); n++; if (!sf.staples.includes(k) && !owned(k)) freshOf[shopId].set.add(k); }
    if (n) X.writeSave(); return n;
  }
  /* NNShops.catalogue(shopId) -> { shop, total, owned, seen, unseen, items: [{ key, state: 'owned' | 'seen' | 'unseen',
     name (null while unseen), type, slot, kind, season, onShelf, staple }] }. An unseen piece never gives its name away. */
  function catalogue(shopId) {
    const P = pools()[shopId]; if (!P) return null; const S = seen(), sf = shelf(shopId), out = { shop: shopId, total: P.all.length, owned: 0, seen: 0, unseen: 0, items: [] };
    for (const key of P.all) { const b = base(key); if (!b) continue; const st = owned(key) ? 'owned' : S.has(key) || P.staples.includes(key) ? 'seen' : 'unseen'; out[st]++;
      out.items.push({ key, state: st, name: st === 'unseen' ? null : b.name, type: b.type, slot: b.slot || null, kind: b.kind || null, season: st === 'unseen' ? null : b.tag.season || null, onShelf: st !== 'unseen' && sf.keys.includes(key), staple: P.staples.includes(key) }); }
    return out;
  }
  /* what is new to this player on today's shelves, shop by shop (nothing is marked as seen by asking) */
  function news() {
    const out = []; if (!X) return out; const S = seen();
    for (const id in E().SHOPS) { const sf = shelf(id); let n = 0; for (const k of sf.rotating) if (!S.has(k) && !owned(k)) n++; if (n) out.push({ shop: id, name: E().SHOPS[id].name, n }); }
    return out.sort((a, b) => b.n - a.n);
  }
  const AT = { tackle: 'at the Tackle Shop', tailor: 'at the Tailor', workshop: 'at the Workshop' };
  /* NNShops.today(): one short plain line for the notebook's "This week" row, '' when there is nothing to say */
  function today() {
    if (!X || !X.welcomed()) return ''; const n = news(); if (!n.length) return '';
    const one = r => `${r.n} piece${r.n > 1 ? 's' : ''} you have not seen`;
    if (n.length === 1) return `New ${AT[n[0].shop] || 'at ' + n[0].name} today: ${one(n[0])}`;
    return `New today: ${n.map(r => `${r.n} ${AT[r.shop] || 'at ' + r.name}`).join(', ')}`;
  }
  /* NNShops.line('wardrobe' | 'furniture') -> { id, name, n, total }: owned of everything that shop sells */
  function line(id) { const sid = id === 'wardrobe' ? 'tailor' : id === 'furniture' ? 'workshop' : id, P = pools()[sid]; if (!P) return null; let n = 0; for (const k of P.all) if (owned(k)) n++; return { id, name: id === 'wardrobe' ? 'Wardrobe' : id === 'furniture' ? 'Furniture' : E().SHOPS[sid].name, n, total: P.all.length }; }

  /* ================= buying ================= */
  let postT = 0;
  const postLater = () => { clearTimeout(postT); postT = setTimeout(() => { try { X.postNook(); } catch (e) {} }, 4000); };
  /* NNShops.buy(key, button?) -> bool. Pays through X.wallet.pay (which asks once, on the button, before touching savings). */
  function buy(key, button) {
    const it = item(key), s = X.save; if (!it || !it.canBuy || it.price == null || !it.meets) return false;
    if (it.type === 'rod') { if (!X.buyRod(it.id, button)) return false; }
    else {
      if (!X.wallet.pay(it.price, E().SHOPS[it.shop].why || 'shop', button)) return false;
      if (it.type === 'lure') { if (!Array.isArray(s.lures)) s.lures = []; s.lures.push(it.id); s.lure = it.id; X.toast(`${it.name}! It is on your line now.`, 3000); }
      else if (it.type === 'kit') { s.kit = s.kit || {}; s.kit[it.id] = 1; X.toast(it.id === 'fly' ? '🪶 A Fly Rod kit! Stand by the river and tap 🪶 Fly.' : it.id === 'lantern' ? '🏮 A Fishing Lantern! Take it to the water\u2019s edge after dark.' : `${it.name}: it\u2019s yours!`, 4000); }
      else if (it.type === 'wear') { if (!Array.isArray(s.wear)) s.wear = []; s.wear.push(it.slot + ':' + it.id); s.look[LOOK_KEY(it.slot)] = it.id; trying = null; X.rebuildMe(); postLater(); X.toast(`${it.name}: looking good!`); }
      else if (it.type === 'decor') { X.giveDecor(it.id, 1, true); X.toast(`${it.name}: it\u2019s yours! Place it with the 🛠 button at home.`, 3600); }
      X.AU.sfx('coin'); X.writeSave(); X.emit('bought', key);
    }
    X.emit('shop', 'bought', key); return true;
  }
  /* put on, switch to or take off something already owned */
  function use(key) {
    const b = base(key), s = X.save; if (!b || !owned(key)) return false;
    if (b.type === 'rod') { if (!X.useRod(b.id)) return false; }
    else if (b.type === 'lure') s.lure = s.lure === b.id ? null : b.id;
    else if (b.type === 'wear') { s.look[LOOK_KEY(b.slot)] = b.id; trying = null; X.rebuildMe(); postLater(); }
    else return false;
    X.AU.sfx('pop'); X.writeSave(); return true;
  }

  /* ================= pictures ================= */
  /* Clothes are drawn on you: a small picture of your own character wearing the piece, made with the game's own renderer
     into a small off-screen picture (no second WebGL context), one at a time, and kept. Furniture uses the nook's own
     thumbnails. Tackle is a small canvas drawing. */
  const PIC = new Map(); let picSig = '', rt = null, rs = null, rc = null, buf = null, tmp = null, LUT = null;
  function stage() {
    if (rs) return; rs = new T.Scene(); rs.add(new T.HemisphereLight('#fff6e6', '#8a6a50', 2.6)); const dl = new T.DirectionalLight('#ffffff', 1.8); dl.position.set(3, 6, 5); rs.add(dl); rc = new T.PerspectiveCamera(30, 1, .1, 100);
    LUT = new Uint8ClampedArray(256); for (let i = 0; i < 256; i++) { const c = i / 255; LUT[i] = Math.round(255 * (c <= .0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - .055)); }
  }
  /* draw the stage into a w x h picture and hand back a canvas of ow x oh (drawn at twice the size, then made smaller, so edges are soft) */
  function snap(w, h, ow, oh, back) {
    if (X.R.getContext().isContextLost()) throw new Error('the 3D picture is away: no shop picture now');   /* a blank picture must never be kept: the caller hands back nothing and the picture is made when next asked for */
    const R = X.R; if (!rt || rt.width !== w || rt.height !== h) { if (rt) rt.dispose(); rt = new T.WebGLRenderTarget(w, h); buf = new Uint8Array(w * h * 4); }
    const prev = R.getRenderTarget(), col = R.getClearColor(new T.Color()), al = R.getClearAlpha();
    rc.aspect = w / h; rc.updateProjectionMatrix();
    try { R.setRenderTarget(rt); R.setClearColor(back || 0x000000, back ? 1 : 0); R.clear(); R.render(rs, rc); R.readRenderTargetPixels(rt, 0, 0, w, h, buf); }
    finally { R.setRenderTarget(prev); R.setClearColor(col, al); }
    if (!tmp) tmp = document.createElement('canvas'); tmp.width = w; tmp.height = h; const g = tmp.getContext('2d'), im = g.createImageData(w, h), D = im.data;
    for (let y = 0; y < h; y++) { const src = (h - 1 - y) * w * 4, dst = y * w * 4; for (let x = 0; x < w * 4; x += 4) { D[dst + x] = LUT[buf[src + x]]; D[dst + x + 1] = LUT[buf[src + x + 1]]; D[dst + x + 2] = LUT[buf[src + x + 2]]; D[dst + x + 3] = buf[src + x + 3]; } }
    g.putImageData(im, 0, 0); const c = document.createElement('canvas'); c.width = ow; c.height = oh; const cg = c.getContext('2d'); cg.imageSmoothingQuality = 'high'; cg.drawImage(tmp, 0, 0, ow, oh); return c;
  }
  /* hats and extras on the Tailor's stands: each piece always shows in one colour of its own from this small palette, so the
     stands do not all look alike (the mirror's try-on still uses the player's own colours) */
  const STAND_COLS = ['#e8604c', '#f4c95a', '#6fae7a', '#5a9bd0', '#b889d6', '#f2a25c', '#4fb0a8', '#e88aa8'];
  const standHash = id => { let h = 7; for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };
  const lookSig = () => { const l = X.save.look || {}; return [l.skin, l.hair, l.hs, l.hat, l.shirt, l.overalls, l.hatK, l.body, l.acc].join('|'); };
  const dummy = look => { const g = X.A.avatar(X.A.paletteFor(G.me.id, look)); const pole = g.userData.pole; if (pole) pole.visible = false; return g; };
  function wearPic(b) {
    stage(); const g = dummy(Object.assign({}, X.save.look, { [LOOK_KEY(b.slot)]: b.id })); g.rotation.y = b.slot === 'acc' ? -.55 : .45; rs.add(g); let c = null;
    try { g.updateMatrixWorld(true); const bx = new T.Box3().setFromObject(g), top = bx.max.y, hat = b.slot === 'hat', ty = hat ? top - .78 : b.slot === 'acc' ? top * .5 : top * .48, r = hat ? .98 : b.slot === 'acc' ? top * .44 : top * .5, dist = r / Math.tan(.26) * 1.04;
      rc.position.set(dist * .2, ty + dist * (hat ? .16 : .12), dist); rc.lookAt(0, ty, 0); c = snap(320, 320, 160, 160); } catch (e) { console.error('shop picture', b.key, e); }
    rs.remove(g); X.A.free(g); return c ? c.toDataURL() : '';
  }
  const ROD_COL = ['#6d4325', '#c8a35a', '#3a7a9a', '#5a3a8a'], LURE_COL = { flicker: '#f0c040', reed: '#8fd0a0', thumper: '#d8dde6', plumb: '#5a78b8', moon: '#c9b8f8' };
  function tacklePic(b) {
    if (b.type === 'lure' && window.NNTackle && NNTackle.icon) { try { const u = NNTackle.icon(b.id); if (u) return u; } catch (e) {} }
    const c = document.createElement('canvas'); c.width = c.height = 160; const g = c.getContext('2d'); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#4a3526';
    if (b.type === 'rod') {
      g.lineWidth = 12; g.beginPath(); g.moveTo(30, 134); g.lineTo(128, 26); g.stroke(); g.strokeStyle = ROD_COL[b.id] || ROD_COL[0]; g.lineWidth = 7; g.beginPath(); g.moveTo(30, 134); g.lineTo(128, 26); g.stroke();
      g.strokeStyle = '#4a3526'; g.lineWidth = 15; g.beginPath(); g.moveTo(24, 140); g.lineTo(46, 116); g.stroke(); g.strokeStyle = '#f0a83a'; g.lineWidth = 9; g.beginPath(); g.moveTo(24, 140); g.lineTo(46, 116); g.stroke();
      g.strokeStyle = '#4a3526'; g.lineWidth = 3; g.fillStyle = '#fffaf0'; g.beginPath(); g.arc(62, 112, 11, 0, 6.3); g.fill(); g.stroke(); g.beginPath(); g.arc(62, 112, 3, 0, 6.3); g.stroke();
      g.lineWidth = 2; g.beginPath(); g.moveTo(128, 26); g.quadraticCurveTo(140, 70, 122, 104); g.stroke(); g.lineWidth = 3; g.fillStyle = '#e8483a'; g.beginPath(); g.arc(122, 112, 9, 0, 6.3); g.fill(); g.stroke(); g.fillStyle = '#fffaf0'; g.beginPath(); g.arc(122, 112, 9, 0, Math.PI); g.fill(); g.stroke();
    } else if (b.type === 'lure') {
      g.lineWidth = 4; g.beginPath(); g.moveTo(80, 14); g.lineTo(80, 36); g.stroke(); g.fillStyle = LURE_COL[b.id] || '#f0c040'; g.beginPath(); g.moveTo(80, 32); g.quadraticCurveTo(116, 74, 80, 106); g.quadraticCurveTo(44, 74, 80, 32); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.arc(70, 64, 7, 0, 6.3); g.fill(); g.beginPath(); g.moveTo(80, 106); g.lineTo(80, 128); g.arc(70, 128, 10, 0, Math.PI * .9); g.stroke();
    } else { g.font = '96px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(b.id === 'fly' ? '🪶' : b.id === 'lantern' ? '🏮' : '🎣', 80, 86); }
    return c.toDataURL();
  }
  /* NNShops.picture(key, big?) -> a picture address for an <img> (made the first time it is asked for, then kept) */
  function picture(key, big) {
    const b = base(key); if (!b) return '';
    if (b.type === 'decor') return window.NNNook && NNNook.thumb ? NNNook.thumb(b.id, !!big) : '';
    if (b.type === 'wear') { const sig = lookSig(); if (sig !== picSig) { picSig = sig; for (const k of [...PIC.keys()]) if (k.indexOf('wear:') === 0) PIC.delete(k); } }
    let u = PIC.get(key); if (u) return u; try { u = b.type === 'wear' ? wearPic(b) : tacklePic(b); } catch (e) { console.error(e); u = ''; }
    if (u) { if (PIC.size > 160) PIC.delete(PIC.keys().next().value); PIC.set(key, u); } return u;
  }
  /* "See it in a room": the piece standing in a corner of a room with your own wallpaper and floor, and you beside it for size */
  function roomPic(key) {
    const b = base(key), A = window.NNDecorArt, d = b && b.row; if (!b || b.type !== 'decor' || !A || ['orn', 'sub', 'back', 'light'].includes(b.kind)) return '';
    stage(); const nook = X.save.nook || {}, grp = new T.Group(), own = [], S = 7, HH = 3.4, tex = (t, rx, ry) => { const c = t.clone(); c.needsUpdate = true; c.wrapS = c.wrapT = T.RepeatWrapping; c.repeat.set(rx, ry); own.push(c); return c; };
    const mesh = (geo, map) => { const mt = new T.MeshLambertMaterial({ map }), m = new T.Mesh(geo, mt); own.push(geo, mt); grp.add(m); return m; };
    let url = '', me = null, m = null;
    try {
      const ft = A.floorTex(b.kind === 'flr' ? b.id : nook.flr || 'r_planks'), wt = A.wallTex(b.kind === 'paper' ? b.id : nook.paper || 'p_wood');
      mesh(new T.PlaneGeometry(S, S), tex(ft, S / 4, S / 4)).rotation.x = -Math.PI / 2;
      mesh(new T.PlaneGeometry(S, HH), tex(wt, S / 4, HH / 4)).position.set(0, HH / 2, -S / 2);
      const lw = mesh(new T.PlaneGeometry(S, HH), tex(wt, S / 4, HH / 4)); lw.position.set(-S / 2, HH / 2, 0); lw.rotation.y = Math.PI / 2;
      /* a wide piece (2.5 steps or more) moves toward the left wall and the camera steps back, so piece and player both stay in the frame */
      const wide = d.w || 1, big = wide >= 2.5 && b.kind !== 'paper' && b.kind !== 'flr', px = big ? Math.max(-S / 2 + wide / 2 + .2, -1.3) : -.5;
      if (b.kind !== 'paper' && b.kind !== 'flr') { m = A.build(b.id); if (m) { if (b.kind === 'wall') m.position.set(px + .1, d.y || 2.3, -S / 2 + .03); else m.position.set(px, 0, -S / 2 + Math.max(1, (d.d || 1) / 2 + .5)); grp.add(m); } }
      me = dummy(X.save.look); const mx = big ? Math.min(S / 2 - .55, px + wide / 2 + .95) : Math.min(2.5, -.5 + wide / 2 + 1.4); me.position.set(mx, 0, -S / 2 + (big ? 2.3 : 1.8)); me.rotation.y = -.35; grp.add(me);
      rs.add(grp); if (big) { const x0 = px - wide / 2, cx = (x0 + mx + 1.5) / 2, k = clamp((mx + 1.5 - x0) / 4.3, 1.1, 1.5); rc.position.set(cx + 2.6 * k, 1.3 + 1.9 * k, -2.1 + 8.2 * k); rc.lookAt(cx, 1.3, -2.1); } else { rc.position.set(2.5, 3.2, 6.1); rc.lookAt(-.1, 1.3, -2.1); } const c = snap(880, 880, 440, 440, 0xe9dcc0); url = c.toDataURL('image/jpeg', .86);
    } catch (e) { console.error('room picture', key, e); }
    rs.remove(grp); if (m) grp.remove(m); if (me) { grp.remove(me); X.A.free(me); } for (const o of own) o.dispose();
    return url;
  }
  /* NNShops.model(key) -> a 3D model to stand in a shop room (furniture: the piece itself; clothes: a plain figure wearing
     the piece; tackle and tank looks: null, show NNShops.picture instead). Give it back with NNShops.freeModel(m). */
  function model(key, look) {
    const b = base(key); if (!b || !T) return null;
    if (b.type === 'decor') { if (ONCE.includes(b.kind) || !window.NNDecorArt) return null; const m = NNDecorArt.build(b.id); if (m) m.userData.shopKey = key; return m; }
    if (b.type === 'wear') { const g = X.A.avatar(X.A.paletteFor('shop-stand', Object.assign({ skin: '#e8d8c0', hair: '#b8a890', shirt: '#f3ead6', overalls: '#cdbfa6', hat: '#f3ead6', hs: 0, hatK: 'none', body: 'overalls', acc: 'none' }, look || {}, { [LOOK_KEY(b.slot)]: b.id }))); if (g.userData.pole) g.userData.pole.visible = false; g.userData.shopKey = key; g.userData.shopFig = 1; return g; }
    return null;
  }
  function freeModel(m) { if (!m) return; if (m.parent) m.parent.remove(m); if (m.userData.shopFig) X.A.free(m); }

  /* pictures are put in one or two at a time, so a long catalogue never holds the game up */
  let picTok = 0;
  function paintPics() {
    const tok = ++picTok, body = $('pBody'); if (!body) return; const list = [...body.querySelectorAll('img[data-spic]')].filter(im => !im.getAttribute('src')); let i = 0;
    const step = () => { if (tok !== picTok || !$('panel').classList.contains('on')) return; const t0 = performance.now();
      while (i < list.length && performance.now() - t0 < 7) { const im = list[i++]; if (!im.isConnected) continue; const u = im.dataset.room ? roomPic(im.dataset.spic) : picture(im.dataset.spic, !!im.dataset.big); if (u) im.src = u; }
      if (i < list.length) setTimeout(step, 34); };
    step();
  }

  /* ================= the screens ================= */
  let nav = null;         // { shop, tab: 'shelf' | 'cat', key, from, scroll, room, done, onClose }
  let trying = null;      // { key, slot, id }: a piece shown on you, not bought
  const tryLook = () => trying ? Object.assign({}, X.save.look, { [LOOK_KEY(trying.slot)]: trying.id }) : null;
  function setTry(b) { trying = b ? { key: b.key, slot: b.slot, id: b.id } : null; X.rebuildMe(tryLook()); }
  const seasonName = s => (X.INFO && X.INFO.seasons && X.INFO.seasons[s]) || ['Spring', 'Summer', 'Autumn', 'Winter'][s];
  const RARE_SAY = ['', '✦ Rare', '✦✦ Very rare', '✦✦✦ Rarest of all'];
  function badges(it, small) {
    const out = []; if (it.fresh) out.push('<i class="sb new">New to you</i>');
    if (it.festival) out.push('<i class="sb fest">🎉 Festival</i>');
    if (it.season) out.push(`<i class="sb season">${small ? '' : 'Seasonal · '}${it.season.map(s => (E().SEASON_ICON[s] || '') + ' ' + seasonName(s)).join(small ? ' ' : ', ')}</i>`);
    if (it.rare) out.push(`<i class="sb rare">${small ? '✦'.repeat(it.rare) + ' Rare' : RARE_SAY[it.rare]}</i>`);
    if (it.set && !small) out.push(`<i class="sb set">Part of the ${esc(it.set)} set</i>`);
    return out.length ? `<span class="shp-badges">${out.join('')}</span>` : '';
  }
  const pic = (key, cls, big, room) => `<span class="shp-pic${cls ? ' ' + cls : ''}"><img data-spic="${esc(key)}"${big ? ' data-big="1"' : ''}${room ? ' data-room="1"' : ''} alt=""></span>`;
  function card(key) {
    const it = item(key); if (!it) return '';
    const st = it.owned ? `<span class="shp-own">✓ ${it.type === 'decor' && !it.once ? 'You have ' + it.owned : 'Yours'}</span>` : `<span class="shp-price${it.meets && X.wallet.canPay(it.price) ? '' : ' short'}">🐚 ${(it.price || 0).toLocaleString()}</span>`;
    return `<button class="shp-card${it.owned ? ' own' : ''}${it.fresh ? ' fresh' : ''}" data-sitem="${esc(key)}">${pic(key)}<b>${esc(it.name)}</b>${st}${badges(it, true)}</button>`;
  }
  const grid = keys => `<div class="shp-grid">${keys.map(card).join('')}</div>`;
  function shelfHTML(shopId) {
    const shop = E().SHOPS[shopId], sf = shelf(shopId), cat = catalogue(shopId); let h = `<div class="shp"><p class="shp-hello"><b>${esc(shop.who)}:</b> ${esc(shop.hello)}</p>`;
    if (shopId === 'workshop' && G.ev && G.ev.festival) h += '<p class="shp-fest">🎉 Festival day: everything here is 20% off.</p>';
    if (sf.rotating.length) {
      const many = sf.groups.filter(g => g.keys.length).length > 1;
      if (sf.seasonal.length) h += `<div class="shp-sec">${E().SEASON_ICON[sf.season] || ''} In season<small>${sf.festival ? 'festival pieces too' : 'while ' + seasonName(sf.season).toLowerCase() + ' lasts'}</small></div>` + grid(sf.seasonal);
      sf.groups.forEach((g, i) => { if (g.keys.length) h += `<div class="shp-sec">${esc(many ? g.name : shop.shelfName)}<small>${i ? '' : 'new pieces tomorrow'}</small></div>` + grid(g.keys); });
    }
    if (sf.staples.length) h += `<div class="shp-sec">${sf.rotating.length ? 'Always here' : esc(shop.shelfName)}</div>` + grid(sf.staples);
    return h + `<button class="btn shp-wide" data-stab="cat">📖 ${esc(shop.who)}\u2019s catalogue · ${cat.owned} of ${cat.total} yours</button></div>`;
  }
  function catHTML(shopId) {
    const shop = E().SHOPS[shopId], cat = catalogue(shopId), kinds = (window.NN_DECORINFO && NN_DECORINFO.kinds) || {};
    const secOf = it => it.type === 'wear' ? (SLOT_NAME[it.slot] || 'Clothes') + 's' : it.type === 'decor' ? kinds[it.kind] || 'Furniture' : TYPE_NAME[it.type] || '';
    let h = `<div class="shp"><div class="shc-head"><b>${cat.owned}</b> of ${cat.total} are yours${cat.seen ? ` · ${cat.seen} more seen` : ''}${cat.unseen ? ` · ${cat.unseen} still to turn up` : ''}</div>
      <div class="shc-bar"><i style="width:${(cat.owned + cat.seen) / Math.max(1, cat.total) * 100}%"></i><i class="own" style="width:${cat.owned / Math.max(1, cat.total) * 100}%"></i></div>
      <p class="shp-note">Everything comes round again in time. A piece in shadow has not been on the shelf while you were here.</p>`;
    let sec = null;
    for (const c of cat.items) { const s = secOf(c); if (s !== sec) { h += (sec == null ? '' : '</div>') + `<div class="shp-sec">${esc(s)}</div><div class="shc-grid">`; sec = s; }
      if (c.state === 'unseen') { h += `<div class="shc-cell unk">${pic(c.key)}<b>? ? ?</b></div>`; continue; }
      const sub = c.state === 'owned' ? '✓ Yours' : c.staple ? 'Always here' : c.onShelf ? 'On the shelf today' : c.season ? c.season.map(n => (E().SEASON_ICON[n] || '') + ' ' + seasonName(n)).join(' ') : 'Comes back in time';
      h += `<button class="shc-cell ${c.state === 'owned' ? 'own' : 'seen'}${c.onShelf && !c.staple && c.state !== 'owned' ? ' here' : ''}" data-sitem="${esc(c.key)}">${pic(c.key)}<b>${esc(c.name)}</b><small>${sub}</small></button>`; }
    return h + (sec == null ? '' : '</div>') + '</div>';
  }
  function itemHTML(key) {
    const it = item(key), b = base(key); if (!it) return '<p>That piece is not in any shop.</p>';
    const live = it.type === 'wear', canRoom = it.type === 'decor' && !['orn', 'sub', 'back', 'light'].includes(it.kind), room = canRoom && nav && nav.room;
    const size = it.type === 'decor' && it.w ? (it.d ? `Takes up ${it.w} × ${it.d} steps of floor.` : `${it.w} step${it.w > 1 ? 's' : ''} wide, for a wall.`) : '';
    let state = '', btns = '';
    if (nav && nav.done) state = '<p class="shi-yours">🎉 It\u2019s yours!</p>';
    else if (it.owned) state = `<p class="shi-have">✓ ${it.type === 'decor' && !it.once ? `You have ${it.owned}.` : 'This is yours.'}</p>`;
    if (it.needs && !it.owned) state += `<span class="need${it.meets ? ' ok' : ''}">Needs ${it.needs}.</span>`;
    if (it.opens && !it.owned && it.type !== 'rod') state += `<p class="shi-opens">Opens: ${esc(it.opens.charAt(0).toLowerCase() + it.opens.slice(1))}</p>`;
    if (it.canBuy) btns += `<button class="btn p shi-buy" data-sbuy ${it.meets && X.wallet.canPay(it.price) ? '' : 'disabled'}>${it.owned ? 'Buy another · ' : 'Buy · '}${X.wallet.label(it.price)}</button>`;
    else if (!it.owned) state += `<p class="shi-later">Not on the shelf today. It comes back in time${it.season ? ', in ' + it.season.map(seasonName).join(' or ').toLowerCase() : ''}.</p>`;
    if (it.owned && it.type === 'wear') btns += `<button class="btn${it.using ? '' : ' p'}" data-suse ${it.using ? 'disabled' : ''}>${it.using ? 'Wearing it' : 'Wear it'}</button>`;
    if (it.owned && it.type === 'rod') btns += `<button class="btn${it.using ? '' : ' p'}" data-suse ${it.using ? 'disabled' : ''}>${it.using ? 'In use' : 'Use this rod'}</button>`;
    if (it.owned && it.type === 'lure') btns += `<button class="btn" data-suse>${it.using ? 'Take it off the line' : 'Put it on the line'}</button>`;
    if (live && !it.owned) btns += `<button class="btn" data-stry>${trying && trying.key === key ? 'Take it off' : 'Try it on'}</button>`;
    if (canRoom) btns += `<button class="btn" data-sroom>${room ? 'See it alone' : 'See it in a room'}</button>`;
    btns += X.wikiBtn ? X.wikiBtn('item', key) : '';
    btns += `<button class="btn" data-sback>${nav && nav.done ? (nav.from ? 'Back to the shelf' : 'Lovely') : it.canBuy ? 'Not now' : nav && nav.from ? 'Back' : 'Close'}</button>`;
    const txt = `<div class="shi-txt"><h3>${esc(it.name)}</h3>${badges(it)}<p class="shi-what">${esc(it.what)}${size ? ' ' + size : ''}</p>${state}<div class="shi-btns">${btns}</div></div>`;
    if (live) return `<div class="shi live"><p class="shi-live">${trying && trying.key === key ? 'This is how it looks on you. Nothing is bought until you say so.' : it.owned ? '' : 'Tap <b>Try it on</b> to see it on you.'}</p>${txt}</div>`;
    return `<div class="shi${room ? ' room' : ''}">${room ? pic(key, 'shi-pic room', false, true) : pic(key, 'shi-pic', true)}${txt}</div>`;
  }
  const render = () => { setTimeout(paintPics, 0); return !nav ? '' : nav.key ? itemHTML(nav.key) : nav.tab === 'cat' ? catHTML(nav.shop) : shelfHTML(nav.shop); };
  function keepScroll(fn) { const b = $('pBody'), top = b ? b.scrollTop : 0; fn(); if (b) b.scrollTop = top; }
  function click(e, rerender) {
    if (!nav) return; const t = e.target.closest('[data-sitem],[data-stab],[data-sbuy],[data-stry],[data-sroom],[data-suse],[data-sback]'); if (!t || t.disabled) return; const ds = t.dataset;
    if (ds.sitem) { X.AU.sfx('ui'); openItem(ds.sitem, { from: nav.tab, scroll: $('pBody').scrollTop }); return; }
    if (ds.stab) { X.AU.sfx('ui'); open(nav.shop, ds.stab); return; }
    if (!nav.key) return; const key = nav.key, b = base(key);
    if (ds.sbuy !== undefined) { if (buy(key, t)) { nav.done = true; keepScroll(rerender); } return; }
    if (ds.stry !== undefined) { X.AU.sfx('pop'); setTry(trying && trying.key === key ? null : b); keepScroll(rerender); return; }
    if (ds.sroom !== undefined) { X.AU.sfx('ui'); nav.room = !nav.room; rerender(); return; }
    if (ds.suse !== undefined) { if (use(key)) keepScroll(rerender); return; }
    if (ds.sback !== undefined) { X.AU.sfx('ui'); back(); }
  }
  function back() {
    const n = nav; if (!n) return; if (trying) setTry(null);
    if (n.key && n.from) { open(n.shop, n.from, n.scroll); return; }
    $('panel').classList.remove('on'); ended();
  }
  function ended() { const n = nav; nav = null; picTok++; if (trying) setTry(null); if (n && typeof n.onClose === 'function') { try { n.onClose(!!n.done); } catch (e) { console.error(e); } } }
  /* today's shelf or the catalogue, as two tabs of one sheet */
  function open(shopId, tab, scroll) {
    const shop = E().SHOPS[shopId]; if (!shop || !X) return false; if (trying) setTry(null);
    const first = !nav || nav.shop !== shopId; nav = { shop: shopId, tab: tab === 'cat' ? 'cat' : 'shelf' }; if (first || tab !== 'cat') visit(shopId);
    X.openPanel(shop.name, [['shelf', 'Today'], ['cat', 'Catalogue']], nav.tab, t => { if (nav && !nav.key) nav.tab = t === 'cat' ? 'cat' : 'shelf'; return render(); }, click);
    $('panel').classList.add('shop'); X.cur.shop = shopId; if (scroll) $('pBody').scrollTop = scroll; return true;
  }
  /* NNShops.openItem(key, { from, onClose }): one piece, large. Clothes open as a live try-on (you, close up, wearing it).
     from: 'shelf' | 'cat' = go back there afterwards; anything else (a shop room, say) = just close. onClose(bought). */
  function openItem(key, o) {
    const b = X && base(key); if (!b) return false; o = o || {}; const shop = E().SHOPS[b.shop];
    if (!owned(key) && !seen().has(key) && !shelf(b.shop).keys.includes(key)) return false;   // a piece you have never seen stays a surprise
    nav = { shop: b.shop, tab: o.from === 'cat' ? 'cat' : 'shelf', key, from: o.from === 'shelf' || o.from === 'cat' ? o.from : null, scroll: o.scroll || 0, room: false, done: false, onClose: o.onClose };
    if (!seen().has(key) && shelf(b.shop).keys.includes(key)) { seenList().push(key); seenSet = null; X.writeSave(); }
    if (b.type === 'wear' && !owned(key)) setTry(b); else if (trying) setTry(null);
    X.openPanel(shop ? shop.name : 'Shop', null, 'shopitem', render, click);
    $('panel').classList.add('shop', 'shopitem'); X.cur.shop = b.shop; X.cur.look = b.type === 'wear'; return true;
  }
  const openShelf = shopId => open(shopId, 'shelf'), openCatalogue = shopId => open(shopId, 'cat');

  /* ================= the keepers ================= */
  /* At the door a keeper asks you in; at the counter inside they offer the whole list and the catalogue. Both go through
     buildings.js (NNBuildings.setTalk): the keeper inside is the same islander, with greeter.inside set. */
  function talkOf(shopId) {
    return n => {
      if (!X.welcomed()) return null; const B = window.NNBuildings, nw = news().find(r => r.shop === shopId);
      if (!(n && n.inside) && B && B.canEnter && B.canEnter(E().SHOPS[shopId].keeper)) return { buttons: [{ t: nw ? `Go inside (${nw.n} new)` : 'Go inside', p: true, go: () => B.goIn(E().SHOPS[shopId].keeper) }] };
      return { buttons: [{ t: shopId === 'tackle' ? 'See the whole wall' : 'See everything today', p: shopId !== 'workshop', go: () => openShelf(shopId) }, { t: 'Catalogue', go: () => openCatalogue(shopId) }] };
    };
  }

  /* ================= the shop rooms =================
     Three walk-in rooms on the room system (BUILD_API.md, "Rooms"): 'shop:tackle', 'shop:tailor', 'shop:workshop'.
     How they stay cheap: a room's shell and dressing are built once (a floor, one mesh of walls, one merged mesh of
     dressing, one of glowing things). What is for sale is set out afresh every time you walk in and cleared when you
     leave: clothes are baked from the game's own avatar into ONE mesh per stand, furniture is the real model from
     NNDecorArt with all pieces merged per material, every price card is a quad on ONE painted sheet. A fixed camera,
     so nothing needs the "walls dissolve" pass. Per frame: the keeper turns to you, the nearest piece is found among a
     few dozen points, and at most a few milliseconds of setting-out jobs run while the room fills. */
  const PI = Math.PI, RID = id => 'shop:' + id, ROOMS = {};
  let RT = null;
  function tools() {
    if (RT) return RT; const cc = {}, col = h => cc[h] || (cc[h] = new T.Color(h));
    const _p = new T.Vector3(), _q = new T.Quaternion(), _e = new T.Euler(), _s = new T.Vector3();
    const M = (x, y, z, o) => { o = o || {}; return new T.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ')), _s.set(o.sx || o.s || 1, o.sy || o.s || 1, o.sz || o.s || 1)); };
    /* list of { geo, m: Matrix4 or null, c: Color or null (null keeps the geometry's own colours) } -> one geometry */
    function merge(list) {
      let n = 0; const gs = list.map(p => { const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone(); if (p.m) g.applyMatrix4(p.m); n += g.attributes.position.count; return g; });
      const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), cl = new Float32Array(n * 3); let o = 0;
      gs.forEach((g, i) => { const A = g.attributes, k = A.position.count, c = list[i].c; pos.set(A.position.array.subarray(0, k * 3), o * 3); if (A.normal) nor.set(A.normal.array.subarray(0, k * 3), o * 3); if (A.uv) uv.set(A.uv.array.subarray(0, k * 2), o * 2);
        if (c) for (let j = 0; j < k; j++) { cl[(o + j) * 3] = c.r; cl[(o + j) * 3 + 1] = c.g; cl[(o + j) * 3 + 2] = c.b; }
        else if (A.color) for (let j = 0; j < k; j++) { cl[(o + j) * 3] = A.color.getX(j); cl[(o + j) * 3 + 1] = A.color.getY(j); cl[(o + j) * 3 + 2] = A.color.getZ(j); }
        else cl.fill(1, o * 3, (o + k) * 3);
        o += k; g.dispose(); });
      const out = new T.BufferGeometry(); out.setAttribute('position', new T.BufferAttribute(pos, 3)); out.setAttribute('normal', new T.BufferAttribute(nor, 3)); out.setAttribute('uv', new T.BufferAttribute(uv, 2)); out.setAttribute('color', new T.BufferAttribute(cl, 3)); return out;
    }
    const kit = () => { const ps = [], add = (geo, c, x, y, z, o) => { ps.push({ geo, m: M(x, y, z, o), c: c ? col(c) : null }); return add; }; add.ps = ps; add.geo = () => merge(ps); return add; };
    const ctex = (w, h, paint, rep) => { const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = T.RepeatWrapping; return t; };
    RT = { col, M, merge, kit, ctex,
      Bx: (w, h, d) => new T.BoxGeometry(w, h, d), Cy: (a, b, h, n) => new T.CylinderGeometry(a, b, h, n || 10, 1), Sp: (r, a, b) => new T.SphereGeometry(r, a || 10, b || 7), Co: (r, h, n) => new T.ConeGeometry(r, h, n || 8), To: (r, t, n, arc) => new T.TorusGeometry(r, t, 5, n || 12, arc || PI * 2),
      lamV: new T.MeshLambertMaterial({ vertexColors: true }), lamD: new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), basV: new T.MeshBasicMaterial({ vertexColors: true }) };
    return RT;
  }
  /* painted boards: n boards across a square, along x (vert = false) or along y */
  const boards = (base, line, n, vert) => (g, s) => { g.fillStyle = base; g.fillRect(0, 0, s, s); const w = s / n;
    for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.04)'; if (vert) g.fillRect(i * w, 0, w, s); else g.fillRect(0, i * w, s, w);
      for (let k = 0; k < 6; k++) { const a = ((i * 37 + k * 71) % 97) / 97, b = ((i * 53 + k * 29) % 89) / 89; g.fillStyle = k % 2 ? 'rgba(70,35,10,.08)' : 'rgba(255,240,210,.09)'; if (vert) g.fillRect(i * w + 3 + a * (w - 8), b * s, 1.5, 30); else g.fillRect(b * s, i * w + 3 + a * (w - 8), 30, 1.5); }
      g.fillStyle = line; if (vert) { g.fillRect(i * w, 0, 2, s); g.fillRect(i * w, ((i * 61) % 83) / 83 * s, w, 2); } else { g.fillRect(0, i * w, s, 2); g.fillRect(((i * 61) % 83) / 83 * s, i * w, 2, w); } } };
  /* a window's view: sky for the time of day, then whatever the shop looks out on */
  const SKIES = { morning: ['#8fd0f0', '#ffe2b8'], day: ['#6cc0f0', '#d4eefa'], evening: ['#f08a5a', '#ffd9a0'], night: ['#101a3a', '#2c3c6c'] };
  function paintView(g, w, h, part, what) {
    const s = SKIES[part] || SKIES.day, night = part === 'night', r = g.createLinearGradient(0, 0, 0, h); r.addColorStop(0, s[0]); r.addColorStop(1, s[1]); g.fillStyle = r; g.fillRect(0, 0, w, h);
    if (night) { g.fillStyle = '#fff'; for (let i = 0; i < 26; i++) g.fillRect(((i * 61) % 97) / 97 * w, ((i * 37) % 53) / 53 * h * .55, 1.6, 1.6); g.fillStyle = '#fff6d0'; g.beginPath(); g.arc(w * .8, h * .22, 9, 0, 7); g.fill(); }
    else { g.fillStyle = 'rgba(255,255,255,.85)'; for (const [x, y, q] of [[.2, .2, 1], [.62, .14, .8], [.85, .3, .6]]) { g.beginPath(); g.ellipse(w * x, h * y, 26 * q, 8 * q, 0, 0, 7); g.ellipse(w * x + 14 * q, h * y - 6 * q, 14 * q, 8 * q, 0, 0, 7); g.fill(); } }
    if (what === 'harbour') {
      g.fillStyle = night ? '#16244a' : part === 'evening' ? '#5a7ab0' : '#3f8fc8'; g.fillRect(0, h * .56, w, h * .44); g.fillStyle = 'rgba(255,255,255,.3)'; for (let i = 0; i < 16; i++) g.fillRect(((i * 43) % 89) / 89 * w, h * (.6 + ((i * 29) % 37) / 37 * .36), 12 + (i % 3) * 6, 1.5);
      g.fillStyle = night ? '#1a2a1e' : '#5a9a5a'; g.beginPath(); g.ellipse(w * .86, h * .58, 60, 12, 0, 0, 7); g.fill();
      g.fillStyle = '#fff6e4'; g.fillRect(w * .84, h * .3, 9, h * .27); g.fillStyle = '#e8483a'; g.fillRect(w * .84, h * .38, 9, 6); g.fillRect(w * .835, h * .27, 11, 5); if (night) { g.fillStyle = 'rgba(255,240,160,.8)'; g.beginPath(); g.arc(w * .857, h * .285, 7, 0, 7); g.fill(); }
      g.fillStyle = '#8a6240'; g.fillRect(0, h * .7, w * .42, 7); for (let i = 0; i < 5; i++) g.fillRect(8 + i * 24, h * .7, 5, h * .22);
      g.fillStyle = '#c8443a'; g.beginPath(); g.moveTo(w * .5, h * .7); g.lineTo(w * .68, h * .7); g.lineTo(w * .65, h * .77); g.lineTo(w * .53, h * .77); g.fill(); g.fillStyle = '#fff6e4'; g.beginPath(); g.moveTo(w * .59, h * .4); g.lineTo(w * .59, h * .68); g.lineTo(w * .68, h * .68); g.fill(); g.fillRect(w * .585, h * .38, 2, h * .32);
    } else if (what === 'street') {
      const cs = night ? ['#2a2a44', '#33304a', '#262a40'] : ['#f2c8da', '#c4e2ec', '#f8e6c8']; for (let i = 0; i < 3; i++) { const x = w * (.04 + i * .34), bw = w * .28, by = h * (.5 + (i % 2) * .08); g.fillStyle = cs[i]; g.fillRect(x, by, bw, h); g.fillStyle = night ? '#3a2a3a' : ['#8a5ab8', '#3f6fb0', '#a8583a'][i]; g.beginPath(); g.moveTo(x - 6, by); g.lineTo(x + bw / 2, by - 26); g.lineTo(x + bw + 6, by); g.fill(); g.fillStyle = night ? '#ffd98a' : '#fffbe8'; g.fillRect(x + bw * .3, by + 14, 14, 16); }
    } else { g.fillStyle = night ? '#16261c' : '#4a8a4a'; for (let i = 0; i < 7; i++) { g.beginPath(); g.arc(w * (i / 6), h * 1.02, 34 + (i % 3) * 12, 0, 7); g.fill(); } g.fillStyle = night ? '#1e3226' : '#6ab06a'; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(w * (i / 5 + .08), h * 1.1, 30, 0, 7); g.fill(); } }
  }

  /* ---------- what was bought today (a once-only piece is then a "sold, thank you" card until the shelf changes) ---------- */
  let soldDay = -1, sold = new Set();
  const soldKey = () => 'nibblenook-sold-' + ((G && G.me && G.me.id) || 'me');
  function soldToday() { const d = todayIdx(); if (soldDay !== d) { soldDay = d; sold = new Set(); try { const o = JSON.parse(localStorage.getItem(soldKey()) || 'null'); if (o && o.day === d && Array.isArray(o.keys)) sold = new Set(o.keys); } catch (e) {} } return sold; }
  function markSold(key) { const s = soldToday(); if (s.has(key)) return; s.add(key); try { localStorage.setItem(soldKey(), JSON.stringify({ day: soldDay, keys: [...s] })); } catch (e) {} }
  /* 'sold' (bought today, can only be owned once), 'yours' (owned from before), or 'price' */
  const stateOf = it => it.owned && (it.type !== 'decor' || it.once) ? (soldToday().has(it.key) ? 'sold' : 'yours') : 'price';

  /* ---------- the painted sheet of price cards: one texture, one mesh ---------- */
  const TG = { W: 1024, H: 512, cw: 204, ch: 64, cols: 5, max: 40 };
  const FONT = '"Fredoka", "Trebuchet MS", sans-serif';
  function paintTag(g, x, y, w, h, tg) {
    const st = tg.st, it = tg.it, sm = tg.small; g.clearRect(x, y, w, h);
    const fill = st === 'yours' ? '#e2f2cc' : st === 'more' ? '#f3ead4' : st === 'sold' ? '#fff0dc' : '#fffaf0', edge = st === 'yours' ? '#3f7a3a' : st === 'more' ? '#b8a48a' : st === 'sold' ? '#c8502e' : '#4a3526';
    g.fillStyle = fill; g.strokeStyle = edge; g.lineWidth = 5; g.beginPath(); g.roundRect(x + 5, y + 5, w - 10, h - 10, 14); g.fill(); if (st === 'more') g.setLineDash([9, 7]); g.stroke(); g.setLineDash([]);
    g.textAlign = 'center'; g.textBaseline = 'middle'; const cx = x + w / 2, cy = y + h / 2 + 2;
    if (st === 'more') { g.fillStyle = '#8a7458'; g.font = `600 25px ${FONT}`; g.fillText('More tomorrow', cx, cy); return; }
    if (st === 'sold') { g.fillStyle = '#c8502e'; g.font = `700 ${sm ? 34 : 25}px ${FONT}`; if (sm) g.fillText('Sold', cx, cy); else { g.font = `700 30px ${FONT}`; g.fillText('Sold', cx, cy - 10); g.font = `600 19px ${FONT}`; g.fillText('thank you!', cx, cy + 15); } return; }
    if (st === 'yours') { g.fillStyle = '#2f6a2a'; g.font = `700 34px ${FONT}`; g.fillText('\u2713 Yours', cx, cy); return; }
    const lock = it && !it.meets, mark = it ? (it.rare ? '\u2726' : it.festival ? '\ud83c\udf89' : it.season ? (E().SEASON_ICON[it.season[0]] || '') : '') : '', have = it && it.owned ? '\u00d7' + it.owned : '';
    g.font = `700 ${sm ? 38 : 35}px ${FONT}`; g.fillStyle = lock ? '#a08a70' : '#4a3526'; const txt = (lock ? '\ud83d\udd12 ' : '\ud83d\udc1a ') + ((it && it.price) || 0).toLocaleString(); g.fillText(txt, cx - (mark && !sm ? 12 : 0) - (have && !sm ? 14 : 0), cy);
    if (!sm) { let rx = x + w - 14; g.textAlign = 'right'; if (mark) { g.font = `700 24px ${FONT}`; g.fillStyle = '#a0508a'; g.fillText(mark, rx, cy); rx -= 30; } if (have) { g.font = `700 22px ${FONT}`; g.fillStyle = '#2f6a2a'; g.fillText(have, rx, cy + 1); } }
    if (it && it.fresh) { g.fillStyle = '#e8584a'; g.beginPath(); g.arc(x + 17, y + 17, 11, 0, 7); g.fill(); g.strokeStyle = '#fffaf0'; g.lineWidth = 3; g.stroke(); }
  }
  function tagSheet() {
    const cv = document.createElement('canvas'); cv.width = TG.W; cv.height = TG.H; const g = cv.getContext('2d'), tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
    const mesh = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ map: tex, alphaTest: .5, side: T.DoubleSide })); mesh.visible = false; mesh.frustumCulled = false;
    return { mesh, tex, set(tags) { const t = tools(), list = [], up = innerHeight > innerWidth ? 1.3 : 1; g.clearRect(0, 0, TG.W, TG.H);   /* on an upright phone price tags are drawn a third larger, and the small ones along a cabinet or table front (us, uy) twice as wide in two staggered rows */
      tags.slice(0, TG.max).forEach((tg, i) => { const cx = (i % TG.cols) * TG.cw, cy = Math.floor(i / TG.cols) * TG.ch; paintTag(g, cx, cy, TG.cw, TG.ch, tg); const s = up > 1 && tg.us ? tg.us : (tg.s || 1) * (tg.it && !tg.small && tg.st !== 'sold' ? up : 1), ty = up > 1 && tg.uy != null ? tg.uy : tg.y, geo = new T.PlaneGeometry(s, s * TG.ch / TG.cw), u = geo.attributes.uv;
        for (let k = 0; k < u.count; k++) u.setXY(k, (cx + u.getX(k) * TG.cw) / TG.W, 1 - (cy + (1 - u.getY(k)) * TG.ch) / TG.H); list.push({ geo, m: t.M(tg.x, ty, tg.z, { rx: tg.rx || 0, ry: tg.ry || 0 }), c: null }); });
      mesh.geometry.dispose(); mesh.geometry = list.length ? t.merge(list) : new T.BufferGeometry(); mesh.visible = !!list.length; tex.needsUpdate = true; } };
  }
  /* pictures for things with no model (lures, a kit nobody has drawn): a second small sheet, filled as the pictures load */
  function picSheet() {
    const N = 4, C = 128, cv = document.createElement('canvas'); cv.width = cv.height = N * C; const g = cv.getContext('2d'), tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; let tok = 0;
    const mesh = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ map: tex, alphaTest: .4, side: T.DoubleSide })); mesh.visible = false; mesh.frustumCulled = false;
    return { mesh, tex, set(pics) { const t = tools(), list = [], my = ++tok; g.clearRect(0, 0, N * C, N * C);
      pics.slice(0, N * N).forEach((p, i) => { const cx = (i % N) * C, cy = Math.floor(i / N) * C, geo = new T.PlaneGeometry(p.s, p.s), u = geo.attributes.uv; for (let k = 0; k < u.count; k++) u.setXY(k, (cx + u.getX(k) * C) / (N * C), 1 - (cy + (1 - u.getY(k)) * C) / (N * C));
        list.push({ geo, m: t.M(p.x, p.y, p.z, { rx: p.rx || 0 }), c: null }); let url = ''; try { url = picture(p.key); } catch (e) {} if (!url) return;
        const im = new Image(); im.onload = () => { if (my !== tok) return; g.drawImage(im, cx + 6, cy + 6, C - 12, C - 12); tex.needsUpdate = true; }; im.src = url; });
      mesh.geometry.dispose(); mesh.geometry = list.length ? t.merge(list) : new T.BufferGeometry(); mesh.visible = !!list.length; tex.needsUpdate = true; } };
  }

  /* ---------- the little card at the bottom of the screen: what you are standing by, and what it costs ---------- */
  let cardEl = null, cardSig = '';
  function card(html, sig) { if (sig === cardSig) return; cardSig = sig; if (!cardEl) { cardEl = document.createElement('div'); cardEl.id = 'shopCard'; document.body.appendChild(cardEl); } cardEl.innerHTML = html || ''; cardEl.classList.toggle('on', !!html); }
  function cardOf(p) {
    if (p.key) { const it = item(p.key); if (!it) return ''; const st = stateOf(it);
      const right = st === 'price' ? `<span class="sc-price${it.meets && X.wallet.canPay(it.price) ? '' : ' short'}">🐚 ${(it.price || 0).toLocaleString()}</span>${it.owned ? `<i class="sc-own">you have ${it.owned}</i>` : ''}` : `<i class="sc-own">✓ ${st === 'sold' ? 'Sold to you today' : 'Yours'}</i>`;
      const note = it.needs && !it.meets ? `Needs ${it.needs}.` : it.fresh ? 'New to you today' : it.festival ? 'Festival piece' : it.season ? 'In season' : it.rare ? 'A rare piece' : '';
      return `<b>${esc(it.name)}</b>${right}${note ? `<small>${note}</small>` : ''}`; }
    return p.card ? p.card() : '';
  }

  /* ---------- one shop room ---------- */
  function shell(shopId, c) {
    const t = tools(), { Bx } = t, scene = new T.Scene(); scene.background = new T.Color(c.bg || '#1c130d');
    scene.add(new T.HemisphereLight(c.sky || '#fff2dc', c.gnd || '#8a6a50', 2.3)); const sun = new T.DirectionalLight('#fff4e0', 1.4); sun.position.set(-5, 12, 9); scene.add(sun);
    const w = c.w, d = c.d, h = c.h, x0 = -w / 2, x1 = w / 2, z0 = -d / 2, z1 = d / 2, shop = E().SHOPS[shopId] || c.shop;
    c.floor.repeat.set(w / c.fr, d / c.fr); const floor = new T.Mesh(new T.PlaneGeometry(w, d), new T.MeshLambertMaterial({ map: c.floor })); floor.rotation.x = -PI / 2; scene.add(floor);
    const wk = t.kit(), wp = (len, y0, y1, x, z, ry) => { const g = new T.PlaneGeometry(len, y1 - y0), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * len / c.wr, (y0 + u.getY(i) * (y1 - y0)) / c.wr); wk(g, null, x, (y0 + y1) / 2, z, { ry }); };
    if (c.hole) { const o = c.hole; wp(o.x0 - x0, 0, h, (x0 + o.x0) / 2, z0, 0); wp(x1 - o.x1, 0, h, (x1 + o.x1) / 2, z0, 0); wp(o.x1 - o.x0, o.y1, h, (o.x0 + o.x1) / 2, z0, 0); if (o.y0 > 0) wp(o.x1 - o.x0, 0, o.y0, (o.x0 + o.x1) / 2, z0, 0); } else wp(w, 0, h, 0, z0, 0);
    wp(d, 0, h, x0, 0, PI / 2); wp(d, 0, h, x1, 0, -PI / 2);
    scene.add(new T.Mesh(wk.geo(), new T.MeshLambertMaterial({ map: c.wall, vertexColors: true })));
    const A = t.kit(), GL = t.kit(), fixed = [], pts = [];
    const R = { scene, faded: true, kind: 'shop', shop: shopId, w, d, h, x0, x1, z0, z1, colliders: fixed, fixed, pts, S: null, near: null, checkAt: 0, sig: '',
      bounds: { x0: x0 + .5, x1: x1 - .5, z0: z0 + .5, z1: z1 - .35 }, spawn: { x: 0, z: z1 - 1.9, ry: PI }, exit: { x: 0, z: z1 - .55, r: 1.25 }, pitch: .6, camMax: 30 };
    const box = (x, z, hw, hd) => fixed.push({ x0: x - hw, x1: x + hw, z0: z - hd, z1: z + hd });
    /* skirting, a rail along the wall tops, the cut edge of the floor, the mat by the way out */
    A(Bx(w, .26, .1), c.trim, 0, .13, z0 + .05)(Bx(.1, .26, d), c.trim, x0 + .05, .13, 0)(Bx(.1, .26, d), c.trim, x1 - .05, .13, 0);
    A(Bx(w + .5, .22, .26), c.beam, 0, h + .11, z0)(Bx(.26, .22, d + .26), c.beam, x0, h + .11, 0)(Bx(.26, .22, d + .26), c.beam, x1, h + .11, 0);
    A(Bx(w + .56, .7, .3), c.beam, 0, -.36, z1 + .15); for (const sx of [-1, 1]) A(Bx(.3, h + .92, .3), c.beam, sx * (w / 2 + .13), h / 2 - .24, z1 + .15);
    A(Bx(2.3, .05, 1.2), c.mat || '#c8443a', 0, .025, z1 - .62)(Bx(1.9, .06, .8), c.mat2 || '#f6e6b4', 0, .03, z1 - .62);
    /* a standing board by the door: "everything today" */
    const sx = c.sign[0], sz = c.sign[1]; for (const s of [-1, 1]) A(Bx(.9, 1.25, .06), '#6a4a2a', sx, .62, sz + s * .2, { rx: s * -.3 })(Bx(.74, 1.0, .03), '#2f4a3a', sx, .66, sz + s * .235, { rx: s * -.3 });
    for (let i = 0; i < 4; i++) A(Bx(.5 - (i % 2) * .14, .05, .02), '#fffaf0', sx - (i % 2) * .06, .96 - i * .17, sz + .178 + i * .0527, { rx: -.3 });
    box(sx, sz, .5, .4);
    const lb = (text, x, y, z, o) => { const l = X.A.label(text, Object.assign({ h: .42, bg: '#f6e6b4', fg: '#4a3526', border: '#4a3526' }, o || {})); l.position.set(x, y, z); scene.add(l); return l; };
    lb(c.signName || (shopId === 'tackle' ? 'The whole wall' : 'Everything today'), sx, 1.62, sz, { h: .3 });
    pts.push({ x: sx, z: sz + .5, r: 1.2, label: 'Read', tap: [sx, .9, sz], go: () => { X.AU.sfx('ui'); if (c.signGo) c.signGo(); else openShelf(shopId); },
      card: c.signCard || (() => `<b>${shopId === 'tackle' ? 'Everything on the wall' : 'Everything on show today'}</b><small>${R.S && R.S.more ? `with ${R.S.more} more piece${R.S.more > 1 ? 's' : ''} than there was room to set out` : 'the whole list, with prices'}</small>`) });
    /* the keeper at the counter, and the catalogue beside them */
    const B = window.NNBuildings, kp = c.keeper, kg = c.keeperModel ? c.keeperModel() : B && B.keeper ? B.keeper(shop.keeper) : null;
    if (kg) { kg.position.set(kp[0], 0, kp[1]); scene.add(kg); const tag = X.A.label(shop.who, { h: .36 }); tag.position.y = kg.userData.top || c.keeperTop || 2; kg.add(tag); R.kg = kg; fixed.push({ x0: kp[0] - .5, x1: kp[0] + .5, z0: kp[1] - .5, z1: kp[1] + .5 });
      pts.push({ x: kp[0], z: kp[2], r: 1.35, label: 'Talk', tap: [kp[0], 1.3, kp[1]], tr: 60, go: () => { if (c.keeperTalk) c.keeperTalk(kg, scene); else B.talkInside(shop.keeper, kg, scene); } }); }
    const bk = c.book; if (bk) { A(Bx(.36, .05, .5), '#c8443a', bk[0] - .18, bk[1] + .03, bk[2], { rz: .14 })(Bx(.36, .05, .5), '#c8443a', bk[0] + .18, bk[1] + .03, bk[2], { rz: -.14 })(Bx(.31, .04, .44), '#fffaf0', bk[0] - .17, bk[1] + .07, bk[2], { rz: .14 })(Bx(.31, .04, .44), '#fffaf0', bk[0] + .17, bk[1] + .07, bk[2], { rz: -.14 })(Bx(.05, .02, .3), '#f0c040', bk[0] + .02, bk[1] + .06, bk[2] + .1);
    lb('Catalogue', bk[0], bk[1] + .58, bk[2], { h: .3 });
    pts.push({ x: bk[0], z: bk[3], r: 1.0, label: 'Open', tap: [bk[0], bk[1] + .1, bk[2]], go: () => { X.AU.sfx('ui'); openCatalogue(shopId); },
      card: () => { const ct = catalogue(shopId); return `<b>${esc(shop.who)}\u2019s catalogue</b><small>${ct.owned} of ${ct.total} yours \u00b7 everything this shop ever sells</small>`; } }); }
    const extra = c.dress(A, GL, R, t, box, lb) || {};
    scene.add(new T.Mesh(A.geo(), t.lamV)); if (GL.ps.length) { const gm = new T.Mesh(GL.geo(), t.basV); scene.add(gm); R.glow = gm; }
    /* the window's view follows the island's time of day */
    let part = null; const views = extra.views || [];
    const sky = () => { const cl = G.clock || {}, p = (X.PARTS && X.PARTS[cl.part]) || cl.part || 'day'; if (p === part) return; part = p; for (const v of views) { paintView(v.g, v.cv.width, v.cv.height, p, v.what); v.tex.needsUpdate = true; } sun.intensity = p === 'night' ? .9 : 1.4; };
    R.view = (x, y, z, ww, hh, what, ry) => { const cv = document.createElement('canvas'); cv.width = 256; cv.height = Math.round(256 * hh / ww); const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; const m = new T.Mesh(new T.PlaneGeometry(ww, hh), new T.MeshBasicMaterial({ map: tex })); m.position.set(x, y, z); if (ry) m.rotation.y = ry; scene.add(m); views.push({ cv, g: cv.getContext('2d'), tex, what }); };
    (extra.windows || []).forEach(v => R.view(...v));
    R.outTag = X.A.label('Way out \u25bc', { h: .34 }); scene.add(R.outTag);
    R.tags = tagSheet(); scene.add(R.tags.mesh); R.tags.mesh.renderOrder = 4;
    const q = {};
    /* An upright phone (retuned in the nineteenth pass: the owner found the close keyhole view much too tight). The camera
       stands far enough back to show c.see metres of the room's width (most of a small shop, well over half of the Workshop),
       so the whole depth of the room is in the picture with room to spare; the room sits in the upper middle of the screen,
       above the thumbs, and the view slides across the width as you walk. Turning, tilting and zooming in or out from here
       are the game's shared look controls (game.js G.lk), which ride on top of this shot. */
    const UP = { top: h + .22, lipY: -.7, lipZ: z1 + .3, ty: 1.1 };
    const camUp = () => { const ta = Math.tan(X.cam.fov * PI / 360), ih = innerHeight, asp = innerWidth / ih, p = c.pu, sp = Math.sin(p), cp = Math.cos(p);
      const kt = 1 / Math.tan(p - Math.atan((1 - 2 * Math.min(.08, 38 / ih)) * ta)), kb = 1 / Math.tan(p + Math.atan((1 - 2 * Math.min(.05, 40 / ih)) * ta));
      const dFit = ((UP.lipZ - z0 + UP.top * kt - UP.lipY * kb) / (kt - kb) - UP.ty) / sp, dd = Math.max(dFit * c.near, Math.max(c.see || 0, Math.min(w * .8, 13)) / (2 * ta * asp)), hc = UP.ty + sp * dd, back = cp * dd;
      const tzMax = UP.lipZ + (hc - UP.lipY) * kb - back, tzTop = z0 + (hc - UP.top) * kt - back, tzMin = Math.min(tzMax, tzTop), half = ta * dd * asp, lim = Math.max(0, w / 2 + .45 - half);
      q.yaw = 0; q.pitch = p; q.d = dd; q.tx = clamp(G.px, -lim, lim); q.ty = UP.ty; q.tz = tzTop > tzMax ? tzMax + (tzTop - tzMax) * .36 : clamp(G.pz - c.lead, tzMin, tzMax);   /* the whole depth fits: the room rests above the middle of the screen */
      /* the way out stays in sight: when the door has slid off the bottom of the screen its label waits at the bottom edge, and when it is off to one side an arrow points that way */
      const tg = R.outTag; if (tg && R.exit) { const zc = q.tz + back, zv = zc - (hc - .3) / Math.tan(p + Math.atan((1 - 2 * Math.min(.3, 150 / ih)) * ta)), hw = Math.max(.4, ta * asp * Math.hypot(hc, zc - zv) - 1.25);
        const hz = R.exit.z + 1.1, dx = R.exit.x - q.tx, side = dx < -hw - 1.6 ? -1 : dx > hw + 1.6 ? 1 : 0, low = q.tz > tzMax - .9, tz2 = low && !side ? hz : Math.min(hz - (side ? 1.5 : 0), zv), tx2 = clamp(R.exit.x, q.tx - hw, q.tx + hw);
        if (side && !R.outSide) { R.outSide = [X.A.label('\u25c0 Way out', { h: .34 }), X.A.label('Way out \u25b6', { h: .34 })]; for (const l of R.outSide) { l.position.y = tg.position.y; l.visible = false; scene.add(l); } }
        const use = side ? R.outSide[side < 0 ? 0 : 1] : tg, k = R.outUse === use ? .25 : 1; R.outUse = use; R.outHome = hz; tg.visible = use === tg; if (R.outSide) { R.outSide[0].visible = use === R.outSide[0]; R.outSide[1].visible = use === R.outSide[1]; }
        use.position.x += (tx2 - use.position.x) * k; use.position.z += (tz2 - use.position.z) * k; }
      return q; };
    R.cam = port => { if (port) return camUp(); if (R.outUse) { const tg = R.outTag; tg.position.x = R.exit.x; tg.position.z = R.outHome; tg.visible = true; if (R.outSide) R.outSide[0].visible = R.outSide[1].visible = false; R.outUse = null; }
      const fov = X.cam.fov * PI / 360, dd = c.dl, half = Math.tan(fov) * dd * (innerWidth / innerHeight), lim = Math.max(0, w / 2 + .8 - half);
      q.yaw = 0; q.pitch = c.pl; q.d = dd; q.tx = clamp(G.px, -lim, lim); q.ty = 1.1; q.tz = clamp(c.tz + G.pz * .6, z0 * .6, z1 * .6); return q; };
    const all = () => R.S ? pts.concat(R.S.pts) : pts;
    const nearest = (px, pz) => { let best = null, bd = 1e9; for (const p of all()) { const dd = Math.hypot(px - p.x, pz - p.z); if (dd < p.r && dd - (p.pri || 0) < bd) { bd = dd - (p.pri || 0); best = p; } } return best; };
    R.interact = (px, pz) => { const p = nearest(px, pz); return p ? { label: p.label, go: p.go } : null; };
    R.pick = (cx, cy) => { const v = R._v || (R._v = new T.Vector3()); let best = null, bd = 1e9; for (const p of all()) { if (!p.tap) continue; v.set(p.tap[0], p.tap[1], p.tap[2]).project(X.cam); if (v.z > 1) continue; const dd = Math.hypot((v.x * .5 + .5) * innerWidth - cx, (-v.y * .5 + .5) * innerHeight - cy); if (dd < (p.tr || 46) && dd < bd) { bd = dd; best = p; } } return best; };
    R.update = (dt, tt) => {
      const S = R.S; if (S && S.jobs.length) { const t0 = performance.now(); while (S.jobs.length && performance.now() - t0 < 5) { try { S.jobs.shift()(); } catch (e) { console.error(e); if (window.NNSafe) NNSafe.errors.push('shop room: ' + e); } } }
      if (kg) { const dx = G.px - kg.position.x, dz = G.pz - kg.position.z, want = Math.hypot(dx, dz) < 7 ? Math.atan2(dx, dz) : 0; let a = want - kg.rotation.y; a = Math.atan2(Math.sin(a), Math.cos(a)); kg.rotation.y += a * Math.min(1, dt * 4); X.A.animateNPC(kg, tt, false); }
      sky(); if (extra.tick) extra.tick(dt, tt);
      if (R.S && R.tagPort !== (innerHeight > innerWidth)) { R.tagPort = innerHeight > innerWidth; R.tags.set(R.S.tags); }
      if (X.uiOpen()) card('', ''); else { const p = nearest(G.px, G.pz); if (p !== R.near || !cardSig) { R.near = p; const html = p ? cardOf(p) : ''; card(html, html); } }
      if (tt > R.checkAt) { R.checkAt = tt + 12; const sg = roomSig(shopId); if (sg !== R.sig) { const day = R.day != null && R.day !== todayIdx(); restock(R); if (day) X.toast('A new day: the shop has been set out afresh.', 3200); } }
    };
    R.onEnter = () => { part = null; restock(R); const S = R.S, t0 = performance.now(); while (S.jobs.length && performance.now() - t0 < 40) { try { S.jobs.shift()(); } catch (e) { console.error(e); } } R.near = null; cardSig = ''; if (extra.enter) extra.enter(); };
    R.onLeave = () => { clearStock(R); card('', ''); if (extra.leave) extra.leave(); };
    R.c = c; return R;
  }
  /* everything that changes what stands in a room: the shelf, what you own, a price, your colours */
  const roomSig = shopId => { if (shopId === 'general') return genSig(); const L = X.save.look || {}; return todayIdx() + '|' + NNShops.stock(shopId).map(it => it.key + ':' + it.owned + ':' + it.price + (it.meets ? '' : 'x')).join() + '|' + [L.shirt, L.overalls, L.hat].join(); };
  function clearStock(R) { const S = R.S; if (!S) return; S.dead = true; S.jobs.length = 0; for (const o of S.objs) { R.scene.remove(o); if (o.geometry) o.geometry.dispose(); if (o.userData.ownMat) o.material.dispose(); } R.S = null; R.colliders = R.fixed; R.tags.set([]); if (R.pics) R.pics.set([]); }
  function restock(R) {
    clearStock(R); const shopId = R.shop; visit(shopId); R.sig = roomSig(shopId); R.day = todayIdx();
    const S = R.S = { objs: [], pts: [], cols: [], tags: [], pics: [], jobs: [], more: 0, dead: false }, t = tools();
    S.box = (x, z, hw, hd) => S.cols.push({ x0: x - hw, x1: x + hw, z0: z - hd, z1: z + hd });
    S.add = (o, own) => { if (S.dead) { if (o.geometry) o.geometry.dispose(); return o; } if (own) o.userData.ownMat = 1; R.scene.add(o); S.objs.push(o); return o; };
    S.piece = (it, x, z, r, tap, o) => S.pts.push(Object.assign({ x, z, r, label: 'Look', key: it.key, tap, go: () => openPiece(R, it.key) }, o || {}));
    S.tag = (it, x, y, z, o) => S.tags.push(Object.assign({ it, st: it ? stateOf(it) : 'more', x, y, z }, o || {}));
    try { R.c.layout(R, S, NNShops.stock(shopId), t); } catch (e) { console.error(e); if (window.NNSafe) NNSafe.errors.push('shop room: ' + e); }
    R.colliders = R.fixed.concat(S.cols); R.tagPort = innerHeight > innerWidth; R.tags.set(S.tags); if (R.pics) R.pics.set(S.pics); R.near = null; cardSig = '';
  }
  /* walking up to a piece. Clothes are tried on at the mirror: you step over to it first. */
  function openPiece(R, key) {
    const it = item(key); if (!it) return; X.AU.sfx('ui'); const open = () => openItem(key, { from: 'room', onClose: () => { R.checkAt = 0; } });
    const mr = R.mirror; if (it.type !== 'wear' || !mr) return open(); if (Math.hypot(G.px - mr.x, G.pz - mr.z) < .8) { G.yaw = .38; return open(); }   /* a little to one side, so your reflection shows beside you */
    const el = $('roomFade'); if (el) el.style.opacity = 1;
    setTimeout(() => { if (G.interior === R) { G.px = mr.x; G.pz = mr.z; G.ry = 0; G.yaw = .38; G.snapCam = true; } if (el) el.style.opacity = 0; open(); }, el ? 170 : 0);
  }

  const CLOTH = ['#e8604c', '#f0c040', '#4a7ac8', '#7ab86a', '#c8a8ff', '#ff8ab0', '#fff6e4', '#2f7f8a', '#f2a35e', '#8a5aa8', '#b8e0f2', '#c8443a'];
  const aCard = (S, x, y, z, s) => S.tags.push({ st: 'more', x, y, z, s: s || 1.3 });
  const soldCard = (S, it, x, y, z, s) => S.tags.push({ it, st: 'sold', x, y, z, s: s || 1.5 });

  /* ---------- the Tackle Shop: a snug boathouse ---------- */
  function tackleDef() {
    const t = tools(), W = 12, D = 9, H = 4.4, z0 = -D / 2;
    const CAB = { x: -3.1, z: .1, w: 3.5, d: 1.0, h: .95 }, TB = { x: 3.3, z: 1.0, w: 3.0, d: 1.1, h: .82 }, RK = { x: -3.6, w: 3.9 }, ST = { x: -5.05, z: 2.5 };
    return { w: W, d: D, h: H, bg: '#17110c', sky: '#fff0d8', gnd: '#7a6a5a', trim: '#f4f8fa', beam: '#3f6fb0', mat: '#3f6fb0', mat2: '#f4f8fa',
      floor: t.ctex(256, 256, boards('#b98a58', 'rgba(70,40,18,.5)', 6, true), true), fr: 4.5, wall: t.ctex(256, 256, boards('#cfe6ee', 'rgba(60,100,130,.34)', 8, false), true), wr: 4,
      dl: 16.5, pl: .5, tz: -.9, pu: .8, near: .96, see: 7.8, lead: 1.2, sign: [-2.9, 3.55], keeper: [3.9, -3.75, -1.55], book: [2.45, 1.1, -2.6, -1.55],
      dress(A, GL, R, t, box) { const { Bx, Cy, Sp, Co, To } = t;
        /* the rod rack */
        A(Bx(RK.w, 3.5, .1), '#7a5234', RK.x, 2.2, z0 + .06)(Bx(RK.w + .2, .14, .26), '#5a3a22', RK.x, 1.0, z0 + .17)(Bx(RK.w + .2, .14, .22), '#5a3a22', RK.x, 3.5, z0 + .15)(Bx(RK.w + .3, .16, .16), '#5a3a22', RK.x, 4.0, z0 + .1);
        A(Sp(.3, 10, 7), '#e8a040', RK.x, 4.2, z0 + .14, { sx: 1.7, sy: .7, sz: .3 })(Co(.24, .4, 4), '#e8a040', RK.x - .66, 4.2, z0 + .14, { rz: -PI / 2, sz: .3 })(Sp(.05, 6, 5), '#2a1a14', RK.x + .3, 4.26, z0 + .24);
        /* the window onto the harbour */
        const wx = .55, wy = 2.5, ww = 2.7, wh = 1.75; for (const s of [-1, 1]) A(Bx(ww + .34, .16, .18), '#f4f8fa', wx, wy + s * (wh / 2 + .08), z0 + .09)(Bx(.16, wh + .3, .18), '#f4f8fa', wx + s * (ww / 2 + .08), wy, z0 + .09);
        A(Bx(.07, wh, .1), '#f4f8fa', wx, wy, z0 + .08)(Bx(ww, .07, .1), '#f4f8fa', wx, wy + .15, z0 + .08)(Bx(ww + .6, .1, .4), '#c89a64', wx, wy - wh / 2 - .2, z0 + .2);
        A(Bx(.5, .12, .18), '#c8443a', wx - .8, wy - wh / 2 - .08, z0 + .24)(Co(.16, .4, 3), '#fff6e4', wx - .8, wy - wh / 2 + .18, z0 + .24, { sz: .2 })(Cy(.1, .13, .22, 8), '#b0704a', wx + .9, wy - wh / 2 - .04, z0 + .24)(Sp(.16, 7, 5), '#5a9a3a', wx + .9, wy - wh / 2 + .16, z0 + .24);
        /* counter, shelves behind it */
        A(Bx(3.9, 1.0, .8), '#3f6fb0', 3.85, .5, -2.6)(Bx(4.1, .1, 1.0), '#c89a64', 3.85, 1.05, -2.6); for (let i = 0; i < 5; i++) A(Bx(.06, .84, .03), '#5f8fd0', 2.2 + i * .82, .5, -2.19);
        A(Sp(.1, 8, 6), '#e8b040', 4.75, 1.17, -2.45, { sy: .8 })(Cy(.17, .17, .36, 10), '#bfe0ea', 5.35, 1.28, -2.65); for (let i = 0; i < 4; i++) A(Sp(.07, 6, 5), i % 2 ? '#e8483a' : '#fffaf0', 5.35 + Math.cos(i * 1.6) * .07, 1.4 + (i % 2) * .08, -2.65 + Math.sin(i * 1.6) * .07);
        for (const y of [2.15, 3.05]) { A(Bx(3.3, .08, .42), '#7a5234', 4.1, y, z0 + .24); for (let i = 0; i < 7; i++) { const c = CLOTH[(i * 5 + (y > 3 ? 3 : 0)) % 12], x = 2.7 + i * .46; if (i % 3 === 1) A(Cy(.13, .13, .3, 8), c, x, y + .19, z0 + .26); else A(Bx(.3, .22 + (i % 2) * .14, .26), c, x, y + .15 + (i % 2) * .07, z0 + .26); } }
        box(3.85, -2.9, 2.05, .85);
        /* the lure cabinet: drawers below, a felt tray under glass on top */
        A(Bx(CAB.w, CAB.h, CAB.d), '#2f6a7a', CAB.x, CAB.h / 2, CAB.z)(Bx(CAB.w + .1, .08, CAB.d + .1), '#c89a64', CAB.x, CAB.h + .0, CAB.z)(Bx(CAB.w - .14, .04, CAB.d - .14), '#2a4a3a', CAB.x, CAB.h + .05, CAB.z);
        for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) { const x = CAB.x - CAB.w / 2 + .47 + i * (CAB.w - .94) / 3; A(Bx(.74, .2, .04), '#3f8a9a', x, .2 + r * .27, CAB.z + CAB.d / 2 + .02)(Sp(.035, 6, 5), '#e8b040', x, .2 + r * .27, CAB.z + CAB.d / 2 + .05); }
        for (const [bw, bd, bx, bz] of [[CAB.w, .06, 0, CAB.d / 2 - .03], [CAB.w, .06, 0, -CAB.d / 2 + .03], [.06, CAB.d, CAB.w / 2 - .03, 0], [.06, CAB.d, -CAB.w / 2 + .03, 0]]) A(Bx(bw, .12, bd), '#c8a35a', CAB.x + bx, CAB.h + .1, CAB.z + bz);
        box(CAB.x, CAB.z, CAB.w / 2 + .05, CAB.d / 2 + .05);
        /* the kit table */
        A(Bx(TB.w, .1, TB.d), '#c89a64', TB.x, TB.h, TB.z)(Bx(TB.w * .86, .02, TB.d * .7), '#f6e6b4', TB.x, TB.h + .06, TB.z)(Bx(TB.w - .3, .18, TB.d - .3), '#8a6240', TB.x, TB.h - .14, TB.z); for (const sx of [-1, 1]) for (const sz of [-1, 1]) A(Bx(.12, TB.h, .12), '#8a6240', TB.x + sx * (TB.w / 2 - .12), TB.h / 2, TB.z + sz * (TB.d / 2 - .12));
        box(TB.x, TB.z, TB.w / 2, TB.d / 2);
        /* the potbelly stove, its pipe, a basket of logs */
        A(Cy(.48, .54, 1.0, 12), '#3a3a42', ST.x, .78, ST.z)(Cy(.56, .56, .08, 12), '#2a2a30', ST.x, 1.32, ST.z)(Cy(.4, .5, .12, 12), '#2a2a30', ST.x, .26, ST.z)(Cy(.13, .13, 3.0, 8), '#2a2a30', ST.x, 2.85, ST.z)(Sp(.16, 8, 6), '#8fb0c0', ST.x + .12, 1.48, ST.z + .1, { sy: .8 })(Co(.04, .2, 5), '#8fb0c0', ST.x + .3, 1.52, ST.z + .1, { rz: -1.1 });
        for (let i = 0; i < 3; i++) { const a = i * 2.1 + .5; A(Cy(.05, .06, .26, 5), '#2a2a30', ST.x + Math.cos(a) * .4, .13, ST.z + Math.sin(a) * .4); }
        GL(Bx(.4, .3, .05), '#ff9a3a', ST.x + .1, .74, ST.z + .5, { ry: .2 })(Bx(.26, .16, .06), '#ffd070', ST.x + .1, .7, ST.z + .51, { ry: .2 }); for (let i = 0; i < 3; i++) A(Bx(.035, .32, .07), '#2a2a30', ST.x - .02 + i * .13, .74, ST.z + .52, { ry: .2 });
        A(Cy(.36, .28, .42, 10), '#b88858', ST.x + .2, .21, ST.z + 1.25); for (let i = 0; i < 4; i++) A(Cy(.1, .1, .62, 7), i % 2 ? '#8a6240' : '#a8784a', ST.x + .08 + i * .09, .48 + (i % 2) * .08, ST.z + 1.25, { rz: PI / 2 - .3 + i * .2, ry: i * .7 });
        box(ST.x, ST.z, .62, .62); box(ST.x + .2, ST.z + 1.25, .4, .4);
        /* nets and an oar on the side wall, floats on a line, a barrel with a coil of rope, lanterns, a rug */
        for (const [z, y] of [[-2.2, 2.7], [-.6, 2.4]]) A(To(.36, .03, 14), '#c8a35a', -5.86, y, z, { ry: PI / 2 })(Co(.34, .6, 10), '#d8e8e0', -5.8, y - .1, z, { rz: PI / 2 + .5, sy: 1, sx: .5 })(Cy(.03, .035, 1.3, 6), '#c8a35a', -5.86, y - 1.0, z);
        A(Bx(.08, 3.0, .12), '#c89a64', 5.88, 2.2, .4, { rx: .35 })(Bx(.06, .8, .3), '#e8604c', 5.88, 3.45, .9, { rx: .35 });
        for (let i = 0; i < 12; i++) { const x = -5.5 + i, y = 4.12 - Math.sin(i / 11 * PI) * .2; if (Math.abs(x - RK.x) < 2.2) continue; A(Sp(.12, 8, 6), i % 2 ? '#e8483a' : '#fffaf0', x, y, z0 + .2); }
        A(Cy(.42, .36, .9, 12), '#a8784a', 5.15, .45, 3.0)(To(.4, .035, 14), '#4a4a54', 5.15, .25, 3.0, { rx: PI / 2 })(To(.42, .035, 14), '#4a4a54', 5.15, .68, 3.0, { rx: PI / 2 })(To(.26, .07, 12), '#e8dcc0', 5.15, .95, 3.0, { rx: PI / 2 })(To(.2, .07, 12), '#e8dcc0', 5.15, 1.04, 3.0, { rx: PI / 2 });
        box(5.15, 3.0, .5, .5);
        A(Bx(4.4, .03, 2.5), '#c8443a', -.2, .015, 2.2)(Bx(4.0, .035, 2.1), '#f6e6b4', -.2, .017, 2.2)(Bx(3.4, .04, 1.5), '#3f6fb0', -.2, .02, 2.2);
        for (const x of [-1.25, 2.35]) { A(Bx(.06, .06, .34), '#3a2416', x, 3.3, z0 + .17)(Co(.17, .12, 6), '#3a3a42', x, 3.2, z0 + .34)(Cy(.12, .12, .04, 6), '#3a3a42', x, 2.86, z0 + .34); GL(Cy(.12, .1, .28, 6), '#ffe9b0', x, 3.01, z0 + .34); }
        /* the glass over the lures */
        const gl = new T.Mesh(new T.PlaneGeometry(CAB.w - .16, CAB.d - .16), new T.MeshBasicMaterial({ color: '#dff6ff', transparent: true, opacity: .16, depthWrite: false })); gl.rotation.x = -PI / 2; gl.position.set(CAB.x, CAB.h + .17, CAB.z); gl.renderOrder = 7; R.scene.add(gl);
        R.pics = picSheet(); R.scene.add(R.pics.mesh); R.pics.mesh.renderOrder = 3;
        return { windows: [[wx, wy, z0 + .03, ww, wh, 'harbour']], tick(dt, tt) { if (R.glow) R.glow.material.color.setScalar(.9 + Math.sin(tt * 7.3) * .05 + Math.sin(tt * 13.1) * .04); } };
      },
      layout(R, S, items, t) { const { Bx, Cy, Sp, Co, To } = t, K = t.kit(), KG = t.kit();
        const rods = items.filter(i => i.type === 'rod'), lures = items.filter(i => i.type === 'lure'), kits = items.filter(i => i.type !== 'rod' && i.type !== 'lure');
        rods.slice(0, 5).forEach((it, i, a) => { const x = RK.x + (i - (a.length - 1) / 2) * Math.min(1.15, 3.2 / a.length), z = z0 + .3, st = stateOf(it), c = ROD_COL[it.id] || ROD_COL[0];
          if (st === 'sold') soldCard(S, it, x, 2.3, z, 1.05);
          else { K(Cy(.02, .042, 2.7, 6), c, x, 2.45, z)(Cy(.06, .066, .56, 8), '#d8b078', x, 1.36, z)(Cy(.068, .068, .06, 8), '#4a3526', x, 1.08, z)(Cy(.1, .1, .08, 10), it.id > 1 ? '#e8b040' : '#c8c8d0', x, 1.74, z + .1, { rx: PI / 2 })(Cy(.03, .03, .14, 6), '#4a3526', x + .1, 1.74, z + .16, { rx: PI / 2 });
            for (let k = 0; k < 2 + it.id; k++) K(To(.035, .009, 8), '#e8b040', x, 2.2 + k * 1.5 / (1 + it.id), z + .04, { rx: PI / 2 }); if (it.id > 1) K(Cy(.05, .05, .1, 8), '#e8b040', x, 1.66, z);
            K(Bx(.012, .7, .012), '#fffaf0', x + .16, 3.42, z + .03, { rz: .22 })(Sp(.075, 8, 6), '#e8483a', x + .24, 3.04, z + .03)(Sp(.076, 8, 6), '#fffaf0', x + .24, 3.0, z + .03, { sy: .6 });
            for (const y of [1.0, 3.5]) K(Bx(.05, .05, .2), '#c8a35a', x - .09, y + .12, z - .02)(Bx(.05, .05, .2), '#c8a35a', x + .09, y + .12, z - .02);
            S.tag(it, x, .62, z0 + .13, { s: .95 }); }
          S.piece(it, x, z0 + 1.9, 1.25, [x, 2.3, z]); });
        lures.slice(0, 8).forEach((it, i, a) => { const step = Math.min(.68, (CAB.w - .3) / a.length), x = CAB.x + (i - (a.length - 1) / 2) * step, st = stateOf(it), fz = CAB.z + CAB.d / 2;
          if (st !== 'sold') { S.pics.push({ key: it.key, x, y: CAB.h + .13, z: CAB.z + .02, s: Math.min(.6, step * .92), rx: -PI / 2 + .25 }); K(Bx(step * .86, .02, CAB.d - .3), i % 2 ? '#35604a' : '#3f6e56', x, CAB.h + .075, CAB.z); }
          S.tags.push({ it, st, small: true, x, y: .72, z: fz + .06, s: Math.min(.62, step * .94), us: Math.min(1.2, step * 1.9), uy: i % 2 ? .27 : .7 }); S.piece(it, x, fz + .75, .95, [x, CAB.h + .15, CAB.z]); });
        kits.slice(0, 4).forEach((it, i, a) => { const x = TB.x + (i - (a.length - 1) / 2) * Math.min(1.4, (TB.w - .4) / a.length), y = TB.h + .07, z = TB.z, st = stateOf(it), fz = TB.z + TB.d / 2;
          if (st === 'sold') soldCard(S, it, x, y + .42, z, 1.15);
          else if (it.id === 'fly') { K(Cy(.014, .03, 1.15, 6), '#7ab04a', x, y + .06, z - .22, { rz: PI / 2 - .04, ry: .12 })(Cy(.04, .04, .26, 8), '#d8b078', x + .5, y + .07, z - .28, { rz: PI / 2, ry: .12 })(Cy(.07, .07, .05, 10), '#e8b040', x + .34, y + .1, z - .2, { rx: PI / 2 });
            K(Bx(.56, .07, .38), '#8a6240', x - .08, y + .04, z + .16)(Bx(.5, .02, .32), '#f6e6b4', x - .08, y + .085, z + .16)(Bx(.56, .05, .38), '#a8784a', x - .08, y + .26, z - .08, { rx: 1.1 });
            for (let k = 0; k < 6; k++) K(Sp(.04, 6, 5), CLOTH[(k * 3) % 12], x - .26 + (k % 3) * .18, y + .11, z + .08 + Math.floor(k / 3) * .15, { sx: 1.3, sy: .7 }); K(Co(.07, .36, 5), '#e8604c', x + .34, y + .08, z + .2, { rz: 1.3, sz: .3 }); }
          else if (it.id === 'lantern') { K(Cy(.2, .24, .08, 8), '#3a3a42', x, y + .04, z)(Co(.25, .18, 8), '#3a3a42', x, y + .6, z)(To(.13, .016, 10), '#3a3a42', x, y + .76, z); for (let k = 0; k < 4; k++) K(Bx(.025, .44, .025), '#3a3a42', x + Math.cos(k * PI / 2 + .8) * .19, y + .3, z + Math.sin(k * PI / 2 + .8) * .19); KG(Cy(.16, .16, .4, 8), '#ffd98a', x, y + .3, z)(Sp(.09, 8, 6), '#fff6d0', x, y + .28, z); }
          else S.pics.push({ key: it.key, x, y: y + .42, z, s: .8, rx: -.2 });
          if (st !== 'sold') S.tags.push({ it, st, x, y: .46, z: fz + .04, s: .95 });
          S.piece(it, x, fz + .8, 1.15, [x, y + .3, z]); });
        S.more = Math.max(0, rods.length - 5) + Math.max(0, lures.length - 8) + Math.max(0, kits.length - 4);
        if (K.ps.length) S.add(new T.Mesh(K.geo(), t.lamV)); if (KG.ps.length) S.add(new T.Mesh(KG.geo(), t.basV));
      } };
  }

  /* ---------- Needle & Thread: stands, a mirror corner, bolts of cloth ---------- */
  function tailorDef() {
    const t = tools(), W = 14, D = 10, H = 4.4, z0 = -D / 2, MX = -4.8, LINEN = '#eadfc8';
    /* the stands keep to the right of the room: the left is the fitting corner, clear from the mirror to the camera */
    const SLOTS = [[2.7, -.5], [1.25, -.5], [4.15, -.5], [-.2, -.5], [5.6, -.5], [3.42, 1.9], [1.98, 1.9], [4.88, 1.9], [.52, 1.9], [0, -2.75], [-1.5, -2.75], [1.5, -2.75], [-5.9, 2.6]], MIN = 7;
    let ref = null, refSig = '';
    const dropRef = R => { if (ref) { R.scene.remove(ref); X.A.free(ref); ref = null; refSig = ''; } };
    return { w: W, d: D, h: H, bg: '#1a1016', sky: '#fff2ea', gnd: '#8a6a6a', trim: '#fff4f8', beam: '#8a5ab8', mat: '#8a5ab8', mat2: '#fff4f8',
      floor: t.ctex(256, 256, boards('#d9a865', 'rgba(110,60,20,.42)', 8, true), true), fr: 4,
      wall: t.ctex(256, 256, (g, s) => { g.fillStyle = '#f6d6e2'; g.fillRect(0, 0, s, s); for (let i = 0; i < 8; i++) { g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(i * 32 + 12, 0, 8, s); }
        for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const px = x * 32 + (y % 2 ? 16 : 0), py = y * 32 + 16; g.fillStyle = (x + y) % 3 ? '#e79ab8' : '#fffaf0'; g.beginPath(); g.arc(px, py, 3.2, 0, 7); g.fill(); g.fillStyle = 'rgba(138,90,184,.5)'; g.fillRect(px - 1, py - 9, 2, 5); } }, true), wr: 4,
      hole: { x0: MX - 1.1, x1: MX + 1.1, y0: .3, y1: 3.4 }, dl: 16.5, pl: .52, tz: -.5, pu: .8, near: .9, see: 8.6, lead: 1.2, sign: [-2.5, 3.9], keeper: [4.4, -4.15, -1.95], book: [2.95, 1.1, -3.0, -1.95],
      dress(A, GL, R, t, box) { const { Bx, Cy, Sp, Co, To } = t, GOLD = '#e0b84a';
        /* the mirror corner: a gilt frame round a hole in the wall, and a small room behind it for your reflection */
        A(Bx(2.52, .18, .22), GOLD, MX, 3.49, z0 + .05)(Bx(2.52, .18, .22), GOLD, MX, .21, z0 + .05)(Sp(.24, 10, 7), GOLD, MX, 3.72, z0 + .05, { sz: .4 }); for (const s of [-1, 1]) A(Bx(.18, 3.4, .22), GOLD, MX + s * 1.18, 1.85, z0 + .05)(Sp(.12, 8, 6), GOLD, MX + s * 1.18, 3.6, z0 + .08);
        A(Bx(2.7, 4.2, .1), '#c7a2b4', MX, 1.9, z0 - 2.6)(Bx(2.6, .1, 2.6), '#c99a5c', MX, .25, z0 - 1.3); for (const s of [-1, 1]) A(Bx(.1, 4.2, 2.6), '#d9b6c6', MX + s * 1.2, 1.9, z0 - 1.3);
        for (const s of [-1, 1]) A(Bx(.46, 3.5, .26), '#8a5ab8', MX + s * 1.62, 2.0, z0 + .2)(Bx(.36, 3.5, .3), '#9a6ac8', MX + s * 1.62, 2.0, z0 + .2)(To(.2, .04, 10), GOLD, MX + s * 1.62, 1.5, z0 + .24, { rx: PI / 2 });
        A(Bx(3.9, .34, .36), '#7a4aa8', MX, 3.98, z0 + .2);
        A(Cy(1.08, 1.14, .09, 22), '#b88ad0', MX, .045, z0 + 1.3)(Cy(.88, .88, .1, 22), '#fff4f8', MX, .05, z0 + 1.3);
        const sheen = new T.Mesh(new T.PlaneGeometry(2.2, 3.1), new T.MeshBasicMaterial({ map: t.ctex(64, 96, (g, w, h) => { g.fillStyle = 'rgba(200,230,255,.16)'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 7; g.beginPath(); g.moveTo(-6, 44); g.lineTo(40, -6); g.stroke(); g.lineWidth = 3; g.beginPath(); g.moveTo(8, 96); g.lineTo(70, 30); g.stroke(); }), transparent: true, depthWrite: false })); sheen.position.set(MX, 1.85, z0 - .02); sheen.renderOrder = 7; R.scene.add(sheen);
        /* bolts of cloth on deep shelves */
        const sx0 = -.7; A(Bx(4.1, 3.4, .08), '#7a5234', sx0, 1.7, z0 + .05); for (const s of [-1, 1]) A(Bx(.1, 3.4, .6), '#8a6240', sx0 + s * 2.05, 1.7, z0 + .3); for (const y of [.2, 1.2, 2.2, 3.35]) A(Bx(4.2, .09, .62), '#8a6240', sx0, y, z0 + .31);
        for (let r = 0; r < 3; r++) for (let i = 0; i < 8; i++) { const x = sx0 - 1.75 + i * .5, y = .47 + r * 1.0 + ((i + r) % 3 === 0 ? .0 : 0), c = CLOTH[(i * 5 + r * 7) % 12]; A(Cy(.22, .22, .5, 10), c, x, y, z0 + .36, { rx: PI / 2 })(Cy(.07, .07, .52, 6), '#fff6e4', x, y, z0 + .37, { rx: PI / 2 }); if ((i + r) % 4 === 1) A(Cy(.2, .2, .46, 10), CLOTH[(i * 3 + r) % 12], x - .02, y + .4, z0 + .36, { rx: PI / 2 }); }
        box(sx0, z0 + .3, 2.15, .45);
        /* the counter under the window, a sewing machine, a pincushion */
        const wx = 4.5, wy = 2.7, ww = 2.5, wh = 1.6; for (const s of [-1, 1]) A(Bx(ww + .34, .16, .18), '#fff4f8', wx, wy + s * (wh / 2 + .08), z0 + .09)(Bx(.16, wh + .3, .18), '#fff4f8', wx + s * (ww / 2 + .08), wy, z0 + .09)(Bx(.5, wh + .5, .12), '#b88ad0', wx + s * (ww / 2 + .3), wy - .05, z0 + .2);
        A(Bx(.07, wh, .1), '#fff4f8', wx, wy, z0 + .08)(Bx(ww + 1.5, .14, .2), '#8a5ab8', wx, wy + wh / 2 + .3, z0 + .2);
        A(Bx(3.9, 1.0, .8), '#8a5ab8', 4.4, .5, -3.0)(Bx(4.1, .1, 1.0), '#fff4f8', 4.4, 1.05, -3.0); for (let i = 0; i < 6; i++) A(Bx(.08, .84, .03), '#b88ad0', 2.7 + i * .68, .5, -2.59);
        A(Bx(.74, .08, .32), '#2a2a30', 5.6, 1.14, -3.0)(Bx(.16, .4, .26), '#2a2a30', 5.88, 1.36, -3.0)(Bx(.66, .16, .24), '#2a2a30', 5.62, 1.6, -3.0)(Bx(.03, .22, .03), '#c8c8d0', 5.36, 1.42, -3.0)(Cy(.13, .13, .05, 10), GOLD, 6.0, 1.56, -3.0, { rz: PI / 2 })(Bx(.3, .04, .02), GOLD, 5.62, 1.6, -2.87);
        A(Sp(.13, 8, 6), '#e8483a', 3.75, 1.16, -2.9, { sy: .7 }); for (let i = 0; i < 4; i++) A(Cy(.008, .008, .16, 4), '#fffaf0', 3.72 + i * .03, 1.28, -2.9 + (i % 2) * .05, { rz: (i - 1.5) * .3 });
        box(4.4, -3.3, 2.05, .85);
        /* a round rug, giant spools, hat boxes, a fern, scraps of cloth on a line */
        A(Cy(2.3, 2.3, .03, 30), '#8a5ab8', -3.6, .015, .7)(Cy(2.05, 2.05, .035, 30), '#f6d6e2', -3.6, .018, .7)(Cy(1.1, 1.1, .04, 24), '#fff4f8', -3.6, .021, .7);
        A(Cy(.5, .56, .5, 14), '#e8789a', -1.7, .25, 1.2)(Cy(.52, .52, .1, 14), '#fff4f8', -1.7, .54, 1.2); box(-1.7, 1.2, .5, .5);
        for (let i = 0; i < 3; i++) A(Cy(.34, .34, .06, 12), '#c89a64', 6.2, .05 + i * .52, 4.0)(Cy(.25, .25, .46, 12), ['#4a7ac8', '#f0c040', '#e8604c'][i], 6.2, .31 + i * .52, 4.0); A(Cy(.34, .34, .06, 12), '#c89a64', 6.2, 1.61, 4.0); box(6.2, 4.0, .42, .42);
        for (let i = 0; i < 3; i++) A(Cy(.46 - i * .07, .46 - i * .07, .34, 14), ['#f2a8c0', '#fff4f8', '#b88ad0'][i], -6.2, .17 + i * .36, 4.0)(Cy(.48 - i * .07, .48 - i * .07, .08, 14), ['#e8789a', '#b88ad0', '#8a5ab8'][i], -6.2, .32 + i * .36, 4.0); box(-6.2, 4.0, .5, .5);
        A(Cy(.3, .22, .44, 10), '#b0704a', -6.25, .22, .9); for (let i = 0; i < 7; i++) A(Co(.1, 1.2, 4), i % 2 ? '#5a9a3a' : '#7ab86a', -6.25 + Math.cos(i * .9) * .14, .95, .9 + Math.sin(i * .9) * .14, { rz: Math.cos(i * .9) * -.45, rx: Math.sin(i * .9) * .45 }); box(-6.25, .9, .36, .36);
        for (let i = 0; i < 12; i++) { const x = 1.9 + i * .43; if (x > 6.6) break; A(Co(.14, .3, 3), CLOTH[i % 12], x, 4.12 - Math.sin(i / 11 * PI) * .12, z0 + .16, { rx: PI, sz: .2 }); }
        R.mirror = { x: MX, z: z0 + 1.3 };
        return { windows: [[wx, wy, z0 + .03, ww, wh, 'street']],
          /* your reflection: a second you behind the glass, only while you stand at the mirror */
          tick() { const near = Math.abs(G.px - MX) < 1.9 && G.pz - z0 < 2.45, me = X.me; if (!near || !me) { if (ref) ref.visible = false; return; }
            const sig = (trying ? trying.key : '') + '|' + lookSig(); if (sig !== refSig || !ref) { dropRef(R); refSig = sig; ref = dummy(tryLook() || X.save.look); R.scene.add(ref); }
            ref.visible = me.visible; ref.position.set(G.px, 0, 2 * z0 - G.pz); ref.rotation.y = PI - me.rotation.y; const a = me.userData, b = ref.userData;
            if (a.legs && b.legs) for (let i = 0; i < 2; i++) { b.legs[i].rotation.x = -a.legs[1 - i].rotation.x; b.arms[i].rotation.x = -a.arms[1 - i].rotation.x; } },
          leave() { dropRef(R); } };
      },
      layout(R, S, items, t) { const { Cy, Sp, Co } = t, K = t.kit(), L = X.save.look || {};
        const ord = items.filter(i => i.season || i.festival).concat(items.filter(i => !i.season && !i.festival && !i.staple), items.filter(i => i.staple && !i.season && !i.festival)), n = Math.min(ord.length, SLOTS.length), stands = Math.max(n, MIN);
        S.more = ord.length - n;
        for (let i = 0; i < stands; i++) { const x = SLOTS[i][0], z = SLOTS[i][1], it = ord[i], st = it ? stateOf(it) : 'more', hat = it && it.slot === 'hat';
          K(Cy(.32, .38, .1, 14), '#8a6240', x, .05, z)(Cy(.05, .07, hat ? 1.15 : 1.5, 8), '#c89a64', x, hat ? .62 : .8, z); S.box(x, z, .36, .36);
          if (!it) { aCard(S, x, 1.5, z + .05, 1.25); K(Sp(.1, 8, 6), '#c89a64', x, 1.6, z); continue; }
          S.piece(it, x, z, 1.45, [x, 1.3, z]);
          if (st === 'sold') { soldCard(S, it, x, 1.5, z + .05, 1.4); continue; }
          S.tag(it, x, .3, z + .66, { rx: -.75 });
          S.jobs.push(() => { if (S.dead) return; const tint = STAND_COLS[standHash(it.id) % STAND_COLS.length], look = hat ? { hat: tint, skin: LINEN } : it.slot === 'body' ? { shirt: L.shirt || '#e9e2cf', overalls: L.overalls || '#3f6fb0', skin: LINEN } : { skin: LINEN, shirt: '#f3ead6', overalls: '#d9ccb4', hat: tint };
            const m = model(it.key, look); if (!m) return; m.updateMatrixWorld(true); const U = m.userData, list = [];
            const walk = (o, skip, pre) => { if (!o.visible || o === skip) return; if (o.isMesh && o.material && !o.material.transparent && o.geometry) list.push({ geo: o.geometry, m: pre ? pre.clone().multiply(o.matrixWorld) : o.matrixWorld.clone(), c: o.material.color }); for (const ch of o.children) walk(ch, skip, pre); };
            if (hat && U.head && U.hat) { walk(U.hat, null, new T.Matrix4().copy(U.head.matrixWorld).invert()); list.push({ geo: Sp(.54, 16, 12), m: t.M(0, 0, 0, { sx: 1.04, sy: .96 }), c: t.col(LINEN) }); }
            else walk(U.body || m, it.slot === 'hat' ? null : U.head || null, null);
            if (!list.length) { freeModel(m); return; }
            const geo = t.merge(list), mesh = new T.Mesh(geo, t.lamD); freeModel(m);
            if (hat) { mesh.position.set(x, 1.62, z); mesh.rotation.y = (i % 2 ? -.25 : .25); }
            else { mesh.position.set(x, .1, z); geo.computeBoundingBox(); mesh.rotation.y = it.slot !== 'body' && geo.boundingBox.min.z < -.5 ? 2.55 : (i % 2 ? -.2 : .2); }
            S.add(mesh); });
          if (!hat) K(Cy(.1, .13, .2, 8), '#c89a64', x, 1.56, z)(Sp(.11, 8, 6), '#c89a64', x, 1.7, z); }
        S.add(new T.Mesh(K.geo(), t.lamV));
      } };
  }

  /* ---------- the Furniture Workshop: a showroom floor of little rooms ---------- */
  function workshopDef() {
    const t = tools(), W = 24, D = 13, H = 4.8, z0 = -D / 2, DESK = { x: 8.8, z: -4.0 }, TBL = { x: 6.6, z: 3.8, w: 7.0, d: 1.0, h: .8 }, EZ = 3.9, VZ0 = -.7, VZ1 = 1.7;
    const VCOL = [['#f6e6c8', '#e8cf9a'], ['#cfe3c8', '#9fc09a'], ['#d4e4f2', '#a8c4e0'], ['#f2d4dc', '#e0a8b8'], ['#f2e0c0', '#d8a878']], VX = { 3: [0, -4.8, 4.8], 4: [-2.4, 2.4, -7.2, 7.2], 5: [0, -4.8, 4.8, -9.6, 9.6] };
    return { w: W, d: D, h: H, bg: '#18110b', sky: '#fff4dc', gnd: '#8a7050', trim: '#8a6240', beam: '#4a8a5a', mat: '#4a8a5a', mat2: '#f6e6b4',
      floor: t.ctex(256, 256, (g, s) => { boards('#e2c08c', 'rgba(110,70,30,.4)', 5, true)(g, s); for (let i = 0; i < 60; i++) { g.fillStyle = 'rgba(255,240,200,.5)'; g.fillRect(((i * 61) % 97) / 97 * s, ((i * 37) % 89) / 89 * s, 2, 2); } }, true), fr: 5,
      wall: t.ctex(256, 256, boards('#d8b584', 'rgba(90,55,25,.45)', 6, true), true), wr: 4.8,
      dl: 19, pl: .6, tz: -.6, pu: .82, near: .88, see: 12, lead: 1.2, sign: [-2.6, 5.5], keeper: [DESK.x, -5.35, -2.85], book: [7.0, 1.05, -3.95, -2.85],
      dress(A, GL, R, t, box) { const { Bx, Cy, Sp, Co, To } = t;
        A(Bx(15.8, .06, 2.9), '#6a8a5a', -3.9, .03, z0 + 1.5)(Bx(15.4, .07, 2.5), '#8aa878', -3.9, .032, z0 + 1.5);
        /* Oakley's drawing desk and the tool board */
        A(Bx(4.6, .95, .9), '#b88858', DESK.x, .475, DESK.z)(Bx(4.8, .1, 1.1), '#e0c08a', DESK.x, 1.0, DESK.z); for (let i = 0; i < 4; i++) A(Bx(1.0, .7, .03), '#c89a64', DESK.x - 1.65 + i * 1.1, .5, DESK.z + .46);
        A(Bx(1.7, .04, 1.0), '#fffaf0', 10.0, 1.3, DESK.z - .05, { rx: .5 })(Bx(1.56, .05, .86), '#3f6fb0', 10.0, 1.305, DESK.z - .05, { rx: .5 })(Bx(.9, .06, .04), '#fffaf0', 10.0, 1.2, DESK.z + .14, { rx: .5 })(Bx(.04, .06, .5), '#fffaf0', 9.6, 1.33, DESK.z - .08, { rx: .5 })(Bx(.04, .06, .5), '#fffaf0', 10.4, 1.33, DESK.z - .08, { rx: .5 })(Bx(.7, .06, .04), '#fffaf0', 10.0, 1.45, DESK.z - .3, { rx: .5 });
        A(Bx(.56, .38, .44), '#f6e2bc', 8.3, 1.24, DESK.z)(Co(.5, .32, 4), '#c8443a', 8.3, 1.59, DESK.z, { ry: PI / 4 })(Bx(.12, .2, .03), '#8a5a3a', 8.3, 1.15, DESK.z + .23)(Cy(.09, .08, .2, 8), '#4a8a5a', 9.0, 1.15, DESK.z + .25); for (let i = 0; i < 3; i++) A(Cy(.014, .014, .3, 5), ['#f0c040', '#e8604c', '#4a7ac8'][i], 8.97 + i * .03, 1.32, DESK.z + .25, { rz: (i - 1) * .2 });
        box(DESK.x, DESK.z - .35, 2.45, .95);
        A(Bx(4.3, 1.8, .08), '#c8a070', DESK.x, 3.1, z0 + .05)(Bx(4.5, .1, .14), '#8a6240', DESK.x, 4.05, z0 + .07)(Bx(4.5, .1, .14), '#8a6240', DESK.x, 2.15, z0 + .07);
        A(Bx(1.1, .34, .03), '#c8c8d0', 7.5, 3.3, z0 + .11, { rz: .1 })(Bx(.3, .36, .06), '#8a5a3a', 8.15, 3.34, z0 + .12, { rz: .1 })(Cy(.035, .035, .8, 6), '#8a5a3a', 9.0, 3.1, z0 + .12)(Bx(.34, .16, .14), '#6a6a74', 9.0, 3.52, z0 + .12)(Bx(.06, .8, .03), '#c8c8d0', 9.7, 3.1, z0 + .11)(Bx(.5, .06, .03), '#c8c8d0', 9.92, 2.73, z0 + .11);
        for (let i = 0; i < 3; i++) A(Cy(.03, .03, .5, 6), '#e8604c', 10.35 + i * .2, 3.25, z0 + .12)(Bx(.05, .22, .02), '#c8c8d0', 10.35 + i * .2, 2.9, z0 + .11);
        /* the table of things for tanks, and the workbench with its shavings */
        A(Bx(TBL.w, .1, TBL.d), '#e0c08a', TBL.x, TBL.h, TBL.z)(Bx(TBL.w - .2, .5, TBL.d - .16), '#3f8a9a', TBL.x, TBL.h - .3, TBL.z)(Bx(TBL.w * .96, .02, TBL.d * .8), '#2f6a7a', TBL.x, TBL.h + .06, TBL.z); for (const s of [-1, 1]) for (const q of [-1, 1]) A(Bx(.14, TBL.h, .14), '#8a6240', TBL.x + s * (TBL.w / 2 - .12), TBL.h / 2, TBL.z + q * (TBL.d / 2 - .12));
        box(TBL.x, TBL.z, TBL.w / 2, TBL.d / 2);
        const bx = -11.25, bz = 4.3; A(Bx(1.1, .12, 3.2), '#c89a64', bx, .92, bz)(Bx(.9, .5, 2.8), '#8a6240', bx, .58, bz); for (const q of [-1, 1]) A(Bx(.9, .9, .14), '#8a6240', bx, .45, bz + q * 1.45);
        A(Bx(.3, .22, .4), '#6a6a74', bx + .3, 1.09, bz + 1.2)(Cy(.02, .02, .4, 5), '#2a2a30', bx + .5, 1.1, bz + 1.2, { rz: PI / 2 })(Bx(.22, .14, .5), '#e8604c', bx - .1, 1.05, bz - .2, { ry: .3 })(Bx(.5, .06, 2.0), '#f0d8a8', bx + .15, 1.01, bz - .3, { ry: .12 });
        for (let i = 0; i < 9; i++) { const x = bx + .9 + ((i * 37) % 17) / 17 * 1.5, z = bz - 1.4 + ((i * 53) % 23) / 23 * 2.9; if (i % 3) A(To(.09 + (i % 2) * .04, .022, 8, 4.4), '#f0dca8', x, .08, z, { rx: PI / 2 + .5, ry: i }); else A(Cy(.2, .24, .025, 8), '#f0dca8', x, .013, z); }
        box(bx, bz, .65, 1.65);
        for (let i = 0; i < 5; i++) A(Bx(.14, 3.6 - (i % 2) * .5, .34), i % 2 ? '#e0c08a' : '#d0a870', -11.72, 1.8 - (i % 2) * .25, -1.9 + i * .38, { rz: -.09 });
        /* high windows over the tanks */
        const wins = []; for (const x of [-8.6, -3.9, .8]) { const y = 3.75, ww = 3.2, wh = 1.3; for (const s of [-1, 1]) A(Bx(ww + .3, .14, .16), '#f6e6b4', x, y + s * (wh / 2 + .07), z0 + .08)(Bx(.14, wh + .28, .16), '#f6e6b4', x + s * (ww / 2 + .07), y, z0 + .08); A(Bx(.07, wh, .1), '#f6e6b4', x, y, z0 + .08); wins.push([x, y, z0 + .03, ww, wh, 'trees']); }
        return { windows: wins };
      },
      layout(R, S, items, t) { const { Bx, Cy, Sp } = t, K = t.kit(), KG = t.kit(), A = window.NNDecorArt, buckets = new Map();
        const of = k => items.filter(i => k.includes(i.kind)), first = l => l.filter(i => i.season || i.festival).concat(l.filter(i => !i.season && !i.festival && !i.staple), l.filter(i => i.staple && !i.season && !i.festival));
        const tanks = of(['tank']), floors = first(of(['floor'])), walls = first(of(['wall'])), boards2 = first(of(['paper', 'flr'])), smalls = first(of(['orn', 'sub', 'back', 'light']));
        /* a real model, stood in place and then folded into the room's few merged meshes */
        /* The room keeps to a triangle budget whatever the day's shelf holds (WS_TRI for the pieces; the room itself is about 13,000):
           a piece that would go over it stays in its packing crate. Its name card, tag and sheet work as for any other piece. */
        const crates = []; S.tri = 0; S.crated = 0;
        const stand = (it, x, y, z, sc, ry) => S.jobs.push(() => { if (S.dead) return; const m = model(it.key); if (!m) return; m.position.set(x, y, z); m.scale.setScalar(sc); if (ry) m.rotation.y = ry; m.updateMatrixWorld(true);
          let n = 0; m.traverse(o => { if (o.isMesh && o.geometry && o.geometry.attributes.position) n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
          if (S.tri + n > WS_TRI) { freeModel(m); S.crated++; S.more++; const wall = it.kind === 'wall', small = it.kind === 'orn', w = small ? .34 : Math.max(.35, (it.w || 1) * sc * .8), d = wall ? .12 : small ? .34 : Math.max(.35, (it.d || 1) * sc * .8), h = wall ? Math.min(.9, w * .7) : small ? .28 : Math.min(.8, Math.max(.4, w * .6));
            crates.push({ geo: Bx(w, h, d), m: t.M(x, wall ? y : y + h / 2, z + (wall ? .06 : 0)), c: t.col('#c89a64') }, { geo: Bx(w + .06, h * .16, d + .06), m: t.M(x, wall ? y : y + h / 2, z + (wall ? .06 : 0)), c: t.col('#8a6240') }); return; }
          S.tri += n;
          m.traverse(o => { if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return; let b = buckets.get(o.material.uuid); if (!b) buckets.set(o.material.uuid, b = { mat: o.material, list: [] }); b.list.push({ geo: o.geometry, m: o.matrixWorld.clone(), c: null }); }); freeModel(m); });
        /* tanks along the back wall, at a showroom size so the whole range fits */
        { const shown = tanks.slice(0, 9), gap = .5, total = shown.reduce((a, i) => a + (i.w || 1), 0), sc = Math.min(.62, (15 - gap * (shown.length - 1)) / Math.max(1, total)); let x = -11.4; S.more += tanks.length - shown.length;
          for (const it of shown) { const w = (it.w || 1) * sc, d = (it.d || 1) * sc, cx = x + w / 2, z = z0 + .45 + d / 2; x += w + gap; stand(it, cx, .07, z, sc, 0); S.box(cx, z, w / 2 + .05, d / 2 + .1);
            S.tag(it, cx, 2.5, z0 + .07, { s: Math.min(1.1, Math.max(.86, w + .25)) }); S.piece(it, cx, z0 + .45 + d + .95, Math.max(1.15, w / 2 + .5), [cx, .9, z]); } }
        /* little rooms: two pieces on the floor and one on the wall each */
        { const units = floors.map(it => ((it.w || 1) > 1.6 ? 2 : 1)); let need = 0, fi = 0; { let u = 0; for (const q of units) { if (q === 2 && u % 2) u++; u += q; } need = Math.ceil(u / 2); }
          const nv = clamp(Math.max(need, walls.length), 3, 5), xs = VX[nv];
          for (let v = 0; v < nv; v++) { const vx = xs[v], col = VCOL[v % 5];
            K(Bx(3.8, .12, VZ1 - VZ0), col[1], vx, .06, (VZ0 + VZ1) / 2)(Bx(3.5, .125, VZ1 - VZ0 - .3), col[0], vx, .062, (VZ0 + VZ1) / 2)(Bx(3.8, 1.85, .12), col[0], vx, .925, VZ0)(Bx(3.9, .1, .22), '#8a6240', vx, 1.89, VZ0)(Bx(3.8, .3, .14), col[1], vx, .3, VZ0 + .01);
            S.box(vx, (VZ0 + VZ1) / 2 - .05, 1.92, (VZ1 - VZ0) / 2 + .08);
            const put = (it, x, wide) => { const sc = Math.min(1, (wide ? 3.5 : 1.75) / Math.max(.1, it.w || 1), 2.0 / Math.max(.1, it.d || 1)); stand(it, x, .12, .55, sc, 0); S.tag(it, x, .3, VZ1 + .3, { rx: -.75 }); S.piece(it, x, VZ1 + .45, wide ? 1.5 : 1.15, [x, .9, .55]); };
            let used = 0;
            if (fi < floors.length && units[fi] === 2) { put(floors[fi++], vx, true); used = 2; }
            else for (const s of walls[v] ? [-1, 1] : [-1.25, 0, 1.25]) { if (fi < floors.length && units[fi] === 1) { put(floors[fi++], vx + s * 1.0, false); used++; } }
            if (!used) aCard(S, vx, .75, .7, 1.3); else if (used === 1) aCard(S, vx + (walls[v] ? 1.0 : .6), .6, .7, 1.0);
            const wl = walls[v]; if (wl) { const sc = Math.min(1, 1.8 / Math.max(.1, wl.w || 1)), wy = 1.36; stand(wl, vx, wy, VZ0 + .07, sc, 0); S.tag(wl, vx, .62, VZ0 + .1, { s: .8 }); S.piece(wl, vx + (used === 2 ? 1.45 : 0), VZ1 + .45, .95, [vx, wy, VZ0]); } }
          S.more += (floors.length - fi) + Math.max(0, walls.length - nv); }
        /* sample boards: wallpapers and floors, lying on low sloped stands so nothing behind them is hidden */
        { const shown = boards2.slice(0, 6), n = Math.max(shown.length, 2), step = Math.min(1.45, 6.2 / n), TILT = -1.0; S.more += boards2.length - shown.length;
          for (let i = 0; i < n; i++) { const x = -10.0 + i * step, it = shown[i], st = it ? stateOf(it) : 'more';
            K(Bx(1.0, .46, .7), '#8a6240', x, .23, EZ - .1)(Bx(1.2, .07, 1.44), '#b88858', x, .82, EZ, { rx: TILT + PI / 2 })(Bx(1.2, .1, .1), '#8a6240', x, .5, EZ + .62); for (const s of [-1, 1]) K(Bx(.08, .62, .5), '#8a6240', x + s * .5, .62, EZ - .32); S.box(x, EZ, .6, .62);
            if (!it) { S.tags.push({ st: 'more', x, y: .87, z: EZ + .03, s: 1.05, rx: TILT }); continue; } S.piece(it, x, EZ + 1.15, .9, [x, .9, EZ]);
            if (st === 'sold') { S.tags.push({ it, st: 'sold', x, y: .87, z: EZ + .03, s: 1.1, rx: TILT }); continue; }
            const tex = it.kind === 'paper' ? A.wallTex(it.id) : A.floorTex(it.id);
            if (tex) { const m = new T.Mesh(new T.PlaneGeometry(1.06, 1.3), new T.MeshLambertMaterial({ map: tex })); m.position.set(x, .87, EZ + .03); m.rotation.x = TILT; S.add(m, true); }
            S.tag(it, x, .3, EZ + .92, { rx: -.75, s: .95 }); } }
        /* the table of things for tanks: ornaments (shown large), floors and backdrops as swatches, lights as bulbs */
        { const shown = smalls.slice(0, 9), step = Math.min(.95, (TBL.w - .6) / Math.max(1, shown.length)), y = TBL.h + .07, fz = TBL.z + TBL.d / 2; S.more += smalls.length - shown.length;
          shown.forEach((it, i) => { const x = TBL.x + (i - (shown.length - 1) / 2) * step, st = stateOf(it), row = E().itemRow(it.key) || {};
            S.piece(it, x, fz + .75, .9, [x, y + .3, TBL.z]); S.tags.push({ it, st, small: true, x, y: .5, z: fz + .05, s: Math.min(.66, step * .94), us: Math.min(1.2, step * 1.9), uy: i % 2 ? .22 : .6 }); if (st === 'sold') return;
            K(Cy(.3, .32, .05, 12), '#fffaf0', x, y + .02, TBL.z);
            if (it.kind === 'orn') stand(it, x, y + .05, TBL.z, 2.4, 0);
            else if (it.kind === 'light') { K(Cy(.08, .1, .18, 8), '#6a6a74', x, y + .14, TBL.z); KG(Sp(.16, 10, 7), row.color || '#ffe9b0', x, y + .36, TBL.z); }
            else { const tex = it.kind === 'sub' ? A.subTex(it.id) : A.backdrop(it.id), bw = it.kind === 'sub' ? .56 : .74, bh = it.kind === 'sub' ? .56 : .42; K(Bx(bw + .08, bh + .08, .04), '#fffaf0', x, y + .36, TBL.z - .02, { rx: -.35 });
              if (tex) { const m = new T.Mesh(new T.PlaneGeometry(bw, bh), new T.MeshLambertMaterial({ map: tex })); m.position.set(x, y + .365, TBL.z + .005); m.rotation.x = -.35; S.add(m, true); } } }); }
        S.add(new T.Mesh(K.geo(), t.lamV)); if (KG.ps.length) S.add(new T.Mesh(KG.geo(), t.basV));
        S.jobs.push(() => { if (S.dead) return; for (const b of buckets.values()) { const m = new T.Mesh(t.merge(b.list), b.mat); if (b.mat.transparent) m.renderOrder = 5; S.add(m); } buckets.clear(); if (crates.length) { S.add(new T.Mesh(t.merge(crates), t.lamD)); crates.length = 0; } });
      } };
  }

  /* ---------- Barnaby's General Store: a warm, cluttered harbour shop ----------
     Not one of NN_ECON.SHOPS (it has no shelf that changes): Barnaby buys your catch at the long counter, and sells bait
     from the barrel, crab pots from the stack by the door and the Hourglass Spell from under its glass dome. Every price,
     every purchase and the Sell screen are game.js's own (X.storeInfo, X.openShop, X.talkBarnaby): nothing is worked out
     here. What changes while you are inside (prices you can pay, pots owned, the wanted list, family arriving) is only
     the price cards and the chalkboard, repainted by the room's usual twelve-second check. */
  const genInfo = () => { try { return X.storeInfo ? X.storeInfo() : null; } catch (e) { return null; } };
  const genHot = () => { try { return X.hotToday ? X.hotToday() : []; } catch (e) { return []; } };
  const genSig = () => { const I = genInfo() || {}; return [todayIdx(), genHot().join(), I.bait, I.bait5, I.spell, I.have, I.alone ? 1 : 0, I.next, I.potN, I.potMax, I.potCost, I.potNeed ? 1 : 0, X.wallet.canPay(I.bait || 0) ? 1 : 0, X.wallet.canPay(I.spell || 0) ? 1 : 0, X.wallet.canPay(I.potCost || 0) ? 1 : 0].join('|'); };
  const genThing = id => (X.BYID && X.BYID[id]) || (X.FINDS && X.FINDS[id]) || null;
  const genHave = id => X.BYID && X.BYID[id] ? (X.save.bag || []).filter(it => it.f === id).length : ((X.save.pack || {})[id] || 0);
  /* the "Wanted today" chalkboard: one small picture painted when the list changes */
  function paintWanted(R) {
    const wv = R.wanted; if (!wv) return; const g = wv.g, Wc = wv.cv.width, Hc = wv.cv.height, ids = genHot().filter(genThing);
    g.fillStyle = '#263a31'; g.fillRect(0, 0, Wc, Hc);
    for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(255,255,255,${.018 + (i % 4) * .008})`; g.beginPath(); g.ellipse(((i * 61) % 97) / 97 * Wc, ((i * 37) % 53) / 53 * Hc, 50 + (i % 5) * 22, 12 + (i % 3) * 8, (i % 7) * .4, 0, 7); g.fill(); }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff6dc'; g.font = `700 46px ${FONT}`; g.fillText('Wanted today', Wc / 2, 40);
    g.strokeStyle = 'rgba(255,246,220,.75)'; g.lineWidth = 3; g.setLineDash([16, 7]); g.beginPath(); g.moveTo(Wc / 2 - 150, 68); g.lineTo(Wc / 2 + 150, 68); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#ffd98a'; g.font = `600 23px ${FONT}`; g.fillText('Barnaby pays double', Wc / 2, 90);
    if (!ids.length) { g.fillStyle = '#fff6dc'; g.font = `600 26px ${FONT}`; g.fillText('Nothing chalked up yet', Wc / 2, Hc / 2 + 20); }
    ids.slice(0, 3).forEach((id, i, a) => { const f = genThing(id), cw = Wc / a.length, cx = cw * (i + .5), bw = Math.min(150, cw - 24), by = 112;
      g.fillStyle = 'rgba(255,246,220,.92)'; g.strokeStyle = '#fff6dc'; g.lineWidth = 3; g.beginPath(); g.roundRect(cx - bw / 2, by, bw, 112, 12); g.fill();
      try { if (X.BYID[id] && window.NNFishArt) { const p = NNFishArt.portrait(f, 200), k = Math.min((bw - 12) / p.width, 100 / p.height); g.drawImage(p, cx - p.width * k / 2, by + 56 - p.height * k / 2, p.width * k, p.height * k); }
        else if (window.NNFindArt) { const p = NNFindArt.portrait(f, 200), k = 100 / p.height; g.drawImage(p, cx - p.width * k / 2, by + 6, p.width * k, p.height * k); } } catch (e) {}
      g.fillStyle = '#fff6dc'; const words = String(f.name).split(' '), lines = ['']; g.font = `600 ${a.length > 2 ? 21 : 24}px ${FONT}`;
      for (const wd of words) { const cur = lines[lines.length - 1], nx = cur ? cur + ' ' + wd : wd; if (cur && g.measureText(nx).width > cw - 14) lines.push(wd); else lines[lines.length - 1] = nx; }
      lines.slice(0, 2).forEach((ln, k) => g.fillText(ln, cx, by + 134 + k * 25)); });
    g.fillStyle = 'rgba(255,246,220,.7)'; g.font = `500 18px ${FONT}`; g.fillText('the same for all the family \u00b7 new each island day', Wc / 2, Hc - 18);
    wv.tex.needsUpdate = true;
  }
  /* reading the chalkboard: the same list with what he pays, where each one lives once you know, and how many you carry */
  function openWanted() {
    X.AU.sfx('ui');
    X.openPanel('Wanted today', null, 'wanted', () => { const ids = genHot().filter(genThing), hot = (E().SELL || {}).hot || 2;
      if (!ids.length) return '<p>Nothing is chalked up today.</p>';
      return `<p class="small">\ud83d\udd25 Barnaby pays <b>${hot === 2 ? 'double' : hot + ' times'}</b> for these until the island day turns. The list is the same for the whole family.</p>` + ids.map(id => { const f = genThing(id), fish = !!X.BYID[id], n = genHave(id);
        let pay = 0, home = ''; try { pay = fish ? Math.round(E().sellFish(f) * hot) : X.findPrice(id); } catch (e) {} try { home = fish && X.homeLine ? X.homeLine(id) : ''; } catch (e) {}
        return `<div class="row gs-want">${fish ? X.portraitTag(id, 84) : X.findTag(id, 60)}<div class="grow"><b>${esc(f.name)}</b><small>${pay ? `${fish ? 'About ' : ''}\ud83d\udc1a ${pay.toLocaleString()} today${fish ? ', more for a big one' : ''}` : 'Double price today'}${home ? ' \u00b7 ' + esc(home) : ''}${n ? `<br><b class="gs-have">You are carrying ${n}.</b>` : ''}</small></div>${X.wikiBtn ? X.wikiBtn(fish ? 'fish' : 'find', id) : ''}</div>`; }).join('') +
        (ids.some(genHave) ? '<div class="btns"><button class="btn p" data-gssell>Sell at the counter</button></div>' : ''); },
      e => { const b = e.target.closest('button'); if (b && b.dataset.gssell !== undefined) X.openShop('sell'); });
  }
  function generalDef() {
    const t = tools(), W = 12, D = 9, H = 4.4, z0 = -D / 2;
    const CT = { x: 2.9, z: -2.55, w: 5.5, d: .85, h: 1.0 }, CB = { x: -3.6, y: 2.45, w: 3.3, h: 2.06 }, BR = { x: -.95, z: -3.6 }, SP = { x: -3.5, z: .3 }, PT = { x: 3.1, z: 3.45 }, ST = { x: -5.05, z: 2.75 }, TB = { x: 4.0, z: .75 };
    const BIN = { name: 'Barnaby', inside: true };
    return { w: W, d: D, h: H, shop: { who: 'Barnaby', keeper: 'general', name: 'Barnaby\u2019s General Store' }, bg: '#1a120b', sky: '#fff0d8', gnd: '#8a6a50', trim: '#fff6e4', beam: '#8a4a2a', mat: '#3f7a6a', mat2: '#f6e6b4',
      floor: t.ctex(256, 256, boards('#a87848', 'rgba(60,32,14,.5)', 6, true), true), fr: 4.5, wall: t.ctex(256, 256, boards('#f2dfb4', 'rgba(140,96,50,.32)', 8, false), true), wr: 4,
      dl: 16.5, pl: .5, tz: -.9, pu: .8, near: .96, see: 7.8, lead: 1.2, sign: [-2.2, 3.6], keeper: [3.3, -3.55, -1.5], keeperTop: 2.45,
      keeperModel: () => X.A.npc('otter'),
      keeperTalk: (kg, scene) => { if (!X.talkBarnaby) return; BIN.g = kg; BIN.scene = scene; BIN.x = kg.position.x; BIN.z = kg.position.z; X.talkBarnaby(BIN); },
      signName: 'Notices',
      signGo: () => { const I = genInfo(); X.say('Pinned by the door', `${I ? I.where : ''}\nHere at the General Store: Barnaby buys your fish and finds at the counter, and keeps bait, crab pots and the Hourglass Spell.`); },
      signCard: () => '<b>Notices</b><small>where rods, clothes and furniture are sold now</small>',
      dress(A, GL, R, t, box, lb) { const { Bx, Cy, Sp, Co, To } = t, GS = t.kit(), pts = R.pts, ty = CT.h + .1;
        /* the long selling counter: scales at one end, the till at the other, sweets and a ship in a bottle between */
        A(Bx(CT.w, CT.h, CT.d), '#3f7a6a', CT.x, CT.h / 2, CT.z)(Bx(CT.w + .2, .1, CT.d + .2), '#c89a64', CT.x, CT.h + .05, CT.z)(Bx(CT.w + .04, .14, CT.d + .04), '#2f5a4e', CT.x, .07, CT.z);
        for (let i = 0; i < 8; i++) A(Bx(.06, .8, .03), '#5a9a88', CT.x - CT.w / 2 + .35 + i * (CT.w - .7) / 7, .52, CT.z + CT.d / 2 + .01);
        for (let i = 0; i < 7; i++) A(Sp(.07, 7, 5), i % 2 ? '#ffd8c8' : '#fff6e4', CT.x - CT.w / 2 + .75 + i * (CT.w - 1.5) / 6, .93, CT.z + CT.d / 2 + .03, { sy: .8, sz: .4 });
        { const x = CT.x - CT.w / 2 + .85, z = CT.z;
          A(Bx(.56, .08, .32), '#3a3a42', x, ty + .04, z)(Cy(.035, .05, .66, 6), '#c8a35a', x, ty + .4, z)(Sp(.05, 6, 5), '#c8a35a', x, ty + .76, z)(Bx(.92, .04, .05), '#c8a35a', x, ty + .7, z, { rz: .09 });
          A(Cy(.21, .13, .07, 10), '#d8dde6', x - .43, ty + .4, z)(Cy(.21, .13, .07, 10), '#d8dde6', x + .43, ty + .48, z)(Bx(.014, .28, .014), '#c8a35a', x - .43, ty + .54, z)(Bx(.014, .26, .014), '#c8a35a', x + .43, ty + .62, z);
          A(Sp(.12, 8, 6), '#6fa8c8', x - .43, ty + .5, z, { sx: 1.5, sy: .6, sz: .5 })(Co(.08, .14, 4), '#6fa8c8', x - .66, ty + .5, z, { rz: -PI / 2, sz: .3 })(Cy(.05, .06, .1, 6), '#c8a35a', x + .38, ty + .57, z)(Cy(.035, .045, .07, 6), '#e8b040', x + .5, ty + .555, z + .05); }
        { const x = CT.x + CT.w / 2 - .95, z = CT.z;
          A(Bx(.66, .3, .52), '#8a4a2a', x, ty + .15, z)(Bx(.54, .28, .3), '#a85a32', x, ty + .42, z - .06, { rx: -.32 })(Bx(.6, .07, .06), '#e8b040', x, ty + .08, z + .28)(Sp(.035, 6, 5), '#fff6e4', x, ty + .08, z + .32)(Bx(.24, .16, .02), '#fffaf0', x, ty + .7, z - .14)(Bx(.03, .14, .03), '#3a3a42', x, ty + .58, z - .14);
          for (let i = 0; i < 6; i++) A(Cy(.038, .038, .03, 6), i === 5 ? '#e8604c' : '#fff6e4', x - .16 + (i % 3) * .16, ty + .4 + Math.floor(i / 3) * .1, z + .12 - Math.floor(i / 3) * .035, { rx: PI / 2 - .32 });
          A(Sp(.1, 8, 6), '#e8b040', x - .62, ty + .07, z + .16, { sy: .8 })(Sp(.03, 5, 4), '#3a3a42', x - .62, ty + .17, z + .16); }
        for (const [jx, c] of [[CT.x - .55, '#c8443a'], [CT.x - .1, '#3f6fb0']]) { GS(Cy(.17, .17, .36, 10), null, jx, ty + .18, CT.z - .05); A(Cy(.14, .14, .05, 10), c, jx, ty + .39, CT.z - .05)(Sp(.04, 5, 4), c, jx, ty + .44, CT.z - .05);
          for (let i = 0; i < 9; i++) A(Sp(.05, 6, 5), CLOTH[(i * 5 + (jx > CT.x - .3 ? 2 : 0)) % 12], jx + Math.cos(i * 2.4) * .08, ty + .06 + (i % 4) * .075, CT.z - .05 + Math.sin(i * 2.4) * .08); }
        { const x = CT.x + .75, y = ty + .2, z = CT.z - .08;   /* the ship in a bottle */
          GS(Cy(.17, .17, .52, 10), null, x, y, z, { rz: PI / 2 })(Cy(.06, .1, .2, 8), null, x + .36, y, z, { rz: -PI / 2 }); A(Cy(.065, .065, .06, 8), '#b08a5a', x + .48, y, z, { rz: PI / 2 })(Bx(.12, .06, .3), '#8a5a34', x - .16, ty + .03, z)(Bx(.12, .06, .3), '#8a5a34', x + .16, ty + .03, z);
          A(Bx(.26, .05, .08), '#7a4a28', x - .02, y - .08, z)(Cy(.008, .008, .2, 4), '#3a2416', x - .02, y + .03, z)(Co(.07, .16, 3), '#fffaf0', x + .02, y + .03, z, { sz: .3 })(Co(.05, .1, 3), '#fffaf0', x - .09, y + .01, z, { sz: .3 })(Bx(.3, .02, .14), '#5a9ad0', x - .02, y - .12, z); }
        box(CT.x, CT.z - .45, CT.w / 2 + .1, .92);
        pts.push({ x: CT.x - 1.35, z: CT.z + 1.05, r: 1.45, label: 'Sell', tap: [CT.x - 1.7, 1.25, CT.z], tr: 70, go: () => { X.AU.sfx('ui'); X.openShop('sell'); },
          card: () => { const s = X.save, n = (s.bag || []).length + Object.values(s.pack || {}).reduce((a, b) => a + b, 0); return `<b>The selling counter</b><small>${n ? `${n} thing${n > 1 ? 's' : ''} in your bag and pockets to weigh` : 'nothing in your bag or pockets just now'}</small>`; } });
        /* shelves behind the counter: tins, boxes, jars, a lantern or two */
        for (const y of [2.1, 3.0]) { A(Bx(5.2, .08, .44), '#8a5a34', CT.x, y, z0 + .25); for (const ex of [-2.55, 0, 2.55]) A(Bx(.08, .3, .36), '#6a4428', CT.x + ex, y - .18, z0 + .22);
          for (let i = 0; i < 11; i++) { const c = CLOTH[(i * 5 + (y > 2.5 ? 3 : 0)) % 12], x = CT.x - 2.3 + i * .46, k = (i + (y > 2.5 ? 1 : 0)) % 4;
            if (k === 0) A(Cy(.13, .13, .3, 8), c, x, y + .19, z0 + .27)(Cy(.135, .135, .05, 8), '#fffaf0', x, y + .19, z0 + .27);
            else if (k === 1) A(Bx(.3, .24 + (i % 2) * .14, .26), c, x, y + .16 + (i % 2) * .07, z0 + .27);
            else if (k === 2) { A(Cy(.1, .12, .06, 6), '#3a3a42', x, y + .07, z0 + .27)(Co(.13, .1, 6), '#3a3a42', x, y + .4, z0 + .27); GL(Cy(.09, .09, .26, 6), '#ffe2a0', x, y + .23, z0 + .27); }
            else A(To(.11, .045, 10), '#e8dcc0', x, y + .09, z0 + .27, { rx: PI / 2 })(To(.09, .045, 10), '#e8dcc0', x, y + .17, z0 + .27, { rx: PI / 2 }); } }
        /* the "Wanted today" chalkboard */
        A(Bx(CB.w + .3, CB.h + .3, .08), '#7a5234', CB.x, CB.y, z0 + .05)(Bx(CB.w + .24, .07, .2), '#8a5a34', CB.x, CB.y - CB.h / 2 - .14, z0 + .14);
        for (const [dx, c] of [[-.9, '#fffaf0'], [-.7, '#ffd0e0'], [.8, '#ffe070']]) A(Bx(.16, .04, .04), c, CB.x + dx, CB.y - CB.h / 2 - .09, z0 + .18, { ry: dx });
        A(Bx(.2, .08, .12), '#d8c8a8', CB.x + 1.2, CB.y - CB.h / 2 - .07, z0 + .18);
        { const cv = document.createElement('canvas'); cv.width = 512; cv.height = 320; const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
          const m = new T.Mesh(new T.PlaneGeometry(CB.w, CB.h), new T.MeshBasicMaterial({ map: tex })); m.position.set(CB.x, CB.y, z0 + .1); R.scene.add(m); R.wanted = { cv, g: cv.getContext('2d'), tex }; }
        pts.push({ x: CB.x, z: z0 + 1.55, r: 1.5, label: 'Read', tap: [CB.x, CB.y, z0 + .1], tr: 90, go: openWanted,
          card: () => { const ids = genHot().filter(genThing); return `<b>Wanted today</b><small>${ids.length ? ids.map(id => esc(genThing(id).name)).join(', ') + ' \u00b7 double price' : 'nothing chalked up yet'}</small>`; } });
        /* a small window on the harbour, and the bait barrel under it */
        const wx = BR.x, wy = 2.95, ww = 1.5, wh = 1.2; for (const s of [-1, 1]) A(Bx(ww + .34, .16, .18), '#fff6e4', wx, wy + s * (wh / 2 + .08), z0 + .09)(Bx(.16, wh + .3, .18), '#fff6e4', wx + s * (ww / 2 + .08), wy, z0 + .09);
        A(Bx(.07, wh, .1), '#fff6e4', wx, wy, z0 + .08)(Bx(ww + .5, .1, .36), '#c89a64', wx, wy - wh / 2 - .2, z0 + .18)(Cy(.1, .13, .2, 8), '#b0704a', wx + .5, wy - wh / 2 - .05, z0 + .22)(Sp(.15, 7, 5), '#5a9a3a', wx + .5, wy - wh / 2 + .14, z0 + .22);
        A(Cy(.46, .4, .9, 12), '#a8784a', BR.x, .45, BR.z)(To(.43, .035, 14), '#4a4a54', BR.x, .25, BR.z, { rx: PI / 2 })(To(.46, .035, 14), '#4a4a54', BR.x, .7, BR.z, { rx: PI / 2 })(Cy(.42, .42, .04, 12), '#4a3020', BR.x, .89, BR.z);
        for (let i = 0; i < 8; i++) { const a = i * 2.4, r = .1 + (i % 3) * .1; A(To(.07, .024, 8, PI * 1.3), i % 2 ? '#f08a9a' : '#e0708a', BR.x + Math.cos(a) * r, .93, BR.z + Math.sin(a) * r, { rx: PI / 2, ry: a * 1.7 }); }
        A(Cy(.09, .06, .16, 8), '#d8dde6', BR.x + .3, 1.0, BR.z + .12, { rz: -.7 })(Cy(.022, .022, .34, 5), '#8a5a34', BR.x + .5, 1.13, BR.z + .12, { rz: -1.0 });
        box(BR.x, BR.z, .52, .52); lb('Bait', BR.x, 1.62, BR.z, { h: .28 });
        pts.push({ x: BR.x, z: BR.z + 1.1, r: 1.1, label: 'Buy', tap: [BR.x, .8, BR.z], go: () => { X.AU.sfx('ui'); X.openShop('buy', 'bait'); },
          card: () => { const I = genInfo(); return I ? `<b>Wriggly bait</b><span class="sc-price${X.wallet.canPay(I.bait) ? '' : ' short'}">\ud83d\udc1a ${I.bait.toLocaleString()}</span><i class="sc-own">you have ${I.have}</i><small>five for \ud83d\udc1a ${I.bait5.toLocaleString()} \u00b7 draws fish, and raises rare odds for a minute</small>` : ''; } });
        /* the Hourglass Spell: on velvet, under a glass dome, glowing */
        A(Cy(.3, .4, .86, 10), '#6a4a2a', SP.x, .43, SP.z)(Cy(.5, .6, .42, 14), '#6a3a9a', SP.x, .74, SP.z)(To(.6, .028, 16), '#f0c040', SP.x, .54, SP.z, { rx: PI / 2 })(Cy(.5, .5, .05, 14), '#7a44ae', SP.x, .96, SP.z)(Sp(.3, 10, 6), '#8a4ac0', SP.x, .99, SP.z, { sy: .22 })(To(.45, .03, 16), '#f0c040', SP.x, .99, SP.z, { rx: PI / 2 });
        A(Cy(.2, .2, .05, 10), '#e8b040', SP.x, 1.09, SP.z)(Cy(.2, .2, .05, 10), '#e8b040', SP.x, 1.75, SP.z)(Sp(.05, 6, 5), '#e8b040', SP.x, 1.81, SP.z); for (let i = 0; i < 3; i++) { const a = i * 2.094 + .5; A(Cy(.018, .018, .62, 5), '#e8b040', SP.x + Math.cos(a) * .17, 1.42, SP.z + Math.sin(a) * .17); }
        A(Co(.15, .3, 10), '#bfe8f4', SP.x, 1.27, SP.z)(Co(.15, .3, 10), '#bfe8f4', SP.x, 1.57, SP.z, { rx: PI });
        GS(new T.SphereGeometry(.47, 14, 7, 0, PI * 2, 0, PI / 2), null, SP.x, .99, SP.z, { sy: 2.1 });
        GL(Co(.125, .12, 8), '#ffd060', SP.x, 1.18, SP.z)(Cy(.135, .09, .08, 8), '#ffd060', SP.x, 1.66, SP.z)(Cy(.012, .012, .3, 4), '#fff0b0', SP.x, 1.4, SP.z);
        { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d'), r = g.createRadialGradient(32, 32, 2, 32, 32, 32); r.addColorStop(0, 'rgba(255,236,170,.95)'); r.addColorStop(.35, 'rgba(240,190,255,.42)'); r.addColorStop(1, 'rgba(160,110,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
          const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; const sp = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, blending: T.AdditiveBlending })); sp.position.set(SP.x, 1.42, SP.z); sp.scale.setScalar(1.75); sp.renderOrder = 6; R.scene.add(sp); R.spellGlow = sp; }
        box(SP.x, SP.z, .58, .58); lb('Hourglass Spell', SP.x, 2.42, SP.z, { h: .28 });
        pts.push({ x: SP.x, z: SP.z + 1.05, r: 1.2, label: 'Look', tap: [SP.x, 1.4, SP.z], tr: 60, go: () => { X.AU.sfx('ui'); X.openShop('buy', 'spell'); },
          card: () => { const I = genInfo(); return I ? `<b>Hourglass Spell</b><span class="sc-price${I.alone && X.wallet.canPay(I.spell) ? '' : ' short'}">\ud83d\udc1a ${I.spell.toLocaleString()}</span><small>${I.alone ? `skips ahead to ${esc(I.next)} \u00b7 only when you are alone on the island` : 'it will not take while family are on the island'}</small>` : ''; } });
        /* crab pots stacked by the door */
        for (const [dx, y, dz] of [[-.43, .27, 0], [.43, .27, .05], [0, .8, .02]]) { const x = PT.x + dx, z = PT.z + dz; A(Cy(.38, .38, .5, 10), '#b08a5a', x, y, z, { rx: PI / 2 })(Cy(.13, .13, .52, 8), '#3a2a1a', x, y, z, { rx: PI / 2 }); for (const e of [-.2, 0, .2]) A(To(.385, .028, 12), '#4a4a54', x, y, z + e); }
        A(To(.2, .055, 10), '#e8dcc0', PT.x + .05, 1.21, PT.z, { rx: PI / 2 })(Sp(.13, 8, 6), '#e8483a', PT.x + .78, .13, PT.z + .3)(Sp(.131, 8, 6), '#fffaf0', PT.x + .78, .1, PT.z + .3, { sy: .5 });
        box(PT.x, PT.z, .88, .42); lb('Crab pots', PT.x, 1.72, PT.z, { h: .28 });
        pts.push({ x: PT.x, z: PT.z - 1.0, r: 1.2, label: 'Buy', tap: [PT.x, .7, PT.z], tr: 56, go: () => { X.AU.sfx('ui'); X.openShop('buy', 'pot'); },
          card: () => { const I = genInfo(); if (!I) return ''; return `<b>Crab pots</b>${I.potCost != null ? `<span class="sc-price${X.wallet.canPay(I.potCost) ? '' : ' short'}">\ud83d\udc1a ${I.potCost.toLocaleString()}</span>` : ''}<i class="sc-own">you own ${I.potN} of ${I.potMax}</i>${I.potNeed ? `<small>More pots need ${I.potNeed}.</small>` : I.potCost != null ? '<small>drop one in any water and see what crawls in</small>' : ''}`; } });
        /* the sleepy stove with its kettle, and a basket of logs */
        A(Cy(.48, .54, 1.0, 12), '#3a3a42', ST.x, .78, ST.z)(Cy(.56, .56, .08, 12), '#2a2a30', ST.x, 1.32, ST.z)(Cy(.4, .5, .12, 12), '#2a2a30', ST.x, .26, ST.z)(Cy(.13, .13, 3.0, 8), '#2a2a30', ST.x, 2.85, ST.z)(Sp(.17, 8, 6), '#c8603e', ST.x + .1, 1.49, ST.z + .08, { sy: .8 })(Co(.04, .2, 5), '#c8603e', ST.x + .3, 1.53, ST.z + .08, { rz: -1.1 })(To(.1, .015, 8, PI), '#3a3a42', ST.x + .1, 1.6, ST.z + .08);
        for (let i = 0; i < 3; i++) { const a = i * 2.1 + .5; A(Cy(.05, .06, .26, 5), '#2a2a30', ST.x + Math.cos(a) * .4, .13, ST.z + Math.sin(a) * .4); }
        GL(Bx(.4, .3, .05), '#ff9a3a', ST.x + .1, .74, ST.z + .5, { ry: .2 })(Bx(.26, .16, .06), '#ffd070', ST.x + .1, .7, ST.z + .51, { ry: .2 }); for (let i = 0; i < 3; i++) A(Bx(.035, .32, .07), '#2a2a30', ST.x - .02 + i * .13, .74, ST.z + .52, { ry: .2 });
        A(Cy(.36, .28, .42, 10), '#b88858', ST.x + .25, .21, ST.z - 1.2); for (let i = 0; i < 4; i++) A(Cy(.1, .1, .62, 7), i % 2 ? '#8a6240' : '#a8784a', ST.x + .13 + i * .09, .48 + (i % 2) * .08, ST.z - 1.2, { rz: PI / 2 - .3 + i * .2, ry: i * .7 });
        box(ST.x, ST.z, .62, .62); box(ST.x + .25, ST.z - 1.2, .4, .4);
        /* the left wall: a cupboard with shelves of rope, tins and lanterns over it */
        A(Bx(.8, .95, 3.4), '#c89a64', -5.58, .475, -2.1)(Bx(.9, .07, 3.5), '#8a5a34', -5.56, .98, -2.1); for (let i = 0; i < 4; i++) A(Bx(.03, .7, .74), '#a87a4a', -5.17, .48, -3.38 + i * .85)(Sp(.035, 6, 5), '#e8b040', -5.14, .55, -3.1 + i * .85);
        for (const y of [1.75, 2.6, 3.45]) { A(Bx(.44, .08, 3.4), '#8a5a34', -5.76, y, -2.1); for (let i = 0; i < 7; i++) { const z = -3.55 + i * .48, c = CLOTH[(i * 7 + Math.round(y * 3)) % 12], k = (i + Math.round(y * 2)) % 4;
          if (k === 0) A(To(.15, .05, 10), '#e8dcc0', -5.74, y + .21, z, { ry: PI / 2 });
          else if (k === 1) A(Cy(.12, .12, .28, 8), c, -5.74, y + .18, z);
          else if (k === 2) { A(Cy(.1, .12, .06, 6), '#3a3a42', -5.74, y + .07, z)(Co(.13, .1, 6), '#3a3a42', -5.74, y + .4, z); GL(Cy(.09, .09, .26, 6), '#ffe2a0', -5.74, y + .23, z); }
          else A(Bx(.26, .2 + (i % 2) * .12, .3), c, -5.74, y + .14 + (i % 2) * .06, z); } }
        A(Sp(.2, 8, 6), '#6fb89a', -5.55, 1.2, -3.3)(Sp(.16, 8, 6), '#5a9ad0', -5.5, 1.16, -2.85)(Cy(.16, .2, .3, 8), '#b0704a', -5.55, 1.16, -.9)(Sp(.2, 7, 5), '#5a9a3a', -5.55, 1.42, -.9);
        box(-5.58, -2.1, .46, 1.78);
        /* the right wall: a tall shelf of sweet jars and tins, a life ring, an oar, sacks and a crate */
        A(Bx(.1, 2.7, 2.4), '#7a5234', 5.9, 1.35, .3)(Bx(.5, .1, 2.5), '#8a5a34', 5.72, 2.72, .3)(Bx(.5, .5, 2.4), '#c89a64', 5.72, .25, .3); for (const sz of [-1, 1]) A(Bx(.46, 2.7, .08), '#8a5a34', 5.74, 1.35, .3 + sz * 1.2);
        for (const y of [.5, 1.25, 2.0]) { A(Bx(.46, .07, 2.36), '#8a5a34', 5.74, y, .3); for (let i = 0; i < 5; i++) { const z = -.62 + i * .46, c = CLOTH[(i * 5 + Math.round(y * 4)) % 12];
          if ((i + Math.round(y * 4)) % 2) { GS(Cy(.15, .15, .32, 8), null, 5.72, y + .2, z); A(Cy(.12, .12, .05, 8), c, 5.72, y + .39, z); for (let k = 0; k < 5; k++) A(Sp(.05, 5, 4), CLOTH[(k * 3 + i) % 12], 5.72 + Math.cos(k * 2.2) * .06, y + .1 + k * .05, z + Math.sin(k * 2.2) * .06); }
          else A(Cy(.13, .13, .3, 8), c, 5.72, y + .19, z)(Cy(.135, .135, .06, 8), '#fffaf0', 5.72, y + .19, z); } }
        box(5.72, .3, .36, 1.3);
        A(To(.36, .11, 14), '#fffaf0', 5.88, 3.3, -2.0, { ry: PI / 2 }); for (let i = 0; i < 4; i++) A(To(.36, .115, 4, .5), '#e8483a', 5.88, 3.3, -2.0, { ry: PI / 2, rz: i * PI / 2 + .55 });
        A(Bx(.08, 3.0, .12), '#c89a64', 5.88, 2.3, 2.3, { rx: .35 })(Bx(.06, .8, .3), '#e8604c', 5.88, 3.55, 2.8, { rx: .35 });
        A(Sp(.44, 9, 7), '#e8dcc0', 5.2, .36, 2.5, { sy: .85 })(Sp(.4, 9, 7), '#dccfae', 5.3, .34, 3.3, { sy: .85 })(Co(.12, .2, 6), '#e8dcc0', 5.2, .78, 2.5)(Co(.11, .18, 6), '#dccfae', 5.3, .72, 3.3)(Bx(.6, .6, .6), '#c89a64', 4.55, .3, 3.75, { ry: .2 })(Bx(.64, .07, .64), '#8a6240', 4.55, .6, 3.75, { ry: .2 });
        box(5.15, 2.95, .6, .85);
        /* a round table of odds and ends in the middle of the floor */
        A(Cy(.78, .78, .08, 14), '#c89a64', TB.x, .74, TB.z)(Cy(.14, .34, .72, 8), '#8a6240', TB.x, .36, TB.z)(Cy(.5, .5, .04, 12), '#c8443a', TB.x, .79, TB.z);
        for (let i = 0; i < 6; i++) { const r = i < 3 ? 0 : 1, k = i < 3 ? i : i - 3; A(Cy(.1, .1, .2, 8), CLOTH[(i * 5 + 1) % 12], TB.x - .42 + k * .21 + r * .105, .91 + r * .2, TB.z + .2)(Cy(.105, .105, .05, 8), '#fffaf0', TB.x - .42 + k * .21 + r * .105, .91 + r * .2, TB.z + .2); }
        A(Sp(.16, 8, 6), '#d8b078', TB.x + .4, .96, TB.z - .2)(Cy(.12, .15, .06, 6), '#3a3a42', TB.x - .2, .84, TB.z - .3)(Co(.16, .12, 6), '#3a3a42', TB.x - .2, 1.24, TB.z - .3)(To(.08, .012, 8), '#3a3a42', TB.x - .2, 1.34, TB.z - .3); GL(Cy(.11, .11, .32, 6), '#ffe2a0', TB.x - .2, 1.03, TB.z - .3);
        box(TB.x, TB.z, .72, .72);
        /* nets and glass floats slung along the back wall, a rug */
        for (let i = 0; i < 6; i++) { const cx = -5 + i * 2; for (const [r, dy] of [[1.0, 0], [.72, .02], [.42, .04]]) A(To(r, .018, 12, PI), '#d8cfae', cx, 4.3 + dy, z0 + .3 + dy * 2, { rz: PI }); for (let k = 1; k < 5; k++) { const a = PI + k * PI / 5; A(Bx(.016, .62, .016), '#d8cfae', cx + Math.cos(a) * .72, 4.3 + Math.sin(a) * .72, z0 + .32, { rz: a + PI / 2 }); }
          A(Sp(.13, 8, 6), ['#6fb89a', '#5a9ad0', '#e8b040'][i % 3], cx - 1, 4.22, z0 + .34); }
        A(Bx(4.6, .03, 2.6), '#c8443a', .2, .015, 1.45)(Bx(4.2, .035, 2.2), '#f6e6b4', .2, .017, 1.45)(Bx(3.6, .04, 1.6), '#3f7a6a', .2, .02, 1.45)(Bx(2.6, .045, .7), '#f6e6b4', .2, .022, 1.45);
        /* everything of glass in one see-through mesh: the dome, the hourglass, the sweet jars, the bottle */
        { const gm = new T.Mesh(GS.geo(), new T.MeshBasicMaterial({ color: '#e4f8ff', transparent: true, opacity: .2, depthWrite: false })); gm.renderOrder = 7; R.scene.add(gm); }
        let was = false;
        return { windows: [[wx, wy, z0 + .03, ww, wh, 'harbour']], tick(dt, tt) {
          if (R.glow) R.glow.material.color.setScalar(.88 + Math.sin(tt * 2.1) * .06 + Math.sin(tt * 7.3) * .03);   /* a slow, sleepy flicker */
          const sg = R.spellGlow; if (sg) { const k = 1 + Math.sin(tt * 1.7) * .12; sg.scale.setScalar(1.75 * k); sg.material.opacity = .62 + Math.sin(tt * 2.9) * .16; }
          const ui = X.uiOpen(); if (was && !ui) { R.checkAt = 0; R.near = 0; } was = ui; } };   /* a sheet has closed: the name card and the price cards are read afresh */
      },
      layout(R, S, items, t) { const I = genInfo(); paintWanted(R); if (!I) return;
        S.tags.push({ it: { price: I.bait, meets: true }, st: 'price', x: BR.x, y: .42, z: BR.z + .5, s: .9, rx: -.12 });
        S.tags.push({ it: { price: I.spell, meets: I.alone }, st: 'price', x: SP.x, y: .3, z: SP.z + .63, s: .9, rx: -.2 });
        S.tags.push(I.potCost != null ? { it: { price: I.potCost, meets: true, owned: I.potN }, st: 'price', x: PT.x, y: .3, z: PT.z + .5, s: .95, rx: -.2 } : { st: 'yours', x: PT.x, y: .3, z: PT.z + .5, s: .95, rx: -.2 });
      } };
  }

  const WS_TRI = 40000;   /* the most triangles the Workshop's stood pieces may add up to (the room stays under about 55,000 in all) */
  const ROOM_DEF = { tackle: tackleDef, tailor: tailorDef, workshop: workshopDef };
  const ROOM_SAY = { tackle: 'in the Tackle Shop', tailor: 'at the Tailor', workshop: 'in the Workshop' };
  function addRooms() {
    if (!X.addRoom || !T) return;
    for (const id in E().SHOPS) { if (!ROOM_DEF[id]) continue;
      X.addRoom(RID(id), { place: 'shop', area: RID(id), status: ROOM_SAY[id], out: () => { const B = window.NNBuildings, d = B && B.doors && B.doors[id], p = X.Wd.place(E().SHOPS[id].place); return d || (p && (p.door || p)) || X.Wd.SPOTS.plaza; }, build: () => (ROOMS[id] = shell(id, ROOM_DEF[id]())) }); }
    X.addRoom(RID('general'), { place: 'shop', area: RID('general'), status: 'in Barnaby\u2019s General Store', out: () => { const B = window.NNBuildings, d = B && B.doors && B.doors.general, p = X.Wd.SPOTS.shop; return d || (p && (p.door || p)) || X.Wd.SPOTS.plaza; }, build: () => (ROOMS.general = shell('general', generalDef())) });
    X.on('roomtap', (cx, cy) => { const R = G.interior; if (!R || R.kind !== 'shop' || !R.pick || G.view) return; const p = R.pick(cx, cy); if (p) p.go(); });
    X.on('shop', (what, key) => { if (what !== 'bought') return; const it = item(key); if (it && (it.type !== 'decor' || it.once)) markSold(key); const R = G.interior; if (R && R.kind === 'shop') R.checkAt = 0; });
    X.on('room', id => { if (!id || String(id).indexOf('shop:') !== 0) card('', ''); });
  }

  /* ================= start ================= */
  const dbg = { day: null, pools: () => pools(), waits, isleOf, ordinary, rare, cycleOf, state: () => ({ nav, trying, pics: PIC.size }) };
  window.NNShops = {
    shelf, catalogue, item, price, owned, buy, use, visit, news, today, line, picture, roomPicture: roomPic, model, freeModel,
    openItem, openShelf, openCatalogue, waits, dbg, rooms: ROOMS,
    stock(shopId) { const sf = shelf(shopId); return sf ? sf.keys.map(item).filter(Boolean) : []; },
    /* the seen list only ever grows: a union of both sides */
    merge(out, a, b) { const l = [...new Set([...((a && a.seen) || []), ...((b && b.seen) || [])])].filter(k => typeof k === 'string'); if (l.length) out.seen = l; else delete out.seen; },
    init(x) {
      X = x; G = X.G; T = window.THREE; if (!E() || !E().SHOPS) return;
      if (window.NNBuildings && NNBuildings.setTalk) for (const id in E().SHOPS) NNBuildings.setTalk(E().SHOPS[id].keeper, talkOf(id));
      try { addRooms(); } catch (e) { console.error(e); if (window.NNSafe && NNSafe.oops) NNSafe.oops(e, 'shop rooms'); }
      /* the one thing checked every frame: a sheet that was closed some other way (Esc, the ✕, a tap outside) takes the try-on off and tells whoever asked */
      X.hooks.update.push(() => { if (!nav) return; const p = $('panel'); if (!p.classList.contains('on') || X.cur.shop !== nav.shop || (nav.key ? X.cur.tab !== 'shopitem' : X.cur.tab !== 'shelf' && X.cur.tab !== 'cat')) ended(); });
    }
  };
})();
