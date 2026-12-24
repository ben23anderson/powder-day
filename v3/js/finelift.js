// Lifts up close: stations, towers and carriers with all their parts, fitted to a lift's own line.
import * as T from '../vendor/three.js';
import { Kit, PHONE } from './kit.js';
import { chair, cabin, tramCar, tower, chairStation, hall, tramDock, tramTower, tbar, tbarMast } from './liftkit.js';
import { LIFTS, PAINTS } from './data.js';
import { SEAT } from './models.js';

const S = 1.65;                      // how much larger than life lifts are drawn
export const paintOf = (l) => PAINTS[l.paint || (LIFTS[l.type].cabin ? 'red' : 'spruce')];
const carriers = {}, bodies = new Map();
/** @private The chair, cabin or bar for a lift, hanging from the rope. */
function carrier(l) {
  const def = LIFTS[l.type], color = paintOf(l), key = `${l.type} ${!!l.bubble} ${color}`;
  if (def.tram) return tramCar(color, l.name).geos(1.9);
  return carriers[key] ||= def.high ? tbar(color).geos(def.seats < 2 ? 1.1 : 2, 2.7, 2) : def.cabin ? cabin(def.seats < 7 ? 6 : def.seats < 10 ? 8 : 10, color).geos(S * 1.1, S, S * 1.1) : chair(def.seats, l.bubble, color).geos(SEAT / 0.56, S, S * 1.1);
}
/** @private Everything that stands still. */
function body(l) {
  const def = LIFTS[l.type], color = paintOf(l), K = new Kit(), g = l.gauge * 2 / S, o = [l.x0, l.ends[0], l.z0], put = (k, x, y, z, turn) => K.take(k, (x - o[0]) / S, (y - o[1]) / S, (z - o[2]) / S, turn);
  l.towers.forEach((t, i) => {
    const h = (t.top - t.ground) / S - 0.4;
    put(def.high ? tbarMast(h + 0.2, color, i === 0 || i === l.towers.length - 1) : def.tram ? tramTower(h, color) : tower(h, g, def.cabin ? 8 : i % 3 ? 4 : 6, color, i + 1, def.cabin), t.x, t.ground, t.z, t.yaw);
  });
  if (!def.high) for (const top of [false, true]) {
    const { dx, dz } = top ? l.top : l, turn = top ? Math.atan2(dx, dz) : Math.atan2(-dx, -dz);
    const k = def.tram ? tramDock(color, l.name) : def.cabin && !top && !def.link ? hall(color, l.name, g / 2) : chairStation({ gauge: g, fast: !!(def.cabin || def.slow) }, color, l.name, top);
    put(k, top ? l.x1 : l.x0, l.ends[+top] + 0.1, top ? l.z1 : l.z0, turn);
  }
  if (PHONE) K.extra = K.extra.filter(([e]) => e.geometry.parameters.width > 1);     // tower numbers can't be read on a small screen
  const m = K.build(S);
  m.position.set(...o);
  return m;
}
// The close-up version of a lift. Its body is kept until the lift itself changes, so other edits don't make it again.
export function fineLift(l) {
  const key = JSON.stringify([l.type, l.x0, l.z0, l.x1, l.z1, l.mid, l.paint, l.name, l.ends.map(Math.round)]);
  if (!bodies.has(key)) {
    if (bodies.size > 14) { const [old, m] = bodies.entries().next().value; m.traverse((q) => { q.geometry?.dispose(); q.material?.map?.dispose(); }); bodies.delete(old); }
    bodies.set(key, body(l));
  }
  const cars = carrier(l).map(([g, mat]) => { const m = new T.InstancedMesh(g, mat, l.chairs.length); m.instanceMatrix = l.mesh.instanceMatrix; m.frustumCulled = false; m.castShadow = !mat.transparent; return m; });
  return [bodies.get(key), ...cars];
}
