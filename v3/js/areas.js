// Snow areas: ground you outline and level yourself. Every lift and run that meets an area is joined by it,
// so runs can leave from anywhere in a peak area and arrive anywhere in a base area.
import { state } from './resort.js';
import { terrain, heightAt } from './terrain.js';

export const AREAS = { peak: { name: 'Peak area', note: 'Runs can leave from anywhere in it' }, base: { name: 'Base area', note: 'Runs can arrive anywhere in it' }, learn: { name: 'Learning area', note: 'Put a carpet inside. First-timers learn here and come back' } };
export const LANES = { 3.6: { name: 'Footpath', note: 'A quiet way through' }, 6: { name: 'Lane', note: 'Room for skis and strollers' }, 9: { name: 'Main street', note: 'The heart of a village' } };
const PER = 1, EDGE = 12, STEEPEST = 20, LEAST = 400, MOST = 90000;   // dollars a square metre, how far past the edge still counts, the deepest cut in metres, and sizes in square metres

/** @private The rounded edge that runs through every corner, as a closed line. */
export function outline(pts) {
  const n = pts.length, out = [], at = (i) => pts[(i + n) % n];
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], steps = Math.max(2, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / 6));
    for (let s = 0; s < steps; s++) { const t = s / steps, f = (p) => 0.5 * (2 * b[p] + (c[p] - a[p]) * t + (2 * a[p] - 5 * b[p] + 4 * c[p] - d[p]) * t * t + (3 * b[p] - a[p] - 3 * c[p] + d[p]) * t * t * t); out.push([f(0), f(1)]); }
  }
  out.push(out[0]);
  return out;
}
export const sizeOf = (line) => Math.abs(line.slice(1).reduce((n, p, i) => n + line[i][0] * p[1] - p[0] * line[i][1], 0)) / 2;
export const areaPrice = (pts) => (pts.length > 2 ? sizeOf(outline(pts)) * PER : 0);
export function inside(line, x, z) {
  let odd = false;
  for (let i = 1; i < line.length; i++) { const [ax, az] = line[i - 1], [bx, bz] = line[i]; if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) odd = !odd; }
  return odd;
}
// How far a spot is outside an outline, or 0 within it.
export function outBy(line, x, z) {
  if (inside(line, x, z)) return 0;
  let far = 1e9;
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], dx = line[i][0] - ax, dz = line[i][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    far = Math.min(far, Math.hypot(ax + dx * t - x, az + dz * t - z));
  }
  return far;
}
/** @private */
const holds = (a, x, z) => x > a.box[0] - EDGE && x < a.box[2] + EDGE && z > a.box[1] - EDGE && z < a.box[3] + EDGE && outBy(a.line, x, z) < EDGE;
export const areaAt = (x, z) => state.areas.find((a) => a.line && holds(a, x, z));
export const learning = (x, z) => state.areas.some((a) => a.kind === 'learn' && a.line && holds(a, x, z));
// Whether one area joins two spots.
export const together = (ax, az, bx, bz) => state.areas.some((a) => a.line && holds(a, ax, az) && holds(a, bx, bz));

// The gentle slope an area is levelled to: the best fit to the ground, held to a grade people can stand on.
export function planeOf(line, map = terrain.raw) {
  const xs = line.map((p) => p[0]), zs = line.map((p) => p[1]), box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)], spots = [], step = Math.max(6, (box[2] - box[0] + box[3] - box[1]) / 50);
  for (let z = box[1]; z <= box[3]; z += step) for (let x = box[0]; x <= box[2]; x += step) if (inside(line, x, z)) spots.push([x, z, heightAt(x, z, map)]);
  if (!spots.length) spots.push([...line[0], heightAt(...line[0], map)]);
  const mean = (k) => spots.reduce((n, p) => n + p[k], 0) / spots.length, x = mean(0), z = mean(1), y = mean(2);
  let xx = 1, zz = 1, xz = 0, xy = 0, zy = 0;
  for (const p of spots) { const a = p[0] - x, b = p[1] - z, c = p[2] - y; xx += a * a; zz += b * b; xz += a * b; xy += a * c; zy += b * c; }
  const d = xx * zz - xz * xz, gx = (xy * zz - zy * xz) / d, gz = (zy * xx - xy * xz) / d, k = Math.min(1, 0.09 / (Math.hypot(gx, gz) || 1)), at = (px, pz) => y + (gx * (px - x) + gz * (pz - z)) * k;
  return { at, box, deep: Math.max(...spots.map((p) => Math.abs(p[2] - at(p[0], p[1])))) };
}
/** @private True if an edge crosses itself. */
const crossed = (p) => p.some((a, i) => p.some((c, j) => {
  const n = p.length, b = p[(i + 1) % n], d = p[(j + 1) % n], side = (q, r, s) => (r[0] - q[0]) * (s[1] - q[1]) - (r[1] - q[1]) * (s[0] - q[0]);
  return j > i + 1 && (j + 1) % n !== i && side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}));
// Why an area can't go here, or an empty string.
export function areaProblem(pts) {
  if (crossed(pts)) return 'The edge crosses itself.';
  const line = outline(pts), size = sizeOf(line);
  if (size < LEAST) return 'That’s too small. Make it wider.';
  if (size > MOST) return 'That’s too big for one area. Draw two that touch your runs and lifts.';
  return planeOf(line).deep > STEEPEST ? 'That’s too steep to level. Draw it smaller, or along the slope.' : '';
}
