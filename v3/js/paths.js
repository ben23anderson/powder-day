// Walking paths. The player draws every one, and they are the map guests walk by. Away from them guests trudge
// through the snow, and enough feet leave a worn line that shows where a path is wanted.
import { heightAt, curve, clamp, lerp } from './terrain.js';
import { state } from './resort.js';
import { BUILDINGS, specOf, PLAZA } from './data.js';
import { atBase, inBase } from './site.js';
import { along } from './fences.js';

const CELL = 4, SNOW = 1.9;         // how much longer a metre of loose snow feels than a metre of path
const gap = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
const turned = (b, ox, oz) => ({ x: b.x + ox * Math.cos(b.rot) + oz * Math.sin(b.rot), z: b.z - ox * Math.sin(b.rot) + oz * Math.cos(b.rot) });

// ------------------------------------------------------------ doors
// Where guests stand to go in, outside the walls. A lot's door is the side facing the plaza.
export function doorOf(b) {
  if (b.type === 'parking') { const [n, s] = [-44, 44].map((o) => turned(b, 0, o)); return gap(n.x, n.z, PLAZA.x, PLAZA.z) < gap(s.x, s.z, PLAZA.x, PLAZA.z) ? n : s; }
  return turned(b, 0, b.type === 'rack' ? 6 : BUILDINGS[b.type].r * 0.7 + 6);
}
// Something for a drawn path to meet: a door close by, or the middle of another path.
export function pathSnap(p, but) {
  const door = state.buildings.filter(walkedTo).map((b) => ({ ...doorOf(b), id: b.id })).filter((d) => gap(d.x, d.z, p.x, p.z) < 14).sort((a, b) => gap(a.x, a.z, p.x, p.z) - gap(b.x, b.z, p.x, p.z))[0];
  if (door) return door;
  let best = p, far = 8;
  for (const q of state.paths) if (q.kept !== but || !but) for (const [x, z] of q.line) if (gap(x, z, p.x, p.z) < far) { far = gap(x, z, p.x, p.z); best = { x, z }; }
  return best;
}
/** @private Nobody needs a path to crews, decorations or event gear. */
const walkedTo = (b) => !BUILDINGS[b.type].reach && !BUILDINGS[b.type].bare;
export const doors = () => state.buildings.filter(walkedTo).map(doorOf);
// Why a path can't go here, or an empty string.
export function pathProblem(pts) {
  const line = curve(pts);
  if (line.slice(1).reduce((n, p, i) => n + gap(...p, ...line[i]), 0) < 8) return 'Too short for a path.';
  return state.buildings.some((b) => !BUILDINGS[b.type].bare && line.some((p) => gap(b.x, b.z, ...p) < BUILDINGS[b.type].r * (b.type === 'parking' ? 0.55 : 0.6))) ? 'A path can’t run through a building.' : '';
}
// The back of a lift's line.
export const lineEnd = (l) => ({ x: l.x0 - l.dx * 58, z: l.z0 - l.dz * 58 });

// ------------------------------------------------------------ one walkable area
let zones = [], signature = '';

/** @private A grid over one area: the base, or the ground around a mountaintop lodge. */
function makeZone(hub, doors, more) {
  const all = [hub, ...doors], xs = [...all, ...more].map((p) => p.x), zs = [...all, ...more].map((p) => p.z), x0 = Math.min(...xs) - 40, z0 = Math.min(...zs) - 40;
  const W = Math.ceil((Math.max(...xs) + 40 - x0) / CELL), H = Math.ceil((Math.max(...zs) + 40 - z0) / CELL), n = W * H;
  const q = { x0, z0, W, H, n, hub, doors, fields: new Map(), h: new Float32Array(n), snow: new Float32Array(n), net: new Uint8Array(n), firm: new Uint8Array(n) };
  q.cell = (x, z) => clamp(((z - z0) / CELL) | 0, 1, H - 2) * W + clamp(((x - x0) / CELL) | 0, 1, W - 2);
  q.at = (k) => [x0 + (k % W + 0.5) * CELL, z0 + ((k / W | 0) + 0.5) * CELL];
  q.has = (x, z) => x > x0 && z > z0 && x < x0 + W * CELL && z < z0 + H * CELL;
  const round = (x, z, r, c, firm = 1) => { for (let dz = -r; dz <= r; dz += 3) for (let dx = -r; dx <= r; dx += 3) if (dx * dx + dz * dz <= r * r && q.has(x + dx, z + dz)) { const k = q.cell(x + dx, z + dz); q.snow[k] = Math.max(q.snow[k], c); q.firm[k] |= firm; } };
  for (let k = 0; k < n; k++) { const [x, z] = q.at(k); q.h[k] = heightAt(x, z); q.snow[k] = 1; }
  for (const t of state.trails) for (const p of t.line) round(p[0], p[1], t.width / 2, 2.4);
  for (const r of state.roads || []) { const l = r.line; for (let i = 1; i < l.length; i++) for (let s = 0; s <= 1; s += 0.1) round(lerp(l[i - 1][0], l[i][0], s), lerp(l[i - 1][1], l[i][1], s), r.width / 2, 2); }
  for (const f of state.fences) for (const [x, z] of along(f.pts, 3)) round(x, z, 2, 14, 0);       // people go round a fence if they can
  for (const l of state.lifts) for (let d = 4; d < 54; d += 4) round(l.x0 - l.dx * d, l.z0 - l.dz * d, 9, 5);
  const wall = 1e4;
  for (const b of state.buildings) {
    if (b.type !== 'parking') round(b.x, b.z, b.type === 'rack' ? 3 : BUILDINGS[b.type].r * 0.66, wall, 0);
    else for (let ox = -51; ox <= 51; ox += 3) for (let oz = -45; oz <= 45; oz += 3) { const p = turned(b, ox, oz); if (q.has(p.x, p.z)) { const k = q.cell(p.x, p.z); q.snow[k] = Math.max(q.snow[k], 1.2); q.firm[k] = 1; } }     // people walk between the cars
  }
  round(...atBase(0, 20), 11, wall);
  for (const p of all) { p.k = q.cell(p.x, p.z); q.snow[p.k] = Math.min(q.snow[p.k], 1); }
  return q;
}

const heapC = new Float64Array(400000), heapK = new Int32Array(400000);
// Cheapest way outward from some cells. `price(k)` is the cost of a metre in cell k. Going up or down a slope costs more than going across it.
/** @private */
function spread(q, from, price, stop) {
  const { W, n, h } = q, best = new Float32Array(n).fill(Infinity), back = new Int32Array(n).fill(-1), done = new Uint8Array(n);
  const steps = [[1, 1], [-1, 1], [W, 1], [-W, 1], [W + 1, 1.414], [W - 1, 1.414], [-W + 1, 1.414], [-W - 1, 1.414]];
  let size = 0;
  const push = (k, c) => { let i = size++; while (i) { const p = (i - 1) >> 1; if (heapC[p] <= c) break; heapC[i] = heapC[p]; heapK[i] = heapK[p]; i = p; } heapC[i] = c; heapK[i] = k; };
  const pop = () => {
    const k = heapK[0], c = heapC[--size], e = heapK[size];
    let i = 0;
    for (;;) { let m = 2 * i + 1; if (m >= size) break; if (m + 1 < size && heapC[m + 1] < heapC[m]) m++; if (heapC[m] >= c) break; heapC[i] = heapC[m]; heapK[i] = heapK[m]; i = m; }
    heapC[i] = c; heapK[i] = e;
    return k;
  };
  for (const k of from) { best[k] = 0; push(k, 0); }
  while (size) {
    const k = pop();
    if (done[k]) continue;
    done[k] = 1;
    if (stop && stop(k)) return { best, back, end: k };
    const x = k % W;
    if (x === 0 || x === W - 1 || k < W || k >= n - W) continue;
    for (const [o, l] of steps) {
      const m = k + o, s = (h[m] - h[k]) / (l * CELL), c = best[k] + l * CELL * (1 + 60 * s * s) * price(m);
      if (c < best[m]) { best[m] = c; back[m] = k; push(m, c); }
    }
  }
  return { best, back, end: -1 };
}
/** @private Every cell a drawn line passes through. */
function cellsOn(q, line) {
  const out = [];
  for (let i = 1; i < line.length; i++) { const l = gap(...line[i - 1], ...line[i]), m = Math.max(1, Math.ceil(l / 2)); for (let s = 0; s <= m; s++) { const x = lerp(line[i - 1][0], line[i][0], s / m), z = lerp(line[i - 1][1], line[i][1], s / m); if (q.has(x, z)) { const k = q.cell(x, z); if (out[out.length - 1] !== k) out.push(k); } } }
  return out;
}

// Lay every path. Skipped when nothing near a path has changed.
export function layPaths() {
  let last = Math.max(0, ...state.buildings.map((b) => b.id || 0));
  for (const b of state.buildings) b.id ||= ++last;
  const now = JSON.stringify([PLAZA, state.land, state.areas.map((a) => a.pts), state.kept, state.buildings.map((b) => [b.id, b.type, b.x, b.z, b.rot]), state.lifts.map((l) => [l.x0, l.z0, l.x1, l.z1, l.mid]), state.trails.map((t) => [t.width, t.pts]), state.fences]);
  if (now === signature && state.paths.laid) return;
  signature = now;
  // A path follows its doors when they move, and lets go of one that is taken down.
  for (const e of state.kept) e.ends = e.ends.map((id) => (state.buildings.some((b) => b.id === id) ? id : null));
  for (const e of state.kept) e.ends.forEach((id, i) => { if (id != null) { const d = doorOf(state.buildings.find((b) => b.id === id)); e.pts[i ? e.pts.length - 1 : 0] = [d.x, d.z]; } });
  const hub = atBase(0, 4);
  const groups = state.site ? [{ hub: { x: hub[0], z: hub[1] }, doors: state.lifts.filter((l) => inBase(l.x0, l.z0)).map(lineEnd) }] : [];
  for (const b of state.buildings) {
    if (!walkedTo(b)) continue;
    const d = { ...doorOf(b), b };
    if (groups[0] && !groups[0].l && inBase(b.x, b.z)) { groups[0].doors.push(d); continue; }
    const tops = state.lifts.flatMap((l) => [l.top, l.m]).filter(Boolean).map((l) => ({ l, x: l.x + l.dx * 8, z: l.z + l.dz * 8 })).sort((p, r) => gap(p.x, p.z, b.x, b.z) - gap(r.x, r.z, b.x, b.z)), top = tops[0];
    if (!top || gap(top.x, top.z, b.x, b.z) > 220) continue;
    const g = groups.find((r) => r.l === top.l);
    if (g) g.doors.push(d); else groups.push({ l: top.l, hub: top, doors: [d] });
  }
  const drawn = state.kept.flatMap((e) => e.pts).filter((p) => inBase(...p)).map(([x, z]) => ({ x, z }));
  zones = groups.map((g) => makeZone(g.hub, g.doors, g.l ? [] : drawn));
  const paths = state.kept.map((e) => ({ line: curve(e.pts), pts: e.pts, ends: e.ends, width: e.width, kept: e }));
  state.paths = paths;
  state.paths.laid = true;
  // Guests walk on what is drawn, so mark it from the finished lines.
  for (const q of zones) { for (const p of paths) for (const k of cellsOn(q, p.line)) q.net[k] = 1; }
}

// ------------------------------------------------------------ guests finding their way
// The next point to head for on the way to (x, z), or null to go straight there.
export function wayTo(x, z, tx, tz) {
  const q = zones.find((r) => r.has(x, z) && r.has(tx, tz));
  if (!q || gap(x, z, tx, tz) < 9) return null;
  const goal = q.cell(tx, tz);
  let f = q.fields.get(goal);
  // One map per destination, shared by everyone going there, and only worked out when first needed.
  if (!f) q.fields.set(goal, f = spread(q, [goal], (k) => (q.net[k] ? 1 : Math.min(40, q.snow[k] * SNOW))).back);
  let k = q.cell(x, z);
  for (let i = 0; i < 3 && f[k] >= 0; i++) k = f[k];
  return k === goal ? null : q.at(k);
}

// Whether a spot is on a path or the village square, or on firm ground: runs, roads, lots and lift lines.
export function onPath(x, z) {
  const q = zones.find((r) => r.has(x, z));
  if (!q) return true;
  const k = q.cell(x, z);
  return !!(q.firm[k] || q.net[k] || q.net[k + 1] || q.net[k - 1] || q.net[k + q.W] || q.net[k - q.W]) || gap(x, z, PLAZA.x, PLAZA.z) < 40;
}
// Feet through the snow. Worn spots are kept on a 6 m grid, fade each night, and show on the ground.
const STEP = 6;
export function tread(x, z) {
  if (onPath(x, z)) return false;
  const k = `${Math.round(x / STEP)},${Math.round(z / STEP)}`;
  state.worn[k] = Math.min(200, (state.worn[k] || 0) + 1);
  return true;
}
export function fadeWorn() { for (const k in state.worn) { state.worn[k] = Math.round(state.worn[k] * 0.5); if (state.worn[k] < 4 || onPath(...k.split(',').map((n) => n * STEP))) delete state.worn[k]; } }
export const wornSpots = () => Object.entries(state.worn).filter(([, n]) => n > 12).map(([k, n]) => [...k.split(',').map((v) => v * STEP), Math.min(1, n / 70)]);
// Where guests most want a path, or null.
export function wantedPath() { const w = wornSpots().sort((a, b) => b[2] - a[2]); return w.length > 5 ? { x: w[0][0], z: w[0][1] } : null; }

// ------------------------------------------------------------ ski racks
export const racks = () => state.buildings.filter((b) => b.rack).map((b) => b.rack);
// Each figure is four guests, so a rack for 36 pairs of skis holds nine figures.
export function setRacks() {
  for (const b of state.buildings) {
    const slots = specOf(b).rack;
    if (!slots) continue;
    const p = b.type === 'rack' ? b : turned(b, 10, BUILDINGS[b.type].r * 0.7 + 2);
    b.rack = Object.assign(b.rack || { used: 0, held: 0 }, { b, x: p.x, z: p.z, y: heightAt(p.x, p.z), rot: b.rot, slots, open: b.type === 'rack' });
  }
}
// The rack that makes the shortest trip to a door and back, or undefined when they're all full.
export function findRack(x, z, b) {
  const d = doorOf(b), trip = (r) => gap(x, z, r.x, r.z) + 2.6 * gap(r.x, r.z, d.x, d.z);
  return racks().filter((r) => r.used < r.slots / 4 && (r.b === b || (r.open && gap(r.x, r.z, d.x, d.z) < 200))).sort((p, q) => trip(p) - trip(q))[0];
}
