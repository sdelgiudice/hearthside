'use strict';
/* ============ Nibble Nook · your nook ============
   A room you build yourself: tanks of many sizes that you stock with fish, ornaments, floors, backdrops and
   lights; furniture and wall things placed freely on a half-step grid; wallpaper, flooring and bigger rooms.
   The whole layout is the save (save.nook) and is what family see when they visit.
   Exposes window.NNNook; game.js calls init(X), room(), migrate(save), pointer/key/cam while decorating. */
(function(){
  const $ = id => document.getElementById(id);
  const D = () => (window.NN_DECORINFO && NN_DECORINFO.byId) || {}, ART = () => window.NNDecorArt;
  const SIZES = [[12, 9], [15, 11], [18, 13], [22, 16]], SIZE_NAME = ['Snug', 'Roomy', 'Grand', 'Great Hall'], HH = 4.4;
  const START = { t_small: 2, f_bed: 1, s_sand: 1, b_plain: 1, l_white: 1, p_wood: 1, r_planks: 1, f_rug_home: 1, f_lamp_home: 1, w_window: 1, o_welcome: 1 };
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  let FM = null; const FIND = id => { if (!FM) { FM = {}; for (const f of window.NN_FINDS || []) FM[f.id] = f; } return FM[id]; }, ofind = o => typeof o === 'string' && o.indexOf('find:') === 0 ? FIND(o.slice(5)) : null;
  /* Growing your home (home.js, the ladder at Oakley's): the room's size comes from the ladder; a cellar adds a larder hatch
     by the door; a loft adds stairs and a second room, kept inside the nook itself (nook.loft) so family see it too. */
  const LOFT_SIZE = 1, hasStep = (nook, id) => !!(nook && Array.isArray(nook.home) && nook.home.includes(id));
  const stairAt = (W, Dp) => ({ x: -Math.min(5, W / 2 - 1.4), z: Dp / 2 - 1.3 }), hatchAt = (W, Dp) => ({ x: -Math.min(2.9, W / 2 - 3.2), z: Dp / 2 - 1.05 });
  const zoneOf = (p, hw, hd) => ({ x0: p.x - hw, x1: p.x + hw, z0: p.z - hd, z1: p.z + hd });
  /* floor that solid furniture must leave free: the stairs (a room with a loft, and the loft itself) and the larder hatch */
  function keepClear(nook, up) { const [W, Dp] = SIZES[nook.size] || SIZES[0], out = [], base = up ? null : nook;
    if (up || (base && base.loft)) out.push(zoneOf(stairAt(W, Dp), 1.0, .85)); if (base && hasStep(base, 'cellar')) out.push(zoneOf(hatchAt(W, Dp), .6, .6)); return out; }
  const newLoft = () => ({ v: 2, size: LOFT_SIZE, paper: 'p_wood', flr: 'r_planks', items: [], up: 1 });
  const critCap = d => Math.max(1, Math.floor(d.cap / 2));
  let X, G, save, R = null;      // R: the built room (scene + runtime)
  const lam = o => new THREE.MeshLambertMaterial(o);

  /* ---------- layouts ---------- */
  function fromTanks(list) {
    const items = [{ id: 'f_bed', x: -4.5, z: -2.5, r: 0 }], spots = [[-2, -3.75, 0], [0, -3.75, 0], [2, -3.75, 0], [4, -3.75, 0], [5.25, -1, 1], [5.25, 1.5, 1]];
    const n = Math.max(2, Math.min(6, list.length));
    for (let i = 0; i < n; i++) { const s = spots[i], f = list[i]; items.push({ id: 't_small', x: s[0], z: s[1], r: s[2], fish: f ? [{ f: f.f, cm: f.cm }] : [], orn: [], sub: 's_sand', back: 'b_plain', light: 'l_white' }); }
    return { v: 2, size: 0, paper: 'p_wood', flr: 'r_planks', items };
  }
  function migrate(s) {
    if (!s.nook || s.nook.v !== 2) { const old = s.nook && Array.isArray(s.nook.tanks) ? s.nook.tanks.filter(Boolean) : []; s.nook = fromTanks(old); s.decor = s.decor || {}; s.decor.t_small = Math.max(s.decor.t_small || 0, Math.max(2, old.length)); }
    s.decor = s.decor || {}; for (const k in START) s.decor[k] = Math.max(s.decor[k] || 0, START[k]);
    if (!Array.isArray(s.nook.items)) s.nook.items = [];
    /* Nothing is ever dropped because a catalogue is missing: with no decor list (its file did not load) the layout is
       left exactly as it is, and with no fish list the tanks keep their fish. Only pieces and fish that a loaded list
       really does not know are removed. */
    if (!haveD()) return;
    const tidy = list => { const out = list.filter(it => it && typeof it === 'object' && D()[it.id]); for (const it of out) if (D()[it.id].kind === 'tank') { it.fish = (Array.isArray(it.fish) ? it.fish : []).filter(f => f && (!haveF() || X_BY(f.f))); it.orn = Array.isArray(it.orn) ? it.orn : []; } return out; };
    s.nook.items = tidy(s.nook.items);
    if (s.nook.loft) { const L = s.nook.loft; if (typeof L !== 'object' || !Array.isArray(L.items)) delete s.nook.loft; else { L.v = 2; L.up = 1; L.size = LOFT_SIZE; L.paper = L.paper || 'p_wood'; L.flr = L.flr || 'r_planks'; L.items = tidy(L.items); } }
    unblock(s.nook); kit(s);
  }
  const haveD = () => Object.keys(D()).length > 0, haveF = () => (window.NN_FISH || []).length > 0;
  /* The way in must stay clear. The decorator never lets a solid piece stand in the doorway or on the visitor's spot, but
     a layout saved some other way (an old bug wrote a piece where it hovered in the hand) may have one there: each such
     piece is moved to the nearest free spot, or waits in the decorate tray if the room has none. Ground floor only. */
  function unblock(nook) {
    if (!nook || nook.up || !Array.isArray(nook.items) || !haveD()) return 0; const [W, Dp] = SIZES[nook.size] || SIZES[0], v = { x: Math.min(3.4, W / 2 - 2), z: Dp / 2 - 1.1 }; let n = 0;
    const zones = [{ x0: -1.3, x1: 1.3, z0: Dp / 2 - 2.4, z1: Dp / 2 }, { x0: v.x - .5, x1: v.x + .5, z0: v.z - .5, z1: v.z + .5 }];
    for (const it of nook.items.slice()) { const d = D()[it.id]; if (!d || d.kind === 'wall' || d.solid === false || !isFinite(it.x) || !isFinite(it.z)) continue;
      const w = (it.r & 1) ? d.d : d.w, dd = (it.r & 1) ? d.w : d.d, b = { x0: it.x - w / 2, x1: it.x + w / 2, z0: it.z - dd / 2, z1: it.z + dd / 2 };
      if (!zones.some(q => b.x0 < q.x1 - .01 && b.x1 > q.x0 + .01 && b.z0 < q.z1 - .01 && b.z1 > q.z0 + .01)) continue;
      nook.items = nook.items.filter(o => o !== it); const spot = freeSpot(nook, it.id, [[it.x, it.z]]);
      if (spot) { it.x = spot.x; it.z = spot.z; it.r = 0; nook.items.push(it); } n++; }
    return n;
  }
  /* The starter home kit: a rag rug, a jar lantern, a window and a welcome sign for the tank. Every player gets it once
     (nook.kit marks it done). Pieces only ever go into free floor and wall space, so a layout someone has already made is
     left exactly as it was; anything that finds no room simply waits in the decorate tray. */
  const KIT = [['f_rug_home', [[0, -1.5], [0, .5], [2.5, -1]]], ['f_lamp_home', [[-5.75, -.25], [1.25, -4.25], [5.75, -4.25]]], ['w_window', [[3.5], [-3.5], [0]]]];
  function freeSpot(nook, id, prefs) {
    const d = D()[id], [W, Dp] = SIZES[nook.size] || SIZES[0], items = nook.items, bx = it => { const q = D()[it.id], w = (it.r & 1) ? q.d : q.w, dd = (it.r & 1) ? q.w : q.d; return { x0: it.x - w / 2, x1: it.x + w / 2, z0: it.z - dd / 2, z1: it.z + dd / 2 }; };
    const floor = items.filter(o => D()[o.id].kind !== 'wall');
    if (d.kind === 'wall') {
      const lenOf = wl => wl === 0 ? W : Dp, fits = (wl, x) => x - d.w / 2 >= -lenOf(wl) / 2 + .1 && x + d.w / 2 <= lenOf(wl) / 2 - .1 && !items.some(o => D()[o.id].kind === 'wall' && (o.wl | 0) === wl && Math.abs(o.x - x) < (D()[o.id].w + d.w) / 2 - .05);
      const hidden = (wl, x) => floor.some(o => { if (D()[o.id].solid === false) return false; const b = bx(o); return wl === 0 ? b.z0 < -Dp / 2 + 1.6 && b.x0 < x + d.w / 2 && b.x1 > x - d.w / 2 : wl === 1 ? b.x0 < -W / 2 + 1.6 && b.z0 < x + d.w / 2 && b.z1 > x - d.w / 2 : b.x1 > W / 2 - 1.6 && b.z0 < x + d.w / 2 && b.z1 > x - d.w / 2; });
      const c = prefs.map(p => [0, p[0]]); for (const wl of [0, 1, 2]) for (let x = -lenOf(wl) / 2 + 1; x <= lenOf(wl) / 2 - 1; x += .5) c.push([wl, x]);
      const hit = c.find(([wl, x]) => fits(wl, x) && !hidden(wl, x)) || c.find(([wl, x]) => fits(wl, x)); return hit ? { id, wl: hit[0], x: hit[1] } : null;
    }
    const v = { x: Math.min(3.4, W / 2 - 2), z: Dp / 2 - 1.1 }, solid = d.solid !== false;
    const ok = (x, z) => { const b = { x0: x - d.w / 2, x1: x + d.w / 2, z0: z - d.d / 2, z1: z + d.d / 2 }, hits = q => b.x0 < q.x1 - .01 && b.x1 > q.x0 + .01 && b.z0 < q.z1 - .01 && b.z1 > q.z0 + .01;
      if (b.x0 < -W / 2 - .01 || b.x1 > W / 2 + .01 || b.z0 < -Dp / 2 - .01 || b.z1 > Dp / 2 + .01) return false;
      if (hits({ x0: -1.3, x1: 1.3, z0: Dp / 2 - 2.4, z1: Dp / 2 }) || hits({ x0: v.x - .5, x1: v.x + .5, z0: v.z - .5, z1: v.z + .5 })) return false;
      if (solid && keepClear(nook, !!nook.up).some(hits)) return false;
      return !floor.some(o => (D()[o.id].solid === false) === !solid && hits(bx(o))); };
    const c = prefs.slice(); for (let x = -W / 2 + d.w / 2; x <= W / 2 - d.w / 2 + .01; x += .5) for (let z = -Dp / 2 + d.d / 2; z <= Dp / 2 - d.d / 2 + .01; z += .5) c.push([x, z, Math.hypot(x - prefs[0][0], z - prefs[0][1])]);
    const rest = c.slice(prefs.length).sort((a, b) => a[2] - b[2]), hit = [...prefs, ...rest].find(p => ok(p[0], p[1])); return hit ? { id, x: hit[0], z: hit[1], r: 0 } : null;
  }
  function kit(s) {
    const nook = s.nook; if (!nook || nook.kit || !D().o_welcome) return; nook.kit = 1;
    const has = id => nook.items.some(it => it.id === id || (it.orn || []).includes(id));
    for (const [id, prefs] of KIT) { if (!D()[id] || has(id)) continue; const it = freeSpot(nook, id, prefs); if (it) nook.items.push(it); }
    if (!has('o_welcome')) for (const it of nook.items) { const d = D()[it.id]; if (d.kind !== 'tank') continue; it.orn = it.orn || []; let i = 0; while (i < d.slots && it.orn[i]) i++; if (i < d.slots) { it.orn[i] = 'o_welcome'; break; } }
  }
  const X_BY = id => (window.NN_FISH || []).some(f => f.id === id);
  function clean(nook) { if (!nook || nook.v !== 2) return fromTanks((nook && nook.tanks || []).filter(Boolean)); nook.items = (nook.items || []).filter(it => it && (!haveD() || D()[it.id])); return nook; }
  const fishCount = nook => { nook = clean(nook); const n = l => l.items.reduce((a, it) => a + (it.fish ? it.fish.length : 0), 0); return n(nook) + (nook.loft && Array.isArray(nook.loft.items) ? n(clean(nook.loft)) : 0); };
  function charm(nook) {
    nook = clean(nook); let c = 0; const seen = new Set(), by = {}; for (const f of window.NN_FISH || []) by[f.id] = f;
    const rooms = [nook]; if (nook.loft && Array.isArray(nook.loft.items)) rooms.push(clean(nook.loft));   // the loft counts too: its things, its wallpaper and its floor
    for (const rm of rooms) { for (const it of rm.items) { const d = D()[it.id]; seen.add(it.id); c += Math.max(2, Math.round(d.price / 60));
      for (const f of it.fish || []) { const sp = by[f.f]; if (sp) c += sp.rarity * sp.rarity * 2 * (f.g ? 3 : 1); }
      for (const o of it.orn || []) if (o && D()[o]) { seen.add(o); c += Math.round(D()[o].price / 80) + 1; } else if (ofind(o)) c += ofind(o).rarity * 3;
      for (const k of it.crit || []) if (FIND(k)) c += FIND(k).rarity * FIND(k).rarity * 2;
      for (const k of ['sub', 'back', 'light']) if (it[k] && D()[it[k]] && D()[it[k]].price) c += 3;
      if (it.show) c += 4; }
      if (rm.paper !== 'p_wood') c += 6; if (rm.flr !== 'r_planks') c += 6; }
    c += nook.size * 15 + seen.size * 2; return c;
  }
  const cur = () => R && R.up && save.nook.loft ? save.nook.loft : save.nook;   // the floor you are standing on
  const used = id => { let n = 0; for (const rm of [save.nook, save.nook.loft]) if (rm && rm.items) for (const it of rm.items) { if (it.id === id) n++; if (it.orn) for (const o of it.orn) if (o === id) n++; } for (const o of (save.home && save.home.porch) || []) if (o === id) n++; if (held && held.it.id === id && !cur().items.includes(held.it)) n++; return n; };
  const avail = id => (save.decor[id] || 0) - used(id);

  /* ---------- thumbnails ---------- */
  const thumbs = {}; let tr = null, ts = null, tc = null;
  function thumb(id, big) {
    const key = id + (big ? '@big' : ''); if (thumbs[key]) return thumbs[key]; const d = D()[id]; if (!d || !ART()) return '';
    const c = document.createElement('canvas'); c.width = c.height = big ? 448 : 112; const g = c.getContext('2d'); if (big) g.scale(4, 4);
    const img = t => { if (t && t.image) { g.save(); g.beginPath(); g.roundRect(6, 6, 100, 100, 14); g.clip(); g.drawImage(t.image, 6, 6, 100, 100); g.restore(); g.strokeStyle = '#4a3526'; g.lineWidth = 4; g.beginPath(); g.roundRect(6, 6, 100, 100, 14); g.stroke(); } };
    try {
      if (d.kind === 'paper') img(ART().wallTex(id)); else if (d.kind === 'flr') img(ART().floorTex(id)); else if (d.kind === 'sub') img(ART().subTex(id));
      else if (d.kind === 'back') { const t = ART().backdrop(id); if (t) img(t); else { g.fillStyle = '#bfe8f4'; g.beginPath(); g.roundRect(6, 6, 100, 100, 14); g.fill(); g.strokeStyle = '#4a3526'; g.lineWidth = 4; g.stroke(); } }
      else if (d.kind === 'light') { const gr = g.createRadialGradient(56, 56, 4, 56, 56, 50); gr.addColorStop(0, '#fff'); gr.addColorStop(.35, d.cycle ? '#ff9ad0' : d.color); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 112, 112); if (d.cycle) { for (let i = 0; i < 6; i++) { g.fillStyle = `hsl(${i * 60},90%,65%)`; g.beginPath(); g.arc(56 + Math.cos(i) * 30, 56 + Math.sin(i) * 30, 9, 0, 7); g.fill(); } } }
      else {
        if (tr && tr.getContext().isContextLost()) { try { tr.dispose(); } catch (e) {} tr = null; }   /* browsers take the oldest 3D picture away when a page or its neighbours hold too many: start the little one afresh */
        if (!tr) { tr = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); tr.setSize(448, 448, false); tr.outputColorSpace = THREE.SRGBColorSpace; ts = new THREE.Scene(); ts.add(new THREE.HemisphereLight('#fff6e6', '#8a6a50', 2.6)); const dl = new THREE.DirectionalLight('#fff', 1.8); dl.position.set(3, 6, 5); ts.add(dl); tc = new THREE.PerspectiveCamera(30, 1, .1, 100); }
        const m = ART().build(id); if (d.kind === 'tank') dressPreview(m, d); ts.add(m); const bx = new THREE.Box3().setFromObject(m), sz = bx.getSize(new THREE.Vector3()), ct = bx.getCenter(new THREE.Vector3()), r = Math.max(sz.x, sz.y, sz.z) * .5 + .05, dist = r / Math.tan(.26) * 1.05;
        const wall = d.kind === 'wall'; tc.position.set(ct.x + dist * (wall ? .25 : .55), ct.y + dist * (wall ? .1 : .45), ct.z + dist * (wall ? .95 : .72)); tc.lookAt(ct); tr.render(ts, tc); if (tr.getContext().isContextLost()) { ts.remove(m); return ''; } g.drawImage(tr.domElement, 0, 0, 112, 112); ts.remove(m);
      }
    } catch (e) { console.error('thumb', id, e); }
    return thumbs[key] = c.toDataURL();
  }
  function dressPreview(m, d) { const s = m.getObjectByName('substrate'); if (s && ART().subTex) { s.material.map = ART().subTex('s_sand'); s.material.needsUpdate = true; } }
  const thumbTag = (id, px = 56) => `<img class="th" data-thumb="${id}" width="${px}" height="${px}" alt="">`;
  function paintThumbs(root) { root.querySelectorAll('img[data-thumb]').forEach(im => { if (!im.src) im.src = thumb(im.dataset.thumb); }); }

  /* ---------- the room shell ---------- */
  function build() {
    const scene = new THREE.Scene(); scene.background = new THREE.Color('#2a2018');
    scene.add(new THREE.HemisphereLight('#fff0d8', '#8a6a50', 2.3)); const dl = new THREE.DirectionalLight('#fff4e0', 1.7); dl.position.set(4, 12, 8); scene.add(dl); const pl = new THREE.PointLight('#ffcf8a', 1.2, 40, 1.6); pl.position.set(0, 5, 0); scene.add(pl);
    const shell = new THREE.Group(), stuff = new THREE.Group(), tools = new THREE.Group(); scene.add(shell, stuff, tools);
    const mark = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#58d070', transparent: true, opacity: .45, depthWrite: false })); mark.rotation.x = -Math.PI / 2; mark.position.y = .04; mark.visible = false; mark.renderOrder = 4; tools.add(mark);
    const grid = new THREE.GridHelper(30, 60, '#fff6e6', '#fff6e6'); grid.material.transparent = true; grid.material.opacity = .16; grid.position.y = .03; grid.visible = false; tools.add(grid);
    R = { kind: 'nook', scene, shell, stuff, mark, grid, faded: true, objs: [], layout: null, readonly: false, W: 12, Dp: 9, title: null, cols: [],
      get colliders() { return R.cols; }, get bounds() { return { x0: -R.W / 2 + .6, x1: R.W / 2 - .6, z0: -R.Dp / 2 + .6, z1: R.Dp / 2 - .5 }; },
      up: false, base: null,
      get spawn() { return { x: 0, z: R.Dp / 2 - 1.8, ry: Math.PI }; }, get exit() { return R.up ? null : { x: 0, z: R.Dp / 2 - .4, r: 1.4 }; }, get visit() { return R.up ? { x: 999, z: 999 } : { x: Math.min(3.4, R.W / 2 - 2), z: R.Dp / 2 - 1.1 }; }, get camMax() { return 15 + R.layout.size * 3; },
      load(layout, readonly) { R.base = clean(layout); R.up = false; R.layout = R.base; R.readonly = readonly; if (R.outTag) R.outTag.visible = true; buildShell(); buildItems(); },
      setOwner(name) { R.owner = name; if (R.title) R.scene.remove(R.title); R.title = NNActors.label(R.up ? String(name).replace(/Nook$/, 'Loft') : name, { h: .6, bg: '#f0a83a', fg: '#4a3526', border: '#4a3526' }); R.title.position.set(0, 3.9, -R.Dp / 2 + .4); R.scene.add(R.title); },
      interact, update };
    return R;
  }
  function buildShell() {
    const sh = R.shell, stairs = R.up || !!(R.base && R.base.loft), hatch = !R.up && hasStep(R.base, 'cellar'), key = [R.layout.size, R.layout.flr, R.layout.paper, R.up ? 'u' : 'd', stairs ? 's' : '', hatch ? 'h' : ''].join(); if (R.shellKey === key && sh.children.length) return; R.shellKey = key;   // same room as last time: keep it
    NNActors.freeAll(sh, [NNWorld.TX.wood, NNWorld.TX.bark]);   // the old shell's meshes, materials and its own copies of the floor and wall pictures
    while (sh.children.length) { const m = sh.children[0]; sh.remove(m); }
    const [w, d] = SIZES[R.layout.size] || SIZES[0]; R.W = w; R.Dp = d;
    const ft = ART().floorTex(R.layout.flr || 'r_planks').clone(); ft.needsUpdate = true; ft.wrapS = ft.wrapT = THREE.RepeatWrapping; ft.repeat.set(w / 4, d / 4);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), lam({ map: ft })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; sh.add(floor);
    const walls = [[0, -d / 2, 0, w], [-w / 2, 0, Math.PI / 2, d], [w / 2, 0, -Math.PI / 2, d], [0, d / 2, Math.PI, w]];
    for (const [x, z, ry, len] of walls) { const t = ART().wallTex(R.layout.paper || 'p_wood').clone(); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(len / 4, HH / 4);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(len, HH), lam({ map: t })); m.position.set(x, HH / 2, z); m.rotation.y = ry; sh.add(m);
      const b = new THREE.Mesh(new THREE.BoxGeometry(len, .3, .12), lam({ color: '#6a4a30' })); b.position.set(x, .15, z); b.rotation.y = ry; sh.add(b); }
    R.stair = stairs ? stairAt(w, d) : null; R.hatch = hatch ? hatchAt(w, d) : null;
    if (R.stair) sh.add(stairModel(R.stair, R.up)); if (R.hatch) sh.add(hatchModel(R.hatch));
    if (R.up) { if (R.owner) R.setOwner(R.owner); return; }   // the loft has no front door and no visiting post
    const dg = new THREE.Group(); dg.position.set(0, 0, d / 2 - .1); dg.rotation.y = Math.PI; sh.add(dg);
    const fr = new THREE.Mesh(new THREE.BoxGeometry(2, 2.8, .2), NNWorld.fadeable(lam({ color: '#5a3a22' }))); fr.position.y = 1.4; dg.add(fr); const dd = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.5, .25), NNWorld.fadeable(lam({ map: NNWorld.TX.wood }))); dd.position.y = 1.25; dg.add(dd);
    const mat = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.2), lam({ color: '#c8443a' })); mat.rotation.x = -Math.PI / 2; mat.position.set(0, .02, -.9); dg.add(mat);
    const v = R.visit, post = new THREE.Group(); post.position.set(v.x, 0, v.z); sh.add(post);
    const pp = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, 1.6, 6), lam({ map: NNWorld.TX.bark })); pp.position.y = .8; post.add(pp); const sg = NNActors.label('Visit family', { bg: '#f6e6b4', fg: '#4a3526', border: '#4a3526', h: .42 }); sg.position.y = 1.75; post.add(sg);
    if (R.owner) R.setOwner(R.owner);
  }

  /* the stairs (five chunky steps up the front wall, or the railed stairwell in the loft) and the larder hatch */
  function stairModel(p, up) {
    const g = new THREE.Group(); g.position.set(p.x, 0, p.z); const wood = lam({ map: NNWorld.TX.wood }), dark = lam({ color: '#5a3a22' });
    if (up) { const hole = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.4), lam({ color: '#1c130c' })); hole.rotation.x = -Math.PI / 2; hole.position.y = .025; g.add(hole);
      for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(.4, .05, 1.2), wood); s.position.set(-.5 + i * .45, .03 + i * .004, 0); s.material = i ? dark : wood; g.add(s); }
      for (const [x, z, w, dd] of [[0, -.75, 1.9, .1], [-.9, 0, .1, 1.5]]) { const r = new THREE.Mesh(new THREE.BoxGeometry(w, .1, dd), dark); r.position.set(x, .95, z); g.add(r); }
      for (const [x, z] of [[-.9, -.75], [.9, -.75], [-.9, .7]]) { const q = new THREE.Mesh(new THREE.BoxGeometry(.12, 1, .12), dark); q.position.set(x, .5, z); g.add(q); } }
    else { for (let i = 0; i < 5; i++) { const h = (i + 1) * .34, s = new THREE.Mesh(new THREE.BoxGeometry(.36, h, 1.4), i % 2 ? dark : wood); s.position.set(.72 - i * .36, h / 2, 0); g.add(s); }
      const rail = new THREE.Mesh(new THREE.BoxGeometry(.1, 2.5, .1), dark); rail.position.set(-.85, 1.25, -.65); g.add(rail); }
    const tag = NNActors.label(up ? 'Downstairs ▼' : 'Upstairs ▲', { bg: '#f6e6b4', fg: '#4a3526', border: '#4a3526', h: .42 }); tag.position.set(0, up ? 1.5 : 2.5, 0); g.add(tag); return g;
  }
  function hatchModel(p) {
    const g = new THREE.Group(); g.position.set(p.x, 0, p.z);
    const fr = new THREE.Mesh(new THREE.BoxGeometry(1.2, .05, 1.2), lam({ color: '#5a3a22' })); fr.position.y = .025; g.add(fr);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.02, .05, 1.02), lam({ map: NNWorld.TX.wood })); lid.position.y = .05; g.add(lid);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.12, .03, 6, 12), lam({ color: '#f0c850' })); ring.rotation.x = -Math.PI / 2; ring.position.set(0, .09, .28); g.add(ring);
    const tag = NNActors.label('Cellar', { bg: '#f6e6b4', fg: '#4a3526', border: '#4a3526', h: .36 }); tag.position.y = .75; g.add(tag); return g;
  }
  /* up to the loft and down again: the same room object shows the other floor (family visiting can climb too) */
  function goFloor(up) {
    if (!R || !R.base || (up && !R.base.loft) || up === R.up) return; if (G.deco) decorate(false);
    R.up = up; R.layout = up ? clean(R.base.loft) : R.base; if (up) { R.layout.up = 1; R.layout.size = LOFT_SIZE; } if (R.outTag) R.outTag.visible = !up;
    buildShell(); buildItems(); const s = R.stair; G.px = s.x + 1.5; G.pz = s.z - .2; G.ry = Math.PI / 2; G.snapCam = true; X.AU.sfx('door');
    const a = G.area.replace(/:loft$/, ''); G.area = up ? a + ':loft' : a;   // people on the other floor are not in the room with you
  }

  /* ---------- items ---------- */
  const foot = (it, d) => (it.r & 1) ? [d.d, d.w] : [d.w, d.d];
  function box(it) { const d = D()[it.id], [w, dd] = foot(it, d); return { x0: it.x - w / 2, x1: it.x + w / 2, z0: it.z - dd / 2, z1: it.z + dd / 2 }; }
  function place(g, it, d) {
    if (d.kind === 'wall') { const y = d.y || 2.3, wl = it.wl | 0; if (wl === 0) { g.position.set(it.x, y, -R.Dp / 2 + .03); g.rotation.y = 0; } else if (wl === 1) { g.position.set(-R.W / 2 + .03, y, it.x); g.rotation.y = Math.PI / 2; } else { g.position.set(R.W / 2 - .03, y, it.x); g.rotation.y = -Math.PI / 2; } }
    else { g.position.set(it.x, d.solid === false ? .02 + (it.x + it.z) % 1 * .004 : 0, it.z); g.rotation.y = (it.r | 0) * Math.PI / 2; }
  }
  function makeObj(it) {
    const d = D()[it.id]; let g; try { g = ART().build(it.id); } catch (e) { console.error(e); g = new THREE.Group(); }
    const o = { it, d, g, fish: [], orn: [], bub: [] }; place(g, it, d); R.stuff.add(g); if (d.kind === 'tank') dress(o); if (d.show) dressShow(o); return o;
  }
  function buildItems() { for (const o of R.objs) R.stuff.remove(o.g); R.objs = R.layout.items.map(makeObj); cols(); }
  function cols() { R.cols = []; for (const o of R.objs) if (o.d.kind !== 'wall' && o.d.solid !== false) { const b = box(o.it); R.cols.push({ x0: b.x0 - .28, x1: b.x1 + .28, z0: b.z0 - .28, z1: b.z1 + .28 }); } if (!R.up) { const v = R.visit; R.cols.push({ x0: v.x - .3, x1: v.x + .3, z0: v.z - .3, z1: v.z + .3 }); } if (R.stair) { const s = R.stair; R.cols.push(R.up ? { x0: s.x - .95, x1: s.x + .2, z0: s.z - .8, z1: s.z + .75 } : { x0: s.x - 1.0, x1: s.x + .95, z0: s.z - .75, z1: s.z + .75 }); } }
  function dress(o) {
    const g = o.g, it = o.it, T = g.userData.tank || { w: 1.2, h: 1, d: .8, y0: .9 }, by = {}; for (const f of window.NN_FISH || []) by[f.id] = f;
    for (const m of [...o.fish.map(f => f.m), ...o.orn, ...o.bub, ...(o.crit || [])]) g.remove(m); o.fish = []; o.orn = []; o.bub = []; o.crit = [];
    const sub = g.getObjectByName('substrate'), back = g.getObjectByName('backdrop'), lamp = g.getObjectByName('lamp'), water = g.getObjectByName('water'), L = D()[it.light] || D().l_white;
    if (sub) { sub.material.map = ART().subTex(it.sub || 's_sand'); sub.material.color.set('#ffffff'); sub.material.needsUpdate = true; }
    if (back) { const t = ART().backdrop(it.back || 'b_plain'); back.visible = !!t; if (t) { back.material.map = t; back.material.needsUpdate = true; } }
    o.lamp = lamp; o.water = water; o.cycle = !!L.cycle; const lc = new THREE.Color(L.color || '#fff6e0'); if (lamp) { lamp.material.emissive.copy(lc); lamp.material.emissiveIntensity = .9; } if (water) water.material.color.set('#7fc8e0').lerp(lc, .35);
    const n = o.d.slots || 1, k = clamp(T.h / 1.1, .75, 1.7) * (o.d.id === 't_bowl' ? .6 : 1);
    const fl = T.floor || T.y0 + .1;
    (it.orn || []).forEach((id, i) => { if (!id) return; let m, up = 0; const fd = ofind(id);
      if (fd && window.NNFindArt) { m = new THREE.Sprite(new THREE.SpriteMaterial({ map: NNFindArt.texture(fd), transparent: true })); m.scale.set(.4 * k, .4 * k, 1); up = .19 * k; }   // a shell or treasure from your pockets, set on the tank floor
      else { if (!D()[id]) return; try { m = ART().build(id); } catch (e) { return; } m.scale.setScalar(k); }
      if (T.round) { const a = i / n * 6.283 + .4, r = n > 1 ? T.w * .27 : 0; m.position.set(Math.cos(a) * r, fl + up, Math.sin(a) * r); } else m.position.set(((i + .5) / n - .5) * T.w * .86, fl + up, (i % 2 ? -1 : 1) * T.d * .16 - T.d * .08);
      if (!fd) m.rotation.y = (i * 1.7) % 1 - .5; g.add(m); o.orn.push(m);
      if (!fd && D()[id].bubbles) for (let b = 0; b < 4; b++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: NNWorld.TX.dot, color: '#eaffff', transparent: true, opacity: .7, depthWrite: false })); s.userData = { x: m.position.x, z: m.position.z, p: b / 4 }; s.scale.setScalar(.07 * k); g.add(s); o.bub.push(s); } });
    o.T = T;
    (it.crit || []).forEach((id, i) => { const f = FIND(id); if (!f || !window.NNFindArt) return; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: NNFindArt.texture(f), transparent: true })), z = .34 * k; s.scale.set(z, z, 1);
      s.userData = { ph: i * 2.3 + 1, y: fl + z * .46 + (f.art.shape === 'jelly' ? T.h * .4 : 0), sp: .1 + (i % 3) * .04, z: (i % 2 ? .5 : -.4) * (T.round ? T.w * .22 : T.d * .26) }; g.add(s); o.crit.push(s); });   // sea creatures pottering about on the tank floor
    for (const f of it.fish || []) { const sp = by[f.f]; if (!sp || !window.NNFishArt) continue; let m; try { m = NNFishArt.model(sp, !!f.g); } catch (e) { continue; }
      const sc = clamp((f.cm || 20) / 42, .26, Math.min(T.h * .5, T.w * .42)) * (o.d.id === 't_bowl' ? .8 : 1.25); const s2 = Math.min(sc, T.w * .5); m.scale.setScalar(s2); const rr = Math.max(.08, T.w / 2 - s2 / 2 - .08);
      g.add(m); o.fish.push({ m, ax: rr, az: T.round ? rr : Math.max(.05, T.d / 2 - .16), cy: T.y0 + .32 + Math.random() * Math.max(.05, T.h - .62), ph: Math.random() * 6.28, spd: (.22 + Math.random() * .3) * (Math.random() < .5 ? 1 : -1) }); }
  }
  function dressShow(o) {
    if (o.shown) { o.g.remove(o.shown); o.shown = null; } const it = o.it, s = o.g.userData.show; if (!it.show || !s) return; let m = null;
    if (o.d.show === 'fish') { const sp = (window.NN_FISH || []).find(f => f.id === it.show.f); if (sp) { try { m = NNFishArt.model(sp, !!it.show.g); m.scale.setScalar(s.s); } catch (e) {} } }
    else { const f = (window.NN_FINDS || []).find(x => x.id === it.show); if (f && window.NNFindArt) { m = new THREE.Sprite(new THREE.SpriteMaterial({ map: NNFindArt.texture(f), transparent: true })); m.scale.set(s.s, s.s, 1); } }
    if (m) { m.position.set(s.x, s.y, s.z); o.g.add(m); o.shown = m; }
  }
  function update(dt, t) {
    for (const o of R.objs) { const an = o.g.userData.anim; if (an) { const p = o.g.position; an(o.g, t, dt, G.deco ? 99 : Math.hypot(G.px - p.x, G.pz - p.z)); }   /* pieces that move: the clock's pendulum, the orrery, the music box */
      if (!o.T) continue; const T = o.T;
      for (const f of o.fish) { const a = f.ph + t * f.spd; f.m.position.set(Math.cos(a) * f.ax, f.cy + Math.sin(a * 2.1) * .08, Math.sin(a) * f.az); const dx = -Math.sin(a) * f.ax * Math.sign(f.spd), dz = Math.cos(a) * f.az * Math.sign(f.spd); f.m.rotation.y = Math.atan2(-dz, dx); NNFishArt.swim(f.m, t + f.ph, 1); }
      for (const c of o.crit || []) { const u = c.userData, a = t * u.sp + u.ph, r = T.round ? T.w * .3 : T.w * .38; c.position.set(Math.sin(a) * r, u.y + Math.abs(Math.sin(t * 1.7 + u.ph)) * .025, T.round ? Math.cos(a) * r * .8 : u.z); }
      for (const b of o.bub) { const u = b.userData; u.p = (u.p + dt * .45) % 1; b.position.set(u.x + Math.sin(u.p * 9) * .03, T.y0 + .2 + u.p * (T.h - .3), u.z); b.material.opacity = .7 * (1 - u.p * .6); }
      if (o.cycle && o.lamp) { o.lamp.material.emissive.setHSL((t * .06) % 1, .8, .6); if (o.water) o.water.material.color.setHSL((t * .06) % 1, .55, .72); } }
    if (ART().sky && NNWorld.sky) { const u = NNWorld.sky.material.uniforms; ART().sky(u.mid.value, u.hor.value); }   // the cabin window shows the real sky
    if (held) { const b = heldBox(); R.mark.visible = true; R.mark.position.x = (b.x0 + b.x1) / 2; R.mark.position.z = (b.z0 + b.z1) / 2; R.mark.scale.set(b.x1 - b.x0, b.z1 - b.z0, 1); R.mark.material.color.set(valid() ? '#58d070' : '#e8503a'); } else R.mark.visible = false;
  }

  /* ---------- walking-around interactions ---------- */
  function nearObj(px, pz, test, reach) { let best = null, bd = reach || 1.05; for (const o of R.objs) { if (!test(o)) continue; let d; if (o.d.kind === 'wall') { const p = o.g.position; d = Math.hypot(px - p.x, pz - p.z) - .9; } else { const b = box(o.it); d = Math.hypot(Math.max(b.x0 - px, 0, px - b.x1), Math.max(b.z0 - pz, 0, pz - b.z1)); } if (d < bd) { bd = d; best = o; } } return best; }
  function interact(px, pz, visiting) {
    { const ds = R.stair ? Math.hypot(px - (R.stair.x + 1.2), pz - R.stair.z) : 9, dh = R.hatch && !visiting ? Math.hypot(px - R.hatch.x, pz - R.hatch.z) : 9;
      if (ds < 1.3 && ds <= dh) return { label: R.up ? 'Go down' : 'Go up', go: () => goFloor(!R.up) };
      if (dh < 1.3) return { label: 'Cellar storage', go: () => X.ask('NNHome', 'openChest') }; }
    const o = nearObj(px, pz, o => o.d.kind === 'tank' || (!visiting && o.d.show)) || (visiting ? null : nearObj(px, pz, o => o.d.kind === 'tank', 1.95)); if (!o) return null;   // your own tanks open from a step back too
    if (o.d.kind === 'tank') return visiting ? ((o.it.fish && o.it.fish.length) || (o.it.crit && o.it.crit.length) ? { label: 'Look', go: () => lookTank(o) } : null) : { label: 'Tank', go: () => openTank(o) };
    return { label: 'Display', go: () => openShow(o) };
  }
  const fname = f => (f.g ? '✨ Golden ' : '') + X.BYID[f.f].name;
  function lookTank(o) { X.openPanel(o.d.name, null, null, () => o.it.fish.map(f => `<div class="row">${X.portraitTag(f.f, 72, f.g)}<div class="grow"><b>${fname(f)}</b><small>${f.cm} cm · ${X.RAR[X.BYID[f.f].rarity - 1]}</small></div></div>`).join('') + (o.it.crit || []).filter(FIND).map(id => `<div class="row">${X.findTag(id, 56)}<div class="grow"><b>${FIND(id).name}</b><small>${X.RAR[FIND(id).rarity - 1]}</small></div></div>`).join(''), () => {}); }
  function openTank(o, tab) {
    const it = o.it, d = o.d, again = () => { dress(o); X.writeSave(); X.AU.sfx('pop'); dirty = true; };
    it.crit = it.crit || []; lookAt(o);
    X.openPanel(d.name, [['fish', `Fish ${it.fish.length}/${d.cap}`], ['crit', 'Creatures'], ['orn', 'Ornaments'], ['style', 'Style']], tab || 'fish', t => {
      if (t === 'crit') { const mine = Object.keys(save.pack).filter(id => X.FINDS[id].kind === 'creature'), cc = critCap(d);
        return `<p>Sea creatures from your bag can live on the floor of this tank: room for ${cc}.</p>` + it.crit.filter(FIND).map((id, i) => `<div class="row">${X.findTag(id, 56)}<div class="grow"><b>${FIND(id).name}</b><small>living here</small></div><button class="btn" data-ctake="${i}">Take back</button></div>`).join('') +
          `<div class="sec">From your bag (${it.crit.length}/${cc} in the tank)</div>` + (mine.length ? mine.map(id => `<div class="row">${X.findTag(id, 56)}<div class="grow"><b>${FIND(id).name}${save.pack[id] > 1 ? ' × ' + save.pack[id] : ''}</b><small>${X.RAR[FIND(id).rarity - 1]}</small></div><button class="btn p" data-cput="${id}" ${it.crit.length >= cc ? 'disabled' : ''}>Put in</button></div>`).join('') : '<p class="dim">No sea creatures in your bag. Look at the water\u2019s edge in the morning and evening, or try a crab pot.</p>'); }
      if (t === 'fish') return (it.fish.length ? it.fish.map((f, i) => `<div class="row">${X.portraitTag(f.f, 72, f.g)}<div class="grow"><b>${fname(f)}</b><small>${f.cm} cm · swimming here</small></div><button class="btn" data-take="${i}" ${X.bagFree() <= 0 ? 'disabled' : ''}>Take back</button></div>`).join('') : '<p>This tank is empty.</p>') +
        `<div class="sec">From your bag (${it.fish.length}/${d.cap} in the tank)</div>` + (save.bag.length ? save.bag.map((f, k) => `<div class="row">${X.portraitTag(f.f, 72, f.g)}<div class="grow"><b>${fname(f)}</b><small>${f.cm} cm</small></div><button class="btn p" data-put="${k}" ${it.fish.length >= d.cap ? 'disabled' : ''}>Put in</button></div>`).join('') : '<p class="dim">Your bag is empty. Go catch something worth showing off!</p>');
      if (t === 'orn') { const own = Object.keys(save.decor).filter(id => D()[id] && D()[id].kind === 'orn' && avail(id) > 0);
        return `<p>${d.slots} spot${d.slots > 1 ? 's' : ''} for ornaments in this tank.</p><div class="grid">${Array.from({ length: d.slots }, (_, i) => { const id = it.orn[i]; const fd = ofind(id); return `<div class="cell" ${id ? `data-orem="${i}"` : ''}>${fd ? X.findTag(fd.id, 64) + fd.name + '<small>tap to take out</small>' : id ? thumbTag(id, 64) + D()[id].name + '<small>tap to take out</small>' : '<div style="height:64px;line-height:64px;font-size:26px;opacity:.4">＋</div>empty'}</div>`; }).join('')}</div>
          <div class="sec">Yours to place</div>${own.length ? `<div class="grid">${own.map(id => `<div class="cell" data-oadd="${id}">${thumbTag(id, 64)}${D()[id].name}<small>× ${avail(id)}</small></div>`).join('')}</div>` : '<p class="dim">No spare ornaments. Oakley has more at the Workshop.</p>'}
          <div class="sec">From your bag</div>${(() => { const ps = Object.keys(save.pack).filter(id => X.FINDS[id].kind === 'shell' || X.FINDS[id].kind === 'treasure'); return ps.length ? `<div class="grid">${ps.map(id => `<div class="cell rar${X.FINDS[id].rarity}" data-ofind="${id}">${X.findTag(id, 64)}${X.FINDS[id].name}<small>× ${save.pack[id]}</small></div>`).join('')}</div>` : '<p class="dim">Shells and treasures you find can sit in a tank too.</p>'; })()}`; }
      const pick = (kind, key, title) => `<div class="sec">${title}</div><div class="grid">${Object.keys(save.decor).filter(id => D()[id] && D()[id].kind === kind).map(id => `<div class="cell ${it[key] === id ? 'sel' : ''}" data-sty="${key}:${id}">${thumbTag(id, 64)}${D()[id].name}</div>`).join('')}</div>`;
      return pick('sub', 'sub', 'Tank floor') + pick('back', 'back', 'Backdrop') + pick('light', 'light', 'Light') + '<p class="small dim">Oakley has more floors, backdrops and lights at the Workshop.</p>';
    }, (e, rerender) => {
      const b = e.target.closest('[data-take],[data-put],[data-orem],[data-oadd],[data-sty],[data-ofind],[data-ctake],[data-cput]'); if (!b || b.disabled) return; const ds = b.dataset, pk = id => { if (X.bagPutFind) X.bagPutFind(id); else save.pack[id] = (save.pack[id] || 0) + 1; }, unpk = id => { if (--save.pack[id] <= 0) delete save.pack[id]; }, free = () => { let i = 0; while (i < d.slots && it.orn[i]) i++; if (i >= d.slots) { X.toast('No free spot. Tap one to take it out first.'); return -1; } return i; };
      if (ds.take !== undefined) { if (X.bagFree() <= 0) return; save.bag.push(it.fish.splice(+ds.take, 1)[0]); }
      else if (ds.put !== undefined) { if (it.fish.length >= d.cap) return; it.fish.push(save.bag.splice(+ds.put, 1)[0]); }
      else if (ds.orem !== undefined) { const fd = ofind(it.orn[+ds.orem]); if (fd) pk(fd.id); it.orn[+ds.orem] = null; }
      else if (ds.oadd) { const i = free(); if (i < 0) return; it.orn[i] = ds.oadd; }
      else if (ds.ofind) { if (!save.pack[ds.ofind]) return; const i = free(); if (i < 0) return; unpk(ds.ofind); it.orn[i] = 'find:' + ds.ofind; }
      else if (ds.ctake !== undefined) pk(it.crit.splice(+ds.ctake, 1)[0]);
      else if (ds.cput) { if (it.crit.length >= critCap(d) || !save.pack[ds.cput]) return; unpk(ds.cput); it.crit.push(ds.cput); }
      else if (ds.sty) { const [k, id] = ds.sty.split(':'); it[k] = id; }
      again(); $('pTabs').children[0].textContent = `Fish ${it.fish.length}/${d.cap}`; rerender();
    });
  }
  /* While a tank's panel is open the camera frames that tank from the front (the same close-up the museum tour uses, so you
     step out of the picture). When it closes, you take a step to one side if your head would be hiding the tank. */
  let tankView = null;
  function lookAt(o) { const T = o.g.userData.tank || { h: 1, y0: .9 }, w = Math.max(o.d.w, o.d.d), fl = o.d.id === 't_pond';
    tankView = { o, title: o.d.name, v: { yaw: fl ? 0 : (o.it.r | 0) * Math.PI / 2, pitch: fl ? .7 : .2, d: 3.6 + w * 1.5, dp: 5 + w * 2, tx: o.it.x, ty: 0, ty0: fl ? .4 : T.y0 + T.h * .45, tz: o.it.z, spin: 0 } }; tankView.v.ty = tankView.v.ty0; G.view = tankView.v; G.adjY = G.adjP = 0; }
  function tankCam() {
    if (!tankView) return; const open = $('panel').classList.contains('on') && X.cur && X.cur.title === tankView.title && G.interior === R && !G.deco;
    if (open) { const v = tankView.v; if (G.view !== v) G.view = v; v.ty = v.ty0 + (innerHeight > innerWidth ? v.dp * .36 : v.d * (innerHeight < 520 ? .27 : .1)); return; }   // aim above the tank so it sits below the panel, which is at the top of the screen
    const o = tankView.o; if (G.view === tankView.v) G.view = null; tankView = null; if (G.interior !== R || !R.objs.includes(o)) return;
    const fx = -Math.sin(G.yaw), fz = -Math.cos(G.yaw), rx = -fz, rz = fx, dx = o.it.x - G.px, dz = o.it.z - G.pz, ahead = dx * fx + dz * fz, side = dx * rx + dz * rz, b = box(o.it), half = Math.abs(rx) * (b.x1 - b.x0) / 2 + Math.abs(rz) * (b.z1 - b.z0) / 2;
    if (ahead < .2 || ahead > 3.2 || Math.abs(side) > half + .5) return;   // the tank isn't behind you as the camera sees it
    const bd = R.bounds, free = (x, z) => x > bd.x0 && x < bd.x1 && z > bd.z0 && z < bd.z1 && !R.cols.some(c => x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1);
    const deep = Math.abs(fx) * (b.x1 - b.x0) / 2 + Math.abs(fz) * (b.z1 - b.z0) / 2, back = deep + 1.7 - ahead;   // a step back, so the tank shows over your hat
    if (back <= 0) return; if (back < 1.6 && free(G.px - fx * back, G.pz - fz * back)) { G.px -= fx * back; G.pz -= fz * back; G.ry = Math.atan2(o.it.x - G.px, o.it.z - G.pz); return; }
    for (const sg of side > 0 ? [1, -1] : [-1, 1]) { const k = side - sg * (half + .95), x = G.px + rx * k, z = G.pz + rz * k; if (free(x, z)) { G.px = x; G.pz = z; G.ry = Math.atan2(o.it.x - x, o.it.z - z); return; } }
  }
  function openShow(o) {
    const it = o.it, kind = o.d.show;
    X.openPanel(o.d.name, null, null, () => {
      if (kind === 'fish') { const ids = Object.keys(save.journal); return '<p>Mount a model of any fish you have caught. It stays in your journal; nothing is used up.</p>' + (ids.length ? `<div class="grid">${ids.map(id => `<div class="cell rar${X.BYID[id].rarity}${save.journal[id].gold ? ' gold' : ''}" data-sf="${id}">${X.portraitTag(id, 92, save.journal[id].gold)}${X.BYID[id].name}</div>`).join('')}</div>` : '<p class="dim">Catch a fish first!</p>'); }
      const ids = Object.keys(save.pack).filter(id => kind === 'bug' ? X.FINDS[id].kind === 'bug' : X.FINDS[id].kind !== 'bug');
      return (it.show ? `<div class="row">${X.findTag(it.show, 56)}<div class="grow"><b>${X.FINDS[it.show].name}</b><small>on display</small></div><button class="btn" data-sx>Take back</button></div>` : '') + `<p>${kind === 'bug' ? 'Pick a bug from your bag to live here.' : 'Pick something from your bag to show off.'}</p>` + (ids.length ? `<div class="grid">${ids.map(id => `<div class="cell rar${X.FINDS[id].rarity}" data-sp="${id}">${X.findTag(id, 64)}${X.FINDS[id].name}</div>`).join('')}</div>` : '<p class="dim">Nothing suitable in your bag yet.</p>');
    }, e => { const b = e.target.closest('[data-sf],[data-sp],[data-sx]'); if (!b) return; const ds = b.dataset;
      if (ds.sf) it.show = { f: ds.sf, g: save.journal[ds.sf].gold ? 1 : 0 };
      else { if (it.show && typeof it.show === 'string') (X.bagPutFind ? X.bagPutFind(it.show) : (save.pack[it.show] = (save.pack[it.show] || 0) + 1)); it.show = null; if (ds.sp) { it.show = ds.sp; if (--save.pack[ds.sp] <= 0) delete save.pack[ds.sp]; } }
      dressShow(o); X.writeSave(); X.AU.sfx('pop'); dirty = true; X.closeAll(); });
  }

  /* ---------- decorating ---------- */
  let held = null, cat = 'tank', dragging = false, dirty = false; const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3(), ndc = new THREE.Vector2();
  const snap = (c, w) => Math.round((c - w / 2) / .5) * .5 + w / 2;
  function heldBox() { const it = held.it, d = held.o.d; if (d.kind !== 'wall') return box(it); const w = d.w, wl = it.wl | 0; return wl === 0 ? { x0: it.x - w / 2, x1: it.x + w / 2, z0: -R.Dp / 2, z1: -R.Dp / 2 + .35 } : wl === 1 ? { x0: -R.W / 2, x1: -R.W / 2 + .35, z0: it.x - w / 2, z1: it.x + w / 2 } : { x0: R.W / 2 - .35, x1: R.W / 2, z0: it.x - w / 2, z1: it.x + w / 2 }; }
  function valid() {
    const it = held.it, d = held.o.d;
    if (d.kind === 'wall') { const len = (it.wl | 0) === 0 ? R.W : R.Dp; if (it.x - d.w / 2 < -len / 2 + .1 || it.x + d.w / 2 > len / 2 - .1) return false; return !R.objs.some(o => o.d.kind === 'wall' && (o.it.wl | 0) === (it.wl | 0) && Math.abs(o.it.x - it.x) < (o.d.w + d.w) / 2 - .05); }
    const b = box(it); if (b.x0 < -R.W / 2 - .01 || b.x1 > R.W / 2 + .01 || b.z0 < -R.Dp / 2 - .01 || b.z1 > R.Dp / 2 + .01) return false;
    const hits = (q) => b.x0 < q.x1 - .01 && b.x1 > q.x0 + .01 && b.z0 < q.z1 - .01 && b.z1 > q.z0 + .01, v = R.visit;
    if (d.solid !== false && ((!R.up && (hits({ x0: -1.3, x1: 1.3, z0: R.Dp / 2 - 2.4, z1: R.Dp / 2 }) || hits({ x0: v.x - .5, x1: v.x + .5, z0: v.z - .5, z1: v.z + .5 }))) || keepClear(R.up ? R.layout : R.base, R.up).some(hits))) return false;
    return !R.objs.some(o => o.d.kind !== 'wall' && (o.d.solid === false) === (d.solid === false) && hits(box(o.it)));
  }
  function floorPoint(e) { const c = X.R.domElement.getBoundingClientRect(); ndc.set((e.clientX - c.left) / c.width * 2 - 1, -((e.clientY - c.top) / c.height) * 2 + 1); ray.setFromCamera(ndc, X.cam); return ray.ray.intersectPlane(plane, hit); }
  function moveHeld(p) {
    const it = held.it, d = held.o.d;
    if (d.kind === 'wall') { const db = p.z + R.Dp / 2, dl = p.x + R.W / 2, dr = R.W / 2 - p.x; it.wl = db <= dl && db <= dr ? 0 : dl < dr ? 1 : 2; const len = it.wl === 0 ? R.W : R.Dp; it.x = clamp(Math.round((it.wl === 0 ? p.x : p.z) * 4) / 4, -len / 2 + d.w / 2 + .1, len / 2 - d.w / 2 - .1); }
    else { const [w, dd] = foot(it, d); it.x = clamp(snap(p.x, w), -R.W / 2 + w / 2, R.W / 2 - w / 2); it.z = clamp(snap(p.z, dd), -R.Dp / 2 + dd / 2, R.Dp / 2 - dd / 2); }
    place(held.o.g, it, d); held.o.g.position.y += .12;
    if (valid()) held.good = { x: it.x, z: it.z, r: it.r, wl: it.wl };   // the last spot where it really fits
  }
  /* game.js calls this just before it writes the save. A piece in the hand is written where it last stood properly (where
     it was picked up from, or the last spot it fitted), never where it happens to hover; the returned function puts the
     hovering position back afterwards, so the drag carries on. */
  function presave() {
    if (!held) return null; const it = held.it, at = held.good || held.back; if (!at || !cur().items.includes(it)) return null;
    const now = { x: it.x, z: it.z, r: it.r, wl: it.wl }, set = q => { for (const k of ['x', 'z', 'r', 'wl']) if (q[k] === undefined) delete it[k]; else it[k] = q[k]; };
    set(at); return () => set(now);
  }
  function pickAt(p) {
    let o = R.objs.find(o => o.d.kind === 'wall' && Math.hypot(o.g.position.x - p.x, o.g.position.z - p.z) < Math.max(.9, o.d.w / 2));
    if (!o) { const inb = o => { const b = box(o.it); return o.d.kind !== 'wall' && p.x > b.x0 && p.x < b.x1 && p.z > b.z0 && p.z < b.z1; }; o = R.objs.find(o => inb(o) && o.d.solid !== false) || R.objs.find(inb); }
    if (!o) return false; R.objs = R.objs.filter(x => x !== o); held = { o, it: o.it, back: Object.assign({}, o.it) };   /* it stays in the layout while held, so charm doesn't dip and nothing is lost if the game closes mid-move */
    cols(); X.AU.sfx('ui'); tray(); return true;
  }
  function pointer(kind, e) {
    if (!R || !G.deco) return; const p = floorPoint(e); if (!p) return;
    if (kind === 'down') { if (!held && !pickAt(p)) return; dragging = true; moveHeld(p); }
    else if (kind === 'move' && dragging && held) moveHeld(p); else if (kind === 'up') dragging = false;
  }
  function drop() { if (!held) return; if (!valid()) { msg('It doesn\u2019t fit there. Try another spot or turn it.'); X.AU.sfx('escape'); return; } const o = held.o; place(o.g, o.it, o.d); if (!cur().items.includes(o.it)) cur().items.push(o.it); R.objs.push(o); held = null; cols(); X.writeSave(); X.AU.sfx('plop'); dirty = true; tray(); }
  function stash() {
    if (!held) return; const it = held.it;
    if (it.fish && it.fish.length) { if (X.bagPutFish) for (const f of it.fish) X.bagPutFish(f); else { if (it.fish.length > X.bagFree()) { msg('Your bag is too full for its fish. Take them out or sell some first.'); return; } save.bag.push(...it.fish); } it.fish = []; }
    if (it.show && typeof it.show === 'string') (X.bagPutFind ? X.bagPutFind(it.show) : (save.pack[it.show] = (save.pack[it.show] || 0) + 1));
    for (const o of it.orn || []) { const fd = ofind(o); if (fd) (X.bagPutFind ? X.bagPutFind(fd.id) : (save.pack[fd.id] = (save.pack[fd.id] || 0) + 1)); } if (it.orn) it.orn = it.orn.filter(o => o && !ofind(o)); for (const k of it.crit || []) (X.bagPutFind ? X.bagPutFind(k) : (save.pack[k] = (save.pack[k] || 0) + 1)); if (it.crit) it.crit = [];
    cur().items = cur().items.filter(x => x !== it); if (R.layout !== cur()) R.layout.items = cur().items; R.stuff.remove(held.o.g); held = null; X.writeSave(); X.AU.sfx('pop'); dirty = true; tray();
  }
  function cancel() { if (!held) return; if (held.back) { Object.assign(held.it, held.back); const o = held.o; place(o.g, o.it, o.d); if (!cur().items.includes(o.it)) cur().items.push(o.it); R.objs.push(o); cols(); } else R.stuff.remove(held.o.g); held = null; tray(); }
  function turn() { if (!held || held.o.d.kind === 'wall') return; held.it.r = ((held.it.r | 0) + 1) % 4; moveHeld({ x: held.it.x, z: held.it.z }); X.AU.sfx('ui'); }
  function take(id) { cancel(); const d = D()[id]; if (avail(id) <= 0) return; const it = { id, x: 0, z: 0, r: 0 }; if (d.kind === 'tank') Object.assign(it, { fish: [], orn: [], crit: [], sub: 's_sand', back: 'b_plain', light: 'l_white' }); if (d.kind === 'wall') it.wl = 0;
    const o = makeObj(it); R.objs.pop ? 0 : 0; held = { o, it }; moveHeld({ x: 0, z: d.kind === 'wall' ? -99 : 0 }); X.AU.sfx('ui'); tray(); }
  function msg(t) { const m = $('dMsg'); m.textContent = t; clearTimeout(msg.t); msg.t = setTimeout(() => { m.textContent = hint(); }, 2600); }
  const hint = () => held ? 'Drag it where you want it, then Place.' : 'Pick something below, or tap a thing in the room to move it.';
  function tray() {
    const cats = [['tank', 'Tanks'], ['floor', 'Furniture'], ['wall', 'Walls'], ['room', 'Room']];
    $('dCats').innerHTML = cats.map(([k, n]) => `<button class="${k === cat ? 'on' : ''}" data-cat="${k}">${n}</button>`).join('');
    let h = '';
    if (cat === 'room') { const sz = save.nook.size, rm = cur();
      h = `<div class="dsec">${R.up ? 'The loft' : 'Size: ' + SIZE_NAME[sz]}${R.up ? '' : sz < 3 ? '<small> · Oakley at the Workshop builds bigger rooms</small>' : ' (the biggest!)'}</div>` +
        ['paper', 'flr'].map(k => Object.keys(save.decor).filter(id => D()[id] && D()[id].kind === k).map(id => `<button class="ditem ${rm[k] === id ? 'on' : ''}" data-room="${k}:${id}">${thumbTag(id, 52)}<span>${D()[id].name}</span></button>`).join('')).join('<i class="dgap"></i>'); }
    else { const ids = Object.keys(save.decor).filter(id => D()[id] && D()[id].kind === cat && avail(id) > 0);
      h = ids.length ? ids.map(id => `<button class="ditem" data-take="${id}">${thumbTag(id, 52)}<span>${D()[id].name}</span><b>× ${avail(id)}</b></button>`).join('') : `<div class="dsec">Nothing spare here. Oakley has more ${cat === 'tank' ? 'tanks' : cat === 'wall' ? 'wall things' : 'furniture'} at the Workshop.</div>`; }
    $('dStrip').innerHTML = h; paintThumbs($('dStrip')); $('dTools').classList.toggle('on', !!held); $('dRot').style.display = held && held.o.d.kind !== 'wall' ? '' : 'none'; $('dMsg').textContent = hint();
    $('dCharm').textContent = `✨ ${charm(save.nook)} charm`;
  }
  function decorate(on) {
    if (on === G.deco) return; if (on && (G.visiting || !R || G.area.indexOf('nook') !== 0)) return;
    if (!on) cancel(); G.deco = on; document.body.classList.toggle('deco', on); R.grid.visible = on; X.me.visible = !on; X.AU.sfx('ui');
    if (on) { dirty = false; tray(); } else { cols(); const p = R.spawn; if (R.cols.some(c => G.px > c.x0 && G.px < c.x1 && G.pz > c.z0 && G.pz < c.z1)) { G.px = p.x; G.pz = p.z; } if (dirty) { X.postNook(); X.toast(`Looking lovely! ✨ ${charm(save.nook)} charm`); } G.snapCam = true; }
  }
  function key(code) { if (code === 'KeyR') turn(); else if (code === 'Enter' || code === 'Space') drop(); else if (code === 'Escape') { if (held) cancel(); else decorate(false); } else if (code === 'Backspace' || code === 'Delete') stash(); }
  function cam(port) { const a = innerWidth / innerHeight, t = Math.tan((port ? 58 : 44) * Math.PI / 360), d = Math.max(R.W * 1.1 / (2 * t * a), R.Dp * (port ? 1.5 : 1.65) / (2 * t)) + 1; return { pitch: 1.08, d, z: port ? d * .2 : d * .1 }; }

  /* ---------- Barnaby's decor shelf ---------- */
  const KORDER = ['tank', 'orn', 'floor', 'wall', 'sub', 'back', 'light', 'paper', 'flr'], ONCE = k => ['sub', 'back', 'light', 'paper', 'flr'].includes(k);
  const HOW = { visitor: 'Brought by a travelling visitor', treasure: 'Found in buried treasure', event: 'From island events', family: 'A family aquarium reward', gold: 'For golden fish collectors', derby: 'A derby prize', museum: 'A thank-you from Odalie', pip: 'A gift from Pip for bringing what he asks for', marigold: 'A gift from Marigold for bringing what she asks for', tuck: 'A gift from Tuck for bringing what he asks for' };
  const cost = d => { let c = null; try { c = X.cost ? X.cost('decor:' + d.id) : null; } catch (e) {} if (c == null || isNaN(c)) c = d.price; return Math.round(c * (G.ev.festival ? .8 : 1) / 10) * 10; };   // Barnaby's price for the piece (econdata.js), festival discount on top; the row's own price is never changed, because charm is worked out from it
  function shopHTML() {
    const info = NN_DECORINFO.kinds; let h = (G.ev.festival ? '<p>🎉 <b>Festival day:</b> everything on this shelf is 20% off!</p>' : '<p>Things for your nook. Place them with the 🛠 button when you\u2019re at home.</p>') + '<p class="small dim">Tap any picture for a bigger look before you buy.</p>';
    for (const k of KORDER) { const rows = NN_DECOR.filter(d => d.kind === k && d.src === 'shop'); if (!rows.length) continue;
      h += `<div class="sec">${info[k]}</div>` + rows.map(d => { const own = save.decor[d.id] || 0, c = cost(d); return `<div class="row">${thumbTag(d.id, 56)}<div class="grow"><b>${d.name}${own ? ` <span class="tag2">${ONCE(k) ? 'Owned' : 'have ' + own}</span>` : ''}</b><small>${d.blurb || ''}${d.cap ? ` Holds ${d.cap} fish, ${d.slots} ornament${d.slots > 1 ? 's' : ''}.` : ''}</small></div>${ONCE(k) && own ? '' : `<button class="btn ${own ? '' : 'p'}" data-buy="${d.id}" ${X.wallet.canPay(c) ? '' : 'disabled'}>${X.wallet.label(c)}</button>`}</div>`; }).join(''); }
    const sp = NN_DECOR.filter(d => d.src !== 'shop' && d.src !== 'start' && (d.src !== 'visitor' || save.decor[d.id]));
    h += '<div class="sec">Special (can\u2019t be bought)</div>' + sp.map(d => `<div class="row">${save.decor[d.id] ? thumbTag(d.id, 56) : '<div class="th q">?</div>'}<div class="grow"><b>${save.decor[d.id] ? d.name : '???'}${save.decor[d.id] ? ` <span class="tag2">have ${save.decor[d.id]}</span>` : ''}</b><small>${HOW[d.src] || ''}</small></div></div>`).join('');
    return h;
  }
  function shopClick(e, rerender) {
    const im = e.target.closest('img.th'), row = im && im.closest('.row');   // tap a picture for a proper look before buying
    if (row) { const old = $('pBody').querySelector('.bigth'), same = old && old.dataset.id === im.dataset.thumb; if (old) old.remove(); if (same) return; const d = D()[im.dataset.thumb], box = document.createElement('div'); box.className = 'bigth'; box.dataset.id = d.id;
      box.innerHTML = `<img src="${thumb(d.id, true)}" alt=""><small>${d.name}${d.w ? ` · takes up ${d.w} × ${d.d || 'wall'}${d.d ? ' steps' : ''}` : ''}. Tap the picture again to close.</small>`; row.after(box); X.AU.sfx('ui'); return; }
    const b = e.target.closest('[data-buy]'); if (!b) return; const d = D()[b.dataset.buy], c = cost(d); if (b.disabled || !X.wallet.pay(c, 'decor', b)) return; X.giveDecor(d.id, 1, true); X.AU.sfx('coin'); X.toast(`${d.name}: it\u2019s yours!`); rerender(); }

  /* a new staircase or larder hatch needs its patch of floor: anything solid standing there steps aside to the nearest free spot */
  function makeRoom() { const nook = save.nook; if (!nook) return;
    for (const z of keepClear(nook, false)) for (const it of nook.items.slice()) { const d = D()[it.id]; if (!d || d.kind === 'wall' || d.solid === false) continue; const w = (it.r & 1) ? d.d : d.w, dd = (it.r & 1) ? d.w : d.d;
      if (!(it.x - w / 2 < z.x1 - .01 && it.x + w / 2 > z.x0 + .01 && it.z - dd / 2 < z.z1 - .01 && it.z + dd / 2 > z.z0 + .01)) continue;
      nook.items = nook.items.filter(o => o !== it); const q = freeSpot(nook, it.id, [[it.x, it.z]]); if (q) { it.x = q.x; it.z = q.z; it.r = 0; } nook.items.push(it); } }
  function refresh() { if (R && R.base && !R.readonly && G.area.indexOf('nook') === 0 && !G.visiting) { const up = R.up; R.load(save.nook, false); R.setOwner('Your Nook'); if (up && save.nook.loft) { R.up = false; goFloor(true); } G.snapCam = true; } }
  window.NNNook = {
    migrate, presave, unblock, freeSpot, fishCount, charm, clean, paintThumbs, thumb, thumbTag, pointer, key, cam, decorate, SIZES, SIZE_NAME, goFloor, avail,
    /* home.js (the ladder) calls these. setSize grows the room, keeping everything where it stood from the back wall. */
    setSize(nx) { nx = Math.max(0, Math.min(3, nx | 0)); const nook = save.nook; if (!nook || nx <= nook.size) return false; if (held) cancel();
      const od = SIZES[nook.size][1], nd = SIZES[nx][1], sh = Math.floor((nd - od) / 2 * 2) / 2; nook.size = nx;
      for (const it of nook.items) if (D()[it.id].kind !== 'wall') it.z -= sh; else if ((it.wl | 0) !== 0) it.x -= sh;
      makeRoom(); refresh(); return true; },
    addLoft() { if (!save.nook) return false; if (!save.nook.loft) save.nook.loft = newLoft(); makeRoom(); refresh(); return true; },
    stepsChanged() { if (save.nook) { makeRoom(); refresh(); } },
    shop() { X.openPanel('The Workshop', null, 'decor', shopHTML, shopClick); },
    room() { return R || build(); },
    init(x) {
      X = x; G = X.G; save = X.save; migrate(save);   // a brand-new player's save has no nook yet: give it the starting room (and the starter kit) straight away
      X.hooks.update.push(() => { save = X.save; tankCam(); const on = G.area.indexOf('nook') === 0 && !G.visiting && !G.deco && !X.uiOpen(); const b = $('bDeco'); if (b) b.classList.toggle('on', on); });
      if (window.NN_DECOR) X.shopTabs.push({ k: 'decor', n: 'Decor', render: shopHTML, click: shopClick });
      $('bDeco').onclick = () => decorate(true); $('dDone').onclick = () => decorate(false); $('dOk').onclick = drop; $('dRot').onclick = turn; $('dStore').onclick = stash;
      $('dCats').onclick = e => { const b = e.target.closest('[data-cat]'); if (b) { cat = b.dataset.cat; X.AU.sfx('ui'); tray(); } };
      $('dStrip').onclick = e => { const b = e.target.closest('[data-take],[data-room]'); if (!b) return; const ds = b.dataset;
        if (ds.take) take(ds.take);
        else if (ds.room) { const [k, id] = ds.room.split(':'); cur()[k] = id; R.layout[k] = id; buildShell(); X.writeSave(); X.AU.sfx('pop'); dirty = true; tray(); } };
    }
  };
})();
