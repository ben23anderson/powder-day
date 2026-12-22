// Flat coloured strips laid over the snow, for selections, sketches and drags.
import * as T from '../vendor/three.js';
import { heightAt } from './terrain.js';

export function ribbon(line, width, colorAt, lift = 1.6) {
  const p = [], c = [], idx = [], col = new T.Color();
  line.forEach(([x, z], i) => {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l;
    col.set(colorAt(i));
    for (const s of [-1, 1]) { const qx = x + nx * width / 2 * s, qz = z + nz * width / 2 * s; p.push(qx, heightAt(qx, qz) + lift, qz); c.push(col.r, col.g, col.b); }
    if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
  });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); g.setIndex(idx);
  return new T.Mesh(g, paint);
}
const paint = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false });

export const ring = (p, r) => Array.from({ length: 49 }, (_, i) => [p.x + Math.cos(i / 48 * 6.2832) * r, p.z + Math.sin(i / 48 * 6.2832) * r]);

// Empty a group and free what it was holding on the graphics card.
export function wipe(group) { group.traverse((m) => m.isMesh && m.material === paint && m.geometry.dispose()); group.clear(); }
