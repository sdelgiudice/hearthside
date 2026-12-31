'use strict';
/* ============ No Gimmes: sound ============ All sounds are made on the spot (no audio files). */
const Snd = (() => {
  let ac = null, out = null, muted = false, birdT = null;
  function ctx() { if (!ac) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ac = new A(); out = ac.createGain(); out.gain.value = muted ? 0 : .8; out.connect(ac.destination); } return ac; }
  function unlock() { const c = ctx(); if (c && c.state === 'suspended') c.resume().catch(() => {}); }
  function tone(f, d, o) { const c = ctx(); if (!c || muted || c.state !== 'running') return; o = o || {}; const t = c.currentTime + (o.at || 0), os = c.createOscillator(), g = c.createGain();
    os.type = o.type || 'sine'; os.frequency.setValueAtTime(f, t); if (o.to) os.frequency.exponentialRampToValueAtTime(o.to, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(o.vol || .2, t + .005); g.gain.exponentialRampToValueAtTime(.0005, t + d); os.connect(g); g.connect(out); os.start(t); os.stop(t + d + .02); }
  function noise(d, o) { const c = ctx(); if (!c || muted || c.state !== 'running') return; o = o || {}; const t = c.currentTime + (o.at || 0), n = Math.max(1, c.sampleRate * d | 0), buf = c.createBuffer(1, n, c.sampleRate), a = buf.getChannelData(0); for (let i = 0; i < n; i++) a[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = buf; f.type = o.type || 'lowpass'; f.frequency.setValueAtTime(o.f || 1200, t); if (o.fTo) f.frequency.exponentialRampToValueAtTime(o.fTo, t + d); g.gain.setValueAtTime(o.vol || .2, t); g.gain.exponentialRampToValueAtTime(.0005, t + d); s.connect(f); f.connect(g); g.connect(out); s.start(t); }
  /* ---- soundtrack: small made-up tunes, one per place. Notes are scheduled a quarter second ahead. ---- */
  const TRACKS = {
    menu: { bpm: 92, key: 57, style: 'lounge', prog: [[0, 4, 7, 11], [9, 12, 16, 19], [2, 5, 9, 12], [7, 11, 14, 17]] },
    pines: { bpm: 80, key: 55, style: 'lounge', prog: [[0, 4, 7, 11], [5, 9, 12, 16], [0, 4, 7, 11], [7, 11, 14, 16]] },
    park: { bpm: 86, key: 53, style: 'lounge', prog: [[0, 4, 7, 9], [2, 5, 9, 12], [7, 10, 14, 17], [0, 4, 7, 11]] },
    club: { bpm: 118, key: 60, style: 'jaunty', prog: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]] },
    trick: { bpm: 128, key: 62, style: 'jaunty', prog: [[0, 4, 7], [10, 14, 17], [5, 9, 12], [7, 11, 14]] },
    dino: { bpm: 104, key: 50, style: 'tribal', prog: [[0, 3, 7], [0, 3, 7], [8, 12, 15], [10, 14, 17]] },
    house: { bpm: 112, key: 65, style: 'jaunty', prog: [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]] },
    pirate: { bpm: 96, key: 50, style: 'tribal', prog: [[0, 3, 7], [10, 14, 17], [8, 12, 15], [7, 10, 14]] },
    space: { bpm: 72, key: 52, style: 'lounge', prog: [[0, 3, 7, 10], [8, 12, 15, 19], [3, 7, 10, 14], [10, 14, 17, 20]] },
    links: { bpm: 84, key: 50, style: 'lounge', prog: [[0, 4, 7, 11], [7, 11, 14, 16], [9, 12, 16, 19], [5, 9, 12, 16]] },
    canyon: { bpm: 90, key: 52, style: 'lounge', prog: [[0, 3, 7, 10], [5, 8, 12, 15], [10, 14, 17, 20], [7, 10, 14, 17]] },
    island: { bpm: 104, key: 58, style: 'jaunty', prog: [[0, 4, 7], [5, 9, 12], [0, 4, 7], [7, 11, 14]] },
    arcade: { bpm: 132, key: 57, style: 'jaunty', prog: [[0, 3, 7], [8, 12, 15], [3, 7, 10], [10, 14, 17]] },
    candy: { bpm: 124, key: 67, style: 'jaunty', prog: [[0, 4, 7], [5, 9, 12], [2, 5, 9], [7, 11, 14]] },
    yeti: { bpm: 92, key: 52, style: 'tribal', prog: [[0, 3, 7], [5, 8, 12], [0, 3, 7], [7, 10, 14]] },
    blossom: { bpm: 70, key: 57, style: 'lounge', prog: [[0, 2, 7, 9], [5, 7, 12, 14], [9, 12, 14, 19], [7, 9, 14, 16]] },
    aurora: { bpm: 62, key: 48, style: 'lounge', prog: [[0, 7, 14, 16], [9, 12, 16, 19], [5, 12, 16, 19], [7, 14, 17, 21]] },
    carnival: { bpm: 126, key: 60, style: 'jaunty', prog: [[0, 4, 7], [7, 11, 14], [5, 9, 12], [7, 11, 14]] },
    manor: { bpm: 76, key: 50, style: 'tense', prog: [[0, 3, 7, 10], [8, 11, 15, 18], [5, 8, 12, 15], [7, 11, 14, 17]] },
    mine: { bpm: 100, key: 52, style: 'tribal', prog: [[0, 4, 7], [5, 9, 12], [0, 4, 7], [7, 10, 14]] },
    robots: { bpm: 120, key: 54, style: 'tense', prog: [[0, 3, 7, 10], [5, 8, 12, 15], [3, 7, 10, 14], [10, 14, 17, 20]] },
    rooftops: { bpm: 88, key: 58, style: 'lounge', prog: [[0, 3, 7, 10], [5, 9, 12, 15], [8, 12, 15, 19], [10, 14, 17, 20]] },
    live: { bpm: 108, key: 52, style: 'tense', prog: [[0, 3, 7, 10], [0, 3, 7, 10], [5, 8, 12, 15], [7, 10, 14, 17]] }
  };
  let mus = null, mTrack = null, mOn = true, mStep = 0, mNext = 0, mTimer = null;
  const hz = n => 440 * Math.pow(2, (n - 69) / 12), rnd = n => { let t = (n + 0x6D2B79F5) | 0; t = Math.imul(t ^ (t >>> 15), 1 | t); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  function mnote(n, t, d, type, vol, to) { const os = ac.createOscillator(), g = ac.createGain(); os.type = type; os.frequency.setValueAtTime(hz(n), t); if (to) os.frequency.exponentialRampToValueAtTime(hz(to), t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(.0004, t + d); os.connect(g); g.connect(mus); os.start(t); os.stop(t + d + .03); }
  function mhat(t, vol) { const n = ac.sampleRate * .03 | 0, buf = ac.createBuffer(1, n, ac.sampleRate), a = buf.getChannelData(0); for (let i = 0; i < n; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / n); const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = buf; f.type = 'highpass'; f.frequency.value = 6000; g.gain.value = vol; s.connect(f); f.connect(g); g.connect(mus); s.start(t); }
  function mstep(T, i, t, spb) {
    const bar = i >> 4, s = i & 15, ch = T.prog[bar % T.prog.length], k = T.key, r = rnd(i * 7 + T.bpm), pick = () => ch[(r * 97 | 0) % ch.length], st = T.style;
    if (st === 'lounge') {
      if (s === 0) for (const c of ch) mnote(k + c, t, spb * 15, 'sine', .035);
      if (s === 0 || s === 10) mnote(k - 12 + ch[0], t, spb * 5, 'triangle', .11); if (s === 6) mnote(k - 12 + ch[2 % ch.length], t, spb * 3, 'triangle', .08);
      if ((s === 4 || s === 7 || s === 12 || s === 14) && r > .3) mnote(k + 12 + pick(), t, spb * 3, 'triangle', .05);
      if (s % 2 === 0) mhat(t, s % 8 === 4 ? .03 : .012);
    } else if (st === 'jaunty') {
      if (s % 8 === 0) { mnote(k - 12 + ch[0], t, spb * 3, 'triangle', .12); mnote(k - 24 + ch[0], t, .12, 'sine', .16, k - 36 + ch[0]); } if (s % 8 === 4) mnote(k - 12 + ch[2], t, spb * 3, 'triangle', .1);
      if (s % 4 === 2) for (const c of ch) mnote(k + c, t, .09, 'square', .014);
      if (s % 2 === 0 && r > .38) mnote(k + 12 + pick() + (r > .8 ? 12 : 0), t, spb * 1.8, 'triangle', .055);
      mhat(t, s % 4 === 2 ? .03 : .01);
    } else if (st === 'tribal') {
      if (s === 0 || s === 3 || s === 6 || s === 10 || s === 12) mnote(s === 0 ? 45 : 50 + (s % 5), t, .22, 'sine', s === 0 ? .2 : .11, 33);
      if (s === 0) mnote(k - 12 + ch[0], t, spb * 14, 'sawtooth', .022);
      if ((s === 2 || s === 5 || s === 8 || s === 11 || s === 14) && r > .3) mnote(k + 12 + pick(), t, .28, 'sine', .08);
      if (s % 2) mhat(t, .012);
    } else {
      if (s === 0 || s === 6 || s === 8) mnote(40, t, .16, 'sine', .2, 28); mhat(t, s % 4 === 2 ? .035 : .012);
      if (s === 0 || s === 3 || s === 6 || s === 10 || s === 11) mnote(k - 12 + ch[0] + (s === 11 ? 12 : 0), t, spb * 1.6, 'triangle', .11);
      if (s === 4 || s === 12) for (const c of ch) mnote(k + c, t, .14, 'sawtooth', .012);
      if (s % 2 === 0 && r > .6) mnote(k + 12 + pick(), t, spb * 1.5, 'square', .018);
    }
  }
  function msched() {
    if (!ac || ac.state !== 'running' || !mTrack || !mOn || muted || document.hidden) { mNext = 0; return; }
    const T = TRACKS[mTrack], spb = 60 / T.bpm / 4; if (mNext < ac.currentTime) mNext = ac.currentTime + .06;
    while (mNext < ac.currentTime + .28) { mstep(T, mStep, mNext + (T.style === 'lounge' && mStep % 2 ? spb * .22 : 0), spb); mStep++; mNext += spb; }
  }
  function mstart() { if (!ctx()) return; if (!mus) { mus = ac.createGain(); mus.gain.value = .55; mus.connect(out); } if (!mTimer) mTimer = setInterval(msched, 90); }
  const S = {
    music(t) { if (!TRACKS[t]) t = 'menu'; if (t !== mTrack) { mTrack = t; mStep = 0; mNext = 0; } },
    musicOn(v) { mOn = !!v; },
    unlock() { unlock(); mstart(); },
    mute(v) { muted = v; if (out) out.gain.value = v ? 0 : .8; },
    putt(p) { tone(950 + p * 500, .05, { type: 'triangle', vol: .16 + p * .22 }); noise(.035, { f: 3500, vol: .12 + p * .2 }); tone(180, .09, { vol: .1 + p * .15, to: 90 }); },
    wall(v) { const k = Math.min(1, v / 9); tone(320 + k * 120, .07, { type: 'square', vol: .04 + k * .12, to: 160 }); noise(.05, { f: 1800, vol: .06 + k * .16 }); },
    cup() { for (let i = 0; i < 5; i++) { tone(700 - i * 60, .05, { type: 'triangle', vol: .2 - i * .03, at: i * .065 + (i * i) * .004 }); noise(.03, { f: 2500, vol: .1, at: i * .065 }); } tone(240, .3, { vol: .16, at: .32, to: 180 }); },
    lip() { tone(520, .06, { type: 'triangle', vol: .14 }); noise(.04, { f: 2200, vol: .1 }); },
    splash() { noise(.5, { f: 2600, fTo: 300, vol: .32 }); tone(300, .25, { vol: .12, to: 80 }); },
    sand() { noise(.22, { f: 900, fTo: 300, vol: .22 }); },
    land(v) { tone(140, .08, { vol: Math.min(.3, v * .04), to: 70 }); noise(.04, { f: 800, vol: .1 }); },
    tunnel() { tone(500, .45, { vol: .12, to: 90 }); noise(.4, { f: 600, fTo: 150, vol: .1 }); },
    ui() { tone(660, .05, { type: 'triangle', vol: .08 }); },
    tick(p) { tone(300 + p * 500, .02, { type: 'triangle', vol: .03 }); },
    clap(n) { for (let i = 0; i < n; i++) noise(.03, { f: 1400 + Math.random() * 900, type: 'bandpass', vol: .1 + Math.random() * .08, at: .25 + i * .075 + Math.random() * .05 }); },
    groan() { tone(190, .55, { type: 'sawtooth', vol: .035, to: 120, at: .1 }); tone(240, .5, { type: 'sawtooth', vol: .025, to: 150, at: .13 }); },
    good(k) { [523, 659, 784, 1047].slice(0, 2 + k).forEach((f, i) => tone(f, .22, { type: 'triangle', vol: .1, at: .35 + i * .11 })); },
    birds(on) { clearTimeout(birdT); birdT = null; if (!on) return; const go = () => { if (!document.hidden) { const f = 2200 + Math.random() * 1600, n = 2 + (Math.random() * 3 | 0); for (let i = 0; i < n; i++) tone(f * (1 + i * .04), .07, { vol: .018, to: f * 1.25, at: i * .11 }); } birdT = setTimeout(go, 2500 + Math.random() * 6000); }; birdT = setTimeout(go, 1500); }
  };
  return S;
})();
