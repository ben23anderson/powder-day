'use strict';
// Snow conditions. Every trail has a surface that changes with the weather, the sun, grooming and traffic:
// powder after snowfall, corduroy where the snowcats went last night, packed once it's skied in,
// moguls on busy ungroomed runs, ice after a thaw freezes, and soft corn or slush on sunny slopes on warm afternoons.
// Each condition changes how fast skiers go, how much each level likes it, how often they fall and how a run feels.

// speed, mood and pref are by skier level (beginner, intermediate, expert)
const SNOW = {
  powder: { name: 'Powder', color: '#62B8EC', speed: [0.8, 0.88, 1.0], mood: [-0.03, 0.02, 0.07], pref: [0.5, 1, 1.7], risk: 1.1, note: 'Fresh snow. Experts love it; beginners flounder. Traffic tracks it out.' },
  cord: { name: 'Corduroy', color: '#2E9E5B', speed: [1.05, 1.05, 1.05], mood: [0.04, 0.04, 0.02], pref: [1.25, 1.2, 1], risk: 0.85, note: 'Freshly groomed. Everyone’s favorite first run. Traffic wears it down to packed.' },
  packed: { name: 'Packed', color: '#9DB4CB', speed: [1, 1, 1], mood: [0, 0, 0], pref: [1, 1, 1], risk: 1, note: 'Skied-in and firm.' },
  moguls: { name: 'Moguls', color: '#7A5AC8', speed: [0.6, 0.75, 0.9], mood: [-0.1, -0.04, 0.03], pref: [0.15, 0.6, 1.25], risk: 1.6, note: 'Traffic on ungroomed snow builds bumps. Experts like them; others don’t. Grooming flattens them.' },
  ice: { name: 'Ice', color: '#D93A2B', speed: [1.05, 1.08, 1.1], mood: [-0.1, -0.07, -0.04], pref: [0.5, 0.6, 0.7], risk: 2, note: 'Soft snow froze overnight. Slick and scary. Grooming breaks it up; a warm afternoon softens it.' },
  corn: { name: 'Spring corn', color: '#E3A21A', speed: [0.95, 0.95, 0.95], mood: [0.03, 0.05, 0.05], pref: [1.15, 1.3, 1.3], risk: 0.9, note: 'The sun softened it into smooth, carvable corn.' },
  slush: { name: 'Slush', color: '#9C6B3C', speed: [0.7, 0.72, 0.75], mood: [-0.04, -0.05, -0.04], pref: [0.7, 0.7, 0.7], risk: 1.25, note: 'A warm afternoon turned it heavy and wet. It freezes to ice tonight.' }
};
const SNOW_ORDER = ['powder', 'cord', 'packed', 'moguls', 'ice', 'corn', 'slush'];
const MOGUL_AT = 0.6;                  // bumps needed before a run turns to moguls
let snowAcc = 0;

function snowOf(t) { return SNOW[t.snow] || SNOW.packed; }
function groomedTonight(t) { return t.surface === 'g' && !t.rough; }
// Called from geomTrail: how sunny the run is (south-facing runs soften first) and a starting condition.
function snowGeom(t) {
  const S = t.S; let s = 0, n = 0;
  for (let i = 0; i + 2 < S.n; i += 2) { const dx = S.xs[i + 2] - S.xs[i], dy = S.ys[i + 2] - S.ys[i], d = Math.hypot(dx, dy) || 1; s += dy / d; n++; }
  t.sun = n ? clamp(0.5 + 0.5 * s / n, 0, 1) : 0.5;   // downhill toward the bottom of the map faces the sun
  if (!SNOW[t.snow]) t.snow = t.surface === 'g' ? 'cord' : (G.meta && wxMeta().powder > 0.3 ? 'powder' : 'packed');
  if (!isFinite(t.fresh)) t.fresh = t.snow === 'powder' ? 0.6 : 0;
  t.bumps = +t.bumps || 0; t.wear = +t.wear || 0; t.soft = +t.soft || 0;
}

// Each morning: grooming, overnight snow and last night's freeze.
function snowMorning(prevHi) {
  const over = today().overnight || 0, thawed = prevHi >= 34;
  for (const t of G.trails) {
    const was = t.snow;
    t.soft = 0; t.wear = 0;
    if (groomedTonight(t)) { t.snow = 'cord'; t.bumps = 0; t.fresh = 0; continue; }
    if (over) { t.fresh = clamp((t.fresh || 0) * 0.5 + over * 1.1, 0, 1); t.snow = 'powder'; t.bumps *= 0.6; continue; }
    if (thawed && (was === 'corn' || was === 'slush' || (was !== 'ice' && t.sun > 0.55))) { t.snow = 'ice'; continue; }
    if (was === 'powder') { t.fresh *= 0.7; if (t.fresh >= 0.15) continue; }
    if (was === 'ice') continue;
    t.snow = !t.cat && t.level >= 1 && t.bumps >= MOGUL_AT ? 'moguls' : 'packed';
  }
}

// Through the day: snow falling, the sun softening slopes, and the evening freeze.
function stepSnow(dt) {
  snowAcc += dt; if (snowAcc < 30) return;
  const step = snowAcc; snowAcc = 0;
  const T = tempNow(), fall = today().fall || 0, late = G.clock > 16 * 3600;
  for (const t of G.trails) {
    if (fall) {
      t.fresh = Math.min(1, (t.fresh || 0) + fall * step / 3600 * 1.5);
      if (t.fresh >= 0.35 && t.snow !== 'powder') { t.snow = 'powder'; t.bumps *= 0.8; }
    }
    if (T >= 33 && G.clock > 10.5 * 3600 && !late) t.soft += (T - 31) / 10 * (0.25 + t.sun) * step / 3600;
    if (t.soft >= 2 && (t.snow === 'corn' || t.snow === 'powder' || t.snow === 'packed' || t.snow === 'cord')) t.snow = 'slush';
    else if (t.soft >= 1 && t.snow === 'powder') t.snow = 'slush';
    else if (t.soft >= 0.6 && (t.snow === 'ice' || t.snow === 'packed' || t.snow === 'cord')) t.snow = 'corn';
    if (late && T < 31 && (t.snow === 'corn' || t.snow === 'slush')) t.snow = 'ice';   // the sun goes down and it sets up hard
  }
}

// A skier finished a run: powder tracks out, corduroy wears, ungroomed runs get bumpier.
function snowRun(t) {
  const k = 1 / t.lanes;
  if (t.snow === 'powder') { t.fresh -= 0.02 * k; if (t.fresh < 0.15) t.snow = !t.cat && t.level >= 1 && t.bumps >= MOGUL_AT ? 'moguls' : 'packed'; }
  else if (t.snow === 'cord') { t.wear += 0.012 * k; if (t.wear >= 1) t.snow = 'packed'; }
  if (!t.cat && t.level >= 1 && !groomedTonight(t)) {
    t.bumps = Math.min(1.2, t.bumps + 0.002 * k * (t.level >= 2 ? 1.4 : 1));
    if (t.snow === 'packed' && t.bumps >= MOGUL_AT) t.snow = 'moguls';
  }
}

// What a skier of level lv thinks of this run's snow, for choosing where to go.
function snowPref(t, s) { return snowOf(t).pref[s.lv] * (s.kind === 'powder' && t.snow === 'powder' ? 2 : 1); }
function snowScare(t, s) { return t.snow === 'ice' ? 2 : t.snow === 'moguls' && s.lv < 2 ? 1.5 : 1; }

// Mood and a thought at the end of a run.
function snowMood(s, t) {
  const sn = snowOf(t), lv = s.lv;
  let d = sn.mood[lv], k = null;
  if (t.snow === 'ice') k = Math.random() < 0.6 ? (t.rough ? 'rough' : 'ice') : null;
  else if (t.snow === 'moguls' && lv < 2) k = Math.random() < 0.35 ? (t.rough ? 'rough' : 'moguls') : null;
  else if (t.snow === 'slush') k = Math.random() < 0.5 ? 'slush' : null;
  else if (t.snow === 'corn' && Math.random() < 0.3) k = 'corn';
  else if (t.snow === 'cord' && Math.random() < 0.15) k = 'cord';
  else if (t.snow === 'powder' && (s.kind === 'powder' || lv === 2) && Math.random() < 0.5) { k = 'powder'; d += 0.03; }
  return { d, k };
}

function snowCounts() {
  const n = {};
  for (const t of G.trails) if (t.open && !t.cat) n[t.snow] = (n[t.snow] || 0) + 1;
  return n;
}
function snowLine() {
  const n = snowCounts(), parts = SNOW_ORDER.filter((k) => n[k]).map((k) => n[k] + ' ' + SNOW[k].name.toLowerCase());
  return parts.length ? parts.join(' · ') : '';
}
// The pattern drawn down the middle of a trail for its snow.
const SNOW_DRAW = {
  powder: { c: 'rgba(255,255,255,.9)', w: 0.5, dash: [1, 5] },
  cord: { c: 'rgba(255,255,255,.4)', w: 0.62, dash: [2, 3] },
  moguls: { c: 'rgba(255,255,255,.85)', w: 0.45, dash: [3, 6] },
  ice: { c: 'rgba(185,228,255,.6)', w: 0.72, dash: null },
  corn: { c: 'rgba(255,232,170,.55)', w: 0.6, dash: null },
  slush: { c: 'rgba(170,128,86,.5)', w: 0.5, dash: [6, 4] }
};
function drawSnowTexture(c, t, px) {
  const d = SNOW_DRAW[t.snow];
  if (!d) return;
  c.strokeStyle = d.c; c.lineWidth = Math.max(t.w * d.w, 1 * px);
  if (d.dash) c.setLineDash(d.dash);
  c.stroke(t.path);
  if (d.dash) c.setLineDash([]);
}
function snowInspectHTML(t) {
  const sn = snowOf(t), ungroomed = !groomedTonight(t);
  let h = '<div class="tip"><div class="row"><b><i class="sw" style="background:' + sn.color + '"></i>Snow: ' + sn.name + '</b><span class="sub">' + (t.sun > 0.62 ? 'faces the sun' : t.sun < 0.38 ? 'shady' : 'part sun') + '</span></div><div class="sub">' + sn.note + '</div>';
  if (!t.cat && t.level >= 1 && ungroomed) h += '<div class="sub">Bumps: <b>' + Math.round(Math.min(1, t.bumps / MOGUL_AT) * 100) + '%</b> of the way to moguls' + (t.surface === 'g' ? '' : ' (busy ungroomed runs get bumpy)') + '.</div>';
  if (t.rough) h += '<div class="sub"><b style="color:#B02A1D">It missed grooming last night.</b></div>';
  else if (ungroomed && (t.snow === 'moguls' || t.snow === 'ice')) h += '<div class="sub">Groom it and the snowcats will ' + (t.snow === 'ice' ? 'break up the ice' : 'flatten the moguls') + ' tonight.</div>';
  return h + '</div>';
}
