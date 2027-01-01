'use strict';
/* ============ Nibble Nook · world data ============
   Pure data for the island: outline, waters, river, SPOTS, paths, areas, plots. Loaded before world.js.
   Exposes window.NN_WORLDDATA. No literal island coordinates should live anywhere else.
   Axes: x = east (+) / west (-), z = south (+) / north (-), y = up. The Old Plaza is near the origin.
   world.js fills in the few spots that depend on where the shore really falls (pier, boat, ferry, reef, lamp climb). */
(function () {
  const LAWN = 1.0, UP = 4.0, TOP = 7.0;

  /* ---- outline: land is a smooth blend of round blobs, with bays bitten out, then two layers of noise ---- */
  const LAND = [   // [x, z, r]
    [0, 0, 80.6], [6.5, -52, 49.4], [-45.5, -45.5, 45.5], [52, -49.4, 41.6], [-71.5, 6.5, 41.6], [71.5, 13, 44.2], [91, -28.6, 23.4],
    [88.4, 36.4, 26], [6.5, 52, 41.6], [-52, 54.6, 36.4], [58.5, 58.5, 36.4], [2.6, -104, 32.5], [101.4, -67.6, 26], [-114.4, 36.4, 22.1],
    // the bolder headlands
    [-131, 47, 15],      // West Point pushed further out
    [117, -89, 14],      // North Cape tip
    [77, 95, 13],        // Lighthouse Point at the end of Long Strand
    [109, -27, 11.5], [107, 35, 11.5],   // the two horns that hold Coral Cove
    [-87, -93, 13],      // the north-west cape below the Observatory
    [-71, 93, 10],       // the marsh spit west of the river mouth
    [20, -139, 10],      // Cloudtop's northern nose
    [-22, -112, 9]       // a shoulder west of Cloudtop
  ];
  const BAYS = [       // [x, z, r]
    [117, 3, 24],        // Coral Cove
    [42, 115, 22],       // Harbour Bay, between the pier and Lighthouse Point
    [129, -70, 14],      // Hidden Cove
    [-125, -14, 18],     // West Bight, north of West Point
    [-52, -113, 17],     // Observatory Bay
    [63, -109, 18],      // the bay between Cloudtop and North Cape
    [109, 67, 16],       // Strand Bay, east of Long Strand
    [-105, 73, 14],      // Cave Bay, below the Cave Lookout
    [-18, 113, 9.5],     // a notch west of the ferry dock
    [-108, -58, 12]      // a bite out of the north-west shore
  ];
  const COAST = { K: 7.8, bayK: 3.2, n1: [.0385, 15.6], n2: [.123, 3.25] };

  /* ---- heights ---- */
  const CLIFF = [-40.3, 4.55, .0462, 2.34, .1154];   // the terrace line: z = a + b sin(c x) + d sin(e x + 1)
  const RAMP = { x0: 59.9, x1: 64.9 };                // the ramp up to the Highlands
  const CLOUD = { x: 6.5, z: -106.6, r: 19.5, y: TOP, ramp: { x0: 15.5, x1: 20.5 } };   // Cloudtop, the second tier, and its ramp on the south-east side
  const STRANDS = [[62, 79, 34], [100, 4, 26], [15, 96, 22], [-118, 52, 22],   // (keep the first four in this order)
    [-102.5, -12, 20], [123, -40, 15], [102, 50, 20], [-82, 86, 17], [-22, 101, 14], [-136, 60, 16], [-100, 62, 16], [112, 27, 14], [118, -22, 13], [-132, 28, 14], [-40, 100, 13], [84, 70, 16], [-118, 8, 13]];   // West Bight, the east shore, Strand Bay, the marsh shore, west of the ferry, the tip of West Point
  const COVES = [[88.8, -91.5, 20], [-48.5, -89.5, 21], [-87.6, -56.7, 16], [43, -109.5, 12.5]];   // [x, z, r] pocket beaches cut into the high northern coast, each with a gentle grassy slope down from the Highlands: North Cape, the north shore (Observatory Bay), the north-west, below Cloudtop. Keep each well clear of where the cliff line meets the shore, or it becomes a way up without the ramp.           // [x, z, reach]: where the beach is wider (Long Strand, Coral Cove, the harbour front, West Point)
  const MARSH = [[-61.1, 63.7, 19.5], [-49.4, 79.3, 11.7]];                             // Reedy Marsh: low wet ground

  /* ---- water ---- */
  const RIVER = [[9.1, -120.9], [3.9, -104], [0, -88.4], [-13, -78], [-26, -67.6], [-31.2, -54.6], [-33.8, -40.3], [-35.1, -26], [-31.2, -10.4], [-28.6, 5.2],
    [-33.8, 20.8], [-31.2, 36.4], [-36.4, 52], [-41.6, 67.6], [-46.8, 83.2], [-53.3, 106.6]];   // north to south; z must always increase
  const MOUTH_Z = 65;                                                              // south of this the river is River Mouth water
  const POND = { x: 31.2, z: -7.8, r: 9.5, y: .72, type: 'pond' };
  const LAKE = { x: 31, z: -76, r: 10, y: UP - .32, type: 'lake' };                 // Mountain Lake, on the terrace
  const POINT = { x: 76, z: 124, r: 4.6, y: 1.15 };                                 // the lighthouse islet
  const CAVE = { x: -104, z: 116, r: 7.5, y: .6, wr: 15, pool: { x: -104, z: 114.2, r: 3.1 } };   // the Sea Cave islet (same size and art as ever)
  const OPEN = { x: 16, z: 196, r: 21, y: -.15, hold: false };                      // the Open Sea, reached by rowboat
  const REEF = { x: 103, z: 3, r: 16 };                                             // Coral Cove (x is set from the real shore)
  const HOT = { x: 20.8, z: -97.5, r: 2.5, y: TOP - .22 };                          // the hot spring on Cloudtop (scenery, not a fishing water)
  const FAR = { x: -160, z: -80, r: 9 };                                            // Far Isle: a shape in the haze for later
  const PIER = { x: 15.6, hw: 1.1, len: 16.5 }, FERRY = { x: -10.4, hw: 1.1, len: 11 }, WALK = { x: 76, hw: 1 };
  const BRIDGES = [[-29.1, 3.9], [-36.4, 52.5], [-29.5, -60]];                      // east-west decks where paths cross the river
  const BOARDWALKS = [                                                             // diagonal decks over the marsh: a line of points and a width
    { pts: [[-57.2, 57.2], [-55.9, 67.6], [-52.9, 79.2]], w: 2.2 },
    { pts: [[-57.2, 57.2], [-67.6, 65], [-76, 73.4]], w: 2.2 }
  ];
  const WATER_SEEDS = { sea: [-2, 112], mouth: [-46.8, 83.2], river: [-30, 20.8], cliff: [-31.2, -54.6] };   // where the map writes these names (the rest are set from the places)

  /* ---- areas (for scatter, ground colour, bugs and sounds later) ---- */
  const AREAS = [   // { type, x, z, r }
    { type: 'woods', x: -67.6, z: -26, r: 20.8 }, { type: 'woods', x: -88.4, z: -18.2, r: 13 }, { type: 'woods', x: -83.2, z: 36.4, r: 11.7, birch: 1 }, { type: 'woods', x: 39, z: 46.8, r: 11.7, birch: 1 },   // birch: 1 = a pale birch grove
    { type: 'woods', x: 5.2, z: -33.8, r: 9.1 }, { type: 'woods', x: -101.4, z: 13, r: 10.4 },
    { type: 'pines', x: -39, z: -67.6, r: 19.5 }, { type: 'pines', x: 54.6, z: -67.6, r: 18.2 }, { type: 'pines', x: 2.6, z: -57.2, r: 13 }, { type: 'pines', x: 83.2, z: -52, r: 11.7 }, { type: 'pines', x: 101.4, z: -70.2, r: 16.9 },
    { type: 'pines', x: -78, z: -70, r: 12 },
    { type: 'meadow', x: 52, z: -16.9, r: 16.9 }, { type: 'meadow', x: -11.7, z: -25, r: 10.4 },
    { type: 'marsh', x: -61.1, z: 63.7, r: 19.5 }, { type: 'marsh', x: -49.4, z: 79.3, r: 11.7 },
    { type: 'field', x: -115.7, z: 40.3, r: 13 }
  ];
  const TOWNS = [[0, 2.6, 26], [5, 66, 36], [8, 33, 24], [-72, 5, 26], [74, 12, 26]];   // [x, z, r]: tidier ground (fewer wild trees and tufts)
  const PAVED = [{ x: 0, z: 2.6, r: 7 }, { x: 5.2, z: 65, r: 6.5 }, { x: -67.6, z: 9.1, r: 8.5 }];   // Old Plaza, Harbour Square, Lantern Court

  /* ---- landmarks and dressing that help you know where you are ---- */
  const LANDMARKS = {
    greatTree: { x: -72, z: -28 },          // the great old tree of Whisper Woods
    standingStone: { x: 112, z: -90 },      // the standing stone on North Cape
    signposts: [                            // windswept signposts at the crossroads (boards read top to bottom)
      { x: 10.6, z: 31.5, boards: ['\u2191 Old Plaza', 'Nook Lane \u2192', '\u2193 Harbour'] },
      { x: 57.6, z: -16.6, boards: ['\u2191 The Highlands', '\u2190 Pond', '\u2193 Nook Lane'] },
      { x: 64.2, z: 19.4, boards: ["\u2190 Makers' Row", 'Coral Cove \u2192', '\u2193 Long Strand'] },
      { x: 49.6, z: 71.6, boards: ['\u2191 Nook Lane', '\u2190 Harbour', 'Lighthouse \u2192'] },
      { x: -54.6, z: 51.2, boards: ['\u2191 Lantern Court', 'Harbour \u2192', '\u2193 Cave Lookout'] },
      { x: 17.4, z: -63.6, boards: ['\u2191 Cloudtop', '\u2190 Clifftop Bridge', 'The Ramp \u2192'] },
      { x: -56.4, z: 5.4, boards: ['\u2191 Whisper Woods', '\u2190 Museum', 'Old Plaza \u2192'] },
      { x: 58.4, z: -40.2, boards: ['\u2190 Mountain Lake', "Gull's Rest \u2192", '\u2193 The Meadow'] }
    ]
  };
  const DISTRICTS = [   // the thirteen district names and where the map writes them
    { x: 0, z: 14.6, label: 'Old Plaza' }, { x: 8, z: 59, label: 'Harbour Village' }, { x: 8, z: 41, label: "Makers' Row" }, { x: -67.6, z: 24, label: 'Lantern Court' }, { x: 74, z: 44, label: 'Nook Lane' },
    { x: 4, z: -44.5, label: 'The Highlands' }, { x: 6.5, z: -124, label: 'Cloudtop' }, { x: -68, z: -30, label: 'Whisper Woods' }, { x: 52, z: -30, label: 'Buttercup Meadow' }, { x: -62, z: 49, label: 'Reedy Marsh' },
    { x: -122, z: 56, label: 'West Point' }, { x: 60, z: 86, label: 'Long Strand' }, { x: 104, z: -98, label: 'North Cape' }
  ];
  const BRIDGE_STYLE = ['red', 'rope', 'stone'];   // in the order of BRIDGES: by the plaza, at the marsh, on the heights

  /* ---- places ---- */
  const AQ = { x: -71.5, z: -11.7, hw: 4.9, hd: 2.1, ex: -2.3 };   // the Family Aquarium hall: centre, half width, half depth, where the entrance sits along its front
  const B = (x, z, w, d, more) => Object.assign({ x, z, r: Math.max(w, d) / 2 + .4, door: { x, z: +(z + d / 2 + .9).toFixed(2) }, w, d }, more || {});   // a building: every door faces south (+z)
  const SPOTS = {
    // the Old Plaza (heart)
    spawn: { x: 12, z: -2 },
    plaza: { x: 0, z: 2.6 },
    board: { x: -7.8, z: -1.3, r: .9 },
    hall: B(10.4, -11.7, 10, 7),
    projectBoard: { x: 3.2, z: -5.8, r: .9 },
    green: { x: -11.7, z: -26, r: 10 },
    teaHut: B(36.4, 17.6, 4.5, 4),
    // Harbour Village (south)
    harbour: { x: 5.2, z: 65, r: 6.5 },
    shop: { x: -13, z: 54.6, door: { x: -13, z: 57.8 }, r: 3.2 },
    tackle: B(20.8, 53.3, 6, 5),
    bank: B(-21, 71.5, 7, 5.5),
    inn: B(35.1, 65.6, 9, 6.5),
    booth: B(3.9, 78, 2.8, 2.8),
    ferry: { x: -10.4, z: 92 },                         // set from the real shore
    pierEnd: { x: 15.6, z: 113 },                       // set from the real shore
    boat: { x: 15, z: 108, ry: Math.PI, at: { x: 13.55, z: 108 } },   // mooring on the pier's west side; at = where the rowboat floats (set from the real shore)
    // Makers' Row
    tailor: B(-6.5, 31.2, 6, 5),
    workshop: B(23.4, 35.6, 7.5, 5.5),
    // Lantern Court (west)
    court: { x: -67.6, z: 9.1, r: 8.5 },
    tank: { x: -67.6, z: 10.4, r: 3.6 },                // the pavilion tank
    museum: { x: -89.7, z: 3.9, door: { x: -89.7, z: 9.3 }, r: 5.6 },
    aqua: { x: AQ.x, z: AQ.z, r: 5.2, door: { x: AQ.x + AQ.ex, z: AQ.z + 3.6 } },   // door = where you stand to go in and where you come out
    // Highlands
    lake: { x: LAKE.x, z: LAKE.z },
    gullsRest: { x: 80.6, z: -67.6 },
    summit: { x: 14.3, z: -111.8 },
    hotSpring: { x: HOT.x, z: HOT.z, r: HOT.r },
    // Meadow and Nook Lane (east)
    nook: { x: 68.9, z: 10.4, door: { x: 68.9, z: 13.5 }, r: 3.4, plot: { x: 76, z: 13.4 } },
    lane: [{ x: 80.6, z: -3.9 }, { x: 84.5, z: 21.5 }, { x: 76.7, z: 33.8 }, { x: 57.2, z: 29.9 }, { x: 72.8, z: -13 }],   // family cabins
    snorkel: { x: 89, z: 10, ry: Math.PI / 2 },
    reef: { x: 96, z: REEF.z },                         // set from the real shore
    // coasts and marsh
    point: { x: POINT.x, z: POINT.z },
    cave: { x: CAVE.x + 6.3, z: CAVE.z + 1.6, ry: -Math.PI / 2, at: { x: CAVE.x + 8.2, z: CAVE.z + 1.6 } },   // landing on the Sea Cave islet
    riverbank: { x: -25.5, z: 10 },
    marshBridge: { x: -30, z: 52.5 },                  // the lower river bridge, halfway from the riverbank to the mouth (set from the real bridge)
    // named stretches of shore (each is moved to the nearest dry sand)
    longStrand: { x: 62, z: 95 }, westPoint: { x: -133, z: 58 }, northCape: { x: 88.5, z: -90 }, marshShore: { x: -80.5, z: 81 }, northShore: { x: -49, z: -89 },
    lookoutCave: { x: -75.4, z: 73.2 },
    // grouped things (readers that loop over SPOTS skip these keys)
    homes: { pip: { x: 19, z: -4 }, marigold: { x: 48.1, z: -22.1 }, tuck: { x: -24.7, z: 15.6 }, barnaby: { x: -6.5, z: 59.8 }, odalie: { x: -78, z: 15.6 } },
    net: { a: { x: -52.5, z: 82 }, b: { x: -40.3, z: 82 } },
    shelter: [{ x: 10.4, z: -7.3, who: 'pip' }, { x: 36.4, z: 20.6, who: 'marigold' }, { x: -70.5, z: 13.4 }, { x: -64.7, z: 13.4 }],   // dry spots in the rain: town hall porch, tea hut porch, the pavilion's eaves
    plots: {   // family projects, built together later; marked only
      bridge: { x: -35.1, z: -23.9, label: 'Family Bridge', dz: -3.2 }, lift: { x: -52, z: -36.4, label: 'Old Lift' }, lampClimb: { x: 76, z: 120.4, label: 'Lamp Room' },   // dz: the bridge itself crosses a little upstream of its sign
      observatory: { x: -67.6, z: -74.1, label: 'Observatory', w: 7, d: 7, off: [-1.3, -.6] }, greenhouse: { x: 52, z: 9.1, label: 'Greenhouse', w: 6, d: 4.5 },
      boathouse: { x: 37.7, z: 84.5, label: 'Boathouse', w: 6, d: 5 }, windmill: { x: -114.4, z: 35.1, label: 'Windmill Farm', w: 6, d: 6 }
    },
    grow: {    // room to grow; marked only
      mine: { x: -78, z: -39, label: 'Old Mine' }, farIsle: { x: FAR.x, z: FAR.z, r: FAR.r, label: 'Far Isle' }, hiddenCove: { x: 114.4, z: -68.9, label: 'Hidden Cove' },
      lots: [{ x: 46, z: 41.6 }, { x: 52, z: 41.6 }, { x: 58, z: 41.6 }]
    },
    benches: [[-41.6, -32.5], [39, -61.1], [-6.5, -66.3], [44.2, 72.8], [-68.8, 33.8], [13, 16.9], [78, 6.5], [-15.6, -10.4], [-91, 21.2], [20.8, -83.2], [65.4, 41.6], [-10.4, 72.8], [93.6, -52]].map(([x, z]) => ({ x, z }))
  };
  SPOTS.greatTree = { x: LANDMARKS.greatTree.x, z: LANDMARKS.greatTree.z, r: 2.2 }; SPOTS.standingStone = { x: LANDMARKS.standingStone.x, z: LANDMARKS.standingStone.z, r: 1.6 };
  for (const c of SPOTS.lane) { c.r = 3; c.door = { x: c.x, z: c.z + 2.5 }; c.plot = { x: c.x + 6.8, z: c.z + 1.6 }; }
  SPOTS.lane[1].plot = { x: 78.9, z: 19.3 };   // this one's garden goes on the landward side, on grass rather than beach sand
  SPOTS.lane[0].plot = { x: 75.4, z: -3 };     // ... and so does this one (it stood on the sand)
  SPOTS.lane[3].plot = { x: 50.6, z: 31.5 };   // ... and this one keeps off the road to Long Strand
  /* each home's garden pond (a later home step) sits beside its plot; the lift's two landings and the bridge's bench are set from the real ground in world.js */
  SPOTS.nook.pond = { x: 76, z: 16.4 };
  [[76, -6.4], [81.8, 19.3], [83.5, 38.4], [50.6, 28.5], [79.6, -8.4]].forEach(([x, z], i) => { SPOTS.lane[i].pond = { x, z }; });
  SPOTS.liftBottom = { x: -52, z: -37 }; SPOTS.liftTop = { x: -52, z: -44 };
  /* the trail a finished family project adds (the bridge's two ends are set from the real river) */
  const PROJECT_PATHS = { bridge: [[-7.15, -16.25], [-18, -20.5], [-26.2, -26.4], [-29, -27.1], [-41, -27.1], [-47, -26.2], [-53.9, -25]] };

  /* the new shops and services: plain stand-ins for now (the real outsides come from NNWorld.addBuilding) */
  const STANDINS = {
    hall: { label: 'Town Hall', h: 3.7, rh: 2.3, wall: '#f4e4c2', roof: '#b0563e' },
    tackle: { label: 'Tackle Shop', wall: '#c4e2ec', roof: '#3f6fb0' },
    bank: { label: 'Bank', h: 3.4, wall: '#ece6d8', roof: '#5e6e80' },
    inn: { label: 'Inn & Café', h: 3.7, rh: 2.3, wall: '#f8d8b2', roof: '#a8583a' },
    booth: { label: 'Info Booth', h: 2.6, rh: 1.3, wall: '#fff0b8', roof: '#e0704a' },
    tailor: { label: 'Tailor', wall: '#f2c8da', roof: '#8a5ab8' },
    workshop: { label: 'Workshop', wall: '#dcbc8e', roof: '#4a8a5a' },
    teaHut: { label: 'Tea Hut', h: 2.7, rh: 1.5, wall: '#d2eac4', roof: '#d8b070' }
  };

  /* ---- paths ---- */
  const ROADS = [   // main paths, 2.6 wide
    [[5.2, 65], [-5.2, 78], [-10.4, 88.4], [-10.4, 91]],                              // harbour to the ferry (last point set from the real shore)
    [[5.2, 65], [14.3, 78], [15.6, 91], [15.6, 94.8]],                               // harbour to the pier (last point set from the real shore)
    [[5.2, 65], [7.8, 49.4], [7.8, 28.6]],                                           // harbour to Makers' Row
    [[7.8, 28.6], [2.6, 15.6], [0, 2.6]],                                            // Makers' Row to the plaza
    [[0, 2.6], [-3.9, -10.4], [-10.4, -22.1]],                                       // plaza to the Festival Green
    [[0, 2.6], [10.4, 5.2], [20.8, 3.9]],                                            // plaza to the pond
    [[0, 2.6], [-15.6, 5.2], [-29.1, 3.9], [-44.2, 6.5], [-59.8, 9.1]],              // plaza to Lantern Court (bridge)
    [[16.9, -67.6], [39, -57.2], [59.8, -49.4], [62.4, -36.4]],                      // Mountain Lake to the ramp
    [[62.4, -36.4], [62.4, -30], [61.1, -27.3], [53.3, -18.2]],                      // down the ramp to the meadow
    [[53.3, -18.2], [45.5, -3.9], [41, 5.9], [27.3, 6.5], [20.8, 3.9]],              // meadow to the pond
    [[53.3, -18.2], [59.8, 0], [67.6, 15.6]],                                        // meadow to Nook Lane
    [[7.8, 28.6], [26, 24.7], [46.8, 22.1], [67.6, 15.6]],                           // Makers' Row to Nook Lane
    [[67.6, 15.6], [83.2, 9.1], [87.1, 5.2]],                                        // Nook Lane to Coral Cove
    [[67.6, 15.6], [65, 31.2], [59.8, 52], [52, 67.6]],                              // Nook Lane to Long Strand
    [[52, 67.6], [36.4, 74.1], [18.2, 68.9], [5.2, 65]],                             // Long Strand to the harbour
    [[5.2, 65], [-13, 61.1], [-26, 54.6], [-36.4, 52.5], [-46.8, 53.3], [-57.2, 57.2]],   // harbour to the marsh (bridge)
    [[-57.2, 57.2], [-65, 41.6], [-66.3, 23.4], [-59.8, 9.1]],                       // marsh to Lantern Court
    [[-59.8, 9.1], [-73, 15.4], [-80.6, 18.2], [-98.8, 28.6], [-111.8, 39]],         // Lantern Court to West Point
    [[-75.8, 10.6], [-89.7, 10.9]]                                                   // across the court to the museum steps
  ];
  const TRAILS = [  // quiet trails, narrower and fainter
    [[-59.8, 9.1], [-55.9, -5.2], [-53.3, -18.2], [-54.6, -31.2], [-52, -34.6], [-52, -36.9]],     // Lantern Court up into Whisper Woods, to the foot of the Old Lift
    [[-67.6, -70.2], [-46.8, -68], [-29.5, -60]],                                    // observatory plot to the clifftop bridge
    [[-29.5, -60], [-5.2, -62.4], [16.9, -67.6]],                                    // clifftop bridge to Mountain Lake
    [[62.4, -36.4], [65, -49.4], [72.8, -59.8], [80.6, -66.3]],                      // ramp to Gull's Rest
    [[16.9, -67.6], [18.2, -85.8], [17.6, -94], [14.3, -110.5]],                     // Mountain Lake up to Cloudtop
    [[52, 67.6], [65, 80.6], [75, 95], [76, 101]],                                   // Long Strand to the lighthouse boardwalk (last point set from the real shore)
    [[-10.4, -22.1], [-10.9, -23]],
    [[80.6, -66.3], [86, -80], [88.4, -90.5]],                                       // Gull's Rest down to the North Cape beach
    [[-67.6, -70.2], [-58, -82], [-49.5, -90]],                                      // the observatory plot down to the north shore
    [[-67.6, -70.2], [-80, -62], [-88.6, -58.2]],                                    // ... and to the north-west cove
    [[18.2, -85.8], [31, -97], [41, -107.5]],                                        // from the Cloudtop trail down to the cove below it                                                  // on to the Festival Green
    [[67.6, 15.6], [76, 22.5], [84.5, 25.2]], [[76, 22.5], [76.7, 36.4]], [[76, 4], [80.6, -1.2]], [[73, -4], [72.8, -10.3]], [[62, 27], [57.2, 32.6]]   // Nook Lane: to the family cabins
  ];
  const AQUA_PATHS = [[[-67.6, 1], [-70.4, -3], [AQ.x + AQ.ex, AQ.z + 3.5]], [[AQ.x - 4.1, AQ.z + 3.3], [AQ.x + 2.4, AQ.z + 3.3]]];   // the walk from the court to the aquarium door, and the apron along its front
  const LANTERNS = [   // the fixed ones: the Old Plaza, Harbour Square, the ring that gives Lantern Court its name, doors
    [-6.2, 6.4], [6.4, -3.4], [-1.5, 71.2], [11.8, 60.4], [-10.2, 59.4], [64.6, 12.4],
    [-59.6, 12.4], [-61.2, 3.2], [-64.6, 17.2], [-73.4, 16.6], [-75.6, 5.6], [-72.4, 1.4], [-63.4, 0.6], [-85.6, 11.6], [-93.8, 11.6]
  ];

  const ROOFS = [];   // building footprints for the map: { x, z, w, d, kind } (kind 'round' = a round roof w across)
  for (const k in STANDINS) ROOFS.push({ x: SPOTS[k].x, z: SPOTS[k].z, w: SPOTS[k].w, d: SPOTS[k].d, kind: k });
  ROOFS.push({ x: SPOTS.museum.x, z: SPOTS.museum.z, w: 10, d: 8, kind: 'museum' }, { x: AQ.x, z: AQ.z, w: AQ.hw * 2, d: AQ.hd * 2, kind: 'aqua' }, { x: SPOTS.nook.x, z: SPOTS.nook.z, w: 5.6, d: 4.8, kind: 'nook' },
    { x: SPOTS.shop.x, z: SPOTS.shop.z, w: 6, d: 6, kind: 'round' }, { x: SPOTS.tank.x, z: SPOTS.tank.z, w: 7, d: 7, kind: 'round' }, { x: POINT.x, z: POINT.z + 1.2, w: 3.8, d: 3.8, kind: 'round' });
  for (const c of SPOTS.lane) ROOFS.push({ x: c.x, z: c.z, w: 4.8, d: 4.1, kind: 'cabin' });
  const SHORE_SPOTS = ['longStrand', 'westPoint', 'northCape', 'marshShore', 'northShore'];

  window.NN_WORLDDATA = {
    LAWN, UP, TOP, BOUNDS: { x0: -175, x1: 160, z0: -170, z1: 150 }, SPEED: 5.2,
    LAND, BAYS, COAST, CLIFF, RAMP, CLOUD, STRANDS, MARSH,
    RIVER, MOUTH_Z, POND, LAKE, POINT, CAVE, OPEN, REEF, HOT, FAR, PIER, FERRY, WALK, BRIDGES, BOARDWALKS, WATER_SEEDS,
    AQUA_PATHS, AREAS, TOWNS, PAVED, AQ, SPOTS, STANDINS, ROADS, TRAILS, LANTERNS, LANDMARKS, BRIDGE_STYLE, COVES, DISTRICTS, ROOFS, SHORE_SPOTS, PROJECT_PATHS
  };
})();
