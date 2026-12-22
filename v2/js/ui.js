// The panels: top bar, resort pages, build tray, follow card and the evening report.
import { state, openTrails, countOf } from './resort.js';
import { crowd, onHill, averageMood, FIG } from './skiers.js';
import { fairPrice, demand, goals, loanLimit, parkingCap, COSTS, DAY_SPEED } from './economy.js';
import { LIFTS, BUILDINGS, LEVELS, STAGES } from './data.js';

export const $ = (id) => document.getElementById(id);
export const ui = { tab: 'mountain', speed: 1, act: {} };   // main.js fills `act` with what buttons do

export const money = (v) => (v < 0 ? '−' : '') + '$' + (Math.abs(v) >= 1e6 ? (Math.abs(v) / 1e6).toFixed(2) + 'M' : Math.round(Math.abs(v)).toLocaleString('en-US'));
const feet = (m) => Math.round(m * 3.281).toLocaleString('en-US') + ' ft';
const SKY = { clear: 'Clear', cloud: 'Cloudy', snow: 'Snowing' };
const NAMES = { tickets: 'Lift tickets', food: 'Food and drink', lessons: 'Lessons and rentals', rooms: 'Hotel rooms', lifts: 'Running lifts', staff: 'Staff', grooming: 'Grooming', snow: 'Snowmaking', upkeep: 'Buildings', interest: 'Loan interest' };

export function clockText(h) { const m = Math.floor((h % 1) * 60); return `${((Math.floor(h) + 11) % 12) + 1}:${String(m - m % 5).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; }

export function drawTop() {
  $('stageName').textContent = STAGES[state.stage].name;
  $('hour').textContent = clockText(state.hour);
  $('date').textContent = `${state.date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}, ${SKY[state.weather].toLowerCase()}`;
  const mood = Math.round(averageMood());
  $('figures').innerHTML = [['Cash', money(state.cash)], ['On the hill', onHill().toLocaleString('en-US')], ['Guest mood', mood + '%'], ['Reputation', Math.round(state.reputation), 1], ['Snow base', Math.round(state.base) + ' in', 1]]
    .map(([k, v, extra]) => `<div${extra ? ' class="extra"' : ''}><dt>${k}</dt><dd>${v}</dd></div>`).join('');
}

export function drawSpeed() {
  $('speed').innerHTML = [[0, 'Ⅱ', 'Pause'], [1, '1×', 'Normal'], [3, '3×', 'Fast'], [8, '8×', 'Fastest']].map(([v, t, n]) => `<button data-do="speed" data-v="${v}" aria-label="${n}" class="${ui.speed === v ? 'on' : ''}">${t}</button>`).join('');
}

const PAGES = {
  mountain() {
    const line = (l) => { const w = l.queue.length / LIFTS[l.type].seats * LIFTS[l.type].gap / LIFTS[l.type].speed * DAY_SPEED * 60; return !l.open ? 'closed' : w < 1 ? 'no line' : `${Math.round(w)} min line`; };
    const dead = state.trails.filter((t) => t.dead).length;
    return `<h2>${openTrails().length} of ${state.trails.length} trails open</h2>
    <p>${Math.round(state.fresh)} in of new snow. ${SKY[state.tomorrow]} tomorrow.${dead ? ` ${dead} trail${dead > 1 ? 's lead' : ' leads'} nowhere yet.` : ''}</p>
    <h3>Lifts</h3>${state.lifts.map((l, i) => `<div class="row"><span class="sign">${l.type === 'gondola' ? '▣' : '⌶'}</span><button class="go" data-do="look" data-k="lifts" data-v="${i}">${l.name}<small>${LIFTS[l.type].name}, ${line(l)}</small></button><button class="pill ${l.open ? 'on' : 'shut'}" data-do="toggle" data-k="lifts" data-v="${i}">${l.open ? 'Open' : 'Closed'}</button></div>`).join('')}
    <h3>Trails</h3>${state.trails.map((t, i) => `<div class="row"><span class="sign" style="color:${LEVELS[t.level].color}" title="${LEVELS[t.level].name}">${LEVELS[t.level].sign}</span><button class="go" data-do="look" data-k="trails" data-v="${i}">${t.name}<small>${t.dead ? 'Doesn’t reach a lift' : `${feet(t.length)}, ${Math.round(t.steep * 100)}% steepest`}</small></button><span class="btns"><button class="pill ${t.groom ? 'on' : ''}" data-do="groom" data-v="${i}" aria-pressed="${t.groom}">Groom</button><button class="pill ${t.open ? 'on' : 'shut'}" data-do="toggle" data-k="trails" data-v="${i}">${t.open ? 'Open' : 'Closed'}</button></span></div>`).join('')}`;
  },
  money() {
    const fair = fairPrice(), t = state.today, l = state.last, net = (d) => Object.keys(NAMES).reduce((s, k) => s + (COSTS.includes(k) ? -d[k] : d[k]), 0);
    const step = [50000, 100000, 250000, 500000][state.stage];
    return `<div class="price"><h2>Day ticket</h2><b id="priceNow">$${state.price}</b></div>
    <input type="range" id="price" min="10" max="${Math.max(80, Math.round(fair * 1.9))}" value="${state.price}" aria-label="Day ticket price">
    <p id="priceNote">${priceNote()}</p>
    <h3>Profit and loss</h3>
    <table><thead><tr><th></th><th>Today</th><th>${l ? 'Yesterday' : ''}</th></tr></thead><tbody>${Object.entries(NAMES).filter(([k]) => t[k] > 0 || l?.[k] > 0).map(([k, n]) => `<tr><td>${n}</td><td class="${COSTS.includes(k) ? 'neg' : ''}">${COSTS.includes(k) ? money(-t[k]) : money(t[k])}</td><td class="${COSTS.includes(k) ? 'neg' : ''}">${l ? (COSTS.includes(k) ? money(-l[k]) : money(l[k])) : ''}</td></tr>`).join('')}
    <tr class="sum"><td>So far</td><td>${money(net(t))}</td><td>${l ? money(l.profit) : ''}</td></tr></tbody></table>
    <p>Staff, grooming, rooms and interest are settled at closing.</p>
    <h3>Snowmaking</h3><p>Adds about 2 in of base a night.</p>
    <button class="wide quiet" data-do="snow" aria-pressed="${state.snowmaking}">${state.snowmaking ? 'Guns are on. Turn off' : 'Turn the guns on tonight'}</button>
    <h3>Bank loan</h3><p>You owe ${money(state.debt)} of a ${money(loanLimit())} limit. Interest is ${money(state.debt * 0.0012)} a day.</p>
    <div class="pair"><button class="wide quiet" data-do="loan" data-v="${step}" ${state.debt + step > loanLimit() ? 'disabled' : ''}>Borrow ${money(step)}</button><button class="wide quiet" data-do="loan" data-v="${-step}" ${!state.debt || state.cash < Math.min(step, state.debt) ? 'disabled' : ''}>Repay ${money(Math.min(step, state.debt || step))}</button></div>`;
  },
  progress() {
    const s = STAGES[state.stage];
    return `<h2>${s.name}</h2><p>${s.story}</p>
    <div class="path">${STAGES.map((q, i) => `<span class="${i < state.stage ? 'past' : i === state.stage ? 'here' : ''}">${q.name}</span>`).join('')}</div>
    ${goals().map((g) => `<div class="goal ${g.done ? 'done' : ''}"><div><span>${g.name}</span><span>${g.done ? 'Done' : `${Math.max(0, Math.round(g.have)).toLocaleString('en-US')} / ${g.need.toLocaleString('en-US')}`}</span></div><div class="bar"><i style="width:${Math.min(100, Math.max(0, g.have / g.need * 100))}%"></i></div></div>`).join('')}
    ${s.unlocks ? `<h3>Next chapter unlocks</h3><p>${s.unlocks}, plus a ${money(s.grant)} investment.</p>` : ''}
    <h3>Capacity</h3><p>Parking for ${parkingCap().toLocaleString('en-US')} guests${countOf('hotel') ? ` and ${countOf('hotel') * 180} hotel rooms` : ''}.</p>
    <h3>See another chapter</h3><p>This replaces the resort you’re running.</p><div class="pair">${['Opening day', 'Season four', 'Season ten'].map((n, i) => `<button class="wide quiet" data-do="visit" data-v="${i}">${n}</button>`).join('')}</div>`;
  }
};

export function priceNote() {
  const fair = fairPrice(), r = state.price / fair, date = new Date(state.date.getTime() + 864e5);
  return `Guests think a day here is worth about $${fair}. ${r > 1.15 ? 'You’re charging more, and they notice.' : r < 0.8 ? 'You’re a bargain.' : 'Your price feels fair.'} Expect ${demand(state.price, state.tomorrow, date).toLocaleString('en-US')} guests tomorrow.`;
}

export function drawPanel() {
  $('tabs').innerHTML = [['mountain', 'Mountain'], ['money', 'Money'], ['progress', 'Progress']].map(([k, n]) => `<button role="tab" aria-selected="${ui.tab === k}" class="${ui.tab === k ? 'on' : ''}" data-do="tab" data-v="${k}">${n}</button>`).join('');
  $('page').innerHTML = PAGES[ui.tab]();
}

const ICON = {
  look: 'M12 3v18M3 12h18M12 3l-3 3m3-3 3 3M12 21l-3-3m3 3 3-3M3 12l3-3m-3 3 3 3M21 12l-3-3m3 3-3 3',
  lift: 'M3 8 21 3M12 5.5V11M7 11h10v5H7zM7 19h10', trail: 'M14 3c-6 3 4 6-2 9s-6 5-1 9M19 3c-5 4 4 6-1 10s-6 4-3 8', building: 'M3 12 12 4l9 8M6 10v10h12V10M10 20v-5h4v5',
  map: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14', follow: 'M12 8a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM8 13l4-3 4 3M12 10v5l-3 5M12 15l3 5M4 21l16-1'
};
export function drawDock() {
  $('dock').innerHTML = [['look', 'Look'], ['lift', 'Lift'], ['trail', 'Trail'], ['building', 'Building'], ['map', 'Map'], ['follow', 'Follow']]
    .map(([k, n]) => `<button data-do="tool" data-v="${k}" class="${ui.tool === k || (k === 'map' && ui.map) || (k === 'follow' && ui.follow) ? 'on' : ''} ${k === 'map' ? 'cut' : ''}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[k]}"/></svg>${n}</button>`).join('');
}

// The build tray. `tip` is live guidance: { text, bad, ok } where ok is the confirm button's label.
export function drawTray(tip) {
  const t = $('tray');
  t.hidden = ui.tool === 'look';
  if (t.hidden) return;
  const kinds = ui.tool === 'lift' ? Object.entries(LIFTS).map(([k, d]) => [k, d.name, `${money(d.cost)} + ${money(d.perM)}/m`, d.stage])
    : ui.tool === 'building' ? Object.entries(BUILDINGS).map(([k, d]) => [k, d.name, `${money(d.cost)}. ${d.note}`, d.stage])
      : [[26, 'Narrow', '26 m wide'], [36, 'Standard', '36 m wide'], [48, 'Boulevard', '48 m wide']];
  // Once you start placing, the choices fold away so they don't cover the hill.
  t.innerHTML = `<div class="kinds" ${tip.placing ? 'hidden' : ''}>${kinds.map(([k, n, note, st]) => `<button data-do="kind" data-v="${k}" class="${String(ui.kind) === String(k) ? 'on' : ''}" ${st > state.stage ? 'disabled' : ''}>${n}<small>${st > state.stage ? `Unlocks at ${STAGES[st].name}` : note}</small></button>`).join('')}</div>
  <div class="tip"><p id="tip" class="${tip.bad ? 'bad' : ''}">${tip.text}</p>${tip.ok ? `<button class="wide" data-do="confirm" ${tip.bad ? 'disabled' : ''}>${tip.ok}</button>` : ''}<button class="wide quiet" data-do="cancel">Cancel</button></div>`;
}

export function drawFollow() {
  const s = ui.follow, el = $('follow');
  el.hidden = !s;
  if (!s) return;
  const doing = { queue: `In line at ${s.lift?.name}`, ride: `Riding ${s.lift?.name}`, ski: `Skiing ${s.trail?.name}`, inside: 'Inside, warming up', move: s.leaving ? 'Heading to the car' : 'On the move', gone: 'Gone home' }[s.mode];
  el.innerHTML = `<h2>${s.name}</h2><p>${['Beginner', 'Intermediate', 'Expert'][s.skill]}, ${s.runs} run${s.runs === 1 ? '' : 's'} today</p><q>${s.thought}</q><p>${doing}. Mood ${Math.round(s.mood)}%.</p><button class="wide quiet" style="margin-top:10px" data-do="unfollow">Stop following</button>`;
}

export function drawReport() {
  const l = state.last, up = state.stageUp, el = $('report'), row = (k) => `<tr><td>${NAMES[k]}</td><td class="${COSTS.includes(k) ? 'neg' : ''}">${money(COSTS.includes(k) ? -l[k] : l[k])}</td></tr>`;
  const rep = Math.round(state.reputation) - Math.round(l.was);
  el.innerHTML = `${up ? `<div class="up"><h2>You’re a ${STAGES[state.stage].name.toLowerCase()} now</h2><p>Investors put in ${money(up.grant)}. Unlocked: ${up.unlocks.toLowerCase()}.</p></div>` : ''}
  <h2>${l.profit >= 0 ? `You cleared ${money(l.profit)}` : `You lost ${money(-l.profit)}`}</h2>
  <p>${l.guests.toLocaleString('en-US')} guests, ${Math.round(l.mood)}% mood, ${Math.round(l.wait)} min average line. Reputation ${rep === 0 ? 'held at' : rep > 0 ? `rose ${rep} to` : `fell ${-rep} to`} ${Math.round(state.reputation)}. The snowcats are out now.</p>
  <table><tbody>${Object.keys(NAMES).filter((k) => l[k] > 0).map(row).join('')}<tr class="sum"><td>Profit</td><td>${money(l.profit)}</td></tr></tbody></table>
  <button class="wide" data-do="morning">Open tomorrow morning</button>`;
  el.hidden = false;
}

let toastTimer;
export function toast(text) { $('toast').textContent = text; $('toast').classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('on'), 3200); }
