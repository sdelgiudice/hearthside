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
  /* The Tailor's wardrobe (thirteenth pass). Each row carries its own shelf tag (BUILD_API.md, "Shops"): {} = an ordinary piece
     that rotates, season = spring 0 / summer 1 / autumn 2 / winter 3, festival = festival days only, rare 1..3, set = pieces
     that belong together (a later stage may reward a whole set). New ids only are ever added; none is renamed. */
  const T = (id, name, price, tag, blurb) => ({ id, name, price, tag: tag || {}, blurb });
  WEAR.hat.push(
    T('beret', 'Painter\u2019s Beret', 250, {}, 'Soft, tilted and a little bit artistic. Good for looking at the sea and thinking.'),
    T('flatcap', 'Fishmonger\u2019s Flat Cap', 250, {}, 'Pulled low over the eyes, the way the old hands at the quay wear theirs.'),
    T('bonnet', 'Meadow Bonnet', 300, { set: 'Meadow Picnic' }, 'A brim to keep the sun off and a ribbon to keep the wind from taking it.'),
    T('daisyband', 'Daisy Headband', 200, {}, 'Three daisies that never wilt, on a band that never pinches.'),
    T('bow', 'Big Ribbon Bow', 150, {}, 'One big bow, tied once and worn all day.'),
    T('kerchief', 'Knotted Kerchief', 200, {}, 'Tied at the back to keep your hair out of the bait.'),
    T('visor', 'Sunny Visor', 200, {}, 'All brim and no hat. Keeps the glare off the water.'),
    T('feather', 'Woodland Cap', 350, {}, 'A pointed cap with one bright feather, found on the hill path and never claimed.'),
    T('nightcap', 'Dozy Nightcap', 300, {}, 'For fishing very late, or very early, or not quite awake.'),
    T('topper', 'Tall Topper', 450, {}, 'Rather grand for a pier. Tip it to the fish you let go.'),
    T('brollyhat', 'Brolly Hat', 400, { set: 'Rainy Day' }, 'A little umbrella that follows you about. Both hands stay free for the rod.'),
    T('blossom', 'Blossom Crown', 350, { season: [0] }, 'A twig from the orchard, still in flower. Fennel only has them in spring.'),
    T('tulip', 'Tulip Cap', 400, { season: [0] }, 'Six petals round a green cap. Pick its colour as you would pick a tulip.'),
    T('gob', 'Deckhand\u2019s Cap', 300, { season: [1] }, 'White canvas with the brim turned up, for long bright days on the water.'),
    T('snorkel', 'Snorkel Mask', 350, { season: [1] }, 'Pushed up on your forehead, ready for the cove.'),
    T('acorn', 'Acorn Cap', 350, { season: [2] }, 'Just like the ones the oaks drop, only your size.'),
    T('toadstool', 'Toadstool Cap', 400, { season: [2] }, 'Wide, spotted and cheerful. Small creatures may shelter under it.'),
    T('bobble', 'Bobble Hat', 300, { season: [3] }, 'Ear flaps, strings and a bobble as big as a snowball.'),
    T('earmuffs', 'Fluffy Earmuffs', 250, { season: [3] }, 'Warm ears, and your hair just as you like it.'),
    T('party', 'Party Hat', 200, { festival: 1 }, 'Only on festival days. Worn at a jaunty angle, or it does not count.'),
    T('garland', 'Bunting Crown', 300, { festival: 1 }, 'A string of little flags, borrowed from the plaza and worn round your head.'),
    T('paperboat', 'Paper-Boat Hat', 700, { rare: 1 }, 'Folded from one big sheet. It would float, if you asked it nicely.'),
    T('teacosy', 'Tea-Cosy Hat', 800, { rare: 1 }, 'Knitted for a teapot, with a spout and a handle. Keeps a head just as warm.'),
    T('nest', 'Bird\u2019s-Nest Hat', 1100, { rare: 2 }, 'Three blue eggs and one small tenant who has never once paid rent.'),
    T('beacon', 'Little Lighthouse Hat', 1200, { rare: 2, set: 'Lighthouse Keeper' }, 'A tiny lighthouse on a keeper\u2019s cap. The lamp is always lit.'),
    T('stargazer', 'Stargazer\u2019s Hat', 1200, { rare: 2, set: 'Stargazer' }, 'Tall, midnight blue and sprinkled with stars that show best on meteor nights.'),
    T('diver', 'Brass Diver\u2019s Helmet', 1800, { rare: 3 }, 'Polished brass with a round window. Found in the Workshop loft and mended by Fennel.'));
  WEAR.body.push(
    T('tee', 'Tee & Shorts', 250, { staple: 1 }, 'Short sleeves, short legs and a sun on the front. Always on the rail.'),
    T('jumper', 'Patch Jumper', 350, {}, 'A roll-neck jumper with one bright patch, right where a heart would go.'),
    T('shorts', 'Short Dungarees', 300, {}, 'Your dungarees, cut off at the knee for paddling.'),
    T('waistcoat', 'Tweed Waistcoat', 450, {}, 'A waistcoat, two gold buttons and a bow tie. Very smart for the museum.'),
    T('vest', 'Angler\u2019s Vest', 500, {}, 'More pockets than you have things to put in them, and a lucky float pinned on.'),
    T('poncho', 'Woven Poncho', 400, {}, 'One warm blanket with a hole for your head and two stripes for good luck.'),
    T('sailor', 'Sailor Top', 400, {}, 'A square collar at the back and a red knot at the front.'),
    T('pyjamas', 'Spotty Pyjamas', 350, {}, 'Nobody on the island minds. The fish certainly do not.'),
    T('pinafore', 'Pocket Pinafore', 400, {}, 'A pinafore over your own shirt, made for running about in.'),
    T('gingham', 'Picnic Gingham', 450, { set: 'Meadow Picnic' }, 'Checked like the best picnic cloth, with a white apron for crumbs.'),
    T('keeper', 'Keeper\u2019s Greatcoat', 650, { set: 'Lighthouse Keeper' }, 'Navy wool and brass buttons, cut for long nights up the tower.'),
    T('mac', 'Spotty Mac', 500, { set: 'Rainy Day' }, 'A short spotted mac and wellies up to the knee. Puddles are the point.'),
    T('petal', 'Petal Frock', 450, { season: [0] }, 'A skirt of six big petals. It moves like a flower in a breeze.'),
    T('swim', 'Stripy Bather', 300, { season: [1] }, 'Stripes, bare arms and sandals. Dries in no time.'),
    T('leafjumper', 'Leaf-Fall Jumper', 400, { season: [2] }, 'Knitted with five falling leaves, each a different autumn colour.'),
    T('parka', 'Snowdrift Parka', 550, { season: [3] }, 'Padded all the way down, with a fluffy hem and collar.'),
    T('parade', 'Parade Jacket', 500, { festival: 1 }, 'Gold braid, gold shoulders and white trousers. For leading the festival parade.'),
    T('bee', 'Bumble Jumper', 900, { rare: 1 }, 'Round, stripy and very slightly winged. The flowers will not know the difference.'),
    T('robe', 'Stargazer\u2019s Robe', 1300, { rare: 2, set: 'Stargazer' }, 'A long midnight robe with its own small constellations.'),
    T('divesuit', 'Deep-Sea Suit', 1400, { rare: 2 }, 'Canvas, lead weights and a brass collar. Heavy boots, light heart.'));
  WEAR.acc.push(
    T('satchel', 'Postie\u2019s Satchel', 250, {}, 'A leather satchel on a long strap, for letters, lunch and lucky shells.'),
    T('cape', 'Little Cape', 350, {}, 'A short cape in your hat\u2019s colour. Swishes when you run.'),
    T('bowtie', 'Bow Tie', 150, {}, 'Neat under the chin, in your hat\u2019s colour.'),
    T('earflower', 'Flower Behind the Ear', 150, {}, 'One flower, tucked just so. It takes your hat\u2019s colour.'),
    T('specs', 'Square Specs', 250, {}, 'Square frames for reading the small print on bait tins.'),
    T('rucksack', 'Trail Rucksack', 350, {}, 'Green canvas with a bedroll strapped beneath, packed for the far side of the island.'),
    T('necklace', 'Shell Necklace', 200, {}, 'Three small shells on a string, the pink ones from the cove.'),
    T('spyglass', 'Brass Spyglass', 400, { set: 'Harbour' }, 'Hangs from a belt at your hip. Good for spotting sails and gulls.'),
    T('basket', 'Picnic Basket', 350, { set: 'Meadow Picnic' }, 'A wicker basket on your back, with a checked cloth and a loaf sticking out.'),
    T('lamp', 'Keeper\u2019s Lantern', 450, { set: 'Lighthouse Keeper' }, 'A small storm lantern on your belt, always lit.'),
    T('brolly', 'Furled Brolly', 300, { set: 'Rainy Day' }, 'Rolled tight and slung across your back, just in case.'),
    T('daisychain', 'Daisy Chain', 200, { season: [0] }, 'Made on the lawn and worn across one shoulder.'),
    T('floatie', 'Ducky Ring', 300, { season: [1] }, 'A swimming ring with a friendly head. Purely for show: you stay on dry land.'),
    T('shades', 'Beach Shades', 250, { season: [1] }, 'Dark glasses for bright sand.'),
    T('pumpkin', 'Pumpkin Pail', 300, { season: [2] }, 'A small pumpkin with a handle and a grin that glows.'),
    T('mittens', 'Mittens on a String', 250, { season: [3] }, 'The string goes round your back, so neither one can wander off.'),
    T('sash', 'Rosette Sash', 250, { festival: 1 }, 'A festival sash with a gold rosette. Everyone gets first prize.'),
    T('balloon', 'Festival Balloon', 200, { festival: 1 }, 'Tied on behind so it cannot get away. It bobs along after you.'),
    T('wings', 'Dragonfly Wings', 800, { rare: 1 }, 'Four clear wings on a little harness. They catch the light over water.'),
    T('windup', 'Wind-Up Key', 1000, { rare: 2 }, 'A brass key on your back that turns as you walk. Nobody knows who winds it.'),
    T('starcloak', 'Star-Speckled Cloak', 1300, { rare: 2, set: 'Stargazer' }, 'Midnight blue, with a high collar and stars sewn in by hand.'));

  /* ---------- small shape helpers and shared materials for the wardrobe ----------
     Everything from mat(), mat2(), glow(), ging() and the three below is shared by every character and never disposed. */
  const HP = Math.PI / 2, TAU = Math.PI * 2;
  const mat2Cache = {}; const mat2 = c => mat2Cache[c] || (mat2Cache[c] = new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide }));
  const tint = (c, to, k) => '#' + new THREE.Color(c).lerp(new THREE.Color(to), k).getHexString();
  let brassM = null, glassM = null; const gingCache = {};
  const brass = () => brassM || (brassM = new THREE.MeshPhongMaterial({ color: '#d8a040', shininess: 70, emissive: '#3a2400', side: THREE.DoubleSide }));
  const glass = () => glassM || (glassM = new THREE.MeshLambertMaterial({ color: '#dff6ff', transparent: true, opacity: .62, side: THREE.DoubleSide }));
  function ging(c) {   // picnic-cloth checks in any colour: one tiny picture per colour, kept
    if (gingCache[c]) return gingCache[c];
    const cv = document.createElement('canvas'); cv.width = cv.height = 16; const g = cv.getContext('2d'); g.fillStyle = '#fffaf0'; g.fillRect(0, 0, 16, 16); g.fillStyle = c; g.globalAlpha = .5; g.fillRect(0, 0, 8, 16); g.fillRect(0, 0, 16, 8);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(10, 4); t.magFilter = THREE.NearestFilter;
    return gingCache[c] = new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide });
  }
  const sph = (p, r, m, x, y, z, sx, sy, sz, seg) => { const o = part(p, new THREE.SphereGeometry(r, seg || 10, seg ? Math.max(6, Math.round(seg * .7)) : 8), m, x, y, z); if (sx) o.scale.set(sx, sy, sz); return o; };
  const dome = (p, r, m, x, y, z, arc) => part(p, new THREE.SphereGeometry(r, 20, 10, 0, TAU, 0, Math.PI * (arc || .5)), m, x, y, z);
  const cyl = (p, rt, rb, h, m, x, y, z, open, seg) => part(p, new THREE.CylinderGeometry(rt, rb, h, seg || 16, 1, !!open), m, x, y, z);
  const arcCyl = (p, rt, rb, h, m, x, y, z, from, len, seg) => part(p, new THREE.CylinderGeometry(rt, rb, h, seg || 14, 1, true, from, len), m, x, y, z);
  const ring = (p, R, r, m, x, y, z) => { const o = part(p, new THREE.TorusGeometry(R, r, 6, 20), m, x, y, z); o.rotation.x = HP; return o; };
  const arcTor = (p, R, r, m, x, y, z, len) => part(p, new THREE.TorusGeometry(R, r, 6, 16, len || Math.PI), m, x, y, z);
  const box = (p, w, h, d, m, x, y, z) => part(p, new THREE.BoxGeometry(w, h, d), m, x, y, z);
  const cone = (p, r, h, m, x, y, z, seg) => part(p, new THREE.ConeGeometry(r, h, seg || 8), m, x, y, z);
  const CREAM = '#fbf6ea', GOLD = '#f0c040', NAVY = '#22324a', NIGHT = '#2a3566', WOOD = '#6d4325';

  /* hats that cover the crown: the top of the hair style (buns, spikes, the upper curls) is tucked away under them (buns sit
     low at the back instead); 2 = the whole head is inside (the pony tail too). The older hats are listed too: buns and spikes
     used to poke through their brims. */
  const COVER = { sun: 1, bucket: 1, cap: 1, beanie: 1, boater: 1, captain: 1, frog: 1, lily: 1, sunflower: 1, souwester: 1, beret: 1, flatcap: 1, bonnet: 1, kerchief: 1, feather: 1, nightcap: 1, topper: 1, tulip: 1, gob: 1, acorn: 1, toadstool: 1, bobble: 1, paperboat: 1, teacosy: 1, nest: 1, beacon: 1, stargazer: 1, diver: 2 };

  /* The Tailor's hats. Each gets the hat group (a child of the head: the head is a ball of radius .56 round 0,0,0, face to +z),
     the palette and the hat-colour material. */
  const HAT2 = {
    beret(h, p, hm) { h.position.set(.05, .36, -.06); h.rotation.set(-.22, 0, -.2); sph(h, .6, hm, 0, .08, 0, 1.1, .36, 1.08, 18); ring(h, .5, .05, hm, 0, -.02, 0); cyl(h, .02, .03, .1, hm, 0, .32, 0, 0, 6); },
    flatcap(h, p, hm) { h.position.set(0, .3, .02); h.rotation.x = .06; sph(h, .6, hm, 0, .04, .04, 1.02, .5, 1.18, 18); sph(h, .34, hm, 0, 0, .52, 1.25, .16, .85); sph(h, .05, hm, 0, .34, .04); },
    bonnet(h, p, hm) { h.position.set(0, .08, -.06); dome(h, .62, hm, 0, 0, 0, .6).rotation.x = -.75;
      arcCyl(h, .76, .6, .22, mat2(p.hat), 0, .04, .2, Math.PI - 2, 4, 20).rotation.x = HP; arcTor(h, .61, .04, mat(CREAM), 0, .04, .1, 4).rotation.z = HP - 2;
      for (const s of [-1, 1]) sph(h, .08, mat(CREAM), s * .08, -.52, .4, 1.2, .8, .6); },
    daisyband(h, p, hm) { h.position.set(0, .02, .06); h.rotation.x = -.12; arcTor(h, .62, .035, hm, 0, 0, 0);
      for (const a of [.95, 1.57, 2.19]) { const x = Math.cos(a) * .64, y = Math.sin(a) * .64; sph(h, .1, mat('#ffffff'), x, y, .02, 1, 1, .6); sph(h, .05, mat('#ffd040'), x, y, .07); } },
    bow(h, p, hm) { h.position.set(.3, .5, .2); h.rotation.set(-.2, 0, -.45); for (const s of [-1, 1]) { const c = cone(h, .2, .3, hm, s * .19, 0, 0, 10); c.rotation.z = s * HP; c.scale.z = .5; } sph(h, .09, hm, 0, 0, 0); },
    kerchief(h, p, hm) { h.position.set(0, .06, -.04); dome(h, .6, hm, 0, 0, 0, .5).rotation.x = -.5; const t = cone(h, .26, .5, hm, 0, -.2, -.6, 3); t.rotation.x = Math.PI - .5; t.scale.z = .3; for (const s of [-1, 1]) sph(h, .08, hm, s * .09, -.02, -.66); for (const [x, y, z] of [[-.3, .44, .22], [.28, .5, .02], [0, .58, -.14], [-.36, .36, -.3], [.36, .3, -.34]]) sph(h, .05, mat('#ffffff'), x, y, z); },
    visor(h, p, hm) { h.position.set(0, .2, 0); h.rotation.x = -.1; ring(h, .585, .05, hm, 0, 0, 0); part(h, new THREE.CylinderGeometry(.46, .46, .04, 16, 1, false, -HP, Math.PI), mat2(tint(p.hat, '#ffffff', .45)), 0, -.03, .42).scale.set(1.1, 1, 1.15); },
    feather(h, p, hm) { h.position.set(0, .26, -.02); h.rotation.x = -.2; dome(h, .6, hm, 0, -.04, 0, .42); const c = cone(h, .56, 1.0, hm, 0, .42, -.14, 16); c.rotation.x = -.42; c.scale.z = 1.1; ring(h, .585, .07, mat(tint(p.hat, '#000000', .2)), 0, 0, 0);
      const f = cone(h, .09, .7, mat('#f6f0e0'), .54, .34, -.1, 5); f.rotation.set(-.75, 0, -.3); f.scale.z = .4; },
    nightcap(h, p, hm) { h.position.set(0, .18, -.03); h.rotation.x = -.14; dome(h, .59, hm, 0, 0, 0, .5); ring(h, .58, .07, mat(CREAM), 0, -.01, 0);
      cone(h, .34, .6, hm, .2, .62, 0, 12).rotation.z = -.9; cone(h, .16, .4, hm, .62, .62, 0, 10).rotation.z = -2.3; sph(h, .12, mat(CREAM), .8, .46, 0); },
    topper(h, p, hm) { h.position.set(0, .4, -.06); h.rotation.x = -.2; cyl(h, .62, .62, .05, hm, 0, 0, 0, 0, 20); cyl(h, .43, .4, .6, hm, 0, .32, 0, 0, 18); ring(h, .415, .045, mat('#e8604c'), 0, .1, 0); },
    brollyhat(h, p, hm) { h.position.set(0, .3, -.03); h.rotation.x = -.1; cyl(h, .2, .27, .1, hm, 0, .24, 0, 0, 12); cyl(h, .025, .025, .5, mat(WOOD), 0, .52, 0, 0, 6);
      part(h, new THREE.ConeGeometry(.82, .3, 8, 1, true), mat2(p.hat), 0, .66, 0); sph(h, .05, mat(WOOD), 0, .84, 0); },
    blossom(h, p, hm) { h.position.set(0, .3, -.03); h.rotation.x = -.22; ring(h, .55, .03, mat('#7a5232'), 0, 0, 0);
      for (let i = 0; i < 9; i++) { const a = -.9 + i * .42, leaf = i % 3 === 1; sph(h, leaf ? .07 : .11, mat(leaf ? '#6aa84a' : i % 2 ? '#ffd0e0' : '#ff9ac0'), Math.sin(a) * .57, .03, Math.cos(a) * .57, 1, .7, 1); } },
    tulip(h, p, hm) { h.position.set(0, .2, -.03); h.rotation.x = -.15; dome(h, .59, mat('#5a9a3a'), 0, 0, 0, .5);
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, q = sph(h, .3, hm, Math.sin(a) * .3, .5, Math.cos(a) * .3, .8, 1.2, .4, 12); q.rotation.order = 'YXZ'; q.rotation.set(.25, a, 0); } },
    gob(h, p, hm) { h.position.set(0, .3, -.04); h.rotation.x = -.18; dome(h, .5, mat(CREAM), 0, .12, 0, .5).scale.y = .7; cyl(h, .66, .54, .24, mat2(CREAM), 0, .1, 0, 1, 20); ring(h, .56, .035, hm, 0, 0, 0); },
    snorkel(h, p, hm) { ring(h, .6, .035, mat('#3a3a44'), 0, .22, -.02).rotation.x = HP - .35;
      const f = cyl(h, .16, .16, .12, hm, 0, .4, .42, 0, 14); f.rotation.x = HP - .5; f.scale.x = 1.7; const l = cyl(h, .13, .13, .135, mat('#a8e0f0'), 0, .4, .43, 0, 14); l.rotation.x = HP - .5; l.scale.x = 1.8;
      cyl(h, .045, .045, .7, mat('#f6f0e0'), -.6, .35, -.05, 0, 8); sph(h, .07, mat('#f2a35e'), -.6, .72, -.05); },
    acorn(h, p, hm) { h.position.set(0, .2, -.03); h.rotation.x = -.14; dome(h, .6, mat('#8a5a32'), 0, 0, 0, .5).scale.y = .8; ring(h, .59, .06, mat('#a87840'), 0, 0, 0); ring(h, .47, .045, mat('#7a4c28'), 0, .28, 0);
      cyl(h, .035, .06, .22, mat('#5a3a20'), .04, .56, 0, 0, 6).rotation.z = -.3; sph(h, .16, mat('#d9822e'), -.42, .3, .32, .7, .25, 1.2).rotation.y = -.6; },
    toadstool(h, p, hm) { h.position.set(0, .2, -.03); h.rotation.x = -.14; dome(h, .8, hm, 0, 0, 0, .5).scale.y = .62; cyl(h, .78, .6, .06, mat(CREAM), 0, -.02, 0, 0, 20);
      for (let i = 0; i < 6; i++) { const a = i * 1.05 + .3, rr = i % 2 ? .58 : .34; sph(h, i % 2 ? .1 : .12, mat('#ffffff'), Math.sin(a) * rr, .62 * Math.sqrt(.64 - rr * rr), Math.cos(a) * rr, 1, .5, 1); } },
    bobble(h, p, hm) { h.position.set(0, .2, -.03); h.rotation.x = -.14; const tc = mat(tint(p.hat, '#ffffff', .65)); dome(h, .59, hm, 0, 0, 0, .52); ring(h, .585, .09, tc, 0, -.02, 0); ring(h, .5, .04, tc, 0, .3, 0); sph(h, .2, tc, 0, .66, 0, 1, 1, 1, 12);
      for (const s of [-1, 1]) { sph(h, .2, hm, s * .56, -.2, .02, .45, 1, .8); cyl(h, .015, .015, .3, tc, s * .58, -.5, .02, 0, 4); sph(h, .07, tc, s * .58, -.66, .02); } },
    earmuffs(h, p, hm) { arcTor(h, .61, .035, mat('#4a4a54'), 0, 0, 0); for (const s of [-1, 1]) sph(h, .2, hm, s * .6, -.04, 0, .6, 1, 1, 12); },
    party(h, p, hm) { h.position.set(0, .5, -.02); h.rotation.set(-.15, 0, .12); cone(h, .3, .72, hm, 0, .34, 0, 14); ring(h, .21, .035, mat(GOLD), 0, .22, 0); ring(h, .11, .03, mat(GOLD), 0, .46, 0); sph(h, .09, mat('#ffffff'), 0, .72, 0); },
    garland(h, p, hm) { h.position.set(0, .32, -.03); h.rotation.x = -.2; ring(h, .58, .02, mat('#7a5232'), 0, 0, 0); const fc = ['#e8604c', GOLD, '#5a8fc8', '#7ab86a'];
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + .39, f = cone(h, .15, .28, mat(fc[i % 4]), Math.sin(a) * .62, -.13, Math.cos(a) * .62, 3); f.rotation.order = 'YXZ'; f.rotation.set(Math.PI, a, 0); f.scale.z = .3; } },
    paperboat(h, p, hm) { h.position.set(0, .34, -.03); h.rotation.x = -.14; part(h, new THREE.ConeGeometry(.62, .62, 4, 1, false, Math.PI / 4), mat(CREAM), 0, .4, 0).scale.set(1.25, 1, .4); box(h, 1.2, .16, .44, mat(CREAM), 0, .1, 0); box(h, 1.22, .05, .46, mat('#5a8fc8'), 0, .1, 0); },
    teacosy(h, p, hm) { h.position.set(0, .18, -.03); h.rotation.x = -.12; dome(h, .62, hm, 0, 0, 0, .5).scale.y = 1.05; ring(h, .61, .07, mat(CREAM), 0, -.01, 0); ring(h, .5, .04, mat(CREAM), 0, .37, 0);
      cyl(h, .06, .1, .4, hm, .68, .3, 0, 0, 8).rotation.z = -.9; arcTor(h, .17, .045, hm, -.6, .28, 0).rotation.z = HP; sph(h, .1, mat(CREAM), 0, .68, 0); },
    nest(h, p, hm) { h.position.set(0, .56, -.06); h.rotation.x = -.15; ring(h, .3, .1, mat('#a87840'), 0, .05, 0); cyl(h, .34, .28, .12, mat('#8a6238'), 0, -.02, 0, 0, 12);
      for (const [x, z] of [[-.1, .08], [.1, .1], [0, -.1]]) sph(h, .09, mat('#bfe4ee'), x, .1, z, .85, 1.1, .85);
      sph(h, .12, mat('#f6d048'), .3, .22, -.02); sph(h, .085, mat('#f6d048'), .33, .37, .05); cone(h, .035, .1, mat('#f2a35e'), .35, .37, .14, 5).rotation.x = HP; },
    beacon(h, p, hm) { h.position.set(0, .2, -.03); h.rotation.x = -.12; dome(h, .59, hm, 0, 0, 0, .5); ring(h, .58, .06, mat(tint(p.hat, '#000000', .25)), 0, -.01, 0);
      cyl(h, .15, .22, .38, mat(CREAM), 0, .75, 0, 0, 12); cyl(h, .19, .205, .11, mat('#c8443a'), 0, .72, 0, 0, 12); cyl(h, .22, .22, .04, mat(NAVY), 0, .96, 0, 0, 12);
      cyl(h, .11, .11, .13, glow('#ffe890'), 0, 1.04, 0, 0, 10); cone(h, .17, .16, mat('#c8443a'), 0, 1.18, 0, 10); },
    stargazer(h, p, hm) { h.position.set(0, .3, -.05); h.rotation.x = -.2; const nb = mat(NIGHT); cyl(h, .8, .84, .05, nb, 0, 0, 0, 0, 22); cyl(h, .12, .6, .6, nb, 0, .32, 0); cone(h, .125, .4, nb, .1, .76, -.04).rotation.z = -.6; ring(h, .575, .04, mat(GOLD), 0, .06, 0);
      for (const [a, y] of [[.4, .2], [2.2, .25], [4.2, .2], [1.2, .44], [3.3, .44]]) { const rr = .61 - .8 * (y - .02); sph(h, .05, glow('#ffe070'), Math.sin(a) * rr, y, Math.cos(a) * rr); } },
    diver(h, p, hm) { const b = brass(), dk = mat('#8a6a30'); part(h, new THREE.SphereGeometry(.76, 24, 14, 0, TAU, .72, Math.PI - .72), b, 0, 0, 0).rotation.x = HP; part(h, new THREE.TorusGeometry(.5, .06, 8, 22), dk, 0, 0, .58);
      for (const s of [-1, 1]) { part(h, new THREE.TorusGeometry(.16, .04, 6, 12), dk, s * .74, .05, 0).rotation.y = HP; sph(h, .13, mat('#a8e0f0'), s * .7, .05, 0, .4, 1, 1); }
      cyl(h, .1, .14, .12, dk, 0, .78, 0, 0, 10); cyl(h, .5, .62, .16, b, 0, -.62, 0, 1, 18); }
  };

  /* A round, friendly head with real 3D features so the face reads from any angle. Eyes blink. */
  function buildHead(head, pal, accs) {
    const R = .56, sk = mat(pal.skin), hr = mat(pal.hair), hs = pal.hs | 0, cv = COVER[pal.hatK] | 0;
    part(head, new THREE.SphereGeometry(R, 24, 18), sk, 0, 0, 0).scale.set(1.04, .96, 1);
    for (const s of [-1, 1]) part(head, new THREE.SphereGeometry(.12, 10, 8), sk, s * .57, -.06, -.02).scale.set(.6, 1, .8);
    // hair: a cap at the back plus a soft fringe and side tufts, then the chosen style on top
    const cap = part(head, new THREE.SphereGeometry(R + .035, 22, 12, 0, Math.PI * 2, 0, Math.PI * .56), hr, 0, .02, -.05); cap.rotation.x = -.42;
    for (const [x, y, z, r] of [[-.3, .26, .42, .15], [-.08, .31, .47, .16], [.16, .29, .46, .15], [.34, .22, .39, .13]]) part(head, new THREE.SphereGeometry(r, 10, 8), hr, x, y, z).scale.set(1.15, .7, .55);
    for (const s of [-1, 1]) part(head, new THREE.SphereGeometry(.13, 10, 8), hr, s * .53, .08, .1).scale.set(.5, hs === 1 ? 2.6 : 1.3, .8);
    if (hs === 1) part(head, new THREE.SphereGeometry(.5, 16, 10), hr, 0, -.2, -.2).scale.set(1.12, .9, .8);
    if (hs === 2 && cv < 2) { part(head, new THREE.SphereGeometry(.2, 12, 8), hr, 0, .1, -.62); part(head, new THREE.SphereGeometry(.17, 12, 8), hr, 0, -.2, -.74).scale.set(.9, 1.7, .9); part(head, new THREE.TorusGeometry(.1, .035, 6, 10), mat('#e8604c'), 0, .0, -.66); }
    if (hs === 3) for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, up = i % 2; if (up && cv) continue; part(head, new THREE.SphereGeometry(.19, 10, 8), hr, Math.cos(a) * (.5 - up * .12), .1 + up * .32, Math.sin(a) * (.45 - up * .1) - .08); }
    if (hs === 4 && cv < 2) for (const s of [-1, 1]) { if (cv) part(head, new THREE.SphereGeometry(.18, 12, 10), hr, s * .42, -.14, -.36); else part(head, new THREE.SphereGeometry(.2, 12, 10), hr, s * .4, .5, -.1); }
    if (hs === 5 && !cv) for (let i = 0; i < 7; i++) { const a = (i - 3) * .32, c = part(head, new THREE.ConeGeometry(.12, .34, 6), hr, Math.sin(a) * .42, .5 + Math.cos(a) * .12, -.02 - (i % 2) * .16); c.rotation.z = -a; }
    const eyes = new THREE.Group(); head.add(eyes);
    for (const s of [-1, 1]) {
      const e = part(eyes, new THREE.SphereGeometry(.085, 14, 12), mat('#2a1a14'), s * .2, -.02, .505); e.scale.set(.85, 1.3, .5);
      part(eyes, new THREE.SphereGeometry(.03, 8, 6), glow('#ffffff'), s * .2 - .025, .035, .55);
      const ch = part(head, new THREE.SphereGeometry(.09, 10, 8), mat('#f09a86'), s * .33, -.16, .425); ch.scale.set(1, .6, .3); ch.castShadow = false;
    }
    part(head, new THREE.SphereGeometry(.05, 8, 6), sk, 0, -.09, .56);
    const mouth = part(head, new THREE.TorusGeometry(.09, .018, 6, 14, Math.PI), mat('#8a3a30'), 0, -.17, .515); mouth.rotation.z = Math.PI; mouth.rotation.x = .25;
    return eyes;
  }
  function buildHead2(head, pal, accs) { for (const a of accs) if (FACE2[a]) FACE2[a](head, pal); }
  const glowCache = {}; const glow = c => glowCache[c] || (glowCache[c] = new THREE.MeshBasicMaterial({ color: c }));
  function buildHat(head, pal, u) {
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
    else if (HAT2[k]) HAT2[k](hat, pal, hm, u);
    return hat;
  }

  /* The Tailor's outfits. make(body, pal, ov, sh, sk) builds the torso (the body group: feet at 0, neck about 1.33, the
     head ball sits at 1.84, face to +z, arms hang at x = ±.37). leg / sleeve: 'ov' bottom colour, 'sh' top colour, 'sk' skin,
     or a fixed colour; boot: a colour; short: short sleeves; cuff: a short trouser leg over a bare one. */
  function dung(b, ov, sh) {      // the dungarees every islander starts in
    part(b, new THREE.SphereGeometry(.42, 18, 14), ov, 0, .78, 0).scale.set(1, .95, .9);
    part(b, new THREE.CylinderGeometry(.27, .39, .42, 16), sh, 0, 1.12, 0);
    part(b, new THREE.BoxGeometry(.4, .36, .06), ov, 0, 1.06, .335).rotation.x = -.2;
    for (const s of [-1, 1]) { const st = part(b, new THREE.BoxGeometry(.08, .44, .05), ov, s * .17, 1.19, .27); st.rotation.x = -.45;
      const sb = part(b, new THREE.BoxGeometry(.08, .46, .05), ov, s * .15, 1.12, -.32); sb.rotation.x = .3; part(b, new THREE.SphereGeometry(.035, 8, 6), mat('#f6d060'), s * .16, 1.19, .35); }
  }
  const base = (b, hip, chest) => { sph(b, .42, hip, 0, .78, 0, 1, .95, .9, 16); cyl(b, .27, .39, .42, chest, 0, 1.12, 0); };
  const dots = (b, m, r, list, rad) => { for (const [a, y] of list) { const q = rad(y); sph(b, r, m, Math.sin(a) * q, y, Math.cos(a) * q); } };
  const BODY2 = {
    tee: { leg: 'sk', cuff: 'ov', short: 1, boot: '#f6f0e0', make(b, p, ov, sh) { base(b, ov, sh); ring(b, .345, .035, ov, 0, 1.06, 0); sph(b, .075, mat('#ffd040'), 0, 1.2, .3, 1, 1, .35); } },
    jumper: { make(b, p, ov, sh) { sph(b, .42, ov, 0, .74, 0, 1, .8, .9, 16); cyl(b, .3, .44, .6, sh, 0, 1.06, 0); ring(b, .25, .08, sh, 0, 1.37, 0); ring(b, .43, .05, sh, 0, .78, 0); sph(b, .1, mat('#e8604c'), .15, 1.1, .34, 1, 1, .35); } },
    shorts: { leg: 'sk', cuff: 'ov', boot: '#b8683a', make(b, p, ov, sh) { dung(b, ov, sh); box(b, .2, .14, .03, sh, 0, 1.04, .375).rotation.x = -.2; } },
    waistcoat: { boot: '#6a4a3a', make(b, p, ov, sh) { base(b, ov, sh); arcCyl(b, .3, .425, .46, mat2('#7a5a3a'), 0, 1.11, 0, .4, TAU - .8, 16);
      for (let k = 0; k < 2; k++) sph(b, .03, mat(GOLD), .12, 1.0 + k * .14, .39 - k * .04);
      for (const s of [-1, 1]) { const c = cone(b, .08, .14, mat('#c8443a'), s * .08, 1.27, .335, 8); c.rotation.z = s * HP; c.scale.z = .5; } sph(b, .04, mat('#c8443a'), 0, 1.27, .34); } },
    vest: { boot: '#4a6a4a', make(b, p, ov, sh) { base(b, ov, sh); arcCyl(b, .32, .45, .52, mat2('#9a9a62'), 0, 1.09, 0, .45, TAU - .9, 16); ring(b, .3, .05, mat('#7a7a4a'), 0, 1.33, 0);
      for (const s of [-1, 1]) box(b, .16, .14, .05, mat('#7a7a4a'), s * .25, .98, .37).rotation.y = s * .55; sph(b, .045, mat('#e8604c'), .21, 1.2, .32); } },
    poncho: { make(b, p, ov, sh) { sph(b, .42, ov, 0, .78, 0, 1, .95, .9, 16); part(b, new THREE.CylinderGeometry(.4, .7, .62, 16, 1, true), mat2(p.overalls), 0, 1.08, 0);
      ring(b, .59, .035, sh, 0, 1.0, 0); ring(b, .65, .035, sh, 0, .88, 0); ring(b, .3, .1, sh, 0, 1.38, 0); } },
    sailor: { boot: '#22324a', make(b, p, ov, sh) { const nv = mat('#2a4a7a'); base(b, ov, sh); box(b, .46, .26, .03, nv, 0, 1.2, -.325).rotation.x = .26;
      for (const s of [-1, 1]) { const v = box(b, .07, .3, .04, nv, s * .1, 1.2, .335); v.rotation.set(-.28, 0, s * .45); } sph(b, .06, mat('#c8443a'), 0, 1.06, .39); ring(b, .395, .03, nv, 0, .93, 0); } },
    pyjamas: { leg: 'sh', sleeve: 'sh', boot: '#f2a0b8', make(b, p, ov, sh) { base(b, sh, sh); ring(b, .3, .05, mat(tint(p.shirt, '#ffffff', .5)), 0, 1.33, 0); for (let k = 0; k < 3; k++) sph(b, .03, mat('#ffffff'), 0, 1.22 - k * .12, .3 + k * .035);
      dots(b, ov, .05, [[1.2, 1.08], [2.6, 1.14], [4.0, 1.06], [5.2, 1.14]], () => .335); for (const a of [.7, 2.1, 3.5, 4.9, 5.9]) sph(b, .055, ov, Math.sin(a) * .41, .8, Math.cos(a) * .37); } },
    pinafore: { leg: 'sk', boot: '#c8443a', make(b, p, ov, sh) { part(b, new THREE.CylinderGeometry(.3, .6, .5, 18, 1, true), mat2(p.overalls), 0, .78, 0); cyl(b, .27, .39, .42, sh, 0, 1.12, 0);
      box(b, .36, .3, .05, ov, 0, 1.1, .34).rotation.x = -.2; for (const s of [-1, 1]) { box(b, .08, .44, .05, ov, s * .17, 1.19, .27).rotation.x = -.45; box(b, .08, .46, .05, ov, s * .15, 1.12, -.32).rotation.x = .3; }
      box(b, .16, .13, .03, sh, .2, .76, .43).rotation.x = -.55; } },
    gingham: { leg: 'sk', boot: '#8a5a3a', make(b, p, ov, sh) { const gm = ging(p.overalls); part(b, new THREE.ConeGeometry(.64, .9, 18, 1, true), gm, 0, .84, 0); cyl(b, .27, .36, .42, gm, 0, 1.12, 0);
      arcCyl(b, .235, .555, .45, mat2(CREAM), 0, .775, 0, -.6, 1.2, 8); ring(b, .3, .05, mat(CREAM), 0, 1.33, 0); } },
    keeper: { leg: NAVY, sleeve: NAVY, boot: '#2a2a30', make(b, p, ov, sh) { const nv = mat(NAVY), r = y => .3 + .28 * (1.39 - y) / .98; cyl(b, .3, .58, .98, nv, 0, .9, 0); cyl(b, .3, .5, .2, mat('#2c4266'), 0, 1.26, 0); ring(b, .25, .08, sh, 0, 1.38, 0);
      for (const s of [-1, 1]) for (let k = 0; k < 2; k++) { const y = 1.02 - k * .2; sph(b, .035, brass(), s * .1, y, r(y) - .005); } ring(b, .47, .04, mat('#141a28'), 0, .8, 0); box(b, .1, .1, .04, brass(), 0, .8, .5); } },
    mac: { leg: '#f0c040', sleeve: 'ov', boot: '#f0c040', make(b, p, ov, sh) { sph(b, .4, ov, 0, .78, 0, 1, .9, .9, 14); part(b, new THREE.CylinderGeometry(.28, .62, .72, 16, 1, true), mat2(p.overalls), 0, 1.03, 0); ring(b, .3, .07, mat(tint(p.overalls, '#ffffff', .35)), 0, 1.36, 0);
      dots(b, mat('#ffffff'), .06, [[.5, 1.1], [2.6, 1.1], [4.6, 1.1], [1.5, .85], [3.6, .85], [5.6, .85]], y => .285 + .34 * (1.39 - y) / .72); } },
    petal: { leg: 'sk', sleeve: 'ov', boot: '#6aa84a', make(b, p, ov, sh) { const lc = tint(p.overalls, '#ffffff', .55), lt = mat(lc); cyl(b, .27, .36, .42, ov, 0, 1.12, 0); part(b, new THREE.CylinderGeometry(.3, .5, .42, 14, 1, true), mat2(lc), 0, .76, 0); ring(b, .36, .05, mat('#6aa84a'), 0, .95, 0);
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + .52, q = sph(b, .3, i % 2 ? lt : ov, Math.sin(a) * .36, .72, Math.cos(a) * .36, .95, 1.1, .16, 12); q.rotation.order = 'YXZ'; q.rotation.set(-.6, a, 0); } } },
    swim: { leg: 'sk', sleeve: 'sk', boot: '#c89a58', make(b, p, ov, sh) { const w = mat('#ffffff'); base(b, ov, ov); ring(b, .365, .03, w, 0, 1.02, 0); ring(b, .31, .03, w, 0, 1.2, 0); ring(b, .42, .03, w, 0, .82, 0).scale.y = .9; } },
    leafjumper: { make(b, p, ov, sh) { const r = y => .3 + .14 * (1.36 - y) / .6, lc = ['#d9822e', '#c8443a', '#f0c040', '#e8a03a', '#a8402a']; sph(b, .42, ov, 0, .74, 0, 1, .8, .9, 16); cyl(b, .3, .44, .6, sh, 0, 1.06, 0); ring(b, .25, .08, sh, 0, 1.37, 0); ring(b, .43, .05, sh, 0, .78, 0);
      [[.35, 1.16], [-.45, .96], [2.2, 1.1], [3.5, .96], [4.4, 1.16]].forEach(([a, y], i) => { const q = sph(b, .1, mat(lc[i]), Math.sin(a) * r(y), y, Math.cos(a) * r(y), .7, 1, .25); q.rotation.order = 'YXZ'; q.rotation.set(0, a, i % 2 ? .6 : -.5); }); } },
    parka: { boot: '#8a5a3a', sleeve: 'ov', make(b, p, ov, sh) { const fur = mat(CREAM), dk = mat(tint(p.overalls, '#000000', .14)); cyl(b, .34, .52, .8, ov, 0, .97, 0); ring(b, .405, .03, dk, 0, 1.1, 0); ring(b, .46, .03, dk, 0, .85, 0);
      ring(b, .5, .1, fur, 0, .6, 0); ring(b, .3, .12, fur, 0, 1.36, 0); sph(b, .3, ov, 0, 1.4, -.32, 1.1, .8, .7, 12); } },
    parade: { leg: CREAM, sleeve: 'ov', boot: '#2a2a30', make(b, p, ov, sh) { const gd = mat(GOLD); base(b, mat(CREAM), ov); for (let k = 0; k < 3; k++) box(b, .3 - k * .04, .035, .03, gd, 0, 1.24 - k * .1, .3 + k * .028).rotation.x = -.28;
      for (const s of [-1, 1]) sph(b, .12, gd, s * .38, 1.37, 0, 1.2, .5, 1.2); ring(b, .4, .04, gd, 0, .93, 0).scale.y = .92; } },
    bee: { leg: '#3a2e28', sleeve: '#3a2e28', boot: '#3a2e28', make(b, p, ov, sh) { const dk = mat('#3a2e28'); sph(b, .52, mat('#f6c838'), 0, .95, 0, 1, 1, .95, 18); ring(b, .5, .05, dk, 0, 1.1, 0).scale.y = .95; ring(b, .5, .05, dk, 0, .8, 0).scale.y = .95;
      for (const s of [-1, 1]) { const w = sph(b, .22, glass(), s * .2, 1.25, -.47, .9, 1.3, .2); w.rotation.z = -s * .5; w.castShadow = false; } cone(b, .06, .16, dk, 0, .62, -.47).rotation.x = -2.2; } },
    robe: { leg: NIGHT, sleeve: NIGHT, boot: '#3a3a54', make(b, p, ov, sh) { const nb = mat(NIGHT), gd = mat(GOLD), r = y => .28 + .32 * (1.39 - y); cyl(b, .28, .6, 1.0, nb, 0, .89, 0); ring(b, .59, .035, gd, 0, .42, 0); ring(b, .44, .03, gd, 0, .9, 0); ring(b, .3, .07, mat('#3a4a86'), 0, 1.36, 0);
      dots(b, glow('#ffe070'), .04, [[.5, 1.12], [-.6, .72], [1.9, .66], [2.9, 1.08], [4.0, .7], [5.0, 1.14]], y => r(y) + .005); } },
    divesuit: { leg: '#c8a878', sleeve: '#c8a878', boot: '#5a5040', make(b, p, ov, sh) { const tan = mat('#c8a878'), ld = mat('#6a7078'); base(b, tan, tan); cyl(b, .34, .46, .14, brass(), 0, 1.3, 0); ring(b, .41, .045, mat('#4a3526'), 0, .93, 0).scale.y = .92;
      for (const s of [-1, 1]) { box(b, .14, .16, .07, ld, s * .2, .9, .37); sph(b, .035, mat('#8a6a30'), s * .2, 1.31, .36); } box(b, .26, .2, .04, brass(), 0, 1.12, .345).rotation.x = -.27; } }
  };
  /* The Tailor's extras that sit on the body (the ones on the face or by the ear are in buildHead). u = the avatar's own
     notes: u.sway bobs a little, u.key turns as you walk (animate). */
  const strap = (b, R, r, m, y, tilt) => { const s = part(b, new THREE.TorusGeometry(R, r, 5, 18), m, 0, y, 0); s.rotation.set(HP, tilt, 0); return s; };
  const ACC2 = {
    satchel(b, p) { const lt = mat('#8a5a32'); strap(b, .4, .025, mat('#5a3a20'), 1.08, .7); const q = box(b, .3, .26, .13, lt, -.34, .8, -.3); q.rotation.y = .6; const f = box(b, .31, .12, .14, mat('#a87840'), -.34, .87, -.3); f.rotation.y = .6; sph(b, .03, mat(GOLD), -.39, .82, -.37); },
    cape(b, p) { arcCyl(b, .3, .6, .82, mat2(p.hat), 0, .96, -.02, Math.PI * .55, Math.PI * .9); ring(b, .3, .06, mat(p.hat), 0, 1.36, 0); sph(b, .05, mat(GOLD), 0, 1.29, .3); },
    bowtie(b, p) { const m = mat(p.hat); for (const s of [-1, 1]) { const c = cone(b, .09, .16, m, s * .09, 1.25, .345, 8); c.rotation.z = s * HP; c.scale.z = .5; } sph(b, .045, m, 0, 1.25, .35); },
    rucksack(b, p) { const gr = mat('#6a8a4a'), dk = mat('#4a6a3a'); sph(b, .3, gr, 0, 1.0, -.44, 1.05, 1.15, .7, 12); cyl(b, .11, .11, .56, mat('#d8c08a'), 0, .7, -.5, 0, 10).rotation.z = HP; box(b, .26, .2, .08, dk, 0, .98, -.64);
      for (const s of [-1, 1]) box(b, .07, .46, .05, dk, s * .17, 1.14, -.3).rotation.x = .3; },
    necklace(b, p) { ring(b, .33, .018, mat('#c8a35a'), 0, 1.3, .02).rotation.x = HP + .4; for (const k of [-1, 0, 1]) sph(b, k ? .045 : .06, mat(k ? '#f4b8b0' : CREAM), k * .1, 1.17 + Math.abs(k) * .03, .34 - Math.abs(k) * .015, 1, 1, .6); },
    spyglass(b, p) { ring(b, .425, .035, mat('#4a3526'), 0, .9, 0).scale.y = .9; cyl(b, .05, .065, .3, brass(), .24, .76, -.38, 0, 10).rotation.z = .25; cyl(b, .035, .045, .2, brass(), .3, .52, -.38, 0, 10).rotation.z = .25; },
    basket(b, p) { const w = mat('#c89a58'), d = mat('#a87840'); box(b, .44, .3, .3, w, 0, .92, -.5); box(b, .48, .05, .34, d, 0, 1.08, -.5); box(b, .3, .06, .24, ging('#e8604c'), -.07, 1.11, -.5).rotation.z = .08; arcTor(b, .2, .025, d, 0, 1.08, -.5);
      cyl(b, .045, .045, .4, mat('#e8c078'), .14, 1.2, -.5, 0, 8).rotation.z = -.4; },
    lamp(b, p) { const dk = mat('#3a3a44'); cyl(b, .1, .12, .05, dk, -.26, .99, -.5, 0, 8); cyl(b, .09, .09, .2, glow('#ffd870'), -.26, .86, -.5, 0, 8); cyl(b, .12, .1, .05, dk, -.26, .74, -.5, 0, 8); part(b, new THREE.TorusGeometry(.07, .015, 5, 10), dk, -.26, 1.07, -.5); },
    brolly(b, p) { cone(b, .085, .85, mat(p.hat), .02, .92, -.44, 8).rotation.z = Math.PI + .55; arcTor(b, .07, .022, mat(WOOD), -.26, 1.33, -.44, Math.PI * 1.2); strap(b, .4, .02, mat('#5a3a20'), 1.08, -.7); },
    daisychain(b, p) { const t = .55, R = .4; for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, c = Math.cos(a) * R; sph(b, i % 2 ? .045 : .07, mat(i % 2 ? '#ffd040' : '#ffffff'), c * Math.cos(t), 1.08 + c * Math.sin(t), Math.sin(a) * R); } },
    floatie(b, p) { const m = mat(p.hat); ring(b, .62, .16, m, 0, .92, 0); sph(b, .16, m, 0, 1.1, .64, 1, 1, 1, 12); sph(b, .07, mat('#f2a35e'), 0, 1.07, .79, 1.2, .5, 1); for (const s of [-1, 1]) sph(b, .025, mat('#231a14'), s * .07, 1.15, .77); },
    pumpkin(b, p) { sph(b, .2, mat('#e8862e'), .1, .9, -.5, 1.15, .9, 1.15, 12); cyl(b, .03, .04, .1, mat('#5a9a3a'), .1, 1.1, -.5, 0, 6); arcTor(b, .16, .015, mat('#4a3526'), .1, 1.04, -.5); for (const s of [-1, 1]) sph(b, .035, glow('#ffe070'), .1 + s * .07, .94, -.72); },
    mittens(b, p) { arcTor(b, .42, .015, mat(CREAM), 0, 1.22, 0).rotation.x = -HP - .4; },
    sash(b, p) { const m = mat(p.hat), gd = mat(GOLD); strap(b, .37, .055, m, 1.08, .7); sph(b, .1, gd, 0, 1.08, .37, 1, 1, .4); sph(b, .05, m, 0, 1.08, .41); for (const s of [-1, 1]) box(b, .05, .18, .02, gd, s * .05, .95, .385).rotation.z = s * .25; },
    balloon(b, p, u) { const g = new THREE.Group(); g.position.set(-.2, 1.2, -.42); b.add(g); u.sway = g; cyl(g, .008, .008, 1.5, mat('#ffffff'), 0, .75, 0, 0, 4); sph(g, .3, mat(p.hat), 0, 1.78, 0, 1, 1.15, 1, 14); cone(g, .05, .08, mat(p.hat), 0, 1.42, 0, 6); g.rotation.x = -.18; },
    wings(b, p) { for (const s of [-1, 1]) { const a = sph(b, .3, glass(), s * .34, 1.3, -.42, 1.25, .42, .08); a.rotation.z = s * .5; a.castShadow = false; const c = sph(b, .24, glass(), s * .3, 1.02, -.42, 1.1, .38, .08); c.rotation.z = -s * .35; c.castShadow = false; } sph(b, .06, mat('#5a8a8a'), 0, 1.15, -.4, 1, 2, 1); },
    windup(b, p, u) { const g = new THREE.Group(); g.position.set(0, 1.05, -.5); b.add(g); u.key = g; cyl(g, .035, .035, .3, brass(), 0, 0, 0, 0, 8).rotation.x = HP; for (const s of [-1, 1]) part(g, new THREE.TorusGeometry(.1, .035, 6, 12), brass(), s * .11, 0, -.16); cyl(b, .09, .09, .03, mat('#8a6a30'), 0, 1.05, -.37, 0, 10).rotation.x = HP; },
    starcloak(b, p) { const nb = mat2(NIGHT), r = y => .31 + .36 * (1.375 - y) / .95; arcCyl(b, .3, .66, .95, nb, 0, .9, -.02, HP, Math.PI); arcCyl(b, .42, .3, .16, nb, 0, 1.42, -.02, HP, Math.PI); sph(b, .05, mat(GOLD), 0, 1.29, .3);
      for (const [a, y] of [[2.1, 1.15], [3.0, 1.2], [4.1, 1.1], [2.4, .8], [3.3, .68], [4.0, .84]]) sph(b, .045, glow('#ffe070'), Math.sin(a) * r(y), y, Math.cos(a) * r(y) - .02); }
  };

  /* ================= fifteenth pass: what the visitors bring =================
     Clothes that only the travelling visitors carry (visitordata.js says who brings what). Each row has `from` (the
     visitor's id) and a `src` line, so NN_ECON.shopItems() never lists one and no shop shelf can hold it; ids all start
     with v_. Some are for sale while their visitor is here, the rest are earned; visitors.js decides which.
     Hats may float a part (u.bob) and extras on the face live in FACE2. */
  const WHO_FROM = { marlowe: 'Marlowe the pelican', juniper: 'Juniper the kingfisher', barty: 'Barty Moss the mole', coralie: 'Coralie the sandpiper', mina: 'Mina the seal', grigg: 'Grigg the walrus', aurelio: 'Aurelio the magpie',
    vesper: 'Vesper the bat', hamish: 'Hamish the goat', clementine: 'Clementine the red panda', ferdinand: 'Ferdinand the ferret', meredith: 'Meredith the sheep', zinnia: 'Madame Zinnia, on festival days', wallace: 'Wallace, on derby days',
    cosimo: 'Cosimo, on meteor nights', sorrel: 'Sorrel, at golden hour', chinook: 'Chinook, when the fish run', juno: 'Juno, at midwinter', ermintrude: 'Ermintrude, at the turn of the year', hob: 'Hob, at the end of October',
    hattie: 'Hattie, at harvest home', primrose: 'Primrose, in egg season', paloma: 'Paloma, in the middle of February', finn: 'Finn, in the middle of March', posy: 'Posy, in May', sparks: 'Sparks, at the start of July', pop: 'Pop, in June',
    helio: 'Helio, on the longest day', tuppence: 'Tuppence, at the weekend market', sprig: 'Sprig, in spring', lolly: 'Lolly, in summer', bracken: 'Bracken, in autumn', bjarni: 'Bjarni, in winter' };
  const V = (id, name, price, from, blurb) => ({ id, name, price, src: 'Brought by ' + (WHO_FROM[from] || 'a visitor'), from, visitor: 1, blurb });
  WEAR.hat.push(
    V('v_watchcap', 'Trawlerman\u2019s Watch Cap', 300, 'marlowe', 'Rolled twice against the wind, with a brass anchor Marlowe swears is lucky.'),
    V('v_flyhat', 'Fly-Tier\u2019s Hat', 400, 'juniper', 'Three hand-tied flies in the band and one blue feather. The fish are not fooled, but people are.'),
    V('v_lamphelm', 'Lamp Helmet', 600, 'barty', 'A lit lamp on your forehead. Moths will find you charming.'),
    V('v_shellcrown', 'Tideline Crown', 700, 'coralie', 'Five shells and four pearls on a twist of rope. Every one was picked up, none was bought.'),
    V('v_urchin', 'Urchin Beret', 350, 'mina', 'Soft as a beret, prickly as a rock pool. Mind the doorframes.'),
    V('v_octo', 'Octopus Hat', 2400, 'mina', 'It holds on with eight arms and watches where you are going with two eyes. It has opinions about bait.'),
    V('v_bowler', 'Weigh-Master\u2019s Bowler', 800, 'grigg', 'A proper bowler with a pencil in the band, for writing down the ones that count.'),
    V('v_fez', 'Gilt-Tassel Fez', 900, 'aurelio', 'A gold tassel, a gold button and a gold coin on the front. Aurelio calls it understated.'),
    V('v_mooncap', 'Crescent Moon Cap', 450, 'vesper', 'A sliver of moon stands on top and three stars keep it company. It shows best after dark.'),
    V('v_tam', 'Hill Walker\u2019s Tam', 350, 'hamish', 'Wide, woolly and checked round the band, with a pompom the wind cannot shift.'),
    V('v_tricorn', 'Mapmaker\u2019s Tricorn', 500, 'ferdinand', 'Three corners, gold braid and a white quill. One corner always points at treasure, Ferdinand says, and never the same one.'),
    V('v_cloud', 'Pocket Raincloud', 2600, 'meredith', 'A small cloud of your very own. It follows you about, raining politely and only on itself.'),
    V('v_plume', 'Carnival Plume', 450, 'zinnia', 'Five tall feathers and a jewel. You will need to duck under the bunting.'),
    V('v_rosette', 'Grand Rosette', 300, 'wallace', 'First prize, pinned where everybody can see it. Wallace does not ask what for.'),
    V('v_comet', 'Comet Circlet', 900, 'cosimo', 'One bright star and its tail, caught mid-flight and bent round a silver band.'),
    V('v_salmon', 'Leaping Salmon Hat', 2200, 'chinook', 'One fine fish, worn nose first, heading upstream no matter which way you walk.'),
    V('v_antlers', 'Midwinter Antlers', 350, 'juno', 'A pair of small antlers on a band, with holly and two red berries.'),
    V('v_papercrown', 'Cracker Crown', 200, 'ermintrude', 'Tissue paper, a bit too big, and worn until bedtime. It is the rule.'),
    V('v_witch', 'Crooked Hat', 450, 'hob', 'Bent at the tip, buckled at the band, and home to one small spider who means no harm.'),
    V('v_wheat', 'Harvest Crown', 400, 'hattie', 'Ears of wheat and three red berries, plaited by the last light of the afternoon.'),
    V('v_eggshell', 'Eggshell Cap', 350, 'primrose', 'The top half of a very large egg. You are, as far as anyone can tell, newly hatched.'),
    V('v_hearts', 'Heart Boppers', 700, 'paloma', 'Two hearts on two springs. They nod when you walk and agree with everything you say.'),
    V('v_buckle', 'Lucky Buckle Hat', 400, 'finn', 'A brass buckle and a sprig of clover in the band. The luck is in the clover, the style is in the buckle.'),
    V('v_flowerpot', 'Flowerpot Hat', 400, 'posy', 'An upturned pot with three daisies that came up by themselves.'),
    V('v_rocket', 'Rocket Cap', 400, 'sparks', 'A small rocket on a navy cap, fuse lit and going nowhere. Perfectly safe. Probably.'),
    V('v_hankie', 'Knotted Hankie', 250, 'pop', 'Four knots, one handkerchief, the finest sun hat ever invented by a dad on a beach.'),
    V('v_sunburst', 'Sunburst Crown', 2400, 'helio', 'A golden sun rising behind your head, with eleven rays. On the longest day it is nearly outshone.'),
    V('v_hatstack', 'Pedlar\u2019s Stack', 600, 'tuppence', 'Three hats, worn all at once, because that is the easiest way to carry them to market.'),
    V('v_sprout', 'Seedling Sprout', 300, 'sprig', 'Two leaves and a little stalk. Water it or do not: it grows the same.'),
    V('v_scoop', 'Dropped Scoop', 400, 'lolly', 'One scoop, upside down, with the cone still on. A sad day for the ice cream, a fine day for you.'),
    V('v_leafpile', 'Leaf-Pile Hat', 350, 'bracken', 'A whole heap of autumn leaves with an acorn on top. Do not jump in it.'),
    V('v_ushanka', 'Yak-Wool Ushanka', 450, 'bjarni', 'Flaps for the ears and a cuff of cream fleece. Bjarni grew the wool himself.'));
  WEAR.body.push(
    V('v_halcyon', 'Halcyon Coat', 2800, 'juniper', 'Kingfisher blue with a breast of orange, cut long. It flashes when you turn, the way she does over the river.'),
    V('v_goldscale', 'Suit of Golden Scales', 3200, 'aurelio', 'Every scale polished by hand. In the evening sun you are the brightest thing on the island, golden fish included.'),
    V('v_plaid', 'Highland Plaid', 2400, 'hamish', 'A kilt, a sash over one shoulder and a brass pin, in checks of your own colours.'),
    V('v_fleece', 'Woolly Fleece', 800, 'meredith', 'A whole fleece, worn as it grew. Warm in any weather and bouncy at the corners.'),
    V('v_smock', 'Paint-Spattered Smock', 550, 'sorrel', 'A long smock with six colours of evening on it and a floppy bow at the neck.'),
    V('v_yule', 'Midwinter Jumper', 700, 'juno', 'Knitted with snow all the way round and one small fir tree on the front.'),
    V('v_longday', 'Longest-Day Shirt', 900, 'helio', 'Short sleeves, loud flowers and shorts to match. Made for the one day that never seems to end.'));
  WEAR.acc.push(
    V('v_floats', 'Glass Float Garland', 700, 'marlowe', 'Three glass net floats on a rope, green and blue. They clink softly when you walk.'),
    V('v_landnet', 'Landing Net', 350, 'juniper', 'Worn across your back with the hoop up, ready for the one that almost gets away.'),
    V('v_bugjar', 'Glow-Bug Jar', 300, 'barty', 'A jar on a strap with two small lights inside. They are only visiting, and may leave whenever they like.'),
    V('v_luna', 'Luna Moth Wings', 3000, 'barty', 'Pale green, long-tailed, with four golden eyes. Barty says they come out once in a lifetime. He has seen two.'),
    V('v_netbag', 'Beachcomber\u2019s Net Bag', 300, 'coralie', 'A string bag at your hip with the morning\u2019s finds showing through.'),
    V('v_crabpack', 'Crab Pot Pack', 700, 'mina', 'A crab pot on your back. Someone inside is waving a claw at everyone you pass.'),
    V('v_tape', 'Tape Measure', 250, 'grigg', 'Draped round your neck, the way Grigg wears his. Measure everything. Twice.'),
    V('v_monocle', 'Gilt Monocle', 400, 'aurelio', 'One round glass on a fine gold chain. It makes small fish look larger and large fish look expensive.'),
    V('v_batcape', 'Bat-Wing Cape', 800, 'vesper', 'A dusk-purple cape with a scalloped hem and two points at the collar.'),
    V('v_staff', 'Walking Staff', 300, 'hamish', 'A tall hazel staff across your back, with a coil of rope and a tin mug.'),
    V('v_camera', 'Box Camera', 450, 'clementine', 'A camera on a strap, lens cap off, ready. Clementine says the best picture is always the next one.'),
    V('v_maptube', 'Map Tube', 700, 'ferdinand', 'A leather tube across your back with one chart sticking out, the one you are not allowed to look at yet.'),
    V('v_windsock', 'Windsock', 350, 'meredith', 'A striped sock on a pole that tells you which way the wind blows. So does your hair, but less smartly.'),
    V('v_ribbon', 'Ribbon Wand', 600, 'zinnia', 'A stick with a long curling ribbon. It writes loops in the air behind you.'),
    V('v_whistle', 'Steward\u2019s Whistle', 500, 'wallace', 'A silver whistle on a cord and a clipboard on your back. Lines in, everybody!'),
    V('v_scope', 'Stargazer\u2019s Scope', 500, 'cosimo', 'A white telescope and its folded legs, slung across your back for the walk up to the dark places.'),
    V('v_palette', 'Palette and Brushes', 600, 'sorrel', 'Five dabs of colour on a board and three brushes in your back pocket.'),
    V('v_stringer', 'Stringer of Fish', 350, 'chinook', 'Three fish on a cord over your shoulder. None of them are yours to sell: they are for show.'),
    V('v_blower', 'Party Blower', 500, 'ermintrude', 'A striped paper horn that curls at the end. It is always the last second of the old year somewhere.'),
    V('v_ghost', 'Ghost on a String', 600, 'hob', 'A very small ghost that floats along behind you. It is more frightened of you than you are of it.'),
    V('v_sheaf', 'Harvest Sheaf', 600, 'hattie', 'A sheaf of wheat on your back, tied with red ribbon. The last one in from the field.'),
    V('v_chick', 'Shoulder Chick', 700, 'primrose', 'A small yellow chick who has decided your shoulder is the best seat on the island.'),
    V('v_heartspecs', 'Heart Specs', 350, 'paloma', 'Two heart-shaped lenses. Everything looks a little kinder through them.'),
    V('v_fiddle', 'Fiddle and Bow', 800, 'finn', 'A fiddle across your back and a bow to go with it. You know one tune and it is a good one.'),
    V('v_bouquet', 'Hand-Tied Bouquet', 600, 'posy', 'Five flowers in a twist of paper, carried in the crook of your arm.'),
    V('v_pinwheel', 'Pinwheel', 600, 'sparks', 'Red, white and blue on a stick. It spins when you walk and races when you run.'),
    V('v_tie', 'Loud Fish Tie', 600, 'pop', 'A tie in the shape of a fish, tail and all. Pop wears his to weddings.'),
    V('v_kite', 'Sunshine Kite', 350, 'helio', 'A diamond kite with a tail of bows, strapped on for the walk to the windy end of the beach.'),
    V('v_pedlarpack', 'Pedlar\u2019s Pack', 500, 'tuppence', 'A pack with a bedroll, a pan and a tin mug. Everything you own, and a little of what you sell.'),
    V('v_wcan', 'Little Watering Can', 600, 'sprig', 'A sage-green can at your hip with a daisy in it, for emergencies.'),
    V('v_lolly', 'Giant Ice Lolly', 600, 'lolly', 'As tall as your back and never, ever melting. Take as long as you like.'),
    V('v_trug', 'Forager\u2019s Trug', 600, 'bracken', 'A shallow basket of mushrooms and one chestnut, gathered before breakfast.'),
    V('v_muffler', 'Mile-Long Muffler', 600, 'bjarni', 'Wound twice round and still down to your ankles. Bjarni knits when he is thinking, and he thinks a lot.'));
  Object.assign(COVER, { v_watchcap: 1, v_flyhat: 1, v_lamphelm: 1, v_urchin: 1, v_octo: 1, v_bowler: 1, v_fez: 1, v_mooncap: 1, v_tam: 1, v_tricorn: 1, v_salmon: 1, v_witch: 1, v_eggshell: 1, v_buckle: 1, v_flowerpot: 1, v_rocket: 1, v_hankie: 1,
    v_hatstack: 1, v_scoop: 1, v_leafpile: 1, v_ushanka: 1, v_sprout: 1 });
  const UPV = new THREE.Vector3(0, 1, 0), DV = new THREE.Vector3();
  const aim = (o, x, y, z) => { o.quaternion.setFromUnitVectors(UPV, DV.set(x, y, z).normalize()); return o; };
  const heart = (p, m, x, y, z, s) => { const g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(s); p.add(g); for (const k of [-1, 1]) sph(g, .44, m, k * .3, .16, 0, 1, 1, .5); const c = cone(g, .7, .85, m, 0, -.36, 0, 8); c.rotation.x = Math.PI; c.scale.z = .45; return g; };
  const flat = (o, a, tilt) => { o.rotation.order = 'YXZ'; o.rotation.set(tilt || 0, a, 0); return o; };
  Object.assign(HAT2, {
    v_watchcap(h, p, hm) { h.position.set(0, .2, -.03); h.rotation.x = -.14; dome(h, .585, hm, 0, 0, 0, .46).scale.y = .92; ring(h, .56, .1, mat(tint(p.hat, '#000000', .22)), 0, .05, 0).scale.z = 1.4; sph(h, .08, brass(), 0, .07, .66, 1, 1, .4); },
    v_flyhat(h, p, hm) { h.position.set(0, .32, -.04); h.rotation.x = -.16; cyl(h, .76, .8, .05, hm, 0, 0, 0, 0, 20); cyl(h, .4, .5, .36, hm, 0, .2, 0, 0, 16); sph(h, .4, hm, 0, .38, 0, 1, .25, 1, 12); ring(h, .5, .045, mat('#5a4030'), 0, .07, 0);
      [[.55, '#e8604c'], [1.15, '#f0c040'], [-.6, '#5ab0e0']].forEach(([a, c]) => { sph(h, .07, mat(c), Math.sin(a) * .52, .15, Math.cos(a) * .52, .7, 1.5, .7); sph(h, .035, mat('#f6f0e0'), Math.sin(a) * .54, .26, Math.cos(a) * .54); });
      const f = cone(h, .07, .5, mat('#3a9ab8'), -.5, .32, -.1, 5); f.rotation.set(-.5, 0, .35); f.scale.z = .4; },
    v_lamphelm(h, p, hm) { h.position.set(0, .2, -.02); h.rotation.x = -.1; dome(h, .61, hm, 0, 0, 0, .5); cyl(h, .72, .74, .05, hm, 0, 0, .05, 0, 20); arcTor(h, .6, .05, hm, 0, 0, 0).rotation.y = HP;
      const l = cyl(h, .15, .11, .14, brass(), 0, .3, .58, 0, 12); l.rotation.x = HP - .25; const gl = cyl(h, .12, .12, .03, glow('#fff2a8'), 0, .32, .655, 0, 12); gl.rotation.x = HP - .25; },
    v_shellcrown(h, p, hm) { h.position.set(0, .34, -.03); h.rotation.x = -.2; ring(h, .56, .035, mat('#c8a35a'), 0, 0, 0);
      for (let i = -2; i <= 2; i++) { const a = i * .44, q = sph(h, i ? .12 : .17, i % 2 ? hm : mat(CREAM), Math.sin(a) * .58, .1 + (i ? 0 : .05), Math.cos(a) * .58, 1, 1.1, .3, 10); q.rotation.y = a; if (i < 2) sph(h, .04, mat('#ffffff'), Math.sin(a + .22) * .58, .02, Math.cos(a + .22) * .58); } },
    v_urchin(h, p, hm) { h.position.set(.04, .3, -.05); h.rotation.set(-.2, 0, -.12); sph(h, .52, hm, 0, .1, 0, 1.1, .55, 1.1, 14); const sp = mat(tint(p.hat, '#ffffff', .45));
      for (let i = 0; i < 15; i++) { const a = i * 2.4, el = .2 + (i / 15) * 1.2, dx = Math.cos(el) * Math.sin(a), dy = Math.sin(el), dz = Math.cos(el) * Math.cos(a); aim(cone(h, .05, .3, sp, dx * .62, .1 + dy * .36, dz * .62, 5), dx, dy * 1.4, dz); } },
    v_octo(h, p, hm) { h.position.set(0, .3, -.04); h.rotation.x = -.1; const lt = mat(tint(p.hat, '#ffffff', .4)); dome(h, .6, hm, 0, -.1, 0, .5); sph(h, .46, hm, 0, .4, -.1, 1, 1.15, 1.1, 16);
      for (const s of [-1, 1]) { sph(h, .11, mat('#ffffff'), s * .2, .22, .36); sph(h, .055, mat('#231a14'), s * .2, .22, .45); }
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + .39, sx = Math.sin(a), cz = Math.cos(a), front = cz > .8, R = front ? .11 : .19, y = front ? -.02 : -.14, t = arcTor(h, R, .075, hm, sx * .6, y, cz * .6, Math.PI); t.rotation.set(0, a - HP, Math.PI); sph(h, .085, lt, sx * (.6 + R), y + .02, cz * (.6 + R)); }
      for (const [a, y] of [[.9, .62], [2.3, .5], [3.9, .66], [5.2, .46]]) sph(h, .06, lt, Math.sin(a) * .4, y, -.1 + Math.cos(a) * .42, 1, 1, .5); },
    v_bowler(h, p, hm) { h.position.set(0, .3, -.04); h.rotation.x = -.16; dome(h, .5, hm, 0, .04, 0, .5).scale.y = 1.08; ring(h, .6, .075, hm, 0, .04, 0); ring(h, .505, .04, mat(CREAM), 0, .12, 0);
      cyl(h, .025, .025, .5, mat('#f0c040'), .5, .2, .02, 0, 6).rotation.x = HP - .25; cone(h, .025, .08, mat('#3a2a22'), .5, .272, .3, 6).rotation.x = HP - .25; },
    v_fez(h, p, hm) { h.position.set(0, .34, -.04); h.rotation.x = -.14; cyl(h, .34, .45, .5, hm, 0, .22, 0, 0, 16); sph(h, .05, mat(GOLD), 0, .49, 0); cyl(h, .012, .012, .42, mat(GOLD), .2, .42, 0, 0, 4).rotation.z = 1.0; cyl(h, .04, .05, .16, mat(GOLD), .39, .24, 0, 0, 6); sph(h, .09, brass(), 0, .16, .43, 1, 1, .3); },
    v_mooncap(h, p, hm) { h.position.set(0, .2, -.03); h.rotation.x = -.14; dome(h, .59, mat(NIGHT), 0, 0, 0, .5); ring(h, .585, .05, hm, 0, 0, 0); arcTor(h, .2, .07, glow('#ffe890'), .04, .7, 0, Math.PI * 1.25).rotation.z = -1.0;
      for (const [x, y, z] of [[-.3, .44, .3], [.34, .4, .26], [-.1, .5, -.34]]) sph(h, .045, glow('#ffe070'), x, y, z); },
    v_tam(h, p, hm) { h.position.set(.03, .3, -.03); h.rotation.set(-.16, 0, -.08); sph(h, .74, hm, 0, .14, 0, 1, .28, 1, 18); ring(h, .54, .075, ging(p.hat), 0, 0, 0); sph(h, .14, mat('#c8443a'), 0, .36, 0); },
    v_tricorn(h, p, hm) { h.position.set(0, .3, -.03); h.rotation.x = -.14; const dk = mat2(tint(p.hat, '#000000', .18)); cyl(h, .92, .92, .05, hm, 0, .02, 0, 0, 3); cyl(h, .5, .9, .3, dk, 0, .18, 0, 1, 3); cyl(h, .53, .53, .035, mat(GOLD), 0, .335, 0, 0, 3); dome(h, .43, hm, 0, .05, 0, .5).scale.y = 1.15;
      const f = cone(h, .09, .6, mat('#f6f0e0'), -.42, .56, -.2, 5); f.rotation.set(-.5, 0, .4); f.scale.z = .4; sph(h, .06, mat(GOLD), 0, .2, .7); },
    v_cloud(h, p, hm, u) { ring(h, .57, .03, hm, 0, .3, -.03).rotation.x = HP - .2; const g = new THREE.Group(); g.position.set(0, 1.12, -.05); h.add(g); if (u) { u.bob = g; g.userData.y0 = 1.12; } const cm = mat('#eef2f6'), cd = mat('#cfd8e2');
      sph(g, .3, cm, 0, 0, 0, 1.25, .8, 1); sph(g, .24, cm, .3, -.03, .06); sph(g, .22, cd, -.3, -.05, -.03); sph(g, .2, cm, .06, .14, .08); sph(g, .18, cd, -.1, -.08, .16, 1.3, .7, 1);
      for (const [x, z, k] of [[-.26, .05, 0], [-.08, -.08, 1], [.1, .1, 2], [.28, -.02, 1], [0, .16, 0]]) sph(g, .04, mat('#6ab8e8'), x, -.3 - k * .09, z, .7, 1.6, .7); },
    v_plume(h, p, hm) { h.position.set(0, .04, .02); h.rotation.x = -.14; arcTor(h, .6, .05, mat(GOLD), 0, 0, 0); const fc = [hm, mat('#f2a35e'), mat(GOLD), mat('#f2a35e'), hm];
      for (let i = -2; i <= 2; i++) sph(h, .15, fc[i + 2], i * .2, 1.0 - Math.abs(i) * .09, -.04, .75, 2.5 - Math.abs(i) * .3, .3, 10).rotation.z = -i * .24; sph(h, .09, glow('#7ae0d0'), 0, .64, .06); },
    v_rosette(h, p, hm) { h.position.set(.34, .44, .3); h.rotation.set(-.3, .6, -.25); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; sph(h, .1, hm, Math.cos(a) * .2, Math.sin(a) * .2, 0, 1, 1, .45); } cyl(h, .15, .15, .06, mat(GOLD), 0, 0, .03, 0, 12).rotation.x = HP;
      box(h, .03, .12, .02, mat(CREAM), 0, 0, .07); box(h, .1, .34, .03, hm, -.08, -.32, -.02).rotation.z = -.2; box(h, .1, .34, .03, hm, .08, -.32, -.02).rotation.z = .2; },
    v_comet(h, p, hm) { h.position.set(0, .3, -.03); h.rotation.x = -.2; ring(h, .57, .025, hm, 0, 0, 0); const st = glow('#fff0a0'); sph(h, .11, st, .34, .14, .5); sph(h, .06, st, .34, .14, .5, 1, 3.2, 1); sph(h, .06, st, .34, .14, .5, 3.2, 1, 1).rotation.y = .6;
      for (let i = 1; i < 6; i++) { const a = .6 + i * .36; sph(h, .09 - i * .013, glow(i % 2 ? '#ffe070' : '#ffd0a0'), Math.sin(a) * .6, .14 + i * .035, Math.cos(a) * .6); } },
    v_salmon(h, p, hm) { h.position.set(0, .34, -.02); h.rotation.x = -.1; const bl = mat(tint(p.hat, '#ffffff', .6)), dk = mat(tint(p.hat, '#000000', .3));
      sph(h, .5, hm, 0, .42, -.05, .8, .62, 1.45, 14); sph(h, .46, bl, 0, .32, -.05, .78, .5, 1.4, 12); sph(h, .12, mat('#c8443a'), 0, .3, .64, 1.4, .25, .6);
      for (const s of [-1, 1]) { sph(h, .07, mat('#ffffff'), s * .26, .48, .46); sph(h, .035, mat('#231a14'), s * .28, .48, .5); const t = cone(h, .2, .42, dk, s * .12, .7, -.84, 4); t.rotation.set(-.5, 0, -s * .5); t.scale.z = .3; const f = cone(h, .1, .26, dk, s * .44, .3, .1, 4); f.rotation.z = -s * 1.9; f.scale.z = .4; }
      cone(h, .16, .3, dk, 0, .8, -.1, 4).scale.x = .25; },
    v_antlers(h, p, hm) { h.position.set(0, .02, 0); h.rotation.x = -.12; arcTor(h, .6, .04, hm, 0, 0, 0); const br = mat('#8a6238');
      for (const s of [-1, 1]) { cyl(h, .04, .06, .5, br, s * .3, .78, 0, 0, 6).rotation.z = -s * .35; cyl(h, .03, .04, .3, br, s * .5, .94, 0, 0, 6).rotation.z = -s * 1.1; cyl(h, .03, .04, .26, br, s * .28, 1.02, 0, 0, 6).rotation.z = s * .3; sph(h, .07, mat('#c8443a'), s * .2, .58, .12); sph(h, .06, mat('#4a8a4a'), s * .3, .58, .14, 1.4, .5, 1); } },
    v_papercrown(h, p, hm) { h.position.set(0, .36, -.03); h.rotation.set(-.2, 0, .06); cyl(h, .56, .56, .16, mat2(p.hat), 0, 0, 0, 1, 16); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, c = cone(h, .215, .28, hm, Math.sin(a) * .55, .2, Math.cos(a) * .55, 3); c.rotation.y = a; c.scale.z = .15; } },
    v_witch(h, p, hm) { h.position.set(0, .28, -.04); h.rotation.x = -.16; cyl(h, .86, .9, .05, hm, 0, 0, 0, 0, 20); cyl(h, .3, .5, .5, hm, 0, .26, 0, 0, 14); cone(h, .3, .6, hm, .12, .72, -.04, 12).rotation.z = -.5; ring(h, .49, .05, mat('#e8862e'), 0, .08, 0); box(h, .16, .14, .04, brass(), 0, .1, .5);
      cyl(h, .006, .006, .3, mat('#ffffff'), -.62, -.16, .5, 0, 4); sph(h, .05, mat('#2a2a34'), -.62, -.33, .5); },
    v_wheat(h, p, hm) { h.position.set(0, .3, -.03); h.rotation.x = -.22; ring(h, .56, .035, mat('#b8923a'), 0, 0, 0); const w = mat('#e8c050'), w2 = mat('#d8a838');
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; aim(sph(h, .07, i % 2 ? w : w2, Math.sin(a) * .6, .16, Math.cos(a) * .6, .8, 2.4, .8), Math.sin(a) * .5, 1, Math.cos(a) * .5); } for (const a of [-.3, 0, .3]) sph(h, .05, mat('#c8443a'), Math.sin(a) * .6, .02, Math.cos(a) * .6);
      for (const a of [-.62, .62]) sph(h, .1, hm, Math.sin(a) * .6, .02, Math.cos(a) * .6, 1.4, .4, .7).rotation.y = a; },
    v_eggshell(h, p, hm) { h.position.set(0, .14, -.03); h.rotation.x = -.14; const sm = mat('#fbf3e0'); dome(h, .62, sm, 0, 0, 0, .46).scale.y = 1.2; for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + .3; flat(cone(h, .2, .2, sm, Math.sin(a) * .6, 0, Math.cos(a) * .6, 3), a, Math.PI).scale.z = .15; }
      for (const [a, y] of [[.7, .4], [2.4, .5], [4.0, .36], [5.4, .56]]) { const r = .62 * Math.sqrt(1 - Math.pow(y / .744, 2)); sph(h, .07, hm, Math.sin(a) * r, y, Math.cos(a) * r, 1, 1, .5).rotation.y = a; } },
    v_hearts(h, p, hm) { h.position.set(0, .02, 0); h.rotation.x = -.12; arcTor(h, .6, .04, hm, 0, 0, 0); for (const s of [-1, 1]) { cyl(h, .015, .015, .34, mat('#f6f0e0'), s * .3, .74, 0, 0, 5).rotation.z = -s * .25; heart(h, hm, s * .36, .98, 0, .2).rotation.z = -s * .2; } },
    v_buckle(h, p, hm) { h.position.set(0, .34, -.04); h.rotation.x = -.18; cyl(h, .68, .7, .05, hm, 0, 0, 0, 0, 20); cyl(h, .46, .4, .44, hm, 0, .24, 0, 0, 16); cyl(h, .415, .42, .1, mat('#2a2a30'), 0, .1, 0, 0, 16); box(h, .16, .15, .04, brass(), 0, .1, .41);
      for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + .5; sph(h, .07, mat('#4aa84a'), .34 + Math.cos(a) * .07, .22 + Math.sin(a) * .07, .3, 1, 1, .4); } },
    v_flowerpot(h, p, hm) { h.position.set(0, .42, -.05); h.rotation.set(-.16, 0, .08); const tc = mat('#c8643a'); cyl(h, .3, .42, .4, tc, 0, .2, 0, 0, 14); ring(h, .43, .05, tc, 0, .03, 0);
      [[-.12, .06, hm, .3], [.13, -.04, mat('#ffffff'), .22], [0, -.12, mat('#f2a8c8'), .16]].forEach(([x, z, m, t]) => { cyl(h, .015, .015, t, mat('#6aa84a'), x, .4 + t / 2, z, 0, 4); sph(h, .1, m, x, .42 + t, z, 1, .35, 1); sph(h, .045, mat('#f6d048'), x, .44 + t, z); }); },
    v_rocket(h, p, hm) { h.position.set(0, .2, -.03); h.rotation.x = -.14; dome(h, .59, mat(NAVY), 0, 0, 0, .5); ring(h, .585, .05, mat('#ffffff'), 0, 0, 0); const g = new THREE.Group(); g.position.set(.1, .58, 0); g.rotation.z = -.35; h.add(g);
      cyl(g, .1, .1, .42, hm, 0, .26, 0, 0, 10); cone(g, .12, .2, mat('#ffffff'), 0, .57, 0, 10); cyl(g, .104, .104, .07, mat('#ffffff'), 0, .2, 0, 0, 10); cyl(g, .012, .012, .5, mat(WOOD), .1, .02, 0, 0, 4); cyl(g, .01, .01, .14, mat('#f6f0e0'), -.1, .06, 0, 0, 4).rotation.z = 1.0; sph(g, .045, glow('#ffd040'), -.17, .1, 0); },
    v_hankie(h, p, hm) { h.position.set(0, .22, -.03); h.rotation.x = -.14; dome(h, .6, hm, 0, 0, 0, .44).scale.y = .9; for (const sx of [-1, 1]) for (const sz of [-1, 1]) { sph(h, .1, hm, sx * .44, .06, sz * .44); aim(cone(h, .07, .16, hm, sx * .54, .02, sz * .54, 5), sx, -.6, sz); } },
    v_sunburst(h, p, hm) { h.position.set(0, .1, -.12); h.rotation.x = -.1; arcTor(h, .6, .04, brass(), 0, -.06, .12); const gm = glow('#ffd860'); cyl(h, .5, .5, .03, brass(), 0, .42, -.2, 0, 20).rotation.x = HP;
      for (let i = 0; i < 11; i++) { const a = -1.75 + i * .35, L = i % 2 ? .3 : .46, c = cone(h, .09, L, gm, Math.sin(a) * (.5 + L / 2), .42 + Math.cos(a) * (.5 + L / 2), -.2, 4); c.rotation.z = -a; c.scale.z = .3; } },
    v_hatstack(h, p, hm) { h.position.set(0, .3, -.04); h.rotation.x = -.14; const cs = [hm, mat('#c8443a'), mat('#4a8a5a')];
      for (let i = 0; i < 3; i++) { const r = .46 - i * .07, g = new THREE.Group(); g.position.set(i * .03, i * .3, 0); g.rotation.z = (i % 2 ? .1 : -.06) * i; h.add(g); cyl(g, r * 1.5, r * 1.55, .04, cs[i], 0, 0, 0, 0, 16); cyl(g, r * .86, r, .28, cs[i], 0, .15, 0, 0, 14); ring(g, r * .98, .03, mat(CREAM), 0, .05, 0); } sph(h, .06, mat(GOLD), .07, .92, 0); },
    v_sprout(h, p, hm) { h.position.set(0, .5, -.02); h.rotation.x = -.1; sph(h, .2, mat('#6a4a32'), 0, .04, 0, 1, .4, 1); cyl(h, .025, .03, .3, mat('#6aa84a'), 0, .22, 0, 0, 6); for (const s of [-1, 1]) sph(h, .16, hm, s * .15, .42, 0, 1, .22, .6, 10).rotation.z = s * .5; },
    v_scoop(h, p, hm) { h.position.set(0, .34, -.03); h.rotation.set(-.12, 0, .1); sph(h, .5, hm, 0, .12, 0, 1.05, .7, 1.05, 14); for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + .45; sph(h, .12, hm, Math.sin(a) * .5, -.04 - (i % 3) * .04, Math.cos(a) * .5, 1, 1.3, .8); }
      cone(h, .26, .62, mat('#d8a868'), .06, .7, 0, 12).rotation.z = -.2; ring(h, .25, .03, mat('#b8843a'), 0, .44, 0); sph(h, .06, mat('#c8343a'), -.3, .4, .2); },
    v_leafpile(h, p, hm) { h.position.set(0, .2, -.03); h.rotation.x = -.14; const lc = [hm, mat('#d9822e'), mat('#c8443a'), mat('#f0c040'), mat('#a8402a')]; dome(h, .57, mat('#8a5a32'), 0, 0, 0, .5);
      for (let i = 0; i < 14; i++) { const a = i * 2.4, el = .15 + (i / 14) * 1.25, dx = Math.cos(el) * Math.sin(a), dy = Math.sin(el), dz = Math.cos(el) * Math.cos(a), q = aim(sph(h, .2, lc[i % 5], dx * .6, dy * .6, dz * .6, 1, .16, .6, 8), dx, dy, dz); q.rotateY(i * 1.3); }
      cyl(h, .02, .025, .16, mat('#5a3a20'), .1, .68, 0, 0, 5).rotation.z = -.4; sph(h, .07, mat('#b8823a'), -.12, .66, .1, 1, 1.2, 1); },
    v_ushanka(h, p, hm) { h.position.set(0, .2, -.03); h.rotation.x = -.1; const fur = mat(CREAM); cyl(h, .56, .6, .4, hm, 0, .22, 0, 0, 18); sph(h, .56, hm, 0, .42, 0, 1, .2, 1, 14); arcCyl(h, .62, .64, .28, mat2(CREAM), 0, .2, 0, -.7, 1.4, 8); sph(h, .05, hm, 0, .54, 0);
      for (const s of [-1, 1]) { sph(h, .24, hm, s * .6, -.12, -.02, .4, 1.25, .9); sph(h, .1, fur, s * .62, -.4, -.02); } }
  });
  const FACE2 = {
    v_monocle(head, p) { part(head, new THREE.TorusGeometry(.14, .02, 6, 16), brass(), .2, -.02, .56); sph(head, .13, glass(), .2, -.02, .55, 1, 1, .2).castShadow = false; cyl(head, .006, .006, .5, brass(), .4, -.24, .4, 0, 3).rotation.z = -.5; },
    v_blower(head, p) { const m = mat(p.hat), w = mat('#ffffff'); for (let i = 0; i < 4; i++) cyl(head, .035, .035, .09, i % 2 ? w : m, 0, -.19, .58 + i * .09, 0, 6).rotation.x = HP; part(head, new THREE.TorusGeometry(.07, .03, 5, 12, Math.PI * 1.5), m, 0, -.12, .95).rotation.y = HP; },
    v_heartspecs(head, p) { const m = mat(p.hat); for (const s of [-1, 1]) { heart(head, m, s * .2, -.03, .55, .2); box(head, .02, .02, .42, m, s * .43, 0, .34); } box(head, .12, .025, .02, m, 0, 0, .57); }
  };
  Object.assign(BODY2, {
    v_halcyon: { leg: '#2a6a8a', sleeve: '#1f8fb0', boot: '#e8642c', make(b, p) { const bl = mat('#1f8fb0'), r = y => .3 + .28 * (1.39 - y) / .98; cyl(b, .3, .58, .98, bl, 0, .9, 0); arcCyl(b, .305, .585, .98, mat2('#f08a3c'), 0, .9, 0, -.5, 1.0, 8); ring(b, .3, .07, mat('#ffffff'), 0, 1.36, 0);
      dots(b, mat('#7fe0f0'), .04, [[1.6, 1.1], [2.4, .8], [3.6, 1.15], [4.3, .7], [2.9, .6], [4.9, 1.0], [1.3, .7]], y => r(y) + .005); for (const s of [-1, 1]) { const t = cone(b, .14, .5, bl, s * .12, .34, -.52, 4); t.rotation.set(Math.PI - .25, 0, 0); t.scale.z = .3; } } },
    v_goldscale: { leg: '#b88828', sleeve: '#c89838', boot: '#8a6a30', make(b, p) { const g = brass(), lt = mat('#ffe890'), dk = mat('#c89030'), rad = y => y < .98 ? .42 * Math.sqrt(Math.max(.05, 1 - Math.pow((y - .78) / .4, 2))) * .93 : .39 - (y - .91) / .42 * .12; sph(b, .42, dk, 0, .78, 0, 1, .95, .9, 16); cyl(b, .27, .39, .42, dk, 0, 1.12, 0);
      for (let row = 0; row < 6; row++) { const y = .56 + row * .135, R = rad(y) + .005; for (let k = 0; k < 9; k++) { const a = (k + (row % 2) * .5) / 9 * TAU, q = sph(b, .115, (k + row) % 3 ? g : lt, Math.sin(a) * R, y, Math.cos(a) * R * (y < .98 ? .96 : 1), 1, .9, .3, 8); q.rotation.y = a; } } ring(b, .3, .06, lt, 0, 1.34, 0); } },
    v_plaid: { leg: 'sk', boot: '#4a3526', make(b, p, ov, sh) { const gm = ging(p.overalls); part(b, new THREE.CylinderGeometry(.3, .6, .5, 18, 1, true), gm, 0, .78, 0); cyl(b, .27, .36, .42, sh, 0, 1.12, 0); cyl(b, .37, .37, .07, mat('#4a3526'), 0, .98, 0); strap(b, .4, .07, gm, 1.1, .7);
      sph(b, .06, brass(), -.25, 1.3, .22); sph(b, .11, mat(CREAM), 0, .74, .52, 1, 1.1, .5); sph(b, .04, mat('#3a2a22'), 0, .7, .58); } },
    v_fleece: { leg: '#4a4038', sleeve: '#f8f4ea', boot: '#3a3028', make(b, p) { const w = mat('#f8f4ea'); sph(b, .46, w, 0, .9, 0, 1, 1.1, .95, 14); for (let i = 0; i < 12; i++) { const a = i * 2.4, y = .62 + (i % 4) * .2; sph(b, .2, w, Math.sin(a) * .36, y, Math.cos(a) * .34); } ring(b, .3, .1, w, 0, 1.36, 0); } },
    v_smock: { sleeve: 'sh', make(b, p, ov, sh) { const r = y => .29 + .27 * (1.37 - y) / .7; sph(b, .42, ov, 0, .76, 0, 1, .9, .9, 14); part(b, new THREE.CylinderGeometry(.29, .56, .7, 18, 1, true), mat2(p.shirt), 0, 1.02, 0); ring(b, .3, .05, sh, 0, 1.36, 0);
      [[.4, 1.1, '#e8604c'], [-.5, .9, '#5a8fc8'], [.9, .8, '#f0c040'], [2.6, 1.0, '#7ab86a'], [4.2, .85, '#c8a8ff'], [-.1, .76, '#f2a35e'], [3.4, .76, '#e8604c']].forEach(([a, y, c]) => { sph(b, .065, mat(c), Math.sin(a) * r(y), y, Math.cos(a) * r(y), 1, 1, .4).rotation.y = a; });
      for (const s of [-1, 1]) { const c = cone(b, .1, .2, mat(p.hat), s * .11, 1.27, .33, 8); c.rotation.z = s * HP; c.scale.z = .5; } sph(b, .05, mat(p.hat), 0, 1.27, .34); } },
    v_yule: { make(b, p, ov, sh) { const w = mat('#ffffff'), r = y => .3 + .14 * (1.36 - y) / .6; sph(b, .42, ov, 0, .74, 0, 1, .8, .9, 16); cyl(b, .3, .44, .6, sh, 0, 1.06, 0); ring(b, .25, .08, sh, 0, 1.37, 0); ring(b, .43, .05, sh, 0, .78, 0);
      for (let k = 0; k < 10; k++) { const a = k / 10 * TAU + .31; sph(b, .035, w, Math.sin(a) * (r(1.22) + .005), 1.22, Math.cos(a) * (r(1.22) + .005)); sph(b, .035, w, Math.sin(a + .31) * (r(.88) + .005), .88, Math.cos(a + .31) * (r(.88) + .005)); }
      const t = cone(b, .1, .2, mat('#3a8a4a'), 0, 1.06, .4, 4); t.scale.z = .3; sph(b, .03, mat(GOLD), 0, 1.18, .39); box(b, .04, .05, .02, mat(WOOD), 0, .94, .41); } },
    v_longday: { leg: 'sk', cuff: 'sh', short: 1, sleeve: 'ov', boot: '#c89a58', make(b, p, ov, sh) { base(b, sh, ov); ring(b, .345, .035, sh, 0, 1.06, 0); for (const s of [-1, 1]) box(b, .12, .1, .03, ov, s * .1, 1.31, .3).rotation.set(-.4, 0, s * .5);
      [[.5, 1.18], [-.5, 1.1], [1.7, 1.2], [2.9, 1.12], [4.0, 1.2], [5.0, 1.1], [0, 1.0], [1.1, 1.0], [-1.2, 1.24]].forEach(([a, y], i) => { const R = .39 - (y - .91) / .42 * .12 + .005; sph(b, .075, mat(i % 2 ? '#ffffff' : '#f6d048'), Math.sin(a) * R, y, Math.cos(a) * R, 1, 1, .4).rotation.y = a; sph(b, .03, mat(i % 2 ? '#f6d048' : '#e8604c'), Math.sin(a) * (R + .025), y, Math.cos(a) * (R + .025)); }); } }
  });
  Object.assign(ACC2, {
    v_floats(b, p) { const rp = mat('#c8a878'); strap(b, .4, .025, rp, 1.08, .7); for (const [x, y, z, r, c] of [[.2, 1.2, .31, .1, '#5ab8a0'], [-.02, 1.04, .4, .13, '#6aa8d8'], [-.25, .88, .37, .11, '#8ad0b0']]) { sph(b, r, mat(c), x, y, z); ring(b, r * .8, .012, rp, x, y, z); sph(b, r * .22, glow('#ffffff'), x - r * .4, y + r * .5, z + r * .7); } },
    v_landnet(b, p) { const w = mat('#c8a35a'); part(b, new THREE.TorusGeometry(.22, .025, 6, 16), w, 0, 1.1, -.48); cyl(b, .025, .032, .56, w, .06, .62, -.48, 0, 6).rotation.z = .2; sph(b, .21, glass(), 0, 1.1, -.56, 1, 1, .6).castShadow = false; strap(b, .4, .02, mat('#5a3a20'), 1.08, -.7); },
    v_bugjar(b, p) { strap(b, .4, .02, mat('#5a3a20'), 1.08, .7); cyl(b, .14, .14, .26, glass(), -.42, .78, -.2, 0, 10).castShadow = false; cyl(b, .145, .145, .05, mat('#c8a35a'), -.42, .93, -.2, 0, 10); sph(b, .05, glow('#e8ff80'), -.42, .8, -.2); sph(b, .03, glow('#e8ff80'), -.37, .72, -.25); },
    v_luna(b, p) { const lm = mat('#bfe8b4'), ed = mat('#8a5a8a'), gd = mat('#f0c040'); sph(b, .12, mat(CREAM), 0, 1.12, -.42, 1, 2.2, 1);
      for (const s of [-1, 1]) { sph(b, .36, lm, s * .44, 1.32, -.44, 1.25, .7, .07, 12).rotation.z = s * .45; sph(b, .22, lm, s * .32, .92, -.44, .85, 1.2, .07, 10).rotation.z = -s * .2; sph(b, .07, lm, s * .42, .5, -.44, .8, 3.4, .07).rotation.z = s * .2;
        sph(b, .07, gd, s * .5, 1.34, -.48, 1, 1, .3); sph(b, .035, ed, s * .5, 1.34, -.5, 1, 1, .3); sph(b, .05, gd, s * .34, .9, -.48, 1, 1, .3); sph(b, .36, ed, s * .46, 1.4, -.43, 1.2, .45, .05, 10).rotation.z = s * .45; } },
    v_netbag(b, p) { const rp = mat('#c8a878'); strap(b, .4, .02, rp, 1.08, .7); sph(b, .2, glass(), -.38, .78, -.22, 1, 1.15, .8).castShadow = false; ring(b, .12, .02, rp, -.38, .98, -.22); sph(b, .07, mat('#f4b8b0'), -.4, .72, -.2, 1, .7, 1); sph(b, .06, mat(CREAM), -.33, .74, -.27); sph(b, .05, mat('#7ad0c0'), -.42, .8, -.28, 1, .6, 1); sph(b, .05, mat('#f2a35e'), -.36, .84, -.18); },
    v_crabpack(b, p) { const w = mat('#b88a4a'), d = mat('#8a6238'), r = mat('#e8604c'); cyl(b, .26, .26, .46, w, 0, 1.0, -.52, 0, 12).rotation.z = HP; for (const x of [-.2, 0, .2]) part(b, new THREE.TorusGeometry(.265, .025, 5, 14), d, x, 1.0, -.52).rotation.y = HP;
      for (const s of [-1, 1]) box(b, .06, .46, .05, d, s * .17, 1.14, -.3).rotation.x = .3; cyl(b, .03, .03, .26, r, .12, 1.34, -.56, 0, 6).rotation.z = -.3; sph(b, .08, r, .18, 1.5, -.56, 1, 1.3, .7); cone(b, .05, .14, r, .1, 1.56, -.56, 5).rotation.z = .5; },
    v_tape(b, p) { const y = mat('#f6d040'), dk = mat('#3a2a22'); ring(b, .3, .025, y, 0, 1.36, 0).scale.z = 2.2; for (const s of [-1, 1]) { box(b, .075, .52, .02, y, s * .13, 1.06, .375).rotation.x = -.22; for (let k = 0; k < 3; k++) box(b, .05, .012, .01, dk, s * .13, .92 + k * .13, .415 - k * .03); } },
    v_batcape(b, p) { const m = mat2('#3a2a4a'), from = Math.PI * .55, len = Math.PI * .9; arcCyl(b, .3, .66, .8, m, 0, .98, -.02, from, len); for (let i = 0; i < 5; i++) { const a = from + (i + .5) * len / 5; flat(cone(b, .2, .26, m, Math.sin(a) * .66, .46, Math.cos(a) * .66, 3), a, Math.PI).scale.z = .2; }
      ring(b, .3, .06, m, 0, 1.36, 0); for (const s of [-1, 1]) { const e = cone(b, .1, .3, m, s * .3, 1.5, -.12, 4); e.rotation.z = -s * .3; e.scale.z = .4; } sph(b, .05, mat('#c8a8ff'), 0, 1.29, .33); },
    v_staff(b, p) { const w = mat('#8a6238'); cyl(b, .03, .04, 1.7, w, 0, 1.0, -.46, 0, 6).rotation.z = .45; sph(b, .07, w, -.37, 1.77, -.46); strap(b, .4, .02, mat('#5a3a20'), 1.08, -.7); part(b, new THREE.TorusGeometry(.13, .03, 5, 12), mat('#d8c08a'), .3, .7, -.44); cyl(b, .07, .06, .12, mat('#9aa8b0'), .28, .46, -.42, 0, 8); },
    v_camera(b, p) { const dk = mat('#3a3a44'); ring(b, .31, .02, mat('#5a3a20'), 0, 1.3, .03).rotation.x = HP + .5; box(b, .3, .2, .14, dk, 0, 1.0, .42); cyl(b, .08, .08, .1, brass(), 0, 1.0, .52, 0, 10).rotation.x = HP; cyl(b, .06, .06, .02, mat('#a8e0f0'), 0, 1.0, .575, 0, 10).rotation.x = HP; box(b, .08, .06, .08, mat('#c8c8d0'), .09, 1.13, .42); sph(b, .025, mat('#c8443a'), -.1, 1.11, .44); },
    v_maptube(b, p) { const lt = mat('#8a5a32'), dk = mat('#5a3a20'); cyl(b, .09, .09, .9, lt, 0, 1.0, -.46, 0, 10).rotation.z = -.6; cyl(b, .1, .1, .07, dk, .24, 1.35, -.46, 0, 10).rotation.z = -.6; cyl(b, .1, .1, .07, dk, -.24, .65, -.46, 0, 10).rotation.z = -.6; cyl(b, .06, .06, .2, mat(CREAM), .31, 1.45, -.46, 0, 8).rotation.z = -.6; strap(b, .4, .02, dk, 1.08, .7); },
    v_windsock(b, p, u) { cyl(b, .02, .025, 1.3, mat('#c8c8d0'), -.2, 1.5, -.46, 0, 5); strap(b, .4, .02, mat('#5a3a20'), 1.08, .7); const g = new THREE.Group(); g.position.set(-.2, 2.1, -.46); b.add(g); u.sway = g; const cs = [mat2(p.hat), mat2('#ffffff')];
      for (let i = 0; i < 4; i++) cyl(g, .19 - i * .03, .16 - i * .03, .22, cs[i % 2], -.13 - i * .22, 0, 0, 1, 8).rotation.z = HP; },
    v_ribbon(b, p, u) { cyl(b, .018, .018, .5, mat(WOOD), .3, 1.0, -.4, 0, 5).rotation.z = -.4; const g = new THREE.Group(); g.position.set(.4, 1.24, -.4); g.rotation.y = HP; b.add(g); u.sway = g; const m = mat2(p.hat);
      for (let i = 0; i < 3; i++) { const t = arcTor(g, .13, .03, m, .13 + i * .26, 0, 0, Math.PI); t.rotation.z = i % 2 ? 0 : Math.PI; t.scale.z = 2.6; } },
    v_whistle(b, p) { ring(b, .31, .015, mat(p.hat), 0, 1.3, .03).rotation.x = HP + .5; const m = mat('#c8c8d0'); cyl(b, .05, .05, .12, m, 0, 1.02, .4, 0, 8).rotation.z = HP; box(b, .1, .04, .05, m, .1, 1.04, .4); sph(b, .02, mat('#3a3a44'), 0, 1.07, .41);
      box(b, .26, .34, .03, mat('#b88a5a'), 0, 1.0, -.42); box(b, .2, .26, .012, mat(CREAM), 0, .99, -.44); box(b, .1, .04, .03, brass(), 0, 1.15, -.44); },
    v_scope(b, p) { cyl(b, .08, .1, .8, mat('#f6f0e0'), 0, 1.02, -.46, 0, 10).rotation.z = .6; cyl(b, .11, .11, .06, brass(), -.21, 1.33, -.46, 0, 10).rotation.z = .6; cyl(b, .09, .09, .06, brass(), .21, .71, -.46, 0, 10).rotation.z = .6; cyl(b, .04, .04, .12, mat('#3a3a44'), .27, .62, -.46, 0, 8).rotation.z = .6;
      for (const d of [-.04, .04]) cyl(b, .015, .015, .7, mat(WOOD), .05 + d, 1.0 + d, -.57, 0, 4).rotation.z = .6; strap(b, .4, .02, mat('#5a3a20'), 1.08, -.7); },
    v_palette(b, p) { cyl(b, .2, .2, .03, mat('#c8a068'), -.14, .98, -.41, 0, 12).rotation.x = HP; [[-.22, 1.08, '#e8604c'], [-.08, 1.1, '#f0c040'], [0, 1.0, '#5a8fc8'], [-.06, .88, '#7ab86a'], [-.22, .9, '#ffffff']].forEach(([x, y, c]) => sph(b, .04, mat(c), x, y, -.43, 1, 1, .4));
      [['#e8604c', -.05], ['#5a8fc8', .05], ['#f0c040', 0]].forEach(([c, d]) => { cyl(b, .012, .012, .34, mat(WOOD), .22 + d, 1.0, -.38, 0, 4).rotation.z = -d * 3; sph(b, .025, mat(c), .22 + d * 2, 1.18, -.38, 1, 1.6, 1); }); box(b, .2, .16, .04, mat(p.overalls), .22, .86, -.37); },
    v_stringer(b, p) { const rp = mat('#c8a878'); strap(b, .4, .02, rp, 1.08, -.7); [[-.16, .98, '#b8c8d0'], [0, .9, '#f2a8a0'], [.16, 1.0, '#c8d8a0']].forEach(([x, y, c]) => { sph(b, .09, mat(c), x, y, -.46, .7, 1.9, .5); cone(b, .08, .12, mat(c), x, y - .2, -.46, 4).scale.z = .3; sph(b, .018, mat('#231a14'), x + .03, y + .1, -.5); cyl(b, .006, .006, .16, rp, x, y + .22, -.44, 0, 3); }); },
    v_ghost(b, p, u) { const g = new THREE.Group(); g.position.set(-.2, 1.2, -.42); b.add(g); u.sway = g; cyl(g, .008, .008, 1.2, mat('#ffffff'), 0, .6, 0, 0, 4); const w = mat('#fbfbff'), dk = mat('#231a14'); dome(g, .2, w, 0, 1.4, 0, .5); cyl(g, .2, .22, .22, w, 0, 1.29, 0, 0, 12);
      for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; sph(g, .075, w, Math.sin(a) * .15, 1.17, Math.cos(a) * .15); } for (const s of [-1, 1]) sph(g, .035, dk, s * .07, 1.42, .17, 1, 1.4, .5); sph(g, .03, dk, 0, 1.32, .2, 1, 1.3, .5); },
    v_sheaf(b, p) { const w = mat('#e8c050'), w2 = mat('#d8a838'); cyl(b, .16, .1, .7, w2, 0, .95, -.48, 0, 8).rotation.z = .25; for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; sph(b, .05, w, -.12 + Math.sin(a) * .13, 1.42 + (i % 2) * .08, -.5 + Math.cos(a) * .1, .8, 2.4, .8).rotation.z = .25 + Math.sin(a) * .3; }
      ring(b, .14, .035, mat('#c8443a'), -.02, 1.0, -.48); strap(b, .4, .02, mat('#5a3a20'), 1.08, -.7); },
    v_chick(b, p) { const y = mat('#f6d048'), dk = mat('#231a14'); sph(b, .12, y, -.5, 1.4, 0, 1, .95, 1); sph(b, .085, y, -.52, 1.53, .04); cone(b, .03, .08, mat('#f2a35e'), -.52, 1.52, .13, 5).rotation.x = HP; for (const s of [-1, 1]) sph(b, .015, dk, -.52 + s * .04, 1.55, .115); sph(b, .06, mat('#e8b830'), -.61, 1.41, -.02, .5, 1, 1.2); },
    v_fiddle(b, p) { const w = mat('#b8683a'), dk = mat('#3a2a22'), g = new THREE.Group(); g.position.set(0, 1.0, -.46); g.rotation.z = .5; b.add(g); sph(g, .2, w, 0, -.16, 0, 1, 1, .35, 12); sph(g, .16, w, 0, .1, 0, 1, 1, .35, 12); box(g, .05, .5, .03, dk, 0, .3, -.04); sph(g, .04, dk, 0, .58, -.04);
      box(g, .1, .02, .04, mat(CREAM), 0, -.14, -.08); cyl(g, .01, .01, .8, mat(CREAM), .2, .1, -.06, 0, 4).rotation.z = -.9; strap(b, .4, .02, dk, 1.08, -.7); },
    v_bouquet(b, p) { const g = new THREE.Group(); g.position.set(-.3, .98, .36); g.rotation.set(.5, 0, .5); b.add(g); cone(g, .16, .4, mat(CREAM), 0, 0, 0, 8).rotation.x = Math.PI; const fc = [mat(p.hat), mat('#ffffff'), mat('#f6d048'), mat('#f2a8c8'), mat(p.hat)];
      for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; sph(g, .075, fc[i], Math.sin(a) * .1, .24, Math.cos(a) * .1); } sph(g, .07, mat('#6aa84a'), 0, .2, 0, 1.8, .5, 1.8); ring(g, .07, .02, mat('#c8443a'), 0, -.04, 0); },
    v_pinwheel(b, p, u) { cyl(b, .015, .015, 1.05, mat(WOOD), -.58, 1.4, -.3, 0, 4).rotation.z = .24; const g = new THREE.Group(); g.position.set(-.74, 1.94, -.26); b.add(g); u.key = g; const cs = [mat('#c8443a'), mat('#ffffff'), mat('#3f6fb0'), mat('#ffffff')];
      for (let i = 0; i < 4; i++) { const a = i * HP, c = cone(g, .15, .38, cs[i], Math.cos(a) * .19, Math.sin(a) * .19, 0, 3); c.rotation.z = a - HP + .5; c.scale.z = .25; } sph(g, .05, mat(GOLD), 0, 0, .05); },
    v_tie(b, p) { const m = mat(p.hat), lt = mat(tint(p.hat, '#ffffff', .5)); sph(b, .1, m, 0, 1.06, .37, 1, 2.2, .35, 10).rotation.x = -.2; sph(b, .05, m, 0, 1.3, .32); cone(b, .1, .14, m, 0, .8, .43, 4).scale.z = .3; sph(b, .02, mat('#231a14'), .04, 1.18, .385); for (const y of [1.0, 1.1]) sph(b, .03, lt, -.02, y, .4 + (1.1 - y) * .2, 1, 1, .4); },
    v_kite(b, p) { const g = new THREE.Group(); g.position.set(0, 1.12, -.48); g.rotation.z = .2; b.add(g); const d = part(g, new THREE.CylinderGeometry(.42, .42, .03, 4), mat(p.hat), 0, 0, 0); d.rotation.x = HP; d.scale.set(.75, 1, 1.2); box(g, .02, .98, .02, mat(WOOD), 0, 0, .02); box(g, .62, .02, .02, mat(WOOD), 0, 0, .02);
      sph(g, .12, mat('#f6d048'), 0, .04, -.02, 1, 1, .3); cyl(g, .006, .006, .5, mat('#ffffff'), 0, -.74, 0, 0, 3); [['#e8604c', -.62], ['#5a8fc8', -.78], ['#f6d048', -.94]].forEach(([c, y]) => { for (const s of [-1, 1]) { const q = cone(g, .05, .1, mat(c), s * .05, y, 0, 3); q.rotation.z = s * HP; q.scale.z = .3; } });
      strap(b, .4, .02, mat('#5a3a20'), 1.08, .7); },
    v_pedlarpack(b, p) { const br = mat('#9a6a3a'), dk = mat('#6a4424'), ir = mat('#3a3a44'); sph(b, .36, br, 0, 1.02, -.5, 1.05, 1.2, .8, 12); cyl(b, .12, .12, .7, mat('#c8443a'), 0, 1.5, -.5, 0, 8).rotation.z = HP; for (const s of [-1, 1]) box(b, .07, .46, .05, dk, s * .17, 1.14, -.3).rotation.x = .3;
      cyl(b, .15, .13, .04, ir, .42, .9, -.52, 0, 10).rotation.z = HP; box(b, .03, .22, .03, ir, .42, .68, -.52); cyl(b, .07, .06, .1, mat('#9aa8b0'), -.42, .78, -.5, 0, 8); box(b, .2, .14, .06, dk, 0, .9, -.8); },
    v_wcan(b, p) { const m = mat('#7aa890'), g = new THREE.Group(); g.position.set(-.36, .82, -.28); g.rotation.y = Math.PI + .4; b.add(g); cyl(g, .11, .12, .2, m, 0, 0, 0, 0, 10); cyl(g, .02, .03, .26, m, 0, .05, .18, 0, 6).rotation.x = 1.0; cyl(g, .045, .02, .04, m, 0, .12, .3, 0, 8).rotation.x = 1.0;
      part(g, new THREE.TorusGeometry(.07, .018, 5, 10), m, 0, .02, -.13).rotation.y = HP; sph(g, .05, mat('#ffffff'), 0, .17, 0, 1, .4, 1); sph(g, .025, mat('#f6d048'), 0, .18, 0); strap(b, .4, .02, mat('#5a3a20'), 1.08, .7); },
    v_lolly(b, p) { const g = new THREE.Group(); g.position.set(0, 1.0, -.48); g.rotation.z = -.3; b.add(g); cyl(g, .025, .025, .4, mat('#e0c090'), 0, -.36, 0, 0, 5); part(g, new THREE.CapsuleGeometry(.2, .3, 4, 10), mat(p.hat), 0, .12, 0).scale.z = .5; cyl(g, .205, .205, .14, mat(CREAM), 0, -.06, 0, 0, 12).scale.z = .5;
      sph(g, .04, glow('#ffffff'), -.08, .3, -.1, 1, 2, .3); strap(b, .4, .02, mat('#5a3a20'), 1.08, .7); },
    v_trug(b, p) { const w = mat('#b88a4a'), g = new THREE.Group(); g.position.set(0, .86, -.5); b.add(g); part(g, new THREE.SphereGeometry(.28, 12, 6, 0, TAU, HP, HP), mat2('#b88a4a'), 0, .06, 0).scale.set(1.2, .6, .8); arcTor(g, .26, .02, w, 0, .04, 0);
      for (const [x, z, c, s] of [[-.14, 0, '#c8443a', 1], [.1, .04, '#b8823a', .8], [0, -.08, '#f0e0c0', .7]]) { cyl(g, .03 * s, .035 * s, .12 * s, mat('#f6f0e0'), x, .06 * s, z, 0, 6); sph(g, .09 * s, mat(c), x, .12 * s, z, 1, .6, 1); } sph(g, .05, mat('#6a3a1a'), .2, .02, -.04);
      for (const s of [-1, 1]) box(b, .06, .46, .05, mat('#6a4424'), s * .17, 1.14, -.3).rotation.x = .3; },
    v_muffler(b, p) { const m = mat(p.hat), w = mat(CREAM); part(b, new THREE.TorusGeometry(.3, .11, 8, 18), m, 0, 1.34, .02).rotation.x = HP; part(b, new THREE.TorusGeometry(.27, .1, 8, 18), w, 0, 1.46, .02).rotation.x = HP; for (let i = 0; i < 5; i++) box(b, .2, .2, .07, i % 2 ? w : m, .12, 1.2 - i * .2, -.45);
      for (const x of [.05, .12, .19]) cyl(b, .015, .015, .12, m, x, .24, -.45, 0, 4); }
  });

  /* ================= twenty-first pass: really accessorize =================
     Every extra has a place on the body (its `spot`), and a player wears one piece per spot, all spots at once.
     A look carries them as look.accs = 'id.id.id' (one short string: simple to check when it comes from another player);
     look.acc stays too, holding the one most visible piece, so a save or a page from before this pass still shows something.
     A look without accs (an old save, an old page) is read from acc alone. */
  const SPOTS = [['face', 'Face'], ['ears', 'Ears'], ['neck', 'Neck'], ['shoulder', 'Shoulders'], ['back', 'Back'], ['waist', 'Waist'], ['hands', 'Hands & wrists'], ['held', 'Carried'], ['feet', 'Feet'], ['float', 'Tagging along']].map(([id, name]) => ({ id, name }));
  const SPOT_OF = {
    face: 'glasses specs shades v_monocle v_blower v_heartspecs', ears: 'earflower', neck: 'scarf bandana bowtie necklace v_tape v_camera v_whistle v_tie v_muffler',
    shoulder: 'daisychain sash v_floats v_chick', waist: 'satchel spyglass lamp floatie v_bugjar v_netbag v_wcan', hands: 'mittens', held: 'v_bouquet v_pinwheel', float: 'balloon v_ghost',
    back: 'creel backpack cape rucksack basket brolly pumpkin wings windup starcloak v_landnet v_luna v_crabpack v_batcape v_staff v_maptube v_windsock v_ribbon v_scope v_palette v_stringer v_sheaf v_fiddle v_kite v_pedlarpack v_lolly v_trug' };
  const N = (spot, id, name, price, tag, blurb) => { const r = T(id, name, price, tag, blurb); r.spot = spot; r.n21 = 1; return r; };
  WEAR.acc.push(
    N('face', 'eyepatch', 'Deckhand\u2019s Eye Patch', 200, { set: 'Harbour' }, 'Nothing wrong with the eye underneath. It is keeping one eye ready for the dark below decks.'),
    N('face', 'whiskers', 'Cat Whiskers', 200, {}, 'Six whiskers and a pink nose. Fish have never trusted you less.'),
    N('face', 'moustache', 'Grand Moustache', 500, { rare: 1 }, 'Waxed at both ends and grown in your own hair colour, overnight, by Fennel.'),
    N('ears', 'hoops', 'Golden Hoops', 150, { staple: 1 }, 'Two brass hoops that catch the light when you turn your head.'),
    N('ears', 'pearls', 'Pearl Drops', 250, {}, 'One pearl for each ear. The oysters were asked nicely.'),
    N('ears', 'quill', 'Quill Behind the Ear', 200, {}, 'A white feather tucked behind one ear, for writing down the big ones.'),
    N('ears', 'pencil', 'Carpenter\u2019s Pencil', 150, {}, 'Borrowed from Oakley\u2019s bench and never quite given back.'),
    N('ears', 'cherries', 'Cherry Earrings', 250, { season: [1] }, 'A pair of cherries for each ear. Do not eat them. They are for best.'),
    N('ears', 'holly', 'Holly Sprig', 200, { season: [3] }, 'Two leaves and two berries, tucked by your ear for the cold months.'),
    N('ears', 'starstuds', 'Star Studs', 600, { rare: 1, set: 'Stargazer' }, 'Two small stars that shine by themselves, one for each ear.'),
    N('neck', 'lei', 'Blossom Garland', 250, { season: [0] }, 'A loop of spring flowers, threaded while they were still wet with dew.'),
    N('neck', 'locket', 'Heart Locket', 300, {}, 'A brass heart on a fine chain. What is inside is your business.'),
    N('shoulder', 'robin', 'Friendly Robin', 400, { season: [3] }, 'He rides on your shoulder all winter and sings when the line goes tight.'),
    N('shoulder', 'epaulettes', 'Harbourmaster\u2019s Epaulettes', 300, { set: 'Harbour' }, 'Gold on both shoulders, with a fringe. The gulls salute, in their way.'),
    N('shoulder', 'lifering', 'Life Ring', 350, {}, 'Red and white, worn over one shoulder. Nobody has needed it yet.'),
    N('shoulder', 'snail', 'Shoulder Snail', 700, { rare: 1 }, 'In no hurry at all. You will get there when the snail gets there.'),
    N('shoulder', 'shawl', 'Knitted Shawl', 300, { season: [2] }, 'Round your shoulders in your hat\u2019s colour, with a point at the back and a brass pin.'),
    N('hands', 'bracelet', 'Shell Bracelet', 150, { staple: 1 }, 'Three little shells on a cord round your wrist.'),
    N('hands', 'watch', 'Tide Watch', 300, {}, 'It tells the time and, if you squint, the tide.'),
    N('hands', 'bangles', 'Brass Bangles', 250, {}, 'Two on each wrist. They jingle when you reel.'),
    N('hands', 'bands', 'Friendship Bands', 150, {}, 'Three plaited bands in three colours, one for each promise.'),
    N('hands', 'gloves', 'Gardening Gloves', 250, { season: [0] }, 'Green, a bit too big, and already muddy.'),
    N('hands', 'cuffs', 'Fluffy Cuffs', 250, { season: [3] }, 'A ring of fleece round each wrist, to keep the draught out of your sleeves.'),
    N('hands', 'puppet', 'Sock Puppet', 700, { rare: 1 }, 'One red sock with two eyes and a great many opinions.'),
    N('held', 'pail', 'Tin Pail', 200, {}, 'A little pail of sea water swinging from your hand. Something may be living in it.'),
    N('held', 'teddy', 'Threadbare Teddy', 350, {}, 'Carried everywhere by one arm and loved a great deal.'),
    N('held', 'book', 'Field Guide', 250, {}, 'A green book of fish, with the best pages turned down.'),
    N('held', 'toyboat', 'Toy Sailboat', 300, { season: [1] }, 'Red hull, white sail, carried by the mast down to the shallows.'),
    N('held', 'handbell', 'Town Crier\u2019s Bell', 300, { festival: 1 }, 'Brass, with a wooden handle. On festival days somebody has to ring it.'),
    N('held', 'glowlamp', 'Glow-Worm Lantern', 900, { rare: 2 }, 'A small lantern with a soft green light that never needs lighting.'),
    N('feet', 'wellies', 'Puddle Wellies', 200, { staple: 1 }, 'Tall boots in your hat\u2019s colour. Every puddle is yours.'),
    N('feet', 'sandals', 'Rope Sandals', 150, {}, 'Two straps and a sole. Your toes can see the sea.'),
    N('feet', 'clogs', 'Painted Clogs', 250, {}, 'Wooden, pointed and painted in your hat\u2019s colour. They knock nicely on the pier.'),
    N('feet', 'socks', 'Odd Socks', 150, {}, 'One red pair and one blue pair, worn one of each.'),
    N('feet', 'flippers', 'Frog Flippers', 300, { season: [1] }, 'Green and floppy. Walking in them is an art.'),
    N('feet', 'skates', 'Pond Skates', 350, { season: [3] }, 'White boots with steel blades, for when the pond is hard.'),
    N('feet', 'belltoes', 'Jester\u2019s Bell Toes', 300, { festival: 1 }, 'Pointed toes with a brass bell on each. Nobody will lose you at the festival.'),
    N('feet', 'bunny', 'Bunny Slippers', 700, { rare: 1 }, 'Two sleepy rabbits who go wherever you go.'),
    N('float', 'beepal', 'Bumble Buddy', 300, {}, 'A round bee who has decided you are a flower.'),
    N('float', 'paperplane', 'Paper Plane', 300, {}, 'It flies round and round your head and never comes down.'),
    N('float', 'butterfly', 'Butterfly Friend', 350, { season: [0] }, 'It keeps you company by your shoulder, in your hat\u2019s colour.'),
    N('float', 'bubbles', 'Soap Bubbles', 250, { season: [1] }, 'A string of bubbles that follows you and never pops.'),
    N('float', 'leaves', 'Whirling Leaves', 250, { season: [2] }, 'Three autumn leaves caught in a little wind of your own.'),
    N('float', 'snowflake', 'Your Own Snowflake', 300, { season: [3] }, 'One large snowflake that never melts and never lands.'),
    N('float', 'fireflies', 'Three Fireflies', 900, { rare: 2, set: 'Stargazer' }, 'Three small lights that circle your head after dark, and before it.'));
  for (const sp in SPOT_OF) for (const id of SPOT_OF[sp].split(' ')) { const r = WEAR.acc.find(x => x.id === id); if (r) r.spot = sp; }
  WEAR.spots = SPOTS;
  const ACC_BY = {}; for (const r of WEAR.acc) if (r.spot) ACC_BY[r.id] = r;
  const accRow = id => (typeof id === 'string' && Object.prototype.hasOwnProperty.call(ACC_BY, id) ? ACC_BY[id] : null);
  /* the pieces a look is wearing, checked: known ids only, one per spot, in the order given */
  function accIds(pal) {
    const raw = pal && typeof pal.accs === 'string' ? (pal.accs ? pal.accs.slice(0, 400).split('.') : []) : [pal && typeof pal.acc === 'string' ? pal.acc : 'creel'], out = [], used = {};
    for (const id of raw.slice(0, 24)) { const r = accRow(id); if (!r || used[r.spot]) continue; used[r.spot] = 1; out.push(id); }
    return out;
  }
  const worn = look => { const o = {}; for (const id of accIds(look || {})) o[ACC_BY[id].spot] = id; return o; };
  const LEGACY = ['back', 'neck', 'shoulder', 'waist', 'face', 'float', 'held', 'ears', 'hands', 'feet'];
  /* write what is worn ({ spot: id }) into a look, with the one piece older pages will show */
  function dress(look, map) {
    const ids = []; for (const s of SPOTS) { const r = accRow(map && map[s.id]); if (r && r.spot === s.id) ids.push(r.id); }
    look.accs = ids.join('.'); let old = 'none'; for (const sp of LEGACY) { const id = ids.find(i => ACC_BY[i].spot === sp && !ACC_BY[i].n21); if (id) { old = id; break; } } look.acc = old; return look;
  }
  const normLook = look => (look && typeof look === 'object' ? dress(look, worn(look)) : look);
  /* Pieces that sit in different places and still get in each other's way. a / b: an extra's id, 'spot:<spot>',
     'hat:<id>' or 'body:<id>'. The wardrobe only mentions these; nothing is forbidden. */
  const CLASH = [
    ['floatie', 'spot:back', 'the ring squashes what is on your back'], ['v_muffler', 'spot:back', 'the long end of the muffler hangs over it'], ['v_whistle', 'spot:back', 'the steward\u2019s clipboard sits on your back too'],
    ['cape', 'spot:waist', 'it pokes out through the cape'], ['starcloak', 'spot:waist', 'it pokes out through the cloak'], ['v_batcape', 'spot:waist', 'it pokes out through the cape'],
    ['shawl', 'cape', 'two layers over the same shoulders'], ['shawl', 'starcloak', 'two layers over the same shoulders'], ['shawl', 'v_batcape', 'two layers over the same shoulders'], ['shawl', 'epaulettes', 'the shawl covers them'],
    ['v_camera', 'sash', 'both sit in the middle of your chest'], ['v_camera', 'v_floats', 'both sit on your chest'], ['v_camera', 'v_bouquet', 'the bouquet is pressed against the camera'], ['v_tie', 'sash', 'the rosette sits on the tie'], ['v_tie', 'v_floats', 'the floats sit on the tie'],
    ['v_tape', 'sash', 'both hang down your front'], ['lei', 'lifering', 'the ring sits on the flowers'], ['floatie', 'spot:held', 'your hand is inside the ring'], ['floatie', 'spot:hands', 'your wrists are inside the ring'],
    ['hat:diver', 'spot:face', 'it is hidden inside the helmet'], ['hat:diver', 'spot:ears', 'it is hidden inside the helmet'], ['hat:earmuffs', 'spot:ears', 'the earmuffs cover your ears'], ['hat:bobble', 'spot:ears', 'the ear flaps cover your ears'],
    ['hat:v_ushanka', 'spot:ears', 'the ear flaps cover your ears'], ['hat:frog', 'spot:ears', 'the hood covers your ears'], ['hat:bonnet', 'spot:ears', 'the bonnet covers your ears'],
    ['body:bee', 'spot:waist', 'the bumble jumper is too round for it'], ['body:v_fleece', 'spot:waist', 'it sinks into the fleece'], ['body:mac', 'wellies', 'the mac brings its own wellies'] ];
  function clashes(look) {
    const w = worn(look || {}), out = [], nameOf = k => { const q = k.split(':'); if (q[0] === 'spot') return w[q[1]] ? ACC_BY[w[q[1]]].name : null; if (q[0] === 'hat') return look.hatK === q[1] ? (WEAR.hat.find(r => r.id === q[1]) || {}).name : null; if (q[0] === 'body') return look.body === q[1] ? (WEAR.body.find(r => r.id === q[1]) || {}).name : null; const r = ACC_BY[k]; return r && w[r.spot] === k ? r.name : null; };
    for (const [a, b, why] of CLASH) { const na = nameOf(a), nb = nameOf(b); if (na && nb && na !== nb) out.push({ a: na, b: nb, why }); } return out;
  }
  /* the sets (rows that share tag.set), and which of them a look is wearing whole */
  let SETS = null;
  function sets() { if (SETS) return SETS; SETS = {}; for (const slot of ['hat', 'body', 'acc']) for (const r of WEAR[slot]) if (r.tag && r.tag.set) (SETS[r.tag.set] = SETS[r.tag.set] || []).push({ slot, id: r.id, name: r.name }); return SETS; }
  function fullSets(look) { const w = accIds(look || {}), S = sets(), out = []; for (const n in S) if (S[n].length > 1 && S[n].every(p => p.slot === 'hat' ? look.hatK === p.id : p.slot === 'body' ? look.body === p.id : w.includes(p.id))) out.push(n); return out; }

  /* the older face pieces, moved here so every piece on the head is built the same way */
  Object.assign(FACE2, {
    glasses(head) { for (const s of [-1, 1]) part(head, new THREE.TorusGeometry(.125, .018, 6, 16), mat('#4a3526'), s * .2, -.02, .56); part(head, new THREE.BoxGeometry(.12, .02, .02), mat('#4a3526'), 0, 0, .58); },
    specs(head) { const dk = mat('#2a3a5a'); for (const s of [-1, 1]) part(head, new THREE.TorusGeometry(.155, .022, 4, 4), dk, s * .2, -.02, .56).rotation.z = Math.PI / 4; box(head, .1, .022, .02, dk, 0, .0, .58); },
    shades(head, pal) { for (const s of [-1, 1]) sph(head, .13, mat('#2a2a34'), s * .2, -.01, .53, 1.15, .85, .35); box(head, .5, .035, .03, mat(pal.hat), 0, .07, .57); },
    earflower(head, pal) { const m = mat(pal.hat); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU, u = Math.cos(a) * .09; sph(head, .07, m, .47 - u * .54, .22 + Math.sin(a) * .09, .3 + u * .84, 1, 1, 1); } sph(head, .05, mat('#ffd040'), .5, .233, .32); sph(head, .08, mat('#5a9a3a'), .42, .1, .36, .7, 1.3, .5); },
    /* new: face */
    eyepatch(h) { const dk = mat('#2a2a34'); sph(h, .12, dk, -.2, -.01, .5, 1.05, 1.15, .45); ring(h, .575, .014, dk, 0, .02, 0).rotation.y = .35; },
    whiskers(h) { const dk = mat('#3a2a22'); for (const s of [-1, 1]) for (const k of [-1, 0, 1]) cyl(h, .007, .007, .3, dk, s * .33, -.12 + k * .05, .47, 0, 3).rotation.z = HP + s * k * .2; sph(h, .05, mat('#f09a9a'), 0, -.09, .58, 1.2, .8, .7); },
    moustache(h, p) { const m = mat(p.hair); for (const s of [-1, 1]) { const c = cone(h, .06, .26, m, s * .14, -.15, .55, 6); c.rotation.z = -s * (HP + .3); c.scale.z = .6; sph(h, .035, m, s * .27, -.1, .52); } sph(h, .05, m, 0, -.15, .56, 1.1, .8, .6); },
    /* new: ears */
    hoops(h) { for (const s of [-1, 1]) part(h, new THREE.TorusGeometry(.085, .017, 5, 14), brass(), s * .61, -.24, 0); },
    pearls(h) { for (const s of [-1, 1]) { sph(h, .055, mat('#fdf6ee'), s * .61, -.22, .01); sph(h, .02, mat(GOLD), s * .6, -.15, .01); } },
    quill(h) { const f = cone(h, .075, .62, mat('#f6f0e0'), -.59, .17, -.13, 5); f.rotation.set(-1.0, 0, .12); f.scale.z = .4; sph(h, .03, mat('#3a2a22'), -.59, -.01, .13); },
    pencil(h) { cyl(h, .026, .026, .42, mat('#f0c040'), .59, .1, .02, 0, 6).rotation.x = HP + .25; cone(h, .026, .08, mat('#3a2a22'), .59, .04, .262, 6).rotation.x = HP + .25; sph(h, .03, mat('#f2a0b8'), .59, .155, -.19); },
    cherries(h) { const r = mat('#d8303a'), g = mat('#5a9a3a'); for (const s of [-1, 1]) { cyl(h, .009, .009, .13, g, s * .61, -.2, 0, 0, 3); sph(h, .06, r, s * .61 - .04, -.3, 0); sph(h, .06, r, s * .61 + .04, -.31, .03); } },
    holly(h) { const g = mat('#3a8a4a'), r = mat('#d8303a'); for (const k of [-1, 1]) { const l = sph(h, .1, g, .48, .2 + k * .06, .3 + k * .07, .45, 1.25, .9); l.rotation.set(k * .7, .5, 0); } sph(h, .045, r, .52, .17, .37); sph(h, .045, r, .55, .24, .32); },
    starstuds(h) { const m = glow('#ffe070'); for (const s of [-1, 1]) { sph(h, .05, m, s * .62, -.2, 0, .7, 2.4, .7); sph(h, .05, m, s * .62, -.2, 0, .7, .7, 2.4); } }
  });
  Object.assign(ACC2, {
    /* new: neck */
    lei(b) { const fc = ['#ff8ab0', '#ffe070', '#ffffff', '#f2a35e']; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; sph(b, .08, mat(fc[i % 4]), Math.sin(a) * .37, 1.29 - Math.cos(a) * .09, Math.cos(a) * .34 + .02, 1, .7, 1); } },
    locket(b) { ring(b, .33, .012, brass(), 0, 1.3, .02).rotation.x = HP + .4; heart(b, brass(), 0, 1.14, .355, .1); },
    /* new: shoulders */
    robin(b) { const br = mat('#8a6a4a'), dk = mat('#231a14'); sph(b, .11, br, .5, 1.4, 0); sph(b, .08, br, .52, 1.52, .04); sph(b, .08, mat('#e8603a'), .5, 1.4, .06, 1, 1, .8); cone(b, .025, .07, mat(GOLD), .52, 1.51, .125, 5).rotation.x = HP; for (const s of [-1, 1]) sph(b, .015, dk, .52 + s * .04, 1.54, .105); sph(b, .05, br, .56, 1.42, -.1, .5, .6, 1.7); },
    epaulettes(b) { const gd = mat(GOLD); for (const s of [-1, 1]) { sph(b, .13, gd, s * .4, 1.37, 0, 1.2, .4, 1.25); for (const k of [-1, 0, 1]) cyl(b, .016, .016, .11, gd, s * .5, 1.31, k * .1, 0, 4); } },
    lifering(b) { const t = -.7, R = .43; strap(b, R, .07, mat('#e8604c'), 1.06, t); for (const th of [.8, 2.35, 3.95, 5.5]) sph(b, .088, mat('#ffffff'), R * Math.cos(th) * Math.cos(t), 1.06 + R * Math.cos(th) * Math.sin(t), R * Math.sin(th)); },
    snail(b) { const sh = mat('#d8a868'), bd = mat('#f0d8a0'), dk = mat('#6a4424'); sph(b, .11, sh, -.5, 1.46, -.03, .7, 1, 1); part(b, new THREE.TorusGeometry(.055, .016, 4, 10), dk, -.58, 1.46, -.03).rotation.y = HP; sph(b, .07, bd, -.5, 1.37, .04, .8, .5, 1.9); for (const k of [-1, 1]) { cyl(b, .008, .008, .09, bd, -.5 + k * .03, 1.44, .15, 0, 3); sph(b, .017, mat('#231a14'), -.5 + k * .03, 1.49, .15); } },
    shawl(b, p) { part(b, new THREE.CylinderGeometry(.31, .5, .34, 16, 1, true), mat2(p.hat), 0, 1.2, 0); const c = cone(b, .32, .42, mat(p.hat), 0, .9, -.43, 3); c.rotation.x = Math.PI; c.scale.z = .25; ring(b, .5, .03, mat(tint(p.hat, '#ffffff', .5)), 0, 1.04, 0); sph(b, .045, brass(), 0, 1.2, .41); },
    /* new: tagging along (u.bob bobs in place, u.spin circles, u.sway trails behind) */
    beepal(b, p, u) { const g = new THREE.Group(); g.position.set(-.72, 2.05, .15); g.userData.y0 = 2.05; b.add(g); u.bob = g; const dk = mat('#3a2e28'); sph(g, .1, mat('#f6c838'), 0, 0, 0, 1, 1, 1.25); for (const k of [-1, 1]) part(g, new THREE.TorusGeometry(.09, .018, 4, 10), dk, 0, 0, k * .05);
      for (const s of [-1, 1]) { sph(g, .09, glass(), s * .07, .1, -.02, .5, .2, 1).castShadow = false; sph(g, .018, dk, s * .04, .03, .115); } },
    butterfly(b, p, u) { const g = new THREE.Group(); g.position.set(.78, 2.1, .1); g.userData.y0 = 2.1; g.scale.setScalar(1.5); b.add(g); u.bob = g; const m = mat(p.hat), lt = mat(tint(p.hat, '#ffffff', .5));
      for (const s of [-1, 1]) { sph(g, .13, m, s * .11, .03, .02, 1, .12, .8).rotation.z = s * .6; sph(g, .085, lt, s * .08, 0, -.09, 1, .12, .8).rotation.z = s * .6; } sph(g, .025, mat('#3a2e28'), 0, 0, 0, 1, 1, 4); },
    snowflake(b, p, u) { const g = new THREE.Group(); g.position.set(.72, 2.15, .1); g.userData.y0 = 2.15; b.add(g); u.bob = g; const w = mat('#ffffff'); for (let i = 0; i < 3; i++) { box(g, .34, .035, .035, w, 0, 0, 0).rotation.z = i * Math.PI / 3; for (const s of [-1, 1]) sph(g, .03, w, Math.cos(i * Math.PI / 3) * .17 * s, Math.sin(i * Math.PI / 3) * .17 * s, 0); } sph(g, .045, glow('#dff6ff'), 0, 0, 0); },
    fireflies(b, p, u) { const g = new THREE.Group(); g.position.set(0, 2.05, 0); g.userData.spin = .7; b.add(g); u.spin = g; [[0, 0], [2.1, .3], [4.2, -.22]].forEach(([a, y]) => sph(g, .06, glow('#e8ff80'), Math.sin(a) * .88, y, Math.cos(a) * .88)); },
    leaves(b, p, u) { const g = new THREE.Group(); g.position.set(0, 1.0, 0); g.userData.spin = 1.1; b.add(g); u.spin = g; [[0, .2, '#d9822e'], [2.1, .75, '#c8443a'], [4.2, 1.3, '#f0c040']].forEach(([a, y, c], i) => { const q = sph(g, .17, mat(c), Math.sin(a) * .78, y, Math.cos(a) * .78, 1, .12, .6); q.rotation.set(.5 + i, a, .4); }); },
    paperplane(b, p, u) { const g = new THREE.Group(); g.position.set(0, 2.78, 0); g.userData.spin = 1.5; b.add(g); u.spin = g; const c = cone(g, .15, .46, mat(CREAM), .72, 0, 0, 3); c.rotation.x = -HP; c.scale.set(1.7, 1, .3); box(g, .025, .08, .38, mat('#d8d0c0'), .72, -.04, 0); },
    bubbles(b, p, u) { const g = new THREE.Group(); g.position.set(-.1, 1.25, -.5); b.add(g); u.sway = g; for (const [x, y, z, r] of [[0, .45, -.1, .13], [.22, .85, -.25, .18], [-.18, 1.25, -.2, .11], [.1, 1.62, -.42, .15]]) { sph(g, r, glass(), x, y, z).castShadow = false; sph(g, r * .2, glow('#ffffff'), x - r * .4, y + r * .45, z + r * .6); } }
  });
  /* hands and wrists: built on each arm (s = -1 your left, +1 your right; the hand is a ball at 0, -.46, 0). Returns true
     when it is the hand itself (mittens, gloves), so no bare hand is drawn underneath. */
  const ARM2 = {
    mittens(a) { sph(a, .15, mat('#e8604c'), 0, -.47, 0, 1, 1.08, 1); ring(a, .11, .04, mat(CREAM), 0, -.36, 0); return true; },
    gloves(a) { sph(a, .145, mat('#7ab86a'), 0, -.47, 0, 1, 1.05, 1); cyl(a, .15, .115, .11, mat('#f6e6b4'), 0, -.35, 0, 0, 10); return true; },
    bracelet(a, p, s) { if (s > 0) return; ring(a, .115, .018, mat('#c8a35a'), 0, -.35, 0); for (const [t, c] of [[-1.2, '#f4b8b0'], [-1.9, CREAM], [-2.6, '#f4b8b0']]) sph(a, .036, mat(c), Math.cos(t) * .125, -.35, -Math.sin(t) * .06); },
    watch(a, p, s) { if (s > 0) return; ring(a, .112, .03, mat('#5a3a20'), 0, -.35, 0); cyl(a, .06, .06, .035, brass(), -.125, -.35, 0, 0, 10).rotation.z = HP; sph(a, .045, mat('#fffaf0'), -.143, -.35, 0, .25, 1, 1); },
    bangles(a) { ring(a, .118, .018, brass(), 0, -.32, 0); ring(a, .118, .018, brass(), 0, -.375, 0); },
    bands(a, p, s) { if (s < 0) return; ['#e8604c', '#f0c040', '#5a8fc8'].forEach((c, i) => ring(a, .113, .018, mat(c), 0, -.31 - i * .04, 0)); },
    cuffs(a) { ring(a, .115, .06, mat(CREAM), 0, -.33, 0); },
    puppet(a, p, s) { if (s > 0) return; const r = mat('#e8604c'), dk = mat('#231a14'); sph(a, .15, r, 0, -.5, .03, 1, 1.15, 1.1); cyl(a, .125, .112, .16, r, 0, -.33, 0, 0, 10); for (const k of [-1, 1]) { sph(a, .045, mat('#ffffff'), k * .07, -.43, .14); sph(a, .02, dk, k * .07, -.43, .18); } sph(a, .06, mat('#8a3a30'), 0, -.56, .15, 1.4, .35, .6); return true; }
  };
  /* carried in your left hand (a group on that arm, so it swings with it; put away while you fish, net or hold up a catch) */
  const HELD2 = {
    pail(h) { const tin = mat('#9aa8b0'), dk = mat('#4a4a54'); cyl(h, .13, .1, .2, tin, 0, -.74, 0, 0, 12); cyl(h, .118, .118, .02, mat('#6ab8e8'), 0, -.635, 0, 0, 12); arcTor(h, .12, .012, dk, 0, -.64, 0); },
    teddy(h) { const br = mat('#b8824a'), dk = mat('#231a14'); sph(h, .12, br, .02, -.8, .02, 1, 1.15, .9); sph(h, .1, br, .02, -.62, .04); for (const k of [-1, 1]) { sph(h, .04, br, .02 + k * .08, -.54, .04); sph(h, .015, dk, .02 + k * .04, -.6, .13); sph(h, .055, br, .02 + k * .07, -.94, .05); } sph(h, .045, mat('#e8c898'), .02, -.64, .13); sph(h, .045, br, -.04, -.56, 0, .8, 1.8, .8); },
    book(h) { box(h, .08, .3, .22, mat('#4a8a5a'), 0, -.66, .02); box(h, .06, .27, .04, mat(CREAM), 0, -.66, .125); box(h, .082, .04, .222, mat(GOLD), 0, -.58, .02); },
    toyboat(h) { sph(h, .12, mat('#c8443a'), 0, -.7, .05, .55, .45, 1.6); box(h, .1, .02, .3, mat(CREAM), 0, -.665, .05); cyl(h, .011, .011, .34, mat(WOOD), 0, -.5, .05, 0, 4); const c = cone(h, .12, .24, mat('#ffffff'), 0, -.5, .135, 3); c.scale.x = .15; },
    handbell(h) { cyl(h, .05, .125, .17, brass(), 0, -.69, 0, 0, 10); cyl(h, .025, .03, .13, mat(WOOD), 0, -.55, 0, 0, 6); sph(h, .035, mat('#8a6a30'), 0, -.79, 0); },
    glowlamp(h) { const dk = mat('#3a3a44'); cone(h, .1, .07, dk, 0, -.6, 0, 6); cyl(h, .08, .08, .16, glow('#d8ff90'), 0, -.715, 0, 0, 8); cyl(h, .1, .1, .03, dk, 0, -.81, 0, 0, 8); arcTor(h, .05, .012, dk, 0, -.57, 0); }
  };
  /* on your feet: built on each leg (the boot is a ball at 0, -.4, .05; the ground is at -.52). boot: the boot's own colour
     ('hat' = your hat's colour, 'sk' = bare) */
  const LEG2 = {
    wellies: { boot: 'hat', make(l, p) { cyl(l, .17, .165, .24, mat(p.hat), 0, -.22, 0, 0, 12); ring(l, .166, .03, mat(tint(p.hat, '#ffffff', .5)), 0, -.1, 0); } },
    sandals: { boot: 'sk', make(l) { const rp = mat('#c8a878'); box(l, .32, .04, .5, mat('#8a5a32'), 0, -.505, .05); arcTor(l, .175, .025, rp, 0, -.44, .16); arcTor(l, .17, .025, rp, 0, -.44, -.03); } },
    clogs: { boot: 'hat', make(l, p) { const c = cone(l, .1, .22, mat(p.hat), 0, -.37, .31, 8); c.rotation.x = HP - .5; sph(l, .045, mat(CREAM), 0, -.29, .15); } },
    socks: { make(l, p, s) { const cs = s < 0 ? ['#e8604c', '#ffffff'] : ['#5a8fc8', '#f0c040']; for (let i = 0; i < 3; i++) ring(l, .156, .024, mat(cs[i % 2]), 0, -.1 - i * .08, 0); } },
    flippers: { boot: '#4aa878', make(l) { sph(l, .22, mat('#4aa878'), 0, -.49, .38, 1, .12, 1.5); for (const k of [-1, 0, 1]) box(l, .02, .02, .4, mat('#7ad0a0'), k * .1, -.465, .42).rotation.y = k * .22; } },
    skates: { boot: '#fbfbff', make(l) { const st = mat('#c8c8d0'); box(l, .035, .045, .54, st, 0, -.5, .06); sph(l, .03, st, 0, -.47, .33); for (let i = 0; i < 3; i++) box(l, .12, .015, .015, mat('#5a8fc8'), 0, -.31 - i * .03, .2 + i * .04); } },
    belltoes: { boot: 'hat', make(l, p) { cone(l, .075, .24, mat(p.hat), 0, -.3, .32, 6).rotation.x = -.35; sph(l, .04, brass(), 0, -.175, .275); } },
    bunny: { boot: CREAM, make(l) { const w = mat(CREAM), dk = mat('#231a14'); for (const k of [-1, 1]) { const e = sph(l, .05, w, k * .07, -.22, .1, .7, 2.1, .5); e.rotation.z = -k * .25; sph(l, .02, dk, k * .07, -.34, .27); } sph(l, .028, mat('#f09a9a'), 0, -.39, .31); } }
  };

  /* ---------- one character, a handful of draw calls ----------
     Every plain-coloured part of a rigid piece of the body (the torso, the head, each arm and leg, anything that moves by
     itself) is joined into one mesh whose colours ride on its corners, so a character costs about a dozen draw calls
     however much it wears. Parts with a picture, a shine or see-through glass keep their own material and are joined per
     material. FUSE.on = false (or avatar(pal, { raw: 1 })) leaves every part as it was built. */
  const FUSE = { on: true }, VC = {}, BRASS_FLAT = new THREE.Color('#d8a040').add(new THREE.Color('#3a2400'));
  const vcMat = (basic, dbl) => { const k = (basic ? 'b' : 'l') + (dbl ? 2 : 1); return VC[k] || (VC[k] = new (basic ? THREE.MeshBasicMaterial : THREE.MeshLambertMaterial)({ vertexColors: true, side: dbl ? THREE.DoubleSide : THREE.FrontSide })); };
  const plainMat = m => !m.map && !m.transparent && m.opacity === 1 && !m.vertexColors && (m.type === 'MeshBasicMaterial' || (m.type === 'MeshLambertMaterial' && m.emissive.getHex() === 0));
  const _fm = new THREE.Matrix4(), _fi = new THREE.Matrix4(), _fn = new THREE.Matrix3(), _fv = new THREE.Vector3();
  function fuse(root, stops) {
    const B = new Map(); _fi.copy(root.matrixWorld).invert();
    (function walk(o) { for (const c of o.children) { if (stops.has(c) || !c.visible) continue;
      if (c.isMesh && c.geometry && c.geometry.attributes && c.geometry.attributes.position && !Array.isArray(c.material)) { const m = c.material, pl = plainMat(m), basic = m.type === 'MeshBasicMaterial', dbl = m.side === THREE.DoubleSide, key = (pl ? (basic ? 'b' : 'l') + (dbl ? 2 : 1) : m.uuid) + (c.castShadow ? 's' : '');
        let b = B.get(key); if (!b) B.set(key, b = { key, list: [], mat: pl ? vcMat(basic, dbl) : m, vc: pl, shadow: c.castShadow, nv: 0, ni: 0 }); const g = c.geometry; b.list.push(c); b.nv += g.attributes.position.count; b.ni += g.index ? g.index.count : g.attributes.position.count; }
      walk(c); } })(root);
    /* a little brass (a buckle, a bangle, a bell) is painted in with the plain parts: its shine is hardly seen at that size
       and it would cost a draw call in every part of the body it sits on; a lot of brass (a diver's helmet, a suit of golden
       scales) keeps its own shiny material */
    if (brassM) for (const sh of ['s', '']) { const bb = B.get(brassM.uuid + sh); if (!bb || bb.nv > 900) continue; let to = B.get('l1' + sh); if (!to) B.set('l1' + sh, to = { key: 'l1' + sh, list: [], mat: vcMat(false, false), vc: true, shadow: bb.shadow, nv: 0, ni: 0 }); for (const c of bb.list) { c.userData.tint = BRASS_FLAT; to.list.push(c); } to.nv += bb.nv; to.ni += bb.ni; B.delete(brassM.uuid + sh); }
    for (const b of B.values()) {
      if (!b.vc && b.list.length < 2) continue;
      const pos = new Float32Array(b.nv * 3), nor = new Float32Array(b.nv * 3), col = b.vc ? new Float32Array(b.nv * 3) : null, uv = !b.vc && b.mat.map ? new Float32Array(b.nv * 2) : null, idx = new (b.nv > 65535 ? Uint32Array : Uint16Array)(b.ni); let vo = 0, io = 0;
      for (const c of b.list) { const g = c.geometry, P = g.attributes.position, Nn = g.attributes.normal, U = g.attributes.uv, n = P.count, cr = c.userData.tint || c.material.color; _fm.multiplyMatrices(_fi, c.matrixWorld); _fn.getNormalMatrix(_fm); const flip = _fm.determinant() < 0;
        for (let i = 0; i < n; i++) { const k = (vo + i) * 3; _fv.fromBufferAttribute(P, i).applyMatrix4(_fm); pos[k] = _fv.x; pos[k + 1] = _fv.y; pos[k + 2] = _fv.z;
          if (Nn) { _fv.fromBufferAttribute(Nn, i).applyMatrix3(_fn).normalize(); nor[k] = _fv.x; nor[k + 1] = _fv.y; nor[k + 2] = _fv.z; } else nor[k + 1] = 1;
          if (col) { col[k] = cr.r; col[k + 1] = cr.g; col[k + 2] = cr.b; } if (uv && U) { uv[(vo + i) * 2] = U.getX(i); uv[(vo + i) * 2 + 1] = U.getY(i); } }
        const I = g.index ? g.index.array : null, ni = I ? I.length : n; for (let t = 0; t + 2 < ni; t += 3) { const a = I ? I[t] : t, q = I ? I[t + 1] : t + 1, r = I ? I[t + 2] : t + 2; idx[io++] = vo + a; idx[io++] = vo + (flip ? r : q); idx[io++] = vo + (flip ? q : r); }
        vo += n; if (c.parent) c.parent.remove(c); g.dispose(); if (b.vc && c.material.userData.own) c.material.dispose(); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); if (col) geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); if (uv) geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geo.setIndex(new THREE.BufferAttribute(io === idx.length ? idx : idx.subarray(0, io), 1)); geo.userData.own = 1; const m = new THREE.Mesh(geo, b.mat); m.castShadow = b.shadow; m.userData.fused = 1; root.add(m);
    }
  }

  /* ---------- the player avatar ----------
     Chunky proportions: big head, small body. Children: body, head, legs L/R, arms L/R, rod (with .tip), hat. Faces +Z. ~2.7 tall. */
  function avatar(pal, opt) {
    const g = new THREE.Group(); g.userData.kind = 'avatar';
    const body = new THREE.Group(); g.add(body); g.userData.body = body;
    const ov = mat(pal.overalls), sh = mat(pal.shirt), sk = mat(pal.skin), style = pal.body || 'overalls';
    if (style === 'dress') { part(body, new THREE.ConeGeometry(.62, .86, 18, 1, true), lam({ color: pal.overalls, side: THREE.DoubleSide }), 0, .82, 0); part(body, new THREE.CylinderGeometry(.27, .36, .42, 16), ov, 0, 1.12, 0); part(body, new THREE.TorusGeometry(.33, .04, 6, 18), sh, 0, .98, 0).rotation.x = Math.PI / 2; }
    else if (style === 'raincoat') { part(body, new THREE.CylinderGeometry(.3, .56, .95, 18), ov, 0, .9, 0); for (let k = 0; k < 3; k++) part(body, new THREE.SphereGeometry(.04, 8, 6), mat('#4a3526'), 0, 1.2 - k * .22, .36 + k * .055); part(body, new THREE.SphereGeometry(.3, 12, 8), ov, 0, 1.36, -.3).scale.set(1.1, .8, .7); }
    else if (style === 'sweater') { part(body, new THREE.SphereGeometry(.42, 18, 14), ov, 0, .74, 0).scale.set(1, .8, .9); part(body, new THREE.CylinderGeometry(.29, .42, .56, 16), sh, 0, 1.08, 0); for (const yy of [.95, 1.13]) part(body, new THREE.TorusGeometry(yy < 1 ? .395 : .335, .035, 6, 18), ov, 0, yy, 0).rotation.x = Math.PI / 2; }
    else if (BODY2[style]) BODY2[style].make(body, pal, ov, sh, sk);
    else { dung(body, ov, sh);
      if (style === 'wader') { part(body, new THREE.CylinderGeometry(.4, .42, .2, 16), mat('#6a4a3a'), 0, .93, 0); for (const s of [-1, 1]) part(body, new THREE.BoxGeometry(.17, .15, .06), mat('#c8a35a'), s * .2, .86, .38); }
    }
    const b2 = BODY2[style] || {}, colOf = k => k === 'ov' ? ov : k === 'sh' ? sh : k === 'sk' ? sk : mat(k), u = g.userData;
    const raw = !!(opt && opt.raw) || !FUSE.on, accs = accIds(pal), src = k => { if (raw) g.traverse(o => { if (o.isMesh && !o.userData.src) o.userData.src = k; }); };
    u.sways = []; u.keys = []; u.bobs = []; u.spins = [];
    const note = () => { if (u.sway) { u.sways.push(u.sway); u.sway = null; } if (u.key) { u.keys.push(u.key); u.key = null; } if (u.bob) { u.bobs.push(u.bob); u.bob = null; } if (u.spin) { u.spins.push(u.spin); u.spin = null; } };
    src('base');
    for (const acc of accs) {
      if (acc === 'creel') { const creel = part(body, new THREE.SphereGeometry(.25, 14, 10), mat('#c89a58'), .08, .9, -.45); creel.scale.set(1.2, .95, .7); part(body, new THREE.CylinderGeometry(.27, .27, .06, 14), mat('#a87840'), .08, 1.1, -.45).scale.set(1.1, 1, .68); }
      if (acc === 'backpack') { const bp = part(body, new THREE.SphereGeometry(.3, 14, 10), mat('#f4a8a0'), 0, 1.02, -.42); bp.scale.set(1.05, 1.1, .7); for (let k = -2; k <= 2; k++) part(body, new THREE.BoxGeometry(.025, .5, .03), mat('#e88a80'), k * .1, 1.02, -.62).rotation.z = k * .22; }
      if (acc === 'scarf') { part(body, new THREE.TorusGeometry(.26, .09, 8, 18), mat('#e8604c'), 0, 1.38, .02).rotation.x = Math.PI / 2; part(body, new THREE.BoxGeometry(.14, .4, .06), mat('#e8604c'), .2, 1.16, .3).rotation.z = -.2; }
      if (acc === 'bandana') { const b = part(body, new THREE.ConeGeometry(.24, .3, 3), mat('#3f6fb0'), 0, 1.26, .3); b.rotation.x = Math.PI; b.scale.z = .3; part(body, new THREE.TorusGeometry(.25, .045, 6, 16), mat('#3f6fb0'), 0, 1.38, .02).rotation.x = Math.PI / 2; }
      if (ACC2[acc]) ACC2[acc](body, pal, u); note();
    }
    src('acc');
    const ft = accs.map(a => LEG2[a]).find(Boolean), armF = accs.map(a => ARM2[a]).find(Boolean), heldF = accs.map(a => HELD2[a]).find(Boolean);
    const legs = [], boot = ft && ft.boot ? (ft.boot === 'hat' ? mat(pal.hat) : colOf(ft.boot)) : mat(b2.boot || (style === 'wader' ? '#4a6a4a' : style === 'raincoat' ? '#e8604c' : '#e0b040'));
    for (const s of [-1, 1]) { const l = new THREE.Group(); l.position.set(s * .18, .52, 0); body.add(l);
      part(l, new THREE.CylinderGeometry(.15, .15, .36, 10), b2.leg ? colOf(b2.leg) : style === 'dress' ? sk : style === 'wader' ? boot : ov, 0, -.18, 0); if (b2.cuff) cyl(l, .17, .175, .15, colOf(b2.cuff), 0, -.06, 0, 0, 10); const bt = part(l, new THREE.SphereGeometry(.19, 12, 8), boot, 0, -.4, .05); bt.scale.set(.95, .65, 1.35);
      src('base'); if (ft) { ft.make(l, pal, s); src('acc'); } legs.push(l); }
    const arms = [], sleeve = b2.sleeve ? colOf(b2.sleeve) : style === 'raincoat' || style === 'dress' ? ov : sh;
    for (const s of [-1, 1]) { const a = new THREE.Group(); a.position.set(s * .37, 1.24, 0); body.add(a);
      part(a, new THREE.CapsuleGeometry(.105, .28, 4, 10), b2.short ? sk : sleeve, 0, -.2, 0); if (b2.short) cyl(a, .12, .135, .2, sleeve, 0, -.08, 0, 0, 10);
      src('base'); const glove = !!(armF && armF(a, pal, s)); src('acc'); if (!glove) { part(a, new THREE.SphereGeometry(.125, 10, 8), sk, 0, -.46, 0); src('base'); } arms.push(a); }
    if (heldF) { const hold = new THREE.Group(); arms[0].add(hold); heldF(hold, pal); u.hold = hold; src('acc'); }
    const head = new THREE.Group(); head.position.y = 1.84; body.add(head);
    const eyes = buildHead(head, pal, []); src('base'); buildHead2(head, pal, accs); src('acc');
    const hat = buildHat(head, pal, u); note(); src('hat');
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
    if (!raw) { g.updateMatrixWorld(true); const moving = [head, eyes, rod, net, ...legs, ...arms, ...u.sways, ...u.keys, ...u.bobs, ...u.spins]; if (u.hold) moving.push(u.hold); const stops = new Set(moving); for (const r of [body, ...moving]) if (r !== rod && r !== net) fuse(r, stops); }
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
    } else if (pose.pose === 'kn' || pose.pose === 'cu' || pose.pose === 'cut') {   // both hands busy in front: a hand line, cupped hands or the ice auger (arms set below)
    } else {
      u.arms[0].rotation.set(-sw * .8, 0, 0); u.arms[1].rotation.set(sw * .8, 0, 0);
    }
    /* What a family member is doing (the one shared world; a short flag in their position state, so only these known words
       are ever acted on): 'fly' = flicking a fly rod back and forth, 'jig' = little lifts of the rod over an ice hole,
       'cut' = turning the ice auger, 'kn' = kneeling with a hand line, 'cu' = kneeling with cupped hands. u.low eases
       the kneel in and out; nothing here runs for a plain pose once it has eased back. */
    { const pp = pose.pose, kneel = pp === 'kn' || pp === 'cu', tn = performance.now() / 1000; u.low = (u.low || 0) + ((kneel ? 1 : 0) - (u.low || 0)) * Math.min(1, dt * 5);
      if (u.low > .01 || u.lowOn) { const k = u.low < .01 ? 0 : u.low; u.lowOn = k > 0; u.body.position.y -= .4 * k; u.body.rotation.x = .42 * k; u.legs[0].rotation.x = u.legs[0].rotation.x * (1 - k) + 1.25 * k; u.legs[1].rotation.x = u.legs[1].rotation.x * (1 - k) + 1.25 * k; }
      if (pp === 'kn') { const bob = Math.sin(tn * 2.2) * .06; u.rod.visible = false; u.arms[0].rotation.set(-1.15 + bob, 0, .22); u.arms[1].rotation.set(-1.05 - bob, 0, -.22); }
      else if (pp === 'cu') { u.rod.visible = false; u.arms[0].rotation.set(-.95, 0, .42 + Math.sin(tn * 1.3) * .05); u.arms[1].rotation.set(-.95, 0, -.42 - Math.sin(tn * 1.3) * .05); }
      else if (pp === 'cut') { const a = tn * 9; u.rod.visible = false; u.arms[0].rotation.set(-1.25 + Math.sin(a) * .22, 0, .3); u.arms[1].rotation.set(-1.25 - Math.sin(a) * .22, 0, -.3); u.body.position.y += Math.abs(Math.sin(a * .5)) * .03; }
      else if (pp === 'fly') { const q = Math.sin(tn * 5.2); u.rod.visible = true; u.net.visible = false; u.arms[1].rotation.set(-1.75 + q * .95, 0, 0); u.arms[0].rotation.set(-.5, 0, .2); }
      else if (pp === 'jig' && pose.fishing && !pose.reel) { const q = Math.max(0, Math.sin(tn * 2.6)); u.arms[1].rotation.set(-.8 - q * q * .4, 0, 0); } }
    u.blink -= dt; if (u.blink < 0) u.blink = 2 + Math.random() * 4; u.eyes.scale.y = u.blink < .13 ? .1 : 1;
    const now = performance.now();
    for (let i = 0; i < u.sways.length; i++) u.sways[i].rotation.z = Math.sin(now / 900 + g.id + i * 1.7) * .07 - sp * .12;
    for (const k of u.keys) k.rotation.z += dt * (.5 + sp * 5);
    for (let i = 0; i < u.bobs.length; i++) { const b = u.bobs[i]; b.position.y = b.userData.y0 + Math.sin(now / 700 + g.id + i * 2.1) * .05; b.rotation.y = Math.sin(now / 1900 + g.id + i) * .25; }
    for (const q of u.spins) q.rotation.y += dt * (q.userData.spin || 1);
    if (u.hold) u.hold.visible = !pose.fishing && !u.net.visible && !pose.show;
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

  window.NNActors = { WEAR, FUSE, SPOTS, spotOf: id => (accRow(id) || {}).spot || null, accIds, worn, dress, normLook, clashes, sets, fullSets, avatar, animate, setRodLook, paletteFor, npc, animateNPC, label, bubble, speech, hash, free, freeLabel, freeAll };
})();
