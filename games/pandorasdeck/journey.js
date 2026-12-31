'use strict';
/* ============ Pandora's Deck: the journey ============
   The campaign. Pandora's box has opened and the creatures have scattered: you win them back land by land.
   A land = one family: four stops, then a guardian who breaks one rule (mods, see rules.js) and holds a card you can only win from them.
   Each opponent is one of the cards, so their portrait is that card's picture. Beating a stop adds that opponent to free play.
   PD.LANDS (in order), PD.FOES (by id), PD.LORE (the journal: where a creature comes from, and one true thing from its folklore). */
(function (root) {
  const PD = root.PD, { BY, CARDS } = PD;
  /* a legal deck around one family, a second family for spice, and cards that must be in it */
  function build(fam, splash, must, max, one = []) {
    const v = c => c.w - c.n * .55 + (c.fam === fam ? 2.2 : c.fam === 'any' ? .4 : 0);
    must = must.concat(one); const pool = CARDS.filter(c => !c.from && !must.includes(c.id) && (c.fam === fam || c.fam === splash || c.fam === 'any') && (!max || c.n <= max)).sort((a, b) => v(b) - v(a)).flatMap(c => [c.id, c.id]);
    const d = must.flatMap(i => one.includes(i) ? [i] : [i, i]); d.push(...pool.splice(0, 20 - d.length));
    for (let g = 0; g < 80 && PD.points(d) > 60; g++) {
      let hi = -1; d.forEach((x, k) => { if (!must.includes(x) && (hi < 0 || BY[x].n > BY[d[hi]].n)) hi = k; });
      let lo = -1; pool.forEach((x, k) => { if (lo < 0 || BY[x].n < BY[pool[lo]].n) lo = k; });
      if (hi < 0 || lo < 0 || BY[pool[lo]].n >= BY[d[hi]].n) break; const out = d[hi]; d[hi] = pool.splice(lo, 1)[0]; pool.push(out);
    }
    return d;
  }
  const the = n => /^(Siren|Minotaur|Sphinx|Draugr|Kraken|Frost|World|Selkie|Banshee|Causeway|Tanuki|Kappa|Tengu|Oni|Clever|Mmoatia|Sasabonsam|Moongazer)/.test(n) ? 'The ' + n : n;
  const lc = n => n.replace(/^The /, 'the ');
  const RULE = {   // [short label for the table, how Pandora explains it]
    star: n => ['Their abilities go first', `${n} always has the star: their abilities happen before yours, every round.`],
    lead: (n, k) => [`Head start: ${k}`, `${n} starts every round ${k} point${k > 1 ? 's' : ''} ahead.`],
    boost: (n, k) => [`Their cards arrive +${k}`, `Every card ${lc(n)} plays arrives with +${k}.`],
    noflip: n => ["Their cards can't be flipped", `None of ${lc(n)}'s cards can be flipped.`],
    stayAll: n => ['All their cards Stay', `Every card ${lc(n)} plays has Stay.`],
    feed: n => ['Your big cards feed them', `Whenever you play a card printed 5 or more, the card ${lc(n)} plays gets +2.`],
    hands: (n, k) => [`You start with ${k[0]} cards`, `You start with ${k[0]} cards in hand. ${n} starts with ${k[1]}.`],
    pre: (n, k) => ['', `${n} starts with ${k.map(i => BY[i].name).join(' and ')} already on the table.`],
    fix: (n, k) => ['', { 'big-2': 'The Labyrinth rule is always on here: cards printed 5 or more get -2.', 'small+2': 'The Crossroads rule is always on here: cards printed 2 or less get +2.', noflip: 'This whole place is a Fairy Ring: no card can be flipped.' }[k] + ' No Place can change it.']
  };
  function foe(card, splash, mods, lv, say, o = {}) {
    const name = the(BY[card].name), k = Object.keys(mods)[0], r = k ? RULE[k](name, mods[k]) : ['', ''];
    return { id: (o.boss ? 'g_' : 's_') + card, card, name, hi: say[0], win: say[1], lose: say[2], mods: k ? mods : null, lv, boss: !!o.boss, hint: o.hint || '', short: r[0], twist: r[1],
      deck: build(o.fam || BY[card].fam, splash, [card], o.max, o.one) };
  }
  const LANDS = [
    { id: 'greece', name: 'Greece', sub: 'The sunlit isles', say: 'First stop, Greece. Mind the statues. Some of them used to be people.', stops: [
      foe('siren', 'celtic', {}, 0, ['Oh good, an audience! Sit close to the rocks.', 'Fine. But you hummed along. I saw you.', "Thank you! I'm here all week. So are you, now."]),
      foe('perseus', 'norse', { star: 1 }, 0, ["I'm a hero, so I go first. It's in the rules. My rules.", "A hero knows when he's beaten. Don't tell anyone.", 'Another glorious victory! Someone write that down.']),
      foe('minotaur', 'japan', { fix: 'big-2' }, 0, ["Welcome to my maze. No, I don't know the way out either.", 'You found the way through! Could you show me?', 'Lost again? Left, left, right. Or was it right, left...'], { max: 4 }),
      foe('medusa', 'anansi', { pre: ['hydra'] }, 0, ['Look me in the eyes and say that.', "Hmph. You didn't even blink.", "You'll make a lovely statue. Very lifelike."]) ],
      boss: foe('sphinx', 'japan', { noflip: 1 }, 1, ["Answer my riddle. What can't be flipped, and is about to win?", "Correct. I hate it when they're correct.", 'Wrong answer. The answer was me.'], { boss: 1, hint: "Flipping won't work on her, and her own Sphinx card flips anything printed 3 or less. Build your deck around cards printed 4 or more." }) },
    { id: 'north', name: 'The Norse north', sub: 'Fjords and frost', say: "The north! Wrap up warm, and don't feed the squirrel. He gossips.", stops: [
      foe('squirrel', 'greek', {}, 1, ['Psst! The serpent said something VERY rude about you.', "I'm telling everyone you cheated. Kidding! Mostly.", 'Wait till the eagle hears about this!']),
      foe('draugr', 'celtic', { lead: 1 }, 1, ["I've sat on this treasure for nine hundred years. I'm ahead.", 'Rest, at last. Wake me in a century.', 'Mine. All mine. Shut the door on your way out.']),
      foe('kraken', 'japan', { star: 1 }, 1, ['Is that a boat? I love boats. Crunchy.', "Glub. I'm going back down to sulk.", 'Down you go! Mind the tentacles.']),
      foe('giant', 'anansi', { pre: ['giant'] }, 2, ["I got here early. I'm already standing on the table.", 'Brr. Beaten by something that small?', 'Ha! You fought well, for a snowflake.']) ],
      boss: foe('serpent', 'celtic', { boost: 1 }, 2, ["I go all the way round the world. Sit anywhere. You're still inside me.", 'You tied me in a knot! Rude. Impressive, but rude.', 'Round and round we go. Again?'], { boss: 1, hint: 'Every card she plays arrives with +1. The Japanese cards love that: Kitsune copies her big numbers, Tengu swaps with them, and Baku eats the extra.' }) },
    { id: 'isles', name: 'The Celtic isles', sub: 'Green hills, old stones', say: "The green isles. If you hear a wail, that's the Banshee being friendly.", stops: [
      foe('selkie', 'norse', {}, 1, ["Don't mind the seal skin. I'm only ashore for one game.", 'Lovely game. Back to the sea with me!', 'I win! I might stay ashore a little longer.']),
      foe('cusith', 'greek', { fix: 'noflip' }, 1, ["Woof. That's one bark. You don't want to hear three.", 'Good game. You may scratch behind one ear.', 'Woof. Woof. Woof. That was three.']),
      foe('banshee', 'japan', { star: 1 }, 2, ["I'M NOT SHOUTING. THIS IS MY NORMAL VOICE.", "OH. WELL DONE. I'M VERY HAPPY FOR YOU.", 'AAAAAH! SORRY. THAT WAS A HAPPY ONE.']),
      foe('causeway', 'anansi', { pre: ['causeway'] }, 2, ['I built a road across the sea to pick this fight.', "Right. I'm building the road back. Don't follow me.", "And that's why you don't cross a giant."]) ],
      boss: foe('balor', 'norse', { stayAll: 1 }, 2, ["Don't make me open the big eye.", 'My eye! Well, my pride. Same size.', 'I barely had to look at you.'], { boss: 1, hint: "All his cards Stay, round after round. The Banshee's wail takes Stay away, and a flipped card always leaves the table." }) },
    { id: 'japan', name: 'Japan', sub: 'Lanterns and mountains', say: 'Japan. Be polite, bow to the Kappa, and check every teapot twice.', stops: [
      foe('tanuki', 'celtic', {}, 1, ['This leaf on my head? Never seen it before.', 'You saw through me! Was it the tail?', 'I was the teapot all along!']),
      foe('kappa', 'greek', { lead: 1 }, 1, ["Bow first. It's only polite. Lower. Lower...", 'You made me spill my water! Unfair!', 'Not a drop spilled. Cucumber?']),
      foe('tengu', 'norse', { star: 1 }, 2, ['I have trained on this mountain for 300 years. And you?', 'Hm. Your form is poor, yet you win. Teach me.', 'As expected. Come back in 300 years.']),
      foe('oni', 'anansi', { pre: ['oni'] }, 2, ['ME FIRST. ME BIG. ME ALREADY ON TABLE.', 'No fair! You threw beans, didn\'t you?', 'ONI WIN. ONI ALWAYS WIN. MOSTLY.']) ],
      boss: foe('orochi', 'greek', { feed: 1 }, 2, ['Eight heads. We took a vote. You lose, seven to one.', 'Seven of us blame the eighth.', "All eight heads are laughing. It's very loud."], { boss: 1, hint: 'Your big cards make her stronger, so leave anything printed 5 or more at home. A Greek deck that flips her copycats does well.' }) },
    { id: 'forest', name: "Anansi's forest", sub: 'Where the stories live', say: "Anansi's forest. Everyone here is cleverer than they look. Especially the slow one.", stops: [
      foe('tortoise', 'celtic', {}, 1, ["No hurry. I've already won. You just haven't noticed yet.", 'Hm. I may have been too slow this time.', 'Slow and steady. I did warn you.']),
      foe('mmoatia', 'japan', { fix: 'small+2' }, 2, ["You're tall. Everything tall is silly here. Small is best.", 'Whistle whistle! You can come back, tall one.', 'Small wins! Small always wins!'], { max: 4 }),
      foe('sasabonsam', 'greek', { star: 1 }, 2, ['I was just hanging around. Literally. Boo.', "Fine. I'll go and hang somewhere else.", 'Got you! Did you jump? You jumped.']),
      foe('moongazer', 'norse', { pre: ['moongazer'] }, 2, ["Shh. I'm looking at the moon. I can play without looking.", "You blocked my view. That's cheating.", 'Hm? Did we play? I was watching the moon.']) ],
      boss: foe('tiger', 'greek', { hands: [4, 5] }, 2, ['All the stories were mine once. I want them back, starting with yours.', 'Take it. Tell it well. Better than the spider does.', "This one's called Tiger Wins. It's my favourite."], { boss: 1, hint: 'You start a card short, so every card has to count. A Greek deck that flips his best cards works well against him.' }) },
    { id: 'box', name: 'The bottom of the box', sub: 'One thing never flew out', say: 'The bottom of my box. One thing never flew out. Let us go and ask her nicely.', stops: [],
      boss: foe('hope', 'greek', { lead: 1 }, 2, ["It's loud out there. I think I'll stay in the box, thanks.", "All right. I'll come with you. Hold my hand?", 'See? Safer in here. Try again, though. Please?'], { boss: 1, fam: 'any', one: ['sphinx', 'serpent', 'balor', 'orochi', 'tiger'], hint: "Hope carries every guardian's card, and her Sphinx flips anything printed 3 or less. Bring cards printed 4 or more, and Steadfast ones like Cerberus." }) }
  ];
  const FOES = {}; LANDS.forEach((l, k) => { l.all = l.stops.concat(l.boss); l.all.forEach((f, j) => { f.land = l.id; f.k = k; f.j = j; FOES[f.id] = f; }); });

  const LORE = {
    medusa: ['Greece', 'A Gorgon with snakes for hair. One look from her turned people to stone, so Perseus watched her reflection in his shield.'],
    hydra: ['Greece', 'The water serpent of Lerna. Cut off one head and two grew back, which gave Heracles a very long day.'],
    minotaur: ['Greece', 'Half man, half bull, kept at the centre of the Labyrinth on the island of Crete.'],
    perseus: ['Greece', 'The hero who beat Medusa, with winged sandals and a shield polished like a mirror.'],
    siren: ['Greece', 'Their singing drew sailors onto the rocks. Odysseus had himself tied to the mast so he could listen safely.'],
    cerberus: ['Greece', 'The three-headed hound at the gate of the underworld. He let everyone in and nobody out.'],
    chimera: ['Greece', 'A fire-breathing lion with a goat\'s head on its back and a snake for a tail, beaten by Bellerophon riding Pegasus.'],
    sphinx: ['Greece', 'A winged lion with a woman\'s head who asked travellers a riddle outside Thebes. Oedipus was the one who solved it.'],
    cyclops: ['Greece', 'One-eyed giants. Odysseus escaped the Cyclops Polyphemus by telling him his name was Nobody.'],
    wolf: ['Norse lands', 'In Norse myth the wolf Hati chases the moon across the sky every night, and his brother Skoll chases the sun.'],
    maiden: ['Norse lands', 'The old sagas tell of shield-maidens, women who chose to fight as warriors.'],
    giant: ['Norse lands', 'The frost giants lived in icy Jotunheim and were forever quarrelling with their neighbours.'],
    draugr: ['Norse lands', 'In the sagas a draugr is one of the restless dead, who sits in his burial mound guarding his treasure.'],
    squirrel: ['Norse lands', 'Ratatoskr runs up and down the world tree, carrying insults between the eagle at the top and the serpent at the roots.'],
    troll: ['Scandinavia', 'Trolls under bridges come from Scandinavian folk tales, most famously The Three Billy Goats Gruff from Norway.'],
    kraken: ['Norway', 'Sailors told of a sea monster so huge that crews mistook it for an island.'],
    serpent: ['Norse lands', 'Jormungand, the serpent so long that it circles the whole world and holds its own tail in its mouth.'],
    sleipnir: ['Norse lands', 'An eight-legged horse, the fastest there has ever been.'],
    greenman: ['Britain and Europe', 'A face made of leaves, carved into the stone and wood of hundreds of old churches.'],
    selkie: ['Scotland and Ireland', 'Seals who can take off their skins and walk on land as people. Hide the skin and they cannot go home.'],
    cusith: ['Scottish Highlands', 'A fairy hound the size of a young bull, with shaggy green fur. It barks three times, and you should be indoors by the third.'],
    banshee: ['Ireland', 'The bean sidhe, a spirit whose wailing warns a family that sad news is coming.'],
    salmon: ['Ireland', 'A salmon that ate the hazelnuts of wisdom. Young Fionn burnt his thumb cooking it, sucked the thumb, and knew everything.'],
    rowan: ['Scotland and Ireland', 'People planted a rowan by the door to keep bad luck and mischief away.'],
    causeway: ['Ireland', 'The giant Fionn mac Cumhaill is said to have built the Giant\'s Causeway to walk over and fight a Scottish giant.'],
    balor: ['Ireland', 'King of the Fomorians. His one great eye ruined whatever it looked at, and it took four men to lift the lid.'],
    wisp: ['Britain and Ireland', 'A flickering light seen over marshes at night, said to lead travellers off the safe path.'],
    kitsune: ['Japan', 'Foxes that grow wiser with age, gaining tails as they go, up to nine. They love to change shape.'],
    tanuki: ['Japan', 'A raccoon dog and cheerful trickster. It puts a leaf on its head to change shape, often into a teapot.'],
    kappa: ['Japan', 'A river imp with a dish of water on its head. Bow to it and it bows back, spilling the water and its strength. It loves cucumbers.'],
    tengu: ['Japan', 'Winged mountain spirits with long noses, said to be masters of the sword.'],
    kasa: ['Japan', 'An old umbrella that comes to life after a hundred years, with one eye and one leg to hop on.'],
    baku: ['Japan', 'A gentle creature that eats bad dreams. Children can call on it after a nightmare.'],
    oni: ['Japan', 'Horned ogres with iron clubs. Every spring, families throw roasted beans to chase them out of the house.'],
    orochi: ['Japan', 'A serpent with eight heads and eight tails, beaten after it was tricked into drinking eight tubs of sake and fell asleep.'],
    nekomata: ['Japan', 'A cat that has grown so old its tail has split in two. It walks on its hind legs when nobody is looking.'],
    anansi: ['Ghana and the Caribbean', 'The spider trickster of the Akan people, who won all the world\'s stories from the sky. His tales crossed the ocean to the Caribbean.'],
    tortoise: ['West Africa', 'In stories told across West Africa, the slow tortoise beats faster and stronger animals by out-thinking them.'],
    moongazer: ['Guyana', 'A towering figure who stands astride the road on bright nights, staring up at the moon.'],
    mmoatia: ['Ghana', 'Forest little people of Akan stories, with feet that point backwards. Anansi caught one using a sticky doll.'],
    papabois: ['Trinidad and Tobago', 'The old father of the forest, with leaves in his beard, who protects the animals from hunters.'],
    ninki: ['The Gambia', 'A dragon-like creature said to live deep in the swamps and rivers of West Africa.'],
    sasabonsam: ['Ghana', 'A bat-winged creature with iron teeth that hangs from tall trees and catches hunters with its feet.'],
    tiger: ['The Caribbean', 'In Caribbean tellings, every story once belonged to Tiger, until Anansi tricked him and they became Anansi stories.'],
    chick: ['The Bahamas', 'An owl-like creature of Andros Island. Treat it kindly and it brings you good luck.'],
    labyrinth: ['Greece', 'The maze built by the inventor Daedalus. Theseus found his way out by following a ball of thread.'],
    fairyring: ['Britain and Europe', 'A ring of mushrooms in the grass, said to mark where the fairies danced. Stepping inside was thought unlucky.'],
    crossroads: ['Around the world', 'In stories everywhere, a crossroads is where worlds meet and bargains are made.'],
    apple: ['Around the world', 'Golden apples turn up in Greek, Norse, Irish and Slavic tales, and somebody always wants to steal them.'],
    box: ['Greece', 'In the oldest telling it was a jar, not a box. When Pandora opened it, every trouble flew out into the world.'],
    stones: ['Britain and Ireland', 'Great stone circles thousands of years old. Folk tales say some are dancers who were turned to stone.'],
    hope: ['Greece', 'When all the troubles had flown out of Pandora\'s jar, one thing was left at the bottom: Hope.']
  };
  Object.assign(PD, { LANDS, FOES, LORE, build });
})(typeof window === 'undefined' ? globalThis : window);
