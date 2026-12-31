'use strict';
/* ============ Castleworks: the numbers and words ============
   Everything tunable lives here. No drawing, no rules. Loaded by the game and by the node tools. */
(function (root) {
  const D = {};
  D.TPS = 10;                 // rule steps per second at normal speed
  D.MONTH = 400;              // steps in a month (40 s at normal speed)

  /* ---------- goods ---------- buy/sell are gold for one */
  D.goods = {
    wood:   { n: 'Wood',   buy: 4,  sell: 2 },
    stone:  { n: 'Stone',  buy: 8,  sell: 4 },
    iron:   { n: 'Iron',   buy: 24, sell: 12 },
    wheat:  { n: 'Wheat',  buy: 7,  sell: 3 },
    flour:  { n: 'Flour',  buy: 10, sell: 5 },
    ale:    { n: 'Ale',    buy: 14, sell: 7 },
    bows:   { n: 'Bows',   buy: 28, sell: 13 },
    spears: { n: 'Spears', buy: 18, sell: 8 },
    apples: { n: 'Apples', buy: 5,  sell: 2, food: true },
    bread:  { n: 'Bread',  buy: 6,  sell: 2, food: true }
  };
  D.STOCK_CAP = 100; D.GRAN_CAP = 200;    // room for each good, per stockpile / per granary

  /* ---------- buildings ----------
     s: size (always square). w: workers. on: ground it needs. walk: people can cross it.
     make: what one round of work does. */
  D.b = {
    keep:      { n: 'Keep', s: 5, hp: 5000, cat: '', d: 'Your home. If it falls, the castle falls.' },
    wall:      { n: 'Wall', s: 1, cost: { stone: 2 }, hp: 480, cat: 'castle', fort: 1, line: 1, d: 'Tap to place, then pull the end to stretch it. Soldiers can stand on top.' },
    tower:     { n: 'Tower', s: 2, cost: { stone: 24 }, hp: 1100, cat: 'castle', fort: 1, d: 'Very tough, and ladders cannot reach it. Archers on top shoot furthest.' },
    gate:      { n: 'Gatehouse', s: 3, cost: { stone: 20, wood: 10 }, hp: 900, cat: 'castle', fort: 1, turn: 1, d: 'Lets your people through and keeps enemies out. Rotate it to face the road.' },
    stakes:    { n: 'Stakes', s: 1, cost: { wood: 3 }, hp: 60, cat: 'castle', line: 1, walk: 1, d: 'Slows and hurts enemies who cross. Put them where you want attackers to suffer.' },
    house:     { n: 'House', s: 2, cost: { wood: 14 }, hp: 140, cat: 'castle', home: 8, d: 'Room for 8 more people.' },
    garden:    { n: 'Garden', s: 2, cost: { gold: 40, wood: 4 }, hp: 40, cat: 'castle', d: 'Lifts Spirits a little every month. The first five count.' },

    orchard:   { n: 'Apple orchard', s: 4, cost: { wood: 10 }, hp: 60, cat: 'food', w: 1, on: 'fert', walk: 1, grow: 'apples', d: 'Needs dark soil. Simple food, but it takes a lot of land.' },
    wheat:     { n: 'Wheat field', s: 4, cost: { wood: 14 }, hp: 60, cat: 'food', w: 1, on: 'fert', walk: 1, grow: 'wheat', d: 'Needs dark soil. Wheat becomes flour for bread, or ale.' },
    mill:      { n: 'Windmill', s: 2, cost: { wood: 20, stone: 6 }, hp: 160, cat: 'food', w: 1, make: { inn: 'wheat', i: 6, t: 60, out: 'flour', o: 6 }, d: 'Grinds wheat into flour. One keeps up with about two fields.' },
    bakery:    { n: 'Bakery', s: 2, cost: { wood: 16, stone: 6 }, hp: 140, cat: 'food', w: 1, make: { inn: 'flour', i: 4, t: 90, out: 'bread', o: 13 }, d: 'Bakes flour into plenty of bread.' },
    brewery:   { n: 'Brewery', s: 2, cost: { wood: 20, stone: 4 }, hp: 140, cat: 'food', w: 1, make: { inn: 'wheat', i: 2, t: 90, out: 'ale', o: 4 }, d: 'Turns wheat into ale. It competes with your bread for wheat.' },
    inn:       { n: 'Inn', s: 2, cost: { wood: 24, gold: 30 }, hp: 140, cat: 'food', w: 1, serve: 30, d: 'Serves ale to 30 people, which lifts Spirits a lot.' },
    granary:   { n: 'Granary', s: 3, cost: { wood: 16 }, hp: 180, cat: 'food', d: 'Holds food. Build close to orchards and bakeries.' },

    woodcutter:{ n: 'Woodcutter', s: 2, cost: { wood: 4 }, hp: 100, cat: 'goods', w: 1, gather: 1, d: 'Fells trees and carries wood home. Trees grow back slowly.' },
    quarry:    { n: 'Quarry', s: 3, cost: { wood: 18 }, hp: 120, cat: 'goods', w: 2, on: 'rock', make: { t: 110, out: 'stone', o: 5 }, d: 'Must sit on rocky ground.' },
    mine:      { n: 'Iron mine', s: 3, cost: { wood: 24 }, hp: 120, cat: 'goods', w: 2, on: 'iron', make: { t: 150, out: 'iron', o: 2 }, d: 'Must sit on red, rusty ground. Iron arms knights and sells well.' },
    stockpile: { n: 'Stockpile', s: 3, cost: { wood: 6 }, hp: 200, cat: 'goods', walk: 1, d: 'Holds everything except food. A second one near the work saves walking.' },
    market:    { n: 'Market', s: 3, cost: { wood: 24 }, hp: 160, cat: 'goods', d: 'Buy what you lack and sell what you have too much of.' },

    bowyer:    { n: 'Bowyer', s: 2, cost: { wood: 20, gold: 20 }, hp: 140, cat: 'army', w: 1, make: { inn: 'wood', i: 3, t: 130, out: 'bows', o: 1 }, d: 'Makes bows from wood. Each archer needs one.' },
    spearwright:{ n: 'Spear maker', s: 2, cost: { wood: 16, gold: 10 }, hp: 140, cat: 'army', w: 1, make: { inn: 'wood', i: 2, t: 100, out: 'spears', o: 1 }, d: 'Makes spears from wood. Each spearman needs one.' },
    barracks:  { n: 'Barracks', s: 3, cost: { wood: 20, stone: 14 }, hp: 260, cat: 'army', d: 'Turns idle people into soldiers.' }
  };
  D.cats = [['castle', 'Castle'], ['food', 'Food'], ['goods', 'Goods'], ['army', 'Army']];
  D.GARDEN_MAX = 5; D.KEEP_HOME = 10;

  /* ---------- soldiers ---------- sd: damage to buildings and walls. rng: reach. spd: tiles a second. */
  D.u = {
    archer: { n: 'Archer', pl: 'Archers', cost: { gold: 10, bows: 1 }, hp: 45, dmg: 9, rate: 16, rng: 8.5, spd: 1.5, sd: 0, arm: 1, d: 'Best on walls and towers.' },
    spear:  { n: 'Spearman', pl: 'Spearmen', cost: { gold: 8, spears: 1 }, hp: 80, dmg: 10, rate: 11, rng: 1.25, spd: 1.45, sd: 3, arm: 1, d: 'Cheap and sturdy. Good against knights.' },
    knight: { n: 'Knight', pl: 'Knights', cost: { gold: 45, iron: 4 }, hp: 190, dmg: 22, rate: 12, rng: 1.3, spd: 2.3, sd: 6, arm: .5, d: 'Fast and armored. Arrows do half harm.' },
    engineer:{ n: 'Engineers', pl: 'Engineers', cost: { gold: 30, wood: 12 }, hp: 170, dmg: 4, rate: 16, rng: 1.25, spd: 1.0, sd: 62, arm: .45, d: 'A crew with a ram for gates and a ladder for walls.' }
  };
  D.ARMY_MAX = 60;

  /* ---------- running the town ---------- sp: change to Spirits each month */
  D.tax = [{ n: 'None', g: 0, sp: 3 }, { n: 'Low', g: .7, sp: -1 }, { n: 'Fair', g: 1.3, sp: -4 }, { n: 'High', g: 2, sp: -9 }, { n: 'Harsh', g: 2.8, sp: -15 }];
  D.ration = [{ n: 'None', k: 0, sp: -10 }, { n: 'Half', k: .5, sp: -4 }, { n: 'Full', k: 1, sp: 2 }, { n: 'Hearty', k: 1.7, sp: 6 }];
  D.EAT = .5;                 // food per person per month on full rations

  /* ---------- rival lords (all original) ---------- */
  D.lords = {
    maren: {
      n: 'Lady Maren', of: 'of the Weirs', col: '#7a3f86', ring: 8, towers: 4, taste: { archer: .5, spear: .35, knight: .1, engineer: .05 }, first: 11, every: 7, cap: [12, 28], style: 'trade',
      hello: ['A new neighbor! I do hope you can count. So few of them can.', 'I sell at fair prices, darling. Fair to me.'],
      march: ['Nothing personal. Your prices were simply insulting.', 'I have come to collect. Do leave the gate open.', 'My accountants tell me your walls are overvalued.'],
      lose: ['Consider this a poor investment. For now.', 'Keep the ladders. A gift.'],
      fall: ['Well. It seems I have been outbid.'],
      yes: ['A pleasure, as always.', 'Sensible. I may even like you.'], no: ['How disappointing. I shall remember it.', 'Your loss. Quite literally, soon.'],
      demand: 'A small neighborly fee keeps my army at home. {g} gold will do.'
    },
    oswin: {
      n: 'Baron Oswin', of: 'Thrale', col: '#3d6b45', ring: 9, towers: 8, taste: { archer: .3, spear: .35, knight: .15, engineer: .2 }, first: 14, every: 9, cap: [12, 36], style: 'hoard',
      hello: ['Hmph. That is my river you are looking at.', 'I have forty years of bread behind these walls. What have you got?'],
      march: ['You are too loud, too cheerful and too close.', 'Bring the ram. I want my view back.', 'I counted my spears twice. Now count them yourself.'],
      lose: ['Bah! I have more. I always have more.', 'Those were the old spears anyway.'],
      fall: ['My bread... all my lovely bread...'],
      yes: ['Fine. Do not make a habit of it.', 'Hmph. Honest weight, for once.'], no: ['Good. I did not want to share it.', 'Then starve politely.'],
      demand: 'You owe me for the noise. {g} gold, or I come and fetch it.'
    },
    outlaws: { n: 'Hill raiders', of: '', col: '#7d4a33', taste: { spear: .8, archer: .2 }, hello: [], march: ['Raiders are coming down from the hills!'], lose: ['The raiders run for the hills.'], fall: [''], yes: [''], no: [''] }
  };

  /* ---------- the valley trail ----------
     goals: every goal but the siege first, then the siege comes (or topple the rival's keep). */
  const base = ['wall', 'tower', 'gate', 'stakes', 'house', 'orchard', 'woodcutter', 'stockpile', 'granary', 'barracks', 'spearwright'];
  D.missions = [
    { id: 'm1', n: 'A Place to Stand', sub: 'Wood, apples and a first wall', seed: 11, start: { wood: 60, stone: 90, apples: 40, spears: 6, gold: 90 }, spirits: 65, pop: 8,
      allow: ['wall', 'gate', 'stakes', 'house', 'orchard', 'woodcutter', 'stockpile', 'granary', 'barracks'], troops: ['spear'],
      goals: [{ k: 'build', b: 'orchard', n: 2 }, { k: 'pop', n: 22 }, { k: 'siege', who: 'outlaws', units: { spear: 5 } }], par: 11,
      intro: 'The valley is yours, if you can feed it. Plant orchards on the dark soil, house your people, and put something solid between them and the hills.' },
    { id: 'm2', n: 'Stone and String', sub: 'Quarries, towers and archers', seed: 23, start: { wood: 80, stone: 30, apples: 50, gold: 120 }, spirits: 60, pop: 10,
      allow: base.concat(['quarry', 'bowyer']), troops: ['spear', 'archer'],
      goals: [{ k: 'have', g: 'stone', n: 60, made: 1 }, { k: 'army', u: 'archer', n: 6 }, { k: 'siege', who: 'outlaws', units: { spear: 10, archer: 3 } }], par: 14,
      intro: 'Raiders respect height. Open a quarry on the rocky ground, raise a tower or two, and put archers on top.' },
    { id: 'm3', n: 'Daily Bread', sub: 'Wheat, flour, bread and taxes', seed: 37, poor: 1, start: { wood: 100, stone: 50, apples: 60, gold: 80 }, spirits: 60, pop: 12,
      allow: base.concat(['quarry', 'bowyer', 'wheat', 'mill', 'bakery', 'garden']), troops: ['spear', 'archer'],
      goals: [{ k: 'have', g: 'bread', n: 80 }, { k: 'pop', n: 40 }, { k: 'siege', who: 'oswin', units: { spear: 12, archer: 5, engineer: 1 } }], par: 18,
      intro: 'Good soil is scarce here, and apples alone will not feed forty. Wheat feeds four times as many, if the mill and the bakery keep up.' },
    { id: 'm4', n: 'The Price of Ale', sub: 'Trade, ale and a charming neighbor', seed: 41, start: { wood: 100, stone: 60, apples: 60, wheat: 20, gold: 150 }, spirits: 55, pop: 14,
      allow: base.concat(['quarry', 'bowyer', 'wheat', 'mill', 'bakery', 'garden', 'brewery', 'inn', 'market']), troops: ['spear', 'archer'], offers: ['maren'],
      goals: [{ k: 'gold', n: 600 }, { k: 'spirits', n: 80 }, { k: 'siege', who: 'maren', units: { spear: 14, archer: 10, engineer: 2 } }], par: 20,
      intro: 'Lady Maren trades with everyone and trusts no one. Grow rich and keep your people merry. When you are worth robbing, she will come.' },
    { id: 'm5', n: 'Outbid', sub: 'Iron, knights and your first assault', seed: 53, start: { wood: 140, stone: 100, apples: 80, wheat: 20, gold: 250 }, spirits: 60, pop: 16,
      allow: 'all', troops: ['spear', 'archer', 'knight', 'engineer'], rival: 'maren', offers: ['maren'],
      goals: [{ k: 'raze', side: 1 }], par: 30,
      intro: 'Maren has built a castle of her own across the river. Dig iron, train knights and engineers, and take her keep.' },
    { id: 'm6', n: 'The Hoarder', sub: 'Everything you have learned', seed: 67, start: { wood: 140, stone: 100, apples: 80, wheat: 20, gold: 250 }, spirits: 60, pop: 16,
      allow: 'all', troops: ['spear', 'archer', 'knight', 'engineer'], rival: 'oswin', offers: ['oswin'],
      goals: [{ k: 'raze', side: 1 }], par: 38,
      intro: 'Baron Oswin has never lost a loaf or a siege. He is slow to anger, and impossible to stop once he starts. Be richer than he is.' }
  ];
  D.free = { id: 'free', n: 'Free castle', seed: 101, N: 80, rich: 1, start: { wood: 140, stone: 90, apples: 80, gold: 200 }, spirits: 65, pop: 12, allow: 'all', troops: ['spear', 'archer', 'knight', 'engineer'], offers: ['maren', 'oswin'], goals: [] };
  D.danger = [{ n: 'Peaceful', d: 'No attacks at all.' }, { n: 'Some raids', d: 'Small bands now and then.' }, { n: 'Serious sieges', d: 'Real armies, with rams and ladders.' }];

  /* ranks for the free castle: reach all three to rise */
  D.ranks = [
    { n: 'Homestead', need: {} },
    { n: 'Hamlet', need: { pop: 20, apples: 60 }, gift: 80 },
    { n: 'Village', need: { pop: 35, bread: 60, spirits: 60 }, gift: 150 },
    { n: 'Walled Village', need: { pop: 50, forts: 50, spirits: 65 }, gift: 250 },
    { n: 'Market Town', need: { pop: 65, gold: 800, ale: 30 }, gift: 350 },
    { n: 'Garrison Town', need: { pop: 80, army: 25, held: 2 }, gift: 500 },
    { n: 'Great Castle', need: { pop: 100, forts: 140, spirits: 80 }, gift: 800 },
    { n: 'Pride of the Valley', need: { pop: 120, gold: 3000, held: 6 }, gift: 1500 }
  ];
  D.POP_MAX = 130;

  root.CWD = D; if (typeof module !== 'undefined') module.exports = D;
})(typeof window !== 'undefined' ? window : globalThis);
