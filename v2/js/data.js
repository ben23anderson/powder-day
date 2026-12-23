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
  slowGondola6: { name: '6-person gondola', note: 'Warm cabins. Can take a middle station', seats: 6, speed: 8, gap: 48, cost: 150000, perM: 75, run: 4300, worth: 23, cabin: true, mids: true, swift: 'gondola6', stage: 1 },
  gondola6: { name: 'High-speed 6-person gondola', note: 'Warm cabins. Can turn at a middle station', seats: 6, speed: 14, gap: 58, cost: 240000, perM: 100, run: 6300, worth: 33, cabin: true, mids: true, slow: 'slowGondola6', stage: 2 },
  slowGondola: { name: '8-person gondola', note: 'Warm cabins. Can take a middle station', seats: 8, speed: 8, gap: 50, cost: 200000, perM: 90, run: 5400, worth: 27, cabin: true, mids: true, swift: 'gondola', stage: 2 },
  gondola: { name: 'High-speed 8-person gondola', note: 'Warm cabins. Can turn at a middle station', seats: 8, speed: 14, gap: 62, cost: 300000, perM: 120, run: 7800, worth: 38, cabin: true, mids: true, slow: 'slowGondola', stage: 2 },
  slowGondola10: { name: '10-person gondola', note: 'Warm cabins. Can take a middle station', seats: 10, speed: 8, gap: 52, cost: 270000, perM: 110, run: 6700, worth: 31, cabin: true, mids: true, swift: 'gondola10', stage: 2 },
  gondola10: { name: 'High-speed 10-person gondola', note: 'Warm cabins. Can turn at a middle station', seats: 10, speed: 14, gap: 64, cost: 400000, perM: 145, run: 9700, worth: 44, cabin: true, mids: true, slow: 'slowGondola10', stage: 2 },
  tram: { name: 'Aerial tram', note: 'Two cabins of 100. Sells its own ticket', seats: 25, speed: 22, cost: 600000, perM: 200, run: 11500, worth: 50, cabin: true, tram: true, stage: 3 }
};

// What a gondola's middle station costs. People get on and off there, and a high-speed one can turn.
export const MID = 60000;

// `seats` limits a food stop, `beds` a hotel, `cars` a parking lot. `r` is the pad graded beneath it, `reach` how far a crew works from it.
// `play` is how many visits an attraction can take in a day and `eve` how many people a village building serves in an evening, each paying `fee`.
// `draw` adds to what everyone spends in the evening. `cheer` is the lift a decoration gives people passing within `reach`.
// `kit` marks something for events. `sales` is how many fans it can serve on an event day.
// `bare` things stand on snow without paving, a path or a label. `site` buildings are landmarks: one of each, put up in stages of `days`.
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
  rink: { group: 'fun', name: 'Ice rink', tiers: ['Frozen pond', 'Ice rink', 'Ice arena'], note: 'Skating for guests who don’t ski', cost: 140000, run: 1900, r: 26, play: 520, fee: 22, worth: 5 },
  tubing: { group: 'fun', name: 'Tubing hill', tiers: ['Sledding hill', 'Tubing hill', 'Tubing park'], note: 'Families come just for this', cost: 180000, run: 2600, r: 30, play: 700, fee: 28, worth: 8, stage: 1 },
  coaster: { group: 'fun', name: 'Mountain coaster', tiers: ['Mountain coaster', 'Express coaster'], full: 1, note: 'A track through the snow, up the hill behind it', cost: 900000, run: 6500, r: 20, play: 900, fee: 60, worth: 15, stage: 2 },
  shops: { group: 'village', name: 'Village shops', tiers: ['Market stalls', 'Village shops', 'Shopping arcade'], note: 'Guests staying the night browse here', cost: 120000, run: 1600, r: 22, eve: 500, fee: 34, worth: 5, stage: 1 },
  spa: { group: 'village', name: 'Spa', tiers: ['Hot tubs', 'Spa', 'Alpine spa'], note: 'Warm water for tired legs', cost: 260000, run: 3600, r: 22, eve: 220, fee: 95, worth: 8, stage: 1 },
  cinema: { group: 'village', name: 'Cinema', tiers: ['Screening room', 'Cinema', 'Grand theater'], note: 'Something to do after dinner', cost: 200000, run: 2200, r: 20, eve: 420, fee: 24, worth: 5, stage: 2 },
  square: { group: 'village', name: 'Village square', tiers: ['Small square', 'Village square', 'Grand plaza'], note: 'Guests linger and spend more in the evening', cost: 90000, run: 400, r: 22, draw: 0.1, worth: 3 },
  clock: { group: 'village', name: 'Clock tower', tiers: ['Clock tower'], full: 1, note: 'Everyone meets under it', cost: 150000, run: 300, r: 8, draw: 0.08, worth: 3, stage: 1 },
  fire: { group: 'decor', name: 'Fire pit', tiers: ['Fire pit'], full: 1, note: 'Warm hands, happier guests', cost: 3000, run: 20, r: 4, cheer: 2, reach: 60, bare: true, worth: 0 },
  sign: { group: 'decor', name: 'Welcome sign', tiers: ['Welcome sign'], full: 1, note: 'A trail map and a warm hello', cost: 1500, run: 0, r: 4, cheer: 1.5, reach: 60, bare: true, worth: 0 },
  flags: { group: 'decor', name: 'Flags', tiers: ['Row of flags'], full: 1, note: 'Color in the wind', cost: 2000, run: 0, r: 5, cheer: 1, reach: 60, bare: true, worth: 0 },
  strings: { group: 'decor', name: 'String lights', tiers: ['String lights'], full: 1, note: 'They glow after dark', cost: 6000, run: 10, r: 6, cheer: 2, reach: 60, bare: true, worth: 0 },
  spruce: { group: 'decor', name: 'Holiday tree', tiers: ['Holiday tree'], full: 1, note: 'Tall, and covered in lights', cost: 12000, run: 30, r: 6, cheer: 2.5, reach: 80, bare: true, worth: 0 },
  statue: { group: 'decor', name: 'Statue', tiers: ['Stone skier', 'Bronze skier', 'Golden skier'], full: 1, note: 'The photo everyone takes home', cost: 20000, run: 0, r: 5, cheer: 2.5, reach: 80, bare: true, worth: 0 },
  start: { group: 'show', name: 'Start house', tiers: ['Start house'], full: 1, note: 'For the top of an event run', cost: 60000, run: 100, r: 9, reach: 110, kit: 'top', bare: true, worth: 0, stage: 1 },
  finish: { group: 'show', name: 'Finish arena', tiers: ['Finish arena'], full: 1, note: 'Scoreboard and timing at the bottom. An arch and safety nets go up on event days', cost: 90000, run: 150, r: 11, reach: 110, kit: 'end', bare: true, worth: 0, stage: 1 },
  screen: { group: 'show', name: 'Video screen', tiers: ['Video screen', 'Giant screen'], full: 1, note: 'Fans see every turn', cost: 150000, run: 200, r: 9, reach: 170, kit: 'any', bare: true, worth: 0, stage: 1 },
  tower: { group: 'show', name: 'Floodlight tower', tiers: ['Floodlight tower'], full: 1, note: 'Two beside a run allow night finals', cost: 70000, run: 100, r: 5, reach: 170, kit: 'any', bare: true, worth: 0, stage: 1 },
  camera: { group: 'show', name: 'TV camera', tiers: ['Camera platform', 'Camera crane'], full: 1, note: 'Films every run inside its ring', cost: 40000, run: 100, r: 4, reach: 180, kit: 'any', bare: true, worth: 0, stage: 1 },
  booth: { group: 'show', name: 'Commentary booth', tiers: ['Commentary booth'], full: 1, note: 'A voice for every moment', cost: 50000, run: 100, r: 8, reach: 170, kit: 'any', bare: true, worth: 0, stage: 1 },
  truck: { group: 'fans', name: 'Food trucks', tiers: ['Food trucks', 'Street food market'], full: 1, note: 'Hot food for the crowd on event days', cost: 30000, run: 100, r: 13, sales: 700, fee: 17, reach: 260, kit: 'end', bare: true, worth: 0, stage: 1 },
  tents: { group: 'fans', name: 'Sponsor tents', tiers: ['Sponsor tents'], full: 1, note: 'Sponsors pay 4% more for each, up to three', cost: 60000, run: 100, r: 14, reach: 260, kit: 'end', bare: true, worth: 0, stage: 1 },
  merch: { group: 'fans', name: 'Merchandise stall', tiers: ['Merchandise stall', 'Fan store'], full: 1, note: 'Hats, flags and cowbells', cost: 45000, run: 100, r: 10, sales: 400, fee: 38, reach: 260, kit: 'end', bare: true, worth: 0, stage: 1 },
  medals: { group: 'fans', name: 'Medal stage', tiers: ['Medal stage'], full: 1, note: 'Winners step up here. Events add more reputation', cost: 90000, run: 100, r: 13, reach: 260, kit: 'end', bare: true, worth: 0, stage: 1 },
  camp: { group: 'teams', name: 'Team tents', tiers: ['Team tents'], full: 1, note: 'A warm place for athletes to wait', cost: 70000, run: 150, r: 14, reach: 600, kit: 'any', bare: true, worth: 0, stage: 2 },
  wax: { group: 'teams', name: 'Wax cabin', tiers: ['Wax cabin'], full: 1, note: 'Fast skis start here', cost: 50000, run: 150, r: 9, reach: 600, kit: 'any', worth: 0, stage: 2 },
  media: { group: 'teams', name: 'Media center', tiers: ['Media center'], full: 1, note: 'Sends the show around the world', cost: 220000, run: 900, r: 20, reach: 900, kit: 'any', worth: 2, stage: 2 },
  workshop: { group: 'crew', name: 'Workshop', tiers: ['Tool shed', 'Workshop', 'Engineering center'], note: 'Mechanics look after lifts and buildings nearby every night', cost: 60000, run: 1300, r: 16, mend: 10, reach: 700, worth: 1 },
  museum: { group: 'landmark', site: true, days: 1, name: 'Ski museum', note: 'Your story, told well. Reputation falls half as fast', cost: 2000000, run: 4000, r: 24, worth: 14, stage: 2 },
  observatory: { group: 'landmark', site: true, days: 1, name: 'Summit observatory', note: 'Stars above the snow. Guests pay 25% more for a room', cost: 3000000, run: 5000, r: 20, worth: 18, high: true, stage: 2 },
  skybridge: { group: 'landmark', site: true, days: 2, name: 'Sky bridge', note: 'A glass walk over nothing at all. Everyone leaves happier', cost: 4500000, run: 6000, r: 22, worth: 22, stage: 3 },
  garden: { group: 'landmark', site: true, days: 2, name: 'Winter garden', note: 'Palm trees under glass. Bad weather and weekdays draw 15% more', cost: 6500000, run: 11000, r: 40, worth: 28, stage: 3 },
  grand: { group: 'landmark', site: true, days: 2, name: 'Grand mountain hotel', note: '450 rooms, and evenings to remember. Evening spending rises 40%', cost: 9000000, run: 26000, r: 52, beds: 450, worth: 40, stage: 3 },
  station: { group: 'landmark', site: true, days: 2, name: 'Alpine railway station', note: 'Trains from the city. 3,000 guests a day need no parking', cost: 15000000, run: 20000, r: 46, trains: 3000, worth: 50, stage: 4 },
  shed: { group: 'crew', name: 'Snowcat shed', tiers: ['Snowcat shed', 'Snowcat garage', 'Grooming center'], note: 'Snowcats are bought separately', cost: 15000, run: 250, r: 15, bays: 3, reach: 500, worth: 1 },
  patrol: { group: 'crew', name: 'Patrol hut', tiers: ['Patrol post', 'Patrol hut', 'Patrol station'], note: 'Patrollers reach injured guests nearby', cost: 20000, run: 900, r: 10, teams: 2, reach: 400, worth: 3 }
};
export const GROUPS = { base: 'Base', path: 'Paths', area: 'Snow areas', food: 'Food', stay: 'Lodging', crew: 'Crews', fun: 'Attractions', village: 'Village', decor: 'Decorations', fence: 'Fences', show: 'Event venue', fans: 'Fan village', teams: 'Athletes', landmark: 'Landmarks' };

// Fences are drawn point to point and priced by the metre.
export const FENCES = {
  rope: { name: 'Rope line', note: 'Marks an edge', perM: 6 },
  rail: { name: 'Split rail', note: 'Timber posts and rails', perM: 18 },
  slat: { name: 'Snow fence', note: 'Orange slats that catch drifts', perM: 14 },
  barrier: { name: 'Crowd barrier', note: 'Keeps fans off an event run', perM: 32 },
  net: { name: 'Safety net', note: 'Beside a run, it cuts serious falls', perM: 45 },
  wall: { name: 'Stone wall', note: 'Low, solid and snow-capped', perM: 60 }
};

// A landmark goes up in three stages, each paid for when it starts.
const BUILT = [0.25, 0.6, 1];
for (const d of Object.values(BUILDINGS)) if (d.site) d.tiers = ['Foundations', 'Frame', d.name];

// Buildings go up small and are upgraded in place. The figures above describe the level in `full`, normally the second.
const STEPS = [{ cost: 0.5, size: 0.5, worth: 0.6, run: 0.6, reach: 0.8 }, { cost: 1, size: 1, worth: 1, run: 1, reach: 1 }, { cost: 2, size: 2, worth: 1.6, run: 1.8, reach: 1.25 }, { cost: 5, size: 3, worth: 2, run: 2.5, reach: 1.4 }];
export const fullLevel = (type) => BUILDINGS[type].full || 2;
const sheets = {};
// The figures for one type at one level.
export function spec(type, level) {
  return sheets[type + level] ||= (() => {
    const d = BUILDINGS[type];
    if (d.site) return level > 2 ? { ...d, level, name: d.name } : { ...d, level, name: d.name, cost: d.cost * BUILT[level - 1], run: 0, worth: 0, beds: 0, trains: 0 };
    const k = STEPS[level - fullLevel(type) + 1], out = { ...d, name: d.tiers[level - 1], level, size: k.size };
    for (const f of ['cost', 'run', 'worth', 'reach']) if (d[f]) out[f] = d[f] * k[f];
    for (const f of ['seats', 'rack', 'beds', 'cars', 'lessons', 'rentals', 'bays', 'teams', 'fans', 'play', 'eve', 'sales', 'mend']) if (d[f]) out[f] = Math.min(Math.round(d[f] * k.size), f === 'bays' ? 5 : Infinity);
    if (d.cheer) out.cheer = d.cheer * (0.6 + 0.4 * level);
    if (d.draw) out.draw = d.draw * k.size;
    out.stage = level > 2 && !d.bare ? (d.stage || 0) + 1 : d.stage || 0;
    return out;
  })();
}
// While a landmark's stage is going up it still counts as the stage before, apart from what has been paid.
export const specOf = (b) => (b.due && b.level > 2 ? { ...spec(b.type, 2), cost: spec(b.type, 3).cost } : spec(b.type, b.level));

export const LEVELS = [
  { name: 'Easier', sign: '●', color: '#1f8a4c' },
  { name: 'More difficult', sign: '■', color: '#1467c8' },
  { name: 'Most difficult', sign: '◆', color: '#15191c' },
  { name: 'Experts only', sign: '◆◆', color: '#15191c' }
];

// `market` is how many guests a day each point of the resort's worth draws.
// The six chapters. Finishing every goal moves the resort up and unlocks what is listed.
export const STAGES = [
  { name: 'Local hill', market: 16, grant: 60000, story: 'One chair, two runs, and families who have skied here for thirty years.', unlocks: 'High-speed lifts, six-packs, peak lodge, hotel',
    goals: [['Open 4 trails', (s) => [s.openTrails, 4]], ['Put a snowcat to work', (s) => [s.cats, 1]], ['Host 600 guests in a day', (s) => [s.bestGuests, 600]], ['Clear $45,000 in one day', (s) => [s.bestProfit, 45000]]] },
  { name: 'Ski area', market: 16.5, grant: 180000, story: 'People drive up from the city now. They expect short lines and a hot lunch.', unlocks: 'Gondola, eight-packs, high-speed six-packs',
    goals: [['Run a high-speed chair', (s) => [s.swift, 1]], ['Open 8 trails', (s) => [s.openTrails, 8]], ['Put patrol within reach of 60% of your runs', (s) => [s.patrolled, 60]], ['Reach 64 reputation', (s) => [s.reputation, 64]]] },
  { name: 'Regional resort', market: 17.5, grant: 500000, story: 'Weekends sell out. The summit is still closed, and everyone asks about it.', unlocks: 'Aerial tram, the destination market',
    goals: [['Put a gondola on the mountain', (s) => [s.count('gondola'), 1]], ['Light a run for night skiing', (s) => [s.lit, 1]], ['Open a slopeside hotel', (s) => [s.count('hotel'), 1]], ['Bring 2 buildings to their top level', (s) => [s.top, 2]], ['Win Silver or better at the Grand Downhill', (s) => [s.title, 1]]] },
  { name: 'Destination', market: 18.5, grant: 1000000, story: 'They fly in for this. You built it one run at a time.', unlocks: 'Two more chapters of landmarks, up to the railway station',
    goals: [['Reach 85 reputation', (s) => [s.reputation, 85]], ['Pay off the bank', (s) => [s.debt ? 0 : 1, 1]], ['Finish a landmark', (s) => [s.landmarks, 1]]] },
  { name: 'World resort', market: 19.5, grant: 3000000, story: 'Your name is on travel posters in cities you have never seen.', unlocks: 'The Mountain Games',
    goals: [['Open the second peak with a lift and 3 runs', (s) => [s.beyond, 4]], ['Take $60,000 in one village evening', (s) => [s.bestEvening, 60000]], ['Win Gold at a title event', (s) => [s.gold, 1]], ['Finish 3 landmarks', (s) => [s.landmarks, 3]]] },
  { name: 'Home of the Games', market: 20.5, grant: 0, story: 'One hill, one old chair, and now the whole world is on its way.', unlocks: '',
    goals: [['Win Silver or better at the Mountain Games', (s) => [s.games, 1]], ['Clear $1,500,000 in one day', (s) => [s.bestProfit, 1500000]], ['Finish 5 landmarks', (s) => [s.landmarks, 5]]] }
];

export const LAST = STAGES.length - 1;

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
