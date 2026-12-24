// The mountain coaster's track: a straight pull up the hill behind its station, then a winding ride back down over the snow.
import * as T from '../vendor/three.js';
import { heightAt, curve } from './terrain.js';
import { solid, part, box } from './models.js';

const ROUTE = [[-3, -14], [-9, -60], [-16, -190], [-10, -222], [14, -228], [40, -204], [22, -178], [-2, -164], [10, -142], [46, -136], [62, -112], [36, -96], [8, -92], [12, -68], [44, -58], [40, -34], [12, -26], [3, -14]];
const CLIMB = 34;                    // steps of track before the top
// The track over the ground: [x, y, z] every few metres.
export function layTrack(b) {
  const c = Math.cos(b.rot), s = Math.sin(b.rot), line = curve(ROUTE.map(([x, z]) => [b.x + x * c + z * s, b.z - x * s + z * c]));
  let y = line.map(([x, z]) => heightAt(x, z) + 5);
  for (let n = 0; n < 6; n++) y = y.map((v, i) => Math.max((y[Math.max(0, i - 1)] + v + y[Math.min(y.length - 1, i + 1)]) / 3, heightAt(...line[i]) + 3));
  return line.map(([x, z], i) => [x, i < 2 || i > line.length - 3 ? b.y + 2.4 : y[i], z]);
}
/** @private */
const beam = (a, b, w, color, side = 0, up = 0) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1;
  return part(new T.BoxGeometry(w, w, Math.hypot(l, dy) + 0.2).rotateX(-Math.atan2(dy, l)), color, (a[0] + b[0]) / 2 + dz / l * side, (a[1] + b[1]) / 2 + up, (a[2] + b[2]) / 2 - dx / l * side, Math.atan2(dx, dz));
};
export function trackModel(track, carts) {
  const g = new T.Group(), bits = [];
  track.slice(1).forEach((b, i) => {
    const a = track[i];
    bits.push(beam(a, b, 0.32, '#d93f12', -0.9), beam(a, b, 0.32, '#d93f12', 0.9), beam(a, b, 0.5, '#59656e', 0, -0.5));
    if (i % 3 === 0) bits.push(box(0.6, Math.max(1, a[1] - heightAt(a[0], a[2]) + 1), 0.6, '#59656e', a[0], heightAt(a[0], a[2]) - 1, a[2]));
  });
  const rails = new T.Mesh(T.mergeGeometries(bits), solid), cart = T.mergeGeometries([box(1.9, 0.8, 3.4, '#f3b51b', 0, 0.3, 0), box(1.7, 1.3, 0.4, '#22292e', 0, 1, -1.4), part(new T.CylinderGeometry(0.5, 0.6, 1.8, 5), '#1467c8', 0, 1.9, 0.2), part(new T.OctahedronGeometry(0.5), '#2a3238', 0, 3.2, 0.2)]);
  rails.castShadow = true;
  g.add(rails);
  const m = g.userData.carts = new T.InstancedMesh(cart, solid, carts);
  m.frustumCulled = false; m.userData.at = Array.from({ length: carts }, (_, i) => i / carts * (track.length - 1)); m.userData.track = track;
  g.add(m); rideTrack(m, 0);
  return g;
}
const o = new T.Object3D();
// Move the carts on: a steady pull to the top, then faster the further they have dropped.
export function rideTrack(m, dt) {
  const { at, track } = m.userData, top = track[CLIMB]?.[1] || 0;
  at.forEach((v, i) => {
    v = (v + dt * (v < CLIMB ? 1.1 : 1.6 + Math.sqrt(Math.max(0, top - track[v | 0][1])) * 0.55)) % (track.length - 1);
    at[i] = v;
    const k = v | 0, a = track[k], b = track[k + 1], u = v - k;
    o.position.set(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u + 0.2, a[2] + (b[2] - a[2]) * u); o.lookAt(b[0] + (b[0] - a[0]), b[1] + (b[1] - a[1]) + 0.2, b[2] + (b[2] - a[2])); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
  });
  m.instanceMatrix.needsUpdate = true;
}
