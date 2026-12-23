// Terrain: one height map in metres. It starts as ridged noise, is worn down by simulated
// rainfall so it has real gullies and ridgelines, and is then graded by whatever you build.
// `raw` is the untouched mountain. `h` is the mountain with every pad and trail cut into it.

export const SIZE = 2400;            // playable square, metres
export const N = 400;                // cells per side
export const CELL = SIZE / N;
export const HALF = SIZE / 2;
export const FAR_CELL = 100;         // backdrop mesh spacing; the playable edge blends to match it
const V = N + 1;
let nearest = new Float64Array(V * V), along = new Float64Array(V * V);   // scratch space for `alongLine`, reused by every call
// Buying the land next door makes the map wider to the east. These follow: cells across, points across, and the east edge.
export let COLS = N, ROW = V, EAST = HALF;

export const terrain = { raw: new Float32Array(V * V), h: new Float32Array(V * V), ao: new Float32Array(V * V) };
/** @private */
function widen(on) {
  COLS = on ? N * 1.5 : N; ROW = COLS + 1; EAST = COLS * CELL - HALF;
  if (terrain.h.length === ROW * V) return;
  for (const k of ['raw', 'h', 'ao']) terrain[k] = new Float32Array(ROW * V);
  nearest = new Float64Array(ROW * V); along = new Float64Array(ROW * V);
}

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
// Without a `kind` this is Granite Ridge, the hand-shaped mountain. Otherwise it is grown from a seed and three
// sliders from 0 to 1. `line` is the height in metres where trees stop, `wood` shifts how dense they are.
export const land = {};
let now = land;                      // the mountain being shaped: this one, or the second peak while its ground is laid
const GRANITE = { kind: null, seed: 0, si: 0, sj: 0, peaks: [], line: 390, wood: 0, peakName: 'Granite Peak' };
const PEAK_NAMES = ['Mount Alder', 'Cinder Peak', 'Mount Hale', 'Sentinel Peak', 'Kestrel Peak', 'Lantern Peak', 'Mount Orrin', 'Wolverine Peak', 'Frost Horn', 'Cathedral Peak', 'Mount Tamsin', 'Hollow Horn', 'Badger Peak', 'Mount Ferro', 'Raven Peak', 'Bell Mountain'];
export const KINDS = { peak: 'One big peak', twins: 'Twin peaks', bowl: 'Open bowl', ridge: 'Long ridge' };

// How steep the mountain is on each tenth of the way from the summit ridge to the valley. The shapes follow real
// ski mountains: Stowe is steep on top, Vail has a bench, bowls open below a headwall, and Sun Valley starts round.
const FALL = {
  peak: [27, 28, 28, 27, 25, 23, 20, 16, 12, 9],
  twins: [24, 28, 29, 27, 14, 23, 25, 18, 13, 9],
  bowl: [32, 35, 27, 21, 23, 24, 21, 16, 12, 9],
  ridge: [14, 22, 28, 30, 29, 26, 22, 17, 12, 9]
};
const CREST = -1000, FOOT = 880;     // where the descent starts and ends, north to south

// `d` is what a save keeps: { form, kind, seed, height, steep, trees }, or nothing for Granite Ridge.
// Mountains saved before `form` 2 still grow the old way, so nobody's resort moves.
export function setLand(d) {
  Object.assign(land, GRANITE, { height: 0, steep: 0, trees: 0 }, d);
  if (!d) return;
  if (d.form === 2) return layOut(d, land);
  const rnd = rng(d.seed), wide = lerp(1.25, 0.82, d.steep), tall = lerp(0.62, 1.3, d.height), flip = rnd() < 0.5 ? -1 : 1, some = (a, b) => a + rnd() * (b - a);
  // Each peak is x, z, its spread either way, and how far it stands above the slope.
  const at = {
    peak: () => [[some(-260, 260), some(-800, -700), 640, 700, 270], [some(560, 820), some(-420, -200), 380, 460, 90], [some(-820, -560), some(-460, -240), 380, 460, 100]],
    twins: () => [[some(-640, -440), some(-800, -640), 430, 640, 270], [some(440, 640), some(-720, -500), 430, 600, 220], [some(-90, 90), some(-980, -860), 360, 300, 90]],
    bowl: () => [[some(-120, 120), some(-960, -880), 520, 320, 250], [some(-860, -720), some(-520, -380), 400, 620, 215], [some(720, 860), some(-520, -380), 400, 620, 200], [some(-60, 60), some(-420, -340), 380, 330, -70]],
    ridge: () => [[some(-820, -660), some(-760, -640), 450, 640, 190], [some(-300, -160), some(-840, -720), 430, 640, 235], [some(180, 320), some(-800, -680), 430, 640, 205], [some(660, 820), some(-740, -600), 450, 640, 220]]
  }[d.kind]();
  land.peaks = at.map(([x, z, sx, sz, h]) => [x * flip, z, sx * wide, sz * wide, h * tall * (h > 0 ? some(0.88, 1.12) : 1)]);
  // A tight cone on the biggest one gives experts a real summit.
  const [x, z, , , h] = land.peaks[0];
  land.peaks.push([x, z, lerp(260, 170, d.steep), lerp(280, 180, d.steep), h * lerp(0.12, 0.5, d.steep)]);
  land.si = Math.floor(rnd() * 9000) + 500; land.sj = Math.floor(rnd() * 9000) + 500;
  land.line = lerp(300, 520, d.height); land.wood = (d.trees - 0.5) * 0.36;
  land.peakName = PEAK_NAMES[Math.floor(rnd() * PEAK_NAMES.length)];
}

/** @private Plan a mountain: the fall from ridge to valley, and how high the ridge stands along its length. */
function layOut({ kind, seed, height, steep, trees }, land) {
  const rnd = rng(seed), some = (a, b) => a + rnd() * (b - a), flip = rnd() < 0.5 ? -1 : 1;
  const grades = FALL[kind].map((g, i) => g * Math.max(0.6, 1 + (steep - 0.35) * (0.75 - i * 0.17)) * some(0.94, 1.06)), sum = grades.reduce((a, b) => a + b, 0);
  let y = 1;
  land.fall = [1, ...grades.map((g) => (y -= g / sum))];
  land.tall = lerp(430, 710, height) * some(0.96, 1.04) * (kind === 'ridge' ? 0.92 : 1);      // a ridge is high all the way along
  land.spurs = lerp(95, 215, steep) * (kind === 'ridge' ? 0.8 : 1);
  // High points on the ridge: how far along, how wide, and how much of the height is theirs.
  land.tops = {
    peak: () => [[some(-220, 220), 720, 0.38]],
    twins: () => [[some(-620, -460), 380, 0.27], [some(440, 620), 380, 0.22]],
    bowl: () => [[some(-820, -700), 420, 0.24], [some(680, 820), 420, 0.2]],
    ridge: () => [[some(-900, -650), 380, 0.13], [some(-200, 100), 420, 0.17], [some(600, 850), 380, 0.13]]
  }[kind]().map(([x, w, k]) => [x * flip, w, k]);
  land.low = 1 - Math.max(...land.tops.map((t) => t[2]));
  land.si = Math.floor(rnd() * 9000) + 500; land.sj = Math.floor(rnd() * 9000) + 500;
  land.line = land.tall * lerp(0.72, 0.8, height); land.wood = (trees - 0.5) * 0.36;
  land.peakName = PEAK_NAMES[Math.floor(rnd() * PEAK_NAMES.length)];
}

// The second peak, east of the first: { kind, seed }, or nothing. It has its own shape and joins on smoothly.
export const PEAKS = { bowl: 'Open bowl', peak: 'One big peak', ridge: 'Long ridge' };
const JOINED = 1600, MIDDLE = 1800, SQUEEZE = { bowl: 1.35, peak: 1, ridge: 1.25 };   // where the join ends, the new peak's centre, and how much of its width is folded in
export function setNext(d) {
  land.next = null; widen(!!d);
  if (!d) return;
  const to = { form: 2, kind: d.kind, seed: d.seed, height: 0.75, steep: 0.5, trees: 0.5 };
  layOut(to, to);
  if (to.peakName === land.peakName) to.peakName = PEAK_NAMES[(PEAK_NAMES.indexOf(to.peakName) + 1) % PEAK_NAMES.length];
  land.next = to;
}
const joined = (x) => (land.next ? smooth(HALF, JOINED, x) : 0);
export const lineAt = (x) => (x > HALF && land.next ? lerp(land.line, land.next.line, joined(x)) : land.line);
/** @private The second peak on its own, before it is joined on. */
function beyond(x, z) { now = land.next; const y = descent((x - MIDDLE) * SQUEEZE[now.kind], z); now = land; return y; }
export function shape(x, z) { const k = joined(x); return k >= 1 ? beyond(x, z) : k > 0 ? lerp(first(x, z), beyond(x, z), k) : first(x, z); }

/** @private Repeatable random value for a lattice point. */
function hash(i, j) {
  i += now.si; j += now.sj;
  let n = Math.imul(i, 374761393) + Math.imul(j, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y);
  let u = x - i, v = y - j;
  u = u * u * u * (u * (u * 6 - 15) + 10);
  v = v * v * v * (v * (v * 6 - 15) + 10);
  return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v);
}

/** @private Layered noise folded at its midpoint, which turns bumps into sharp ridgelines. */
function ridged(x, y) {
  let sum = 0, amp = 0.5, weight = 1;
  for (let o = 0; o < 5; o++) {
    let r = 1 - Math.abs(noise(x + o * 17.3, y - o * 9.1) * 2 - 1);
    r = r * r * weight;
    weight = clamp(r * 1.8, 0, 1);
    sum += r * amp;
    amp *= 0.5; x *= 2.05; y *= 2.05;
  }
  return sum;
}

/** @private The first mountain before erosion. North is -z, so the summit is at the back and the valley in front. */
function first(x, z) {
  if (land.kind) return land.form === 2 ? descent(x, z) : grown(x, z);
  const wx = x + (noise(x / 420, z / 420) - 0.5) * 190;
  const wz = z + (noise(x / 420 + 40, z / 420 + 7) - 0.5) * 190;
  const peak = (px, pz, sx, sz, amp) => amp * Math.exp(-(((wx - px) / sx) ** 2) - (((wz - pz) / sz) ** 2));
  const climb = clamp((800 - z) / 1550, 0, 1.15), rise = Math.pow(climb, 1.2);
  let y = rise * 265 + peak(-90, -800, 520, 620, 150) + peak(-90, -800, 190, 210, 120);
  y += peak(760, -560, 380, 520, 120) + peak(-880, -430, 360, 500, 105);
  y += ridged(wx / 700, wz / 900) * 150 * rise;              // spurs and gullies
  y += (noise(x / 330 + 9, z / 460) - 0.5) * 120 * rise;     // broad shoulders and bowls
  y += noise(x / 210, z / 210) * 14 + noise(x / 70, z / 70) * 4 * rise;
  return y + ranges(x, z);
}

/** @private Neighbouring ranges ring the valley, lower to the south where the road comes in. */
function ranges(x, z) {
  const r = Math.hypot(x, z);
  const ring = smooth(1350, 3400, r) * lerp(1, 0.35, smooth(0, 1, z / (r + 1)));
  return ring * (180 + ridged(x / 1900 + 5, z / 1900 + 3) * 1050);
}

/** @private A long descent from a ridge at the back, with a few broad spurs running down it. */
function descent(x, z) {
  const { fall, tall, tops, low, steep, spurs, kind } = now;
  const wx = x + (noise(x / 620, z / 620) - 0.5) * 260, wz = z + (noise(x / 560 + 40, z / 560 + 7) - 0.5) * 240;
  // A bowl's ridge curves back in the middle, so its sides reach forward like arms.
  const crest = CREST + (kind === 'bowl' ? 260 * smooth(150, 950, Math.abs(wx)) : 0), t = (wz - crest) / (FOOT - crest), f = clamp(t, 0, 0.9999) * 10, i = f | 0;
  // Between the marks the slope eases from one tenth to the next.
  const a = fall[Math.max(0, i - 1)], b = fall[i], c = fall[i + 1], d = fall[Math.min(10, i + 2)], u = f - i;
  let down = b + 0.5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a)));
  if (t < 0) down = 1 + t * 1.1;                              // over the back
  if (t > 1) down = (1 - t) * 0.22;                           // the valley floor still drains south
  let high = low;
  for (const [px, w, k] of tops) high += k * Math.exp(-(((wx - px) / w) ** 2));
  let y = 25 + tall * down * high;
  const body = smooth(0.95, 0.5, t) * lerp(0.75, 1, smooth(-0.05, 0.25, t));      // spurs fade into the valley
  y += (noise(wx / 390 + 3, wz / 1500) - 0.5) * spurs * body;
  y += (noise(wx / 175 + 9, wz / 420) - 0.5) * lerp(12, 48, steep) * body;
  y += noise(x / 230, z / 230) * 10 + noise(x / 70, z / 70) * lerp(1.5, 4, steep) * body;
  return y + ranges(x, z);
}

/** @private How mountains were grown before `form` 2. Broad steps in the slope leave room for middling runs between the flats and the steeps. */
function grown(x, z) {
  const wx = x + (noise(x / 460, z / 460) - 0.5) * 220, wz = z + (noise(x / 460 + 40, z / 460 + 7) - 0.5) * 220, { steep, height } = land;
  const climb = clamp((820 - z) / 1550, 0, 1.15), rise = Math.pow(climb, lerp(1.05, 1.35, steep)), tall = lerp(0.62, 1.3, height);
  let y = rise * 250 * tall;
  for (const [px, pz, sx, sz, h] of land.peaks) y += h * Math.exp(-(((wx - px) / sx) ** 2) - (((wz - pz) / sz) ** 2));
  y += ridged(wx / 760, wz / 960) * lerp(60, 165, steep) * rise * lerp(0.8, 1.15, height);
  y += (noise(x / 340 + 9, z / 480) - 0.5) * lerp(70, 130, steep) * rise;
  y += noise(x / 210, z / 210) * 14 + noise(x / 70, z / 70) * lerp(1.5, 4, steep) * rise;
  return y + ranges(x, z);
}

/** @private The height the coarse backdrop mesh shows, so the two meshes meet without a crack. */
function farHeight(x, z) {
  const i = Math.floor(x / FAR_CELL), j = Math.floor(z / FAR_CELL);
  const u = x / FAR_CELL - i, v = z / FAR_CELL - j;
  const at = (a, b) => shape(a * FAR_CELL, b * FAR_CELL);
  return lerp(lerp(at(i, j), at(i + 1, j), u), lerp(at(i, j + 1), at(i + 1, j + 1), u), v);
}

/** @private Rain erosion: each drop runs downhill, picking up soil when fast and leaving it when slow. */
function erode(h, drops, seed) {
  const rnd = rng(11 + seed);
  const brush = [];
  for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) {
    const w = 2.6 - Math.hypot(a, b);
    if (w > 0) brush.push([b * V + a, w]);
  }
  const total = brush.reduce((s, b) => s + b[1], 0);
  for (let d = 0; d < drops; d++) {
    let x = 4 + rnd() * (N - 8), y = 4 + rnd() * (N - 8), dx = 0, dy = 0, speed = 1, water = 1, soil = 0;
    for (let step = 0; step < 45; step++) {
      const i = x | 0, j = y | 0, u = x - i, v = y - j, k = j * V + i;
      const a = h[k], b = h[k + 1], c = h[k + V], e = h[k + V + 1];
      const gx = (b - a) * (1 - v) + (e - c) * v, gy = (c - a) * (1 - u) + (e - b) * u;
      const old = a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + e * u * v;
      dx = dx * 0.08 - gx * 0.92; dy = dy * 0.08 - gy * 0.92;
      const len = Math.hypot(dx, dy);
      if (len < 1e-4) break;
      dx /= len; dy /= len; x += dx; y += dy;
      if (x < 4 || y < 4 || x > N - 5 || y > N - 5) break;
      const i2 = x | 0, j2 = y | 0, u2 = x - i2, v2 = y - j2, k2 = j2 * V + i2;
      const now = h[k2] * (1 - u2) * (1 - v2) + h[k2 + 1] * u2 * (1 - v2) + h[k2 + V] * (1 - u2) * v2 + h[k2 + V + 1] * u2 * v2;
      const drop = now - old;
      const room = Math.max(-drop, 0.05) * speed * water * 1.1;
      if (soil > room || drop > 0) {
        const put = drop > 0 ? Math.min(drop, soil) : (soil - room) * 0.3;
        soil -= put;
        h[k] += put * (1 - u) * (1 - v); h[k + 1] += put * u * (1 - v);
        h[k + V] += put * (1 - u) * v; h[k + V + 1] += put * u * v;
      } else {
        const take = Math.min((room - soil) * 0.25, -drop);
        soil += take;
        for (const [o, w] of brush) h[k + o] -= take * w / total;
      }
      speed = Math.min(5, Math.sqrt(Math.max(0, speed * speed - drop * 0.6)));
      water *= 0.98;
    }
  }
}

/** @private Let ground steeper than it should be slide until it holds, the way loose rock does. */
function settle(h, most) {
  const drop = most * CELL;
  for (let pass = 0; pass < 24; pass++) for (let j = 1; j < N; j++) for (let i = 1; i < N; i++) {
    const k = j * V + i;
    for (const o of [1, V]) { const d = h[k] - h[k + o], over = Math.abs(d) - drop; if (over > 0) { const m = Math.sign(d) * over * 0.25; h[k] -= m; h[k + o] += m; } }
  }
}

setLand();

/** @private One square mountain, worn down by rain. */
function weathered(at, seed, most) {
  const h = new Float32Array(V * V);
  for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) h[j * V + i] = at(i * CELL - HALF, j * CELL - HALF);
  erode(h, 85000, seed);
  if (most) settle(h, most);
  return h;
}
/** @private The highest point in a stretch of the map, west to east. */
function summitOf(west, east) {
  let high = 0, top;
  for (let j = 0; j < V; j++) for (let i = 0; i < ROW; i++) { const x = i * CELL - HALF, z = j * CELL - HALF, y = terrain.raw[j * ROW + i]; if (y > high && x > west && x < east && z > -1050) { high = y; top = [x, z]; } }
  return top;
}

export function generate() {
  const raw = weathered(first, land.seed, land.form === 2 && lerp(0.55, 1.05, land.steep));
  for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
    const x = i * CELL - HALF, z = j * CELL - HALF, k = j * V + i;
    const edge = HALF - Math.max(Math.abs(x), Math.abs(z));
    if (edge < 180) raw[k] = lerp(farHeight(x, z), raw[k], smooth(0, 180, edge));
  }
  const next = land.next && weathered((x, z) => beyond(x + MIDDLE, z), land.next.seed, lerp(0.55, 1.05, land.next.steep)), shift = MIDDLE / CELL;
  for (let j = 0; j < V; j++) for (let i = 0; i < ROW; i++) {
    if (i < V) { terrain.raw[j * ROW + i] = raw[j * V + i]; continue; }
    // The new ground starts from the old edge exactly, so nothing already built there moves.
    const x = i * CELL - HALF, z = j * CELL - HALF, y = lerp(raw[j * V + N], next[j * V + i - shift], joined(x)), edge = Math.min(HALF - Math.abs(z), EAST - x);
    terrain.raw[j * ROW + i] = edge < 180 ? lerp(farHeight(x, z), y, smooth(0, 180, edge)) : y;
  }
  terrain.h.set(terrain.raw);
  land.summit = land.kind ? summitOf(-950, 950) : summitOf(-400, 400);
  if (land.next) land.next.summit = summitOf(JOINED, 2100);
}

// Height in metres at a world point.
export function heightAt(x, z, map = terrain.h) {
  const fx = clamp((x + HALF) / CELL, 0, COLS - 0.001), fz = clamp((z + HALF) / CELL, 0, N - 0.001);
  const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * ROW + i;
  return lerp(lerp(map[k], map[k + 1], u), lerp(map[k + ROW], map[k + ROW + 1], u), v);
}

// Steepness as rise over run at a world point.
export function gradeAt(x, z, map = terrain.h) {
  const gx = heightAt(x + 8, z, map) - heightAt(x - 8, z, map), gz = heightAt(x, z + 8, map) - heightAt(x, z - 8, map);
  return Math.hypot(gx, gz) / 16;
}

/** @private Runs fn(index, x, z) for each grid point in a box. */
function eachCell(x0, z0, x1, z1, fn) {
  const i0 = clamp(Math.ceil((x0 + HALF) / CELL), 1, COLS - 1), i1 = clamp(Math.floor((x1 + HALF) / CELL), 1, COLS - 1);
  const j0 = clamp(Math.ceil((z0 + HALF) / CELL), 1, N - 1), j1 = clamp(Math.floor((z1 + HALF) / CELL), 1, N - 1);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn(j * ROW + i, i * CELL - HALF, j * CELL - HALF);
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
  for (let j = 0; j < V; j++) for (let i = 0; i < ROW; i++) {
    const k = j * ROW + i, l = Math.max(0, i - R), r = Math.min(COLS, i + R), t = Math.max(0, j - R), b = Math.min(N, j + R);
    const mean = (h[j * ROW + l] + h[j * ROW + r] + h[t * ROW + i] + h[b * ROW + i] + h[t * ROW + l] + h[t * ROW + r] + h[b * ROW + l] + h[b * ROW + r]) / 8;
    ao[k] = clamp((mean - h[k]) / 16, -1, 1);
  }
}
