// The living mountain. Every figure rides real chairs, waits in real lines and skis real runs.
// Each figure stands for FIG paying guests.
import * as T from '../vendor/three.js';
import { heightAt, clamp, lerp, rng } from './terrain.js';
import { state, ropeAt, spotAt, runsFrom, liftsNear, boardsAt, boardsMid } from './resort.js';
import { ridePark } from './park.js';
import { wayTo, doorOf, lineEnd, findRack, racks, onPath, tread } from './paths.js';
import { built, hasTalent, passShare, ridePrice, tramPrice, tramPull } from './economy.js';
import { skiable, loading, nightOn, closing, DUSK, patrol, clearPatrol, callPatrol, stepPatrol, parkCover, room, lanes, catAt, stepDayCats, clearDayCats } from './ops.js';
import { stepEvent, finished, perk, held, reserved, athletes, standsFor, live } from './events.js';
import { NAMES_OF_RIDERS, LIFTS, BUILDINGS, specOf, PLAZA } from './data.js';
import { FLEET, SKIS, JACKET_COLORS } from './models.js';
import { sampleCrowd, clearHeat, condition } from './lenses.js';
import { runOf, tooBig, bumpSize, bumpAt, dodge } from './runs.js';
import { broken } from './upkeep.js';
import { lots, findLot, busStop } from './arrive.js';
import { learning } from './areas.js';
import { controlled } from './weather.js';
import { bystanders } from './life.js';
import { planMeals, foodNear, lure, SKI_TO_EAT } from './meals.js';

export const FIG = 4;
export const crowd = { notes: {}, list: [], due: 0, joined: 0, scores: [], lineTime: 0, rides: 0, skied: 0, learned: 0, swept: false };
const rnd = rng(Date.now() & 65535);
const NAMES = NAMES_OF_RIDERS;
const SKILL = [[0.45, 0.4, 0.15], [0.32, 0.45, 0.23], [0.28, 0.44, 0.28], [0.25, 0.43, 0.32], [0.25, 0.43, 0.32], [0.25, 0.43, 0.32]];   // green, blue, black share by stage

// Change someone's mood. `about` files the reason under a topic and a place, for the Guests panel and the daily report.
const mood = (s, d, why, topic, item) => {
  s.mood = clamp(s.mood + d, 0, 100);
  if (why) s.thought = why;
  if (!topic) return;
  const id = `${topic}:${item?.name || item?.type || ''}`, n = crowd.notes[id] ||= { topic, item, say: why, guests: 0, felt: 0 };
  n.felt += d; n.say = why;
  if (!(s.said ||= new Set()).has(id)) { s.said.add(id); n.guests += FIG; }
};

export function clearCrowd() {
  Object.assign(crowd, { notes: {}, list: [], due: 0, joined: 0, scores: [], lineTime: 0, rides: 0, skied: 0, learned: 0, swept: false, sampled: 0 });
  clearHeat(); clearPatrol(); clearDayCats();
  for (const l of state.lifts) { l.queue = []; if (l.m) l.m.queue = []; l.chairs.forEach((c) => { c.riders = []; }); }
  for (const t of state.trails) { t.count = 0; t.hurt = 0; t.tally = { clean: 0, sketchy: 0, crash: 0 }; }
  for (const b of state.buildings) b.inside = b.served = 0;
}

/** @private A new guest walks in from the parking lot. */
function arrive(priceMood) {
  const all = lots(), q = findLot(all), lot = q ? q.b : PLAZA;
  if (q) q.b.parked = (q.b.parked || 0) + FIG;
  const odds = SKILL[state.stage], r = rnd() - (hasTalent('family') ? 0.07 : 0), skill = r < odds[0] ? 0 : r < odds[0] + odds[1] ? 1 : 2;
  const s = { id: crowd.joined, name: NAMES[(rnd() * NAMES.length) | 0], skill, mood: 68 + priceMood, runs: 0, food: 0, stay: 4 + (rnd() * 6 | 0), wait: 0, thought: 'Just got here. First chair, here I come.', free: rnd() < 0.1 + bestPark() / 500, phase: rnd() * 6, pace: 0.85 + rnd() * 0.35, x: lot.x + rnd() * 40 - 20, z: lot.z + rnd() * 20 - 10, y: 0, yaw: 0, roll: 0, lot: q };
  s.late = state.hour > 15 || rnd() < 0.12;           // happy to ski under the lights
  if (state.hour < 14.5 && rnd() < state.strolling) Object.assign(s, { stroll: true, off_: true, outs: 0, stay: 2 + (rnd() * 2 | 0), thought: 'No skis for me. Show me the fun stuff.' });
  crowd.list.push(s); crowd.joined++;
  cross(s, q, () => begin(s));
  return s;
}
/** @private From a far lot: a cabin over the road, a bus, or a long trudge. */
function cross(s, q, then) {
  if (!q || q.way === 'walk') return then();
  if (q.way === 'far') { mood(s, -5, 'It’s a long walk in from this parking lot.', 'far', q.b); return then(); }
  const [l, from, to] = q.link || [], at = from || doorOf(q.b), end = to || busStop();
  moveTo(s, at.x, at.z, 14, () => { s.mode = 'carried'; s.left = l ? l.len / LIFTS[l.type].speed : 14 + q.d / 22; s.end = end; s.then = () => { mood(s, l ? 2.5 : 0.5, l ? 'We floated in over the parking lot. What a start.' : 'The shuttle dropped us at the square.', l ? 'link' : '', l); then(); }; });
}
/** @private First stop: rentals for some, the lifts for the rest. */
function begin(s) {
  const shop = state.buildings.find((b) => specOf(b).rentals > (b.served || 0));
  if (shop && rnd() < 0.3 && !s.test && !s.stroll) { shop.served = (shop.served || 0) + FIG; walkTo(s, doorOf(shop), () => { state.today.rentals += 32 * FIG; toLift(s); }, shop, 11); } else toLift(s);
}

/** @private Walk or glide to a spot, then run `then`. */
function moveTo(s, x, z, speed, then, goal) { s.mode = 'move'; s.goal = goal; s.tx = x; s.tz = z; s.speed = speed; s.then = then; s.path = false; }
/** @private The same, but on foot: along the paths, around the buildings. */
function walkTo(s, p, then, goal, speed = 9) { moveTo(s, p.x, p.z, speed, then, goal); s.path = true; }

/** @private How well a run suits this skier. */
function fit(s, t) { if (t.style === 'hike' && (s.skill < 2 || hungry(s))) return 0.002; const d = Math.min(t.level, 2) - s.skill, f = (d === 0 ? 1 : d < 0 ? 0.45 : d === 1 ? 0.14 : 0.01) * (tooBig(t) ? 0.5 : t.style && t.style !== 'road' && s.skill && d <= 0 ? 1.4 : 1) * (t.sig ? 1.5 : 1) * (t.style === 'road' && s.skill ? 0.35 : 1); return t.park && s.free ? Math.max(f, 0.3) * (1 + t.park.score / 14) : f; }
/** @private The best park on the hill, which is what freestyle riders travel for. */
const bestPark = () => Math.max(0, ...state.trails.filter((t) => t.open && !t.dead && t.park).map((t) => t.park.score));
/** @private Open runs from where a lift, or its middle station, lets off. */
const usable = (q) => (q.starts || []).filter(skiable);
/** @private Every open run a lift can take someone to from where they board. */
const reachable = (q) => (q.l ? usable(q.l) : runsFrom(q).filter(skiable));

/** @private */
function pickBy(list, weight) {
  const w = list.map(weight);
  let r = rnd() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < list.length; i++) if ((r -= w[i]) <= 0) return list[i];
  return list[list.length - 1];
}

// Seconds to clear a lift's line. Carriers are evenly spaced around the loop.
export const lineWait = (l, q = l) => q.queue.length / LIFTS[l.type].seats * (l.len * 2 / l.chairs.length) / LIFTS[l.type].speed;
/** @private Beginners love a carpet, park riders lap a rope tow, and everyone else wants a chair. */
function appeal(s, l) {
  const def = LIFTS[l.type];
  if (def.tram) return 2.5 * tramPull();
  if (!def.surface) return 0.5 + Math.min(def.seats, 10) / 8;
  if (def.max < 300) return s.skill ? 0.03 : learning(l.x0, l.z0) && !s.taught ? 6 : 2.4;
  if (def.high) return s.free || state.wind > 0.6 ? 0.6 : 0.35;
  return s.free && usable(l).some((t) => t.park) ? 3 : s.skill ? 0.08 : 1;
}
/** @private With an event on, some guests take a seat in the stands for a while instead of lining up. */
function spectate(s) {
  const v = state.event;
  if (!v?.trail || s.fan || state.hour < v.from - (v.night ? 1.4 : 0.7) || state.hour > v.to - 0.5 || rnd() < 0.3) return false;
  const b = standsFor(v.trail).find((q) => (q.inside || 0) < specOf(q).fans / FIG && Math.hypot(q.x - s.x, q.z - s.z) < 900);
  if (!b) return false;
  b.inside = (b.inside || 0) + 1; s.table = b; s.fan = true;
  moveTo(s, b.x, b.z, 13, () => {
    if (!state.event || state.event.over) { b.inside--; s.table = null; return toLift(s); }     // they missed it
    s.mode = 'inside'; s.left = 150 + rnd() * 200; s.in = b;
  }, b);
  return true;
}
/** @private Most people leaving on the day of a concert stay in the square until the band is done. */
function gather(s) {
  const v = state.event;
  if (v?.kind !== 'concert' || v.over || s.fan || state.hour < v.from - 1.5 || s.mood < 30 || rnd() < 0.15) return false;
  const a = rnd() * 6.283, r = 10 + Math.sqrt(rnd()) * PLAZA.r;
  s.fan = true;
  walkTo(s, { x: PLAZA.x + Math.cos(a) * r, z: PLAZA.z + Math.sin(a) * r }, () => { s.mode = 'watch'; s.left = rnd() * 40; mood(s, 6, 'Live music in the snow. I’m staying for this.', 'show'); }, null, 12);
  return true;
}
/** @private The show is over. The stands empty over a few minutes, and most people make an afternoon of it. */
function letOut() {
  for (const s of crowd.list) {
    if (s.leaving || s.test) continue;
    s.stay = Math.max(s.stay, s.runs + 1) + 1;
    s.treat = s.fan || rnd() < 0.5;
    if (s.mode === 'inside' && s.in.type === 'stands') s.left = rnd() * 40;
  }
}
/** @private After an event: lunch, the shop or the bar, whichever has room. Then back to skiing. */
function treat(s) {
  if (!s.treat) return false;
  s.treat = false;
  const first = rnd(), order = first < 0.5 ? [eatOut, browse, visitBar] : first < 0.8 ? [browse, eatOut, visitBar] : [visitBar, eatOut, browse];
  return order.some((go) => go(s));
}
/** @private */
const eatOut = (s) => maybeEat(s, true);
/** @private A look round the shop, and something to take home. */
function browse(s) {
  const shop = state.buildings.find((b) => specOf(b).rentals && !broken(b) && (b.inside || 0) < specOf(b).rentals / 40 && Math.hypot(b.x - s.x, b.z - s.z) < 700);
  if (!shop) return false;
  shop.inside = (shop.inside || 0) + 1; s.table = shop;
  walkTo(s, doorOf(shop), () => { s.mode = 'inside'; s.left = 10 + rnd() * 12; s.in = shop; state.today.rentals += 26 * FIG; }, shop, 11);
  return true;
}
/** @private A turn on the ice, the tubes or the coaster, if one nearby has room. */
function play(s, far = 900) {
  const open = state.buildings.filter((b) => { const d = specOf(b); return d.play && !broken(b) && (b.visits || 0) < d.play && (b.inside || 0) < d.play / 40 && b.type !== s.last && Math.hypot(b.x - s.x, b.z - s.z) < far; });
  if (!open.length) return false;
  const b = open[(rnd() * open.length) | 0];
  b.inside = (b.inside || 0) + 1; b.visits = (b.visits || 0) + FIG; s.table = b; s.last = b.type;
  if (!s.stroll) s.off_ = true;
  walkTo(s, doorOf(b), () => { s.mode = 'inside'; s.left = 16 + rnd() * 12; s.in = b; state.today.fun += specOf(b).fee * FIG; }, b, 11);
  return true;
}
/** @private What someone without skis does next: something fun, lunch, a look round the shop, then home. */
function outing(s) {
  if (s.outs >= s.stay || state.hour > 15.8) return goHome(s);
  s.outs++;
  if (s.outs === 2 && eatOut(s)) return;
  if (play(s) || eatOut(s) || browse(s)) return;
  if (s.outs === 1) mood(s, -5, 'There isn’t much to do here if you don’t ski.', 'idle');
  goHome(s);
}
/** @private Lights, flags and a fire on the way are worth a smile. Each kind counts once for each guest. */
function notice(s) {
  for (const b of state.buildings) {
    const d = BUILDINGS[b.type];
    if (!d.cheer || s.seen?.has(b.type) || Math.hypot(b.x - s.x, b.z - s.z) > d.reach) continue;
    (s.seen ||= new Set()).add(b.type);
    mood(s, specOf(b).cheer * 0.6, 'This village looks lovely.', 'charm');
  }
}
/** @private A place in line at a middle station, clear of the cabins going by. */
const besideMid = (l, back, side) => { const m = l.m, out = l.gauge + 9 + side; return [m.x + m.nx * out - m.dx * back, m.z + m.nz * out - m.dz * back]; };
/** @private Choose a lift nearby: good runs off the top, short line at the bottom. */
function toLift(s, reach = 420, onSnow = false) {
  if (spectate(s) || treat(s)) return;
  if (s.stroll) return outing(s);
  if (s.runs && !s.last && !s.test && !hungry(s) && rnd() < 0.05 && play(s, 260)) return;
  // Places to board: the bottom of a lift, or a middle station they've skied down to.
  const far = s.runs ? reach : 900, lifts = liftsNear(s.x, s.z, far).filter(loading).flatMap((l) => [...(boardsAt(l, s.x, s.z, far) ? [l] : []), ...(s.runs && boardsMid(l, s.x, s.z) ? [l.m] : [])]).filter((q) => reachable(q).length);
  if (!lifts.length || (state.hour > 15.5 && !(s.late && nightOn())) || s.runs >= s.stay) return goHome(s);
  const q = pickBy(lifts, (p) => Math.max(...reachable(p).map((t) => fit(s, t))) / (1 + lineWait(p.l || p, p) * 0.065) ** 2 * appeal(s, p.l || p) * (hungry(s) ? lure((p.l || p).meal) : 1)), l = q.l || q;
  // Faced with a very long line, many people get a coffee and try again later.
  if (lineWait(l, q) > 50 && rnd() < 0.6 && (browse(s) || eatOut(s) || play(s, 500))) return mood(s, -2, `The line at ${l.name} can wait. Coffee first.`, 'line', l);
  const join = () => { s.mode = 'queue'; s.lift = l; s.from = q; s.wait = 0; q.queue.push(s); };
  if (q === l.m) moveTo(s, ...besideMid(l, 0, 0), 13, join, l); else if (onSnow) moveTo(s, l.x0 - l.dx * 16, l.z0 - l.dz * 16, 13, join, l); else walkTo(s, lineEnd(l), join, l, 11);
}

/** @private One drink before the drive home, if a bar in the village has room. */
function visitBar(s) {
  s.partied = true;
  const bar = state.buildings.find((b) => specOf(b).apres && !broken(b) && Math.hypot(b.x - s.x, b.z - s.z) < 500 && (b.inside || 0) < specOf(b).seats / FIG);
  if (!bar) return false;
  bar.inside = (bar.inside || 0) + 1; s.table = bar;
  walkTo(s, doorOf(bar), () => { s.mode = 'inside'; s.left = 20 + rnd() * 20; s.in = bar; state.today.apres += specOf(bar).apres * FIG; }, bar);
  return true;
}
/** @private */
function goHome(s) {
  if (s.leaving || gather(s) || (state.event?.night && spectate(s))) return;
  if (!s.partied && s.mood > 35 && rnd() < 0.35 && visitBar(s)) return;
  s.leaving = true;
  if (built('skybridge')) s.mood = Math.min(100, s.mood + 5);
  crowd.scores.push(s.mood);
  s.thought = s.mood > 72 ? 'Best day this winter. Booking again tonight.' : s.mood > 50 ? 'Good day. My legs are done.' : 'Not sure that was worth the money.';
  const lot = s.lot && state.buildings.includes(s.lot.b) ? s.lot.b : PLAZA, ride = s.lot?.way === 'link' ? s.lot.link[2] : s.lot?.way === 'bus' ? busStop() : null;
  if (ride) return walkTo(s, ride, () => { s.mode = 'gone'; }, null, 15);
  walkTo(s, lot === PLAZA ? lot : doorOf(lot), () => moveTo(s, lot.x + (s.id % 7) * 9 - 27, lot.z, 12, () => { s.mode = 'gone'; }), null, 15);
}

/** @private Two or three runs in, it's time for lunch. */
const hungry = (s) => !s.test && !s.racer && s.runs >= (s.id % 3 ? 2 : 3) + s.food * 5 && state.hour < (s.late && nightOn() ? 19.5 : 15.3);
/** @private Stop for food when hungry and there's a place right here with a seat. */
function maybeEat(s, treat, stops = foodNear(s.x, s.z)) {
  if (!stops.length || (!treat && !hungry(s))) return false;
  const free = stops.find((b) => (b.inside || 0) < specOf(b).seats / FIG);
  if (!free && treat) return false;
  if (!free) {
    // A full room once is no trouble. They take another run and try again before they complain.
    if (s.full === undefined) { s.full = s.runs; s.thought = 'The lodge is packed. One more run, then lunch.'; }
    else if (s.full !== s.runs) { s.full = s.runs; mood(s, -3, 'Still nowhere to sit for lunch.', 'seats', stops[0]); }
    return false;
  }
  free.inside = (free.inside || 0) + 1; s.food++; s.full = undefined;
  s.table = free;
  const eat = () => { s.mode = 'inside'; s.left = 14 + rnd() * 10; s.in = free; state.today.food += specOf(free).food * FIG * (1 + 0.15 * perk('spend')); };
  if (s.stroll) { walkTo(s, doorOf(free), eat, free); return true; }
  // Skis come off first. They look for the rack that makes the shortest walk.
  const door = doorOf(free), rack = findRack(s.x, s.z, free);
  if (rack) {
    rack.used++; s.rack = rack;
    moveTo(s, rack.x, rack.z + 2, 11, () => { s.off_ = true; walkTo(s, door, eat, free); }, free);
    if (Math.hypot(rack.x - door.x, rack.z - door.z) > 95) mood(s, -1.5, 'That’s a long walk in ski boots.', 'walk', free);
  } else {
    state.today.noRack = (state.today.noRack || 0) + FIG;
    mood(s, -3, 'Every ski rack is full. I left mine in the snow.', 'rack', free);
    s.dump = { x: door.x + (s.id % 5) * 2 - 14, z: door.z + 5 + (s.id % 3) };
    moveTo(s, s.dump.x, s.dump.z, 11, () => { s.off_ = true; walkTo(s, door, eat, free); }, free);
  }
  return true;
}

const SAID = { glade: (n) => `Just me and the trees on ${n}.`, mogul: (n) => `Perfect bumps on ${n}.`, bowl: (n) => `So much room to turn in ${n}.`, chute: (n) => `My knees are still shaking from ${n}.`, hike: (n) => `${n} was worth every step up.` };
/** @private */
function startRun(s, t, at = 0, fresh = !at) {
  s.mode = 'ski'; s.trail = t; s.at = at; s.part = 0; t.count++; t.passes = (t.passes || 0) + clamp(36 / state.base, 0.5, 1.6);   // thin cover wears out sooner
  s.off = 0;
  // Now and then someone gets hurt, more often when a run is too hard for them or skied off.
  const over = Math.min(t.level, 2) - s.skill, risk = 0.0015 + (over > 1 ? 0.05 : over === 1 ? 0.01 : 0) + (condition(t) === 3 ? 0.003 : 0) + (t.style ? 0.001 : 0);
  s.fall = !s.test && rnd() < risk * (t.netted ? 0.65 : 1) ? at + 4 + (rnd() * Math.max(1, t.line.length - at - 10) | 0) : -1;
  if (!fresh) return;
  const d = Math.min(t.level, 2) - s.skill;
  if (d > 1) mood(s, -7, `${t.name} is way over my head.`, 'hard', t);
  else if (d === 1) mood(s, -2, `${t.name} is a step up for me. Slow and steady.`);
  else if (d === 0) mood(s, 2.7, `${t.name} is exactly my kind of run.`, 'fit', t);
  else mood(s, 0.8, `Easy laps on ${t.name}.`);
  if (tooBig(t)) mood(s, -3, `The bumps on ${t.name} are as big as cars.`, 'bumps', t);
  else if (condition(t) === 3) mood(s, -3, `${t.name} is skied off.`, 'worn', t);
  else if (SAID[t.style] && d <= 0) mood(s, 1.8, SAID[t.style](t.name), t.style, t);
  // Some peaks are good at something.
  if (t.talent === 'family' && s.skill < 2) mood(s, 1.2, `${t.name} is just right for all of us.`); else if (t.talent === 'cruise' && t.smooth && d <= 0) mood(s, 1.2, `I could carve ${t.name} all day.`);
  if (!t.style && !t.smooth && s.skill < 2 && condition(t) === 2) mood(s, -1.8, `${t.name} wasn’t groomed last night.`, 'rough', t);
  if (t.sig && d <= 0) mood(s, 3.5, `${t.sig}! This is what I came for.`, 'sig', t);
  if (condition(t) === 0) mood(s, 2, `Powder on ${t.name}!`, 'powder', t);
}

/** @private Off a lift, at its top or its middle station `q`. */
function unload(s, l, q = l) {
  // Athletes warm up on the training run, if there is one from here.
  if (s.athlete) { const t = q.starts.find((r) => r.event && r.open && !r.dead); if (t) return startRun(s, t, q.entry.get(t) || 0); s.mode = 'gone'; return; }
  const lit = usable(q), runs = lit.length ? lit : q.starts.filter((t) => t.open && !t.dead && !controlled(t));   // the last riders up still ski down in the dusk
  if (q === l) { s.x = l.x1 + l.top.dx * 6; s.z = l.z1 + l.top.dz * 6; } else { s.x = q.x - q.nx * (l.gauge + 6); s.z = q.z - q.nz * (l.gauge + 6); }
  if (!runs.length) return goHome(s);
  if (s.skill === 0 && !s.taught) {
    s.taught = true;
    const fast = l.type === 'carpet' && state.trails.find((t) => t.open && t.level > 0 && t.line.some((p) => learning(...p)));
    if (l.type === 'carpet' && learning(l.x0, l.z0)) { crowd.learned++; if (fast) mood(s, -3, 'Fast skiers keep flying past us beginners.', 'fast', fast); else mood(s, 9, 'I can stop! I can turn! When can we come back?', 'taught', l); }
    else if (l.type === 'carpet') { crowd.learned += 0.4; mood(s, 4, `${l.name} is a good place to start.`, 'taught', l); }
    else if (!state.lifts.some((q) => q.type === 'carpet' && q.open)) mood(s, -3, 'I’d rather learn on a carpet than a chair.', 'learn', l);
  }
  if (maybeEat(s)) { s.after = q; return; }
  const t = pickBy(runs, (r) => fit(s, r) * (hungry(s) ? lure(r.meal[q.entry.get(r) || 0]) : 1) / (1 + r.count * 260 / (r.length * room(r))));
  const at = q.entry.get(t) || 0;
  if (t.style === 'hike') { s.off_ = true; mood(s, 3, `Boots on the ridge to ${t.name}. Worth every step.`, 'hike', t); return moveTo(s, ...t.line[at], 5.5, () => { s.off_ = false; startRun(s, t, at, true); }, t); }
  moveTo(s, ...t.line[at], 11, () => startRun(s, t, at, true), t);
}

/** @private Whether a lift here would take someone anywhere. */
const leads = (l, s) => (boardsAt(l, s.x, s.z) ? runsFrom(l) : l.starts).some(skiable);
/** @private Glide across to the next run and keep going. */
function carryOn(s, runs, q) { const r = pickBy(runs, (t) => fit(s, t)), at = q.entry.get(r) || 0; moveTo(s, ...r.line[at], 13, () => startRun(s, r, at, true), r); }
/** @private Bottom of a run: join the next one, carry on from a summit, or head for a lift. */
function finishRun(s) {
  const t = s.trail;
  if (s.racer) {
    t.count--;
    finished(s.racer);
    // Torch bearers finish at the end of the day. Everyone else stays on as a guest, to watch, eat and ski.
    if (s.racer.torch) { s.racer = null; s.leaving = true; s.mode = 'gone'; return; }
    Object.assign(s, { racer: null, test: false, treat: true, stay: 3, thought: 'What a course. Now, lunch.' });
    return toLift(s);
  }
  if (s.athlete) { t.count--; s.mode = 'gone'; return; }
  t.count--; if (!s.patrol) crowd.skied++;
  if (t.count * 300 > t.length * room(t)) mood(s, -2, `${t.name} is packed.`, 'packed', t);
  if (s.patrol) { s.mode = 'gone'; return; }
  if (t.into && t.into.trail.open && t.into.trail.count * 330 > t.into.trail.length * room(t.into.trail)) mood(s, -1.4, `Too many people where ${t.name} joins ${t.into.trail.name}.`, 'merge', t.into.trail);
  if (t.into && t.into.trail.open) return startRun(s, t.into.trail, Math.max(1, t.into.at));
  const on = t.crest ? usable(t.crest).filter((q) => q !== t) : [];
  if (on.length) return carryOn(s, on, t.crest);
  // Runs that leave from the middle station or snow area this one ends at. Some ride up again instead, unless it's time to go down.
  const more = t.on ? usable(t.on) : [];
  if (more.length && (s.runs + 1 >= s.stay || state.hour > 15.4 || hungry(s) || rnd() < 0.5 || !liftsNear(s.x, s.z).some((l) => loading(l) && leads(l, s)))) return carryOn(s, more, t.on);
  s.runs++;
  if (maybeEat(s)) return;
  if (hungry(s) && t.meal[t.line.length - 1] > SKI_TO_EAT) mood(s, -4, 'Starving, and the closest lodge is a long way from here.', 'food', t);
  toLift(s, 420, true);
}

/** @private Carve down the line: turns sweep edge to edge, wider for beginners and tighter for experts. */
function ski(s, dt) {
  const t = s.trail, last = t.line.length - 1, i = Math.min(s.at, last - 1);
  const grade = clamp((t.y[i] - t.y[i + 1]) / (t.step[i + 1] || 6), 0, 1);
  const v = (10 + grade * 30 + s.skill * 3) * s.pace * runOf(t).pace * (s.racer && !s.racer.torch && !t.feats.length ? s.racer.fast : 1) / (1 + Math.min(0.7, t.count * 260 / (t.length * room(t))));
  s.phase += dt * v / (s.skill === 0 ? 15 : s.skill === 1 ? 12 : 8.5);
  s.part += v * dt;
  while (s.at < last && s.part >= t.step[s.at + 1]) {
    s.part -= t.step[s.at + 1]; s.at++;
    if (s.at === s.fall) return hurt(s, t);
    const f = !s.racer && t.forks.find((q) => q.at === s.at && skiable(q.trail));
    if (f && rnd() < 0.4 * fit(s, f.trail) * (hungry(s) && f.trail.meal[0] < t.meal[s.at] + 1 ? 2 : 1) + 0.03) { t.count--; return startRun(s, f.trail); }
    // A lodge beside the run: hungry skiers pull over, and carry on down from here afterward.
    const p = t.stops.find((q) => q.at === s.at);
    if (p && maybeEat(s, false, [p.b])) { t.count--; s.back = { t, at: s.at }; return; }
  }
  if (s.at >= last) return finishRun(s);
  const [ax, az] = t.line[s.at], [bx, bz] = t.line[s.at + 1], len = t.step[s.at + 1] || 1, k = s.part / len, dx = (bx - ax) / len, dz = (bz - az) / len;
  const cat = catAt(t), half = lanes(t) / 2, swing = (half - 5) * (t.style === 'mogul' ? 0.3 : s.skill === 2 ? 0.5 : 0.85), lane = Math.sin(s.id * 2.4) * (half - 4 - swing * 0.6) - (cat ? cat.side * half : 0) * 2;       // around the snowcat
  const park = t.feats.length ? ridePark(s, t, t.dist[s.at] + s.part, rnd, (h) => landed(s, t, h)) : null;
  if (park) s.off = lerp(s.off, park.off, Math.min(1, dt * (park.quick ? 12 : 3.5)));
  else { const aim = Math.sin(s.phase) * swing * 0.7 + lane * 0.5; s.off = lerp(s.off, t.rows ? dodge(t, t.dist[s.at] + s.part, aim) : aim, Math.min(1, dt * (t.rows ? 5 : 2.2))); }
  s.x = lerp(ax, bx, k) + dz * s.off; s.z = lerp(az, bz, k) - dx * s.off;
  s.y = heightAt(s.x, s.z) + (park?.up || 0) + (t.style === 'mogul' ? (1 + bumpAt(s.x, s.z)) * bumpSize(t) * 0.6 : 0);
  s.yaw = Math.atan2(dx, dz) + (park ? park.spin : Math.cos(s.phase) * 0.75);
  s.roll = park ? 0 : -Math.sin(s.phase) * 0.35;
}

/** @private How a trick ended, and what it did to their day. */
function landed(s, t, h) {
  const what = { jump: 'jump', rail: 'rail', roller: 'rollers', pipe: 'half pipe' }[h.f.k];
  if (s.racer) { if (h.end === 'crash') { s.racer.falls++; s.mode = 'down'; s.left = 4; } else s.racer.points += h.f.thrill * (h.end === 'clean' ? 1 : 0.5) * (0.8 + rnd() * 0.4); return; }
  t.tally[h.end]++;
  if (h.end === 'crash') { s.mode = 'down'; s.left = 5; mood(s, -4, `Ate it on the ${what} on ${t.name}.`, 'crash', t); }
  else mood(s, h.f.thrill * (h.end === 'clean' ? 0.4 : 0.1), h.end === 'clean' ? `Stomped the ${what} on ${t.name}!` : `Nearly lost it on the ${what}.`, h.end === 'clean' ? 'stomp' : 'wobble', t);
  if (s.test) return crowd.told?.(h);
  // Bigger features hurt more people, and more so without the patrol huts to keep them checked.
  const cover = parkCover(t), odds = (h.end === 'crash' ? 0.5 : 0.0006 * h.f.hard ** 2 * (h.end === 'sketchy' ? 3 : 1)) * (cover.have < cover.need ? 1.6 : 1);
  if (rnd() < odds) hurt(s, t);
}
/** @private Down and staying down until patrol arrives. */
function hurt(s, t) {
  s.mode = 'hurt'; t.count--; t.hurt = (t.hurt || 0) + 1;
  callPatrol(s);
}
/** @private Patrol brought them in, or nobody came. */
function treated(s, seconds, helped) {
  if (!helped) mood(s, -40, `I lay on ${s.trail.name} for ages and nobody came.`, 'hurt', s.trail);
  else if (seconds > 45) mood(s, -14, `Patrol took a long time to reach me on ${s.trail.name}.`, 'hurt', s.trail);
  else mood(s, -5, `Patrol got to me fast on ${s.trail.name}. Just a sprain.`);
  crowd.scores.push(s.mood);
  s.leaving = true; s.mode = 'gone';
}
/** @private Put a competitor in the start gate. */
function launch(t, racer) {
  const s = { id: racer.bib, name: racer.name, skill: racer.torch ? 1 : 2, mood: 80, runs: 0, food: 0, stay: 1, wait: 0, thought: 'Here we go.', free: true, test: true, racer, phase: racer.bib, pace: 1, x: t.line[0][0], z: t.line[0][1], y: 0, yaw: 0, roll: 0 };
  crowd.list.push(s); crowd.star = s;
  startRun(s, t, 1);
}
// Send someone down to try a feature right now.
export function sendRider(t, f, told) {
  const at = Math.max(0, t.dist.findIndex((d) => d > f.at - 60)), skill = f.hard < 3.5 ? 0 : f.hard < 6.5 ? 1 : 2, [x, z] = t.line[at];
  const s = { id: crowd.joined++, name: NAMES[(rnd() * NAMES.length) | 0], skill, mood: 70, runs: 0, food: 0, stay: 4, wait: 0, thought: 'Watch this.', free: true, test: true, phase: 0, pace: 1, x, z, y: 0, yaw: 0, roll: 0 };
  crowd.told = (h) => { s.test = false; crowd.told = null; told(s, h); };
  crowd.list.push(s);
  startRun(s, t, Math.max(1, at));
}

/** @private Put people on a chair or cabin from the station `q`, and settle where each will get off. */
function board(l, c, on, q) {
  // Every ride pays, and a happy guest is worth more than a grumpy one. Short surface lifts charge less, and a tram has its own ticket.
  const def = LIFTS[l.type], fare = def.tram ? tramPrice() : ridePrice(state.sold) * (def.fare || 1) * (1 - passShare()), here = q === l && l.m ? usable(l.m) : [], up = usable(l);
  for (const s of on) {
    s.mode = 'ride'; s.seat = c.riders.length; c.riders.push(s);
    if (l.bubble) mood(s, state.weather === 'snow' || state.wind > 0.5 ? 2 : 0.8, `Snug under the bubble on ${l.name}.`, 'comfy', l);
    if (l.heat) mood(s, 1.2, `Heated seats on ${l.name}. I could ride all day.`, 'comfy', l);
    if (s.athlete) { s.stop = l.starts.includes(state.event.trail) ? null : l.m; continue; }
    s.stop = here.length && !up.includes(pickBy([...up, ...here], (t) => fit(s, t))) ? l.m : null;
    crowd.rides++; crowd.lineTime += s.wait; state.today[def.tram ? 'tram' : 'tickets'] += FIG * fare * (0.4 + s.mood / 115);
  }
}

/** @private Chairs circle the rope. Passing the bottom loads the line, passing the top lets riders off. */
function runLift(l, dt) {
  const def = LIFTS[l.type], loop = l.len * 2, riding = l.chairs.some((c) => c.riders.length), move = (l.open || riding) && !state.night && state.hour < closing() - 0.2 ? def.speed * dt * (l.slowed ? 0.5 : 1) : 0;
  // A closed or reserved lift sends its line away and runs until everyone aboard is off.
  if (!l.open || held(l) || reserved(l)) for (const s of [...l.queue.splice(0), ...(l.m ? l.m.queue.splice(0) : [])]) toLift(s);
  for (const c of l.chairs) {
    const was = c.d;
    c.d += move;
    // Passing the middle station on the way up: some get off, and people waiting there take the room.
    if (l.m && was < l.m.d && c.d >= l.m.d) {
      const off = c.riders.filter((s) => s.stop === l.m && l.m.starts.some((t) => t.open && !t.dead));
      c.riders = c.riders.filter((s) => !off.includes(s));
      for (const s of off) unload(s, l, l.m);
      if (loading(l)) board(l, c, l.m.queue.splice(0, def.seats - c.riders.length), l.m);
    }
    if (was < l.len && c.d >= l.len) { for (const s of c.riders) unload(s, l); c.riders = []; }
    if (c.d >= loop) {
      c.d -= loop;
      // Seats are held back for people waiting further up, but never more than half.
      if (loading(l)) board(l, c, l.queue.splice(0, l.m ? Math.max(Math.ceil(def.seats / 2), def.seats - l.m.queue.length) : def.seats), l);
      else if (reserved(l) && l.open && !held(l)) { const all = athletes(l, def.seats); crowd.list.push(...all); board(l, c, all, l); }
    }
    const y = def.surface && !def.high ? 0 : c.d < l.len ? ropeAt(l, c.d) : ropeAt(l, loop - c.d);
    c.riders.forEach((s) => {
      const side = l.gauge + (def.cabin ? 0 : (s.seat - (def.seats - 1) / 2) * 1.25);
      [s.x, s.z, s.yaw] = spotAt(l, Math.min(c.d, l.len), side); s.y = def.surface ? heightAt(s.x, s.z) + 0.3 : y - 8.2;
      s.roll = 0;
    });
  }
  if (l.m) l.m.queue.forEach((s, i) => {
    const [x, z] = besideMid(l, ((i / 3) | 0) * 3.6, (i % 3) * 2.4), k = Math.min(1, dt * 3);
    s.x = lerp(s.x, x, k); s.z = lerp(s.z, z, k); s.y = heightAt(s.x, s.z); s.yaw = Math.atan2(l.m.dx, l.m.dz); s.roll = 0; s.wait += dt;
    if (s.wait > 14) mood(s, -0.17 * dt, `This line at ${l.name} isn’t moving.`, 'line', l);
  });
  l.queue.forEach((s, i) => {
    const wide = LIFTS[l.type].surface, col = i % 4 + ((i / 48) | 0) * 5, row = ((i % 48) / 4) | 0, back = (wide ? 9 : 19) + row * 3.6, side = (wide ? l.gauge : 0) + (col - 1.5) * 2.4;
    s.x = lerp(s.x, l.x0 - l.dx * back + l.nx * side, Math.min(1, dt * 3)); s.z = lerp(s.z, l.z0 - l.dz * back + l.nz * side, Math.min(1, dt * 3));
    s.y = heightAt(s.x, s.z); s.yaw = Math.atan2(l.dx, l.dz); s.roll = 0; s.wait += dt;
    if (s.wait > 14) mood(s, -0.17 * dt, `This line at ${l.name} isn’t moving.`, 'line', l);
  });
}

/** @private Skis back on. */
function gearUp(s) { s.off_ = !!s.stroll; s.rack = s.dump = null; }
/** @private After lunch: back to the run they came for, or to a lift. */
function backOut(s) {
  const l = s.after, r = l ? usable(l) : [], b = s.back;
  s.after = s.back = null;
  if (b && skiable(b.t) && b.at < b.t.line.length) return walkTo(s, { x: b.t.line[b.at][0], z: b.t.line[b.at][1] }, () => startRun(s, b.t, b.at), b.t, 11);
  if (!l) return toLift(s);
  if (!r.length) return goHome(s);
  const t = pickBy(r, (q) => fit(s, q)), at = l.entry.get(t) || 0;
  walkTo(s, { x: t.line[at][0], z: t.line[at][1] }, () => startRun(s, t, at, true), t, 11);
}

/** @private After closing, patrol skis every run to see that nobody is left out there. */
function sweep() {
  crowd.swept = true;
  if (!state.buildings.some((b) => b.type === 'patrol')) return;
  for (const t of state.trails.filter((q) => q.open && !q.dead && q.length > 300 && !q.lit)) for (let i = 0; i < 2; i++) {
    const s = { id: i * 4 + 1, name: 'Ski patrol', skill: 1, mood: 80, runs: 0, food: 9, stay: 0, wait: 0, thought: 'Last run of the day. Making sure everyone is down.', test: true, patrol: true, leaving: true, phase: i * 3, pace: 0.9, x: 0, z: 0, y: 0, yaw: 0, roll: 0 };
    crowd.list.push(s); startRun(s, t, 1);
  }
}

export function stepCrowd(dt, priceMood) {
  if (!crowd.swept && state.hour > DUSK + 0.7) sweep();
  if (!crowd.sampled || state.lifts.some((l) => l.meal === undefined) || state.trails.some((t) => t.meal?.length !== t.line.length)) planMeals();
  for (const r of racks()) r.used = r.held = 0;
  for (const s of crowd.list) if (s.rack) { s.rack.used++; if (s.off_) s.rack.held++; }
  while (crowd.due >= 1 && crowd.list.length < FLEET) { arrive(priceMood); crowd.due--; }
  for (const l of state.lifts) runLift(l, dt);
  stepPatrol(dt, treated); stepDayCats(dt);
  if (stepEvent(launch, crowd.list.some((s) => s.racer))) letOut();
  for (const s of crowd.list) {
    if (s.mode === 'ski') ski(s, dt);
    else if (s.mode === 'move') {
      const way = s.path && wayTo(s.x, s.z, s.tx, s.tz), wade = s.path && !onPath(s.x, s.z), go = s.speed * dt * (wade ? 0.55 : 1), side = way ? 0.9 + (s.id % 3) * 0.7 : 0;
      let dx = (way ? way[0] : s.tx) - s.x, dz = (way ? way[1] : s.tz) - s.z, d = Math.hypot(dx, dz) || 1;
      // Keep right, so people coming the other way have room.
      if (way) { const ex = -dz / d * side, ez = dx / d * side; dx += ex; dz += ez; d = Math.hypot(dx, dz) || 1; }
      if (!way && d <= go) { s.x = s.tx; s.z = s.tz; if (s.path) notice(s); s.then(); } else { s.x += dx / d * go; s.z += dz / d * go; s.yaw = Math.atan2(dx, dz); s.roll = 0; }
      s.y = heightAt(s.x, s.z);
      // Wading through the snow leaves footprints, and nobody likes it for long.
      if (wade) { const k = Math.round(s.x / 6) * 1e4 + Math.round(s.z / 6); if (k !== s.step) { s.step = k; tread(s.x, s.z); if (!s.leaving && (s.waded = (s.waded || 0) + 1) > 4) mood(s, -0.22, 'I’m up to my knees. Isn’t there a path?', 'path'); } }
    } else if (s.mode === 'carried') {
      if ((s.left -= dt) < 0) { s.x = s.end.x; s.z = s.end.z; s.then(); }
    } else if (s.mode === 'down') {
      s.roll = 1.4; s.y = heightAt(s.x, s.z);
      if ((s.left -= dt) < 0) { s.mode = 'ski'; s.roll = 0; }
    } else if (s.mode === 'watch') {
      s.y = heightAt(s.x, s.z) + (live() ? Math.abs(Math.sin(state.hour * 380 + s.phase)) * 1.2 : 0);
      if ((!state.event || state.event.over) && (s.left -= dt) < 0) goHome(s);
    } else if (s.mode === 'inside' && (s.left -= dt) < 0) {
      s.in.inside--; s.table = null;
      if (specOf(s.in).apres) { mood(s, 6, 'Good band, cold beer. Best part of the day.', 'warm', s.in); gearUp(s); if (s.stay > s.runs && state.hour < 15) toLift(s); else goHome(s); continue; }
      if (specOf(s.in).play) { mood(s, 8, { rink: 'I only fell over twice. Best hour of the trip.', tubing: 'Again! Again!', coaster: 'I screamed the whole way down.' }[s.in.type], 'fun', s.in); gearUp(s); toLift(s); continue; }
      if (specOf(s.in).rentals) { mood(s, 4, 'Found a hat to remember the day by.', 'warm', s.in); toLift(s); continue; }
      if (s.in.type === 'stands') { mood(s, 9, 'What a show! Best seat on the mountain.', 'show', s.in); toLift(s); continue; }
      mood(s, 7, 'Warm again. One more run.', 'warm', s.in);
      const pile = s.rack || s.dump;
      if (s.off_ && pile) walkTo(s, { x: pile.x, z: pile.z + 2 }, () => { gearUp(s); backOut(s); }, null); else { gearUp(s); backOut(s); }
    }
    if (state.hour > DUSK && s.mode === 'queue' && !loading(s.lift)) { s.from.queue.splice(s.from.queue.indexOf(s), 1); goHome(s); }
  }
  crowd.list = crowd.list.filter((s) => s.mode !== 'gone');
  crowd.sampled += dt;
  if (crowd.sampled > 0.8) { crowd.sampled = 0; sampleCrowd(crowd.list); }
}

// Something was removed: anyone using it, or on their way to it, finds another plan.
export function sendAway(item) {
  for (const s of crowd.list) {
    const using = (['ski', 'down', 'hurt'].includes(s.mode) && s.trail === item) || (['queue', 'ride'].includes(s.mode) && s.lift === item) || (s.mode === 'inside' && s.in === item) || (s.mode === 'move' && s.goal === item);
    if (s.racer && using) { s.racer = null; s.leaving = true; s.mode = 'gone'; continue; }
    if (s.after && (s.after.l || s.after) === item) s.after = null;
    if (s.back?.t === item) s.back = null;
    if (s.rack?.b === item) s.rack = null;             // their skis turn up at the door
    if (s.table === item) { if (s.mode === 'inside') item.inside = 0; s.table = null; gearUp(s); }
    if (using) { s.y = heightAt(s.x, s.z); toLift(s); }
  }
}

const o = new T.Object3D();
o.rotation.order = 'YXZ';
const FED_UP = new T.Color('#d93a2b'), OKAY = new T.Color('#e3a21a'), HAPPY = new T.Color('#2477c9'), tint = new T.Color();
const TORCH = new T.Color('#ff9a2e').multiplyScalar(3), BIB = new T.Color('#ffd21f'), PATROL_RED = new T.Color('#c8101c'), plank = new T.Color('#30383e');
export function drawCrowd(mesh, skis, byMood) {
  let n = 0, k = 0;
  const ski = (c) => { if (k < SKIS) { skis.setColorAt(k, c); skis.setMatrixAt(k++, o.matrix); } };
  for (const s of crowd.list) {
    if (n >= FLEET) break;
    if (s.mode === 'inside' || s.mode === 'carried' || (s.mode === 'ride' && LIFTS[s.lift.type].cabin)) continue;
    o.position.set(s.x, s.y, s.z); o.rotation.set(0, s.yaw, s.roll); o.scale.setScalar(1.25); o.updateMatrix();
    // A figure's place in the draw list changes all the time, so its colour goes with it.
    if (byMood) { const v = clamp((s.mood - 45) / 40, 0, 1); if (v < 0.5) tint.lerpColors(FED_UP, OKAY, v * 2); else tint.lerpColors(OKAY, HAPPY, v * 2 - 1); }
    if (s.racer || s.athlete || s.patrol) tint.copy(s.patrol ? PATROL_RED : s.racer?.torch ? TORCH : BIB);
    mesh.setColorAt(n, byMood || s.racer || s.athlete || s.patrol ? tint : JACKET_COLORS[s.id % JACKET_COLORS.length]);
    mesh.setMatrixAt(n++, o.matrix);
    if (!s.off_) ski(plank);
    if (s.off_ && s.dump) { o.position.set(s.dump.x, heightAt(s.dump.x, s.dump.z) + 2, s.dump.z); o.rotation.set(1.45, 0, 0); o.updateMatrix(); ski(JACKET_COLORS[s.id % JACKET_COLORS.length]); }
  }
  // Patrollers, in red.
  for (const c of patrol.calls) if (c.x !== undefined && n < FLEET) { o.position.set(c.x, heightAt(c.x, c.z), c.z); o.rotation.set(0, c.yaw || 0, 0); o.scale.setScalar(1.6); o.updateMatrix(); mesh.setColorAt(n, PATROL_RED); mesh.setMatrixAt(n++, o.matrix); ski(plank); }
  // Hosts, shovelers, lessons and children at play.
  for (const p of bystanders()) if (n < FLEET) { o.position.set(p.x, heightAt(p.x, p.z) + p.hop, p.z); o.rotation.set(0, p.yaw, 0); o.scale.setScalar(p.scale); o.updateMatrix(); mesh.setColorAt(n, p.color); mesh.setMatrixAt(n++, o.matrix); if (p.skis) ski(plank); }
  // Racked skis: a pair for each guest, leaning on the bars from one end to the other.
  for (const r of racks()) {
    const bars = r.open ? 3 : 1, long = r.open ? 14 : 8.4, each = Math.ceil(r.slots / 2 / bars);
    for (let i = 0; i < Math.min(r.held * 2, bars * each); i++) {
      const u = ((i / bars | 0) + 0.5) / each * long - long / 2, w = r.open ? (i % 3 - 1) * 3 : 0;
      o.position.set(r.x + u * Math.cos(r.rot) + w * Math.sin(r.rot), r.y + 1.9, r.z - u * Math.sin(r.rot) + w * Math.cos(r.rot)); o.rotation.set(1.4, r.rot, 0); o.scale.set(0.3, 1, 1); o.updateMatrix();
      ski(JACKET_COLORS[(i * 7 + 3) % JACKET_COLORS.length]);
    }
  }
  skis.count = k; skis.instanceMatrix.needsUpdate = skis.instanceColor.needsUpdate = true;
  mesh.count = n;
  mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
  o.scale.setScalar(1);
  for (const l of state.lifts) {
    const loop = l.len * 2;
    l.chairs.forEach((c, i) => {
      const up = c.d < l.len, d = up ? c.d : loop - c.d, side = l.gauge * (LIFTS[l.type].tram ? (i ? 1 : -1) : up ? 1 : -1);   // each tram cabin keeps to its own rope
      const [x, z, yaw] = spotAt(l, d, side);
      o.position.set(x, ropeAt(l, d) - (l.type === 'carpet' && !up ? 4 : 0), z); o.rotation.set(0, up ? yaw : yaw + Math.PI, 0); o.updateMatrix();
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
