'use strict';
/* ============ Pandora's Deck: Ask Pandora ============
   A help button, not an AI: Pandora answers from a list of prepared questions, filled in with the player's own cards, deck and progress.
   You can pick a question or type one; typed words are matched against each question's key words, card names and rival names.
   If nothing matches she says so and offers Send feedback, so the owner hears what people wanted to know.
   askPandora(back, where): back() closes it; where = { deck } in the deck builder, { match: 1 } from the pause screen, {} from the menu.
   Loads after game.js and uses its helpers (save, cap, nextStop, deckWhy, overlay ...). */
const ASK = (() => {
  const P = (...a) => a.filter(Boolean), theDeck = w => w.deck || (save.decks.length ? activeDeck() : null), guards = () => LANDS.filter((l, k) => LANDS[k + 1] && save.camp[l.boss.id]).length;
  const famLine = Object.entries(FAMS).filter(([k]) => k !== 'any').map(([, f]) => `${f.name}: ${f.style.toLowerCase()}`).join('. ');
  const QA = [
    { id: 'deckwhy', q: "Why isn't my deck ready?", k: ['deck ready', 'not ready', 'isnt ready', 'cant add', 'cannot add', 'add another', 'add more', 'add a card', 'add card', 'add my', 'last card', 'one more card', 'wont let', '19', 'only 19', '19 20', '60 60', 'but only', 'points over', 'too many', 'deck full', 'points left', 'no points', 'out of points', 'switched', 'swapped', 'stronger card', 'new card', 'deck wrong', 'fix my deck', 'fix deck', 'add 1 more', 'add 2 more', 'my deck says', 'deck says', 'my deck'], on: w => w.deck || free(),
      a: w => { const d = theDeck(w); if (!d) return P('You get your own deck after lesson 3. Until then I lend you one.'); const x = deckWhy(d); return x.e ? P(`<b>${esc(d.name)}</b>: ${esc(x.why)}`, 'A deck needs exactly 20 cards, no more than 2 of the same card, and the numbers on them must add up to no more than your deck points.', x.canFix ? 'In the deck builder, <b>Fix it for me</b> makes the fewest changes that work, and you can undo it.' : '') : P(`<b>${esc(d.name)}</b> is ready to play: 20 cards and ${x.p} of ${x.C} points.`); },
      go: w => w.deck ? null : ['Open my decks', deckScreen] },
    { id: 'cap', q: 'Why is there a points limit, and how do I get more?', k: ['limit', 'cap', 'more points', 'punish', 'punishing', 'unfair', 'deck points', 'points limit', 'points cap', 'why points', 'max points', 'maximum', 'raise'],
      a: () => P(`Every card costs its own number, and your deck can hold <b>${cap()} points</b> right now.`, 'The limit is what makes small clever cards matter. Without it, the best deck would just be the twenty biggest numbers.', guards() < 5 ? `You earn <b>2 more points</b> each time you beat a land's guardian on the journey, up to 70. You have beaten ${guards()} of 5.` : 'You have beaten every guardian, so you have all 70.', 'Cards that cost 0, like Tanuki and Pandora\'s Box, always fit.') },
    { id: 'next', q: 'What should I do next?', k: ['next', 'what now', 'what do i do', 'where do i go', 'im lost', 'what should', 'where next', 'what to do'],
      a: () => { const f = nextStop(); return !openingDone() ? P(`Finish the lessons first. You are on lesson ${Math.min(6, save.learned + 1)} of 6.`, save.learned >= 3 ? 'You also have your own deck now, so you can play free matches to win cards.' : '') : f ? P(`Your next stop on the journey is <b>${esc(f.name)}</b> in ${esc(LANDS[f.k].name)}.`, f.twist ? esc(f.twist) : '', 'If they are too strong, win a few cards in free play first and try a different deck.') : P('You have finished the journey! Free play is still there, and so are the rare cards your friends are holding.'); },
      go: () => openingDone() ? ['Go to the journey', journeyScreen] : null },
    { id: 'cards', q: 'How do I win more cards?', k: ['win cards', 'more cards', 'get cards', 'new cards', 'better cards', 'earn', 'collect', 'farm', 'prize', 'unlock cards'],
      a: () => P('Every win in <b>free play</b> earns one card from that rival\'s deck, until you have two of each.', 'The first time you beat a stop on the journey you also win a card, and that rival joins free play.', 'Each guardian holds one card nobody else has. Each of the six friends holds one rare card.'), go: () => free() ? ['Free play', mapScreen] : null },
    { id: 'rare', q: 'How do I get the rare cards?', k: ['rare', '???', 'fair or clever', 'special card'],
      a: () => { const got = RIVALS.map(r => CARDS.find(c => c.from === r.id)).filter(c => save.coll[c.id]).length; return P('Wren, Kofi, Thea, Rowan, Sigrun and Mr. Hoshi each hold one rare card.', 'It can only drop when you beat them in free play on <b>Fair</b> (about 1 win in 4) or <b>Clever</b> (about 1 win in 2). It never drops on Relaxed.', `You have found ${got} of 6.`); } },
    { id: 'guardian', q: 'How do I beat the guardian?', k: ['guardian', 'boss', 'beat', 'too hard', 'keep losing', 'cant win', 'cannot win', 'impossible', 'how do i beat', 'always lose', 'losing'],
      a: (w, f) => { f = f || LANDS.map(l => l.boss).find(b => stopOpen(b) && !save.camp[b.id]) || (nextStop() && LANDS[nextStop().k].boss); if (!f) return P('You have beaten them all!'); if (!landOpen(f.k)) return P("You haven't reached that land yet, so I won't spoil it."); return P(`<b>${esc(f.name)}</b>${f.twist ? ': ' + esc(f.twist) : ''}`, f.hint ? esc(f.hint) : 'Win a few cards from rivals you have already beaten in free play, then come back with a stronger deck.', f.boss ? 'Guardians are meant to be a wall. Most people need a few free play wins and a deck built for them.' : ''); } },
    { id: 'turn', q: 'How does a turn work?', k: ['turn', 'how to play', 'rules', 'how do i play', 'basics', 'reveal', 'secret'],
      a: () => P('You and your rival each pick one card in secret, then both are revealed together.', 'Abilities happen, and each side adds up the numbers on its cards.', 'After three turns the higher total wins the round. First to win two rounds wins the match.', 'You draw one new card every turn, and you keep your hand between rounds.') },
    { id: 'star', q: 'What is the gold star?', k: ['star', 'goes first', 'go first', 'first', 'order', 'before mine'],
      a: () => P('The star shows whose abilities happen first this round. It swaps sides every round.', 'It matters: if their Medusa flips your card before your card has acted, your card does nothing.', 'Some rivals on the journey always keep the star. Their challenge screen tells you.') },
    { id: 'flip', q: 'What does flipped mean?', k: ['flip', 'flipped', 'face down', 'turned over', 'lost its number'],
      a: () => P(esc(WORDS.flip), 'A flipped card also leaves the table at the end of the round, even if it had Stay.', 'Steadfast cards (the shield) cannot be flipped, and Draugr turns your flipped cards back up.') },
    { id: 'stay', q: 'What does Stay mean?', k: ['stay', 'leaf', 'remain', 'next round'], a: () => P(esc(WORDS.Stay), 'So a Stay card can score in two or even three rounds. Cards with Stay show a green leaf.', 'The Banshee takes Stay away from the other side\'s cards.') },
    { id: 'steadfast', q: 'What does Steadfast mean?', k: ['steadfast', 'shield'], a: () => P(esc(WORDS.Steadfast), 'Steadfast cards show a blue shield. Papa Bois makes your other cards Steadfast too.') },
    { id: 'arrive', q: 'What does Arrive mean?', k: ['arrive', 'ability', 'abilities', 'when revealed'], a: () => P(esc(WORDS.Arrive), 'If the card is flipped before its turn to act, its Arrive never happens.') },
    { id: 'place', q: 'What is a Place?', k: ['place', 'labyrinth', 'crossroads', 'fairy ring', 'standing stones', 'rule in force'], a: () => P(esc(WORDS.Place), 'The rule in force is written in the middle of the table. Only one Place counts at a time.', 'In a few lands on the journey the land has its own rule, and no Place can change it.') },
    { id: 'opposite', q: 'What does "the card opposite" mean?', k: ['opposite', 'across'], a: () => P(esc(WORDS.opposite), 'So it is always the card they played this same turn, not one from earlier.') },
    { id: 'tie', q: 'What happens in a tie?', k: ['tie', 'tied', 'ties', 'a draw', 'same score', 'same total', 'equal'], a: () => P('A tied round counts as a win for both of you.', 'If you both reach two round wins together, whoever scored more points over the whole match wins. If that is level too, it is a draw.') },
    { id: 'number', q: "Why is a card's number different from what's printed?", k: ['number changed', 'number change', 'my number', 'its number', 'different number', 'why is it worth', 'worth', 'went up', 'went down', 'plus', 'minus', 'total'],
      a: () => P('Abilities and Places change numbers. A raised number is shown brighter, a lowered one dimmer.', 'Tap any card on the table, then <b>Details</b>, and I will show you exactly how its number was made.', 'Tap either total to see how it adds up.') },
    { id: 'family', q: 'Which family should I build around?', k: ['family', 'families', 'which deck', 'best deck', 'what deck', 'build around', 'color', 'colour'],
      a: () => P('Cards of the same color are a family, and each family has its own way to win.', esc(famLine) + '.', 'Curios fit any deck. One or two families that help each other usually beats a bit of everything.', 'In the deck builder, <b>Build one for me</b> makes a deck from the cards you own.') },
    { id: 'level', q: 'How do I change the difficulty?', k: ['difficulty', 'easier', 'harder', 'relaxed', 'fair', 'clever', 'too easy', 'level'],
      a: () => P('In free play, pick <b>Relaxed</b>, <b>Fair</b> or <b>Clever</b> at the top before you choose a rival.', 'On the journey each stop has its own level, shown on its challenge screen.', 'The rivals never peek at your hand or your pick. They guess, like you do.') },
    { id: 'save', q: 'Will I lose my match if I leave?', k: ['save', 'saved', 'leave', 'quit', 'lose progress', 'lose my', 'close the', 'phone call', 'continue', 'come back'], a: () => P('No. The match is saved the moment you play a card.', 'Come back and choose <b>Continue</b> on the main menu. It also follows you to your other devices.') },
    { id: 'journal', q: 'What is the journal?', k: ['journal', 'folklore', 'lore', 'story', 'real'], a: () => P('Every creature in my deck comes from real folklore.', 'The journal has a page for each one, saying where it comes from and one true thing about it. A page fills in when you win the card or beat it on the journey.', `You have filled ${CARDS.filter(known).length} of ${CARDS.length}.`), go: () => ['Open the journal', journalScreen] },
    { id: 'live', q: 'Can I play against my family?', k: ['play against', 'play my', 'play with', 'multiplayer', 'together', 'my friend', 'sister', 'brother', 'mom', 'dad', 'real person', 'each other', 'two player', 'live'], a: () => P('Not yet. For now you play my friends and the creatures on the journey.', 'Playing each other live is planned. In the meantime you can race up the scoreboards.') },
    { id: 'icons', q: 'What do the little symbols on cards mean?', k: ['icon', 'symbol', 'corner', 'badge'], a: () => P('The big number is what the card is worth, and what it costs in your deck.', 'A green leaf means Stay. A blue shield means Steadfast.', 'Tap a card to read what it does.') }
  ];
  const norm = s => ' ' + String(s).toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
  const names = c => [c.name, c.name.replace(/^The /, ''), c.id].map(norm);
  function cardAnswer(c) {
    const own = save.coll[c.id] || 0, who = c.from ? (FOES[c.from] ? lc(FOES[c.from].name) : (RIVALS.find(r => r.id === c.from) || {}).name) : null;
    if (c.from && !known(c)) return { q: 'A card you have not found', a: P(who && FOES[c.from] ? 'A guardian keeps that one. I will not spoil it.' : 'That is a rare card one of the six friends is holding. Beat them on Fair or Clever to find it.') };
    return { q: c.name, a: P(`<b>${esc(c.name)}</b> is a ${FAMS[c.fam].name} card worth ${c.n}.`, c.text ? rich(c.text) : 'It has no ability, just a big number.', ...words(c).map(k => `<b>${k === 'flip' ? 'Flipped' : k[0].toUpperCase() + k.slice(1)}</b>: ${esc(WORDS[k])}`), known(c) ? `<i>${esc(LORE[c.id][0])}. ${esc(LORE[c.id][1])}</i>` : '', own ? `You own ${own}.` : 'You do not own it yet.') };
  }
  function find(text, w) {          // -> { q, a, go } or null
    const t = norm(text); if (t.trim().length < 2) return null;
    const foe = Object.values(FOES).find(f => t.includes(norm(BY[f.card].name)) && /beat|win|defeat|against|hard|losing|lose to|stuck|how do i/.test(t));
    if (foe) { const g = QA.find(x => x.id === 'guardian'); return { q: 'How do I beat ' + lc(foe.name) + '?', a: g.a(w, foe) }; }
    let best = null, top = 0;
    for (const x of QA) { let sc = 0; for (const k of x.k) if (t.includes(' ' + k + ' ') || (k.length > 5 && t.includes(' ' + k))) sc += k.length; if (sc > top) { top = sc; best = x; } }   // whole words; longer phrases count for more
    const card = CARDS.find(c => names(c).some(n => t.includes(n)));
    if (card && (top < 6 || /what does|what is|whats|tell me| do /.test(t))) return cardAnswer(card);
    return best && top >= 3 ? { q: best.q, a: best.a(w), go: best.go && best.go(w) } : card ? cardAnswer(card) : null;
  }
  const first = w => (w.deck ? ['deckwhy', 'cap', 'family', 'cards'] : w.match ? ['star', 'flip', 'number', 'turn', 'tie'] : ['next', 'cards', 'cap', 'guardian']).map(i => QA.find(x => x.id === i));
  return { QA, find, first };
})();

function askPandora(back, where = {}) {
  const w = where, top = ASK.first(w).filter(x => !x.on || x.on(w)), rest = ASK.QA.filter(x => !top.includes(x) && (!x.on || x.on(w)));
  const btn = x => `<button data-k="q" data-i="${x.id}">${esc(x.q)}</button>`;
  const show = r => overlay(`<div class="pfb">${PD.face('pandora')}</div><h1 style="font-size:24px">${esc(r.q)}</h1><div class="ans">${r.a.map(p => `<p>${p}</p>`).join('')}</div>
    <div class="btns">${r.go ? `<button class="primary" data-k="go">${esc(r.go[0])}</button>` : ''}<button class="${r.go ? '' : 'primary'}" data-k="more">Ask something else</button><button data-k="x">Close</button></div>`,
    { more: () => askPandora(back, w), x: back, go: () => { closeOv(); if (G.S) leaveTo(r.go[1]); else r.go[1](); } });
  const miss = t => overlay(`<div class="pfb">${PD.face('pandora')}</div><h1 style="font-size:24px">I don't know that one yet</h1><div class="ans"><p>I couldn't find an answer for “${esc(t)}”.</p><p>Try asking it another way, or pick a question from my list.</p><p class="onl">You can also send it to the family with Send feedback, so I can learn it.</p></div>
    <div class="btns"><button class="primary" data-k="more">Back to the questions</button><button class="onl" data-k="fb">Send feedback</button><button data-k="x">Close</button></div>`, { more: () => askPandora(back, w), x: back, fb: feedback });
  overlay(`<div class="pfb">${PD.face('pandora')}</div><h1 style="font-size:27px">Ask Pandora</h1>
    <div class="ask"><div class="row"><input id="askq" maxlength="120" placeholder="Type a question or a card's name" aria-label="Your question" enterkeyhint="search"><button class="primary" data-k="ask">Ask</button></div>
    <h3>You might be wondering</h3><div class="qs">${top.map(btn).join('')}</div><h3>Everything else</h3><div class="qs">${rest.map(btn).join('')}</div></div>
    <div class="btns"><button data-k="x">Close</button></div>`,
    { x: back, q: b => { const x = ASK.QA.find(q => q.id === b.dataset.i); show({ q: x.q, a: x.a(w), go: x.go && x.go(w) }); },
      ask: () => { const t = $('askq').value.trim(); if (!t) return $('askq').focus(); const r = ASK.find(t, w); if (r) show(r); else miss(t); } });
  $('askq').onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') $('ov').querySelector('[data-k="ask"]').click(); };
}
