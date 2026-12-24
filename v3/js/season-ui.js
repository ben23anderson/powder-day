// Screens for the season: calendar and events, stars and trophies, tomorrow's decision, the winter recap and the first steps.
import { state, openTrails } from './resort.js';
import { $, ui, money } from './ui.js';
import { onFilm, nightReady, runsFor, hostRun, picked, wishes, liftsTo, SEASON, EVENTS, PERKS, freeDays, bookedOn, ready, live, medal, purseOf, planChoices, planFor, kindOn, openCall, stars, starParts, troubleText } from './events.js';
import { STAGES } from './data.js';
import { wornTomorrow, hirePrice } from './economy.js';
import { summerHtml, aimText } from './summer.js';
import { windHold, windWord, steepGround } from './weather.js';

const DAY = 864e5, dayDate = (d) => new Date(state.date.getTime() + (d - state.season.day) * DAY), weekday = (d, long) => dayDate(d).toLocaleDateString('en-US', { weekday: long ? 'long' : 'short' });
/** @private */
const starsRow = (n) => `<span class="stars" role="img" aria-label="${n} of 5 stars"><i style="width:${n * 20}%"></i></span>`;

/** @private The winter at a glance. */
function calendarHtml() {
  return `<div class="cal">${Array.from({ length: SEASON }, (_, i) => i + 1).map((d) => {
    const b = bookedOn(d), busy = [0, 6].includes(dayDate(d).getDay());
    return `<span class="${d < state.season.day ? 'past' : d === state.season.day ? 'now' : ''} ${b ? 'set' : ''}"><b>${weekday(d)}</b><small>${b ? EVENTS[b.key].name : busy ? 'Busy' : d === state.season.day ? 'Today' : ''}</small></span>`;
  }).join('')}</div>`;
}
/** @private What an event asks for, ticked off. */
const needsHtml = (list, run) => `<ul class="needs">${list.map((n) => `<li class="${n.done ? 'yes' : ''}">${n.name}${(n.done && !run) || n.need === 1 || (n.need < 10 && n.done) ? '' : `<small>${run ? 'This run has' : 'You have'} ${n.have.toLocaleString('en-US')}${n.unit}</small>`}</li>`).join('')}</ul>`;

/** @private What a run is missing, in a few words. */
const short = (r) => (r.ok ? `Meets everything${r.asks.some((n) => n.unit === ' ft') ? `: ${r.asks.filter((n) => n.unit === ' ft').map((n) => `${n.have.toLocaleString('en-US')} ft ${n.name.endsWith('long') ? 'long' : 'of vertical'}`).join(', ')}` : r.asks[0].need > 1 ? `: scores ${r.asks[0].have}` : ''}` : `Missing: ${r.asks.filter((n) => !n.done).map((n) => `${n.name[0].toLowerCase()}${n.name.slice(1)}${n.need > 1 && n.have ? ` (has ${n.have.toLocaleString('en-US')})` : ''}`).join(', ')}`);
/** @private Where an event is held: the run, what it must have, and the others you could use instead. */
function runHtml(k, i) {
  const q = EVENTS[k].runs[i], all = runsFor(k, i), now = hostRun(k, i), at = all.find((r) => r.t === now), others = all.filter((r) => r !== at), id = `${k}:${i}`, open = ui.hosting === id, on = state.event?.b.key === k && !state.event.over;
  if (!at) return '<h4>Where it’s held</h4><p>Cut a run first.</p>';
  return `<h4>${q.as || 'Where it’s held'}</h4><div class="venue"><span><b>${now.name}</b><small>${picked(k, i) ? 'Your pick' : 'Best fit so far'}</small></span><button data-do="look" data-v="${state.trails.indexOf(now)}" data-k="trails">Show me</button></div>${needsHtml(at.asks, true)}${EVENTS[k].tv && onFilm(now) < 100 && !on ? `<button class="wide quiet" data-do="filmRun" data-v="${state.trails.indexOf(now)}">Cover ${now.name} with cameras</button>` : ''}
    ${on ? '<p>The event is on, so the run is set for today.</p>' : others.length ? `<button class="wide quiet" data-do="hosting" data-v="${id}" aria-expanded="${open}">${open ? 'Keep this run' : 'Choose another run'}</button>${open ? `<div class="picks">${others.map((r) => `<button data-do="host" data-v="${id}" data-k="${state.trails.indexOf(r.t)}">${r.t.name}<small class="${r.ok ? 'good' : ''}">${short(r)}</small></button>`).join('')}</div>` : ''}` : ''}`;
}
/** @private What makes an event score better, run by run, with a shortcut for the fence. */
function wishesHtml(k) {
  const e = EVENTS[k], runs = [...new Set((e.runs || []).map((_, i) => hostRun(k, i)))].filter(Boolean), all = wishes(k), each = runs.length ? all.length / runs.length : all.length;
  if (!e.lift || !runs.length) return needsHtml(all);
  return runs.map((t, i) => `${runs.length > 1 ? `<h4>${t.name}</h4>` : ''}${needsHtml(all.slice(i * each, (i + 1) * each))}${all.slice(i * each, (i + 1) * each).some((n) => n.name.includes('fence') && !n.done) ? `<button class="wide quiet" data-do="fenceRun" data-v="${state.trails.indexOf(t)}">Fence the finish of ${t.name}</button>` : ''}`).join('') + '<p>Find these under Build, in Event venue, Fan village and Athletes.</p>';
}
/** @private */
function eventHtml(k) {
  const e = EVENTS[k], shut = e.stage > state.stage, b = state.season.booked.filter((q) => q.key === k).pop(), ok = ready(k), days = shut ? [] : freeDays(k), open = ui.event === k;
  const won = state.trophies.filter((t) => t.key === k).sort((p, q) => q.score - p.score)[0], waiting = b && state.season.day < b.day;
  const note = shut ? `At ${STAGES[e.stage].name.toLowerCase()}` : b ? (b.off ? 'Called off' : waiting ? `Booked for ${weekday(b.day, true)}` : state.season.day < b.day + e.days ? 'On now' : days.length ? 'Try again for Silver' : 'Done this winter') : ok ? (days.length ? 'Ready to book' : 'No free days left this winter') : `${e.needs().filter((n) => n.done).length} of ${e.needs().length} ready`;
  return `<div class="event ${e.title ? 'title' : ''} ${open ? 'open' : ''}"><button class="go" data-do="event" data-v="${k}" aria-expanded="${open}"><span>${e.name}${won ? ` <em>${medal(won.score)}</em>` : ''}</span><small class="${ok && !shut && !b ? 'good' : ''}">${note}</small></button>
    ${open ? `<p>${e.note} ${e.days > 1 ? `${e.days} days. ` : ''}Costs ${money(e.cost)} to host. Sponsors pay up to ${money(Math.round(purseOf(k) * 1.1))} for a great show, and it brings bigger crowds.${e.venue(0) && e.kind !== 'torch' ? ` ${e.venue(0).name} closes to guests while it’s on.` : ''}</p>${(e.runs || []).map((_, i) => runHtml(k, i)).join('')}${e.resort ? `<h4>What the resort needs</h4>${needsHtml(e.resort())}` : ''}${e.fans ? `<p>It scores better with these. Not required.${e.lift ? ' Reserve the lift once a day is booked.' : ''}</p>${wishesHtml(k)}` : ''}
    ${!shut && ok && days.length ? `<p>${state.cash < e.cost ? 'You can’t afford it yet.' : 'Pick a day:'}</p><div class="acts">${days.map((d) => `<button data-do="book" data-v="${d}" data-k="${k}" ${state.cash < e.cost ? 'disabled' : ''}>${weekday(d)}</button>`).join('')}</div>` : ''}
    ${waiting && !ok ? '<p class="bad">Not ready. If it still isn’t on the morning, the event is called off and you lose half the cost.</p>' : ''}
    ${waiting ? `<div class="acts"><button class="danger" data-do="unbook" data-v="${k}">Cancel it, +${money(e.cost)}</button></div>` : ''}` : ''}</div>`;
}
export function eventsPage() {
  const small = Object.keys(EVENTS).filter((k) => !EVENTS[k].title), big = Object.keys(EVENTS).filter((k) => EVENTS[k].title);
  return `<h2>Winter ${state.season.no}, day ${state.season.day} of ${SEASON}</h2>${calendarHtml()}
    <h3>Titles to chase</h3>${big.map(eventHtml).join('')}<h3>Local events</h3>${small.map(eventHtml).join('')}
    <h3>Trophies</h3>${state.trophies.length ? state.trophies.map((t) => `<div class="row trophy"><span class="medal ${medal(t.score).toLowerCase()}"></span><span>${EVENTS[t.key].name}<small>${medal(t.score)}, winter ${t.season}</small></span></div>`).join('') : '<p>Host your first event to win one.</p>'}`;
}

export function starsHtml() {
  const n = stars(), parts = starParts(), weak = parts.slice().sort((a, b) => a.score - b.score)[0];
  return `<div class="price"><h2>${n} star resort</h2>${starsRow(n)}</div><p>${n >= 5 ? 'As good as it gets.' : `Holding you back: <b>${weak.name.toLowerCase()}</b>. ${weak.tip}`}</p>
    <div class="parts">${parts.map((p) => `<span>${p.name}</span><span class="bar"><i style="width:${Math.round(p.score * 100)}%"></i></span>`).join('')}</div>`;
}
/** @private This winter's goal, once there is one. */
function aimHtml() { const a = aimText(); return a ? `<h3>This winter’s goal</h3><div class="goal"><div><span>${a.name}</span><span>${money(a.pay)}</span></div><div class="bar"><i style="width:${Math.min(100, a.have / a.need * 100)}%"></i></div></div>` : ''; }
export function seasonHtml() {
  return `${aimHtml()}<h3>Winter bonuses</h3><p>${state.perks.length ? state.perks.map((k) => PERKS[k].name).join(', ') : `You pick one when this winter ends, after day ${SEASON}.`}</p>
    <h3>Trouble</h3><p>Now and then wind, a storm or a worn lift needs a decision. You always hear the evening before.</p><button class="wide quiet" data-do="calm" aria-pressed="${!!state.calm}">${state.calm ? 'Calm mountain is on. Turn trouble back on' : 'Switch to a calm mountain'}</button>`;
}

// The parts of the evening report that look ahead: the event just held, what tomorrow brings, or the end of the winter.
export function eventResult(r) {
  return r ? `<div class="up ${r.score >= 80 ? 'gold' : ''}"><h2>${r.name}${r.days > 1 && !r.last ? `, day ${r.leg}` : `: ${medal(r.score)}`}</h2><p>${r.win ? `${r.win} won with ${r.by}. ` : ''}The show scored ${r.score} out of 100. Sponsors paid ${money(r.pay)}${r.gate ? `, and ${r.seated.toLocaleString('en-US')} fans in your stands paid ${money(r.gate)}` : ''}${r.stalls ? `. Your stalls sold ${money(r.stalls)}` : ''}.</p><p>${r.parts.map((q) => `${q.name} ${q.got}/${q.most}`).join(', ')}.</p>${r.tip ? `<p><b>Next time:</b> ${r.tip}</p>` : ''}</div>` : '';
}
/** @private How to set up tomorrow's event. */
function planHtml(b) {
  const day = state.season.day + 1, now = planFor(b, day);
  return `<div class="trouble"><b>How should the crew set it up?</b><div class="picks">${planChoices(kindOn(b, day)).map(([k, n, note]) => `<button data-do="plan" data-v="${k}" class="${now === k ? 'on' : ''}" aria-pressed="${now === k}">${n}<small>${note}</small></button>`).join('')}</div>${liftPicks(b, day)}${nightPick(b, day)}</div>`;
}
/** @private Finals under the lights, once two floodlight towers stand beside the run. */
function nightPick(b, day) {
  const leg = day - b.day, run = EVENTS[b.key].venue(leg);
  if (!['race', 'park'].includes(kindOn(b, day)) || !nightReady(run)) return '';
  return `<b>Hold it after dark?</b><p>Your floodlight towers can light the run. Sponsors pay 15% more for a night show.</p><div class="picks"><button data-do="nights" data-v="${leg}" class="${b.nights?.[leg] ? 'on' : ''}" aria-pressed="${!!b.nights?.[leg]}">Night finals<small>${b.nights?.[leg] ? 'Starts at 4:35 PM' : 'By day, as usual'}</small></button></div>`;
}
/** @private Which lift to keep for athletes, for events that like one. */
function liftPicks(b, day) {
  const e = EVENTS[b.key], run = e.lift && e.venue(day - b.day), list = run ? liftsTo(run) : [];
  if (!list.length) return '';
  return `<b>Keep a lift for the athletes?</b><p>Guests use your other lifts while the event is on, so a quiet or spare one is best.</p><div class="picks">${list.map((l) => `<button data-do="reserve" data-v="${state.lifts.indexOf(l)}" class="${l.event ? 'on' : ''}" aria-pressed="${!!l.event}">${l.name}<small>${l.event ? 'Kept for the event' : 'Open to guests'}</small></button>`).join('')}</div>`;
}
/** @private Runs that will ski badly in the morning, with a way to save them tonight. */
function wornHtml() {
  const runs = wornTomorrow(), price = hirePrice(runs);
  if (!runs.length) return '';
  return `<div class="trouble"><b>${runs.length === 1 ? `${runs[0].name} is wearing out` : `${runs.length} runs are wearing out`}</b><p>${runs.length > 1 ? `${runs.slice(0, 3).map((t) => t.name).join(', ')}${runs.length > 3 ? ' and more' : ''}. ` : ''}No snowcat gets there tonight, so guests will find rough snow. Your own snowcat is cheaper over time.</p><div class="picks"><button data-do="hire" ${price > state.cash ? 'disabled' : ''}>Hire a snowcat tonight, ${money(price)}</button></div></div>`;
}
export function tomorrowHtml() {
  if (state.season.day >= SEASON) {
    return summerHtml();
  }
  const windy = state.calm ? [] : state.lifts.filter((l) => windHold(l, state.windNext));
  const b = bookedOn(state.season.day + 1), q = state.trouble && troubleText(), sky = { clear: 'Clear', cloud: 'Cloudy', snow: 'Snow' }[state.tomorrow];
  return `<h3>Tomorrow, ${weekday(state.season.day + 1, true)}</h3><p>${sky} in the forecast. ${windWord(state.windNext)}.${windy.length ? ` Wind will hold ${new Intl.ListFormat('en').format(windy.map((l) => l.name))} in the morning.` : ''}${state.weather === 'snow' && openTrails().some(steepGround) ? ' If more than 6 inches fall tonight, patrol opens bowls and chutes later in the morning. More patrollers open them sooner.' : ''}${b && !b.off ? ` ${EVENTS[b.key].name} day${EVENTS[b.key].runs ? ` on ${EVENTS[b.key].venue(state.season.day + 1 - b.day)?.name}` : ''}.${ready(b.key) ? ' Everything is ready.' : ''}` : ''}</p>${b && !b.off && !ready(b.key) ? `<p class="bad">Not ready yet. Still missing: ${EVENTS[b.key].needs().filter((n) => !n.done).map((n) => n.name.toLowerCase()).join(', ')}.${wornTomorrow().length ? ' Hiring a snowcat below may fix it.' : ''} If it isn’t fixed by morning, the event is called off and you lose half the cost.</p>` : ''}
    ${b && !b.off && ready(b.key) ? planHtml(b) : ''}${wornHtml()}
    ${q ? `<div class="trouble"><b>${q.title}</b><p>${q.text}</p><div class="picks">${q.picks.map(([k, n]) => `<button data-do="settle" data-v="${k}" class="${state.trouble.choice === k ? 'on' : ''}" aria-pressed="${state.trouble.choice === k}">${n}</button>`).join('')}</div></div>` : ''}`;
}

// One line for phones, where the calendar is out of sight: tomorrow's sky and the next event.
export function nextLine() {
  const b = state.season.booked.filter((q) => !q.off && q.day > state.season.day).sort((p, q) => p.day - q.day)[0], sky = `${{ clear: 'Clear', cloud: 'Cloudy', snow: 'Snow' }[state.tomorrow]}${state.windNext > 0.5 ? ', windy' : ''}`;
  return `Next: ${sky.toLowerCase()}${b ? `<br>${weekday(b.day)}: ${EVENTS[b.key].name}` : `<br>Day ${state.season.day} of ${SEASON}`}`;
}
// The strip under the top bar while an event is on, or on the morning of one.
export function drawBanner() {
  const v = state.event, el = $('event'), show = !!v && !state.night && !(v.over && state.hour > v.to + 1) && !document.body.classList.contains('intro');
  el.hidden = !show;
  if (!show) return;
  const e = v.e, done = !!v.over, lead = v.board[0], at = (h) => `${((Math.floor(h) + 11) % 12) + 1}${h % 1 ? `:${String(Math.round(h % 1 * 60 / 5) * 5).padStart(2, '0')}` : ''} ${h < 12 ? 'AM' : 'PM'}`;
  const call = openCall();
  el.classList.toggle('asks', !!call);
  const html = call ? `<div><b>${call.text}</b><span>${call.sign} What now?</span></div><div class="acts">${call.picks.map((n, i) => `<button data-do="answer" data-v="${i}">${n}</button>`).join('')}</div>` : `<div><b>${e.name}</b><span>${done ? (lead ? `${lead.name} won with ${lead.text}. The crowd is off to eat and shop` : 'What a show') : live() ? (v.field && v.kind !== 'torch' ? `On course: ${v.now || 'getting ready'}${lead ? `. Leader: ${lead.name}, ${lead.text}` : ''}` : 'On now') : `Starts at ${at(v.start)}`}</span></div>${done ? '' : '<button data-do="watch">Watch</button>'}`;
  if (el.innerHTML !== html) el.innerHTML = html;
}

// ------------------------------------------------------------ first steps
const shown = () => (innerWidth > 860 && !document.body.classList.contains('slim')) || document.body.classList.contains('panel'), has = (...types) => state.buildings.some((b) => types.includes(b.type));
const STEPS = [
  { title: 'Look around', text: matchMedia('(pointer:coarse)').matches ? 'Drag to move. Pinch to zoom, twist two fingers to turn, and slide two fingers up or down to tilt.' : 'Drag to move and scroll to zoom. Drag with the right button to turn. W, A, S, D, Q and E work too.', done: () => ui.moved > 2 },
  { title: 'Build your first lift', text: 'Tap Lift, then the snow by the village square, then a spot up the slope. A two-seat chair is plenty for now.', tool: 'lift', done: () => state.lifts.length > 0 },
  { title: 'Cut two ways down', text: 'Tap Run, then the top of your lift, then the bottom. The game suggests a line, and you can bend it. Then do it again.', tool: 'trail', done: () => openTrails().length > 1 },
  { title: 'Give guests somewhere to park', text: 'Tap Build and place a parking lot behind the square. The road reaches it by itself.', tool: 'building', done: () => has('parking') },
  { title: 'Warm them up', text: 'Tap Build and place a warming hut by the square. Hungry, cold guests go home early.', tool: 'building', done: () => has('lodge', 'cafe', 'restaurant') },
  { title: 'Draw a path', text: 'Tap Build, then Paths. Join the parking lot to the hut and the lift. Guests trudge slowly where there isn’t one.', tool: 'building', done: () => state.kept.length > 0 },
  { title: 'Open for the day', text: 'Press 1× and guests start to arrive.', at: '#speed [data-v="1"]', done: () => !state.waiting },
  { title: 'Get it groomed', text: 'Tap Build, then Crews, and place a snowcat shed near your runs. Then buy it a snowcat.', tool: 'building', done: () => state.buildings.some((b) => b.type === 'shed' && b.cats) },
  { title: 'Hear your guests', text: 'Open the Guests page to see what people want most.', tab: 'guests', done: () => ui.tab === 'guests' && shown() },
  { title: 'Plan something fun', text: 'Open the Events page and tap Town ski race to see what it takes to host one.', tab: 'events', done: () => ui.tab === 'events' && !!ui.event && shown() }
];
export function drawGuide() {
  const g = state.guide, el = $('guide');
  if (g && !state.night && g.step < STEPS.length && STEPS[g.step].done(g)) { g.step++; g.fresh = true; if (g.step === STEPS.length) state.guide = null; ui.finished = !state.guide; }
  const now = state.guide, s = now && STEPS[now.step], hide = !s || state.night || document.body.classList.contains('intro') || (innerWidth <= 860 && document.body.classList.contains('panel')) || !['look', s?.tool].includes(ui.tool);
  el.hidden = hide;
  document.querySelectorAll('.hint').forEach((q) => q.classList.remove('hint'));
  if (hide) return;
  const html = `<div><small>First steps, ${now.step + 1} of ${STEPS.length}</small><b>${s.title}</b><p>${s.text}</p></div><button data-do="skipGuide">Skip</button>`;
  if (el.innerHTML !== html) el.innerHTML = html;
  const mark = s.at || (s.tool ? `#dock [data-v="${s.tool}"]` : s.tab ? (innerWidth <= 860 ? '#panelBtn' : document.body.classList.contains('slim') ? '#fold' : `#tabs [data-v="${s.tab}"]`) : '');
  if (mark && ui.tool === 'look') document.querySelector(mark)?.classList.add('hint');
}
