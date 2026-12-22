// The resort itself: what has been built, how it reshapes the mountain, and how lifts and runs connect.
import * as T from '../vendor/three.js';
import { terrain, heightAt, gradePad, gradeTrail, curve, shade, clamp, lerp, rng } from './terrain.js';
import { view, refreshGround, paintSurface, plantForest } from './scene.js';
import { buildingModel, liftModel, lampPosts, plazaModel, carMesh } from './models.js';
import { LIFTS, BUILDINGS, PLAZA, ROAD, CHALETS, RESORTS } from './data.js';

export const state = { lifts: [], trails: [], buildings: [] };
const JOIN = 45;                     // metres within which a run meets a lift top or another run
const REACH = 150;                   // metres skiers will glide from a run's end to a lift
const near = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);

export function loadResort(n) {
  const r = RESORTS[n];
  Object.assign(state, {
    stage: r.stage, cash: r.cash, debt: r.debt, reputation: r.reputation, price: r.price, date: new Date(r.date + 'T12:00'),
    hour: 8.5, night: false, dayNo: 1, snowmaking: false, base: 28 + n * 8, fresh: 3, weather: 'clear', tomorrow: 'snow',
    bestGuests: 0, bestProfit: 0, history: [], lifts: [], trails: [], buildings: []
  });
  for (const l of r.lifts) state.lifts.push({ ...l, open: true });
  for (const t of r.trails) state.trails.push({ groom: true, ...t, pts: t.pts.map((p) => p.slice()), open: true });
  for (const b of r.buildings) state.buildings.push({ ...b });
  rebuild();
}

// Start from the untouched mountain and cut in everything that has been built, oldest first.
export function rebuild() {
  terrain.h.set(terrain.raw);
  gradePad(PLAZA);
  for (const b of state.buildings) { const p = { x: b.x, z: b.z, r: BUILDINGS[b.type].r }; gradePad(p); }
  for (const c of chalets()) gradePad({ x: c[0], z: c[1], r: 9 });
  for (const l of state.lifts) { gradePad({ x: l.x0, z: l.z0, r: 16 }); gradePad({ x: l.x1, z: l.z1, r: 16 }); }
  for (const t of state.trails) { t.line = curve(t.pts); gradeTrail(t.line, t.width); }
  shade();
  for (const b of state.buildings) b.y = heightAt(b.x, b.z);
  state.lifts.forEach(layLift);
  state.trails.forEach(measureTrail);
  connect();
  refreshGround();
  const lots = state.buildings.filter((b) => b.type === 'parking');
  const pads = state.buildings.filter((b) => b.type !== 'parking').map((b) => ({ x: b.x, z: b.z, r: BUILDINGS[b.type].r + 8 }));
  const drives = lots.map((b) => ({ line: [[-262, 930], [b.x, b.z]], width: 8 }));
  const homes = chalets().map((c) => ({ x: c[0], z: c[1], r: 13 }));
  paintSurface(state.trails, [PLAZA, ...pads, ...homes, ...lots.map((b) => ({ x: b.x, z: b.z, r: 48, square: true }))], [{ line: curve(ROAD), width: 11 }, ...drives]);
  plantForest(underLift);
  showModels();
  view.shadowAge = 99;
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
  l.gauge = l.type === 'gondola' ? 5 : 3.6;
  l.ends = [heightAt(l.x0, l.z0), heightAt(l.x1, l.z1)];
  l.drop = l.ends[1] - l.ends[0];
  const count = Math.max(2, Math.round(l.len / (l.type === 'gondola' ? 130 : 85))), tall = l.type === 'gondola' ? 17 : 12;
  l.towers = [];
  for (let i = 0; i < count; i++) {
    const d = lerp(22, l.len - 22, i / (count - 1)), x = l.x0 + l.dx * d, z = l.z0 + l.dz * d, ground = heightAt(x, z);
    l.towers.push({ d, x, z, ground, top: ground + (i === 0 || i === count - 1 ? 8 : tall) });
  }
  const stops = [{ d: 0, top: l.ends[0] + 5.6 }, ...l.towers, { d: l.len, top: l.ends[1] + 5.6 }];
  l.rope = [];
  for (let d = 0; d <= l.len + 0.01; d += l.len / Math.ceil(l.len / 8)) {
    const i = clamp(stops.findIndex((s) => s.d >= d - 0.01) - 1, 0, stops.length - 2), a = stops[i], b = stops[i + 1], t = clamp((d - a.d) / (b.d - a.d), 0, 1);
    const x = l.x0 + l.dx * d, z = l.z0 + l.dz * d;
    l.rope.push([x, Math.max(lerp(a.top, b.top, t) - 4 * t * (1 - t) * (b.d - a.d) * 0.022, heightAt(x, z) + 5.5), z]);
  }
  const seats = Math.max(4, Math.floor(l.len * 2 / def.gap));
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
  t.drop = t.y[0] - t.y[t.y.length - 1];
  t.steep = steepest(t.line, t.y);
  t.level = rate(t.steep);
  t.count = 0;
}
export function steepest(line, y) {
  let max = 0;
  for (let i = 0; i + 10 < line.length; i++) max = Math.max(max, (y[i] - y[i + 10]) / Math.max(20, near(...line[i], ...line[i + 10])));
  return max;
}
export const rate = (steep) => (steep < 0.395 ? 0 : steep < 0.475 ? 1 : steep < 0.7 ? 2 : 3);

/** @private Nearest point on any other run, or null. */
function onTrail(x, z, not) {
  let best = null, bd = JOIN;
  for (const t of state.trails) if (t !== not) t.line.forEach((p, i) => { const d = near(x, z, p[0], p[1]); if (d < bd) { bd = d; best = { trail: t, at: i }; } });
  return best;
}
export const liftTopNear = (x, z, reach = JOIN) => state.lifts.find((l) => near(x, z, l.x1, l.z1) < reach);
export const liftsNear = (x, z, reach = REACH) => state.lifts.filter((l) => near(x, z, l.x0, l.z0) < reach);

/** @private Link lifts to runs, runs to runs, and flag any run that strands its skiers. */
function connect() {
  for (const l of state.lifts) l.starts = [];
  for (const t of state.trails) t.forks = [];
  for (const t of state.trails) {
    const [sx, sz] = t.line[0], [ex, ez] = t.line[t.line.length - 1], top = state.lifts.filter((l) => near(sx, sz, l.x1, l.z1) < JOIN);
    const from = onTrail(sx, sz, t);
    top.forEach((l) => l.starts.push(t));
    if (!top.length && from) from.trail.forks.push({ at: from.at, trail: t });
    t.fed = top.length > 0 || !!from;
    t.into = liftsNear(ex, ez).length ? null : onTrail(ex, ez, t);
    // A run may also spill onto another lift's summit, whose own runs carry on down.
    t.crest = !t.into && !liftsNear(ex, ez).length ? liftTopNear(ex, ez) : null;
    t.dead = !t.fed || (!t.into && !t.crest && !liftsNear(ex, ez).length);
  }
  for (const t of state.trails) t.forks.sort((a, b) => a.at - b.at);
}

/** @private */
function showModels() {
  if (view.built) view.scene.remove(view.built);
  const g = view.built = new T.Group();
  for (const b of state.buildings) { const m = buildingModel(b.type); m.position.set(b.x, b.y, b.z); m.rotation.y = b.rot; g.add(m); }
  for (const l of state.lifts) g.add(liftModel(l));
  for (const [x, z, rot] of chalets()) { const m = buildingModel('chalet'); m.position.set(x, heightAt(x, z), z); m.rotation.y = rot; g.add(m); }
  g.add(plazaModel({ x: PLAZA.x, z: PLAZA.z + 20, y: heightAt(PLAZA.x, PLAZA.z + 20) }));
  const lamps = [];
  for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, x = PLAZA.x + Math.cos(a) * 60, z = PLAZA.z + Math.sin(a) * 46; lamps.push({ x, z, y: heightAt(x, z) }); }
  g.add(lampPosts(lamps));
  // Parking bays: four rows a lot. The day fills them up.
  const bays = [], rnd = rng(21), lots = state.buildings.filter((b) => b.type === 'parking');
  for (const b of lots) for (let row = 0; row < 4; row++) for (let i = 0; i < 26; i++) bays.push([b.x - 40 + i * 3.2, b.z - 22 + row * 14, b.y, rnd()]);
  bays.sort((a, b) => a[3] - b[3]);
  view.cars = carMesh(Math.max(1, bays.length));
  const o = new T.Object3D();
  bays.forEach(([x, z, y, r], i) => { o.position.set(x, y, z); o.rotation.y = r < 0.5 ? 0 : Math.PI; o.updateMatrix(); view.cars.setMatrixAt(i, o.matrix); });
  view.cars.userData.bays = bays.length;
  g.add(view.cars);
  view.scene.add(g);
}

export const countOf = (type) => state.lifts.filter((l) => l.type === type).length + state.buildings.filter((b) => b.type === type).length;
export const openTrails = () => state.trails.filter((t) => t.open && !t.dead);
