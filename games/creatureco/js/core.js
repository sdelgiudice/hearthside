'use strict';
/* ============ Creature Co: shared namespace ============
   Every game file is a classic <script> that adds to the one global CC object.
   Files load in the order listed in index.html. */
const CC = window.CC = {};

CC.$ = id => document.getElementById(id);
CC.N = 64;                    // map size in tiles (tile x,z covers world [x,x+1] × [z,z+1])
CC.STEP = 0.5;                // world height of one terrain level
CC.BASE = 2;                  // starting ground level; the map border is locked here
CC.MINL = -3; CC.MAXL = 18;   // lowest / highest terrain level
CC.WATER_LEVEL = 1.6;         // water surface, in levels: corners at level 1 or below are under water
CC.WATER_Y = CC.WATER_LEVEL * CC.STEP;

/* Ground types. Index order is saved in park files, so only ever add to the end. */
CC.TYPES = [
  { id: 'grass',   name: 'Grass',        c: '#5c9a35' },
  { id: 'savanna', name: 'Savanna',      c: '#c4a64c' },
  { id: 'sand',    name: 'Sand',         c: '#e2cc8e' },
  { id: 'dirt',    name: 'Dirt',         c: '#8b6640' },
  { id: 'rock',    name: 'Rock',         c: '#8e8b85' },
  { id: 'snow',    name: 'Snow',         c: '#eef3f7' },
  { id: 'mud',     name: 'Swamp mud',    c: '#5a4a30' },
  { id: 'ash',     name: 'Volcanic ash', c: '#3b3230' },
];
CC.T = {}; CC.TYPES.forEach((t, i) => CC.T[t.id] = i);

/* Biome stamps: one tap lays a natural mix of ground types. */
CC.BIOMES = [
  { id: 'savanna',  name: 'Savanna',   mix: [['savanna', .6], ['dirt', .25], ['sand', .15]] },
  { id: 'meadow',   name: 'Meadow',    mix: [['grass', .8], ['dirt', .2]] },
  { id: 'desert',   name: 'Desert',    mix: [['sand', .75], ['rock', .15], ['dirt', .1]] },
  { id: 'tundra',   name: 'Tundra',    mix: [['snow', .7], ['rock', .3]] },
  { id: 'swamp',    name: 'Swamp',     mix: [['mud', .55], ['grass', .45]] },
  { id: 'volcanic', name: 'Volcanic',  mix: [['ash', .65], ['rock', .35]] },
  { id: 'alpine',   name: 'Mountain',  mix: [['rock', .6], ['grass', .25], ['snow', .15]] },
];

/* Prices (per tile or per terrain corner). */
CC.COST = { paint: 3, land: 8 };
CC.START_MONEY = { freeform: 50000, sandbox: Infinity };

/* ---------- helpers ---------- */
CC.rng = seed => () => {   // small seeded random generator (mulberry32)
  seed |= 0; seed = seed + 0x6D2B79F5 | 0;
  let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};
CC.hash = (x, z, s = 0) => { let h = (x * 374761393 + z * 668265263 + s * 2147483647) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
CC.clamp = (v, a, b) => v < a ? a : v > b ? b : v;
CC.lerp = (a, b, t) => a + (b - a) * t;
CC.fmtMoney = v => v === Infinity ? '∞' : (v < 0 ? '-$' : '$') + Math.abs(Math.round(v)).toLocaleString();
CC.uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
CC.b64 = {
  enc(u8) { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); return btoa(s); },
  dec(str) { const b = atob(str), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; },
};
CC.shade = (hex, f) => {   // lighten (f>0) or darken (f<0) a #rrggbb color
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = n >> 8 & 255, b = n & 255;
  const m = f > 0 ? v => v + (255 - v) * f : v => v * (1 + f);
  return `rgb(${m(r) | 0},${m(g) | 0},${m(b) | 0})`;
};
CC.touch = matchMedia('(pointer:coarse)').matches;

/* How many guests may be in the park at once (phones get fewer for speed). */
CC.quality = { guests: CC.touch ? 70 : 130 };

/* Game state shared by all files. */
CC.state = {
  park: null,        // the open park (see save.js for its fields)
  playing: false,    // a park is open and the title screen is gone
  paused: false,
  speed: 1,          // 1, 2 or 3
};
