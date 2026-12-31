'use strict';
/* ============ No Gimmes: worlds and holes ============
   x runs left to right, z runs from the cup end (negative) to the tee end (positive). One unit is about a big step.
   green: outline of the putting surface.  smooth: how much to round its corners.
   edge: 'rough' (real course: fringe, then rough) or 'wall' (mini golf: boards all round; hopping them is out of bounds).
   drag: green speed (1 = normal, higher = slower).
   terrain: tilt {sx,sz} rise per unit · bump {x,z,r,h} (h below 0 is a hollow) · ridge {x1,z1,x2,z2,r,h} a long bump
            · tier = a smooth step between two levels · ramp {x,z,nx,nz,len,w,h,top} a launch ramp (w = half width, top = flat deck after it).
   zones: {s, x,z,r} or {s, poly}.  s = sand, water, lava, leaves (slow), tar (very slow), slick (fast), boost {ax,az} (pushes).
   walls: [x1,z1,x2,z2].  posts: [x,z,radius,bounce] (bounce over 1 = bumper).
   movers: back and forth between two points every `per` steps (240 steps = 1 second), kind picks the look.
   poppers: pop up for `up` of every `per` steps.  tunnels: roll in at x,z and come out at tx,tz heading dx,dz.
   NO Math.sin/cos here either: every device must build exactly the same shapes. */
const WORLDS = [
  { id: 'club', tour: 'wacky', name: 'Country Club Gone Wrong', short: 'Country Club', board: 'c-club', blurb: 'Gophers, runaway carts and very cross geese.' },
  { id: 'dino', tour: 'wacky', name: 'Dinosaur Volcano', short: 'Dino Volcano', board: 'c-dino', blurb: 'Lava leaps, rolling boulders and raptors.', need: 10, after: 'club' },
  { id: 'pines', tour: 'real', name: 'Mountain Pines', short: 'Mountain Pines', board: 'c-pines', blurb: 'Quick greens and big mountain slopes.' },
  { id: 'park', tour: 'real', name: 'Fall Parkland', short: 'Fall Parkland', board: 'c-park', blurb: 'Slower greens, old oaks and leaf piles.', need: 10, after: 'pines' },
  { id: 'house', tour: 'wacky', name: 'The Giant House', short: 'Giant House', board: 'c-house', blurb: 'You are tiny. Toy trains, a fan, and the cat.', need: 10, after: 'dino' },
  { id: 'pirate', tour: 'wacky', name: 'Pirate Cove', short: 'Pirate Cove', board: 'c-pirate', blurb: 'Cannons that fire your ball, planks and crabs.', need: 10, after: 'house' },
  { id: 'space', tour: 'wacky', name: 'Outer Space', short: 'Outer Space', board: 'c-space', blurb: 'Low gravity, wormholes and a long way down.', need: 10, after: 'pirate' },
  { id: 'links', tour: 'real', name: 'Seaside Links', short: 'Seaside Links', board: 'c-links', blurb: 'Fast, firm and full of pot bunkers.', need: 10, after: 'park' },
  { id: 'canyon', tour: 'real', name: 'Desert Canyon', short: 'Desert Canyon', board: 'c-canyon', blurb: 'Shelves, ridges and dry washes.', need: 10, after: 'links' },
  { id: 'island', tour: 'real', name: 'Tropical Island', short: 'Tropical Island', board: 'c-island', blurb: 'Slow greens with water on every side.', need: 10, after: 'canyon' }
];
const HOLES = (() => {
  const R = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  const oval = (hw, hz, b) => [[-hw, hz], [hw, hz], [hw + b, 0], [hw, -hz], [-hw, -hz], [-hw - b, 0]];
  const club = [
    { name: 'Members Only', par: 3, tee: [0, 7.6], cup: [6.4, -4.4], green: [[-2, 9], [2, 9], [2, -2.2], [8.4, -2.2], [8.4, -6.6], [1.2, -6.6], [-2, -3.4]],
      terrain: [{ t: 'bump', x: 0, z: 2.6, r: 2.3, h: .34 }, { t: 'bump', x: 5, z: -4.4, r: 1.9, h: -.16 }],
      zones: [{ s: 'water', x: 3.6, z: -3.1, r: .62 }, { s: 'sand', x: -1.15, z: -.6, r: .7 }], walls: [[3.4, -5.3, 4.4, -6.6]], posts: [[.9, 5, .2], [-.8, 3.9, .2], [7.3, -3.2, .2]] },
    { name: 'Gopher Trouble', par: 2, tee: [0, 7.5], cup: [0, -7.5], green: R(-2, -9, 2, 9), terrain: [{ t: 'bump', x: .4, z: -5.4, r: 1.8, h: .22 }],
      poppers: [{ x: -.7, z: 3.4, r: .38, per: 720, up: .5, kind: 'gopher' }, { x: .7, z: .6, r: .38, per: 720, up: .5, ph: 240, kind: 'gopher' }, { x: -.3, z: -2.4, r: .38, per: 720, up: .5, ph: 480, kind: 'gopher' }, { x: 1.1, z: -4.4, r: .38, per: 600, up: .5, ph: 100, kind: 'gopher' }] },
    { name: 'Cart Path', par: 2, tee: [0, 7.5], cup: [.9, -7.3], green: R(-2.4, -9, 2.4, 9), zones: [{ s: 'sand', x: -1.3, z: -5.6, r: .85 }],
      movers: [{ x1: -1.8, z1: 2.6, x2: 1.8, z2: 2.6, r: .5, per: 620, kind: 'cart' }, { x1: 1.8, z1: -2.4, x2: -1.8, z2: -2.4, r: .5, per: 480, ph: 200, kind: 'cart' }] },
    { name: 'Sprinkler Season', par: 3, tee: [0, 7.6], cup: [3.7, -7.4], green: [[-1.8, 9], [1.8, 9], [1.8, 3], [5.5, -1], [5.5, -9], [1.9, -9], [1.9, -2.6], [-1.8, 1.4]],
      zones: [{ s: 'slick', x: .5, z: 2.7, r: 1.5 }, { s: 'slick', x: 3.7, z: -3.6, r: 1.4 }], posts: [[0, 4.9, .2, 1.25], [3.5, -1.3, .2, 1.25], [4.6, -5.4, .2, 1.25]] },
    { name: 'Down the Gopher Hole', par: 2, tee: [0, 6.5], cup: [-1.5, -6], green: R(-3, -8, 3, 8), walls: [[-3, -1, 3, -1]], terrain: [{ t: 'bump', x: -1.5, z: -6, r: 1.6, h: -.14 }],
      zones: [{ s: 'sand', x: 2, z: -6.3, r: 1 }], tunnels: [{ x: -1.6, z: 1, r: .36, tx: 1.8, tz: -2.2, dx: -1, dz: -1.6 }, { x: 1.6, z: 1, r: .36, tx: -2.3, tz: -1.8, dx: 1.4, dz: -1.5 }] },
    { name: 'Goose Crossing', par: 3, tee: [0, 6.6], cup: [0, -6.4], green: R(-4, -8, 4, 8), zones: [{ s: 'water', x: 0, z: 0, r: 1.7 }],
      movers: [{ x1: -3.3, z1: 3.3, x2: 3.3, z2: 3.3, r: .32, per: 1500, kind: 'goose' }, { x1: 3.3, z1: -3.3, x2: -3.3, z2: -3.3, r: .32, per: 1300, kind: 'goose' }, { x1: -2.7, z1: -1.6, x2: -2.7, z2: 1.6, r: .32, per: 1000, kind: 'goose' }, { x1: 2.7, z1: 1.6, x2: 2.7, z2: -1.6, r: .32, per: 1100, ph: 300, kind: 'goose' }] },
    { name: 'The Pool Jump', par: 3, tee: [0, 7.6], cup: [-4.6, -8], green: [[-2, 9], [2, 9], [2, -10], [-6, -10], [-6, -6], [-2, -6]], terrain: [{ t: 'ramp', x: 0, z: 3.4, nx: 0, nz: -1, len: 2.4, w: 1.1, h: .55 }],
      zones: [{ s: 'water', poly: R(-2, -1.2, 2, .9) }] },
    { name: 'Pinball Patio', par: 3, tee: [0, 6.6], cup: [0, -6.3], green: [[-2.5, 8], [2.5, 8], [4, 6.5], [4, -6.5], [2.5, -8], [-2.5, -8], [-4, -6.5], [-4, 6.5]],
      posts: [[0, 2.4, .36, 1.35], [-1.9, .2, .36, 1.35], [1.9, .2, .36, 1.35], [0, -2, .36, 1.35], [-2.5, -4.2, .3, 1.35], [2.5, -4.2, .3, 1.35]] },
    { name: 'The Nineteenth Hole', par: 4, tee: [0, 8.6], cup: [9.8, -1], green: [[-2, 10], [2, 10], [2, 1], [11.4, 1], [11.4, -3], [.5, -3], [-2, -.5]],
      terrain: [{ t: 'ramp', x: 3.6, z: -1, nx: 1, nz: 0, len: 2.2, w: 2, h: .52 }], zones: [{ s: 'water', poly: R(5.9, -3, 7.5, 1) }],
      movers: [{ x1: -1.4, z1: 5.6, x2: 1.4, z2: 5.6, r: .5, per: 560, kind: 'cart' }], poppers: [{ x: .3, z: 2.6, r: .38, per: 660, up: .5, kind: 'gopher' }] }
  ];
  const dino = [
    { name: 'Hatchling', par: 2, tee: [0, 7.5], cup: [0, -7.3], green: oval(2, 9, .6), zones: [{ s: 'lava', x: -1.3, z: .9, r: .8 }, { s: 'lava', x: 1.4, z: -3.2, r: .7 }], posts: [[0, 2.6, .34]] },
    { name: 'Rolling Stones', par: 2, tee: [0, 7.5], cup: [-.8, -7.5], green: R(-2.5, -9, 2.5, 9),
      movers: [{ x1: -2, z1: 3.2, x2: 2, z2: 3.2, r: .45, per: 520, kind: 'boulder' }, { x1: 2, z1: -.8, x2: -2, z2: -.8, r: .45, per: 430, kind: 'boulder' }, { x1: -2, z1: -4.4, x2: 2, z2: -4.4, r: .45, per: 370, ph: 90, kind: 'boulder' }] },
    { name: 'Lava Leap', par: 3, tee: [0, 7.6], cup: [5, -8], green: [[-2.2, 9], [2.2, 9], [2.2, -6], [6.5, -6], [6.5, -10], [-2.2, -10]], terrain: [{ t: 'ramp', x: 0, z: 3.6, nx: 0, nz: -1, len: 2.6, w: 2.2, h: .6 }, { t: 'bump', x: -.8, z: -5.4, r: 1.6, h: .25 }],
      zones: [{ s: 'lava', poly: R(-2.2, -1.5, 2.2, .9) }] },
    { name: 'Raptor Run', par: 3, tee: [0, 7.6], cup: [0, -8], green: R(-2.6, -9.5, 2.6, 9), posts: [[0, 3.4, .3], [0, -1.2, .3], [0, -5.2, .3]],
      movers: [{ x1: -1.3, z1: 5, x2: -1.3, z2: -6.4, r: .4, per: 700, kind: 'raptor' }, { x1: 1.3, z1: -6.4, x2: 1.3, z2: 5, r: .4, per: 560, ph: 100, kind: 'raptor' }] },
    { name: 'Tar Pit', par: 3, tee: [0, 7.6], cup: [-6.8, -4.4], green: [[-2, 9], [2, 9], [2, -3.4], [-1.2, -6.6], [-8.4, -6.6], [-8.4, -2.2], [-2, -2.2]],
      zones: [{ s: 'tar', x: .3, z: 2.4, r: 1.25 }, { s: 'tar', poly: R(-5.4, -6.6, -4.3, -4.1) }, { s: 'lava', x: -7.6, z: -6, r: .6 }] },
    { name: 'Geyser Field', par: 3, tee: [0, 7], cup: [0, -6.8], green: R(-3.5, -8.5, 3.5, 8.5), terrain: [{ t: 'tilt', sz: -.025 }], zones: [{ s: 'lava', x: -3.3, z: -8.3, r: 1.2 }, { s: 'lava', x: 3.3, z: -8.3, r: 1.2 }],
      poppers: [{ x: -1.6, z: 3.2, r: .45, per: 600, up: .45, kind: 'geyser' }, { x: 1.6, z: 3.2, r: .45, per: 600, up: .45, ph: 300, kind: 'geyser' }, { x: 0, z: .6, r: .45, per: 600, up: .45, ph: 150, kind: 'geyser' }, { x: -1.6, z: -2, r: .45, per: 600, up: .45, ph: 450, kind: 'geyser' }, { x: 1.6, z: -2, r: .45, per: 600, up: .45, kind: 'geyser' }, { x: 0, z: -4.4, r: .45, per: 600, up: .45, ph: 300, kind: 'geyser' }] },
    { name: 'Lava Tube', par: 2, tee: [0, 6.6], cup: [-1.4, -7], green: R(-3, -9, 3, 8), terrain: [{ t: 'bump', x: -1.4, z: -7, r: 1.7, h: -.15 }], zones: [{ s: 'lava', poly: R(-3, -1.6, 3, .6) }, { s: 'sand', x: 2, z: -5.4, r: 1 }],
      tunnels: [{ x: 0, z: 2.4, r: .38, tx: .4, tz: -2.4, dx: -.5, dz: -1.5 }, { x: -2, z: 2.4, r: .36, tx: 2.2, tz: -2.4, dx: 0, dz: -1 }] },
    { name: 'Rib Cage', par: 4, tee: [0, 7.8], cup: [1.6, -8], green: R(-2.8, -9.5, 2.8, 9), walls: [[-2.8, 5, .6, 5], [2.8, 2, -.6, 2], [-2.8, -1, .6, -1], [2.8, -4, -.6, -4]],
      posts: [[.6, 5, .2, 1.2], [-.6, 2, .2, 1.2], [.6, -1, .2, 1.2], [-.6, -4, .2, 1.2]] },
    { name: 'Caldera', par: 4, tee: [0, 7.8], cup: [0, -2.5], green: [[-3, 9], [3, 9], [6, 4], [6, -6], [3, -9.5], [-3, -9.5], [-6, -6], [-6, 4]], terrain: [{ t: 'bump', x: 0, z: -2.5, r: 3.6, h: 1.05 }],
      zones: [{ s: 'lava', x: -4.1, z: -2.5, r: .9 }, { s: 'lava', x: 4.1, z: -2.5, r: .9 }, { s: 'lava', x: 0, z: -7.4, r: 1 }], movers: [{ x1: -4.6, z1: 3, x2: 4.6, z2: 3, r: .5, per: 820, kind: 'boulder' }] }
  ];
  const pines = [
    { name: 'Morning Meadow', par: 2, tee: [-.6, 6.6], cup: [1.4, -5.6], green: [[-3.4, 8.2], [2.6, 8.4], [4.2, 3], [4.9, -4], [3.4, -8.2], [-1.6, -8.4], [-4.6, -4.4], [-3.4, 1.6]], bounds: [-9, -12, 9.5, 11.5],
      terrain: [{ t: 'tilt', sx: -.035, sz: .012 }, { t: 'bump', x: 1.9, z: .6, r: 3.4, h: .42 }, { t: 'bump', x: -2, z: -3.6, r: 3, h: -.3 }, { t: 'bump', x: -6.6, z: 3, r: 4.5, h: .9 }, { t: 'bump', x: 7, z: -7, r: 5, h: 1.1 }],
      zones: [{ s: 'sand', smooth: 3, poly: [[-6.2, -1.4], [-4.5, -2.2], [-4.2, -.2], [-4.6, 2], [-6, 2.6], [-6.9, .6]] }, { s: 'water', smooth: 3, poly: [[5.6, 4.2], [7.6, 3.4], [8.2, 5.6], [7, 7.4], [5.2, 6.6]] }] },
    { name: 'Switchback', par: 2, tee: [0, 7.4], cup: [-.6, -7], green: oval(2.6, 9, .8), terrain: [{ t: 'tilt', sx: .055 }, { t: 'bump', x: 5.5, z: -4, r: 4, h: .8 }],
      zones: [{ s: 'sand', smooth: 3, poly: [[-5.8, -4], [-4.1, -5.2], [-3.9, -1], [-5.5, -.2]] }] },
    { name: 'Two Tier', par: 2, tee: [1.5, 6.4], cup: [-1.8, -5.6], green: oval(4, 8, .6), terrain: [{ t: 'tier', x: 0, z: .8, nx: 0, nz: -1, w: 2.4, h: .85 }],
      zones: [{ s: 'water', smooth: 2, poly: [[-3, -11.2], [3, -11.2], [3.5, -9.7], [-3.5, -9.7]] }] },
    { name: 'Punchbowl', par: 2, tee: [0, 5.6], cup: [1.2, -4.5], green: oval(4.5, 7, 1), terrain: [{ t: 'ridge', x1: -5, z1: 1.5, x2: 5, z2: 1.5, r: 2, h: .5 }, { t: 'bump', x: 0, z: -3.8, r: 3.2, h: -.55 }] },
    { name: 'Lakeside', par: 2, tee: [-1, 7.4], cup: [1.2, -6.8], green: oval(3, 9, .6), terrain: [{ t: 'tilt', sx: -.05 }, { t: 'bump', x: -6, z: 0, r: 4, h: .8 }],
      zones: [{ s: 'water', smooth: 2, poly: [[4.3, 6.5], [6.8, 6.5], [6.8, -7.5], [4.3, -7.5]] }] },
    { name: 'The Saddle', par: 2, tee: [-2.6, 6], cup: [2.6, -5.6], green: oval(5, 7.5, .5), terrain: [{ t: 'bump', x: -2.3, z: 0, r: 2.6, h: .7 }, { t: 'bump', x: 2.3, z: 0, r: 2.6, h: .7 }] },
    { name: 'Boomerang', par: 3, tee: [1.2, 7], cup: [-3.8, -6.2], green: [[-1, 8.6], [3, 8], [4.6, 3], [4, -2], [1, -6.4], [-3.6, -8], [-5.6, -6], [-3.4, -3.6], [0, -1], [.6, 3], [-1.6, 6.4]], smooth: 2,
      terrain: [{ t: 'tilt', sx: .02, sz: .01 }], zones: [{ s: 'sand', smooth: 3, poly: [[-3.8, 2.4], [-1.4, 1.6], [-1.6, -1.4], [-4, -2], [-5, .4]] }] },
    { name: 'The Summit', par: 3, tee: [0, 6.4], cup: [.4, -3.2], green: oval(4.5, 8, .5), terrain: [{ t: 'bump', x: 0, z: -3, r: 4, h: .9 }] },
    { name: 'The Long Way Down', par: 3, tee: [0, 8.4], cup: [-1, -8], green: oval(3.2, 10, .6), terrain: [{ t: 'tilt', sz: .035 }, { t: 'tier', x: 0, z: 1.5, nx: 0, nz: 1, w: 2.5, h: .8 }],
      zones: [{ s: 'water', smooth: 2, poly: [[-3, -13.2], [3, -13.2], [3.4, -11.7], [-3.4, -11.7]] }, { s: 'sand', smooth: 3, poly: [[4.4, -6], [6, -6.4], [6.2, -3.4], [4.6, -3]] }] }
  ];
  const park = [
    { name: 'Opening Drive', par: 2, tee: [0, 6.4], cup: [-1, -6], green: oval(3.5, 8, .7), terrain: [{ t: 'tilt', sx: .02 }, { t: 'bump', x: 1.5, z: -2, r: 3, h: .3 }] },
    { name: 'Leaf Pile', par: 2, tee: [0, 6.5], cup: [.4, -6.2], green: oval(3.8, 8, .6), terrain: [{ t: 'tilt', sx: -.015 }], zones: [{ s: 'leaves', x: 0, z: 2.2, r: 1.5 }, { s: 'leaves', x: -1.9, z: -2, r: 1.3 }, { s: 'leaves', x: 1.7, z: -3, r: 1.2 }] },
    { name: 'Creekside', par: 3, tee: [-2.5, 6], cup: [-2.5, -6], green: oval(5, 8, .6), terrain: [{ t: 'tilt', sx: .015 }], zones: [{ s: 'water', poly: [[-9, .9], [1.2, .6], [1.7, -.2], [1.2, -1], [-9, -.7]] }] },
    { name: 'The Old Oak', par: 2, tee: [0, 6.4], cup: [0, -6], green: oval(4, 8, .6), terrain: [{ t: 'tilt', sx: .03 }, { t: 'bump', x: 0, z: 0, r: 2, h: .3 }], posts: [[0, 0, .7, .5, 'oak']] },
    { name: 'Hogback', par: 2, tee: [-3, 4.5], cup: [3, -4.5], green: oval(5, 6, .6), terrain: [{ t: 'ridge', x1: 0, z1: 7, x2: 0, z2: -7, r: 2.2, h: .6 }] },
    { name: 'Three Bunkers', par: 2, tee: [0, 7], cup: [.6, -6.6], green: oval(4, 8.5, .4), terrain: [{ t: 'tilt', sx: -.025 }], zones: [{ s: 'sand', x: -1.4, z: 2.4, r: 1.1 }, { s: 'sand', x: 1.5, z: -.6, r: 1.1 }, { s: 'sand', x: -1, z: -3.6, r: 1 }] },
    { name: 'Horseshoe', par: 3, tee: [-4.2, 5.4], cup: [4.2, 5.4], green: [[-6, 7], [-2.4, 7], [-2.2, -1], [0, -3], [2.2, -1], [2.4, 7], [6, 7], [6.4, -2], [4, -7], [0, -8.4], [-4, -7], [-6.4, -2]], smooth: 2,
      terrain: [{ t: 'bump', x: 0, z: -5.6, r: 3, h: .35 }], zones: [{ s: 'water', smooth: 2, poly: [[-1.1, 9], [1.1, 9], [1.1, .6], [0, -.9], [-1.1, .6]] }] },
    { name: 'Rollercoaster', par: 3, tee: [0, 8.4], cup: [1, -8], green: oval(3, 10, .5), terrain: [{ t: 'ridge', x1: -4, z1: 5, x2: 4, z2: 5, r: 1.6, h: .45 }, { t: 'ridge', x1: -4, z1: 1.5, x2: 4, z2: 1.5, r: 1.6, h: -.4 }, { t: 'ridge', x1: -4, z1: -2, x2: 4, z2: -2, r: 1.6, h: .5 }, { t: 'ridge', x1: -4, z1: -5.5, x2: 4, z2: -5.5, r: 1.6, h: -.35 }] },
    { name: 'Harvest Home', par: 3, tee: [2, 7.4], cup: [-2.4, -6.6], green: oval(5, 9, .8), terrain: [{ t: 'tier', x: 0, z: 1, nx: 0, nz: -1, w: 2.6, h: .8 }, { t: 'tilt', sx: .03 }],
      zones: [{ s: 'leaves', x: 2, z: 4, r: 1.4 }, { s: 'sand', smooth: 3, poly: [[-3, -11.7], [1, -11.9], [1.4, -10.3], [-3.2, -10.1]] }], posts: [[2.6, -3, .6, .5, 'oak']] }
  ];
  /* Trick shots: one putt, and it has to go in. need = what else the putt must do (see needMet). */
  const carts = (zs, pers) => zs.map((z, i) => ({ x1: i % 2 ? 1.8 : -1.8, z1: z, x2: i % 2 ? -1.8 : 1.8, z2: z, r: .5, per: pers[i], ph: i * 130, kind: 'cart' }));
  const trick = [
    { name: 'Bank Job', look: 'club', tip: 'Off a wall and in.', need: { wall: 1 }, tee: [-1.5, 3.5], cup: [1.5, 3.5], green: R(-3, -5, 3, 5), walls: [[0, 5, 0, -1.5]], terrain: [{ t: 'bump', x: 1.5, z: 3.5, r: 1.7, h: -.22 }] },
    { name: 'The Leap', look: 'dino', tip: 'Clear the lava in one.', need: { air: 1 }, tee: [0, 6.5], cup: [0, -6.5], green: R(-2, -9, 2, 8), terrain: [{ t: 'ramp', x: 0, z: 3, nx: 0, nz: -1, len: 2.4, w: 2, h: .55 }], zones: [{ s: 'lava', poly: R(-2, -2.2, 2, .5) }] },
    { name: 'Thread the Needle', look: 'club', tip: 'Two gaps, one line, and a gopher in the second.', tee: [-.7, 7.5], cup: [1.55, -7], green: R(-2.5, -9, 2.5, 9), walls: [[-2.5, 3, -.65, 3], [.65, 3, 2.5, 3], [-2.5, -2, .15, -2], [1.45, -2, 2.5, -2]], posts: [[-.45, 3, .2], [.45, 3, .2], [.35, -2, .2], [1.25, -2, .2]], poppers: [{ x: .8, z: -2, r: .22, per: 420, up: .55, kind: 'gopher' }] },
    { name: 'Double Dip', look: 'club', tip: 'Two walls, then the cup.', need: { wall: 2 }, tee: [-1.5, 4.5], cup: [1.5, -4.5], green: R(-3, -6, 3, 6), walls: [[-3, 2, 0, 2], [3, -2, 0, -2]], terrain: [{ t: 'bump', x: 1.5, z: -4.5, r: 1.7, h: -.22 }] },
    { name: 'Down the Hatch', look: 'dino', tip: 'Find the tunnel. Trust the tunnel.', need: { tunnel: 1 }, tee: [-1.5, 6.5], cup: [-.6, -6], green: R(-3, -8, 3, 8), zones: [{ s: 'lava', poly: R(-3, -1.5, 3, .5) }], posts: [[1.1, 5, .25]], tunnels: [{ x: 1.8, z: 3.6, r: .34, tx: -1.5, tz: -3, dx: .3, dz: -1 }] },
    { name: 'Pinball Wizard', look: 'club', tip: 'Off two bumpers, then in.', need: { bonk: 2 }, tee: [0, 6.6], cup: [0, -6.3], green: [[-2.5, 8], [2.5, 8], [4, 6.5], [4, -6.5], [2.5, -8], [-2.5, -8], [-4, -6.5], [-4, 6.5]], posts: [[0, 2.4, .36, 1.35], [-1.9, .2, .36, 1.35], [1.9, .2, .36, 1.35], [0, -2, .36, 1.35], [-2.5, -4.2, .3, 1.35], [2.5, -4.2, .3, 1.35]], terrain: [{ t: 'bump', x: 0, z: -6.3, r: 1.7, h: -.22 }] },
    { name: 'Rush Hour', look: 'club', tip: 'Four carts. Pick your moment.', tee: [0, 7.5], cup: [0, -7.5], green: R(-2.4, -9, 2.4, 9), movers: carts([4.2, 1.4, -1.6, -4.6], [520, 430, 610, 380]) },
    { name: 'King of the Hill', look: 'dino', tip: 'Stop it on the summit.', tee: [0, 6.5], cup: [0, -2], green: [[-3, 8], [3, 8], [5, 4], [5, -5], [3, -7.5], [-3, -7.5], [-5, -5], [-5, 4]], terrain: [{ t: 'bump', x: 0, z: -2, r: 3.5, h: 1.2 }], zones: [{ s: 'lava', x: 0, z: -6, r: .9 }] },
    { name: 'Curveball', look: 'dino', tip: 'Round the wall without touching anything.', need: { nowall: 1 }, tee: [0, 6], cup: [0, -6], green: R(-4.5, -8, 4.5, 8), terrain: [{ t: 'tilt', sx: .08 }, { t: 'bump', x: 0, z: -6, r: 1.8, h: -.22 }], walls: [[-1.1, 0, 1.1, 0]] },
    { name: 'The Long One', look: 'club', tip: 'Eighteen paces. Read the tilt.', tee: [0, 8.5], cup: [-.5, -9.5], green: R(-2, -11, 2, 10), terrain: [{ t: 'tilt', sx: .03 }, { t: 'bump', x: .6, z: -2, r: 2.2, h: .3 }] },
    { name: 'Three Cushions', look: 'club', tip: 'Three walls. Call it.', need: { wall: 3 }, tee: [-2, 2], cup: [2, 2], green: R(-3, -3, 3, 3), walls: [[0, 3, 0, -1]] },
    { name: 'Lava Hopscotch', look: 'dino', tip: 'Two jumps. Do not look down.', need: { air: 1 }, tee: [0, 8], cup: [0, -10], green: R(-2, -12, 2, 9.5), terrain: [{ t: 'ramp', x: 0, z: 5.6, nx: 0, nz: -1, len: 2.2, w: 2, h: .5 }, { t: 'ramp', x: 0, z: -1.6, nx: 0, nz: -1, len: 2.2, w: 2, h: .5 }], zones: [{ s: 'lava', poly: R(-2, 1.4, 2, 3.3) }, { s: 'lava', poly: R(-2, -5.8, 2, -3.9) }] }
  ];
  /* ---- the six later worlds ---- */
  const cross = (z, per, kind, r, ph, hw) => ({ x1: -(hw || 1.9), z1: z, x2: hw || 1.9, z2: z, r: r || .45, per, ph: ph || 0, kind });
  const along = (x, z1, z2, per, kind, r, ph) => ({ x1: x, z1, x2: x, z2, r: r || .4, per, ph: ph || 0, kind });
  const oct = (hw, hz, c) => [[-hw + c, hz], [hw - c, hz], [hw, hz - c], [hw, -hz + c], [hw - c, -hz], [-hw + c, -hz], [-hw, -hz + c], [-hw, hz - c]];
  const cannon = (x, z, tx, tz, dx, dz, v, vy) => ({ x, z, r: .42, tx, tz, dx, dz, v, vy });
  const house = [
    { name: 'Welcome Mat', par: 2, tee: [0, 7.5], cup: [.8, -7.4], green: R(-2.2, -9, 2.2, 9), zones: [{ s: 'rug', poly: R(-2.2, -2, 2.2, 3) }] },
    { name: 'Train Set', par: 2, tee: [0, 7.5], cup: [-1, -7.5], green: R(-2.6, -9, 2.6, 9), movers: [cross(3, 500, 'train', .5), cross(-2, 380, 'train', .5, 120)] },
    { name: 'Ceiling Fan', par: 3, tee: [0, 7.5], cup: [0, -7.4], green: R(-3, -9, 3, 9), zones: [{ s: 'boost', x: 0, z: 2.4, r: 2.2, ax: 10, az: 0 }, { s: 'boost', x: 0, z: -3, r: 2.1, ax: -10, az: 0 }], posts: [[-2.2, -.3, .25], [2.2, -.3, .25]] },
    { name: 'The Bookshelf', par: 3, tee: [0, 6.8], cup: [0, -4.6], green: R(-3, -8, 3, 8), terrain: [{ t: 'ramp', x: 0, z: 2.4, nx: 0, nz: -1, len: 3, w: 1.5, h: .6, top: 5 }] },
    { name: 'Marble Run', par: 3, tee: [0, 7.6], cup: [-3.7, -7.4], green: [[1.8, 9], [-1.8, 9], [-1.8, 3], [-5.5, -1], [-5.5, -9], [-1.9, -9], [-1.9, -2.6], [1.8, 1.4]], posts: [[0, 4.9, .2, 1.25], [-3.5, -1.3, .2, 1.25], [-4.6, -5.4, .2, 1.25]], zones: [{ s: 'rug', x: -3.7, z: -4, r: 1.2 }] },
    { name: 'Under the Sofa', par: 2, tee: [0, 6.5], cup: [-1.6, -6], green: R(-3, -8, 3, 8), walls: [[-3, 0, 3, 0]], zones: [{ s: 'rug', x: 1.6, z: -5.6, r: 1.2 }], tunnels: [{ x: -1.5, z: 2, r: .38, tx: 1.5, tz: -1.6, dx: -.9, dz: -1.4 }, { x: 1.6, z: 2, r: .36, tx: -2.3, tz: -1.2, dx: 1.6, dz: -1 }] },
    { name: 'Kitchen Tiles', par: 2, tee: [0, 7.5], cup: [.5, -7.5], green: R(-3, -9, 3, 9), zones: [{ s: 'slick', poly: R(-3, -3.4, 3, 4) }], posts: [[-1.2, .4, .26], [1.2, .4, .26], [-1.2, -5.2, .26], [1.3, -5.2, .26]] },
    { name: 'Cat on the Prowl', par: 3, tee: [0, 6.6], cup: [0, -6.5], green: R(-4, -8, 4, 8), zones: [{ s: 'rug', poly: R(-4, -3.6, 4, -1.6) }, { s: 'boost', x: -2, z: 3, r: 1.6, ax: 0, az: 8 }], movers: [{ x1: -2.9, z1: .2, x2: 2.9, z2: .2, r: .7, per: 900, kind: 'cat' }] },
    { name: 'The Staircase', par: 3, tee: [0, 8.5], cup: [.8, -9.4], green: R(-2.5, -11, 2.5, 10), terrain: [{ t: 'tier', x: 0, z: 3, nx: 0, nz: 1, w: 1.2, h: .5 }, { t: 'tier', x: 0, z: -1.5, nx: 0, nz: 1, w: 1.2, h: .5 }, { t: 'tier', x: 0, z: -6, nx: 0, nz: 1, w: 1.2, h: .5 }], zones: [{ s: 'rug', poly: R(-2.5, -8.4, 2.5, -6.8) }] }
  ];
  const pirate = [
    { name: 'All Aboard', par: 2, tee: [0, 7.5], cup: [0, -7.5], green: [[-1.2, 9], [1.2, 9], [1.2, -5], [2.6, -6], [2.6, -9], [-2.6, -9], [-2.6, -6], [-1.2, -5]], terrain: [{ t: 'tilt', sx: .02 }] },
    { name: 'Crab Walk', par: 2, tee: [0, 7.5], cup: [-.9, -7.5], green: R(-2.6, -9, 2.6, 9), movers: [cross(3.4, 300, 'crab', .36, 0, 2.1), cross(0, 260, 'crab', .36, 90, 2.1), cross(-3.4, 340, 'crab', .36, 40, 2.1)] },
    { name: 'Cannon Shot', par: 3, tee: [0, 6.6], cup: [1.8, -7], green: R(-3, -10, 3, 8), zones: [{ s: 'water', poly: R(-3, -2, 3, 1) }], tunnels: [cannon(0, 3.2, 0, 2.3, 0, -1, 10, 6.5)], posts: [[-1.6, 4.4, .25], [1.6, 4.4, .25]] },
    { name: 'Walk the Plank', par: 3, tee: [0, 7.5], cup: [1.6, -7], green: R(-3, -9, 3, 9), zones: [{ s: 'water', poly: R(-3, -3, -.65, 4) }, { s: 'water', poly: R(.65, -3, 3, 4) }] },
    { name: 'Barrel Roll', par: 3, tee: [0, 7.6], cup: [0, -8], green: R(-2.6, -9.5, 2.6, 9), posts: [[0, 3.4, .3], [0, -1.2, .3], [0, -5.2, .3]], movers: [along(-1.3, 5, -6.4, 640, 'barrel', .42), along(1.3, -6.4, 5, 520, 'barrel', .42, 100)] },
    { name: "Crow's Nest", par: 3, tee: [0, 6.8], cup: [1, -5.4], green: R(-3, -8.5, 3, 8), terrain: [{ t: 'ramp', x: 0, z: -2.3, nx: 0, nz: -1, len: .3, w: 2.2, h: .6, top: 4.6 }], tunnels: [cannon(0, 3.4, 0, 2.6, 0, -1, 8.5, 7)] },
    { name: 'The Whirlpool', par: 3, tee: [0, 6.6], cup: [0, -6.4], green: R(-4, -8, 4, 8), terrain: [{ t: 'bump', x: 0, z: 0, r: 3.6, h: -.7 }], zones: [{ s: 'water', x: 0, z: 0, r: .85 }] },
    { name: 'Powder Kegs', par: 3, tee: [0, 6.6], cup: [0, -6.3], green: oct(4, 8, 1.5), posts: [[-1.2, 3, .34, 1.35], [1.2, 3, .34, 1.35], [0, .6, .36, 1.35], [-2.2, -1.6, .34, 1.35], [2.2, -1.6, .34, 1.35], [0, -3.6, .34, 1.35]], movers: [cross(-5.2, 420, 'crab', .36, 0, 2.6)] },
    { name: 'Treasure Island', par: 4, tee: [0, 7.6], cup: [-1.5, -9], green: R(-3.5, -11, 3.5, 9), zones: [{ s: 'water', poly: R(-3.5, -3, 3.5, 0) }, { s: 'sand', x: 1.9, z: -6.2, r: 1.3 }], tunnels: [cannon(-1.5, 3.4, -1.3, 2.6, .5, -1, 10, 6.5), cannon(1.6, 3.4, 1.6, 2.6, .1, -1, 11, 6.5)], movers: [cross(-7.6, 460, 'crab', .36, 0, 3)] }
  ];
  const space = [
    { name: 'Liftoff', par: 2, tee: [0, 7.5], cup: [0, -7.5], green: R(-2.2, -9, 2.2, 9), terrain: [{ t: 'ramp', x: 0, z: 3, nx: 0, nz: -1, len: 2, w: 2.2, h: .4 }, { t: 'bump', x: 0, z: -7.5, r: 1.8, h: -.2 }] },
    { name: 'Crater Field', par: 2, tee: [0, 7], cup: [1, -6.8], green: R(-3.5, -8.5, 3.5, 8.5), terrain: [{ t: 'bump', x: -1.5, z: 3, r: 1.7, h: -.4 }, { t: 'bump', x: 1.4, z: 0, r: 1.9, h: -.45 }, { t: 'bump', x: -1, z: -3.4, r: 1.7, h: -.4 }] },
    { name: 'Asteroid Belt', par: 3, tee: [0, 7.5], cup: [.8, -7.6], green: R(-2.8, -9, 2.8, 9), movers: [cross(4.4, 700, 'asteroid', .45, 0, 2.3), cross(1.6, 560, 'asteroid', .5, 200, 2.3), cross(-1.4, 640, 'asteroid', .45, 90, 2.3), cross(-4.4, 500, 'asteroid', .5, 300, 2.3)] },
    { name: 'Wormhole', par: 2, tee: [0, 6.5], cup: [-1, -6], green: R(-3.5, -8, 3.5, 8), walls: [[-3.5, -1, 3.5, -1]], terrain: [{ t: 'bump', x: -1, z: -6, r: 1.7, h: -.15 }], tunnels: [{ x: 0, z: 2.2, r: .38, tx: .2, tz: -2.4, dx: -.4, dz: -1.4 }, { x: -2.1, z: 2.2, r: .36, tx: 2.6, tz: -7, dx: -1, dz: .3 }, { x: 2.1, z: 2.2, r: .36, tx: -2.6, tz: -2, dx: 1, dz: -.1 }] },
    { name: 'Moon Jump', par: 3, tee: [0, 7.6], cup: [.6, -8.6], green: R(-2.2, -11, 2.2, 9), terrain: [{ t: 'ramp', x: 0, z: 4.2, nx: 0, nz: -1, len: 2.4, w: 2.2, h: .5 }], zones: [{ s: 'void', poly: R(-2.2, -3.6, 2.2, 1.7) }] },
    { name: 'Satellite Dish', par: 3, tee: [0, 6.5], cup: [0, -2], green: oct(5, 8, 2.2), terrain: [{ t: 'bump', x: 0, z: -2, r: 3.8, h: -.7 }, { t: 'bump', x: 0, z: -2, r: 1.1, h: .32 }] },
    { name: 'Alien Parking', par: 3, tee: [0, 7], cup: [0, -6.8], green: R(-3.5, -8.5, 3.5, 8.5), poppers: [{ x: -1.6, z: 3.2, r: .42, per: 560, up: .5, kind: 'alien' }, { x: 1.6, z: 3.2, r: .42, per: 560, up: .5, ph: 280, kind: 'alien' }, { x: 0, z: .4, r: .42, per: 560, up: .5, ph: 140, kind: 'alien' }, { x: -1.6, z: -2.4, r: .42, per: 560, up: .5, ph: 420, kind: 'alien' }, { x: 1.6, z: -2.4, r: .42, per: 560, up: .5, kind: 'alien' }], posts: [[-2.6, .4, .3, 1.3], [2.6, .4, .3, 1.3]] },
    { name: 'Zero-G Slalom', par: 3, tee: [0, 7.8], cup: [-1.6, -8], green: R(-2.8, -9.5, 2.8, 9), walls: [[2.8, 4, -.6, 4], [-2.8, 0, .6, 0], [2.8, -4, -.6, -4]], posts: [[-.6, 4, .2, 1.2], [.6, 0, .2, 1.2], [-.6, -4, .2, 1.2]] },
    { name: 'The Mothership', par: 4, tee: [0, 7.8], cup: [-1.5, -10.2], green: R(-3, -12, 3, 9), walls: [[-3, -6.4, 3, -6.4]], terrain: [{ t: 'ramp', x: 0, z: 5.2, nx: 0, nz: -1, len: 2.2, w: 3, h: .45 }], zones: [{ s: 'void', poly: R(-3, -.6, 3, 2.9) }], tunnels: [{ x: -1.6, z: -4, r: .4, tx: 1.6, tz: -8, dx: -1, dz: -.7 }], movers: [cross(-9.4, 620, 'asteroid', .45, 0, 2.5)] }
  ];
  const links = [
    { name: 'First Tee', par: 2, tee: [0, 6.4], cup: [-.8, -6], green: oval(3.5, 8, .6), terrain: [{ t: 'tilt', sx: .03 }], zones: [{ s: 'sand', x: -2.1, z: 1, r: .7 }, { s: 'sand', x: 1.8, z: -3, r: .7 }] },
    { name: 'The Burn', par: 3, tee: [2.5, 6], cup: [2.5, -6], green: oval(5, 8, .6), terrain: [{ t: 'tilt', sx: -.015 }], zones: [{ s: 'water', poly: [[9, .9], [-1.2, .6], [-1.7, -.2], [-1.2, -1], [9, -.7]] }] },
    { name: 'Humps and Hollows', par: 2, tee: [0, 6.8], cup: [1, -6.5], green: oval(4, 8.5, .5), terrain: [{ t: 'bump', x: -1.4, z: 3.4, r: 1.7, h: .35 }, { t: 'bump', x: 1.3, z: 1, r: 1.7, h: -.35 }, { t: 'bump', x: -1, z: -1.6, r: 1.7, h: .35 }, { t: 'bump', x: 1.4, z: -3.8, r: 1.7, h: -.3 }] },
    { name: 'Pot Luck', par: 2, tee: [0, 6], cup: [0, -4.5], green: oval(4.5, 7.5, .6), zones: [{ s: 'sand', x: -1.5, z: -3.4, r: .6 }, { s: 'sand', x: 1.5, z: -3.4, r: .6 }, { s: 'sand', x: -1.6, z: -5.6, r: .6 }, { s: 'sand', x: 1.6, z: -5.6, r: .6 }, { s: 'sand', x: 0, z: -2.4, r: .55 }] },
    { name: 'Cliff Edge', par: 2, tee: [1, 7.4], cup: [-1.2, -6.8], green: oval(3, 9, .6), terrain: [{ t: 'tilt', sx: .05 }], zones: [{ s: 'water', smooth: 2, poly: [[-6.8, 6.5], [-4.3, 6.5], [-4.3, -7.5], [-6.8, -7.5]] }] },
    { name: 'The Spectacles', par: 2, tee: [0, 6.5], cup: [0, -5.6], green: oval(4.5, 8, .6), terrain: [{ t: 'ridge', x1: -5, z1: 2.6, x2: 5, z2: 2.6, r: 1.6, h: .35 }], zones: [{ s: 'sand', x: -1.75, z: -2, r: 1.3 }, { s: 'sand', x: 1.75, z: -2, r: 1.3 }] },
    { name: 'The Long Carry', par: 3, tee: [0, 8.4], cup: [.6, -8], green: oval(3.2, 10, .6), terrain: [{ t: 'tilt', sz: -.02 }, { t: 'ridge', x1: -4, z1: 0, x2: 4, z2: 0, r: 1.8, h: .5 }] },
    { name: 'Postage Stamp', par: 3, tee: [0, 6.6], cup: [.2, -4.2], green: oval(4, 8, .5), terrain: [{ t: 'bump', x: 0, z: -4, r: 2.8, h: .8 }], zones: [{ s: 'sand', x: -3, z: -4, r: .7 }, { s: 'sand', x: 3, z: -4, r: .7 }, { s: 'sand', x: 0, z: -7, r: .7 }] },
    { name: 'Home Hole', par: 3, tee: [2, 8], cup: [-2, -7.5], green: oval(4.5, 9.5, .8), terrain: [{ t: 'tier', x: 0, z: 1, nx: 0, nz: -1, w: 2.4, h: .7 }, { t: 'tilt', sx: .025 }], zones: [{ s: 'water', x: 2.6, z: -3.6, r: 1 }, { s: 'sand', x: -3.4, z: 3, r: .8 }] }
  ];
  const canyon = [
    { name: 'Sunrise', par: 2, tee: [0, 6.4], cup: [1, -6], green: oval(3.5, 8, .7), terrain: [{ t: 'tilt', sx: -.03 }, { t: 'bump', x: -1.4, z: -1.6, r: 2.6, h: .35 }] },
    { name: 'Dry Wash', par: 2, tee: [0, 6.4], cup: [0, -6], green: oval(4, 8, .6), zones: [{ s: 'sand', poly: [[-6, 1.6], [6, -.9], [6, -2.2], [-6, .3]] }] },
    { name: 'The Mesa', par: 3, tee: [1, 7], cup: [-1, -6.5], green: oval(4, 8.5, .5), terrain: [{ t: 'tier', x: 0, z: 2.6, nx: 0, nz: -1, w: 1.8, h: .6 }, { t: 'tier', x: 0, z: -2.4, nx: 0, nz: -1, w: 1.8, h: .6 }] },
    { name: 'Balanced Rock', par: 2, tee: [0, 6.4], cup: [0, -6], green: oval(4, 8, .6), terrain: [{ t: 'tilt', sx: .025 }], posts: [[-.9, 1.4, .6, .5, 'rock'], [1.1, -2.4, .5, .5, 'rock']] },
    { name: 'Slot Canyon', par: 3, tee: [0, 7.5], cup: [.3, -7], green: [[-1.5, 9], [1.5, 9], [2.6, 3], [.8, -2], [2, -8.5], [-1.4, -8.5], [-2.4, -3], [-.6, 2.6]], smooth: 2 },
    { name: 'Rattlesnake Ridge', par: 2, tee: [-2.5, 5.5], cup: [2.5, -5.5], green: oval(5, 7, .6), terrain: [{ t: 'ridge', x1: -4, z1: 3, x2: 1, z2: .4, r: 1.8, h: .55 }, { t: 'ridge', x1: -1, z1: -.8, x2: 4, z2: -3.6, r: 1.8, h: .55 }] },
    { name: 'The Gulch', par: 2, tee: [0, 7.4], cup: [.5, -7.3], green: oval(4, 9, .5), terrain: [{ t: 'bump', x: 0, z: 0, r: 3.6, h: -.7 }] },
    { name: 'Switchbacks', par: 3, tee: [1.5, 7.6], cup: [-1.5, -7.5], green: oval(4.5, 9, .5), terrain: [{ t: 'ridge', x1: -5, z1: 4, x2: 1, z2: 4, r: 1.5, h: .5 }, { t: 'ridge', x1: -1, z1: 0, x2: 5, z2: 0, r: 1.5, h: .5 }, { t: 'ridge', x1: -5, z1: -4, x2: 1, z2: -4, r: 1.5, h: .5 }] },
    { name: 'Rimrock', par: 3, tee: [-1.5, 8], cup: [1.5, -7], green: oval(4.5, 9.5, .6), terrain: [{ t: 'tier', x: 0, z: -1.6, nx: 0, nz: -1, w: 2, h: .9 }, { t: 'bump', x: -2, z: 3, r: 2.6, h: .4 }], zones: [{ s: 'water', smooth: 2, poly: [[-3.4, -12.7], [3.4, -12.7], [3.8, -11.2], [-3.8, -11.2]] }], posts: [[-2.6, -5, .55, .5, 'rock']] }
  ];
  const island = [
    { name: 'The Lagoon', par: 2, tee: [-.5, 6.4], cup: [-1, -6], green: oval(3.5, 8, .7), terrain: [{ t: 'tilt', sx: -.03 }], zones: [{ s: 'water', smooth: 3, poly: [[4.6, 3], [7.4, 2], [7.6, -4], [4.8, -4.6], [5.4, -1]] }] },
    { name: 'Coconut Grove', par: 2, tee: [0, 6.6], cup: [.6, -6.2], green: oval(4, 8, .6), terrain: [{ t: 'tilt', sx: .02 }], posts: [[-1.2, 2.6, .34, .5, 'trunk'], [1.3, .2, .34, .5, 'trunk'], [-.6, -2.8, .34, .5, 'trunk']] },
    { name: 'The Sandbar', par: 2, tee: [0, 7.4], cup: [.3, -7], green: oval(1.8, 9, .4), zones: [{ s: 'water', poly: R(-7, -9, -3.7, 9) }, { s: 'water', poly: R(3.7, -9, 7, 9) }], bounds: [-7, -12.4, 7, 12.4] },
    { name: 'Volcano Vent', par: 2, tee: [0, 6.6], cup: [0, -6.2], green: oval(4, 8, .6), terrain: [{ t: 'bump', x: 0, z: -1, r: 3.4, h: .8 }] },
    { name: 'Tide Pools', par: 2, tee: [0, 6.6], cup: [.5, -6.4], green: oval(4.2, 8, .6), zones: [{ s: 'water', x: -1.2, z: 2.4, r: .8 }, { s: 'water', x: 1.4, z: -.4, r: .8 }, { s: 'water', x: -1, z: -3.4, r: .75 }] },
    { name: 'The Hammock', par: 2, tee: [2, 6], cup: [-2, -5.8], green: oval(5, 7.5, .5), terrain: [{ t: 'bump', x: -2.5, z: 2, r: 2.6, h: .65 }, { t: 'bump', x: 2.5, z: -2, r: 2.6, h: .65 }] },
    { name: 'Reef Break', par: 3, tee: [-4.2, 5.4], cup: [4.2, 5.4], green: [[-6, 7], [-2.4, 7], [-2.2, -1], [0, -3], [2.2, -1], [2.4, 7], [6, 7], [6.4, -2], [4, -7], [0, -8.4], [-4, -7], [-6.4, -2]], smooth: 2, terrain: [{ t: 'bump', x: -4.2, z: -1, r: 2.6, h: .3 }, { t: 'bump', x: 4.2, z: -1, r: 2.6, h: -.3 }], zones: [{ s: 'water', smooth: 2, poly: [[-1.1, 9], [1.1, 9], [1.1, .6], [0, -.9], [-1.1, .6]] }] },
    { name: 'Monsoon', par: 3, tee: [0, 8.4], cup: [-1, -8], green: oval(3.2, 10, .6), terrain: [{ t: 'tier', x: 0, z: 3, nx: 0, nz: -1, w: 2, h: .6 }, { t: 'ridge', x1: -4, z1: -3, x2: 4, z2: -3, r: 1.6, h: .45 }], zones: [{ s: 'water', x: 2.4, z: -6.4, r: .9 }] },
    { name: 'Sunset Point', par: 3, tee: [0, 8.4], cup: [0, -8], green: oval(4, 10, .6), terrain: [{ t: 'tier', x: 0, z: 0, nx: 0, nz: 1, w: 2.4, h: .7 }], zones: [{ s: 'water', smooth: 2, poly: [[-7.4, -3], [-4.9, -3.6], [-4.4, -13.2], [-7.4, -13.2]] }, { s: 'water', smooth: 2, poly: [[7.4, -3], [4.9, -3.6], [4.4, -13.2], [7.4, -13.2]] }, { s: 'water', smooth: 2, poly: [[-4.4, -13.3], [4.4, -13.3], [4, -11.4], [-4, -11.4]] }] }
  ];
  /* ---------- the back nines (holes 10 to 18 of every course) ---------- */
  const gy = (x, z, ph, kind, per) => ({ x, z, r: .4, per: per || 600, up: .5, ph: ph || 0, kind: kind || 'geyser' });
  const clubB = [
    { name: 'The Valet Stand', par: 2, tee: [0, 7.5], cup: [-.9, -7.4], green: R(-2.4, -9, 2.4, 9), posts: [[-1.2, 4.6, .22], [1.2, 4.6, .22], [0, -3.6, .3, 1.25]], movers: [cross(1.2, 540, 'cart', .5)], zones: [{ s: 'sand', x: 1.4, z: -6.2, r: .8 }] },
    { name: 'Croquet Lawn', par: 3, tee: [0, 7.6], cup: [-5.4, -7.6], green: [[-2.2, 9], [2.2, 9], [2.2, -9.4], [-7, -9.4], [-7, -5.6], [-2.2, -5.6]], posts: [[-.7, 4.2, .16, 1.2], [.7, 4.2, .16, 1.2], [-.7, .2, .16, 1.2], [.7, .2, .16, 1.2], [-.7, -3.8, .16, 1.2], [.7, -3.8, .16, 1.2], [-3.6, -6.8, .16, 1.2], [-3.6, -8.2, .16, 1.2]], terrain: [{ t: 'bump', x: -5.4, z: -7.6, r: 1.5, h: -.12 }] },
    { name: 'Tennis Court', par: 2, tee: [0, 7.4], cup: [1.2, -7.2], green: R(-3.2, -9, 3.2, 9), walls: [[-3.2, 0, -1.9, 0], [-.9, 0, .9, 0], [1.9, 0, 3.2, 0]], movers: [cross(-3.4, 700, 'goose', .32, 0, 2.6)] },
    { name: 'Koi Pond', par: 3, tee: [0, 7.4], cup: [0, -7.2], green: oct(4, 9, 1.6), zones: [{ s: 'water', x: 0, z: .4, r: 2.1 }, { s: 'sand', x: -2.6, z: -5.6, r: .8 }], terrain: [{ t: 'bump', x: 2.9, z: .4, r: 1.3, h: .2 }], posts: [[-3, .4, .22]] },
    { name: 'The Buffet', par: 3, tee: [0, 7.6], cup: [6.2, -3.4], green: [[-2, 9], [2, 9], [2, -1.2], [8, -1.2], [8, -5.6], [-2, -5.6]], zones: [{ s: 'slick', poly: R(-2, 1.4, 2, 4.4) }, { s: 'sand', x: -.9, z: -4.4, r: .9 }, { s: 'slick', x: 4.2, z: -3.4, r: 1.1 }], posts: [[1.1, -2.4, .3, 1.3]] },
    { name: 'Lawnmower Man', par: 3, tee: [0, 7.8], cup: [0, -7.6], green: R(-3, -9.2, 3, 9.2), movers: [along(-1.5, 5.4, -5.6, 760, 'cart', .5), along(1.5, -5.6, 5.4, 640, 'cart', .5, 150)], posts: [[0, 2.6, .26], [0, -2.6, .26]], zones: [{ s: 'sand', x: -2, z: -7.4, r: .7 }] },
    { name: 'Fountain Plaza', par: 3, tee: [0, 7], cup: [0, -6.8], green: oct(4.4, 8.6, 2), zones: [{ s: 'water', x: 0, z: 0, r: 1.3 }], poppers: [gy(-2.3, 2.3, 0, 'geyser', 660), gy(2.3, 2.3, 330, 'geyser', 660), gy(-2.3, -2.3, 150), gy(2.3, -2.3, 450)] },
    { name: 'Hedge Maze', par: 4, tee: [-1.5, 7.6], cup: [1.5, -7.6], green: R(-3.6, -9, 3.6, 9), walls: [[-3.6, 3, 0, 3], [0, -3, 3.6, -3]], poppers: [gy(2.2, 1, 0, 'gopher', 720), gy(-2.2, -1, 360, 'gopher', 720)], posts: [[0, 0, .3, 1.25]] },
    { name: 'The Clubhouse Steps', par: 4, tee: [0, 8.8], cup: [-5.2, -8.4], green: [[-2.4, 10.2], [2.4, 10.2], [2.4, -10], [-7, -10], [-7, -6.6], [-2.4, -6.6]], terrain: [{ t: 'tier', x: 0, z: 5, nx: 0, nz: -1, w: 1.2, h: .45 }, { t: 'tier', x: 0, z: .6, nx: 0, nz: -1, w: 1.2, h: .45 }, { t: 'tier', x: 0, z: -3.8, nx: 0, nz: -1, w: 1.2, h: .45 }], movers: [cross(2.8, 600, 'cart', .5, 0, 1.8)], zones: [{ s: 'water', x: 1.2, z: -8.4, r: .8 }, { s: 'sand', x: -3.4, z: -9, r: .7 }] }
  ];
  const dinoB = [
    { name: 'Fossil Bed', par: 2, tee: [0, 7.5], cup: [.6, -7.3], green: R(-2.5, -9, 2.5, 9), posts: [[-1, 4.4, .2], [.9, 2.2, .2], [-.4, -.2, .2], [1.2, -2.6, .2], [-1.2, -4.4, .2]], zones: [{ s: 'tar', x: -1.4, z: -7, r: .8 }] },
    { name: 'Stampede', par: 3, tee: [0, 7.8], cup: [0, -7.8], green: R(-3, -9.4, 3, 9.4), movers: [cross(4, 420, 'raptor', .4, 0, 2.5), cross(0, 360, 'raptor', .4, 120, 2.5), cross(-4, 300, 'raptor', .4, 60, 2.5)], zones: [{ s: 'lava', x: -2.2, z: -7.6, r: .6 }, { s: 'lava', x: 2.2, z: -7.6, r: .6 }] },
    { name: 'Magma Stairs', par: 3, tee: [0, 8.2], cup: [-.8, -8.4], green: R(-2.6, -10, 2.6, 9.8), terrain: [{ t: 'tier', x: 0, z: 3.6, nx: 0, nz: 1, w: 1.2, h: .5 }, { t: 'tier', x: 0, z: -2.4, nx: 0, nz: 1, w: 1.2, h: .5 }], zones: [{ s: 'lava', x: -2, z: .6, r: .7 }, { s: 'lava', x: 2, z: .6, r: .7 }, { s: 'lava', x: 1.6, z: -8.6, r: .7 }] },
    { name: 'The Nest', par: 2, tee: [0, 6.6], cup: [0, -5.6], green: oct(3.6, 8, 1.6), terrain: [{ t: 'bump', x: 0, z: -5.6, r: 2.2, h: -.22 }], posts: [[-1.3, -3.4, .3, 1.3], [1.3, -3.4, .3, 1.3], [0, -2.2, .3, 1.3]] },
    { name: 'Pterodactyl Pass', par: 3, tee: [0, 7.6], cup: [-5, -8], green: [[-2.2, 9], [2.2, 9], [2.2, -10], [-6.5, -10], [-6.5, -6], [-2.2, -6]], terrain: [{ t: 'ramp', x: 0, z: 3.6, nx: 0, nz: -1, len: 2.6, w: 2.2, h: .6 }], zones: [{ s: 'lava', poly: R(-2.2, -1.5, 2.2, .9) }, { s: 'tar', x: 1.2, z: -8.6, r: .8 }], movers: [along(-3.6, -6.8, -9.2, 500, 'raptor', .35)] },
    { name: 'Bubbling Springs', par: 3, tee: [0, 7.4], cup: [0, -7.2], green: R(-3.2, -9, 3.2, 9), zones: [{ s: 'slick', x: 0, z: 0, r: 2.4 }], poppers: [gy(-1.4, 3.2, 0, 'geyser', 560), gy(1.4, 3.2, 280, 'geyser', 560), gy(0, .4, 140, 'geyser', 560), gy(-1.4, -2.6, 420, 'geyser', 560), gy(1.4, -2.6, 70, 'geyser', 560), gy(0, -5, 300, 'geyser', 560)] },
    { name: 'Boulder Alley', par: 3, tee: [0, 7.8], cup: [.8, -7.8], green: R(-2.8, -9.4, 2.8, 9.4), movers: [along(-1.6, 5.6, -6, 640, 'boulder', .45), along(0, -6, 5.6, 520, 'boulder', .45, 200), along(1.6, 5.6, -6, 580, 'boulder', .45, 90)] },
    { name: 'Extinction Event', par: 4, tee: [0, 8.6], cup: [8.6, -2.2], green: [[-2.4, 10], [2.4, 10], [2.4, 0], [10.4, 0], [10.4, -4.4], [-2.4, -4.4]], zones: [{ s: 'lava', x: -1.2, z: 4.6, r: .9 }, { s: 'lava', x: 1.3, z: 1.2, r: .8 }, { s: 'lava', x: 5.4, z: -3.6, r: .8 }, { s: 'tar', x: 7, z: -1, r: .8 }], movers: [cross(6.4, 480, 'boulder', .45, 0, 1.9), along(4, -.6, -3.8, 420, 'raptor', .38)] },
    { name: 'The Crater Rim', par: 4, tee: [0, 7.2], cup: [0, -7.2], green: oct(5.6, 9, 2.6), zones: [{ s: 'lava', x: 0, z: 0, r: 2.6 }], terrain: [{ t: 'bump', x: 0, z: 0, r: 5, h: .3 }], posts: [[-4.2, 0, .3], [4.2, 0, .3]] }
  ];
  const houseB = [
    { name: 'Bath Time', par: 3, tee: [0, 7.4], cup: [0, -7.4], green: R(-3.4, -9, 3.4, 9), zones: [{ s: 'water', poly: [[-1.4, 2.6], [1.4, 2.6], [1.9, 2], [1.9, -2], [1.4, -2.6], [-1.4, -2.6], [-1.9, -2], [-1.9, 2]] }, { s: 'slick', poly: R(-3.4, -3, -1.9, 3) }, { s: 'slick', poly: R(1.9, -3, 3.4, 3) }], posts: [[-2.6, -4.6, .25], [2.6, -4.6, .25]] },
    { name: 'Laundry Chute', par: 2, tee: [0, 6.6], cup: [1.4, -6.2], green: R(-3.4, -8, 3.4, 8), walls: [[-3.4, -.6, 3.4, -.6]], tunnels: [{ x: -2, z: 1.6, r: .38, tx: -2.4, tz: -6.8, dx: .3, dz: 1 }, { x: 0, z: 1.6, r: .38, tx: 0, tz: -1.6, dx: .5, dz: -1.5 }, { x: 2, z: 1.6, r: .38, tx: 2.6, tz: -2, dx: -1.2, dz: -.4 }], zones: [{ s: 'rug', x: -1.6, z: -4.4, r: 1 }] },
    { name: 'Domino Run', par: 4, tee: [-1.4, 7.6], cup: [1.4, -7.6], green: R(-3, -9.2, 3, 9.2), walls: [[-3, 3.6, .4, 4.4], [-.4, -.4, 3, .4], [-3, -4.4, .4, -3.6]] },
    { name: 'The Hairdryer', par: 3, tee: [0, 7.6], cup: [-1, -7.6], green: R(-2.8, -9.2, 2.8, 9.2), zones: [{ s: 'boost', x: 0, z: 2.8, r: 2, ax: 0, az: 9 }, { s: 'boost', x: 0, z: -3, r: 2, ax: 9, az: 0 }], posts: [[1.6, -6.6, .25]] },
    { name: 'Toy Box', par: 3, tee: [0, 7], cup: [0, -6.8], green: oct(4, 8.6, 1.6), posts: [[-1.6, 3.4, .34, 1.35], [1.6, 3.4, .34, 1.35], [0, 1, .34, 1.35], [-2.2, -1.4, .34, 1.35], [2.2, -1.4, .34, 1.35], [-.9, -3.8, .3, 1.35], [.9, -3.8, .3, 1.35]] },
    { name: 'Hallway Runner', par: 2, tee: [0, 8.6], cup: [.5, -8.6], green: R(-2, -10.2, 2, 10.2), zones: [{ s: 'rug', poly: R(-.9, -6.4, .9, 6.4) }], posts: [[-1.5, 2, .22], [1.5, -2, .22]] },
    { name: 'Model Railway', par: 4, tee: [0, 8.6], cup: [-8.4, -2.4], green: [[-2.4, 10], [2.4, 10], [2.4, -4.6], [-10.2, -4.6], [-10.2, -.2], [-2.4, -.2]], movers: [cross(5.6, 520, 'train', .5), cross(2, 440, 'train', .5, 200), along(-5.4, -.8, -4, 380, 'train', .45)], tunnels: [{ x: 1.6, z: -3.4, r: .36, tx: -6.8, tz: -3.6, dx: -1, dz: .5 }], zones: [{ s: 'rug', x: -3.4, z: -2.4, r: 1 }] },
    { name: 'Pillow Fort', par: 3, tee: [0, 7.4], cup: [0, -7.4], green: R(-3.2, -9, 3.2, 9), terrain: [{ t: 'bump', x: -1.3, z: 3.4, r: 1.7, h: .42 }, { t: 'bump', x: 1.4, z: -.2, r: 1.7, h: .42 }, { t: 'bump', x: -1.2, z: -3.8, r: 1.7, h: .42 }], walls: [[1.2, 4.8, 3.2, 4.8], [-3.2, -6, -1.4, -6]] },
    { name: 'The Attic', par: 4, tee: [0, 8.8], cup: [5.4, -8.4], green: [[-2.4, 10.2], [2.4, 10.2], [2.4, -6.6], [7.2, -6.6], [7.2, -10], [-2.4, -10]], terrain: [{ t: 'tier', x: 0, z: 5, nx: 0, nz: 1, w: 1.2, h: .5 }, { t: 'tier', x: 0, z: .4, nx: 0, nz: 1, w: 1.2, h: .5 }], zones: [{ s: 'boost', x: 0, z: -3.6, r: 1.9, ax: -9, az: 0 }, { s: 'rug', x: 2.6, z: -8.4, r: .9 }], movers: [along(3.9, -7.2, -9.4, 520, 'cat', .42)] }
  ];
  const pirateB = [
    { name: 'Shiver Me Timbers', par: 2, tee: [0, 7.5], cup: [-.8, -7.4], green: R(-2.5, -9, 2.5, 9), movers: [cross(3, 460, 'barrel', .45), cross(-2.6, 380, 'barrel', .45, 150)] },
    { name: 'Broadside', par: 3, tee: [0, 7.6], cup: [-1.6, -7.6], green: R(-3.4, -10, 3.4, 9), zones: [{ s: 'water', poly: R(-3.4, -2, 3.4, 1) }, { s: 'sand', x: 1.7, z: -7.4, r: 1.1 }], tunnels: [cannon(-1.7, 3.2, -1.7, 2.3, 0, -1, 10, 6.5), cannon(1.7, 3.2, 1.7, 2.3, 0, -1, 10, 6.5)], posts: [[0, 4.6, .3]] },
    { name: 'The Gangway', par: 4, tee: [1.8, 7.6], cup: [-1.8, -7.6], green: R(-3.2, -9.2, 3.2, 9.2), zones: [{ s: 'water', poly: R(-3.2, 1.2, .5, 4.6) }, { s: 'water', poly: R(-.5, -4.6, 3.2, -1.2) }] },
    { name: 'Mermaid Lagoon', par: 3, tee: [0, 7.2], cup: [0, -7], green: oct(4.2, 8.8, 1.8), zones: [{ s: 'water', x: 0, z: 0, r: 1.9 }], movers: [along(-3, 3, -3, 900, 'crab', .34), along(3, -3, 3, 800, 'crab', .34, 200)], terrain: [{ t: 'bump', x: 0, z: -7, r: 1.6, h: -.12 }] },
    { name: 'Skull Rock', par: 3, tee: [0, 7.2], cup: [0, -7], green: oct(4, 8.8, 1.6), posts: [[0, 0, .9, 1.3], [-2.2, -3.4, .3], [2.2, -3.4, .3]], zones: [{ s: 'sand', x: -2.4, z: 2, r: 1 }, { s: 'sand', x: 2.4, z: 2, r: 1 }] },
    { name: 'Davy Jones', par: 3, tee: [0, 6.8], cup: [-1.6, -6.6], green: R(-3.4, -8.4, 3.4, 8.4), walls: [[-3.4, -.8, 3.4, -.8]], tunnels: [{ x: -1.8, z: 1.4, r: .4, tx: 2.4, tz: -2.2, dx: -1, dz: -.6 }, { x: 1.8, z: 1.4, r: .4, tx: -2.6, tz: -7.6, dx: 1, dz: .2 }], zones: [{ s: 'water', x: .6, z: -4.6, r: 1 }], movers: [cross(4, 520, 'crab', .34, 0, 2.6)] },
    { name: 'Rum Runners', par: 3, tee: [0, 7.8], cup: [0, -7.8], green: R(-3, -9.4, 3, 9.4), movers: [along(-1.6, 5.4, -5.4, 600, 'barrel', .45), along(1.6, -5.4, 5.4, 520, 'barrel', .45, 130), cross(-6.4, 700, 'crab', .34, 0, 2.4)], posts: [[0, 0, .3]] },
    { name: 'Cannonball Run', par: 4, tee: [0, 8.6], cup: [6.2, -8.6], green: [[-2.6, 10], [2.6, 10], [2.6, -6.6], [8, -6.6], [8, -10.4], [-2.6, -10.4]], zones: [{ s: 'water', poly: R(-2.6, 0, 2.6, 3) }], tunnels: [cannon(0, 5.2, 0, 4.3, 0, -1, 10, 6.5)], movers: [along(4, -7.2, -9.8, 560, 'crab', .34)], posts: [[-1.6, 6.4, .25], [1.6, 6.4, .25]] },
    { name: 'X Marks the Spot', par: 4, tee: [0, 8.6], cup: [-7.6, -2.4], green: [[-2.4, 10], [2.4, 10], [2.4, -4.6], [-9.6, -4.6], [-9.6, -.2], [-2.4, -.2]], zones: [{ s: 'sand', poly: R(-6.2, -4.6, -4.4, -.2) }, { s: 'water', x: 1.4, z: 3.6, r: .8 }], terrain: [{ t: 'bump', x: -7.6, z: -2.4, r: 1.5, h: -.14 }], posts: [[-1.2, 5.6, .3, 1.3], [.9, 1.4, .3, 1.3], [-2.6, -3.4, .3, 1.3]], movers: [cross(7.2, 480, 'barrel', .45)] }
  ];
  const spaceB = [
    { name: 'Docking Bay', par: 3, tee: [0, 7.5], cup: [1.2, -7.4], green: R(-2.6, -9, 2.6, 9), walls: [[-2.6, 2.4, -1.9, 2.4], [-.5, 2.4, 2.6, 2.4], [-2.6, -3, .5, -3], [1.9, -3, 2.6, -3]] },
    { name: 'Meteor Shower', par: 3, tee: [0, 7.8], cup: [-.8, -7.8], green: R(-3, -9.4, 3, 9.4), movers: [cross(4.6, 520, 'asteroid', .45, 0, 2.5), cross(1.6, 380, 'asteroid', .4, 100, 2.5), cross(-1.6, 460, 'asteroid', .45, 250, 2.5), cross(-4.6, 320, 'asteroid', .4, 50, 2.5)] },
    { name: 'Black Hole', par: 3, tee: [0, 7.4], cup: [0, -7.2], green: oct(4, 9, 1.6), zones: [{ s: 'void', x: 0, z: 0, r: 1.3 }], terrain: [{ t: 'bump', x: 0, z: 0, r: 3.6, h: -.35 }] },
    { name: 'Space Elevator', par: 3, tee: [0, 8.4], cup: [.8, -8.6], green: R(-2.5, -10.2, 2.5, 10), terrain: [{ t: 'tier', x: 0, z: 4, nx: 0, nz: 1, w: 1.2, h: .5 }, { t: 'tier', x: 0, z: -.5, nx: 0, nz: 1, w: 1.2, h: .5 }, { t: 'tier', x: 0, z: -5, nx: 0, nz: 1, w: 1.2, h: .5 }], poppers: [gy(-.6, 1.8, 0, 'alien', 700), gy(.6, -2.8, 350, 'alien', 700)] },
    { name: 'Rings of Saturn', par: 3, tee: [0, 7.4], cup: [0, 0], green: oct(5, 9, 2.4), posts: [[0, 2.4, .3, 1.3], [0, -2.4, .3, 1.3], [2.4, 0, .3, 1.3], [-2.4, 0, .3, 1.3], [1.7, 1.7, .3, 1.3], [-1.7, 1.7, .3, 1.3], [1.7, -1.7, .3, 1.3], [-1.7, -1.7, .3, 1.3]], terrain: [{ t: 'bump', x: 0, z: 0, r: 1.8, h: -.12 }] },
    { name: 'Solar Wind', par: 3, tee: [0, 7.6], cup: [0, -7.6], green: R(-3.6, -9.2, 3.6, 9.2), zones: [{ s: 'void', poly: R(-3.6, -4.4, -2.5, 4.4) }, { s: 'void', poly: R(2.5, -4.4, 3.6, 4.4) }, { s: 'boost', x: 0, z: 2.6, r: 1.9, ax: 9, az: 0 }, { s: 'boost', x: 0, z: -2.6, r: 1.9, ax: -9, az: 0 }] },
    { name: 'Giant Leap', par: 4, tee: [0, 8.6], cup: [5.6, -10.6], green: [[-2.2, 10], [2.2, 10], [2.2, -8.6], [7.4, -8.6], [7.4, -12.4], [-2.2, -12.4]], terrain: [{ t: 'ramp', x: 0, z: 5.2, nx: 0, nz: -1, len: 2.4, w: 2.2, h: .5 }], zones: [{ s: 'void', poly: R(-2.2, -2.6, 2.2, 2.7) }], movers: [cross(-6, 460, 'asteroid', .45, 0, 1.7)], poppers: [gy(3.6, -10.6, 0, 'alien', 640)] },
    { name: 'Warp Gate', par: 3, tee: [0, 6.8], cup: [1.8, -6.6], green: R(-3.6, -8.4, 3.6, 8.4), walls: [[-3.6, -.8, 3.6, -.8]], tunnels: [{ x: -2.2, z: 1.6, r: .38, tx: -2.6, tz: -2, dx: .2, dz: -1 }, { x: 0, z: 1.6, r: .38, tx: 0, tz: 5, dx: 0, dz: 1 }, { x: 2.2, z: 1.6, r: .38, tx: -1, tz: -7.4, dx: -1, dz: .4 }], zones: [{ s: 'void', x: -2.4, z: -5.4, r: 1 }] },
    { name: 'Mission Control', par: 4, tee: [0, 9], cup: [-7.8, -3], green: [[-2.5, 10.4], [2.5, 10.4], [2.5, -5.2], [-9.8, -5.2], [-9.8, -.8], [-2.5, -.8]], movers: [cross(6, 440, 'asteroid', .45, 0, 2)], zones: [{ s: 'void', x: 1, z: 2.2, r: 1 }, { s: 'void', x: -5.2, z: -4.4, r: .8 }], terrain: [{ t: 'tier', x: -4, z: -3, nx: 1, nz: 0, w: 1.2, h: .5 }], poppers: [gy(-1.2, -3, 0, 'alien', 660), gy(-6.4, -1.8, 330, 'alien', 660)] }
  ];
  const pinesB = [
    { name: 'Timberline', par: 2, tee: [0, 6.8], cup: [-.6, -6.6], green: oval(2.6, 8.4, .6), terrain: [{ t: 'tilt', sx: .012 }, { t: 'bump', x: .8, z: -2, r: 1.8, h: .2 }] },
    { name: 'Beaver Dam', par: 3, tee: [-2, 6.4], cup: [2, -6.4], green: oval(4.6, 8.2, .6), zones: [{ s: 'water', poly: [[-5.4, .9], [1.6, .9], [2.1, 0], [1.6, -.9], [-5.4, -.9]] }], terrain: [{ t: 'bump', x: 3.4, z: 0, r: 1.5, h: .18 }] },
    { name: 'The Chute', par: 3, tee: [0, 8], cup: [.4, -8], green: [[-1.6, 9.6], [1.6, 9.6], [2.2, 3], [1.5, -3], [2.6, -9.6], [-2.6, -9.6], [-1.5, -3], [-2.2, 3]], smooth: 2, terrain: [{ t: 'tilt', sz: .02 }], zones: [{ s: 'sand', x: -1.6, z: -8.4, r: .8 }] },
    { name: 'Deer Path', par: 3, tee: [0, 7.4], cup: [6, -4.6], green: [[-2.2, 9], [2.2, 9], [2.2, -2.4], [8, -2.4], [8, -6.8], [.6, -6.8], [-2.2, -4]], posts: [[.4, 2.6, .5, .5, 'trunk'], [3.6, -3.4, .5, .5, 'trunk']], terrain: [{ t: 'bump', x: 5.6, z: -4.6, r: 1.6, h: -.12 }] },
    { name: 'Granite Step', par: 3, tee: [.6, 7], cup: [-.8, -6.8], green: oval(3.4, 8.6, .5), terrain: [{ t: 'tier', x: 0, z: 1, nx: 0, nz: -1, w: 1.6, h: .6 }, { t: 'bump', x: 1.4, z: -4, r: 1.6, h: .22 }], zones: [{ s: 'sand', x: -2.2, z: 3, r: .9 }] },
    { name: 'Mirror Lake', par: 3, tee: [1.8, 6.6], cup: [1.6, -6.6], green: oval(4.6, 8.4, .6), zones: [{ s: 'water', poly: [[-5.4, 3.4], [-1.4, 3], [-.4, 0], [-1.4, -3], [-5.4, -3.4]] }], terrain: [{ t: 'tilt', sx: .022 }] },
    { name: 'Hairpin', par: 4, tee: [-3, 6.4], cup: [3, 6.4], green: [[-4.8, 8], [-1.2, 8], [-1.2, -3.4], [1.2, -3.4], [1.2, 8], [4.8, 8], [4.8, -7.4], [-4.8, -7.4]], smooth: 2, zones: [{ s: 'sand', x: 0, z: -6.4, r: .9 }], terrain: [{ t: 'bump', x: -3, z: -5, r: 1.8, h: .2 }] },
    { name: 'False Summit', par: 3, tee: [0, 7.2], cup: [.6, -7], green: oval(3, 8.8, .5), terrain: [{ t: 'ridge', x1: -3.6, z1: 1.6, x2: 3.6, z2: .4, r: 1.5, h: .4 }, { t: 'bump', x: .6, z: -7, r: 1.8, h: -.14 }, { t: 'bump', x: -1.4, z: -3.6, r: 1.4, h: .2 }] },
    { name: 'Lodge View', par: 4, tee: [0, 9.4], cup: [-6.6, -7.6], green: [[-2.2, 11], [2.2, 11], [2.6, 1], [1.4, -5.4], [-1.6, -9.8], [-8.4, -9.8], [-8.4, -5.6], [-3.4, -5.4], [-2.4, 1]], terrain: [{ t: 'tier', x: 0, z: 4.6, nx: 0, nz: 1, w: 1.6, h: .5 }, { t: 'bump', x: -4.6, z: -7.6, r: 1.6, h: .2 }], zones: [{ s: 'sand', x: 1, z: -1.4, r: .9 }, { s: 'water', x: -1.2, z: -8.4, r: .8 }] }
  ];
  const parkB = [
    { name: 'Morning Dew', par: 2, tee: [0, 6.6], cup: [.8, -6.4], green: oval(2.8, 8.2, .6), zones: [{ s: 'slick', x: -.4, z: 0, r: 1.6 }], terrain: [{ t: 'tilt', sx: -.01 }] },
    { name: 'Acorn Alley', par: 3, tee: [0, 7.4], cup: [0, -7.2], green: oval(3, 9, .5), posts: [[-.9, 3.6, .5, .5, 'oak'], [1, .4, .5, .5, 'oak'], [-.9, -2.8, .5, .5, 'oak']], zones: [{ s: 'leaves', x: 1.6, z: -5, r: 1 }] },
    { name: 'The Rake', par: 3, tee: [0, 7.4], cup: [-.6, -7.2], green: oval(3.2, 9, .5), zones: [{ s: 'leaves', poly: R(-3.8, 2.4, 3.8, 3.8) }, { s: 'leaves', poly: R(-3.8, -1, 3.8, .4) }, { s: 'leaves', poly: R(-3.8, -4.4, 3.8, -3) }], terrain: [{ t: 'bump', x: 1.2, z: -5.6, r: 1.5, h: .18 }] },
    { name: 'Duck Pond', par: 3, tee: [-2.2, 6.2], cup: [2.2, -6.2], green: oval(4.8, 8, .6), zones: [{ s: 'water', x: 0, z: 0, r: 2 }, { s: 'sand', x: 3.6, z: -3, r: .8 }], terrain: [{ t: 'bump', x: -3, z: -2.6, r: 1.6, h: .2 }] },
    { name: 'Scarecrow', par: 3, tee: [0, 7.4], cup: [-6, -4.6], green: [[-2.2, 9], [2.2, 9], [2.2, -4], [-.6, -6.8], [-8, -6.8], [-8, -2.4], [-2.2, -2.4]], posts: [[-2.4, -3.2, .5, .5, 'oak']], zones: [{ s: 'leaves', x: .6, z: 1.6, r: 1.2 }, { s: 'leaves', x: -4.4, z: -5.4, r: 1 }] },
    { name: 'Stone Bridge', par: 3, tee: [-2.6, 7], cup: [-2.4, -7], green: oval(4, 8.8, .5), zones: [{ s: 'water', poly: R(-5, -.8, -.8, .8) }, { s: 'water', poly: R(.8, -.8, 5, .8) }], terrain: [{ t: 'bump', x: 0, z: 0, r: 1.4, h: .16 }, { t: 'bump', x: 1.6, z: -5, r: 1.5, h: .18 }] },
    { name: 'Windfall', par: 3, tee: [.8, 7.2], cup: [-.8, -7], green: oval(3.4, 8.8, .5), terrain: [{ t: 'bump', x: -1.2, z: 3, r: 1.7, h: .26 }, { t: 'bump', x: 1.3, z: -1, r: 1.7, h: .26 }, { t: 'bump', x: -1.4, z: -4.4, r: 1.5, h: -.14 }], zones: [{ s: 'leaves', x: 1.6, z: 3.4, r: 1 }, { s: 'leaves', x: 1.4, z: -5.4, r: 1 }] },
    { name: 'Twin Oaks', par: 4, tee: [0, 9], cup: [0, -9], green: [[-2.2, 10.6], [2.2, 10.6], [5, 4], [5, -1], [2.4, -10.6], [-2.4, -10.6], [-5, -4], [-5, 1]], smooth: 2, posts: [[1.4, 4.4, .7, .5, 'oak'], [-1.4, -3.6, .7, .5, 'oak']], zones: [{ s: 'leaves', x: -2.6, z: 1.4, r: 1.3 }, { s: 'sand', x: 2.6, z: -5.6, r: 1 }], terrain: [{ t: 'ridge', x1: -5, z1: .6, x2: 5, z2: -.6, r: 1.4, h: .3 }] },
    { name: 'Last Light', par: 4, tee: [0, 9.2], cup: [6.8, -7.4], green: [[-2.2, 10.8], [2.2, 10.8], [2.4, 0], [3.6, -5.2], [8.6, -5.4], [8.6, -9.6], [1.4, -9.6], [-1.6, -5], [-2.4, 0]], terrain: [{ t: 'tier', x: 0, z: 4, nx: 0, nz: -1, w: 1.6, h: .5 }, { t: 'bump', x: 6.8, z: -7.4, r: 1.6, h: -.12 }], zones: [{ s: 'leaves', x: -.6, z: 1, r: 1.2 }, { s: 'water', x: 3.4, z: -8.6, r: .8 }, { s: 'sand', x: .2, z: -6.4, r: .9 }] }
  ];
  const linksB = [
    { name: 'Outward Bound', par: 2, tee: [0, 6.8], cup: [-.8, -6.6], green: oval(2.8, 8.4, .6), zones: [{ s: 'sand', x: .6, z: -4.6, r: .55 }, { s: 'sand', x: -1.6, z: 1, r: .55 }], terrain: [{ t: 'tilt', sx: .012 }] },
    { name: 'The Dunes', par: 3, tee: [0, 7.4], cup: [.6, -7.2], green: oval(3.2, 9, .5), terrain: [{ t: 'ridge', x1: -4, z1: 3.6, x2: 4, z2: 2.6, r: 1.3, h: .34 }, { t: 'ridge', x1: -4, z1: -1.6, x2: 4, z2: -.6, r: 1.3, h: .34 }, { t: 'bump', x: -1.4, z: -5, r: 1.4, h: -.14 }] },
    { name: 'Hell Bunker', par: 3, tee: [0, 7.2], cup: [0, -7], green: oval(4, 8.8, .5), zones: [{ s: 'sand', x: 0, z: -.4, r: 2.2 }], terrain: [{ t: 'bump', x: 0, z: -.4, r: 2.8, h: -.22 }] },
    { name: 'Lighthouse', par: 3, tee: [-1.6, 6.8], cup: [1.4, -6.6], green: oval(3.8, 8.6, .5), posts: [[0, 0, .8, .5, 'rock']], terrain: [{ t: 'tilt', sx: -.016, sz: .008 }], zones: [{ s: 'sand', x: 2.6, z: -3.4, r: .6 }, { s: 'sand', x: -2.4, z: -2.6, r: .6 }] },
    { name: 'The Road Hole', par: 4, tee: [0, 9.2], cup: [-6.4, -7.4], green: [[-2.2, 10.8], [2.2, 10.8], [2.4, -5], [.6, -9.6], [-8.2, -9.6], [-8.2, -5.4], [-2.4, -5.2]], zones: [{ s: 'sand', x: -3.4, z: -6.4, r: .6 }, { s: 'sand', x: -5, z: -9, r: .55 }, { s: 'sand', x: 1.2, z: 2.6, r: .6 }], terrain: [{ t: 'ridge', x1: -2.6, z1: 4.4, x2: 2.6, z2: 5.4, r: 1.3, h: .3 }, { t: 'tilt', sx: .01 }] },
    { name: 'Wee Burn', par: 3, tee: [0, 7.4], cup: [-.6, -7.2], green: oval(3.4, 9, .5), zones: [{ s: 'water', poly: [[-4.4, 3.2], [.4, 3], [.9, 2.5], [.4, 2], [-4.4, 2.2]] }, { s: 'water', poly: [[4.4, -2], [-.4, -2.2], [-.9, -2.7], [-.4, -3.2], [4.4, -3]] }] },
    { name: 'Blind Dell', par: 3, tee: [0, 7.2], cup: [-.6, -6.6], green: oval(3.2, 8.8, .5), terrain: [{ t: 'ridge', x1: -4, z1: -2.4, x2: 4, z2: -2.4, r: 1.5, h: .45 }, { t: 'bump', x: -.6, z: -6.6, r: 2, h: -.2 }], zones: [{ s: 'sand', x: 1.8, z: -6, r: .6 }] },
    { name: 'Bay View', par: 3, tee: [-1.6, 6.8], cup: [-1.4, -6.8], green: oval(4.4, 8.6, .6), zones: [{ s: 'water', poly: [[5.4, 4], [1.6, 3.4], [.6, 0], [1.6, -3.4], [5.4, -4]] }, { s: 'sand', x: -3.2, z: -1, r: .6 }], terrain: [{ t: 'tilt', sx: -.02 }] },
    { name: 'The Valley of Sin', par: 4, tee: [0, 9.2], cup: [.6, -9], green: [[-2.4, 10.8], [2.4, 10.8], [3.4, 2], [3, -10.6], [-3, -10.6], [-3.4, 2]], terrain: [{ t: 'bump', x: 0, z: -4.4, r: 2.6, h: -.34 }, { t: 'tier', x: 0, z: -6.2, nx: 0, nz: -1, w: 1.4, h: .5 }, { t: 'ridge', x1: -3.4, z1: 4.6, x2: 3.4, z2: 3.8, r: 1.2, h: .28 }], zones: [{ s: 'sand', x: -2, z: -8.6, r: .6 }, { s: 'sand', x: 2.2, z: .4, r: .6 }] }
  ];
  const canyonB = [
    { name: 'Coyote Trail', par: 2, tee: [0, 6.8], cup: [.8, -6.6], green: oval(2.6, 8.4, .6), posts: [[-.8, 1.6, .5, .5, 'rock']], terrain: [{ t: 'tilt', sx: -.012 }] },
    { name: 'Hoodoos', par: 3, tee: [0, 7.4], cup: [0, -7.2], green: oval(3.6, 9, .5), posts: [[0, 3, .55, .5, 'rock'], [-1.6, .4, .5, .5, 'rock'], [1.6, .4, .5, .5, 'rock'], [0, -2.4, .6, .5, 'rock'], [-1.9, -4.8, .45, .5, 'rock'], [1.9, -4.8, .45, .5, 'rock']] },
    { name: 'The Arroyo', par: 3, tee: [-1.4, 7], cup: [1.4, -7], green: oval(3.8, 8.8, .5), zones: [{ s: 'sand', poly: [[-4.6, 2.6], [4.6, -.6], [4.6, -2.2], [-4.6, 1]] }], terrain: [{ t: 'bump', x: 1.8, z: 3.4, r: 1.6, h: .22 }, { t: 'bump', x: -1.8, z: -4, r: 1.6, h: .22 }] },
    { name: 'Vulture Roost', par: 3, tee: [0, 8.2], cup: [-.6, -8.2], green: oval(3, 10, .5), terrain: [{ t: 'tier', x: 0, z: 4.4, nx: 0, nz: -1, w: 1.5, h: .5 }, { t: 'tier', x: 0, z: -.4, nx: 0, nz: -1, w: 1.5, h: .5 }, { t: 'tier', x: 0, z: -5, nx: 0, nz: -1, w: 1.5, h: .5 }] },
    { name: 'Box Canyon', par: 3, tee: [0, 7.6], cup: [-.3, -7.2], green: [[-2.6, 9], [2.6, 9], [1, 3.4], [2.8, -1.6], [1.2, -4.4], [2.4, -8.8], [-2.4, -8.8], [-1.2, -4.4], [-2.8, -1.6], [-1, 3.4]], smooth: 2, posts: [[0, -.6, .5, .5, 'rock']] },
    { name: 'Painted Desert', par: 3, tee: [.6, 7.4], cup: [-.6, -7.2], green: oval(3.4, 9, .5), terrain: [{ t: 'ridge', x1: -4, z1: 4.2, x2: 1, z2: 3, r: 1.2, h: .3 }, { t: 'ridge', x1: -1, z1: -.4, x2: 4, z2: -1.6, r: 1.2, h: .3 }, { t: 'ridge', x1: -4, z1: -4, x2: 1, z2: -5, r: 1.1, h: .26 }], zones: [{ s: 'sand', x: 2.2, z: -5.6, r: .8 }] },
    { name: 'Tumbleweed', par: 3, tee: [1.8, 7], cup: [1.6, -6.8], green: oval(4, 8.8, .5), terrain: [{ t: 'tilt', sx: .03 }], posts: [[-1, 2.4, .5, .5, 'rock'], [.4, -2.4, .5, .5, 'rock']], zones: [{ s: 'sand', x: -2.8, z: -.6, r: 1.1 }] },
    { name: "Dead Man's Drop", par: 4, tee: [0, 9.2], cup: [6.6, -7.6], green: [[-2.2, 10.8], [2.2, 10.8], [2.4, -5.4], [8.4, -5.4], [8.4, -9.8], [-1.4, -9.8], [-2.4, -5.4]], terrain: [{ t: 'tier', x: 0, z: 5.6, nx: 0, nz: 1, w: 1.4, h: .6 }, { t: 'tier', x: 0, z: 0, nx: 0, nz: 1, w: 1.4, h: .6 }], zones: [{ s: 'sand', poly: R(-2.4, -9.8, 2.4, -7.6) }, { s: 'sand', x: 4.6, z: -6.4, r: .7 }], posts: [[3, -8.6, .5, .5, 'rock']] },
    { name: 'High Noon', par: 4, tee: [0, 9.2], cup: [0, -9], green: [[-2.4, 10.8], [2.4, 10.8], [4.4, 3], [2, -2], [3.2, -10.6], [-3.2, -10.6], [-2, -2], [-4.4, 3]], smooth: 2, posts: [[0, 4.4, .6, .5, 'rock'], [-1.2, -5.6, .5, .5, 'rock'], [1.4, -6.8, .5, .5, 'rock']], terrain: [{ t: 'ridge', x1: -3, z1: -3.4, x2: 3, z2: -3.4, r: 1.3, h: .36 }, { t: 'bump', x: 0, z: -9, r: 1.6, h: -.12 }], zones: [{ s: 'sand', x: 2.6, z: 1.6, r: .9 }, { s: 'sand', x: -2.6, z: 1.6, r: .9 }] }
  ];
  const islandB = [
    { name: 'Driftwood', par: 2, tee: [0, 6.8], cup: [-.8, -6.6], green: oval(2.6, 8.4, .6), posts: [[.9, .6, .45, .5, 'trunk']], zones: [{ s: 'sand', x: -1.6, z: -2.6, r: .8 }] },
    { name: 'Blue Hole', par: 3, tee: [0, 7.2], cup: [0, -7], green: oval(4.2, 8.8, .5), zones: [{ s: 'water', x: 0, z: 0, r: 1.8 }], terrain: [{ t: 'bump', x: 0, z: 0, r: 3.6, h: -.2 }] },
    { name: 'Palm Alley', par: 3, tee: [0, 7.4], cup: [.4, -7.2], green: oval(3, 9, .5), posts: [[-1, 4, .4, .5, 'trunk'], [1, 1.4, .4, .5, 'trunk'], [-1, -1.2, .4, .5, 'trunk'], [1, -3.8, .4, .5, 'trunk']], zones: [{ s: 'sand', x: -1.8, z: -6, r: .8 }] },
    { name: 'The Atoll', par: 3, tee: [0, 6.6], cup: [0, -6.4], green: oval(5, 8.2, .8), zones: [{ s: 'water', x: 0, z: 0, r: 2.6 }, { s: 'sand', x: -4.2, z: 0, r: .9 }], terrain: [{ t: 'bump', x: 4, z: 0, r: 1.6, h: .2 }] },
    { name: 'Lava Rock', par: 3, tee: [-.8, 7.2], cup: [.8, -7], green: oval(3.6, 8.8, .5), posts: [[.6, 2.6, .55, .5, 'rock'], [-1.2, -1.4, .6, .5, 'rock']], terrain: [{ t: 'bump', x: 1.6, z: -3.6, r: 1.6, h: .24 }, { t: 'bump', x: -1.8, z: 3.6, r: 1.4, h: .2 }] },
    { name: 'Shipwreck Shoal', par: 3, tee: [0, 7.4], cup: [0, -7.2], green: oval(3.6, 9, .5), zones: [{ s: 'sand', poly: R(-4.4, 1.4, 4.4, 3) }, { s: 'water', x: -1.9, z: -2.4, r: 1.2 }, { s: 'water', x: 1.9, z: -2.4, r: 1.2 }, { s: 'sand', x: 0, z: -5, r: .7 }] },
    { name: 'Waterfall', par: 3, tee: [0, 8], cup: [-.8, -8], green: oval(3.2, 9.8, .5), terrain: [{ t: 'tier', x: 0, z: 2.6, nx: 0, nz: 1, w: 1.4, h: .7 }], zones: [{ s: 'water', x: 1.6, z: -3.2, r: 1.2 }, { s: 'sand', x: -2, z: -5, r: .8 }] },
    { name: 'Twin Coves', par: 4, tee: [0, 9.2], cup: [0, -9], green: oval(4.4, 10.8, .6), zones: [{ s: 'water', poly: [[-5.2, 6], [-.4, 5.2], [.6, 3.4], [-.4, 1.6], [-5.2, .8]] }, { s: 'water', poly: [[5.2, -.8], [.4, -1.6], [-.6, -3.4], [.4, -5.2], [5.2, -6]] }, { s: 'sand', x: -2.6, z: -8, r: .8 }] },
    { name: 'Paradise Found', par: 4, tee: [0, 9.2], cup: [-6.6, -7.4], green: [[-2.2, 10.8], [2.2, 10.8], [2.6, 0], [1.4, -5.4], [-1.6, -9.6], [-8.4, -9.6], [-8.4, -5.4], [-3.4, -5.2], [-2.4, 0]], zones: [{ s: 'water', x: 1.2, z: 4.6, r: .9 }, { s: 'water', x: -1.4, z: -.6, r: .9 }, { s: 'sand', x: -4.4, z: -8.6, r: .8 }], terrain: [{ t: 'tier', x: -4.4, z: -7.4, nx: -1, nz: 0, w: 1.4, h: .45 }], posts: [[.4, -4.6, .45, .5, 'trunk']] }
  ];
  const out = [];
  const add = (world, list, base, from = 0) => list.forEach((h, i) => out.push(Object.assign({ id: world + '-' + (from + i + 1), world, n: from + i + 1 }, base, h)));
  add('club', club, { edge: 'wall' }); add('dino', dino, { edge: 'wall' });
  add('pines', pines, { edge: 'rough', smooth: 3, trees: 24 }); add('park', park, { edge: 'rough', smooth: 3, trees: 20, drag: 1.25 });
  add('house', house, { edge: 'wall' }); add('pirate', pirate, { edge: 'wall' }); add('space', space, { edge: 'wall', grav: .35, drag: .85 });
  add('links', links, { edge: 'rough', smooth: 3, trees: 12, drag: .88 }); add('canyon', canyon, { edge: 'rough', smooth: 3, trees: 16 }); add('island', island, { edge: 'rough', smooth: 3, trees: 22, drag: 1.12 });
  add('club', clubB, { edge: 'wall' }, 9); add('dino', dinoB, { edge: 'wall' }, 9);
  add('pines', pinesB, { edge: 'rough', smooth: 3, trees: 24 }, 9); add('park', parkB, { edge: 'rough', smooth: 3, trees: 20, drag: 1.25 }, 9);
  add('house', houseB, { edge: 'wall' }, 9); add('pirate', pirateB, { edge: 'wall' }, 9); add('space', spaceB, { edge: 'wall', grav: .35, drag: .85 }, 9);
  add('links', linksB, { edge: 'rough', smooth: 3, trees: 12, drag: .88 }, 9); add('canyon', canyonB, { edge: 'rough', smooth: 3, trees: 16 }, 9); add('island', islandB, { edge: 'rough', smooth: 3, trees: 22, drag: 1.12 }, 9);
  /* trick shots stay last: the game finds the next trick by its place in this list */
  add('trick', trick, { edge: 'wall', par: 1 });
  return out;
})();
/* Did a trick putt do what was asked? c = how many of each thing happened on the putt: {wall, bonk, air, tunnel}. */
function needMet(need, c) { if (!need) return true; return !(need.wall > (c.wall || 0) || need.bonk > (c.bonk || 0) || need.air > (c.air || 0) || need.tunnel > (c.tunnel || 0) || need.nowall && c.wall); }
if (typeof module !== 'undefined') module.exports = { HOLES, WORLDS, needMet };
