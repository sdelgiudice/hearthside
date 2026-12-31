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
      bug: { flowers: 'Among flowers', trees: 'On tree trunks', water: 'By the pond and river', grass: 'In the grass', lights: 'Around the lanterns', ground: 'On paths and open ground', beach: 'On the sand', rocks: 'On sunny stones', logs: 'Under stones and logs', pondtop: 'On the pond and river' },
      creature: { tidepool: 'At the waterline', pot_salt: 'Sea crab pot', pot_fresh: 'River or pond crab pot', rockpool: 'Rock pools at low tide', wrack: 'Under washed-up seaweed', bank: 'River and pond edges', glow: 'Glowing at the waterline at night', pot_open: 'Open Sea crab pot', pot_cave: 'Sea Cave crab pot' },
      treasure: { dig: 'Buried treasure', star: 'Meteor nights' }
    },
    /* how a bug behaves (finds.js); a bug without a move sits still */
    moves: ['crawl', 'snail', 'climb', 'hop', 'patrol', 'skate', 'hide', 'rustle', 'swarm'],
    // how many of each kind, and of each rarity (common .. legendary), the list must hold
    counts: { shell: 14, bug: 64, creature: 42, treasure: 10 },
    mix: { shell: [6, 4, 2, 1, 1], bug: [24, 18, 12, 7, 3], creature: [17, 12, 8, 4, 1], treasure: [0, 3, 4, 2, 1] },
    priceBands: [[20, 60], [80, 200], [300, 700], [1200, 2500], [4000, 8000]],
    // every art.shape that findart.js has a painter for (kept here so the data can check itself)
    shapes: [
      'scallop', 'spiral', 'cone', 'clam', 'conch', 'cowrie', 'sanddollar', 'seaglass', 'driftwood', 'feather', 'coraltwig', 'tusk',
      'butterfly', 'moth', 'beetle', 'stagbeetle', 'ladybird', 'bee', 'dragonfly', 'skater', 'cricket', 'snail', 'firefly', 'cicada',
      'ant', 'weevil', 'woodlouse', 'lacewing', 'longhorn', 'rhino', 'boatman', 'spider', 'stick', 'caterpillar', 'hopper', 'slug', 'mantis', 'flea',
      'starfish', 'urchin', 'hermit', 'seasnail', 'anemone', 'crab', 'lobster', 'octopus', 'shrimp', 'nautilus', 'crayfish',
      'seaslug', 'limpet', 'cucumber', 'mussel', 'barnacle', 'brittlestar', 'prawn', 'newt', 'tadpole', 'jelly', 'spidercrab', 'squidlet', 'ramshorn',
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

  function MV(move, row) { row.move = move; return row; }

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

    /* ---------------- Bugs (64) ---------------- */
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

    /* --- 48 more bugs (pass 8). MV(move, row) says how a bug behaves (finds.js): crawl = walks in little runs and pauses,
       snail = slow and tucks itself in if rushed, climb = goes up, down and round a tree trunk, hop = leaps away until it
       tires, patrol = flies a round between perches, skate = glides on the water, hide = under a stone or log until nudged,
       rustle = a shiver in the grass until you tiptoe close, swarm = a little cloud, one per swing. No move = sits still.
       New places: open ground, the sand, sunny stones, under stones and logs, on the water. --- */
    // crawlers on open ground, the sand and sunny stones
    MV('crawl', N('crumb_ant', 'Crumb Ant', 'bug', 'ground', [0, 1, 2], ['morning', 'day', 'evening'], null, 1, 20, 0.2,
      ['ant', '#b8603a', '#7a3a22', '#f0c090'],
      'It is carrying a crumb home and will not be talked out of it.')),
    MV('crawl', N('sandy_scuttler', 'Sandy Scuttler', 'bug', 'beach', [0, 1, 2], 'any', null, 1, 30, 0.35,
      ['beetle', '#ead8a8', '#b89a62', '#8a6a3a'],
      'The colour of the beach exactly, which it thinks makes it invisible.')),
    MV('crawl', N('lichen_weevil', 'Lichen Weevil', 'bug', 'rocks', ALL, 'any', null, 1, 30, 0.2,
      ['weevil', '#9fb0a0', '#5f7468', '#e8f0d0'],
      'It walks round and round its stone all year, checking that it is still there.')),
    MV('crawl', N('honeypot_ant', 'Honeypot Ant', 'bug', 'ground', [1], ['day'], null, 2, 130, 0.4,
      ['ant', '#f0b030', '#8a4a1a', '#fff0a0'],
      'Round as a jar and golden as what is in it, off to share a sip with a friend.')),
    MV('crawl', N('mossy_longhorn', 'Mossy Longhorn', 'bug', 'rocks', [0, 1, 2], ['morning', 'day'], null, 2, 150, 0.45,
      ['longhorn', '#5f9a4a', '#2f5a34', '#d8f0a0'],
      'Its feelers are longer than it is, and it trips over them with great dignity.')),
    MV('crawl', N('frostback_beetle', 'Frostback Beetle', 'bug', 'ground', [3], ['morning', 'day'], null, 2, 160, 0.4,
      ['beetle', '#cfe6f6', '#6a9ac8', '#ffffff'],
      'It trots over the snow in a little coat of frost and never once slips.')),
    MV('crawl', N('basking_hornbeetle', 'Basking Hornbeetle', 'bug', 'rocks', [1], ['day', 'evening'], null, 3, 400, 0.6,
      ['rhino', '#8a4a2a', '#4a2a1a', '#e8a860'],
      'It holds its warm stone like a tiny king on a tiny throne.')),
    MV('crawl', N('emberhorn_beetle', 'Emberhorn Beetle', 'bug', 'ground', [2], ['evening', 'night'], null, 4, 1500, 0.8,
      ['rhino', '#2e2024', '#ff7a2a', '#ffb03a'],
      'It glows like the last coal in the grate as it hurries through the fallen leaves.')),
    MV('crawl', N('midnight_scarab', 'Midnight Scarab', 'bug', 'beach', [1, 2], ['night'], null, 5, 6000, 0.95,
      ['rhino', '#1e2a5a', '#f2c230', '#cfe0ff'],
      'It carries a map of the stars on its back and walks the sand to read it.')),
    // snails and slugs: out in the wet, never in a hurry
    MV('snail', N('peppermint_snail', 'Peppermint Snail', 'bug', 'ground', [0, 1], 'any', ['rain', 'storm', 'fog'], 1, 40, 0.05,
      ['snail', '#fbf4ee', '#e0485a', '#f6d0c0'],
      'Its shell is swirled like a sweet, and it is saving itself for later.')),
    MV('snail', N('dewdrop_slug', 'Dewdrop Slug', 'bug', 'ground', [0, 2], ['morning', 'night'], ['rain', 'fog'], 2, 90, 0.05,
      ['slug', '#b8c860', '#7a8a3a', '#f6f0b0'],
      'It leaves a silver ribbon behind so it can always find the way home.')),
    MV('snail', N('opal_snail', 'Opal Snail', 'bug', 'rocks', [2], ['night'], ROUGH, 4, 1300, 0.1,
      ['snail', '#d8f0f0', '#b08ae0', '#ffe0f0'],
      'On wet autumn nights its shell shines with every colour the rain has ever seen.')),
    // trunk climbers
    MV('climb', N('sapling_inchworm', 'Sapling Inchworm', 'bug', 'trees', [0], ['morning', 'day'], null, 1, 30, 0.15,
      ['caterpillar', '#8ed85a', '#5fb03a', '#f6f08a'],
      'It measures every tree in spring and writes none of it down.')),
    MV('climb', N('woolly_hazel', 'Woolly Hazel', 'bug', 'trees', [2], 'any', null, 1, 35, 0.2,
      ['caterpillar', '#c87a3a', '#4a3024', '#f0d0a0'],
      'It wears its thickest jumper from the first cool day and climbs to show it off.')),
    MV('climb', N('twiggy_stilts', 'Twiggy Stilts', 'bug', 'trees', [1, 2], ['day', 'evening'], null, 2, 120, 0.3,
      ['stick', '#a88a5a', '#6a5236', '#8ac85a'],
      'It is so good at being a twig that birds have tried to build nests with it.')),
    MV('climb', N('thimble_spinner', 'Thimble Spinner', 'bug', 'trees', ALL, ['evening', 'night'], null, 2, 100, 0.4,
      ['spider', '#9a6ab8', '#5a3a7a', '#f6e0a0'],
      'It lets itself down on one thread to see what is going on, then winds back up.')),
    MV('climb', N('leafblade_mantis', 'Leafblade Mantis', 'bug', 'trees', [1, 2], ['day'], null, 3, 450, 0.65,
      ['mantis', '#7ac84a', '#3f8a3a', '#f0f6a0'],
      'It folds its arms and waits so politely that leaves mistake it for one of their own.')),
    MV('climb', N('silverbark_longhorn', 'Silverbark Longhorn', 'bug', 'trees', [3, 0], ['morning', 'day'], null, 3, 380, 0.6,
      ['longhorn', '#f0f0ea', '#3a3a40', '#8a8a92'],
      'Striped like winter bark, it only shows itself when it moves.')),
    MV('climb', N('ghostwood_stilts', 'Ghostwood Stilts', 'bug', 'trees', [3], ['night'], null, 4, 1800, 0.8,
      ['stick', '#e6f0f6', '#9ab8d0', '#bfe8ff'],
      'Pale as a frosted twig, it climbs the bare trees on the coldest nights.')),
    // hoppers
    MV('hop', N('meadow_springer', 'Meadow Springer', 'bug', 'grass', [1, 2], ['morning', 'day'], null, 1, 30, 0.3,
      ['hopper', '#7ac04a', '#4a8a34', '#e6f0a0'],
      'It jumps first and decides where it was going on the way down.')),
    MV('hop', N('hayfield_hopper', 'Hayfield Hopper', 'bug', 'grass', [2], ['day', 'evening'], null, 1, 35, 0.35,
      ['hopper', '#e0c060', '#a8823a', '#fff0b0'],
      'The colour of dry grass, with a spring in its step and another in its knees.')),
    MV('hop', N('snowdrift_flick', 'Snowdrift Flick', 'bug', 'ground', [3], 'any', null, 1, 40, 0.3,
      ['flea', '#3a4a7a', '#22284a', '#d0e6ff'],
      'A speck of midnight on the snow that pings away when you look at it.')),
    MV('hop', N('hearth_cricket', 'Hearth Cricket', 'bug', 'ground', [3], ['evening', 'night'], null, 2, 140, 0.5,
      ['cricket', '#6a3a26', '#e0703a', '#f6c890'],
      'It sings by warm doorsteps all winter and hops off if you clap along.')),
    MV('hop', N('rosy_springer', 'Rosy Springer', 'bug', 'grass', [0, 1], ['morning'], null, 3, 330, 0.7,
      ['hopper', '#f29ab0', '#c8587a', '#fff0f4'],
      'Pink as the first light, and gone again almost as quickly.')),
    MV('hop', N('comet_flick', 'Comet Flick', 'bug', 'beach', [1], ['night'], null, 4, 2000, 0.85,
      ['flea', '#3ad8c0', '#1a8a8a', '#f0fff0'],
      'It leaps along the dark sand leaving a little green streak, like a very small comet.')),
    // flyers on a round between perches
    MV('patrol', N('skyblue_skimmer', 'Skyblue Skimmer', 'bug', 'water', [1, 2], ['morning', 'day'], null, 1, 45, 0.35,
      ['dragonfly', '#5ab8f0', '#2a6ab0', '#e0f4ff'],
      'It flies the same round of reeds all day, like a postman with no letters.')),
    MV('patrol', N('plum_petalwing', 'Plum Petalwing', 'bug', 'flowers', [0, 1], ['day'], null, 2, 115, 0.45,
      ['butterfly', '#9a5ad0', '#4a2a6a', '#ffe27a'],
      'It tastes each flower with its feet, which it thinks is perfectly good manners.')),
    MV('patrol', N('gossamer_lacewing', 'Gossamer Lacewing', 'bug', 'flowers', [0, 1, 2], ['evening'], null, 2, 105, 0.4,
      ['lacewing', '#8ad8a0', '#f0c040', '#e0fff0'],
      'Its wings are finer than any lace on the island, and it knows not to snag them.')),
    MV('patrol', N('frostlace_wing', 'Frostlace Wing', 'bug', 'lights', [3], ['evening', 'night'], null, 2, 170, 0.5,
      ['lacewing', '#b8d0f0', '#5a7ac8', '#f4faff'],
      'It drifts from lantern to lantern on winter nights to warm its toes at each.')),
    MV('patrol', N('harvest_skimmer', 'Harvest Skimmer', 'bug', 'water', [2], ['evening'], null, 3, 480, 0.7,
      ['dragonfly', '#f0a030', '#7a4a8a', '#fff0d0'],
      'Amber as the autumn sun, it skims the river for one last look at the day.')),
    MV('patrol', N('stained_glass_wing', 'Stained-Glass Wing', 'bug', 'flowers', [1], ['day'], null, 4, 1600, 0.85,
      ['butterfly', '#2ab8b0', '#1e2a5a', '#ff7ab0'],
      'When the sun comes through its wings the flowers below turn every colour at once.')),
    MV('patrol', N('dawn_empress', 'Dawn Empress', 'bug', 'flowers', [0, 1], ['morning'], null, 5, 5500, 0.95,
      ['butterfly', '#ffb0c8', '#f2c230', '#8ad0ff'],
      'She visits the garden once at first light, and the flowers stand up straight for her.')),
    // skaters on the pond and the slow river
    MV('skate', N('lily_boatman', 'Lily Boatman', 'bug', 'pondtop', [0, 1, 2], 'any', null, 1, 35, 0.3,
      ['boatman', '#7ab85a', '#3f7a3a', '#d0f0ff'],
      'It rows from lily pad to lily pad and never asks for a fare.')),
    MV('skate', N('inky_whirlabout', 'Inky Whirlabout', 'bug', 'pondtop', [0, 1, 2], ['day'], null, 1, 30, 0.3,
      ['boatman', '#2a2a3a', '#6a6a8a', '#bfe6f2'],
      'It spins in happy circles until it forgets which way the bank was.')),
    MV('skate', N('copper_skater', 'Copper Skater', 'bug', 'pondtop', [2], ['morning', 'evening'], null, 2, 125, 0.5,
      ['skater', '#c8703a', '#f6c070', '#ffe0c0'],
      'It skates between the fallen leaves, bright as a new penny on the water.')),
    MV('skate', N('mistwalker', 'Mistwalker', 'bug', 'pondtop', [0, 2, 3], 'any', ['fog'], 3, 500, 0.7,
      ['skater', '#d8d0f0', '#8a7ac8', '#ffffff'],
      'It only steps out when the fog is down, and leaves no ripple at all.')),
    // hiders under stones and logs
    MV('hide', N('log_cabin_roly', 'Log Cabin Roly', 'bug', 'logs', ALL, 'any', null, 1, 25, 0.2,
      ['woodlouse', '#6a7a8a', '#3a4654', '#c0d0dc'],
      'Lift its roof and it rolls into a ball until the weather improves.')),
    MV('hide', N('nightcap_beetle', 'Nightcap Beetle', 'bug', 'logs', [3, 0], 'any', null, 1, 45, 0.3,
      ['beetle', '#2a3050', '#5a4a8a', '#8ab0f0'],
      'It sleeps the cold away under a log with its feelers tucked in.')),
    MV('hide', N('parlour_spinner', 'Parlour Spinner', 'bug', 'logs', [2, 3], 'any', null, 2, 150, 0.4,
      ['spider', '#d8a040', '#8a5a2a', '#fff6e0'],
      'It keeps a very tidy parlour under its stone and does not like the door left open.')),
    MV('hide', N('ember_roly', 'Ember Roly', 'bug', 'logs', [3], ['evening', 'night'], null, 3, 420, 0.6,
      ['woodlouse', '#e8602a', '#8a2a1a', '#ffd060'],
      'Warm orange like a coal, it keeps the whole log cosy through winter.')),
    MV('hide', N('burrow_baron', 'Burrow Baron', 'bug', 'logs', [1, 2], ['night'], null, 3, 520, 0.65,
      ['stagbeetle', '#7a2a3a', '#2a1a1e', '#f0a0a0'],
      'Lord of everything under his log, which is mostly a pebble and some moss.')),
    MV('hide', N('glowroot_grub', 'Glowroot Grub', 'bug', 'logs', [0, 1], ['night'], null, 4, 1700, 0.8,
      ['caterpillar', '#d8ffd0', '#8ae0a0', '#ffffff'],
      'It shines soft green in the dark under the wood, like a night light left on.')),
    // rustlers: a shiver in the grass until you tiptoe close
    MV('rustle', N('clover_snoot', 'Clover Snoot', 'bug', 'grass', [0, 1], 'any', null, 1, 30, 0.25,
      ['weevil', '#d07a9a', '#8a3a5a', '#ffe0ea'],
      'It pokes its long nose into every clover and sneezes at about half of them.')),
    MV('rustle', N('hush_moth', 'Hush Moth', 'bug', 'grass', [1, 2], ['day'], null, 2, 135, 0.5,
      ['moth', '#a8c690', '#e87a9a', '#5f7a52'],
      'It naps in the long grass all day and would rather you kept your voice down.')),
    MV('rustle', N('whisper_mantis', 'Whisper Mantis', 'bug', 'grass', [2], ['morning', 'evening'], null, 3, 460, 0.7,
      ['mantis', '#d8c080', '#a88a4a', '#fff0c0'],
      'The grass moves, then it does not, and that was the whisper mantis.')),
    // little swarms
    MV('swarm', N('dusk_dancer', 'Dusk Dancer', 'bug', 'water', [1, 2], ['evening'], null, 1, 25, 0.25,
      ['lacewing', '#5a4a6a', '#c8603a', '#f8b888'],
      'A whole ballroom of them twirls over the water as the sun goes down.')),
    MV('swarm', N('meadow_twinkle', 'Meadow Twinkle', 'bug', 'grass', [1], ['evening', 'night'], null, 1, 40, 0.3,
      ['firefly', '#3a5a40', '#7ab04a', '#b0ff8a'],
      'On summer nights the meadow keeps its own little green stars.')),
    // and one that just sits by the lanterns
    N('mitten_moth', 'Mitten Moth', 'bug', 'lights', [2, 3], ['evening', 'night'], null, 1, 50, 0.3,
      ['moth', '#c84a4a', '#f6e6d0', '#7a2a2a'],
      'Red and woolly as a lost mitten, it comes to the lanterns when the nights turn cold.'),

    /* ---------------- Sea creatures (42) ---------------- */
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

    /* --- 28 more creatures (pass 8). New places: rock pools at low tide, under washed-up seaweed after rain,
       river and pond edges by day, glowing at the waterline at night, and crab pots in the Open Sea and the Sea Cave. --- */
    // tidepool
    N('marzipan_limpet', 'Marzipan Limpet', 'creature', 'tidepool', ALL, 'any', null, 1, 30, 0,
      ['limpet', '#f3dcae', '#d98a9a', '#fff6e6'],
      'It holds on to its rock so tightly that the tide has given up asking.'),
    N('jellybean_sea_slug', 'Jellybean Sea Slug', 'creature', 'tidepool', [0, 1], 'any', null, 2, 150, 0,
      ['seaslug', '#4aa8e8', '#ffd23a', '#ff7a5a'],
      'Bright as a sweet-shop window, and it knows exactly how smart it looks.'),
    N('frostfern_star', 'Frostfern Star', 'creature', 'tidepool', [3], 'any', null, 3, 400, 0,
      ['starfish', '#dff0fa', '#7ab0e0', '#ffffff'],
      'It turns up with the first frost, like a snowflake that learned to walk.'),
    // pot_salt
    N('pinstripe_prawn', 'Pinstripe Prawn', 'creature', 'pot_salt', ALL, 'any', null, 1, 50, 0,
      ['prawn', '#fdf3e6', '#d8483a', '#ffd0c0'],
      'Always dressed for a party, even when nobody has invited it to one.'),
    N('inkwell_squidlet', 'Inkwell Squidlet', 'creature', 'pot_salt', [1, 2], ['evening', 'night'], null, 3, 520, 0,
      ['squidlet', '#3a4a8a', '#22285a', '#9ad0ff'],
      'It signs its name in ink on the water, then forgets how to spell it.'),
    // pot_fresh
    N('lunchbox_mussel', 'Lunchbox Mussel', 'creature', 'pot_fresh', ALL, 'any', null, 1, 30, 0,
      ['mussel', '#6a5a44', '#3e3a30', '#c8d8e8'],
      'It opens just a crack to see who is there, then shuts with a tiny click.'),
    N('tealeaf_prawn', 'Tealeaf Prawn', 'creature', 'pot_fresh', [0, 1, 2], 'any', null, 1, 45, 0,
      ['prawn', '#9aa85a', '#5a6a34', '#e6e0b0'],
      'It drifts about the pond like a leaf in a teacup, waiting to be read.'),
    // rockpool: rocky pools that only hold a creature while the tide is low
    N('barnacle_choir', 'Barnacle Choir', 'creature', 'rockpool', ALL, ['morning', 'evening'], null, 1, 35, 0,
      ['barnacle', '#d8d2c4', '#9a9488', '#f08a6a'],
      'Five little singers on one stone, waving their feathers in time.'),
    N('teacup_urchin', 'Teacup Urchin', 'creature', 'rockpool', ALL, ['morning', 'evening'], null, 1, 40, 0,
      ['urchin', '#bfe0b0', '#e87a9a', '#fff6e6'],
      'Round, pale green and prickly in pink, like a teacup wearing a hairbrush.'),
    N('gumdrop_anemone', 'Gumdrop Anemone', 'creature', 'rockpool', [1, 2, 3], ['morning', 'evening'], null, 2, 130, 0,
      ['anemone', '#7ad88a', '#e8803a', '#fff2c0'],
      'When the tide slips out it folds up into a shiny orange gumdrop.'),
    N('snoozy_sea_pickle', 'Snoozy Sea Pickle', 'creature', 'rockpool', [0, 1, 2], ['evening'], null, 2, 110, 0,
      ['cucumber', '#8aa84a', '#5a7a30', '#f2e08a'],
      'It has been having the same nap since spring and is in no hurry to finish.'),
    N('maypole_brittle_star', 'Maypole Brittle Star', 'creature', 'rockpool', [0, 1, 2], ['evening'], null, 3, 420, 0,
      ['brittlestar', '#f0703a', '#7a3aa0', '#ffe0c0'],
      'Five stripy ribbons that tie themselves in bows and then untie again.'),
    N('moonlace_sea_slug', 'Moonlace Sea Slug', 'creature', 'rockpool', [3, 0], ['morning'], null, 4, 1500, 0,
      ['seaslug', '#f6f2ff', '#c89af0', '#8ae0e0'],
      'Its frills look like lace cut from the moon, left out to dry at dawn.'),
    // wrack: hiding under the seaweed and driftwood that rain and storms wash up
    N('stowaway_hermit', 'Stowaway Hermit', 'creature', 'wrack', ALL, 'any', null, 1, 45, 0,
      ['hermit', '#6a8ab0', '#3a4a6a', '#e85a4a'],
      'It rides in on the storm tide, tucked up snug with its luggage on its back.'),
    N('kelpcloak_crab', 'Kelpcloak Crab', 'creature', 'wrack', ALL, 'any', null, 2, 160, 0,
      ['spidercrab', '#7a8a3a', '#4a5a2a', '#c8d870'],
      'It wears a coat of seaweed and is quite certain that nobody can see it.'),
    N('plum_pudding_cucumber', 'Plum Pudding Cucumber', 'creature', 'wrack', [2, 3], 'any', null, 2, 140, 0,
      ['cucumber', '#6a3a6a', '#3e2244', '#f6e6c8'],
      'Dark, round and dotted with cream, like a pudding that rolled off the table.'),
    N('stormpetal_sea_slug', 'Stormpetal Sea Slug', 'creature', 'wrack', [1, 2], 'any', ['storm'], 4, 1800, 0,
      ['seaslug', '#5a2a8a', '#ff6aa0', '#f2e04a'],
      'Only the wildest waves carry one ashore, soft as a petal after thunder.'),
    // bank: fresh-water creatures at the edge of the rivers, the pond and the lake
    N('wiggle_tadpole', 'Wiggle Tadpole', 'creature', 'bank', [0, 1], ['morning', 'day'], null, 1, 20, 0,
      ['tadpole', '#4a4038', '#2a241e', '#c8b890'],
      'All head and wiggle for now. Pip says the legs are a lovely surprise.'),
    N('toffee_ramshorn', 'Toffee Ramshorn', 'creature', 'bank', ALL, ['morning', 'day', 'evening'], null, 1, 30, 0,
      ['ramshorn', '#c8843a', '#8a5226', '#e8d8b0'],
      'Its shell curls round and round like a toffee nobody has unwrapped.'),
    N('emberbelly_newt', 'Emberbelly Newt', 'creature', 'bank', [0, 2], ['morning', 'day'], null, 2, 170, 0,
      ['newt', '#3a3a40', '#f0702a', '#ffd04a'],
      'Dark as a wet pebble on top, with a tummy like the last glow of a fire.'),
    N('sunspot_newt', 'Sunspot Newt', 'creature', 'bank', [1], ['day'], ['sunny'], 3, 480, 0,
      ['newt', '#f2c83a', '#8a5a1a', '#fff6c0'],
      'It lies in the warm shallows on the sunniest days, soaking up every drop.'),
    // glow: only at night, glowing faintly where the sea meets the sand
    N('moonbead_snail', 'Moonbead Snail', 'creature', 'glow', ALL, ['night'], null, 1, 55, 0,
      ['seasnail', '#f6f0b0', '#8ad8c0', '#c8f0ff'],
      'A tiny lamp that crawls along the tideline, lighting the way for nobody.'),
    N('nightlight_jelly', 'Nightlight Jelly', 'creature', 'glow', [1, 2], ['night'], null, 2, 180, 0,
      ['jelly', '#a8e0ff', '#5aa8f0', '#ffffff'],
      'The waves leave it in the shallows so the beach is not scared of the dark.'),
    N('hushabye_jelly', 'Hushabye Jelly', 'creature', 'glow', [3, 0], ['night'], null, 3, 600, 0,
      ['jelly', '#f0a8e0', '#a05ad0', '#fff0a8'],
      'It pulses slow and rosy, and everyone who watches it starts to yawn.'),
    // pot_open: crab pots dropped from the boat on the Open Sea
    N('wayfarer_crab', 'Wayfarer Crab', 'creature', 'pot_open', ALL, 'any', null, 1, 60, 0,
      ['spidercrab', '#f0a05a', '#c8643a', '#fff0d0'],
      'Long legs for long journeys. It has walked the whole sea floor twice.'),
    N('starmap_octopus', 'Starmap Octopus', 'creature', 'pot_open', [0, 1, 2], ['evening', 'night'], null, 3, 650, 0,
      ['octopus', '#28386a', '#ffe27a', '#8ab0ff'],
      'Its spots match the night sky, and sailors say you can steer by them.'),
    // pot_cave: crab pots left in the Sea Cave pool
    N('crystal_grotto_prawn', 'Crystal Grotto Prawn', 'creature', 'pot_cave', ALL, 'any', null, 2, 200, 0,
      ['prawn', '#f8c8e8', '#b07ae0', '#e6fbff'],
      'It has lived among the cave crystals so long it has started to sparkle too.'),
    N('gloomlamp_lobster', 'Gloomlamp Lobster', 'creature', 'pot_cave', [2, 3, 0], 'any', null, 4, 2200, 0,
      ['lobster', '#e8eef4', '#a8d8e8', '#fff6a0'],
      'Pale as candle wax, it feels its way through the dark with a gentle glow.'),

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
      if (f.kind === 'bug') { if (!(f.jumpy >= 0 && f.jumpy <= 1)) out.push(tag + 'jumpy must be 0..1'); if (f.move && INFO.moves.indexOf(f.move) < 0) out.push(tag + 'unknown move ' + f.move); }
      else if (f.move) out.push(tag + 'only bugs have a move');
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
    ['flowers', 'trees', 'water', 'grass', 'lights', 'ground', 'rocks', 'logs', 'pondtop'].forEach(function (p) { if ((w[p] || 0) < 3) out.push('bug: fewer than 3 bugs at ' + p); });
    [['tidepool', 9], ['pot_salt', 7], ['pot_fresh', 5], ['rockpool', 6], ['wrack', 4], ['bank', 4], ['glow', 3], ['pot_open', 2], ['pot_cave', 2], ['dig', 8], ['star', 2]].forEach(function (r) {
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
