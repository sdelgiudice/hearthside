'use strict';
/* ============ Tank Assault: game data ============
   Tanks, upgrade trees, shells, special attacks, call-ins, defenses, looks, enemies, missions and the weekly battle.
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
  D.DIFF = [                // prev = how much of the shot's path the aiming line shows. rush = rounds after a wave has all arrived before the next comes anyway (0 = never: it waits until the field is clear)
    { hp: .62, dmg: .7, err: 1.35, cash: 1.3, prev: 1, wind: 14, parts: 1, rush: 0 },
    { hp: .85, dmg: .95, err: 1, cash: 1.1, prev: .5, wind: 28, parts: 1.5, rush: 3 },
    { hp: 1.3, dmg: 1.28, err: .82, cash: .92, prev: .2, wind: 42, parts: 2.2, rush: 1 }
  ];
  D.TIER_COST = [40, 90, 160, 260];
  D.SQUAD = 5;
  D.MAXUP = 6;            // upgrades a single tank can hold, across its three branches
  D.ABIL_FROM = 1;        // special attacks arrive in the second battle
  D.ERAS = ['', 'The first tanks · 1916 to 1918', 'Wartime armor · 1939 to 1945', 'Cold War · 1950 to 1970', 'Modern armor · 1980 to today'];
  D.ERA_SHORT = ['', 'First tanks', 'Wartime', 'Cold War', 'Modern'];
  /* How much stronger each era's tanks are than the one before. */
  D.ERA = [null, { hp: 1, dmg: 1, v: 0, arm: 0, cost: 1 }, { hp: 1.35, dmg: 1.3, v: 40, arm: 2, cost: 1.25 }, { hp: 1.75, dmg: 1.65, v: 70, arm: 4, cost: 1.5 }, { hp: 2.2, dmg: 2.05, v: 100, arm: 6, cost: 1.8 }];

  /* ---------- the five kinds of tank, each with its own upgrade tree ----------
     Three branches of four tiers. A tank can hold up to six upgrades, in any mix. */
  const tr = (n, tiers) => ({ n, tiers: tiers.map(t => ({ n: t[0], d: t[1], m: t[2] })) });
  D.ROLES = {
    light: { name: 'Light', hp: 80, dmg: 34, blast: 28, vmax: 510, cost: 60, desc: 'Cheap and quick.',
      tree: [
        tr('Quick Loader', [['Drilled crew', '+20% damage', { dmg: 1.2 }], ['Double tap', 'Fires two shells each turn', { shots: 2 }], ['Triple volley', 'Fires three shells each turn', { shots: 3 }], ['Hot barrels', '+25% damage', { dmg: 1.25 }]]),
        tr('Sharpshooter', [['Range finder', 'Longer aiming line', { prev: 1.5 }], ['Long barrel', '+15% damage and more range', { dmg: 1.15, vadd: 70 }], ['Dead eye', 'Direct hits deal double damage', { crit: 2 }], ['Hard core shot', 'Ignores armor', { pierce: 1 }]]),
        tr('Field Craft', [['Light kit', 'Costs 15% less to deploy', { cheap: .85 }], ['Welded plate', '+25% health', { hp: 1.25 }], ['Sharp crew', 'Special attack ready a round sooner', { cdr: 1 }], ['Veterans', '+20% damage, +25% cash from its kills', { dmg: 1.2, salvage: .25 }]])] },
    medium: { name: 'Medium', hp: 112, dmg: 44, blast: 32, vmax: 530, armor: 1, cost: 85, desc: 'Good at everything.',
      tree: [
        tr('Gunnery', [['Gun drill', '+15% damage', { dmg: 1.15 }], ['Better sights', '+15% damage and more range', { dmg: 1.15, vadd: 40 }], ['Aimed fire', 'Direct hits deal +50% damage', { crit: 1.5 }], ['Rapid fire', 'Fires two shells each turn', { shots: 2 }]]),
        tr('Armor', [['Extra plate', '+25% health', { hp: 1.25 }], ['Spaced armor', 'Shrugs off 4 more damage per hit', { aadd: 4 }], ['Field repairs', 'Repairs itself a little every round', { regen: .1 }], ['Assault armor', '+35% health', { hp: 1.35 }]]),
        tr('Support', [['Common parts', 'Costs 15% less to deploy', { cheap: .85 }], ['Salvage crew', '+25% cash from its kills', { salvage: .25 }], ['Sharp crew', 'Special attack ready a round sooner', { cdr: 1 }], ['High explosive', '+35% blast size', { blast: 1.35 }]])] },
    heavy: { name: 'Heavy', hp: 180, dmg: 60, blast: 38, vmax: 560, armor: 4, cost: 160, desc: 'Thick armor and a big gun.',
      tree: [
        tr('Fortress', [['Bolted plate', '+30% health', { hp: 1.3 }], ['Sloped armor', 'Shrugs off 5 more damage per hit', { aadd: 5 }], ['Field workshop', 'Repairs itself every round, +20% health', { regen: .15, hp: 1.2 }], ['Iron wall', '+40% health, repairs faster', { hp: 1.4, regen: .22 }]]),
        tr('Siege Gun', [['Heavy charge', '+20% damage', { dmg: 1.2 }], ['Demolition shell', '+30% blast size', { blast: 1.3 }], ['Breakthrough gun', '+35% damage and more range', { dmg: 1.35, vadd: 60 }], ['Super-heavy shell', '+30% damage and blast', { dmg: 1.3, blast: 1.3 }]]),
        tr('Command', [['Standard issue', 'Costs 15% less to deploy', { cheap: .85 }], ['Mechanics', 'Repairs itself a little every round', { regen: .1 }], ['Sharp crew', 'Special attack ready a round sooner', { cdr: 1 }], ['Old guard', '+40% health', { hp: 1.4 }]])] },
    hunter: { name: 'Tank hunter', hp: 90, dmg: 72, blast: 16, vmax: 580, grav: .8, cost: 110, desc: 'A fast, flat shot that hits hard.',
      tree: [
        tr('Armor Breaker', [['Hard shot', '+25% damage', { dmg: 1.25 }], ['Tungsten core', 'Ignores armor, +15% damage', { pierce: 1, dmg: 1.15 }], ['Through and through', 'Passes through the first tank it hits', { thru: 1 }], ['Lance', 'Passes through two tanks, +20% damage', { thru: 2, dmg: 1.2 }]]),
        tr('Ambusher', [['Hot load', 'More range', { vadd: 80 }], ['First strike', '+50% damage to undamaged enemies', { first: .5 }], ['Giant killer', '+60% damage to heavies and bosses', { giant: .6 }], ['Opening shot', 'Double damage to undamaged enemies', { first: 1 }]]),
        tr('Marksman', [['Range finder', 'Longer aiming line', { prev: 1.5 }], ['Aimed fire', 'Direct hits deal +60% damage', { crit: 1.6 }], ['Sharp crew', 'Special attack ready a round sooner', { cdr: 1 }], ['Long shot', '+50% damage to distant targets', { far: .5 }]])] },
    artillery: { name: 'Artillery', hp: 90, dmg: 40, blast: 48, vmax: 460, cost: 90, desc: 'A heavy shell with a wide blast.',
      tree: [
        tr('Big Blast', [['Packed charge', '+25% blast size', { blast: 1.25 }], ['Heavy shell', '+25% damage, +15% blast', { dmg: 1.25, blast: 1.15 }], ['Earthshaker', '+30% damage, +40% blast', { dmg: 1.3, blast: 1.4 }], ['Colossus shell', '+30% damage and blast', { dmg: 1.3, blast: 1.3 }]]),
        tr('Scatter', [['Twin burst', 'Shell splits in two at the top of its arc', { split: 2 }], ['Triple burst', 'Shell splits in three', { split: 3 }], ['Steel rain', 'Shell splits in five', { split: 5 }], ['Storm of steel', 'Shell splits in seven', { split: 7 }]]),
        tr('Fire Support', [['Long charge', 'More range', { vadd: 60 }], ['Fire shells', 'Enemies hit keep burning for two rounds', { burn: 8 }], ['Sharp crew', 'Special attack ready a round sooner', { cdr: 1 }], ['Counter-battery', '+50% damage to distant targets', { far: .5 }]])] }
  };

  /* ---------- special attacks: each tank has one, ready again after a few rounds ---------- */
  D.ABIL = {
    burst: { cd: 2, d: 'Six quick, light shots along your aim.' },
    salvo: { cd: 3, d: 'Three shells at once, spread short, true and long.' },
    heavy: { cd: 3, d: 'One shell with double damage and a much bigger blast.' },
    snipe: { cd: 3, d: 'A very fast, flat shot that ignores armor.' },
    fortify: { cd: 4, d: 'Skip firing to repair a third of its health and brace against the next hits.' }
  };

  /* ---------- the tanks: real ones, by era ----------
     unlock = campaign battles you must have won. price = parts to requisition it instead (once you have won `unlock` battles).
     sig = something only this tank has. t = small tweaks to its role's numbers. */
  const tk = (id, name, short, from, year, era, role, unlock, price, ab, abn, sig, t, fact) => ({ id, name, short, from, year, era, role, unlock, price, ab, abn, sig: { n: sig[0], d: sig[1], m: sig[2] }, t: t || {}, fact });
  D.TANK_LIST = [
    tk('ft', 'Renault FT', 'FT', 'France', 1917, 1, 'light', 0, 0, 'burst', 'Machine-gun burst', ['Small target', 'Enemies find it harder to hit', { evade: 1.35 }], null, 'The first tank with a turret that turned all the way round. Nearly every tank since has copied its layout.'),
    tk('schneider', 'Schneider CA1', 'Schneider', 'France', 1916, 1, 'medium', 1, 0, 'salvo', 'Rapid fire', ['Sturdy hull', '+20% health', { hp: 1.2 }], { dmg: .92 }, 'France\'s first tank, built on a farm tractor chassis with a wire-cutting prow.'),
    tk('gc', 'Gun Carrier Mark I', 'Gun Carrier', 'Britain', 1917, 1, 'artillery', 2, 0, 'heavy', 'Full charge', ['Heavy howitzer', '+15% blast size', { blast: 1.15 }], null, 'The first self-propelled gun. It carried a heavy howitzer across mud no horse team could cross.'),
    tk('whippet', 'Whippet', 'Whippet', 'Britain', 1918, 1, 'light', 3, 0, 'burst', 'Four-gun burst', ['Twin guns', 'Fires two shells each turn', { shots: 2 }], { dmg: .85, cost: 1.25 }, 'A fast medium tank armed only with machine guns. One famous crew fought on for nine hours behind enemy lines.'),
    tk('stch', 'Saint-Chamond', 'St-Chamond', 'France', 1917, 1, 'hunter', 4, 0, 'snipe', 'Direct fire', ['75 mm field gun', '+15% damage', { dmg: 1.15 }], null, 'A long hull built around a powerful 75 mm field gun, the hardest-hitting tank gun of its day.'),
    tk('mk4', 'Mark IV', 'Mark IV', 'Britain', 1917, 1, 'heavy', 5, 0, 'salvo', 'Broadside', ['Sponson crews', 'Special attack ready a round sooner', { cdr: 1 }], null, 'The lozenge-shaped heavy that led the first massed tank attack, at Cambrai.'),
    tk('sherman', 'M4 Sherman', 'Sherman', 'United States', 1942, 2, 'medium', 5, 0, 'salvo', 'Rapid fire', ['Reliable', 'Repairs itself a little every round', { regen: .08 }], null, 'Reliable and easy to fix, and built in huge numbers: about 50,000 of them.'),
    tk('cromwell', 'Cromwell', 'Cromwell', 'Britain', 1944, 2, 'light', 5, 200, 'burst', 'Besa burst', ['Fast mover', 'Costs less and is harder to hit', { cheap: .85, evade: 1.25 }], null, 'One of the fastest tanks of the war, with a Rolls-Royce engine descended from the Spitfire\'s.'),
    tk('t34', 'T-34', 'T-34', 'Soviet Union', 1940, 2, 'medium', 5, 250, 'salvo', 'Rapid fire', ['Sloped armor', 'Shrugs off 3 more damage per hit', { aadd: 3 }], { cost: .95 }, 'Sloped armor, wide tracks and a strong gun in one simple design. More than 80,000 were built.'),
    tk('firefly', 'Sherman Firefly', 'Firefly', 'Britain', 1944, 2, 'hunter', 5, 300, 'snipe', '17-pounder shot', ['17-pounder', 'Ignores armor', { pierce: 1 }], { hp: 1.15 }, 'A Sherman refitted with the long British 17-pounder, one of the few Allied guns that could beat the heaviest armor.'),
    tk('priest', 'M7 Priest', 'Priest', 'United States', 1942, 2, 'artillery', 6, 0, 'heavy', 'Full charge', ['105 mm howitzer', '+15% blast size', { blast: 1.15 }], null, 'A howitzer on a Sherman chassis. Crews named it for the pulpit-shaped machine gun ring.'),
    tk('su85', 'SU-85', 'SU-85', 'Soviet Union', 1943, 2, 'hunter', 7, 0, 'snipe', 'Aimed shot', ['Low profile', 'Enemies find it harder to hit', { evade: 1.3 }], null, 'A tank hunter on the T-34 chassis, with a long 85 mm gun in a low, sloped hull.'),
    tk('matilda', 'Matilda II', 'Matilda', 'Britain', 1939, 2, 'heavy', 8, 0, 'fortify', 'Hull down', ['Queen of the Desert', 'Shrugs off 6 more damage per hit', { aadd: 6 }], { dmg: .85, cost: .85 }, 'So thickly armored that early in the war almost nothing could knock it out.'),
    tk('churchill', 'Churchill', 'Churchill', 'Britain', 1941, 2, 'heavy', 9, 0, 'fortify', 'Dig in', ['Hill climber', '+20% health', { hp: 1.2 }], null, 'Slow, but so thickly armored and sure-footed it climbed hills other tanks could not.'),
    tk('patton', 'M48 Patton', 'Patton', 'United States', 1953, 3, 'medium', 10, 0, 'salvo', 'Rapid fire', ['Rangefinder', 'Longer aiming line', { prev: 1.5 }], null, 'A rounded cast hull and turret with an optical rangefinder: one of the mainstays of the 1950s.'),
    tk('centurion', 'Centurion', 'Centurion', 'Britain', 1945, 3, 'hunter', 10, 350, 'snipe', 'L7 shot', ['Accurate gun', 'Direct hits deal +50% damage', { crit: 1.5 }], { hp: 1.3, grav: 1.1 }, 'Often called the first main battle tank. Its 105 mm gun became the standard across the West.'),
    tk('amx13', 'AMX-13', 'AMX-13', 'France', 1952, 3, 'light', 11, 0, 'burst', 'Autoloader burst', ['Autoloader', 'Fires two shells each turn', { shots: 2 }], { dmg: .85 }, 'A light tank whose whole turret rocks up and down, fed by one of the first automatic loaders.'),
    tk('m109', 'M109', 'M109', 'United States', 1963, 3, 'artillery', 12, 0, 'heavy', 'Charge eight', ['Long reach', 'More range', { vadd: 80 }], null, 'The most widely used self-propelled howitzer in the world, still in service after sixty years.'),
    tk('t55', 'T-55', 'T-55', 'Soviet Union', 1958, 3, 'medium', 13, 0, 'salvo', 'Rapid fire', ['Built in thousands', 'Costs 25% less to deploy', { cheap: .75 }], { hp: .95 }, 'The most-produced tank in history: low, simple and tough.'),
    tk('chieftain', 'Chieftain', 'Chieftain', 'Britain', 1966, 3, 'heavy', 14, 0, 'fortify', 'Hull down', ['Thick front', 'Shrugs off 6 more damage per hit', { aadd: 6 }], null, 'Its driver lay almost flat so the hull could be lower, behind the thickest armor of its day.'),
    tk('leopard2', 'Leopard 2', 'Leopard 2', 'Germany', 1979, 4, 'medium', 15, 0, 'salvo', 'Rapid fire', ['Stabilized gun', 'Direct hits deal +50% damage', { crit: 1.5 }], null, 'Fast, hard-hitting and used by nearly twenty countries.'),
    tk('challenger2', 'Challenger 2', 'Challenger', 'Britain', 1998, 4, 'hunter', 15, 450, 'snipe', 'Long shot', ['Longest reach', '+50% damage to distant targets', { far: .5 }], { hp: 1.35, grav: 1.1 }, 'Its predecessor holds the record for the longest tank-on-tank hit: over three miles.'),
    tk('leclerc', 'Leclerc', 'Leclerc', 'France', 1992, 4, 'light', 16, 0, 'burst', 'Autoloader burst', ['Autoloader', 'Fires two shells each turn', { shots: 2 }], { dmg: .9, hp: 1.2, cost: 1.2 }, 'Lighter than its rivals, with an automatic loader that fires a shell every five seconds.'),
    tk('pzh2000', 'PzH 2000', 'PzH 2000', 'Germany', 1998, 4, 'artillery', 17, 0, 'heavy', 'Guided round', ['Burst fire', 'Shell splits in two at the top of its arc', { split: 2 }], null, 'Can fire several shells on different arcs so they all land at the same moment.'),
    tk('merkava', 'Merkava', 'Merkava', 'Israel', 1979, 4, 'heavy', 18, 0, 'fortify', 'Hull down', ['Crew first', 'Repairs itself every round', { regen: .12 }], null, 'Built engine-first so the whole power plant shields the crew.'),
    tk('abrams', 'M1 Abrams', 'Abrams', 'United States', 1980, 4, 'heavy', 19, 0, 'salvo', 'Rapid fire', ['Composite armor', 'Shrugs off 8 more damage per hit', { aadd: 8 }], { dmg: 1.1 }, 'Driven by a gas turbine, like a helicopter\'s, behind layered composite armor.')
  ];
  D.TANKS = {}; D.TANK_LIST.forEach(t => D.TANKS[t.id] = t);
  D.TANK_ORDER = D.TANK_LIST.map(t => t.id);
  D.OLD = { badger: ['ft', 'sherman'], mule: ['gc', 'priest'], lancer: ['stch', 'su85'], ironside: ['mk4', 'churchill'] };   // the first version's four garage slots

  /* May this tank buy tier i (0-based) of branch k ('a','b','c')? Any mix of branches, up to D.MAXUP upgrades in all. */
  D.canTier = function (rec, k, i) { return (rec[k] || 0) === i && i < 4 && (rec.a || 0) + (rec.b || 0) + (rec.c || 0) < D.MAXUP; };
  /* What a tank's upgrades cost in parts. */
  D.spent = function (rec) { let s = 0; if (rec) for (const k of ['a', 'b', 'c']) for (let i = 0; i < (rec[k] || 0); i++) s += D.TIER_COST[i]; return s; };
  /* Final battle numbers for a tank with its garage record {a,b,c}. */
  D.stats = function (id, rec) {
    const T = D.TANKS[id], R = D.ROLES[T.role], E = D.ERA[T.era], t = T.t; rec = rec || {};
    const s = { id, role: T.role, era: T.era, hp: R.hp * E.hp * (t.hp || 1), dmg: R.dmg * E.dmg * (t.dmg || 1), blast: R.blast * (t.blast || 1), vmax: R.vmax + E.v, armor: (R.armor || 0) + E.arm, grav: (R.grav || 1) * (t.grav || 1),
      cost: R.cost * E.cost * (t.cost || 1), shots: 1, split: 0, crit: 1, pierce: 0, thru: 0, regen: 0, prev: 1, first: 0, giant: 0, far: 0, burn: 0, evade: 1, cdr: 0, salvage: 0, a: rec.a || 0, b: rec.b || 0, c: rec.c || 0, ab: T.ab };
    const use = m => {
      if (m.dmg) s.dmg *= m.dmg; if (m.blast) s.blast *= m.blast; if (m.hp) s.hp *= m.hp; if (m.vadd) s.vmax += m.vadd; if (m.aadd) s.armor += m.aadd; if (m.prev) s.prev *= m.prev;
      if (m.shots) s.shots = Math.max(s.shots, m.shots); if (m.split) s.split = Math.max(s.split, m.split); if (m.crit) s.crit = Math.max(s.crit, m.crit); if (m.pierce) s.pierce = 1; if (m.thru) s.thru = Math.max(s.thru, m.thru);
      if (m.regen) s.regen = Math.max(s.regen, m.regen); if (m.first) s.first = Math.max(s.first, m.first); if (m.giant) s.giant = m.giant; if (m.far) s.far = Math.max(s.far, m.far); if (m.burn) s.burn = m.burn * E.dmg;
      if (m.evade) s.evade *= m.evade; if (m.cdr) s.cdr += m.cdr; if (m.cheap) s.cost *= m.cheap; if (m.salvage) s.salvage += m.salvage;
    };
    use(T.sig.m);
    ['a', 'b', 'c'].forEach((k, bi) => { for (let i = 0; i < (rec[k] || 0); i++) use(R.tree[bi].tiers[i].m); });
    s.hp = Math.round(s.hp); s.dmg = Math.round(s.dmg * 10) / 10; s.blast = Math.round(s.blast); s.cost = Math.round(s.cost / 5) * 5; s.cd = Math.max(1, D.ABIL[T.ab].cd - s.cdr);
    return s;
  };

  /* ---------- shells ----------  unlock = campaign battles won. free = handed out at the start of every battle. */
  D.SHELLS = {
    std: { name: 'Standard', short: 'STD', cost: 0, unlock: 0, d: 'Your tank\'s normal shell. Never runs out.' },
    he: { name: 'Blockbuster', short: 'HE', cost: 40, unlock: 1, free: 2, d: 'A much bigger blast.' },
    ap: { name: 'Piercer', short: 'AP', cost: 35, unlock: 2, free: 2, d: 'Double damage, ignores armor, tiny blast.' },
    cluster: { name: 'Scatterpack', short: 'CL', cost: 50, unlock: 3, free: 1, d: 'Breaks into four bomblets.' },
    bounce: { name: 'Skipper', short: 'SK', cost: 35, unlock: 4, d: 'Skips off the ground once and flies on.' },
    fire: { name: 'Firebrand', short: 'FB', cost: 45, unlock: 5, d: 'Leaves the ground burning for two rounds.' },
    flak: { name: 'Sky burst', short: 'AA', cost: 40, unlock: 3, d: 'Bursts near anything flying, for double damage.' },
    bunker: { name: 'Bunker buster', short: 'BB', cost: 60, unlock: 4, d: 'Double damage to heavies and bosses, and digs deep.' },
    smoke: { name: 'Smoke', short: 'SM', cost: 30, unlock: 6, d: 'Enemies inside the cloud cannot fire for two rounds.' },
    tri: { name: 'Trident', short: 'TR', cost: 55, unlock: 8, d: 'Three shells in a fan.' }
  };
  D.SHELL_ORDER = ['std', 'he', 'ap', 'cluster', 'bounce', 'fire', 'flak', 'bunker', 'smoke', 'tri'];

  /* ---------- commander call-ins: bring two to a battle ---------- */
  D.CALLS = {
    barrage: { name: 'Artillery barrage', short: 'Barrage', uses: 2, unlock: 2, aim: 1, d: 'Five shells rain around the spot you pick.' },
    airstrike: { name: 'Air strike', short: 'Air strike', uses: 1, unlock: 5, aim: 1, d: 'A bomber lays a line of heavy bombs across the spot you pick.' },
    smoke: { name: 'Smoke screen', short: 'Smoke', uses: 2, unlock: 6, d: 'Hides your line: enemy shots go wild this round.' },
    repair: { name: 'Repair crew', short: 'Repair', uses: 1, unlock: 7, d: 'Every tank you have gets half its health back.' },
    missile: { name: 'Guided missile', short: 'Missile', uses: 2, unlock: 11, aim: 1, d: 'One missile that homes on the enemy nearest the spot you pick.' },
    drone: { name: 'Drone strike', short: 'Drones', uses: 1, unlock: 16, d: 'Drones hit the three strongest enemies on the field.' }
  };
  D.CALL_ORDER = ['barrage', 'airstrike', 'smoke', 'repair', 'missile', 'drone'];

  /* ---------- defenses you place on the field ---------- */
  D.TRAPS = {
    mine: { name: 'Mine', cost: 30, unlock: 3, d: 'Blows up under the first enemy that drives over it.' },
    wire: { name: 'Barbed wire', cost: 25, unlock: 4, d: 'Stops the next two enemies that reach it for a round each.' },
    bags: { name: 'Sandbags', cost: 40, unlock: 5, onTank: 1, d: 'Tap one of your tanks: the bags soak up the next hits.' }
  };
  D.TRAP_ORDER = ['mine', 'wire', 'bags'];

  /* ---------- looks: earned with campaign stars ---------- */
  D.PAINTS = [['', 'Factory', 0], ['#7a7448', 'Khaki', 0], ['#4f6238', 'Forest', 3], ['#b59a62', 'Desert sand', 6], ['#6c7480', 'Slate', 10], ['#3f4a58', 'Night blue', 15], ['#8a4a3a', 'Rust red', 21], ['#dfe3dc', 'Winter white', 28], ['#2a2c2e', 'Black', 36], ['#b8943a', 'Parade gold', 50]];
  D.CAMOS = [['', 'Plain', 0], ['blotch', 'Blotches', 2], ['stripe', 'Stripes', 5], ['splinter', 'Splinter', 9], ['winter', 'Whitewash', 14], ['pixel', 'Digital', 24]];
  D.MARKS = [['chevron', 'Chevron', 0], ['bars', 'Bars', 1], ['diamond', 'Diamond', 4], ['number', 'Number', 8], ['bolt', 'Lightning', 12], ['none', 'None', 0]];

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
    colossus: { name: 'The Colossus', hp: 2900, spd: 44, dmg: 54, blast: 44, range: 960, acc: .053, armor: 11, shots: 2, leak: 99, pts: 3000, cash: 300, r: 56, vmax: 600, heavy: 1, boss: 1, escort: 'dart' },
    lynx: { name: 'Lynx', hp: 130, spd: 235, dmg: 26, blast: 22, range: 460, acc: .055, leak: 2, pts: 110, cash: 20, r: 14, vmax: 480, era: 3 },
    sabre: { name: 'Sabre', hp: 250, spd: 135, dmg: 44, blast: 28, range: 680, acc: .038, armor: 6, leak: 3, pts: 200, cash: 36, r: 20, vmax: 560, era: 3 },
    mammoth: { name: 'Mammoth', hp: 520, spd: 75, dmg: 58, blast: 34, range: 660, acc: .04, armor: 16, leak: 7, pts: 400, cash: 72, r: 26, vmax: 560, heavy: 1, era: 3 },
    hailstorm: { name: 'Hailstorm', hp: 120, spd: 105, dmg: 25, blast: 32, range: 940, hold: 780, acc: .12, high: 1, shots: 4, leak: 2, pts: 210, cash: 40, r: 17, vmax: 600, era: 3 },
    hornet: { name: 'Hornet', hp: 130, spd: 150, dmg: 30, blast: 26, range: 520, hold: 400, acc: .06, fly: 250, gunship: 1, leak: 3, pts: 240, cash: 44, r: 20, vmax: 520, era: 3 },
    leviathan: { name: 'The Leviathan', hp: 3600, spd: 42, dmg: 66, blast: 46, range: 980, acc: .05, armor: 16, shots: 3, leak: 99, pts: 5000, cash: 500, r: 58, vmax: 620, heavy: 1, boss: 1, escort: 'lynx', era: 3 },
    viper: { name: 'Viper', hp: 190, spd: 250, dmg: 34, blast: 22, range: 480, acc: .05, leak: 2, pts: 150, cash: 24, r: 14, vmax: 500, era: 4 },
    titan: { name: 'Titan', hp: 360, spd: 140, dmg: 56, blast: 30, range: 720, acc: .034, armor: 9, leak: 3, pts: 280, cash: 44, r: 20, vmax: 580, era: 4 },
    behemoth: { name: 'Behemoth', hp: 760, spd: 78, dmg: 76, blast: 36, range: 700, acc: .038, armor: 22, leak: 8, pts: 560, cash: 90, r: 27, vmax: 580, heavy: 1, era: 4 },
    firestorm: { name: 'Firestorm', hp: 170, spd: 110, dmg: 44, blast: 36, range: 1000, hold: 820, acc: .07, high: 1, shots: 2, leak: 2, pts: 300, cash: 50, r: 17, vmax: 620, era: 4 },
    reaper: { name: 'Reaper', hp: 70, spd: 240, dmg: 40, blast: 30, range: 0, fly: 300, leak: 1, pts: 160, cash: 22, r: 13, era: 4 },
    overlord: { name: 'The Overlord', hp: 4800, spd: 40, dmg: 84, blast: 50, range: 1050, acc: .048, armor: 22, shots: 3, leak: 99, pts: 8000, cash: 700, r: 62, vmax: 640, heavy: 1, boss: 1, escort: 'viper', era: 4 }
  };

  /* ---------- missions ----------
     hills: [center, width, height] bumps (negative height = a dip). slots: where tanks can dig in.
     waves: each wave is a list of groups [enemy, count, first round, rounds between each]. */
  D.MISSIONS = [
    { id: 'm1', era: 1, name: 'First Light', sky: 'dawn', seed: 11, cash: 150, wind: 0,
      blurb: 'Scouts are probing the meadow at Mill Creek. Dig in and turn them back.',
      hills: [[300, 180, 46], [760, 220, -18], [1150, 200, 28]], slots: [130, 225, 320, 415, 510],
      waves: [[['rattler', 2, 0, 1]], [['rattler', 3, 0, 1]], [['trundler', 1, 0, 0], ['rattler', 2, 1, 0]], [['trundler', 2, 0, 1], ['rattler', 2, 1, 0]]] },
    { id: 'm2', era: 1, name: 'Orchard Ridge', sky: 'noon', seed: 23, cash: 160, wind: 1,
      blurb: 'Hold the ridge above the orchard. Watch for Rams: they carry no gun, they just charge the line.',
      hills: [[250, 150, 80], [520, 110, 30], [900, 260, -26], [1250, 160, 40]], slots: [120, 210, 290, 400, 520],
      waves: [[['rattler', 4, 0, 1]], [['trundler', 2, 0, 1], ['ram', 1, 1, 0]], [['ram', 2, 0, 1], ['rattler', 4, 0, 0]], [['trundler', 4, 0, 1], ['ram', 2, 1, 1]], [['trundler', 4, 0, 1], ['rattler', 4, 1, 0], ['ram', 3, 1, 1]]] },
    { id: 'm3', era: 1, name: 'The Mud Flats', sky: 'overcast', seed: 37, cash: 190, wind: 1,
      blurb: 'Lobbers hang back and shell you from far away. Reach out and silence them.',
      hills: [[180, 120, 30], [430, 90, 52], [700, 150, -30], [1000, 140, 36], [1280, 120, 20]], slots: [115, 200, 330, 430, 525],
      waves: [[['trundler', 3, 0, 1], ['rattler', 2, 1, 0]], [['lobber', 1, 0, 0], ['trundler', 3, 0, 1]], [['ram', 3, 0, 1], ['lobber', 1, 0, 0], ['rattler', 4, 1, 0]], [['lobber', 2, 0, 1], ['trundler', 4, 0, 1]], [['lobber', 2, 0, 1], ['trundler', 4, 0, 1], ['ram', 2, 1, 1]]] },
    { id: 'm4', era: 1, name: 'Quarry Road', sky: 'dusk', seed: 41, cash: 210, wind: 1,
      blurb: 'Heavy Bulwarks are grinding up the quarry road, and Gasbags drift overhead with bombs.',
      hills: [[160, 140, 70], [470, 100, 24], [640, 90, -40], [860, 120, 60], [1180, 180, 18]], slots: [110, 195, 285, 455, 540],
      waves: [[['trundler', 4, 0, 1]], [['bulwark', 1, 0, 0], ['rattler', 4, 1, 0]], [['gasbag', 1, 0, 0], ['trundler', 4, 0, 1]], [['bulwark', 1, 0, 0], ['lobber', 2, 0, 1], ['ram', 3, 1, 1]], [['gasbag', 2, 0, 1], ['trundler', 4, 0, 1], ['rattler', 3, 1, 0]], [['bulwark', 2, 0, 1], ['lobber', 2, 0, 1], ['trundler', 4, 1, 1]]] },
    { id: 'm5', era: 1, name: 'The Juggernaut', sky: 'storm', seed: 53, cash: 260, wind: 1, boss: 'juggernaut',
      blurb: 'The Dominion\'s land-ship is coming, and nothing has stopped it yet. Be the first.',
      hills: [[220, 160, 60], [520, 90, 34], [800, 240, -24], [1200, 200, 30]], slots: [115, 205, 300, 420, 525],
      waves: [[['trundler', 4, 0, 1], ['rattler', 3, 1, 0]], [['lobber', 2, 0, 1], ['ram', 3, 1, 1]], [['bulwark', 1, 0, 0], ['trundler', 4, 0, 1]], [['gasbag', 2, 0, 1], ['rattler', 5, 0, 1]], [['bulwark', 2, 0, 1], ['lobber', 2, 0, 1]], [['juggernaut', 1, 0, 0], ['trundler', 3, 1, 1]]] },
    { id: 'm6', era: 2, name: 'Snowline', sky: 'snow', seed: 67, cash: 240, wind: 1,
      blurb: 'A new war, and new machines. Fast Darts and hard-hitting Stalkers cross the frozen pass.',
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
      waves: [[['stalker', 4, 0, 1], ['dart', 4, 0, 1]], [['stormcart', 2, 0, 1], ['stalker', 3, 1, 1]], [['warhog', 1, 0, 0], ['vulture', 2, 0, 1], ['ram', 3, 1, 1]], [['warhog', 2, 0, 1], ['stormcart', 2, 0, 1]], [['vulture', 3, 0, 1], ['dart', 5, 0, 1], ['stalker', 3, 1, 1]], [['warhog', 2, 0, 1], ['stalker', 5, 0, 1]], [['colossus', 1, 0, 0], ['stalker', 3, 1, 1], ['stormcart', 1, 2, 0]]] },
    { id: 'm11', era: 3, name: 'Checkpoint Sierra', sky: 'desert', seed: 127, cash: 380, wind: 1,
      blurb: 'A new age of armor. Lynx scouts race across the sand, with Sabres close behind.',
      hills: [[210, 170, 56], [540, 110, 26], [800, 200, -26], [1120, 180, 40]], slots: [118, 208, 300, 425, 530],
      waves: [[['lynx', 4, 0, 1]], [['sabre', 2, 0, 1], ['lynx', 3, 1, 0]], [['sabre', 3, 0, 1], ['ram', 3, 1, 1]], [['hailstorm', 1, 0, 0], ['sabre', 3, 0, 1]], [['sabre', 4, 0, 1], ['lynx', 4, 1, 1]]] },
    { id: 'm12', era: 3, name: 'Monsoon Road', sky: 'jungle', seed: 131, cash: 390, wind: 1,
      blurb: 'Hornet gunships hover over the tree line and rocket anything that shows itself. Sky burst shells bring them down.',
      hills: [[160, 130, 74], [420, 110, 34], [660, 120, -30], [930, 140, 52], [1250, 130, 30]], slots: [112, 200, 310, 425, 532],
      waves: [[['sabre', 3, 0, 1], ['lynx', 2, 0, 0]], [['hornet', 1, 0, 0], ['sabre', 3, 0, 1]], [['hailstorm', 2, 0, 1], ['lynx', 4, 0, 1]], [['hornet', 2, 0, 1], ['mammoth', 1, 0, 0]], [['sabre', 4, 0, 1], ['hailstorm', 1, 0, 0], ['lynx', 3, 1, 1]], [['mammoth', 1, 0, 0], ['hornet', 2, 0, 1], ['sabre', 3, 1, 1]]] },
    { id: 'm13', era: 3, name: 'Steel Curtain', sky: 'overcast', seed: 137, cash: 400, wind: 1,
      blurb: 'Mammoths lead a wall of armor across the plain. Thin them out before they reach your guns.',
      hills: [[240, 150, 60], [500, 90, 44], [760, 180, -32], [1060, 150, 46], [1300, 100, 20]], slots: [120, 215, 320, 440, 540],
      waves: [[['sabre', 4, 0, 1]], [['mammoth', 1, 0, 0], ['lynx', 4, 0, 1]], [['hailstorm', 2, 0, 1], ['sabre', 3, 0, 1]], [['mammoth', 2, 0, 1], ['ram', 3, 1, 1]], [['hornet', 2, 0, 1], ['sabre', 4, 0, 1]], [['mammoth', 2, 0, 1], ['hailstorm', 2, 0, 1], ['sabre', 3, 1, 1]]] },
    { id: 'm14', era: 3, name: 'Hornet\'s Nest', sky: 'dusk', seed: 139, cash: 420, wind: 1,
      blurb: 'They own the sky tonight. Keep sandbags on your best tanks and your sky bursts ready.',
      hills: [[180, 140, 70], [440, 100, 30], [680, 110, -40], [900, 120, 60], [1180, 150, 24]], slots: [112, 200, 300, 430, 535],
      waves: [[['hornet', 2, 0, 1], ['lynx', 3, 0, 1]], [['sabre', 4, 0, 1], ['hornet', 1, 1, 0]], [['mammoth', 1, 0, 0], ['hornet', 2, 0, 1], ['lynx', 3, 1, 1]], [['hailstorm', 3, 0, 1], ['sabre', 3, 0, 1]], [['hornet', 3, 0, 1], ['mammoth', 2, 0, 1]], [['sabre', 5, 0, 1], ['hornet', 2, 1, 1], ['hailstorm', 2, 0, 1]]] },
    { id: 'm15', era: 3, name: 'The Leviathan', sky: 'storm', seed: 149, cash: 460, wind: 1, boss: 'leviathan',
      blurb: 'Three guns, armor like a cliff, and an escort that never ends. Bring everything.',
      hills: [[230, 170, 66], [540, 100, 40], [820, 220, -28], [1180, 220, 34]], slots: [116, 206, 300, 430, 535],
      waves: [[['sabre', 4, 0, 1], ['lynx', 3, 0, 1]], [['hailstorm', 2, 0, 1], ['hornet', 2, 0, 1]], [['mammoth', 2, 0, 1], ['sabre', 3, 1, 1]], [['hornet', 3, 0, 1], ['lynx', 5, 0, 1]], [['mammoth', 2, 0, 1], ['hailstorm', 2, 0, 1]], [['leviathan', 1, 0, 0], ['sabre', 3, 1, 1], ['hornet', 1, 2, 0]]] },
    { id: 'm16', era: 4, name: 'Glass Desert', sky: 'desert', seed: 151, cash: 480, wind: 1,
      blurb: 'Today\'s machines: Vipers that cross the field in a blink and Titans that rarely miss.',
      hills: [[200, 170, 60], [560, 120, 24], [800, 120, -34], [1060, 160, 48], [1310, 100, 26]], slots: [120, 210, 302, 440, 536],
      waves: [[['viper', 4, 0, 1]], [['titan', 2, 0, 1], ['viper', 3, 1, 0]], [['titan', 3, 0, 1], ['ram', 3, 1, 1]], [['firestorm', 1, 0, 0], ['titan', 3, 0, 1]], [['titan', 4, 0, 1], ['viper', 4, 1, 1]]] },
    { id: 'm17', era: 4, name: 'Neon Outskirts', sky: 'city', seed: 157, cash: 500, wind: 1,
      blurb: 'Firestorm launchers sit beyond the overpass and strike with frightening accuracy. Smoke blinds them.',
      hills: [[150, 120, 80], [390, 100, 40], [630, 130, -22], [950, 200, 28], [1250, 120, 50]], slots: [110, 192, 340, 424, 532],
      waves: [[['titan', 3, 0, 1], ['viper', 2, 0, 0]], [['firestorm', 2, 0, 1], ['titan', 2, 0, 1]], [['reaper', 3, 0, 1], ['viper', 4, 0, 1]], [['behemoth', 1, 0, 0], ['firestorm', 1, 0, 0], ['titan', 2, 1, 1]], [['titan', 4, 0, 1], ['reaper', 3, 1, 1]], [['behemoth', 1, 0, 0], ['firestorm', 2, 0, 1], ['titan', 3, 1, 1]]] },
    { id: 'm18', era: 4, name: 'Drone Valley', sky: 'steel', seed: 163, cash: 520, wind: 1,
      blurb: 'Reaper drones come in swarms, low and fast. Lead them, or fill the sky with flak.',
      hills: [[240, 130, 52], [460, 80, 70], [720, 160, -30], [980, 130, 46], [1260, 140, 24]], slots: [124, 220, 330, 460, 545],
      waves: [[['reaper', 3, 0, 1], ['titan', 2, 0, 1]], [['viper', 5, 0, 1], ['reaper', 2, 1, 1]], [['behemoth', 1, 0, 0], ['reaper', 4, 0, 1]], [['firestorm', 2, 0, 1], ['titan', 4, 0, 1]], [['behemoth', 2, 0, 1], ['reaper', 4, 0, 1]], [['titan', 5, 0, 1], ['firestorm', 2, 0, 1], ['reaper', 3, 1, 1]]] },
    { id: 'm19', era: 4, name: 'Last Ridge', sky: 'snow', seed: 167, cash: 540, wind: 1,
      blurb: 'Behemoths in column, with everything else around them. Hold here and only the Overlord is left.',
      hills: [[170, 130, 74], [400, 110, 30], [660, 100, -44], [900, 110, 64], [1150, 110, -20], [1320, 90, 40]], slots: [110, 200, 300, 420, 530],
      waves: [[['titan', 4, 0, 1], ['viper', 3, 1, 0]], [['behemoth', 1, 0, 0], ['firestorm', 2, 0, 1], ['ram', 3, 1, 1]], [['reaper', 4, 0, 1], ['titan', 4, 0, 1]], [['behemoth', 2, 0, 1], ['firestorm', 2, 0, 1]], [['titan', 5, 0, 1], ['reaper', 4, 1, 1], ['viper', 4, 1, 1]], [['behemoth', 3, 0, 1], ['firestorm', 2, 0, 1], ['titan', 4, 1, 1]]] },
    { id: 'm20', era: 4, name: 'The Overlord', sky: 'inferno', seed: 173, cash: 600, wind: 1, boss: 'overlord',
      blurb: 'The Dominion\'s last and greatest machine. Three eras of war end on this field.',
      hills: [[230, 170, 70], [540, 100, 40], [820, 220, -30], [1180, 220, 34]], slots: [115, 205, 300, 430, 535],
      waves: [[['titan', 4, 0, 1], ['viper', 4, 0, 1]], [['firestorm', 2, 0, 1], ['titan', 3, 1, 1]], [['behemoth', 1, 0, 0], ['reaper', 4, 0, 1], ['ram', 3, 1, 1]], [['behemoth', 2, 0, 1], ['firestorm', 2, 0, 1]], [['reaper', 5, 0, 1], ['viper', 5, 0, 1], ['titan', 3, 1, 1]], [['behemoth', 2, 0, 1], ['titan', 5, 0, 1]], [['overlord', 1, 0, 0], ['titan', 3, 1, 1], ['firestorm', 1, 2, 0]]] }
  ];
  D.MISSIONS.forEach((m, i) => { m.idx = i; m.line = 20; m.parts = 55 + i * 9; m.unlock = D.TANK_LIST.filter(t => !t.price && t.unlock === i + 1).map(t => t.id); });

  /* Seeded random number helper (same recipe the battle uses). */
  D.rng = function (seed) { let s = seed | 0; return function () { s = (s + 0x6D2B79F5) | 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

  /* ---------- weekly battle: the same for everyone, worked out from the date ---------- */
  D.weekNow = function () { return Math.floor((Date.now() - 345600000) / 604800000); };   // weeks start Monday (UTC)
  D.WEEK_NAMES = ['Cinder Fields', 'Hollow Bridge', 'Raven Hill', 'The Salt Road', 'Windmill Rise', 'Grey Crossing', 'Foxglove Farm', 'Black Pine Pass', 'Miller\'s Reach', 'The Long Wall', 'Thistle Down', 'Lantern Quay'];
  D.LOAN_SQUAD = ['sherman', 't34', 'priest', 'su85', 'churchill'];   // the weekly battle's loaner tanks, the same for everyone
  D.LOANER = { a: 2, b: 1, c: 0 };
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
  /* The training ground: a quiet field with wooden targets that never move or shoot. game.js runs the lesson; the far-off "wave" only keeps the battle open. */
  D.ENEMIES.target = { name: 'Target', hp: 30, spd: 0, dmg: 0, blast: 0, range: 0, acc: 0, leak: 0, pts: 10, cash: 0, r: 14, vmax: 400 };
  D.TRAIN = { id: 'train', train: 1, era: 1, idx: 0, name: 'Training ground', sky: 'noon', seed: 5, cash: 400, wind: 0, line: 20, parts: 0, unlock: [],
    hills: [[280, 200, 34], [820, 260, 14]], slots: [130, 225, 320, 415, 510], targets: [620, 800, 980], waves: [[['target', 1, 1e9, 0]]] };
  D.mission = function (id) { return id === 'train' ? D.TRAIN : String(id).startsWith('wk') ? D.weekly(+String(id).slice(2)) : D.MISSIONS.find(m => m.id === id); };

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
