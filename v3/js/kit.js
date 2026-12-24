// A parts box for the detailed models you see up close: beveled blocks, tubes, wheels, windows, and roofs with real snow on them.
import * as T from '../vendor/three.js';
import { clamp, lerp, smooth, rng } from './terrain.js';
import { solid } from './models.js';
export { clamp, lerp, smooth, rng };

const std = (o) => new T.MeshStandardMaterial({ vertexColors: true, ...o }), metal = std({ roughness: 0.4, metalness: 0.65 });
const lamp = std({ roughness: 0.4, emissive: '#ffe3b0', emissiveIntensity: 0.15 }), glass = std({ roughness: 0.08, metalness: 0.35, transparent: true, opacity: 0.36, side: T.DoubleSide, depthWrite: false });
export const panes = std({ roughness: 0.12, metalness: 0.4, emissive: '#ffb765', emissiveIntensity: 0 });
// Few materials, so few draws. Everything painted, wooden or snowy shares one with the simple models.
const MAT = { steel: metal, dark: metal, glass, win: panes, lamp, fire: std({ roughness: 1, emissive: '#ff5a0a', emissiveIntensity: 1 }) };
// A plain sky and snow for metal and glass to reflect.
export function kitSky(renderer) {
  const s = new T.Scene(), ball = new T.SphereGeometry(50, 16, 12), p = ball.attributes.position, c = [], hi = new T.Color('#5b95d6'), low = new T.Color('#e6eef6'), snow = new T.Color('#cfd8e2');
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 50, k = y < 0 ? snow : low.clone().lerp(hi, y ** 0.6); c.push(k.r, k.g, k.b); }
  ball.setAttribute('color', new T.Float32BufferAttribute(c, 3)); s.add(new T.Mesh(ball, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide })));
  const map = new T.PMREMGenerator(renderer).fromScene(s, 0.02).texture; for (const m of [metal, glass, panes]) m.envMap = map;
}
export function kitLight(night) { for (const m of [metal, glass, panes]) m.envMapIntensity = 0.9 - night * 0.75; lamp.emissiveIntensity = 0.15 + night * 2.2; panes.emissiveIntensity = night * 1.1; }
export const PHONE = Math.min(innerWidth, innerHeight) < 600;
const V = (a) => new T.Vector3(...a), tone = new T.Color();

// A block with its edges cut off, so every corner catches some light.
function bevel(w, h, d, b) {
  if (PHONE || Math.max(w, h, d) < 0.5) return new T.BoxGeometry(w, h, d);
  const H = [w / 2, h / 2, d / 2], p = [], tri = (...q) => { const n = V(q[1]).sub(V(q[0])).cross(V(q[2]).sub(V(q[0]))), m = V(q[0]).add(V(q[1])).add(V(q[2])); if (n.dot(m) < 0) [q[1], q[2]] = [q[2], q[1]]; p.push(...q.flat()); }, quad = (a, c, e, f) => { tri(a, c, e); tri(a, e, f); };
  const at = (k, s) => s.map((v, i) => v * (H[i] - (i === k ? 0 : b)));
  for (let k = 0; k < 3; k++) { const i = (k + 1) % 3, j = (k + 2) % 3, S = (a, c, e) => { const s = []; s[k] = a; s[i] = c; s[j] = e; return s; };
    for (const a of [-1, 1]) { quad(at(k, S(a, -1, -1)), at(k, S(a, 1, -1)), at(k, S(a, 1, 1)), at(k, S(a, -1, 1))); for (const c of [-1, 1]) quad(at(k, S(a, c, -1)), at(k, S(a, c, 1)), at(i, S(a, c, 1)), at(i, S(a, c, -1))); } }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(at(0, [x, y, z]), at(1, [x, y, z]), at(2, [x, y, z]));
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g;
}

// Softens the joins between faces that meet at a shallow angle, so curves look round and corners stay sharp.
function round(g, limit = 0.72) {
  if (g.index) g = g.toNonIndexed(); g.computeVertexNormals(); const p = g.attributes.position, n = g.attributes.normal, near = new Map(), out = new Float32Array(p.count * 3), key = (i) => `${Math.round(p.getX(i) * 500)},${Math.round(p.getY(i) * 500)},${Math.round(p.getZ(i) * 500)}`;
  for (let i = 0; i < p.count; i++) { const k = key(i); near.has(k) ? near.get(k).push(i) : near.set(k, [i]); }
  for (let i = 0; i < p.count; i++) { let x = 0, y = 0, z = 0; for (const j of near.get(key(i))) if (n.getX(i) * n.getX(j) + n.getY(i) * n.getY(j) + n.getZ(i) * n.getZ(j) > limit) { x += n.getX(j); y += n.getY(j); z += n.getZ(j); } const l = Math.hypot(x, y, z) || 1; out.set([x / l, y / l, z / l], i * 3); } g.setAttribute('normal', new T.BufferAttribute(out, 3)); return g;
}

export class Kit {
  constructor() { this.parts = {}; this.at_ = new T.Matrix4(); this.extra = []; }
  // Runs `fn` with everything it adds moved to a spot and turned.
  at(x, y, z, turn, fn) { const was = this.at_.clone(), r = Array.isArray(turn) ? turn : [0, turn || 0, 0]; this.at_.multiply(new T.Matrix4().compose(V([x, y, z]), new T.Quaternion().setFromEuler(new T.Euler(...r, 'YXZ')), V([1, 1, 1]))); fn(); this.at_ = was; return this; }
  add(g, x, y, z, color, o = {}) {
    if (g.index) g = g.toNonIndexed(); if (o.flip) { const p = g.attributes.position.array, n = g.attributes.normal.array; for (let i = 0; i < p.length; i += 9) for (let k = 3; k < 6; k++) [p[i + k], p[i + k + 3]] = [p[i + k + 3], p[i + k]], [n[i + k], n[i + k + 3]] = [n[i + k + 3], n[i + k]]; for (let i = 0; i < n.length; i++) n[i] = -n[i]; } for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.applyMatrix4(new T.Matrix4().compose(V([x, y, z]), new T.Quaternion().setFromEuler(new T.Euler(...(o.r || [0, 0, 0]), 'YXZ')), V([1, 1, 1]))).applyMatrix4(this.at_);
    const n = g.attributes.position.count, c = new Float32Array(n * 3); tone.set(color); for (let i = 0; i < n; i++) { c[i * 3] = tone.r; c[i * 3 + 1] = tone.g; c[i * 3 + 2] = tone.b; } g.setAttribute('color', new T.BufferAttribute(c, 3)); (this.parts[MAT[o.m] ? o.m : 'solid'] ||= []).push(g); return this;
  }
  box(w, h, d, x, y, z, c, o = {}) { return this.add(o.b ? bevel(w, h, d, Math.min(o.b, w / 2.1, h / 2.1, d / 2.1)) : new T.BoxGeometry(w, h, d), x, y, z, c, o); }
  cyl(r, h, x, y, z, c, o = {}) { return this.add(new T.CylinderGeometry(o.top ?? r, r, h, Math.min(o.s || 14, PHONE ? 8 : 18), 1, !!o.open), x, y, z, c, o); }
  // A wheel or roller lying along x.
  wheel(r, w, x, y, z, c, o = {}) { return this.cyl(r, w, x, y, z, c, { s: 18, ...o, r: [0, 0, Math.PI / 2] }); }
  ball(r, x, y, z, c, o = {}) { return this.add(new T.SphereGeometry(r, o.s || (PHONE ? 6 : 10), Math.min(8, Math.ceil((o.s || 12) * 0.6))), x, y, z, c, o); }
  bar(a, b, r, c, o = {}) { const p = V(a), q = V(b), d = q.clone().sub(p), g = new T.CylinderGeometry(o.top ?? r, r, d.length(), o.s || 7); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(V([0, 1, 0]), d.normalize())); p.add(q).multiplyScalar(0.5); return this.add(g, p.x, p.y, p.z, c, o); }
  tube(pts, r, c, o = {}) { return this.add(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(V), !!o.loop, 'catmullrom', o.t ?? 0.5), o.n || pts.length * 6, r, o.s || 8, !!o.loop), 0, 0, 0, c, o); }
  ring(r, t, x, y, z, c, o = {}) { return this.add(new T.TorusGeometry(r, t, o.s || 6, o.n || 28), x, y, z, c, o); }
  // A side outline, given as [z, y] points, stretched across x.
  prof(pts, w, x, y, z, c, o = {}) { let g = new T.ExtrudeGeometry(new T.Shape(pts.map(([u, v]) => new T.Vector2(u, v))), { depth: w, bevelEnabled: !!o.b, bevelSize: o.b || 0, bevelThickness: o.b || 0, bevelSegments: 3 }); g.rotateY(-Math.PI / 2); g.translate(w / 2, 0, 0); if (o.b) g = round(g); return this.add(g, x, y, z, c, o); }
  rail(a, b, h, c, o = {}) { const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / (o.gap || 1.4))), p = (t, y) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t) + y, lerp(a[2], b[2], t)]; for (let i = 0; i <= n; i++) this.bar(p(i / n, 0), p(i / n, h), 0.035, c, { m: o.m || 'steel', s: 6 }); for (const y of o.at || [h, h * 0.52]) this.bar(p(0, y), p(1, y), 0.03, c, { m: o.m || 'steel', s: 6 }); return this; }
  ladder(x, y, z, h, c, ry = 0) { return this.at(x, y, z, ry, () => { for (const s of [-0.2, 0.2]) this.bar([s, 0, 0], [s, h, 0], 0.025, c, { m: 'steel', s: 5 }); for (let i = 0.3; i < h; i += 0.34) this.bar([-0.2, i, 0], [0.2, i, 0], 0.018, c, { m: 'steel', s: 5 }); }); }
  // Snow lying on a sloped rectangle: thick in the middle, uneven and rounded at the edges.
  snow(o, u, v, up, thick, seed = 1, cover = 1) {
    const r = rng(seed), O = V(o), U = V(u), W = V(v), N = V(up).normalize(), nu = Math.max(4, Math.min(44, Math.round(U.length() / 0.55))), nv = Math.max(3, Math.min(22, Math.round(W.length() / 0.55))), wob = Array.from({ length: 8 }, () => [r() * 6.3, 0.35 + r() * 1.5, r()]), g = new T.PlaneGeometry(1, 1, nu, nv), p = g.attributes.position, q = new T.Vector3(), edge = (s) => wob.reduce((a, [f, k, w]) => a + Math.sin(s * k + f) * w, 0) / 8;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { let a = i / nu, b = j / nv; const low = cover + edge(a * U.length()) * 0.11 * (cover < 1 ? 1 : 0.15); b *= Math.min(1, low); const e = Math.min(a, 1 - a) * U.length(), f = Math.min(b, Math.min(1, low) - b) * W.length(), t = Math.sqrt(clamp(Math.min(e, f) / 0.32, 0, 1)) * thick * (0.85 + 0.3 * edge(a * 9 + b * 7)); q.copy(O).addScaledVector(U, a).addScaledVector(W, b).addScaledVector(N, t - 0.02); p.setXYZ(j * (nu + 1) + i, q.x, q.y, q.z); }
    g.computeVertexNormals(); const mid = ((nv >> 1) * (nu + 1) + (nu >> 1)) * 3; if (V([g.attributes.normal.array[mid], g.attributes.normal.array[mid + 1], g.attributes.normal.array[mid + 2]]).dot(N) < 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]]; g.computeVertexNormals(); }
    return this.add(g, 0, 0, 0, '#f4f8fd', { m: 'snow' });
  }
  flat(w, d, x, y, z, t = 0.22, seed = 1) { return this.snow([x - w / 2, y, z + d / 2], [w, 0, 0], [0, 0, -d], [0, 1, 0], t, seed); }
  sign(text, w, h, x, y, z, ry, bg = '#123f36', fg = '#ffffff') { this.extra.push([signMesh(text, w, h, bg, fg), new T.Matrix4().multiplyMatrices(this.at_, new T.Matrix4().makeRotationY(ry || 0).setPosition(x, y, z))]); return this; }
  // Adds everything another box of parts holds, moved to a spot and turned.
  take(K, x, y, z, turn = 0) { this.at(x, y, z, turn, () => { for (const m in K.parts) for (const g of K.parts[m]) (this.parts[m] ||= []).push(g.applyMatrix4(this.at_)); for (const [e, m] of K.extra) this.extra.push([e, new T.Matrix4().multiplyMatrices(this.at_, m)]); }); return this; }
  // One shape for each material, at the game's scale.
  geos(sx = 1, sy = sx, sz = sx) { return Object.entries(this.parts).map(([m, list]) => { const g = T.mergeGeometries(list).scale(sx, sy, sz); g.userData.shared = true; return [g, MAT[m] || solid]; }); }
  build(s = 1) { const o = new T.Group(); for (const [g, m] of this.geos(s)) { const e = new T.Mesh(g, m); e.castShadow = m !== glass; e.receiveShadow = true; o.add(e); } for (const [e, m] of this.extra) { e.applyMatrix4(new T.Matrix4().makeScale(s, s, s).multiply(m)); e.geometry.userData.shared = true; o.add(e); } return o; }
}

export function signMesh(text, w, h, bg, fg) {
  const c = document.createElement('canvas'); c.height = 128; c.width = Math.min(2048, Math.round(128 * w / h)); const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, c.width, 128); g.fillStyle = fg; let s = 84; do g.font = `800 ${s -= 4}px Overpass, "Helvetica Neue", Arial, sans-serif`; while (g.measureText(text).width > c.width * 0.88 && s > 16); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, c.width / 2, 70);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: t, roughness: 0.6 })); return m;
}
