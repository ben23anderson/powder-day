// Things you can see: lifts, chairs, skiers, cars and snowcats, all built from simple shapes.
import * as T from '../vendor/three.js';
import { heightAt, rng } from './terrain.js';
import { LIFTS, specOf } from './data.js';
import { addDetail } from './detail.js';
import { fineLift, paintOf } from './finelift.js';
import { snowcat } from './machinekit.js';

export const SEAT = 1.25;            // width of a seat on a chairlift
export const SNOW = '#eef3f8', TIMBER = '#7a4f33', DARK = '#3b2a20', STONE = '#6f6c6a', PLASTER = '#d9cdbb', STEEL = '#59656e', GLASS = '#24343f';

const JACKETS = ['#e8481c', '#1467c8', '#f3b51b', '#1e9e6a', '#d2246a', '#6b3fa0', '#17a2b8', '#f2f4f5', '#b81e2d', '#ff7f2a'];

export const solid = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
export const windows = new T.MeshStandardMaterial({ color: '#33424d', roughness: 0.25, metalness: 0.2, emissive: '#ffb45e', emissiveIntensity: 0 });

// Colour a shape and move it into place.
export function part(g, color, x = 0, y = 0, z = 0, ry = 0) {
  g = g.index ? g.toNonIndexed() : g;
  g.deleteAttribute('uv');
  const c = new T.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new T.BufferAttribute(a, 3));
  return g.rotateY(ry).translate(x, y, z);
}
// A box standing on y.
export const box = (w, h, d, color, x, y, z, ry) => part(new T.BoxGeometry(w, h, d), color, x, y + h / 2, z, ry);

// A triangular prism: the end wall of a gable, or a whole roof. The ridge runs along x.
export function prism(len, rise, span, color, x, y, z, ry) {
  const s = new T.Shape([new T.Vector2(-span / 2, 0), new T.Vector2(span / 2, 0), new T.Vector2(0, rise)]);
  return part(new T.ExtrudeGeometry(s, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2).rotateY(Math.PI / 2), color, x, y, z, ry);
}

// Plaza furniture: a fire pit and flags.
export function plazaModel() {
  const p = [box(6, 0.9, 6, STONE, 0, 0, 0, 0.4), box(4.4, 0.3, 4.4, '#2a1a12', 0, 0.8, 0, 0.4)];
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; p.push(box(4, 0.9, 1.2, TIMBER, Math.sin(a) * 8.5, 0, Math.cos(a) * 8.5, a)); }
  for (let i = 0; i < 6; i++) { const x = -50 + i * 20; p.push(box(0.3, 13, 0.3, STEEL, x, 0, 34), box(0.15, 4.5, 2.2, i % 2 ? '#d93f12' : '#123f36', x, 8, 35.2)); }
  const g = new T.Group(), body = new T.Mesh(T.mergeGeometries(p), solid);
  body.castShadow = body.receiveShadow = true;
  const fire = new T.Mesh(new T.ConeGeometry(1.7, 3.4, 7), new T.MeshBasicMaterial({ color: '#ff9a3d', toneMapped: false }));
  fire.position.y = 2.6;
  g.add(body, fire);
  return g;
}

export function lampPosts(spots) {
  const post = T.mergeGeometries([box(0.25, 5, 0.25, DARK, 0, 0, 0), box(0.9, 0.2, 0.9, SNOW, 0, 5.9, 0)]), bulb = box(0.7, 0.9, 0.7, GLASS, 0, 5, 0);
  const g = new T.Group(), o = new T.Object3D();
  for (const [geo, mat] of [[post, solid], [bulb, windows]]) {
    const m = new T.InstancedMesh(geo, mat, spots.length);
    spots.forEach((p, i) => { o.position.set(p.x, p.y, p.z); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
    m.frustumCulled = false; g.add(m);
  }
  return g;
}

// Light on the snow under the floodlights. Its strength follows the dark.
export const glow = new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
// Floodlights down both sides of a run, and the pools they throw on it.
export function floodlights(t) {
  const step = 9, posts = [], bulbs = [], p = [], c = [], idx = [], across = [-1, -0.5, 0, 0.5, 1], half = t.width / 2;
  t.line.forEach(([x, z], i) => {
    const a = t.line[Math.max(0, i - 1)], b = t.line[Math.min(t.line.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l, near = Math.abs(((i + step / 2) % step) - step / 2) / (step / 2);
    if (i % step === 0) {
      const s = (i / step) % 2 ? 1 : -1, qx = x + nx * (half + 3) * s, qz = z + nz * (half + 3) * s, y = heightAt(qx, qz), yaw = Math.atan2(-nx * s, -nz * s);
      posts.push(box(0.5, 14, 0.5, STEEL, qx, y - 1, qz)); bulbs.push(box(3.2, 1.1, 0.8, GLASS, qx - nx * s * 0.8, y + 12.6, qz - nz * s * 0.8, yaw));
    }
    across.forEach((w) => {
      const qx = x + nx * (half + 5) * w, qz = z + nz * (half + 5) * w, v = Math.abs(w) === 1 ? 0 : (1 - 0.55 * near) * (w ? 0.75 : 1);
      p.push(qx, heightAt(qx, qz) + 0.5, qz); c.push(v, v * 0.86, v * 0.62);
    });
    if (i) for (let j = 0; j < 4; j++) { const q = i * 5 + j; idx.push(q - 5, q, q - 4, q - 4, q, q + 1); }
  });
  const g = new T.Group(), pool = new T.BufferGeometry();
  pool.setAttribute('position', new T.Float32BufferAttribute(p, 3)); pool.setAttribute('color', new T.Float32BufferAttribute(c, 3)); pool.setIndex(idx);
  g.add(new T.Mesh(T.mergeGeometries(posts), solid), new T.Mesh(T.mergeGeometries(bulbs), windows), new T.Mesh(pool, glow));
  return g;
}

/** @private */
function chairGeometry(lift) {
  const { type } = lift, paint = paintOf(lift);
  if (LIFTS[type].cabin && !LIFTS[type].tram) {             // cabins are longer the more they seat
    const l = 3.4 * (0.4 + LIFTS[type].seats * 0.075);
    return T.mergeGeometries([box(0.2, 2.6, 0.2, STEEL, 0, 0, 0), box(3, 2.9, l, paint, 0, -2.9, 0), box(3.06, 1.3, l - 0.4, GLASS, 0, -1.8, 0), box(2.7, 1.3, l + 0.06, GLASS, 0, -1.8, 0), box(3.2, 0.25, l + 0.2, SNOW, 0, 0, 0)]).translate(0, -4.6, 0);
  }
  if (type === 'tram') return T.mergeGeometries([box(0.5, 3.4, 0.5, STEEL, 0, -3.4, 0), box(5.6, 5, 10, '#c9361f', 0, -8.6, 0), box(5.7, 2, 9.2, GLASS, 0, -6.6, 0), box(4.8, 2, 10.1, GLASS, 0, -6.6, 0), box(5.8, 0.4, 10.2, SNOW, 0, -3.6, 0)]);
  if (type === 'carpet') return box(2.7, 0.08, 0.5, '#4d5963', 0, -0.68, 0);
  if (type === 'rope') return box(1.3, 0.22, 0.22, '#d93f12', 0.3, -0.1, 0);
  if (LIFTS[type].high) return T.mergeGeometries([box(0.1, 6.4, 0.1, STEEL, 0, -6.6, 0), box(LIFTS[type].seats > 1 ? 2.4 : 0.8, 0.16, 0.16, DARK, 0, -6.7, -0.8)]);
  const w = LIFTS[type].seats * SEAT + 0.4;
  return T.mergeGeometries([box(0.16, 5.6, 0.16, STEEL, 0, -3, 0), ...(lift.bubble ? [box(w + 0.2, 1.9, 1.8, GLASS, 0, -4.6, -0.1)] : []), box(w, 0.2, 0.2, STEEL, 0, -3.1, 0), box(w, 1.5, 0.18, paint, 0, -4.6, -0.7), box(w, 0.2, 1.4, paint, 0, -4.7, 0), box(0.14, 1.6, 0.14, STEEL, -w / 2, -4.6, -0.4), box(0.14, 1.6, 0.14, STEEL, w / 2, -4.6, -0.4)]).translate(0, -2.6, 0);
}

/** @private */
const wire = (pts) => new T.Line(new T.BufferGeometry().setFromPoints(pts.map((p) => new T.Vector3(...p))), new T.LineBasicMaterial({ color: '#2a3238' }));
/** @private A carpet or rope tow: a hut at each end, then a moving belt or a rope on short posts. */
function surfaceModel(lift, def) {
  const g = new T.Group(), parts = [], yaw = Math.atan2(lift.dx, lift.dz);
  for (const [x, z, y, back] of [[lift.x0, lift.z0, lift.ends[0], -1], [lift.x1, lift.z1, lift.ends[1], 1]]) {
    const hx = x + lift.dx * back * 5 - lift.nx * 5, hz = z + lift.dz * back * 5 - lift.nz * 5;
    parts.push(part(new T.BoxGeometry(3.4, 3, 3), TIMBER, hx, y + 1.4, hz, yaw), part(new T.BoxGeometry(4.2, 0.5, 3.8), SNOW, hx, y + 3.1, hz, yaw));
    if (def === LIFTS.rope) parts.push(part(new T.CylinderGeometry(1.5, 1.5, 0.3, 16), '#22292e', x, y + 1.1, z), part(new T.CylinderGeometry(0.3, 0.3, 2, 6), STEEL, x, y + 0.2, z));
  }
  if (def === LIFTS.rope) for (const t of lift.towers) parts.push(part(new T.CylinderGeometry(0.16, 0.16, 2.6, 5), STEEL, t.x - lift.nx * 1.5, t.ground + 0.4, t.z - lift.nz * 1.5));
  g.add(new T.Mesh(T.mergeGeometries(parts), solid));
  if (def === LIFTS.carpet) {
    // The belt: a dark strip between two orange edges, laid on the slope.
    const p = [], c = [], idx = [], rows = [[-1.9, 0.5, '#d93f12'], [-1.45, 0.5, '#d93f12'], [-1.4, 0.35, '#22292e'], [1.4, 0.35, '#22292e'], [1.45, 0.5, '#d93f12'], [1.9, 0.5, '#d93f12']].map(([o, h, k]) => [o, h, new T.Color(k)]);
    lift.rope.forEach(([x, , z], i) => {
      for (const [o, h, k] of rows) { const a = x + lift.nx * o, b = z + lift.nz * o; p.push(a, heightAt(a, b) + h, b); c.push(k.r, k.g, k.b); }
      if (i) for (let j = 0; j < 5; j++) { const q = i * 6 + j; idx.push(q - 6, q, q - 5, q - 5, q, q + 1); }
    });
    const belt = new T.BufferGeometry();
    belt.setAttribute('position', new T.Float32BufferAttribute(p, 3)); belt.setAttribute('color', new T.Float32BufferAttribute(c, 3)); belt.setIndex(idx); belt.computeVertexNormals();
    if (belt.attributes.normal.getY(8) < 0) { belt.setIndex(idx.reverse()); belt.computeVertexNormals(); }
    g.add(new T.Mesh(belt, solid));
  } else for (const s of [-1, 1]) g.add(wire(lift.wires[s < 0 ? 0 : 1]));
  lift.mesh = new T.InstancedMesh(chairGeometry(lift), solid, lift.chairs.length);
  lift.mesh.frustumCulled = false;
  g.add(lift.mesh);
  return g;
}

/** @private The middle station: a round hub the rope can turn through, a covered arm along each side, and a hut for the crew. */
function midStation(l) {
  const { x, z } = l.m, y = heightAt(x, z), up = l.deck, wide = l.gauge * 2 + 5, out = [];
  out.push(part(new T.CylinderGeometry(wide / 2 + 1.5, wide / 2 + 1.5, 3.2, 24), paintOf(l), x, y + up + 1.8, z), part(new T.CylinderGeometry(wide / 2 + 1.9, wide / 2 + 1.9, 0.7, 24), SNOW, x, y + up + 3.8, z), part(new T.CylinderGeometry(1.3, 1.6, up + 1, 10), STEEL, x, y + up / 2, z));
  for (const [g, way] of [[l.legs[0], -1], [l.legs[1], 1]]) {
    const yaw = Math.atan2(g.dx, g.dz), at = (gm, c, d, h) => out.push(part(gm, c, x + g.dx * d * way, y + h, z + g.dz * d * way, yaw));
    at(new T.BoxGeometry(wide, 2.6, 15), paintOf(l), 9, up + 1.7); at(new T.BoxGeometry(wide + 0.6, 0.6, 15.6), SNOW, 9, up + 3.3); at(new T.BoxGeometry(1.4, up, 1.4), STEEL, 13, up / 2);
  }
  const hut = l.gauge + 13, hx = x - l.m.nx * hut - l.m.dx * 9, hz = z - l.m.nz * hut - l.m.dz * 9, yaw = Math.atan2(l.m.dx, l.m.dz);
  out.push(part(new T.BoxGeometry(5, 3.6, 5), TIMBER, hx, y + 1.6, hz, yaw), part(new T.BoxGeometry(6, 0.6, 6), SNOW, hx, y + 3.7, hz, yaw));
  return out;
}

// A lift's fixed parts. `lift` carries its line, tower spots and rope heights, worked out by the network.
export function liftModel(lift) {
  const def = LIFTS[lift.type], g = new T.Group(), parts = [], big = !!def.cabin, arm = lift.gauge;
  if (def.surface && !def.high) return surfaceModel(lift, def);
  for (const t of lift.towers) {
    const h = t.top - t.ground, tube = new T.CylinderGeometry(big ? 0.7 : 0.45, big ? 1.1 : 0.7, h + 3, 8);
    parts.push(part(tube, STEEL, t.x, t.ground + h / 2 - 1.5, t.z), part(new T.BoxGeometry(arm * 2 + 2, 0.6, 0.7), STEEL, t.x, t.top + 0.4, t.z, t.yaw));
    for (const s of [-1, 1]) parts.push(part(new T.BoxGeometry(0.5, 0.5, 4), '#22292e', t.x + t.nx * arm * s, t.top - 0.1, t.z + t.nz * arm * s, t.yaw));
  }
  for (const [end, x, z] of [[0, lift.x0, lift.z0], [1, lift.x1, lift.z1]]) {
    const { dx, dz } = end ? lift.top : lift, yaw = Math.atan2(dx, dz), y = lift.ends[end], back = end ? 1 : -1, fast = big || !!def.slow || !def.high, deck = lift.deck;
    const at = (gm, c, along, up) => parts.push(part(gm, c, x + dx * along, y + up, z + dz * along, yaw));
    at(new T.CylinderGeometry(arm, arm, 0.4, 20), '#22292e', back * 1, deck);
    at(new T.BoxGeometry(2.4, deck, 2.6), STEEL, back * 1, deck / 2 - 0.2);
    if (fast) { at(new T.BoxGeometry(arm * 2 + 5, 3.2, big ? 24 : 17), paintOf(lift), back * 5, deck + 1.8); at(new T.BoxGeometry(arm * 2 + 5.6, 0.7, big ? 24.6 : 17.6), SNOW, back * 5, deck + 3.8); }
    at(new T.BoxGeometry(3.4, 3, 3), TIMBER, back * 14, 1.4); at(new T.BoxGeometry(4.2, 0.5, 3.8), SNOW, back * 14, 3.1);
  }
  if (lift.m) parts.push(...midStation(lift));
  const body = new T.Mesh(T.mergeGeometries(parts), solid);
  body.castShadow = body.receiveShadow = true; body.frustumCulled = false;
  g.add(body);
  g.add(...lift.wires.map(wire));
  lift.mesh = new T.InstancedMesh(chairGeometry(lift), solid, lift.chairs.length);
  lift.mesh.castShadow = true; lift.mesh.frustumCulled = false;
  g.add(lift.mesh);
  addDetail({ simple: [body, lift.mesh], group: g, spots: lift.wires[0].filter((_, i) => i % 12 === 0).map(([x, y, z]) => ({ x, y, z })), reach: 420, make: () => fineLift(lift) });
  return g;
}

export const JACKET_COLORS = JACKETS.map((c) => new T.Color(c));
export const FLEET = 1800;           // most skier figures drawn at once

// Skiers are drawn about twice life size so you can read them from across the valley. Colours are set as they are drawn.
export function skierMesh() {
  // About 30 triangles each: a jacket and a helmet. Skis are drawn on their own, because guests leave them at racks.
  const g = T.mergeGeometries([
    part(new T.CylinderGeometry(0.62, 0.42, 2.9, 5), '#ffffff', 0, 1.6, 0), part(new T.OctahedronGeometry(0.55), '#2a3238', 0, 3.5, 0.1)
  ]);
  const m = new T.InstancedMesh(g, solid, FLEET);
  m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(FLEET * 3), 3);
  m.castShadow = true; m.frustumCulled = false;
  return m;
}

export const SKIS = FLEET + 900;
export function skiMesh() {
  const m = new T.InstancedMesh(box(1.1, 0.14, 4, '#ffffff', 0, 0.05, 0.2), solid, SKIS);
  m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(SKIS * 3), 3);
  m.frustumCulled = false;
  return m;
}

export function carMesh(count) {
  const g = T.mergeGeometries([box(2, 0.9, 4.6, '#ffffff', 0, 0.4, 0), box(1.8, 0.8, 2.6, '#1c252c', 0, 1.3, -0.3), box(1.7, 0.15, 2.5, SNOW, 0, 2.1, -0.3)]);
  const m = new T.InstancedMesh(g, solid, count), rnd = rng(9), paint = ['#c4cbd1', '#22292e', '#8b1d1d', '#1f3f66', '#f1f3f4', '#59656e', '#2d5a49'];
  for (let i = 0; i < count; i++) m.setColorAt(i, new T.Color(paint[(rnd() * paint.length) | 0]));
  m.castShadow = true; m.frustumCulled = false;
  return m;
}

let cat;
export function catModel() {
  const g = new T.Group();
  cat ||= snowcat('#d8301c').build(1.35);
  const body = cat.clone();
  const lamps = new T.Mesh(box(2.6, 0.4, 0.2, '#ffffff', 0, 4.3, 2.3), new T.MeshBasicMaterial({ color: '#fff3d0' }));
  // Headlight spill, laid on the snow in front.
  const beam = new T.Mesh(new T.CircleGeometry(26, 20, -0.42, 0.84).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2).translate(0, 1.2, 5),
    new T.MeshBasicMaterial({ color: '#ffd890', vertexColors: true, transparent: true, opacity: 0.6, blending: T.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 }));
  const n = beam.geometry.attributes.position.count, fade = new Float32Array(n * 3);
  fade.fill(1, 0, 3);                // bright at the lamps, nothing at the rim
  beam.geometry.setAttribute('color', new T.BufferAttribute(fade, 3));
  g.add(body, lamps, beam);
  g.scale.setScalar(1.7);
  return g;
}

// ------------------------------------------------------------ events
/** @private A small stand full of people in bright jackets, in two halves that take turns to jump. */
function stand(x, z, yaw, seats = 60) {
  const g = new T.Group(), body = [], fans = [[], []];
  for (let r = 0; r < 5; r++) body.push(box(24, 1 + r * 1.1, 1.8, r % 2 ? '#8f989d' : '#aeb7bb', 0, 0, -r * 1.8));
  body.push(box(25, 1.4, 0.3, '#d93f12', 0, 0, 1.1));
  for (let i = 0; i < seats; i++) { const r = i % 5, fx = ((i / 5 | 0) + 0.5) / (seats / 5) * 23 - 11.5; fans[i % 2].push(box(0.9, 1.6, 0.8, JACKETS[(i * 7) % JACKETS.length], fx, 1 + r * 1.1, -r * 1.8), box(0.6, 0.6, 0.6, '#e8c3a4', fx, 2.6 + r * 1.1, -r * 1.8)); }
  g.add(new T.Mesh(T.mergeGeometries(body), solid));
  g.userData.fans = fans.map((f) => { const m = new T.Mesh(T.mergeGeometries(f), solid); g.add(m); return m; });
  g.position.set(x, heightAt(x, z), z); g.rotation.y = yaw;
  g.traverse((m) => { m.castShadow = m.isMesh; });
  return g;
}
/** @private A full house for a stand the player built. */
function fansIn(b) {
  const d = specOf(b), rows = d.rows[b.level - 1], wide = d.wide[b.level - 1], g = new T.Group(), sets = [[], []];
  for (let r = 0; r < rows; r++) for (let x = -wide / 2 + 0.9, i = 0; x < wide / 2 - 0.4; x += 1.5, i++) { const y = 1 + r * 1.1, z = (rows * 0.9) - r * 1.8; sets[(i + r) % 2].push(box(0.9, 1.6, 0.8, JACKETS[(i * 7 + r * 3) % JACKETS.length], x, y, z), box(0.6, 0.6, 0.6, '#e8c3a4', x, y + 1.6, z)); }
  g.userData.fans = sets.map((f) => { const m = new T.Mesh(T.mergeGeometries(f), solid); g.add(m); return m; });
  g.position.set(b.x, heightAt(b.x, b.z), b.z); g.rotation.y = b.rot;
  return g;
}
/** @private An arch across a run, with a banner. */
function arch(t, i, color) {
  const [x, z] = t.line[i], [bx, bz] = t.line[Math.min(t.line.length - 1, i + 1)], [ax, az] = t.line[Math.max(0, i - 1)], w = t.width * 0.8;
  const m = new T.Mesh(T.mergeGeometries([box(1.2, 11, 1.2, color, -w / 2, -1, 0), box(1.2, 11, 1.2, color, w / 2, -1, 0), box(w + 1.2, 3, 1.4, color, 0, 8, 0), box(w * 0.7, 1.4, 1.6, '#ffffff', 0, 8.8, 0)]), solid);
  m.position.set(x, heightAt(x, z), z); m.rotation.y = Math.atan2(bx - ax, bz - az); m.castShadow = true;
  return m;
}
// Everything put up for an event: gates and arches on a race run, stands where the action is, or a stage in the village.
export function eventModel(v, plaza, stands) {
  const g = new T.Group(), fans = [], t = v.trail, add = (m) => { g.add(m); fans.push(...(m.userData.fans || [])); };
  for (const b of stands) add(fansIn(b));
  if (v.kind === 'concert') {
    const cos = Math.cos(plaza.rot), sin = Math.sin(plaza.rot), out = (a, b) => [plaza.x + a * cos + b * sin, plaza.z - a * sin + b * cos], [x, z] = out(-34, -6), y = heightAt(x, z), s = new T.Mesh(T.mergeGeometries([box(18, 2, 10, '#22282c', 0, 0, 0), box(19, 1, 11, '#123f36', 0, 12, 0), ...[-8.5, 8.5].flatMap((q) => [box(0.6, 12, 0.6, STEEL, q, 0, 4.5), box(0.6, 12, 0.6, STEEL, q, 0, -4.5), box(3, 7, 3, '#15191c', q, 2, 2)]), box(14, 6, 0.4, '#d93f12', 0, 4, -4.4)]), solid);
    s.position.set(x, y, z); s.rotation.y = plaza.rot; g.add(s);
    const lights = new T.Mesh(T.mergeGeometries([-6, -2, 2, 6].map((q) => box(1.4, 0.8, 0.8, GLASS, q, 11, 4))), windows); lights.position.copy(s.position); lights.rotation.y = plaza.rot; g.add(lights);
    if (!stands.length) for (const o of [-13, 13]) add(stand(...out(o - 34, 18), Math.PI + plaza.rot, 60));
  } else {
    const last = t.line.length - 1, spot = (i, side) => { const [x, z] = t.line[i], [bx, bz] = t.line[Math.min(last, i + 1)], l = Math.hypot(bx - x, bz - z) || 1, nx = (bz - z) / l, nz = -(bx - x) / l, d = t.width / 2 + 9; return [x + nx * d * side, z + nz * d * side, Math.atan2(-nx * side, -nz * side)]; };
    if (v.kind !== 'torch') { g.add(arch(t, 1, '#1467c8'), arch(t, Math.max(2, last - 3), '#d93f12')); if (!stands.length) { add(stand(...spot(Math.max(0, last - 6), 1), 80)); add(stand(...spot(Math.max(0, last - 7), -1), 80)); } }
    if (v.kind === 'race') {
      const gates = [];
      for (let i = 5, n = 0; i < last - 5; i += 6, n++) { const [x, z] = t.line[i], [bx, bz] = t.line[i + 1], l = Math.hypot(bx - x, bz - z) || 1, o = (n % 2 ? 1 : -1) * t.width * 0.24; for (const q of [-2.5, 2.5]) { const px = x + (bz - z) / l * (o + q), pz = z - (bx - x) / l * (o + q), y = heightAt(px, pz); gates.push(box(0.35, 4.4, 0.35, n % 2 ? '#1467c8' : '#d8182c', px, y, pz)); } const px = x + (bz - z) / l * o, pz = z - (bx - x) / l * o; gates.push(box(5, 1.5, 0.2, n % 2 ? '#1467c8' : '#d8182c', px, heightAt(px, pz) + 2.7, pz, Math.atan2(bx - x, bz - z))); }
      if (gates.length) g.add(new T.Mesh(T.mergeGeometries(gates), solid));
    }
    if (v.kind === 'park' && t.feats.length && !stands.length) { const top = t.feats.reduce((a, b) => (b.hard > a.hard ? b : a)), i = Math.max(1, t.dist.findIndex((d) => d > top.at + 12)); add(stand(...spot(i, 1), 80)); }
  }
  if (v.night) g.add(floodlights(t));
  if (v.kind === 'torch') {
    g.userData.torches = Array.from({ length: v.field }, () => { const m = new T.Mesh(new T.ConeGeometry(1.1, 3.8, 6), new T.MeshBasicMaterial({ color: '#ffc44d', toneMapped: false })), halo = new T.Mesh(new T.SphereGeometry(4, 10, 8), new T.MeshBasicMaterial({ color: '#ff8a2a', transparent: true, opacity: 0.4, depthWrite: false, toneMapped: false })); m.add(halo); m.visible = false; g.add(m); return m; });
  }
  g.userData.fans = fans;
  return g;
}
// The flame that stays in the village after the Mountain Games.
export function flameModel() {
  const g = new T.Group(), body = new T.Mesh(T.mergeGeometries([box(7, 1, 7, STONE, 0, 0, 0), box(1.4, 14, 1.4, '#c9d2d6', 0, 0, 0), part(new T.CylinderGeometry(3.4, 1.2, 3, 12), '#c9d2d6', 0, 15, 0)]), solid), fire = new T.Mesh(new T.ConeGeometry(2.6, 7, 9), new T.MeshBasicMaterial({ color: '#ff9a3d', toneMapped: false }));
  fire.position.y = 19.5; body.castShadow = true; g.scale.setScalar(1.4);
  g.add(body, fire);
  return g;
}
