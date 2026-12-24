// Starts the game, runs the frame loop, and handles building, selecting, views and the camera.
import * as T from '../vendor/three.js';
import { land, HALF, heightAt, route, curve, clamp, lerp } from './terrain.js';
import { view, setupScene, snapshot, buildGround, updateSky, pickGround } from './scene.js';
import { skierMesh, skiMesh, catModel, eventModel, windows, glow } from './models.js';
import { rideTrack } from './coaster.js';
import { overhaul, replace, wornOut, nameOf } from './upkeep.js';
import { fenceProblem, fenceLength, fencePrice, fenceModel, runFences, along as fenceSpots } from './fences.js';
import { kitLight, kitSky } from './kit.js';
import { lessDetail, readyDetail } from './detail.js';
import { buildingModel, STYLES } from './buildings.js';
import { state, loadSaved, save, rebuild, buyPeak, peakPrice, openTrails, onTrail, leadsOn, ropeLine, liftPrice, steepest, JOIN } from './resort.js';
import { flat, wild, runOf } from './runs.js';
import { fresh, helpFor } from './pickers.js';
import { exposure, sunAt, water } from './weather.js';
import { AREAS, LANES, areaPrice, areaProblem, inside, outline } from './areas.js';
import { doors, pathProblem, pathSnap } from './paths.js';
import { ribbon, ring, wipe } from './draw.js';
import { past, setupEdit, restHist, forget, change, undo, redo, acres, notMine, trailPrice, gunPrice, lightPrice, siteProblem, liftProblem, trailFacts, trailRibbon, snapTop, makeGrips, placeGrips, sketchGrip, cancelDrag, dragging, removeBend, keepPath, begin, commit, strokeStart, strokeAt, strokeEnd } from './edit.js';
import { FEATS, newFeat, drawPark, featSpot, span, studyPark } from './park.js';
import { crowd, stepCrowd, drawCrowd, sendRider, onHill, FIG } from './skiers.js';
import { wornTomorrow, hirePrice, openDay, stepEconomy, closeDay, nextMorning, priceMood, fairPrice, fairTram, ridePrice, tramPrice } from './economy.js';
import { LIFTS, capacity, BUILDINGS, FENCES, spec, specOf, LEVELS, STAGES, PLAZA } from './data.js';
import { $, ui, money, drawTop, drawSpeed, drawPanel, drawDock, drawTray, drawParkFigures, drawLegend, drawReport, lineText, clockText, priceNote, tramNote, showAsks, toast } from './ui.js';
import { atBase } from './site.js';
import { stepLife } from './life.js';
import { demoResort } from './demo.js';
import { paintLens, conditionName, patrolledText } from './lenses.js';
import { drawBanner, drawGuide } from './season-ui.js';
import { setupSound, hear, mute as muteSound, thump } from './sound.js';
import { openHelp, resetFeel, setupHelp } from './help.js';
import { setupMenu, listenMenu, menuActs, openMenu, drawMenu, inMenu, pickBase, store } from './menu.js';
import { saves, newId, readSave, setThumb } from './saves.js';
import { EVENTS, settleHosts, filmed, onFilm, tvRuns, setHost, standsFor, showRun, setPlan, bookedOn, answer, SEASON, book, unbook, endSeason, held } from './events.js';
import { CAT, catCount, groomPlan, nightOn, closing, dayCats, freshRuns, catFor, groomNow, dayMinutes } from './ops.js';

const TRAIL_NAMES = ['Cornice', 'Backlight', 'Cold Smoke', 'Tumbleweed', 'Ptarmigan', 'Second Cup', 'Lost Glove', 'Moose Drool', 'Afterglow', 'Switchback', 'Ghost Pine', 'Last Call'];
const LIFT_NAMES = ['Ridgeline', 'Alpenglow', 'Bluebird', 'North Star', 'Cascade', 'Lookout'];
let skiers, skis, cats = [], sketch, clock = 0, uiClock = 0, windowPower = 0, savedHour = 0, lost = false;

// ------------------------------------------------------------ time
/** @private */
function frame() {
  requestAnimationFrame(frame);
  if (lost) return;
  view.timer.update();
  const dt = Math.min(0.1, view.timer.getDelta());
  clock += dt; easeOff(dt);
  if (!state.night) {
    // Fast speeds take several small steps, so skiers never jump past a turn.
    if (ui.skip) skipOn();
    const total = ui.skip ? 0 : dt * ui.speed, steps = Math.ceil(total / 0.09);
    for (let i = 0; i < steps; i++) { stepEconomy(total / steps); stepCrowd(total / steps, priceMood()); }
    if (state.hour >= closing()) { if (state.slot) evening(); else ui.speed = 0; }     // the resort behind the menu never closes
  } else driveCats(dt);
  const cloud = lerp(view.cloud ?? 0, { clear: 0.12, cloud: 0.75, snow: 0.95 }[state.weather], 1 - Math.exp(-dt * 0.8));
  view.cloud = cloud;
  const night = updateSky(state.hour, cloud, state.weather === 'snow', clock, dt);
  windowPower = night * 2.4 + 0.02;
  windows.emissiveIntensity = windowPower; kitLight(night);
  glow.opacity = night * 0.36 * ((nightOn() || state.event?.night) && !state.night ? 1 : 0.25);
  stepLife(dt * Math.min(3, ui.speed));
  drawCrowd(skiers, skis, ui.lens === 'mood');
  if (!state.night) showDayCats();
  hear(dt, cats);
  if (!state.night && ui.speed) for (const m of view.carts || []) rideTrack(m, dt * Math.min(3, ui.speed));
  view.cars.count = Math.round(view.cars.userData.bays * clamp(onHill() / Math.max(1, view.cars.userData.bays * 7), 0, 1));
  if (view.show) view.show.userData.fans.forEach((m, i) => { m.position.y = Math.abs(Math.sin(clock * 5 + i * 1.6)) * (state.event && state.hour >= state.event.from && state.hour < state.event.to ? 0.9 : 0); });
  if (view.show?.userData.torches) {
    const out = crowd.list.filter((s) => s.racer?.torch);
    view.show.userData.torches.forEach((m, i) => { const s = out[i]; m.visible = !!s; if (s) { m.position.set(s.x + 1.2, s.y + 5, s.z); m.scale.y = 1 + 0.25 * Math.sin(clock * 11 + i * 2); } });
  }
  moveCamera(dt);
  // Nothing moves while the game is paused and the view is still, so its shadows can stay as they are.
  view.idle = !ui.speed && !ui.skip && !state.night && lastView.equals(view.camera.position);
  lastView.copy(view.camera.position);
  view.renderer.render(view.scene, view.camera);
  if (document.body.classList.contains('intro')) return;
  $('needle').style.transform = `rotate(${view.controls.heading()}rad)`;
  if (inMenu()) return;
  placeLabels(); placeGrips();
  uiClock += dt;
  if (uiClock > 0.5) {
    uiClock = 0; restHist(); showAsks();
    if (state.event?.over && view.show) showEvent();          // gates and arches come down, and the run opens again
    if (state.event?.fresh) { state.event.fresh = false; if (ui.speed > 1) { ui.speed = 1; drawSpeed(); } }
    drawTop(); drawBanner(); drawGuide();
    if (ui.finished) { ui.finished = false; toast('That’s the basics. The mountain is yours.'); }
    if (state.night) return;
    if (Math.floor(state.hour) !== savedHour) { savedHour = Math.floor(state.hour); save(); if (state.trails.some((t) => t.style === 'mogul')) view.repaint(); }
    if (freshRuns.length) { toast(`The snowcat is done. ${freshRuns.map((t) => `${t.name} ${t.style ? 'has good bumps' : 'is smooth'} again.`).join(' ')}`); freshRuns.length = 0; view.repaint(); }
    for (const l of state.lifts) if (held(l) !== !!l.told) { l.told = held(l); toast(`${l.name} ${l.told ? 'has stopped. It should run again by ' + (l.hold[1] > 12 ? '1 PM' : 'noon') : 'is running again'}.`); }
    if (!busy()) drawPanel();
    if (ui.pick && ui.tool === 'look' && !$('tray').matches(':active')) drawTray();
    if (['traffic', 'mood', 'snow'].includes(ui.lens)) paintLens(ui.lens);
    labelNumbers();
  }
}
// Drop the sharpness a little at a time on a device that can't keep up. Skiers stay just as smooth.
let slow = 0, sharp = 0;
/** @private */
function easeOff(dt) {
  if (document.hidden || !ui.playing) return;
  slow = clamp(slow + (dt > 0.034 ? dt : -dt * 2), 0, 3);
  if (slow < 2.5) return;
  sharp ||= view.renderer.getPixelRatio();
  slow = 0;
  // The sharpest pixels go first, then far-off detail. The picture never gets so soft that signs blur.
  if (sharp > 1.3) { sharp = Math.max(1.3, sharp * 0.85); view.renderer.setPixelRatio(sharp); }
  else if (!lessDetail() && sharp > 1) { sharp = 1; view.renderer.setPixelRatio(1); }
}
/** @private Run the day as fast as the device can, and stop for anything the player should see. */
function skipOn() {
  const until = performance.now() + 24, v = state.event, wait = v && state.hour < v.from ? v.from : 99;
  while (performance.now() < until && state.hour < closing()) {
    stepEconomy(0.09); stepCrowd(0.09, priceMood());
    if (state.hour >= wait || v?.fresh) { ui.skip = false; ui.speed = 1; drawSpeed(); drawTop(); drawBanner(); return; }
  }
  if (state.hour >= closing()) { ui.skip = false; ui.speed = 1; drawSpeed(); }
}
/** @private Don't redraw the panel from under someone's finger, or while they are part-way through reading it with a keyboard. */
const busy = () => $('panel').matches(':active') || $('page').contains(document.activeElement);

/** @private */
function evening() { const on = innerWidth < 700 ? 200 : -160;             // on a phone the report covers the lower half
  closeDay(); flyTo(PLAZA.x + on * Math.sin(PLAZA.rot), PLAZA.z + on * Math.cos(PLAZA.rot), 620, 0.5, -0.2, PLAZA.rot); setThumb(state.slot, snapshot()); document.body.classList.add('night'); setTool('look'); drawTop(); drawBanner(); drawGuide(); drawReport(); startCats(); showEvent(); store(); }

/** @private */
function parkCats() { for (const c of cats) view.scene.remove(c.m); cats = []; }
/** @private Snowcats out in the daytime. */
function showDayCats() {
  for (const c of cats) if (!dayCats.includes(c.job)) view.scene.remove(c.m);
  cats = dayCats.map((job) => cats.find((c) => c.job === job) || { job, m: catModel() });
  for (const { job, m } of cats) {
    const { x, z, yaw } = job, dx = Math.sin(yaw) * 10, dz = Math.cos(yaw) * 10;
    view.scene.add(m);
    m.children[2].visible = false;                 // no headlight spill by day
    m.position.set(x, heightAt(x, z), z);
    m.lookAt(x + dx, heightAt(x + dx, z + dz), z + dz);
  }
}
/** @private Each shed's snowcats work the runs they were given, all night. */
function startCats() {
  parkCats();
  const runs = openTrails().filter((t) => t.smooth);
  cats = runs.slice(0, Math.min(12, catCount())).map((t, i) => { const m = catModel(); view.scene.add(m); return { m, t, at: (i * 0.37 % 1) * (t.line.length - 2), way: i % 2 ? 1 : -1, off: (i % 3 - 1) * t.width * 0.25 }; });
}
/** @private */
function driveCats(dt) {
  state.hour = Math.min(Math.max(state.hour, 20), state.hour + dt * 0.15);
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
const lastView = new T.Vector3();
const goal = { on: false, pos: new T.Vector3(), at: new T.Vector3() };
/** @private */
function flyTo(x, z, dist, high = 0.55, side = 0.15, face = 0) {
  const y = heightAt(x, z), c = Math.cos(face), s = Math.sin(face);      // `face` is the way a village is turned
  goal.at.set(x, y, z);
  goal.pos.set(x + (side * c + s) * dist, y + high * dist, z + (c - side * s) * dist);
  goal.on = true;
}
/** @private Go and look at something without turning the view. It ends up in the middle of the space the panels leave. */
function lookAt(x, z, dist) {
  const { camera, controls } = view, a = controls.heading(), tilt = clamp(controls.tilt(), 0.5, 1.12), f = freeArea(), left = innerWidth <= 860 ? 0 : 8;
  const k = dist * 2 * Math.tan(camera.fov * Math.PI / 360) / f.h, dx = ((f.right + left) / 2 - f.w / 2) * k, dy = clamp(((f.top + f.bottom) / 2 - f.h / 2) * k / Math.cos(tilt), -dist * 0.5, dist * 0.5);
  const tx = x - Math.cos(a) * dx - Math.sin(a) * dy, tz = z + Math.sin(a) * dx - Math.cos(a) * dy, y = heightAt(x, z), out = Math.sin(tilt) * dist;
  goal.at.set(tx, y, tz);
  goal.pos.set(tx + Math.sin(a) * out, y + Math.cos(tilt) * dist, tz + Math.cos(a) * out);
  goal.on = true;
}
/** @private Put up, move or take down what the day's event needs. */
function showEvent() {
  if (view.show) { view.scene.remove(view.show); view.show.traverse((m) => m.geometry?.dispose()); view.show = null; }
  const v = state.event;
  if (v && !v.over && (!v.trail || state.trails.includes(v.trail))) { view.show = eventModel(v, PLAZA, standsFor(v.trail)); view.scene.add(view.show); }
  view.shadowAge = 99;
}
const down = new T.Raycaster(new T.Vector3(), new T.Vector3(0, -1, 0));
/** @private Where a ray first meets a building. */
function solid(ray) {
  const hits = [];
  for (const b of state.buildings) if (b.model && ray.ray.distanceSqToPoint(b.model.position) < 4900) ray.intersectObjects(b.model.userData.simple, true, hits);
  return hits.length ? hits.reduce((a, q) => (q.distance < a.distance ? q : a)).point : null;
}
/** @private */
function moveCamera(dt) {
  const { camera, controls } = view, ease = 1 - Math.exp(-dt * 2.6);
  if (document.body.classList.contains('intro')) {
    const a = Math.sin(clock * 0.05) * 0.4;
    camera.position.set(Math.sin(a) * 2400, 900, 260 + Math.cos(a) * 2300);
    // The opening card covers one side, so aim the shot to leave the mountain in the open part.
    const wide = innerWidth > 860;
    controls.target.set(wide ? -400 : 0, wide ? 210 : -40, 0);
    camera.lookAt(controls.target);
    return;
  }
  if (goal.on && !view.still) {
    camera.position.lerp(goal.pos, ease); controls.target.lerp(goal.at, ease);
    if (camera.position.distanceTo(goal.pos) < 4) goal.on = false;
  }
  controls.update(dt);
  const floor = heightAt(camera.position.x, camera.position.z) + 4;
  if (Math.abs(camera.position.x) < HALF && Math.abs(camera.position.z) < HALF && camera.position.y < floor) camera.position.y = floor;
  // Lift the view over a roof instead of ending up inside a building.
  down.ray.origin.set(camera.position.x, camera.position.y + 90, camera.position.z);
  const roof = solid(down);
  if (roof && camera.position.y < roof.y + 3) { camera.position.y = lerp(camera.position.y, roof.y + 3, 1 - Math.exp(-dt * 8)); camera.lookAt(controls.target); }
  const close = clamp(camera.position.distanceTo(controls.target) * 0.02, 0.8, 4);      // see things right in front of you when you're near, and stay steady from afar
  if (Math.abs(camera.near - close) > 0.1) { camera.near = close; camera.updateProjectionMatrix(); }
}

// ------------------------------------------------------------ labels
/** @private Each label gets a few spots it could sit, so a crowded one can slide along its run or lift. */
function makeLabels() {
  const along = (l, t) => { const p = l.rope[Math.round(t * (l.rope.length - 1))]; return [p[0], p[2]]; }, summit = (q, i) => ({ text: `${q.name}, ${Math.round(q.y * 3.281 + 7200).toLocaleString('en-US')} ft`, cls: state.owned.length && !state.owned.includes(i) ? 'peak wild' : 'peak', spots: [[q.x, q.z]], up: 34 });
  const list = [
    ...land.peaks.map(summit),
    ...state.lifts.map((l) => ({ text: l.name, cls: 'lift', kind: 'lifts', item: l, spots: [0.6, 0.42, 0.78, 0.25, 0.95].map((t) => along(l, t)), up: 26 })),
    ...state.trails.map((t) => ({ text: t.name, cls: '', kind: 'trails', item: t, spots: [0.45, 0.3, 0.62, 0.78, 0.15].map((f) => t.line[(t.line.length * f) | 0]), up: 10 })),
    ...state.areas.map((a) => ({ text: a.name, cls: 'place', kind: 'areas', item: a, spots: [[(a.box[0] + a.box[2]) / 2, (a.box[1] + a.box[3]) / 2]], up: 6 })),
    ...state.buildings.filter((b) => !BUILDINGS[b.type].bare).map((b) => ({ text: `${specOf(b).name}${BUILDINGS[b.type].site && (b.level < 3 || b.due) ? ', going up' : ''}`, cls: 'place', kind: 'buildings', item: b, spots: [[b.x, b.z]], up: b.type === 'parking' ? 8 : b.type === 'hotel' ? 34 : 22 }))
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
    if (q.kind === 'trails' && ui.lens === 'patrol') t = `${patrolledText(q.item)}${q.item.hurt ? `, ${q.item.hurt} hurt` : ''}`;
    if (q.kind === 'trails' && catFor(q.item)) t = 'Grooming';
    if (q.note.textContent !== t) { q.note.textContent = t; }
    q.w = q.el.offsetWidth;
  }
}

const point = new T.Vector3();
// The bar and banner change height with the phone, the text size and what they say, so whatever sits below them goes by these.
const high = (id, gap = 8) => { const h = $(id).offsetHeight; return h && h + gap; };
const stack = new ResizeObserver(() => {
  const set = (name, v) => document.documentElement.style.setProperty(name, `${v}px`);
  set('--bar', high('top', 0)); set('--banner', high('event')); set('--row', Math.max(high('hist'), high('legend'), high('guide')));
});
for (const id of ['top', 'event', 'hist', 'legend', 'guide']) stack.observe($(id));

/** @private The part of the screen not covered by bars and panels. */
function freeArea() {
  const w = view.renderer.domElement.clientWidth, h = view.renderer.domElement.clientHeight, narrow = innerWidth <= 860;
  const tray = $('tray').hidden ? 84 : h - $('tray').offsetTop;
  if (innerHeight <= 480 && innerWidth > 600) return { w, h, top: $('top').offsetHeight + 4, right: $('tray').hidden && !document.body.classList.contains('panel') ? w : w - 346, bottom: h - 70 };   // a phone on its side keeps its cards at the right
  return { w, h, top: $('top').offsetHeight + 4, right: narrow || (document.body.classList.contains('slim') && !state.night) ? w : w - 348, bottom: h - (narrow && document.body.classList.contains('panel') ? h * 0.56 : tray) };
}
/** @private Peaks and lifts are placed first. A label with no clear spot is hidden until you move. */
function placeLabels() {
  const { w, h, top, right, bottom } = freeArea(), used = [];
  for (const l of [$('legend'), $('hist'), $('event'), $('guide')]) if (!l.hidden) used.push([l.offsetLeft, l.offsetTop, l.offsetWidth, l.offsetHeight]);
  // The building being placed goes ahead of everything, so it is never lost under a label.
  for (const q of sketch.tag ? [sketch.tag, ...view.labels] : view.labels) {
    let spot = null;
    for (let n = 0; n < q.spots.length && !spot && !state.night; n++) {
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

/** @private The runs a camera can see, and those a televised event would use: blue where they're on film, red where not. */
function filmLines(group, cam, cams = state.buildings.filter((b) => b.type === 'camera')) {
  const wanted = tvRuns(), reach = specOf(cam).reach;
  for (const t of openTrails()) if (wanted.includes(t) || t.line.some((p) => Math.hypot(p[0] - cam.x, p[1] - cam.z) < reach)) { const seen = filmed(t, cams); group.add(ribbon(t.line, 7, (i) => (seen[i] ? '#2477c9' : '#d93a2b'))); }
}
/** @private What is selected, and the coloured runs of the trail map. */
function drawRibbons() {
  view.ribbons ||= new T.Group();
  wipe(view.ribbons);
  const p = ui.pick, mark = '#ff7a45';
  if (p?.kind === 'trails') view.ribbons.add(ribbon(p.item.line, p.item.width * 0.5, () => mark));
  if (p?.kind === 'paths') view.ribbons.add(ribbon(p.item.line, p.item.width, () => mark));
  if (p?.kind === 'lifts') view.ribbons.add(ribbon(fenceSpots(ropeLine(p.item), 6), 9, () => mark));
  if (p?.kind === 'areas') view.ribbons.add(ribbon(p.item.line, 4, () => mark));
  if (p?.kind === 'fences') view.ribbons.add(ribbon(fenceSpots(p.item.pts, 6), 3, () => mark));
  if (p?.kind === 'buildings' && ui.tool === 'look') view.ribbons.add(ribbon(ring(p.item, BUILDINGS[p.item.type].r), 3, () => mark));
  if (p?.kind === 'buildings' && p.item.type === 'camera') filmLines(view.ribbons, p.item);
  if (p?.kind === 'buildings' && specOf(p.item).reach) view.ribbons.add(ribbon(ring(p.item, specOf(p.item).reach), 5, () => mark));
  if (ui.park && ui.feat == null) view.ribbons.add(ribbon(ui.park.line, 1.5, () => mark));
  if (ui.lens === 'map') for (const t of state.trails) view.ribbons.add(ribbon(t.line, 9, () => (t.open && !t.dead ? LEVELS[t.level].color : '#d93f12')));
  view.scene.add(view.ribbons);
}

// ------------------------------------------------------------ building
/** @private The nearest place to a point where the chosen building may go, so it never starts out blocked. */
function freeSpot(p) {
  for (let r = 0; r < 260; r += 18) for (let i = 0; i < Math.max(1, r / 6); i++) {
    const a = i / Math.max(1, r / 6) * Math.PI * 2, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
    if (!siteProblem(ui.kind, x, z)) return { x, z };
  }
  return p;
}
/** @private Where a new building appears: in the middle of the view, or by the square when nothing can stand there or it belongs in the village. */
function firstSpot() {
  const f = freeArea(), p = pickGround(f.right / 2, (f.top + f.h * 0.55) / 2), q = p && freeSpot(p);
  const village = ['base', 'stay', 'village', 'fun'].includes(ui.group) || !state.buildings.some((b) => BUILDINGS[b.type].group === ui.group);
  if (q && !siteProblem(ui.kind, q.x, q.z) && !(village && Math.hypot(q.x - PLAZA.x, q.z - PLAZA.z) > 400)) return q;
  const home = freeSpot(PLAZA);
  lookAt(home.x, home.z, 420);
  return home;
}
/** @private */
function setTool(tool) {
  cancelDrag();
  ui.tool = tool; ui.bend = null;
  if (tool !== 'look') ui.pick = null;
  if (tool !== 'park') ui.park = null;
  ui.ask = null; ui.refit = ui.tucked = false; sketch.bent = false;
  if (tool === 'lift') ui.lift ||= fresh();
  ui.kind = { lift: ui.lift?.type, trail: runOf({ style: ui.run }).widths[0][0], building: 'lodge', trees: 'plant' }[tool];
  ui.group = 'base'; ui.styles = false;
  // One finger paints with the tree brush, so moving the view takes two.
  view.controls.brush = tool === 'trees';
  sketch.pts = []; sketch.hover = null; sketch.rot = 0; sketch.turned = false;
  // A building appears in the middle of the view straight away, ready to drag, tap elsewhere or turn.
  if (tool === 'building') sketch.pts = [firstSpot()];
  // Lifts and trails need room to draw, so step back from a close-up.
  if (['lift', 'trail'].includes(tool) && view.camera.position.distanceTo(view.controls.target) < 420) { const at = view.controls.target; lookAt(at.x, at.z, 900); }
  $('view').classList.toggle('build', !['look', 'views'].includes(tool));
  if (tool !== 'look') document.body.classList.remove('panel');
  drawDock(); drawSketch(); drawRibbons(); showAsks();
}
/** @private Placing a building, or drawing something from point to point. */
const DRAWN = { fence: 'rope', path: '6', area: 'peak' };          // groups drawn from point to point, and the kind each starts with
const siting = () => ui.tool === 'building' && !DRAWN[ui.group], lining = () => ['lift', 'trail'].includes(ui.tool) || (ui.tool === 'building' && !!DRAWN[ui.group]);

/** @private Select a building, lift or trail, or clear the selection. */
function pick(kind, item) { ui.refit = false; ui.ask = null; ui.pick = item ? { kind, item } : null; ui.bend = null; if (item) document.body.classList.remove('panel'); drawTray(); drawRibbons(); makeGrips(); showAsks(); }

/** @private Open the park builder on a run. */
function openPark(t) {
  if (!t) return toast('Cut a run first, then turn it into a park.');
  setTool('look'); ui.pick = null;
  ui.park = t; ui.feat = null; ui.tool = 'park';
  drawDock(); makeGrips(); drawTray(); drawRibbons();
  const p = t.line[(t.line.length * 0.45) | 0];
  flyTo(p[0], p[1], innerWidth < 700 ? 520 : 400, 0.62, 0.25);
}
/** @private The run already used as a park, or the one that would take a jump best. */
const bestRun = () => openTrails().find((t) => t.feats.length) || openTrails().filter((t) => t.level < 2 && !t.style).sort((a, b) => b.width - a.width)[0] || state.trails[0];
/** @private Look at the selected feature from below and to the side, where its shape shows. It sits above the tray, not behind it. */
function lookFeat() {
  const f = ui.park.feats[ui.feat], p = featSpot(ui.park, f), size = Math.max(70, span(ui.park, f) * 1.1) * (innerWidth < 700 ? 1.5 : 1), y = heightAt(p.x, p.z);
  let ax = p.dx * 0.75 + p.dz, az = p.dz * 0.75 - p.dx;
  const l = Math.hypot(ax, az), hidden = $('tray').offsetHeight / innerHeight;
  ax /= l; az /= l;
  const slip = size * hidden * 0.75;      // aim nearer the camera, which lifts the feature up the screen
  goal.at.set(p.x + ax * slip, y - slip * 0.3, p.z + az * slip);
  goal.pos.set(goal.at.x + ax * size, y + size * 0.62, goal.at.z + az * size);
  goal.on = true;
  drawRibbons();
}


/** @private Carry out a change to the hill. Skiers keep skiing, so remember how many are on each run. */
function reshape() {
  for (const t of state.trails) t.kept = t.count || 0;
  rebuild();
  for (const t of state.trails) t.count = t.kept;
  showEvent();
  if (ui.pick?.kind === 'paths') { const item = state.paths.find((q) => q.kept && q.kept === ui.pick.item.kept); ui.pick = item ? { kind: 'paths', item } : null; }
  if (ui.pick && !state[ui.pick.kind].includes(ui.pick.item)) ui.pick = null;
  makeLabels(); makeGrips(); if (ui.park && !state.trails.includes(ui.park)) setTool('look'); if (ui.tool === 'look') drawTray(); else drawSketch(); paintLens(ui.lens); drawTop(); drawPanel(); save();
}

/** @private Price the sketch and explain it in words a mountain manager would use. */
function plan() {
  const pts = sketch.pts, all = sketch.hover ? [...pts, sketch.hover] : pts, poor = (cost) => (cost > state.cash ? ' You can’t afford it yet.' : '');
  if (siting()) {
    const d = spec(ui.kind, 1), p = pts[0];
    if (!p) return { text: 'Tap the ground to place it. The site is graded level for you.' };
    const why = (d.stage > state.stage && `That unlocks at ${STAGES[d.stage].name}.`) || siteProblem(ui.kind, p.x, p.z) || (d.cost > state.cash ? `It costs ${money(d.cost)}, more than you have.` : '');
    return { cost: d.cost, bad: !!why, ok: `${d.site ? 'Start' : 'Build'} for ${money(d.cost)}`, text: why || (d.site ? `${money(BUILDINGS[ui.kind].cost)} over three stages. The foundations cost ${money(d.cost)}.` : ui.kind === 'camera' ? filmText(p) : d.cheer ? 'Drag it, or tap a new spot. Put it where guests walk.' : 'Drag it, or tap a new spot. You can move it for free and upgrade it later.') };
  }
  if (ui.tool === 'lift') {
    if (!all.length) return { text: LIFTS[ui.kind].link ? 'Tap by the far parking lot, then by the village.' : 'Tap where the lift loads, then where it unloads.' };
    if (all.length < 2) return { text: 'Now tap the top station.' };
    const [a, b] = all, cost = liftPrice({ ...ui.lift, type: ui.kind, x0: a.x, z0: a.z, x1: b.x, z1: b.z }), bad = liftProblem(a, b, ui.kind), top = heightAt(a.x, a.z) > heightAt(b.x, b.z) ? a : b;
    const lost = LIFTS[ui.kind].link || onTrail(top.x, top.z) ? '' : ' No run passes the top yet, so cut one from there.';
    return { cost, bad: !!bad || cost > state.cash, ok: pts.length === 2 ? `Build for ${money(cost)}` : '', text: bad || `${Math.round(Math.hypot(a.x - b.x, a.z - b.z) * 3.281).toLocaleString('en-US')} ft long, ${Math.round(Math.abs(heightAt(a.x, a.z) - heightAt(b.x, b.z)) * 3.281)} ft of vertical, ${capacity(ui.kind, ui.lift).toLocaleString('en-US')} guests an hour. ${money(cost)}.${poor(cost)}${windText(top)}${lost}` };
  }
  if (ui.tool === 'building' && ui.group === 'path') {
    if (all.length < 2) return { text: all.length ? 'Tap where it turns or ends. It snaps to doors and other paths.' : 'Tap where the path starts. Green rings mark the doors.' };
    const bad = pathProblem(all.map((p) => [p.x, p.z]));
    return { cost: 0, bad: !!bad, ok: pts.length > 1 ? 'Lay the path' : '', text: bad || `${Math.round(fenceLength(all.map((p) => [p.x, p.z])) * 3.281).toLocaleString('en-US')} ft of path. It’s free. Keep tapping to go on.` };
  }
  if (ui.tool === 'building' && ui.group === 'area') {
    if (all.length < 3) return { text: all.length ? 'Keep tapping around the edge.' : `Tap around the edge of the area. ${ui.kind === 'peak' ? 'Take in the lift tops you want runs to leave from.' : 'Take in the lifts you want runs to arrive at.'}` };
    const line = all.map((p) => [p.x, p.z]), cost = areaPrice(line), bad = areaProblem(line);
    return { cost, bad: !!bad || cost > state.cash, ok: pts.length > 2 ? `Level it for ${money(cost)}` : '', text: bad || `${acres(line)}. ${joinsText(outline(line))}${poor(cost)}` };
  }
  if (ui.tool === 'building') {
    if (all.length < 2) return { text: all.length ? 'Tap where the fence turns or ends.' : 'Tap where the fence starts.' };
    const f = { type: ui.kind, pts: all.map((p) => [p.x, p.z]) }, cost = fencePrice(f), bad = fenceProblem(f.pts);
    return { cost, bad: !!bad || cost > state.cash, ok: pts.length > 1 ? `Build for ${money(cost)}` : '', text: bad || `${Math.round(fenceLength(f.pts) * 3.281).toLocaleString('en-US')} ft of ${FENCES[ui.kind].name.toLowerCase()}. Keep tapping to go on.${poor(cost)}` };
  }
  if (!all.length) return { text: ui.byHand ? `Start ${ui.run === 'hike' ? 'on a ridge a climb away from a lift' : 'at the top of a lift'}, then tap your way down.` : `Tap where the run starts${ui.run === 'hike' ? ', up to 1,000 ft from a lift' : ''}, then where it ends. You get a line to bend from there.` };
  if (pts.length < 2 && !ui.byHand) return { text: 'Now tap where it should end, near a lift or another run.' };
  if (all.length < 2) return { text: 'Keep tapping downhill. Finish near a lift or another run.' };
  const f = sketch.facts = trailFacts(all.map((p) => [p.x, p.z]), ui.kind, null, ui.run);
  return { cost: f.price, bad: !!f.bad || f.price > state.cash, ok: pts.length > 1 ? `Cut it for ${money(f.price)}` : '', text: f.bad || `${f.text}${steepText(f)} ${money(f.price)}.${poor(f.price)}${ui.byHand ? '' : ' Drag a point to bend it, or tap to carry on.'}` };
}

/** @private How often wind would shut a lift with its top here. */
function windText(top) { const e = LIFTS[ui.kind].surface ? 0 : exposure(top.x, top.z); return e > 0.75 ? ' The top is very exposed, so windy mornings will hold it.' : e > 0.5 ? ' The top is exposed, so the windiest mornings will hold it.' : ''; }
/** @private Whether the ground suits the kind of run. */
function steepText(f) {
  const steep = steepest(f.line, f.y), i = f.line.length >> 1, sun = sunAt(...f.line[i]);
  return `${ui.run === 'chute' && steep < 0.5 ? ' That’s gentle for a chute.' : ui.run === 'road' && steep > 0.25 ? ' That’s steep for a road, so make it longer.' : ''}${sun > 0.4 ? ' It faces the sun and will lose snow.' : sun < -0.4 ? ' It’s shaded and will hold its snow.' : ''}`;
}
/** @private A line down the mountain between two taps, following the ground at the pitch this kind of run likes. */
function suggest([a, b]) {
  if (heightAt(a.x, a.z) < heightAt(b.x, b.z)) [a, b] = [snapTop(b), a];
  const near = (p, q, d) => Math.hypot(p.x - q[0], p.z - q[1]) < d;
  const edge = [[30, 0], [-30, 0], [0, 30], [0, -30]];                          // stay clear of a border, because the line is rounded afterwards
  const avoid = (x, z) => (notMine(x, z) ? 200 : edge.some(([p, q]) => notMine(x + p, z + q)) ? 20 : 0) + (state.buildings.some((q) => near(q, [x, z], BUILDINGS[q.type].r + 22)) ? 40 : 0) + (!near(a, [x, z], 120) && !near(b, [x, z], 120) && onTrail(x, z) ? 2 : 0);
  return route([a.x, a.z], [b.x, b.z], runOf({ style: ui.run }).grade, avoid).map(([x, z]) => ({ x, z }));
}
/** @private The stations a new area would take in. */
function joinsText(line) {
  const tops = state.lifts.filter((l) => inside(line, l.x1, l.z1)), low = state.lifts.filter((l) => inside(line, l.x0, l.z0)), all = (q) => new Intl.ListFormat('en').format(q.map((l) => l.name));
  return tops.length || low.length ? `${tops.length ? `Runs can leave from the top of ${all(tops)}. ` : ''}${low.length ? `Runs can arrive at ${all(low)}.` : ''}` : 'No lift station is inside yet.';
}
/** @private The cameras there are, plus one at a spot. */
const withCam = (p) => [...state.buildings.filter((b) => b.type === 'camera'), { type: 'camera', level: 1, x: p.x, z: p.z }];
/** @private What a run would have on film with a camera here. */
function filmText(p) {
  const near = [...new Set([...tvRuns(), ...openTrails()])].map((t) => [t, onFilm(t, withCam(p)), onFilm(t)]).filter(([, now, was]) => now > was).slice(0, 2);
  return near.length ? `${near.map(([t, now]) => `${t.name} would be ${now}% on camera`).join(', ')}.` : 'This adds nothing new to film. Move it closer to a run.';
}
/** @private The way to turn a stand at a spot so it looks onto the nearest run. */
function facing(p) {
  // A coaster's track climbs the hill behind it, so it backs onto the slope.
  if (ui.kind === 'coaster') return Math.atan2(heightAt(p.x - 60, p.z) - heightAt(p.x + 60, p.z), heightAt(p.x, p.z - 60) - heightAt(p.x, p.z + 60));
  let best = [0, 1], bd = 160;
  for (const t of openTrails()) for (const q of t.line) { const d = Math.hypot(q[0] - p.x, q[1] - p.z); if (d < bd) { bd = d; best = [q[0] - p.x, q[1] - p.z]; } }
  return Math.atan2(...best);
}
/** @private Show the sketch on the snow, coloured by how steep each stretch will ski. */
function drawSketch() {
  wipe(sketch.group);
  if (sketch.tag) { sketch.tag.el.remove(); sketch.tag = null; }
  sketchGrip.pts = lining() && sketch.pts.length ? sketch.pts : null;
  if (!dragging()) makeGrips();
  if (['look', 'views', 'trees', 'park'].includes(ui.tool)) return drawTray();
  const tip = { ...plan(), placing: !siting() && sketch.pts.length > 0 }, all = sketch.hover ? [...sketch.pts, sketch.hover] : sketch.pts;
  sketch.tip = tip;
  if (siting() && sketch.pts.length) {
    const p = sketch.pts[0];
    if ((ui.kind === 'stands' || ui.kind === 'coaster' || ['end', 'any'].includes(BUILDINGS[ui.kind].kit)) && !sketch.turned) sketch.rot = facing(p);
    const m = buildingModel(ui.kind, 1, state.style);
    m.position.set(p.x, heightAt(p.x, p.z), p.z); m.rotation.y = sketch.rot;
    const el = document.createElement('div');
    el.className = `place ${tip.bad ? 'no' : 'yes'}`; el.textContent = spec(ui.kind, 1).name;
    $('labels').append(el);
    sketch.tag = { el, at: 0, w: el.offsetWidth, spots: [new T.Vector3(p.x, heightAt(p.x, p.z) + 24, p.z)] };
    sketch.group.add(m, ribbon(ring(p, BUILDINGS[ui.kind].r), 3, () => (tip.bad ? '#d93f12' : '#1f8a4c')));
    if (ui.kind === 'camera') filmLines(sketch.group, { type: 'camera', level: 1, x: p.x, z: p.z }, withCam(p));
    if (spec(ui.kind, 1).reach) sketch.group.add(ribbon(ring(p, spec(ui.kind, 1).reach), 5, () => '#ff7a45'));
  } else if (ui.tool === 'building' && ui.group === 'path') {
    for (const d of doors()) sketch.group.add(ribbon(ring(d, 3), 1.4, () => '#1f8a4c'));
    if (all.length > 1) sketch.group.add(ribbon(curve(all.map((p) => [p.x, p.z])), +ui.kind, () => (tip.bad ? '#d93f12' : '#1f8a4c')));
  } else if (all.length > 1 && ui.tool === 'building' && ui.group === 'area') {
    const line = all.map((p) => [p.x, p.z]);
    sketch.group.add(ribbon(line.length > 2 ? outline(line) : line, 4, () => (tip.bad ? '#d93f12' : '#1f8a4c')));
  } else if (all.length > 1 && ui.tool === 'building') {
    const f = { type: ui.kind, pts: all.map((p) => [p.x, p.z]) };
    sketch.group.add(fenceModel(f), ribbon(fenceSpots(f.pts, 6), 2.4, () => (tip.bad ? '#d93f12' : '#1f8a4c')));
  } else if (all.length > 1) {
    sketch.group.add(ui.tool === 'lift' ? ribbon(curve(all.slice(0, 2).map((p) => [p.x, p.z])), 5, () => '#123f36') : trailRibbon(sketch.facts, ui.kind));
  }
  drawTray(tip);
}

/** @private The next free name for the kind of area being drawn. */
function areaName() { const n = AREAS[ui.kind].name, taken = (q) => state.areas.some((a) => a.name === q); if (!taken(n)) return n; let i = 2; while (taken(`${n} ${i}`)) i++; return `${n} ${i}`; }
/** @private */
function confirmBuild() {
  sketch.hover = null;
  const p = sketch.pts, tip = plan();
  if (tip.bad || !tip.ok) return;
  const drawn = ui.tool === 'building' && !siting() && ui.group, fence = drawn === 'fence', kind = drawn ? { fence: 'fences', path: 'kept', area: 'areas' }[drawn] : { building: 'buildings', lift: 'lifts', trail: 'trails' }[ui.tool], names = { lift: LIFT_NAMES, trail: TRAIL_NAMES }[ui.tool];
  const what = names ? names.find((n) => !state[kind].some((q) => q.name === n)) || `${names[0]} ${state[kind].length}` : fence ? FENCES[ui.kind].name : drawn === 'path' ? LANES[ui.kind].name : drawn === 'area' ? areaName() : spec(ui.kind, 1).name;
  let made;
  if (drawn === 'path') made = { pts: p.map((q) => [q.x, q.z]), width: +ui.kind, ends: [p[0], p[p.length - 1]].map((q) => q.id ?? null) };
  else if (drawn === 'area') made = { kind: ui.kind, name: what, pts: p.map((q) => [Math.round(q.x), Math.round(q.z)]) };
  else if (fence) made = { type: ui.kind, pts: p.map((q) => [Math.round(q.x * 10) / 10, Math.round(q.z * 10) / 10]) };
  else if (ui.tool === 'building') made = { type: ui.kind, level: 1, style: state.style, x: p[0].x, z: p[0].z, rot: sketch.rot, ...(BUILDINGS[ui.kind].site ? { due: BUILDINGS[ui.kind].days } : {}) };
  else if (ui.tool === 'lift') {
    const [a, b] = p, up = heightAt(a.x, a.z) < heightAt(b.x, b.z), lo = up ? a : b, hi = up ? b : a;
    made = { ...ui.lift, name: what, type: ui.kind, x0: lo.x, z0: lo.z, x1: hi.x, z1: hi.z, open: true };
  } else made = { name: what, width: ui.kind, style: ui.run, groom: flat({ style: ui.run }) || ui.run === 'mogul', smooth: flat({ style: ui.run }), open: true, pts: p.map((q) => [q.x, q.z]) };
  change(`build ${what}`, () => state[kind].push(made)); thump();
  // Fences and decorations usually come in numbers, so the tool stays out for the next one.
  if (fence || drawn === 'path' || BUILDINGS[made.type]?.cheer || made.type === 'camera') { const { kind: k, group } = ui; sketch.pts = []; ui.kind = k; ui.group = group; if (!drawn) sketch.pts = [freeSpot({ x: made.x + 14, z: made.z })]; drawSketch(); return toast(drawn === 'path' ? `${what} laid. Draw another, or press Done.` : `${what} is up. Place another, or press Done.`); }
  setTool('look'); pick(kind, made);
  toast(drawn ? `${what} is level. Runs can start or finish anywhere in it.` : made.due ? `Work on the ${what.toLowerCase()} has started.` : made.type === 'shed' ? 'The shed is ready. Now buy it a snowcat.' : `${what} is open.`);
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
  const fence = state.fences.find((f) => fenceSpots(f.pts).some((c) => Math.hypot(c[0] - p.x, c[1] - p.z) < 4));
  if (fence) return ['fences', fence];
  const path = state.paths.find((q) => q.line.some((c, i) => i && Math.hypot((c[0] + q.line[i - 1][0]) / 2 - p.x, (c[1] + q.line[i - 1][1]) / 2 - p.z) < q.width / 2 + 3.5));
  if (path) return ['paths', path];
  const lot = state.buildings.find((b) => Math.hypot(b.x - p.x, b.z - p.z) < BUILDINGS[b.type].r);
  if (lot) return ['buildings', lot];
  const run = state.trails.find((t) => t.line.some((c) => Math.hypot(c[0] - p.x, c[1] - p.z) < t.width / 2 + 3)), area = !run && state.areas.find((a) => inside(a.line, p.x, p.z));
  return area ? ['areas', area] : ['trails', run];
}

/** @private The run under a tap, or the closest one within a few metres. Lifts and buildings in the way are ignored. */
function runAt(cx, cy) {
  const [kind, item] = hit(cx, cy), p = pickGround(cx, cy);
  if (kind === 'trails' && item) return item;
  if (!p) return null;
  const near = state.trails.map((t) => [Math.min(...t.line.map((c) => Math.hypot(c[0] - p.x, c[1] - p.z))) - t.width / 2, t]).sort((a, b) => a[0] - b[0])[0];
  return near && near[0] < 25 ? near[1] : null;
}

/** @private */
function listen() {
  const canvas = $('view'), snap = (p) => (ui.tool === 'trail' && !sketch.pts.length ? snapTop(p) : ui.tool === 'building' && ui.group === 'path' ? pathSnap(p) : p);
  sketchGrip.moved = () => { sketch.hover = null; drawSketch(); };
  // The tree brush. A second finger cancels the stroke and moves the view instead.
  let painting = false;
  canvas.addEventListener('pointerdown', (e) => {
    if (ui.tool !== 'trees' || e.button) return;
    if (!e.isPrimary) { if (painting) strokeEnd(false); painting = false; return; }
    const p = pickGround(e.clientX, e.clientY);
    if (p) { painting = true; strokeStart(); strokeAt(p); }
  });
  canvas.addEventListener('pointermove', (e) => { if (!painting || !e.isPrimary || performance.now() - lastHover < 40) return; lastHover = performance.now(); const p = pickGround(e.clientX, e.clientY); if (p) strokeAt(p); });
  for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, (e) => { if (painting && e.isPrimary) { painting = false; strokeEnd(); } });
  let lastHover = 0, drag = null;
  // Dragging the building you are placing moves it. This runs before the camera hears the touch.
  $('stage').addEventListener('pointerdown', (e) => {
    if (!siting() || !sketch.pts.length || !e.isPrimary) return;
    const p = pickGround(e.clientX, e.clientY), b = sketch.pts[0];
    if (p && Math.hypot(p.x - b.x, p.z - b.z) < Math.max(BUILDINGS[ui.kind].r, view.camera.position.distanceTo(view.controls.target) * 0.05)) { drag = { id: e.pointerId, x: b.x - p.x, z: b.z - p.z }; view.controls.enabled = false; }
  }, true);
  addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id || performance.now() - lastHover < 40) return;
    lastHover = performance.now();
    const p = pickGround(e.clientX, e.clientY);
    if (p) { sketch.pts = [{ x: p.x + drag.x, z: p.z + drag.z }]; drawSketch(); }
  });
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => { if (drag && e.pointerId === drag.id) { drag = null; view.controls.enabled = true; } });
  view.controls.started = () => { goal.on = false; ui.moved = (ui.moved || 0) + 1; if (innerWidth <= 860 && ['lift', 'trail'].includes(ui.tool) && !ui.tucked && !sketch.pts.length) { ui.tucked = true; drawSketch(); } };
  canvas.addEventListener('pointermove', (e) => {
    if (!lining() || e.pointerType === 'touch' || e.buttons || performance.now() - lastHover < 60) return;
    if (ui.tool === 'lift' && sketch.pts.length === 2) return;
    lastHover = performance.now();
    const p = pickGround(e.clientX, e.clientY);
    if (p) { sketch.hover = snap(p); drawSketch(); }
  });
  canvas.addEventListener('pointerup', (e) => {
    if (!view.controls.tapped(e) || drag) return;
    if (inMenu()) { const p = pickGround(e.clientX, e.clientY); if (p && document.body.classList.contains('picking')) pickBase(p); return; }
    if (ui.tool === 'trees') return;
    if (ui.tool === 'park') { const t = runAt(e.clientX, e.clientY); if (t && t !== ui.park) openPark(t); return; }
    if (ui.tool === 'views') return setTool('look');
    if (ui.tool === 'look') return state.night ? undefined : pick(...hit(e.clientX, e.clientY));
    const p = pickGround(e.clientX, e.clientY);
    if (!p) return;
    if ((ui.tool === 'lift' && sketch.pts.length === 2) || siting()) sketch.pts = [];
    sketch.pts.push(snap(p)); sketch.hover = null;
    if (ui.tool === 'trail' && !ui.byHand && sketch.pts.length === 2 && !sketch.bent) { sketch.pts = suggest(sketch.pts); sketch.bent = true; }
    drawSketch();
  });
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-do]'); if (b) { act[b.dataset.do](b.dataset.v, b.dataset.k); if ($('page').contains(document.activeElement)) document.activeElement.blur(); } });
  document.addEventListener('input', (e) => {
    const key = e.target.dataset.feat;
    if (key) { begin(`shape a ${FEATS[ui.park.feats[ui.feat].k].name.toLowerCase()}`); ui.park.feats[ui.feat][key] = +e.target.value; drawPark(ui.park); drawParkFigures(); view.shadowAge = 99; } if (e.target.id === 'price') { state.markup = +e.target.value / fairPrice(); $('priceNow').textContent = `$${ridePrice().toFixed(2)}`; $('priceNote').textContent = priceNote(); }
    if (e.target.id === 'tram') { state.tramMarkup = +e.target.value / fairTram(); $('tramNow').textContent = `$${tramPrice()}`; $('tramNote').textContent = tramNote(); } });
  document.addEventListener('change', (e) => {
    if (e.target.dataset.feat) { e.target.blur(); commit(ui.park); } if (['price', 'tram'].includes(e.target.id)) e.target.blur(); if (e.target.id === 'rename') { ui.pick.item.name = e.target.value.trim() || ui.pick.item.name; makeLabels(); drawPanel(); } });
  document.addEventListener('keydown', (e) => {
    if (inMenu() || $('help').open) return;
    if (e.target.tagName === 'INPUT' && e.target.type === 'text') { if (e.key === 'Enter') e.target.blur(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); return e.shiftKey ? act.redo() : act.undo(); }
    if (e.key === 'Escape') { if (ui.tool === 'look' && !ui.pick) openMenu(); else act.cancel(); }
    if (e.key === 'Enter' && ['lift', 'trail', 'building'].includes(ui.tool) && document.activeElement === document.body) confirmBuild();
    if (e.key === 'Backspace') { if (ui.bend != null) removeBend(); else if (lining()) act.back(); }
    if (e.key === ' ' && document.activeElement === document.body) { e.preventDefault(); act.speed(ui.speed ? 0 : 1); }
  });
  addEventListener('keydown', (e) => { if (e.key === 'Home' && !$('help').open && !inMenu()) act.camera('front'); });
  listenMenu(); setupHelp(act, drawSpeed); setupSound();
  ui.renamed = drawTop;
  try { document.body.classList.toggle('slim', localStorage.getItem('powder-day-v3-panel') === 'slim'); } catch { /* start with it open */ }
  // Keep the browser from zooming the whole page or going back when a gesture starts on the panels.
  document.addEventListener('wheel', (e) => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
  // Leaving the page mid-day keeps the day. Phones may never fire a real "close".
  const keep = () => { if (ui.playing && state.slot && !dragging()) save(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) keep(); });
  addEventListener('pagehide', keep);
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; keep(); });
  canvas.addEventListener('webglcontextrestored', () => { lost = false; view.shadowAge = 99; toast('The view had to restart. Your day is safe.'); });
  $('panelBtn').addEventListener('click', () => { setTool('look'); document.body.classList.toggle('panel'); });
}

/** @private Where cameras could go so all of a run is on film: from the top, each one as far down as it can be without a gap. */
function filmPlan(t) {
  const made = [], reach = spec('camera', 1).reach, last = t.line.length - 1, there = state.buildings.filter((b) => b.type === 'camera');
  for (let n = 0; n < 30; n++) {
    const seen = filmed(t, [...there, ...made]), gap = seen.indexOf(false);
    if (gap < 0) break;
    let best = null, most = 0;
    for (let i = gap; i <= last && i < gap + reach / 5; i += 2) for (const s of [-1, 1]) for (const out of [9, 18, 30]) {
      const a = t.line[Math.max(0, i - 1)], b = t.line[Math.min(last, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, w = t.width / 2 + out, x = t.line[i][0] + (b[1] - a[1]) / l * w * s, z = t.line[i][1] - (b[0] - a[0]) / l * w * s;
      if (Math.hypot(x - t.line[gap][0], z - t.line[gap][1]) >= reach || made.some((q) => Math.hypot(q.x - x, q.z - z) < 12)) continue;
      let to = gap;
      while (to <= last && (seen[to] || Math.hypot(x - t.line[to][0], z - t.line[to][1]) < reach)) to++;
      if (to > most && !siteProblem('camera', x, z) && !state.lifts.some((q) => Math.hypot(q.x0 - x, q.z0 - z) < 22 || Math.hypot(q.x1 - x, q.z1 - z) < 22)) { most = to; best = { type: 'camera', level: 1, style: state.style, x, z, rot: Math.atan2(t.line[i][0] - x, t.line[i][1] - z) }; }
    }
    if (!best) break;
    made.push(best);
  }
  return made;
}
/** @private After an overhaul, show the money and the new state everywhere. */
function cared(text) { save(); drawTop(); drawPanel(); drawTray(); toast(text); }
const act = {
  help: openHelp, resetFeel, ...menuActs,
  // Fold the side panel away on a wide screen, or bring it back.
  fold(v) {
    const slim = document.body.classList.toggle('slim', v ? false : undefined);
    $('fold').ariaLabel = slim ? 'Show the side panel' : 'Hide the side panel'; $('fold').ariaExpanded = !slim;
    try { localStorage.setItem('powder-day-v3-panel', slim ? 'slim' : ''); } catch { /* it lasts until the page closes */ }
    drawGuide();
  },
  speed(v) {
    if (state.waiting && v !== '0' && v) {
      if (!openTrails().length) return toast('Build a lift and a run back to it first. Then you can open.');
      state.waiting = false; openDay(); save(); drawTop();
      toast(`${state.name} is open. The first guests are on their way.`);
    }
    ui.skip = v === 'skip' && !state.night;
    if (v !== 'skip') ui.speed = +v;
    drawSpeed();
  },
  tab(v) { ui.tab = v; drawPanel(); $('page').scrollTop = 0; },
  tool(v) {
    if (v === ui.tool) return setTool('look');
    if (state.night && v !== 'look') return toast('Wait for morning to build.');
    if (v === 'park') return openPark(ui.pick?.kind === 'trails' ? ui.pick.item : bestRun());
    setTool(v);
  },
  park() { openPark(ui.pick.item); },
  addFeat(v) {
    const t = ui.park, f = newFeat(t, v);
    if (!f) return toast(`There’s no room for ${v === 'rail' ? 'a box' : v === 'roller' ? 'rollers' : `a ${FEATS[v].name.toLowerCase()}`} on ${t.name}. Try ${v === 'pipe' ? 'a longer or steeper' : 'another'} run.`);
    begin(`add a ${FEATS[v].name.toLowerCase()}`);
    t.feats.push(f); studyPark(t); ui.feat = t.feats.indexOf(f);
    commit(t);
    lookFeat();
  },
  dropFeat() { const t = ui.park; begin('remove a feature'); t.feats.splice(ui.feat, 1); ui.feat = null; commit(t); },
  shutFeat() { ui.feat = null; makeGrips(); drawTray(); drawRibbons(); },
  rider() {
    const t = ui.park, f = t.feats[ui.feat];
    if (!ui.speed) act.speed(1);
    lookFeat();
    sendRider(t, f, (s, h) => toast(`${s.name}, ${['beginner', 'intermediate', 'expert'][s.skill]}: ${{ clean: 'landed it clean!', sketchy: 'wobbled, but rode it out.', crash: h.path?.zone === 'short' ? 'came up short and crashed.' : 'crashed.' }[h.end]}`));
  },
  kind(v) {
    ui.kind = ui.tool === 'trail' ? +v : v;
    sketch.turned = false;
    // Event gear starts by the run fans will come to see: at its top or by its finish.
    const d = BUILDINGS[v], run = (v === 'stands' || d?.kit) && showRun();
    if (run) { const [x, z] = d.kit === 'top' ? run.line[0] : run.line[Math.max(0, run.line.length - 9)]; sketch.pts = [freeSpot({ x, z })]; lookAt(x, z, 420); }
    if (d?.high) { const [x, z] = land.summit; sketch.pts = [freeSpot({ x, z })]; lookAt(sketch.pts[0].x, sketch.pts[0].z, 420); }
    if (siting() && !sketch.pts.length) sketch.pts = [firstSpot()];
    if (siting() && sketch.pts.length && siteProblem(v, sketch.pts[0].x, sketch.pts[0].z)) sketch.pts = [freeSpot(sketch.pts[0])];
    drawSketch();
  },
  brush(v) { ui.brush = +v; drawTray(); },
  undo() { if (state.night) return; if (lining() && sketch.pts.length) return act.back(); undo(); },
  redo() { if (!state.night) redo(); },
  removeBend,
  // Go to whatever a guest was talking about. From the evening report, that opens the next morning first.
  showNote(v) {
    const { item } = ui.notes[v[0]][+v.slice(1)], kind = ['lifts', 'trails', 'buildings'].find((k) => state[k].includes(item));
    if (!kind) return toast('That’s no longer on the mountain.');
    if (state.night && act.morning() === false) return;
    act.look(state[kind].indexOf(item), kind);
  },
  pathWidth(v) { const s = ui.pick.item; keepPath('widen a path', s.pts, +v); },
  dropPath() { const { kept } = ui.pick.item; ui.pick = null; change('remove a path', () => state.kept.splice(state.kept.indexOf(kept), 1)); },
  drawArea() { act.tool('building'); act.group('area'); },
  // A gondola's middle station goes where a run passes under the rope, if one does. Drag it from there.
  addMid() {
    const l = ui.pick.item, spots = Array.from({ length: 21 }, (_, i) => 0.25 + i * 0.025).map((t) => [l.x0 + (l.x1 - l.x0) * t, l.z0 + (l.z1 - l.z0) * t]);
    const score = (p) => Math.max(0, Math.min(...state.trails.map((t) => Math.min(...t.line.map((q) => Math.hypot(q[0] - p[0], q[1] - p[1]))))) - JOIN * 0.6), mid = spots.sort((a, b) => score(a) - score(b) || Math.hypot(a[0] - (l.x0 + l.x1) / 2, a[1] - (l.z0 + l.z1) / 2) - Math.hypot(b[0] - (l.x0 + l.x1) / 2, b[1] - (l.z0 + l.z1) / 2))[0];
    const why = liftProblem({ x: l.x0, z: l.z0 }, { x: l.x1, z: l.z1 }, l.type, mid), price = liftPrice({ ...l, mid }) - liftPrice(l);
    if (why) return toast(`${l.name} is too short for a middle station.`);
    if (price > state.cash) return toast(`That costs ${money(price)}, more than you have.`);
    change(`add a middle station to ${l.name}`, () => { l.mid = mid; });
    toast(`${l.name} stops halfway now. Drag the station ${LIFTS[l.type].slow ? 'anywhere, and the rope turns to follow' : 'along the line'}.`);
  },
  dropMid() { const l = ui.pick.item; change(`take the middle station off ${l.name}`, () => { l.mid = undefined; }); },
  confirm: confirmBuild,
  // Take back the last point, or the whole suggested line.
  back() { if (sketch.bent) { sketch.pts.length = 1; sketch.bent = false; } else sketch.pts.pop(); sketch.hover = null; drawSketch(); },
  guided() { ui.byHand = !ui.byHand; drawSketch(); },
  toPark() { openPark(bestRun()); },
  // One part of a lift changed: its body, seats or speed.
  part(v) { if (ui.tool !== 'lift') return act.upgrade(v); ui.lift.type = v; act.kind(v); },
  extra(v) {
    if (ui.tool === 'lift') { ui.lift[v] = !ui.lift[v]; return drawSketch(); }
    const l = ui.pick.item, price = l[v] ? 0 : liftPrice({ ...l, [v]: true }) - liftPrice(l);
    if (price > state.cash) return toast(`That costs ${money(price)}, more than you have.`);
    change(`change ${l.name}`, () => { l[v] = !l[v]; });
  },
  paint(v) { if (ui.tool === 'lift') { ui.lift.paint = v; return drawSketch(); } const l = ui.pick.item; change(`paint ${l.name}`, () => { l.paint = v; }); },
  extras() { ui.extras = !ui.extras; if (ui.tool === 'lift') drawSketch(); else drawTray(); },
  untuck() { ui.tucked = false; drawSketch(); },
  refit() { ui.refit = !ui.refit; drawTray(); },
  first() { const t = ui.pick.item; t.first = !t.first; save(); drawTray(); toast(t.first ? `The snowcats start with ${t.name} tonight.` : `${t.name} takes its turn with the rest.`); },
  guns() {
    const t = ui.pick.item, price = gunPrice(t.line);
    if (!t.guns && price > state.cash) return toast(`Snow guns here cost ${money(price)}, more than you have.`);
    change(t.guns ? `take the snow guns off ${t.name}` : `put snow guns on ${t.name}`, () => { t.guns = !t.guns; });
    toast(!t.guns ? `The guns are gone from ${t.name}. You got ${money(price)} back.` : water() ? `The guns run along ${t.name} on cold nights.` : 'They need water. Dig a snowmaking pond under Build, Crews.');
  },
  // What guests are asking for: go there, and offer the tools that fix it.
  ask(v) {
    const n = ui.asks[v], q = n.item, p = q?.spot || (q?.line ? { x: q.line[q.line.length >> 1][0], z: q.line[q.line.length >> 1][1] } : q?.x0 !== undefined ? { x: q.x0, z: q.z0 } : q?.x !== undefined ? q : { x: PLAZA.x, z: PLAZA.z });
    ui.ask = n; drawTray(); lookAt(p.x, p.z, 330);
  },
  helpAsk(v) {
    const [, tool, group, kind] = helpFor(ui.ask.topic)[v];
    act.tool(tool);
    if (tool === 'lift' && group) act.part(group); else if (group) { act.group(group); if (kind) act.kind(kind); }
  },
  pickAsk() { const { item } = ui.ask, k = ['lifts', 'trails', 'buildings'].find((q) => state[q].includes(item)); if (k) act.look(state[k].indexOf(item), k); },
  cancel() { if (ui.tool === 'look') pick(); else setTool('look'); },
  turn(v) {
    const by = v * Math.PI / 12;
    if (siting()) { sketch.turned = true; sketch.rot += by; return drawSketch(); }
    const b = ui.pick.item;
    change(`turn the ${specOf(b).name.toLowerCase()}`, () => { b.rot += by; });
  },
  // Keep a lift for athletes while an event is on, as long as guests still have another.
  along() { ui.along = !ui.along; drawTray(); toast(ui.along ? 'Drag a station and the runs that meet it come along.' : 'Drag a station and the runs stay where they are.'); },
  reserve(v) {
    const l = state.lifts[v];
    if (!l.event && !state.lifts.some((q) => q !== l && q.open && !q.event && leadsOn(q))) return toast('Guests need at least one other lift to ride.');
    l.event = !l.event;
    save(); drawTray(); drawPanel(); if (state.night) drawReport();
    toast(l.event ? `${l.name} is for the event only while it’s on.` : `${l.name} is open to guests all day.`);
  },
  group(v) {
    if (lining() || DRAWN[v]) sketch.pts = [];
    ui.group = v;
    const all = Object.keys(BUILDINGS).filter((k) => BUILDINGS[k].group === v);
    act.kind(DRAWN[v] || all.find((k) => (BUILDINGS[k].stage || 0) <= state.stage && !(BUILDINGS[k].site && state.buildings.some((b) => b.type === k))) || all[0]);
  },
  // Raise or lower a building's level. You pay, or get back, only the difference.
  level(v) {
    const b = ui.pick.item, to = spec(b.type, +v), price = to.cost - specOf(b).cost;
    if (price > Math.max(0, state.cash)) return toast(`That costs ${money(price)}, more than you have.`);
    if ((b.cats || 0) > to.bays) return toast(`That only has room for ${to.bays} snowcats. Sell one first.`);
    change(`change the ${specOf(b).name.toLowerCase()} to a ${to.name.toLowerCase()}`, () => { b.level = +v; });
  },
  // Peaks: fly over to look at one, or buy it.
  peak(v) { const p = land.peaks[v]; setTool('look'); lookAt(p.x, p.z + 200, 1500); },
  buyPeak(v) {
    if (state.night && !state.summer) return toast('Wait for morning to buy land.');
    if (peakPrice(+v) > state.cash) return toast(`That costs ${money(peakPrice(+v))}, more than you have.`);
    buyPeak(+v); forget(); makeLabels(); save(); drawTop(); drawPanel(); paintLens(ui.lens); if (state.summer) drawReport(); else act.peak(v);
    toast(`${land.peaks[v].name} is yours. Build a lift there, and a run or road to reach it.`);
  },
  // Landmarks: go and place one, or pay for the next stage of one.
  landmark(v) { if (state.night) return toast('Wait for morning to build.'); act.tool('building'); ui.group = 'landmark'; act.kind(v); },
  fund(v) {
    const b = v === undefined ? ui.pick.item : state.buildings[v], price = spec(b.type, b.level + 1).cost - spec(b.type, b.level).cost, name = BUILDINGS[b.type].name.toLowerCase();
    if (price > state.cash) return toast(`That costs ${money(price)}, more than you have.`);
    change(`build more of the ${name}`, () => { b.level++; b.due = state.summer ? 0 : BUILDINGS[b.type].days; }); thump();
    if (state.night) { state.last.raised = state.last.raised.filter((k) => k !== b.type); drawReport(); }
    toast(`The next stage of the ${name} is under way.`);
  },
  // Putting worn things right, one at a time or all together.
  overhaul() { const q = ui.pick.item; overhaul(q); cared(`${nameOf(q)} is as good as it gets for its age.`); },
  replace() { const q = ui.pick.item; replace(q); cared(`${nameOf(q)} is brand new.`); },
  overhaulAll() { const all = wornOut(); all.forEach(overhaul); cared(`${all.length > 1 ? `All ${all.length} are` : 'It is'} back in good shape.`); },
  fenceKind(v) { change('change a fence', () => { ui.pick.item.type = v; }); },
  // Barriers down both sides of an event run's last stretch.
  fenceRun(v) {
    if (state.night) return toast('Wait for morning to build.');
    const t = state.trails[v], made = runFences(t), price = made.reduce((n, f) => n + fencePrice(f), 0);
    if (ui.event) settleHosts(ui.event, t);
    if (!made.length) return toast(`There’s no clear ground beside the finish of ${t.name}.`);
    if (price > state.cash) return toast(`That costs ${money(price)}, more than you have.`);
    change(`fence ${t.name}`, () => state.fences.push(...made)); act.look(v, 'trails');
    toast(`Barriers are up beside ${t.name} for ${money(price)}.`);
  },
  // Cameras down a whole run: each goes where it films the most of what is still missing.
  filmRun(v) {
    if (state.night) return toast('Wait for morning to build.');
    const t = state.trails[v], made = filmPlan(t), price = made.length * spec('camera', 1).cost;
    if (ui.event) settleHosts(ui.event, t);
    if (onFilm(t, [...state.buildings.filter((b) => b.type === 'camera'), ...made]) < 100) return toast(`There isn’t clear ground for cameras all the way down ${t.name}. Place some yourself, or move what’s beside it.`);
    if (price > state.cash) return toast(`That costs ${money(price)}, more than you have.`);
    change(`film ${t.name}`, () => state.buildings.push(...made)); act.look(v, 'trails');
    toast(`${made.length} camera${made.length > 1 ? 's' : ''} up beside ${t.name} for ${money(price)}.`);
  },
  training() {
    const t = ui.pick.item;
    t.event = !t.event; save(); drawTray();
    toast(t.event ? `${t.name} is for athletes only while the event is on.` : `${t.name} is open to guests all day.`);
  },
  nights(v) { const b = bookedOn(state.season.day + 1); b.nights ||= []; b.nights[+v] = !b.nights[+v]; save(); drawReport(); },
  styles() { ui.styles = !ui.styles; drawTray(); },
  style(v) { const b = ui.pick.item; change(`restyle the ${specOf(b).name.toLowerCase()}`, () => { b.style = v; }); },
  styleAll() {
    const v = ui.pick.item.style || 'park';
    state.style = v;
    change('restyle every building', () => { for (const b of state.buildings) b.style = v; });
    toast(`Everything is ${STYLES[v].name} now, and new buildings will match.`);
  },
  nextStyle() { const all = Object.keys(STYLES); state.style = all[(all.indexOf(state.style) + 1) % all.length]; drawSketch(); },
  // Change a lift's type or a trail's width. You pay, or get back, only the difference.
  upgrade(v) {
    const { kind, item } = ui.pick, lift = kind === 'lifts', price = lift ? liftPrice(item, v) - liftPrice(item) : trailPrice(item.line, +v, item.style) - trailPrice(item.line, item.width, item.style);
    if (v === item.type || +v === item.width) return;
    const why = lift && liftProblem({ x: item.x0, z: item.z0 }, { x: item.x1, z: item.z1 }, v, item.mid), line = lift && item.m && ropeLine({ ...item, type: v }), bent = line && line[1] && Math.hypot(line[1][0] - item.m.x, line[1][1] - item.m.z) > 2;
    if (why) return toast(why);
    if (price > Math.max(0, state.cash)) return toast(`That costs ${money(price)}, more than you have.`);
    change(lift ? `change ${item.name} to a ${LIFTS[v].name.toLowerCase()}` : `change the width of ${item.name}`, () => { if (lift) { item.type = v; if (item.mid) item.mid = LIFTS[v].mids ? line[1] : undefined; } else item.width = +v; });
    if (line && !LIFTS[v].mids) toast('Only gondolas have middle stations, so that one is gone.'); else if (bent) toast('A fixed gondola can’t turn, so its line is straight now.');
  },
  remove() {
    const { kind, item } = ui.pick, was = state.cash, name = item.name || (kind === 'fences' ? FENCES[item.type] : specOf(item)).name;
    change(`remove ${name}`, () => state[kind].splice(state[kind].indexOf(item), 1));
    toast(`${name} is gone. You got ${money(state.cash - was)} back.`);
  },
  pickOpen() { ui.pick.item.open = !ui.pick.item.open; drawTray(); drawRibbons(); drawPanel(); },
  // Buy or sell a snowcat for the selected shed.
  cat(v) {
    const b = ui.pick.item;
    if (+v > 0 && state.cash < CAT.cost) return toast(`A snowcat costs ${money(CAT.cost)}, more than you have.`);
    change(+v > 0 ? 'buy a snowcat' : 'sell a snowcat', () => { b.cats = (b.cats || 0) + +v; });
  },
  light() {
    const t = ui.pick.item, price = lightPrice(t.line);
    if (!t.lit && price > state.cash) return toast(`Lights here cost ${money(price)}, more than you have.`);
    change(t.lit ? `take the lights off ${t.name}` : `light ${t.name}`, () => { t.lit = !t.lit; });
    toast(t.lit ? `${t.name} stays open until 9 PM.` : `${t.name} closes at dusk again. You got ${money(price)} back.`);
  },
  pickGroom() { ui.pick.item.groom = !ui.pick.item.groom; drawTray(); drawPanel(); },
  // The kind of run: for the one being drawn, or the selected one.
  run(v) {
    const style = v === 'open' ? undefined : v, t = ui.pick?.item;
    const width = runOf({ style }).widths[0][0];
    if (ui.tool === 'trail') { ui.run = style; ui.kind = width; return drawSketch(); }
    const price = trailPrice(t.line, width, style) - trailPrice(t.line, t.width, t.style);
    if (price > Math.max(0, state.cash)) return toast(`That costs ${money(price)}, more than you have.`);
    change(`change ${t.name} to ${{ open: 'a groomed run', mogul: 'moguls', glade: 'a glade', bowl: 'a bowl', chute: 'a chute', hike: 'hike-to', road: 'a cat road' }[v]}`, () => { t.style = style; t.width = width; t.smooth = false; t.passes = 0; t.groom = flat(t) || v === 'mogul'; if (wild(t)) t.guns = false; });
    toast({ open: `${t.name} is a groomed run now. The snowcats will smooth it tonight.`, mogul: `The snowcats will stay off ${t.name}. Bumps grow as people ski it.`, glade: `Trees stand in ${t.name} now. Snowcats can’t go in.`, road: `${t.name} is a road across the mountain now.` }[v] || `${t.name} is left just as the mountain made it.`);
  },
  // Send a snowcat out now: to the selected run, or one from the list by number.
  groomNow(v) {
    const t = v === undefined ? ui.pick.item : state.trails[v], why = groomNow(t);
    drawTray(); drawPanel(); labelNumbers();
    toast(why || (t.open ? `A snowcat is heading to ${t.name}. Guests share half the run for about ${dayMinutes(t)} minutes.` : `A snowcat is heading to ${t.name}. It’s closed, so this takes about ${dayMinutes(t)} minutes.`));
  },
  lens(v) { ui.lens = v || null; paintLens(ui.lens); drawLegend(); drawRibbons(); labelNumbers(); if (v && innerWidth <= 860) setTool('look'); else drawTray(); },
  labels(v) { ui.labels = v; makeLabels(); drawTray(); },
  camera(v) { const s = land.summit; ({ front: () => flyTo(0, 100, 2500, 0.42, 0), above: () => flyTo(0, 60, 95, 26, 0), village: () => flyTo(PLAZA.x, PLAZA.z, 150, 0.42, -0.4, PLAZA.rot), summit: () => flyTo(s[0], s[1] + 60, 380, 0.4, 0.5) })[v](); },
  look(v, k) { const q = state[k][v]; if (ui.tool !== 'look') setTool('look'); pick(k, q); if (k === 'buildings') lookAt(q.x, q.z, 210); else if (k === 'lifts') lookAt(q.x0 * 0.68 + q.x1 * 0.32, q.z0 * 0.68 + q.z1 * 0.32, Math.max(200, q.len * 1.9));   // low on the lift, so its card doesn't cover the bottom station
    else { const p = q.line[(q.line.length / 2) | 0]; lookAt(p[0], p[1], Math.max(380, q.length * 0.8)); } },
  toggle(v, k) { state[k][v].open = !state[k][v].open; drawRibbons(); drawPanel(); },
  groom(v) { state.trails[v].groom = !state.trails[v].groom; drawPanel(); const why = groomPlan().missed.get(state.trails[v]); toast(why || (state.trails[v].style ? (state.trails[v].groom ? 'The snowcats will trim it when the bumps get too big.' : 'The bumps will keep growing.') : state.trails[v].groom ? 'The snowcats will groom it tonight.' : 'Left natural from tonight.')); },
  loan(v) { v = +v < 0 ? -Math.min(-v, state.debt) : +v; state.debt += v; state.cash += v; drawPanel(); drawTop(); },
  // Turn the view back to face the mountain, or step in and out.
  north() { view.controls.orbit(-view.controls.heading(), 0); },
  nearer(v) { goal.on = false; view.controls.zoom(+v); },
  event(v) { ui.event = ui.event === v ? null : v; drawPanel(); drawGuide(); },
  hosting(v) { ui.hosting = ui.hosting === v ? null : v; drawPanel(); },
  host(v, k) {
    const [key, part] = v.split(':'), t = state.trails[k];
    setHost(key, +part, t); ui.hosting = null;
    save(); drawPanel();
    toast(`${EVENTS[key].name} will be on ${t.name}.`);
  },
  book(v, k) { if (state.night) return toast('Wait for morning to book.'); book(k, +v); save(); drawTop(); drawPanel(); toast('It’s booked. Have everything ready by the morning.'); },
  unbook(v) { unbook(v); save(); drawTop(); drawPanel(); },
  mute() { toast(muteSound() ? 'Sound off. Press U to turn it on.' : 'Sound on.'); },
  watch() {
    const v = state.event;
    if (!v) return;
    setTool('look'); document.body.classList.remove('panel');
    const p = v.trail ? v.trail.line[Math.max(0, v.trail.line.length - 10)] : atBase(-34, 6);
    lookAt(p[0], p[1], v.trail ? 210 : 150);
  },
  agenda() { act.fold(1); setTool('look'); document.body.classList.add('panel'); act.tab('events'); },
  calm() { state.calm = !state.calm; state.trouble = null; save(); drawPanel(); },
  settle(v) {
    if (['fix', 'plough'].includes(v) && state.cash < state.trouble.price) return toast('You can’t afford that tonight.');
    state.trouble.choice = v; save(); drawReport();
  },
  plan(v) { const day = state.season.day + 1; setPlan(bookedOn(day), day, v); save(); drawReport(); },
  answer(v) { toast(answer(+v)); save(); drawBanner(); },
  hire() {
    const runs = wornTomorrow(), price = hirePrice(runs);
    state.cash -= price;
    for (const t of runs) t.smooth = true;
    save(); drawTop(); drawReport(); toast('The runs will be smooth by morning.');
  },
  perk(v) { ui.perk = v; drawReport(); },
  passFor(v) { state.summer.pass = v; save(); drawReport(); },
  aimFor(v) { state.summer.aim = +v; save(); drawReport(); },
  skipGuide() { state.guide = null; save(); drawGuide(); },
  morning() {
    if (state.season.day >= SEASON) {
      if (!ui.perk) { toast('Pick a bonus first.'); return false; }
      endSeason(ui.perk); ui.perk = null;
    }
    $('report').hidden = true; document.body.classList.remove('night');
    parkCats();
    if (state.buildings.some((b) => BUILDINGS[b.type].site)) forget();      // the builders' night can’t be undone
    nextMorning(); reshape(); save(); drawTop(); drawPanel(); showAsks();
    const late = state.trails.filter((t) => t.open && t.control), blown = state.lifts.filter((l) => l.open && held(l));
    if (late.length || blown.length) toast(`${late.length ? `${Math.round(state.fresh)} inches fell. Patrol opens ${late.length > 1 ? `${late.length} steep runs` : late[0].name} about ${clockText(Math.max(...late.map((t) => t.control)))}. ` : ''}${blown.length ? `Wind holds ${new Intl.ListFormat('en').format(blown.map((l) => l.name))} for now.` : ''}`);
  }
};

/** @private Start playing: a saved resort by its id, 'saved' for the latest, a sample by number, or the new village just founded. */
function start(what) {
  const id = what === 'saved' ? state.slot || ui.last || saves()[0]?.id : typeof what === 'string' ? what : null, d = id && readSave(id);
  if (typeof what === 'string' && !d) return toast('That resort can’t be read.');
  parkCats(); ui.pick = null; ui.lens = null; forget(); paintLens(null); drawLegend(); $('report').hidden = true;
  if (d) loadSaved(d); else if (what !== undefined) demoResort(what, undefined, ['First season', 'Season four', 'Season ten'][what]); else Object.assign(state, { waiting: true, guide: { step: 0 } });
  state.slot = id || newId(); ui.last = null; ui.menu = null;
  document.body.classList.remove('intro', 'panel', 'night');
  readyDetail(PLAZA.x, PLAZA.z, 1500);
  if (state.waiting) openDay(); else if (d?.day) resume(d.day); else { openDay(); warmUp(); }
  showEvent(); ui.playing = true; ui.moved = 0; ui.event = ui.perk = null; savedHour = Math.floor(state.hour);
  if (!d) store();
  ui.tab = state.guide ? 'progress' : 'mountain'; ui.speed = state.waiting ? 0 : 1;
  makeLabels(); setTool('look'); drawTop(); drawSpeed(); drawPanel();
  if (state.night) { document.body.classList.add('night'); drawReport(); startCats(); }
  view.camera.position.set(-420, 560, 1700); view.controls.target.set(0, 180, 60);
  flyTo(PLAZA.x - (state.buildings.length ? 30 : 200) * Math.sin(PLAZA.rot), PLAZA.z - (state.buildings.length ? 30 : 200) * Math.cos(PLAZA.rot), state.buildings.length ? 330 : 900, 0.42, -0.2, PLAZA.rot);     // a resort opens on its village, bare ground on the mountain
}

/** @private Run the first part of the morning so the mountain is already alive when you arrive. */
function warmUp() { for (let i = 0; i < 2400; i++) { stepEconomy(0.096); stepCrowd(0.09, priceMood()); } }

/** @private Pick a saved day up where it was left: the same hour and takings, with about as many people out. */
function resume(day) {
  openDay();
  if (day.closed) { state.night = true; state.hour = 20; state.event = null; state.stageUp = day.up ? STAGES[state.stage - 1] : null; return; }
  const v = state.event;
  state.hour = day.hour;
  if (v && day.over) Object.assign(v, { over: true, to: day.hour, sent: v.field });
  else if (v) v.sent = clamp(Math.ceil((day.hour - v.start) / (v.stop - v.start - 0.6) * v.field), 0, v.field);
  if (v?.b.calls?.[v.leg]?.at > day.hour) v.b.calls.length = v.leg;
  for (let i = 0; i < 2000; i++) { if (i < 1200) crowd.due += day.here / 1200; stepCrowd(0.09, priceMood()); }
  Object.assign(state, { arrived: day.arrived, nightGuests: day.nightGuests, sold: day.sold, today: { ...state.today, ...day.today } });
}

/** @private Let the page paint between slow steps. */
const breathe = () => new Promise((r) => setTimeout(r, 30));

/** @private */
async function boot() {
  await breathe();
  setupScene($('view')); kitSky(view.renderer); view.controls.solid = solid;
  buildGround();
  sketch = { pts: [], hover: null, group: new T.Group() };
  ui.brush = 40; setupEdit(reshape);
  view.scene.add(sketch.group);
  skiers = skierMesh(); skis = skiMesh(); view.scene.add(skis);
  view.scene.add(skiers);
  view.timer = new T.Timer();
  ui.tool = 'look'; ui.speed = 1;
  setupMenu({ start, flyTo });
  view.preview = () => { crowd.list.length = 0; parkCats(); $('report').hidden = true; document.body.classList.remove('night'); showEvent(); };
  // Your latest resort is the picture behind the menu. The finished sample stands in until you have one.
  const last = saves()[0], d = last && readSave(last.id);
  try { if (!d) throw 0; loadSaved(d); } catch { demoResort(2); }
  state.slot = null; openDay(); if (!state.waiting) warmUp();
  makeLabels(); listen();
  $('loading').textContent = '';
  ui.menu = 'home'; drawMenu();
  frame();
}
window.powder = { state, view, crowd, ui, past, start, flyTo, act, pick };   // for poking at the game from the console
boot().catch((e) => { $('loading').textContent = `This device couldn’t start the 3D view (${e.message}). Try a desktop browser with WebGL on.`; });
