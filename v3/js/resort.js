// The resort itself: what has been built, how it reshapes the mountain, and how lifts and runs connect.
import * as T from '../vendor/three.js';
import { terrain, land, setLand, generate, peakAt, heightAt, gradePad, gradeArea, gradeTrail, curve, shade, clamp, lerp, rng } from './terrain.js';
import { view, buildRanges, refreshGround, paintSurface, plantForest, TREES } from './scene.js';
import { buildingModel } from './buildings.js';
import { addDetail, clearDetail, readyDetail, stepDetail } from './detail.js';
import { liftModel, lampPosts, floodlights, flameModel, plazaModel, carMesh } from './models.js';
import { drawParks } from './park.js';
import { layGlades, ratingOf, wild } from './runs.js';
import { sunAt } from './weather.js';
import { layPaths, setRacks, wornSpots } from './paths.js';
import { crowd } from './skiers.js';
import { newSeason, hosted, EVENTS } from './events.js';
import { fenceModel, fencedBy, along } from './fences.js';
import { layTrack, trackModel } from './coaster.js';
import { layRoads } from './roads.js';
import { setSite, atBase } from './site.js';
import { writeSave } from './saves.js';
import { lots } from './arrive.js';
import { setLife } from './life.js';
import { areaAt, together, outline, planeOf, outBy } from './areas.js';
import { LIFTS, EXTRAS, canHave, MID, BUILDINGS, PLAZA, LAST, fullLevel } from './data.js';

export const state = { lifts: [], trails: [], buildings: [] };
export const JOIN = 45;                   // metres within which a run meets a lift top or another run
export const MEET = 70;                   // metres from a middle station that a run's end still reaches it
export const GATE = 330;                  // metres experts will climb from a lift to a hike-to run
export const REACH = 150;                 // metres skiers will glide from a run's end to a lift
const near = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);

// What a save holds. It is written after every change, every hour and every night.
const PLAIN = ['stage', 'cash', 'debt', 'reputation', 'markup', 'tramMarkup', 'dayNo', 'snowmaking', 'base', 'fresh', 'weather', 'tomorrow', 'bestGuests', 'bestProfit', 'style', 'season', 'perks', 'trophies', 'calm', 'trouble', 'lastTrouble', 'guide', 'late', 'name', 'land', 'site', 'free', 'waiting', 'bestEvening', 'legend', 'fences', 'owned', 'worn', 'wind', 'windNext', 'cold', 'storm', 'regulars', 'pass', 'aim', 'aims', 'summer'];
export function pack() {
  const bare = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));
  // Part of a day is kept too, so leaving at lunch or at closing loses nothing.
  const day = { hour: state.hour, arrived: state.arrived, nightGuests: state.nightGuests, today: state.today, sold: state.sold, closed: state.night, up: !!state.stageUp, here: crowd.list.length, over: !!state.event?.over, last: state.last && { ...state.last, notes: [] } };
  return { ...bare(state, PLAIN), day, date: state.date.toISOString(), trees: [...state.trees].map((v, i) => (v ? [i, v] : 0)).filter(Boolean),
    lifts: state.lifts.map((l) => bare(l, ['name', 'type', 'x0', 'z0', 'x1', 'z1', 'mid', 'open', 'wear', 'old', 'hold', 'slowed', 'event', 'bubble', 'heat', 'loader', 'paint'])), trails: state.trails.map((t) => bare(t, ['name', 'width', 'groom', 'smooth', 'lit', 'open', 'pts', 'passes', 'feats', 'style', 'hosts', 'event', 'first', 'guns', 'made', 'control'])), buildings: state.buildings.map((b) => bare(b, ['type', 'x', 'z', 'rot', 'id', 'cats', 'level', 'style', 'due', 'wear', 'old'])), areas: state.areas.map((a) => bare(a, ['kind', 'name', 'pts'])), kept: state.kept };
}
// Only a resort that is being played has a slot, so the one behind the menu is never written.
export function save() {
  if (state.free) state.cash = 1e9;      // free build never runs dry
  return !state.slot || writeSave(state.slot, pack());
}

/** @private Settings that every resort starts from, so nothing is left over from the last one. */
const FRESH = () => ({ kept: [], paths: [], markup: 1, tramMarkup: 1, style: 'park', season: newSeason(), perks: [], trophies: [], calm: false, trouble: null, lastTrouble: 0, last: null, late: 1, event: null, guide: null, stageUp: null,
  hour: 8.5, night: false, dayNo: 1, snowmaking: false, fresh: 3, weather: 'clear', tomorrow: 'snow', bestGuests: 0, bestProfit: 0, trees: new Uint8Array(TREES), lifts: [], trails: [], buildings: [], fences: [], areas: [], bestEvening: 0, legend: false, name: 'New resort', land: null, site: null, owned: [], worn: {}, wind: 0.2, windNext: 0.2, cold: true, storm: false, regulars: 0, pass: null, aim: null, aims: 0, summer: false, free: false, waiting: false });

/** @private Raise the mountain a resort stands on, unless it is already there. */
function raise() {
  const key = JSON.stringify(state.land);
  if (key !== view.landKey) { setLand(state.land); generate(); buildRanges(); view.landKey = key; }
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

// Peaks are bought one at a time, and each one costs more than the last. The giant is dear, and too big for a first hill.
export const GIANT = 4000000;
export const peakPrice = (i) => (i === 0 ? GIANT : 450000 * state.owned.length);
const HOME = 500;                    // metres around the village that come with it, whichever peak they belong to
export const mine = (x, z) => state.owned.includes(peakAt(x, z)) || near(x, z, PLAZA.x, PLAZA.z) < HOME;
export function buyPeak(i) { state.cash -= peakPrice(i); state.owned.push(i); }
// The talent of the peak a spot belongs to.
export const talentAt = (x, z) => land.peaks[peakAt(x, z)].talent;
// How many peaks have a lift and a run open on them.
export const peaksOpen = () => { const on = (list, at) => new Set(list.map((q) => peakAt(...at(q)))), runs = on(openTrails(), (t) => t.line[t.line.length >> 1]), lifts = on(state.lifts.filter((l) => l.open), (l) => [(l.x0 + l.x1) / 2, (l.z0 + l.z1) / 2]); return [...runs].filter((i) => lifts.has(i)).length; };

// An empty mountain, waiting for its first lodge.
export function loadEmpty(land, name, free) {
  Object.assign(state, FRESH(), { slot: null, stage: free ? LAST : 0, cash: free ? 1e9 : 215000, debt: 0, reputation: 55, date: new Date('2026-12-19T12:00'), base: 28, land, name, free });
  raise(); rebuild();
}

// Start from the untouched mountain and cut in everything that has been built, oldest first.
export function rebuild() {
  terrain.h.set(terrain.raw);
  const open = !!state.site;       // an empty mountain has no village yet
  if (open) gradePad(PLAZA);
  for (const a of state.areas) { a.line = outline(a.pts); Object.assign(a, planeOf(a.line)); gradeArea(a, (x, z) => outBy(a.line, x, z)); }
  for (const b of state.buildings) { const p = { x: b.x, z: b.z, r: BUILDINGS[b.type].r }; gradePad(p); }
  for (const l of state.lifts) { const r = LIFTS[l.type].surface ? 8 : 16; for (const [x, z] of ropeLine(l)) gradePad({ x, z, r }); }
  const held = new Float32Array(terrain.h.length);
  for (const t of state.trails) { t.line = curve(t.pts); if (!wild(t)) gradeTrail(t.line, t.width, terrain.h, held); }
  shade();
  for (const b of state.buildings) b.y = heightAt(b.x, b.z);
  state.lifts.forEach(layLift);
  state.trails.forEach(measureTrail);
  for (const t of state.trails) t.netted = fencedBy(t, ['net']) > 60;
  connect();
  drawParks(state.trails);
  refreshGround();
  const cars = state.buildings.filter((b) => b.type === 'parking');
  const pads = state.buildings.filter((b) => b.type !== 'parking' && !BUILDINGS[b.type].bare).map((b) => ({ x: b.x, z: b.z, r: BUILDINGS[b.type].r + 8 }));
  const roads = state.roads = open ? layRoads(cars) : [];
  layPaths(); setRacks();
  view.repaint = () => paintSurface(state.trails, [...(open ? [PLAZA] : []), ...pads, ...cars.map((b) => ({ x: b.x, z: b.z, r: 48, square: true, rot: b.rot }))], roads, state.paths, state.areas, wornSpots());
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

/** @private Trees are cut back beneath each lift line. */
function underLift(x, z) {
  return state.lifts.some((l) => l.legs.some((g) => {
    const along = (x - g.x) * g.dx + (z - g.z) * g.dz;
    return along > -26 && along < g.len + 26 && Math.abs((x - g.x) * g.nx + (z - g.z) * g.nz) < l.gauge + 5;
  }));
}

// The points a lift's rope runs through: its stations, bottom to top. A fixed gondola can't turn, so its middle station stands on the straight line.
export function ropeLine({ type, x0, z0, x1, z1, mid }) {
  const def = LIFTS[type];
  if (!mid || !def.mids) return [[x0, z0], [x1, z1]];
  if (def.slow) return [[x0, z0], mid, [x1, z1]];
  const dx = x1 - x0, dz = z1 - z0, t = clamp(((mid[0] - x0) * dx + (mid[1] - z0) * dz) / (dx * dx + dz * dz || 1), 0, 1);
  return [[x0, z0], [x0 + dx * t, z0 + dz * t], [x1, z1]];
}
// What a lift costs to build, as it is or as another type.
export const liftPrice = (l, type = l.type) => LIFTS[type].cost + LIFTS[type].perM * ropeLength({ ...l, type }) + (ropeLine({ ...l, type }).length > 2 ? MID : 0) + extrasPrice(l, type);
export const extrasPrice = (l, type = l.type) => (canHave(type) ? Object.entries(EXTRAS).reduce((n, [k, e]) => n + (l[k] ? e.cost + e.perM * ropeLength({ ...l, type }) : 0), 0) : 0);
export const ropeLength = (l) => ropeLine(l).reduce((n, p, i, all) => n + (i ? near(...p, ...all[i - 1]) : 0), 0);

// Work out a lift's direction, towers and rope height, and hang its chairs. `legs` are its straight stretches: one, or two with a middle station.
export function layLift(l) {
  const def = LIFTS[l.type], stops = ropeLine(l), tall = def.tram ? 34 : def.cabin ? 19 : 15;
  l.gauge = def.tram ? 7 : def.cabin ? 5 : { carpet: 0, rope: 1.5, tbar: 2.4, platter: 1.8 }[l.type] ?? { 2: 3.6, 3: 3.6, 4: 3.6, 6: 4.8, 8: 6 }[def.seats];
  l.deck = def.tram ? 14 : 8.6;      // rope height at the stations
  l.towers = []; l.rope = []; l.len = 0;
  l.legs = stops.slice(1).map(([bx, bz], i) => {
    const [ax, az] = stops[i], len = near(ax, az, bx, bz), dx = (bx - ax) / len, dz = (bz - az) / len, g = { x: ax, z: az, dx, dz, nx: dz, nz: -dx, d: l.len, len, from: l.rope.length };
    const count = Math.max(2, Math.round(len / (def.tram ? 300 : def.cabin ? 130 : def.surface ? 45 : 85))), towers = [];
    for (let k = 0; k < count; k++) {
      const d = lerp(22, len - 22, k / (count - 1)), x = ax + dx * d, z = az + dz * d, ground = heightAt(x, z);
      towers.push({ d, x, z, ground, yaw: Math.atan2(dx, dz), nx: g.nx, nz: g.nz, top: ground + (def.high ? 7.4 : def.surface ? 1.4 : k === 0 || k === count - 1 ? l.deck + 2.4 : tall) });
    }
    const held = [{ d: 0, top: heightAt(ax, az) + l.deck }, ...towers, { d: len, top: heightAt(bx, bz) + l.deck }];
    g.count = Math.ceil(len / 8);
    for (let n = 0; n <= g.count; n++) {
      const d = len * n / g.count, k = clamp(held.findIndex((s) => s.d >= d - 0.01) - 1, 0, held.length - 2), a = held[k], b = held[k + 1], t = clamp((d - a.d) / (b.d - a.d), 0, 1), x = ax + dx * d, z = az + dz * d;
      l.rope.push([x, def.surface ? heightAt(x, z) + (def.high ? 7 : 1.1) : Math.max(lerp(a.top, b.top, t) - 4 * t * (1 - t) * (b.d - a.d) * 0.022, heightAt(x, z) + l.deck - 0.1), z]);
    }
    l.towers.push(...towers); l.len += len;
    return g;
  });
  const [low] = l.legs, high = l.legs[l.legs.length - 1];
  Object.assign(l, { dx: low.dx, dz: low.dz, nx: low.nx, nz: low.nz });      // which way it leaves the bottom station
  l.top = { l, x: l.x1, z: l.z1, dx: high.dx, dz: high.dz, nx: high.nx, nz: high.nz };
  // The middle station has a line of its own and its own runs, just as the lift has from the bottom and at the top.
  if (stops.length > 2) l.m = Object.assign(l.m || { queue: [] }, { l, name: l.name, x: high.x, z: high.z, d: high.d, dx: high.dx, dz: high.dz, nx: high.nx, nz: high.nz }); else l.m = null;
  l.wires = [-1, 1].map((s) => Array.from({ length: Math.ceil(l.len / 6) + 1 }, (_, i) => { const d = Math.min(l.len, i * 6), [x, z] = spotAt(l, d, l.gauge * s); return [x, ropeAt(l, d), z]; }));
  l.ends = [heightAt(l.x0, l.z0), heightAt(l.x1, l.z1)];
  l.drop = l.ends[1] - l.ends[0];
  const seats = def.tram ? 2 : Math.max(4, Math.floor(l.len * 2 / def.gap * (l.loader && canHave(l.type) ? 1.15 : 1)));
  if (!l.chairs || l.chairs.length !== seats) { l.chairs = Array.from({ length: seats }, (_, i) => ({ d: i * l.len * 2 / seats, riders: [] })); l.queue = []; if (l.m) l.m.queue = []; }
}

/** @private */
const legAt = (l, d) => (l.legs[1] && d > l.legs[1].d ? l.legs[1] : l.legs[0]);
export function ropeAt(l, d) {
  const g = legAt(l, d), f = clamp((d - g.d) / g.len, 0, 0.9999) * g.count, i = g.from + (f | 0);
  return lerp(l.rope[i][1], l.rope[i + 1][1], f - (f | 0));
}
// A spot along the rope, `side` metres out from its middle, and the way it faces. Cabins swing round gradually at a middle station.
export function spotAt(l, d, side) {
  const g = legAt(l, d), at = d - g.d, x = g.x + g.dx * at, z = g.z + g.dz * at;
  let yaw = Math.atan2(g.dx, g.dz);
  if (l.m && Math.abs(d - l.m.d) < 14) {
    const a = Math.atan2(l.legs[0].dx, l.legs[0].dz), b = Math.atan2(l.legs[1].dx, l.legs[1].dz);
    yaw = a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * ((d - l.m.d) / 28 + 0.5);
  }
  return [x + Math.cos(yaw) * side, z - Math.sin(yaw) * side, yaw];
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
  t.sun = t.line.reduce((n, p) => n + sunAt(...p), 0) / t.line.length;
  t.talent = talentAt(...t.line[t.line.length >> 1]);
  // A run through one of the mountain's bowls or chutes is one people travel for.
  t.sig = land.bowls.find((b) => t.line.filter((p) => near(...p, b.x, b.z) < b.r * 0.75).length > 12)?.name || land.chutes.find((c) => t.line.some((p) => near(...p, c.x0, c.z0) < 50) && t.line.some((p) => near(...p, c.x1, c.z1) < 60))?.name || '';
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
export const runsFrom = (l) => [...(l.starts || []), ...(l.m?.starts || [])];
export const leadsOn = (l) => LIFTS[l.type].link || runsFrom(l).some((t) => t.open && !t.dead);
/** @private Stations meet a spot by being close to it, or by sharing a snow area with it. */
const meets = (q, x, z, reach) => near(x, z, q.x, q.z) < reach || together(x, z, q.x, q.z);
// The station that lets riders off by a spot: a lift's top, or its middle.
export const liftTopNear = (x, z, reach = JOIN) => state.lifts.filter((l) => !LIFTS[l.type].link).flatMap((l) => [l.top, l.m]).filter((q) => q && meets(q, x, z, reach)).sort((a, b) => near(x, z, a.x, a.z) - near(x, z, b.x, b.z))[0];
// Lifts that can be boarded by a spot, at the bottom or at a middle station.
export const boardsAt = (l, x, z, reach = REACH) => meets({ x: l.x0, z: l.z0 }, x, z, reach);
export const boardsMid = (l, x, z) => !!l.m && meets(l.m, x, z, MEET);
export const liftsNear = (x, z, reach = REACH) => state.lifts.filter((l) => !LIFTS[l.type].link).filter((l) => boardsAt(l, x, z, reach) || boardsMid(l, x, z));

/** @private Link lifts to runs, runs to runs, and flag any run that strands its skiers. */
function connect() {
  const offs = state.lifts.filter((l) => !LIFTS[l.type].link).flatMap((l) => [[l, l.top], ...(l.m ? [[l.m, l.m]] : [])]);         // each place riders get off, and where it stands
  for (const q of state.lifts) { q.starts = []; q.entry = new Map(); }
  for (const [q] of offs) { q.starts = []; q.entry = new Map(); }
  for (const t of state.trails) t.forks = [];
  for (const t of state.trails) {
    const [sx, sz] = t.line[0], [ex, ez] = t.line[t.line.length - 1], top = offs.filter(([, p]) => meets(p, sx, sz, t.style === 'hike' ? GATE : JOIN));
    const from = onTrail(sx, sz, t);
    top.forEach(([q]) => q.starts.push(t));
    // A lift can also let off beside a run, partway down. Its riders ski the rest from there.
    const beside = offs.filter((o) => !top.includes(o)).filter(([q, p]) => {
      const at = nearestOn(t, p.x, p.z);
      return at > 0 && at < t.line.length - 6 && q.starts.push(t) && q.entry.set(t, at);
    });
    if (!top.length && from) from.trail.forks.push({ at: from.at, trail: t });
    const lifts = liftsNear(ex, ez).length;
    t.fed = top.length > 0 || !!from || beside.length > 0;
    t.into = lifts ? null : onTrail(ex, ez, t);
    // A run may also spill onto another lift's summit, whose own runs carry on down.
    const crest = !t.into && !lifts && liftTopNear(ex, ez);
    t.crest = crest ? crest.l : null;
    t.home = !!t.crest || lifts > 0;
    // Runs that carry on from the middle station or the snow area where this one ends.
    const area = areaAt(ex, ez), mid = state.lifts.find((l) => boardsMid(l, ex, ez))?.m;
    t.on = mid || (area ? { starts: state.trails.filter((q) => q !== t && areaAt(...q.line[0]) === area), entry: new Map() } : null);
    if (t.on && !mid) for (const q of t.on.starts) q.met = true;
  }
  for (const t of state.trails) { t.fed ||= !!t.met; t.met = false; }
  // A run is only useful if the runs it flows into eventually reach a lift.
  for (let more = true; more;) { more = false; for (const t of state.trails) if (!t.home && (t.into?.trail.home || t.on?.starts.some((q) => q.home))) t.home = more = true; }
  for (const t of state.trails) t.dead = !t.fed || !t.home;
  for (const t of state.trails) t.forks.sort((a, b) => a.at - b.at);
}

/** @private */
function showModels() {
  // Building shapes are cached and shared; everything else is rebuilt, so free the old copies.
  if (view.built) { view.scene.remove(view.built); view.built.traverse((m) => { if (m.geometry && !m.geometry.userData.shared) m.geometry.dispose(); if (m.isInstancedMesh) m.dispose(); }); }
  const g = view.built = new T.Group();
  clearDetail();
  for (const b of state.buildings) { const m = buildingModel(b.type, b.level, b.style, !!b.due); m.position.set(b.x, b.y, b.z); m.rotation.y = b.rot; m.userData.building = b; b.model = m; g.add(m); addDetail({ simple: m.userData.simple, make: m.userData.fine, group: m, spots: [b], big: BUILDINGS[b.type].r * 2 }); }
  for (const l of state.lifts) g.add(liftModel(l));
  for (const f of state.fences) g.add(fenceModel(f));
  view.carts = state.buildings.filter((b) => b.track).map((b) => { const m = trackModel(b.track, 6 + b.level * 4); g.add(m); return m.userData.carts; });
  const lamps = [], put = (m, dx, dz) => { const [x, z] = atBase(dx, dz); m.position.set(x, heightAt(x, z), z); m.rotation.y = PLAZA.rot; g.add(m); };
  if (state.site) {
    if (hosted('games')) put(flameModel(), -38, 50);
    put(plazaModel(), 0, 20);
    for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, [x, z] = atBase(Math.cos(a) * 60, Math.sin(a) * 46); lamps.push({ x, z, y: heightAt(x, z) }); }
  }
  g.add(lampPosts(lamps));
  for (const t of state.trails) if (t.lit) g.add(floodlights(t));
  // Parking bays: four rows a lot. The day fills them up, closest lot first.
  const bays = [], rnd = rng(21);
  lots().forEach(({ b }, rank) => { for (let row = 0; row < 4; row++) for (let i = 0; i < 26; i++) {
    const ox = -40 + i * 3.2, oz = -22 + row * 14, cos = Math.cos(b.rot), sin = Math.sin(b.rot);
    if (Math.abs(ox) > 6) bays.push([b.x + ox * cos + oz * sin, b.z - ox * sin + oz * cos, b.y, rnd() + rank, b.rot]), b.level > 1 && row < 2 && bays.push([b.x + ox * cos + oz * sin, b.z - ox * sin + oz * cos, b.y + 5.4, rnd() + rank, b.rot]);   // the middle stays clear to drive in
  } });
  bays.sort((a, b) => a[3] - b[3]);
  view.cars = carMesh(Math.max(1, bays.length));
  const o = new T.Object3D();
  bays.forEach(([x, z, y, r, rot], i) => { o.position.set(x, y, z); o.rotation.y = rot + (r % 1 < 0.5 ? 0 : Math.PI); o.updateMatrix(); view.cars.setMatrixAt(i, o.matrix); });
  view.cars.userData.bays = bays.length;
  g.add(view.cars);
  view.scene.add(g);
  setLife();
  readyDetail(view.camera.position.x, view.camera.position.z, 120); stepDetail();        // so an edit doesn't flash back to simple shapes
}

export const countOf = (type) => state.lifts.filter((l) => (LIFTS[l.type].mids ? 'gondola' : l.type) === type).length + state.buildings.filter((b) => b.type === type).length;
export const openTrails = () => state.trails.filter((t) => t.open && !t.dead);
