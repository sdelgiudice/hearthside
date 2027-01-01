'use strict';
/* Nibble Nook: angling (NNAngling)
   1. Signs on the water: gulls, bubbles or a slow swirl over a patch of water, with one surprise underneath.
   2. The one that got away: a fish that beat you waits where it won, a little bigger each time (never harder than the first meeting).
   3. Perfect hook and a quiet streak.
   4. Surprise catches: sunken things that only show what they are when landed.
   Everything goes through the fishing hooks in BUILD_API.md; nothing here is sent to other players. */
(function () {
  /* ---- numbers to tune (first guesses) ---- */
  const NEW_ANGLER = 3;            // nothing here happens until this many fish have been caught (the welcome stays simple)
  const SIGN_WALK = 220;           // steps walked along the island before the next sign may appear (plus or minus a quarter)
  const SIGN_GAP = 100;            // and at least this many seconds after the last one ended
  const SIGN_LIFE = 90;            // seconds a sign stays if nobody fishes it
  const SIGN_NEAR = [13, 24];      // how far from you a sign appears
  const SIGN_SHORE = 8;            // a sign must have somewhere to stand within this distance, so it can always be reached
  const SIGN_KEEP = 2.2;           // how far its fish may wander from the middle
  const SIGN_HINTS = 3;            // the gentle hint line shows until this many signs have been fished
  const SIGN_ODDS = { big: 34, rare: 28, school: 22, sunk: 16 };
  const SUNK_ODDS = { junk: 58, bottle: 30, chest: 12 };
  const SIGN_UP = 1;                             // a "rarer than usual" sign: the fish is rolled this many tiers above what the tier table gave
  const CHEST_SHELLS = [300, 900], CHEST_CHARM = .3, CHEST_HARD = 1.3, CHEST_FIGHT = 8;
  const AWAY_MAX = 3;              // grudges remembered
  const AWAY_GROW = 1.05;          // bigger each escape...
  const AWAY_TOP = 1.12;           // ...up to this much over the species' top size
  const AWAY_DAYS = 14;            // real days unseen before it moves on
  const AWAY_SEE = 20;             // how near you must be for it to show
  const SIGN_BACK = 12;            // seconds before whatever a runner frightened from under a sign drifts back (the sign waits, dimmed)
  const AWAY_COOL = 45;            // seconds before it circles back after being scared off
  const PERFECT_Q = .65;           // hook quality that counts as perfect...
  const PERFECT_S = .3;            // ...or hooked within this many seconds of the bite (rare fish give so little time that .65 alone is out of reach)
  const STREAK_CAP = 5;
  const STREAK_SIZE = .015;        // extra size per streak step, as a share of the species' size range
  const STREAK_RARE = .25;         // most luck points toward the rare-and-better tiers, at the cap (game.js ODDS; the 'tier' modifier)
  const STREAK_GOLD = .2;          // most extra golden chance, at the cap

  let X, G, Wd, save, T = null;
  let sign = null, walked = 0, need = SIGN_WALK, nextAt = 30, from = null, tryT = 0, hinted = 0;
  let streak = 0, pill = null, pillTxt = '';
  const grudges = [], cool = {}, told = {};
  let awayT = 0;
  const r1 = v => Math.round(v * 10) / 10, rnd = (a, b) => a + Math.random() * (b - a);
  const hyp = Math.hypot;
  function pickW(tab) { let tot = 0; for (const k in tab) tot += tab[k]; let r = Math.random() * tot; for (const k in tab) { r -= tab[k]; if (r <= 0) return k; } return Object.keys(tab)[0]; }
  const ready = () => save && save.stats && save.stats.caught >= NEW_ANGLER;
  const alive = s => G.shadows.indexOf(s) >= 0;

  /* ================= shared shapes and textures (made once) ================= */
  let GEO = null;
  function tex(px, fn) { const c = document.createElement('canvas'); c.width = c.height = px; fn(c.getContext('2d'), px); const t = new T.CanvasTexture(c); if ('colorSpace' in t && T.SRGBColorSpace) t.colorSpace = T.SRGBColorSpace; return t; }
  function geo() {
    if (GEO) return GEO;
    const ws = new T.Shape(); ws.moveTo(0, -.14); ws.lineTo(0, .14); ws.lineTo(.45, .12); ws.lineTo(.9, -.12); ws.lineTo(.4, -.07);
    const wl = new T.ShapeGeometry(ws); wl.rotateX(-Math.PI / 2); const wr = wl.clone(); wr.scale(-1, 1, 1);
    const blob = new T.CircleGeometry(.5, 14); blob.rotateX(-Math.PI / 2);
    const body = new T.ConeGeometry(.075, .42, 5); body.rotateX(Math.PI / 2);
    const flat = new T.PlaneGeometry(1, 1); flat.rotateX(-Math.PI / 2);
    const ring = new T.RingGeometry(.86, 1, 32); ring.rotateX(-Math.PI / 2);
    const bubble = tex(32, (g, s) => { g.fillStyle = 'rgba(255,255,255,.2)'; g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 2.6; g.beginPath(); g.arc(s / 2, s / 2, s / 2 - 3, 0, 6.3); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(s * .36, s * .34, 2.6, 0, 6.3); g.fill(); });
    const swirl = tex(128, (g, s) => {
      g.translate(s / 2, s / 2); g.lineCap = 'round';
      for (let arm = 0; arm < 3; arm++) for (let i = 0; i < 40; i++) { const k = i / 40, a = arm * 2.094 + k * 4.4, r = 6 + k * 54, a2 = a + .13, r2 = r + 1.4;
        g.strokeStyle = `rgba(6,30,46,${.75 * (1 - k * .8)})`; g.lineWidth = 9 * (1 - k * .75); g.beginPath(); g.moveTo(Math.cos(a) * r, Math.sin(a) * r); g.lineTo(Math.cos(a2) * r2, Math.sin(a2) * r2); g.stroke(); }
      for (let arm = 0; arm < 3; arm++) { g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 1.6; g.beginPath(); for (let i = 6; i < 34; i++) { const k = i / 40, a = arm * 2.094 + 1 + k * 4.4, r = 6 + k * 54; i === 6 ? g.moveTo(Math.cos(a) * r, Math.sin(a) * r) : g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.stroke(); }
    });
    return GEO = { wl, wr, body, flat, ring, blob, bubble, swirl };
  }

  /* ================= 1. signs on the water ================= */
  function landNear(x, z, far) {   // is there somewhere to stand close enough to cast from?
    for (let a = 0; a < 6.2; a += .785) for (const d of [3.5, 5.5, far || SIGN_SHORE]) { const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (!Wd.waterAt(px, pz) || (Wd.deckAt && Wd.deckAt(px, pz))) return true; }
    return false;
  }
  /* nothing of ours under the winter ice (ways.js freezes the pond and lake) */
  function iced(w) { return (w === 'pond' || w === 'lake') && !!(window.NNWays && NNWays.frozen && NNWays.frozen()); }
  function spotOk(x, z) {
    const w = X.okWater(x, z); if (!w || w.depth < .6 || iced(w.type)) return null;
    for (let a = 0; a < 6.2; a += 1.571) { const q = X.okWater(x + Math.cos(a) * 1.6, z + Math.sin(a) * 1.6); if (!q || q.type !== w.type) return null; }
    for (const s of G.shadows) if (hyp(s.x - x, s.z - z) < 3.5) return null;
    if (G.fish && hyp(G.fish.tg.x - x, G.fish.tg.z - z) < 6) return null;
    if (!landNear(x, z) || !X.available(w.type, G.clock, save.rod).length) return null;
    return w;
  }
  function findSpot() {
    for (let i = 0; i < 6; i++) { const a = Math.random() * 6.283, d = rnd(SIGN_NEAR[0], SIGN_NEAR[1]), x = G.px + Math.cos(a) * d, z = G.pz + Math.sin(a) * d, w = spotOk(x, z); if (w) return { x, z, w }; }
    return null;
  }
  function mk(S, x, z, w, f) { const s = X.makeShadow(x, z, w, f); s.sign = S; s.life = 30; G.shadows.push(s); S.sh.push(s); return s; }
  function plain(s) {   // a sunken thing never glitters
    if (s.gold) { s.gold = false; s.mat.color.set('#0b2a3a'); }
    if (s.glint) { X.island.remove(s.glint); s.glint.material.dispose(); s.glint = null; }
  }
  function fillSign(S, w, what, thing) {
    const list = X.available(w.type, G.clock, save.rod); if (!list.length) return false;
    what = what || pickW(SIGN_ODDS); S.what = what;
    if (what === 'big') {
      const f = X.rollFish(w.type); if (!f) return false;
      mk(S, S.x, S.z, w, f).cm = r1(f.size[0] + (f.size[1] - f.size[0]) * rnd(.75, 1));
    } else if (what === 'rare') {
      const f = X.rollFish(w.type, S.x, S.z, { up: SIGN_UP }); if (!f) return false;   /* the ordinary roll, moved up a tier: at least uncommon, and as far as very rare (a legendary is only ever a true roll) */
      mk(S, S.x, S.z, w, f);
    } else if (what === 'school') {
      let lo = 9; for (const f of list) lo = Math.min(lo, f.rarity); const pool = list.filter(f => f.rarity <= Math.max(lo, 2) && f.shadow < 5), src = pool.length ? pool : list.filter(f => f.rarity === lo);
      const f = src[Math.floor(Math.random() * src.length)], n = Math.random() < .5 ? 2 : 3, a0 = Math.random() * 6.28;
      for (let i = 0; i < n; i++) { const a = a0 + i * 6.283 / n; mk(S, S.x + Math.cos(a) * .9, S.z + Math.sin(a) * .9, w, f); }
    } else {
      const kind = thing && THINGS[thing] ? THINGS[thing].k : pickW(SUNK_ODDS), ids = Object.keys(THINGS).filter(k => THINGS[k].k === kind), id = thing && THINGS[thing] ? thing : ids[Math.floor(Math.random() * ids.length)], th = THINGS[id];
      let pool = X.FISH.filter(f => f.water === w.type && f.id !== X.BIG_ID && !f.need && f.rarity <= 3 && f.shadow >= th.sh[0] && f.shadow <= th.sh[1]);
      if (!pool.length) pool = list.filter(f => f.shadow < 6); if (!pool.length) pool = list;
      const s = mk(S, S.x, S.z, w, pool[Math.floor(Math.random() * pool.length)]); plain(s);
      s.thing = id; s.onLand = sunkLanded; s.hard = th.hard; s.fight2 = th.fight;
    }
    return true;
  }
  function buildLook(S, look) {
    const q = geo(), g = S.g = new T.Group(); g.position.set(S.x, S.y, S.z); S.mats = []; S.parts = []; S.look = look;
    const mat = (o, base, sprite) => { const m = new (sprite ? T.SpriteMaterial : T.MeshBasicMaterial)(Object.assign({ transparent: true, opacity: 0, depthWrite: false }, o)); m.userData.base = base; S.mats.push(m); return m; };
    if (look === 'gulls') {
      const white = mat({ color: '#fbfbf4', side: T.DoubleSide }, 1), grey = mat({ color: '#8d99a3' }, 1), dark = mat({ color: '#0b2a3a' }, .22);
      for (let i = 0; i < 3; i++) { const b = new T.Group(), body = new T.Mesh(q.body, grey), l = new T.Mesh(q.wl, white), r = new T.Mesh(q.wr, white), sh = new T.Mesh(q.blob, dark); b.add(body, l, r); body.renderOrder = l.renderOrder = r.renderOrder = 5; b.scale.setScalar(1.4); sh.renderOrder = 1; g.add(b, sh);
        S.parts.push({ b, l, r, sh, a: i * 2.094 + Math.random(), rad: 1.5 + i * .5, h: 1.7 + i * .35, sp: (.75 + Math.random() * .25) * (i === 1 ? -1 : 1), ph: Math.random() * 6 }); }
    } else if (look === 'bubbles') {
      for (let i = 0; i < 8; i++) { const m = mat({ map: q.bubble }, .95, true), sp = new T.Sprite(m); sp.renderOrder = 4; g.add(sp); S.parts.push({ sp, m, ph: Math.random(), x: rnd(-.9, .9), z: rnd(-.9, .9), sc: rnd(.3, .5), v: rnd(.45, .8) }); }
    } else {
      const m = mat({ map: q.swirl }, .62), p = new T.Mesh(q.flat, m); p.scale.set(5, 1, 5); p.position.y = .035; p.renderOrder = 1; g.add(p); S.parts.push({ p });
      const m2 = mat({ map: q.swirl }, .3), p2 = new T.Mesh(q.flat, m2); p2.scale.set(3, 1, 3); p2.position.y = .04; p2.renderOrder = 1; g.add(p2); S.parts.push({ p: p2 });
    }
    X.island.add(g);
  }
  function makeSign(x, z, w, look, what, thing) {
    if (sign) endSign(true);
    const S = { x, z, y: w.y, sh: [], t: 0, a: 0, out: false, ringT: 1 };
    if (!fillSign(S, w, what, thing)) { for (const s of S.sh) s.life = 0; return null; }
    buildLook(S, look || ['gulls', 'bubbles', 'swirl'][Math.floor(Math.random() * 3)]);
    sign = S;
    if ((save.signs || 0) < SIGN_HINTS && hinted < 4 && !X.uiOpen()) { hinted++; X.toast('Something is stirring out there\u2026', 3200); }
    return S;
  }
  /* A runner frightens fish, but a sign is a promise. game.js bolts the shadow and says so with the 'scared' event; it
     keeps a special fish out of sight (state 'hide') and swims it back itself, and the sign just waits, dimmed. Should a
     scared shadow ever be taken away instead, what was under the sign is remembered here and drifts back after a pause. */
  function signScared(s) {
    const S = sign; if (!S || !s || s.sign !== S || s.done || s.state === 'hide') return; const i = S.sh.indexOf(s); if (i >= 0) S.sh.splice(i, 1);
    S.back = S.back || []; S.back.push({ f: s.f, cm: s.cm, gold: !!s.gold, thing: s.thing, onLand: s.onLand, hard: s.hard, fight2: s.fight2, dx: Math.max(-1, Math.min(1, s.x - S.x)), dz: Math.max(-1, Math.min(1, s.z - S.z)), wt: s.water });
    S.backAt = G.t + SIGN_BACK; s.sign = null;
  }
  function signBack(S) {
    const w = Wd.waterAt(S.x, S.z); if (!w) { S.back = null; return; }
    for (const o of S.back) { const q = Wd.waterAt(S.x + o.dx, S.z + o.dz), s = mk(S, q ? S.x + o.dx : S.x, q ? S.z + o.dz : S.z, w, o.f);
      if (o.cm) s.cm = o.cm; if (o.hard) s.hard = o.hard; if (o.fight2) s.fight2 = o.fight2; if (o.thing) { s.thing = o.thing; s.onLand = o.onLand; }
      if (!o.gold) plain(s); else if (!s.gold) { s.gold = true; s.mat.color.set('#6a4a08'); if (!s.glint) { s.glint = new T.Sprite(new T.SpriteMaterial({ map: Wd.TX.glow, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending })); s.glint.renderOrder = 3; X.island.add(s.glint); } s.glint.material.color.set('#ffe070'); } }
    S.back = null; S.t = Math.min(S.t, SIGN_LIFE - 25);
  }
  function endSign(now) {
    const S = sign; if (!S) return; sign = null; nextAt = G.t + SIGN_GAP; walked = 0; need = SIGN_WALK * rnd(.75, 1.25);
    for (const s of S.sh) if (alive(s) && s.state === 'swim') s.life = Math.min(s.life, 1.4);
    S.sh.length = 0; S.out = true; if (now) freeSign(S); else fading.push(S);
  }
  const fading = [];
  function freeSign(S) { if (!S.g) return; X.island.remove(S.g); for (const m of S.mats) m.dispose(); S.g = null; }
  function animSign(S, dt) {
    S.a += ((S.out ? 0 : S.dim ? .35 : 1) - S.a) * Math.min(1, dt * (S.out ? 3 : 1.2));
    for (const m of S.mats) m.opacity = m.userData.base * S.a;
    if (S.look === 'gulls') for (const p of S.parts) { p.a += dt * p.sp; p.b.position.set(Math.cos(p.a) * p.rad, p.h + Math.sin(G.t * .8 + p.ph) * .25 + (1 - S.a) * 3, Math.sin(p.a) * p.rad); p.b.rotation.y = -p.a + (p.sp > 0 ? Math.PI : 0); p.b.rotation.z = (p.sp > 0 ? -.25 : .25); p.sh.position.set(p.b.position.x, .03, p.b.position.z);
      const fl = Math.sin(G.t * 6.5 + p.ph) * .55 + .1; p.l.rotation.z = fl; p.r.rotation.z = -fl; }
    else if (S.look === 'bubbles') { for (const p of S.parts) { p.ph += dt * p.v; if (p.ph > 1) { p.ph -= 1; p.x = rnd(-.9, .9); p.z = rnd(-.9, .9); } p.sp.position.set(p.x, .05 + p.ph * 1.1, p.z); p.sp.scale.setScalar(p.sc * (.6 + p.ph * .6)); p.m.opacity = .95 * S.a * Math.min(1, p.ph * 5) * (1 - p.ph * p.ph); }
      if (!S.out && (S.ringT -= dt) < 0) { S.ringT = rnd(1.1, 2); X.surfaceRing(S.x + rnd(-.8, .8), S.y, S.z + rnd(-.8, .8), .7); } }
    else { S.parts[0].p.rotation.y -= dt * .45; S.parts[1].p.rotation.y -= dt * .8; }
  }
  function updateSigns(dt) {
    for (let i = fading.length - 1; i >= 0; i--) { const S = fading[i]; animSign(S, dt); if (S.a < .03) { freeSign(S); fading.splice(i, 1); } }
    // walking earns the next one
    if (G.area === 'island') { if (from) { const d = hyp(G.px - from.x, G.pz - from.z); if (d < 6) walked += d; from.x = G.px; from.z = G.pz; } else from = { x: G.px, z: G.pz }; } else from = null;
    const S = sign;
    if (S) {
      S.t += dt; let busy = false, hid = 0;
      for (let i = S.sh.length - 1; i >= 0; i--) { const s = S.sh[i]; if (!alive(s)) { S.sh.splice(i, 1); continue; }
        if (s.state !== 'swim') { busy = true; if (s.state === 'hide') hid++; continue; }
        if (S.t < SIGN_LIFE) s.life = 30;
        const d = hyp(s.x - S.x, s.z - S.z); if (d > SIGN_KEEP) { s.dir = Math.atan2(S.z - s.z, S.x - s.x); if (d > SIGN_KEEP + 1.5) { s.x = S.x + (s.x - S.x) / d * SIGN_KEEP; s.z = S.z + (s.z - S.z) / d * SIGN_KEEP; } } }
      S.dim = S.sh.length ? hid === S.sh.length : !!(S.back && S.back.length);
      if (S.back && S.back.length && G.t >= S.backAt && !G.running && !X.uiOpen()) signBack(S);
      if (!S.sh.length && (!(S.back && S.back.length) || S.t > SIGN_LIFE + 60)) endSign();
      else { if (S.t >= SIGN_LIFE && !busy && !S.late) { S.late = true; for (const s of S.sh) s.life = Math.min(s.life, 1.4); } animSign(S, dt); }
      return;
    }
    if (!ready() || G.area !== 'island' || walked < need || G.t < nextAt || X.uiOpen()) return;
    if ((tryT -= dt) > 0) return; tryT = .5;
    const p = findSpot(); if (p) makeSign(p.x, p.z, p.w);
  }

  /* ================= 4. surprise catches ================= */
  const THINGS = {
    boot:   { k: 'junk', name: 'An Old Boot', sh: [2, 3], hard: .8, fight: 1, shells: [15, 40], text: 'Somebody hopped home on one foot. There were a few shells tucked in the toe.' },
    kettle: { k: 'junk', name: 'A Dented Kettle', sh: [2, 3], hard: .8, fight: 1, shells: [20, 50], text: 'It still whistles if you blow across the spout. Something rattled inside.' },
    weed:   { k: 'junk', name: 'A Tangle of Weed', sh: [2, 4], hard: .7, fight: 1, shells: [8, 25], text: 'It put up no fight at all. A few shells were caught up in it.' },
    bucket: { k: 'junk', name: 'A Leaky Bucket', sh: [2, 3], hard: .9, fight: 2, shells: [15, 45], text: 'More holes than bucket. A crab had been keeping its savings in it.' },
    bottle: { k: 'bottle', name: 'A Barnacled Bottle', sh: [1, 2], hard: .8, fight: 1, shells: [60, 160], bait: [3, 5], text: 'It has been rolling about down there for years.' },
    chest:  { k: 'chest', name: 'A Little Sea Chest', sh: [4, 5], hard: CHEST_HARD, fight: CHEST_FIGHT, shells: CHEST_SHELLS, text: 'No wonder it pulled so hard! The lid creaks open\u2026' }
  };
  function sunkLanded(s) {
    save = X.save; const th = THINGS[s.thing] || THINGS.boot; let prize = '', text = th.text;
    save.signs = (save.signs || 0) + 1; save.sunk = (save.sunk || 0) + 1;
    if (th.bait && Math.random() < .5) { const n = Math.round(rnd(th.bait[0], th.bait[1])); save.bait = (save.bait || 0) + n; prize = `\uD83E\uDEB1 +${n} bait`; text += ' Someone stuffed it with wriggly bait and forgot it.'; }
    else { let n = Math.round(rnd(th.shells[0], th.shells[1])); if (th.k === 'chest') n = Math.round(n / 10) * 10; X.wallet.earn(n, 'find'); prize = `\uD83D\uDC1A +${n.toLocaleString()} shells`; if (th.bait) text += ' It was full of shells.'; }
    if (th.k === 'chest' && Math.random() < CHEST_CHARM && window.NNTackle && typeof NNTackle.giveCharm === 'function') { let nm = null; try { nm = NNTackle.giveCharm(); } catch (e) {} if (nm) prize += ` \u00B7 \uD83E\uDDFF ${nm}`; }
    X.writeSave(); showCard(s.thing, th.name, text, prize);
    setTimeout(() => X.AU.sfx(th.k === 'chest' ? 'rare' : 'coin'), 350);
  }
  let ov = null, ovAt = 0;
  function closeCard() { if (!ov || !ov.classList.contains('on') || performance.now() - ovAt < 600) return; ov.classList.remove('on'); X.AU.sfx('pop'); }
  function showCard(id, name, text, prize) {
    if (!ov) {
      ov = document.createElement('div'); ov.className = 'ov'; ov.id = 'angOv';
      ov.innerHTML = '<div class="angcard"><div class="angtop">Look what came up!</div><canvas width="300" height="200"></canvas><h2></h2><p></p><div class="angprize"></div><div class="btns"><button class="btn p" type="button">Lovely!</button></div></div>';
      document.body.appendChild(ov); ov.querySelector('button').onclick = closeCard;
      addEventListener('keydown', e => { if (ov.classList.contains('on') && (e.code === 'Enter' || e.code === 'Escape')) { e.stopPropagation(); e.preventDefault(); closeCard(); } }, true);
    }
    ov.querySelector('h2').textContent = name; ov.querySelector('p').textContent = text; ov.querySelector('.angprize').textContent = prize;
    try { drawThing(ov.querySelector('canvas'), id); } catch (e) {}
    ovAt = performance.now(); ov.classList.add('on');
  }
  /* small painted pictures, drawn by code */
  function drawThing(c, id) {
    const g = c.getContext('2d'), W = c.width, H = c.height, ink = '#4a3526'; g.clearRect(0, 0, W, H);
    const bg = g.createRadialGradient(W / 2, H * .45, 10, W / 2, H / 2, W * .62); bg.addColorStop(0, '#f4fdff'); bg.addColorStop(1, '#9fd6e6'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 3; for (const [x, y, r] of [[60, 170, 26], [236, 160, 18], [150, 182, 40]]) { g.beginPath(); g.ellipse(x, y, r, r * .28, 0, 0, 6.3); g.stroke(); }
    g.fillStyle = 'rgba(120,190,215,.8)'; for (const [x, y] of [[92, 150], [205, 138], [128, 164], [178, 160]]) { g.beginPath(); g.moveTo(x, y - 7); g.quadraticCurveTo(x + 5, y + 2, x, y + 4); g.quadraticCurveTo(x - 5, y + 2, x, y - 7); g.fill(); }
    g.lineJoin = g.lineCap = 'round'; g.strokeStyle = ink; g.lineWidth = 4;
    const fs = (fill) => { g.fillStyle = fill; g.fill(); g.stroke(); };
    const barn = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 6.3); g.save(); g.lineWidth = 2; fs('#e9e2d0'); g.beginPath(); g.arc(x, y, r * .35, 0, 6.3); g.fillStyle = ink; g.fill(); g.restore(); };
    if (id === 'boot') {
      g.beginPath(); g.moveTo(112, 34); g.lineTo(160, 30); g.quadraticCurveTo(160, 86, 172, 100); g.quadraticCurveTo(226, 104, 228, 132); g.lineTo(228, 140); g.lineTo(108, 140); g.quadraticCurveTo(102, 96, 112, 34); fs('#9a6a42');
      g.beginPath(); g.rect(104, 138, 128, 12); fs('#5e4630'); g.beginPath(); g.rect(104, 138, 34, 18); fs('#5e4630');
      g.beginPath(); g.moveTo(110, 46); g.lineTo(160, 42); g.stroke();
      g.lineWidth = 3; g.strokeStyle = '#f3e6c4'; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(150, 62 + i * 14); g.lineTo(168, 58 + i * 14); g.stroke(); }
      g.strokeStyle = ink; g.lineWidth = 4; g.beginPath(); g.moveTo(196, 108); g.quadraticCurveTo(210, 96, 222, 112); g.stroke(); barn(126, 118, 7); barn(140, 126, 5);
    } else if (id === 'kettle') {
      g.beginPath(); g.moveTo(196, 96); g.quadraticCurveTo(232, 86, 240, 58); g.lineTo(252, 64); g.quadraticCurveTo(244, 104, 200, 118); fs('#8fa3ad');
      g.lineWidth = 7; g.beginPath(); g.arc(142, 74, 44, Math.PI * 1.08, Math.PI * 1.92); g.stroke(); g.lineWidth = 4;
      g.beginPath(); g.ellipse(142, 110, 62, 44, 0, 0, 6.3); fs('#a9bcc5'); g.beginPath(); g.ellipse(142, 74, 34, 10, 0, 0, 6.3); fs('#8fa3ad'); g.beginPath(); g.arc(142, 62, 7, 0, 6.3); fs('#d8584a');
      g.strokeStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.arc(128, 104, 34, Math.PI * .95, Math.PI * 1.3); g.stroke(); g.strokeStyle = ink;
      g.beginPath(); g.moveTo(166, 126); g.lineTo(176, 134); g.lineTo(170, 142); g.stroke(); barn(112, 136, 7);
    } else if (id === 'weed') {
      const cols = ['#4f9a56', '#3b8050', '#6bb468', '#2f6e4a', '#58a45c'];
      for (let i = 0; i < 9; i++) { const x0 = 80 + i * 17, a = i * 1.7; g.beginPath(); g.moveTo(x0, 150); g.bezierCurveTo(x0 - 40 * Math.sin(a), 120, x0 + 46 * Math.cos(a * 1.3), 90, 150 + 60 * Math.sin(a * 2.1), 44 + (i % 3) * 14);
        g.lineWidth = 13; g.strokeStyle = ink; g.stroke(); g.lineWidth = 7; g.strokeStyle = cols[i % 5]; g.stroke(); }
      g.lineWidth = 4; g.strokeStyle = ink; g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * .628 - 1.57, r = i % 2 ? 9 : 22; i ? g.lineTo(196 + Math.cos(a) * r, 124 + Math.sin(a) * r) : g.moveTo(196 + Math.cos(a) * r, 124 + Math.sin(a) * r); } g.closePath(); fs('#f0a83a');
    } else if (id === 'bucket') {
      g.lineWidth = 5; g.beginPath(); g.arc(150, 66, 56, Math.PI * 1.02, Math.PI * 1.98); g.stroke(); g.lineWidth = 4;
      g.beginPath(); g.moveTo(92, 62); g.lineTo(208, 62); g.lineTo(192, 150); g.lineTo(108, 150); g.closePath(); fs('#c9853f');
      g.beginPath(); g.ellipse(150, 62, 58, 12, 0, 0, 6.3); fs('#8a5a2c'); g.beginPath(); g.moveTo(100, 104); g.lineTo(200, 104); g.stroke();
      g.fillStyle = ink; for (const [x, y] of [[130, 84], [170, 122], [142, 132]]) { g.beginPath(); g.arc(x, y, 5, 0, 6.3); g.fill(); }
      g.fillStyle = '#5fb4d6'; for (const [x, y] of [[130, 98], [170, 137], [142, 148]]) { g.beginPath(); g.moveTo(x, y - 7); g.quadraticCurveTo(x + 6, y + 4, x, y + 6); g.quadraticCurveTo(x - 6, y + 4, x, y - 7); g.fill(); }
    } else if (id === 'bottle') {
      g.save(); g.translate(150, 100); g.rotate(-.28);
      g.beginPath(); g.moveTo(-82, -26); g.lineTo(26, -26); g.quadraticCurveTo(46, -24, 58, -11); g.lineTo(88, -11); g.lineTo(88, 11); g.lineTo(58, 11); g.quadraticCurveTo(46, 24, 26, 26); g.lineTo(-82, 26); g.quadraticCurveTo(-92, 0, -82, -26); fs('#7cc7a2');
      g.beginPath(); g.rect(86, -9, 16, 18); fs('#c9955a');
      g.beginPath(); g.rect(-50, -11, 56, 22); g.save(); g.lineWidth = 3; fs('#fff6dc'); g.restore(); g.lineWidth = 2; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(-42, -4 + i * 5); g.lineTo(-2 - i * 8, -4 + i * 5); g.stroke(); } g.lineWidth = 4;
      g.strokeStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.moveTo(-70, -17); g.lineTo(14, -17); g.stroke(); g.strokeStyle = ink;
      barn(-64, 16, 8); barn(-48, 22, 5); barn(30, 18, 6); barn(-76, -2, 5); g.restore();
    } else {
      g.beginPath(); g.rect(82, 84, 136, 68); fs('#a8693a');
      g.beginPath(); g.moveTo(82, 84); g.quadraticCurveTo(82, 40, 150, 40); g.quadraticCurveTo(218, 40, 218, 84); g.closePath(); fs('#bb7a44');
      for (const x of [104, 190]) { g.beginPath(); g.rect(x, 84, 14, 68); fs('#f0c64a'); g.beginPath(); g.moveTo(x, 84); g.quadraticCurveTo(x - 1, 48, x + 7, 44); g.lineTo(x + 14, 44 + (x > 150 ? 4 : -2)); g.lineTo(x + 14, 84); g.closePath(); fs('#f0c64a'); }
      g.beginPath(); g.rect(82, 80, 136, 9); fs('#f0c64a'); g.beginPath(); g.rect(139, 76, 22, 26); fs('#ffe28a'); g.beginPath(); g.arc(150, 87, 3.5, 0, 6.3); g.fillStyle = ink; g.fill(); g.beginPath(); g.moveTo(150, 88); g.lineTo(150, 96); g.stroke();
      barn(96, 140, 7); barn(206, 132, 6); barn(174, 144, 5);
      g.fillStyle = '#fff6b8'; for (const [x, y, r] of [[70, 50, 9], [234, 60, 7], [226, 30, 5]]) { g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * .785, q = i % 2 ? r * .35 : r; i ? g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q) : g.moveTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fill(); }
    }
  }

  /* ================= 2. the one that got away ================= */
  const keyOf = e => e.f + '|' + e.x + '|' + e.z;
  const partIdx = c => (c.day || 0) * 4 + X.PARTS.indexOf(c.part);
  function cleanAway() {
    if (save.away === undefined) return; if (!Array.isArray(save.away)) { save.away = []; return; }
    const now = Date.now(), n0 = save.away.length;
    save.away = save.away.filter(e => e && X.BYID[e.f] && isFinite(e.x) && isFinite(e.z) && isFinite(e.cm) && typeof e.w === 'string' && now - Math.max(e.t || 0, e.s || 0) < AWAY_DAYS * 864e5).slice(-AWAY_MAX);
    if (save.away.length !== n0) X.writeSave();
  }
  function remember(s, why) {
    const f = s.f; if (!f || s.onLand || f.id === X.BIG_ID || f.need || !ready()) return;
    if (!Array.isArray(save.away)) save.away = [];
    const top = r1(f.size[1] * AWAY_TOP), now = Date.now(), p = partIdx(G.clock || X.clock());
    let e = s.grudge ? save.away.find(o => keyOf(o) === s.grudge) : null;
    if (e) { e.n = (e.n || 1) + 1; e.cm = Math.min(top, r1(e.cm * AWAY_GROW)); e.t = now; e.p = p; }
    else {
      const at = s.at || s, w = Wd.waterAt(at.x, at.z);
      e = { f: f.id, cm: Math.min(top, r1((s.cm || X.rollSize(f)) * AWAY_GROW)), x: r1(at.x), z: r1(at.z), w: s.water || (w && w.type) || f.water, t: now, n: 1, p }; if (s.gold) e.g = 1;
      save.away.push(e);   /* a full list lets the least rare one go (the oldest of those), so a lost rare fish always gets its second chance */
      while (save.away.length > AWAY_MAX) { let k = 0; for (let i = 1; i < save.away.length; i++) if (((X.BYID[save.away[i].f] || {}).rarity || 1) < ((X.BYID[save.away[k].f] || {}).rarity || 1)) k = i; save.away.splice(k, 1); }
    }
    X.writeSave();
  }
  /* The island grew (save.isleMig.away, or a save from before save.isle existed): every remembered fish whose old spot is no
     longer fishable water of its own kind is given a new spot in that kind of water, once. Nothing is dropped, and a fish
     whose spot is still good stays put, so running this twice changes nothing. */
  const moveDue = () => !!save && (save.isleMig ? !!save.isleMig.away : save.isle !== 2 && !save.awayIsle);
  function seatOk(x, z, type, shore, others) {
    const w = Wd.waterAt(x, z); if (!w || w.type !== type || w.depth < .6 || (Wd.deckAt && Wd.deckAt(x, z))) return false;
    for (let a = 0; a < 6.2; a += 1.571) { const q = Wd.waterAt(x + Math.cos(a) * 1.6, z + Math.sin(a) * 1.6); if (!q || q.type !== type || q.depth < .3) return false; }
    if (shore && !landNear(x, z, shore)) return false;
    for (const o of others) if (hyp(o.x - x, o.z - z) < 5) return false;
    return true;
  }
  function reseat() {
    if (grudges.length) return false;                        /* wait until none is on show (their keys carry the old spot) */
    const list = Array.isArray(save.away) ? save.away : [], WT = Wd.WATERS || {}, kept = []; let moved = 0;
    for (const e of list) { if (!e || typeof e.w !== 'string' || !isFinite(e.x) || !isFinite(e.z)) continue;
      if (seatOk(e.x, e.z, e.w, e.w !== 'open' && SIGN_SHORE, kept)) { kept.push(e); continue; }
      const d = WT[e.w] && WT[e.w].drop; if (!d) { kept.push(e); continue; }
      let to = null;
      for (const shore of [5.5, SIGN_SHORE, 0]) { if (to || (shore && e.w === 'open')) continue;
        for (let r = 0; r <= 16 && !to; r += 1) { const a0 = Math.random() * 6.283, n = r ? Math.ceil(r * 3) : 1;
          for (let i = 0; i < n; i++) { const a = a0 + i * 6.283 / n, x = r1(d.x + Math.cos(a) * r), z = r1(d.z + Math.sin(a) * r); if (seatOk(x, z, e.w, shore, kept)) { to = { x, z }; break; } } } }
      if (!to) to = { x: r1(d.x), z: r1(d.z) };
      e.x = to.x; e.z = to.z; delete e.p; moved++; kept.push(e); }
    if (save.isleMig) { delete save.isleMig.away; if (!Object.keys(save.isleMig).length) delete save.isleMig; } else save.awayIsle = 1;
    X.writeSave(); return moved;
  }
  function dropGrudge(i) { const o = grudges[i]; X.island.remove(o.ring); o.ring.material.dispose(); grudges.splice(i, 1); }
  function showGrudge(e, w) {
    const f = X.BYID[e.f], s = X.makeShadow(e.x, e.z, w, f), k = keyOf(e);
    s.cm = e.cm; s.grudge = k; s.life = 30; s.sp = .5;
    if (e.g && !s.gold) { s.gold = true; s.mat.color.set('#6a4a08'); if (!s.glint) { s.glint = new T.Sprite(new T.SpriteMaterial({ map: Wd.TX.glow, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending })); s.glint.renderOrder = 3; X.island.add(s.glint); } s.glint.material.color.set('#ffe070'); }
    G.shadows.push(s);
    const ring = new T.Mesh(geo().ring, new T.MeshBasicMaterial({ color: '#c8fff2', transparent: true, opacity: 0, depthWrite: false })); ring.renderOrder = 3; X.island.add(ring);
    let rad = 1.1; for (const r of [1.1, .7, .35]) { let ok = true; for (let a = 0; a < 6.2; a += .785) { const q = Wd.waterAt(e.x + Math.cos(a) * (r + .5), e.z + Math.sin(a) * (r + .5)); if (!q || q.type !== w.type || q.depth < .3) ok = false; } rad = r; if (ok) break; }
    grudges.push({ k, s, ring, ang: Math.random() * 6.28, rad, cx: e.x, cz: e.z });
    if (!e.s || Date.now() - e.s > 6e5) { e.s = Date.now(); X.writeSave(); }
    if (!told[k] && !X.uiOpen()) { told[k] = 1; X.toast('Something familiar is circling here\u2026', 3400); }
  }
  function updateAway(dt, c) {
    for (let i = grudges.length - 1; i >= 0; i--) { const o = grudges[i], s = o.s;
      if (!alive(s)) { if (!s.done) cool[o.k] = G.t + (s.state === 'flee' || s.scared ? AWAY_COOL : 3); dropGrudge(i); continue; }
      if (s.state === 'swim') { s.life = 30; o.ang += dt * .85; s.x = o.cx + Math.cos(o.ang) * o.rad; s.z = o.cz + Math.sin(o.ang) * o.rad; s.dir = o.ang + Math.PI / 2; }
      const u = (G.t * .32 + o.ang * 0) % 1; o.ring.position.set(s.x, s.wy + .06, s.z); o.ring.scale.setScalar(1.1 + u * 1.9); o.ring.material.opacity = s.state === 'swim' ? s.a * (1 - u) * .7 : 0; }
    if ((awayT -= dt) > 0) return; awayT = 1;
    if (!ready() || G.area !== 'island' || G.running || !Array.isArray(save.away) || !save.away.length) return;
    if (moveDue()) { try { if (reseat() === false) return; } catch (err) { if (save.isleMig) delete save.isleMig.away; else save.awayIsle = 1; } }
    cleanAway(); const pi = partIdx(c);
    for (const e of save.away) { const k = keyOf(e);
      if (e.p === pi || iced(e.w) || (cool[k] || 0) > G.t || hyp(G.px - e.x, G.pz - e.z) > AWAY_SEE) continue;
      let live = false; for (const o of grudges) if (o.k === k) live = true; if (live) continue;
      if (G.fish && hyp(G.fish.tg.x - e.x, G.fish.tg.z - e.z) < 4) continue;
      const w = Wd.waterAt(e.x, e.z); if (!w || w.type !== e.w || w.depth < .3 || (Wd.deckAt && Wd.deckAt(e.x, e.z))) continue;
      showGrudge(e, w); }
  }
  function times(n) { return n === 1 ? 'once' : n === 2 ? 'twice' : n + ' times'; }

  /* ================= 3. perfect hook and a quiet streak ================= */
  function setPill() {
    const txt = streak >= 2 && ready() ? '\u2728 Perfect \u00D7' + streak : ''; if (txt === pillTxt) return; pillTxt = txt;
    if (!pill) { pill = document.createElement('div'); pill.id = 'angStreak'; document.body.appendChild(pill); }
    pill.textContent = txt; pill.classList.toggle('on', !!txt);
  }
  function endStreak() { streak = 0; setPill(); }
  function onHooked(s, q) {
    if (!s) return; if (s.fight2 && G.fish) G.fish.fight = s.fight2;
    if (!ready()) return;                                   // a new angler's first fish are not judged
    const F = G.fish, secs = F && F.biteT0 ? (1 - q) * F.biteT0 : 9;
    if (q >= PERFECT_Q || secs <= PERFECT_S) {
      streak++; s.perfect = Math.min(STREAK_CAP, streak); save.perfects = (save.perfects || 0) + 1;
      X.toast(streak > 1 ? `\u2728 Perfect hook! \u00D7${streak}` : '\u2728 Perfect hook!', 1300); X.AU.sfx('chime');
    } else streak = 0;
    setPill();
  }
  const step = () => Math.min(STREAK_CAP, streak) / STREAK_CAP;

  /* ================= start ================= */
  window.NNAngling = {
    streak: () => streak,
    init(x) {
      X = x; G = X.G; Wd = X.Wd; T = window.THREE; save = X.save; cleanAway();
      X.addMod('size', (v, s) => { if (!s || !s.perfect || !s.f) return; const f = s.f; return Math.max(v, X.rollSize(f)) + (f.size[1] - f.size[0]) * STREAK_SIZE * (s.perfect - 1); });
      X.addMod('tier', B => { if (streak) B.add('a perfect-hook streak', STREAK_RARE * step()); });
      X.addMod('gold', v => { if (streak) return v * (1 + STREAK_GOLD * step()); });
      /* the sign's and the grudge's own fish don't take the place of ordinary ones */
      X.addMod('cap', v => v + (sign ? sign.sh.length : 0) + grudges.length);
      X.addMod('few', (v, type) => { let n = 0; if (sign) for (const s of sign.sh) if (s.water === type) n++; for (const o of grudges) if (o.s.water === type) n++; return v + n; });
      X.on('scared', s => { try { signScared(s); if (s && s.grudge) { cool[s.grudge] = G.t + AWAY_COOL; s.scared = 1; } } catch (e) {} });
      X.on('hooked', onHooked);
      X.on('lost', (s, why) => { save = X.save; endStreak(); if (s && (why === 'snap' || why === 'away')) { s.done = true; remember(s, why); } });
      X.on('landed', s => {
        save = X.save; if (!s) return; s.done = true;
        if (s.sign) save.signs = (save.signs || 0) + 1;
        if (s.grudge && Array.isArray(save.away)) { const i = save.away.findIndex(o => keyOf(o) === s.grudge); if (i >= 0) { s.wonN = save.away[i].n || 1; save.away.splice(i, 1); save.awayWon = (save.awayWon || 0) + 1; } }
      });
      X.on('card', o => {
        const old = document.querySelector('#cCard .angnote'); if (old) old.remove();
        const s = o && o.s; if (!s || !s.wonN || !o.fact || !o.fact.parentNode) return;
        const p = document.createElement('p'); p.className = 'angnote'; p.textContent = `You finally got it! It beat you ${times(s.wonN)} before.`; o.fact.parentNode.insertBefore(p, o.fact);
        const b = document.getElementById('cBadges'); if (b) { const sp = document.createElement('span'); sp.className = 'ang'; sp.textContent = 'Got it at last!'; b.appendChild(sp); }
      });
      X.hooks.update.push((dt, c) => { save = X.save; updateSigns(dt); updateAway(dt, c); setPill(); });
      X.hooks.marks.push(m => { if (sign && !sign.out) m.push({ x: sign.x, z: sign.z, i: '\u2754', s: .7 }); });
    },
    /* for testing from the console */
    dbg: {
      sign(look, what, thing, dist) { save = X.save; const d = dist || 5; let p = null; for (let k = 0; k < 40 && !p; k++) { const a = G.ry + (k ? (Math.random() - .5) * (k > 12 ? 6.3 : 2) : 0), dd = d + (k > 6 ? Math.random() * 5 : 0), x = G.px + Math.sin(a) * dd, z = G.pz + Math.cos(a) * dd, w = X.okWater(x, z); if (w) p = { x, z, w }; } if (!p) return null; const S = makeSign(p.x, p.z, p.w, look, what, thing); return S && { x: S.x, z: S.z, what: S.what, look: S.look, fish: S.sh.map(s => s.f.id + (s.cm ? ' ' + s.cm : '') + (s.thing ? ' [' + s.thing + ']' : '')) }; },
      state: () => ({ sign: sign && { x: sign.x, z: sign.z, what: sign.what, look: sign.look, t: sign.t, n: sign.sh.length }, walked, need, nextAt, streak, grudges: grudges.map(o => ({ k: o.k, cm: o.s.cm, hard: o.s.hard, st: o.s.state })), fading: fading.length }),
      card(id) { const th = THINGS[id]; showCard(id, th.name, th.text, '\uD83D\uDC1A +25 shells'); },
      soon() { walked = need; nextAt = 0; },
      setStreak(n) { streak = n; setPill(); },
      end() { endSign(true); },
      reseat() { save = X.save; return moveDue() ? reseat() : 'not due'; }
    }
  };
})();
