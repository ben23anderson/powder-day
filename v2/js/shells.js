// Shapes for attractions, the village, decorations, event gear and landmarks. Built from the same walls and roofs as every other building.
import * as T from '../vendor/three.js';
import { SNOW, TIMBER, DARK, STONE, PLASTER, STEEL, GLASS, part, box } from './models.js';

const JOLLY = ['#e8481c', '#1467c8', '#f3b51b', '#1e9e6a', '#d2246a', '#f2f4f5'], ICE = '#b9dcec', SIDE = Math.PI / 2, RED = '#d93f12', BLUE = '#1467c8', GOLD = '#d9a62e';
const tube = (r0, r1, h, color, x, y, z, n = 10) => part(new T.CylinderGeometry(r0, r1, h, n), color, x, y + h / 2, z);
const cone = (r, h, color, x, y, z, n = 8) => part(new T.ConeGeometry(r, h, n), color, x, y + h / 2, z);
const ball = (r, color, x, y, z) => part(new T.IcosahedronGeometry(r, 1), color, x, y, z);
const dome = (r, x, y, z, n = 18) => part(new T.SphereGeometry(r, n, 8, 0, Math.PI * 2, 0, SIDE), GLASS, x, y, z);
/** @private A straight bar between two points. */
function bar(w, color, a, b) {
  const p = new T.Vector3(...a), q = new T.Vector3(...b), d = q.clone().sub(p), l = d.length(), g = new T.CylinderGeometry(w, w, l, 5).applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()));
  return part(g, color, ...p.add(q).multiplyScalar(0.5).toArray());
}
/** @private A string of bulbs that sags between two posts. */
function bulbs(o, a, b, n = 8, sag = 1.6) { for (let i = 0; i <= n; i++) { const t = i / n; o.glass.push(box(0.5, 0.5, 0.5, GLASS, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t)); } }
/** @private A pointed tent, square or long. */
function tent(o, x, z, w, d, color, h = 3) {
  for (const a of [-1, 1]) for (const b of [-1, 1]) o.body.push(box(0.25, h, 0.25, STEEL, x + a * w / 2, 0, z + b * d / 2));
  o.body.push(part(new T.ConeGeometry(0.72, 2.6, 4, 1).rotateY(Math.PI / 4).scale(w, 1, d), color, x, h + 1.3, z), box(w * 0.98, 0.7, d * 0.98, color, x, h - 0.6, z));
}
/** @private A little person, for statues and medal stages. */
const figure = (o, x, y, z, color, k = 1) => o.body.push(tube(0.5 * k, 0.7 * k, 3 * k, color, x, y, z, 6), ball(0.6 * k, color, x, y + 3.5 * k, z));

export const moreShells = ({ wing, roof, gable, chimney, terrace, firePit, style }) => ({
  // ---------------------------------------------------------- attractions
  rink(o, n) {
    const w = [24, 34, 40][n - 1], d = [16, 21, 24][n - 1];
    o.body.push(box(w, 0.5, d, ICE, 0, 0.3, 4));
    for (const z of [4 - d / 2, 4 + d / 2]) o.body.push(box(w + 0.6, 1.5, 0.4, '#f2f4f5', 0, 0.3, z), box(w + 0.6, 0.3, 0.5, RED, 0, 1.8, z));
    for (const x of [-w / 2, w / 2]) o.body.push(box(0.4, 1.5, d, '#f2f4f5', x, 0.3, 4), box(0.5, 0.3, d, RED, x, 1.8, 4));
    // Skaters, frozen mid-turn.
    for (let i = 0; i < 4 + n * 4; i++) figure(o, Math.cos(i * 2.4) * w * 0.36 * ((i % 3 + 2) / 4), 0.8, 4 + Math.sin(i * 2.4) * d * 0.34 * ((i % 4 + 2) / 5), JOLLY[i % 5], 0.8);
    if (n < 3) { wing(o, 6 + n * 4, 6, 1, 0, -16 + n, 0, '#2f6f8f'); for (const x of [-w / 2, w / 2]) for (const z of [4 - d / 2, 4 + d / 2]) o.body.push(box(0.3, 6, 0.3, DARK, x, 0, z)); if (n === 2) for (const z of [4 - d / 2, 4 + d / 2]) bulbs(o, [-w / 2, 6, z], [w / 2, 6, z], 14); return; }
    wing(o, 30, 8, 2, 0, -14, 0, '#2f6f8f');
    // The arena roof: a shallow glass vault on steel ribs.
    for (let i = 0; i <= 5; i++) { const x = -w / 2 + i * w / 5; for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI, b = (k + 1) / 8 * Math.PI; o.body.push(bar(0.35, STEEL, [x, 1 + Math.sin(a) * 11, 4 - Math.cos(a) * (d / 2 + 1)], [x, 1 + Math.sin(b) * 11, 4 - Math.cos(b) * (d / 2 + 1)])); } }
    o.body.push(box(w, 0.4, 8, SNOW, 0, 11.6, 4));
  },
  tubing(o, n) {
    // A built hill with a lane for each tube, and a run-out at the bottom.
    const lanes = [3, 5, 7][n - 1], w = lanes * 4.4, h = 9 + n * 2;
    o.body.push(part(new T.ExtrudeGeometry(new T.Shape([new T.Vector2(-24, 0), new T.Vector2(24, 0), new T.Vector2(14, 0.9), new T.Vector2(-13, h), new T.Vector2(-20, h)]), { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2).rotateY(-SIDE), SNOW, 0, 0, 0));
    const fall = Math.atan2(h - 0.9, 27), long = Math.hypot(27, h - 0.9);
    for (let i = 0; i <= lanes; i++) o.body.push(part(new T.BoxGeometry(0.9, 0.9, long).rotateX(fall), '#cfe0ea', (i - lanes / 2) * 4.4, (h + 0.9) / 2 + 0.3, 0.5));
    for (let i = 0; i < lanes * 2; i++) { const t = ((i * 0.37) % 1), z = -13 + t * 27, x = (i % lanes - (lanes - 1) / 2) * 4.4; o.body.push(part(new T.TorusGeometry(1.2, 0.5, 6, 12).rotateX(SIDE + fall), JOLLY[i % 5], x, h - t * (h - 0.9) + 0.6, z)); figure(o, x, h - t * (h - 0.9) + 0.5, z, JOLLY[(i + 2) % 6], 0.6); }
    // The way back up.
    o.body.push(part(new T.BoxGeometry(2.2, 0.4, long).rotateX(fall), '#3a444b', w / 2 + 3, (h + 0.9) / 2, 0.5));
    wing(o, 8 + n * 2, 6, 1, -w / 2 - 6, 18, 0, '#1e9e6a');
    if (n === 3) for (const x of [-w / 2 - 1, w / 2 + 1]) { o.body.push(box(0.4, h + 9, 0.4, STEEL, x, 0, -16), box(0.4, 9, 0.4, STEEL, x, 0, 16)); bulbs(o, [x, h + 9, -16], [x, 9, 16], 14, 1); }
  },
  coaster(o, n) {
    // Only the station stands here. Its track is laid over the real ground, so it's drawn with the resort.
    wing(o, 20, 9, 1, 0, 6, 0, '#93392a'); o.body.push(box(8, 0.8, 16, TIMBER, 0, 0.6, -7), ...[-3.6, 3.6].map((x) => box(0.4, 5, 0.4, DARK, x, 0.6, -14)), box(9, 0.5, 14, style().trim, 0, 5.6, -8), box(8.6, 0.4, 13.6, SNOW, 0, 6.1, -8));
    if (n === 2) { wing(o, 9, 9, 2, -10, 5, 0, '#93392a'); o.glass.push(box(9, 2, 0.4, GLASS, 0, 7.6, 11)); }
  },
  // ---------------------------------------------------------- village
  shops(o, n) {
    if (n === 1) { for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 8; o.body.push(box(5.4, 1.4, 3, TIMBER, x, 0.3, 0), box(5.8, 0.4, 4.6, JOLLY[i], x, 4.2, 0.2), box(5.2, 0.3, 4, SNOW, x, 4.6, 0)); for (const a of [-2.6, 2.6]) o.body.push(box(0.25, 4, 0.25, DARK, x + a, 0.3, 2), box(0.25, 4, 0.25, DARK, x + a, 0.3, -1.4)); o.glass.push(box(4.6, 0.5, 2.2, GLASS, x, 1.7, 0)); } return bulbs(o, [-15, 5.6, 3], [15, 5.6, 3], 20, 0.6); }
    const colors = ['#c8973f', '#2f6f8f', '#93392a', '#2f6b4a', '#7d5a8c'], k = n + 1;
    for (let i = 0; i < k; i++) { const x = (i - (k - 1) / 2) * 10.4; wing(o, 9.6, 11, n - 1 + (i % 2), x, 0, 0, colors[i]); o.glass.push(box(7.4, 2.6, 0.3, GLASS, x, 0.9, 5.7)); o.body.push(part(new T.BoxGeometry(8.4, 0.25, 2.6).rotateX(0.35), colors[(i + 2) % 5], x, 4.3, 6.6)); }
    if (n === 3) { o.glass.push(part(new T.CylinderGeometry(5, 5, 26, 14, 1, false, 0, Math.PI).rotateZ(SIDE).rotateY(0), GLASS, 0, 4, 12)); for (const x of [-13, 0, 13]) o.body.push(box(0.5, 9, 0.5, STEEL, x, 0, 7.2)); }
  },
  spa(o, n) {
    if (n > 1) wing(o, 20 + n * 3, 11, n === 3 ? 2 : 1, 0, -6, 0, '#9a6238'); else wing(o, 11, 7, 1, 0, -6, 0, '#9a6238');
    if (n === 3) { wing(o, 14, 10, 2, -11, 0, SIDE, STONE); o.glass.push(dome(6, 11, 1, 0)); }
    for (let i = 0; i < 2 + n * 2; i++) { const x = (i - (1 + n * 2) / 2) * 5.4, z = 8 + (i % 2) * 5; o.body.push(tube(2.3, 2.3, 1.3, TIMBER, x, 0.2, z, 14), tube(2, 2, 0.2, '#4fc0cf', x, 1.4, z, 14), ball(0.5, '#e8c3a4', x + 1, 1.9, z)); for (let s = 0; s < 3; s++) o.body.push(ball(0.6 + s * 0.3, '#e9f1f5', x - 0.6 + s * 0.5, 3 + s * 1.5, z)); }
  },
  cinema(o, n) {
    wing(o, 15 + n * 4, 12 + n * 2, n > 2 ? 3 : 2, 0, -2, 0, '#7d2b3a');
    const z = 5 + n, y = 4.2;
    o.body.push(box(14 + n * 2, 2.6, 3.4, '#22282c', 0, y, z + 0.6)); o.glass.push(box(13 + n * 2, 1.8, 0.3, GLASS, 0, y + 0.4, z + 2.4)); bulbs(o, [-7 - n, y + 2.9, z + 2.3], [7 + n, y + 2.9, z + 2.3], 18, 0);
    if (n > 1) { o.body.push(box(2.6, 13, 1.4, RED, 0, y + 2, z + 0.6)); o.glass.push(box(1.6, 11, 1.8, GLASS, 0, y + 3, z + 0.6)); }
  },
  square(o, n) {
    const r = 9 + n * 3;
    o.body.push(tube(r, r, 0.5, '#a9a49d', 0, 0.1, 0, 28), tube(r * 0.6, r * 0.6, 0.2, '#8f8a84', 0, 0.6, 0, 28), tube(3 + n * 0.5, 3.4 + n * 0.5, 1.2, STONE, 0, 0.6, 0, 12));
    if (n === 1) cone(1, 1, SNOW, 0, 0, 0); else { o.body.push(tube(0.6, 0.9, 5, STONE, 0, 1.6, 0), tube(2, 0.6, 1, STONE, 0, 6, 0, 12), cone(1.3, 4 + n, ICE, 0, 6.6, 0, 7)); for (let i = 0; i < 7; i++) o.body.push(cone(0.4, 2.6, ICE, Math.cos(i) * 2.6, 1.6, Math.sin(i) * 2.6, 5)); }
    if (n === 1) o.body.push(cone(2.4, 7, '#174a38', 0, 1.6, 0), cone(1.6, 5, '#1d5a4c', 0, 5.6, 0));
    const posts = 4 + n * 2;
    for (let i = 0; i < posts; i++) { const a = i / posts * Math.PI * 2, b = (i + 1) / posts * Math.PI * 2, p = (q) => [Math.cos(q) * r * 0.94, 6.4, Math.sin(q) * r * 0.94]; o.body.push(box(0.3, 6.6, 0.3, DARK, p(a)[0], 0, p(a)[2])); if (n > 1) bulbs(o, p(a), p(b), 6, 0.8); else o.glass.push(box(0.8, 1, 0.8, GLASS, p(a)[0], 6, p(a)[2])); o.body.push(box(3, 0.5, 0.9, TIMBER, Math.cos(a + 0.3) * r * 0.72, 1, Math.sin(a + 0.3) * r * 0.72, -a - 0.3 + SIDE)); }
    if (n === 3) for (const x of [-r * 0.7, r * 0.7]) firePit(o, x, 0);
  },
  clock(o) {
    const k = style();
    o.body.push(box(7, 3, 7, STONE, 0, -0.4, 0), box(5.4, 20, 5.4, k.wall || PLASTER, 0, 2, 0), box(6.6, 0.8, 6.6, k.trim, 0, 15, 0), box(6.8, 0.8, 6.8, k.trim, 0, 22, 0), part(new T.ConeGeometry(5.2, 9, 4).rotateY(Math.PI / 4), k.roof === SNOW ? '#2f5b46' : k.roof, 0, 27.2, 0), tube(0.15, 0.15, 3, GOLD, 0, 31, 0, 5));
    for (let i = 0; i < 4; i++) { const a = i * SIDE, x = Math.sin(a) * 2.85, z = Math.cos(a) * 2.85; o.glass.push(part(new T.CylinderGeometry(2, 2, 0.3, 20).rotateX(SIDE), GLASS, x, 19, z, a)); o.body.push(box(0.25, 1.6, 0.2, SNOW, Math.sin(a) * 3.1, 19, Math.cos(a) * 3.1, a), part(new T.BoxGeometry(1.2, 0.25, 0.2).translate(0.5, 0, 0), SNOW, Math.sin(a) * 3.1, 19, Math.cos(a) * 3.1, a)); }
  },
  // ---------------------------------------------------------- decorations
  fire(o) { firePit(o, 0, 0); for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283; o.body.push(part(new T.CylinderGeometry(0.4, 0.4, 2.6, 6).rotateZ(SIDE), TIMBER, Math.cos(a) * 3.3, 0.5, Math.sin(a) * 3.3, -a + SIDE)); } },
  sign(o) { o.body.push(box(0.4, 5, 0.4, DARK, -3, 0, 0), box(0.4, 5, 0.4, DARK, 3, 0, 0), box(7, 3.2, 0.3, '#123f36', 0, 1.6, 0), box(5.6, 2, 0.1, '#eef3f8', 0, 2.2, 0.22), box(0.4, 1.6, 0.1, '#1f8a4c', -1.6, 2.4, 0.3), box(0.4, 1.2, 0.1, BLUE, 0, 2.6, 0.3, 0), box(0.4, 1.7, 0.1, '#15191c', 1.4, 2.3, 0.3), box(7.6, 0.3, 1.2, SNOW, 0, 5, 0)); },
  flags(o) { for (let i = 0; i < 5; i++) { const x = (i - 2) * 2.4; o.body.push(tube(0.13, 0.13, 9, STEEL, x, 0, 0, 5), box(0.12, 3.2, 1.5, JOLLY[i], x, 5.6, 0.8)); } },
  strings(o) { const p = [[-6, -4], [6, -4], [6, 4], [-6, 4]]; for (const [x, z] of p) o.body.push(box(0.35, 7, 0.35, DARK, x, 0, z)); for (let i = 0; i < 4; i++) { const a = p[i], b = p[(i + 1) % 4]; bulbs(o, [a[0], 6.8, a[1]], [b[0], 6.8, b[1]], 7, 0.9); } bulbs(o, [-6, 6.8, -4], [6, 6.8, 4], 9, 1.2); bulbs(o, [6, 6.8, -4], [-6, 6.8, 4], 9, 1.2); },
  spruce(o) { o.body.push(tube(0.8, 1, 3, DARK, 0, 0, 0)); for (let i = 0; i < 5; i++) { const r = 5.6 - i, y = 2 + i * 3; o.body.push(cone(r, 5.4, i % 2 ? '#1d5a4c' : '#174a38', 0, y, 0, 10)); for (let k = 0; k < 9 - i; k++) { const a = k / (9 - i) * 6.283 + i; o.glass.push(box(0.6, 0.6, 0.6, GLASS, Math.cos(a) * r * 0.82, y + 0.9, Math.sin(a) * r * 0.82)); } } o.body.push(part(new T.OctahedronGeometry(1.4), GOLD, 0, 20.6, 0)); },
  statue(o, n) { const c = ['#8f989d', '#7c5a34', GOLD][n - 1]; o.body.push(box(5, 1, 5, STONE, 0, 0, 0), box(3.8, 2.6, 3.8, STONE, 0, 1, 0), part(new T.BoxGeometry(0.7, 0.25, 6).rotateX(-0.2), c, -0.7, 4.6, 0), part(new T.BoxGeometry(0.7, 0.25, 6).rotateX(-0.2), c, 0.7, 4.6, 0), bar(0.55, c, [0, 4.7, -0.3], [0, 6.4, 0.7]), bar(0.75, c, [0, 6.4, 0.7], [0, 8.8, 0]), ball(0.8, c, 0, 9.8, 0.3), bar(0.25, c, [0.6, 8.4, 0.2], [2.4, 7, 1.4]), bar(0.25, c, [-0.6, 8.4, 0.2], [-2.4, 7, 1.4]), bar(0.1, c, [2.4, 7.4, 1.4], [2.8, 4, -1.8]), bar(0.1, c, [-2.4, 7.4, 1.4], [-2.8, 4, -1.8])); },
  // ---------------------------------------------------------- event gear
  start(o) { o.body.push(box(9, 1.6, 9, TIMBER, 0, 0, 0), box(8, 4, 6, BLUE, 0, 1.6, -1), box(9, 0.6, 8, SNOW, 0, 5.6, -0.6), box(4, 3, 0.4, '#15191c', 0, 1.6, 2.1), part(new T.BoxGeometry(4.4, 0.4, 6).rotateX(0.35), SNOW, 0, 0.8, 6.4), box(6, 1.2, 0.3, '#ffffff', 0, 4.4, 2.2), box(0.2, 7, 0.2, STEEL, 3.8, 5, -3), box(0.1, 1.5, 2.6, RED, 3.8, 10, -1.6)); },
  finish(o) { o.body.push(box(14, 1.2, 8, '#22282c', 0, 0, 0), box(6, 4.6, 5, RED, -3, 1.2, -1), box(6.8, 0.6, 5.8, SNOW, -3, 5.8, -1), box(0.6, 12, 0.6, STEEL, 3, 0, -1), box(0.6, 12, 0.6, STEEL, 9, 0, -1), box(9, 7, 0.8, '#15191c', 6, 6, -1)); o.glass.push(box(5, 2, 0.3, GLASS, -3, 2.6, 1.6)); for (let i = 0; i < 4; i++) o.glass.push(box(7.6, 0.9, 0.3, GLASS, 6, 7 + i * 1.4, -0.5)); },
  screen(o, n) { const w = n === 2 ? 18 : 12, h = n === 2 ? 10 : 7; for (const x of [-w / 2 + 1, w / 2 - 1]) o.body.push(box(0.8, h + 6, 0.8, STEEL, x, 0, 0), bar(0.3, STEEL, [x, 8, 0], [x, 0, -5])); o.body.push(box(w + 1, h + 1, 1, '#15191c', 0, 5, 0)); o.glass.push(box(w, h, 0.3, GLASS, 0, 5.5, 0.6)); o.body.push(box(w * 0.6, 1, 0.2, '#ffffff', 0, 6.2, 0.8), box(w * 0.26, h * 0.4, 0.2, BLUE, -w * 0.3, 8, 0.8), box(w * 0.4, h * 0.12, 0.2, RED, w * 0.16, 9, 0.8)); },
  tower(o) { for (const x of [-1, 1]) for (const z of [-1, 1]) o.body.push(bar(0.22, STEEL, [x * 1.6, 0, z * 1.6], [x * 0.7, 24, z * 0.7])); for (let y = 3; y < 23; y += 4) { const k = 1.6 - y * 0.0375; o.body.push(bar(0.12, STEEL, [-k, y, k], [k, y + 3, k]), bar(0.12, STEEL, [k, y, -k], [-k, y + 3, -k]), box(k * 2, 0.2, k * 2, STEEL, 0, y, 0)); } o.body.push(box(8, 4.4, 0.6, '#22282c', 0, 23.4, 0)); for (let i = 0; i < 8; i++) o.glass.push(box(1.5, 1.5, 0.5, GLASS, (i % 4 - 1.5) * 1.9, 23.9 + (i >> 2) * 1.9, 0.5)); },
  camera(o, n) {
    const y = n === 2 ? 4 : 7, k = '#22292e';
    for (const x of [-1.8, 1.8]) for (const z of [-1.8, 1.8]) o.body.push(box(0.3, y, 0.3, STEEL, x, 0, z));
    o.body.push(box(4.4, 0.4, 4.4, TIMBER, 0, y, 0), box(4.4, 0.2, 0.2, RED, 0, y + 1.5, -2.1), box(0.2, 0.2, 4.4, RED, -2.1, y + 1.5, 0), box(0.2, 0.2, 4.4, RED, 2.1, y + 1.5, 0));
    figure(o, -0.8, y + 0.4, -0.9, BLUE, 0.8);
    if (n === 1) return void o.body.push(tube(0.15, 0.7, 2, k, 0.4, y + 0.4, 0.4, 5), box(1.1, 1.1, 2.4, k, 0.4, y + 2.4, 0.6), tube(0.5, 0.5, 0.3, '#59656e', 0.4, y + 2.8, 2));
    o.body.push(box(0.8, 4, 0.8, k, 0.4, y + 0.4, 0), bar(0.28, '#f3b51b', [0.4, y + 3.4, -4], [0.4, y + 9, 11]), box(1.6, 1.6, 1.6, k, 0.4, y + 2.4, -4.4), box(1.1, 1.1, 2.2, k, 0.4, y + 7.6, 11.4));
  },
  booth(o) { for (const x of [-3, 3]) for (const z of [-2.4, 2.4]) o.body.push(box(0.5, 6, 0.5, STEEL, x, 0, z)); o.body.push(box(8, 0.6, 6.6, DARK, 0, 6, 0), box(7.6, 1.6, 6, BLUE, 0, 6.6, 0), box(7.6, 0.5, 6, STEEL, 0, 10.4, 0), box(8.6, 0.6, 7, SNOW, 0, 10.9, 0), part(new T.BoxGeometry(2, 0.3, 9).rotateX(0.72), STEEL, 5.4, 3.2, -1), cone(1.6, 1, STEEL, -2.6, 11.6, -1.4)); o.glass.push(box(7.2, 2.2, 5.6, GLASS, 0, 8.2, 0)); },
  truck(o, n) {
    const row = n === 2 ? 5 : 3;
    for (let i = 0; i < row; i++) { const x = (i % 3 - 1) * 8.6, z = i > 2 ? 7 : -3, c = JOLLY[i]; o.body.push(box(6.6, 3.8, 3.4, c, x, 0.9, z), box(1.6, 2.6, 3.2, '#e6ebee', x + 4, 0.9, z), box(6.8, 0.3, 3.6, SNOW, x, 4.7, z), part(new T.BoxGeometry(4.6, 0.2, 2.2).rotateX(0.3), SNOW, x - 0.4, 4.4, z + 2.7)); for (const a of [-2, 2.8]) o.body.push(part(new T.CylinderGeometry(0.8, 0.8, 3.6, 10).rotateX(SIDE), '#15191c', x + a, 0.8, z)); o.glass.push(box(4.2, 1.5, 0.2, GLASS, x - 0.4, 2.3, z + 1.8)); }
    for (const x of [-9, -3, 3, 9]) o.body.push(tube(0.9, 0.9, 0.2, SNOW, x, 1.8, 2.8), tube(0.15, 0.15, 1.8, DARK, x, 0, 2.8, 5));
    bulbs(o, [-12, 6, 0.5], [12, 6, 0.5], 18, 1); for (const x of [-12, 12]) o.body.push(box(0.3, 6.2, 0.3, DARK, x, 0, 0.5));
  },
  tents(o) { [[-8, -2, '#f2f4f5'], [0, -4, RED], [8, -2, '#f2f4f5'], [-4, 6, BLUE], [5, 6, '#f3b51b']].forEach(([x, z, c]) => { tent(o, x, z, 6.6, 6.6, c, 3.4); o.body.push(box(4, 1.2, 1, DARK, x, 0, z)); }); for (const x of [-12, 12]) o.body.push(tube(0.13, 0.13, 8, STEEL, x, 0, 3, 5), box(0.12, 4.6, 1.6, x < 0 ? RED : BLUE, x, 3.2, 3.9)); },
  merch(o, n) { const w = n === 2 ? 15 : 10; o.body.push(box(w, 1.4, 1, TIMBER, 0, 0, 3), box(w, 4.4, 0.4, '#123f36', 0, 0, -2.4), part(new T.BoxGeometry(w + 1, 0.3, 7).rotateX(0.12), RED, 0, 4.8, 0.4), box(w * 0.7, 1.3, 0.3, SNOW, 0, 5.4, 3.7)); for (const x of [-w / 2, w / 2]) o.body.push(box(0.3, 4.6, 0.3, DARK, x, 0, 3.4)); for (let i = 0; i < w - 2; i++) { o.body.push(box(0.9, 1.1, 0.2, JOLLY[i % 6], i - w / 2 + 1.5, 2.6, -2), part(new T.SphereGeometry(0.4, 6, 4), JOLLY[(i + 3) % 6], i - w / 2 + 1.5, 1.7, 3)); } if (n === 2) tent(o, 0, -8, 9, 7, BLUE, 3.6); },
  medals(o) { o.body.push(box(18, 1.4, 9, '#22282c', 0, 0, 0), box(18, 8, 0.6, '#123f36', 0, 1.4, -4), box(12, 2.2, 0.3, '#ffffff', 0, 6.2, -3.6), box(4, 2.6, 3, GOLD, 0, 1.4, -0.6), box(4, 1.8, 3, '#c4cbd1', -4.2, 1.4, -0.6), box(4, 1.2, 3, '#a8703c', 4.2, 1.4, -0.6)); for (const [x, y, c] of [[0, 4, RED], [-4.2, 3.2, BLUE], [4.2, 2.6, '#1e9e6a']]) figure(o, x, y, -0.6, c, 0.8); for (const x of [-9, 9]) o.body.push(box(0.6, 10, 0.6, STEEL, x, 0, 3)); o.body.push(box(18.6, 0.6, 0.6, STEEL, 0, 10, 3)); for (const x of [-6, -2, 2, 6]) o.glass.push(box(1.4, 0.8, 0.8, GLASS, x, 9.2, 3)); },
  camp(o) { for (let i = 0; i < 6; i++) tent(o, (i % 3 - 1) * 8, i > 2 ? 5 : -4, 6.4, 6.4, [BLUE, RED, '#f3b51b', '#1e9e6a', '#6b3fa0', '#f2f4f5'][i], 2.8); for (let i = 0; i < 6; i++) o.body.push(tube(0.12, 0.12, 8, STEEL, (i - 2.5) * 4, 0, 11, 5), box(0.12, 1.6, 2.4, JOLLY[i], (i - 2.5) * 4, 6.2, 12.2)); },
  wax(o) { wing(o, 10, 7, 1, 0, -1, 0, '#c8973f'); o.body.push(box(8, 0.3, 1.2, TIMBER, 0, 1.6, 5.4)); for (let i = 0; i < 9; i++) o.body.push(box(0.35, 4, 0.2, JOLLY[i % 6], (i - 4), 0.4, 4)); for (const x of [-3, 3]) o.body.push(box(0.3, 1.6, 0.8, DARK, x, 0, 5.4)); },
  media(o) { wing(o, 24, 13, 2, 0, 0, 0, '#59656e'); for (const [x, r] of [[-8, 2.6], [-1, 2], [6, 3]]) o.body.push(tube(0.3, 0.3, 3, STEEL, x, 11, 0, 6), part(new T.SphereGeometry(r, 12, 5, 0, 6.283, 0, 0.9).rotateX(-0.9), '#f2f4f5', x, 13, 0.5)); o.body.push(box(5, 3, 8, '#f2f4f5', 15, 0.8, 6), box(5.4, 0.8, 8.4, BLUE, 15, 1.4, 6)); o.glass.push(box(10, 2, 0.4, GLASS, 0, 7, 6.8)); },
  workshop(o, n) {
    const w = [10, 18, 24][n - 1], h = [5, 7, 8][n - 1], doors = n;
    o.body.push(box(w, h, 13, style().wall || '#c8973f', 0, 0, 0), ...roof(w, 13, h));
    for (let i = 0; i < doors; i++) o.body.push(box(w / doors - 2, h - 1.6, 0.3, '#59656e', (i - (doors - 1) / 2) * w / doors, 0, 6.6));
    // A spare bullwheel and a stack of chairs out front say what goes on inside.
    o.body.push(part(new T.TorusGeometry(2.6, 0.4, 6, 18).rotateY(0.3), RED, w / 2 + 3, 2.8, 5), box(0.3, 5, 0.3, RED, w / 2 + 3, 0.4, 5), box(4.6, 0.3, 0.3, RED, w / 2 + 3, 2.6, 5));
    for (let i = 0; i < 2 + n; i++) o.body.push(box(4, 0.3, 1.4, '#2c3a44', -w / 2 - 3.4, 0.2 + i * 0.7, 4), box(4, 0.5, 0.2, STEEL, -w / 2 - 3.4, 0.4 + i * 0.7, 3.4));
    if (n === 3) chimney(o, 8, -3, 14);
  },
  // ---------------------------------------------------------- landmarks
  // Every landmark starts as foundations, then a steel frame, then the finished thing. `going` shows the stage before it is done.
  ...Object.fromEntries(Object.entries({ museum: [30, 18, 11], observatory: [18, 18, 14], skybridge: [16, 14, 20], garden: [52, 32, 18], grand: [70, 30, 34], station: [64, 34, 17] }).map(([type, [w, d, h]]) => [type, (o, n, going) => {
    if (n === 3 && !going) return FINISHED[type](o, { wing, roof, gable, chimney, terrace, firePit, style });
    const high = n === 1 ? 0 : n === 2 && going ? h * 0.5 : h, base = n === 1 && going ? 0.6 : 1.8;
    o.body.push(box(w, base, d, '#9aa3a8', 0, 0, 0), box(w * 0.5, 0.8, d * 0.4, '#6d5a48', w * 0.2, base, d * 0.2));
    for (let i = 0; i < 7; i++) o.body.push(box(3, 1, 1.2, ['#c8973f', '#8f989d', TIMBER][i % 3], w / 2 + 4, (i % 2) * 1, -d / 2 + i * 2.6));
    const nx = Math.ceil(w / 9), nz = Math.ceil(d / 9), at = (i, k, s) => (i / k - 0.5) * s * 0.94;
    if (high) { for (let i = 0; i <= nx; i++) for (let k = 0; k <= nz; k++) o.body.push(box(0.6, high, 0.6, '#a8432d', at(i, nx, w), base, at(k, nz, d))); for (let y = 4.4; y <= high; y += 4.4) { for (let k = 0; k <= nz; k++) o.body.push(box(w * 0.94, 0.5, 0.5, '#a8432d', 0, base + y, at(k, nz, d))); for (let i = 0; i <= nx; i++) o.body.push(box(0.5, 0.5, d * 0.94, '#a8432d', at(i, nx, w), base + y, 0)); if (n === 3 && y < high * 0.7) o.body.push(box(w * 0.94, 3.6, d * 0.9, '#c9d2d6', 0, base + y - 4, 0)); } }
    else for (let i = 0; i <= nx; i++) for (const s of [-1, 1]) o.body.push(box(0.2, 2, 0.2, STEEL, at(i, nx, w), base, s * d * 0.47));
  }]))
});

/** @private What each landmark looks like once it's finished. */
const FINISHED = {
  museum(o, { wing, gable, style }) {
    wing(o, 30, 15, 2, 0, -2, 0, STONE); gable(o, 15, 2, 6); wing(o, 12, 12, 3, -13, 2, SIDE, STONE);
    // Crossed skis as tall as the building.
    for (const s of [-1, 1]) o.body.push(part(new T.BoxGeometry(1.5, 22, 0.5).rotateZ(s * 0.42), s < 0 ? RED : '#f3b51b', 3, 11, 9 + s * 0.4));
    o.body.push(box(16, 0.5, 6, style().trim, 3, 0.4, 10)); for (const x of [-3, 9]) o.body.push(tube(0.5, 0.5, 6, STONE, x, 0.6, 7.4));
    // The first chair, on a plinth.
    o.body.push(box(5, 1.4, 4, STONE, 14, 0, 11), box(3, 0.3, 1.6, TIMBER, 14, 3, 11), box(3, 1.6, 0.3, TIMBER, 14, 3.2, 10.2), bar(0.15, STEEL, [14, 1.4, 11], [14, 8, 11]));
  },
  observatory(o, { wing, terrace }) {
    wing(o, 20, 12, 1, 0, 2, 0, STONE); o.body.push(tube(8, 8.4, 9, '#e6ebee', 0, 0, -3, 24), tube(8.6, 8.6, 0.8, STEEL, 0, 9, -3, 24), part(new T.SphereGeometry(8, 24, 10, 0.24, 5.8, 0, SIDE), '#f2f4f5', 0, 9.8, -3), part(new T.CylinderGeometry(1.2, 1.6, 14, 12).rotateX(0.75), '#22282c', 0, 14.5, 0));
    o.glass.push(box(16, 1.6, 0.4, GLASS, 0, 6, 6)); o.body.push(tube(3, 3, 6, '#e6ebee', 13, 0, -4, 16)); o.glass.push(dome(3, 13, 6, -4)); terrace(o, 3, 0, 12);
  },
  skybridge(o, { wing }) {
    wing(o, 14, 11, 2, 0, -12, 0, '#3c444a');
    // A glass horseshoe held out over the drop.
    const y = 12, R = 13;
    for (const s of [-1, 1]) o.body.push(bar(0.9, STEEL, [s * 5, 0, -6], [s * 9, y - 0.6, 6]), bar(0.35, STEEL, [s * 6, 24, -8], [s * 11, y, 9]), box(1.2, 24, 1.2, STEEL, s * 6, 0, -8));
    for (let i = 0; i < 16; i++) { const a = Math.PI * (i + 0.5) / 16, x = Math.cos(a) * R, z = Math.sin(a) * R * 1.3 + 1; o.body.push(box(3.6, 0.4, 3.4, i % 2 ? '#c9d2d6' : '#dfe7ea', x, y, z, -a * 0.9 + SIDE)); o.glass.push(box(0.3, 2.2, 3.6, GLASS, x * 1.12, y + 0.4, 1 + (z - 1) * 1.1, -a), box(0.3, 2.2, 3, GLASS, x * 0.88, y + 0.4, 1 + (z - 1) * 0.9, -a)); }
    for (const s of [-1, 1]) o.body.push(box(3.4, 0.4, 10, '#c9d2d6', s * R, y, -3));
    o.body.push(box(R * 2 + 3, 0.4, 4, '#c9d2d6', 0, y, -8)); for (let i = 0; i < 7; i++) { const a = Math.PI * (i + 0.6) / 7.2; figure(o, Math.cos(a) * R, y + 0.4, Math.sin(a) * R * 1.3 + 1, JOLLY[i % 6], 0.7); }
  },
  garden(o, { wing }) {
    o.body.push(box(60, 1.4, 34, STONE, 0, 0, 0)); o.glass.push(dome(17, 0, 1.4, 0, 24), dome(11, -22, 1.4, 0), dome(11, 22, 1.4, 0));
    for (const [x, r, k] of [[0, 17, 12], [-22, 11, 9], [22, 11, 9]]) { for (let i = 0; i < k; i++) { const a = i / k * Math.PI * 2; for (let q = 0; q < 5; q++) { const f = (t) => [x + Math.cos(a) * Math.cos(t) * r * 1.01, 1.4 + Math.sin(t) * r * 1.01, Math.sin(a) * Math.cos(t) * r * 1.01]; o.body.push(bar(0.22, '#e6ebee', f(q / 5 * SIDE), f((q + 1) / 5 * SIDE))); } } o.body.push(part(new T.TorusGeometry(r * 0.72, 0.25, 5, 28).rotateX(SIDE), '#e6ebee', x, 1.4 + r * 0.69, 0)); }
    wing(o, 14, 8, 1, 0, 18, 0, PLASTER); for (const x of [-12, -8, 8, 12]) o.body.push(tube(1.4, 1, 1.4, '#a8703c', x, 1.4, 17.5), cone(1.5, 4.6, '#2f8a57', x, 2.6, 17.5));
  },
  grand(o, { wing, gable, chimney, terrace, firePit, style }) {
    wing(o, 60, 18, 7, 0, -6, 0, PLASTER); for (const s of [-1, 1]) { wing(o, 36, 17, 6, s * 27, 6, SIDE, PLASTER); wing(o, 14, 14, 10, s * 27, -6, 0, STONE); chimney(o, s * 14, -6, 33); }
    wing(o, 18, 18, 11, 0, -4, 0, STONE); gable(o, 18, 8, 6); o.body.push(cone(4, 14, style().roof === SNOW ? '#2f5b46' : style().roof, 0, 42, -4, 6));
    o.body.push(box(18, 0.8, 12, style().trim, 0, 5.6, 10), ...[-8, -3, 3, 8].map((x) => tube(0.6, 0.6, 5.6, STONE, x, 0, 15)), box(20, 0.5, 12, STONE, 0, 0.2, 28), box(17, 0.3, 9, '#3fb6c6', 0, 0.7, 28)); terrace(o, 5, -13, 22, 4.4); firePit(o, 14, 22);
  },
  station(o, { wing, style }) {
    // A long glass train hall behind a stone front, and a red train waiting inside.
    wing(o, 44, 11, 2, 0, 15, 0, STONE); wing(o, 10, 10, 6, -15, 15, 0, STONE);
    o.glass.push(part(new T.CylinderGeometry(1.5, 1.5, 0.3, 18).rotateX(SIDE), GLASS, -15, 18.5, 20.3));
    o.body.push(box(76, 1.2, 9, '#8f989d', 0, 0, 3), box(84, 0.3, 1, '#59656e', 0, 0.9, -7), box(84, 0.3, 1, '#59656e', 0, 0.9, -4), box(76, 1.2, 6, '#8f989d', 0, 0, -13));
    for (let i = 0; i <= 8; i++) for (let k = 0; k < 9; k++) { const x = -34 + i * 8.5, a = k / 9 * Math.PI, b = (k + 1) / 9 * Math.PI, f = (t) => [x, 2 + Math.sin(t) * 13, -4 - Math.cos(t) * 13]; o.body.push(bar(0.3, '#1d5a4c', f(a), f(b))); }
    for (const [y, z] of [[15.2, -4], [12.6, -11], [12.6, 3], [8, -15.6], [8, 7.6]]) o.body.push(box(70, 0.4, 0.4, '#1d5a4c', 0, y, z));
    o.body.push(box(70, 0.3, 9, SNOW, 0, 15.5, -4));
    for (let i = 0; i < 4; i++) { const x = -26 + i * 17; o.body.push(box(16, 4.4, 3.6, RED, x, 1.4, -5.5), box(15.6, 0.4, 3.4, SNOW, x, 5.8, -5.5)); o.glass.push(box(14, 1.4, 3.7, GLASS, x, 3.4, -5.5)); }
  }
};
