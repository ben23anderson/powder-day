// Level of detail. Everything has a simple shape for the long view, and a detailed one that is made the first time you come close.
import { view } from './scene.js';
import { PHONE } from './kit.js';

export const FINE = 1.7;             // how much larger than life the detailed models are drawn, to match the people
const BUDGET = PHONE ? 1.1e6 : 3.6e6, FAR = PHONE ? 800 : 1500;   // the most triangles of fine detail on screen at once, and how far it carries
const things = [];                   // { simple: [meshes], make, group, spots: [{ x, y, z }], big, fine }. `big` counts it as that much closer.
let share = 1, wait = 0;
export function clearDetail() { things.length = 0; }
export function addDetail(q) { things.push(q); }
// Give up some detail on a device that can't keep up. True if there was any left to give.
export function lessDetail() { if (share < 0.4) return false; share *= 0.7; return true; }

/** @private How much it costs to draw. */
const weigh = (list) => list.reduce((sum, m) => { let n = 0; m.traverse((q) => { const g = q.geometry; if (g) n += (g.index ? g.index.count : g.attributes.position.count) / 3 * (q.isInstancedMesh ? q.count : 1); }); return sum + n; }, 0);
// Swap shapes as the camera moves: the closest things get full detail until the budget is spent. New ones are made a few at a time, so nothing stutters.
export function stepDetail() {
  const c = view.camera.position, next = [];
  let left = BUDGET * share;
  for (const q of things) q.d = Math.min(...q.spots.map((p) => Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z))) - (q.big || 0);
  things.sort((a, b) => a.d - b.d);
  for (const q of things) {
    const on = q.d < (q.reach || FAR) && left > 0;
    if (on && q.fine === undefined) next.push(q);
    const show = on && !!q.fine;
    if (show) left -= q.cost;
    if (q.shown === show) continue;
    q.shown = show;
    if (q.fine) for (const m of q.fine) m.visible = show;
    for (const m of q.simple) m.visible = !show;
  }
  if (!next.length || wait-- > 0) return;
  const from = performance.now(), spent = () => performance.now() - from;
  for (const q of next) { build(q); if (spent() > 6) break; }      // shapes made before come back at once
  wait = Math.min(5, spent() / 30 | 0);
}
// Make what stands closest to a spot before the game is shown, for up to `ms`.
export function readyDetail(x, z, ms) {
  const until = performance.now() + ms, near = (q) => Math.min(...q.spots.map((p) => Math.hypot(p.x - x, p.z - z)));
  for (const q of things.filter((k) => k.fine === undefined && near(k) < 300).sort((a, b) => near(a) - near(b))) { if (performance.now() > until) return; build(q); }
}
/** @private */
function build(next) {
  const made = next.make();
  next.shown = undefined; next.fine = made ? [].concat(made) : null;
  next.cost = weigh(next.fine || []);
  for (const m of next.fine || []) { m.visible = false; next.group.add(m); }
}
