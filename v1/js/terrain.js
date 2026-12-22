'use strict';
// Terrain: a seeded height map with several peaks, plus the forest grid.

// New resorts pick a size; the mountain itself (peak count, layout, ridges, bowls, tilt) is random.
// The three older shapes stay so resorts saved with them load exactly as they were.
const SHAPES = {
  s: { name: 'Small', note: '1–3 peaks', W: 2600, H: 2000, vert: [1800, 2600], peaks: [1, 3] },
  m: { name: 'Medium', note: '2–5 peaks', W: 3800, H: 2700, vert: [2600, 3400], peaks: [2, 5] },
  l: { name: 'Large', note: '4–8 peaks', W: 6000, H: 3300, vert: [3200, 4200], peaks: [4, 8] },
  peak: { legacy: true, name: 'One big peak', W: 2600, H: 2000, vert: 2400, peaks: 2 },
  basin: { legacy: true, name: 'Three-peak basin', W: 3800, H: 2700, vert: 3200, peaks: 3 },
  range: { legacy: true, name: 'Long range (huge)', W: 6400, H: 3200, vert: 3800, peaks: 6 }
};
const TREE_P = [0, 0.14, 0.36, 0.72];   // chance of a tree per forest cell: none, sparse, medium, dense

// gen: the New resort sliders, each 0..1 (0.5 is the default mountain): trees and extreme terrain.
function genWorld(shape, seed, gen) {
  if (!SHAPES[shape].legacy) return gen && gen.v === 2 ? genRandom2(shape, seed, gen) : genRandom(shape, seed, gen);
  const S = SHAPES[shape], W = S.W, H = S.H;
  const rnd = mulberry32(seed);
  const gw = W / CELL + 1, gh = H / CELL + 1;
  const h = new Float32Array(gw * gh);
  // Peak list: position, spread and relative height.
  const pk = [];
  if (shape === 'peak') {
    pk.push({ x: W * (0.42 + rnd() * 0.1), y: H * 0.24, s: 560, hh: 1 });
    pk.push({ x: W * (rnd() < 0.5 ? 0.8 : 0.15), y: H * 0.4, s: 300, hh: 0.55 });
  } else {
    const tall = Math.floor(rnd() * S.peaks);
    for (let i = 0; i < S.peaks; i++) {
      pk.push({
        x: W * (0.1 + 0.8 * (i + 0.5 + (rnd() - 0.5) * 0.4) / S.peaks),
        y: H * (0.2 + rnd() * 0.16),
        s: clamp(W / S.peaks * 0.4, 360, 540) * (0.85 + rnd() * 0.3),
        hh: i === tall ? 1 : 0.6 + rnd() * 0.32
      });
    }
  }
  let mn = 1e9, mx = -1e9;
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    const x = i * CELL, y = j * CELL;
    let v = 0;
    for (const p of pk) {
      const dx = (x - p.x) / p.s, dy = (y - p.y) / (y > p.y ? p.s * 2.7 : p.s * 0.9);   // long run-out to the south
      const r2 = dx * dx + dy * dy;
      v += p.hh * (0.62 * Math.exp(-r2) + 0.38 * Math.exp(-r2 * 5.5));   // broad shoulders plus a steep summit cone
    }
    v += 0.3 * (1 - y / H);                                    // the whole map tilts down to the south
    v += 0.10 * (fbm(x / 420, y / 420, seed) - 0.5);          // broad ridges and gullies
    v += 0.02 * (fbm(x / 180, y / 180, seed + 31) - 0.5);    // small bumps
    h[j * gw + i] = v;
    if (v < mn) mn = v; if (v > mx) mx = v;
  }
  for (let k = 0; k < h.length; k++) h[k] = (h[k] - mn) / (mx - mn);
  const world = { shape, seed, W, H, vert: S.vert, baseFt: 6400 + Math.floor(rnd() * 12) * 100, gw, gh, h, peaks: [], forest: null, fw: W / FC, fh: H / FC };
  // Real summit of each peak: highest grid point near its centre.
  const used = PEAK_NAMES.slice().sort(() => rnd() - 0.5);
  pk.forEach((p, n) => {
    let best = -1, bx = p.x, by = p.y;
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
      const x = i * CELL, y = j * CELL;
      if (Math.abs(x - p.x) < 260 && Math.abs(y - p.y) < 260 && h[j * gw + i] > best) { best = h[j * gw + i]; bx = x; by = y; }
    }
    world.peaks.push({ x: clamp(bx, 60, W - 60), y: clamp(by, 60, H - 60), h: best, name: used[n % used.length] });
  });
  // Base area: the lowest spot in the bottom-middle of the map.
  let lo = 2, lx = W / 2, ly = H - 200;
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    const x = i * CELL, y = j * CELL;
    if (x > W * 0.3 && x < W * 0.7 && y > H * 0.72 && y < H - 140 && h[j * gw + i] < lo) { lo = h[j * gw + i]; lx = x; ly = y; }
  }
  world.base = { x: lx, y: ly };
  // Forest: thick on the lower slopes, thinning to nothing above the tree line.
  const f = new Uint8Array(world.fw * world.fh);
  for (let j = 0; j < world.fh; j++) for (let i = 0; i < world.fw; i++) {
    const x = i * FC + 5, y = j * FC + 5, e = heightOf(world, x, y);
    const n = fbm(x / 300, y / 300, seed + 99);
    let d = n > 0.6 ? 3 : n > 0.53 ? 2 : n > 0.47 ? 1 : 0;
    if (e > 0.62) d = 0; else if (e > 0.5) d = Math.min(d, 1);
    if (Math.hypot(x - lx, y - ly) < 130) d = 0;
    f[j * world.fw + i] = d;
  }
  world.forest = f;
  return world;
}

// A random mountain of the chosen size: a random number of peaks in one of several layouts,
// joined by ridges, with bowls carved below some summits, a random tilt and random texture.
function genRandom(shape, seed, gen) {
  const S = SHAPES[shape], W = S.W, H = S.H;
  const rnd = mulberry32(seed), rr = (a, b) => a + rnd() * (b - a);
  const tr = gen ? clamp(+gen.trees, 0, 1) : 0.5, ex = gen ? clamp(+gen.extreme, 0, 1) : 0.5;
  const steep = 0.6 + 0.8 * ex;                    // 1 at the default; scales cones, ridges, bowls and bumps
  const treeShift = (0.5 - tr) * 0.3;              // raises or lowers the forest thresholds
  const gw = W / CELL + 1, gh = H / CELL + 1;
  const h = new Float32Array(gw * gh);
  const n = S.peaks[0] + Math.floor(rnd() * (S.peaks[1] - S.peaks[0] + 1));
  const layout = n === 1 ? 'single' : ['row', 'cluster', 'horseshoe', 'scatter'][Math.floor(rnd() * 4)];
  const baseX = W * rr(0.3, 0.7);
  const pk = [];
  const spread = () => clamp(W / Math.max(n, 2) * 0.42, 300, 640) * rr(0.75, 1.3) * (1.2 - 0.4 * ex);   // steeper mountains are narrower
  const cx = W * 0.5 + (baseX - W * 0.5) * 0.4;
  const place = (i) => {
    let x, y;
    if (layout === 'single') { x = W * rr(0.35, 0.65); y = H * rr(0.18, 0.3); }
    else if (layout === 'row') { x = W * (0.1 + 0.8 * (i + 0.5 + (rnd() - 0.5) * 0.5) / n); y = H * (0.2 + 0.08 * Math.sin(i * 1.7 + seed % 7) + rr(-0.05, 0.08)); }
    else if (layout === 'cluster') { const a = rnd() * 6.283, r = W * rr(0.08, 0.3); x = cx + Math.cos(a) * r; y = H * 0.27 + Math.sin(a) * r * 0.5; }
    else if (layout === 'horseshoe') { const a = Math.PI * (1.08 + 0.84 * (i + 0.5) / n) + rr(-0.12, 0.12), r = H * rr(0.55, 0.68); x = baseX + Math.cos(a) * r * (W / H) * 0.62; y = H * 0.86 + Math.sin(a) * r; }
    else { x = W * rr(0.1, 0.9); y = H * rr(0.12, 0.5); }
    return { x: clamp(x, W * 0.06, W * 0.94), y: clamp(y, H * 0.08, H * 0.6) };
  };
  // Every summit keeps its distance from the others, so two never sit on top of each other.
  // If a spot can't be found, the closest try is used and that peak is made narrower to fit.
  for (let i = 0; i < n; i++) {
    const s = spread();
    let best = null, bestGap = -Infinity;
    for (let tries = 0; tries < 40; tries++) {
      const c = place(i);
      let gap = Infinity;
      for (const p of pk) gap = Math.min(gap, Math.hypot(p.x - c.x, p.y - c.y) - 0.6 * (p.s + s));
      if (gap > bestGap) { bestGap = gap; best = c; }
      if (gap >= 0) break;
    }
    let ss = s;
    if (bestGap < 0) for (const p of pk) { const d = Math.hypot(p.x - best.x, p.y - best.y); ss = Math.min(ss, Math.max(160, d / 0.6 - p.s)); }
    pk.push({ x: best.x, y: best.y, s: ss, hh: rr(0.45, 0.95) });
  }
  pk[Math.floor(rnd() * n)].hh = 1;                          // one summit is the tallest
  // Ridges between neighbouring peaks, and bowls (cirques) scooped out below some summits.
  const ridges = [], bowls = [];
  const byX = pk.slice().sort((a, b) => a.x - b.x);
  for (let i = 0; i + 1 < byX.length; i++) if (rnd() < 0.75) ridges.push({ a: byX[i], b: byX[i + 1], hh: Math.min(byX[i].hh, byX[i + 1].hh) * rr(0.35, 0.6) * steep, w: Math.min(byX[i].s, byX[i + 1].s) * rr(0.35, 0.55) });
  for (const p of pk) if (rnd() < 0.5) bowls.push({ x: p.x + rr(-0.3, 0.3) * p.s, y: p.y + p.s * rr(0.5, 0.9), s: p.s * rr(0.35, 0.55), d: p.hh * rr(0.08, 0.16) * steep });
  const runout = rr(2.1, 3.1), tiltS = rr(0.22, 0.38), tiltE = rr(-0.08, 0.08);
  const nAmp = rr(0.07, 0.14) * steep, nScale = rr(320, 520), treeLine = rr(0.56, 0.7) + (tr - 0.5) * 0.12;
  const cone = 0.38 * (0.5 + ex), sharp = 5.5 * steep;
  let mn = 1e9, mx = -1e9;
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    const x = i * CELL, y = j * CELL;
    let v = 0;
    for (const p of pk) {
      const dx = (x - p.x) / p.s, dy = (y - p.y) / (y > p.y ? p.s * runout : p.s * 0.9);
      const r2 = dx * dx + dy * dy;
      if (r2 < 40) v += p.hh * (0.62 * Math.exp(-r2) + cone * Math.exp(-r2 * sharp));
    }
    for (const r of ridges) {   // distance to the segment between two summits
      const ax = r.b.x - r.a.x, ay = r.b.y - r.a.y, t = clamp(((x - r.a.x) * ax + (y - r.a.y) * ay) / (ax * ax + ay * ay), 0, 1);
      const d = Math.hypot(x - (r.a.x + ax * t), y - (r.a.y + ay * t)) / r.w;
      if (d < 4) v += r.hh * Math.exp(-d * d) * (0.6 + 0.4 * Math.sin(t * Math.PI));
    }
    for (const b of bowls) { const d2 = ((x - b.x) ** 2 + (y - b.y) ** 2) / (b.s * b.s); if (d2 < 16) v -= b.d * Math.exp(-d2); }
    v += tiltS * (1 - y / H) + tiltE * (x / W - 0.5);
    v += nAmp * (fbm(x / nScale, y / nScale, seed) - 0.5);
    v += 0.02 * (fbm(x / 180, y / 180, seed + 31) - 0.5);
    h[j * gw + i] = v;
    if (v < mn) mn = v; if (v > mx) mx = v;
  }
  for (let k = 0; k < h.length; k++) h[k] = (h[k] - mn) / (mx - mn);
  const vert = Math.round(rr(S.vert[0], S.vert[1]) * (0.75 + 0.5 * ex) / 100) * 100;
  const world = { shape, seed, W, H, vert, baseFt: 5200 + Math.floor(rnd() * 25) * 100, gw, gh, h, peaks: [], forest: null, fw: W / FC, fh: H / FC, layout };
  const used = PEAK_NAMES.slice().sort(() => rnd() - 0.5);
  pk.forEach((p, k) => {
    let best = -1, bx = p.x, by = p.y;
    const i0 = Math.max(0, Math.floor((p.x - 260) / CELL)), i1 = Math.min(gw - 1, Math.ceil((p.x + 260) / CELL));
    const j0 = Math.max(0, Math.floor((p.y - 260) / CELL)), j1 = Math.min(gh - 1, Math.ceil((p.y + 260) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (h[j * gw + i] > best) { best = h[j * gw + i]; bx = i * CELL; by = j * CELL; }
    const px = clamp(bx, 60, W - 60), py = clamp(by, 60, H - 60);
    const twin = world.peaks.find((q) => Math.hypot(q.x - px, q.y - py) < 220);   // two bumps that share one summit: keep one marker
    if (twin) { if (best > twin.h) { twin.x = px; twin.y = py; twin.h = best; } return; }
    world.peaks.push({ x: px, y: py, h: best, name: used[world.peaks.length % used.length] });
  });
  // Base area: the lowest spot along the bottom, near where this map's valley opens.
  let lo = 2, lx = baseX, ly = H - 200;
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    const x = i * CELL, y = j * CELL;
    if (Math.abs(x - baseX) < W * 0.12 && y > H * 0.72 && y < H - 140 && h[j * gw + i] < lo) { lo = h[j * gw + i]; lx = x; ly = y; }
  }
  world.base = { x: lx, y: ly };
  const f = new Uint8Array(world.fw * world.fh);
  for (let j = 0; j < world.fh; j++) for (let i = 0; i < world.fw; i++) {
    const x = i * FC + 5, y = j * FC + 5, e = heightOf(world, x, y);
    const nz = fbm(x / 300, y / 300, seed + 99);
    let d = nz > 0.6 + treeShift ? 3 : nz > 0.53 + treeShift ? 2 : nz > 0.47 + treeShift ? 1 : 0;
    if (e > treeLine) d = 0; else if (e > treeLine - 0.12) d = Math.min(d, 1);
    if (Math.hypot(x - lx, y - ly) < 130) d = 0;
    f[j * world.fw + i] = d;
  }
  world.forest = f;
  return world;
}

// Version 2 (resorts made from here on): hills fill more of the map, with foothills in the lower
// slopes, and "extreme terrain" no longer steepens everything. Instead it decides how many peaks
// (none, one or two) are true extreme peaks: narrow, tall, sharp and rocky. The rest stay skiable.
function genRandom2(shape, seed, gen) {
  const S = SHAPES[shape], W = S.W, H = S.H;
  const rnd = mulberry32(seed), rr = (a, b) => a + rnd() * (b - a);
  const tr = clamp(+gen.trees, 0, 1), ex = clamp(+gen.extreme, 0, 1);
  const treeShift = (0.5 - tr) * 0.3;
  const gw = W / CELL + 1, gh = H / CELL + 1;
  const h = new Float32Array(gw * gh), hx = new Float32Array(gw * gh);   // hx: extreme spires, kept apart so they don't flatten the rest
  const n = S.peaks[0] + Math.floor(rnd() * (S.peaks[1] - S.peaks[0] + 1));
  const layout = n === 1 ? 'single' : ['row', 'cluster', 'horseshoe', 'scatter'][Math.floor(rnd() * 4)];
  const baseX = W * rr(0.3, 0.7), baseY = H * 0.92;
  const pk = [];
  const spread = () => clamp(W / Math.max(n, 2) * 0.55, 380, 900) * rr(0.8, 1.25);
  const cx = W * 0.5 + (baseX - W * 0.5) * 0.4;
  const place = (i) => {
    let x, y;
    if (layout === 'single') { x = W * rr(0.35, 0.65); y = H * rr(0.2, 0.34); }
    else if (layout === 'row') { x = W * (0.08 + 0.84 * (i + 0.5 + (rnd() - 0.5) * 0.5) / n); y = H * (0.24 + 0.1 * Math.sin(i * 1.7 + seed % 7) + rr(-0.06, 0.1)); }
    else if (layout === 'cluster') { const a = rnd() * 6.283, r = W * rr(0.1, 0.34); x = cx + Math.cos(a) * r; y = H * 0.32 + Math.sin(a) * r * 0.55; }
    else if (layout === 'horseshoe') { const a = Math.PI * (1.08 + 0.84 * (i + 0.5) / n) + rr(-0.12, 0.12), r = H * rr(0.5, 0.64); x = baseX + Math.cos(a) * r * (W / H) * 0.7; y = H * 0.88 + Math.sin(a) * r; }
    else { x = W * rr(0.08, 0.92); y = H * rr(0.12, 0.6); }
    return { x: clamp(x, W * 0.05, W * 0.95), y: clamp(y, H * 0.08, H * 0.66) };
  };
  for (let i = 0; i < n; i++) {
    const s = spread();
    let best = null, bestGap = -Infinity;
    for (let tries = 0; tries < 40; tries++) {
      const c = place(i);
      let gap = Infinity;
      for (const p of pk) gap = Math.min(gap, Math.hypot(p.x - c.x, p.y - c.y) - 0.55 * (p.s + s));
      if (gap > bestGap) { bestGap = gap; best = c; }
      if (gap >= 0) break;
    }
    let ss = s;
    if (bestGap < 0) for (const p of pk) { const d = Math.hypot(p.x - best.x, p.y - best.y); ss = Math.min(ss, Math.max(200, d / 0.55 - p.s)); }
    pk.push({ x: best.x, y: best.y, s: ss, hh: rr(0.5, 0.95), cone: 0.38, sharp: 5.5, runout: 0 });
  }
  pk[Math.floor(rnd() * n)].hh = 1;
  // Extreme peaks: how many comes from the slider; they're narrower, taller, sharper and rocky.
  const k = Math.min(n, ex < 0.15 ? 0 : ex < 0.65 ? 1 : 2);
  const order = pk.map((p, i) => i).sort(() => rnd() - 0.5);
  for (let i = 0; i < k; i++) {
    const p = pk[order[i]];
    p.extreme = true;
    p.s *= 0.62; p.hh = Math.max(p.hh, 0.92) * 1.08;
    p.cone = 0.85 + 0.3 * ex; p.sharp = 9 + 6 * ex; p.runout = rr(1.3, 1.7);
  }
  // Foothills fill the lower slopes so the mountain doesn't fade into a flat plain.
  const hills = [];
  const nh = Math.round(rr(n + 1, n * 2 + 3));
  for (let i = 0; i < nh; i++) {
    let x = 0, y = 0, tries = 0;
    do { x = W * rr(0.05, 0.95); y = H * rr(0.42, 0.8); tries++; } while (tries < 20 && Math.hypot(x - baseX, y - baseY) < H * 0.22);
    hills.push({ x, y, s: rr(260, 560), hh: rr(0.12, 0.3) });
  }
  const ridges = [], bowls = [];
  const byX = pk.slice().sort((a, b) => a.x - b.x);
  for (let i = 0; i + 1 < byX.length; i++) if (rnd() < 0.8) ridges.push({ a: byX[i], b: byX[i + 1], hh: Math.min(byX[i].hh, byX[i + 1].hh) * rr(0.4, 0.62), w: Math.min(byX[i].s, byX[i + 1].s) * rr(0.4, 0.6) });
  for (const p of pk) if (rnd() < 0.55) bowls.push({ x: p.x + rr(-0.3, 0.3) * p.s, y: p.y + p.s * rr(0.5, 0.9), s: p.s * rr(0.35, 0.55), d: p.hh * rr(0.08, 0.16) });
  const runout = rr(1.6, 2.4), tiltS = rr(0.14, 0.26), tiltE = rr(-0.08, 0.08);
  const nAmp = rr(0.07, 0.13), nScale = rr(320, 520), treeLine = rr(0.58, 0.72) + (tr - 0.5) * 0.12;
  let mn = 1e9, mx = -1e9;
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    const x = i * CELL, y = j * CELL;
    let v = 0, xv = 0;
    for (const p of pk) {
      const ro = p.runout || runout;
      const dx = (x - p.x) / p.s, dy = (y - p.y) / (y > p.y ? p.s * ro : p.s * 0.9);
      const r2 = dx * dx + dy * dy;
      if (r2 < 40) {
        v += p.hh * 0.62 * Math.exp(-r2);
        if (p.extreme) { xv += p.hh * p.cone * Math.exp(-r2 * p.sharp); if (r2 < 6) xv += 0.16 * p.hh * Math.exp(-r2 * 1.2) * (fbm(x / 70, y / 70, seed + 57) - 0.5); }   // spire and rocky crags
        else v += p.hh * p.cone * Math.exp(-r2 * p.sharp);
      }
    }
    for (const f of hills) { const d2 = ((x - f.x) ** 2 + (y - f.y) ** 2) / (f.s * f.s); if (d2 < 16) v += f.hh * Math.exp(-d2); }
    for (const r of ridges) {
      const ax = r.b.x - r.a.x, ay = r.b.y - r.a.y, t = clamp(((x - r.a.x) * ax + (y - r.a.y) * ay) / (ax * ax + ay * ay), 0, 1);
      const d = Math.hypot(x - (r.a.x + ax * t), y - (r.a.y + ay * t)) / r.w;
      if (d < 4) v += r.hh * Math.exp(-d * d) * (0.6 + 0.4 * Math.sin(t * Math.PI));
    }
    for (const b of bowls) { const d2 = ((x - b.x) ** 2 + (y - b.y) ** 2) / (b.s * b.s); if (d2 < 16) v -= b.d * Math.exp(-d2); }
    v += tiltS * (1 - y / H) + tiltE * (x / W - 0.5);
    v += nAmp * (fbm(x / nScale, y / nScale, seed) - 0.5);
    v += 0.02 * (fbm(x / 180, y / 180, seed + 31) - 0.5);
    h[j * gw + i] = v; hx[j * gw + i] = xv;
    if (v < mn) mn = v; if (v > mx) mx = v;
  }
  // Normalise the ordinary terrain, then stack the extreme spires on top and grow the vertical
  // drop to match, so one wild peak doesn't squash every other slope flat.
  let top = 0;
  for (let q = 0; q < h.length; q++) { h[q] = Math.pow((h[q] - mn) / (mx - mn), 0.85) + Math.max(0, hx[q]) / (mx - mn); if (h[q] > top) top = h[q]; }
  for (let q = 0; q < h.length; q++) h[q] = Math.max(0, h[q]) / top;
  const vert = Math.round(rr(S.vert[0], S.vert[1]) * top / 100) * 100;
  const world = { shape, seed, W, H, vert, baseFt: 5200 + Math.floor(rnd() * 25) * 100, gw, gh, h, peaks: [], forest: null, fw: W / FC, fh: H / FC, layout, v: 2 };
  const used = PEAK_NAMES.slice().sort(() => rnd() - 0.5);
  pk.forEach((p) => {
    let best = -1, bx = p.x, by = p.y;
    const i0 = Math.max(0, Math.floor((p.x - 260) / CELL)), i1 = Math.min(gw - 1, Math.ceil((p.x + 260) / CELL));
    const j0 = Math.max(0, Math.floor((p.y - 260) / CELL)), j1 = Math.min(gh - 1, Math.ceil((p.y + 260) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (h[j * gw + i] > best) { best = h[j * gw + i]; bx = i * CELL; by = j * CELL; }
    const px = clamp(bx, 60, W - 60), py = clamp(by, 60, H - 60);
    const twin = world.peaks.find((q) => Math.hypot(q.x - px, q.y - py) < 220);
    if (twin) { if (best > twin.h) { twin.x = px; twin.y = py; twin.h = best; twin.extreme = twin.extreme || !!p.extreme; } return; }
    world.peaks.push({ x: px, y: py, h: best, name: used[world.peaks.length % used.length], extreme: !!p.extreme });
  });
  let lo = 2, lx = baseX, ly = H - 200;
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    const x = i * CELL, y = j * CELL;
    if (Math.abs(x - baseX) < W * 0.12 && y > H * 0.74 && y < H - 140 && h[j * gw + i] < lo) { lo = h[j * gw + i]; lx = x; ly = y; }
  }
  world.base = { x: lx, y: ly };
  const f = new Uint8Array(world.fw * world.fh);
  for (let j = 0; j < world.fh; j++) for (let i = 0; i < world.fw; i++) {
    const x = i * FC + 5, y = j * FC + 5, e = heightOf(world, x, y);
    const nz = fbm(x / 300, y / 300, seed + 99);
    let d = nz > 0.6 + treeShift ? 3 : nz > 0.53 + treeShift ? 2 : nz > 0.47 + treeShift ? 1 : 0;
    if (e > treeLine) d = 0; else if (e > treeLine - 0.12) d = Math.min(d, 1);
    if (Math.hypot(x - lx, y - ly) < 130) d = 0;
    f[j * world.fw + i] = d;
  }
  world.forest = f;
  return world;
}

// Height 0..1 at a world point (bilinear).
function heightOf(w, x, y) {
  const fx = clamp(x / CELL, 0, w.gw - 1.001), fy = clamp(y / CELL, 0, w.gh - 1.001);
  const i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, k = j * w.gw + i;
  const a = w.h[k], b = w.h[k + 1], c = w.h[k + w.gw], d = w.h[k + w.gw + 1];
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const hAt = (x, y) => heightOf(G.world, x, y);
const feetAt = (x, y) => G.world.baseFt + hAt(x, y) * G.world.vert;
const feetOfH = (h) => G.world.baseFt + h * G.world.vert;

// Tree in a forest cell, or null. Deterministic, so trees never need saving one by one.
function treeIn(i, j, out) {
  const w = G.world, d = w.forest[j * w.fw + i];
  if (!d) return false;
  const r = hash2(i, j, w.seed);
  if (r >= TREE_P[d]) return false;
  out.x = (i + hash2(i, j, w.seed + 1)) * FC;
  out.y = (j + hash2(i, j, w.seed + 2)) * FC;
  out.r = 3.4 + hash2(i, j, w.seed + 3) * 2;
  out.c = (r * 97 | 0) % 3;
  return true;
}

// Set forest density in a circle. Returns the changed rectangle in world units, or null.
function paintForest(x, y, rad, den) {
  const w = G.world;
  const i0 = Math.max(0, Math.floor((x - rad) / FC)), i1 = Math.min(w.fw - 1, Math.floor((x + rad) / FC));
  const j0 = Math.max(0, Math.floor((y - rad) / FC)), j1 = Math.min(w.fh - 1, Math.floor((y + rad) / FC));
  let ch = false;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const dx = i * FC + 5 - x, dy = j * FC + 5 - y;
    if (dx * dx + dy * dy <= rad * rad && w.forest[j * w.fw + i] !== den) { w.forest[j * w.fw + i] = den; ch = true; }
  }
  return ch ? { x0: i0 * FC - 8, y0: j0 * FC - 8, x1: (i1 + 1) * FC + 8, y1: (j1 + 1) * FC + 8 } : null;
}

// Contour segments by marching squares, bucketed into tiles so only visible ones are drawn.
function buildContours(w) {
  const TILE = 20, tiles = new Map();
  const stepFt = 100, n = Math.floor(w.vert / stepFt);
  const seg = (ti, major, x1, y1, x2, y2) => {
    let t = tiles.get(ti);
    if (!t) { t = { minor: new Path2D(), major: new Path2D() }; tiles.set(ti, t); }
    const p = major ? t.major : t.minor; p.moveTo(x1, y1); p.lineTo(x2, y2);
  };
  for (let j = 0; j < w.gh - 1; j++) for (let i = 0; i < w.gw - 1; i++) {
    const k = j * w.gw + i, a = w.h[k], b = w.h[k + 1], c = w.h[k + w.gw + 1], d = w.h[k + w.gw];
    const lo = Math.min(a, b, c, d), hi = Math.max(a, b, c, d);
    const l0 = Math.ceil(lo * w.vert / stepFt), l1 = Math.floor(hi * w.vert / stepFt);
    for (let L = Math.max(1, l0); L <= l1 && L < n; L++) {
      const v = L * stepFt / w.vert, pts = [];
      const x = i * CELL, y = j * CELL;
      if ((a < v) !== (b < v)) pts.push(x + CELL * (v - a) / (b - a), y);
      if ((b < v) !== (c < v)) pts.push(x + CELL, y + CELL * (v - b) / (c - b));
      if ((d < v) !== (c < v)) pts.push(x + CELL * (v - d) / (c - d), y + CELL);
      if ((a < v) !== (d < v)) pts.push(x, y + CELL * (v - a) / (d - a));
      const ti = Math.floor(j / TILE) * 1000 + Math.floor(i / TILE);
      for (let q = 0; q + 3 < pts.length; q += 4) seg(ti, L % 5 === 0, pts[q], pts[q + 1], pts[q + 2], pts[q + 3]);
    }
  }
  return { tiles, tile: TILE * CELL };
}
