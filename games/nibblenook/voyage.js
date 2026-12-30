'use strict';
/* ============ Nibble Nook · voyage ============
   The rowboat and the Sea Cave. A boat is moored on the pier (NNWorld.SPOTS.boat) and another waits on the
   cave islet (SPOTS.cave). The cave can be rowed to only at low tide, which is the morning and the evening
   of the shared island clock; rowing home is always allowed and nothing is ever forced.
   Exposes window.NNVoyage = { init(X), lowTide(c), nextLow(c), onIslet(), row(to) }. */
(function(){
  let X, G, Wd, fade = null, rowing = false, pin = null, wasLow = null;
  const NEAR = 1.6;                                    // how close to a mooring the action button becomes "Boat"
  const lowTide = c => { c = c || X.clock(); return c.part === 'morning' || c.part === 'evening'; };
  /* when the tide is next low: { part, hours (in-game), mins (real minutes; an in-game hour is 15 real minutes) } */
  function nextLow(c) {
    c = c || X.clock(); if (lowTide(c)) return { part: c.part, hours: 0, mins: 0 };
    const h = c.hour, at = h >= 10 && h < 17 ? 17 : 5, hours = (at - h + 24) % 24;
    return { part: at === 17 ? 'evening' : 'morning', hours, mins: Math.max(1, Math.round(hours * (X.DAY_MS || 21600000) / 24 / 60000)) };
  }
  const onIslet = () => { const C = Wd.CAVE; return G.area === 'island' && Math.hypot(G.px - C.x, G.pz - C.z) < C.r + 3; };
  const near = s => Math.hypot(G.px - s.x, G.pz - s.z) < NEAR || Math.hypot(G.px - s.at.x, G.pz - s.at.z) < NEAR + .9;
  const span = m => { if (m < 2) return 'a minute or so'; if (m < 60) return `about ${m} minutes`; const h = Math.floor(m / 60), r = Math.round((m % 60) / 5) * 5; return `about ${h} hour${h > 1 ? 's' : ''}${r ? ` and ${r} minutes` : ''}`; };

  function veil() {
    if (fade) return fade;
    fade = document.createElement('div');
    fade.style.cssText = 'position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;text-align:center;padding:24px;' +
      'background:linear-gradient(#17405a,#0c2233);color:#fff6e4;font:600 clamp(18px,5vmin,28px) Fredoka,"Trebuchet MS",sans-serif;' +
      'opacity:0;pointer-events:none;transition:opacity .45s ease;';
    document.body.appendChild(fade); return fade;
  }
  /* the trip: fade out, move to the other mooring, fade back in */
  function row(to) {
    if (rowing || G.area !== 'island') return; rowing = true;
    const S = Wd.SPOTS, s = to === 'cave' ? S.cave : S.boat, v = veil();
    X.closeAll && X.closeAll();
    v.textContent = to === 'cave' ? '🚣 Rowing out to the Sea Cave…' : '🚣 Rowing home…';
    v.style.pointerEvents = 'auto'; v.style.opacity = '1'; X.AU.sfx('splash');
    setTimeout(() => {
      G.px = s.x; G.pz = s.z; G.py = Wd.walkH(s.x, s.z); G.ry = s.ry; G.yaw = 0; G.speed = 0; G.snapCam = true; pin = s;
      X.AU.sfx('plop'); setTimeout(() => X.AU.sfx('splash'), 380);
      setTimeout(() => {
        v.style.opacity = '0'; v.style.pointerEvents = 'none'; rowing = false; pin = null; wasLow = lowTide();
        X.toast(to === 'cave' ? '💎 The Sea Cave! Strange fish live in the glowing pool.' : '🏝️ Back on the pier, safe and dry.', 3200);
        X.emit('voyage', to);
      }, 850);
    }, 520);
  }

  function ask() {
    const c = X.clock();
    if (onIslet()) {
      X.say('Rowboat', lowTide(c) ? 'The tide is low and the water is calm. Row back to the pier?' : 'The tide has come in, but the boat floats just fine. Row back to the pier?',
        [{ t: 'Row home', p: true, go: () => row('home') }, { t: 'Not yet' }]);
      return;
    }
    if (lowTide(c)) {
      X.say('Rowboat', 'The tide is low. You could row out to the Sea Cave, where crystals glow and pale fish swim in the grotto pool.',
        [{ t: 'Row to the Sea Cave', p: true, go: () => row('cave') }, { t: 'Not now' }]);
    } else {
      const n = nextLow(c);
      X.say('Rowboat', `The tide is too high to reach the Sea Cave just now. It will be low again ${n.part === 'evening' ? 'this evening' : 'in the morning'}, in ${span(n.mins)}. (Low tide is every morning and evening.)`,
        [{ t: 'OK', p: true }]);
    }
  }

  window.NNVoyage = {
    lowTide, nextLow, onIslet: () => !!G && onIslet(), row,
    init(x) {
      X = x; G = X.G; Wd = X.Wd; if (!Wd || !Wd.CAVE || !Wd.SPOTS.boat || !Wd.SPOTS.cave) return;
      X.hooks.interact.push(() => {
        if (G.area !== 'island' || G.fish || G.aim || rowing) return null;
        const S = Wd.SPOTS; if (near(S.boat) || near(S.cave)) return { label: 'Boat', go: ask };
        return null;
      });
      X.hooks.update.push((dt, c) => {
        if (pin) { G.px = pin.x; G.pz = pin.z; G.ry = pin.ry; }          // sit still until the boat has landed
        const low = lowTide(c);
        if (wasLow !== null && low !== wasLow && !rowing && onIslet() && !X.uiOpen()) X.toast(low ? '🌊 The tide is going out again.' : '🌊 The tide is coming in. Stay as long as you like; the boat will take you home.', 3600);
        wasLow = low;
      });
      X.hooks.marks.push((m, big) => {
        const S = Wd.SPOTS, C = Wd.CAVE, low = lowTide(G.clock && G.clock.part ? G.clock : undefined);
        m.push({ x: S.boat.at.x - .6, z: S.boat.at.z, i: '🚣', n: 'Boat', s: .9 });
        m.push({ x: C.x, z: C.z - .5, i: '💎', n: low ? 'Low tide' : 'High tide' });
      });
    }
  };
})();
