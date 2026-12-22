// Things you can see: buildings, lifts, chairs, skiers, cars and snowcats, all built from simple shapes.
import * as T from '../vendor/three.js';
import { heightAt, rng } from './terrain.js';
import { LIFTS, BUILDINGS } from './data.js';

const SNOW = '#eef3f8', TIMBER = '#7a4f33', DARK = '#3b2a20', STONE = '#6f6c6a', PLASTER = '#d9cdbb', STEEL = '#59656e', GLASS = '#24343f';

const JACKETS = ['#e8481c', '#1467c8', '#f3b51b', '#1e9e6a', '#d2246a', '#6b3fa0', '#17a2b8', '#f2f4f5', '#b81e2d', '#ff7f2a'];

export const solid = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
export const windows = new T.MeshStandardMaterial({ color: '#33424d', roughness: 0.25, metalness: 0.2, emissive: '#ffb45e', emissiveIntensity: 0 });

/** @private Colour a shape and move it into place. */
function part(g, color, x = 0, y = 0, z = 0, ry = 0) {
  g = g.index ? g.toNonIndexed() : g;
  g.deleteAttribute('uv');
  const c = new T.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new T.BufferAttribute(a, 3));
  return g.rotateY(ry).translate(x, y, z);
}
/** @private A box standing on y. */
const box = (w, h, d, color, x, y, z, ry) => part(new T.BoxGeometry(w, h, d), color, x, y + h / 2, z, ry);

/** @private A triangular prism: the end wall of a gable, or a whole roof. The ridge runs along x. */
function prism(len, rise, span, color, x, y, z, ry) {
  const s = new T.Shape([new T.Vector2(-span / 2, 0), new T.Vector2(span / 2, 0), new T.Vector2(0, rise)]);
  return part(new T.ExtrudeGeometry(s, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2).rotateY(Math.PI / 2), color, x, y, z, ry);
}

/** @private A gabled wing: stone base, walls, timber gable, thick snow on an overhanging roof, rows of windows. */
function wing(o, w, d, floors, x = 0, z = 0, ry = 0, wall = TIMBER) {
  const h = floors * 3.3 + 1.2, rise = d * 0.42, body = [], glass = [];
  body.push(box(w + 0.8, 1.6, d + 0.8, STONE, 0, -0.6, 0), box(w, h, d, wall, 0, 0.6, 0));
  body.push(prism(w, rise, d, DARK, 0, h + 0.6, 0));
  // Roof: a dark deck with the snow lying on it, both hanging past the walls.
  body.push(prism(w + 3, rise * 1.16, d + 3.6, DARK, 0, h - 0.15, 0), prism(w + 2.4, rise * 1.16, d + 3, SNOW, 0, h + 0.75, 0));
  for (let f = 0; f < floors; f++) {
    const y = 1.7 + f * 3.3, n = Math.max(2, Math.floor(w / 4));
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) glass.push(box(1.7, 1.7, 0.2, GLASS, (i + 0.5) / n * w - w / 2, y, s * (d / 2 + 0.05)));
    const m = Math.max(1, Math.floor(d / 5));
    for (let i = 0; i < m; i++) for (const s of [-1, 1]) glass.push(box(0.2, 1.7, 1.7, GLASS, s * (w / 2 + 0.05), y, (i + 0.5) / m * d - d / 2));
    if (f) for (const s of [-1, 1]) body.push(box(w * 0.92, 0.25, 1.5, DARK, 0, f * 3.3 + 0.7, s * (d / 2 + 0.7)));
  }
  for (const g of body) o.body.push(g.rotateY(ry).translate(x, 0, z));
  for (const g of glass) o.glass.push(g.rotateY(ry).translate(x, 0, z));
}

// Each type's shell. `r` is the pad that gets graded beneath it. Fronts face +z.
const SHELLS = {
  lodge(o) {
    wing(o, 34, 16, 2); wing(o, 14, 15, 2, 0, 5, Math.PI / 2);
    o.body.push(box(30, 0.5, 9, DARK, 0, 0.6, -12.5), box(2.6, 14, 2.6, STONE, -11, 0, -2));
    o.glass.push(prism(0.3, 4.6, 9, GLASS, 0, 8, 12.4, Math.PI / 2));
    for (let i = 0; i < 6; i++) o.body.push(box(2, 0.9, 2, TIMBER, -12 + i * 4.8, 1.1, -12.5));
  },
  school(o) { wing(o, 20, 11, 1, 0, 0, 0, '#a83c2b'); wing(o, 8, 9, 1, 11, 3, Math.PI / 2, '#a83c2b'); },
  restaurant(o) {
    wing(o, 22, 13, 2, 0, 0, 0, PLASTER); o.body.push(box(20, 0.5, 9, DARK, 0, 0.5, 10), box(2, 12, 2, STONE, 7, 0, 0));
    for (let i = 0; i < 4; i++) o.body.push(part(new T.ConeGeometry(2.1, 1.1, 8), i % 2 ? '#d8472b' : SNOW, -7.5 + i * 5, 4, 10.5), box(0.15, 3, 0.15, DARK, -7.5 + i * 5, 0.8, 10.5));
  },
  hotel(o) {
    wing(o, 46, 17, 5, 0, 0, 0, PLASTER); wing(o, 34, 16, 4, -19, 13, Math.PI / 2); wing(o, 34, 16, 4, 19, 13, Math.PI / 2);
    o.body.push(box(12, 0.6, 9, DARK, 0, 4.6, 12), box(0.7, 4.6, 0.7, STONE, -5, 0, 15.5), box(0.7, 4.6, 0.7, STONE, 5, 0, 15.5), box(3, 28, 3, STONE, 10, 0, -2));
  },
  peak(o) {
    wing(o, 30, 15, 1, 0, 0, 0, STONE); wing(o, 16, 14, 2, 0, 4, Math.PI / 2);
    o.body.push(box(36, 0.5, 12, DARK, 0, 0.5, 13)); o.glass.push(prism(0.3, 5, 11, GLASS, 0, 8, 12.3, Math.PI / 2), box(12, 4, 0.3, GLASS, 0, 2, 12.2));
  },
  chalet(o) { wing(o, 13, 10, 2, 0, 0, 0, TIMBER); o.body.push(box(1.6, 11, 1.6, STONE, 4, 0, -2), box(11, 0.4, 3, DARK, 0, 0.5, 6.4)); },
  rack(o) { for (const z of [-3, 0, 3]) rail(o, 0, z, 15); },
  parking(o) { o.body.push(box(4, 3, 6, TIMBER, -53, 0, 0), box(4.8, 0.6, 6.8, SNOW, -53, 3, 0)); }
};
/** @private A bar on posts for skis to lean against. */
function rail(o, x, z, long) { o.body.push(box(long, 0.35, 0.35, TIMBER, x, 2, z)); for (const s of [-0.48, 0, 0.48]) o.body.push(box(0.35, 2.2, 0.35, TIMBER, x + long * s, 0, z)); }
const shellCache = {};

export function buildingModel(type) {
  if (!shellCache[type]) {
    const o = { body: [], glass: [] };
    SHELLS[type](o);
    if (BUILDINGS[type]?.rack && type !== 'rack') rail(o, 10, BUILDINGS[type].r * 0.7 + 2, 9);
    shellCache[type] = { body: T.mergeGeometries(o.body), glass: o.glass.length && T.mergeGeometries(o.glass) };
  }
  const g = new T.Group(), { body, glass } = shellCache[type];
  for (const q of [body, glass]) if (q) q.userData.shared = true;
  for (const m of [new T.Mesh(body, solid), glass && new T.Mesh(glass, windows)]) if (m) { m.castShadow = m.receiveShadow = true; g.add(m); }
  return g;
}

// Plaza furniture: a fire pit and flags.
export function plazaModel(ground) {
  const p = [box(6, 0.9, 6, STONE, 0, 0, 0, 0.4), box(4.4, 0.3, 4.4, '#2a1a12', 0, 0.8, 0, 0.4)];
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; p.push(box(4, 0.9, 1.2, TIMBER, Math.sin(a) * 8.5, 0, Math.cos(a) * 8.5, a)); }
  for (let i = 0; i < 6; i++) { const x = -50 + i * 20; p.push(box(0.3, 13, 0.3, STEEL, x, 0, 34), box(0.15, 4.5, 2.2, i % 2 ? '#d93f12' : '#123f36', x, 8, 35.2)); }
  const g = new T.Group(), body = new T.Mesh(T.mergeGeometries(p), solid);
  body.castShadow = body.receiveShadow = true;
  const fire = new T.Mesh(new T.ConeGeometry(1.7, 3.4, 7), new T.MeshBasicMaterial({ color: '#ff9a3d' }));
  fire.position.y = 2.6;
  g.add(body, fire); g.position.set(ground.x, ground.y, ground.z);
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

/** @private */
function chairGeometry(type) {
  if (type === 'gondola') return T.mergeGeometries([box(0.2, 2.6, 0.2, STEEL, 0, -2.6, 0), box(3, 2.9, 3.4, '#c9361f', 0, -5.5, 0), box(3.06, 1.3, 3.0, GLASS, 0, -4.4, 0), box(2.7, 1.3, 3.46, GLASS, 0, -4.4, 0), box(3.2, 0.25, 3.6, SNOW, 0, -2.6, 0)]);
  if (type === 'tram') return T.mergeGeometries([box(0.5, 3.4, 0.5, STEEL, 0, -3.4, 0), box(5.6, 5, 10, '#c9361f', 0, -8.6, 0), box(5.7, 2, 9.2, GLASS, 0, -6.6, 0), box(4.8, 2, 10.1, GLASS, 0, -6.6, 0), box(5.8, 0.4, 10.2, SNOW, 0, -3.6, 0)]);
  if (type === 'carpet') return box(2.7, 0.08, 0.5, '#4d5963', 0, -0.68, 0);
  if (type === 'rope') return box(1.3, 0.22, 0.22, '#d93f12', 0.3, -0.1, 0);
  const w = LIFTS[type].seats * 1.25 + 0.4;
  return T.mergeGeometries([box(0.16, 3, 0.16, STEEL, 0, -3, 0), box(w, 0.2, 0.2, STEEL, 0, -3.1, 0), box(w, 1.5, 0.18, '#2c3a44', 0, -4.6, -0.7), box(w, 0.2, 1.4, '#2c3a44', 0, -4.7, 0), box(0.14, 1.6, 0.14, STEEL, -w / 2, -4.6, -0.4), box(0.14, 1.6, 0.14, STEEL, w / 2, -4.6, -0.4)]);
}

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
  } else for (const s of [-1, 1]) g.add(new T.Line(new T.BufferGeometry().setFromPoints(lift.rope.map((q) => new T.Vector3(q[0] + lift.nx * 1.5 * s, q[1], q[2] + lift.nz * 1.5 * s))), new T.LineBasicMaterial({ color: '#2a3238' })));
  lift.mesh = new T.InstancedMesh(chairGeometry(lift.type), solid, lift.chairs.length);
  lift.mesh.frustumCulled = false;
  g.add(lift.mesh);
  return g;
}

// A lift's fixed parts. `lift` carries its line, tower spots and rope heights, worked out by the network.
export function liftModel(lift) {
  const def = LIFTS[lift.type], g = new T.Group(), parts = [], big = !!def.cabin, arm = lift.gauge;
  if (def.surface) return surfaceModel(lift, def);
  const yaw = Math.atan2(lift.dx, lift.dz);
  for (const t of lift.towers) {
    const h = t.top - t.ground, tube = new T.CylinderGeometry(big ? 0.7 : 0.45, big ? 1.1 : 0.7, h + 3, 8);
    parts.push(part(tube, STEEL, t.x, t.ground + h / 2 - 1.5, t.z), part(new T.BoxGeometry(arm * 2 + 2, 0.6, 0.7), STEEL, t.x, t.top + 0.4, t.z, yaw));
    for (const s of [-1, 1]) parts.push(part(new T.BoxGeometry(0.5, 0.5, 4), '#22292e', t.x + lift.nx * arm * s, t.top - 0.1, t.z + lift.nz * arm * s, yaw));
  }
  for (const [end, x, z] of [[0, lift.x0, lift.z0], [1, lift.x1, lift.z1]]) {
    const y = lift.ends[end], back = end ? 1 : -1, fast = big || !!def.slow, deck = lift.deck;
    const at = (gm, c, along, up) => parts.push(part(gm, c, x + lift.dx * along, y + up, z + lift.dz * along, yaw));
    at(new T.CylinderGeometry(arm, arm, 0.4, 20), '#22292e', back * 1, deck);
    at(new T.BoxGeometry(2.4, deck, 2.6), STEEL, back * 1, deck / 2 - 0.2);
    if (fast) { at(new T.BoxGeometry(arm * 2 + 5, 3.2, big ? 24 : 17), big ? '#c9361f' : '#1d5a4c', back * 5, deck + 1.8); at(new T.BoxGeometry(arm * 2 + 5.6, 0.7, big ? 24.6 : 17.6), SNOW, back * 5, deck + 3.8); }
    at(new T.BoxGeometry(3.4, 3, 3), TIMBER, back * 14, 1.4); at(new T.BoxGeometry(4.2, 0.5, 3.8), SNOW, back * 14, 3.1);
  }
  const body = new T.Mesh(T.mergeGeometries(parts), solid);
  body.castShadow = body.receiveShadow = true; body.frustumCulled = false;
  g.add(body);
  for (const s of [-1, 1]) {
    const pts = lift.rope.map((p) => new T.Vector3(p[0] + lift.nx * arm * s, p[1], p[2] + lift.nz * arm * s));
    g.add(new T.Line(new T.BufferGeometry().setFromPoints(pts), new T.LineBasicMaterial({ color: '#2a3238' })));
  }
  lift.mesh = new T.InstancedMesh(chairGeometry(lift.type), solid, lift.chairs.length);
  lift.mesh.castShadow = true; lift.mesh.frustumCulled = false;
  g.add(lift.mesh);
  return g;
}

export const JACKET_COLORS = JACKETS.map((c) => new T.Color(c));
export const FLEET = 1100;           // most skier figures drawn at once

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

export function catModel() {
  const g = new T.Group();
  const body = new T.Mesh(T.mergeGeometries([box(4.4, 1.6, 8, '#1c2226', 0, 0, 0), box(3.8, 1.2, 7, '#d8301c', 0, 1.6, -0.4), box(3.4, 2.2, 3, GLASS, 0, 2.6, 1), box(7.5, 1.6, 0.6, '#d8301c', 0, 0.2, 6), box(6.5, 0.9, 2, '#1c2226', 0, 0.2, -5.4)]), solid);
  const lamps = new T.Mesh(box(3.2, 0.5, 0.3, '#ffffff', 0, 4.8, 2.6), new T.MeshBasicMaterial({ color: '#fff3d0' }));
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
