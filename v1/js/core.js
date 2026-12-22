'use strict';
// Powder Day — shared constants, small helpers and the one game-state object (G).

const FT = 10;      // feet per world unit
const TS = 20;      // game seconds per real second at 1x
const CELL = 20;    // height-grid cell, world units
const FC = 10;      // forest-grid cell, world units
const STEP = 8;     // spacing of samples along a trail
const BIN = 4;      // samples per crowd bin (32 units)

const LEVELS = [
  { k: 'green', name: 'Easiest', short: 'Easy', color: '#2E8B57', sym: '●' },
  { k: 'blue', name: 'More difficult', short: 'Mid', color: '#1F6FD1', sym: '■' },
  { k: 'black', name: 'Most difficult', short: 'Expert', color: '#111111', sym: '◆' },
  { k: 'dblack', name: 'Experts only', short: 'Extreme', color: '#111111', sym: '◆◆' }
];
// Skiers come in three levels (green, blue, black). Double blacks are skied by experts, and
// catwalks are flat paths anyone can take, so routing treats them as black and green.
function rlv(t) { return t.cat ? 0 : Math.min(2, t.level); }
const MID_COST = 500;           // a gondola mid-station
// Trail widths: lanes set how many skiers a stretch carries before it slows down.
const WIDTHS = {
  s: { name: 'Narrow', w: 9, lanes: 1 },
  m: { name: 'Medium', w: 15, lanes: 2 },
  l: { name: 'Wide', w: 24, lanes: 3.5, unlock: 'wide' }
};
const SURF = {
  g: { name: 'Groomed', mult: 1 },
  u: { name: 'Ungroomed', mult: 0.75 },
  t: { name: 'Glades', mult: 0.62, unlock: 'glades' }
};
// Lift types. slow/fast = riders per hour; chairs can be fixed-grip or high-speed.
const LIFT_TYPES = {
  carpet: { name: 'Carpet', seats: 1, slow: 800, speed: 0.3, max: 260, surface: true },
  rope: { name: 'Rope tow', seats: 1, slow: 900, speed: 0.6, max: 420, surface: true },
  double: { name: 'Double', seats: 2, slow: 1200, fast: 1500, chair: true },
  quad: { name: 'Quad', seats: 4, slow: 2000, fast: 2600, chair: true, unlock: 'quad' },
  six: { name: '6-pack', seats: 6, slow: 2600, fast: 3400, chair: true, unlock: 'six' },
  eight: { name: '8-pack', seats: 8, slow: 3200, fast: 4200, chair: true, unlock: 'six' },
  gondola: { name: 'Gondola', seats: 8, slow: 2800, speed: 2.0, unlock: 'gondola' },
  tram: { name: 'Tram', seats: 100, speed: 3.2, unlock: 'tram' }
};
const UNLOCK_NAMES = { quad: 'Quad chairs', wide: 'Wide trails', fast: 'High-speed lifts', gondola: 'Gondolas', six: '6-packs and 8-packs', lodge: 'Extra lodges', glades: 'Glades', tram: 'Aerial tram', jackets: 'Colored jackets', gold: 'Gold trail-map frame' };

// Numbers for one lift: seats, riders per hour, speed, ride time and seconds between carriers.
function liftSpec(type, fast, len) {
  const T = LIFT_TYPES[type];
  const speed = T.chair ? (fast ? 1.7 : 0.8) : T.speed;
  const ride = len / speed;
  let pph, interval;
  if (type === 'tram') { interval = ride + 90; pph = Math.round(T.seats * 3600 / interval / 10) * 10; }
  else { pph = T.chair && fast ? T.fast : T.slow; interval = T.seats * 3600 / pph; }
  const label = type === 'gondola' ? 'Gondola' : type === 'tram' ? 'Aerial tram' : type === 'carpet' ? 'Surface carpet' : type === 'rope' ? 'Rope tow' : (fast ? 'High-speed ' : 'Fixed-grip ') + T.name.toLowerCase();
  return { seats: T.seats, pph, speed, ride, interval, label };
}

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Math.round(n).toLocaleString('en-US');
const $ = (id) => document.getElementById(id);

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function hash2(x, y, s) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 982451653) | 0;
  h = Math.imul(h ^ h >>> 13, 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, s) { return (vnoise(x, y, s) + 0.5 * vnoise(x * 2, y * 2, s + 7) + 0.25 * vnoise(x * 4, y * 4, s + 13)) / 1.75; }

const TRAIL_NAMES_A = ['Lazy', 'Timber', 'Cornice', 'Powder', 'Aspen', 'Silver', 'Eagle', 'Bear', 'Moose', 'Sunrise', 'Whisper', 'Thunder', 'Juniper', 'Glacier', 'Marmot', 'Lynx', 'Copper', 'Frost', 'Raven', 'Cedar', 'Summit', 'Hidden', 'Lone Pine', 'Wildcat', 'Meadow', 'Blue Jay', 'Snowshoe', 'Northern', 'Starlight', 'Avalanche'];
const TRAIL_NAMES_B = ['Run', 'Way', 'Line', 'Glide', 'Chute', 'Ridge', 'Bowl', 'Alley', 'Trail', 'Drop', 'Loop', 'Pass', 'Gulch', 'Face', 'Street', 'Hollow', 'Traverse', 'Cruiser'];
const LIFT_NAMES = ['Summit', 'Pine', 'Eagle', 'Cirque', 'Timberline', 'Sunrise', 'Bear Paw', 'Glacier', 'North Face', 'Meadow', 'Skyline', 'Ridgeback', 'Silver', 'Powderhorn', 'Lookout', 'High Noon', 'Juniper', 'Granite', 'Aspen', 'Storm King'];
const PEAK_NAMES = ['Eagle Peak', 'Cirque Peak', 'Little Knob', 'Mount Juniper', 'Granite Dome', 'Storm King', 'Sawtooth', 'Old Baldy', 'Lookout Point', 'The Sentinel'];
const RESORT_NAMES = ['Pine Hollow', 'Eagle Basin', 'Silver Fir', 'Granite Ridge', 'Juniper Pass', 'Whisper Valley', 'Bear Hollow', 'Sawtooth Basin'];

// The whole game lives here. Save files are a plain-JSON copy of the durable parts.
const G = {
  meta: null,        // { id, name, shape, seed, day, best_day, sandbox, unlocked:{}, done:{}, jackets }
  world: null,       // terrain from genWorld()
  nodes: [], trails: [], lifts: [], lodges: [], patrols: [], incidents: [], buildings: [],
  skiers: [],
  clock: 0, speed: 1, simTime: 0,
  stat: null,        // today's numbers
  ema: { wait: 0, heat: 0 },
  cap: { total: 0, terrain: 0, lift: 0, quality: 0, parts: null, target: 0 },
  nextId: 1,
  dirty: false
};
// Flat circles around lift stations and lodges. Anything that starts or ends inside one connects to it.
const PAD = { carpet: 22, lift: 34, big: 42, lodge: 55 };
function padOf(type) { return LIFT_TYPES[type].surface ? PAD.carpet : type === 'gondola' || type === 'tram' ? PAD.big : PAD.lift; }
const WANT_SHARE = [0.25, 0.3, 0.1];   // share of terrain each level would like to have at its level
// Points: skiers pay a little for every lift ride (see economy.js); lifts, trails and upgrades cost points to build.
// Balance = everything earned minus what the lifts standing now cost, so removing, undoing or upgrading settles itself.
const LIFT_COST = { carpet: 100, rope: 150, double: 300, quad: 600, six: 1000, eight: 1400, gondola: 2000, tram: 3500 };
const START_POINTS = 800, MILESTONE_BONUS = 250;
function liftCost(type, fast) { return Math.round(LIFT_COST[type] * (fast && LIFT_TYPES[type].chair ? 1.5 : 1)); }
// Trails cost points by length and width; groomed trails also cost a little every night.
const TRAIL_COST = { s: 6, m: 10, l: 16 };     // per 100 units of trail
const GROOM_COST = { s: 2, m: 3, l: 5 };       // per 100 units, per night
function trailCostFor(len, width) { return Math.ceil(len / 100) * TRAIL_COST[width]; }
function trailCost(t) { return Math.ceil(trailCostFor(t.len || 0, t.width) * (t.cat ? 0.5 : 1)); }   // catwalks are cheap roads
function groomCost(t) { return t.surface === 'g' ? Math.ceil(Math.ceil((t.len || 0) / 100) * GROOM_COST[t.width] * (t.cat ? 0.5 : 1)) : 0; }
function groomTotal() { let s = 0; for (const t of G.trails) s += groomCost(t); return s; }
function surfOf(t) { return t.rough && t.surface === 'g' ? 'u' : t.surface; }   // a skipped grooming night skis like ungroomed

function pointsSpent() {
  let s = 0;
  for (const t of G.trails) s += trailCost(t);
  for (const l of G.lifts) s += liftCost(l.type, l.fast) + (l.m ? MID_COST : 0);
  for (const t of G.trails) s += parkCost(t);
  for (const p of G.patrols) s += PATROL.cost[p.level - 1];
  for (const b of G.buildings) s += BLD[b.type].cost;
  for (const t of G.trails) s += lightCost(t);
  for (const l of G.lifts) if (l.backup) s += backupCost(l);
  s += (G.pavedN || 0) * PAVE_COST;
  return s;
}
function points() { return G.meta.sandbox ? Infinity : Math.floor(G.meta.earned - pointsSpent()); }
function canAfford(cost) { return G.meta.sandbox || cost <= 0 || points() >= cost; }
function has(key) { return !key || G.meta.sandbox || !!G.meta.unlocked[key]; }
