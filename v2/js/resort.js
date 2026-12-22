// The resort itself: what has been built, how it reshapes the mountain, and how lifts and runs connect.
import * as T from '../vendor/three.js';
import { terrain, HALF, SIZE, heightAt, gradeAt, gradePad, gradeTrail, curve, shade, clamp, lerp, rng } from './terrain.js';
import { view, refreshGround, paintSurface, plantForest } from './scene.js';
import { buildingModel } from './buildings.js';
import { liftModel, lampPosts, floodlights, flameModel, plazaModel, carMesh } from './models.js';
import { drawParks } from './park.js';
import { layPaths, setRacks } from './paths.js';
import { crowd } from './skiers.js';
import { newSeason, hosted } from './events.js';
import { LIFTS, BUILDINGS, PLAZA, ROAD, CHALETS, RESORTS, fullLevel } from './data.js';

export const state = { lifts: [], trails: [], buildings: [] };
const JOIN = 45;                     // metres within which a run meets a lift top or another run
const REACH = 150;                   // metres skiers will glide from a run's end to a lift
const near = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);

// The resort is saved in this browser after every change and every night. A saved day starts again from the morning.
const KEY = 'powder-day-v2', PLAIN = ['stage', 'cash', 'debt', 'reputation', 'markup', 'tramMarkup', 'dayNo', 'snowmaking', 'base', 'fresh', 'weather', 'tomorrow', 'bestGuests', 'bestProfit', 'style', 'season', 'perks', 'trophies', 'calm', 'trouble', 'lastTrouble', 'guide', 'late'];
export function save() {
  const bare = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));
  // Part of a day is kept too, so leaving at lunch or at closing loses nothing.
  const day = { hour: state.hour, arrived: state.arrived, nightGuests: state.nightGuests, today: state.today, sold: state.sold, closed: state.night, up: !!state.stageUp, here: crowd.list.length, last: state.last && { ...state.last, notes: [] } };
  const data = { ...bare(state, PLAIN), day, date: state.date.toISOString(), trees: [...state.trees].map((v, i) => (v ? [i, v] : 0)).filter(Boolean),
    lifts: state.lifts.map((l) => bare(l, ['name', 'type', 'x0', 'z0', 'x1', 'z1', 'open', 'wear', 'hold', 'slowed', 'event'])), trails: state.trails.map((t) => bare(t, ['name', 'width', 'groom', 'smooth', 'lit', 'open', 'pts', 'passes', 'feats'])), buildings: state.buildings.map((b) => bare(b, ['type', 'x', 'z', 'rot', 'id', 'nopath', 'cats', 'level', 'style'])), kept: state.kept, gone: state.gone, paths: state.paths.map((p) => ({ line: p.line.map((q) => q.map(Math.round)) })) };
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* private browsing: play on without saving */ }
}
export function saved() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } }
export function loadSaved() {
  const d = saved(), trees = new Uint8Array(200 * 200);
  for (const [i, v] of d.trees) trees[i] = v;
  Object.assign(state, { kept: [], gone: [], paths: [], markup: 1, tramMarkup: 1, style: 'alpine', season: newSeason(), perks: [], trophies: [], calm: false, trouble: null, lastTrouble: 0, guide: null, late: 1, event: null, last: d.day?.last || null }, d, { date: new Date(d.date), trees, hour: 8.5, night: false });
  for (const t of state.trails) t.smooth ??= t.groom;
  for (const b of state.buildings) b.level ||= fullLevel(b.type);
  rebuild();
}

export function loadResort(n) {
  const r = RESORTS[n];
  Object.assign(state, {
    stage: r.stage, cash: r.cash, debt: r.debt, reputation: r.reputation, markup: 1, tramMarkup: 1, style: 'alpine', season: newSeason([1, 4, 10][n]), perks: [], trophies: [], calm: false, trouble: null, lastTrouble: 0, last: null, late: 1, event: null, guide: n ? null : { step: 0, trails: r.trails.length }, date: new Date(r.date + 'T12:00'),
    hour: 8.5, night: false, dayNo: 1, snowmaking: false, base: 28 + n * 8, fresh: 3, weather: 'clear', tomorrow: 'snow',
    bestGuests: 0, bestProfit: 0, kept: [], gone: [], paths: [], trees: new Uint8Array(200 * 200), lifts: [], trails: [], buildings: []
  });
  for (const l of r.lifts) state.lifts.push({ ...l, open: true });
  for (const t of r.trails) state.trails.push({ groom: true, ...t, pts: t.pts.map((p) => p.slice()), open: true });
  for (const t of state.trails) t.smooth = t.groom;
  for (const b of r.buildings) state.buildings.push({ level: fullLevel(b.type), ...b });
  rebuild();
}

// Start from the untouched mountain and cut in everything that has been built, oldest first.
export function rebuild() {
  terrain.h.set(terrain.raw);
  gradePad(PLAZA);
  for (const b of state.buildings) { const p = { x: b.x, z: b.z, r: BUILDINGS[b.type].r }; gradePad(p); }
  for (const c of chalets()) gradePad({ x: c[0], z: c[1], r: 9 });
  for (const l of state.lifts) { const r = LIFTS[l.type].surface ? 8 : 16; gradePad({ x: l.x0, z: l.z0, r }); gradePad({ x: l.x1, z: l.z1, r }); }
  for (const t of state.trails) { t.line = curve(t.pts); gradeTrail(t.line, t.width); }
  shade();
  for (const b of state.buildings) b.y = heightAt(b.x, b.z);
  state.lifts.forEach(layLift);
  state.trails.forEach(measureTrail);
  connect();
  drawParks(state.trails);
  refreshGround();
  const lots = state.buildings.filter((b) => b.type === 'parking');
  const pads = state.buildings.filter((b) => b.type !== 'parking').map((b) => ({ x: b.x, z: b.z, r: BUILDINGS[b.type].r + 8 }));
  const homes = chalets().map((c) => ({ x: c[0], z: c[1], r: 13 }));
  const roads = layRoads(lots);
  layPaths(chalets()); setRacks();
  paintSurface(state.trails, [PLAZA, ...pads, ...homes, ...lots.map((b) => ({ x: b.x, z: b.z, r: 48, square: true, rot: b.rot }))], roads, state.paths);
  view.keepClear = underLift;
  plantForest(state.trees);
  showModels();
  view.shadowAge = 99;
}

const LANE = 10, W = SIZE / LANE;     // road planning grid, metres per square
/** @private Join each lot to the road by the easiest way round. Lots share a road wherever they can,
    and roads never cross a building, a lot or the village square. */
function layRoads(lots) {
  const cost = new Float32Array(W * W), spot = (i) => [(i % W + 0.5) * LANE - HALF, ((i / W | 0) + 0.5) * LANE - HALF];
  const cell = (x, z) => clamp((z + HALF) / LANE | 0, 0, W - 1) * W + clamp((x + HALF) / LANE | 0, 0, W - 1);
  const round = (x, z, r, c) => { for (let q = -r; q <= r; q += 5) for (let p = -r; p <= r; p += 5) if (p * p + q * q <= r * r) { const k = cell(x + p, z + q); cost[k] = Math.max(cost[k], c); } };
  const tall = new Float32Array(W * W);
  for (let i = 0; i < cost.length; i++) { cost[i] = 1; tall[i] = heightAt(...spot(i)); }
  const climb = (a, b, l) => { const s = (tall[b] - tall[a]) / l; return 1 + 70 * s * s; };   // going up a slope costs more than going across it
  for (const t of state.trails) for (const p of t.line) round(p[0], p[1], t.width / 2 + 4, 12);
  for (const b of state.buildings) if (b.type !== 'parking') round(b.x, b.z, BUILDINGS[b.type].r + 4, Infinity);
  for (const c of chalets()) round(c[0], c[1], 14, Infinity);
  round(PLAZA.x, PLAZA.z, 70, Infinity);
  const from = (b, ox, oz) => [b.x + ox * Math.cos(b.rot) + oz * Math.sin(b.rot), b.z - ox * Math.sin(b.rot) + oz * Math.cos(b.rot)];
  for (const b of lots) for (let ox = -54; ox <= 54; ox += 5) for (let oz = -38; oz <= 38; oz += 5) cost[cell(...from(b, ox, oz))] = Infinity;
  const main = curve(ROAD), network = main.map((p) => cell(...p)), roads = [{ line: main, width: 11 }];
  for (const b of lots) {
    const gates = [-46, 46].map((oz) => cell(...from(b, 0, oz))), best = new Float32Array(W * W).fill(Infinity), back = new Int32Array(W * W).fill(-1), heap = [];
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
        if (x + dx < 0 || z + dz < 0 || x + dx >= W || z + dz >= W) continue;
        const n = (z + dz) * W + x + dx, l = dx && dz ? 1.414 : 1, to = c + cost[n] * l * climb(k, n, l * LANE);
        if (to < best[n]) { best[n] = to; back[n] = k; push(n, to); }
      }
    }
    if (end < 0) continue;               // walled in, so it stays a walk-in lot
    const path = [];
    for (let k = end; k >= 0; k = back[k]) path.push(k);
    const side = end === gates[0] ? -1 : 1, bends = [];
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
    // Later lots may join anywhere along the road as built. Ground beside a road costs more, so
    // they join it instead of running a second road next to it.
    for (let i = 0; i < bends.length - 1; i++) for (let q = 0; q <= 1; q += 0.02) network.push(cell(lerp(bends[i][0], bends[i + 1][0], q), lerp(bends[i][1], bends[i + 1][1], q)));
    for (const k of network) { const [x, z] = spot(k); for (let q = -30; q <= 30; q += 10) for (let r = -30; r <= 30; r += 10) { const n = cell(x + q, z + r); if (cost[n] < 4) cost[n] = 4; } }
    for (const k of network) if (cost[k] < 8) cost[k] = 1;
    roads.push({ line: [from(b, 0, side * 28), ...bends], width: 9 });
  }
  state.roads = roads;
  return roads;
}

/** @private Homes built so far, leaving out any whose spot you have built on. */
function chalets() {
  return CHALETS.slice(0, state.stage * 4).filter(([x, z]) => !state.buildings.some((b) => near(b.x, b.z, x, z) < BUILDINGS[b.type].r + 9));
}

/** @private Trees are cut back beneath each lift line. */
function underLift(x, z) {
  return state.lifts.some((l) => {
    const along = (x - l.x0) * l.dx + (z - l.z0) * l.dz;
    return along > -26 && along < l.len + 26 && Math.abs((x - l.x0) * l.nx + (z - l.z0) * l.nz) < l.gauge + 5;
  });
}

// Work out a lift's direction, towers and rope height, and hang its chairs.
export function layLift(l) {
  const def = LIFTS[l.type];
  l.len = near(l.x0, l.z0, l.x1, l.z1);
  l.dx = (l.x1 - l.x0) / l.len; l.dz = (l.z1 - l.z0) / l.len;
  l.nx = l.dz; l.nz = -l.dx;
  l.gauge = { carpet: 0, rope: 1.5, gondola: 5, tram: 7 }[l.type] ?? { 2: 3.6, 4: 3.6, 6: 4.8, 8: 6 }[def.seats];
  l.deck = def.tram ? 10.5 : 5.6;      // rope height at the stations
  l.ends = [heightAt(l.x0, l.z0), heightAt(l.x1, l.z1)];
  l.drop = l.ends[1] - l.ends[0];
  const count = Math.max(2, Math.round(l.len / (def.tram ? 300 : def.cabin ? 130 : def.surface ? 45 : 85))), tall = def.tram ? 30 : def.cabin ? 17 : 12;
  l.towers = [];
  for (let i = 0; i < count; i++) {
    const d = lerp(22, l.len - 22, i / (count - 1)), x = l.x0 + l.dx * d, z = l.z0 + l.dz * d, ground = heightAt(x, z);
    l.towers.push({ d, x, z, ground, top: ground + (def.surface ? 1.4 : i === 0 || i === count - 1 ? l.deck + 2.4 : tall) });
  }
  const stops = [{ d: 0, top: l.ends[0] + l.deck }, ...l.towers, { d: l.len, top: l.ends[1] + l.deck }];
  l.rope = [];
  for (let d = 0; d <= l.len + 0.01; d += l.len / Math.ceil(l.len / 8)) {
    const i = clamp(stops.findIndex((s) => s.d >= d - 0.01) - 1, 0, stops.length - 2), a = stops[i], b = stops[i + 1], t = clamp((d - a.d) / (b.d - a.d), 0, 1);
    const x = l.x0 + l.dx * d, z = l.z0 + l.dz * d;
    l.rope.push([x, def.surface ? heightAt(x, z) + 1.1 : Math.max(lerp(a.top, b.top, t) - 4 * t * (1 - t) * (b.d - a.d) * 0.022, heightAt(x, z) + l.deck - 0.1), z]);
  }
  const seats = def.tram ? 2 : Math.max(4, Math.floor(l.len * 2 / def.gap));
  if (!l.chairs || l.chairs.length !== seats) { l.chairs = Array.from({ length: seats }, (_, i) => ({ d: i * l.len * 2 / seats, riders: [] })); l.queue = []; }
}

export function ropeAt(l, d) {
  const f = clamp(d / l.len, 0, 0.9999) * (l.rope.length - 1), i = f | 0;
  return lerp(l.rope[i][1], l.rope[i + 1][1], f - i);
}

/** @private Length, drop and rating. A run is rated by its steepest 60 m, as patrol would. */
function measureTrail(t) {
  t.y = t.line.map((p) => heightAt(p[0], p[1]));
  t.length = 0;
  t.step = t.line.map((p, i) => { const s = i ? near(p[0], p[1], ...t.line[i - 1]) : 0; t.length += s; return s; });
  let far = 0;
  t.dist = t.step.map((s) => (far += s));
  t.drop = t.y[0] - t.y[t.y.length - 1];
  t.steep = steepest(t.line, t.y);
  t.level = rate(t.steep);
  t.count = 0;
  t.cells = null;
}
export function steepest(line, y) {
  let max = 0;
  for (let i = 0; i + 10 < line.length; i++) max = Math.max(max, (y[i] - y[i + 10]) / Math.max(20, near(...line[i], ...line[i + 10])));
  return max;
}
export const rate = (steep) => (steep < 0.395 ? 0 : steep < 0.475 ? 1 : steep < 0.7 ? 2 : 3);

/** @private Nearest point on any other run, or null. */
export function onTrail(x, z, not) {
  let best = null, bd = JOIN;
  for (const t of state.trails) if (t !== not) t.line.forEach((p, i) => { const d = near(x, z, p[0], p[1]); if (d < bd) { bd = d; best = { trail: t, at: i }; } });
  return best;
}
/** @private The closest step of one run to a point, or -1 if it's out of reach. */
function nearestOn(t, x, z) {
  let at = -1, bd = JOIN;
  t.line.forEach((p, i) => { const d = near(x, z, p[0], p[1]); if (d < bd) { bd = d; at = i; } });
  return at;
}
// Whether riders have anywhere to ski from the top of a lift.
export const leadsOn = (l) => l.starts.some((t) => t.open && !t.dead);
export const liftTopNear = (x, z, reach = JOIN) => state.lifts.find((l) => near(x, z, l.x1, l.z1) < reach);
export const liftsNear = (x, z, reach = REACH) => state.lifts.filter((l) => near(x, z, l.x0, l.z0) < reach);

/** @private Link lifts to runs, runs to runs, and flag any run that strands its skiers. */
function connect() {
  for (const l of state.lifts) { l.starts = []; l.entry = new Map(); }
  for (const t of state.trails) t.forks = [];
  for (const t of state.trails) {
    const [sx, sz] = t.line[0], [ex, ez] = t.line[t.line.length - 1], top = state.lifts.filter((l) => near(sx, sz, l.x1, l.z1) < JOIN);
    const from = onTrail(sx, sz, t);
    top.forEach((l) => l.starts.push(t));
    // A lift can also let off beside a run, partway down. Its riders ski the rest from there.
    const beside = state.lifts.filter((l) => !top.includes(l)).filter((l) => {
      const at = nearestOn(t, l.x1, l.z1);
      return at > 0 && at < t.line.length - 6 && l.starts.push(t) && l.entry.set(t, at);
    });
    if (!top.length && from) from.trail.forks.push({ at: from.at, trail: t });
    t.fed = top.length > 0 || !!from || beside.length > 0;
    t.into = liftsNear(ex, ez).length ? null : onTrail(ex, ez, t);
    // A run may also spill onto another lift's summit, whose own runs carry on down.
    t.crest = !t.into && !liftsNear(ex, ez).length ? liftTopNear(ex, ez) : null;
    t.home = !!t.crest || liftsNear(ex, ez).length > 0;
  }
  // A run is only useful if the runs it flows into eventually reach a lift.
  for (let more = true; more;) { more = false; for (const t of state.trails) if (!t.home && t.into?.trail.home) t.home = more = true; }
  for (const t of state.trails) t.dead = !t.fed || !t.home;
  for (const t of state.trails) t.forks.sort((a, b) => a.at - b.at);
}

/** @private */
function showModels() {
  // Building shapes are cached and shared; everything else is rebuilt, so free the old copies.
  if (view.built) { view.scene.remove(view.built); view.built.traverse((m) => { if (m.geometry && !m.geometry.userData.shared) m.geometry.dispose(); if (m.isInstancedMesh) m.dispose(); }); }
  const g = view.built = new T.Group();
  for (const b of state.buildings) { const m = buildingModel(b.type, b.level, b.style); m.position.set(b.x, b.y, b.z); m.rotation.y = b.rot; m.userData.building = b; b.model = m; g.add(m); }
  for (const l of state.lifts) g.add(liftModel(l));
  for (const [x, z, rot] of chalets()) { const m = buildingModel('chalet'); m.position.set(x, heightAt(x, z), z); m.rotation.y = rot; g.add(m); }
  if (hosted('games')) g.add(flameModel({ x: PLAZA.x - 38, z: PLAZA.z + 50, y: heightAt(PLAZA.x - 38, PLAZA.z + 50) }));
  g.add(plazaModel({ x: PLAZA.x, z: PLAZA.z + 20, y: heightAt(PLAZA.x, PLAZA.z + 20) }));
  const lamps = [];
  for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, x = PLAZA.x + Math.cos(a) * 60, z = PLAZA.z + Math.sin(a) * 46; lamps.push({ x, z, y: heightAt(x, z) }); }
  g.add(lampPosts(lamps));
  for (const t of state.trails) if (t.lit) g.add(floodlights(t));
  // Parking bays: four rows a lot. The day fills them up.
  const bays = [], rnd = rng(21), lots = state.buildings.filter((b) => b.type === 'parking');
  for (const b of lots) for (let row = 0; row < 4; row++) for (let i = 0; i < 26; i++) {
    const ox = -40 + i * 3.2, oz = -22 + row * 14, cos = Math.cos(b.rot), sin = Math.sin(b.rot);
    if (Math.abs(ox) > 6) bays.push([b.x + ox * cos + oz * sin, b.z - ox * sin + oz * cos, b.y, rnd(), b.rot]), b.level > 1 && row < 2 && bays.push([b.x + ox * cos + oz * sin, b.z - ox * sin + oz * cos, b.y + 5.4, rnd(), b.rot]);   // the middle stays clear to drive in
  }
  bays.sort((a, b) => a[3] - b[3]);
  view.cars = carMesh(Math.max(1, bays.length));
  const o = new T.Object3D();
  bays.forEach(([x, z, y, r, rot], i) => { o.position.set(x, y, z); o.rotation.y = rot + (r < 0.5 ? 0 : Math.PI); o.updateMatrix(); view.cars.setMatrixAt(i, o.matrix); });
  view.cars.userData.bays = bays.length;
  g.add(view.cars);
  view.scene.add(g);
}

export const countOf = (type) => state.lifts.filter((l) => l.type === type).length + state.buildings.filter((b) => b.type === type).length;
export const openTrails = () => state.trails.filter((t) => t.open && !t.dead);
