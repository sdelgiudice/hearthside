'use strict';
/* ============ Guests: visitors, their needs and thoughts, plus shops, restrooms and path items ============
   Owns park.guests = { total, todayVisitors, todayLeft, todayRated, todayHappy, todaySpend, sales, cogs, turned, turnedDay, injured, wom,
                        history: [{day, visitors, happy, spend}] (last 56 days), litter: [tileIndex…] }
   Individual guests are not saved: a reopened park fills up again from the gate.
   Guest needs are "how satisfied" (1 = fine, 0 = desperate). See docs/API.md for the module contract.

   How it works (v2 balance):
   - Arrivals per game hour (gates open, 8:00–16:30, busiest before noon, a trickle after 14:30):
       draw  = 4.75 × species^0.75 + 0.11 × min(animals, 60)              (variety first, with diminishing returns)
       rate  = draw × (0.45 + 0.25 × stars) × (1 + fame / 600)
               × price (1.3 − 0.3 × fee / fair fee, kept within 0.7–1.3)
               × word of mouth (0.7 + 0.5 × yesterday's average happiness, kept within 0.8–1.15)
               × season (spring 1, summer 1.2, autumn 0.85, winter 0.55) × 1.25 with Advertising, × time-of-day curve.
     A full day is worth about 5.5 hours of that rate. A zoo with no animals gets two or three curious visitors a day,
     who leave at once. Fair entry fee = $17 + $2.50 × stars + $0.30 × species (max 30). Above 1.15 × fair, some turn
     back at the gate and the rest stay a bit grumpy all day; at 0.8 × fair or less it's a bargain.
     When the park is at its on-screen guest cap (130 desktop, 70 phone), extra visitors still buy a ticket and spend
     what yesterday's average guest left in the shops (they are just not drawn), so phones and laptops earn the same.
   - Happiness (0–1) follows: 0.15 + 0.50 × fun + 0.25 × needs + surroundings + mood − 0.09 for each of food, drink
     and restroom they can't find. What counts for the day is how they felt when they decided to go home.
       fun: starts at 0.3. Each NEW species seen adds 0.05 + 0.01 × appeal (more for happy animals); watching animals
            tops it up to a ceiling of 0.56 + 0.04 × species seen (lower if the animals look unhappy); it fades 0.04
            an hour. A path within 3 tiles of an enclosure shows guests every animal living in it.
       needs: food, drink, restroom, energy; each counts in full above half, so only real shortfalls hurt.
       surroundings: litter nearby (down to −0.2), plants and paved paths (up to +0.1), dark paths at dusk.
       mood: short-lived bumps (bargains, pricey stands, long lines, cute babies, sad animals…).
   - A visit lasts about 4–5 game hours plus 0.3 for each enclosure there is to see (up to 8), then the walk out.
     Guests tour the nearest enclosure they haven't seen yet, top up at stands they pass, and walk ~2.5 tiles a second.
     Needs fade per game hour: food 0.11, drink 0.16 (0.2 in summer), restroom 0.09 (+0.15 per drink),
     energy 0.08 (seniors 0.12, kids 0.06): about one meal, one or two drinks and one restroom trip per visit.
   - Stands serve a few guests at a time (3 per kiosk, 5 per restroom, 4 per gift shop); busy stands make lines, so a
     bigger crowd needs more stands. Each sale costs supplies ("cost of each sale").
   - Price feelings: up to 0.8 × fair = a bargain, up to 1.2 × = fair, above = too high (some walk away).

   v3 (rides, shows, viewing towers, weather, glass walls, hardcore):
   - Attractions come from CC.attractions (docs/API.md). Saved here: park.guests.attr = { id: { today, total, income,
     earned, k, d } }, plus rideInc/showInc/rideN (today), scare, wishN, nudged.
     A guest picks one when they want fun (fun under 0.8) or it shows a species they haven't seen. Each guest does at
     most 0, 1 or 2 paid rides or shows per visit (25% / 50% / 25%), which keeps ride money a nice extra: about
     $3–5 per visitor at fair prices next to roughly $25 from the gate and shops. Viewing towers don't count.
     Fair price = $1.50 + $20 × fun + $0.40 × species on show (up to 10), × 1.15 for shows; refusals work like shops.
     Ride fun also lifts the guest's fun ceiling a little (half of it, up to +0.2), so it isn't lost at the next fence.
   - Weather (CC.weather, optional): arrivals × guestFactor(); outdoors in rain or snow −0.04 happiness (storm −0.06,
     heat −0.02), guests top up at stands sooner and pick rides and shows more, towers less.
   - Fences with a `view` value (glass 1.3) multiply the appeal of the animals behind them (best fence of the enclosure).
   - Hardcore: a bite from a loose dangerous animal sends the guest home hurt: $250 to make it right ($600 for a VIP
     critic), −2 fame, and a "scare" (+0.06 each, max 0.3) that trims arrivals and arriving mood and halves each day.

   v4 (guest types, guards, tour guides, late opening, underwater tunnels). Saved: park.guests.late (bool, old saves: off),
   plus napN and nudged.late (the one-time "open late" hint).
   - Guest types (GT below): kid, adult, senior, dino (dino nerd), creature (creature collector), and the VIP critic.
     Who arrives follows what the zoo offers (weights, then shared out): kid 24 (+5 with a ride, +2 with a treat cart),
     adult 34, senior 16 (+2 with 4 benches, +2 with 2 info signs), dino nerd and creature collector 5 + 30 × that
     theme's share of your species each (3 when you have none). After 18:00 kids ×0.5 and seniors ×0.6.
     Types change what guests ask for much more than what they spend: pocket money kid $16–34, adult $25–75,
     senior $35–90, nerds $28–78; patience in lines 3 / 4 / 6 / 4 tries; kids take more rides and treats, seniors fewer
     rides and bigger donations (×1.4), nerds buy more plush toys. Their favourite theme counts ×1.6 (others ×0.85) and
     lifts their fun ceiling (+0.035 per favourite kind seen, up to +0.1; −0.06 with none).
   - Guards (CC.staff.guardNear, world coordinates): no vandalism and no angry littering within 6 tiles, dropped
     wrappers halved, and in hardcore a guard nearby stops 60% of bites.
   - Tour guides (CC.staff.guides, matched by encId): watching an enclosure with a guide gives mood +0.05, fun +0.04,
     fun ceiling +0.03 (twice per visit at most) and +$1.50 per guided stop at the donation box.
   - Late opening: closeHour() is 18 or 22; last entry is 1.5 hours before. Evening arrivals (16:30–20:30) run at
     0.06 + 0.06 × night species (up to 3) of the morning rate: about +4% visitors with no night animals, +17% with three.
     After 19:00 a lamp within 3 tiles gives +0.03 happiness and an unlit path −0.06 (−0.03 at dusk, as before).
     A sleeping animal counts ×0.4, a night animal awake after dark ×1.3, a themed home ×1.15, a tunnel tank ×1.15.
   - Paid viewing attractions (underwater tunnels): the fair price is the attraction's own `fair` (whole dollars); a paid
     look without one is worth half a ride with the same fun. A free viewing tower is unchanged (fair only when free).
     Paid looks count toward the guest's 0–2 paid rides and shows, and refusals work like rides. */
(function () {
  const N = CC.N, S = CC.state, W = CC.world, T = CC.terrain;
  const DX = [1, -1, 0, 0], DZ = [0, 0, 1, -1];
  const HOURS = () => CC.HOUR_SECONDS || 6;
  const rnd = Math.random, pick = a => a[(rnd() * a.length) | 0];
  const absHour = p => (p.day - 1) * 24 + p.hour;
  const BIN_CAP = 30, LITTER_MAX = 160, ROAD_END = 73;

  /* ====================================================================================
     Buildings and path items
     ==================================================================================== */
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const Cy = (rt, rb, h, s = 8) => new THREE.CylinderGeometry(rt, rb, h, s);
  const Sp = (r, ws = 8, hs = 6) => new THREE.SphereGeometry(r, ws, hs);
  const Hemi = r => new THREE.SphereGeometry(r, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2);
  const Co = (r, h, s = 8) => new THREE.ConeGeometry(r, h, s);
  const geoCache = {};
  const lpGeo = (key, build) => geoCache[key] || (geoCache[key] = CC.lowpoly.merge(build(CC.lowpoly.part)));
  function tilt(m, on) { if (!m) return; m.rotation.z = on ? .42 : 0; m.position.y = on ? -.06 : 0; m.position.x = on ? .08 : 0; }
  function lpModel(key, build, obj, extra) {
    const g = new THREE.Group(); g.add(new THREE.Mesh(lpGeo(key, build), CC.lowpoly.mat));
    if (extra) extra(g, obj);
    if (obj && obj.s && obj.s.broken && !obj.ghost) tilt(g, true);
    return g;
  }
  // striped awning: front edge (+z) lower, with little scallops
  function awning(p, w, d, y, z, c1, c2, n = 6) {
    const out = [], sw = w / n, a = .38;
    for (let i = 0; i < n; i++) {
      const c = i % 2 ? c2 : c1, x = -w / 2 + sw * (i + .5);
      out.push(p(B(sw, .05, d).rotateX(a), c, x, y, z));
      out.push(p(Co(sw * .5, .12, 4).rotateX(Math.PI), c, x, y - Math.sin(a) * d / 2 - .07, z + Math.cos(a) * d / 2));
    }
    return out;
  }
  // a little food kiosk, 1×1, serving hatch at the front
  const booth = (p, c, dark, a1, a2) => [
    p(B(.9, .72, .55), c, 0, .36, .12), p(B(.98, .06, .64), '#f2e6c8', 0, .75, .14), p(B(.92, .1, .02), '#ffffff', 0, .52, .4),
    p(B(.92, 1.45, .28), dark, 0, .72, -.3),
    p(B(.07, .72, .07), '#7a4e28', -.42, 1.12, .36), p(B(.07, .72, .07), '#7a4e28', .42, 1.12, .36),
    p(B(.98, .08, .8), dark, 0, 1.5, .02),
    ...awning(p, 1, .36, 1.45, .55, a1, a2),
    p(Cy(.04, .04, .35, 5), '#555555', 0, 1.7, -.15),
  ];
  const burgerSign = (p, y, z) => [
    p(Cy(.3, .27, .1, 10), '#d9a05a', 0, y, z), p(Cy(.33, .33, .08, 10), '#6b3a1e', 0, y + .09, z),
    p(B(.5, .03, .5).rotateY(.4), '#f4c430', 0, y + .145, z), p(Cy(.34, .34, .03, 10), '#5fb83a', 0, y + .17, z),
    p(Hemi(.3), '#e0a860', 0, y + .19, z, 1, .75, 1),
    p(Sp(.03, 4, 3), '#fff6d8', .1, y + .38, z + .1), p(Sp(.03, 4, 3), '#fff6d8', -.09, y + .39, z + .06), p(Sp(.03, 4, 3), '#fff6d8', .02, y + .41, z - .08),
  ];
  const sodaSign = (p, y, z) => [
    p(Cy(.22, .15, .55, 10), '#e8481c', 0, y + .27, z), p(Cy(.215, .19, .14, 10), '#ffffff', 0, y + .32, z),
    p(Cy(.25, .25, .05, 10), '#f2f2f2', 0, y + .57, z), p(Cy(.03, .03, .42, 5).rotateZ(-.3), '#f4c430', .07, y + .76, z),
  ];
  const pizzaSign = (p, y, z) => {
    const r = .42, pep = (x, yy) => p(Cy(.06, .06, .03, 7).rotateX(Math.PI / 2), '#c0392b', x, yy, z + .05);
    return [p(Cy(r, r, .07, 3).rotateX(Math.PI / 2), '#f4c430', 0, y + r, z), p(B(r * 1.73, .1, .1), '#c98a3a', 0, y + r * 1.5, z),
      pep(-.11, y + r * 1.2), pep(.11, y + r * 1.25), pep(0, y + r * .85)];
  };
  const MODELS = {
    burger: p => [...booth(p, '#d9822b', '#b8662a', '#e8481c', '#ffffff'), ...burgerSign(p, 1.92, -.15)],
    drinks: p => [...booth(p, '#2f7fd0', '#235f9c', '#2f7fd0', '#ffffff'), ...sodaSign(p, 1.86, -.15)],
    pizza: p => [...booth(p, '#3f8f2f', '#2f6b22', '#e8481c', '#ffffff'), ...pizzaSign(p, 1.86, -.15)],
    icecream: p => [
      p(B(.8, .45, .5), '#fbe3ec', 0, .52, 0), p(B(.84, .08, .54), '#ff8fb8', 0, .78, 0), p(B(.84, .06, .54), '#ff8fb8', 0, .3, 0),
      p(Cy(.17, .17, .06, 8).rotateZ(Math.PI / 2), '#333333', -.43, .17, 0), p(Cy(.17, .17, .06, 8).rotateZ(Math.PI / 2), '#333333', .43, .17, 0),
      p(B(.05, .05, .4), '#aaaaaa', .5, .7, 0),
      p(Cy(.025, .025, 1.1, 5), '#dddddd', .25, 1.3, -.12), p(Co(.6, .28, 8), '#ff8fb8', .25, 1.9, -.12), p(Co(.3, .16, 8), '#ffffff', .25, 2.02, -.12),
      p(Co(.13, .38, 8).rotateX(Math.PI), '#d9a05a', -.2, 1.02, .05), p(Sp(.15, 7, 5), '#ff9fc0', -.2, 1.28, .05),
      p(Sp(.13, 7, 5), '#9fe0b8', -.2, 1.45, .05), p(Sp(.04, 4, 3), '#c0392b', -.2, 1.6, .05),
    ],
    giftshop: p => [
      p(B(1.8, 1.2, 1.6), '#9b59d0', 0, .6, -.1), p(B(1.9, .1, 1.7), '#6f3aa0', 0, 1.25, -.1),
      p(Co(1.35, .75, 4).rotateY(Math.PI / 4), '#f4c430', 0, 1.68, -.1),
      p(B(.42, .75, .05), '#6b3a1e', 0, .375, .72), p(B(.5, .4, .05), '#bfe6ff', -.58, .72, .72), p(B(.5, .4, .05), '#bfe6ff', .58, .72, .72),
      ...awning(p, 1.8, .35, 1.12, .86, '#ff8fb8', '#ffffff', 8),
      // a giant plush bear sitting on the roof
      p(Sp(.3, 8, 6), '#b07a4a', 0, 2.22, 0, 1, 1.05, .9), p(Sp(.22, 8, 6), '#b07a4a', 0, 2.66, .05),
      p(Sp(.08, 6, 4), '#b07a4a', -.16, 2.84, .05), p(Sp(.08, 6, 4), '#b07a4a', .16, 2.84, .05),
      p(Sp(.09, 6, 4), '#f2d2b0', 0, 2.62, .24), p(Sp(.035, 4, 3), '#222222', 0, 2.66, .32),
      p(Sp(.03, 4, 3), '#222222', -.08, 2.72, .24), p(Sp(.03, 4, 3), '#222222', .08, 2.72, .24),
      p(B(.22, .07, .06), '#e8481c', 0, 2.46, .2), p(Sp(.1, 6, 4), '#b07a4a', -.28, 2.2, .15), p(Sp(.1, 6, 4), '#b07a4a', .28, 2.2, .15),
    ],
    restroom: p => {
      const c = '#2f6fd0', out = [
        p(B(1.8, 1.1, .8), '#5ab0b8', 0, .55, -.05), p(B(1.95, .12, .95), '#3a6f78', 0, 1.16, -.05),
        p(B(.34, .75, .04), '#2a4f5a', -.5, .375, .36), p(B(.34, .75, .04), '#2a4f5a', .5, .375, .36),
        p(B(.26, .3, .02), c, -.5, .9, .355), p(B(.26, .3, .02), c, .5, .9, .355),
        p(Sp(.045, 5, 4), '#ffffff', -.5, .97, .37), p(B(.08, .14, .02), '#ffffff', -.5, .86, .37),
        p(Sp(.045, 5, 4), '#ffffff', .5, .97, .37), p(Co(.07, .16, 4), '#ffffff', .5, .85, .37),
        p(B(.12, .5, .08), '#3a6f78', 0, 1.42, 0), p(B(.8, .4, .06), '#ffffff', 0, 1.65, 0),
        p(B(.045, .24, .02), c, .08, 1.65, .04), p(B(.16, .045, .02), c, .15, 1.76, .04), p(B(.16, .045, .02), c, .15, 1.54, .04),
      ];
      [-.29, -.22, -.15, -.08].forEach((x, i) => out.push(p(B(.045, .26, .02).rotateZ(i % 2 ? -.3 : .3), c, x, 1.65, .04)));
      return out;
    },
    bench: p => [
      p(B(.8, .06, .3), '#a06a38', 0, .32, .02), p(B(.8, .22, .05), '#a06a38', 0, .52, -.14),
      p(B(.06, .32, .28), '#444444', -.34, .16, 0), p(B(.06, .32, .28), '#444444', .34, .16, 0),
    ],
    bin: p => [
      p(Cy(.17, .15, .5, 8), '#3f8f2f', 0, .25, 0), p(Cy(.175, .175, .06, 8), '#2f6b22', 0, .2, 0),
      p(Cy(.19, .19, .06, 8), '#2f6b22', 0, .53, 0), p(Sp(.05, 5, 3), '#2f6b22', 0, .57, 0),
    ],
    lamp: p => [
      p(Cy(.12, .14, .12, 6), '#2f2f38', 0, .06, 0), p(Cy(.04, .05, 1.5, 6), '#2f2f38', 0, .8, 0),
      p(B(.24, .04, .24), '#2f2f38', 0, 1.5, 0), p(Co(.2, .16, 4).rotateY(Math.PI / 4), '#2f2f38', 0, 1.82, 0),
    ],
    infosign: p => [
      p(B(.06, .8, .06), '#6b4a2a', -.27, .4, 0), p(B(.06, .8, .06), '#6b4a2a', .27, .4, 0),
      p(B(.74, .5, .04).rotateX(-.25), '#6b4a2a', 0, .78, -.01), p(B(.66, .42, .04).rotateX(-.25), '#f4c430', 0, .78, .02),
      p(Sp(.07, 6, 4), '#6b3a1e', 0, .74, .06, 1, .8, .5),
      p(Sp(.035, 5, 3), '#6b3a1e', -.08, .84, .04), p(Sp(.035, 5, 3), '#6b3a1e', 0, .87, .035), p(Sp(.035, 5, 3), '#6b3a1e', .08, .84, .04),
    ],
    donation: p => [
      p(B(.3, .6, .3), '#b79a6a', 0, .3, 0), p(B(.36, .04, .36), '#8a6a3a', 0, .61, 0),
      p(B(.34, .34, .34), '#bfe6ff', 0, .8, 0), p(B(.28, .1, .28), '#f4c430', 0, .68, 0), p(B(.14, .02, .04), '#333333', 0, .98, 0),
      p(Sp(.055, 5, 4), '#e8481c', -.04, .45, .16), p(Sp(.055, 5, 4), '#e8481c', .04, .45, .16), p(Co(.075, .1, 4).rotateX(Math.PI), '#e8481c', 0, .39, .16),
    ],
  };
  // lamp glass glows at night (one shared material for all lamps)
  let lampMat = null, lampGeo = null;
  const lampGlow = g => {
    if (!lampMat) { lampMat = new THREE.MeshBasicMaterial({ color: 0xe8e0b0 }); lampGeo = new THREE.BoxGeometry(.2, .24, .2); }
    const m = new THREE.Mesh(lampGeo, lampMat); m.position.y = 1.64; g.add(m);
  };

  const DEFS = [
    { id: 'burger', name: 'Burger stand', cost: 1200, upkeep: 90, tag: 'food', desc: 'Big juicy burgers. Hungry guests line up here.',
      state: { price: 5, sold: 0, rev: 0 }, gu: { need: 'hunger', fair: 5, cogs: 2.2, fill: .75, hours: .18, item: 'burger', cap: 3 } },
    { id: 'drinks', name: 'Drink stand', cost: 900, upkeep: 60, tag: 'drink', desc: 'Ice-cold sodas for thirsty guests.',
      state: { price: 3, sold: 0, rev: 0 }, gu: { need: 'thirst', fair: 3, cogs: 1.2, fill: .8, hours: .1, item: 'soda', cap: 3 } },
    { id: 'restroom', name: 'Restrooms', cost: 1500, upkeep: 70, tag: 'restroom', size: [2, 1], desc: 'Every zoo needs them. Guests get very cranky without.',
      state: { price: 0, sold: 0, rev: 0 }, gu: { need: 'bathroom', fair: 1, cogs: .2, fill: 1, hours: .15, item: 'restroom visit', cap: 5 } },
    { id: 'icecream', name: 'Ice cream cart', cost: 1000, upkeep: 45, tag: 'food', research: 'food_more', desc: 'A sweet treat. Makes guests a little happier, especially in summer.',
      state: { price: 3, sold: 0, rev: 0 }, gu: { need: 'treat', fair: 3, cogs: 1.2, fill: .3, fun: .04, hours: .1, item: 'ice cream', cap: 3 } },
    { id: 'pizza', name: 'Pizza stand', cost: 1400, upkeep: 90, tag: 'food', research: 'food_more', desc: 'Cheesy slices. Fills guests up more than a burger.',
      state: { price: 6, sold: 0, rev: 0 }, gu: { need: 'hunger', fair: 6, cogs: 2.6, fill: .95, hours: .2, item: 'pizza slice', cap: 3 } },
    { id: 'giftshop', name: 'Gift shop', cost: 2500, upkeep: 100, tag: 'gift', size: [2, 2], research: 'gift_shop', desc: 'Plush toys of your residents. Happy guests buy one on the way out.',
      state: { price: 12, sold: 0, rev: 0 }, gu: { need: 'gift', fair: 12, cogs: 6.5, fill: 0, hours: .35, item: 'plush toy', cap: 4 } },
    { id: 'bench', name: 'Bench', cost: 60, upkeep: 2, path: true, desc: 'A place to rest tired feet. Seniors love them.', state: {}, gu: { need: 'energy' } },
    { id: 'bin', name: 'Trash can', cost: 40, upkeep: 2, path: true, desc: 'Guests drop less litter when one is nearby.', state: { fill: 0 } },
    { id: 'lamp', name: 'Lamp post', cost: 50, upkeep: 2, path: true, desc: 'Lights the paths at dusk. Guests like a well-lit park.', state: {}, extra: lampGlow },
    { id: 'infosign', name: 'Info sign', cost: 80, upkeep: 1, path: true, desc: 'Put it near an enclosure. Guests learn fun facts and donate more.', state: {} },
    { id: 'donation', name: 'Donation box', cost: 150, upkeep: 1, path: true, desc: 'Put it near enclosures. Happy guests drop in some cash.', state: { today: 0 } },
  ];
  for (const d of DEFS) {
    const build = MODELS[d.id], extra = d.extra;
    W.defineObject({
      id: d.id, name: d.name, desc: d.desc, cat: 'building', tab: 'buildings', cost: d.cost, upkeep: d.upkeep, size: d.size || [1, 1],
      research: d.research || null, state: d.state, gu: d.gu || null, gs: true,
      tags: d.path ? ['pathitem', d.id] : ['shop', d.tag],
      onPath: !!d.path, needsPath: !d.path, blocks: !d.path, drag: !!d.path, rotatable: true, vandal: !!d.path,
      model: obj => lpModel(d.id, build, obj, extra),
      inspect: o => d.path ? itemInspect(o) : shopInspect(o),
      onPlace: o => { mine.add(o); bver++; jobsDirty = true; },
      onRemove: o => { mine.delete(o); busy.delete(o.u); shopAcc.delete(o.u); bver++; jobsDirty = true; },
    });
  }
  CC.ui.addBuildTab({ id: 'buildings', name: 'Buildings', order: 50, items: W.objectItems(d => d.tab === 'buildings') });

  /* ---------- object inspectors ---------- */
  function setPrice(o, d) { o.s.price = CC.clamp((o.s.price || 0) + d, 0, 99); CC.ui.refreshPanel(); CC.save.soon(); }
  /* How a price feels next to what guests think is fair. */
  const feel = ratio => ratio <= .8 ? 'a bargain' : ratio <= 1.2 ? 'fair' : ratio <= 1.6 ? 'too high' : 'way too high';
  const feelHtml = ratio => `<span class="${ratio <= 1.2 ? 'pos' : 'negv'}">${feel(ratio)}</span>`;
  function shopInspect(o) {
    const s = o.s, gu = o.def.gu, U = CC.ui, fee = gu.need === 'bathroom';
    const priceText = () => fee && !s.price ? 'Free' : CC.fmtMoney(s.price || 0);
    const feelText = () => fee ? (s.price ? (s.price <= 1 ? 'fine' : '<span class="negv">too high</span>') : '<span class="pos">great, it\'s free</span>') : feelHtml((s.price || 0) / Math.max(.5, gu.fair));
    const profit = () => CC.fmtMoney((s.rev || 0) - (s.sold || 0) * (gu.cogs || 0));
    const busyText = () => { const b = busy.get(o.u) || 0; return s.broken ? 'Broken' : b >= (gu.cap || 3) ? 'Full, guests are waiting' : b ? 'Serving guests' : 'Quiet'; };
    const html =
      U.stat(fee ? 'Fee' : 'Price', priceText(), 'sp') +
      U.stat('Guests think this price is', feelText(), 'sf') +
      `<p class="dim small">${fee ? 'Free restrooms keep guests happy.' : `About ${CC.fmtMoney(gu.fair)} is fair. Cheaper makes guests happier. Pricier earns more per sale, but some will walk away.`}</p>` +
      U.stat('Right now', busyText(), 'sb') +
      U.stat(fee ? 'Visits today' : 'Sold today', String(s.sold || 0), 'ss') +
      U.stat('Takings today', CC.fmtMoney(s.rev || 0), 'sr') +
      (gu.cogs ? U.stat(fee ? 'Supplies per visit' : 'Cost of each sale', '$' + gu.cogs.toFixed(2)) : '') +
      U.stat('Upkeep', CC.fmtMoney(o.def.upkeep) + ' a day') +
      U.stat('Earned today after supplies', profit(), 'so') +
      `<p class="dim small">Each stand serves ${gu.cap || 3} guests at a time. If guests complain about lines, build another.</p>`;
    return {
      html,
      actions: [{ label: (fee ? 'Fee' : 'Price') + ' − $1', fn: () => setPrice(o, -1) }, { label: (fee ? 'Fee' : 'Price') + ' + $1', fn: () => setPrice(o, 1) }],
      update(root) {
        U.live(root, 'sp', priceText()); U.live(root, 'sf', feelText()); U.live(root, 'sb', busyText());
        U.live(root, 'ss', String(s.sold || 0)); U.live(root, 'sr', CC.fmtMoney(s.rev || 0)); U.live(root, 'so', profit());
      },
    };
  }
  const FIX_COST = 20;
  function itemInspect(o) {
    const s = o.s, U = CC.ui; let html = '';
    if (s.broken) html += '<p><b>Broken by vandals.</b> A maintenance worker will fix it, or you can fix it now.</p>';
    if (o.t === 'bin') html += U.bar('Space left', 1 - (s.fill || 0) / BIN_CAP, 'bf') + '<p class="dim small">Maintenance workers empty full trash cans.</p>';
    if (o.t === 'donation') html += U.stat('Donations today', CC.fmtMoney(s.today || 0), 'bd');
    if (o.t === 'lamp') html += '<p class="dim small">Guests feel safer on lit paths after dusk.</p>';
    if (o.t === 'infosign') html += '<p class="dim small">Guests within a few steps learn about the residents they see, enjoy them more and donate more.</p>';
    if (o.t === 'bench') html += '<p class="dim small">Tired guests sit here to rest.</p>';
    return {
      html,
      actions: s.broken ? [{ label: `Fix now (${CC.fmtMoney(FIX_COST)})`, fn: () => { if (CC.econ.spend(FIX_COST, 'upkeep')) { setBroken(o, false); CC.ui.refreshPanel(); CC.save.soon(); } } }] : [],
      update(root) {
        if (o.t === 'bin') U.liveBar(root, 'bf', 1 - (s.fill || 0) / BIN_CAP);
        if (o.t === 'donation') U.live(root, 'bd', CC.fmtMoney(s.today || 0));
      },
    };
  }
  function setBroken(o, v) {
    o.s.broken = v ? 1 : 0; if (!v) delete o.s.broken;
    tilt(o.mesh && o.mesh.children[0], !!v);
    bver++; jobsDirty = true;
  }

  /* ====================================================================================
     Runtime state
     ==================================================================================== */
  const G = [];                       // live guests
  const mine = new Set();             // placed objects defined in this file
  const busy = new Map();             // stand uid → guests being served right now
  const shopAcc = new Map();          // stand uid → takings waiting to pop up as a "+$" float
  let bver = 0, encVer = 0, epoch = 0, epochT = 0, gid = 0, realT = 0;
  let spawnAcc = 0, rateCache = 0, rateT = 0, threatOn = false, threatT = 0, statT = 0, lastHud = -1;
  let vipHour = -1, vipDone = false, newsInjuredAt = -99, jobsDirty = true, jobList = [];
  let gateAcc = 0, gateT = 0, shopT = 0, alertT = 0, wasOpen = true, summer = false, crowdSpend = 0;
  const bubEnds = [];                 // when each showing mood bubble ends (real seconds)
  const fields = {};
  const lit = new Uint8Array(N * N); let litList = [], litDirty = true, litMesh = null;
  const viewGrid = new Uint8Array(N * N), signGrid = new Uint8Array(N * N), lampGrid = new Uint8Array(N * N), decorGrid = new Uint8Array(N * N);
  const binGrid = new Int32Array(N * N), boxGrid = new Int32Array(N * N);
  const occ = new Set(); let encView = new Map(), encIds = [], encKeys = [];   // enclosures with animals → path tiles with a view of them
  const viewE1 = new Int32Array(N * N), viewE2 = new Int32Array(N * N);   // which enclosure(s) each path tile looks into
  const encAnimals = new Map();       // enclosure id → a few of its animals (one of every species first)
  let gP = -1, gB = -1, gE = -1, gEp = -1;
  const ST = { inPark: 0, avgHappy: .6, hunger: 1, thirst: 1, bathroom: 1, energy: 1, fun: 1, cant: [0, 0, 0, 0], lines: [0, 0, 0, 0] };
  const ZOO = { species: 0, count: 0, dino: 0, creature: 0, noct: 0 };
  /* v4: guest types, guards, guides, late opening */
  const MIX = { kid: 0, adult: 0, senior: 0, dino: 0, creature: 0 }, WTS = { kid: 0, adult: 0, senior: 0, dino: 0, creature: 0 };
  const TYPE_IDS = ['kid', 'adult', 'senior', 'dino', 'creature'];
  const guideEnc = new Set();         // enclosure ids where a tour guide is standing right now
  let guideT = 0, awakeFn = null, hasTreat = false, benchN = 0, signN = 0, lampN = 0;
  const late = () => !!(S.park && S.park.guests && S.park.guests.late);
  const closeHour = () => late() ? 22 : 18;
  const lastEntry = () => closeHour() - 1.5;                    // nobody new comes in after this
  const darkAt = h => h >= 19 || h < 5.5;
  const eveRate = () => .06 + .06 * Math.min(ZOO.noct, 3);      // evening arrivals next to the morning rush (late opening only)
  function guarded(g, r) { const st = CC.staff; if (!st || !st.guardNear) return false; try { return !!st.guardNear(g.wx, g.wz, r || 6); } catch (e) { return false; } }
  function asleep(raw) { if (awakeFn) { try { return !awakeFn(raw); } catch (e) {} } return raw.st === 'sleep'; }
  function readGuides() {
    guideEnc.clear();
    const st = CC.staff; if (!st || !st.guides) return;
    try { const L = st.guides(); if (L) for (let k = 0; k < L.length; k++) if (L[k] && L[k].encId != null) guideEnc.add(L[k].encId); } catch (e) {}
  }
  /* v3: attractions and weather */
  const EMPTY = [];
  let ATT = EMPTY, attSig = 0, attVer = 0, hasRide = false, hasShow = false, everRide = false, everShow = false, catRide = false, catShow = false;
  const attHead = new Map();          // attraction id → guests walking there right now
  const attAcc = new Map();           // attraction id → takings waiting to pop up as a "+$" float
  const seesCache = new Map();        // attraction id → { t, ids } (what it shows, asked every few seconds at most)
  const encMul = new Map();           // enclosure id → how well guests see through its fences (only when not 1)
  let wKind = 'clear', wet = false, wFactor = 1, wEnv = 0, crowdRide = 0, crowdShow = 0;
  const pg = () => S.park.guests;
  const gatesOpen = () => !!S.park && S.park.open !== false;
  const fxOn = () => !!CC.fx;

  /* ---------- sounds (rate-limited) ---------- */
  const sfxLast = {};
  function sfx(name, x, z, gap) {
    const now = performance.now(); if (now - (sfxLast[name] || 0) < gap * 1000) return;
    sfxLast[name] = now; CC.sfx(name, { x, z });
  }

  /* ---------- helpers for animals.js data (tolerant of its exact shape) ---------- */
  function aSp(a) {
    if (!a) return null;
    if (a.sp && typeof a.sp === 'object') return a.sp;
    const id = a.sp || a.spId || a.species || a.t;
    return CC.SPECIES && id ? CC.SPECIES[id] || null : null;
  }
  const aX = a => a.x != null ? a.x : a.pos ? a.pos.x : a.root ? a.root.position.x : 0;
  const aZ = a => a.z != null ? a.z : a.pos ? a.pos.z : a.root ? a.root.position.z : 0;
  /* Refresh how many species and animals the zoo has (cheap; called every couple of seconds). */
  function refreshZoo() {
    ZOO.species = 0; ZOO.count = 0; ZOO.dino = 0; ZOO.creature = 0; ZOO.noct = 0;
    hasTreat = false; benchN = signN = lampN = 0;               // what the zoo offers each kind of guest
    for (const o of mine) {
      if (o.s.broken) continue;
      if (o.t === 'bench') benchN++; else if (o.t === 'infosign') signN++; else if (o.t === 'lamp') lampN++;
      else if (o.def.gu && o.def.gu.need === 'treat') hasTreat = true;
    }
    const A = CC.animals; awakeFn = A && typeof A.awake === 'function' ? A.awake : null;
    if (!A || !A.stats) return;
    try {
      const s = A.stats() || {}, v = s.species != null ? s.species : s.speciesCount;
      ZOO.species = Array.isArray(v) ? v.length : v instanceof Set ? v.size : +v || 0;
      const ids = Array.isArray(v) ? v : v instanceof Set ? [...v] : null;
      if (ids && CC.SPECIES) for (let k = 0; k < ids.length; k++) {
        const sp = CC.SPECIES[ids[k]]; if (!sp) continue;
        if (sp.theme === 'dino') ZOO.dino++; else if (sp.theme === 'creature') ZOO.creature++;
        if (sp.nocturnal) ZOO.noct++;
      }
      ZOO.count = +(s.count != null ? s.count : s.total) || 0;
      if (!ZOO.count && ZOO.species) ZOO.count = ZOO.species;
    } catch (e) {}
  }
  const speciesCount = () => ZOO.species;
  const rating = () => (CC.park && CC.park.rating) || 0;
  const fame = () => (CC.park && CC.park.fame) || 0;

  /* ---------- thoughts ---------- */
  const TH = {
    wow: { sum: 'Amazed by the animals', good: 1, lines: ['Wow, a {sp}!', 'Whoa, look at that {sp}!', 'A real live {sp}! Radical!', 'That {sp} is totally awesome!'] },
    cute: { sum: 'Finding the animals cute', good: 1, lines: ['Aww, that {sp} is so cute!', 'I want to take that {sp} home!'] },
    baby: { sum: 'Adoring the babies', good: 1, lines: ['A baby {sp}! So tiny!', 'Look at the little {sp}!'] },
    loved: { sum: 'Loved the animals', good: 1, lines: ['The {sp} was the best part!', 'I could watch that {sp} all day.'] },
    sad: { sum: 'Some animals look unhappy', lines: ['That {sp} looks sad.', 'Is that {sp} okay? It looks miserable.'] },
    empty: { sum: 'Not enough to see', lines: ['Where are all the animals?', 'This zoo needs more critters.', 'Is this a zoo or a parking lot?'] },
    nothing: { sum: 'Nothing to see', lines: ["There's nothing to see here!", 'A zoo with no animals? Bogus.'] },
    fewanimals: { sum: 'Wants more kinds of animals', lines: ['Nice, but I wish there were more animals.', 'I saw everything already. More animals, please!'] },
    hungry: { sum: 'Hungry', lines: ['My tummy is rumbling.', 'I could eat a whole pizza.', "I'm starving!"] },
    nofood: { sum: "Can't find food", lines: ["I can't find anywhere to eat!", 'Why is there no food stand?'] },
    thirsty: { sum: 'Thirsty', lines: ["I'm so thirsty!", 'I need a soda, stat.'] },
    nodrink: { sum: "Can't find a drink", lines: ['Where can I get a drink around here?', 'Not a single drink stand? Bogus.'] },
    toilet: { sum: 'Needs a restroom', lines: ['I really need a restroom!', 'Gotta go, gotta go!'] },
    notoilet: { sum: "Can't find a restroom", lines: ['Why is there no restroom?!', "I can't find a bathroom anywhere!"] },
    tired: { sum: 'Tired feet', lines: ['My feet are killing me.', 'I need to sit down.'] },
    nobench: { sum: 'Nowhere to sit', lines: ["There's nowhere to sit down!", 'Would a bench kill them?'] },
    rest: { sum: 'Enjoying a sit-down', good: 1, lines: ['Ahh. Nice to sit for a minute.'] },
    queue: { sum: 'Lines are too long', lines: ['This line is way too long!', "I'm not waiting in that line."] },
    tasty: { sum: 'Enjoying the food', good: 1, lines: ['That {item} was tasty!', 'Mmm, best {item} ever.'] },
    bargain: { sum: 'Liking the prices', good: 1, lines: ['{item} for {price}? What a bargain!', 'Cheap and tasty. Sweet!'] },
    ouch: { sum: 'Prices are a bit high', lines: ['{price} for a {item}? Ouch.', 'That {item} cost me {price}. Hmph.'] },
    pricey: { sum: 'Prices are too high', lines: ['{price} for a {item}? No way!', '{price}? Highway robbery!'] },
    broke: { sum: 'Out of money', lines: ["I'm out of cash.", 'My wallet is empty.'] },
    litter: { sum: 'Too much litter', lines: ['Ew, this place is a mess.', 'Somebody pick up this trash!', 'Gross! Litter everywhere.'] },
    pretty: { sum: 'Liking the scenery', good: 1, lines: ['What a pretty park!', 'Love all these plants.'] },
    learned: { sum: 'Learning from info signs', good: 1, lines: ['I never knew that about the {sp}!', 'Cool fact about the {sp} on that sign.'] },
    donate: { sum: 'Happy to donate', good: 1, lines: ['This zoo deserves a donation.', 'Keep up the good work, zoo!'] },
    flee: { sum: 'Scared of escaped animals', lines: ['Run! A {sp} is loose!', 'AAAH! {sp} on the loose!'] },
    fee: { sum: 'Entry fee is too high', lines: ['Too expensive to get in!', '{price} just to get in? Forget it.'] },
    feeouch: { sum: 'Entry fee is a bit high', lines: ['{price} to get in? This had better be good.'] },
    feegood: { sum: 'Entry fee is a bargain', good: 1, lines: ['Only {price} to get in? Sweet!'] },
    closing: { sum: 'Heading home at closing', good: 1, lines: ['Closing time already? Bye, zoo!'] },
    closed: { sum: 'Sent home early', lines: ['Closing already? Aw, man.', 'The zoo is closing. Time to go.'] },
    great: { sum: 'Having a great time', good: 1, lines: ['Best. Zoo. Ever!', 'This place is all that and a bag of chips!', 'Totally worth the trip!'] },
    bored: { sum: 'Bored', lines: ['Boring! Is that it?', "There's nothing to do here."] },
    unhappy: { sum: 'Unhappy and leaving', lines: ['I want to go home.', "I'm never coming back here."] },
    done: { sum: 'Had a nice visit', good: 1, lines: ['That was fun. Time to head home.', 'What a day! Home time.'] },
    angry: { sum: 'Angry', lines: ['This place stinks! Take that, {obj}!'] },
    plush: { sum: 'Bought souvenirs', good: 1, lines: ['I got a plush {sp}!', 'My new plush toy is the best!'] },
    treat: { sum: 'Enjoying a treat', good: 1, lines: ['Mmm, {item}!', 'Nothing beats {item} at the zoo.'] },
    dark: { sum: 'Paths too dark, wants lamps', lines: ["It's getting dark. Where are the lights?", 'I can barely see the path. This zoo needs lamps!', 'Spooky. A few lamp posts would help.'] },
    lamps: { sum: 'Enjoying the lamp-lit paths', good: 1, lines: ['The zoo looks magical under the lamps.', 'So pretty with all the lights on!'] },
    asleep: { sum: 'Night animals are asleep by day', lines: ["The {sp} is fast asleep. Maybe it wakes up at night?", 'Aww, the {sp} is snoozing. I wish I could see it awake after dark.'] },
    nightsleep: { sum: 'Day animals have gone to bed', lines: ['The {sp} has gone to bed. Are there any night animals?', 'Shh, the {sp} is sleeping. What wakes up after dark?'] },
    nightwow: { sum: 'Seeing night animals wide awake', good: 1, lines: ['The {sp} is wide awake! Night is the best time to visit.', 'Look at the {sp} go! It was worth staying late.'] },
    kidride: { sum: 'Kids are asking for rides', good: 1, lines: ['I wanna go on a ride!', 'Are there any rides? Pleeease?', 'Zoos are better with a ride.'] },
    kidtreat: { sum: 'Kids are asking for treats', good: 1, lines: ['Can I have an ice cream? Pleeease?', 'I want a treat! Is there an ice cream cart?'] },
    senbench: { sum: 'Seniors want more benches', lines: ['I could use a bench about now.', 'My knees need a sit-down. Where are the benches?'] },
    senshade: { sum: 'Seniors enjoy the plants and shade', good: 1, lines: ['Lovely and shady under these trees.', 'What a peaceful spot. I do like a garden.'] },
    sensign: { sum: 'Seniors wish for info signs', good: 1, lines: ['I wish there was a sign about the {sp}.', 'What does a {sp} eat, I wonder? A sign would tell me.'] },
    dinowow: { sum: 'Dino nerds thrilled by dinosaurs', good: 1, lines: ["A {sp}! I've read every book about them!", 'A real {sp}! Best day of my life!', 'Dinosaur number {n} today. {sp}! Yes!'] },
    dinonone: { sum: 'Dino nerds want dinosaurs', lines: ['Where are the dinosaurs? I came for dinosaurs!', 'No dinosaurs at all? Aw, man.'] },
    dinomore: { sum: 'Dino nerds want more dinosaurs', good: 1, lines: ['Great dinosaurs! I just wish there were more kinds.', 'More dinosaurs next time, please!'] },
    crewow: { sum: 'Creature collectors thrilled by creatures', good: 1, lines: ['A {sp}! That makes {n} on my creature list!', 'I finally spotted a {sp}!', 'A {sp}, up close! Gotta write that down.'] },
    crerare: { sum: 'Creature collectors spotting rare kinds', good: 1, lines: ["A rare {sp}! I can't believe my luck!", 'That {sp} is one in a million!'] },
    cretheme: { sum: 'Creature collectors love themed homes', good: 1, lines: ['A {sp} in its very own themed home. Perfect!', 'That home suits the {sp} so well!'] },
    crenone: { sum: 'Creature collectors want creatures', lines: ['Not one creature? My list is empty!', 'I came to spot creatures. Where are they?'] },
    cremore: { sum: 'Creature collectors want more creatures', good: 1, lines: ['Cool creatures! My list still has lots of gaps, though.', 'More kinds of creature next time, please!'] },
    guide: { sum: 'Learning from tour guides', good: 1, lines: ['The guide told us all about the {sp}!', 'I learned something new from the guide.', 'That tour guide knows everything about the {sp}.'] },
    guardsave: { sum: 'Kept safe by a guard', good: 1, lines: ['Phew! The guard stepped in just in time.', 'Thank goodness for that guard!'] },
    tunnel: { sum: 'Loving the underwater tunnel', good: 1, lines: ['Fish swimming right over my head!', 'I walked under the water! So cool!', 'The {ride} was like being a diver.'] },
    tunnelsaw: { sum: 'Loving the underwater tunnel', good: 1, lines: ['A {sp} swam right past the glass!', 'I was nose to nose with a {sp}!'] },
    ride: { sum: 'Loving the rides', good: 1, lines: ['The {ride} was the best part!', 'Let\'s go on the {ride} again!', 'That {ride} was so cool!'] },
    show: { sum: 'Loving the shows', good: 1, lines: ['What a show! Bravo!', 'The {ride} was amazing!', 'I clapped so hard my hands hurt.'] },
    viewtop: { sum: 'Enjoying the view', good: 1, lines: ['What a view from up here!', 'I can see the whole zoo!'] },
    ridesaw: { sum: 'Spotting animals from the rides', good: 1, lines: ['I saw a {sp} from the {ride}!', 'A {sp}, right there! Did you see it?'] },
    ridebargain: { sum: 'Liking the ride prices', good: 1, lines: ['Only {price} for the {ride}? Sweet!'] },
    rideouch: { sum: 'Rides cost a bit much', lines: ['{price} for the {ride}? Ouch.', 'Fun, but {price} is a lot for the {ride}.'] },
    ridepricey: { sum: 'Rides cost too much', lines: ['{price} for the {ride}? No way!', 'I\'m not paying {price} for the {ride}.'] },
    ridefull: { sum: 'Rides are full', lines: ['The {ride} is full. Maybe later.', 'Too many people at the {ride}.'] },
    wantride: { sum: 'Wishing for a ride', good: 1, lines: ['I wish there was a ride.', 'A ride would be so cool here.', 'My feet say: please build a ride.'] },
    wantshow: { sum: 'Hoping for a show', good: 1, lines: ['Is there a show today?', 'I\'d love to see an animal show.'] },
    rain: { sum: 'Getting wet in the rain', lines: ['I\'m getting soaked!', 'Rain, rain, go away.', 'Good thing the animals don\'t mind the rain.'] },
    storm: { sum: 'Caught in a storm', lines: ['Yikes, thunder!', 'I\'m getting soaked!'] },
    snow: { sum: 'Chilly in the snow', lines: ['Brr, it\'s snowing!', 'My nose is frozen!', 'Snow at the zoo! Brr.'] },
    heat: { sum: 'Feeling the heat', lines: ['Phew, it\'s hot today.', 'I need some shade.'] },
    scared: { sum: 'Shaken by an escape', lines: ['Somebody got hurt! I want to go home.', 'That was scary.'] },
  };
  function fill(s, a) {
    if (!a) return s;
    return s.replace('{sp}', a.sp || 'animal').replace('{item}', a.item || 'snack').replace('{price}', a.price || '').replace('{obj}', a.obj || 'thing').replace('{ride}', a.ride || 'ride').replace('{n}', a.n || 1);
  }
  function say(g, key, args) {
    const th = TH[key]; if (!th) return;
    const text = fill(pick(th.lines), args);
    g.thought = text;
    const r = g.recent;
    for (let k = 0; k < r.length; k++) if (r[k].k === key) { r.splice(k, 1); break; }
    r.unshift({ k: key, text }); if (r.length > 5) r.length = 5;
  }
  /* A little mood icon over a guest's head: at most 8 showing at once, and each guest at most once every 20 s. */
  function bubble(g, emoji, force) {
    if (!fxOn() || g.dead || realT < g.bubNext) return;
    let n = 0; for (let k = 0; k < bubEnds.length; k++) if (bubEnds[k] > realT) bubEnds[n++] = bubEnds[k];
    bubEnds.length = n;
    if (n >= (force ? 10 : 8)) return;
    g.bubNext = realT + 20; g.bubEnd = realT + 3; bubEnds.push(g.bubEnd);
    CC.fx.bubble(g.key, emoji, g.getPos, 3);
  }

  /* ---------- guest models ---------- */
  let fbGeo = null, fbMats = null;
  function fallbackHuman(kid, seed) {
    if (!fbGeo) {
      fbGeo = { body: new THREE.CylinderGeometry(.11, .15, .5, 6), head: new THREE.SphereGeometry(.12, 6, 4) };
      fbMats = ['#e8481c', '#2f7fd0', '#f4c430', '#3f8f2f', '#9b59d0', '#ff8fb8', '#5ab0b8'].map(c => new THREE.MeshLambertMaterial({ color: c, flatShading: true }));
      fbMats.skin = new THREE.MeshLambertMaterial({ color: 0xe8b890, flatShading: true });
    }
    const root = new THREE.Group(), body = new THREE.Mesh(fbGeo.body, fbMats[seed % 7]), head = new THREE.Mesh(fbGeo.head, fbMats.skin);
    body.position.y = .25; head.position.y = .62; root.add(body, head); if (kid) root.scale.setScalar(.68);
    return {
      root,
      anim(state, t, speed) {
        const moving = state === 'walk' || state === 'flee', b = moving ? Math.abs(Math.sin(t * (state === 'flee' ? 16 : 10) * (speed || 1))) * .05 : state === 'cheer' ? Math.abs(Math.sin(t * 12)) * .15 : 0;
        const sit = state === 'sit' ? -.12 : 0;
        body.position.y = .25 + b + sit; head.position.y = .62 + b + sit;
      },
      dispose() {},
    };
  }

  /* ---------- names ---------- */
  const FIRST = ['Tina', 'Marcus', 'Dana', 'Kyle', 'Becky', 'Jamal', 'Rosa', 'Trevor', 'Kim', 'Gus', 'Wendy', 'Raj', 'Holly', 'Duane', 'Lupe', 'Chet',
    'Marnie', 'Otis', 'Fern', 'Brandon', 'Kelsey', 'Mo', 'Nadia', 'Skip', 'Tammy', 'Leon', 'Gina', 'Ramon', 'Stacy', 'Wes', 'Priya', 'Todd'];
  const KIDS = ['Timmy', 'Ashley', 'Zack', 'Brittany', 'Corey', 'Jess', 'Nate', 'Kayla', 'Devon', 'Amber', 'Tyler', 'Megan', 'Josh', 'Crystal', 'Dustin', 'Lily'];
  const OLD = ['Walt', 'June', 'Earl', 'Mabel', 'Herb', 'Dot', 'Irv', 'Edna', 'Lou', 'Bea', 'Vern', 'Opal'];
  const CRITICS = [['Penny Quill', 'The Weekly Roar'], ['Rex Fairweather', 'Zoo and Yonder Magazine'], ['Dot Matrix', 'The Daily Burrow'],
    ['Hugo Vantage', 'Channel 9 Critter Watch'], ['Margo Plume', 'Fun Parks Monthly']];
  const LETTERS = 'ABCDEFGHJKLMNPRSTVW';
  /* Guest types. cash = [least, spread] pocket money, pat = tries in a full line before giving up, stay = hours added to the visit,
     rides = chance of 0 and of at most 1 paid ride or show (the rest take 2). */
  const GT = {
    kid: { name: 'Kid', many: 'Kids', spd: 2.7, cash: [16, 18], pat: 3, stay: -.3, rides: [.1, .55], wants: 'Rides, treats, babies and cute little animals. Not much patience or pocket money.' },
    adult: { name: 'Adult', many: 'Adults', spd: 2.5, cash: [25, 50], pat: 4, stay: 0, rides: [.25, .75], wants: 'A bit of everything, at fair prices.' },
    senior: { name: 'Senior', many: 'Seniors', spd: 2.1, cash: [35, 55], pat: 6, stay: -.1, rides: [.4, .9], wants: 'Benches, plants and shade, info signs and tidy paths. Generous at donation boxes.' },
    dino: { name: 'Dino nerd', many: 'Dino nerds', spd: 2.5, cash: [28, 50], pat: 4, stay: 0, rides: [.25, .75], wants: 'Dinosaurs above all. The more kinds, the happier (and the more plush toys).' },
    creature: { name: 'Creature collector', many: 'Creature collectors', spd: 2.5, cash: [28, 50], pat: 4, stay: 0, rides: [.25, .75], wants: 'Creatures, themed homes and rare kinds.' },
    vip: { name: 'VIP critic', many: 'VIP critics', spd: 2.3, cash: [150, 0], pat: 4, stay: 0, rides: [0, 1], wants: 'Happy guests and lots of different animals. Their review changes your fame.' },
  };
  const typeName = g => g.vip ? `VIP critic, ${g.paper}` : (GT[g.type] || GT.adult).name;
  /* Who is likely to walk in next: weights that follow what the zoo offers (see the top of this file). */
  function arrivalWeights() {
    const n = Math.max(1, ZOO.species), w = WTS, eve = S.park && S.park.hour >= 18;
    w.kid = (24 + (hasRide ? 5 : 0) + (hasTreat ? 2 : 0)) * (eve ? .5 : 1);
    w.adult = 34;
    w.senior = (16 + (benchN >= 4 ? 2 : 0) + (signN >= 2 ? 2 : 0)) * (eve ? .6 : 1);
    w.dino = ZOO.dino ? 5 + 30 * Math.min(1, ZOO.dino / n) : 3;
    w.creature = ZOO.creature ? 5 + 30 * Math.min(1, ZOO.creature / n) : 3;
    return w;
  }
  function pickType() {
    const only = CC.guests && CC.guests._only; if (only && GT[only]) return only;   // (balance tests)
    const w = arrivalWeights(); let r = rnd() * (w.kid + w.adult + w.senior + w.dino + w.creature);
    for (let k = 0; k < 5; k++) if ((r -= w[TYPE_IDS[k]]) < 0) return TYPE_IDS[k];
    return 'adult';
  }
  /* Looks: models.js draws 24 guest outfits picked by seed. Find the ones with grey hair (seniors), a green shirt
     (dino nerds) and a purple shirt (creature collectors) the same way it does. Only looks depend on this. */
  let LOOKS = null;
  function lookSeed(type) {
    if (!LOOKS) {
      LOOKS = { senior: [], dino: [], creature: [] };
      try {
        for (let v = 0; v < 24; v++) {
          const r = CC.rng(v * 7919 + 1 + 5 * 31); r();
          const hair = Math.floor(r() * 7), shirt = Math.floor(r() * 10);
          if (hair === 5) LOOKS.senior.push(v); if (shirt === 3) LOOKS.dino.push(v); if (shirt === 6) LOOKS.creature.push(v);
        }
      } catch (e) {}
    }
    const base = ((rnd() * 4e7) | 0) * 24, l = LOOKS[type];
    return base + (l && l.length ? pick(l) : (rnd() * 24) | 0);
  }

  /* ====================================================================================
     Spawning, movement, leaving
     ==================================================================================== */
  function spawn(vip) {
    const type = vip ? 'vip' : pickType(), gt = GT[type];
    const kid = type === 'kid', seed = lookSeed(type);
    let m = null;
    try { if (CC.models && CC.models.human) m = CC.models.human({ role: 'guest', kid, seed, type }); } catch (e) { console.error(e); }
    if (!m || !m.root) m = fallbackHuman(kid, seed);
    let name;
    if (vip) { const c = pick(CRITICS); name = c[0]; }
    else if (kid) name = pick(KIDS);
    else if (type === 'senior') name = (rnd() < .5 ? 'Grandpa ' : 'Grandma ') + pick(OLD);
    else name = pick(FIRST) + ' ' + LETTERS[(rnd() * LETTERS.length) | 0] + '.';
    const x = N / 2 - .85 + rnd() * 1.7, z = 68 + rnd() * 4;
    const g = {
      id: ++gid, key: 'gu:' + gid,
      name, type, kid, vip: !!vip, paper: vip ? CRITICS.find(c => c[0] === name)[1] : '', fan: type === 'dino' || type === 'creature' ? type : null, pat: gt.pat,
      m, root: m.root, dead: false,
      wx: x, wz: z, ax: x, az: z, bx: x, bz: z, segLen: 1, p: 0, moving: false, rotY: Math.PI,
      tx: -1, tz: -1, px: -1, pz: -1, offX: (rnd() - .5) * .5, offZ: (rnd() - .5) * .5,
      spd: gt.spd * (.9 + rnd() * .2),
      state: 'arrive', goal: null, leaving: false, flee: false, wait: 0, use: null, tries: 0,
      hunger: .58 + rnd() * .32, thirst: .58 + rnd() * .32, bathroom: .65 + rnd() * .35, energy: .8 + rnd() * .2, fun: .3,
      money: gt.cash[0] + rnd() * gt.cash[1], spent: 0,
      happy: .55, mood: 0, thinkT: rnd() * .5, th: 0, t: rnd() * 10, cheerT: 0,
      trash: 0, trashH: 0, seen: {}, seenN: 0, vis: {}, fav: '', favApp: 0, learned: 0, donated: false, gifted: false, treated: 0,
      nf: 0, lineBit: 0, gripe: 0, lines: 0, mess: 0, hfSum: 0, hfN: 0, sawBaby: 0, final: -1, base: 0, short: false,
      recent: [], thought: 'Can\'t wait to see the zoo!', miss: { hunger: 0, thirst: 0, bathroom: 0, energy: 0, gift: 0, view: 0, treat: 0, ride: 0 },
      arrAbs: 0, leaveAt: 0, viewCd: 0, stuck: 0, counted: false,
      att: null, attKey: '', attId: null, attNo: null, rides: 0, rideMax: (r => r < gt.rides[0] ? 0 : r < gt.rides[1] ? 1 : 2)(rnd()), rideFun: 0, rideSpent: 0,
      hid: false, wished: 0, wxSaid: 0,
      favN: 0, capAdd: 0, guided: 0, gd: null, rested: 0, napSaid: 0, lampSaid: 0, saved: 0,
      bubNext: 0, bubEnd: 0, pos: { x, y: 0, z }, getPos: null,
    };
    g.getPos = () => g.dead ? null : g.pos;      // one closure per guest, made once (used by mood bubbles and camera follow)
    g.money = Math.round(g.money);
    g.root.position.set(x, T.heightAt(x, z), z);
    CC.scene.add(g.root); W.addSelectable(g.root, 'guest', g);
    setSeg(g, x, z, x, 64.3);
    G.push(g);
    return g;
  }
  function setSeg(g, ax, az, bx, bz) {
    g.ax = ax; g.az = az; g.bx = bx; g.bz = bz;
    const dx = bx - ax, dz = bz - az; g.segLen = Math.max(.01, Math.sqrt(dx * dx + dz * dz)); g.p = 0; g.moving = true;
    if (dx * dx + dz * dz > 1e-4) g.rotY = Math.atan2(dx, dz);
  }
  function go(g, nx, nz) {
    g.px = g.tx; g.pz = g.tz; g.tx = nx; g.tz = nz;
    setSeg(g, g.wx, g.wz, nx + .5 + g.offX, nz + .5 + g.offZ);
  }
  function endUse(g) {
    const o = g.use; g.use = null;
    if (o) { const b = busy.get(o.u) || 0; if (b > 1) busy.set(o.u, b - 1); else busy.delete(o.u); }
    return o;
  }
  function tally(g) {
    if (g.counted) return;
    g.counted = true;
    if (!S.park || !S.park.guests) return;
    const q = pg(); q.todayLeft++; q.todaySpend = (q.todaySpend || 0) + g.spent;
    if (g.short) return;                                       // sent home at closing soon after arriving: not a fair test of the zoo
    q.todayRated = (q.todayRated || 0) + 1; q.todayHappy += g.flee || g.final < 0 ? g.happy : Math.max(g.final, g.happy);
  }
  function despawn(g) {
    if (g.dead) return;
    if (g.state !== 'arrive') tally(g);
    endUse(g); endRide(g);
    if (g.bubEnd > realT && fxOn() && CC.fx.unbubble) CC.fx.unbubble(g.key);
    g.dead = true;
    CC.scene.remove(g.root); W.removeSelectable(g.root);
    try { g.m.dispose && g.m.dispose(); } catch (e) {}
    CC.ui.inspectClosed('guest', g);
  }
  function despawnAll() { for (const g of G) despawn(g); G.length = 0; busy.clear(); bubEnds.length = 0; attHead.clear(); for (let k = 0; k < ATT.length; k++) ATT[k].busy = 0; }

  /* Gate: pay the entry fee (or turn around if it's too steep). */
  function fairFee() { return ZOO.count ? 17 + rating() * 2.5 + Math.min(ZOO.species, 30) * .3 : 5; }
  const feeRatio = fee => (fee == null ? ((S.park && S.park.econ && S.park.econ.entryFee) || 0) : fee) / fairFee();
  const turnChance = ratio => CC.clamp((ratio - 1.15) * .9, 0, .92);
  function takeFee(fee) {
    const q = pg();
    if (fee > 0) { CC.econ.earn(fee, 'admissions'); gateAcc += fee; }
    q.total++; q.todayVisitors++;
  }
  function atGate(g) {
    const p = S.park, q = pg(), fee = (p.econ && p.econ.entryFee) || 0, ratio = feeRatio(fee);
    if (!gatesOpen()) { g.state = 'depart'; g.counted = true; setSeg(g, g.wx, g.wz, g.wx + (rnd() - .5), ROAD_END); return; }
    if (ZOO.count && !g.vip && rnd() < turnChance(ratio)) {
      q.turned++; q.turnedDay++;
      say(g, 'fee', { price: CC.fmtMoney(fee) }); bubble(g, '😡');
      sfx('boo', g.wx, g.wz, 4);
      g.state = 'depart'; g.counted = true; setSeg(g, g.wx, g.wz, g.wx + (rnd() - .5), ROAD_END);
      return;
    }
    takeFee(fee);
    g.state = 'walk'; g.arrAbs = absHour(p);
    g.leaveAt = g.arrAbs + (g.vip ? 5 + rnd() : 3.6 + rnd() * 1.6) + .3 * Math.min(encIds.length, 8) + (GT[g.type] || GT.adult).stay;   // more to see = a longer day out
    const favs = g.fan ? ZOO[g.fan] : 0;                        // dino nerds and creature collectors: is their favourite thing here at all?
    if (g.fan && favs) g.leaveAt += .15 * Math.min(favs, 3);
    if (!ZOO.count) { g.leaveAt = g.arrAbs + .4 + rnd() * .4; g.mood -= .2; say(g, 'nothing'); }
    else if (fee > 0 && ratio > 1.15) { g.base = -CC.clamp((ratio - 1.15) * .25 + .03, 0, .14); g.gripe++; say(g, 'feeouch', { price: CC.fmtMoney(fee) }); }   // stays with them all day
    else if (ratio <= .8) { g.base = .03; if (fee > 0 && rnd() < .5) say(g, 'feegood', { price: CC.fmtMoney(fee) }); }
    if (g.fan && !favs && ZOO.count) { g.leaveAt -= .5; g.base -= .03; say(g, g.fan === 'dino' ? 'dinonone' : 'crenone'); }
    if (q.scare > 0) g.base -= q.scare * .5;                    // hardcore: word got around that somebody was hurt
    if (g.vip) CC.news(`${g.name} from ${g.paper} just walked in. Time to impress!`, 'info', { x: N / 2, z: N - 2 });
    const e = W.ENTRY_TILES[g.wx < N / 2 ? 0 : 1];
    g.px = e[0]; g.pz = N; g.tx = e[0]; g.tz = e[1];
    setSeg(g, g.wx, g.wz, e[0] + .5 + g.offX, e[1] + .5 + g.offZ);
  }
  function depart(g) {
    tally(g);
    if (g.vip) review(g);
    g.state = 'depart'; g.goal = null;
    setSeg(g, g.wx, g.wz, g.wx + (rnd() - .5) * .6, ROAD_END);
  }

  /* ---------- distance fields (shared by every guest heading to the same kind of place) ---------- */
  function field(key) {
    let F = fields[key];
    if (F && F.pv === W.pathVersion && F.bv === bver && F.ev === encVer && F.ep === epoch && F.av === attVer) return F;
    updateGrids();
    const targets = [], at = new Map();
    if (key === 'exit') for (const t of W.ENTRY_TILES) targets.push(t);
    else if (key === 'view') { for (let i = 0; i < N * N; i++) if (viewGrid[i]) targets.push([i % N, (i / N) | 0]); }
    else if (key.charCodeAt(0) === 35) { const l = encView.get(+key.slice(1)); if (l) for (const t of l) targets.push(t); }   // '#<enclosure id>'
    else if (key.charCodeAt(0) === 64) {                       // '@<attraction id>': its own tile if that's a path, else the path tiles next to it
      const id = key.slice(1); let a = null;
      for (let k = 0; k < ATT.length; k++) if (String(ATT[k].id) === id) { a = ATT[k]; break; }
      if (a) {
        const x = Math.floor(a.x), z = Math.floor(a.z);
        if (W.path(x, z)) targets.push([x, z]);
        else for (let k = 0; k < 4; k++) if (W.inside(x + DX[k], z + DZ[k]) && W.path(x + DX[k], z + DZ[k])) targets.push([x + DX[k], z + DZ[k]]);
      }
    }
    else for (const o of mine) {
      const gu = o.def.gu; if (!gu || gu.need !== key || o.s.broken) continue;
      const t = o.def.onPath ? [o.x, o.z] : W.frontTile(o);
      if (!W.path(t[0], t[1])) continue;
      const i = t[1] * N + t[0]; if (!at.has(i)) { at.set(i, o); targets.push(t); }
    }
    F = fields[key] = { pv: W.pathVersion, bv: bver, ev: encVer, ep: epoch, av: attVer, at, n: targets.length, dist: W.distanceField(targets, { mode: 'guest' }) };
    return F;
  }
  const reachable = (key, x, z) => field(key).dist[z * N + x] >= 0;

  /* ---------- grids: what's near each path tile (views, signs, bins, lamps, decor) ---------- */
  function markBox(grid, x, z, r, v, add) {
    const x0 = Math.max(0, x - r), x1 = Math.min(N - 1, x + r), z0 = Math.max(0, z - r), z1 = Math.min(N - 1, z + r);
    for (let zz = z0; zz <= z1; zz++) for (let xx = x0; xx <= x1; xx++) { const i = zz * N + xx; if (add) { if (grid[i] < 250) grid[i] += v; } else grid[i] = v; }
  }
  /* Which enclosures have animals in them right now? (Guests only stop to look at those.) */
  function findOccupied() {
    occ.clear(); encAnimals.clear();
    const A = CC.animals; let L = null;
    try { L = A && A.list ? (typeof A.list === 'function' ? A.list() : A.list) : null; } catch (e) {}
    if (!L) { for (const e of W.enclosures) if (e.id != null) occ.add(e.id); return; }
    for (let k = 0; k < L.length; k++) {
      const a = L[k]; if (!a || a.escaped) continue;
      let id = a.home;
      if (id == null && W.enclosureAt) { const e = W.enclosureAt(Math.floor(aX(a)), Math.floor(aZ(a))); id = e ? e.id : null; }
      if (id == null) continue;
      occ.add(id);
      let l = encAnimals.get(id); if (!l) encAnimals.set(id, l = []);
      const spId = typeof a.sp === 'object' && a.sp ? a.sp.id : a.sp;
      let dup = false; for (let j = 0; j < l.length; j++) if ((typeof l[j].sp === 'object' ? l[j].sp.id : l[j].sp) === spId) { dup = true; break; }
      if (!dup) l.unshift(a); else if (l.length < 10) l.push(a);   // new species go to the front so they are never cut off
    }
  }
  function updateGrids() {
    if (gP === W.pathVersion && gB === bver && gE === encVer && gEp === epoch) return;
    gP = W.pathVersion; gB = bver; gE = encVer; gEp = epoch;
    viewGrid.fill(0); viewE1.fill(-1); viewE2.fill(-1); signGrid.fill(0); lampGrid.fill(0); decorGrid.fill(0); binGrid.fill(0); boxGrid.fill(0);
    findOccupied(); encView = new Map();
    // how well guests see in: the clearest fence of each enclosure (glass walls 1.3, plain fences 1)
    encMul.clear();
    if (W.fence && W.FENCES) for (const e of W.enclosures) {
      if (!occ.has(e.id) || !e.fenceKeys) continue;
      let best = 0;
      for (let k = 0; k < e.fenceKeys.length; k++) {
        const f = W.fence(e.fenceKeys[k]), d = f && W.FENCES[f.t]; if (!d) continue;
        const v = d.view == null ? 1 : +d.view; if (v > best) best = v;
      }
      if (best > 0 && best !== 1) encMul.set(e.id, CC.clamp(best, .5, 1.6));
    }
    if (occ.size && W.enclosures.length) for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      if (!W.path(x, z)) continue;
      let e1 = -1, e2 = -1;
      for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
        const xx = x + dx, zz = z + dz; if (!W.inside(xx, zz) || W.inPark(xx, zz)) continue;
        const e = W.enclosureAt(xx, zz); if (!e || !occ.has(e.id) || e.id === e1 || e.id === e2) continue;
        if (e1 < 0) e1 = e.id; else if (e2 < 0) e2 = e.id;
      }
      if (e1 < 0) continue;
      viewGrid[z * N + x] = 1; viewE1[z * N + x] = e1; viewE2[z * N + x] = e2;
      let l = encView.get(e1); if (!l) encView.set(e1, l = []); l.push([x, z]);
      if (e2 >= 0) { l = encView.get(e2); if (!l) encView.set(e2, l = []); l.push([x, z]); }
    }
    encIds = [...encView.keys()]; encKeys = encIds.map(id => '#' + id);   // field keys, made once so guests don't build strings
    for (const o of W.objects()) {
      if (o.def.cat === 'scenery') { markBox(decorGrid, o.x, o.z, 2, 1, true); continue; }
      if (!o.def.gs || o.s.broken) continue;
      if (o.t === 'bin' && (o.s.fill || 0) < BIN_CAP) markBox(binGrid, o.x, o.z, 3, o.u);
      else if (o.t === 'infosign') markBox(signGrid, o.x, o.z, 3, 1);
      else if (o.t === 'donation') markBox(boxGrid, o.x, o.z, 3, o.u);
      else if (o.t === 'lamp') markBox(lampGrid, o.x, o.z, 3, 1);
    }
    for (let k = litList.length - 1; k >= 0; k--) { const i = litList[k]; if (!W.path(i % N, (i / N) | 0)) { lit[i] = 0; litList.splice(k, 1); litDirty = jobsDirty = true; } }
  }

  /* ---------- litter ---------- */
  function dropLitter(x, z) {
    const i = z * N + x;
    if (lit[i] || litList.length >= LITTER_MAX || !W.path(x, z)) return;
    lit[i] = 1; litList.push(i); litDirty = jobsDirty = true;
  }
  function removeLitter(i) {
    if (!lit[i]) return; lit[i] = 0;
    const k = litList.indexOf(i); if (k >= 0) litList.splice(k, 1);
    litDirty = jobsDirty = true;
  }
  function litterGeo() {
    if (CC.models && CC.models.litter) {
      try { const o = CC.models.litter(); let mm = null; o.traverse(c => { if (!mm && c.isMesh) mm = c; }); if (mm) return { geo: mm.geometry, mat: mm.material }; } catch (e) {}
    }
    const P = CC.lowpoly.part;
    return { mat: CC.lowpoly.mat, geo: CC.lowpoly.merge([P(new THREE.IcosahedronGeometry(.09, 0), '#f2f2f2', -.12, .06, .05), P(Cy(.05, .04, .12, 6).rotateZ(1.4), '#e8481c', .1, .05, -.05),
      P(B(.14, .02, .1).rotateY(.5), '#f4c430', 0, .02, .15), P(new THREE.IcosahedronGeometry(.06, 0), '#c9c2b0', .15, .04, .15)]) };
  }
  const dummy = new THREE.Object3D();
  function rebuildLitter() {
    litDirty = false;
    if (!litMesh) { const L = litterGeo(); litMesh = new THREE.InstancedMesh(L.geo, L.mat, LITTER_MAX); litMesh.frustumCulled = false; litMesh.count = 0; CC.scene.add(litMesh); }
    let n = 0;
    for (const i of litList) {
      const x = i % N, z = (i / N) | 0, wx = x + .25 + CC.hash(x, z, 7) * .5, wz = z + .25 + CC.hash(x, z, 8) * .5;
      dummy.position.set(wx, T.heightAt(wx, wz) + .03, wz); dummy.rotation.set(0, CC.hash(x, z, 9) * 6.28, 0); dummy.updateMatrix();
      litMesh.setMatrixAt(n++, dummy.matrix);
    }
    litMesh.count = n; litMesh.instanceMatrix.needsUpdate = true;
  }

  /* ---------- path stepping ---------- */
  function stepDown(g, dist, x, z, d) {
    let cnt = 0, bx = -1, bz = -1;
    for (let k = 0; k < 4; k++) {
      const nx = x + DX[k], nz = z + DZ[k];
      if (!W.inside(nx, nz) || dist[nz * N + nx] !== d - 1 || W.edgeBlocked(x, z, nx, nz, 'guest')) continue;
      cnt++; if (rnd() * cnt < 1) { bx = nx; bz = nz; }
    }
    if (bx < 0) return false;
    go(g, bx, bz); return true;
  }
  function wander(g, x, z) {
    let tot = 0, bx = -1, bz = -1;
    for (let k = 0; k < 4; k++) {
      const nx = x + DX[k], nz = z + DZ[k];
      if (!W.path(nx, nz) || W.edgeBlocked(x, z, nx, nz, 'guest')) continue;
      let w = nx === g.px && nz === g.pz ? .05 : nx - x === g.tx - g.px && nz - z === g.tz - g.pz ? 2.5 : 1;   // keep going straight
      if (viewGrid[nz * N + nx]) w *= g.fun < .85 ? 3 : 1.5;
      if (nz === N - 1 && (nx === N / 2 - 1 || nx === N / 2) && z < N - 1) w *= .3;   // don't drift back to the gate
      tot += w; if (rnd() * tot < w) { bx = nx; bz = nz; }
    }
    if (bx < 0) { g.moving = false; g.wait = .8; return; }
    go(g, bx, bz);
  }
  function nextStep(g) {
    if (g.dead) return;
    const x = g.tx, z = g.tz;
    if (!W.path(x, z)) {                                       // the path was removed under them
      for (let k = 0; k < 4; k++) if (W.path(x + DX[k], z + DZ[k])) { go(g, x + DX[k], z + DZ[k]); return; }
      despawn(g); return;
    }
    const key = g.goal;
    if (key) {
      const F = field(key), d = F.dist[z * N + x];
      if (d === 0) { reach(g, F, key); return; }
      if (d > 0 && stepDown(g, F.dist, x, z, d)) return;
      if (key === 'exit') { if (++g.stuck > 40) { despawn(g); return; } }
      else {
        if (g.miss[key] != null) g.miss[key] = absHour(S.park) + 1;
        if (key.charCodeAt(0) === 64) { if (g.att) (g.attNo || (g.attNo = {}))[g.att.id] = 1; g.att = null; }   // can't get to that ride
        g.goal = g.leaving ? 'exit' : null;
      }
    }
    wander(g, x, z);
  }
  function reach(g, F, key) {
    if (key === 'exit') { depart(g); return; }
    if (key.charCodeAt(0) === 64) {                            // at a ride, show or viewing tower
      if (board(g)) return;
      g.att = null; g.goal = g.leaving ? 'exit' : null;
      wander(g, g.tx, g.tz); return;
    }
    if (key === 'view' || key.charCodeAt(0) === 35) {          // at an enclosure: stop and watch for a bit
      if (key !== 'view') g.vis[key.slice(1)] = 1;
      g.goal = g.leaving ? 'exit' : null;
      if (!g.leaving) { g.moving = false; g.wait = (.15 + rnd() * .2) * HOURS(); g.viewCd = 0; return; }
      wander(g, g.tx, g.tz); return;
    }
    const o = F.at.get(g.tz * N + g.tx);
    if (o && W.object(o.u) === o && !o.s.broken) { const r = startUse(g, o); if (r) return; }
    g.goal = g.leaving ? 'exit' : null;
    wander(g, g.tx, g.tz);
  }

  /* ---------- using stands, restrooms, benches ---------- */
  const NEED_BIT = { hunger: 1, thirst: 2, bathroom: 4, energy: 8 }, NEED_IX = { hunger: 0, thirst: 1, bathroom: 2, energy: 3 };
  /* Returns true when the guest is now being served or is waiting in line (either way, don't wander off). */
  function startUse(g, o) {
    const gu = o.def.gu, need = gu.need, price = o.s.price || 0, ab = absHour(S.park);
    if (need !== 'energy' && price > 0) {
      if (price > g.money) { say(g, 'broke'); g.miss[need] = ab + 2; g.tries = 0; return false; }
      const ratio = price / Math.max(.5, gu.fair);
      const refuse = need === 'bathroom' ? CC.clamp((price - 1) * .3, 0, .9) : CC.clamp((ratio - 1.2) * 1.4, 0, .95);
      if (g.tries === 0 && rnd() < refuse) {
        say(g, 'pricey', { item: gu.item, price: CC.fmtMoney(price) }); g.mood -= .07; g.gripe++; bubble(g, '😡');
        g.miss[need] = ab + 1.2; sfx('boo', g.wx, g.wz, 6);
        return false;
      }
    }
    if (need !== 'energy') {
      const b = busy.get(o.u) || 0;
      if (b >= (gu.cap || 3)) {                               // full: wait in line a little, then give up
        if (NEED_BIT[need] && g[need] > .5) { g.tries = 0; g.miss[need] = ab + .4; return false; }   // not urgent: come back later
        if (++g.tries > g.pat) {
          g.tries = 0; g.lines++; g.mood -= .05; g.miss[need] = ab + .6;
          if (NEED_BIT[need]) g.lineBit |= NEED_BIT[need];
          say(g, 'queue'); return false;
        }
        g.moving = false; g.wait = .1 * HOURS(); return true;
      }
      busy.set(o.u, b + 1);
    }
    g.tries = 0; if (NEED_BIT[need]) { g.nf &= ~NEED_BIT[need]; g.lineBit &= ~NEED_BIT[need]; }
    g.state = 'use'; g.use = o; g.goal = null; g.moving = false;
    g.wait = (need === 'energy' ? CC.clamp((1 - g.energy) / 1.6, .2, .45) : gu.hours) * HOURS();
    if (o.def.onPath) g.rotY = o.r * Math.PI / 2;
    else if (o.mesh) g.rotY = Math.atan2(o.mesh.position.x - g.wx, o.mesh.position.z - g.wz);
    return true;
  }
  function finishUse(g) {
    const o = endUse(g); g.state = 'walk';
    if (o && W.object(o.u) === o && !o.s.broken) {
      const gu = o.def.gu, s = o.s, price = s.price || 0, need = gu.need;
      if (need === 'energy') {
        g.energy = Math.max(g.energy, .95); g.mood += g.type === 'senior' ? .08 : .03; if (rnd() < .3) say(g, 'rest');
        if (g.type === 'senior' && !g.rested) { g.rested = 1; g.capAdd += .03; }   // a good sit-down makes a senior's day
      } else if (g.money >= price) {
        const q = pg();
        if (price > 0) {
          g.money -= price; g.spent += price; CC.econ.earn(price, 'shops'); sfx('cash', o.x, o.z, .7);
          q.sales = (q.sales || 0) + price; shopAcc.set(o.u, (shopAcc.get(o.u) || 0) + price);
        }
        if (gu.cogs) { CC.econ.charge(gu.cogs, 'shops'); q.cogs = (q.cogs || 0) + gu.cogs; }
        s.sold = (s.sold || 0) + 1; s.rev = (s.rev || 0) + price;
        const ratio = price / Math.max(.5, gu.fair), a = { item: gu.item, price: CC.fmtMoney(price) };
        if (need === 'hunger') { g.hunger = Math.min(1, g.hunger + gu.fill); g.trash = 1; g.trashH = 0; }
        else if (need === 'thirst') { g.thirst = Math.min(1, g.thirst + gu.fill); g.bathroom = Math.max(0, g.bathroom - .15); g.trash = 1; g.trashH = 0; }
        else if (need === 'bathroom') { g.bathroom = 1; if (rnd() < .3) sfx('flush', o.x, o.z, 3); if (price > 1) { g.mood -= .04; g.gripe++; } }
        else if (need === 'treat') { g.hunger = Math.min(1, g.hunger + gu.fill); g.treated++; g.mood += g.kid ? .08 : .05; g.trash = 1; g.trashH = 0; if (rnd() < .5) say(g, 'treat', a); }
        else if (need === 'gift') { g.gifted = true; g.mood += .1; g.fun = Math.min(1, g.fun + .05); say(g, 'plush', { sp: g.fav || 'critter' }); }
        if (gu.fun) g.fun = Math.min(1, g.fun + gu.fun * (o.t === 'icecream' && summer ? 2 : 1));
        if (need === 'hunger' || need === 'thirst') {
          if (price > 0 && ratio <= .8) { g.mood += .05; if (rnd() < .5) say(g, 'bargain', a); }
          else if (ratio > 1.2) { g.mood -= .05; g.gripe++; say(g, 'ouch', a); }
          else if (rnd() < .35) say(g, 'tasty', a);
        } else if (ratio > 1.2 && need !== 'bathroom') { g.mood -= .04; g.gripe++; }
      }
    }
    g.goal = g.leaving ? 'exit' : null;
    nextStep(g);
  }

  /* ---------- rides, shows and viewing towers (CC.attractions) ---------- */
  const isTunnel = a => String(a.id).indexOf('tunnel:') === 0;
  const attName = a => String(a.name || (a.kind === 'show' ? 'show' : isTunnel(a) ? 'underwater tunnel' : a.kind === 'view' ? 'viewing tower' : 'ride')).toLowerCase();
  const attCap = a => a.cap > 0 ? a.cap : 8;
  function attOpen(a) { try { return !a.open || !!a.open(); } catch (e) { return false; } }
  function attSees(a) {
    const c = seesCache.get(a.id);
    if (c && realT - c.t < 4 && realT >= c.t) return c.ids;
    let ids = null; try { ids = a.sees ? a.sees() : null; } catch (e) {}
    if (!Array.isArray(ids)) ids = EMPTY; else if (ids.length) ids = ids.slice(0, 16);   // (owners may reuse their array)
    seesCache.set(a.id, { t: realT, ids });
    return ids;
  }
  /* What guests think a turn is worth: more fun and more animals on show = a higher fair price. */
  function attFair(a) {
    if (!a) return 1;
    if (a.kind === 'view') {                                   // a look: the owner's own fair price (underwater tunnels), else free is fair
      if (+a.fair > 0) return Math.max(1, Math.round(+a.fair));
      if (!(+a.fee > 0)) return 1;                             // (a paid look with no fair price of its own: half a ride with the same fun)
    }
    return Math.max(1, Math.round((1.5 + 20 * CC.clamp(+a.fun || 0, 0, 1) + .4 * Math.min(attSees(a).length, 10)) * (a.kind === 'show' ? 1.15 : a.kind === 'view' ? .5 : 1)));
  }
  function attStat(a) {
    const q = pg(), m = q.attr || (q.attr = {});
    return m[a.id] || (m[a.id] = { today: 0, total: 0, income: 0, earned: 0, k: (a.kind || 'ride').charAt(0), d: S.park.day });
  }
  function hide(g, on) {
    if (g.hid === on) return;
    g.hid = on; g.root.visible = !on;
    if (on) { W.removeSelectable(g.root); if (g.bubEnd > realT && fxOn() && CC.fx.unbubble) CC.fx.unbubble(g.key); }
    else W.addSelectable(g.root, 'guest', g);
  }
  /* Count who is inside and who is on the way, from the guests themselves, so `busy` can never drift. */
  function sweepAttractions() {
    const L = CC.attractions && CC.attractions.list ? CC.attractions.list() : EMPTY;
    let sig = L.length; hasRide = everRide; hasShow = everShow; catRide = catShow = false;
    for (let k = 0; k < L.length; k++) {
      const a = L[k]; a.busy = 0; sig = (sig * 31 + Math.floor(a.x) * 67 + Math.floor(a.z) + String(a.id).length) | 0;
      if (a.kind === 'ride') hasRide = true; else if (a.kind === 'show') hasShow = true;
      if (a.fee > 0) { if (a.cat === 'shows') catShow = true; else catRide = true; }
    }
    attHead.clear();
    for (let k = 0; k < G.length; k++) {
      const g = G[k]; if (g.dead) continue;
      if (g.state === 'ride') {
        const a = CC.attractions.get(g.attId);
        if (a) { a.busy++; g.att = a; } else if (g.wait > .01) g.wait = .01;   // it was removed with them inside: out they come
      } else if (g.att) {
        if (g.goal && g.goal === g.attKey) attHead.set(g.att.id, (attHead.get(g.att.id) || 0) + 1); else g.att = null;
      }
    }
    ATT = L;
    if (sig !== attSig) { attSig = sig; attVer++; for (const k in fields) if (k.charCodeAt(0) === 64) delete fields[k]; }
  }
  /* Pick a ride, show or tower worth the walk. Returns true when the guest is now heading for one. */
  function chooseAttraction(g, ab) {
    const gx = g.tx, gz = g.tz, wantFun = g.fun < .8;
    let best = null, bs = 0;
    for (let k = 0; k < ATT.length; k++) {
      const a = ATT[k]; if (g.attNo && g.attNo[a.id]) continue;
      const view = a.kind === 'view', fee = +a.fee || 0;
      if ((!view || fee > 0) && g.rides >= g.rideMax) continue;
      if (fee > g.money) continue;
      const load = ((a.busy || 0) + (attHead.get(a.id) || 0)) / attCap(a); if (load >= 1) continue;   // full, or about to be
      if (!attOpen(a)) continue;
      const ids = attSees(a); let fresh = 0;
      for (let j = 0; j < ids.length; j++) if (!g.seen[ids[j]]) fresh++;
      if (!wantFun && !fresh) continue;
      const dist = Math.abs(a.x - gx) + Math.abs(a.z - gz);
      let s = .3 + (+a.fun || 0) * (wantFun ? 1.5 : .5) + Math.min(fresh, 4) * .12 - dist * .012 - load * .5 + rnd() * .35;
      if (wet) s += view && !isTunnel(a) ? -.3 : .2;            // in the rain, covered seats beat an open tower
      if (g.kid) s += a.kind === 'ride' ? .15 : isTunnel(a) ? .1 : 0;                       // kids head for the rides first
      else if (g.type === 'senior') s += a.kind === 'ride' ? -.25 : .1;                   // seniors would rather sit at a show or enjoy a view
      if (a.kind === 'show') s += .3;                           // a show is only on now and then: don't miss it
      if (s > bs) { bs = s; best = a; }
    }
    if (!best) return false;
    const key = '@' + best.id;
    if (!reachable(key, gx, gz)) { (g.attNo || (g.attNo = {}))[best.id] = 1; return false; }
    g.goal = g.attKey = key; g.att = best; g.tries = 0;
    attHead.set(best.id, (attHead.get(best.id) || 0) + 1);
    return true;
  }
  /* At the entrance: too pricey? full? Otherwise pay and go in. Returns true when boarding or waiting in line. */
  function board(g) {
    const a = g.att && CC.attractions.get(g.att.id), ab = absHour(S.park);
    if (!a || g.leaving) return false;
    g.att = a;
    if (!attOpen(a)) { g.miss.ride = ab + .5; g.tries = 0; return false; }
    const fee = +a.fee || 0, view = a.kind === 'view', nm = attName(a), no = g.attNo || (g.attNo = {});
    let ratio = 0;
    if (fee > 0) {
      if (fee > g.money) { say(g, 'broke'); no[a.id] = 1; g.tries = 0; return false; }
      ratio = fee / attFair(a);
      if (g.tries === 0 && rnd() < CC.clamp((ratio - 1.2) * 1.4, 0, .95)) {
        say(g, 'ridepricey', { ride: nm, price: CC.fmtMoney(fee) }); g.mood -= .06; g.gripe++; bubble(g, '😡');
        no[a.id] = 1; g.miss.ride = ab + .6; sfx('boo', g.wx, g.wz, 6);
        return false;
      }
    }
    if ((a.busy || 0) >= attCap(a)) {                           // full: wait a little, then give up
      if (++g.tries > g.pat) { g.tries = 0; g.lines++; g.mood -= .04; no[a.id] = 1; g.miss.ride = ab + .6; say(g, 'ridefull', { ride: nm }); return false; }
      g.moving = false; g.wait = .1 * HOURS(); return true;
    }
    g.tries = 0; g.state = 'ride'; g.goal = null; g.moving = false; g.attId = a.id;
    g.wait = CC.clamp(+a.secs || (view ? .15 : .4), .03, 3) * HOURS();
    a.busy = (a.busy || 0) + 1;
    const st = attStat(a), q = pg();
    st.today++; st.total++; st.d = S.park.day; q.rideN = (q.rideN || 0) + 1;
    if (fee > 0) {
      const shows = a.cat === 'shows';
      g.money -= fee; g.rideSpent += fee; CC.econ.earn(fee, shows ? 'shows' : 'rides'); sfx('cash', a.x, a.z, .7);
      st.income += fee; st.earned = (st.earned || 0) + fee;
      if (shows) q.showInc = (q.showInc || 0) + fee; else q.rideInc = (q.rideInc || 0) + fee;
      attAcc.set(a.id, (attAcc.get(a.id) || 0) + fee);
    }
    if (!view || fee > 0) g.rides++;
    hide(g, true);
    try { if (a.onBoard) a.onBoard(g); } catch (e) { console.error(e); }
    return true;
  }
  /* Out of the ride for any reason that isn't the normal end (guest removed, park closed or unloaded). */
  function endRide(g) {
    if (g.state !== 'ride') return;
    const a = CC.attractions ? CC.attractions.get(g.attId) : null;
    g.state = 'walk'; g.attId = null; g.att = null;
    if (a) { a.busy = Math.max(0, (a.busy || 0) - 1); try { if (a.onLeave) a.onLeave(g); } catch (e) { console.error(e); } }
  }
  function finishRide(g) {
    const a = CC.attractions.get(g.attId);
    g.state = 'walk'; g.attId = null; g.att = null; hide(g, false);
    if (a) {
      a.busy = Math.max(0, (a.busy || 0) - 1);
      const fee = +a.fee || 0, nm = attName(a), tun = isTunnel(a), f = CC.clamp(+a.fun || 0, 0, 1) * (g.kid && (a.kind === 'ride' || tun) ? 1.15 : 1);
      g.fun = Math.min(1, g.fun + f); g.rideFun = Math.min(.2, g.rideFun + f * .5); g.mood += .05;
      const ids = attSees(a); let fresh = null, fa = 0;
      for (let k = 0; k < ids.length; k++) {
        const sp = CC.SPECIES && CC.SPECIES[ids[k]]; if (!sp) continue;
        let app = (sp.appeal || 5) * (sp.legendary ? 1.5 : 1); if (g.fan) app *= sp.theme === g.fan ? 1.6 : .85;
        if (!g.seen[sp.id]) {
          g.seen[sp.id] = 1; g.seenN++; if (g.fan && sp.theme === g.fan) g.favN++;
          g.fun = Math.min(1, g.fun + (.05 + .01 * Math.min(app, 16)) * (tun ? 1 : .6));   // a quick look from the ride: a bit less than up close (a tunnel is as close as it gets)
          if (app > fa) { fa = app; fresh = sp; }
        }
        if (app > g.favApp) { g.favApp = app; g.fav = sp.name; }
      }
      const ratio = fee > 0 ? fee / attFair(a) : 0, args = { ride: nm, price: CC.fmtMoney(fee), sp: fresh ? fresh.name : '' };
      if (fee > 0 && ratio > 1.2) { g.mood -= .04; g.gripe++; say(g, 'rideouch', args); }
      else if (fee > 0 && ratio <= .8 && rnd() < .4) { g.mood += .04; say(g, 'ridebargain', args); }
      else if (fresh && rnd() < .5) say(g, tun ? 'tunnelsaw' : 'ridesaw', args);
      else if (rnd() < .7) say(g, a.kind === 'show' ? 'show' : tun ? 'tunnel' : a.kind === 'view' ? 'viewtop' : 'ride', args);
      if (!g.leaving && f >= .2 && rnd() < .35) { bubble(g, '😍'); g.cheerT = 1; }
      try { if (a.onLeave) a.onLeave(g); } catch (e) { console.error(e); }
    }
    g.goal = g.leaving ? 'exit' : null;
    nextStep(g);
  }
  /* A gentle, one-time hint per kind that guests would enjoy a ride or a show. Never an alert. */
  function wish(g) {
    const kind = !hasRide && (hasShow || rnd() < .6) ? 'wantride' : !hasShow ? 'wantshow' : null;
    g.wished = 1; if (!kind) return;
    say(g, kind === 'wantride' && g.kid ? 'kidride' : kind);
    const q = pg(), p = S.park, n = q.wishN || (q.wishN = {}), done = q.nudged || (q.nudged = {});
    n[kind] = (n[kind] || 0) + 1;
    if (done[kind] || n[kind] < 6 || p.day - (q.nudgeDay || -9) < 3) return;
    done[kind] = 1; q.nudgeDay = p.day;
    const R = CC.research, has = id => { try { return !!R.has(id); } catch (e) { return false; } };
    if (kind === 'wantride') CC.news(has('rides_jeep') || has('rides_monorail') || has('rides_sky') ? 'Some guests are wishing for a ride. You can build one from the Guests menu.' : 'Some guests are wishing for a ride. Research can unlock a jeep safari, a monorail and a skyride.', 'info');
    else CC.news(has('shows') ? 'Guests are asking if there is a show today. A show arena with a trainer would make their day.' : 'Guests are asking if there is a show today. Research can unlock a show arena.', 'info');
  }
  function flushAttractions() {
    if (!attAcc.size) return;
    let shown = 0;
    for (const [id, amt] of attAcc) {
      const a = CC.attractions.get(id);
      if (a && amt > 0 && fxOn()) { if (shown >= 2) continue; CC.fx.float('+' + CC.fmtMoney(amt), Math.floor(a.x) + .5, Math.floor(a.z) + .5, 'money'); shown++; }
      attAcc.delete(id);
    }
  }
  function readWeather() {
    const w = CC.weather; wKind = 'clear'; wFactor = 1;
    if (w) try { wKind = w.kind || 'clear'; const f = w.guestFactor ? +w.guestFactor() : 1; if (f > 0) wFactor = CC.clamp(f, .4, 1.25); } catch (e) {}
    wet = wKind === 'rain' || wKind === 'storm' || wKind === 'snow';
    wEnv = wKind === 'storm' ? -.06 : wet ? -.04 : wKind === 'heat' ? -.02 : 0;
  }

  /* ---------- leaving ---------- */
  /* The one or two things that decided how this guest's day went, as a parting thought. */
  function verdict(g, why) {
    if (why === 'closing' || why === 'closed' || why === 'unhappy' || why === 'bored' || why === 'broke' || why === 'tired') {
      if (why === 'unhappy' || why === 'bored') {
        if (g.nf & 1) return 'nofood'; if (g.nf & 2) return 'nodrink'; if (g.nf & 4) return 'notoilet';
        if (!g.seenN) return 'empty';
      }
      return why;
    }
    if (g.nf & 4) return 'notoilet'; if (g.nf & 1) return 'nofood'; if (g.nf & 2) return 'nodrink';
    if (!g.seenN) return ZOO.count ? 'empty' : 'nothing';
    if (g.happy >= .8) return 'great';
    if (g.happy >= .7 && g.fav && g.seenN >= 4) return 'loved';
    if (g.fan && g.favN < 3 && g.fun < .8) return g.fan === 'dino' ? (g.favN ? 'dinomore' : 'dinonone') : g.favN ? 'cremore' : 'crenone';
    if (g.gripe >= 2) return 'pricey2';
    if (g.lines >= 2) return 'queue';
    if (g.mess >= 3) return 'litter';
    if (g.seenN < 4 && g.fun < .7) return 'fewanimals';
    if (g.nf & 8) return 'nobench';
    return 'done';
  }
  function startLeaving(g, why) {
    if (g.leaving) return;
    g.leaving = true; g.final = g.happy;                        // how the day went is decided here, not on the walk to the gate
    if ((why === 'closing' || why === 'closed') && absHour(S.park) - g.arrAbs < 2.5) g.short = true;
    const v = verdict(g, why);
    if (v === 'pricey2') { g.thought = 'Fun, but everything costs too much.'; g.recent.unshift({ k: 'pricey', text: g.thought }); if (g.recent.length > 5) g.recent.length = 5; }
    else say(g, v, { sp: g.fav || 'animal' });
    if (why === 'unhappy') { sfx('boo', g.wx, g.wz, 3); bubble(g, '😡'); }
    else if (v === 'great' || v === 'loved') bubble(g, '😍');
    const t = g.tx, z = g.tz;
    if (why !== 'unhappy' && why !== 'closing' && why !== 'closed' && g.money >= 12 && !g.gifted && g.happy > .5 && rnd() < (g.favN ? .5 : .35) && reachable('gift', t, z)) g.goal = 'gift';
    else g.goal = 'exit';
    if (g.state !== 'use' && !g.moving && g.wait > 0) g.wait = 0;
  }
  function review(g) {
    const score = CC.clamp(g.happy * .7 + Math.min(1, g.seenN / 10) * .3, 0, 1), stars = Math.max(1, Math.round(score * 5));
    const f = score > .72 ? 2 + Math.round((score - .72) * 12) : score < .45 ? -2 - Math.round((.45 - score) * 8) : 1;
    const quote = pick(score > .72 ? ['A wild ride from the gate to the gift shop. Go!', 'I laughed, I cried, I hugged a plush. Two big thumbs up!', "The most fun I've had since my pager broke.", 'Totally rad. Bring the whole family.']
      : score < .45 ? ["I've seen better zoos in a cereal box.", 'Grumpy guests, grumpy critters. Pass.', 'My feet hurt and I barely saw a thing.']
        : ['Pleasant enough. Bring snacks.', 'Some real gems here, and some real gaps.', 'A decent day out. Not quite legendary.']);
    CC.news(`${g.name} gave the park ${stars} star${stars > 1 ? 's' : ''}: "${quote}"`, f > 0 ? 'good' : 'bad');
    if (CC.park && CC.park.addFame) CC.park.addFame(f, 'VIP review');
  }
  function injure(g, name) {
    const p = S.park, q = pg(), now = absHour(p);
    q.injured = (q.injured || 0) + 1;
    const pay = g.vip ? 600 : 250;                              // doctor's bill and a big apology
    CC.econ.charge(pay, 'other'); q.hurtPaid = (q.hurtPaid || 0) + pay;
    q.scare = Math.min(.3, (q.scare || 0) + .06);               // word gets around; it fades over a few days
    if (fxOn()) CC.fx.float('−' + CC.fmtMoney(pay), g.wx, g.wz, 'bad');
    if (now - newsInjuredAt > 1) { newsInjuredAt = now; CC.news(`A guest was hurt by an escaped ${name}! You paid ${CC.fmtMoney(pay)} to make it right.`, 'bad', { x: g.wx, z: g.wz }); }
    if (CC.park && CC.park.addFame) CC.park.addFame(g.vip ? -6 : -2, 'Guest hurt');
    for (let k = 0; k < G.length; k++) {                        // everyone who saw it is shaken
      const o = G[k]; if (o === g || o.dead || o.hid || o.state === 'arrive' || o.state === 'depart') continue;
      const dx = o.wx - g.wx, dz = o.wz - g.wz; if (dx * dx + dz * dz > 64) continue;
      o.mood -= .15; if (rnd() < .3) say(o, 'scared');
    }
    g.happy = 0; despawn(g);
  }
  function checkThreat(g) {
    let arr = null; try { arr = CC.animals.threats(g.wx, g.wz, 6); } catch (e) {}
    if (!arr || !arr.length) return;
    let worst = null, wd = 1e9;
    for (let k = 0; k < arr.length; k++) { const a = arr[k], dx = aX(a) - g.wx, dz = aZ(a) - g.wz, d = dx * dx + dz * dz; if (d < wd) { wd = d; worst = a; } }
    const sp = aSp(worst), name = sp ? sp.name : 'wild animal';
    if (!g.flee) {
      g.flee = true; g.leaving = true; g.goal = 'exit'; g.mood -= .25;
      say(g, 'flee', { sp: name }); g.bubNext = 0; bubble(g, '😱', true);
      if (g.state === 'use') { endUse(g); g.state = 'walk'; g.wait = 0; nextStep(g); }
      else if (!g.moving) g.wait = 0;
    }
    if (S.park.hard) {                                          // hardcore only: a dangerous animal this close can hurt someone
      let biter = null;
      if (CC.animals.attackCheck) { try { biter = CC.animals.attackCheck(g.wx, g.wz); } catch (e) {} }   // (animals.js spaces the bites out)
      else if (sp && (sp.danger || 0) >= 2 && wd < 1.44 && rnd() < .5) biter = worst;
      if (biter) {
        if (guarded(g) && rnd() < .6) { if (!g.saved) { g.saved = 1; say(g, 'guardsave'); } }   // a guard close by usually gets in the way in time
        else { const bs = aSp(biter); injure(g, bs ? bs.name : name); }
      }
    }
  }

  /* ---------- the guest brain (runs about twice a second per guest) ---------- */
  const need01 = v => v >= .5 ? 1 : v * 2;
  function think(g, hrs) {
    const p = S.park, ab = absHour(p), sen = g.type === 'senior';
    g.hunger = Math.max(0, g.hunger - hrs * .11);
    g.thirst = Math.max(0, g.thirst - hrs * (summer || wKind === 'heat' ? .2 : .16));
    g.bathroom = Math.max(0, g.bathroom - hrs * .09);
    if (!(g.state === 'use' && g.use && g.use.def.gu.need === 'energy')) g.energy = Math.max(0, g.energy - hrs * (sen ? .12 : g.kid ? .06 : .08));
    g.fun = Math.max(0, g.fun - hrs * (g.kid ? .05 : .04));
    g.mood = CC.clamp(g.mood * Math.max(0, 1 - hrs * .35), -.5, .3);
    if (g.state === 'arrive' || g.state === 'depart' || g.tx < 0) return;
    updateGrids();
    const i = g.tz * N + g.tx;

    if (g.state === 'ride') {                                  // inside a ride or show: safe, dry and busy
      const nd = (need01(g.hunger) + need01(g.thirst) + need01(g.bathroom) + need01(g.energy)) / 4;
      g.happy += (CC.clamp(.15 + g.fun * .5 + nd * .25 + g.mood + g.base, 0, 1) - g.happy) * Math.min(1, hrs * 1.5);
      return;
    }
    if (threatOn) { checkThreat(g); if (g.dead) return; }

    // looking at animals
    // (a path within three tiles of an enclosure gives a view of every animal living in it)
    if (g.state !== 'use' && viewGrid[i] && --g.viewCd <= 0) {
      g.viewCd = 2;
      const a1 = encAnimals.get(viewE1[i]), a2 = viewE2[i] >= 0 ? encAnimals.get(viewE2[i]) : null;
      if (a1 && a1.length) look(g, a1, hrs * 2, i, encMul.get(viewE1[i]) || 1, viewE1[i]);
      if (a2 && a2.length) look(g, a2, hrs * 2, i, encMul.get(viewE2[i]) || 1, viewE2[i]);
      if (!a1 && !a2 && CC.animals && CC.animals.near) {       // no animal list to go by: fall back to whoever is close
        let arr = null; try { arr = CC.animals.near(g.wx, g.wz, 6); } catch (e) {}
        if (arr && arr.length) look(g, arr, hrs * 2, i, 1, -1);
      }
    }

    // trash
    if (g.trash) {
      g.trashH += hrs;
      const b = binGrid[i];
      if (b) {
        const o = W.object(b);
        if (o && !o.s.broken && (o.s.fill || 0) < BIN_CAP) { o.s.fill = (o.s.fill || 0) + 1; g.trash = 0; jobsDirty = true; if (o.s.fill >= BIN_CAP) bver++; }
      }
      if (g.trash && g.trashH > 1.2 && rnd() < .12 && !(rnd() < .5 && guarded(g))) { dropLitter(g.tx, g.tz); g.trash = 0; }   // (people think twice with a guard watching)
    }

    // mood from surroundings
    let env = 0, lc = 0;
    if (litList.length) for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) { const xx = g.tx + dx, zz = g.tz + dz; if (xx >= 0 && zz >= 0 && xx < N && zz < N) lc += lit[zz * N + xx]; }
    if (lc) { env -= Math.min(.2, lc * (sen ? .045 : .03)); if (lc >= 3) { g.mess++; if (!g.leaving && rnd() < .08) say(g, 'litter'); } }   // seniors like it tidy
    const dc = decorGrid[i];
    if (dc) {
      if (sen) { env += Math.min(.12, dc * .025); if (dc >= 3 && !g.leaving && rnd() < .02) say(g, 'senshade'); }   // and green and shady
      else { env += Math.min(.08, dc * .015); if (dc >= 5 && !g.leaving && rnd() < .02) say(g, 'pretty'); }
    }
    if (W.path(g.tx, g.tz) === 2) env += .02;
    if (p.hour >= 17.5 || p.hour < 5.5) {                      // dusk and after dark: lamps make all the difference
      const dark = darkAt(p.hour);
      if (!lampGrid[i]) { env -= dark ? .06 : .03; if (!g.leaving && rnd() < (dark ? .03 : .01)) say(g, 'dark'); }
      else if (dark) { env += .03; if (!g.lampSaid && !g.leaving && rnd() < .02) { g.lampSaid = 1; say(g, 'lamps'); } }
    }
    if (wEnv && g.state !== 'use') {                           // out in the rain, snow or heat (under a stand's awning is fine)
      env += sen && wKind === 'heat' ? wEnv * 1.5 : wEnv;
      if (g.wxSaid < 2 && !g.leaving && TH[wKind] && rnd() < .02) { g.wxSaid++; say(g, wKind); }
    }
    const needs = (need01(g.hunger) + need01(g.thirst) + need01(g.bathroom) + need01(g.energy)) / 4, low = Math.min(g.hunger, g.thirst, g.bathroom, g.energy);
    const nf = g.nf & 7, cant = nf ? ((nf & 1) + ((nf >> 1) & 1) + ((nf >> 2) & 1)) * .09 : 0;   // can't find food, a drink or a restroom
    const target = CC.clamp(.15 + g.fun * .5 + needs * .25 + env + g.mood + g.base - cant - (low < .12 ? .1 : 0), 0, 1);
    g.happy += (target - g.happy) * Math.min(1, hrs * 1.5);

    if (g.state === 'use' || g.flee) return;

    // unhappy guests make a mess
    if (g.happy < .3 && rnd() < .006 && !guarded(g)) dropLitter(g.tx, g.tz);   // (not with a guard in sight)
    if (g.happy < .2 && rnd() < .004 && !guarded(g)) vandalize(g);

    // time to go?
    if (!g.leaving) {
      let why = null;
      if (p.hour >= closeHour() || p.hour < 7) why = 'closing';
      else if (g.happy < .2 && ab - g.arrAbs > 1) why = 'unhappy';
      else if (ab >= g.leaveAt && !(g.goal && NEED_BIT[g.goal] && g[g.goal] < .3)) why = 'done';   // (finish that snack or restroom trip first)
      else if (g.money < 1 && g.fun < .4) why = 'broke';
      else if (g.energy < .05 && !reachable('energy', g.tx, g.tz)) why = 'tired';
      else if (!g.seenN && ab - g.arrAbs > 3.5 && !(g.goal && g.goal.charCodeAt(0) === 35)) why = 'bored';
      else if (g.fun < .1 && ab - g.arrAbs > 1.5) why = 'bored';
      if (why) { startLeaving(g, why); return; }
      chooseGoal(g, ab);
    }
  }
  const NEEDS = [['bathroom', .35, 'toilet', 'notoilet', '🚻'], ['thirst', .45, 'thirsty', 'nodrink', '🥤'], ['hunger', .45, 'hungry', 'nofood', '🍔'], ['energy', .3, 'tired', 'nobench', '']];
  function chooseGoal(g, ab) {
    if (g.goal) return;
    let best = null, bv = 9;
    const sen = g.type === 'senior';                            // seniors look for a bench well before they are worn out
    for (let k = 0; k < NEEDS.length; k++) { const n = NEEDS[k], v = g[n[0]]; if (v < (k === 3 && sen ? .45 : n[1]) && v < bv && g.miss[n[0]] < ab) { best = n; bv = v; } }
    if (best) {
      const bit = NEED_BIT[best[0]];
      if (reachable(best[0], g.tx, g.tz)) {
        g.goal = best[0]; g.nf &= ~bit;
        if (rnd() < .5) say(g, best[2]);
        if (bv < .2 && best[4]) bubble(g, best[4]);
      } else {
        g.miss[best[0]] = ab + 1.2; g.mood -= best[0] === 'energy' ? .04 : .07; g.nf |= bit;
        say(g, sen && best[0] === 'energy' ? 'senbench' : best[3]); if (best[4]) bubble(g, best[4]);
      }
      if (!g.moving && g.wait > 0) g.wait = 0;
      return;
    }
    if (g.nf) { if (g.hunger > .45) g.nf &= ~1; if (g.thirst > .45) g.nf &= ~2; if (g.bathroom > .35) g.nf &= ~4; if (g.energy > (sen ? .45 : .3)) g.nf &= ~8; }
    if (!g.moving && g.wait > 0) return;                       // standing at an enclosure, watching
    // a ride, a show or a viewing tower (a bit more often when it's wet out)
    if (ATT.length && g.miss.ride < ab && ab - g.arrAbs > .5 && rnd() < (wet ? .5 : g.kid ? .45 : .35)) {
      if (chooseAttraction(g, ab)) return;
      g.miss.ride = ab + .4;
    }
    // no rides or shows yet in a good-sized zoo: a few guests say they'd like one
    if (!g.wished && !(hasRide && hasShow) && ZOO.species >= 5 && g.fun < .7 && ab - g.arrAbs > 1.2 && rnd() < (g.kid ? .015 : .006)) wish(g);
    // a treat on a whim (more often in summer)
    if (g.treated < (g.kid ? 2 : 1) && g.money >= 6 && g.miss.treat < ab && ab - g.arrAbs > .7 && rnd() < (summer ? .06 : .035) * (g.kid ? 2 : 1)) {
      if (reachable('treat', g.tx, g.tz) && field('treat').dist[g.tz * N + g.tx] < 14) g.goal = 'treat';
      else { g.miss.treat = ab + 2; if (g.kid && !hasTreat && rnd() < .5) say(g, 'kidtreat'); }
      return;
    }
    if (!g.gifted && g.money >= 12 && g.happy > .6 && ab - g.arrAbs > 1.5 && g.miss.gift < ab && rnd() < (g.favN ? .07 : .04)) {
      if (reachable('gift', g.tx, g.tz)) g.goal = 'gift'; else g.miss.gift = ab + 3;
      return;
    }
    // passing a stand anyway? Top up before it gets urgent (so stands along the way get used)
    const here = g.tz * N + g.tx;
    for (let k = 0; k < 3; k++) {
      const n = NEEDS[k], v = g[n[0]];
      if (v >= (k ? .58 : .5) + (wet ? .12 : 0) || g.miss[n[0]] >= ab) continue;   // (in the rain a stand's awning looks good sooner)
      const d = field(n[0]).dist[here];
      if (d >= 0 && d <= (wet ? 8 : 5)) { g.goal = n[0]; return; }
    }
    // go and see the nearest enclosure they haven't visited yet
    if (g.miss.view < ab && (!g.seenN || rnd() < .7)) {
      const n = encIds.length;
      if (!n) { g.miss.view = ab + 1; if (rnd() < .3) say(g, ZOO.count ? 'empty' : 'nothing'); return; }
      const s0 = (rnd() * n) | 0; let bestId = -1, bd = 1e9;
      for (let k = 0; k < n && k < 14; k++) {
        const id = encIds[(s0 + k) % n]; if (g.vis[id]) continue;
        const d = field(encKeys[(s0 + k) % n]).dist[here];
        if (d < 0) { g.vis[id] = 1; continue; }                 // can't get there: don't keep trying
        const dd = d + rnd() * 6; if (dd < bd) { bd = dd; bestId = id; }
      }
      if (bestId >= 0) { g.goal = '#' + bestId; return; }
      // seen it all: wander back past a favourite
      g.miss.view = ab + .5;
      if (g.fun < .6 && !viewGrid[here] && reachable('view', g.tx, g.tz)) g.goal = 'view';
    }
  }
  /* Guests keep finding a night animal asleep: tell the player, once per park, that the zoo can stay open late. */
  function napNudge(sp) {
    const q = pg(), done = q.nudged || (q.nudged = {});
    q.napN = (q.napN || 0) + 1;
    if (q.late || done.late || q.napN < 6) return;
    done.late = 1;
    CC.news(`Guests keep finding the ${sp.name} asleep. It wakes up after dark. To stay open late, open the ★ menu and pick Opening hours.`, 'info');
  }
  function look(g, arr, h, i, mul, encId) {
    let best = null, bestApp = 0, fresh = null, freshApp = 0, freshBaby = false, freshRaw = null, sum = 0, cnt = 0, nap = null, said = false;
    const n = Math.min(arr.length, 10), night = darkAt(S.park.hour), fan = g.fan;
    for (let k = 0; k < n; k++) {
      const a = arr[k], sp = aSp(a); if (!sp) continue;
      const raw = a.a || a, zz = asleep(raw);
      let app = a.appeal != null ? a.appeal : (sp.appeal || 5) * (raw.baby ? 1.2 : 1) * (raw.shiny ? 1.3 : 1) * (sp.legendary ? 1.5 : 1) *
        (zz ? .4 : sp.nocturnal && night ? 1.3 : 1) * (raw.themed ? 1.15 : 1) * (raw.tun ? 1.15 : 1);
      if (fan) {                                                // dino nerds and creature collectors: their thing first, the rest is a side show
        if (sp.theme !== fan) app *= .85;
        else { app *= 1.6; if (fan === 'creature') { if (raw.themed) app *= 1.2; if (sp.legendary || raw.shiny) app *= 1.15; } }
      } else if (g.kid) {
        if (sp.theme === 'creature') app *= 1.3;
        if (raw.baby || (sp.size || 2) <= 1) app *= 1.2;        // small and cute
      }
      if (mul !== 1) app *= mul;                                // glass walls show them off; netting hides them a little
      const hf = a.happy != null ? .4 + .75 * a.happy : 1;       // happy animals are much more fun to watch
      sum += app; cnt++; g.hfSum += hf; g.hfN++;
      if (raw.home != null) g.vis[raw.home] = 1;
      if (app > bestApp) { bestApp = app; best = sp; }
      if (!g.seen[sp.id]) {
        g.seen[sp.id] = 1; g.seenN++; if (fan && sp.theme === fan) g.favN++;
        g.fun = Math.min(1, g.fun + (.05 + .01 * Math.min(app, 16)) * hf); g.mood += .03;
        if (app > freshApp) { freshApp = app; fresh = sp; freshBaby = !!raw.baby; freshRaw = raw; }
        if (zz && !g.napSaid && !g.leaving) {
          if (sp.nocturnal && !night && rnd() < ((sp.appeal || 5) >= 6 ? .35 : .2)) { g.napSaid = 1; nap = sp; say(g, 'asleep', { sp: sp.name }); bubble(g, '💤'); napNudge(sp); }
          else if (!sp.nocturnal && night && rnd() < .3) { g.napSaid = 1; nap = sp; say(g, 'nightsleep', { sp: sp.name }); }
        }
      }
      if (raw.baby && !g.sawBaby) { g.sawBaby = 1; g.mood += g.kid ? .08 : .05; }
      if (a.happy != null && a.happy < .3 && rnd() < .12) { if (!g.leaving) say(g, 'sad', { sp: sp.name }); g.mood -= .04; }
    }
    if (!cnt) return;
    // a tour guide at this enclosure: guests learn something and enjoy it more (twice per visit at most)
    if (encId >= 0 && g.guided < 2 && guideEnc.has(encId) && !(g.gd && g.gd[encId])) {
      (g.gd || (g.gd = {}))[encId] = 1; g.guided++;
      g.mood += .05; g.fun = Math.min(1, g.fun + .04); g.capAdd += .03;
      if (!nap && best && rnd() < .7) { say(g, 'guide', { sp: best.name }); said = true; }
    }
    // watching tops fun up to a ceiling set by how many kinds they've seen and how happy those animals looked
    let top = .56 + .04 * g.seenN + g.rideFun + g.capAdd;
    if (fan) top += g.favN ? Math.min(.1, .035 * g.favN) : -.06;
    else if (g.kid) top += g.rides || g.treated ? .04 : !hasRide && !hasTreat ? -.03 : 0;
    const cap = Math.min(1, top * (.55 + .45 * g.hfSum / g.hfN));
    if (g.fun < cap) g.fun = Math.min(cap, g.fun + Math.min(.5, sum / cnt * .05) * h);
    else if (g.fun > cap + .08) g.fun = cap + .08;
    if (best && bestApp > g.favApp) { g.favApp = bestApp; g.fav = best.name; }
    if (fresh) {
      const mine2 = fan && fresh.theme === fan, small = fresh.theme === 'creature' || (fresh.size || 2) <= 1;
      if (!nap && !said && (freshApp >= 7 || mine2 || rnd() < .4)) {
        const key = freshBaby ? 'baby'
          : mine2 ? (fan === 'dino' ? 'dinowow' : (fresh.legendary || freshRaw.shiny) ? 'crerare' : freshRaw.themed && rnd() < .5 ? 'cretheme' : 'crewow')
            : g.kid && small && rnd() < .5 ? 'cute' : night && fresh.nocturnal ? 'nightwow' : 'wow';
        say(g, key, { sp: fresh.name, n: g.favN });
        if (freshApp >= 7) bubble(g, '😍');
        if (freshApp >= 8) { g.cheerT = 1.2; sfx('cheer', g.wx, g.wz, 2.5); }
      }
      const sen = g.type === 'senior';
      if (signGrid[i]) {
        if (g.learned < (sen ? 5 : 3)) { g.learned++; g.mood += sen ? .05 : .03; g.fun = Math.min(1, g.fun + .03); if (!nap && rnd() < .6) say(g, 'learned', { sp: fresh.name }); }
      } else if (sen && !nap && !said && !g.leaving && rnd() < .15) say(g, 'sensign', { sp: fresh.name });
    }
    const b = boxGrid[i];
    if (b && !g.donated && g.happy > .55 && g.seenN > 0 && rnd() < .3) {
      const o = W.object(b);
      if (o && !o.s.broken) {
        const amt = Math.min(g.money, Math.round((1 + g.happy * 4 + g.learned * 1.5 + g.guided * 1.5) * (g.type === 'senior' ? 1.4 : 1) + (g.vip ? 10 : 0)));
        if (amt > 0) {
          g.money -= amt; CC.econ.earn(amt, 'donations'); o.s.today = (o.s.today || 0) + amt; say(g, 'donate'); sfx('cash', o.x, o.z, 1.5);
          shopAcc.set(o.u, (shopAcc.get(o.u) || 0) + amt);
        }
        g.donated = true;
      }
    }
  }
  function vandalize(g) {
    for (let k = -1; k < 4; k++) {
      const x = k < 0 ? g.tx : g.tx + DX[k], z = k < 0 ? g.tz : g.tz + DZ[k];
      const o = W.pathObjectAt(x, z);
      if (!o || !o.def.vandal || o.s.broken) continue;
      setBroken(o, true);
      say(g, 'angry', { obj: o.def.name.toLowerCase() }); bubble(g, '😡');
      sfx('boo', o.x, o.z, 3);
      const q = pg(), p = S.park;
      if (q.vandalNews !== p.day) { q.vandalNews = p.day; CC.news(`An angry guest broke a ${o.def.name.toLowerCase()}. Happier guests behave better.`, 'bad', { x: o.x + .5, z: o.z + .5 }); }
      return;
    }
  }

  /* ---------- movement (every tick; cheap interpolation) ---------- */
  function segDone(g) {
    if (g.state === 'arrive') atGate(g);
    else if (g.state === 'depart') despawn(g);
    else nextStep(g);
  }
  function move(g, sdt) {
    if (g.wait > 0) {
      g.wait -= sdt;
      if (g.wait <= 0) { g.wait = 0; if (g.state === 'use') finishUse(g); else if (g.state === 'ride') finishRide(g); else if (!g.moving) nextStep(g); }
      return;
    }
    if (!g.moving) { if (g.state === 'use') finishUse(g); else if (g.state === 'ride') finishRide(g); else nextStep(g); return; }
    let step = g.spd * sdt * (g.flee ? 2.2 : 1), guard = 0;
    while (step > 0 && g.moving && !g.dead && guard++ < 4) {
      const rem = g.segLen * (1 - g.p);
      if (step < rem) { g.p += step / g.segLen; step = 0; }
      else { step -= rem; g.p = 1; g.wx = g.bx; g.wz = g.bz; g.moving = false; segDone(g); }
    }
    if (g.moving) { g.wx = g.ax + (g.bx - g.ax) * g.p; g.wz = g.az + (g.bz - g.az) * g.p; }
  }
  function render(g, sdt) {
    g.t += sdt; if (g.cheerT > 0) g.cheerT -= sdt;
    const y = T.heightAt(g.wx, g.wz) + (W.path(g.tx, g.tz) ? .025 : 0);
    g.root.position.set(g.wx, y, g.wz);
    g.pos.x = g.wx; g.pos.y = y + (g.kid ? .7 : 1); g.pos.z = g.wz;
    g.root.rotation.y = g.rotY;
    const st = g.state === 'use' ? (g.use && g.use.def.gu.need === 'energy' ? 'sit' : 'idle') : g.cheerT > 0 ? 'cheer' : !g.moving ? 'idle' : g.flee ? 'flee' : 'walk';
    try { g.m.anim(st, g.t, g.flee ? g.spd * 2.2 : g.spd); } catch (e) {}
  }

  /* ---------- arrivals (guests per game hour); the formula is explained at the top of this file ---------- */
  const SEASON_MULT = { Spring: 1, Summer: 1.2, Autumn: .85, Winter: .55 };
  function baseRate() {
    const p = S.park, q = pg();
    if (!ZOO.count) return .5;
    let r = (4.75 * Math.pow(ZOO.species, .75) + .11 * Math.min(ZOO.count, 60)) * (.45 + .25 * rating()) * (1 + fame() / 600);
    r *= CC.clamp(1.3 - .3 * feeRatio(), .7, 1.3);
    r *= CC.clamp(.7 + .5 * (q.wom == null ? .6 : q.wom), .8, 1.15);
    if (CC.research.has('marketing')) r *= 1.25;
    if (q.scare > 0) r *= 1 - Math.min(.3, q.scare);            // hardcore: fewer visitors for a few days after someone was hurt
    r *= (SEASON_MULT[CC.ui.season(p)] || 1);
    /* Crowds grow more slowly once a zoo is busy: every bonus above stacks, and without this a big
       zoo's gate money ran away (about $15,000 a day at 15 species). Small zoos (up to ~30 an hour) are unchanged. */
    return r <= CROWD_KNEE ? r : CROWD_KNEE + Math.pow(r - CROWD_KNEE, .72);
  }
  const CROWD_KNEE = 30;
  const hourCurve = h => h < 12 ? 1 : h < 13.5 ? .6 : h < 14.5 ? .3 : h < 16.5 ? .15 : eveRate();   // (after 16:30 only when open late)
  const DAY_HOURS = 5.5;   // the curve above adds up to this many "full" hours between 8:00 and 16:30
  const dayHours = () => DAY_HOURS + (late() ? 4 * eveRate() : 0);   // plus the evening, 16:30–20:30, when open late

  /* ---------- stats ---------- */
  function refreshStats() {
    let n = 0, h = 0, a = 0, b = 0, c = 0, d = 0, e = 0;
    const cant = ST.cant, lines = ST.lines; cant[0] = cant[1] = cant[2] = cant[3] = 0; lines[0] = lines[1] = lines[2] = lines[3] = 0;
    MIX.kid = MIX.adult = MIX.senior = MIX.dino = MIX.creature = 0;
    for (let k = 0; k < G.length; k++) {
      const g = G[k]; if (g.dead || g.state === 'arrive' || g.state === 'depart') continue;
      n++; h += g.happy; a += g.hunger; b += g.thirst; c += g.bathroom; d += g.energy; e += g.fun;
      if (MIX[g.type] != null) MIX[g.type]++;
      if (g.nf) { if (g.nf & 1) cant[0]++; if (g.nf & 2) cant[1]++; if (g.nf & 4) cant[2]++; if (g.nf & 8) cant[3]++; }
      if (g.lineBit) { if (g.lineBit & 1) lines[0]++; if (g.lineBit & 2) lines[1]++; if (g.lineBit & 4) lines[2]++; }
    }
    ST.inPark = n;
    if (n) { ST.avgHappy = h / n; ST.hunger = a / n; ST.thirst = b / n; ST.bathroom = c / n; ST.energy = d / n; ST.fun = e / n; }
    if (n !== lastHud) { lastHud = n; CC.ui.setGuests(n); }
  }

  /* What an unseen visitor (park at its on-screen cap) leaves in the shops: yesterday's spend per guest, less supplies. */
  function setCrowdSpend() {
    const q = S.park && S.park.guests, h = q && q.history && q.history.length ? q.history[q.history.length - 1] : null;
    crowdSpend = h && h.spend > 0 && h.sales > 0 ? Math.round(h.spend * CC.clamp(1 - (h.cogs || 0) / h.sales, 0, 1) * 10) / 10 : 0;
    crowdRide = h && h.rides > 0 ? h.rides : 0; crowdShow = h && h.shows > 0 ? h.shows : 0;   // and on rides and shows
  }

  /* ---------- floating "+$" numbers ---------- */
  function flushGate() {
    if (gateAcc > 0 && fxOn()) CC.fx.float('+' + CC.fmtMoney(gateAcc), N / 2, N - .5, 'money');
    gateAcc = 0;
  }
  function flushShops() {
    if (!shopAcc.size) return;
    let shown = 0;
    for (const [u, amt] of shopAcc) {
      const o = W.object(u);
      if (o && amt > 0 && fxOn()) {
        if (shown >= 4) continue;                               // the rest pop next time (keeps it to ~2 a second)
        CC.fx.float('+' + CC.fmtMoney(amt), o.x + (o.w || 1) / 2, o.z + (o.d || 1) / 2, 'money'); shown++;
      }
      shopAcc.delete(u);
    }
  }

  /* ---------- alerts: lasting problems the player should know about ---------- */
  const NEED_ALERT = [
    ['nofood', 'hunger', 'Guests can\'t find food. Build a food stand next to a path.', 'Guests can\'t reach your food stands. Check the paths.', 'Food stands are too busy. Build another one.'],
    ['nodrink', 'thirst', 'Guests are thirsty. Build a drink stand next to a path.', 'Guests can\'t reach your drink stands. Check the paths.', 'Drink stands are too busy. Build another one.'],
    ['norestroom', 'bathroom', 'Guests need a restroom. Build one next to a path.', 'Guests can\'t reach your restrooms. Check the paths.', 'Restrooms are too busy. Build another one.'],
  ];
  const openBuildings = () => CC.ui.openTray('buildings');
  function firstWith(bit, line) {
    for (let k = 0; k < G.length; k++) { const g = G[k]; if (!g.dead && g.state !== 'arrive' && g.state !== 'depart' && ((line ? g.lineBit : g.nf) & bit)) return { x: g.wx, z: g.wz }; }
    return { x: N / 2, z: N - 4 };
  }
  function checkAlerts() {
    const AL = CC.alerts; if (!AL) return;
    const p = S.park, q = pg(), n = ST.inPark;
    const on = gatesOpen() && n >= 10 && p.hour >= 8 && p.hour < closeHour();
    for (let k = 0; k < NEED_ALERT.length; k++) {
      const d = NEED_ALERT[k], bit = 1 << k;
      if (on && ST.cant[k] > n * .25) AL.set(d[0], { text: field(d[1]).n ? d[3] : d[2], kind: 'bad', focus: firstWith(bit, false), open: openBuildings });
      else if (on && ST.lines[k] > n * .2) AL.set(d[0], { text: d[4], kind: 'warn', focus: firstWith(bit, true), open: openBuildings });
      else if (!on || (ST.cant[k] < n * .12 && ST.lines[k] < n * .1)) AL.clear(d[0]);
    }
    if (litList.length > 12) { const i = litList[0]; AL.set('litter', { text: 'Litter is piling up. Hire a maintenance worker and add trash cans.', kind: 'warn', focus: { x: i % N + .5, z: ((i / N) | 0) + .5 }, open: () => CC.ui.openTray('staff') }); }
    else if (litList.length < 8) AL.clear('litter');
    const came = q.todayVisitors + q.turnedDay;
    if (ZOO.count && q.turnedDay >= 8 && q.turnedDay > came * .25) AL.set('pricey', { text: 'Guests are turning back at the gate. The entry fee is too high.', kind: 'warn', focus: { x: N / 2, z: N - 2 }, open: () => { if (CC.park && CC.park.openMoney) CC.park.openMoney(); } });
    else AL.clear('pricey');
    let broken = null, nb = 0; for (const o of mine) if (o.s.broken) { nb++; if (!broken) broken = o; }
    if (broken) { const o = broken; AL.set('broken', { text: nb > 1 ? `${nb} things were broken by angry guests.` : `A ${o.def.name.toLowerCase()} was broken by an angry guest.`, kind: 'warn', focus: { x: o.x + .5, z: o.z + .5 }, open: () => { if (W.object(o.u) === o) CC.ui.inspect('object', o); } }); }
    else AL.clear('broken');
  }
  /* The gates just opened: a first handful of visitors turns up right away, so opening feels like something happened. */
  function welcome() {
    const p = S.park; if (!p || !p.guests || p.hour < 8 || p.hour >= lastEntry()) return;
    refreshZoo(); readWeather(); rateCache = baseRate() * wFactor; rateT = 2;
    spawnAcc += Math.min(6, Math.max(ZOO.count ? 2 : 0, rateCache * .4));
  }
  /* The gates just closed: everyone heads home (people still on the road turn around). */
  function sendHome() {
    for (let k = 0; k < G.length; k++) {
      const g = G[k]; if (g.dead || g.state === 'depart') continue;
      if (g.state === 'arrive') { g.state = 'depart'; g.counted = true; setSeg(g, g.wx, g.wz, g.wx + (rnd() - .5), ROAD_END); continue; }
      startLeaving(g, 'closed'); g.goal = 'exit';
    }
  }

  /* ---------- jobs for maintenance ---------- */
  function buildJobs() {
    const out = [];
    for (let k = 0; k < litList.length && k < 80; k++) { const i = litList[k]; out.push({ key: 'litter:' + i, type: 'litter', role: 'maintenance', x: i % N, z: (i / N) | 0, pri: 1, time: .15, tile: i }); }
    for (const o of mine) {
      if (o.s.broken) out.push({ key: 'fix:' + o.u, type: 'fix', role: 'maintenance', x: o.x, z: o.z, pri: 2, time: 1, uid: o.u });
      else if (o.t === 'bin' && (o.s.fill || 0) >= BIN_CAP * .8) out.push({ key: 'bin:' + o.u, type: 'bin', role: 'maintenance', x: o.x, z: o.z, pri: (o.s.fill || 0) >= BIN_CAP ? 2 : 1, time: .2, uid: o.u });
    }
    jobList = out; jobsDirty = false;
  }

  /* ====================================================================================
     Public API
     ==================================================================================== */
  CC.guests = {
    list: () => G,
    count: () => ST.inPark,
    fairFee,
    /* How the entry fee (or any fee you pass in) feels to guests: 'a bargain' | 'fair' | 'too high' | 'way too high'. */
    feeFeel: fee => { const r = feeRatio(fee); return r <= .8 ? 'a bargain' : r <= 1.15 ? 'fair' : r <= 1.6 ? 'too high' : 'way too high'; },
    /* Visitors expected on a full day at the current fee (for the Money window). */
    expected: () => S.park && S.park.guests ? Math.round(baseRate() * dayHours() * (1 - (ZOO.count ? turnChance(feeRatio()) : 0))) : 0,
    stats() {
      const q = S.park && S.park.guests; let broken = 0;
      for (const o of mine) if (o.s.broken) broken++;
      const last = q && q.history.length ? q.history[q.history.length - 1] : null;
      const rated = q ? (q.todayRated != null ? q.todayRated : q.todayLeft) : 0;
      const fallback = rated ? q.todayHappy / rated : last ? last.happy : .6;
      return {
        inPark: ST.inPark, today: q ? q.todayVisitors : 0, total: q ? q.total : 0, turnedAway: q ? q.turnedDay : 0,
        avgHappy: ST.inPark ? ST.avgHappy : fallback, litter: litList.length, vandalized: broken,
        leftHappy: rated ? q.todayHappy / rated : null,      // average happiness of guests who went home today
        spend: q && q.todayLeft ? (q.todaySpend || 0) / q.todayLeft : last ? last.spend || 0 : 0,   // shop spending per guest
        sales: q ? q.sales || 0 : 0, cogs: q ? q.cogs || 0 : 0,             // today's shop takings and supplies bill
        rides: { riders: q ? q.rideN || 0 : 0, income: q ? (q.rideInc || 0) + (q.showInc || 0) : 0 },   // today's turns on rides, shows and towers
        injured: q ? q.injured || 0 : 0, scare: q ? q.scare || 0 : 0,
        cantFind: { food: ST.cant[0], drink: ST.cant[1], restroom: ST.cant[2], bench: ST.cant[3] },
        avgNeeds: ST.inPark ? { hunger: ST.hunger, thirst: ST.thirst, bathroom: ST.bathroom, energy: ST.energy, fun: ST.fun } : { hunger: 1, thirst: 1, bathroom: 1, energy: 1, fun: 1 },
      };
    },
    /* Top thoughts right now: [{ key, text, count, good }] (each guest counts once per kind of thought). */
    thoughts(max = 8) {
      const counts = {};
      for (const g of G) { if (g.dead || g.state === 'arrive' || g.state === 'depart') continue; for (const r of g.recent) counts[r.k] = (counts[r.k] || 0) + 1; }
      const q = S.park && S.park.guests; if (q && q.turnedDay) counts.fee = (counts.fee || 0) + q.turnedDay;
      return Object.keys(counts).filter(k => TH[k]).map(k => ({ key: k, text: TH[k].sum, count: counts[k], good: !!TH[k].good })).sort((a, b) => b.count - a.count).slice(0, max);
    },
    /* Riders and takings for one attraction: today's riders, riders ever, today's takings (and takings ever as `earned`). */
    attractionStats(id) {
      const q = S.park && S.park.guests, s = q && q.attr && q.attr[id];
      return s ? { today: s.today || 0, total: s.total || 0, income: s.income || 0, earned: s.earned || 0 } : { today: 0, total: 0, income: 0, earned: 0 };
    },
    /* The price guests think is fair for this attraction (whole dollars), and how a fee feels next to it. */
    attractionFair: a => attFair(a),
    attractionFeel(a, fee) {
      if (!a) return 'fair';
      const f = fee == null ? +a.fee || 0 : +fee || 0;
      if (a.kind === 'view') { if (f <= 0) return 'fair'; if (!(+a.fair > 0)) return 'too high'; }   // a plain viewing tower is only fair when free
      return feel(f / attFair(a));
    },
    /* v4. How many of each kind of guest are in the park right now. */
    mix: () => ({ kid: MIX.kid, adult: MIX.adult, senior: MIX.senior, dino: MIX.dino, creature: MIX.creature }),
    /* The share (0–1) of each kind among the guests arriving now; it follows what the zoo offers. */
    arrivingMix() {
      const w = arrivalWeights(), t = w.kid + w.adult + w.senior + w.dino + w.creature || 1;
      return { kid: w.kid / t, adult: w.adult / t, senior: w.senior / t, dino: w.dino / t, creature: w.creature / t };
    },
    /* Guest type names and what each wants, for other screens: { kid: { name, many, wants }, … }. */
    types() { const o = {}; for (const k of TYPE_IDS) o[k] = { name: GT[k].name, many: GT[k].many, wants: GT[k].wants }; return o; },
    /* Late opening: the zoo closes at 22:00 instead of 18:00 (staff.js charges 20% more wages while it is on). */
    late,
    setLate(on) {
      const q = S.park && S.park.guests; if (!q) return false;
      on = !!on; if (q.late === on) return on;
      q.late = on; rateT = 0;
      try { CC.save.soon(); } catch (e) {}
      return on;
    },
    closeHour,
    openHours: () => openHours(),
    jobs() { if (jobsDirty) buildJobs(); return jobList; },
    doJob(job) {
      if (job.type === 'litter') { removeLitter(job.tile); CC.sfx('sweep', { x: job.x + .5, z: job.z + .5 }); }
      else {
        const o = W.object(job.uid);
        if (o) {
          if (job.type === 'bin') { o.s.fill = 0; bver++; CC.sfx('sweep', { x: o.x + .5, z: o.z + .5 }); }
          else if (job.type === 'fix' && o.s.broken) setBroken(o, false);
        }
      }
      jobsDirty = true; return true;
    },
  };

  /* ---------- guest inspector ---------- */
  const moodText = h => h > .78 ? 'Thrilled' : h > .58 ? 'Happy' : h > .4 ? 'Okay' : h > .22 ? 'Grumpy' : 'Furious';
  const moodFace = h => h > .78 ? '😍' : h > .58 ? '🙂' : h > .4 ? '😐' : h > .22 ? '🙁' : '😡';
  const recentHtml = g => g.recent.length > 1 ? g.recent.slice(1).map(r => `<div>"${CC.ui.esc(r.text)}"</div>`).join('') : '<div class="dim">Nothing else yet.</div>';
  const sayHtml = g => `${moodFace(g.happy)} "${CC.ui.esc(g.thought)}"`;
  const mixHtml = () => { let out = ''; for (const k of TYPE_IDS) if (MIX[k]) out += (out ? ' · ' : '') + MIX[k] + ' ' + (MIX[k] === 1 ? GT[k].name : GT[k].many).toLowerCase(); return out || 'Nobody yet'; };
  /* ---------- Manage: opening hours (and who is visiting) ---------- */
  const wageNote = () => {
    let st = null; try { st = CC.staff && CC.staff.stats ? CC.staff.stats() : null; } catch (e) {}
    const base = st ? +(st.baseWages != null ? st.baseWages : st.wages) || 0 : 0;
    return base > 0 ? ` (about ${CC.fmtMoney(Math.round(base * .2))} more a day for your staff now)` : '';
  };
  const hoursText = () => late() ? '8:00 to 22:00 (open late)' : '8:00 to 18:00';
  const nightText = () => ZOO.noct ? `${ZOO.noct} ${ZOO.noct === 1 ? 'kind' : 'kinds'}` : 'None yet';
  const whoHtml = () => {
    let share = null; try { share = CC.guests.arrivingMix(); } catch (e) {}
    return TYPE_IDS.map(k => `<div style="margin:6px 0"><b>${GT[k].many}</b>: ${MIX[k]} here${share ? `, ${Math.round(share[k] * 100)}% of arrivals` : ''}<br><span class="dim small">${GT[k].wants}</span></div>`).join('');
  };
  function openHours() {
    const U = CC.ui;
    U.openPanel(() => {
      const on = late();
      return {
        title: 'Opening hours', sub: 'Open ' + hoursText(),
        html: U.stat('Open', hoursText()) +
          '<p><b>Open late</b> keeps the gates open until 22:00. Some animals sleep all day and wake up after dark, and evening guests love to see them.</p>' +
          `<p>It costs more: staff wages go up by 20%${wageNote()}. Fewer guests come in the evening than by day, and they want lamps along the paths.</p>` +
          U.stat('Animals that wake at night', nightText(), 'hn') + U.stat('Lamp posts', String(lampN), 'hl') +
          '<p class="small dim">Who is visiting. The mix follows what your zoo offers: more dinosaurs bring more dino nerds, rides and treats bring more kids.</p>' +
          `<div class="small" data-live="hw">${whoHtml()}</div>`,
        actions: [{ label: on ? 'Go back to closing at 18:00' : 'Open late (until 22:00)', primary: !on, fn: () => {
          const now = CC.guests.setLate(!on);
          U.toast(now ? 'Open late: the zoo now closes at 22:00.' : 'Back to normal hours: the zoo closes at 18:00.', 'good'); CC.sfx('select');
          U.refreshPanel();
        } }],
        update(root) { U.live(root, 'hn', nightText()); U.live(root, 'hl', String(lampN)); U.live(root, 'hw', whoHtml()); },
      };
    }, 'hours');
  }
  CC.ui.addManage({ id: 'hours', name: 'Opening hours', icon: '🕗', order: 25, open: openHours });
  let styled = false;
  function style() {
    if (styled) return; styled = true;
    const s = document.createElement('style');
    s.textContent = '.gu-say{position:relative;margin:2px 0 12px;padding:8px 10px;border:2px solid var(--ink,#3a2a18);border-radius:12px;background:#fffdf4;font-weight:800;font-size:15px;line-height:1.25}' +
      '.gu-say:after{content:"";position:absolute;left:18px;bottom:-9px;width:14px;height:14px;background:#fffdf4;border-right:2px solid var(--ink,#3a2a18);border-bottom:2px solid var(--ink,#3a2a18);transform:rotate(45deg)}';
    document.head.appendChild(s);
  }
  CC.inspectors = CC.inspectors || {};
  CC.inspectors.guest = g => {
    if (!g || g.dead) return null;
    style();
    const U = CC.ui, esc = U.esc;
    const seenText = () => g.seenN ? `${g.seenN} ${g.seenN === 1 ? 'kind' : 'kinds'} of animal` : 'Nothing yet';
    return {
      title: g.name, sub: typeName(g) + (g.state === 'ride' && g.att ? ' · on the ' + attName(g.att) : ''),
      html: `<div class="gu-say" data-live="gq">${sayHtml(g)}</div>` +
        U.stat('Mood', moodText(g.happy), 'gm') + U.bar('Happiness', g.happy, 'gp') +
        U.bar('Fun', g.fun, 'gf') + U.bar('Food', g.hunger, 'gh') + U.bar('Drink', g.thirst, 'gt') +
        U.bar('Restroom', g.bathroom, 'gb') + U.bar('Energy', g.energy, 'ge') +
        `<p class="small dim" style="margin:2px 0 6px">Likes: ${esc((GT[g.type] || GT.adult).wants)}</p>` +
        U.stat('Has seen', seenText(), 'gs') + U.stat('Favourite', esc(g.fav || 'Not yet'), 'gv') +
        U.stat('Money left', CC.fmtMoney(g.money), 'gy') + U.stat('Spent in shops', CC.fmtMoney(g.spent), 'gx') +
        (ATT.length || g.rideSpent ? U.stat('Spent on rides and shows', CC.fmtMoney(g.rideSpent), 'gz') : '') +
        `<p class="small dim">Earlier thoughts</p><div class="small" data-live="gr">${recentHtml(g)}</div>` +
        `<p class="small dim" style="margin-top:8px">In the park now: <span data-live="gk">${mixHtml()}</span></p>`,
      actions: [
        { label: 'Follow', primary: true, fn: () => { if (CC.cam.follow) { CC.cam.set({ tx: g.wx, tz: g.wz }); CC.cam.follow(g.getPos); } else CC.cam.set({ tx: g.wx, tz: g.wz }); } },
      ],
      update(root) {
        if (g.dead) { CC.ui.closePanel(); return; }
        U.live(root, 'gm', moodText(g.happy)); U.live(root, 'gy', CC.fmtMoney(g.money)); U.live(root, 'gx', CC.fmtMoney(g.spent)); U.live(root, 'gz', CC.fmtMoney(g.rideSpent));
        U.liveBar(root, 'gp', g.happy); U.liveBar(root, 'gh', g.hunger); U.liveBar(root, 'gt', g.thirst);
        U.liveBar(root, 'gb', g.bathroom); U.liveBar(root, 'ge', g.energy); U.liveBar(root, 'gf', g.fun);
        U.live(root, 'gs', seenText()); U.live(root, 'gv', esc(g.fav || 'Not yet')); U.live(root, 'gq', sayHtml(g)); U.live(root, 'gr', recentHtml(g)); U.live(root, 'gk', mixHtml());
      },
    };
  };

  /* ====================================================================================
     System hooks
     ==================================================================================== */
  const defaults = () => ({ total: 0, todayVisitors: 0, todayLeft: 0, todayRated: 0, todayHappy: 0, todaySpend: 0, sales: 0, cogs: 0, turned: 0, turnedDay: 0, injured: 0, wom: .6, history: [], litter: [],
    attr: {}, rideInc: 0, showInc: 0, rideN: 0, scare: 0, wishN: {}, nudged: {}, late: false, napN: 0 });
  function everKinds(p) {                                       // has this park had a ride or a show lately? (shows may only be listed at show time)
    everRide = everShow = false;
    const q = p && p.guests, m = q && q.attr; if (!m) return;
    for (const id in m) { const s = m[id]; if (s && s.d >= p.day - 3) { if (s.k === 'r') everRide = true; else if (s.k === 's') everShow = true; } }
  }
  CC.systems.push({
    name: 'guests',
    init(p) { p.guests = defaults(); },
    load(p) {
      p.guests = Object.assign(defaults(), p.guests || {});
      if (!Array.isArray(p.guests.history)) p.guests.history = [];
      for (const k of ['attr', 'wishN', 'nudged']) if (!p.guests[k] || typeof p.guests[k] !== 'object') p.guests[k] = {};
      p.guests.late = p.guests.late === true; p.guests.napN = +p.guests.napN || 0;   // old saves: normal hours
      guideEnc.clear(); guideT = 0; MIX.kid = MIX.adult = MIX.senior = MIX.dino = MIX.creature = 0;
      despawnAll();
      ATT = EMPTY; attSig = 0; attVer++; attHead.clear(); attAcc.clear(); seesCache.clear(); encMul.clear(); everKinds(p); readWeather();
      mine.clear(); for (const o of W.objects()) if (o.def.gs) mine.add(o);
      lit.fill(0); litList = [];
      for (const i of p.guests.litter || []) if (i >= 0 && i < N * N && !lit[i] && litList.length < LITTER_MAX) { lit[i] = 1; litList.push(i); }
      litDirty = jobsDirty = true; bver++; encVer++; epoch++;
      for (const k in fields) delete fields[k];
      shopAcc.clear(); gateAcc = 0; gateT = shopT = 0; alertT = 1; wasOpen = gatesOpen();
      spawnAcc = 0; rateT = 0; threatOn = false; lastHud = -1; vipHour = -1; vipDone = false;
      ST.inPark = 0; CC.ui.setGuests(0); refreshZoo(); setCrowdSpend();
    },
    save(p) { if (p.guests) p.guests.litter = litList.slice(0, LITTER_MAX); },
    unload() {
      despawnAll(); mine.clear(); lit.fill(0); litList = []; jobList = []; jobsDirty = true; shopAcc.clear(); gateAcc = 0;
      ATT = EMPTY; attHead.clear(); attAcc.clear(); seesCache.clear(); encMul.clear(); hasRide = hasShow = everRide = everShow = false;
      guideEnc.clear(); awakeFn = null;
      for (const k in fields) delete fields[k];
      if (litMesh) litMesh.count = 0;
    },
    enclosures() { encVer++; },
    gates(open) { wasOpen = !!open; if (open) welcome(); else sendHome(); },
    tick(sdt, hrs) {
      const p = S.park; if (!p || !p.guests) return;
      // the zoo itself: how many animals, what season, are the gates open
      if ((rateT -= sdt) <= 0) { rateT = 2; refreshZoo(); readWeather(); summer = CC.ui.season(p) === 'Summer'; rateCache = baseRate() * wFactor; }
      const open = gatesOpen();
      if (open !== wasOpen) { wasOpen = open; if (open) welcome(); else sendHome(); }
      // arrivals
      if (open && p.hour >= 8 && p.hour < lastEntry()) {
        spawnAcc += (rateCache || 0) * hourCurve(p.hour) * hrs; if (!(spawnAcc >= 0)) spawnAcc = 0;
        while (spawnAcc >= 1) {
          spawnAcc -= 1;
          if (G.length < CC.quality.guests) spawn(false);
          else {                                                // the park is as full as this device can draw: they still visit, unseen,
            const fee = (p.econ && p.econ.entryFee) || 0;       // and spend in the shops like yesterday's average guest
            if (rnd() < turnChance(feeRatio(fee))) { p.guests.turned++; p.guests.turnedDay++; }
            else {
              takeFee(fee); if (crowdSpend > 0) CC.econ.earn(crowdSpend, 'shops');
              if (crowdRide > 0 && catRide) CC.econ.earn(crowdRide, 'rides');
              if (crowdShow > 0 && catShow) CC.econ.earn(crowdShow, 'shows');
            }
          }
        }
        if (vipHour > 0 && !vipDone && p.hour >= vipHour) { vipDone = true; spawn(true); }
      } else spawnAcc = 0;
      // escaped animals?
      if ((threatT -= sdt) <= 0) {
        threatT = 1;
        let t = null; try { t = CC.animals && CC.animals.threats ? CC.animals.threats(N / 2, N / 2, N * 1.5) : null; } catch (e) {}
        threatOn = !!(t && t.length);
      }
      // guests
      for (let k = 0; k < G.length; k++) {
        const g = G[k]; if (g.dead) continue;
        g.th += hrs;
        if ((g.thinkT -= sdt) <= 0) { g.thinkT += .5; if (g.thinkT < 0) g.thinkT = .5; think(g, g.th); g.th = 0; if (g.dead) continue; }
        move(g, sdt);
        if (!g.dead && !g.hid) render(g, sdt);
      }
      let j = 0; for (let k = 0; k < G.length; k++) if (!G[k].dead) G[j++] = G[k]; G.length = j;
      if ((statT -= sdt) <= 0) { statT = .5; refreshStats(); sweepAttractions(); }
      if ((guideT -= sdt) <= 0) { guideT = 1; readGuides(); }
      if ((gateT -= sdt) <= 0) { gateT = 1.5; flushGate(); }
      if ((shopT -= sdt) <= 0) { shopT = 2; flushShops(); flushAttractions(); }
      if ((alertT -= sdt) <= 0) { alertT = 2; checkAlerts(); }
    },
    frame(dt) {
      realT += dt;
      if ((epochT += dt) > 15) { epochT = 0; epoch++; }
      if (litDirty && CC.scene) rebuildLitter();
      if (lampMat) { const night = 1 - ((CC.light && CC.light.daylight) || 0); lampMat.color.setRGB(.85 + night * .15, .82 + night * .14, .62 - night * .12); }
    },
    hour(h) {
      if (h === (late() ? 1 : 21) || (h === 1 && G.length)) { despawnAll(); refreshStats(); }   // three hours after closing, the last stragglers are gone
      /* A ride, show or tower that no path joins to the entrance: tell the player, guests can't. */
      try {
        if (CC.alerts && CC.attractions) {
          const e = W.ENTRY_TILES[0], seen = {};
          const cut = {};                                          // one alert per kind of attraction, not one per station
          for (const a of CC.attractions.list()) {
            if (!e || reachable('@' + a.id, e[0], e[1])) continue;
            const nm = attName(a), c = cut[nm] || (cut[nm] = { n: 0, a });
            c.n++;
          }
          for (const nm in cut) {
            const c = cut[nm], k = 'noreach:' + nm; seen[k] = 1;
            CC.alerts.set(k, { text: (c.n > 1 ? `Guests can't walk to ${c.n} stops of the ${nm}.` : `Guests can't walk to the ${nm}.`) + ' Join it to the entrance with a path.', kind: 'warn', focus: { x: c.a.x + .5, z: c.a.z + .5 } });
          }
          for (const al of CC.alerts.list()) if (al.key.indexOf('noreach:') === 0 && !seen[al.key]) CC.alerts.clear(al.key);
        }
      } catch (err) { console.error(err); }
    },
    day(d) {
      const q = pg();
      for (let k = 0; k < G.length; k++) if (!G[k].dead && G[k].leaving) tally(G[k]);   // open late: guests still walking out at midnight count for the day they visited
      const rated = q.todayRated != null ? q.todayRated : q.todayLeft, had = rated > 0, happy = had ? q.todayHappy / rated : 0;
      q.history.push({ day: d - 1, visitors: q.todayVisitors, happy: Math.round(happy * 100) / 100, spend: q.todayLeft > 0 ? Math.round((q.todaySpend || 0) / q.todayLeft * 10) / 10 : 0, sales: Math.round(q.sales || 0), cogs: Math.round(q.cogs || 0),
        rides: q.todayLeft > 0 ? Math.round((q.rideInc || 0) / q.todayLeft * 10) / 10 : 0, shows: q.todayLeft > 0 ? Math.round((q.showInc || 0) / q.todayLeft * 10) / 10 : 0 });
      if (q.history.length > 56) q.history.shift();
      // word of mouth: yesterday's guests tell their friends (a day with no guests slowly drifts back to "okay")
      q.wom = had ? happy : (q.wom == null ? .6 : q.wom + (.6 - q.wom) * .3);
      q.todayVisitors = 0; q.todayLeft = 0; q.todayRated = 0; q.todayHappy = 0; q.todaySpend = 0; q.sales = 0; q.cogs = 0; q.turnedDay = 0;
      q.rideInc = 0; q.showInc = 0; q.rideN = 0;
      q.scare = (q.scare || 0) * .5; if (q.scare < .01) q.scare = 0;
      if (q.attr) for (const id in q.attr) {                    // attraction counters: a new day; forget ones that are long gone
        const s = q.attr[id]; s.today = 0; s.income = 0;
        if (s.d < d - 28 && !(CC.attractions && CC.attractions.get(id))) delete q.attr[id];
      }
      everKinds(S.park);
      setCrowdSpend();
      for (const o of mine) { if (o.s.sold != null) { o.s.sold = 0; o.s.rev = 0; } if (o.t === 'donation') o.s.today = 0; }
      const chance = CC.clamp(.1 + rating() * .05 + speciesCount() * .005, .1, .4);
      vipDone = false; vipHour = q.total > 50 && rnd() < chance ? 9 + rnd() * 4 : -1;
    },
  });
})();
