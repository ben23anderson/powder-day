// Where the village stands: which way it faces, which spots will do, and what the mountain above offers.
import { terrain, land, HALF, heightAt, peakAt, trailProfile } from './terrain.js';
import { rate, steepest } from './resort.js';
import { wayIn } from './roads.js';
import { PLAZA } from './data.js';

export function setSite(site) { const { x, z, rot } = site || { x: 0, z: 1e4, rot: 0 }; Object.assign(PLAZA, { x, z, rot }); }

// A spot given from the village square: `dx` to the right and `dz` back from the mountain, whichever way the village faces.
export function atBase(dx, dz) { const c = Math.cos(PLAZA.rot), s = Math.sin(PLAZA.rot); return [PLAZA.x + dx * c + dz * s, PLAZA.z - dx * s + dz * c]; }
// True for anything in the village, or behind it on the valley side.
export function inBase(x, z) { const ox = x - PLAZA.x, oz = z - PLAZA.z; return Math.hypot(ox, oz) < 700 && ox * Math.sin(PLAZA.rot) + oz * Math.cos(PLAZA.rot) > -192; }

// ------------------------------------------------------------ choosing a spot
/** @private How far the ground rises and falls across a round site. */
function unevenness(x, z, r) {
  let lo = 1e9, hi = -1e9;
  for (let i = 0; i < 24; i++) { const a = i / 12 * Math.PI, q = i % 2 ? r : r * 0.5, y = heightAt(x + Math.cos(a) * q, z + Math.sin(a) * q, terrain.raw); lo = Math.min(lo, y); hi = Math.max(hi, y); }
  return hi - lo;
}
/** @private The way up from a spot, and how high the best of it goes within a long lift ride. */
function above(x, z) {
  const y = heightAt(x, z, terrain.raw);
  let ux = 0, uz = 0, rise = 0;
  for (let i = 0; i < 16; i++) {
    const a = i / 8 * Math.PI, c = Math.cos(a), s = Math.sin(a);
    for (const d of [300, 600, 900]) {
      if (Math.max(Math.abs(x + c * d), Math.abs(z + s * d)) > HALF - 60) continue;
      const up = heightAt(x + c * d, z + s * d, terrain.raw) - y;
      if (up > 0) { ux += c * up; uz += s * up; }
      rise = Math.max(rise, up);
    }
  }
  return { rise, rot: Math.atan2(-ux, -uz) };
}

// Why a village can't go here, or an empty string if it can.
export function baseProblem(x, z) {
  if (Math.max(Math.abs(x), Math.abs(z)) > HALF - 260) return 'That’s too close to the edge of the map.';
  if (peakAt(x, z) === 0) return `${land.peakName} is too big for a first hill. Start beside a smaller peak and save up.`;
  if (unevenness(x, z, 85) > 34) return 'That’s too steep for a village. Try flatter ground.';
  if (above(x, z).rise < 110) return 'There isn’t enough mountain above that spot.';
  return '';
}

/** @private The flattest place for a parking lot, behind the village or beside it. */
function lotSpot() {
  let best = null, low = 1e9;
  for (let a = -110; a <= 110; a += 10) for (const d of [190, 230, 280]) {
    const [x, z] = atBase(Math.sin(a * Math.PI / 180) * d, Math.cos(a * Math.PI / 180) * d);
    if (Math.max(Math.abs(x), Math.abs(z)) > HALF - 90) continue;
    const bad = unevenness(x, z, 60) + d * 0.03 + Math.abs(a) * 0.03;
    if (bad < low) { low = bad; best = { type: 'parking', x: Math.round(x), z: Math.round(z), rot: PLAZA.rot }; }
  }
  return best;
}

// What a new village starts with: where it stands, and a road to it from the edge of the map. Everything else is built.
export function foundVillage(x, z) {
  const site = { x: Math.round(x), z: Math.round(z), rot: above(x, z).rot };
  setSite(site);
  site.road = wayIn(lotSpot());
  return { site, owned: [peakAt(x, z)] };
}

// The best spot on this mountain: flat, with a lot of skiing above it, and near the valley.
export function suggestBase() {
  let best = [0, 900], high = -1e9;
  for (let x = -1400; x <= 1400; x += 80) for (let z = -300; z <= 1480; z += 60) {
    if (baseProblem(x, z)) continue;
    // Steeper than about 30% on the first ride up scares off beginners, who are most of the first guests.
    const { rise, rot } = above(x, z), first = Math.max(...[250, 350, 450, 550, 650].map((d) => (heightAt(x - Math.sin(rot) * d, z - Math.cos(rot) * d, terrain.raw) - heightAt(x - Math.sin(rot) * (d - 150), z - Math.cos(rot) * (d - 150), terrain.raw)) / 150));
    const good = Math.min(320, rise) - 2.5 * unevenness(x, z, 85) - Math.abs(x) * 0.05 + z * 0.05 - Math.max(0, first - 0.3) * 1500 - [-0.6, 0, 0.6].reduce((n, a) => n + [400, 700].filter((d) => peakAt(x - Math.sin(rot + a) * d, z - Math.cos(rot + a) * d) !== peakAt(x, z)).length, 0) * 30;    // and away from a border
    if (good > high) { high = good; best = [x, z]; }
  }
  return best;
}

// ------------------------------------------------------------ what the mountain offers
// Ski the fall line from points all over the mountain and rate each run: the share that is green, blue and black.
export function offers() {
  const at = (x, z) => heightAt(x, z, terrain.raw), count = [0, 0, 0];
  for (let x = -1400; x <= 1400; x += 100) for (let z = -1200; z <= 700; z += 100) {
    const line = [[x, z]];
    for (let px = x, pz = z, dx = 0, dz = 0; line.length < 160;) {
      const gx = (at(px + 30, pz) - at(px - 30, pz)) / 60, gz = (at(px, pz + 30) - at(px, pz - 30)) / 60, s = Math.hypot(gx, gz);
      if (s < 0.05) break;
      dx = dx * 0.7 - gx / s * 0.3; dz = dz * 0.7 - gz / s * 0.3;
      const n = Math.hypot(dx, dz) || 1;
      px += dx / n * 6; pz += dz / n * 6;
      if (Math.max(Math.abs(px), Math.abs(pz)) > HALF - 60) break;
      line.push([px, pz]);
    }
    if (line.length > 45) count[Math.min(2, rate(steepest(line, trailProfile(line, terrain.raw))))]++;
  }
  const all = count[0] + count[1] + count[2] || 1, [g, b] = count.map((n) => Math.round(n / all * 100));
  return [g, b, 100 - g - b];
}
// How far the summit stands above a spot, in metres.
export const vertical = (x, z) => heightAt(...land.summit, terrain.raw) - heightAt(x, z, terrain.raw);
