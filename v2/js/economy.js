// Money and progress. One price per lift ride, one daily profit and loss, one bank loan.
// Guests weigh your price against what the mountain offers. Their day sets your reputation,
// and your reputation sets how many come back.
import { state, countOf, openTrails } from './resort.js';
import { crowd, FIG, averageMood, clearCrowd } from './skiers.js';
import { LIFTS, BUILDINGS, STAGES } from './data.js';
import { FLEET } from './models.js';
import { featUpkeep } from './park.js';
import { clamp, rng } from './terrain.js';

const LINES = { tickets: 0, tram: 0, food: 0, lessons: 0, rooms: 0, lifts: 0, staff: 0, grooming: 0, snow: 0, upkeep: 0, interest: 0 };
export const COSTS = ['lifts', 'staff', 'grooming', 'snow', 'upkeep', 'interest'];
export const DAY_SPEED = 1 / 120;   // game hours per second at normal speed
const rnd = rng(42);

const RIDES = 4.25;                   // lift rides in a typical guest's day, which turns the worth of a day into a fair price per ride

export const loanLimit = () => [250000, 900000, 2500000, 5000000][state.stage];

/** @private How good the resort is: everything guests can ride, ski and use. It sets both the going rate and how many come. */
function worthOf() {
  let worth = 12;
  for (const l of state.lifts) if (l.open) worth += LIFTS[l.type].worth;
  for (const t of openTrails()) worth += (2.2 + (t.groom ? 0.5 : 0)) * Math.min(1, t.length / 600) + t.length / 900;
  worth += Math.max(0, ...openTrails().map((t) => (t.park ? t.park.score / 9 : 0)));
  // A second lodge or hotel adds less than the first.
  const seen = {};
  for (const b of state.buildings) { seen[b.type] = (seen[b.type] || 0) + 1; worth += BUILDINGS[b.type].worth / seen[b.type]; }
  return worth;
}

// What one lift ride here is worth to a guest, to the nearest quarter.
export const fairPrice = () => Math.max(1, Math.round(worthOf() * (0.6 + state.reputation / 125) / RIDES * 4) / 4);

// Prices are kept as a share of what's fair, so they rise by themselves as the resort gets better.
export const ridePrice = (markup = state.markup) => Math.max(0.25, Math.round(fairPrice() * markup * 4) / 4);
// A tram sells its own ticket, worth several ordinary rides.
export const fairTram = () => Math.round(fairPrice() * 3);
export const tramPrice = () => Math.round(fairTram() * state.tramMarkup);
// How keen guests are on something at its price: 1 when it's fair, close to nobody at double.
const keen = (markup) => 1.75 - 0.75 * markup ** 1.7;
export const tramPull = () => clamp(keen(state.tramMarkup), 0.01, 1.6);

export function parkingCap() { return state.buildings.reduce((n, b) => n + (BUILDINGS[b.type].cars || 0), 0); }

// Guests a day would bring at this price.
export function demand(weather = state.weather, date = state.date) {
  const pull = clamp(keen(state.markup), 0, 1.6);
  const sky = { clear: 1.05, cloud: 0.95, snow: 1.1 }[weather], weekend = [0, 6].includes(date.getDay()) ? 1.25 : 0.9;
  const want = STAGES[state.stage].market * worthOf() * (0.35 + state.reputation / 100) * pull * sky * weekend * clamp(openTrails().length / 3, 0, 1);
  return Math.round(Math.min(want, roomFor(), FLEET * FIG) / FIG) * FIG;
}
// Most guests who can get here in a day: those who park, and those who wake up here.
export const roomFor = () => parkingCap() + countOf('hotel') * 320;

export const priceMood = () => clamp((1 - state.markup) * 22, -16, 8);

export function openDay() {
  state.today = { ...LINES };
  state.expected = demand(); state.sold = state.markup;   // today's guests pay the rate they came for
  state.arrived = 0; state.hour = 8.5; state.night = false; state.stageUp = null;
  clearCrowd();
}

// Share of the day's guests who have arrived by an hour: a morning rush, then a trickle.
const arrivedBy = (hour) => clamp(1 - Math.exp(-Math.max(0, hour - 8.5) * 1.05), 0, 1);

export function stepEconomy(dt) {
  const before = state.hour;
  state.hour += dt * DAY_SPEED;
  if (state.hour < 14.5) {
    const n = state.expected * (arrivedBy(state.hour) - arrivedBy(before)) / arrivedBy(14.5);
    crowd.due += n / FIG;
    state.arrived += n;
    if (countOf('school')) state.today.lessons += n * [0.16, 0.13, 0.11, 0.1][state.stage] * 58;
  }
  const open = (state.hour - before) / 8;
  if (state.hour < 16.5) {
    for (const l of state.lifts) if (l.open) state.today.lifts += LIFTS[l.type].run * open;
    for (const b of state.buildings) state.today.upkeep += BUILDINGS[b.type].run * open;
  }
}

// Lifts have stopped: settle the bills, move the reputation, check the goals.
export function closeDay() {
  const t = state.today, km = openTrails().filter((r) => r.groom).reduce((s, r) => s + r.length, 0) / 1000, guests = Math.round(state.arrived);
  t.staff = 2200 + guests * [9, 22, 36, 62][state.stage];
  t.grooming = km * 620 + openTrails().reduce((s, r) => s + r.feats.reduce((n, f) => n + featUpkeep(f), 0), 0);
  t.snow = state.snowmaking ? 900 + openTrails().reduce((s, r) => s + r.length, 0) * 1.1 : 0;
  t.interest = state.debt * 0.0012;
  t.rooms = countOf('hotel') * BUILDINGS.hotel.beds * clamp(0.3 + state.reputation / 150, 0, 0.96) * [90, 120, 170, 240][state.stage];
  const profit = Object.entries(t).reduce((s, [k, v]) => s + (COSTS.includes(k) ? -v : v), 0), mood = averageMood();
  state.cash += profit;
  const shift = clamp((mood - state.reputation) * 0.16, -6, 5);
  const was = state.reputation;
  state.reputation = clamp(state.reputation + shift, 5, 99);
  state.bestGuests = Math.max(state.bestGuests, guests); state.bestProfit = Math.max(state.bestProfit, profit);
  state.last = { ...t, guests, profit, mood, was, wait: crowd.rides ? crowd.lineTime / crowd.rides * DAY_SPEED * 60 : 0, date: new Date(state.date) };
  if (state.stage < 3 && goals().every((g) => g.done)) { state.cash += STAGES[state.stage].grant; state.stageUp = STAGES[state.stage]; state.stage++; }
  state.last.notes = reasons();
  state.night = true;
  clearCrowd();
}

export function nextMorning() {
  // Overnight weather and what it does to the snow.
  if (state.weather === 'snow') { state.fresh = 5 + Math.round(rnd() * 6); state.base += state.fresh * 0.5; } else state.fresh = Math.max(0, state.fresh - 3);
  for (const t of state.trails) t.passes = t.groom || state.fresh > 4 ? 0 : (t.passes || 0) * 0.5;
  state.base = clamp(state.base - (state.weather === 'clear' ? 1.2 : 0.4) + (state.snowmaking ? 2 : 0), 8, 120);
  state.weather = state.tomorrow;
  state.tomorrow = ['clear', 'clear', 'cloud', 'snow', 'snow'][(rnd() * 5) | 0];
  state.date = new Date(state.date.getTime() + 864e5);
  state.dayNo++;
  openDay();
}

// What moved the crowd's mood most today, strongest first: { good, topic, item, say, guests, fix }.
const FIX = {
  line: (l) => (LIFTS[l.type].swift && state.stage ? 'Make it high-speed, add seats, or build another lift nearby.' : 'Build another lift nearby, or open more runs from other lifts.'),
  seats: () => 'Build another lodge or restaurant close by.', learn: () => 'Run a magic carpet up a short, gentle slope near the base, with an easy trail beside it.', food: () => 'Put food near where they ski. The food reach view shows the gaps.',
  hard: () => 'Give this lift an easier run down, or widen and bend this one so it’s gentler.', worn: () => 'Groom it, make snow, or open another run to share the load.',
  packed: () => 'Widen it, or cut a second run from the same lift.', walk: () => 'Place a ski rack closer to the door.', rack: () => 'Place a ski rack nearby.', crash: () => 'Open the park builder and check that feature’s landing.'
};
export function reasons() {
  return Object.values(crowd.notes).filter((n) => Math.abs(n.felt) > 6 && n.guests > FIG).map((n) => ({ ...n, good: n.felt > 0, fix: n.felt < 0 && FIX[n.topic]?.(n.item) })).sort((a, b) => Math.abs(b.felt) - Math.abs(a.felt));
}

export function goals() {
  const s = { openTrails: openTrails().filter((t) => t.length > 350).length, bestGuests: state.bestGuests, bestProfit: state.bestProfit, swift: state.lifts.filter((l) => LIFTS[l.type].slow).length, reputation: Math.round(state.reputation), debt: state.debt, count: countOf };
  return STAGES[state.stage].goals.map(([name, test]) => { const [have, need] = test(s); return { name, have, need, done: have >= need }; });
}
