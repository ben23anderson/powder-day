// The panels: top bar, resort pages, the tray for building, selecting and views, and the evening report.
import { state, openTrails, leadsOn, NEXT_PRICE } from './resort.js';
import { land, PEAKS } from './terrain.js';
import { crowd, onHill, averageMood, lineWait, FIG } from './skiers.js';
import { fairPrice, ridePrice, fairTram, tramPrice, roomFor, demand, goals, loanLimit, parkingCap, rooms, COSTS, DAY_SPEED, reasons, crewPay, PER_GUEST } from './economy.js';
import { STYLES } from './buildings.js';
import { broken, shapeOf, reached, overhaulPrice, replacePrice, wornOut, wellKept, things, nameOf } from './upkeep.js';
import { fenceLength, fencePrice } from './fences.js';
import { GROUPS, FENCES, spec, specOf, LIFTS, BUILDINGS, LEVELS, STAGES, MID } from './data.js';
import { LENSES, condition, conditionName } from './lenses.js';
import { planMeals, broughtBy } from './meals.js';
import { RUNS, runOf } from './runs.js';
import { liftPrice } from './resort.js';
import { AREAS, LANES, areaAt } from './areas.js';
import { acres, lightPrice, trailPrice, meeting } from './edit.js';
import { CAT, catCount, catWork, catFor, dayPrice, dayMinutes, groomPlan, groomedShare, nightOn, patrol, patrolShare, patrolled, parkCover } from './ops.js';
import { nextLine, eventsPage, starsHtml, seasonHtml, eventResult, tomorrowHtml } from './season-ui.js';
import { stars, held, SEASON, EVENTS, planned, standsFor, showRun, gear, onFilm } from './events.js';
import { FEATS, sizeText, featPrice, featText, featUpkeep, sideView, signOf } from './park.js';

export const $ = (id) => document.getElementById(id);
export const ui = { tab: 'mountain', speed: 1, labels: 'all', lens: null, pick: null };

export const money = (v) => (v < 0 ? '−' : '') + '$' + (Math.abs(v) >= 1e6 ? (Math.abs(v) / 1e6).toFixed(2) + 'M' : Math.round(Math.abs(v)).toLocaleString('en-US'));
const feet = (m) => Math.round(m * 3.281).toLocaleString('en-US') + ' ft';
const miles = (m) => (m / 1609).toFixed(1);
const SKY = { clear: 'Clear', cloud: 'Cloudy', snow: 'Snowing' };
const NAMES = { tickets: 'Lift rides', tram: 'Tram tickets', food: 'Food and drink', lessons: 'Lessons', rentals: 'Rentals and shop', fun: 'Attractions', apres: 'Après', rooms: 'Rooms', evening: 'Village evenings', lifts: 'Running lifts', staff: 'Staff', grooming: 'Grooming', snow: 'Snowmaking', upkeep: 'Buildings', lights: 'Night lighting', claims: 'Injury claims', events: 'Event sponsors', interest: 'Loan interest' };

export function clockText(h) { const m = Math.floor((h % 1) * 60); return `${((Math.floor(h) + 11) % 12) + 1}:${String(m - m % 5).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; }

/** @private What today has made so far, before the evening bills. */
const earned = () => Object.keys(NAMES).reduce((s, k) => s + (COSTS.includes(k) ? -state.today[k] : state.today[k]), 0);
export function drawTop() {
  $('resortName').textContent = state.name;
  $('stageName').textContent = STAGES[state.stage].name;
  $('hour').textContent = clockText(state.hour);
  $('next').innerHTML = nextLine();
  $('date').textContent = `${state.date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}, ${SKY[state.weather].toLowerCase()}`;
  const mood = Math.round(averageMood());
  $('figures').innerHTML = [['Cash', state.free ? 'Unlimited' : money(state.cash)], ['Today', (earned() >= 0 ? '+' : '') + money(earned()), 1], ['On the hill', onHill().toLocaleString('en-US')], ['Guest mood', mood + '%'], ['Rating', `${stars()} ★`, 1], ['Groomed', Math.round(groomedShare() * 100) + '%', 1], ['Patrolled', Math.round(patrolShare() * 100) + '%', 1]]
    .map(([k, v, extra]) => `<div${extra ? ' class="extra"' : ''}><dt>${k}</dt><dd>${v}</dd></div>`).join('');
}

export function drawSpeed() {
  $('speed').innerHTML = [[0, 'Ⅱ', 'Pause'], [1, '1×', 'Normal'], [3, '3×', 'Fast'], [8, '8×', 'Fastest'], ['skip', '⏭', 'Skip to evening']].map(([v, t, n]) => `<button data-do="speed" data-v="${v}" aria-label="${n}" class="${(ui.skip ? 'skip' : ui.speed) === v ? 'on' : ''}">${t}</button>`).join('');
}

export const lineText = (l) => { const w = lineWait(l) * DAY_SPEED * 60; return !l.open ? 'closed' : held(l) ? 'stopped for now' : w < 1 ? 'no line' : `${Math.round(w)} min line`; };

/** @private Runs skied down to ice, and a snowcat for each. */
function wornHtml() {
  const runs = openTrails().filter((t) => (condition(t) === 3 && t.style !== 'glade') || catFor(t));
  if (!runs.length || state.night) return '';
  return `<h3>Needs a snowcat</h3><p>A snowcat can fix a run while guests ski, but it takes up half the width. Close the run first and it works faster.</p>${runs.map((t) => { const c = catFor(t); return `<div class="row plain"><button class="go" data-do="look" data-k="trails" data-v="${state.trails.indexOf(t)}">${t.name}<small>${c ? catText(c) : `About ${dayMinutes(t)} minutes, ${money(dayPrice(t))}`}</small></button>${c ? '' : `<button class="pill on" data-do="groomNow" data-v="${state.trails.indexOf(t)}">${t.style ? 'Trim' : 'Groom'} now</button>`}</div>`; }).join('')}`;
}
/** @private */
const catText = (c) => (c.step === 'out' ? 'Snowcat on its way' : `Grooming, ${Math.round(c.u * 100)}% done`);

/** @private Grooming, patrol and night skiing at a glance, each with what to do next. */
function crewsHtml() {
  const plan = groomPlan(), cats = catCount(), share = groomedShare(), safe = patrolShare(), lit = openTrails().filter((t) => t.lit).length;
  const bar = (v) => `<div class="bar"><i style="width:${Math.round(v * 100)}%"></i></div>`;
  const wait = patrol.waits.length ? `, reached in about ${Math.max(1, Math.round(patrol.waits.reduce((a, b) => a + b, 0) / patrol.waits.length * DAY_SPEED * 60))} min` : '';
  const risky = openTrails().filter((t) => { const c = parkCover(t); return c.have < c.need; });
  return `<div class="goal"><div><span>Groomed runs</span><span>${Math.round(share * 100)}%</span></div>${bar(share)}
    <p>${cats ? `Tonight ${cats} snowcat${cats > 1 ? 's' : ''} will groom ${miles(plan.done)} of ${miles(plan.wanted)} mi.` : 'You have no snowcats. Build a snowcat shed, then buy one.'}${cats && plan.missed.size ? ` ${plan.missed.size} run${plan.missed.size > 1 ? 's' : ''} will be missed.` : ''}</p></div>
    <div class="goal"><div><span>Within reach of patrol</span><span>${Math.round(safe * 100)}%</span></div>${bar(safe)}
    <p>${patrol.hurt ? `${patrol.hurt} hurt today${wait}.${patrol.left ? ` Nobody came for ${patrol.left}.` : ''}` : 'Nobody hurt so far today.'}${risky.length ? ` The park on ${risky[0].name} needs more patrollers in reach.` : ''}</p></div>
    <p>${lit ? `${lit} run${lit > 1 ? 's' : ''} lit. ${nightOn() ? 'Night skiing runs until 9 PM.' : 'No open lift serves them yet.'}` : 'No runs are lit. Select a trail to add lights for night skiing.'}</p>`;
}

/** @private How well everything is kept, and what to do about anything that isn't. Nothing here pops up on its own. */
function upkeepHtml() {
  const worn = wornOut(), left = things().filter((q) => !reached(q)).length, all = worn.reduce((n, q) => n + overhaulPrice(q), 0), share = wellKept();
  return `<h3>Upkeep</h3><div class="goal"><div><span>In good shape</span><span>${Math.round(share * 100)}%</span></div><div class="bar"><i style="width:${Math.round(share * 100)}%"></i></div>
    <p>${left ? (left === things().length ? 'Lifts and buildings wear a little each day. Build a workshop and its mechanics will look after everything in reach.' : `Mechanics look after ${things().length - left} of ${things().length}. The rest are out of their reach.`) : 'Your mechanics reach everything.'}</p></div>
    ${worn.slice(0, 4).map((q) => { const k = state.lifts.includes(q) ? 'lifts' : 'buildings'; return `<div class="row plain"><button class="go" data-do="look" data-k="${k}" data-v="${state[k].indexOf(q)}">${nameOf(q)}<small>${shapeOf(q)}</small></button></div>`; }).join('')}
    ${worn.length ? `<button class="wide quiet" data-do="overhaulAll" ${all > state.cash ? 'disabled' : ''}>Overhaul ${worn.length > 1 ? `all ${worn.length}` : 'it'}, ${money(all)}</button>` : ''}`;
}
/** @private The land next door: a choice of mountain, then the deed. */
function nextHtml() {
  if (state.stage < 3) return '';
  if (state.next) return `<h3>${land.next.peakName}</h3><p>Your second peak, to the east. A lift there carries on from any run that ends beside it, and guests who park nearby start their day on it.</p><button class="wide quiet" data-do="camera" data-v="next">Show me</button>`;
  return `<h3>Open a second peak</h3><p>The land to the east is for sale: a whole new mountain beside this one. Pick the kind you want. This can’t be undone.</p><div class="picks">${Object.entries(PEAKS).map(([k, n]) => `<button data-do="peakKind" data-v="${k}" class="${k === (ui.peak || 'bowl') ? 'on' : ''}" aria-pressed="${k === (ui.peak || 'bowl')}">${n}</button>`).join('')}</div><button class="wide" data-do="expand" ${NEXT_PRICE > state.cash ? 'disabled' : ''}>Buy the land, ${money(NEXT_PRICE)}</button>`;
}
/** @private Every landmark, and how far along yours are. */
function landmarksHtml() {
  const list = Object.entries(BUILDINGS).filter(([, d]) => d.site);
  return `<h3>Landmarks</h3><p>One of each, built in three stages over several days. Each gives a bonus for good.</p>${list.map(([k, d]) => { const b = state.buildings.find((q) => q.type === k), shut = d.stage > state.stage, built = b && b.level > 2 && !b.due; return `<div class="row plain"><button class="go" data-do="${b ? 'look' : 'landmark'}" data-k="buildings" data-v="${b ? state.buildings.indexOf(b) : k}" ${shut && !b ? 'disabled' : ''}>${d.name}${built ? ' ✓' : ''}<small>${built ? d.note : b ? `${d.tiers[b.level - 1]}${b.due ? ', at work' : ' done. Ready for the next stage'}` : shut ? `Unlocks at ${STAGES[d.stage].name}` : `${money(d.cost)}. ${d.note}`}</small></button></div>`; }).join('')}`;
}
const PAGES = {
  mountain() {
    const dead = state.trails.filter((t) => t.dead).length;
    return `<h2>${openTrails().length} of ${state.trails.length} trails open</h2>
    <p>${Math.round(state.base)} in base, ${Math.round(state.fresh)} in of new snow. ${SKY[state.tomorrow]} tomorrow.${dead ? ` ${dead} trail${dead > 1 ? 's lead' : ' leads'} nowhere yet.` : ''}</p>
    ${wornHtml()}${crewsHtml()}${upkeepHtml()}
    <h3>Lifts</h3>${state.lifts.map((l, i) => `<div class="row plain"><button class="go" data-do="look" data-k="lifts" data-v="${i}">${l.name}<small>${LIFTS[l.type].name}, ${leadsOn(l) ? lineText(l) : 'no run from the top'}${l.event ? ', event only' : ''}</small></button><button class="pill ${l.open ? 'on' : 'shut'}" data-do="toggle" data-k="lifts" data-v="${i}">${l.open ? 'Open' : 'Closed'}</button></div>`).join('')}
    <h3>Trails</h3>${state.trails.map((t, i) => `<div class="row"><span class="sign" style="color:${LEVELS[t.level].color}" title="${LEVELS[t.level].name}">${LEVELS[t.level].sign}</span><button class="go" data-do="look" data-k="trails" data-v="${i}">${t.name}<small>${t.dead ? 'Doesn’t reach a lift' : `${LEVELS[t.level].name}, ${t.style ? `${runOf(t).name.toLowerCase()}, ` : ''}${feet(t.length)}${t.lit ? ', lit' : ''}`}</small></button><span class="btns">${t.style === 'glade' ? '' : `<button class="pill ${t.groom ? 'on' : ''}" data-do="groom" data-v="${i}" aria-pressed="${t.groom}">${t.style ? (t.groom ? 'Trimmed' : 'Untrimmed') : t.groom ? 'Groomed' : 'Natural'}</button>`}<button class="pill ${t.open ? 'on' : 'shut'}" data-do="toggle" data-k="trails" data-v="${i}">${t.open ? 'Open' : 'Closed'}</button></span></div>`).join('')}`;
  },
  money() {
    const fair = fairPrice(), t = state.today, l = state.last, net = (d) => Object.keys(NAMES).reduce((s, k) => s + (COSTS.includes(k) ? -d[k] : d[k]), 0);
    const step = [50000, 100000, 250000, 500000, 1000000, 1000000][state.stage];
    return `<div class="price"><h2>Lift ride</h2><b id="priceNow">$${ridePrice().toFixed(2)}</b></div>
    <input type="range" id="price" min="1" step="0.25" max="${Math.max(12, Math.round(fair * 1.9))}" value="${ridePrice()}" aria-label="Price of a lift ride">
    <p>You earn on every ride, and happy guests pay a little more. Your price rises by itself as the resort gets better. Shorter lines mean more rides. Carpets and rope tows charge a quarter of that.</p>
    <p id="priceNote">${priceNote()}</p>
    ${state.lifts.some((q) => LIFTS[q.type].tram) ? `<div class="price"><h2>Tram ticket</h2><b id="tramNow">$${tramPrice()}</b></div>
    <input type="range" id="tram" min="5" max="${Math.round(fairTram() * 1.9)}" value="${tramPrice()}" aria-label="Price of a tram ticket">
    <p id="tramNote">${tramNote()}</p>` : ''}
    <h3>Profit and loss</h3>
    <table><thead><tr><th></th><th>Today</th><th>${l ? 'Yesterday' : ''}</th></tr></thead><tbody>${Object.entries(NAMES).filter(([k]) => t[k] > 0 || l?.[k] > 0).map(([k, n]) => `<tr><td>${n}</td><td class="${COSTS.includes(k) ? 'neg' : ''}">${COSTS.includes(k) ? money(-t[k]) : money(t[k])}</td><td class="${COSTS.includes(k) ? 'neg' : ''}">${l ? (COSTS.includes(k) ? money(-l[k]) : money(l[k])) : ''}</td></tr>`).join('')}
    <tr class="sum"><td>So far</td><td>${money(net(t))}</td><td>${l ? money(l.profit) : ''}</td></tr></tbody></table>
    <p>Tickets, food and wages reach your cash as the day goes on. Grooming, rooms and interest are settled at closing.</p>
    <p>Staff cost ${money(crewPay())} a day for your open lifts and buildings, plus about $${PER_GUEST} for each guest. Close a lift nobody needs to save on its crew.</p>
    <h3>Snowmaking</h3><p>Adds about 2 in of base a night. A deeper base keeps runs from getting skied off by the afternoon.</p>
    <button class="wide quiet" data-do="snow" aria-pressed="${state.snowmaking}">${state.snowmaking ? 'Guns are on. Turn off' : 'Turn the guns on tonight'}</button>
    <h3>Bank loan</h3><p>You owe ${money(state.debt)} of a ${money(loanLimit())} limit. Interest is ${money(state.debt * 0.0012)} a day.</p>
    <div class="pair"><button class="wide quiet" data-do="loan" data-v="${step}" ${state.debt + step > loanLimit() ? 'disabled' : ''}>Borrow ${money(step)}</button><button class="wide quiet" data-do="loan" data-v="${-step}" ${!state.debt || state.cash < Math.min(step, state.debt) ? 'disabled' : ''}>Repay ${money(Math.min(step, state.debt || step))}</button></div>`;
  },
  progress() {
    const s = STAGES[state.stage];
    return `<h2>${s.name}</h2><p>${state.land && !state.stage ? 'An empty mountain and one warming hut. Every run from here is yours to draw.' : s.story}</p>
    <div class="path">${STAGES.map((q, i) => `<span class="${i < state.stage ? 'past' : i === state.stage ? 'here' : ''}">${q.name}</span>`).join('')}</div>
    ${goals().map((g) => `<div class="goal ${g.done ? 'done' : ''}"><div><span>${g.name}</span><span>${g.done ? 'Done' : `${Math.max(0, Math.round(g.have)).toLocaleString('en-US')} / ${g.need.toLocaleString('en-US')}`}</span></div><div class="bar"><i style="width:${Math.min(100, Math.max(0, g.have / g.need * 100))}%"></i></div></div>`).join('')}
    <div class="rating">${starsHtml()}</div>
    ${state.legend ? '<p><b>You did it.</b> The Games came to your mountain. Keep building for as long as you like.</p>' : ''}${nextHtml()}${landmarksHtml()}
    ${s.unlocks ? `<h3>Next chapter unlocks</h3><p>${s.unlocks}, plus a ${money(s.grant)} investment.</p>` : ''}
    <h3>Capacity</h3><p>Parking for ${parkingCap().toLocaleString('en-US')} guests${rooms() ? ` and ${rooms()} rooms to stay in` : ''}.</p>
    ${seasonHtml()}
    <h3>Controls and sound</h3><button class="wide quiet" data-do="help">Volume, shortcuts and sensitivity</button>
<button class="wide quiet" data-do="menu">Main menu</button>`;
  }
};

export function tramNote() {
  const r = state.tramMarkup;
  return `Sold separately from ordinary rides. Guests think it’s worth about $${fairTram()}. ${r > 1.15 ? 'At this price, more of them take the chairs.' : r < 0.8 ? 'It’s a bargain, so expect a line.' : 'Your price feels fair.'}`;
}
export function priceNote() {
  const fair = fairPrice(), r = state.markup, date = new Date(state.date.getTime() + 864e5);
  return `Guests think a ride here is worth about $${fair.toFixed(2)}. ${r > 1.15 ? 'You’re charging more, and they notice.' : r < 0.8 ? 'You’re a bargain.' : 'Your price feels fair.'} Expect ${demand(state.tomorrow, date).toLocaleString('en-US')} guests tomorrow.${demand(state.tomorrow, date) > roomFor() - 4 ? ' That’s all your parking can hold. Another lot would bring more.' : ''}${state.markup !== state.sold ? ` Today’s rides stay at $${ridePrice(state.sold).toFixed(2)}.` : ''}`;
}

/** @private One thing guests feel strongly about, with a way to go and look at it. */
function noteHtml(n, i, from) {
  return `<div class="note ${n.good ? 'good' : 'poor'}"><p><b>“${n.say}”</b></p><p>${n.guests.toLocaleString('en-US')} guests.${n.fix ? ` ${n.fix}` : ''}</p>${n.item ? `<button data-do="showNote" data-v="${from}${i}">Show me</button>` : ''}</div>`;
}
PAGES.events = eventsPage;
PAGES.guests = () => {
  const all = reasons(), bad = all.filter((n) => !n.good).slice(0, 3), good = all.filter((n) => n.good).slice(0, 2);
  const said = crowd.list.filter((s) => !s.leaving && s.mode !== 'inside').slice(-200).filter((_, i) => i % 41 === 0).slice(0, 4);
  ui.notes = { b: bad, g: good };
  return `<h2>${Math.round(averageMood())}% mood</h2><p>${onHill().toLocaleString('en-US')} guests on the hill now.</p>
  <h3>What guests want</h3>${bad.map((n, i) => noteHtml(n, i, 'b')).join('') || '<p>No complaints so far today.</p>'}
  <h3>What they love</h3>${good.map((n, i) => noteHtml(n, i, 'g')).join('') || '<p>Give them a few runs first.</p>'}
  <h3>Overheard</h3>${said.map((s) => `<div class="note"><p>“${s.thought}”</p><p>${s.name}, ${['beginner', 'intermediate', 'expert'][s.skill]}</p></div>`).join('')}`;
};

export function drawPanel() {
  $('tabs').innerHTML = [['mountain', 'Mountain'], ['guests', 'Guests'], ['money', 'Money'], ['events', 'Events'], ['progress', 'Progress']].map(([k, n]) => `<button role="tab" aria-selected="${ui.tab === k}" class="${ui.tab === k ? 'on' : ''}" data-do="tab" data-v="${k}">${n}</button>`).join('');
  $('page').innerHTML = PAGES[ui.tab]();
}

const ICON = {
  look: 'M5 3l14 8-6 2-2 6z',
  lift: 'M3 8 21 3M12 5.5V11M7 11h10v5H7zM7 19h10', trail: 'M14 3c-6 3 4 6-2 9s-6 5-1 9M19 3c-5 4 4 6-1 10s-6 4-3 8', building: 'M3 12 12 4l9 8M6 10v10h12V10M10 20v-5h4v5',
  park: 'M2 19c5 0 7-2 9-8l2 0v8h9M14 8l5-3M17 3l3 3',
  trees: 'M12 3l6 8h-4l5 7H5l5-7H6zM12 18v3',
  views: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14'
};
export function drawDock() {
  $('dock').innerHTML = [['look', 'Select'], ['lift', 'Lift'], ['trail', 'Trail'], ['building', 'Build'], ['park', 'Park'], ['trees', 'Trees'], ['views', 'Views']]
    .map(([k, n]) => `<button data-do="tool" data-v="${k}" class="${ui.tool === k ? 'on' : ''} ${k === 'views' ? 'cut' : ''}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[k]}"/></svg>${n}</button>`).join('');
}

// The tray below the map. It holds one thing at a time: a build in progress, the views, or whatever you selected.
// `tip` is live guidance for a build: { text, bad, ok } where ok is the confirm button's label.
export function drawTray(tip) {
  if (document.activeElement?.id === 'rename') return;   // don't redraw under someone's typing
  const t = $('tray'), html = ui.tool === 'park' ? parkHtml() : ui.tool === 'trees' ? treesHtml() : ui.tool === 'views' ? viewsHtml() : ui.tool !== 'look' ? buildHtml(tip) : ui.pick ? pickHtml(ui.pick) : '';
  const row = t.querySelector('.kinds'), was = row ? row.scrollLeft : 0, drop = row ? row.scrollTop : 0;
  t.hidden = !html;
  t.innerHTML = html;
  const list = t.querySelector('.kinds'), on = list?.querySelector('.on'), tabs = t.querySelector('.groups'), tab = tabs?.querySelector('.on');
  if (tab) tabs.scrollLeft = tab.offsetLeft - tabs.offsetLeft - (tabs.clientWidth - tab.offsetWidth) / 2;
  if (list) { list.scrollLeft = was; list.scrollTop = drop; }
  // Bring the chosen one into view when it isn't.
  if (on && ui.shown !== `${ui.tool}${ui.group}${ui.kind}`) { ui.shown = `${ui.tool}${ui.group}${ui.kind}`; on.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  if (ui.tool === 'park') drawParkFigures();
}

/** @private The lifts to choose from. Chairs come in two speeds, so only the speed in use is listed. */
function liftKinds(now) {
  const swift = !!LIFTS[now].slow;
  return Object.entries(LIFTS).filter(([, d]) => (swift ? !d.swift : !d.slow));
}
/** @private The high-speed switch for a chair. `price` is given for a lift that's already built. */
function gripHtml(type, price) {
  const d = LIFTS[type], to = d.swift || d.slow;
  if (!to) return '';
  const shut = LIFTS[to].stage > state.stage, cost = price ? `, ${price(to) > 0 ? '+' : ''}${money(price(to))}` : '';
  return `<div class="acts"><button data-do="grip" class="${d.slow ? 'on' : ''}" aria-pressed="${!!d.slow}" ${shut ? 'disabled' : ''}>${shut ? `High-speed unlocks at ${STAGES[LIFTS[to].stage].name}` : d.slow ? `High-speed is on${price ? `. Switch to fixed-grip${cost}` : ''}` : `Make it high-speed${cost}`}</button></div>`;
}

/** @private The kinds of run, with what each costs from here. */
function runsHtml(now, price) {
  return `<div class="kinds slim">${Object.entries(RUNS).map(([k, r]) => { const on = k === (now || 'open'), c = price && !on ? Math.round(price(k)) : 0; return `<button data-do="run" data-v="${k}" class="${on ? 'on' : ''}" aria-pressed="${on}" ${price && on ? 'disabled' : ''}>${r.name}<small>${c ? `${c > 0 ? '+' : ''}${money(c)}` : r.note}</small></button>`; }).join('')}</div>`;
}
/** @private */
function buildHtml(tip) {
  const kinds = ui.tool === 'lift' ? liftKinds(ui.kind).map(([k, d]) => [k, d.name, `${money(d.cost)} + ${money(d.perM)}/m${d.note ? `. ${d.note}` : ''}`, d.stage])
    : ui.group === 'path' && ui.tool === 'building' ? Object.entries(LANES).sort((a, b) => a[0] - b[0]).map(([k, d]) => [k, d.name, d.note, 0])
    : ui.group === 'area' && ui.tool === 'building' ? Object.entries(AREAS).map(([k, d]) => [k, d.name, d.note, 0])
    : ui.group === 'fence' && ui.tool === 'building' ? Object.entries(FENCES).map(([k, d]) => [k, d.name, `$${Math.round(d.perM / 3.281)} a foot. ${d.note}`, 0])
    : ui.tool === 'building' ? Object.entries(BUILDINGS).filter(([, d]) => d.group === ui.group).map(([k, d]) => [k, spec(k, 1).name, `${d.site ? (state.buildings.some((b) => b.type === k) ? 'Yours' : money(d.cost)) : money(spec(k, 1).cost)}. ${d.note}`, d.stage])
      : ui.tool === 'trail' ? [[26, 'Narrow', '26 m wide'], [36, 'Standard', '36 m wide'], [48, 'Boulevard', '48 m wide']] : [];
  const pickers = ui.tool === 'building', fence = pickers && ['fence', 'path', 'area'].includes(ui.group), turn = pickers && !fence, many = fence || BUILDINGS[ui.kind]?.cheer || ui.kind === 'camera';
  // Once a lift or trail is under way the choices fold away so they don't cover the hill.
  return `${pickers && !(fence && tip.placing) ? `<div class="acts groups">${Object.entries(GROUPS).map(([k, n]) => `<button data-do="group" data-v="${k}" class="${ui.group === k ? 'on' : ''}" aria-pressed="${ui.group === k}">${n}</button>`).join('')}</div>` : ''}${tip.placing ? '' : `<div class="kinds">${kinds.map(([k, n, note, st]) => `<button data-do="kind" data-v="${k}" class="${String(ui.kind) === String(k) ? 'on' : ''}" ${st > state.stage ? 'disabled' : ''}>${n}<small>${st > state.stage ? `Unlocks at ${STAGES[st].name}` : note}</small></button>`).join('')}</div>`}
  ${ui.tool === 'trail' && !tip.placing ? runsHtml(ui.run) : ''}<p id="tip" class="facts ${tip.bad ? 'bad' : ''}" style="margin-top:8px">${tip.text}</p>
  ${ui.tool === 'lift' && !tip.placing ? gripHtml(ui.kind) : ''}<div class="acts">${pickers && ui.group === 'path' && !tip.placing ? `<button data-do="pathHand" class="${state.hand ? '' : 'on'}" aria-pressed="${!state.hand}">Automatic paths: ${state.hand ? 'off' : 'on'}</button>${state.paths.length ? '<button class="danger" data-do="clearPaths">Remove every path</button>' : ''}` : ''}${ui.tool === 'trail' && !tip.placing ? '<button data-do="drawArea">Draw a snow area</button>' : ''}${turn ? '<button data-do="turn" data-v="1">Turn left</button><button data-do="turn" data-v="-1">Turn right</button>' : ''}${turn && !BUILDINGS[ui.kind].bare ? `<button data-do="nextStyle">Style: ${STYLES[state.style].name}</button>` : ''}${tip.placing ? '<button data-do="back">Undo point</button>' : ''}<button data-do="cancel">${many ? 'Done' : 'Cancel'}</button>${tip.ok ? `<button class="main" data-do="confirm" ${tip.bad ? 'disabled' : ''}>${tip.ok}</button>` : ''}</div>`;
}

/** @private */
function viewsHtml() {
  const pills = (act, now, list) => `<div class="acts" style="margin-top:0">${list.map(([k, n]) => `<button data-do="${act}" data-v="${k}" class="${now === k ? 'on' : ''}" ${now === undefined ? '' : `aria-pressed="${now === k}"`}>${n}</button>`).join('')}</div>`;
  return `<h3>Color the mountain by</h3><div class="kinds"><button data-do="lens" data-v="" class="${ui.lens ? '' : 'on'}">Normal<small>Just the snow</small></button>${Object.entries(LENSES).map(([k, l]) => `<button data-do="lens" data-v="${k}" class="${ui.lens === k ? 'on' : ''}">${l.name}<small>${l.note}</small></button>`).join('')}</div>
  <h3>Look from</h3>${pills('camera', undefined, [['front', 'Front'], ['above', 'Overhead'], ['village', 'Village'], ['summit', 'Summit'], ...(state.next ? [['next', 'Second peak']] : [])])}
  <h3>Labels</h3>${pills('labels', ui.labels, [['all', 'Everything'], ['lifts', 'Lifts only'], ['off', 'None']])}`;
}

/** @private The park builder: what's on the run, or the sliders for one feature. */
function parkHtml() {
  const t = ui.park, f = t.feats[ui.feat];
  const add = `<div class="kinds slim">${Object.entries(FEATS).map(([k, d]) => `<button data-do="addFeat" data-v="${k}" ${d.stage > state.stage ? 'disabled' : ''}>+ ${d.name}<small>${d.stage > state.stage ? `Unlocks at ${STAGES[d.stage].name}` : d.note}</small></button>`).join('')}</div>`;
  const cover = parkCover(t), short = cover.have < cover.need;
  if (!f) {
    const n = t.tally, tries = n.clean + n.sketchy + n.crash;
    return `<div class="headline"><div><h2>${t.name} park${t.park ? `: ${t.park.word}` : ''}</h2><p class="facts">${t.park ? `${t.park.tip}${tries ? ` Today ${Math.round(n.clean / tries * 100)}% of ${tries} tries landed clean.` : ''}${t.hurt ? ` ${t.hurt} hurt today.` : ''}${short ? ` <b class="bad">Dangerous: this park needs ${cover.need} patroller${cover.need > 1 ? 's' : ''} in reach and has ${cover.have}. Add or upgrade a patrol hut.</b>` : ` Patrol covers it.`}` : 'Add a feature to start. It lands where the slope suits it. Tap another run to switch.'}</p></div><button class="x" data-do="tool" data-v="look" aria-label="Close the park builder">×</button></div>${t.park ? `<div class="bar" title="Park score"><i style="width:${t.park.score}%"></i></div>` : ''}${add}`;
  }
  return `<div class="headline"><div><h2 id="featName"></h2></div><button class="x" data-do="shutFeat" aria-label="Back to the whole park">×</button></div>
  <div class="shape"><div class="sliders">${FEATS[f.k].sliders.map(([key, name, lo, hi, step]) => `<label><span>${name}<b id="v_${key}"></b></span><input type="range" data-feat="${key}" min="${lo}" max="${hi}" step="${step}" value="${f[key]}"></label>`).join('')}</div><div id="figures2"></div></div>
  <div class="acts"><button class="main" data-do="rider">Send a rider</button><button class="danger" data-do="dropFeat">Remove</button></div>`;
}
// The live figures beside the sliders. They change as you drag, while the sliders themselves stay put.
export function drawParkFigures() {
  const f = ui.park.feats[ui.feat];
  if (!f || !$('figures2')) return;
  $('featName').textContent = `${FEATS[f.k].name}, size ${signOf(f)}`;
  for (const [key, , , , , unit] of FEATS[f.k].sliders) $(`v_${key}`).textContent = sizeText(f[key], unit);
  const bar = (n, v) => `<div class="meter"><span>${n}</span><div class="bar"><i style="width:${v * 10}%"></i></div></div>`;
  $('figures2').innerHTML = `${sideView(f)}<p class="facts">${featText(f)}</p>${f.fault ? `<p class="facts bad">${f.fault}</p>` : ''}${bar('Thrill', f.thrill)}${bar('Difficulty', f.hard)}<p class="facts">Worth ${money(featPrice(f))}, ${money(featUpkeep(f))} a night to shape.</p>`;
}

/** @private */
function treesHtml() {
  const row = (act, now, list) => list.map(([k, n]) => `<button data-do="${act}" data-v="${k}" class="${now === k ? 'on' : ''}" aria-pressed="${now === k}">${n}</button>`).join('');
  return `<div class="acts" style="margin-top:0">${row('kind', ui.kind, [['plant', 'Plant'], ['clear', 'Clear']])}<span class="gap"></span>${row('brush', ui.brush, [[20, 'Small'], [40, 'Medium'], [80, 'Large']])}</div>
  <p class="facts" style="margin-top:8px">Paint on the mountain. It’s free. Use two fingers, or the right mouse button, to move the view.</p>`;
}

/** @private The card for a walking path. */
function pathHtml(s) {
  const row = [[3.6, 'Footpath'], [6, 'Lane'], [9, 'Main street']], now = row.reduce((a, b) => (Math.abs(b[0] - s.width) < Math.abs(a[0] - s.width) ? b : a))[0];
  return `<div class="headline"><div><h2>Walking path</h2><p class="facts ${ui.live?.bad ? 'bad' : ''}">${ui.live ? ui.live.text : s.kept?.drawn ? 'Drag an end to move it, or the plus to bend it. Guests follow it wherever it goes.' : s.kept && !s.kept.auto ? 'You shaped this one, so it stays this way. Paths are free.' : 'Drag the plus to bend it. Paths are free, and guests follow them.'}</p></div><button class="x" data-do="cancel" aria-label="Close">×</button></div>
  ${ui.live ? '' : `<div class="acts">${row.map(([w, n]) => `<button data-do="pathWidth" data-v="${w}" class="${w === now ? 'on' : ''}">${n}</button>`).join('')}</div><div class="acts">${ui.bend != null ? '<button class="main" data-do="removeBend">Remove this bend</button>' : ''}${s.kept && !s.kept.drawn && !state.hand ? '<button data-do="freePath">Reset to automatic</button>' : ''}<button class="danger" data-do="dropPath">Remove</button></div>`}`;
}

/** @private What a building gives you at its level. */
function effect(d) {
  return [d.seats && `${d.seats} seats`, d.beds && `${d.beds} rooms`, d.cars && `Room for ${d.cars.toLocaleString('en-US')} guests' cars`, d.lessons && `${Math.round(d.lessons / 4)} lessons a day`, d.rentals && `${d.rentals} rentals a day`,
    d.bays && `Room for ${d.bays} cats`, d.teams && `${d.teams} patroller${d.teams > 1 ? 's' : ''}`, d.fans && `${d.fans.toLocaleString('en-US')} seats`, d.play && `${d.play.toLocaleString('en-US')} visits a day at $${d.fee}`, d.eve && `${d.eve} guests an evening at $${d.fee}`, d.draw && `Evening spending up ${Math.round(d.draw * 100)}%`, d.sales && `Serves ${d.sales.toLocaleString('en-US')} fans at $${d.fee}`, d.mend && `${d.mend} jobs a night`, d.reach && !d.fans && `${feet(d.reach)} reach`, d.group === 'base' && d.rack && !d.seats && `${d.rack} pairs of skis`].filter(Boolean).join(', ');
}
/** @private Where a landmark has got to, and the button that pays for its next stage. */
function siteHtml(b) {
  const d = BUILDINGS[b.type], next = b.level < 3 && spec(b.type, b.level + 1).cost - spec(b.type, b.level).cost, days = (n) => `${n} more day${n > 1 ? 's' : ''}`;
  return `<div class="path">${d.tiers.map((n, i) => `<span class="${i + 1 < b.level || (i + 1 === b.level && !b.due) ? 'past' : i + 1 === b.level ? 'here' : ''}">${n}</span>`).join('')}</div>${b.due ? `<p class="facts">Work on this stage takes ${days(b.due)}.</p>` : next ? `<div class="acts"><button class="main" data-do="fund" ${next > state.cash ? 'disabled' : ''}>Start the ${d.tiers[b.level] === d.name ? 'final stage' : d.tiers[b.level].toLowerCase()}, ${money(next)}</button></div>` : ''}`;
}
/** @private A building's levels, with what each costs from here. */
function tiersHtml(b) {
  if (BUILDINGS[b.type].site) return siteHtml(b);
  if (specOf(b).tiers.length < 2) return '';
  return `<div class="kinds slim">${specOf(b).tiers.map((_, i) => {
    const d = spec(b.type, i + 1), cost = d.cost - specOf(b).cost, shut = i + 1 > b.level && d.stage > state.stage;
    return `<button data-do="level" data-v="${i + 1}" class="${i + 1 === b.level ? 'on' : ''}" ${shut || i + 1 === b.level ? 'disabled' : ''}>${d.name}<small>${shut ? `Unlocks at ${STAGES[d.stage].name}` : `${i + 1 === b.level ? 'Now' : `${cost > 0 ? '+' : ''}${money(cost)}`}. ${effect(d)}`}</small></button>`;
  }).join('')}</div>`;
}
/** @private */
function stylesHtml(b) {
  return `<div class="kinds slim">${Object.entries(STYLES).map(([k, s]) => `<button data-do="style" data-v="${k}" class="${k === (b.style || 'alpine') ? 'on' : ''}"><i class="dot" style="background:${s.swatch}"></i>${s.name}<small>${s.note}</small></button>`).join('')}</div>`;
}

/** @private Which runs and lifts bring guests to a food stop. */
function doorstep(b) {
  const by = broughtBy(b).map((q) => q.name);
  return by.length ? `Skiers get here from ${new Intl.ListFormat('en').format(by.length > 3 ? [...by.slice(0, 2), `${by.length - 2} more`] : by)}.` : 'No run or lift comes past here, so few will find it.';
}
/** @private How much skiing there is from the top of a run to the next meal. */
function mealText(t) {
  planMeals();
  const m = t.meal[0];
  return t.dead || !t.open ? '' : m === Infinity ? ' No meal can be reached from here.' : m < 60 ? ' Food is right at the top.' : ` Next meal after ${feet(m)} of skiing.`;
}

/** @private The card for a fence: what it is, what it could be instead, and its corners. */
function fenceHtml(f) {
  const d = FENCES[f.type], price = (k) => fencePrice({ type: k, pts: f.pts }) - fencePrice(f);
  return `<div class="headline"><div><h2>${d.name}</h2><p class="facts ${ui.live?.bad ? 'bad' : ''}">${ui.live ? ui.live.text : `${feet(fenceLength(f.pts))} long. ${d.note}. Drag an end or a corner to move it.`}</p></div><button class="x" data-do="cancel" aria-label="Close">×</button></div>
  ${ui.live ? '' : `<div class="kinds slim">${Object.entries(FENCES).map(([k, q]) => { const c = Math.round(price(k)); return `<button data-do="fenceKind" data-v="${k}" class="${k === f.type ? 'on' : ''}" ${k === f.type || c > Math.max(0, state.cash) ? 'disabled' : ''}>${q.name}<small>${k === f.type ? 'Now' : `${c > 0 ? '+' : ''}${money(c)}`}</small></button>`; }).join('')}</div><div class="acts">${ui.bend != null ? '<button class="main" data-do="removeBend">Remove this corner</button>' : ''}<button class="danger" data-do="remove">Remove</button></div>`}`;
}
/** @private The card for a snow area: the lifts it joins and the runs that use it. */
function areaHtml(a) {
  const list = (q) => new Intl.ListFormat('en').format(q.map((l) => l.name)), on = (x, z) => areaAt(x, z) === a;
  const tops = state.lifts.filter((l) => on(l.x1, l.z1) || (l.m && on(l.m.x, l.m.z))), low = state.lifts.filter((l) => on(l.x0, l.z0)), out = state.trails.filter((t) => on(...t.line[0])).length, into = state.trails.filter((t) => on(...t.line[t.line.length - 1])).length, runs = (n) => `${n || 'No'} run${n === 1 ? '' : 's'}`;
  return `<div class="headline"><div><input type="text" id="rename" value="${a.name.replace(/"/g, '&quot;')}" maxlength="24" aria-label="Name"><p class="facts ${ui.live?.bad ? 'bad' : ''}">${ui.live ? ui.live.text : `${acres(a.pts)}. ${tops.length ? `${list(tops)} let${tops.length > 1 ? '' : 's'} off here. ` : ''}${low.length ? `${list(low)} load${low.length > 1 ? '' : 's'} here. ` : ''}${tops.length + low.length ? '' : 'No lift station is inside yet. '}${runs(out)} leave${out === 1 ? 's' : ''} from it and ${runs(into).toLowerCase()} arrive${into === 1 ? 's' : ''}. Drag a corner to change its shape.`}</p></div><button class="x" data-do="cancel" aria-label="Close">×</button></div>
  ${ui.live ? '' : `<div class="acts">${ui.bend != null && a.pts.length > 3 ? '<button class="main" data-do="removeBend">Remove this corner</button>' : ''}<button class="danger" data-do="remove">Remove</button></div>`}`;
}
/** @private What a gondola's middle station is doing. */
const midText = (l) => (l.m ? ` The middle station lets off for ${l.m.starts.length ? new Intl.ListFormat('en').format(l.m.starts.slice(0, 3).map((t) => t.name)) : 'no run yet, so cut one from it'}${l.m.queue.length ? `, with ${l.m.queue.length * FIG} people waiting` : ''}.` : '');
/** @private The shape a lift or building is in, for its card. */
const shapeText = (q) => (things().includes(q) ? ` ${shapeOf(q)}${reached(q) ? ', kept up by your mechanics' : ''}.` : '');
/** @private Ways to put a worn thing right yourself. */
const careActs = (q) => (things().includes(q) && ((q.wear || 0) > 0.25 || (q.old || 0) > 0.5) ? [`<button data-do="overhaul" ${overhaulPrice(q) > state.cash ? 'disabled' : ''}>Overhaul, ${money(overhaulPrice(q))}</button>`, ...((q.old || 0) > 0.5 ? [`<button data-do="replace" ${replacePrice(q) > state.cash ? 'disabled' : ''}>Replace with new, ${money(replacePrice(q))}</button>`] : [])] : []);
/** @private How much of each run a camera helps to film. */
function cameraText(b, d) {
  const runs = openTrails().filter((t) => gear('camera', t).includes(b)).map((t) => `${t.name} is ${onFilm(t)}% on camera`);
  return `${runs.length ? `${runs.slice(0, 3).join(', ')}.` : 'No run is in reach. Move it closer to one.'} Televised events need all of a run on camera. Costs ${money(d.run)} a day.`;
}
/** @private What event gear is serving, or why it isn't. */
function gearText(b, d) {
  const runs = openTrails().filter((t) => gear(b.type, t).includes(b)).map((t) => t.name), where = { top: 'the top of a run', end: 'the bottom of a run', any: 'a run' }[d.kit];
  return `${d.note}. ${runs.length ? `In place for ${runs.length > 3 ? `${runs.length} runs` : new Intl.ListFormat('en').format(runs)}` : `Not near ${where} yet, so it won’t count. Move it closer`}. Costs ${money(d.run)} a day.`;
}
/** @private The card for a selected building, lift or trail. While something is dragged, its live figures replace the usual line. */
function pickHtml({ kind, item }) {
  if (kind === 'paths') return pathHtml(item);
  if (kind === 'fences') return fenceHtml(item);
  if (kind === 'areas') return areaHtml(item);
  const b = kind === 'buildings' && specOf(item), acts = [];
  let facts, chips = '';
  if (b) {
    facts = b.food ? `${(item.inside || 0) * FIG} of ${b.seats} seats taken. ${doorstep(item)} Costs ${money(b.run)} a day.` : `${b.note}. ${effect(b)}. Costs ${money(b.run)} a day.`;
    if (item.type === 'shed') {
      const plan = groomPlan(), jobs = [...plan.jobs].filter(([, s]) => s === item).map(([t]) => t), cats = item.cats || 0;
      facts = `${cats} of ${b.bays} bays full. ${cats ? `Tonight: ${miles(jobs.reduce((n, t) => n + catWork(t), 0))} of ${miles(cats * CAT.range)} mi, on ${jobs.length} run${jobs.length === 1 ? '' : 's'}.` : 'It needs a snowcat before it can groom.'} Each cat covers ${miles(CAT.range)} mi inside the ring, for ${money(CAT.run)} a night.`;
      if (cats < b.bays) acts.push(`<button class="main" data-do="cat" data-v="1">Buy a snowcat, ${money(CAT.cost)}</button>`);
      if (cats) acts.push(`<button data-do="cat" data-v="-1">Sell one, +${money(CAT.cost)}</button>`);
    }
    if (item.type === 'patrol') facts = `${b.teams} patroller${b.teams > 1 ? 's cover' : ' covers'} every run inside the ring, now ${Math.round(patrolShare() * 100)}% of your open runs. Costs ${money(b.run)} a day.`;
    if (item.rack) facts = item.type === 'rack' ? `${item.rack.held * FIG} of ${b.rack} pairs of skis here. Any building within 200 m can use it.` : `${facts} Its own rack holds ${b.rack} pairs, ${item.rack.held * FIG} there now.`;
    if (item.type === 'stands') { const seen = openTrails().filter((t) => standsFor(t).includes(item)).map((t) => t.name); facts = `${b.fans.toLocaleString('en-US')} seats${seen.length ? ` with a view of ${new Intl.ListFormat('en').format(seen)}` : standsFor(null).includes(item) ? ' by the village square' : ', but no run in view. Move it closer to one'}. Fans buy tickets on event days. Costs ${money(b.run)} a day.`; }
    if (b.play) facts = `${(item.visits || 0).toLocaleString('en-US')} of ${b.play.toLocaleString('en-US')} visits today, $${b.fee} each. ${b.note}. Costs ${money(b.run)} a day.`;
    if (b.cheer) facts = `${b.note}. Guests passing within ${feet(b.reach)} cheer up a little. Different kinds add up, the same kind counts once.`;
    if (b.kit) facts = item.type === 'camera' ? cameraText(item, b) : gearText(item, b);
    if (b.site) facts = `${b.note}.${item.level > 2 && !item.due ? ` Costs ${money(b.run)} a day.` : ' The bonus starts when it’s finished.'}`;
    if (broken(item)) facts = `Out of order until it’s overhauled. ${facts}`;
    facts += shapeText(item);
    acts.push(...careActs(item));
    if (item.nopath) acts.push('<button class="main" data-do="linkDoor">Connect a path</button>');
    acts.push('<button data-do="turn" data-v="1">Turn left</button>', '<button data-do="turn" data-v="-1">Turn right</button>');
    chips = ui.styles ? stylesHtml(item) : tiersHtml(item);
    if (!b.bare) acts.push(`<button data-do="styles" class="${ui.styles ? 'on' : ''}" aria-expanded="${!!ui.styles}">${ui.styles ? 'Show levels' : `Style: ${STYLES[item.style || 'alpine'].name}`}</button>`);
    if (ui.styles) acts.splice(0, acts.length - 1, '<button data-do="styleAll">Use on every building</button>');
  } else {
    facts = kind === 'lifts' ? `${lineText(item)[0].toUpperCase() + lineText(item).slice(1)}. ${feet(item.len)} long, ${feet(item.drop)} of vertical.${shapeText(item)}${midText(item)}${leadsOn(item) ? '' : ' Nobody will ride it until an open run passes its top and leads back to a lift.'}${item.event ? ` Kept for the ${EVENTS[planned()?.key]?.name || 'event'}: guests can’t ride while it’s on.` : ''}`
      : `${LEVELS[item.level].sign} ${LEVELS[item.level].name}, ${Math.round(item.steep * 100)}% at its steepest. ${conditionName(item)}, ${(item.count * FIG).toLocaleString('en-US')} people on it now.${item.dead ? ' It doesn’t reach a lift.' : ''}${kind === 'trails' ? ` ${Math.round(patrolled(item) * 100)}% patrolled.${item.groom ? ` ${groomPlan().missed.get(item) || ''}` : ''}${mealText(item)}${catFor(item) ? ` ${catText(catFor(item))}.` : ''}` : ''}`;
    const now = kind === 'lifts' ? item.type : item.width, price = (k) => liftPrice(item, k) - liftPrice(item);
    const list = kind === 'lifts' ? liftKinds(item.type).filter(([, d]) => !d.surface || item.len <= d.max).map(([k, d]) => [k, d.name, d.stage > state.stage ? `Unlocks at ${STAGES[d.stage].name}` : k === now ? `${d.seats} seat${d.seats > 1 ? 's' : ''}` : `${price(k) > 0 ? '+' : ''}${money(price(k))}`, d.stage > state.stage])
      : [[26, 'Narrow'], [36, 'Standard'], [48, 'Boulevard']].map(([k, n]) => { const d = (k - item.width) * item.line.length * 6; return [k, n, Math.abs(d) < 1 ? `${k} m wide` : `${d > 0 ? '+' : ''}${money(d)}`]; });
    chips = `<div class="kinds slim">${list.map(([k, n, note, shut]) => `<button data-do="upgrade" data-v="${k}" class="${k === now ? 'on' : ''}" ${shut || k === now ? 'disabled' : ''}>${n}<small>${note}</small></button>`).join('')}</div>`;
    if (kind === 'trails' && !item.feats.length) chips += runsHtml(item.style, (k) => trailPrice(item.line, item.width, k) - trailPrice(item.line, item.width, item.style));
    if (kind === 'trails' && !item.style) acts.push(`<button class="main" data-do="park">${item.feats.length ? `Park: ${item.park.word}` : 'Build a park here'}</button>`);
    if (kind === 'trails' && !item.dead && item.style !== 'glade' && condition(item) > (item.style ? 2 : 1) && !catFor(item) && !state.night) acts.push(`<button data-do="groomNow">${item.style ? 'Trim' : 'Groom'} now, ${money(dayPrice(item))}</button>`);
    if (kind === 'lifts') { chips += gripHtml(item.type, price); acts.push(...careActs(item)); if (LIFTS[item.type].mids) acts.push(item.m ? `<button data-do="dropMid">Remove middle station, +${money(MID)}</button>` : `<button data-do="addMid">Add a middle station, ${money(MID)}</button>`); }
    if (ui.bend != null) acts.push('<button class="main" data-do="removeBend">Remove this bend</button>');
    acts.push(`<button data-do="pickOpen" class="${item.open ? 'on' : ''}">${item.open ? 'Open' : 'Closed'}</button>`);
    if (kind === 'lifts' && [0, 1, 2].some((n) => meeting(item, n).length)) acts.push(`<button data-do="along" class="${ui.along ? 'on' : ''}" aria-pressed="${!!ui.along}">${ui.along ? 'Runs move with it' : 'Runs stay put'}</button>`);
    if (kind === 'lifts' && (item.event || planned())) acts.push(`<button data-do="reserve" data-v="${state.lifts.indexOf(item)}" class="${item.event ? 'on' : ''}" aria-pressed="${!!item.event}">For event only</button>`);
    if (kind === 'trails' && item !== showRun() && (item.event || (planned() && EVENTS[planned().key].lift))) acts.push(`<button data-do="training" class="${item.event ? 'on' : ''}" aria-pressed="${!!item.event}">Training run</button>`);
    if (kind === 'trails') acts.push(item.style === 'glade' ? '' : `<button data-do="pickGroom" class="${item.groom ? 'on' : ''}">${item.style ? (item.groom ? 'Trimmed when too big' : 'Never trimmed') : item.groom ? 'Groomed nightly' : 'Left natural'}</button>`, `<button data-do="light" class="${item.lit ? 'on' : ''}" aria-pressed="${!!item.lit}">${item.lit ? `Lit until 9 PM. Remove, +${money(lightPrice(item.line))}` : `Add lights, ${money(lightPrice(item.line))}`}</button>`);
  }
  if (!(b && ui.styles)) acts.push('<button class="danger" data-do="remove">Remove</button>');
  return `<div class="headline"><div>${b ? `<h2>${b.name}</h2>` : `<input type="text" id="rename" value="${item.name.replace(/"/g, '&quot;')}" maxlength="24" aria-label="Name">`}<p class="facts ${ui.live?.bad ? 'bad' : ''}">${ui.live ? ui.live.text : facts}</p></div><button class="x" data-do="cancel" aria-label="Close">×</button></div>${ui.live ? '' : `${chips}<div class="acts">${acts.join('')}</div>`}`;
}

export function drawLegend() {
  const l = LENSES[ui.lens], el = $('legend');
  el.hidden = !l;
  if (l) el.innerHTML = `<b>${l.name}</b>${l.legend.map(([c, n]) => `<span><i style="background:${c}"></i>${n}</span>`).join('')}<button data-do="lens" data-v="" aria-label="Back to normal view">×</button>`;
}

/** @private From the report, the next stage can be paid for on the spot. */
function siteActs(b) {
  if (b.level > 2 || b.due) return '';
  const next = spec(b.type, b.level + 1).cost - spec(b.type, b.level).cost;
  return `<div class="picks"><button data-do="fund" data-v="${state.buildings.indexOf(b)}" ${next > state.cash ? 'disabled' : ''}>Start the next stage, ${money(next)}</button></div>`;
}
export function drawReport() {
  const l = state.last, up = state.stageUp, el = $('report'), row = (k) => `<tr><td>${NAMES[k]}</td><td class="${COSTS.includes(k) ? 'neg' : ''}">${money(COSTS.includes(k) ? -l[k] : l[k])}</td></tr>`;
  const rep = Math.round(state.reputation) - Math.round(l.was), bad = l.notes.filter((n) => !n.good), good = l.notes.filter((n) => n.good), why = [...bad.slice(0, good.length ? 2 : 3), ...good.slice(0, 1)];
  ui.notes = { r: why };
  const at = el.hidden ? 0 : el.scrollTop, over = state.season.day >= SEASON;
  const raised = (l.raised || []).map((k) => state.buildings.find((b) => b.type === k)).filter(Boolean);
  el.innerHTML = `${l.legend ? '<div class="up gold"><h2>Home of the Games</h2><p>It began with one chair and two runs. Now the flame burns in your village, and people cross oceans to ski here. That’s the whole story, and the mountain is still yours to shape.</p></div>' : ''}${eventResult(l.show)}${up ? `<div class="up"><h2>You’re a ${STAGES[state.stage].name.toLowerCase()} now</h2><p>Investors put in ${money(up.grant)}. Unlocked: ${up.unlocks.toLowerCase()}.</p></div>` : ''}
  <h2>${l.profit >= 0 ? `You cleared ${money(l.profit)}` : `You lost ${money(-l.profit)}`}</h2>
  <p>${l.guests.toLocaleString('en-US')} guests, ${Math.round(l.mood)}% mood, ${Math.round(l.wait)} min average line.${l.nightGuests ? ` ${l.nightGuests.toLocaleString('en-US')} came for night skiing.` : ''} ${l.hurt ? `${l.hurt} hurt${l.left ? `, and nobody came for ${l.left}` : `, reached in about ${Math.max(1, Math.round(l.reply))} min`}.` : 'Nobody was hurt.'} Reputation ${rep === 0 ? 'held at' : rep > 0 ? `rose ${rep} to` : `fell ${-rep} to`} ${Math.round(state.reputation)}. ${l.groomed ? `The snowcats are grooming ${miles(l.groomed * 1000)} mi tonight.` : 'No snowcats are out tonight.'}</p>
  ${raised.map((b) => { const d = BUILDINGS[b.type]; return `<div class="up"><h2>${b.level > 2 ? `${d.name} is open` : `${d.name}: ${d.tiers[b.level - 1].toLowerCase()} finished`}</h2><p>${b.level > 2 ? `${d.note}.` : 'It’s ready for the next stage.'}</p>${siteActs(b)}</div>`; }).join('')}
  ${tomorrowHtml()}
  ${why.length ? `<h3>Why the day went this way</h3>${why.map((n, i) => noteHtml(n, i, 'r')).join('')}` : ''}
  <table><tbody>${Object.keys(NAMES).filter((k) => l[k] > 0).map(row).join('')}<tr class="sum"><td>Profit</td><td>${money(l.profit)}</td></tr></tbody></table>
  <button class="wide" data-do="morning">${over ? `Start winter ${state.season.no + 1}` : 'Open tomorrow morning'}</button>`;
  el.hidden = false; el.scrollTop = at;
}

let toastTimer;
export function toast(text) { $('toast').textContent = text; $('toast').classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('on'), 3200); }
