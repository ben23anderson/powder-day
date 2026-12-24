// Money and progress. One price per lift ride, one daily profit and loss, one bank loan.
// Guests weigh your price against what the mountain offers. Their day sets your reputation,
// and your reputation sets how many come back.
import { state, countOf, openTrails, peaksOpen, runsFrom } from './resort.js';
import { crowd, FIG, averageMood, clearCrowd } from './skiers.js';
import { LIFTS, BUILDINGS, specOf, STAGES, LAST } from './data.js';
import { FLEET } from './models.js';
import { featUpkeep } from './park.js';
import { CAT, LIGHTS, catCount, groomTonight, nightOn, nightShare, closing, patrol, patrolShare } from './ops.js';
import { hosted, bookedOn, EVENTS, openEvent, closeEvent, forecastTrouble, startTrouble, perk, medal } from './events.js';
import { mendTonight, wearDay, broken, charm } from './upkeep.js';
import { condition } from './lenses.js';
import { overnight, roughAt, trimmed } from './runs.js';
import { clamp, rng } from './terrain.js';

const LINES = { tickets: 0, tram: 0, food: 0, lessons: 0, rentals: 0, fun: 0, apres: 0, events: 0, rooms: 0, evening: 0, lifts: 0, staff: 0, grooming: 0, snow: 0, upkeep: 0, lights: 0, claims: 0, interest: 0 };
const LODGING = [90, 120, 170, 240, 270, 300];     // what a room earns a night, by chapter
export const COSTS = ['lifts', 'staff', 'grooming', 'snow', 'upkeep', 'lights', 'claims', 'interest'];
export const DAY_SPEED = 1 / 120;   // game hours per second at normal speed
const rnd = rng(42);

const RIDES = 4.25;                   // lift rides in a typical guest's day, which turns the worth of a day into a fair price per ride

export const loanLimit = () => [250000, 900000, 2500000, 5000000, 8000000, 12000000][state.stage];

/** @private How good the resort is: everything guests can ride, ski and use. It sets both the going rate and how many come. */
function worthOf() {
  let worth = 12;
  for (const l of state.lifts) if (l.open) worth += LIFTS[l.type].worth;
  for (const t of openTrails()) worth += (2 + (t.smooth ? 0.8 : 0) + (t.lit ? 1 : 0)) * (condition(t) === 3 ? 0.5 : 1) * Math.min(1, t.length / 600) + t.length / 900;
  worth += Math.max(0, ...openTrails().map((t) => (t.park ? t.park.score / 9 : 0)));
  for (const k of ['glade', 'mogul']) if (openTrails().some((t) => t.style === k)) worth += 1.5;      // something for everyone
  // A second lodge or hotel adds less than the first.
  const seen = {};
  for (const b of state.buildings.map((q) => { const d = specOf(q); return { ...d, worth: d.worth * charm(q) }; }).sort((p, q) => q.worth - p.worth)) { seen[b.tiers[0]] = (seen[b.tiers[0]] || 0) + 1; worth += b.worth / seen[b.tiers[0]]; }
  return worth;
}

/** @private A day on any hill is worth a fair bit, and everything you add lifts it. */
const goingRate = (worth) => 68 + 0.33 * worth;
// What one lift ride here is worth to a guest, to the nearest quarter.
export const fairPrice = () => Math.max(1, Math.round(goingRate(worthOf()) * (0.6 + state.reputation / 125) / RIDES * 4) / 4);

// Prices are kept as a share of what's fair, so they rise by themselves as the resort gets better.
export const ridePrice = (markup = state.markup) => Math.max(0.25, Math.round(fairPrice() * markup * 4) / 4);
// A tram sells its own ticket, worth several ordinary rides.
export const fairTram = () => Math.round(fairPrice() * 3);
export const tramPrice = () => Math.round(fairTram() * state.tramMarkup);
// How keen guests are on something at its price: 1 when it's fair, close to nobody at double.
const keen = (markup) => 1.75 - 0.75 * markup ** 1.7;
export const tramPull = () => clamp(keen(state.tramMarkup), 0.01, 1.6);

export function parkingCap() { return state.buildings.reduce((n, b) => n + (specOf(b).cars || 0), 0); }

/** @private Share of the open runs that start the day worn. Word gets round, and up to a quarter of guests stay home. */
const wornShare = () => openTrails().filter((t) => !t.smooth && roughAt(t, t.passes || 0)).length / Math.max(1, openTrails().length);

// Guests a day would bring at this price.
export function demand(weather = state.weather, date = state.date) {
  const pull = clamp(keen(state.markup), 0, 1.6);
  const show = bookedOn(state.season.day + Math.round((date - state.date) / 864e5));
  const sky = { clear: 1.05, cloud: 0.95, snow: 1.1 }[weather], weekend = [0, 6].includes(date.getDay()) ? 1.25 : 1;
  const dome = built('garden') && (weather !== 'clear' || weekend === 1) ? 1.15 : 1;
  const want = STAGES[state.stage].market * worthOf() * (0.35 + state.reputation / 100) * pull * sky * weekend * dome * (1 - 0.25 * wornShare()) * clamp(openTrails().length / 3, 0, 1) * (weekend > 1 ? 1 + 0.15 * perk('crowd') : 1) * (show && !show.off ? EVENTS[show.key].crowd : 1);
  return Math.round(Math.min(want, roomFor() * (show && !show.off ? EVENTS[show.key].crowd : 1), FLEET * FIG) / FIG) * FIG;
}
// A finished landmark gives its bonus for good.
export const built = (type) => state.buildings.some((b) => b.type === type && b.level > 2 && !b.due);
export const landmarks = () => state.buildings.filter((b) => BUILDINGS[b.type].site && b.level > 2 && !b.due).length;
/** @private Families who come for the tubing and the ice instead of the skiing: up to a quarter as many as the skiers. */
const families = (skiers) => Math.min(skiers * 0.25, state.buildings.reduce((n, b) => n + (specOf(b).play || 0), 0) * 0.35);
// Rooms to stay the night in.
export const rooms = () => state.buildings.reduce((n, b) => n + (specOf(b).beds || 0), 0);
// Most guests who can get here in a day: those who park, and those who wake up here.
export const roomFor = () => parkingCap() + rooms() * 1.8 + (built('station') ? BUILDINGS.station.trains : 0);
/** @private Share of the rooms that sell tonight. */
const filled = () => clamp(0.3 + state.reputation / 150, 0, 0.96);

export const priceMood = () => clamp((1 - state.markup) * 22, -16, 8);

export function openDay() {
  state.today = { ...LINES, worn: wornShare() };
  openEvent();
  const skiers = demand() * (state.late || 1), most = Math.max(skiers, Math.min(roomFor(), FLEET * FIG)), extra = Math.min(families(skiers), most - skiers * 0.9);
  state.expected = Math.min(most, skiers + extra); state.strolling = extra / Math.max(1, state.expected); state.sold = state.markup;   // today's guests pay the rate they came for
  for (const b of state.buildings) b.visits = 0;
  state.arrived = 0; state.nightGuests = 0; state.hour = 8.5; state.night = false; state.stageUp = null;
  clearCrowd();
}

// Share of the day's guests who have arrived by an hour: a morning rush, then a trickle.
const arrivedBy = (hour) => clamp(1 - Math.exp(-Math.max(0, hour - 8.5) * 1.05), 0, 1);

export const PER_GUEST = 8;
// Crews for the open lifts and the buildings, whoever turns up.
export const crewPay = () => state.lifts.reduce((n, l) => n + (l.open ? LIFTS[l.type].run : 0), 0) + state.buildings.reduce((n, b) => n + specOf(b).run, 0);
/** @private What a full day's staff costs, with a few more hands for each guest so far. */
const wages = () => (1000 + crewPay() + state.arrived * PER_GUEST) * (1 - 0.1 * perk('crew'));
/** @private Money in, less money out, so far today. */
const net = () => Object.keys(LINES).reduce((s, k) => s + (COSTS.includes(k) ? -state.today[k] : state.today[k]), 0);
/** @private Move what today has made since the last look into the bank, so cash climbs while the lifts turn. */
function bank() {
  const now = net();
  state.cash += now - (state.today.banked || 0);
  state.today.banked = now;
}

export function stepEconomy(dt) {
  const before = state.hour;
  state.hour += dt * DAY_SPEED;
  if (state.hour < 14.5) {
    const n = state.expected * (arrivedBy(state.hour) - arrivedBy(before)) / arrivedBy(14.5);
    crowd.due += n / FIG;
    state.arrived += n;
    state.taught = Math.min(state.arrived * [0.16, 0.13, 0.11, 0.1, 0.1, 0.1][state.stage], 0.25 * state.buildings.reduce((c, b) => c + (specOf(b).lessons || 0), 0)); state.today.lessons = state.taught * 58;
  }
  // The after-work crowd comes for the lit runs.
  if (nightOn() && state.hour > 15.5 && state.hour < 18.5) {
    const n = state.expected * nightShare() * (state.hour - before) / 3;
    crowd.due += n / FIG; state.arrived += n; state.nightGuests += n;
  }
  const open = (state.hour - before) / 8;
  if (state.hour < 16.5) {
    for (const l of state.lifts) if (l.open) state.today.lifts += LIFTS[l.type].run * open;
    for (const b of state.buildings) state.today.upkeep += specOf(b).run * open;
  } else if (state.hour < closing()) for (const l of state.lifts) if (l.open && runsFrom(l).some((t) => t.lit)) state.today.lifts += LIFTS[l.type].run * open;
  state.today.staff = wages() * clamp((state.hour - 8.5) / (closing() - 8.5), 0, 1);
  bank();
}

// What the village takes after dark. Guests staying the night go out, and some day guests stay on.
export function eveningOut() {
  const people = rooms() * filled() * 2 + state.arrived * 0.12, extra = 1 + state.buildings.reduce((n, b) => n + (specOf(b).draw || 0), 0) + (built('grand') ? 0.4 : 0);
  return Math.round(state.buildings.reduce((n, b) => { const d = specOf(b); return n + (d.eve && !broken(b) ? Math.min(d.eve, people * 0.45) * d.fee : 0); }, 0) * Math.min(extra, 2.2));
}

// Lifts have stopped: settle the bills, move the reputation, check the goals.
export function closeDay() {
  const t = state.today, lit = nightOn() ? openTrails().filter((r) => r.lit).length : 0, km = groomTonight() / 1000, guests = Math.round(state.arrived);
  t.staff = wages();
  const show = closeEvent(averageMood(), patrol.left);
  t.events = show ? show.pay + show.gate + show.stalls : 0;
  t.lights = lit * LIGHTS.run;
  t.claims = patrol.left * 2500;
  t.grooming = (t.midday || 0) + km * 500 + catCount() * CAT.run + openTrails().reduce((s, r) => s + r.feats.reduce((n, f) => n + featUpkeep(f), 0), 0);
  t.snow = state.snowmaking ? 900 + openTrails().reduce((s, r) => s + r.length, 0) * 1.1 : 0;
  t.interest = state.debt * 0.0012;
  t.rooms = rooms() * filled() * LODGING[state.stage] * (built('observatory') ? 1.25 : 1);
  t.evening = eveningOut();
  state.bestEvening = Math.max(state.bestEvening || 0, t.evening);
  const profit = net(), mood = averageMood();
  bank();
  // Word gets round about worn runs, and when someone is left lying on one.
  const shift = clamp((mood - 16 * (t.worn || 0) - state.reputation) * 0.16, -6, 5) - Math.min(2, patrol.left * 0.3);
  const was = state.reputation;
  state.reputation = clamp(state.reputation + (shift < 0 && built('museum') ? shift / 2 : shift) + (show ? show.fame : 0), 5, 99);
  state.bestGuests = Math.max(state.bestGuests, guests); state.bestProfit = Math.max(state.bestProfit, profit);
  state.last = { ...t, groomed: km, hurt: patrol.hurt, left: patrol.left, reply: patrol.waits.length ? patrol.waits.reduce((a, b) => a + b, 0) / patrol.waits.length * DAY_SPEED * 60 : 0, nightGuests: Math.round(state.nightGuests), guests, profit, mood, was, wait: crowd.rides ? crowd.lineTime / crowd.rides * DAY_SPEED * 60 : 0, date: new Date(state.date) };
  raiseLandmarks();
  state.last.mended = mendTonight();
  if (state.stage === LAST && !state.legend && goals().every((g) => g.done)) { state.legend = true; state.last.legend = true; }
  if (state.stage < LAST && goals().every((g) => g.done)) { state.cash += STAGES[state.stage].grant; state.stageUp = STAGES[state.stage]; state.stage++; }
  Object.assign(state.last, { notes: reasons(), show });
  Object.assign(state.season, { profit: state.season.profit + profit, guests: state.season.guests + guests, best: Math.max(state.season.best, profit) });
  forecastTrouble();
  state.night = true;
  clearCrowd();
}

/** @private Another night's work on every landmark going up. The report says which are ready for you. */
function raiseLandmarks() {
  state.last.raised = [];
  for (const b of state.buildings) if (b.due && !--b.due) state.last.raised.push(b.type);
}

/** @private The wear an ungroomed run still has in the morning. New snow hides about half of it. */
const leftOver = (t) => overnight(t, state.weather === 'snow');
// Runs no snowcat will reach tonight that will ski badly tomorrow.
export const wornTomorrow = () => openTrails().filter((t) => !t.smooth && t.style !== 'glade' && roughAt(t, leftOver(t)));
// What it costs to hire a snowcat for those runs, for one night.
export const hirePrice = (runs) => Math.round(runs.reduce((n, t) => n + t.length, 0) * 2.2 / 100) * 100;

export function nextMorning() {
  // Overnight weather and what it does to the snow.
  if (state.weather === 'snow') { state.fresh = 5 + Math.round(rnd() * 6); state.base += state.fresh * 0.5; } else state.fresh = Math.max(0, state.fresh - 3);
  for (const t of state.trails) t.passes = t.smooth ? trimmed(t) : leftOver(t);
  state.base = clamp(state.base - (state.weather === 'clear' ? 1.2 : 0.4) + (state.snowmaking ? 2 : 0), 8, 120);
  state.weather = state.tomorrow;
  state.tomorrow = ['clear', 'clear', 'cloud', 'snow', 'snow'][(rnd() * 5) | 0];
  state.date = new Date(state.date.getTime() + 864e5);
  state.dayNo++; state.season.day++;
  startTrouble(); wearDay();
  openDay();
}

// What moved the crowd's mood most today, strongest first: { good, topic, item, say, guests, fix }.
const FIX = {
  line: (l) => (LIFTS[l.type].swift && state.stage ? 'Make it high-speed, add seats, or build another lift nearby.' : 'Build another lift nearby, or open more runs from other lifts.'),
  seats: () => 'Build another lodge or restaurant close by.', learn: () => 'Run a magic carpet up a short, gentle slope near the base, with an easy trail beside it.', food: () => 'Put a lodge where runs end or a lift tops out, so guests pass it on their way. The Food view shows which runs are too far.',
  rough: () => 'Buy a snowcat, or build a shed within reach. The grooming view shows what gets covered.', hurt: () => 'Put a patrol hut within reach of this run. Big park features need more than one.',
  hard: () => 'Give this lift an easier run down, or widen and bend this one so it’s gentler.', worn: (t) => t.style === 'glade' ? 'Close it for a while and let it snow. A snowcat can’t get between the trees.' : 'Select it and send a snowcat out at midday, make snow, or open another run to share the load.',
  idle: () => 'Build an ice rink or a tubing hill in the village for guests who don’t ski.',
  bumps: () => 'Send a snowcat to cut the bumps back, or let the snowcats trim it at night.',
  packed: () => 'Widen it, or cut a second run from the same lift.', walk: () => 'Place a ski rack closer to the door.', rack: () => 'Place a ski rack nearby.', crash: () => 'Open the park builder and check that feature’s landing.'
};
export function reasons() {
  return Object.values(crowd.notes).filter((n) => Math.abs(n.felt) > 6 && n.guests > FIG).map((n) => ({ ...n, good: n.felt > 0, fix: n.felt < 0 && FIX[n.topic]?.(n.item) })).sort((a, b) => Math.abs(b.felt) - Math.abs(a.felt))
    .filter((n, i, all) => all.findIndex((m) => m.say === n.say) === i);   // the same words about two lifts read as a mistake
}

export function goals() {
  const s = { openTrails: openTrails().filter((t) => t.length > 350).length, bestGuests: state.bestGuests, bestProfit: state.bestProfit, swift: state.lifts.filter((l) => LIFTS[l.type].slow).length, reputation: Math.round(state.reputation), debt: state.debt, top: state.buildings.filter((b) => b.level > 2).length, cats: catCount(), patrolled: Math.round(patrolShare() * 100), lit: openTrails().filter((t) => t.lit).length, title: hosted('cup') ? 1 : 0, games: hosted('games') ? 1 : 0, gold: state.trophies.filter((t) => EVENTS[t.key].title && medal(t.score) === 'Gold').length, landmarks: landmarks(), bestEvening: state.bestEvening || 0, peaks: peaksOpen(), giant: state.owned.includes(0) ? 1 : 0, count: countOf };
  return STAGES[state.stage].goals.map(([name, test]) => { const [have, need] = test(s); return { name, have, need, done: have >= need }; });
}
