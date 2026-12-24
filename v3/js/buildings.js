// Building shapes: every type at each of its levels, in three styles. Fronts face +z.
import * as T from '../vendor/three.js';
import { BUILDINGS } from './data.js';
import { FINE } from './detail.js';
import { rng } from './terrain.js';
import { moreShells } from './shells.js';
import { fineWing, fineTerrace, fineDoor } from './finehouse.js';
import { chimney as stack, firepit, waffle } from './housekit.js';
import { Kit } from './kit.js';
import { gear, geared } from './gearkit.js';
import { SNOW, TIMBER, DARK, STONE, PLASTER, STEEL, GLASS, solid, windows, part, box, prism } from './models.js';

// `wall` replaces a building's usual colour. `pitch` is the roof's rise for its span; without one the roof is flat.
export const STYLES = {
  park: { name: 'Park lodge', note: 'Stone, logs and big gables', swatch: '#7a4f33', pitch: 0.42, trim: DARK, roof: SNOW, tile: '#56633f', over: 3 },
  tyrol: { name: 'Tyrolean', note: 'White walls, balconies, flower boxes', swatch: '#f1ebdd', wall: '#f1ebdd', pitch: 0.3, trim: '#4a2f1f', roof: SNOW, tile: '#8a5236', over: 5 },
  modern: { name: 'Modern alpine', note: 'Dark timber and walls of glass', swatch: '#3c444a', wall: '#3c444a', trim: '#22282c', roof: SNOW, over: 2.4 }
};
let look = STYLES.park;            // the style being built

/** @private The roof over a w by d block whose walls end at y. */
function roof(w, d, y) {
  const k = look, o = k.over;
  if (!k.pitch) return [box(w + o, 0.8, d + o, k.trim, 0, y - 0.1, 0), box(w + o - 0.8, 0.5, d + o - 0.8, SNOW, 0, y + 0.7, 0)];
  const rise = d * k.pitch, deck = k.trim === DARK || k.roof === SNOW ? k.trim : k.roof;
  return [prism(w, rise, d, k.trim, 0, y, 0), prism(w + o, rise * 1.16, d + o + 0.6, deck, 0, y - 0.75, 0), prism(w + o - 0.6, rise * 1.16, d + o, k.roof, 0, y + 0.15, 0)];
}
/** @private A wing: stone base, walls, roof and rows of windows, dressed in the current style. */
function wing(o, w, d, floors, x = 0, z = 0, ry = 0, wall = TIMBER) {
  if (o.K) return fineWing(o, look, w, d, floors, x, z, ry, wall);
  const k = look, h = floors * 3.3 + 1.2, body = [box(w + 0.8, 1.6, d + 0.8, STONE, 0, -0.6, 0), box(w, h, d, k.wall || wall, 0, 0.6, 0), ...roof(w, d, h + 0.6)], glass = [];
  for (let f = 0; f < floors; f++) {
    const y = 1.7 + f * 3.3, n = Math.max(2, Math.floor(w / 4)), m = Math.max(1, Math.floor(d / 5));
    if (!k.pitch) {
      // Bands of glass, broken by thin posts.
      glass.push(box(w * 0.88, 2.2, d + 0.3, GLASS, 0, y - 0.1, 0), box(w + 0.3, 2.2, d * 0.7, GLASS, 0, y - 0.1, 0));
      for (let i = 1; i < n; i++) body.push(box(0.2, 2.2, d + 0.5, k.trim, i / n * w * 0.88 - w * 0.44, y - 0.1, 0));
      continue;
    }
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
      const wx = (i + 0.5) / n * w - w / 2, wz = s * (d / 2 + 0.05);
      glass.push(box(1.7, 1.7, 0.2, GLASS, wx, y, wz));
      if (k === STYLES.tyrol) body.push(box(0.55, 1.8, 0.24, '#2f6b4a', wx - 1.2, y, wz), box(0.55, 1.8, 0.24, '#2f6b4a', wx + 1.2, y, wz));
    }
    for (let i = 0; i < m; i++) for (const s of [-1, 1]) glass.push(box(0.2, 1.7, 1.7, GLASS, s * (w / 2 + 0.05), y, (i + 0.5) / m * d - d / 2));
    if (f) for (const s of [-1, 1]) {
      body.push(box(w * 0.92, 0.25, 1.5, k.trim, 0, f * 3.3 + 0.7, s * (d / 2 + 0.7)));
      if (k === STYLES.tyrol) body.push(box(w * 0.9, 0.5, 0.3, '#c23a4b', 0, f * 3.3 + 0.95, s * (d / 2 + 1.4)));   // window boxes
    }
    if (k === STYLES.tyrol) body.push(box(w + 0.2, 0.35, d + 0.2, k.trim, 0, f * 3.3 + 0.6 + 3.3, 0));
  }
  if (k === STYLES.tyrol) for (const a of [-1, 1]) for (const b of [-1, 1]) body.push(box(0.6, h, 0.6, k.trim, a * w / 2, 0.6, b * d / 2));
  if (!k.pitch) body.push(box(w * 0.22, h - 0.2, d + 0.8, '#9a6238', -w * 0.3, 0.6, 0));   // a cedar panel
  for (const g of body) o.body.push(g.rotateY(ry).translate(x, 0, z));
  for (const g of glass) o.glass.push(g.rotateY(ry).translate(x, 0, z));
}
/** @private A glazed gable on the front of a wing that faces +z. */
function gable(o, span, floors, z) {
  if (o.K) return;                   // the detailed wing glazes its own
  if (look.pitch) o.glass.push(prism(0.3, span * look.pitch * 0.72, span * 0.6, GLASS, 0, floors * 3.3 + 1.6, z + 0.4, Math.PI / 2));
}
/** @private */
const chimney = (o, x, z, h) => (o.K ? stack(o.K, x / FINE, z / FINE, 1.3, h / FINE, rng(7)) : o.body.push(box(2.4, h, 2.4, STONE, x, 0, z)));
/** @private A row of parasols on a deck. */
function terrace(o, n, x, z, gap = 5) {
  if (o.K) return fineTerrace(o, n, x, z, gap);
  o.body.push(box(n * gap, 0.5, 8, look.trim, x, 0.5, z));
  for (let i = 0; i < n; i++) { const ux = x + (i - (n - 1) / 2) * gap; o.body.push(part(new T.ConeGeometry(2.1, 1.1, 8), i % 2 ? '#d8472b' : SNOW, ux, 4, z + 0.5), box(0.15, 3, 0.15, DARK, ux, 0.8, z + 0.5), box(1.6, 0.8, 1.6, TIMBER, ux, 1, z + 0.5)); }
}
/** @private */
const firePit = (o, x, z) => (o.K ? firepit(o.K, x / FINE, z / FINE, 0) : o.body.push(box(3.4, 0.9, 3.4, STONE, x, 0, z, 0.5), part(new T.ConeGeometry(1, 2, 6), '#ff9a3d', x, 1.9, z)));
/** @private A bar on posts for skis to lean against. */
function rail(o, x, z, long) { o.body.push(box(long, 0.35, 0.35, TIMBER, x, 2, z)); for (const s of [-0.48, 0, 0.48]) o.body.push(box(0.35, 2.2, 0.35, TIMBER, x + long * s, 0, z)); }

/** @private A tower crane, so a building site shows from across the valley. */
function crane(o, r) {
  const x = -r * 0.75, z = -r * 0.5, h = 34 + r * 0.3, c = '#f3b51b';
  o.body.push(box(1.6, h, 1.6, c, x, 0, z), box(r * 1.7, 1.2, 1.2, c, x + r * 0.55, h, z), box(3.4, 3, 2.6, '#59656e', x - r * 0.24, h - 1.6, z), box(2, 2.6, 2, GLASS, x, h - 3, z + 1.6), box(0.2, h * 0.45, 0.2, '#22292e', x + r * 1.1, h * 0.55, z), box(3, 1.4, 3, '#8f989d', x + r * 1.1, h * 0.5, z));
}
const SIDE = Math.PI / 2, RED = '#a83c2b';
// Each shell gets the shape so far and the building's level.
const SHELLS = {
  lodge(o, n) {
    if (n === 1) { wing(o, 18, 12, 1); chimney(o, -5, -1, 12.5); return terrace(o, 2, 0, -9); }
    if (n === 2) { wing(o, 34, 16, 2); wing(o, 14, 15, 2, 0, 5, SIDE); gable(o, 15, 2, 12); chimney(o, -11, -2, 17); return terrace(o, 6, 0, -12.5, 4.8); }
    wing(o, 42, 17, 3); wing(o, 18, 18, 3, 0, 5, SIDE); gable(o, 18, 3, 14); wing(o, 15, 12, 2, -16, 6, SIDE); wing(o, 15, 12, 2, 16, 6, SIDE);
    chimney(o, -10, -3, 22.5); chimney(o, 10, -3, 22.5); terrace(o, 8, 0, -13.5, 4.8);
  },
  school(o, n) {
    if (n === 1) wing(o, 11, 8, 1, 0, 0, 0, RED);
    else if (n === 2) { wing(o, 20, 11, 1, 0, 0, 0, RED); wing(o, 8, 9, 1, 11, 3, SIDE, RED); }
    else { wing(o, 24, 12, 2, 0, 0, 0, RED); wing(o, 12, 11, 2, 9, 4, SIDE, RED); wing(o, 5, 5, 4, -9, 3, 0, PLASTER); }
    for (let i = 0; i < 2 + n; i++) o.body.push(box(0.2, 4, 0.2, STEEL, -8 + i * 2.6, 0, 9 + n), box(1.6, 1, 0.1, JOLLY[i], -7.1 + i * 2.6, 2.9, 9 + n));
  },
  shop(o, n) {
    if (n === 1) wing(o, 10, 8, 1, 0, 0, 0, '#2f6f8f');
    else if (n === 2) wing(o, 17, 10, 1, 0, 0, 0, '#2f6f8f');
    else { wing(o, 21, 12, 2, 0, 0, 0, '#2f6f8f'); o.glass.push(box(15, 4.4, 0.5, GLASS, 0, 0.9, 6.2)); }
    for (let i = 0, k = 2 + n * 3; i < k; i++) o.body.push(box(0.35, 3.4, 0.25, JOLLY[i % JOLLY.length], (i - (k - 1) / 2) * 1.5, 0.2, 5 + n));   // skis on show
  },
  cafe(o, n) {
    if (n === 1) { o.body.push(box(5, 3.2, 3.6, look.wall || '#2f6b4a', 0, 0.5, 0), box(6, 0.4, 5, look.trim, 0, 3.7, 0.4), box(5.4, 0.3, 4.4, SNOW, 0, 4.1, 0.4), box(5.2, 0.3, 1, TIMBER, 0, 1.8, 2.2)); o.glass.push(box(4, 1.3, 0.2, GLASS, 0, 2.2, 1.85)); return terrace(o, 2, 0, 6, 4); }
    if (n === 2) { wing(o, 11, 8, 1, 0, -2, 0, '#2f6b4a'); return terrace(o, 3, 0, 6, 4); }
    wing(o, 15, 9, 2, 0, -3, 0, '#2f6b4a'); terrace(o, 4, 0, 6, 4);
  },
  restaurant(o, n) {
    if (n === 1) { wing(o, 14, 10, 1, 0, 0, 0, PLASTER); chimney(o, 4, 0, 9); return terrace(o, 2, 0, 8.5); }
    if (n === 2) { wing(o, 22, 13, 2, 0, 0, 0, PLASTER); chimney(o, 7, 0, 15.5); return terrace(o, 4, 0, 10); }
    wing(o, 28, 13, 2, 0, -2, 0, PLASTER); wing(o, 13, 13, 3, -7, 0, SIDE, PLASTER); chimney(o, 9, -2, 14);
    o.glass.push(box(11, 4.6, 6, GLASS, 8, 0.6, 6)); o.body.push(box(11.8, 0.4, 6.8, look.trim, 8, 5.2, 6), box(11, 0.3, 6, SNOW, 8, 5.6, 6)); terrace(o, 5, 0, 12.5);
  },
  bar(o, n) {
    if (n === 1) wing(o, 11, 8, 1, 0, -2); else if (n === 2) { wing(o, 18, 11, 1, 0, -2); chimney(o, -6, -2, 12); }
    else { wing(o, 22, 12, 2, 0, -3); chimney(o, -8, -3, 15.5); o.body.push(box(8, 1, 5, DARK, 9, 0.4, 9), box(9, 0.5, 6, look.trim, 9, 6, 9), box(8.4, 0.3, 5.4, SNOW, 9, 6.5, 9), box(1.4, 3, 1.4, '#15191c', 5.8, 1.4, 9), box(1.4, 3, 1.4, '#15191c', 12.2, 1.4, 9)); for (const x of [5, 13]) o.body.push(box(0.4, 6, 0.4, STEEL, x, 0, 11.5)); }
    terrace(o, n + 1, n === 3 ? -5 : 0, n === 3 ? 9 : 7.5, 4); firePit(o, n === 3 ? -14 : -6 - n * 2.5, 8);
  },
  inn(o, n) {
    if (n === 1) { wing(o, 18, 11, 2, 0, 0, 0, '#5d7183'); return chimney(o, 6, 0, 15); }
    if (n === 2) { wing(o, 29, 13, 3, 0, 0, 0, '#5d7183'); wing(o, 12, 11, 2, 0, 5, SIDE, '#5d7183'); return chimney(o, 10, 0, 18); }
    wing(o, 36, 13, 3, 0, -5, 0, '#5d7183'); wing(o, 22, 12, 3, -13, 4, SIDE, '#5d7183'); wing(o, 22, 12, 3, 13, 4, SIDE, '#5d7183'); chimney(o, 0, -5, 19); firePit(o, 0, 8);
  },
  hotel(o, n) {
    if (n === 1) wing(o, 36, 15, 3, 0, 0, 0, PLASTER);
    else { const f = n === 3 ? 7 : 5; wing(o, 46 + (n - 2) * 6, 17, f, 0, 0, 0, PLASTER); wing(o, 34, 16, f - 1, -19 - (n - 2) * 2, 13, SIDE); wing(o, 34, 16, f - 1, 19 + (n - 2) * 2, 13, SIDE); }
    if (n === 3) { wing(o, 13, 13, 10, 0, -1, 0, PLASTER); o.body.push(box(13, 0.5, 8, STONE, 0, 0.2, 25), box(11, 0.3, 6, '#3fb6c6', 0, 0.6, 25)); }
    o.body.push(box(12, 0.6, 9, look.trim, 0, 4.6, 12), box(0.7, 4.6, 0.7, STONE, -5, 0, 15.5), box(0.7, 4.6, 0.7, STONE, 5, 0, 15.5)); chimney(o, 10, -2, [20, 28, 36][n - 1]);
  },
  peak(o, n) {
    if (n === 1) { wing(o, 16, 11, 1, 0, 0, 0, STONE); return terrace(o, 3, 0, 10); }
    wing(o, 30 + (n - 2) * 6, 15, n - 1, 0, 0, 0, STONE); wing(o, 16, 14, n, 0, 4, SIDE); gable(o, 14, n, 12);
    o.body.push(box(36, 0.5, 12, look.trim, 0, 0.5, 13)); o.glass.push(box(12, 4, 0.3, GLASS, 0, 2, 12.2));
    if (n === 3) { o.glass.push(part(new T.CylinderGeometry(6, 6, 6, 14), GLASS, -14, 4, 8)); o.body.push(part(new T.CylinderGeometry(6.8, 6.8, 0.8, 14), look.trim, -14, 7.4, 8), part(new T.CylinderGeometry(6.4, 6.4, 0.5, 14), SNOW, -14, 8, 8)); }
  },
  shed(o, n) {
    // A steel barn with a roll-up door for each snowcat.
    const doors = BAYS[n - 1], each = n === 3 ? 6 : 8.4, w = doors * each + 1, h = n === 3 ? 8.4 : 7;
    o.body.push(box(w, h, 14, look.wall || '#1d5a4c', 0, 0, 0), ...roof(w, 14, h));
    for (let i = 0; i < doors; i++) o.body.push(box(each - 1.6, 5, 0.3, '#c9d2d6', (i - (doors - 1) / 2) * each, 0, 7.1));
    o.glass.push(box(w * 0.8, 0.8, 0.3, GLASS, 0, 5.6, 7.15));
  },
  patrol(o, n) {
    const w = 5 + n * 3, d = 5 + n * 1.5, y = (n === 3 ? 2 : 1) * 3.3 + 5.1, z = d / 2 + 1.4;
    wing(o, w, d, n === 3 ? 2 : 1, 0, 0, 0, '#b3261a');
    if (n === 3) wing(o, 5, 5, 4, -5, -1, 0, '#b3261a');
    // The cross stays red in every style, so help is easy to find.
    o.body.push(box(3.4, 3.4, 0.2, '#c8281b', 0, y, z), box(2.4, 0.8, 0.3, '#ffffff', 0, y + 1.3, z + 0.1), box(0.8, 2.4, 0.3, '#ffffff', 0, y + 0.5, z + 0.1), box(0.3, 9, 0.3, STEEL, w / 2 + 2, 0, 3), box(0.15, 1.8, 3, '#c8281b', w / 2 + 2, 7, 4.5));
  },
  // Rows step up and back from the rail that faces the run. The largest has a roof.
  stands(o, n) {
    const { rows, wide } = BUILDINGS.stands, r = rows[n - 1], w = wide[n - 1], front = r * 0.9;
    for (let i = 0; i < r; i++) o.body.push(box(w, 1 + i * 1.1, 1.8, i % 2 ? '#8f989d' : '#aeb7bb', 0, 0, front - i * 1.8));
    o.body.push(box(w + 1, 1.4, 0.3, '#d93f12', 0, 0, front + 1.1));
    if (n === 3) { for (const x of [-w / 2, 0, w / 2]) o.body.push(box(0.6, 20, 0.6, STEEL, x, 0, -front - 0.6)); o.body.push(part(new T.BoxGeometry(w + 2, 0.6, r * 1.5).rotateX(-0.12), look.trim, 0, 20, -front * 0.25)); }
  },
  chalet(o) { wing(o, 13, 10, 2); chimney(o, 4, -2, 11); o.body.push(box(11, 0.4, 3, look.trim, 0, 0.5, 6.4)); },
  waffle(o) {
    if (o.K) return o.K.take(waffle('#d93f12'), 0, 0, 0);
    o.body.push(box(8.6, 5, 6, '#8a4b35', 0, 0, 0), ...roof(8.6, 6, 5), part(new T.CylinderGeometry(1.6, 1.6, 0.5, 20).rotateX(Math.PI / 2), '#d99a3d', 0, 7.7, 4.4)); o.glass.push(box(6, 2, 0.2, GLASS, 0, 2.2, 3.05));
  },
  shuttle(o) {
    o.body.push(box(11, 0.4, 4.6, '#8f989d', 0, 0, 0), box(10, 3.6, 0.3, TIMBER, 0, 0.4, -1.8), box(8.6, 0.4, 1.2, look.trim, 0, 1.2, -1), ...roof(10, 5, 4.6), box(1.8, 1.8, 0.2, '#1467c8', 6.8, 5, 1.6), box(0.25, 5, 0.25, STEEL, 6.8, 0, 1.6));
    for (const x of [-4.6, 4.6]) for (const z of [-1.8, 1.8]) o.body.push(box(0.4, 4.4, 0.4, look.trim, x, 0.3, z));
  },
  pond(o, n) {
    const r = 17 + n * 4;
    o.body.push(part(new T.CylinderGeometry(r + 3, r + 7, 2.4, 28), SNOW, 0, 0.4, 0), part(new T.CylinderGeometry(r, r, 0.3, 28), '#2f6f96', 0, 1.7, 0), box(9, 5, 7, look.wall || TIMBER, r + 4, 0, 0), box(10, 0.8, 8, SNOW, r + 4, 5, 0));
    for (let i = 0; i < n + 1; i++) o.body.push(part(new T.CylinderGeometry(0.4, 0.4, 3, 8), '#1467c8', r - 2, 2.6, i * 2.6 - 3));
  },
  rack(o, n) {
    for (const z of [-3, 0, 3]) rail(o, 0, z, 15);
    if (n === 2) { o.body.push(...roof(16, 9, 4.6)); for (const x of [-7.6, 7.6]) for (const z of [-4.2, 4.2]) o.body.push(box(0.4, 4.6, 0.4, look.trim, x, 0, z)); }
  },
  parking(o, n) {
    o.body.push(box(4, 3, 6, look.wall || TIMBER, -53, 0, 0), box(4.8, 0.6, 6.8, SNOW, -53, 3, 0));
    if (n < 2) return;
    // The upper deck stands over the back two rows, with a ramp at the end.
    o.body.push(box(86, 0.8, 28, '#8f989d', 0, 4.6, -15), box(86, 1.1, 0.4, look.trim, 0, 5.4, -1), box(86, 1.1, 0.4, look.trim, 0, 5.4, -29), part(new T.BoxGeometry(20, 0.6, 7).rotateZ(0.27), '#8f989d', -51, 2.6, -15));
    for (let x = -40; x <= 40; x += 16) for (const z of [-28, -15, -2]) o.body.push(box(0.9, 4.6, 0.9, '#7b858b', x, 0, z));
  }
};
Object.assign(SHELLS, moreShells({ wing, roof, gable, chimney, terrace, firePit, style: () => look }));
const JOLLY = ['#e8481c', '#1467c8', '#f3b51b', '#1e9e6a', '#d2246a', '#f2f4f5'], BAYS = [2, 3, 5];

const cache = {};
/** @private The shape of a building from its parts. With a kit in `o`, its walls and roofs come out in full detail. */
function shape(o, type, level, style, going) {
  look = STYLES[style] || STYLES.park;
  SHELLS[type](o, level, going);
  if (BUILDINGS[type]?.site && (going || level < 3)) crane(o, BUILDINGS[type].r);
  if (BUILDINGS[type]?.rack && type !== 'rack') rail(o, 10, BUILDINGS[type].r * 0.7 + 2, 9);
  return o;
}
/** @private */
function meshes(parts) {
  const g = new T.Group();
  for (const [q, mat] of parts) if (q) { q.userData.shared = true; const m = new T.Mesh(q, mat); m.castShadow = m.receiveShadow = true; g.add(m); }
  return g;
}
const merged = (list) => list.length && T.mergeGeometries(list);
// `going` is true for a landmark whose current stage is still being built. `userData.fine` makes the close-up version when it's needed.
export function buildingModel(type, level = 2, style = 'park', going = false) {
  const key = `${type} ${level} ${style} ${going}`, made = cache[key] ||= {};
  if (!made.simple) { const o = shape({ body: [], glass: [] }, type, level, style, going); made.simple = [[merged(o.body), solid], [merged(o.glass), windows]]; }
  const g = new T.Group(), simple = meshes(made.simple);
  g.add(simple);
  g.userData.simple = [simple];
  g.userData.fine = () => {
    if (!made.fine) {
      const looks = STYLES[style] || STYLES.park, whole = geared(type) && !going;
      const o = whole ? { body: [], glass: [], K: gear(type, level, looks) } : shape({ body: [], glass: [], K: new Kit(), doors: [] }, type, level, style, going);
      if (!whole) fineDoor(o, looks, type);
      made.fine = [...o.K.geos(FINE), [merged(o.body), solid], [merged(o.glass), windows]];
      made.plain = !Object.keys(o.K.parts).length;
      made.extra = o.K.extra;
    }
    if (made.plain) return null;
    const f = meshes(made.fine);
    for (const [e, m] of made.extra) { const c = e.clone(); c.applyMatrix4(new T.Matrix4().makeScale(FINE, FINE, FINE).multiply(m)); c.geometry.userData.shared = true; f.add(c); }
    return f;
  };
  return g;
}
