/* Nibble Nook: everything you can collect that is not a fish. Exposes window.NN_FINDINFO and window.NN_FINDS.
   Shells and beach finds, bugs, sea creatures and treasures.
   Ids are stable once shipped (saves use them). All names, designs and facts are original. */
(function () {
  'use strict';

  var INFO = {
    kinds: { shell: 'Shells & Beach Finds', bug: 'Bugs', creature: 'Sea Creatures', treasure: 'Treasures' },
    rarities: ['Common', 'Uncommon', 'Rare', 'Very rare', 'Legendary'],
    seasons: ['Spring', 'Summer', 'Autumn', 'Winter'],
    parts: ['morning', 'day', 'evening', 'night'],
    weathers: ['sunny', 'cloudy', 'rain', 'storm', 'fog', 'snow'],
    // where each kind can turn up
    wheres: {
      shell: { beach: 'On the sand' },
      bug: { flowers: 'Among flowers', trees: 'On tree trunks', water: 'By the pond and river', grass: 'In the grass', lights: 'Around the lanterns' },
      creature: { tidepool: 'At the waterline', pot_salt: 'Sea crab pot', pot_fresh: 'River or pond crab pot' },
      treasure: { dig: 'Buried treasure', star: 'Meteor nights' }
    },
    // how many of each kind, and of each rarity (common .. legendary), the list must hold
    counts: { shell: 14, bug: 16, creature: 14, treasure: 10 },
    mix: { shell: [6, 4, 2, 1, 1], bug: [6, 5, 3, 1, 1], creature: [6, 4, 2, 1, 1], treasure: [0, 3, 4, 2, 1] },
    priceBands: [[20, 60], [80, 200], [300, 700], [1200, 2500], [4000, 8000]],
    // every art.shape that findart.js has a painter for (kept here so the data can check itself)
    shapes: [
      'scallop', 'spiral', 'cone', 'clam', 'conch', 'cowrie', 'sanddollar', 'seaglass', 'driftwood', 'feather', 'coraltwig', 'tusk',
      'butterfly', 'moth', 'beetle', 'stagbeetle', 'ladybird', 'bee', 'dragonfly', 'skater', 'cricket', 'snail', 'firefly', 'cicada',
      'starfish', 'urchin', 'hermit', 'seasnail', 'anemone', 'crab', 'lobster', 'octopus', 'shrimp', 'nautilus', 'crayfish',
      'coin', 'compass', 'pearl', 'bottleship', 'spyglass', 'crown', 'idol', 'starfrag', 'starheart', 'key'
    ]
  };

  var ALL = [0, 1, 2, 3];
  var ROUGH = ['rain', 'storm'];

  // N(id, name, kind, where, seasons, parts, weather, rarity, price, jumpy, [shape, c1, c2, c3], fact)
  function N(id, name, kind, where, seasons, parts, weather, rarity, price, jumpy, art, fact) {
    return {
      id: id, name: name, kind: kind, rarity: rarity, price: price,
      seasons: seasons, parts: parts, weather: weather, where: where, jumpy: jumpy,
      art: { shape: art[0], c1: art[1], c2: art[2], c3: art[3] },
      fact: fact
    };
  }

  var FINDS = [
    /* ---------------- Shells & beach finds (14) ---------------- */
    N('moon_scallop', 'Moon Scallop', 'shell', 'beach', ALL, 'any', null, 1, 35, 0,
      ['scallop', '#f6d8c0', '#e89a7a', '#fff6e6'],
      'Hold it up at dusk and its ridges look just like moonbeams on the water.'),
    N('butter_clam', 'Butter Clam', 'shell', 'beach', ALL, 'any', null, 1, 25, 0,
      ['clam', '#f3e2a6', '#d9b56a', '#fff6e6'],
      'Smooth as a pat of butter, and just as nice to keep in a warm pocket.'),
    N('twirl_whelk', 'Twirl Whelk', 'shell', 'beach', ALL, 'any', null, 1, 40, 0,
      ['spiral', '#e9c9a0', '#b9794e', '#f7b9a0'],
      'Every twirl is one year of the little builder who used to live inside.'),
    N('sand_penny', 'Sand Penny', 'shell', 'beach', ALL, 'any', null, 1, 45, 0,
      ['sanddollar', '#efe6d2', '#c9b79a', '#a8957a'],
      'Islanders say the sea drops these as change for all the fish it borrows.'),
    N('seafoam_glass', 'Seafoam Glass', 'shell', 'beach', ALL, 'any', null, 1, 50, 0,
      ['seaglass', '#9fdcc4', '#5fb89a', '#e6fbf2'],
      'An old bottle, tumbled by a thousand tides until it felt like a sugared sweet.'),
    N('gull_feather', 'Gull Feather', 'shell', 'beach', [0, 1, 2], ['morning', 'day'], null, 1, 20, 0,
      ['feather', '#f4f1ea', '#8f9aa6', '#d9c8a8'],
      'A gull left it behind as a thank-you for the crumbs, probably.'),
    N('driftwood_knot', 'Driftwood Knot', 'shell', 'beach', ALL, 'any', null, 2, 90, 0,
      ['driftwood', '#c9b49a', '#8f7558', '#e8dcc8'],
      'Nobody knows which far-off forest it floated from, and it is not telling.'),
    N('speckled_cowrie', 'Speckled Cowrie', 'shell', 'beach', [1, 2], 'any', null, 2, 110, 0,
      ['cowrie', '#f1d9b0', '#8a5a3a', '#fff6e6'],
      'Shiny as a polished spoon, with freckles no two shells ever share.'),
    N('candystripe_cone', 'Candystripe Cone', 'shell', 'beach', [0, 1], ['morning', 'day', 'evening'], null, 2, 130, 0,
      ['cone', '#fbeee0', '#e0607a', '#f6c9b0'],
      'It looks so much like a sweet that Barnaby keeps one away from the jar.'),
    N('frost_tusk', 'Frost Tusk Shell', 'shell', 'beach', [2, 3], 'any', null, 2, 150, 0,
      ['tusk', '#e6f0f4', '#9fc0d0', '#ffffff'],
      'It only washes in once the mornings turn chilly, cold as a tiny icicle.'),
    N('rosy_coral_twig', 'Rosy Coral Twig', 'shell', 'beach', ALL, 'any', ROUGH, 3, 380, 0,
      ['coraltwig', '#f08a8a', '#c85a6a', '#ffe0d6'],
      'Rough waves snap off a sprig now and then and carry it gently to shore.'),
    N('sunrise_conch', 'Sunrise Conch', 'shell', 'beach', [0, 1, 2], ['morning', 'evening'], null, 3, 520, 0,
      ['conch', '#f6c890', '#e08a4a', '#ff9fa8'],
      'Listen closely and you can hear the sea yawning itself awake.'),
    N('stormblue_glass', 'Stormblue Glass', 'shell', 'beach', ALL, 'any', ROUGH, 4, 1400, 0,
      ['seaglass', '#4a78d8', '#2a4aa0', '#bcd6ff'],
      'Blue this deep only tumbles ashore after the wildest weather.'),
    N('aurora_scallop', 'Aurora Scallop', 'shell', 'beach', [2, 3], ['night'], null, 5, 4500, 0,
      ['scallop', '#8fe0d0', '#9a6ad8', '#f0e6ff'],
      'It shimmers green and violet like winter sky lights folded into a fan.'),

    /* ---------------- Bugs (16) ---------------- */
    // flowers
    N('buttercup_flutter', 'Buttercup Flutter', 'bug', 'flowers', [0, 1, 2], ['morning', 'day'], null, 1, 30, 0.2,
      ['butterfly', '#ffe27a', '#e8a53a', '#fff6e6'],
      'It visits every flower twice, just in case it missed a hello.'),
    N('clover_bumble', 'Clover Bumble', 'bug', 'flowers', [0, 1, 2], ['morning', 'day', 'evening'], null, 1, 35, 0.15,
      ['bee', '#ffd45a', '#5a3d28', '#eaf6ff'],
      'Too round to hurry, it hums the same happy note all day long.'),
    N('marmalade_wing', 'Marmalade Wing', 'bug', 'flowers', [1, 2], ['day', 'evening'], null, 2, 120, 0.45,
      ['butterfly', '#f58a2a', '#3a2a22', '#fff0c8'],
      'Its wings are the colour of toast with far too much marmalade.'),
    // trees
    N('acorn_beetle', 'Acorn Beetle', 'bug', 'trees', ALL, 'any', null, 1, 25, 0.2,
      ['beetle', '#a8703a', '#6e4726', '#e0b070'],
      'It naps on tree trunks all year round, pretending to be an acorn.'),
    N('summer_drummer', 'Summer Drummer', 'bug', 'trees', [1], ['day', 'evening'], null, 2, 140, 0.5,
      ['cicada', '#6fa05a', '#3d6a3a', '#e6f6e0'],
      'Its buzzing song is how the island knows summer has truly arrived.'),
    N('golden_antler_beetle', 'Golden Antler Beetle', 'bug', 'trees', [1], ['night'], null, 5, 4000, 0.95,
      ['stagbeetle', '#f2c230', '#b8801a', '#fff2a8'],
      'It gleams like a dropped coin and vanishes the moment a twig snaps.'),
    // water
    N('ripple_skater', 'Ripple Skater', 'bug', 'water', ALL, 'any', null, 1, 30, 0.3,
      ['skater', '#6a5a4a', '#c9a870', '#bfe6f2'],
      'It walks on water without getting its socks wet, even at the icy edges.'),
    N('ruby_darner', 'Ruby Darner', 'bug', 'water', [0, 1, 2], ['day', 'evening'], null, 3, 320, 0.65,
      ['dragonfly', '#d8402f', '#8a2218', '#ffe6dc'],
      'A red needle stitching the air above the reeds, never dropping a thread.'),
    N('moonglass_dragonfly', 'Moonglass Dragonfly', 'bug', 'water', [0, 1], ['evening', 'night'], null, 4, 1300, 0.85,
      ['dragonfly', '#a9c8f2', '#5f7fd0', '#eef6ff'],
      'Its wings are so clear you see the moon through them before you see it.'),
    // grass
    N('dotty_ladybird', 'Dotty Ladybird', 'bug', 'grass', [0, 1, 2], ['morning', 'day'], null, 1, 20, 0.15,
      ['ladybird', '#e5483a', '#3a2a22', '#4a3a30'],
      'Count its dots for luck, then count again because it moved.'),
    N('fiddle_cricket', 'Fiddle Cricket', 'bug', 'grass', [1, 2], ['evening', 'night'], null, 2, 90, 0.5,
      ['cricket', '#8a9a4a', '#5a6a2e', '#d8e0a0'],
      'It plays one tune on its wings every evening and never takes requests.'),
    N('puddle_snail', 'Puddle Snail', 'bug', 'grass', [0, 1, 2], 'any', ROUGH, 2, 100, 0.05,
      ['snail', '#c98a5a', '#8a5636', '#e6d2a8'],
      'It only comes out in the rain, and it is never, ever in a rush.'),
    N('snowberry_ladybird', 'Snowberry Ladybird', 'bug', 'grass', [3], ['morning', 'day', 'evening'], null, 3, 360, 0.6,
      ['ladybird', '#f6f4ee', '#d8402f', '#5a6a8a'],
      'White as a snowdrift with berry-red dots, and very hard to spot.'),
    // lights
    N('glimmer_firefly', 'Glimmer Firefly', 'bug', 'lights', [1, 2], ['evening', 'night'], null, 1, 45, 0.3,
      ['firefly', '#4a4038', '#d8703a', '#f6f08a'],
      'It blinks its little lamp to say goodnight to each lantern in turn.'),
    N('lantern_moth', 'Lantern Moth', 'bug', 'lights', ALL, ['evening', 'night'], null, 2, 85, 0.4,
      ['moth', '#d9b88a', '#9a6e44', '#f3e6cc'],
      'It thinks every lantern is a tiny moon, and loves them all the same.'),
    N('snowflake_moth', 'Snowflake Moth', 'bug', 'lights', [3], ['evening', 'night'], null, 3, 420, 0.7,
      ['moth', '#eaf4fb', '#8fb8e0', '#ffffff'],
      'It drifts down to the lantern light so softly you might take it for snow.'),

    /* ---------------- Sea creatures (14) ---------------- */
    // tidepool: picked up at the waterline
    N('biscuit_star', 'Biscuit Star', 'creature', 'tidepool', ALL, 'any', null, 1, 30, 0,
      ['starfish', '#f2b46a', '#c97a3a', '#fff0d0'],
      'Golden and crumbly-looking, though it would much rather not be dunked.'),
    N('prickle_plum', 'Prickle Plum', 'creature', 'tidepool', ALL, 'any', null, 1, 40, 0,
      ['urchin', '#8a5aa8', '#5a3a7a', '#e0c8f0'],
      'It looks like a grumpy plum, but it only wants a quiet rock to sit on.'),
    N('tiptoe_hermit', 'Tiptoe Hermit', 'creature', 'tidepool', ALL, ['morning', 'day', 'evening'], null, 1, 45, 0,
      ['hermit', '#e6cfa0', '#b98a5a', '#f08a5a'],
      'It tries on new shells the way some folk try on hats.'),
    N('pebble_periwinkle', 'Pebble Periwinkle', 'creature', 'tidepool', ALL, 'any', null, 1, 25, 0,
      ['seasnail', '#8fa8c8', '#56709a', '#e8d8c0'],
      'It crosses one whole rock a day and feels very pleased about it.'),
    N('button_crab', 'Button Crab', 'creature', 'tidepool', [0, 1, 2], 'any', null, 1, 35, 0,
      ['crab', '#f0946a', '#d0603a', '#ffd8c0'],
      'Small enough to sit on a button, and it waves at everyone sideways.'),
    N('peony_anemone', 'Peony Anemone', 'creature', 'tidepool', [0, 1, 2], ['morning', 'day'], null, 2, 120, 0,
      ['anemone', '#f6a0c0', '#c85a8a', '#fff0f6'],
      'A flower that waves back, and tickles if you are very gentle.'),
    // pot_salt: caught in a crab pot left in the sea
    N('blushing_shrimp', 'Blushing Shrimp', 'creature', 'pot_salt', ALL, 'any', null, 1, 55, 0,
      ['shrimp', '#f8a8a0', '#e0706a', '#fff0e6'],
      'It turns a shade pinker whenever somebody looks at it for too long.'),
    N('harbour_mitt_crab', 'Harbour Mitt Crab', 'creature', 'pot_salt', ALL, 'any', null, 2, 140, 0,
      ['crab', '#5a8ac8', '#34609a', '#d6e6f8'],
      'Its big blue claws look like mittens knitted for a much larger crab.'),
    N('copperclaw_lobster', 'Copperclaw Lobster', 'creature', 'pot_salt', [2, 3, 0], 'any', null, 2, 190, 0,
      ['lobster', '#c8643a', '#9a4426', '#f6c8a0'],
      'It polishes its claws on the sand until they shine like kettles.'),
    N('thimble_octopus', 'Thimble Octopus', 'creature', 'pot_salt', [0, 1, 2], ['evening', 'night'], null, 3, 450, 0,
      ['octopus', '#b07ad0', '#7a4aa0', '#f0dcff'],
      'It fits in a teacup and can untie any knot you leave lying about.'),
    N('moonchamber_nautilus', 'Moonchamber Nautilus', 'creature', 'pot_salt', [2, 3], ['night'], null, 5, 5000, 0,
      ['nautilus', '#f6efe0', '#c8683a', '#f0c8b0'],
      'It rises from the deep on the darkest nights, rowing its pearly boat.'),
    // pot_fresh: river and pond pots
    N('mudpie_crayfish', 'Mudpie Crayfish', 'creature', 'pot_fresh', [0, 1, 2], 'any', null, 2, 100, 0,
      ['crayfish', '#8a7a4a', '#5a6a3a', '#d8c890'],
      'It builds little mud chimneys by the bank and is terribly proud of them.'),
    N('lantern_river_shrimp', 'Lantern River Shrimp', 'creature', 'pot_fresh', [1, 2], ['evening', 'night'], null, 3, 380, 0,
      ['shrimp', '#bfe8d8', '#5ab8a0', '#f6fff0'],
      'Clear as glass, with one tiny light inside like a candle in a window.'),
    N('old_mossback_crab', 'Old Mossback Crab', 'creature', 'pot_fresh', ALL, ['morning', 'night'], ['rain', 'fog'], 4, 1600, 0,
      ['crab', '#5f8a4a', '#3a5a30', '#c8e0a0'],
      'So old that a tiny garden grows on its back, and it waters it daily.'),

    /* ---------------- Treasures (10) ---------------- */
    // dig: buried treasure from bottle maps
    N('tarnished_sea_penny', 'Tarnished Sea Penny', 'treasure', 'dig', ALL, 'any', null, 2, 200, 0,
      ['coin', '#c8a45a', '#8a6a34', '#7fb8a0'],
      'Whoever dropped it has been looking for it for about two hundred years.'),
    N('barnacle_key', 'Barnacle Key', 'treasure', 'dig', ALL, 'any', null, 2, 180, 0,
      ['key', '#9aa0a0', '#6a7272', '#e6e0d0'],
      'It must open something wonderful, if only anyone could find the lock.'),
    N('wanderers_compass', "Wanderer's Compass", 'treasure', 'dig', ALL, 'any', null, 2, 200, 0,
      ['compass', '#d8a84a', '#d8483a', '#fbf2dc'],
      'The needle ignores north and points politely toward the nearest snack.'),
    N('moondrop_pearl', 'Moondrop Pearl', 'treasure', 'dig', ALL, 'any', null, 3, 700, 0,
      ['pearl', '#f8f2f6', '#c8b8e0', '#dff2ff'],
      'They say the moon cried once from laughing, and this is where it landed.'),
    N('bottled_schooner', 'Bottled Schooner', 'treasure', 'dig', ALL, 'any', null, 3, 650, 0,
      ['bottleship', '#a8d8d0', '#9a5a34', '#c89a5a'],
      'A whole ship in a bottle, and no one can say how the captain got out.'),
    N('captains_spyglass', "Captain's Spyglass", 'treasure', 'dig', ALL, 'any', null, 3, 600, 0,
      ['spyglass', '#c89a4a', '#6a4630', '#bfe6f6'],
      'Look through it and the far shore seems close enough to wave at.'),
    N('tiny_tide_crown', 'Tiny Tide Crown', 'treasure', 'dig', ALL, 'any', null, 4, 2500, 0,
      ['crown', '#f6cc3a', '#3ab8c8', '#c8404a'],
      'Far too small for a person, so it must have belonged to a very grand crab.'),
    N('golden_fish_idol', 'Golden Fish Idol', 'treasure', 'dig', ALL, 'any', null, 4, 2300, 0,
      ['idol', '#f2c83a', '#7a8a8a', '#3ac88a'],
      'Fishers of old rubbed its nose for luck, which is why the nose is so shiny.'),
    // star: fall on meteor nights
    N('stardust_shard', 'Stardust Shard', 'treasure', 'star', ALL, 'any', null, 3, 700, 0,
      ['starfrag', '#ffe98a', '#f6b83a', '#fff6c0'],
      'Still a little warm from its long trip down through the night.'),
    N('great_star_heart', 'Great Star Heart', 'treasure', 'star', ALL, 'any', null, 5, 8000, 0,
      ['starheart', '#ffd0f0', '#ff7ab0', '#fff0a8'],
      'The glowing middle of a wishing star, beating slow and soft in your hands.')
  ];

  /* ---------- lookups and the self-check ---------- */
  INFO.byId = function (id) {
    for (var i = 0; i < FINDS.length; i++) if (FINDS[i].id === id) return FINDS[i];
    return null;
  };
  INFO.ofKind = function (kind) { return FINDS.filter(function (f) { return f.kind === kind; }); };

  // is this find around right now? season 0..3, part 'morning'.., weather 'sunny'..
  INFO.available = function (f, season, part, weather) {
    if (f.seasons.indexOf(season) < 0) return false;
    if (f.parts !== 'any' && f.parts.indexOf(part) < 0) return false;
    if (f.weather && f.weather.indexOf(weather) < 0) return false;
    return true;
  };

  function sameSet(a, b) { return a.length === b.length && a.every(function (x) { return b.indexOf(x) >= 0; }); }

  // returns a list of problems with the data; [] means all good
  INFO.check = function () {
    var out = [], seen = {}, shapes = INFO.shapes;
    var painters = (typeof window !== 'undefined' && window.NNFindArt && window.NNFindArt.shapes) || null;
    var perKind = {}, perMix = {}, looks = {};
    Object.keys(INFO.kinds).forEach(function (k) { perKind[k] = 0; perMix[k] = [0, 0, 0, 0, 0]; });

    FINDS.forEach(function (f) {
      var tag = f.id + ': ';
      if (seen[f.id]) out.push(tag + 'duplicate id'); seen[f.id] = 1;
      if (!/^[a-z][a-z0-9_]*$/.test(f.id)) out.push(tag + 'id is not snake_case');
      if (!f.name || f.name.length > 22) out.push(tag + 'name missing or longer than 22 characters');
      if (!INFO.kinds[f.kind]) { out.push(tag + 'unknown kind ' + f.kind); return; }
      perKind[f.kind]++;
      if (!(f.rarity >= 1 && f.rarity <= 5)) { out.push(tag + 'rarity must be 1..5'); return; }
      perMix[f.kind][f.rarity - 1]++;
      var band = INFO.priceBands[f.rarity - 1];
      if (!(f.price >= band[0] && f.price <= band[1])) out.push(tag + 'price ' + f.price + ' outside ' + band.join('-'));
      if (!INFO.wheres[f.kind][f.where]) out.push(tag + 'where "' + f.where + '" does not fit kind ' + f.kind);
      if (!Array.isArray(f.seasons) || !f.seasons.length || f.seasons.some(function (s) { return s < 0 || s > 3; })) out.push(tag + 'bad seasons');
      if (f.parts !== 'any' && (!Array.isArray(f.parts) || !f.parts.length || f.parts.some(function (p) { return INFO.parts.indexOf(p) < 0; }))) out.push(tag + 'bad parts');
      if (f.weather !== null) {
        if (!Array.isArray(f.weather) || !f.weather.length || f.weather.some(function (w) { return INFO.weathers.indexOf(w) < 0; })) out.push(tag + 'bad weather');
        else if (f.weather.indexOf('snow') >= 0 && f.seasons.indexOf(3) < 0) out.push(tag + 'snow needs winter');
      }
      if (f.kind === 'bug') { if (!(f.jumpy >= 0 && f.jumpy <= 1)) out.push(tag + 'jumpy must be 0..1'); }
      else if (f.jumpy) out.push(tag + 'only bugs are jumpy');
      if (f.kind === 'treasure' && (f.seasons.length !== 4 || f.parts !== 'any' || f.weather !== null)) out.push(tag + 'treasures are always available');
      var a = f.art || {};
      if (shapes.indexOf(a.shape) < 0) out.push(tag + 'unknown shape ' + a.shape);
      else if (painters && painters.indexOf(a.shape) < 0) out.push(tag + 'shape ' + a.shape + ' has no painter in findart.js');
      [a.c1, a.c2, a.c3].forEach(function (c) { if (!/^#[0-9a-f]{6}$/i.test(c || '')) out.push(tag + 'bad colour ' + c); });
      var look = a.shape + a.c1 + a.c2 + a.c3;
      if (looks[look]) out.push(tag + 'looks the same as ' + looks[look]); looks[look] = f.id;
      if (!f.fact) out.push(tag + 'no fact');
    });

    Object.keys(INFO.counts).forEach(function (k) {
      if (perKind[k] !== INFO.counts[k]) out.push(k + ': has ' + perKind[k] + ' items, wants ' + INFO.counts[k]);
      if (perMix[k].join() !== INFO.mix[k].join()) out.push(k + ': rarity mix ' + perMix[k].join('/') + ', wants ' + INFO.mix[k].join('/'));
    });

    // where rules
    var w = {};
    FINDS.forEach(function (f) { w[f.where] = (w[f.where] || 0) + 1; });
    ['flowers', 'trees', 'water', 'grass', 'lights'].forEach(function (p) { if ((w[p] || 0) < 3) out.push('bug: fewer than 3 bugs at ' + p); });
    [['tidepool', 6], ['pot_salt', 5], ['pot_fresh', 3], ['dig', 8], ['star', 2]].forEach(function (r) {
      if ((w[r[0]] || 0) !== r[1]) out.push(r[0] + ': has ' + (w[r[0]] || 0) + ', wants ' + r[1]);
    });

    // shells: two rarer ones wash up in rough weather, at least five are always around
    var shells = INFO.ofKind('shell');
    if (shells.filter(function (f) { return f.rarity >= 3 && f.weather && sameSet(f.weather, ROUGH); }).length < 2) out.push('shell: wants 2 rarer finds washed up by rain and storm');
    if (shells.filter(function (f) { return f.seasons.length === 4 && f.parts === 'any' && f.weather === null; }).length < 5) out.push('shell: wants at least 5 that are always around');

    // bugs: every season and day part needs at least 3 that do not depend on the weather
    var bugs = INFO.ofKind('bug');
    for (var s = 0; s < 4; s++) {
      INFO.parts.forEach(function (p) {
        var n = bugs.filter(function (f) { return f.weather === null && INFO.available(f, s, p, 'sunny'); }).length;
        if (n < 3) out.push('bug: only ' + n + ' bugs in ' + INFO.seasons[s] + ' ' + p + ' (wants 3)');
      });
    }
    return out;
  };

  window.NN_FINDINFO = INFO;
  window.NN_FINDS = FINDS;
})();
