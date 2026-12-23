// Walking paths. They grow outward from the plaza to every door, add a few loops where the way round
// would be too long, and are the same map guests walk by. A path the player drew or bent
// stays as it is, and the player can turn the automatic ones off.
import { heightAt, curve, clamp, lerp } from './terrain.js';
import { state } from './resort.js';
import { BUILDINGS, specOf, PLAZA } from './data.js';
import { atBase, inBase } from './site.js';
import { along } from './fences.js';

const CELL = 4, DETOUR = 1.5, SNOW = 1.7;   // a loop is added past DETOUR; keep it below SNOW, or guests cut across before a path appears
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
function makeZone(hub, doors, chalets, more) {
  const all = [hub, ...doors], xs = [...all, ...more].map((p) => p.x), zs = [...all, ...more].map((p) => p.z), x0 = Math.min(...xs) - 40, z0 = Math.min(...zs) - 40;
  const W = Math.ceil((Math.max(...xs) + 40 - x0) / CELL), H = Math.ceil((Math.max(...zs) + 40 - z0) / CELL), n = W * H;
  const q = { x0, z0, W, H, n, hub, doors, fields: new Map(), h: new Float32Array(n), snow: new Float32Array(n), old: new Uint8Array(n), shy: new Uint8Array(n), net: new Uint8Array(n), links: new Map() };
  q.cell = (x, z) => clamp(((z - z0) / CELL) | 0, 1, H - 2) * W + clamp(((x - x0) / CELL) | 0, 1, W - 2);
  q.at = (k) => [x0 + (k % W + 0.5) * CELL, z0 + ((k / W | 0) + 0.5) * CELL];
  q.has = (x, z) => x > x0 && z > z0 && x < x0 + W * CELL && z < z0 + H * CELL;
  const round = (x, z, r, c) => { for (let dz = -r; dz <= r; dz += 3) for (let dx = -r; dx <= r; dx += 3) if (dx * dx + dz * dz <= r * r && q.has(x + dx, z + dz)) { const k = q.cell(x + dx, z + dz); q.snow[k] = Math.max(q.snow[k], c); } };
  for (let k = 0; k < n; k++) { const [x, z] = q.at(k); q.h[k] = heightAt(x, z); q.snow[k] = 1; }
  for (const t of state.trails) for (const p of t.line) round(p[0], p[1], t.width / 2, 2.4);
  for (const r of state.roads || []) { const l = r.line; for (let i = 1; i < l.length; i++) for (let s = 0; s <= 1; s += 0.1) round(lerp(l[i - 1][0], l[i][0], s), lerp(l[i - 1][1], l[i][1], s), r.width / 2, 2); }
  for (const f of state.fences) for (const [x, z] of along(f.pts, 3)) round(x, z, 2, 14);       // people go round a fence if they can
  for (const l of state.lifts) for (let d = 4; d < 54; d += 4) round(l.x0 - l.dx * d, l.z0 - l.dz * d, 9, 5);
  const wall = 1e4;
  for (const b of state.buildings) {
    if (b.type !== 'parking') round(b.x, b.z, b.type === 'rack' ? 3 : BUILDINGS[b.type].r * 0.66, wall);
    else for (let ox = -46; ox <= 46; ox += 3) for (let oz = -36; oz <= 36; oz += 3) { const p = turned(b, ox, oz); if (q.has(p.x, p.z)) q.snow[q.cell(p.x, p.z)] = wall; }
  }
  for (const c of chalets) round(c[0], c[1], 9, wall);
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
/** @private */
const trail = (r, k) => { const p = []; for (; k >= 0; k = r.back[k]) p.push(k); return p; };
/** @private Every cell a drawn line passes through. */
function cellsOn(q, line) {
  const out = [];
  for (let i = 1; i < line.length; i++) { const l = gap(...line[i - 1], ...line[i]), m = Math.max(1, Math.ceil(l / 2)); for (let s = 0; s <= m; s++) { const x = lerp(line[i - 1][0], line[i][0], s / m), z = lerp(line[i - 1][1], line[i][1], s / m); if (q.has(x, z)) { const k = q.cell(x, z); if (out[out.length - 1] !== k) out.push(k); } } }
  return out;
}

// ------------------------------------------------------------ growing the network
/** @private */
function grow(q) {
  if (state.hand) return [];             // only paths the player drew
  const link = (a, b) => { for (const [x, y] of [[a, b], [b, a]]) { if (!q.links.has(x)) q.links.set(x, new Set()); q.links.get(x).add(y); } };
  const lay = (cells) => { cells.forEach((k, i) => { q.net[k] = 1; if (i) link(cells[i - 1], k); }); };
  // Ground that was path before is cheap, so paths you didn't touch stay put. Strips you cleared stay clear.
  const price = (k) => q.snow[k] * (q.net[k] ? 0.4 : q.old[k] ? 0.5 : 1) * (q.shy[k] ? 9 : 1), plain = (k) => q.snow[k] * (q.shy[k] ? 9 : 1);
  const kept = state.kept.map((e) => ({ e, line: curve(e.pts), cells: null })).filter((g) => (g.cells = cellsOn(q, g.line)).length > 1);
  const owner = new Map();
  for (const g of kept) for (const k of g.cells) owner.set(k, g);
  const join = (g) => { if (!g || g.in) return; g.in = true; g.cells.forEach((k) => { q.net[k] = 1; reached.add(k); }); g.cells.forEach((k) => { if (owner.get(k) !== g) join(owner.get(k)); }); };
  const reached = new Set([q.hub.k]), left = new Set(q.doors.filter((d) => !d.b?.nopath).map((d) => d.k));
  left.delete(q.hub.k); join(owner.get(q.hub.k));
  for (;;) {
    for (const k of reached) left.delete(k);
    const r = spread(q, reached, price, (k) => !reached.has(k) && (left.has(k) || (owner.has(k) && !owner.get(k).in)));
    if (r.end < 0 || r.best[r.end] > 9e3) break;
    const p = trail(r, r.end);
    lay(p); p.forEach((k) => reached.add(k)); join(owner.get(r.end));
  }
  // Loops: neighbouring doors get their own path when the network makes them go the long way.
  const nodes = [q.hub, ...q.doors.filter((d) => !d.b?.nopath && d.b?.type !== 'parking')];
  for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
    const a = nodes[i], b = nodes[j], mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, d = gap(a.x, a.z, b.x, b.z);
    if (d < 24 || d > 240 || nodes.some((c) => c !== a && c !== b && gap(c.x, c.z, mx, mz) < d / 2)) continue;
    const free = spread(q, [a.k], plain, (k) => k === b.k), on = spread(q, [a.k], (k) => (q.net[k] ? q.snow[k] : Infinity), (k) => k === b.k);
    if (free.end < 0 || (on.end >= 0 && on.best[b.k] < free.best[b.k] * DETOUR)) continue;
    lay(trail(spread(q, [a.k], price, (k) => k === b.k), b.k));
  }
  return pieces(q, owner);
}

/** @private Cut the network into stretches between junctions, and smooth each one. */
function pieces(q, owner) {
  const door = new Map([q.hub, ...q.doors].map((d) => [d.k, d])), out = [], seen = new Set(), use = new Map();
  const node = (k) => door.has(k) || owner.has(k) || q.links.get(k)?.size !== 2, id = (a, b) => (a < b ? a * 1e6 + b : b * 1e6 + a);
  // A path is as wide as the number of doors it serves.
  const home = spread(q, [q.hub.k], (k) => (q.net[k] ? 1 : Infinity));
  for (const d of q.doors) { const p = trail(home, d.k); for (let i = 1; i < p.length; i++) use.set(id(p[i], p[i - 1]), (use.get(id(p[i], p[i - 1])) || 0) + 1); }
  const wide = (cells) => 3.6 + Math.min(3.4, Math.max(0, ...cells.slice(1).map((k, i) => use.get(id(k, cells[i])) || 0)) * 0.6);
  const cost = (a, b) => { const [ax, az] = q.at(a), [bx, bz] = q.at(b), l = gap(ax, az, bx, bz), m = Math.max(1, Math.ceil(l / 3)); let c = 0; for (let i = 1; i <= m; i++) { const k = q.cell(lerp(ax, bx, i / m), lerp(az, bz, i / m)), j = q.cell(lerp(ax, bx, (i - 1) / m), lerp(az, bz, (i - 1) / m)), s = (q.h[k] - q.h[j]) / (l / m); c += l / m * (1 + 60 * s * s) * q.snow[k] * (q.shy[k] ? 9 : 1); } return c; };
  for (const [k, next] of q.links) if (node(k)) for (let b of next) {
    if (seen.has(id(k, b))) continue;
    const cells = [k];
    for (let a = k; ;) { seen.add(id(a, b)); cells.push(b); if (node(b)) break; const c = [...q.links.get(b)].find((m) => m !== a); a = b; b = c; }
    // Pull it tight, as long as the straighter way costs about the same.
    const sum = [0], bends = [cells[0]];
    for (let i = 1; i < cells.length; i++) sum.push(sum[i - 1] + cost(cells[i - 1], cells[i]));
    for (let i = 0; i < cells.length - 1;) { let to = i + 1; for (let j = i + 2; j < cells.length; j++) if (cost(cells[i], cells[j]) <= (sum[j] - sum[i]) * 1.04) to = j; bends.push(cells[to]); i = to; }
    const pts = bends.map((c) => (door.has(c) ? [door.get(c).x, door.get(c).z] : q.at(c))), ends = [cells[0], cells[cells.length - 1]].map((c) => door.get(c)?.b?.id ?? null);
    if (gap(...pts[0], ...pts[pts.length - 1]) > 3 || pts.length > 2) out.push({ line: curve(pts), pts, ends, width: wide(cells) });
  }
  return out;
}

// Lay every path. Skipped when nothing near a path has changed.
export function layPaths(chalets) {
  let last = Math.max(0, ...state.buildings.map((b) => b.id || 0));
  for (const b of state.buildings) b.id ||= ++last;
  const now = JSON.stringify([PLAZA, state.land, state.hand, state.areas.map((a) => a.pts), state.kept, state.gone, state.stage, state.buildings.map((b) => [b.id, b.type, b.x, b.z, b.rot, b.nopath]), state.lifts.map((l) => [l.x0, l.z0, l.x1, l.z1, l.mid]), state.trails.map((t) => [t.width, t.pts]), state.fences]);
  if (now === signature && state.paths.laid) return;
  signature = now;
  // A bent path follows its doors when they move, and goes when they do. One you drew stays, and just lets go of the door.
  for (const e of state.kept) if (e.drawn || state.hand) e.ends = e.ends.map((id) => (state.buildings.some((b) => b.id === id) ? id : null));
  state.kept = state.kept.filter((e) => e.ends.every((id) => id == null || state.buildings.some((b) => b.id === id)));
  for (const e of state.kept) e.ends.forEach((id, i) => { if (id != null) { const d = doorOf(state.buildings.find((b) => b.id === id)); e.pts[i ? e.pts.length - 1 : 0] = [d.x, d.z]; } });
  const hub = atBase(0, 4);
  const groups = !state.land || state.site ? [{ hub: { x: hub[0], z: hub[1] }, doors: state.lifts.filter((l) => inBase(l.x0, l.z0)).map(lineEnd) }] : [];
  for (const b of state.buildings) {
    if (!walkedTo(b)) continue;
    const d = { ...doorOf(b), b };
    if (inBase(b.x, b.z)) { groups[0].doors.push(d); continue; }
    const tops = state.lifts.flatMap((l) => [l.top, l.m]).filter(Boolean).map((l) => ({ l, x: l.x + l.dx * 8, z: l.z + l.dz * 8 })).sort((p, r) => gap(p.x, p.z, b.x, b.z) - gap(r.x, r.z, b.x, b.z)), top = tops[0];
    if (!top || gap(top.x, top.z, b.x, b.z) > 220) continue;
    const g = groups.find((r) => r.l === top.l);
    if (g) g.doors.push(d); else groups.push({ l: top.l, hub: top, doors: [d] });
  }
  const before = state.paths, paths = [];
  const drawn = state.kept.flatMap((e) => e.pts).filter((p) => inBase(...p)).map(([x, z]) => ({ x, z }));
  zones = groups.map((g) => {
    const q = makeZone(g.hub, g.doors, chalets, g.l ? [] : drawn);
    for (const p of before) for (const k of cellsOn(q, p.line)) q.old[k] = 1;
    for (const r of state.gone) for (let k = 0; k < q.n; k++) { const [x, z] = q.at(k), n = r.line.length; if (r.line.some((p) => gap(p[0], p[1], x, z) < 12) && gap(x, z, ...r.line[0]) > 13 && gap(x, z, ...r.line[n - 1]) > 13) q.shy[k] = 1; }
    paths.push(...grow(q));
    return q;
  });
  for (const e of state.kept) paths.push({ line: curve(e.pts), pts: e.pts, ends: e.ends, width: e.width, kept: e });
  state.paths = paths;
  state.paths.laid = true;
  // Guests walk on what is drawn, so mark it from the finished lines.
  for (const q of zones) { q.net.fill(0); for (const p of paths) for (const k of cellsOn(q, p.line)) q.net[k] = 1; }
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
