// Level of detail. Everything has a simple shape for the long view, and a detailed one that is made the first time you come close.
import { view } from './scene.js';
import { PHONE } from './kit.js';

export const FINE = 1.7;             // how much larger than life the detailed models are drawn, to match the people
const things = [];                   // { simple: [meshes], make, group, spots: [Vector3 like], reach, fine }
export function clearDetail() { things.length = 0; }
export function addDetail(q) { things.push(q); }

// Swap shapes as the camera moves. New ones are made one at a time, closest first, so nothing stutters.
export function stepDetail() {
  const c = view.camera.position, far = (p) => Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z);
  let next = null, close = Infinity;
  for (const q of things) {
    const d = Math.min(...q.spots.map(far)), on = d < q.reach * (PHONE ? 0.6 : 1);
    if (on && q.fine === undefined && d < close) { next = q; close = d; }
    const show = on && !!q.fine;
    if (q.shown === show) continue;
    q.shown = show;
    if (q.fine) for (const m of q.fine) m.visible = show;
    for (const m of q.simple) m.visible = !show;
  }
  if (!next) return;
  const made = next.make();
  next.fine = made ? [].concat(made) : null;
  for (const m of next.fine || []) { m.visible = false; next.group.add(m); }
}
