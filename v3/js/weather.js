// Sun, wind, storms and snowmaking. Shade keeps snow and sun loses it, wind closes lifts on exposed ridges, and new snow
// shuts the steepest ground until patrol has made it safe.
import { state, talentAt, openTrails } from './resort.js';
import { heightAt, land, terrain, clamp } from './terrain.js';
import { LIFTS, specOf } from './data.js';
import { stormTeams } from './ops.js';

export const STORM = 6;              // inches overnight that close bowls and chutes for the morning
// How far a slope turns to the sun: 1 faces south and bakes, -1 faces north and stays cold.
export const sunAt = (x, z) => clamp((heightAt(x, z - 30, terrain.raw) - heightAt(x, z + 30, terrain.raw)) / 60 * 2.2, -1, 1);
// How far a spot stands out in the wind, 0 to 1: ridges and summits, not hollows and woods.
export function exposure(x, z) {
  const y = heightAt(x, z, terrain.raw);
  let around = 0;
  for (let i = 0; i < 8; i++) around += heightAt(x + Math.cos(i * 0.785) * 240, z + Math.sin(i * 0.785) * 240, terrain.raw) / 8;
  return clamp((y - around) / 75, 0, 1) * clamp(y / land.line, 0.3, 1);
}
export const liftExposed = (l) => (LIFTS[l.type].surface || talentAt(l.x1, l.z1) === 'storm' ? 0 : exposure(l.x1, l.z1));
// When an exposed lift can open on a day with this much wind, or 0 if it runs all day.
export const windHold = (l, wind) => { const push = wind * liftExposed(l); return push > 0.36 ? Math.min(14, 9 + push * 5) : 0; };

// ------------------------------------------------------------ snow on each run
// Inches of new snow left on a run: less in the sun, more in the shade or on a powder peak.
export const freshOn = (t) => state.fresh - Math.max(0, t.sun) * 3 - Math.min(0, t.sun) * 2 + (t.talent === 'powder' ? 2 : 0);
export const steepGround = (t) => ['bowl', 'chute', 'hike'].includes(t.style);
export const stormMorning = () => state.storm;
export const controlled = (t) => state.hour < (t.control || 0);

// Set the day's closures. `told` is called for each lift the wind is holding.
export function openMountain() {
  for (const l of state.lifts) { const until = state.calm ? 0 : windHold(l, state.wind); if (until && !l.hold) l.hold = [0, until]; }
  for (const t of state.trails) t.control = state.storm && steepGround(t) ? 8.7 + 4 / (1 + 0.4 * stormTeams(t)) : 0;
}
export function rollWeather(rnd) {
  state.storm = state.fresh >= STORM;
  state.wind = state.windNext; state.windNext = clamp(rnd() ** 1.7 * 1.05 + (state.tomorrow === 'snow' ? 0.18 : 0), 0, 1);
  state.cold = rnd() < 0.78;
}
export const windWord = (w) => (w > 0.75 ? 'Very windy' : w > 0.5 ? 'Windy' : w > 0.25 ? 'Breezy' : 'Calm');

// ------------------------------------------------------------ snowmaking
export const GUNS = 16;              // dollars a metre to line a run with snow guns
export const water = () => state.buildings.reduce((n, b) => n + (specOf(b).water || 0), 0);
// The runs tonight's water will cover, most worn first.
export function gunPlan() {
  let left = water();
  const on = openTrails().filter((t) => t.guns).sort((a, b) => (b.passes || 0) / b.length - (a.passes || 0) / a.length), done = [];
  for (const t of on) if (left >= t.length * 0.5) { left -= t.length; done.push(t); }
  return { done, dry: on.filter((t) => !done.includes(t)) };
}
export const gunBill = () => { const { done } = gunPlan(); return state.cold && done.length ? 700 + done.reduce((n, t) => n + t.length, 0) * 1.1 : 0; };
export function makeSnow() {
  const made = state.cold ? gunPlan().done : [];
  for (const t of state.trails) t.made = clamp((t.made || 0) - 2 + (made.includes(t) ? 8 : 0), 0, 30);
  return made;
}
