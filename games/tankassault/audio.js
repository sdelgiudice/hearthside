'use strict';
/* ============ Tank Assault: sound ============
   Everything is made on the spot with the Web Audio API: no sound files.
   Military drums and low brass that build as the enemy closes in, plus guns, blasts and treads. */
var TA = globalThis.TA || (globalThis.TA = {});
(function () {
  const A = TA.A = { on: { sfx: true, music: true } };
  let ac = null, master, sfxG, musG, noiseBuf, timer = null, step = 0, nextT = 0, mode = null, heat = 0, era = 1;
  A.init = function () {                       // call from a tap or key press
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    ac = new C(); master = ac.createDynamicsCompressor(); master.connect(ac.destination);
    sfxG = ac.createGain(); sfxG.connect(master); musG = ac.createGain(); musG.connect(master);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    A.apply(); if (mode) start();
  };
  A.apply = function () { if (!ac) return; sfxG.gain.value = A.on.sfx ? .9 : 0; musG.gain.value = A.on.music ? .5 : 0; };
  A.suspend = v => { if (ac) v ? ac.suspend() : ac.resume(); };
  function noise(t, dur, f0, f1, vol, out, type) {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noiseBuf; s.loop = true;
    f.type = type || 'lowpass'; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    s.connect(f); f.connect(g); g.connect(out || sfxG); s.start(t, Math.random()); s.stop(t + dur + .02);
  }
  function tone(t, dur, f0, f1, vol, type, out, att) {
    const o = ac.createOscillator(), g = ac.createGain(); o.type = type || 'sine';
    o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + (att || .008)); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    o.connect(g); g.connect(out || sfxG); o.start(t); o.stop(t + dur + .02);
  }
  function brass(t, dur, f, vol) {             // two detuned saws through a soft filter
    const g = ac.createGain(), fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(300, t); fl.frequency.linearRampToValueAtTime(1100, t + .08); fl.frequency.linearRampToValueAtTime(600, t + dur);
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + .05); g.gain.setValueAtTime(vol, t + dur * .7); g.gain.linearRampToValueAtTime(.0001, t + dur);
    for (const d of [-6, 6]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = d; o.connect(fl); o.start(t); o.stop(t + dur + .02); }
    fl.connect(g); g.connect(musG);
  }
  A.sfx = function (n, k) {
    if (!ac || !A.on.sfx || ac.state !== 'running') return; const t = ac.currentTime; k = k || 1; const out = n === 'streak' || n === 'win' || n === 'lose' || n === 'wave' ? null : null;
    if (n === 'shot') { noise(t, .28, 2400, 200, .7 * k); tone(t, .22, 150, 40, .8 * k); }
    else if (n === 'boom') { noise(t, .5 + k * .4, 900, 60, .9); tone(t, .4 + k * .3, 90, 28, .9); noise(t + .05, .9, 300, 80, .3); }
    else if (n === 'hit') { tone(t, .09, 820, 600, .25, 'square'); tone(t, .12, 1240, 900, .18, 'square'); noise(t, .08, 5000, 1500, .3, null, 'highpass'); }
    else if (n === 'click') tone(t, .04, 900, 700, .14, 'triangle');
    else if (n === 'deny') tone(t, .14, 160, 110, .22, 'square');
    else if (n === 'deploy') { tone(t, .1, 220, 330, .25, 'triangle'); tone(t + .09, .16, 330, 495, .25, 'triangle'); noise(t, .2, 600, 200, .25); }
    else if (n === 'repair') for (let i = 0; i < 4; i++) noise(t + i * .06, .04, 3000, 2000, .25, null, 'bandpass');
    else if (n === 'cash') { tone(t, .1, 1320, 1320, .16, 'triangle'); tone(t + .07, .2, 1760, 1760, .16, 'triangle'); }
    else if (n === 'treads') { noise(t, 1, 160, 90, .5); for (let i = 0; i < 10; i++) noise(t + i * .09, .05, 1800, 900, .07, null, 'bandpass'); }
    else if (n === 'leak') { tone(t, .22, 520, 520, .25, 'square'); tone(t + .24, .3, 390, 390, .25, 'square'); }
    else if (n === 'wave') { for (let i = 0; i < 8; i++) noise(t + i * .045, .05, 4000, 1800, .12 + i * .03, null, 'highpass'); brass(t + .36, .5, 146.8, .3); brass(t + .36, .5, 220, .22); }
    else if (n === 'win') [[0, 196], [.18, 261.6], [.36, 329.6], [.54, 392], [.9, 523.2]].forEach(([d, f], i) => { brass(t + d, i === 4 ? 1.1 : .22, f, .34); if (i === 4) { brass(t + d, 1.1, 392, .2); brass(t + d, 1.1, 329.6, .2); } });
    else if (n === 'lose') [[0, 220], [.4, 196], [.8, 174.6], [1.2, 146.8]].forEach(([d, f], i) => brass(t + d, i === 3 ? 1.4 : .45, f, .3));
    else if (n === 'bomb') tone(t, .5, 900, 300, .12, 'sine');
    else if (n === 'clang') { tone(t, .22, 1480, 1320, .2, 'square'); tone(t, .3, 2210, 1980, .12, 'square'); tone(t, .18, 180, 70, .5); noise(t, .07, 6000, 2400, .3, null, 'highpass'); }
    else if (n === 'streak') { const f = 196 * Math.pow(2, Math.min(8, k) * 2 / 12); brass(t, .34, f, .3); brass(t, .34, f * 1.5, .2); noise(t, .08, 5000, 2400, .16, null, 'highpass'); }
    else if (n === 'star') { tone(t, .5, 880 * k, 880 * k, .2, 'triangle'); tone(t, .6, 1320 * k, 1320 * k, .12, 'triangle'); tone(t, .2, 110, 50, .45); }
    else if (n === 'count') tone(t, .03, 1200, 1000, .06, 'triangle');
  };

  /* ---------- music ---------- */
  const N = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const hz = (n, o) => 440 * Math.pow(2, (N[n[0]] + (n[1] === 'b' ? -1 : n[1] === '#' ? 1 : 0) - 9) / 12 + (o - 4));
  const TUNE = {
    1: { bpm: 88, bass: ['D', 'D', 'G', 'D', 'Bb', 'G', 'Bb', 'A'], mel: ['D3', '', '', 'A2', 'D3', '', 'F3', '', 'G3', '', 'F3', 'E3', 'D3', '', '', '', 'Bb2', '', '', 'F3', 'G3', '', 'A3', '', 'Bb3', 'A3', 'G3', 'E3', 'A3', '', '', ''] },
    2: { bpm: 104, bass: ['E', 'E', 'C', 'D', 'E', 'G', 'C', 'B'], mel: ['E3', '', 'B2', 'E3', 'G3', '', 'F#3', 'E3', 'C3', '', 'E3', 'G3', 'A3', '', 'F#3', '', 'B3', '', 'A3', 'G3', 'B3', '', 'D4', '', 'C4', 'B3', 'A3', 'G3', 'F#3', '', 'B2', ''] },
    0: { bpm: 72, bass: ['D', 'Bb', 'F', 'A', 'D', 'G', 'Bb', 'A'], mel: ['A3', '', '', '', 'F3', '', 'D3', '', 'C3', '', '', 'F3', 'E3', '', '', '', 'D3', '', 'F3', '', 'G3', '', '', 'Bb3', 'A3', '', 'G3', '', 'A3', '', '', ''] }
  };
  function sched() {
    if (!ac || !mode) return;
    const T = TUNE[mode === 'menu' ? 0 : era], sp = 60 / T.bpm / 4;
    while (nextT < ac.currentTime + .25) {
      const s = step % 16, bar = Math.floor(step / 16) % 8, beat = Math.floor(step / 4) % 32, t = nextT, battle = mode === 'battle';
      if (battle) {
        if (s === 0 || s === 8 || (heat > .6 && s === 6)) { tone(t, .22, 110, 42, .55, 'sine', musG); }                      // bass drum
        const sn = [0, 0, 0, 0, 1, 0, 0, .35, 0, 0, .3, .4, 1, 0, .35, .5][s] * (heat > .3 || s % 4 === 0 ? 1 : .5);          // snare with ruffs
        if (sn) { noise(t, .09, 5200, 2400, .2 * sn, musG, 'highpass'); tone(t, .05, 220, 180, .1 * sn, 'triangle', musG); }
        if (heat > .75 && s % 2 === 1) noise(t, .03, 7000, 5000, .05, musG, 'highpass');
      } else if (s === 0 && bar % 2 === 0) tone(t, .5, 73, 55, .3, 'sine', musG);
      if (s === 0 || (s === 8 && battle)) { const b = T.bass[bar]; brass(t, sp * (battle ? 6 : 14), hz(b, 2), battle ? .2 : .14); }
      if (s % 4 === 0 && (!battle || heat > .25)) { const m = T.mel[beat]; if (m) { let d = 1; while (d < 4 && !T.mel[(beat + d) % 32]) d++; brass(t, sp * 4 * d * .92, hz(m.slice(0, -1), +m.slice(-1)), battle ? .13 + heat * .1 : .16); } }
      if (s === 0 && bar === 0 && battle && heat > .5) tone(t, 1.2, 73.4, 70, .4, 'sine', musG);                               // timpani
      nextT += sp; step++;
    }
  }
  function start() { if (!ac || timer) return; nextT = ac.currentTime + .1; step = 0; timer = setInterval(sched, 60); }
  A.music = function (m, e) { if (e) era = e; if (m === mode) return; mode = m; step = 0; if (ac) { nextT = ac.currentTime + .1; start(); } };
  A.heat = v => { heat = heat + (Math.max(0, Math.min(1, v)) - heat) * .5; };
})();
