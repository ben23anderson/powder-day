// Terrain parks. Any run can hold features. Each is a few numbers you shape with sliders, and the
// same numbers draw it, decide how riders fly off it, and set its difficulty.
// Sizes are real metres. On the mountain they are drawn larger, to match the oversized skiers.
import * as T from '../vendor/three.js';
import { heightAt, clamp, lerp } from './terrain.js';
import { view } from './scene.js';
import { solid } from './models.js';

const LONG = 1.5, TALL = 2;          // how much larger features are drawn, along and up
const rad = Math.PI / 180, tan = (d) => Math.tan(d * rad), cos = (d) => Math.cos(d * rad), sin = (d) => Math.sin(d * rad);

// Sliders are [key, label, min, max, step, unit]. `slope` is the pitch of run each one suits, in degrees.
export const FEATS = {
  jump: { name: 'Jump', note: 'Lip, gap and landing', slope: [6, 24], sliders: [['lip', 'Lip height', 0.4, 3.2, 0.1, 'ft'], ['table', 'Gap to clear', 3, 22, 0.5, 'ft'], ['angle', 'Lip angle', 10, 32, 1, '°'], ['landing', 'Landing steepness', 16, 34, 1, '°']], start: { lip: 1.2, table: 8, angle: 20, landing: 24 } },
  rail: { name: 'Box or rail', note: 'Wide and low, or thin and high', slope: [4, 18], sliders: [['long', 'Length', 2, 12, 0.5, 'ft'], ['high', 'Height', 0.2, 1.2, 0.1, 'ft'], ['wide', 'Width', 0.1, 1.2, 0.1, 'ft'], ['kinks', 'Kinks', 0, 2, 1, '']], start: { long: 6, high: 0.4, wide: 0.6, kinks: 0 } },
  roller: { name: 'Rollers', note: 'Bumps to pump through', slope: [4, 16], sliders: [['count', 'How many', 2, 8, 1, ''], ['high', 'Height', 0.3, 1.5, 0.1, 'ft'], ['gap', 'Spacing', 8, 18, 1, 'ft']], start: { count: 4, high: 0.6, gap: 12 } },
  pipe: { name: 'Half pipe', note: 'Two walls, big air', slope: [9, 20], stage: 1, sliders: [['wall', 'Wall height', 2, 6.7, 0.1, 'ft'], ['wide', 'Width', 9, 22, 1, 'ft'], ['long', 'Length', 50, 170, 5, 'ft'], ['steep', 'Lip steepness', 70, 88, 1, '°']], start: { wall: 4, wide: 14, long: 100, steep: 82 } }
};
export const sizeText = (v, unit) => (unit === 'ft' ? `${v < 3 ? (v * 3.281).toFixed(1) : Math.round(v * 3.281)} ft` : `${v}${unit}`);

// ------------------------------------------------------------ where on the run
/** @private Place and heading at a distance down a run, `off` metres to one side. */
function spot(t, d, off = 0) {
  let i = 1;
  while (i < t.dist.length - 1 && t.dist[i] < d) i++;
  const [ax, az] = t.line[i - 1], [bx, bz] = t.line[i], l = t.dist[i] - t.dist[i - 1] || 1, k = clamp((d - t.dist[i - 1]) / l, 0, 1), dx = (bx - ax) / l, dz = (bz - az) / l;
  return { x: lerp(ax, bx, k) + dz * off, z: lerp(az, bz, k) - dx * off, dx, dz };
}
export const featSpot = (t, f) => spot(t, f.at + span(t, f) / 2);
// Pitch of the run in degrees, over the 50 m around a point.
export function pitch(t, d) {
  const a = spot(t, clamp(d - 25, 0, t.length)), b = spot(t, clamp(d + 25, 0, t.length));
  return Math.atan2(heightAt(a.x, a.z) - heightAt(b.x, b.z), Math.max(10, Math.hypot(a.x - b.x, a.z - b.z))) / rad;
}
/** @private A jump's parts in real metres: ramp, level table, landing. */
function jumpParts(f, slope) {
  const ramp = Math.max(3, 2 * f.lip / tan(f.angle)), knuckle = f.table * tan(slope);
  return { ramp, knuckle, land: clamp(knuckle / Math.max(0.04, tan(f.landing) - tan(slope)), 4, f.table * 4) };
}
// Length on the mountain.
export function span(t, f) {
  if (f.k === 'jump') { const p = jumpParts(f, f.slope); return (p.ramp + f.table + p.land) * LONG; }
  return f.k === 'rail' ? f.long * LONG + 4 : f.k === 'roller' ? f.count * f.gap : f.long;
}
/** @private Half the width on the mountain. */
const half = (t, f) => (f.k === 'jump' ? 6.5 : f.k === 'rail' ? Math.max(0.35, f.wide * 0.9) : f.k === 'roller' ? 6 : Math.min(t.width / 2 - 1, f.wide * 0.6 + 4));

/** @private Snow added above the run, `u` metres along the feature and `w` to one side. */
function rise(t, f, u, w) {
  if (f.k === 'jump') {
    const p = jumpParts(f, f.slope), x = u / LONG;
    return TALL * (x < 0 ? 0 : x <= p.ramp ? f.lip * (x / p.ramp) ** 2 : x <= p.ramp + f.table ? (x - p.ramp) * tan(f.slope) : Math.max(0, p.knuckle * (1 - (x - p.ramp - f.table) / p.land)));
  }
  if (f.k === 'roller') return TALL * f.high * (1 - Math.cos(u / f.gap * 6.2832)) / 2;
  if (f.k === 'rail') return u < 2 || u > span(t, f) - 2 ? 0 : TALL * f.high * (f.kinks ? 1 + 0.35 * Math.sin((u / span(t, f)) * Math.PI * (f.kinks + 1)) : 1);
  const h = half(t, f) - 4, flat = h * 0.45, a = Math.abs(w), ends = clamp(Math.min(u, f.long - u) / 10, 0, 1), top = f.wall * 1.4 * ends;
  if (a > h) return top * clamp((h + 4 - a) / 3, 0, 1);
  return a < flat ? 0 : top * (1 - Math.sqrt(1 - Math.min(1, ((a - flat) / (h - flat)) ** 2 * sin(f.steep))));
}

// ------------------------------------------------------------ flight
const G = 9.81;
/** @private Speed in m/s after `run` metres of slope from v0, with snow and air drag. */
const speedAt = (slope, run, v0) => { const K = 0.0022, e = Math.exp(-2 * K * run); return Math.sqrt(Math.max(0, G * (sin(slope) - 0.03 * cos(slope)) / K * (1 - e) + v0 * v0 * e)); };
/** @private Speed that lands x metres past the lip. */
const speedFor = (f, x) => Math.sqrt(G * x * x / (2 * cos(f.angle) ** 2 * (f.lip + x * tan(f.angle) + (x - f.table) * tan(f.landing))));
/** @private Where a rider comes down, for how long, and how hard, as an equal drop onto flat ground in metres. */
function fly(f, v) {
  const vx = v * cos(f.angle), a = G / (2 * vx * vx), up = tan(f.angle), L = tan(f.landing);
  let x = (up + Math.sqrt(up * up + 4 * a * f.lip)) / (2 * a), tilt = 0;
  if (x >= f.table) { x = (up + L + Math.sqrt(Math.max(0, (up + L) ** 2 + 4 * a * (f.lip - f.table * L)))) / (2 * a); tilt = f.landing; }
  const hit = vx * ((2 * a * x - up) * cos(tilt) - sin(tilt));
  return { x, a, up, air: x / vx, fall: hit * hit / (2 * G), zone: x < f.table ? 'short' : x > f.table * 3 ? 'long' : 'good' };
}

/** @private Try each slider a little both ways and name the one that softens the landing most. */
function soften(f) {
  const tries = [['landing', 3, 'Make the landing steeper.'], ['landing', -3, 'Make the landing gentler.'], ['angle', 3, 'Raise the lip angle.'], ['angle', -3, 'Lower the lip angle.'], ['table', -2, 'Shorten the gap.']];
  return tries.map(([k, by, say]) => { const q = { ...f, [k]: Math.max(2, f[k] + by) }; return [fly(q, speedFor(q, q.table * 1.7)).fall, say]; }).sort((a, b) => a[0] - b[0])[0][1];
}

// Work out everything about a run's features: speeds, difficulty, thrill, and how the line flows.
export function studyPark(t) {
  t.feats.sort((a, b) => a.at - b.at);
  let from = 0, v = 4;
  for (const f of t.feats) {
    f.slope = clamp(pitch(t, f.at + 10), 1, 45);
    const gap = Math.max(5, f.at - from), kind = FEATS[f.k];
    f.gap0 = gap;
    f.arrive = Math.min(speedAt(f.slope, Math.min(gap, 90), v), 24);
    f.fault = f.slope > kind.slope[1] ? 'Too steep here. Slide it to a gentler part of the run.' : f.slope < kind.slope[0] ? 'Too flat here. Slide it to a steeper part of the run.' : '';
    if (f.k === 'jump') {
      f.need = speedFor(f, f.table * 1.05); f.best = speedFor(f, f.table * 1.7); f.most = speedFor(f, f.table * 3);
      const ideal = fly(f, f.best), short = fly(f, f.need * 0.93);
      f.air = ideal.air; f.fall = ideal.fall;
      f.hard = 2.5 * ideal.air + 0.8 * ideal.fall + 0.6 * short.fall;
      f.thrill = Math.max(0, 3.5 * ideal.air * (1 - 0.25 * Math.max(0, f.need - f.arrive)));
      if (!f.fault && f.arrive < f.need) f.fault = 'Riders come up short. Close the gap, or give them a longer run-in.';
      else if (!f.fault && ideal.fall > 2.5) f.fault = `The landing is hard. ${soften(f)}`;
    } else if (f.k === 'rail') {
      f.hard = 1 + 0.3 * f.long + 1.5 * f.high + 1.5 * f.kinks + 3 * clamp((0.6 - f.wide) / 0.5, 0, 1); f.thrill = 1.5 + 0.35 * f.long + 1.2 * f.kinks + (f.wide < 0.2 ? 0.8 : 0);
    } else if (f.k === 'roller') { f.hard = 1 + f.high * 2; f.thrill = 1.5 + f.high * 1.6; } else {
      const get = Math.sqrt(2 * G * f.wall);
      f.air = 2 * Math.sqrt(2 * clamp(f.arrive ** 2 / (2 * G) - f.wall * 0.7, 0.2, f.wall * 0.7) / G); f.hard = 1.3 * f.wall; f.thrill = Math.min(10, 1 + 1.2 * f.wall) * clamp(f.arrive / (get * 0.75), 0.3, 1);
      if (!f.fault && f.wide + 10 > t.width) f.fault = 'Too wide for this run. Narrow the pipe, or widen the run.';
      else if (!f.fault && f.arrive < get * 0.6) f.fault = 'Riders are too slow for walls this high. Lower them, or start the pipe further down.';
    }
    f.hard = clamp(f.hard, 0.5, 10); f.thrill = clamp(f.thrill, 0, 10);
    from = f.at + span(t, f); v = f.fault ? 5 : Math.min(f.arrive, 14) * 0.85;
  }
  const n = t.feats.length;
  if (!n) { t.park = null; return; }
  const F = t.feats, good = F.filter((f) => !f.fault).length / n, gaps = F.slice(1).map((f) => f.gap0), even = gaps.length ? gaps.filter((g) => g > 22 && g < 110).length / gaps.length : 0.5;
  const kinds = new Set(F.map((f) => f.k)).size, builds = F.slice(1).every((f, i) => f.hard >= F[i].hard - 1.5) ? 1 : 0.3, range = Math.min(1, new Set(F.map((f) => (f.hard < 3.5 ? 0 : f.hard < 6 ? 1 : 2))).size / 3 + 0.2);
  const flow = 100 * (0.4 * even * good + 0.25 * Math.min(1, kinds / 3) + 0.2 * builds + 0.15 * good);
  const score = Math.round(0.4 * flow + 25 * range + 35 * Math.min(1, F.reduce((s, f) => s + f.thrill, 0) / 28));
  const tip = F.find((f) => f.fault) ? `${FEATS[F.find((f) => f.fault).k].name}: ${F.find((f) => f.fault).fault.replace(/^./, (c) => c.toLowerCase())}` : n < 3 ? 'Add more features so riders can link tricks.' : even < 0.99 ? 'Leave 80 to 350 ft between features so riders keep their speed.' : kinds < 3 ? 'Mix in a different kind of feature.' : builds < 1 ? 'Put the easiest feature first.' : range < 1 ? 'Add something for the riders you’re missing: an easy one, or a big one.' : 'This line rides well top to bottom.';
  t.park = { score, tip, word: flow > 85 ? 'Legendary' : flow > 65 ? 'Smooth' : flow > 45 ? 'Decent' : 'Choppy' };
}
export const signOf = (f) => (f.hard < 3.5 ? 'S' : f.hard < 6 ? 'M' : f.hard < 8.5 ? 'L' : 'XL');

// ------------------------------------------------------------ money
export function featPrice(f) {
  if (f.k === 'jump') return 1200 + f.table * f.table * 45 + f.lip * 900 + f.landing * 40;
  if (f.k === 'rail') return 1500 + f.long * 280 + f.kinks * 900;
  return f.k === 'roller' ? 600 + f.count * f.high * 650 : f.wall * f.wide * f.long * 11;
}
export const featUpkeep = (f) => ({ jump: 40 + f.table * 6, rail: 30, roller: 40, pipe: f.wall * f.long * 0.7 }[f.k]);

// ------------------------------------------------------------ placing
/** @private */
const fits = (t, at, long, skip) => at > 20 && at + long < t.length - 25 && !t.feats.some((q) => q !== skip && at < q.at + span(t, q) + 12 && at + long + 12 > q.at);
// Slide to the nearest free place to `at`, or null when the run is full.
export function settleFeat(t, f, at) {
  const long = span(t, f);
  for (let off = 0; off < t.length; off += 4) for (const q of [at + off, at - off]) if (fits(t, q, long, f)) return q;
  return null;
}
// A new feature, tuned to the spot: it goes where the pitch suits it, and a jump's gap is set to the speed riders will have.
export function newFeat(t, k) {
  const f = { k, ...FEATS[k].start }, [lo, hi] = FEATS[k].slope, last = t.feats[t.feats.length - 1], ideal = last ? last.at + span(t, last) + 50 : t.length * 0.2;
  let best = null, low = 1e9;
  if (k === 'pipe') f.wide = Math.min(f.wide, t.width - 12);
  for (let at = 24; at < t.length - 40; at += 6) {
    f.slope = clamp(pitch(t, at + 10), 1, 45);
    if (f.slope < lo + 1 || f.slope > hi - 2 || !fits(t, at, span(t, f))) continue;
    const c = Math.abs(at - ideal) + (at < ideal ? 60 : 0);
    if (c < low) { low = c; best = at; }
  }
  if (best === null) return null;
  f.at = best;
  if (k === 'jump') {
    const solo = { feats: [...t.feats, f] };
    const trial = () => { studyPark(Object.assign(Object.create(t), solo)); return f; };
    f.table = 10; f.lip = 1.4;
    while (trial().arrive < f.best && f.table > 4) { f.table -= 1; f.lip = Math.max(0.5, f.table * 0.14); f.lip = Math.round(f.lip * 10) / 10; }
    f.landing = Math.min(34, Math.max(f.landing, Math.round(f.slope) + 8));
  }
  return f;
}

// ------------------------------------------------------------ drawing
const SNOW = new T.Color('#f4f8fc'), DYE = new T.Color('#2f73d8'), METAL = new T.Color('#d93f12'), POST = new T.Color('#4a5560');
/** @private Snow shape as a draped grid. Blue dye marks the lip and the knuckle, as real crews spray it. */
function snowMesh(t, f) {
  const long = span(t, f), wide = half(t, f), nu = Math.ceil(long / 1.1), nw = f.k === 'pipe' ? 26 : 10, p = [], c = [], idx = [], j = f.k === 'jump' && jumpParts(f, f.slope);
  for (let a = 0; a <= nu; a++) for (let b = 0; b <= nw; b++) {
    const u = a / nu * long, w = (b / nw * 2 - 1) * wide, q = spot(t, f.at + u, w), edge = b === 0 || b === nw;
    p.push(q.x, heightAt(q.x, q.z) + (edge ? -0.6 : rise(t, f, u, w) + 0.12), q.z);
    const x = u / LONG, dye = j ? Math.abs(x - j.ramp + 0.5) < 0.6 || Math.abs(x - j.ramp - f.table) < 0.5 : f.k === 'pipe' && Math.abs(Math.abs(w) - (wide - 4)) < 0.5;
    const col = dye && !edge ? DYE : SNOW;
    c.push(col.r, col.g, col.b);
    if (a && b) { const k = a * (nw + 1) + b, m = k - nw - 1; idx.push(m - 1, k, m, m - 1, k - 1, k); }
  }
  return make(p, c, idx);
}
/** @private */
function railMesh(t, f) {
  const long = span(t, f), n = 12, wide = half(t, f), p = [], c = [], idx = [];
  const block = (d0, d1, w, y0, y1, col) => {
    const k = p.length / 3;
    for (const [d, y] of [[d0, y0], [d1, y1]]) for (const s of [-w, w]) { const q = spot(t, f.at + d, s), g = heightAt(q.x, q.z); p.push(q.x, g + y, q.z, q.x, g + (col === POST ? -0.5 : y - 0.45), q.z); c.push(col.r, col.g, col.b, col.r, col.g, col.b); }
    idx.push(k, k + 4, k + 2, k + 2, k + 4, k + 6, k + 1, k, k + 2, k + 1, k + 2, k + 3, k + 5, k + 6, k + 4, k + 5, k + 7, k + 6, k + 1, k + 4, k, k + 1, k + 5, k + 4, k + 2, k + 6, k + 3, k + 3, k + 6, k + 7);
  };
  const y = (d) => rise(t, f, clamp(d, 2.01, long - 2.01), 0);
  for (let i = 0; i < n; i++) { const a = 2 + (long - 4) * i / n, b = 2 + (long - 4) * (i + 1) / n; block(a, b, wide, y(a), y(b), METAL); }
  for (const q of [0.15, 0.5, 0.85]) { const d = 2 + (long - 4) * q; block(d - 0.25, d + 0.25, 0.25, y(d) - 0.4, y(d) - 0.4, POST); }
  return make(p, c, idx);
}
/** @private */
function make(p, c, idx) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new T.Mesh(g, parkSkin);
  m.castShadow = m.receiveShadow = true;
  return m;
}
const parkSkin = solid.clone();
parkSkin.side = T.DoubleSide; parkSkin.shadowSide = T.BackSide;

export function drawPark(t) {
  view.parks ||= new T.Group();
  view.scene.add(view.parks);
  if (t.parkMesh) { view.parks.remove(t.parkMesh); t.parkMesh.children.forEach((m) => m.geometry.dispose()); }
  studyPark(t);
  t.parkMesh = new T.Group();
  for (const f of t.feats) t.parkMesh.add(f.k === 'rail' ? railMesh(t, f) : snowMesh(t, f));
  view.parks.add(t.parkMesh);
}
export function drawParks(trails) {
  if (view.parks) { for (const g of [...view.parks.children]) { g.children.forEach((m) => m.geometry.dispose()); view.parks.remove(g); } }
  for (const t of trails) {
    t.parkMesh = null; t.feats ||= []; t.tally ||= { clean: 0, sketchy: 0, crash: 0 };
    // A run that was just made shorter pulls its features back onto it.
    for (const f of t.feats) { f.slope ||= 12; if (f.at + span(t, f) > t.length - 25) f.at = settleFeat(t, f, t.length - span(t, f) - 26) ?? Math.max(20, t.length - span(t, f) - 25); }
    drawPark(t);
  }
}

// ------------------------------------------------------------ riding
const BAND = [[0, 3.5], [1.5, 6.5], [3, 10]], WILD = [0.14, 0.09, 0.05], TOUGH = [1, 1.8, 3];   // by skill: difficulty they'll try, speed error, drop they can take
/** @private Will this skier hit it, and how will it go? */
function attempt(s, f, roll) {
  const go = s.test || (f.hard <= BAND[s.skill][1] && !f.fault.startsWith('Too') && roll() < (s.free ? 0.95 : f.hard < BAND[s.skill][0] ? 0.2 : 0.45));
  if (!go) return { f, go };
  if (f.k !== 'jump') { const clean = clamp(1.02 - 0.09 * Math.max(0, f.hard - [2, 5, 8][s.skill]), 0.2, 0.99), r = roll(); return { f, go, end: r < clean ? 'clean' : r < (1 + clean) / 2 ? 'sketchy' : 'crash' }; }
  const wobble = (roll() + roll() + roll() - 1.5) * 1.6, v = Math.min(f.arrive, f.best) * (1 + WILD[s.skill] * wobble), path = fly(f, Math.max(3, v)), drop = path.zone === 'long' ? Math.max(path.fall, 1.8) : path.fall;
  return { f, go, path, spin: s.skill ? Math.round(roll() * s.skill * 1.5) * Math.PI * 2 : 0, end: path.zone !== 'short' && drop <= TOUGH[s.skill] ? 'clean' : drop <= TOUGH[s.skill] * 1.6 ? 'sketchy' : 'crash' };
}
// Guide a skier through the features on a run. Returns null, or where to ski: side offset, height and spin.
export function ridePark(s, t, d, roll, done) {
  const f = t.feats.find((q) => d > q.at - 32 && d < q.at + span(t, q) + 3);
  if (!f) { s.hit = null; return null; }
  if (s.hit?.f !== f) s.hit = attempt(s, f, roll);
  const h = s.hit, u = d - f.at, side = s.id % 2 ? 1 : -1;
  // Everyone else keeps to the lane beside it.
  if (!h.go) return { off: side * Math.min(t.width / 2 - 2, Math.max(half(t, f) + 3, t.width / 2 - 5)), up: 0, spin: 0 };
  if (u < 0) return { off: 0, up: 0, spin: 0 };
  if (f.k === 'jump') {
    const p = jumpParts(f, f.slope), x = u / LONG - p.ramp;
    if (x > 0 && x < h.path.x) return { off: 0, up: TALL * Math.max(0, f.lip + x * (h.path.up + tan(f.slope)) - h.path.a * x * x), spin: h.spin * x / h.path.x, air: true };
    if (x >= h.path.x && !h.over) { h.over = true; done(h); }
    return { off: 0, up: rise(t, f, u, 0), spin: 0 };
  }
  if (!h.over && u > span(t, f) * 0.85) { h.over = true; done(h); }
  if (f.k === 'rail') return { off: 0, up: rise(t, f, u, 0), spin: u > 1 && u < span(t, f) - 1 ? 1.5 : 0 };
  if (f.k === 'roller') return { off: 0, up: rise(t, f, u, 0), spin: 0 };
  // In the pipe: wall to wall, with air off each lip.
  const reach = half(t, f) - 4, k = Math.sin(u / 14 * Math.PI), over = Math.max(0, Math.abs(k) - 0.86) / 0.14;
  return { off: k * reach, up: rise(t, f, u, k * reach * 0.98) + over * (2 + f.air * 3), spin: over * Math.PI * Math.sign(k), quick: true, air: over > 0 };
}

// A side view of a jump with a flight line for each kind of rider.
export function sideView(f) {
  if (f.k !== 'jump') return '';
  const p = jumpParts(f, f.slope), long = p.ramp + f.table + f.table * 2.4, S = 300 / long, y = (h) => (52 - h * S * 1.1).toFixed(1), x = (m) => (4 + m * S).toFixed(1), T0 = tan(f.landing);
  const down = (m) => -(m - f.table) * T0, end = f.table * 2.4;
  const arc = (v) => { const q = fly(f, v), a = []; for (let i = 0; i <= 14; i++) { const m = Math.min(end, q.x) * i / 14; a.push(`${x(p.ramp + m)},${y(f.lip + m * q.up - q.a * m * m)}`); } return [a.join(' '), q]; };
  const v = Math.min(f.arrive, f.best), lines = [[0.87, '#1f8a4c'], [0.95, '#1467c8'], [1, '#15191c']].map(([k, c]) => { const [pts, q] = arc(v * k); return `<polyline points="${pts}" fill="none" stroke="${c}" stroke-width="2" stroke-dasharray="${q.zone === 'short' ? '4 4' : 'none'}"/>`; }).join('');
  return `<svg class="flight" viewBox="0 0 308 ${Math.ceil(56 + end * T0 * S * 0.7)}" role="img" aria-label="Side view of the jump with three riders' flight lines"><path d="M${x(0)},${y(0)} Q${x(p.ramp * 0.6)},${y(0)} ${x(p.ramp)},${y(f.lip)} V${y(0)} H${x(p.ramp + f.table)} L${x(p.ramp + end)},${y(down(end))} V400 H4z" fill="#dfe8ef" stroke="#8fa3b0"/><path d="M${x(p.ramp)},${y(0)}H${x(p.ramp + f.table)}" stroke="#d93f12" stroke-width="3"/><path d="M${x(p.ramp + f.table)},${y(0)}L${x(p.ramp + end)},${y(down(end))}" stroke="#1f8a4c" stroke-width="3"/>${lines}</svg>`;
}
// One line on what riders will feel.
export function featText(f) {
  const mph = (v) => Math.round(v * 2.237);
  if (f.k === 'jump') return `Riders arrive at ${mph(f.arrive)} mph and need ${mph(f.need)} to ${mph(f.most)}. ${f.air.toFixed(1)} s of air, ${f.fall < 1.5 ? 'soft' : f.fall < 2.5 ? 'firm' : 'hard'} landing.`;
  if (f.k === 'pipe') return `${f.wall > 5.5 ? 'A superpipe. ' : ''}Riders arrive at ${mph(f.arrive)} mph for ${f.air.toFixed(1)} s of air off each wall.`;
  return f.k === 'rail' ? `${f.wide < 0.2 ? 'A thin rail for confident riders.' : f.wide > 0.8 ? 'A wide box, friendly to beginners.' : 'A box most riders can slide.'}` : `${f.high > 1 ? 'Big rollers that toss fast riders.' : 'Gentle rollers anyone can pump.'}`;
}
