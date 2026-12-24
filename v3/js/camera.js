// Moving around the mountain: one finger or the left button pans, two fingers pan, zoom, twist and tilt, and keys do the same.
import * as T from '../vendor/three.js';
import { HALF, heightAt, clamp } from './terrain.js';
import { pickGround } from './scene.js';

const NEAR = 14, FAR = 2900, STEEP = 1.42, EDGE = () => HALF - 60;   // STEEP keeps the view from tipping flat to the horizon
const KEYS = { w: 'up', a: 'left', s: 'down', d: 'right', arrowup: 'up', arrowleft: 'left', arrowdown: 'down', arrowright: 'right', q: 'turnL', e: 'turnR', r: 'tiltUp', f: 'tiltDown', '+': 'in', '=': 'in', '-': 'out' };
const TAP = { far: 9, long: 600 };

export function cameraControls(camera, canvas) {
  const c = { target: new T.Vector3(), enabled: true, brush: false, started: null, held: new Set(), solid: () => null, feel: { pan: 1, turn: 1, zoom: 1 } };   // `feel` scales how fast the view responds. `solid` finds a building along a ray.
  const fingers = new Map(), off = new T.Vector3(), ball = new T.Spherical(), ray = new T.Raycaster(), spot = new T.Vector2(), drift = new T.Vector3();
  let grab = null, two = null, tap = null, lastMove = 0;

  /** @private Turn and tilt around the target. */
  const orbit = (turn, tilt) => { off.copy(camera.position).sub(c.target); ball.setFromVector3(off); ball.theta += turn; ball.phi = clamp(ball.phi + tilt, 0.04, STEEP); camera.position.copy(c.target).add(off.setFromSpherical(ball)); camera.lookAt(c.target); };
  /** @private A step that stays on the map. From outside, only steps back in count. */
  const within = (at, by) => clamp(at + by, Math.min(at, -EDGE()), Math.max(at, EDGE())) - at;
  /** @private Slide the camera and what it looks at together. */
  const slide = (x, z) => { const nx = within(c.target.x, x), nz = within(c.target.z, z); for (const v of [camera.position, c.target]) { v.x += nx; v.z += nz; } camera.updateMatrixWorld(); };
  const range = () => camera.position.distanceTo(c.target);
  /** @private Zoom by a factor, keeping one point on the ground where it is on screen. */
  const zoom = (k, p) => { const d = range(); k = clamp(d * k, NEAR, FAR) / d; const at = (p || c.target).clone(); for (const v of [camera.position, c.target]) v.sub(at).multiplyScalar(k).add(at); camera.updateMatrixWorld(); };
  /** @private The ground under a screen point. Far off near the skyline, a nearer stand-in keeps drags steady. */
  const under = (x, y) => { const q = seen(x, y); return q && q.distanceTo(camera.position) < range() * 2.6 ? q : null; };
  /** @private What a screen point shows: a building, or else the ground. */
  const seen = (x, y) => {
    const p = pickGround(x, y), q = p && new T.Vector3(p.x, heightAt(p.x, p.z), p.z), r = canvas.getBoundingClientRect();
    ray.setFromCamera(spot.set((x - r.left) / r.width * 2 - 1, 1 - (y - r.top) / r.height * 2), camera);
    const b = c.solid(ray);
    return b && (!q || b.distanceTo(camera.position) < q.distanceTo(camera.position)) ? b : q;
  };
  /** @private Where a screen point meets a flat plane at one height. */
  const onPlane = (x, y, high) => {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(spot.set((x - r.left) / r.width * 2 - 1, 1 - (y - r.top) / r.height * 2), camera);
    const d = ray.ray.direction, o = ray.ray.origin, t = (high - o.y) / d.y;
    return t > 0 && t < range() * 4 ? [o.x + d.x * t, o.z + d.z * t] : null;
  };
  /** @private Pan by pixels when there is no ground to hold on to. */
  const nudge = (dx, dy) => { const k = range() * 2 * Math.tan(camera.fov * Math.PI / 360) / canvas.clientHeight, a = heading(); slide(-(dx * Math.cos(a) + dy * Math.sin(a)) * k, (dx * Math.sin(a) - dy * Math.cos(a)) * k); };
  /** @private Move so the held point is under the finger again. */
  const drag = (x, y, was) => {
    const p = grab && onPlane(x, y, grab.y), x0 = c.target.x, z0 = c.target.z;
    // At normal speed the ground stays under the finger. At any other, it moves by a share of the drag.
    const from = p && c.feel.pan !== 1 ? onPlane(was[0], was[1], grab.y) : grab && [grab.x, grab.z];
    if (p && from && Math.hypot(from[0] - p[0], from[1] - p[1]) < range()) slide((from[0] - p[0]) * c.feel.pan, (from[1] - p[1]) * c.feel.pan); else nudge((x - was[0]) * c.feel.pan, (y - was[1]) * c.feel.pan);
    const now = performance.now(), dt = clamp((now - lastMove) / 1000, 0.004, 0.1);
    lastMove = now;
    drift.lerp(off.set((c.target.x - x0) / dt, 0, (c.target.z - z0) / dt), 0.4);
  };
  const heading = () => Math.atan2(camera.position.x - c.target.x, camera.position.z - c.target.z);

  /** @private */
  const pair = () => { const [a, b] = [...fingers.values()]; return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, wide: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, angle: Math.atan2(b[1] - a[1], b[0] - a[0]) }; };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.target !== canvas) return;
    const fresh = !fingers.size;
    fingers.set(e.pointerId, [e.clientX, e.clientY, e.button]);
    tap = fresh && e.button === 0 && !e.ctrlKey ? { x: e.clientX, y: e.clientY, at: performance.now(), id: e.pointerId } : null;
    drift.set(0, 0, 0);
    if (!c.enabled) return;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* the pointer has already gone */ }
    c.started?.();
    if (e.button) settle();
    if (fingers.size === 1) { grab = under(e.clientX, e.clientY); lastMove = performance.now(); }
    if (fingers.size === 2) { const p = pair(); two = { ...p, from: p, mode: '' }; }
  });
  canvas.addEventListener('pointermove', (e) => {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    const was = [f[0], f[1]];
    f[0] = e.clientX; f[1] = e.clientY;
    if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > TAP.far) tap = null;
    if (!c.enabled) return;
    if (fingers.size === 1) {
      if (e.pointerType === 'mouse' && (f[2] === 2 || f[2] === 1 || e.ctrlKey)) return orbit(-(e.clientX - was[0]) * 0.005 * c.feel.turn, -(e.clientY - was[1]) * 0.004 * c.feel.turn);
      if (!c.brush && !tap) drag(e.clientX, e.clientY, was);      // a still finger is a tap, so nothing moves yet
    } else if (fingers.size === 2 && two) {
      const p = pair(), turn = Math.atan2(Math.sin(p.angle - two.angle), Math.cos(p.angle - two.angle)), all = Math.atan2(Math.sin(p.angle - two.from.angle), Math.cos(p.angle - two.from.angle));
      const up = p.y - two.from.y, spread = Math.abs(p.wide - two.from.wide), arc = Math.abs(all) * p.wide / 2;
      if (!two.mode && Math.max(Math.abs(up), spread, arc, Math.abs(p.x - two.from.x)) > 14) two.mode = Math.abs(up) > 1.6 * Math.max(spread, arc, Math.abs(p.x - two.from.x)) ? 'tilt' : 'move';
      if (two.mode === 'tilt') orbit(0, -(p.y - two.y) * 0.0045 * c.feel.turn);
      else if (two.mode === 'move') {
        const hold = under(two.x, two.y);
        zoom((two.wide / p.wide) ** c.feel.zoom, hold);
        if (Math.abs(all) > 0.14) two.twist = true;               // a pinch always wobbles a little; only a real twist turns the view
        if (two.twist) spin(turn * c.feel.turn, hold || c.target);
        const at = hold && onPlane(p.x, p.y, hold.y);
        if (at && Math.hypot(hold.x - at[0], hold.z - at[1]) < range()) slide((hold.x - at[0]) * c.feel.pan, (hold.z - at[1]) * c.feel.pan); else nudge((p.x - two.x) * c.feel.pan, (p.y - two.y) * c.feel.pan);
      }
      if (two.mode) Object.assign(two, p);
    }
  });
  /** @private Turn the view around a point on the ground. */
  const spin = (a, p) => { const s = Math.sin(a), k = Math.cos(a); for (const v of [camera.position, c.target]) { const x = v.x - p.x, z = v.z - p.z; v.x = p.x + x * k + z * s; v.z = p.z - x * s + z * k; } camera.lookAt(c.target); camera.updateMatrixWorld(); };
  /** @private */
  const lift = (e) => {
    if (!fingers.delete(e.pointerId)) return;
    if (fingers.size === 1) { const [x, y] = [...fingers.values()][0]; grab = under(x, y); lastMove = performance.now(); drift.set(0, 0, 0); }
    if (fingers.size < 2) two = null;
    if (!fingers.size && (performance.now() - lastMove > 70 || e.type === 'pointercancel')) drift.set(0, 0, 0);
    settle();
  };
  /** @private Put the target back on what is in the middle of the view, so turning feels right on a slope. */
  const settle = () => { const r = canvas.getBoundingClientRect(), q = seen(r.left + r.width / 2, r.top + r.height / 2); if (q) { const d = q.distanceTo(camera.position); if (d > NEAR && d < FAR) c.target.copy(q); } };
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, lift);
  addEventListener('blur', () => { fingers.clear(); c.held.clear(); two = tap = null; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault(); c.started?.();
    const step = e.deltaY * (e.deltaMode === 1 ? 18 : 1) * (e.ctrlKey ? 5 : 1);
    zoom(Math.exp(clamp(step, -160, 160) * 0.0014 * c.feel.zoom), under(e.clientX, e.clientY));
  }, { passive: false });
  addEventListener('keydown', (e) => { const k = KEYS[e.key.toLowerCase()]; if (!k || e.ctrlKey || e.metaKey || e.altKey || /INPUT|SELECT/.test(e.target.tagName) || document.body.classList.contains('intro') || document.querySelector('dialog[open]')) return; if (e.key.startsWith('Arrow')) e.preventDefault(); if (!c.held.size) settle(); c.held.add(k); c.started?.(); });
  addEventListener('keyup', (e) => c.held.delete(KEYS[e.key.toLowerCase()]));

  // True if this lift of the finger or button was a clean tap: one finger, quick, and barely moved.
  c.tapped = (e) => { const ok = tap && tap.id === e.pointerId && performance.now() - tap.at < TAP.long; tap = null; return ok; };
  c.orbit = orbit; c.zoom = zoom; c.heading = heading;
  c.tilt = () => ball.setFromVector3(off.copy(camera.position).sub(c.target)).phi;
  c.update = (dt = 0.016) => {
    const h = c.held, has = (a, b) => (h.has(a) ? 1 : 0) - (h.has(b) ? 1 : 0);
    if (h.size) {
      const go = range() * 0.9 * dt * c.feel.pan, a = heading(), x = has('right', 'left'), y = has('up', 'down');
      if (x || y) {
        slide((x * Math.cos(a) - y * Math.sin(a)) * go, (-x * Math.sin(a) - y * Math.cos(a)) * go);
        const rise = (heightAt(c.target.x, c.target.z) - c.target.y) * (1 - Math.exp(-4 * dt));     // follow the ground up and down
        c.target.y += rise; camera.position.y += rise;
      }
      if (has('turnL', 'turnR') || has('tiltUp', 'tiltDown')) orbit(has('turnL', 'turnR') * -1.4 * dt * c.feel.turn, has('tiltUp', 'tiltDown') * -0.9 * dt * c.feel.turn);
      if (has('in', 'out')) zoom(Math.exp(-has('in', 'out') * 1.4 * dt * c.feel.zoom));
    }
    if (!fingers.size && drift.lengthSq() > 25) { slide(drift.x * dt, drift.z * dt); drift.multiplyScalar(Math.exp(-5 * dt)); }
    camera.lookAt(c.target);
  };
  return c;
}
