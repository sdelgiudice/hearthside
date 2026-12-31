'use strict';
/* ============ Pandora's Deck: music ============
   Every tune is written out here as notes and played by the browser. There are no sound files.
   PD.music.play('home' | 'free' | a land id | a land id + '!' for its guardian), .set(on), .ctx().

   How a tune is written
     step = seconds per step, bar = steps in a bar, root = the note "1" (as a MIDI number), sc = the scale.
     A part is [instrument, loudness, octave, form, bars]. The form is one letter per bar ('.' = a silent bar)
     and loops for ever. A bar is one token per step:
       1 2 3 ...  a step of the scale      _1 an octave down     ^1 an octave up     7# one key sharper
       1+5        notes together           -  keep holding       .  rest             x X  a drum hit, soft or strong
     guard = what joins in (and the faster step) when the land's guardian is across the table. */
(() => {
  const PD = window.PD = window.PD || {};
  const DOR = [0, 2, 3, 5, 7, 9, 10], MIX = [0, 2, 4, 5, 7, 9, 10], AEO = [0, 2, 3, 5, 7, 8, 10], HIRA = [0, 2, 3, 7, 8], PENT = [0, 2, 4, 7, 9];

  /* The game's own tune: a music-box waltz. Menus and lessons play it plain, free play adds a hand drum. */
  const WALTZ = { a: '5 - 4 3 - 1', b: '2 - 3 4 - -', c: '5 - 4 3 - 1', d: '2 - _7 1 - -', e: '^1 - 7 5 - 6', f: '5 - 3 4 - -', g: '3 - 2 1 - _7', h: '1 - - - - -' };
  const WALTZ_HIGH = { a: '5 - - - - -', b: '4 - - - - -', c: '5 - - - - -', d: '2 - - - - -', e: '^1 - - - - -', f: '7 - - 5 - -', g: '5 - - 2 - -', h: '1 - - - - -' };
  const home = (step, extra) => ({ step, bar: 6, root: 62, sc: DOR, gain: .25, parts: [
    ['box', .9, 1, 'abcdefgh', WALTZ],
    ['harp', .5, -1, 'dcdadfad', { d: '1 5 ^1 ^3 ^1 5', c: '_7 4 7 ^2 7 4', a: '_5 2 5 7 5 2', f: '3 7 ^3 ^5 ^3 7' }],
    ['flute', .35, 0, '........abcdefgh', WALTZ_HIGH]].concat(extra || []) });

  const TUNES = {
    home: home(.3),
    free: home(.27, [['drum', .5, 0, 'a', { a: 'X . x . x .' }], ['bass', .7, -2, 'dcdadfad', { d: '1 - - - - -', c: '_7 - - - - -', a: '_5 - - - - -', f: '3 - - - - -' }], ['shk', .25, 0, '....aaaa', { a: '. x x . x x' }]]),

    /* Greece: a lyre and a reed pipe over a hand drum, in the limping seven-count of the island dances. */
    greece: { step: .235, bar: 7, root: 62, sc: MIX, gain: .4, parts: [
      ['lyre', .8, 0, 'abcdefgh', { a: '1 - 2 3 - 2 -', b: '3 - 4 5 - 5 -', c: '6 - 5 4 - 3 -', d: '2 - 3 2 - - -', e: '5 - 6 7 - 6 5', f: '6 - 5 4 - 5 -', g: '3 - 4 3 - 2 -', h: '1 - - 1 - - -' }],
      ['harp', .5, -1, 'ddgaagdd', { d: '1 . . 5 . ^1 .', g: '4 . . ^1 . ^4 .', a: '5 . . ^2 . ^5 .' }],
      ['flute', .4, 1, '........abcdefgh', { a: '1 - 2 3 - 2 -', b: '3 - 4 5 - 5 -', c: '6 - 5 4 - 3 -', d: '2 - 3 2 - - -', e: '5 - 6 7 - 6 5', f: '6 - 5 4 - 5 -', g: '3 - 4 3 - 2 -', h: '1 - - - - - -' }],
      ['drum', .4, 0, 'a', { a: 'X . . x . x .' }]],
      guard: { step: .2, parts: [['bass', .8, -2, 'ddgaagdd', { d: '1 - - 1 - 1 -', g: '4 - - 4 - 4 -', a: '5 - - 5 - 5 -' }], ['shk', .3, 0, 'a', { a: 'x x x x x x x' }], ['tak', .3, 0, 'a', { a: '. . x . x . x' }], ['drum', .4, 0, 'ab', { a: 'X . . . . . .', b: 'X . . X . X x' }]] } },

    /* The Norse north: a low drone, a horn calling across the fjord, one slow deep drum. */
    north: { step: .45, bar: 8, root: 57, sc: AEO, gain: .36, parts: [
      ['drone', .5, -1, 'a', { a: '1+5 - - - - - - -' }],
      ['horn', .6, 0, 'abcdefgh', { a: '1 - - - 5 - - -', b: '4 - 5 - 3 - - -', c: '1 - - - 5 - - -', d: '7 - 6 - 5 - - -', e: '^1 - - - 7 - 5 -', f: '6 - - - 5 - - -', g: '4 - 3 - 2 - 3 -', h: '1 - - - - - - -' }],
      ['harp', .45, -1, 'a', { a: '1 . 5 . ^1 . 5 .' }],
      ['drum', .5, 0, 'a', { a: 'X . . . . . x .' }]],
      guard: { step: .36, parts: [['drum', .6, 0, 'ab', { a: 'X . x . X . x .', b: 'X . x . X . x x' }], ['bass', .8, -2, 'a', { a: '1 . 1 . 1 . 1 .' }], ['lyre', .4, 0, 'ab', { a: '1 5 1 5 1 5 1 5', b: '1 5 1 5 7 5 6 5' }]] } },

    /* The Celtic isles: a whistle jig over a harp and a frame drum. */
    isles: { step: .19, bar: 6, root: 64, sc: DOR, gain: .25, parts: [
      ['flute', .55, 1, 'abcdefgh', { a: '1 - 2 3 - 5', b: '4 - 3 2 - _7', c: '1 - 2 3 5 7', d: '5 - 4 5 - -', e: '^1 - 7 5 - 7', f: '5 - 4 3 - 2', g: '3 5 3 2 4 2', h: '1 - - 1 - -' }],
      ['harp', .6, -1, 'edeeegme', { e: '1 . 5 ^1 . 5', d: '_7 . 4 7 . 4', g: '3 . 7 ^3 . 7', m: '1 . 5 _7 . 4' }],
      ['drum', .35, 0, 'a', { a: 'X . x x . x' }]],
      guard: { step: .168, parts: [['bass', .8, -2, 'edeeegme', { e: '1 - - 1 - -', d: '_7 - - _7 - -', g: '3 - - 3 - -', m: '1 - - _7 - -' }], ['tak', .3, 0, 'a', { a: '. x x . x x' }], ['drum', .45, 0, 'ab', { a: 'X . . X . .', b: 'X . . X x x' }], ['lyre', .35, 0, 'edeeegme', { e: '1 5 1 5 1 5', d: '_7 4 _7 4 _7 4', g: '3 7 3 7 3 7', m: '1 5 1 _7 4 _7' }]] } },

    /* Japan: a plucked koto with long flute notes in the gaps, and a great drum for the guardian. */
    japan: { step: .4, bar: 8, root: 57, sc: HIRA, gain: .5, parts: [
      ['koto', .8, 0, 'abcdefgh', { a: '1 . 4 . 5 4 3 .', b: '2 . 1 . . . . .', c: '4 . 5 . 6 . 5 4', d: '3 . 2 . 1 . . .', e: '6 . . 5 4 . 3 .', f: '4 . 3 2 1 . . .', g: '_4 . 1 . 2 3 2 .', h: '1 . . . 1+4 . . .' }],
      ['flute', .45, 1, '.b.d.f.h', { b: '. . . . 4 - - -', d: '. . . . 1 - - -', f: '. . . . 5 - 4 -', h: '. . . . . . 1 -' }],
      ['bass', .6, -1, 'ab', { a: '1 . . . . . . .', b: '_4 . . . . . . .' }]],
      guard: { step: .33, parts: [['drum', .7, 0, 'ab', { a: 'X . . x . . x .', b: 'X . x . X . x x' }], ['drone', .4, -1, 'a', { a: '1+4 - - - - - - -' }], ['tak', .3, 0, 'ab', { a: '. . x . . x . .', b: '. x . x . x . .' }]] } },

    /* Anansi's forest: thumb piano and wooden keys going round each other, with a shaker. */
    forest: { step: .2, bar: 12, root: 65, sc: PENT, gain: .45, parts: [
      ['mar', .6, 0, 'aaba', { a: '1 . 3 4 . 3 1 . 3 4 . 5', b: '2 . 4 5 . 4 2 . 4 5 . 6' }],
      ['kal', .7, 1, '....abcdabcd', { a: '4 . . 5 . 4 3 . . 1 . .', b: '3 . . 4 . 3 2 . . . . .', c: '4 . . 5 . 6 5 . . 4 . 3', d: '2 . 3 . 1 . . . . . . .' }],
      ['bass', .7, -1, 'aaba', { a: '1 . . . . . _4 . . . . .', b: '2 . . . . . _5 . . . . .' }],
      ['shk', .22, 0, 'a', { a: 'x . x x . x x . x x . x' }],
      ['drum', .35, 0, 'a', { a: 'X . . x . . X . x x . .' }]],
      guard: { step: .175, parts: [['drum', .5, 0, 'ab', { a: 'X . . . . . X . . . . .', b: 'X . . X . . X . X X . x' }], ['tak', .3, 0, 'a', { a: '. . x . . x . . x . . x' }], ['mar', .4, 1, 'aaba', { a: '. 4 . . 3 . . 4 . . 3 .', b: '. 5 . . 4 . . 5 . . 4 .' }]] } },

    /* The bottom of the box: a slow, lonely music box. */
    box: { step: .42, bar: 6, root: 69, sc: AEO, gain: .4, parts: [
      ['box', .8, 0, 'abcdefgh', { a: '1 . 3 . 5 .', b: '6 . 5 . 3 .', c: '1 . 3 . 5 .', d: '6 . 5 . _7# .', e: '^1 . 7 . 5 .', f: '6 . 4 . 5 .', g: '3 . 2 . _7# .', h: '1 . . . . .' }],
      ['drone', .35, -2, 'a', { a: '1+5 - - - - -' }],
      ['harp', .35, -1, '........aaaaaaaa', { a: '1 . . 5 . .' }]] },

    /* Hope: the game's own waltz again, but in the sunshine, with everybody playing. */
    'box!': { step: .25, bar: 6, root: 62, sc: MIX, gain: .25, parts: [
      ['box', .8, 1, 'abcdefgh', WALTZ],
      ['flute', .5, 1, '........abcdefgh', WALTZ],
      ['harp', .55, -1, 'dcdadgad', { d: '1 5 ^1 ^3 ^1 5', c: '_7 4 7 ^2 7 4', a: '_5 2 5 7 5 2', g: '4 ^1 ^4 ^6 ^4 ^1' }],
      ['horn', .4, 0, '................abcdefgh', WALTZ_HIGH],
      ['bass', .8, -2, 'dcdadgad', { d: '1 - - 1 - -', c: '_7 - - _7 - -', a: '_5 - - _5 - -', g: '4 - - 4 - -' }],
      ['drum', .5, 0, 'aaab', { a: 'X . x . x .', b: 'X . x x x x' }],
      ['shk', .25, 0, 'a', { a: '. x x . x x' }]] }
  };

  /* ---------- reading the notes ---------- */
  function pitch(tok, T, oct) {
    while (tok[0] === '_') { oct--; tok = tok.slice(1); } while (tok[0] === '^') { oct++; tok = tok.slice(1); }
    const d = parseInt(tok, 10) - 1, n = T.sc.length; if (!(d >= 0)) throw new Error('bad note "' + tok + '"');
    return T.root + 12 * (oct + Math.floor(d / n)) + T.sc[d % n] + (tok.endsWith('#') ? 1 : tok.endsWith('b') ? -1 : 0);
  }
  const DRUMS = { drum: 1, tak: 1, shk: 1 };
  function bar(str, T, inst, oct) {
    const tk = str.trim().split(/\s+/); if (tk.length !== T.bar) throw new Error('a bar of ' + tk.length + ', not ' + T.bar + ': ' + str);
    return tk.map((t, i) => { if (t === '.' || t === '-') return null; let len = 1; while (tk[i + len] === '-') len++;
      return DRUMS[inst] ? { v: t === 'X' ? 1 : .55, len } : { n: t.split('+').map(x => 440 * Math.pow(2, (pitch(x, T, oct) - 69) / 12)), len }; });
  }
  const made = {};
  function tune(k) {
    if (made[k]) return made[k];
    let T = TUNES[k]; if (!T && k.endsWith('!')) { const B = TUNES[k.slice(0, -1)]; if (B && B.guard) T = { ...B, step: B.guard.step, parts: B.parts.concat(B.guard.parts), guarded: 1 }; }
    if (!T) return null;
    return made[k] = { ...T, parts: T.parts.map(([inst, vol, oct, form, bars]) => { const b = {}; for (const c of new Set(form)) if (c !== '.') { if (!bars[c]) throw new Error(k + ': no bar "' + c + '"'); b[c] = bar(bars[c], T, inst, oct); } return { inst, vol, form, bars: b }; }) };
  }

  /* ---------- the instruments ---------- */
  const osc = (c, type, f, t, end) => { const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.start(t); o.stop(end); return o; };
  const low = (c, f) => { const l = c.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = f; return l; };
  function pluck(c, out, t, f, v, type, dec, cut, over, bend) {   // anything struck or plucked: starts at once, dies away
    const g = c.createGain(), end = t + dec + .05, lp = low(c, cut), o = osc(c, type, f, t, end);
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + .005); g.gain.exponentialRampToValueAtTime(.0001, t + dec);
    lp.frequency.setValueAtTime(cut, t); lp.frequency.exponentialRampToValueAtTime(Math.max(300, cut * .3), t + dec * .6);
    if (bend) { o.frequency.setValueAtTime(f * bend, t); o.frequency.exponentialRampToValueAtTime(f, t + .05); }
    o.connect(lp); lp.connect(g); g.connect(out);
    for (const [m, a] of over || []) { const p = osc(c, 'sine', f * m, t, end), pg = c.createGain(); pg.gain.value = a; p.connect(pg); pg.connect(lp); }
  }
  function blow(c, out, t, f, d, v, type, a, r, cut, vib) {       // anything blown or bowed: swells, holds, lets go
    const g = c.createGain(), top = t + Math.max(a, d), end = top + r, lp = low(c, cut), o = osc(c, type, f, t, end + .02);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.setValueAtTime(v, top); g.gain.linearRampToValueAtTime(0, end);
    if (vib) { const l = osc(c, 'sine', 5.2, t, end + .02), lg = c.createGain(); lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * .006, t + .35); l.connect(lg); lg.connect(o.frequency); }
    o.connect(lp); lp.connect(g); g.connect(out);
  }
  function hiss(c, out, t, v, dec, type, freq) {
    if (!c._nz) { const b = c._nz = c.createBuffer(1, c.sampleRate * .3, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const s = c.createBufferSource(), g = c.createGain(), fl = c.createBiquadFilter(); s.buffer = c._nz; fl.type = type; fl.frequency.value = freq;
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + dec); s.connect(fl); fl.connect(g); g.connect(out); s.start(t); s.stop(t + dec + .02);
  }
  const VOICE = {
    harp: (c, o, t, f, d, v) => pluck(c, o, t, f, v, 'triangle', 1.3, 2600, [[2, .25]]),
    lyre: (c, o, t, f, d, v) => pluck(c, o, t, f, v * .6, 'sawtooth', .9, 2400),
    koto: (c, o, t, f, d, v) => pluck(c, o, t, f, v * .6, 'sawtooth', .9, 3800, null, 1.025),
    box: (c, o, t, f, d, v) => pluck(c, o, t, f, v, 'sine', 1.8, 9000, [[3, .18], [5.4, .06]]),
    kal: (c, o, t, f, d, v) => pluck(c, o, t, f, v, 'sine', .7, 8000, [[4, .2]]),
    mar: (c, o, t, f, d, v) => pluck(c, o, t, f, v, 'sine', .32, 8000, [[3.9, .2]]),
    bass: (c, o, t, f, d, v) => pluck(c, o, t, f, v, 'triangle', Math.max(.5, d), 700),
    flute: (c, o, t, f, d, v) => blow(c, o, t, f, d * .9, v, 'triangle', .07, .12, 2600, 1),
    horn: (c, o, t, f, d, v) => blow(c, o, t, f, d * .9, v * .7, 'sawtooth', .12, .25, 900),
    drone: (c, o, t, f, d, v) => { blow(c, o, t, f * 1.003, d, v * .4, 'sawtooth', .6, .8, 420); blow(c, o, t, f * .997, d, v * .4, 'sawtooth', .6, .8, 420); },
    drum: (c, o, t, f, d, v) => { const g = c.createGain(), os = osc(c, 'sine', 120, t, t + .35); os.frequency.exponentialRampToValueAtTime(48, t + .16); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + .28); os.connect(g); g.connect(o); },
    tak: (c, o, t, f, d, v) => hiss(c, o, t, v * .7, .05, 'bandpass', 1800),
    shk: (c, o, t, f, d, v) => hiss(c, o, t, v * .6, .04, 'highpass', 6000)
  };
  const LOUD = .27;                 // one note at full loudness; the whole band then sits under the game's own blips
  function step(c, T, bus, i, t) {  // play whatever falls on step i
    const at = i % T.bar, b = Math.floor(i / T.bar);
    for (const p of T.parts) { const e = (p.bars[p.form[b % p.form.length]] || [])[at]; if (!e) continue;
      const v = p.vol * LOUD * (T.gain || 1) * (.85 + Math.random() * .3), tt = t + Math.random() * .008;
      if (e.n) for (const f of e.n) VOICE[p.inst](c, bus, tt, f, e.len * T.step, v / Math.sqrt(e.n.length)); else VOICE[p.inst](c, bus, tt, 0, 0, v * e.v); }
  }
  function room(c) {                // a little echo, so it sounds played in a hall and not in a box
    const out = c.createGain(), comp = c.createDynamicsCompressor(), cv = c.createConvolver(), n = Math.floor(c.sampleRate * 1.6), b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3); }
    cv.buffer = b; const wet = c.createGain(); wet.gain.value = .2; wet.connect(cv); cv.connect(out); out.connect(comp); comp.connect(c.destination);
    return { join(bus) { bus.connect(out); bus.connect(wet); } };
  }

  /* ---------- playing ---------- */
  let ac = null, hall = null, on = true, want = null, cur = null, timer = null, woke = -1e9;
  const ctx = () => { if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); hall = room(ac); } return ac; };
  function fade() { if (!cur) return; const b = cur.bus, n = ac.currentTime; b.gain.cancelScheduledValues(n); b.gain.setValueAtTime(b.gain.value, n); b.gain.linearRampToValueAtTime(0, n + .7); setTimeout(() => { try { b.disconnect(); } catch (e) {} }, 1500); cur = null; }
  function tick() {
    if (!cur || !ac || ac.state !== 'running') return; const now = ac.currentTime;
    if (cur.t < now) cur.t = now + .08;                        // just started, or the page was asleep: pick up from here
    while (cur.t < now + .35) { step(ac, cur.T, cur.bus, cur.i++, cur.t); cur.t += cur.T.step; }
  }
  function play(k) {
    want = k; if (!on || !ac) return;                          // no sound until the first tap: browsers insist
    if (cur && cur.k === k) return; const T = tune(k); fade(); if (!T) return;
    const bus = ac.createGain(), n = ac.currentTime; bus.gain.setValueAtTime(0, n); bus.gain.linearRampToValueAtTime(1, n + .9); hall.join(bus);
    cur = { k, T, bus, i: 0, t: 0 }; if (!timer) timer = setInterval(tick, 90); tick();
  }
  function wake() { if (!on || !want || document.hidden) return; try { ctx(); if (ac.state !== 'running') ac.resume(); if (!cur) { play(want); woke = performance.now(); } } catch (e) {} }
  function set(v) { on = !!v; if (on) wake(); else { if (ac) fade(); clearInterval(timer); timer = null; } }
  if (typeof addEventListener === 'function') {
    addEventListener('pointerdown', wake, true); addEventListener('keydown', wake, true);
    document.addEventListener('visibilitychange', () => { if (!ac) return; if (document.hidden) ac.suspend(); else if (on && cur) ac.resume(); });
  }
  /* For checking only: play a tune into memory and hand back the samples. */
  async function render(k, secs = 20) {
    const c = new OfflineAudioContext(2, 44100 * secs, 44100), T = tune(k), bus = c.createGain(); room(c).join(bus);
    for (let i = 0, t = .05; t < secs - 2; i++, t += T.step) step(c, T, bus, i, t);
    return c.startRendering();
  }
  PD.music = { play, set, ctx, render, tune, keys: () => Object.keys(TUNES).flatMap(k => TUNES[k].guard ? [k, k + '!'] : [k]), get now() { return cur && cur.k; }, get fresh() { return performance.now() - woke < 700; } };   // fresh: this very tap is what started it
})();
