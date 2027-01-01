'use strict';
/* ============ Nibble Nook · growing your home: the ladder, Oakley ============
   Oakley the beaver builds your home one step at a time (NN_ECON.HOME_STEPS, nine steps). Building is instant and costs
   nothing on the day: the price goes into the home book at the bank (bank.js), to pay off whenever it suits. The next step
   opens only when the book is clear. Rooms bought before the ladder existed count as built and paid.
   save.home = { v, got: [step ids], chest: [{ f, cm, g } | { k: findId }], pond: [{ f, cm, g }], bed: 0..3, porch: [decorId, decorId], bugK }
   - got is a union across devices (NN_MERGE); chest, pond, bed and porch travel whole with the bag (merge() below).
   - the room size (save.nook.size), the loft (save.nook.loft) and a copy of got (save.nook.home) live in the nook, so
     they ride in the nook snapshot and family see them.
   Exposes window.NNHome (BUILD_API.md, "Economy"). */
(function () {
  const OAK = 'Oakley', OUTSIDE = ['porch', 'garden', 'storey', 'pond'], BED_ICON = ['🌼', '🌷', '🥕', '🪻', '🌻'];
  let X = null, G = null, save = null, W = null, out = { key: '', fish: [], porch: [], at: null }, slow = 1;
  const BEDS = () => ((W && W.GARDEN_LOOKS) || ['Cottage flowers']).map((n, i) => [BED_ICON[i] || '🌼', n]);   // the looks the island can plant (world.js)
  const E = () => (X && X.ECON) || window.NN_ECON || {}, STEPS = () => E().HOME_STEPS || [], row = id => STEPS().find(s => s.id === id) || null;
  const fmt = n => Math.max(0, Math.round(+n) || 0).toLocaleString(), sfx = k => { try { X.AU.sfx(k); } catch (e) {} };
  const home = () => { const s = X.save; if (!s.home || typeof s.home !== 'object') s.home = { v: 1, got: [] }; if (!Array.isArray(s.home.got)) s.home.got = []; return s.home; };
  const list = k => { const h = home(); if (!Array.isArray(h[k])) h[k] = []; return h[k]; };
  const has = id => home().got.includes(id);
  const loan = () => X.ask('NNBank', 'loan', (X.save.bank && X.save.bank.loan) || 0);
  const steps = () => STEPS().map(s => ({ id: s.id, name: s.name, price: s.price, got: has(s.id) }));
  function next() { const s = STEPS().find(q => !has(q.id)); return s ? { id: s.id, name: s.name, price: s.price, what: s.what, ready: loan() <= 0 } : null; }
  const outdoors = () => home().got.filter(id => OUTSIDE.includes(id));
  const canShow = () => !!(W && typeof W.setHomeSteps === 'function');

  /* ---------- keeping the save, the room and the island in step ---------- */
  function sync() {
    save = X.save; const h = home(), nook = save.nook, N = window.NNNook; if (!nook) return;
    let size = nook.size | 0; for (const s of STEPS()) if (s.size) { if (size >= s.size && !h.got.includes(s.id)) h.got.push(s.id); else if (h.got.includes(s.id) && s.size > size) size = s.size; }   // rooms bought before the ladder count as built and paid; a step built on another device brings its room
    if (size > (nook.size | 0)) { if (N && N.setSize) N.setSize(size); else nook.size = size; }
    h.got = STEPS().map(s => s.id).filter(id => h.got.includes(id));
    if (has('loft') && !nook.loft && N && N.addLoft) N.addLoft();
    const same = Array.isArray(nook.home) && nook.home.join() === h.got.join(); nook.home = h.got.slice(); if (!same && N && N.stepsChanged) N.stepsChanged();
    show();
  }
  function show() { if (canShow()) try { W.setHomeSteps('me', outdoors(), { look: home().bed | 0 }); } catch (e) { console.error(e); } out.key = ''; out.at = null; }

  /* ---------- building ---------- */
  const SAID = {
    room1: 'There! Walls pushed out, floor laid, not a nail showing. Your room is roomy now.',
    porch: 'One porch, with a bench for sitting and a lamp for seeing. Pick two pieces to stand on it under Outside.',
    garden: 'Dug, raked and planted. Choose how the bed looks under Outside. I hear a gentle bug has already noticed it.',
    room2: 'A grand room it is. You could lose a tank in there. Please don\u2019t.',
    cellar: 'Mind the step! A cool cellar, with a hatch by your front door that opens your home storage without a walk across the room. And I have let your bag out while I was at it: five more slots.',
    room3: 'The Great Hall. I had to stand on a stool to reach the rafters. Worth it.',
    storey: 'Up she goes: a second storey, a chimney that smokes and a weathervane that mostly points the right way.',
    loft: 'Stairs are in, just left of your door. The loft is its own room, with its own walls and floor to choose.',
    pond: 'A little pond by the house, lined and filled. Four of your own fish can live in it: choose them under Outside.'
  };
  function build(id) {
    const n = next(); if (!n || n.id !== id || !n.ready) return false; const B = window.NNBank; if (!B || !B.addLoan || B.addLoan(n.price, 'home:' + id) === false) return false;
    home().got.push(id); const s = row(id); sync(); X.writeSave(true);
    X.emit('home', 'built', id); try { if (window.ONLINE) ONLINE.event('home', { name: s.name }); } catch (e) {} try { X.postNook(); } catch (e) {}
    sfx('rare'); return true;
  }
  const waits = id => OUTSIDE.includes(id) && !canShow() ? ' (The outside work shows on the island a little later; everything indoors is ready now.)' : '';

  /* ---------- Oakley's panel ---------- */
  function pathHTML() {
    const owed = loan(), n = next(), all = STEPS();
    let h = `<div class="bk-two"><div class="bk-bal ${owed > 0 ? 'owe' : 'clear'}"><small>Home book</small><b>${owed > 0 ? '🐚 ' + fmt(owed) + ' left' : 'All clear ✓'}</b></div><div class="bk-bal"><small>Your home</small><b>${all.filter(s => has(s.id)).length} of ${all.length} steps</b></div></div><div class="hm-path">`;
    all.forEach((s, i) => { const got = has(s.id), isNext = n && n.id === s.id;
      h += `<div class="hm-step ${got ? 'got' : isNext ? 'next' : 'later'}"><i>${got ? '✓' : i + 1}</i><div class="grow"><b>${s.name}${got ? '' : ` <small>🐚 ${fmt(s.price)}</small>`}</b>${got || isNext ? `<small>${s.what}</small>` : ''}` +
        (isNext ? (n.ready ? `<button class="btn p" data-build="${s.id}">Build it</button><small class="hm-how">Oakley builds it today. The price goes in your home book at the bank, to pay off whenever suits.</small>` : `<span class="need">Opens when your home book is clear (🐚 ${fmt(owed)} left).</span><button class="btn" data-book>Open the home book</button>`) : '') + '</div></div>'; });
    return h + '</div>' + (n ? '' : '<p class="bk-note">Every step is built. It is a fine home.</p>');
  }
  const at = () => anchors();
  function outHTML() {
    const N = window.NNNook, D = (window.NN_DECORINFO && NN_DECORINFO.byId) || {}; let h = '';
    if (has('garden') && canShow()) h += `<div class="bk-act"><b>Flower bed</b><div class="bk-amts seg two">${BEDS().map((b, i) => `<button class="btn${(home().bed | 0) === i ? ' on' : ''}" data-bed="${i}">${b[0]} ${b[1]}</button>`).join('')}</div></div><p class="bk-note">One gentle bug visits the bed each part of the day. Bring your net.</p>`;
    else if (has('garden')) h += '<p class="bk-note">Your garden plot is staked out. Its flower bed shows on the island a little later.</p>';
    if (has('porch')) { const p = list('porch'), spare = Object.keys(save.decor || {}).filter(id => D[id] && D[id].kind === 'floor' && D[id].solid !== false && D[id].w <= 1.1 && D[id].d <= 1.1 && N && N.avail(id) > 0);
      h += `<div class="sec">Porch: two spots for outdoor pieces</div><div class="grid">${[0, 1].map(i => { const id = p[i] && D[p[i]] ? p[i] : null; return `<div class="cell" ${id ? `data-prem="${i}"` : ''}>${id ? N.thumbTag(id, 64) + D[id].name + '<small>tap to bring indoors</small>' : '<div style="height:64px;line-height:64px;font-size:26px;opacity:.4">＋</div>empty'}</div>`; }).join('')}</div>` +
        (spare.length ? `<div class="sec">Yours to place</div><div class="grid">${spare.map(id => `<div class="cell" data-padd="${id}">${N.thumbTag(id, 64)}${D[id].name}<small>× ${N.avail(id)}</small></div>`).join('')}</div>` : '<p class="bk-note">Small spare furniture can stand on the porch. Oakley sells more inside.</p>') + (at().porch ? '' : '<p class="bk-note">Oakley is still finishing the porch outside. Your choices are kept and will stand there once it is done.</p>'); }
    if (has('pond')) { const p = list('pond'), cap = (row('pond') || {}).fish || 4, nm = f => (f.g ? '✨ Golden ' : '') + X.BYID[f.f].name;
      h += `<div class="sec">Garden pond: ${p.length} of ${cap} fish</div>` + p.map((f, i) => `<div class="row">${X.portraitTag(f.f, 72, f.g)}<div class="grow"><b>${nm(f)}</b><small>${f.cm} cm · in the pond</small></div><button class="btn" data-ptake="${i}" ${X.bagFree() <= 0 ? 'disabled' : ''}>Take back</button></div>`).join('') +
        (p.length < cap ? (save.bag.length ? `<div class="sec">From your bag</div>` + save.bag.map((f, k) => `<div class="row">${X.portraitTag(f.f, 72, f.g)}<div class="grow"><b>${nm(f)}</b><small>${f.cm} cm</small></div><button class="btn p" data-pput="${k}">Put in</button></div>`).join('') : '<p class="bk-note">Catch a fish and bring it here to live in your pond.</p>') : '') + (at().pond ? '' : '<p class="bk-note">The pond is still being dug outside. Fish you choose are kept safe and will swim there once it is filled.</p>'); }
    return h || '<p class="bk-note">A porch, a garden and a pond will each have something to choose here once Oakley has built them.</p>';
  }
  function open(tab) {
    save = X.save; sync(); const outTab = has('porch') || has('garden') || has('pond');
    X.openPanel('Your home', outTab ? [['path', 'The path'], ['out', 'Outside']] : null, tab === 'out' && outTab ? 'out' : 'path', t => `<div class="bk hm">${t === 'out' ? outHTML() : pathHTML()}</div>`, (e, rerender) => {
      const b = e.target.closest('[data-build],[data-book],[data-bed],[data-prem],[data-padd],[data-ptake],[data-pput]'); if (!b || b.disabled) return; const ds = b.dataset;
      if (ds.book !== undefined) { X.ask('NNBank', 'open', null, 'home'); return; }
      if (ds.build) { const s = row(ds.build); if (!X.sure(b, `Build it? 🐚 ${fmt(s.price)} goes in your home book`)) return;
        if (!build(ds.build)) { X.toast('Oakley can\u2019t start that just yet.'); return; } X.closeAll(); X.say(OAK, (SAID[ds.build] || 'All done!') + waits(ds.build) + ` I have written 🐚 ${fmt(s.price)} in your home book at the bank. Pay it off whenever suits.`, [{ t: 'Thank you', p: true }, { t: 'My home', go: () => open() }]); return; }
      if (ds.bed !== undefined) { home().bed = +ds.bed | 0; show(); sfx('pop'); }
      else if (ds.prem !== undefined) { list('porch')[+ds.prem] = null; show(); sfx('pop'); }
      else if (ds.padd) { const p = list('porch'); let i = 0; while (i < 2 && p[i]) i++; if (i >= 2) { X.toast('Both spots are taken. Tap one to bring it indoors first.'); return; } p[i] = ds.padd; show(); sfx('plop'); }
      else if (ds.ptake !== undefined) { if (X.bagFree() <= 0) return; const f = list('pond').splice(+ds.ptake, 1)[0]; if (f) save.bag.push(f); show(); sfx('pop'); }
      else if (ds.pput !== undefined) { const p = list('pond'); if (p.length >= ((row('pond') || {}).fish || 4)) return; const f = save.bag.splice(+ds.pput, 1)[0]; if (f) p.push(f); show(); sfx('plop'); }
      X.writeSave(); rerender();
    });
  }
  function oakTalk() {
    if (!X.welcomed()) return null; const n = next(), owed = loan();
    const line = !n ? 'Nine steps, all built. I walk past your place just to admire the joinery.' : owed > 0 ? `Your ${n.name.toLowerCase()} is next on my list. I start as soon as your home book is clear; there is 🐚 ${fmt(owed)} on it. No rush at all.` : `Ready when you are: next for your home is the ${n.name.toLowerCase()}. I build first, and the price waits in your home book.`;
    return { line, buttons: [{ t: 'My home', p: true, go: () => open() }] };
  }
  function fallbackInteract() {
    if (!G || G.area !== 'island' || !X.welcomed()) return null; const B = window.NNBuildings; if (B && B.setTalk) return null;
    const n = B && B.greeters ? B.greeters.find(q => q.key === 'workshop') : null, q = n || (W.place && W.place('workshop')); const p = q && (q.door || q); if (!p || Math.hypot(G.px - p.x, G.pz - p.z) > 2.5) return null;
    return { label: 'Oakley', go: () => { const r = oakTalk(); X.say(OAK, r.line, [...r.buttons, { t: 'Furniture', go: () => X.ask('NNNook', 'shop') }, { t: 'Bye' }], n || undefined); } };
  }

  /* ---------- the cellar's larder chest ---------- */
  const chestCap = () => (row('cellar') || {}).chest || 30;
  function openChest() {
    if (!has('cellar')) return; if (window.NNBag && NNBag.openStore) { NNBag.openStore(); return; }   /* storage is free and unlimited for everyone now (bagui.js): the cellar hatch is a second way into it, and the cellar adds five bag slots (game.js bagSize) */
    save = X.save; const C = () => list('chest'), nm = f => (f.g ? '✨ Golden ' : '') + X.BYID[f.f].name;
    X.openPanel('Larder chest', null, null, () => { const c = C(), cap = chestCap(), full = c.length >= cap, packs = Object.keys(save.pack || {}).filter(id => X.FINDS[id]);
      const finds = {}; c.forEach(o => { if (o.k) finds[o.k] = (finds[o.k] || 0) + 1; });
      return `<div class="bk"><div class="bk-two"><div class="bk-bal"><small>Kept safe in the larder</small><b>${c.length} of ${cap}</b></div></div><p class="bk-note">Things in here stay out of your bag and pockets, so they are never sold by mistake. Take them out when the museum, an islander or a family project wants them.</p></div>` +
        c.map((o, i) => o.f && X.BYID[o.f] ? `<div class="row">${X.portraitTag(o.f, 72, o.g)}<div class="grow"><b>${nm(o)}</b><small>${o.cm} cm</small></div><button class="btn" data-cout="${i}" ${X.bagFree() <= 0 ? 'disabled' : ''}>Take out</button></div>` : '').join('') +
        Object.keys(finds).filter(id => X.FINDS[id]).map(id => `<div class="row">${X.findTag(id, 56)}<div class="grow"><b>${X.FINDS[id].name}${finds[id] > 1 ? ' × ' + finds[id] : ''}</b></div><button class="btn" data-fout="${id}">Take out</button></div>`).join('') +
        (save.bag.length ? '<div class="sec">From your bag</div>' + save.bag.map((f, k) => `<div class="row">${X.portraitTag(f.f, 72, f.g)}<div class="grow"><b>${nm(f)}</b><small>${f.cm} cm</small></div><button class="btn p" data-cin="${k}" ${full ? 'disabled' : ''}>Put in</button></div>`).join('') : '') +
        (packs.length ? '<div class="sec">From your pockets</div>' + packs.map(id => `<div class="row">${X.findTag(id, 56)}<div class="grow"><b>${X.FINDS[id].name}${save.pack[id] > 1 ? ' × ' + save.pack[id] : ''}</b></div><button class="btn p" data-fin="${id}" ${full ? 'disabled' : ''}>Put in</button></div>`).join('') : '') +
        (!save.bag.length && !packs.length && !c.length ? '<p class="bk-note">Nothing to put away just now. Come back with a catch worth keeping.</p>' : ''); },
    (e, rerender) => { const b = e.target.closest('[data-cout],[data-fout],[data-cin],[data-fin]'); if (!b || b.disabled) return; const ds = b.dataset, c = C();
      if (ds.cout !== undefined) { if (X.bagFree() <= 0) return; const o = c.splice(+ds.cout, 1)[0]; if (o) save.bag.push(o); }
      else if (ds.fout) { const i = c.findIndex(o => o.k === ds.fout); if (i < 0) return; c.splice(i, 1); save.pack[ds.fout] = (save.pack[ds.fout] || 0) + 1; }
      else if (ds.cin !== undefined) { if (c.length >= chestCap()) return; const o = save.bag.splice(+ds.cin, 1)[0]; if (o) c.push(o); }
      else if (ds.fin) { if (c.length >= chestCap() || !save.pack[ds.fin]) return; if (--save.pack[ds.fin] <= 0) delete save.pack[ds.fin]; c.push({ k: ds.fin }); }
      X.writeSave(); sfx('pop'); rerender(); });
  }

  /* ---------- outdoors: the flower bed you chose, the porch pieces, the pond fish, the garden's visitor ---------- */
  /* where things stand: the world says (worlddata.js SPOTS.nook, or NNWorld.homeSpots('me') when the works helper offers it) */
  function anchors() {
    if (out.at) return out.at; const S = W && W.SPOTS && W.SPOTS.nook; if (!S) return {}; let pond = null;
    try { if (W.homePond) pond = W.homePond('me'); } catch (e) {}
    /* the porch (world.js draws it on the front of the cabin, bench on the left, lamp on the right): one piece stands on the
       deck under the lamp, the other on the grass at the bench end */
    const porch = canShow() && has('porch') ? [{ x: S.x + 1.8, z: S.z + 3.1, y: W.H(S.x, S.z) + .1 }, { x: S.x - 3.6, z: S.z + 3.2, ry: .3 }] : null;
    return out.at = { plot: S.plot || null, pond, porch };
  }
  const free = o => { if (o && o.parent) o.parent.remove(o); };   // decor and fish models share their art with the rest of the game, so they are only taken off the island, never thrown away
  function dress() {
    const h = home(), key = [h.got.join(), list('porch').join(), list('pond').map(f => f.f + (f.g ? 'g' : '')).join()].join('|'); if (key === out.key) return; out.key = key; out.at = null; const a = anchors();
    for (const m of out.porch) free(m); out.porch = []; for (const f of out.fish) free(f.m); out.fish = []; const isl = X.island; if (!window.THREE || !isl) return;
    if (has('porch') && a.porch && window.NNDecorArt) list('porch').forEach((id, i) => { const p = a.porch[i]; if (!id || !p) return; try { const m = NNDecorArt.build(id); m.position.set(p.x, p.y != null ? p.y : W.H(p.x, p.z), p.z); m.rotation.y = p.ry || 0; isl.add(m); out.porch.push(m); } catch (e) {} });
    if (has('pond') && a.pond && window.NNFishArt) list('pond').forEach((f, i) => { const sp = X.BYID[f.f]; if (!sp) return; try { const m = NNFishArt.model(sp, !!f.g), r = (a.pond.r || 1) * (.36 + (i % 2) * .3); m.scale.setScalar(Math.min(.55, Math.max(.3, (f.cm || 20) / 80))); isl.add(m); out.fish.push({ m, r, ph: i * 1.7, spd: (.32 + i * .06) * (i % 2 ? -1 : 1) }); } catch (e) {} });
  }
  function swim(t) { const a = anchors().pond; if (!a || !out.fish.length) return; if (Math.abs(G.px - a.x) > 45 || Math.abs(G.pz - a.z) > 45) return; const y = (a.y != null ? a.y : W.H(a.x, a.z)) - .09;   // just under the surface, backs showing, so they can be seen from the high camera
    for (const f of out.fish) { const q = f.ph + t * f.spd; f.m.position.set(a.x + Math.cos(q) * f.r, y, a.z + Math.sin(q) * f.r); f.m.rotation.y = Math.atan2(-Math.cos(q) * Math.sign(f.spd), -Math.sin(q) * Math.sign(f.spd)); try { NNFishArt.swim(f.m, t + f.ph, 1); } catch (e) {} } }
  /* one gentle bug a day part: an easy one that is out just now comes to the bed when you walk up to it */
  function visitor() {
    const a = anchors().plot, c = G.clock; if (!a || !c || !has('garden') || G.area !== 'island' || Math.hypot(G.px - a.x, G.pz - a.z) > 6) return;
    const pi = (X.PARTS || []).indexOf(c.part), key = c.day * 4 + Math.max(0, pi), h = home(); if (h.bugK === key) return;
    const okay = f => f.kind === 'bug' && f.rarity <= 2 && (f.where === 'flowers' || f.where === 'ground') && !f.move && (f.seasons || []).includes(c.season) && (f.parts === 'any' || (f.parts || []).includes(c.part)) && (!f.weather || f.weather.includes(c.weather));
    const pool = Object.values(X.FINDS || {}).filter(okay); h.bugK = key; if (!pool.length || c.weather === 'storm') return;
    const f = pool[Math.floor(X.hash32(key * 17 + 5) * pool.length) % pool.length], F = window.NNFinds; if (!F) return;
    try { if (F.visit) { F.visit(f.id, a.x, a.z); return; } const b = F.dbg ? F.dbg(f.id) : null;   // until finds.js offers visit(id, x, z): its own "put this bug beside me", then set down on the bed
      if (b && b.s && b.mark && 'bx' in b && !b.mv) { const gy = W.H(a.x, a.z), y = gy + .75; b.x = b.bx = a.x; b.z = b.bz = a.z; b.by = y; b.s.position.set(a.x, y, a.z); b.gy = gy + .09; b.mark.position.set(a.x, b.gy, a.z); } } catch (e) {}
  }

  window.NNHome = {
    next, has, steps, build, open, openChest,
    /* got is already a union (NN_MERGE). What you put in the chest, pond and porch travels with your bag: from the side with more play time. */
    merge(outS, a, b, main) { const m = (main && main.home) || {}; outS.home = outS.home || { v: 1, got: [] }; for (const k of ['chest', 'pond', 'porch']) if (Array.isArray(m[k])) outS.home[k] = JSON.parse(JSON.stringify(m[k])); for (const k of ['bed', 'bugK']) if (m[k] != null) outS.home[k] = m[k]; },
    init(x) {
      X = x; G = X.G; W = X.Wd || window.NNWorld; save = X.save;
      sync();
      const B = window.NNBuildings; if (B && B.setTalk) B.setTalk('workshop', oakTalk); else X.hooks.interact.unshift(fallbackInteract);
      X.on('ready', () => { sync(); });
      X.hooks.update.push(dt => {
        if (X.save !== save) sync();
        if (out.fish.length && G.area === 'island') swim(G.t || performance.now() / 1000);
        if ((slow -= dt) > 0) return; slow = 1;
        if (G.area === 'island') { dress(); visitor(); }
      });
    },
    dbg: () => ({ home: home(), next: next(), anchors: anchors(), out: { fish: out.fish.length, porch: out.porch.length }, canShow: canShow() })
  };
})();
