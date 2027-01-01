'use strict';
/* ============ Nibble Nook · visitors ============
   Who is visiting today, the ferry, their routines, requests and friendships. Exposes window.NNVisitors.

   The cast lives in visitordata.js (window.NN_VISITORS.roster); adding a visitor is one row there. This file is the engine:
     1  the calendar   who is on the island, from the shared real clock (the same answer for the whole family; seeded, never Math.random)
     2  the body       a chunky low-poly animal from the row's `look`, one merged mesh plus a name tag
     3  the routine    where they are and what they are doing, walking the island's own paths, moved only when nobody can see
     4  talk           greeting, their request, their gifts, their wares, their story; friendship in save.vis
     5  the board      the arrivals board at the Ferry Dock, the map mark, the notebook line
   Room to grow: a new kind of schedule is one entry in WHEN (NNVisitors.whenKind), a new kind of request one entry in ASK
   (NNVisitors.askKind), a new animal one row in ANIMALS, a new activity one row in ACTS.
   No island coordinates live here: every position comes from NNWorld.place / SPOTS / FERRY and NNBuildings.POINTS.
   Per frame: only the one or two visitors on the island, and only the ones near you are animated at all. */
(function () {
  const W = window.NNWorld, T = window.THREE, PI = Math.PI;
  let X = null, G = null;

  /* ---------------- numbers to tune ---------------- */
  const DAY = 86400000;
  const DAY_SHIFT_H = 6;        // a visitor's day turns over at 06:00 UTC (the small hours in the Americas, breakfast in Europe), so nobody changes over in the middle of an evening's play
  const EPOCH = 20800;          // the real day the rota starts from (13 Dec 2026); nobody visited before it
  const GAP_MIN = 14, GAP_MAX = 30;   // a regular never returns within GAP_MIN days, and is overdue after GAP_MAX (a row's when.every overrides both)
  const LATE = 21;              // days past GAP_MAX at which a regular simply comes next
  const REST = .25;             // chance that a free day has no regular at all
  const YIELD = true;           // no regular arrives on a day a holiday, season or weekend visitor is here: "usually one, sometimes none"
  const RANK = { holiday: 0, season: 1, weekend: 2, event: 3 };   // which special wins the one special place: the rarer occasion
  const EV_ODDS = { festival: .45, derby: .45, run: .5, meteor: .5, goldenhour: .45 };   // how many of an event's turns its visitor comes for (a row's when.odds overrides). Whole-day specials outrank them, so in practice: the day-long ones about once a real week, the hour-long ones two or three times a week
  const SEASON_SPELLS = 2, SEASON_STAY = 4;   // a season guest comes for two spells in their real season, this many days each (a row's `stay` overrides)
  const ARRIVE_MS = 50 * 60000, LEAVE_MS = 40 * 60000;   // time spent by the dock and the inn after stepping off, and at the dock before leaving
  const SLOT_MS = 25 * 60000;   // how long a visitor stays at one haunt
  const WALK = 1.45, WALK_MAX = 85;   // strolling speed; the longest walk they will make in plain view (further: they wait until you look away)
  const TALK_R = 2.7, NEAR = 26, FAR_IN = 74, FAR_OUT = 80, PIER_BACK = 9.6, BIG_CLEAR = 13;
  const THANKS = [150, 50];     // shells for a request once their first gift is yours: base, and more per friendship level
  const PHOTO_R = 9;

  const dbg = { now: null, quiet: false };
  const now = () => dbg.now != null ? dbg.now : Date.now();
  const SHIFT = DAY_SHIFT_H * 3600000, vdOf = ms => Math.floor((ms - SHIFT) / DAY), vdStart = d => d * DAY + SHIFT;
  const fold = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h | 0; };
  function h32(n) { n = (n ^ 61) ^ (n >>> 16); n = Math.imul(n, 9); n ^= n >>> 4; n = Math.imul(n, 0x27d4eb2d); n ^= n >>> 15; return (n >>> 0) / 4294967296; }   // the game's own hash32 (used directly before the game has handed it over)
  const rnd = label => (X && X.hash32 ? X.hash32 : h32)(fold(String(label)));
  const soft = (f, d) => { try { const r = f(); return r == null ? d : r; } catch (e) { console.error(e); return d; } };
  const esc = s => X && X.esc ? X.esc(String(s)) : String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const welcomed = () => !!(X && (!X.welcomed || X.welcomed()));

  /* ================= 1. the cast and the calendar ================= */
  const KINDS = ['regular', 'event', 'holiday', 'season', 'weekend'];
  let castMemo = null;
  function cast() {
    const src = window.NN_VISITORS && Array.isArray(NN_VISITORS.roster) ? NN_VISITORS.roster : [];
    if (castMemo && castMemo.src === src && castMemo.n === src.length) return castMemo;
    const list = [], by = {};
    for (const v of src) { if (!v || typeof v.id !== 'string' || !v.name || by[v.id] || !v.when || typeof v.when !== 'object') continue;   // an unfinished row is simply not on the rota yet
      if (!WHEN[v.kind] && v.kind !== 'regular') continue; list.push(v); by[v.id] = v; }
    return (castMemo = { src, n: src.length, list, by, st: list.map(v => v.id + (v.stay || '')).join(), regs: list.filter(v => v.kind === 'regular'), specials: list.filter(v => v.kind !== 'regular') });
  }
  const arr = a => Array.isArray(a) ? a : typeof a === 'string' && a ? [a] : [];   // a row may give one thing where a list is expected
  const stayOf = v => Math.max(1, Math.min(3, Math.round(+v.stay) || 1));
  const gapMin = v => Math.max(GAP_MIN, +(arr(v.when.every)[0]) || 0), gapMax = v => Math.max(gapMin(v) + 2, +(arr(v.when.every)[1]) || GAP_MAX);

  /* ---- the island clock at any moment (the same sums as clock() in game.js, which only tells the time now) ---- */
  function clockAt(ms) {
    const D = X.DAY_MS, day = Math.floor(ms / D), hour = (ms % D) / D * 24, season = Math.floor(day / 7) % 4, part = X.partOf(hour), pi = X.PARTS.indexOf(part);
    const base = X.pick(X.WX_TABLE[season], X.hash32(day * 7 + 3)), weather = X.hash32(day * 13 + pi * 101) < .35 ? X.pick(X.WX_TABLE[season], X.hash32(day * 31 + pi)) : base;
    return { ms, day, hour, season, part, weather, dayOfSeason: day % 7 + 1 };
  }
  /* island events, one entry each: is it on at this island clock? `shift` (in island days) keeps an evening or a night that
     crosses island midnight as one turn of the event */
  const EVENTS = {
    festival: { on: (c, ev) => !!ev.festival }, derby: { on: (c, ev) => !!ev.derby }, run: { on: (c, ev) => !!ev.run },
    meteor: { on: (c, ev) => !!ev.meteor, shift: .25 }, goldenhour: { on: c => c.part === 'evening' && c.weather === 'sunny', shift: .25 }
  };
  const evMemo = new Map();
  function evHour(h) {   // what is on during island hour h (hours since the start of time), remembered
    let r = evMemo.get(h); if (r) return r; if (evMemo.size > 4000) evMemo.clear();
    const c = clockAt((h + .5) * X.DAY_MS / 24), ev = soft(() => window.NNTown && NNTown.events ? NNTown.events(c) : {}, {}); r = {};
    for (const k in EVENTS) if (soft(() => EVENTS[k].on(c, ev), false)) r[k] = 1;
    evMemo.set(h, r); return r;
  }
  function evOn(v, h) { const k = v.when.event, E = EVENTS[k]; if (!E || !X || !X.DAY_MS || !evHour(h)[k]) return false;
    const odds = v.when.odds != null ? +v.when.odds : EV_ODDS[k] == null ? 1 : EV_ODDS[k]; if (odds >= 1) return true;
    return rnd('ev:' + v.id + ':' + Math.floor(h / 24 - (E.shift || 0))) < odds; }

  /* ---- real dates ---- */
  const utcDay = (y, m, d) => Math.floor(Date.UTC(y, m - 1, d) / DAY);
  function easter(y) { const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30,
    i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451); return utcDay(y, Math.floor((h + l - 7 * m + 114) / 31), ((h + l - 7 * m + 114) % 31) + 1); }
  /* a holiday's day in a year. date: { m, d } fixed · { m, nth, dow } the nth weekday of a month (dow 0 = Sunday; nth -1 = the last) · { easter: 1, plus }
     · { rule: 'easter' | 'thanksgiving' | 'mothers' | 'fathers' } · { years: { 2027: { m, d } } } */
  function holidayDay(date, y) {
    if (!date) return null; if (typeof date === 'string') date = { rule: date };
    if (date.years && date.years[y]) return holidayDay(date.years[y], y);                       // a table of real dates, year by year
    if (date.rule) { const R = { easter: { easter: 1 }, thanksgiving: { m: 11, nth: 4, dow: 4 }, mothers: { m: 5, nth: 2, dow: 0 }, fathers: { m: 6, nth: 3, dow: 0 } }[String(date.rule).toLowerCase().replace(/[^a-z]/g, '').replace(/day$/, '')]; return R ? holidayDay(R, y) + (date.plus | 0) : null; }
    if (date.easter) return easter(y) + (date.plus | 0);
    if (date.nth != null && date.dow != null) { if (date.nth < 0) { const last = utcDay(y, date.m + 1, 1) - 1, wd = (last + 4) % 7; return last - ((wd - date.dow + 7) % 7) + (date.nth + 1) * 7; }
      const first = utcDay(y, date.m, 1), wd = (first + 4) % 7; return first + ((date.dow - wd + 7) % 7) + (date.nth - 1) * 7; }
    return date.m && date.d ? utcDay(y, date.m, date.d) : null;
  }
  const yearOf = d => new Date(d * DAY).getUTCFullYear();
  const SEASON_M = [3, 6, 9, 12];   // real seasons by month: spring from March, summer from June, autumn from September, winter from December

  /* ---- kinds of schedule: at(v, ms) -> { from, to } in ms when the visitor is on the island at that moment, else null.
     `long` marks the ones that stay whole days (a regular makes way for them). ---- */
  const WHEN = {
    holiday: { long: true, at(v, ms) { const d = vdOf(ms), w = v.when, y = yearOf(d);
      for (const yy of [y - 1, y, y + 1]) { const H = holidayDay(w.date, yy); if (H == null) continue; const a = H - (w.before | 0), b = H + (w.after | 0); if (d >= a && d <= b) return { from: vdStart(a), to: vdStart(b + 1), near: Math.abs(d - H) }; } return null; } },
    weekend: { long: true, at(v, ms) { const d = vdOf(ms), wd = (d + 4) % 7; return wd === 6 ? { from: vdStart(d), to: vdStart(d + 2) } : wd === 0 ? { from: vdStart(d - 1), to: vdStart(d + 1) } : null; } },
    season: { long: true, at(v, ms) { const d = vdOf(ms), s = (v.when.realSeason | 0) & 3, y = yearOf(d), n = Math.max(1, Math.min(10, Math.round(+v.stay) || SEASON_STAY)), half = Math.floor(90 / SEASON_SPELLS);
      for (const yy of [y - 1, y]) { const s0 = utcDay(yy, SEASON_M[s], 1); if (d < s0 || d > s0 + 92) continue;
        for (let k = 0; k < SEASON_SPELLS; k++) { const a = s0 + k * half + Math.floor(rnd('sea:' + v.id + ':' + yy + ':' + k) * (half - n)); if (d >= a && d < a + n) return { from: vdStart(a), to: vdStart(a + n) }; } } return null; } },
    event: { at(v, ms) { if (!X || !X.DAY_MS) return null; const HR = X.DAY_MS / 24, h = Math.floor(ms / HR); if (!evOn(v, h)) return null;
      let a = h, b = h; while (h - a < 30 && evOn(v, a - 1)) a--; while (b - h < 30 && evOn(v, b + 1)) b++; return { from: a * HR, to: (b + 1) * HR }; },
      next(v, ms) { if (!X || !X.DAY_MS) return null; const HR = X.DAY_MS / 24, h = Math.floor(ms / HR); for (let k = 1; k < 620; k++) if (evOn(v, h + k) && !evOn(v, h + k - 1)) return (h + k) * HR; return null; } }
  };
  const specialAt = (v, ms) => soft(() => WHEN[v.kind] ? WHEN[v.kind].at(v, ms) : null, null);
  const longMemo = {};
  function longDay(d) { const C = cast(), k = C.st + d; if (longMemo.k !== C.st) { for (const q in longMemo) delete longMemo[q]; longMemo.k = C.st; }   // is a whole-day special here on real day d?
    if (longMemo[k] == null) longMemo[k] = C.specials.some(v => WHEN[v.kind] && WHEN[v.kind].long && specialAt(v, vdStart(d) + DAY / 2)) ? 1 : 0; return !!longMemo[k]; }

  /* ---- the regulars' rota: played forward one day at a time from EPOCH, so no two answers can ever disagree.
     Each day nobody is staying over: if a whole-day special is in, no regular comes (YIELD); else whoever is overdue comes;
     else perhaps nobody (REST); else one of those who have been away at least GAP_MIN days, the longest away the likeliest. ---- */
  let rotaMemo = null;
  function rota(upto) {
    const C = cast(); if (!rotaMemo || rotaMemo.st !== C.st) rotaMemo = { st: C.st, occ: [], last: {}, cur: '', until: 0, rested: false };
    const M = rotaMemo;
    for (let d = EPOCH + M.occ.length; d <= upto; d++) {
      if (!(M.cur && d < M.until)) { M.cur = '';
        const away = v => M.last[v.id] == null ? 1e6 : d - M.last[v.id], el = C.regs.filter(v => away(v) >= gapMin(v));
        const late = el.filter(v => M.last[v.id] != null && away(v) >= gapMax(v) + LATE).sort((a, b) => (away(b) - gapMax(b)) - (away(a) - gapMax(a)));   // kept waiting far too long: next in, no dice
        const busy = YIELD && longDay(d), rest = busy || (!late.length && !M.rested && rnd('rest:' + d) < REST);
        let pick = rest ? null : late[0] || null;
        if (!pick && !rest && el.length) { let tot = 0; const ws = el.map(v => { const k = M.last[v.id] == null ? 40 : 1 + Math.min(40, away(v) - gapMin(v)), w = k * k; tot += w; return w; });   // the longer away, the likelier by far; somebody who has never been comes soon
          let r = rnd('pick:' + d) * tot; pick = el[el.length - 1]; for (let i = 0; i < el.length; i++) { if ((r -= ws[i]) < 0) { pick = el[i]; break; } } }
        if (pick) { let n = stayOf(pick); if (YIELD) for (let k = 1; k < n; k++) if (longDay(d + k)) { n = k; break; }   // a stay ends before a whole-day special comes in
          M.cur = pick.id; M.until = d + n; M.last[pick.id] = M.until - 1; M.rested = false; } else if (!busy) M.rested = true; }
      M.occ.push(M.cur);
    }
    return M.occ;
  }
  function regularAt(ms) { const d = vdOf(ms); if (d < EPOCH) return null; const occ = rota(d + 1), id = occ[d - EPOCH], v = id && cast().by[id]; if (!v) return null;
    let a = d; while (a > EPOCH && occ[a - 1 - EPOCH] === id) a--; let b = d; rota(d + 4); while (rotaMemo.occ[b + 1 - EPOCH] === id) b++;
    return { id, v, kind: 'regular', from: vdStart(a), to: vdStart(b + 1), key: a }; }

  /* who is on the island at a moment: at most one regular and one special. Clashes between specials go to the rarer
     occasion (holiday, then season, then weekend, then island event); between two holidays to the one whose own day is
     nearer; then to the earlier row. */
  function at(ms) {
    const C = cast(), out = [], r = regularAt(ms); if (r) out.push(r);
    let best = null; for (const v of C.specials) { const w = specialAt(v, ms); if (!w) continue; const rk = (RANK[v.kind] == null ? 9 : RANK[v.kind]) + Math.min(.9, (w.near || 0) / 100); if (!best || rk < best.rk) best = { id: v.id, v, kind: v.kind, from: w.from, to: w.to, key: vdOf(ms), rk }; }   // two holidays at once: the one whose day is nearer
    if (best) out.push(best); return out;
  }
  let todayMemo = null;
  function today() { if (!welcomed()) return []; const t = Math.floor(now() / 15000), st = cast().st; if (!todayMemo || todayMemo.t !== t || todayMemo.st !== st) todayMemo = { t, st, list: soft(() => at(now()), []) }; return todayMemo.list; }
  const isHere = id => today().some(o => o.id === id);
  /* the coming arrivals, soonest first: [{ id, v, kind, at (ms), days }] */
  function next(n, from) {
    const C = cast(), t0 = from == null ? now() : from, d0 = vdOf(t0), out = [], here = new Set(at(t0).map(o => o.id));
    if (d0 + 1 >= EPOCH) { const occ = rota(d0 + 46); for (let d = Math.max(d0 + 1, EPOCH); d <= d0 + 45; d++) { const id = occ[d - EPOCH]; if (id && occ[d - 1 - EPOCH] !== id && C.by[id]) out.push({ id, v: C.by[id], kind: 'regular', at: vdStart(d) }); } }
    for (const v of C.specials) { const K = WHEN[v.kind]; if (!K) continue; let a = null;
      if (K.next) a = soft(() => K.next(v, t0), null); else for (let d = d0 + 1; d <= d0 + 45; d++) if (specialAt(v, vdStart(d) + DAY / 2) && !specialAt(v, vdStart(d - 1) + DAY / 2)) { a = vdStart(d); break; }
      if (a != null && !here.has(v.id)) out.push({ id: v.id, v, kind: v.kind, at: a }); }
    out.sort((a, b) => a.at - b.at); for (const o of out) o.days = vdOf(o.at) - d0; return n ? out.slice(0, n) : out;
  }

  /* ================= 2. a body ================= */
  /* What makes each animal: ears (round point long tuft tiny big droop), tail (bushy curl flat stub thin cat fan long),
     beak (cone, with r / l / flat / tilt; pouch = a pelican's), and extras: antlers, horns, shell, spikes, mask, rings (a striped
     tail), wings, crest, snout, tusks, wool, whisk, teeth, feelers, disc (an owl's face), and the body's proportions. The first
     row whose pattern is found in the row's `animal` is used; an animal nobody has drawn yet gets the last row. */
  const ANIMALS = [
    [/pelican/, { beak: { r: .13, l: .62, flat: .6, pouch: 1 }, wings: 1, tail: 'fan', feet: '#f0a040', bl: .42 }],
    [/heron|crane|stork|egret|ibis|flamingo|spoonbill|curlew|sandpiper|avocet/, { beak: { r: .06, l: .62 }, wings: 1, tail: 'fan', feet: '#d8a040', br: .36, hy: 1.95, neck: 1, crest: 1 }],
    [/duck|goose|swan|mallard|teal|gander/, { beak: { r: .13, l: .3, flat: .5 }, wings: 1, tail: 'fan', feet: '#f0a040' }],
    [/owl/, { beak: { r: .07, l: .2, tilt: .7, dy: -.06 }, disc: 1, wings: 1, ears: 'tuft', tail: 'fan', feet: '#e8b040', er: .085, br: .5, hr: .46 }],
    [/puffin|penguin|auk/, { beak: { r: .13, l: .3, flat: 1.5 }, wings: 1, tail: 'stub', feet: '#f08040', br: .48, bl: .44 }],
    [/gull|tern|albatross|petrel|cormorant|gannet/, { beak: { r: .1, l: .44, flat: .7 }, wings: 1, tail: 'fan', feet: '#f0a040', bl: .4 }],
    [/parrot|macaw|cockatoo|toucan|parakeet|cockatiel/, { beak: { r: .14, l: .34, tilt: .9, dy: -.05 }, wings: 1, tail: 'long', crest: 1 }],
    [/turkey|rooster|hen|chicken|peacock|pheasant|grouse|quail|partridge/, { beak: { r: .08, l: .22 }, wings: 1, tail: 'peacock', crest: 1, wattle: 1, feet: '#e8b040', br: .5 }],
    [/crow|raven|magpie|jay|rook|jackdaw|blackbird|starling/, { beak: { r: .09, l: .36 }, wings: 1, tail: 'fan', feet: '#4a4a52' }],
    [/robin|sparrow|wren|finch|bluebird|swallow|kingfisher|tit|lark|thrush|hummingbird|warbler|canary|dove|pigeon|woodpecker|bird/, { beak: { r: .06, l: .22 }, wings: 1, tail: 'fan', feet: '#d8a060', br: .4, hr: .4, hy: 1.5, bh: .74, s: .92 }],
    [/rabbit|hare|bunny|jackalope/, { ears: 'long', tail: 'stub', teeth: 1 }],
    [/red panda/, { ears: 'round', tail: 'bushy', rings: 1, mask: 1, patch: 1 }],
    [/panda/, { ears: 'round', tail: 'stub', patch: 1, darkEars: 1, br: .52 }],
    [/arctic fox|fennec|fox|coyote|jackal/, { ears: 'point', tail: 'bushy', long: 1 }],
    [/wolf|husky|malamute/, { ears: 'point', tail: 'bushy', long: 1, br: .48 }],
    [/dog|hound|spaniel|terrier|collie|corgi|retriever|puppy|beagle|poodle/, { ears: 'droop', tail: 'cat', long: 1 }],
    [/lynx|bobcat/, { ears: 'point', tail: 'stub', whisk: 1, earTuft: 1 }],
    [/cat|kitten|ocelot|puma|leopard|tiger|lion|cheetah|panther/, { ears: 'point', tail: 'cat', whisk: 1 }],
    [/mouse|rat|dormouse|gerbil/, { ears: 'big', tail: 'thin', whisk: 1, br: .38, hr: .4, bh: .72, hy: 1.44, bl: .36, s: .9 }],
    [/squirrel|chipmunk/, { ears: 'tuft', tail: 'curl', teeth: 1, br: .4, bh: .76, hy: 1.52 }],
    [/beaver|muskrat|platypus/, { ears: 'round', tail: 'flat', teeth: 1, br: .5 }],
    [/otter|weasel|stoat|ferret|mink|marten|mongoose|meerkat|ermine/, { ears: 'tiny', tail: 'cat', long: 1, whisk: 1, br: .4, bl: .62 }],
    [/badger/, { ears: 'round', tail: 'stub', long: 1, stripe: 1, br: .5 }],
    [/raccoon|racoon|tanuki/, { ears: 'point', tail: 'bushy', rings: 1, patch: 1 }],
    [/skunk/, { ears: 'tiny', tail: 'bushy', stripe: 1 }],
    [/hedgehog|porcupine|echidna/, { ears: 'tiny', spikes: 1, long: 1, hr: .44, s: .95 }],
    [/koala/, { ears: 'big', tail: 'none', bignose: 1 }],
    [/bear|grizzly/, { ears: 'round', tail: 'stub', br: .54, hr: .46, s: 1.08 }],
    [/moose|elk|reindeer|caribou|stag|deer|fawn|doe|antelope|gazelle/, { ears: 'droop', tail: 'stub', long: 1, antlers: 1 }],
    [/ram|bighorn|mouflon/, { ears: 'droop', tail: 'stub', horns: 'curl', long: 1, wool: 1 }],
    [/sheep|lamb|ewe/, { ears: 'droop', tail: 'stub', wool: 1, long: 1 }],
    [/goat|ibex|chamois/, { ears: 'droop', tail: 'stub', horns: 'back', long: 1, beard: 1 }],
    [/cow|bull|ox|yak|bison|buffalo|calf/, { ears: 'droop', tail: 'thin', horns: 'side', snout: 1, br: .54 }],
    [/boar|warthog/, { ears: 'point', tail: 'thin', snout: 1, tusks: 1 }],
    [/pig|piglet|hog/, { ears: 'point', tail: 'curlthin', snout: 1 }],
    [/donkey|mule|horse|pony|zebra|llama|alpaca|camel|giraffe/, { ears: 'long', tail: 'cat', long: 1, crest: 1, hy: 1.86, neck: 1 }],
    [/turtle|tortoise|terrapin/, { ears: 'none', tail: 'stub', shell: 1, beak: { r: .12, l: .16, flat: .8 }, noCheek: 1 }],
    [/snail|armadillo|pangolin|crab|hermit/, { ears: 'none', tail: 'stub', shell: 1, feelers: 1 }],
    [/frog|toad|treefrog/, { ears: 'none', tail: 'none', frog: 1, hw: 1.2, hh: .85 }],
    [/newt|salamander|lizard|gecko|chameleon|iguana|crocodile|alligator|dragon|axolotl/, { ears: 'none', tail: 'long', frog: 1, crest: 1, hw: 1.1, hh: .9 }],
    [/walrus/, { ears: 'none', tail: 'flat', whisk: 1, tusks: 1, br: .56, bl: .4 }],
    [/seal|sea lion|manatee/, { ears: 'none', tail: 'flat', whisk: 1, br: .5, bl: .4 }],
    [/mole|shrew|vole|lemming/, { ears: 'tiny', tail: 'stub', long: 1, pinknose: 1, s: .9 }],
    [/bat/, { ears: 'big', tail: 'none', wings: 1, s: .92 }],
    [/kangaroo|wallaby/, { ears: 'long', tail: 'thick', long: 1 }],
    [/capybara|guinea|hamster|wombat|marmot|groundhog|pika|chinchilla/, { ears: 'tiny', tail: 'none', teeth: 1, br: .52, hw: 1.08 }],
    [/lemur|monkey|ape|sloth|possum|opossum/, { ears: 'round', tail: 'long', rings: 1 }],
    [/elephant|tapir|anteater|aardvark/, { ears: 'big', tail: 'thin', trunk: 1, br: .54 }],
    [/bee|moth|butterfly|firefly|ladybird|ladybug|beetle|cricket|dragonfly|ant|bug/, { ears: 'none', tail: 'none', feelers: 1, wings: 1, s: .9 }],
    [/./, { ears: 'round', tail: 'stub' }]
  ];
  const Cc = {}, Col = h => Cc[h] || (Cc[h] = new T.Color(h));
  const mix = (a, b, k) => '#' + Col(a).clone().lerp(Col(b), k).getHexString();
  let MAT = null, ROD = null;
  function critter(v) {
    const L = v.look || {}, animal = String(v.animal || '').toLowerCase(), o = Object.assign({}, (ANIMALS.find(r => r[0].test(animal)) || ANIMALS[ANIMALS.length - 1])[1], L.shape || {});
    if (/antler/.test(String(L.hat || '').toLowerCase())) o.antlers = 1;
    const fur = L.body || '#c8a070', pale = L.belly || '#f6ead0', acc = L.accent || '#e8604c', dk = '#2a1a14', dark = mix(fur, '#20140e', .55);
    const Bx = (w, h, d) => new T.BoxGeometry(w, h, d), Cy = (a, b, h, n = 10) => new T.CylinderGeometry(a, b, h, n, 1), Co = (r, h, n = 8) => new T.ConeGeometry(r, h, n), Sp = (r, a = 10, b = 7) => new T.SphereGeometry(r, a, b),
      Dome = (r, a = 12, b = 6) => new T.SphereGeometry(r, a, b, 0, PI * 2, 0, PI / 2), To = (r, t, n = 12) => new T.TorusGeometry(r, t, 5, n), Cap = (r, l) => new T.CapsuleGeometry(r, l, 4, 8);
    const ps = [], add = (geo, col, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => ps.push({ geo, m: W.M4(x, y, z, ry, sx, sy, sz, rx, rz), c: Col(col) });
    const br = o.br || .44, bh = o.bh || .82, hr = o.hr || .42, hy = o.hy || 1.7, bl = o.bl == null ? .5 : o.bl, hw = o.hw || 1, hh = o.hh || 1;
    /* body, belly, head, feet, arms, face */
    add(new T.CapsuleGeometry(br, bl, 5, 12), fur, 0, bh, 0); add(Sp(br * .86, 12, 9), pale, 0, bh - .04, br * .36, 1, 1.2, .7);
    if (o.neck) add(Cy(hr * .5, br * .62, hy - bh - .3, 10), fur, 0, (hy + bh) / 2 + .1, 0);
    add(Sp(hr, 14, 11), fur, 0, hy, 0, hw, hh, 1);
    for (const s of [-1, 1]) { add(Sp(.13, 7, 5), o.feet || (o.wings ? acc : fur), s * .2, .07, .1, 1.2, .5, 1.6);
      if (!o.wings) add(Cap(.08, .28), fur, s * (br + .05), bh + .2, .08, 1, 1, 1, 0, 0, s * .5);
      const ex = s * (o.frog ? hr * .55 : o.ex || .16), ey = hy + (o.frog ? hr * hh * .82 : o.ey || .07), ez = o.frog ? hr * .42 : hr * .88;
      if (o.frog) add(Sp(.15, 9, 7), fur, ex, ey - .02, ez - .08); if (o.disc) add(Sp(.17, 10, 7), pale, ex * 1.15, ey, ez - .06, 1, 1, .4);
      if (o.patch) add(Sp(.16, 8, 6), dark, s * .17, hy + .09, hr * .78, 1, .9, .5);
      add(Sp(o.er || .07, 8, 6), dk, ex, ey, ez); add(Sp(.022, 5, 4), '#ffffff', ex + .025, ey + .03, ez + .06);
      if (!o.beak && !o.noCheek && !o.frog) add(Sp(.07, 6, 5), '#f09a86', s * hr * .68, hy - .1, hr * .66, 1, .6, .5); }
    if (o.mask) add(Sp(hr * 1.02, 12, 9), pale, 0, hy - .04, .03, .96, .5, 1);
    if (o.stripe) { add(Sp(hr * 1.03, 12, 9), '#fbf8f0', 0, hy + .03, .02, .26, 1, 1); if (o.tail === 'bushy') add(Sp(.1, 6, 5), '#fbf8f0', 0, 1.0, -br - .34, .6, 2.6, .6, -.45); }
    if (o.beak) { const b = o.beak, bc = b.col || (o.wings ? acc : '#f0a040'), l = b.l || .34;
      add(Co(b.r || .1, l, 8), bc, 0, hy - .04 + (b.dy || 0), hr * .9 + l * .42, 1, 1, b.flat || 1, PI / 2 + (b.tilt || 0));
      if (b.pouch) add(Sp(.16, 9, 7), mix(bc, '#fff0c0', .45), 0, hy - .2, hr * .9 + l * .3, .8, .8, 1.7); }
    else if (o.frog) { add(Sp(.05, 5, 4), dk, -.07, hy - .02, hr * .96); add(Sp(.05, 5, 4), dk, .07, hy - .02, hr * .96); add(Bx(hr * 1.0, .03, .04), dk, 0, hy - .2, hr * .86); }
    else if (o.trunk) { add(Cap(.09, .5), fur, 0, hy - .32, hr * .86, 1, 1, 1, .5); }
    else { add(Sp(.2, 10, 8), o.snout ? mix(fur, '#f4b0a8', .6) : pale, 0, hy - .1, hr * .8, o.long ? 1.05 : 1.3, .8, o.long ? 1.5 : .85);
      if (o.snout) for (const s of [-1, 1]) add(Sp(.03, 5, 4), dk, s * .07, hy - .08, hr * .8 + .18); else add(Sp(o.bignose ? .12 : .065, 7, 5), o.pinknose ? '#f09a86' : dk, 0, hy - .04, hr * .8 + (o.long ? .3 : .17), 1, o.bignose ? 1.4 : 1, 1);
      if (o.teeth) add(Bx(.11, .1, .03), '#ffffff', 0, hy - .22, hr * .8 + .13);
      if (o.beard) add(Co(.08, .26, 5), pale, 0, hy - .38, hr * .7, 1, 1, .6, PI);
      if (o.tusks) for (const s of [-1, 1]) add(Co(.045, .3, 5), '#fffaf0', s * .13, hy - .3, hr * .86, 1, 1, 1, PI);
      if (o.whisk) for (const s of [-1, 1]) for (const k of [0, 1]) add(Cy(.008, .008, .36, 3), '#f8f0e0', s * .3, hy - .1 - k * .06, hr * .78, 1, 1, 1, 0, 0, PI / 2 + s * (k ? -.15 : .15)); }
    const E = o.ears, inner = mix(fur, '#f4b8c0', .7), earC = o.darkEars ? dark : fur;
    for (const s of [-1, 1]) {
      if (E === 'round') { add(Sp(.14, 8, 6), earC, s * hr * .72, hy + hr * .78, -.02, 1, 1, .5); if (!o.darkEars) add(Sp(.08, 6, 5), inner, s * hr * .72, hy + hr * .78, .03, 1, 1, .4); }
      else if (E === 'point') { add(Co(.15, .34, 6), fur, s * hr * .62, hy + hr * .95, -.02, 1, 1, .6, 0, 0, -s * .28); add(Co(.08, .2, 5), inner, s * hr * .62, hy + hr * .94, .04, 1, 1, .5, 0, 0, -s * .28); if (o.earTuft) add(Co(.03, .16, 4), dk, s * hr * .7, hy + hr * 1.3, -.02, 1, 1, 1, 0, 0, -s * .28); }
      else if (E === 'long') { add(Cap(.09, .5), fur, s * .17, hy + hr + .28, -.04, 1, 1, .6, -.1, 0, -s * .16); add(Cap(.045, .4), inner, s * .17, hy + hr + .28, .0, 1, 1, .5, -.1, 0, -s * .16); }
      else if (E === 'tuft') add(Co(.09, .26, 5), fur, s * hr * .7, hy + hr * .9, 0, 1, 1, .6, 0, 0, -s * .5);
      else if (E === 'tiny') add(Sp(.08, 6, 5), fur, s * hr * .8, hy + hr * .55, -.05);
      else if (E === 'big') { add(Sp(.22, 10, 7), fur, s * hr * .85, hy + hr * .7, -.03, 1, 1, .35); add(Sp(.15, 8, 6), inner, s * hr * .85, hy + hr * .7, .02, 1, 1, .3); }
      else if (E === 'droop') { add(Sp(.12, 8, 6), fur, s * (hr * hw + .06), hy + hr * .2, -.02, .6, 1.5, .8, 0, 0, s * .5); }
      if (o.antlers) { add(Cy(.03, .04, .5, 5), '#c8a878', s * .16, hy + hr + .2, -.04, 1, 1, 1, 0, 0, -s * .35); add(Cy(.025, .03, .26, 5), '#c8a878', s * .3, hy + hr + .44, -.04, 1, 1, 1, 0, 0, -s * 1.0); add(Cy(.025, .03, .22, 5), '#c8a878', s * .2, hy + hr + .5, -.04, 1, 1, 1, 0, 0, s * .3); }
      if (o.horns === 'curl') add(new T.TorusGeometry(.15, .055, 5, 10, PI * 1.5), '#d8c8a0', s * (hr * .78), hy + hr * .42, -.06, 1, 1, 1, 0, s * PI / 2, 0);
      else if (o.horns === 'back') add(Co(.05, .4, 5), '#d8c8a0', s * .14, hy + hr + .08, -.12, 1, 1, 1, -.6);
      else if (o.horns === 'side') add(Co(.055, .3, 5), '#f4ecd8', s * (hr * .8), hy + hr * .78, 0, 1, 1, 1, 0, 0, -s * 1.0);
      if (o.feelers) { add(Cy(.012, .012, .34, 4), dk, s * .1, hy + hr + .12, .06, 1, 1, 1, .3, 0, -s * .3); add(Sp(.035, 5, 4), dk, s * .16, hy + hr + .28, .11); }
      if (o.wings) add(Sp(.3, 9, 7), animal === 'bat' || /bee|moth|butterfly|firefly|lady|dragonfly/.test(animal) ? acc : mix(fur, '#1a1a22', .25), s * (br + .02), bh + .08, -.06, .35, 1.25, 1.1, 0, 0, s * .12); }
    const TL = o.tail, tz = -br - .1;
    if (TL === 'bushy') { add(Sp(.26, 10, 8), fur, 0, .72, tz - .06, .85, 1.7, .9, -.45); add(Sp(.16, 8, 6), pale, 0, 1.12, tz - .24, .85, 1, .9); if (o.rings) for (const yy of [.56, .86]) add(To(.2, .05, 10), dark, 0, yy, tz - .02 - (yy - .56) * .5, 1, 1, 1, PI / 2 - .45); }
    else if (TL === 'curl') { add(Sp(.24, 10, 8), fur, 0, .7, tz - .02, .8, 1.6, .8, -.2); add(Sp(.22, 10, 8), fur, 0, 1.2, tz, .8, 1, 1); }
    else if (TL === 'flat') add(Sp(.3, 10, 7), dark, 0, .14, tz - .24, 1, .2, 1.6);
    else if (TL === 'stub') add(Sp(.13, 7, 5), o.shell ? fur : pale, 0, .5, tz + .08);
    else if (TL === 'thin') add(Co(.05, .9, 5), mix(fur, '#e8b0a8', .5), 0, .3, tz - .26, 1, 1, 1, -1.9);
    else if (TL === 'curlthin') add(To(.09, .03, 8), mix(fur, '#e8b0a8', .4), 0, .62, tz - .04, 1, 1, 1, 0, PI / 2);
    else if (TL === 'cat') add(Cap(.06, .7), fur, .12, .62, tz - .06, 1, 1, 1, -.5, 0, .3);
    else if (TL === 'fan') add(Co(.22, .5, 6), mix(fur, '#1a1a22', .25), 0, .7, tz - .1, 1, 1, .4, -2.2);
    else if (TL === 'peacock') for (let i = -2; i <= 2; i++) { add(Sp(.16, 7, 5), i % 2 ? acc : fur, i * .2, 1.0 + (2 - Math.abs(i)) * .12, tz - .12, .7, 2.2, .3, -.25, 0, -i * .3); }
    else if (TL === 'long' || TL === 'thick') { const r = TL === 'thick' ? .13 : .07; add(Cap(r, .8), fur, 0, .32, tz - .34, 1, 1, 1, -1.25); if (o.rings) for (const k of [.2, .45, .7]) add(To(r + .015, .03, 8), dark, 0, .24 + k * .22, tz - k * .62, 1, 1, 1, .3); }
    if (o.shell) { add(Sp(br * 1.16, 12, 9), acc, 0, bh + .06, -br * .42, 1, 1.12, .74); add(To(br * .98, .06, 14), mix(acc, '#20140e', .35), 0, bh + .06, -br * .36, 1, 1.14, 1); for (const q of [[0, .3], [-.24, 0], [.24, 0], [0, -.3]]) add(Sp(.13, 6, 5), mix(acc, '#fff4c8', .35), q[0], bh + .06 + q[1], -br * 1.18, 1, 1, .35); }
    if (o.spikes) for (let i = 0; i < 22; i++) { const a = (i % 6) / 5 * 2.2 - 1.1, r = Math.floor(i / 6), y = .5 + r * .42 + (i % 2) * .1, R = r < 2 ? br : hr; add(Co(.085, .34, 5), dark, Math.sin(a) * R * .95, y + (r >= 2 ? .25 : 0), -Math.cos(a) * R * .95, 1, 1, 1, -1.2 + r * .25, a * .6, 0); }
    if (o.wool) { for (let i = 0; i < 7; i++) { const a = i / 7 * PI * 2; add(Sp(.2, 7, 5), pale, Math.sin(a) * br * .86, bh + .1 + (i % 2) * .16, Math.cos(a) * br * .7 - .06); } add(Sp(.2, 8, 6), pale, 0, hy + hr * .8, -.04, 1.3, .7, 1.1); }
    if (o.crest) for (let i = 0; i < 3; i++) add(Co(.06, .22, 4), o.wings ? acc : dark, 0, hy + hr * hh + .02 - i * .05, .08 - i * .14, .6, 1, 1, -.3 - i * .3);
    if (o.wattle) add(Sp(.06, 6, 5), '#e04a3a', 0, hy - .26, hr * .9, .8, 1.5, .8);
    /* hat and extra: read by keyword, so a new wardrobe id usually finds a shape; anything unknown gets a plain cap / a scarf */
    const top = hy + hr * hh, hat = String(L.hat || '').toLowerCase(), ex = String(L.extra || '').toLowerCase(), hc = L.hatCol || acc, cream = '#fbf6ea'; let hatH = 0;
    if (hat && hat !== 'none') { hatH = .3;
      if (/knit|beanie|bobble|wool|pom|santa|festive|winter|watch|ushanka|tam\b|tam$/.test(hat)) { add(Dome(hr * 1.03), hc, 0, hy + hr * .42, 0); add(To(hr * .95, .07, 14), cream, 0, hy + hr * .46, 0, 1, 1, 1, PI / 2); add(Sp(.12, 7, 5), cream, 0, top + .22, 0); hatH = .4; }
      else if (/top|stove|magic|fez|pot|stack/.test(hat)) { add(Cy(hr * .58, hr * .54, .5, 12), hc, 0, top + .16, 0); add(Cy(hr * .9, hr * .9, .05, 14), hc, 0, top - .08, 0); add(Cy(hr * .56, hr * .56, .1, 12), cream, 0, top, 0); hatH = .5; }
      else if (/witch|wizard|point|cone|party|gnome|elf/.test(hat)) { add(Co(hr * .62, .7, 10), hc, 0, top + .24, 0); if (!/party/.test(hat)) add(Cy(hr * 1.1, hr * 1.1, .05, 14), hc, 0, top - .1, 0); add(Sp(.07, 6, 5), cream, 0, top + .6, 0); hatH = .7; }
      else if (/crown|tiara|king|queen|sunburst|circlet/.test(hat)) { add(Cy(hr * .62, hr * .56, .18, 10), '#f0c040', 0, top - .02, 0); for (let i = 0; i < 5; i++) add(Co(.07, .16, 4), '#f0c040', Math.sin(i * 1.257) * hr * .56, top + .14, Math.cos(i * 1.257) * hr * .56); }
      else if (/captain|sailor|skipper|navy/.test(hat)) { add(Cy(hr * .92, hr * .78, .22, 14), cream, 0, top + .04, 0); add(Cy(hr * .8, hr * .8, .1, 14), hc, 0, top - .1, 0); add(new T.CylinderGeometry(hr * .78, hr * .78, .04, 10, 1, false, -1.3, 2.6), hc, 0, top - .14, hr * .42); }
      else if (/beret|tam/.test(hat)) { add(Sp(hr * .86, 12, 8), hc, .08, top - .04, -.02, 1.1, .34, 1.1, 0, 0, -.22); add(Cy(.025, .025, .12, 4), hc, .08, top + .13, 0); hatH = .2; }
      else if (/flower|wreath|laurel|garland|blossom|daisy|holly|ivy|clover|wheat|harvest|antler/.test(hat)) { add(To(hr * .78, .05, 14), '#5a9a3a', 0, top - .2, 0, 1, 1, 1, PI / 2); for (let i = 0; i < 7; i++) add(Sp(.08, 6, 5), i % 2 ? hc : cream, Math.sin(i * .9) * hr * .78, top - .16, Math.cos(i * .9) * hr * .78); hatH = .1; }
      else if (/bow\b|bow$|ribbon|rosette|heart|bopper/.test(hat)) { for (const s of [-1, 1]) add(Co(.13, .26, 4), hc, s * .14, top + .02, 0, 1, 1, .5, 0, 0, s * PI / 2); add(Sp(.06, 5, 4), hc, 0, top + .02, 0); hatH = .15; }
      else if (/bandana|kerchief|scarf|hood|bonnet|shawl/.test(hat)) { add(Dome(hr * 1.04), hc, 0, hy + hr * .3, -.03, 1, 1, 1, -.25); add(Co(.1, .26, 4), hc, 0, hy + hr * .2, -hr - .06, 1, 1, .5, -2.2); hatH = .1; }
      else if (/straw|boater|sun|brim|bucket|rain|sou|pith|explorer|safari|fedora|cowboy|panama|garden|bowler|fly|tricorn|buckle|leaf|hankie/.test(hat)) { add(Cy(hr * 1.12, hr * 1.12, .05, 16), /straw|boater|sun|garden|panama/.test(hat) ? '#f4e19a' : hc, 0, top - .1, 0); add(Cy(hr * .62, hr * .66, .24, 14), /straw|boater|sun|garden|panama/.test(hat) ? '#f4e19a' : hc, 0, top + .03, 0); add(Cy(hr * .66, hr * .68, .08, 14), /straw|boater|sun|garden|panama/.test(hat) ? hc : cream, 0, top - .04, 0); }
      else if (/chef|baker|cook/.test(hat)) { add(Cy(hr * .6, hr * .56, .26, 12), cream, 0, top + .04, 0); add(Sp(hr * .7, 10, 7), cream, 0, top + .26, 0, 1, .6, 1); hatH = .5; }
      else if (/pumpkin|acorn|egg|shell|star|feather|plume|lantern|candle|lamp|helm|moon|comet|rocket|sprout|scoop|urchin|octo|cloud|salmon/.test(hat)) { const big = /octo|cloud|salmon|scoop|urchin/.test(hat); add(Dome(hr * .9), big ? mix(hc, '#20140e', .25) : hc, 0, top - .2, 0, 1, .8, 1);
        add(/feather|plume/.test(hat) ? Co(.06, .5, 4) : Sp(big ? .24 : .1, 8, 6), /star|candle|lantern|lamp|moon|comet|rocket/.test(hat) ? '#f0c040' : big ? hc : cream, big ? 0 : hr * .3, top + (big ? .18 : .12), 0, 1, big ? .8 : 1, 1, 0, 0, big ? 0 : -.3); hatH = big ? .5 : .3; }
      else { add(Dome(hr * .98), hc, 0, hy + hr * .44, 0, 1, .86, 1); add(new T.CylinderGeometry(hr * .95, hr * .95, .04, 12, 1, false, -1.2, 2.4), hc, 0, hy + hr * .46, hr * .5, 1, 1, 1.1, .12); } }
    if (ex && ex !== 'none') { const nk = Math.min(br, hr) * .72, ny = o.neck ? bh + br * .9 : hy - hr * .82;
      if (/glass|spec|monocle|goggle/.test(ex)) { for (const s of /monocle/.test(ex) ? [1] : [-1, 1]) add(To(.09, .018, 10), dk, s * .16, hy + .07, hr * .93); add(Bx(.14, .02, .02), dk, 0, hy + .08, hr * .95); }
      else if (/satchel|bag|pack|knapsack|sack|basket|case|camera|creel|pouch|palette|trug|stringer/.test(ex)) { add(Bx(br * 2.2, .08, .05), mix(acc, '#20140e', .4), 0, bh + .14, br * .9, 1, 1, 1, -.08, 0, .7); add(/camera/.test(ex) ? Bx(.26, .2, .16) : Bx(.36, .3, .16), /camera/.test(ex) ? '#3a3a44' : acc, br + .08, bh - .2, .1); if (/camera/.test(ex)) add(Cy(.07, .07, .1, 8), '#c8d0d8', br + .08, bh - .2, .22, 1, 1, 1, PI / 2); }
      else if (/cape|cloak|wing|poncho|coat|jacket|vest|waistcoat|apron|smock|sweater|jumper|robe|plaid|fleece/.test(ex)) { if (/apron|smock/.test(ex)) { add(Bx(br * 1.45, .66, .06), acc, 0, bh - .12, br * .97, 1, 1, 1, -.08); add(Bx(br * .8, .3, .06), acc, 0, bh + .34, br * .84, 1, 1, 1, -.3); } else { add(new T.CylinderGeometry(br * .9, br * 1.12, bl + br * .9, 12, 1, true, /cape|cloak|wing/.test(ex) ? PI * .5 : -PI * .3, /cape|cloak|wing/.test(ex) ? PI : PI * 2.6), acc, 0, bh + .05, 0); add(To(nk, .06, 12), acc, 0, ny, .02, 1, 1, 1, PI / 2); } }
      else if (/bowtie|bow tie|bow|tie|collar/.test(ex)) { for (const s of [-1, 1]) add(Co(.1, .2, 4), acc, s * .1, ny - .06, hr * .7, 1, 1, .5, 0, 0, s * PI / 2); add(Sp(.05, 5, 4), acc, 0, ny - .06, hr * .72); }
      else if (/necklace|beads|lei|pendant|medal|locket|bell|charm|float|garland|tape|whistle/.test(ex)) { add(To(nk * 1.08, .03, 12), acc, 0, ny - .04, .06, 1, 1, 1, PI / 2 - .35); add(Sp(.07, 6, 5), '#f0c040', 0, ny - .22, br * .7); }
      else if (/lantern|lamp|jar|umbrella|parasol|cane|staff|stick|scope|spyglass|net|flag|broom|book|map|flute|fiddle|sock|wand|ribbon|kite|pinwheel|lolly|blower|ghost|sheaf|bouquet|can$/.test(ex)) { add(Cy(.025, .025, 1.1, 5), '#7a5a3a', br + .2, bh + .1, .14); add(/lantern|lamp|jar/.test(ex) ? Bx(.18, .22, .18) : Sp(.12, 7, 5), /lantern|lamp|jar/.test(ex) ? '#ffd870' : acc, br + .2, bh + .7, .14, 1, /umbrella|parasol/.test(ex) ? .5 : 1, 1); }
      else { add(To(nk, .07, 12), acc, 0, ny, .02, 1, 1, 1, PI / 2); add(Bx(.12, .34, .05), acc, .12, ny - .2, Math.min(br, hr) * .8, 1, 1, 1, -.1); } }
    const g = new T.Group(), B = new T.Group(); g.add(B); g.userData = { kind: 'visitor', body: B };
    const m = new T.Mesh(W.merge(ps), MAT || (MAT = new T.MeshLambertMaterial({ vertexColors: true }))); m.castShadow = true; B.add(m); for (const p of ps) p.geo.dispose();
    if (!ROD) { const th = .95, dy = -Math.cos(th), dz = Math.sin(th), LN = 2.6;   // a rod, and a line that hangs straight down from its tip to a float when the rod is tipped forward by th
      ROD = W.merge([{ geo: Cy(.02, .03, 1.9, 5), m: W.M4(0, .95, 0), c: Col('#8a6240') }, { geo: Cy(.007, .007, LN, 3), m: W.M4(0, 1.9 + dy * LN / 2, dz * LN / 2, 0, 1, 1, 1, PI - th), c: Col('#f4f4f4') }, { geo: Sp(.07, 6, 5), m: W.M4(0, 1.9 + dy * LN, dz * LN), c: Col('#e8604c') }]); }
    const rod = new T.Mesh(ROD, MAT); rod.position.set(br + .12, bh - .1, .2); rod.rotation.x = .95; rod.visible = false; B.add(rod);
    const sc = Math.max(.7, Math.min(1.5, +L.scale || 1)) * (o.s || 1) * 1.15; g.scale.setScalar(sc);
    g.userData.top = top + hatH + (o.antlers ? .5 : E === 'long' ? .7 : .2) + .12; g.userData.rod = rod; g.userData.mesh = m; g.userData.sc = sc; return g;
  }

  /* ================= 3. where they are, and getting there ================= */
  const PLACE_SAY = { pierEnd: 'the end of the pier', teaHut: 'the Tea Hut', gullsRest: "Gull's Rest", inn: 'the Driftwood Inn', green: 'the Festival Green', plaza: 'the Old Plaza', harbour: 'Harbour Square', court: 'Lantern Court',
    lake: 'Mountain Lake', summit: 'Cloudtop', hotSpring: 'the hot spring', riverbank: 'the riverbank', marshBridge: 'the marsh bridge', longStrand: 'Long Strand', westPoint: 'West Point', northCape: 'North Cape', marshShore: 'the marsh shore',
    northShore: 'the north shore', lookoutCave: 'the Cave Lookout', greatTree: 'the great old tree', standingStone: 'the standing stone', museum: 'the museum', aqua: 'the Family Aquarium', shop: "Barnaby's store", tackle: 'the Tackle Shop',
    tailor: 'the Tailor', workshop: 'the Workshop', bank: 'the Shell Bank', booth: 'the Info Booth', hall: 'Town Hall', ferry: 'the Ferry Dock', reef: 'Coral Cove', snorkel: 'Coral Cove', point: 'the lighthouse', nook: 'Nook Lane', board: 'the notice board',
    tank: 'the pavilion', spawn: 'the Old Plaza', boat: 'the pier', projectBoard: 'Town Hall', marigold: 'Buttercup Meadow', pip: 'the pond', tuck: 'the riverbank', barnaby: "Barnaby's store", odalie: 'the museum' };
  const placeSay = k => PLACE_SAY[k] || String(k).replace(/([A-Z])/g, ' $1').toLowerCase();
  const okAt = (x, z) => (!W.waterAt(x, z) || !!W.deckAt(x, z)) && !W.blocked(x, z, W.walkH(x, z));
  /* the nearest ground to stand on (a place may be named for the middle of a lake, a spring or a building) */
  function clear(x, z) { if (okAt(x, z)) return { x, z }; const a0 = Math.atan2(-x, -z);                       // look towards the middle of the island first
    for (let r = .8; r <= 20; r += .8) for (let i = 0; i < 14; i++) { const a = a0 + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * PI / 7, qx = x + Math.sin(a) * r, qz = z + Math.cos(a) * r; if (okAt(qx, qz) && okAt(qx + Math.sin(a) * .5, qz + Math.cos(a) * .5)) return { x: qx + Math.sin(a) * .5, z: qz + Math.cos(a) * .5 }; }
    return X.clearSpot ? X.clearSpot(x, z) : { x, z }; }
  const POINTS = () => (window.NNBuildings && NNBuildings.POINTS) || [];
  const ALIAS = { pier: 'pierEnd', cafe: 'inn', café: 'inn', tea: 'teaHut', teahut: 'teaHut', dock: 'ferry', ferryDock: 'ferry', lighthouse: 'point', river: 'riverbank', beach: 'longStrand', strand: 'longStrand', woods: 'greatTree', tree: 'greatTree',
    stone: 'standingStone', cape: 'northCape', marsh: 'marshBridge', lookout: 'lookoutCave', cloudtop: 'summit', spring: 'hotSpring', square: 'harbour', oldPlaza: 'plaza', lanternCourt: 'court', aquarium: 'aqua', cove: 'reef', meadow: 'marigold', pond: 'pip' };   // other words a row might use for a place
  const placeKey = k => typeof k !== 'string' ? null : W.place(k) ? k : ALIAS[k] && W.place(ALIAS[k]) ? ALIAS[k] : null;
  const hauntsOf = v => { const h = [...new Set(arr(v.haunts).map(placeKey).filter(Boolean))]; return h.length ? h : ['harbour', 'plaza'].filter(k => W.place(k)); };
  /* which way is the water from here (for looking out, or casting a line); null if there is none close by */
  function waterDir(x, z) { for (const r of [2.5, 4.5, 7]) for (let i = 0; i < 12; i++) { const a = i * PI / 6; if (W.waterAt(x + Math.sin(a) * r, z + Math.cos(a) * r) && !W.deckAt(x + Math.sin(a) * r, z + Math.cos(a) * r)) return a; } return null; }
  /* the spot and the doing for one place: { x, z, ry, act }. `act` is a row of ACTS. Remembered per place, visitor slot and choice. */
  const spotMemo = new Map();
  function spotFor(name, act, idx, r, angler) {
    const key = name + '|' + act + '|' + idx + '|' + (r < .5 ? 0 : 1) + (angler ? 'f' : ''); let o = spotMemo.get(key); if (o) return o;
    const s = W.place(name) || W.place('harbour') || { x: 0, z: 0 }, side = idx ? -1 : 1; let x = s.x, z = s.z, ry = 0, a = act;
    if (name === 'ferry' && W.FERRY) { const d = W.FERRY, cx = (d.x0 + d.x1) / 2; if (a === 'leave') { x = cx + side * .45; z = d.z1 - 3.2 - idx * 1.3; ry = 0; } else { x = cx - side * .4; z = d.z0 + 5.2 + idx * 1.4; ry = PI; } }
    else if (a === 'sleep' || a === 'shelter' || a === 'settle') { const dr = s.door || s; x = dr.x + 2.3 + idx * 1.3; z = dr.z + (a === 'settle' ? 1.4 : .5); ry = a === 'settle' ? PI : .2; }
    else if (/pier/i.test(name)) {
      /* On the pier a visitor stands well back from the end: the end is where the family casts (and helps reel the Big
         One), and the rowboat is moored a few steps before it. Nobody may take the action button at either. So: PIER_BACK
         steps landward of the pier end along the pier's own line, which is clear of both with room to spare. */
      const P = soft(() => W.PIER && W.PIER(), null), bt = W.SPOTS && W.SPOTS.boat;
      if (P) { const zEnd = Math.max(P.z0, P.z1), zLand = Math.min(P.z0, P.z1), zb = bt ? Math.min(bt.z, (bt.at || bt).z) : zEnd - 5; x = Math.min(P.x1 - .45, Math.max(P.x0 + .45, s.x + .55)); z = Math.max(zLand + 1.2, Math.min(zEnd - PIER_BACK, zb - 4.4) - idx * 1.7); }
      else { x = s.x + .55; z = s.z - PIER_BACK - idx * 1.7; }
      ry = PI / 2; a = angler ? 'fish' : 'look'; }
    else { const view = POINTS().find(p => p.k === 'view' && Math.hypot(p.x - s.x, p.z - s.z) < 7), bench = POINTS().filter(p => p.k === 'bench' && Math.hypot(p.bx - s.x, p.bz - s.z) < 17).sort((p, q) => Math.hypot(p.bx - s.x, p.bz - s.z) - Math.hypot(q.bx - s.x, q.bz - s.z))[0];
      if (view) { x = view.x + Math.cos(view.a) * side * 1.1; z = view.z - Math.sin(view.a) * side * 1.1; ry = view.a; a = 'look'; }
      else if (bench && r < .5 && !idx) { x = bench.bx - .6; z = bench.bz + .5; ry = 0; a = 'sit'; }
      else if (s.door) { x = s.door.x + side * 1.9; z = s.door.z + 1.1; ry = PI + side * .25; a = 'browse'; }
      else { const off = 1.6 + idx * 1.4, ang = rnd('spot:' + name) * PI * 2 + idx * 2; x = s.x + Math.sin(ang) * off; z = s.z + Math.cos(ang) * off; const c0 = clear(x, z), wd = waterDir(c0.x, c0.z);
        if (wd != null) { ry = wd; a = r < .5 && angler ? 'fish' : 'look'; } else { ry = ang; a = 'potter'; } } }
    if (a !== 'sit') { const c = clear(x, z); x = c.x; z = c.z; }
    if (a === 'fish' && waterDir(x, z) == null && !W.deckAt(x, z)) a = 'look';
    o = { x, z, ry, act: a, place: name }; if (spotMemo.size > 200) spotMemo.clear(); spotMemo.set(key, o); return o;
  }
  const angler = v => /fish|angl|trawl|rod\b|tackle|salmon|trout/.test(String(v.speciality || '').toLowerCase()) || arr(v.asks).some(a => a && (a.kind === 'fish' || (a.kind === 'count' && (a.what || 'fish') === 'fish')));   // only those who care about fish cast a line
  const nightOwl = v => /night|star|moon|owl|meteor|dusk|glow/.test(String(v.speciality || '').toLowerCase()) || (v.when && v.when.event === 'meteor') || /owl|bat|firefly|moth/.test(String(v.animal || '').toLowerCase());
  /* where this visitor should be right now, and doing what */
  function plan(n, ms) {
    const vis = n.vis, v = vis.v, len = vis.to - vis.from, t = ms - vis.from, left = vis.to - ms, c = G.clock || {}, idx = n.idx;
    const a = Math.min(ARRIVE_MS, len * .18), l = Math.min(LEAVE_MS, len * .12); let o, ph;
    if (t < a * .35) { o = spotFor('ferry', 'arrive', idx, 0); ph = 'a'; }
    else if (left < l) { o = spotFor('ferry', 'leave', idx, 0); ph = 'l'; }
    else if (t < a) { o = spotFor('inn', 'settle', idx, 0); ph = 'i'; }
    else if ((c.weather === 'rain' || c.weather === 'storm') && W.place('inn')) { o = spotFor('inn', 'shelter', idx, 0); ph = 'r'; }
    else if (c.part === 'night' && !nightOwl(v) && W.place('inn')) { o = spotFor('inn', 'sleep', idx, 0); ph = 'n'; }
    else { const hs = hauntsOf(v), slot = Math.floor(ms / SLOT_MS), pk = s => Math.floor(rnd(v.id + ':h:' + s) * hs.length); let i = pk(slot); if (hs.length > 1 && i === pk(slot - 1)) i = (i + 1) % hs.length;
      o = spotFor(hs[i], 'haunt', idx, rnd(v.id + ':a:' + slot), angler(v)); ph = 'h' + slot; }
    return { x: o.x, z: o.z, ry: o.ry, act: o.act, place: o.place, key: ph + ':' + o.place + ':' + o.act };
  }

  /* ---- the island's paths as a web of points (made the first time a visitor has to walk in view; remade if a path is added) ---- */
  let net = null, netN = -1;
  function roadNet() { const P = W.PATHS || []; if (net && netN === P.length) return net; const N = [], STEP = 3, JOIN = 2.3, link = (a, b) => { const d = Math.hypot(N[a].x - N[b].x, N[a].z - N[b].z); N[a].e.push([b, d]); N[b].e.push([a, d]); };
    P.forEach((p, pi) => { let prev = -1; for (let i = 0; i < p.length - 1; i++) { const a = p[i], b = p[i + 1], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / STEP));
      for (let k = i ? 1 : 0; k <= n; k++) { const t = k / n; N.push({ x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, p: pi, e: [] }); if (prev >= 0) link(prev, N.length - 1); prev = N.length - 1; } } });
    for (let i = 0; i < N.length; i++) for (let j = i + 1; j < N.length; j++) if (N[i].p !== N[j].p && Math.abs(N[i].x - N[j].x) < JOIN && Math.hypot(N[i].x - N[j].x, N[i].z - N[j].z) < JOIN) link(i, j);
    netN = P.length; return (net = N); }
  function dryLine(ax, az, bx, bz, slack) { const d = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(d / 1.2)), stop = d - (slack || 0);
    for (let i = 1; i < n; i++) { if (d * i / n > stop) break; if (!okAt(ax + (bx - ax) * i / n, az + (bz - az) * i / n)) return false; } return true; }
  /* the walk from a to b: onto the nearest path, along the paths, off at the far end. Returns [[x, z]...] and its length, or null */
  function route(ax, az, bx, bz) {
    const direct = Math.hypot(bx - ax, bz - az); if (direct < 16 && dryLine(ax, az, bx, bz, 1)) return { pts: [[ax, az], [bx, bz]], len: direct };
    const N = roadNet(); if (!N.length) return null; const D = new Float32Array(N.length).fill(1e9), prev = new Int32Array(N.length).fill(-1), done = new Uint8Array(N.length); let any = false;
    for (let i = 0; i < N.length; i++) { const d = Math.hypot(N[i].x - ax, N[i].z - az); if (d < 30 && dryLine(ax, az, N[i].x, N[i].z)) { D[i] = d * 1.15; any = true; } } if (!any) return null;
    let end = -1, endC = 1e9;
    for (;;) { let u = -1, bd = 1e9; for (let i = 0; i < N.length; i++) if (!done[i] && D[i] < bd) { bd = D[i]; u = i; } if (u < 0) break; done[u] = 1;
      const off = Math.hypot(N[u].x - bx, N[u].z - bz); if (off < 16 && bd + off * 1.15 < endC && dryLine(N[u].x, N[u].z, bx, bz, 1)) { endC = bd + off * 1.15; end = u; } if (bd > endC) break;
      for (const [w, d] of N[u].e) if (bd + d < D[w]) { D[w] = bd + d; prev[w] = u; } }
    if (end < 0) return null; const pts = [[bx, bz]]; for (let u = end; u >= 0; u = prev[u]) pts.push([N[u].x, N[u].z]); pts.push([ax, az]); pts.reverse();
    let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return { pts, len };
  }

  /* ---- the visitors standing on the island right now ---- */
  /* what each doing looks like: sit (lowered, leaning back), rod (holds a line out), zzz, turn (looks round slowly), roam (potters about), face (turns to you when you come close) */
  const ACTS = { arrive: { turn: 1, face: 1 }, leave: { face: 1 }, settle: { face: 1 }, shelter: { face: 1 }, sleep: { sit: 1, zzz: 1 }, fish: { rod: 1 }, look: { turn: 1 }, sit: { sit: 1, bench: 1 }, browse: { turn: 1, face: 1 }, potter: { roam: 1, face: 1 }, idle: { face: 1 } };
  const nodes = [];
  function addNode(vis, grow) {
    const v = vis.v, g = critter(v), n = { id: v.id, vis, v, g, scene: X.island, name: v.name, idx: nodes.length ? 1 - nodes[0].idx : 0, state: 'at', act: 'idle', planT: 0, pk: '', goal: null, route: null, ri: 0, stuck: 0, tries: 0, slipT: 0, roamT: 3, said: 0, grow: grow ? 0 : 1, far: false };
    const tag = X.A.label(v.name, { h: .36 }); tag.position.y = g.userData.top; g.add(tag); if (X.tags) X.tags.push(tag); n.tag = tag;
    const pl = plan(n, now()); n.goal = pl; n.pk = pl.key; n.act = pl.act; g.position.set(pl.x, W.walkH(pl.x, pl.z), pl.z); g.rotation.y = pl.ry; n.x = pl.x; n.z = pl.z; if (grow) g.scale.setScalar(.01);
    X.island.add(g); nodes.push(n); return n;
  }
  function dropNode(n) { const i = nodes.indexOf(n); if (i >= 0) nodes.splice(i, 1); if (n.tag) { const k = X.tags ? X.tags.indexOf(n.tag) : -1; if (k >= 0) X.tags.splice(k, 1); n.g.remove(n.tag); } if (n.zz) n.g.remove(n.zz);
    if (n.g.parent) n.g.parent.remove(n.g); if (n.g.userData.mesh) n.g.userData.mesh.geometry.dispose(); if (G.ui && G.ui.npc === n && X.closeDialog) X.closeDialog(); }
  let syncT = 0, known = null, waitSince = {};
  function sync() {
    const list = today(), ids = list.map(o => o.id), isle = G.area === 'island';
    for (const n of nodes.slice()) { const o = list.find(q => q.id === n.id); if (o) { n.vis = o; continue; }
      if (!(G.area === 'island' && X.seen(n.g.position.x, n.g.position.z)) && !(G.ui && G.ui.npc === n)) dropNode(n); }   // gone with the ferry, once nobody is looking
    for (const o of list) { if (!isle || nodes.some(n => n.id === o.id) || nodes.length >= 2) continue;
      const probe = { vis: o, v: o.v, idx: nodes.length ? 1 - nodes[0].idx : 0 }, pl = plan(probe, now()), vis = G.area === 'island' && X.seen(pl.x, pl.z);
      if (vis) { const w = waitSince[o.id] || (waitSince[o.id] = performance.now()); if (performance.now() - w < 150000) continue; }   // wait for you to look away; after a good while, step off the boat anyway
      delete waitSince[o.id]; addNode(o, vis); }
    if (known && welcomed()) for (const o of list) if (!known.includes(o.id) && !dbg.quiet && X.news && G.started !== false) X.news(rec(o.id, true) && rec(o.id, true).met ? `⛴️ The ferry is in: ${o.v.name} is back on the island.` : '⛴️ The ferry is in. Somebody new has stepped ashore.', 5200);
    if (welcomed()) known = ids;
  }
  function arrive(n) { const gl = n.goal, p = n.g.position; p.set(gl.x, W.walkH(gl.x, gl.z), gl.z); n.g.rotation.y = gl.ry; n.state = 'at'; n.act = gl.act; n.route = null; n.stuck = 0; n.tries = 0; n.home = null; }
  function stepNode(n, dt, t) {
    const g = n.g, p = g.position, B = g.userData.body, d = Math.hypot(G.px - p.x, G.pz - p.z), talking = !!(G.ui && G.ui.npc === n);
    if ((n.planT -= dt) <= 0) { n.planT = 2; const pl = plan(n, now()); if (pl.key !== n.pk) { n.pk = pl.key; n.goal = pl; n.route = null; n.state = 'go'; n.stuck = 0; n.tries = 0; n.linger = false; } }
    const far = d > (n.far ? FAR_IN : FAR_OUT); if (far !== n.far) { n.far = far; } let moving = false;
    if (n.state === 'go' && !talking) { const gl = n.goal, dist = Math.hypot(gl.x - p.x, gl.z - p.z);
      if (dist < .4) arrive(n);
      else if (!X.seen(p.x, p.z)) { if ((n.slipT -= dt) <= 0) { n.slipT = .5; n.route = null; if (X.npcSlip(n, gl.x, gl.z) && Math.hypot(gl.x - p.x, gl.z - p.z) < .4) arrive(n); } }
      else { if (!n.route && !n.linger) { const r = route(p.x, p.z, gl.x, gl.z); if (r && r.len <= WALK_MAX) { n.route = r.pts; n.ri = 1; } else n.linger = true; }   // too far to trudge in plain view: stay put until you look away
        if (n.route) { const w = n.route[n.ri], wd = Math.hypot(w[0] - p.x, w[1] - p.z), last = n.ri === n.route.length - 1;
          if (wd < (last ? .4 : .7)) { if (last) arrive(n); else n.ri++; }
          else if (last && wd < 1.3 && gl.act === 'sit') arrive(n);
          else if (X.npcStep(n, w[0], w[1], Math.min(wd, WALK * dt))) { moving = true; n.stuck = 0; }
          else if ((n.stuck += dt) > 1.5) { n.stuck = 0; n.route = null; if (++n.tries > 2) n.linger = true; } } } }
    if (g.visible === far && !n.hid) g.visible = !far;
    if (far) return;
    if (n.grow < 1) { n.grow = Math.min(1, n.grow + dt * 1.6); g.scale.setScalar(g.userData.sc * (.01 + .99 * n.grow * (2 - n.grow))); }
    if (d > NEAR && !moving) return;                                    // only the ones near you are animated at all
    const A = n.state === 'at' ? ACTS[n.act] || ACTS.idle : ACTS.idle, rod = g.userData.rod;
    const rodOn = !!A.rod && !talking; if (rod.visible !== rodOn) rod.visible = rodOn;
    if (A.zzz && !n.zz) { n.zz = X.A.label('z z z', { h: .3, bg: 'rgba(40,28,18,.4)' }); n.zz.position.set(.5, g.userData.top + .1, 0); g.add(n.zz); if (X.tags) X.tags.push(n.zz); }
    if (n.zz) { const on = !!A.zzz && !talking; if (!on && !A.zzz) { const k = X.tags ? X.tags.indexOf(n.zz) : -1; if (k >= 0) X.tags.splice(k, 1); g.remove(n.zz); n.zz = null; } else n.zz.position.y = g.userData.top + .1 + Math.sin(t * 1.3) * .08; }
    if (talking) { g.rotation.y += X.angTo(g.rotation.y, Math.atan2(G.px - p.x, G.pz - p.z)) * Math.min(1, dt * 5); }
    else if (n.state === 'at') {
      if (A.roam) { const h = n.home || (n.home = { x: n.goal.x, z: n.goal.z });
        if (n.rx != null) { const wd = Math.hypot(n.rx - p.x, n.rz - p.z); if (wd < .25 || !X.npcStep(n, n.rx, n.rz, Math.min(wd, WALK * .7 * dt))) n.rx = null; else moving = true; }
        else if ((n.roamT -= dt) < 0) { n.roamT = 4 + Math.random() * 7; const a = Math.random() * PI * 2, r = 1 + Math.random() * 2.4, qx = h.x + Math.sin(a) * r, qz = h.z + Math.cos(a) * r; if (okAt(qx, qz) && dryLine(p.x, p.z, qx, qz)) { n.rx = qx; n.rz = qz; } } }
      if (!moving) { const want = A.face && d < 6 ? Math.atan2(G.px - p.x, G.pz - p.z) : A.turn ? n.goal.ry + Math.sin(t * .35 + g.id) * .5 : A.roam ? g.rotation.y : n.goal.ry; g.rotation.y += X.angTo(g.rotation.y, want) * Math.min(1, dt * 3); } }
    /* the body: a bob, a waddle, a seat, a nod */
    const sit = A.sit && !moving ? 1 : 0; n.sitK = (n.sitK || 0) + (sit - (n.sitK || 0)) * Math.min(1, dt * 5);
    B.position.y = (moving ? Math.abs(Math.sin(t * 8)) * .07 : Math.sin(t * 1.6 + g.id) * .02) + n.sitK * (A.bench ? .22 : -.2); B.position.z = n.sitK * (A.bench ? -.42 : 0);
    B.rotation.z = moving ? Math.sin(t * 8) * .06 : A.zzz ? .1 + Math.sin(t * 1.1) * .03 : 0; B.rotation.x = n.sitK * -.14 + (A.rod ? Math.sin(t * .9) * .03 : 0);
    if (A.rod) rod.rotation.x = .95 + Math.sin(t * 1.7) * .05;
    /* step out of somebody else's close-up */
    let hide = false; if (d < 12 && !talking && X.cam && document.body.classList.contains('closeup')) { const c = X.cam.position, ax = G.px - c.x, az = G.pz - c.z, k = Math.max(0, Math.min(.9, ((p.x - c.x) * ax + (p.z - c.z) * az) / (ax * ax + az * az || 1))); hide = Math.hypot(c.x + ax * k - p.x, c.z + az * k - p.z) < 1.8; }
    if (hide !== !!n.hid) { n.hid = hide; g.visible = !hide; }
    n.x = p.x; n.z = p.z;
  }
  function update(dt) {
    if (!G) return; if ((syncT -= dt) <= 0) { syncT = 3; soft(sync); }
    if (G.area !== 'island' || !nodes.length) return; const t = G.t || 0;
    for (const n of nodes) stepNode(n, dt, t);
  }

  /* ================= 4. talk, requests, friendship ================= */
  const RECS = () => { const s = X.save; if (!s.vis || typeof s.vis !== 'object') s.vis = {}; return s.vis; };
  function rec(id, peek) { const s = X.save; if (peek) return s.vis && s.vis[id] || null; const R = RECS(); return R[id] || (R[id] = { met: 0, visits: 0, lastDay: 0, level: 0, done: [], got: [], ask: null }); }
  const maxLevel = v => Math.max(1, Math.min(8, arr(v.story).length || 5));
  const need = i => (i + 1) * (i + 2) / 2;                       // friendship points for level i + 1: 1, 3, 6, 10, 15 (a visit you talked on is 1 point, a request done is 2)
  function levelOf(v, st) { const pts = (st.visits || 0) + 2 * Math.max(st.fav || 0, arr(st.done).length), M = maxLevel(v); let L = 0; while (L < M && pts >= need(L)) L++; return Math.max(L, Math.min(M, st.level || 0)); }
  const pips = (v, st) => '●'.repeat(st.level) + '○'.repeat(Math.max(0, maxLevel(v) - st.level));
  const one = (list, label, skip) => { const L = arr(list).filter(s => typeof s === 'string' && s); if (!L.length) return ''; let i = Math.floor(rnd(label) * L.length); if (L.length > 1 && i === skip) i = (i + 1) % L.length; return L[i]; };

  /* ---- things they give and sell ---- */
  function itemInfo(key) {
    const k = String(key).split(':'), si = soft(() => window.NNShops && NNShops.item ? NNShops.item(key) : null, null);
    if (si) return { key, type: si.type, name: si.name, what: si.what || '', owned: si.owned, once: si.type === 'wear' || si.once, price: si.price };
    if (k[0] === 'decor') { const d = window.NN_DECORINFO && NN_DECORINFO.byId && NN_DECORINFO.byId[k[1]]; return d ? { key, type: 'decor', name: d.name, what: d.blurb || '', owned: (X.save.decor || {})[k[1]] || 0, once: false, price: soft(() => X.cost(key), null) } : null; }
    if (k[0] === 'wear') { const row = arr(X.A && X.A.WEAR && X.A.WEAR[k[1]]).find(r => r && r.id === k[2]); return row ? { key, type: 'wear', name: row.name, what: row.blurb || '', owned: arr(X.save.wear).includes(k[1] + ':' + k[2]) ? 1 : 0, once: true, price: soft(() => X.cost(key, row.price), null) } : null; }
    return null;
  }
  function giveItem(key, quiet) { const it = itemInfo(key), k = String(key).split(':'), s = X.save; if (!it) return null;
    if (it.type === 'decor') X.giveDecor(k[1], 1, true); else if (it.type === 'wear') { if (!Array.isArray(s.wear)) s.wear = []; if (!s.wear.includes(k[1] + ':' + k[2])) s.wear.push(k[1] + ':' + k[2]); } else return null;
    if (!quiet) { soft(() => X.AU.sfx('rare')); X.toast(it.type === 'wear' ? `🎁 ${it.name} is waiting in your closet!` : `🎁 New for your nook: ${it.name}!`, 3800); } return it; }
  /* the gifts that friendship has earned and that have not been handed over yet */
  function giftsDue(v, st) { const gs = arr(v.gifts), M = maxLevel(v), out = [];
    gs.forEach((key, i) => { if (arr(st.got).includes(key)) return; const at = i === 0 ? 0 : i === gs.length - 1 ? M : Math.max(2, Math.round(1 + i * (M - 1) / Math.max(1, gs.length - 1)));
      if (i === 0 ? arr(st.done).length > 0 : st.level >= at) out.push(key); }); return out; }

  /* ---- kinds of request. Each: say(a) a plain description · ready(a, st) can it be finished now · take(a, st) what will be
     handed over ({ label, gold, go() }) or null when nothing has to change hands · on: { caught, found, photo } progress from play ---- */
  const waters = a => a.water ? arr(typeof a.water === 'string' ? [a.water] : a.water) : arr(typeof a.where === 'string' ? [a.where] : a.where);
  const fishOK = (a, f, cm) => !!f && (!waters(a).length || waters(a).includes(f.water)) && (!a.rarity || f.rarity >= a.rarity) && (!a.minCm || cm >= a.minCm) && (!arr(a.ids).length || a.ids.includes(f.id));
  const findOK = (a, f) => !!f && (!a.findKind || f.kind === a.findKind) && (!a.rarity || f.rarity >= a.rarity) && (!arr(a.ids).length || a.ids.includes(f.id));
  const wName = k => (X.INFO.waters && X.INFO.waters[k]) || k, KIND_SAY = { shell: 'a shell or beach find', bug: 'a bug', creature: 'a sea creature', treasure: 'a treasure' };
  /* a list of wanted kinds in plain words. Only kinds this player has already found are named: the rest stay a surprise
     (the visitor's own words say what to look for). */
  function kinds(ids, look, known, plain) { const all = arr(ids).filter(id => look[id]), nm = all.filter(id => known && known[id]).map(id => look[id].name), rest = all.length - nm.length;
    if (!all.length) return ''; if (!rest) return (nm.length > 1 ? 'one of: ' : 'a ') + nm.join(', ');
    return nm.length ? `${nm.join(', ')}, or ${rest > 1 ? `one of ${rest} other kinds` : 'one other kind'} you have not found yet` : all.length > 1 ? `one of ${rest} kinds${plain} you have not found yet` : `a kind${plain} you have not found yet`; }
  const ASK = {
    fish: { say(a) { return (kinds(a.ids, X.BYID, X.save.journal, ' of fish') || 'a fish') + (waters(a).length ? ' from the ' + waters(a).map(wName).join(' or the ') : '') + (a.rarity > 1 ? `, ${X.INFO.rarities[a.rarity - 1].toLowerCase()} or better` : '') + (a.minCm ? `, ${a.minCm} cm or longer` : ''); },
      pick(a) { const bag = arr(X.save.bag); let best = -1; const score = it => (it.g ? 1e6 : 0) + (X.BYID[it.f].rarity || 1) * 1e4 + it.cm;   // a plain one before a golden one, a common one before a rare one, a small one before a big one
        bag.forEach((it, i) => { if (X.BYID[it.f] && fishOK(a, X.BYID[it.f], it.cm) && (best < 0 || score(it) < score(bag[best]))) best = i; }); return best; },
      ready(a) { return this.pick(a) >= 0; },
      take(a) { const i = this.pick(a); if (i < 0) return null; const it = X.save.bag[i], f = X.BYID[it.f]; return { label: `${it.g ? 'golden ' : ''}${f.name} (${Math.round(it.cm)} cm)`, gold: !!it.g, go: () => { const j = X.save.bag.indexOf(it); if (j >= 0) X.save.bag.splice(j, 1); } }; } },
    find: { say(a) { return (kinds(a.ids, X.FINDS, X.save.finds, '') || KIND_SAY[a.findKind] || 'something found on the island') + (a.rarity > 1 && !arr(a.ids).length ? `, ${X.INFO.rarities[a.rarity - 1].toLowerCase()} or better` : ''); },
      pick(a) { const pk = X.save.pack || {}; let best = null; for (const id in pk) { const f = X.FINDS[id]; if (pk[id] > 0 && findOK(a, f) && (!best || f.rarity < X.FINDS[best].rarity)) best = id; } return best; },
      ready(a) { return !!this.pick(a); },
      take(a) { const id = this.pick(a); if (!id) return null; return { label: X.FINDS[id].name, go: () => { const pk = X.save.pack; if (--pk[id] <= 0) delete pk[id]; } }; } },
    count: { say(a) { const w = waters(a), n = a.n || 1, what = a.what || 'fish';
        if (what === 'bugs') return `${n} bug${n > 1 ? 's' : ''}, netted from now on`;
        if (what === 'finds') return `${n} ${a.findKind && INFO_KINDS(a.findKind, n) || (n > 1 ? 'finds' : 'find')}, found from now on`;
        return `${n} fish` + (w.length ? ' from the ' + w.map(wName).join(' or the ') : '') + (a.rarity > 1 ? `, ${X.INFO.rarities[a.rarity - 1].toLowerCase()} or better` : '') + (a.minCm ? `, ${a.minCm} cm or longer` : '') + ', caught from now on'; },
      ready(a, st) { return (st.ask.n || 0) >= (a.n || 1); }, take() { return null; }, total: a => a.n || 1,
      on: { caught(a, st, f, cm) { if ((a.what || 'fish') === 'fish' && fishOK(a, f, cm)) st.ask.n = (st.ask.n || 0) + 1; },
        found(a, st, f) { if (a.what === 'bugs' ? f.kind === 'bug' : a.what === 'finds' ? findOK(a, f) : false) st.ask.n = (st.ask.n || 0) + 1; } } },
    photo: { say() { return 'a photo with them in it: open the camera while you stand close by'; }, ready(a, st) { return (st.ask.n || 0) >= 1; }, take() { return null; }, total: () => 1,
      on: { photo(a, st, id, vid) { if (id === vid) st.ask.n = 1; } } }
  };
  const INFO_KINDS = (k, n) => (n === 1 ? { shell: 'shell or beach find', bug: 'bug', creature: 'sea creature', treasure: 'treasure' } : { shell: 'shells or beach finds', bug: 'bugs', creature: 'sea creatures', treasure: 'treasures' })[k];
  const askRow = (v, id) => arr(v.asks).find(a => a && a.id === id && ASK[a.kind]) || null;
  /* choose this visit's request: one they have not had from you yet (when all are done, round again), by seed */
  function chooseAsk(v, st, key) { const all = arr(v.asks).filter(a => a && a.id && ASK[a.kind]); if (!all.length) return null; let pool = all.filter(a => !arr(st.done).includes(a.id)); if (!pool.length) pool = all;
    return pool[Math.floor(rnd('ask:' + v.id + ':' + key + ':' + ((G.me && G.me.id) || '')) * pool.length)]; }
  function progress(a, st) { const K = ASK[a.kind]; return K.total ? ` (${Math.min(st.ask.n || 0, K.total(a))} of ${K.total(a)})` : ''; }
  function track(kind, ...args) { if (!X || !welcomed()) return; const R = X.save.vis; if (!R) return; let ch = false;
    for (const id in R) { const st = R[id], v = cast().by[id]; if (!st || !st.ask || !v) continue; const a = askRow(v, st.ask.id), h = a && ASK[a.kind].on && ASK[a.kind].on[kind]; if (!h) continue;
      const was = st.ask.n || 0, wasR = ASK[a.kind].ready(a, st); soft(() => h(a, st, ...args, id)); if ((st.ask.n || 0) !== was) { ch = true; if (!wasR && ASK[a.kind].ready(a, st)) X.toast(isHere(id) ? `That is everything ${v.name} asked for. Go and tell them!` : `That is everything ${v.name} asked for. They will be glad to hear it next time.`, 3800); } }
    if (ch) soft(() => X.writeSave()); }

  /* ---- talking ---- */
  function hello(n, st, first, firstEver) { const v = n.v, Ls = v.lines || {}, c = G.clock || {}, key = v.id + ':' + n.vis.key;
    const left = n.vis.to - now(), len = n.vis.to - n.vis.from;
    if (left < Math.min(LEAVE_MS, len * .12)) return one(Ls.bye, key + ':bye') || one(Ls.idle, key) || 'Time I was going. Until next time!';
    if (firstEver) return arr(Ls.hello)[0] || `Hello! I'm ${v.name}.`;
    if (!first) { n.said++; return one(Ls.idle, key + ':i' + n.said, n.lastIdle) || one(Ls.hello, key) || '...'; }
    const wx = Ls.weather && (Ls.weather[c.weather] || Ls.weather[c.part]), pl = Ls.place && Ls.place[n.goal && n.goal.place];
    if (pl && rnd(key + ':pl') < .6) return one(typeof pl === 'string' ? [pl] : pl, key + ':p');
    if (wx && rnd(key + ':wx') < .6) return one(typeof wx === 'string' ? [wx] : wx, key + ':w');
    const lv = arr(Ls.level)[st.level - 1]; if (lv) return lv;
    const H = arr(Ls.hello); if (H.length < 2) return H[0] || 'Hello again!';
    return H[Math.min(H.length - 1, Math.max(1, Math.round((st.level - 1) / Math.max(1, maxLevel(v) - 1) * (H.length - 1))))];   // a warmer hello the better they know you
  }
  function saveNow() { soft(() => X.writeSave()); }
  function talk(n) {
    const v = n.v, st = rec(v.id), key = n.vis.key, firstEver = !st.met, first = st.lastDay !== key;
    if (firstEver) st.met = vdOf(now()); if (first) { st.visits = (st.visits || 0) + 1; st.lastDay = key; n.said = 0; }
    const was = st.level || 0; st.level = levelOf(v, st); if (first || st.level !== was) saveNow();
    let line = hello(n, st, first, firstEver); if (n.state === 'at' && n.act === 'sleep') line = '(yawns) ' + line;
    if (st.level > was && was > 0) line += '\n\n(You know ' + v.name + ' a little better now.)';
    menu(n, line);
  }
  function menu(n, line) {
    const v = n.v, st = rec(v.id), key = n.vis.key, B = [], due = giftsDue(v, st), a = st.ask && askRow(v, st.ask.id), K = a && ASK[a.kind];
    if (st.ask && !a) st.ask = null;                                // a request the data no longer has: quietly forgotten
    if (due.length) B.push({ t: '🎁 For me?', p: true, go: () => present(n, due[0]) });
    if (a) { const rdy = soft(() => K.ready(a, st), false); B.push({ t: rdy ? 'About your request…' : 'Your request?', p: rdy && !due.length, go: () => request(n) }); }
    else if (st.askDay !== key && arr(v.asks).some(q => q && ASK[q.kind])) B.push({ t: 'Can I help?', p: !due.length, go: () => { const q = chooseAsk(v, st, key); if (!q) return menu(n, one((v.lines || {}).idle, v.id) || 'Not today, thank you.'); st.ask = { id: q.id, n: 0, day: key }; saveNow(); request(n, true); } });
    if (arr(v.sells).some(itemInfo)) B.push({ t: 'Your wares', go: () => wares(n) });
    if (arr(v.story).length && st.level > 0) B.push({ t: 'Your story', go: () => story(n) });
    B.push({ t: 'Bye', p: B.length === 0 });
    X.say(`${v.name}  ${pips(v, st)}`, line, B, n); soft(() => X.AU.sfx('ui'));
  }
  function present(n, key) { const v = n.v, st = rec(v.id), it = giveItem(key);
    if (!arr(st.got).includes(key)) (st.got = arr(st.got)).push(key); saveNow();
    const best = arr(v.gifts).indexOf(key) === arr(v.gifts).length - 1 && arr(v.gifts).length > 1;
    menu(n, it ? (best ? `I have been keeping this for somebody I trust. ${it.name}. It is yours now.` : `I brought this along for you: ${it.name}. Something to remember me by.`) : 'I meant to bring you something, and I have left it on the ferry. Next time!'); }
  function request(n, fresh) {
    const v = n.v, st = rec(v.id), a = st.ask && askRow(v, st.ask.id); if (!a) return menu(n, 'Nothing just now, thank you.');
    const K = ASK[a.kind], rdy = soft(() => K.ready(a, st), false), tk = rdy ? soft(() => K.take(a, st), null) : null, B = [];
    /* storage at home is never looked in: when the very thing is there, a line says so */
    const atHome = !rdy && soft(() => { const q = X.save.store; if (!q) return false; if (a.kind === 'fish') return (q.f || []).some(x => X.BYID[x[0]] && fishOK(a, X.BYID[x[0]], x[1])); if (a.kind === 'find') return Object.keys(q.p || {}).some(id => X.FINDS[id] && findOK(a, X.FINDS[id])); return false; }, false);
    const text = (a.say || `Could you bring me ${K.say(a)}?`) + `\n\n(${v.name} would like: ${soft(() => K.say(a), 'something')}${progress(a, st)}.)` + (atHome ? '\n\ud83d\udce6 You have one in your storage at home.' : '');
    if (rdy) B.push({ t: tk ? `Give: ${tk.label}` : 'All done!', p: true, keep: !!(tk && tk.gold), go: () => { if (tk && tk.gold) { const b = [...document.querySelectorAll('#dBtns button')].find(e => e.textContent.startsWith('Give') || e.dataset.sure); if (b && !X.sure(b, 'Give the golden one?')) return; X.closeDialog(); } finish(n, a, tk); } });
    B.push({ t: rdy ? 'Not yet' : fresh ? "I'll see what I can do" : 'Still looking', p: !rdy, go: () => { if (!rdy && !fresh) return; } });
    X.say(`${v.name}  ${pips(v, st)}`, text, B, n);
  }
  /* One-off keepsakes that a first favour earns, besides the visitor's own gifts: { visitor id: [decor id, what they say] }.
     The Star Telescope is Cosimo's (the stargazer of meteor nights). Marked in save.gifts; someone who helped before this
     was written gets it the next time they play (catchUp). */
  const EXTRA = { cosimo: ['f_telescope', 'And this is for your own window. I have two, and only the one neck.'] };
  function extraGift(id, quiet) { const ex = EXTRA[id], s = X.save; if (!ex || !s || !(window.NN_DECORINFO && NN_DECORINFO.byId[ex[0]])) return ''; s.gifts = s.gifts || {}; const k = 'vis_' + ex[0]; if (s.gifts[k]) return '';
    s.gifts[k] = 1; soft(() => X.giveDecor(ex[0], 1, true)); const nm = NN_DECORINFO.byId[ex[0]].name; if (quiet) soft(() => X.toast(`🎁 ${((window.NN_VISITORS && arr(NN_VISITORS.roster).find(q => q && q.id === id)) || { name: 'A visitor' }).name} left something for your nook: ${nm}.`, 5200)); return `${ex[1]}\n(🎁 ${nm}, for your nook.)`; }
  function catchUp() { const s = X.save; if (!s || !s.vis) return; for (const id in EXTRA) { const st = s.vis[id]; if (st && arr(st.done).length) extraGift(id, true); } }
  function finish(n, a, tk) {
    const v = n.v, st = rec(v.id), key = n.vis.key; if (tk) soft(() => tk.go());
    if (!arr(st.done).includes(a.id)) (st.done = arr(st.done)).push(a.id); st.fav = Math.max(st.fav || 0, arr(st.done).length - 1) + 1; st.ask = null; st.askDay = key;
    const was = st.level; st.level = levelOf(v, st); let line = a.thanks || 'Thank you! That is just what I was hoping for.';
    const due = giftsDue(v, st), g0 = arr(v.gifts)[0];
    if (due.includes(g0) && itemInfo(g0)) { const it = giveItem(g0); st.got = arr(st.got); st.got.push(g0); line += `\n\nPlease, take this: ${it.name}.`; }
    else { const sh = THANKS[0] + THANKS[1] * st.level; soft(() => X.wallet.earn(sh, 'favour')); line += `\n\n(${v.name} gave you 🐚 ${sh}.)`; soft(() => X.AU.sfx('coin')); }
    if (st.level > was) line += `\n(You know ${v.name} a little better now.)`;
    { const ex = extraGift(v.id); if (ex) line += `\n\n${ex}`; }
    saveNow(); X.emit('visitor', 'helped', v.id, a.id); menu(n, line);
  }
  function story(n) { const v = n.v, st = rec(v.id), S = arr(v.story);
    X.openPanel(`${v.name}'s story`, null, 'vstory', () => `<div class="vis"><div class="vis-head"><b>${esc(v.name)}</b> the ${esc(v.animal || 'traveller')}<span class="vis-pips" aria-label="Friendship ${st.level} of ${maxLevel(v)}">${pips(v, st)}</span><small>${esc(v.about || '')}</small></div>` +
      S.map((p, i) => i < st.level ? `<p class="vis-story">${esc(p)}</p>` : `<p class="vis-story lock">· · ·<small>${i === st.level ? 'There is more to hear, when you know each other better.' : ''}</small></p>`).join('') +
      `<small class="vis-fine">Friendship grows each visit you stop to talk, and faster when you help with a request.</small></div>`, () => {}); }
  function wares(n) { const v = n.v;
    const render = () => { const rows = arr(v.sells).map(itemInfo).filter(Boolean);
      return `<div class="vis"><div class="vis-head"><b>${esc(v.name)}'s wares</b><small>Only here while ${esc(v.name)} is on the island. They come back when ${esc(v.name)} does.</small></div>` + rows.map(it => { const pic = soft(() => window.NNShops && NNShops.picture ? NNShops.picture(it.key) : '', ''), have = it.owned > 0, can = it.price != null && X.wallet.canPay(it.price) && !(have && it.once);
        return `<div class="row vis-item">${pic ? `<img class="vis-pic" alt="" src="${pic}">` : '<span class="vis-pic"></span>'}<div class="grow"><b>${esc(it.name)}</b><small>${esc(it.what || (it.type === 'wear' ? 'Something to wear.' : 'Something for your nook.'))}${have ? ` <i>You have ${it.once ? 'this' : it.owned}.</i>` : ''}</small></div>` +
          (have && it.once ? '<span class="vis-own">Yours</span>' : `<button class="btn p" data-vbuy="${esc(it.key)}"${can ? '' : ' disabled'}>${it.price == null ? '…' : X.wallet.label(it.price)}</button>`) + '</div>'; }).join('') + '</div>'; };
    X.openPanel(`${v.name}'s wares`, null, 'vwares', render, (e, rerender) => { const b = e.target.closest('[data-vbuy]'); if (!b) return; const key = b.dataset.vbuy, it = itemInfo(key); if (!it || it.price == null || !arr(v.sells).includes(key) || (it.owned && it.once)) return;
      if (!X.wallet.pay(it.price, 'visitor', b)) return; giveItem(key); saveNow(); X.emit('bought', key); X.emit('visitor', 'bought', v.id, key); rerender(); }); }

  /* ================= 5. the board, the map, the notebook ================= */
  const dueSay = d => d <= 0 ? 'later today' : d === 1 ? 'tomorrow' : d < 14 ? `in ${d} days` : `in about ${Math.round(d / 7)} weeks`;
  const untilSay = o => { const d = vdOf(o.to - 1) - vdOf(now()), h = (o.to - now()) / 3600000; return h < 1.5 ? 'leaving on the next ferry' : d <= 0 ? 'here until tonight\u2019s ferry' : d === 1 ? 'here until tomorrow' : `here for ${d} more days`; };
  const lovesSay = v => v.speciality ? `someone who loves ${v.speciality}` : 'a traveller';
  const KIND_NOTE = { holiday: 'A holiday guest', season: 'A guest of the season', weekend: 'The weekend trader', event: 'A guest for the occasion' };
  function boardHTML() {
    const here = today(), nx = soft(() => next(0), []).filter(o => o.days <= 30).slice(0, 3);
    let h = '<div class="vis vis-board"><div class="sec">On the island</div>';
    if (!here.length) h += '<p class="vis-none">Nobody from away today. The inn is quiet.</p>';
    for (const o of here) { const v = o.v, st = rec(v.id, true), hs = [...new Set(hauntsOf(v).map(placeSay))];
      h += `<div class="row vis-item"><div class="grow"><b>${esc(v.name)}</b> the ${esc(v.animal || 'traveller')}${st && st.met ? `<span class="vis-pips">${pips(v, st)}</span>` : ''}<small>${esc(v.about || '')}</small>` +
        `<small>Staying at the Driftwood Inn, ${untilSay(o)}.${hs.length ? ` Likes ${esc(hs.slice(0, 4).join(', '))}.` : ''}</small></div></div>`; }
    h += '<div class="sec">Expected</div>';
    if (!nx.length) h += '<p class="vis-none">No ferries on the chalkboard yet.</p>';
    for (const o of nx) { const st = rec(o.id, true), who = st && st.met ? `${esc(o.v.name)} the ${esc(o.v.animal || 'traveller')}` : (KIND_NOTE[o.kind] ? KIND_NOTE[o.kind] + ': ' : '') + esc(lovesSay(o.v)); h += `<p class="vis-due">⛴️ <b>${who.charAt(0).toUpperCase() + who.slice(1)}</b> is due ${dueSay(o.days)}.</p>`; }
    return h + '<small class="vis-fine">Visitors wander. Finding them is part of the fun.</small></div>';
  }
  function openBoard() { if (!welcomed()) return false; X.openPanel('Ferry arrivals', null, 'vboard', boardHTML, () => {}); return true; }
  /* one plain sentence for the notebook's This week row ('' when there is nothing worth saying) */
  function line() { if (!welcomed()) return ''; const here = today(); if (here.length) return here.map(o => { const st = rec(o.id, true); return st && st.met ? `${o.v.name} the ${o.v.animal || 'traveller'} is visiting, ${untilSay(o)}` : `A visitor is on the island: ${lovesSay(o.v)}`; }).join('. ') + '.';
    const nx = soft(() => next(1), [])[0]; if (!nx || nx.days > 3) return ''; const st = rec(nx.id, true); return `The next ferry brings ${st && st.met ? nx.v.name : lovesSay(nx.v)}, ${dueSay(nx.days)}.`; }
  function boardSpot() { const g = ((window.NNBuildings && NNBuildings.greeters) || []).find(q => q.key === 'ferry'); return g ? { x: g.x + 1.05, z: g.z - .35 } : null; }   // where you stand to read the chalk timetable on the ticket hut (the hut stands behind Skipper Gus)
  function interact() {
    if (!G || G.area !== 'island' || G.interior || !welcomed()) return null;
    /* while the Big One is out or being fought, the pier end belongs to casting and "Help reel!": no Talk there */
    { const big = soft(() => window.NNSocial && NNSocial.bigBusy ? NNSocial.bigBusy() : null, null); if (big && Math.hypot(G.px - big.x, G.pz - big.z) < BIG_CLEAR) return null; }
    let best = null, bd = TALK_R; for (const n of nodes) { if (n.far || n.grow < 1 || Math.abs(n.g.position.x - G.px) > TALK_R) continue; const d = Math.hypot(n.g.position.x - G.px, n.g.position.z - G.pz); if (d < bd) { bd = d; best = n; } }
    if (best) { let other = 1e9;                                    // an islander or a keeper who stands nearer keeps the button
      for (const q of (window.NNBuildings && NNBuildings.greeters) || []) other = Math.min(other, Math.hypot(q.x - G.px, q.z - G.pz));
      for (const q of X.npcs || []) if (q.scene === X.island && q.g) other = Math.min(other, Math.hypot(q.g.position.x - G.px, q.g.position.z - G.pz));
      if (other >= bd || other > 2.5) return { label: 'Talk', go: () => talk(best) }; }
    const b = boardSpot(); if (b && Math.abs(b.x - G.px) < 1 && Math.hypot(b.x - G.px, b.z - G.pz) < 1) return { label: 'Read', go: openBoard };
    return null;
  }
  function marks(m) { for (const n of nodes) { const st = rec(n.id, true); if (st && st.lastDay === n.vis.key) m.push({ x: n.g.position.x, z: n.g.position.z, i: '🧳', n: n.name, s: .9 }); } }   // only once you have found them today
  function onPhoto() { if (!G || !G.photo || G.area !== 'island') return; for (const n of nodes) if (!n.far && n.g.visible && Math.hypot(n.g.position.x - G.px, n.g.position.z - G.pz) < PHOTO_R && X.seen(n.g.position.x, n.g.position.z, 0)) track('photo', n.id); }

  /* ---- saves: two devices' memories of the same visitors become one ---- */
  function merge(out, a, b) {
    const A = (a && a.vis) || null, Bv = (b && b.vis) || null; if (!A && !Bv) return; const o = {}, U = (x, y) => [...new Set([...arr(x), ...arr(y)])];
    for (const id of new Set([...Object.keys(A || {}), ...Object.keys(Bv || {})])) { const p = (A && A[id]) || {}, q = (Bv && Bv[id]) || {}, r = {};
      r.met = p.met && q.met ? Math.min(p.met, q.met) : p.met || q.met || 0; r.visits = Math.max(p.visits || 0, q.visits || 0); r.lastDay = Math.max(p.lastDay || 0, q.lastDay || 0); r.level = Math.max(p.level || 0, q.level || 0);
      r.done = U(p.done, q.done); r.got = U(p.got, q.got); const ad = Math.max(p.askDay || 0, q.askDay || 0); if (ad) r.askDay = ad; const fv = Math.max(p.fav || 0, q.fav || 0, r.done.length); if (fv) r.fav = fv;
      let k = null; for (const s of [p.ask, q.ask]) if (s && s.id && (!k || (s.day || 0) > (k.day || 0) || ((s.day || 0) === (k.day || 0) && s.id === k.id && (s.n || 0) > (k.n || 0)))) k = s;
      r.ask = k && !(ad && ad >= (k.day || 0)) ? { id: k.id, n: k.n || 0, day: k.day || 0 } : null;   // a request finished on the other device stays finished
      o[id] = r; }
    out.vis = o;
  }

  /* ---- for tests ---- */
  function sim(days, from) { const d0 = from == null ? vdOf(now()) : from, cnt = [0, 0, 0], last = {}, gaps = {}, seen = {}; let minGap = 1e9, noneRun = 0, noneMax = 0;
    for (let d = d0; d < d0 + days; d++) { const ids = new Set(); for (const hh of [1, 7, 13, 19]) for (const o of at(vdStart(d) + hh * 3600000)) ids.add(o.id); const reg = regularAt(vdStart(d) + DAY / 2);
      cnt[Math.min(2, ids.size)]++; if (ids.size) noneRun = 0; else noneMax = Math.max(noneMax, ++noneRun);
      for (const id of ids) seen[id] = (seen[id] || 0) + 1;
      if (reg) { if (last[reg.id] != null && d - last[reg.id] > 1) { const gp = d - last[reg.id]; minGap = Math.min(minGap, gp); gaps[reg.id] = Math.max(gaps[reg.id] || 0, gp); } last[reg.id] = d; } }
    const hrs = [0, 0, 0]; for (let h = 0; h < days * 24; h += 2) hrs[Math.min(2, at(vdStart(d0) + h * 3600000).length)]++; const HN = days * 12, pc = n => Math.round(n / HN * 100);
    return { days, time: { none: pc(hrs[0]), one: pc(hrs[1]), two: pc(hrs[2]) }, none: cnt[0], one: cnt[1], two: cnt[2], minGap: minGap === 1e9 ? null : minGap, longestGap: gaps, longestNone: noneMax, daysSeen: seen }; }

  window.NNVisitors = {
    today, next, isHere, line, merge, openBoard, at, clockAt, holidayDay,
    whenKind(kind, def) { WHEN[kind] = def; castMemo = null; rotaMemo = null; }, askKind(kind, def) { ASK[kind] = def; }, eventKind(name, def) { EVENTS[name] = def; evMemo.clear(); },
    init(x) {
      X = x; G = X.G; if (!W || !T || !W.merge) return;
      X.hooks.update.push(update); X.hooks.interact.unshift(interact); X.hooks.marks.push(marks);
      X.on('caught', (f, cm, gold) => track('caught', f, cm, gold)); X.on('foundme', f => track('found', f));
      X.on('ready', () => { const go = () => { if (!G.started) { setTimeout(go, 4000); return; } soft(catchUp); }; setTimeout(go, 9000); });
      document.addEventListener('click', e => { if (e.target && e.target.closest && e.target.closest('#phSnap')) soft(onPhoto); }, true);
      const B = window.NNBuildings;
      if (B && B.setTalk) {
        B.setTalk('ferry', () => { if (!welcomed()) return null; const here = today(), nx = soft(() => next(1), [])[0];
          return { line: here.length ? `Ahoy. The ferry is running again, and ${here.length > 1 ? 'two came' : 'one came'} ashore with her. It is all on the chalkboard.` : nx && nx.days <= 3 ? `Ahoy. Nobody ashore today, but the bell will ring ${dueSay(nx.days)}. Have a look at the chalkboard.` : 'Ahoy. The ferry is running again. Quiet today: the chalkboard says who is due.', buttons: [{ t: 'Arrivals board', p: true, go: openBoard }] }; });
        B.setTalk('inn', () => { if (!welcomed()) return null; const here = today(); if (!here.length) return { line: 'The beds are aired and the kettle is on, dear. No guests today, but the ferry brings somebody most days.', buttons: [] };
          const who = here.map(o => { const st = rec(o.id, true); return st && st.met ? o.v.name : 'a guest from across the sea'; }).join(' and '); return { line: `We have company, dear: ${who} ${here.length > 1 ? 'are' : 'is'} staying with us. Out and about by day, I should think, and back here when it rains or gets dark.`, buttons: [] }; });
      }
      X.on('room', () => { syncT = 0; });
    },
    dbg: Object.assign(dbg, { sim, nodes, plan, tick: dt => update(dt), spotFor, extraGift, catchUp, route, critter, rota: d => rota(d), rec: id => rec(id), levelOf, talk: id => { const n = nodes.find(q => q.id === id); if (n) talk(n); return !!n; }, sync: () => { syncT = 0; todayMemo = null; sync(); return nodes.map(n => n.id); },
      reset() { for (const n of nodes.slice()) dropNode(n); castMemo = null; rotaMemo = null; todayMemo = null; known = null; spotMemo.clear(); evMemo.clear(); }, track, ANIMALS, ASK, WHEN, EVENTS, EPOCH, vdOf, vdStart })
  };
})();
