'use strict';
/* ============ Pandora's Deck: rivals, lessons, starter deck ============
   Each rival teaches ONE new idea in a lesson with lent decks, then becomes an opponent with their own real deck.
   tips: r<round>t<turn> = before you pick that turn; any other key = the first time that kind of step happens (see rules.js step kinds).
   A tip is [text, optional thing to point at]. */
(function (root) {
  const D = root.PD.deck;
  const RIVALS = [
    { id: 'wren', name: 'Wren', role: 'The new apprentice', title: 'Pick and reveal', teach: 'Highest total wins',
      hi: "I'm new here too. Let's learn together!", win: 'You got me! That was fun.', lose: 'I won one? I won one!',
      deck: D({ minotaur: 1, siren: 2, hydra: 1, squirrel: 2, maiden: 1, cusith: 2, selkie: 1, salmon: 1, tortoise: 1, moongazer: 1, mmoatia: 1, kappa: 1, tanuki: 1, apple: 2, box: 2 }),
      lesson: { rounds: 1, plain: true, first: 0,
        mine: D({ minotaur: 2, wolf: 2, cerberus: 2, siren: 2, greenman: 2, medusa: 2, squirrel: 2, cusith: 2, kappa: 2, tanuki: 2 }), my: ['cerberus', 'siren', 'greenman', 'wolf', 'medusa', 'minotaur'],
        theirs: D({ cerberus: 1, siren: 2, wolf: 2, greenman: 2, squirrel: 2, cusith: 2, kappa: 2, tanuki: 2, salmon: 2, rowan: 2, apple: 1 }), their: ['siren', 'greenman', 'squirrel', 'salmon', 'cusith', 'kappa'],
        tips: { r1t1: [["Welcome! I'm Pandora, and this is my deck. Don't worry, I'll teach you one small thing at a time."], ['These are your cards. The number in the corner is how much each one is worth.', '#hand'], ['Tap a card to lift it, then tap Play. Wren is choosing in secret too.', '#hand']],
          reveal: [['Both cards turn over at the same moment. Neither of you could see it coming!']],
          r1t2: [['These are your totals. After three cards each, the higher total wins.', '#me .sc'], ['You also drew a new card. You get one every turn.', '#hand']],
          r1t3: [['Last card. Make it a good one!']] } } },
    { id: 'kofi', name: 'Kofi', role: 'The storyteller', title: 'Cards that do things', teach: 'Arrive, and best of three',
      hi: 'Sit, sit. Every card has a story.', win: 'Ha! A fine ending.', lose: 'The spider wins again.',
      deck: D({ anansi: 2, tortoise: 2, moongazer: 1, mmoatia: 2, papabois: 2, ninki: 2, sasabonsam: 2, apple: 2, box: 2, crossroads: 2, siren: 1 }),
      lesson: { first: 0,
        mine: D({ siren: 2, squirrel: 2, minotaur: 2, mmoatia: 2, tortoise: 2, kraken: 2, apple: 2, box: 2, tanuki: 1, ninki: 1, kappa: 2 }), my: ['squirrel', 'siren', 'minotaur', 'mmoatia', 'tortoise', 'kraken', 'apple'],
        theirs: D({ siren: 2, squirrel: 2, tortoise: 2, mmoatia: 2, apple: 2, box: 2, ninki: 1, moongazer: 1, kappa: 2, minotaur: 1, kraken: 1, sasabonsam: 1, tanuki: 1 }), their: ['siren', 'apple', 'squirrel', 'moongazer', 'box'],
        tips: { r1t1: [['New idea: some cards do something when they are revealed. That is called Arrive.'], ['Tap a card and read what it does down here before you play it.', '#info']],
          up: [['An ability at work! Tap any card on the table to see why its number changed.']],
          r1t3: [['This is a full match now: win two rounds out of three.', '#me .pips']],
          r2t1: [['New round, clean table. But look: you kept your hand. Cards you save now can win a later round.', '#hand']] } } },
    { id: 'thea', name: 'Thea', role: 'The sculptor', title: 'Flipping', teach: 'Turn their best card face down',
      hi: 'Careful. My work tends to stare back.', win: 'Chiselled to pieces. Well played.', lose: 'Set in stone, I am afraid.',
      deck: D({ medusa: 2, hydra: 1, minotaur: 1, perseus: 2, siren: 2, cerberus: 2, chimera: 2, apple: 2, box: 2, crossroads: 2, kitsune: 1, tanuki: 1 }),
      lesson: { first: 0,
        mine: D({ medusa: 2, perseus: 2, chimera: 2, siren: 2, minotaur: 2, hydra: 2, squirrel: 2, apple: 2, box: 2, tortoise: 2 }), my: ['medusa', 'minotaur', 'siren', 'perseus', 'squirrel', 'chimera', 'hydra'],
        theirs: D({ minotaur: 2, siren: 2, hydra: 2, chimera: 1, medusa: 1, perseus: 1, apple: 2, squirrel: 2, box: 2, mmoatia: 2, kraken: 2, tortoise: 1 }), their: ['minotaur', 'siren', 'squirrel', 'kraken', 'apple', 'perseus'],
        tips: { r1t1: [['Meet Medusa. Her stare flips a card face down: no number, no ability.', '#hand'], ['A big card is a big target. Play Medusa when they have something worth flipping.']],
          flip: [['Flipped! That card counts for nothing now.']],
          r1t2: [['See the small star? That player\'s abilities happen first this round. It swaps every round.', '.star.on']],
          r2t1: [['Some cards answer a flip. Hydra grows a new head, so she likes being a target.']] } } },
    { id: 'rowan', name: 'Rowan', role: 'The gardener', title: 'Cards that stay', teach: 'Stay, and saving your best',
      hi: 'No rush. Good things take root.', win: 'Pulled me up by the roots!', lose: 'Slow and steady, friend.',
      deck: D({ greenman: 2, selkie: 2, cusith: 2, banshee: 2, salmon: 2, rowan: 2, causeway: 1, apple: 2, box: 2, medusa: 2, minotaur: 1 }),
      lesson: { first: 0,
        mine: D({ greenman: 2, cusith: 2, salmon: 2, rowan: 2, selkie: 2, causeway: 2, medusa: 2, siren: 2, apple: 2, box: 2 }), my: ['greenman', 'cusith', 'siren', 'causeway', 'salmon', 'rowan', 'selkie'],
        theirs: D({ cusith: 2, selkie: 2, salmon: 2, greenman: 1, causeway: 2, banshee: 1, siren: 2, apple: 2, squirrel: 2, box: 2, tortoise: 2 }), their: ['cusith', 'siren', 'squirrel', 'selkie', 'apple'],
        tips: { r1t1: [['Cards with this leaf have Stay. They are still on the table next round, scoring all over again.', '#hand'], ['Green Man is tiny now, but he grows every round. Try planting him early.', '#hand']],
          r1t3: [['Behind? You can let a round go. Play something small and keep your best for the next two.']],
          newround: [['Your Stay cards are already here, so you start ahead. Everything else was cleared away.', '#mrow']] } } },
    { id: 'sigrun', name: 'Sigrun', role: 'The sea captain', title: 'Combos', teach: 'Families that work together',
      hi: 'My crew against yours!', win: 'A worthy crew. I salute you.', lose: 'The pack hunts together!',
      deck: D({ wolf: 2, maiden: 2, giant: 1, draugr: 1, squirrel: 2, troll: 2, kraken: 2, apple: 2, box: 2, crossroads: 1, tanuki: 2, mmoatia: 1 }),
      lesson: { first: 0,
        mine: D({ wolf: 2, maiden: 2, troll: 2, squirrel: 2, kraken: 2, draugr: 1, giant: 1, apple: 2, box: 2, tanuki: 2, salmon: 2 }), my: ['wolf', 'squirrel', 'troll', 'maiden', 'apple', 'kraken'],
        theirs: D({ wolf: 1, maiden: 2, troll: 1, squirrel: 2, kraken: 2, giant: 1, siren: 2, apple: 2, box: 2, mmoatia: 2, perseus: 1, tortoise: 2 }), their: ['squirrel', 'siren', 'maiden', 'kraken', 'apple'],
        tips: { r1t1: [['Cards of the same color are a family. Families help each other, and that is where the big scores come from.', '#hand'], ['Moon-Chaser gets +2 for every other Norse card you have out. Build him a pack!', '#hand']],
          r1t2: [['Order matters. Shield-Maiden only helps cards already on the table, so she is best played last.']] } } },
    { id: 'hoshi', name: 'Mr. Hoshi', role: 'The lantern maker', title: 'Places', teach: 'Places and Steadfast',
      hi: 'Ah. Shall we see what the lanterns show?', win: 'Beautifully done. Truly.', lose: 'The fox was watching you.',
      deck: D({ kitsune: 2, tanuki: 2, kappa: 2, tengu: 2, kasa: 2, baku: 1, oni: 2, box: 2, apple: 1, crossroads: 2, fairyring: 1, labyrinth: 1 }),
      lesson: { first: 0,
        mine: D({ labyrinth: 1, crossroads: 2, fairyring: 1, cerberus: 2, papabois: 2, kappa: 2, greenman: 2, salmon: 2, medusa: 2, minotaur: 1, apple: 2, box: 1 }), my: ['crossroads', 'greenman', 'cerberus', 'salmon', 'medusa', 'papabois', 'apple', 'minotaur'],
        theirs: D({ kitsune: 2, kappa: 1, oni: 1, tanuki: 2, perseus: 2, medusa: 1, labyrinth: 2, siren: 2, apple: 2, box: 1, squirrel: 2, draugr: 2 }), their: ['siren', 'draugr', 'medusa', 'oni', 'labyrinth', 'kitsune'],
        tips: { r1t1: [['Last lesson! Some cards are Places. A Place changes a rule for both of you.', '#hand'], ['The Crossroads makes small cards worth +2, so play it when you hold plenty of small cards.', '#hand']],
          place: [['The rule in force always shows here. A new Place takes over from the old one.', '#mid']],
          r1t2: [['A shield means Steadfast: that card cannot be flipped. Cerberus is a safe place to put your points.', '#hand']] } } }
  ];
  const STARTER = D({ medusa: 1, hydra: 2, minotaur: 1, siren: 2, cerberus: 1, perseus: 1, wolf: 2, maiden: 1, squirrel: 2, troll: 1, draugr: 1, greenman: 2, apple: 2, box: 1 });
  Object.assign(root.PD, { RIVALS, STARTER });
})(typeof window === 'undefined' ? globalThis : window);
