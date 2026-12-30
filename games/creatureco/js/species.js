'use strict';
/* ============ Species: every resident the zoo can keep ============
   CC.SPECIES[id] and CC.SPECIES_ORDER (see docs/API.md "Species").
   `model` holds parameters only models.js reads: plan (body layout), palette and features.
   v4: `nocturnal: true` = asleep by day, awake at night (new species plus the four ghost creatures of the first 70 only).
   v3 fields: `habitat` ('tank' | 'aviary' | null: the special exhibit it must live in) and `etheme` (the themed exhibit a
   creature likes best: volcano, lagoon, garden, storm, glacier, crystal, grove).
   Palette keys: b body, u belly, h head, a accent, d dark (feet, nose), m mane/extra, g glow. */
(function () {
  const SP = CC.SPECIES = {};

  /* Shared defaults so each entry only lists what makes it special. */
  const DEF = {
    ctype: null, habitat: null, etheme: null, research: null, fame: 0, legendary: false, buyable: true,
    foliage: [], foliageWant: .1, rocksWant: .05, swim: false, needsWater: false,
    danger: 0, strength: 5, enemies: [], predatorOf: [], nocturnal: false, evolve: null,
  };
  function add(o) {
    const s = Object.assign({}, DEF, o);
    s.breed = Object.assign({ kind: 'live', every: 20, litter: [1, 1], incubate: 0 }, o.breed || {});
    SP[s.id] = s;
  }
  const HERBIVORES = ['zebra', 'giraffe', 'redpanda', 'penguin', 'parasaur', 'pachy', 'sproutle', 'puddlewig', 'zapkit', 'pebblit', 'frostnip', 'puffwing',
    'meerkat', 'kangaroo', 'camel', 'flamingo', 'compy', 'gallimimus', 'turniptoe', 'rubblet',
    'capybara', 'ibex', 'fennec', 'protoceratops', 'iguanodon', 'drizzlekid', 'reedling', 'rimefawn'];

  /* ---------------- real animals ---------------- */
  add({ id: 'lion', name: 'Lion', theme: 'animal', desc: 'The king of the savanna naps 20 hours a day and roars the rest.',
    price: 6000, size: 1.35, space: 12, group: [2, 6],
    terrain: { savanna: .6, dirt: .2, sand: .1, grass: .1 }, foliage: ['savanna'], foliageWant: .12, rocksWant: .08,
    diet: 'meat', foodCost: 30, danger: 2, strength: 14, enemies: ['tiger', 'grizzly'], predatorOf: ['zebra', 'giraffe', 'redpanda', 'penguin'],
    lifespan: 420, adultAge: 25, breed: { kind: 'live', every: 22, litter: [1, 3] }, appeal: 8, call: 'roar',
    model: { plan: 'quad', c: { b: '#d9a24a', u: '#ecc888', h: '#d9a24a', d: '#3a2416', m: '#8a4a1c', a: '#8a4a1c' },
      body: [.34, .34, .78], legH: .3, legW: .1, neck: [.12, 35, .16], head: [.26, .24, .26], snout: [.15, .11, .12], eye: 'fierce', ears: 'round',
      tail: { len: .5, w: .035, droop: .7, tuft: 'm' }, feat: { mane: { c: 'm', s: 1 }, teeth: 1 } } });

  add({ id: 'zebra', name: 'Zebra', theme: 'animal', desc: 'No two zebras share the same stripes. Guests try to count them anyway.',
    price: 2000, size: 1.35, space: 8, group: [3, 8],
    terrain: { savanna: .6, grass: .25, dirt: .15 }, foliage: ['savanna'], foliageWant: .1,
    diet: 'plants', foodCost: 14, danger: 0, strength: 6,
    lifespan: 380, adultAge: 20, breed: { kind: 'live', every: 18, litter: [1, 1] }, appeal: 5, call: 'honk',
    model: { plan: 'quad', c: { b: '#f2efe6', u: '#f2efe6', h: '#f2efe6', d: '#1c1c1c', a: '#1c1c1c', m: '#1c1c1c' },
      body: [.3, .32, .78], legH: .42, legW: .08, neck: [.3, 55, .14], head: [.15, .17, .32], snout: [.12, .12, .12], eye: 'calm', ears: 'pointy',
      tail: { len: .4, w: .03, droop: 1.1, tuft: 'd' }, stripes: { c: 'a', f: 34, thr: .25 }, feat: { brushMane: 1, hooves: 1 } } });

  add({ id: 'giraffe', name: 'Giraffe', theme: 'animal', desc: 'The tallest animal around, with a tongue long enough to clean its own ears.',
    price: 5000, size: 2.4, space: 14, group: [2, 5],
    terrain: { savanna: .6, grass: .2, dirt: .2 }, foliage: ['savanna'], foliageWant: .2,
    diet: 'plants', foodCost: 22, danger: 0, strength: 8,
    lifespan: 450, adultAge: 30, breed: { kind: 'live', every: 26, litter: [1, 1] }, appeal: 7, call: 'grunt',
    model: { plan: 'quad', c: { b: '#e6b45a', u: '#f2dca4', h: '#e6b45a', d: '#3a2a1a', a: '#8a4f22', m: '#8a4f22' },
      body: [.3, .34, .66], legH: .7, legW: .07, frontLift: .12, neck: [.95, 72, .11], head: [.14, .15, .3], snout: [.12, .11, .1], eye: 'calm', ears: 'pointy',
      tail: { len: .45, w: .025, droop: 1.2, tuft: 'd' }, patches: { c: 'a', f: 11 }, feat: { ossicones: 1, brushMane: 1, hooves: 1 } } });

  add({ id: 'elephant', name: 'Elephant', theme: 'animal', desc: 'A gentle giant who never forgets a face, or a peanut.',
    price: 12000, fame: 1, size: 2.3, space: 30, group: [2, 6],
    terrain: { savanna: .5, dirt: .25, grass: .1, water: .15 }, foliage: ['savanna'], foliageWant: .12, swim: true, needsWater: true,
    diet: 'plants', foodCost: 60, danger: 1, strength: 32,
    lifespan: 700, adultAge: 40, breed: { kind: 'live', every: 30, litter: [1, 1] }, appeal: 10, call: 'trumpet',
    model: { plan: 'quad', c: { b: '#9a9590', u: '#8a8580', h: '#9a9590', d: '#6a655f', a: '#f4eedc', m: '#8a8580' },
      body: [.55, .58, .82], legH: .38, legW: .19, legShape: 'cyl', neck: [.05, 10, .3], head: [.38, .4, .34], eye: 'calm', eyeSize: .7, ears: 'none',
      tail: { len: .32, w: .03, droop: 1.3, tuft: 'd' }, feat: { trunk: 1, tusks: 1, bigEars: 1, toenails: 1 } } });

  add({ id: 'gorilla', name: 'Gorilla', theme: 'animal', desc: 'Strong enough to lift a car, gentle enough to babysit a beetle.',
    price: 8000, size: 1.1, space: 10, group: [2, 6],
    terrain: { grass: .7, dirt: .2, mud: .1 }, foliage: ['jungle'], foliageWant: .25,
    diet: 'plants', foodCost: 25, danger: 1, strength: 18,
    lifespan: 500, adultAge: 30, breed: { kind: 'live', every: 28, litter: [1, 1] }, appeal: 8, call: 'grunt',
    model: { plan: 'quad', knuckle: 1, c: { b: '#2e2b2a', u: '#4a4440', h: '#2e2b2a', d: '#1c1a1a', a: '#8a8580', m: '#2e2b2a', f: '#5a524c' },
      body: [.5, .52, .52], legH: .22, legW: .14, frontLegH: .5, frontLegW: .17, frontLift: .3, neck: [.02, 20, .25], head: [.3, .3, .28], snout: [.2, .14, .1],
      eye: 'calm', ears: 'small', tail: null, feat: { brow: 1, silverback: 1, face: 1 } } });

  add({ id: 'grizzly', name: 'Grizzly bear', theme: 'animal', desc: 'A hungry heavyweight that loves salmon, berries and a long winter nap.',
    price: 4500, size: 1.4, space: 12, group: [1, 3],
    terrain: { grass: .5, dirt: .2, rock: .2, water: .1 }, foliage: ['alpine', 'meadow'], foliageWant: .15, rocksWant: .1, swim: true, needsWater: true,
    diet: 'fish', foodCost: 35, danger: 2, strength: 18, enemies: ['lion', 'tiger'], predatorOf: ['penguin', 'redpanda'],
    lifespan: 450, adultAge: 25, breed: { kind: 'live', every: 26, litter: [1, 2] }, appeal: 7, call: 'growl',
    model: { plan: 'quad', c: { b: '#6b4426', u: '#5a3820', h: '#6b4426', d: '#2a1a10', a: '#a07850', m: '#7d5230' },
      body: [.46, .46, .8], legH: .26, legW: .15, neck: [.08, 15, .26], head: [.3, .26, .28], snout: [.15, .12, .16], eye: 'fierce', ears: 'round',
      tail: { len: .08, w: .06, droop: .8 }, feat: { hump: 1, teeth: 1, claws: 1 } } });

  add({ id: 'penguin', name: 'Penguin', theme: 'animal', desc: 'Dressed for dinner at all times, and very proud of its belly slides.',
    price: 1200, size: .6, space: 4, group: [4, 12],
    terrain: { snow: .5, rock: .15, water: .35 }, foliage: ['tundra'], foliageWant: .05, rocksWant: .1, swim: true, needsWater: true,
    diet: 'fish', foodCost: 8, danger: 0, strength: 2,
    lifespan: 320, adultAge: 15, breed: { kind: 'egg', every: 16, litter: [1, 2], incubate: 8 }, appeal: 6, call: 'honk',
    model: { plan: 'waddle', c: { b: '#1e2330', u: '#f4f2ec', h: '#1e2330', d: '#e89a2a', a: '#f4c430', m: '#1e2330' },
      body: [.42, .62, .36], head: [.3, .28, .3], eye: 'cute', eyeSize: .9, feat: { beak: 'd', cheek: 'a' } } });

  add({ id: 'tiger', name: 'Tiger', theme: 'animal', desc: 'The biggest cat of all, and a surprisingly strong swimmer.',
    price: 9000, fame: 1, size: 1.55, space: 12, group: [1, 2],
    terrain: { grass: .5, dirt: .2, mud: .1, water: .2 }, foliage: ['jungle'], foliageWant: .2, swim: true, needsWater: true,
    diet: 'meat', foodCost: 35, danger: 2, strength: 16, enemies: ['lion', 'grizzly'], predatorOf: ['zebra', 'giraffe', 'redpanda', 'penguin'],
    lifespan: 420, adultAge: 25, breed: { kind: 'live', every: 24, litter: [1, 3] }, appeal: 9, call: 'roar',
    model: { plan: 'quad', c: { b: '#e8862a', u: '#f6efe2', h: '#e8862a', d: '#2a1a14', a: '#1e1612', m: '#f6efe2' },
      body: [.32, .32, .86], legH: .3, legW: .1, neck: [.1, 30, .16], head: [.27, .24, .26], snout: [.15, .11, .12], eye: 'fierce', ears: 'round',
      tail: { len: .6, w: .04, droop: .6, tuft: 'a' }, stripes: { c: 'a', f: 40, thr: .45 }, feat: { teeth: 1, cheeks: 'm' } } });

  add({ id: 'hippo', name: 'Hippo', theme: 'animal', desc: 'Spends all day in the river and is much grumpier than it looks.',
    price: 7000, size: 1.9, space: 16, group: [2, 6],
    terrain: { water: .5, mud: .3, grass: .2 }, foliage: ['swamp'], foliageWant: .08, swim: true, needsWater: true,
    diet: 'plants', foodCost: 40, danger: 2, strength: 24,
    lifespan: 520, adultAge: 30, breed: { kind: 'live', every: 26, litter: [1, 1] }, appeal: 7, call: 'bellow',
    model: { plan: 'quad', c: { b: '#8a7a8c', u: '#c49a9a', h: '#8a7a8c', d: '#4a3e4c', a: '#f4eedc', m: '#c49a9a' },
      body: [.56, .48, .92], legH: .17, legW: .16, legShape: 'cyl', neck: [.05, 5, .32], head: [.36, .28, .3], snout: [.4, .26, .26], eye: 'calm', eyeSize: .7, ears: 'small',
      tail: { len: .1, w: .04, droop: 1.1 }, feat: { hippoTeeth: 1, nostrils: 1, topEyes: 1 } } });

  add({ id: 'redpanda', name: 'Red panda', theme: 'animal', desc: 'A fluffy bamboo muncher with a tail like a striped scarf.',
    price: 500, size: .7, space: 4, group: [1, 3],
    terrain: { grass: .6, dirt: .2, rock: .2 }, foliage: ['jungle', 'alpine'], foliageWant: .25, rocksWant: .1,
    diet: 'bamboo', foodCost: 5, danger: 0, strength: 2,
    lifespan: 340, adultAge: 15, breed: { kind: 'live', every: 14, litter: [1, 2] }, appeal: 7, call: 'squeak',
    model: { plan: 'quad', c: { b: '#c4541e', u: '#2a1a14', h: '#d0642a', d: '#2a1a14', a: '#f6efe2', m: '#8a3a18' },
      body: [.3, .26, .5], legH: .16, legW: .09, neck: [.05, 25, .18], head: [.3, .26, .24], snout: [.1, .08, .08], eye: 'cute', ears: 'pointy',
      tail: { len: .55, w: .1, droop: .3, rings: 1 }, feat: { mask: 1 } } });


  /* ---- more real animals (v3). `habitat: 'tank' | 'aviary'` = needs that kind of special exhibit. ---- */
  add({ id: 'meerkat', name: 'Meerkat', theme: 'animal', desc: 'One always stands guard while the rest dig. Nobody knows who picks the guard.',
    price: 400, size: .55, space: 3, group: [3, 10],
    terrain: { sand: .5, dirt: .3, savanna: .2 }, foliage: ['desert', 'savanna'], foliageWant: .06, rocksWant: .1,
    diet: 'insects', foodCost: 4, danger: 0, strength: 1,
    lifespan: 300, adultAge: 12, breed: { kind: 'live', every: 14, litter: [1, 3] }, appeal: 5, call: 'squeak',
    model: { plan: 'quad', c: { b: '#c8a06a', u: '#ead8b0', h: '#d0aa74', d: '#2a1c14', a: '#8a6a44', m: '#8a6a44' },
      body: [.2, .2, .5], legH: .12, legW: .06, neck: [.1, 55, .11], head: [.2, .18, .2], snout: [.09, .07, .1], eye: 'calm', eyeSize: 1.2, ears: 'small', earC: 'd',
      tail: { len: .42, w: .04, droop: .25, tuft: 'd' }, stripes: { c: 'a', f: 44, thr: .55, bodyOnly: 1 }, feat: { eyePatch: 'd' } } });

  add({ id: 'kangaroo', name: 'Kangaroo', theme: 'animal', desc: 'Hops faster than you can run, and keeps its baby in a built-in pocket.',
    price: 2500, size: 1.3, space: 8, group: [3, 8],
    terrain: { savanna: .5, dirt: .3, grass: .2 }, foliage: ['savanna'], foliageWant: .1,
    diet: 'plants', foodCost: 12, danger: 0, strength: 6,
    lifespan: 360, adultAge: 18, breed: { kind: 'live', every: 18, litter: [1, 1] }, appeal: 6, call: 'grunt',
    model: { plan: 'biped', hop: 1, c: { b: '#b8794a', u: '#ecd4b0', h: '#b8794a', d: '#2a1a12', a: '#5a3a26', m: '#8a5632' },
      body: [.32, .4, .58], legH: .36, legW: .12, neck: [.2, 58, .13], head: [.17, .17, .26], snout: [.11, .1, .1], arms: .2, eye: 'calm', ears: 'tall',
      tail: { len: .95, w: .15, droop: .3 }, feat: { pouch: 1 } } });

  add({ id: 'camel', name: 'Camel', theme: 'animal', desc: 'Can go a week without a drink, then gulp down a bathtub of water in ten minutes.',
    price: 3000, size: 1.9, space: 10, group: [2, 6],
    terrain: { sand: .7, dirt: .2, rock: .1 }, foliage: ['desert'], foliageWant: .06,
    diet: 'plants', foodCost: 16, danger: 0, strength: 8,
    lifespan: 480, adultAge: 25, breed: { kind: 'live', every: 24, litter: [1, 1] }, appeal: 5, call: 'bellow',
    model: { plan: 'quad', c: { b: '#c89a5a', u: '#b08448', h: '#d0a466', d: '#3a2a1a', a: '#8a6436', m: '#8a6436' },
      body: [.34, .38, .78], legH: .5, legW: .08, neck: [.5, 62, .13], head: [.15, .16, .28], snout: [.13, .12, .1], eye: 'calm', ears: 'small',
      tail: { len: .35, w: .03, droop: 1.2, tuft: 'm' }, feat: { humps: 2, hooves: 1 } } });

  add({ id: 'flamingo', name: 'Flamingo', theme: 'animal', desc: 'Pink from all the shrimp it eats, and happy to nap standing on one leg.',
    price: 900, size: 1.1, space: 4, group: [4, 12],
    terrain: { water: .4, sand: .3, mud: .3 }, foliage: ['swamp'], foliageWant: .08, swim: true, needsWater: true,
    diet: 'fish', foodCost: 6, danger: 0, strength: 1,
    lifespan: 400, adultAge: 15, breed: { kind: 'egg', every: 16, litter: [1, 1], incubate: 8 }, appeal: 6, call: 'honk',
    model: { plan: 'bird', c: { b: '#f48aa8', u: '#f8b4c6', h: '#f48aa8', d: '#e0688a', a: '#f6e6dc', m: '#ee6e94' },
      body: [.3, .3, .46], legH: .72, neck: [.56, 76, .07], head: [.14, .14, .17], eye: 'calm', wing: .3, feat: { bentBeak: 1 } } });

  add({ id: 'crocodile', name: 'Crocodile', theme: 'animal', desc: 'Has looked exactly like this since the dinosaurs, and sees no reason to change.',
    price: 4500, fame: 1, size: 2.6, space: 12, group: [1, 4],
    terrain: { water: .45, mud: .35, sand: .2 }, foliage: ['swamp'], foliageWant: .1, swim: true, needsWater: true,
    diet: 'meat', foodCost: 28, danger: 2, strength: 16, enemies: ['hippo'], predatorOf: ['flamingo', 'penguin', 'meerkat', 'redpanda', 'zebra', 'kangaroo'],
    lifespan: 600, adultAge: 28, breed: { kind: 'egg', every: 24, litter: [1, 3], incubate: 12 }, appeal: 8, call: 'hiss',
    model: { plan: 'quad', c: { b: '#56683a', u: '#d0c890', h: '#56683a', d: '#22281a', a: '#3c4a28', m: '#3c4a28' },
      body: [.4, .22, .9], legH: .09, legW: .1, splay: 1, neck: [.04, 0, .2], head: [.24, .15, .5], snout: null, eye: 'fierce', ears: 'none',
      tail: { len: .9, w: .18, droop: .05 }, patches: { c: 'a', f: 15 }, feat: { crocJaw: 1, teeth: 2, topEyes: 1, backRidge: 1 } } });

  add({ id: 'panda', name: 'Giant panda', theme: 'animal', desc: 'Eats bamboo for twelve hours a day and tumbles about for the other twelve.',
    price: 11000, fame: 2, size: 1.3, space: 10, group: [1, 2],
    terrain: { grass: .6, rock: .2, dirt: .2 }, foliage: ['jungle', 'alpine'], foliageWant: .28, rocksWant: .08,
    diet: 'bamboo', foodCost: 30, danger: 1, strength: 12,
    lifespan: 460, adultAge: 28, breed: { kind: 'live', every: 34, litter: [1, 1] }, appeal: 10, call: 'grunt',
    model: { plan: 'quad', legC: 'd', earC: 'd', c: { b: '#f4f2ea', u: '#f4f2ea', h: '#f4f2ea', d: '#1e1c1c', a: '#1e1c1c', m: '#1e1c1c' },
      body: [.48, .48, .68], legH: .2, legW: .15, neck: [.04, 20, .26], head: [.36, .32, .28], snout: [.13, .1, .1], eye: 'cute', eyeSize: .75, ears: 'round',
      tail: { len: .06, w: .07, droop: .8 }, feat: { eyePatch: 'd', band: 'd' } } });

  add({ id: 'polarbear', name: 'Polar bear', theme: 'animal', desc: 'The biggest bear on Earth. Its fur looks white but is really see-through.',
    price: 7500, fame: 1, size: 1.7, space: 14, group: [1, 3],
    terrain: { snow: .55, rock: .15, water: .3 }, foliage: ['tundra'], foliageWant: .04, rocksWant: .1, swim: true, needsWater: true,
    diet: 'fish', foodCost: 38, danger: 2, strength: 20, enemies: ['grizzly', 'lion', 'tiger'], predatorOf: ['penguin'],
    lifespan: 440, adultAge: 25, breed: { kind: 'live', every: 28, litter: [1, 2] }, appeal: 9, call: 'growl',
    model: { plan: 'quad', c: { b: '#f2f0e4', u: '#e4e0d0', h: '#f2f0e4', d: '#1e1a18', a: '#d8d2c0', m: '#e4e0d0' },
      body: [.44, .44, .88], legH: .28, legW: .15, neck: [.2, 18, .24], head: [.24, .22, .3], snout: [.14, .11, .17], snoutC: 'b', eye: 'calm', ears: 'small',
      tail: { len: .07, w: .06, droop: .8 }, feat: { teeth: 1, claws: 1 } } });

  add({ id: 'rhino', name: 'Rhinoceros', theme: 'animal', desc: 'Two tons of armor with terrible eyesight. It charges first and squints later.',
    price: 9000, fame: 2, size: 2.2, space: 20, group: [1, 4],
    terrain: { savanna: .55, dirt: .25, mud: .2 }, foliage: ['savanna'], foliageWant: .1,
    diet: 'plants', foodCost: 45, danger: 2, strength: 30,
    lifespan: 560, adultAge: 32, breed: { kind: 'live', every: 30, litter: [1, 1] }, appeal: 8, call: 'grunt',
    model: { plan: 'quad', c: { b: '#8c8a80', u: '#7c7a70', h: '#8c8a80', d: '#4c4a44', a: '#e8e0c8', m: '#e8e0c8' },
      body: [.52, .5, .9], legH: .24, legW: .17, legShape: 'cyl', frontLift: -.04, neck: [.08, -5, .3], head: [.28, .28, .4], snout: [.24, .2, .16], snoutC: 'b', eye: 'calm', eyeSize: .7, ears: 'pointy',
      tail: { len: .3, w: .03, droop: 1.2, tuft: 'd' }, feat: { horns: 'rhino', hump: 1, toenails: 1 } } });

  add({ id: 'macaw', name: 'Scarlet macaw', theme: 'animal', habitat: 'aviary', desc: 'A rainbow with a beak. It can crack a nut, and it will repeat anything it hears.',
    price: 1800, research: 'exhibit_aviary', size: .6, space: 3, group: [2, 8],
    terrain: { grass: .7, dirt: .2, mud: .1 }, foliage: ['jungle'], foliageWant: .3,
    diet: 'plants', foodCost: 5, danger: 0, strength: 1,
    lifespan: 600, adultAge: 14, breed: { kind: 'egg', every: 18, litter: [1, 2], incubate: 8 }, appeal: 7, call: 'screech',
    model: { plan: 'bird', c: { b: '#d8281e', u: '#e03c28', h: '#d8281e', d: '#3a3430', a: '#f4c81e', m: '#1e5ac8', f: '#f0e6d0' },
      body: [.3, .38, .34], legH: .07, head: [.27, .27, .26], eye: 'calm', eyeSize: 1.2, wing: .36, feat: { hookBeak: 1, longTail: 2, cheek: 'f' } } });

  add({ id: 'dolphin', name: 'Dolphin', theme: 'animal', habitat: 'tank', desc: 'Clever, chatty and always smiling. It sleeps with one eye open.',
    price: 9500, research: 'exhibit_tank', size: 1.9, space: 12, group: [2, 6],
    terrain: { water: .9, sand: .1 }, foliageWant: 0, rocksWant: 0, swim: true, needsWater: true,
    diet: 'fish', foodCost: 30, danger: 0, strength: 6,
    lifespan: 500, adultAge: 22, breed: { kind: 'live', every: 26, litter: [1, 1] }, appeal: 9, call: 'chirp',
    model: { plan: 'fish', fluke: 'h', c: { b: '#6a8aa6', u: '#e8eef2', h: '#6a8aa6', d: '#3a5068', a: '#3a5068', m: '#587896' },
      body: [.42, .44, 1.2], head: [.36, .36, .4], snout: [.14, .11, .3], eye: 'calm', dorsal: .6, tailLen: .5, feat: { smile: 1 } } });

  /* ---- more real animals (v4): coast, cliffs, marsh and night shift. `nocturnal: true` = asleep by day, awake at night. ---- */
  add({ id: 'capybara', name: 'Capybara', theme: 'animal', desc: 'The biggest rodent in the world, and the calmest. Everybody wants to sit next to it.',
    price: 1100, size: 1.0, space: 6, group: [3, 8],
    terrain: { grass: .4, mud: .3, water: .3 }, foliage: ['swamp'], foliageWant: .12, swim: true, needsWater: true,
    diet: 'plants', foodCost: 8, danger: 0, strength: 3,
    lifespan: 340, adultAge: 14, breed: { kind: 'live', every: 16, litter: [1, 3] }, appeal: 6, call: 'squeak',
    model: { plan: 'quad', c: { b: '#a87a4a', u: '#c8a070', h: '#a87a4a', d: '#3a2618', a: '#8a6038', m: '#8a6038' },
      body: [.42, .4, .7], legH: .16, legW: .1, neck: [.06, 15, .26], head: [.26, .26, .3], snout: [.2, .18, .16], snoutC: 'b', eye: 'calm', eyeSize: .9, ears: 'small',
      tail: null, feat: { nostrils: 1 } } });

  add({ id: 'fennec', name: 'Fennec fox', theme: 'animal', desc: 'A pocket-sized desert fox with ears like satellite dishes. It can hear a beetle walking under the sand.',
    price: 1300, size: .6, space: 4, group: [2, 5],
    terrain: { sand: .7, dirt: .2, rock: .1 }, foliage: ['desert'], foliageWant: .06, rocksWant: .08, nocturnal: true,
    diet: 'insects', foodCost: 5, danger: 0, strength: 1,
    lifespan: 300, adultAge: 12, breed: { kind: 'live', every: 16, litter: [1, 3] }, appeal: 7, call: 'squeak',
    model: { plan: 'quad', c: { b: '#ecd4a0', u: '#fbf2dc', h: '#ecd4a0', d: '#2a1c14', a: '#f6c8b0', m: '#d8b47a' },
      body: [.24, .22, .46], legH: .16, legW: .07, neck: [.05, 30, .14], head: [.26, .22, .22], snout: [.1, .07, .1], eye: 'cute', ears: 'huge',
      tail: { len: .4, w: .09, droop: .3, tuft: 'd' }, feat: {} } });

  add({ id: 'ibex', name: 'Alpine ibex', theme: 'animal', desc: 'Climbs cliffs that would scare a spider, on hooves no bigger than teacups.',
    price: 1600, size: 1.3, space: 8, group: [3, 8],
    terrain: { rock: .5, grass: .3, snow: .2 }, foliage: ['alpine'], foliageWant: .08, rocksWant: .15,
    diet: 'plants', foodCost: 10, danger: 0, strength: 8,
    lifespan: 360, adultAge: 18, breed: { kind: 'live', every: 18, litter: [1, 1] }, appeal: 5, call: 'grunt',
    model: { plan: 'quad', c: { b: '#a88a62', u: '#e0d0b0', h: '#a88a62', d: '#2a2018', a: '#5a4630', m: '#6a5a48' },
      body: [.32, .34, .7], legH: .34, legW: .08, neck: [.16, 50, .14], head: [.16, .17, .26], snout: [.11, .1, .1], eye: 'calm', ears: 'small',
      tail: { len: .12, w: .04, droop: -.4 }, hornK: 1.1, feat: { horns: 'ibex', beard: 1, hooves: 1 } } });

  add({ id: 'crab', name: 'Red rock crab', theme: 'animal', desc: 'Walks sideways, waves hello with its claws and wears its skeleton on the outside.',
    price: 300, size: .5, space: 2, group: [4, 12],
    terrain: { sand: .5, rock: .25, water: .25 }, foliageWant: 0, rocksWant: .12, swim: true, needsWater: true,
    diet: 'fish', foodCost: 3, danger: 0, strength: 1,
    lifespan: 260, adultAge: 10, breed: { kind: 'egg', every: 12, litter: [2, 4], incubate: 6 }, appeal: 4, call: 'chirp',
    model: { plan: 'quad', c: { b: '#d8442a', u: '#f4c8a0', h: '#d8442a', d: '#2a1410', a: '#f47a3a', m: '#f4eedc' },
      body: [.66, .26, .44], legH: .12, legW: .06, splay: 1, neck: [.0, 0, .1], head: null, eye: 'cute', ears: 'none',
      tail: null, feat: { eyeStalks: 1, pincers: 1 } } });

  add({ id: 'seaotter', name: 'Sea otter', theme: 'animal', desc: 'Floats on its back, cracks clams on its tummy and holds hands while it sleeps so nobody drifts away.',
    price: 3200, fame: 1, size: 1.1, space: 6, group: [2, 6],
    terrain: { water: .6, rock: .2, sand: .2 }, foliage: ['swamp'], foliageWant: .04, rocksWant: .1, swim: true, needsWater: true,
    diet: 'fish', foodCost: 12, danger: 0, strength: 3,
    lifespan: 320, adultAge: 14, breed: { kind: 'live', every: 20, litter: [1, 1] }, appeal: 8, call: 'squeak',
    model: { plan: 'quad', c: { b: '#6a4a32', u: '#8a6a4a', h: '#d8c4a0', d: '#2a1a12', a: '#f4eedc', m: '#f4eedc' },
      body: [.3, .26, .74], legH: .1, legW: .09, neck: [.08, 35, .2], head: [.26, .23, .24], snout: [.14, .1, .08], eye: 'cute', eyeSize: .8, ears: 'small',
      tail: { len: .5, w: .14, droop: .15 }, feat: { whiskers: 1 } } });

  add({ id: 'anaconda', name: 'Green anaconda', theme: 'animal', desc: 'The heaviest snake alive. It spends the day soaking in the swamp like a very long bath toy.',
    price: 3800, fame: 1, size: 2.8, space: 10, group: [1, 3],
    terrain: { water: .4, mud: .4, grass: .2 }, foliage: ['swamp', 'jungle'], foliageWant: .15, swim: true, needsWater: true,
    diet: 'meat', foodCost: 18, danger: 2, strength: 10, enemies: ['crocodile'], predatorOf: ['capybara', 'flamingo', 'meerkat', 'redpanda', 'penguin', 'crab', 'fennec'],
    lifespan: 420, adultAge: 20, breed: { kind: 'live', every: 24, litter: [1, 3] }, appeal: 7, call: 'hiss',
    model: { plan: 'serpent', noTailFin: 1, c: { b: '#5a6a32', u: '#d8c878', h: '#5a6a32', d: '#1e2412', a: '#2a3018', m: '#2a3018' },
      segs: 6, r: .13, head: [.2, .14, .28], eye: 'fierce', patches: { c: 'a', f: 14 }, feat: {} } });

  add({ id: 'snowleopard', name: 'Snow leopard', theme: 'animal', desc: 'The ghost of the mountains. It uses its huge fluffy tail as a scarf.',
    price: 8500, fame: 2, size: 1.4, space: 12, group: [1, 2],
    terrain: { rock: .45, snow: .4, grass: .15 }, foliage: ['alpine', 'tundra'], foliageWant: .08, rocksWant: .15,
    diet: 'meat', foodCost: 30, danger: 2, strength: 14, enemies: ['lion', 'tiger'], predatorOf: ['ibex', 'penguin', 'redpanda', 'meerkat', 'capybara', 'fennec'],
    lifespan: 400, adultAge: 24, breed: { kind: 'live', every: 26, litter: [1, 2] }, appeal: 9, call: 'growl',
    model: { plan: 'quad', c: { b: '#d8d4c8', u: '#f4f2ea', h: '#d8d4c8', d: '#2a2622', a: '#4a4640', m: '#4a4640' },
      body: [.32, .32, .82], legH: .26, legW: .11, neck: [.08, 28, .17], head: [.26, .23, .25], snout: [.14, .1, .1], eye: 'fierce', ears: 'round',
      tail: { len: .85, w: .1, droop: .4, rings: 1 }, patches: { c: 'a', f: 12 }, feat: { teeth: 1 } } });

  add({ id: 'clownfish', name: 'Clownfish', theme: 'animal', habitat: 'tank', desc: 'A bright little reef fish that never strays far from home. Guests press their noses to the glass.',
    price: 700, research: 'exhibit_tank', size: .45, space: 2, group: [3, 10],
    terrain: { water: .9, sand: .1 }, foliageWant: 0, rocksWant: 0, swim: true, needsWater: true,
    diet: 'insects', foodCost: 3, danger: 0, strength: 1,
    lifespan: 240, adultAge: 8, breed: { kind: 'egg', every: 10, litter: [2, 4], incubate: 5 }, appeal: 6, call: 'squeak',
    model: { plan: 'fish', fluke: 'v', c: { b: '#f47a1e', u: '#f89a3a', h: '#f47a1e', d: '#1e1410', a: '#f8f6f0', m: '#1e1410' },
      body: [.4, .46, .6], head: null, eye: 'cute', eyeSize: 1.1, dorsal: .35, tailLen: .14, flukeW: .4, stripes: { c: 'a', f: 17, thr: .5 }, feat: {} } });

  add({ id: 'seaturtle', name: 'Green sea turtle', theme: 'animal', habitat: 'tank', desc: 'It has been gliding through warm seas since before the dinosaurs left, and it is still not in a hurry.',
    price: 5200, research: 'exhibit_tank', fame: 1, size: 1.5, space: 10, group: [1, 4],
    terrain: { water: .9, sand: .1 }, foliageWant: 0, rocksWant: 0, swim: true, needsWater: true,
    diet: 'plants', foodCost: 14, danger: 0, strength: 4,
    lifespan: 900, adultAge: 30, breed: { kind: 'egg', every: 26, litter: [2, 4], incubate: 12 }, appeal: 8, call: 'grunt',
    model: { plan: 'fish', fluke: 'none', flippers: 4, flipLen: .5, c: { b: '#6a8a5a', u: '#e8e0b0', h: '#8aa870', d: '#2a3a24', a: '#4a6a3e', m: '#5a7a4a' },
      body: [.74, .34, .86], neck: [.14, 8, .16], head: [.22, .2, .26], eye: 'calm', dorsal: 0, finC: 'h', tailLen: .12, feat: { shell: 1, beakJaw: 1 } } });

  add({ id: 'mantaray', name: 'Manta ray', theme: 'animal', habitat: 'tank', desc: 'It flies through the water on wings wider than a car. Gentle, curious and impossible to stop watching.',
    price: 8000, research: 'exhibit_tank', fame: 2, size: 1.8, space: 14, group: [1, 3],
    terrain: { water: .9, sand: .1 }, foliageWant: 0, rocksWant: 0, swim: true, needsWater: true,
    diet: 'fish', foodCost: 24, danger: 0, strength: 5,
    lifespan: 520, adultAge: 24, breed: { kind: 'live', every: 30, litter: [1, 1] }, appeal: 9, call: 'chirp',
    model: { plan: 'fish', fluke: 'whip', ray: .55, c: { b: '#2a3440', u: '#f0f2f4', h: '#2a3440', d: '#101418', a: '#f0f2f4', m: '#3a4654' },
      body: [.6, .2, .8], head: null, eye: 'calm', eyeSize: 1.8, dorsal: 0, tailLen: .7, feat: { rayHorns: 1 } } });

  add({ id: 'barnowl', name: 'Barn owl', theme: 'animal', habitat: 'aviary', desc: 'A silent night hunter with a heart-shaped face. It can catch a mouse in total darkness, by ear.',
    price: 1500, research: 'exhibit_aviary', size: .55, space: 3, group: [1, 4],
    terrain: { grass: .5, dirt: .3, rock: .2 }, foliage: ['meadow', 'swamp'], foliageWant: .15, nocturnal: true,
    diet: 'meat', foodCost: 5, danger: 0, strength: 1,
    lifespan: 300, adultAge: 12, breed: { kind: 'egg', every: 18, litter: [1, 3], incubate: 8 }, appeal: 7, call: 'hoot',
    model: { plan: 'bird', c: { b: '#c89a5a', u: '#f6f0e2', h: '#c89a5a', d: '#e8d8b8', a: '#f6f0e2', m: '#a87a42', f: '#f8f4ea' },
      body: [.34, .44, .34], legH: .08, head: [.36, .32, .3], eye: 'calm', eyeSize: 1.5, wing: .34, feat: { heartFace: 1, beak: 'd' } } });

  add({ id: 'fruitbat', name: 'Fruit bat', theme: 'animal', habitat: 'aviary', desc: 'A fox-faced bat that hangs about all day wrapped in its own wings, then spends the night looking for mangoes.',
    price: 1900, research: 'exhibit_aviary', fame: 1, size: .7, space: 3, group: [3, 10],
    terrain: { grass: .6, dirt: .2, rock: .2 }, foliage: ['jungle'], foliageWant: .28, nocturnal: true,
    diet: 'plants', foodCost: 4, danger: 0, strength: 1,
    lifespan: 320, adultAge: 12, breed: { kind: 'live', every: 18, litter: [1, 1] }, appeal: 6, call: 'squeak',
    model: { plan: 'bird', wingStyle: 'membrane', c: { b: '#3a2a22', u: '#b8642a', h: '#c8742e', d: '#1e1410', a: '#3a2a22', m: '#4a362c' },
      body: [.3, .36, .34], legH: .05, head: [.26, .24, .26], snout: [.12, .09, .12], snoutC: 'h', eye: 'cute', eyeSize: .9, ears: 'pointy', earC: 'd', wing: .55, feat: {} } });

  add({ id: 'condor', name: 'Andean condor', theme: 'animal', habitat: 'aviary', desc: 'One of the biggest flying birds on Earth. It can soar for hours without one flap of its wings.',
    price: 4200, research: 'exhibit_aviary', fame: 2, size: 1.3, space: 10, group: [1, 3],
    terrain: { rock: .6, grass: .25, dirt: .15 }, foliage: ['alpine'], foliageWant: .05, rocksWant: .18,
    diet: 'meat', foodCost: 16, danger: 1, strength: 5,
    lifespan: 700, adultAge: 26, breed: { kind: 'egg', every: 30, litter: [1, 1], incubate: 12 }, appeal: 8, call: 'screech',
    model: { plan: 'bird', c: { b: '#1e1c20', u: '#2a282c', h: '#d88a8a', d: '#8a8478', a: '#f4f2ea', m: '#1e1c20' },
      body: [.4, .44, .6], legH: .2, neck: [.14, 62, .1], head: [.2, .2, .24], eye: 'calm', wing: .95, feat: { cloudRuff: 1, beak: 'd' } } });

  /* ---------------- original creatures ---------------- */
  /* Exhibit theme each creature type loves (`etheme`; `theme` stays 'animal' | 'creature' | 'dino'). */
  const ETHEME = { fire: 'volcano', water: 'lagoon', grass: 'garden', electric: 'storm', sky: 'storm', ice: 'glacier', rock: 'crystal', ghost: 'grove' };
  const C = (o) => add(Object.assign({ theme: 'creature', etheme: ETHEME[o.ctype] || null, breed: { kind: 'egg', every: 16, litter: [1, 2], incubate: 10 } }, o));

  // FIRE: emberpup -> cinderhound
  C({ id: 'emberpup', name: 'Emberpup', ctype: 'fire', desc: 'A puppy with a tail like a birthday candle. Never let it near the curtains.',
    price: 2000, research: 'creature_lore', size: .65, space: 5, group: [1, 4],
    terrain: { ash: .5, rock: .3, dirt: .2 }, foliage: ['volcanic'], foliageWant: .08, rocksWant: .15,
    diet: 'meat', foodCost: 10, danger: 0, strength: 3, enemies: ['water', 'ice'],
    lifespan: 450, adultAge: 18, evolve: { to: 'cinderhound', age: 24, happy: .7 }, appeal: 6, call: 'chirp',
    model: { plan: 'quad', c: { b: '#e8572a', u: '#f6c87a', h: '#e8572a', d: '#3a1a10', a: '#ffd23a', g: '#ffb020', m: '#ff7a1a' },
      body: [.34, .3, .48], legH: .16, legW: .1, neck: [.04, 30, .18], head: [.36, .32, .3], snout: [.12, .09, .09], eye: 'cute', ears: 'pointy',
      tail: { len: .3, w: .07, droop: -.5, flame: 1 }, feat: { flameTuft: 1 } } });
  C({ id: 'cinderhound', name: 'Cinderhound', ctype: 'fire', buyable: false, desc: 'A towering wolf with a mane of living fire. Its growl sounds like a crackling bonfire.',
    price: 5000, research: 'creature_lore', size: 1.7, space: 14, group: [1, 3],
    terrain: { ash: .5, rock: .3, dirt: .2 }, foliage: ['volcanic'], foliageWant: .08, rocksWant: .15,
    diet: 'meat', foodCost: 32, danger: 2, strength: 16, enemies: ['water', 'ice'], predatorOf: ['zebra', 'penguin', 'redpanda'],
    lifespan: 520, adultAge: 25, appeal: 9, call: 'howl',
    model: { plan: 'quad', c: { b: '#3a2420', u: '#5a3a30', h: '#3a2420', d: '#1a0e0a', a: '#ffd23a', g: '#ff8a1a', m: '#ff4a10' },
      body: [.36, .36, .84], legH: .36, legW: .11, neck: [.16, 40, .18], head: [.25, .22, .3], snout: [.16, .1, .16], eye: 'fierce', eyeGlow: '#ffd23a', ears: 'pointy',
      tail: { len: .55, w: .06, droop: .2, flame: 1 }, feat: { flameMane: 1, teeth: 1, lavaCracks: 1 } } });

  // WATER: puddlewig -> tidewyrm
  C({ id: 'puddlewig', name: 'Puddlewig', ctype: 'water', desc: 'A wiggly pond critter with frilly gills. It blows bubbles when it is happy.',
    price: 1500, research: 'creature_lore', size: .6, space: 4, group: [2, 6],
    terrain: { water: .5, grass: .3, mud: .2 }, foliage: ['swamp'], foliageWant: .15, swim: true, needsWater: true,
    diet: 'fish', foodCost: 6, danger: 0, strength: 2, enemies: ['fire', 'electric'],
    lifespan: 420, adultAge: 16, evolve: { to: 'tidewyrm', age: 30, happy: .7 }, appeal: 5, call: 'squeak',
    model: { plan: 'quad', c: { b: '#5ab8e8', u: '#c8ecf6', h: '#5ab8e8', d: '#2a5a7a', a: '#ff8ab0', m: '#3a8ac8' },
      body: [.32, .22, .5], legH: .09, legW: .08, splay: 1, neck: [.02, 10, .2], head: [.38, .26, .3], snout: null, eye: 'cute', eyeSize: 1.1, ears: 'none',
      tail: { len: .4, w: .09, droop: .1, fin: 1 }, feat: { gills: 1, smile: 1 } } });
  C({ id: 'tidewyrm', name: 'Tidewyrm', ctype: 'water', buyable: false, desc: 'A sea serpent long enough to wrap around a lighthouse. Fishermen tell tall tales about it.',
    price: 5500, research: 'creature_lore', size: 3.2, space: 22, group: [1, 2],
    terrain: { water: .7, sand: .15, rock: .15 }, foliage: ['swamp'], foliageWant: .05, swim: true, needsWater: true,
    diet: 'fish', foodCost: 40, danger: 2, strength: 20, enemies: ['fire', 'electric'], predatorOf: ['penguin', 'puddlewig'],
    lifespan: 600, adultAge: 30, appeal: 9, call: 'bellow',
    model: { plan: 'serpent', c: { b: '#1e6aa8', u: '#a8e0f0', h: '#1e6aa8', d: '#0e2a4a', a: '#4ad8e8', m: '#f4f2ec' },
      segs: 6, r: .21, head: [.34, .28, .46], eye: 'fierce', eyeGlow: '#7af0ff', feat: { finRidge: 1, teeth: 1, whiskers: 1, horns: 'swept' } } });

  // GRASS: sproutle -> grovetoise
  C({ id: 'sproutle', name: 'Sproutle', ctype: 'grass', desc: 'A tiny tortoise with a seedling on its head. Water it daily and it beams.',
    price: 1500, research: 'creature_lore', size: .55, space: 4, group: [2, 6],
    terrain: { grass: .7, dirt: .2, mud: .1 }, foliage: ['meadow', 'jungle'], foliageWant: .3,
    diet: 'plants', foodCost: 5, danger: 0, strength: 2, enemies: ['fire'],
    lifespan: 500, adultAge: 18, evolve: { to: 'grovetoise', age: 34, happy: .7 }, appeal: 5, call: 'chirp',
    model: { plan: 'quad', c: { b: '#8ac84a', u: '#e8e0a0', h: '#8ac84a', d: '#3a5a1a', a: '#c88a3a', m: '#5aa83a' },
      body: [.42, .24, .46], legH: .1, legW: .1, legShape: 'cyl', neck: [.08, 30, .12], head: [.3, .28, .28], snout: null, eye: 'cute', eyeSize: 1.1, ears: 'none',
      tail: { len: .08, w: .05, droop: .5 }, feat: { shell: 1, sprout: 1 } } });
  C({ id: 'grovetoise', name: 'Grovetoise', ctype: 'grass', buyable: false, desc: 'A mossy giant that carries a whole little forest on its back. Birds nest in it.',
    price: 4500, research: 'creature_lore', size: 2.4, space: 20, group: [1, 3],
    terrain: { grass: .7, dirt: .2, mud: .1 }, foliage: ['meadow', 'jungle'], foliageWant: .3,
    diet: 'plants', foodCost: 35, danger: 1, strength: 22, enemies: ['fire'],
    lifespan: 800, adultAge: 30, appeal: 8, call: 'bellow',
    model: { plan: 'quad', c: { b: '#5a8a3a', u: '#c8c08a', h: '#6a9a4a', d: '#2a3a1a', a: '#7a5a3a', m: '#3a8a2a' },
      body: [.62, .36, .74], legH: .16, legW: .17, legShape: 'cyl', neck: [.14, 25, .18], head: [.26, .22, .28], snout: [.14, .1, .1], eye: 'calm', ears: 'none',
      tail: { len: .14, w: .08, droop: .5 }, feat: { shell: 1, grove: 1, beakJaw: 1 } } });

  // ELECTRIC: zapkit -> voltigress
  C({ id: 'zapkit', name: 'Zapkit', ctype: 'electric', desc: 'A snow-white fox kit with a zigzag tail that crackles when you pet it the wrong way.',
    price: 2500, research: 'creature_lore', size: .65, space: 5, group: [1, 4],
    terrain: { grass: .4, rock: .3, dirt: .3 }, foliage: ['meadow'], foliageWant: .1, rocksWant: .1,
    diet: 'insects', foodCost: 8, danger: 0, strength: 3, enemies: ['water', 'rock'],
    lifespan: 450, adultAge: 18, evolve: { to: 'voltigress', age: 26, happy: .7 }, appeal: 7, call: 'chirp',
    model: { plan: 'quad', c: { b: '#eef0f6', u: '#ffffff', h: '#eef0f6', d: '#22264a', a: '#3a5ad8', g: '#7af0ff', m: '#3a5ad8' },
      body: [.28, .24, .46], legH: .16, legW: .08, neck: [.05, 30, .15], head: [.34, .3, .28], snout: [.12, .08, .1], eye: 'cute', ears: 'tall',
      tail: { len: .36, w: .06, droop: -.6, bolt: 1 }, feat: { cheekSparks: 1 } } });
  C({ id: 'voltigress', name: 'Voltigress', ctype: 'electric', buyable: false, desc: 'A storm-striped big cat that moves like lightning and leaves the air smelling of rain.',
    price: 6000, research: 'creature_lore', size: 1.8, space: 14, group: [1, 2],
    terrain: { grass: .4, rock: .3, dirt: .3 }, foliage: ['meadow'], foliageWant: .1, rocksWant: .1,
    diet: 'meat', foodCost: 34, danger: 2, strength: 16, enemies: ['water', 'rock'], predatorOf: ['zebra', 'penguin', 'redpanda'],
    lifespan: 520, adultAge: 25, appeal: 9, call: 'growl',
    model: { plan: 'quad', c: { b: '#2a3050', u: '#5a6a9a', h: '#2a3050', d: '#10121e', a: '#f4d23a', g: '#7af0ff', m: '#f4d23a' },
      body: [.32, .32, .9], legH: .34, legW: .1, neck: [.12, 30, .16], head: [.26, .22, .28], snout: [.15, .1, .13], eye: 'fierce', eyeGlow: '#7af0ff', ears: 'tall',
      tail: { len: .6, w: .05, droop: .1, bolt: 1 }, stripes: { c: 'a', f: 30, thr: .55, glow: 0 }, feat: { teeth: 1, sparkMane: 1 } } });

  // ICE: frostnip -> yeticrag
  C({ id: 'frostnip', name: 'Frostnip', ctype: 'ice', desc: 'A snowball with feet and a frosty little cowlick. It sneezes snowflakes.',
    price: 2000, research: 'creature_lore2', size: .55, space: 4, group: [2, 6],
    terrain: { snow: .7, rock: .3 }, foliage: ['tundra'], foliageWant: .15, rocksWant: .1,
    diet: 'fish', foodCost: 7, danger: 0, strength: 2, enemies: ['fire'],
    lifespan: 450, adultAge: 16, evolve: { to: 'yeticrag', age: 30, happy: .7 }, appeal: 6, call: 'squeak',
    model: { plan: 'waddle', c: { b: '#e8f4fa', u: '#bfe4f6', h: '#e8f4fa', d: '#5a8ab0', a: '#9ad8ff', m: '#ff9ab0' },
      body: [.5, .48, .46], head: null, eye: 'cute', eyeSize: 1.2, feat: { iceCowlick: 1, cheek: 'm', stubArms: 1 } } });
  C({ id: 'yeticrag', name: 'Yeticrag', ctype: 'ice', buyable: false, desc: 'A shaggy mountain brute with glacier ice for shoulders. Its stomp starts avalanches.',
    price: 5500, research: 'creature_lore2', size: 1.9, space: 16, group: [1, 3],
    terrain: { snow: .7, rock: .3 }, foliage: ['tundra', 'alpine'], foliageWant: .15, rocksWant: .12,
    diet: 'fish', foodCost: 38, danger: 2, strength: 24, enemies: ['fire'],
    lifespan: 560, adultAge: 26, appeal: 8, call: 'bellow',
    model: { plan: 'quad', knuckle: 1, c: { b: '#e8f0f6', u: '#b8c8d8', h: '#e8f0f6', d: '#3a4a6a', a: '#9ad8ff', m: '#7ab0d8', f: '#5a7aa8' },
      body: [.52, .56, .5], legH: .26, legW: .16, frontLegH: .56, frontLegW: .19, frontLift: .32, neck: [.02, 20, .25], head: [.28, .28, .26], snout: [.18, .12, .08],
      eye: 'fierce', eyeGlow: '#9ad8ff', ears: 'none', tail: null, feat: { brow: 1, face: 1, iceShoulders: 1, teeth: 1, horns: 'ram' } } });

  // ROCK: pebblit -> boulderox
  C({ id: 'pebblit', name: 'Pebblit', ctype: 'rock', desc: 'A round little rock that rolls everywhere instead of walking. Loves a good back scratch.',
    price: 1800, research: 'creature_lore', size: .55, space: 4, group: [2, 6],
    terrain: { rock: .6, dirt: .25, sand: .15 }, foliage: ['desert'], foliageWant: .05, rocksWant: .2,
    diet: 'minerals', foodCost: 6, danger: 0, strength: 4, enemies: ['electric', 'water'],
    lifespan: 600, adultAge: 20, evolve: { to: 'boulderox', age: 36, happy: .7 }, appeal: 5, call: 'grunt',
    model: { plan: 'quad', c: { b: '#9a948a', u: '#b8b0a2', h: '#9a948a', d: '#4a4540', a: '#b48aff', g: '#d8b8ff', m: '#7a746a' },
      body: [.46, .4, .46], legH: .08, legW: .1, legShape: 'cyl', neck: [.0, 0, .1], head: null, eye: 'cute', eyeSize: 1, ears: 'none',
      tail: null, feat: { faceOnBody: 1, crystals: 2, pebbles: 1 } } });
  C({ id: 'boulderox', name: 'Boulderox', ctype: 'rock', buyable: false, desc: 'A living landslide with crystal horns. It headbutts boulders just to hear the boom.',
    price: 5000, research: 'creature_lore', size: 2.3, space: 20, group: [1, 3],
    terrain: { rock: .6, dirt: .25, sand: .15 }, foliage: ['desert'], foliageWant: .05, rocksWant: .2,
    diet: 'minerals', foodCost: 30, danger: 2, strength: 30, enemies: ['electric', 'water'],
    lifespan: 750, adultAge: 30, appeal: 8, call: 'bellow',
    model: { plan: 'quad', c: { b: '#7a746a', u: '#9a948a', h: '#8a847a', d: '#3a3530', a: '#b48aff', g: '#d8b8ff', m: '#5a554e' },
      body: [.6, .54, .82], legH: .26, legW: .2, legShape: 'box', neck: [.05, 10, .3], head: [.34, .3, .34], snout: [.24, .16, .1], eye: 'fierce', eyeGlow: '#d8b8ff', ears: 'none',
      tail: { len: .2, w: .08, droop: .9 }, feat: { crystals: 6, horns: 'ox', rockPlates: 1 } } });

  // GHOST: wisplet -> hollowraith
  C({ id: 'wisplet', name: 'Wisplet', ctype: 'ghost', desc: 'A shy little candle-flame spirit that hides behind dead trees and giggles.',
    price: 3000, research: 'creature_lore2', size: .55, space: 4, group: [1, 4],
    terrain: { mud: .6, grass: .2, dirt: .2 }, foliage: ['swamp'], foliageWant: .2, nocturnal: true,
    diet: 'spirit', foodCost: 6, danger: 0, strength: 1, enemies: ['sky'],
    lifespan: 600, adultAge: 18, evolve: { to: 'hollowraith', age: 32, happy: .7 }, appeal: 7, call: 'hoot',
    model: { plan: 'float', c: { b: '#c8b8f4', u: '#eee8ff', h: '#c8b8f4', d: '#2a1a4a', a: '#7af0c8', g: '#9affd8', m: '#8a7ad8' },
      body: [.42, .5, .42], head: null, eye: 'cute', eyeSize: 1.2, feat: { wickFlame: 1, smile: 1 } } });
  C({ id: 'hollowraith', name: 'Hollowraith', ctype: 'ghost', buyable: false, desc: 'A towering hooded phantom carrying a ghost-light lantern. Guests scream, then come back for more.',
    price: 6000, research: 'creature_lore2', size: 2.2, space: 14, group: [1, 2],
    terrain: { mud: .6, grass: .2, dirt: .2 }, foliage: ['swamp'], foliageWant: .2, nocturnal: true,
    diet: 'spirit', foodCost: 30, danger: 2, strength: 10, enemies: ['sky'],
    lifespan: 900, adultAge: 30, appeal: 10, call: 'howl',
    model: { plan: 'float', c: { b: '#3a2a5a', u: '#5a4a7a', h: '#2a1e44', d: '#0c0814', a: '#7af0c8', g: '#9affd8', m: '#4a3a6a' },
      body: [.6, 1.0, .5], head: [.4, .42, .4], eye: 'fierce', eyeGlow: '#9affd8', feat: { hood: 1, lantern: 1, claws: 1, tatters: 1 } } });

  // SKY: puffwing -> tempestrix (legendary)
  C({ id: 'puffwing', name: 'Puffwing', ctype: 'sky', desc: 'A round, fluffy chick that is mostly feathers. Rumor says it is heir to the storm.',
    price: 4000, research: 'creature_lore2', fame: 3, size: .55, space: 5, group: [1, 3],
    terrain: { grass: .5, rock: .3, snow: .2 }, foliage: ['alpine'], foliageWant: .15, rocksWant: .1,
    diet: 'insects', foodCost: 9, danger: 0, strength: 2, enemies: ['ghost', 'electric'],
    lifespan: 900, adultAge: 20, evolve: { to: 'tempestrix', age: 40, happy: .7 }, appeal: 8, call: 'chirp',
    breed: { kind: 'egg', every: 30, litter: [1, 1], incubate: 12 },
    model: { plan: 'bird', c: { b: '#9ad0f4', u: '#f4f2ec', h: '#9ad0f4', d: '#f4a83a', a: '#f4f2ec', m: '#5a9ad8', g: '#fff07a' },
      body: [.46, .44, .46], legH: .1, head: [.34, .32, .3], eye: 'cute', eyeSize: 1.1, wing: .26, feat: { beak: 'd', headTuft: 1, cheek: 'g' } } });
  C({ id: 'tempestrix', name: 'Tempestrix', ctype: 'sky', buyable: false, legendary: true, desc: 'A legendary thunderbird whose wings drag storm clouds behind them. Seeing one is a once-in-a-lifetime thrill.',
    price: 6000, research: 'creature_lore2', fame: 3, size: 3.0, space: 24, group: [1, 1],
    terrain: { grass: .5, rock: .3, snow: .2 }, foliage: ['alpine'], foliageWant: .15, rocksWant: .1,
    diet: 'insects', foodCost: 50, danger: 2, strength: 18, enemies: ['ghost'],
    lifespan: 1500, adultAge: 40, appeal: 10, call: 'screech',
    breed: { kind: 'egg', every: 30, litter: [1, 1], incubate: 12 },
    model: { plan: 'bird', c: { b: '#2a4a8a', u: '#e8ecf6', h: '#2a4a8a', d: '#f4c430', a: '#f4f2ec', m: '#4a7ad8', g: '#7af0ff' },
      body: [.42, .5, .7], legH: .3, head: [.24, .24, .3], eye: 'fierce', eyeGlow: '#7af0ff', wing: .9, feat: { beak: 'd', stormCrest: 1, boltWings: 1, longTail: 1, talons: 1 } } });

  // FIRE: magmole -> craterback
  C({ id: 'magmole', name: 'Magmole', ctype: 'fire', desc: 'A warm, sleepy mole that tunnels through cooled lava and snores little smoke rings.',
    price: 1800, research: 'creature_lore2', size: .6, space: 4, group: [2, 5],
    terrain: { ash: .6, rock: .3, dirt: .1 }, foliage: ['volcanic'], foliageWant: .06, rocksWant: .15,
    diet: 'minerals', foodCost: 7, danger: 0, strength: 3, enemies: ['water', 'ice'],
    lifespan: 480, adultAge: 18, evolve: { to: 'craterback', age: 28, happy: .7 }, appeal: 5, call: 'squeak',
    model: { plan: 'quad', c: { b: '#5a3a3a', u: '#e8a07a', h: '#5a3a3a', d: '#f4c8a0', a: '#ff7a1a', g: '#ffb020', m: '#3a2424' },
      body: [.4, .3, .5], legH: .08, legW: .11, splay: 1, neck: [.02, 10, .2], head: [.3, .26, .26], snout: [.12, .1, .14], eye: 'cute', eyeSize: .8, ears: 'none',
      tail: { len: .12, w: .04, droop: .5 }, feat: { digClaws: 1, noseGlow: 1, backEmbers: 1 } } });
  C({ id: 'craterback', name: 'Craterback', ctype: 'fire', buyable: false, desc: 'A hulking lava beast with smoking volcanoes on its back. The ground shakes when it naps.',
    price: 5500, research: 'creature_lore2', size: 2.6, space: 22, group: [1, 2],
    terrain: { ash: .6, rock: .3, dirt: .1 }, foliage: ['volcanic'], foliageWant: .06, rocksWant: .15,
    diet: 'minerals', foodCost: 40, danger: 3, strength: 34, enemies: ['water', 'ice'],
    lifespan: 700, adultAge: 30, appeal: 9, call: 'roar',
    model: { plan: 'quad', c: { b: '#2e2424', u: '#4a3434', h: '#3a2c2c', d: '#120c0c', a: '#ff5a10', g: '#ff9a20', m: '#ffd23a' },
      body: [.62, .5, .86], legH: .24, legW: .2, legShape: 'box', neck: [.06, 15, .3], head: [.36, .3, .36], snout: [.26, .14, .14], eye: 'fierce', eyeGlow: '#ffd23a', ears: 'none',
      tail: { len: .45, w: .12, droop: .5, flame: 1 }, feat: { volcanoes: 1, lavaCracks: 1, teeth: 1, horns: 'nose' } } });

  // ELECTRIC (water-loving): glowgill -> thundereel
  C({ id: 'glowgill', name: 'Glowgill', ctype: 'electric', desc: 'A pocket-sized eel with a glowing lure. It lights up the pond like a tiny lighthouse.',
    price: 2200, research: 'creature_lore2', size: .6, space: 4, group: [2, 6],
    terrain: { water: .6, mud: .2, rock: .2 }, foliage: ['swamp'], foliageWant: .1, swim: true, needsWater: true,
    diet: 'insects', foodCost: 6, danger: 0, strength: 2, enemies: ['rock', 'grass'],
    lifespan: 420, adultAge: 15, evolve: { to: 'thundereel', age: 24, happy: .7 }, appeal: 6, call: 'chirp',
    model: { plan: 'serpent', c: { b: '#2a8a8a', u: '#c8f4e8', h: '#2a8a8a', d: '#0e3a3a', a: '#f4d23a', g: '#fff07a', m: '#5ad8b8' },
      segs: 4, r: .2, head: [.4, .34, .36], eye: 'cute', eyeSize: 1.2, feat: { lure: 1, finRidge: 1, smile: 1 } } });
  C({ id: 'thundereel', name: 'Thundereel', ctype: 'electric', buyable: false, desc: 'A giant river eel that hums with power. When it surfaces, every light in the park flickers.',
    price: 5500, research: 'creature_lore2', size: 3.0, space: 20, group: [1, 2],
    terrain: { water: .6, mud: .2, rock: .2 }, foliage: ['swamp'], foliageWant: .1, swim: true, needsWater: true,
    diet: 'fish', foodCost: 36, danger: 2, strength: 14, enemies: ['rock', 'grass'], predatorOf: ['penguin', 'puddlewig', 'glowgill'],
    lifespan: 560, adultAge: 25, appeal: 9, call: 'hiss',
    model: { plan: 'serpent', c: { b: '#1a2a3a', u: '#3a5a6a', h: '#1a2a3a', d: '#080c10', a: '#f4d23a', g: '#fff07a', m: '#5ad8b8' },
      segs: 6, r: .14, head: [.22, .18, .34], eye: 'fierce', eyeGlow: '#fff07a', feat: { lure: 1, glowBands: 1, finRidge: 1, teeth: 1, whiskers: 1 } } });


  /* ---- more creatures (v3): five new lines ---- */
  // WATER (aquarium tank): guppling -> leviathorn
  C({ id: 'guppling', name: 'Guppling', ctype: 'water', habitat: 'tank', desc: 'A chubby little fish with a tail like a party streamer. It races its own bubbles.',
    price: 2200, research: 'exhibit_tank', size: .6, space: 4, group: [2, 6],
    terrain: { water: .9, sand: .1 }, foliageWant: 0, rocksWant: 0, swim: true, needsWater: true,
    diet: 'insects', foodCost: 6, danger: 0, strength: 1, enemies: ['fire', 'electric'],
    lifespan: 420, adultAge: 16, evolve: { to: 'leviathorn', age: 30, happy: .7 }, appeal: 6, call: 'squeak',
    model: { plan: 'fish', fluke: 'fan', c: { b: '#ff9a3a', u: '#ffe6b0', h: '#ff9a3a', d: '#7a3a10', a: '#3ad8d0', m: '#ff6a5a', g: '#aef6ff' },
      body: [.5, .52, .56], head: null, eye: 'cute', eyeSize: 1.25, dorsal: .45, finC: 'a', tailLen: .12, flukeW: .62,
      stripes: { c: 'm', f: 16, thr: .55 }, feat: { bubbles: 1 } } });
  C({ id: 'leviathorn', name: 'Leviathorn', ctype: 'water', habitat: 'tank', buyable: false, desc: 'A deep-sea giant with a spiral horn and sides that glow like harbor lights. Old sailors swear it sings.',
    price: 6500, research: 'exhibit_tank', size: 3.4, space: 24, group: [1, 2],
    terrain: { water: .9, sand: .1 }, foliageWant: 0, rocksWant: 0, swim: true, needsWater: true,
    diet: 'fish', foodCost: 42, danger: 2, strength: 22, enemies: ['fire', 'electric'], predatorOf: ['penguin', 'puddlewig', 'glowgill'],
    lifespan: 650, adultAge: 30, appeal: 10, call: 'bellow',
    model: { plan: 'fish', fluke: 'h', c: { b: '#24406e', u: '#b8d8e8', h: '#24406e', d: '#0e1a34', a: '#3ad8d0', m: '#f0e8d0', g: '#7af6e8' },
      body: [.6, .6, 1.5], head: [.52, .46, .56], eye: 'fierce', eyeGlow: '#7af6e8', dorsal: .35, finC: 'a', tailLen: .6, flukeW: .95,
      feat: { horns: 'spiral', glowSpots: 1, backRidge: 1, bigJaw: 1 } } });

  // SKY (aviary): nimbat -> stratodrake
  C({ id: 'nimbat', name: 'Nimbat', ctype: 'sky', habitat: 'aviary', desc: 'A fuzzy flier with a collar of real cloud. It naps upside down and drizzles a little when it dreams.',
    price: 2600, research: 'exhibit_aviary', size: .55, space: 4, group: [2, 6],
    terrain: { grass: .4, rock: .4, dirt: .2 }, foliage: ['alpine', 'meadow'], foliageWant: .12, rocksWant: .12,
    diet: 'insects', foodCost: 7, danger: 0, strength: 2, enemies: ['ghost', 'electric'],
    lifespan: 480, adultAge: 16, evolve: { to: 'stratodrake', age: 28, happy: .7 }, appeal: 6, call: 'squeak',
    model: { plan: 'bird', wingStyle: 'membrane', c: { b: '#8a7ab8', u: '#d8d0f0', h: '#8a7ab8', d: '#3a3058', a: '#f6f8ff', m: '#5a4a8a', g: '#ffe87a' },
      body: [.4, .4, .4], legH: .05, head: [.38, .34, .32], snout: [.1, .07, .06], eye: 'cute', eyeSize: 1.15, ears: 'tall', wing: .4, feat: { cloudRuff: 1, smile: 1 } } });
  C({ id: 'stratodrake', name: 'Stratodrake', ctype: 'sky', habitat: 'aviary', buyable: false, desc: 'A sky dragon that wears a thundercloud like a scarf. Its wingbeats feel like an open window on a windy day.',
    price: 6500, research: 'exhibit_aviary', size: 2.4, space: 16, group: [1, 2],
    terrain: { grass: .4, rock: .4, dirt: .2 }, foliage: ['alpine', 'meadow'], foliageWant: .12, rocksWant: .12,
    diet: 'meat', foodCost: 36, danger: 2, strength: 16, enemies: ['ghost', 'electric'], predatorOf: ['macaw', 'penguin', 'redpanda', 'meerkat'],
    lifespan: 560, adultAge: 26, appeal: 9, call: 'screech',
    model: { plan: 'bird', wingStyle: 'membrane', c: { b: '#4a4a8a', u: '#c8c8ea', h: '#4a4a8a', d: '#1e1e3c', a: '#f6f8ff', m: '#7a6ac8', g: '#ffe87a' },
      body: [.4, .42, .78], legH: .26, neck: [.34, 52, .14], head: [.22, .2, .34], snout: [.15, .11, .16], snoutC: 'b', eye: 'fierce', eyeGlow: '#ffe87a', ears: 'none', wing: 1.0,
      tail: { len: .9, w: .12, droop: .15, tuft: 'a' }, feat: { cloudRuff: 1, horns: 'swept', teeth: 1, talons: 1 } } });

  // GRASS: turniptoe -> harvesthog
  C({ id: 'turniptoe', name: 'Turniptoe', ctype: 'grass', desc: 'A piglet shaped like a turnip, leaves and all. It plants itself in the mud to nap.',
    price: 1600, research: 'creature_lore', size: .6, space: 4, group: [2, 6],
    terrain: { grass: .5, dirt: .3, mud: .2 }, foliage: ['meadow'], foliageWant: .2,
    diet: 'plants', foodCost: 5, danger: 0, strength: 2, enemies: ['fire'],
    lifespan: 460, adultAge: 16, evolve: { to: 'harvesthog', age: 28, happy: .7 }, appeal: 6, call: 'squeak',
    model: { plan: 'quad', c: { b: '#b25aa0', u: '#f6eedc', h: '#f6eedc', d: '#5a2a50', a: '#f0a0b4', m: '#5aa83a' },
      body: [.38, .34, .46], legH: .09, legW: .09, legC: 'u', neck: [.03, 25, .2], head: [.34, .3, .28], snout: [.15, .12, .08], snoutC: 'a', eye: 'cute', eyeSize: 1.05, ears: 'pointy', earC: 'u',
      tail: { len: .12, w: .03, droop: -.9 }, feat: { leafTuft: 1, nostrils: 1 } } });
  C({ id: 'harvesthog', name: 'Harvesthog', ctype: 'grass', buyable: false, desc: 'A great bristly boar with a pumpkin patch growing on its back. Every autumn it wins the county fair by itself.',
    price: 4800, research: 'creature_lore', size: 2.0, space: 16, group: [1, 3],
    terrain: { grass: .5, dirt: .3, mud: .2 }, foliage: ['meadow'], foliageWant: .2,
    diet: 'plants', foodCost: 32, danger: 2, strength: 22, enemies: ['fire'],
    lifespan: 620, adultAge: 28, appeal: 8, call: 'grunt',
    model: { plan: 'quad', c: { b: '#7a5232', u: '#a88a5a', h: '#7a5232', d: '#2a1c10', a: '#f0e6c8', m: '#e8c24a' },
      body: [.56, .54, .84], legH: .2, legW: .13, neck: [.1, 5, .32], head: [.32, .3, .36], snout: [.2, .17, .16], snoutC: 'u', eye: 'fierce', ears: 'pointy',
      tail: { len: .3, w: .03, droop: .9, tuft: 'm' }, feat: { tusks: 1, brushMane: 1, harvest: 1, hooves: 1, nostrils: 1 } } });

  // ROCK: rubblet -> gemadillo
  C({ id: 'rubblet', name: 'Rubblet', ctype: 'rock', desc: 'A shy little digger in a shell of stacked slate. Startle it and it snaps shut like a lunchbox.',
    price: 2000, research: 'creature_lore2', size: .6, space: 4, group: [2, 5],
    terrain: { sand: .4, rock: .4, dirt: .2 }, foliage: ['desert'], foliageWant: .05, rocksWant: .2,
    diet: 'minerals', foodCost: 6, danger: 0, strength: 4, enemies: ['electric', 'water'],
    lifespan: 620, adultAge: 20, evolve: { to: 'gemadillo', age: 34, happy: .7 }, appeal: 6, call: 'chirp',
    model: { plan: 'quad', c: { b: '#c89a6a', u: '#ecd8b8', h: '#d8aa7a', d: '#4a3020', a: '#8a6a5a', m: '#6a5048', g: '#5af0c0' },
      body: [.38, .32, .5], legH: .08, legW: .08, neck: [.05, 15, .16], head: [.22, .2, .28], snout: [.1, .08, .12], eye: 'cute', eyeSize: 1.1, ears: 'tall',
      tail: { len: .3, w: .07, droop: .45 }, feat: { bandShell: 1, digClaws: 1 } } });
  C({ id: 'gemadillo', name: 'Gemadillo', ctype: 'rock', buyable: false, desc: 'A rolling treasure chest the size of a truck. The emeralds on its shell grow back, which is lucky, because guests keep asking.',
    price: 5500, research: 'creature_lore2', size: 2.4, space: 18, group: [1, 3],
    terrain: { sand: .4, rock: .4, dirt: .2 }, foliage: ['desert'], foliageWant: .05, rocksWant: .2,
    diet: 'minerals', foodCost: 32, danger: 2, strength: 28, enemies: ['electric', 'water'],
    lifespan: 780, adultAge: 30, appeal: 9, call: 'grunt',
    model: { plan: 'quad', c: { b: '#a87850', u: '#d8c0a0', h: '#b88860', d: '#3a2418', a: '#6a4a3e', m: '#4a342c', g: '#5af0c0' },
      body: [.62, .5, .84], legH: .16, legW: .16, legShape: 'cyl', neck: [.08, 5, .26], head: [.26, .23, .36], snout: [.14, .11, .16], eye: 'fierce', eyeGlow: '#5af0c0', ears: 'tall',
      tail: { len: .6, w: .13, droop: .2, club: 1, clubC: 'g' }, feat: { bandShell: 1, gems: 6, claws: 1 } } });

  // GHOST: boohoot -> grimfeather (legendary)
  C({ id: 'boohoot', name: 'Boohoot', ctype: 'ghost', desc: 'A round little owl ghost that practices being scary. So far it has frightened one moth.',
    price: 4200, research: 'creature_lore2', fame: 3, size: .6, space: 5, group: [1, 3],
    terrain: { mud: .5, grass: .3, dirt: .2 }, foliage: ['swamp'], foliageWant: .22, nocturnal: true,
    diet: 'spirit', foodCost: 8, danger: 0, strength: 1, enemies: ['sky'],
    lifespan: 900, adultAge: 20, evolve: { to: 'grimfeather', age: 40, happy: .7 }, appeal: 8, call: 'hoot',
    breed: { kind: 'egg', every: 30, litter: [1, 1], incubate: 12 },
    model: { plan: 'bird', c: { b: '#e4e0f4', u: '#ffffff', h: '#e4e0f4', d: '#6a5a9a', a: '#b8a8e8', m: '#9a8ad0', g: '#8affd0', f: '#ffffff' },
      body: [.46, .48, .42], legH: .04, head: [.44, .38, .36], eye: 'cute', eyeSize: 1.3, ears: 'pointy', wing: .26, feat: { face: 1, beak: 'd', flameTuft: 1 } } });
  C({ id: 'grimfeather', name: 'Grimfeather', ctype: 'ghost', buyable: false, legendary: true, desc: 'A legendary midnight owl in a mask of bone. It flies without a sound, and every clock in the park stops when it lands.',
    price: 6500, research: 'creature_lore2', fame: 3, size: 2.8, space: 22, group: [1, 1],
    terrain: { mud: .5, grass: .3, dirt: .2 }, foliage: ['swamp'], foliageWant: .22, nocturnal: true,
    diet: 'spirit', foodCost: 48, danger: 2, strength: 16, enemies: ['sky'],
    lifespan: 1500, adultAge: 40, appeal: 10, call: 'howl',
    breed: { kind: 'egg', every: 30, litter: [1, 1], incubate: 12 },
    model: { plan: 'bird', c: { b: '#1e1a2e', u: '#3a3454', h: '#1e1a2e', d: '#0c0a14', a: '#8affd0', m: '#2e2848', g: '#8affd0', f: '#efe8d4' },
      body: [.46, .58, .6], legH: .22, neck: [.08, 60, .18], head: [.36, .34, .3], eye: 'fierce', eyeGlow: '#8affd0', ears: 'none', wing: .95,
      feat: { face: 1, beak: 'd', horns: 'swept', tatterWings: 1, longTail: 1, talons: 1 } } });

  /* ---- more creatures (v4): seven new lines, favouring the thin types (three ice entries before, now seven) ---- */
  // ICE: rimefawn -> aurorelk (legendary)
  C({ id: 'rimefawn', name: 'Rimefawn', ctype: 'ice', desc: 'A wobbly fawn with frost for freckles. Its hoofprints stay frozen until lunchtime.',
    price: 4400, research: 'creature_lore2', fame: 3, size: .8, space: 6, group: [1, 3],
    terrain: { snow: .5, grass: .3, rock: .2 }, foliage: ['tundra', 'alpine'], foliageWant: .18, rocksWant: .06,
    diet: 'plants', foodCost: 9, danger: 0, strength: 3, enemies: ['fire'],
    lifespan: 900, adultAge: 20, evolve: { to: 'aurorelk', age: 40, happy: .7 }, appeal: 8, call: 'chirp',
    breed: { kind: 'egg', every: 30, litter: [1, 1], incubate: 12 },
    model: { plan: 'quad', c: { b: '#b8d8ec', u: '#f2f8fc', h: '#b8d8ec', d: '#3a5a7a', a: '#ffffff', m: '#7ab0d8', g: '#8affc8' },
      body: [.26, .28, .5], legH: .34, legW: .06, neck: [.18, 55, .11], head: [.24, .22, .26], snout: [.11, .09, .1], eye: 'cute', ears: 'pointy',
      tail: { len: .1, w: .05, droop: -.5, tuft: 'a' }, patches: { c: 'a', f: 13 }, hornK: .45, feat: { horns: 'antler', hooves: 1 } } });
  C({ id: 'aurorelk', name: 'Aurorelk', ctype: 'ice', buyable: false, legendary: true, desc: 'A legendary stag crowned with antlers of clear ice. On cold nights the northern lights follow it around like a pet.',
    price: 6500, research: 'creature_lore2', fame: 3, size: 2.6, space: 22, group: [1, 1],
    terrain: { snow: .5, grass: .3, rock: .2 }, foliage: ['tundra', 'alpine'], foliageWant: .18, rocksWant: .06,
    diet: 'plants', foodCost: 46, danger: 2, strength: 20, enemies: ['fire'],
    lifespan: 1500, adultAge: 40, appeal: 10, call: 'bellow',
    breed: { kind: 'egg', every: 30, litter: [1, 1], incubate: 12 },
    model: { plan: 'quad', c: { b: '#e8f2f8', u: '#b8cce0', h: '#e8f2f8', d: '#2a3a5a', a: '#f6fbff', m: '#9ad8ff', g: '#8affc8' },
      body: [.4, .44, .84], legH: .56, legW: .09, neck: [.36, 55, .16], head: [.2, .2, .34], snout: [.13, .11, .12], eye: 'fierce', eyeGlow: '#8affc8', ears: 'pointy',
      tail: { len: .14, w: .05, droop: -.4, tuft: 'a' }, hornK: 1.6, hornC: 'm', hornGlow: 1, feat: { horns: 'antler', cloudRuff: 1, sparkMane: 1, hooves: 1 } } });

  // ICE: shiverskink -> glaciodile
  C({ id: 'shiverskink', name: 'Shiverskink', ctype: 'ice', desc: 'A pale blue lizard that is always cold and never minds. It keeps a lump of ice on its tail for emergencies.',
    price: 2100, research: 'creature_lore2', size: .7, space: 4, group: [2, 5],
    terrain: { snow: .5, rock: .25, water: .25 }, foliage: ['tundra'], foliageWant: .08, rocksWant: .12, swim: true, needsWater: true,
    diet: 'fish', foodCost: 7, danger: 0, strength: 2, enemies: ['fire'],
    lifespan: 460, adultAge: 16, evolve: { to: 'glaciodile', age: 30, happy: .7 }, appeal: 6, call: 'chirp',
    model: { plan: 'quad', c: { b: '#7ac8e0', u: '#e8f6fa', h: '#7ac8e0', d: '#1e4a6a', a: '#c8f0ff', g: '#e8fbff', m: '#4a9ac8' },
      body: [.28, .2, .56], legH: .09, legW: .08, splay: 1, neck: [.04, 10, .18], head: [.3, .22, .3], snout: null, eye: 'cute', eyeSize: 1.1, ears: 'none',
      tail: { len: .55, w: .09, droop: .1, club: 1, clubC: 'g' }, feat: { crystals: 3, smile: 1 } } });
  C({ id: 'glaciodile', name: 'Glaciodile', ctype: 'ice', buyable: false, desc: 'A crocodile carved out of a glacier. It floats like an iceberg: most of the trouble is under the water.',
    price: 5600, research: 'creature_lore2', size: 3.0, space: 20, group: [1, 2],
    terrain: { snow: .5, rock: .25, water: .25 }, foliage: ['tundra'], foliageWant: .08, rocksWant: .12, swim: true, needsWater: true,
    diet: 'fish', foodCost: 38, danger: 2, strength: 22, enemies: ['fire'], predatorOf: ['penguin', 'puddlewig', 'glowgill'],
    lifespan: 600, adultAge: 28, appeal: 9, call: 'hiss',
    model: { plan: 'quad', c: { b: '#3a7a9a', u: '#c8e8f0', h: '#3a7a9a', d: '#0e2a3e', a: '#c8f0ff', g: '#e8fbff', m: '#9ad8ff' },
      body: [.42, .24, .92], legH: .1, legW: .11, splay: 1, neck: [.04, 0, .2], head: [.26, .16, .5], snout: null, eye: 'fierce', eyeGlow: '#c8f0ff', ears: 'none',
      tail: { len: .9, w: .18, droop: .05, club: 1, clubC: 'g' }, feat: { crocJaw: 1, teeth: 2, topEyes: 1, crystals: 6, iceShoulders: 1 } } });

  // ROCK (crystal caves): glintbug -> prismantle
  C({ id: 'glintbug', name: 'Glintbug', ctype: 'rock', desc: 'A beetle that polishes its shell until it sparkles. Shine a torch into a cave and a hundred of them wink back.',
    price: 2400, research: 'exhibit_themes', fame: 1, size: .55, space: 3, group: [3, 8],
    terrain: { rock: .6, dirt: .3, sand: .1 }, foliage: ['desert'], foliageWant: .04, rocksWant: .22,
    diet: 'minerals', foodCost: 5, danger: 0, strength: 3, enemies: ['electric', 'water'],
    lifespan: 560, adultAge: 18, evolve: { to: 'prismantle', age: 32, happy: .7 }, appeal: 6, call: 'chirp',
    model: { plan: 'quad', c: { b: '#4a3a6a', u: '#8a7aa8', h: '#3a2c54', d: '#1a1228', a: '#2a2040', m: '#6a4aa8', g: '#ff9ae0' },
      body: [.4, .3, .48], legH: .08, legW: .06, splay: 1, neck: [.03, 5, .16], head: [.22, .18, .2], snout: null, eye: 'cute', eyeSize: 1.2, ears: 'none',
      tail: null, feat: { shell: 1, gems: 3, antennae: 1 } } });
  C({ id: 'prismantle', name: 'Prismantle', ctype: 'rock', buyable: false, desc: 'A beetle as big as a car, wearing a cloak of living crystal. Sunlight goes in one side and rainbows come out the other.',
    price: 5600, research: 'exhibit_themes', fame: 1, size: 2.2, space: 18, group: [1, 3],
    terrain: { rock: .6, dirt: .3, sand: .1 }, foliage: ['desert'], foliageWant: .04, rocksWant: .22,
    diet: 'minerals', foodCost: 30, danger: 2, strength: 28, enemies: ['electric', 'water'],
    lifespan: 760, adultAge: 30, appeal: 9, call: 'grunt',
    model: { plan: 'quad', c: { b: '#3a2c54', u: '#6a5a8a', h: '#2a2040', d: '#120c1e', a: '#ff9ae0', m: '#7a5ac8', g: '#aef6ff' },
      body: [.62, .46, .8], legH: .2, legW: .12, splay: 1, neck: [.06, 5, .26], head: [.3, .24, .3], snout: null, eye: 'fierce', eyeGlow: '#aef6ff', ears: 'none',
      tail: null, feat: { shell: 1, crystals: 5, gems: 6, horns: 'ox' } } });

  // GHOST (marsh, awake at night): croakwisp -> hauntoad
  C({ id: 'croakwisp', name: 'Croakwisp', ctype: 'ghost', desc: 'A see-through marsh frog with a throat that glows like a night light. Its croak sounds like someone saying "boo" very politely.',
    price: 3200, research: 'creature_lore2', fame: 2, size: .55, space: 4, group: [2, 6],
    terrain: { mud: .45, water: .35, grass: .2 }, foliage: ['swamp'], foliageWant: .2, swim: true, needsWater: true, nocturnal: true,
    diet: 'spirit', foodCost: 6, danger: 0, strength: 1, enemies: ['sky'],
    lifespan: 600, adultAge: 18, evolve: { to: 'hauntoad', age: 32, happy: .7 }, appeal: 7, call: 'hoot',
    model: { plan: 'quad', c: { b: '#7ad8c0', u: '#d8fff0', h: '#7ad8c0', d: '#1a4a44', a: '#b8a8f0', g: '#b8ffe0', m: '#4aa898' },
      body: [.4, .28, .42], legH: .1, legW: .09, splay: 1, neck: [.02, 10, .2], head: [.42, .28, .3], snout: null, eye: 'cute', eyeSize: 1.2, ears: 'none',
      tail: null, feat: { topEyes: 1, throatGlow: 1, smile: 1, backEmbers: 1 } } });
  C({ id: 'hauntoad', name: 'Hauntoad', ctype: 'ghost', buyable: false, desc: 'A toad the size of a shed, with ghost fire flickering on its back. It only ever blinks one eye at a time, so it is always watching.',
    price: 6000, research: 'creature_lore2', fame: 2, size: 2.0, space: 16, group: [1, 2],
    terrain: { mud: .45, water: .35, grass: .2 }, foliage: ['swamp'], foliageWant: .2, swim: true, needsWater: true, nocturnal: true,
    diet: 'spirit', foodCost: 32, danger: 2, strength: 16, enemies: ['sky'],
    lifespan: 900, adultAge: 30, appeal: 9, call: 'bellow',
    model: { plan: 'quad', c: { b: '#2e4a4a', u: '#7a9a8a', h: '#2e4a4a', d: '#0c1818', a: '#8a6ad8', g: '#9affd8', m: '#1e3434' },
      body: [.7, .46, .7], legH: .16, legW: .16, splay: 1, neck: [.02, 5, .3], head: [.6, .34, .4], snout: null, eye: 'fierce', eyeGlow: '#9affd8', ears: 'none',
      tail: null, feat: { topEyes: 1, throatGlow: 1, bigJaw: 1, gems: 5, backEmbers: 1 } } });

  // WATER (coral reef, aquarium tank): polypip -> krakoral
  C({ id: 'polypip', name: 'Polypip', ctype: 'water', habitat: 'tank', desc: 'A bashful baby octopus with a coral bud for a hat. It changes colour when it is embarrassed, which is always.',
    price: 2600, research: 'exhibit_tank', fame: 1, size: .6, space: 4, group: [2, 5],
    terrain: { water: .9, sand: .1 }, foliageWant: 0, rocksWant: 0, swim: true, needsWater: true,
    diet: 'fish', foodCost: 6, danger: 0, strength: 1, enemies: ['fire', 'electric'],
    lifespan: 440, adultAge: 16, evolve: { to: 'krakoral', age: 30, happy: .7 }, appeal: 7, call: 'squeak',
    model: { plan: 'fish', fluke: 'tent', flippers: 0, c: { b: '#f08ab0', u: '#fbd8e4', h: '#f08ab0', d: '#7a2a4a', a: '#ff6a5a', m: '#c85a8a', g: '#ffe07a' },
      body: [.5, .54, .5], head: null, eye: 'cute', eyeSize: 1.2, dorsal: 0, finC: 'm', tailLen: .5, feat: { coralCrown: 1 } } });
  C({ id: 'krakoral', name: 'Krakoral', ctype: 'water', habitat: 'tank', buyable: false, desc: 'A giant octopus with a whole coral reef growing on its head. Little fish move in and pay their rent in tickles.',
    price: 6400, research: 'exhibit_tank', fame: 1, size: 3.0, space: 22, group: [1, 2],
    terrain: { water: .9, sand: .1 }, foliageWant: 0, rocksWant: 0, swim: true, needsWater: true,
    diet: 'fish', foodCost: 40, danger: 2, strength: 20, enemies: ['fire', 'electric'], predatorOf: ['crab', 'penguin', 'puddlewig'],
    lifespan: 640, adultAge: 30, appeal: 10, call: 'bellow',
    model: { plan: 'fish', fluke: 'tent', flippers: 0, tent: 7, c: { b: '#7a2a6a', u: '#e0a8c8', h: '#7a2a6a', d: '#2a0e28', a: '#ff7a5a', m: '#a84a8a', g: '#7af6e8' },
      body: [.7, .74, .8], head: null, eye: 'fierce', eyeGlow: '#7af6e8', dorsal: 0, finC: 'm', tailLen: .9, feat: { coralCrown: 3, glowSpots: 1 } } });

  // SKY (high cliffs): drizzlekid -> galehorn
  C({ id: 'drizzlekid', name: 'Drizzlekid', ctype: 'sky', desc: 'A mountain kid with a little rain cloud for a fleece. It leaves damp hoofprints and the odd tiny rainbow.',
    price: 2300, research: 'creature_lore', size: .65, space: 5, group: [2, 6],
    terrain: { rock: .45, grass: .4, snow: .15 }, foliage: ['alpine'], foliageWant: .12, rocksWant: .14,
    diet: 'plants', foodCost: 6, danger: 0, strength: 3, enemies: ['ghost', 'electric'],
    lifespan: 480, adultAge: 16, evolve: { to: 'galehorn', age: 28, happy: .7 }, appeal: 6, call: 'squeak',
    model: { plan: 'quad', c: { b: '#8aa0b8', u: '#e8eef4', h: '#8aa0b8', d: '#2a3448', a: '#f6f8ff', m: '#5a6a88', g: '#ffe87a' },
      body: [.3, .3, .46], legH: .2, legW: .07, neck: [.08, 45, .14], head: [.26, .24, .26], snout: [.12, .1, .1], eye: 'cute', ears: 'pointy',
      tail: { len: .1, w: .04, droop: -.6 }, hornK: .4, feat: { horns: 'ibex', cloudBack: 1, hooves: 1 } } });
  C({ id: 'galehorn', name: 'Galehorn', ctype: 'sky', buyable: false, desc: 'A great cliff ram wrapped in storm cloud. When it charges, the wind gets there first.',
    price: 5200, research: 'creature_lore', size: 2.0, space: 16, group: [1, 3],
    terrain: { rock: .45, grass: .4, snow: .15 }, foliage: ['alpine'], foliageWant: .12, rocksWant: .14,
    diet: 'plants', foodCost: 30, danger: 2, strength: 24, enemies: ['ghost', 'electric'],
    lifespan: 560, adultAge: 26, appeal: 8, call: 'bellow',
    model: { plan: 'quad', c: { b: '#4a5a7a', u: '#b8c4d8', h: '#4a5a7a', d: '#161c2e', a: '#f6f8ff', m: '#d8dcec', g: '#ffe87a' },
      body: [.42, .44, .8], legH: .4, legW: .1, neck: [.2, 48, .2], head: [.2, .22, .32], snout: [.14, .12, .12], eye: 'fierce', eyeGlow: '#ffe87a', ears: 'small',
      tail: { len: .14, w: .05, droop: -.4 }, hornK: 1.1, hornGlow: 1, feat: { horns: 'ibex', cloudRuff: 1, cloudBack: 1, beard: 1, hooves: 1 } } });

  // GRASS (marsh): reedling -> marshspire
  C({ id: 'reedling', name: 'Reedling', ctype: 'grass', desc: 'A leggy marsh chick with a cattail growing out of its head. It stands very still and hopes you think it is a plant.',
    price: 1700, research: 'creature_lore', size: .7, space: 4, group: [2, 6],
    terrain: { mud: .4, water: .3, grass: .3 }, foliage: ['swamp'], foliageWant: .22, swim: true, needsWater: true,
    diet: 'insects', foodCost: 5, danger: 0, strength: 2, enemies: ['fire'],
    lifespan: 460, adultAge: 16, evolve: { to: 'marshspire', age: 28, happy: .7 }, appeal: 6, call: 'chirp',
    model: { plan: 'bird', c: { b: '#8ab85a', u: '#eef0c0', h: '#8ab85a', d: '#6a5a2a', a: '#e8c24a', m: '#4a8a3a', g: '#fff07a' },
      body: [.36, .36, .38], legH: .3, neck: [.1, 65, .09], head: [.28, .26, .26], eye: 'cute', eyeSize: 1.1, wing: .24, feat: { beak: 'a', reedCrest: 1 } } });
  C({ id: 'marshspire', name: 'Marshspire', ctype: 'grass', buyable: false, desc: 'A heron as tall as a lamp post, with reeds for a crest and wings like lily pads. Frogs queue up for a ride.',
    price: 4800, research: 'creature_lore', size: 2.4, space: 14, group: [1, 3],
    terrain: { mud: .4, water: .3, grass: .3 }, foliage: ['swamp'], foliageWant: .22, swim: true, needsWater: true,
    diet: 'fish', foodCost: 28, danger: 1, strength: 10, enemies: ['fire'],
    lifespan: 600, adultAge: 26, appeal: 8, call: 'honk',
    model: { plan: 'bird', c: { b: '#3a7a4a', u: '#e0eac0', h: '#3a7a4a', d: '#5a4a22', a: '#e8c24a', m: '#5aa83a', g: '#ffb0d0' },
      body: [.34, .36, .56], legH: .8, neck: [.6, 72, .07], head: [.15, .15, .2], eye: 'fierce', eyeGlow: '#fff07a', wing: .7, feat: { longBeak: 1, reedCrest: 3, longTail: 2 } } });

  /* ---------------- dinosaurs (from the fossil lab) ---------------- */
  const D = (o) => add(Object.assign({ theme: 'dino', buyable: false, research: 'paleo', lifespan: 600, foliage: ['jungle', 'swamp'],
    breed: { kind: 'egg', every: 28, litter: [1, 2], incubate: 18 } }, o));

  D({ id: 'trex', name: 'T. rex', desc: 'The tyrant king itself. Big teeth, tiny arms, enormous crowds.',
    price: 40000, research: 'paleo_big', fame: 2, size: 4.6, space: 36, group: [1, 2],
    terrain: { dirt: .4, grass: .3, rock: .2, mud: .1 }, foliageWant: .1, rocksWant: .1,
    diet: 'meat', foodCost: 60, danger: 3, strength: 50, enemies: ['spino', 'dino'], predatorOf: HERBIVORES.concat(['triceratops', 'stegosaurus', 'brachio', 'ankylo', 'elephant', 'hippo', 'gorilla']),
    lifespan: 650, adultAge: 40, appeal: 10, call: 'roar',
    model: { plan: 'biped', c: { b: '#5a6a3a', u: '#b8a878', h: '#5a6a3a', d: '#2a2a1a', a: '#3a4a2a', m: '#8a5a3a' },
      body: [.5, .5, .78], legH: .5, legW: .16, neck: [.16, 30, .26], head: [.32, .3, .56], arms: .14, eye: 'fierce', eyeGlow: '#f4c430',
      tail: { len: 1.2, w: .22, droop: .05 }, stripes: { c: 'a', f: 18, thr: .6 }, feat: { bigJaw: 1, teeth: 2, brow: 1 } } });
  D({ id: 'triceratops', name: 'Triceratops', desc: 'Three horns, one giant frill and absolutely zero patience for bullies.',
    price: 18000, size: 3.4, space: 24, group: [2, 5],
    terrain: { grass: .5, dirt: .3, rock: .2 }, foliageWant: .15,
    diet: 'plants', foodCost: 40, danger: 2, strength: 30, enemies: ['trex'],
    adultAge: 35, appeal: 9, call: 'bellow',
    model: { plan: 'quad', c: { b: '#7a8a5a', u: '#c8c09a', h: '#8a9a62', d: '#3a3a2a', a: '#f4eedc', m: '#c8642a' },
      body: [.56, .52, .9], legH: .26, legW: .17, legShape: 'cyl', neck: [.06, 5, .3], head: [.34, .3, .42], snout: null, eye: 'calm', ears: 'none',
      tail: { len: .55, w: .14, droop: .15 }, feat: { frill: 1, horns: 'tri', beakJaw: 1 } } });
  D({ id: 'stegosaurus', name: 'Stegosaurus', desc: 'Plates down its back, spikes on its tail and a brain the size of a walnut.',
    price: 16000, size: 3.6, space: 24, group: [2, 5],
    terrain: { grass: .5, dirt: .3, mud: .2 }, foliageWant: .15,
    diet: 'plants', foodCost: 35, danger: 2, strength: 26, enemies: ['trex'],
    adultAge: 35, appeal: 8, call: 'grunt',
    model: { plan: 'quad', c: { b: '#6a8a6a', u: '#c8c8a0', h: '#6a8a6a', d: '#2a3a2a', a: '#d8642a', m: '#e8d8b0' },
      body: [.5, .56, .9], legH: .3, legW: .15, legShape: 'cyl', frontLift: -.14, neck: [.2, -10, .16], head: [.14, .14, .26], snout: null, eye: 'calm', eyeSize: .7, ears: 'none',
      tail: { len: .8, w: .16, droop: -.1, thagomizer: 1 }, feat: { plates: 1 } } });
  D({ id: 'raptor', name: 'Velociraptor', desc: 'Clever, quick and always hunting in packs. Check the fences twice.',
    price: 15000, size: 1.7, space: 10, group: [3, 6],
    terrain: { grass: .4, dirt: .4, rock: .2 }, foliageWant: .12, rocksWant: .08,
    diet: 'meat', foodCost: 20, danger: 3, strength: 18, enemies: ['dino'], predatorOf: HERBIVORES.concat(['pachy']),
    adultAge: 22, breed: { kind: 'egg', every: 22, litter: [1, 3], incubate: 18 }, appeal: 9, call: 'screech',
    model: { plan: 'biped', c: { b: '#a87a4a', u: '#e8d4a8', h: '#a87a4a', d: '#2a1a10', a: '#5a3a2a', m: '#2a6a8a' },
      body: [.26, .28, .56], legH: .38, legW: .08, neck: [.18, 45, .1], head: [.14, .14, .34], arms: .22, eye: 'fierce', eyeGlow: '#f4c430',
      tail: { len: .9, w: .1, droop: -.05 }, stripes: { c: 'a', f: 30, thr: .5 }, feat: { teeth: 1, featherCrest: 1, sickleClaw: 1 } } });
  D({ id: 'brachio', name: 'Brachiosaurus', desc: 'Tall as a four-story building and gentle as a lamb. Guests crane their necks all day.',
    price: 30000, fame: 1, size: 6.5, space: 40, group: [1, 4],
    terrain: { grass: .6, dirt: .2, water: .2 }, foliage: ['jungle'], foliageWant: .25, needsWater: true,
    diet: 'plants', foodCost: 60, danger: 1, strength: 40, enemies: [],
    lifespan: 850, adultAge: 40, breed: { kind: 'egg', every: 30, litter: [1, 2], incubate: 20 }, appeal: 10, call: 'bellow',
    model: { plan: 'quad', c: { b: '#7a8aa0', u: '#b8c0c8', h: '#7a8aa0', d: '#3a4250', a: '#5a6a80', m: '#5a6a80' },
      body: [.52, .56, .88], legH: .46, legW: .22, legShape: 'cyl', frontLift: .26, neck: [1.4, 62, .16], head: [.16, .16, .28], snout: null, eye: 'calm', eyeSize: .7, ears: 'none',
      tail: { len: .9, w: .15, droop: .3 }, feat: { noseCrest: 1 } } });
  D({ id: 'ankylo', name: 'Ankylosaurus', desc: 'A walking tank with a tail club that can knock over a T. rex.',
    price: 14000, size: 3.0, space: 20, group: [1, 3],
    terrain: { dirt: .4, rock: .3, grass: .3 }, foliageWant: .12, rocksWant: .12,
    diet: 'plants', foodCost: 30, danger: 2, strength: 28, enemies: ['trex'],
    adultAge: 32, appeal: 7, call: 'grunt',
    model: { plan: 'quad', c: { b: '#8a7a5a', u: '#c8b88a', h: '#8a7a5a', d: '#3a3020', a: '#5a4a32', m: '#d8c8a0' },
      body: [.66, .36, .9], legH: .18, legW: .15, legShape: 'cyl', neck: [.04, 0, .24], head: [.26, .2, .26], snout: null, eye: 'calm', eyeSize: .7, ears: 'none',
      tail: { len: .6, w: .12, droop: .05, club: 1 }, feat: { armor: 1, horns: 'cheek' } } });
  D({ id: 'parasaur', name: 'Parasaurolophus', desc: 'Its long head crest works like a trumpet. Herds honk to each other all day.',
    price: 12000, size: 3.4, space: 18, group: [3, 8],
    terrain: { grass: .5, mud: .2, water: .3 }, foliageWant: .15, needsWater: true,
    diet: 'plants', foodCost: 30, danger: 1, strength: 18, enemies: ['trex', 'raptor'],
    adultAge: 30, breed: { kind: 'egg', every: 24, litter: [1, 3], incubate: 18 }, appeal: 7, call: 'honk',
    model: { plan: 'biped', c: { b: '#5a8a7a', u: '#d8d0a8', h: '#5a8a7a', d: '#2a3a32', a: '#d8642a', m: '#d8642a' },
      body: [.42, .46, .72], legH: .48, legW: .13, neck: [.26, 45, .16], head: [.18, .18, .32], arms: .24, eye: 'calm', eyeSize: .8,
      tail: { len: .9, w: .14, droop: .1 }, stripes: { c: 'a', f: 22, thr: .7 }, feat: { tubeCrest: 1, duckBill: 1 } } });
  D({ id: 'spino', name: 'Spinosaurus', desc: 'A river giant with a huge sail on its back. It fishes, it swims, it terrifies.',
    price: 38000, research: 'paleo_big', fame: 2, size: 5.0, space: 36, group: [1, 2],
    terrain: { water: .4, mud: .3, sand: .3 }, foliage: ['swamp', 'jungle'], foliageWant: .1, swim: true, needsWater: true,
    diet: 'fish', foodCost: 55, danger: 3, strength: 46, enemies: ['trex', 'dino'], predatorOf: HERBIVORES.concat(['hippo', 'penguin']),
    lifespan: 650, adultAge: 40, appeal: 10, call: 'growl',
    model: { plan: 'biped', c: { b: '#4a5a62', u: '#c8b898', h: '#4a5a62', d: '#1a2228', a: '#c8642a', m: '#d8542a' },
      body: [.42, .46, .86], legH: .42, legW: .14, neck: [.22, 30, .18], head: [.2, .2, .6], arms: .26, eye: 'fierce', eyeGlow: '#f4c430',
      tail: { len: 1.2, w: .16, droop: .05 }, feat: { sail: 1, teeth: 2, crocJaw: 1 } } });
  D({ id: 'pachy', name: 'Pachycephalosaurus', desc: 'Its skull is ten inches thick, which explains all the headbutting.',
    price: 9000, size: 2.0, space: 10, group: [2, 6],
    terrain: { rock: .4, dirt: .3, grass: .3 }, foliageWant: .1, rocksWant: .12,
    diet: 'plants', foodCost: 18, danger: 1, strength: 16, enemies: ['pachy'],
    adultAge: 24, breed: { kind: 'egg', every: 22, litter: [1, 3], incubate: 16 }, appeal: 7, call: 'grunt',
    model: { plan: 'biped', c: { b: '#8a6a4a', u: '#d8c8a0', h: '#8a6a4a', d: '#2a2018', a: '#5a4030', m: '#e8d8b0' },
      body: [.36, .38, .6], legH: .42, legW: .12, neck: [.16, 40, .14], head: [.22, .22, .26], arms: .16, eye: 'calm',
      tail: { len: .75, w: .11, droop: 0 }, feat: { dome: 1 } } });
  D({ id: 'dilopho', name: 'Dilophosaurus', desc: 'Two bony crests and a neck frill it flashes when it is cross. Do not get it cross.',
    price: 13000, size: 2.8, space: 12, group: [1, 3],
    terrain: { mud: .3, grass: .5, water: .2 }, foliageWant: .15, needsWater: true,
    diet: 'meat', foodCost: 22, danger: 2, strength: 20, enemies: ['trex', 'raptor'], predatorOf: ['penguin', 'redpanda', 'zebra', 'pachy', 'sproutle', 'puddlewig'],
    adultAge: 28, appeal: 8, call: 'hiss',
    model: { plan: 'biped', c: { b: '#6a7a3a', u: '#d8d0a0', h: '#6a7a3a', d: '#2a2a1a', a: '#d8a82a', m: '#d84a2a' },
      body: [.32, .34, .64], legH: .44, legW: .11, neck: [.24, 45, .12], head: [.17, .17, .34], arms: .2, eye: 'fierce', eyeGlow: '#f4c430',
      tail: { len: .95, w: .11, droop: 0 }, stripes: { c: 'a', f: 26, thr: .6 }, feat: { twinCrests: 1, neckFrill: 1, teeth: 1 } } });


  /* ---- more dinosaurs and prehistoric reptiles (v3) ---- */
  D({ id: 'compy', name: 'Compsognathus', desc: 'A dinosaur the size of a chicken. One is adorable. Twelve is a lot.',
    price: 9500, size: .9, space: 4, group: [4, 10],
    terrain: { grass: .4, dirt: .4, sand: .2 }, foliageWant: .15,
    diet: 'insects', foodCost: 6, danger: 0, strength: 3, enemies: [],
    adultAge: 14, breed: { kind: 'egg', every: 18, litter: [2, 4], incubate: 14 }, appeal: 6, call: 'chirp',
    model: { plan: 'biped', c: { b: '#8ab04a', u: '#f0e8b0', h: '#8ab04a', d: '#2a3018', a: '#4a6a2a', m: '#e8c23a' },
      body: [.2, .2, .44], legH: .28, legW: .06, neck: [.2, 52, .07], head: [.11, .11, .2], arms: .14, eye: 'cute', eyeSize: .9,
      tail: { len: .7, w: .07, droop: -.05 }, stripes: { c: 'a', f: 36, thr: .5 }, feat: {} } });
  D({ id: 'gallimimus', name: 'Gallimimus', desc: 'Built like an ostrich and twice as fast. The whole flock turns at once, like birds.',
    price: 11000, size: 2.6, space: 10, group: [4, 10],
    terrain: { savanna: .5, grass: .3, dirt: .2 }, foliage: ['savanna', 'jungle'], foliageWant: .1,
    diet: 'plants', foodCost: 16, danger: 1, strength: 10, enemies: [],
    adultAge: 22, breed: { kind: 'egg', every: 22, litter: [1, 3], incubate: 16 }, appeal: 7, call: 'honk',
    model: { plan: 'biped', c: { b: '#d8a05a', u: '#f2e2b8', h: '#5a8ab0', d: '#2a2018', a: '#a8703a', m: '#5a8ab0' },
      body: [.3, .3, .6], legH: .56, legW: .08, neck: [.52, 62, .08], head: [.11, .11, .24], arms: .22, eye: 'calm', eyeSize: 1.2,
      tail: { len: .85, w: .09, droop: -.02 }, feat: { beakJaw: 1 } } });
  D({ id: 'styraco', name: 'Styracosaurus', desc: 'One big nose horn and a crown of spikes. It looks like it is always dressed for a parade.',
    price: 17000, size: 3.0, space: 22, group: [2, 5],
    terrain: { grass: .5, dirt: .3, savanna: .2 }, foliageWant: .15,
    diet: 'plants', foodCost: 36, danger: 2, strength: 28, enemies: ['trex', 'allosaurus', 'carnotaurus'],
    adultAge: 34, appeal: 8, call: 'bellow',
    model: { plan: 'quad', c: { b: '#a8603a', u: '#e0c8a0', h: '#b46c42', d: '#3a2418', a: '#f4eedc', m: '#3a6a8a' },
      body: [.52, .48, .84], legH: .24, legW: .16, legShape: 'cyl', neck: [.06, 5, .3], head: [.3, .27, .4], snout: null, eye: 'calm', ears: 'none',
      tail: { len: .5, w: .13, droop: .15 }, feat: { frill: 1, frillSpikes: 1, horns: 'nose', beakJaw: 1 } } });
  D({ id: 'dimetrodon', name: 'Dimetrodon', desc: 'Older than the dinosaurs, with a sail like a sunrise. It warms up every morning before breakfast.',
    price: 12500, size: 2.6, space: 14, group: [1, 3],
    terrain: { mud: .4, dirt: .3, sand: .3 }, foliage: ['swamp', 'desert'], foliageWant: .1, rocksWant: .08,
    diet: 'meat', foodCost: 22, danger: 2, strength: 18, enemies: ['dilopho'], predatorOf: ['compy', 'penguin', 'redpanda', 'meerkat', 'flamingo', 'sproutle', 'puddlewig', 'turniptoe'],
    adultAge: 26, appeal: 8, call: 'hiss',
    model: { plan: 'quad', c: { b: '#4a5a4a', u: '#c8c09a', h: '#4a5a4a', d: '#1e241e', a: '#e8862a', m: '#f4d23a' },
      body: [.4, .3, .8], legH: .13, legW: .1, splay: 1, neck: [.06, 10, .22], head: [.22, .22, .36], snout: null, eye: 'fierce', ears: 'none',
      tail: { len: .85, w: .14, droop: .12 }, feat: { sail: 1.8, bigJaw: 1, teeth: 2 } } });
  D({ id: 'allosaurus', name: 'Allosaurus', desc: 'The top hunter of its day, with a pair of red crests like angry eyebrows.',
    price: 32000, research: 'paleo_big', fame: 2, size: 4.2, space: 32, group: [1, 3],
    terrain: { dirt: .4, grass: .3, savanna: .2, rock: .1 }, foliageWant: .1, rocksWant: .08,
    diet: 'meat', foodCost: 52, danger: 3, strength: 44, enemies: ['trex', 'spino', 'dino'], predatorOf: HERBIVORES.concat(['stegosaurus', 'styraco', 'ankylo', 'gorilla', 'rhino']),
    lifespan: 640, adultAge: 38, appeal: 10, call: 'roar',
    model: { plan: 'biped', c: { b: '#a8502e', u: '#e8d0a0', h: '#a8502e', d: '#2a1410', a: '#5a2418', m: '#d82a2a' },
      body: [.44, .44, .8], legH: .5, legW: .14, neck: [.22, 38, .2], head: [.25, .24, .48], arms: .26, eye: 'fierce', eyeGlow: '#f4c430',
      tail: { len: 1.15, w: .19, droop: .02 }, stripes: { c: 'a', f: 22, thr: .5 }, feat: { bigJaw: 1, teeth: 2, browHorns: 1 } } });
  D({ id: 'carnotaurus', name: 'Carnotaurus', desc: 'The "meat-eating bull": two horns, a sprinter\'s legs and the tiniest arms in the business.',
    price: 26000, research: 'paleo_big', fame: 1, size: 3.8, space: 28, group: [1, 2],
    terrain: { savanna: .4, dirt: .4, grass: .2 }, foliage: ['savanna', 'jungle'], foliageWant: .1,
    diet: 'meat', foodCost: 44, danger: 3, strength: 40, enemies: ['dino'], predatorOf: HERBIVORES.concat(['pachy', 'parasaur']),
    adultAge: 34, appeal: 9, call: 'growl',
    model: { plan: 'biped', c: { b: '#6a2e3a', u: '#d8b8a0', h: '#6a2e3a', d: '#1e0e12', a: '#3e1a22', m: '#e8dcc0' },
      body: [.42, .44, .74], legH: .56, legW: .13, neck: [.18, 42, .2], head: [.26, .28, .34], arms: .07, eye: 'fierce', eyeGlow: '#f4c430',
      tail: { len: 1.1, w: .17, droop: 0 }, patches: { c: 'a', f: 13 }, feat: { horns: 'bull', bigJaw: 1, teeth: 1 } } });
  D({ id: 'diplodocus', name: 'Diplodocus', desc: 'Longer than three buses, with a tail it cracks like a whip. Mind the back row.',
    price: 34000, research: 'paleo_big', fame: 1, size: 7.5, space: 44, group: [2, 4],
    terrain: { grass: .6, mud: .2, water: .2 }, foliage: ['jungle'], foliageWant: .25, needsWater: true,
    diet: 'plants', foodCost: 62, danger: 1, strength: 38, enemies: [],
    lifespan: 850, adultAge: 40, breed: { kind: 'egg', every: 30, litter: [1, 2], incubate: 20 }, appeal: 10, call: 'bellow',
    model: { plan: 'quad', c: { b: '#9a8a5a', u: '#d8d0a8', h: '#9a8a5a', d: '#3a3420', a: '#6a5a34', m: '#6a5a34' },
      body: [.46, .48, .86], legH: .36, legW: .18, legShape: 'cyl', frontLift: -.05, neck: [1.25, 26, .14], head: [.13, .12, .26], snout: null, eye: 'calm', eyeSize: .7, ears: 'none',
      tail: { len: 1.9, w: .14, droop: .08 }, stripes: { c: 'a', f: 14, thr: .65 }, feat: { backRidge: 1 } } });
  D({ id: 'therizino', name: 'Therizinosaurus', desc: 'A pot-bellied leaf eater with claws as long as baseball bats. It only wants the top branches.',
    price: 24000, research: 'paleo_big', size: 4.4, space: 26, group: [1, 3],
    terrain: { grass: .6, dirt: .2, mud: .2 }, foliage: ['jungle'], foliageWant: .25,
    diet: 'plants', foodCost: 40, danger: 2, strength: 30, enemies: ['trex', 'allosaurus', 'carnotaurus'],
    adultAge: 34, appeal: 9, call: 'screech',
    model: { plan: 'biped', c: { b: '#6a6a72', u: '#c8c4b0', h: '#6a6a72', d: '#24242a', a: '#44444c', m: '#2aa8a0' },
      body: [.5, .58, .68], legH: .44, legW: .14, neck: [.62, 64, .11], head: [.13, .13, .26], arms: .42, armClaws: 3.2, eye: 'calm',
      tail: { len: .6, w: .15, droop: .1 }, feat: { beakJaw: 1, brushMane: 1 } } });
  D({ id: 'pteranodon', name: 'Pteranodon', habitat: 'aviary', desc: 'A flying reptile with wings as wide as a small plane and a crest like a weather vane.',
    price: 14000, research: 'exhibit_aviary', size: 1.8, space: 12, group: [2, 5],
    terrain: { rock: .5, grass: .3, sand: .2 }, foliage: ['jungle', 'alpine'], foliageWant: .08, rocksWant: .15,
    diet: 'fish', foodCost: 20, danger: 1, strength: 8, enemies: [], predatorOf: ['macaw'],
    adultAge: 24, breed: { kind: 'egg', every: 24, litter: [1, 2], incubate: 16 }, appeal: 9, call: 'screech',
    model: { plan: 'bird', wingStyle: 'membrane', c: { b: '#c8a878', u: '#f0e4c8', h: '#c8a878', d: '#5a4630', a: '#f0d890', m: '#c8442a' },
      body: [.3, .3, .5], legH: .14, neck: [.24, 50, .09], head: [.14, .14, .24], eye: 'calm', eyeSize: 1.1, ears: 'none', wing: .95, wingC: 'a', feat: { longBeak: 1, headCrest: 1 } } });
  D({ id: 'mosasaurus', name: 'Mosasaurus', habitat: 'tank', desc: 'The sea monster that ruled the oceans while T. rex ruled the land. Splash zone: everywhere.',
    price: 42000, research: 'exhibit_tank', fame: 2, size: 5.5, space: 36, group: [1, 2],
    terrain: { water: .9, sand: .1 }, foliage: [], foliageWant: 0, rocksWant: 0, swim: true, needsWater: true,
    diet: 'fish', foodCost: 58, danger: 3, strength: 30, enemies: ['spino', 'leviathorn', 'tidewyrm'], predatorOf: ['dolphin', 'guppling', 'penguin', 'puddlewig', 'glowgill'],
    lifespan: 700, adultAge: 40, breed: { kind: 'egg', every: 30, litter: [1, 1], incubate: 20 }, appeal: 10, call: 'bellow',
    model: { plan: 'fish', fluke: 'v', flippers: 4, c: { b: '#3a5a5a', u: '#d0d8c0', h: '#3a5a5a', d: '#142424', a: '#1e3a3a', m: '#2a4a4a' },
      body: [.5, .46, 1.4], head: [.34, .3, .7], eye: 'fierce', eyeGlow: '#f4c430', dorsal: 0, tailLen: .8, flukeW: .7,
      stripes: { c: 'a', f: 12, thr: .5 }, feat: { crocJaw: 1, teeth: 2, backRidge: 1 } } });

  /* ---- more dinosaurs and prehistoric reptiles (v4) ---- */
  D({ id: 'protoceratops', name: 'Protoceratops', desc: 'A sheep-sized cousin of Triceratops with a frill and no horns. It makes up for it with attitude.',
    price: 9000, size: 1.5, space: 8, group: [3, 8],
    terrain: { sand: .5, dirt: .3, savanna: .2 }, foliage: ['desert', 'savanna'], foliageWant: .08,
    diet: 'plants', foodCost: 10, danger: 0, strength: 8, enemies: ['raptor'],
    adultAge: 18, breed: { kind: 'egg', every: 20, litter: [1, 3], incubate: 14 }, appeal: 6, call: 'grunt',
    model: { plan: 'quad', c: { b: '#c8a060', u: '#ecd8a8', h: '#d0a868', d: '#3a2a18', a: '#f4eedc', m: '#b85a3a' },
      body: [.44, .4, .7], legH: .2, legW: .12, legShape: 'cyl', neck: [.05, 5, .26], head: [.28, .26, .36], snout: null, eye: 'calm', ears: 'none',
      tail: { len: .5, w: .12, droop: .2 }, feat: { frill: 1, beakJaw: 1 } } });
  D({ id: 'iguanodon', name: 'Iguanodon', desc: 'One of the first dinosaurs ever discovered. It gives everyone a thumbs-up, because its thumbs are spikes.',
    price: 11500, size: 3.6, space: 20, group: [2, 6],
    terrain: { grass: .6, dirt: .2, mud: .2 }, foliageWant: .18,
    diet: 'plants', foodCost: 32, danger: 1, strength: 20, enemies: ['trex', 'allosaurus', 'giganoto'],
    adultAge: 30, breed: { kind: 'egg', every: 24, litter: [1, 3], incubate: 18 }, appeal: 7, call: 'bellow',
    model: { plan: 'biped', c: { b: '#5a7a4a', u: '#d8d4a0', h: '#5a7a4a', d: '#26301c', a: '#3a5230', m: '#3a5230' },
      body: [.44, .48, .78], legH: .46, legW: .14, neck: [.3, 42, .17], head: [.17, .19, .36], arms: .36, armClaws: 1.6, eye: 'calm', eyeSize: .8,
      tail: { len: 1.0, w: .16, droop: .08 }, stripes: { c: 'a', f: 16, thr: .6 }, feat: { beakJaw: 1, backRidge: 1 } } });
  D({ id: 'kentrosaurus', name: 'Kentrosaurus', desc: 'The prickly little cousin of Stegosaurus: plates at the front, long spikes at the back and one on each shoulder for luck.',
    price: 15000, size: 2.8, space: 18, group: [2, 5],
    terrain: { grass: .4, dirt: .3, savanna: .3 }, foliageWant: .14,
    diet: 'plants', foodCost: 28, danger: 2, strength: 24, enemies: ['trex', 'allosaurus'],
    adultAge: 30, appeal: 8, call: 'grunt',
    model: { plan: 'quad', c: { b: '#8a6a3e', u: '#d8c898', h: '#8a6a3e', d: '#2e2414', a: '#3a5a6a', m: '#ece0c0' },
      body: [.44, .48, .84], legH: .26, legW: .13, legShape: 'cyl', frontLift: -.1, neck: [.2, -5, .14], head: [.13, .13, .24], snout: null, eye: 'calm', eyeSize: .7, ears: 'none',
      tail: { len: .8, w: .14, droop: -.05, thagomizer: 1 }, feat: { kentro: 1 } } });
  D({ id: 'troodon', name: 'Troodon', desc: 'Huge eyes, a big brain and a habit of hunting after dark. It has worked out how the gate latch works and is being polite about it.',
    price: 12000, fame: 1, size: 1.4, space: 8, group: [2, 6],
    terrain: { grass: .5, dirt: .3, snow: .2 }, foliage: ['jungle', 'alpine'], foliageWant: .15, nocturnal: true,
    diet: 'meat', foodCost: 12, danger: 2, strength: 10, enemies: ['raptor'], predatorOf: ['compy', 'meerkat', 'redpanda', 'fennec', 'crab', 'sproutle', 'turniptoe'],
    adultAge: 18, breed: { kind: 'egg', every: 20, litter: [1, 3], incubate: 14 }, appeal: 8, call: 'chirp',
    model: { plan: 'biped', c: { b: '#4a5a7a', u: '#d8dce8', h: '#4a5a7a', d: '#161c2c', a: '#2a3450', m: '#e8e4d0' },
      body: [.24, .26, .5], legH: .36, legW: .07, neck: [.2, 50, .09], head: [.15, .15, .28], arms: .2, eye: 'cute', eyeSize: 1.3,
      tail: { len: .85, w: .09, droop: -.05 }, stripes: { c: 'a', f: 28, thr: .55 }, feat: { featherCrest: 1, sickleClaw: 1, teeth: 1 } } });
  D({ id: 'pachyrhino', name: 'Pachyrhinosaurus', desc: 'A horned dinosaur from the frozen north, with a big bony bump where the nose horn should be. Great for breaking ice. And fences.',
    price: 16500, fame: 1, size: 3.2, space: 22, group: [3, 7],
    terrain: { snow: .45, grass: .35, dirt: .2 }, foliage: ['tundra', 'alpine'], foliageWant: .12,
    diet: 'plants', foodCost: 36, danger: 2, strength: 30, enemies: ['trex', 'allosaurus', 'giganoto'],
    adultAge: 34, appeal: 8, call: 'bellow',
    model: { plan: 'quad', c: { b: '#6a7688', u: '#d0d4d8', h: '#74808f', d: '#262c36', a: '#f0ece0', m: '#4a5a78' },
      body: [.54, .5, .86], legH: .25, legW: .16, legShape: 'cyl', neck: [.06, 5, .3], head: [.32, .28, .42], snout: null, eye: 'calm', ears: 'none',
      tail: { len: .5, w: .13, droop: .15 }, feat: { frill: 1, boss: 1, beakJaw: 1 } } });
  D({ id: 'amargasaurus', name: 'Amargasaurus', desc: 'A small long-neck with two rows of tall spines down its neck, like a punk haircut that never went out of style.',
    price: 23000, research: 'paleo_big', fame: 1, size: 4.6, space: 28, group: [2, 4],
    terrain: { grass: .5, savanna: .3, water: .2 }, foliage: ['jungle', 'savanna'], foliageWant: .2, needsWater: true,
    diet: 'plants', foodCost: 44, danger: 1, strength: 28, enemies: ['giganoto', 'carnotaurus'],
    lifespan: 750, adultAge: 36, appeal: 9, call: 'bellow',
    model: { plan: 'quad', c: { b: '#b87a4a', u: '#e8d8a8', h: '#b87a4a', d: '#3a2414', a: '#7a3a2a', m: '#f0c850' },
      body: [.44, .46, .8], legH: .34, legW: .16, legShape: 'cyl', neck: [.75, 34, .15], head: [.14, .13, .26], snout: null, eye: 'calm', eyeSize: .7, ears: 'none',
      tail: { len: 1.3, w: .14, droop: .1 }, stripes: { c: 'a', f: 16, thr: .6 }, feat: { neckSpines: 1, backRidge: 1 } } });
  D({ id: 'baryonyx', name: 'Baryonyx', desc: 'A fishing dinosaur with a crocodile smile and a hook claw on each hand. It stands in the shallows all day like a very scary heron.',
    price: 22000, research: 'paleo_big', fame: 1, size: 3.6, space: 24, group: [1, 3],
    terrain: { water: .35, mud: .35, grass: .3 }, foliage: ['swamp', 'jungle'], foliageWant: .12, swim: true, needsWater: true,
    diet: 'fish', foodCost: 38, danger: 3, strength: 34, enemies: ['spino', 'trex', 'dino'], predatorOf: HERBIVORES.concat(['seaotter', 'crab']),
    adultAge: 32, appeal: 9, call: 'hiss',
    model: { plan: 'biped', c: { b: '#4a6a5a', u: '#d8d0a0', h: '#4a6a5a', d: '#182420', a: '#2a4438', m: '#e8b83a' },
      body: [.38, .4, .8], legH: .44, legW: .12, neck: [.26, 36, .15], head: [.17, .16, .52], arms: .32, armClaws: 2.2, eye: 'fierce', eyeGlow: '#f4c430',
      tail: { len: 1.15, w: .15, droop: .04 }, stripes: { c: 'a', f: 20, thr: .5 }, feat: { crocJaw: 1, teeth: 2, backRidge: 1 } } });
  D({ id: 'giganoto', name: 'Giganotosaurus', desc: 'Even longer than T. rex, and it knows it. Hatch one and the whole town hears about your zoo.',
    price: 44000, research: 'paleo_big', fame: 3, size: 4.9, space: 38, group: [1, 2],
    terrain: { savanna: .35, dirt: .35, grass: .2, rock: .1 }, foliage: ['savanna', 'jungle'], foliageWant: .1, rocksWant: .08,
    diet: 'meat', foodCost: 62, danger: 3, strength: 50, enemies: ['trex', 'spino', 'allosaurus', 'dino'],
    predatorOf: HERBIVORES.concat(['brachio', 'diplodocus', 'amargasaurus', 'kentrosaurus', 'pachyrhino', 'elephant', 'rhino', 'hippo']),
    lifespan: 650, adultAge: 40, appeal: 10, call: 'roar',
    model: { plan: 'biped', c: { b: '#7a3a2a', u: '#d8c8a0', h: '#7a3a2a', d: '#1e0e0a', a: '#2a1a16', m: '#e8a83a' },
      body: [.48, .48, .86], legH: .5, legW: .15, neck: [.2, 32, .24], head: [.28, .27, .6], arms: .2, eye: 'fierce', eyeGlow: '#f4c430',
      tail: { len: 1.3, w: .21, droop: .04 }, patches: { c: 'a', f: 10 }, feat: { bigJaw: 1, teeth: 2, backRidge: 1, brow: 1 } } });
  D({ id: 'titanoboa', name: 'Titanoboa', desc: 'The biggest snake that ever lived: as long as a bus and as wide as a doorway. It is in no hurry at all.',
    price: 27000, research: 'paleo_big', fame: 2, size: 5.4, space: 26, group: [1, 2],
    terrain: { water: .4, mud: .35, grass: .25 }, foliage: ['swamp', 'jungle'], foliageWant: .15, swim: true, needsWater: true,
    diet: 'meat', foodCost: 40, danger: 3, strength: 26, enemies: ['spino', 'baryonyx', 'crocodile'], predatorOf: HERBIVORES.concat(['crocodile', 'anaconda', 'seaotter']),
    lifespan: 700, adultAge: 34, appeal: 9, call: 'hiss',
    model: { plan: 'serpent', noTailFin: 1, c: { b: '#6a4a2a', u: '#e0c88a', h: '#6a4a2a', d: '#1e140a', a: '#2e2010', m: '#2e2010' },
      segs: 7, r: .22, head: [.34, .22, .44], eye: 'fierce', eyeGlow: '#f4c430', patches: { c: 'a', f: 8 }, feat: { teeth: 1 } } });
  D({ id: 'microraptor', name: 'Microraptor', habitat: 'aviary', desc: 'A crow-sized dinosaur with four wings and glossy black feathers. It glides from tree to tree after dark.',
    price: 10500, research: 'exhibit_aviary', size: .9, space: 5, group: [2, 6],
    terrain: { grass: .6, dirt: .25, rock: .15 }, foliage: ['jungle'], foliageWant: .28, nocturnal: true,
    diet: 'insects', foodCost: 6, danger: 0, strength: 2, enemies: [],
    adultAge: 14, breed: { kind: 'egg', every: 18, litter: [1, 3], incubate: 12 }, appeal: 7, call: 'chirp',
    model: { plan: 'bird', c: { b: '#1c1e2c', u: '#2e3450', h: '#1c1e2c', d: '#3a3a40', a: '#3a6ad8', m: '#24284a' },
      body: [.26, .28, .42], legH: .14, neck: [.12, 55, .09], head: [.16, .15, .24], snout: [.1, .07, .12], snoutC: 'b', eye: 'calm', eyeSize: 1.2, ears: 'none', wing: .5,
      tail: { len: .7, w: .07, droop: .05, tuft: 'a' }, feat: { hindWings: 1, featherCrest: 1 } } });
  D({ id: 'quetzal', name: 'Quetzalcoatlus', habitat: 'aviary', desc: 'The largest flying animal of all time: tall as a giraffe on the ground, wide as a small plane in the air.',
    price: 26000, research: 'exhibit_aviary', fame: 2, size: 3.4, space: 24, group: [1, 3],
    terrain: { rock: .4, grass: .4, sand: .2 }, foliage: ['alpine', 'savanna'], foliageWant: .06, rocksWant: .12,
    diet: 'meat', foodCost: 34, danger: 2, strength: 14, enemies: ['pteranodon'], predatorOf: ['macaw', 'compy', 'microraptor', 'barnowl', 'fruitbat', 'meerkat'],
    lifespan: 650, adultAge: 32, breed: { kind: 'egg', every: 30, litter: [1, 1], incubate: 18 }, appeal: 10, call: 'screech',
    model: { plan: 'bird', wingStyle: 'membrane', c: { b: '#e8e4d8', u: '#f6f4ec', h: '#e8e4d8', d: '#4a4640', a: '#e8c450', m: '#3a6a9a' },
      body: [.3, .32, .5], legH: .5, neck: [.7, 66, .08], head: [.14, .14, .26], eye: 'calm', ears: 'none', wing: 1.0, wingC: 'm', feat: { longBeak: 1, headCrest: 1 } } });
  D({ id: 'ichthyosaurus', name: 'Ichthyosaurus', habitat: 'tank', desc: 'A reptile shaped like a dolphin, with eyes the size of dinner plates for hunting in the deep.',
    price: 16000, research: 'exhibit_tank', size: 2.4, space: 14, group: [2, 5],
    terrain: { water: .9, sand: .1 }, foliage: [], foliageWant: 0, rocksWant: 0, swim: true, needsWater: true,
    diet: 'fish', foodCost: 26, danger: 1, strength: 8, enemies: ['mosasaurus'], predatorOf: ['clownfish', 'guppling', 'crab'],
    adultAge: 24, breed: { kind: 'egg', every: 24, litter: [1, 2], incubate: 16 }, appeal: 8, call: 'chirp',
    model: { plan: 'fish', fluke: 'v', flippers: 4, c: { b: '#3e4a66', u: '#e4e8ec', h: '#3e4a66', d: '#141a28', a: '#26304a', m: '#e8c450' },
      body: [.4, .44, 1.1], head: [.32, .32, .4], snout: [.1, .08, .5], snoutC: 'b', eye: 'calm', eyeSize: 2.2, dorsal: .55, tailLen: .5, flukeW: .7,
      stripes: { c: 'a', f: 12, thr: .55 }, feat: { teeth: 1 } } });
  D({ id: 'plesiosaurus', name: 'Plesiosaurus', habitat: 'tank', desc: 'Four flippers, a round body and a neck like a garden hose. Some people say one still lives in a lake in Scotland.',
    price: 24000, research: 'exhibit_tank', fame: 1, size: 4.0, space: 26, group: [1, 3],
    terrain: { water: .9, sand: .1 }, foliage: [], foliageWant: 0, rocksWant: 0, swim: true, needsWater: true,
    diet: 'fish', foodCost: 40, danger: 1, strength: 14, enemies: ['mosasaurus'], predatorOf: ['clownfish', 'guppling', 'penguin', 'crab'],
    lifespan: 700, adultAge: 34, breed: { kind: 'egg', every: 28, litter: [1, 1], incubate: 18 }, appeal: 9, call: 'bellow',
    model: { plan: 'fish', fluke: 'none', flippers: 4, flipLen: .5, c: { b: '#4a7a8a', u: '#e8e8d0', h: '#4a7a8a', d: '#16282e', a: '#2e5a68', m: '#2e5a68' },
      body: [.56, .46, .9], neck: [.9, 22, .13], head: [.15, .13, .24], eye: 'calm', dorsal: 0, tailLen: .45, patches: { c: 'a', f: 9 }, feat: { teeth: 1 } } });

  /* Menu order: animals, then creatures (base forms, then evolved), then dinosaurs. */
  const ids = Object.keys(SP);
  const base = ids.filter(id => SP[id].theme === 'creature' && SP[id].evolve);
  CC.SPECIES_ORDER = [].concat(
    ids.filter(id => SP[id].theme === 'animal'),
    base, base.map(id => SP[id].evolve.to),
    ids.filter(id => SP[id].theme === 'dino'));
})();
