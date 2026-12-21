'use strict';
// Saving: autosave to this browser, named slots, and resort files for export / import.

const KEY = 'powderday.v1';
let saveWarned = false;

function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
function lsSet(k, v) { try { window.localStorage.setItem(k, v); return true; } catch (e) { return false; } }
function lsDel(k) { try { window.localStorage.removeItem(k); } catch (e) { /* storage unavailable */ } }
function readIndex() { try { const a = JSON.parse(lsGet(KEY + '.index')); return Array.isArray(a) ? a : []; } catch (e) { return []; } }

// Forest grid as run-length pairs in base64 (it is mostly long runs of the same value).
function packForest(u8) {
  const out = [];
  for (let i = 0; i < u8.length;) {
    const v = u8[i]; let n = 1;
    while (i + n < u8.length && u8[i + n] === v && n < 255) n++;
    out.push(n, v); i += n;
  }
  let s = '';
  for (let i = 0; i < out.length; i += 8000) s += String.fromCharCode.apply(null, out.slice(i, i + 8000));
  return btoa(s);
}
function unpackForest(str, len) {
  const s = atob(str), u8 = new Uint8Array(len);
  let p = 0;
  for (let i = 0; i + 1 < s.length && p < len; i += 2) { const n = s.charCodeAt(i), v = Math.min(3, s.charCodeAt(i + 1)); for (let k = 0; k < n && p < len; k++) u8[p++] = v; }
  return u8;
}

function serialize() {
  return {
    powder_day_save: 1,
    // lodge ids are rebuilt on load, so a festival remembers its lodge by position
    meta: G.meta.event && G.meta.event.lodge !== null ? Object.assign({}, G.meta, { event: Object.assign({}, G.meta.event, { lodge_ix: G.lodges.findIndex((L) => L.id === G.meta.event.lodge) }) }) : G.meta,
    next_id: G.nextId,
    clock: Math.round(G.clock),
    stat: G.stat,
    forest: packForest(G.world.forest),
    paved: G.pavedN ? packU8(G.paved) : '',
    wear: packU8(wearBytes()),
    nodes: G.nodes.map((n) => ({ id: n.id, x: +n.x.toFixed(1), y: +n.y.toFixed(1) })),
    patrols: G.patrols.map((p) => ({ id: p.id, x: +p.x.toFixed(1), y: +p.y.toFixed(1), level: p.level })),
    buildings: G.buildings.map((b) => ({ id: b.id, type: b.type, x: +b.x.toFixed(1), y: +b.y.toFixed(1), shuttle: !!b.shuttle })),
    trails: G.trails.map((t) => ({ id: t.id, name: t.name, pts: t.pts.map((p) => [+p[0].toFixed(1), +p[1].toFixed(1)]), level: t.level, auto: t.auto, cat: !!t.cat, width: t.width, surface: t.surface, park: t.park | 0, pk: !!t.pk, feats: (t.feats || []).map((f) => [f.k, Math.round(f.d)]), lit: !!t.lit, rough: !!t.rough, avy: t.avy ? 1 : 0, avy_p: +(t.avyP || 0).toFixed(3), snow: t.snow, bumps: +(t.bumps || 0).toFixed(3), fresh: +(t.fresh || 0).toFixed(3), a: t.a.id, b: t.b.id, mids: t.mids.map((m) => [m.d, m.node.id]) })),
    lifts: G.lifts.map((l) => ({ id: l.id, name: l.name, type: l.type, fast: l.fast, off: !!l.off, unpaid: !!l.unpaid, singles: !!l.singles, built: l.built | 0, backup: !!l.backup, a: l.a.id, b: l.b.id, m: l.m ? l.m.id : null })),
    lodges: G.lodges.map((L) => L.node.id)
  };
}

// Build the live game from a save (or a brand-new one that only has meta).
function loadGame(d) {
  if (!d || !d.meta || !SHAPES[d.meta.shape]) throw new Error('Not a Powder Day resort file');
  const m = d.meta;
  G.meta = { id: String(m.id || Date.now()), name: String(m.name || 'Resort').slice(0, 28), shape: m.shape, seed: m.seed | 0, day: Math.max(1, m.day | 0), best_day: m.best_day | 0, sandbox: !!m.sandbox, jackets: !!m.jackets, unlocked: Object.assign({}, m.unlocked), done: Object.assign({}, m.done), history: Array.isArray(m.history) ? m.history.slice(-7).map(Number) : [], earned: isFinite(+m.earned) && m.earned !== null && m.earned !== '' ? +m.earned : null,
    wx: m.wx && WX[m.wx.today] ? { today: m.wx.today, tomorrow: WX[m.wx.tomorrow] ? m.wx.tomorrow : 'cloudy', powder: clamp(+m.wx.powder || 0, 0, 1), hi: isFinite(+m.wx.hi) && m.wx.hi !== null ? clamp(+m.wx.hi, -20, 70) : NaN, hiT: isFinite(+m.wx.hiT) && m.wx.hiT !== null ? clamp(+m.wx.hiT, -20, 70) : NaN } : null,
    gen: m.gen && typeof m.gen === 'object' ? { trees: clamp(+m.gen.trees || 0, 0, 1), extreme: clamp(+m.gen.extreme || 0, 0, 1), v: m.gen.v === 2 ? 2 : 1 } : null,
    permits: m.permits == null ? null : m.permits | 0, land: m.land == null || !isFinite(+m.land) ? null : clamp(m.land | 0, 0, LAND.length - 1), land_c: m.land_c && isFinite(+m.land_c.x) && isFinite(+m.land_c.y) ? { x: +m.land_c.x, y: +m.land_c.y } : null, best_stars: +m.best_stars || 0, granted: Object.assign({}, m.granted), wish_day: Array.isArray(m.wish_day) ? m.wish_day.slice(0, 2) : [0, 0], req_recent: Object.assign({}, m.req_recent), req_done: m.req_done | 0, last_day: m.last_day && typeof m.last_day === 'object' ? m.last_day : null,
    rep: m.rep == null || !isFinite(+m.rep) ? null : clamp(+m.rep, 0, 100), rep_last: m.rep_last && typeof m.rep_last === 'object' && Array.isArray(m.rep_last.parts) ? { before: +m.rep_last.before || 0, after: +m.rep_last.after || 0, delta: +m.rep_last.delta || 0, parts: m.rep_last.parts.slice(0, 12).map((p) => ({ label: String(p.label).slice(0, 40), v: +p.v || 0 })) } : null,
    pass: m.pass && +m.pass.n > 0 ? { n: Math.min(100000, m.pass.n | 0), until: m.pass.until | 0, sold: m.pass.sold | 0 } : null,
    report: cleanReport(m.report),
    star_hist: Array.isArray(m.star_hist) ? m.star_hist.slice(-5).map((v) => clamp(+v || 0.5, 0.5, 5)) : (m.best_stars ? Array(5).fill(clamp(+m.best_stars, 0.5, 5)) : []),   // older resorts keep their rating to start
    tier: cleanNums(m.tier, 3), streak: cleanNums(m.streak, 99), grads_total: m.grads_total | 0, park_v: m.park_v | 0,
    scn: cleanScn(m.scn),
    requests: Array.isArray(m.requests) ? m.requests.filter((r) => r && REQUESTS.some((q) => q.k === r.k)).slice(0, REQ_MAX).map((r) => ({ k: r.k, until: r.until | 0, n: +r.n || 0 })) : [],
    event: m.event && EVENT[m.event.kind] ? { kind: m.event.kind, day: m.event.day | 0, trail: typeof m.event.trail === 'number' ? m.event.trail : null, lodge: typeof m.event.lodge === 'number' ? m.event.lodge : null, cost: m.event.cost | 0, cup: !!m.event.cup } : null };
  G.world = genWorld(m.shape, G.meta.seed, G.meta.gen);
  if (typeof d.forest === 'string') G.world.forest = unpackForest(d.forest, G.world.fw * G.world.fh);
  G.nodes = []; G.trails = []; G.lifts = []; G.lodges = []; G.skiers = []; G.patrols = []; G.incidents = []; G.buildings = [];
  G.nextId = 1; G.ema.wait = 0; G.ema.heat = 0;
  const W = G.world.W, H = G.world.H, byId = new Map();
  for (const n of (d.nodes || []).slice(0, 4000)) { const nn = addNode(clamp(+n.x || 0, 0, W), clamp(+n.y || 0, 0, H)); nn.id = n.id; byId.set(n.id, nn); }
  for (const t of (d.trails || []).slice(0, 600)) {
    const a = byId.get(t.a), b = byId.get(t.b);
    if (!a || !b || !Array.isArray(t.pts) || t.pts.length < 2 || !WIDTHS[t.width] || !SURF[t.surface]) continue;
    const tt = { id: t.id, name: String(t.name || 'Trail').slice(0, 28), pts: t.pts.slice(0, 200).map((p) => [clamp(+p[0] || 0, 0, W), clamp(+p[1] || 0, 0, H)]), level: clamp(t.level | 0, 0, 3), auto: !!t.auto, cat: !!t.cat, width: t.width, surface: t.surface, park: clamp(t.park | 0, 0, 3), pk: !!t.pk, feats: Array.isArray(t.feats) ? t.feats.slice(0, 40).filter((f) => Array.isArray(f) && FEAT[f[0]]).map((f) => ({ k: f[0], d: +f[1] || 0 })) : null, lit: !!t.lit, rough: !!t.rough, avy: t.avy ? 1 : 0, avyP: clamp(+t.avy_p || 0, 0, 1), snow: SNOW[t.snow] ? t.snow : null, bumps: clamp(+t.bumps || 0, 0, 1.2), fresh: clamp(+t.fresh || 0, 0, 1), a, b, mids: [], laps: 0, gone: false };
    for (const mm of t.mids || []) { const n = byId.get(mm[1]); if (n) tt.mids.push({ d: +mm[0] || 0, node: n }); }
    const legacy = !tt.feats && tt.park;            // a park from before features: give it a matching set
    geomTrail(tt);
    if (legacy) legacyFeats(tt, legacy);
    G.trails.push(tt);
  }
  for (const l of (d.lifts || []).slice(0, 300)) {
    const a = byId.get(l.a), b = byId.get(l.b);
    if (!a || !b || a === b || !LIFT_TYPES[l.type]) continue;
    const ll = { id: l.id, name: String(l.name || 'Lift').slice(0, 28), type: l.type, fast: !!l.fast, off: !!l.off, unpaid: !!l.unpaid, singles: !!l.singles, built: l.built ? clamp(l.built | 0, 1, G.meta.day) : Math.max(1, G.meta.day - 3), backup: !!l.backup, a, b, m: l.type === 'gondola' && l.m != null ? byId.get(l.m) || null : null, queue: [], acc: 0, rides: 0, gone: false };
    geomLift(ll); G.lifts.push(ll);
  }
  for (const b of (d.buildings || []).slice(0, 300)) if (BLD[b.type]) { const nb = addBuilding(b.type, clamp(+b.x || 0, 0, W), clamp(+b.y || 0, 0, H), b.id); nb.shuttle = !!b.shuttle && b.type === 'parking'; }
  for (const p of (d.patrols || []).slice(0, 200)) addPatrol(clamp(+p.x || 0, 0, W), clamp(+p.y || 0, 0, H), clamp(p.level | 0, 1, 3), p.id);
  if (G.meta.earned == null) G.meta.earned = START_POINTS + pointsSpent();   // resorts saved before points existed start out even
  else if (!m.econ) G.meta.earned += G.trails.reduce((s, t) => s + trailCost(t), 0);   // trails were free before: keep older resorts even
  if (G.meta.permits == null) G.meta.permits = START_PERMITS + permitsUsed();   // older resorts keep their lifts and get two fresh permits
  migrateLand(G.meta);
  G.meta.econ = 3;
  for (const t of G.trails) t.rough = !!t.rough;
  for (const id of d.lodges || []) { const n = byId.get(id); if (n) G.lodges.push({ id: G.nextId++, node: n }); }
  if (!G.lodges.length) G.lodges.push({ id: 0, node: addNode(G.world.base.x, G.world.base.y) });
  if (G.meta.event && G.meta.event.kind === 'festival') { const L = G.lodges[m.event.lodge_ix | 0] || G.lodges[0]; G.meta.event.lodge = L.id; }
  G.nextId = Math.max(d.next_id | 0, ...G.nodes.map((n) => n.id + 1), ...G.trails.map((t) => t.id + 1), ...G.lifts.map((l) => l.id + 1), ...G.patrols.map((p) => p.id + 1), ...G.buildings.map((b) => b.id + 1), 1) + 1;
  G.clock = clamp(+d.clock || OPEN, OPEN, CLOSE - 1);
  newDayStats();
  if (d.stat && d.stat.visitors) G.stat.visitors = d.stat.visitors | 0;
  initPaths(typeof d.paved === 'string' && d.paved ? unpackU8(d.paved, Math.ceil(W / PCELL) * Math.ceil(H / PCELL)) : null, typeof d.wear === 'string' && d.wear ? unpackU8(d.wear, Math.ceil(W / PCELL) * Math.ceil(H / PCELL)) : null);
  bakeWorld();
  pruneNodes();
  wxMeta(); wxState.night = G.clock >= DUSK; wxState.hold = false; wxState.next = G.clock + 3600;
  markRace();
  applyClosures();
  migrateParking();
  refillRequests();
  computeStars();
  G.dirty = false;
}
function cleanNums(o, max) { const r = {}; if (o && typeof o === 'object') for (const k in o) if (/^[a-z0-9]{1,12}$/.test(k)) r[k] = clamp(o[k] | 0, 0, max); return r; }
function cleanScn(s) {
  if (!s || typeof s !== 'object' || !SCN[s.k]) return null;
  const num = (v) => isFinite(+v) && v !== null ? +v : 0;
  const res = s.result && typeof s.result === 'object' ? { score: num(s.result.score), grade: /^[A-F]?$/.test(s.result.grade || '') ? s.result.grade || '' : '', lines: Array.isArray(s.result.lines) ? s.result.lines.slice(0, 6).map((l) => [String(l[0]).slice(0, 60), num(l[1])]) : [] } : null;
  return { k: s.k, end: clamp(s.end | 0, 1, 99), over: !!s.over, result: res, grads: s.grads | 0, beg: Array.isArray(s.beg) ? s.beg.slice(-99).map(num) : [], earned: num(s.earned),
    course: typeof s.course === 'number' ? s.course : null, date: typeof s.date === 'string' ? s.date.slice(0, 10) : '', best: num(s.best),
    d_stars: s.d_stars | 0, d_crowd: s.d_crowd | 0, done: !!s.done, r_crowd: s.r_crowd | 0, r_turned: s.r_turned | 0, r_wait: s.r_wait | 0, r_ready: s.r_ready | 0 };
}
// Resorts from before parking existed get free lots for their usual crowd, so nobody is suddenly turned away.
function migrateParking() {
  const m = G.meta;
  if (m.park_v) return;
  m.park_v = 1;
  const need = Math.max(0, Math.round((m.best_day || 0) * 0.6) - parkingCap());
  const n = Math.min(12, Math.ceil(need / BLD.parking.seats));
  if (!n || !G.lodges.length) return;
  const L = G.lodges[0].node, w = G.world;
  for (let k = 0; k < n; k++) {
    const a = Math.PI * 0.5 + (k % 6 - 2.5) * 0.42, r = 140 + Math.floor(k / 6) * 80;
    addBuilding('parking', clamp(L.x + Math.cos(a) * r, 60, w.W - 60), clamp(L.y + Math.sin(a) * r * 0.7, 60, w.H - 60));
    m.earned += BLD.parking.cost;
  }
  rebuildGraph();
}

function newResortData(shape, name, gen, mode) {
  const d = { powder_day_save: 1, meta: { id: Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36), name: name || RESORT_NAMES[Math.random() * RESORT_NAMES.length | 0], shape, seed: Math.floor(Math.random() * 2e9), day: 1, best_day: 0, sandbox: false, unlocked: {}, done: {}, earned: START_POINTS, econ: 3, permits: START_PERMITS, land: 0, park_v: 1, gen: gen ? { trees: clamp(+gen.trees, 0, 1), extreme: clamp(+gen.extreme, 0, 1), v: 2 } : null } };
  if (mode && SCN[mode]) scnSetup(d.meta, mode);
  return d;
}

function makeThumb() {
  try {
    const c = mk(320, 190);
    drawOverview(c.getContext('2d'), 320, 190, false);
    return c.toDataURL('image/jpeg', 0.72);
  } catch (e) { return ''; }
}

function saveNow() {
  if (!G.meta) return;
  const id = G.meta.id, ok = lsSet(KEY + '.slot.' + id, JSON.stringify(serialize()));
  if (ok) {
    const idx = readIndex().filter((e) => e.id !== id);
    const sc = scnActive();
    idx.unshift({ id, name: G.meta.name, shape: G.meta.shape, lifts: G.lifts.length, trails: G.trails.length, peaks: G.world.peaks.length, best_day: G.meta.best_day, done: Object.keys(G.meta.done).length, gold: goldCount(), sandbox: G.meta.sandbox, scn: sc ? SCN[sc.k].name + (sc.over ? ' · finished' + (sc.result && sc.result.grade ? ', grade ' + sc.result.grade : '') : ' · day ' + Math.min(G.meta.day, sc.end) + ' of ' + sc.end) : '', saved: Date.now(), thumb: makeThumb() });
    lsSet(KEY + '.index', JSON.stringify(idx));
    lsSet(KEY + '.last', id);
    G.dirty = false;
  } else if (!saveWarned) {
    saveWarned = true;
    toast('This browser is not keeping saves right now. Use Export in the Resorts menu to keep a copy of your mountain.', 'warn', 8000);
  }
}
function readSlot(id) { try { return JSON.parse(lsGet(KEY + '.slot.' + id)); } catch (e) { return null; } }
function deleteSlot(id) { lsDel(KEY + '.slot.' + id); lsSet(KEY + '.index', JSON.stringify(readIndex().filter((e) => e.id !== id))); }
function duplicateSlot(id) {
  const d = readSlot(id); if (!d) return;
  const e = readIndex().find((x) => x.id === id);
  d.meta.id = Date.now().toString(36) + 'c'; d.meta.name = (d.meta.name + ' copy').slice(0, 28);
  if (lsSet(KEY + '.slot.' + d.meta.id, JSON.stringify(d)) && e) {
    const idx = readIndex(); idx.push(Object.assign({}, e, { id: d.meta.id, name: d.meta.name, saved: Date.now() }));
    lsSet(KEY + '.index', JSON.stringify(idx));
  }
}

// Export: a real file where the app allows it, otherwise the resort code on the clipboard.
async function exportSlot(id) {
  if (G.meta && G.meta.id === id) saveNow();
  const d = (G.meta && G.meta.id === id) ? serialize() : readSlot(id);
  if (!d) { toastMenu('That resort could not be read.'); return; }
  const text = JSON.stringify(d), file = (d.meta.name || 'resort').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.powderday.json';
  let dl = null;
  try { dl = window.claude && window.claude.use ? await Promise.race([window.claude.use('downloads'), new Promise((r) => setTimeout(() => r(null), 4000))]) : null; } catch (e) { dl = null; }
  if (dl) {
    try { await dl.save({ filename: file, data: text }); toastMenu('Saved ' + file + '.'); return; }
    catch (e) { if (e && e.code === 'declined') return; }
  }
  if (!window.claude) {                       // running on its own (from the zip): an ordinary browser download
    try {
      const url = URL.createObjectURL(new Blob([text], { type: 'application/json' })), a = document.createElement('a');
      a.href = url; a.download = file; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      toastMenu('Saved ' + file + '.'); return;
    } catch (e) { /* fall through to the clipboard */ }
  }
  try { await navigator.clipboard.writeText(text); toastMenu('File download is not available here, so the resort code was copied instead. Paste it into the box under New resort to import it.'); }
  catch (e) { toastMenu('Export is not available in this view.'); }
}
function importText(text) {
  let d;
  try { d = JSON.parse(text); } catch (e) { toastMenu('That is not a Powder Day resort file.'); return false; }
  if (!d || !d.powder_day_save || !d.meta || !SHAPES[d.meta.shape]) { toastMenu('That is not a Powder Day resort file.'); return false; }
  d.meta.id = Date.now().toString(36) + 'i';
  try { loadGame(d); } catch (e) { toastMenu('That resort file could not be loaded.'); return false; }
  saveNow();
  return true;
}
