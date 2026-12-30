/* ============ Audio: synthesized sound effects and map music ============
   Everything is made live with the Web Audio API (no sound files).
   CC.audio.sfx(name, {x, z})   CC.audio.music(mapId | 'title' | null)
   CC.audio.setMusic(bool) / setSfx(bool), CC.audio.musicOn / sfxOn
   CC.audio.ambience(rain 0–1, wind 0–1): soft weather loops (weather.js drives them; they follow the sound-effects switch)
   Settings live in localStorage['creatureco-audio']. */
(function () {
  'use strict';
  const S = CC.state;
  const KEY = 'creatureco-audio';
  let cfg = { music: true, sfx: true };
  try { cfg = Object.assign(cfg, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* ignore */ }
  const saveCfg = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) { /* ignore */ } };

  const AC = window.AudioContext || window.webkitAudioContext;
  let ctx = null, master = null, musicBus = null, sfxBus = null, noiseBuf = null;
  const MUSIC_VOL = .32, SFX_VOL = .6;

  const audio = CC.audio = {
    musicOn: !!cfg.music, sfxOn: !!cfg.sfx,
    sfx, music,
    setMusic(on) {
      audio.musicOn = cfg.music = !!on; saveCfg();
      if (!ctx) return;
      if (on) startSong(want); else stopSong();
    },
    setSfx(on) { audio.sfxOn = cfg.sfx = !!on; saveCfg(); ambience(ambWant.rain, ambWant.wind); },
    ambience,
  };

  /* ---------- context, unlock (iOS needs a user gesture), background suspend ---------- */
  function init() {
    if (ctx || !AC) return;
    try {
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = .9;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 3; comp.attack.value = .008; comp.release.value = .25;
      master.connect(comp); comp.connect(ctx.destination);
      musicBus = ctx.createGain(); musicBus.gain.value = MUSIC_VOL; musicBus.connect(master);
      sfxBus = ctx.createGain(); sfxBus.gain.value = SFX_VOL; sfxBus.connect(master);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      // a silent blip finishes the unlock on older iOS
      const b = ctx.createBufferSource(); b.buffer = ctx.createBuffer(1, 1, 22050); b.connect(ctx.destination); b.start(0);
    } catch (e) { console.warn('audio unavailable', e); ctx = null; }
  }
  function unlock() {
    if (!AC) return;
    const first = !ctx;
    init(); if (!ctx) return;
    if (ctx.state !== 'running' && !document.hidden) { try { ctx.resume(); } catch (e) { /* ignore */ } }
    if (first && audio.musicOn) startSong(want);
  }
  for (const ev of ['pointerdown', 'keydown', 'touchend']) addEventListener(ev, unlock, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    try { if (document.hidden) ctx.suspend(); else ctx.resume(); } catch (e) { /* ignore */ }
  });

  const live = () => ctx && ctx.state === 'running';
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

  /* ---------- tiny synth toolkit ----------
     tone(dest, t, {type, f, f2, slide, fpts:[[dt,f]], dur, vol, a, hold, lp|bp|hp, q, vib, vibRate, vibDelay, am:[rate, depth], detune}) */
  function tone(dest, t, o) {
    const os = ctx.createOscillator(), g = ctx.createGain();
    os.type = o.type || 'sine';
    os.frequency.setValueAtTime(o.f, t);
    if (o.fpts) for (const p of o.fpts) os.frequency.linearRampToValueAtTime(p[1], t + p[0]);
    else if (o.f2) os.frequency.exponentialRampToValueAtTime(Math.max(1, o.f2), t + (o.slide || o.dur));
    if (o.detune) os.detune.value = o.detune;
    let node = os, filt = null, lfo = null, lg = null, amg = null, alfo = null, alg = null;
    if (o.lp || o.bp || o.hp) {
      filt = ctx.createBiquadFilter(); filt.type = o.lp ? 'lowpass' : o.bp ? 'bandpass' : 'highpass';
      filt.frequency.value = o.lp || o.bp || o.hp; filt.Q.value = o.q || .7;
      node.connect(filt); node = filt;
    }
    if (o.am) {   // growly tremolo
      amg = ctx.createGain(); amg.gain.value = 1 - o.am[1] / 2;
      alfo = ctx.createOscillator(); alfo.frequency.value = o.am[0]; alg = ctx.createGain(); alg.gain.value = o.am[1] / 2;
      alfo.connect(alg); alg.connect(amg.gain); node.connect(amg); node = amg;
    }
    node.connect(g); g.connect(dest);
    const v = Math.max(.001, o.vol == null ? 1 : o.vol), a = o.a || .005, end = t + o.dur;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a);
    if (o.hold) g.gain.setValueAtTime(v, t + a + o.hold);
    g.gain.exponentialRampToValueAtTime(.0008, end);
    if (o.vib) {
      lfo = ctx.createOscillator(); lg = ctx.createGain(); lfo.frequency.value = o.vibRate || 5.5;
      lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(o.f * o.vib, t + (o.vibDelay || .12));
      lfo.connect(lg); lg.connect(os.frequency); lfo.start(t); lfo.stop(end + .05);
    }
    if (alfo) { alfo.start(t); alfo.stop(end + .05); }
    os.start(t); os.stop(end + .05);
    os.onended = () => {
      os.disconnect(); g.disconnect();
      if (filt) filt.disconnect(); if (lfo) { lfo.disconnect(); lg.disconnect(); }
      if (alfo) { alfo.disconnect(); alg.disconnect(); amg.disconnect(); }
    };
  }
  /* noise(dest, t, {dur, vol, a, hold, type ('bandpass'|'lowpass'|'highpass'), f, f2, q, am}) */
  function noise(dest, t, o) {
    const src = ctx.createBufferSource(), filt = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noiseBuf; src.loop = true;
    filt.type = o.type || 'bandpass'; filt.frequency.setValueAtTime(o.f || 1000, t); filt.Q.value = o.q || 1;
    if (o.f2) filt.frequency.exponentialRampToValueAtTime(Math.max(20, o.f2), t + o.dur);
    src.connect(filt); filt.connect(g); g.connect(dest);
    let amg = null, alfo = null, alg = null;
    if (o.am) {
      amg = ctx.createGain(); amg.gain.value = 1 - o.am[1] / 2; alfo = ctx.createOscillator(); alfo.frequency.value = o.am[0];
      alg = ctx.createGain(); alg.gain.value = o.am[1] / 2; alfo.connect(alg); alg.connect(amg.gain);
      g.disconnect(); g.connect(amg); amg.connect(dest); alfo.start(t); alfo.stop(t + o.dur + .05);
    }
    const v = Math.max(.001, o.vol == null ? 1 : o.vol), a = o.a || .003, end = t + o.dur;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a);
    if (o.hold) g.gain.setValueAtTime(v, t + a + o.hold);
    g.gain.exponentialRampToValueAtTime(.0008, end);
    src.start(t, Math.random() * .8); src.stop(end + .05);
    src.onended = () => { src.disconnect(); filt.disconnect(); g.disconnect(); if (alfo) { alfo.disconnect(); alg.disconnect(); amg.disconnect(); } };
  }

  /* ---------- sound effects ----------
     Each returns its length in seconds. They play into `o` (a per-sound gain → pan → sfx bus). */
  const notes = (o, t, type, fs, step, dur, vol, extra) => fs.forEach((f, i) => tone(o, t + i * step, Object.assign({ type, f, dur, vol }, extra)));
  const SFX = {
    click: (o, t) => { tone(o, t, { type: 'triangle', f: 1500, f2: 1100, dur: .04, vol: .35 }); return .05; },
    select: (o, t) => { notes(o, t, 'triangle', [660, 990], .055, .09, .3); return .16; },
    build: (o, t) => {
      noise(o, t, { f: 500, q: 1.2, dur: .12, vol: .5 });
      tone(o, t, { f: 150, f2: 70, dur: .16, vol: .7 });
      tone(o, t + .07, { type: 'triangle', f: 900, f2: 700, dur: .05, vol: .25 });
      return .2;
    },
    bulldoze: (o, t) => {
      noise(o, t, { type: 'lowpass', f: 900, f2: 180, dur: .4, vol: .6, am: [18, .6] });
      tone(o, t, { type: 'sawtooth', f: 70, f2: 40, dur: .35, vol: .35, lp: 300 });
      return .42;
    },
    error: (o, t) => { notes(o, t, 'square', [233, 175], .11, .1, .16, { lp: 1400 }); return .25; },
    cash: (o, t) => {
      noise(o, t, { type: 'highpass', f: 5000, dur: .05, vol: .25 });
      tone(o, t + .02, { f: 1568, dur: .3, vol: .3 }); tone(o, t + .02, { type: 'square', f: 1568, dur: .08, vol: .05, lp: 4000 });
      tone(o, t + .09, { f: 2093, dur: .45, vol: .3 }); tone(o, t + .09, { f: 4186, dur: .15, vol: .06 });
      return .55;
    },
    unlock: (o, t) => { notes(o, t, 'triangle', [523, 659, 784], .07, .12, .3); tone(o, t + .21, { type: 'triangle', f: 1047, dur: .45, vol: .32 }); return .7; },
    fanfare: (o, t) => {
      const seq = [[392, 0, .14], [523, .15, .14], [659, .3, .14], [784, .45, .6]];
      for (const [f, dt, d] of seq) for (const det of [-7, 7]) tone(o, t + dt, { type: 'sawtooth', f, dur: d + .15, hold: d * .6, a: .02, vol: .14, lp: 2200, detune: det, vib: dt > .4 ? .008 : 0, vibDelay: .2 });
      tone(o, t + .45, { type: 'triangle', f: 196, dur: .8, hold: .4, vol: .3 });
      return 1.1;
    },
    alarm: (o, t) => { for (let i = 0; i < 4; i++) tone(o, t + i * .2, { type: 'square', f: i % 2 ? 660 : 880, dur: .19, hold: .14, vol: .13, lp: 2400 }); return .85; },
    hatch: (o, t) => {
      for (let i = 0; i < 3; i++) noise(o, t + i * .11 + Math.random() * .03, { f: 2600, q: 2, dur: .04, vol: .5 });
      tone(o, t + .38, { f: 1100, fpts: [[.06, 1700], [.12, 1400], [.2, 1900]], dur: .24, vol: .3 });
      return .65;
    },
    evolve: (o, t) => {
      tone(o, t, { type: 'triangle', f: 260, f2: 1300, slide: .8, dur: .85, hold: .6, a: .05, vol: .25, vib: .03, vibRate: 9 });
      [784, 988, 1175, 1568, 1976].forEach((f, i) => tone(o, t + .15 + i * .1, { f, dur: .3, vol: .12 }));
      tone(o, t + .85, { f: 1568, dur: .8, vol: .25 }); tone(o, t + .85, { f: 2349, dur: .6, vol: .12 });
      return 1.7;
    },
    baby: (o, t) => { tone(o, t, { f: 900, fpts: [[.08, 1350], [.22, 1000]], dur: .26, a: .02, vol: .3, vib: .02, vibRate: 12, vibDelay: .05 }); return .3; },
    sick: (o, t) => { tone(o, t, { type: 'triangle', f: 420, f2: 190, dur: .6, hold: .3, a: .03, vol: .3, vib: .05, vibRate: 6, vibDelay: .05 }); return .65; },
    heal: (o, t) => { notes(o, t, 'sine', [784, 988, 1175, 1568], .08, .4, .22); noise(o, t + .1, { type: 'highpass', f: 7000, dur: .35, vol: .06, a: .1 }); return .75; },
    crate: (o, t) => {
      for (let i = 0; i < 2; i++) { noise(o, t + i * .13, { f: 320, q: 1.5, dur: .1, vol: .5 }); tone(o, t + i * .13, { type: 'triangle', f: 190, f2: 120, dur: .12, vol: .45 }); }
      tone(o, t + .3, { type: 'sawtooth', f: 300, fpts: [[.15, 420], [.3, 340]], dur: .3, vol: .06, bp: 800, q: 4 });
      return .62;
    },
    chomp: (o, t) => {
      for (let i = 0; i < 2; i++) { noise(o, t + i * .14, { f: 900, q: 1, dur: .07, vol: .45 }); tone(o, t + i * .14, { f: 220, f2: 100, dur: .07, vol: .4 }); }
      return .25;
    },
    sweep: (o, t) => { for (let i = 0; i < 2; i++) noise(o, t + i * .22, { f: 3200, f2: 1500, q: 1.5, dur: .2, a: .08, vol: .3 }); return .45; },
    flush: (o, t) => {
      noise(o, t, { type: 'lowpass', f: 1500, f2: 250, dur: 1, a: .15, hold: .3, vol: .4 });
      for (let i = 0; i < 4; i++) tone(o, t + .25 + i * .14 + Math.random() * .05, { f: 300 + Math.random() * 150, f2: 650 + Math.random() * 200, dur: .07, vol: .12 });
      return 1.05;
    },
    cheer: (o, t) => {
      noise(o, t, { f: 1300, q: .6, dur: 1.1, a: .15, hold: .4, vol: .3, am: [7, .4] });
      for (let i = 0; i < 5; i++) { const f = 450 + Math.random() * 350; tone(o, t + .05 + Math.random() * .4, { type: 'triangle', f, f2: f * 1.5, slide: .3, dur: .45, a: .05, vol: .07, vib: .02 }); }
      return 1.15;
    },
    boo: (o, t) => {
      for (const f of [175, 150, 128]) tone(o, t + Math.random() * .08, { type: 'sawtooth', f, f2: f * .85, dur: .75, a: .08, hold: .3, vol: .1, lp: 650, vib: .02, vibRate: 4 });
      return .85;
    },
    /* weather (weather.js) */
    thunder: (o, t) => {   // far away: a soft rolling rumble, never a crack
      noise(o, t, { type: 'lowpass', f: 420, f2: 70, dur: 2.6, a: .25, hold: .5, vol: .5, am: [5 + Math.random() * 4, .5] });
      noise(o, t + .5 + Math.random() * .4, { type: 'lowpass', f: 260, f2: 60, dur: 2, a: .3, hold: .3, vol: .32, am: [3.5, .6] });
      tone(o, t, { f: 62, f2: 38, dur: 2.2, a: .2, hold: .4, vol: .3 });
      return 3.1;
    },
    gust: (o, t) => { noise(o, t, { f: 420, f2: 760, q: 1.6, dur: 1.9, a: .8, hold: .2, vol: .22 }); return 2; },
    birdsong: (o, t) => {
      birdTrill(t, o);
      if (Math.random() < .6) birdTrill(t + .35 + Math.random() * .5, o);
      if (Math.random() < .3) tone(o, t + 1.1, { f: 3100, fpts: [[.07, 2500], [.16, 3300]], dur: .2, a: .01, vol: .04 });
      return 1.5;
    },
    /* animal calls */
    roar: (o, t) => {
      noise(o, t, { type: 'lowpass', f: 1100, f2: 280, dur: 1.1, a: .12, hold: .3, vol: .55, am: [28, .5] });
      tone(o, t, { type: 'sawtooth', f: 105, fpts: [[.2, 135], [1, 75]], dur: 1.05, a: .1, hold: .3, vol: .45, lp: 700, am: [31, .6] });
      return 1.15;
    },
    growl: (o, t) => {
      tone(o, t, { type: 'sawtooth', f: 85, fpts: [[.3, 95], [.7, 78]], dur: .7, a: .06, hold: .3, vol: .45, lp: 450, am: [24, .7] });
      noise(o, t, { type: 'lowpass', f: 500, dur: .6, a: .05, vol: .25, am: [24, .6] });
      return .75;
    },
    trumpet: (o, t) => {
      tone(o, t, { type: 'sawtooth', f: 420, fpts: [[.12, 720], [.6, 640], [.85, 470]], dur: .9, a: .04, hold: .5, vol: .25, bp: 1000, q: 1.6, vib: .025, vibRate: 7, vibDelay: .1 });
      tone(o, t, { type: 'square', f: 840, fpts: [[.12, 1440], [.6, 1280], [.85, 940]], dur: .85, a: .04, hold: .45, vol: .05, lp: 2500 });
      noise(o, t, { type: 'highpass', f: 2500, dur: .5, a: .05, vol: .08 });
      return .95;
    },
    honk: (o, t) => { for (let i = 0; i < 2; i++) tone(o, t + i * .28, { type: 'square', f: 340, f2: 300, dur: .22, hold: .1, a: .01, vol: .14, lp: 1300, q: 3 }); return .55; },
    chirp: (o, t) => { for (let i = 0; i < 3; i++) tone(o, t + i * .08, { f: 2600 + i * 200, f2: 3600, dur: .06, vol: .22 }); return .3; },
    squeak: (o, t) => { tone(o, t, { f: 1500, fpts: [[.05, 2300], [.12, 1700]], dur: .13, vol: .25 }); return .16; },
    hiss: (o, t) => { noise(o, t, { type: 'highpass', f: 3500, dur: .65, a: .06, hold: .3, vol: .3 }); return .7; },
    grunt: (o, t) => {
      tone(o, t, { type: 'sawtooth', f: 115, f2: 80, dur: .22, a: .02, vol: .4, lp: 420, am: [35, .5] });
      noise(o, t, { type: 'lowpass', f: 350, dur: .18, vol: .25 });
      return .25;
    },
    bellow: (o, t) => {
      tone(o, t, { type: 'sawtooth', f: 140, fpts: [[.3, 165], [1, 110]], dur: 1.05, a: .1, hold: .5, vol: .3, lp: 750, vib: .015, vibRate: 5 });
      tone(o, t, { f: 70, fpts: [[.3, 82], [1, 55]], dur: 1, a: .1, hold: .5, vol: .35 });
      return 1.1;
    },
    screech: (o, t) => {
      tone(o, t, { type: 'sawtooth', f: 1900, fpts: [[.1, 2300], [.5, 1300]], dur: .55, a: .02, vol: .14, bp: 2200, q: 3, am: [45, .6] });
      noise(o, t, { type: 'highpass', f: 3000, dur: .4, vol: .12 });
      return .6;
    },
    hoot: (o, t) => {
      tone(o, t, { f: 430, f2: 390, dur: .22, a: .04, vol: .35 });
      tone(o, t + .32, { f: 430, fpts: [[.1, 410], [.38, 370]], dur: .4, a: .04, hold: .15, vol: .35 });
      return .75;
    },
    howl: (o, t) => {
      tone(o, t, { type: 'triangle', f: 380, fpts: [[.35, 720], [.9, 680], [1.3, 520]], dur: 1.35, a: .15, hold: .7, vol: .3, vib: .015, vibRate: 5, vibDelay: .4 });
      tone(o, t, { f: 760, fpts: [[.35, 1440], [.9, 1360], [1.3, 1040]], dur: 1.3, a: .15, hold: .7, vol: .04 });
      return 1.4;
    },
  };

  /* ---------- playing effects: spatial fade, rate limit, voice cap ---------- */
  const lastAt = {}, recent = [];
  let voices = 0;
  const MAX_VOICES = 12;
  function sfx(name, opts) {
    if (!audio.sfxOn || !live()) return;
    const fn = SFX[name] || SFX.click;
    const quiet = !SFX[name];
    const now = performance.now();
    if (lastAt[name] && now - lastAt[name] < 80) return;
    const world = !!(opts && opts.x != null && opts.z != null);
    while (recent.length && now - recent[0] > 1000) recent.shift();
    if (recent.length >= (world ? 6 : 12)) return;
    if (voices >= MAX_VOICES) return;
    let vol = quiet ? .5 : 1, pan = 0;
    if (opts && opts.vol > 0) vol *= Math.min(2, opts.vol);
    if (world) {
      const C = CC.cam; if (!C) return;
      const dx = opts.x - C.tx, dz = opts.z - C.tz, d = Math.sqrt(dx * dx + dz * dz), R = 45;
      if (d > R) return;
      const zoom = CC.clamp(1.3 - (C.dist - 7) / 70, .35, 1.3);
      vol *= zoom * Math.pow(1 - d / R, 1.6);
      if (vol < .03) return;
      pan = CC.clamp((dx * Math.cos(C.yaw) - dz * Math.sin(C.yaw)) / (C.dist * .5 + 6), -.7, .7);
    }
    lastAt[name] = now; recent.push(now);
    try {
      const t = ctx.currentTime + .01, g = ctx.createGain(); g.gain.value = vol;
      let p = null;
      if (pan && ctx.createStereoPanner) { p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(sfxBus); } else g.connect(sfxBus);
      const len = fn(g, t) || .3;
      voices++;
      setTimeout(() => { voices--; g.disconnect(); if (p) p.disconnect(); }, (len + .2) * 1000);
    } catch (e) { /* never let sound break the game */ }
  }

  /* ---------- weather ambience: two soft loops made from the shared noise ----------
     ambience(rain, wind): levels 0–1. Built the first time it is needed, faded smoothly, and taken apart again
     a few seconds after both reach zero so nothing runs in the background on a clear day. */
  const ambWant = { rain: 0, wind: 0 };
  let amb = null, ambOff = null;
  function ambBuild() {
    const t = ctx.currentTime, a = { rain: -1, wind: -1, nodes: [], srcs: [] };
    const mk = (kind, f, q) => { const n = ctx.createBiquadFilter(); n.type = kind; n.frequency.value = f; if (q) n.Q.value = q; a.nodes.push(n); return n; };
    const gain = v => { const n = ctx.createGain(); n.gain.value = v; a.nodes.push(n); return n; };
    const src = off => { const n = ctx.createBufferSource(); n.buffer = noiseBuf; n.loop = true; n.start(t, off); a.srcs.push(n); a.nodes.push(n); return n; };
    const lfo = (rate, depth, param) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = rate; g.gain.value = depth; o.connect(g); g.connect(param); o.start(t); a.srcs.push(o); a.nodes.push(o, g); };
    // rain: a bright hiss plus a little low patter
    a.rainG = gain(0);
    const r1 = src(.11), hp = mk('highpass', 1400), lp = mk('lowpass', 7500); r1.connect(hp); hp.connect(lp); lp.connect(a.rainG);
    const bp = mk('bandpass', 520, .6), low = gain(.45); r1.connect(bp); bp.connect(low); low.connect(a.rainG);
    lfo(.23, .12, low.gain);
    // wind: a narrow band of noise that slowly rises and falls
    a.windG = gain(0);
    const w1 = src(.47), wb = mk('bandpass', 420, 1.5), swell = gain(.7); w1.connect(wb); wb.connect(swell); swell.connect(a.windG);
    lfo(.11, 170, wb.frequency); lfo(.07, .3, swell.gain);
    a.rainG.connect(sfxBus); a.windG.connect(sfxBus);
    return a;
  }
  function ambKill() {
    ambOff = null; const a = amb; amb = null; if (!a) return;
    for (const n of a.srcs) { try { n.stop(); } catch (e) { /* ignore */ } }
    for (const n of a.nodes) { try { n.disconnect(); } catch (e) { /* ignore */ } }
  }
  function ambience(rain, wind) {
    ambWant.rain = CC.clamp(+rain || 0, 0, 1); ambWant.wind = CC.clamp(+wind || 0, 0, 1);
    if (!live()) return;
    const r = audio.sfxOn ? ambWant.rain : 0, w = audio.sfxOn ? ambWant.wind : 0;
    try {
      if (!amb) { if (r <= 0 && w <= 0) return; amb = ambBuild(); }
      const t = ctx.currentTime;
      if (r !== amb.rain) { amb.rain = r; amb.rainG.gain.setTargetAtTime(r * .2, t, .9); }
      if (w !== amb.wind) { amb.wind = w; amb.windG.gain.setTargetAtTime(w * .26, t, 1.2); }
      if (r <= 0 && w <= 0) { if (!ambOff) ambOff = setTimeout(ambKill, 6000); }
      else if (ambOff) { clearTimeout(ambOff); ambOff = null; }
    } catch (e) { /* never let sound break the game */ }
  }

  /* ================= music ================= */
  /* Instruments: (t, midi, durSec, vel, dest) */
  const INST = {
    flute(t, m, d, v, o) {
      const f = mtof(m);
      tone(o, t, { f, dur: d + .18, hold: Math.max(0, d - .08), a: .05, vol: v * .8, vib: .007, vibRate: 5.2, vibDelay: .18 });
      tone(o, t, { type: 'triangle', f, dur: d + .12, hold: Math.max(0, d - .1), a: .05, vol: v * .12 });
      noise(o, t, { f: f * 2, q: 6, dur: .14, a: .02, vol: v * .12 });
    },
    marimba(t, m, d, v, o) {
      const f = mtof(m);
      tone(o, t, { f, dur: .5, vol: v });
      tone(o, t, { f: f * 4, dur: .06, vol: v * .22 });
    },
    mallet(t, m, d, v, o) {   // soft wooden kalimba-ish tone
      const f = mtof(m);
      tone(o, t, { f, dur: .38, vol: v, a: .003 });
      tone(o, t, { type: 'triangle', f: f * 3.01, dur: .05, vol: v * .18 });
    },
    bell(t, m, d, v, o) {
      const f = mtof(m);
      tone(o, t, { f, dur: 1.4, vol: v * .8 });
      tone(o, t, { f: f * 2.76, dur: .45, vol: v * .22 });
      tone(o, t, { f: f * 5.4, dur: .16, vol: v * .08 });
    },
    ocarina(t, m, d, v, o) {
      const f = mtof(m);
      tone(o, t, { type: 'triangle', f, dur: d + .12, hold: Math.max(0, d - .06), a: .025, vol: v * .7, lp: f * 3, vib: .006, vibDelay: .2 });
      noise(o, t, { f: f * 2, q: 5, dur: .08, vol: v * .1 });
    },
    pluckbass(t, m, d, v, o) { tone(o, t, { type: 'triangle', f: mtof(m), dur: Math.min(.55, d + .1), vol: v, lp: 700 }); },
    /* v4 maps */
    steel(t, m, d, v, o) {    // steel pan: a round, sunny ring
      const f = mtof(m);
      tone(o, t, { f, dur: .75, vol: v * .8, a: .004 });
      tone(o, t, { f: f * 2, dur: .4, vol: v * .28, a: .004 });
      tone(o, t, { type: 'triangle', f: f * 3.02, dur: .1, vol: v * .1 });
    },
    glass(t, m, d, v, o) {    // glassy chime that echoes off the cave walls
      const f = mtof(m), echo = [1, .34, .13];
      for (let k = 0; k < 3; k++) {
        const tk = t + k * .31, vk = v * echo[k];
        tone(o, tk, { f, dur: 1.5, vol: vk * .7, a: .004 });
        tone(o, tk, { f: f * 2.01, dur: .7, vol: vk * .2 });
        if (k < 2) tone(o, tk, { f: f * 4.1, dur: .2, vol: vk * .07 });
      }
    },
    hollow(t, m, d, v, o) {   // a soft, wobbly "ooo": spooky but friendly
      const f = mtof(m);
      tone(o, t, { type: 'triangle', f, dur: d + .2, hold: Math.max(0, d - .1), a: .06, vol: v * .6, lp: f * 2.2, vib: .014, vibRate: 5, vibDelay: .1 });
      tone(o, t, { f: f * 2, dur: d + .15, hold: Math.max(0, d - .1), a: .08, vol: v * .12, vib: .014, vibRate: 5, vibDelay: .1 });
    },
    airy(t, m, d, v, o) {     // breathy pan flute
      const f = mtof(m);
      tone(o, t, { f, dur: d + .25, hold: Math.max(0, d - .1), a: .07, vol: v * .7, vib: .006, vibRate: 4.6, vibDelay: .25 });
      tone(o, t, { f: f * 2, dur: d + .1, hold: Math.max(0, d - .15), a: .07, vol: v * .07 });
      noise(o, t, { f: f * 2, q: 2.5, dur: Math.min(.5, d + .12), a: .04, vol: v * .2 });
    },
  };
  const DRUM = {
    low(t, v, o) { tone(o, t, { f: 120, f2: 55, slide: .18, dur: .32, vol: v }); noise(o, t, { type: 'lowpass', f: 500, dur: .04, vol: v * .3 }); },
    conga(t, v, o) { tone(o, t, { f: 240, f2: 185, slide: .1, dur: .22, vol: v * .55 }); noise(o, t, { f: 1400, q: 1.2, dur: .025, vol: v * .25 }); },
    slap(t, v, o) { noise(o, t, { f: 1900, q: 1.4, dur: .07, vol: v * .45 }); tone(o, t, { f: 330, dur: .05, vol: v * .2 }); },
    shaker(t, v, o) { noise(o, t, { type: 'highpass', f: 6500, dur: .055, a: .012, vol: v * .22 }); },
    wood(t, v, o) { tone(o, t, { f: 1050, f2: 820, dur: .06, vol: v * .35 }); },
    woodlo(t, v, o) { tone(o, t, { f: 620, f2: 500, dur: .08, vol: v * .4 }); },
    tom(t, v, o) { tone(o, t, { f: 95, f2: 48, slide: .3, dur: .5, vol: v }); noise(o, t, { type: 'lowpass', f: 300, dur: .08, vol: v * .35 }); },
    drip(t, v, o) { tone(o, t, { f: 880, f2: 1500, slide: .05, dur: .12, vol: v * .3 }); tone(o, t + .3, { f: 880, f2: 1500, slide: .05, dur: .12, vol: v * .09 }); },   // a water drop and its echo
  };
  function pad(t, midis, dur, vel, dest) {
    const f = ctx.createBiquadFilter(), g = ctx.createGain(); f.type = 'lowpass'; f.frequency.value = 1100;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + Math.min(1, dur * .4));
    g.gain.setValueAtTime(vel, t + dur * .75); g.gain.linearRampToValueAtTime(0, t + dur + .6);
    f.connect(g); g.connect(dest);
    const oscs = midis.map((m, i) => {
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = mtof(m); o.detune.value = i % 2 ? 7 : -7;
      o.connect(f); o.start(t); o.stop(t + dur + .7); return o;
    });
    oscs[oscs.length - 1].onended = () => { oscs.forEach(o => o.disconnect()); f.disconnect(); g.disconnect(); };
  }
  function frogCroak(t, dest) {   // a friendly two-note "rib-bit"
    const f = 150 + Math.random() * 50;
    tone(dest, t, { type: 'square', f, f2: f * 1.25, dur: .1, a: .01, vol: .035, lp: 900, am: [38, .8] });
    tone(dest, t + .14, { type: 'square', f: f * 1.3, f2: f * 1.7, dur: .13, a: .01, vol: .04, lp: 1000, am: [38, .8] });
  }
  function birdTrill(t, dest) {
    const base = 2400 + Math.random() * 900, n = 4 + (Math.random() * 5 | 0), pts = [];
    for (let i = 1; i <= n * 2; i++) pts.push([i * .035, base * (i % 2 ? 1.22 : 1)]);
    tone(dest, t, { f: base, fpts: pts, dur: n * .07 + .03, a: .01, hold: n * .06, vol: .05 });
  }

  /* Scales and tunes.
     Melody strings: 16 steps per bar. Characters are scale degrees ('0' = tonic, '7' = octave up,
     'a'–'e' = 10–14, 'P'–'V' = -7…-1), '-' holds the previous note, '.' is a rest.
     ch = chord root degree per bar (triads built on the scale). comp/bass patterns: '0'–'3' = chord tone
     (root, third, fifth, octave), 'x' = whole chord, '.' = rest. Drum patterns: 'x' accent, 'o' soft. */
  const MAJOR = [0, 2, 4, 5, 7, 9, 11], DORIAN = [0, 2, 3, 5, 7, 9, 10], PHRYGIAN = [0, 1, 3, 5, 7, 8, 10];
  const LYDIAN = [0, 2, 4, 6, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 10];
  const TUNES = {
    savanna: {   // "Savanna Springs": sunny safari, marimba + hand drums + flute
      bpm: 100, root: 55, scale: MAJOR, swing: .12, mel: 12,
      lead: 'flute', alt: 'marimba', comp: 'marimba', bass: 'pluckbass',
      vol: { lead: .42, alt: .34, comp: .2, bass: .42, drums: .5 },
      compPat: '0..2..1.0..2.3..', bassPat: '0.....2...0...2.',
      drums: { low: 'x.....x...x.....', conga: '...o......o.o...', slap: '....x.......x...', shaker: 'x.o.x.o.x.o.x.o.' },
      fill: { conga: '..o.o.o.xoxoxoxx', slap: '....x...........' },
      form: ['A', 'B', 'A', 'C'],
      sec: {
        A: { ch: [0, 3, 0, 4, 0, 3, 4, 0], mel: [
          '4-2-4-5-7---5-4-', '5-7-8-7-5---4---', '2-4-2-1-0---1-2-', '1---4---1-------',
          '4-2-4-5-7---9-7-', '8-7-5-7-8---7-5-', '4---5-4-1---2-1-', '0-------........'] },
        B: { ch: [5, 3, 0, 4, 5, 3, 1, 4], mel: [
          '7-7-9-7-5-------', '....4-5-7-5-4---', '4-7-9---7-4-2---', '1-------..4-5-7-',
          '9---7-5-7---5-4-', '5-4-2-4-5-------', '8-7-5---4-5-4-1-', '1-------........'] },
        C: { ch: [0, 3, 0, 4], mel: null },
      },
    },
    jungle: {   // mellow, wooden, lots of light percussion, birds
      bpm: 92, root: 50, scale: DORIAN, swing: .14, mel: 12,
      lead: 'mallet', alt: 'flute', comp: 'mallet', bass: 'pluckbass', pad: .05, birds: .45,
      vol: { lead: .42, alt: .3, comp: .17, bass: .4, drums: .45 },
      compPat: '0..1..2...2..1..', bassPat: '0.......2.....1.',
      drums: { wood: 'x..x..x...x.x...', low: 'x.......x.o.....', conga: '...o..o....o..o.', shaker: '.o.o.o.o.o.o.o.o', woodlo: '..........x.....' },
      fill: { conga: '...o..o.o.oooxox', woodlo: 'x...x...x.x.x...' },
      form: ['A', 'A', 'B', 'C'],
      sec: {
        A: { ch: [0, 3, 0, 6], mel: ['7---4-5-4---2---', '3---5-4-3---0---', '2-3-4---7-6-4---', '6-------4-------'] },
        B: { ch: [3, 0, 6, 4], mel: ['a---9-7-5---7---', '9---7---4-------', '8-7-6-4-6---7---', '4-------........'] },
        C: { ch: [0, 3, 0, 6], mel: null },
      },
    },
    frost: {   // slow, bells and celesta over airy pads
      bpm: 84, root: 57, scale: MAJOR, swing: 0, mel: 12,
      lead: 'bell', alt: 'flute', comp: 'bell', bass: 'pluckbass', pad: .09,
      vol: { lead: .38, alt: .28, comp: .1, bass: .32, drums: .35 },
      compPat: '0...2...1...2...', bassPat: '0.......2.......',
      drums: { low: 'x...............', shaker: '....o.......o...' },
      fill: { shaker: '....o...o.o.o.oo' },
      form: ['A', 'B', 'A', 'C'],
      sec: {
        A: { ch: [0, 5, 3, 4], mel: ['4---7---9-------', '7---5---4-------', '5---4---2---0---', '1-------........'] },
        B: { ch: [3, 4, 0, 4], mel: ['8---7---5---3---', '4---6---8-------', '9---7---4-------', '6-------........'] },
        C: { ch: [0, 5, 3, 4], mel: null },
      },
    },
    volcano: {   // tribal low drums, phrygian, still bouncy
      bpm: 104, root: 52, scale: PHRYGIAN, swing: .08, mel: 12,
      lead: 'ocarina', alt: 'marimba', comp: 'marimba', bass: 'pluckbass',
      vol: { lead: .4, alt: .32, comp: .16, bass: .45, drums: .55 },
      compPat: '0.0..0.0..0.2.1.', bassPat: '0..0..0.0..0..0.',
      drums: { low: 'x.......x.......', tom: '...x..x....x.x..', slap: '....x.......x...', shaker: 'o.o.o.o.o.o.o.o.' },
      fill: { tom: 'x.x.x.x.xxx.x.xx' },
      form: ['A', 'A', 'B', 'C'],
      sec: {
        A: { ch: [0, 1, 0, 6], mel: ['0-0-3-4---3-2-0-', '1---3-5-3---1---', '0-0-3-4-7---5-4-', '6---5-4-3---1---'] },
        B: { ch: [5, 6, 0, 1], mel: ['7---7-5-7-8-7---', '8---6-5-6-------', '7-5-4-3-4---2---', '1-------3---1---'] },
        C: { ch: [0, 1, 0, 6], mel: null },
      },
    },
    title: {   // short upbeat theme for the title screen
      bpm: 112, root: 60, scale: MAJOR, swing: .1, mel: 12,
      lead: 'flute', alt: 'marimba', comp: 'marimba', bass: 'pluckbass',
      vol: { lead: .42, alt: .34, comp: .2, bass: .42, drums: .5 },
      compPat: '0.2.1.2.0.2.3.2.', bassPat: '0...2...0...2.1.',
      drums: { low: 'x.....x.x.......', conga: '..o.....o.o...o.', slap: '....x.......x...', shaker: 'x.o.x.o.x.o.x.o.' },
      fill: { conga: 'o.o.o.o.xoxoxxxx' },
      form: ['A', 'B'],
      sec: {
        A: { ch: [0, 3, 4, 0], mel: ['0-2-4-7---4-7-9-', '8-7-5-3-5---7---', '4-4-6-4-8---7---', '7-------4-5-7---'] },
        B: { ch: [5, 3, 1, 4], mel: ['9-9-8-7-5---7---', 'a---9-8-7-------', '8-8-9-8-5-------', '4---6---8---b---'] },
      },
    },
    /* ---- v4 maps ---- */
    coast: {   // "Coral Coast": breezy island feel, steel pan over a lazy sway
      bpm: 96, root: 53, scale: MAJOR, swing: .16, mel: 12,
      lead: 'steel', alt: 'flute', comp: 'steel', bass: 'pluckbass', pad: .04,
      vol: { lead: .4, alt: .32, comp: .15, bass: .4, drums: .42 },
      compPat: '..0..2....1..2..', bassPat: '0.....2...0.....',
      drums: { low: 'x.........x.....', conga: '...o..o......o..', shaker: 'x.o.o.x.o.o.x.o.', wood: '....x.......x...' },
      fill: { conga: '..o.o.o.o.xoxox.' },
      form: ['A', 'B', 'A', 'C'],
      sec: {
        A: { ch: [0, 5, 3, 4], mel: ['4---2-4-7---4---', '5---4-2-0-------', '3-4-5---7-5-4---', '4-------..2-4-5-'] },
        B: { ch: [3, 0, 1, 4], mel: ['7---5-7-9---7---', '8-7-5---4-------', '5-4-5-7-8---5---', '4-------........'] },
        C: { ch: [0, 5, 3, 4], mel: null },
      },
    },
    cavern: {   // "Crystal Cavern": slow glassy chimes that echo, water drops, a soft glow underneath
      bpm: 72, root: 57, scale: LYDIAN, swing: 0, mel: 12,
      lead: 'glass', alt: 'bell', comp: 'bell', bass: 'pluckbass', pad: .09,
      vol: { lead: .34, alt: .3, comp: .09, bass: .28, drums: .4 },
      compPat: '0.......2.......', bassPat: '0...............',
      drums: { drip: '..........o.....', shaker: '....o...........' },
      fill: { drip: '....o.....x...o.' },
      form: ['A', 'B', 'A', 'C'],
      sec: {
        A: { ch: [0, 1, 0, 4], mel: ['4-------7---6---', '5-------3---1---', '2---4---7-------', '6-------4-------'] },
        B: { ch: [5, 1, 4, 0], mel: ['9-------7---5---', '8---5---3-------', '6---8---b-------', '9-------7-------'] },
        C: { ch: [0, 1, 0, 4], mel: null },
      },
    },
    marsh: {   // "Haunted Marsh": a slow tip-toe tune, spooky but friendly, with frogs joining in
      bpm: 78, root: 50, scale: MINOR, swing: .16, mel: 12,
      lead: 'hollow', alt: 'mallet', comp: 'mallet', bass: 'pluckbass', pad: .05, frogs: .35,
      vol: { lead: .4, alt: .34, comp: .16, bass: .38, drums: .4 },
      compPat: '....2...1...2...', bassPat: '0.......2...0...',
      drums: { woodlo: 'x.......x.......', wood: '....o.......o.o.', shaker: '..o...o...o...o.' },
      fill: { wood: '....o...o.o.x.x.', woodlo: 'x.......x...x...' },
      form: ['A', 'A', 'B', 'C'],
      sec: {
        A: { ch: [0, 3, 0, 4], mel: ['0---2-3-4---2---', '3---5-4-3---1---', '0---2-3-4---7---', '6---5-4-2-------'] },
        B: { ch: [5, 3, 6, 4], mel: ['7---5---7-8-7---', '5---3---5-------', '6---8---a-8-6---', '4-------........'] },
        C: { ch: [0, 3, 0, 4], mel: null },
      },
    },
    plateau: {   // "Sky Plateau": airy and wide open, a pan flute over long soft chords
      bpm: 90, root: 55, scale: MAJOR, swing: .06, mel: 12,
      lead: 'airy', alt: 'bell', comp: 'mallet', bass: 'pluckbass', pad: .08,
      vol: { lead: .42, alt: .3, comp: .14, bass: .36, drums: .36 },
      compPat: '0...2...3...2...', bassPat: '0.........2.....',
      drums: { low: 'x.........x.....', shaker: 'x.o.x.o.x.o.x.o.', conga: '......o.......o.' },
      fill: { conga: '......o...o.o.oo' },
      form: ['A', 'B', 'A', 'C'],
      sec: {
        A: { ch: [0, 3, 0, 4, 5, 3, 4, 0], mel: [
          '0---4---7-------', '8---7---5-------', '4---7---9---7---', '8-------6---4---',
          '9---7---5---7---', 'a---8---7---5---', '6---8---b---8---', '7-------........'] },
        B: { ch: [3, 0, 3, 4], mel: ['5-7-a---8---7---', '9---7---4-------', '5-7-a---c---a---', 'b-------8-------'] },
        C: { ch: [0, 3, 0, 4], mel: null },
      },
    },
  };
  TUNES.meadow = TUNES.savanna;
  const DEG = 'PQRSTUV0123456789abcde';
  const melCache = {};
  function parseMel(str) {
    if (melCache[str]) return melCache[str];
    const out = new Array(16).fill(null);
    for (let s = 0; s < 16; s++) {
      const k = DEG.indexOf(str[s]); if (k < 0) continue;
      let len = 1; while (s + len < 16 && str[s + len] === '-') len++;
      out[s] = { i: k - 7, len };
    }
    return (melCache[str] = out);
  }
  const degMidi = (tune, idx, base) => { const L = tune.scale.length, oct = Math.floor(idx / L); return base + oct * 12 + tune.scale[idx - oct * L]; };
  const CT = [0, 2, 4, 7];
  const RHYTHMS = ['x.x.x...x.x.x...', 'x..x..x.x.x.....', 'x.x.xx..x...x...', '..x.x.x...x.x.x.', 'x...x.x.x.x.x...'];
  /* Interlude: a gentle made-up marimba line from the chord (seeded so it differs each loop). */
  function improv(rng, chord) {
    const r = RHYTHMS[rng() * RHYTHMS.length | 0], out = new Array(16).fill(null);
    let cur = chord + 7;
    for (let s = 0; s < 16; s++) {
      if (r[s] !== 'x') continue;
      if (rng() < .6) { const c = chord + CT[rng() * 3 | 0] + (rng() < .5 ? 7 : 0); cur = c > 11 ? c - 7 : c < 2 ? c + 7 : c; }
      else cur = CC.clamp(cur + (rng() < .5 ? -1 : 1), 2, 11);
      out[s] = { i: cur, len: 1 };
    }
    return out;
  }

  /* ---------- sequencer ---------- */
  let want = 'title', song = null, timer = null;
  function resolve(id) {
    if (!id) return null;
    if (TUNES[id]) return id;
    const s = String(id).toLowerCase();
    if (/coast|coral|beach|sea|island|lagoon/.test(s)) return 'coast';
    if (/cavern|cave|crystal/.test(s)) return 'cavern';
    if (/marsh|bog|haunt|spook/.test(s)) return 'marsh';
    if (/plateau|sky|cliff|mesa/.test(s)) return 'plateau';
    if (/jungle|rain|swamp|forest|tropic/.test(s)) return 'jungle';
    if (/frost|snow|ice|tundra|arctic|alpine|winter|glacier/.test(s)) return 'frost';
    if (/volcan|lava|ash|ember|fire/.test(s)) return 'volcano';
    return 'savanna';
  }
  function music(id) {
    want = id === undefined ? 'savanna' : id;
    if (!ctx || !audio.musicOn) return;
    startSong(want);
  }
  function stopSong(fade = 1) {
    if (!song) return;
    const g = song.out, t = ctx.currentTime;
    try { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + fade); } catch (e) { /* ignore */ }
    setTimeout(() => g.disconnect(), (fade + 1.5) * 1000);
    song = null;
    if (timer) { clearInterval(timer); timer = null; }
  }
  function startSong(id) {
    const key = resolve(id);
    if (song && song.key === key) return;
    stopSong(1.2);
    if (!key || !ctx || !audio.musicOn) return;
    const tune = TUNES[key], out = ctx.createGain(), t = ctx.currentTime;
    out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(1, t + 1.5); out.connect(musicBus);
    song = { key, tune, out, fi: 0, bar: 0, step: 0, pass: 0, next: t + .15, night: false, rng: CC.rng(Date.now() & 0xffff), cur: null };
    timer = setInterval(pump, 80);
  }
  const isNight = () => { const p = S.park; if (!p) return false; const h = p.hour; return h >= 20 || h < 6; };
  function pump() {
    if (!song || !live()) return;
    const sg = song, tune = sg.tune, sd = 60 / tune.bpm / 4, now = ctx.currentTime;
    if (sg.next < now - .2) sg.next = now + .05;   // fell behind (tab was throttled): skip ahead
    try {
      while (sg.next < now + .3) {
        if (sg.step === 0) barStart(sg, sg.next, sd);
        playStep(sg, sg.step, sg.next, sd);
        sg.next += sd;
        if (++sg.step >= 16) {
          sg.step = 0;
          const sec = tune.sec[tune.form[sg.fi]];
          if (++sg.bar >= sec.ch.length) { sg.bar = 0; if (++sg.fi >= tune.form.length) { sg.fi = 0; sg.pass++; } }
        }
      }
    } catch (e) { console.error('[audio]', e); stopSong(.2); }
  }
  function barStart(sg, t, sd) {
    const tune = sg.tune, name = tune.form[sg.fi], sec = tune.sec[name], chord = sec.ch[sg.bar];
    const night = isNight();
    if (night !== sg.night) {
      sg.night = night;
      sg.out.gain.cancelScheduledValues(t); sg.out.gain.setValueAtTime(sg.out.gain.value, t); sg.out.gain.linearRampToValueAtTime(night ? .55 : 1, t + 2);
    }
    let mel = null, inst = tune.lead, vel = tune.vol.lead;
    if (sec.mel) {
      mel = parseMel(sec.mel[sg.bar]);
      if (sg.pass % 2 === 1 && name === 'A' && tune.alt) { inst = tune.alt; vel = tune.vol.alt; }   // the other instrument takes the tune
      if (night && name === 'B' && sg.pass % 2 === 0) mel = null;                                // sparser at night
    } else if (!night || sg.bar % 2 === 0) { mel = improv(sg.rng, chord); inst = tune.alt || tune.comp; vel = tune.vol.alt * .8; }
    const last = sg.bar === sec.ch.length - 1;
    sg.cur = {
      chord, mel, inst, vel, night, last,
      drop: !night && name === 'B' && sg.bar === 0 && sg.pass % 2 === 1,   // drums sit out a bar now and then
    };
    const barLen = sd * 16;
    if (tune.pad || night) {
      const base = tune.root, ch = [0, 2, 4].map(k => degMidi(tune, chord + k, base));
      pad(t, ch, barLen, (tune.pad || .04) * (night ? .8 : 1), sg.out);
    }
    if (tune.birds && Math.random() < tune.birds * (night ? .3 : 1)) birdTrill(t + (Math.random() * 14 | 0) * sd, sg.out);
    if (tune.frogs && Math.random() < tune.frogs * (night ? 1.4 : 1)) frogCroak(t + (2 + (Math.random() * 6 | 0) * 2) * sd, sg.out);
  }
  function playStep(sg, s, t, sd) {
    const tune = sg.tune, cur = sg.cur, v = tune.vol;
    const tt = t + (s % 2 ? tune.swing * sd : 0);
    // lead
    const n = cur.mel && cur.mel[s];
    if (n) INST[cur.inst](tt, degMidi(tune, n.i, tune.root + tune.mel), n.len * sd, cur.vel * (cur.night ? .75 : 1), sg.out);
    // comp
    const c = tune.compPat[s];
    if (c !== '.' && (!cur.night || s % 8 === 0)) {
      if (c === 'x') for (const k of [0, 2, 4]) INST[tune.comp](tt, degMidi(tune, cur.chord + k, tune.root), sd * 2, v.comp * .7, sg.out);
      else INST[tune.comp](tt, degMidi(tune, cur.chord + CT[+c], tune.root), sd * 2, v.comp, sg.out);
    }
    // bass
    const b = tune.bassPat[s];
    if (b !== '.' && (!cur.night || s === 0)) INST[tune.bass](tt, degMidi(tune, cur.chord + CT[+b] , tune.root - 12), sd * 3, v.bass * (cur.night ? .7 : 1), sg.out);
    // drums
    if (cur.night) { if (s === 0) DRUM.low(tt, v.drums * .35, sg.out); return; }
    const fill = cur.last && tune.fill;
    for (const k in tune.drums) {
      if (cur.drop && k !== 'shaker') continue;
      const pat = (fill && fill[k]) || tune.drums[k], ch = pat[s];
      if (ch === 'x' || ch === 'o') DRUM[k](tt, v.drums * (ch === 'x' ? 1 : .6), sg.out);
    }
    if (fill) for (const k in fill) if (!tune.drums[k]) { const ch = fill[k][s]; if (ch === 'x' || ch === 'o') DRUM[k](tt, v.drums * (ch === 'x' ? 1 : .6), sg.out); }
  }

  /* ---------- game hookups ---------- */
  CC.systems.push({
    name: 'audio',
    load(p) { music((CC.MAPS && CC.MAPS[p.map] && CC.MAPS[p.map].music) || p.map || 'savanna'); },
    unload() { music('title'); ambience(0, 0); },
  });
  if (CC.ui && CC.ui.addPauseButton) {
    CC.ui.addPauseButton({ id: 'au-music', label: () => 'Music: ' + (audio.musicOn ? 'on' : 'off'), fn: () => { unlock(); audio.setMusic(!audio.musicOn); } });
    CC.ui.addPauseButton({ id: 'au-sfx', label: () => 'Sound effects: ' + (audio.sfxOn ? 'on' : 'off'), fn: () => { unlock(); audio.setSfx(!audio.sfxOn); if (audio.sfxOn) sfx('select'); } });
  }
})();
