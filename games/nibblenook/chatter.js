'use strict';
/* ============ Nibble Nook · islanders that feel alive ============
   NNChatter gives the five islanders small talk and a little daily routine.

   1. Small talk. game.js asks NNChatter.line(id, base) for every greeting ('pip' | 'marigold' | 'tuck' | 'barnaby' |
      'odalie' at her door | 'odalieIn' inside the museum) and falls back to `base` if this file is missing. Each islander
      has a list of lines in their own voice; a line may carry a condition (time of day, weather, season, events, what you
      last caught or found, your hat or outfit, friendship hearts, your nook's charm, family on the island, the tide).
      Lines that fit the moment are more likely. An islander never says the same line twice running and steers clear of
      the dozen they said most recently (remembered on this device under `nibblenook-chat`).
   2. Easy first favours. NNChatter.easy(id) is true until you are two hearts into a friendship; game.js then only asks
      for things from the pond, river, sea shore and beach.
   3. Routines. Pip sits by the pond by day, Marigold is among the flowers in the morning, Tuck is by the river at midday
      and dozes at home at night (a "Zzz" bubble). In rain Pip and Marigold shelter under the aquarium pavilion's eaves
      (Tuck stays put: he brought his own roof), and everyone gathers at the notice board on derby day. It works by moving each islander's `home` (the point game.js makes them
      wander around) and keeping their wandering inside a small radius; nothing in game.js had to change for it.
   Nothing here is saved. */
(function () {
  let X, G, save;
  const LS = 'nibblenook-chat';
  let rec = {}; try { rec = JSON.parse(localStorage.getItem(LS)) || {}; } catch (e) { rec = {}; }
  let lastFish = null, lastFind = null;      // { name, big, gold, t, said: {} } from this session
  const FRESH = 12 * 60 * 1000;              // an islander remarks on a catch for about twelve minutes

  /* ---------- what's going on right now ---------- */
  function ctx(id) {
    const c = G.clock, ev = G.ev || {}, look = save.look || {}, A = X.A, W = (A && A.WEAR) || {}, now = Date.now();
    const item = (list, k) => (list || []).find(o => o.id === k) || null, hat = look.hatK || 'sun', hi = item(W.hat, hat);
    const fresh = o => o && now - o.t < FRESH && !o.said[id] ? o : null, lf = fresh(lastFish), lo = fresh(lastFind);
    let fam = 0, famName = ''; try { if (X.NET) { fam = X.NET.count(); for (const p of X.NET.peers().values()) if (p && p.name) { famName = String(p.name).replace(/[^\p{L}\p{N} '\-]/gu, '').slice(0, 16); break; } } } catch (e) {}
    let bag = save.bag.length; for (const k in save.pack) bag += save.pack[k];
    return { id, p: c.part, wx: c.weather, s: c.season, wet: c.weather === 'rain' || c.weather === 'storm', cold: c.season === 3,
      fest: !!ev.festival, run: !!ev.run, derby: !!ev.derby, meteor: !!ev.meteor, golden: c.part === 'evening' && c.weather === 'sunny',
      lf, fish: lf ? lf.name : '', big: !!(lf && lf.big), gold: !!(lf && lf.gold), lo, find: lo ? lo.name : '',
      hat, hatN: hi && hat !== 'none' ? hi.name : '', body: look.body || 'overalls', acc: look.acc || 'creel',
      h: window.NNSocial && NNSocial.hearts ? NNSocial.hearts(id) : 0, charm: window.NNNook && save.nook ? NNNook.charm(save.nook) : 0,
      fam: famName ? fam : 0, famName, low: c.part === 'morning' || c.part === 'evening', n: bag,
      mf: save.museum.length, mc: save.museumF.length, don: save.museum.length + save.museumF.length };
  }
  const a = n => (/^[aeiou]/i.test(n) ? 'an ' : 'a ') + n;
  const day = c => c.p !== 'night', dry = c => !c.wet && c.wx !== 'snow', fancyHat = c => c.hatN && c.hat !== 'sun';

  /* ---------- the lines: [text or c => text, condition (optional), weight (optional)] ---------- */
  const L = {
    pip: [
      ['Ribbit! Oh, hi! Have you been fishing today?'],
      ['The river’s gone all wiggly! There are SO many fish going up it. I counted to a hundred and ran out of numbers!', c => c.run, 6],
      ['I counted eleven dragonflies this morning. Or one dragonfly eleven times.'],
      ['Do fish know they\u2019re wet? I think about that a lot.'],
      ['I can hop right over the notice board. Nearly. I can nearly hop over it.'],
      ['Want to hear my best ribbit? RIBBIT! That was it.'],
      ['I found a stone shaped exactly like a stone. I\u2019m keeping it.'],
      ['Barnaby says I can\u2019t help in the shop any more. Too many splashes.'],
      ['If I had a rod I\u2019d catch a fish as big as the museum. Bigger!'],
      ['Tuck is teaching me to be patient. It\u2019s taking AGES.'],
      ['Marigold\u2019s seed buns are the best thing on the whole island. Don\u2019t tell the fish.'],
      ['I\u2019m practising sitting very still. I did four whole seconds! Ribbit!'],
      ['Morning! I\u2019ve been up since the very first ribbit. The pond\u2019s all sparkly!', c => c.p === 'morning' && dry(c)],
      ['It\u2019s only the middle of the day and I\u2019ve had three adventures already. Small ones.', c => c.p === 'day'],
      ['This is my pond. Well, everyone\u2019s pond. But mostly I sit here, so.', c => c.p === 'day' && dry(c)],
      ['The sky\u2019s going all orange! That\u2019s when the big ones come up for a look.', c => c.p === 'evening' && dry(c)],
      ['Shh! I\u2019m meant to be asleep. I\u2019m counting stars instead. I\u2019m up to lots.', c => c.p === 'night' && dry(c)],
      ['Everything sounds bigger at night. That splash just now? Probably enormous.', c => c.p === 'night'],
      ['RAIN! Best weather there is! Every puddle\u2019s a tiny pond, ribbit!', c => c.wx === 'rain', 5],
      ['Did you hear that thunder? I wasn\u2019t scared. I just hopped under here very, very fast.', c => c.wx === 'storm', 5],
      ['Everything\u2019s gone soft and woolly. I lost my own feet for a minute.', c => c.wx === 'fog', 5],
      ['Snow! I caught a flake on my tongue. It tasted like nothing, but cold.', c => c.wx === 'snow', 5],
      ['It\u2019s so warm my lily pad is toasty. Like a little green pancake.', c => c.s === 1 && c.wx === 'sunny' && day(c)],
      ['Spring! The tadpoles are back. I\u2019m teaching them everything I know. It took a minute.', c => c.s === 0],
      ['I jumped in a leaf pile today. Ten out of ten. Would jump again.', c => c.s === 2],
      ['Brrr! My ribbit comes out all wobbly in the cold. Ri-i-i-bbit.', c => c.cold],
      ['The pond\u2019s got a frosty edge! I slid on it. On purpose. Mostly on purpose.', c => c.cold && day(c)],
      ['It\u2019s festival day! There\u2019s bunting! I love bunting! What\u2019s bunting for?', c => c.fest, 6],
      ['Derby day! I\u2019m cheering for you. I\u2019ve been practising: Go! Go! Ribbit! Go!', c => c.derby, 6],
      ['The stars are falling! Quick, make a wish! I wished for a bigger lily pad.', c => c.meteor, 7],
      ['Golden hour! Watch the water. Something shiny\u2019s about, I can feel it in my toes.', c => c.golden, 5],
      [c => `Was that ${a(c.fish)} I saw you catch? It was SO wiggly!`, c => c.fish && !c.big && !c.gold, 7],
      [c => `${a(c.fish).replace(/^a/, 'A')}! A real one! I\u2019ve only ever seen those in Odalie\u2019s books!`, c => c.big && !c.gold, 9],
      ['You caught a GOLDEN one! It glittered all the way up! Can I see? Can I?', c => c.gold, 10],
      [c => `Ooh, you found ${a(c.find)}! I love finding things. Mostly I find mud.`, c => c.find, 7],
      ['Hey! Your hat looks like ME! That\u2019s the best hat anyone has ever worn.', c => c.hat === 'frog', 5],
      ['You\u2019re wearing the lily pad hat! We match! Sort of! Ribbit!', c => c.hat === 'lily', 5],
      ['No hat today? Your head looks very fast without one.', c => c.hat === 'none', 3],
      [c => `I like your ${c.hatN}! Could a frog wear one, do you think?`, c => fancyHat(c) && c.hat !== 'frog' && c.hat !== 'lily', 3],
      ['A raincoat! You\u2019re ready for puddles. That\u2019s thinking like a frog.', c => c.body === 'raincoat', 3],
      ['There\u2019s my best fishing friend! I saved you the good side of the pond.', c => c.h >= 3, 3],
      ['I don\u2019t know you very well yet, but I bet you\u2019re nice. You look nice.', c => c.h === 0, 2],
      ['I peeked in your nook window. It\u2019s SO cosy! Have you got a spare lily pad?', c => c.charm >= 150, 2],
      [c => `${c.famName} is on the island too! That\u2019s nearly a party!`, c => c.fam > 0, 5],
      ['The tide\u2019s gone out! There are little creatures at the water\u2019s edge. I said hello to a crab.', c => c.low && dry(c), 2]
    ],
    marigold: [
      ['The river is fairly boiling with fish today, dear. A run! They say two people with a net between the posts can fill a basket.', c => c.run, 6],
      ['Why hello, dear! Lovely day for the water, isn\u2019t it?', c => dry(c) && day(c)],
      ['I\u2019ve a tray of seed buns cooling on the sill. They\u2019ll be gone by noon. They always are.'],
      ['My marigolds are coming along nicely. They do like a chat, you know.', c => !c.cold],
      ['Mind you eat something between all that fishing, dear.'],
      ['I do love this island. Everything is just the right size.'],
      ['Pip tracked pond mud right through my kitchen again. Bless him.'],
      ['I\u2019ve been sorting my seed tin. I found three I can\u2019t name. I shall plant them and be surprised.'],
      ['Tuck told me a story yesterday. I believe he\u2019s still telling it.'],
      ['A garden is just a very slow firework, dear. That\u2019s what I always say.'],
      ['There\u2019s nothing a warm bun and a sit-down can\u2019t improve.'],
      ['Hello, dear! You\u2019ve caught the sun a little. It suits you.', c => c.wx === 'sunny' && day(c)],
      ['Good morning, dear! The dew\u2019s still on the petals. Best time of day for a garden.', c => c.p === 'morning' && dry(c) && !c.cold],
      ['I\u2019m just seeing to the flowers while it\u2019s cool. They\u2019ve grown since yesterday, I\u2019m sure of it.', c => c.p === 'morning' && !c.cold && !c.wet, 2],
      ['Goodness, midday already? I\u2019ve only just finished the watering.', c => c.p === 'day' && !c.cold],
      ['The evening light makes everything look freshly baked, doesn\u2019t it?', c => c.p === 'evening' && dry(c)],
      ['Still up, dear? So am I. I bake when I can\u2019t sleep. Tonight it\u2019s plum tarts.', c => c.p === 'night'],
      ['Mind your step in the dark, dear. I\u2019ve left a lantern lit for you.', c => c.p === 'night'],
      ['A good soaking is just what the beds needed. Come under here with me till it eases.', c => c.wx === 'rain', 5],
      ['Oh, what a blow! Stay close, dear. My poor sunflowers will want staking tomorrow.', c => c.wx === 'storm', 5],
      ['It\u2019s like walking through milk today. Do mind the pond, dear.', c => c.wx === 'fog', 5],
      ['Snow on the garden, like icing sugar. The bulbs are tucked up snug underneath.', c => c.wx === 'snow', 5],
      ['Spring at last! Everything\u2019s poking its nose out of the soil to see what\u2019s what.', c => c.s === 0],
      ['Summer\u2019s here and the bees are as fat as buttons. All\u2019s well.', c => c.s === 1],
      ['I\u2019ve been gathering seeds all week. Autumn is just the garden packing its bags.', c => c.s === 2],
      ['Wrap up warm, dear. I\u2019ve put an extra log on, if you want to thaw your toes.', c => c.cold],
      ['The garden\u2019s asleep under its white blanket. I\u2019m knitting till it wakes.', c => c.cold],
      ['Happy festival, dear! I\u2019ve baked for the whole island. Twice, to be safe.', c => c.fest, 6],
      ['Derby day! I shan\u2019t fish, but I\u2019ve made sandwiches for everyone who does.', c => c.derby, 6],
      ['Look at those stars come down. I\u2019ve made a wish on every one. Mostly for good weather.', c => c.meteor, 7],
      ['They say golden fish rise on evenings like this. I say it\u2019s just the island showing off.', c => c.golden, 5],
      [c => `${a(c.fish).replace(/^a/, 'A')}! Well done, dear. Did it put up a good fight?`, c => c.fish && !c.big && !c.gold, 7],
      [c => `${a(c.fish).replace(/^a/, 'A')}, my word! You\u2019ll have Odalie in a flutter over that.`, c => c.big && !c.gold, 9],
      ['A golden one! Oh, I wish I\u2019d seen it. Was it like a little sunrise?', c => c.gold, 10],
      [c => `Is that ${a(c.find)} in your pocket? What sharp eyes you have, dear.`, c => c.find, 7],
      [c => `Oh, your ${c.hatN}! You look like part of my garden. The best part.`, c => c.hat === 'flower' || c.hat === 'sunflower', 5],
      ['That woolly hat is very sensible. I do approve of a warm head.', c => c.hat === 'beanie', 4],
      ['No hat, dear? Do mind the sun on your ears.', c => c.hat === 'none' && c.wx === 'sunny' && day(c), 3],
      [c => `That ${c.hatN} does suit you, dear. Very smart.`, c => fancyHat(c) && !['flower', 'sunflower', 'beanie'].includes(c.hat), 3],
      ['What a lovely stripy sweater. I knitted one like it once. It came out as a scarf.', c => c.body === 'sweater', 3],
      ['A scarf! Good. Now I can stop worrying about your neck.', c => c.acc === 'scarf', 3],
      ['There you are, dear! I think of you whenever the kettle\u2019s on. So, rather often.', c => c.h >= 3, 3],
      ['It\u2019s so nice to see a new face about the place. Do stop and chat whenever you like.', c => c.h === 0, 2],
      ['I walked past your nook, dear. You\u2019ve made it a real home. It quite warmed me.', c => c.charm >= 150, 2],
      ['Every home starts with one nice thing, dear. A rug, a lamp, a jam jar of flowers.', c => c.charm < 60, 2],
      [c => `I saw ${c.famName} go by just now! A full island is a happy island.`, c => c.fam > 0, 5],
      ['The tide\u2019s out, dear. The pools at the water\u2019s edge are full of little lives just now.', c => c.low && dry(c), 2]
    ],
    tuck: [
      ['Mm. The fish are running up the river. I have seen forty runs. Or four. Take a friend to the net posts.', c => c.run, 6],
      ['Mm... hello there. No rush. Never any rush.'],
      ['I was about to say something. Mm. It\u2019ll come back. It usually does, by Thursday.'],
      ['Seen a lot of tides, I have. Mm. This one\u2019s a good one.'],
      ['On the Slow Hello we fished off the stern for days. Caught the same fish twice, once. Polite fellow.'],
      ['Mm. I\u2019ve been walking to the shop since breakfast. Nearly there.'],
      ['A knot, a kind word and a dry sock. Mm. That\u2019s all a sailor needs.'],
      ['Young Pip asked how old I am. I started counting. Mm. Still counting.'],
      ['The sea doesn\u2019t hurry, and it gets everywhere it wants to go. Mm.'],
      ['I\u2019ve a shell older than this pier. Mm. I\u2019m wearing it.'],
      ['Sit a while. The fish aren\u2019t going anywhere. Well. They are. But slowly.'],
      ['Marigold gave me a bun. I\u2019m saving it. Mm. Been saving it since spring.'],
      ['Mm. Morning. I like to watch it arrive. Takes its time, like me.', c => c.p === 'morning'],
      ['Midday by the river. Mm. The water does the walking for me here.', c => c.p === 'day' && dry(c), 2],
      ['The river talks all day. Mm. Never says the same thing twice. I try to do the same.', c => c.p === 'day'],
      ['Evening already. Mm. I\u2019d only just got used to the afternoon.', c => c.p === 'evening'],
      ['Zzz... mm? Oh. It\u2019s you. I was resting my eyes. Both of them.', c => c.p === 'night', 4],
      ['Mm. The night watch was always mine on the Slow Hello. Still is, it seems. Zzz.', c => c.p === 'night', 4],
      ['Rain. Mm. Doesn\u2019t trouble me. I brought my roof.', c => c.wx === 'rain', 5],
      ['Now this is weather. Mm. Sailed through worse off Kettle Rock. Stay off the pier, though.', c => c.wx === 'storm', 5],
      ['Fog. Mm. On the ship we\u2019d ring the bell and wait. Waiting\u2019s the trick.', c => c.wx === 'fog', 5],
      ['Snow. Mm. Each flake lands so gently. A thing done slowly is a thing done well.', c => c.wx === 'snow', 5],
      ['Spring again. Mm. That\u2019s a hundred and some of them now. Never the same twice.', c => c.s === 0],
      ['Warm stones in summer. Mm. Nothing finer for an old shell.', c => c.s === 1 && day(c)],
      ['Leaves are coming down. Mm. They\u2019re in no hurry either. I respect that.', c => c.s === 2],
      ['Cold slows a turtle down, they say. Mm. I haven\u2019t noticed a difference.', c => c.cold],
      ['Snow on my shell. Mm. I\u2019ll brush it off in spring.', c => c.cold],
      ['A festival. Mm. I set out for the last one and arrived for this one. Worked out nicely.', c => c.fest, 6],
      ['Derby day. Mm. I won it once. Fell asleep with my line in. Biggest fish of the year.', c => c.derby, 6],
      ['Shooting stars. Mm. We steered by the ones that stayed put. These are just for joy.', c => c.meteor, 7],
      ['Golden hour. Mm. Saw a golden fish off the stern once. Thought I\u2019d dreamed it. Hadn\u2019t.', c => c.golden, 5],
      [c => `${a(c.fish).replace(/^a/, 'A')}, was it? Mm. Good. I knew its grandfather.`, c => c.fish && !c.big && !c.gold, 7],
      [c => `${a(c.fish).replace(/^a/, 'A')}. Mm. Took me forty years to see one of those. You\u2019re quick.`, c => c.big && !c.gold, 9],
      ['A golden one. Mm. Well now. That\u2019s worth sitting down for. I\u2019m already sitting.', c => c.gold, 10],
      [c => `${a(c.find).replace(/^a/, 'A')}. Mm. The sea leaves gifts for those who look down now and then.`, c => c.find, 7],
      ['A captain\u2019s cap. Mm. Permission to come aboard? Take your time answering.', c => c.hat === 'captain', 5],
      ['My old sou\u2019wester. Mm. It\u2019s seen a storm or two. Looks better on you.', c => c.hat === 'souwester', 5],
      ['No hat. Mm. Bold. The sun and I go back a long way. I\u2019d not trust it.', c => c.hat === 'none', 3],
      [c => `That\u2019s a fine ${c.hatN}. Mm. I had one. Or I had a hat. It was a while ago.`, c => fancyHat(c) && c.hat !== 'captain' && c.hat !== 'souwester', 3],
      ['Waders. Mm. Sensible. Wet feet make for short stories.', c => c.body === 'wader', 3],
      ['Ah. My friend. Mm. I walked all this way hoping you\u2019d come by. Well. I was here already.', c => c.h >= 3, 3],
      ['A new face. Mm. Give me a season or two and I\u2019ll have your name by heart.', c => c.h === 0, 2],
      ['They say your nook\u2019s a fine sight. Mm. I\u2019m on my way to see it. Expect me by winter.', c => c.charm >= 150, 2],
      [c => `${c.famName}\u2019s about as well. Mm. A good crew, your family.`, c => c.fam > 0, 5],
      ['Tide\u2019s out. Mm. That\u2019s the sea breathing in. Look to the edges, that\u2019s where the small things are.', c => c.low, 2],
      ['Tide\u2019s in. Mm. That\u2019s the sea breathing out. Good for the big ones off the pier.', c => !c.low, 2]
    ],
    barnaby: [
      ['Ahoy there! Barnaby\u2019s Shells & Lines, finest shop on the island. Only shop on the island!'],
      ['Ahoy! Come in, come in. Well, it\u2019s a counter. Come up, come up!'],
      ['Ahoy! Fresh bait, sharp hooks and a smile. No extra charge for the smile.'],
      ['Ahoy, my favourite customer! Don\u2019t tell the others. There aren\u2019t many others.'],
      [c => `Ahoy! ${c.n} thing${c.n > 1 ? 's' : ''} in your bag and pockets, I see.`, c => c.n > 0, 3],
      [c => `Ahoy! Your pockets are positively clinking. ${c.n} things! Let\u2019s lighten the load.`, c => c.n >= 10, 4],
      ['Ahoy! Empty bag? That\u2019s just a bag full of possibilities.', c => c.n === 0, 3],
      ['Ahoy and good morning! I\u2019ve swept the counter and polished the till. Twice.', c => c.p === 'morning'],
      ['Ahoy! Midday rush! You\u2019re the rush. Welcome!', c => c.p === 'day'],
      ['Ahoy! Lovely evening. I do my best haggling at sunset. Not that I haggle.', c => c.p === 'evening'],
      ['Ahoy! Still open! An otter never sleeps while there are shells to count.', c => c.p === 'night'],
      ['Ahoy! Duck under the awning, you\u2019re dripping on the bait. The bait doesn\u2019t mind.', c => c.wx === 'rain', 5],
      ['Ahoy! Hold on to your hat! I\u2019ve tied the shop down with my second-best rope.', c => c.wx === 'storm', 5],
      ['Ahoy! Is that you? I can\u2019t see past my own whiskers today.', c => c.wx === 'fog', 5],
      ['Ahoy! Snowy days are good for business and bad for paws. Mittens on the counter, please.', c => c.wx === 'snow', 5],
      ['Ahoy! Cold enough to freeze a whisker. Fish still bite, mind. Fish don\u2019t own coats.', c => c.cold],
      ['Ahoy! Hot one today. I\u2019d sell you an ice lolly, but I ate the stock.', c => c.s === 1 && c.wx === 'sunny' && day(c)],
      ['Ahoy and happy festival! Everything on the decor shelf is a bit off today. The price, I mean.', c => c.fest, 6],
      ['Ahoy, derby day! Stock up on bait, champion. I\u2019ve a good feeling about you.', c => c.derby, 6],
      ['Ahoy! Stars are falling out there. If one lands on the grass, pick it up. You never know.', c => c.meteor, 6],
      ['Ahoy! Golden hour! I pay five times over for a golden fish, you know. Five!', c => c.golden, 5],
      [c => `Ahoy! I saw that ${c.fish} come up. Lovely bit of reeling!`, c => c.fish && !c.gold, 7],
      ['Ahoy! Is it true? A golden one? My whiskers are tingling!', c => c.gold, 10],
      [c => `Ahoy! ${a(c.find).replace(/^a/, 'A')}, eh? You\u2019ve an eye for the good stuff.`, c => c.find, 6],
      [c => `Ahoy! That ${c.hatN} looks grand on you. Very grand indeed.`, c => fancyHat(c), 3],
      ['Ahoy! Proper waders! Now you look like you mean business.', c => c.body === 'wader', 3],
      ['Ahoy! I hear your nook\u2019s the talk of the island. There\u2019s more for it under Decor, just saying.', c => c.charm >= 150, 2],
      ['Ahoy! A nook wants a few nice things. Have a look under Decor when you\u2019ve shells to spare.', c => c.charm < 60, 2],
      [c => `Ahoy! ${c.famName}\u2019s on the island too. Family discount! There isn\u2019t a family discount. But welcome!`, c => c.fam > 0, 5]
    ],
    odalie: [
      [c => `Welcome back! ${c.mf} fish and ${c.mc} curiosities in our collection, thanks to you.`, c => c.don > 0, 2, 'out'],
      ['Ah, there you are. I was straightening the labels. They were already straight. I straightened them anyway.'],
      ['Precisely on time! Well, I had no time in mind. But precisely.'],
      ['Good day! I have dusted every tank this morning. In alphabetical order.'],
      ['Oh, wonderful, it\u2019s you. I have a new fact and nobody to tell it to.'],
      ['Did you know a heron can stand still for hours? I timed myself. Four hours and eleven minutes.'],
      ['Every creature has a proper place. Mine happens to be here, with a clipboard.'],
      ['Good morning! The light through the hall is at its very best before ten. I have measured.', c => c.p === 'morning'],
      ['Good evening. The tanks glow so beautifully at dusk. I always stay late.', c => c.p === 'evening'],
      ['A night visitor! Splendid. The night-time fish are quite the liveliest exhibits.', c => c.p === 'night'],
      ['Do wipe your feet, there\u2019s a dear. Rain is marvellous for river fish and dreadful for my floors.', c => c.wx === 'rain', 5],
      ['What weather! I counted nine seconds between the flash and the rumble. Fascinating.', c => c.wx === 'storm', 5],
      ['Fog! Did you know some fish only rise in it? Simply marvellous. Slightly inconvenient.', c => c.wx === 'fog', 5],
      ['Snow! Each flake has six sides, you know. I have checked a great many.', c => c.wx === 'snow', 5],
      ['Winter is the quiet season for a museum. More time for labels. Lovely.', c => c.cold],
      [c => `I do believe you have caught ${a(c.fish)}! A fine specimen. Was it measured properly?`, c => c.fish && !c.big && !c.gold, 7],
      [c => `${a(c.fish).replace(/^a/, 'A')}! Oh, my feathers. I must sit down. No, I must take notes!`, c => c.big && !c.gold, 9],
      ['A golden one! Simply, utterly marvellous. Tell me everything, in order.', c => c.gold, 10],
      [c => `${a(c.find).replace(/^a/, 'A')}! How delightful. The small things matter every bit as much, you know.`, c => c.find, 7],
      ['Happy festival! I have hung one string of bunting. Level. I checked it with a ruler.', c => c.fest, 6],
      ['Derby day! I shall be recording every result. In ink.', c => c.derby, 6],
      ['Fallen stars tonight! If you find a piece, I would dearly love one for the cabinet.', c => c.meteor, 6],
      [c => `What a distinguished ${c.hatN}. I approve entirely.`, c => fancyHat(c), 3],
      [c => `${c.don} pieces in the collection! I never dreamed it would grow so. Marvellous.`, c => c.don >= 40, 2],
      ['Our collection is small but perfectly labelled. Every great museum began with one fish.', c => c.don < 8, 2],
      [c => `I am told ${c.famName} is on the island as well. Do bring them by. I have prepared a talk.`, c => c.fam > 0, 5],
      ['The tide is out. The pools at the water\u2019s edge will be full of curiosities. Do look!', c => c.low && dry(c), 2],
      ['I hear your nook is becoming quite the gallery. Professional admiration, truly.', c => c.charm >= 150, 2]
    ]
  };
  const INVITE = ['Do come in.', 'Come in, come in.', 'The doors are open.'];

  function line(id, base) {
    try {
      const key = id === 'odalieIn' ? 'odalie' : id, pool = L[key]; if (!pool || !X || !G.clock) return base;
      if (window.NNKin && NNKin.clueLine) { const kl = NNKin.clueLine(key); if (kl) return kl; }   /* a legend clue (kin.js), one an island day */
      save = X.save; const c = ctx(key);
      if (id === 'odalie' && !c.don && !rec.metOdalie) { rec.metOdalie = 1; try { localStorage.setItem(LS, JSON.stringify(rec)); } catch (e) {} return base; }   // her first hello explains the museum: keep it
      const cands = []; pool.forEach((l, i) => { if ((!l[1] || l[1](c)) && !(id === 'odalieIn' && l[3] === 'out')) cands.push(i); });
      if (!cands.length) return base;
      const recent = rec[key] || (rec[key] = []), last = recent[recent.length - 1];
      let fresh = cands.filter(i => !recent.includes(i)); if (!fresh.length) fresh = cands.filter(i => i !== last); if (!fresh.length) fresh = cands;
      let total = 0; const wt = i => pool[i][2] || (pool[i][1] ? 3 : 1); for (const i of fresh) total += wt(i);
      let r = Math.random() * total, pick = fresh[0]; for (const i of fresh) { r -= wt(i); if (r <= 0) { pick = i; break; } }
      recent.push(pick); const keep = Math.max(1, Math.min(12, cands.length - 2)); while (recent.length > keep) recent.shift();
      try { localStorage.setItem(LS, JSON.stringify(rec)); } catch (e) {}
      const l = pool[pick], text = typeof l[0] === 'function' ? l[0](c) : l[0];
      if (l[1]) { const src = String(l[1]); if (c.lf && /c\.(fish|big|gold)\b/.test(src)) c.lf.said[key] = 1; if (c.lo && /c\.find\b/.test(src)) c.lo.said[key] = 1; }   // each islander remarks on a catch once
      if (id === 'odalie') return text + ' ' + INVITE[pick % INVITE.length];
      if (id === 'odalieIn') return text + ' ' + base;
      return /\s$/.test(base || '') ? text + ' ' : text;
    } catch (e) { console.error('chatter', e); return base; }
  }
  /* first favours stay close to home until you are two hearts into the friendship */
  function easy(id) { try { return !!(window.NNSocial && NNSocial.hearts) && NNSocial.hearts(id) < 2; } catch (e) { return false; } }

  /* ---------- routines ---------- */
  let spots = null, tick = 0, booted = false;
  function findSpots() {
    const Wd = X.Wd, S = Wd.SPOTS, clear = (x, z) => !Wd.waterAt(x, z) && !Wd.blocked(x, z, Wd.walkH(x, z)) && !Wd.deckAt(x, z);
    const near = (x, z) => { if (clear(x, z)) return [x, z]; for (let r = .5; r < 6; r += .5) for (let k = 0; k < 12; k++) { const q = k / 12 * 6.283, px = x + Math.cos(q) * r, pz = z + Math.sin(q) * r; if (clear(px, pz)) return [px, pz]; } return [x, z]; };
    const eave = deg => near(S.tank.x + Math.cos(deg * Math.PI / 180) * 4.05, S.tank.z + Math.sin(deg * Math.PI / 180) * 4.05);
    // Marigold's flower patch: the flowers nearest her home that have plenty of neighbours
    let patch = null, best = -1; const home = X.VILLAGERS.find(v => v.id === 'marigold').home;
    for (const [x, z] of Wd.flowerSpots || []) { const d = Math.hypot(x - home[0], z - home[1]); if (d > 16 || !clear(x, z)) continue; let n = 0; for (const [fx, fz] of Wd.flowerSpots) if (Math.hypot(fx - x, fz - z) < 5) n++; const sc = n - d * .15; if (sc > best) { best = sc; patch = [x, z]; } }
    spots = { pond: near(Wd.POND.x - (Wd.POND.r + 1.4) * .94, Wd.POND.z - (Wd.POND.r + 1.4) * .34),   // the pond's north-west bank, clear of where players arrive
      river: near(-16.2, 10.5), patch: patch || home.slice(),
      eave: { pip: eave(118), marigold: eave(62) }, board: { pip: near(S.board.x - 1.7, S.board.z + 1.6), marigold: near(S.board.x + 1.6, S.board.z + 1.9), tuck: near(S.board.x - .1, S.board.z + 2.5) } };
  }
  /* where an islander wants to be right now: [key, x, z, how far they may wander from it] */
  function plan(n, c) {
    const id = n.v.id, h = n.home0, wet = c.weather === 'rain' || c.weather === 'storm';
    if (wet) return id === 'tuck' ? ['shell', h[0], h[1], .1] : ['eave', spots.eave[id][0], spots.eave[id][1], .25];   // Tuck brought his own roof
    if (G.ev && G.ev.derby && c.part !== 'night' && spots.board[id]) return ['board', spots.board[id][0], spots.board[id][1], .8];
    if (id === 'tuck') { if (c.part === 'night') return ['sleep', h[0], h[1], .1]; if (c.part === 'day') return ['river', spots.river[0], spots.river[1], 1.6]; }
    if (id === 'marigold' && c.part === 'morning' && c.season !== 3) return ['patch', spots.patch[0], spots.patch[1], 2.4];
    if (id === 'pip' && c.part !== 'night') return ['pond', spots.pond[0], spots.pond[1], 1.8];
    return ['home', h[0], h[1], 5];
  }
  function put(n, x, z) { const Wd = X.Wd; n.g.position.set(x, Wd.walkH(x, z), z); n.tx = x; n.tz = z; n.wait = 2 + Math.random() * 3; n.rt = 0; }
  function routines(dt, c) {
    if (!spots) findSpots();
    const onIsle = G.area === 'island';
    if ((tick -= dt) < 0) { tick = 1.5;
      for (const n of X.npcs) { if (!n.v || n.fixed || !n.home || n.scene !== X.island) continue; if (!n.home0) n.home0 = n.home.slice();
        const p = plan(n, c), gq = n.g.position;
        if (n.rk === p[0]) { if (n.lost && (!onIsle || Math.hypot(G.px - gq.x, G.pz - gq.z) > 24)) { n.lost = false; n.home = [p[1], p[2]]; n.rad = p[3]; put(n, p[1], p[2]); } continue; }   // couldn't find the way while you watched: slips over once you've gone
        n.lost = false;
        const first = n.rk === undefined; n.rk = p[0]; n.home = [p[1], p[2]]; n.rad = p[3]; n.rt = 0;
        const gp = n.g.position, seen = onIsle && booted && !first && (Math.hypot(G.px - gp.x, G.pz - gp.z) < 30 || Math.hypot(G.px - p[1], G.pz - p[2]) < 30);
        if (seen) { n.tx = p[1]; n.tz = p[2]; n.wait = 3; } else put(n, p[1], p[2]); }
      booted = true; }
    for (const n of X.npcs) { if (n.rk === undefined || n.scene !== X.island) continue;
      const gp = n.g.position, hx = n.home[0], hz = n.home[1], dh = Math.hypot(gp.x - hx, gp.z - hz), talking = G.ui && G.ui.npc === n;
      if (dh > n.rad + 1.2) {                       // still on the way there
        if (!talking) { n.rt += dt; if (n.detour > 0) n.detour -= dt; else { n.tx = hx; n.tz = hz; }
          const moved = Math.hypot(gp.x - (n.lx || 0), gp.z - (n.lz || 0)); if ((n.lt = (n.lt || 0) + dt) > 1.2) { if (moved < .25) { if (n.detour > 0 || !n.side) n.side = n.side ? -n.side : (Math.random() < .5 ? 1 : -1);   // bumped into something: walk round it, the other way if that side is shut too
              const ux = (hx - gp.x) / dh, uz = (hz - gp.z) / dh; n.tx = gp.x - uz * n.side * 4.5 + ux * .8; n.tz = gp.z + ux * n.side * 4.5 + uz * .8; n.detour = 3.2; } n.lt = 0; n.lx = gp.x; n.lz = gp.z; }
          const far = !onIsle || Math.hypot(G.px - gp.x, G.pz - gp.z) > 24; if (n.rt > 30 && far) put(n, hx, hz); else if (n.rt > 75) { n.lost = true; n.home = [gp.x, gp.z]; n.rad = 2; n.rt = 0; } } }   // no way round (the river, say): potter about here instead
      else { n.rt = 0; n.detour = 0; n.side = 0; const dt2 = Math.hypot(n.tx - hx, n.tz - hz); if (dt2 > n.rad) { const k = n.rad / dt2 * Math.random(); n.tx = hx + (n.tx - hx) * k; n.tz = hz + (n.tz - hz) * k; } }
      // Tuck dozes at night: a little "Zzz" above his shell
      if (n.v && n.v.id === 'tuck') { const zz = n.rk === 'sleep' && dh < 1.5 && !talking && onIsle && !X.uiOpen();
        if (zz && !n.zz && X.A.bubble) { n.zz = X.A.bubble('Zzz'); n.zz.scale.multiplyScalar(.8); n.g.add(n.zz); }
        if (n.zz) { n.zz.visible = zz; if (zz) n.zz.position.set(.5, 2.55 + Math.sin(G.t * 1.6) * .08, 0); } }
    }
  }

  window.NNChatter = {
    line, easy,
    init(x) {
      X = x; G = X.G; save = X.save;
      X.on('caught', (f, cm, gold) => { if (f && f.name) lastFish = { name: f.name, big: f.rarity >= 3, gold: !!gold, t: Date.now(), said: {} }; });
      X.on('foundme', f => { if (f && f.name) lastFind = { name: f.name, t: Date.now(), said: {} }; });
      X.hooks.update.push((dt, c) => { try { routines(dt, c); } catch (e) { if (!routines.err) { routines.err = 1; console.error('chatter routines', e); } } });
    },
    dbg: () => ({ L, rec, spots, lastFish, lastFind })
  };
})();
