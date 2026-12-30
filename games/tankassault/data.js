'use strict';
/* ============ Tank Assault: game data ============
   Tanks, upgrades, shells, enemies, missions and the weekly battle generator.
   No drawing or input in here. Everything hangs off the one global, TA. */
var TA = globalThis.TA || (globalThis.TA = {});
(function () {
  const D = TA.D = {};
  D.WW = 1400;            // battlefield width in world units
  D.DX = 4;               // terrain sample spacing
  D.N = D.WW / D.DX + 1;  // terrain samples
  D.G = 300;              // gravity
  D.BASE_X = 78;          // enemies that get this far break through the line
  D.SPAWN_X = 1384;
  D.GROUND = 520;         // nominal ground level (y grows downward)
  D.DIFFS = ['Easy', 'Normal', 'Hard'];
  D.DIFF = [
    { hp: .85, dmg: .75, err: 1.35, cash: 1.2, prev: 1, wind: 14, parts: 1 },
    { hp: 1, dmg: 1, err: 1, cash: 1, prev: .5, wind: 28, parts: 1.5 },
    { hp: 1.18, dmg: 1.15, err: .85, cash: .92, prev: .2, wind: 42, parts: 2.2 }
  ];
  D.TIER_COST = [40, 90, 180];
  D.ERA_COST = 150;
  D.ERAS = ['', 'The first tanks · 1916 to 1918', 'Wartime armor · 1939 to 1945'];

  /* ---------- the player's tanks ---------- */
  D.TANKS = {
    badger: {
      models: [
        { key: 'ft', name: 'Renault FT', short: 'FT', from: 'France', year: 1917, fact: 'The first tank with a turret that turned all the way round. Nearly every tank since has copied its layout.' },
        { key: 'sherman', name: 'M4 Sherman', short: 'Sherman', from: 'United States', year: 1942, fact: 'Reliable and easy to fix, and built in huge numbers: about 50,000 of them.' }],
      name: 'Badger', role: 'Light gun', cost: 60, hp: 80, dmg: 34, blast: 28, vmax: 510, unlock: 0,
      desc: 'Cheap, quick and dependable. The backbone of any line.',
      paths: [
        { n: 'Quick Loader', tiers: [
          { n: 'Drilled crew', d: '+20% damage', m: { dmg: 1.2 } },
          { n: 'Double tap', d: 'Fires two shells each turn', m: { shots: 2 } },
          { n: 'Triple volley', d: 'Fires three shells each turn', m: { shots: 3 } }] },
        { n: 'Sharpshooter', tiers: [
          { n: 'Range finder', d: 'Longer aiming line', m: { prev: 1.5 } },
          { n: 'Long barrel', d: '+15% damage and more range', m: { dmg: 1.15, vadd: 70 } },
          { n: 'Dead eye', d: 'Direct hits deal double damage', m: { crit: 2 } }] }]
    },
    mule: {
      models: [
        { key: 'gc', name: 'Gun Carrier Mark I', short: 'Gun Carrier', from: 'Britain', year: 1917, fact: 'The first self-propelled gun. It carried a heavy howitzer across mud no horse team could cross.' },
        { key: 'priest', name: 'M7 Priest', short: 'Priest', from: 'United States', year: 1942, fact: 'A howitzer on a Sherman chassis. Crews named it for the pulpit-shaped machine gun ring.' }],
      name: 'Mule', role: 'Mortar', cost: 90, hp: 90, dmg: 40, blast: 48, vmax: 460, unlock: 2,
      desc: 'Lobs a heavy shell with a wide blast. Great against groups.',
      paths: [
        { n: 'Big Blast', tiers: [
          { n: 'Packed charge', d: '+25% blast size', m: { blast: 1.25 } },
          { n: 'Heavy shell', d: '+25% damage, +15% blast', m: { dmg: 1.25, blast: 1.15 } },
          { n: 'Earthshaker', d: '+30% damage, +40% blast', m: { dmg: 1.3, blast: 1.4 } }] },
        { n: 'Scatter', tiers: [
          { n: 'Twin burst', d: 'Shell splits in two at the top of its arc', m: { split: 2 } },
          { n: 'Triple burst', d: 'Shell splits in three', m: { split: 3 } },
          { n: 'Steel rain', d: 'Shell splits in five', m: { split: 5 } }] }]
    },
    lancer: {
      models: [
        { key: 'stch', name: 'Saint-Chamond', short: 'St-Chamond', from: 'France', year: 1917, fact: 'A long hull built around a powerful 75 mm field gun, the hardest-hitting tank gun of its day.' },
        { key: 'su85', name: 'SU-85', short: 'SU-85', from: 'Soviet Union', year: 1943, fact: 'A tank hunter on the T-34 chassis, with a long 85 mm gun in a low, sloped hull.' }],
      name: 'Lancer', role: 'Tank hunter', cost: 110, hp: 90, dmg: 72, blast: 16, vmax: 580, grav: .8, unlock: 4,
      desc: 'A fast, flat shot that hits hard. Small blast, so aim true.',
      paths: [
        { n: 'Armor Breaker', tiers: [
          { n: 'Hard shot', d: '+25% damage', m: { dmg: 1.25 } },
          { n: 'Tungsten core', d: 'Ignores armor, +15% damage', m: { pierce: 1, dmg: 1.15 } },
          { n: 'Through and through', d: 'Passes through the first tank it hits', m: { thru: 1 } }] },
        { n: 'Ambusher', tiers: [
          { n: 'Hot load', d: 'More range', m: { vadd: 80 } },
          { n: 'First strike', d: '+50% damage to undamaged enemies', m: { first: .5 } },
          { n: 'Giant killer', d: '+60% damage to heavies and bosses', m: { giant: .6 } }] }]
    },
    ironside: {
      models: [
        { key: 'mk4', name: 'Mark IV', short: 'Mark IV', from: 'Britain', year: 1917, fact: 'The lozenge-shaped heavy that led the first massed tank attack, at Cambrai.' },
        { key: 'churchill', name: 'Churchill', short: 'Churchill', from: 'Britain', year: 1941, fact: 'Slow, but so thickly armored and sure-footed it climbed hills other tanks could not.' }],
      name: 'Ironside', role: 'Heavy', cost: 160, hp: 180, dmg: 60, blast: 38, vmax: 560, armor: 4, unlock: 5,
      desc: 'Thick armor and a big gun. Costly, but it holds.',
      paths: [
        { n: 'Fortress', tiers: [
          { n: 'Bolted plate', d: '+30% health', m: { hp: 1.3 } },
          { n: 'Sloped armor', d: 'Shrugs off 5 more damage per hit', m: { aadd: 5 } },
          { n: 'Field workshop', d: 'Repairs itself a little every round, +20% health', m: { regen: .15, hp: 1.2 } }] },
        { n: 'Siege Gun', tiers: [
          { n: 'Heavy charge', d: '+20% damage', m: { dmg: 1.2 } },
          { n: 'Demolition shell', d: '+30% blast size', m: { blast: 1.3 } },
          { n: 'Breakthrough gun', d: '+35% damage and more range', m: { dmg: 1.35, vadd: 60 } }] }]
    }
  };
  D.TANK_ORDER = ['badger', 'mule', 'lancer', 'ironside'];
  /* The real tank a garage slot is, for its era. Slot ids (badger, mule, ...) never change: saves depend on them. */
  D.model = function (type, era) { return D.TANKS[type].models[(era || 1) >= 2 ? 1 : 0]; };

  /* What a tank is worth in parts, given its garage record {era,a,b}. */
  D.spent = function (rec) {
    if (!rec) return 0; let s = 0;
    for (const k of ['a', 'b']) for (let i = 0; i < (rec[k] || 0); i++) s += D.TIER_COST[i];
    if ((rec.era || 1) >= 2) s += D.ERA_COST;
    return s;
  };
  /* Final battle numbers for a tank type with a garage record. */
  D.stats = function (type, rec) {
    const T = D.TANKS[type]; rec = rec || {};
    const s = { hp: T.hp, dmg: T.dmg, blast: T.blast, vmax: T.vmax, armor: T.armor || 0, grav: T.grav || 1, shots: 1, split: 0, crit: 1, pierce: 0, thru: 0, regen: 0, prev: 1, first: 0, giant: 0, era: rec.era || 1, a: rec.a || 0, b: rec.b || 0 };
    if (s.era >= 2) { s.hp *= 1.35; s.dmg *= 1.3; s.vmax += 40; s.armor += 2; }
    [['a', 0], ['b', 1]].forEach(([k, pi]) => {
      for (let i = 0; i < (rec[k] || 0); i++) {
        const m = T.paths[pi].tiers[i].m;
        if (m.dmg) s.dmg *= m.dmg; if (m.blast) s.blast *= m.blast; if (m.hp) s.hp *= m.hp; if (m.vadd) s.vmax += m.vadd; if (m.aadd) s.armor += m.aadd;
        if (m.prev) s.prev *= m.prev; if (m.shots) s.shots = m.shots; if (m.split) s.split = m.split; if (m.crit) s.crit = m.crit;
        if (m.pierce) s.pierce = 1; if (m.thru) s.thru = m.thru; if (m.regen) s.regen = m.regen; if (m.first) s.first = m.first; if (m.giant) s.giant = m.giant;
      }
    });
    s.hp = Math.round(s.hp); s.dmg = Math.round(s.dmg * 10) / 10; s.blast = Math.round(s.blast);
    return s;
  };

  /* ---------- special shells, bought with battle cash ---------- */
  D.SHELLS = {
    std: { name: 'Standard', short: 'STD', cost: 0, unlock: 0, d: 'Your tank\'s normal shell. Never runs out.' },
    he: { name: 'Blockbuster', short: 'HE', cost: 40, unlock: 1, d: 'A much bigger blast.' },
    ap: { name: 'Piercer', short: 'AP', cost: 35, unlock: 3, d: 'Double damage, ignores armor, tiny blast.' },
    cluster: { name: 'Scatterpack', short: 'CL', cost: 50, unlock: 6, d: 'Breaks into four bomblets.' }
  };
  D.SHELL_ORDER = ['std', 'he', 'ap', 'cluster'];

  /* ---------- the enemy: the Varn Dominion ---------- */
  D.ENEMIES = {
    rattler: { name: 'Rattler', hp: 46, spd: 180, dmg: 12, blast: 20, range: 420, acc: .064, leak: 1, pts: 40, cash: 11, r: 14, vmax: 440 },
    trundler: { name: 'Trundler', hp: 90, spd: 115, dmg: 20, blast: 24, range: 540, acc: .053, leak: 2, pts: 70, cash: 17, r: 18, vmax: 480 },
    ram: { name: 'Ram', hp: 68, spd: 220, dmg: 0, range: 0, leak: 4, pts: 60, cash: 14, r: 16 },
    lobber: { name: 'Lobber', hp: 50, spd: 100, dmg: 29, blast: 40, range: 860, hold: 700, acc: .1, high: 1, leak: 2, pts: 90, cash: 21, r: 17, vmax: 560 },
    bulwark: { name: 'Bulwark', hp: 220, spd: 75, dmg: 33, blast: 28, range: 560, acc: .045, armor: 8, leak: 5, pts: 160, cash: 34, r: 23, vmax: 500, heavy: 1 },
    gasbag: { name: 'Gasbag', hp: 70, spd: 108, dmg: 36, blast: 36, range: 0, fly: 250, leak: 3, pts: 120, cash: 25, r: 22 },
    juggernaut: { name: 'The Juggernaut', hp: 1200, spd: 52, dmg: 36, blast: 32, range: 820, acc: .056, armor: 6, shots: 2, leak: 99, pts: 1500, cash: 150, r: 44, vmax: 560, heavy: 1, boss: 1, escort: 'rattler' },
    dart: { name: 'Dart', hp: 80, spd: 240, dmg: 15, blast: 20, range: 440, acc: .06, leak: 2, pts: 70, cash: 14, r: 14, vmax: 460 },
    stalker: { name: 'Stalker', hp: 140, spd: 140, dmg: 26, blast: 26, range: 640, acc: .04, armor: 3, leak: 3, pts: 130, cash: 25, r: 19, vmax: 540 },
    stormcart: { name: 'Stormcart', hp: 70, spd: 110, dmg: 18, blast: 30, range: 900, hold: 760, acc: .13, high: 1, shots: 3, leak: 2, pts: 140, cash: 28, r: 17, vmax: 580 },
    warhog: { name: 'Warhog', hp: 390, spd: 77, dmg: 45, blast: 32, range: 620, acc: .042, armor: 12, leak: 6, pts: 260, cash: 50, r: 25, vmax: 540, heavy: 1 },
    vulture: { name: 'Vulture', hp: 90, spd: 270, dmg: 39, blast: 38, range: 0, fly: 310, leak: 3, pts: 150, cash: 28, r: 20 },
    colossus: { name: 'The Colossus', hp: 2900, spd: 44, dmg: 54, blast: 44, range: 960, acc: .053, armor: 11, shots: 2, leak: 99, pts: 3000, cash: 300, r: 56, vmax: 600, heavy: 1, boss: 1, escort: 'dart' }
  };

  /* ---------- missions ----------
     hills: [center, width, height] bumps (negative height = a dip). slots: where tanks can dig in.
     waves: each wave is a list of groups [enemy, count, first round, rounds between each]. */
  D.MISSIONS = [
    { id: 'm1', era: 1, name: 'First Light', sky: 'dawn', seed: 11, cash: 150, wind: 0,
      blurb: 'Scouts are probing the meadow at Mill Creek. Dig in and turn them back.',
      hills: [[300, 180, 46], [760, 220, -18], [1150, 200, 28]], slots: [130, 225, 320, 415, 510],
      waves: [[['rattler', 2, 0, 1]], [['rattler', 3, 0, 1]], [['trundler', 1, 0, 0], ['rattler', 2, 1, 0]], [['trundler', 2, 0, 1], ['rattler', 3, 1, 0]], [['trundler', 3, 0, 1], ['rattler', 4, 0, 1]]] },
    { id: 'm2', era: 1, name: 'Orchard Ridge', sky: 'noon', seed: 23, cash: 160, wind: 1,
      blurb: 'Hold the ridge above the orchard. Watch for Rams: they carry no gun, they just charge the line.',
      hills: [[250, 150, 80], [520, 110, 30], [900, 260, -26], [1250, 160, 40]], slots: [120, 210, 290, 400, 520],
      waves: [[['rattler', 4, 0, 1]], [['trundler', 2, 0, 1], ['ram', 1, 1, 0]], [['ram', 2, 0, 1], ['rattler', 4, 0, 0]], [['trundler', 4, 0, 1], ['ram', 2, 1, 1]], [['trundler', 4, 0, 1], ['rattler', 4, 1, 0], ['ram', 3, 1, 1]]],
      unlockTank: 'mule' },
    { id: 'm3', era: 1, name: 'The Mud Flats', sky: 'overcast', seed: 37, cash: 190, wind: 1,
      blurb: 'Lobbers hang back and shell you from far away. Reach out and silence them.',
      hills: [[180, 120, 30], [430, 90, 52], [700, 150, -30], [1000, 140, 36], [1280, 120, 20]], slots: [115, 200, 330, 430, 525],
      waves: [[['trundler', 3, 0, 1], ['rattler', 2, 1, 0]], [['lobber', 1, 0, 0], ['trundler', 3, 0, 1]], [['ram', 3, 0, 1], ['lobber', 1, 0, 0], ['rattler', 4, 1, 0]], [['lobber', 2, 0, 1], ['trundler', 4, 0, 1]], [['lobber', 2, 0, 1], ['trundler', 4, 0, 1], ['ram', 2, 1, 1]]] },
    { id: 'm4', era: 1, name: 'Quarry Road', sky: 'dusk', seed: 41, cash: 210, wind: 1,
      blurb: 'Heavy Bulwarks are grinding up the quarry road, and Gasbags drift overhead with bombs.',
      hills: [[160, 140, 70], [470, 100, 24], [640, 90, -40], [860, 120, 60], [1180, 180, 18]], slots: [110, 195, 285, 455, 540],
      waves: [[['trundler', 4, 0, 1]], [['bulwark', 1, 0, 0], ['rattler', 4, 1, 0]], [['gasbag', 1, 0, 0], ['trundler', 4, 0, 1]], [['bulwark', 1, 0, 0], ['lobber', 2, 0, 1], ['ram', 3, 1, 1]], [['gasbag', 2, 0, 1], ['trundler', 4, 0, 1], ['rattler', 3, 1, 0]], [['bulwark', 2, 0, 1], ['lobber', 2, 0, 1], ['trundler', 4, 1, 1]]],
      unlockTank: 'lancer' },
    { id: 'm5', era: 1, name: 'The Juggernaut', sky: 'storm', seed: 53, cash: 260, wind: 1, boss: 'juggernaut',
      blurb: 'The Dominion\'s land-ship is coming, and nothing has stopped it yet. Be the first.',
      hills: [[220, 160, 60], [520, 90, 34], [800, 240, -24], [1200, 200, 30]], slots: [115, 205, 300, 420, 525],
      waves: [[['trundler', 4, 0, 1], ['rattler', 3, 1, 0]], [['lobber', 2, 0, 1], ['ram', 3, 1, 1]], [['bulwark', 1, 0, 0], ['trundler', 4, 0, 1]], [['gasbag', 2, 0, 1], ['rattler', 5, 0, 1]], [['bulwark', 2, 0, 1], ['lobber', 2, 0, 1]], [['juggernaut', 1, 0, 0], ['trundler', 3, 1, 1]]],
      unlockTank: 'ironside' },
    { id: 'm6', era: 2, name: 'Snowline', sky: 'snow', seed: 67, cash: 240, wind: 1,
      blurb: 'A new war, and new machines. Refit your tanks in the garage. Fast Darts and hard-hitting Stalkers cross the frozen pass.',
      hills: [[200, 170, 64], [560, 120, 20], [780, 110, -34], [1040, 150, 50], [1300, 120, 30]], slots: [120, 210, 300, 440, 535],
      waves: [[['dart', 4, 0, 1]], [['stalker', 2, 0, 1], ['dart', 3, 1, 0]], [['stalker', 2, 0, 1], ['ram', 3, 1, 1], ['lobber', 1, 0, 0]], [['bulwark', 2, 0, 1], ['dart', 5, 0, 1]], [['stalker', 4, 0, 1], ['dart', 4, 1, 1]]] },
    { id: 'm7', era: 2, name: 'Harbor Heights', sky: 'harbor', seed: 71, cash: 250, wind: 1,
      blurb: 'Stormcarts fire rockets in threes from far beyond the cranes. Don\'t let them settle in.',
      hills: [[150, 120, 84], [380, 100, 40], [620, 130, -20], [940, 200, 26], [1240, 120, 54]], slots: [110, 190, 340, 420, 530],
      waves: [[['stalker', 2, 0, 1], ['dart', 3, 0, 0]], [['stormcart', 1, 0, 0], ['stalker', 3, 0, 1]], [['dart', 5, 0, 1], ['ram', 3, 1, 1]], [['stormcart', 2, 0, 1], ['bulwark', 1, 0, 0], ['stalker', 2, 1, 0]], [['stormcart', 2, 0, 1], ['stalker', 4, 0, 1]], [['warhog', 1, 0, 0], ['stalker', 4, 1, 1], ['stormcart', 1, 0, 0]]] },
    { id: 'm8', era: 2, name: 'Night Convoy', sky: 'night', seed: 83, cash: 260, wind: 1,
      blurb: 'They move under cover of dark. Vultures dive in fast from above: lead your shots.',
      hills: [[240, 130, 50], [460, 80, 70], [720, 160, -28], [980, 130, 44], [1260, 140, 24]], slots: [125, 220, 330, 460, 545],
      waves: [[['stalker', 4, 0, 1]], [['vulture', 1, 0, 0], ['dart', 4, 0, 1]], [['stormcart', 1, 0, 0], ['stalker', 4, 0, 1]], [['vulture', 2, 0, 1], ['bulwark', 2, 0, 1]], [['warhog', 1, 0, 0], ['dart', 5, 1, 1], ['stormcart', 2, 0, 1]], [['warhog', 2, 0, 1], ['stalker', 4, 1, 1], ['vulture', 2, 1, 1]]] },
    { id: 'm9', era: 2, name: 'The Iron Gap', sky: 'steel', seed: 97, cash: 280, wind: 1,
      blurb: 'Everything they have is pouring through the gap. This is the last line before the Colossus.',
      hills: [[170, 130, 72], [400, 110, 30], [660, 100, -44], [900, 110, 64], [1150, 110, -20], [1320, 90, 40]], slots: [110, 200, 300, 420, 530],
      waves: [[['stalker', 4, 0, 1], ['dart', 3, 1, 0]], [['warhog', 1, 0, 0], ['stormcart', 1, 0, 0], ['ram', 3, 1, 1]], [['vulture', 2, 0, 1], ['stalker', 4, 0, 1]], [['warhog', 2, 0, 1], ['stormcart', 2, 0, 1]], [['stalker', 5, 0, 1], ['vulture', 2, 1, 1], ['dart', 4, 1, 1]], [['warhog', 3, 0, 1], ['stormcart', 2, 0, 1], ['stalker', 4, 1, 1]]] },
    { id: 'm10', era: 2, name: 'The Colossus', sky: 'inferno', seed: 109, cash: 320, wind: 1, boss: 'colossus',
      blurb: 'A fortress on tracks, with a gun that out-ranges everything you own. End this.',
      hills: [[230, 170, 70], [540, 100, 40], [820, 220, -30], [1180, 220, 34]], slots: [115, 205, 300, 430, 535],
      waves: [[['stalker', 4, 0, 1], ['dart', 4, 0, 1]], [['stormcart', 2, 0, 1], ['stalker', 3, 1, 1]], [['warhog', 1, 0, 0], ['vulture', 2, 0, 1], ['ram', 3, 1, 1]], [['warhog', 2, 0, 1], ['stormcart', 2, 0, 1]], [['vulture', 3, 0, 1], ['dart', 5, 0, 1], ['stalker', 3, 1, 1]], [['warhog', 2, 0, 1], ['stalker', 5, 0, 1]], [['colossus', 1, 0, 0], ['stalker', 3, 1, 1], ['stormcart', 1, 2, 0]]] }
  ];
  D.MISSIONS.forEach((m, i) => { m.idx = i; m.line = 20; m.parts = 55 + i * 9; });

  /* Seeded random number helper (same recipe the battle uses). */
  D.rng = function (seed) { let s = seed | 0; return function () { s = (s + 0x6D2B79F5) | 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

  /* ---------- weekly battle: the same for everyone, worked out from the date ---------- */
  D.weekNow = function () { return Math.floor((Date.now() - 345600000) / 604800000); };   // weeks start Monday (UTC)
  D.WEEK_NAMES = ['Cinder Fields', 'Hollow Bridge', 'Raven Hill', 'The Salt Road', 'Windmill Rise', 'Grey Crossing', 'Foxglove Farm', 'Black Pine Pass', 'Miller\'s Reach', 'The Long Wall', 'Thistle Down', 'Lantern Quay'];
  D.LOANER = { era: 2, a: 2, b: 1 };
  const weekCache = {};
  D.weekly = function (w) {
    if (weekCache[w]) return weekCache[w];
    const r = D.rng(w * 7919 + 13), pick = a => a[Math.floor(r() * a.length)];
    const hills = [[140 + r() * 160, 110 + r() * 70, 40 + r() * 50]];
    for (let x = 430 + r() * 80; x < 1340; x += 170 + r() * 150) hills.push([x, 90 + r() * 130, (r() < .38 ? -1 : 1) * (18 + r() * 46)]);
    const pool = [['rattler', 1], ['trundler', 2], ['ram', 2], ['dart', 2], ['lobber', 3], ['stalker', 4], ['gasbag', 3], ['bulwark', 5], ['stormcart', 5], ['vulture', 5], ['warhog', 8]];
    const waves = [];
    for (let i = 0; i < 8; i++) {
      let budget = 8 + i * 5.5, groups = [], tries = 0;
      const avail = pool.filter(p => p[1] <= 2 + i * 1.2);
      while (budget >= 1 && groups.length < 4 && tries++ < 20) {
        const p = pick(avail), n = Math.max(1, Math.min(4, Math.floor(budget / p[1] * (.3 + r() * .5))));
        if (p[1] * n > budget) continue;
        groups.push([p[0], n, Math.floor(r() * 2.4), 1 + (r() < .25 ? 1 : 0)]); budget -= p[1] * n;
      }
      if (!groups.length) groups.push(['trundler', 2, 0, 1]);
      groups[0][2] = 0; waves.push(groups);
    }
    return weekCache[w] = { id: 'wk' + w, week: w, weekly: 1, era: 2, idx: 99, name: D.WEEK_NAMES[((w % 12) + 12) % 12], sky: pick(['dawn', 'noon', 'overcast', 'dusk', 'snow', 'harbor', 'steel', 'night']), seed: w * 31 + 5, cash: 300, wind: 1, line: 20, parts: 0,
      blurb: 'This week\'s shared battlefield. Everyone gets the same ground, the same enemy and the same loaner tanks.', hills, slots: [115, 205, 300, 420, 530], waves };
  };
  D.mission = function (id) { return String(id).startsWith('wk') ? D.weekly(+String(id).slice(2)) : D.MISSIONS.find(m => m.id === id); };

  /* Build the ground for a mission: an array of heights, one every DX units. */
  D.terrain = function (M) {
    const r = D.rng(M.seed), p = [r() * 6.3, r() * 6.3, r() * 6.3], h = [];
    for (let i = 0; i < D.N; i++) {
      const x = i * D.DX; let y = D.GROUND;
      for (const b of M.hills) y -= b[2] * Math.exp(-Math.pow((x - b[0]) / b[1], 2));
      y -= 7 * Math.sin(x * .013 + p[0]) + 4 * Math.sin(x * .031 + p[1]) + 2 * Math.sin(x * .083 + p[2]);
      h.push(y);
    }
    for (const sx of M.slots) {                // a level pad for each emplacement
      const c = Math.round(sx / D.DX); let a = 0; for (let i = c - 4; i <= c + 4; i++) a += h[i]; a /= 9;
      for (let i = c - 8; i <= c + 8; i++) { const k = Math.min(1, (8 - Math.abs(i - c)) / 4); h[i] = h[i] * (1 - k) + a * k; }
    }
    for (let i = 0; i < 24; i++) { const k = Math.min(1, (24 - i) / 10); h[i] = h[i] * (1 - k) + (h[24] - 4) * k; }   // level ground under the command post
    return h.map(v => Math.round(v * 10) / 10);
  };
})();
