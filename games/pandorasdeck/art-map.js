'use strict';
/* ============ Pandora's Deck: the journey map ============
   One tall hand-drawn map (400 x 2270 units) that the journey screen scrolls down: the opening, five lands and the bottom of the box.
   PD.map(o) draws it. o = { open: [land is open, ...], cur: index of the land you are in (-1 = the opening), at: how many route points are behind you,
   title: [[name, note], ...] for the opening and each land }. PD.MAP = { W, H, lessons: [[x, y]...], lands: [[[x, y]...]...] } says where the stop tokens go;
   game.js lays its own buttons over the drawing at those points. Locked lands are drawn as uncharted fog, so nothing is given away. */
(function (root) {
  const PD = root.PD, { P, L, O, E, ring } = PD.PEN;
  const W = 400, H = 2270, TOP = 290, LH = 330, INK = '#3a2718', GOLD = '#e8b954';
  const at = (x, y, s, c) => `<g transform="translate(${x} ${y}) scale(${s})">${c}</g>`;
  const y0 = k => TOP + k * LH;
  const lessons = [50, 110, 170, 230, 290, 350].map((x, i) => [x, [228, 244, 252, 252, 244, 228][i]]);
  const lands = [0, 1, 2, 3, 4].map(k => { const p = [56, 128, 200, 272, 346].map((x, i) => [x, y0(k) + 254 + [6, -8, 4, -8, 0][i]]); return k % 2 ? p : p.reverse(); }).concat([[[200, y0(5) + 256]]]);
  const route = lessons.concat(...lands);

  /* ---- little paper-cut landmarks; each is drawn standing on 0,0 ---- */
  const tree = (c, d) => P('M-1.5 0V-7H1.5V0Z', '#6b4a33') + O(0, -11, 6.5, c) + P('M0 -17.5A6.5 6.5 0 0 1 0 -4.5C4 -8 4 -14 0 -17.5Z', d);
  const olive = () => tree('#8fa86a', '#6f8a52'), oak = () => tree('#5f9a55', '#437a45'), cherry = () => tree('#f3a9b5', '#de8499') + O(-3, -12, 1, '#fff') + O(2, -8, 1, '#fff');
  const pine = () => P('M-1.2 0V-5H1.2V0Z', '#5b3d2a') + P('M-7 -4L0 -15L7 -4Z', '#2f5d4a') + P('M-5.5 -10L0 -20L5.5 -10Z', '#3b7359') + P('M0 -20L5.5 -10H0Z', '#2a5544') + P('M-2.2 -16L0 -20L2.2 -16L0 -17Z', '#fff');
  const cyp = () => P('M-1 0V-4H1V0Z', '#5b3d2a') + E(0, -13, 3.6, 10, '#3f6b4a') + P('M0 -23C3.6 -20 3.6 -6 0 -3Z', '#2f5540');
  const mount = (w, h, a, b) => P(`M${-w} 0L0 ${-h}L${w} 0Z`, a) + P(`M0 ${-h}L${w} 0H${w * .15}L${-w * .1} ${-h * .5}Z`, b) + P(`M0 ${-h}L${-w * .3} ${-h * .7}L${-w * .1} ${-h * .76}L${w * .04} ${-h * .64}L${w * .16} ${-h * .78}L${w * .3} ${-h * .7}Z`, '#fff');
  const hill = (w, h, a, b) => P(`M${-w} 0C${-w * .5} ${-h * 1.3} ${w * .5} ${-h * 1.3} ${w} 0Z`, a) + P(`M0 ${-h * .97}C${w * .5} ${-h} ${w * .8} ${-h * .5} ${w} 0H${w * .2}C${w * .3} ${-h * .5} ${w * .2} ${-h * .8} 0 ${-h * .97}Z`, b);
  const temple = () => P('M-26 0H26V-4H-26Z', '#d9c9a4') + P('M-23 -4H23V-7H-23Z', '#efe3c6') + ring(6, i => `<rect x="${-20.5 + i * 7.6}" y="-27" width="3.4" height="20" fill="${i > 3 ? '#d9c9a4' : '#fbf3dd'}"/>`) + P('M-24 -27H24V-31H-24Z', '#efe3c6') + P('M-25 -31L0 -44L25 -31Z', '#fbf3dd') + P('M0 -44L25 -31H6Z', '#d9c9a4') + O(0, -35, 2.4, '#c8482f');
  const dome = () => P('M-8 0H8V-10H-8Z', '#fbf7ee') + P('M2 0H8V-10H2Z', '#ddd5c3') + P('M-6 -10A6 6 0 0 1 6 -10Z', '#3f7fb0') + P('M-2 0V-5A2 2 0 0 1 2 -5V0Z', '#3f7fb0');
  const column = () => P('M-3 0H3V-2H-3Z', '#d9c9a4') + P('M-2 -2H2V-14H-2Z', '#fbf3dd') + P('M-3 -14H3V-16H-3Z', '#efe3c6');
  const longhouse = () => P('M-16 0H16V-7H-16Z', '#8a5a3a') + P('M-19 -6L-12 -19H12L19 -6Z', '#5b3d2a') + P('M0 -19H12L19 -6H4Z', '#47301f') + P('M-3 0V-5H3V0Z', '#2b1a12') + L('M-12 -19L-15 -25M-12 -19L-9 -25M12 -19L15 -25M12 -19L9 -25', '#5b3d2a', 1.4) + L('M4 -22C6 -27 2 -30 5 -35', '#fff', 2, 'opacity=".7"');
  const rune = () => P('M-4 0L-5 -13L-1 -17L4 -14L5 0Z', '#9aa7ab') + P('M-1 -17L4 -14L5 0H1Z', '#76858a') + L('M-1.5 -12L1.5 -9M1.5 -12L-1.5 -9M0 -7V-3', '#c8482f', 1);
  const stone = (h = 12) => P(`M-3 0L-3.5 ${-h + 2}L-1 ${-h}L3 ${-h + 1.5}L3.5 0Z`, '#aab4b6') + P(`M0.5 ${-h + .4}L3 ${-h + 1.5}L3.5 0H1Z`, '#7d8a8e');
  const circle = () => E(0, -2, 24, 8, '#8fae6a') + [[-18, -4, 11], [-10, -9, 13], [10, -9, 13], [18, -4, 11]].map(([x, y, h]) => at(x, y, 1, stone(h))).join('') + P('M-13.5 -23H13.5V-20H-13.5Z', '#bcc5c6') + [[-11, 2, 10], [0, 4, 12], [11, 2, 10]].map(([x, y, h]) => at(x, y, 1, stone(h))).join('');
  const tower = () => P('M-5 0L-4 -30H4L5 0Z', '#b9b2a0') + P('M0 -30H4L5 0H1Z', '#948d7c') + P('M-5 -30L0 -40L5 -30Z', '#7a5a3a') + P('M-1 -22H1V-18H-1ZM-1 -10H1V-6H-1Z', '#3a2a1c');
  const cottage = () => P('M-9 0H9V-8H-9Z', '#f3ead2') + P('M2 0H9V-8H2Z', '#d6caa9') + P('M-11 -7C-8 -16 8 -16 11 -7Z', '#c9a24a') + P('M-2 0V-5H2V0Z', '#6b4a33') + P('M5 -14H7.5V-18H5Z', '#8a5a3a');
  const sheep = () => E(0, -3, 3.4, 2.4, '#fbf7ee') + O(3, -4, 1.3, '#3a2a1c') + L('M-1.5 -1V0M1.5 -1V0', '#3a2a1c', .8);
  const fuji = () => P('M-46 0L-12 -44H12L46 0Z', '#7f8fb5') + P('M4 -44H12L46 0H18Z', '#5f6f98') + P('M-12 -44H12L19 -35L12 -37L5 -32L-2 -37L-9 -32L-19 -35Z', '#fff');
  const torii = () => L('M-9 0V-18M9 0V-18', '#c8402f', 3.2) + L('M-13 -18C-6 -16 6 -16 13 -18', '#8b2a22', 3.4) + L('M-11 -12H11', '#c8402f', 2.4);
  const pagoda = () => [0, 1, 2].map(i => P(`M${-7 + i * 1.5} ${-i * 10}H${7 - i * 1.5}V${-i * 10 - 7}H${-7 + i * 1.5}Z`, '#f3ead2') + P(`M${-12 + i * 2} ${-i * 10 - 6}C${-6 + i} ${-i * 10 - 9} ${6 - i} ${-i * 10 - 9} ${12 - i * 2} ${-i * 10 - 6}L${8 - i * 1.5} ${-i * 10 - 11}H${-8 + i * 1.5}Z`, '#b3403f')).join('') + L('M0 -31V-38', '#e8b954', 1.6);
  const lantern = () => L('M0 0V-9', '#5b3d2a', 1.4) + P('M-3.5 -9H3.5L2.5 -15H-2.5Z', '#ffd98a') + P('M-4.5 -15L0 -19L4.5 -15Z', '#8b2a22');
  const baobab = () => P('M-5 0C-3 -10 -4 -16 -3 -22H3C4 -16 3 -10 5 0Z', '#7a5236') + P('M0 -22H3C4 -16 3 -10 5 0H1Z', '#5b3b26') + L('M-2 -22C-7 -26 -12 -26 -16 -24M2 -22C7 -26 12 -26 16 -24M0 -22V-29M-1 -22C-4 -28 -3 -31 -7 -33M1 -22C4 -28 3 -31 7 -33', '#5b3b26', 1.8) + ring(5, i => E(-16 + i * 8, -27 - (i % 2) * 5, 5.5, 3, i % 2 ? '#5f8f4a' : '#4a7a3f'));
  const hut = () => P('M-7 0H7V-7H-7Z', '#d9a45a') + P('M1 0H7V-7H1Z', '#b98339') + P('M-10 -6L0 -18L10 -6Z', '#8a5a2a') + P('M0 -18L10 -6H2Z', '#6b4420') + P('M-2 0V-4.5H2V0Z', '#3a2414');
  const web = () => ring(8, i => L(`M0 0L${(22 * Math.cos(i * .785)).toFixed(1)} ${(22 * Math.sin(i * .785)).toFixed(1)}`, '#fffaf0', .8)) + [8, 15, 22].map(r => `<circle r="${r}" fill="none" stroke="#fffaf0" stroke-width=".8"/>`).join('') + O(0, 0, 3.2, '#2b1526') + L('M-6 -3L-2 -1M6 -3L2 -1M-6 3L-2 1M6 3L2 1', '#2b1526', 1.1) + O(0, -3.4, 1.6, '#b5283c');
  const boxArt = () => ring(9, i => `<path d="M0 -8L-2.500 -36L2.500 -36Z" fill="#ffe9ac" opacity=".55" transform="rotate(${-64 + i * 16})"/>`) + P('M-14 -12L-11 -20H11L14 -12Z', '#fff3cf') + P('M-15 -12H15L13 4H-13Z', '#a05a35') + P('M3 -12H15L13 4H4Z', '#7c4128') + P('M-17 -14H17V-10H-17Z', '#e8b954') + O(0, -6, 3, '#f3d078');
  const crag = () => P('M-44 0L-32 -22L-20 -14L-6 -36L8 -20L22 -30L36 -10L44 0Z', '#6a5e74') + P('M-6 -36L8 -20L22 -30L36 -10L44 0H6Z', '#4d4258');
  const workshop = () => P('M-22 0H22V-18H-22Z', '#f3ead2') + P('M6 0H22V-18H6Z', '#d6caa9') + P('M-27 -16L0 -40L27 -16Z', '#c8482f') + P('M0 -40L27 -16H7Z', '#9c3423') + P('M-5 0V-11A5 5 0 0 1 5 -11V0Z', '#6b4a33') + P('M-17 -13H-10V-6H-17ZM10 -13H17V-6H10Z', '#7fb8c4') + P('M12 -34H17V-44H12Z', '#8a5a3a') + L('M14.5 -46C17 -51 13 -54 16 -59', '#fff', 2.4, 'opacity=".8"');
  const boat = (sail, hull) => P('M-12 0C-8 5 8 5 12 0Z', hull) + L('M0 0V-16', INK, 1.2) + P('M1 -15L10 -4H1Z', sail) + P('M-1 -13L-8 -4H-1Z', sail);
  const longship = () => P('M-16 -1C-10 5 10 5 16 -1L19 -8L15 -4H-15L-19 -8Z', '#7a5236') + L('M0 -3V-18', INK, 1.2) + P('M-9 -16H9V-6H-9Z', '#c8482f') + L('M-5 -16V-6M0 -16V-6M5 -16V-6', '#f6ecd6', 1.6) + ring(5, i => O(-8 + i * 4, -2, 1.6, i % 2 ? '#e8b954' : '#3f7fb0'));
  const beast = () => L('M-22 0C-18 -12 -8 -12 -6 0M2 0C6 -10 14 -10 16 0', '#3d7d6e', 4) + L('M22 0C24 -8 30 -10 34 -6', '#3d7d6e', 4) + O(35, -6, 3, '#3d7d6e') + O(36, -7, .8, '#fff');
  const flag = () => E(0, 0, 5, 1.600, '#3a2a1c', 'opacity=".3"') + L('M0 0V-24', INK, 1.800) + P('M1 -24L17 -19L1 -13Z', '#c8482f') + P('M1 -18.500L17 -19L1 -13Z', '#9c3423') + O(6, -18.800, 2, '#f3d078') + O(0, -25, 1.800, '#e8b954');

  const windmill = () => P('M-5 0L-3.5 -16H3.5L5 0Z', '#fbf7ee') + P('M0 -16H3.5L5 0H1Z', '#ddd5c3') + P('M-4 -16L0 -21L4 -16Z', '#3f7fb0') + `<g transform="translate(0 -17)"><g class="spin fast">${ring(4, (i, a) => `<path d="M0 0L-2.2 -12H2.2Z" fill="#fbf3dd" stroke="${INK}" stroke-width=".5" transform="rotate(${a})"/>`)}</g></g>`;
  const castle = () => P('M-16 0H16V-12H-16Z', '#b9b2a0') + P('M4 0H16V-12H4Z', '#948d7c') + ring(6, i => `<rect x="${-16 + i * 5.8}" y="-15" width="3.2" height="3.2" fill="${i > 3 ? '#948d7c' : '#b9b2a0'}"/>`) + at(-12, 0, 1, P('M-5 0L-4 -24H4L5 0Z', '#c5beac') + P('M0 -24H4L5 0H1Z', '#948d7c') + P('M-5 -24L0 -33L5 -24Z', '#7a5a3a')) + at(13, 0, .82, tower()) + P('M-3 0V-6A3 3 0 0 1 3 -6V0Z', '#3a2a1c') + L('M-12 -33V-41', INK, .8) + P('M-12 -41L-4 -38.500L-12 -36Z', '#3f8a45');
  const bridge = () => L('M-13 0C-6 -9 6 -9 13 0', '#8b2a22', 3.4) + L('M-13 -3C-6 -12 6 -12 13 -3', '#c8402f', 1.6) + L('M-13 0V-4M-6 -5.500V-9M0 -6.500V-10M6 -5.500V-9M13 0V-4', '#c8402f', 1.4);
  const statue = () => P('M-3 0H3V-3H-3Z', '#d9c9a4') + P('M-1.6 -3C-2.4 -9 -1.6 -13 0 -13C1.6 -13 2.4 -9 1.6 -3Z', '#fbf3dd') + O(0, -15, 2, '#fbf3dd') + L('M1.5 -11L5 -15', '#fbf3dd', 1.2);
  const gull = (x, y) => L(`M${x} ${y}q3 -4 6 0q3 -4 6 0`, '#f8efd8', 1.2);

  /* what stands on each land: [x, y from the top of that land, size, drawing, shadow], back to front */
  const SCENE = [
    [[124, 218, 1, hill(92, 40, '#d9c08a', '#c4a76c'), 76], [124, 188, 2.2, temple(), 52], [44, 214, 1.9, cyp()], [200, 212, 1.9, cyp()], [62, 222, 1.6, cyp()], [24, 224, 1.6, olive()], [222, 224, 1.7, olive()], [184, 226, 1.5, statue(), 3], [246, 218, 1.8, column(), 5], [262, 224, 1.8, column(), 5], [320, 216, 1, hill(60, 30, '#e0cc98', '#cbb277'), 48], [300, 200, 2, dome(), 13], [330, 190, 1.8, dome(), 12], [346, 208, 2, dome(), 13], [364, 222, 1.5, olive()], [280, 196, 1.9, windmill(), 6]],
    [[58, 218, 1, mount(52, 86, '#8fa4b5', '#6c8294'), 44], [142, 208, 1, mount(76, 132, '#a7b9c8', '#7890a3'), 62], [228, 218, 1, mount(58, 98, '#8fa4b5', '#6c8294'), 48], [22, 224, 1.7, pine()], [262, 222, 1.9, pine()], [280, 210, 1.8, pine()], [296, 224, 1.9, pine()], [326, 216, 2.1, longhouse(), 30], [356, 226, 1.5, longhouse(), 22], [370, 206, 1.7, pine()], [350, 196, 1.6, pine()], [300, 190, 1.5, pine()], [192, 226, 1.8, rune(), 6]],
    [[116, 222, 1, hill(104, 38, '#9cc474', '#7fae5c'), 86], [298, 210, 1, hill(86, 36, '#9cc474', '#7fae5c'), 72], [118, 194, 1.8, circle(), 38], [300, 182, 2.3, castle(), 34], [208, 222, 2, cottage(), 17], [236, 212, 1.6, cottage(), 14], [26, 220, 1.8, oak()], [364, 222, 1.8, oak()], [174, 206, 1.7, oak()], [50, 196, 1.6, sheep(), 4], [256, 224, 1.6, sheep(), 4], [72, 226, 1.6, sheep(), 4], [348, 198, 1.6, sheep(), 4], [186, 228, 1.6, sheep(), 4]],
    [[200, 220, 2.3, fuji(), 60], [64, 222, 2.5, torii(), 14], [338, 222, 2.3, pagoda(), 13], [108, 220, 1.8, cherry()], [130, 204, 1.7, cherry()], [282, 210, 1.8, cherry()], [30, 204, 1.7, cherry()], [370, 208, 1.7, cherry()], [150, 224, 1.6, cherry()], [258, 226, 1.6, cherry()], [94, 226, 1.7, lantern(), 3], [306, 228, 1.7, lantern(), 3], [200, 228, 1.5, bridge(), 10]],
    [[72, 218, 2.7, baobab(), 11], [162, 202, 2, baobab(), 10], [324, 216, 2.7, baobab(), 11], [250, 198, 2, baobab(), 10], [118, 128, 1.5, web(), 0], [196, 224, 2, hut(), 10], [228, 214, 1.8, hut(), 10], [168, 216, 1.7, hut(), 10], [274, 226, 1.7, hut(), 10], [372, 226, 1.5, hut(), 10]],
    [[200, 214, 2.3, crag(), 0], [200, 146, 2.3, boxArt(), 0]]
  ];
  const START = [[200, 196, 2, workshop(), 26], [124, 190, 1.9, oak()], [278, 192, 2, oak()], [96, 204, 1.7, oak()], [304, 204, 1.7, olive()], [150, 202, 1.5, cyp()], [252, 204, 1.5, cyp()]];
  const TINT = ['#f0dba6', '#eef3f1', '#c9e0a4', '#f6e2cf', '#eec57c'], EDGE = ['#b9965a', '#a9b9c2', '#7fa35c', '#cfa58c', '#b8873c'], TUFT = ['#b99a5c', '#b4c4cc', '#7fae5c', '#d9b49a', '#c08f3c'];
  const SEA = [[boat('#fff', '#7a5236'), 62], [longship(), 340], [beast(), 64], [boat('#f3a9b5', '#5b3d2a'), 338], [boat('#ffd45e', '#5b3d2a'), 62]];
  const cloud = 'M-26 6C-34 6 -34 -6 -24 -6C-24 -16 -8 -18 -4 -10C2 -20 20 -16 18 -6C30 -8 32 6 22 6Z';
  const fog = (t, list) => list.map(([x, y, k]) => `<path d="${cloud}" transform="translate(${x + 3} ${t + y + 5}) scale(${k})" fill="#1a1410" opacity=".16"/><path d="${cloud}" transform="translate(${x} ${t + y}) scale(${k})" fill="#fbf8ef" stroke="#b9b29a" stroke-width=".5"/>`).join('');
  const FOG = [[70, 104, 1.9], [182, 88, 1.4], [306, 106, 2.1], [124, 156, 1.7], [238, 146, 2.2], [352, 168, 1.4], [46, 196, 1.4], [150, 216, 1.8], [290, 222, 1.9], [212, 264, 1.5], [84, 270, 1.3], [340, 276, 1.3]];
  const cog = (r, n) => ring(n, (i, a) => `<rect x="${-r * .14}" y="${-r * 1.24}" width="${r * .28}" height="${r * .34}" fill="#b98339" stroke="${INK}" stroke-width=".8" transform="rotate(${a})"/>`) + `<circle r="${r}" fill="#c9974a" stroke="${INK}" stroke-width="1"/><circle r="${r * .72}" fill="none" stroke="#8a5f24" stroke-width="${r * .12}"/><circle r="${r * .22}" fill="#7a4d12"/>` + ring(4, (i, a) => `<rect x="${-r * .06}" y="${-r * .7}" width="${r * .12}" height="${r * .5}" fill="#8a5f24" transform="rotate(${a})"/>`);
  const gears = t => `<g transform="translate(22 ${t + 78})"><g class="spin">${cog(24, 10)}</g></g><g transform="translate(380 ${t + 290})"><g class="spin back">${cog(30, 12)}</g></g><g transform="translate(364 ${t + 70})"><g class="spin back">${cog(15, 8)}</g></g><g transform="translate(30 ${t + 300})"><g class="spin">${cog(13, 8)}</g></g>`;

  /* a wobbly coastline inside a box, the same every time */
  function coast(seed, x0, ya, x1, yb) {
    let s = seed; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, n = 26, cx = (x0 + x1) / 2, cy = (ya + yb) / 2, p = [];
    for (let i = 0; i < n; i++) { const a = i / n * 6.2832, c = Math.cos(a), q = Math.sin(a), j = 1 - r() * .16; p.push([cx + Math.sign(c) * Math.pow(Math.abs(c), .55) * (x1 - x0) / 2 * j, cy + Math.sign(q) * Math.pow(Math.abs(q), .55) * (yb - ya) / 2 * j]); }
    return smooth(p, true);
  }
  function smooth(p, closed) {       // a curve through the points
    const n = p.length, g = i => closed ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))]; let d = `M${p[0][0].toFixed(1)} ${p[0][1].toFixed(1)}`;
    for (let i = 0; i < (closed ? n : n - 1); i++) { const a = g(i - 1), b = g(i), c = g(i + 1), e = g(i + 2); d += `C${(b[0] + (c[0] - a[0]) / 6).toFixed(1)} ${(b[1] + (c[1] - a[1]) / 6).toFixed(1)} ${(c[0] - (e[0] - b[0]) / 6).toFixed(1)} ${(c[1] - (e[1] - b[1]) / 6).toFixed(1)} ${c[0].toFixed(1)} ${c[1].toFixed(1)}`; }
    return d + (closed ? 'Z' : '');
  }
  /* a land is a raised plate: glowing shallows, a dark cliff edge below, the top, and (inside, clipped) whatever lies on the ground */
  const land = (id, d, fill, edge, inside = '') => `<path d="${d}" fill="none" stroke="#3fa0a0" stroke-width="26" stroke-linejoin="round" opacity=".28"/><path d="${d}" fill="none" stroke="#8fd6cc" stroke-width="11" stroke-linejoin="round" opacity=".5"/>` +
    `<path d="${d}" transform="translate(0 9)" fill="${INK}" opacity=".55"/><path d="${d}" transform="translate(0 6)" fill="${edge}" stroke="${INK}" stroke-width="1.400" stroke-linejoin="round"/>` +
    `<clipPath id="${id}"><path d="${d}"/></clipPath><path d="${d}" fill="${fill}"/><g clip-path="url(#${id})">${inside}</g><path d="${d}" fill="none" stroke="${INK}" stroke-width="1.600" stroke-linejoin="round"/>`;
  const ridge = (t, y, amp, c, seed, sharp) => { let s = seed, d = `M-10 ${t + 340}V${t + y}`; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let x = 0; x <= 410; x += sharp ? 22 : 34) { const h = (t + y - r() * amp).toFixed(1); d += sharp ? `L${x} ${h}` : `S${x - 14} ${h} ${x} ${h}`; } return P(d + `V${t + 340}Z`, c); };
  const tufts = (k, t, c) => ring(34, i => { const x = 34 + (i * 127 + k * 31) % 332, y = t + 96 + (i * 59 + k * 17) % 208; return L(`M${x} ${y}l2 -4l2 4M${x + 5} ${y + 1}l1.500 -3l1.500 3`, c, 1, 'opacity=".75"'); });
  const river = (d, w) => L(d, '#4f9fb0', w + 2.400) + L(d, '#9fd8dc', w) + L(d, '#e4f7f4', w * .25, 'stroke-dasharray="6 9" opacity=".8"');
  const GROUND = [   // far hills, fields, rivers: drawn inside each land
    t => ridge(t, 150, 34, '#e3c98c', 5) + ridge(t, 176, 22, '#ecd49a', 9) + ring(7, i => L(`M${210 + i * 4} ${t + 262 + i * 5}H${376 - i * 3}`, '#c9ad6c', 1.200, 'stroke-dasharray="3 3" opacity=".8"')),
    t => ridge(t, 150, 60, '#c9d8e0', 3, 1) + ridge(t, 178, 34, '#dbe6ea', 7, 1) + ring(8, i => E(40 + i * 46, t + 236 + (i % 3) * 22, 26, 7, '#fff', 'opacity=".75"')) + E(92, t + 290, 34, 9, '#cfe9f0') + E(92, t + 290, 26, 5, '#e9f7fa'),
    t => ridge(t, 146, 36, '#afd08a', 4) + ridge(t, 172, 22, '#bbd896', 8) + [[70, '#d9534a'], [64, '#e8a23c'], [58, '#f0d860'], [52, '#6fb46a'], [46, '#5f9fd0'], [40, '#8f6fc0']].map(([r, c]) => `<path d="M${226 - r} ${t + 172}A${r} ${r} 0 0 1 ${226 + r} ${t + 172}" fill="none" stroke="${c}" stroke-width="6" opacity=".6"/>`).join('') + river(`M250 ${t + 120}C228 ${t + 170} 268 ${t + 214} 244 ${t + 262}S262 ${t + 312} 250 ${t + 340}`, 5) + L(`M20 ${t + 250}C80 ${t + 238} 130 ${t + 262} 190 ${t + 248}M270 ${t + 252}C310 ${t + 240} 350 ${t + 262} 390 ${t + 250}`, '#8f9a8e', 1.600, 'stroke-dasharray="4 2" opacity=".8"'),
    t => O(268, t + 124, 40, '#d6454a', 'opacity=".9"') + ridge(t, 156, 30, '#ecd0bd', 6) + ring(5, i => E(60 + i * 76, t + 182 + (i % 2) * 14, 60, 8, '#fff', 'opacity=".55"')) + river(`M-4 ${t + 244}C80 ${t + 226} 150 ${t + 238} 200 ${t + 232}S330 ${t + 250} 404 ${t + 236}`, 6),
    t => O(302, t + 122, 44, '#fff1c4', 'opacity=".95"') + O(302, t + 122, 62, '#fff1c4', 'opacity=".35"') + ridge(t, 164, 26, '#d9a858', 2) + ring(9, i => at(20 + i * 46, t + 166 - (i % 3) * 5, .55, baobab())) + river(`M30 ${t + 110}C70 ${t + 170} 20 ${t + 220} 64 ${t + 262}S50 ${t + 318} 80 ${t + 340}`, 5)
  ];
  const stand = (list, top, lively) => list.map(([x, y, s, c, sh = 6], i) => (sh ? `<ellipse cx="${x + 4}" cy="${top + y + 1.500}" rx="${sh * (sh > 20 ? 1 : s)}" ry="${Math.max(2, sh * (sh > 20 ? 1 : s) * .22)}" fill="#2a1a10" opacity=".2"/>` : '') + `<g transform="translate(${x} ${top + y}) scale(${s})">${lively ? `<g class="rise" style="animation-delay:${(i * .08).toFixed(2)}s">${c}</g>` : c}</g>`).join('');
  const ribbon = (x, y, name, note) => { const w = Math.max(50, name.length * 5.6 + 14); return `<g transform="translate(${x} ${y})"><path d="M${-w - 11} -6L${-w + 3} -10V10L${-w - 11} 15L${-w - 5} 4.500ZM${w + 11} -6L${w - 3} -10V10L${w + 11} 15L${w + 5} 4.500Z" fill="#b98339" stroke="${INK}" stroke-width="1"/><path d="M${-w} -13H${w}V9H${-w}Z" fill="#fbf3dd" stroke="${INK}" stroke-width="1.300"/><path d="M${-w + 3} -10H${w - 3}V6H${-w + 3}Z" fill="none" stroke="${GOLD}" stroke-width=".8"/><text y="2.800" text-anchor="middle" font-family="Cinzel,Georgia,serif" font-weight="900" font-size="13.500" fill="${INK}">${name}</text>${note ? `<text y="22.500" text-anchor="middle" font-family="Spectral,Georgia,serif" font-style="italic" font-weight="600" font-size="10.500" fill="#fbf3dd">${note}</text>` : ''}</g>`; };
  const esc = s => String(s).replace(/[&<>]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[m]));
  const drop = (n, t, c, shape) => ring(n, i => `<g transform="translate(${30 + (i * 83) % 340} ${t + 70 + (i * 47) % 150})"><g class="fall" style="animation-delay:${(-i * .7).toFixed(1)}s;animation-duration:${5 + i % 4}s">${shape(c, i)}</g></g>`);
  const WEATHER = [   // what moves over a land once it is open
    t => `<g class="sail">${gull(250, t + 96)}${gull(274, t + 84)}${gull(70, t + 78)}</g>`,
    t => `<path class="glow" d="M20 ${t + 96}C90 ${t + 60} 150 ${t + 110} 220 ${t + 76}S340 ${t + 70} 384 ${t + 96}" fill="none" stroke="#7ff0b8" stroke-width="13" stroke-linecap="round" opacity=".5"/><path class="glow late" d="M30 ${t + 116}C100 ${t + 84} 170 ${t + 126} 240 ${t + 96}S340 ${t + 92} 376 ${t + 112}" fill="none" stroke="#8fd0ff" stroke-width="8" stroke-linecap="round" opacity=".45"/>` + drop(12, t, '#fff', c => O(0, 0, 1.500, c)),
    t => `<g transform="translate(222 ${t + 186})">${[0, 1, 2].map(i => `<circle class="puff" style="animation-delay:${-i * 1.3}s" r="3.500" fill="#fff" opacity=".8"/>`).join('')}</g>`,
    t => drop(14, t, '#f7b8c4', (c, i) => E(0, 0, 2.600, 1.500, i % 2 ? c : '#fbd3da', `transform="rotate(${i * 40})"`)),
    t => ring(14, i => O(28 + (i * 71) % 344, t + 96 + (i * 53) % 190, 1.700, '#fff7a8', `class="glow" style="animation-delay:${(-i * .45).toFixed(2)}s;animation-duration:${2.4 + i % 3}s"`))
  ];

  function map(o) {
    const live = k => o.all || o.cur === k;   // o.all: the owner's preview, where every land moves
    let s = `<defs><linearGradient id="mapsea" x2="0" y2="1"><stop offset="0" stop-color="#1c5560"/><stop offset=".5" stop-color="#16424e"/><stop offset="1" stop-color="#0f2c3a"/></linearGradient><linearGradient id="mapedge" x2="1" y2="0"><stop offset="0" stop-color="#04100f" stop-opacity=".55"/><stop offset=".12" stop-color="#04100f" stop-opacity="0"/><stop offset=".88" stop-color="#04100f" stop-opacity="0"/><stop offset="1" stop-color="#04100f" stop-opacity=".55"/></linearGradient><radialGradient id="mapglow"><stop offset="0" stop-color="#ffe9a8" stop-opacity=".55"/><stop offset=".6" stop-color="#ffe9a8" stop-opacity=".12"/><stop offset="1" stop-color="#ffe9a8" stop-opacity="0"/></radialGradient></defs><rect width="${W}" height="${H}" fill="url(#mapsea)"/>`;
    for (const [cx, cy] of [[50, 112], [350, 1160], [50, 2000]]) s += ring(16, i => L(`M${cx} ${cy}L${(cx + 1100 * Math.cos(i * .3927)).toFixed(0)} ${(cy + 1100 * Math.sin(i * .3927)).toFixed(0)}`, GOLD, .6, 'opacity=".16"'));
    for (let i = 0; i < 130; i++) { const x = 14 + (i * 97) % 372, y = 20 + (i * 211) % (H - 40); s += L(`M${x} ${y}q3 -3 6 0t6 0`, '#6fb4b8', 1, 'opacity=".4"'); }
    for (let i = 0; i < 40; i++) s += O(10 + (i * 149) % 380, 14 + (i * 337) % (H - 28), 1 + i % 2 * .6, '#e4f7f4', i % 3 ? 'opacity=".45"' : `class="glow" style="animation-delay:${(-i * .37).toFixed(2)}s;animation-duration:${3 + i % 4}s" opacity=".7"`);
    /* the opening: Pandora's workshop */
    s += (o.cur < 0 ? gears(-4) : '') + land('lc0', coast(11, 16, 56, 384, 286), '#d6e3a8', '#8fa35c', ridge(0, 150, 30, '#c3d596', 12) + river('M60 96C110 150 40 200 96 250S70 300 90 330', 5) + tufts(9, -10, '#9fb56a')) + stand(START, 0, o.cur < 0);
    s += `<g transform="translate(222 108)">${[0, 1, 2].map(i => `<circle class="puff" style="animation-delay:${-i * 1.3}s" r="4" fill="#fff" opacity=".85"/>`).join('')}</g>`;
    s += at(50, 112, 1.500, `<circle r="19" fill="#12343c" opacity=".55"/><circle r="17" fill="#fbf3dd" stroke="${INK}" stroke-width="1.200"/><circle r="13.500" fill="none" stroke="${GOLD}" stroke-width="1"/>` + ring(8, (i, a) => `<path d="M0 0L${i % 2 ? -2.5 : -4} ${i % 2 ? -8 : -6}L0 ${i % 2 ? -13 : -22}L${i % 2 ? 2.5 : 4} ${i % 2 ? -8 : -6}Z" fill="${i % 2 ? '#c9ae72' : i ? INK : '#c8482f'}" transform="rotate(${a})"/>`) + O(0, 0, 2.2, GOLD));
    s += at(350, 112, 1.350, O(0, 0, 17, '#ffe9a8', 'class="glow" opacity=".5"') + O(0, 0, 11, GOLD) + ring(12, (i, a) => `<path d="M0 -13L-2 -18L2 -18Z" fill="${GOLD}" transform="rotate(${a})"/>`) + `<g class="spin"><ellipse rx="24" ry="9" fill="none" stroke="#f3d078" stroke-width="2.200"/><circle cx="24" r="2.400" fill="#fbf3dd"/></g><g class="spin back"><ellipse rx="9" ry="24" fill="none" stroke="#b98339" stroke-width="1.800"/><circle cy="-24" r="2.200" fill="#f3d078"/></g>` + O(-3, -3, 3, '#fff8dc', 'opacity=".8"'));
    /* the lands */
    for (let k = 0; k < 6; k++) {
      const t = y0(k), open = o.open[k];
      if (k < 5) {
        const fill = open ? TINT[k] : '#bdb294', edge = open ? EDGE[k] : '#8f8568';
        s += (live(k) ? gears(t) : '') + land('li' + k, coast(40 + k, 90 + (k % 2) * 184, t + 322, 120 + (k % 2) * 184, t + 337), fill, edge) + land('lj' + k, coast(50 + k, 296 - (k % 2) * 196, t + 330, 316 - (k % 2) * 196, t + 342), fill, edge);
        s += land('lc' + (k + 1), coast(23 + k * 7, 14, t + 58, 386, t + 312), fill, edge, open ? GROUND[k](t) + tufts(k, t, TUFT[k]) : '');
        if (open) s += stand(SCENE[k], t, live(k)) + (live(k) ? WEATHER[k](t) : WEATHER[k](t).replace(/class="(fall|glow late|glow|puff|sail)"/g, ''));   // only the land you are in moves, to stay light on phones
        else s += fog(t, FOG) + `<text x="200" y="${t + 190}" text-anchor="middle" font-family="Spectral,Georgia,serif" font-style="italic" font-weight="600" font-size="15" fill="${INK}" opacity=".8">uncharted</text>`;
        s += `<g transform="translate(${SEA[k][1]} ${t + 352}) scale(1.500)"><g class="sail" style="animation-delay:${-k * 1.7}s">${SEA[k][0]}</g></g>` + `<g class="sail">${gull(SEA[k][1] > 200 ? 60 : 322, t + 346)}</g>`;
      } else {
        s += `<circle cx="200" cy="${t + 176}" r="170" fill="url(#mapglow)" opacity="${open ? 1 : .25}"/>` + ring(7, i => `<ellipse cx="200" cy="${t + 214}" rx="${60 + i * 24}" ry="${22 + i * 11}" fill="none" stroke="${i % 2 ? '#6fb4b8' : '#e4f7f4'}" stroke-width="${2.6 - i * .2}" stroke-dasharray="${30 + i * 8} ${10 + i * 3}" opacity="${.8 - i * .08}" class="${live(5) ? 'spin ' + (i % 2 ? 'slow' : 'slow back') : ''}"/>`);
        s += open ? stand(SCENE[5], t, live(5)) + ring(8, i => O(150 + (i * 37) % 100, t + 86 + (i * 29) % 70, 1.600, '#fff7c8', `class="glow" style="animation-delay:${-i * .4}s"`)) : stand([[200, 214, 2.3, crag(), 0]], t, false) + fog(t, [[140, 150, 1.8], [256, 140, 2], [196, 186, 1.5]]);
      }
    }
    /* clouds that wander across the whole chart */
    s += ring(3, i => `<g class="drift" style="animation-duration:${70 + i * 17}s;animation-delay:${-i * 23}s"><path d="${cloud}" transform="translate(0 ${330 + i * 760}) scale(${1.3 + (i % 3) * .5})" fill="#fff" opacity=".3"/></g>`);
    /* the road: all of it faintly, the part behind you in red */
    const done = route.slice(0, Math.max(1, Math.min(route.length, o.at + 1)));
    s += `<path d="${smooth(route)}" fill="none" stroke="#fbf3dd" stroke-width="1.800" stroke-dasharray="1 6.500" stroke-linecap="round" opacity=".75"/><path d="${smooth(done)}" fill="none" stroke="#fbf3dd" stroke-width="6" stroke-linecap="round" opacity=".7"/><path class="march" d="${smooth(done)}" fill="none" stroke="#c0321f" stroke-width="2.800" stroke-dasharray="7 6" stroke-linecap="round"/>`;
    o.title.forEach(([n, note], i) => { s += ribbon(200, i ? y0(i - 1) + 36 : 32, esc(n), esc(note)); });
    if (o.at < route.length) { const [x, y] = route[o.at]; s += `<g transform="translate(${x + 15} ${y - 20})"><g class="bob">${flag()}</g></g>`; }
    s += `<rect width="${W}" height="${H}" fill="url(#mapedge)" pointer-events="none"/>`;
    s += `<rect x="3" y="3" width="${W - 6}" height="${H - 6}" rx="10" fill="none" stroke="#7a4d12" stroke-width="3"/><rect x="6.500" y="6.500" width="${W - 13}" height="${H - 13}" rx="8" fill="none" stroke="${GOLD}" stroke-width="2.200"/><rect x="10.500" y="10.500" width="${W - 21}" height="${H - 21}" rx="5" fill="none" stroke="#f3d078" stroke-width=".8" opacity=".8"/>`;
    for (const [x, y, r] of [[0, 0, 0], [W, 0, 90], [W, H, 180], [0, H, 270]]) s += `<g transform="translate(${x} ${y}) rotate(${r})"><path d="M6 34C6 18 18 6 34 6" fill="none" stroke="${GOLD}" stroke-width="2.200"/><path d="M14 14l6 -4l4 4l-4 6z" fill="${GOLD}" stroke="#7a4d12" stroke-width=".8"/><circle cx="34" cy="10" r="2.200" fill="#f3d078"/><circle cx="10" cy="34" r="2.200" fill="#f3d078"/></g>`;
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Map of the journey">${s}</svg>`;
  }
  /* ---- the play field: the card table drawn as a piece of that land's map ----
     PD.field(k, w, h): k = which land (0 to 5), or -1 for Pandora's workshop (lessons and free play with friends); w, h = the screen.
     Big scenery stands along the top, the small things line the sides, and the middle is left calm for the cards. */
  const HOME = { tint: '#d6e3a8', edge: '#8fa35c', tuft: '#9fb56a', far: '#c3d596' }, FAR = ['#e3c98c', '#c9d8e0', '#afd08a', '#ecd0bd', '#d9a858'], FAR2 = ['#ecd49a', '#dbe6ea', '#bbd896', '#f3dccb', '#e3b96c'];
  function field(k, w, h) {
    const FH = Math.round(Math.max(210, Math.min(900, W * h / w))), tall = FH > 500, box = k === 5;
    const c = k < 0 ? HOME : { tint: TINT[k], edge: EDGE[k], tuft: TUFT[k], far: FAR[k], far2: FAR2[k] }, items = k < 0 ? START : SCENE[k];
    let s = `<defs><linearGradient id="flsea" x2="0" y2="1"><stop offset="0" stop-color="#1c5560"/><stop offset="1" stop-color="#0f2c3a"/></linearGradient><radialGradient id="flshade"><stop offset=".6" stop-color="#081a1d" stop-opacity="0"/><stop offset="1" stop-color="#081a1d" stop-opacity=".4"/></radialGradient><radialGradient id="flglow"><stop offset="0" stop-color="#ffe9ac" stop-opacity=".85"/><stop offset=".4" stop-color="#e8b954" stop-opacity=".3"/><stop offset="1" stop-color="#e8b954" stop-opacity="0"/></radialGradient></defs><rect width="${W}" height="${FH}" fill="url(#flsea)"/>`;
    s += ring(Math.round(FH / 7), i => L(`M${6 + (i * 97) % 386} ${8 + (i * 211) % (FH - 16)}q3 -3 6 0t6 0`, '#6fb4b8', 1, 'opacity=".4"'));
    if (!box) {
      const far = (y, amp, col, seed, sharp) => { let q = seed, d = `M-10 ${FH + 10}V${y}`; const r = () => (q = (q * 16807) % 2147483647) / 2147483647; for (let x = 0; x <= 410; x += sharp ? 22 : 34) { const t = (y - r() * amp).toFixed(1); d += sharp ? `L${x} ${t}` : `S${x - 14} ${t} ${x} ${t}`; } return P(d + `V${FH + 10}Z`, col); };
      const top = tall ? 150 : 92, sharp = k === 1;
      const ground = far(top - 34, sharp ? 46 : 28, c.far, 5 + k, sharp) + (c.far2 ? far(top - 8, sharp ? 26 : 18, c.far2, 9 + k, sharp) : '') + P(`M-10 ${top + 14}H410V${FH + 10}H-10Z`, c.tint) +
        ring(Math.round(FH / 6), i => { const x = 18 + (i * 127 + k * 31 + 400) % 364, y = top + 26 + (i * 59 + k * 17 + 400) % Math.max(40, FH - top - 50); return L(`M${x} ${y}l2 -4l2 4M${x + 5} ${y + 1}l1.5 -3l1.5 3`, c.tuft, 1, 'opacity=".75"'); });
      s += land('fl', coast(61 + k, 8, 10, 392, FH - 12), c.far, c.edge, ground);
      const big = items.filter(i => (i[4] || 0) > 20), small = items.filter(i => !((i[4] || 0) > 20)), n = Math.ceil(small.length / 2), put = [];
      for (const [x, y, sc, d, sh] of big) put.push([x * .86 + 28, top + (y - 206) * .5, sc * (tall ? 1 : .68), d, sh * (tall ? 1 : .68)]);
      small.forEach(([x, y, sc, d, sh], j) => { const side = j % 2, row = Math.floor(j / 2); put.push([side ? W - 24 - (row % 3) * 15 : 24 + (row % 3) * 15, top + 34 + (FH - top - 62) * (row + (side ? .5 : 0)) / n, sc * (tall ? 1.05 : .82), d, sh]); });
      s += stand(put.sort((a, b) => a[1] - b[1]), 0, true);
      if (k >= 0) s += WEATHER[k](-30) + (tall ? WEATHER[k](FH - 380) : '');
      else s += `<g transform="translate(${200 * .86 + 28 + 14} ${top - 44})">${[0, 1, 2].map(i => `<circle class="puff" style="animation-delay:${-i * 1.3}s" r="3.5" fill="#fff" opacity=".8"/>`).join('')}</g>`;
    } else {
      const cy = tall ? FH * .34 : FH * .5;
      s += `<ellipse cx="200" cy="${cy}" rx="${tall ? 260 : 300}" ry="${tall ? 300 : 190}" fill="url(#flglow)"/>` + ring(7, i => `<ellipse cx="200" cy="${cy}" rx="${70 + i * 30}" ry="${(70 + i * 30) * (tall ? 1.1 : .42)}" fill="none" stroke="${i % 2 ? '#6fb4b8' : '#e4f7f4'}" stroke-width="1" opacity="${(.5 - i * .05).toFixed(2)}"/>`);
      s += stand([[200, tall ? 132 : 84, tall ? 2 : 1.25, crag(), 0], [200, tall ? 84 : 52, tall ? 2 : 1.25, boxArt(), 0]], 0, true) + ring(tall ? 26 : 16, i => O(24 + (i * 71) % 352, 20 + (i * 53) % (FH - 40), 1.6, '#fff7c8', `class="glow" style="animation-delay:${(-i * .4).toFixed(1)}s;animation-duration:${2.4 + i % 3}s"`));
    }
    s += `<rect width="${W}" height="${FH}" fill="#081a1d" opacity=".08"/><rect width="${W}" height="${FH}" fill="url(#flshade)"/>`;
    return `<svg viewBox="0 0 ${W} ${FH}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${s}</svg>`;
  }
  Object.assign(PD, { map, field, MAP: { W, H, lessons, lands } });
})(typeof window === 'undefined' ? globalThis : window);
