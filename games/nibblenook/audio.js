// Nibble Nook audio: everything synthesized with Web Audio (no files, no libraries).
// Exposes window.NNAudio (see BUILD_API.md, "audio.js").
//   NNAudio.unlock()                      call on a user gesture (iOS); safe to call often
//   NNAudio.setScene({part, weather, season, sea, river, indoors})   cheap every frame
//   NNAudio.sfx(name)                     one-shot effects
//   NNAudio.reel(on, tension0to1)         continuous reel ratchet + line strain
//   NNAudio.music(on) / NNAudio.sound(on) toggles (saved in localStorage 'nibblenook-audio')
//   NNAudio.state()                       -> {music, sound}
//   NNAudio.debug()                       -> scheduler counters (for testing)
// "The island sounds like where you are" (fourteenth pass): audio.js finds out where the player is by itself
// (window.NNX: G.px, G.pz, G.area, Wd.districtAt) a few times a second from its own tick, and blends
//   - ambience per place: quiet noise beds (BEDS) and now-and-then sounds (EV), cross-faded over 2 to 3 seconds;
//   - a musical colour per place (COLOURS): the same time-of-day loop, another lead / register / one added voice,
//     picked up at the next bar line.
// One table, PLACES, holds every district and room: a new place is one row there.
//   NNAudio.sfx('step' | 'zing' | 'musicbox' ...)   step reads the ground itself; NNAudio.musicbox === true
//   NNAudio.where()                       -> what is sounding now (place mix, beds, rates, colour, counters)
//   NNAudio.force(key | {key: weight} | null)   testing: pretend to be somewhere
//   NNAudio.render({place, part, weather, season, sec, music, sound, seed, walk})  testing: offline render -> levels
(function () {
  'use strict';

  // ---------------------------------------------------------------- prefs
  var STORE = 'nibblenook-audio';
  var prefs = { music: true, sound: true };
  try {
    var saved = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (saved && typeof saved.music === 'boolean') prefs.music = saved.music;
    if (saved && typeof saved.sound === 'boolean') prefs.sound = saved.sound;
  } catch (e) { /* private mode etc. */ }
  function savePrefs() {
    try { localStorage.setItem(STORE, JSON.stringify(prefs)); } catch (e) { /* ignore */ }
  }

  // ---------------------------------------------------------------- levels
  var MUSIC_LEVEL = 0.35;
  var SFX_LEVEL = 0.7;
  var AMB_OUT = 0.85, AMB_IN = 0.3;        // ambience outdoors / indoors
  var LOOK = 0.15;                          // scheduler lookahead (s)
  var TICK_MS = 25;
  var MAX_VOICES = 32;                      // buffer voices (music + sfx notes)
  var INST_SR = 24000;                      // instrument pre-render sample rate (warm, cheap)
  var FADE = 4;                             // mood crossfade seconds
  var PLACE_LEVEL = 0.8;                    // the bus every place bed and place sound goes through
  var XF_TAU = 0.85, XF_ROOM = 0.5;         // place cross-fade time constants (about 2.5 s and 1.5 s to settle)
  var POLL = 0.3;                           // seconds between looks at where the player is
  var PLACE_VOICES = 8;                     // sources of now-and-then place sounds alive at once (quietest is stolen)
  var INST_CAP = 110;                       // pre-rendered notes kept (least recently used go first)

  // ---------------------------------------------------------------- state
  var ctx = null;
  var bus = {};                             // graph nodes
  var noiseW = null, noiseB = null, clickBufs = [];
  var timer = null;
  var hidden = typeof document !== 'undefined' && !!document.hidden;
  var scene = { part: 'day', weather: 'sunny', season: 0, sea: 0, river: 0, indoors: false };
  var players = [];
  var curRoot = 60;
  var VC = { n: 0 };                        // live buffer voices (an object, so an offline test render keeps its own count)
  var simNow = null, instant = false;      // offline test render only
  var lastSfx = {};
  var stats = { notes: 0, ticks: 0, sfx: 0, ambEvents: 0, moods: 0, skipped: 0 };

  // ---------------------------------------------------------------- utils
  function mulberry(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  var rnd = mulberry((Date.now() ^ 0x5eed1e) >>> 0);
  function rr(a, b) { return a + (b - a) * rnd(); }
  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function num(v, d) { v = +v; return isFinite(v) ? v : d; }

  function seasonIndex(s) {
    if (typeof s === 'number' && isFinite(s)) return ((Math.floor(s) % 4) + 4) % 4;
    var k = String(s || '').toLowerCase();
    if (k.indexOf('sum') === 0) return 1;
    if (k.indexOf('aut') === 0 || k.indexOf('fall') === 0) return 2;
    if (k.indexOf('win') === 0) return 3;
    return 0;
  }
  function partName(p) {
    var k = String(p || '').toLowerCase();
    if (k === 'morning' || k === 'dawn') return 'morning';
    if (k === 'evening' || k === 'dusk') return 'evening';
    if (k === 'night') return 'night';
    return 'day';
  }

  function G(v) { var g = ctx.createGain(); g.gain.value = v; return g; }
  function F(type, freq, q) {
    var f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    if (q != null) f.Q.value = q;
    return f;
  }
  function panner(v) {
    if (ctx.createStereoPanner) { var p = ctx.createStereoPanner(); p.pan.value = v; return p; }
    return G(1);
  }
  function smooth(param, v, tau) {
    if (instant) { param.cancelScheduledValues(0); param.value = v; return; }
    var now = simNow != null ? simNow : ctx.currentTime;
    param.cancelScheduledValues(now);
    if (simNow == null) param.setValueAtTime(param.value, now);
    param.setTargetAtTime(v, now, tau);
  }

  // ---------------------------------------------------------------- buffers
  function makeNoise(seconds, brown) {
    var sr = ctx.sampleRate, n = Math.floor(sr * seconds), xf = Math.floor(sr * 0.25);
    var tmp = new Float32Array(n + xf), b = 0, i, peak = 0, mean = 0;
    for (i = 0; i < n + xf; i++) {
      var w = Math.random() * 2 - 1;
      if (brown) { b = (b + 0.02 * w) / 1.02; tmp[i] = b; } else tmp[i] = w;
      mean += tmp[i];
    }
    mean /= (n + xf);
    var buf = ctx.createBuffer(1, n, sr), d = buf.getChannelData(0);
    for (i = 0; i < n; i++) {
      var v = tmp[i] - mean;
      if (i < xf) { var k = i / xf; v = v * k + (tmp[n + i] - mean) * (1 - k); } // seamless loop
      d[i] = v;
      if (Math.abs(v) > peak) peak = Math.abs(v);
    }
    var g = 0.9 / (peak || 1);
    for (i = 0; i < n; i++) d[i] *= g;
    return buf;
  }

  function makeImpulse(sec) {
    var sr = ctx.sampleRate, n = Math.floor(sr * sec), pre = Math.floor(sr * 0.012);
    var buf = ctx.createBuffer(2, n, sr);
    for (var c = 0; c < 2; c++) {
      var d = buf.getChannelData(c), lp = 0;
      for (var i = 0; i < n; i++) {
        if (i < pre) { d[i] = 0; continue; }
        var t = (i - pre) / sr, x = t / sec;
        var k = 0.75 - 0.6 * x;                       // gets darker as it decays
        lp += k * ((Math.random() * 2 - 1) - lp);
        d[i] = lp * Math.exp(-t * 2.6) * (1 - x) * Math.min(1, t / 0.006);
      }
    }
    return buf;
  }

  // a few short ratchet clicks (damped noise + small resonance)
  function makeClicks() {
    var sr = ctx.sampleRate, out = [];
    for (var v = 0; v < 3; v++) {
      var n = Math.floor(sr * 0.018), buf = ctx.createBuffer(1, n, sr), d = buf.getChannelData(0);
      var f = 2600 + v * 450, lp = 0, peak = 0, i;
      for (i = 0; i < n; i++) {
        var t = i / sr;
        lp += 0.5 * ((Math.random() * 2 - 1) - lp);
        d[i] = (lp * 0.6 * Math.exp(-t / 0.0015) + 0.5 * Math.sin(2 * Math.PI * f * t) * Math.exp(-t / 0.003)) *
          Math.min(1, t / 0.0004);
        if (Math.abs(d[i]) > peak) peak = Math.abs(d[i]);
      }
      for (i = 0; i < n; i++) d[i] *= 0.6 / (peak || 1);
      d[n - 1] = 0;
      out.push(buf);
    }
    return out;
  }

  // ---- instrument notes, pre-rendered once per (instrument, pitch)
  var instCache = {};
  var instUse = {}, instN = 0, instClock = 0;
  var INST_DUR = { guitar: 2.0, uke: 1.3, kalimba: 1.8, marimba: 1.1, bass: 1.6, bell: 2.4,
    musicbox: 1.3, celesta: 1.3, reed: 1.15, glass: 2.6, drone: 4.4, mguitar: 1.0 };

  function ksPluck(d, f, sr, o) {
    var n = d.length, p = sr / f - 0.5, i;
    if (p < 2) p = 2;
    var L = Math.ceil(p) + 2, lp = 0, nz = new Float32Array(L), mean = 0;
    for (i = 0; i < L; i++) { lp += o.bright * ((rnd() * 2 - 1) - lp); nz[i] = lp; }
    var pd = Math.max(1, Math.round(p * o.pos));          // pluck position comb (softer tone)
    for (i = 0; i < L && i < n; i++) { d[i] = nz[i] - (i >= pd ? nz[i - pd] : 0); mean += d[i]; }
    mean /= L;
    for (i = 0; i < L && i < n; i++) d[i] -= mean;
    for (i = L; i < n; i++) {
      var x = i - p, i0 = Math.floor(x), fr = x - i0;
      var a = d[i0] * (1 - fr) + d[i0 + 1] * fr;
      var b = d[i0 - 1] * (1 - fr) + d[i0] * fr;
      d[i] = o.loss * 0.5 * (a + b);
    }
    for (i = 0; i < n; i++) {
      var t = i / sr;
      d[i] *= Math.exp(-t / o.tau) * Math.min(1, t / 0.0015);
    }
  }

  function additive(d, f, sr, parts, att) {
    var n = d.length, nyq = sr * 0.45;
    for (var p = 0; p < parts.length; p++) {
      var fr = f * parts[p][0], amp = parts[p][1], tau = parts[p][2];
      if (fr >= nyq) continue;
      var w = 2 * Math.PI * fr / sr;
      for (var i = 0; i < n; i++) d[i] += amp * Math.sin(w * i) * Math.exp(-i / (sr * tau));
    }
    for (var j = 0; j < n; j++) d[j] *= 1 - Math.exp(-j / (sr * att));
  }

  function finish(d, sr) {
    var n = d.length, i, x1 = 0, y1 = 0, R = 1 - (2 * Math.PI * 20 / sr), peak = 0;
    for (i = 0; i < n; i++) {                 // DC blocker
      var y = d[i] - x1 + R * y1; x1 = d[i]; y1 = y; d[i] = y;
    }
    var fade = Math.floor(sr * 0.06);
    for (i = 0; i < fade && i < n; i++) d[n - 1 - i] *= i / fade;
    for (i = 0; i < n; i++) if (Math.abs(d[i]) > peak) peak = Math.abs(d[i]);
    var g = 0.6 / (peak || 1);
    for (i = 0; i < n; i++) d[i] *= g;
  }

  function instBuf(kind, midi) {
    midi = Math.round(midi);
    var key = kind + midi;
    instUse[key] = ++instClock;
    if (instCache[key]) return instCache[key];
    var sr = INST_SR, f = mtof(midi), n = Math.floor(sr * (INST_DUR[kind] || 1.5));
    var d = new Float32Array(n);
    if (kind === 'guitar') ksPluck(d, f, sr, { bright: 0.45, loss: 0.9985, pos: 0.18, tau: 1.0 });
    else if (kind === 'uke') ksPluck(d, f, sr, { bright: 0.6, loss: 0.995, pos: 0.22, tau: 0.5 });
    else if (kind === 'bass') additive(d, f, sr, [[1, 1, 0.6], [2, 0.22, 0.25], [3, 0.07, 0.12]], 0.006);
    else if (kind === 'kalimba') additive(d, f, sr, [[1, 1, 0.9], [5.4, 0.16, 0.05], [8.9, 0.05, 0.02]], 0.002);
    else if (kind === 'marimba') additive(d, f, sr, [[1, 1, 0.42], [4, 0.26, 0.09], [9.9, 0.05, 0.025]], 0.0015);
    else if (kind === 'musicbox') additive(d, f, sr, [[1, 1, 0.55], [2, 0.12, 0.3], [3.01, 0.22, 0.18], [5.9, 0.12, 0.07], [8.2, 0.05, 0.04]], 0.001);
    else if (kind === 'celesta') additive(d, f, sr, [[1, 1, 0.6], [2, 0.3, 0.35], [4, 0.12, 0.12], [6.3, 0.03, 0.05]], 0.003);
    else if (kind === 'reed') additive(d, f, sr, [[1, 1, 0.7], [1.006, 0.55, 0.7], [2, 0.5, 0.6], [3, 0.34, 0.55], [4, 0.16, 0.45], [5, 0.1, 0.4], [6, 0.04, 0.3]], 0.05);
    else if (kind === 'glass') additive(d, f, sr, [[1, 1, 1.1], [1.004, 0.6, 1.1], [2, 0.25, 0.7], [3, 0.06, 0.4]], 0.3);
    else if (kind === 'drone') additive(d, f, sr, [[1, 1, 2.2], [1.5, 0.35, 2.0], [2, 0.3, 1.6], [2.005, 0.2, 1.6], [3, 0.05, 1.0]], 0.7);
    else if (kind === 'mguitar') ksPluck(d, f, sr, { bright: 0.22, loss: 0.992, pos: 0.3, tau: 0.45 });
    else additive(d, f, sr, [[1, 1, 1.4], [2.76, 0.4, 0.5], [5.4, 0.2, 0.22], [8.93, 0.08, 0.1]], 0.002); // bell
    finish(d, sr);
    var buf = ctx.createBuffer(1, n, sr);
    buf.getChannelData(0).set(d);
    instCache[key] = buf;
    if (++instN > INST_CAP) {                 // forget the notes played longest ago (a playing note keeps its own buffer)
      var ks = Object.keys(instCache).sort(function (a, b) { return instUse[a] - instUse[b]; });
      for (var q = 0; q < 12 && q < ks.length; q++) { delete instCache[ks[q]]; delete instUse[ks[q]]; instN--; }
    }
    return buf;
  }

  function playBuf(buf, t, gain, dest, rate, important) {
    var vc = VC;
    if ((vc.n >= MAX_VOICES && !important) || vc.n >= MAX_VOICES + 10) { stats.skipped++; return null; }
    var s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = buf;
    if (rate) s.playbackRate.value = rate;
    g.gain.value = gain;
    s.connect(g); g.connect(dest);
    vc.n++;
    s.onended = function () { vc.n--; s.disconnect(); g.disconnect(); };
    s.start(Math.max(t, ctx.currentTime));
    return s;
  }

  // ---------------------------------------------------------------- graph
  function build(off) {
    if (off) ctx = off;
    else {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      try { ctx = new AC(); } catch (e) { ctx = null; return false; }
    }

    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.knee.value = 12; comp.ratio.value = 3;
    comp.attack.value = 0.01; comp.release.value = 0.25;
    var master = G(0.9);
    comp.connect(master); master.connect(ctx.destination);

    var verb = ctx.createConvolver();
    verb.buffer = makeImpulse(1.9);
    verb.connect(comp);

    bus.music = G(0); bus.music.connect(comp);
    var mSend = G(0.32); bus.music.connect(mSend); mSend.connect(verb);

    bus.sfx = G(prefs.sound ? SFX_LEVEL : 0); bus.sfx.connect(comp);
    var sSend = G(0.16); bus.sfx.connect(sSend); sSend.connect(verb);

    bus.ambIn = G(1);
    bus.ambLP = F('lowpass', 16000, 0.5);
    bus.amb = G(0);
    bus.ambIn.connect(bus.ambLP); bus.ambLP.connect(bus.amb); bus.amb.connect(comp);

    noiseW = makeNoise(3, false);
    noiseB = makeNoise(4, true);
    clickBufs = makeClicks();

    var srcW = ctx.createBufferSource(); srcW.buffer = noiseW; srcW.loop = true;
    var srcB = ctx.createBufferSource(); srcB.buffer = noiseB; srcB.loop = true;

    // sea: brown + a little white, lowpass swept by wave swells
    var seaMix = G(1), seaHiss = G(0.12);
    bus.seaFilt = F('lowpass', 500, 0.3);
    bus.seaEnv = G(0.22);
    bus.seaLvl = G(0);
    srcB.connect(seaMix); srcW.connect(seaHiss); seaHiss.connect(seaMix);
    seaMix.connect(bus.seaFilt); bus.seaFilt.connect(bus.seaEnv); bus.seaEnv.connect(bus.seaLvl); bus.seaLvl.connect(bus.ambIn);

    // river: two wandering bandpasses on white noise
    bus.riv1 = F('bandpass', 900, 1.5); bus.riv2 = F('bandpass', 1800, 1.5);
    bus.rivLvl = G(0);
    srcW.connect(bus.riv1); srcW.connect(bus.riv2);
    var rivLP = F('lowpass', 3500, 0.5);
    bus.riv1.connect(rivLP); bus.riv2.connect(rivLP); rivLP.connect(bus.rivLvl); bus.rivLvl.connect(bus.ambIn);

    // rain hiss
    var rHP = F('highpass', 900, 0.5), rLP = F('lowpass', 6000, 0.5);
    bus.rainLvl = G(0);
    srcW.connect(rHP); rHP.connect(rLP); rLP.connect(bus.rainLvl); bus.rainLvl.connect(bus.ambIn);

    // wind
    bus.windFilt = F('bandpass', 420, 0.8);
    bus.windEnv = G(0.7);
    bus.windLvl = G(0);
    srcB.connect(bus.windFilt); bus.windFilt.connect(bus.windEnv); bus.windEnv.connect(bus.windLvl); bus.windLvl.connect(bus.ambIn);

    bus.comp = comp; bus.verb = verb; bus.srcW = srcW; bus.srcB = srcB;
    buildPlace();

    srcW.start(0); srcB.start(0, 1.3);

    bus.seaEnv.gain.setValueAtTime(0.22, ctx.currentTime);
    bus.seaFilt.frequency.setValueAtTime(500, ctx.currentTime);
    amb.seaNext = ctx.currentTime + 0.1;
    amb.birdNext = ctx.currentTime + rr(1, 4);
    amb.cricketNext = ctx.currentTime + rr(0.5, 2);
    amb.thunderNext = ctx.currentTime + rr(6, 15);
    amb.last = ctx.currentTime;
    return true;
  }

  // ---------------------------------------------------------------- music
  var MAJ = [0, 2, 4, 5, 7, 9, 11];
  function degSemi(d) { var o = Math.floor(d / 7); return MAJ[((d % 7) + 7) % 7] + 12 * o; }
  function chordOf(deg) {
    var c = [degSemi(deg), degSemi(deg + 2), degSemi(deg + 4)];
    if (c[0] > 7) { c[0] -= 12; c[1] -= 12; c[2] -= 12; }   // keep chords near the key root
    return c;
  }
  var PENTA = [];
  (function () { var p = [0, 2, 4, 7, 9]; for (var o = 0; o < 3; o++) for (var i = 0; i < 5; i++) PENTA.push(p[i] + 12 * o); })();

  // Original progressions (scale degrees, 0 = I). One chord per bar.
  var MOODS = {
    morning: { bpm: 92, beats: 4, root: 55, lead: 'kalimba', comp: 'uke', style: 'roll', bassP: 0.55,
      dens: 0.42, rest: 0.2, home: 0, leadG: 0.2, compG: 0.085, bassG: 0.22, swing: 0.04,
      prog: [[0, 3, 5, 4], [0, 2, 3, 4], [3, 0, 1, 4], [0, 4, 3, 0], [0, 5, 3, 4]] },
    day: { bpm: 104, beats: 4, root: 53, lead: 'marimba', comp: 'guitar', style: 'strum', bassP: 0.85,
      dens: 0.5, rest: 0.14, home: 0, leadG: 0.2, compG: 0.07, bassG: 0.26, swing: 0.1,
      prog: [[0, 4, 5, 3], [0, 3, 0, 4], [5, 3, 0, 4], [0, 1, 3, 4], [3, 4, 2, 5]] },
    evening: { bpm: 80, beats: 3, root: 51, lead: 'guitar', comp: 'guitar', style: 'waltz', bassP: 0.7,
      dens: 0.38, rest: 0.24, home: 0, leadG: 0.22, compG: 0.07, bassG: 0.22, swing: 0.06,
      prog: [[0, 5, 1, 4], [3, 2, 1, 4], [0, 3, 5, 4], [5, 1, 4, 0], [0, 2, 3, 3]] },
    night: { bpm: 64, beats: 4, root: 50, lead: 'kalimba', comp: 'guitar', style: 'sparse', bassP: 0.35,
      dens: 0.2, rest: 0.4, home: 5, leadG: 0.16, compG: 0.075, bassG: 0.18, swing: 0,
      prog: [[5, 3, 0, 4], [5, 1, 3, 4], [5, 5, 3, 4], [3, 0, 5, 4]] }
  };
  var SEASON_SHIFT = [0, 2, -1, -3];

  function moodFor(part, season) {
    var b = MOODS[part] || MOODS.day, m = {};
    for (var k in b) m[k] = b[k];
    m.root = b.root + SEASON_SHIFT[season];
    if (season === 1 && part !== 'night') { m.comp = 'uke'; m.dens *= 1.05; }        // summer: brighter strums
    if (season === 2 && (part === 'morning' || part === 'day')) m.lead = 'guitar';    // autumn: woodier
    if (season === 3) { m.lead = 'kalimba'; m.bpm *= 0.94; m.dens *= 0.85; m.rest += 0.06; } // winter: hushed bells
    return m;
  }

  function makeMotif(r, m, steps, idx0, bars) {
    var arr = [], idx = idx0, last = -9;
    var MOVES = [-2, -1, -1, 0, 1, 1, 2];
    for (var b = 0; b < bars; b++) {
      for (var s = 0; s < steps; s++) {
        var pos = b * steps + s;
        var p = m.dens * (s === 0 ? 1.4 : s % 2 === 0 ? 1.0 : 0.5);
        if (pos - last === 1) p *= 0.55;
        if (r() < p) {
          var d = MOVES[Math.floor(r() * MOVES.length)];
          if (d === 0 && r() < 0.5) d = r() < 0.5 ? -1 : 1;
          idx += d;
          if (Math.abs(idx - idx0) > 4) idx += idx > idx0 ? -1 : 1;
          idx = clamp(idx, 2, 12);
          arr.push({ i: idx, v: 0.72 + 0.28 * r(), strong: s % 2 === 0 });
          last = pos;
        } else arr.push(null);
      }
    }
    return arr;
  }

  function Player(part, season, t0, fadeIn) {
    this.part = part;
    this.m = moodFor(part, season);
    this.steps = this.m.beats * 2;
    this.stepDur = 60 / this.m.bpm / 2;
    var seed = fixSeed != null ? fixSeed : ((Date.now() / 1000) | 0) * 31 + part.length * 977 + season * 131;
    this.rng = mulberry(seed);
    this.crng = mulberry(seed ^ 0x51ce);                   // the place colour draws its own numbers, so the tune itself never changes
    this.col = NOCOL;
    this.out = G(0);
    this.out.connect(bus.music);
    var now = ctx.currentTime;
    this.out.gain.setValueAtTime(0, now);
    this.out.gain.linearRampToValueAtTime(1, now + fadeIn);
    this.lead = panner(0.22); this.lead.connect(this.out);
    this.comp = panner(-0.25); this.comp.connect(this.out);
    this.bassCh = G(1); this.bassCh.connect(this.out);
    this.next = t0;
    this.step = 0;
    this.secBar = 0;
    this.secLen = 0;
    this.first = true;
    this.stopAt = 0;
    curRoot = this.m.root;
    stats.moods++;
  }

  Player.prototype.newSection = function () {
    var r = this.rng, m = this.m;
    this.secBar = 0;
    if (this.first) { this.first = false; this.breath = true; this.secLen = 2; return; }
    if (r() < m.rest) { this.breath = true; this.secLen = r() < 0.5 ? 2 : 4; return; }
    this.breath = false;
    this.secLen = 8;
    this.prog = m.prog[Math.floor(r() * m.prog.length)];
    var idx0 = 5 + Math.floor(r() * 3);
    this.motif = makeMotif(r, m, this.steps, idx0, 2);
    var tail = idx0;
    for (var i = this.motif.length - 1; i >= 0; i--) if (this.motif[i]) { tail = this.motif[i].i; break; }
    this.motifB = makeMotif(r, m, this.steps, tail, 1);
    this.restPhrase = r() < 0.3 ? (r() < 0.6 ? 0 : 1) : -1;   // let the melody sit out a phrase
    this.shift = r() < 0.5 ? 0 : (r() < 0.5 ? 1 : -1);
  };

  Player.prototype.note = function (kind, midi, t, g, ch, prio) {
    while (midi < 31) midi += 12;
    while (midi > 104) midi -= 12;
    if (playBuf(instBuf(kind, midi), t, g, ch, 0, !!prio)) stats.notes++;
  };

  Player.prototype.doStep = function (t) {
    var m = this.m, r = this.rng, s = this.step, steps = this.steps, root = m.root;
    t += (r() - 0.5) * 0.012;                                // gentle humanize
    if (s === 0) {
      if (this.secBar >= this.secLen) this.newSection();
      this.chord = chordOf(this.breath ? m.home : this.prog[this.secBar % 4]);
      this.col = COLOURS[place.colour] || NOCOL;             // the place's colour changes only here, on a bar line
    }
    var c = this.chord, col = this.col, cr = this.crng, cp;

    if (this.breath) {                                       // near-silence: a soft note now and then
      if (s === 0 && r() < 0.6) this.note(m.comp, root + (r() < 0.5 ? c[0] : c[2]), t, m.compG * 0.8, this.comp);
      else if (s === steps - 2 && r() < 0.22) this.note('kalimba', root + 12 + c[1 + Math.floor(r() * 2)], t, m.leadG * 0.5, this.lead);
      return;
    }

    // bass
    if (s === 0 && r() < m.bassP) this.note('bass', root - 12 + c[0], t, m.bassG * (col.bassK || 1) * (0.85 + 0.15 * r()), this.bassCh, true);
    else if (m.beats === 4 && s === 4 && r() < m.bassP * 0.4) this.note('bass', root - 12 + c[2], t, m.bassG * (col.bassK || 1) * 0.7, this.bassCh);

    // comping
    var g = m.compG * (col.compK || 1) * (0.85 + 0.15 * r()), i, notes;
    if (m.style === 'roll') {
      var seq = [c[0], c[2], c[1] + 12, c[2], c[0] + 12, c[2], c[1] + 12, c[2]];
      this.note(m.comp, root + seq[s % 8], t, g * (s === 0 ? 1.15 : s % 2 ? 0.7 : 0.9), this.comp);
    } else if (m.style === 'strum') {
      var accent = { 0: 1, 3: 0.55, 4: 0.8, 6: 0.6 }[s];
      if (accent == null && s === 7 && r() < 0.4) accent = 0.4;
      if (accent != null) {
        notes = [c[0], c[1], c[2], c[0] + 12];
        if (s % 2) notes = [c[0] + 12, c[2], c[1]];          // upstroke: top three, reversed
        for (i = 0; i < notes.length; i++) this.note(m.comp, root + notes[i], t + i * 0.016, g * accent * (1 - i * 0.08), this.comp);
      }
    } else if (m.style === 'waltz') {
      if (s === 2 || s === 4) {
        notes = [c[1], c[2], c[0] + 12];
        for (i = 0; i < 3; i++) this.note(m.comp, root + notes[i], t + i * 0.012, g * 0.75, this.comp);
      } else if (s === 0) this.note(m.comp, root + c[0] + 12, t, g * 0.8, this.comp);
      else if (s === 5 && r() < 0.35) this.note(m.comp, root + c[2] + 12, t, g * 0.6, this.comp);
    } else { // sparse
      if (s === 0) this.note(m.comp, root + c[0], t, g, this.comp);
      else if (s === 2) this.note(m.comp, root + c[2], t, g * 0.8, this.comp);
      else if (s === 4 && r() < 0.7) this.note(m.comp, root + c[1] + 12, t, g * 0.7, this.comp);
      else if (s === 6 && r() < 0.4) this.note(m.comp, root + c[2] + 12, t, g * 0.55, this.comp);
    }

    // the place's added voice (never in a breath: silent passages stay silent)
    if ((cp = col.pad)) {
      if (s === 0 && this.secBar % (cp.every || 1) === 0) {
        for (i = 0; i < cp.tones.length; i++) this.note(cp.inst, root + (cp.oct || 0) + c[cp.tones[i]], t + i * 0.03, cp.g, this.comp);
      } else if (cp.mid && s === steps / 2 && cr() < cp.mid) this.note(cp.inst, root + (cp.oct || 0) + c[1], t, cp.g * 0.8, this.comp);
    }
    if ((cp = col.spark) && s > 0 && s % 2 === 0 && cr() < cp.p) this.note(cp.inst, root + cp.oct + c[Math.floor(cr() * 3)], t, cp.g, this.lead);

    // melody
    var phrase = Math.floor(this.secBar / 4), pb = this.secBar % 4;
    if (phrase === this.restPhrase) return;
    var ev = pb === 3 ? this.motifB[s] : this.motif[(pb % 2) * steps + s];
    if (!ev) return;
    var idx = clamp(ev.i + (phrase === 1 ? this.shift : 0), 0, PENTA.length - 1);
    if (ev.strong) idx = snapToChord(idx, c);
    var lg = m.leadG * ev.v * (s === 0 ? 1 : 0.88), lm = root + PENTA[idx] + (col.reg || 0);
    this.note(col.lead || m.lead, lm, t, lg * (col.leadK || 1), this.lead, true);
    if ((cp = col.echo)) this.note(cp.inst, lm + cp.semis, t + cp.steps * this.stepDur, lg * cp.g, this.lead);
  };

  function snapToChord(idx, c) {
    var pcs = [((c[0] % 12) + 12) % 12, ((c[1] % 12) + 12) % 12, ((c[2] % 12) + 12) % 12];
    var tries = [0, -1, 1, -2, 2];
    for (var k = 0; k < tries.length; k++) {
      var j = idx + tries[k];
      if (j < 0 || j >= PENTA.length) continue;
      if (pcs.indexOf(PENTA[j] % 12) >= 0) return j;
    }
    return idx;
  }

  Player.prototype.advance = function () {
    var sw = this.m.swing * this.stepDur;
    this.next += this.stepDur + (this.step % 2 === 0 ? sw : -sw);
    this.step++;
    if (this.step >= this.steps) { this.step = 0; this.secBar++; }
  };

  Player.prototype.fadeOut = function (sec) {
    var now = ctx.currentTime, gp = this.out.gain;
    gp.cancelScheduledValues(now);
    gp.setValueAtTime(gp.value, now);
    gp.linearRampToValueAtTime(0, now + sec);
    this.stopAt = now + sec;
  };

  var musicKey = '';
  function startMood(fadeIn) {
    var key = scene.part + '/' + scene.season;
    if (!ctx || !prefs.music) return;
    var live = null;
    for (var i = 0; i < players.length; i++) if (!players[i].stopAt) live = players[i];
    if (live && musicKey === key) return;
    if (live) live.fadeOut(FADE);
    musicKey = key;
    players.push(new Player(scene.part, scene.season, ctx.currentTime + 0.1, fadeIn || FADE));
  }
  function stopMusic(sec) {
    for (var i = 0; i < players.length; i++) if (!players[i].stopAt) players[i].fadeOut(sec);
    musicKey = '';
  }

  function musicTick(now) {
    for (var i = players.length - 1; i >= 0; i--) {
      var p = players[i];
      if (p.stopAt && now > p.stopAt + 3) {        // let note tails ring, then disconnect
        p.out.disconnect();
        players.splice(i, 1);
        continue;
      }
      if (p.next < now - 0.3) p.next = now + 0.05;  // fell behind (throttled): resync, don't burst
      while (p.next < now + LOOK && (!p.stopAt || p.next < p.stopAt)) {
        p.doStep(p.next);
        p.advance();
      }
    }
  }

  // ---------------------------------------------------------------- ambience
  var amb = { sea: 0, river: 0, rain: 0, wind: 0, birds: 0, crickets: 0, storm: false, indoors: false };

  function ambTargets() {
    var w = scene.weather, part = scene.part, se = scene.season;
    var t = {};
    var P = place;
    t.sea = Math.min(0.3, 0.3 * scene.sea + (scene.indoors ? 0 : P.surf));     // never more surf than standing at the shore today
    t.river = 0.55 * scene.river;
    t.rain = w === 'rain' ? 0.13 : w === 'storm' ? 0.2 : 0;
    t.wind = w === 'fog' ? 0.28 : w === 'snow' ? 0.34 : w === 'storm' ? 0.4 : w === 'cloudy' ? 0.08 : 0;
    t.wind = Math.min(0.4, t.wind + (scene.indoors ? 0 : P.wind));
    var bw = { sunny: 1, cloudy: 0.8, fog: 0.4, rain: 0.15, storm: 0, snow: 0.2 }[w];
    if (bw == null) bw = 1;
    t.birds = (part === 'morning' ? 0.4 : part === 'day' ? 0.18 : part === 'evening' ? 0.04 : 0) * bw * (se === 3 ? 0.4 : 1) * P.birds;
    var cw = (w === 'rain' ? 0.2 : (w === 'storm' || w === 'snow') ? 0 : 1);
    t.crickets = (part === 'night' ? 1 : part === 'evening' ? Math.max(se === 1 ? 0.4 : 0, P.dusk) : 0) * cw * (se === 3 ? 0 : 1) * P.crickets;
    t.storm = w === 'storm';
    return t;
  }

  function applyAmb(force) {
    if (!ctx) return;
    var t = ambTargets(), on = prefs.sound;
    if (force || Math.abs(t.sea - amb.sea) > 0.004) { smooth(bus.seaLvl.gain, t.sea, 0.8); amb.sea = t.sea; }
    if (force || Math.abs(t.river - amb.river) > 0.006) { smooth(bus.rivLvl.gain, t.river, 0.8); amb.river = t.river; }
    if (force || t.rain !== amb.rain) { smooth(bus.rainLvl.gain, t.rain, 1.5); amb.rain = t.rain; }
    if (force || Math.abs(t.wind - amb.wind) > 0.004) { smooth(bus.windLvl.gain, t.wind, 1.5); amb.wind = t.wind; }
    amb.birds = t.birds; amb.crickets = t.crickets; amb.storm = t.storm;
    if (force || amb.indoors !== scene.indoors || amb.on !== on) {
      amb.indoors = scene.indoors; amb.on = on;
      smooth(bus.ambLP.frequency, scene.indoors ? 520 : 16000, 0.4);
      smooth(bus.amb.gain, on ? (scene.indoors ? AMB_IN : AMB_OUT) : 0, 0.4);
    }
  }

  function birdPhrase(t) {
    var o = ctx.createOscillator(), g = ctx.createGain(), pn = panner(rr(-0.8, 0.8));
    o.type = 'sine';
    g.gain.setValueAtTime(0, t);
    o.connect(g); g.connect(pn); pn.connect(bus.ambIn);
    var kind = Math.floor(rnd() * 3), base = rr(2300, 3600), vol = rr(0.012, 0.028), tt = t;
    var n = kind === 2 ? 5 + Math.floor(rnd() * 5) : 2 + Math.floor(rnd() * 4);
    for (var i = 0; i < n; i++) {
      var dur, f1, f2, gap;
      if (kind === 0) { dur = rr(0.12, 0.2); f1 = base * 1.25; f2 = base * 0.9; gap = rr(0.08, 0.16); }   // falling whistle
      else if (kind === 1) { dur = rr(0.05, 0.09); f1 = base * 0.85; f2 = base * 1.35; gap = rr(0.06, 0.12); } // tweet up
      else { dur = 0.035; f1 = base * 1.2; f2 = base * (i % 2 ? 1.05 : 1.3); gap = 0.03; }                 // trill
      o.frequency.setValueAtTime(f1, tt);
      o.frequency.exponentialRampToValueAtTime(f2, tt + dur);
      g.gain.setValueAtTime(0, tt);
      g.gain.linearRampToValueAtTime(vol * (0.7 + 0.3 * rnd()), tt + Math.min(0.012, dur * 0.3));
      g.gain.linearRampToValueAtTime(0, tt + dur);
      tt += dur + gap;
    }
    o.start(t); o.stop(tt + 0.05);
    o.onended = function () { o.disconnect(); g.disconnect(); pn.disconnect(); };
    stats.ambEvents++;
  }

  function cricketTrill(t) {
    var o = ctx.createOscillator(), g = ctx.createGain(), pn = panner(rr(-0.7, 0.7));
    o.type = 'sine'; o.frequency.value = rr(4100, 4700);
    g.gain.setValueAtTime(0, t);
    o.connect(g); g.connect(pn); pn.connect(bus.ambIn);
    var n = 3 + Math.floor(rnd() * 3), vol = rr(0.005, 0.011), tt = t;
    for (var i = 0; i < n; i++) {
      g.gain.setValueAtTime(0, tt);
      g.gain.linearRampToValueAtTime(vol, tt + 0.004);
      g.gain.linearRampToValueAtTime(0, tt + 0.016);
      tt += 0.034;
    }
    o.start(t); o.stop(tt + 0.03);
    o.onended = function () { o.disconnect(); g.disconnect(); pn.disconnect(); };
    stats.ambEvents++;
  }

  function rainDrop(t, k) {
    var o = ctx.createOscillator(), g = ctx.createGain(), f = rr(1500, 3800);
    o.type = 'sine';
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f * 0.55, t + 0.028);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(rr(0.006, 0.022) * k, t + 0.002);
    g.gain.linearRampToValueAtTime(0, t + 0.03);
    o.connect(g); g.connect(bus.ambIn);
    o.start(t); o.stop(t + 0.04);
    o.onended = function () { o.disconnect(); g.disconnect(); };
  }

  function thunder(t) {
    var s = ctx.createBufferSource(), lp = F('lowpass', rr(110, 170), 0.6), g = ctx.createGain();
    s.buffer = noiseB; s.playbackRate.value = 0.55;
    var pk = rr(0.22, 0.38);
    g.gain.value = 0;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(pk * 0.7, t + 0.35);
    g.gain.linearRampToValueAtTime(pk * 0.45, t + 0.9);
    g.gain.linearRampToValueAtTime(pk, t + 1.5);
    g.gain.setTargetAtTime(0, t + 1.7, 1.1);
    s.connect(lp); lp.connect(g); g.connect(bus.ambIn);
    s.start(t, rr(0, 1)); s.stop(t + 6.5);
    s.onended = function () { s.disconnect(); lp.disconnect(); g.disconnect(); };
    stats.ambEvents++;
  }

  function ambTick(now) {
    var dt = Math.min(0.2, now - amb.last);
    amb.last = now;

    // sea swells, scheduled back to back so the automation never jumps
    var eg = bus.seaEnv.gain, ff = bus.seaFilt.frequency;
    if (amb.seaNext < now - 0.2) {
      eg.cancelScheduledValues(now); eg.setValueAtTime(eg.value, now);
      ff.cancelScheduledValues(now); ff.setValueAtTime(ff.value, now);
      amb.seaNext = now + 0.05;
    }
    if (amb.seaNext < now + 0.5) {
      var t0 = amb.seaNext, dur = rr(5.5, 9.5), rise = dur * rr(0.35, 0.5);
      eg.linearRampToValueAtTime(rr(0.65, 1), t0 + rise);
      eg.linearRampToValueAtTime(0.22, t0 + dur);
      ff.linearRampToValueAtTime(rr(900, 1600), t0 + rise);
      ff.linearRampToValueAtTime(rr(420, 560), t0 + dur);
      amb.seaNext = t0 + dur;
    }

    if (amb.river > 0.001 && now > (amb.rivNext || 0)) {
      bus.riv1.frequency.setTargetAtTime(rr(500, 1300), now, 0.03);
      bus.riv2.frequency.setTargetAtTime(rr(1300, 2600), now, 0.025);
      amb.rivNext = now + rr(0.05, 0.13);
    }
    if (amb.wind > 0.001 && now > (amb.windNext || 0)) {
      bus.windFilt.frequency.setTargetAtTime(rr(260, 700), now, 1.2);
      bus.windEnv.gain.setTargetAtTime(rr(0.45, 1), now, 1.0);
      amb.windNext = now + rr(1.8, 4);
    }
    if (scene.indoors) return; // muffled room: skip birds/crickets/drops details

    if (amb.birds > 0 && now > amb.birdNext) {
      birdPhrase(now + 0.05);
      amb.birdNext = now + Math.max(1.2, -Math.log(1 - rnd()) / amb.birds);
    } else if (amb.birds <= 0 && amb.birdNext < now) amb.birdNext = now + rr(1, 4);

    if (amb.crickets > 0 && now > amb.cricketNext) {
      cricketTrill(now + 0.05);
      amb.cricketNext = now + rr(0.35, 1.1) / amb.crickets;
    } else if (amb.crickets <= 0 && amb.cricketNext < now) amb.cricketNext = now + rr(0.5, 2);

    if (amb.rain > 0) {
      var k = amb.rain / 0.13, rate = 7 * k;
      if (rnd() < rate * dt) rainDrop(now + rr(0.02, 0.1), k > 1.2 ? 1.2 : k);
    }
    if (amb.storm) {
      if (now > amb.thunderNext) { thunder(now + 0.05); amb.thunderNext = now + rr(14, 35); }
    } else if (amb.thunderNext < now + 5) amb.thunderNext = now + rr(6, 15);
  }

  // ---------------------------------------------------------------- places: the island sounds like where you are
  // Beds: quiet continuous layers. src W = white noise, B = brown noise, hum = two soft reeds (bees).
  // f = filters in a row; env = [shortest, longest swell in s, lowest, highest level]; fj = the first filter wanders between these.
  var BEDS = {
    lap:     { src: 'W', f: [['bandpass', 650, 0.8]], env: [0.9, 2.2, 0.25, 1] },                           // water lapping on hulls and stones
    leaves:  { src: 'W', f: [['highpass', 2400, 0.5], ['lowpass', 7000, 0.5]], env: [1.5, 4, 0.35, 1] },    // leaf rustle
    reeds:   { src: 'W', f: [['bandpass', 1700, 1.0]], env: [1.2, 3.2, 0.3, 1], fj: [1300, 2300] },         // reeds and long grass in wind
    hum:     { src: 'hum', f: [['lowpass', 560, 0.7]], env: [0.8, 2.4, 0.5, 1] },                           // bees, a garden hum
    trickle: { src: 'W', f: [['bandpass', 3200, 1.6]], env: [0.08, 0.2, 0.6, 1], fj: [2400, 4200] },        // a fountain, a little stream
    deep:    { src: 'B', f: [['lowpass', 320, 0.7]], env: [3, 6, 0.6, 1] },                                 // muffled deep water, a fire's low breath
    hush:    { src: 'W', f: [['highpass', 4200, 0.5], ['lowpass', 9000, 0.5]] }                             // still air
  };
  var BEDN = Object.keys(BEDS);

  // Musical colours: the same loop, tinted. lead = another lead instrument, reg = its register (semitones),
  // leadK / compK / bassK = how loud each part is, pad = held chord tones at the bar line, spark = a rare bright note,
  // echo = the tune answered by another voice. Every row keeps the whole no louder than the plain loop.
  var NOCOL = {};
  var COLOURS = {
    concertina: { compK: 0.85, pad: { inst: 'reed', tones: [0, 2], oct: 12, g: 0.03, mid: 0.5 } },
    musicbox:   { lead: 'musicbox', reg: 12, leadK: 1.0, compK: 0.85, bassK: 0.8 },
    cloud:      { compK: 0.7, bassK: 0.8, pad: { inst: 'drone', tones: [0], oct: -12, g: 0.05, every: 2 }, spark: { inst: 'bell', oct: 24, p: 0.14, g: 0.03 } },
    meadow:     { lead: 'kalimba', compK: 0.85, echo: { inst: 'kalimba', semis: 12, steps: 1, g: 0.35 } },
    aqua:       { compK: 0.7, bassK: 0.8, leadK: 0.9, pad: { inst: 'glass', tones: [0, 1, 2], oct: 12, g: 0.022 } },
    museum:     { lead: 'celesta', reg: 12, leadK: 0.8, compK: 0.8 },
    home:       { lead: 'mguitar', leadK: 1.05, compK: 0.85 },
    hush:       { compK: 0.6, bassK: 0.7, leadK: 0.8 },
    marsh:      { lead: 'marimba', reg: -12, compK: 0.85 },
    high:       { compK: 0.85, spark: { inst: 'bell', oct: 24, p: 0.08, g: 0.028 } },
    cape:       { compK: 0.8, pad: { inst: 'reed', tones: [0], oct: 0, g: 0.028, every: 2 } },
    strand:     { lead: 'uke', compK: 0.9 },
    cove:       { compK: 0.85, echo: { inst: 'marimba', semis: 12, steps: 2, g: 0.4 } },
    workshop:   { compK: 0.9, spark: { inst: 'uke', oct: 12, p: 0.2, g: 0.05 } },
    lantern:    { lead: 'celesta', leadK: 0.85, compK: 0.85, spark: { inst: 'musicbox', oct: 24, p: 0.1, g: 0.022 } },
    deep:       { reg: -12, leadK: 0.6, compK: 0.5, pad: { inst: 'glass', tones: [0, 2], oct: 0, g: 0.024, every: 2 } }
  };

  // THE TABLE. One row per place. Districts are the names NNWorld.districtAt gives; rooms are G.area
  // ('shop:tailor' falls back to 'shop', 'nook:<id>:loft' to 'nook', anything unknown to 'indoors').
  //   beds:   { bed: level } or { bed: [level, when] }
  //   ev:     { sound: [times a minute, when] }       (the sounds are in EV below)
  //   wind / surf: added to the weather's wind and the shore's sea, never past today's loudest
  //   birds / crickets: how much of the island's usual birdsong and crickets (1 = as before); dusk: crickets at dusk
  //   colour: a row of COLOURS; enter: a sound once on walking in; hour: a sound on the island hour
  // when: 'light' morning and day, 'dusk' evening and night, 'night', 'evening', 'warm' not winter, 'winter',
  //       'fountain' once the family has earned the plaza fountain, 'lightwarm'.
  var PLACES = {
    lawn:      {},                                                                      // open grass: exactly the island as it always sounded
    plaza:     { beds: { trickle: [0.05, 'fountain'] }, ev: { sparrow: [5, 'light'] }, hour: 'clock' },
    harbour:   { beds: { lap: 0.06 }, wind: 0.03, ev: { gull: [2.2, 'light'], creak: [3.5], moor: [0.7], seabird: [0.6, 'light'] }, birds: 0.5, colour: 'concertina' },
    makers:    { ev: { saw: [0.9, 'light'], hammer: [1.4, 'light'], chime: [1.6] }, birds: 0.8, colour: 'workshop' },
    court:     { beds: { hush: 0.012 }, ev: { tinkle: [2.2], sparrow: [1.5, 'light'] }, birds: 0.6, colour: 'lantern' },
    nooklane:  { ev: { sparrow: [3, 'light'], chime: [0.5] }, colour: 'home' },
    woods:     { beds: { leaves: 0.03, hush: 0.008 }, ev: { woodpecker: [0.8, 'light'], owl: [1.1, 'night'] }, birds: 0.7, colour: 'hush' },
    birchwood: { beds: { leaves: 0.036 }, ev: { woodpecker: [0.6, 'light'], owl: [0.6, 'night'] }, colour: 'hush' },
    pinewood:  { beds: { leaves: 0.016 }, wind: 0.06, ev: { woodpecker: [0.5, 'light'], owl: [1.2, 'night'] }, birds: 0.5, colour: 'hush' },
    meadow:    { beds: { hum: [0.03, 'lightwarm'] }, ev: { skylark: [1.6, 'light'] }, birds: 1.2, crickets: 1.3, dusk: 0.6, colour: 'meadow' },
    marsh:     { beds: { reeds: 0.04, lap: 0.018 }, ev: { frog: [9, 'dusk'], peeper: [5, 'dusk'], bittern: [0.35, 'dusk'], plop: [2] }, birds: 0.6, colour: 'marsh' },
    highlands: { wind: 0.07, ev: { hawk: [0.5, 'light'] }, birds: 0.45, colour: 'high' },
    cloudtop:  { wind: 0.15, beds: { hush: 0.01 }, ev: { hawk: [0.35, 'light'] }, birds: 0.15, crickets: 0.3, colour: 'cloud' },
    cape:      { wind: 0.08, surf: 0.1, ev: { surfhit: [6], seabird: [1.8, 'light'], gull: [0.8, 'light'] }, birds: 0.15, crickets: 0.5, colour: 'cape' },
    westpoint: { wind: 0.09, surf: 0.08, beds: { reeds: 0.014 }, ev: { surfhit: [4.5], seabird: [1.5, 'light'] }, birds: 0.3, colour: 'cape' },
    strand:    { surf: 0.05, ev: { wash: [6], gull: [0.7, 'light'] }, birds: 0.35, colour: 'strand' },
    cove:      { surf: 0.03, beds: { lap: 0.045 }, ev: { wash: [5], seabird: [0.8, 'light'] }, birds: 0.6, colour: 'cove' },
    beach:     { ev: { wash: [4], gull: [0.5, 'light'] }, birds: 0.5 },
    shore:     { ev: { wash: [3] }, birds: 0.6 },
    sea:       { wind: 0.1, beds: { lap: 0.07 }, ev: { creak: [3], seabird: [1, 'light'] }, birds: 0, crickets: 0, colour: 'concertina' },   // out in the rowboat
    cave:      { beds: { deep: 0.05, lap: 0.035 }, ev: { drip: [14] }, birds: 0, crickets: 0, colour: 'deep' },                               // the Sea Cave islet
    // near a named spot outdoors (see POINTS): laid over the district
    bank:      { over: true, ev: { tick: [60], scratch: [5, 'light'] } },
    // rooms
    indoors:   {},
    museum:           { beds: { hush: 0.008 }, colour: 'museum' },
    'museum:tunnel':  { beds: { deep: 0.06 }, ev: { bubble: [14] }, colour: 'aqua' },
    'museum:coral':   { beds: { deep: 0.045 }, ev: { bubble: [8] }, colour: 'aqua' },
    'museum:river':   { beds: { trickle: 0.03 }, colour: 'museum' },
    'museum:deep':    { beds: { deep: 0.055, hush: 0.004 }, ev: { glint: [2.5], bubble: [3] }, colour: 'deep' },
    'museum:bugs':    { beds: { hum: 0.03, leaves: 0.012 }, ev: { chirr: [10], sparrow: [1.5] }, colour: 'meadow' },
    aqua:      { beds: { deep: 0.055 }, ev: { bubble: [12] }, colour: 'aqua' },
    shop:      { colour: 'musicbox', enter: 'shopbell' },
    nook:      { beds: { deep: [0.02, 'winter'] }, ev: { crackle: [70, 'winter'] }, colour: 'home' },
    snorkel:   { beds: { deep: 0.06 }, ev: { bubble: [16] }, colour: 'aqua' }
  };
  // Named spots (NNWorld.place) that lay a row over the district when you stand within r of them.
  var POINTS = [{ spot: 'bank', r: 7, key: 'bank' }];
  var SAND = { beach: 1, strand: 1, cove: 1, shore: 1 };

  var forced = null, fixSeed = null;
  function newPlace() {
    var P = { pollAt: 0, area: null, room: null, mix: {}, tb: {}, bed: {}, rate: {}, next: {}, wind: 0, surf: 0, birds: 1, crickets: 1, dusk: 0,
      colour: null, lvl: -1, hour: -1, ferryAt: 0, zing: false, tk: 0, first: true, here: 'lawn', smp: [null, null, null, null, null], si: 0, enterAt: 0, enter: null };
    for (var i = 0; i < BEDN.length; i++) { P.tb[BEDN[i]] = 0; P.bed[BEDN[i]] = 0; }
    return P;
  }
  var place = newPlace();
  var EVR = { list: [], srcs: 0, dying: 0, nodes: 0, made: 0, stolen: 0, skipped: 0 };   // now-and-then place sounds alive

  function buildPlace() {
    bus.place = G(0); bus.place.connect(bus.comp);
    var send = G(0.15); bus.place.connect(send); send.connect(bus.verb);
    bus.placeEv = G(1); bus.placeEv.connect(bus.place);
    bus.bed = {};
    var hum = null;
    for (var i = 0; i < BEDN.length; i++) {
      var d = BEDS[BEDN[i]], last, first = null, j;
      if (d.src === 'hum') {
        hum = G(0.3);
        [196, 203.5].forEach(function (f) { var o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(hum); o.start(0); });
        last = hum;
      } else last = d.src === 'B' ? bus.srcB : bus.srcW;
      for (j = 0; j < d.f.length; j++) { var f = F(d.f[j][0], d.f[j][1], d.f[j][2]); last.connect(f); last = f; if (!first) first = f; }
      var env = G(1), lvl = G(0);
      last.connect(env); env.connect(lvl); lvl.connect(bus.place);
      bus.bed[BEDN[i]] = { filt: first, env: env, lvl: lvl, next: 0, def: d };
    }
  }

  function when(k) {
    if (!k) return 1;
    var p = scene.part, se = scene.season;
    switch (k) {
      case 'light': return p === 'morning' || p === 'day' ? 1 : 0;
      case 'lightwarm': return (p === 'morning' || p === 'day') && se !== 3 ? 1 : 0;
      case 'dusk': return p === 'evening' ? 1 : p === 'night' ? 0.8 : 0;
      case 'evening': return p === 'evening' ? 1 : 0;
      case 'night': return p === 'night' ? 1 : 0;
      case 'warm': return se !== 3 ? 1 : 0;
      case 'winter': return se === 3 ? 1 : 0;
      case 'fountain': try { var W = window.NNX && NNX.Wd, f = W && W.fountain && W.fountain[0]; return f && f.parent && f.parent.visible ? 1 : 0; } catch (e) { return 0; }
    }
    return 1;
  }

  function roomKey(area) {
    var a = String(area);
    while (a) { if (PLACES[a]) return a; var i = a.lastIndexOf(':'); if (i < 0) break; a = a.slice(0, i); }
    return 'indoors';
  }
  var OFFS = [[0, 0], [7, 0], [-7, 0], [0, 7], [0, -7]], OFFW = [0.4, 0.15, 0.15, 0.15, 0.15];
  function deckAt(W, x, z) {
    var D = W.DECKS; if (!D) return null;
    for (var i = 0; i < D.length; i++) { var d = D[i]; if (x >= d.x0 && x <= d.x1 && z >= d.z0 && z <= d.z1 && (!d.pts || !W.pathDist || W.pathDist(x, z, [d.pts]) <= d.w / 2)) return d; }
    return null;
  }
  function offshore(W, x, z) {               // districtAt gave nothing: a deck, the boat, the cave islet or a rock in the sea
    var d = deckAt(W, x, z);
    if (d) return d.bridge || d.line ? 'lawn' : d.walk ? 'shore' : 'harbour';
    var C = W.CAVE, O = W.OPEN;
    if (C && Math.hypot(x - C.x, z - C.z) < (C.r || 8) + 6) return 'cave';
    if (O && Math.hypot(x - O.x, z - O.z) < (O.r || 20) + 2) return 'sea';
    return 'cape';
  }
  // Where is the player? Fills place.mix = { rowKey: weight }. Outdoors the weights come from five samples
  // (here and 7 units each way), so a border is a blend by distance, not a line.
  function readPlace() {
    var P = place, mix = P.mix, k, i;
    for (k in mix) mix[k] = 0;
    if (forced) {
      if (typeof forced === 'string') mix[forced] = 1; else for (k in forced) mix[k] = forced[k];
      P.area = 'forced'; P.room = null; P.here = typeof forced === 'string' ? forced : P.here; return;
    }
    var X = window.NNX, g = X && X.G, W = X && X.Wd;
    if (!g || typeof g.px !== 'number') { mix.lawn = 1; return; }
    var area = g.area || 'island';
    if (area !== 'island') {
      k = roomKey(area);
      if (P.room !== k && !P.first && PLACES[k].enter) { P.enter = PLACES[k].enter; P.enterAt = (simNow != null ? simNow : ctx.currentTime) + 0.4; }
      P.room = k; P.area = area; P.here = k; mix[k] = 1; P.first = false; return;
    }
    P.room = null; P.area = area; P.first = false;
    if (!W || !W.districtAt) { mix.lawn = 1; return; }
    try {
      var x = g.px, z = g.pz, smp = P.smp;
      smp[0] = W.districtAt(x, z) || offshore(W, x, z);
      for (i = 0; i < 2; i++) {               // two of the four neighbours each look; the other two keep their last answer
        var n = 1 + (P.si = (P.si + 1) % 4);
        smp[n] = W.districtAt(x + OFFS[n][0], z + OFFS[n][1]);
      }
      P.here = smp[0];
      for (i = 0; i < 5; i++) { k = smp[i] || smp[0]; if (!PLACES[k]) k = 'lawn'; mix[k] = (mix[k] || 0) + OFFW[i]; }
      for (i = 0; i < POINTS.length; i++) {
        var pt = POINTS[i], s = W.place && W.place(pt.spot); if (!s) continue;
        var dd = Math.hypot(x - s.x, z - s.z), w = clamp(1 - (dd - pt.r * 0.45) / (pt.r * 0.55), 0, 1);
        if (w > 0) mix[pt.key] = w;
      }
    } catch (e) { mix.lawn = 1; }
  }

  function bedWx(b) {
    var w = scene.weather, k = w === 'snow' ? 0.7 : 1;
    if (b === 'leaves' || b === 'reeds') k *= w === 'storm' ? 1.8 : w === 'rain' ? 1.3 : w === 'cloudy' ? 1.2 : 1;
    if (b === 'hum' && !place.room) k *= w === 'rain' || w === 'storm' || w === 'snow' ? 0 : w === 'cloudy' || w === 'fog' ? 0.7 : 1;
    return k;
  }
  function evWx(d) {
    if (place.room) return 1;
    var w = scene.weather;
    var k = w === 'rain' ? (d.rain == null ? 0.4 : d.rain) : w === 'storm' ? (d.storm == null ? 0.1 : d.storm) : w === 'snow' ? (d.snow == null ? 0.5 : d.snow) : w === 'fog' ? 0.7 : 1;
    if (scene.season === 3 && d.winter != null) k *= d.winter;
    return k;
  }

  // Turn the mix into levels and rates, and send the levels on their way (never a jump: every change is a glide).
  function placeTargets(now, force) {
    if (!ctx) return;
    var P = place, mix = P.mix, tb = P.tb, k, b, e, i, row, w, top = null, tw = 0;
    for (i = 0; i < BEDN.length; i++) tb[BEDN[i]] = 0;
    for (i = 0; i < EVN.length; i++) P.rate[EVN[i]] = 0;
    var wind = 0, surf = 0, birds = 0, cr = 0, dusk = 0, ws = 0;
    for (k in mix) {
      w = mix[k]; if (!w) continue;
      row = PLACES[k] || PLACES.lawn;
      if (row.beds) for (b in row.beds) { var v = row.beds[b]; tb[b] += w * (typeof v === 'number' ? v : v[0] * when(v[1])); }
      if (row.ev) for (e in row.ev) { var sp = row.ev[e]; if (EV[e]) P.rate[e] += w * sp[0] * when(sp[1]) * evWx(EV[e]); }
      if (row.over) continue;
      wind += w * (row.wind || 0); surf += w * (row.surf || 0); dusk += w * (row.dusk || 0);
      birds += w * (row.birds == null ? 1 : row.birds); cr += w * (row.crickets == null ? 1 : row.crickets); ws += w;
      if (w > tw) { tw = w; top = k; }
    }
    if (ws <= 0) { ws = 1; birds = cr = 1; }
    P.wind = wind / ws; P.surf = surf / ws; P.dusk = dusk / ws; P.birds = birds / ws; P.crickets = cr / ws;
    var tau = P.room || P.wasRoom ? XF_ROOM : XF_TAU; P.wasRoom = !!P.room;
    for (i = 0; i < BEDN.length; i++) {
      b = BEDN[i]; var t = tb[b] * bedWx(b);
      if (force || Math.abs(t - P.bed[b]) > 0.0008) { smooth(bus.bed[b].lvl.gain, t, tau); P.bed[b] = t; }
    }
    var L = prefs.sound ? PLACE_LEVEL : 0;
    if (force || L !== P.lvl) { smooth(bus.place.gain, L, 0.25); P.lvl = L; }
    if (top && tw >= 0.55) P.colour = (PLACES[top] || PLACES.lawn).colour || null;      // the music takes it up at its next bar line
    applyAmb(force);
  }

  // ---- now-and-then sounds. Each is one small event: its sources go through one gain, so a whole sound can be
  // faded out and stopped if something louder needs its place.
  function evOpen(lvl) {
    var R = EVR, e = { out: ctx.createGain(), pn: panner(rr(-0.7, 0.7)), lvl: lvl, n: 0, srcs: [], R: R, stolen: false };
    e.out.connect(e.pn); e.pn.connect(bus.placeEv); R.list.push(e); R.nodes += 2; R.made++;
    return e;
  }
  function evDone(e) {
    e.out.disconnect(); e.pn.disconnect(); e.R.nodes -= 2;
    var i = e.R.list.indexOf(e); if (i >= 0) e.R.list.splice(i, 1);
    e.srcs.length = 0;
  }
  function evAdd(e, src, nodes, t0, t1, off) {
    var R = e.R;
    e.n++; R.srcs++; R.nodes += nodes.length + 1; e.srcs.push(src);
    src.onended = function () {
      src.disconnect(); for (var i = 0; i < nodes.length; i++) nodes[i].disconnect();
      R.srcs--; R.nodes -= nodes.length + 1; if (e.stolen) R.dying--;
      if (--e.n === 0) evDone(e);
    };
    if (off != null) src.start(t0, off); else src.start(t0);
    src.stop(t1);
  }
  function evSteal(e, now) {
    e.stolen = true; e.R.dying += e.n; e.R.stolen++;
    e.out.gain.setTargetAtTime(0, now, 0.02);
    for (var i = 0; i < e.srcs.length; i++) { try { e.srcs[i].stop(now + 0.09); } catch (err) { /* ignore */ } }
  }
  // one voice: a source, an optional filter, and a gain that rises from nothing and returns to nothing (no clicks)
  function eV(e, src, t, dur, gpts, filt, off) {
    var g = ctx.createGain(), i;
    g.gain.value = 0;                        // silent before its start too (a noise source can leak one sample otherwise)
    g.gain.setValueAtTime(0, t);
    for (i = 0; i < gpts.length; i++) g.gain.linearRampToValueAtTime(gpts[i][1], t + gpts[i][0]);
    g.gain.linearRampToValueAtTime(0, t + dur);
    if (filt) { src.connect(filt); filt.connect(g); } else src.connect(g);
    g.connect(e.out);
    evAdd(e, src, filt ? [g, filt] : [g], t, t + dur + 0.03, off);
  }
  function eOsc(type, t, fpts) {
    var o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(fpts[0][1], t);
    for (var i = 1; i < fpts.length; i++) o.frequency.exponentialRampToValueAtTime(fpts[i][1], t + fpts[i][0]);
    return o;
  }
  function eNz(brown) { var s = ctx.createBufferSource(); s.buffer = brown ? noiseB : noiseW; s.loop = true; return s; }
  function eB(e, kind, midi, t, g, rate) {   // a pre-rendered note (bell, music box)
    var s = ctx.createBufferSource(), gn = ctx.createGain(), buf = instBuf(kind, midi);
    s.buffer = buf; if (rate) s.playbackRate.value = rate;
    gn.gain.value = g; s.connect(gn); gn.connect(e.out);
    evAdd(e, s, [gn], t, t + buf.duration / (rate || 1) + 0.02);
  }
  function pulses(n, period, on, peak, att, jit) {
    var a = [];
    for (var i = 0; i < n; i++) { var t0 = i * period, pk = peak * (jit ? rr(1 - jit, 1) : 1); a.push([t0, 0], [t0 + att, pk], [t0 + on, 0]); }
    return a;
  }
  var CH = [0, 2, 4, 7, 9, 12, 14];
  function cry(e, t, k, hi) {                 // gulls (low, 2 to 4 cries) and smaller sea birds (hi)
    var n = hi ? 1 + Math.floor(rnd() * 3) : 2 + Math.floor(rnd() * 3), f0 = rr(850, 1050) * (hi ? 1.55 : 1), L = hi ? 0.2 : 0.32;
    var fp = [[0, f0]], gp = [], tt = 0, pk = (hi ? 0.011 : 0.017) * k;
    for (var i = 0; i < n; i++) {
      fp.push([tt + 0.001, f0], [tt + L * 0.28, f0 * 1.45], [tt + L, f0 * 1.08]);
      gp.push([tt, 0], [tt + 0.04, pk], [tt + L * 0.7, pk * 0.7], [tt + L, 0]);
      tt += L + rr(0.1, 0.2); f0 *= rr(0.94, 1.02);
    }
    eV(e, eOsc('triangle', t, fp), t, tt, gp, F('lowpass', 2800, 0.7));
  }
  function bellAt(e, t, k, list) { for (var i = 0; i < list.length; i++) eB(e, list[i][3] || 'bell', list[i][0], t + list[i][1], list[i][2] * k); }
  function click(t, g, rate) { playBuf(clickBufs[Math.floor(rnd() * clickBufs.length)], t, g, bus.placeEv, rate, false); }

  // lvl = how much it matters when voices run short; rain / storm / snow / winter = how much of it is left then
  // (unset: 0.4 in rain, 0.1 in a storm, 0.5 in snow, all of it in winter). raw = made of tiny clicks, no event.
  var EV = {
    gull:    { lvl: 0.5, winter: 0.7, fn: function (e, t, k) { cry(e, t, k, false); } },
    seabird: { lvl: 0.4, winter: 0.7, fn: function (e, t, k) { cry(e, t, k, true); } },
    creak:   { lvl: 0.4, rain: 1, storm: 1.6, snow: 1, fn: function (e, t, k) {
      var f = rr(60, 95), pk = 0.026 * k;
      eV(e, eOsc('sawtooth', t, [[0, f], [0.25, f * 1.25], [0.62, f * 0.9]]), t, 0.66, [[0.08, pk], [0.4, pk * 0.6]], F('bandpass', rr(500, 900), 7)); } },
    moor:    { lvl: 0.7, n: 2, rain: 1, storm: 1.5, snow: 1, fn: function (e, t, k) {
      var m = rnd() < 0.5 ? 74 : 76; eB(e, 'bell', m, t, 0.045 * k); if (rnd() < 0.45) eB(e, 'bell', m, t + rr(0.8, 1.2), 0.028 * k); } },
    saw:     { lvl: 0.3, rain: 0.6, storm: 0, fn: function (e, t, k) {
      var n = 4 + Math.floor(rnd() * 4);
      eV(e, eNz(), t, n * 0.3, pulses(n, 0.3, 0.27, 0.011 * k, 0.1, 0.3), F('bandpass', rr(1500, 1900), 2.5), rr(0, 2)); } },
    hammer:  { lvl: 0.35, n: 2, rain: 0.6, storm: 0, fn: function (e, t, k) {
      var n = 2 + Math.floor(rnd() * 3), per = rr(0.28, 0.4);
      eV(e, eOsc('sine', t, [[0, 210]]), t, n * per, pulses(n, per, 0.06, 0.02 * k, 0.003, 0.3));
      eV(e, eNz(), t, n * per, pulses(n, per, 0.02, 0.01 * k, 0.002, 0.3), F('bandpass', 2400, 1.5), rr(0, 2)); } },
    chime:   { lvl: 0.45, n: 5, rain: 1, storm: 1.6, snow: 0.8, fn: function (e, t, k) {
      var n = 3 + Math.floor(rnd() * 3), tt = 0;
      for (var i = 0; i < n; i++) { eB(e, 'bell', 86 + CH[Math.floor(rnd() * 6)], t + tt, rr(0.012, 0.026) * k); tt += rr(0.1, 0.45); } } },
    sparrow: { lvl: 0.25, winter: 0.5, fn: function (e, t, k) {
      var n = 3 + Math.floor(rnd() * 5), per = rr(0.09, 0.13), f = rr(3200, 4200), fp = [[0, f]];
      for (var i = 0; i < n; i++) fp.push([i * per + 0.001, f * rr(0.95, 1.08)], [i * per + 0.05, f * 0.8]);
      eV(e, eOsc('sine', t, fp), t, n * per, pulses(n, per, 0.055, 0.011 * k, 0.008, 0.4)); } },
    clock:   { lvl: 0.9, n: 4, rain: 1, storm: 1, snow: 1, fn: function (e, t, k) { bellAt(e, t, k, [[67, 0, 0.05], [72, 0.7, 0.045], [69, 1.4, 0.045], [64, 2.1, 0.05]]); } },
    tinkle:  { lvl: 0.3, n: 3, rain: 1, storm: 1, snow: 1, fn: function (e, t, k) {
      var n = 2 + Math.floor(rnd() * 2);
      for (var i = 0; i < n; i++) eB(e, 'musicbox', 93 + CH[Math.floor(rnd() * 6)], t + i * rr(0.09, 0.2), rr(0.01, 0.018) * k); } },
    woodpecker: { lvl: 0.35, winter: 0.5, fn: function (e, t, k) {
      var n = 6 + Math.floor(rnd() * 6);
      eV(e, eNz(), t, n * 0.052, pulses(n, 0.052, 0.03, 0.03 * k, 0.003, 0.25), F('bandpass', rr(900, 1300), 5), rr(0, 2)); } },
    owl:     { lvl: 0.6, rain: 0.5, fn: function (e, t, k) {
      var f = rr(330, 400), pk = 0.02 * k;
      eV(e, eOsc('sine', t, [[0, f], [0.38, f * 0.95], [0.55, f], [0.75, f * 0.96], [0.8, f], [1.22, f * 0.93]]), t, 1.24,
        [[0.08, pk], [0.3, pk * 0.8], [0.38, 0], [0.55, 0], [0.61, pk * 0.8], [0.75, 0], [0.8, 0], [0.9, pk], [1.1, pk * 0.7]]); } },
    skylark: { lvl: 0.3, winter: 0, fn: function (e, t, k) {
      var n = 14 + Math.floor(rnd() * 11), per = rr(0.07, 0.1), fp = [[0, 3400]];
      for (var i = 0; i < n; i++) { var f = rr(2800, 4600); fp.push([i * per + 0.001, f], [i * per + per * 0.7, f * rr(0.85, 1.2)]); }
      eV(e, eOsc('sine', t, fp), t, n * per, pulses(n, per, per * 0.8, 0.008 * k, 0.01, 0.4)); } },
    frog:    { lvl: 0.45, rain: 1.3, storm: 0.5, snow: 0, winter: 0, fn: function (e, t, k) {
      var f = rr(140, 210), a = pulses(5 + Math.floor(rnd() * 3), 0.028, 0.02, 0.028 * k, 0.004, 0.2), off = a[a.length - 1][0] + rr(0.12, 0.2);
      var b = pulses(6 + Math.floor(rnd() * 3), 0.028, 0.02, 0.028 * k, 0.004, 0.2);
      for (var i = 0; i < b.length; i++) { b[i][0] += off; a.push(b[i]); }
      eV(e, eOsc('sawtooth', t, [[0, f], [off + 0.2, f * 1.12]]), t, a[a.length - 1][0] + 0.01, a, F('bandpass', rr(700, 1100), 3)); } },
    peeper:  { lvl: 0.25, rain: 1.2, storm: 0.4, snow: 0, winter: 0, fn: function (e, t, k) {
      var n = 2 + Math.floor(rnd() * 3), f = rr(2500, 3000), fp = [[0, f]];
      for (var i = 0; i < n; i++) fp.push([i * 0.32 + 0.001, f], [i * 0.32 + 0.09, f * 1.12]);
      eV(e, eOsc('sine', t, fp), t, n * 0.32, pulses(n, 0.32, 0.1, 0.007 * k, 0.015, 0.2)); } },
    bittern: { lvl: 0.6, n: 2, winter: 0, fn: function (e, t, k) {
      var n = 2 + Math.floor(rnd() * 2), gp = pulses(n, 1.3, 0.55, 0.035 * k, 0.2, 0.1), g2 = pulses(n, 1.3, 0.5, 0.009 * k, 0.2, 0.1);
      eV(e, eOsc('sine', t, [[0, 112], [n * 1.3, 96]]), t, n * 1.3, gp);
      eV(e, eOsc('sine', t, [[0, 224], [n * 1.3, 192]]), t, n * 1.3, g2); } },
    plop:    { lvl: 0.3, rain: 1.5, storm: 1, fn: function (e, t, k) { eV(e, eOsc('sine', t, [[0, rr(420, 520)], [0.1, 150]]), t, 0.11, [[0.004, 0.02 * k]]); } },
    hawk:    { lvl: 0.5, winter: 0.6, fn: function (e, t, k) {
      var pk = 0.011 * k;
      eV(e, eOsc('triangle', t, [[0, 2300], [0.12, 2600], [0.85, 1700]]), t, 0.88, [[0.1, pk], [0.5, pk * 0.6]], F('lowpass', 3200, 0.7)); } },
    bubble:  { lvl: 0.2, fn: function (e, t, k) {
      var n = 1 + Math.floor(rnd() * 4), per = rr(0.09, 0.2), f = rr(260, 520), fp = [[0, f]];
      for (var i = 0; i < n; i++) fp.push([i * per + 0.001, f * rr(0.9, 1.2)], [i * per + 0.07, f * 2]);
      eV(e, eOsc('sine', t, fp), t, n * per, pulses(n, per, 0.075, 0.02 * k, 0.012, 0.4), F('lowpass', 900, 0.7)); } },
    glint:   { lvl: 0.5, n: 2, fn: function (e, t, k) {
      var m = 96 + CH[Math.floor(rnd() * 7)]; eB(e, 'musicbox', m, t, 0.016 * k); if (rnd() < 0.4) eB(e, 'musicbox', m + 7, t + 0.18, 0.01 * k); } },
    scratch: { lvl: 0.15, fn: function (e, t, k) {
      var n = 3 + Math.floor(rnd() * 4), gp = [], tt = 0;
      for (var i = 0; i < n; i++) { var L = rr(0.05, 0.14); gp.push([tt, 0], [tt + 0.015, 0.006 * k], [tt + L, 0]); tt += L + rr(0.03, 0.09); }
      eV(e, eNz(), t, tt, gp, F('bandpass', rr(3000, 4200), 1.8), rr(0, 2)); } },
    chirr:   { lvl: 0.15, fn: function (e, t, k) { eV(e, eOsc('sine', t, [[0, rr(4100, 4600)]]), t, 4 * 0.034, pulses(4, 0.034, 0.016, 0.006 * k, 0.004)); } },
    drip:    { lvl: 0.3, fn: function (e, t, k) {
      var f = rr(1200, 1700), pk = 0.02 * k;
      eV(e, eOsc('sine', t, [[0, f], [0.05, f * 0.7], [0.22, f], [0.27, f * 0.7]]), t, 0.3, [[0.003, pk], [0.05, 0], [0.22, 0], [0.223, pk * 0.35], [0.27, 0]]); } },
    wash:    { lvl: 0.3, rain: 1, storm: 1.3, snow: 1, fn: function (e, t, k) {
      var d = rr(3, 4.5), pk = 0.014 * k;
      eV(e, eNz(), t, d, [[d * 0.25, pk], [d * 0.45, pk * 0.6]], F('highpass', 2200, 0.5), rr(0, 2)); } },
    surfhit: { lvl: 0.4, n: 2, rain: 1, storm: 1.4, snow: 1, fn: function (e, t, k) {
      eV(e, eNz(true), t, 1.6, [[0.12, 0.08 * k], [0.5, 0.035 * k]], F('lowpass', 500, 0.6), rr(0, 3));
      eV(e, eNz(), t, 2.2, [[0.25, 0.012 * k], [0.9, 0.005 * k]], F('highpass', 1800, 0.5), rr(0, 2)); } },
    shopbell: { lvl: 1, n: 4, fn: function (e, t, k) { bellAt(e, t, k, [[93, 0, 0.05], [93, 0.11, 0.035], [96, 0.19, 0.03], [93, 0.27, 0.022]]); } },
    ferrybell: { lvl: 1, n: 3, fn: function (e, t, k) { bellAt(e, t, k, [[72, 0, 0.065], [79, 0.01, 0.018], [72, 1.1, 0.045]]); } },
    tick:    { raw: true, every: 1, nom: 60, fn: function (e, t, k) { var tk = place.tk++ % 2; playBuf(clickBufs[tk ? 0 : 2], t, 0.035 * k, bus.placeEv, tk ? 0.62 : 0.5, false); } },
    crackle: { raw: true, fn: function (e, t, k) { click(t, rr(0.02, 0.05) * k, rr(0.35, 0.7)); if (rnd() < 0.25) click(t + rr(0.03, 0.09), rr(0.015, 0.03) * k, rr(0.4, 0.8)); } }
  };
  var EVN = Object.keys(EV), lastEv = [];

  function fireEv(name, t, k) {
    if (!ctx || !prefs.sound || hidden) return false;
    var d = EV[name], R = EVR, now = simNow != null ? simNow : ctx.currentTime;
    if (!d) return false;
    stats.placeEvents = (stats.placeEvents || 0) + 1;
    lastEv.push(name); if (lastEv.length > 8) lastEv.shift();
    try {
      if (d.raw) { d.fn(null, t, k); return true; }
      for (var tries = 0; tries < 4 && R.srcs - R.dying + (d.n || 1) > PLACE_VOICES; tries++) {   // full: the quietest gives way, unless the new one is the quietest
        var q = null, i;
        for (i = 0; i < R.list.length; i++) if (!R.list[i].stolen && (!q || R.list[i].lvl < q.lvl)) q = R.list[i];
        if (!q || q.lvl >= d.lvl) { R.skipped++; return false; }
        evSteal(q, now);
      }
      if (R.srcs - R.dying + (d.n || 1) > PLACE_VOICES) { R.skipped++; return false; }
      var e = evOpen(d.lvl);
      d.fn(e, t, k);
      if (e.n === 0) evDone(e);
    } catch (err) { if (window.console) console.warn('NNAudio place', name, err); }
    return true;
  }

  function placeTick(now) {
    var P = place, i, b, e, r, d;
    if (now >= P.pollAt) {
      P.pollAt = now + POLL;
      readPlace();
      placeTargets(now, false);
      if (simNow == null) placeMoments(now);
    }
    if (P.enter && now >= P.enterAt) { fireEv(P.enter, now + 0.05, 1); P.enter = null; }
    for (i = 0; i < BEDN.length; i++) {                 // the beds breathe (only the ones you can hear)
      b = bus.bed[BEDN[i]]; d = b.def;
      if (!d.env || P.bed[BEDN[i]] < 0.001 || now < b.next) continue;
      var dur = rr(d.env[0], d.env[1]);
      b.env.gain.setTargetAtTime(rr(d.env[2], d.env[3]), now, dur * 0.4);
      if (d.fj) b.filt.frequency.setTargetAtTime(rr(d.fj[0], d.fj[1]), now, dur * 0.4);
      b.next = now + dur;
    }
    for (i = 0; i < EVN.length; i++) {
      e = EVN[i]; r = P.rate[e];
      if (!(r > 0)) { P.next[e] = 0; continue; }
      d = EV[e];
      if (d.every) {                                    // steady (a clock): only when you are really there
        if (r < d.nom * 0.3) { P.next[e] = 0; continue; }
        if (!P.next[e]) P.next[e] = now + d.every;
        else if (now >= P.next[e]) { fireEv(e, now + 0.05, Math.min(1, r / d.nom)); P.next[e] = Math.max(now, P.next[e] + d.every); }
        continue;
      }
      if (!P.next[e]) { P.next[e] = now + Math.min(12, 60 / r * rr(0.05, 0.4)); continue; }   // newly in earshot: the first one comes fairly soon
      if (now >= P.next[e]) {
        fireEv(e, now + 0.05, 1);
        P.next[e] = now + Math.max(60 / r * 0.3, -Math.log(1 - rnd()) * 60 / r);
      }
    }
  }

  // Small moments that are not places: the town clock on the island hour, the ferry bell, the line singing.
  var FERRY_KEY = 'nibblenook-ferrybell';
  function placeMoments(now) {
    var P = place, X = window.NNX, g = X && X.G, W = X && X.Wd;
    if (!g) return;
    var F = g.fish, run = !!(F && F.ph === 'surge');
    if (run && !P.zing) sfx('zing');
    P.zing = run;
    if (W && W.env && typeof W.env.hour === 'number') {
      var h = Math.floor(W.env.hour);
      if (P.hour >= 0 && h !== P.hour && !P.room) {
        for (var k in P.mix) { var row = PLACES[k]; if (row && row.hour && P.mix[k] >= 0.4) fireEv(row.hour, now + 0.05, Math.min(1, P.mix[k] + 0.3)); }
      }
      P.hour = h;
    }
    if (now >= P.ferryAt && g.started) {
      P.ferryAt = now + 8;
      try {
        var V = window.NNVisitors, list = V && V.today ? V.today() : null;
        if (list) {
          var ids = [], i, seen = '', key = FERRY_KEY + '-' + ((g.me && g.me.id) || 'me');   // per player, like the photo album
          for (i = 0; i < list.length; i++) if (list[i] && list[i].id != null) ids.push(String(list[i].id));
          try { seen = localStorage.getItem(key) || ''; } catch (e2) { seen = P.ferrySeen || ''; }
          var old = seen ? seen.split(',') : [], fresh = false;
          for (i = 0; i < ids.length; i++) if (old.indexOf(ids[i]) < 0) fresh = true;
          if (fresh || ids.join(',') !== seen) {
            P.ferrySeen = ids.join(',');
            try { localStorage.setItem(key, P.ferrySeen); } catch (e3) { /* ignore */ }
            if (fresh && !P.room && g.area === 'island') fireEv('ferrybell', now + 0.3, 1);
          }
        }
      } catch (e) { /* visitors not there: no bell */ }
    }
  }

  function isRunning() { try { return !!(window.NNX && NNX.G && NNX.G.running); } catch (e) { return false; } }
  function stepGround() {
    try {
      var X = window.NNX, g = X && X.G, W = X && X.Wd;
      if (!g) return 'grass';
      if (g.area && g.area !== 'island') return 'floor';
      if (W) {
        if (deckAt(W, g.px, g.pz)) return 'boards';
        if (W.paved && W.paved(g.px, g.pz)) return 'cobble';
        if (SAND[place.here]) return 'sand';
        if (W.env && W.env.snowCover > 0.3) return 'snow';
      }
    } catch (e) { /* ignore */ }
    return 'grass';
  }

  function where() {
    var P = place, o = { area: P.area, here: P.here, room: P.room, colour: P.colour, mix: {}, beds: {}, rates: {}, wind: +P.wind.toFixed(3), surf: +P.surf.toFixed(3),
      birds: +P.birds.toFixed(2), crickets: +P.crickets.toFixed(2), dusk: +P.dusk.toFixed(2), ground: stepGround(),
      ev: { alive: EVR.list.length, srcs: EVR.srcs, nodes: EVR.nodes, made: EVR.made, stolen: EVR.stolen, skipped: EVR.skipped }, voices: VC.n,
      notes: instN, players: players.length, playing: [], last: lastEv.slice(), gains: null }, k;
    for (k in P.mix) if (P.mix[k]) o.mix[k] = +P.mix[k].toFixed(2);
    for (k in P.bed) if (P.bed[k]) o.beds[k] = +P.bed[k].toFixed(4);
    for (k in P.rate) if (P.rate[k]) o.rates[k] = +P.rate[k].toFixed(2);
    for (k = 0; k < players.length; k++) o.playing.push({ part: players[k].part, bar: players[k].secBar, colour: colourName(players[k].col), fading: !!players[k].stopAt });
    if (ctx && bus.bed) {
      o.gains = { place: +bus.place.gain.value.toFixed(4), amb: +bus.amb.gain.value.toFixed(4), music: +bus.music.gain.value.toFixed(4), sfx: +bus.sfx.gain.value.toFixed(4),
        sea: +bus.seaLvl.gain.value.toFixed(4), wind: +bus.windLvl.gain.value.toFixed(4), river: +bus.rivLvl.gain.value.toFixed(4), rain: +bus.rainLvl.gain.value.toFixed(4) };
      for (k in bus.bed) o.gains[k] = +bus.bed[k].lvl.gain.value.toFixed(5);
    }
    return o;
  }
  function colourName(c) { for (var k in COLOURS) if (COLOURS[k] === c) return k; return null; }

  // Testing only: render a few seconds of one place offline and measure it. Nothing here touches the live sound.
  // o: { place, part, weather, season, sea, river, sec, music, sound, seed, walk: [[seconds, place], ...] }
  function render(o) {
    o = o || {};
    var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OAC) return Promise.reject(new Error('no OfflineAudioContext'));
    var sec = o.sec || 8, sr = 44100, skip = o.skip == null ? 1 : o.skip;
    var keep = { ctx: ctx, bus: bus, noiseW: noiseW, noiseB: noiseB, clickBufs: clickBufs, players: players, VC: VC, amb: amb, scene: scene, musicKey: musicKey,
      rnd: rnd, place: place, EVR: EVR, prefs: prefs, hidden: hidden, forced: forced, fixSeed: fixSeed, stats: stats, curRoot: curRoot };
    var p, info = {};
    try {
      bus = {}; players = []; VC = { n: 0 }; musicKey = ''; hidden = false;
      amb = { sea: 0, river: 0, rain: 0, wind: 0, birds: 0, crickets: 0, storm: false, indoors: false };
      scene = { part: partName(o.part || 'day'), weather: o.weather || 'sunny', season: seasonIndex(o.season || 0), sea: num(o.sea, 0), river: num(o.river, 0), indoors: !!o.indoors };
      prefs = { music: o.music !== false, sound: o.sound !== false };
      rnd = mulberry(o.seed || 7); fixSeed = o.seed || 7; forced = o.place || 'lawn';
      place = newPlace(); EVR = { list: [], srcs: 0, dying: 0, nodes: 0, made: 0, stolen: 0, skipped: 0 };
      stats = { notes: 0, ticks: 0, sfx: 0, ambEvents: 0, moods: 0, skipped: 0 };
      build(new OAC(2, Math.floor(sr * sec), sr));
      simNow = 0; instant = true;
      readPlace(); placeTargets(0, true);
      if (prefs.music) { bus.music.gain.value = MUSIC_LEVEL; startMood(0.02); }
      instant = false;
      var walk = (o.walk || []).slice(), maxSrc = 0, maxV = 0;
      for (var now = 0; now < sec; now += TICK_MS / 1000) {
        simNow = now;
        while (walk.length && now >= walk[0][0]) { forced = walk.shift()[1]; place.pollAt = 0; }
        musicTick(now); placeTick(now); ambTick(now);
        if (EVR.srcs > maxSrc) maxSrc = EVR.srcs; if (VC.n > maxV) maxV = VC.n;
      }
      info = { events: stats.placeEvents || 0, ambEvents: stats.ambEvents, notes: stats.notes, maxPlaceSrcs: maxSrc, scheduledVoices: maxV, stolen: EVR.stolen, skipped: EVR.skipped,
        colour: place.colour, beds: where().beds, rates: where().rates };
      p = ctx.startRendering();
    } finally {
      simNow = null; instant = false;
      ctx = keep.ctx; bus = keep.bus; noiseW = keep.noiseW; noiseB = keep.noiseB; clickBufs = keep.clickBufs; players = keep.players; VC = keep.VC; amb = keep.amb;
      scene = keep.scene; musicKey = keep.musicKey; rnd = keep.rnd; place = keep.place; EVR = keep.EVR; prefs = keep.prefs; hidden = keep.hidden; forced = keep.forced;
      fixSeed = keep.fixSeed; stats = keep.stats; curRoot = keep.curRoot;
    }
    return p.then(function (buf) {
      var a = buf.getChannelData(0), b = buf.numberOfChannels > 1 ? buf.getChannelData(1) : a, i0 = Math.floor(skip * sr), n = a.length, peak = 0, sum = 0, clip = 0, i;
      var win = Math.floor(sr * 0.05), wr = [], ws = 0, step = 0;
      for (i = i0; i < n; i++) {
        var x = a[i], y = b[i], m = Math.max(Math.abs(x), Math.abs(y)), d = Math.max(Math.abs(x - a[i - 1]), Math.abs(y - b[i - 1]));
        if (m > peak) peak = m; if (m >= 0.99) clip++; if (i > i0 && d > step) step = d;
        sum += (x * x + y * y) / 2; ws += (x * x + y * y) / 2;
        if ((i - i0) % win === win - 1) { wr.push(Math.sqrt(ws / win)); ws = 0; }
      }
      var rms = Math.sqrt(sum / Math.max(1, n - i0)), jump = 0;
      for (i = 1; i < wr.length; i++) { var j = Math.abs(20 * Math.log10((wr[i] + 1e-5) / (wr[i - 1] + 1e-5))); if (j > jump) jump = j; }
      info.peak = +peak.toFixed(4); info.rms = +rms.toFixed(5); info.db = +(20 * Math.log10(rms + 1e-9)).toFixed(1); info.clipped = clip;
      info.maxStep = +step.toFixed(4); info.maxWinJumpDb = +jump.toFixed(1); info.sec = sec;
      if (o.raw) info.win = wr;
      if (o.spikes) { info.spikes = []; for (i = i0 + 1; i < n && info.spikes.length < 12; i++) if (Math.abs(a[i] - a[i - 1]) > o.spikes) info.spikes.push(+(i / sr).toFixed(3)); }
      return info;
    });
  }

  // ---------------------------------------------------------------- reel
  var reelState = { on: false, tension: 0, next: 0, osc: null, gain: null, lfo: null };

  function reelStart() {
    if (!ctx || reelState.osc) return;
    var o = ctx.createOscillator(), lp = F('lowpass', 800, 0.7), g = G(0), lfo = ctx.createOscillator(), lg = G(3);
    o.type = 'triangle'; o.frequency.value = 120;
    lfo.frequency.value = 5.5; lfo.connect(lg); lg.connect(o.frequency);
    o.connect(lp); lp.connect(g); g.connect(bus.sfx);
    o.start(); lfo.start();
    reelState.osc = o; reelState.gain = g; reelState.lfo = lfo; reelState.nodes = [lp, lg];
    reelState.next = ctx.currentTime + 0.02;
  }
  function reelStop() {
    var r = reelState;
    if (!r.osc) return;
    var now = ctx.currentTime, o = r.osc, lfo = r.lfo, g = r.gain, nodes = r.nodes;
    smooth(g.gain, 0, 0.04);
    o.stop(now + 0.3); lfo.stop(now + 0.3);
    o.onended = function () { o.disconnect(); lfo.disconnect(); g.disconnect(); nodes[0].disconnect(); nodes[1].disconnect(); };
    r.osc = r.gain = r.lfo = null;
  }
  function reelTick(now) {
    var r = reelState;
    if (!r.on || !r.osc) return;
    var tn = r.tension;
    r.osc.frequency.setTargetAtTime(110 + 230 * tn, now, 0.08);
    r.gain.gain.setTargetAtTime(tn > 0.25 ? 0.07 * (tn - 0.25) * (tn - 0.25) / 0.5625 : 0, now, 0.08);
    if (r.next < now - 0.1) r.next = now + 0.01;
    var rate = 15 - 7 * tn;                         // reeling slows under strain
    while (r.next < now + LOOK) {
      playBuf(clickBufs[Math.floor(rnd() * clickBufs.length)], r.next, rr(0.1, 0.16), bus.sfx, rr(0.92, 1.08), true);
      r.next += (1 / rate) * rr(0.88, 1.12);
    }
  }

  // ---------------------------------------------------------------- sfx
  function tone(type, f, t, dur, peak, f2, att, dest) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    att = att || 0.005;
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + att);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || bus.sfx);
    o.start(t); o.stop(t + dur + 0.03);
    o.onended = function () { o.disconnect(); g.disconnect(); };
  }
  function hiss(t, dur, peak, ftype, f1, f2, q, att) {
    var s = ctx.createBufferSource(), f = F(ftype, f1, q == null ? 0.8 : q), g = ctx.createGain();
    att = att || 0.005;
    s.buffer = noiseW;
    if (f2) f.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.value = 0.0001;                   // not 1 until its start: a noise source could leak one loud sample
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + att);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(bus.sfx);
    s.start(t, rr(0, 2)); s.stop(t + dur + 0.03);
    s.onended = function () { s.disconnect(); f.disconnect(); g.disconnect(); };
  }
  function inst(kind, midi, t, g) {
    while (midi > 100) midi -= 12;
    playBuf(instBuf(kind, midi), t, g, bus.sfx, 0, true);
  }
  function sfxRoot() { var r = curRoot; while (r < 60) r += 12; while (r >= 72) r -= 12; return r; }

  var SFX = {
    cast: function (t) {
      hiss(t, 0.38, 0.22, 'bandpass', 500, 2200, 1.2, 0.12);
      hiss(t + 0.05, 0.3, 0.08, 'lowpass', 900, 400, 0.7, 0.1);
    },
    plop: function (t) {
      tone('sine', 420, t, 0.12, 0.32, 130, 0.003);
      hiss(t, 0.09, 0.07, 'lowpass', 1600, 500, 0.7, 0.003);
    },
    nibble: function (t) {
      tone('sine', 760, t, 0.06, 0.13, 520, 0.003);
    },
    bite: function (t) {
      tone('sine', 320, t, 0.18, 0.42, 90, 0.004);
      hiss(t, 0.35, 0.17, 'lowpass', 2600, 600, 0.7, 0.01);
    },
    hook: function (t) {
      tone('triangle', 600, t, 0.09, 0.15, 1800, 0.004);
      tone('sine', 1800, t + 0.06, 0.14, 0.08, 2400, 0.004);
    },
    splash: function (t) {
      hiss(t, 0.55, 0.26, 'lowpass', 4000, 700, 0.7, 0.01);
      for (var i = 0; i < 4; i++) {
        var f = rr(1500, 3000);
        tone('sine', f, t + rr(0.05, 0.3), 0.05, 0.045, f * 0.6, 0.002);
      }
    },
    snap: function (t) {
      hiss(t, 0.035, 0.12, 'highpass', 2200, 0, 0.7, 0.001);
      tone('triangle', 330, t, 0.4, 0.2, 150, 0.003);
      tone('sine', 660, t, 0.2, 0.05, 300, 0.003);
    },
    escape: function (t) {
      var r = sfxRoot();
      [12 + 9, 12 + 7, 12 + 4, 12].forEach(function (n, i) { inst('kalimba', r + n, t + i * 0.14, 0.2 - i * 0.02); });
      tone('sine', 600, t, 0.7, 0.05, 300, 0.05);
    },
    catch: function (t) {
      var r = sfxRoot();
      [0, 4, 7].forEach(function (n, i) { inst('guitar', r + n, t + i * 0.075, 0.32); });
      inst('kalimba', r + 12, t + 0.26, 0.26);
      inst('kalimba', r + 16, t + 0.27, 0.2);
      inst('marimba', r + 19, t + 0.4, 0.22);
    },
    rare: function (t) {
      var r = sfxRoot(), i;
      [0, 4, 7, 12].forEach(function (n, k) { inst('guitar', r + n - 12, t + k * 0.02, 0.22); });
      [0, 4, 7, 11, 12, 14, 16, 19, 24].forEach(function (n, k) { inst('kalimba', r + n, t + 0.1 + k * 0.08, 0.2); });
      [24, 28, 31].forEach(function (n, k) { inst('bell', r + n, t + 0.9 + k * 0.03, 0.13); });
      for (i = 0; i < 12; i++) {
        var f = rr(2600, 5200);
        tone('sine', f, t + rr(0.1, 1.8), 0.09, 0.022, f * 1.05, 0.004);
      }
    },
    coin: function (t) {
      tone('sine', 1900, t, 0.12, 0.11, 0, 0.002);
      tone('sine', 2850, t + 0.05, 0.22, 0.09, 0, 0.002);
      tone('triangle', 3800, t + 0.05, 0.05, 0.025, 0, 0.002);
    },
    ui: function (t) {
      tone('sine', 1100, t, 0.045, 0.07, 900, 0.002);
    },
    pop: function (t) {
      tone('sine', 380, t, 0.07, 0.17, 950, 0.004);
    },
    step: function (t, opt) {                 // the ground decides the sound; running (or opt 'soft') steps are lighter
      var gr = stepGround(), k = (opt === 'soft' || (opt && opt.soft) || isRunning()) ? 0.6 : 1;
      if (gr === 'sand') hiss(t, rr(0.09, 0.12), rr(0.025, 0.04) * k, 'bandpass', rr(1400, 2000), 0, 0.6, 0.012);
      else if (gr === 'boards') {
        tone('sine', rr(150, 190), t, 0.07, 0.05 * k, 100, 0.003);
        tone('triangle', rr(290, 330), t, 0.03, 0.014 * k, 0, 0.002);
        hiss(t, 0.04, 0.025 * k, 'lowpass', 900, 0, 0.7, 0.003);
      } else if (gr === 'cobble') {
        hiss(t, 0.035, rr(0.035, 0.055) * k, 'bandpass', rr(2200, 3000), 0, 1.5, 0.002);
        tone('sine', rr(170, 200), t, 0.035, 0.016 * k, 120, 0.002);
      } else if (gr === 'floor') {
        tone('sine', rr(125, 145), t, 0.05, 0.035 * k, 90, 0.003);
        hiss(t, 0.04, 0.03 * k, 'lowpass', 700, 0, 0.7, 0.003);
      } else if (gr === 'snow') hiss(t, rr(0.09, 0.12), rr(0.035, 0.055) * k, 'bandpass', rr(900, 1300), 0, 2, 0.01);
      else {                                  // grass: the step the game always had
        hiss(t, rr(0.05, 0.08), rr(0.04, 0.075) * k, 'lowpass', rr(600, 1100), 0, 0.7, 0.004);
        tone('sine', rr(110, 140), t, 0.05, 0.025 * k, 80, 0.003);
      }
    },
    zing: function (t) {                      // the line singing off the reel when a fish runs
      hiss(t, 0.34, 0.05, 'bandpass', 2600, 5200, 6, 0.02);
      tone('triangle', 1500, t, 0.3, 0.028, 2700, 0.02);
    },
    musicbox: function (t) {                  // the furniture music box: a little six-note air
      var r = sfxRoot(), N = [16, 19, 24, 23, 19, 28], T = [0, 0.24, 0.48, 0.84, 1.08, 1.44];
      for (var i = 0; i < 6; i++) inst('musicbox', r + 12 + N[i], t + T[i], i === 5 ? 0.2 : 0.16);
    },
    door: function (t) {
      tone('sine', 160, t, 0.14, 0.28, 110, 0.003);
      hiss(t, 0.1, 0.08, 'lowpass', 900, 0, 0.7, 0.003);
      inst('bell', 84, t + 0.06, 0.11);
      inst('bell', 88, t + 0.19, 0.08);
    },
    donate: function (t) {
      var r = sfxRoot();
      [0, 2, 4, 7, 9, 12].forEach(function (n, i) { inst('kalimba', r + 12 + n, t + i * 0.09, 0.22); });
      inst('bell', r + 24, t + 0.6, 0.12);
    },
    chime: function (t) {
      var r = sfxRoot();
      inst('bell', r + 24, t, 0.2);
      inst('bell', r + 31, t + 0.12, 0.1);
    }
  };

  // ---------------------------------------------------------------- scheduler
  function tick() {
    timer = null;
    if (!ctx || hidden) return;
    var now = ctx.currentTime;
    stats.ticks++;
    try {
      musicTick(now);
      placeTick(now);
      ambTick(now);
      reelTick(now);
    } catch (e) {
      if (window.console) console.warn('NNAudio tick', e);
    }
    timer = setTimeout(tick, TICK_MS);
  }
  function startTimer() { if (!timer && ctx && !hidden) timer = setTimeout(tick, TICK_MS); }
  function stopTimer() { if (timer) { clearTimeout(timer); timer = null; } }

  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('visibilitychange', function () {
      hidden = !!document.hidden;
      if (!ctx) return;
      if (hidden) {
        stopTimer();
        try { var sp = ctx.suspend(); if (sp && sp.catch) sp.catch(function () {}); } catch (e) { /* ignore */ }
      } else {
        try { var p = ctx.resume(); if (p && p.catch) p.catch(function () {}); } catch (e) { /* ignore */ }
        var now = ctx.currentTime;
        for (var i = 0; i < players.length; i++) if (players[i].next < now) players[i].next = now + 0.05;
        startTimer();
      }
    });
  }

  // ---------------------------------------------------------------- API
  function unlock() {
    if (!ctx) {
      if (!build()) return;
      try {                                   // iOS: play a silent buffer inside the gesture
        var s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, 22050);
        s.connect(ctx.destination); s.start(0);
      } catch (e) { /* ignore */ }
      readPlace();
      placeTargets(ctx.currentTime, true);
      if (prefs.music) {
        bus.music.gain.value = MUSIC_LEVEL;
        startMood(2.5);
      }
    }
    if (ctx.state !== 'running') {
      try { var p = ctx.resume(); if (p && p.catch) p.catch(function () {}); } catch (e) { /* ignore */ }
    }
    startTimer();
  }

  function setScene(o) {
    if (!o) return;
    var part = o.part != null ? partName(o.part) : scene.part;
    var season = o.season != null ? seasonIndex(o.season) : scene.season;
    var moodChanged = part !== scene.part || season !== scene.season;
    scene.part = part;
    scene.season = season;
    if (o.weather != null) scene.weather = String(o.weather).toLowerCase();
    if (o.sea != null) scene.sea = clamp(num(o.sea, 0), 0, 1);
    if (o.river != null) scene.river = clamp(num(o.river, 0), 0, 1);
    if (o.indoors != null) scene.indoors = !!o.indoors;
    if (!ctx) return;
    if (moodChanged) startMood(FADE);
    applyAmb(false);
  }

  var SFX_GAP = { zing: 0.5, musicbox: 3 };
  function sfx(name, opt) {
    if (!ctx || !prefs.sound || hidden) return;
    var f = SFX[name];
    if (!f) return;
    var now = ctx.currentTime;
    if (lastSfx[name] && now - lastSfx[name] < (SFX_GAP[name] || 0.03)) return;   // drop accidental per-frame repeats
    lastSfx[name] = now;
    stats.sfx++;
    try { f(now + 0.01, opt); } catch (e) { if (window.console) console.warn('NNAudio sfx', name, e); }
  }

  function reel(on, tension) {
    reelState.on = !!on && prefs.sound;
    reelState.tension = clamp(num(tension, 0), 0, 1);
    if (!ctx) return;
    if (reelState.on) reelStart(); else reelStop();
  }

  function music(on) {
    prefs.music = !!on;
    savePrefs();
    if (!ctx) return;
    smooth(bus.music.gain, prefs.music ? MUSIC_LEVEL : 0, 0.3);
    if (prefs.music) startMood(2); else stopMusic(1);
  }

  function sound(on) {
    prefs.sound = !!on;
    savePrefs();
    if (!ctx) return;
    smooth(bus.sfx.gain, prefs.sound ? SFX_LEVEL : 0, 0.1);
    if (!prefs.sound) reel(false, 0);
    place.lvl = -1;                          // the place bus follows the Sound switch at once
    placeTargets(ctx.currentTime, false);
  }

  window.NNAudio = {
    unlock: unlock,
    setScene: setScene,
    sfx: sfx,
    reel: reel,
    music: music,
    sound: sound,
    state: function () { return { music: prefs.music, sound: prefs.sound }; },
    musicbox: true,
    where: where,
    force: function (k) { forced = k || null; place.pollAt = 0; },
    render: render,
    places: function () { return { PLACES: PLACES, POINTS: POINTS, COLOURS: COLOURS, BEDS: BEDS, EV: EV }; },
    debug: function () {
      return {
        ctx: ctx ? ctx.state : 'none', time: ctx ? +ctx.currentTime.toFixed(2) : 0,
        notes: stats.notes, ticks: stats.ticks, sfx: stats.sfx, ambEvents: stats.ambEvents,
        moods: stats.moods, skipped: stats.skipped, voices: VC.n, players: players.length,
        cachedNotes: Object.keys(instCache).length, scene: JSON.parse(JSON.stringify(scene)),
        place: where()
      };
    }
  };
})();
