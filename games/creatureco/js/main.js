'use strict';
/* ============ Main: renderer, scene, game clock, loop, boot ============ */
(function () {
  const S = CC.state, T = CC.terrain;
  const main = CC.main = {};

  /* ---------- renderer and scene ---------- */
  const renderer = CC.renderer = new THREE.WebGLRenderer({ canvas: CC.$('cv'), antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  renderer.setPixelRatio(1);   // chunky pixels on purpose (PS2 look); the canvas is scaled up with crisp edges
  const scene = CC.scene = new THREE.Scene();
  const SKY_DAY = new THREE.Color('#9fd3f0'), SKY_DUSK = new THREE.Color('#f0a070'), SKY_NIGHT = new THREE.Color('#1a2340');
  scene.background = SKY_DAY.clone();
  scene.fog = new THREE.Fog(scene.background, 80, 200);
  const hemi = new THREE.HemisphereLight(0xd8ecff, 0x5a4a30, 1.5);
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.2);
  scene.add(hemi, sun, sun.target);
  CC.light = { sun, hemi, daylight: 1 };

  T.build(scene); CC.scenery.build(scene); CC.tools.build(scene);

  function resize() {
    renderer.setSize(innerWidth, innerHeight, false); CC.cam.resize();
    document.body.classList.toggle('port', innerHeight > innerWidth);
    document.body.classList.toggle('desk', innerWidth >= 900 && innerHeight >= 560 && innerWidth > innerHeight);
    if (CC.ui && CC.ui.fitTray) CC.ui.fitTray();
  }
  addEventListener('resize', resize); resize();

  /* ---------- thumbnails: render a model to a small picture for menus ----------
     CC.thumb(key, () => object3D) → data URL (cached by key) */
  const thumbs = {}, tScene = new THREE.Scene(), tCam = new THREE.PerspectiveCamera(30, 1, .1, 100);
  tScene.add(new THREE.HemisphereLight(0xffffff, 0x806040, 2.2)); const tSun = new THREE.DirectionalLight(0xffffff, 1.6); tSun.position.set(3, 5, 4); tScene.add(tSun);
  let tTarget = null; const TS = 96;
  CC.thumb = (key, build) => {
    if (thumbs[key]) return thumbs[key];
    try {
      const obj = build(); tScene.add(obj);
      const box = new THREE.Box3().setFromObject(obj), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
      const r = Math.max(size.x, size.y, size.z) * .62 + .05;
      tCam.position.set(c.x + r * 1.55, c.y + r * 1.05, c.z + r * 1.95); tCam.lookAt(c); tCam.near = r * .5; tCam.far = r * 20; tCam.updateProjectionMatrix();
      if (!tTarget) { tTarget = new THREE.WebGLRenderTarget(TS, TS); tTarget.texture.colorSpace = THREE.SRGBColorSpace; }
      const old = renderer.getRenderTarget(); renderer.setRenderTarget(tTarget); renderer.setClearColor(0x000000, 0); renderer.clear();
      renderer.render(tScene, tCam);
      const px = new Uint8Array(TS * TS * 4); renderer.readRenderTargetPixels(tTarget, 0, 0, TS, TS, px); renderer.setRenderTarget(old); renderer.setClearColor(0x000000, 1);
      tScene.remove(obj);
      const cv = document.createElement('canvas'); cv.width = cv.height = TS; const g = cv.getContext('2d'), img = g.createImageData(TS, TS);
      for (let y = 0; y < TS; y++) img.data.set(px.subarray((TS - 1 - y) * TS * 4, (TS - y) * TS * 4), y * TS * 4);   // flip
      g.putImageData(img, 0, 0); thumbs[key] = cv.toDataURL();
    } catch (e) { console.error('thumb', key, e); thumbs[key] = ''; }
    return thumbs[key];
  };

  /* ---------- daylight from the clock ---------- */
  const tmp = new THREE.Color();
  function light(hour) {
    const day = CC.clamp(Math.sin((hour - 6) / 12 * Math.PI), 0, 1);         // 0 at night, 1 at noon
    const dusk = CC.clamp(1 - Math.abs(hour - 18.5) / 1.6, 0, 1) + CC.clamp(1 - Math.abs(hour - 6) / 1.4, 0, 1);
    tmp.copy(SKY_NIGHT).lerp(SKY_DAY, CC.clamp(day * 1.6, 0, 1)).lerp(SKY_DUSK, dusk * .55);
    scene.background.copy(tmp); scene.fog.color.copy(tmp);
    sun.intensity = .25 + day * 2.1; hemi.intensity = .55 + day * 1.0;
    sun.color.setHSL(.1, .5 + dusk * .4, .9 - dusk * .15);
    const a = (hour - 6) / 12 * Math.PI;                                       // sun arcs east → west
    sun.position.set(CC.cam.tx - Math.cos(a) * 40, 10 + Math.max(0, Math.sin(a)) * 50, CC.cam.tz - 25); sun.target.position.set(CC.cam.tx, 0, CC.cam.tz);
    CC.light.daylight = day;
  }

  /* ---------- online status ---------- */
  main.status = activity => {
    if (!window.ONLINE) return;
    ONLINE.setStatus(S.park ? `Creature Co · ${S.park.name} · ${activity || 'running the zoo'}` : 'Creature Co · choosing a park');
  };

  /* ---------- opening and closing parks ---------- */
  main.openPark = p => {
    S.park = p;
    const fresh = !!p.isNew; delete p.isNew;
    const map = p.map && CC.MAPS && CC.MAPS[p.map];
    if (fresh || !T.load(p.terr)) { if (map && map.generate) map.generate(p.seed); else T.generate(p.seed); }
    T.rebuild();
    if (fresh || !p.world) CC.run('init', p);           // older test parks get the new sections too
    CC.run('load', p);
    if (fresh) CC.run('created', p);
    CC.cam.set(p.cam || { tx: CC.N / 2, tz: CC.N - 12, yaw: .55, pitch: .8, dist: 40 });
    CC.input.reset(); CC.tools.set(null);
    S.playing = true; S.paused = false; lastHour = Math.floor(p.hour);
    CC.ui.enterPark(); CC.save.write(); main.status();
    if (fresh && p.guide && p.guide.done) setTimeout(() => CC.ui.toast(CC.touch ? 'Tap Build to start your zoo. Tap ★ to manage it.' : 'Click Build (B) to start your zoo, ★ (M) to manage it.'), 600);
  };
  main.closePark = () => {
    if (S.park) CC.save.write();
    CC.run('unload');
    S.playing = false; S.paused = false; S.park = null;
    CC.ui.leavePark(); showcase(); CC.ui.title(); main.status();
  };
  /* The title screen shows a slowly turning sample park. */
  function showcase() { T.generate(20251229); T.rebuild(); CC.cam.set({ tx: CC.N / 2, tz: CC.N / 2 + 6, yaw: 0, pitch: .62, dist: 58 }); }

  /* ---------- loop ---------- */
  const HOUR_SECONDS = CC.HOUR_SECONDS = 6;   // real seconds per game hour at 1× (a day is 2.4 minutes)
  let last = performance.now(), dateTimer = 0, saveTimer = 0, lastHour = 0;
  const titleHour = 15;
  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    CC.input.tick(dt);
    if (S.playing && !S.paused) {
      const p = S.park, sdt = dt * S.speed, hrs = sdt / HOUR_SECONDS;
      p.play += dt;
      p.hour += hrs;
      if (p.hour >= 24) { p.hour -= 24; p.day++; CC.run('day', p.day); }
      const h = Math.floor(p.hour); if (h !== lastHour) { lastHour = h; CC.run('hour', h); }
      CC.run('tick', sdt, hrs);
      CC.tools.tick(dt);
      if ((dateTimer += dt) > .5) { dateTimer = 0; CC.ui.date(); }
      if ((saveTimer += dt) > 60) { saveTimer = 0; CC.save.write(); }
    } else if (!S.playing) CC.cam.rotate(dt * .05);
    if (S.park) CC.run('frame', dt);
    if (T.dirty) T.rebuild();
    T.tick(dt);
    CC.cam.update(dt);
    light(S.park ? S.park.hour : titleHour);
    renderer.render(scene, CC.camera);
    requestAnimationFrame(frame);
  }

  /* ---------- boot ---------- */
  (async () => {
    showcase();
    requestAnimationFrame(frame);
    try { await CC.save.boot(); } catch (e) { console.error(e); }
    CC.ui.title(); main.status();
  })();
})();
