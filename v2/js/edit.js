// Hands-on editing: drag bends, stations and buildings, paint trees, and undo any of it.
// Everything is worth what it cost to build. Moving is free, removing pays it all back,
// and undo puts both the mountain and the money back.
import * as T from '../vendor/three.js';
import { lineAt, heightAt, curve, trailProfile, clamp, lerp } from './terrain.js';
import { view, pickGround, plantForest, treeSpot, TREE_CELL } from './scene.js';
import { state, save, steepest, JOIN, REACH, liftTopNear, liftsNear, onTrail } from './resort.js';
import { sendAway } from './skiers.js';
import { CAT, LIGHTS } from './ops.js';
import { LIFTS, BUILDINGS, LEVELS, specOf } from './data.js';
import { RUNS, ratingOf } from './runs.js';
import { fencePrice, fenceProblem, fenceLength, fenceModel } from './fences.js';
import { ribbon, ring, wipe } from './draw.js';
import { drawPark, featPrice, featSpot, settleFeat, span } from './park.js';
import { $, ui, money, toast, drawTray } from './ui.js';

// ------------------------------------------------------------ what things are worth
export const liftPrice = (type, x0, z0, x1, z1) => LIFTS[type].cost + LIFTS[type].perM * Math.hypot(x1 - x0, z1 - z0);
export const trailPrice = (line, width, style = 'open') => line.length * 6 * width * RUNS[style].cost;
export const lightPrice = (line) => line.length * 6 * LIGHTS.perM;
/** @private */
function worth() {
  return state.lifts.reduce((n, l) => n + liftPrice(l.type, l.x0, l.z0, l.x1, l.z1), 0)
    + state.trails.reduce((n, t) => n + trailPrice(curve(t.pts), t.width, t.style) + (t.lit ? lightPrice(curve(t.pts)) : 0) + (t.feats || []).reduce((c, f) => c + featPrice(f), 0), 0)
    + state.buildings.reduce((n, b) => n + specOf(b).cost + (b.cats || 0) * CAT.cost, 0)
    + state.fences.reduce((n, f) => n + fencePrice(f), 0);
}

// ------------------------------------------------------------ undo
const KEEP = { lifts: ['name', 'type', 'x0', 'z0', 'x1', 'z1', 'open', 'event'], trails: ['name', 'width', 'groom', 'lit', 'open', 'pts', 'feats', 'style', 'hosts', 'event'], buildings: ['type', 'x', 'z', 'rot', 'id', 'nopath', 'cats', 'level', 'style', 'due'], fences: ['type', 'pts'], kept: ['pts', 'width', 'ends'], gone: ['line'] };
export const past = { undo: [], redo: [] };
/** @private */
const copy = (o, fields) => structuredClone(Object.fromEntries(fields.map((f) => [f, o[f]])));
/** @private Everything the player has built. The objects stay the same ones, so skiers never lose their run. */
const take = (label) => ({ label, paths: state.paths, trees: state.trees.slice(), lists: Object.fromEntries(Object.entries(KEEP).map(([k, f]) => [k, state[k].map((o) => [o, copy(o, f)])])) });

let reshape;                         // main's redraw after a change to the hill
export function setupEdit(fn) { reshape = fn; }
export function forget() { past.undo = []; past.redo = []; drawHist(); }

// Make a change as one undoable step: settle the money, then recut the mountain.
export function change(label, fn) {
  const was = take(label), value = worth();
  fn();
  past.undo.push(was); past.redo = [];
  if (past.undo.length > 60) past.undo.shift();
  settle(was, value);
}
// Park features sit on top of the snow, so shaping one skips recutting the mountain. `begin` marks the undo point
// when a slider or drag starts, and `commit` settles the money when it ends.
let open = null;
export function begin(label) { open ||= { was: take(label), value: worth() }; }
export function commit(t) {
  if (!open) return;
  const { was, value } = open, more = worth() - value;
  open = null;
  if (more > Math.max(0, state.cash)) {
    for (const [o, v] of was.lists.trails) if (o === t) t.feats = structuredClone(v.feats || []);
    drawPark(t); makeGrips(); drawTray();
    return toast(`That needs ${money(more)}, more than you have.`);
  }
  state.cash -= more;
  past.undo.push(was); past.redo = [];
  if (past.undo.length > 60) past.undo.shift();
  drawPark(t); makeGrips(); drawTray(); drawHist(); save();
}
/** @private Pay or refund the difference, and find a new plan for anyone using something that moved or went. */
function settle(was, value) {
  state.cash += value - worth();
  const moved = [];
  for (const k of ['lifts', 'trails', 'buildings']) for (const [o, v] of was.lists[k]) {
    if (!state[k].includes(o) || (k === 'lifts' && ['type', 'x0', 'z0', 'x1', 'z1'].some((f) => o[f] !== v[f])) || (k === 'buildings' && (o.x !== v.x || o.z !== v.z))) moved.push(o);
  }
  for (const o of moved) { if (o.chairs) { o.chairs = null; o.queue = []; } }
  reshape();
  moved.forEach(sendAway);
  drawHist();
}
/** @private */
function swap(from, to) {
  const s = from[from.length - 1];
  if (!s) return;
  const now = take(s.label), value = worth();
  const put = (q) => { for (const [k, f] of Object.entries(KEEP)) state[k] = q.lists[k].map(([o, v]) => Object.assign(o, copy(v, f))); state.trees = q.trees.slice(); state.paths = q.paths.slice(); };
  put(s);
  if (worth() - value > Math.max(0, state.cash)) { put(now); return toast('You’ve already spent that money.'); }
  from.pop(); to.push(now);
  settle(now, value);
  return s.label;
}
export function undo() { const l = swap(past.undo, past.redo); if (l) toast(`Undid: ${l}.`); }
export function redo() { const l = swap(past.redo, past.undo); if (l) toast(`Redid: ${l}.`); }
let edited = 0;
// On a phone the undo buttons step aside a few seconds after an edit. They come back with the next edit, tool or selection.
export function restHist() {
  const small = innerWidth <= 860 || innerHeight <= 480, resting = small && ui.tool === 'look' && !ui.pick && performance.now() - edited > 6000;
  $('hist').hidden = (!past.undo.length && !past.redo.length) || resting || (small && document.body.classList.contains('panel'));
}
export function drawHist() {
  const b = (k, name, list, d) => `<button data-do="${k}" ${list.length ? '' : 'disabled'} title="${name}${list.length ? `: ${list[list.length - 1].label}` : ''}" aria-label="${name}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg></button>`;
  edited = performance.now(); restHist();
  $('hist').innerHTML = b('undo', 'Undo', past.undo, 'M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3') + b('redo', 'Redo', past.redo, 'M15 14l5-5-5-5M20 9H9a5 5 0 0 0 0 10h3');
}

// ------------------------------------------------------------ rules
// Why a building can't stand here, or an empty string.
export function siteProblem(type, x, z, self) {
  if (BUILDINGS[type].site && !self && state.buildings.some((b) => b.type === type)) return 'You already have one, and there’s only ever one.';
  const r = BUILDINGS[type].r;
  if (state.buildings.some((b) => b !== self && Math.hypot(b.x - x, b.z - z) < (BUILDINGS[b.type].r + r) * (b.type === type && type === 'parking' ? 0.98 : 0.85))) return 'Too close to another building.';
  if (BUILDINGS[type].high && heightAt(x, z) < lineAt(x) * 0.8) return 'Build this one high up, near a summit.';
  const over = BUILDINGS[type].site && state.lifts.find((l) => { const d = clamp((x - l.x0) * l.dx + (z - l.z0) * l.dz, 0, l.len); return Math.hypot(l.x0 + l.dx * d - x, l.z0 + l.dz * d - z) < r * 0.9 + 6; });
  if (over) return `That’s right under ${over.name}.`;
  const t = state.trails.find((q) => q.line.some((p) => Math.hypot(p[0] - x, p[1] - z) < q.width / 2 + r * 0.6));
  return t ? `That would block ${t.name}.` : '';
}
export function liftProblem(a, b, type) {
  const def = LIFTS[type], long = Math.hypot(a.x - b.x, a.z - b.z), rise = Math.abs(heightAt(a.x, a.z) - heightAt(b.x, b.z));
  if (def.surface) return long < 50 ? 'Too short to be worth a lift.' : long > def.max ? `Too long. A ${def.name.toLowerCase()} can only reach ${Math.round(def.max * 3.281)} ft.` : rise < 4 ? 'That’s almost flat. Reach higher.' : '';
  return long < 150 ? 'Too short to be worth a lift.' : rise < 25 ? 'That’s almost flat. Reach higher.' : '';
}
// How a line of points would ski: its rating, price, and whether people can get down it.
export function trailFacts(pts, width, self, style = self?.style) {
  const line = curve(pts), y = trailProfile(line), steep = steepest(line, y), a = pts[0], b = pts[pts.length - 1], level = ratingOf(steep, style);
  const joined = liftsNear(...b).length || onTrail(...b, self) || liftTopNear(...b), fed = liftTopNear(...a) || onTrail(...a, self);
  return { line, y, level, style, price: trailPrice(line, width, style), bad: heightAt(...a) < heightAt(...b) + 8 ? 'Trails have to run downhill.' : '',
    text: `${LEVELS[level].sign} ${LEVELS[level].name}, ${Math.round(steep * 100)}% at its steepest.${!fed ? ' It doesn’t start at a lift yet.' : !joined ? ' It doesn’t reach a lift yet.' : ''}` };
}
export function trailRibbon(f, width) {
  const grade = (i) => { const a = Math.max(0, i - 4), b = Math.min(f.line.length - 1, i + 4); return (f.y[a] - f.y[b]) / Math.max(1, Math.hypot(f.line[a][0] - f.line[b][0], f.line[a][1] - f.line[b][1])); };
  return ribbon(f.line, width, (i) => LEVELS[ratingOf(grade(i), f.style)].color);
}
// Trails start just off a lift's unloading ramp.
export function snapTop(p) { const l = liftTopNear(p.x, p.z, 55); return l ? { x: l.x1 + l.dx * 4 + l.nx * 14, z: l.z1 + l.dz * 4 + l.nz * 14 } : p; }

// ------------------------------------------------------------ handles
/** @private */
const names = (list) => new Intl.ListFormat('en').format(list.map((t) => t.name));
// Runs that start at a lift's top station (end 1) or finish at its bottom one (end 0).
export const meeting = (l, end, reach = end ? JOIN : REACH) => state.trails.filter((t) => { const q = t.pts[end ? 0 : t.pts.length - 1]; return Math.hypot(q[0] - l['x' + end], q[1] - l['z' + end]) <= reach; });
/** @private Whether a run would still meet a station put here. Riders can also be let off beside a run, partway down. */
const touches = (t, end, x, z) => (end ? t.line.slice(0, -6) : t.line.slice(-1)).some((q) => Math.hypot(q[0] - x, q[1] - z) < (end ? JOIN : REACH));
let grips = [], draft = null, layer;
export const sketchGrip = { pts: null, moved: null };   // main lends its half-drawn line, so its points drag too

// Put grips on whatever is selected. Dots reshape, a plus adds a bend, the arrow turns.
export function makeGrips() {
  layer = $('handles');
  const p = ui.pick, add = (kind, x, z, i, name) => ({ kind, x, z, i, name });
  grips = [];
  if (ui.tool === 'park') grips = ui.park.feats.map((f, i) => { const q = featSpot(ui.park, f); return { ...add('feat', q.x, q.z, i, `Feature ${i + 1}`), f }; });
  else if (sketchGrip.pts) grips = sketchGrip.pts.map((q, i) => add('dot', q.x, q.z, i, 'Point'));
  else if (p && ui.tool === 'look' && !state.night) {
    if (p.kind === 'trails') {
      const P = p.item.pts, n = P.length - 1;
      P.forEach((q, i) => {
        grips.push(add(i === 0 || i === n ? 'end' : 'dot', q[0], q[1], i, i === 0 ? 'Start of the trail' : i === n ? 'End of the trail' : 'Bend'));
        if (i < n) { const c = curve(P), len = c.length / n, m = c[Math.min(c.length - 1, Math.round((i + 0.5) * len))]; grips.push(add('plus', m[0], m[1], i + 1, 'Add a bend')); }
      });
    }
    if (p.kind === 'lifts') grips = [add('end', p.item.x0, p.item.z0, 0, 'Bottom station'), add('end', p.item.x1, p.item.z1, 1, 'Top station')];
    if (p.kind === 'paths') {
      const s = p.item, P = s.kept ? s.pts : [s.line[0], s.line[s.line.length - 1]], n = P.length - 1;
      P.forEach((q, i) => {
        if (i && i < n) grips.push(add('dot', q[0], q[1], i, 'Bend'));
        if (i < n) { const c = s.kept ? curve([q, P[i + 1]]) : s.line, m = s.kept ? [(q[0] + P[i + 1][0]) / 2, (q[1] + P[i + 1][1]) / 2] : c[c.length >> 1]; grips.push(add('plus', m[0], m[1], i + 1, 'Bend the path here')); }
      });
    }
    if (p.kind === 'fences') p.item.pts.forEach((q, i, P) => {
      grips.push(add(i && i < P.length - 1 ? 'dot' : 'end', q[0], q[1], i, i && i < P.length - 1 ? 'Corner' : 'End of the fence'));
      if (P[i + 1]) grips.push(add('plus', (q[0] + P[i + 1][0]) / 2, (q[1] + P[i + 1][1]) / 2, i + 1, 'Add a corner'));
    });
    if (p.kind === 'buildings') { const r = BUILDINGS[p.item.type].r + 7, b = p.item; grips = [add('move', b.x, b.z, 0, 'Move'), add('turn', b.x + Math.sin(b.rot) * r, b.z + Math.cos(b.rot) * r, 1, 'Turn')]; }
  }
  layer.replaceChildren(...grips.map((g) => {
    const el = document.createElement('button');
    el.className = `${g.kind}${g.kind === 'dot' && ui.bend === g.i && !sketchGrip.pts ? ' on' : ''}${g.f && g.i === ui.feat ? ' on' : ''}`; el.setAttribute('aria-label', g.name); el.title = g.name;
    el.innerHTML = { move: '<svg viewBox="0 0 24 24"><path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/></svg>', turn: '<svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 1 0-2 6M20 4v7h-7"/></svg>', plus: '<i>+</i>', feat: `<i>${g.i + 1}</i>` }[g.kind] || '<i></i>';
    g.el = el;
    el.addEventListener('pointerdown', (e) => grab(e, g));
    return el;
  }));
}
const v = new T.Vector3();
export function placeGrips() {
  if (!grips.length) return;
  const c = view.renderer.domElement, w = c.clientWidth, h = c.clientHeight;
  for (const g of grips) {
    v.set(g.x, heightAt(g.x, g.z) + 2, g.z).project(view.camera);
    g.sx = (v.x + 1) / 2 * w; g.sy = (1 - v.y) / 2 * h;
    g.el.style.display = v.z < 1 && (!draft || g === draft.g || !['plus', 'turn'].includes(g.kind)) ? '' : 'none';
    g.el.style.transform = `translate(${g.sx - 22}px,${g.sy - 22}px)`;
  }
}

/** @private */
function grab(e, g) {
  if (!e.isPrimary || draft) return;
  e.preventDefault(); e.stopPropagation();
  const r = $('view').getBoundingClientRect(), off = [e.clientX - r.left - g.sx, e.clientY - r.top - g.sy];
  draft = { g, from: [e.clientX, e.clientY], moved: false, bad: '', x0: g.x, z0: g.z };
  view.still = true;                 // stops any camera glide under the finger
  g.el.setPointerCapture(e.pointerId);
  let last = 0;
  const move = (m) => {
    if (!draft.moved && Math.hypot(m.clientX - draft.from[0], m.clientY - draft.from[1]) < 6) return;
    draft.moved = true;
    if (performance.now() - last < 30) return;
    last = performance.now();
    const p = pickGround(m.clientX - off[0], m.clientY - off[1]);
    if (p) drag(p);
  };
  const end = (m) => {
    g.el.removeEventListener('pointermove', move); g.el.removeEventListener('pointerup', end); g.el.removeEventListener('pointercancel', end);
    last = 0;
    if (m.type === 'pointerup') { if (draft.moved) move(m); drop(); } else cancelDrag();
  };
  g.el.addEventListener('pointermove', move); g.el.addEventListener('pointerup', end); g.el.addEventListener('pointercancel', end);
}

/** @private Show the change while the finger is still down. Nothing is cut until it lifts. */
function drag(p) {
  const { g } = draft;
  if (g.f) {                         // slide a park feature along its run
    const t = ui.park, near = t.line.reduce((b, q, i) => { const d = Math.hypot(q[0] - p.x, q[1] - p.z); return d < b[0] ? [d, i] : b; }, [1e9, 0])[1];
    begin('slide a feature');
    const at = settleFeat(t, g.f, t.dist[near] - span(t, g.f) / 2);
    if (at === null) return;
    g.f.at = at;
    drawPark(t);
    ui.feat = t.feats.indexOf(g.f);
    const q = featSpot(t, g.f);
    g.x = q.x; g.z = q.z;
    return drawTray();
  }
  if (sketchGrip.pts) { g.x = p.x; g.z = p.z; sketchGrip.pts[g.i] = p; return sketchGrip.moved(); }
  const { kind, item } = ui.pick, out = view.draft ||= new T.Group();
  view.scene.add(out);
  wipe(out);
  let note = '', price = 0;
  if (kind === 'trails') {
    if (g.kind === 'end' && g.i === 0) p = snapTop(p);
    const pts = item.pts.map((q) => q.slice());
    if (g.kind === 'plus') pts.splice(g.i, 0, [p.x, p.z]); else pts[g.i] = [p.x, p.z];
    const f = trailFacts(pts, item.width, item);
    out.add(trailRibbon(f, item.width));
    draft.pts = pts; draft.bad = f.bad; note = f.text; price = f.price - trailPrice(curve(item.pts), item.width, item.style);
  } else if (kind === 'paths') {
    const pts = (item.kept ? item.pts : [item.line[0], item.line[item.line.length - 1]]).map((q) => q.slice());
    if (g.kind === 'plus') pts.splice(g.i, 0, [p.x, p.z]); else pts[g.i] = [p.x, p.z];
    const inside = state.buildings.find((b) => Math.hypot(b.x - p.x, b.z - p.z) < BUILDINGS[b.type].r * 0.7);
    draft.pts = pts; draft.bad = inside ? 'A path can’t run through a building.' : '';
    out.add(ribbon(curve(pts), item.width, () => (draft.bad ? '#d93f12' : '#1f8a4c')));
    note = 'It will stay the way you leave it.';
  } else if (kind === 'fences') {
    const pts = item.pts.map((q) => q.slice());
    if (g.kind === 'plus') pts.splice(g.i, 0, [p.x, p.z]); else pts[g.i] = [p.x, p.z];
    draft.pts = pts; draft.bad = fenceProblem(pts); price = fencePrice({ type: item.type, pts }) - fencePrice(item);
    note = `${Math.round(fenceLength(pts) * 3.281).toLocaleString('en-US')} ft long.`;
    out.add(ribbon(pts, 2.4, () => (draft.bad ? '#d93f12' : '#1f8a4c')));
    if (!draft.bad) out.add(fenceModel({ type: item.type, pts }));
  } else if (kind === 'lifts') {
    const end = String(g.i), l = { x0: item.x0, z0: item.z0, x1: item.x1, z1: item.z1 }, dx = p.x - l['x' + end], dz = p.z - l['z' + end];
    l['x' + end] = p.x; l['z' + end] = p.z;
    // Runs that meet this station stay where they are, unless you asked for them to come along.
    draft.carry = ui.along ? meeting(item, g.i, g.i ? JOIN : 60).map((t) => { const i = g.i ? 0 : t.pts.length - 1; return { t, pts: t.pts.map((c, n) => (n === i ? [c[0] + dx, c[1] + dz] : c.slice())) }; }) : [];
    draft.lost = meeting(item, g.i).filter((t) => !draft.carry.some((c) => c.t === t) && !touches(t, g.i, p.x, p.z));
    draft.bad = liftProblem({ x: l.x0, z: l.z0 }, { x: l.x1, z: l.z1 }, item.type) || (heightAt(l.x0, l.z0) > heightAt(l.x1, l.z1) ? 'The top station has to be higher.' : '');
    out.add(ribbon(curve([[l.x0, l.z0], [l.x1, l.z1]]), 6, () => (draft.bad ? '#d93f12' : '#123f36')));
    price = liftPrice(item.type, l.x0, l.z0, l.x1, l.z1) - liftPrice(item.type, item.x0, item.z0, item.x1, item.z1);
    for (const c of draft.carry) { const f = trailFacts(c.pts, c.t.width, c.t); out.add(trailRibbon(f, c.t.width * 0.6)); price += f.price - trailPrice(curve(c.t.pts), c.t.width, c.t.style); if (f.bad) draft.bad ||= `${c.t.name} would have to run uphill.`; }
    draft.ends = l;
    note = `${Math.round(Math.hypot(l.x1 - l.x0, l.z1 - l.z0) * 3.281).toLocaleString('en-US')} ft long, ${Math.round((heightAt(l.x1, l.z1) - heightAt(l.x0, l.z0)) * 3.281).toLocaleString('en-US')} ft of vertical.${draft.carry.length ? ` ${new Intl.ListFormat('en').format(draft.carry.map((c) => c.t.name))} will follow.` : ''}${draft.lost.length ? ` ${names(draft.lost)} won’t ${g.i ? 'start from' : 'lead back to'} it anymore.` : ''}`;
  } else if (g.kind === 'turn') {
    const step = Math.PI / 24, r = BUILDINGS[item.type].r + 7;
    draft.rot = Math.round(Math.atan2(p.x - item.x, p.z - item.z) / step) * step;
    item.model.rotation.y = draft.rot;
    p = { x: item.x + Math.sin(draft.rot) * r, z: item.z + Math.cos(draft.rot) * r };
    note = 'Let go to set it.';
  } else {
    draft.bad = siteProblem(item.type, p.x, p.z, item);
    item.model.position.set(p.x, heightAt(p.x, p.z), p.z);
    out.add(ribbon(ring(p, BUILDINGS[item.type].r), 3, () => (draft.bad ? '#d93f12' : '#1f8a4c')));
    note = 'Moving is free.';
  }
  if (!draft.bad && price > Math.max(0, state.cash)) draft.bad = `That needs ${money(price)} more than you have.`;
  g.x = p.x; g.z = p.z;
  ui.live = { bad: !!draft.bad, text: draft.bad || `${note}${Math.abs(price) >= 100 ? ` ${price > 0 ? 'Costs' : 'Saves'} ${money(Math.abs(price))}.` : ''}` };
  drawTray();
}

/** @private */
function drop() {
  const d = draft, { g } = d;
  if (g.f) { draft = null; view.still = false; ui.feat = ui.park.feats.indexOf(g.f); if (d.moved) commit(ui.park); makeGrips(); return drawTray(); }
  if (sketchGrip.pts) { draft = null; view.still = false; return makeGrips(); }
  if (!d.moved) {                    // a tap picks a bend, so it can be removed
    cancelDrag();
    if (g.kind === 'dot') { ui.bend = ui.bend === g.i ? null : g.i; makeGrips(); drawTray(); }
    return;
  }
  const { kind, item } = ui.pick;
  if (d.bad) { cancelDrag(); return toast(`${d.bad} It stays where it was.`); }
  finish();
  if (kind === 'paths') keepPath('bend a path', d.pts, item.width);
  else if (kind === 'fences') change('move a fence', () => { item.pts = d.pts; });
  else if (kind === 'trails') change(`${g.kind === 'plus' ? 'bend' : 'reshape'} ${item.name}`, () => { item.pts = d.pts; });
  else if (kind === 'lifts') {
    change(`move ${item.name}`, () => { Object.assign(item, d.ends); for (const c of d.carry) c.t.pts = c.pts; });
    if (d.lost.length) toast(`${names(d.lost)} stayed put and no longer ${d.lost.length > 1 ? 'meet' : 'meets'} ${item.name}.`);
  }
  else if (g.kind === 'turn') change(`turn the ${specOf(item).name.toLowerCase()}`, () => { item.rot = d.rot; });
  else change(`move the ${specOf(item).name.toLowerCase()}`, () => { item.x = g.x; item.z = g.z; });
}
/** @private */
function finish() { draft = null; view.still = false; ui.live = null; if (view.draft) wipe(view.draft); }
export function cancelDrag() {
  if (!draft) return;
  const { g } = draft, p = ui.pick;
  g.x = draft.x0; g.z = draft.z0;
  finish();
  if (p?.kind === 'buildings') { p.item.model.position.set(p.item.x, p.item.y, p.item.z); p.item.model.rotation.y = p.item.rot; }
  drawTray();
}
export const dragging = () => !!draft;

// Pin a stretch of path to the way the player wants it.
export function keepPath(label, pts, width) {
  const { item } = ui.pick, e = { pts, width, ends: item.ends.slice() };
  change(label, () => { const i = state.kept.indexOf(item.kept); if (i < 0) state.kept.push(e); else state.kept[i] = e; ui.pick = { kind: 'paths', item: { kept: e } }; });
}
export function removeBend() {
  if (ui.pick.kind === 'paths') { const i = ui.bend; ui.bend = null; return keepPath('straighten a path', ui.pick.item.pts.filter((_, n) => n !== i), ui.pick.item.width); }
  const { item } = ui.pick, i = ui.bend, pts = item.pts.filter((_, n) => n !== i);
  ui.bend = null;
  change(ui.pick.kind === 'fences' ? 'straighten a fence' : `straighten ${item.name}`, () => { item.pts = pts; });
}

// ------------------------------------------------------------ tree brush
// The brush paints a 12 m grid: 1 cleared, 2 planted.
let stroke = null;
export function strokeStart() { stroke = take(ui.kind === 'plant' ? 'plant trees' : 'clear trees'); }
export function strokeAt(p) {
  if (!stroke) return;
  const r = ui.brush, paint = ui.kind === 'plant' ? 2 : 1;
  for (let z = p.z - r; z <= p.z + r; z += TREE_CELL / 2) for (let x = p.x - r; x <= p.x + r; x += TREE_CELL / 2) {
    const k = treeSpot(x, z);
    if (k >= 0 && Math.hypot(x - p.x, z - p.z) <= r) state.trees[k] = paint;
  }
  plantForest(state.trees, [p.x - r - 12, p.z - r - 12, p.x + r + 12, p.z + r + 12]);
  view.shadowAge = 99;
}
export function strokeEnd(keep = true) {
  if (!stroke) return;
  if (keep) { past.undo.push(stroke); past.redo = []; drawHist(); } else { state.trees = stroke.trees; plantForest(state.trees); }
  stroke = null;
}
