// The life round the edges of the day: shuttle buses, deliveries, plows after a storm, people shoveling, lift hosts, lessons,
// a line for waffles and a snowball fight, and the snow guns along the runs. None of it changes how the resort does.
import * as T from '../vendor/three.js';
import { state } from './resort.js';
import { view } from './scene.js';
import { LIFTS, PLAZA, specOf } from './data.js';
import { heightAt, HALF, clamp, lerp } from './terrain.js';
import { box, part, solid } from './models.js';
import { doorOf } from './paths.js';
import { lots } from './arrive.js';
import { atBase } from './site.js';
import { gunPlan } from './weather.js';
import { fanGun } from './machinekit.js';
import { addDetail } from './detail.js';

const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const group = new T.Group();
let vans = [], folk = [], balls, plumes = [], time = 0;

// ------------------------------------------------------------ on the roads
const wheels = (z, w) => z.flatMap((q) => [-1, 1].map((s) => part(new T.CylinderGeometry(0.55, 0.55, 0.4, 8).rotateZ(Math.PI / 2), '#15191c', s * w, 0.55, q)));
/** @private A shuttle bus, a delivery truck, or a plow truck. */
const BODY = {
  bus: () => [box(2.9, 3, 10, '#d9a01e', 0, 0.7, 0), box(3, 1.2, 8.6, '#22313a', 0, 2, -0.3), box(2.7, 1.5, 0.2, '#22313a', 0, 1.8, 5), box(2.7, 0.25, 9.6, '#eef3f8', 0, 3.7, 0), ...wheels([3.2, -3.2], 1.35)],
  truck: () => [box(2.9, 3.4, 6.6, '#f1f3f4', 0, 1, -1.6), box(2.92, 0.8, 6.62, '#d93f12', 0, 1.6, -1.6), box(2.6, 2.1, 2.2, '#1f5f8b', 0, 0.7, 3.1), box(2.4, 0.9, 0.2, '#22313a', 0, 1.8, 4.2), ...wheels([3, -1.6, -3.6], 1.3)],
  plow: () => [box(2.7, 1.6, 6.4, '#e2571f', 0, 0.8, -0.6), box(2.5, 1.5, 2.2, '#e2571f', 0, 2, 1.4), box(2.4, 0.9, 0.2, '#22313a', 0, 2.3, 2.5), box(0.5, 0.35, 0.5, '#ffc23a', 0, 3.5, 1.4), part(new T.CylinderGeometry(1, 1, 4.6, 10, 1, true, 2.2, 2).rotateZ(Math.PI / 2), '#59656e', 0, 1, 3.6), ...wheels([1.8, -2.4], 1.25)]
};
const shapes = {};
const vehicle = (kind) => { const m = new T.Mesh(shapes[kind] ||= T.mergeGeometries(BODY[kind]().map((g) => (g.index ? g.toNonIndexed() : g))), solid); m.castShadow = true; return m; };

/** @private The way by road from the edge of the map to each lot, in the same order as the lots. */
function waysIn() {
  const main = state.roads[0]?.line.slice();
  if (!main) return [];
  if (Math.abs(main[0][0]) + Math.abs(main[0][1]) < HALF || Math.max(...main[0].map(Math.abs)) < Math.max(...main[main.length - 1].map(Math.abs))) main.reverse();
  return state.roads.slice(1).map((r) => {
    const end = r.line[r.line.length - 1], join = main.reduce((b, p, i) => (gap(p, end) < gap(main[b], end) ? i : b), 0);
    return [...main.slice(0, join + 1), ...r.line.slice().reverse()];
  });
}
/** @private From one lot to another: back to where their roads part, then on. */
function between(a, b) {
  let i = 0;
  while (i < Math.min(a.length, b.length) - 1 && gap(a[i], b[i]) < 8) i++;
  return [...a.slice(Math.max(0, i - 1)).reverse(), ...b.slice(i)];
}
/** @private A vehicle that goes back and forth along a line, waiting at each end. `when` says whether it is out. */
function drive(kind, line, speed, rest, when, start = 0) {
  if (!line || line.length < 3) return;
  const at = [0];
  for (let i = 1; i < line.length; i++) at.push(at[i - 1] + gap(line[i], line[i - 1]));
  const m = vehicle(kind); group.add(m);
  vans.push({ m, line, at, long: at[at.length - 1], speed, rest, when, d: start * at[at.length - 1], way: 1, wait: 0 });
}
/** @private */
function roll(v, dt) {
  v.m.visible = v.when();
  if (!v.m.visible) return;
  if (v.wait > 0) v.wait -= dt; else v.d += v.way * v.speed * dt;
  if (v.d <= 0 || v.d >= v.long) { v.d = clamp(v.d, 0.01, v.long - 0.01); v.way *= -1; v.wait = v.rest; }
  let i = 1;
  while (v.at[i] < v.d) i++;
  const a = v.line[i - 1], b = v.line[i], t = (v.d - v.at[i - 1]) / (v.at[i] - v.at[i - 1]), dx = (b[0] - a[0]) * v.way, dz = (b[1] - a[1]) * v.way, l = Math.hypot(dx, dz) || 1;
  const x = lerp(a[0], b[0], t) - dz / l * 2.4, z = lerp(a[1], b[1], t) + dx / l * 2.4, y = heightAt(x, z);      // keep to the right
  v.m.position.set(x, y, z); v.m.lookAt(x + dx / l * 5, heightAt(x + dx / l * 5, z + dz / l * 5), z + dz / l * 5);
}

// ------------------------------------------------------------ people at work and play
const VEST = new T.Color('#ff6a1a'), KIDS = ['#ffd23a', '#38b6e8', '#ef4a81', '#7bd13c', '#ff8a2a'].map((c) => new T.Color(c));
/** @private Someone who stands, shovels, waves or plays. `move(t)` gives { x, z, yaw, hop }. */
const person = (color, scale, when, move, skis = false) => folk.push({ color, scale, when, move, skis });
const between_ = (a, b) => () => state.hour > a && state.hour < b;
/** @private */
function gatherFolk() {
  const face = PLAZA.rot, day = between_(9, 16);
  // Lift hosts, one at every loading ramp.
  for (const l of state.lifts) if (!LIFTS[l.type].link) { const x = l.x0 - l.dx * 9 + l.nx * 9, z = l.z0 - l.dz * 9 + l.nz * 9; person(VEST, 1.25, () => l.open && state.hour < 16.5, (t) => ({ x, z, yaw: Math.atan2(-l.nx, -l.nz), hop: Math.max(0, Math.sin(t * 2 + x)) * 0.25 })); }
  // After a storm the crew digs out the doors.
  const doors = state.buildings.filter((b) => specOf(b).seats || specOf(b).beds || specOf(b).rentals).slice(0, 8);
  doors.forEach((b, i) => { const d = doorOf(b); person(VEST, 1.25, () => state.fresh >= 5 && state.hour < 11.5, (t) => { const k = Math.sin(t * 2.4 + i); return { x: d.x + Math.cos(t * 0.13 + i) * 4, z: d.z + Math.sin(t * 0.13 + i) * 4, yaw: t * 0.13 + i + k * 0.7, hop: Math.max(0, k) * 0.4 }; }); });
  // Lessons: an instructor and a line of children weaving down the learning area, or near the ski school.
  const learn = state.areas.find((a) => a.kind === 'learn'), school = state.buildings.find((b) => b.type === 'school');
  if (learn || school) {
    const c = learn ? learn.line.reduce((s, p) => [s[0] + p[0] / learn.line.length, s[1] + p[1] / learn.line.length], [0, 0]) : [doorOf(school).x, doorOf(school).z], r = learn ? 24 : 14;
    for (let i = 0; i < 7; i++) person(i ? KIDS[i % 5] : VEST, i ? 0.8 : 1.25, () => (state.hour > 9.5 && state.hour < 12) || (state.hour > 13 && state.hour < 15.5), (t) => { const a = t * 0.16 - i * 0.2, w = Math.sin(a * 5) * 3; return { x: c[0] + Math.cos(a) * (r + w), z: c[1] + Math.sin(a) * (r + w), yaw: -a + Math.cos(a * 5) * 0.7, hop: 0 }; }, true);
  }
  // The line at the waffle cabin, longest mid-morning and mid-afternoon.
  for (const b of state.buildings) if (b.type === 'waffle') {
    const d = doorOf(b), out = [Math.sin(b.rot), Math.cos(b.rot)];
    for (let i = 0; i < 9; i++) person(KIDS[(i * 3 + 1) % 5], 1.25, () => day() && i < 2 + 7 * Math.max(Math.exp(-((state.hour - 10.7) ** 2)), Math.exp(-((state.hour - 14.6) ** 2))), (t) => ({ x: d.x + out[0] * (i * 2.4 - 2) + Math.sin(i * 1.3) * 0.8, z: d.z + out[1] * (i * 2.4 - 2) + Math.cos(i * 1.7) * 0.8, yaw: b.rot + Math.PI + Math.sin(t * 0.5 + i * 2) * 0.4, hop: 0 }));
  }
  // Children throwing snowballs at the edge of the square, once there is a village to play in.
  if (state.buildings.length > 4) for (let i = 0; i < 6; i++) {
    const side = i % 2 ? 1 : -1, [x, z] = atBase(side * 8 + 34, 44 + (i >> 1) * 5);
    person(KIDS[i % 5], 0.8, between_(9.8, 15.8), (t) => ({ x: x + Math.sin(t * 0.7 + i * 2) * 2, z: z + Math.cos(t * 0.9 + i) * 2, yaw: face - side * Math.PI / 2, hop: Math.max(0, Math.sin(t * 3 + i * 1.9)) * 1.1 }));
  }
}
// Everyone to draw this frame, as { x, z, yaw, hop, color, scale, skis }.
export function bystanders() {
  if (state.night || state.waiting) return [];
  return folk.filter((p) => p.when()).map((p) => Object.assign(p.move(time), p));
}
/** @private Snowballs fly between the two sides. */
function throwBalls() {
  balls.visible = !state.night && !state.waiting && state.buildings.length > 4 && state.hour > 9.8 && state.hour < 15.8;
  if (!balls.visible) return;
  const m = new T.Matrix4();
  for (let i = 0; i < 5; i++) { const t = (time * 0.55 + i * 0.37) % 1, s = i % 2 ? 1 : -1, [x, z] = atBase(34 + s * (8 - 16 * t), 44 + i * 2.4); balls.setMatrixAt(i, m.makeTranslation(x, heightAt(x, z) + 3 + 9 * t * (1 - t), z)); }
  balls.instanceMatrix.needsUpdate = true;
}

// ------------------------------------------------------------ snow guns
let gunParts;
const MIST = new T.MeshBasicMaterial({ color: '#dfeaf6', vertexColors: true, transparent: true, opacity: 0.16, depthWrite: false, side: T.DoubleSide });
/** @private A gun every 70 m down each run that has them, blowing a cloud on cold nights. */
function plantGuns() {
  plumes = [];
  for (const t of state.trails) if (t.guns) {
    const spots = [], own = new T.Group();
    for (let i = 6; i < t.line.length - 4; i += 12) {
      const a = t.line[i - 1], b = t.line[i + 1], l = gap(a, b), s = (i / 12 | 0) % 2 ? 1 : -1, nx = (b[1] - a[1]) / l * s, nz = -(b[0] - a[0]) / l * s, x = t.line[i][0] + nx * (t.width / 2 + 5), z = t.line[i][1] + nz * (t.width / 2 + 5);
      spots.push({ x, y: heightAt(x, z), z, yaw: Math.atan2(-nx, -nz) });
    }
    if (!spots.length) continue;
    const o = new T.Object3D(), many = (g, mat, shade) => { const m = new T.InstancedMesh(g, mat, spots.length); spots.forEach((q, i) => { o.position.set(q.x, q.y, q.z); o.rotation.set(0, q.yaw, 0); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.computeBoundingSphere(); m.castShadow = shade; return m; };
    shapes.gun ||= T.mergeGeometries([box(0.5, 5, 0.5, '#59656e', 0, 0, 0), part(new T.CylinderGeometry(1, 1, 2.6, 8).rotateX(Math.PI / 2 - 0.35), '#e8b01c', 0, 5.8, 0), box(1, 1.4, 0.8, '#2467c9', 4, 0, -2.5)]);
    shapes.plume ||= new T.ConeGeometry(6, 26, 10, 4, true).rotateX(-Math.PI / 2 - 0.25).translate(0, 9, 15);
    if (!shapes.plume.attributes.color) shapes.plume.setAttribute('color', new T.BufferAttribute(Float32Array.from({ length: shapes.plume.attributes.position.count * 4 }, (_, i) => (i % 4 < 3 ? 1 : clamp(1 - shapes.plume.attributes.position.getZ(i >> 2) / 26, 0, 1))), 4));      // it thins out as it drifts
    const simple = many(shapes.gun, solid, true), cloud = many(shapes.plume, MIST, false);
    cloud.visible = false; cloud.userData.run = t; plumes.push(cloud);
    own.add(simple, cloud); group.add(own);
    addDetail({ simple: [simple], make: () => (gunParts ||= fanGun('#e8b01c').geos(1.35)).map(([g, mat]) => many(g, mat, true)), group: own, spots, reach: 200 });
  }
}

// Set everyone out again after a change to the resort.
export function setLife() {
  group.traverse((m) => { if (m.isInstancedMesh) m.dispose(); }); group.clear(); vans = []; folk = [];
  view.scene.add(group);
  balls = new T.InstancedMesh(new T.SphereGeometry(0.35, 6, 5), solid, 5); balls.frustumCulled = false;
  for (let i = 0; i < 5; i++) balls.setColorAt(i, new T.Color('#ffffff'));
  group.add(balls);
  if (!state.site) return;
  const ways = waysIn(), all = lots(), cars = state.buildings.filter((b) => b.type === 'parking'), wayOf = (q) => ways[cars.indexOf(q.b)], near = all[0] && wayOf(all[0]);
  for (const q of all) if (q.way === 'bus' && near) for (const k of [0, 0.5]) drive('bus', between(wayOf(q), near), 24, 5, between_(8.3, 17.4), k);
  if (near) { drive('truck', near, 26, 26, () => state.hour > 8.5 && state.hour < 11 && !state.waiting, 0.2); ways.forEach((w, i) => drive('plow', w, 15, 1, () => state.fresh >= 5 && state.hour < 11, 0.3 + i * 0.2)); }
  gatherFolk(); plantGuns();
}
export function stepLife(dt) {
  time += dt;
  for (const v of vans) roll(v, state.night ? 0 : dt);
  throwBalls();
  const on = state.night && state.cold ? gunPlan().done : [];
  for (const m of plumes) m.visible = on.includes(m.userData.run);
  MIST.opacity = 0.4 + 0.08 * Math.sin(time * 3);
}
