// The resort itself: what has been built, how it reshapes the mountain, and how lifts and runs connect.
import * as T from '../vendor/three.js';
import { terrain, HALF, setLand, setNext, generate, heightAt, gradeAt, gradePad, gradeTrail, curve, shade, clamp, lerp, rng } from './terrain.js';
import { view, buildRanges, refreshGround, paintSurface, plantForest, TREES } from './scene.js';
import { buildingModel } from './buildings.js';
import { liftModel, lampPosts, floodlights, flameModel, plazaModel, carMesh } from './models.js';
import { drawParks } from './park.js';
import { layGlades, ratingOf } from './runs.js';
import { layPaths, setRacks } from './paths.js';
import { crowd } from './skiers.js';
import { newSeason, hosted, EVENTS } from './events.js';
import { fenceModel, fencedBy, along } from './fences.js';
import { layTrack, trackModel } from './coaster.js';
import { layRoads } from './roads.js';
import { setSite, atBase } from './site.js';
import { writeSave } from './saves.js';
import { LIFTS, BUILDINGS, PLAZA, CHALETS, RESORTS, LAST, fullLevel } from './data.js';

export const state = { lifts: [], trails: [], buildings: [] };
export const JOIN = 45;                   // metres within which a run meets a lift top or another run
export const REACH = 150;                 // metres skiers will glide from a run's end to a lift
const near = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);

// What a save holds. It is written after every change, every hour and every night.
const PLAIN = ['stage', 'cash', 'debt', 'reputation', 'markup', 'tramMarkup', 'dayNo', 'snowmaking', 'base', 'fresh', 'weather', 'tomorrow', 'bestGuests', 'bestProfit', 'style', 'season', 'perks', 'trophies', 'calm', 'trouble', 'lastTrouble', 'guide', 'late', 'name', 'land', 'site', 'free', 'waiting', 'bestEvening', 'legend', 'fences', 'next'];
export function pack() {
  const bare = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));
  // Part of a day is kept too, so leaving at lunch or at closing loses nothing.
  const day = { hour: state.hour, arrived: state.arrived, nightGuests: state.nightGuests, today: state.today, sold: state.sold, closed: state.night, up: !!state.stageUp, here: crowd.list.length, over: !!state.event?.over, last: state.last && { ...state.last, notes: [] } };
  return { ...bare(state, PLAIN), day, date: state.date.toISOString(), trees: [...state.trees].map((v, i) => (v ? [i, v] : 0)).filter(Boolean),
    lifts: state.lifts.map((l) => bare(l, ['name', 'type', 'x0', 'z0', 'x1', 'z1', 'open', 'wear', 'old', 'hold', 'slowed', 'event'])), trails: state.trails.map((t) => bare(t, ['name', 'width', 'groom', 'smooth', 'lit', 'open', 'pts', 'passes', 'feats', 'style', 'hosts', 'event'])), buildings: state.buildings.map((b) => bare(b, ['type', 'x', 'z', 'rot', 'id', 'nopath', 'cats', 'level', 'style', 'due', 'wear', 'old'])), kept: state.kept, gone: state.gone, paths: state.paths.map((p) => ({ line: p.line.map((q) => q.map(Math.round)) })) };
}
// Only a resort that is being played has a slot, so the one behind the menu is never written.
export function save() {
  if (state.free) state.cash = 1e9;      // free build never runs dry
  return !state.slot || writeSave(state.slot, pack());
}

/** @private Settings that every resort starts from, so nothing is left over from the last one. */
const FRESH = () => ({ kept: [], gone: [], paths: [], markup: 1, tramMarkup: 1, style: 'alpine', season: newSeason(), perks: [], trophies: [], calm: false, trouble: null, lastTrouble: 0, last: null, late: 1, event: null, guide: null, stageUp: null,
  hour: 8.5, night: false, dayNo: 1, snowmaking: false, fresh: 3, weather: 'clear', tomorrow: 'snow', bestGuests: 0, bestProfit: 0, trees: new Uint8Array(TREES), lifts: [], trails: [], buildings: [], fences: [], bestEvening: 0, legend: false, name: 'Granite Ridge', land: null, site: null, next: null, free: false, waiting: false });

/** @private Raise the mountain a resort stands on, unless it is already there. */
function raise() {
  const key = JSON.stringify([state.land || 0, state.next || 0]);
  if (key !== view.landKey) { setLand(state.land); setNext(state.next); generate(); buildRanges(); view.landKey = key; }
  setSite(state.site);
}

export function loadSaved(d) {
  const trees = new Uint8Array(TREES);
  for (const [i, v] of d.trees) trees[i] = v;
  Object.assign(state, FRESH(), { last: d.day?.last || null }, d, { date: new Date(d.date), trees, hour: 8.5, night: false });
  for (const t of state.trails) t.smooth ??= t.groom;
  for (const b of state.buildings) b.level ||= fullLevel(b.type);
  if (state.free) state.stage = LAST;
  // An event that has moved to a later chapter is handed back with its money.
  state.season.booked = state.season.booked.filter((b) => { const keep = EVENTS[b.key].stage <= state.stage || b.scores.length; if (!keep) state.cash += EVENTS[b.key].cost; return keep; });
  raise(); rebuild();
}

// Buy the land next door, and raise a second peak on it.
export const NEXT_PRICE = 4000000;
export function openNext(kind) { state.cash -= NEXT_PRICE; state.next = { kind, seed: 1 + (Math.random() * 1e6 | 0) }; raise(); rebuild(); }
// How much of the second peak is open: a lift and up to three runs.
export const openedNext = () => { const there = (x) => x > HALF + 60; return Math.min(1, state.lifts.filter((l) => l.open && there(l.x1)).length) + Math.min(3, openTrails().filter((t) => there(t.line[t.line.length >> 1][0])).length); };

// An empty mountain, waiting for its first lodge.
export function loadEmpty(land, name, free) {
  Object.assign(state, FRESH(), { slot: null, stage: free ? LAST : 0, cash: free ? 1e9 : 215000, debt: 0, reputation: 55, date: new Date('2026-12-19T12:00'), base: 28, land, name, free });
  raise(); rebuild();
}

export function loadResort(n) {
  const r = RESORTS[n];
  Object.assign(state, FRESH(), { slot: null, stage: r.stage, cash: r.cash, debt: r.debt, reputation: r.reputation, season: newSeason([1, 4, 10][n]), guide: n ? null : { step: 0, trails: r.trails.length }, date: new Date(r.date + 'T12:00'), base: 28 + n * 8 });
  raise();
  for (const l of r.lifts) state.lifts.push({ ...l, open: true });
  for (const t of r.trails) state.trails.push({ groom: true, ...t, pts: t.pts.map((p) => p.slice()), open: true });
  for (const t of state.trails) t.smooth = t.groom;
  for (const b of r.buildings) state.buildings.push({ level: fullLevel(b.type), ...b });
  rebuild();
}

// Start from the untouched mountain and cut in everything that has been built, oldest first.
export function rebuild() {
  terrain.h.set(terrain.raw);
  const open = !state.land || state.site;       // an empty mountain has no village yet
  if (open) gradePad(PLAZA);
  for (const b of state.buildings) { const p = { x: b.x, z: b.z, r: BUILDINGS[b.type].r }; gradePad(p); }
  for (const c of chalets()) gradePad({ x: c[0], z: c[1], r: 9 });
  for (const l of state.lifts) { const r = LIFTS[l.type].surface ? 8 : 16; gradePad({ x: l.x0, z: l.z0, r }); gradePad({ x: l.x1, z: l.z1, r }); }
  const held = new Float32Array(terrain.h.length);
  for (const t of state.trails) { t.line = curve(t.pts); gradeTrail(t.line, t.width, terrain.h, held); }
  shade();
  for (const b of state.buildings) b.y = heightAt(b.x, b.z);
  state.lifts.forEach(layLift);
  state.trails.forEach(measureTrail);
  for (const t of state.trails) t.netted = fencedBy(t, ['net']) > 60;
  connect();
  drawParks(state.trails);
  refreshGround();
  const lots = state.buildings.filter((b) => b.type === 'parking');
  const pads = state.buildings.filter((b) => b.type !== 'parking' && !BUILDINGS[b.type].bare).map((b) => ({ x: b.x, z: b.z, r: BUILDINGS[b.type].r + 8 }));
  const homes = chalets().map((c) => ({ x: c[0], z: c[1], r: 13 }));
  const roads = state.roads = open ? layRoads(lots, chalets()) : [];
  layPaths(chalets()); setRacks();
  view.repaint = () => paintSurface(state.trails, [...(open ? [PLAZA] : []), ...pads, ...homes, ...lots.map((b) => ({ x: b.x, z: b.z, r: 48, square: true, rot: b.rot }))], roads, state.paths);
  view.repaint();
  const bare = state.buildings.filter((b) => BUILDINGS[b.type].bare);
  for (const b of state.buildings) if (b.type === 'coaster') b.track = layTrack(b);
  const lines = [...state.fences.map((f) => along(f.pts, 4)), ...state.buildings.filter((b) => b.track).map((b) => b.track.map((p) => [p[0], p[2]]))];
  view.keepClear = (x, z) => underLift(x, z) || lines.some((l) => near(...l[0], x, z) < 900 && l.some((p) => near(p[0], p[1], x, z) < 5)) || bare.some((b) => near(b.x, b.z, x, z) < BUILDINGS[b.type].r + 4);
  view.glades = layGlades((x, z) => !underLift(x, z));
  plantForest(state.trees);
  showModels();
  view.shadowAge = 99;
}

/** @private Homes built so far, leaving out any whose spot you have built on. */
function chalets() {
  return CHALETS.slice(0, state.stage * 4).map(([x, z, rot]) => [...atBase(x - 10, z - 672), rot + PLAZA.rot]).filter(([x, z]) => gradeAt(x, z, terrain.raw) < 0.4 && !state.buildings.some((b) => near(b.x, b.z, x, z) < BUILDINGS[b.type].r + 9));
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
  t.level = ratingOf(t.steep, t.style);
  t.count = 0;
  t.cells = null;
}
export function steepest(line, y) {
  let max = 0;
  for (let i = 0; i + 10 < line.length; i++) max = Math.max(max, (y[i] - y[i + 10]) / Math.max(20, near(...line[i], ...line[i + 10])));
  return max;
}
export const rate = (steep) => (steep < 0.34 ? 0 : steep < 0.485 ? 1 : steep < 0.72 ? 2 : 3);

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
  for (const b of state.buildings) { const m = buildingModel(b.type, b.level, b.style, !!b.due); m.position.set(b.x, b.y, b.z); m.rotation.y = b.rot; m.userData.building = b; b.model = m; g.add(m); }
  for (const l of state.lifts) g.add(liftModel(l));
  for (const f of state.fences) g.add(fenceModel(f));
  view.carts = state.buildings.filter((b) => b.track).map((b) => { const m = trackModel(b.track, 6 + b.level * 4); g.add(m); return m.userData.carts; });
  for (const [x, z, rot] of chalets()) { const m = buildingModel('chalet'); m.position.set(x, heightAt(x, z), z); m.rotation.y = rot; g.add(m); }
  const lamps = [], put = (m, dx, dz) => { const [x, z] = atBase(dx, dz); m.position.set(x, heightAt(x, z), z); m.rotation.y = PLAZA.rot; g.add(m); };
  if (!state.land || state.site) {
    if (hosted('games')) put(flameModel(), -38, 50);
    put(plazaModel(), 0, 20);
    for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, [x, z] = atBase(Math.cos(a) * 60, Math.sin(a) * 46); lamps.push({ x, z, y: heightAt(x, z) }); }
  }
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
