// Starts the game, runs the frame loop, and handles building, selecting, views and the camera.
import * as T from '../vendor/three.js';
import { terrain, generate, heightAt, curve, trailProfile, gradePad, gradeTrail, clamp, lerp } from './terrain.js';
import { view, setupScene, buildGround, updateSky, pickGround } from './scene.js';
import { skierMesh, catModel, buildingModel, windows } from './models.js';
import { state, loadResort, rebuild, liftTopNear, liftsNear, steepest, rate, openTrails } from './resort.js';
import { crowd, stepCrowd, drawCrowd, sendAway, onHill, FIG } from './skiers.js';
import { openDay, stepEconomy, closeDay, nextMorning, priceMood } from './economy.js';
import { LIFTS, BUILDINGS, LEVELS, RESORTS, PLAZA } from './data.js';
import { $, ui, money, drawTop, drawSpeed, drawPanel, drawDock, drawTray, drawLegend, drawReport, lineText, priceNote, toast } from './ui.js';
import { paintLens, conditionName } from './lenses.js';

const TRAIL_NAMES = ['Cornice', 'Backlight', 'Cold Smoke', 'Tumbleweed', 'Ptarmigan', 'Second Cup', 'Lost Glove', 'Moose Drool', 'Afterglow', 'Switchback', 'Ghost Pine', 'Last Call'];
const LIFT_NAMES = ['Ridgeline', 'Alpenglow', 'Bluebird', 'North Star', 'Cascade', 'Lookout'];
let skiers, cats = [], sketch, clock = 0, uiClock = 0, windowPower = 0;

// ------------------------------------------------------------ time
/** @private */
function frame() {
  requestAnimationFrame(frame);
  view.timer.update();
  const dt = Math.min(0.1, view.timer.getDelta());
  clock += dt;
  if (!state.night) {
    // Fast speeds take several small steps, so skiers never jump past a turn.
    const total = dt * ui.speed, steps = Math.ceil(total / 0.09);
    for (let i = 0; i < steps; i++) { stepEconomy(total / steps); stepCrowd(total / steps, priceMood()); }
    if (state.hour >= 18.2) evening();
  } else driveCats(dt);
  const cloud = lerp(view.cloud ?? 0, { clear: 0.12, cloud: 0.75, snow: 0.95 }[state.weather], 1 - Math.exp(-dt * 0.8));
  view.cloud = cloud;
  const night = updateSky(state.hour, cloud, state.weather === 'snow', clock, dt);
  windowPower = night * 2.4 + 0.02;
  windows.emissiveIntensity = windowPower;
  drawCrowd(skiers, ui.lens === 'mood');
  view.cars.count = Math.round(view.cars.userData.bays * clamp(onHill() / Math.max(1, view.cars.userData.bays * 7), 0, 1));
  moveCamera(dt);
  view.renderer.render(view.scene, view.camera);
  if (document.body.classList.contains('intro')) return;
  placeLabels();
  uiClock += dt;
  if (uiClock > 0.5) {
    uiClock = 0;
    drawTop();
    if (state.night) return;
    if (!busy()) drawPanel();
    if (ui.pick && ui.tool === 'look' && !$('tray').matches(':active')) drawTray();
    if (['traffic', 'mood', 'snow'].includes(ui.lens)) paintLens(ui.lens);
    labelNumbers();
  }
}
/** @private Don't redraw the panel from under someone's finger, or while they are part-way through reading it with a keyboard. */
const busy = () => $('panel').matches(':active') || $('page').contains(document.activeElement);

/** @private */
function evening() { closeDay(); document.body.classList.add('night'); setTool('look'); drawTop(); drawReport(); startCats(); }

/** @private Snowcats work the groomed runs all night. */
function startCats() {
  const runs = openTrails().filter((t) => t.groom);
  cats = runs.slice(0, 7).map((t, i) => { const m = catModel(); view.scene.add(m); return { m, t, at: (i * 0.37 % 1) * (t.line.length - 2), way: i % 2 ? 1 : -1, off: (i % 3 - 1) * t.width * 0.25 }; });
}
/** @private */
function driveCats(dt) {
  state.hour = Math.min(20, state.hour + dt * 0.15);
  for (const c of cats) {
    c.at += c.way * dt * 1.5;
    if (c.at <= 0 || c.at >= c.t.line.length - 2) { c.way *= -1; c.off = -c.off; c.at = clamp(c.at, 0, c.t.line.length - 2.01); }
    const i = c.at | 0, a = c.t.line[i], b = c.t.line[i + 1], k = c.at - i, dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
    const x = lerp(a[0], b[0], k) + dz / l * c.off, z = lerp(a[1], b[1], k) - dx / l * c.off, y = heightAt(x, z);
    const ahead = heightAt(x + dx / l * 10 * c.way, z + dz / l * 10 * c.way);
    c.m.position.set(x, y, z);
    c.m.lookAt(x + dx / l * 10 * c.way, ahead, z + dz / l * 10 * c.way);
  }
}

// ------------------------------------------------------------ camera
const goal = { on: false, pos: new T.Vector3(), at: new T.Vector3() };
/** @private */
function flyTo(x, z, dist, high = 0.55, side = 0.15) {
  const y = heightAt(x, z);
  goal.at.set(x, y, z);
  goal.pos.set(x + side * dist, y + high * dist, z + dist);
  goal.on = true;
}
/** @private */
function moveCamera(dt) {
  const { camera, controls } = view, ease = 1 - Math.exp(-dt * 2.6);
  if (document.body.classList.contains('intro')) {
    const a = Math.sin(clock * 0.05) * 0.4;
    camera.position.set(Math.sin(a) * 1750 - 60, 520, 260 + Math.cos(a) * 1420);
    // The opening card covers one side, so aim the shot to leave the mountain in the open part.
    const wide = innerWidth > 860;
    controls.target.set(wide ? -260 : 0, wide ? 210 : 60, 60);
    camera.lookAt(controls.target);
    return;
  }
  if (goal.on) {
    camera.position.lerp(goal.pos, ease); controls.target.lerp(goal.at, ease);
    if (camera.position.distanceTo(goal.pos) < 4) goal.on = false;
  }
  controls.target.x = clamp(controls.target.x, -1150, 1150); controls.target.z = clamp(controls.target.z, -1150, 1150);
  controls.update();
  const floor = heightAt(camera.position.x, camera.position.z) + 9;
  if (Math.max(Math.abs(camera.position.x), Math.abs(camera.position.z)) < 1200 && camera.position.y < floor) camera.position.y = floor;
}

// ------------------------------------------------------------ labels
/** @private Each label gets a few spots it could sit, so a crowded one can slide along its run or lift. */
function makeLabels() {
  const along = (l, t) => [lerp(l.x0, l.x1, t), lerp(l.z0, l.z1, t)], top = view.summit;
  const list = [
    { text: `Granite Peak, ${Math.round(heightAt(top[0], top[1]) * 3.281 + 7200).toLocaleString('en-US')} ft`, cls: 'peak', spots: [top], up: 34 },
    ...state.lifts.map((l) => ({ text: l.name, cls: 'lift', kind: 'lifts', item: l, spots: [0.6, 0.42, 0.78, 0.25, 0.95].map((t) => along(l, t)), up: 26 })),
    ...state.trails.map((t) => ({ text: t.name, cls: '', kind: 'trails', item: t, spots: [0.45, 0.3, 0.62, 0.78, 0.15].map((f) => t.line[(t.line.length * f) | 0]), up: 10 })),
    ...state.buildings.map((b) => ({ text: BUILDINGS[b.type].name, cls: 'place', kind: 'buildings', item: b, spots: [[b.x, b.z]], up: b.type === 'parking' ? 8 : b.type === 'hotel' ? 34 : 22 }))
  ].filter((q) => ui.labels === 'all' || (ui.labels === 'lifts' && (q.cls === 'lift' || q.cls === 'peak')));
  $('labels').replaceChildren(...list.map((q) => {
    const d = document.createElement('div');
    d.className = q.cls;
    if (q.kind === 'trails') { const s = document.createElement('span'); s.textContent = LEVELS[q.item.level].sign; s.style.color = LEVELS[q.item.level].color; d.append(s); }
    d.append(q.text, q.note = document.createElement('small'));
    q.el = d; q.spots = q.spots.map(([x, z]) => new T.Vector3(x, heightAt(x, z) + q.up, z)); q.at = 0;
    return d;
  }));
  view.labels = list;
  labelNumbers();
  drawRibbons();
}

/** @private In the traffic, mood and snow views, labels carry the figures behind the colours. */
function labelNumbers() {
  const riders = new Map();
  if (ui.lens === 'mood') for (const s of crowd.list) { const on = s.mode === 'ski' ? s.trail : s.mode === 'queue' || s.mode === 'ride' ? s.lift : null; if (on) { const r = riders.get(on) || [0, 0]; r[0] += s.mood; r[1]++; riders.set(on, r); } }
  for (const q of view.labels) {
    let t = '';
    if (q.kind === 'lifts' && ui.lens === 'traffic') t = lineText(q.item);
    if (q.kind === 'trails' && ui.lens === 'traffic') t = `${q.item.count * FIG} people`;
    if (riders.has(q.item)) t = `${Math.round(riders.get(q.item)[0] / riders.get(q.item)[1])}%`;
    if (q.kind === 'trails' && ui.lens === 'snow') t = conditionName(q.item);
    if (q.note.textContent !== t) { q.note.textContent = t; }
    q.w = q.el.offsetWidth;
  }
}

const point = new T.Vector3();
/** @private The part of the screen not covered by bars and panels. */
function freeArea() {
  const w = view.renderer.domElement.clientWidth, h = view.renderer.domElement.clientHeight, narrow = innerWidth <= 860;
  const tray = $('tray').hidden ? 84 : h - $('tray').offsetTop;
  return { w, h, top: $('top').offsetHeight + 4, right: narrow ? w : w - 348, bottom: h - (narrow && document.body.classList.contains('panel') ? h * 0.56 : tray) };
}
/** @private Peaks and lifts are placed first. A label with no clear spot is hidden until you move. */
function placeLabels() {
  const { w, h, top, right, bottom } = freeArea(), used = [];
  if (!$('legend').hidden) { const l = $('legend'); used.push([l.offsetLeft, l.offsetTop, l.offsetWidth, l.offsetHeight]); }
  // The building being placed goes ahead of everything, so it is never lost under a label.
  for (const q of sketch.tag ? [sketch.tag, ...view.labels] : view.labels) {
    let spot = null;
    for (let n = 0; n < q.spots.length && !spot && !state.night && !(ui.tool === 'move' && q.item === ui.pick.item); n++) {
      const i = (q.at + n) % q.spots.length;        // stay put if the last spot still works
      point.copy(q.spots[i]).project(view.camera);
      const x = (point.x + 1) / 2 * w - q.w / 2, y = (1 - point.y) / 2 * h - 14;
      if (point.z < 1 && x > 4 && y > top && x + q.w < right - 4 && y < bottom - 28 && !used.some((u) => y < u[1] + u[3] + 3 && u[1] < y + 29 && x < u[0] + u[2] + 5 && u[0] < x + q.w + 5)) { spot = [x, y, q.w, 26]; q.at = i; }
    }
    q.box = spot;
    q.el.style.visibility = spot ? 'visible' : 'hidden';
    if (spot) { used.push(spot); q.el.style.transform = `translate(${spot[0] | 0}px,${spot[1] | 0}px)`; q.el.classList.toggle('off', q.item?.open === false); q.el.classList.toggle('on', !!q.item && ui.pick?.item === q.item); }
  }
}

/** @private A flat strip draped over the snow. */
function ribbon(line, width, colorAt, lift = 1.6) {
  const p = [], c = [], idx = [], col = new T.Color();
  line.forEach(([x, z], i) => {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l;
    col.set(colorAt(i));
    for (const s of [-1, 1]) { const qx = x + nx * width / 2 * s, qz = z + nz * width / 2 * s; p.push(qx, heightAt(qx, qz) + lift, qz); c.push(col.r, col.g, col.b); }
    if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
  });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); g.setIndex(idx);
  return new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false }));
}
/** @private */
const ring = (p, r) => Array.from({ length: 49 }, (_, i) => [p.x + Math.cos(i / 48 * 6.2832) * r, p.z + Math.sin(i / 48 * 6.2832) * r]);
/** @private What is selected, and the coloured runs of the trail map. */
function drawRibbons() {
  if (view.ribbons) view.scene.remove(view.ribbons);
  view.ribbons = new T.Group();
  const p = ui.pick, mark = '#ff7a45';
  if (p?.kind === 'trails') view.ribbons.add(ribbon(p.item.line, p.item.width * 0.5, () => mark));
  if (p?.kind === 'lifts') view.ribbons.add(ribbon(curve([[p.item.x0, p.item.z0], [p.item.x1, p.item.z1]]), 9, () => mark));
  if (p?.kind === 'buildings' && ui.tool === 'look') view.ribbons.add(ribbon(ring(p.item, BUILDINGS[p.item.type].r), 3, () => mark));
  if (ui.lens === 'map') for (const t of state.trails) view.ribbons.add(ribbon(t.line, 9, () => (t.open && !t.dead ? LEVELS[t.level].color : '#d93f12')));
  view.scene.add(view.ribbons);
}

// ------------------------------------------------------------ building
/** @private */
function setTool(tool) {
  if (ui.tool === 'move' && tool !== 'move' && ui.pick?.item.model) ui.pick.item.model.visible = true;
  ui.tool = tool; ui.sure = false;
  if (tool !== 'look' && tool !== 'move') ui.pick = null;
  ui.kind = { lift: 'double', trail: 36, building: 'lodge', move: ui.pick?.item.type }[tool];
  sketch.pts = []; sketch.hover = null; sketch.rot = 0;
  // A building appears in the middle of the view straight away, ready to drag, tap elsewhere or turn.
  if (tool === 'building') { const f = freeArea(), p = pickGround(f.right / 2, (f.top + f.h * 0.55) / 2); if (p) sketch.pts = [p]; }
  if (tool === 'move') { const b = ui.pick.item; sketch.pts = [{ x: b.x, z: b.z }]; sketch.rot = b.rot; b.model.visible = false; }
  $('view').classList.toggle('build', !['look', 'views'].includes(tool));
  if (tool !== 'look') document.body.classList.remove('panel');
  drawDock(); drawSketch(); drawRibbons();
}
/** @private */
const siting = () => ui.tool === 'building' || ui.tool === 'move';

/** @private Select a building, lift or trail, or clear the selection. */
function pick(kind, item) { ui.pick = item ? { kind, item } : null; ui.sure = false; if (item) document.body.classList.remove('panel'); drawTray(); drawRibbons(); }

/** @private Carry out a change to the hill. Skiers keep skiing, so remember how many are on each run. */
function reshape() {
  for (const t of state.trails) t.kept = t.count || 0;
  rebuild();
  for (const t of state.trails) t.count = t.kept;
  makeLabels(); paintLens(ui.lens); drawTop(); drawPanel();
}

/** @private Price the sketch and explain it in words a mountain manager would use. */
function plan() {
  const pts = sketch.pts, all = sketch.hover ? [...pts, sketch.hover] : pts;
  if (siting()) {
    const d = BUILDINGS[ui.kind], p = pts[0], moving = ui.tool === 'move';
    if (!p) return { text: 'Tap the ground to place it. The site is graded level for you.' };
    const dirt = gradePad({ x: p.x, z: p.z, r: d.r }, terrain.h.slice()), cost = (moving ? 0 : d.cost) + dirt * 1.1;
    const clash = state.buildings.some((b) => !(moving && b === ui.pick.item) && Math.hypot(b.x - p.x, b.z - p.z) < (BUILDINGS[b.type].r + d.r) * (b.type === ui.kind && b.type === 'parking' ? 0.98 : 0.85));
    const onRun = state.trails.find((t) => t.line.some((q) => Math.hypot(q[0] - p.x, q[1] - p.z) < t.width / 2 + d.r * 0.6)), poor = cost > state.cash;
    const why = clash ? 'Too close to another building.' : onRun ? `That would block ${onRun.name}.` : poor ? `It costs ${money(cost)}, more than you have.` : '';
    return { cost, bad: !!why, ok: moving ? `Move for ${money(cost)}` : `Build for ${money(cost)}`, text: why || `Drag it, or tap a new spot. Moves ${Math.round(dirt).toLocaleString('en-US')} m³ of earth.` };
  }
  if (ui.tool === 'lift') {
    if (!all.length) return { text: 'Tap where the lift loads, then where it unloads.' };
    if (all.length < 2) return { text: 'Now tap the top station.' };
    const [a, b] = all, len = Math.hypot(a.x - b.x, a.z - b.z), d = LIFTS[ui.kind], cost = d.cost + d.perM * len, drop = Math.abs(heightAt(a.x, a.z) - heightAt(b.x, b.z));
    const bad = len < 150 ? 'Too short to be worth a lift.' : drop < 25 ? 'That’s almost flat. Reach higher.' : '';
    return { cost, bad: !!bad || cost > state.cash, ok: pts.length === 2 ? `Build for ${money(cost)}` : '', text: bad || `${Math.round(len * 3.281).toLocaleString('en-US')} ft long, ${Math.round(drop * 3.281)} ft of vertical. ${money(cost)}.${cost > state.cash ? ' You can’t afford it yet.' : ''}` };
  }
  if (!all.length) return { text: 'Start at the top of a lift, then tap your way down.' };
  if (all.length < 2) return { text: 'Keep tapping downhill. Finish near a lift or another trail.' };
  const map = terrain.h.slice(), line = curve(all.map((p) => [p.x, p.z])), y = trailProfile(line, map), steep = steepest(line, y), dirt = gradeTrail(line, ui.kind, map);
  const length = line.length * 6, cost = length * ui.kind * 0.75 + dirt * 0.55, end = all[all.length - 1], start = all[0];
  const meets = (p) => state.trails.some((t) => t.line.some((q) => Math.hypot(q[0] - p.x, q[1] - p.z) < 45));
  const joined = liftsNear(end.x, end.z).length || meets(end) || liftTopNear(end.x, end.z), uphill = heightAt(start.x, start.z) < heightAt(end.x, end.z) + 8;
  const L = LEVELS[rate(steep)];
  return { cost, bad: uphill || cost > state.cash, ok: pts.length > 1 ? `Cut it for ${money(cost)}` : '', text: uphill ? 'Trails have to run downhill.' : `${L.sign} ${L.name}, ${Math.round(steep * 100)}% at its steepest, ${Math.round(dirt).toLocaleString('en-US')} m³ graded. ${money(cost)}.${cost > state.cash ? ' You can’t afford it yet.' : joined ? '' : ' It doesn’t reach a lift yet.'}` };
}

/** @private Trails snap to lift tops at the start, and lifts snap to lift tops at their base. */
function snap(p) {
  const top = liftTopNear(p.x, p.z, 55);
  if (top && ui.tool === 'trail' && !sketch.pts.length) return { x: top.x1 + top.dx * 4 + top.nx * 14, z: top.z1 + top.dz * 4 + top.nz * 14 };
  return p;
}

/** @private Show the sketch on the snow, coloured by how steep each stretch will ski. */
function drawSketch() {
  sketch.group.clear();
  if (sketch.tag) { sketch.tag.el.remove(); sketch.tag = null; }
  if (['look', 'views'].includes(ui.tool)) return drawTray();
  const tip = { ...plan(), placing: !siting() && sketch.pts.length > 0 }, all = sketch.hover ? [...sketch.pts, sketch.hover] : sketch.pts;
  sketch.tip = tip;
  if (siting() && sketch.pts.length) {
    const p = sketch.pts[0], m = buildingModel(ui.kind);
    m.position.set(p.x, heightAt(p.x, p.z), p.z); m.rotation.y = sketch.rot;
    const el = document.createElement('div');
    el.className = `place ${tip.bad ? 'no' : 'yes'}`; el.textContent = BUILDINGS[ui.kind].name;
    $('labels').append(el);
    sketch.tag = { el, at: 0, w: el.offsetWidth, spots: [new T.Vector3(p.x, heightAt(p.x, p.z) + 24, p.z)] };
    sketch.group.add(m, ribbon(ring(p, BUILDINGS[ui.kind].r), 3, () => (tip.bad ? '#d93f12' : '#1f8a4c')));
  } else if (all.length > 1) {
    const line = ui.tool === 'lift' ? curve(all.slice(0, 2).map((p) => [p.x, p.z])) : curve(all.map((p) => [p.x, p.z])), y = trailProfile(line);
    const grade = (i) => { const a = Math.max(0, i - 4), b = Math.min(line.length - 1, i + 4); return (y[a] - y[b]) / Math.max(1, Math.hypot(line[a][0] - line[b][0], line[a][1] - line[b][1])); };
    sketch.group.add(ribbon(line, ui.tool === 'lift' ? 5 : ui.kind, (i) => (ui.tool === 'lift' ? '#123f36' : LEVELS[rate(grade(i))].color)));
  }
  if (!siting()) for (const p of sketch.pts) { const m = new T.Mesh(new T.SphereGeometry(5, 14, 10), new T.MeshBasicMaterial({ color: '#d93f12' })); m.position.set(p.x, heightAt(p.x, p.z) + 3, p.z); sketch.group.add(m); }
  drawTray(tip);
}

/** @private */
function confirmBuild() {
  sketch.hover = null;
  const p = sketch.pts, tip = plan();
  if (tip.bad || !tip.ok) return;
  state.cash -= tip.cost;
  let what, made = null;
  if (ui.tool === 'move') { what = BUILDINGS[ui.kind].name; made = Object.assign(ui.pick.item, { x: p[0].x, z: p[0].z, rot: sketch.rot }); }
  else if (ui.tool === 'building') { what = BUILDINGS[ui.kind].name; made = { type: ui.kind, x: p[0].x, z: p[0].z, rot: sketch.rot }; state.buildings.push(made); }
  else if (ui.tool === 'lift') {
    const [a, b] = p, up = heightAt(a.x, a.z) < heightAt(b.x, b.z), lo = up ? a : b, hi = up ? b : a;
    what = LIFT_NAMES[state.lifts.length % LIFT_NAMES.length];
    state.lifts.push({ name: what, type: ui.kind, x0: lo.x, z0: lo.z, x1: hi.x, z1: hi.z, open: true });
  } else { what = TRAIL_NAMES[state.trails.length % TRAIL_NAMES.length]; state.trails.push({ name: what, width: ui.kind, groom: true, open: true, pts: p.map((q) => [q.x, q.z]) }); }
  const moved = ui.tool === 'move';
  reshape(); setTool('look');
  if (made) pick('buildings', made);
  toast(moved ? `${what} moved.` : `${what} is open.`);
}

/** @private What a tap landed on: a label, then a building, a lift, a run. Reach is generous for thumbs. */
function hit(cx, cy) {
  const r = $('view').getBoundingClientRect(), x = cx - r.left, y = cy - r.top;
  const q = view.labels.find((l) => l.box && l.item && x > l.box[0] - 4 && x < l.box[0] + l.box[2] + 4 && y > l.box[1] - 8 && y < l.box[1] + 34);
  if (q) return [q.kind, q.item];
  const ray = new T.Raycaster();
  ray.setFromCamera(new T.Vector2(x / r.width * 2 - 1, 1 - y / r.height * 2), view.camera);
  const on = ray.intersectObjects(state.buildings.map((b) => b.model))[0];
  if (on) { let m = on.object; while (!m.userData.building) m = m.parent; return ['buildings', m.userData.building]; }
  const away = (px, py, pz) => { point.set(px, py, pz).project(view.camera); return point.z < 1 ? Math.hypot((point.x + 1) / 2 * r.width - x, (1 - point.y) / 2 * r.height - y) : 1e9; };
  const near = state.buildings.map((b) => [away(b.x, b.y + 5, b.z), b]).sort((a, b) => a[0] - b[0])[0];
  if (near && near[0] < 24) return ['buildings', near[1]];
  for (const l of state.lifts) if (l.rope.some((p) => away(...p) < 14)) return ['lifts', l];
  const p = pickGround(cx, cy);
  if (!p) return [];
  const lot = state.buildings.find((b) => Math.hypot(b.x - p.x, b.z - p.z) < BUILDINGS[b.type].r);
  if (lot) return ['buildings', lot];
  return ['trails', state.trails.find((t) => t.line.some((c) => Math.hypot(c[0] - p.x, c[1] - p.z) < t.width / 2 + 3))];
}

/** @private */
function listen() {
  const canvas = $('view');
  let down = null, lastHover = 0, drag = null;
  // Dragging the building you are placing moves it. This runs before the camera hears the touch.
  $('stage').addEventListener('pointerdown', (e) => {
    if (!siting() || !sketch.pts.length || !e.isPrimary) return;
    const p = pickGround(e.clientX, e.clientY), b = sketch.pts[0];
    if (p && Math.hypot(p.x - b.x, p.z - b.z) < Math.max(BUILDINGS[ui.kind].r, view.camera.position.distanceTo(view.controls.target) * 0.05)) { drag = { x: b.x - p.x, z: b.z - p.z }; view.controls.enabled = false; }
  }, true);
  addEventListener('pointermove', (e) => {
    if (!drag || performance.now() - lastHover < 40) return;
    lastHover = performance.now();
    const p = pickGround(e.clientX, e.clientY);
    if (p) { sketch.pts = [{ x: p.x + drag.x, z: p.z + drag.z }]; drawSketch(); }
  });
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { if (drag) { drag = null; view.controls.enabled = true; } });
  canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; goal.on = false; });
  canvas.addEventListener('pointermove', (e) => {
    if (!['lift', 'trail'].includes(ui.tool) || e.pointerType === 'touch' || e.buttons || performance.now() - lastHover < 60) return;
    if (ui.tool === 'lift' && sketch.pts.length === 2) return;
    lastHover = performance.now();
    const p = pickGround(e.clientX, e.clientY);
    if (p) { sketch.hover = snap(p); drawSketch(); }
  });
  canvas.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
    if (ui.tool === 'views') return setTool('look');
    if (ui.tool === 'look') return state.night ? undefined : pick(...hit(e.clientX, e.clientY));
    const p = pickGround(e.clientX, e.clientY);
    if (!p) return;
    if ((ui.tool === 'lift' && sketch.pts.length === 2) || siting()) sketch.pts = [];
    sketch.pts.push(snap(p)); sketch.hover = null; drawSketch();
  });
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-do]'); if (b) { act[b.dataset.do](b.dataset.v, b.dataset.k); if ($('page').contains(document.activeElement)) document.activeElement.blur(); } });
  document.addEventListener('input', (e) => { if (e.target.id === 'price') { state.price = +e.target.value; $('priceNow').textContent = `$${state.price}`; $('priceNote').textContent = priceNote(); } });
  document.addEventListener('change', (e) => { if (e.target.id === 'price') e.target.blur(); });
  document.addEventListener('keydown', (e) => {
    if (document.body.classList.contains('intro')) return;
    if (e.key === 'Escape') act.cancel();
    if (e.key === 'Enter' && !['look', 'views'].includes(ui.tool) && document.activeElement === document.body) confirmBuild();
    if (e.key === 'Backspace' && !siting()) act.back();
    if (e.key === ' ' && document.activeElement === document.body) { e.preventDefault(); act.speed(ui.speed ? 0 : 1); }
  });
  $('panelBtn').addEventListener('click', () => { setTool('look'); document.body.classList.toggle('panel'); });
}

const act = {
  speed(v) { ui.speed = +v; drawSpeed(); },
  tab(v) { ui.tab = v; drawPanel(); $('page').scrollTop = 0; },
  tool(v) {
    if (v === ui.tool && v === 'views') return setTool('look');
    if (state.night && v !== 'look') return toast('Wait for morning to build.');
    setTool(v);
  },
  kind(v) { ui.kind = ui.tool === 'trail' ? +v : v; drawSketch(); },
  confirm: confirmBuild,
  back() { sketch.pts.pop(); sketch.hover = null; drawSketch(); },
  cancel() { if (ui.tool === 'look') pick(); else setTool('look'); },
  turn(v) {
    const by = v * Math.PI / 12;
    if (siting()) { sketch.rot += by; return drawSketch(); }
    const b = ui.pick.item;
    b.rot += by; b.model.rotation.y = b.rot;
    if (b.type === 'parking') reshape();       // its asphalt, cars and road turn with it
  },
  move() { setTool('move'); },
  remove() {
    if (!ui.sure) { ui.sure = true; return drawTray(); }
    const { kind, item } = ui.pick, back = kind === 'buildings' ? BUILDINGS[item.type].cost / 2 : kind === 'lifts' ? (LIFTS[item.type].cost + LIFTS[item.type].perM * item.len) / 2 : 0;
    state[kind].splice(state[kind].indexOf(item), 1); state.cash += back;
    pick(); reshape(); sendAway(item);
    toast(`Removed.${back ? ` You got ${money(back)} back.` : ' The trees grow back.'}`);
  },
  pickOpen() { ui.pick.item.open = !ui.pick.item.open; drawTray(); drawRibbons(); drawPanel(); },
  pickGroom() { ui.pick.item.groom = !ui.pick.item.groom; drawTray(); drawPanel(); },
  lens(v) { ui.lens = v || null; paintLens(ui.lens); drawLegend(); drawRibbons(); labelNumbers(); drawTray(); },
  labels(v) { ui.labels = v; makeLabels(); drawTray(); },
  camera(v) { const s = view.summit; ({ front: () => flyTo(20, 120, 1500, 0.34, 0), above: () => flyTo(20, 60, 60, 26, 0), village: () => flyTo(PLAZA.x, PLAZA.z + 20, 230, 0.45, -0.4), summit: () => flyTo(s[0], s[1] + 60, 380, 0.4, 0.5) })[v](); },
  look(v, k) { const q = state[k][v]; pick(k, q); if (k === 'lifts') flyTo((q.x0 + q.x1) / 2, (q.z0 + q.z1) / 2, q.len * 0.9); else { const p = q.line[(q.line.length / 2) | 0]; flyTo(p[0], p[1], 430); } },
  toggle(v, k) { state[k][v].open = !state[k][v].open; drawRibbons(); drawPanel(); },
  groom(v) { state.trails[v].groom = !state.trails[v].groom; drawPanel(); toast(state.trails[v].groom ? 'The cats will groom it tonight.' : 'Left natural from tonight.'); },
  snow() { state.snowmaking = !state.snowmaking; drawPanel(); },
  loan(v) { v = +v < 0 ? -Math.min(-v, state.debt) : +v; state.debt += v; state.cash += v; drawPanel(); drawTop(); },
  morning() {
    $('report').hidden = true; document.body.classList.remove('night');
    for (const c of cats) view.scene.remove(c.m);
    cats = [];
    reshape(); nextMorning(); drawTop(); drawPanel();
  },
  visit(v) { start(+v); }
};

/** @private */
function start(n) {
  for (const c of cats) view.scene.remove(c.m);
  cats = []; ui.pick = null; ui.lens = null; paintLens(null); drawLegend(); $('report').hidden = true;
  loadResort(n); openDay(); warmUp();
  document.body.classList.remove('intro', 'panel', 'night');
  ui.tab = n ? 'mountain' : 'progress'; ui.speed = 1;
  makeLabels(); setTool('look'); drawTop(); drawSpeed(); drawPanel();
  view.camera.position.set(-420, 560, 1700); view.controls.target.set(0, 180, 60);
  if (n) flyTo(20, 170, 1230, 0.4, -0.2); else flyTo(0, 390, 720, 0.42, -0.3);
}

/** @private Run the first part of the morning so the mountain is already alive when you arrive. */
function warmUp() { for (let i = 0; i < 2400; i++) { stepEconomy(0.048); stepCrowd(0.09, priceMood()); } }

/** @private Let the page paint between slow steps. */
const breathe = () => new Promise((r) => setTimeout(r, 30));

/** @private */
async function boot() {
  $('starts').innerHTML = [['Start with one chair', 'Opening day. Two runs, $95,000 and a lot of mountain.'], ['Jump to season four', 'A busy ski area that has outgrown its lifts.'], ['Visit season ten', 'Five lifts, thirteen trails and the summit open.']].map(([t, n], i) => `<button data-n="${i}" disabled>${t}<small>${n}</small></button>`).join('');
  await breathe();
  setupScene($('view'));
  generate();
  $('loading').textContent = 'Planting the forest…';
  await breathe();
  buildGround();
  let high = 0;
  terrain.raw.forEach((y, i) => { const x = (i % 401) * 6 - 1200, z = (i / 401 | 0) * 6 - 1200; if (y > high && Math.abs(x) < 400 && z > -1050) { high = y; view.summit = [x, z]; } });
  sketch = { pts: [], hover: null, group: new T.Group() };
  view.scene.add(sketch.group);
  skiers = skierMesh();
  view.scene.add(skiers);
  view.timer = new T.Timer();
  ui.tool = 'look'; ui.speed = 1;
  loadResort(RESORTS.length - 1); openDay(); warmUp();
  makeLabels(); listen();
  $('loading').textContent = '';
  $('starts').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) start(+b.dataset.n); });
  for (const b of $('starts').children) b.disabled = false;
  frame();
}
window.powder = { state, view, crowd, ui, start, flyTo, act };   // for poking at the game from the console
boot().catch((e) => { $('loading').textContent = `This device couldn’t start the 3D view (${e.message}). Try a desktop browser with WebGL on.`; });
