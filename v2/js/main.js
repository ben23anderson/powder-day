// Starts the game, runs the frame loop, and handles building, following and the camera.
import * as T from '../vendor/three.js';
import { terrain, generate, heightAt, curve, trailProfile, gradePad, gradeTrail, clamp, lerp } from './terrain.js';
import { view, setupScene, buildGround, updateSky, pickGround } from './scene.js';
import { skierMesh, catModel, windows } from './models.js';
import { state, loadResort, rebuild, liftTopNear, liftsNear, steepest, rate, openTrails } from './resort.js';
import { crowd, stepCrowd, drawCrowd, onHill } from './skiers.js';
import { openDay, stepEconomy, closeDay, nextMorning, priceMood } from './economy.js';
import { LIFTS, BUILDINGS, LEVELS, RESORTS } from './data.js';
import { $, ui, money, drawTop, drawSpeed, drawPanel, drawDock, drawTray, drawFollow, drawReport, priceNote, toast } from './ui.js';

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
  drawCrowd(skiers);
  view.cars.count = Math.round(view.cars.userData.bays * clamp(onHill() / Math.max(1, view.cars.userData.bays * 7), 0, 1));
  moveCamera(dt);
  view.renderer.render(view.scene, view.camera);
  if (document.body.classList.contains('intro')) return;
  placeLabels();
  uiClock += dt;
  if (uiClock > 0.5) {
    uiClock = 0;
    drawTop(); drawFollow();
    if (!busy() && !state.night) drawPanel();
  }
}
/** @private Don't redraw the panel from under someone's finger, or while they are part-way through reading it with a keyboard. */
const busy = () => $('panel').matches(':active') || $('page').contains(document.activeElement);

/** @private */
function evening() { closeDay(); document.body.classList.add('night'); ui.follow = null; setTool('look'); drawTop(); drawFollow(); drawReport(); startCats(); }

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
  if (ui.follow) {
    const s = ui.follow, run = s.mode === 'ski' ? s.trail.line : null;
    if (s.mode === 'gone') ui.follow = null;
    else {
      const want = new T.Vector3(s.x, s.y + 3, s.z), shift = want.sub(controls.target).multiplyScalar(1 - Math.exp(-dt * 6));
      controls.target.add(shift); camera.position.add(shift);
      const d = camera.position.distanceTo(controls.target);
      if (d > 90) camera.position.lerp(controls.target, ease * 0.5);
      // Chase view: drift back behind the skier, looking down the run, unless the player is steering.
      if (run && !view.held) {
        const a = run[s.at], b = run[Math.min(run.length - 1, s.at + 6)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        camera.position.lerp(new T.Vector3(s.x - (b[0] - a[0]) / l * 42, s.y + 30, s.z - (b[1] - a[1]) / l * 42), 1 - Math.exp(-dt * 1.1));
      }
    }
  } else if (goal.on) {
    camera.position.lerp(goal.pos, ease); controls.target.lerp(goal.at, ease);
    if (camera.position.distanceTo(goal.pos) < 4) goal.on = false;
  }
  controls.target.x = clamp(controls.target.x, -1150, 1150); controls.target.z = clamp(controls.target.z, -1150, 1150);
  controls.update();
  const floor = heightAt(camera.position.x, camera.position.z) + 9;
  if (Math.max(Math.abs(camera.position.x), Math.abs(camera.position.z)) < 1200 && camera.position.y < floor) camera.position.y = floor;
}

// ------------------------------------------------------------ labels
/** @private */
function makeLabels() {
  const list = [
    ...state.lifts.map((l) => ({ text: l.name, cls: 'lift', item: l, x: lerp(l.x0, l.x1, 0.62), z: lerp(l.z0, l.z1, 0.62), up: 26 })),
    ...state.trails.map((t) => { const p = t.line[(t.line.length * 0.45) | 0]; return { text: t.name, item: t, x: p[0], z: p[1], up: 10 }; })
  ];
  $('labels').replaceChildren(...list.map((q) => {
    const d = document.createElement('div');
    d.className = q.cls || '';
    if (q.item.line) { const s = document.createElement('span'); s.textContent = LEVELS[q.item.level].sign; s.style.color = LEVELS[q.item.level].color; d.append(s); }
    d.append(q.text);
    q.el = d; q.y = heightAt(q.x, q.z) + q.up;
    return d;
  }));
  view.labels = list;
  view.labels.forEach((q) => { q.w = q.el.offsetWidth; });
  drawRibbons();
}
const point = new T.Vector3();
/** @private Lifts are placed first; any label that would overlap one already placed is hidden. */
function placeLabels() {
  const w = view.renderer.domElement.clientWidth, h = view.renderer.domElement.clientHeight, used = [];
  for (const q of view.labels) {
    point.set(q.x, q.y, q.z).project(view.camera);
    q.w ||= q.el.offsetWidth;
    const x = (point.x + 1) / 2 * w - q.w / 2, y = (1 - point.y) / 2 * h - 14;
    const show = !ui.follow && !state.night && point.z < 1 && x > 4 && y > 64 && x < w && y < h - 90 && !used.some((u) => Math.abs(u[1] - y) < 28 && x < u[0] + u[2] + 6 && u[0] < x + q.w + 6);
    q.el.style.visibility = show ? 'visible' : 'hidden';
    if (show) { used.push([x, y, q.w]); q.el.style.transform = `translate(${x | 0}px,${y | 0}px)`; q.el.classList.toggle('off', !q.item.open); }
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
function drawRibbons() {
  if (view.ribbons) view.scene.remove(view.ribbons);
  view.ribbons = new T.Group();
  if (ui.map) for (const t of state.trails) view.ribbons.add(ribbon(t.line, 9, () => (t.open && !t.dead ? LEVELS[t.level].color : '#d93f12')));
  view.scene.add(view.ribbons);
}

// ------------------------------------------------------------ building
/** @private */
function setTool(tool) {
  ui.tool = tool;
  ui.kind = { lift: 'double', trail: 36, building: 'lodge' }[tool];
  sketch.pts = []; sketch.hover = null;
  $('view').classList.toggle('build', tool !== 'look');
  if (tool !== 'look') document.body.classList.remove('panel');
  drawDock(); drawSketch();
}

/** @private Price the sketch and explain it in words a mountain manager would use. */
function plan() {
  const pts = sketch.pts, all = sketch.hover ? [...pts, sketch.hover] : pts;
  if (ui.tool === 'building') {
    const d = BUILDINGS[ui.kind], p = all[all.length - 1];
    if (!p) return { text: 'Tap the ground to place it. The site is graded level for you.' };
    const dirt = gradePad({ x: p.x, z: p.z, r: d.r }, terrain.h.slice()), cost = d.cost + dirt * 1.1;
    const clash = state.buildings.some((b) => Math.hypot(b.x - p.x, b.z - p.z) < (BUILDINGS[b.type].r + d.r) * 0.62);
    return { cost, bad: clash || cost > state.cash, ok: pts.length ? `Build for ${money(cost)}` : '', text: clash ? 'Too close to another building.' : `Moves ${Math.round(dirt).toLocaleString('en-US')} m³ of earth. ${money(cost)} in all.${cost > state.cash ? ' You can’t afford it yet.' : ''}` };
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
  const tip = { ...plan(), placing: sketch.pts.length > 0 }, all = sketch.hover ? [...sketch.pts, sketch.hover] : sketch.pts;
  sketch.tip = tip;
  if (ui.tool === 'building' && all.length) {
    const p = all[all.length - 1], r = BUILDINGS[ui.kind].r, ring = [];
    for (let i = 0; i <= 48; i++) ring.push([p.x + Math.cos(i / 48 * 6.2832) * r, p.z + Math.sin(i / 48 * 6.2832) * r]);
    sketch.group.add(ribbon(ring, 2.5, () => (tip.bad ? '#d93f12' : '#123f36')));
  } else if (all.length > 1) {
    const line = ui.tool === 'lift' ? curve(all.slice(0, 2).map((p) => [p.x, p.z])) : curve(all.map((p) => [p.x, p.z])), y = trailProfile(line);
    const grade = (i) => { const a = Math.max(0, i - 4), b = Math.min(line.length - 1, i + 4); return (y[a] - y[b]) / Math.max(1, Math.hypot(line[a][0] - line[b][0], line[a][1] - line[b][1])); };
    sketch.group.add(ribbon(line, ui.tool === 'lift' ? 5 : ui.kind, (i) => (ui.tool === 'lift' ? '#123f36' : LEVELS[rate(grade(i))].color)));
  }
  for (const p of sketch.pts) { const m = new T.Mesh(new T.SphereGeometry(5, 14, 10), new T.MeshBasicMaterial({ color: '#d93f12' })); m.position.set(p.x, heightAt(p.x, p.z) + 3, p.z); sketch.group.add(m); }
  drawTray(tip);
}

/** @private */
function confirmBuild() {
  sketch.hover = null;
  const p = sketch.pts, tip = plan();
  if (tip.bad || !tip.ok) return;
  state.cash -= tip.cost;
  let what;
  if (ui.tool === 'building') { what = BUILDINGS[ui.kind].name; state.buildings.push({ type: ui.kind, x: p[p.length - 1].x, z: p[p.length - 1].z, rot: 0 }); }
  else if (ui.tool === 'lift') {
    const [a, b] = p, up = heightAt(a.x, a.z) < heightAt(b.x, b.z), lo = up ? a : b, hi = up ? b : a;
    what = LIFT_NAMES[state.lifts.length % LIFT_NAMES.length];
    state.lifts.push({ name: what, type: ui.kind, x0: lo.x, z0: lo.z, x1: hi.x, z1: hi.z, open: true });
  } else { what = TRAIL_NAMES[state.trails.length % TRAIL_NAMES.length]; state.trails.push({ name: what, width: ui.kind, groom: true, open: true, pts: p.map((q) => [q.x, q.z]) }); }
  // Skiers keep skiing while the hill changes under them, so remember where runs were counted.
  const counts = state.trails.map((t) => t.count || 0);
  rebuild();
  state.trails.forEach((t, i) => { t.count = counts[i]; });
  makeLabels(); setTool('look'); drawTop(); drawPanel();
  toast(`${what} is open.`);
}

/** @private The skier nearest a tap, if one is close. */
function skierAt(cx, cy) {
  const r = $('view').getBoundingClientRect();
  let best = null, bd = 22;
  for (const s of crowd.list) if (s.slot >= 0) {
    point.set(s.x, s.y + 2, s.z).project(view.camera);
    const d = Math.hypot((point.x + 1) / 2 * r.width + r.left - cx, (1 - point.y) / 2 * r.height + r.top - cy);
    if (point.z < 1 && d < bd) { bd = d; best = s; }
  }
  return best;
}

/** @private */
function listen() {
  const canvas = $('view');
  let down = null, lastHover = 0;
  canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; goal.on = false; view.held = true; });
  canvas.addEventListener('pointermove', (e) => {
    if (ui.tool === 'look' || e.pointerType === 'touch' || e.buttons || performance.now() - lastHover < 60) return;
    if ((ui.tool === 'lift' && sketch.pts.length === 2) || (ui.tool === 'building' && sketch.pts.length)) return;
    lastHover = performance.now();
    const p = pickGround(e.clientX, e.clientY);
    if (p) { sketch.hover = snap(p); drawSketch(); }
  });
  canvas.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
    if (ui.tool === 'look') { const s = skierAt(e.clientX, e.clientY); if (s) follow(s); return; }
    const p = pickGround(e.clientX, e.clientY);
    if (!p) return;
    if ((ui.tool === 'lift' && sketch.pts.length === 2) || ui.tool === 'building') sketch.pts = [];
    sketch.pts.push(snap(p)); sketch.hover = null; drawSketch();
  });
  addEventListener('pointerup', () => { view.held = false; });
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-do]'); if (b) { act[b.dataset.do](b.dataset.v, b.dataset.k); if ($('page').contains(document.activeElement)) document.activeElement.blur(); } });
  document.addEventListener('input', (e) => { if (e.target.id === 'price') { state.price = +e.target.value; $('priceNow').textContent = `$${state.price}`; $('priceNote').textContent = priceNote(); } });
  document.addEventListener('change', (e) => { if (e.target.id === 'price') e.target.blur(); });
  document.addEventListener('keydown', (e) => {
    if (document.body.classList.contains('intro')) return;
    if (e.key === 'Escape') act.cancel();
    if (e.key === 'Enter' && ui.tool !== 'look' && document.activeElement === document.body) confirmBuild();
    if (e.key === 'Backspace' && sketch.pts.length) { sketch.pts.pop(); drawSketch(); }
    if (e.key === ' ' && document.activeElement === document.body) { e.preventDefault(); act.speed(ui.speed ? 0 : 1); }
  });
  $('panelBtn').addEventListener('click', () => { setTool('look'); document.body.classList.toggle('panel'); });
}

/** @private */
function follow(s) { ui.follow = s; goal.on = false; const a = s.yaw + Math.PI; view.controls.target.set(s.x, s.y + 3, s.z); view.camera.position.set(s.x + Math.sin(a) * 42, s.y + 30, s.z + Math.cos(a) * 42); drawFollow(); drawDock(); }

const act = {
  speed(v) { ui.speed = +v; drawSpeed(); },
  tab(v) { ui.tab = v; drawPanel(); $('page').scrollTop = 0; },
  tool(v) {
    if (v === 'map') { ui.map = !ui.map; drawRibbons(); drawDock(); return; }
    if (v === 'follow') { const pool = crowd.list.filter((s) => s.mode === 'ski' && s.at < 20); if (ui.follow) act.unfollow(); else if (pool.length) follow(pool[(Math.random() * pool.length) | 0]); else toast('Nobody is at the top of a run right now.'); return; }
    if (state.night && v !== 'look') return toast('Wait for morning to build.');
    setTool(v);
  },
  kind(v) { ui.kind = ui.tool === 'trail' ? +v : v; drawSketch(); },
  confirm: confirmBuild,
  cancel() { if (ui.follow) act.unfollow(); setTool('look'); },
  unfollow() { ui.follow = null; drawFollow(); drawDock(); flyTo(view.controls.target.x, view.controls.target.z, 420); },
  look(v, k) { const q = state[k][v]; document.body.classList.remove('panel'); if (k === 'lifts') flyTo((q.x0 + q.x1) / 2, (q.z0 + q.z1) / 2, q.len * 0.9); else { const p = q.line[(q.line.length / 2) | 0]; flyTo(p[0], p[1], 430); } },
  toggle(v, k) { state[k][v].open = !state[k][v].open; drawRibbons(); drawPanel(); },
  groom(v) { state.trails[v].groom = !state.trails[v].groom; drawPanel(); toast(state.trails[v].groom ? 'The cats will groom it tonight.' : 'Left natural from tonight.'); },
  snow() { state.snowmaking = !state.snowmaking; drawPanel(); },
  loan(v) { v = +v < 0 ? -Math.min(-v, state.debt) : +v; state.debt += v; state.cash += v; drawPanel(); drawTop(); },
  morning() {
    $('report').hidden = true; document.body.classList.remove('night');
    for (const c of cats) view.scene.remove(c.m);
    cats = [];
    rebuild(); makeLabels(); nextMorning(); drawTop(); drawPanel();
  },
  visit(v) { start(+v); }
};

/** @private */
function start(n) {
  for (const c of cats) view.scene.remove(c.m);
  cats = []; ui.follow = null; $('report').hidden = true;
  loadResort(n); openDay(); warmUp();
  document.body.classList.remove('intro', 'panel', 'night');
  ui.tab = n ? 'mountain' : 'progress'; ui.speed = 1;
  makeLabels(); setTool('look'); drawTop(); drawSpeed(); drawPanel(); drawFollow();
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
window.powder = { state, view, crowd, ui, start, flyTo };   // for poking at the game from the console
boot().catch((e) => { $('loading').textContent = `This device couldn’t start the 3D view (${e.message}). Try a desktop browser with WebGL on.`; });
