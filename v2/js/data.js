// Everything the game is made of: lift and building types, stages, and the three resorts you can visit.

// `swift` names a chair's high-speed version and `slow` its fixed-grip one. Surface lifts pull skiers along the snow and can only be `max` metres long.
export const LIFTS = {
  carpet: { name: 'Magic carpet', note: 'For first-timers', seats: 1, speed: 4, gap: 6, cost: 6000, perM: 15, run: 250, worth: 3, surface: true, max: 260 },
  rope: { name: 'Rope tow', note: 'Quick laps for a park', seats: 1, speed: 7, gap: 10, cost: 8000, perM: 12, run: 350, worth: 3, surface: true, max: 420 },
  double: { name: 'Double chair', seats: 2, speed: 7, gap: 26, cost: 30000, perM: 22, run: 1100, worth: 9, swift: 'fastDouble' },
  fastDouble: { name: 'High-speed double', seats: 2, speed: 12, gap: 32, cost: 60000, perM: 40, run: 2000, worth: 13, slow: 'double', stage: 1 },
  fixed: { name: 'Quad chair', seats: 4, speed: 7, gap: 34, cost: 50000, perM: 36, run: 1900, worth: 13, swift: 'quad' },
  quad: { name: 'High-speed quad', seats: 4, speed: 12, gap: 32, cost: 95000, perM: 58, run: 3200, worth: 20, slow: 'fixed', stage: 1 },
  slowSix: { name: 'Six-pack', seats: 6, speed: 7, gap: 36, cost: 85000, perM: 55, run: 3000, worth: 17, swift: 'six', stage: 1 },
  six: { name: 'High-speed six-pack', seats: 6, speed: 12, gap: 36, cost: 160000, perM: 80, run: 4700, worth: 26, slow: 'slowSix', stage: 2 },
  slowEight: { name: 'Eight-pack', seats: 8, speed: 7, gap: 42, cost: 125000, perM: 75, run: 4000, worth: 21, swift: 'eight', stage: 2 },
  eight: { name: 'High-speed eight-pack', seats: 8, speed: 12, gap: 40, cost: 230000, perM: 105, run: 6200, worth: 31, slow: 'slowEight', stage: 2 },
  gondola: { name: 'Gondola', note: 'Warm cabins', seats: 8, speed: 14, gap: 62, cost: 300000, perM: 120, run: 7800, worth: 38, cabin: true, stage: 2 },
  tram: { name: 'Aerial tram', note: 'Two cabins of 100. Sells its own ticket', seats: 25, speed: 22, cost: 600000, perM: 200, run: 11500, worth: 50, cabin: true, tram: true, stage: 3 }
};

// `seats` limits a food stop, `beds` a hotel, `cars` a parking lot. `r` is the pad graded beneath it, `reach` how far a crew works from it.
export const BUILDINGS = {
  lodge: { group: 'base', name: 'Day lodge', tiers: ['Warming hut', 'Day lodge', 'Grand lodge'], note: 'Food and warmth at the base', cost: 50000, run: 1300, r: 26, food: 26, seats: 70, rack: 36, worth: 6 },
  school: { group: 'base', name: 'Ski school', tiers: ['Lesson hut', 'Ski school', 'Snow sports academy'], note: 'Lessons for beginners', cost: 35000, run: 1500, r: 18, lessons: 400, worth: 5 },
  shop: { group: 'base', name: 'Rental shop', tiers: ['Rental shed', 'Rental shop', 'Demo center'], note: 'Skis and boots for guests who arrive without', cost: 30000, run: 1000, r: 16, rentals: 300, worth: 4 },
  parking: { group: 'base', name: 'Parking lot', tiers: ['Parking lot', 'Parking deck'], full: 1, note: 'More guests can get here', cost: 25000, run: 300, r: 52, cars: 900, worth: 0 },
  rack: { group: 'base', name: 'Ski rack', tiers: ['Ski rack', 'Covered racks'], full: 1, note: 'Guests leave skis here to walk', cost: 8000, run: 40, r: 9, rack: 108, worth: 0 },
  cafe: { group: 'food', name: 'Café', tiers: ['Coffee cart', 'Café', 'Bakery café'], note: 'Small and cheap, fits anywhere', cost: 20000, run: 500, r: 12, food: 15, seats: 32, worth: 3 },
  restaurant: { group: 'food', name: 'Restaurant', tiers: ['Grill', 'Restaurant', 'Fine dining'], note: 'Higher spend per visit', cost: 45000, run: 1300, r: 20, food: 44, seats: 60, rack: 36, worth: 9 },
  bar: { group: 'food', name: 'Après bar', tiers: ['Beer garden', 'Après bar', 'Music hall'], note: 'Guests stop in on their way home', cost: 40000, run: 1100, r: 18, apres: 24, seats: 80, rack: 36, worth: 6 },
  peak: { group: 'food', name: 'Peak lodge', tiers: ['Summit hut', 'Peak lodge', 'Skyline lodge'], note: 'Food up high, with a view', cost: 110000, run: 2900, r: 24, food: 36, seats: 60, rack: 36, worth: 10, stage: 1 },
  inn: { group: 'stay', name: 'Inn', tiers: ['Bunkhouse', 'Inn', 'Townhouses'], note: 'A first place to stay the night', cost: 90000, run: 2600, r: 24, beds: 70, worth: 8 },
  hotel: { group: 'stay', name: 'Slopeside hotel', tiers: ['Small hotel', 'Slopeside hotel', 'Grand hotel'], note: 'Rooms sold every night', cost: 220000, run: 7000, r: 42, beds: 180, worth: 18, stage: 1 },
  stands: { group: 'show', name: 'Grandstand', tiers: ['Bleacher stand', 'Grandstand', 'Stadium stand'], note: 'Seats for fans beside a run', cost: 60000, run: 250, r: 18, fans: 1200, reach: 100, rows: [5, 8, 11], wide: [22, 28, 32], worth: 0 },
  shed: { group: 'crew', name: 'Snowcat shed', tiers: ['Snowcat shed', 'Snowcat garage', 'Grooming center'], note: 'Snowcats are bought separately', cost: 15000, run: 250, r: 15, bays: 3, reach: 500, worth: 1 },
  patrol: { group: 'crew', name: 'Patrol hut', tiers: ['Patrol post', 'Patrol hut', 'Patrol station'], note: 'Patrollers reach injured guests nearby', cost: 20000, run: 900, r: 10, teams: 2, reach: 400, worth: 3 }
};
export const GROUPS = { base: 'Base', food: 'Food', stay: 'Lodging', crew: 'Crews', show: 'Events' };

// Buildings go up small and are upgraded in place. The figures above describe the level in `full`, normally the second.
const STEPS = [{ cost: 0.5, size: 0.5, worth: 0.6, run: 0.6, reach: 0.8 }, { cost: 1, size: 1, worth: 1, run: 1, reach: 1 }, { cost: 2, size: 2, worth: 1.6, run: 1.8, reach: 1.25 }];
export const fullLevel = (type) => BUILDINGS[type].full || 2;
const sheets = {};
// The figures for one type at one level.
export function spec(type, level) {
  return sheets[type + level] ||= (() => {
    const d = BUILDINGS[type], k = STEPS[level - fullLevel(type) + 1], out = { ...d, name: d.tiers[level - 1], level, size: k.size };
    for (const f of ['cost', 'run', 'worth', 'reach']) if (d[f]) out[f] = d[f] * k[f];
    for (const f of ['seats', 'rack', 'beds', 'cars', 'lessons', 'rentals', 'bays', 'teams', 'fans']) if (d[f]) out[f] = Math.min(Math.round(d[f] * k.size), f === 'bays' ? 5 : Infinity);
    out.stage = level > 2 ? (d.stage || 0) + 1 : d.stage || 0;
    return out;
  })();
}
export const specOf = (b) => spec(b.type, b.level);

export const LEVELS = [
  { name: 'Easier', sign: '●', color: '#1f8a4c' },
  { name: 'More difficult', sign: '■', color: '#1467c8' },
  { name: 'Most difficult', sign: '◆', color: '#15191c' },
  { name: 'Experts only', sign: '◆◆', color: '#15191c' }
];

// `market` is how many guests a day each point of the resort's worth draws.
// The four chapters. Finishing every goal moves the resort up and unlocks what is listed.
export const STAGES = [
  { name: 'Local hill', market: 16, grant: 60000, story: 'One chair, two runs, and families who have skied here for thirty years.', unlocks: 'High-speed lifts, six-packs, peak lodge, hotel',
    goals: [['Open 4 trails', (s) => [s.openTrails, 4]], ['Put a snowcat to work', (s) => [s.cats, 1]], ['Host 600 guests in a day', (s) => [s.bestGuests, 600]], ['Clear $45,000 in one day', (s) => [s.bestProfit, 45000]]] },
  { name: 'Ski area', market: 16.5, grant: 180000, story: 'People drive up from the city now. They expect short lines and a hot lunch.', unlocks: 'Gondola, eight-packs, high-speed six-packs',
    goals: [['Run a high-speed chair', (s) => [s.swift, 1]], ['Open 8 trails', (s) => [s.openTrails, 8]], ['Put patrol within reach of 60% of your runs', (s) => [s.patrolled, 60]], ['Reach 64 reputation', (s) => [s.reputation, 64]]] },
  { name: 'Regional resort', market: 17.5, grant: 500000, story: 'Weekends sell out. The summit is still closed, and everyone asks about it.', unlocks: 'Aerial tram, the destination market',
    goals: [['Put a gondola on the mountain', (s) => [s.count('gondola'), 1]], ['Light a run for night skiing', (s) => [s.lit, 1]], ['Open a slopeside hotel', (s) => [s.count('hotel'), 1]], ['Bring 2 buildings to their top level', (s) => [s.top, 2]], ['Win Silver or better at the Grand Downhill', (s) => [s.title, 1]]] },
  { name: 'Destination', market: 18.5, grant: 0, story: 'They fly in for this. You built it one run at a time.', unlocks: '',
    goals: [['Reach 85 reputation', (s) => [s.reputation, 85]], ['Pay off the bank', (s) => [s.debt ? 0 : 1, 1]]] }
];

export const PLAZA = { x: 10, z: 672, r: 88, rot: 0 };
export const ROAD = [[-330, 1190], [-318, 1090], [-296, 1015], [-258, 995]];

// Homes that appear along the road as the resort grows. [x, z, rotation]; four more per stage.
export const CHALETS = [[-150, 690, 1.3], [-168, 726, 1.2], [-140, 652, 1.5], [186, 640, -1.4], [214, 672, -1.2], [226, 744, -1.7], [-20, 812, 3.1], [16, 818, 3.2], [52, 814, 3.3], [88, 800, 3.5], [-182, 640, 1.4], [246, 706, -1.5]];

const L = {
  old: { name: 'Old Timer', type: 'double', x0: -40, z0: 556, x1: -40, z1: -60 },
  timber: { name: 'Timberline Express', type: 'quad', x0: 120, z0: 540, x1: 60, z1: -335 },
  sunrise: { name: 'Sunrise', type: 'quad', x0: 265, z0: 530, x1: 700, z1: -335 },
  west: { name: 'West Ridge', type: 'double', x0: -300, z0: 510, x1: -560, z1: -225 },
  summit: { name: 'Summit Gondola', type: 'gondola', x0: -125, z0: 590, x1: -62, z1: -826 }
};
const R = {
  first: { name: 'First Tracks', width: 34, pts: [[-60, -52], [-140, 80], [-70, 230], [-140, 380], [-62, 540]] },
  meadow: { name: 'Milk Run', width: 34, pts: [[-22, -52], [62, 60], [4, 215], [66, 370], [-18, 540]] },
  elk: { name: 'Elk Alley', width: 38, pts: [[-66, -62], [-205, 30], [-262, 230], [-212, 420], [-66, 550]] },
  liberty: { name: 'Liberty', width: 40, pts: [[76, -326], [176, -190], [150, 0], [212, 190], [160, 390], [124, 526]] },
  plunge: { name: 'The Plunge', width: 30, groom: false, pts: [[46, -324], [18, -215], [84, -90], [152, 40]] },
  roundup: { name: 'Roundabout', width: 30, pts: [[86, -338], [300, -262], [430, -90], [318, 90], [392, 260], [262, 410], [134, 528]] },
  dawn: { name: 'Dawn Patrol', width: 38, pts: [[686, -322], [560, -210], [596, -30], [498, 150], [430, 330], [272, 516]] },
  hawk: { name: 'Easy Street', width: 32, groom: false, pts: [[708, -318], [724, -160], [652, 20], [694, 190], [530, 370], [284, 522]] },
  long: { name: 'The Long Way', width: 30, pts: [[718, -330], [880, -220], [842, -20], [900, 170], [730, 320], [560, 430], [290, 530]] },
  juniper: { name: 'Widowmaker', width: 36, pts: [[-548, -212], [-476, -70], [-540, 100], [-436, 300], [-308, 496]] },
  widow: { name: 'Juniper', width: 30, groom: false, pts: [[-574, -210], [-652, -70], [-622, 110], [-540, 330], [-318, 500]] },
  skyline: { name: 'Skyline', width: 34, groom: false, pts: [[-92, -806], [-226, -660], [-292, -450], [-236, -250], [-140, -120], [-84, -44]] },
  crown: { name: 'The Crown', width: 30, groom: false, pts: [[-44, -802], [-14, -660], [34, -500], [64, -346]] }
};
const B = {
  hut1: { type: 'lodge', x: 4, z: 632, rot: 0, level: 1 }, lodge: { type: 'lodge', x: 4, z: 632, rot: 0 }, school: { type: 'school', x: 84, z: 634, rot: -0.35 },
  lot: { type: 'parking', x: -190, z: 924, rot: 0 }, food: { type: 'restaurant', x: -72, z: 690, rot: 0.75 },
  hotel: { type: 'hotel', x: 24, z: 752, rot: Math.PI }, hotel2: { type: 'hotel', x: 176, z: 700, rot: -1.9 },
  lot2: { type: 'parking', x: -78, z: 924, rot: 0 }, food2: { type: 'restaurant', x: 98, z: 730, rot: -2.4 },
  rack: { type: 'rack', x: 40, z: 592, rot: 0 }, rack2: { type: 'rack', x: -76, z: 612, rot: 0 },
  peak: { type: 'peak', x: -124, z: -874, rot: 0.3 }, mid: { type: 'peak', x: 118, z: -384, rot: 0 }, lot3: { type: 'parking', x: 34, z: 924, rot: 0 }, lot4: { type: 'parking', x: 146, z: 924, rot: 0 },
  shed: { type: 'shed', x: -180, z: 575, rot: 0, cats: 2 }, shed3: { type: 'shed', x: -180, z: 575, rot: 0, cats: 3 }, shedTop: { type: 'shed', x: 190, z: -420, rot: 0, cats: 2 },
  hut: { type: 'patrol', x: 200, z: 575, rot: 0 }, hutMid: { type: 'patrol', x: -10, z: -300, rot: 0 }, hutEast: { type: 'patrol', x: 620, z: -200, rot: 0 }, hutWest: { type: 'patrol', x: -440, z: 160, rot: 0 }, hutTop: { type: 'patrol', x: -140, z: -700, rot: 0 }
};

const pick = (from, keys) => keys.split(' ').map((k) => ({ ...from[k] }));

// Three moments in the same resort's life.
export const RESORTS = [
  { label: 'Opening day', stage: 0, cash: 125000, debt: 0, reputation: 55, date: '2026-12-19',
    lifts: pick(L, 'old'), trails: pick(R, 'first meadow'), buildings: pick(B, 'hut1 lot') },
  { label: 'Season four', stage: 1, cash: 410000, debt: 250000, reputation: 64, date: '2029-01-13',
    lifts: pick(L, 'old timber'), trails: pick(R, 'first meadow elk liberty plunge roundup'), buildings: pick(B, 'lodge lot school food lot2 rack shed hut hutMid') },
  { label: 'Season ten', stage: 3, cash: 1400000, debt: 4200000, reputation: 78, date: '2036-02-14',
    lifts: pick(L, 'old timber sunrise west summit'),
    trails: pick(R, 'first meadow elk liberty plunge roundup dawn hawk long juniper widow skyline crown'),
    buildings: pick(B, 'lodge lot school food hotel hotel2 lot2 food2 peak mid lot3 lot4 rack rack2 shed3 shedTop hut hutMid hutEast hutWest hutTop') }
];

export const NAMES_OF_RIDERS = ['Maya', 'Theo', 'Priya', 'Sam', 'Ingrid', 'Cole', 'June', 'Rafael', 'Hana', 'Otis', 'Freya', 'Dev', 'Lucia', 'Wes', 'Noor', 'Tess', 'Kai', 'Greta', 'Jonah', 'Mei', 'Arlo', 'Sofia', 'Bram', 'Edie'];
