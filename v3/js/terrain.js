// Terrain: one height map in metres, grown from a seed. A mountain starts as a drawing of its ridge lines with peaks on
// them. The slopes fall away from those, water cuts valleys, and bowls and chutes are carved in. Whatever you build is
// then graded into it. `raw` is the untouched mountain. `h` is the mountain with every pad and trail cut into it.

export const SIZE = 3600;            // playable square, metres
export const N = 480;                // cells per side
export const CELL = SIZE / N;
export const HALF = SIZE / 2;
export const FAR_CELL = 120;         // backdrop mesh spacing; the playable edge blends to match it
export const V = N + 1;              // points per side
const nearest = new Float64Array(V * V), along = new Float64Array(V * V);   // scratch space for `alongLine`, reused by every call

export const terrain = { raw: new Float32Array(V * V), h: new Float32Array(V * V), ao: new Float32Array(V * V) };

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export function rng(seed) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ------------------------------------------------------------ which mountain this is
// The drawings. x runs east, z runs south, and heights are metres above the valley. A peak is [x, z, height], and a ridge
// is a line of them. A bowl is [x, z, radius, depth], and a chute is [top x, top z, foot x, foot z, half width, depth].
const PLANS = {
  hero: { name: 'One giant', like: 'A single great peak with smaller ones round it',
    peaks: [[-230, -330, 790], [860, -60, 480], [-1080, -170, 520], [1290, -760, 400]],
    ridges: [[[-1700, -330, 330], [-1080, -170, 520], [-640, -330, 430], [-230, -330, 790], [270, -330, 420], [560, -170, 395], [860, -60, 480], [1100, -400, 350], [1290, -760, 400], [1700, -900, 260]], [[-230, -330, 790], [-140, 60, 470], [-60, 420, 270], [-20, 720, 130]], [[-230, -330, 790], [-420, -760, 520], [-520, -1200, 330]], [[860, -60, 480], [900, 420, 250], [900, 800, 90]], [[-1080, -170, 520], [-860, 300, 300], [-760, 700, 120]], [[270, -330, 420], [430, -800, 300], [500, -1200, 200]]],
    bowls: [[-420, -110, 190, 70], [-20, -640, 260, 70], [600, -560, 270, 55], [-880, -640, 280, 60]], chutes: [[-215, -290, -90, 90, 15, 26], [-300, -310, -420, 10, 13, 22]] },
  wall: { name: 'Wall of peaks', like: 'Five summits along one high ridge',
    peaks: [[-480, -420, 690], [260, -520, 640], [-1240, -470, 560], [960, -330, 520], [1450, -520, 430]],
    ridges: [[[-1750, -560, 420], [-1240, -470, 560], [-860, -540, 480], [-480, -420, 690], [-110, -520, 540], [260, -520, 640], [620, -470, 440], [960, -330, 520], [1220, -470, 390], [1450, -520, 430], [1750, -600, 330]], [[-1240, -470, 560], [-1200, 100, 330], [-1240, 640, 120]], [[-480, -420, 690], [-560, 120, 380], [-520, 700, 130]], [[260, -520, 640], [230, 40, 390], [330, 620, 130]], [[960, -330, 520], [930, 220, 270], [980, 760, 80]], [[-480, -420, 690], [-560, -960, 400]], [[260, -520, 640], [330, -1050, 360]]],
    bowls: [[-160, -300, 200, 60], [600, -260, 230, 50], [-860, -280, 230, 55], [-130, -800, 330, 60]], chutes: [[250, -480, 330, -90, 14, 24], [-430, -380, -330, -30, 12, 20]] },
  back: { name: 'Back bowls', like: 'A long front side, with wide bowls behind the crest',
    peaks: [[-40, -20, 640], [160, -1330, 590], [820, 90, 570], [-940, 60, 560]],
    ridges: [[[-1750, 160, 430], [-940, 60, 560], [-500, 0, 535], [-40, -20, 640], [380, 40, 545], [820, 90, 570], [1300, 60, 480], [1750, 160, 400]], [[-940, 60, 560], [-900, 560, 330], [-960, 980, 90]], [[-40, -20, 640], [-160, 520, 370], [-260, 1000, 100]], [[380, 40, 545], [480, 560, 310], [440, 1000, 90]], [[820, 90, 570], [1040, 520, 310], [1240, 940, 90]], [[-500, 0, 535], [-560, -340, 380], [-520, -640, 200]], [[380, 40, 545], [430, -320, 385], [420, -640, 200]], [[1300, 60, 480], [1250, -330, 340], [1240, -640, 200]], [[-1400, -1250, 400], [-600, -1420, 500], [160, -1330, 590], [900, -1420, 490], [1700, -1300, 400]]],
    bowls: [[-60, -270, 330, 55], [860, -210, 330, 55], [-1000, -230, 320, 55], [120, 300, 180, 35]], chutes: [[790, 60, 740, -210, 13, 18], [-60, 20, -150, 330, 12, 18]] },
  shoe: { name: 'Horseshoe', like: 'Peaks that curve round the valley on three sides',
    peaks: [[30, -640, 730], [-810, -180, 610], [850, -230, 570], [960, 520, 390], [-840, 520, 400]],
    ridges: [[[-900, 1000, 170], [-840, 520, 400], [-870, 180, 420], [-810, -180, 610], [-540, -510, 520], [30, -640, 730], [500, -540, 510], [850, -230, 570], [930, 170, 400], [960, 520, 390], [990, 1000, 150]], [[30, -640, 730], [0, -140, 390], [30, 260, 190]], [[-810, -180, 610], [-1250, -300, 380], [-1700, -330, 230]], [[850, -230, 570], [1300, -330, 360], [1720, -380, 220]], [[30, -640, 730], [90, -1150, 410], [130, -1600, 220]], [[-810, -180, 610], [-430, 60, 340]], [[850, -230, 570], [480, 100, 310]]],
    bowls: [[-330, -330, 250, 60], [400, -300, 250, 60], [-380, -940, 330, 60], [560, -900, 320, 60]], chutes: [[0, -600, -60, -330, 14, 26], [-760, -150, -560, 60, 13, 22], [70, -600, 180, -350, 12, 20]] }
};
export const KINDS = Object.fromEntries(Object.entries(PLANS).map(([k, p]) => [k, { name: p.name, like: p.like }]));
const PEAK_NAMES = ['Mount Alder', 'Cinder Peak', 'Mount Hale', 'Sentinel Peak', 'Kestrel Peak', 'Lantern Peak', 'Mount Orrin', 'Wolverine Peak', 'Frost Horn', 'Cathedral Peak', 'Mount Tamsin', 'Hollow Horn', 'Badger Peak', 'Mount Ferro', 'Raven Peak', 'Bell Mountain', 'Little Sister', 'Ember Peak', 'Old Baldy', 'Marigold', 'The Anvil', 'Lookout Knob', 'Aspen Point', 'Blue Heaven'];
const BOWL_NAMES = ['Moonlight Bowl', 'China Bowl', 'Teacup', 'Sunrise Bowl', 'Lost Bowl', 'Siberia', 'Rendezvous Bowl', 'Silver Bowl', 'Hidden Bowl', 'Echo Bowl'], CHUTE_NAMES = ['The Needle', 'Corbel’s', 'The Big Gully', 'Keyhole', 'Tower Three', 'The Slot'];

// What each peak is best at. The biggest is always the giant, and the lowest suits families.
export const TALENTS = {
  giant: { name: 'The giant', note: 'Steep, famous and worth the wait. Experts and big crowds follow.' },
  family: { name: 'Family hill', note: 'Gentle slopes. More beginners and families come, and they stay happier.' },
  cruise: { name: 'Cruisers', note: 'Long, even slopes. Groomed runs please guests more here.' },
  storm: { name: 'Storm days', note: 'Thick forest and shelter. Wind and storms don’t close its lifts.' },
  powder: { name: 'Powder', note: 'Faces away from the sun, so fresh snow lasts longer.' }
};

// `line` is the height where trees stop, and `wood` shifts how dense they are.
export const land = {};
/** @private Points that a ridge and a peak share must move together, so each is moved by an amount read from its own place. */
const nudge = (x, z, seed) => { const r = rng(Math.imul(Math.round(x) * 7919 + Math.round(z), 2654435761) ^ seed); return [(r() - 0.5) * 210, (r() - 0.5) * 210, 0.92 + r() * 0.16]; };

// `d` is what a save keeps: { kind, seed, height, steep, trees }. The three sliders run from 0 to 1.
export function setLand(d) {
  const plan = PLANS[d.kind], rnd = rng(d.seed), flip = rnd() < 0.5 ? -1 : 1, wide = 0.93 + rnd() * 0.12, tall = lerp(0.78, 1.16, d.height);
  Object.assign(land, d, { si: Math.floor(rnd() * 9000) + 500, sj: Math.floor(rnd() * 9000) + 500 });
  const by = (x, z, near) => { const [a, b, k] = nudge(...near, d.seed); return [(x * wide + a) * flip, z + b, k]; };
  const point = ([x, z, y]) => { const [a, b, k] = by(x, z, [x, z]); return [a, b, y * k * tall]; };
  // Bowls and chutes move with the peak they hang from.
  const host = (x, z) => plan.peaks.reduce((a, b) => (Math.hypot(b[0] - x, b[1] - z) < Math.hypot(a[0] - x, a[1] - z) ? b : a));
  land.ridges = plan.ridges.map((r) => r.map(point));
  const names = pick(PEAK_NAMES, rnd), bowls = pick(BOWL_NAMES, rnd), chutes = pick(CHUTE_NAMES, rnd);
  land.bowls = plan.bowls.map(([x, z, r, deep], i) => { const [a, b] = by(x, z, host(x, z)); return { name: bowls[i], x: a, z: b, r, deep: deep * tall }; });
  land.chutes = plan.chutes.map(([x0, z0, x1, z1, w, deep], i) => { const h = host(x0, z0), [a, b] = by(x0, z0, h), [c, e] = by(x1, z1, h); return { name: chutes[i], x0: a, z0: b, x1: c, z1: e, w, deep }; });
  land.peaks = plan.peaks.map((p, i) => { const [x, z, y] = point(p); return { name: names[i], x, z, y }; }).sort((a, b) => b.y - a.y);
  const n = land.peaks.length, mid = ['storm', 'cruise', 'powder'];
  land.peaks.forEach((p, i) => { p.talent = i === 0 ? 'giant' : i === n - 1 ? 'family' : mid[i - 1]; });
  land.line = 300 + 230 * tall; land.wood = (d.trees - 0.5) * 0.36;
  land.peakName = land.peaks[0].name;
}
/** @private A list in a random order. */
const pick = (list, rnd) => list.map((v) => [rnd(), v]).sort((a, b) => a[0] - b[0]).map((e) => e[1]);

// Each peak owns the ground nearest to it.
export function peakAt(x, z) { let best = 0, near = 1e9; land.peaks.forEach((p, i) => { const d = Math.hypot(p.x - x, p.z - z); if (d < near) { near = d; best = i; } }); return best; }
// How strongly a spot belongs to the peak with a talent: 1 at its summit, 0 a kilometre off.
const pull = (talent, x, z) => { const p = land.peaks.find((q) => q.talent === talent); return p ? smooth(1000, 250, Math.hypot(p.x - x, p.z - z)) : 0; };
export const lineAt = (x, z) => land.line + 170 * pull('storm', x, z);

/** @private Repeatable random value for a lattice point. */
function hash(i, j) {
  i += land.si; j += land.sj;
  let n = Math.imul(i, 374761393) + Math.imul(j, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
export function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y);
  let u = x - i, v = y - j;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v);
}
/** @private Noise at several sizes at once. */
function layers(x, y, n = 4) { let s = 0, a = 0.5, t = 0; for (let i = 0; i < n; i++) { s += noise(x, y) * a; t += a; a *= 0.5; x = x * 2.03 + 17; y = y * 2.03 + 9; } return s / t; }
/** @private The same, folded in the middle, which turns bumps into sharp ribs. */
function ribs(x, y) { let s = 0, a = 0.5; for (let i = 0; i < 4; i++) { s += (1 - Math.abs(noise(x, y) * 2 - 1)) * a; a *= 0.5; x = x * 2.1 + 5; y = y * 2.1 + 3; } return s; }

// ------------------------------------------------------------ growing it
/** @private How far the ground has dropped `d` metres out from a ridge: steep below the crest, easing toward the valley. */
const FALL = [[0, 0], [110, 52], [300, 142], [600, 262], [1000, 378], [1500, 470], [2400, 570]];
const fall = (d) => { for (let i = 1; i < FALL.length; i++) if (d < FALL[i][0]) { const [a, y] = FALL[i - 1], [b, w] = FALL[i]; return lerp(y, w, (d - a) / (b - a)); } return 570 + (d - 2400) * 0.05; };
// The mountains beyond the resort, for the horizon. They stay low to the south, where the road comes in.
export function shape(x, z) {
  const up = 0.12 + smooth(1800, 4800, Math.hypot(x, z * 0.92)) * (0.88 - 0.35 * smooth(400, 2200, z));
  return 70 + ribs(x / 2300 + 4, z / 2300 + 8) ** 1.6 * 1150 * up + layers(x / 400, z / 400) * 60 * up;
}
/** @private The height the coarse backdrop mesh shows, so the two meshes meet without a crack. */
function farHeight(x, z) {
  const i = Math.floor(x / FAR_CELL), j = Math.floor(z / FAR_CELL), u = x / FAR_CELL - i, v = z / FAR_CELL - j, at = (a, b) => farAt[b * 100 + a + 5050] ??= shape(a * FAR_CELL, b * FAR_CELL);
  return lerp(lerp(at(i, j), at(i + 1, j), u), lerp(at(i, j + 1), at(i + 1, j + 1), u), v);
}
let farAt = {};

/** @private The bare shape: the ground falls away from the nearest ridges until it meets the valley floor. */
function outline(h) {
  const segs = land.ridges.flatMap((r) => r.slice(1).map((b, i) => [r[i], b])), steep = lerp(0.62, 0.92, land.steep), rough = lerp(60, 120, land.steep);
  for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
    const wx = i * CELL - HALF, wz = j * CELL - HALF, x = wx + (layers(wx / 520 + 5, wz / 520, 3) - 0.5) * 190, z = wz + (layers(wx / 520, wz / 520 + 5, 3) - 0.5) * 190;
    let top = -1e9, near = 1e9;
    for (const [a, b] of segs) {
      const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1), d = Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z), crest = lerp(a[2], b[2], t), y = crest - fall(d) * (steep + crest / 1500);
      if (y > top) top = y;
      if (d < near) near = d;
    }
    // Smaller ribs and gullies run down the open slopes, except on the family hill.
    top += (ribs(x / 520 + 5, z / 520) - 0.62) * rough * smooth(20, 300, near) * (1 - 0.7 * pull('family', wx, wz)) + (layers(x / 130, z / 130 + 5, 2) - 0.5) * 14;
    const floor = Math.max(24 - (wz - 1100) * 0.045, -40) + (layers(wx / 260, wz / 260, 3) - 0.5) * 12, k = 34;
    h[j * V + i] = Math.max(top, floor) + k * 0.25 * Math.max(0, 1 - Math.abs(top - floor) / k) ** 2;
  }
}
/** @private Runs fn(index, share of the way out, x, z) for each point in a circle. */
function around(x, z, r, fn) {
  for (let j = Math.max(0, ((z - r + HALF) / CELL) | 0); j <= Math.min(N, (z + r + HALF) / CELL); j++) for (let i = Math.max(0, ((x - r + HALF) / CELL) | 0); i <= Math.min(N, (x + r + HALF) / CELL); i++) { const px = i * CELL - HALF, pz = j * CELL - HALF, d = Math.hypot(px - x, pz - z); if (d < r) fn(j * V + i, d / r, px, pz); }
}
/** @private A scooped bowl: steep near the rim, wide and gentle in the middle. */
const dish = (h, { x, z, r, deep }) => around(x, z, r * 1.6, (k, t, px, pz) => { const a = Math.atan2(pz - z, px - x), w = 0.72 + layers(Math.cos(a) * 1.3 + 5, Math.sin(a) * 1.3 + 7, 3) * 0.55; h[k] -= deep * (1 - smooth(0.25, 1, t * 1.6 / w)); });

/** @private Streams gather and cut branching valleys, while the ridges keep pulling back toward the shape that was drawn. */
function rivers(h) {
  const S = 3, W = N / S + 1, n = W * W, dx = CELL * S, g = new Float32Array(n), first = new Float32Array(n), to = new Int32Array(n), area = new Float32Array(n);
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) first[j * W + i] = g[j * W + i] = h[j * S * V + i * S] + (layers(i / 5.6, j / 5.6, 3) - 0.5) * 26;
  const order = Array.from({ length: n }, (_, i) => i), near = [-W - 1, -W, -W + 1, -1, 1, W - 1, W, W + 1];
  for (let step = 0; step < 14; step++) {
    order.sort((a, b) => g[a] - g[b]); area.fill(1);
    for (let k = 0; k < n; k++) {
      const x = k % W; let best = 0; to[k] = -1;
      if (!x || x === W - 1 || k < W || k >= n - W) continue;
      for (let q = 0; q < 8; q++) { const s = (g[k] - g[k + near[q]]) / (q === 0 || q === 2 || q === 5 || q === 7 ? 1.414 : 1); if (s > best) { best = s; to[k] = k + near[q]; } }
    }
    for (let i = n - 1; i >= 0; i--) if (to[order[i]] >= 0) area[to[order[i]]] += area[order[i]];
    for (const k of order) if (to[k] >= 0) { const f = 0.045 * Math.sqrt(Math.min(area[k], 600) * dx * dx) / dx; g[k] = (g[k] + f * g[to[k]]) / (1 + f); }
    for (let k = 0; k < n; k++) g[k] += (first[k] - g[k]) * 0.2;
  }
  // Soften the cuts so valleys are rounded and don't follow the grid.
  for (let k = 0; k < n; k++) g[k] -= first[k];
  for (let t = 0; t < 4; t++) { area.set(g); for (let j = 1; j < W - 1; j++) for (let i = 1; i < W - 1; i++) { const k = j * W + i; g[k] = area[k] * 0.36 + (area[k - 1] + area[k + 1] + area[k - W] + area[k + W]) * 0.12 + (area[k - W - 1] + area[k - W + 1] + area[k + W - 1] + area[k + W + 1]) * 0.04; } }
  for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) { const a = Math.min(W - 2, (i / S) | 0), b = Math.min(W - 2, (j / S) | 0), u = i / S - a, v = j / S - b, k = b * W + a; h[j * V + i] += 1.9 * lerp(lerp(g[k], g[k + 1], u), lerp(g[k + W], g[k + W + 1], u), v); }
}
/** @private Rain: each drop runs downhill, cutting where it is fast and dropping its load where it slows. */
function erode(h, seed, drops) {
  const r = rng(seed * 991 + 7);
  for (let n = 0; n < drops; n++) {
    let x = 2 + r() * (N - 4), y = 2 + r() * (N - 4), dx = 0, dy = 0, v = 1, w = 1, s = 0;
    for (let i = 0; i < 46; i++) {
      const X = x | 0, Y = y | 0, k = Y * V + X, u = x - X, t = y - Y, a = h[k], b = h[k + 1], c = h[k + V], d = h[k + V + 1], gx = (b - a) * (1 - t) + (d - c) * t, gy = (c - a) * (1 - u) + (d - b) * u, was = a * (1 - u) * (1 - t) + b * u * (1 - t) + c * (1 - u) * t + d * u * t;
      dx = dx * 0.25 - gx * 0.75; dy = dy * 0.25 - gy * 0.75;
      const l = Math.hypot(dx, dy);
      if (l < 1e-6) break;
      dx /= l; dy /= l; x += dx; y += dy;
      if (x < 2 || y < 2 || x > N - 3 || y > N - 3) break;
      const X2 = x | 0, Y2 = y | 0, q = Y2 * V + X2, e = x - X2, f = y - Y2, fell = h[q] * (1 - e) * (1 - f) + h[q + 1] * e * (1 - f) + h[q + V] * (1 - e) * f + h[q + V + 1] * e * f - was, can = Math.max(-fell, 0.05) * v * w * 0.55;
      let m;
      if (s > can || fell > 0) { m = fell > 0 ? Math.min(fell, s) : (s - can) * 0.25; s -= m; } else { m = Math.min((can - s) * 0.22, -fell); s += m; m *= -0.9; }
      h[k] += m * (1 - u) * (1 - t); h[k + 1] += m * u * (1 - t); h[k + V] += m * (1 - u) * t; h[k + V + 1] += m * u * t;
      v = Math.min(5, Math.sqrt(Math.max(0.01, v * v - fell * 0.35))); w *= 0.975;
    }
  }
}
/** @private Snow and scree slide off anything steeper than it can hold, which is less on the family hill. */
function settle(h) {
  const most = new Float32Array(V * V), hold = lerp(0.72, 1.05, land.steep) * CELL;
  for (let k = 0; k < V * V; k++) most[k] = hold * (1 - 0.5 * pull('family', (k % V) * CELL - HALF, ((k / V) | 0) * CELL - HALF));
  for (let n = 0; n < 14; n++) for (let j = 1; j < N; j++) for (let i = 1; i < N; i++) {
    const k = j * V + i, m = most[k];
    for (const o of STEPS4) { const d = h[k] - h[k + o] - m; if (d > 0) { h[k] -= d * 0.25; h[k + o] += d * 0.25; } }
  }
}
const STEPS4 = [1, V, -1, -V];
/** @private Above the trees the rock breaks into spurs, gullies and cliff bands, all falling away from the summits. */
function crags(h) {
  const soft = (x, z) => 1 - 0.8 * pull('family', x, z);
  for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
    const k = j * V + i, high = smooth(land.line - 90, land.line + 130, h[k]);
    if (!high) continue;
    const x = i * CELL - HALF, z = j * CELL - HALF, wx = x + (noise(x / 90, z / 90) - 0.5) * 60, wz = z + (noise(x / 90 + 7, z / 90) - 0.5) * 60, up = high * soft(x, z) * lerp(0.7, 1.25, land.steep);
    h[k] += up * ((ribs(wx / 210 + 3, wz / 210) - 0.55) * 78 + (ribs(wx / 74, wz / 74 + 9) - 0.55) * 26);
    // Cliff bands: ledges at a few heights, only here and there.
    const step = 46, t = h[k] / step, ledge = smooth(0.52, 0.7, noise(x / 120 + 11, z / 120)) * up;
    h[k] += ledge * step * 0.55 * (smooth(0.35, 0.65, t - Math.floor(t)) - (t - Math.floor(t)));
  }
}
/** @private A narrow chute with standing walls and a fan below. */
function carve(h, { x0, z0, x1, z1, w, deep }) {
  const len = Math.hypot(x1 - x0, z1 - z0), dx = (x1 - x0) / len, dz = (z1 - z0) / len;
  // It wanders a little on the way down, and its walls come and go.
  around((x0 + x1) / 2, (z0 + z1) / 2, len / 2 + 90, (k, _, x, z) => { const a = (x - x0) * dx + (z - z0) * dz, bend = (noise(a / 85 + x0, 3) - 0.5) * 46 * smooth(0, 60, a), b = Math.abs((x - x0) * dz - (z - z0) * dx - bend), e = smooth(-10, 25, a) * (1 - smooth(len * 0.55, len, a)) * (0.45 + 0.75 * layers(x / 38, z / 38, 2)); h[k] += e * (deep * 0.6 * smooth(w * 0.8, w * 1.7, b) * (1 - smooth(w * 2.2, w * 5.2, b)) - deep * 0.55 * (1 - smooth(w * 0.5, w * 1.5, b))); });
}
/** @private Lift a summit back to its height after the rain, and move the peak to its true top. */
function crown(h, p) {
  let best = -1;
  around(p.x, p.z, 110, (k) => { if (best < 0 || h[k] > h[best]) best = k; });
  p.x = (best % V) * CELL - HALF; p.z = ((best / V) | 0) * CELL - HALF;
  const up = p.y - h[best];
  around(p.x, p.z, 330, (k, t) => { h[k] += up * (1 - t) ** 2; });
}

export function generate() {
  const h = terrain.raw;
  farAt = {};
  outline(h);
  for (const b of land.bowls) dish(h, b);
  rivers(h); erode(h, land.seed, 7000); settle(h); crags(h);
  for (const c of land.chutes) carve(h, c);
  for (const p of land.peaks) crown(h, p);
  // The edges meet the mountains beyond.
  for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
    const x = i * CELL - HALF, z = j * CELL - HALF, out = Math.max(Math.abs(x), Math.abs(z)), k = j * V + i;
    if (out < HALF - 720) continue;
    const e = smooth(HALF - 560, HALF - 40, out + (layers(x / 300, z / 300, 2) - 0.5) * 300 - 80 * smooth(-600, 600, z));
    if (e) h[k] = lerp(h[k], shape(x, z), e);
    if (HALF - out < 180) h[k] = lerp(farHeight(x, z), h[k], smooth(0, 180, HALF - out));
  }
  terrain.h.set(h);
  land.summit = [land.peaks[0].x, land.peaks[0].z];
}

// ------------------------------------------------------------ a run that finds its own way
const MOVES = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1], [2, 1], [2, -1], [-2, 1], [-2, -1], [1, 2], [1, -2], [-1, 2], [-1, -2]], S = 24, W = SIZE / S + 1;
// The easiest way down from one point to another, falling at about the grade asked for, as a few points to bend. `avoid(x, z)` adds
// to the cost of a spot.
export function route(from, to, grade = 0.25, avoid = () => 0, map = terrain.h) {
  const id = (x, z) => clamp(Math.round((z + HALF) / S), 0, W - 1) * W + clamp(Math.round((x + HALF) / S), 0, W - 1), pos = (k) => [(k % W) * S - HALF, ((k / W) | 0) * S - HALF], cost = new Float64Array(W * W).fill(1e9), back = new Int32Array(W * W).fill(-1), heap = [], high = new Float32Array(W * W), start = id(...from), goal = id(...to);
  for (let k = 0; k < W * W; k++) high[k] = heightAt(...pos(k), map);
  const push = (c, k) => { let i = heap.push([c, k]) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= c) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[i], heap[c]] = [heap[c], heap[i]]; i = c; } } return t; };
  cost[start] = 0; push(0, start);
  while (heap.length) {
    const [c, k] = pop();
    if (k === goal) break;
    if (c > cost[k]) continue;
    const [x, z] = pos(k);
    for (const [a, b] of MOVES) {
      const nx = x + a * S, nz = z + b * S;
      if (Math.abs(nx) > HALF - 60 || Math.abs(nz) > HALF - 60) continue;
      const d = Math.hypot(a, b) * S, q = id(nx, nz), g = (high[k] - high[q]) / d, w = c + d * (1 + (g < 0.03 ? 140 * (0.03 - g) : 0) + (g > grade ? 220 * (g - grade) ** 2 : 0) + Math.abs(g - grade) * 4 + avoid(nx, nz));
      if (w < cost[q]) { cost[q] = w; back[q] = k; push(w, q); }
    }
  }
  let line = [];
  for (let k = goal; k >= 0; k = back[k]) line.unshift(pos(k));
  line[0] = from; line[line.length - 1] = to;
  for (let n = 0; n < 4; n++) line = line.map((p, i) => (i && i < line.length - 1 ? [(line[i - 1][0] + p[0] * 2 + line[i + 1][0]) / 4, (line[i - 1][1] + p[1] * 2 + line[i + 1][1]) / 4] : p));
  const every = Math.max(1, Math.round(120 / S));
  return line.filter((_, i) => i % every === 0 && line.length - 1 - i >= every / 2 || i === line.length - 1).map((p) => p.map((v) => Math.round(v * 10) / 10));
}

// Height in metres at a world point.
export function heightAt(x, z, map = terrain.h) {
  const fx = clamp((x + HALF) / CELL, 0, N - 0.001), fz = clamp((z + HALF) / CELL, 0, N - 0.001);
  const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * V + i;
  return lerp(lerp(map[k], map[k + 1], u), lerp(map[k + V], map[k + V + 1], u), v);
}

// Steepness as rise over run at a world point.
export function gradeAt(x, z, map = terrain.h) {
  const gx = heightAt(x + 8, z, map) - heightAt(x - 8, z, map), gz = heightAt(x, z + 8, map) - heightAt(x, z - 8, map);
  return Math.hypot(gx, gz) / 16;
}

/** @private Runs fn(index, x, z) for each grid point in a box. */
function eachCell(x0, z0, x1, z1, fn) {
  const i0 = clamp(Math.ceil((x0 + HALF) / CELL), 1, N - 1), i1 = clamp(Math.floor((x1 + HALF) / CELL), 1, N - 1);
  const j0 = clamp(Math.ceil((z0 + HALF) / CELL), 1, N - 1), j1 = clamp(Math.floor((z1 + HALF) / CELL), 1, N - 1);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn(j * V + i, i * CELL - HALF, j * CELL - HALF);
}

// Flatten a round pad, easing out to the natural slope. Returns the earth moved in cubic metres.
export function gradePad(pad, map = terrain.h) {
  const out = pad.r * 1.7 + 10;
  let sum = 0, count = 0, moved = 0;
  eachCell(pad.x - pad.r, pad.z - pad.r, pad.x + pad.r, pad.z + pad.r, (k, x, z) => {
    if (Math.hypot(x - pad.x, z - pad.z) <= pad.r) { sum += map[k]; count++; }
  });
  pad.y = count ? sum / count : heightAt(pad.x, pad.z, map);
  eachCell(pad.x - out, pad.z - out, pad.x + out, pad.z + out, (k, x, z) => {
    const w = 1 - smooth(pad.r, out, Math.hypot(x - pad.x, z - pad.z));
    const to = lerp(map[k], pad.y, w);
    moved += Math.abs(to - map[k]) * CELL * CELL;
    map[k] = to;
  });
  return moved;
}

// Points every 6 m along a smooth curve through the clicked points.
export function curve(pts) {
  const out = [];
  const at = (i) => pts[clamp(i, 0, pts.length - 1)];
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const steps = Math.max(2, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / 6));
    for (let s = 0; s < steps; s++) {
      const t = s / steps, f = (p) => 0.5 * (2 * b[p] + (c[p] - a[p]) * t + (2 * a[p] - 5 * b[p] + 4 * c[p] - d[p]) * t * t + (3 * b[p] - a[p] - 3 * c[p] + d[p]) * t * t * t);
      out.push([f(0), f(1)]);
    }
  }
  out.push(pts[pts.length - 1].slice(0, 2));
  return out;
}

// The finished centre-line height for a trail: the natural slope, smoothed, never running uphill.
export function trailProfile(line, map = terrain.h) {
  const natural = line.map((p) => heightAt(p[0], p[1], map)), last = line.length - 1;
  const y = natural.map((_, i) => {
    const reach = Math.min(16, i, last - i);        // ends stay tied to what they join
    let s = 0;
    for (let k = -reach; k <= reach; k++) s += natural[i + k];
    return s / (reach * 2 + 1);
  });
  for (let i = 1; i <= last; i++) y[i] = Math.min(y[i], y[i - 1] - 0.05);
  return y;
}

// Visit each grid point beside a line with its nearest spot: fn(index, distance, side offset, line position).
export function alongLine(line, reach, fn) {
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
  for (const [x, z] of line) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); }
  eachCell(x0 - reach, z0 - reach, x1 + reach, z1 + reach, (k) => { nearest[k] = 1e9; });
  for (let s = 0; s < line.length - 1; s++) {
    const [ax, az] = line[s], [bx, bz] = line[s + 1], dx = bx - ax, dz = bz - az, ll = dx * dx + dz * dz || 1;
    eachCell(Math.min(ax, bx) - reach, Math.min(az, bz) - reach, Math.max(ax, bx) + reach, Math.max(az, bz) + reach, (k, x, z) => {
      const t = clamp(((x - ax) * dx + (z - az) * dz) / ll, 0, 1), ox = x - ax - dx * t, oz = z - az - dz * t, d = Math.sqrt(ox * ox + oz * oz);
      if (d <= reach && d < nearest[k]) { nearest[k] = d; along[k] = s + t; }
    });
  }
  eachCell(x0 - reach, z0 - reach, x1 + reach, z1 + reach, (k) => { if (nearest[k] < 1e9) fn(k, nearest[k], along[k]); });
}

// Where runs meet they share the ground. A run holds it most firmly along its middle, and lets go toward its edges and its ends.
export const grip = (d, reach, s, line) => (1 - d / reach) * lerp(0.2, 1, smooth(0, 12, Math.min(s, line.length - 1 - s))) * (1 + line.length / 600);
export const share = (mine, theirs) => mine ** 4 / (mine ** 4 + theirs ** 4 || 1);

// Bench a trail into the hill: level from side to side, with cut and fill banks on the shoulders.
// `held` remembers the firmest grip on each point so far, so a later run eases into an earlier one.
export function gradeTrail(line, width, map = terrain.h, held) {
  const y = trailProfile(line, map), half = width / 2;
  let moved = 0;
  alongLine(line, half + 20, (k, d, s) => {
    const i = Math.min(s | 0, y.length - 2), target = lerp(y[i], y[i + 1], s - i);
    const mine = grip(d, half + 20, s, line), part = held ? share(mine, held[k]) : 1;
    if (held) held[k] = Math.max(held[k], mine);
    const to = lerp(map[k], target, (1 - smooth(half, half + 20, d)) * 0.88 * part);
    moved += Math.abs(to - map[k]) * CELL * CELL;
    map[k] = to;
  });
  return moved;
}

// Level the ground inside an outline to a gentle slope, easing out to the natural hill. `far` gives how far a spot is outside it.
export function gradeArea({ box, at }, far, map = terrain.h) {
  const out = 26;
  eachCell(box[0] - out, box[1] - out, box[2] + out, box[3] + out, (k, x, z) => { const d = far(x, z); if (d < out) map[k] = lerp(map[k], at(x, z), 1 - smooth(0, out, d)); });
}

// How sheltered each point is: gullies come out darker, ridges lighter.
export function shade() {
  const { h, ao } = terrain, R = 6;
  for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
    const k = j * V + i, l = Math.max(0, i - R), r = Math.min(N, i + R), t = Math.max(0, j - R), b = Math.min(N, j + R);
    const mean = (h[j * V + l] + h[j * V + r] + h[t * V + i] + h[b * V + i] + h[t * V + l] + h[t * V + r] + h[b * V + l] + h[b * V + r]) / 8;
    ao[k] = clamp((mean - h[k]) / 16, -1, 1);
  }
}
