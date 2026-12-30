'use strict';
/* ============ Nibble Nook · looking closely ============
   NNTour: a close-up viewer for the museum's tanks and cabinets and for the family aquarium.
   The camera leaves you and frames one exhibit; a card at the bottom lists what lives there.
   Tap a picture (or the fish itself) to follow it round the tank and read about it; the arrows walk
   on to the next exhibit, which is also Odalie's tour. Things you haven't found show as shadows with a hint.
   A "stop" is { title, cam:{tx,ty,tz,yaw,pitch,d,dp}, things:[{id, on, by}], objs:()=>[{id,o}], spin, line }.
   game.js reads G.view for the camera and sends taps through X.emit('viewtap' | 'roomtap'). */
(function () {
  const $ = id => document.getElementById(id);
  let X, G, el, stops = [], idx = 0, sel = null, base = null, ray = null, v2 = null, tmp = null, onClose = null;
  const stars = n => '★'.repeat(n) + '☆'.repeat(5 - n);
  const SHADOW = ['tiny', 'small', 'medium-sized', 'large', 'huge', 'finned'];

  function thing(id) { return X.BYID[id] || X.FINDS[id]; }
  function seasonsText(f) { const s = f.seasons || [0, 1, 2, 3]; return s.length >= 4 ? 'all year' : s.map(i => X.INFO.seasons[i]).join(', '); }
  function whereFind(f) { return window.NNFinds ? NNFinds.whereText(f) : 'around the island'; }

  function detailHTML(t) {
    const f = thing(t.id), save = X.save, fish = !!X.BYID[t.id], j = fish ? save.journal[t.id] : save.finds[t.id];
    const out = fish ? X.isOut(f) : (window.NNFinds && NNFinds.out ? NNFinds.out(f, G.clock) : false);
    const when = fish ? `${X.whenHint(f)} · ${seasonsText(f)}${f.weather ? ' · only in ' + f.weather.join(' or ') : ''}` : `${whereFind(f)} · ${seasonsText(f)}${f.weather ? ' · only in ' + f.weather.join(' or ') : ''}`;
    const now = out ? '<span class="vnow">✨ Around right now</span>' : '';
    if (!t.on && !j) return `<div class="vd"><div class="vpic unk">${pic(t.id, 96)}</div><div class="vtx"><b>???</b><small class="rar${f.rarity}t">${stars(f.rarity)} ${X.RAR[f.rarity - 1]}</small>
      <p>${fish ? `A ${SHADOW[f.shadow - 1] || ''} shadow somewhere in the ${X.INFO.waters[f.water]}.` : `Something to look for ${whereFind(f)}.`} ${now}</p></div></div>`;
    const mine = j ? (fish ? `Caught <b>${j.n}</b> · biggest <b>${j.best} cm</b>${j.gold ? ` · ✨ golden <b>${j.gold}</b>` : ''}` : `Found <b>${j.n || 1}</b>`) : 'You haven\u2019t found one yourself yet.';
    return `<div class="vd"><div class="vpic${t.on ? '' : ' dim'}">${pic(t.id, 96)}</div><div class="vtx"><b>${f.name}</b><small class="rar${f.rarity}t">${stars(f.rarity)} ${X.RAR[f.rarity - 1]}</small>
      <p>${t.by ? `Given by <b>${X.esc(t.by)}</b>. ` : ''}${t.on ? '' : '<i>Not here yet.</i> '}${mine}<br>${fish ? 'Lives' : 'Look'} ${when}. ${now}</p>${t.on || j ? `<p class="vfact">${f.fact || ''}</p>` : ''}</div></div>`;
  }
  function pic(id, px) { return X.BYID[id] ? X.portraitTag(id, px) : X.findTag(id, Math.round(px * .7)); }

  function render() {
    const s = stops[idx], have = s.things.filter(t => t.on).length;
    $('vTitle').innerHTML = `${X.esc(s.title)} <small>${have}/${s.things.length}</small>`;
    $('vPrev').style.visibility = $('vNext').style.visibility = stops.length > 1 ? 'visible' : 'hidden';
    $('vStrip').innerHTML = s.things.map(t => { const known = t.on || (X.BYID[t.id] ? X.save.journal[t.id] : X.save.finds[t.id]);
      return `<button class="vc ${t.on ? 'rar' + thing(t.id).rarity : known ? 'dim' : 'unk'}${sel === t.id ? ' on' : ''}" data-v="${t.id}">${pic(t.id, 60)}</button>`; }).join('') || '<p class="dim">Nothing here yet.</p>';
    const t = s.things.find(t => t.id === sel);
    $('vInfo').innerHTML = t ? detailHTML(t) : `<p class="vline">${s.line || ''}</p>`;
    X.paintPortraits(el);
    const on = $('vStrip').querySelector('.on'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest', inline: 'center' });
  }
  function frame() { const s = stops[idx]; base = s.cam; sel = null; G.view = Object.assign({ spin: s.spin || 0 }, base); G.adjY = G.adjP = 0; }
  function go(i) { idx = (i + stops.length) % stops.length; frame(); X.AU.sfx('ui'); render(); }
  function pick(id) {
    const s = stops[idx]; if (sel === id) id = null; sel = id; X.AU.sfx('pop');
    const o = id && s.objs ? (s.objs().find(o => o.id === id) || {}).o : null;
    G.view = Object.assign({ spin: 0 }, base, o ? { follow: o, d: base.fd || 3.4, dp: base.fdp || 4.4, pitch: Math.min(base.pitch, .12) } : { spin: id ? 0 : stops[idx].spin || 0 });
    render();
  }
  function open(list, i, done) {
    if (!list.length) return; X.closeAll(); stops = list; idx = Math.max(0, Math.min(list.length - 1, i || 0)); onClose = done || null;
    frame(); document.body.classList.add('viewing'); el.classList.add('on'); render();
  }
  function close() { if (!G.view) return; G.view = null; el.classList.remove('on'); document.body.classList.remove('viewing'); G.snapCam = false; const f = onClose; onClose = null; if (f) f(); }

  /* a tap on the picture itself: did it land on one of this exhibit's creatures? */
  function hit(cx, cy, objs, exact) {
    if (!ray) { ray = new THREE.Raycaster(); v2 = new THREE.Vector2(); }
    v2.set(cx / innerWidth * 2 - 1, -(cy / innerHeight) * 2 + 1); ray.setFromCamera(v2, X.cam);
    let best = null, bd = 1e9;
    for (const it of objs) { const h = ray.intersectObject(it.o, true)[0]; if (h && h.distance < bd) { bd = h.distance; best = it; } }
    if (best || exact) return best;
    // fish are small on a phone: accept the nearest one within a thumb's width
    tmp = tmp || new THREE.Vector3(); let bp = Math.max(34, Math.min(innerWidth, innerHeight) * .06);
    for (const it of objs) { it.o.getWorldPosition(tmp).project(X.cam); if (tmp.z > 1) continue; const d = Math.hypot((tmp.x + 1) / 2 * innerWidth - cx, (1 - tmp.y) / 2 * innerHeight - cy); if (d < bp) { bp = d; best = it; } }
    return best;
  }

  /* ---------- the museum's stops: nine tanks, then the four cabinets ---------- */
  function museumStops() {
    const r = G.interior, save = X.save; if (!r || r.kind !== 'museum') return [];
    const out = r.tanks.map(tk => {
      const all = X.FISH.filter(f => f.water === tk.water), have = all.filter(f => save.museum.includes(f.id)).length, side = tk.w < tk.d;
      const outNow = all.filter(f => !save.museum.includes(f.id) && X.isOut(f)).length, x = tk.g.position.x, z = tk.g.position.z;
      return { tk, title: X.INFO.waters[tk.water] + ' wing', things: all.map(f => ({ id: f.id, on: save.museum.includes(f.id) })),
        objs: () => tk.fish.map(o => ({ id: o.sp.id, o: o.m })),
        cam: { tx: x, ty: tk.y0 + tk.h * .5, tz: z, yaw: side ? (x < 0 ? Math.PI / 2 : -Math.PI / 2) : 0, pitch: .14, d: 8, dp: 9.5 },
        line: have >= all.length ? `Every fish of the ${X.INFO.waters[tk.water]} is here. A complete wing!` : have ? `${have} of ${all.length} so far.${outNow ? ` ${outNow} we still need ${outNow > 1 ? 'are' : 'is'} out there right now.` : ''} Tap a fish to follow it.` : `This tank is waiting for its first fish from the ${X.INFO.waters[tk.water]}.${outNow ? ` ${outNow} kind${outNow > 1 ? 's are' : ' is'} out there right now.` : ''}` };
    });
    for (const c of r.cabs || []) { const all = Object.values(X.FINDS).filter(f => f.kind === c.kind), have = all.filter(f => save.museumF.includes(f.id)).length;
      out.push({ cab: c, title: 'Cabinet of ' + NN_FINDINFO.kinds[c.kind], things: all.map(f => ({ id: f.id, on: save.museumF.includes(f.id) })), objs: () => c.sprites,
        cam: { tx: c.x, ty: 5.4, tz: c.z, yaw: 0, pitch: .03, d: Math.max(6.5, c.w * .95), dp: Math.max(9, c.w * 1.9), fd: 3, fdp: 4 },
        line: have >= all.length ? 'Complete! Every one found and framed.' : `${have} of ${all.length} so far. Shadows are the ones still to find.` }); }
    return out;
  }
  function museum(i, intro) { const s = museumStops(); if (!s.length) return; open(s, i || 0); if (intro) { s[idx].line = intro + ' ' + s[idx].line; render(); } }

  window.NNTour = {
    open, close, museum, isOpen: () => !!(G && G.view),
    init(x) {
      X = x; G = X.G;
      el = document.createElement('div'); el.id = 'viewer';
      el.innerHTML = `<div class="vhead"><button class="round" id="vPrev" aria-label="Previous">◀</button><h3 id="vTitle"></h3><button class="round" id="vNext" aria-label="Next">▶</button><button class="round x" id="vX" aria-label="Close">✕</button></div>
        <div class="vstrip" id="vStrip"></div><div class="vinfo" id="vInfo"></div>`;
      document.body.appendChild(el);
      $('vPrev').onclick = () => go(idx - 1); $('vNext').onclick = () => go(idx + 1); $('vX').onclick = () => { X.AU.sfx('ui'); close(); };
      $('vStrip').onclick = e => { const b = e.target.closest('[data-v]'); if (b) pick(b.dataset.v); };
      addEventListener('keydown', e => { if (!G.view) return; if (e.code === 'ArrowRight' || e.code === 'KeyD') go(idx + 1); else if (e.code === 'ArrowLeft' || e.code === 'KeyA') go(idx - 1); });
      X.on('viewtap', (cx, cy) => { const s = stops[idx]; if (!s || !s.objs) return; const h = hit(cx, cy, s.objs()); if (h) { if (h.id !== sel) pick(h.id); } else if (sel) pick(sel); });
      // in the museum, tapping a tank or a cabinet opens it
      X.on('roomtap', (cx, cy) => { const r = G.interior; if (!r || r.kind !== 'museum') return; const s = museumStops();
        const h = hit(cx, cy, s.map((st, i) => ({ id: i, o: st.tk ? st.tk.g : st.cab.back })), true); if (h) open(s, h.id); });
      X.hooks.interact.push(() => { const r = G.interior; if (!r || r.kind !== 'museum' || G.view) return null;
        for (let i = 0; i < r.tanks.length; i++) { const c = r.colliders[i], dx = Math.max(c.x0 - G.px, 0, G.px - c.x1), dz = Math.max(c.z0 - G.pz, 0, G.pz - c.z1); if (Math.hypot(dx, dz) < 1.5) return { label: 'Look', go: () => museum(i) }; }
        return null; });
      X.hooks.update.push(dt => { if (G.view && G.view.spin) G.adjY += dt * G.view.spin; });
    }
  };
})();
