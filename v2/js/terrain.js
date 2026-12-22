// Terrain: one height map in metres. It starts as ridged noise, is worn down by simulated
// rainfall so it has real gullies and ridgelines, and is then graded by whatever you build.
// `raw` is the untouched mountain. `h` is the mountain with every pad and trail cut into it.

export const SIZE = 2400;            // playable square, metres
export const N = 400;                // cells per side
export const CELL = SIZE / N;
export const HALF = SIZE / 2;
export const FAR_CELL = 100;         // backdrop mesh spacing; the playable edge blends to match it
const V = N + 1;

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

/** @private Repeatable random value for a lattice point. */
function hash(i, j) {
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

// The mountain before erosion. North is -z, so the summit is at the back and the valley in front.
export function shape(x, z) {
  const wx = x + (noise(x / 420, z / 420) - 0.5) * 190;
  const wz = z + (noise(x / 420 + 40, z / 420 + 7) - 0.5) * 190;
  const peak = (px, pz, sx, sz, amp) => amp * Math.exp(-(((wx - px) / sx) ** 2) - (((wz - pz) / sz) ** 2));
  const climb = clamp((800 - z) / 1550, 0, 1.15), rise = Math.pow(climb, 1.2);
  let y = rise * 265 + peak(-90, -800, 520, 620, 150) + peak(-90, -800, 190, 210, 120);
  y += peak(760, -560, 380, 520, 120) + peak(-880, -430, 360, 500, 105);
  y += ridged(wx / 700, wz / 900) * 150 * rise;              // spurs and gullies
  y += (noise(x / 330 + 9, z / 460) - 0.5) * 120 * rise;     // broad shoulders and bowls
  y += noise(x / 210, z / 210) * 14 + noise(x / 70, z / 70) * 4 * rise;
  // Neighbouring ranges ring the valley, lower to the south where the road comes in.
  const r = Math.hypot(x, z);
  const ring = smooth(1350, 3400, r) * lerp(1, 0.35, smooth(0, 1, z / (r + 1)));
  y += ring * (180 + ridged(x / 1900 + 5, z / 1900 + 3) * 1050);
  return y;
}

/** @private The height the coarse backdrop mesh shows, so the two meshes meet without a crack. */
function farHeight(x, z) {
  const i = Math.floor(x / FAR_CELL), j = Math.floor(z / FAR_CELL);
  const u = x / FAR_CELL - i, v = z / FAR_CELL - j;
  const at = (a, b) => shape(a * FAR_CELL, b * FAR_CELL);
  return lerp(lerp(at(i, j), at(i + 1, j), u), lerp(at(i, j + 1), at(i + 1, j + 1), u), v);
}

/** @private Rain erosion: each drop runs downhill, picking up soil when fast and leaving it when slow. */
function erode(h, drops) {
  const rnd = rng(11);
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

export function generate() {
  const { raw } = terrain, wild = new Float32Array(V * V);
  for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) wild[j * V + i] = shape(i * CELL - HALF, j * CELL - HALF);
  raw.set(wild);
  erode(raw, 85000);
  for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
    const x = i * CELL - HALF, z = j * CELL - HALF, k = j * V + i;
    const edge = HALF - Math.max(Math.abs(x), Math.abs(z));
    if (edge < 180) raw[k] = lerp(farHeight(x, z), raw[k], smooth(0, 180, edge));
  }
  terrain.h.set(raw);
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
const nearest = new Float64Array(V * V), along = new Float64Array(V * V);   // scratch space, reused by every call

// Bench a trail into the hill: level from side to side, with cut and fill banks on the shoulders.
export function gradeTrail(line, width, map = terrain.h) {
  const y = trailProfile(line, map), half = width / 2;
  let moved = 0;
  alongLine(line, half + 20, (k, d, s) => {
    const i = Math.min(s | 0, y.length - 2), target = lerp(y[i], y[i + 1], s - i);
    const to = lerp(map[k], target, (1 - smooth(half, half + 20, d)) * 0.88);
    moved += Math.abs(to - map[k]) * CELL * CELL;
    map[k] = to;
  });
  return moved;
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
