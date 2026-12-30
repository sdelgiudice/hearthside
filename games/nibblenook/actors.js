'use strict';
/* ============ Nibble Nook · actors ============
   Player avatars (yours and family members'), island residents, name tags and bubbles.
   Exposes window.NNActors. All characters are original designs. */
(function(){
  /* Who frees what: geometries made for one character (everything passed to part) and one-off materials (lam, own)
     are marked userData.own, and free(avatar) disposes exactly those. Materials from the colour caches (mat, glow)
     are shared by every character and are never disposed; nor is anything a character merely holds (a fish model). */
  const own = m => { m.userData.own = 1; return m; };
  const lam = o => own(new THREE.MeshLambertMaterial(o));
  const matCache = {};
  const mat = c => matCache[c] || (matCache[c] = new THREE.MeshLambertMaterial({ color: c }));
  function part(parent, geo, material, x, y, z) { geo.userData.own = 1; const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; }
  function eye(parent, x, y, z, r = .06) { r *= 1.45; part(parent, new THREE.SphereGeometry(r, 10, 8), mat('#231a14'), x, y, z); part(parent, new THREE.SphereGeometry(r * .35, 6, 5), mat('#ffffff'), x - r * .25, y + r * .35, z + r * .7); }

  /* ---------- player palettes: stable per player id ---------- */
  const SHIRTS = ['#e9e2cf', '#f2b8c6', '#b8e0f2', '#f6e08a', '#c8f0b8', '#e8c8f8', '#ffffff'];
  const OVERALLS = ['#3f6fb0', '#c8443a', '#4a8a4a', '#8a5aa8', '#d9822e', '#2f7f8a', '#6a4a3a'];
  const HATS = ['#f4e19a', '#e8604c', '#5a8fc8', '#f6f0e0', '#7ab86a', '#f2a35e'];
  const SKINS = ['#f3c9a0', '#e8b088', '#c98e66', '#a56d48', '#f6d8bc', '#8a5a3c'];
  const HAIRS = ['#6a3f22', '#2a1a10', '#c8903a', '#a8402a', '#e8d090', '#4a4a4a'];
  function hash(s) { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  function paletteFor(id, override) {
    const h = hash(id || 'me');
    const p = { shirt: SHIRTS[h % 7], overalls: OVERALLS[(h >>> 3) % 7], hat: HATS[(h >>> 6) % 6], skin: SKINS[(h >>> 9) % 6], hair: HAIRS[(h >>> 12) % 6] };
    return Object.assign(p, { hs: (h >>> 15) % 3, hatK: 'sun', body: 'overalls', acc: 'creel' }, override || {});
  }

  /* ---------- what a player can wear. Colours are free; styles are bought from Barnaby or earned. ---------- */
  const COLORS = ['#e9e2cf', '#ffffff', '#f2b8c6', '#e8604c', '#c8443a', '#f2a35e', '#f6e08a', '#f0c040', '#c8f0b8', '#7ab86a', '#4a8a4a', '#b8e0f2', '#5a8fc8', '#3f6fb0', '#2f7f8a', '#e8c8f8', '#8a5aa8', '#6a4a3a', '#4a4a54', '#f4e19a'];
  const WEAR = {
    skin: SKINS, hair: HAIRS.concat(['#f0a0c0', '#7ac0e0', '#f6f0e0']), colors: COLORS,
    hs: ['Short', 'Bob', 'Ponytail', 'Curly', 'Buns', 'Spiky'],
    hat: [{ id: 'sun', name: 'Sun Hat', price: 0 }, { id: 'none', name: 'No hat', price: 0 }, { id: 'bucket', name: 'Bucket Hat', price: 200 }, { id: 'cap', name: 'Dock Cap', price: 200 }, { id: 'beanie', name: 'Woolly Beanie', price: 250 },
      { id: 'boater', name: 'Straw Boater', price: 350 }, { id: 'flower', name: 'Flower Crown', price: 400 }, { id: 'frog', name: 'Froggy Hood', price: 700 }, { id: 'captain', name: 'Captain\u2019s Cap', price: 900 },
      { id: 'star', name: 'Star Clip', price: 0, src: 'Find a fallen star on a meteor night' }, { id: 'derby', name: 'Derby Laurel', price: 0, src: 'Take part in a fishing derby' }, { id: 'crown', name: 'Golden Crown', price: 0, src: 'Find 10 golden species' },
      { id: 'lily', name: 'Lily Pad Hat', price: 0, src: 'A gift from Pip for bringing what he asks for' }, { id: 'sunflower', name: 'Sunflower Bonnet', price: 0, src: 'A gift from Marigold for bringing what she asks for' }, { id: 'souwester', name: 'Mariner\u2019s Sou\u2019wester', price: 0, src: 'A gift from Tuck for bringing what he asks for' }],
    body: [{ id: 'overalls', name: 'Overalls', price: 0 }, { id: 'sweater', name: 'Stripy Sweater', price: 350 }, { id: 'dress', name: 'Sun Dress', price: 400 }, { id: 'raincoat', name: 'Raincoat', price: 450 }, { id: 'wader', name: 'Angler\u2019s Waders', price: 600 }],
    acc: [{ id: 'creel', name: 'Wicker Creel', price: 0 }, { id: 'none', name: 'Nothing', price: 0 }, { id: 'scarf', name: 'Cosy Scarf', price: 200 }, { id: 'glasses', name: 'Round Glasses', price: 250 }, { id: 'backpack', name: 'Shell Backpack', price: 300 }, { id: 'bandana', name: 'Neckerchief', price: 150 }]
  };

  /* A round, friendly head with real 3D features so the face reads from any angle. Eyes blink. */
  function buildHead(head, pal) {
    const R = .56, sk = mat(pal.skin), hr = mat(pal.hair), hs = pal.hs | 0;
    part(head, new THREE.SphereGeometry(R, 24, 18), sk, 0, 0, 0).scale.set(1.04, .96, 1);
    for (const s of [-1, 1]) part(head, new THREE.SphereGeometry(.12, 10, 8), sk, s * .57, -.06, -.02).scale.set(.6, 1, .8);
    // hair: a cap at the back plus a soft fringe and side tufts, then the chosen style on top
    const cap = part(head, new THREE.SphereGeometry(R + .035, 22, 12, 0, Math.PI * 2, 0, Math.PI * .56), hr, 0, .02, -.05); cap.rotation.x = -.42;
    for (const [x, y, z, r] of [[-.3, .26, .42, .15], [-.08, .31, .47, .16], [.16, .29, .46, .15], [.34, .22, .39, .13]]) part(head, new THREE.SphereGeometry(r, 10, 8), hr, x, y, z).scale.set(1.15, .7, .55);
    for (const s of [-1, 1]) part(head, new THREE.SphereGeometry(.13, 10, 8), hr, s * .53, .08, .1).scale.set(.5, hs === 1 ? 2.6 : 1.3, .8);
    if (hs === 1) part(head, new THREE.SphereGeometry(.5, 16, 10), hr, 0, -.2, -.2).scale.set(1.12, .9, .8);
    if (hs === 2) { part(head, new THREE.SphereGeometry(.2, 12, 8), hr, 0, .1, -.62); part(head, new THREE.SphereGeometry(.17, 12, 8), hr, 0, -.2, -.74).scale.set(.9, 1.7, .9); part(head, new THREE.TorusGeometry(.1, .035, 6, 10), mat('#e8604c'), 0, .0, -.66); }
    if (hs === 3) for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, up = i % 2; part(head, new THREE.SphereGeometry(.19, 10, 8), hr, Math.cos(a) * (.5 - up * .12), .1 + up * .32, Math.sin(a) * (.45 - up * .1) - .08); }
    if (hs === 4) for (const s of [-1, 1]) part(head, new THREE.SphereGeometry(.2, 12, 10), hr, s * .4, .5, -.1);
    if (hs === 5) for (let i = 0; i < 7; i++) { const a = (i - 3) * .32, c = part(head, new THREE.ConeGeometry(.12, .34, 6), hr, Math.sin(a) * .42, .5 + Math.cos(a) * .12, -.02 - (i % 2) * .16); c.rotation.z = -a; }
    const eyes = new THREE.Group(); head.add(eyes);
    for (const s of [-1, 1]) {
      const e = part(eyes, new THREE.SphereGeometry(.085, 14, 12), mat('#2a1a14'), s * .2, -.02, .505); e.scale.set(.85, 1.3, .5);
      part(eyes, new THREE.SphereGeometry(.03, 8, 6), glow('#ffffff'), s * .2 - .025, .035, .55);
      const ch = part(head, new THREE.SphereGeometry(.09, 10, 8), mat('#f09a86'), s * .33, -.16, .425); ch.scale.set(1, .6, .3); ch.castShadow = false;
    }
    part(head, new THREE.SphereGeometry(.05, 8, 6), sk, 0, -.09, .56);
    const mouth = part(head, new THREE.TorusGeometry(.09, .018, 6, 14, Math.PI), mat('#8a3a30'), 0, -.17, .515); mouth.rotation.z = Math.PI; mouth.rotation.x = .25;
    if (pal.acc === 'glasses') { for (const s of [-1, 1]) part(head, new THREE.TorusGeometry(.125, .018, 6, 16), mat('#4a3526'), s * .2, -.02, .56); part(head, new THREE.BoxGeometry(.12, .02, .02), mat('#4a3526'), 0, 0, .58); }
    return eyes;
  }
  const glowCache = {}; const glow = c => glowCache[c] || (glowCache[c] = new THREE.MeshBasicMaterial({ color: c }));
  function buildHat(head, pal) {
    const k = pal.hatK || 'sun', hm = mat(pal.hat), hat = new THREE.Group(); head.add(hat);
    if (k === 'sun' || k === 'boater') { hat.position.set(0, .36, -.14); hat.rotation.x = -.3; const fl = k === 'boater';
      part(hat, new THREE.CylinderGeometry(fl ? .7 : .74, fl ? .7 : .8, .06, 24), hm, 0, 0, 0);
      if (fl) part(hat, new THREE.CylinderGeometry(.44, .46, .3, 20), hm, 0, .16, 0); else part(hat, new THREE.SphereGeometry(.47, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), hm, 0, .02, 0).scale.set(1, .85, 1);
      const band = part(hat, new THREE.TorusGeometry(fl ? .46 : .47, .045, 8, 24), mat(fl ? '#3f6fb0' : '#c8443a'), 0, .07, 0); band.rotation.x = Math.PI / 2; }
    else if (k === 'bucket') { hat.position.set(0, .3, -.04); hat.rotation.x = -.16; part(hat, new THREE.CylinderGeometry(.42, .56, .36, 20), hm, 0, .16, 0); part(hat, new THREE.CylinderGeometry(.56, .76, .16, 20, 1, true), lam({ color: pal.hat, side: THREE.DoubleSide }), 0, -.04, 0); }
    else if (k === 'cap') { hat.position.set(0, .28, -.02); hat.rotation.x = -.12; part(hat, new THREE.SphereGeometry(.56, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), hm, 0, 0, 0).scale.set(1, .72, 1); const br = part(hat, new THREE.CylinderGeometry(.4, .4, .05, 16, 1, false, -1.57, 3.14), hm, 0, .03, .42); br.scale.set(1, 1, 1.1); part(hat, new THREE.SphereGeometry(.06, 8, 6), mat('#ffffff'), 0, .42, 0); }
    else if (k === 'beanie') { hat.position.set(0, .2, -.03); hat.rotation.x = -.14; part(hat, new THREE.SphereGeometry(.585, 20, 10, 0, Math.PI * 2, 0, Math.PI * .52), hm, 0, 0, 0); const rim = part(hat, new THREE.TorusGeometry(.575, .08, 8, 24), mat('#fbf6ea'), 0, -.02, 0); rim.rotation.x = Math.PI / 2; part(hat, new THREE.SphereGeometry(.15, 10, 8), mat('#fbf6ea'), 0, .62, 0); }
    else if (k === 'flower') { hat.position.set(0, .34, -.03); hat.rotation.x = -.2; const fc = ['#ff8ab0', '#ffe070', '#ffffff', '#c8a8ff', '#ff9a60']; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; part(hat, new THREE.SphereGeometry(i % 3 ? .1 : .075, 8, 6), mat(i % 3 ? fc[i % 5] : '#5a9a3a'), Math.cos(a) * .5, 0, Math.sin(a) * .5); } }
    else if (k === 'frog') { hat.position.set(0, .06, -.04); const fm = mat('#7ac85a'); part(hat, new THREE.SphereGeometry(.7, 22, 12, 0, Math.PI * 2, 0, Math.PI * .62), fm, 0, 0, 0).rotation.x = -.5; for (const s of [-1, 1]) { part(hat, new THREE.SphereGeometry(.17, 12, 10), fm, s * .28, .58, .12); part(hat, new THREE.SphereGeometry(.11, 12, 10), mat('#ffffff'), s * .28, .6, .22); part(hat, new THREE.SphereGeometry(.055, 8, 6), mat('#231a14'), s * .28, .61, .31); } }
    else if (k === 'captain') { hat.position.set(0, .34, -.02); hat.rotation.x = -.14; part(hat, new THREE.CylinderGeometry(.56, .46, .26, 20), mat('#fbf6ea'), 0, .16, 0); part(hat, new THREE.CylinderGeometry(.47, .47, .1, 20), mat('#22324a'), 0, 0, 0); const br = part(hat, new THREE.CylinderGeometry(.38, .38, .04, 16, 1, false, -1.57, 3.14), mat('#22324a'), 0, -.03, .34); part(hat, new THREE.SphereGeometry(.08, 8, 6), mat('#f0c040'), 0, .14, .5).scale.z = .4; }
    else if (k === 'crown') { hat.position.set(0, .46, -.04); hat.rotation.x = -.16; const gm = own(new THREE.MeshPhongMaterial({ color: '#f6c840', shininess: 90, emissive: '#6a4400' })); part(hat, new THREE.CylinderGeometry(.34, .32, .16, 14, 1, true), gm, 0, 0, 0).material.side = THREE.DoubleSide; for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283; part(hat, new THREE.ConeGeometry(.07, .2, 4), gm, Math.cos(a) * .33, .16, Math.sin(a) * .33); } part(hat, new THREE.SphereGeometry(.05, 8, 6), mat('#e8405a'), 0, .02, .34); }
    else if (k === 'star') { const sm = lam({ color: '#fff0a0', emissive: '#ffd040', emissiveIntensity: .8 }); for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283, c = part(hat, new THREE.ConeGeometry(.06, .2, 4), sm, .38 + Math.sin(a) * .09, .42 + Math.cos(a) * .09, .26); c.rotation.z = -a; c.scale.z = .5; } part(hat, new THREE.SphereGeometry(.08, 8, 6), sm, .38, .42, .26).scale.z = .5; }
    else if (k === 'derby') { hat.position.set(0, .3, -.03); hat.rotation.x = -.25; for (let i = 0; i < 14; i++) { const a = i / 14 * 5 + .64, l = part(hat, new THREE.SphereGeometry(.1, 8, 6), mat(i % 2 ? '#6ab04a' : '#4a8a3a'), Math.sin(a) * .56, 0, -Math.cos(a) * .56); l.scale.set(.6, .4, 1.2); l.rotation.y = a; } }
    else if (k === 'lily') { hat.position.set(0, .4, -.06); hat.rotation.x = -.22; const pad = part(hat, new THREE.CylinderGeometry(.78, .74, .05, 22, 1, false, .35, 5.6), lam({ color: '#5aae4e', side: THREE.DoubleSide }), 0, 0, 0); pad.rotation.y = 1.4;
      part(hat, new THREE.SphereGeometry(.36, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat('#4c9a44'), 0, .01, 0).scale.set(1, .7, 1);
      for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283, p = part(hat, new THREE.ConeGeometry(.09, .26, 5), mat(i % 2 ? '#ffd0e0' : '#ff9ac0'), .3 + Math.cos(a) * .1, .3, .22 + Math.sin(a) * .1); p.rotation.set(Math.sin(a) * .7, 0, -Math.cos(a) * .7); } part(hat, new THREE.SphereGeometry(.07, 8, 6), mat('#ffe070'), .3, .3, .22); }
    else if (k === 'sunflower') { hat.position.set(0, .3, -.05); hat.rotation.x = -.18; part(hat, new THREE.SphereGeometry(.585, 20, 10, 0, Math.PI * 2, 0, Math.PI * .5), mat('#f6e6b4'), 0, 0, 0);
      const brim = part(hat, new THREE.CylinderGeometry(.6, .82, .12, 22, 1, true), lam({ color: '#f6e6b4', side: THREE.DoubleSide }), 0, -.02, 0); const rb = part(hat, new THREE.TorusGeometry(.59, .04, 6, 22), mat('#6aa84a'), 0, .05, 0); rb.rotation.x = Math.PI / 2;
      for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283, p = part(hat, new THREE.SphereGeometry(.09, 8, 6), mat('#ffc928'), -.36 + Math.cos(a) * .15, .34 + Math.sin(a) * .15, .4); p.scale.set(1, 1, .4); } part(hat, new THREE.SphereGeometry(.11, 10, 8), mat('#6a4424'), -.36, .34, .42).scale.z = .5; }
    else if (k === 'souwester') { hat.position.set(0, .28, -.03); hat.rotation.x = -.1; const ym = lam({ color: '#f2c230', side: THREE.DoubleSide }); part(hat, new THREE.SphereGeometry(.585, 20, 10, 0, Math.PI * 2, 0, Math.PI * .5), ym, 0, 0, 0).scale.set(1, .9, 1);
      part(hat, new THREE.CylinderGeometry(.58, .74, .12, 22, 1, true), ym, 0, -.03, 0); const back = part(hat, new THREE.CylinderGeometry(.6, .95, .3, 18, 1, true, Math.PI * .5, Math.PI), ym, 0, -.13, -.02); back.rotation.x = -.12;
      const band = part(hat, new THREE.TorusGeometry(.575, .035, 6, 22), mat('#22324a'), 0, .06, 0); band.rotation.x = Math.PI / 2; }
    return hat;
  }

  /* ---------- the player avatar ----------
     Chunky proportions: big head, small body. Children: body, head, legs L/R, arms L/R, rod (with .tip), hat. Faces +Z. ~2.7 tall. */
  function avatar(pal) {
    const g = new THREE.Group(); g.userData.kind = 'avatar';
    const body = new THREE.Group(); g.add(body); g.userData.body = body;
    const ov = mat(pal.overalls), sh = mat(pal.shirt), sk = mat(pal.skin), style = pal.body || 'overalls';
    if (style === 'dress') { part(body, new THREE.ConeGeometry(.62, .86, 18, 1, true), lam({ color: pal.overalls, side: THREE.DoubleSide }), 0, .82, 0); part(body, new THREE.CylinderGeometry(.27, .36, .42, 16), ov, 0, 1.12, 0); part(body, new THREE.TorusGeometry(.33, .04, 6, 18), sh, 0, .98, 0).rotation.x = Math.PI / 2; }
    else if (style === 'raincoat') { part(body, new THREE.CylinderGeometry(.3, .56, .95, 18), ov, 0, .9, 0); for (let k = 0; k < 3; k++) part(body, new THREE.SphereGeometry(.04, 8, 6), mat('#4a3526'), 0, 1.2 - k * .22, .36 + k * .055); part(body, new THREE.SphereGeometry(.3, 12, 8), ov, 0, 1.36, -.3).scale.set(1.1, .8, .7); }
    else if (style === 'sweater') { part(body, new THREE.SphereGeometry(.42, 18, 14), ov, 0, .74, 0).scale.set(1, .8, .9); part(body, new THREE.CylinderGeometry(.29, .42, .56, 16), sh, 0, 1.08, 0); for (const yy of [.95, 1.13]) part(body, new THREE.TorusGeometry(yy < 1 ? .395 : .335, .035, 6, 18), ov, 0, yy, 0).rotation.x = Math.PI / 2; }
    else {
      part(body, new THREE.SphereGeometry(.42, 18, 14), ov, 0, .78, 0).scale.set(1, .95, .9);
      part(body, new THREE.CylinderGeometry(.27, .39, .42, 16), sh, 0, 1.12, 0);
      part(body, new THREE.BoxGeometry(.4, .36, .06), ov, 0, 1.06, .335).rotation.x = -.2;       // bib
      for (const s of [-1, 1]) { const st = part(body, new THREE.BoxGeometry(.08, .44, .05), ov, s * .17, 1.19, .27); st.rotation.x = -.45;
        const sb = part(body, new THREE.BoxGeometry(.08, .46, .05), ov, s * .15, 1.12, -.32); sb.rotation.x = .3; part(body, new THREE.SphereGeometry(.035, 8, 6), mat('#f6d060'), s * .16, 1.19, .35); }
      if (style === 'wader') { part(body, new THREE.CylinderGeometry(.4, .42, .2, 16), mat('#6a4a3a'), 0, .93, 0); for (const s of [-1, 1]) part(body, new THREE.BoxGeometry(.17, .15, .06), mat('#c8a35a'), s * .2, .86, .38); }
    }
    const acc = pal.acc || 'creel';
    if (acc === 'creel') { const creel = part(body, new THREE.SphereGeometry(.25, 14, 10), mat('#c89a58'), .08, .9, -.45); creel.scale.set(1.2, .95, .7); part(body, new THREE.CylinderGeometry(.27, .27, .06, 14), mat('#a87840'), .08, 1.1, -.45).scale.set(1.1, 1, .68); }
    if (acc === 'backpack') { const bp = part(body, new THREE.SphereGeometry(.3, 14, 10), mat('#f4a8a0'), 0, 1.02, -.42); bp.scale.set(1.05, 1.1, .7); for (let k = -2; k <= 2; k++) part(body, new THREE.BoxGeometry(.025, .5, .03), mat('#e88a80'), k * .1, 1.02, -.62).rotation.z = k * .22; }
    if (acc === 'scarf') { part(body, new THREE.TorusGeometry(.26, .09, 8, 18), mat('#e8604c'), 0, 1.38, .02).rotation.x = Math.PI / 2; part(body, new THREE.BoxGeometry(.14, .4, .06), mat('#e8604c'), .2, 1.16, .3).rotation.z = -.2; }
    if (acc === 'bandana') { const b = part(body, new THREE.ConeGeometry(.24, .3, 3), mat('#3f6fb0'), 0, 1.26, .3); b.rotation.x = Math.PI; b.scale.z = .3; part(body, new THREE.TorusGeometry(.25, .045, 6, 16), mat('#3f6fb0'), 0, 1.38, .02).rotation.x = Math.PI / 2; }
    const legs = [], boot = mat(style === 'wader' ? '#4a6a4a' : style === 'raincoat' ? '#e8604c' : '#e0b040');
    for (const s of [-1, 1]) { const l = new THREE.Group(); l.position.set(s * .18, .52, 0); body.add(l);
      part(l, new THREE.CylinderGeometry(.15, .15, .36, 10), style === 'dress' ? sk : style === 'wader' ? boot : ov, 0, -.18, 0); const bt = part(l, new THREE.SphereGeometry(.19, 12, 8), boot, 0, -.4, .05); bt.scale.set(.95, .65, 1.35); legs.push(l); }
    const arms = [], sleeve = style === 'raincoat' || style === 'dress' ? ov : sh;
    for (const s of [-1, 1]) { const a = new THREE.Group(); a.position.set(s * .37, 1.24, 0); body.add(a);
      part(a, new THREE.CapsuleGeometry(.105, .28, 4, 10), sleeve, 0, -.2, 0); part(a, new THREE.SphereGeometry(.125, 10, 8), sk, 0, -.46, 0); arms.push(a); }
    const head = new THREE.Group(); head.position.y = 1.84; body.add(head);
    const eyes = buildHead(head, pal);
    const hat = buildHat(head, pal);
    // fishing rod held in the right arm
    const rod = new THREE.Group(); rod.position.set(0, -.46, .05); rod.rotation.x = 1.87; arms[1].add(rod);
    const pole = part(rod, new THREE.CylinderGeometry(.026, .05, 2.8, 8), mat('#6d4325'), 0, 1.3, 0);
    part(rod, new THREE.CylinderGeometry(.08, .08, .16, 10), mat('#d04a3a'), 0, .25, .08);
    const tip = new THREE.Object3D(); tip.position.set(0, 2.7, 0); rod.add(tip);
    rod.visible = false;
    // bug net, held in the left hand while sneaking up on something
    const net = new THREE.Group(); net.position.set(0, -.46, .05); net.rotation.x = 1.75; arms[0].add(net); net.visible = false;
    part(net, new THREE.CylinderGeometry(.03, .035, 1.7, 6), mat('#c8a35a'), 0, .8, 0); const hoop = part(net, new THREE.TorusGeometry(.3, .03, 6, 16), mat('#c8a35a'), 0, 1.92, 0);
    const bag = part(net, new THREE.SphereGeometry(.29, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), lam({ color: '#ffffff', transparent: true, opacity: .55, side: THREE.DoubleSide }), 0, 1.92, 0); bag.rotation.x = Math.PI / 2; bag.scale.z = 1.4; bag.castShadow = false;
    Object.assign(g.userData, { legs, arms, head, eyes, rod, tip, pole, hat, net, pal, walkT: 0, blink: 2, swing: 0 });
    return g;
  }
  function setRodLook(g, rodLevel) {
    const cols = ['#6d4325', '#c8a35a', '#3a7a9a', '#5a3a8a']; g.userData.pole.material = mat(cols[rodLevel] || cols[0]);
  }
  /* pose: { speed 0..1, fishing:bool, cast:0..1 (anim progress), reel:bool, show:bool } */
  function animate(g, dt, pose) {
    const u = g.userData, sp = pose.speed || 0;
    u.walkT += dt * (4 + sp * 8) * (sp > .05 ? 1 : 0);
    const sw = Math.sin(u.walkT) * .7 * Math.min(1, sp * 1.5);
    u.legs[0].rotation.x = sw; u.legs[1].rotation.x = -sw;
    u.body.position.y = Math.abs(Math.sin(u.walkT)) * .06 * Math.min(1, sp * 2);
    u.rod.visible = !!pose.fishing; u.net.visible = !!pose.net && !pose.fishing && !pose.show; if (u.swing > 0) u.swing = Math.max(0, u.swing - dt * 2.6);
    if (pose.show) { // cradle the catch in front with a happy bounce
      u.arms[0].rotation.set(-1.2, 0, .12); u.arms[1].rotation.set(-1.2, 0, -.12); u.body.position.y = Math.abs(Math.sin(performance.now() / 260)) * .07;
    } else if (pose.fishing) {
      let a = -1.1; // rod forward
      if (pose.cast != null && pose.cast < 1) { const c = pose.cast; a = c < .4 ? -1.1 - (c / .4) * 1.8 : -2.9 + ((c - .4) / .6) * 2.1; }
      if (pose.reel) a = -.9 + Math.sin(performance.now() / 90) * .05;
      if (pose.bite) a = -1.25 + Math.sin(performance.now() / 50) * .06;
      u.arms[1].rotation.set(a, 0, 0); u.arms[0].rotation.set(-.7 + (pose.reel ? Math.sin(performance.now() / 70) * .25 : 0), 0, .2);
    } else if (u.net.visible) {
      const k = u.swing > 0 ? Math.sin((1 - u.swing) * Math.PI) : 0; u.arms[0].rotation.set(-1.9 + k * 1.5, 0, .1); u.arms[1].rotation.set(sw * .8, 0, 0);
    } else {
      u.arms[0].rotation.set(-sw * .8, 0, 0); u.arms[1].rotation.set(sw * .8, 0, 0);
    }
    u.blink -= dt; if (u.blink < 0) u.blink = 2 + Math.random() * 4; u.eyes.scale.y = u.blink < .13 ? .1 : 1;
    u.head.rotation.x = pose.show ? -.12 : 0;
    u.head.rotation.z = pose.speed ? 0 : Math.sin(performance.now() / 1400 + g.id) * .04;
  }

  /* ---------- residents ---------- */
  function npc(kind) {
    const g = new THREE.Group(); const B = new THREE.Group(); g.add(B); g.userData = { kind, body: B };
    if (kind === 'otter') {        // Barnaby, the shopkeeper
      const fur = mat('#8a5a3a'), cream = mat('#f0dcb8');
      part(B, new THREE.CapsuleGeometry(.45, .55, 6, 14), fur, 0, .85, 0);
      const belly = part(B, new THREE.SphereGeometry(.38, 14, 10), cream, 0, .8, .16); belly.scale.set(1, 1.25, .7);
      part(B, new THREE.SphereGeometry(.42, 16, 12), fur, 0, 1.75, 0);
      const muz = part(B, new THREE.SphereGeometry(.22, 12, 10), cream, 0, 1.66, .32); muz.scale.set(1.3, .8, .8);
      part(B, new THREE.SphereGeometry(.07, 8, 6), mat('#2a1a14'), 0, 1.74, .48);
      eye(B, -.16, 1.87, .36); eye(B, .16, 1.87, .36); { const m = part(B, new THREE.TorusGeometry(.06, .014, 6, 12, Math.PI), mat('#5a3020'), 0, 1.63, .5); m.rotation.z = Math.PI; for (const s of [-1, 1]) part(B, new THREE.SphereGeometry(.07, 8, 6), mat('#e8907a'), s * .3, 1.72, .3).scale.set(1, .6, .5); }
      for (const s of [-1, 1]) { part(B, new THREE.SphereGeometry(.1, 8, 6), fur, s * .32, 2.08, -.02);
        for (const k of [0, 1]) { const w = part(B, new THREE.CylinderGeometry(.008, .008, .4, 3), mat('#f8f0e0'), s * .3, 1.66 - k * .06, .4); w.rotation.z = Math.PI / 2 + s * (k ? -.15 : .15); } }
      const ap = part(B, new THREE.BoxGeometry(.66, .7, .06), mat('#4a8a5a'), 0, .75, .43); ap.rotation.x = -.08;
      const tail = part(B, new THREE.ConeGeometry(.16, .9, 8), fur, 0, .35, -.5); tail.rotation.x = -1.9;
      for (const s of [-1, 1]) part(B, new THREE.CapsuleGeometry(.08, .3, 4, 8), fur, s * .48, 1.05, .1).rotation.z = s * .5;
    } else if (kind === 'heron') { // Odalie, the museum curator
      const fe = mat('#8a9ab0'), pale = mat('#d8e0e8');
      const bd = part(B, new THREE.SphereGeometry(.5, 16, 12), fe, 0, 1.35, 0); bd.scale.set(.9, 1.1, 1.3);
      const wing = part(B, new THREE.SphereGeometry(.42, 12, 8), mat('#6a7a90'), 0, 1.4, -.1); wing.scale.set(1.1, .9, 1.4);
      for (const s of [-1, 1]) { part(B, new THREE.CylinderGeometry(.035, .035, .9, 5), mat('#e0a040'), s * .18, .45, 0); part(B, new THREE.BoxGeometry(.2, .03, .26), mat('#e0a040'), s * .18, .02, .06); }
      const n1 = part(B, new THREE.CylinderGeometry(.11, .14, .7, 8), pale, 0, 2.05, .3); n1.rotation.x = .35;
      const hd = part(B, new THREE.SphereGeometry(.22, 14, 10), pale, 0, 2.5, .38);
      const beak = part(B, new THREE.ConeGeometry(.07, .62, 8), mat('#e8b040'), 0, 2.46, .78); beak.rotation.x = Math.PI / 2;
      eye(B, -.12, 2.56, .52, .045); eye(B, .12, 2.56, .52, .045);
      for (const s of [-1, 1]) { const sp = part(B, new THREE.TorusGeometry(.07, .012, 6, 14), mat('#c8a050'), s * .12, 2.56, .56); }
      const crest = part(B, new THREE.ConeGeometry(.04, .5, 5), mat('#2a2a3a'), 0, 2.62, .1); crest.rotation.x = -1.2;
      const vest = part(B, new THREE.SphereGeometry(.4, 12, 8, 0, Math.PI * 2, Math.PI * .35, Math.PI * .4), mat('#8a3a3a'), 0, 1.4, .08); vest.scale.set(1, 1.1, 1.25);
    } else if (kind === 'frog') {  // Pip
      const sk = mat('#7ac85a');
      const bd = part(B, new THREE.SphereGeometry(.5, 16, 12), sk, 0, .6, 0); bd.scale.set(1.1, .9, 1);
      part(B, new THREE.SphereGeometry(.38, 12, 8), mat('#e8f4c0'), 0, .52, .22).scale.set(1, .9, .6);
      for (const s of [-1, 1]) { part(B, new THREE.SphereGeometry(.16, 12, 10), sk, s * .22, 1.02, .12); part(B, new THREE.SphereGeometry(.12, 14, 12), mat('#ffffff'), s * .22, 1.05, .2); eye(B, s * .21, 1.06, .305, .045); part(B, new THREE.SphereGeometry(.07, 8, 6), mat('#f0a08a'), s * .34, .74, .37).scale.set(1, .6, .4); }
      const sm = part(B, new THREE.TorusGeometry(.17, .022, 6, 16, Math.PI), mat('#3a5a2a'), 0, .82, .458); sm.rotation.z = Math.PI;
      for (const s of [-1, 1]) part(B, new THREE.SphereGeometry(.15, 8, 6), sk, s * .38, .15, .15).scale.set(1.3, .5, 1.6);
      const hat = part(B, new THREE.CylinderGeometry(.32, .34, .05, 14), mat('#f4e19a'), 0, 1.2, -.05); part(B, new THREE.CylinderGeometry(.16, .2, .18, 14), mat('#f4e19a'), 0, 1.3, -.05);
    } else if (kind === 'duck') {  // Marigold
      const wh = mat('#fbf6ea');
      const bd = part(B, new THREE.SphereGeometry(.5, 16, 12), wh, 0, .75, 0); bd.scale.set(1, .95, 1.2);
      const tl = part(B, new THREE.ConeGeometry(.2, .4, 8), wh, 0, .95, -.6); tl.rotation.x = -2.2;
      part(B, new THREE.SphereGeometry(.34, 14, 12), wh, 0, 1.45, .18);
      const bill = part(B, new THREE.SphereGeometry(.16, 10, 8), mat('#f0a040'), 0, 1.36, .5); bill.scale.set(1.2, .45, 1.2);
      eye(B, -.15, 1.54, .45, .045); eye(B, .15, 1.54, .45, .045); for (const s of [-1, 1]) part(B, new THREE.SphereGeometry(.06, 8, 6), mat('#f4a8a0'), s * .24, 1.42, .4).scale.set(1, .6, .5);
      for (const s of [-1, 1]) part(B, new THREE.BoxGeometry(.22, .05, .3), mat('#f0a040'), s * .18, .05, .1);
      const bon = part(B, new THREE.SphereGeometry(.37, 14, 8, 0, Math.PI * 2, 0, Math.PI * .5), mat('#f2a0b8'), 0, 1.5, .12); bon.rotation.x = -.3;
      const bow = part(B, new THREE.TorusGeometry(.08, .03, 6, 10), mat('#e8607a'), 0, 1.25, .4);
    } else if (kind === 'turtle') { // Tuck
      const sk = mat('#9ac07a');
      const shell = part(B, new THREE.SphereGeometry(.65, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat('#8a6a3a'), 0, .35, -.05); shell.scale.set(1, .85, 1.15);
      part(B, new THREE.CylinderGeometry(.66, .66, .08, 14), mat('#c8b070'), 0, .36, -.05).scale.set(1, 1, 1.15);
      for (const [x, z] of [[0, 0], [.32, .25], [-.32, .25], [.32, -.3], [-.32, -.3]]) part(B, new THREE.CylinderGeometry(.18, .2, .06, 6), mat('#a8844a'), x, .35 + .48 - Math.hypot(x, z) * .45, z - .05).rotation.x = -z * .6;
      part(B, new THREE.SphereGeometry(.26, 12, 10), sk, 0, .62, .68);
      for (const s of [-1, 1]) { eye(B, s * .12, .7, .88, .045); const lid = part(B, new THREE.SphereGeometry(.06, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), sk, s * .12, .71, .88); lid.rotation.x = .5; }
      for (const [x, z] of [[.45, .4], [-.45, .4], [.45, -.45], [-.45, -.45]]) part(B, new THREE.CylinderGeometry(.12, .14, .3, 8), sk, x, .15, z);
      const scarf = part(B, new THREE.TorusGeometry(.24, .06, 6, 14), mat('#5a8fc8'), 0, .5, .55); scarf.rotation.x = Math.PI / 2 - .3;
    }
    B.traverse(o => { if (o.isMesh) o.receiveShadow = false; }); g.scale.setScalar(kind === 'heron' ? 1.12 : 1.3);
    return g;
  }
  function animateNPC(g, t, moving) {
    const B = g.userData.body, k = g.userData.kind;
    if (k === 'heron') B.rotation.x = Math.sin(t * .8) * .03;
    B.position.y = moving ? Math.abs(Math.sin(t * 8)) * .07 : Math.sin(t * 1.6 + g.id) * .02;
    B.rotation.z = moving ? Math.sin(t * 8) * .06 : 0;
  }

  /* ---------- labels ---------- */
  function label(text, opts = {}) {
    const c = document.createElement('canvas'); const g = c.getContext('2d'); const fs = opts.fs || 28;
    g.font = `bold ${fs}px "Trebuchet MS", sans-serif`; const w = Math.ceil(g.measureText(text).width) + 28; c.width = w; c.height = fs + 22;
    g.font = `bold ${fs}px "Trebuchet MS", sans-serif`;
    g.fillStyle = opts.bg || 'rgba(40,28,18,.72)'; g.beginPath(); g.roundRect(2, 2, w - 4, c.height - 4, (c.height - 4) / 2); g.fill();
    if (opts.border) { g.strokeStyle = opts.border; g.lineWidth = 3; g.stroke(); }
    g.fillStyle = opts.fg || '#fff8e6'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, c.height / 2 + 1);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); s.renderOrder = 20;
    const h = opts.h || .42; s.scale.set(h * w / c.height, h, 1); s.userData.text = text; s.userData.nnLabel = 1;
    // a label taken off its parent and not put anywhere else frees its picture by itself (speech bubbles, room titles, cabinet signs)
    s.addEventListener('removed', () => setTimeout(() => { if (!s.parent) freeLabel(s); }, 0));
    return s;
  }
  function freeLabel(s) { const m = s && s.material; if (!m || !s.userData.nnLabel) return; if (m.map) m.map.dispose(); m.dispose(); }
  /* free a character that is being thrown away (an avatar rebuilt after a change of look, a family member who left) */
  function free(root) {
    if (!root) return;
    root.traverse(o => {
      if (o.isSprite) { freeLabel(o); return; } if (!o.isMesh) return;
      if (o.geometry && o.geometry.userData.own) o.geometry.dispose();
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m && m.userData.own) m.dispose();
    });
  }
  /* free a throwaway piece of scenery whose meshes and materials were all made just for it (a room shell, a cabinet).
     Textures are left alone unless keepTex is given: then every map not in that list is freed too. Labels free themselves. */
  function freeAll(root, keepTex) {
    if (!root) return;
    root.traverse(o => {
      if (o.isSprite) { if (o.userData.nnLabel) freeLabel(o); else if (o.material) o.material.dispose(); return; } if (!o.isMesh) return;
      if (o.geometry) o.geometry.dispose();
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m) { if (keepTex && m.map && !keepTex.includes(m.map)) m.map.dispose(); m.dispose(); }
    });
  }
  /* what someone typed: a speech bubble with up to five short lines */
  function speech(text) {
    const fs = 30, lh = 37, font = `bold ${fs}px "Trebuchet MS", sans-serif`, c = document.createElement('canvas'), g = c.getContext('2d'); g.font = font;
    const max = 300, L = []; let cur = '';
    for (let w of String(text).split(' ')) {
      if (g.measureText(cur ? cur + ' ' + w : w).width <= max) { cur = cur ? cur + ' ' + w : w; continue; }
      if (cur) L.push(cur); cur = '';
      while (g.measureText(w).width > max) { let n = w.length; while (n > 1 && g.measureText(w.slice(0, n)).width > max) n--; L.push(w.slice(0, n)); w = w.slice(n); }
      cur = w;
    }
    if (cur) L.push(cur); if (L.length > 5) { L.length = 5; L[4] = L[4].slice(0, -1) + '\u2026'; }
    const w = Math.ceil(Math.max(...L.map(l => g.measureText(l).width))) + 40, bh = L.length * lh + 20; c.width = w; c.height = bh + 16;
    g.font = font; g.fillStyle = '#fffaf0'; g.strokeStyle = '#4a3526'; g.lineWidth = 3.5; g.lineJoin = 'round'; const m = w / 2;
    g.beginPath(); g.roundRect(3, 3, w - 6, bh - 6, 22); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(m - 13, bh - 5); g.lineTo(m, bh + 12); g.lineTo(m + 13, bh - 5); g.fill(); g.beginPath(); g.moveTo(m - 13, bh - 3); g.lineTo(m, bh + 12); g.lineTo(m + 13, bh - 3); g.stroke();
    g.fillStyle = '#4a3526'; g.textAlign = 'center'; g.textBaseline = 'middle'; L.forEach((l, i) => g.fillText(l, m, 10 + lh * (i + .5)));
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); s.renderOrder = 21; s.center.set(.5, 0);
    const k = .55 / 52 * (innerWidth < innerHeight ? 1.5 : 1); s.scale.set(w * k, c.height * k, 1); s.userData.text = text; s.userData.nnLabel = 1; s.userData.speech = 1;
    s.addEventListener('removed', () => setTimeout(() => { if (!s.parent) freeLabel(s); }, 0));
    return s;
  }
  function bubble(text) { return label(text, { bg: '#fffaf0', fg: '#4a3526', border: '#4a3526', fs: 30, h: .55 }); }

  window.NNActors = { WEAR, avatar, animate, setRodLook, paletteFor, npc, animateNPC, label, bubble, speech, hash, free, freeLabel, freeAll };
})();
