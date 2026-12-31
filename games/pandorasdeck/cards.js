'use strict';
/* ============ Pandora's Deck: card data ============
   n = printed number (score AND deck points). fam = family. text = what the player reads.
   arrive / aura / flags are ids the rules engine (rules.js) understands. w = rough worth, used by the computer players. */
(function (root) {
  const FAMS = {
    greek:  { name: 'Greek', style: 'Flip their cards' },
    norse:  { name: 'Norse', style: 'Stronger as a pack' },
    celtic: { name: 'Celtic', style: 'Stay and grow' },
    japan:  { name: 'Japanese', style: 'Copy and swap' },
    anansi: { name: 'Anansi Tales', style: 'Draw and plan ahead' },
    any:    { name: 'Curios', style: 'Fit any deck' }
  };
  const C = [
    // ---- Greek: flipping ----
    { id: 'medusa', fam: 'greek', name: 'Medusa', n: 3, w: 7, arrive: 'flipHigh', text: 'Arrive: flip their highest card.' },
    { id: 'hydra', fam: 'greek', name: 'Hydra', n: 4, w: 4, regrow: 4, text: 'The first time this would be flipped, it gets +4 instead.' },
    { id: 'minotaur', fam: 'greek', name: 'Minotaur', n: 6, w: 6, text: '' },
    { id: 'perseus', fam: 'greek', name: 'Perseus', n: 3, w: 6, arrive: 'flipOpp4', text: 'Arrive: flip the card opposite if its number is 4 or more.' },
    { id: 'siren', fam: 'greek', name: 'Siren', n: 3, w: 5, arrive: 'opp-2', text: 'Arrive: the card opposite gets -2.' },
    { id: 'cerberus', fam: 'greek', name: 'Cerberus', n: 5, w: 6, steadfast: true, text: 'Steadfast.' },
    { id: 'chimera', fam: 'greek', name: 'Chimera', n: 3, w: 5, aura: 'theirFlipped2', text: '+2 for each flipped card on their side.' },
    // ---- Norse: pack ----
    { id: 'wolf', fam: 'norse', name: 'Moon-Chaser', n: 3, w: 5, aura: 'pack2', text: '+2 for each other Norse card you have out.' },
    { id: 'maiden', fam: 'norse', name: 'Shield-Maiden', n: 4, w: 5, arrive: 'packUp', text: 'Arrive: your other Norse cards get +2.' },
    { id: 'giant', fam: 'norse', name: 'Frost Giant', n: 7, w: 6, text: '' },
    { id: 'draugr', fam: 'norse', name: 'Draugr', n: 4, w: 4, arrive: 'unflip', text: 'Arrive: turn all your flipped cards face up.' },
    { id: 'squirrel', fam: 'norse', name: 'Ratatoskr', n: 3, w: 4, arrive: 'draw1', text: 'Arrive: draw a card.' },
    { id: 'troll', fam: 'norse', name: 'Bridge Troll', n: 5, w: 6, aura: 'pal2', text: '+2 while you have another Norse card out.' },
    { id: 'kraken', fam: 'norse', name: 'Kraken', n: 4, w: 6, arrive: 'all-1', text: 'Arrive: all their cards get -1.' },
    // ---- Celtic: stay ----
    { id: 'greenman', fam: 'celtic', name: 'Green Man', n: 1, w: 5, stay: true, grow: 2, text: 'Stay. Gets +2 each new round.' },
    { id: 'selkie', fam: 'celtic', name: 'Selkie', n: 3, w: 5, home: true, text: 'Returns to your hand when the round ends.' },
    { id: 'cusith', fam: 'celtic', name: 'Cu Sith', n: 3, w: 6, stay: true, text: 'Stay.' },
    { id: 'banshee', fam: 'celtic', name: 'Banshee', n: 3, w: 5, arrive: 'noStay', text: 'Arrive: all their cards lose Stay.' },
    { id: 'salmon', fam: 'celtic', name: 'Salmon of Knowledge', n: 1, w: 4, stay: true, arrive: 'draw1', text: 'Stay. Arrive: draw a card.' },
    { id: 'rowan', fam: 'celtic', name: 'Rowan Tree', n: 1, w: 5, stay: true, tend: 1, text: 'Stay. Each new round, all your cards that stayed get +1.' },
    { id: 'causeway', fam: 'celtic', name: 'Causeway Giant', n: 5, w: 6, text: '' },
    // ---- Japanese: copy and swap ----
    { id: 'kitsune', fam: 'japan', name: 'Kitsune', n: 1, w: 4, arrive: 'copyOpp', text: 'Arrive: copy the number of the card opposite, if higher.' },
    { id: 'tanuki', fam: 'japan', name: 'Tanuki', n: 0, w: 4, arrive: 'copyMine', text: 'Arrive: copy the number of your highest other card, if higher.' },
    { id: 'kappa', fam: 'japan', name: 'Kappa', n: 3, w: 6, arrive: 'steal2', text: 'Arrive: take 2 from the card opposite.' },
    { id: 'tengu', fam: 'japan', name: 'Tengu', n: 4, w: 5, arrive: 'swapOpp', text: 'Arrive: swap numbers with the card opposite.' },
    { id: 'kasa', fam: 'japan', name: 'Kasa-Obake', n: 4, w: 5, arrive: 'echo', text: 'Arrive: repeat the Arrive of the card you played before this one, this round.' },
    { id: 'baku', fam: 'japan', name: 'Baku', n: 5, w: 5, arrive: 'reset', text: 'Arrive: their cards lose any extra they have gained.' },
    { id: 'oni', fam: 'japan', name: 'Oni', n: 7, w: 6, text: '' },
    // ---- Anansi Tales: West African and Caribbean ----
    { id: 'anansi', fam: 'anansi', name: 'Anansi', n: 2, w: 4, arrive: 'plan', text: 'Arrive: draw 2, then put a card from your hand under your deck.' },
    { id: 'tortoise', fam: 'anansi', name: 'Clever Tortoise', n: 3, w: 5, arrive: 'handUp', text: 'Arrive: +1 for each card in your hand.' },
    { id: 'moongazer', fam: 'anansi', name: 'Moongazer', n: 7, w: 6, text: '' },
    { id: 'mmoatia', fam: 'anansi', name: 'Mmoatia', n: 3, w: 5, arrive: 'next3', text: 'Arrive: the next card you play gets +4.' },
    { id: 'papabois', fam: 'anansi', name: 'Papa Bois', n: 5, w: 5, aura: 'guard', text: 'Your other cards are Steadfast.' },
    { id: 'ninki', fam: 'anansi', name: 'Ninki Nanka', n: 5, w: 6, arrive: 'more3', text: 'Arrive: +4 if you have more cards in hand than they do.' },
    { id: 'sasabonsam', fam: 'anansi', name: 'Sasabonsam', n: 4, w: 5, arrive: 'spook', text: 'Arrive: a random card from their hand goes under their deck.' },
    // ---- Curios: any deck ----
    { id: 'labyrinth', fam: 'any', name: 'The Labyrinth', n: 2, w: 3, place: 'big-2', text: 'Place. Cards printed 5 or more get -2.' },
    { id: 'fairyring', fam: 'any', name: 'Fairy Ring', n: 3, w: 4, place: 'noflip', text: 'Place. No card can be flipped.' },
    { id: 'crossroads', fam: 'any', name: 'The Crossroads', n: 2, w: 4, place: 'small+2', text: 'Place. Cards printed 2 or less get +2.' },
    { id: 'apple', fam: 'any', name: 'Golden Apple', n: 1, w: 4, arrive: 'top3', text: 'Arrive: your highest other card gets +3.' },
    { id: 'box', fam: 'any', name: "Pandora's Box", n: 0, w: 4, arrive: 'lucky', text: 'Arrive: gets a surprise number from 1 to 7.' },
    // ---- won on the journey. from = the only one you can win it from: a guardian (g_…) or a friend's rare prize ----
    { id: 'sphinx', fam: 'greek', name: 'Sphinx', n: 4, w: 6, steadfast: true, arrive: 'flipOpp3', from: 'g_sphinx', text: 'Steadfast. Arrive: flip the card opposite if its number is 3 or less.' },
    { id: 'serpent', fam: 'norse', name: 'World Serpent', n: 4, w: 6, arrive: 'tableUp', from: 'g_serpent', text: 'Arrive: +1 for each face-up card on their side.' },
    { id: 'balor', fam: 'celtic', name: 'Balor', n: 5, w: 7, stay: true, arrive: 'opp-2', from: 'g_balor', text: 'Stay. Arrive: the card opposite gets -2.' },
    { id: 'orochi', fam: 'japan', name: 'Orochi', n: 3, w: 6, arrive: 'copyTop', from: 'g_orochi', text: 'Arrive: copy the highest number on the table, if higher.' },
    { id: 'tiger', fam: 'anansi', name: 'Brother Tiger', n: 4, w: 6, arrive: 'spookDraw', from: 'g_tiger', text: 'Arrive: a random card from their hand goes under their deck, and you draw a card.' },
    { id: 'hope', fam: 'any', name: 'Hope', n: 2, w: 5, steadfast: true, arrive: 'behind5', from: 'g_hope', text: 'Steadfast. Arrive: +5 if your total is lower than theirs.' },
    { id: 'cyclops', fam: 'greek', name: 'Cyclops', n: 8, w: 6, arrive: 'flipMine', from: 'thea', text: 'Arrive: flip your own lowest other card.' },
    { id: 'sleipnir', fam: 'norse', name: 'Sleipnir', n: 3, w: 5, arrive: 'packDraw', from: 'sigrun', text: 'Arrive: draw a card for each other Norse card you have out.' },
    { id: 'wisp', fam: 'celtic', name: "Will-o'-the-Wisp", n: 2, w: 5, stay: true, wilt: 1, from: 'rowan', text: 'Stay. Each new round, their cards that stayed get -1.' },
    { id: 'nekomata', fam: 'japan', name: 'Nekomata', n: 3, w: 5, arrive: 'mimic', from: 'hoshi', text: 'Arrive: repeat the Arrive of the card opposite.' },
    { id: 'chick', fam: 'anansi', name: 'Chickcharney', n: 2, w: 5, arrive: 'drawNext2', from: 'kofi', text: 'Arrive: draw a card. The next card you play gets +2.' },
    { id: 'stones', fam: 'any', name: 'Standing Stones', n: 2, w: 3, place: 'stay+2', from: 'wren', text: 'Place. Cards with Stay get +2.' }
  ];
  const BY = {}; C.forEach(c => BY[c.id] = c);
  const WORDS = {
    Arrive: 'Happens once, when the card is revealed.',
    Stay: 'This card remains on the table for the next round.',
    Steadfast: "Can't be flipped.",
    flip: 'A flipped card is face down: no number, no ability.',
    opposite: 'The card the other player reveals at the same time as this one.',
    Place: 'Its rule affects both players. A new Place replaces the old rule.'
  };
  const LIMIT = { size: 20, copies: 2, points: 60 };
  const points = ids => ids.reduce((a, i) => a + BY[i].n, 0);
  function check(ids, cap = LIMIT.points) {   // -> null if fine, else a plain-language problem. cap grows on the journey (game.js cap())
    if (ids.length !== LIMIT.size) return ids.length < LIMIT.size ? `Add ${LIMIT.size - ids.length} more` : `Remove ${ids.length - LIMIT.size}`;
    const n = {}; for (const i of ids) { if (!BY[i]) return 'Unknown card'; if ((n[i] = (n[i] || 0) + 1) > LIMIT.copies) return `Only ${LIMIT.copies} of ${BY[i].name}`; }
    const p = points(ids); return p > cap ? `${p - cap} point${p - cap > 1 ? 's' : ''} over` : null;
  }
  const deck = o => Object.entries(o).flatMap(([id, n]) => Array(n).fill(id));
  root.PD = Object.assign(root.PD || {}, { FAMS, CARDS: C, BY, WORDS, LIMIT, points, check, deck });
})(typeof window === 'undefined' ? globalThis : window);
