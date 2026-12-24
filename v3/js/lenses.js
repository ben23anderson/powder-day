// Ways to read the mountain. Each lens paints a colour map that the snow shader lays over the ground.
import * as T from '../vendor/three.js';
import { N, CELL, HALF, V, alongLine, gradeAt, clamp } from './terrain.js';
import { view, heatOn } from './scene.js';
import { state, rate, mine } from './resort.js';
import { specOf } from './data.js';
import { groomPlan, patrolled } from './ops.js';
import { planMeals, SKI_TO_EAT } from './meals.js';
import { wearOf, tooBig, bumpWord, wild } from './runs.js';
import { sunAt, exposure, freshOn } from './weather.js';

export const LENSES = {
  map: { name: 'Trail map', note: 'Every run in its rating color', legend: [['#1f8a4c', 'Easier'], ['#1467c8', 'More difficult'], ['#15191c', 'Most difficult'], ['#d93f12', 'Closed']] },
  traffic: { name: 'Crowds', note: 'Where skiers bunch up', legend: [['#a9c6e3', 'Quiet'], ['#2477c9', 'Steady'], ['#e3a21a', 'Busy'], ['#d93a2b', 'Packed']] },
  mood: { name: 'Mood', note: 'Where people are happy or fed up', legend: [['#d93a2b', 'Fed up'], ['#e3a21a', 'Okay'], ['#2477c9', 'Happy']] },
  food: { name: 'Food', note: 'How much skiing until a meal', legend: [['#2477c9', 'Lunch is close'], ['#e9a63a', 'A run or two away'], ['#d93a2b', 'Too far']] },
  snow: { name: 'Snow', note: 'How each run is skiing today', legend: [['#2456c4', 'Powder'], ['#62bde6', 'Groomed'], ['#e3a21a', 'Packed'], ['#d93a2b', 'Skied off']] },
  groom: { name: 'Grooming', note: 'What the snowcats will cover tonight', legend: [['#2477c9', 'Groomed tonight'], ['#d93a2b', 'Out of reach or range'], ['#8a9396', 'Left natural'], ['#cfe0f2', 'Shed reach']] },
  patrol: { name: 'Patrol', note: 'Where help comes quickly', legend: [['#2477c9', 'Patrolled'], ['#d93a2b', 'No patrol nearby'], ['#cfe0f2', 'Hut reach']] },
  film: { name: 'TV cameras', note: 'What televised events would miss', legend: [['#2477c9', 'On camera'], ['#d93a2b', 'Not filmed'], ['#cfe0f2', 'Camera reach']] },
  sun: { name: 'Sun and wind', note: 'Shade keeps snow. Wind closes lifts on ridges', legend: [['#2477c9', 'Shade, keeps snow'], ['#e9b43a', 'Sun, loses snow'], ['#d93a2b', 'Exposed to wind']] },
  land: { name: 'Your land', note: 'Peaks you own, and those for sale', legend: [['#1f8a4c', 'Yours'], ['#8a9396', 'For sale']] },
  steep: { name: 'Steepness', note: 'Plan runs before you cut them', legend: [['#1f8a4c', 'Easier'], ['#1467c8', 'More difficult'], ['#15191c', 'Most difficult'], ['#d93a2b', 'Experts only']] }
};

let crowdAt = new Float32Array(0), moodAt = crowdAt;
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const RAMP = Object.fromEntries(Object.entries(LENSES).map(([k, l]) => [k, l.legend.map((s) => rgb(s[0]))]));

export function clearHeat() { crowdAt = new Float32Array(V * V); moodAt = new Float32Array(V * V); }

// Add where everyone is right now. Old readings fade, so the map shows the last minute or so.
export function sampleCrowd(list) {
  if (crowdAt.length !== V * V) clearHeat();
  for (let k = 0; k < crowdAt.length; k++) { crowdAt[k] *= 0.96; moodAt[k] *= 0.96; }
  for (const s of list) {
    if (s.mode !== 'ski' && s.mode !== 'queue') continue;
    const ci = Math.round((s.x + HALF) / CELL), cj = Math.round((s.z + HALF) / CELL);
    if (ci < 4 || cj < 4 || ci > N - 4 || cj > N - 4) continue;
    for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) {
      const w = 1 - Math.hypot(a, b) / 3.8;
      if (w > 0) { const k = (cj + b) * V + ci + a; crowdAt[k] += w; moodAt[k] += w * s.mood; }
    }
  }
}

// How a run is skiing: 0 powder, 1 groomed, 2 packed, 3 skied off.
export function condition(t) {
  const wear = wearOf(t);
  if (t.style === 'mogul') return tooBig(t) ? 3 : freshOn(t) > 4 ? 0 : wear > 0.2 ? 1 : 2;
  return wear > 0.55 ? 3 : wear > 0.25 ? 2 : freshOn(t) > 4 && !t.smooth ? 0 : t.smooth ? 1 : 2;
}
export const patrolledText = (t) => `${Math.round(patrolled(t) * 100)}% patrolled`;
export const conditionName = (t) => (t.style === 'mogul' ? bumpWord(t) : (t.style === 'glade' || wild(t)) && condition(t) === 2 ? (wearOf(t) > 0.25 ? 'Tracked out' : 'Soft snow') : LENSES.snow.legend[condition(t)][1]);

/** @private A colour part-way along a lens's scale, v from 0 to 1. */
function blend(ramp, v) {
  const f = clamp(v, 0, 0.999) * (ramp.length - 1), i = f | 0, a = ramp[i], b = ramp[i + 1], t = f - i;
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export function paintLens(lens) {
  if (!view.heat) {
    const data = new Uint8Array(V * V * 4), tex = new T.DataTexture(data, V, V);
    tex.magFilter = tex.minFilter = T.LinearFilter; tex.colorSpace = T.SRGBColorSpace;
    view.heat = { data, tex };
  }
  const { data, tex } = view.heat, on = !!lens && lens !== 'map';
  heatOn(tex, on);
  view.forest.visible = !['steep', 'sun'].includes(lens);           // trees would hide the slopes you are reading
  if (!on) return;
  const put = (k, c, a) => { data[k * 4] = c[0]; data[k * 4 + 1] = c[1]; data[k * 4 + 2] = c[2]; data[k * 4 + 3] = a; };
  const ramp = RAMP[lens];
  data.fill(0);
  if (lens === 'traffic' || lens === 'mood') {
    for (let k = 0; k < crowdAt.length; k++) if (crowdAt[k] > 0.25) {
      const v = lens === 'traffic' ? Math.sqrt(crowdAt[k] / 60) : (moodAt[k] / crowdAt[k] - 45) / 40;
      put(k, blend(ramp, v), clamp((crowdAt[k] - 0.25) * 200, 0, 235));
    }
  } else if (lens === 'steep') {
    for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
      const g = gradeAt(i * CELL - HALF, j * CELL - HALF);
      put(j * V + i, ramp[rate(g)], g < 0.06 ? 0 : 190);
    }
  } else if (lens === 'sun') {
    for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
      const x = i * CELL - HALF, z = j * CELL - HALF, s = sunAt(x, z), w = exposure(x, z);
      put(j * V + i, ramp[w > 0.55 ? 2 : s > 0 ? 1 : 0], w > 0.55 ? 200 : 50 + Math.abs(s) * 180);
    }
  } else if (lens === 'land') {
    for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) { const own = mine(i * CELL - HALF, j * CELL - HALF); put(j * V + i, ramp[own ? 0 : 1], own ? 95 : 130); }
  } else if (['groom', 'patrol', 'film'].includes(lens)) {
    const base = state.buildings.filter((b) => b.type === ({ groom: 'shed', patrol: 'patrol', film: 'camera' })[lens]), plan = groomPlan();
    const near = (k) => { const x = (k % V) * CELL - HALF, z = ((k / V) | 0) * CELL - HALF; return base.some((b) => Math.hypot(b.x - x, b.z - z) < specOf(b).reach); };
    for (let k = 0; k < V * V; k++) if (near(k)) put(k, ramp[ramp.length - 1], 110);
    for (const t of state.trails) {
      if (!t.cells) { t.cells = []; alongLine(t.line, t.width / 2, (k) => t.cells.push(k)); }
      for (const k of t.cells) put(k, ramp[lens !== 'groom' ? (near(k) ? 0 : 1) : plan.jobs.has(t) ? 0 : plan.missed.has(t) ? 1 : 2], t.open ? 225 : 70);
    }
  } else {
    if (lens === 'food') planMeals();
    const far = (m) => ramp[m > SKI_TO_EAT ? 2 : m > SKI_TO_EAT / 2 ? 1 : 0];
    for (const t of state.trails) {
      if (lens === 'food') { alongLine(t.line, t.width / 2, (k, _, at) => put(k, far(t.meal[Math.floor(at)]), t.open ? 225 : 70)); continue; }
      if (!t.cells) { t.cells = []; alongLine(t.line, t.width / 2, (k) => t.cells.push(k)); }
      const c = ramp[condition(t)];
      for (const k of t.cells) put(k, c, t.open ? 225 : 70);
    }
  }
  tex.needsUpdate = true;
}
