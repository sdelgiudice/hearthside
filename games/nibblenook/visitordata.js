'use strict';
/* ============ Nibble Nook · visitor data ============
   The travelling characters: who they are, when they come, what they ask for and what they bring. Exposes window.NN_VISITORS.
   Pure data (no game state, no island coordinates): visitors.js is the engine that reads it. Every name, animal and line is
   ours; the owner may rename or swap anyone (ids are what saves remember, so keep those).

   A row:
     id, name, animal        animal is a plain word the engine can draw ('pelican', 'red panda', 'brown bear' ...)
     kind                    'regular' | 'event' | 'holiday' | 'season' | 'weekend'
     about                   one line: who they are
     look                    { body, belly, accent, hat, extra, scale } colours and simple accessories (hatCol optional)
     speciality              what they love, in a few plain words ("someone who loves <speciality>")
     when                    regular { every: [minDays, maxDays] } · event { event: 'festival' | 'derby' | 'meteor' | 'goldenhour' | 'run' }
                             holiday { date, before, after } with date { m, d } or { m, nth, dow } (the nth weekday, 0 = Sunday)
                             or { easter: 1 } · season { realSeason: 0 spring .. 3 winter } · weekend { weekend: 1 }
     stay                    real days on the island (regulars 1 or 2; a season guest's spell)
     haunts                  place names from NNWorld.SPOTS they like to be found at
     asks                    requests: { id, kind, say, thanks, ... }
                               fish   hand over one fish: water (one or a list), rarity (at least), minCm, ids (any one of)
                               find   hand over one find: findKind, rarity (at least), ids (any one of)
                               count  do it n times from now on: what 'fish' | 'bugs' | 'finds' (+ the fish or find fields)
                               photo  take a photograph with them in it
                             Every request can be met in any season, weather and time of day: where one way depends on
                             the season there is always another on the list.
     sells                   item keys for sale while they are here
     gifts                   item keys that are earned: [0] for a first request done, the rest as friendship grows, the last is their best piece
     story                   one short passage per friendship level, in their voice
     lines                   { hello: [first ever, later, warmest], idle, bye, weather: { sunny | cloudy | rain | storm | fog | snow |
                             morning | day | evening | night }, place: { <place name> } }
   To add a visitor: add a row here, their clothes in actors.js (V rows) and their furniture in decordata.js / decorart.js
   (VF / VW rows), then run NN_VISITORS.check(). */
(function () {
  var W = function (slot, id) { return 'wear:' + slot + ':' + id; }, D = function (id) { return 'decor:' + id; };
  var ANY = [0, 1, 2, 3];
  var R = [];

  /* =================== the regulars: about a dozen travellers who come round every few weeks =================== */
  R.push({ id: 'marlowe', name: 'Marlowe', animal: 'pelican', kind: 'regular', about: 'A retired trawlerman who has fished deeper water than anyone and misses every fathom of it.',
    look: { body: '#f4f0e6', belly: '#fffaf0', accent: '#e8a03a', hat: 'knit', hatCol: '#22324a', extra: 'scarf', scale: 1.12 }, speciality: 'deep-sea fish',
    when: { every: [14, 22] }, stay: 2, haunts: ['pierEnd', 'point', 'harbour', 'inn', 'ferry'],
    asks: [
      { id: 'deep3', kind: 'count', what: 'fish', n: 3, water: ['pier', 'deep', 'open'], say: "My knees won't take a boat any more. Fish the deep end for me: the pier, the Lighthouse Deep, the open sea, I'm not proud. Three fish, and come and tell me what the line felt like.", thanks: "That's it. That's exactly how it feels. Thank you: I was out there with you, every one of them." },
      { id: 'supper', kind: 'fish', water: ['pier', 'deep', 'open'], minCm: 50, say: "Rosalind says she'll cook whatever I bring to the kitchen door, and I'd like to bring something worth her trouble. Half a metre or better, from deep water.", thanks: "Now that is a fish with some sea in it. I'll save you the crispy bit." },
      { id: 'potluck', kind: 'find', ids: ['blushing_shrimp', 'pinstripe_prawn', 'harbour_mitt_crab', 'copperclaw_lobster', 'wayfarer_crab'], say: "I miss hauling pots. That moment before you look, when it could be anything. Bring me something out of a crab pot from salt water, would you? A shrimp will do. It's the hauling I'm after.", thanks: "Look at the whiskers on that. I'll let it go off the pier when nobody's watching." }],
    sells: [W('hat', 'v_watchcap'), D('f_v_binnacle')], gifts: [W('acc', 'v_floats'), D('w_v_fathoms'), D('f_v_bell')],
    story: [
      "Forty years on the trawler Halcyon Days. I can tell the depth by the colour of the water and the day of the week by the smell of the galley.",
      "People think the deep is dark. It isn't, not altogether. There are lamps down there, little cold ones, going about their business. I used to switch off the deck lights just to watch them come up in the net and go out.",
      "I sold the boat to a young couple with good hands. I stood on the quay to wave her off and found I'd turned up in my oilskins, as if I was going too.",
      "My wife Bess kept the light at a harbour mouth for thirty years. She said she could pick out my engine from all the others. I never told her I used to cut it and drift the last quarter mile, just to be looked for a bit longer.",
      "This bell went down with me a dozen times when I was young and daft and somebody paid for wrecks. Three windows and a lot of quiet. I don't need to go down again. But I like to think of it in a room where a lamp is lit, with somebody who fishes. Keep the windows clean for me."],
    lines: { hello: ["Marlowe. Forty years a trawlerman, and now a passenger on other people's ferries. You fish, I can tell by the hands. Good.", "There you are. I was just telling the gulls about you. They weren't listening either.", "Ah, my deckhand! Sit a minute. The sea's not going anywhere, I've checked."],
      idle: ["Water's the colour of a tin mug today. Fish like that. Don't ask me why.", "I keep counting the pier lamps. Eleven. On the Halcyon we had two and thought ourselves grand.", "A pelican never gets seasick, they say. They never met my brother.", "You're holding that rod better than last time. I wasn't going to say anything."],
      bye: ["That's the ferry bell. Fair winds, and keep your line wet.", "Off again. I'll have a new story by next time, or the old one with a bigger fish in it."],
      weather: { storm: "Now this is weather. We'd have been out in this. We'd have been fools, mind.", fog: "Fog like wet wool. You fish by ear in this. Listen for the rings.", sunny: "Too bright for the big ones. They'll be sulking down deep with their hats on.", night: "This is the hour the lamps come up from below. Watch the water off the end, not the sky." },
      place: { pierEnd: "End of the pier. Further out than this and you need a boat, and I've sold mine.", point: "A good light, that. Not as good as Bess kept hers, but good." } } });

  R.push({ id: 'juniper', name: 'Juniper', animal: 'kingfisher', kind: 'regular', about: 'A quick, sharp-eyed fly fisher who follows rivers the way other people follow the news.',
    look: { body: '#1f8fb0', belly: '#f08a3c', accent: '#f08a3c', hat: 'fedora', hatCol: '#5a6a4a', extra: 'creel', scale: .95 }, speciality: 'river fish',
    when: { every: [14, 20] }, stay: 1, haunts: ['riverbank', 'marshBridge', 'lake', 'teaHut', 'plaza'],
    asks: [
      { id: 'river4', kind: 'count', what: 'fish', n: 4, water: ['river', 'cliff'], say: "I only have the one day and two wings. Work the river for me, or the clifftop water if you can get up there. Four fish. I want to know what's taking.", thanks: "Four! And you read the water yourself, I can tell. That's worth more than the fish." },
      { id: 'riverbest', kind: 'fish', water: 'river', rarity: 2, say: "Anyone can catch a minnow. Bring me a river fish with a bit of pedigree, something uncommon or better. I want to look it in the eye.", thanks: "Oh, well done. Look at the line of that back. I'll sketch it and slip it home before the ferry." },
      { id: 'portrait', kind: 'photo', say: "My mother doesn't believe I ever stand still. Take a photograph of me, close by, while I'm not moving. It may take a moment.", thanks: "Proof at last. She'll say it's a stuffed one. Thank you all the same." }],
    sells: [W('hat', 'v_flyhat'), D('f_v_creel')], gifts: [W('acc', 'v_landnet'), D('w_v_flies'), W('body', 'v_halcyon')],
    story: [
      "I tie my own flies. Feather, thread, a hook the size of an eyelash. It's the only time I sit still, and I'm not really still then either.",
      "I learned on a chalk stream so clear you could count the stones at the bottom. An old heron taught me. She never said a word for the first year, just looked at my casting and winced.",
      "I've fished forty-one rivers. I keep a pebble from each. My bag weighs more every year and I refuse to learn anything from that.",
      "The truth is I'm not after fish. I'm after the half second when the fly lands and nothing has happened yet. Everything's still possible in that half second. Then a fish takes it or doesn't, and it's just a day again.",
      "The old heron left me her coat when she retired. Kingfisher blue, the colour she said I'd grow into. I had this one made to match, for whoever I'd pass the river on to. I think you'd better have it. Don't wince. It suits you."],
    lines: { hello: ["Shh. No, it's gone. Hello! Juniper. I fish rivers, quickly. You?", "You again! Good. Tell me what the river's doing, I've only just landed.", "There's my river partner. Come and stand here, there's a rise by the far bank you need to see."],
      idle: ["See that ring? Not a fish. A fish makes a ring like it means it.", "I had breakfast on the wing. I don't recommend it.", "Your island has good water. Fussy, but good.", "If I go quiet I'm watching a fly. If I go very quiet, so is a fish."],
      bye: ["One day's never enough. Keep the river warm for me.", "Tight lines. I'm off downstream of somewhere else."],
      weather: { rain: "Rain on a river. Everything that was hiding is having lunch. Go, go!", sunny: "Bright water. They can see you thinking. Stand in the shade and think smaller.", morning: "First light. The best fly in the box is the one you tie on now.", evening: "Evening rise. Look at them. Like the river's applauding." },
      place: { riverbank: "Stand downstream of me. No, further. There. Now we're fishing.", teaHut: "Mirabel's tea takes so long I've tied two flies waiting. I'm not complaining." } } });

  R.push({ id: 'barty', name: 'Barty Moss', animal: 'mole', kind: 'regular', about: 'A short-sighted, soft-spoken collector of beetles and moths who does his best work after everyone has gone to bed.',
    look: { body: '#4a4450', belly: '#6a6470', accent: '#8ab84a', hat: 'explorer', hatCol: '#c8a868', extra: 'spectacles', scale: .95 }, speciality: 'beetles and moths',
    when: { every: [15, 24] }, stay: 2, haunts: ['greatTree', 'green', 'court', 'plaza', 'standingStone'],
    asks: [
      { id: 'bugs3', kind: 'count', what: 'bugs', n: 3, say: "My eyes are not what they were, and they were never much. Would you net three bugs for me? Any at all. Tell me the colours, slowly.", thanks: "Three! And you remembered the colours. I shall write them up tonight with a very sharp pencil." },
      { id: 'lampfolk', kind: 'find', ids: ['lantern_moth', 'mitten_moth', 'snowflake_moth', 'frostlace_wing', 'glimmer_firefly'], say: "There are small people who come to the lanterns after dark. Moths, mostly, and fireflies in the warm months. I should dearly like to meet one properly. Could you bring one from the lamps?", thanks: "Oh. Oh, look at the dust on those wings. I shall hold my breath. There. Off you go, my dear, back to your lamp." },
      { id: 'beetle', kind: 'find', ids: ['acorn_beetle', 'lichen_weevil', 'log_cabin_roly', 'mossy_longhorn', 'frostback_beetle', 'nightcap_beetle'], say: "A beetle, if you would. From a tree trunk, a sunny stone or under a log. They are the island's quiet gentry and nobody ever asks after them.", thanks: "How do you do, sir. Six legs, a fine waistcoat, perfect manners. Thank you. I'll see him home." }],
    sells: [W('acc', 'v_bugjar'), D('f_v_mothlamp')], gifts: [W('hat', 'v_lamphelm'), D('w_v_beetles'), W('acc', 'v_luna')],
    story: [
      "I was a tunnelling mole by trade. Drains, cellars, one railway. Then one night I came up for air beside a lamp and there was a moth on it the size of my paw, and that was that for drains.",
      "I can't see them well, you understand. I see a blur with intentions. So I learned them by sound. A beetle walks like someone tapping a pencil. A moth is a very small umbrella being shaken out.",
      "The case of beetles is all models. I make them from wax and paint them from what people tell me. I could never pin a real one. They have appointments.",
      "My late wife Dorrit did the looking for both of us. She would say: green, Barty, like a bottle held up to a window. I still collect that way. I ask someone kind what they see, and I write it down in her words.",
      "Once in my life a luna moth sat on my lamp helmet for a whole hour. Pale green, Dorrit said, like the inside of a pea pod, with two long tails. I had these wings made from her telling of it. I can't see them properly myself. But you can, and you tell me colours the way she did. Wear them near a lamp, would you, and tell me what comes."],
    lines: { hello: ["Ah. Is somebody there? Do forgive me. Barty Moss. Beetles and moths, chiefly. I'm told this is a very good island for both.", "Is that you? I know the footsteps. Good evening, or whatever it is. I lose track up here in the bright.", "My friend with the good eyes! Come and tell me what's on this lantern, I can only hear it."],
      idle: ["There is something walking on that leaf. Twelve steps, pause. Twelve steps, pause. A thinker.", "I do apologise if I addressed a lamp post earlier. It was very patient about it.", "Daylight is a great deal of fuss, isn't it.", "I have written forty pages on the island's ants and not one of them has written back."],
      bye: ["I must find the ferry. If I'm addressing a bollard, kindly turn me round.", "Goodbye, my dear. Mind where you put your feet. Somebody lives there."],
      weather: { night: "Now it begins. Stand by a lantern and keep still. They come to the patient.", rain: "Rain. The snails will be out promenading. I do admire a creature that carries its own roof.", sunny: "Rather bright. I shall stand in my own shadow, if I can find it.", evening: "Dusk. Listen. That's wings. That's quite a lot of wings." },
      place: { greatTree: "This tree has more tenants than the Driftwood Inn, and better behaved.", court: "So many lanterns in one court. For a moth this must be the theatre district." } } });

  R.push({ id: 'coralie', name: 'Coralie', animal: 'sandpiper', kind: 'regular', about: 'A beachcomber who walks every tideline at a trot and has never once come back with empty pockets.',
    look: { body: '#c8b090', belly: '#fbf6ea', accent: '#5ab8a0', hat: 'sun', extra: 'bag', scale: .92 }, speciality: 'shells and sea glass',
    when: { every: [14, 21] }, stay: 2, haunts: ['longStrand', 'westPoint', 'marshShore', 'northShore', 'harbour'],
    asks: [
      { id: 'glass', kind: 'find', ids: ['seafoam_glass', 'stormblue_glass'], say: "Sea glass! Somebody's broken bottle, and the sea spent fifty years saying sorry. I need one more piece for something I'm making. Green or blue, I'm not fussy.", thanks: "Feel how soft the edges are. Fifty years, at least. This goes right in the middle." },
      { id: 'tideline', kind: 'count', what: 'finds', findKind: 'shell', n: 4, say: "Walk a tideline for me. Any beach. Pick up four things the sea left, shells or glass or feathers, and notice where each one was lying. That's the part people skip.", thanks: "Four, and you noticed! High-water mark for the light ones, low for the heavy. You're a comber now. There's no cure." },
      { id: 'better', kind: 'find', findKind: 'shell', rarity: 2, say: "Something a bit out of the ordinary off the sand, please. Uncommon or better. A knot of driftwood counts, I'm very fond of a good knot.", thanks: "Oh, that's a keeper. That one didn't wash up, it arrived." }],
    sells: [W('acc', 'v_netbag'), D('f_v_glassjars')], gifts: [W('hat', 'v_shellcrown'), D('w_v_shellmirror'), D('f_v_glasstree')],
    story: [
      "I walk twelve miles of beach a day, at a trot. Walking pace, you only see what's there. At a trot you see what's different.",
      "First thing I ever found was a blue bead, on a grey beach, on a grey day. I was no bigger than a teacup. I thought the sea had made it for me specially. I'm still not certain it didn't.",
      "I don't keep the best things. I leave them on windowsills. A harbour master, a schoolroom, a lighthouse keeper who waved. I like to think of people wondering.",
      "I'll tell you what I'm really looking for. The other half of a cup. White, with one blue swallow on it. I found my half thirty years ago, on a beach my grandmother sailed from. I check every tideline. It's daft. It's also twelve miles a day of having a reason.",
      "The tree is every piece of glass I ever found and couldn't give away. One from each coast. Hung up so the light gets a second go at them. I haven't a windowsill of my own, you see, I'm always walking. You have. Put it where the morning comes in."],
    lines: { hello: ["Mind your feet! No, it's fine, it's a pebble. Coralie. I do beaches. All of them, eventually.", "Hello, hello! Tide's just turned, you're in time. Walk with me, I don't stop.", "My fellow comber! Empty your pockets, let's see what the sea gave you."],
      idle: ["Sand in my bag, sand in my tea, sand in my bed at the Inn. Rosalind has stopped asking.", "Every shell is somebody's old house. I try to knock.", "See that line of weed? That's the sea's handwriting. Today it says: not much, dear, sorry.", "I counted the gulls. Then they moved. I'll start again."],
      bye: ["There's a beach across the water that hasn't been looked at since Tuesday. I must go.", "Keep your eyes down and your chin up. Bye for now!"],
      weather: { rain: "Rain's good. Rain turns things over. Tomorrow's tideline will be a treat.", storm: "Oh, a storm! The sea's clearing out its cupboards. We'll be rich by morning, in a small way.", sunny: "Bright day. Sea glass shows best when it's wet, mind. Walk the edge.", morning: "Morning tide. Everything on the sand is new and nobody's looked at it yet but us." },
      place: { longStrand: "Long Strand. A mile of maybe. I love a long beach.", westPoint: "Windy end. The heavy shells fetch up here, the sea can't be bothered to carry them further." } } });

  R.push({ id: 'mina', name: 'Mina', animal: 'seal', kind: 'regular', about: 'A cheerful harbour seal who keeps a notebook of every small creature she has ever met at the water\u2019s edge.',
    look: { body: '#8a94a0', belly: '#d8dce0', accent: '#e8604c', hat: 'sou', hatCol: '#f2c230', extra: 'satchel', scale: 1.05 }, speciality: 'sea creatures',
    when: { every: [15, 23] }, stay: 2, haunts: ['westPoint', 'harbour', 'lookoutCave', 'aqua', 'longStrand'],
    asks: [
      { id: 'anyone', kind: 'find', findKind: 'creature', say: "I've a notebook with a page for everyone I meet at the water's edge. Bring me somebody! A starfish, a shrimp, a snail, anyone with too many legs or none.", thanks: "Hello, you! Hold still. There, you're drawn. Page two hundred and six. Back in the water with you." },
      { id: 'three', kind: 'count', what: 'finds', findKind: 'creature', n: 3, say: "Go and say hello to three sea creatures for me. Tide pools, rock pools, crab pots, the banks, wherever they are. I only want to know they're well.", thanks: "All three well? Good. I worry. They never write." },
      { id: 'crab', kind: 'find', ids: ['tiptoe_hermit', 'stowaway_hermit', 'button_crab', 'kelpcloak_crab', 'harbour_mitt_crab'], say: "I'm short of crabs this trip. A hermit or a proper sideways one, I don't mind. They always look so busy, and I like to ask what about.", thanks: "Look at him go. Somewhere to be, no idea where. I do know the feeling." }],
    sells: [W('hat', 'v_urchin'), D('f_v_rockpool')], gifts: [W('acc', 'v_crabpack'), D('f_v_crabpots'), W('hat', 'v_octo')],
    story: [
      "I was a harbour seal, the lazy sort. Rock, sun, fish, rock. Then one day a hermit crab walked the whole length of me to get to a better shell, and I thought: well, somebody's got plans.",
      "So I started watching the small ones. You'd be amazed what goes on in a puddle. Arguments, weddings, house moves. A rock pool at low tide is a village with the roof off.",
      "I'm not a scientist. I don't know the long names. I know that the anemone by the cave steps doesn't like Thursdays, and I'd rather know that.",
      "There was an octopus under the old pier, where I grew up. Clever as a locksmith. She used to rearrange my pebbles at night so I'd notice. I think it was a joke. I think we were friends. One spring she just wasn't there. They don't get long, octopuses. Nobody tells you that.",
      "I had the hat made the way she used to sit, up high, arms everywhere, watching. Silly thing. I can't wear it myself, it makes me cry and then I get salt in my whiskers. But it ought to be out in the world being looked at. She'd like the attention. Wear it somewhere busy."],
    lines: { hello: ["Oh, hello! Don't mind the flippers. I'm Mina, I'm here about your rock pools. Not officially.", "It's you! Come and look, there's a shrimp doing something I've never seen. Quick, before it finishes.", "My favourite two-legs! Sit down by the water. Everyone's been asking after you. Well, I have."],
      idle: ["That limpet has moved a whole inch since I got here. Don't tell me they're dull.", "I clapped at a crab earlier. Force of habit. It bowed, I'm sure it did.", "Low tide's the best show in town and the tickets are free.", "I can hold my breath for twenty minutes. It's a terrible party trick. People leave."],
      bye: ["Ferry's in. Say goodbye to the pool by the steps for me, the big one. It knows.", "Off I flop. Keep an eye on the small ones for me!"],
      weather: { rain: "Lovely and wet! Now you all know how the rest of us feel.", storm: "Rough tonight. There'll be seaweed thrown up everywhere by morning, and all sorts sheltering under it. Lift it gently.", morning: "Morning tide's out. Roof's off the village. Come and be nosy with me.", night: "At night some of them glow, down at the edge. Like the sea's left a light on for somebody." },
      place: { aqua: "Your aquarium's kind. I checked. I asked a prawn and it had no complaints.", lookoutCave: "You can see the cave pool from here when the tide's low. Whole other village in there." } } });

  R.push({ id: 'grigg', name: 'Grigg', animal: 'walrus', kind: 'regular', about: 'A vast, gentle keeper of fishing records who measures everything twice and has never told a fib about a fish.',
    look: { body: '#a87858', belly: '#d8b898', accent: '#3f6fb0', hat: 'bowler', hatCol: '#3a3a4a', extra: 'waistcoat', scale: 1.25 }, speciality: 'big fish and records',
    when: { every: [16, 26] }, stay: 2, haunts: ['harbour', 'pierEnd', 'museum', 'board', 'inn'],
    asks: [
      { id: 'sixty', kind: 'fish', minCm: 60, say: "Good day. I keep the Book. I should like to enter one fish from this island at sixty centimetres or over. Any water. I shall measure it myself, you understand. Nose to fork.", thanks: "Hold the tail. Sixty... and a bit. In it goes, in ink. Your name beside it. Well fished." },
      { id: 'forty3', kind: 'count', what: 'fish', n: 3, minCm: 40, say: "One big fish is luck. Three is a fisher. Land three of forty centimetres or more, from now on, and I shall take your word for the lengths. I do not say that to everybody.", thanks: "Three. I believe every centimetre. That is the highest thing I know how to say." },
      { id: 'ninety', kind: 'fish', minCm: 90, say: "Now then. The long page. Ninety centimetres. Pike will do it, an eel, something out of the deep water or the open sea. There is no hurry. The Book has waited longer for less.", thanks: "Steady. Steady. Ninety... ninety-something. I shall need the long tape. Oh, I have not needed the long tape in years." }],
    sells: [W('acc', 'v_tape'), D('f_v_scales')], gifts: [W('hat', 'v_bowler'), D('w_v_records'), D('w_v_giant')],
    story: [
      "I keep the Book of Fair Catches. Every harbour between here and the ice sends me its best fish, and I go and look at each one. I have never yet entered a fish I did not see.",
      "My father kept the Book before me. He taught me the three questions. How long? How do you know? And who else was there? You would be surprised how many records stop at the second.",
      "People think I am against tall stories. I love a tall story. I keep a second book for those, in pencil, and it is much the thicker.",
      "The biggest fish I ever saw, I did not catch and could not measure. It came up beside my skiff in the fog, one eye the size of a saucer, looked me over and went down again. So I know what the Book cannot hold. I think about that eye most days.",
      "The mount is the second biggest. A pike from a northern lake, landed by a girl of nine with her grandfather's rod, three witnesses and a dog. It has hung in my hall for thirty years as the standard. But I am told you fish with family too. Hang it where they will see it, and beat it. I will come and measure."],
    lines: { hello: ["Good day. Grigg. Keeper of the Book of Fair Catches. I am told there are fish here worth the ink.", "Ah. The angler. I have my tape. Have you anything for it?", "My dear friend. Sit. No fish today, no tape. Tell me how the family is fishing."],
      idle: ["A centimetre is a centimetre. It is the one thing in fishing that is not a matter of opinion.", "I measured the pier this morning. It is shorter than the sign says. I shall not mention it.", "The trouble with being this size is that nobody believes you about anything smaller.", "Hm? I was thinking about an eye."],
      bye: ["The ferry. I shall take the stairs slowly. Fish honestly.", "Until the next entry. Mind you measure from the nose."],
      weather: { fog: "Fog. I saw the largest fish of my life in fog. I am not superstitious. I am, however, watching the water.", rain: "Rain does not shrink a fish, whatever they tell you at the weigh-in.", sunny: "A clear day. A fish casts an honest shadow in this. Look for the long ones.", evening: "The big ones feed late. It is not cunning. They are simply never in a hurry." },
      place: { museum: "A proper museum. The labels give lengths. I checked two of them. Correct.", board: "I read the family records on this board every visit. They move. That is how you know a place is alive." } } });

  R.push({ id: 'aurelio', name: 'Aurelio', animal: 'magpie', kind: 'regular', about: 'A dapper magpie who has chased golden fish across every sea and will tell you, at length, about the three he almost had.',
    look: { body: '#2a2a34', belly: '#f6f4ee', accent: '#f0c040', hat: 'top', hatCol: '#3a2a4a', extra: 'monocle', scale: .98 }, speciality: 'golden fish',
    when: { every: [16, 25] }, stay: 1, haunts: ['harbour', 'pierEnd', 'bank', 'riverbank', 'inn'],
    asks: [
      { id: 'goldname', kind: 'fish', ids: ['button_goldie', 'tidecoin_bream', 'saltgrass_coinfish', 'brasslamp_dory'], say: "I cannot ask you for a golden fish. One does not ask for lightning. But bring me a fish with a little gold in its name, a goldie, a coin, a brass lamp, and I shall hold it up to the sun and pretend.", thanks: "Ah. In this light, at this angle, if I close one eye... no. But very nearly. Thank you. Very nearly is my whole career." },
      { id: 'rare2', kind: 'count', what: 'fish', n: 2, rarity: 3, say: "Gold comes to those already catching well. It is a fact, I have a chart. Land two fish that are rare or better, and you will be the sort of person a golden one notices.", thanks: "Two rare ones. You see? The water knows your name now. Keep your net handy and your manners perfect." },
      { id: 'shiny', kind: 'find', ids: ['sand_penny', 'moon_scallop', 'speckled_cowrie', 'tarnished_sea_penny', 'moondrop_pearl', 'stardust_shard'], say: "I am, I confess, a magpie. Something that shines, please. A sand penny, a scallop with a bit of lustre, a pearl if the island is feeling generous. For the collection.", thanks: "Oh, that will do. That will do very nicely. Excuse me while I turn it over for an hour." }],
    sells: [W('acc', 'v_monocle'), D('f_v_mirror')], gifts: [W('hat', 'v_fez'), D('f_v_hoard'), W('body', 'v_goldscale')],
    story: [
      "Aurelio, of the Gilded Line. I have pursued the golden fish in nineteen seas. I have seen four. I have landed, to date, none. I say to date.",
      "The first was a minnow. A gold minnow, in a ditch, when I was a fledgling. It looked at me as if I were late. I have been trying to be on time ever since.",
      "People assume I want to keep one. Nonsense. I want to hold one for the count of three and put it back. One. Two. Three. That is all. That is the whole ambition of a rather expensive life.",
      "I will tell you what I do not tell the others. The third one took my fly, and I had it at the net, and I looked away. A child on the bank had shouted that she had caught her first fish, and I looked. When I looked back the line was slack. I have never once been sorry. Do not repeat that. I have a reputation for obsession to maintain.",
      "I had a suit made, scale by scale, for the day I finally held one, so the fish would not feel underdressed. I am told that on this island they come to people who are busy being happy rather than people who are busy looking. That is not me, my dear. It may well be you. Wear it. When one comes, count to three for me."],
    lines: { hello: ["Aurelio, of the Gilded Line. You have heard of me. No? How refreshing. I am here about your golden fish.", "My dear angler. Any glitter since I was last here? Tell me everything. Leave nothing out. Embellish.", "There is my lucky charm! I saw a glint off the pier this morning and thought of you at once."],
      idle: ["That flash was a gull's eye. One learns the difference. It takes thirty years and it is not worth it.", "I do not own this hat. It owns me. We have an understanding.", "Evening sun, clear sky. That is when they show. Write it on your hand.", "I polish my monocle so the fish can see I am serious."],
      bye: ["The ferry, alas. If one shows while I am gone, do not tell me. No. Do. No. Do.", "Until next time. Keep one eye on the water and the other also on the water."],
      weather: { sunny: "Sun on the water. On an evening like this the gold ones rise. I can hardly stand still.", evening: "The golden hour, they call it. I call it office hours.", cloudy: "Grey. A golden fish in grey water looks like a dropped coin. Harder to see, easier to believe.", rain: "Rain spots the surface so. Every ring looks like a promise. It is exhausting." },
      place: { bank: "I keep nothing in banks. Banks are where shiny things go to be invisible.", pierEnd: "From the end of a pier one can see a glint at two hundred yards. One can also see two hundred yards of water with no glint in it." } } });

  R.push({ id: 'vesper', name: 'Vesper', animal: 'bat', kind: 'regular', about: 'A quiet, kind bat who fishes by moonlight and thinks the best part of any day is after it.',
    look: { body: '#5a4a6a', belly: '#8a7a9a', accent: '#c8a8ff', hat: 'star', hatCol: '#2a3566', extra: 'lantern', scale: .95 }, speciality: 'night fishing and things that glow',
    when: { every: [15, 24] }, stay: 2, haunts: ['pierEnd', 'gullsRest', 'lake', 'court', 'northShore'],
    asks: [
      { id: 'glowers', kind: 'find', ids: ['moonbead_snail', 'nightlight_jelly', 'hushabye_jelly'], say: "After dark, down where the sea meets the sand, some small things carry their own light. A moonbead snail, most nights. A jelly, some seasons. Would you bring me one? I like to say goodnight to them.", thanks: "There. Do you see it pulse? That's breathing. Goodnight, small one. Back you go." },
      { id: 'nightwings', kind: 'find', ids: ['lantern_moth', 'thimble_spinner', 'glimmer_firefly', 'fiddle_cricket', 'hearth_cricket', 'mitten_moth'], say: "The night has its own little orchestra. A moth at a lantern, a spinner on a trunk, a cricket somewhere in the grass. Could you find me one of the players, after sundown?", thanks: "Listen. No, it's stopped, it's shy. It will start again when it thinks we've gone. They always do." },
      { id: 'nightfish', kind: 'fish', ids: ['nightjar_gudgeon', 'owl_eyed_burbot', 'nightcap_cardinal', 'muddle_cat', 'midnight_hatchet', 'nightwatch_catfish'], say: "Some fish only keep night hours. A nightjar gudgeon in the river, an owl-eyed burbot up at the lake, a muddle cat in the pond. Stay up late for me, just once, and bring me one.", thanks: "You stayed up. I can tell, you've got the look. It's a good look. The night suits you." }],
    sells: [W('hat', 'v_mooncap'), D('f_v_nightlamp')], gifts: [W('acc', 'v_batcape'), D('w_v_moons'), D('f_v_moonpool')],
    story: [
      "I work nights. Always have. Somebody has to be awake to see what the day people miss, and I don't mind it being me.",
      "I used to be a lamplighter in a city with nine hundred lamps. I lit every one of them and never saw the place by daylight. People would say good morning to me on their way home and I'd say good evening, and we were both right.",
      "Then they put in lamps that light themselves. So I took a rod and went to find out what the dark was like without any lamps in it at all. It's not empty. It's the fullest thing I know.",
      "You'll have noticed I'm not much of a talker. In the city nobody talked to the lamplighter. You get out of the way of it. I'm glad you keep trying. I do talk more each time, I think. I've been counting the words.",
      "There's a pool I found once, on a moor, perfectly round, that held the moon so still you could have picked it up. I sat by it till morning and felt, for the first time, like I was exactly where I should be. I couldn't bring you the moor. I made you the pool. Put it somewhere quiet. Sit by it when the day's been too loud."],
    lines: { hello: ["Oh. Hello. I didn't think anyone was up. I'm Vesper. I fish at night, mostly. You're welcome to the quiet.", "You came back. Good. I saved you the good spot. It's this one.", "There you are. I was hoping. Sit down, the moon's nearly up and it's better with two."],
      idle: ["That splash was a big one. They're braver in the dark. So am I.", "I counted eleven lamps on the pier. Old habit.", "Do you hear that? Nothing. Isn't it lovely.", "I'm asleep most of the day. If you find me at the Inn, I'm not being rude."],
      bye: ["I'll be gone before it's light. Goodnight. I mean it kindly.", "The ferry leaves at a dreadful bright hour. Think of me blinking."],
      weather: { night: "This is my time. Look how much there is to see when there's less light to see it by.", fog: "Fog at night. The lamps all wear halos. I used to think I'd made them do that.", day: "It's very bright. I'm sorry, I'm squinting, it isn't you.", evening: "Dusk. The day's putting its coat on to leave. I always feel like I'm arriving." },
      place: { gullsRest: "You can see every light on the island from up here. I've been naming them.", court: "Lantern Court. Somebody lights all of these. I'd like to shake their hand." } } });

  R.push({ id: 'hamish', name: 'Hamish', animal: 'mountain goat', kind: 'regular', about: 'A cheerful old hill walker who has never met a slope he would not rather be at the top of.',
    look: { body: '#e8e0d0', belly: '#f8f4ea', accent: '#4a8a5a', hat: 'tam', hatCol: '#4a8a5a', extra: 'staff', scale: 1.05 }, speciality: 'the highlands',
    when: { every: [14, 22] }, stay: 2, haunts: ['summit', 'gullsRest', 'lake', 'hotSpring', 'teaHut'],
    asks: [
      { id: 'high3', kind: 'count', what: 'fish', n: 3, water: ['lake', 'cliff'], say: "Ye canna call it fishing till ye've carried the rod uphill first. Three fish from the high water for me: Mountain Lake or the clifftop river. I'll have the kettle on.", thanks: "Three from the tops! And ye've colour in your cheeks. That's the hill, that is. It gives ye something back." },
      { id: 'highbest', kind: 'fish', water: ['lake', 'cliff'], rarity: 2, say: "There's better fish up there than folk down here will believe. Bring me one from the lake or the clifftop that's uncommon or better, and I'll show it to the harbour lot myself.", thanks: "Would ye look at that. Cold water makes a clean fish. I'll walk it down the hill like a prize marrow." },
      { id: 'summitpic', kind: 'photo', say: "My sister says I've made this island up. Take my photograph, would ye, standing close, with a bit of the place behind me. Somewhere high if ye can catch me there, but I'll no be fussy.", thanks: "Grand. That'll go on her mantelpiece whether she likes it or no." }],
    sells: [W('hat', 'v_tam'), W('acc', 'v_staff')], gifts: [D('f_v_cairn'), D('f_v_campstove'), W('body', 'v_plaid')],
    story: [
      "I've been up every hill I've ever seen. It's no an ambition, it's more of an itch. If there's a top, I want to be standing on it, having a biscuit.",
      "I was the youngest of nine. Ye couldna hear yourself think in our house. First time I climbed above the noise I was six, and I sat on a rock, and it was so quiet I laughed out loud. Then that was noise too, so I stopped.",
      "I put a stone on every cairn I pass. Ye're meant to. It's how the hill knows ye were grateful.",
      "I'll be honest with ye, the knees are going. The doctor says no more big ones. So I've started doing small hills very thoroughly. Yours is a small hill. I've been up it four ways now and I'm no finished. It turns out I didna need them to be high. I just needed them to have a top.",
      "This was my grandfather's plaid, and his before. It's been on more summits than I have. I've no bairns to hand it to, and my sister's lot are all for the city. I'd as soon it went to somebody who'll take it up a hill and sit in it. Promise me the biscuit, mind. It's no a summit without the biscuit."],
    lines: { hello: ["Aye, hello! Hamish. Which way's up? Never mind, I can see it. I'll be back down for my tea.", "There ye are! I've been up and down twice since breakfast. Ye've a grand wee hill here.", "My climbing partner! Come on, I've found a fifth way up and it's a beauty."],
      idle: ["Ye can see the weather coming from up top. Down here it just happens to ye.", "I've a biscuit in every pocket. It's no greed, it's planning.", "That's no a mountain, strictly. But I'd never say so to its face.", "My knees are singing. It's no a happy song but it's got a tune."],
      bye: ["Ferry's away soon. I'll take the long road to the dock, there's a wee rise on it.", "Cheerio! Put a stone on the cairn for me."],
      weather: { fog: "Mist on the tops. Ye walk into it and the whole world's the size of a kitchen. I love it.", snow: "Snow! Now it's a proper hill. Mind your footing and bring the flask.", sunny: "Clear as a bell. Ye'll see the far isle from the summit on a day like this.", storm: "No a day for the tops. Even I've the sense. Just about." },
      place: { summit: "The top! Biscuit? I always bring two.", hotSpring: "A hot spring at the end of a climb. If I'd known hills could do that I'd have started sooner.", lake: "A lake this high has no business being this bonny." } } });

  R.push({ id: 'clementine', name: 'Clementine', animal: 'red panda', kind: 'regular', about: 'A travelling photographer who believes every place has one perfect picture in it and is in no hurry to find it.',
    look: { body: '#c8603a', belly: '#3a2a22', accent: '#f6f0e0', hat: 'beret', hatCol: '#3f6fb0', extra: 'camera', scale: 1 }, speciality: 'photographs',
    when: { every: [14, 23] }, stay: 2, haunts: ['gullsRest', 'point', 'green', 'plaza', 'longStrand', 'summit'],
    asks: [
      { id: 'me', kind: 'photo', say: "I'm in none of my own pictures. Twenty years, not one. Would you take my photograph? Stand close. Don't tell me when.", thanks: "Oh. Is that what I look like when I'm looking? Thank you. I'll keep it in the lid of my case." },
      { id: 'still', kind: 'find', ids: ['driftwood_knot', 'gull_feather', 'rosy_coral_twig', 'candystripe_cone', 'sunrise_conch', 'speckled_cowrie', 'twirl_whelk'], say: "I'm setting up a still life. I've a cloth and good window light, and nothing to put on the cloth. Something off the beach with a shape to it? Driftwood, a feather, a shell with a twist.", thanks: "Look how the light goes round it. I could photograph this for a week. I probably will." },
      { id: 'colour', kind: 'find', ids: ['buttercup_flutter', 'marmalade_wing', 'plum_petalwing', 'dotty_ladybird', 'acorn_beetle', 'lichen_weevil', 'snowberry_ladybird', 'ripple_skater'], say: "I need a small sitter. A butterfly, a ladybird, a beetle with a good shine. One portrait, then it's free to go. I pay in sugar water.", thanks: "Hold that pose. Lovely. And... done. Off you fly, you were wonderful." }],
    sells: [W('acc', 'v_camera'), D('f_v_tripodcam')], gifts: [D('w_v_snapshots'), D('f_v_backdrop'), D('f_v_projector')],
    story: [
      "I take one picture a day. Just one. If you only get one, you look properly first. Most days I'm still looking at supper time.",
      "I started in a seaside studio, the sort with a painted backdrop and a stuffed gull. Families in their best coats, holding their breath. I loved them all. They only wanted to be seen kindly for a moment.",
      "The studio closed when cameras got small. I kept the backdrop and went travelling, to find the places it had been pretending to be.",
      "I should tell you why only one a day. My father was in a hurry his whole life and I have nine thousand photographs of the back of his head. One good slow picture of his face, I'd trade the lot. So. One a day. And I look properly.",
      "This lantern throws a picture on the wall, the old way, with a lamp. I've carried it since the studio. The slide inside is the first thing I ever shot that I was proud of: one fish, in a bucket, in good light. It ought to be showing somewhere people sit down in the evening. Pull the curtains first."],
    lines: { hello: ["Don't move. No, do, it's gone now. Hello. Clementine. I take photographs, slowly.", "You! Stand there. No, I'm not taking it, I'm just looking. Hello again.", "My favourite subject. You've caught the sun since last time. Hold still and tell me everything."],
      idle: ["The light's doing something over there. It'll stop the moment I get the camera out. It always knows.", "I haven't taken today's yet. I'm saving it.", "Everyone asks if I get bored waiting. I'm not waiting. I'm looking.", "You've a very photographable island. Don't let it go to its head."],
      bye: ["I took today's picture. I won't say what of. Until next time.", "The ferry at this hour, with that light on it. Oh, I've used today's. Bother."],
      weather: { fog: "Fog. Everything's its own outline. I could shoot all day and I'm only allowed one.", evening: "Golden light. Long shadows. Every amateur's favourite hour and every professional's too, we just don't admit it.", rain: "Rain puts a shine on everything. Look at the cobbles. Look at them!", morning: "Morning light is honest. Evening light flatters. I like both, on different people." },
      place: { gullsRest: "The whole island in one frame from up here. Too easy. I shan't.", point: "A lighthouse. I have forty photographs of lighthouses and I'm about to have forty-one." } } });

  R.push({ id: 'ferdinand', name: 'Ferdinand', animal: 'ferret', kind: 'regular', about: 'A map-maker with ink on his paws who is quite sure there is treasure here and only slightly sure where.',
    look: { body: '#d8c8a8', belly: '#f6eedc', accent: '#c8443a', hat: 'feather', hatCol: '#3a4a6a', extra: 'map', scale: .95 }, speciality: 'maps and buried treasure',
    when: { every: [15, 25] }, stay: 2, haunts: ['lookoutCave', 'northCape', 'westPoint', 'standingStone', 'harbour', 'hall'],
    asks: [
      { id: 'dug', kind: 'find', ids: ['wanderers_compass', 'barnacle_key', 'tarnished_sea_penny', 'captains_spyglass', 'bottled_schooner', 'moondrop_pearl', 'tiny_tide_crown', 'golden_fish_idol', 'driftwood_knot'], say: "Every map needs proof. Bring me something that was buried: a key, a coin, a compass. Bottles wash up with maps in them, you know. Failing that, a good knot of driftwood. Half my charts began with what was lying beside one.", thanks: "Aha! Feel the weight of that. That has been somewhere. I shall mark the spot. Roughly. In pencil." },
      { id: 'survey', kind: 'count', what: 'finds', n: 5, say: "I am surveying your shores and I have only four legs. Walk them for me. Five finds of any sort, from anywhere, and tell me where each turned up. A map is only a list of where things were.", thanks: "Five fixes! North, west, by the bridge... yes. Yes, that changes the coastline rather. I shall need more paper." },
      { id: 'farwater', kind: 'fish', water: ['cave', 'mouth'], say: "There are two places on this island my map still calls 'here be fish, probably'. The Sea Cave and the river mouth. Bring me a fish from either and I can cross out 'probably'.", thanks: "Splendid. 'Here be fish, certainly.' That is the most satisfying word in cartography." }],
    sells: [W('hat', 'v_tricorn'), D('f_v_charttable')], gifts: [W('acc', 'v_maptube'), D('w_v_treasuremap'), D('f_v_hoardchest')],
    story: [
      "Ferdinand Quillfoot, cartographer. I draw places as they are, and then I add one small sea serpent, because a map with no serpent is only a diagram.",
      "My family were all pirates. Dreadful ones. Seasick, the lot, and too polite to board anybody. What we were good at was the maps afterwards. So I kept the maps and dropped the piracy.",
      "I have found treasure nine times. Eight of them it was somebody's lunch tin. I have a very fine collection of lunch tins.",
      "My grandmother buried the family chest and drew the map from memory forty years later. From memory! There is a tree on it that fell down in a storm before I was born. I have been looking for a place that no longer matches its own map my whole life. It is not a bad way to see the world, as it turns out.",
      "I found it, you know. Last spring. Under a rock that was not on the map, on a beach that was. Grandmother's chest. I sat on the sand and laughed till the tide came in. The trouble is, I only ever wanted the looking. So the looking I am keeping. The chest is yours. Do not bury it. That is how all this starts."],
    lines: { hello: ["Do not step there! No, it is fine, I have measured it. Ferdinand Quillfoot, cartographer. Your island is not on my map. Yet.", "Ah, my surveyor's mate! Hold this end of the string. No, I have not got the string out yet. Hello.", "The very person! I have redrawn your east coast and I need someone honest to tell me it is wrong."],
      idle: ["North is that way. Or it was this morning.", "Ink on my whiskers again? It is always ink on my whiskers.", "X never marks the spot. X marks roughly the area. People are so disappointed.", "I have paced this beach twice and got two different answers. One of us is wrong and I suspect the beach."],
      bye: ["The ferry is at the dock. I know precisely where that is. I drew it.", "Until next time. If you move anything large, do write and tell me."],
      weather: { fog: "Fog. The whole island has been rubbed out. I rather like it. A fresh sheet.", storm: "A storm rearranges a coast overnight. I shall have to do the south shore again. I am thrilled.", sunny: "Good clear sighting weather. You can take a bearing on a gull.", rain: "Rain makes the ink run. All my best coastlines happened that way." },
      place: { lookoutCave: "From here one can see where the cave ought to be. That is nearly as good as a map.", standingStone: "Somebody stood this stone up on purpose. Nobody stands a stone up for nothing. I have dug. Do not tell the Mayor." } } });

  R.push({ id: 'meredith', name: 'Meredith', animal: 'sheep', kind: 'regular', about: 'A weather-watcher who can feel rain coming in her fleece a full day early and is modest about being right every time.',
    look: { body: '#f4f0e6', belly: '#fbf8f0', accent: '#5a8fc8', hat: 'rain', hatCol: '#f2c230', extra: 'umbrella', scale: 1.02 }, speciality: 'the weather',
    when: { every: [14, 22] }, stay: 2, haunts: ['gullsRest', 'summit', 'northCape', 'board', 'teaHut', 'green'],
    asks: [
      { id: 'weatherfish', kind: 'fish', ids: ['greysky_ribbonfin', 'woolcloud_barb', 'cloudbank_moonfin', 'overcast_trunklet', 'bluefin_dash', 'brightwater_orfe', 'raincloud_trout', 'raincoat_scuttler', 'squall_dogfish', 'rumblebelly_bass', 'spatterdash_bream', 'hushwater_eel', 'mistveil_ribbon', 'snowlamp_trunkfish', 'snowprint_trout'], say: "Some fish only come out in their own weather, love. Grey-sky fish, bright-water fish, rain fish. Whatever the sky is doing while I'm here, catch me one that came out for it. I keep them in my log beside the barometer reading.", thanks: "There now. That one's a walking weather report. I'll note it down: fish agrees with fleece." },
      { id: 'four', kind: 'count', what: 'fish', n: 4, say: "Catch four fish, any fish, and each time look up first and tell yourself what the sky's doing. That's all. You'll be forecasting by the fourth, you see if you're not.", thanks: "And what did the sky do? Did it now. You're a natural. I shall have competition." },
      { id: 'blownin', kind: 'find', ids: ['gull_feather', 'sand_penny', 'seafoam_glass', 'driftwood_knot', 'stormblue_glass', 'twirl_whelk'], say: "The wind and the tide deliver, if you know to look. A feather, a bit of glass, a sand penny. Bring me something that blew in or washed up, and I'll tell you which wind sent it.", thanks: "South-westerly, two days back, I'd say. See how it's worn on the one side? The weather signs everything it sends." }],
    sells: [W('acc', 'v_windsock'), D('f_v_vane')], gifts: [W('body', 'v_fleece'), D('w_v_barometer'), W('hat', 'v_cloud')],
    story: [
      "I can feel rain in my fleece a day ahead. It goes heavy, just here. The barometer's only for show, love. And for second opinions.",
      "Forty years I did the forecast for a fishing harbour. Chalked it on a board at five every morning. Boats went out or stayed in on my say-so. You learn to be careful with your chalk.",
      "I was wrong once. Just the once. Said fair, and it blew. Everybody came home. But I stood on that quay counting sails till dark, and I have never said 'fair' lightly since.",
      "They've a machine does it now. Very clever. It doesn't stand on the quay, mind. That's the bit I can't get past. If you're going to tell folk the sky is safe, you ought to be there when they come back in.",
      "This little cloud has followed me about since I retired. I think it's lonely for the job. It only rains on itself, bless it, it's very considerate. I'm too old to be walking round under weather. But you're out in all sorts, aren't you, fishing. You might be glad of a cloud that's on your side."],
    lines: { hello: ["Hello, love. Meredith. Don't mind me, I'm only looking at your sky. It's a good one. Bit of everything.", "There you are. I said to myself, fair by noon and that angler by half past. Right on both.", "Come here and let me look at you. Aye. Settled, with sunny spells. Good."],
      idle: ["Feel that? No? Wind's backed round. Something's on its way.", "A red sky at night is only a red sky at night. But I wouldn't hang washing.", "My fleece has gone heavy on the left. That's tomorrow sorted.", "I do like your notice board. Somebody writes the weather on it. They're nearly always right."],
      bye: ["Ferry'll have a smooth crossing. I've checked. Ta-ra, love.", "I'll be off. Take a coat tomorrow. Don't ask, just take one."],
      weather: { rain: "I told them. Yesterday. 'Rain by morning,' I said. Nobody listens to a sheep.", sunny: "Lovely. Make the most of it, love, it's not stopping.", storm: "Now then. This is a proper one. Stay off the pier and count between the flash and the bang.", fog: "Sea fret. It'll lift by the afternoon. Probably. I only say probably in fog.", snow: "Snow! You can hear it, you know. It's the one weather that makes everything quieter.", cloudy: "Grey, but it's a high grey. Nothing in it. You can leave the coat." },
      place: { gullsRest: "Best sky-watching seat on the island, this. You can see tomorrow from here if you know where to look.", board: "I check the board against my fleece. We agree more often than not." } } });

  /* =================== island events: one visitor each, who turns up for some of that event's days =================== */
  R.push({ id: 'zinnia', name: 'Madame Zinnia', animal: 'flamingo', kind: 'event', about: 'A grand old carnival-maker who arrives with the season festival and treats the whole island as her parade.',
    look: { body: '#f4a0b0', belly: '#fbd0d8', accent: '#f0c040', hat: 'feather', hatCol: '#e8604c', extra: 'necklace', scale: 1.08 }, speciality: 'festivals',
    when: { event: 'festival' }, stay: 1, haunts: ['green', 'plaza', 'court', 'harbour'],
    asks: [
      { id: 'trimmings', kind: 'count', what: 'finds', n: 3, say: "Darling! A festival needs trimmings. Three pretty things, from anywhere: shells, feathers, a beetle with a shine. I shall hang them on something. Tastefully. Briefly.", thanks: "Magnificent! Up they go. And down again by morning, I give you my word. Mostly down." },
      { id: 'parade', kind: 'photo', say: "A festival nobody photographed did not happen, darling. Take my picture, close by, while I am being festive. I am always being festive. Any time will do.", thanks: "My good side! They are both my good side. Thank you, darling. I shall put it in the programme." }],
    sells: [W('hat', 'v_plume'), D('f_v_maypole')], gifts: [W('acc', 'v_ribbon'), D('f_v_carousel')],
    story: [
      "I have opened four hundred festivals, darling. I cut the ribbon, I say 'let joy be unconfined', and I am on the next ferry before anybody asks me to help tidy.",
      "I began as the girl who swept up after the carnival. I learned the whole trade backwards, from the last streamer to the first drum. It is the best way. You know from the start that it ends, so you do it properly.",
      "The carousel was the first thing I ever bought with my own money, and I have never once ridden it. Somebody has to stand back and watch the faces, darling. That was always my ride. But I am not sweeping up after this one. You keep it. Let it go round for nobody in particular. That is what it likes best."],
    lines: { hello: ["DARLING! Is this the festival? It is now. Madame Zinnia. I open things.", "There you are, darling! The bunting is up, the day is young and so, in spirit, am I.", "My favourite reveller! Come, come, stand where the lanterns can see you."],
      idle: ["More ribbon. There is no situation, darling, that is not improved by more ribbon.", "I can stand on one leg for a whole parade. It is not a talent, it is a tendon.", "Listen to that. Banjo is nearly in tune. I adore a brave musician.", "A festival is only a day that has been told it is special. It works on people too."],
      bye: ["And that, darling, is my cue. Always leave while they are still clapping.", "Until the next first day of something! Keep a ribbon in your pocket."],
      weather: { rain: "Rain on a festival! Marvellous. Everything shines and nobody stays indoors out of politeness.", sunny: "The sun has come to my festival. I sent an invitation. One never knows.", evening: "Lantern hour, darling. The whole green is about to blush." },
      place: { green: "The Festival Green. I have stood on many greens. This one tries the hardest.", plaza: "Bunting on every post. Somebody here has taste, or a great deal of string." } } });

  R.push({ id: 'wallace', name: 'Wallace', animal: 'pig', kind: 'event', about: 'The fishing derby\u2019s travelling steward: clipboard, whistle, and a soft heart he keeps strictly out of the rules.',
    look: { body: '#f0b8b0', belly: '#f8d8d0', accent: '#3f6fb0', hat: 'cap', hatCol: '#3f6fb0', extra: 'medal', scale: 1.08 }, speciality: 'the fishing derby',
    when: { event: 'derby' }, stay: 1, haunts: ['board', 'pierEnd', 'harbour', 'riverbank'],
    asks: [
      { id: 'board50', kind: 'fish', minCm: 50, say: "Steward's request. I want one fish of fifty centimetres or over on my table, to show the newcomers what the derby is about. You'll get it back in spirit. Not in fact.", thanks: "That's a fish. That is a fish! Everybody look at this. That's what I'm talking about. Carry on." },
      { id: 'five', kind: 'count', what: 'fish', n: 5, say: "Right. Five fish, any size, any water, starting from when I say. I'm saying. Go on! It's not a race. It is a bit of a race.", thanks: "Five! Lines in, well fished. I'm not allowed favourites. If I were, mind. If I were." }],
    sells: [W('hat', 'v_rosette'), D('f_v_startflags')], gifts: [W('acc', 'v_whistle'), D('f_v_podium')],
    story: [
      "I've stewarded two hundred derbies. Never fished in one. Somebody has to hold the clipboard, and I've the forearms for it.",
      "I entered once, as a lad. Came fourth. There's no step for fourth. I stood beside the podium the whole prize-giving, clapping, and I thought: I'll run these things one day, and everybody will get clapped.",
      "This podium is the spare. I had it made with the steps a bit wide, so three can squeeze on each. Put your whole family up there. First, first and first. I'll allow it. I'm the steward."],
    lines: { hello: ["Morning! Wallace, derby steward. Rules are on the board, fish are in the water, whistle's in my pocket. Any questions?", "There's my competitor! Rod ready? Good. I'm not allowed to wish you luck. So I'm just nodding. Like this.", "Here they are! Don't tell the others, but I checked the board for your name first."],
      idle: ["One rod per angler. Per angler! I shouldn't have to say it.", "That was a lovely cast. I didn't see it. Officially.", "I blew the whistle in my sleep at the Inn last night. Rosalind was very good about it.", "Points are size for its kind. A big minnow beats a small shark. I love that rule. I wrote that rule."],
      bye: ["That's time! Lines in. Well fished, all. See you next derby.", "Whistle's blown. I'll have the results chalked by the ferry. You did grand."],
      weather: { rain: "Rain doesn't stop a derby. Rain IS a derby.", storm: "Stay off the pier in this. Steward's orders. Bank fishing only. I mean it.", sunny: "Perfect derby weather. Which means everybody's out and the fish know it." },
      place: { board: "All the names go on this board. Biggest at the top, but everybody on it.", pierEnd: "Best seat for a steward. I can see four waters and every bit of cheating. There isn't any. I check anyway." } } });

  R.push({ id: 'cosimo', name: 'Cosimo', animal: 'lynx', kind: 'event', about: 'A soft-footed star-catcher who turns up on meteor nights with a net, a flask and no intention of sleeping.',
    look: { body: '#c8b090', belly: '#f0e4d0', accent: '#2a3566', hat: 'star', hatCol: '#2a3566', extra: 'telescope', scale: 1.05 }, speciality: 'shooting stars',
    when: { event: 'meteor' }, stay: 1, haunts: ['gullsRest', 'summit', 'northCape', 'pierEnd'],
    asks: [
      { id: 'fallen', kind: 'find', ids: ['stardust_shard', 'great_star_heart', 'moonbead_snail', 'lantern_moth', 'glimmer_firefly', 'thimble_spinner', 'mitten_moth'], say: "They're falling tonight. If you find a piece of one on the ground, I'd dearly like to hold it. If the stars keep their distance, bring me any small thing that makes its own light or loves a lamp. It's all the same family.", thanks: "Still warm. Or I'm imagining it. I've been imagining it for thirty years, so I'm good at it." },
      { id: 'count', kind: 'count', what: 'fish', n: 3, say: "Fish under a meteor sky go a little mad. The gold ones especially. Catch three while the stars are coming down and tell me if I'm wrong.", thanks: "Three, under falling stars. You'll remember each one. That's the thing about tonight, it sticks." }],
    sells: [W('acc', 'v_scope'), D('f_v_starjar')], gifts: [W('hat', 'v_comet'), D('f_v_meteorite')],
    story: [
      "I catch stars. With a net. It doesn't work. That's hardly the point.",
      "I was the night watchman at an observatory. They let me sweep and they let me look. One night a star came down in the meadow behind the dome and every astronomer was asleep. Just me, running through wet grass in my slippers.",
      "I found it. Size of a loaf, black, ticking as it cooled. I sat with it till dawn. The astronomers wanted it for a drawer with a number on. I said I'd lost it. Here it is. It's still warm in the middle, I swear it is. Give it a room with a window."],
    lines: { hello: ["Shh. Look up. No, there. Gone. Hello. I'm Cosimo. I'm here for the stars.", "You came out for them too. Good. Stand here, it's darker. Eyes take ten minutes. Be patient.", "My fellow watcher. I kept your patch of sky for you. It's that bit."],
      idle: ["Seven so far. Eight. No, that was a moth.", "You make a wish, I make a note. Between us we've got it covered.", "My neck's permanently like this now. It's fine. Stars are up, where else would I look?", "If one lands, we walk. Never run at a star. It's rude and you fall over."],
      bye: ["Sky's paling. That's me done. Sleep well, you earned it.", "Show's over. They'll be back. They're always back. Goodnight."],
      weather: { night: "Clear and dark. They'll come in threes tonight, you watch.", cloudy: "Cloud. They're still falling behind it. I find that comforting, I can't say why.", fog: "Can't see a thing. So we listen. Sometimes they hiss." },
      place: { gullsRest: "Highest dark seat on the island. I've put my flask down here, mind your feet.", summit: "Up here you're a bit nearer. Not so it matters. But a bit." } } });

  R.push({ id: 'sorrel', name: 'Sorrel', animal: 'fallow deer', kind: 'event', about: 'A shy painter who appears only in the golden hour, races the light and always loses by one corner.',
    look: { body: '#c89060', belly: '#f4e4c8', accent: '#f0a030', hat: 'straw', extra: 'smock', scale: 1.05 }, speciality: 'the golden hour',
    when: { event: 'goldenhour' }, stay: 1, haunts: ['longStrand', 'gullsRest', 'pierEnd', 'marigold', 'westPoint'],
    asks: [
      { id: 'sitter', kind: 'photo', say: "The light's going and I've only got two hands. Could you take a photograph of me while it's like this? Then I can paint it later, slowly, and nobody need know.", thanks: "Oh, you got the light. You actually got it. I'll paint from this all winter." },
      { id: 'colours', kind: 'find', ids: ['sunrise_conch', 'moon_scallop', 'candystripe_cone', 'speckled_cowrie', 'butter_clam', 'sand_penny', 'twirl_whelk'], say: "I mix my own colours and I've run short of a warm one. A shell would do it, something in pink or cream or gold. I only need to look at it. Well. I need to grind a tiny bit off. A very tiny bit.", thanks: "That's the exact pink the sky goes for about four minutes. Thank you. I'll be so careful with it." }],
    sells: [W('body', 'v_smock'), D('w_v_sunset')], gifts: [W('acc', 'v_palette'), D('f_v_sunlamp')],
    story: [
      "I only paint in the last hour of sun. Sorry, I can't really talk and paint. I can't really talk anyway.",
      "It lasts about forty minutes and I've never once finished a picture. There's always one corner left. I used to mind. Now I think the bare corner's the honest part. It says: and then it got dark.",
      "I made the lamp so I could finish just one. Amber glass, the colour of the last ten minutes. I lit it, and looked at my easel, and didn't want to. Turns out I like losing to the sun. You have it. For reading by, or just for when the afternoon wasn't long enough."],
    lines: { hello: ["Oh! Sorry. You're in the... no, it's nice, stay there. I'm Sorrel. I'm painting. The light's just right, it won't last.", "Hello again. Sorry, I'll talk and paint. The talking will be worse.", "It's you. Good. The light's better when you're in it. I mean, as a shape. Sorry."],
      idle: ["Four more minutes of this gold. Three.", "The shadows go blue just before the end. Nobody believes me. Look.", "I've got ochre on my nose, haven't I. I always have ochre on my nose.", "If a golden fish jumped now I'd never get the colour right. Please don't let one jump."],
      bye: ["That's it. It's gone grey. One corner left again. Goodnight.", "Sun's down. I'll pack up. Thank you for being quiet near me."],
      weather: { sunny: "Clear sky, low sun. Everything's got a gold edge. Even you. Hold still?", evening: "This is it. This is the hour. Sorry, I can't look away from it." },
      place: { longStrand: "Wet sand at this hour is just a second sky. I can't paint it fast enough.", gullsRest: "From up here the whole island goes the colour of toast. For about a minute." } } });

  R.push({ id: 'chinook', name: 'Chinook', animal: 'brown bear', kind: 'event', about: 'A huge, easy-going bear who walks the coast behind the fish runs and has never been late for one.',
    look: { body: '#7a5234', belly: '#a87a52', accent: '#c8443a', hat: 'none', extra: 'scarf', scale: 1.3 }, speciality: 'fish runs',
    when: { event: 'run' }, stay: 1, haunts: ['riverbank', 'marshBridge', 'tuck', 'plaza'],
    asks: [
      { id: 'run5', kind: 'count', what: 'fish', n: 5, water: ['river', 'mouth'], say: "They're running. Can you feel it? Whole river's leaning uphill. Five fish from the river or the mouth, while it lasts. Don't think. Just cast.", thanks: "Five from a run. You'll sleep well tonight. You'll dream of water going the wrong way." },
      { id: 'runfish', kind: 'fish', water: ['river', 'mouth'], minCm: 30, say: "I'd like one for the rack. River or the mouth, thirty centimetres or better. I'll smoke it slow over alder and you can have half. That's the deal. It's a good deal.", thanks: "That'll do. That'll more than do. Come back when you smell smoke." }],
    sells: [W('acc', 'v_stringer'), D('f_v_smokerack')], gifts: [D('w_v_run'), W('hat', 'v_salmon')],
    story: [
      "I follow the runs. Coast to coast, river to river. Been doing it since I could walk. Never needed a calendar. You just know.",
      "My mother showed me. Stood me in a river up to my chest and said: wait. I waited a whole day. Then the water went silver and I understood everything I've understood since.",
      "The hat's a joke. My cubs made it, the year they got too big to stand in the river with me. 'So you'll always have one, Pa.' I wore it every run for ten years. They've rivers of their own now. It ought to be on somebody young, heading upstream. Go on. It's lucky. Probably."],
    lines: { hello: ["Hm. Morning. Chinook. I'm here for the run. So are they. Good river.", "You. Good. Stand upstream of me. Not that far. There.", "There's my river cub. Sit. They're thick as rain down there today."],
      idle: ["Hear that? That's a thousand tails.", "No hurry. They're not in one, whatever it looks like.", "I had forty for breakfast. I'm joking. Thirty.", "Good river, this. Honest. Tells you what it's got."],
      bye: ["Run's thinning. I'll walk on. There's another, two bays up.", "That's the last of them. See you next run. I'll be here. I'm always here."],
      weather: { rain: "Rain brings them on. They think the whole sky's a river.", sunny: "Bright. You can see every back. Like the river's wearing chain mail.", morning: "First light's best. They move before the gulls are up." },
      place: { riverbank: "This is the spot. Don't tell anyone. You can tell your family.", marshBridge: "From the bridge you can watch them go under. I could stand here a week. I have." } } });

  /* =================== real-world holidays: one visitor each, here a few days before and a day or two after ===================
     (Pop leaves on his day and Helio stays on after his, because the third Sunday of June and the 21st fall together.) */
  R.push({ id: 'juno', name: 'Juno', animal: 'reindeer', kind: 'holiday', about: 'A parcel-carrier from the far north who walks in a few days before midwinter with more parcels than seems possible.',
    look: { body: '#a88060', belly: '#f0e4d0', accent: '#c8343a', hat: 'holly', hatCol: '#c8343a', extra: 'pack', scale: 1.12 }, speciality: 'midwinter and giving',
    when: { date: { m: 12, d: 25 }, before: 5, after: 1 }, stay: 7, haunts: ['plaza', 'green', 'inn', 'nook', 'harbour'],
    asks: [
      { id: 'table', kind: 'count', what: 'fish', n: 5, say: "Every house on my round gets a parcel, and the last parcel's always supper. Five fish, any sort, caught between now and the day. Not for me. For whoever's at your table.", thanks: "Five. That's a table, that is. Sit down at it slowly this year. That's my only instruction." },
      { id: 'topper', kind: 'find', ids: ['biscuit_star', 'frostfern_star', 'stardust_shard', 'moon_scallop', 'sand_penny', 'butter_clam'], say: "I've a fir tree with nothing on top. A starfish would do nicely, or a pale shell. Something from the tideline that looks like it wished on itself.", thanks: "Up it goes. Look at that. Best one on the round, and I've a long round." }],
    sells: [W('hat', 'v_antlers'), D('f_v_parcels')], gifts: [W('body', 'v_yule'), D('f_v_train')],
    story: [
      "I carry parcels. I walk in out of the north a few days before midwinter, hand them round, and walk out again. Nobody's ever seen me arrive. I use the ferry, I just do it quietly.",
      "I don't know what's in them. That's the rule of the round. I only know who they're for. It's a better job than knowing, believe me. Every single one is perfect until it's opened, and most of them after.",
      "There's always one parcel left over. Every year, no name on it. I used to worry I'd missed a house. Then I worked it out: it's for whoever asked what they could do for somebody else. This year the tag wrote itself while you were fishing. It rattles. I'd say a train."],
    lines: { hello: ["Evening. Don't mind the snow on my back, I've walked a way. Juno. I've parcels for this island. One or two are yours.", "There you are. I've been round the lane already. Your door's a good door. Well knocked.", "Come in out of the cold. Well. We're outside. Come nearer the lantern, then."],
      idle: ["Forty-one parcels this island. Forty-two. I keep finding one more.", "My pack never gets lighter. I've stopped asking.", "Somebody's baking. Cinnamon. Three houses up. I could find it blindfold.", "The best present's the one you nearly didn't give. Write that on something."],
      bye: ["That's my round done. I'll be off north while it's dark. Keep the lights up a few days more.", "Until next midwinter. Leave a lantern in the window. I steer by them."],
      weather: { snow: "Proper snow. Now it feels like the job.", night: "Longest nights of the year. More lanterns, I say. Can't have too many.", rain: "Rain, not snow. I'll deliver in anything. I'd just like it noted." },
      place: { nook: "Every cabin on this lane's had its parcel. I shan't say which is the big one.", plaza: "A lit square in the dark of the year. That's all anyone's ever wanted, really." } } });

  R.push({ id: 'ermintrude', name: 'Ermintrude', animal: 'ermine', kind: 'holiday', about: 'The keeper of the Year Bell, a brisk little ermine in her winter white who sees the old year out and the new one in.',
    look: { body: '#fbfbf6', belly: '#ffffff', accent: '#f0c040', hat: 'party', hatCol: '#3f6fb0', extra: 'bell', scale: .95 }, speciality: 'the turn of the year',
    when: { date: { m: 1, d: 1 }, before: 2, after: 1 }, stay: 4, haunts: ['plaza', 'hall', 'green', 'pierEnd', 'inn'],
    asks: [
      { id: 'lastfirst', kind: 'count', what: 'fish', n: 3, say: "Tradition! The last fish of the old year and the first of the new are both lucky, and nobody can ever remember which was which. So catch three, to be safe.", thanks: "Three! One of those was definitely the lucky one. Possibly all of them. Oh, what a year it's going to be." },
      { id: 'yearpic', kind: 'photo', say: "I keep one photograph from every year's turning. Would you take this year's? Me, close by, looking hopeful. I've been practising the face.", thanks: "That's the one. That's this year. I'll put it in the book next to all the others. You're in the corner of it. Good." }],
    sells: [W('hat', 'v_papercrown'), D('f_v_sparklers')], gifts: [W('acc', 'v_blower'), D('f_v_yearbell')],
    story: [
      "I keep the Year Bell. I ring it twelve times at midnight, once for each month we got through, and then once more, softly, for the one we haven't met yet.",
      "I'm only white for the winter, you know. Come spring I go quite brown and nobody recognises me. I rather like that. A fresh coat every year. Everyone ought to be allowed one.",
      "The bell's heavy and I'm small, and every year I think: this is the last time I can lift it. So I've had a second one cast for wherever people will ring it gladly. Yours rocks a little all year, counting. At midnight, give it a push. I'll hear it. I've very good ears."],
    lines: { hello: ["Happy new year! Or nearly. Or just gone. I'm Ermintrude, I keep the Year Bell. I'm always a bit early or a bit late for everything else.", "There you are! Quick, what was the best fish of your year? Don't think. First one in your head.", "Oh, it's you, oh good. I was hoping to see you before the turn. One likes to end on a friend."],
      idle: ["Twelve rings. I count on my claws. I've exactly enough.", "Out with the old! Well. Not all the old. I'm keeping my hat.", "I've made one resolution. To make fewer resolutions. That's two. Oh dear.", "Listen. Hear that? No? That's the year turning over in its sleep."],
      bye: ["The year's safely in. I can go. Be kind to it, it's very new.", "Off I go. I'll see you at the other end of twelve months. Look after them."],
      weather: { snow: "Snow for the new year. A clean page. I shall try not to put my feet all over it.", night: "Nearly midnight somewhere. It always is. That's the lovely thing.", sunny: "Sunshine on the first morning. I do think that's showing off, but I'll take it." },
      place: { plaza: "This is where I'd hang the big bell, if they let me. Right in the middle, where everyone can hear.", hall: "The Mayor has a speech for midnight. It has eleven pages. I've promised to ring over the last four." } } });

  R.push({ id: 'hob', name: 'Hob', animal: 'opossum', kind: 'holiday', about: 'A lantern-carver with a gentle sense of mischief who arrives when October is nearly out and cannot keep a straight face.',
    look: { body: '#9a9aa0', belly: '#f4f0ea', accent: '#e8862e', hat: 'witch', hatCol: '#3a2a4a', extra: 'lantern', scale: .98 }, speciality: 'lanterns and harmless frights',
    when: { date: { m: 10, d: 31 }, before: 5, after: 1 }, stay: 7, haunts: ['greatTree', 'standingStone', 'court', 'plaza', 'lookoutCave'],
    asks: [
      { id: 'creeper', kind: 'find', ids: ['thimble_spinner', 'parlour_spinner', 'log_cabin_roly', 'nightcap_beetle', 'lantern_moth', 'acorn_beetle', 'burrow_baron', 'lichen_weevil'], say: "I need a creepy-crawly. Not to frighten anybody. Well. A bit. A spinner off a tree, something from under a log, a moth with a serious face. I'll give it back after it's had its fun.", thanks: "Hee! Look at it. Eight legs and no sense of humour. It's perfect. I'll put it on the Mayor's hat. Gently." },
      { id: 'spookfish', kind: 'fish', ids: ['nightjar_gudgeon', 'muddle_cat', 'pale_cavelet', 'wick_lanternfish', 'glowworm_eel', 'fog_lantern_eel', 'midnight_hatchet', 'pebble_sculpin', 'whisker_loach'], say: "Know what's scarier than a ghost? A fish with a face like a wet sock. Bring me an ugly one. Something whiskery, or pale, or from the dark. I want to hold it up at a window.", thanks: "Oh, that's dreadful. That's the most dreadful fish I've ever seen. I love it. Rosalind's kitchen window, here I come." }],
    sells: [W('hat', 'v_witch'), D('f_v_jack')], gifts: [W('acc', 'v_ghost'), D('f_v_cauldron')],
    story: [
      "Boo! No? Worth a try. I'm Hob. I carve the lanterns. And I do the frights, but only the kind where you laugh straight after.",
      "I play dead when I'm startled. Can't help it, it's an opossum thing. Bit awkward in my line of work. I jump out at somebody, they shriek, I keel over. We both need a sit-down.",
      "The cauldron's only pea soup. It's always been pea soup. I just let it glow a bit and say nothing. The secret to a good fright is everybody's safe and everybody knows it. You keep it. Stir it now and then and look mysterious. That's the whole job."],
    lines: { hello: ["BOO! ...Nothing? Not even a flinch? You're good. I'm Hob. I do lanterns. And that.", "Oh, it's you. I was going to jump out, but you'd only say hello. You always say hello.", "My partner in mischief! I've got a plan. It needs a pumpkin and someone taller than me."],
      idle: ["Carved eleven today. Every one's got a different grin. The twelfth is thinking about it.", "I hung upside down from the great tree for an hour to scare the Mayor. He said good evening and walked on.", "If I go stiff and fall over, give me a minute. It passes.", "A lantern in the dark isn't scary. It's the opposite. I've never told the lanterns."],
      bye: ["October's out. So am I. Leave the lanterns lit one more night, for the stragglers.", "That's me gone. Like a ghost! Only by ferry. Slower."],
      weather: { fog: "Fog! Oh, you can't buy atmosphere like this. I've tried.", night: "Proper dark. Every lantern's earning its keep. Look at them go.", storm: "Thunder! I didn't do that. I'd like to say I did that." },
      place: { greatTree: "Best tree for hanging about in. I mean that literally.", standingStone: "This stone hums a bit, round now. I didn't do that either. Honest." } } });

  R.push({ id: 'hattie', name: 'Hattie', animal: 'turkey', kind: 'holiday', about: 'A warm, bustling cook who sets one long table every late November and will not hear of anyone eating alone.',
    look: { body: '#8a5a3a', belly: '#c89868', accent: '#c8443a', hat: 'bonnet', hatCol: '#f6f0e0', extra: 'apron', scale: 1.1 }, speciality: 'the harvest table',
    when: { date: { m: 11, nth: 4, dow: 4 }, before: 4, after: 1 }, stay: 6, haunts: ['plaza', 'inn', 'teaHut', 'marigold', 'green'],
    asks: [
      { id: 'six', kind: 'count', what: 'fish', n: 6, say: "I'm laying a table for the whole island, and I need six fish. Any six! Fried, baked, in a pie, I'll decide when I see them. Caught fresh, mind, from today.", thanks: "Six! Oh, you good soul. That's the middle of the table sorted. Now sit down, you look thin." },
      { id: 'pot', kind: 'find', findKind: 'creature', say: "And something for the pot, pet. A shrimp, a mussel, a nice crab. From a tide pool or a crab pot, I'm not particular. A chowder wants company.", thanks: "In it goes. Smell that? That's the smell of nobody going home hungry." }],
    sells: [W('hat', 'v_wheat'), D('f_v_pietable')], gifts: [W('acc', 'v_sheaf'), D('f_v_feast')],
    story: [
      "I set a table every year, wherever I happen to be when the leaves are down. One long table. Everybody sits. That's the whole of my religion, pet.",
      "I was one of fourteen. There was never a chair to spare and never a plate either, and somehow there was always enough. I've been trying to work out how my mother did that ever since. I think she just refused to count.",
      "The long table's yours now. I've others. Here's the trick of it: lay one more place than you've people. Every year. Somebody always turns up for it. And if they don't, well, then it's there for next year, isn't it."],
    lines: { hello: ["There you are, come in, sit down! I'm Hattie. Have you eaten? You haven't eaten. Nobody on this island's eaten.", "Oh, it's you, pet! Taste this. No, don't tell me, your face says it. More salt.", "My best pair of hands! Aprons are on the hook. You're on pastry."],
      idle: ["Fourteen pies. Fifteen if the Mayor's coming. He's coming. Sixteen.", "A table's only wood till somebody leans their elbows on it.", "I've been told I talk a lot. I've been told it by people with their mouths full, so.", "Thankful? Pet, I'm thankful for a sharp knife and a full kettle. Start small."],
      bye: ["Table's cleared, pots are washed. I'm away. Keep that spare chair out.", "Goodbye, pet. Eat something green. And then something that isn't."],
      weather: { rain: "Rain on the windows and a fire in the grate. I couldn't have ordered it better.", cloudy: "Grey outside. All the more reason for a yellow tablecloth.", evening: "Lamps lit, table laid. This is my favourite ten minutes of the year. Before anyone's spilled anything." },
      place: { inn: "Rosalind's lent me her big oven. We've an understanding. I don't touch her buns, she doesn't touch my pies.", plaza: "I'd put the table right here. End to end. You'd fit the whole island and two ferries." } } });

  R.push({ id: 'primrose', name: 'Primrose', animal: 'bantam hen', kind: 'holiday', about: 'A fussy, fond little hen who paints eggs all winter and hides them all over the island the week the spring holiday comes.',
    look: { body: '#f6e8c8', belly: '#fff8e8', accent: '#f2a8c8', hat: 'ribbon', hatCol: '#f2a8c8', extra: 'basket', scale: .9 }, speciality: 'painted eggs and egg hunts',
    when: { date: { easter: 1 }, before: 4, after: 1 }, stay: 6, haunts: ['marigold', 'green', 'plaza', 'greatTree', 'pip'],
    asks: [
      { id: 'hunt', kind: 'count', what: 'finds', n: 5, say: "It's a hunt, dear! Not for my eggs, I know where those are. For anything. Five finds, from anywhere on the island. It's the looking under things that matters. One gets out of practice.", thanks: "Five! You looked under things. I can always tell. Your knees are muddy. Well done, dear." },
      { id: 'round', kind: 'find', ids: ['moon_scallop', 'butter_clam', 'sand_penny', 'speckled_cowrie', 'pebble_periwinkle', 'twirl_whelk', 'toffee_ramshorn'], say: "I've run out of eggs to paint and I've three pots of colour left. Bring me something small and round from the shore, a shell, a periwinkle. I'll paint anything that holds still.", thanks: "Oh, that'll take a stripe beautifully. And a dot. And, oh, why not, a bow." }],
    sells: [W('hat', 'v_eggshell'), D('f_v_eggbasket')], gifts: [W('acc', 'v_chick'), D('f_v_greategg')],
    story: [
      "I paint eggs, dear. All winter, by the stove. Stripes, spots, a little gold if I'm feeling grand. Then I hide every one and act surprised.",
      "I never had chicks of my own. It just didn't happen. So I started hiding eggs for other people's, and do you know, I've been called Auntie Primrose on six islands.",
      "The big egg took me a whole winter. It was only going to be for show. Then one spring morning there was a chick sitting on top of it, bold as you like, no idea where it came from. It's been there ever since. I think the egg's yours now, dear. The chick comes with it. It'll want a windowsill."],
    lines: { hello: ["Oh! Don't look behind that tree. Or that one. Hello, dear, I'm Primrose. You haven't seen me.", "Hello, dear! Warm, warmer... no, cold. Sorry, habit. How are you?", "There's my best hunter! I've hidden one just for you. I've forgotten where. That makes it fair."],
      idle: ["Forty-eight eggs. I've hidden forty-eight and found forty-six. It happens every year.", "Stripes go round, spots go on last. That's all I know about art.", "I do cluck when I'm concentrating. Pay no attention.", "Spring isn't a date, dear. It's the first morning you leave your coat on the hook."],
      bye: ["All found, or near enough. The rest are for the squirrels. Goodbye, dear!", "I'm off home to start on next year's. Keep your eyes peeled. I may have left one."],
      weather: { rain: "Rain! Oh, the paint. It'll run. Well. They'll be marbled. Marbled is very fashionable.", sunny: "A bright morning for a hunt. The gold ones wink at you in this.", morning: "Up with the lark. The eggs are best hidden while the dew's down. It covers my footprints." },
      place: { marigold: "A meadow full of buttercups is the best place to hide a yellow egg and the worst place to find one.", greatTree: "There's one in the roots. I'll say no more. There may be two." } } });

  R.push({ id: 'paloma', name: 'Paloma', animal: 'dove', kind: 'holiday', about: 'A soft-spoken letter-carrier who delivers every fond word on the island in the middle of February, and reads none of them.',
    look: { body: '#e8e4ec', belly: '#ffffff', accent: '#e87a9a', hat: 'ribbon', hatCol: '#e87a9a', extra: 'satchel', scale: .95 }, speciality: 'letters and kind words',
    when: { date: { m: 2, d: 14 }, before: 4, after: 1 }, stay: 6, haunts: ['plaza', 'nook', 'teaHut', 'harbour', 'marigold'],
    asks: [
      { id: 'rosy', kind: 'find', ids: ['moon_scallop', 'blushing_shrimp', 'candystripe_cone', 'rosy_coral_twig', 'peony_anemone', 'jellybean_sea_slug', 'butter_clam'], say: "There's a letter in my bag with nothing to go with it. The sender couldn't think what to put in. Something small and rosy from the shore would say it for them. A pink shell, a blushing shrimp.", thanks: "Oh, that's just right. That says what the letter couldn't. I'll tuck it in and never tell who chose it." },
      { id: 'together', kind: 'photo', say: "People send me their pictures to carry and I've never one of my own to send. Would you take mine? Stand close. I've a sister across the water who thinks I've forgotten her.", thanks: "She'll cry. In a good way. She always does. Thank you, I'll post it to myself to carry, so it's done properly." }],
    sells: [W('acc', 'v_heartspecs'), D('f_v_postbox')], gifts: [W('hat', 'v_hearts'), D('f_v_loveseat')],
    story: [
      "I carry the fond letters. Not the bills, not the notices. Just the ones people took three goes to write. You can feel which they are through the envelope.",
      "I never read them. I don't need to. I see the face when it's opened, and that's the whole letter, really. The rest is only spelling.",
      "I'll tell you a thing. Most of what I carry isn't sweethearts at all. It's a grandmother to a grandchild. A brother who's sorry. Old friends. That's why the seat's for two and doesn't say which two. Sit on it with anyone you'd write three drafts for."],
    lines: { hello: ["Oh, hello. Forgive me, I'm counting envelopes. I'm Paloma. I've letters for this island. One might be for you.", "There you are. Nothing for you today. Which only means somebody's still writing it.", "My dear. I've been saving your lane for last. It's the nicest part of the round."],
      idle: ["This one's been written in pencil and gone over in pen. Somebody meant it twice.", "I do coo when I walk. I'm told it's soothing. I'm told it's also constant.", "A letter's a thing you can hold. That's all it is. That's everything it is.", "If you've someone to write to, write. I'll wait. I'm very good at waiting."],
      bye: ["Bag's empty. That's the best feeling I know. Goodbye, my dear.", "All delivered. I'll be back when the island's had a year to think of what to say."],
      weather: { rain: "Rain. I keep the letters under my wing. Not one has ever run. It's a point of pride.", sunny: "A bright day for good news. I've mostly good news. I checked the weight.", snow: "Snow on a red postbox. It always looks like a card somebody's already sent." },
      place: { nook: "A lane of little doors. Every one's a letterbox, as far as I'm concerned.", teaHut: "Half the island's letters get written at these tables. Mirabel sees everything and says nothing. She'd make a fine postmistress." } } });

  R.push({ id: 'finn', name: 'Finn', animal: 'border collie', kind: 'holiday', about: 'A fiddle-playing collie with a clover in his cap, here for the green days of mid-March and never once still.',
    look: { body: '#2a2a30', belly: '#f6f4ee', accent: '#3a9a4a', hat: 'clover', hatCol: '#3a9a4a', extra: 'fiddle', scale: 1.02 }, speciality: 'luck, clover and a good tune',
    when: { date: { m: 3, d: 17 }, before: 3, after: 1 }, stay: 5, haunts: ['marigold', 'green', 'riverbank', 'pip', 'plaza'],
    asks: [
      { id: 'green', kind: 'find', ids: ['seafoam_glass', 'clover_snoot', 'clover_bumble', 'meadow_springer', 'lichen_weevil', 'sand_penny', 'ripple_skater'], say: "I'm after something lucky. Something green'd be the thing: a bit of sea glass, a clover bug out of the grass. Or a penny off the sand, that's lucky any colour. I'll play it a tune and see what happens.", thanks: "Would you look at that. I can feel the luck coming off it. Or that's the cold. Either way, grand!" },
      { id: 'reel', kind: 'count', what: 'fish', n: 4, water: ['river', 'pond'], say: "I've a reel that's four fish long, and I can't finish it without them. Four from the river or the pond. I'll play while you fish. It helps. It helps me, anyway.", thanks: "Four! And did you hear that last bit? That was the fourth fish. That's in the tune now, forever." }],
    sells: [W('hat', 'v_buckle'), D('f_v_cloverpot')], gifts: [W('acc', 'v_fiddle'), D('f_v_rainbow')],
    story: [
      "I was bred to mind sheep. Minded them grand for a year. Then I heard a fiddle through a pub door and the sheep had to mind themselves.",
      "I've never found a four-leafed clover by looking. Not one. Every one I ever found, I was looking for something else. A lost glove. A dropped bow. There's a lesson in it and I've no notion what.",
      "I did find the end of a rainbow, once. Chased it across a wet field like a pup. There was a pot, right enough. Empty. I laughed till I had to sit down. I filled it myself, after, a coin at a time, from playing. So it's honest gold, is what I'm saying. And it's yours, for listening."],
    lines: { hello: ["How are ye! Finn's the name, and that's a fiddle, and no, I can't stop, the foot goes by itself.", "There ye are! I've a new tune. It's the old tune. I've put a bit in the middle.", "The very one! Come here till I play you the thing I wrote about your pier."],
      idle: ["Three leaves for a clover. Four for luck. Five and it's a different plant, I think.", "I ran round the meadow twice before breakfast. No reason. There doesn't have to be a reason.", "A tune's only a thing you say with your elbow.", "If you hear a fiddle in the night, that's me. If you hear two, come and get me, something's happened."],
      bye: ["That's me away! I'll leave the tune behind. Hum it if you're stuck.", "Slan! Mind the luck, don't spend it all in the one pond."],
      weather: { rain: "A soft day! That's what we call rain at home. We've forty words for it and they all mean 'grand'.", sunny: "Sun and a shower somewhere. That's a rainbow in the making. Eyes up!", cloudy: "Grey above and green below. That's my whole country in one look." },
      place: { marigold: "A meadow like this, there's a four-leaf in it somewhere. Don't look for it. Look for anything else.", green: "A green with a bandstand. Banjo and I have had words. Musical ones. We're working on a duet." } } });

  R.push({ id: 'posy', name: 'Posy', animal: 'kangaroo', kind: 'holiday', about: 'A flower-seller with a joey in her pocket and a bunch for every mother, aunt and grandmother on the island in May.',
    look: { body: '#c89868', belly: '#f4e0c0', accent: '#f2a8c8', hat: 'flower', hatCol: '#f2a8c8', extra: 'apron', scale: 1.12 }, speciality: 'flowers for mothers',
    when: { date: { m: 5, nth: 2, dow: 0 }, before: 4, after: 1 }, stay: 6, haunts: ['marigold', 'plaza', 'nook', 'teaHut', 'green'],
    asks: [
      { id: 'lovely', kind: 'find', findKind: 'shell', say: "I've flowers for every mum on the island, but one of them says she's allergic. Fair enough. So bring us something lovely off the beach instead. A shell, a bit of glass. I'll tie a ribbon round it.", thanks: "That's a beauty. She'll put it on the mantel and tell everyone her kid picked it. Which is near enough true." },
      { id: 'joeypic', kind: 'photo', say: "Would you take a snap of me and the little one? Close up. Every picture I've got, he's ducked back in the pocket. If you're quick you might get an ear.", thanks: "You got him! Both ears! Oh, that's going straight to my own mum. She's never seen the top half of him." }],
    sells: [W('hat', 'v_flowerpot'), D('f_v_flowercart')], gifts: [W('acc', 'v_bouquet'), D('f_v_swing')],
    story: [
      "I sell flowers. Well. I mostly give them away and then feel bad and sell one. The little fella in the pocket handles the change. He's hopeless.",
      "My mum raised six of us on a flower barrow. She said a bunch of flowers is the only present nobody's ever had to pretend to like. I've tested that for twenty years. She's right.",
      "This swing was hers. She'd sit of an evening when we were finally all asleep, and just rock. Ten minutes. That was her whole holiday. It ought to be somewhere a mum can find it. Or anyone who's done a day of looking after. Ten minutes. Nobody's to talk to them."],
    lines: { hello: ["G'day! Posy. Mind the pocket, he bites. He doesn't. He might. Flowers?", "There you are, love! Hold these a tick. No, they're yours, that's me giving them to you.", "My favourite customer who never pays! Come here, I saved you the good tulips."],
      idle: ["He's asleep. Shh. No, he's awake. He's got your shoelace.", "Daisies for cheerful, roses for sorry, and a big mixed bunch for 'I forgot what day it was'.", "I can clear the plaza in three hops. I don't, it scares the pigeons.", "Ring your mum. Or somebody's mum. They all like a ring."],
      bye: ["Barrow's empty. Best kind of tired. See you next May, love!", "We're off. Say bye, little fella. He's waving. That's waving."],
      weather: { rain: "Rain's just free watering, love. The flowers are thrilled. Look at them.", sunny: "Sun's out, petals open. Everything's showing off today. Good on it.", morning: "Early's best for flowers. They've not had time to get tired yet." },
      place: { marigold: "A whole meadow of buttercups and nobody's selling them. That's either lovely or a terrible waste. Lovely. It's lovely.", nook: "I've left a bunch on every step in this lane. Don't tell them who." } } });

  R.push({ id: 'sparks', name: 'Sparks', animal: 'raccoon', kind: 'holiday', about: 'A cheerful firework-maker who comes for the first days of July with a picnic, a box of rockets and nine and a half fingers.',
    look: { body: '#8a8a92', belly: '#d8d8dc', accent: '#c8343a', hat: 'boater', hatCol: '#3f6fb0', extra: 'bowtie', scale: 1 }, speciality: 'fireworks and summer picnics',
    when: { date: { m: 7, d: 4 }, before: 3, after: 1 }, stay: 5, haunts: ['longStrand', 'pierEnd', 'green', 'harbour', 'plaza'],
    asks: [
      { id: 'grill', kind: 'count', what: 'fish', n: 4, say: "Picnic rule number one: somebody brings the fish. That's you! Four of 'em, any kind, caught from here on. I'll do the fire. I'm real good with fire. Mostly.", thanks: "Four! That's a cookout. Grab a plate. Stand upwind, I've been working on the grill and it's enthusiastic." },
      { id: 'bang', kind: 'photo', say: "I need a picture for the side of the firework crate. Me, up close, looking trustworthy. Can you get one where I look trustworthy? Take a few. It's harder than it sounds.", thanks: "Hey, I do look trustworthy! Kinda. Around the ears. That's going on every crate." }],
    sells: [W('hat', 'v_rocket'), D('f_v_picnic')], gifts: [W('acc', 'v_pinwheel'), D('f_v_sparkfount')],
    story: [
      "I make fireworks. Small batch. Every one's hand-rolled and personally apologised to before I light it.",
      "My grandpa did the big show in our town, every summer, off a barge. I held the bucket of sand. Thirty years and he never needed the bucket. First year I ran the show, we needed the bucket.",
      "The fountain's my own invention. Never runs down, never goes bang, just keeps on pouring up gold. I made it for folks who love the pretty part and jump at the loud part. That was my grandma. She watched every show from inside the house with a cushion. This one she'd have sat right next to."],
    lines: { hello: ["Hey there! Sparks. Don't shake my hand too hard, it's a little singed. You like fireworks? Everybody likes fireworks.", "Hey, it's you! Stand back. No, I'm kidding. Stand a little back.", "Buddy! I named a rocket after you. It goes up, does a loop and comes down gentle."],
      idle: ["Red, white, blue, then a gold one for luck. That's the order. I don't make the rules. I do, actually.", "You count the picnic blankets, that's how you know it's summer. I'm at nine.", "This fuse is perfectly safe. I'm saying it out loud so it hears me.", "Best part of a firework's the half second after, when everybody goes 'ohh' together."],
      bye: ["Show's over, folks! Mind the sticks on the beach. I'll be back next July, with eyebrows.", "That's my ferry. Keep a sparkler dry for me!"],
      weather: { rain: "Rain! Okay. Okay. Damp fuses. I've got a tarp. I've always got a tarp.", night: "Dark enough. This is it. Everybody look up. No, not at me. Up!", sunny: "Blue sky, hot sand, cold lemonade. I didn't even have to light anything." },
      place: { longStrand: "Whole beach to set up on. I could do a hundred-footer here. I won't. I could.", pierEnd: "End of the pier's the launch spot. Sparks fall in the water. That's called planning." } } });

  R.push({ id: 'pop', name: 'Pop', animal: 'emperor penguin', kind: 'holiday', about: 'Everybody\u2019s dad for one week in June: he has a tackle box, a terrible joke for every fish and all the time in the world.',
    look: { body: '#2a2e3a', belly: '#fbfbf6', accent: '#f0a030', hat: 'bucket', hatCol: '#c8b88a', extra: 'tie', scale: 1.12 }, speciality: 'fishing with family',
    when: { date: { m: 6, nth: 3, dow: 0 }, before: 5, after: 0 }, stay: 6, haunts: ['pierEnd', 'riverbank', 'harbour', 'tackle', 'pip'],
    asks: [
      { id: 'story', kind: 'fish', minCm: 40, say: "Every dad needs one fish he can tell a story about. Forty centimetres, any water. It'll be sixty by the time I tell it. That's not lying, sport, that's seasoning.", thanks: "Now that's a keeper. 'There I was,' I'll say, 'rod bent double.' You were there. You'll back me up." },
      { id: 'pier3', kind: 'count', what: 'fish', n: 3, water: 'pier', say: "Three fish off the pier, champ, the old-fashioned way. Feet dangling. No rush. I'll be right here not giving advice. I might give a little advice.", thanks: "Three off the pier! And you only needed my advice twice. I counted. I was very restrained." }],
    sells: [W('hat', 'v_hankie'), D('f_v_recliner')], gifts: [W('acc', 'v_tie'), D('f_v_grill')],
    story: [
      "Hi, hungry, I'm Pop. Sorry. You didn't say you were hungry. It's a reflex. I've got four hundred of those and I'm not afraid to use them.",
      "Where I come from, the dads do the sitting. Two months on the ice with an egg on your feet, in the dark, in the wind. Nobody tells you it's the best two months you'll ever have. You've nothing to do but be there. Turns out that's the job.",
      "Mine are grown. Good kids. They ring. So now I sit on other people's piers and tell their kids the knots. The grill's for you. Here's the only advice I'm sure of: nobody remembers the fish. They remember who was standing next to them. Burn a few. It doesn't matter."],
    lines: { hello: ["Well, hello there! I'm Pop. What do you call a fish with no eyes? Fsh. That's the worst one, they get better. They don't.", "There's my fishing buddy! I saved you the good bucket. It's the same as the other bucket.", "Champ! Pull up a crate. I've got a flask, two rods and nowhere to be."],
      idle: ["Why don't fish play piano? You can't tuna fish. I'll see myself out.", "That's a clinch knot. Five turns. Six if it's a big one. Seven if you're showing off.", "I've been on this pier since six. Caught nothing. Best morning I've had all year.", "Don't tell me the score. I don't care about the score. What's the score?"],
      bye: ["That's me. Keep your tip up and ring your folks.", "See you next June, sport. I'll have new jokes. I won't."],
      weather: { rain: "Bit of rain never hurt a fisherman. That's what my dad said. He also owned a very good coat.", sunny: "Now this is a day. Hat on, sport. I'm not saying it twice. Hat.", morning: "Early bird gets the worm. Early fish gets the early bird's worm. I've thought about this a lot." },
      place: { pierEnd: "Best seat in the house. Feet over the edge. That's the rule.", tackle: "I could spend a week in a tackle shop. I have. Bramble had to ask me to leave." } } });

  R.push({ id: 'helio', name: 'Helio', animal: 'meerkat', kind: 'holiday', about: 'A small, upright keeper of the longest day who stands facing the sun from dawn to dusk so that somebody has seen all of it.',
    look: { body: '#d8b078', belly: '#f4e4c0', accent: '#f0c040', hat: 'crown', extra: 'parasol', scale: .9 }, speciality: 'the first day of summer',
    when: { date: { m: 6, d: 21 }, before: 1, after: 3 }, stay: 5, haunts: ['summit', 'gullsRest', 'longStrand', 'northCape', 'pierEnd'],
    asks: [
      { id: 'haul', kind: 'count', what: 'fish', n: 5, say: "This is the longest day there is. It would be rude to waste it. Five fish between now and when I go. I shall be facing the sun, but I shall know.", thanks: "Five in one long light. The day is honoured. So are you. I am nodding. You cannot see it, I am facing the other way." },
      { id: 'sunlike', kind: 'find', ids: ['sunrise_conch', 'sand_penny', 'butter_clam', 'moon_scallop', 'sunspot_newt', 'biscuit_star', 'twirl_whelk'], say: "Bring me something shaped like the sun. Round, or rayed, or gold. A sand penny. A biscuit star. I keep one from every solstice, on a string.", thanks: "Round as noon. It goes on the string. Forty-first. I shall wear it at next year's sunrise." }],
    sells: [W('acc', 'v_kite'), D('f_v_sundial')], gifts: [W('body', 'v_longday'), W('hat', 'v_sunburst')],
    story: [
      "I am the Keeper of the Longest Day. It is a real post. I applied. I stand and face the sun from the minute it rises to the minute it sets, so that it has been properly seen.",
      "In my family somebody always stands watch. Usually for hawks. I was a poor sentry: I kept looking at the sky for no reason. So they said, very well, look at the sky for a reason.",
      "The crown is what I wear at sunrise on the day itself. I am told it is a great deal of hat for a small animal. But I have watched forty longest days, every minute, and I think somebody else should have one. You need not stand still for it. Only stop once, at the top of the afternoon, and look. That is the whole ceremony."],
    lines: { hello: ["Good day. It is a very long one. I am Helio. Forgive me if I do not turn round. I am on duty.", "You are back. I heard you. I am still facing the sun. It is going well.", "My friend. Come and stand on my left. The view is the same but the company is better."],
      idle: ["Fourteen hours and some of light. I intend to use every one.", "My shadow is at its shortest. I find that oddly moving.", "People ask if my neck hurts. People ask very good questions.", "After today the days draw in. Only by a breath. Nobody notices till September. I notice."],
      bye: ["The sun is down. I may turn round now. Oh. So that is what you look like.", "My watch is over for the year. Keep the light. You have a great deal of it here."],
      weather: { sunny: "Not a cloud. The sun and I are regarding each other. I shall not blink first.", cloudy: "It is still up there. I have been doing this long enough to take it on trust.", rain: "Rain on the longest day. I shall stand here regardless. One of us has to be consistent.", evening: "The long evening. This is the part I was promised. Look at it going on and on." },
      place: { summit: "The first light on the island lands here. I was standing in it.", longStrand: "The sun goes down the whole length of this beach tonight. I have a front seat. I am the front seat." } } });

  /* =================== the weekend market: every real weekend =================== */
  R.push({ id: 'tuppence', name: 'Tuppence', animal: 'hamster', kind: 'weekend', about: 'A pedlar with cheeks full of bargains who sets out a barrow every weekend and has never yet let a customer win.',
    look: { body: '#e8b878', belly: '#fbf0dc', accent: '#c8443a', hat: 'cap', hatCol: '#4a8a5a', extra: 'pack', scale: .92 }, speciality: 'a good bargain',
    when: { weekend: 1 }, stay: 2, haunts: ['harbour', 'plaza', 'green', 'shop', 'ferry'],
    asks: [
      { id: 'stock', kind: 'find', say: "Stock! I need stock. Anything you've picked up: a shell, a bug, a crab, a bit of old treasure. I'll shift it by Sunday night or eat it. I'm joking. I'd sell it first.", thanks: "Lovely bit of merchandise, that. 'One careful owner.' That's you. I'll say you were famous." },
      { id: 'four', kind: 'count', what: 'finds', n: 4, say: "Tell you what, do me a job lot. Four finds, any sort, found from now. I do a mixed tray, penny a pick. People love a mixed tray. They think there's a pearl in it.", thanks: "Four! That's a tray. And between us, there is a pearl in it. There isn't. There might be." },
      { id: 'fish', kind: 'fish', say: "And a fish for the slab. Any fish. A stall without a fish on it at the harbour, people think you're not serious. I'll put a lemon next to it. Classy.", thanks: "Oh, that's handsome. That's going front and centre, on ice, with a little flag in it." }],
    sells: [W('hat', 'v_hatstack'), W('acc', 'v_pedlarpack'), D('f_v_fruitcrates')], gifts: [D('f_v_barrow'), D('f_v_stall')],
    story: [
      "Tuppence by name, and that's my best price, and it's robbery at that. I do the weekend markets. All of them. Don't ask how I'm in two harbours of a Saturday. Trade secret.",
      "I started with one button. Swapped it for two buttons. Swapped them for a spoon. Thirty years on I've a barrow, a stall and a reputation. I've still got the button. I bought it back. Paid over the odds.",
      "I wear all my hats at once so nobody can pinch one. Also I like to be tall. Don't put that about.",
      "You know why I really do it? It isn't the money, I'm useless with money, it goes straight back out on stock. It's that for two days a week, everybody comes and stands in one spot and talks. Take away the stall and they'd all walk straight past each other. I'm not selling oranges. I'm selling the queue.",
      "So here's the stall. The real one, my first, awning and all. I've a newer one, it's got wheels, I'm very grand now. You set this up somewhere and stand behind it, even if there's nothing on it. You watch. Somebody'll stop. Then somebody else. That's a market. That's all it ever was."],
    lines: { hello: ["Roll up! Tuppence is the name, bargains is the game, and you, my friend, have got the look of someone about to be very pleased.", "It's my best customer! I say that to everyone. With you I nearly mean it.", "There you are! I put something by for you. Under the counter. No, I'm not telling you the price yet, enjoy the moment."],
      idle: ["Everything must go! By Sunday night. Then it all comes back next Saturday.", "My cheeks? That's the float. Safest till on the island.", "That one's not for sale. All right, it is. Everything's for sale. Not the button.", "Barnaby and I have an arrangement. He sells what folk need. I sell what they didn't know they wanted."],
      bye: ["That's the weekend! Packing up. Same time Saturday, different rubbish.", "Last orders! Ferry's waiting and so is Monday. Mind how you go."],
      weather: { rain: "Rain! Everything's ten per cent off. It's ten per cent wetter. Seems fair.", sunny: "Sun's out, purses out. I love a fine Saturday.", morning: "Early doors! Best stuff goes first. That's a lie, I hide the best stuff till noon.", cloudy: "Grey day. Good trading. Nobody's at the beach." },
      place: { harbour: "Harbour Square. Best pitch on the island. I paid Skipper Gus in oranges for it.", shop: "Barnaby's a gentleman. Never once undercut me. I've undercut him twice. He pretended not to notice." } } });

  /* =================== real-world seasons: one guest each, here for two spells in their season =================== */
  R.push({ id: 'sprig', name: 'Sprig', animal: 'chipmunk', kind: 'season', about: 'A tiny, tireless gardener who turns up with the first green shoots and plants things faster than anyone can ask her not to.',
    look: { body: '#c88a50', belly: '#f6e8cc', accent: '#6ab85a', hat: 'leaf', hatCol: '#6ab85a', extra: 'apron', scale: .88 }, speciality: 'gardens and growing things',
    when: { realSeason: 0 }, stay: 4, haunts: ['marigold', 'green', 'greatTree', 'nook', 'plaza'],
    asks: [
      { id: 'helper', kind: 'find', ids: ['acorn_beetle', 'lichen_weevil', 'log_cabin_roly', 'dotty_ladybird', 'crumb_ant', 'clover_bumble', 'puddle_snail', 'sapling_inchworm', 'ripple_skater'], say: "A garden needs staff! Small staff. A ladybird, a bumble, a beetle, a roly from under a log. Bring me one and I'll show it round the beds. They never stay, but they tell their friends.", thanks: "Welcome, welcome! That's the radishes, that's the peas, don't eat the peas. Oh, it's eating the peas." },
      { id: 'two', kind: 'count', what: 'bugs', n: 2, say: "Go and net two bugs for me, would you, and tell me what they were sitting on. That's how I know what to plant. Whatever they like, I grow more of. I work for them, really.", thanks: "On that? Really? Right. More of that, then. I'll need a bigger trowel." }],
    sells: [W('hat', 'v_sprout'), D('f_v_raisedbed')], gifts: [W('acc', 'v_wcan'), D('f_v_arbour')],
    story: [
      "I plant things. Everywhere. I've a seed in each cheek at all times and I'm not sure which is which any more. It'll be a nice surprise for both of us.",
      "I buried an acorn when I was a kit and forgot it. Came back three springs later and there was a tree with my name on, as far as I was concerned. I've been forgetting things on purpose ever since.",
      "I can't stay anywhere long enough to see what comes up. Spring moves north and I go with it. So I never know. Three thousand gardens, and I've seen about nine of them in flower.",
      "The arbour's the one thing I ever planted and waited for. Wisteria. Seven years before it flowers. I sat under bare sticks for six springs feeling a right fool. Then the seventh. Oh, the seventh. I'd like you to have it, because you stay. Somebody ought to be there for the seventh spring every year."],
    lines: { hello: ["Hello! Don't step there, I've just planted it. Or there. Stand on the path. I'm Sprig! Is it spring? It's spring.", "You're back! Look, look, that came up since last time. I've no idea what it is. Isn't it grand?", "My best digger! I've a row that needs doing and you've got the knees for it."],
      idle: ["Everything's coming up at once. I can't keep track. I never could.", "That's a weed. No, it's a flower. It's a weed I like. That's all a flower is.", "I've soil in my ears. It's fine. Something'll grow.", "Hear that? That's a bean, thinking about it."],
      bye: ["Spring's moving on and so am I. Water that. No, that. All of it, to be safe.", "Off north! If anything comes up that looks like a mistake, it was on purpose."],
      weather: { rain: "Rain! Free watering! Everybody drink up! I'm talking to the lettuces.", sunny: "Sun on new leaves. You can nearly hear them stretching.", morning: "Morning's when you plant. The ground's still half asleep and doesn't argue.", cloudy: "Grey and mild. Perfect growing weather. Nobody believes me but the peas." },
      place: { marigold: "Somebody planted this whole meadow before I got here. I'm furious. It's lovely.", greatTree: "Now that's what happens if you forget an acorn for long enough." } } });

  R.push({ id: 'lolly', name: 'Lolly', animal: 'sloth', kind: 'season', about: 'An ice-cream seller who pushes her cart very, very slowly through the summer and sees no reason to hurry a good thing.',
    look: { body: '#a89070', belly: '#e8dcc4', accent: '#f2a8c8', hat: 'sun', extra: 'necklace', scale: 1.05 }, speciality: 'ice cream and long afternoons',
    when: { realSeason: 1 }, stay: 4, haunts: ['longStrand', 'reef', 'harbour', 'pierEnd', 'plaza'],
    asks: [
      { id: 'beach3', kind: 'count', what: 'fish', n: 3, water: ['sea', 'reef'], say: "Hey. No rush. But if you happen to catch three fish off the beach or out at Coral Cove... I'd like to hear about it. Whenever. I'll be here. I'm always just about here.", thanks: "Three. Nice. See, you did that at your own speed and it all still happened. That's summer, that is." },
      { id: 'slowpic', kind: 'photo', say: "Could you take my picture? Close up. You don't have to hold still for me. I'm the one thing on this beach that won't blur.", thanks: "Oh, that's lovely. I look like I'm moving. I wasn't. That's clever." }],
    sells: [W('hat', 'v_scoop'), D('f_v_coolbox')], gifts: [W('acc', 'v_lolly'), D('f_v_icecart')],
    story: [
      "I sell ice cream. Slowly. By the time I get to you, you've really thought about what flavour. People thank me for that.",
      "I used to be fast. For a sloth. I ran a tea trolley on a train. Everyone grabbing, nobody tasting. One day I just let the train go without me and stood on the platform till it was quiet.",
      "I've never sold out. Not once. I don't push the cart far enough to meet that many people. But everyone I meet gets the first scoop of the day, because for me it always is.",
      "Somebody dropped a cone, years back. A little one, crying. I gave her mine. And the scoop that fell, I put on my head, to make her laugh. I've made a hat of it since. People think it's a joke. It's the best sale I never made. The cart's yours, if you want it. You don't have to push it anywhere. That's rather the point."],
    lines: { hello: ["Oh... hi. I'm Lolly. Give me a minute. I'm on my way over. There. Hello.", "It's you. I saw you coming about ten minutes ago. I've been looking forward to it.", "Hey, you. Pull up some sand. I was just about to do nothing. Join me."],
      idle: ["Vanilla's not boring. Vanilla's just not in a hurry.", "I've been watching that wave come in since lunch.", "People say 'chill out' like it's a thing you do. It's a thing you stop doing.", "It's melting. That's fine. That's what it's for."],
      bye: ["Summer's wandering off. I'll wander after it. Eventually.", "Bye for now. I'd wave, but by the time I've finished you'll be home."],
      weather: { sunny: "Hot one. Good for business. I'd say that faster but it's too hot.", rain: "Rain. Nobody wants ice cream. So I get to eat it. Every cloud.", evening: "Long light, warm sand, last scoop. This is the bit I push the cart all day for." },
      place: { longStrand: "A long beach. I started at that end this morning. I'm making good time.", reef: "The water's so clear at the cove you can watch the fish not hurrying either." } } });

  R.push({ id: 'bracken', name: 'Bracken', animal: 'wild boar', kind: 'season', about: 'A gruff forager with a soft spot the size of a pumpkin who knows where every nut, berry and mushroom on the island is hiding.',
    look: { body: '#6a4a3a', belly: '#9a7a5a', accent: '#d9822e', hat: 'none', extra: 'basket', scale: 1.15 }, speciality: 'foraging and preserving',
    when: { realSeason: 2 }, stay: 4, haunts: ['greatTree', 'standingStone', 'marshBridge', 'teaHut', 'tuck'],
    asks: [
      { id: 'larder', kind: 'find', ids: ['acorn_beetle', 'woolly_hazel', 'log_cabin_roly', 'driftwood_knot', 'toffee_ramshorn', 'mudpie_crayfish', 'lunchbox_mussel', 'tealeaf_prawn', 'lichen_weevil'], say: "Hmph. I'm putting the larder up for winter. Bring me something off a tree or a log, or out of the river: a crayfish, a mussel, a beetle that knows where the acorns are. And don't crush it.", thanks: "Hm. That's a good one. You've a nose for it. I didn't say that. Take a jar of jam." },
      { id: 'four', kind: 'count', what: 'finds', n: 4, say: "Go and forage. Four finds. Anything. I'm not telling you where. That's the whole point of foraging, nobody tells you where.", thanks: "Four. Hmph. And you didn't ask me once. I respect that more than I'm going to show." }],
    sells: [W('hat', 'v_leafpile'), D('f_v_preserves')], gifts: [W('acc', 'v_trug'), D('f_v_ciderpress')],
    story: [
      "I forage. Don't follow me. I can hear you following me.",
      "Everyone thinks I'm cross. I'm not cross. I've just got one of those faces, and tusks. I gave up correcting people years ago. It keeps the queue down at the blackberries.",
      "I make jam. Three hundred jars a year. I leave them on doorsteps at night so nobody has to say thank you to my face. I can't be doing with it. I go red. You can't tell, under the bristles.",
      "The press was my old dad's. Every autumn the whole wood came to our door with their windfalls and he pressed the lot for nothing, and they'd stand about drinking it and talking. I'd hide in the shed. I wish I hadn't. Put it where folk can bring their apples. And stand outside with them. Don't hide in the shed."],
    lines: { hello: ["Hmph. Bracken. I'm busy. What? No, I've a minute. I've one minute.", "You again. Good. I mean: you again.", "There you are. I found a thing. I kept you half. Don't make a fuss."],
      idle: ["Chestnuts are down. I'm not saying where.", "That mushroom's fine. That one's not. If you can't tell, eat neither.", "I'm not scowling. This is my resting face. The other one's worse.", "Leaves smell best the day after rain. I don't know why I told you that."],
      bye: ["Larder's full. I'm off. There's a jar on your step. Don't mention it. I mean that.", "Hmph. Mind how you go. Wear a scarf."],
      weather: { rain: "Rain. Mushrooms by Thursday. Mark it.", fog: "Fog's good. Nobody can see where I'm digging.", cloudy: "Good grey foraging day. No glare. You can see into the leaf litter.", morning: "Early's when the wood's still got yesterday's secrets lying about." },
      place: { greatTree: "This old tree drops the best acorns on the island. I've told it so. Trees like to be told.", teaHut: "Mirabel takes my blackberry jam for her scones. We don't talk about it. It's an ideal friendship." } } });

  R.push({ id: 'bjarni', name: 'Bjarni', animal: 'yak', kind: 'season', about: 'A shaggy, slow-spoken knitter from the high cold country who winters on the island and keeps a pan of chestnuts hot for anyone passing.',
    look: { body: '#5a4638', belly: '#8a705a', accent: '#c8443a', hat: 'knit', hatCol: '#c8443a', extra: 'scarf', scale: 1.28 }, speciality: 'winter and keeping warm',
    when: { realSeason: 3 }, stay: 4, haunts: ['hotSpring', 'lake', 'plaza', 'inn', 'summit'],
    asks: [
      { id: 'coldfish', kind: 'fish', water: ['lake', 'pond', 'cliff'], say: "In my country we say: a fish from cold sweet water tastes of the mountain. Bring me one. The lake, the pond, the clifftop river. If there is ice, go through it. I will keep the pan hot.", thanks: "Yes. Good. You can smell the snow on it. Sit. Eat chestnuts. Say nothing. That is the best kind of visit." },
      { id: 'four', kind: 'count', what: 'fish', n: 4, say: "Four fish, friend. Any water. In winter each one is worth two, because your hands are cold. So I ask for four and I count it eight.", thanks: "Four. Eight. Your fingers are blue. Give them here. There. Yak wool. Nothing is warmer. I have asked."},
    ],
    sells: [W('hat', 'v_ushanka'), D('f_v_brazier')], gifts: [W('acc', 'v_muffler'), D('f_v_icefish')],
    story: [
      "I am Bjarni. I come down from the high country when the passes close. I bring wool. I bring chestnuts. I do not bring conversation, but I am told I am restful.",
      "Up there the winter is nine months. You learn that cold is not the enemy. Hurry is the enemy. A yak who hurries in snow is a yak who falls in a hole.",
      "I knit when I think. One row, one thought. This is why the scarves are long. I have had a great many thoughts and most of them were about soup.",
      "Each winter I carve one fish from the lake ice, to say thank you for the ones the lake gave. By spring it has gone back to water. This I like. But this year I carved one in ice that will not melt. I do not know how. It only happened. I think it wishes to stay with someone. I think that someone is you."],
    lines: { hello: ["Hm. Hello. I am Bjarni. I am large. Do not worry. Come and stand where it is warm.", "Friend. You are cold. I can see. Here: chestnuts. Hold them first, eat them second.", "Ah. It is you. Good. I have kept your place by the fire. Nobody else was allowed it."],
      idle: ["Snow is only rain that has learned patience.", "I have dropped a stitch. It is all right. It will be a feature.", "In the high country we do not say 'cold'. We say 'more wool'.", "Listen. The lake is singing. Ice does that. It is not sad. It only sounds it."],
      bye: ["The passes open. I go up. Keep the brazier lit one more week. It likes to be useful.", "Until the next snow, friend. Wear the scarf. All of it."],
      weather: { snow: "Now it is a proper day. Look how everything has gone quiet to watch.", rain: "Rain in winter. Hm. In my country this is called a mistake.", sunny: "Sun on snow. Too bright. I close one eye and then the other. I take turns.", night: "Long night. Good. More time for the fire to say what it has to say." },
      place: { hotSpring: "Hot water in cold air. Yuzu understands. We have sat here two hours and said four words. Perfect.", lake: "When the lake freezes you can walk out and knock. Sometimes something knocks back." } } });

  /* ---------- the self-check: every problem as a line of text, empty when all is well ---------- */
  var KINDS = { regular: 1, event: 1, holiday: 1, season: 1, weekend: 1 }, EVENTS = { festival: 1, derby: 1, meteor: 1, goldenhour: 1, run: 1 };
  var ASKS = { fish: 1, find: 1, count: 1, photo: 1 }, FIND_KINDS = { shell: 1, bug: 1, creature: 1, treasure: 1 };
  function placeOK(name) {
    var Wd = window.NNWorld; if (Wd && Wd.place) { try { return !!Wd.place(name); } catch (e) { return false; } }
    var S = (window.NN_WORLDDATA && NN_WORLDDATA.SPOTS) || null; if (!S) return null;        // cannot tell yet
    return !!(S[name] && typeof S[name].x === 'number') || !!(S.homes && S.homes[name]);
  }
  function itemOK(key) {
    var k = String(key).split(':');
    if (k[0] === 'decor') { var I = window.NN_DECORINFO; if (!I) return null; var d = I.byId[k[1]]; return !!d && d.src === 'visitor' ? d : false; }
    if (k[0] === 'wear') { var Wr = window.NNActors && NNActors.WEAR; if (!Wr) return null; var L = Wr[k[1]] || []; for (var i = 0; i < L.length; i++) if (L[i].id === k[2]) return L[i].src ? L[i] : false; return false; }
    return false;
  }
  function check() {
    var out = [], seen = {}, used = {}, FISH = {}, FINDS = {}, WATERS = {}, haveFish = !!(window.NN_FISH && NN_FISH.length), haveFinds = !!(window.NN_FINDS && NN_FINDS.length);
    (window.NN_FISH || []).forEach(function (f) { FISH[f.id] = f; WATERS[f.water] = 1; }); (window.NN_FINDS || []).forEach(function (f) { FINDS[f.id] = f; });
    var arr = function (v) { return v == null ? [] : Array.isArray(v) ? v : [v]; }, str = function (s) { return typeof s === 'string' && s.length > 0; };
    R.forEach(function (v) {
      var p = function (m) { out.push((v.id || '(no id)') + ': ' + m); };
      if (!str(v.id) || !/^[a-z][a-z0-9_]*$/.test(v.id)) p('id must be lower_snake'); else if (seen[v.id]) p('id used twice'); seen[v.id] = 1;
      ['name', 'animal', 'about', 'speciality'].forEach(function (k) { if (!str(v[k])) p('missing ' + k); });
      if (!KINDS[v.kind]) p('unknown kind ' + v.kind);
      var L = v.look || {}; ['body', 'belly', 'accent'].forEach(function (k) { if (!/^#[0-9a-f]{6}$/i.test(L[k] || '')) p('look.' + k + ' must be a colour'); }); if (!str(L.hat)) p('look.hat missing (use "none")'); if (!str(L.extra)) p('look.extra missing (use "none")'); if (!(L.scale >= .7 && L.scale <= 1.5)) p('look.scale must be .7 to 1.5');
      var w = v.when || {};
      if (v.kind === 'regular') { if (!Array.isArray(w.every) || w.every.length !== 2 || !(w.every[0] > 0) || !(w.every[1] >= w.every[0])) p('when.every must be [minDays, maxDays]'); }
      else if (v.kind === 'event') { if (!EVENTS[w.event]) p('unknown event ' + w.event); }
      else if (v.kind === 'holiday') { var d = w.date || {}; if (!(d.easter || (d.m >= 1 && d.m <= 12 && (d.d >= 1 && d.d <= 31 || (d.nth != null && d.dow >= 0 && d.dow <= 6))))) p('when.date is not a date'); if (!(w.before >= 0) || !(w.after >= 0)) p('when.before / when.after missing'); }
      else if (v.kind === 'season') { if ([0, 1, 2, 3].indexOf(w.realSeason) < 0) p('when.realSeason must be 0..3'); }
      else if (v.kind === 'weekend') { if (!w.weekend) p('when.weekend missing'); }
      if (!(v.stay >= 1)) p('missing stay');
      if (!Array.isArray(v.haunts) || !v.haunts.length) p('no haunts'); else v.haunts.forEach(function (h) { if (placeOK(h) === false) p('unknown place ' + h); });
      if (!Array.isArray(v.asks) || !v.asks.length) p('no asks');
      var askIds = {}; arr(v.asks).forEach(function (a) {
        var q = function (m) { p('ask ' + (a && a.id) + ': ' + m); }; if (!a || !str(a.id)) return p('an ask without an id'); if (askIds[a.id]) q('id used twice'); askIds[a.id] = 1;
        if (!ASKS[a.kind]) q('unknown kind ' + a.kind); if (!str(a.say)) q('missing say'); if (!str(a.thanks)) q('missing thanks');
        if (a.kind === 'count') { if (!(a.n > 0)) q('missing n'); if (['fish', 'bugs', 'finds'].indexOf(a.what) < 0) q('what must be fish, bugs or finds'); }
        if (a.findKind && !FIND_KINDS[a.findKind]) q('unknown findKind ' + a.findKind);
        if (a.rarity != null && !(a.rarity >= 1 && a.rarity <= 5)) q('rarity must be 1..5');
        var fishy = a.kind === 'fish' || (a.kind === 'count' && a.what === 'fish');
        if (haveFish) arr(a.water).forEach(function (wt) { if (!WATERS[wt]) q('unknown water ' + wt); });
        arr(a.ids).forEach(function (id) { if (fishy ? haveFish && !FISH[id] : haveFinds && !FINDS[id]) q('unknown ' + (fishy ? 'fish ' : 'find ') + id); if (id === 'the_big_one') q('the Big One cannot be asked for'); });
        /* can it be met in every island season? (a fish that needs a special way of fishing, or a rod past the second, does not count) */
        if (fishy && haveFish) { var ws = arr(a.water), ids = arr(a.ids); ANY.forEach(function (s) { var ok = (window.NN_FISH || []).some(function (f) { return f.id !== 'the_big_one' && !f.need && f.rod <= 2 && f.seasons.indexOf(s) >= 0 && (!ws.length || ws.indexOf(f.water) >= 0) && (!a.rarity || f.rarity >= a.rarity) && (!a.minCm || f.size[1] >= a.minCm) && (!ids.length || ids.indexOf(f.id) >= 0); }); if (!ok) q('cannot be met in island season ' + s); }); }
        if ((a.kind === 'find' || (a.kind === 'count' && a.what === 'finds')) && haveFinds) { var fi = arr(a.ids); ANY.forEach(function (s) { var ok = (window.NN_FINDS || []).some(function (f) { return f.seasons.indexOf(s) >= 0 && (!a.findKind || f.kind === a.findKind) && (!a.rarity || f.rarity >= a.rarity) && (!fi.length || fi.indexOf(f.id) >= 0); }); if (!ok) q('cannot be met in island season ' + s); }); }
      });
      ['sells', 'gifts'].forEach(function (k) { if (!Array.isArray(v[k]) || !v[k].length) return p('no ' + k); v[k].forEach(function (key) {
        var it = itemOK(key); if (it === false) p(k + ': unknown or not a visitor piece: ' + key); else if (it && it.from !== v.id) p(k + ': ' + key + ' belongs to ' + it.from);
        if (used[key]) p(key + ' is also listed by ' + used[key]); used[key] = v.id; if (k === 'sells' && it && !(it.price > 0)) p('sells ' + key + ' but it has no price'); }); });
      if (!Array.isArray(v.story) || v.story.length < 2 || !v.story.every(str)) p('story needs at least two passages');
      var Ls = v.lines || {}; ['hello', 'idle', 'bye'].forEach(function (k) { if (!Array.isArray(Ls[k]) || !Ls[k].length || !Ls[k].every(str)) p('lines.' + k + ' missing'); });
      if (Ls.place) Object.keys(Ls.place).forEach(function (h) { if (placeOK(h) === false) p('lines.place: unknown place ' + h); });
    });
    /* every visitor piece in the wardrobe and the catalogue belongs to somebody on the roster */
    var Wr = window.NNActors && NNActors.WEAR; if (Wr) ['hat', 'body', 'acc'].forEach(function (slot) { (Wr[slot] || []).forEach(function (it) { if (it.from && !used['wear:' + slot + ':' + it.id]) out.push('wear:' + slot + ':' + it.id + ' is brought by nobody'); if (it.from && !seen[it.from]) out.push('wear:' + slot + ':' + it.id + ': no visitor called ' + it.from); }); });
    (window.NN_DECOR || []).forEach(function (d) { if (d.src === 'visitor') { if (!used['decor:' + d.id]) out.push('decor:' + d.id + ' is brought by nobody'); if (!seen[d.from]) out.push('decor:' + d.id + ': no visitor called ' + d.from); } });
    return out;
  }

  var byId = {}; R.forEach(function (v) { byId[v.id] = v; });
  window.NN_VISITORS = { roster: R, byId: byId, check: check,
    /* every item key a visitor carries, with how it is come by: { key: { from, how: 'buy' | 'earn', best } } */
    pieces: function () { var o = {}; R.forEach(function (v) { v.sells.forEach(function (k) { o[k] = { from: v.id, how: 'buy', best: false }; }); v.gifts.forEach(function (k, i) { o[k] = { from: v.id, how: 'earn', best: i === v.gifts.length - 1 }; }); }); return o; } };
})();
