// The living mountain. Every figure rides real chairs, waits in real lines and skis real runs.
// Each figure stands for FIG paying guests.
import * as T from '../vendor/three.js';
import { heightAt, clamp, lerp, rng } from './terrain.js';
import { state, ropeAt, liftsNear } from './resort.js';
import { ridePark } from './park.js';
import { LIFTS, BUILDINGS, PLAZA } from './data.js';
import { FLEET, JACKET_COLORS } from './models.js';
import { sampleCrowd, clearHeat, condition, FOOD_REACH } from './lenses.js';

export const FIG = 4;
export const crowd = { list: [], due: 0, joined: 0, scores: [], lineTime: 0, rides: 0, skied: 0 };
const rnd = rng(Date.now() & 65535);
const NAMES = ['Maya', 'Theo', 'Priya', 'Sam', 'Ingrid', 'Cole', 'June', 'Rafael', 'Hana', 'Otis', 'Freya', 'Dev', 'Lucia', 'Wes', 'Noor', 'Tess', 'Kai', 'Greta', 'Jonah', 'Mei', 'Arlo', 'Sofia', 'Bram', 'Edie'];
const SKILL = [[0.45, 0.4, 0.15], [0.32, 0.45, 0.23], [0.28, 0.44, 0.28], [0.25, 0.43, 0.32]];   // green, blue, black share by stage

const mood = (s, d, why) => { s.mood = clamp(s.mood + d, 0, 100); if (why) s.thought = why; };

export function clearCrowd() {
  Object.assign(crowd, { list: [], due: 0, joined: 0, scores: [], lineTime: 0, rides: 0, skied: 0, sampled: 0 });
  clearHeat();
  for (const l of state.lifts) { l.queue = []; l.chairs.forEach((c) => { c.riders = []; }); }
  for (const t of state.trails) { t.count = 0; t.tally = { clean: 0, sketchy: 0, crash: 0 }; }
  for (const b of state.buildings) b.inside = 0;
}

/** @private A new guest walks in from the parking lot. */
function arrive(priceMood) {
  const lots = state.buildings.filter((b) => b.type === 'parking'), lot = lots[(rnd() * lots.length) | 0] || PLAZA;
  const odds = SKILL[state.stage], r = rnd(), skill = r < odds[0] ? 0 : r < odds[0] + odds[1] ? 1 : 2;
  const s = { id: crowd.joined, name: NAMES[(rnd() * NAMES.length) | 0], skill, mood: 68 + priceMood, runs: 0, food: 0, stay: 3 + (rnd() * 5 | 0), wait: 0, thought: 'Just got here. First chair, here I come.', free: rnd() < 0.1 + bestPark() / 500, phase: rnd() * 6, pace: 0.85 + rnd() * 0.35, x: lot.x + rnd() * 40 - 20, z: lot.z + rnd() * 20 - 10, y: 0, yaw: 0, roll: 0 };
  crowd.list.push(s); crowd.joined++;
  toLift(s);
  return s;
}

/** @private Walk or glide to a spot, then run `then`. */
function moveTo(s, x, z, speed, then, goal) { s.mode = 'move'; s.goal = goal; s.tx = x; s.tz = z; s.speed = speed; s.then = then; }

/** @private How well a run suits this skier. */
function fit(s, t) { const d = Math.min(t.level, 2) - s.skill, f = d === 0 ? 1 : d < 0 ? 0.45 : d === 1 ? 0.14 : 0.01; return t.park && s.free ? Math.max(f, 0.3) * (1 + t.park.score / 14) : f; }
/** @private The best park on the hill, which is what freestyle riders travel for. */
const bestPark = () => Math.max(0, ...state.trails.filter((t) => t.open && !t.dead && t.park).map((t) => t.park.score));
/** @private */
const usable = (l) => (l.starts || []).filter((t) => t.open && !t.dead);

/** @private */
function pickBy(list, weight) {
  const w = list.map(weight);
  let r = rnd() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < list.length; i++) if ((r -= w[i]) <= 0) return list[i];
  return list[list.length - 1];
}

/** @private Choose a lift nearby: good runs off the top, short line at the bottom. */
function toLift(s, reach = 420) {
  const lifts = liftsNear(s.x, s.z, s.runs ? reach : 900).filter((l) => l.open && usable(l).length);
  if (!lifts.length || state.hour > 15.5 || s.runs >= s.stay) return goHome(s);
  const l = pickBy(lifts, (q) => Math.max(...usable(q).map((t) => fit(s, t))) / (1 + (q.queue.length / LIFTS[q.type].seats) * 0.22) ** 2 * (0.5 + LIFTS[q.type].seats / 8));
  moveTo(s, l.x0 - l.dx * 16, l.z0 - l.dz * 16, s.runs ? 13 : 11, () => { s.mode = 'queue'; s.lift = l; s.wait = 0; l.queue.push(s); }, l);
}

/** @private */
function goHome(s) {
  if (s.leaving) return;
  s.leaving = true;
  crowd.scores.push(s.mood);
  s.thought = s.mood > 72 ? 'Best day this winter. Booking again tonight.' : s.mood > 50 ? 'Good day. My legs are done.' : 'Not sure that was worth the ticket.';
  const lots = state.buildings.filter((b) => b.type === 'parking'), lot = lots[s.id % Math.max(1, lots.length)] || PLAZA;
  moveTo(s, lot.x, lot.z, 17, () => { s.mode = 'gone'; });
}

/** @private Stop for food when hungry and somewhere close has a seat. */
function maybeEat(s) {
  if (s.runs < 1 + s.food * 3 || state.hour > 15.3 || rnd() < 0.35) return false;
  const stops = state.buildings.filter((b) => BUILDINGS[b.type].food && Math.hypot(b.x - s.x, b.z - s.z) < FOOD_REACH);
  const free = stops.find((b) => (b.inside || 0) < BUILDINGS[b.type].seats / FIG);
  if (!free) { mood(s, stops.length ? -3 : -4, stops.length ? 'Nowhere to sit for lunch.' : 'Starving. Is there any food up here?'); return false; }
  free.inside = (free.inside || 0) + 1; s.food++;
  moveTo(s, free.x, free.z + 8, 10, () => { s.mode = 'inside'; s.left = 14 + rnd() * 10; s.in = free; state.today.food += BUILDINGS[free.type].food * FIG; }, free);
  return true;
}

/** @private */
function startRun(s, t, at = 0) {
  s.mode = 'ski'; s.trail = t; s.at = at; s.part = 0; t.count++; t.passes = (t.passes || 0) + clamp(36 / state.base, 0.5, 1.6);   // thin cover wears out sooner
  s.off = 0;
  if (at) return;
  const d = Math.min(t.level, 2) - s.skill;
  if (d > 1) mood(s, -7, `${t.name} is way over my head.`);
  else if (d === 1) mood(s, -2, `${t.name} is a step up for me. Slow and steady.`);
  else if (d === 0) mood(s, t.groom ? 3 : 2.4, `${t.name} is exactly my kind of run.`);
  else mood(s, 0.8, `Easy laps on ${t.name}.`);
  if (condition(t) === 3) mood(s, -1.5, `${t.name} is skied off.`);
  if (condition(t) === 0) mood(s, 2, `Powder on ${t.name}!`);
}

/** @private Off the top of a lift. */
function unload(s, l) {
  const runs = usable(l);
  s.x = l.x1 + l.dx * 6; s.z = l.z1 + l.dz * 6;
  if (!runs.length) return goHome(s);
  if (maybeEat(s)) { s.after = l; return; }
  const t = pickBy(runs, (r) => fit(s, r) / (1 + r.count * 260 / (r.length * r.width)));
  moveTo(s, ...t.line[0], 11, () => startRun(s, t), t);
}

/** @private Bottom of a run: join the next one, carry on from a summit, or head for a lift. */
function finishRun(s) {
  const t = s.trail;
  t.count--; crowd.skied++;
  if (t.count * 300 > t.length * t.width) mood(s, -2, `${t.name} is packed.`);
  if (t.into && t.into.trail.open) return startRun(s, t.into.trail, Math.max(1, t.into.at));
  if (t.crest && usable(t.crest).length) return startRun(s, pickBy(usable(t.crest), (r) => fit(s, r)));
  s.runs++;
  if (maybeEat(s)) return;
  toLift(s);
}

/** @private Carve down the line: turns sweep edge to edge, wider for beginners and tighter for experts. */
function ski(s, dt) {
  const t = s.trail, last = t.line.length - 1, i = Math.min(s.at, last - 1);
  const grade = clamp((t.y[i] - t.y[i + 1]) / (t.step[i + 1] || 6), 0, 1);
  const v = (10 + grade * 30 + s.skill * 3) * s.pace / (1 + Math.min(0.7, t.count * 260 / (t.length * t.width)));
  s.phase += dt * v / (s.skill === 0 ? 15 : s.skill === 1 ? 12 : 8.5);
  s.part += v * dt;
  while (s.at < last && s.part >= t.step[s.at + 1]) {
    s.part -= t.step[s.at + 1]; s.at++;
    const f = t.forks.find((q) => q.at === s.at && q.trail.open && !q.trail.dead);
    if (f && rnd() < 0.4 * fit(s, f.trail) + 0.03) { t.count--; return startRun(s, f.trail); }
  }
  if (s.at >= last) return finishRun(s);
  const [ax, az] = t.line[s.at], [bx, bz] = t.line[s.at + 1], len = t.step[s.at + 1] || 1, k = s.part / len, dx = (bx - ax) / len, dz = (bz - az) / len;
  const swing = (t.width / 2 - 5) * (s.skill === 2 ? 0.5 : 0.85), lane = Math.sin(s.id * 2.4) * (t.width / 2 - 4 - swing * 0.6);
  const park = t.feats.length ? ridePark(s, t, t.dist[s.at] + s.part, rnd, (h) => landed(s, t, h)) : null;
  if (park) s.off = lerp(s.off, park.off, Math.min(1, dt * (park.quick ? 12 : 3.5)));
  else s.off = lerp(s.off, Math.sin(s.phase) * swing * 0.7 + lane * 0.5, Math.min(1, dt * 2.2));
  s.x = lerp(ax, bx, k) + dz * s.off; s.z = lerp(az, bz, k) - dx * s.off;
  s.y = heightAt(s.x, s.z) + (park?.up || 0);
  s.yaw = Math.atan2(dx, dz) + (park ? park.spin : Math.cos(s.phase) * 0.75);
  s.roll = park ? 0 : -Math.sin(s.phase) * 0.35;
}

/** @private How a trick ended, and what it did to their day. */
function landed(s, t, h) {
  const what = { jump: 'jump', rail: 'rail', roller: 'rollers', pipe: 'half pipe' }[h.f.k];
  t.tally[h.end]++;
  if (h.end === 'crash') { s.mode = 'down'; s.left = 5; mood(s, -4, `Ate it on the ${what} on ${t.name}.`); }
  else mood(s, h.f.thrill * (h.end === 'clean' ? 0.4 : 0.1), h.end === 'clean' ? `Stomped the ${what} on ${t.name}!` : `Nearly lost it on the ${what}.`);
  if (s.test) crowd.told?.(h);
}
// Send someone down to try a feature right now.
export function sendRider(t, f, told) {
  const at = Math.max(0, t.dist.findIndex((d) => d > f.at - 60)), skill = f.hard < 3.5 ? 0 : f.hard < 6.5 ? 1 : 2, [x, z] = t.line[at];
  const s = { id: crowd.joined++, name: NAMES[(rnd() * NAMES.length) | 0], skill, mood: 70, runs: 0, food: 0, stay: 4, wait: 0, thought: 'Watch this.', free: true, test: true, phase: 0, pace: 1, x, z, y: 0, yaw: 0, roll: 0 };
  crowd.told = (h) => { s.test = false; crowd.told = null; told(s, h); };
  crowd.list.push(s);
  startRun(s, t, Math.max(1, at));
}

/** @private Chairs circle the rope. Passing the bottom loads the line, passing the top lets riders off. */
function runLift(l, dt) {
  const def = LIFTS[l.type], loop = l.len * 2, riding = l.chairs.some((c) => c.riders.length), move = (l.open || riding) && !state.night && state.hour < 18 ? def.speed * dt : 0;
  // A closed lift sends its line away and runs until everyone aboard is off.
  if (!l.open) for (const s of l.queue.splice(0)) toLift(s);
  for (const c of l.chairs) {
    const was = c.d;
    c.d += move;
    if (was < l.len && c.d >= l.len) { for (const s of c.riders) unload(s, l); c.riders = []; }
    if (c.d >= loop) {
      c.d -= loop;
      if (state.hour < 15.6 && l.open) c.riders = l.queue.splice(0, def.seats);
      c.riders.forEach((s, i) => { s.mode = 'ride'; s.seat = i; crowd.rides++; crowd.lineTime += s.wait; });
    }
    const y = c.d < l.len ? ropeAt(l, c.d) : ropeAt(l, loop - c.d);
    c.riders.forEach((s) => {
      const side = l.gauge + (l.type === 'gondola' ? 0 : (s.seat - (def.seats - 1) / 2) * 1.25);
      s.x = l.x0 + l.dx * c.d + l.nx * side; s.z = l.z0 + l.dz * c.d + l.nz * side; s.y = y - 5.7;
      s.yaw = Math.atan2(l.dx, l.dz); s.roll = 0;
    });
  }
  l.queue.forEach((s, i) => {
    const col = i % 4 + ((i / 48) | 0) * 5, row = ((i % 48) / 4) | 0, back = 9 + row * 3.6, side = l.gauge + (col - 1.5) * 2.4;
    s.x = lerp(s.x, l.x0 - l.dx * back + l.nx * side, Math.min(1, dt * 3)); s.z = lerp(s.z, l.z0 - l.dz * back + l.nz * side, Math.min(1, dt * 3));
    s.y = heightAt(s.x, s.z); s.yaw = Math.atan2(l.dx, l.dz); s.roll = 0; s.wait += dt;
    if (s.wait > 14) mood(s, -0.32 * dt, `This line at ${l.name} isn't moving.`);
  });
}

export function stepCrowd(dt, priceMood) {
  while (crowd.due >= 1 && crowd.list.length < FLEET) { arrive(priceMood); crowd.due--; }
  for (const l of state.lifts) runLift(l, dt);
  for (const s of crowd.list) {
    if (s.mode === 'ski') ski(s, dt);
    else if (s.mode === 'move') {
      const dx = s.tx - s.x, dz = s.tz - s.z, d = Math.hypot(dx, dz), go = s.speed * dt;
      if (d <= go) { s.x = s.tx; s.z = s.tz; s.then(); } else { s.x += dx / d * go; s.z += dz / d * go; s.yaw = Math.atan2(dx, dz); s.roll = 0; }
      s.y = heightAt(s.x, s.z);
    } else if (s.mode === 'down') {
      s.roll = 1.4; s.y = heightAt(s.x, s.z);
      if ((s.left -= dt) < 0) { s.mode = 'ski'; s.roll = 0; }
    } else if (s.mode === 'inside' && (s.left -= dt) < 0) {
      s.in.inside--; mood(s, 7, 'Warm again. One more run.');
      if (s.after) { const l = s.after; s.after = null; const r = usable(l); if (r.length) { const t = pickBy(r, (q) => fit(s, q)); moveTo(s, ...t.line[0], 11, () => startRun(s, t), t); } else goHome(s); } else toLift(s);
    }
    if (state.hour > 15.6 && s.mode === 'queue') { s.lift.queue.splice(s.lift.queue.indexOf(s), 1); goHome(s); }
  }
  crowd.list = crowd.list.filter((s) => s.mode !== 'gone');
  crowd.sampled += dt;
  if (crowd.sampled > 0.8) { crowd.sampled = 0; sampleCrowd(crowd.list); }
}

// Something was removed: anyone using it, or on their way to it, finds another plan.
export function sendAway(item) {
  for (const s of crowd.list) {
    const using = (['ski', 'down'].includes(s.mode) && s.trail === item) || (['queue', 'ride'].includes(s.mode) && s.lift === item) || (s.mode === 'inside' && s.in === item) || (s.mode === 'move' && s.goal === item);
    if (s.after === item) s.after = null;
    if (using) { s.y = heightAt(s.x, s.z); toLift(s); }
  }
}

const o = new T.Object3D();
o.rotation.order = 'YXZ';
const FED_UP = new T.Color('#d93a2b'), OKAY = new T.Color('#e3a21a'), HAPPY = new T.Color('#2e9e5b'), tint = new T.Color();
export function drawCrowd(mesh, byMood) {
  let n = 0;
  for (const s of crowd.list) {
    if (s.mode === 'inside' || (s.mode === 'ride' && s.lift.type === 'gondola')) continue;
    o.position.set(s.x, s.y, s.z); o.rotation.set(0, s.yaw, s.roll); o.scale.setScalar(1.25); o.updateMatrix();
    // A figure's place in the draw list changes all the time, so its colour goes with it.
    if (byMood) { const v = clamp((s.mood - 45) / 40, 0, 1); if (v < 0.5) tint.lerpColors(FED_UP, OKAY, v * 2); else tint.lerpColors(OKAY, HAPPY, v * 2 - 1); }
    mesh.setColorAt(n, byMood ? tint : JACKET_COLORS[s.id % JACKET_COLORS.length]);
    mesh.setMatrixAt(n++, o.matrix);
  }
  mesh.count = n;
  mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
  o.scale.setScalar(1);
  for (const l of state.lifts) {
    const loop = l.len * 2, yaw = Math.atan2(l.dx, l.dz);
    l.chairs.forEach((c, i) => {
      const up = c.d < l.len, d = up ? c.d : loop - c.d, side = l.gauge * (up ? 1 : -1);
      o.position.set(l.x0 + l.dx * d + l.nx * side, ropeAt(l, d), l.z0 + l.dz * d + l.nz * side); o.rotation.set(0, up ? yaw : yaw + Math.PI, 0); o.updateMatrix();
      l.mesh.setMatrixAt(i, o.matrix);
    });
    l.mesh.instanceMatrix.needsUpdate = true;
  }
}

export const onHill = () => crowd.list.filter((s) => !s.leaving).length * FIG;
export function averageMood() {
  const all = [...crowd.scores, ...crowd.list.filter((s) => !s.leaving).map((s) => s.mood)];
  return all.length ? all.reduce((a, b) => a + b, 0) / all.length : 70;
}
