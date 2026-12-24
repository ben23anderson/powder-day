// Lays out a whole resort by itself on any mountain. It is the picture behind the menu, the sample resorts, and a test of the game's balance.
import { land, peakAt, route, heightAt, gradeAt, curve, terrain, HALF } from './terrain.js';
import { state, rebuild, loadEmpty, rate, steepest } from './resort.js';
import { trailProfile } from './terrain.js';
import { suggestBase, foundVillage, atBase } from './site.js';
import { PLAZA, LAST } from './data.js';
import { doors, lineEnd, layPaths, wayTo } from './paths.js';
import { inBase } from './site.js';

const LIFT_NAMES = ['Old Timer', 'Timberline Express', 'Sunrise', 'Ridgeline', 'Alpenglow', 'Bluebird', 'North Star', 'Cascade', 'Lookout', 'Stargazer', 'Whistle Stop', 'Skyline'];
const RUN_NAMES = ['First Tracks', 'Milk Run', 'Elk Alley', 'Liberty', 'The Plunge', 'Roundabout', 'Dawn Patrol', 'Easy Street', 'The Long Way', 'Widowmaker', 'Juniper', 'Crown', 'Cornice', 'Backlight', 'Cold Smoke', 'Tumbleweed', 'Ptarmigan', 'Second Cup', 'Lost Glove', 'Moose Drool', 'Afterglow', 'Switchback', 'Ghost Pine', 'Last Call'];
const raw = (x, z) => heightAt(x, z, terrain.raw), far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** @private A lift between two spots. */
function lift(type, from, to) { state.lifts.push({ name: LIFT_NAMES[state.lifts.length] || `Lift ${state.lifts.length + 1}`, type, x0: from[0], z0: from[1], x1: to[0], z1: to[1], open: true }); }
/** @private A run between two spots, on a fresh line away from the others. */
function run(from, to, grade, more = {}) {
  const taken = state.trails.flatMap((t) => curve(t.pts).filter((_, i) => i % 6 === 0)), start = from, finish = to;
  const avoid = (x, z) => (far([x, z], start) < 130 || far([x, z], finish) < 130 ? 0 : (taken.some((p) => far(p, [x, z]) < 60) ? 5 : 0) + (state.buildings.some((b) => far([b.x, b.z], [x, z]) < 60) ? 40 : 0) + (state.owned.includes(peakAt(x, z)) ? 0 : 3));
  const pts = route(from, to, grade, avoid, terrain.raw), line = curve(pts), level = rate(steepest(line, trailProfile(line, terrain.raw)));
  state.trails.push({ name: RUN_NAMES[state.trails.length] || `Run ${state.trails.length + 1}`, width: level < 2 ? 38 : 32, groom: level < 2, smooth: level < 2, open: true, pts, ...more });
}
/** @private A little off the end of a lift, where runs start and finish. */
const beside = ([x, z], [tx, tz], side, on = 0) => { const l = far([x, z], [tx, tz]), dx = (tx - x) / l, dz = (tz - z) / l; return [x + dz * side + dx * on, z - dx * side + dz * on]; };
const put = (type, dx, dz, turn = 0, level = 1, more = {}) => { const [x, z] = atBase(dx, dz); state.buildings.push({ type, level, style: state.style, x, z, rot: PLAZA.rot + turn, ...more }); };
/** @private The highest spot a lift from here can reach within `most` metres, on land that is owned. */
function above(from, most, least = 300, not = []) {
  let best = from, high = -1e9;
  for (let a = 0; a < 48; a++) for (let d = least; d <= most; d += 50) {
    const p = [from[0] + Math.cos(a / 24 * Math.PI) * d, from[1] + Math.sin(a / 24 * Math.PI) * d];
    if (Math.max(...p.map(Math.abs)) > HALF - 90 || !state.owned.includes(peakAt(...p)) || not.some((q) => far(q, p) < 260)) continue;
    const up = raw(...p) - gradeAt(...p, terrain.raw) * 90;
    if (up > high) { high = up; best = p; }
  }
  return best;
}
/** @private Where a new peak's lift should load: low, fairly flat, and downhill from a lift top that is already there. */
function foot(peak, from) {
  let best = null, good = -1e9;
  for (let a = 0; a < 48; a++) for (let d = 450; d <= 1000; d += 50) {
    const p = [peak.x + Math.cos(a / 24 * Math.PI) * d, peak.z + Math.sin(a / 24 * Math.PI) * d], y = raw(...p);
    if (Math.max(...p.map(Math.abs)) > HALF - 120 || !state.owned.includes(peakAt(...p)) || y > raw(...from) - 60 || y > raw(peak.x, peak.z) - 140) continue;
    const s = raw(peak.x, peak.z) - y - far(p, from) * 0.35 - gradeAt(...p, terrain.raw) * 300;
    if (s > good) { good = s; best = p; }
  }
  return best;
}

/** @private Footpaths from the square to every door and lift, each stopping where it meets one already drawn. */
function pave() {
  rebuild();
  const hub = atBase(0, 4), ends = [...state.lifts.filter((l) => inBase(l.x0, l.z0)).map(lineEnd), ...doors().filter((d) => inBase(d.x, d.z))].map((d) => [d.x, d.z]);
  for (const end of ends.sort((a, b) => far(a, hub) - far(b, hub))) {
    const paved = state.kept.flatMap((e) => curve(e.pts)), walked = [end];
    for (let p = wayTo(...end, ...hub); p && walked.length < 200; p = wayTo(...p, ...hub)) { walked.push(p); if (paved.some((q) => far(q, p) < 5)) break; }
    if (walked.length < 3) continue;
    state.kept.push({ pts: walked.filter((_, i) => i % 4 === 0 || i === walked.length - 1), width: 6, ends: [null, null] });
    layPaths();
  }
  rebuild();
}

// `size` 0 is an opening season, 1 a busy hill, 2 a destination on every peak.
export function demoResort(size, mountain = { kind: 'hero', seed: 4, height: 0.55, steep: 0.35, trees: 0.55 }, name = 'Powder Day') {
  loadEmpty(mountain, name, false);
  Object.assign(state, [{ stage: 0, cash: 90000 }, { stage: 2, cash: 700000, reputation: 68, date: new Date('2029-01-13T12:00') }, { stage: LAST - 1, cash: 6000000, reputation: 82, date: new Date('2036-02-14T12:00') }][size]);
  Object.assign(state, foundVillage(...suggestBase()));
  put('parking', -62, 150); put('lodge', 0, 0, 0, size + 1);
  const home = atBase(-26, -88), first = above(home, 620), door = (n) => beside(home, first, n, -6), top = beside(first, home, 14, -4);
  lift(size ? 'quad' : 'double', home, first); run(top, door(30), 0.16); run(beside(first, home, -14, -4), door(-34), 0.24);
  if (size) {
    put('parking', 60, 150); put('school', 66, -16, -0.7, 2); put('shop', -64, -10, 0.8, 2); put('restaurant', 56, 44, -2.2, 2); put('cafe', -58, 40, 2.2, 1); put('rack', 26, -44); put('bar', 0, 66, Math.PI, 2);
    put('shed', -150, -30, 0, 2, { cats: 4 }); put('patrol', 118, -46, 0, 2); put('fire', 16, 24); put('spruce', -18, 26); put('strings', 24, -20); put('sign', -34, -40);
    const peak = land.peaks[state.owned[0]], crest = above(home, 1250, 700);
    lift(size > 1 ? 'gondola10' : 'quad', atBase(34, -96), crest);
    run(beside(crest, home, 16, -4), atBase(70, -100), 0.2); run(beside(crest, home, -16, -4), atBase(10, -112), 0.3); run(beside(crest, home, 30, -20), top, 0.38, { groom: false, smooth: false, style: 'mogul' });
    state.areas.push({ kind: 'learn', name: 'Learning area', pts: [atBase(150, -30), atBase(215, -30), atBase(215, -125), atBase(150, -125)] });
    lift('carpet', atBase(166, -42), atBase(166, -114)); state.lifts.at(-1).name = 'First Slide';
    state.trails.push({ name: 'Snow Garden', width: 26, groom: true, smooth: true, open: true, pts: [atBase(186, -114), atBase(190, -80), atBase(184, -40)] });
    let reached = [crest];
    const side = atBase(-96, -92), third = above(side, 1050, 420, [first, crest]);
    if (third !== side) {
      lift(size > 1 ? 'eight' : 'fixed', side, third); Object.assign(state.lifts.at(-1), { bubble: size > 1, paint: 'red' });
      run(beside(third, side, 16, -4), beside(side, third, 34, -6), 0.2); run(beside(third, side, -16, -4), beside(side, third, -34, -6), 0.3);
      reached.push(third);
    }
    const next = land.peaks.map((p, i) => i).filter((i) => i !== state.owned[0]).sort((a, b) => (size > 1 ? 0 : (a === 0) - (b === 0)) || far([land.peaks[a].x, land.peaks[a].z], [peak.x, peak.z]) - far([land.peaks[b].x, land.peaks[b].z], [peak.x, peak.z]));
    for (const i of next.slice(0, size > 1 ? 9 : 1)) {
      const p = land.peaks[i]; state.owned.push(i);
      const from = reached.slice().sort((a, b) => far(a, [p.x, p.z]) - far(b, [p.x, p.z]))[0], low = foot(p, from);
      if (!low) continue;
      const high = above(low, 1200, 400);
      lift(i === 0 ? 'six' : size > 1 ? 'quad' : 'fixed', low, high);
      run(beside(from, low, 18, 20), beside(low, high, 34, -8), 0.18);
      run(beside(high, low, 16, -4), beside(low, high, 34, -8), 0.22); run(beside(high, low, -16, -4), beside(low, high, -34, -8), 0.34, i % 2 ? { style: 'glade', groom: false, smooth: false } : {});
      put('patrol', 0, 0, 0, 2); Object.assign(state.buildings[state.buildings.length - 1], { x: high[0] + 40, z: high[1] + 34 });
      reached.push(high);
    }
  }
  if (size > 1) {
    put('hotel', -20, 128, Math.PI, 2); put('hotel', 128, 62, -1.9, 3); put('inn', -118, 60, 1.8, 3); put('rink', 118, 6, -1.2, 2); put('shops', -112, 8, 1.5, 2); put('clock', 26, 40); put('parking', -190, 170); put('parking', 190, 170); put('workshop', -206, 40, 0, 2); put('spa', 60, 100, Math.PI, 2);
    const t = state.trails.filter((q) => q.groom)[1]; if (t) t.lit = true;
  }
  pave();
}
