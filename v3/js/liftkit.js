// Lifts as you see them up close, part by part. Sizes are in metres; the game draws them larger, to match its people.
import * as T from '../vendor/three.js';
import { Kit, lerp, rng } from './kit.js';
const STEEL = '#aeb6b9', DARK = '#2a3236', ZINC = '#8f999d', CON = '#a9a7a1', ORANGE = '#e2571f';

// ------------------------------------------------------------ carriers, hanging from a grip at the rope
export function chair(n, bubble, color) {
  const K = new Kit(), w = n * 0.56 + 0.16, h = w / 2, S = { m: 'steel' };
  K.box(0.2, 0.2, 0.62, 0, -0.02, 0, DARK, { b: 0.05, m: 'steel' }); for (const z of [-0.2, 0.2]) K.wheel(0.09, 0.1, 0.15, 0.12, z, '#d8d4c8', { s: 12 }); K.box(0.07, 0.3, 0.24, -0.12, 0.05, 0, ORANGE, { b: 0.02 });
  K.tube([[0, -0.1, 0], [0, -0.7, -0.05], [0, -1.5, -0.42], [0, -2.5, -0.5]], 0.065, STEEL, { ...S, n: 20 });
  K.tube([[-h, -4.5, 0.05], [-h, -3.4, -0.38], [-h * 0.9, -2.65, -0.5], [0, -2.48, -0.5], [h * 0.9, -2.65, -0.5], [h, -3.4, -0.38], [h, -4.5, 0.05]], 0.05, STEEL, { ...S, n: 48 });
  K.bar([-h, -4.5, 0.02], [h, -4.5, 0.02], 0.045, STEEL, S); K.bar([-h, -4.42, -0.32], [h, -4.42, -0.32], 0.045, STEEL, S);
  for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 0.56; K.box(0.52, 0.12, 0.56, x, -4.38, 0, color, { b: 0.05, m: 'matte' }); K.box(0.52, 0.66, 0.11, x, -3.97, -0.33, color, { b: 0.05, m: 'matte', r: [-0.14, 0, 0] }); K.box(0.3, 0.05, 0.02, x, -3.78, -0.24, '#ffffff', { r: [-0.14, 0, 0] }); }
  // Safety bar with a footrest for every rider.
  K.tube([[-h - 0.04, -3.55, -0.3], [-h - 0.04, -3.75, 0.3], [-h - 0.04, -4.0, 0.52]], 0.032, '#f2b632', { n: 12 }); K.tube([[h + 0.04, -3.55, -0.3], [h + 0.04, -3.75, 0.3], [h + 0.04, -4.0, 0.52]], 0.032, '#f2b632', { n: 12 }); K.bar([-h - 0.04, -4, 0.52], [h + 0.04, -4, 0.52], 0.045, '#30383c', { m: 'rubber' });
  for (let i = 0; i < n; i += 1) { const x = (i - (n - 1) / 2) * 0.56; K.bar([x, -4, 0.52], [x, -4.92, 0.62], 0.02, STEEL, S); K.box(0.4, 0.05, 0.14, x, -4.94, 0.62, '#30383c', { b: 0.02, m: 'rubber' }); }
  if (bubble) {
    const R = 1.16, a0 = 0.62, a1 = 2.75, arc = (s, r, c) => K.tube(Array.from({ length: 11 }, (_, i) => { const a = lerp(a0 - 1.2, a1 - 0.6, i / 10); return [s, -4.02 + Math.sin(a) * r, 0.06 + Math.cos(a) * r]; }), 0.035, c, { n: 24, s: 6 });
    K.add(bubbleArc(R, w + 0.3), 0, -4.02, 0.06, '#ff8a4a', { m: 'glass' }); for (const s of [-h - 0.15, 0, h + 0.15]) arc(s, R + 0.02, DARK);
  }
  return K;
}
function bubbleArc(R, w) { const p = [], n = 22, f = (i) => { const a = lerp(-0.58, 2.15, i / n); return [Math.sin(a) * R, Math.cos(a) * R]; }; for (let i = 0; i < n; i++) { const [y0, z0] = f(i), [y1, z1] = f(i + 1), a = -w / 2, b = w / 2; p.push(a, y0, z0, b, y0, z0, b, y1, z1, a, y0, z0, b, y1, z1, a, y1, z1); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g; }

export const CABIN = { 6: [1.75, 1.95], 8: [1.95, 2.4], 10: [2.2, 2.85] };
export function cabin(n, color) {
  const K = new Kit(), [w, l] = CABIN[n], x = w / 2, z = l / 2, top = -2.45, S = { m: 'steel' };
  K.box(0.26, 0.26, 0.95, 0, 0, 0, DARK, { b: 0.06, ...S }); for (const s of [-0.34, -0.12, 0.12, 0.34]) K.wheel(0.1, 0.12, 0.2, 0.14, s, '#d8d4c8', { s: 12 }); K.box(0.08, 0.36, 0.34, -0.16, 0.06, 0, ORANGE, { b: 0.02 });
  K.tube([[0, -0.1, 0], [0.02, -0.8, 0], [0.0, -1.7, 0], [0, top + 0.1, 0]], 0.09, STEEL, { ...S, n: 16 }); K.box(0.4, 0.14, l * 0.62, 0, top + 0.2, 0, DARK, { b: 0.04, ...S }); for (const s of [-1, 1]) K.bar([0, -1.6, 0], [0, top + 0.2, s * l * 0.27], 0.035, STEEL, S);
  // Roof, glass band, painted skirt
  K.box(w - 0.1, 0.22, l - 0.1, 0, top, 0, '#eceae4', { b: 0.1 }); K.box(w + 0.02, 0.2, l + 0.02, 0, top - 0.17, 0, color, { b: 0.08 }); K.box(0.5, 0.1, 0.5, 0, top + 0.12, l * 0.3, DARK, { b: 0.03 });
  K.box(w - 0.04, 1.12, l - 0.04, 0, top - 0.8, 0, '#3f5a68', { m: 'glass', b: 0.07 }); for (const a of [-1, 1]) for (const b of [-1, 1]) K.bar([a * (x - 0.07), top - 0.2, b * (z - 0.07)], [a * (x - 0.05), top - 1.4, b * (z - 0.05)], 0.06, color, { s: 8 });
  K.box(w + 0.04, 0.86, l + 0.04, 0, top - 1.74, 0, color, { b: 0.16 }); K.box(w + 0.07, 0.09, l + 0.07, 0, top - 1.42, 0, '#ffffff', { b: 0.03 }); K.box(w - 0.1, 0.14, l - 0.1, 0, top - 2.2, 0, DARK, { b: 0.05, m: 'rubber' });
  for (const s of [-1, 1]) {   // sliding doors with ski baskets
    for (const d of [-0.5, 0, 0.5]) K.box(0.05, 1.86, d ? 0.05 : 0.08, s * (x + 0.02), top - 1.18, d * l * 0.72, d ? '#ffffff' : '#20282c', { b: 0.015 }); K.box(0.05, 0.3, 0.05, s * (x + 0.06), top - 1.35, 0.16, STEEL, S);
    for (const d of [-0.2, 0.2]) { K.box(0.15, 0.5, 0.36, s * (x + 0.11), top - 1.76, d * l, '#30383c', { b: 0.03 }); for (let i = 0; i < 4; i++) K.box(0.035, 1.55, 0.075, s * (x + 0.11), top - 1.2 + (i % 2) * 0.1, d * l - 0.13 + i * 0.088, ['#d93f12', '#f2b632', '#2f73d8', '#f3f0e8'][(i + (s > 0 ? 1 : 0) + (d > 0 ? 2 : 0)) % 4], { b: 0.01 }); }
  }
  for (const s of [-1, 1]) { K.box(w - 0.24, 0.1, 0.42, 0, top - 1.62, s * (z - 0.3), '#3d2f28', { b: 0.03, m: 'matte' }); K.box(0.34, 0.2, 0.03, 0, top - 1.68, s * (z + 0.035), '#ffffff', { b: 0.01 }); }
  return K;
}
export function tramCar(color, name) {
  const K = new Kit(), w = 3.5, l = 7.4, top = -4.2, S = { m: 'steel' };
  for (const s of [-0.55, 0.55]) { K.box(0.16, 0.34, 5.2, s, 0.12, 0, color, { b: 0.05 }); for (let i = 0; i < 8; i++) K.wheel(0.2, 0.12, s, 0.02, -2.3 + i * 0.657, '#d8d4c8', { s: 14 }); for (const z of [-1.3, 1.3]) K.box(0.24, 0.24, 1.6, s, 0.32, z, DARK, { b: 0.05, ...S }); }
  for (const z of [-1.2, 1.2]) K.bar([-0.55, 0.12, z], [0.55, 0.12, z], 0.08, STEEL, S);
  for (const s of [-1, 1]) { K.bar([s * 0.4, 0, 0], [s * 0.5, top + 0.2, -1.5], 0.09, STEEL, S); K.bar([s * 0.4, 0, 0], [s * 0.5, top + 0.2, 1.5], 0.09, STEEL, S); for (let i = 1; i < 6; i++) { const t = i / 6, a = lerp(0.4, 0.5, t), y = lerp(0, top + 0.2, t); K.bar([s * a, y, -1.5 * t], [s * a, y - 0.35, 1.5 * (t + 0.08)], 0.045, STEEL, S); } } for (let i = 1; i < 5; i++) K.bar([-0.44, top * i / 5, -1.5 * i / 5], [0.44, top * i / 5, -1.5 * i / 5], 0.045, STEEL, S);
  K.box(w - 0.2, 0.3, l - 0.2, 0, top, 0, '#eceae4', { b: 0.12 }); K.box(w, 0.3, l, 0, top - 0.24, 0, color, { b: 0.12 }); K.rail([-1.3, top + 0.15, -3.2], [-1.3, top + 0.15, 3.2], 0.55, STEEL, { gap: 1.6 }); K.rail([1.3, top + 0.15, -3.2], [1.3, top + 0.15, 3.2], 0.55, STEEL, { gap: 1.6 }); K.box(1, 0.35, 1.2, 0, top + 0.3, 2.4, DARK, { b: 0.08 });
  K.box(w - 0.06, 1.5, l - 0.06, 0, top - 1.1, 0, '#3f5a68', { m: 'glass', b: 0.1 }); for (const s of [-1, 1]) { for (let i = 0; i <= 6; i++) K.box(0.07, 1.5, 0.1, s * (w / 2 - 0.02), top - 1.1, -3.55 + i * 1.183, color, { b: 0.02 }); for (let i = 0; i <= 2; i++) K.box(0.1, 1.5, 0.07, (i - 1) * 1.6, top - 1.1, s * (l / 2 - 0.02), color, { b: 0.02 }); K.box(0.07, 2.3, 0.04, s * (w / 2 + 0.03), top - 1.6, 0, '#1d2428'); for (const d of [-1.18, 1.18]) K.box(0.05, 2.3, 0.05, s * (w / 2 + 0.03), top - 1.6, d, '#ffffff'); }
  K.box(w + 0.04, 1.0, l + 0.04, 0, top - 2.3, 0, color, { b: 0.18 }); K.box(w + 0.08, 0.12, l + 0.08, 0, top - 1.86, 0, '#ffffff', { b: 0.03 }); K.box(w - 0.2, 0.2, l - 0.2, 0, top - 2.88, 0, DARK, { b: 0.06, m: 'rubber' }); for (const s of [-1, 1]) for (const a of [-1, 1]) K.cyl(0.13, 0.06, a * 1.25, top - 2.2, s * (l / 2 + 0.04), '#fff3d6', { m: 'lamp', r: [Math.PI / 2, 0, 0] });
  for (const s of [-1, 1]) K.sign(name, 3, 0.42, s * (w / 2 + 0.05), top - 2.32, -2.0, s * Math.PI / 2, color); return K;
}

// ------------------------------------------------------------ towers
function sheaves(K, x, y, n, c) {
  const L = n * 0.56; K.box(0.14, 0.16, L * 0.66, x + 0.3, y + 0.28, 0, c, { b: 0.03 }); for (let i = 0; i < n; i++) { const z = (i - (n - 1) / 2) * 0.56; K.wheel(0.24, 0.13, x, y - 0.27, z, '#23292c', { m: 'rubber' }); K.wheel(0.17, 0.16, x, y - 0.27, z, STEEL, { m: 'steel', s: 14 }); K.wheel(0.05, 0.34, x + 0.12, y - 0.27, z, DARK, { m: 'steel', s: 8 }); }
  for (let i = 0; i < n; i += 2) { const z = (i - (n - 1) / 2 + 0.5) * 0.56; K.box(0.08, 0.14, 0.72, x + 0.2, y - 0.2, z, c, { b: 0.03 }); K.bar([x + 0.25, y - 0.18, z], [x + 0.3, y + 0.26, z * 0.8], 0.04, c); }
  // Catwalk
  K.box(0.62, 0.05, L + 0.7, x + 0.85, y - 0.42, 0, ZINC, { m: 'steel' }); K.rail([x + 1.15, y - 0.4, -L / 2 - 0.35], [x + 1.15, y - 0.4, L / 2 + 0.35], 1, '#f2b632', { gap: 1.1, m: 'paint' }); for (const s of [-1, 1]) K.bar([x + 0.3, y + 0.3, s * L * 0.3], [x + 1.1, y - 0.42, s * L * 0.3], 0.04, ZINC, { m: 'steel' });
}
export function tower(h, gauge, n, color, number, big) {
  const K = new Kit(), r = big ? 0.5 : 0.36; K.cyl(1.1, 0.7, 0, 0.1, 0, CON, { m: 'matte', s: 8 }); for (let i = 0; i < 8; i++) K.cyl(0.05, 0.2, Math.sin(i * 0.785) * r * 1.6, 0.5, Math.cos(i * 0.785) * r * 1.6, DARK, { m: 'steel', s: 6 }); K.cyl(r * 1.9, 0.08, 0, 0.47, 0, ZINC, { m: 'steel' });
  K.cyl(r, h, 0, h / 2 + 0.4, 0, color === '#d93f12' ? '#39464a' : '#39464a', { top: r * 0.68, s: 18 }); K.cyl(r + 0.16, 2.2, 0, 1.6, 0, ORANGE, { m: 'matte', s: 10 }); for (const y of [0.9, 1.6, 2.3]) K.cyl(r + 0.18, 0.07, 0, y, 0, '#1d2428', { m: 'rubber', s: 10 });
  K.box(gauge + 1.4, 0.42, 0.42, 0, h + 0.55, 0, '#39464a', { b: 0.08 }); for (const s of [-1, 1]) { K.bar([s * 0.2, h - 0.8, 0], [s * gauge * 0.36, h + 0.45, 0], 0.09, '#39464a'); K.at(s * gauge / 2, 0, 0, s < 0 ? Math.PI : 0, () => sheaves(K, 0, h + 0.4, n, color)); K.tube([[s * gauge * 0.5 - 0.5, h + 0.7, 0], [s * gauge * 0.5 - 0.5, h + 1.9, 0], [s * gauge * 0.5 + 0.5, h + 1.9, 0], [s * gauge * 0.5 + 0.5, h + 0.7, 0]], 0.05, ZINC, { m: 'steel', t: 0.1, n: 20 }); }
  K.ladder(0, 2.6, r + 0.16, h - 2.2, ZINC); K.box(0.7, 0.7, 0.05, 0, 3.6, r + 0.24, '#ffffff', { b: 0.02 }); K.sign(String(number), 0.6, 0.6, 0, 3.6, r + 0.28, 0, '#ffffff', '#14211e'); K.box(0.36, 0.5, 0.22, -r - 0.15, 1.9, 0, ZINC, { b: 0.03, m: 'steel' }); K.flat(gauge + 1.2, 0.4, 0, h + 0.76, 0, 0.14, number); return K;
}
function lattice(K, h, w0, w1, c) {
  const n = Math.round(h / 2.3), p = (sx, sz, t) => [sx * lerp(w0, w1, t), h * t, sz * lerp(w0, w1, t)], C = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  C.forEach(([a, b], i) => { const [e, f] = C[(i + 1) % 4]; K.bar(p(a, b, 0), p(a, b, 1), 0.13, c, { top: 0.1 }); K.box(1.3, 0.8, 1.3, a * w0, 0.05, b * w0, CON, { b: 0.1, m: 'matte' }); for (let k = 0; k < n; k++) { const s = k / n, t = (k + 1) / n; K.bar(p(a, b, t), p(e, f, t), 0.05, c); K.bar(p(a, b, s), p(e, f, t), 0.05, c); K.bar(p(e, f, s), p(a, b, t), 0.05, c); } });
}

// ------------------------------------------------------------ stations. The rope leaves toward -z.
function gates(K, w, z, c) { for (let i = 0; i <= 4; i++) { const x = (i / 4 - 0.5) * w; K.box(0.28, 1.05, 0.5, x, 0.55, z, c, { b: 0.06 }); K.box(0.3, 0.12, 0.52, x, 1.1, z, '#1d2428', { b: 0.03 }); K.box(0.12, 0.06, 0.02, x, 0.95, z + 0.26, i % 2 ? '#5bd66a' : '#ff5a3c', { m: 'lamp' }); if (i < 4) K.bar([x + 0.14, 0.85, z], [x + w / 8 + 0.0, 0.85, z - 0.1], 0.03, '#f2b632'); } }
function maze(K, w, z, len) { for (let i = 0; i <= 4; i++) { const x = (i / 4 - 0.5) * w; let last = null; for (let d = 0; d <= len; d += 2.6) { const p = [x * (1 + d * 0.035), 0, z + d]; K.cyl(0.05, 1.05, p[0], 0.55, p[2], '#1f2a2e', { s: 7 }); K.cyl(0.17, 0.05, p[0], 0.06, p[2], '#1f2a2e', { s: 10 }); K.ball(0.07, p[0], 1.1, p[2], ORANGE, { s: 7 }); if (last) K.tube([[last[0], 0.95, last[2]], [(last[0] + p[0]) / 2, 0.8, (last[2] + p[2]) / 2], [p[0], 0.95, p[2]]], 0.028, ORANGE, { n: 6, s: 5 }); last = p; } } }
function hut(K, x, z, ry, c) {
  K.at(x, 0, z, ry, () => { K.box(2.5, 0.3, 2.1, 0, 0.15, 0, CON, { m: 'matte' }); for (let i = 0; i < 9; i++) K.box(0.27, 0.95, 2.02, -1.12 + i * 0.28, 0.78, 0, i % 2 ? '#8a5a34' : '#7d5030', { b: 0.03, m: 'matte' }); K.box(2.36, 1.15, 1.9, 0, 1.8, 0, '#2b3f4b', { m: 'win' }); for (const a of [-1.18, -0.4, 0.4, 1.18]) for (const b of [-0.96, 0.96]) K.box(0.09, 1.2, 0.09, a, 1.8, b, '#22302c'); for (const a of [-1.18, 1.18]) K.box(0.09, 1.2, 0.09, a, 1.8, 0, '#22302c'); K.box(2.5, 0.08, 2.05, 0, 1.24, 0, '#22302c'); K.box(3.1, 0.16, 2.8, 0, 2.5, 0, '#22302c', { r: [0.07, 0, 0] }); K.snow([-1.5, 2.49, 1.35], [3, 0, 0], [0, 0.19, -2.7], [0, 1, 0.07], 0.28, 5); K.box(0.7, 0.45, 0.06, 0.6, 0.9, 1.05, '#ffffff', { b: 0.02 }); K.cyl(0.025, 1.6, -1, 3.3, -0.8, ZINC, { m: 'steel', s: 5 }); });
}
// The curved machine housing that sits over a detachable station.
function housing(K, len, w, color, name, z0) {
  const arc = [], n = 12, r = 1.25, y = 5.7, L = len; for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + Math.PI * i / n * 0.98; arc.push([L / 2 - r + Math.cos(a) * r, y + r + Math.sin(a) * r]); } for (let i = 0; i <= n; i++) { const a = Math.PI / 2 + Math.PI * i / n; arc.push([-L / 2 + r + Math.cos(a) * r, y + r * 1 + Math.sin(a) * r]); }
  K.prof(arc, w - 0.6, 0, 0, z0, color, { b: 0.3 }); const grow = (k) => arc.map(([a, b]) => [a * (1 + (k + 0.3) * 2 / L), (b - y - r) * (1 + (k + 0.3) / r) + y + r]); K.prof(grow(0.02), 0.62, 0, 0, z0, '#ffffff'); for (const s of [-1, 1]) { K.prof(grow(0.024), 0.16, s * 0.5, 0, z0, '#1b262b'); K.prof(grow(0.012), 0.035, s * w * 0.28, 0, z0, '#1b262b'); } for (const u of [-0.25, 0, 0.25]) for (const s of [-1, 1]) K.box(0.03, 2.1, 0.035, s * (w / 2 + 0.005), y + r, z0 + u * L, '#1b262b'); K.box(w + 0.08, 0.5, L - 3, 0, y + 1.42, z0, '#1b262b', { m: 'dark', b: 0.1 }); K.box(w + 0.1, 0.1, L - 2.6, 0, y + 0.88, z0, '#ffffff'); for (let i = 0; i < 7; i++) for (const s of [-1, 1]) K.box(0.1, 0.52, 0.07, s * (w / 2 + 0.02), y + 1.42, z0 - L / 2 + 2.4 + i * (L - 4.8) / 6, '#4d5a60');
  K.box(w - 1, 0.35, L - 1.6, 0, y - 0.1, z0, '#39464a', { b: 0.08 }); for (const s of [-1, 1]) { K.sign(name, 4.6, 0.46, s * (w / 2 + 0.03), y + 0.5, z0 + 0.6, s * Math.PI / 2, color); for (let i = 0; i < 6; i++) K.box(0.05, 0.05, 1.1, s * (w / 2 + 0.03), y + 0.32 + i * 0.09, z0 - L / 2 + 2.2, '#1b262b'); }
  K.box(w * 0.72, 0.74, 0.16, 0, y + 1.25, z0 + L / 2 + 0.38, '#1b262b', { b: 0.05 }); K.sign(name, w * 0.68, 0.62, 0, y + 1.25, z0 + L / 2 + 0.47, 0, '#1b262b'); K.snow([-w / 2 + 0.55, y + 2.82, z0 + L / 2 - 1.2], [w - 1, 0, 0], [0, 0, -L + 2.4], [0, 1, 0], 0.32, 9); K.box(1, 0.18, 1, 1.4, y + 3.0, z0, ZINC, { b: 0.04, m: 'steel' }); K.rail([-w / 2 + 0.3, y + 2.78, z0 - L / 2 + 1.4], [-w / 2 + 0.3, y + 2.78, z0 + L / 2 - 1.4], 0.9, '#f2b632', { m: 'paint', gap: 2 });
}
// Rows of small tires speed the carriers up and slow them down.
function tires(K, g, z0, z1) { for (const s of [-1, 1]) { K.box(0.16, 0.2, z1 - z0, s * g + 0.5 * s, 5.42, (z0 + z1) / 2, '#39464a', { b: 0.03 }); K.box(0.1, 0.12, z1 - z0, s * g, 5.05, (z0 + z1) / 2, STEEL, { m: 'steel' }); for (let z = z0 + 0.3; z < z1; z += 0.6) { K.wheel(0.27, 0.16, s * g + 0.26 * s, 5.46, z, '#1b2023', { m: 'rubber' }); K.wheel(0.13, 0.18, s * g + 0.26 * s, 5.46, z, '#e8e4d8', { s: 10 }); } } }
function bullwheel(K, r, y, c) { K.ring(r, 0.13, 0, y, 0, c, { r: [Math.PI / 2, 0, 0], n: 40, s: 8 }); K.ring(r - 0.16, 0.07, 0, y, 0, '#1b2023', { r: [Math.PI / 2, 0, 0], n: 40, m: 'rubber' }); for (let i = 0; i < 8; i++) K.box(0.16, 0.2, r - 0.3, Math.sin(i * 0.785) * r / 2, y, Math.cos(i * 0.785) * r / 2, c, { b: 0.04, r: [0, i * 0.785, 0] }); K.cyl(0.42, 0.55, 0, y, 0, DARK, { m: 'steel', s: 16 }); }
export function chairStation(kind, color, name, top) {
  const K = new Kit(), g = kind.gauge / 2;
  if (kind.fast) {
    housing(K, 15, kind.gauge + 2.6, color, name, -3); tires(K, g, -9.6, 1.2); bullwheel(K, g, 5.25, '#c9ced0');
    for (const z of [-7, 0]) { K.box(1.5, 5.3, 0.9, 0, 2.65, z, CON, { b: 0.16, m: 'matte' }); K.box(3.4, 0.7, 1.1, 0, 5.1, z, '#39464a', { b: 0.12 }); } K.ladder(0.85, 0.3, 0, 5, ZINC, Math.PI / 2); K.box(0.7, 1.3, 0.5, -1.05, 0.9, 0, ZINC, { b: 0.05, m: 'steel' });
    for (const z of [-7.6, -4, -0.6]) K.box(3.6, 0.07, 0.24, 0, 5.0, z, '#fff3d6', { m: 'lamp' });
  } else {
    bullwheel(K, g, 5.2, color); K.box(1.3, 5, 1, 0, 2.4, 0.9, '#39464a', { b: 0.12 }); for (const s of [-1, 1]) K.bar([s * 1.9, 0, 3.4], [s * 0.4, 4.9, 1], 0.14, '#39464a'); K.box(1.9, 1.15, 2.6, 0, 6.25, 0.7, color, { b: 0.2 }); K.box(1.4, 0.5, 1.2, 0, 7, 0.9, '#39464a', { b: 0.1 }); for (let i = 0; i < 6; i++) K.box(1.92, 0.05, 0.06, 0, 5.95 + i * 0.11, 2.02, '#1b262b'); K.cyl(0.3, 0.9, 0, 7.5, 0.2, STEEL, { m: 'steel' }); K.sign(name, 2.3, 0.45, 0.97, 6.3, 0.7, Math.PI / 2, color); K.sign(name, 1.7, 0.36, 0, 6.6, 2.02, 0, color); K.flat(1.8, 2.5, 0, 6.82, 0.7, 0.2, 3); K.ladder(0.7, 0.2, 0.9, 5, ZINC, Math.PI / 2); K.rail([-1.2, 4.6, 2.1], [1.2, 4.6, 2.1], 1, '#f2b632', { m: 'paint' }); K.box(2.6, 0.08, 1.2, 0, 4.58, 1.6, ZINC, { m: 'steel' });
  }
  hut(K, g + 4.2, top ? -2.5 : -1.5, top ? 0 : 0.2, color);
  if (top) { K.box(kind.gauge + 1.4, 0.12, 0.35, 0, 0.09, -5.6, '#2467c9', { m: 'matte' }); K.at(-g - 3, 0, -4, 0.5, () => { K.cyl(0.05, 2.4, 0, 1.2, 0, '#5b3a26', { s: 6 }); K.sign('UNLOAD HERE', 1.7, 0.5, 0, 2, 0.06, 0, '#d93f12'); }); }
  else { K.box(g * 2 + 0.6, 0.08, 2.6, 0, 0.06, 2.9 + g, '#59666b', { m: 'rubber', b: 0.03 }); for (let i = 0; i < 9; i++) K.box(g * 2 + 0.5, 0.02, 0.06, 0, 0.11, 1.8 + g + i * 0.28, '#7d898d', { m: 'rubber' }); K.box(g * 2 + 1.6, 0.1, 0.25, 0, 0.08, 1.4 + g, ORANGE, { m: 'matte' }); gates(K, 5.2, g + 5.6, '#123f36'); maze(K, 6, g + 6.6, 10.4); K.at(-4.6, 0, g + 6, 0.35, () => { for (const x of [-0.8, 0.8]) K.box(0.16, 2.6, 0.16, x, 1.3, 0, '#5b3a26', { b: 0.03, m: 'matte' }); K.box(2, 1.3, 0.1, 0, 1.75, 0, '#6d4527', { b: 0.04, m: 'matte' }); K.sign(name, 1.8, 0.45, 0, 2.05, 0.07, 0, '#123f36'); K.sign('Lower your bar', 1.8, 0.4, 0, 1.5, 0.07, 0, '#ffffff', '#14211e'); K.flat(2.1, 0.3, 0, 2.42, 0, 0.14, 6); }); }
  return K;
}
// The gondola hall: timber arches over the machine, with a glass end wall.
export function hall(color, name, g) {
  const K = new Kit(), W = 9.2, L = 19, hs = (x) => 9.4 - (x / W) ** 2 * 5.6; housing(K, 15, g * 2 + 2.2, color, name, -2); tires(K, g, -8.6, 1.6); bullwheel(K, g, 5.25, '#c9ced0');
  for (const z of [-6.6, 0.4]) { K.box(1.1, 5.3, 0.9, 0, 2.65, z, CON, { b: 0.14, m: 'matte' }); K.box(3.4, 0.6, 1, 0, 5.1, z, '#39464a', { b: 0.1 }); }
  K.box(W * 2 + 0.6, 0.24, L, 0, 0.04, -0.5, '#b7b2a8', { m: 'matte' }); for (let i = 0; i < 14; i++) K.box(0.5, 0.02, 0.1, -g - 1.5, 0.18, -9 + i * 1.2, '#f2b632'), K.box(0.5, 0.02, 0.1, g + 1.5, 0.18, -9 + i * 1.2, '#f2b632');
  for (let i = 0; i < 7; i++) { const z = -9.6 + i * 3.05; for (let k = 0; k < 16; k++) { const a = -W + W * 2 * k / 16, b = a + W / 8; K.bar([a, hs(a), z], [b, hs(b), z], 0.2, '#a8713f', { m: 'matte', s: 6 }); } for (const s of [-1, 1]) { K.bar([s * W, 3.8, z], [s * W, 0.2, z], 0.22, '#a8713f', { m: 'matte', s: 6 }); K.box(0.7, 0.7, 0.7, s * W, 0.4, z, '#7d7770', { b: 0.1, m: 'matte' }); K.bar([s * W, 2.2, z], [s * (W - 2.1), hs(W - 2.1), z], 0.1, '#8a5a34', { m: 'matte' }); } }
  for (let k = 0; k <= 8; k++) { const x = -W + W * 2 * k / 8; K.bar([x, hs(x) + 0.12, -9.9], [x, hs(x) + 0.12, 9], 0.09, '#8a5a34', { m: 'matte', s: 5 }); }
  for (let k = 0; k < 22; k++) { const a = -W - 0.9 + (W * 2 + 1.8) * k / 22, b = a + (W * 2 + 1.8) / 22, y = (hs(a) + hs(b)) / 2 + 0.32, t = Math.atan2(hs(b) - hs(a), b - a); K.box(Math.hypot(b - a, hs(b) - hs(a)) + 0.02, 0.1, 20.6, (a + b) / 2, y, -0.5, '#3a4649', { r: [0, 0, t] }); K.box(0.07, 0.14, 20.6, a, hs(a) + 0.4, -0.5, '#4a585c', { r: [0, 0, t] }); }
  for (const [a, b, c] of [[-7.6, -1.6, 0.96], [-1.8, 4, 1], [4, 8.2, 0.9]]) K.snow([a, hs(a) + 0.4, 9.4], [b - a, hs(b) - hs(a), 0], [0, 0, -19.6 * c], [-(hs(b) - hs(a)), b - a, 0], 0.42, 12 + a);
  // Glass end wall and doors, on the arrival side
  const e = 9; for (let i = 0; i < 12; i++) { const x = -W + 0.77 + i * 1.53, y = hs(x) - 0.25; if (Math.abs(x) < 3.2) K.box(1.42, y - 3.1, 0.06, x, 3.1 + (y - 3.1) / 2, e, '#4a6a78', { m: 'glass' }); else K.box(1.42, y - 0.4, 0.06, x, 0.3 + (y - 0.4) / 2, e, '#4a6a78', { m: 'glass' }); K.box(0.1, y - 0.2, 0.16, x + 0.765, y / 2, e, '#22302c'); } for (const y of [3, 5.6]) K.box(W * 1.86, 0.14, 0.18, 0, y, e, '#22302c');
  for (const x of [-2.3, -0.8, 0.8, 2.3]) { K.box(1.4, 2.7, 0.05, x, 1.5, e + 0.05, '#5a7a88', { m: 'glass' }); K.box(0.07, 0.9, 0.1, x + (x > 0 ? -0.5 : 0.5) * 1, 1.5, e + 0.12, STEEL, { m: 'steel' }); } K.box(7, 0.2, 2.2, 0, 3.15, e + 1.1, '#6d4527', { b: 0.06, m: 'matte' }); K.flat(6.9, 2.1, 0, 3.24, e + 1.1, 0.26, 4); for (const x of [-3.2, 3.2]) K.bar([x, 0.1, e + 2], [x, 3.1, e + 2], 0.13, '#a8713f', { m: 'matte' }); K.sign(name, 7.4, 1.05, 0, 4.3, e + 0.22, 0, color); for (const x of [-2.6, 0, 2.6]) K.cyl(0.14, 0.05, x, 3.02, e + 1.2, '#fff3d6', { m: 'lamp' });
  for (const s of [-1, 1]) for (const z of [-6, 0, 6]) { K.bar([s * 5.6, hs(5.6), z], [s * 5.6, 5.2, z], 0.02, DARK); K.cyl(0.36, 0.3, s * 5.6, 5.1, z, '#22302c', { top: 0.12 }); K.cyl(0.3, 0.05, s * 5.6, 4.94, z, '#fff3d6', { m: 'lamp' }); }
  gates(K, 5.6, 6.4, '#123f36'); maze(K, 6.4, e + 3.2, 7.8); return K;
}
export function tramDock(color, name) {
  const K = new Kit(), G = 4.6, r = rng(3); // two bays with a platform between, under one big tilted roof
  const stones = (x0, x1, y1, z, ry) => K.at(0, 0, 0, ry || 0, () => { for (let y = 0; y < y1; y += 0.55) for (let x = x0; x < x1;) { const w = Math.min(x1 - x, 0.6 + r() * 0.9), k = 0.85 + r() * 0.3; K.box(w - 0.05, 0.5, 0.35, x + w / 2, y + 0.27, z, ['#8b8781', '#7a766f', '#98938b', '#6f6b66'][(r() * 4) | 0], { b: 0.07, m: 'matte' }); x += w; } });
  K.box(17, 2, 12, 0, 1, 5.5, CON, { b: 0.1, m: 'matte' }); stones(-8.6, 8.6, 2.1, 11.6); stones(-11.4, 0.6, 2.1, 8.6, -Math.PI / 2 * -1); stones(-0.6, 11.4, 2.1, 8.6, -Math.PI / 2);
  K.box(5, 0.2, 13, 0, 2.08, 5, '#8a5a34', { m: 'matte' }); for (const s of [-1, 1]) { K.box(4.4, 0.2, 5, s * G, 2.08, 9, '#8a5a34', { m: 'matte' }); K.box(0.4, 0.5, 9, s * (G - 2.1), 1.9, 2.4, '#1d2428', { m: 'rubber', b: 0.1 }); K.rail([s * (G - 2.3), 2.15, -1.3], [s * (G - 2.3), 2.15, 1.6], 1.1, '#f2b632', { m: 'paint' }); }
  for (const x of [-8.2, -2.4, 2.4, 8.2]) for (const z of [-0.6, 5, 11]) { const h = 10.6 - z * 0.12 + Math.abs(x) * 0.02; K.box(0.5, h, 0.5, x, h / 2, z, '#a8713f', { b: 0.06, m: 'matte' }); K.box(0.7, 0.3, 0.7, x, 2.2, z, DARK, { b: 0.04, m: 'steel' }); for (const s of [-1, 1]) K.bar([x, h - 1.8, z], [x, h - 0.1, z + s * 1.6], 0.12, '#8a5a34', { m: 'matte' }); }
  for (const z of [-0.6, 5, 11]) K.box(19, 0.6, 0.4, 0, 10.8 - z * 0.12, z, '#a8713f', { b: 0.06, m: 'matte' }); for (let i = 0; i < 20; i++) K.box(0.18, 0.34, 16.6, -9.5 + i, 11.2 - 5 * 0.12, 4.8, '#8a5a34', { m: 'matte', r: [0.12, 0, 0] });
  K.box(21, 0.3, 17.6, 0, 11.5 - 0.6, 4.8, '#2c3639', { r: [0.12, 0, 0], b: 0.06 }); K.box(21.1, 0.42, 0.2, 0, 11.86, -3.9, color, { b: 0.05 }); K.snow([-10.3, 11.02 - 0.98, 13.3], [20.6, 0, 0], [0, 2.02, -16.9], [0, 1, 0.12], 0.55, 8);
  for (const s of [-1, 1]) { for (let i = 0; i < 6; i++) { K.box(0.06, 5.4, 1.85, s * 8.3, 6, 0.4 + i * 2, '#4a6a78', { m: 'glass' }); K.box(0.14, 5.6, 0.1, s * 8.32, 6, 1.4 + i * 2, '#22302c'); } K.box(0.16, 0.14, 11.6, s * 8.32, 6, 5.2, '#22302c'); K.box(0.16, 0.14, 11.6, s * 8.32, 3.2, 5.2, '#22302c'); }
  for (let i = 0; i < 10; i++) { const x = -7.3 + i * 1.62; if (Math.abs(x) > 2) K.box(1.5, 5.2, 0.06, x, 6, 11.2, '#4a6a78', { m: 'glass' }); K.box(0.1, 5.6, 0.14, x + 0.81, 6, 11.22, '#22302c'); } K.box(3.4, 3, 0.1, 0, 3.7, 11.25, '#2b3f4b', { m: 'win' }); K.box(3.8, 0.24, 1.8, 0, 5.35, 12, '#6d4527', { b: 0.05, m: 'matte' });
  for (let i = 0; i < 6; i++) K.box(5, 0.34, 0.42, 0, 0.17 + i * 0.34, 14.2 - i * 0.42, CON, { b: 0.03, m: 'matte' }); for (const s of [-1, 1]) K.rail([s * 2.4, 0.2, 14.2], [s * 2.4, 2.1, 12], 1, STEEL);
  // The great wheel that hauls the cabins, on show behind the glass
  K.at(0, 7.4, 8.8, [0.5, 0, 0], () => { K.ring(1.75, 0.16, 0, 0, 0, color, { r: [Math.PI / 2, 0, 0], n: 44, s: 8 }); for (let i = 0; i < 6; i++) K.box(0.18, 0.18, 1.6, Math.sin(i * 1.047) * 0.86, 0, Math.cos(i * 1.047) * 0.86, color, { b: 0.04, r: [0, i * 1.047, 0] }); K.cyl(0.4, 0.8, 0, 0, 0, DARK, { m: 'steel' }); }); K.box(2, 1.5, 1.2, 0, 2.9, 8.9, '#39464a', { b: 0.14 }); K.bar([0, 3.6, 8.9], [0, 7.2, 8.8], 0.2, '#39464a');
  for (const s of [-1, 1]) for (const d of [-0.55, 0.55]) K.box(0.24, 0.5, 2.6, s * G + d, 8.7, 1.2, '#39464a', { b: 0.06 }); K.sign(name, 8, 1.2, 0, 9.75, 13.75, 0, color); K.box(8.3, 1.4, 0.16, 0, 9.75, 13.64, '#22302c', { b: 0.04 }); K.sign(name, 6, 0.36, 0, 11.86, -4.02, Math.PI, color); for (const x of [-6, -2, 2, 6]) K.cyl(0.2, 0.08, x, 9.7, 4, '#fff3d6', { m: 'lamp' }); return K;
}
export function tramTower(h, color) { const K = new Kit(); lattice(K, h, 3, 1.15, color); K.box(11.4, 0.55, 0.7, 0, h, 0, color, { b: 0.08 }); K.box(11.4, 0.4, 0.6, 0, h - 1.7, 0, color, { b: 0.06 }); for (let i = 0; i < 10; i++) K.bar([-5.5 + i * 1.1, h - (i % 2 ? 0 : 1.7), 0], [-4.4 + i * 1.1, h - (i % 2 ? 1.7 : 0), 0], 0.07, color); for (const s of [-1, 1]) { for (const d of [-0.55, 0.55]) K.prof(Array.from({ length: 13 }, (_, i) => { const a = Math.PI * (0.25 + 0.5 * i / 12); return [Math.cos(a) * 4, Math.sin(a) * 4 - 3.86]; }).concat([[-2.6, -1.2], [2.6, -1.2]].reverse()), 0.24, s * 4.6 + d, h + 0.55, 0, ZINC, { m: 'steel' }); K.rail([s * 6.2, h - 0.9, -2.4], [s * 6.2, h - 0.9, 2.4], 1, '#f2b632', { m: 'paint' }); K.box(0.9, 0.06, 4.8, s * 5.8, h - 0.92, 0, ZINC, { m: 'steel' }); } K.ladder(1.2, 0.5, 0, h - 1, ZINC, Math.PI / 2); return K; }

// ------------------------------------------------------------ T-bars
export function tbar(color) { const K = new Kit(), S = { m: 'steel' }; K.box(0.16, 0.12, 0.3, 0, 0, 0, DARK, { b: 0.03, ...S }); K.cyl(0.2, 0.34, 0, -0.3, 0, color, { s: 14, r: [0, 0, Math.PI / 2] }); K.bar([0, -0.4, 0], [0, -2.5, -0.35], 0.03, STEEL, S); K.bar([-0.62, -2.5, -0.35], [0.62, -2.5, -0.35], 0.045, '#30383c', { m: 'rubber' }); for (const s of [-1, 1]) K.ball(0.065, s * 0.62, -2.5, -0.35, color, { s: 8 }); return K; }
export function tbarMast(h, color, drive) { const K = new Kit(); K.box(1, 0.5, 1, 0, 0.1, 0, CON, { m: 'matte', b: 0.08 }); K.cyl(0.18, h, 0, h / 2, 0, '#39464a', { top: 0.13 }); K.box(2.9, 0.2, 0.2, 0, h, 0, '#39464a', { b: 0.04 }); for (const s of [-1, 1]) { K.bar([0, h - 0.8, 0], [s * 1.1, h - 0.1, 0], 0.05, '#39464a'); if (!drive) for (const z of [-0.22, 0.22]) K.wheel(0.17, 0.09, s * 1.3, h - 0.2, z, STEEL, { m: 'steel' }); } K.cyl(0.32, 1.7, 0, 1.2, 0, ORANGE, { m: 'matte', s: 9 }); if (drive) { K.ring(1.3, 0.08, 0, h - 0.22, 0, color, { r: [Math.PI / 2, 0, 0] }); for (let i = 0; i < 6; i++) K.bar([0, h - 0.22, 0], [Math.sin(i * 1.047) * 1.3, h - 0.22, Math.cos(i * 1.047) * 1.3], 0.05, color); K.box(1, 0.9, 1.1, 0, h + 0.5, 0, color, { b: 0.14 }); K.flat(0.95, 1.05, 0, h + 0.95, 0, 0.16, 3); } return K; }
