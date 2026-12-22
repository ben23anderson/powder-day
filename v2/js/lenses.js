// Ways to read the mountain. Each lens paints a colour map that the snow shader lays over the ground.
import * as T from '../vendor/three.js';
import { N, CELL, HALF, alongLine, gradeAt, clamp } from './terrain.js';
import { view, heatOn } from './scene.js';
import { state } from './resort.js';
import { BUILDINGS } from './data.js';

const V = N + 1;
export const FOOD_REACH = 240;       // metres a hungry skier will go for food

export const LENSES = {
  map: { name: 'Trail map', note: 'Every run in its rating color', legend: [['#1f8a4c', 'Easier'], ['#1467c8', 'More difficult'], ['#15191c', 'Most difficult'], ['#d93f12', 'Closed']] },
  traffic: { name: 'Traffic', note: 'Where skiers bunch up', legend: [['#7fa3cc', 'Quiet'], ['#2e9e5b', 'Steady'], ['#e3a21a', 'Busy'], ['#d93a2b', 'Packed']] },
  mood: { name: 'Mood', note: 'Where people are happy or fed up', legend: [['#d93a2b', 'Fed up'], ['#e3a21a', 'Okay'], ['#2e9e5b', 'Happy']] },
  food: { name: 'Food reach', note: 'Runs too far from a meal', legend: [['#e9a63a', 'Food nearby'], ['#d93a2b', 'Run with none nearby']] },
  snow: { name: 'Snow', note: 'How each run is skiing today', legend: [['#3b7be0', 'Powder'], ['#2e9e5b', 'Groomed'], ['#e3a21a', 'Packed'], ['#d93a2b', 'Skied off']] },
  steep: { name: 'Steepness', note: 'Plan runs before you cut them', legend: [['#1f8a4c', 'Easier'], ['#1467c8', 'More difficult'], ['#15191c', 'Most difficult'], ['#d93a2b', 'Experts only']] }
};

const crowdAt = new Float32Array(V * V), moodAt = new Float32Array(V * V);
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const RAMP = Object.fromEntries(Object.entries(LENSES).map(([k, l]) => [k, l.legend.map((s) => rgb(s[0]))]));

export function clearHeat() { crowdAt.fill(0); moodAt.fill(0); }

// Add where everyone is right now. Old readings fade, so the map shows the last minute or so.
export function sampleCrowd(list) {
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
  const wear = (t.passes || 0) * 36 / (t.length * t.width);
  return wear > 0.55 ? 3 : wear > 0.25 ? 2 : state.fresh > 4 && !t.groom ? 0 : t.groom ? 1 : 2;
}
export const conditionName = (t) => LENSES.snow.legend[condition(t)][1];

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
  view.forest.visible = lens !== 'steep';           // trees would hide the slopes you are reading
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
      put(j * V + i, ramp[g < 0.395 ? 0 : g < 0.475 ? 1 : g < 0.7 ? 2 : 3], g < 0.06 ? 0 : 190);
    }
  } else {
    const stops = state.buildings.filter((b) => BUILDINGS[b.type].food);
    const fed = (k) => { const x = (k % V) * CELL - HALF, z = ((k / V) | 0) * CELL - HALF; return stops.some((b) => Math.hypot(b.x - x, b.z - z) < FOOD_REACH); };
    if (lens === 'food') for (let k = 0; k < V * V; k++) if (fed(k)) put(k, ramp[0], 120);
    for (const t of state.trails) {
      if (!t.cells) { t.cells = []; alongLine(t.line, t.width / 2, (k) => t.cells.push(k)); }
      const c = ramp[condition(t)];
      for (const k of t.cells) put(k, lens === 'snow' ? c : ramp[fed(k) ? 0 : 1], t.open ? 225 : 70);
    }
  }
  tex.needsUpdate = true;
}
