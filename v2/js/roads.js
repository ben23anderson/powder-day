// Roads: the way in from the edge of the map, and a link from it to every parking lot.
import { HALF, SIZE, EAST, heightAt, curve, clamp, lerp } from './terrain.js';
import { state } from './resort.js';
import { BUILDINGS, PLAZA, ROAD } from './data.js';

const LANE = 10, H = SIZE / LANE;     // road planning grid: metres per square, and rows
let W = H;                            // squares across, which grow with the map
const near = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
const spot = (i) => [(i % W + 0.5) * LANE - HALF, ((i / W | 0) + 0.5) * LANE - HALF];
const cell = (x, z) => clamp((z + HALF) / LANE | 0, 0, H - 1) * W + clamp((x + HALF) / LANE | 0, 0, W - 1);
const heights = () => Float32Array.from({ length: W * H }, (_, i) => heightAt(...spot(i)));

/** @private The easiest way from any cell of `network` to one of the `gates`: its bends, starting at the gate, or null. */
function findRoad(cost, tall, network, gates) {
  const climb = (a, b, l) => { const s = (tall[b] - tall[a]) / l; return 1 + 70 * s * s; };   // going up a slope costs more than going across it
  const best = new Float64Array(W * H).fill(Infinity), back = new Int32Array(W * H).fill(-1), heap = [];
  const push = (k, c) => { let i = heap.push([c, k]) - 1; while (i && heap[(i - 1) >> 1][0] > heap[i][0]) { const p = (i - 1) >> 1; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], end = heap.pop(); if (heap.length) { heap[0] = end; for (let i = 0; ;) { let m = i; for (const c of [2 * i + 1, 2 * i + 2]) if (c < heap.length && heap[c][0] < heap[m][0]) m = c; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  for (const k of network) { best[k] = 0; push(k, 0); }
  let end = -1;
  while (heap.length && end < 0) {
    const [c, k] = pop();
    if (gates.includes(k)) end = k;
    if (c > best[k]) continue;
    const x = k % W, z = k / W | 0;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      if (x + dx < 0 || z + dz < 0 || x + dx >= W || z + dz >= H) continue;
      const n = (z + dz) * W + x + dx, l = dx && dz ? 1.414 : 1, to = c + cost[n] * l * climb(k, n, l * LANE);
      if (to < best[n]) { best[n] = to; back[n] = k; push(n, to); }
    }
  }
  if (end < 0) return null;
  const path = [];
  for (let k = end; k >= 0; k = back[k]) path.push(k);
  const bends = [];
  // Pull the route tight: from each bend, head straight for the farthest point with a clear run to it.
  for (let i = 0; i < path.length;) {
    bends.push(spot(path[i]));
    let next = i + 1;
    for (let j = i + 2; j < path.length; j++) {
      const [ax, az] = spot(path[i]), [cx, cz] = spot(path[j]), n = Math.ceil(near(ax, az, cx, cz) / 4);
      let sum = 0, clear = true;
      for (let q = 1, was = path[i]; q <= n && clear; q++) { const k = cell(lerp(ax, cx, q / n), lerp(az, cz, q / n)); clear = cost[k] < 8; if (k !== was) sum += cost[k] * near(...spot(was), ...spot(k)) / LANE * climb(was, k, near(...spot(was), ...spot(k))); was = k; }
      if (clear && sum <= Math.abs(best[path[i]] - best[path[j]]) * 1.12) next = j;
    }
    i = next;
  }
  return { bends, end };
}

// The way in for a village: from the south edge of the map to the lot, keeping off the square.
export function wayIn(lot) {
  W = (EAST + HALF) / LANE;
  const cost = new Float32Array(W * H).fill(1);
  for (let q = -80; q <= 80; q += 5) for (let p = -80; p <= 80; p += 5) if (p * p + q * q <= 6400) cost[cell(PLAZA.x + p, PLAZA.z + q)] = Infinity;
  const south = Array.from({ length: W - 20 }, (_, i) => (H - 1) * W + 10 + i), { bends } = findRoad(cost, heights(), south, [cell(lot.x + 62 * Math.sin(lot.rot), lot.z + 62 * Math.cos(lot.rot))]);
  return bends.map((p) => p.map(Math.round)).reverse();
}

// Join each lot to the road by the easiest way round. Lots share a road wherever they can,
// and roads never cross a building, a lot or the village square.
export function layRoads(lots, chalets) {
  W = (EAST + HALF) / LANE;
  const cost = new Float32Array(W * H).fill(1), tall = heights();
  const round = (x, z, r, c) => { for (let q = -r; q <= r; q += 5) for (let p = -r; p <= r; p += 5) if (p * p + q * q <= r * r) { const k = cell(x + p, z + q); cost[k] = Math.max(cost[k], c); } };
  for (const t of state.trails) for (const p of t.line) round(p[0], p[1], t.width / 2 + 4, 12);
  for (const b of state.buildings) if (b.type !== 'parking') round(b.x, b.z, BUILDINGS[b.type].r + 4, Infinity);
  for (const c of chalets) round(c[0], c[1], 14, Infinity);
  round(PLAZA.x, PLAZA.z, 70, Infinity);
  const from = (b, ox, oz) => [b.x + ox * Math.cos(b.rot) + oz * Math.sin(b.rot), b.z - ox * Math.sin(b.rot) + oz * Math.cos(b.rot)];
  for (const b of lots) for (let ox = -54; ox <= 54; ox += 5) for (let oz = -38; oz <= 38; oz += 5) cost[cell(...from(b, ox, oz))] = Infinity;
  for (const b of lots) for (const oz of [-46, 46]) cost[cell(...from(b, 0, oz))] = 1;       // the ways in stay open, however the lot sits on the grid
  const main = curve(state.site?.road || ROAD), network = main.map((p) => cell(...p)), roads = [{ line: main, width: 11 }];
  for (const b of lots) {
    const gates = [-46, 46].map((oz) => cell(...from(b, 0, oz))), found = findRoad(cost, tall, network, gates);
    if (!found) continue;                // walled in, so it stays a walk-in lot
    const { bends, end } = found, side = end === gates[0] ? -1 : 1;
    // Later lots may join anywhere along the road as built. Ground beside a road costs more, so
    // they join it instead of running a second road next to it.
    for (let i = 0; i < bends.length - 1; i++) for (let q = 0; q <= 1; q += 0.02) network.push(cell(lerp(bends[i][0], bends[i + 1][0], q), lerp(bends[i][1], bends[i + 1][1], q)));
    for (const k of network) { const [x, z] = spot(k); for (let q = -30; q <= 30; q += 10) for (let r = -30; r <= 30; r += 10) { const n = cell(x + q, z + r); if (cost[n] < 4) cost[n] = 4; } }
    for (const k of network) if (cost[k] < 8) cost[k] = 1;
    roads.push({ line: [from(b, 0, side * 28), ...bends], width: 9 });
  }
  return roads;
}
