'use strict';
/* ============ Nibble Nook · economy data ============
   Tables only: selling, prices, gifts, family projects, home steps, collections, what each thing needs.
   Exposes window.NN_ECON. Loaded after fishdata.js, finddata.js and decordata.js, before everything that reads it.
   The contract is written up in BUILD_API.md ("Economy"). To add something later, add a row; nothing here is code
   except a few small lookups at the bottom and check().

   Numbers were settled with NN_DEBUG.econSim() (game.js), which rolls real fish through the real roll, size, price and
   fight-loss code. Assumed pace: about 35 hooked fish an hour for relaxed play, 60 for focused play. */
(function () {
  var E = {};
  E.v = 1;

  /* ---------- selling ---------- */
  /* What Barnaby pays = the row's price x rar[rarity] (x gold for a golden fish) (x hot when it is on today's wanted list)
     x the size bonus (progress.js, up to +25%). Fish rows and find rows are never edited: this is the one place to tune. */
  E.SELL = {
    rar:  [1, .72, .36, .32, .25],     // fish: common .. legendary
    find: [1, .9, .8, .7, .5],     // finds: the same curve
    gold: 3,                       // a golden fish (was 5)
    hot: 2                         // Barnaby's wanted list
  };

  /* ---------- prices ---------- */
  /* Look a price up with NN_ECON.cost(key, n) (below) or X.cost(key) in the game, never by reading these directly, so a
     later shop can have its own multiplier and its own shelf. Decor and wardrobe keep their data prices (charm is worked
     out from decor prices); the shop asks data price x the multiplier here. */
  E.PRICES = {
    rods: [0, 2400, 9000, 24000],
    bait: 30, bait5: 140,
    spell: 400,
    pots: [600, 900, 1200, 1500, 1800],      // the 1st, 2nd, 3rd ... crab pot
    bags: [2000, 8000],                      // the bigger bags Barnaby sells: 30 slots, then 40 (everyone starts with 20)
    potMax: 3, potMaxBoathouse: 5,           // pots 4 and 5 come with the Boathouse
    lures: { flicker: 1000, reed: 2000, thumper: 3000, plumb: 4000, moon: 5000 },
    kits: { fly: 3000, lantern: 2500, ice: 0 },
    decorMul: 1.5,
    wearMul: 2,
    titles: { early: 8000, puddle: 20000, naps: 40000, pearl: 80000, moon: 150000 },
    shops: { barnaby: 1, tackle: 1, tailor: 1, workshop: 1 }   // a multiplier per shop (NN_ECON.cost(key, n, shop))
  };

  /* ---------- gifts ---------- */
  /* Only gifts not yet earned use these; nothing already paid is taken back. Bottles, treasure digs, sunken chests,
     the Snapshot Book and the welcome gift are unchanged and stay in their own files. */
  E.GIFTS = {
    favourFish: { mul: 1.5, add: 40 },       // an islander's favour: row price x mul + add (was x1.6 + 60)
    favourFind: { mul: 1.8, add: 50 },       // (was x2 + 80)
    favourBait: 2,
    favourSetDone: 100,                      // a favour once that islander's gift set is whole (was 150)
    setWhole: 500,                           // finishing a gift set (unchanged)
    bestFriends: 600,                        // five hearts (was 1,000)
    daily: { base: 20, perHeart: 15, bait: 1 },   // a friend's daily present (unchanged)
    quest: { first: { shells: 500, bait: 5 }, second: { shells: 300, bait: 5 } },   // weekly family quest (was 800 / 600)
    bigHelp: 400,                            // helping land the Big One (was 600)
    rank: [0, 50, 100, 150, 200, 250, 300, 400, 500, 600, 800, 1000, 1200, 1500, 2500],   // shells on reaching each angler rank (9,550 in all; was 23,050)
    rankBait: [0, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 10, 15],                            // unchanged
    stamp: { mul: .5, max: 3000, step: 25 }, // a stamp's shells: half of what the stamp row says, never above 3,000 (see stampShells)
    aquarium: [200, 400, 600, 800, 1200, 2000, 1500, 1800, 2000, 2500, 3000, 6000],       // the twelve family aquarium milestones (22,000; was 47,900); the nook pieces stay
    welcome: { shells: 150, bait: 5 }        // unchanged (tour.js owns it)
  };

  /* ---------- family projects ---------- */
  /* One is under way at a time, in this order. `pot` is in shells before PROJ_SCALE (use NN_ECON.pot(id)).
     gather: { n, ids: [any of these counts], name, where }. Every id is a fish or a find that exists.
     plot = the key in NNWorld.SPOTS.plots. built: true once its piece of the island is drawn by world.js. A project
     without it can still be funded: the moment it is full it counts as finished for everything (ribbon, feed post,
     keepsake, title, the next project opens) and shows as "funded: the builders are on their way".
     opens = keys of PROJ_OPENS below: what the project brings. A reward with `live: true` is in the game and is given
     the moment its project is funded (NNProjects.has(key)); one without it is listed honestly as "coming". To switch a
     reward on in a later version: build it, test NNProjects.has('<key>') where it matters, and set live: true here
     (plus built: true on the row when its building is drawn). Families who funded it already have it from that moment.
     keep = the keepsake everyone who gave may claim (a decor id); title = a title id for the single biggest giver
     (givers who tie share it).
     Both are listed under `pending` by check(true) until decordata.js / progress.js have them.
     Room to grow: a row may also carry `from` / `until` (ms dates), `after` (a project id) and `visitor` (an id). */
  E.PROJ_SCALE = 1;      // one knob: 1 suits a family of three or four; .5 for two
  E.PROJECTS = [
    { id: 'bridge', name: 'Family Bridge', plot: 'bridge', pot: 4000, built: true, party: 'Bridge Day', keep: 'k_bridge', title: 'bridgebuilder',
      what: 'A bridge over the river: the short way between the Old Plaza, the woods and Lantern Court, with a bench to fish from.',
      opens: ['bridge'],
      gather: [
        { n: 6, ids: ['driftwood_knot'], name: 'Driftwood Knot', where: 'They wash up at West Point and on the marsh and north shores.' },
        { n: 12, ids: ['acorn_beetle'], name: 'Acorn Beetle', where: 'They sit on tree trunks in the woods.' },
        { n: 10, ids: ['mossback_chub', 'pebble_minnow'], name: 'Mossback Chub or Pebble Minnow', where: 'Both swim in the river all year.' }
      ] },
    { id: 'lift', name: 'Old Lift', plot: 'lift', pot: 9000, built: true, party: 'Picnic on the Green', keep: 'k_lift', title: 'liftkeeper',
      what: 'The old lift at the cliff foot, mended: up to the Highlands in a blink.',
      opens: ['lift'],
      gather: [
        { n: 8, ids: ['lichen_weevil'], name: 'Lichen Weevil', where: 'They sun themselves on stones.' },
        { n: 8, ids: ['mistfall_trout'], name: 'Mistfall Trout', where: 'They live in the clifftop river, up the long way round.' },
        { n: 2, ids: ['barnacle_key'], name: 'Barnacle Key', where: 'Buried treasure. A map in a bottle shows where to dig.' }
      ] },
    { id: 'boathouse', name: 'Boathouse', plot: 'boathouse', pot: 18000, party: 'Kite Day', keep: 'k_boathouse', title: 'kite',
      what: 'Coast boats to row between three jetties, and room for two more crab pots.',
      opens: ['coastboats', 'pots5'],
      gather: [
        { n: 15, ids: ['sand_penny'], name: 'Sand Penny', where: 'They lie on the Long Strand and the harbour beaches.' },
        { n: 8, ids: ['sandcastle_scuttler', 'tidecoin_bream'], name: 'Sandcastle Scuttler or Tidecoin Bream', where: 'Both come from the sea, off any beach.' },
        { n: 6, ids: ['harbour_mitt_crab'], name: 'Harbour Mitt Crab', where: 'They climb into crab pots left in the sea.' },
        { n: 1, ids: ['wanderers_compass'], name: 'Wanderer\u2019s Compass', where: 'Buried treasure. A map in a bottle shows where to dig.' }
      ] },
    { id: 'greenhouse', name: 'Greenhouse', plot: 'greenhouse', pot: 30000, party: 'Lantern Night', keep: 'k_greenhouse', title: 'lantern',
      what: 'A glasshouse by Nook Lane that grows bait, where meadow bugs live all year.',
      opens: ['freebait', 'winterbugs'],
      gather: [
        { n: 20, ids: ['seafoam_glass'], name: 'Seafoam Glass', where: 'For the panes. It washes up on the harbour beaches.' },
        { n: 12, ids: ['buttercup_flutter', 'clover_bumble'], name: 'Buttercup Flutter or Clover Bumble', where: 'They visit the flowers from spring to autumn.' },
        { n: 8, ids: ['marmalade_wing', 'plum_petalwing'], name: 'Marmalade Wing or Plum Petalwing', where: 'They visit the flowers on warm days.' },
        { n: 8, ids: ['toffee_ramshorn'], name: 'Toffee Ramshorn', where: 'They creep along the pond and river banks by day.' }
      ] },
    { id: 'lamp', name: 'Lamp Room', plot: 'lampClimb', pot: 45000, party: 'Harbour Supper', keep: 'k_lamp', title: 'lamplighter',
      what: 'Stairs up the lighthouse, the best view on the island, and a lamp anyone can light for night fishing.',
      opens: ['lampclimb', 'lamplight'],
      gather: [
        { n: 15, ids: ['wick_lanternfish'], name: 'Wick Lanternfish', where: 'They rise in the Lighthouse Deep in the evening and at night.' },
        { n: 10, ids: ['lantern_moth'], name: 'Lantern Moth', where: 'They circle the lanterns after dark.' },
        { n: 12, ids: ['glimmer_firefly', 'moonbead_snail'], name: 'Glimmer Firefly or Moonbead Snail', where: 'Fireflies by the lanterns on warm nights; the snails glow at the sea\u2019s edge at night.' },
        { n: 1, ids: ['captains_spyglass'], name: 'Captain\u2019s Spyglass', where: 'Buried treasure. A map in a bottle shows where to dig.' }
      ] },
    { id: 'windmill', name: 'Windmill Farm', plot: 'windmill', pot: 65000, party: 'Grand Island Fair', keep: 'k_windmill', title: 'heart',
      what: 'A mill at West Point that grinds ground bait, with fields where the field bugs live.',
      opens: ['groundbait', 'fieldbugs'],
      gather: [
        { n: 20, ids: ['kelp_wrasse', 'sandy_flatling'], name: 'Kelp Wrasse or Sandy Flatling', where: 'Both come from the sea; try off West Point.' },
        { n: 12, ids: ['fiddle_cricket', 'hayfield_hopper', 'crumb_ant'], name: 'Fiddle Cricket, Hayfield Hopper or Crumb Ant', where: 'In the grass and on open ground.' },
        { n: 10, ids: ['driftwood_knot'], name: 'Driftwood Knot', where: 'They wash up at West Point and on the marsh and north shores.' },
        { n: 6, ids: ['gumdrop_anemone', 'teacup_urchin'], name: 'Gumdrop Anemone or Teacup Urchin', where: 'In the rock pools at low tide.' }
      ] },
    { id: 'observatory', name: 'Observatory', plot: 'observatory', pot: 90000, party: 'Founders\u2019 Day', keep: 'k_observatory', title: 'founder',
      what: 'A dome and telescope in the far Highlands. Meteor nights come a little more often, and star pieces land close by.',
      opens: ['dome', 'meteors'],
      gather: [
        { n: 15, ids: ['snowmelt_char'], name: 'Snowmelt Char', where: 'In the clifftop river by the Cloudtop springs. It needs the Bamboo Rod.' },
        { n: 10, ids: ['owl_eyed_burbot'], name: 'Owl-Eyed Burbot', where: 'In the Mountain Lake in the evening and at night.' },
        { n: 12, ids: ['thimble_spinner'], name: 'Thimble Spinner', where: 'On tree trunks in the pine woods after dark.' },
        { n: 3, ids: ['stardust_shard', 'moondrop_pearl'], name: 'Stardust Shard or Moondrop Pearl', where: 'Shards fall on meteor nights; pearls are buried treasure.' }
      ] }
  ];
  /* what the projects bring, in plain words. live: true = in the game today. */
  E.PROJ_OPENS = {
    bridge: { name: 'The bridge over the river, with a bench to fish from', live: true },
    lift: { name: 'The lift up to the Highlands', live: true },
    pots5: { name: 'Room for a fourth and a fifth crab pot (Barnaby sells them)', live: true },
    coastboats: { name: 'Coast boats to row between three jetties' },
    freebait: { name: 'A little free bait from the glasshouse each day' },
    winterbugs: { name: 'Meadow bugs all year round, winter too' },
    lampclimb: { name: 'Stairs up the lighthouse to the best view on the island' },
    lamplight: { name: 'A lamp anyone can light for night fishing' },
    groundbait: { name: 'Ground bait from the mill each day' },
    fieldbugs: { name: 'Fields where the field bugs live' },
    dome: { name: 'The dome and its telescope in the far Highlands' },
    meteors: { name: 'Meteor nights a little more often, and star pieces landing close by' }
  };
  E.PROJ_GIVE = [500, 2000];     // the "give shells" buttons, besides "all it still needs"
  E.PROJ_THING = 100;            // board `proj` value = shells given + this much per thing given

  /* ---------- growing your home ---------- */
  /* In order. Built at once, the price goes into the home book at the bank; the next step opens when the book is clear.
     `size` = the nook.size this step sets (nook.js keeps reading save.nook.size). A save that already has a bigger room
     has those steps marked got and paid (home.js). */
  E.HOME_STEPS = [
    { id: 'room1', name: 'Roomy room', price: 3000, size: 1, what: 'A bigger room (15 x 11), with space for more tanks.' },
    { id: 'porch', name: 'Front porch', price: 5000, what: 'A porch with a bench and a lamp, two spots for outdoor pieces and two new door looks.' },
    { id: 'garden', name: 'Garden plot', price: 7000, what: 'A flower bed whose look you choose. One gentle bug visits each day part.' },
    { id: 'room2', name: 'Grand room', price: 10000, size: 2, what: 'A grand room (18 x 13).' },
    { id: 'cellar', name: 'Cellar', price: 14000, what: 'A cool cellar: a hatch by your front door that opens your home storage, and five more slots in your bag.', chest: 30, bag: 5 },
    { id: 'room3', name: 'Great Hall', price: 18000, size: 3, what: 'The Great Hall (22 x 16).' },
    { id: 'storey', name: 'Two-storey cottage', price: 15000, what: 'The outside grows: taller, a chimney with smoke and a weathervane. Family see it on Nook Lane.' },
    { id: 'loft', name: 'Loft', price: 24000, what: 'A second room upstairs with its own wallpaper and floor. Charm counts both.' },
    { id: 'pond', name: 'Garden pond', price: 30000, what: 'A little pond by the house where four of your own fish swim outdoors.', fish: 4 }
  ];
  E.HOME_SHARE = [0, .1, .25, .5];   // "put a share of each sale toward my home" choices (bank.share); off by default

  /* ---------- the bank ---------- */
  /* resetStart: the purse every islander from before the new economy starts again from (the one-time recount in bank.js;
     change this one number to change it). Then: interest a real day, its daily cap, days paid at once, the share of
     life.earned all interest may reach, and the shells at which the notebook first mentions the bank.
     `keep` is no longer used by the bank (it was the pocket kept by the old move to savings); wiki.js still reads it for
     one sentence, so it stays until that sentence is reworded. */
  E.BANK = { resetStart: 500, rate: .005, dayMax: 150, daysMax: 3, lifeCap: .1, tellAt: 1000, keep: 200 };

  /* ---------- collections ---------- */
  /* One line per kind: name, found / total, five pips at these shares. count says how a line is counted:
     { fish: water } kinds in the journal from that water; { find: kind } kinds in the finds journal;
     { gold: 1 } kinds with a golden catch; { medal: 1 } kinds with any size medal (the Big One is left out of both);
     { shop: id } pieces owned of everything that shop sells (item keys, so the line grows as pieces are added).
     gifts[group][pip]: shells, bait, and flags keep / plaque / trophy / title for a piece or title named on the line. */
  E.COLLECTIONS = {
    pips: [.10, .25, .50, .75, 1],
    gifts: {
      water: [{ shells: 60 }, { shells: 120, bait: 2 }, { shells: 250, keep: 1 }, { shells: 400 }, { shells: 700, plaque: 1 }],
      other: [{ shells: 100 }, { shells: 200, bait: 3 }, { shells: 400, keep: 1 }, { shells: 600 }, { shells: 1000, trophy: 1, title: 1 }],
      shop: [{ shells: 60 }, { shells: 120 }, { shells: 250 }, { shells: 400 }, { shells: 800 }]      // owning what a shop sells: small thank-yous, never enough to pay for the pieces
    },
    lines: [
      { id: 'w_pond', name: 'Pond fish', short: 'Pond', group: 'water', count: { fish: 'pond' }, keep: 'k_w_pond', plaque: 'p_w_pond' },
      { id: 'w_river', name: 'River fish', short: 'River', group: 'water', count: { fish: 'river' }, keep: 'k_w_river', plaque: 'p_w_river' },
      { id: 'w_sea', name: 'Sea fish', short: 'Sea', group: 'water', count: { fish: 'sea' }, keep: 'k_w_sea', plaque: 'p_w_sea' },
      { id: 'w_pier', name: 'Pier fish', short: 'Pier', group: 'water', count: { fish: 'pier' }, keep: 'k_w_pier', plaque: 'p_w_pier' },
      { id: 'w_mouth', name: 'River Mouth fish', short: 'River Mouth', group: 'water', count: { fish: 'mouth' }, keep: 'k_w_mouth', plaque: 'p_w_mouth' },
      { id: 'w_cliff', name: 'Clifftop River fish', short: 'Clifftop River', group: 'water', count: { fish: 'cliff' }, keep: 'k_w_cliff', plaque: 'p_w_cliff' },
      { id: 'w_lake', name: 'Mountain Lake fish', short: 'Mountain Lake', group: 'water', count: { fish: 'lake' }, keep: 'k_w_lake', plaque: 'p_w_lake' },
      { id: 'w_reef', name: 'Coral Cove fish', short: 'Coral Cove', group: 'water', count: { fish: 'reef' }, keep: 'k_w_reef', plaque: 'p_w_reef' },
      { id: 'w_deep', name: 'Lighthouse Deep fish', short: 'Lighthouse Deep', group: 'water', count: { fish: 'deep' }, keep: 'k_w_deep', plaque: 'p_w_deep' },
      { id: 'w_cave', name: 'Sea Cave fish', short: 'Sea Cave', group: 'water', count: { fish: 'cave' }, keep: 'k_w_cave', plaque: 'p_w_cave' },
      { id: 'w_open', name: 'Open Sea fish', short: 'Open Sea', group: 'water', count: { fish: 'open' }, keep: 'k_w_open', plaque: 'p_w_open' },
      { id: 'bugs', name: 'Bugs', short: 'Bugs', group: 'other', count: { find: 'bug' }, keep: 'k_bugs', trophy: 't_bugs', title: 'c_bugs' },
      { id: 'creatures', name: 'Sea creatures', short: 'Sea creatures', group: 'other', count: { find: 'creature' }, keep: 'k_creatures', trophy: 't_creatures', title: 'c_creatures' },
      { id: 'shells', name: 'Shells and beach finds', short: 'Beach finds', group: 'other', count: { find: 'shell' }, keep: 'k_shells', trophy: 't_shells', title: 'c_shells' },
      { id: 'treasures', name: 'Treasures', short: 'Treasures', group: 'other', count: { find: 'treasure' }, keep: 'k_treasures', trophy: 't_treasures', title: 'c_treasures' },
      { id: 'golden', name: 'Golden fish', short: 'Golden', group: 'other', count: { gold: 1 }, keep: 'k_golden', trophy: 't_golden', title: 'c_golden' },
      { id: 'records', name: 'Records', short: 'Records', group: 'other', count: { medal: 1 }, keep: 'k_records', trophy: 't_records', title: 'c_records' },
      { id: 'wardrobe', name: 'Wardrobe', short: 'Wardrobe', group: 'shop', count: { shop: 'tailor' } },
      { id: 'furniture', name: 'Furniture', short: 'Furniture', group: 'shop', count: { shop: 'workshop' } }
    ]
  };

  /* ---------- what each thing needs ---------- */
  /* NEEDS[key] = { name, needs: [one need each], opens (optional plain words) }. X.needText(key) turns a row into a
     sentence with the player's own numbers; X.meets(key) says whether every need is met. Kinds of need:
       { shells: n }        that many shells (pocket plus savings); where a price is looked up it comes from cost(key)
       { cost: 1 }          the price of this very key from NN_ECON.cost(key) (so the number lives in PRICES only)
       { kinds: n }         kinds of fish found (journal)
       { finds: n }         kinds of finds found
       { caught: n }        fish caught in all
       { has: key }         another key owned first ('rod:1', 'kit:fly', 'lure:reed')
       { proj: id }         a family project built
       { home: id }         a home step built;  { book: 1 } the home book clear
       { hearts: n, who }   hearts with an islander
       { when: name }       a condition a module answers for (X.needKind(name, { ok(), text() })): tide, daylight, winter ...
     A later shop, the wiki and the info booth can read the same rows. */
  E.NEEDS = {
    'rod:1': { name: 'Bamboo Rod', needs: [{ cost: 1 }], opens: 'Bigger river and pier fish.' },
    'rod:2': { name: 'Reef Rod', needs: [{ has: 'rod:1' }, { cost: 1 }, { kinds: 40 }], opens: 'Deep water and heavy fighters.' },
    'rod:3': { name: 'Moonwood Rod', needs: [{ has: 'rod:2' }, { cost: 1 }, { kinds: 90 }], opens: 'The legends.' },
    'pot:1': { name: 'Crab pot', needs: [{ cost: 1 }] },
    'pot:2': { name: 'Second crab pot', needs: [{ cost: 1 }] },
    'pot:3': { name: 'Third crab pot', needs: [{ cost: 1 }] },
    'pot:4': { name: 'Fourth crab pot', needs: [{ proj: 'boathouse' }, { cost: 1 }] },
    'pot:5': { name: 'Fifth crab pot', needs: [{ proj: 'boathouse' }, { cost: 1 }] },
    'bag:1': { name: 'Roomy Bag (30 slots)', needs: [{ cost: 1 }], opens: 'Thirty slots instead of twenty.' },
    'bag:2': { name: 'Voyager\u2019s Bag (40 slots)', needs: [{ has: 'bag:1' }, { cost: 1 }], opens: 'Forty slots, the most a bag can hold.' },
    'spell': { name: 'Hourglass Spell', needs: [{ cost: 1 }, { when: 'alone' }] },
    'lure:flicker': { name: 'Flicker Fly', needs: [{ cost: 1 }] },
    'lure:reed': { name: 'Reed Spinner', needs: [{ cost: 1 }] },
    'lure:thumper': { name: 'Thumper Spoon', needs: [{ cost: 1 }] },
    'lure:plumb': { name: 'Plumb Jig', needs: [{ cost: 1 }] },
    'lure:moon': { name: 'Moonbeam Minnow', needs: [{ cost: 1 }] },
    'kit:fly': { name: 'Fly Rod kit', needs: [{ cost: 1 }], opens: 'Fly fish in the river and the clifftop river.' },
    'kit:lantern': { name: 'Fishing Lantern', needs: [{ cost: 1 }], opens: 'Night fish in still and salt water.' },
    'way:ice': { name: 'Ice fishing', needs: [{ caught: 3 }, { when: 'winter' }], opens: 'Ice fish in the pond and the Mountain Lake.' },
    'area:cave': { name: 'Sea Cave', needs: [{ when: 'lowtide' }] },
    'area:open': { name: 'Open Sea', needs: [] },
    'area:snorkel': { name: 'Snorkelling', needs: [{ when: 'snorkel' }] },
    'menu:tackle': { name: 'Tackle box', needs: [{ caught: 3 }] },
    'menu:legends': { name: 'Legend hunts', needs: [{ caught: 3 }] },
    'menu:snaps': { name: 'Snapshot Book', needs: [{ caught: 3 }] },
    'friend:tips': { name: 'Islander tips', needs: [{ hearts: 3 }] },
    'friend:visits': { name: 'Islander visits', needs: [{ hearts: 4 }] },
    'home:next': { name: 'The next home step', needs: [{ book: 1 }] }
  };
  /* each project needs the one before it; each home step the one before it and a clear book */
  E.PROJECTS.forEach(function (p, i) { E.NEEDS['proj:' + p.id] = { name: p.name, needs: i ? [{ proj: E.PROJECTS[i - 1].id }] : [] }; });
  E.HOME_STEPS.forEach(function (s, i) { E.NEEDS['home:' + s.id] = { name: s.name, needs: i ? [{ home: E.HOME_STEPS[i - 1].id }, { book: 1 }] : [{ book: 1 }] }; });

  /* ---------- the shops (thirteenth pass) ---------- */
  /* Barnaby is the general store (he buys, and sells bait, crab pots and the time spell). Everything else is sold in one
     of the shops below. A shop: its keeper (the greeter key in buildings.js), its place (NNWorld.place name), the kinds of
     item key it sells, and its shelf rules. `groups` are the parts of the shelf that change each real day: each has
     `slots` (about how many ordinary pieces a day) and, for decor, the decor kinds that belong to it. `seasonal` is how
     many in-season pieces stand in the seasonal corner. The whole contract is in BUILD_API.md ("Shops"). */
  E.SHOPS = {
    tackle: { name: 'Tackle Shop', who: 'Bramble', keeper: 'tackle', place: 'tackle', types: ['rod', 'lure', 'kit'], icon: '🎣', why: 'tackle',
      shelfName: 'On the wall', hello: 'Rods, lures and kits. They are always here, and each one says what it needs.', groups: [], seasonal: 0 },
    tailor: { name: 'Needle & Thread', who: 'Fennel', keeper: 'tailor', place: 'tailor', types: ['wear'], icon: '🧵', why: 'wear',
      shelfName: 'On the rail today', hello: 'The rail changes every day. Anything you miss comes round again.',
      groups: [{ id: 'clothes', name: 'On the rail today', slots: 6 }], seasonal: 2 },
    workshop: { name: 'The Workshop', who: 'Oakley', keeper: 'workshop', place: 'workshop', types: ['decor'], icon: '🪑', why: 'decor',
      shelfName: 'On the floor today', hello: 'Fresh pieces on the floor every day. Anything you miss comes round again.',
      groups: [{ id: 'room', name: 'For your rooms', slots: 5, kinds: ['floor', 'wall', 'paper', 'flr'] }, { id: 'tank', name: 'For your tanks', slots: 3, kinds: ['tank', 'orn', 'sub', 'back', 'light'] }], seasonal: 2 }
  };
  /* The daily shelf (the draw itself is in shops.js). An ordinary piece comes round once every `cycle` days, where
     cycle = pieces in its group / slots, never under cycleMin or over cycleMax; a rare piece once every rare[rarity] days;
     a seasonal piece once every seasonYears island years at most, while its season is on. So the longest anyone waits:
     ordinary 2 x cycleMax - 1 = 19 real days, rare 23 / 31 / 41 real days, seasonal 3 island years (about 20 real days). */
  E.SHELF = { cycleMin: 2, cycleMax: 10, rare: [0, 12, 16, 21], seasonYears: 3, seed: 7331 };
  E.SEASON_ICON = ['🌱', '☀️', '🍂', '❄️'];
  /* Where each sellable thing is sold and how it turns up. Key: 'rod:<n>', 'lure:<id>', 'kit:<id>', 'wear:<slot>:<id>',
     'decor:<id>'. Tag: { shop, staple (always there), season: [0..3] (0 spring .. 3 winter), festival (only on festival
     days), rare: 1..3 (turns up less often), set: 'name' (a small badge) }. No staple, season, festival or rare = an
     ordinary piece that rotates. A NEW row may carry its tag on itself instead (`tag: { season: [1] }` on a wardrobe or
     decor row; shop is then worked out from the key), so adding a piece never needs this file. check() lists any
     sellable thing with no tag. */
  var TK = { shop: 'tackle', staple: 1 }, TL = function (o) { o = o || {}; o.shop = 'tailor'; return o; }, WS = function (o) { o = o || {}; o.shop = 'workshop'; return o; };
  E.TAGS = {
    'rod:1': TK, 'rod:2': TK, 'rod:3': TK, 'lure:flicker': TK, 'lure:reed': TK, 'lure:thumper': TK, 'lure:plumb': TK, 'lure:moon': TK, 'kit:fly': TK, 'kit:lantern': TK,
    /* the Tailor */
    'wear:hat:bucket': TL({ staple: 1 }), 'wear:hat:cap': TL(), 'wear:hat:beanie': TL({ season: [2, 3] }), 'wear:hat:boater': TL({ season: [0, 1] }), 'wear:hat:flower': TL({ season: [0] }),
    'wear:hat:frog': TL({ rare: 1 }), 'wear:hat:captain': TL({ rare: 2, set: 'Harbour' }),
    'wear:body:sweater': TL({ season: [2, 3] }), 'wear:body:dress': TL({ season: [0, 1] }), 'wear:body:raincoat': TL(), 'wear:body:wader': TL({ set: 'Harbour' }),
    'wear:acc:scarf': TL({ season: [2, 3] }), 'wear:acc:glasses': TL(), 'wear:acc:backpack': TL(), 'wear:acc:bandana': TL({ staple: 1 }),
    /* the Workshop: tanks and the display pieces are always there */
    'decor:t_bowl': WS({ staple: 1 }), 'decor:t_medium': WS({ staple: 1 }), 'decor:t_tall': WS({ staple: 1 }), 'decor:t_pond': WS({ staple: 1 }), 'decor:t_large': WS({ staple: 1 }), 'decor:t_wall': WS({ staple: 1 }), 'decor:t_reef': WS({ staple: 1 }),
    'decor:f_pedestal': WS({ staple: 1 }), 'decor:f_terrarium': WS({ staple: 1 }), 'decor:w_plaque': WS({ staple: 1 }), 'decor:w_shelf': WS({ staple: 1 }),
    'decor:o_grass': WS({ staple: 1 }), 'decor:o_rocks': WS({ staple: 1 }), 'decor:s_gravel': WS({ staple: 1 }), 'decor:b_deep': WS({ staple: 1 }),
    /* tank things */
    'decor:o_kelp': WS(), 'decor:o_fern': WS(), 'decor:o_redleaf': WS({ season: [2] }), 'decor:o_coral_pink': WS({ set: 'Coral Garden' }), 'decor:o_coral_blue': WS({ set: 'Coral Garden' }), 'decor:o_braincoral': WS({ set: 'Coral Garden' }),
    'decor:o_anemone': WS({ set: 'Coral Garden' }), 'decor:o_arch': WS(), 'decor:o_driftwood': WS(), 'decor:o_chest': WS({ rare: 1 }), 'decor:o_ship': WS({ rare: 2 }), 'decor:o_castle': WS({ season: [1] }),
    'decor:o_helmet': WS(), 'decor:o_urn': WS(), 'decor:o_clam': WS({ rare: 1 }), 'decor:o_bubbler': WS(), 'decor:o_cave': WS(), 'decor:o_lighthouse': WS({ rare: 1, set: 'Harbour' }), 'decor:o_anchor': WS({ set: 'Harbour' }),
    'decor:s_pebble': WS(), 'decor:s_white': WS({ season: [3] }), 'decor:s_black': WS(), 'decor:s_coral': WS({ set: 'Coral Garden' }), 'decor:s_moss': WS(),
    'decor:b_kelp': WS(), 'decor:b_reef': WS({ set: 'Coral Garden' }), 'decor:b_sunset': WS({ season: [1] }), 'decor:b_night': WS({ rare: 1 }), 'decor:b_cave': WS({ rare: 1 }),
    'decor:l_blue': WS(), 'decor:l_pink': WS(), 'decor:l_green': WS(), 'decor:l_gold': WS({ season: [2] }), 'decor:l_rainbow': WS({ rare: 2 }),
    /* room things */
    'decor:f_rug_round': WS(), 'decor:f_rug_stripe': WS(), 'decor:f_rug_fish': WS({ rare: 1 }), 'decor:f_plant_palm': WS({ season: [1] }), 'decor:f_plant_fern': WS({ season: [0] }), 'decor:f_lamp': WS(), 'decor:f_lantern': WS({ season: [1, 2] }),
    'decor:f_armchair': WS(), 'decor:f_stool': WS(), 'decor:f_table': WS(), 'decor:f_bookshelf': WS(), 'decor:f_stove': WS({ season: [2, 3] }), 'decor:f_crates': WS({ set: 'Harbour' }), 'decor:f_barrel': WS({ set: 'Harbour' }),
    'decor:f_wheel': WS({ rare: 1, set: 'Harbour' }), 'decor:f_bench': WS(), 'decor:f_rodrack': WS(), 'decor:f_globe': WS({ rare: 1 }), 'decor:f_fountain': WS({ rare: 3 }),
    'decor:w_painting_sea': WS(), 'decor:w_painting_isle': WS(), 'decor:w_net': WS({ set: 'Harbour' }), 'decor:w_clock': WS(), 'decor:w_porthole': WS({ set: 'Harbour' }), 'decor:w_bunting': WS({ festival: 1 }), 'decor:w_lifering': WS({ set: 'Harbour' }), 'decor:w_lights': WS({ season: [3] }),
    'decor:p_cream': WS(), 'decor:p_seafoam': WS(), 'decor:p_rose': WS({ season: [0] }), 'decor:p_navy': WS({ rare: 1 }), 'decor:p_coral': WS({ set: 'Coral Garden' }),
    'decor:r_tiles': WS(), 'decor:r_sandstone': WS(), 'decor:r_mat': WS(), 'decor:r_dark': WS()
  };
  /* ---------- small lookups (no game state) ---------- */
  var FISH = window.NN_FISH || [], FINDS = window.NN_FINDS || [], BIG = 'the_big_one';
  var fishBy = {}, findBy = {}; FISH.forEach(function (f) { fishBy[f.id] = f; }); FINDS.forEach(function (f) { findBy[f.id] = f; });
  var decor = function () { return (window.NN_DECORINFO && NN_DECORINFO.byId) || {}; };
  E.proj = function (id) { for (var i = 0; i < E.PROJECTS.length; i++) if (E.PROJECTS[i].id === id) return E.PROJECTS[i]; return null; };
  E.pot = function (id) { var p = E.proj(id); return p ? Math.max(100, Math.round(p.pot * E.PROJ_SCALE / 100) * 100) : 0; };
  E.step = function (id) { for (var i = 0; i < E.HOME_STEPS.length; i++) if (E.HOME_STEPS[i].id === id) return E.HOME_STEPS[i]; return null; };
  E.line = function (id) { var L = E.COLLECTIONS.lines; for (var i = 0; i < L.length; i++) if (L[i].id === id) return L[i]; return null; };
  /* every id a collection line counts */
  E.lineIds = function (line) {
    line = typeof line === 'string' ? E.line(line) : line; if (!line) return []; var c = line.count;
    if (c.fish) return FISH.filter(function (f) { return f.water === c.fish && f.id !== BIG; }).map(function (f) { return f.id; });   /* the Big One needs a second player, so no seal line counts it */
    if (c.find) return FINDS.filter(function (f) { return f.kind === c.find; }).map(function (f) { return f.id; });
    if (c.shop) return E.shopItems().filter(function (k) { var t = E.tag(k); return t && t.shop === c.shop; });
    return FISH.filter(function (f) { return f.id !== BIG; }).map(function (f) { return f.id; });
  };
  /* how many found fill pip i (0..4) of a line with this total */
  E.pipAt = function (total, i) { return Math.max(1, Math.ceil(total * E.COLLECTIONS.pips[i] - 1e-9)); };
  E.lineGift = function (line, pip) { line = typeof line === 'string' ? E.line(line) : line; return (line && E.COLLECTIONS.gifts[line.group] || [])[pip] || null; };
  /* what Barnaby pays for a plain one before the wanted list and the size bonus */
  E.sellFish = function (f, gold) { return f ? f.price * (E.SELL.rar[f.rarity - 1] || 1) * (gold ? E.SELL.gold : 1) : 0; };
  E.sellFind = function (f) { return f ? Math.round(f.price * (E.SELL.find[f.rarity - 1] || 1)) : 0; };
  E.stampShells = function (n) { var s = E.GIFTS.stamp; return Math.min(s.max, Math.round((n || 0) * s.mul / s.step) * s.step); };
  /* One door for every price. Keys: 'rod:<0..3>', 'bait', 'bait5', 'spell', 'pot:<1..5>' (or 'pot' with n = pots owned),
     'lure:<id>', 'kit:<id>', 'decor:<id>', 'wear:<slot>:<id>' (pass the wardrobe row's own price as n), 'title:<id>',
     'home:<step>', 'proj:<id>' (its pot). shop = a key of PRICES.shops. Returns null for a key it does not know. */
  E.cost = function (key, n, shop) {
    var P = E.PRICES, k = String(key).split(':'), a = k[0], b = k[1], v = null;
    if (a === 'rod') v = P.rods[+b];
    else if (a === 'bait') v = P.bait; else if (a === 'bait5') v = P.bait5; else if (a === 'spell') v = P.spell;
    else if (a === 'pot') v = P.pots[b ? +b - 1 : (n || 0)];
    else if (a === 'bag') v = P.bags[+b - 1];
    else if (a === 'lure') v = P.lures[b]; else if (a === 'kit') v = P.kits[b]; else if (a === 'title') v = P.titles[b];
    else if (a === 'decor') { var d = decor()[b]; v = d && d.price != null ? Math.round(d.price * P.decorMul / 10) * 10 : null; }
    else if (a === 'wear') v = n != null ? Math.round(n * P.wearMul / 10) * 10 : null;
    else if (a === 'home') { var s = E.step(b); v = s ? s.price : null; }
    else if (a === 'proj') v = E.proj(b) ? E.pot(b) : null;
    if (v == null) return null;
    return Math.round(v * ((shop && P.shops[shop]) || 1));
  };
  /* What is on a shop's shelf on a real day: a list of item keys (staples first), or null = everything (Barnaby, or
     before shops.js has loaded). The draw itself lives in shops.js (NNShops.shelf). */
  E.shelf = function (shop, day) { var S = window.NNShops; if (!E.SHOPS[shop] || !S || !S.shelf) return null; var r = S.shelf(shop, day); return r ? r.keys : null; };
  /* Every sellable thing as an item key, in data order: rods 1..3, lures, kits with a price, wardrobe rows with a price
     and no `src`, decor rows with src 'shop'. Wardrobe rows live in actors.js, which loads after this file, so this is
     worked out when asked. */
  E.wearSlots = function () { var W = (window.NNActors && NNActors.WEAR) || {}; return Object.keys(W).filter(function (k) { return Array.isArray(W[k]) && W[k][0] && typeof W[k][0] === 'object'; }); };
  E.shopItems = function () {
    var P = E.PRICES, out = [], W = (window.NNActors && NNActors.WEAR) || {}, i;
    for (i = 1; i < P.rods.length; i++) out.push('rod:' + i);
    Object.keys(P.lures).forEach(function (id) { out.push('lure:' + id); });
    Object.keys(P.kits).forEach(function (id) { if (P.kits[id] > 0) out.push('kit:' + id); });
    E.wearSlots().forEach(function (slot) { W[slot].forEach(function (it) { if (it.price > 0 && !it.src) out.push('wear:' + slot + ':' + it.id); }); });
    (window.NN_DECOR || []).forEach(function (d) { if (d.src === 'shop') out.push('decor:' + d.id); });
    return out;
  };
  /* the data row behind an item key (a wardrobe or decor row), or null for rods, lures and kits */
  E.itemRow = function (key) {
    var k = String(key).split(':');
    if (k[0] === 'decor') return decor()[k[1]] || null;
    if (k[0] === 'wear') { var L = ((window.NNActors && NNActors.WEAR) || {})[k[1]] || []; for (var i = 0; i < L.length; i++) if (L[i].id === k[2]) return L[i]; }
    return null;
  };
  /* an item's tag: the TAGS row, else the tag the data row carries (shop worked out from the key), else null */
  var TYPE_SHOP = null, tagMemo = {};
  E.shopOfType = function (type) { if (!TYPE_SHOP) { TYPE_SHOP = {}; Object.keys(E.SHOPS).forEach(function (id) { E.SHOPS[id].types.forEach(function (t) { if (!TYPE_SHOP[t]) TYPE_SHOP[t] = id; }); }); } return TYPE_SHOP[type] || null; };
  E.tag = function (key) {
    if (E.TAGS[key]) return E.TAGS[key]; if (tagMemo[key]) return tagMemo[key];
    var r = E.itemRow(key); if (!r || !r.tag) return null; var t = {}, k; for (k in r.tag) t[k] = r.tag[k]; if (!t.shop) t.shop = E.shopOfType(String(key).split(':')[0]);
    return (tagMemo[key] = t);
  };
  /* Any id in plain words, for the wiki and the info booth: { name, what, where } or null. */
  E.describe = function (id) {
    var f = fishBy[id]; if (f) return { name: f.name, what: 'A fish.', where: ((window.NN_FISHINFO || {}).waters || {})[f.water] || '' };
    f = findBy[id]; if (f) return { name: f.name, what: (((window.NN_FINDINFO || {}).kinds || {})[f.kind] || 'A find') + '.', where: ((((window.NN_FINDINFO || {}).wheres || {})[f.kind]) || {})[f.where] || '' };
    var p = E.proj(id); if (p) return { name: p.name, what: p.what, where: 'A family project.' };
    var s = E.step(id); if (s) return { name: s.name, what: s.what, where: 'A step for your home.' };
    var l = E.line(id); if (l) return { name: l.name, what: 'A collection.', where: '' };
    var nd = E.NEEDS[id]; if (nd) return { name: nd.name, what: nd.opens || '', where: '' };
    return null;
  };

  /* Self-check: every broken reference, empty when all is well. check(true) also lists what other files still owe
     (keepsake pieces and titles that are named here but not made yet). */
  E.check = function (strict) {
    var out = [], thing = function (id) { return fishBy[id] || findBy[id]; }, seen = {};
    var plots = (window.NN_WORLDDATA && NN_WORLDDATA.SPOTS && NN_WORLDDATA.SPOTS.plots) || (window.NNWorld && NNWorld.SPOTS && NNWorld.SPOTS.plots) || null;
    if (E.SELL.rar.length !== 5 || E.SELL.find.length !== 5) out.push('SELL needs five rarities');
    if (E.PRICES.rods.length !== 4) out.push('PRICES.rods needs four rods');
    if (!E.PRICES.bags || E.PRICES.bags.length !== 2 || !(E.PRICES.bags[0] > 0) || !(E.PRICES.bags[1] > E.PRICES.bags[0])) out.push('PRICES.bags needs two rising prices');
    if (E.GIFTS.rank.length !== 15 || E.GIFTS.rankBait.length !== 15) out.push('GIFTS.rank needs fifteen ranks');
    if (E.GIFTS.aquarium.length !== 12) out.push('GIFTS.aquarium needs twelve milestones');
    E.PROJECTS.forEach(function (p) {
      if (seen['p' + p.id]) out.push('project twice: ' + p.id); seen['p' + p.id] = 1;
      if (!(p.pot > 0)) out.push('project without a pot: ' + p.id);
      if (plots && !plots[p.plot]) out.push('project ' + p.id + ': no plot ' + p.plot);
      if (!p.gather || !p.gather.length) out.push('project without a gather list: ' + p.id);
      (p.opens || []).forEach(function (k) { if (!E.PROJ_OPENS[k] || !E.PROJ_OPENS[k].name) out.push('project ' + p.id + ': reward without words: ' + k); });
      if (p.built && !(p.opens || []).some(function (k) { return E.PROJ_OPENS[k] && E.PROJ_OPENS[k].live; })) out.push('project ' + p.id + ': built, but none of its rewards is live');
      (p.gather || []).forEach(function (g) { if (!(g.n > 0) || !g.ids || !g.ids.length) out.push('project ' + p.id + ': bad gather line'); (g.ids || []).forEach(function (id) { if (!thing(id)) out.push('project ' + p.id + ': unknown thing ' + id); if (id === BIG) out.push('project ' + p.id + ': the Big One cannot be asked for'); }); if (!g.name || !g.where) out.push('project ' + p.id + ': gather line without words'); });
      if (strict && p.keep && !decor()[p.keep]) out.push('pending: decor piece ' + p.keep + ' (keepsake of ' + p.id + ')');
    });
    E.HOME_STEPS.forEach(function (s) { if (seen['h' + s.id]) out.push('home step twice: ' + s.id); seen['h' + s.id] = 1; if (!(s.price > 0)) out.push('home step without a price: ' + s.id); });
    E.COLLECTIONS.lines.forEach(function (l) {
      if (seen['l' + l.id]) out.push('collection twice: ' + l.id); seen['l' + l.id] = 1;
      if (!E.COLLECTIONS.gifts[l.group]) out.push('collection ' + l.id + ': unknown group'); if (!E.lineIds(l).length && FISH.length && !(l.count.shop && !(window.NNActors && NNActors.WEAR))) out.push('collection ' + l.id + ': counts nothing');
      if (strict) ['keep', 'plaque', 'trophy'].forEach(function (k) { if (l[k] && !decor()[l[k]]) out.push('pending: decor piece ' + l[k] + ' (' + l.id + ')'); });
    });
    ['water', 'other', 'shop'].forEach(function (g) { if ((E.COLLECTIONS.gifts[g] || []).length !== E.COLLECTIONS.pips.length) out.push('collection gifts: ' + g + ' needs one per pip'); });
    Object.keys(E.NEEDS).forEach(function (key) {
      var row = E.NEEDS[key]; if (!row.name) out.push('need without a name: ' + key);
      (row.needs || []).forEach(function (nd) {
        if (nd.cost && E.cost(key) == null) out.push('need ' + key + ': no price for it');
        if (nd.has && !E.NEEDS[nd.has]) out.push('need ' + key + ': unknown ' + nd.has);
        if (nd.proj && !E.proj(nd.proj)) out.push('need ' + key + ': unknown project ' + nd.proj);
        if (nd.home && !E.step(nd.home)) out.push('need ' + key + ': unknown home step ' + nd.home);
      });
    });
    Object.keys(E.PRICES.lures).forEach(function (id) { if (!E.NEEDS['lure:' + id]) out.push('lure without a need row: ' + id); });
    /* the shops: every sellable thing has a tag that makes sense, and every tag belongs to a real thing */
    var items = E.shopItems(), known = {}, haveWear = !!(window.NNActors && NNActors.WEAR);
    Object.keys(E.SHOPS).forEach(function (id) { var sh = E.SHOPS[id]; if (!sh.name || !sh.keeper || !sh.place || !sh.types || !sh.types.length) out.push('shop ' + id + ': needs name, keeper, place and types'); if (E.PRICES.shops[id] == null) out.push('shop ' + id + ': no PRICES.shops multiplier');
      (sh.groups || []).forEach(function (g) { if (!g.id || !g.name || !(g.slots > 0)) out.push('shop ' + id + ': a shelf group needs id, name and slots'); }); });
    items.forEach(function (key) {
      known[key] = 1; var t = E.tag(key), type = key.split(':')[0];
      if (!t) { out.push('shop item without a tag: ' + key); return; }
      var sh = E.SHOPS[t.shop]; if (!sh) { out.push('tag ' + key + ': unknown shop ' + t.shop); return; }
      if (sh.types.indexOf(type) < 0) out.push('tag ' + key + ': ' + t.shop + ' does not sell ' + type);
      if (t.season && (!Array.isArray(t.season) || !t.season.length || t.season.some(function (n) { return n !== 0 && n !== 1 && n !== 2 && n !== 3; }))) out.push('tag ' + key + ': season must be a list of 0..3');
      if (t.rare != null && t.rare !== 1 && t.rare !== 2 && t.rare !== 3) out.push('tag ' + key + ': rare must be 1, 2 or 3');
      if (t.staple && (t.season || t.festival || t.rare)) out.push('tag ' + key + ': a staple cannot also be seasonal, festival or rare');
      if (t.rare && (t.season || t.festival)) out.push('tag ' + key + ': choose rare or seasonal, not both');
      if (type === 'decor' && !t.staple && sh.groups.length && !sh.groups.some(function (g) { return !g.kinds || g.kinds.indexOf((E.itemRow(key) || {}).kind) >= 0; })) out.push('tag ' + key + ': no shelf group of ' + t.shop + ' takes its kind');
      if (E.cost(key, (E.itemRow(key) || {}).price) == null) out.push('shop item without a price: ' + key);
    });
    Object.keys(E.TAGS).forEach(function (key) { if (!known[key] && (haveWear || key.indexOf('wear:') !== 0)) out.push('tag for nothing that is sold: ' + key); });
    return out;
  };

  window.NN_ECON = E;
})();
