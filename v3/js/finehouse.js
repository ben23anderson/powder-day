// Buildings up close, in full detail: the same wings as the simple shapes, made of stone, logs, boards, shingles and framed windows.
import { each, stone, boards, planks, logs, pane, doors, roof, gable, table, deck } from './housekit.js';
import { dressDoor } from './gearkit.js';
import { TIMBER } from './models.js';
import { FINE } from './detail.js';
import { rng } from './terrain.js';

const STOREY = 3.3 / FINE;
/** @private Rows of windows on one face, leaving room for a door in the middle of the front. */
function rows(K, w, floors, look, face) {
  const n = Math.max(1, Math.round(w / 2.5)), wide = Math.min(1.35, w / n * 0.55), modern = !look.pitch, tyrol = look.wall && !modern;
  for (let f = 0; f < floors; f++) for (let i = 0; i < n; i++) {
    const x = -w / 2 + w * (i + 0.5) / n, y = 0.85 + f * STOREY;
    if (!f && face === 'front' && Math.abs(x) < 1.5) continue;
    if (modern) pane(K, w / n * 0.84, 1.45, x, y - 0.15, { frame: '#22282c', v: 1, h: 1, z: 0.12 });
    else pane(K, wide, 1.12, x, y, { z: 0.2, frame: tyrol ? '#6d4527' : '#2f4a3a', shut: tyrol ? '#2f6b4a' : null, box: tyrol && f && face === 'front' });
  }
}
/** @private A balcony along a face, with a carved rail. */
function balcony(K, w, y, trim) {
  K.box(w * 0.94, 0.09, 0.9, 0, y, 0.5, trim, {}); K.box(w * 0.94, 0.09, 0.1, 0, y + 0.72, 0.92, trim, {});
  for (let x = -w * 0.46; x <= w * 0.46; x += 0.3) K.box(0.16, 0.6, 0.05, x, y + 0.38, 0.92, '#8a5a34', {});
}
export function fineWing(o, look, w, d, floors, x, z, ry, wall) {
  const { K } = o, W = w / FINE, D = d / FINE, H = (floors * 3.3 + 1.8) / FINE, r = rng(Math.round(w * 7 + d + floors)), wood = wall === TIMBER ? '#7a4f30' : wall;
  if (Math.abs(x) < 5) o.doors.push({ x, z: z + (ry ? w : d) / 2 });
  K.at(x / FINE, 0, z / FINE, ry, () => {
    K.box(W - 0.2, H, D - 0.2, 0, H / 2, 0, look.wall || wood, {});
    if (!look.pitch) {
      each(K, W, D, (s, k) => { boards(K, s, 0.1, H, k === 'left' || k === 'right' ? '#9a6238' : '#3c444a', r, 0.5); rows(K, s, floors, look, k); });
      K.box(W + 1.4, 0.34, D + 1.4, 0, H + 0.1, 0, look.trim, { b: 0.05 }); K.flat(W + 1.1, D + 1.1, 0, H + 0.26, 0, 0.36, floors + 2);
      for (let f = 1; f < floors; f++) K.box(W + 0.5, 0.12, D + 0.5, 0, 0.6 + f * STOREY - 0.2, 0, look.trim, {});
      return;
    }
    const tan = look.pitch * 2, tyrol = !!look.wall;
    each(K, W, D, (s, k) => {
      stone(K, s + 0.2, 0, tyrol ? 0.6 : Math.min(1.7, H * 0.45), r);
      if (tyrol) { if (floors > 1) planks(K, s, H - STOREY, H, '#7d5030', r, 0.36); } else if (wood === '#7a4f30') logs(K, s, Math.min(1.7, H * 0.45), H - 0.3, wood, r); else boards(K, s, Math.min(1.7, H * 0.45), H, wood, r, 0.5);
      rows(K, s, floors, look, k);
      if (floors > 1 && (k === 'front' || k === 'left')) for (let f = 1; f < floors; f += tyrol ? 1 : 2) balcony(K, s, 0.55 + f * STOREY, look.trim);
    });
    roof(K, W, D, H, tan, look.over / 2 / FINE + 0.3, look.tile, r, { bare: tyrol ? 0.2 : 0.3, seed: floors + 3, trim: look.trim });
    for (const s of [-1, 1]) {
      gable(K, D, H, tan, s * W / 2, s, tyrol ? '#8a5a34' : '#8a5a34', r, look.trim);
      if (D > 5) K.at(s * W / 2, 0, 0, s * Math.PI / 2, () => pane(K, D * 0.26, D * look.pitch * 0.5, 0, H + 0.25, { z: 0.16, v: 3, frame: look.trim }));
    }
  });
}
export function fineTerrace(o, n, x, z, gap) {
  const { K } = o, W = n * gap / FINE + 0.6, out = z > 0 ? 1 : -1;
  K.at(x / FINE, 0, z / FINE, out > 0 ? 0 : Math.PI, () => deck(K, W, 4.8, -2.4, 0.5));
  for (let i = 0; i < n; i++) table(K, (x + (i - (n - 1) / 2) * gap) / FINE, z / FINE, 0.55, i % 2 ? '#d8472b' : '#1f6b52', i * 0.8);
}
// The way in, on whichever wall stands furthest forward.
export function fineDoor(o, look, type) {
  const d = o.doors.sort((a, b) => b.z - a.z)[0];
  if (!d) return;
  dressDoor(o.K, d.x / FINE, d.z / FINE, type, look);
  o.K.at(d.x / FINE, 0, d.z / FINE + 0.04, 0, () => doors(o.K, 0, 0.12, { frame: look.trim, c: look.pitch ? '#8c2f24' : '#d08a3c' }));
}
