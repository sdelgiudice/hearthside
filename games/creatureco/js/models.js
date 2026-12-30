'use strict';
/* ============ Models: residents, people and small props ============
   Everything is built procedurally from reusable low-poly parts (balls, boxes, cones, limbs) with
   per-face vertex colours, flat-shaded. Glowing bits (flames, sparks, ghost eyes) go into a second
   geometry group drawn with an unlit material, so they stay bright at night.
   Rig per creature (≤ 8 meshes): body, head (child of body), tail (child of body), legs / arms / wings
   (children of the bob group), or head + segments for serpents. Swimmers (plan 'fish') are body, head, tail and flippers. Geometry is cached per species+shiny.
   See docs/API.md "Models". */
(function () {
  const M = CC.models = {};
  const PI = Math.PI;

  /* ---------- materials ---------- */
  let MAT = null, MATS = null;
  function mats() {
    if (!MAT) {
      MAT = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
      MATS = [MAT, new THREE.MeshBasicMaterial({ vertexColors: true })];
    }
  }
  function mesh(g) { mats(); return new THREE.Mesh(g, g.groups.length ? MATS : MAT); }

  /* ---------- base shapes: centred, size 1, non-indexed ---------- */
  let BASE = null;
  function base() {
    if (BASE) return BASE;
    const ni = g => { const n = g.index ? g.toNonIndexed() : g; if (n.attributes.uv) n.deleteAttribute('uv'); if (n.attributes.normal) n.deleteAttribute('normal'); return n; };
    BASE = {
      box: ni(new THREE.BoxGeometry(1, 1, 1)),
      ball: ni(new THREE.SphereGeometry(.5, 7, 5)),
      orb: ni(new THREE.SphereGeometry(.5, 6, 4)),
      dot: ni(new THREE.SphereGeometry(.5, 4, 3)),
      ballHi: ni(new THREE.SphereGeometry(.5, 12, 9)),
      gem: ni(new THREE.IcosahedronGeometry(.5, 0)),
      cone: ni(new THREE.ConeGeometry(.5, 1, 5)),
      cone4: ni(new THREE.ConeGeometry(.5, 1, 4)),
      cyl: ni(new THREE.CylinderGeometry(.5, .5, 1, 6)),
      disc: ni(new THREE.CylinderGeometry(.5, .5, 1, 9)),
    };
    return BASE;
  }

  /* ---------- part helpers ---------- */
  const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
  const _c = new THREE.Color(), _c2 = new THREE.Color(), _up = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3();
  /* Paint each triangle one flat colour: base, or a stripe / patch / speck colour by its centre. */
  function paint(g, col, o) {
    const pos = g.attributes.position.array, n = pos.length / 3, arr = new Float32Array(n * 3);
    _c.set(col);
    const alt = o && (o.stripe || o.patch || o.speck);
    if (alt) _c2.set(alt.c);
    for (let i = 0; i < n; i += 3) {
      let use = _c;
      if (alt) {
        const k = i * 3, cx = (pos[k] + pos[k + 3] + pos[k + 6]) / 3, cy = (pos[k + 1] + pos[k + 4] + pos[k + 7]) / 3, cz = (pos[k + 2] + pos[k + 5] + pos[k + 8]) / 3;
        if (o.stripe) {
          const s = o.stripe, v = s.axis === 1 ? cy : s.axis === 0 ? cx : cz;
          if (Math.sin(v * s.f + Math.sin(cy * 9 + cx * 5) * .9) > s.thr) use = _c2;
        } else if (o.patch) {
          const f = o.patch.f, gx = cx * f, gy = cy * f + Math.floor(cx * f) * .5, gz = cz * f;
          const fx = gx - Math.floor(gx) - .5, fy = gy - Math.floor(gy) - .5, fz = gz - Math.floor(gz) - .5;
          if (fx * fx + fy * fy + fz * fz < .19) use = _c2;
        } else if (Math.random() < o.speck.n) use = _c2;
      }
      const j = 1 - Math.random() * .07;
      for (let v = 0; v < 3; v++) { const q = (i + v) * 3; arr[q] = use.r * j; arr[q + 1] = use.g * j; arr[q + 2] = use.b * j; }
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  }
  /* Add one shaped, placed, coloured part to a list. rot: [x,y,z] euler or a Quaternion. */
  function P(list, shape, col, pos, scl, rot, o) {
    const g = (typeof shape === 'string' ? base()[shape] : shape).clone();
    if (rot && rot.isQuaternion) _q.copy(rot); else if (rot) _q.setFromEuler(_e.set(rot[0], rot[1], rot[2])); else _q.identity();
    const s = typeof scl === 'number' ? [scl, scl, scl] : scl;
    _m.compose(_p.set(pos[0], pos[1], pos[2]), _q, _s.set(s[0], s[1], s[2]));
    g.applyMatrix4(_m);
    paint(g, col, o);
    if (o && o.glow) g.userData.glow = true;
    list.push(g); return g;
  }
  /* A tapered cylinder from a (radius r0) to b (radius r1). */
  function limb(list, col, a, b, r0, r1, o, sides) {
    _d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const len = _d.length() || 1e-3; _d.divideScalar(len);
    const g = new THREE.CylinderGeometry(r1, r0, len, sides || 6, 1).toNonIndexed();
    g.deleteAttribute('uv'); g.deleteAttribute('normal');
    const q = new THREE.Quaternion().setFromUnitVectors(_up, _d);
    return P(list, g, col, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], 1, q, o);
  }
  /* Merge parts into one geometry; glowing parts go into material group 1. */
  function merge(list) {
    if (!list.length) return null;
    const a = list.filter(g => !g.userData.glow), b = list.filter(g => g.userData.glow), all = a.concat(b);
    let n = 0, na = 0; for (const g of all) n += g.attributes.position.count; for (const g of a) na += g.attributes.position.count;
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3); let o = 0;
    for (const g of all) { pos.set(g.attributes.position.array, o * 3); col.set(g.attributes.color.array, o * 3); o += g.attributes.position.count; g.dispose(); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (b.length) { g.addGroup(0, na, 0); g.addGroup(na, n - na, 1); }
    g.computeVertexNormals(); g.computeBoundingBox(); g.computeBoundingSphere();
    return g;
  }
  const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];

  /* ---------- palettes (shiny = shifted colours) ---------- */
  function palette(m, shiny) {
    const p = Object.assign({ b: '#888888' }, m.c);
    if (!shiny) return p;
    if (m.shiny) return Object.assign(p, m.shiny);
    const h = m.shinyHue != null ? m.shinyHue : .45, hsl = {};
    for (const k in p) {
      if (k === 'd') continue;
      _c.set(p[k]); _c.getHSL(hsl, THREE.SRGBColorSpace);
      if (hsl.s < .1) _c.setHSL((.12 + h) % 1, .45, hsl.l * .9 + .05, THREE.SRGBColorSpace);
      else _c.setHSL((hsl.h + h) % 1, Math.min(1, hsl.s * 1.1 + .05), hsl.l, THREE.SRGBColorSpace);
      p[k] = '#' + _c.getHexString();
    }
    return p;
  }

  /* ---------- faces ---------- */
  function eyes(list, m, c, ex, ey, ez, ref) {
    const st = m.eye || 'calm', k = m.eyeSize || 1;
    for (const s of [1, -1]) {
      const x = s * ex;
      if (st === 'cute') {
        const e = ref * .17 * k;
        P(list, 'orb', '#ffffff', [x, ey, ez], e * 2);
        P(list, 'dot', '#16121a', [x + s * e * .12, ey - e * .05, ez + e * .55], [e * 1.3, e * 1.5, e * .9]);
        P(list, 'dot', '#ffffff', [x + s * e * .02, ey + e * .35, ez + e * .98], e * .45);
      } else if (st === 'fierce') {
        const e = ref * .12 * k, glow = m.eyeGlow;
        P(list, 'orb', glow || '#f4c430', [x, ey, ez], [e * 2.2, e * 1.1, e * 1.5], [0, s * .3, s * .32], glow ? { glow: 1 } : null);
        P(list, 'box', '#120808', [x + s * e * .1, ey, ez + e * .62], [e * .35, e * .95, e * .4]);
        P(list, 'box', c('d'), [x - s * e * .1, ey + e * .85, ez + e * .25], [e * 2.8, e * .6, e * 1.5], [0, s * .3, s * .5]);
      } else {
        const e = ref * .1 * k;
        P(list, 'dot', '#120e0c', [x, ey, ez], e * 1.6);
        P(list, 'dot', '#ffffff', [x + s * e * .1, ey + e * .35, ez + e * .62], e * .45);
      }
    }
  }
  function smile(list, x0, y, z, w) {
    P(list, 'box', '#2a1418', [x0, y, z], [w * .5, w * .1, w * .1]);
    for (const s of [1, -1]) P(list, 'box', '#2a1418', [x0 + s * w * .3, y + w * .06, z - w * .02], [w * .18, w * .1, w * .1], [0, 0, s * .6]);
  }

  /* ---------- head (shared by most body plans). Frame origin = neck pivot. ---------- */
  function head(X) {
    const m = X.m, c = X.c, f = m.feat || {};
    if (!m.head) return;
    const nk = m.neck || [.03, 20, .2], a = nk[1] * PI / 180, nl = nk[0], nt = nk[2];
    const N = [0, Math.sin(a) * nl, Math.cos(a) * nl];
    if (nl > .03) {
      limb(X.head, c('b'), [0, -nt * .15, -nt * .3], N, nt * .55, nt * .45, X.so);
      if (f.brushMane) limb(X.head, c('m'), [0, nt * .42, -nt * .25], add3(N, [0, nt * .4, 0]), nt * .16, nt * .12, null, 4);
    }
    const [hw, hh, hd] = m.head, hc = [0, N[1] + hh * .12, N[2] + hd * .28];
    P(X.head, 'ball', c('h'), hc, [hw, hh, hd], null, m.stripes && !m.stripes.bodyOnly ? { stripe: { c: c(m.stripes.c), f: m.stripes.f * 1.3, thr: m.stripes.thr + .1, axis: 1 } } : X.so && X.so.patch ? X.so : null);
    Object.assign(X, { N, nt, hc, hw, hh, hd, front: hc[2] + hd * .48, tipY: hc[1] });
    if (m.snout) {
      const [sw, sh, sd] = m.snout, sc = [0, hc[1] - hh * .18, hc[2] + hd * .38 + sd * .3];
      P(X.head, 'ball', c(m.snoutC || 'u'), sc, [sw, sh, sd + .02]);
      Object.assign(X, { sc, sw, sh, sd, front: sc[2] + sd * .5, tipY: sc[1] });
      if (!f.noseGlow) P(X.head, 'orb', c('d'), [0, sc[1] + sh * .28, X.front - sd * .05], [sw * .45, sh * .32, sd * .28]);
    }
    const long = hd > hw * 1.45;
    const ex = hw * (long ? .38 : .28), ey = hc[1] + hh * (f.topEyes ? .4 : long ? .22 : .14);
    const ez = hc[2] + hd * (f.face || f.heartFace ? .47 : f.topEyes ? .2 : long ? .14 : .36);
    eyes(X.head, m, c, ex, ey, ez, Math.min(hw, hh));
    ears(X);
  }
  function ears(X) {
    const m = X.m, c0 = X.c, { hc, hw, hh, hd } = X, t = m.ears;
    const c = k => c0(k === 'b' && m.earC ? m.earC : k);
    for (const s of [1, -1]) {
      if (t === 'round') { P(X.head, 'orb', c('b'), [s * hw * .36, hc[1] + hh * .42, hc[2] - hd * .08], [hw * .32, hw * .3, hw * .14]); P(X.head, 'orb', c('d'), [s * hw * .36, hc[1] + hh * .42, hc[2] - hd * .04], [hw * .17, hw * .16, hw * .08]); }
      else if (t === 'pointy') P(X.head, 'cone4', c('b'), [s * hw * .3, hc[1] + hh * .5, hc[2] - hd * .1], [hw * .22, hw * .38, hw * .12], [0, 0, -s * .25]);
      else if (t === 'tall') { P(X.head, 'cone4', c('b'), [s * hw * .3, hc[1] + hh * .62, hc[2] - hd * .1], [hw * .26, hw * .7, hw * .12], [0, 0, -s * .3]); P(X.head, 'cone4', c('a'), [s * hw * .42, hc[1] + hh * .9, hc[2] - hd * .1], [hw * .12, hw * .22, hw * .13], [0, 0, -s * .3]); }
      else if (t === 'huge') { P(X.head, 'cone4', c('b'), [s * hw * .42, hc[1] + hh * .85, hc[2] - hd * .1], [hw * .6, hw * 1.25, hw * .14], [0, 0, -s * .38]); P(X.head, 'cone4', c('a'), [s * hw * .42, hc[1] + hh * .8, hc[2] - hd * .06], [hw * .36, hw * .9, hw * .1], [0, 0, -s * .38]); }
      else if (t === 'small') P(X.head, 'orb', c('b'), [s * hw * .46, hc[1] + hh * .12, hc[2] - hd * .05], [hw * .14, hw * .2, hw * .1]);
    }
  }

  /* ---------- features ---------- */
  const FEAT = {
    mane(X) { const { hc, hw, hh, hd } = X, c = X.c; P(X.head, 'gem', c('m'), [0, hc[1] + hh * .05, hc[2] - hd * .2], [hw * 1.75, hh * 1.8, hd * .95]); P(X.head, 'gem', c('m'), [0, hc[1] - hh * .5, hc[2] - hd * .45], [hw * 1.35, hh * 1.4, hd * .9]); },
    teeth(X, v) {
      const { hc, hw, hh } = X, c = X.c, k = v || 1;
      const y = X.sc ? X.sc[1] - X.sh * .42 : hc[1] - hh * .28, z = X.front - (X.sd || .03) * .2, w = X.sw || hw * .7, t = hw * .08 * k;
      P(X.head, 'box', '#2a0e0e', [0, y + t * .3, z - t], [w * .85, t * .8, t * 2.5]);
      if (k > 1) for (let i = 0; i < 4; i++) for (const s of [1, -1]) P(X.head, 'cone4', '#f6f0dc', [s * w * .38, y - t * .3, z - i * X.hd * .14], [t * .8, t * 1.6, t * .8], [PI, 0, 0]);
      else for (const s of [1, -1]) P(X.head, 'cone4', '#f6f0dc', [s * w * .25, y - t * .4, z], [t * .9, t * 1.8, t * .9], [PI, 0, 0]);
    },
    bigJaw(X) { const { hc, hw, hh, hd } = X; P(X.head, 'ball', X.c('u'), [0, hc[1] - hh * .36, hc[2] + hd * .02], [hw * .82, hh * .42, hd * .92]); },
    crocJaw(X) { const { hc, hw, hh, hd } = X; P(X.head, 'ball', X.c('u'), [0, hc[1] - hh * .3, hc[2]], [hw * .7, hh * .35, hd * .95]); P(X.head, 'orb', X.c('h'), [0, hc[1] + hh * .1, hc[2] + hd * .44], [hw * .7, hh * .55, hd * .2]); },
    brow(X) { const { hc, hw, hh, hd } = X; P(X.head, 'box', X.c('b'), [0, hc[1] + hh * .32, hc[2] + hd * .3], [hw * .95, hh * .16, hd * .3]); },
    face(X) { const { hc, hw, hh, hd } = X; P(X.head, 'ball', X.c('f'), [0, hc[1] - hh * .02, hc[2] + hd * .3], [hw * .72, hh * .72, hd * .32]); },
    silverback(X) { const [W, H, L] = X.dims; P(X.body, 'ball', X.c('a'), [0, H * .22, -L * .12], [W * .92, H * .62, L * .75]); },
    hump(X) { const [W, H, L] = X.dims; P(X.body, 'ball', X.c('b'), [0, H * .3, L * .24], [W * .72, H * .55, L * .38]); },
    ossicones(X) { const { hc, hw, hh, hd } = X; for (const s of [1, -1]) { limb(X.head, X.c('b'), [s * hw * .2, hc[1] + hh * .3, hc[2] - hd * .2], [s * hw * .24, hc[1] + hh * .85, hc[2] - hd * .26], hw * .07, hw * .06); P(X.head, 'orb', X.c('d'), [s * hw * .24, hc[1] + hh * .88, hc[2] - hd * .26], hw * .16); } },
    trunk(X) {
      const { hc, hw, hh, hd } = X, c = X.c('b');
      const p0 = [0, hc[1] - hh * .05, hc[2] + hd * .36], p1 = add3(p0, [0, -hh * .42, hd * .3]), p2 = add3(p1, [0, -hh * .5, hd * .08]), p3 = add3(p2, [0, -hh * .3, hd * .14]);
      limb(X.head, c, p0, p1, hw * .2, hw * .15); limb(X.head, c, p1, p2, hw * .15, hw * .11); limb(X.head, c, p2, p3, hw * .11, hw * .09);
    },
    tusks(X) { const { hc, hw, hh, hd } = X; for (const s of [1, -1]) { const a = [s * hw * .2, hc[1] - hh * .28, hc[2] + hd * .32], b = [s * hw * .26, hc[1] - hh * .62, hc[2] + hd * .7]; limb(X.head, X.c('a'), a, b, hw * .06, hw * .035); limb(X.head, X.c('a'), b, add3(b, [0, hh * .1, hd * .18]), hw * .035, hw * .01); } },
    bigEars(X) { const { hc, hw, hh, hd } = X; for (const s of [1, -1]) { P(X.head, 'disc', X.c('b'), [s * hw * .58, hc[1] + hh * .02, hc[2] - hd * .12], [hh * 1.1, hw * .06, hh * 1.25], [0, s * .45, PI / 2]); P(X.head, 'disc', X.c('m'), [s * hw * .6, hc[1] + hh * .02, hc[2] - hd * .07], [hh * .85, hw * .03, hh * .95], [0, s * .45, PI / 2]); } },
    hippoTeeth(X) { const { sc, sw, sh, front } = X; for (const s of [1, -1]) P(X.head, 'box', '#f6f0dc', [s * sw * .3, sc[1] - sh * .05, front - .03], [sw * .08, sh * .4, sw * .08]); },
    nostrils(X) { const { sc, sw, sh, front } = X; for (const s of [1, -1]) P(X.head, 'orb', X.c('d'), [s * sw * .2, sc[1] + sh * .45, front - .06], [sw * .14, sw * .08, sw * .1]); },
    cheeks(X) { const { hc, hw, hh, hd } = X; for (const s of [1, -1]) P(X.head, 'gem', X.c('m'), [s * hw * .42, hc[1] - hh * .14, hc[2] + hd * .14], [hw * .32, hh * .4, hd * .4]); },
    mask(X) {
      const { hc, hw, hh, hd } = X, w = X.c('a');
      for (const s of [1, -1]) { P(X.head, 'orb', w, [s * hw * .26, hc[1] - hh * .14, hc[2] + hd * .34], [hw * .26, hh * .2, hd * .14]); P(X.head, 'orb', w, [s * hw * .2, hc[1] + hh * .33, hc[2] + hd * .32], [hw * .14, hh * .07, hd * .08]); }
      P(X.head, 'orb', w, [0, hc[1] - hh * .2, X.front - .02], [hw * .35, hh * .26, hd * .2]);
    },
    flameTuft(X) { const { hc, hw, hh, hd } = X; [[0, .5, 0, .4], [.12, .4, -.1, .28], [-.12, .4, -.1, .28]].forEach(([x, y, z, s], i) => P(X.head, 'cone', X.c(i ? 'm' : 'g'), [x * hw, hc[1] + hh * y + hw * s * .45, hc[2] + hd * z], [hw * s * .6, hw * s * 1.2, hw * s * .6], [-.3, 0, x * -2], { glow: 1 })); },
    flameMane(X) {
      const { hc, hw, hh, hd } = X;
      for (let i = 0; i < 7; i++) {
        const a = (i / 6) * PI, x = Math.cos(a) * hw * .5, y = hc[1] + Math.sin(a) * hh * .5;
        P(X.head, 'cone', X.c(i % 2 ? 'g' : 'm'), [x, y, hc[2] - hd * .3], [hw * .26, hw * .7, hw * .26], [-.9, 0, -Math.cos(a) * 1.1], { glow: 1 });
      }
      const [W, H, L] = X.dims;
      for (let i = 0; i < 5; i++) P(X.body, 'cone', X.c(i % 2 ? 'g' : 'm'), [0, H * .42, L * (.3 - i * .14)], [W * .22, H * (.55 - i * .07), W * .22], [-.7, 0, 0], { glow: 1 });
    },
    sparkMane(X) {
      const [W, H, L] = X.dims;
      for (let i = 0; i < 5; i++) P(X.body, 'cone4', X.c('g'), [0, H * .45, L * (.32 - i * .13)], [W * .14, H * .32, W * .06], [-.8, 0, 0], { glow: 1 });
      const { hc, hw, hh, hd } = X; for (const s of [1, -1]) P(X.head, 'cone4', X.c('g'), [s * hw * .45, hc[1], hc[2] - hd * .1], [hw * .1, hw * .5, hw * .06], [-.6, 0, -s * 1.3], { glow: 1 });
    },
    lavaCracks(X) {
      const [W, H, L] = X.dims;
      for (let i = 0; i < 3; i++) for (const s of [1, -1]) P(X.body, 'box', X.c('a'), [s * W * .47, H * (.1 - i * .1), L * (.25 - i * .2)], [W * .06, H * .08, L * .22], [s * .3, 0, 0], { glow: 1 });
    },
    gills(X) { const { hc, hw, hh, hd } = X; for (const s of [1, -1]) for (let i = 0; i < 3; i++) P(X.head, 'cone', X.c('a'), [s * hw * .52, hc[1] + hh * (.25 - i * .2), hc[2] - hd * .15], [hw * .1, hw * .42, hw * .1], [-.4, 0, -s * (.6 + i * .45)]); },
    smile(X) { const { hc, hw, hh, hd } = X; smile(X.head, 0, hc[1] - hh * .2, hc[2] + hd * .46, hw * .35); },
    whiskers(X) { const { hc, hw, hh } = X, y = hc[1] - hh * .15, z = X.front - .04; for (const s of [1, -1]) limb(X.head, X.c('m'), [s * hw * .3, y, z], [s * hw * 1.1, y - hh * .5, z - X.hd * .5], hw * .04, hw * .015, null, 4); },
    horns(X, t) {
      const { hc, hw, hh, hd } = X, c = X.c;
      if (t === 'tri') {
        for (const s of [1, -1]) limb(X.head, c('a'), [s * hw * .25, hc[1] + hh * .3, hc[2] + hd * .1], [s * hw * .32, hc[1] + hh * 1.0, hc[2] + hd * .85], hw * .11, hw * .015);
        limb(X.head, c('a'), [0, hc[1] + hh * .05, hc[2] + hd * .42], [0, hc[1] + hh * .45, hc[2] + hd * .62], hw * .09, hw * .01);
      } else if (t === 'ox') {
        for (const s of [1, -1]) { const a = [s * hw * .4, hc[1] + hh * .3, hc[2]], b = [s * hw * .95, hc[1] + hh * .45, hc[2] + hd * .1]; limb(X.head, c('m'), a, b, hw * .12, hw * .09); limb(X.head, c('a'), b, add3(b, [s * hw * .1, hh * .7, hd * .2]), hw * .1, hw * .01, { glow: 1 }, 5); }
      } else if (t === 'ram') {
        for (const s of [1, -1]) { let p = [s * hw * .35, hc[1] + hh * .35, hc[2]]; const pts = [[.25, .3, -.25], [.15, -.25, -.2], [-.05, -.3, .2]]; let r = hw * .12; for (const d of pts) { const q = add3(p, [s * d[0] * hw * 1.4, d[1] * hh * 1.2, d[2] * hd]); limb(X.head, c('a'), p, q, r, r * .75); p = q; r *= .75; } }
      } else if (t === 'swept') {
        for (const s of [1, -1]) limb(X.head, c('m'), [s * hw * .25, hc[1] + hh * .3, hc[2] - hd * .05], [s * hw * .45, hc[1] + hh * .75, hc[2] - hd * .7], hw * .1, hw * .01);
      } else if (t === 'nose') {
        limb(X.head, c('m'), [0, X.tipY + (X.sh || hh) * .3, X.front - .05], [0, X.tipY + hh * .75, X.front + hd * .05], hw * .12, hw * .01);
        limb(X.head, c('m'), [0, hc[1] + hh * .4, hc[2] + hd * .1], [0, hc[1] + hh * .7, hc[2]], hw * .07, hw * .01);
      } else if (t === 'rhino') {
        const y = X.tipY + (X.sh || hh) * .3, z = X.front - (X.sd || hd) * .25;
        limb(X.head, c('m'), [0, y, z], [0, y + hh * 1.0, z + hd * .22], hw * .2, hw * .02);
        limb(X.head, c('m'), [0, hc[1] + hh * .38, hc[2] + hd * .2], [0, hc[1] + hh * .78, hc[2] + hd * .26], hw * .13, hw * .02);
      } else if (t === 'bull') {
        for (const s of [1, -1]) limb(X.head, c('m'), [s * hw * .3, hc[1] + hh * .34, hc[2] + hd * .05], [s * hw * .8, hc[1] + hh * .9, hc[2] + hd * .12], hw * .15, hw * .03);
      } else if (t === 'spiral') {
        const a = [0, hc[1] + hh * .22, hc[2] + hd * .36], b = [0, hc[1] + hh * .6, hc[2] + hd * 1.55];
        limb(X.head, c('m'), a, b, hw * .09, hw * .012, null, 5);
        for (let i = 1; i < 4; i++) { const k = i / 4.6; P(X.head, 'gem', c('a'), [0, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k], hw * (.2 - i * .035), null, { glow: 1 }); }
      } else if (t === 'antler') {   // branching antlers; model.hornK = size, hornC = colour key, hornGlow = glowing tips
        const m = X.m, k = m.hornK || 1, col = c(m.hornC || 'a'), tc = m.hornGlow ? c('g') : col, o = m.hornGlow ? { glow: 1 } : null;
        for (const s of [1, -1]) {
          const p0 = [s * hw * .22, hc[1] + hh * .35, hc[2] - hd * .1], p1 = add3(p0, [s * hw * .5 * k, hh * 1.1 * k, -hd * .25 * k]), p2 = add3(p1, [s * hw * .25 * k, hh * k, hd * .15 * k]);
          limb(X.head, col, p0, p1, hw * .09, hw * .07, null, 5); limb(X.head, tc, p1, p2, hw * .07, hw * .015, o, 5);
          if (k > .6) {
            const pm = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2];
            limb(X.head, tc, pm, add3(pm, [s * hw * .1, hh * .35 * k, hd * .6 * k]), hw * .05, hw * .01, o, 4);
            limb(X.head, tc, p1, add3(p1, [s * hw * .2, hh * .5 * k, hd * .6 * k]), hw * .055, hw * .01, o, 4);
            limb(X.head, tc, p1, add3(p1, [s * hw * .7 * k, hh * .6 * k, -hd * .1]), hw * .055, hw * .01, o, 4);
          }
        }
      } else if (t === 'ibex') {     // long ridged horns that arc up and back
        const m = X.m, k = m.hornK || 1, col = c(m.hornC || 'm');
        for (const s of [1, -1]) {
          let p = [s * hw * .2, hc[1] + hh * .38, hc[2] - hd * .05], r = hw * .17;
          [[.1, .75, -.15], [.14, .55, -.5], [.16, .15, -.6]].forEach((d, i) => {
            const q = add3(p, [s * d[0] * hw * k, d[1] * hh * k * 1.3, d[2] * hd * k]), tip = i === 2 && m.hornGlow;
            limb(X.head, tip ? c('g') : col, p, q, r, r * .7, tip ? { glow: 1 } : null, 5); p = q; r *= .7;
          });
        }
      } else if (t === 'cheek') {
        for (const s of [1, -1]) { P(X.head, 'cone', c('m'), [s * hw * .45, hc[1] + hh * .2, hc[2] - hd * .25], [hw * .16, hw * .3, hw * .16], [0, 0, -s * 1.1]); P(X.head, 'cone', c('m'), [s * hw * .42, hc[1] - hh * .15, hc[2] - hd * .2], [hw * .14, hw * .26, hw * .14], [0, 0, -s * 1.9]); }
      }
    },
    shell(X) {
      const [W, H, L] = X.dims, c = X.c;
      P(X.body, 'ball', c('m'), [0, H * .14, 0], [W * 1.12, H * 1.15, L * 1.12], null, { patch: { c: c('b'), f: 9 } });
      P(X.body, 'disc', c('a'), [0, -H * .14, 0], [W * 1.18, H * .14, L * 1.18]);
    },
    sprout(X) { const { hc, hw, hh } = X, top = hc[1] + hh * .45; limb(X.head, '#5a8a2a', [0, top - hh * .1, 0 + hc[2]], [0, top + hh * .4, hc[2]], hw * .04, hw * .035, null, 4); for (const s of [1, -1]) P(X.head, 'orb', '#7ad84a', [s * hw * .16, top + hh * .45, hc[2]], [hw * .3, hw * .06, hw * .16], [0, 0, s * .4]); },
    grove(X) {
      const [W, H, L] = X.dims, c = X.c, top = H * .72;
      [[.15, .1, 1], [-.2, -.2, .8], [.05, -.32, .6]].forEach(([x, z, k]) => { limb(X.body, c('a'), [x * W, top - .02, z * L], [x * W, top + H * .5 * k, z * L], W * .04 * k, W * .03 * k, null, 5); P(X.body, 'gem', c('m'), [x * W, top + H * .6 * k, z * L], [W * .38 * k, H * .45 * k, W * .38 * k]); });
      P(X.body, 'gem', '#8e8b85', [-.25 * W, top - .02, .22 * L], [W * .2, H * .15, W * .18]);
      P(X.body, 'orb', '#e8d84a', [.3 * W, top, .25 * L], W * .07); P(X.body, 'orb', '#e86a9a', [-.05 * W, top + .01, .3 * L], W * .06);
    },
    beakJaw(X) { const { hc, hw, hh } = X; P(X.head, 'cone4', X.c('d'), [0, hc[1] - hh * .12, X.front + hw * .08], [hw * .38, hw * .42, hh * .45], [PI / 2, PI / 4, 0]); },
    cheekSparks(X) { const { hc, hw, hh, hd } = X; for (const s of [1, -1]) { P(X.head, 'box', X.c('g'), [s * hw * .44, hc[1] - hh * .1, hc[2] + hd * .2], [hw * .04, hh * .26, hw * .06], [0, 0, s * .6], { glow: 1 }); P(X.head, 'box', X.c('g'), [s * hw * .46, hc[1] - hh * .22, hc[2] + hd * .22], [hw * .04, hh * .2, hw * .06], [0, 0, -s * .6], { glow: 1 }); } },
    iceShoulders(X) { const [W, H, L] = X.dims; for (const s of [1, -1]) for (let i = 0; i < 3; i++) P(X.body, 'cone4', X.c('a'), [s * W * (.32 + i * .06), H * (.42 - i * .05), L * (.15 - i * .1)], [W * .16, H * (.5 - i * .1), W * .16], [-.3, 0, -s * (.3 + i * .25)]); },
    crystals(X, n) {
      const [W, H, L] = X.dims;
      for (let i = 0; i < n; i++) { const t = n > 1 ? i / (n - 1) : .5, s = i % 2 ? 1 : -1; P(X.body, 'cone4', X.c(i % 2 ? 'g' : 'a'), [s * W * .14, H * .42, L * (.25 - t * .5)], [W * .16, H * (.45 + (i % 3) * .12), W * .16], [-.3 + t * .3, 0, -s * .35], i % 2 ? { glow: 1 } : null); }
    },
    pebbles(X) { const [W, H, L] = X.dims; P(X.body, 'gem', X.c('m'), [W * .3, H * .32, -L * .15], W * .2); P(X.body, 'gem', X.c('m'), [-W * .32, H * .2, L * .1], W * .16); },
    rockPlates(X) { const [W, H, L] = X.dims; for (let i = 0; i < 4; i++) for (const s of [1, -1]) P(X.body, 'gem', X.c('m'), [s * W * .35, H * (.3 - (i % 2) * .1), L * (.3 - i * .2)], [W * .3, H * .3, L * .25]); },
    faceOnBody(X) {
      const [W, H, L] = X.dims;
      eyes(X.body, X.m, X.c, W * .2, H * .1, L * .44, Math.min(W, H));
      smile(X.body, 0, -H * .1, L * .48, W * .25);
    },
    digClaws() { /* legs */ }, claws() { /* legs */ }, hooves() { /* legs */ }, toenails() { /* legs */ }, sickleClaw() { /* legs */ }, talons() { /* legs */ }, topEyes() { }, stubArms() { }, brushMane() { },
    noseGlow(X) { const { sc, sw, sh, front } = X; if (sc) P(X.head, 'orb', X.c('g'), [0, sc[1] + sh * .2, front - .01], [sw * .55, sh * .45, sw * .4], null, { glow: 1 }); },
    backEmbers(X) { const [W, H, L] = X.dims; [[.1, .1], [-.15, -.1], [.05, -.3]].forEach(([x, z]) => P(X.body, 'cone', X.c('g'), [x * W, H * .45, z * L], [W * .1, H * .25, W * .1], null, { glow: 1 })); },
    volcanoes(X) {
      const [W, H, L] = X.dims;
      [[0, .15, 1], [.2, -.2, .7], [-.22, -.1, .6]].forEach(([x, z, k]) => { P(X.body, 'cone', X.c('h'), [x * W, H * (.45 + .2 * k), z * L], [W * .4 * k, H * .55 * k, W * .4 * k]); P(X.body, 'cone', X.c('g'), [x * W, H * (.45 + .45 * k), z * L], [W * .16 * k, H * .2 * k, W * .16 * k], [PI, 0, 0], { glow: 1 }); });
    },
    frill(X) { const { hc, hw, hh, hd } = X; P(X.head, 'disc', X.c('h'), [0, hc[1] + hh * .4, hc[2] - hd * .38], [hw * 2.1, hw * .1, hh * 2.0], [1.15, 0, 0]); P(X.head, 'disc', X.c('m'), [0, hc[1] + hh * .38, hc[2] - hd * .34], [hw * 1.6, hw * .1, hh * 1.5], [1.15, 0, 0]); for (let i = 0; i < 7; i++) { const a = (i / 6 - .5) * 2.6; P(X.head, 'cone4', X.c('a'), [Math.sin(a) * hw * 1.02, hc[1] + hh * .4 + Math.cos(a) * hh * .9, hc[2] - hd * .5 - Math.cos(a) * hh * .2], hw * .12, [-.3, 0, -a]); } },
    plates(X) { const [W, H, L] = X.dims; for (let i = 0; i < 7; i++) { const t = i / 6, z = L * (.38 - t * .85), h = H * (.35 + Math.sin(t * PI) * .45); P(X.body, 'cone4', X.c('a'), [(i % 2 ? 1 : -1) * W * .07, H * .38 + h * .4, z], [W * .06, h, L * .2]); } },
    featherCrest(X) { const { hc, hh, hd, hw } = X; for (let i = 0; i < 3; i++) P(X.head, 'cone4', X.c('m'), [0, hc[1] + hh * .4, hc[2] - hd * (.1 + i * .2)], [hw * .12, hh * (.7 - i * .15), hw * .5], [-.9, 0, 0]); limb(X.head, X.c('m'), [0, X.nt * .4, -X.nt * .2], add3(X.N, [0, X.nt * .4, 0]), X.nt * .2, X.nt * .14, null, 4); },
    noseCrest(X) { const { hc, hw, hh, hd } = X; P(X.head, 'ball', X.c('b'), [0, hc[1] + hh * .38, hc[2] + hd * .05], [hw * .7, hh * .55, hd * .5]); },
    armor(X) {
      const [W, H, L] = X.dims;
      P(X.body, 'ball', X.c('a'), [0, H * .1, 0], [W * 1.04, H * .95, L * 1.02], null, { patch: { c: X.c('m'), f: 14 } });
      for (let i = 0; i < 4; i++) for (const s of [1, -1]) P(X.body, 'cone4', X.c('m'), [s * W * .5, 0, L * (.3 - i * .2)], [W * .1, W * .26, W * .1], [0, 0, -s * 1.4]);
    },
    tubeCrest(X) { const { hc, hw, hh, hd } = X; limb(X.head, X.c('m'), [0, hc[1] + hh * .3, hc[2] + hd * .15], [0, hc[1] + hh * 1.1, hc[2] - hd * 1.1], hw * .2, hw * .16); },
    duckBill(X) { const { hc, hw, hh, hd } = X; P(X.head, 'orb', X.c('u'), [0, hc[1] - hh * .22, hc[2] + hd * .42], [hw * .8, hh * .26, hd * .38]); },
    sail(X, v) { const [W, H, L] = X.dims, k = v > 1 ? v : 1; P(X.body, 'ball', X.c('a'), [0, H * (.3 + .25 * k), -L * .02], [W * .08, H * 1.3 * k, L * .9], null, { stripe: { c: X.c('m'), f: 30, thr: .3, axis: 2 } }); },
    dome(X) { const { hc, hw, hh, hd } = X; P(X.head, 'ball', X.c('m'), [0, hc[1] + hh * .36, hc[2] - hd * .06], [hw * 1.08, hh * .85, hd * .8]); for (let i = 0; i < 5; i++) { const a = (i / 4 - .5) * 2.4; P(X.head, 'cone4', X.c('a'), [Math.sin(a) * hw * .5, hc[1] + hh * .2, hc[2] - hd * .3 - Math.cos(a) * hd * .1], hw * .12, [-1.2, 0, 0]); } },
    twinCrests(X) { const { hc, hw, hh, hd } = X; for (const s of [1, -1]) P(X.head, 'ball', X.c('m'), [s * hw * .2, hc[1] + hh * .45, hc[2]], [hw * .08, hh * .65, hd * .75]); },
    neckFrill(X) { const { hc, hw, hh, hd } = X; P(X.head, 'disc', X.c('a'), [0, hc[1] - hh * .05, hc[2] - hd * .4], [hh * 2.6, hw * .06, hh * 2.2], [1.35, 0, 0], { stripe: { c: X.c('m'), f: 60, thr: .2, axis: 0 } }); },
    beak(X, k) { const { hc, hw, hh, hd } = X; P(X.head, 'cone4', X.c(k || 'd'), [0, hc[1] - hh * .08, hc[2] + hd * .5 + hw * .12], [hw * .28, hw * .42, hw * .2], [PI / 2, PI / 4, 0]); },
    cheek(X, k) { const { hc, hw, hh, hd } = X; for (const s of [1, -1]) P(X.head, 'orb', X.c(k), [s * hw * .36, hc[1] - hh * .14, hc[2] + hd * .3], [hw * .2, hh * .12, hd * .1]); },
    headTuft(X) { const { hc, hw, hh } = X; for (let i = -1; i <= 1; i++) P(X.head, 'cone', X.c('m'), [i * hw * .1, hc[1] + hh * .55, hc[2]], [hw * .12, hh * .4, hw * .12], [-.3, 0, -i * .5]); },
    stormCrest(X) { const { hc, hw, hh, hd } = X; for (let i = 0; i < 4; i++) P(X.head, 'cone4', X.c(i % 2 ? 'g' : 'm'), [0, hc[1] + hh * .4, hc[2] - hd * (.05 + i * .12)], [hw * .14, hh * (1.2 - i * .2), hw * .4], [-1.1, 0, 0], i % 2 ? { glow: 1 } : null); },
    iceCowlick(X) { const [W, H] = X.dims; for (let i = 0; i < 3; i++) P(X.body, 'cone4', X.c('a'), [(i - 1) * W * .1, H * .5, 0], [W * .12, H * (.3 - Math.abs(i - 1) * .1), W * .12], [-.2, 0, (1 - i) * .5]); },
    /* v3 features */
    eyePatch(X, k) { const { hc, hw, hh, hd } = X; for (const s of [1, -1]) P(X.head, 'orb', X.c(k || 'd'), [s * hw * .28, hc[1] + hh * .1, hc[2] + hd * .33], [hw * .3, hh * .36, hd * .2], [0, 0, s * .45]); },
    band(X, k) { const [W, H, L] = X.dims; P(X.body, 'ball', X.c(k || 'd'), [0, H * .02, L * .27], [W * 1.05, H * 1.03, L * .36]); },
    pouch(X) { const [W, H, L] = X.dims; P(X.body, 'orb', X.c('u'), [0, -H * .34, L * .2], [W * .56, H * .3, L * .34]); P(X.body, 'box', X.c('m'), [0, -H * .3, L * .345], [W * .3, H * .03, L * .03]); },
    humps(X, n) { const [W, H, L] = X.dims; for (const z of n > 1 ? [.17, -.15] : [0]) { P(X.body, 'ball', X.c('b'), [0, H * .46, z * L], [W * .62, H * .7, L * .3]); P(X.body, 'gem', X.c('m'), [0, H * .8, z * L], [W * .22, H * .14, L * .12]); } },
    backRidge(X) { const [W, H, L] = X.dims; for (let i = 0; i < 7; i++) { const z = .36 - i * .12; P(X.body, 'cone4', X.c('m'), [0, H * .5 * Math.sqrt(1 - z * z * 4) + H * .04, z * L], [W * .08, H * .2, L * .09], [-.25, 0, 0]); } },
    hookBeak(X) {
      const { hc, hw, hh, hd } = X, c = X.c;
      P(X.head, 'ball', c('f'), [0, hc[1] - hh * .04, hc[2] + hd * .5], [hw * .3, hh * .44, hd * .42]);
      P(X.head, 'cone4', c('f'), [0, hc[1] - hh * .3, hc[2] + hd * .64], [hw * .16, hh * .3, hw * .16], [PI, 0, 0]);
      P(X.head, 'orb', c('d'), [0, hc[1] - hh * .3, hc[2] + hd * .44], [hw * .22, hh * .18, hd * .26]);
    },
    bentBeak(X) { const { hc, hw, hh, hd } = X, a = [0, hc[1] - hh * .05, hc[2] + hd * .4], b = [0, hc[1] - hh * .25, hc[2] + hd * 1.0]; limb(X.head, X.c('a'), a, b, hw * .2, hw * .17); limb(X.head, '#1c1a1a', b, [0, hc[1] - hh * .85, hc[2] + hd * 1.18], hw * .17, hw * .05); },
    longBeak(X) { const { hc, hw, hh, hd } = X; limb(X.head, X.c('a'), [0, hc[1] - hh * .02, hc[2] + hd * .3], [0, hc[1] - hh * .3, hc[2] + hd * 1.7], hw * .3, hw * .03, null, 4); },
    headCrest(X) { const { hc, hw, hh, hd } = X; limb(X.head, X.c('m'), [0, hc[1] + hh * .2, hc[2] - hd * .05], [0, hc[1] + hh * 1.0, hc[2] - hd * 1.5], hw * .24, hw * .03, null, 4); },
    cloudRuff(X) { const { hc, hw, hh, hd } = X; for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; P(X.head, 'gem', X.c('a'), [Math.cos(a) * hw * .44, hc[1] - hh * .5 + (i % 2) * hh * .06, hc[2] - hd * .28 + Math.sin(a) * hd * .36], hw * (.36 + (i % 3) * .04)); } },
    leafTuft(X) { const { hc, hw, hh, hd } = X; for (let i = -1; i <= 1; i++) P(X.head, 'orb', X.c('m'), [i * hw * .2, hc[1] + hh * (.82 - Math.abs(i) * .1), hc[2] - hd * .05], [hw * .22, hh * .8, hw * .07], [-.2, 0, -i * .6]); },
    harvest(X) {
      const [W, H, L] = X.dims, top = H * .46;
      [[.12, -.02, 1], [-.2, -.24, .7], [-.14, .2, .55]].forEach(([x, z, k]) => { P(X.body, 'ball', '#e8862a', [x * W, top + H * .12 * k, z * L], [W * .4 * k, H * .32 * k, W * .4 * k], null, { stripe: { c: '#c8641a', f: 26 / k, thr: .5, axis: 0 } }); P(X.body, 'cyl', '#4a7a2a', [x * W, top + H * .3 * k, z * L], [W * .05, H * .1, W * .05]); });
      [[.26, -.3], [.3, .14], [-.3, -.02]].forEach(([x, z], i) => { const a = [x * W, top - H * .05, z * L], b = [x * W * 1.25, top + H * (.5 + i * .08), z * L - L * .04]; limb(X.body, X.c('m'), a, b, W * .015, W * .012, null, 4); P(X.body, 'cone4', X.c('m'), b, [W * .07, H * .26, W * .07]); });
      P(X.body, 'orb', '#5aa83a', [.02 * W, top + H * .02, -.16 * L], [W * .5, H * .06, L * .3]);
    },
    bandShell(X) {
      const [W, H, L] = X.dims, c = X.c;
      for (let i = 0; i < 5; i++) { const t = Math.abs(i - 2) / 2; P(X.body, 'ball', c(i % 2 ? 'm' : 'a'), [0, H * .1, L * (.34 - i * .17)], [W * (1.1 - t * .14), H * (1.06 - t * .12), L * .26]); }
    },
    gems(X, n) {
      const [W, H, L] = X.dims;
      for (let i = 0; i < n; i++) { const t = n > 1 ? i / (n - 1) : .5, s = i % 2 ? 1 : -1, x = s * W * (.16 + (i % 3) * .09); P(X.body, 'gem', X.c('g'), [x, H * (.56 - (i % 3) * .06), L * (.32 - t * .64)], [W * .15, H * .2, W * .15], [.4, i, .3], { glow: 1 }); }
    },
    glowSpots(X) { const [W, H, L] = X.dims; for (let i = 0; i < 5; i++) for (const s of [1, -1]) { const z = .3 - i * .15; P(X.body, 'orb', X.c('g'), [s * W * .49 * Math.sqrt(1 - z * z * 4 - .03), H * .08, z * L], W * (.1 - i * .01), null, { glow: 1 }); } },
    bubbles(X) { const [W, H, L] = X.dims; [[0, .72, .2, .13], [.12, .92, .12, .08], [-.06, 1.06, .16, .05]].forEach(([x, y, z, r]) => P(X.body, 'orb', X.c('g'), [x * W, y * H, z * L], W * r * 2, null, { glow: 1 })); },
    frillSpikes(X) { const { hc, hw, hh, hd } = X; for (let i = 0; i < 6; i++) { const a = (i / 5 - .5) * 2.3, sx = Math.sin(a), cy = Math.cos(a); limb(X.head, X.c('a'), [sx * hw * .9, hc[1] + hh * .4 + cy * hh * .8, hc[2] - hd * .55], [sx * hw * 1.75, hc[1] + hh * .45 + cy * hh * 1.75, hc[2] - hd * 1.0], hw * .1, hw * .01, null, 4); } },
    browHorns(X) { const { hc, hw, hh, hd } = X; for (const s of [1, -1]) P(X.head, 'cone4', X.c('m'), [s * hw * .3, hc[1] + hh * .52, hc[2] + hd * .1], [hw * .16, hh * .42, hd * .22], [-.25, 0, -s * .2]); },
    /* v4 features */
    beard(X) { const { hc, hw, hh, hd } = X, y = X.sc ? X.sc[1] - X.sh * .5 : hc[1] - hh * .5; P(X.head, 'cone4', X.c('m'), [0, y - hh * .3, X.front - hd * .3], [hw * .26, hh * .75, hw * .2], [PI, 0, 0]); },
    cloudBack(X) { const [W, H, L] = X.dims; for (let i = 0; i < 5; i++) P(X.body, 'gem', X.c('a'), [(i % 2 ? 1 : -1) * W * .14, H * (.4 + (i % 3) * .05), L * (.3 - i * .15)], [W * .52, H * .44, L * .3]); },
    throatGlow(X) { const { hc, hw, hh, hd } = X; P(X.head, 'orb', X.c('g'), [0, hc[1] - hh * .42, hc[2] + hd * .2], [hw * .6, hh * .5, hd * .55], null, { glow: 1 }); },
    eyeStalks(X) {   // crabs: eyes on stalks and a smile on the shell (for head: null)
      const [W, H, L] = X.dims;
      for (const s of [1, -1]) limb(X.body, X.c('b'), [s * W * .16, H * .3, L * .3], [s * W * .2, H * .8, L * .36], W * .03, W * .03, null, 4);
      eyes(X.body, X.m, X.c, W * .2, H * .88, L * .36, W * .5);
      smile(X.body, 0, H * .02, L * .5, W * .2);
    },
    pincers(X) {
      const [W, H, L] = X.dims, c = X.c;
      for (const s of [1, -1]) {
        const a = [s * W * .4, 0, L * .25], b = [s * W * .62, H * .15, L * .75];
        limb(X.body, c('b'), a, b, W * .06, W * .07, null, 5);
        P(X.body, 'gem', c('a'), add3(b, [0, H * .05, L * .12]), [W * .24, H * .6, L * .5]);
        P(X.body, 'cone4', c('m'), add3(b, [-s * W * .02, H * .2, L * .42]), [W * .07, L * .3, W * .07], [PI / 2, 0, 0]);
        P(X.body, 'cone4', c('m'), add3(b, [s * W * .02, -H * .12, L * .4]), [W * .06, L * .24, W * .06], [PI / 2, 0, 0]);
      }
    },
    heartFace(X) {   // barn owl: a pale heart-shaped face disc
      const { hc, hw, hh, hd } = X, f = X.c('f');
      for (const s of [1, -1]) P(X.head, 'ball', f, [s * hw * .2, hc[1] + hh * .08, hc[2] + hd * .3], [hw * .5, hh * .62, hd * .34], [0, 0, -s * .35]);
      P(X.head, 'cone4', f, [0, hc[1] - hh * .28, hc[2] + hd * .36], [hw * .5, hh * .5, hd * .2], [PI, PI / 4, 0]);
    },
    antennae(X) { const { hc, hw, hh, hd } = X; for (const s of [1, -1]) { const t = [s * hw * .5, hc[1] + hh * 1.1, hc[2] + hd * .6]; limb(X.head, X.c('d'), [s * hw * .2, hc[1] + hh * .35, hc[2] + hd * .2], t, hw * .035, hw * .02, null, 4); P(X.head, 'orb', X.c('g'), t, hw * .16, null, { glow: 1 }); } },
    coralCrown(X, n) {
      const [W, H, L] = X.dims, c = X.c;
      [[0, 0, 1], [.22, -.14, .75], [-.2, .12, .7]].slice(0, n || 1).forEach(([x, z, k], i) => {
        const b = [x * W, H * .42, z * L], t = add3(b, [0, H * .42 * k, 0]);
        limb(X.body, c('a'), b, t, W * .07 * k, W * .05 * k, null, 5);
        for (const s of [1, -1]) limb(X.body, c('a'), add3(b, [0, H * .2 * k, 0]), add3(b, [s * W * .16 * k, H * .5 * k, (i % 2 ? -1 : 1) * L * .06]), W * .045 * k, W * .03 * k, null, 4);
        P(X.body, 'orb', c('g'), t, W * .13 * k, null, { glow: 1 });
      });
    },
    rayHorns(X) { const [W, H, L] = X.dims; for (const s of [1, -1]) P(X.body, 'cone4', X.c('b'), [s * W * .22, 0, L * .52], [W * .1, L * .2, H * .5], [PI / 2, 0, 0]); },
    reedCrest(X, n) {
      const { hc, hw, hh, hd } = X, k = n || 1;
      for (let i = 0; i < k; i++) {
        const o = i - (k - 1) / 2, b = [o * hw * .22, hc[1] + hh * .4, hc[2] - hd * .1], t = [o * hw * .5, hc[1] + hh * (1.5 - Math.abs(o) * .3), hc[2] - hd * (.3 + i * .12)];
        limb(X.head, '#5a8a2a', b, t, hw * .04, hw * .035, null, 4);
        limb(X.head, '#6a3e1e', t, add3(t, [0, hh * .6, -hd * .05]), hw * .1, hw * .1, null, 5);
      }
    },
    neckSpines(X) { const { N, nt } = X; for (let i = 0; i < 6; i++) { const k = (i + 1) / 7; for (const s of [1, -1]) P(X.head, 'cone4', X.c('m'), [s * nt * .22, N[1] * k + nt * .7, N[2] * k - nt * .1], [nt * .14, nt * (1.7 - Math.abs(k - .5) * 1.4), nt * .14], [-.5, 0, -s * .15]); } },
    kentro(X) {   // Kentrosaurus: small plates over the shoulders, long spikes over the hips, a spike on each shoulder
      const [W, H, L] = X.dims, c = X.c;
      for (let i = 0; i < 7; i++) {
        const z = .38 - i / 6 * .82, s = i % 2 ? 1 : -1, top = H * .5 * Math.sqrt(Math.max(0, 1 - z * z * 4));
        if (i < 3) P(X.body, 'cone4', c('a'), [s * W * .07, top + H * .1, z * L], [W * .06, H * (.3 + i * .06), L * .14]);
        else P(X.body, 'cone', c('m'), [s * W * .1, top + H * .28, z * L], [W * .09, H * .75, W * .09], [0, 0, -s * .3]);
      }
      for (const s of [1, -1]) P(X.body, 'cone', c('m'), [s * W * .52, H * .1, L * .28], [W * .09, W * .6, W * .09], [0, 0, -s * 1.3]);
    },
    boss(X) { const { hc, hw, hh, hd } = X; P(X.head, 'gem', X.c('a'), [0, hc[1] + hh * .3, hc[2] + hd * .34], [hw * .5, hh * .42, hd * .42]); },
    hindWings(X) { const [W, H, L] = X.dims, y = X.by || 0; for (const s of [1, -1]) P(X.body, 'box', X.c('a'), [s * W * .5, y - H * .3, -L * .22], [W * .55, H * .05, L * .42], [0, s * .3, -s * .5]); },
    hood() { }, lantern() { }, tatters() { }, wickFlame() { }, boltWings() { }, longTail() { }, lure() { }, glowBands() { }, finRidge() { },
  };
  function feats(X) {
    const f = X.m.feat || {};
    for (const k in f) if (FEAT[k]) { try { FEAT[k](X, f[k]); } catch (e) { console.warn('model feature', k, e); } }
  }

  /* ---------- legs ---------- */
  function leg(m, c, w, len, front, kind) {
    const L = [], f = m.feat || {}, col = c(m.legC || 'b');
    const so = m.stripes ? { stripe: { c: c(m.stripes.c), f: m.stripes.f, thr: m.stripes.thr + .15, axis: 1 } } : m.patches ? { patch: { c: c(m.patches.c), f: m.patches.f } } : null;
    if (kind === 'biped') {
      P(L, 'ball', col, [0, -w * .5, 0], [w * 2, w * 3.2, w * 2.6], null, so);
      limb(L, col, [0, -w * 1.4, -w * .2], [0, -len + w * .3, -w * .4], w * .55, w * .4);
      P(L, 'box', col, [0, -len + w * .22, w * .4], [w * 1.4, w * .45, w * 2.2]);
      for (const s of [-1, 0, 1]) P(L, 'cone4', '#e8e0c8', [s * w * .45, -len + w * .2, w * 1.55], [w * .25, w * .6, w * .25], [PI / 2, 0, 0]);
      if (f.sickleClaw) P(L, 'cone4', c('d'), [w * .55, -len + w * .6, w * .6], [w * .3, w * 1.1, w * .3], [.8, 0, 0]);
      return merge(L);
    }
    const r = w * .5;
    P(L, 'ball', col, [0, -w * .35, 0], [w * 1.5, w * 2.3, w * 1.7], null, so);
    if (m.legShape === 'box') P(L, 'box', col, [0, -len / 2, 0], [w * 1.1, len, w * 1.1]);
    else limb(L, col, [0, -w * .5, 0], [0, -len + w * .3, 0], m.legShape === 'cyl' ? r * 1.05 : r, m.legShape === 'cyl' ? r * 1.05 : r * .82, so);
    if (f.hooves) P(L, 'cyl', c('d'), [0, -len + w * .22, 0], [w * .85, w * .45, w * .85]);
    else if (m.knuckle && front) P(L, 'ball', c('f') || col, [0, -len + w * .35, w * .1], [w * 1.2, w * .8, w * 1.2]);
    else P(L, 'orb', m.c.f ? c('f') : col, [0, -len + w * .28, w * .18], [w * 1.25, w * .6, w * 1.5]);
    if (f.toenails) for (const s of [-1, 0, 1]) P(L, 'box', '#e8e0c8', [s * w * .3, -len + w * .12, w * .45], [w * .22, w * .2, w * .1]);
    if (f.claws || (f.digClaws && front)) { const big = f.digClaws ? 1.8 : 1; for (const s of [-1, 0, 1]) P(L, 'cone4', f.digClaws ? c('d') : '#e8e0c8', [s * w * .32, -len + w * .15, w * .85], [w * .18 * big, w * .45 * big, w * .18 * big], [PI / 2, 0, 0]); }
    return merge(L);
  }

  /* ---------- tails ---------- */
  function tail(X, t) {
    const c = X.c, T = X.tail, d = t.droop || 0, len = t.len, w = t.w;
    const dir = [0, -Math.sin(d), -Math.cos(d)], d2 = d + (t.droop > .5 ? .35 : .15), dir2 = [0, -Math.sin(d2), -Math.cos(d2)];
    const so = t.rings ? { stripe: { c: c('m'), f: 40, thr: 0, axis: 2 } } : X.m.stripes ? { stripe: { c: c(X.m.stripes.c), f: X.m.stripes.f, thr: X.m.stripes.thr, axis: 2 } } : null;
    let tip;
    if (t.bolt) {
      const col = c(t.bc || 'a'), perp = [0, Math.cos(d), -Math.sin(d)], k = len;
      const pts = [[0, 0, 0], add3(mul3(dir, k * .35), mul3(perp, k * .16)), add3(mul3(dir, k * .6), mul3(perp, -k * .1)), add3(mul3(dir, k), mul3(perp, k * .12))];
      for (let i = 0; i < 3; i++) limb(T, col, pts[i], pts[i + 1], w * (.6 - i * .1), w * (.5 - i * .1), null, 4);
      P(T, 'cone4', c('g'), pts[3], [w * 1.2, w * 2.4, w * .6], [-(PI / 2 + d), 0, 0], { glow: 1 });
      return;
    }
    const p1 = mul3(dir, len * .5), p2 = add3(p1, mul3(dir2, len * .5));
    limb(T, c('b'), [0, 0, 0], p1, w * .55, w * .4, so); limb(T, c('b'), p1, p2, w * .4, t.tuft || t.rings ? w * .3 : w * .12, so);
    tip = p2;
    if (t.tuft) P(T, 'gem', c(t.tuft), tip, [w * 2.4, w * 3, w * 2.4]);
    if (t.flame) { P(T, 'cone', c('g'), add3(tip, [0, w * 1.2, 0]), [w * 2.2, w * 4, w * 2.2], [-.5, 0, 0], { glow: 1 }); P(T, 'cone', c('m'), add3(tip, [0, w * 1.6, w * .4]), [w * 1.2, w * 2.6, w * 1.2], [-.3, 0, 0], { glow: 1 }); }
    if (t.fin) P(T, 'ball', c('m'), add3(p1, [0, 0, -len * .2]), [w * .2, w * 3, len * .9]);
    if (t.club) P(T, 'gem', c(t.clubC || 'a'), tip, [w * 3.4, w * 1.8, w * 3], null, t.clubC ? { glow: 1 } : null);
    if (t.thagomizer) for (const s of [1, -1]) for (const z of [0, .12]) P(T, 'cone', c('m'), add3(tip, [s * w * .5, w * .5, len * z]), [w * .5, w * 2.8, w * .5], [-.5, 0, -s * .9]);
  }

  /* ---------- body plans. Each fills a rig R. ---------- */
  function quad(X, R) {
    const m = X.m, c = X.c, [W, H, L] = m.body, f = m.feat || {};
    const inset = H * .22, backLeg = m.legH, frontLeg = m.frontLegH || (m.legH + (m.frontLift || 0));
    const bh = backLeg + inset, fh = frontLeg + inset, pitch = -Math.atan2(fh - bh, L * .6), bodyY = (bh + fh) / 2 + inset;
    const T = new THREE.Matrix4().makeRotationX(pitch).setPosition(0, bodyY, 0);
    const xf = p => new THREE.Vector3(p[0], p[1], p[2]).applyMatrix4(T).toArray();
    X.dims = m.body;
    P(X.body, X.so ? 'ballHi' : 'ball', c('b'), [0, 0, 0], [W, H, L], null, X.so);
    if (!f.shell) P(X.body, 'ball', c('u'), [0, -H * .2, 0], [W * .82, H * .62, L * .8]);
    // head
    if (m.head) { head(X); R.headPos = xf(m.knuckle ? [0, H * .32, L * .3] : [0, H * .18, L * .4]); }
    // legs
    const legsGeo = {};
    [[1, 1], [-1, 1], [1, -1], [-1, -1]].forEach(([sx, sz], i) => {
      const front = sz > 0, w = (front && m.frontLegW) || m.legW;
      const hp = xf([sx * W * (m.knuckle && front ? .44 : .3), -inset, sz * L * (m.knuckle ? .22 : .3)]);
      const splay = m.splay ? .45 : 0, len = hp[1] / Math.cos(splay);
      const key = front ? 'f' : 'b';
      legsGeo[key] = legsGeo[key] || leg(m, c, w, len, front, 'quad');
      R.legs.push({ g: legsGeo[key], pos: hp, phase: (i === 0 || i === 3) ? 0 : PI, front, rz: sx * splay });
    });
    R.hip = bh;
    if (m.tail) { tail(X, m.tail); R.tailPos = xf([0, H * .12, -L * .46]); }
    feats(X);
    X.body.forEach(g => g.applyMatrix4(T));
  }
  function biped(X, R) {
    const m = X.m, c = X.c, [W, H, L] = m.body, lh = m.legH, w = m.legW;
    const bodyY = lh + H * .3;
    const T = new THREE.Matrix4().setPosition(0, bodyY, 0), xf = p => [p[0], p[1] + bodyY, p[2]];
    X.dims = m.body;
    P(X.body, X.so ? 'ballHi' : 'ball', c('b'), [0, 0, 0], [W, H, L], null, X.so);
    P(X.body, 'ball', c('u'), [0, -H * .18, L * .05], [W * .8, H * .65, L * .8]);
    head(X); R.headPos = xf([0, H * .2, L * .42]);
    const lg = leg(m, c, w, lh + H * .1, false, 'biped');
    for (const s of [1, -1]) R.legs.push({ g: lg, pos: xf([s * W * .42, -H * .2, -L * .1]), phase: s > 0 || m.hop ? 0 : PI, front: s > 0, rz: 0 });
    R.hop = !!m.hop;
    if (m.arms) {
      const A = [], a = m.arms;
      limb(A, c('b'), [0, 0, 0], [0, -a * .55, a * .45], a * .16, a * .12);
      const ck = m.armClaws || 1;
      for (const s of ck > 1 ? [-1, 0, 1] : [-1, 1]) P(A, 'cone4', '#e8e0c8', [s * a * .07, -a * (.55 + .09 * ck), a * (.45 + .07 * ck)], [a * .06, a * .18 * ck, a * .06], [2.2, 0, 0]);
      const ag = merge(A);
      for (const s of [1, -1]) R.arms.push({ g: ag, pos: xf([s * W * .4, -H * .05, L * .36]), phase: s > 0 ? PI : 0 });
    }
    R.hip = lh + H * .1;
    if (m.tail) { tail(X, m.tail); R.tailPos = xf([0, H * .08, -L * .44]); }
    feats(X);
    X.body.forEach(g => g.applyMatrix4(T));
  }
  function waddle(X, R) {
    const m = X.m, c = X.c, [W, H, D] = m.body, fy = .05, bodyY = fy + H * .5, f = m.feat || {};
    X.dims = m.body;
    P(X.body, 'ball', c('b'), [0, 0, 0], [W, H, D]);
    P(X.body, 'ball', c('u'), [0, -H * .06, D * .2], [W * .8, H * .8, D * .66]);
    if (m.head) {
      const [hw, hh, hd] = m.head, hc = [0, hh * .32, hd * .05];
      P(X.head, 'ball', c('h'), hc, [hw, hh, hd]);
      P(X.head, 'ball', c('u'), [0, hc[1] - hh * .05, hc[2] + hd * .18], [hw * .7, hh * .6, hd * .6]);
      Object.assign(X, { hc, hw, hh, hd, front: hc[2] + hd * .5, tipY: hc[1], N: [0, 0, 0], nt: .1 });
      eyes(X.head, m, c, hw * .26, hc[1] + hh * .14, hc[2] + hd * .38, Math.min(hw, hh));
      R.headPos = [0, bodyY + H * .36, 0];
    } else {
      // face on the body: head features go onto the body too
      const front = D * .5;
      eyes(X.body, m, c, W * .17, H * .12, front * .88, Math.min(W, H));
      smile(X.body, 0, -H * .04, front * .97, W * .2);
      Object.assign(X, { hc: [0, 0, 0], hw: W, hh: H, hd: D, front, tipY: 0, head: X.body, headless: true });
    }
    const A = [];
    if (f.stubArms) P(A, 'orb', c('b'), [0, -W * .06, 0], [W * .24, W * .22, W * .22]);
    else P(A, 'box', c('b'), [0, -H * .24, 0], [W * .08, H * .5, D * .36], [0, 0, 0]);
    const ag = merge(A);
    for (const s of [1, -1]) R.arms.push({ g: ag, pos: [s * W * .47, bodyY + H * .18, 0], phase: s > 0 ? 0 : PI, side: s });
    const F = []; P(F, 'box', c('d'), [0, -fy * .4, D * .16], [W * .2, fy * .9, D * .32]);
    const fg = merge(F);
    for (const s of [1, -1]) R.legs.push({ g: fg, pos: [s * W * .2, fy, D * .02], phase: s > 0 ? 0 : PI, front: true, rz: 0 });
    R.hip = bodyY;
    feats(X);
    X.body.forEach(g => g.translate(0, bodyY, 0));
  }
  function bird(X, R) {
    const m = X.m, c = X.c, [W, H, L] = m.body, lh = m.legH, bodyY = lh + H * .45, f = m.feat || {};
    X.dims = m.body; X.by = bodyY;
    P(X.body, 'ball', c('b'), [0, bodyY, 0], [W, H, L]);
    P(X.body, 'ball', c('u'), [0, bodyY - H * .1, L * .16], [W * .78, H * .72, L * .64]);
    if (!m.neck) m.neck = m.wing > .5 ? [.16, 60, .14] : [.02, 60, .14];
    head(X); R.headPos = [0, bodyY + H * .3, L * .3];
    // legs
    const G = [], ll = lh + H * .12;
    limb(G, c('d'), [0, 0, 0], [0, -ll + .02, 0], W * .05, W * .04, null, 5);
    for (const a of [-.5, 0, .5]) P(G, 'box', c('d'), [Math.sin(a) * W * .08, -ll + W * .02, Math.cos(a) * W * .08], [W * .04, W * .03, W * .18], [0, a, 0]);
    if (f.talons) for (const a of [-.5, 0, .5]) P(G, 'cone4', '#1a1a1a', [Math.sin(a) * W * .17, -ll + W * .03, Math.cos(a) * W * .17], [W * .04, W * .1, W * .04], [PI / 2, a, 0]);
    const lg = merge(G);
    for (const s of [1, -1]) R.legs.push({ g: lg, pos: [s * W * .2, lh + H * .12, L * .02], phase: s > 0 ? 0 : PI, front: true, rz: 0 });
    // wings: built pointing +x (right); left one mirrors via rotation
    for (const s of [1, -1]) {
      const Wg = [], ws = m.wing;
      if (m.wingStyle === 'membrane') {   // bat and pterosaur wings: an arm bone with skin stretched behind it
        const ch = Math.max(L * .7, ws * .42), wc = m.wingC || 'm';
        limb(Wg, c('b'), [0, 0, L * .06], [s * ws * .5, H * .03, L * .16], H * .07, H * .05, null, 5);
        limb(Wg, c('b'), [s * ws * .5, H * .03, L * .16], [s * ws, 0, -ch * .1], H * .05, H * .015, null, 5);
        P(Wg, 'cone4', c(wc), [s * ws * .27, 0, -ch * .2], [H * .035, ws * .54, ch], [0, 0, -s * PI / 2]);
        P(Wg, 'cone4', c(wc), [s * ws * .66, 0, -ch * .22], [H * .03, ws * .68, ch * .7], [0, 0, -s * PI / 2]);
        P(Wg, 'cone4', c('a'), [s * ws * .5, H * .06, L * .16], [H * .05, H * .2, H * .05]);
      } else {
        P(Wg, 'box', c('m'), [s * ws * .5, 0, -L * .08], [ws, H * .07, L * .5]);
        for (let i = 0; i < 3; i++) P(Wg, 'box', c(i === 2 ? 'a' : 'm'), [s * ws * (.55 + i * .18), -H * .01, -L * .32], [ws * .2, H * .05, L * .4], [0, s * .15 * i, 0]);
        if (f.tatterWings) for (let i = 0; i < 5; i++) P(Wg, 'cone4', c(i % 2 ? 'a' : 'm'), [s * ws * (.2 + i * .17), -H * .02, -L * (.5 + (i % 2) * .08)], [ws * .1, L * .3, H * .03], [-PI / 2 - .2, 0, 0], i % 2 ? { glow: 1 } : null);
      }
      if (f.boltWings) for (let i = 0; i < 3; i++) P(Wg, 'box', c('g'), [s * ws * (.25 + i * .28), H * .045, -L * (.05 + (i % 2) * .12)], [ws * .3, H * .02, L * .05], [0, s * (i % 2 ? .6 : -.6), 0], { glow: 1 });
      R.wings.push({ g: merge(Wg), pos: [s * W * .44, bodyY + H * .12, L * .06], side: s });
      R.membrane = m.wingStyle === 'membrane';
    }
    // tail feathers
    const tl = f.longTail ? L * 1.3 : L * .35;
    if (m.tail) tail(X, m.tail);   // a real tail instead of tail feathers (sky drakes)
    else if (m.wingStyle !== 'membrane') for (let i = -1; i <= 1; i++) P(X.tail, 'box', c(i ? 'm' : f.longTail === 2 ? 'a' : 'b'), [i * W * .12, 0, -tl * .5], [W * .16, H * .04, tl], [.25, -i * .25, 0]);
    if (f.longTail === 1) for (let i = -1; i <= 1; i++) P(X.tail, 'cone4', c('g'), [i * W * .12 - Math.sin(i * .25) * tl * .5, -tl * .25, -tl * 1.0], [W * .1, W * .3, W * .05], [-PI / 2, 0, 0], { glow: 1 });
    R.tailPos = [0, bodyY + H * .05, -L * .42];
    R.hip = bodyY;
    feats(X);
  }
  function float(X, R) {
    const m = X.m, c = X.c, [W, H, D] = m.body, f = m.feat || {}, fy = H * .3;
    X.dims = m.body;
    if (f.hood) {
      P(X.body, 'cone', c('b'), [0, fy + H * .45, 0], [W, H * .95, D]);
      P(X.body, 'cone', c('m'), [0, fy + H * .3, -D * .05], [W * 1.05, H * .6, D * 1.05]);
      for (let i = 0; i < 7; i++) { const a = i / 7 * PI * 2; P(X.body, 'cone', c(i % 2 ? 'b' : 'm'), [Math.cos(a) * W * .42, fy - H * .02, Math.sin(a) * D * .42], [W * .18, H * .22, W * .18], [PI, 0, 0]); }
      const [hw, hh, hd] = m.head, hc = [0, hh * .35, 0];
      P(X.head, 'ball', c('h'), hc, [hw, hh, hd]);
      P(X.head, 'cone4', c('h'), [0, hc[1] + hh * .3, -hd * .35], [hw * .5, hh * .7, hw * .5], [-1.2, PI / 4, 0]);
      P(X.head, 'ball', c('d'), [0, hc[1] - hh * .05, hd * .25], [hw * .72, hh * .7, hd * .45]);
      Object.assign(X, { hc, hw, hh, hd, front: hd * .45, tipY: hc[1] });
      eyes(X.head, m, c, hw * .17, hc[1] + hh * .02, hd * .44, Math.min(hw, hh));
      R.headPos = [0, fy + H * .86, D * .05];
      for (const s of [1, -1]) {
        const A = [], end = [s * W * .12, -H * .38, D * .35];
        limb(A, c('b'), [0, 0, 0], end, W * .1, W * .17);
        for (const k of [-1, 0, 1]) limb(A, c('u'), end, add3(end, [k * W * .06, -H * .1, D * .1]), W * .025, W * .005, null, 4);
        if (s > 0) { limb(A, '#3a3a3a', end, add3(end, [0, -H * .15, D * .05]), W * .01, W * .01, null, 4); P(A, 'box', '#3a3a3a', add3(end, [0, -H * .24, D * .05]), [W * .16, W * .02, W * .16]); P(A, 'orb', c('g'), add3(end, [0, -H * .3, D * .05]), [W * .13, W * .18, W * .13], null, { glow: 1 }); P(A, 'cone4', '#3a3a3a', add3(end, [0, -H * .2, D * .05]), [W * .12, W * .08, W * .12]); }
        R.arms.push({ g: merge(A), pos: [s * W * .38, fy + H * .7, 0], phase: s > 0 ? 0 : PI, side: s });
      }
    } else {
      P(X.body, 'ball', c('b'), [0, fy + H * .5, 0], [W, H * .8, D]);
      P(X.body, 'cone', c('b'), [0, fy + H * .05, -D * .1], [W * .62, H * .45, D * .62], [PI - .4, 0, 0]);
      const front = D * .5;
      eyes(X.body, m, c, W * .18, fy + H * .55, front * .85, Math.min(W, H * .8));
      if (f.wickFlame) { P(X.body, 'cyl', c('u'), [0, fy + H * .92, 0], [W * .16, H * .12, W * .16]); P(X.body, 'cone', c('g'), [0, fy + H * 1.12, 0], [W * .26, H * .36, W * .26], null, { glow: 1 }); P(X.body, 'cone', '#ffffff', [0, fy + H * 1.06, .01], [W * .12, H * .18, W * .12], null, { glow: 1 }); }
      Object.assign(X, { hc: [0, fy + H * .5, 0], hw: W, hh: H * .8, hd: D, front, tipY: fy + H * .5, head: X.body, headless: true });
      const A = []; P(A, 'orb', c('b'), [0, 0, 0], [W * .22, W * .3, W * .2]); const ag = merge(A);
      for (const s of [1, -1]) R.arms.push({ g: ag, pos: [s * W * .48, fy + H * .4, 0], phase: s > 0 ? 0 : PI, side: s });
    }
    limb(X.tail, c('b'), [0, 0, 0], [0, -H * .06, -D * .9], W * .2, W * .02, null, 5);
    R.tailPos = [0, fy + H * .18, -D * .3];
    R.hip = fy; R.float = true;
    feats(X);
  }
  function serpent(X, R) {
    const m = X.m, c = X.c, f = m.feat || {}, n = m.segs, r = m.r, sp = r * 1.55;
    X.dims = [r * 2, r * 2, sp * n];
    for (let i = 0; i < n; i++) {
      const S = [], rr = r * (1 - i / n * .65);
      P(S, 'ball', c('b'), [0, 0, 0], [rr * 2.1, rr * 1.8, sp * 1.7], null, X.so);
      P(S, 'ball', c('u'), [0, -rr * .35, 0], [rr * 1.7, rr * 1.1, sp * 1.55]);
      if (f.finRidge) P(S, 'cone4', c('m'), [0, rr * .9, 0], [rr * .12, rr * .9, sp * .9], [-.5, 0, 0]);
      if (f.glowBands && i % 2 === 0) P(S, 'disc', c('g'), [0, 0, -sp * .2], [rr * 2.16, sp * .18, rr * 1.86], [PI / 2, 0, 0], { glow: 1 });
      if (i === n - 1 && !m.noTailFin) P(S, 'ball', c('m'), [0, rr * .2, -sp * 1.0], [rr * .16, rr * 2.6, sp * 1.4]);
      R.segs.push({ g: merge(S), pos: [0, rr, -i * sp] });
    }
    m.neck = [.0, 0, r];
    head(X);
    if (f.lure) { const top = X.hc[1] + X.hh * .45; limb(X.head, c('b'), [0, top - X.hh * .1, X.hc[2]], [0, top + X.hh * .5, X.hc[2] + X.hd * .55], X.hw * .05, X.hw * .03, null, 4); P(X.head, 'orb', c('g'), [0, top + X.hh * .5, X.hc[2] + X.hd * .6], X.hw * .22, null, { glow: 1 }); }
    if (f.smile) smile(X.head, 0, X.hc[1] - X.hh * .2, X.hc[2] + X.hd * .46, X.hw * .3);
    R.headPos = [0, r * (m.eye === 'fierce' ? 1.5 : 1.05), sp * .8];
    R.hip = r;
    feats(X);
  }
  /* Swimmers for aquarium tanks: dolphins, fish and marine reptiles. No legs: the belly rests just above the ground,
     so it reads as swimming at any depth. model: body [w, h, len], head (or null = face on the body), fluke 'h' (whale),
     'v' (fish, reptile), 'fan', 'none', 'whip' (rays) or 'tent' (octopus arms), ray (wing length), flipLen, neck, dorsal (fin height, 0 = none), tailLen, flukeW, flippers (2 or 4), finC (fin colour key). */
  function fish(X, R) {
    const m = X.m, c = X.c, [W, H, L] = m.body, cy = H * .5 + .06, fc = m.finC || 'b';
    X.dims = m.body;
    P(X.body, X.so ? 'ballHi' : 'ball', c('b'), [0, 0, 0], [W, H, L], null, X.so);
    P(X.body, 'ball', c('u'), [0, -H * .2, L * .03], [W * .86, H * .66, L * .88]);
    const df = m.dorsal == null ? .5 : m.dorsal;
    if (df) P(X.body, 'cone4', c(fc), [0, H * (.42 + df * .4), -L * .06], [W * .1, H * df, L * .28], [-.5, 0, 0]);
    if (m.head) {
      if (!m.neck) m.neck = [0, 0, W * .5];   // long-necked swimmers give their own
      head(X); R.headPos = [0, cy + H * .02, L * .34];
    } else {
      eyes(X.body, m, c, W * .31, H * .12, L * .36, Math.min(W, H));
      smile(X.body, 0, -H * .12, L * .49, W * .22);
      Object.assign(X, { hc: [0, 0, L * .2], hw: W, hh: H, hd: L * .6, front: L * .5, tipY: 0, head: X.body, headless: true });
    }
    // flippers hang down; the animation splays them outwards
    const fl = m.flipLen || H * .5, A = []; P(A, 'orb', c(fc), [0, -fl * .44, -L * .03], [W * .1, fl, L * .16], [.55, 0, 0]);
    const ag = merge(A);
    if (m.ray) {   // rays: two big flat wings that beat up and down (model.ray = wing length)
      for (const s of [1, -1]) { const Wg = []; P(Wg, 'cone4', c(fc), [s * m.ray * .5, 0, -L * .05], [H * .3, m.ray, L * .85], [0, 0, -s * PI / 2]); R.arms.push({ g: merge(Wg), pos: [s * W * .3, cy, 0], phase: 0, side: s }); }
      R.ray = true;
    } else if (m.flippers !== 0) for (const s of [1, -1]) R.arms.push({ g: ag, pos: [s * W * .4, cy - H * .18, L * .16], phase: s > 0 ? 0 : PI, side: s });
    if (m.flippers === 4) for (const s of [1, -1]) R.arms.push({ g: ag, pos: [s * W * .36, cy - H * .18, -L * .24], phase: s > 0 ? PI : 0, side: s, k: .75 });
    // tail stock and fluke
    const tl = m.tailLen || L * .3, tw = m.flukeW || W * 1.1, so = X.so;
    if (m.fluke === 'tent') {   // octopus arms trailing behind (model.tent = how many)
      const n = m.tent || 5, r0 = W * .22;
      for (let i = 0; i < n; i++) {
        const a = i / n * PI * 2 + .3, dx = Math.cos(a), dy = Math.sin(a), col = c(i % 2 ? fc : 'b');
        const p1 = [dx * r0 * 1.7, dy * r0 * 1.3 - tl * .05, -tl * .5];
        limb(X.tail, col, [dx * r0, dy * r0 * .8, L * .1], p1, W * .09, W * .065, null, 5);
        limb(X.tail, col, p1, [dx * r0 * 1.1, dy * r0 * .9 - tl * .1, -tl], W * .065, W * .02, null, 5);
      }
    } else limb(X.tail, c('b'), [0, 0, L * .08], [0, 0, -tl], H * (m.fluke === 'whip' ? .14 : .34), H * (m.fluke === 'whip' ? .02 : .1), so);
    if (m.fluke === 'h') for (const s of [1, -1]) P(X.tail, 'orb', c(fc), [s * tw * .27, 0, -tl - tw * .12], [tw * .62, H * .07, tw * .42], [0, s * .55, 0]);
    else if (m.fluke === 'fan') P(X.tail, 'disc', c(fc), [0, 0, -tl - tw * .4], [tw * 1.15, W * .05, tw], [0, 0, PI / 2], { stripe: { c: c('m'), f: 30, thr: .3, axis: 1 } });
    else if (m.fluke !== 'none' && m.fluke !== 'whip' && m.fluke !== 'tent') { P(X.tail, 'cone4', c(fc), [0, tw * .3, -tl - tw * .12], [W * .07, tw * .8, tw * .42], [-.75, 0, 0]); P(X.tail, 'cone4', c(fc), [0, -tw * .2, -tl - tw * .08], [W * .07, tw * .55, tw * .36], [PI + .75, 0, 0]); }
    R.tailPos = [0, cy, -L * .44];
    R.hip = cy; R.top = cy + H * .5; R.flukeH = m.fluke === 'h';
    feats(X);
    X.body.forEach(g => g.translate(0, cy, 0));
  }
  const PLANS = { quad, biped, waddle, bird, float, serpent, fish };

  /* ---------- rig cache ---------- */
  const RIGS = {};
  function rig(spId, shiny) {
    const key = spId + (shiny ? '*' : '');
    if (RIGS[key]) return RIGS[key];
    const sp = CC.SPECIES[spId] || CC.SPECIES[CC.SPECIES_ORDER[0]];
    const m = JSON.parse(JSON.stringify(sp.model)); m.feat = m.feat || {};
    const pal = palette(m, shiny), c = k => (k && k[0] === '#') ? k : pal[k] || pal.b;
    const X = { m, c, body: [], head: [], tail: [] };
    X.so = m.stripes ? { stripe: { c: c(m.stripes.c), f: m.stripes.f, thr: m.stripes.thr, axis: 2 } } : m.patches ? { patch: { c: c(m.patches.c), f: m.patches.f } } : null;
    const R = { plan: PLANS[m.plan] ? m.plan : 'quad', legs: [], arms: [], wings: [], segs: [], headPos: [0, 0, 0], tailPos: [0, 0, 0], hip: .3, float: false };
    (PLANS[m.plan] || quad)(X, R);
    R.body = merge(X.body); R.head = X.headless ? null : merge(X.head); R.tail = merge(X.tail);
    // normalise: the larger of length and height = species size (tiles)
    const box = new THREE.Box3(), tmp = new THREE.Box3(), off = new THREE.Vector3();
    const addG = (g, p) => { if (!g) return; tmp.copy(g.boundingBox).translate(off.set(p[0], p[1], p[2])); box.union(tmp); };
    addG(R.body, [0, 0, 0]); addG(R.head, R.headPos); addG(R.tail, R.tailPos);
    R.legs.forEach(l => addG(l.g, l.pos)); R.segs.forEach(s => addG(s.g, s.pos));
    const sz = box.getSize(new THREE.Vector3()), norm = Math.max(sz.z, sz.y, .05);
    R.scale = sp.size / norm; R.size = sp.size;
    R.freq = 9 / Math.sqrt(Math.max(.4, sp.size));
    R.sleepY = R.hip * .55; R.swimY = Math.max(R.hip, sz.y * .45);
    if (R.plan === 'fish') { R.sleepY = 0; R.swimY = Math.max(0, (R.top - .12 * norm) * .5); }   // the back just breaks the surface
    R.bobAmp = R.hip * .06;
    R.headRest = 0;
    RIGS[key] = R;
    return R;
  }

  /* ---------- creature instances ---------- */
  M.creature = (spId, opts = {}) => {
    const R = rig(spId, !!opts.shiny);
    const root = new THREE.Group(), bob = new THREE.Group(); root.add(bob);
    const mk = (g, pos, parent) => { const o = mesh(g); o.position.set(pos[0], pos[1], pos[2]); parent.add(o); return o; };
    const segs = R.segs.map(s => mk(s.g, s.pos, bob));
    const body = R.body ? mk(R.body, [0, 0, 0], bob) : segs[0];
    const head = R.head ? mk(R.head, R.headPos, R.plan === 'serpent' ? bob : body) : null;
    const tail = R.tail ? mk(R.tail, R.tailPos, body) : null;
    const legs = R.legs.map(l => { const o = mk(l.g, l.pos, bob); o.rotation.z = l.rz; return { o, ph: l.phase, front: l.front, rz: l.rz }; });
    const arms = R.arms.map(a => { const o = mk(a.g, a.pos, bob); if (a.k) o.scale.setScalar(a.k); return { o, ph: a.phase, side: a.side || 1 }; });
    const wings = R.wings.map(w => ({ o: mk(w.g, w.pos, bob), side: w.side }));
    const seed = opts.seed != null ? opts.seed : Math.random() * 1e6;
    const vary = 1 + (CC.hash(seed | 0, 7) - .5) * .08;
    root.scale.setScalar(R.scale * vary * (opts.baby ? .5 : 1));
    if (opts.baby && head) head.scale.setScalar(1.3);
    root.userData.species = spId;
    const I = { R, root, bob, body, head, tail, legs, arms, wings, segs, ph: (seed % 997) * .37 };
    const inst = {
      root,
      anim(state, t, speed) { animate(I, state, t || 0, speed || 1); },
      dispose() { if (root.parent) root.parent.remove(root); },
    };
    inst.anim('idle', 0, 1);
    return inst;
  };

  function animate(I, st, t, s) {
    const R = I.R, tt = t + I.ph, plan = R.plan;
    if (plan === 'fish') return swimAnim(I, st, tt, s);
    if (st === 'fly' && !I.wings.length) st = 'run';
    let y = 0, pitch = 0, roll = 0, amp = 0, freq = 0, hx = R.headRest, hy = 0, tailY = 0, tailX = 0, fold = false, breath = 1, flap = 0, spread = 0, tuck = 0;
    switch (st) {
      case 'fly': spread = 1; flap = Math.sin(tt * (8 + 5 / Math.sqrt(Math.max(.4, R.size)))); y = -flap * R.hip * .08; pitch = .1; hx -= .1; tailX = -.25; tailY = Math.sin(tt * 3) * .08; tuck = 1; break;
      case 'walk': freq = R.freq * s; amp = .45; y = Math.abs(Math.sin(tt * freq)) * R.bobAmp; tailY = Math.sin(tt * freq) * .25; hx += Math.sin(tt * freq * 2) * .04; break;
      case 'run': freq = R.freq * 1.7 * s; amp = .85; y = Math.abs(Math.sin(tt * freq)) * R.bobAmp * 2.4; pitch = Math.sin(tt * freq * 2) * .05; tailY = Math.sin(tt * freq) * .2; tailX = -.2; hx -= .12; spread = 1; flap = Math.sin(tt * 14); break;
      case 'eat': hx += .75 + Math.sin(tt * 8) * .1; tailY = Math.sin(tt * 1.5) * .2; breath = 1 + Math.sin(tt * 2.2) * .02; break;
      case 'sleep': y = -R.sleepY; fold = true; hx += .45; breath = 1 + Math.sin(tt * 1.2) * .035; break;
      case 'happy': y = Math.abs(Math.sin(tt * 7)) * R.hip * .35; tailY = Math.sin(tt * 16) * .5; hx -= .25; amp = .25; freq = 14; spread = 1; flap = Math.sin(tt * 16); break;
      case 'swim': y = -R.swimY + Math.sin(tt * 1.6) * R.hip * .05; freq = R.freq * .6 * s; amp = .6; hx -= .15; tailY = Math.sin(tt * 3) * .35; spread = .4; break;
      default: {
        breath = 1 + Math.sin(tt * 2.2) * .025;
        const g = Math.sin(tt * .23) * 3; hy = Math.sin(tt * .5) * .55 * (g > 1 ? 1 : g < -1 ? -1 : g);
        tailY = Math.sin(tt * 1.3) * .15;
        if (I.wings.length && Math.sin(tt * .55) > .93) { spread = .8; flap = Math.sin(tt * 13) * .6; }   // a wing stretch now and then
      }
    }
    if (R.hop && (st === 'walk' || st === 'run')) { y *= 5; pitch = -.08 + Math.sin(tt * freq * 2) * .06; }
    if (R.float) { y += R.hip * .25 * Math.sin(tt * 2) + (st === 'sleep' ? R.sleepY * .6 : 0); if (st === 'walk' || st === 'run') pitch = .15; }
    if (plan === 'waddle' && (st === 'walk' || st === 'run')) { roll = Math.sin(tt * freq) * .14; y *= .5; }
    if (plan === 'serpent') {
      const n = I.segs.length, a = st === 'run' ? .22 : st === 'walk' || st === 'swim' ? .14 : st === 'sleep' ? 0 : .04, f2 = st === 'run' ? 9 : st === 'walk' || st === 'swim' ? 5 * s : 1.2;
      for (let i = 0; i < n; i++) {
        const sg = I.segs[i], k = .35 + i / n;
        sg.position.x = Math.sin(tt * f2 - i * .9) * a * k * 3 * R.hip;
        sg.rotation.y = Math.cos(tt * f2 - i * .9) * a * 2;
      }
      if (I.head) { I.head.position.x = Math.sin(tt * f2 + .9) * a * .3 * 3 * R.hip; I.head.rotation.set(hx * .6, hy * .6 + Math.cos(tt * f2 + .9) * a, 0); I.head.position.y = R.headPos[1] * (st === 'sleep' ? .7 : 1); }
      I.bob.position.y = st === 'swim' ? -R.hip * .8 + Math.sin(tt * 1.6) * R.hip * .1 : st === 'happy' ? y * .5 : 0;
      return;
    }
    I.bob.position.y = y; I.bob.rotation.x = pitch; I.bob.rotation.z = roll;
    if (I.body) I.body.scale.y = breath;
    if (I.head) I.head.rotation.set(hx, hy, 0);
    if (I.tail) I.tail.rotation.set(tailX, tailY, 0);
    for (let i = 0; i < I.legs.length; i++) {
      const L = I.legs[i];
      if (tuck) L.o.rotation.x = 1.0;
      else if (fold) L.o.rotation.x = plan === 'quad' ? (L.front ? -1.25 : 1.25) : plan === 'biped' ? -1.1 : 0;
      else L.o.rotation.x = Math.sin(tt * freq + L.ph) * amp;
    }
    for (let i = 0; i < I.arms.length; i++) {
      const A = I.arms[i];
      if (plan === 'waddle') { A.o.rotation.x = 0; A.o.rotation.z = A.side * (.15 + (st === 'happy' ? (Math.sin(tt * 16) * .5 + .6) : st === 'walk' || st === 'run' ? Math.abs(Math.sin(tt * freq)) * .25 : 0)); }
      else if (plan === 'float') { A.o.rotation.x = Math.sin(tt * 1.7 + A.ph) * .2 - (st === 'happy' ? .9 : 0); A.o.rotation.z = A.side * (st === 'happy' ? .5 : .05); }
      else A.o.rotation.x = fold ? -.6 : Math.sin(tt * (freq || 2) + A.ph) * (amp ? amp * .5 : .08);
    }
    for (let i = 0; i < I.wings.length; i++) {
      const Wg = I.wings[i], sd = Wg.side;
      if (spread) { Wg.o.rotation.set(0, sd * .15, sd * flap * .7 * spread); Wg.o.scale.x = 1; }
      else { Wg.o.rotation.set(0, sd * (R.membrane ? 1.42 : 1.35), sd * -.15); Wg.o.scale.x = R.membrane ? .5 : 1; }   // skin wings fold up small
    }
  }

  /* Swimmers: every state is a kind of swimming, so they look right whatever the keeper code asks for. */
  function swimAnim(I, st, tt, s) {
    const R = I.R, moving = st === 'walk' || st === 'run' || st === 'swim' || st === 'fly';
    const f = st === 'run' ? 9 : st === 'sleep' ? .8 : moving ? 5 * s : 2.2, a = st === 'run' ? .5 : st === 'sleep' ? .05 : moving ? .34 : .14;
    const w = Math.sin(tt * f) * a;
    let y = (st === 'swim' ? -R.swimY : 0) + Math.sin(tt * 1.6) * R.hip * .07, pitch = st === 'eat' ? .3 : 0, hy = 0;
    if (st === 'happy') { const j = tt * 4.5, sj = Math.sin(j); y += Math.abs(sj) * R.hip * 1.3; pitch = -Math.cos(j) * (sj < 0 ? -1 : 1) * .5; }
    else if (st === 'idle') hy = Math.sin(tt * .5) * .25;
    I.bob.position.y = y;
    if (R.flukeH) { I.bob.rotation.set(pitch + w * .12, 0, 0); if (I.tail) I.tail.rotation.set(w, 0, 0); }
    else { I.bob.rotation.set(pitch, -w * .2, 0); if (I.tail) I.tail.rotation.set(0, w, 0); }
    if (I.head) I.head.rotation.set(st === 'eat' ? .2 : 0, hy + (R.flukeH ? 0 : w * .15), 0);
    for (let i = 0; i < I.arms.length; i++) {
      const A = I.arms[i];
      if (R.ray) A.o.rotation.set(0, 0, A.side * Math.sin(tt * f * .5) * .38);
      else A.o.rotation.set(Math.sin(tt * f * .5 + A.ph) * .3 - .2, 0, A.side * (.95 + Math.sin(tt * f * .5 + A.ph) * .2));
    }
  }
  M.hasFly = true;   // anim state 'fly' (wings out and beating, legs tucked; the caller sets the height)

  /* ---------- people ---------- */
  const SKIN = ['#f2c9a0', '#e0ac7e', '#c68a5a', '#9a6440', '#6e4428', '#f6d8bc'];
  const HAIR = ['#2a1a10', '#5a3a1e', '#c89a4a', '#1a1a1a', '#8a3a1a', '#d8d0c0', '#3a2a20'];
  const SHIRT = ['#e8481c', '#2f7fd8', '#f4c430', '#3f9f4f', '#d45ab0', '#ffffff', '#7a4ad8', '#2ab0b0', '#f08a2a', '#c83a4a'];
  const PANTS = ['#2a3a6a', '#4a4a4a', '#6a5a3a', '#2a2a2a', '#3a5a8a', '#8a6a4a'];
  const HUMANS = {};
  function humanRig(role, kid, v) {
    const key = role + (kid ? 'k' : 'a') + v;
    if (HUMANS[key]) return HUMANS[key];
    const r = CC.rng(v * 7919 + (kid ? 13 : 1) + role.length * 31), pick = a => a[Math.floor(r() * a.length)];
    const skin = pick(SKIN), hair = pick(HAIR);
    let shirt = pick(SHIRT), pants = pick(PANTS), shoe = '#2a2018', hat = null;
    if (role === 'keeper') { shirt = '#b8a86a'; pants = '#4f6b3a'; hat = 'safari'; shoe = '#5a3a1e'; }
    else if (role === 'maintenance') { shirt = '#e8782a'; pants = '#e8782a'; hat = 'cap'; }
    else if (role === 'vet') { shirt = '#f4f4f0'; pants = '#3a6fb0'; }
    else if (role === 'trainer') { shirt = '#d8342a'; pants = '#2a2a34'; hat = 'cap'; shoe = '#f4f4f0'; }
    else if (role === 'explorer') { shirt = '#7a8a4a'; pants = '#8a6a42'; hat = 'safari'; shoe = '#3a2a1a'; }
    else if (role === 'paleo') { shirt = '#e8dcc0'; pants = '#6a5a42'; hat = 'safari'; shoe = '#5a3a1e'; }
    else if (role === 'guard') { shirt = '#26324e'; pants = '#1c2438'; hat = 'cap'; shoe = '#14141a'; }
    else if (role === 'guide') { shirt = '#f4f4f0'; pants = '#3a5a8a'; hat = 'cap'; shoe = '#f4f4f0'; }
    else if (r() < .25) hat = 'cap';
    const capCol = role === 'maintenance' ? '#2f5fa8' : role === 'trainer' ? '#d8342a' : role === 'guard' ? '#26324e' : role === 'guide' ? '#3fc85a' : pick(SHIRT);
    const hk = kid ? 1.25 : 1;           // kids get bigger heads
    const B = [];
    P(B, 'box', shirt, [0, .16, 0], [.26, .32, .15]);
    if (role === 'vet') { P(B, 'box', '#f4f4f0', [0, .06, 0], [.28, .34, .17]); P(B, 'box', '#6ab0e8', [0, .25, .08], [.1, .1, .02]); }
    if (role === 'maintenance') { P(B, 'box', '#c85a1a', [0, .26, .081], [.16, .1, .01]); P(B, 'box', '#f4f4f0', [0, .31, .05], [.12, .04, .06]); }
    if (role === 'keeper') P(B, 'box', '#8a7a4a', [0, .02, 0], [.27, .04, .16]);
    if (role === 'trainer') { P(B, 'box', '#f4c430', [0, .23, .078], [.27, .04, .01]); P(B, 'box', '#f4f4f0', [0, .3, .08], [.015, .1, .01]); P(B, 'orb', '#c8c8d0', [0, .24, .09], .04); }   // chest stripe and a whistle
    if (role === 'explorer') { P(B, 'box', '#5a4a2e', [0, .17, -.11], [.2, .26, .09]); for (const s of [1, -1]) P(B, 'box', '#5a4a2e', [s * .08, .2, .078], [.03, .26, .01]); P(B, 'box', '#c83a2a', [0, .33, .04], [.14, .04, .1]); }   // backpack, straps, neckerchief
    if (role === 'paleo') {   // khaki vest with pockets, and a dusting brush in the right hand
      for (const s of [1, -1]) { P(B, 'box', '#b89a5a', [s * .085, .17, .005], [.1, .3, .165]); P(B, 'box', '#8a7040', [s * .085, .1, .09], [.07, .06, .01]); }
      P(B, 'box', '#8a5a2a', [.185, -.01, .07], [.025, .025, .12]); P(B, 'box', '#f0e6c8', [.185, -.01, .15], [.05, .035, .05]);
    }
    if (role === 'guard') {   // dark uniform: belt, gold badge, shoulder patches, radio
      P(B, 'box', '#14141a', [0, .02, 0], [.27, .04, .16]); P(B, 'box', '#f4c430', [0, .02, .081], [.04, .035, .01]);
      P(B, 'gem', '#f4c430', [.07, .24, .08], [.05, .06, .02]); P(B, 'box', '#14141a', [-.08, .27, .08], [.04, .07, .03]);
      for (const s of [1, -1]) P(B, 'box', '#f4c430', [s * .165, .27, 0], [.075, .02, .085]);
    }
    if (role === 'guide') {   // bright vest, name tag and a little flag held up high
      for (const s of [1, -1]) P(B, 'box', '#3fc85a', [s * .085, .17, .005], [.1, .3, .165]);
      P(B, 'box', '#f4c430', [0, .07, .0], [.27, .03, .17]); P(B, 'box', '#f4f4f0', [-.08, .25, .09], [.06, .04, .01]);
      P(B, 'box', '#c8c8d0', [.19, .3, .02], [.015, .62, .015]); P(B, 'box', '#f4c430', [.25, .56, .02], [.12, .09, .01]);
    }
    for (const s of [1, -1]) {
      P(B, 'box', shirt, [s * .165, .2, 0], [.07, .14, .08], [0, 0, s * .1]);
      P(B, 'box', role === 'vet' || role === 'maintenance' || role === 'guard' ? shirt : skin, [s * .178, .08, 0], [.06, .13, .07], [0, 0, s * .1]);
      P(B, 'orb', skin, [s * .185, .0, 0], .07);
    }
    P(B, 'box', skin, [0, .34, 0], [.08, .05, .08]);
    const hy = .34 + .12 * hk;
    P(B, 'ball', skin, [0, hy, 0], [.21 * hk, .22 * hk, .2 * hk]);
    for (const s of [1, -1]) P(B, 'box', '#1a1210', [s * .045 * hk, hy + .01 * hk, .095 * hk], [.03 * hk, .04 * hk, .02]);
    P(B, 'box', '#a04a3a', [0, hy - .05 * hk, .095 * hk], [.05 * hk, .012, .02]);
    P(B, 'ball', hair, [0, hy + .05 * hk, -.02 * hk], [.22 * hk, .16 * hk, .21 * hk]);
    if (!hat && r() < .35) P(B, 'box', hair, [0, hy - .04 * hk, -.08 * hk], [.2 * hk, .2 * hk, .06 * hk]);   // long hair
    if (hat === 'safari') { P(B, 'disc', '#c9b37a', [0, hy + .1 * hk, 0], [.34 * hk, .02, .34 * hk]); P(B, 'ball', '#c9b37a', [0, hy + .12 * hk, 0], [.2 * hk, .12 * hk, .2 * hk]); P(B, 'disc', '#6a5a3a', [0, hy + .115 * hk, 0], [.205 * hk, .025, .205 * hk]); }
    if (hat === 'cap') { P(B, 'ball', capCol, [0, hy + .08 * hk, 0], [.22 * hk, .13 * hk, .22 * hk]); P(B, 'box', capCol, [0, hy + .07 * hk, .12 * hk], [.16 * hk, .02, .1 * hk]); }
    const Lg = [];
    P(Lg, 'box', pants, [0, -.17, 0], [.1, .34, .11]);
    P(Lg, 'box', shoe, [0, -.35, .02], [.1, .06, .15]);
    const R = { body: merge(B), leg: merge(Lg), hip: .38 };
    HUMANS[key] = R; return R;
  }
  M.human = (opts = {}) => {
    const role = opts.role || 'guest', kid = !!opts.kid, seed = opts.seed != null ? opts.seed : Math.random() * 1e6;
    const v = role === 'guest' ? Math.abs(seed | 0) % 24 : Math.abs(seed | 0) % 4;   // staff roles: keeper, maintenance, vet, trainer, explorer, paleo, guard, guide (any other role dresses like a guest)
    const R = humanRig(role, kid, v);
    const root = new THREE.Group();
    const body = mesh(R.body); body.position.y = R.hip; root.add(body);
    const legs = [1, -1].map(s => { const o = mesh(R.leg); o.position.set(s * .06, R.hip, 0); root.add(o); return o; });
    root.scale.setScalar((kid ? .58 : .88) * (1 + (CC.hash(seed | 0, 3) - .5) * .08));
    const ph = (seed % 101) * .31;
    const inst = {
      root,
      anim(st, t, sp) {
        const tt = (t || 0) + ph, s = sp || 1;
        let a = 0, f = 9 * s, y = 0, lean = 0, roll = 0, sit = false;
        switch (st) {
          case 'walk': a = .5; y = Math.abs(Math.sin(tt * f)) * .02; break;
          case 'flee': f = 15 * s; a = .9; y = Math.abs(Math.sin(tt * f)) * .04; lean = .22; break;
          case 'sit': sit = true; break;
          case 'work': lean = .35 + Math.sin(tt * 5) * .12; y = -.02; break;
          case 'cheer': y = Math.abs(Math.sin(tt * 9)) * .1; roll = Math.sin(tt * 9) * .12; break;
          default: body.scale.y = 1 + Math.sin(tt * 2) * .012;
        }
        if (st !== 'idle') body.scale.y = 1;
        body.position.y = R.hip + y - (sit ? .13 : 0); body.rotation.set(lean, 0, roll);
        for (let i = 0; i < 2; i++) { const L = legs[i]; L.position.y = R.hip + (sit ? -.13 : y); L.rotation.x = sit ? -1.45 : Math.sin(tt * f + i * PI) * a; }
      },
      dispose() { if (root.parent) root.parent.remove(root); },
    };
    inst.anim('idle', 0, 1);
    return inst;
  };

  /* ---------- small props ---------- */
  const PROPS = {};
  const prop = (key, build) => mesh(PROPS[key] || (PROPS[key] = merge(build())));
  M.egg = spId => prop('egg:' + spId, () => {
    const sp = CC.SPECIES[spId] || {}, mc = (sp.model && sp.model.c) || {}, L = [];
    let shell = '#f2ead6', spot = '#8a6a4a';
    if (sp.theme === 'creature') { shell = CC.shade(mc.b || '#cccccc', .45); spot = mc.a || mc.m || '#ffffff'; }
    else if (sp.theme === 'dino') { shell = CC.shade(mc.u || '#e8e0c8', .2); spot = mc.b || '#6a5a3a'; }
    shell = '#' + _c.set(shell).getHexString();   // CC.shade returns rgb(); normalise
    P(L, 'ball', shell, [0, .17, 0], [.26, .34, .26], null, { speck: { c: spot, n: .28 } });
    return L;
  });
  M.crate = () => prop('crate', () => {
    const L = [], w = '#b0844a', dk = '#7a5530';
    P(L, 'box', w, [0, .36, 0], [.78, .7, .78]);
    for (const y of [.04, .68]) P(L, 'box', dk, [0, y, 0], [.84, .08, .84]);
    for (const x of [-1, 1]) for (const z of [-1, 1]) P(L, 'box', dk, [x * .39, .36, z * .39], [.08, .72, .08]);
    for (const s of [1, -1]) { P(L, 'box', dk, [0, .36, s * .395], [.9, .07, .02], [0, 0, .72]); P(L, 'box', dk, [s * .395, .36, 0], [.02, .07, .9], [.72, 0, 0]); }
    P(L, 'box', '#f4f0e0', [0, .5, .4], [.3, .14, .01]); P(L, 'box', '#e8481c', [0, .5, .406], [.22, .05, .01]);
    return L;
  });
  M.dung = () => prop('dung', () => { const L = []; P(L, 'orb', '#5a3e22', [0, .05, 0], [.22, .1, .2]); P(L, 'orb', '#6a4a2a', [.03, .11, .01], [.14, .08, .13]); P(L, 'orb', '#5a3e22', [0, .16, 0], [.07, .06, .07]); return L; });
  M.litter = () => prop('litter', () => { const L = []; P(L, 'gem', '#f4f0e6', [-.08, .04, 0], [.14, .07, .12]); P(L, 'cyl', '#d8342a', [.1, .03, .05], [.06, .1, .06], [PI / 2, .7, 0]); P(L, 'box', '#f4c430', [.02, .01, -.1], [.12, .01, .08], [0, .4, 0]); return L; });
  M.fossil = () => prop('fossil', () => {
    const L = [], bone = '#efe6cf';
    P(L, 'gem', '#8e8478', [0, .14, 0], [.8, .38, .66]); P(L, 'gem', '#a09688', [.25, .1, .15], [.35, .22, .3]);
    limb(L, bone, [-.25, .26, -.05], [.2, .3, .1], .035, .035);
    for (const p of [[-.25, .26, -.05], [.2, .3, .1]]) { P(L, 'orb', bone, add3(p, [0, 0, .03]), .07); P(L, 'orb', bone, add3(p, [0, 0, -.03]), .07); }
    for (let i = 0; i < 3; i++) limb(L, bone, [-.1 + i * .1, .3, -.15], [-.14 + i * .1, .32, .08], .02, .015, null, 4);
    P(L, 'orb', bone, [.05, .28, -.2], [.12, .06, .1]);
    return L;
  });

  /* ---------- menu pictures ---------- */
  M.icon = spId => CC.thumb('sp:' + spId, () => M.creature(spId, {}).root);
})();
