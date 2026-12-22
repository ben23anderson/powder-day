// Kinds of run. An open run can be groomed flat, a mogul run grows bumps as people ski it, and a glade keeps some of its trees.
import { clamp, lerp, rng } from './terrain.js';
import { rate, state } from './resort.js';

// `step` is how much harder it skis than the same slope groomed, `cost` its price beside an open run's.
export const RUNS = {
  open: { name: 'Open run', note: 'Can be groomed', step: 0, cost: 1, pace: 1 },
  mogul: { name: 'Moguls', note: 'Bumps build up', step: 1, cost: 1, pace: 0.68 },
  glade: { name: 'Glade', note: 'Some trees stay', step: 1, cost: 0.5, pace: 0.75 }
};
export const runOf = (t) => RUNS[t.style || 'open'];
export const ratingOf = (steep, style) => Math.min(3, rate(steep) + RUNS[style || 'open'].step);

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
  const keep = { mogul: [0.85, 1], glade: [0.3, 0.7] }[t.style] || [0.5, 0.8];
  return (t.passes || 0) * keep[snowing ? 0 : 1];
}
// Whether what is left would put guests off in the morning.
export const roughAt = (t, passes) => wearOf(t, passes) > (t.style === 'mogul' ? HUGE : t.style === 'glade' ? 0.55 : 0.3);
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
