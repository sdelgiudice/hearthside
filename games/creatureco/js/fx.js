'use strict';
/* ============ On-map feedback: floating text, mood bubbles, celebration banners ============
   All drawn as DOM elements positioned over the 3D view (cheap, crisp on phones). See docs/API.md "v2 upgrade". */
(function () {
  const fx = CC.fx = {};
  const layer = document.createElement('div'); layer.id = 'fx'; document.body.appendChild(layer);
  const style = document.createElement('style');
  style.textContent = `
#fx{position:fixed;inset:0;pointer-events:none;z-index:1;overflow:hidden}
.fx-f{position:absolute;left:0;top:0;font:400 18px "Lilita One",Impact,sans-serif;color:#fff;white-space:nowrap;text-shadow:0 2px 0 #2b1d0e,1px 0 0 #2b1d0e,-1px 0 0 #2b1d0e,0 -1px 0 #2b1d0e;will-change:transform,opacity}
.fx-f.money{color:#8dff6a}.fx-f.bad{color:#ff8a70}.fx-f.good{color:#ffe46a}
.fx-b{position:absolute;left:0;top:0;width:28px;height:28px;margin:-34px 0 0 -14px;border-radius:50%;background:#fff4d6;border:2px solid #2b1d0e;display:grid;place-items:center;font-size:15px;line-height:1;box-shadow:0 2px 0 rgba(0,0,0,.35);will-change:transform}
.fx-b::after{content:"";position:absolute;bottom:-6px;left:50%;margin-left:-4px;border:4px solid transparent;border-top-color:#2b1d0e;border-bottom:0}
#fxBanner{position:fixed;left:50%;top:22%;transform:translate(-50%,-50%) scale(.6);opacity:0;z-index:7;pointer-events:none;text-align:center;padding:14px 28px;border:4px solid #2b1d0e;border-radius:18px;background:#fff4d6;box-shadow:inset 2px 2px 0 rgba(255,255,255,.75),0 6px 0 #2b1d0e;transition:transform .35s cubic-bezier(.2,1.6,.4,1),opacity .25s;max-width:90vw}
#fxBanner.on{transform:translate(-50%,-50%) scale(1);opacity:1}
#fxBanner b{display:block;font:400 30px "Lilita One",Impact,sans-serif;color:#3f8f2f}
#fxBanner span{font:800 15px Nunito,sans-serif;color:#6b5434}
#fxBanner.gold{background:#ffe48a}#fxBanner.gold b{color:#c2570c}
#fxBanner.bad{background:#ffd6c8}#fxBanner.bad b{color:#a32a10}
.fx-c{position:fixed;top:-12px;width:9px;height:14px;z-index:6;pointer-events:none;animation:fxfall linear forwards}
@keyframes fxfall{to{transform:translateY(105vh) rotate(720deg)}}`;
  document.head.appendChild(style);

  const v = new THREE.Vector3();
  /* World point → screen pixels; returns false when behind the camera or off-screen. */
  function project(x, y, z, out) {
    v.set(x, y, z).project(CC.camera);
    if (v.z > 1 || v.x < -1.1 || v.x > 1.1 || v.y < -1.1 || v.y > 1.1) return false;
    out.x = (v.x + 1) / 2 * innerWidth; out.y = (1 - v.y) / 2 * innerHeight; return true;
  }
  const scr = { x: 0, y: 0 };

  /* ---------- floating text ---------- */
  const floats = [], pool = [];
  fx.float = (text, wx, wz, kind) => {
    if (!CC.state.park || floats.length > 28) return;
    const el = pool.pop() || document.createElement('div');
    el.className = 'fx-f ' + (kind || ''); el.textContent = text; layer.appendChild(el);
    floats.push({ el, x: wx + (Math.random() - .5) * .6, y: CC.terrain.heightAt(CC.clamp(wx, 0, CC.N), CC.clamp(wz, 0, CC.N)) + 1.2, z: wz, t: 0 });
  };

  /* ---------- bubbles ---------- */
  const bubbles = new Map();
  fx.bubble = (key, emoji, getPos, secs) => {
    let b = bubbles.get(key);
    if (!b) { if (bubbles.size > 80) return; b = { el: document.createElement('div'), d: 0 }; b.el.className = 'fx-b'; bubbles.set(key, b); }
    if (b.emoji !== emoji) { b.el.textContent = emoji; b.emoji = emoji; }
    b.getPos = getPos; b.left = secs === undefined ? 4 : secs;
  };
  fx.unbubble = key => { const b = bubbles.get(key); if (b) { b.el.remove(); bubbles.delete(key); } };
  fx.unbubblePrefix = p => { for (const k of [...bubbles.keys()]) if (k.startsWith(p)) fx.unbubble(k); };

  /* ---------- banner + confetti ---------- */
  const banner = document.createElement('div'); banner.id = 'fxBanner'; banner.innerHTML = '<b></b><span></span>'; document.body.appendChild(banner);
  const queue = []; let showing = false;
  function next() {
    const n = queue.shift(); if (!n) { showing = false; return; }
    showing = true;
    banner.className = n.kind || 'good'; banner.firstChild.textContent = n.title; banner.lastChild.textContent = n.sub || '';
    requestAnimationFrame(() => banner.classList.add('on'));
    if (n.kind !== 'bad') { confetti(n.kind === 'gold' ? 40 : 22); CC.sfx(n.kind === 'gold' ? 'fanfare' : 'cheer'); } else CC.sfx('alarm');
    setTimeout(() => banner.classList.remove('on'), 3200); setTimeout(next, 3900);
  }
  fx.banner = (title, sub, kind) => { if (queue.length > 3) return; queue.push({ title, sub, kind }); if (!showing) next(); };
  const COLORS = ['#f4c430', '#e8481c', '#3f8f2f', '#3d8fd0', '#d45ab0', '#ffffff'];
  function confetti(n) {
    for (let i = 0; i < n; i++) {
      const c = document.createElement('div'); c.className = 'fx-c';
      c.style.left = Math.random() * 100 + 'vw'; c.style.background = COLORS[i % COLORS.length];
      c.style.animationDuration = 1.6 + Math.random() * 1.6 + 's'; c.style.animationDelay = Math.random() * .5 + 's';
      document.body.appendChild(c); setTimeout(() => c.remove(), 4200);
    }
  }

  /* ---------- per-frame ---------- */
  let sortT = 0;
  CC.systems.push({
    name: 'fx',
    frame(dt) {
      for (let i = floats.length - 1; i >= 0; i--) {
        const f = floats[i]; f.t += dt;
        if (f.t > 1.3) { f.el.remove(); pool.push(f.el); floats.splice(i, 1); continue; }
        if (project(f.x, f.y + f.t * 1.4, f.z, scr)) { f.el.style.transform = `translate(${scr.x | 0}px,${scr.y | 0}px) translate(-50%,-50%)`; f.el.style.opacity = f.t > .8 ? String(1 - (f.t - .8) / .5) : '1'; }
        else f.el.style.opacity = '0';
      }
      if (!bubbles.size) return;
      // only the 24 bubbles nearest the camera target are shown
      if ((sortT -= dt) <= 0) {
        sortT = .4; const arr = [];
        for (const [k, b] of bubbles) { let p; try { p = b.getPos(); } catch (e) { p = null; } if (!p) { fx.unbubble(k); continue; } b.d = (p.x - CC.cam.tx) ** 2 + (p.z - CC.cam.tz) ** 2; arr.push(b); }
        arr.sort((a, b) => a.d - b.d); arr.forEach((b, i) => { b.show = i < 24 && CC.cam.dist < 60; });
      }
      const paused = CC.state.paused;
      for (const [k, b] of bubbles) {
        if (!paused && (b.left -= dt) <= 0) { fx.unbubble(k); continue; }
        let p = null; if (b.show) { try { p = b.getPos(); } catch (e) {} }
        if (p && project(p.x, p.y, p.z, scr)) { if (!b.el.parentNode) layer.appendChild(b.el); b.el.style.transform = `translate(${scr.x | 0}px,${scr.y | 0}px)`; }
        else if (b.el.parentNode) b.el.remove();
      }
    },
    unload() { for (const f of floats) f.el.remove(); floats.length = 0; for (const k of [...bubbles.keys()]) fx.unbubble(k); queue.length = 0; },
  });
})();
