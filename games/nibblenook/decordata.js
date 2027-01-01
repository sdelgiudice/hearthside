/* Nibble Nook: decor catalogue (tanks, tank ornaments and styles, furniture, wall things, wallpaper, flooring).
   Exposes window.NN_DECOR (rows) and window.NN_DECORINFO. Ids are stable once shipped (saves use them).
   All names and designs are original. Models and textures live in decorart.js (NNDecorArt).
   Row: { id, name, kind, price, src, w, d, ...kind fields, blurb }
     kind  tank | orn | sub | back | light | floor | wall | paper | flr
     src   'shop' (the Workshop sells it), 'start' (everyone owns it), or an exclusive source
           'treasure' | 'event' | 'family' | 'gold' | 'derby' | 'museum' (price is then its flavour value)
           'pip' | 'marigold' | 'tuck' are the islanders' gift sets (five floor pieces and one wall piece each)
           'project' | 'seal' are keepsakes, plaques and trophies from family projects and collections (never sold)
            'visitor' is brought by a travelling visitor (never on a shop shelf); `from` is the visitor's id in visitordata.js
     w, d  footprint in units (multiples of 0.5); wall things have only w (width along the wall) and y (hang height) */
(function () {
  'use strict';

  var DECOR = [];
  function row(kind, id, name, price, src, extra, blurb) {
    var r = { id: id, name: name, kind: kind, price: price, src: src || 'shop' };
    for (var k in extra) r[k] = extra[k];
    r.blurb = blurb; DECOR.push(r); return r;
  }
  function T(id, name, w, d, cap, slots, price, src, round, blurb) { row('tank', id, name, price, src, { w: w, d: d, cap: cap, slots: slots, round: !!round }, blurb); }
  function O(id, name, price, size, src, extra, blurb) { var e = { size: size }; for (var k in extra) e[k] = extra[k]; row('orn', id, name, price, src, e, blurb); }
  function S(id, name, price, src, c1, c2, blurb) { row('sub', id, name, price, src, { c1: c1, c2: c2 }, blurb); }
  function B(id, name, price, src, blurb) { return row('back', id, name, price, src, {}, blurb); }
  function L(id, name, price, src, color, cycle, blurb) { var e = { color: color }; if (cycle) e.cycle = true; row('light', id, name, price, src, e, blurb); }
  function F(id, name, w, d, price, src, extra, blurb) { var e = { w: w, d: d, solid: true }; for (var k in extra) e[k] = extra[k]; row('floor', id, name, price, src, e, blurb); }
  function Wl(id, name, w, y, price, src, extra, blurb) { var e = { w: w, y: y }; for (var k in extra) e[k] = extra[k]; row('wall', id, name, price, src, e, blurb); }
  function P(id, name, price, src, blurb) { return row('paper', id, name, price, src, {}, blurb); }
  function R(id, name, price, src, blurb) { return row('flr', id, name, price, src, {}, blurb); }

  /* ---------------- tanks ---------------- */
  T('t_bowl', 'Fish Bowl', 1, 1, 1, 1, 150, 'shop', true, 'A round glass bowl on a little stool, just right for one small friend.');
  T('t_small', 'Starter Tank', 1.5, 1, 2, 2, 300, 'start', false, 'Your very first tank. Every great collection starts here.');
  T('t_medium', 'Parlour Tank', 2.5, 1, 4, 3, 900, 'shop', false, 'A handsome tank with room for a little school.');
  T('t_tall', 'Column Tank', 1.5, 1.5, 4, 2, 1400, 'shop', true, 'A tall glass column where fish spiral up and down.');
  T('t_pond', 'Floor Pond', 3, 3, 6, 3, 2600, 'shop', true, 'A stone-rimmed pond set right into your floor.');
  T('t_large', 'Grand Tank', 4, 1.5, 8, 5, 3200, 'shop', false, 'Big enough for the ones that nearly got away.');
  T('t_wall', 'Panorama Tank', 6, 1.5, 12, 7, 7500, 'shop', false, 'A whole wall of water, like a window into the sea.');
  T('t_reef', 'Showpiece Reef', 4, 4, 16, 8, 14000, 'shop', true, 'The grand centrepiece: a towering reef you can walk all the way around.');

  /* ---------------- tank ornaments (size 1 = small, 2 = medium) ---------------- */
  O('o_kelp', 'Ribbon Kelp', 60, 2, 'shop', {}, 'Tall green ribbons that sway with the current.');
  O('o_fern', 'Fan Fern', 60, 1, 'shop', {}, 'A neat little fan of feathery fronds.');
  O('o_redleaf', 'Ruby Leaf', 90, 1, 'shop', {}, 'Broad red leaves for a splash of colour.');
  O('o_grass', 'Carpet Grass', 40, 1, 'shop', {}, 'A soft green tuft that shy fish love to nose through.');
  O('o_coral_pink', 'Blush Coral', 180, 2, 'shop', {}, 'Rosy branches with round, bobbly tips.');
  O('o_coral_blue', 'Staghorn Blue', 180, 2, 'shop', {}, 'Cool blue antlers reaching for the light.');
  O('o_braincoral', 'Thinking Coral', 220, 1, 'shop', {}, 'A wrinkly dome that looks deep in thought.');
  O('o_anemone', 'Waving Anemone', 260, 1, 'shop', {}, 'It waves hello to everyone who swims by.');
  O('o_rocks', 'Pebble Pile', 40, 1, 'shop', {}, 'A few smooth stones, stacked just so.');
  O('o_arch', 'Swim-Through Arch', 150, 2, 'shop', {}, 'Fish can\'t resist swimming through it. Again and again.');
  O('o_driftwood', 'Old Driftwood', 120, 2, 'shop', {}, 'A knobbly branch worn smooth by the tide.');
  O('o_chest', 'Treasure Chest', 400, 1, 'shop', {}, 'The lid is open just a crack, with gold peeking out.');
  O('o_ship', 'Sunken Sloop', 900, 2, 'shop', {}, 'A tiny shipwreck with a tattered sail and plenty of stories.');
  O('o_castle', 'Sand Castle', 500, 2, 'shop', {}, 'A castle that the tide will never wash away.');
  O('o_helmet', 'Diver\'s Helmet', 450, 1, 'shop', {}, 'An old brass helmet. Somebody small now lives inside.');
  O('o_urn', 'Tipped Urn', 300, 1, 'shop', {}, 'A clay pot on its side: the cosiest hideaway.');
  O('o_clam', 'Pearl Clam', 600, 1, 'shop', {}, 'A happy clam showing off its shiny pearl.');
  O('o_bubbler', 'Bubble Stone', 200, 1, 'shop', { bubbles: true }, 'Sends up a cheerful stream of bubbles all day long.');
  O('o_welcome', 'Welcome Sign', 60, 1, 'start', {}, 'A tiny driftwood sign that tells every new fish: you live here now.');
  O('o_cave', 'Fish Cottage', 350, 2, 'shop', {}, 'A snug little house with a round front door, fish-sized.');
  O('o_lighthouse', 'Tiny Lighthouse', 550, 2, 'shop', { glow: true }, 'Its little lamp guides lost minnows home.');
  O('o_anchor', 'Lost Anchor', 280, 2, 'shop', {}, 'Some boat is surely still looking for this.');
  O('o_stonehead', 'Sleepy Stone Face', 1200, 2, 'treasure', {}, 'An old carved face, dozing peacefully under the moss.');
  O('o_star', 'Fallen Star', 2000, 1, 'event', { glow: true }, 'It fell from the sky one special night and still glows softly. Yours when you have picked up three star pieces on meteor nights.');
  O('o_crystal', 'Glow Crystals', 1500, 1, 'treasure', { glow: true }, 'Crystals that shimmer like a night-light for your fish.');
  O('o_goldfish', 'Golden Minnow Idol', 3000, 1, 'gold', { glow: true }, 'A gleaming golden minnow, for those with golden luck.');

  /* ---------------- tank floors ---------------- */
  S('s_sand', 'Soft Sand', 0, 'start', '#e8d29c', '#cdb07a', 'Plain, soft and sandy. A classic.');
  S('s_gravel', 'River Gravel', 80, 'shop', '#a89c8a', '#6f6658', 'Smooth grey gravel from the riverbed.');
  S('s_pebble', 'Rainbow Pebbles', 200, 'shop', '#f0e4d0', '#e8708a', 'Jolly little pebbles in every colour.');
  S('s_white', 'Snow Sand', 250, 'shop', '#f6f4ee', '#d4dde6', 'Bright white sand that makes colours pop.');
  S('s_black', 'Night Sand', 250, 'shop', '#34323c', '#5a5868', 'Dark, sparkly sand for a dramatic tank.');
  S('s_coral', 'Coral Crumble', 400, 'shop', '#f4c8b8', '#f08a78', 'Pink and peach crumbs of old coral.');
  S('s_moss', 'Moss Bed', 300, 'shop', '#5f9a52', '#3f7a3e', 'A springy green carpet of moss.');

  /* ---------------- tank backdrops ---------------- */
  B('b_plain', 'Clear Glass', 0, 'start', 'Nothing but clear glass, so you can see right through.');
  B('b_deep', 'Deep Blue', 100, 'shop', 'Calm blue water with sunbeams drifting down.');
  B('b_kelp', 'Kelp Forest', 350, 'shop', 'Layers of tall kelp fading into the green.');
  B('b_reef', 'Reef Garden', 500, 'shop', 'A bright garden of corals and sea fans.');
  B('b_sunset', 'Sunset Shallows', 500, 'shop', 'Warm evening light glowing through the shallows.');
  B('b_night', 'Starry Deep', 700, 'shop', 'Stars and a soft moon over quiet, dark water.');
  B('b_cave', 'Glow Cave', 900, 'shop', 'A hidden cave lit by glowing crystals.');

  /* ---------------- tank lights ---------------- */
  L('l_white', 'Day Light', 0, 'start', '#fff4d8', false, 'A clean, bright light like a sunny morning.');
  L('l_blue', 'Moon Blue', 150, 'shop', '#6aa8ff', false, 'Cool blue, like moonlight on the water.');
  L('l_pink', 'Rose Glow', 150, 'shop', '#ff8ab8', false, 'A soft, rosy blush.');
  L('l_green', 'Kelp Green', 150, 'shop', '#7ae08a', false, 'A leafy green shimmer.');
  L('l_gold', 'Golden Hour', 300, 'shop', '#ffc24a', false, 'The warm gold of late afternoon.');
  L('l_rainbow', 'Rainbow Drift', 1200, 'shop', '#ff7ad0', true, 'Slowly drifts through every colour of the rainbow.');

  /* ---------------- furniture ---------------- */
  F('f_rug_round', 'Round Rug', 2.5, 2.5, 120, 'shop', { solid: false }, 'A soft round rug with wavy rings.');
  F('f_rug_stripe', 'Striped Runner', 3, 1.5, 150, 'shop', { solid: false }, 'Cheerful stripes with tassels on both ends.');
  F('f_rug_fish', 'Fish Rug', 3, 1.5, 400, 'shop', { solid: false }, 'A big friendly fish to wiggle your toes on.');
  F('f_plant_palm', 'Potted Palm', 1, 1, 180, 'shop', {}, 'A little palm that brings the beach indoors.');
  F('f_plant_fern', 'Hanging Fern Stand', 1, 1, 160, 'shop', {}, 'A fluffy fern swinging gently from its hook.');
  F('f_lamp', 'Reading Lamp', 1, 1, 220, 'shop', { light: true }, 'A warm lamp with a handy shelf for your book.');
  F('f_lantern', 'Paper Lantern', 0.5, 0.5, 140, 'shop', { light: true }, 'A small lantern with a gentle, papery glow.');
  F('f_rug_home', 'Rag Rug', 3, 2, 60, 'start', { solid: false }, 'Plaited from old fishing shirts. It was here when you moved in.');
  F('f_lamp_home', 'Jar Lantern', 0.5, 0.5, 60, 'start', { light: true }, 'A candle in a jam jar on a log. Small, but it makes the whole room glow.');
  F('f_armchair', 'Squashy Armchair', 1.5, 1.5, 380, 'shop', {}, 'So squashy you may never get up again.');
  F('f_stool', 'Driftwood Stool', 1, 1, 90, 'shop', {}, 'Three legs, one seat, washed up and well loved.');
  F('f_table', 'Tea Table', 1.5, 1.5, 300, 'shop', {}, 'A round table set for tea for two.');
  F('f_bookshelf', 'Book Nook', 2, 1, 450, 'shop', {}, 'Shelves of colourful books about fish, mostly.');
  F('f_bed', 'Quilted Bed', 2.5, 3.5, 0, 'start', {}, 'A snug bed with a patchwork quilt. Sweet dreams of big catches.');
  F('f_stove', 'Pot-Belly Stove', 1, 1, 650, 'shop', { light: true }, 'A round little stove with a kettle always on.');
  F('f_crates', 'Crate Stack', 1.5, 1, 110, 'shop', {}, 'Sturdy crates straight off the dock.');
  F('f_barrel', 'Rain Barrel', 1, 1, 100, 'shop', {}, 'An old barrel, full to the brim with rainwater.');
  F('f_wheel', 'Ship\'s Wheel', 1.5, 0.5, 520, 'shop', {}, 'Give it a spin and pretend you\'re the captain.');
  F('f_pedestal', 'Display Pedestal', 1, 1, 260, 'shop', { show: 'find' }, 'Shows off your favourite beach find on a velvet cushion.');
  F('f_terrarium', 'Bug Terrarium', 1, 1, 320, 'shop', { show: 'bug' }, 'A leafy little home for a bug you\'ve caught.');
  F('f_bench', 'Dock Bench', 2, 1, 200, 'shop', {}, 'A bench built from old pier planks, with room for two.');
  F('f_rodrack', 'Rod Rack', 1.5, 0.5, 240, 'shop', {}, 'Keeps your rods tidy and ready for the morning.');
  F('f_globe', 'Island Globe', 1, 1, 480, 'shop', {}, 'A globe of a world that is mostly sea and tiny islands.');
  F('f_telescope', 'Star Telescope', 1, 1, 1500, 'event', {}, 'For watching shooting stars on special nights. Cosimo the star-catcher leaves it with you the first time you help him on a meteor night.');
  F('f_fountain', 'Shell Fountain', 2, 2, 2400, 'shop', {}, 'Water trickles from shell to shell with a happy burble.');
  F('f_trophy_gold', 'Golden Derby Cup', 1, 1, 3000, 'derby', {}, 'First place in the fishing derby. Well done, champion!');
  F('f_trophy_silver', 'Silver Derby Cup', 1, 1, 1500, 'derby', {}, 'Second place in the fishing derby. So very close!');
  F('f_trophy_bronze', 'Derby Ribbon Stand', 1, 1, 600, 'derby', {}, 'A third-place ribbon, displayed with pride.');
  F('f_statue_fish', 'Great Catch Statue', 1.5, 1.5, 4000, 'family', {}, 'A leaping fish in bronze, earned together as a family.');
  F('f_chest_big', 'Captain\'s Chest', 1.5, 1, 2500, 'treasure', {}, 'A real treasure chest, still glittering inside.');
  F('f_museum_bust', 'Curator\'s Thanks', 1, 1, 2000, 'museum', {}, 'A little heron statuette, with thanks from the museum.');
  /* gift sets from the islanders (not sold: each fulfilled request brings a piece) */
  F('f_pip_lilyrug', 'Lily Pad Rug', 2.5, 2.5, 700, 'pip', { solid: false }, 'A giant lily pad for your floor. Pip says it\'s the best seat in any pond.');
  F('f_pip_toadstool', 'Toadstool Seat', 1, 1, 600, 'pip', {}, 'A plump pink toadstool, just the right height for a good long think.');
  F('f_pip_reedlamp', 'Reed Lamp', 1, 1, 900, 'pip', { light: true }, 'Woven from pond reeds, it glows like the last light over the water.');
  F('f_pip_fountain', 'Pond Stone Fountain', 1.5, 1.5, 1200, 'pip', {}, 'Smooth pond stones stacked by a patient frog, with a trickle that never tires.');
  F('f_pip_fireflies', 'Firefly Jar', 1, 1, 1000, 'pip', { light: true }, 'Friendly fireflies on an old stump. They stay because they like it here.');
  F('f_mar_cart', 'Flower Cart', 2, 1, 1200, 'marigold', {}, 'Marigold\'s little cart, brimming with blooms in every sunny colour.');
  F('f_mar_sunflower', 'Potted Sunflower', 1, 1, 700, 'marigold', {}, 'A great big sunflower that always seems to be smiling at you.');
  F('f_mar_bench', 'Garden Bench', 2, 1, 1000, 'marigold', {}, 'A painted bench with a sunny cushion, for watching the flowers grow.');
  F('f_mar_blanket', 'Picnic Blanket', 2.5, 2, 800, 'marigold', { solid: false }, 'Yellow checks, a plate of sandwiches and nowhere at all to be.');
  F('f_mar_cans', 'Watering Can Stand', 1, 1, 600, 'marigold', {}, 'Three cheerful cans, lined up and ready for a thirsty garden.');
  F('f_tuck_chest', 'Sea Chest', 1.5, 1, 1200, 'tuck', {}, 'Tuck\'s old sea chest. It smells of salt, tar and a hundred voyages.');
  F('f_tuck_scope', 'Brass Telescope', 1, 1, 1100, 'tuck', {}, 'Polished brass on sturdy legs, for spotting sails on the horizon.');
  F('f_tuck_bottle', 'Ship in a Bottle', 1, 1, 1000, 'tuck', {}, 'A tiny ship under full sail. Tuck won\'t say how it got in there.');
  F('f_tuck_barrel', 'Barrel Table', 1, 1, 700, 'tuck', {}, 'An old cask with a round top, a chart and a mug. Pull up a stool.');
  F('f_tuck_anchor', 'Rope and Anchor', 1.5, 1, 900, 'tuck', {}, 'An anchor resting against its post, with the rope coiled just so.');

  /* ---------------- wall things (y = hang height of the centre) ---------------- */
  Wl('w_plaque', 'Trophy Plaque', 1.5, 2.3, 200, 'shop', { show: 'fish' }, 'Mount your proudest catch for everyone to admire.');
  Wl('w_painting_sea', 'Seaside Painting', 2, 2.4, 260, 'shop', {}, 'A breezy painting of a little boat on a bright sea.');
  Wl('w_painting_isle', 'Island Map Painting', 2, 2.4, 320, 'shop', {}, 'The whole island, painted from above.');
  Wl('w_net', 'Float Net', 2.5, 2.4, 180, 'shop', {}, 'An old fishing net hung with glass floats.');
  Wl('w_clock', 'Tide Clock', 1, 2.7, 240, 'shop', {}, 'Tells you when the tide is in. More or less.');
  Wl('w_shelf', 'Shell Shelf', 2, 2.0, 220, 'shop', { show: 'find' }, 'A small shelf for a special beach find.');
  Wl('w_porthole', 'Porthole Window', 1.5, 2.5, 300, 'shop', {}, 'A round brass window with a view of the sea.');
  Wl('w_window', 'Cabin Window', 1.5, 2.4, 60, 'start', {}, 'Shows the island sky just as it is right now, from morning gold to deep night blue.');
  Wl('w_bunting', 'Festival Bunting', 4, 3.5, 150, 'shop', {}, 'Bright little flags that make every day a festival.');
  Wl('w_lifering', 'Life Ring', 1, 2.3, 130, 'shop', {}, 'Red and white and ready, just in case.');
  Wl('w_map', 'Treasure Map', 1.5, 2.3, 900, 'treasure', {}, 'X marks the spot. Somebody already dug it up: you!');
  Wl('w_lights', 'Fairy Lights', 4, 3.6, 280, 'shop', { light: true }, 'A string of twinkly lights in sweet-shop colours.');
  Wl('w_pip_cattails', 'Cattail Wreath', 1.5, 2.4, 800, 'pip', {}, 'Reeds and cattails woven into a ring, with a pond lily tucked in.');
  Wl('w_mar_pressed', 'Pressed Flower Frame', 1, 2.4, 600, 'marigold', {}, 'Three of Marigold\'s favourite flowers, pressed flat and kept forever.');
  Wl('w_tuck_wheel', 'Old Mariner\'s Wheel', 1.5, 2.4, 1100, 'tuck', {}, 'A ship\'s wheel that steered through many a storm, home at last on your wall.');

  /* ---------------- wallpaper ---------------- */
  P('p_wood', 'Cabin Planks', 0, 'start', 'Honest wooden planks, warm and simple.');
  P('p_cream', 'Cream Wash', 200, 'shop', 'Soft cream paint, like fresh butter.');
  P('p_seafoam', 'Seafoam Stripe', 400, 'shop', 'Gentle green and white beach-hut stripes.');
  P('p_rose', 'Rose Dots', 400, 'shop', 'Pink with a sprinkle of sweet little dots.');
  P('p_navy', 'Night Sky', 800, 'shop', 'Deep navy scattered with tiny stars.');
  P('p_coral', 'Coral Lattice', 700, 'shop', 'A coral-coloured trellis on warm cream.');

  /* ---------------- flooring ---------------- */
  R('r_planks', 'Pine Planks', 0, 'start', 'Pale pine boards that creak in a friendly way.');
  R('r_tiles', 'Harbour Tiles', 400, 'shop', 'Blue and white tiles, cool under your feet.');
  R('r_sandstone', 'Warm Sandstone', 500, 'shop', 'Big golden slabs that hold the sun\'s warmth.');
  R('r_mat', 'Woven Reed', 450, 'shop', 'Reed matting woven in a tidy basket pattern.');
  R('r_dark', 'Dark Walnut', 700, 'shop', 'Rich dark boards for a grand old cabin.');

  /* ---------------- keepsakes, plaques and trophies (never sold; `price` is only what they add to a nook's charm) ----------------
     src 'project': a family project's keepsake, claimed once at the Project Board by everyone who gave to it (NN_ECON.PROJECTS keep).
     src 'seal': a collection's gift (NN_ECON.COLLECTIONS keep / plaque / trophy): keepsake at half, plaque or trophy at every kind. */
  F('k_bridge', 'Model Bridge', 1, 1, 900, 'project', {}, 'A little wooden bridge over a painted river, just like the one the family built.');
  F('k_lift', 'Little Lift Wheel', 1, 1, 1400, 'project', {}, 'A tiny winding wheel and its red cage. It goes up. It comes down. That is plenty.');
  F('k_boathouse', 'Toy Boathouse', 1, 1, 2000, 'project', {}, 'A striped boathouse the size of a teapot, with a rowboat moored out front.');
  F('k_greenhouse', 'Tabletop Glasshouse', 1, 1, 2600, 'project', {}, 'Three small pots under glass. Something is always just about to flower.');
  F('k_lamp', 'Lamp Room Nightlight', 1, 1, 3200, 'project', { light: true }, 'The top of the lighthouse, small enough for a side table, with a lamp that really glows.');
  F('k_windmill', 'Toy Windmill', 1, 1, 3800, 'project', {}, 'Four white sails and a red cap. The family ground the first sack together.');
  F('k_observatory', 'Brass Telescope', 1, 1, 4500, 'project', {}, 'A little telescope on a tripod, pointed at the spot where the best star fell.');
  F('k_w_pond', 'Lily Pad Dish', 1, 1, 500, 'seal', {}, 'A stone dish with lily pads and one small frog who will not be hurried.');
  F('k_w_river', 'River Stone Stack', 1, 1, 500, 'seal', {}, 'Four smooth stones, balanced the way the river taught you.');
  F('k_w_sea', 'Sandcastle', 1, 1, 500, 'seal', {}, 'Three towers and a flag. The tide has promised to leave this one alone.');
  F('k_w_pier', 'Mooring Post', 1, 1, 500, 'seal', {}, 'A stout post wound with rope, and a gull who thinks it is hers.');
  F('k_w_mouth', 'Reed Boat', 1, 1, 500, 'seal', {}, 'A little boat woven from reeds, where the river meets the sea.');
  F('k_w_cliff', 'Little Waterfall', 1, 1, 500, 'seal', {}, 'A rock, a pine and a ribbon of falling water, from high on the cliff.');
  F('k_w_lake', 'Mountain Under Glass', 1, 1, 500, 'seal', {}, 'The Mountain Lake and its snowy peak, kept safe under a dome.');
  F('k_w_reef', 'Coral Sprig', 1, 1, 500, 'seal', {}, 'A branch of painted coral with one bright fish beside it.');
  F('k_w_deep', 'Harbour Buoy', 1, 1, 500, 'seal', { light: true }, 'A red buoy with a small warm lamp, for the ones who fish the deep.');
  F('k_w_cave', 'Crystal Cluster', 1, 1, 500, 'seal', { light: true }, 'Sea Cave crystals that keep a little of their glow.');
  F('k_w_open', 'Ship in a Bottle', 1, 1, 500, 'seal', {}, 'However did it get in there? The Open Sea keeps its secrets.');
  F('k_bugs', 'Butterfly Under Glass', 1, 1, 700, 'seal', {}, 'A carved butterfly on a twig under a bell jar. No bugs were bothered.');
  F('k_creatures', 'Tide Pool Bowl', 1, 1, 700, 'seal', {}, 'A ring of pebbles round a painted pool, with a starfish and a very small crab.');
  F('k_shells', 'Shell Dish', 1, 1, 700, 'seal', {}, 'A blue dish of your best beach finds, the sort you keep by the door.');
  F('k_treasures', 'Lucky Coin Stack', 1, 1, 700, 'seal', {}, 'Old coins, a ruby and a small brass key that opens nothing at all.');
  F('k_golden', 'Golden Fish Figurine', 1, 1, 700, 'seal', { light: true }, 'A small golden fish on a brass pin, for somebody with a lucky line.');
  F('k_records', 'Measuring Board', 1, 1, 700, 'seal', {}, 'The board every big one was laid against, with a medal pinned to the corner.');
  F('t_bugs', 'Golden Wings Trophy', 1, 1, 2500, 'seal', {}, 'Every bug on the island, found. The golden butterfly on top agrees.');
  F('t_creatures', 'Starfish Trophy', 1, 1, 2500, 'seal', {}, 'Every sea creature, found. A golden starfish for a patient pair of eyes.');
  F('t_shells', 'Great Shell Trophy', 1, 1, 2500, 'seal', {}, 'Every shell and beach find. A golden spiral for a beachcomber without equal.');
  F('t_treasures', 'Jewelled Crown Trophy', 1, 1, 2500, 'seal', {}, 'Every treasure, dug up. The crown is for display only. Mostly.');
  F('t_golden', 'Golden Fish Trophy', 1, 1, 2500, 'seal', {}, 'A golden one of every kind. Nobody quite believes it, and here is the proof.');
  F('t_records', 'Record Keeper\'s Cup', 1, 1, 2500, 'seal', {}, 'A medal for every kind of fish. The laurels are well earned.');
  [['pond', 'Pond'], ['river', 'River'], ['sea', 'Sea'], ['pier', 'Pier'], ['mouth', 'River Mouth'], ['cliff', 'Clifftop River'], ['lake', 'Mountain Lake'], ['reef', 'Coral Cove'], ['deep', 'Lighthouse Deep'], ['cave', 'Sea Cave'], ['open', 'Open Sea']]
    .forEach(function (w) { Wl('p_w_' + w[0], w[1] + ' Plaque', 1.5, 2.4, 1500, 'seal', {}, 'Every kind of fish from the ' + w[1] + ', found. A painted plaque with five gold seals.'); });

  /* ---------------- thirteenth pass: the Workshop's bigger catalogue ----------------
     Every row here is sold by Oakley and carries its own shelf tag (BUILD_API.md "Shops"): tag.season [0 spring .. 3 winter],
     tag.festival, tag.rare 1..3, tag.set (a set's name: the pieces that belong together, listed in NN_DECORINFO.sets so a
     later stage can reward a whole one). `spot` is only a hint for people and later stages: 'porch' pieces are small, solid
     and at home outdoors (home.js offers any spare solid piece up to 1 x 1 for the porch), 'loft' pieces suit the loft.
     Add new rows after these. */
  function WS(o) { o = o || {}; o.shop = 'workshop'; return o; }
  function X(tag, more) { var e = { tag: WS(tag) }; for (var k in more) e[k] = more[k]; return e; }
  var CAP = 'Captain\'s Cabin', POT = 'Potting Shed', READ = 'Reading Nook', KIT = 'Seaside Kitchen', STAR = 'Stargazer', WOOD = 'Woodland';
  /* Captain's Cabin */
  F('f_cap_desk', 'Chart Desk', 2, 1, 720, 'shop', X({ set: CAP }), 'A green leather top, six drawers and a chart that is never quite rolled up.');
  F('f_cap_chair', 'Captain\'s Chair', 1, 1, 380, 'shop', X({ set: CAP }), 'A round-backed chair with a navy cushion. Sit up straight, there.');
  F('f_cap_hammock', 'Sailor\'s Hammock', 3, 1, 560, 'shop', X({ set: CAP }), 'Striped canvas slung between two posts. It rocks you like a calm sea.');
  F('f_cap_lantern', 'Ship\'s Lantern', 1, 1, 340, 'shop', X({ set: CAP }, { light: true, spot: 'porch' }), 'A brass lantern on an iron hook, with a coil of rope at its foot.');
  Wl('w_cap_chart', 'Sea Chart', 2, 2.4, 320, 'shop', X({ set: CAP }), 'Islands, a compass rose and one small sea serpent, drawn from memory.');
  F('f_cap_bottle', 'Great Ship in a Bottle', 1.5, 1, 2400, 'shop', X({ set: CAP, rare: 2 }), 'Three masts, full sail, and a bottle as long as your arm. Oakley will not say how.');
  /* Potting Shed */
  F('f_pot_bench', 'Potting Bench', 2, 1, 520, 'shop', X({ set: POT }), 'A sage-green bench with seedlings on top and a sack of good earth below.');
  F('f_pot_stack', 'Flowerpot Stack', 1, 1, 150, 'shop', X({ set: POT }, { spot: 'porch' }), 'Three pots, one inside the next, and daisies that planted themselves.');
  F('f_pot_barrow', 'Wheelbarrow of Blooms', 1.5, 1, 460, 'shop', X({ set: POT }), 'Too full of flowers to wheel anywhere now.');
  Wl('w_pot_tools', 'Garden Tool Rail', 1.5, 2.3, 240, 'shop', X({ set: POT }), 'A trowel, a fork, a ball of twine and a straw hat, each on its own peg.');
  R('r_brick', 'Potting Shed Brick', 500, 'shop', 'Warm red bricks laid in a basket weave, swept clean.').tag = WS({ set: POT });
  /* Reading Nook */
  F('f_read_chair', 'Wingback Chair', 1.5, 1.5, 540, 'shop', X({ set: READ }), 'Plum velvet with wings to keep the draught off, a blanket and a book left open.');
  F('f_read_table', 'Cocoa Table', 1, 1, 260, 'shop', X({ set: READ }), 'Just big enough for a mug of cocoa, two books and a plate of biscuits.');
  F('f_read_lamp', 'Arching Lamp', 1, 1, 340, 'shop', X({ set: READ }, { light: true }), 'It leans over your shoulder to light the page.');
  F('f_read_stack', 'Tower of Books', 1, 1, 170, 'shop', X({ set: READ }), 'Nine books and a teacup. Take one from the middle if you dare.');
  P('p_library', 'Library Green', 600, 'shop', 'Deep green with a quiet gold pattern, like the inside of a good book.').tag = WS({ set: READ });
  /* Seaside Kitchen */
  F('f_kit_range', 'Little Blue Range', 1.5, 1, 780, 'shop', X({ set: KIT }, { light: true }), 'A sky-blue stove with a copper pot on, a kettle near the boil and a warm oven.');
  F('f_kit_dresser', 'Plate Dresser', 2, 1, 640, 'shop', X({ set: KIT }), 'Blue and white plates standing in a row, mugs below and a teapot at the ready.');
  F('f_kit_table', 'Scrubbed Table', 2, 1.5, 420, 'shop', X({ set: KIT }), 'A well-scrubbed table with a bowl of lemons and a fresh loaf.');
  Wl('w_kit_pans', 'Copper Pan Rail', 2, 2.5, 300, 'shop', X({ set: KIT }), 'Three pans, a ladle and a bunch of herbs, all within reach.');
  R('r_check', 'Gingham Lino', 450, 'shop', 'Blue and white checks, as fresh as a clean tea towel.').tag = WS({ set: KIT });
  /* Stargazer */
  F('f_star_scope', 'Observatory Telescope', 1.5, 1.5, 2600, 'shop', X({ set: STAR, rare: 2 }), 'A great white telescope on a tall tripod, with a step to stand on and a notebook for what you find.');
  F('f_star_orrery', 'Brass Orrery', 1, 1, 1700, 'shop', X({ set: STAR, rare: 1 }, { light: true }), 'Three little worlds going round a glowing sun, each at its own pace.');
  F('f_star_moonlamp', 'Moon Lamp', 1, 1, 480, 'shop', X({ set: STAR }, { light: true }), 'A full moon in a brass cradle, with two stars for company.');
  Wl('w_star_chart', 'Constellation Chart', 2, 2.4, 360, 'shop', X({ set: STAR }), 'The night sky as islanders draw it: the Great Fish, the Hook and the Little Wave.');
  F('f_rug_star', 'Night Sky Rug', 2.5, 2.5, 420, 'shop', X({ set: STAR }, { solid: false }), 'A round midnight rug with a crescent moon and a scatter of stars.');
  Wl('w_star_window', 'Round Attic Window', 2, 2.7, 400, 'shop', X({ set: STAR }, { spot: 'loft' }), 'A round window on the real sky, with a spyglass on the sill. Best up in a loft.');
  /* Woodland */
  F('f_wood_table', 'Stump Table', 1.5, 1.5, 380, 'shop', X({ set: WOOD }), 'A great old stump with a bowl of acorns on top and mushrooms round the side.');
  F('f_wood_bench', 'Log Bench', 2, 1, 300, 'shop', X({ set: WOOD }), 'A plank on a log. A ladybird got there first.');
  F('f_wood_lamp', 'Acorn Lamp', 1, 1, 360, 'shop', X({ set: WOOD }, { light: true, spot: 'porch' }), 'One glowing acorn hanging from a bent twig.');
  F('f_rug_leaf', 'Leaf Rug', 3, 1.5, 280, 'shop', X({ set: WOOD }, { solid: false }), 'One enormous green leaf, veins and all.');
  Wl('w_wood_owl', 'Owl Clock', 1, 2.7, 440, 'shop', X({ set: WOOD }), 'A wooden owl with a clock for a tummy and an acorn that swings.');
  P('p_birch', 'Birch Grove', 600, 'shop', 'Pale birch trunks and drifting leaves, like standing in a quiet wood.').tag = WS({ set: WOOD });
  /* everyday furniture */
  F('f_rocker', 'Rocking Chair', 1.5, 1.5, 340, 'shop', X({}), 'It creaks forward, it creaks back, and the afternoon goes by.');
  F('f_sofa', 'Honey Sofa', 2.5, 1.5, 640, 'shop', X({}), 'A honey-yellow sofa for two, with cushions that never match.');
  F('f_desk', 'Letter Desk', 2, 1, 480, 'shop', X({}), 'Four pigeonholes, a pot of pencils and a letter half written.');
  F('f_bunk', 'Bunk Beds', 2.5, 3.5, 950, 'shop', X({}, { spot: 'loft' }), 'Two beds, one ladder, and a bear who has bagged the top one.');
  F('f_wardrobe', 'Painted Wardrobe', 2, 1, 680, 'shop', X({}), 'Sea-green doors with a star on each, and a hat box on top.');
  F('f_closet', 'Plain Closet', 1.5, 1, 60, 'start', {}, 'Pine doors, a brass knob on each, and a sleeve that never quite shuts in. Open it to change your clothes.');
  F('f_storechest', 'Storage Chest', 1.5, 1, 60, 'start', {}, 'A broad sea chest with brass corners that never seems to fill. Open it to keep fish and finds safe at home.');
  F('f_drawers', 'Sweetshop Drawers', 1.5, 1, 420, 'shop', X({}), 'Three drawers in three sweet colours, with flowers and a picture on top.');
  F('f_rug_wave', 'Wave Rug', 3, 2, 260, 'shop', X({}, { solid: false }), 'Row upon row of little waves with foamy tops.');
  F('f_toy_horse', 'Rocking Seahorse', 1.5, 1, 480, 'shop', X({}), 'A sea-green seahorse on rockers. Hold on to the handles.');
  F('f_checkers', 'Shells and Pebbles Board', 1.5, 1.5, 360, 'shop', X({}), 'A low board for a slow game: shells against pebbles, and a cushion each.');
  F('f_ukulele', 'Ukulele on a Stand', 1, 1, 320, 'shop', X({}), 'Four strings, a songbook and two garlands of flowers.');
  F('f_tacklechest', 'Tackle Chest', 1.5, 1, 360, 'shop', X({}), 'A green tin chest with trays that step out: floats, feathers and a spare reel.');
  F('f_modelboat', 'Model Sailboat', 1.5, 1, 540, 'shop', X({}), 'A red-hulled boat on her own table, sails set for a breeze that never comes indoors.');
  Wl('w_rods', 'Wall Rod Rack', 2, 2.3, 280, 'shop', X({}), 'Two rods, a float and a landing net, hung where you can admire them.');
  F('f_bucket', 'Bait Bucket and Net', 1, 1, 130, 'shop', X({}, { spot: 'porch' }), 'A tin bucket, a net and a tin of something wriggly. Leave it by the door.');
  F('f_boots', 'Welly Rack', 1, 1, 150, 'shop', X({}, { spot: 'porch' }), 'Two pairs of wellies, a brolly and a mat for muddy days.');
  Wl('w_painting_light', 'Lighthouse at Dusk', 2, 2.4, 300, 'shop', X({}), 'The lamp just lit, the sky going pink, the gulls heading home.');
  Wl('w_fishprint', 'Three Little Prints', 2, 2.4, 260, 'shop', X({}), 'A fish, a squid and an eel, printed in three colours.');
  Wl('w_window_bay', 'Bay Window', 2.5, 2.4, 520, 'shop', X({}), 'A wide window on the real sky, with checked curtains and a cat asleep on the sill.');
  P('p_shiplap', 'White Shiplap', 350, 'shop', 'Painted boards laid one over the next, bright as a boathouse.').tag = WS({});
  R('r_driftwood', 'Driftwood Boards', 450, 'shop', 'Pale grey boards, washed soft by salt and sun.').tag = WS({});
  /* seasonal: spring, summer, autumn, winter, and three for festival days */
  F('f_sp_seedtray', 'Seed Tray Crate', 1, 1, 200, 'shop', X({ season: [0] }, { spot: 'porch' }), 'Twelve seedlings in a tray, each with a label nobody can read.');
  F('f_sp_blossom', 'Blossom Branch Vase', 1, 1, 280, 'shop', X({ season: [0] }), 'Tall branches of pink blossom in a blue and white vase.');
  F('f_sp_nestbox', 'Nesting Box', 1, 1, 240, 'shop', X({ season: [0] }, { spot: 'porch' }), 'A little red-roofed house on a post. Somebody has already moved in.');
  P('p_blossom', 'Blossom Sky', 500, 'shop', 'Pink blossom sprigs on a soft spring blue.').tag = WS({ season: [0] });
  F('f_su_deckchair', 'Striped Deckchair', 1, 1.5, 300, 'shop', X({ season: [1] }), 'Red and white stripes and a pillow. Mind your fingers folding it.');
  F('f_su_pool', 'Paddling Pool', 2, 2, 420, 'shop', X({ season: [1] }), 'Three bright rings, a rubber duck and a beach ball.');
  F('f_su_parasol', 'Parasol Table', 1.5, 1.5, 480, 'shop', X({ season: [1] }), 'Lemonade for two under a striped parasol.');
  Wl('w_su_kite', 'Kite on the Wall', 1, 2.7, 220, 'shop', X({ season: [1] }), 'Resting between windy days, tail and all.');
  F('f_au_pumpkins', 'Pumpkin Stack', 1, 1, 200, 'shop', X({ season: [2] }, { spot: 'porch' }), 'One big, one middling, one white and one very small.');
  Wl('w_au_wreath', 'Leaf Wreath', 1, 2.5, 220, 'shop', X({ season: [2] }), 'Autumn leaves, red berries and two acorns on a twig ring.');
  F('f_au_apples', 'Apple Crate', 1, 1, 180, 'shop', X({ season: [2] }), 'A crate of red and green apples and a jug of something pressed from them.');
  F('f_au_scarecrow', 'Friendly Scarecrow', 1.5, 1, 380, 'shop', X({ season: [2] }), 'He could not scare a sparrow. One is sitting on his arm.');
  F('f_wi_fireplace', 'Garland Fireplace', 2.5, 1, 1200, 'shop', X({ season: [3] }, { light: true }), 'A stone hearth with a real glow, a garland on the mantel and three stockings.');
  F('f_wi_sledge', 'Red Sledge', 1, 2, 320, 'shop', X({ season: [3] }), 'Curled runners, a folded blanket and a present still to deliver.');
  F('f_wi_snowman', 'Never-Melt Snowman', 1, 1, 260, 'shop', X({ season: [3] }, { spot: 'porch' }), 'Bucket hat, carrot nose, red scarf. He stays cool indoors, nobody knows how.');
  F('f_wi_tree', 'Twinkling Fir', 1.5, 1.5, 480, 'shop', X({ season: [3] }, { light: true }), 'A little fir in a red tub, with lights, a star and three parcels.');
  F('f_fest_lantern', 'Festival Lantern Pole', 1, 1, 300, 'shop', X({ festival: 1 }, { light: true }), 'Three paper lanterns and ribbons, only made for festival days.');
  F('f_fest_cake', 'Festival Cake Table', 1.5, 1.5, 400, 'shop', X({ festival: 1 }), 'Three tiers, three candles and a gold star on top.');
  Wl('w_fest_banner', 'Grand Festival Banner', 3, 3.4, 260, 'shop', X({ festival: 1 }), 'A long red banner with a golden fish between two stars.');
  /* rarer pieces */
  F('f_rare_clock', 'Grandfather Clock', 1, 1, 2800, 'shop', X({ rare: 2 }), 'Tall as a doorway. The pendulum swings and the red hand ticks round.');
  F('f_rare_fountain', 'Pebble Trickle Fountain', 1, 1, 1500, 'shop', X({ rare: 1 }), 'A bamboo spout, a stack of pebbles and a bowl of rippling water.');
  F('f_rare_musicbox', 'Golden Fish Music Box', 1, 1, 2000, 'shop', X({ rare: 2 }), 'Walk up to it and the little golden fish turns to a few bright notes.');
  F('f_piano', 'Parlour Piano', 2, 1, 1800, 'shop', X({ rare: 1 }), 'A walnut upright with two candles and a tune left open on the stand.');
  F('f_rare_globe', 'Island Snow Globe', 1, 1, 1400, 'shop', X({ rare: 1 }), 'A tiny island with a lighthouse, a pine and snow that never settles.');
  F('f_rare_throne', 'Driftwood Throne', 1.5, 1.5, 4800, 'shop', X({ rare: 3 }), 'Sea-worn planks, a seafoam cushion, pearls, coral and a starfish for a crown.');
  Wl('w_rare_glass', 'Stained Glass Window', 1.5, 2.6, 2400, 'shop', X({ rare: 2 }), 'A fish leaping at the sun, in glass that glows by day and by night.');
  F('f_rare_harp', 'Golden Harp', 1, 1, 5200, 'shop', X({ rare: 3 }), 'Nine strings and a golden scroll. It hums a little when the door opens.');
  P('p_gilded', 'Gilded Koi', 1600, 'shop', 'Golden fish and ripples on deep teal.').tag = WS({ rare: 2 });
  R('r_mosaic', 'Sea Mosaic', 1800, 'shop', 'Hundreds of tiny tiles: blue waves, and a golden fish in every square.').tag = WS({ rare: 2 });
  /* for the tanks */
  O('o_bridge', 'Little Stone Bridge', 320, 2, 'shop', { tag: WS({}) }, 'A mossy arch for small fish to swim under and brave ones to swim over.');
  O('o_teapot', 'Sunken Teapot', 260, 1, 'shop', { tag: WS({}) }, 'Tipped on its side, still blue and white. Somebody shy lives in the spout.');
  B('b_lily', 'Lily Pond', 450, 'shop', 'Looking up through green water at lily pads and tadpoles.').tag = WS({});
  /* for the loft */
  F('f_loft_trunk', 'Attic Trunk', 1.5, 1, 300, 'shop', X({}, { spot: 'loft' }), 'An old travelling trunk with labels from everywhere and a quilt spilling out.');
  F('f_loft_easel', 'Painter\'s Easel', 1, 1, 340, 'shop', X({}, { spot: 'loft' }), 'A half-finished fish, a palette and a jar of brushes on a stool.');

  /* ---------------- fifteenth pass: what the visitors bring ----------------
     Pieces that only the travelling visitors carry: src 'visitor' (never on a shop shelf) and `from` = the visitor's id in
     visitordata.js, which also says which are for sale while that visitor is here and which are earned. */
  function VF(id, name, w, d, price, from, more, blurb) { var e = { from: from }; for (var k in more) e[k] = more[k]; F(id, name, w, d, price, 'visitor', e, blurb); }
  function VW(id, name, w, y, price, from, blurb) { Wl(id, name, w, y, price, 'visitor', { from: from }, blurb); }
  var LT = { light: true }, PORCH = { spot: 'porch' };
  VF('f_v_binnacle', 'Ship\'s Compass Stand', 1, 1, 700, 'marlowe', LT, 'A brass compass under a little lit window, with one red ball and one green to keep it honest.');
  VW('w_v_fathoms', 'Fathom Chart', 2, 2.4, 900, 'marlowe', 'How deep, and who lives there. The bottom line is where Marlowe stopped measuring.');
  VF('f_v_bell', 'Brass Diving Bell', 1.5, 1.5, 4200, 'marlowe', LT, 'Three round windows, a great brass dome and a light still burning inside. It has been further down than anybody you know.');
  VF('f_v_creel', 'Creel on a Stool', 1, 1, 450, 'juniper', {}, 'A wicker creel with a tail sticking out and a rod leaning by, as if she has only just stepped away.');
  VW('w_v_flies', 'Case of Flies', 1.5, 2.4, 800, 'juniper', 'Six flies tied by claw, each with a brass label. The blue one has never once failed.');
  VF('f_v_mothlamp', 'Moth Lamp', 1, 1, 650, 'barty', LT, 'A lamp on a crooked post, and three pale moths who cannot keep away from it.');
  VW('w_v_beetles', 'Beetle Case', 1.5, 2.4, 900, 'barty', 'Six beetles in six colours, each with a neat label. Models, Barty insists: the real ones went home.');
  VF('f_v_glassjars', 'Sea Glass Jars', 1, 1, 500, 'coralie', LT, 'Three jars of sea glass, green, blue and the pale kind. They hold the light long after the sun has gone.');
  VW('w_v_shellmirror', 'Shell Mirror', 1, 2.5, 900, 'coralie', 'A round glass in a ring of twelve shells and one red starfish.');
  VF('f_v_glasstree', 'Sea Glass Tree', 1, 1, 3400, 'coralie', LT, 'A driftwood branch hung with six pieces of sea glass that turn and glow. It took the sea a hundred years and Coralie one evening.');
  VF('f_v_rockpool', 'Indoor Rock Pool', 1.5, 1.5, 650, 'mina', {}, 'A ring of stones, a little water, a starfish, an anemone and one crab who thinks it owns the place.');
  VF('f_v_crabpots', 'Stack of Crab Pots', 1, 1, 900, 'mina', {}, 'Three pots, a coil of rope and a float. Somebody has climbed to the top for the view.');
  VF('f_v_scales', 'Weigh-In Scales', 1, 1, 650, 'grigg', {}, 'A tall tripod, a dial with a red needle and one fish on the hook, swinging gently. It weighs exactly what it weighs.');
  VW('w_v_records', 'Record Board', 2, 2.4, 900, 'grigg', 'Three sizes of fish in chalk, tallies beside each, and a star for the one nobody has beaten.');
  VW('w_v_giant', 'The Giant\'s Mount', 3, 2.6, 4000, 'grigg', 'A fish as long as a doorway, on a walnut board with a brass plate. Grigg says it is the second biggest he ever saw.');
  VF('f_v_mirror', 'Gilt Looking Glass', 1, 1, 800, 'aurelio', {}, 'A round glass on a golden stand with a star on top. Aurelio checks his feathers in every one he sells.');
  VF('f_v_hoard', 'Magpie\'s Hoard', 1, 1, 1200, 'aurelio', LT, 'A nest of twigs full of coins, a ring, a key, one spoon and two things that glitter for no reason at all.');
  VF('f_v_nightlamp', 'Glow-Worm Lantern', 1, 1, 600, 'vesper', LT, 'A green lantern on a crook, set in an old stump. It is only bright enough to see by if you are patient.');
  VW('w_v_moons', 'Phases of the Moon', 2.5, 2.6, 1000, 'vesper', 'Seven moons in a row, from nothing to full and back, on a strip of midnight.');
  VF('f_v_moonpool', 'Moon Pool', 2, 2, 4200, 'vesper', LT, 'A ring of dark stones round still water, with the moon in it whatever the weather. Now and then something ripples.');
  VF('f_v_cairn', 'Summit Cairn', 1, 1, 800, 'hamish', {}, 'Six stones stacked to mark the top, a red flag, and a tin box for writing your name in.');
  VF('f_v_campstove', 'Camp Stove and Kettle', 1, 1, 1000, 'hamish', LT, 'A blue flame, a copper kettle just coming to the boil and a tin mug. The best cup of tea is the one you carried up.');
  VF('f_v_tripodcam', 'Camera on a Tripod', 1, 1, 750, 'clementine', {}, 'Walnut, brass and bellows, with the dark cloth thrown over the back. Hold still.');
  VW('w_v_snapshots', 'String of Snapshots', 2, 2.5, 800, 'clementine', 'Six pictures pegged on a line to dry. The fourth one is the good one.');
  VF('f_v_backdrop', 'Painted Backdrop', 2, 1, 1200, 'clementine', {}, 'Sky, sea and a small lighthouse on a canvas screen, with a stool to sit on. Everyone looks well in front of it.');
  VF('f_v_projector', 'Magic Lantern', 1.5, 1, 3800, 'clementine', LT, 'A brass lantern that throws a circle of light on a screen, and in the light a fish that swims from side to side.');
  VF('f_v_charttable', 'Chart Table', 2, 1, 800, 'ferdinand', LT, 'A chart spread flat, a compass, a pair of dividers, two rolled maps and a candle to read them by.');
  VW('w_v_treasuremap', 'Framed Treasure Map', 2, 2.4, 1000, 'ferdinand', 'An island, a dotted line and a red cross. Ferdinand swears he has already dug there. He would say that.');
  VF('f_v_hoardchest', 'Sea Chest of Gold', 1.5, 1.5, 4500, 'ferdinand', LT, 'The lid thrown back and the gold heaped to the brim, with a ring, a cup and three jewels on top. It lights the wall behind it.');
  VF('f_v_vane', 'Weathervane', 1, 1, 600, 'meredith', {}, 'A copper fish on a post that swings to face the wind. Indoors it makes do with draughts.');
  VW('w_v_barometer', 'Banjo Barometer', 1, 2.5, 900, 'meredith', 'Walnut and brass, with a needle for the weather and a red line for the warmth. Tap it twice before you believe it.');
  VF('f_v_maypole', 'Ribbon Pole', 1, 1, 600, 'zinnia', {}, 'A white pole with a crown of leaves and six ribbons that turn all day, in no hurry at all.');
  VF('f_v_carousel', 'Little Carousel', 2, 2, 5000, 'zinnia', LT, 'Four painted fish go round and up and down under a striped top hung with lamps. It turns for nobody and for everybody.');
  VF('f_v_startflags', 'Starting Flags', 1.5, 1, 450, 'wallace', {}, 'Two chequered flags, crossed, and the brass bell that starts the derby.');
  VF('f_v_podium', 'Winner\'s Podium', 2.5, 1, 3600, 'wallace', {}, 'First, second and third, with a gold cup on the top step and a wreath of laurel laid in front.');
  VF('f_v_starjar', 'Jar of Fallen Stars', 1, 1, 700, 'cosimo', LT, 'Five small stars under glass on a midnight table. They are warm to stand beside.');
  VF('f_v_meteorite', 'Still-Warm Meteorite', 1.5, 1.5, 4400, 'cosimo', LT, 'A dark stone in a ring of thrown earth, cracked with orange light and still breathing a little smoke.');
  VW('w_v_sunset', 'Sunset, Unfinished', 2, 2.4, 600, 'sorrel', 'The sun going down over the water in a gold frame. One corner is still bare canvas: the light went before Sorrel could finish.');
  VF('f_v_sunlamp', 'Golden Hour Lamp', 1, 1, 3600, 'sorrel', LT, 'A disc of amber glass in a ring of brass rays. It keeps the last hour of the afternoon going for as long as you like.');
  VF('f_v_smokerack', 'Smoking Rack', 1.5, 1, 600, 'chinook', LT, 'Five fish hung over a small slow fire. Chinook says the smell is half the meal.');
  VW('w_v_run', 'River Run Hanging', 2, 2.5, 900, 'chinook', 'A woven river with six fish heading up it under a row of pines.');
  VF('f_v_parcels', 'Pile of Parcels', 1, 1, 400, 'juno', {}, 'Five parcels in bright paper with a sprig of holly on top. No peeking.');
  VF('f_v_train', 'Midwinter Train', 2, 2, 4600, 'juno', LT, 'A little red engine pulls two wagons round and round a fir tree with a star on it, over a floor of snow.');
  VF('f_v_sparklers', 'Pot of Sparklers', 1, 1, 450, 'ermintrude', LT, 'Five sparklers in a blue pot, crackling away and never burning down.');
  VF('f_v_yearbell', 'The Year Bell', 1.5, 1, 4000, 'ermintrude', {}, 'A brass bell in an oak frame, hung with evergreen. It rocks gently all year, waiting for midnight.');
  VF('f_v_jack', 'Grinning Lantern', 1, 1, 400, 'hob', { light: true, spot: 'porch' }, 'A big pumpkin with a lit grin and a small one beside it, learning.');
  VF('f_v_cauldron', 'Bubbling Cauldron', 1.5, 1.5, 4200, 'hob', LT, 'A black pot over a small fire, full of something green that glows and bubbles. Hob says it is only pea soup.');
  VF('f_v_pietable', 'Pie-Cooling Table', 1, 1, 450, 'hattie', {}, 'Two pies with lattice tops, left to cool on a striped cloth, and a jug of cream.');
  VF('f_v_feast', 'Harvest Long Table', 3, 1.5, 4400, 'hattie', LT, 'A long table laid for everybody: candles lit, a pumpkin in the middle, a loaf, a bowl of apples and six plates.');
  VF('f_v_eggbasket', 'Basket of Painted Eggs', 1, 1, 400, 'primrose', PORCH, 'Seven painted eggs in a wicker basket with a pink bow, set down in the grass.');
  VF('f_v_greategg', 'Great Painted Egg', 1, 1, 3800, 'primrose', {}, 'An egg as tall as a table on a gold stand, banded and dotted in six colours. Someone small is sitting on top.');
  VF('f_v_postbox', 'Love-Letter Postbox', 1, 1, 500, 'paloma', PORCH, 'A red postbox with a pink heart, two letters that would not quite fit and a dove keeping watch.');
  VF('f_v_loveseat', 'Sweetheart Seat', 2, 1, 3800, 'paloma', {}, 'A seat for two with a heart for a back, rose cushions and one more heart to hold.');
  VF('f_v_cloverpot', 'Pot of Lucky Clover', 1, 1, 400, 'finn', PORCH, 'A pot brimming with clover, and one stalk standing taller than the rest with four leaves on it.');
  VF('f_v_rainbow', 'Rainbow\'s End', 2.5, 1, 4400, 'finn', LT, 'Six colours from a small cloud down to a black pot of gold that shines. Finn found it once and has the pot to prove it.');
  VF('f_v_flowercart', 'Flower Cart', 2, 1, 650, 'posy', {}, 'A sage-green cart on two wheels with five tin buckets of flowers and a little price card.');
  VF('f_v_swing', 'Garden Swing Seat', 2, 1, 4200, 'posy', {}, 'A white swing seat under a garland of roses, with two cushions. It rocks by itself, as if somebody has just got up.');
  VF('f_v_picnic', 'Summer Picnic', 1.5, 1.5, 500, 'sparks', {}, 'A checked cloth, a basket, a cherry pie, a jug of lemonade, half a watermelon and a small flag.');
  VF('f_v_sparkfount', 'Fountain of Sparks', 1, 1, 4000, 'sparks', LT, 'A cone firework that never runs out, throwing up gold and white sparks beside two rockets waiting their turn.');
  VF('f_v_recliner', 'Pop\'s Recliner', 1.5, 2, 700, 'pop', {}, 'A green armchair tipped right back, with the paper open on the seat, a mug on the arm and slippers where he left them.');
  VF('f_v_grill', 'Dockside Grill', 1.5, 1, 3800, 'pop', LT, 'A red kettle grill with hot coals, two fish nearly done and a thread of smoke. Pop will tell you when they are ready.');
  VF('f_v_sundial', 'Garden Sundial', 1, 1, 500, 'helio', PORCH, 'A brass dial on a stone pillar with ivy climbing up it. It is right twice a day indoors, and all day in the garden.');
  VF('f_v_fruitcrates', 'Market Crates', 1, 1, 350, 'tuppence', {}, 'Oranges, apples and lemons in three crates, with the price chalked on a card.');
  VF('f_v_barrow', 'Pedlar\'s Barrow', 2, 1, 1200, 'tuppence', LT, 'A two-wheeled barrow with a copper pot, a pan, three rolled rugs and a lantern on a pole.');
  VF('f_v_stall', 'Market Stall', 2.5, 1.5, 4600, 'tuppence', LT, 'A counter under a striped awning with fruit, pots and a lamp. Open for business, or for pretending.');
  VF('f_v_raisedbed', 'Raised Bed of Radishes', 1.5, 1, 500, 'sprig', {}, 'Ten radishes in two rows, a label and a trowel stuck in the earth.');
  VF('f_v_arbour', 'Wisteria Arbour', 2, 1, 4000, 'sprig', {}, 'A white arch hung with lilac blossom from end to end. It smells of the first warm day.');
  VF('f_v_coolbox', 'Box of Ice Lollies', 1, 1, 450, 'lolly', {}, 'A blue cool box with the lid up, full of ice and four lollies standing ready.');
  VF('f_v_icecart', 'Ice Cream Cart', 2, 1, 4200, 'lolly', {}, 'A pink and white cart with three tubs, two cones on show and a striped parasol. Lolly pushes it very, very slowly.');
  VF('f_v_preserves', 'Shelf of Preserves', 1.5, 1, 600, 'bracken', {}, 'Nine jars of jam, jelly and pickle with cloth tops, and a marrow nobody knew what to do with.');
  VF('f_v_ciderpress', 'Cider Press', 1.5, 1.5, 4200, 'bracken', {}, 'An oak press with an iron screw, a crate of apples behind and a tub in front, filling one drip at a time.');
  VF('f_v_brazier', 'Hot Chestnut Brazier', 1, 1, 500, 'bjarni', { light: true, spot: 'porch' }, 'An iron brazier with red coals, a pan of chestnuts on top and a paper cone to carry them in.');
  VF('f_v_icefish', 'Ice Carving', 1, 1, 3800, 'bjarni', LT, 'A fish leaping from a block of ice, carved in one afternoon. It glows faintly blue and never drips.');

  var INFO = {
    kinds: { tank: 'Tanks', orn: 'Tank ornaments', sub: 'Tank floors', back: 'Tank backdrops', light: 'Tank lights', floor: 'Furniture', wall: 'Wall things', paper: 'Wallpaper', flr: 'Flooring' },
    sources: { visitor: 'A travelling visitor', shop: 'Oakley\'s Workshop', start: 'Yours from the start', treasure: 'Found treasure', event: 'Island events', family: 'Family aquarium', gold: 'Golden catches', derby: 'Fishing derby', museum: 'Museum gift', pip: 'A gift from Pip', marigold: 'A gift from Marigold', tuck: 'A gift from Tuck', project: 'A family project keepsake', seal: 'A collector\'s seal gift' },
    byId: {}
  };
  DECOR.forEach(function (r) { if (!INFO.byId[r.id]) INFO.byId[r.id] = r; });
  /* sets (pieces that belong together) and the porch / loft hints, worked out from the rows */
  INFO.sets = {}; INFO.spots = { porch: [], loft: [] };
  DECOR.forEach(function (r) { var st = r.tag && r.tag.set; if (st) (INFO.sets[st] = INFO.sets[st] || []).push(r.id); if (r.spot && INFO.spots[r.spot]) INFO.spots[r.spot].push(r.id); });

  // Self-check: returns a list of problems (empty when all is well). Also checks the art file when it is loaded.
  INFO.check = function () {
    var bad = [], seen = {}, half = function (n) { return typeof n === 'number' && n > 0 && Math.abs(n * 2 - Math.round(n * 2)) < 1e-9; };
    var art = window.NNDecorArt, built = null, tex = null;
    if (art) { built = {}; art.ids().forEach(function (i) { built[i] = 1; }); tex = {}; (art.texIds ? art.texIds() : []).forEach(function (i) { tex[i] = 1; }); }
    DECOR.forEach(function (r) {
      var p = function (m) { bad.push((r.id || '(no id)') + ': ' + m); };
      if (!r.id) p('missing id'); else if (seen[r.id]) p('duplicate id'); seen[r.id] = 1;
      if (!r.name) p('missing name');
      if (!r.blurb) p('missing blurb');
      if (!INFO.kinds[r.kind]) p('unknown kind ' + r.kind);
      if (!INFO.sources[r.src]) p('unknown src ' + r.src);
      if (typeof r.price !== 'number' || r.price < 0) p('bad price');
      if (r.src === 'shop' && !(r.price > 0)) p('shop item with no price');
      if (r.kind === 'tank' || r.kind === 'floor') { if (!half(r.w) || !half(r.d)) p('footprint w/d must be multiples of 0.5'); }
      if (r.kind === 'tank') { if (!(r.cap > 0)) p('missing cap'); if (!(r.slots > 0)) p('missing slots'); if (typeof r.round !== 'boolean') p('missing round'); }
      if (r.kind === 'orn' && r.size !== 1 && r.size !== 2) p('size must be 1 or 2');
      if (r.kind === 'sub' && (!r.c1 || !r.c2)) p('missing c1/c2');
      if (r.kind === 'light' && !r.color) p('missing color');
      if (r.kind === 'floor' && typeof r.solid !== 'boolean') p('missing solid');
      if (r.kind === 'wall') { if (!half(r.w)) p('w must be a multiple of 0.5'); if (!(r.y > 0)) p('missing y'); if ('d' in r) p('wall things have no d'); }
      if (r.show && ['find', 'bug', 'fish'].indexOf(r.show) < 0) p('unknown show ' + r.show);
      if (r.spot && !INFO.spots[r.spot]) p('unknown spot ' + r.spot);
      if (r.spot === 'porch' && !(r.kind === 'floor' && r.solid !== false && r.w <= 1 && r.d <= 1)) p('a porch piece must be solid furniture no bigger than 1 x 1');
      if (built) {
        if (r.kind === 'tank' || r.kind === 'orn' || r.kind === 'floor' || r.kind === 'wall') { if (!built[r.id]) p('no model in decorart.js'); }
        else if (art.texIds && (r.kind === 'sub' || r.kind === 'back' || r.kind === 'paper' || r.kind === 'flr') && !tex[r.id]) p('no texture in decorart.js');
      }
    });
    if (built) Object.keys(built).forEach(function (i) { if (!INFO.byId[i]) bad.push(i + ': model in decorart.js but no catalogue row'); });
    return bad;
  };

  window.NN_DECOR = DECOR;
  window.NN_DECORINFO = INFO;
})();
