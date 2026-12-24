// Kinds of run. An open run can be groomed flat, a mogul run grows bumps as people ski it, a glade keeps some of its trees, and bowls, chutes and hike-to runs are left wild.
import { clamp, lerp, rng } from './terrain.js';
import { rate, state } from './resort.js';

// `step` is how much harder it skis than the same slope groomed, `least` the easiest rating it can have, and `cost` its price beside an open run's.
// `wild` runs follow the mountain as it is, with no earth moved and no snowcats. `widths` are the choices, middle one first.
export const RUNS = {
  open: { name: 'Groomed run', note: 'Smooth, for everyone', step: 0, least: 0, cost: 1, pace: 1, widths: [[36, 'Standard'], [26, 'Narrow'], [48, 'Boulevard']], grade: 0.24 },
  mogul: { name: 'Moguls', note: 'Bumps build up', step: 1, least: 1, cost: 1, pace: 0.68, widths: [[36, 'Standard'], [26, 'Narrow'], [48, 'Wide']], grade: 0.38 },
  glade: { name: 'Glade', note: 'Some trees stay', step: 1, least: 1, cost: 0.5, pace: 0.75, widths: [[36, 'Standard'], [26, 'Narrow'], [60, 'Wide']], grade: 0.34 },
  bowl: { name: 'Bowl', note: 'Wide open and deep in powder', step: 1, least: 1, cost: 0.2, pace: 0.9, wild: true, widths: [[80, 'Wide'], [60, 'Standard'], [120, 'Whole bowl']], grade: 0.42 },
  chute: { name: 'Chute', note: 'Steep and tight, between rocks', step: 1, least: 2, cost: 0.5, pace: 0.8, wild: true, widths: [[18, 'Standard'], [12, 'Tight'], [24, 'Wide']], grade: 0.8 },
  hike: { name: 'Hike-to', note: 'Climb from a lift to untracked snow', step: 1, least: 2, cost: 0.15, pace: 0.85, wild: true, widths: [[44, 'Standard'], [30, 'Narrow'], [70, 'Wide']], grade: 0.45 },
  road: { name: 'Cat road', note: 'A gentle way across to other runs', step: 0, least: 0, cost: 1.4, pace: 0.75, widths: [[12, 'Standard'], [9, 'Narrow'], [16, 'Wide']], grade: 0.09 }
};
export const wild = (t) => !!RUNS[t.style || 'open'].wild;
// Whether snowcats smooth it flat.
export const flat = (t) => !t.style || t.style === 'road';
export const runOf = (t) => RUNS[t.style || 'open'];
export const ratingOf = (steep, style) => clamp(rate(steep) + RUNS[style || 'open'].step, RUNS[style || 'open'].least, 3);

// ------------------------------------------------------------ wear and moguls
const HUGE = 1;                      // wear where good bumps turn into walls
const TRIM = 0.3;                    // what a snowcat leaves behind, so there is still something to ski
// How skied a run is, whatever its size. 0.55 is skied off on an open run.
export const wearOf = (t, passes = t.passes || 0) => passes * 36 / (t.length * t.width);
export const tooBig = (t) => t.style === 'mogul' && wearOf(t) > HUGE;
export const bumpSize = (t) => (t.style === 'mogul' ? clamp(wearOf(t) / HUGE, 0.12, 1.3) : 0);
// Passes left once a snowcat is done with it.
export const trimmed = (t) => (t.style === 'mogul' ? TRIM * t.length * t.width / 36 : 0);
export const bumpWord = (t) => (wearOf(t) > HUGE ? 'Bumps too big' : wearOf(t) > 0.2 ? 'Good bumps' : 'Bumps still forming');
// What a night leaves of the day's wear. Nothing smooths moguls but a snowcat, and trees shelter the snow in a glade.
export function overnight(t, snowing) {
  const keep = { mogul: [0.85, 1], glade: [0.3, 0.7], bowl: [0.2, 0.7], chute: [0.2, 0.7], hike: [0.1, 0.6] }[t.style] || [0.5, 0.8];
  return (t.passes || 0) * keep[snowing ? 0 : 1] * (1 + 0.15 * (t.sun || 0)) * (t.made > 6 ? 0.6 : 1);
}
// Whether what is left would put guests off in the morning.
export const roughAt = (t, passes) => wearOf(t, passes) > (t.style === 'mogul' ? HUGE : t.style === 'glade' || wild(t) ? 0.55 : 0.3);
// The height of the bumps under a skier, -1 to 1. The snow shader draws the same ones.
export const bumpAt = (x, z) => Math.sin(x * 0.9) * Math.sin(z * 0.9);

// ------------------------------------------------------------ glades
const ROW = 11, GAP = 12;            // metres between trees, down the run and across it
/** @private */
function spot(t, d, off) {
  let i = t.dist.findIndex((q) => q > d) - 1;
  if (i < 0) i = t.line.length - 2;
  const [ax, az] = t.line[i], [bx, bz] = t.line[i + 1], l = t.step[i + 1] || 1, k = (d - t.dist[i]) / l;
  return [lerp(ax, bx, k) + (bz - az) / l * off, lerp(az, bz, k) - (bx - ax) / l * off];
}
// Stand trees in every glade, in staggered rows with a way through. `free` says whether a spot is clear of lifts.
export function layGlades(free) {
  const all = [];
  for (const t of state.trails) {
    t.rows = null;
    if (t.style !== 'glade') continue;
    const rnd = rng(Math.round(t.length) * 7 + t.width), others = state.trails.filter((q) => q !== t), edge = t.width / 2 - 2;
    t.rows = Array.from({ length: Math.floor(t.length / ROW) }, (_, r) => {
      const row = [], d = r * ROW + 5;
      for (let off = -Math.ceil(edge / GAP) * GAP + (r % 2) * GAP / 2; off <= edge; off += GAP) {
        const at = d + (rnd() - 0.5) * 4, o = off + (rnd() - 0.5) * 3, size = 0.7 + rnd() * 0.5, skip = rnd() < 0.25;
        if (skip || Math.abs(o) > edge || at < 25 || at > t.length - 25) continue;
        const [x, z] = spot(t, at, o);
        if (!free(x, z) || others.some((q) => q.line.some((p) => Math.hypot(p[0] - x, p[1] - z) < q.width / 2 + 4))) continue;
        row.push({ at, off: o }); all.push([x, z, size, rnd()]);
      }
      return row;
    });
  }
  return all;
}
// Where a skier should aim to miss the next tree.
export function dodge(t, d, off) {
  const r = Math.floor(d / ROW);
  for (let k = r; k < r + 3; k++) for (const q of t.rows[k] || []) {
    if (q.at > d - 1 && q.at < d + 16 && Math.abs(off - q.off) < 4.5) return clamp(q.off + (off < q.off ? -5 : 5), -t.width / 2, t.width / 2);
  }
  return off;
}
