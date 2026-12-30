'use strict';
/* ============ Camera ============
   Orbits a target point on the ground. Free rotation, zoom, and a tilt range that always
   keeps the tycoon "looking down at the park" feel. */
(function () {
  const { N } = CC;
  const FOV = 38, PITCH_MIN = .42, PITCH_MAX = 1.3, DIST_MIN = 7, DIST_MAX = 95;
  CC.camera = new THREE.PerspectiveCamera(FOV, 1, .3, 420);

  const C = CC.cam = { tx: N / 2, tz: N - 14, ty: 1, yaw: .55, pitch: .8, dist: 40 };
  const goal = { tx: C.tx, tz: C.tz, yaw: C.yaw, pitch: C.pitch, dist: C.dist };   // smoothed toward

  const clampGoal = () => {
    goal.tx = CC.clamp(goal.tx, -4, N + 4); goal.tz = CC.clamp(goal.tz, -4, N + 4);
    goal.pitch = CC.clamp(goal.pitch, PITCH_MIN, PITCH_MAX); goal.dist = CC.clamp(goal.dist, DIST_MIN, DIST_MAX);
  };
  /* World units per screen pixel at the target. */
  const unitsPerPx = () => 2 * C.dist * Math.tan(CC.camera.fov * Math.PI / 360) / innerHeight;

  /* Drag the ground: dx, dy are screen pixels the finger moved. */
  let followFn = null;
  C.follow = fn => { followFn = fn || null; };
  C.pan = (dx, dy) => {
    followFn = null;
    const k = unitsPerPx(), s = Math.sin(goal.yaw), c = Math.cos(goal.yaw), fwd = 1 / Math.max(.5, Math.sin(C.pitch));
    goal.tx += -c * dx * k + -s * dy * k * fwd;
    goal.tz += s * dx * k + -c * dy * k * fwd;
    clampGoal(); snap();
  };
  /* Keyboard pan in world units relative to the view. */
  C.move = (right, forward) => {
    followFn = null;
    const s = Math.sin(goal.yaw), c = Math.cos(goal.yaw), k = C.dist * .03;
    goal.tx += (c * right - s * forward) * k; goal.tz += (-s * right - c * forward) * k; clampGoal();
  };
  C.rotate = (dyaw, dpitch = 0) => { goal.yaw += dyaw; goal.pitch += dpitch; clampGoal(); };
  C.zoom = f => { goal.dist *= f; clampGoal(); };
  C.set = v => { if (v.tx !== undefined) followFn = null; Object.assign(goal, v); Object.assign(C, v); clampGoal(); };
  C.save = () => ({ tx: +goal.tx.toFixed(2), tz: +goal.tz.toFixed(2), yaw: +goal.yaw.toFixed(3), pitch: +goal.pitch.toFixed(3), dist: +goal.dist.toFixed(1) });

  /* Direct-manipulation moves (drags) apply right away so the ground sticks to the finger. */
  function snap() { C.tx = goal.tx; C.tz = goal.tz; }
  C.snapAll = () => { C.yaw = goal.yaw; C.pitch = goal.pitch; C.dist = goal.dist; };

  C.update = dt => {
    if (followFn) { let p = null; try { p = followFn(); } catch (e) {} if (p) { goal.tx = p.x; goal.tz = p.z; clampGoal(); } else followFn = null; }
    const k = 1 - Math.exp(-dt * 12);
    C.tx += (goal.tx - C.tx) * k; C.tz += (goal.tz - C.tz) * k;
    C.yaw += (goal.yaw - C.yaw) * k; C.pitch += (goal.pitch - C.pitch) * k; C.dist += (goal.dist - C.dist) * k;
    C.ty += (CC.terrain.heightAt(CC.clamp(C.tx, 0, N), CC.clamp(C.tz, 0, N)) - C.ty) * (1 - Math.exp(-dt * 5));
    const cp = Math.cos(C.pitch), cam = CC.camera;
    cam.position.set(C.tx + Math.sin(C.yaw) * cp * C.dist, C.ty + Math.sin(C.pitch) * C.dist, C.tz + Math.cos(C.yaw) * cp * C.dist);
    cam.lookAt(C.tx, C.ty, C.tz);
  };
  C.resize = () => {   // upright phones get a taller field of view so the park isn't cropped to a sliver
    const a = innerWidth / innerHeight; CC.camera.aspect = a; CC.camera.fov = a < 1 ? CC.clamp(FOV / a * .62, FOV, 62) : FOV;
    CC.camera.updateProjectionMatrix();
  };
})();
