// Stands, sheds, event gear and village pieces in full detail. Measured in life-size metres, facing +z, and drawn FINE times larger.
import { Kit, lerp, rng } from './kit.js';
import { FINE } from './detail.js';
import { BUILDINGS } from './data.js';
import { each, stone, pane, roof, gable, rack, firepit, planks, bulbs } from './housekit.js';

const STEEL = '#aeb6b9', DARK = '#262d31', PALE = '#c4cacc', WOOD = '#8a5a34', RED = '#d93f12', BLUE = '#1467c8', GOLD = '#d9a62e', S = { m: 'steel' };
const JOLLY = ['#d93f12', '#2467c9', '#f2b632', '#1f8a4c', '#8e4fb8', '#f3f0e8'], BRANDS = ['POWDER DAY', 'SUMMIT CUP', 'ALPINE RADIO', 'PEAK COCOA'];
const m = (metres) => metres / FINE;

/** @private A square lattice mast or beam between two points. */
function truss(K, a, b, s, c) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.round(L / (s * 1.7)), up = Math.abs(b[1] - a[1]) > L * 0.9, p = (t, o) => a.map((v, i) => lerp(v, b[i], t) + o[i]);
  const off = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => (up ? [u * s / 2, 0, v * s / 2] : [0, u * s / 2, v * s / 2]));
  off.forEach((o, i) => {
    const q = off[(i + 1) % 4];
    K.bar(p(0, o), p(1, o), 0.05, c, { m: 'steel', s: 5 });
    for (let k = 0; k < n; k++) { K.bar(p(k / n, k % 2 ? o : q), p((k + 1) / n, k % 2 ? q : o), 0.03, c, { m: 'steel', s: 4 }); K.bar(p(k / n, o), p(k / n, q), 0.025, c, { m: 'steel', s: 4 }); }
  });
}
/** @private A bank of floodlights that look down and out. */
function lamps(K, n, rows, y) {
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) K.at((i - (n - 1) / 2) * 0.8, y + j * 0.8, 0.5, [0.45, 0, 0], () => { K.box(0.66, 0.6, 0.24, 0, 0, 0, DARK, { b: 0.06 }); K.box(0.56, 0.5, 0.04, 0, 0, 0.13, '#fff6dc', { m: 'lamp' }); });
}
/** @private A trestle table's worth of legs, a counter, a striped awning and a sign. */
function stall(K, w, color, name) {
  for (const x of [-w / 2, w / 2]) for (const z of [-1.1, 1.1]) K.box(0.1, 2.5, 0.1, x, 1.25, z, '#6d4527', { b: 0.02 });
  K.box(w, 0.08, 0.6, 0, 1, 1.05, '#b98553', { b: 0.02 });
  K.at(0, 0, 1.02, 0, () => planks(K, w, 0.1, 0.95, WOOD, rng(3)));
  const n = Math.round(w / 0.45), s = (w + 0.6) / n;
  for (let i = 0; i < n; i++) { const c = i % 2 ? '#f7f2e8' : color, x = (i - (n - 1) / 2) * s; K.box(s, 0.05, 3.2, x, 2.75, 0.25, c, { r: [0.2, 0, 0] }); K.box(s, 0.3, 0.04, x, 2.3, 1.82, c, {}); }
  K.flat(w + 0.4, 1.5, 0, 3, -0.6, 0.18, n); K.sign(name, Math.min(w, 2.4), 0.42, 0, 0.55, 1.12, 0, color);
}
/** @private A flag on a tapered pole. */
function flag(K, x, z, h, c) { K.cyl(0.05, h, x, h / 2, z, '#e8ebec', { m: 'steel', top: 0.03, s: 8 }); K.ball(0.09, x, h, z, GOLD); for (let i = 0; i < 4; i++) K.box(0.04, h * 0.32, 0.26, x + Math.sin(i * 1.3) * 0.05, h * 0.8, z + 0.16 + i * 0.25, c, { r: [0, Math.cos(i * 1.3) * 0.25, 0] }); }

const GEAR = {
  // Steel decks on scaffolding, with a seat for every fan. Fans are drawn on event days, so rows match their places.
  stands(K, n) {
    const d = BUILDINGS.stands, rows = d.rows[n - 1], w = m(d.wide[n - 1]), dz = m(1.8), dy = m(1.1), y0 = m(1), front = m(rows * 0.9 + 0.9), depth = rows * dz, H = y0 + (rows - 1) * dy, color = '#1f62a8', nx = Math.round(w / 2.4);
    K.at(0, 0, front, 0, () => {
      for (let i = 0; i < rows; i++) {
        const y = y0 + i * dy, z = -i * dz;
        K.box(w, 0.08, dz + 0.04, 0, y, z - dz / 2, i % 2 ? '#b4bbbe' : '#a8b0b3', S); K.box(w, dy, 0.04, 0, y - dy / 2, z, '#7d868a', S);
        for (let x = -w / 2 + 0.45, k = 0; x < w / 2 - 0.2; x += 0.88, k++) { const c = n === 1 ? '#c9ced0' : (k / 6 | 0) % 2 ? color : '#f3f0e8'; K.box(0.62, 0.06, 0.4, x, y + 0.34, z - 0.76, c, { b: 0.025 }); if (n > 1) K.box(0.62, 0.4, 0.06, x, y + 0.58, z - 0.96, c, { b: 0.025, r: [-0.14, 0, 0] }); K.box(0.06, 0.34, 0.24, x, y + 0.17, z - 0.8, DARK); }
      }
      K.rail([-w / 2, y0, 0.08], [w / 2, y0, 0.08], 1.05, STEEL, { gap: 1.8 }); K.box(w + 0.6, 0.62, 0.05, 0, 0.36, 0.14, color, { b: 0.02 });
      const k = Math.round(w / 5); for (let i = 0; i < k; i++) K.sign(BRANDS[i % 4], 3.6, 0.5, (i - (k - 1) / 2) * w / k, 0.36, 0.18, 0, i % 2 ? '#ffffff' : color, i % 2 ? '#14211e' : '#ffffff');
      for (const s of [-1, 1]) { K.rail([s * w / 2, y0, 0], [s * w / 2, H, -depth], 1.05, STEEL, { gap: 1.3 }); for (let i = 0; i < 3; i++) K.box(0.4, 0.07, 1.2, s * (w / 2 + 0.3 + i * 0.36), y0 - 0.05 - i * 0.19, -0.6, '#9ba4a8', S); }
      K.rail([-w / 2, H, -depth], [w / 2, H, -depth], 1.4, STEEL, { gap: 2.2, at: [1.4, 0.95, 0.5] });
      // The scaffold underneath
      for (let i = 0; i <= nx; i++) { const x = -w / 2 + w * i / nx, b = -depth; K.bar([x, 0, b], [x, H, b], 0.05, PALE, S); K.bar([x, 0, b / 2], [x, H / 2 + 0.2, b / 2], 0.05, PALE, S); K.bar([x, 0.2, b], [x, H / 2, b / 2], 0.035, PALE, S); K.bar([x, y0 - 0.1, 0], [x, H, b], 0.05, PALE, S); if (i < nx) { const q = x + w / nx; for (let y = 0.4; y < H; y += 1.8) K.bar([x, y, b], [q, y, b], 0.035, PALE, S); K.bar([x, 0.3, b], [q, H - 0.2, b], 0.03, PALE, S); } }
      if (n < 3) { const f = Math.round(w / 3); for (let i = 0; i < f; i++) flag(K, (i + 0.5) * w / f - w / 2, -depth - 0.1, H + 3.4, JOLLY[i % 4]); }
      else {
        const h = H + 5; for (let i = 0; i <= 6; i++) { const x = -w / 2 + w * i / 6, b = -depth - 0.4; K.bar([x, 0, b], [x, h, b], 0.15, '#e8ebec', { s: 9 }); K.bar([x, h, b], [x, h + 1.4, 0.8], 0.12, '#e8ebec'); K.bar([x, H + 1.6, b], [x, h + 0.45, b + 3.4], 0.09, '#e8ebec'); }
        const L = depth + 2, a = Math.atan2(1.4, depth + 1.2); K.box(w + 2, 0.14, L, 0, h + 0.86, -depth / 2 + 0.2, color, { r: [-a, 0, 0] }); K.sign('POWDER DAY ARENA', 9, 0.7, 0, h + 1.4, 1.26, 0, '#ffffff', '#14211e'); K.snow([-w / 2 - 0.8, h + 1.5, 1], [w + 1.6, 0, 0], [0, -1.4, -L + 0.3], [0, 1, 0], 0.3, 5);
      }
      if (n > 1) K.at(0, H, -depth - 0.2, 0, () => { const b = n === 3 ? 9 : 5; K.box(b, 2.4, 2.2, 0, 1.3, -1.1, '#e8ebec', { b: 0.08 }); K.box(b - 0.6, 1.1, 0.08, 0, 1.6, 0.02, '#24384a', { m: 'win' }); K.sign('PRESS', 1.6, 0.4, 0, 0.6, 0.04, 0, color); K.flat(b + 0.2, 2.4, 0, 2.5, -1.1, 0.26, 5); for (const s of [-1, 1]) K.bar([s * (b / 2 - 0.3), -H, -2], [s * (b / 2 - 0.3), 0, -2], 0.08, PALE, S); });
    });
  },
  // A steel garage with a roll-up door for each snowcat, a workbench and a diesel tank.
  shed(K, n) {
    const doors = [2, 3, 5][n - 1], bay = m(n === 3 ? 6 : 8.4), W = doors * bay + 0.6, D = m(14), H = m(n === 3 ? 8.4 : 7), r = rng(7), wall = '#1d5a4c', open = bay - 0.9, tall = H - 1.1;
    K.box(W - 0.1, 0.12, D - 0.1, 0, 0.02, 0, '#8f8d87', {});
    for (const k of ['right', 'back', 'left']) each(K, W, D, (w) => { for (let x = -w / 2; x < w / 2 - 0.02; x += 0.5) { K.box(0.48, H, 0.08, x + 0.25, H / 2, 0, wall, {}); K.box(0.08, H, 0.14, x + 0.25, H / 2, 0.02, '#2a6f5e', {}); } K.box(w + 0.2, 0.7, 0.2, 0, 0.35, 0.04, '#a9a7a1', {}); if (k !== 'back') pane(K, 2.6, 0.8, 0, H * 0.6, { v: 4, h: 1, frame: '#22302c' }); }, [k]);
    K.at(0, 0, D / 2, 0, () => {
      for (let i = 0; i <= doors; i++) { const x = (i - doors / 2) * bay; K.box(0.9, H, 0.3, x, H / 2, 0, wall, { b: 0.03 }); K.box(0.46, 1.4, 0.34, x, 0.7, 0.02, '#f2b632'); for (let j = 0; j < 3; j++) K.box(0.48, 0.14, 0.36, x, 0.35 + j * 0.4, 0.02, '#1b2023'); }
      K.box(W, H - tall, 0.34, 0, (H + tall) / 2, 0, wall, { b: 0.03 });
      for (let i = 0; i < doors; i++) { const x = (i - (doors - 1) / 2) * bay, up = i === 0 ? tall * 0.62 : 0, q = Math.round(tall / 0.4); for (let j = 0; j < q; j++) if (j * 0.4 >= up) K.box(open, 0.37, 0.1, x, 0.2 + j * 0.4, -0.04, '#c9ced0', { b: 0.04, m: 'steel' }); if (!up) for (let j = 0; j < 3; j++) K.box(open * 0.24, 0.3, 0.04, x + (j - 1) * open * 0.3, tall * 0.62, 0.03, '#46647a', { m: 'win' }); K.box(0.6, 0.14, 0.4, x, tall + 0.3, 0.42, DARK, { b: 0.04 }); K.box(0.5, 0.04, 0.3, x, tall + 0.22, 0.42, '#fff3d6', { m: 'lamp' }); }
      K.sign(n === 3 ? 'GROOMING CENTER' : 'SNOWCAT GARAGE', Math.min(6, W * 0.6), 0.6, 0, H - 0.4, 0.2, 0, RED);
    });
    roof(K, W, D, H, 0.3, 0.7, '#3a4649', r, { seam: 1, bare: 0.12, seed: 13, trim: '#22302c' }); for (const s of [-1, 1]) gable(K, D, H, 0.3, s * W / 2, s, wall, r);
    K.box(2.6, 0.9, 0.7, -W / 2 + bay / 2, 0.5, -D / 2 + 0.7, RED, { b: 0.05 });
    K.at(W / 2 + 2, 0, 1, 0, () => { K.wheel(0.8, 2.6, 0, 1.4, 0, '#e8e6e0', { s: 20 }); for (const s of [-0.9, 0.9]) K.box(0.24, 0.9, 1.3, s, 0.45, 0, '#a9a7a1', {}); K.sign('DIESEL', 1.4, 0.4, 0, 1.4, 0.82, 0, '#e8e6e0', RED); K.box(0.6, 1.4, 0.5, -0.8, 0.7, 1.5, RED, { b: 0.06 }); });
    for (let i = 0; i < 3; i++) K.wheel(0.5, 0.3, -W / 2 - 0.9, 0.2 + i * 0.32, 1.5, '#1b2023', { m: 'rubber', r: [0, 0, 0], s: 14 });
  },
  rack(K, n) {
    for (const z of [-1.8, 0, 1.8]) for (const x of [-2.4, 2.4]) rack(K, x, z, 0, 3 + x + z * 5);
    if (n < 2) return;
    for (const x of [-4.5, 0, 4.5]) for (const z of [-2.5, 2.5]) K.box(0.2, 2.8, 0.2, x, 1.4, z, WOOD, { b: 0.03 });
    roof(K, 9.4, 5.4, 2.8, 0.5, 0.5, '#4a4f50', rng(4), { bare: 0.25, seed: 6 });
  },
  tower(K) {
    const h = 14; K.box(2.2, 0.6, 2.2, 0, 0.2, 0, '#a9a7a1', { b: 0.1 }); truss(K, [0, 0.4, 0], [0, h, 0], 0.8, PALE);
    K.box(3.8, 0.1, 1.3, 0, h, 0, STEEL, S); K.rail([-1.9, h, -0.6], [1.9, h, -0.6], 1, '#f2b632'); lamps(K, 5, 2, h + 0.5); K.ladder(0, 0.5, -0.5, h - 0.5, STEEL);
  },
  finish(K) {
    K.box(m(14), 0.6, m(8), 0, 0.3, 0, '#59656e', { b: 0.05 });
    // The timing cabin
    K.at(-m(3), 0.6, -0.4, 0, () => { K.box(3.8, 2.6, 3, 0, 1.3, 0, RED, { b: 0.08 }); K.box(3.2, 1.1, 0.08, 0, 1.6, 1.5, '#24384a', { m: 'win' }); K.sign('TIMING', 1.8, 0.4, 0, 0.65, 1.52, 0, '#ffffff', '#14211e'); K.box(4.2, 0.12, 3.4, 0, 2.66, 0, DARK, { b: 0.04 }); K.flat(4, 3.2, 0, 2.72, 0, 0.26, 4); K.bar([1.6, 2.6, -1.2], [1.6, 5, -1.2], 0.03, STEEL, S); });
    for (const x of [1.6, 5.4]) truss(K, [x, 0.6, -0.6], [x, 7.6, -0.6], 0.5, PALE);
    K.box(5, 3.8, 0.4, 3.5, 5.4, -0.2, DARK, { b: 0.08 }); K.sign('FINISH', 4.6, 0.8, 3.5, 6.7, 0.03, 0, RED);
    ['1  VALE  51.62', '2  LINDGREN  51.90', '3  OKAFOR  52.37'].forEach((t, i) => K.sign(t, 4.6, 0.68, 3.5, 5.85 - i * 0.76, 0.03, 0, i % 2 ? '#123f36' : '#184c41'));
  },
  start(K) {
    const r = rng(9), W = 4.6, D = 3.8;
    K.box(5.4, 0.9, 5.4, 0, 0.4, 0, WOOD, {}); for (let x = -2.6; x < 2.7; x += 0.3) K.box(0.27, 0.08, 5.4, x, 0.9, 0, '#a77646', {});
    K.at(0, 0.9, -0.6, 0, () => {
      each(K, W, D, (w) => planks(K, w, 0, 2.6, '#1f62a8', r), ['left', 'right', 'back']); K.box(W, 0.6, 0.14, 0, 2.3, D / 2, '#1f62a8', { b: 0.02 }); K.sign('START', 3, 0.56, 0, 2.3, D / 2 + 0.09, 0, '#ffffff', '#14211e'); for (const x of [-W / 2, W / 2]) K.box(0.2, 2.6, 0.2, x, 1.3, D / 2, '#f3ead6', { b: 0.03 });
      roof(K, W, D, 2.6, 0.45, 0.5, '#3a4649', r, { bare: 0.15, seed: 5, seam: 1 }); for (const s of [-1, 1]) gable(K, D, 2.6, 0.45, s * W / 2, s, '#1f62a8', r);
      for (const x of [-0.45, 0.45]) K.bar([x, 0, D / 2 + 0.5], [x, 0.7, D / 2 + 0.5], 0.05, RED); K.bar([-0.45, 0.55, D / 2 + 0.5], [0.45, 0.55, D / 2 + 0.5], 0.025, STEEL, S);
    });
    K.snow([-1.6, 1, 2.2], [3.2, 0, 0], [0, -1, 3], [0, 1, 0.3], 0.3, 7); flag(K, 2.4, -1.8, 6, RED); flag(K, -2.4, -1.8, 6, BLUE);
  },
  screen(K, n) {
    const w = m(n === 2 ? 18 : 12), h = m(n === 2 ? 10 : 7), y = m(5.5) + h / 2;
    for (const s of [-1, 1]) { const x = s * (w / 2 - 0.5); truss(K, [x, 0.2, -0.6], [x, y + h / 2 + 0.6, -0.6], 0.6, PALE); K.bar([x, y, -0.8], [x, 0.1, -3.4], 0.07, PALE, S); K.box(1.3, 0.7, 1.3, x, 0.3, -3.2, '#a9a7a1', { b: 0.08 }); }
    K.box(w + 0.5, h + 0.5, 0.4, 0, y, 0, DARK, { b: 0.1 }); K.box(w, h, 0.04, 0, y, 0.2, '#123f36', { m: 'lamp' });
    K.sign('POWDER DAY LIVE', w * 0.96, h * 0.2, 0, y + h * 0.38, 0.24, 0, RED); ['1  VALE  51.62', '2  LINDGREN  51.90', '3  OKAFOR  52.37'].forEach((t, i) => K.sign(t, w * 0.9, h * 0.17, 0, y + h * 0.14 - i * h * 0.21, 0.24, 0, i % 2 ? '#184c41' : '#0b2a24'));
  },
  camera(K, n) {
    const h = m(n === 2 ? 4 : 7);
    for (const a of [-1.1, 1.1]) for (const b of [-1.1, 1.1]) K.bar([a, 0, b], [a, h + 1, b], 0.06, PALE, S);
    for (let y = 0.3; y < h - 0.5; y += 1.8) for (const s of [-1.1, 1.1]) { const q = Math.min(h, y + 1.8); K.bar([-1.1, y, s], [1.1, q, s], 0.035, PALE, S); K.bar([s, y, -1.1], [s, q, 1.1], 0.035, PALE, S); }
    K.box(2.6, 0.1, 2.6, 0, h, 0, WOOD, {}); for (const s of [-1, 1]) K.box(0.05, 0.8, 2.4, s * 1.15, h + 0.5, 0, RED, {}); K.box(2.4, 0.8, 0.05, 0, h + 0.5, 1.15, RED, {}); K.sign('LIVE', 1.5, 0.55, 0, h + 0.5, 1.19, 0, RED);
    K.cyl(0.24, 1.2, -0.6, h + 0.7, -0.5, BLUE, { s: 8 }); K.ball(0.24, -0.6, h + 1.5, -0.5, DARK);
    if (n === 1) { for (let i = 0; i < 3; i++) K.bar([0.2, h + 1.4, 0.4], [0.2 + Math.sin(i * 2.09) * 0.5, h, 0.4 + Math.cos(i * 2.09) * 0.4], 0.03, DARK); K.box(0.36, 0.42, 0.85, 0.2, h + 1.6, 0.5, DARK, { b: 0.06 }); K.cyl(0.17, 0.6, 0.2, h + 1.6, 1.2, '#1b2023', { r: [Math.PI / 2, 0, 0] }); return; }
    K.cyl(0.3, 2, 0.2, h + 1, 0, DARK); truss(K, [0.2, h + 2, -2.4], [0.2, h + 5.4, 6.4], 0.36, '#f2b632'); K.box(0.9, 0.9, 0.9, 0.2, h + 1.5, -2.6, DARK, { b: 0.08 }); K.box(0.6, 0.6, 1.2, 0.2, h + 4.7, 6.6, DARK, { b: 0.08 });
  },
  // ---------------------------------------------------------- the village
  clock(K, n, look) {
    const r = rng(5), w = 3, trim = look.trim;
    each(K, w + 0.5, w + 0.5, (s) => stone(K, s, 0, 3, r)); K.box(w, 12.4, w, 0, 6.2, 0, look.wall || '#f1ebdd', { b: 0.05 });
    for (const a of [-1, 1]) for (const b of [-1, 1]) K.box(0.26, 9.6, 0.26, a * w / 2, 7.8, b * w / 2, '#7a4f30', { b: 0.03 }); for (const y of [3.1, 8.8, 12.6]) K.box(w + 0.7, 0.26, w + 0.7, 0, y, 0, trim, { b: 0.05 });
    each(K, w, w, () => { K.at(0, 10.7, 0.06, 0, () => { K.cyl(1.2, 0.12, 0, 0, 0, trim, { r: [Math.PI / 2, 0, 0], s: 18 }); K.cyl(1.05, 0.14, 0, 0, 0.02, '#fff8e6', { m: 'lamp', r: [Math.PI / 2, 0, 0], s: 18 }); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; K.box(0.06, i % 3 ? 0.14 : 0.26, 0.05, Math.sin(a) * 0.86, Math.cos(a) * 0.86, 0.1, DARK, { r: [0, 0, -a] }); } K.box(0.09, 0.62, 0.05, 0.22, 0.2, 0.13, DARK, { r: [0, 0, -0.85] }); K.box(0.07, 0.86, 0.05, 0, 0.4, 0.15, DARK); }); pane(K, 0.9, 1.5, 0, 4.4, { v: 2 }); pane(K, 0.9, 1.3, 0, 6.9, { v: 2 }); });
    for (let i = 0; i < 5; i++) K.cyl(2.75 * (1 - i / 5), 1.05, 0, 13.2 + i, 0, i % 2 ? '#2f5b46' : '#37684f', { top: 2.75 * (1 - (i + 1) / 5) + 0.12, s: 4, r: [0, Math.PI / 4, 0] }); K.cyl(1.2, 1.5, 0.1, 16.9, 0, '#f4f8fd', { top: 0.1, s: 4, r: [0, Math.PI / 4, 0] }); K.bar([0, 17.4, 0], [0, 19.6, 0], 0.05, GOLD, S); K.box(0.9, 0.3, 0.05, 0.2, 18.9, 0, GOLD, S);
  },
  // The big tree: boughs that hang, snow on their shoulders, lights and baubles.
  spruce(K) {
    const r = rng(12), tiers = 9; K.cyl(0.35, 1.6, 0, 0.8, 0, '#4a3324', {});
    for (let i = 0; i < tiers; i++) {
      const t = i / tiers, R = lerp(3.3, 0.55, t), y = 1 + i * 1.18, n = Math.round(lerp(13, 6, t));
      K.cyl(R * 0.72, 1.7, 0, y + 0.85, 0, '#143d2f', { top: 0.1, s: 9 });
      for (let k = 0; k < n; k++) { const a = (k + (i % 2) / 2) / n * 6.283, c = Math.cos(a), s = Math.sin(a), q = R * (0.9 + r() * 0.2); K.at(0, y + 0.75, 0, [0, -a + Math.PI / 2, 0], () => { K.prof([[0, 0.28], [q, -0.42], [q * 0.94, -0.6], [q * 0.4, -0.3], [0, -0.35]], R * 0.36 + 0.12, 0, 0, 0, k % 2 ? '#1d4f3b' : '#195040'); if (k % 3) K.box(R * 0.3, 0.07, q * 0.5, 0, 0.02, q * 0.6, '#eef4f8', { r: [0.24, 0, 0] }); }); K.ball(0.1, c * q, y + 0.4, s * q, '#fff0c8', { m: 'lamp', s: 6 }); if ((k + i) % 3 === 0) K.ball(0.2, c * q * 0.86, y + 0.18, s * q * 0.86, JOLLY[(k + i) % 4], { s: 8 }); }
    }
    for (let k = 0; k < 5; k++) K.box(0.24, 1, 0.12, 0, 12.4, 0, '#ffd766', { m: 'lamp', r: [0, 0, k * Math.PI / 5] });
    for (let k = 0; k < 7; k++) { const a = k * 0.9; K.at(Math.cos(a) * 2.7, 0.3, Math.sin(a) * 2.7, a, () => { const c = JOLLY[k % 4]; K.box(0.7, 0.55, 0.6, 0, 0, 0, c, { b: 0.04 }); K.box(0.12, 0.58, 0.62, 0, 0, 0, '#f3f0e8', {}); }); }
  },
  sign(K) {
    for (const x of [-1.8, 1.8]) { K.box(0.2, 3.2, 0.2, x, 1.6, 0, '#6d4527', { b: 0.03 }); K.box(0.6, 0.5, 0.6, x, 0.2, 0, '#8b8781', { b: 0.08 }); }
    K.box(3.9, 2, 0.14, 0, 1.9, 0, '#123f36', { b: 0.04 }); K.box(3.5, 1.35, 0.05, 0, 1.75, 0.08, '#eef3f8', {}); K.sign('TRAIL MAP', 2.6, 0.32, 0, 2.66, 0.09);
    for (const [x, h, c] of [[-1.1, 0.9, '#1f8a4c'], [-0.4, 0.7, BLUE], [0.35, 1.05, '#15191c'], [1, 0.8, BLUE]]) { K.bar([x, 1.18 + h, 0.12], [x + 0.18, 1.18 + h * 0.5, 0.12], 0.035, c); K.bar([x + 0.18, 1.18 + h * 0.5, 0.12], [x - 0.05, 1.2, 0.12], 0.035, c); }
    K.box(4.3, 0.12, 0.8, 0, 3.15, 0, '#6d4527', { b: 0.03 }); K.flat(4.2, 0.75, 0, 3.22, 0, 0.2, 3);
  },
  flags(K) { for (let i = 0; i < 5; i++) { const x = (i - 2) * 1.45; flag(K, x, 0, 5.6, JOLLY[i]); K.cyl(0.22, 0.24, x, 0.1, 0, '#a9a7a1', { s: 10 }); } },
  strings(K) {
    const p = [[-3.5, -2.4], [3.5, -2.4], [3.5, 2.4], [-3.5, 2.4]], y = 4; for (const [x, z] of p) { K.box(0.16, y + 0.2, 0.16, x, y / 2, z, '#6d4527', { b: 0.03 }); K.cyl(0.4, 0.5, x, 0.25, z, '#7a4f30', { s: 9, top: 0.46 }); }
    for (let i = 0; i < 4; i++) { const a = p[i], b = p[(i + 1) % 4]; bulbs(K, [a[0], y, a[1]], [b[0], y, b[1]], 0.5); } bulbs(K, [-3.5, y, -2.4], [3.5, y, 2.4], 0.7); bulbs(K, [3.5, y, -2.4], [-3.5, y, 2.4], 0.7); bulbs(K, [0, y - 0.5, -2.4], [0, y - 0.5, 2.4], 0.5);
  },
  fire(K) { firepit(K, 0, 0, 0); },
  shuttle(K) {
    const r = rng(8); K.box(6.6, 0.24, 2.8, 0, 0.1, 0, '#a9a7a1', { b: 0.04 }); K.at(0, 0.2, -1.05, 0, () => planks(K, 5.8, 0, 2.2, '#8a5a34', r)); for (const x of [-2.8, 2.8]) for (const z of [-1.05, 1.05]) K.box(0.18, 2.6, 0.18, x, 1.4, z, '#6d4527', { b: 0.03 });
    for (const x of [-2.8, 2.8]) K.box(0.04, 1.7, 1.7, x, 1.3, 0, '#7fa0ae', { m: 'glass' }); for (let i = 0; i < 3; i++) K.box(4.8, 0.07, 0.15, 0, 0.72, -0.75 + i * 0.18, '#b98553', { b: 0.02 }); for (const x of [-2, 0, 2]) K.box(0.1, 0.5, 0.5, x, 0.45, -0.58, DARK);
    roof(K, 5.8, 2.6, 2.7, 0.4, 0.4, '#4a4f50', r, { bare: 0.2, seed: 4 }); K.bar([4, 0, 1], [4, 3.2, 1], 0.05, STEEL, S); K.box(1, 1, 0.06, 4, 3, 1, BLUE, { b: 0.05 }); K.sign('BUS', 0.8, 0.4, 4, 3, 1.05, 0, BLUE); K.box(2, 1.2, 0.05, 0, 1.5, -0.96, '#eef3f8', {});
  },
  merch(K, n) { const w = m(n === 2 ? 15 : 10); stall(K, w, RED, 'SOUVENIRS'); for (let i = 0; i < w * 1.6; i++) { const x = i * 0.6 - w / 2 + 0.4; if (x > w / 2) break; K.box(0.44, 0.55, 0.06, x, 1.9, -1, JOLLY[i % 6], { b: 0.02 }); K.ball(0.16, x, 1.14, 1, JOLLY[(i + 3) % 6], { s: 7 }); } },
  truck(K, n) {
    const names = ['WAFFLES', 'TACOS', 'COCOA', 'BURGERS', 'NOODLES'];
    for (let i = 0; i < (n === 2 ? 5 : 3); i++) K.at(m((i % 3 - 1) * 8.6), 0, m(i > 2 ? 7 : -3), 0, () => {
      const c = JOLLY[i]; K.box(3.7, 2.1, 2, -0.2, 1.5, 0, c, { b: 0.12 }); K.box(1, 1.5, 1.9, 2.1, 1.2, 0, '#eef1f2', { b: 0.16 }); K.box(0.06, 0.6, 1.6, 2.62, 1.45, 0, '#24384a', { m: 'win' }); K.box(3.7, 0.12, 2.02, -0.2, 0.62, 0, '#f3f0e8');
      for (const x of [-1.3, 1.7]) for (const z of [-0.95, 0.95]) { K.wheel(0.42, 0.26, x, 0.42, z, '#1b2023', { r: [Math.PI / 2, 0, 0], s: 14 }); K.wheel(0.2, 0.28, x, 0.42, z, '#c9ced0', { r: [Math.PI / 2, 0, 0], s: 10 }); }
      K.box(2.4, 0.95, 0.05, -0.3, 1.75, 1, '#fff0c8', { m: 'lamp' }); K.box(2.6, 0.08, 0.4, -0.3, 1.25, 1.16, '#b98553', { b: 0.02 }); for (let j = 0; j < 7; j++) K.box(0.37, 0.05, 1, -1.41 + j * 0.37, 2.42, 1.42, j % 2 ? '#f7f2e8' : c, { r: [0.3, 0, 0] }); K.sign(names[i], 1.9, 0.4, -0.3, 0.92, 1.02, 0, '#ffffff', '#14211e'); K.flat(3.6, 1.9, -0.2, 2.56, 0, 0.18, i + 2); K.cyl(0.14, 0.5, -1.2, 2.8, -0.4, STEEL, S);
    });
  }
};
// A banner gate across a race run, on two lattice legs.
export function archKit(wide, color, text) {
  const K = new Kit(), w = m(wide), h = 5.2;
  for (const s of [-1, 1]) { truss(K, [s * w / 2, -0.6, 0], [s * w / 2, h + 1, 0], 0.7, '#dfe3e4'); K.box(1.5, 0.8, 1.5, s * w / 2, 0.1, 0, color, { b: 0.12 }); K.box(1.7, 3.4, 0.08, s * w / 2, 2.6, 0.42, color, { b: 0.03 }); K.sign('POWDER DAY', 1.5, 0.4, s * w / 2, 3.5, 0.48, 0, color); }
  truss(K, [-w / 2, h + 0.5, 0], [w / 2, h + 0.5, 0], 0.8, '#dfe3e4'); K.box(w * 0.8, 1.4, 0.1, 0, h + 0.5, 0.5, color, { b: 0.04 }); K.box(w * 0.8, 1.4, 0.1, 0, h + 0.5, -0.5, color, { b: 0.04 });
  K.sign(text, Math.min(8, w * 0.7), 1.2, 0, h + 0.5, 0.56, 0, color); K.sign(text, Math.min(8, w * 0.7), 1.2, 0, h + 0.5, -0.56, Math.PI, color); return K;
}
export const geared = (type) => !!GEAR[type];
export function gear(type, level, look) { const K = new Kit(); GEAR[type](K, level, look); return K; }

// ---------------------------------------------------------- things on every building
const NAMES = { lodge: 'DAY LODGE', school: 'SKI SCHOOL', shop: 'RENTALS', cafe: 'CAFE', restaurant: 'GRILL', bar: 'APRES', inn: 'INN', hotel: 'HOTEL', peak: 'PEAK LODGE', patrol: 'SKI PATROL', spa: 'SPA', cinema: 'CINEMA', townhouses: 'TOWNHOUSES' };
// A name over the door, lanterns, and what tends to pile up beside it.
export function dressDoor(K, x, z, type, look) {
  K.at(x, 0, z, 0, () => {
    const text = NAMES[type]; if (text) { K.box(Math.max(2, text.length * 0.3) + 0.2, 0.62, 0.1, 0, 2.92, 1.08, look.trim, { b: 0.04 }); for (const s of [-0.8, 0.8]) K.box(0.05, 0.05, 1.1, s, 3.2, 0.5, DARK); K.sign(text, Math.max(2, text.length * 0.3), 0.46, 0, 2.92, 1.14, 0, type === 'patrol' ? RED : '#123f36'); }
    for (const s of [-1.45, 1.45]) { K.box(0.2, 0.34, 0.2, s, 2.1, 0.3, '#fff0c8', { m: 'lamp' }); K.box(0.28, 0.08, 0.28, s, 2.32, 0.3, DARK); K.cyl(0.32, 0.55, s * 1.25, 0.3, 0.75, '#7a4f30', { top: 0.38, s: 10 }); K.cyl(0.42, 1.2, s * 1.25, 1.15, 0.75, '#1d4f3b', { top: 0.04, s: 8 }); K.cyl(0.24, 0.5, s * 1.25, 1.5, 0.75, '#eef4f8', { top: 0.03, s: 8 }); }
  });
  if (['shop', 'school', 'patrol', 'lodge'].includes(type)) rack(K, x + 3.6, z + 1.2, 0, 8);
  if (type === 'patrol') for (let i = 0; i < 3; i++) K.at(x - 2.6 - i * 0.8, 0, z + 0.5, [-0.12, 0, 0], () => { K.box(0.62, 2.2, 0.12, 0, 1.15, 0, RED, { b: 0.05 }); K.box(0.36, 0.1, 0.03, 0, 1.5, 0.08, '#ffffff'); K.box(0.1, 0.36, 0.03, 0, 1.5, 0.08, '#ffffff'); });
}
// The village square: a stone fire pit, log seats, banners, benches and barrels.
export function plazaKit() {
  const K = new Kit(); K.at(0, 0, 0, 0, () => { for (let i = 0; i < 3; i++) for (let k = 0; k < 14; k++) { const a = (k + i / 2) / 14 * 6.283; K.box(0.8, 0.36, 0.5, Math.cos(a) * 1.7, 0.2 + i * 0.35, Math.sin(a) * 1.7, ['#8b8781', '#7a766f', '#98938b'][(k + i) % 3], { b: 0.05, r: [0, -a + Math.PI / 2, 0] }); } K.cyl(1.5, 0.3, 0, 0.5, 0, '#2a1a12', { s: 14 }); for (let i = 0; i < 6; i++) { const a = i * 1.05; K.bar([Math.cos(a) * 1.1, 0.6, Math.sin(a) * 1.1], [0, 1.9, 0], 0.14, '#5a3a24'); } });
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; K.at(Math.sin(a) * 5, 0, Math.cos(a) * 5, a, () => { K.cyl(0.32, 2.4, 0, 0.45, 0, '#7a4f30', { r: [0, 0, Math.PI / 2], s: 10 }); K.box(2.1, 0.06, 0.4, 0, 0.76, 0, '#b98553', {}); for (const x of [-1.22, 1.22]) K.cyl(0.27, 0.03, x, 0.45, 0, '#c99a62', { r: [0, 0, Math.PI / 2], s: 10 }); for (const x of [-0.8, 0.8]) K.box(0.24, 0.3, 0.6, x, 0.12, 0, '#5a3a24'); }); }
  for (let i = 0; i < 6; i++) { const x = m(-50 + i * 20); K.at(x, 0, m(34), 0, () => { K.cyl(0.3, 0.4, 0, 0.2, 0, '#8b8781', { s: 10 }); K.cyl(0.07, 7.6, 0, 3.8, 0, '#22302c', { s: 8, top: 0.05 }); K.box(0.06, 0.06, 1.3, 0, 7.1, 0.62, '#22302c'); K.box(0.05, 2.9, 1.1, 0, 5.6, 0.66, i % 2 ? RED : '#123f36', {}); K.box(0.06, 0.5, 0.5, 0, 6.2, 0.66, '#ffffff', { r: [Math.PI / 4, 0, 0] }); }); }
  return K;
}
// A street lantern: iron post, glass lamp and a cap of snow.
export function lanternKit() { const K = new Kit(); K.cyl(0.2, 0.4, 0, 0.2, 0, '#22302c', { s: 8 }); K.cyl(0.07, 2.7, 0, 1.6, 0, '#22302c', { s: 7 }); K.box(0.42, 0.06, 0.42, 0, 2.95, 0, '#22302c'); K.box(0.3, 0.5, 0.3, 0, 3.22, 0, '#fff0c8', { m: 'lamp' }); for (const a of [-1, 1]) for (const b of [-1, 1]) K.box(0.04, 0.52, 0.04, a * 0.17, 3.22, b * 0.17, '#22302c'); K.cyl(0.36, 0.26, 0, 3.6, 0, '#22302c', { top: 0.05, s: 4, r: [0, Math.PI / 4, 0] }); K.cyl(0.26, 0.16, 0, 3.72, 0, '#f4f8fd', { top: 0.05, s: 6 }); return K; }
