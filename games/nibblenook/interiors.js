'use strict';
/* ============ Nibble Nook · interiors ============
   The museum hall (one big tank per water type, donated fish swim inside) and a player's nook
   (a cosy cabin room with display tanks). Exposes window.NNInteriors. Walls face inward so the
   follow camera can see through them from outside. */
(function(){
  const W = () => window.NNWorld;
  const lam = o => new THREE.MeshLambertMaterial(o);
  const WATERS = ['sea', 'pier', 'mouth', 'river', 'pond', 'cliff', 'lake', 'reef', 'deep', 'cave', 'open'];
  const TINT = { sea: '#4fa8d0', pier: '#3a80b8', mouth: '#5ab8b0', river: '#6ac8e0', pond: '#5aa890', cliff: '#7ad0e8', lake: '#8ad0f0', reef: '#5ad8c8', deep: '#2a5a98', cave: '#7a6ad0', open: '#2f6fb0' };

  function room(scene, w, d, h, floorTex, wallTex, floorRep, wallColor) {
    const ft = floorTex.clone(); ft.needsUpdate = true; ft.repeat.set(w / floorRep, d / floorRep);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), lam({ map: ft })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
    const wt = wallTex.clone(); wt.needsUpdate = true;
    const walls = [[0, -d / 2, 0, w], [-w / 2, 0, Math.PI / 2, d], [w / 2, 0, -Math.PI / 2, d], [0, d / 2, Math.PI, w]];
    for (const [x, z, ry, len] of walls) { const t = wt.clone(); t.needsUpdate = true; t.repeat.set(len / 4, h / 4);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(len, h), lam({ map: t, color: wallColor || '#ffffff' })); m.position.set(x, h / 2, z); m.rotation.y = ry; scene.add(m); }
    // baseboard trim
    for (const [x, z, ry, len] of walls) { const m = new THREE.Mesh(new THREE.BoxGeometry(len, .3, .12), lam({ color: '#6a4a30' })); m.position.set(x, .15, z); m.rotation.y = ry; scene.add(m); }
  }
  function lights(scene, warm) {
    scene.add(new THREE.HemisphereLight(warm ? '#fff0d8' : '#e8f4ff', '#8a6a50', 2.3));
    const d = new THREE.DirectionalLight('#fff4e0', 1.7); d.position.set(4, 12, 8); scene.add(d);
    const p = new THREE.PointLight(warm ? '#ffcf8a' : '#cfe8ff', 1.2, 30, 1.6); p.position.set(0, 5, 0); scene.add(p);
  }
  function door(scene, x, z, ry) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
    const fr = new THREE.Mesh(new THREE.BoxGeometry(2, 2.8, .2), lam({ color: '#5a3a22' })); fr.position.y = 1.4; g.add(fr);
    const dd = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.5, .25), lam({ map: W().TX.wood })); dd.position.y = 1.25; g.add(dd);
    const mat = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.2), lam({ color: '#c8443a' })); mat.rotation.x = -Math.PI / 2; mat.position.set(0, .02, -.9); g.add(mat);
  }
  /* a glass tank holding swimming fish */
  function tank(scene, x, z, w, h, d, tint, standH) {
    const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
    const base = new THREE.Mesh(new THREE.BoxGeometry(w + .3, standH, d + .3), lam({ map: W().TX.wood })); base.position.y = standH / 2; g.add(base);
    const water = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshPhongMaterial({ color: tint, transparent: true, opacity: .35, shininess: 80, depthWrite: false, side: THREE.DoubleSide }));
    water.position.y = standH + h / 2; water.renderOrder = 5; g.add(water);
    const sandb = new THREE.Mesh(new THREE.BoxGeometry(w - .05, .15, d - .05), lam({ map: W().TX.sand })); sandb.position.y = standH + .08; g.add(sandb);
    for (let i = 0; i < Math.round(w * 1.2); i++) { const weed = new THREE.Mesh(new THREE.ConeGeometry(.08, .5 + Math.random() * h * .5, 5), lam({ color: Math.random() < .5 ? '#4a9a5a' : '#6ab86a' }));
      weed.position.set((Math.random() - .5) * w * .9, standH + .3, (Math.random() - .5) * d * .7); g.add(weed); }
    for (const [rw, rd, rx, rz] of [[w + .12, .1, 0, d / 2], [w + .12, .1, 0, -d / 2], [.1, d + .12, w / 2, 0], [.1, d + .12, -w / 2, 0]]) { const rim = new THREE.Mesh(new THREE.BoxGeometry(rw, .1, rd), lam({ color: '#5a4030' })); rim.position.set(rx, standH + h, rz); g.add(rim); }
    return { g, w, h, d, y0: standH, fish: [] };
  }
  /* Eighth pass: a water can hold thirty kinds now, so a tank shows at most TANK_SHOW of them at once. The rest wait
     their turn: every TANK_SWAP seconds the one that has swum longest makes room for the next. tk.bring(id) (tour.js)
     fetches a waiting fish at once and keeps it in view until tk.bring(null). */
  const TANK_SHOW = 14, TANK_SWAP = 14;
  function addSwimmer(t, it) {
    const sp = it.fish; let m = it.m; if (!m) { try { m = NNFishArt.model(sp); } catch (e) { return null; } it.m = m; }
    const sc = Math.max(.28, Math.min(t.h * .55, (it.cm || (sp.size[0] + sp.size[1]) / 2) / 45)) * (it.scale || 1);
    m.scale.setScalar(sc);
    const o = { m, sp, it, ax: t.w * .38, az: t.d * .3, cy: t.y0 + .3 + Math.random() * (t.h - .7) + .1, ph: Math.random() * 6.28, spd: .25 + Math.random() * .35 };
    t.g.add(m); t.fish.push(o); return o;
  }
  function bringFish(t, id) {
    const i = t.wait ? t.wait.findIndex(it => it.fish.id === id) : -1; if (i < 0) return;
    const it = t.wait.splice(i, 1)[0], k = t.fish.findIndex(o => o.sp.id !== t.hold), old = k >= 0 && t.fish.length >= TANK_SHOW ? t.fish.splice(k, 1)[0] : null;
    if (old) { t.g.remove(old.m); t.wait.push(old.it); }
    if (!addSwimmer(t, it) && old) { t.wait.pop(); t.g.add(old.m); t.fish.push(old); }
  }
  function fillTank(t, list) {
    for (const f of t.fish) t.g.remove(f.m); t.fish = []; t.wait = []; t.hold = null; t.swapAt = 0;
    if (!t.bring) t.bring = id => { t.hold = id || null; if (id) bringFish(t, id); };
    if (!window.NNFishArt) return;
    for (const it of list) { if (t.fish.length >= TANK_SHOW) t.wait.push(it); else addSwimmer(t, it); }
  }
  function swimTank(t, time) {
    if (t.wait && t.wait.length) { if (!t.swapAt) t.swapAt = time + TANK_SWAP; else if (time > t.swapAt) { t.swapAt = time + TANK_SWAP; bringFish(t, t.wait[0].fish.id); } }
    for (const o of t.fish) { const a = o.ph + time * o.spd;
      o.m.position.set(Math.cos(a) * o.ax, o.cy + Math.sin(a * 2.1) * .1, Math.sin(a) * o.az);
      o.m.rotation.y = -a - Math.PI / 2 * 0 + Math.PI; // face along the loop
      o.m.rotation.y = Math.atan2(-Math.cos(a) * o.az, -Math.sin(a) * o.ax) * -1;
      const dx = -Math.sin(a) * o.ax, dz = Math.cos(a) * o.az; o.m.rotation.y = Math.atan2(-dz, dx);
      if (window.NNFishArt) NNFishArt.swim(o.m, time + o.ph, 1); }
  }

  /* ---------------- museum ---------------- */
  function buildMuseum() {
    const scene = new THREE.Scene(); scene.background = new THREE.Color('#2a2018');
    const Wd = 40, D = 26, Hh = 7;
    room(scene, Wd, D, Hh, W().TX.wood, W().TX.stone, 3, '#f4ecdc');
    lights(scene, true);
    // rug runner and plinth
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(3, 8), lam({ color: '#8a3a3a' })); rug.rotation.x = -Math.PI / 2; rug.position.set(0, .02, 8); scene.add(rug);
    door(scene, 0, D / 2 - .1, Math.PI);
    const pos = [[-13, -9.5], [-4.5, -9.5], [4.5, -9.5], [13, -9.5], [-17.5, 1], [17.5, 1], [-8, -1], [0, -1], [8, -1], [-9.5, 6], [10.5, 6]];   // the tenth (Sea Cave) stands front left, clear of the door, the rug and Odalie
    const tanks = [], colliders = [];
    WATERS.forEach((wt, i) => {
      const [x, z] = pos[i]; const side = Math.abs(x) > 15;
      const tk = tank(scene, x, z, side ? 3 : 7, 2.6, side ? 7 : 3, TINT[wt], 1.0); if (side) tk.g.rotation.y = 0;
      tk.water = wt; tanks.push(tk);
      colliders.push({ x0: x - (side ? 1.8 : 3.8), x1: x + (side ? 1.8 : 3.8), z0: z - (side ? 3.8 : 1.8), z1: z + (side ? 3.8 : 1.8) });
      const lab = NNActors.label(NN_FISHINFO ? NN_FISHINFO.waters[wt] : wt, { h: .5 }); lab.position.set(x, 4.05, z); scene.add(lab); tk.label = lab;
    });
    // pillars & plants
    for (const [x, z] of [[-19, -12], [19, -12], [-19, 12], [19, 12]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.5, .55, Hh, 10), lam({ map: W().TX.stone })); p.position.set(x, Hh / 2, z); scene.add(p); }
    for (const [x, z] of [[-5, 11], [5, 11]]) { const pot = new THREE.Mesh(new THREE.CylinderGeometry(.4, .3, .6, 10), lam({ color: '#b86a40' })); pot.position.set(x, .3, z); scene.add(pot);
      const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(.6, 1), lam({ color: '#5aa046' })); bush.position.set(x, 1, z); scene.add(bush); colliders.push({ x0: x - .6, x1: x + .6, z0: z - .6, z1: z + .6 }); }
    const curator = { x: 4, z: 6 };
    // the cabinet of curiosities: everything that isn't a fish, along the back wall above the tanks
    const cab = new THREE.Group(); scene.add(cab); let cabLabel = null;
    const cabs = []; let cabKey = null, fishKey = null, cabTmp = null;   // what the cabinets and tanks show now, so a visit with nothing new rebuilds nothing
    function setFinds(ids, byId) {
      if (cabKey === ids.join() && cab.children.length) return; cabKey = ids.join();
      for (const c of cabs) if (c.tex) c.tex.dispose();
      NNActors.freeAll(cab); while (cab.children.length) cab.remove(cab.children[0]); cabs.length = 0; const all = window.NN_FINDS || []; if (!all.length || !window.NNFindArt) return;
      const cabPick = new THREE.SpriteMaterial({ visible: false });
      const kinds = Object.keys(NN_FINDINFO.kinds), groups = kinds.map(k => all.filter(f => f.kind === k)), rowsOf = g => g.length > 24 ? 3 : 2, cols = groups.map(g => Math.ceil(g.length / rowsOf(g))), step = Math.min(1.3, (Wd - 6) / (cols.reduce((a, b) => a + b, 0) + kinds.length * .8));
      let x = -(cols.reduce((a, b) => a + b, 0) + (kinds.length - 1) * .8) * step / 2;
      groups.forEach((g, gi) => { const w = cols[gi] * step, have = g.filter(f => ids.includes(f.id)).length;
        const back = new THREE.Mesh(new THREE.PlaneGeometry(w + .3, 2.5), lam({ color: have === g.length ? '#f6e6b4' : '#efe6d2' })); back.position.set(x + w / 2, 5.4, -D / 2 + .08); cab.add(back); const cb = { kind: kinds[gi], x: x + w / 2, z: -D / 2 + .1, w: w + .6, back, sprites: [] }; cabs.push(cb);
        const fr = new THREE.Mesh(new THREE.PlaneGeometry(w + .6, 2.8), lam({ color: '#6a4a30' })); fr.position.set(x + w / 2, 5.4, -D / 2 + .05); cab.add(fr);
        /* Eighth pass: a cabinet may hold sixty things now, so each cabinet is ONE painted sheet (one draw, not sixty).
           The sprites are never drawn: they are only there for the close-up viewer to tap and to follow. */
        const R = rowsOf(g), pitch = R === 3 ? .8 : 1.16, px = 128, ph = Math.round(px * pitch / step), cvs = document.createElement('canvas'), cg = (cvs.width = cols[gi] * px, cvs.height = R * ph, cvs.getContext('2d')), pk = px * .86;
        if (!cabTmp) { cabTmp = document.createElement('canvas'); cabTmp.width = cabTmp.height = 128; }
        g.forEach((f, i) => { const on = ids.includes(f.id), c = i % cols[gi], r = Math.floor(i / cols[gi]), sp = new THREE.Sprite(cabPick);
          let pic = null; try { pic = NNFindArt.portrait(f, 128); } catch (e) {}
          if (pic && !on) { const tg = cabTmp.getContext('2d'); tg.globalCompositeOperation = 'source-over'; tg.clearRect(0, 0, 128, 128); tg.drawImage(pic, 0, 0); tg.globalCompositeOperation = 'source-in'; tg.fillStyle = '#000'; tg.fillRect(0, 0, 128, 128); pic = cabTmp; }
          if (pic) { cg.globalAlpha = on ? 1 : .14; cg.drawImage(pic, (c + .5) * px - pk / 2, (r + .5) * ph - pk / 2, pk, pk); }
          sp.visible = false; sp.scale.set(step * .86, step * .86, 1); sp.position.set(x + (c + .5) * step, 5.4 + ((R - 1) / 2 - r) * pitch, -D / 2 + .3); cab.add(sp); cb.sprites.push({ id: f.id, o: sp }); });
        cb.tex = new THREE.CanvasTexture(cvs); cb.tex.colorSpace = THREE.SRGBColorSpace;
        const sheet = new THREE.Mesh(new THREE.PlaneGeometry(w, R * pitch), new THREE.MeshBasicMaterial({ map: cb.tex, transparent: true, depthWrite: false })); sheet.position.set(x + w / 2, 5.4, -D / 2 + .3); cab.add(sheet);
        const lb = NNActors.label(`${NN_FINDINFO.kinds[kinds[gi]]} · ${have}/${g.length}`, { h: .36, bg: have === g.length ? '#f0a83a' : undefined, fg: have === g.length ? '#4a3526' : undefined }); lb.position.set(x + w / 2, 6.86, -D / 2 + .35); cab.add(lb);
        x += w + .8 * step; });
    }

    return {
      kind: 'museum', scene, tanks, colliders, curator, setFinds, cabs, camMax: 17,
      spawn: { x: 0, z: D / 2 - 2.2, ry: Math.PI }, exit: { x: 0, z: D / 2 - .4, r: 1.6 },
      bounds: { x0: -Wd / 2 + .7, x1: Wd / 2 - .7, z0: -D / 2 + .7, z1: D / 2 - .6 },
      setFish(museumIds, byId) {
        if (fishKey === museumIds.join()) return; fishKey = museumIds.join();
        for (const tk of tanks) {
          const list = museumIds.map(id => byId[id]).filter(f => f && f.water === tk.water).map(f => ({ fish: f, cm: (f.size[0] + f.size[1]) / 2 }));
          fillTank(tk, list);
          const total = NN_FISH.filter(f => f.water === tk.water).length;
          tk.label.material.map.dispose(); tk.label.material.dispose(); const nl = NNActors.label(`${NN_FISHINFO.waters[tk.water]} · ${list.length}/${total}`, { h: .5 });
          tk.label.material = nl.material; tk.label.scale.copy(nl.scale);
        }
      },
      update(dt, t) { for (const tk of tanks) swimTank(tk, t); }
    };
  }

  /* ---------------- nook ---------------- */
  function buildNook() {
    const scene = new THREE.Scene(); scene.background = new THREE.Color('#2a2018');
    const Wd = 14, D = 11, Hh = 4.4;
    room(scene, Wd, D, Hh, W().TX.wood, W().TX.wood, 4, '#f0d8b0');
    lights(scene, true);
    door(scene, 0, D / 2 - .1, Math.PI);
    const colliders = [];
    // rug, bed, lamp, window, shelf
    const rug = new THREE.Mesh(new THREE.CircleGeometry(2.4, 24), lam({ color: '#5a8fc8' })); rug.rotation.x = -Math.PI / 2; rug.position.set(0, .02, .5); scene.add(rug);
    const rug2 = new THREE.Mesh(new THREE.RingGeometry(1.6, 2, 24), lam({ color: '#f6e6b4' })); rug2.rotation.x = -Math.PI / 2; rug2.position.set(0, .03, .5); scene.add(rug2);
    const bed = new THREE.Group(); bed.position.set(-5, 0, -3.6); scene.add(bed);
    const bf = new THREE.Mesh(new THREE.BoxGeometry(2.4, .6, 3.2), lam({ map: W().TX.wood })); bf.position.y = .3; bed.add(bf);
    const bm = new THREE.Mesh(new THREE.BoxGeometry(2.2, .3, 3), lam({ color: '#f6f0e0' })); bm.position.y = .75; bed.add(bm);
    const quilt = new THREE.Mesh(new THREE.BoxGeometry(2.25, .32, 2), lam({ color: '#d8584a' })); quilt.position.set(0, .78, .5); bed.add(quilt);
    const pil = new THREE.Mesh(new THREE.BoxGeometry(1.4, .25, .6), lam({ color: '#ffffff' })); pil.position.set(0, 1.0, -1.1); bed.add(pil);
    colliders.push({ x0: -6.3, x1: -3.7, z0: -5.4, z1: -1.9 });
    const lamp = new THREE.Group(); lamp.position.set(5.6, 0, -4.2); scene.add(lamp);
    const lp = new THREE.Mesh(new THREE.CylinderGeometry(.05, .2, 1.6, 8), lam({ color: '#3a3a3a' })); lp.position.y = .8; lamp.add(lp);
    const ls = new THREE.Mesh(new THREE.ConeGeometry(.45, .5, 12, 1, true), new THREE.MeshLambertMaterial({ color: '#ffe0a0', emissive: '#ffb050', emissiveIntensity: .6, side: THREE.DoubleSide })); ls.position.y = 1.8; lamp.add(ls);
    const pl = new THREE.PointLight('#ffcf8a', 1, 8, 1.5); pl.position.set(5.6, 1.7, -4); scene.add(pl);
    for (const x of [-2.5, 2.5]) { const win = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.2), new THREE.MeshBasicMaterial({ color: '#a8d8f0' })); win.position.set(x, 2.4, -D / 2 + .02); scene.add(win);
      const fr = new THREE.Mesh(new THREE.BoxGeometry(1.8, .12, .1), lam({ color: '#6a4a30' })); fr.position.set(x, 2.4, -D / 2 + .06); scene.add(fr);
      const fr2 = fr.clone(); fr2.rotation.z = Math.PI / 2; fr2.scale.set(.75, 1, 1); scene.add(fr2); }
    // display tanks: 3 along the left wall, 3 along the right
    const slots = [[-6, 1.2], [-6, 3.6], [-2.6, -4.4], [2.6, -4.4], [6, 1.2], [6, 3.6]];
    const tanks = slots.map(([x, z], i) => { const tk = tank(scene, x, z, 1.5, 1.1, 1, '#5ab0d0', .9); tk.i = i; tk.x = x; tk.z = z;
      colliders.push({ x0: x - .95, x1: x + .95, z0: z - .7, z1: z + .7 }); return tk; });
    // visit-family signpost by the door
    const post = new THREE.Group(); post.position.set(3.4, 0, 4.4); scene.add(post);
    const pp = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, 1.6, 6), lam({ map: W().TX.bark })); pp.position.y = .8; post.add(pp);
    const sg = NNActors.label('Visit family', { bg: '#f6e6b4', fg: '#4a3526', border: '#4a3526', h: .42 }); sg.position.y = 1.75; post.add(sg);
    colliders.push({ x0: 3.1, x1: 3.7, z0: 4.1, z1: 4.7 });
    let title = null;
    return {
      kind: 'nook', scene, tanks, colliders, visit: { x: 3.4, z: 4.4 },
      spawn: { x: 0, z: D / 2 - 1.8, ry: Math.PI }, exit: { x: 0, z: D / 2 - .4, r: 1.4 },
      bounds: { x0: -Wd / 2 + .6, x1: Wd / 2 - .6, z0: -D / 2 + .6, z1: D / 2 - .5 },
      setTanks(list, byId) { tanks.forEach((tk, i) => { const it = list && list[i]; fillTank(tk, it && byId[it.f] ? [{ fish: byId[it.f], cm: it.cm, scale: 1.5 }] : []); }); },
      setOwner(name) { if (title) scene.remove(title); title = NNActors.label(name, { h: .6, bg: '#f0a83a', fg: '#4a3526', border: '#4a3526' }); title.position.set(0, 3.7, -D / 2 + .4); scene.add(title); },
      update(dt, t) { for (const tk of tanks) swimTank(tk, t); }
    };
  }

  window.NNInteriors = { buildMuseum, buildNook, room, lights, door, tank, addSwimmer, bringFish, fillTank, swimTank, WATERS, TINT, TANK_SHOW };
})();
