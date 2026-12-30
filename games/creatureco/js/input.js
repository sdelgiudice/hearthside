'use strict';
/* ============ Input: touch, mouse, keyboard ============
   Touch:  one finger pans the map (or uses the current tool); two fingers pan, pinch-zoom and twist-rotate.
   Mouse:  left click/drag uses the tool (or pans with no tool); right-drag orbits; middle-drag pans; wheel zooms.
   Keys:   WASD/arrows pan, Q/E rotate, R/F tilt, +/- zoom, [ ] brush size, B build, M manage, T rotate building,
           Space speed, Esc drops the tool / closes the panel / pauses.
   A quick tap with no tool selected inspects what's under it (CC.world.tap). */
(function () {
  const cv = CC.$('cv'), C = CC.cam, tools = CC.tools;
  const ptrs = new Map();          // pointerId → { x, y, sx, sy, type, button }
  let mode = null;                 // 'tool' | 'pan' | 'orbit' | 'gesture' | 'wait' (touch: deciding pan vs gesture) | 'done'
  let gest = null, waitTimer = null, moved = 0;
  const keys = {};
  const active = () => CC.state.playing && !CC.state.paused && !CC.ui.modalOpen();

  function startTool(p) { mode = 'tool'; tools.down(CC.terrain.pick(p.x, p.y)); }
  function gestureInfo() {
    const [a, b] = [...ptrs.values()];
    return { mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1, ang: Math.atan2(b.y - a.y, b.x - a.x) };
  }

  cv.addEventListener('pointerdown', e => {
    if (!active()) return;
    e.preventDefault();
    try { cv.setPointerCapture(e.pointerId); } catch (_) {}
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, type: e.pointerType, t0: performance.now() });
    moved = 0;
    if (ptrs.size === 2) {                          // second finger: camera gesture, cancel anything else
      clearTimeout(waitTimer); if (mode === 'tool') tools.end();
      mode = 'gesture'; gest = gestureInfo(); return;
    }
    if (ptrs.size > 2) return;
    if (e.pointerType === 'mouse') {
      if (e.button === 2) mode = 'orbit';
      else if (e.button === 1) mode = 'pan';
      else if (tools.cur) startTool(ptrs.get(e.pointerId));
      else mode = 'pan';
    } else if (tools.cur) {                         // touch with a tool: wait a moment in case a 2nd finger lands
      mode = 'wait'; const p = ptrs.get(e.pointerId);
      waitTimer = setTimeout(() => { if (mode === 'wait') startTool(p); }, 110);
    } else mode = 'pan';
  });

  cv.addEventListener('pointermove', e => {
    const p = ptrs.get(e.pointerId);
    if (!p) {                                       // mouse hover: show the brush outline
      if (e.pointerType === 'mouse' && active() && tools.cur) tools.hover(CC.terrain.pick(e.clientX, e.clientY));
      return;
    }
    if (e.pointerType === 'mouse' && e.buttons === 0) { release(e); return; }   // missed a mouseup (see LESSONS)
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    moved += Math.abs(dx) + Math.abs(dy);
    if (mode === 'wait' && Math.hypot(p.x - p.sx, p.y - p.sy) > 8) { clearTimeout(waitTimer); startTool(p); }
    if (mode === 'tool') tools.move(CC.terrain.pick(p.x, p.y));
    else if (mode === 'pan') C.pan(dx, dy);
    else if (mode === 'orbit') C.rotate(-dx * .008, dy * .006);
    else if (mode === 'gesture' && ptrs.size === 2) {
      const g = gestureInfo();
      C.pan(g.mx - gest.mx, g.my - gest.my);
      C.zoom(gest.d / g.d);
      let da = g.ang - gest.ang; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
      C.rotate(-da); C.snapAll();
      gest = g;
    }
  });

  function release(e) {
    const p = ptrs.get(e.pointerId); if (!p) return;
    ptrs.delete(e.pointerId);
    if (mode === 'wait') { clearTimeout(waitTimer); startTool({ x: e.clientX, y: e.clientY }); }   // quick tap with a tool = one action
    if (mode === 'tool') tools.end(CC.terrain.pick(e.clientX, e.clientY));
    // a quick tap with no tool inspects whatever is there
    if (mode === 'pan' && ptrs.size === 0 && moved < 10 && performance.now() - p.t0 < 450 && active()) CC.world.tap(e.clientX, e.clientY);
    if (ptrs.size === 0) mode = null;
    else if (mode === 'gesture') mode = 'done';      // lift both fingers before the next action
  }
  addEventListener('pointerup', release);
  addEventListener('pointercancel', e => { if (mode === 'wait') { clearTimeout(waitTimer); mode = null; } release(e); });
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !ptrs.size) tools.hover(null); });

  cv.addEventListener('wheel', e => {
    if (!active()) return; e.preventDefault();
    C.zoom(Math.exp(CC.clamp(e.deltaY, -120, 120) * .0016));
  }, { passive: false });
  // Safari trackpad pinch
  cv.addEventListener('gesturestart', e => e.preventDefault());

  addEventListener('keydown', e => {
    if (e.target && e.target.tagName === 'INPUT') return;
    keys[e.code] = true;
    if (e.code === 'Escape') { if (CC.ui.trayOpen()) CC.ui.closeTray(); else if (tools.cur) tools.set(null); else if (CC.ui.panelOpen()) CC.ui.closePanel(); else CC.ui.togglePause(); return; }
    if (!active()) return;
    if (e.code === 'BracketLeft') tools.setSize(Math.max(1, tools.size - 1));
    if (e.code === 'BracketRight') tools.setSize(Math.min(3, tools.size + 1));
    if (e.code === 'KeyB') CC.ui.toggleTray();
    if (e.code === 'Space') { CC.ui.cycleSpeed(); e.preventDefault(); }
    if (e.code === 'KeyM') CC.ui.openManage();
    if (e.code === 'KeyZ' && (e.metaKey || e.ctrlKey)) { CC.undo.pop(); e.preventDefault(); }
    if (e.code === 'KeyT' && CC.tools.rotatable(tools.cur)) tools.rotate();
  });
  addEventListener('keyup', e => { keys[e.code] = false; });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

  CC.input = {
    tick(dt) {
      if (!active()) return;
      const k = c => keys[c] ? 1 : 0, f = dt * 60;
      const r = k('KeyD') + k('ArrowRight') - k('KeyA') - k('ArrowLeft'), fw = k('KeyW') + k('ArrowUp') - k('KeyS') - k('ArrowDown');
      if (r || fw) C.move(r * f, fw * f);
      const rot = k('KeyE') - k('KeyQ'); if (rot) C.rotate(rot * dt * 1.8);
      const tilt = k('KeyR') - k('KeyF'); if (tilt) C.rotate(0, tilt * dt * 1.2);
      const z = k('Minus') + k('NumpadSubtract') - k('Equal') - k('NumpadAdd'); if (z) C.zoom(Math.exp(z * dt * 1.5));
    },
    reset() { ptrs.clear(); mode = null; clearTimeout(waitTimer); },
  };
})();
