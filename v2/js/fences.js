// Fences of every kind: drawn point to point, following the ground, and good for keeping crowds off an event run.
import * as T from '../vendor/three.js';
import { heightAt } from './terrain.js';
import { state } from './resort.js';
import { FENCES } from './data.js';
import { SNOW, TIMBER, DARK, STONE, STEEL, solid, part, box } from './models.js';

const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const fenceLength = (pts) => pts.slice(1).reduce((n, p, i) => n + gap(p, pts[i]), 0);
export const fencePrice = (f) => fenceLength(f.pts) * FENCES[f.type].perM;
// Spots every few metres along a fence. Corners are always kept.
export function along(pts, step = 3) {
  const out = [];
  pts.slice(1).forEach((b, i) => { const a = pts[i], n = Math.max(1, Math.round(gap(a, b) / step)); for (let k = 0; k < n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); });
  out.push(pts[pts.length - 1]);
  return out;
}
/** @private A run a spot would stand on, if any. */
const onRun = (p, but) => state.trails.find((t) => t !== but && t.line.some((q) => gap(q, p) < t.width / 2 + 1));
// Why a fence can't go here, or an empty string.
export function fenceProblem(pts) {
  if (fenceLength(pts) < 4) return 'Too short for a fence.';
  const spots = along(pts), t = spots.map((p) => onRun(p)).find(Boolean);
  if (t) return `That would block ${t.name}.`;
  return state.buildings.some((b) => spots.some((p) => Math.hypot(b.x - p[0], b.z - p[1]) < 3)) ? 'That runs through a building.' : '';
}

// Each kind draws one length between two spots: a post at the first, then whatever hangs between them.
const DRAW = {
  rope: { step: 5, tall: 2.6, post: ['#d93f12', 0.16], rows: [[2.2, 0.1, '#1467c8']] },
  rail: { step: 4.5, tall: 2.8, post: [TIMBER, 0.42], rows: [[0.9, 0.3, '#8a5730'], [1.7, 0.3, '#8a5730'], [2.4, 0.3, '#8a5730']] },
  slat: { step: 3, tall: 3.2, post: [DARK, 0.2], rows: [[2.7, 0.12, '#ff7a2a'], [0.8, 0.12, '#ff7a2a']], slats: ['#ff7a2a', 5, 2.4] },
  barrier: { step: 3, tall: 2.4, post: [STEEL, 0.14], rows: [[2.2, 0.16, '#c9d2d6'], [0.5, 0.16, '#c9d2d6']], slats: ['#c9d2d6', 6, 1.7], feet: true },
  net: { step: 5, tall: 5, post: ['#f3b51b', 0.2], rows: [[4.6, 0.16, '#d8182c'], [3.6, 0.07, '#d8182c'], [2.8, 0.07, '#d8182c'], [2, 0.07, '#d8182c'], [1.2, 0.07, '#d8182c'], [0.4, 0.16, '#d8182c']], slats: ['#d8182c', 6, 4.3] },
  wall: { step: 2.5, tall: 0, rows: [], block: true }
};
export function fenceModel(f) {
  const d = DRAW[f.type], spots = along(f.pts, d.step), g = [];
  spots.forEach((a, i) => {
    const y = heightAt(...a), b = spots[i + 1];
    if (d.tall) g.push(box(d.post[1], d.tall + 0.8, d.post[1], d.post[0], a[0], y - 0.8, a[1]));
    if (!b) return;
    const l = gap(a, b), y2 = heightAt(...b), yaw = Math.atan2(b[0] - a[0], b[1] - a[1]), tilt = -Math.atan2(y2 - y, l), long = Math.hypot(l, y2 - y), mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, my = (y + y2) / 2;
    const put = (w, h, len, color, up) => g.push(part(new T.BoxGeometry(w, h, len).rotateX(tilt), color, mx, my + up, mz, yaw));
    for (const [up, size, color] of d.rows) put(size, size, long, color, up);
    if (d.slats) for (let k = 1; k <= d.slats[1]; k++) { const t = k / (d.slats[1] + 1); g.push(box(0.07, d.slats[2], f.type === 'slat' ? 0.3 : 0.07, d.slats[0], a[0] + (b[0] - a[0]) * t, y + (y2 - y) * t + 0.5, a[1] + (b[1] - a[1]) * t, yaw)); }
    if (d.feet) g.push(box(1.6, 0.12, 0.2, STEEL, a[0], y + 0.05, a[1], yaw));
    if (d.block) { put(1.4, 2.4, long + 0.3, i % 2 ? STONE : '#7d7976', 0.8); put(1.7, 0.4, long + 0.4, SNOW, 2.1); }
  });
  const m = new T.Mesh(T.mergeGeometries(g), solid);
  m.castShadow = m.receiveShadow = true;
  return m;
}

// Metres of fence standing beside a run, of some kinds or of any.
export function fencedBy(t, kinds) {
  const near = t.width / 2 + 28;
  return state.fences.filter((f) => !kinds || kinds.includes(f.type)).reduce((n, f) => { const s = along(f.pts, 6); return n + fenceLength(f.pts) * s.filter((p) => t.line.some((q) => gap(p, q) < near)).length / s.length; }, 0);
}
// Barriers down both sides of the last stretch of a run, leaving gaps where other runs and buildings are.
export function runFences(t) {
  const out = [], last = t.line.length - 2, from = Math.max(1, last - 24);
  for (const s of [-1, 1]) {
    let pts = [];
    const end = () => { if (pts.length > 1 && fenceLength(pts) > 8) out.push({ type: 'barrier', pts }); pts = []; };
    for (let i = from; i <= last; i += 3) {
      const a = t.line[i - 1], b = t.line[i + 1], l = gap(a, b) || 1, w = t.width / 2 + 5, p = [t.line[i][0] + (b[1] - a[1]) / l * w * s, t.line[i][1] - (b[0] - a[0]) / l * w * s];
      const shut = fenceProblem([p, [p[0] + 5, p[1]]]) || state.lifts.some((q) => Math.hypot(q.x0 - p[0], q.z0 - p[1]) < 22) || state.fences.some((f) => along(f.pts, 6).some((q) => gap(p, q) < 8));
      if (shut) end(); else if (!pts.length || !fenceProblem([pts[pts.length - 1], p])) pts.push(p); else { end(); pts.push(p); }
    }
    end();
  }
  return out;
}
