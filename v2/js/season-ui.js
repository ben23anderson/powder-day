// Screens for the season: calendar and events, stars and trophies, tomorrow's decision, the winter recap and the first steps.
import { state } from './resort.js';
import { $, ui, money } from './ui.js';
import { SEASON, EVENTS, PERKS, freeDays, bookedOn, ready, live, medal, perkChoices, stars, starParts, troubleText } from './events.js';
import { STAGES } from './data.js';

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
const needsHtml = (k) => `<ul class="needs">${EVENTS[k].needs().map((n) => `<li class="${n.done ? 'yes' : ''}">${n.name}${n.done || (n.need === 1 && !n.have) ? '' : `<small>You have ${n.have.toLocaleString('en-US')}${n.unit}</small>`}</li>`).join('')}</ul>`;

/** @private */
function eventHtml(k) {
  const e = EVENTS[k], shut = e.stage > state.stage, b = state.season.booked.find((q) => q.key === k), ok = ready(k), days = shut || b ? [] : freeDays(k), open = ui.event === k;
  const won = state.trophies.filter((t) => t.key === k).sort((p, q) => q.score - p.score)[0], waiting = b && state.season.day < b.day;
  const note = shut ? `At ${STAGES[e.stage].name.toLowerCase()}` : b ? (b.off ? 'Called off' : waiting ? `Booked for ${weekday(b.day, true)}` : state.season.day < b.day + e.days ? 'On now' : 'Done this winter') : ok ? (days.length ? 'Ready to book' : 'No free days left this winter') : `${e.needs().filter((n) => n.done).length} of ${e.needs().length} ready`;
  return `<div class="event ${e.title ? 'title' : ''} ${open ? 'open' : ''}"><button class="go" data-do="event" data-v="${k}" aria-expanded="${open}"><span>${e.name}${won ? ` <em>${medal(won.score)}</em>` : ''}</span><small class="${ok && !shut && !b ? 'good' : ''}">${note}</small></button>
    ${open ? `<p>${e.note} ${e.days > 1 ? `${e.days} days. ` : ''}Costs ${money(e.cost)} to host. Sponsors pay up to ${money(Math.round(e.purse * 1.1))} for a great show, and it brings bigger crowds.${e.venue(0) && e.kind !== 'torch' ? ` ${e.venue(0).name} closes to guests while it’s on.` : ''}</p>${needsHtml(k)}
    ${!shut && !b && ok && days.length ? `<p>${state.cash < e.cost ? 'You can’t afford it yet.' : 'Pick a day:'}</p><div class="acts">${days.map((d) => `<button data-do="book" data-v="${d}" data-k="${k}" ${state.cash < e.cost ? 'disabled' : ''}>${weekday(d)}</button>`).join('')}</div>` : ''}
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
export function seasonHtml() {
  return `<h3>Winter bonuses</h3><p>${state.perks.length ? state.perks.map((k) => PERKS[k].name).join(', ') : `You pick one when this winter ends, after day ${SEASON}.`}</p>
    <h3>Trouble</h3><p>Now and then wind, a storm or a worn lift needs a decision. You always hear the evening before.</p><button class="wide quiet" data-do="calm" aria-pressed="${!!state.calm}">${state.calm ? 'Calm mountain is on. Turn trouble back on' : 'Switch to a calm mountain'}</button>`;
}

// The parts of the evening report that look ahead: the event just held, what tomorrow brings, or the end of the winter.
export function eventResult(r) {
  return r ? `<div class="up ${r.score >= 80 ? 'gold' : ''}"><h2>${r.name}${r.days > 1 && !r.last ? `, day ${r.leg}` : `: ${medal(r.score)}`}</h2><p>${r.win ? `${r.win} won with ${r.by}. ` : ''}The show scored ${r.score} out of 100. Sponsors paid ${money(r.pay)}.</p></div>` : '';
}
export function tomorrowHtml() {
  if (state.season.day >= SEASON) {
    const s = state.season;
    return `<div class="up"><h2>Winter ${s.no} is over</h2><p>${s.guests.toLocaleString('en-US')} guests, ${money(s.profit)} cleared, best day ${money(s.best)}. You finish on ${stars()} stars${state.trophies.some((t) => t.season === s.no) ? ` with ${state.trophies.filter((t) => t.season === s.no).length} new ${state.trophies.filter((t) => t.season === s.no).length === 1 ? 'trophy' : 'trophies'}` : ''}.</p></div>
      <h3>Pick a bonus to keep for good</h3><div class="picks">${perkChoices().map((k) => `<button data-do="perk" data-v="${k}" class="${ui.perk === k ? 'on' : ''}" aria-pressed="${ui.perk === k}">${PERKS[k].name}<small>${PERKS[k].note}</small></button>`).join('')}</div>`;
  }
  const b = bookedOn(state.season.day + 1), q = state.trouble && troubleText(), sky = { clear: 'Clear', cloud: 'Cloudy', snow: 'Snow' }[state.tomorrow];
  return `<h3>Tomorrow, ${weekday(state.season.day + 1, true)}</h3><p>${sky} in the forecast.${b && !b.off ? ` ${EVENTS[b.key].name} day.${ready(b.key) ? ' Everything is ready.' : ''}` : ''}</p>${b && !b.off && !ready(b.key) ? `<p class="bad">You’re not ready. Open the Events tab in the morning view to see what’s missing before it starts.</p>` : ''}
    ${q ? `<div class="trouble"><b>${q.title}</b><p>${q.text}</p><div class="picks">${q.picks.map(([k, n]) => `<button data-do="settle" data-v="${k}" class="${state.trouble.choice === k ? 'on' : ''}" aria-pressed="${state.trouble.choice === k}">${n}</button>`).join('')}</div></div>` : ''}`;
}

// The strip under the top bar while an event is on, or on the morning of one.
export function drawBanner() {
  const v = state.event, el = $('event'), show = !!v && !state.night && !document.body.classList.contains('intro');
  el.hidden = !show;
  if (!show) return;
  const e = v.e, done = state.hour >= e.to, lead = v.board[0], at = (h) => `${((Math.floor(h) + 11) % 12) + 1}${h % 1 ? ':30' : ''} ${h < 12 ? 'AM' : 'PM'}`;
  const html = `<div><b>${e.name}</b><span>${done ? (lead ? `${lead.name} won with ${lead.text}` : 'What a show') : live() ? (v.field && v.kind !== 'torch' ? `On course: ${v.now || 'getting ready'}${lead ? `. Leader: ${lead.name}, ${lead.text}` : ''}` : 'On now') : `Starts at ${at(e.from)}`}</span></div><button data-do="watch">Watch</button>`;
  if (el.innerHTML !== html) el.innerHTML = html;
}

// ------------------------------------------------------------ first steps
const STEPS = [
  { title: 'Look around', text: matchMedia('(pointer:coarse)').matches ? 'Drag to move. Pinch to zoom, twist two fingers to turn, and slide two fingers up or down to tilt.' : 'Drag to move and scroll to zoom. Drag with the right button to turn. W, A, S, D, Q and E work too.', done: () => ui.moved > 2 },
  { title: 'Cut a new trail', text: 'Tap Trail, then the top of Old Timer. Tap your way down to the bottom and press Cut it.', tool: 'trail', done: (g) => state.trails.length > g.trails },
  { title: 'Get it groomed', text: 'Tap Build, then Crews, and place a snowcat shed near your runs. Then buy it a snowcat.', tool: 'building', done: () => state.buildings.some((b) => b.type === 'shed' && b.cats) },
  { title: 'Hear your guests', text: 'Open the Guests tab to see what people want most.', tab: 'guests', done: () => ui.tab === 'guests' && (innerWidth > 860 || document.body.classList.contains('panel')) },
  { title: 'Plan something fun', text: 'Open the Events tab and tap Town ski race to see what it takes to host one.', tab: 'events', done: () => ui.tab === 'events' && !!ui.event && (innerWidth > 860 || document.body.classList.contains('panel')) }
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
  const mark = s.tool ? `#dock [data-v="${s.tool}"]` : s.tab ? (innerWidth <= 860 ? '#panelBtn' : `#tabs [data-v="${s.tab}"]`) : '';
  if (mark && ui.tool === 'look') document.querySelector(mark)?.classList.add('hint');
}
