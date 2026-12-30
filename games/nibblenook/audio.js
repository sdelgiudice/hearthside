// Nibble Nook audio: everything synthesized with Web Audio (no files, no libraries).
// Exposes window.NNAudio (see BUILD_API.md, "audio.js").
//   NNAudio.unlock()                      call on a user gesture (iOS); safe to call often
//   NNAudio.setScene({part, weather, season, sea, river, indoors})   cheap every frame
//   NNAudio.sfx(name)                     one-shot effects
//   NNAudio.reel(on, tension0to1)         continuous reel ratchet + line strain
//   NNAudio.music(on) / NNAudio.sound(on) toggles (saved in localStorage 'nibblenook-audio')
//   NNAudio.state()                       -> {music, sound}
//   NNAudio.debug()                       -> scheduler counters (for testing)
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

  // ---------------------------------------------------------------- state
  var ctx = null;
  var bus = {};                             // graph nodes
  var noiseW = null, noiseB = null, clickBufs = [];
  var timer = null;
  var hidden = typeof document !== 'undefined' && !!document.hidden;
  var scene = { part: 'day', weather: 'sunny', season: 0, sea: 0, river: 0, indoors: false };
  var players = [];
  var curRoot = 60;
  var voices = 0;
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
    var now = ctx.currentTime;
    param.cancelScheduledValues(now);
    param.setValueAtTime(param.value, now);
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
  var INST_DUR = { guitar: 2.0, uke: 1.3, kalimba: 1.8, marimba: 1.1, bass: 1.6, bell: 2.4 };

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
    if (instCache[key]) return instCache[key];
    var sr = INST_SR, f = mtof(midi), n = Math.floor(sr * (INST_DUR[kind] || 1.5));
    var d = new Float32Array(n);
    if (kind === 'guitar') ksPluck(d, f, sr, { bright: 0.45, loss: 0.9985, pos: 0.18, tau: 1.0 });
    else if (kind === 'uke') ksPluck(d, f, sr, { bright: 0.6, loss: 0.995, pos: 0.22, tau: 0.5 });
    else if (kind === 'bass') additive(d, f, sr, [[1, 1, 0.6], [2, 0.22, 0.25], [3, 0.07, 0.12]], 0.006);
    else if (kind === 'kalimba') additive(d, f, sr, [[1, 1, 0.9], [5.4, 0.16, 0.05], [8.9, 0.05, 0.02]], 0.002);
    else if (kind === 'marimba') additive(d, f, sr, [[1, 1, 0.42], [4, 0.26, 0.09], [9.9, 0.05, 0.025]], 0.0015);
    else additive(d, f, sr, [[1, 1, 1.4], [2.76, 0.4, 0.5], [5.4, 0.2, 0.22], [8.93, 0.08, 0.1]], 0.002); // bell
    finish(d, sr);
    var buf = ctx.createBuffer(1, n, sr);
    buf.getChannelData(0).set(d);
    instCache[key] = buf;
    return buf;
  }

  function playBuf(buf, t, gain, dest, rate, important) {
    if ((voices >= MAX_VOICES && !important) || voices >= MAX_VOICES + 10) { stats.skipped++; return null; }
    var s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = buf;
    if (rate) s.playbackRate.value = rate;
    g.gain.value = gain;
    s.connect(g); g.connect(dest);
    voices++;
    s.onended = function () { voices--; s.disconnect(); g.disconnect(); };
    s.start(Math.max(t, ctx.currentTime));
    return s;
  }

  // ---------------------------------------------------------------- graph
  function build() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try { ctx = new AC(); } catch (e) { ctx = null; return false; }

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
    this.rng = mulberry(((Date.now() / 1000) | 0) * 31 + part.length * 977 + season * 131);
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
    while (midi > 98) midi -= 12;
    if (playBuf(instBuf(kind, midi), t, g, ch, 0, !!prio)) stats.notes++;
  };

  Player.prototype.doStep = function (t) {
    var m = this.m, r = this.rng, s = this.step, steps = this.steps, root = m.root;
    t += (r() - 0.5) * 0.012;                                // gentle humanize
    if (s === 0) {
      if (this.secBar >= this.secLen) this.newSection();
      this.chord = chordOf(this.breath ? m.home : this.prog[this.secBar % 4]);
    }
    var c = this.chord;

    if (this.breath) {                                       // near-silence: a soft note now and then
      if (s === 0 && r() < 0.6) this.note(m.comp, root + (r() < 0.5 ? c[0] : c[2]), t, m.compG * 0.8, this.comp);
      else if (s === steps - 2 && r() < 0.22) this.note('kalimba', root + 12 + c[1 + Math.floor(r() * 2)], t, m.leadG * 0.5, this.lead);
      return;
    }

    // bass
    if (s === 0 && r() < m.bassP) this.note('bass', root - 12 + c[0], t, m.bassG * (0.85 + 0.15 * r()), this.bassCh, true);
    else if (m.beats === 4 && s === 4 && r() < m.bassP * 0.4) this.note('bass', root - 12 + c[2], t, m.bassG * 0.7, this.bassCh);

    // comping
    var g = m.compG * (0.85 + 0.15 * r()), i, notes;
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

    // melody
    var phrase = Math.floor(this.secBar / 4), pb = this.secBar % 4;
    if (phrase === this.restPhrase) return;
    var ev = pb === 3 ? this.motifB[s] : this.motif[(pb % 2) * steps + s];
    if (!ev) return;
    var idx = clamp(ev.i + (phrase === 1 ? this.shift : 0), 0, PENTA.length - 1);
    if (ev.strong) idx = snapToChord(idx, c);
    this.note(m.lead, root + PENTA[idx], t, m.leadG * ev.v * (s === 0 ? 1 : 0.88), this.lead, true);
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
    t.sea = 0.3 * scene.sea;
    t.river = 0.55 * scene.river;
    t.rain = w === 'rain' ? 0.13 : w === 'storm' ? 0.2 : 0;
    t.wind = w === 'fog' ? 0.28 : w === 'snow' ? 0.34 : w === 'storm' ? 0.4 : w === 'cloudy' ? 0.08 : 0;
    var bw = { sunny: 1, cloudy: 0.8, fog: 0.4, rain: 0.15, storm: 0, snow: 0.2 }[w];
    if (bw == null) bw = 1;
    t.birds = (part === 'morning' ? 0.4 : part === 'day' ? 0.18 : part === 'evening' ? 0.04 : 0) * bw * (se === 3 ? 0.4 : 1);
    var cw = (w === 'rain' ? 0.2 : (w === 'storm' || w === 'snow') ? 0 : 1);
    t.crickets = (part === 'night' ? 1 : (part === 'evening' && se === 1) ? 0.4 : 0) * cw * (se === 3 ? 0 : 1);
    t.storm = w === 'storm';
    return t;
  }

  function applyAmb(force) {
    if (!ctx) return;
    var t = ambTargets(), on = prefs.sound;
    if (force || Math.abs(t.sea - amb.sea) > 0.004) { smooth(bus.seaLvl.gain, t.sea, 0.8); amb.sea = t.sea; }
    if (force || Math.abs(t.river - amb.river) > 0.006) { smooth(bus.rivLvl.gain, t.river, 0.8); amb.river = t.river; }
    if (force || t.rain !== amb.rain) { smooth(bus.rainLvl.gain, t.rain, 1.5); amb.rain = t.rain; }
    if (force || t.wind !== amb.wind) { smooth(bus.windLvl.gain, t.wind, 1.5); amb.wind = t.wind; }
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
    step: function (t) {
      hiss(t, rr(0.05, 0.08), rr(0.04, 0.075), 'lowpass', rr(600, 1100), 0, 0.7, 0.004);
      tone('sine', rr(110, 140), t, 0.05, 0.025, 80, 0.003);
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
      applyAmb(true);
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

  function sfx(name) {
    if (!ctx || !prefs.sound || hidden) return;
    var f = SFX[name];
    if (!f) return;
    var now = ctx.currentTime;
    if (lastSfx[name] && now - lastSfx[name] < 0.03) return;   // drop accidental per-frame repeats
    lastSfx[name] = now;
    stats.sfx++;
    try { f(now + 0.01); } catch (e) { if (window.console) console.warn('NNAudio sfx', name, e); }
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
    applyAmb(false);
  }

  window.NNAudio = {
    unlock: unlock,
    setScene: setScene,
    sfx: sfx,
    reel: reel,
    music: music,
    sound: sound,
    state: function () { return { music: prefs.music, sound: prefs.sound }; },
    debug: function () {
      return {
        ctx: ctx ? ctx.state : 'none', time: ctx ? +ctx.currentTime.toFixed(2) : 0,
        notes: stats.notes, ticks: stats.ticks, sfx: stats.sfx, ambEvents: stats.ambEvents,
        moods: stats.moods, skipped: stats.skipped, voices: voices, players: players.length,
        cachedNotes: Object.keys(instCache).length, scene: JSON.parse(JSON.stringify(scene))
      };
    }
  };
})();
