'use strict';
/* ============ Weather and seasons ============
   "Gentle" by the owner's choice: the park looks and sounds different through the year and a few numbers
   are nudged. Nothing is ever hurt or broken by the weather.

   CC.weather = {
     season   0 spring, 1 summer, 2 autumn, 3 winter (28-day seasons, same as CC.ui.season)
     kind     'clear' | 'cloudy' | 'rain' | 'storm' | 'snow' | 'heat'
     temp     -1 cold … +1 hot        wet   true in rain, storms and snow        power  0.4–1 (how heavy)
     icon()   emoji for the HUD       label()  'Light rain'      seasonName()  'Winter'     tip()  what the season does
     guestFactor()   multiplier on guest arrivals: 0.6 (storm) … 1.1 (a perfect day)
     comfort(sp)     happiness nudge for a species object, -0.08 … +0.08
     note(sp)        a short neutral line for that species ('Loves the snow'), or ''
     climate()       this map's climate id      set(kind, hours)  force a spell of weather (testing, events)
   }
   Saved under park.weather = { kind, power, until (day*24+hour when it changes), seen (last season announced),
   from, to, t (season look: blending from one season to the next over a game day) }.

   Looks: one Points object for rain or snow around the camera; sky, fog and light are adjusted in
   scene.onBeforeRender (it runs after main.js has set the daylight and before anything is drawn);
   ground and countryside tints come from CC.terrain.seasonLook and CC.scenery.seasonLook. */
(function () {
  const S = CC.state;
  const KINDS = ['clear', 'cloudy', 'rain', 'storm', 'snow', 'heat'];
  const SEASON_NAMES = ['Spring', 'Summer', 'Autumn', 'Winter'];

  /* Odds per season (spring, summer, autumn, winter), in the order of KINDS. `warm` shifts the temperature,
     `snow` is how white the ground gets in winter (0 = never).
     Optional (v4): `mist` (0–1) a standing haze even on clear days, `wind` (0–1) a soft breeze you can always hear,
     `rainMax` caps how heavy rain gets (below .6 it is always "Light rain"). */
  const CLIMATES = {
    temperate: { warm: 0, snow: 1, odds: [[45, 25, 22, 6, 2, 0], [55, 18, 10, 7, 0, 10], [35, 30, 25, 8, 2, 0], [30, 28, 8, 2, 32, 0]] },
    savanna: { warm: .2, snow: .25, odds: [[60, 20, 14, 5, 0, 1], [62, 12, 4, 4, 0, 18], [60, 22, 12, 4, 0, 2], [55, 28, 10, 2, 5, 0]] },
    desert: { warm: .35, snow: 0, odds: [[72, 14, 6, 2, 0, 6], [62, 8, 2, 3, 0, 25], [72, 14, 6, 2, 0, 6], [66, 24, 7, 1, 2, 0]] },
    jungle: { warm: .25, snow: 0, odds: [[28, 22, 36, 12, 0, 2], [25, 15, 34, 16, 0, 10], [28, 24, 36, 12, 0, 0], [38, 30, 26, 6, 0, 0]] },
    frost: { warm: -.45, snow: 1, odds: [[38, 26, 10, 2, 24, 0], [50, 25, 17, 5, 3, 0], [32, 28, 8, 2, 30, 0], [22, 23, 0, 0, 55, 0]] },
    volcano: { warm: .35, snow: 0, odds: [[45, 25, 14, 8, 0, 8], [40, 15, 8, 10, 0, 27], [45, 27, 14, 8, 0, 6], [50, 30, 12, 6, 0, 2]] },
    // v4 maps
    coast: { warm: .22, snow: 0, wind: .16, rainMax: .8,          // breezy and bright, with quick sea showers
      odds: [[56, 22, 16, 4, 0, 2], [64, 14, 8, 4, 0, 10], [50, 26, 18, 6, 0, 0], [48, 30, 18, 4, 0, 0]] },
    cavern: { warm: -.08, snow: .4, mist: .06,                     // a sheltered valley: calm, cool, few storms
      odds: [[52, 30, 14, 2, 2, 0], [62, 22, 10, 3, 0, 3], [46, 34, 16, 2, 2, 0], [40, 32, 6, 0, 22, 0]] },
    marsh: { warm: .05, snow: .3, mist: .2, rainMax: .58,          // misty: lots of cloud and light rain, hardly ever a storm
      odds: [[24, 40, 32, 3, 1, 0], [34, 36, 24, 4, 0, 2], [18, 42, 36, 3, 1, 0], [20, 42, 26, 1, 11, 0]] },
    plateau: { warm: -.18, snow: .8, wind: .28,                    // high and windy: big skies, cool air, snowy winters
      odds: [[50, 30, 10, 4, 6, 0], [62, 22, 8, 6, 0, 2], [44, 34, 10, 4, 8, 0], [34, 28, 2, 0, 36, 0]] },
  };
  const MAP_CLIMATE = { meadow: 'temperate', savanna: 'savanna', desert: 'desert', jungle: 'jungle', frost: 'frost', volcano: 'volcano',
    coast: 'coast', cavern: 'cavern', marsh: 'marsh', plateau: 'plateau' };
  function climateId(p) {
    if (!p) return 'temperate';
    if (MAP_CLIMATE[p.map]) return MAP_CLIMATE[p.map];
    const m = CC.MAPS && CC.MAPS[p.map], s = (String(p.map || '') + ' ' + ((m && (m.climate || m.music)) || '')).toLowerCase();
    if (CLIMATES[m && m.climate]) return m.climate;
    if (/frost|snow|ice|tundra|arctic|alpine|glacier/.test(s)) return 'frost';
    if (/volcan|lava|ash|ember|fire/.test(s)) return 'volcano';
    if (/jungle|rain|swamp|forest|tropic/.test(s)) return 'jungle';
    if (/desert|dune|oasis|mesa/.test(s)) return 'desert';
    if (/savanna|safari/.test(s)) return 'savanna';
    return 'temperate';
  }
  const seasonOf = p => { const n = (CC.ui && CC.ui.SEASON_DAYS) || 28; return Math.floor((Math.max(1, p.day | 0) - 1) / n) % 4; };
  const absHour = p => p.day * 24 + p.hour;
  const isNight = () => { const p = S.park; return !!p && (p.hour >= 20 || p.hour < 6); };

  const SEASON_TEMP = [.1, .6, .05, -.6];
  const KIND_TEMP = { clear: 0, cloudy: -.04, rain: -.1, storm: -.12, snow: -.25, heat: .35 };
  const GUESTS = { clear: 1, cloudy: 1, rain: .8, storm: .6, snow: .85, heat: .85 };

  const W = CC.weather = {
    season: 0, kind: 'clear', temp: .1, wet: false, power: .6,
    icon() {
      switch (W.kind) {
        case 'cloudy': return '☁️';
        case 'rain': return '🌧️';
        case 'storm': return '⛈️';
        case 'snow': return '❄️';
        case 'heat': return '🌡️';
        default: return isNight() ? '🌙' : '☀️';
      }
    },
    label() {
      switch (W.kind) {
        case 'cloudy': return 'Cloudy';
        case 'rain': return W.power < .6 ? 'Light rain' : 'Rain';
        case 'storm': return 'Thunderstorm';
        case 'snow': return W.power < .6 ? 'Light snow' : 'Snow';
        case 'heat': return 'Heat wave';
        default: return isNight() ? 'Clear night' : 'Sunny';
      }
    },
    seasonName: () => SEASON_NAMES[W.season] || 'Spring',
    tip: () => seasonText(W.season, clim)[1],
    climate: () => climName,
    guestFactor() {
      if (!S.park) return 1;
      if (W.kind === 'clear' && W.temp >= -.05 && W.temp <= .65) return 1.1;   // a perfect day out
      return GUESTS[W.kind] || 1;
    },
    comfort(sp) {
      if (!sp || !S.park) return 0;
      const pref = prefOf(sp), ct = sp.ctype, k = W.kind;
      let c = pref * W.temp * .075;
      if (pref > -.25 && pref < .25) c -= Math.max(0, Math.abs(W.temp) - .6) * .05;   // easy-going species only mind the extremes
      if (k === 'rain') c += ct === 'water' ? .04 : ct === 'grass' ? .02 : ct === 'fire' ? -.03 : (sp.swim || sp.needsWater) ? .015 : 0;
      else if (k === 'storm') c += ct === 'electric' ? .05 : ct === 'sky' ? .02 : ct === 'water' ? .02 : -.02;
      else if (k === 'snow') c += ct === 'ice' ? .02 : 0;
      else if (k === 'heat') c += ct === 'fire' ? .03 : 0;
      if (sp.habitat === 'tank') c *= .3;                                             // indoors, behind glass
      return c < -.08 ? -.08 : c > .08 ? .08 : c;
    },
    note(sp) {
      const c = W.comfort(sp);
      if (c > .02) {
        if (W.kind === 'snow') return 'Loves the snow';
        if (W.kind === 'rain') return W.temp > .3 ? 'Enjoys the warm rain' : 'Enjoys the rain';
        if (W.kind === 'storm') return 'Excited by the storm';
        return W.temp > 0 ? 'Loves the warm weather' : 'Loves the cold weather';
      }
      if (c < -.02) {
        if (W.kind === 'storm') return 'Not a fan of the storm';
        if (W.temp > .3) return 'Finds it a bit too warm today';
        if (W.temp < -.3) return 'Finds it a bit chilly today';
        return 'Not a fan of this weather';
      }
      return '';
    },
    set(kind, hours) {
      const p = S.park; if (!p || !p.weather || KINDS.indexOf(kind) < 0) return;
      p.weather.kind = kind; p.weather.power = .85; p.weather.until = absHour(p) + (hours > 0 ? hours : 6);
      refresh(p);
    },
  };

  /* ---------- which species like it warm or cold (worked out from their own data, so new species just work) ---------- */
  const TERR_WARM = { snow: -1, sand: .8, savanna: .5, ash: .9, mud: .25, rock: -.1, dirt: .05 };
  const FOL_WARM = { tundra: -.9, alpine: -.5, desert: .8, savanna: .5, jungle: .4, volcanic: .9, swamp: .3 };
  const TYPE_WARM = { ice: -1, fire: 1, water: -.1, grass: .1, ghost: -.2, sky: -.1 };
  const THEME_WARM = { glacier: -1, volcano: 1, garden: .1, grove: -.2 };
  const prefs = new Map();
  function prefOf(sp) {
    const key = sp.id || sp.name || sp;
    let v = prefs.get(key); if (v !== undefined) return v;
    let a = 0, n = 0;
    if (sp.terrain) for (const k in sp.terrain) { const w = +sp.terrain[k] || 0; a += w * (TERR_WARM[k] || 0); n += w; }
    v = n > 0 ? a / n * 1.7 : 0;
    if (Array.isArray(sp.foliage) && sp.foliage.length) { let f = 0; for (const t of sp.foliage) f += FOL_WARM[t] || 0; v += f / sp.foliage.length * .6; }
    if (sp.ctype && TYPE_WARM[sp.ctype] !== undefined) v += TYPE_WARM[sp.ctype];
    for (const t of [sp.theme, sp.exhibitTheme, sp.biome]) if (typeof t === 'string' && THEME_WARM[t] !== undefined) v += THEME_WARM[t];
    if (sp.theme === 'dino' && v > -.2 && v < .2) v += .25;   // dinosaurs like it balmy
    v = CC.clamp(v, -1, 1);
    prefs.set(key, v);
    return v;
  }

  /* ---------- state ---------- */
  let clim = CLIMATES.temperate, climName = 'temperate';
  function refresh(p) {
    const w = p.weather;
    W.season = seasonOf(p); W.kind = w.kind; W.power = w.power;
    W.wet = w.kind === 'rain' || w.kind === 'storm' || w.kind === 'snow';
    W.temp = CC.clamp(SEASON_TEMP[W.season] + clim.warm + (KIND_TEMP[w.kind] || 0), -1, 1);
    aimLook();
  }
  function roll(p, quiet) {
    const w = p.weather, season = seasonOf(p), odds = clim.odds[season], prev = w.kind;
    let total = 0; for (let i = 0; i < odds.length; i++) total += odds[i];
    let r = Math.random() * total, kind = 'clear';
    for (let i = 0; i < odds.length; i++) { r -= odds[i]; if (r < 0) { kind = KINDS[i]; break; } }
    if (prev === 'storm' && kind !== 'storm' && Math.random() < .5) kind = odds[2] > 0 ? 'rain' : 'cloudy';   // storms tail off
    if (kind === 'heat' && (p.hour < 6 || p.hour > 14)) kind = 'clear';                                      // heat waves start in the morning
    const rnd = (a, b) => a + Math.random() * (b - a);
    let len = kind === 'clear' ? rnd(6, 14) : kind === 'cloudy' ? rnd(5, 10) : kind === 'rain' ? rnd(4, 9) : kind === 'storm' ? rnd(2, 5) : kind === 'snow' ? rnd(5, 12) : Math.max(3, 19 - p.hour);
    w.kind = kind; w.power = +rnd(.4, 1).toFixed(2); w.until = +(absHour(p) + len).toFixed(2);
    if (kind === 'rain' && clim.rainMax && w.power > clim.rainMax) w.power = +Math.max(.4, clim.rainMax - Math.random() * .15).toFixed(2);
    refresh(p);
    if (quiet || kind === prev || !CC.ui || !CC.ui.toast) return;
    const say = kind === 'storm' ? 'A thunderstorm is rolling in. Fewer visitors will come until it passes.'
      : kind === 'rain' ? 'Rain is on the way. Some visitors will stay home.'
      : kind === 'snow' ? 'It is snowing! Animals that love the cold are delighted.'
      : kind === 'heat' ? 'A heat wave today. Animals from hot places love it, snow lovers would rather nap.'
      : (prev === 'storm' || prev === 'rain' || prev === 'snow') && kind === 'clear' ? 'The sky has cleared. A lovely time for a visit.' : '';
    if (say) CC.ui.toast(say);
  }

  /* What each season does, in plain words: [title, the lesson]. */
  function seasonText(season, c) {
    const mild = !c || c.snow < .2, icy = c && c.warm < -.2;
    switch (season) {
      case 0: return ['Spring is here!', icy ? 'The snow is melting back. Visitors return in good numbers, with a few snow showers still to come.'
        : 'Fresh green grass and a few showers. Visitors come back in good numbers.'];
      case 1: return ['Summer has arrived!', icy ? 'The warmest days of the year, and the busiest. Even here the snow lovers look for a cool spot.'
        : 'The busiest time of year. Animals from hot places love it, snow lovers get a little grumpy.'];
      case 2: return ['Autumn has arrived', mild ? 'Cooler days and a few more clouds. The crowds thin out a little.'
        : 'The leaves turn orange and rainy days are more common. The crowds thin out a little.'];
      default: return ['Winter has arrived', mild ? 'Winter is mild here: cooler days and fewer visitors, so keep an eye on your spending.'
        : 'Penguins and other cold lovers are extra happy. Fewer visitors come and they bundle up, so keep an eye on your spending.'];
    }
  }
  function announce(season) {
    const txt = seasonText(season, clim);
    try { if (CC.fx && CC.fx.banner) CC.fx.banner(txt[0], season === 3 ? 'Brrr!' : season === 0 ? 'Everything is growing' : season === 1 ? 'Sunny days ahead' : 'The leaves are turning', 'good'); } catch (e) { /* ignore */ }
    if (CC.news) CC.news(txt[0].replace('!', '') + ': ' + txt[1].charAt(0).toLowerCase() + txt[1].slice(1), 'info');
    if (CC.sfx) CC.sfx(season === 0 ? 'birdsong' : season === 1 ? 'unlock' : 'gust');
  }

  function applyLook() {
    const p = S.park, w = p && p.weather;
    try {
      if (CC.terrain && CC.terrain.seasonLook) { if (w) CC.terrain.seasonLook(w.from, w.to, w.t, clim.snow); else CC.terrain.seasonLook(null); }
      if (CC.scenery && CC.scenery.seasonLook) { if (w) CC.scenery.seasonLook(w.from, w.to, w.t, clim.snow); else CC.scenery.seasonLook(null); }
    } catch (e) { console.error('[weather.look]', e); }
  }

  /* ---------- the look: sky, fog, light ---------- */
  let gloom = 0, warm = 0, snowy = 0, fall = 0;            // eased values (0–1)
  let aimGloom = 0, aimWarm = 0, aimSnowy = 0, aimFall = 0, aimMode = '';
  let flash = 0, flashAim = 0, flashHold = 0, echoT = 0, boltT = 8, thunderT = 0, thunderVol = 1;
  function aimLook() {
    const k = W.kind, pw = W.power;
    aimGloom = k === 'cloudy' ? .28 : k === 'rain' ? .4 + pw * .2 : k === 'storm' ? .85 : k === 'snow' ? .3 + pw * .15 : 0;
    if (clim.mist && S.park) aimGloom = Math.max(aimGloom, clim.mist + (k === 'cloudy' ? .12 : 0));   // misty maps keep a soft haze
    aimWarm = k === 'heat' ? 1 : 0;
    aimSnowy = k === 'snow' ? 1 : 0;
    aimMode = k === 'snow' ? 'snow' : (k === 'rain' || k === 'storm') ? 'rain' : '';
    aimFall = k === 'storm' ? 1 : aimMode ? .35 + pw * .65 : 0;
  }
  let hooked = false, GREY_DAY, GREY_SNOW, GREY_NIGHT, WARM_SKY, WARM_SUN, FLASH, grey;
  function hookScene() {
    if (hooked || !CC.scene || !window.THREE) return;
    hooked = true;
    GREY_DAY = new THREE.Color('#8794a2'); GREY_SNOW = new THREE.Color('#c3ced8'); GREY_NIGHT = new THREE.Color('#0e1219');
    WARM_SKY = new THREE.Color('#f7d79a'); WARM_SUN = new THREE.Color('#ffb060'); FLASH = new THREE.Color('#e9eeff'); grey = new THREE.Color();
    const prev = CC.scene.onBeforeRender;
    CC.scene.onBeforeRender = function (a, b, c, d) {
      if (typeof prev === 'function') prev.call(this, a, b, c, d);
      try { applySky(); } catch (e) { /* never stop the picture */ }
    };
  }
  /* Runs right before each draw, after main.js has set the sky and the daylight for this frame. */
  function applySky() {
    const sc = CC.scene, L = CC.light, fog = sc.fog, on = !!S.park;
    if (!L || !fog || !sc.background || !sc.background.isColor) return;
    const g = on ? gloom : 0, wm = on ? warm : 0, f = on ? flash : 0;
    fog.near = 80 - 22 * g; fog.far = 200 - 42 * g;
    if (g < .004 && wm < .004 && f < .004) return;
    const day = L.daylight || 0, bg = sc.background;
    if (g > 0) {
      grey.copy(GREY_DAY).lerp(GREY_SNOW, snowy).lerp(GREY_NIGHT, 1 - Math.min(1, day * 1.5));
      bg.lerp(grey, g * .82);
      L.sun.intensity *= 1 - g * .55; L.hemi.intensity *= 1 - g * .2;
    }
    if (wm > 0) { bg.lerp(WARM_SKY, wm * .2 * day); L.sun.color.lerp(WARM_SUN, wm * .35); L.sun.intensity *= 1 + wm * .08; }
    if (f > 0) { bg.lerp(FLASH, f * .32); L.hemi.intensity += f * 1.1; }
    fog.color.copy(bg);
  }

  /* ---------- the look: rain and snow (one Points object that follows the camera) ---------- */
  const MAXP = CC.touch ? 380 : 1000;
  let pts = null, pgeo = null, ppos = null, pu = null, rainMat = null, snowMat = null, mode = '', fallen = 0, blown = 0, clock = 0;
  function sprite(draw) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 16; draw(cv.getContext('2d'));
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  function buildParticles() {
    if (pts || !CC.scene || !window.THREE) return;
    ppos = new Float32Array(MAXP * 3); pu = new Float32Array(MAXP * 4);
    for (let i = 0; i < MAXP * 4; i++) pu[i] = Math.random();
    pgeo = new THREE.BufferGeometry();
    pgeo.setAttribute('position', new THREE.BufferAttribute(ppos, 3).setUsage(THREE.DynamicDrawUsage));
    pgeo.setDrawRange(0, 0);
    const rainTex = sprite(g => { const gr = g.createLinearGradient(0, 0, 0, 16); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.6, 'rgba(255,255,255,.75)'); gr.addColorStop(1, 'rgba(255,255,255,.95)'); g.strokeStyle = gr; g.lineWidth = 1.5; g.beginPath(); g.moveTo(9.5, 0); g.lineTo(7.5, 16); g.stroke(); });
    const snowTex = sprite(g => { const gr = g.createRadialGradient(8, 8, 0, 8, 8, 7); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.5, 'rgba(255,255,255,.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 16, 16); });
    const mat = (map, opacity) => new THREE.PointsMaterial({ map, size: 1, sizeAttenuation: true, transparent: true, opacity, depthWrite: false, fog: false });
    rainMat = mat(rainTex, .55); snowMat = mat(snowTex, .9);
    pts = new THREE.Points(pgeo, rainMat); pts.frustumCulled = false; pts.renderOrder = 5; pts.visible = false;
    CC.scene.add(pts);
  }
  function particles(dt, moving) {
    if (!pts) return;
    // fade the old kind out before the new one comes in
    const want = aimMode === mode ? aimFall : 0;
    fall += (want - fall) * (1 - Math.exp(-dt * 1.1));
    if (fall < .02 && aimMode !== mode) { mode = aimMode; fall = 0; if (mode) pts.material = mode === 'snow' ? snowMat : rainMat; }
    const n = mode ? Math.min(MAXP, Math.round(MAXP * fall)) : 0;
    if (n <= 0) { if (pts.visible) { pts.visible = false; pgeo.setDrawRange(0, 0); } return; }
    const C = CC.cam; if (!C) return;
    const snow = mode === 'snow', R = C.dist < 18 ? 10 : C.dist < 42 ? 18 : 30, D = R * 2, H = Math.max(9, R * 1.1);
    if (moving) { clock += dt; fallen += dt * (snow ? 2.4 : 24); blown += dt * (snow ? 1.1 : 3.2); }
    const bx = C.tx - R, bz = C.tz - R, gy = Math.max(0, (C.ty || 0) - 1.5);
    for (let i = 0; i < n; i++) {
      const j = i * 4, o = i * 3, v = .7 + pu[j + 3] * .6;
      let x = pu[j] * D + blown * v - bx; x -= Math.floor(x / D) * D;
      let z = pu[j + 2] * D - bz; z -= Math.floor(z / D) * D;
      let y = pu[j + 1] * H - fallen * v; y -= Math.floor(y / H) * H;
      if (snow) x += Math.sin(clock * 1.3 + i) * .35;
      ppos[o] = bx + x; ppos[o + 1] = gy + y; ppos[o + 2] = bz + z;
    }
    pgeo.attributes.position.needsUpdate = true; pgeo.setDrawRange(0, n);
    const m = pts.material, b = .3 + .7 * ((CC.light && CC.light.daylight) || 0);
    m.size = (snow ? .27 : .8) * R / 18;
    if (snow) m.color.setRGB(b, b, b); else m.color.setRGB(b * .8, b * .88, b);
    pts.visible = true;
  }

  /* ---------- storms: a soft flash now and then, thunder a moment later ---------- */
  function lightning(dt) {
    if (W.kind !== 'storm') { flashAim = 0; echoT = 0; thunderT = 0; boltT = 3 + Math.random() * 6; }
    else {
      if ((boltT -= dt) <= 0) {
        boltT = (7 + Math.random() * 15) / Math.max(.5, W.power);
        flashAim = .6 + Math.random() * .4; flashHold = .1; echoT = Math.random() < .35 ? .45 : 0;
        thunderT = .7 + Math.random() * 2; thunderVol = .5 + Math.random() * .6;
      }
      if (echoT > 0 && (echoT -= dt) <= 0) { flashAim = .4; flashHold = .08; }
      if (thunderT > 0 && (thunderT -= dt) <= 0 && CC.sfx) CC.sfx('thunder', { vol: thunderVol });
    }
    if (flashHold > 0) { flashHold -= dt; flash += (flashAim - flash) * (1 - Math.exp(-dt * 28)); }
    else { flashAim = 0; flash *= Math.exp(-dt * 4.5); if (flash < .004) flash = 0; }
  }

  /* ---------- sound ---------- */
  let soundT = 0, birdT = 6;
  function sounds(dt, moving) {
    if ((soundT -= dt) <= 0) {
      soundT = .5;
      if (CC.audio && CC.audio.ambience) {
        const k = W.kind, pw = W.power;
        let rain = 0, wind = 0;
        if (moving) {
          if (k === 'rain') rain = .35 + pw * .5; else if (k === 'storm') { rain = 1; wind = .55; }
          else if (k === 'snow') wind = .35 + pw * .4;
          else if (k === 'cloudy' && W.season >= 2) wind = .14;
          if (clim.wind) wind = Math.max(wind, clim.wind * (k === 'clear' || k === 'heat' ? .7 : 1));   // breezy maps
        }
        CC.audio.ambience(rain, wind);
      }
    }
    if (!moving) return;
    if (W.season === 0 && (W.kind === 'clear' || W.kind === 'cloudy') && !isNight()) {   // spring birdsong
      if ((birdT -= dt) <= 0) { birdT = 5 + Math.random() * 9; if (CC.sfx) CC.sfx('birdsong', { vol: .8 }); }
    }
  }

  /* ---------- game hookups ---------- */
  CC.systems.push({
    name: 'weather',
    load(p) {
      climName = climateId(p); clim = CLIMATES[climName] || CLIMATES.temperate;
      const season = seasonOf(p);
      let w = p.weather, fresh = false;
      if (!w || typeof w !== 'object' || KINDS.indexOf(w.kind) < 0) { w = p.weather = { kind: 'clear', power: .6, until: 0 }; fresh = true; }
      if (!(w.power > 0)) w.power = .6;
      if (!(w.until > 0)) w.until = 0;
      if (w.seen !== season) w.seen = season;                                   // never announce on loading
      if (w.to !== season || !(w.from >= 0 && w.from < 4) || !(w.t >= 0)) { w.from = w.to = season; w.t = 1; }
      hookScene(); buildParticles();
      if (fresh) { w.until = +(absHour(p) + 5 + Math.random() * 5).toFixed(2); }   // new parks and older saves start on a clear spell
      refresh(p);
      // start with the look already in place (no fade-in on opening a park)
      gloom = aimGloom; warm = aimWarm; snowy = aimSnowy; mode = aimMode; fall = aimFall; flash = 0; flashAim = 0; flashHold = 0; thunderT = 0; soundT = 0;
      if (pts && mode) pts.material = mode === 'snow' ? snowMat : rainMat;
      applyLook();
    },
    unload() {
      gloom = warm = snowy = fall = flash = 0; aimGloom = aimWarm = aimSnowy = aimFall = 0; aimMode = mode = '';
      W.kind = 'clear'; W.wet = false; W.temp = .1; W.season = 0; W.power = .6;
      if (pts) { pts.visible = false; pgeo.setDrawRange(0, 0); }
      if (CC.audio && CC.audio.ambience) CC.audio.ambience(0, 0);
      applyLook();   // back to the plain look for the title screen
    },
    day() {
      const p = S.park; if (!p || !p.weather) return;
      const w = p.weather, season = seasonOf(p);
      if (season !== w.to) { w.from = w.to; w.to = season; w.t = 0; }
      refresh(p);
      if (w.seen !== season) { w.seen = season; announce(season); }
    },
    hour() {
      const p = S.park; if (!p || !p.weather) return;
      const w = p.weather;
      if (absHour(p) >= w.until) roll(p, false);
      if (w.t < 1) { w.t = Math.min(1, +(w.t + 1 / 24).toFixed(4)); applyLook(); }   // the season's colours arrive over one game day
    },
    frame(dt) {
      if (!S.park) return;
      const moving = S.playing && !S.paused, k = 1 - Math.exp(-dt * .9);
      gloom += (aimGloom - gloom) * k; warm += (aimWarm - warm) * k; snowy += (aimSnowy - snowy) * k;
      if (moving) lightning(dt); else if (flash > 0) { flash *= Math.exp(-dt * 4.5); if (flash < .004) flash = 0; }
      particles(dt, moving);
      sounds(dt, moving);
    },
  });
})();
