/* Nibble Nook: decor catalogue (tanks, tank ornaments and styles, furniture, wall things, wallpaper, flooring).
   Exposes window.NN_DECOR (rows) and window.NN_DECORINFO. Ids are stable once shipped (saves use them).
   All names and designs are original. Models and textures live in decorart.js (NNDecorArt).
   Row: { id, name, kind, price, src, w, d, ...kind fields, blurb }
     kind  tank | orn | sub | back | light | floor | wall | paper | flr
     src   'shop' (Barnaby sells it), 'start' (everyone owns it), or an exclusive source
           'treasure' | 'event' | 'family' | 'gold' | 'derby' | 'museum' (price is then its flavour value)
           'pip' | 'marigold' | 'tuck' are the islanders' gift sets (five floor pieces and one wall piece each)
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
  function B(id, name, price, src, blurb) { row('back', id, name, price, src, {}, blurb); }
  function L(id, name, price, src, color, cycle, blurb) { var e = { color: color }; if (cycle) e.cycle = true; row('light', id, name, price, src, e, blurb); }
  function F(id, name, w, d, price, src, extra, blurb) { var e = { w: w, d: d, solid: true }; for (var k in extra) e[k] = extra[k]; row('floor', id, name, price, src, e, blurb); }
  function Wl(id, name, w, y, price, src, extra, blurb) { var e = { w: w, y: y }; for (var k in extra) e[k] = extra[k]; row('wall', id, name, price, src, e, blurb); }
  function P(id, name, price, src, blurb) { row('paper', id, name, price, src, {}, blurb); }
  function R(id, name, price, src, blurb) { row('flr', id, name, price, src, {}, blurb); }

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
  O('o_star', 'Fallen Star', 2000, 1, 'event', { glow: true }, 'It fell from the sky one special night and still glows softly.');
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
  F('f_telescope', 'Star Telescope', 1, 1, 1500, 'event', {}, 'For watching shooting stars on special nights.');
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

  var INFO = {
    kinds: { tank: 'Tanks', orn: 'Tank ornaments', sub: 'Tank floors', back: 'Tank backdrops', light: 'Tank lights', floor: 'Furniture', wall: 'Wall things', paper: 'Wallpaper', flr: 'Flooring' },
    sources: { shop: 'Barnaby\'s shop', start: 'Yours from the start', treasure: 'Found treasure', event: 'Island events', family: 'Family aquarium', gold: 'Golden catches', derby: 'Fishing derby', museum: 'Museum gift', pip: 'A gift from Pip', marigold: 'A gift from Marigold', tuck: 'A gift from Tuck' },
    byId: {}
  };
  DECOR.forEach(function (r) { if (!INFO.byId[r.id]) INFO.byId[r.id] = r; });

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
