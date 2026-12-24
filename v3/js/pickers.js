// Building your own lift from its parts, choosing the kind of run, and the card for something guests are asking for.
import { state } from './resort.js';
import { BODIES, bodyOf, LIFTS, EXTRAS, PAINTS, STAGES, canHave, capacity } from './data.js';
import { RUNS } from './runs.js';
import { money, ui } from './ui.js';

// The lift being put together. `type` is worked out from its parts.
export const fresh = () => ({ type: 'double', paint: 'spruce' });

/** @private */
const shut = (type) => LIFTS[type].stage > state.stage;
/** @private One choice. `delta` is what it costs from what is there now, on a lift that's already built. */
const option = (act, v, name, on, note = '', off = false) => `<button data-do="${act}" data-v="${v}" class="${on ? 'on' : ''}" aria-pressed="${on}" ${off ? 'disabled' : ''}>${name}${note ? `<small>${note}</small>` : ''}</button>`;
/** @private */
const more = (n) => `${n > 0 ? '+' : ''}${money(n)}`;

// The parts of a lift, for one being planned or one already running. `price(type)` gives the change in cost for one that is built.
export function liftParts(l, price, fits = () => true) {
  const body = bodyOf(l.type), d = LIFTS[l.type], all = Object.keys(LIFTS), slow = !d.slow, note = (k) => (shut(k) ? STAGES[LIFTS[k].stage].name : price && k !== l.type ? more(price(k)) : '');
  const speedy = (k) => (slow ? k : LIFTS[k].swift || k);
  const kinds = all.filter((k) => bodyOf(k) === body && !LIFTS[k].slow && fits(k)), swift = d.slow || d.swift;
  const bodies = Object.entries(BODIES).filter(([b]) => (price ? all.some((k) => bodyOf(k) === b && fits(k)) && (b === 'link') === (body === 'link') : true));
  const start = (b) => all.find((k) => bodyOf(k) === b && !LIFTS[k].slow && fits(k));
  return `<div class="kit"><div class="seg">${bodies.map(([b, n]) => option('part', start(b), n, b === body, '', shut(start(b)) && b !== body)).join('')}</div>
    ${kinds.length > 1 ? `<div class="seg">${kinds.map((k) => { const to = shut(speedy(k)) ? k : speedy(k); return option('part', to, body === 'chair' || body === 'gondola' ? `${LIFTS[k].seats} seats` : LIFTS[k].name, to === l.type, note(to), shut(to)); }).join('')}</div>` : ''}
    ${swift ? `<div class="seg">${option('part', slow ? l.type : d.slow, 'Slow and cheap', slow, slow ? '' : note(d.slow))}${option('part', slow ? d.swift : l.type, 'High-speed', !slow, slow ? note(d.swift) : '', slow && shut(d.swift))}</div>` : ''}
    ${!ui.extras ? '' : canHave(l.type) ? `<div class="seg">${Object.entries(EXTRAS).map(([k, e]) => option('extra', k, e.name, !!l[k], price ? '' : money(e.cost))).join('')}</div>` : ''}
    ${!ui.extras || d.surface ? '' : `<div class="paints" role="group" aria-label="Paint">${Object.entries(PAINTS).map(([k, c]) => `<button data-do="paint" data-v="${k}" class="${(l.paint || 'spruce') === k ? 'on' : ''}" aria-label="${k}" aria-pressed="${(l.paint || 'spruce') === k}"><i style="background:${c}"></i></button>`).join('')}</div>`}</div>`;
}
// What the lift does and costs, in one line.
export function liftFigures(l) {
  const d = LIFTS[l.type], add = Object.entries(EXTRAS).filter(([k]) => l[k] && canHave(l.type)), base = d.cost + add.reduce((n, [, e]) => n + e.cost, 0), perM = d.perM + add.reduce((n, [, e]) => n + e.perM, 0);
  return `<b>${d.name}</b> carries ${capacity(l.type, l).toLocaleString('en-US')} guests an hour. ${money(base)} plus ${money(perM * 100)} per 330 ft, and ${money(d.run)} a day to run.${ui.extras && d.note ? ` ${d.note}.` : ''}${ui.extras && add.length ? ` ${add.map(([, e]) => e.note).join('. ')}.` : ''}`;
}

// The kinds of run and their widths, with what each costs from here for a run that is already cut.
export function runParts(style = 'open', width, price) {
  const cost = (n) => (Math.abs(n) < 1 ? '' : more(n));
  return `<div class="kinds slim">${Object.entries(RUNS).map(([k, r]) => option('run', k, r.name, k === style, price && k !== style ? cost(price(k, r.widths[0][0])) || 'Same price' : r.note, !!price && k === style)).join('')}</div>
    <div class="seg">${RUNS[style].widths.slice().sort((a, b) => a[0] - b[0]).map(([w, n]) => option(price ? 'upgrade' : 'kind', w, n, w === width, price && w !== width ? cost(price(style, w)) : `${Math.round(w * 3.281)} ft`)).join('')}</div>`;
}

// ------------------------------------------------------------ what guests are asking for
// Which tool puts each thing right: a tool, a group of buildings and a kind.
const HELP = {
  line: [['Build another lift', 'lift']], seats: [['Build somewhere to eat', 'building', 'food']], food: [['Build somewhere to eat', 'building', 'food']], learn: [['Draw a learning area', 'building', 'area', 'learn'], ['Build a ski school', 'building', 'base', 'school']],
  path: [['Draw a path', 'building', 'path']], far: [['Build a shuttle stop', 'building', 'base', 'shuttle'], ['Build a link lift', 'lift', 'cabriolet']], rough: [['Build a snowcat shed', 'building', 'crew', 'shed']], worn: [['Cut another run', 'trail']], hurt: [['Build a patrol hut', 'building', 'crew', 'patrol']],
  hard: [['Cut an easier run', 'trail']], packed: [['Cut another run', 'trail']], merge: [], idle: [['Build something fun', 'building', 'fun']], walk: [['Place a ski rack', 'building', 'base', 'rack']], rack: [['Place a ski rack', 'building', 'base', 'rack']]
};
export const helpFor = (topic) => HELP[topic] || [];
export function askHtml(n) {
  const known = n.item && ['lifts', 'trails', 'buildings'].some((k) => state[k].includes(n.item));
  return `<div class="headline"><div><h2>${n.short}</h2><p class="facts">“${n.say}”${n.guests ? ` ${n.guests.toLocaleString('en-US')} guests today.` : ''}</p></div><button class="x" data-do="cancel" aria-label="Close">×</button></div>
    ${n.fix ? `<p class="facts">${n.fix}</p>` : ''}<div class="acts">${helpFor(n.topic).map(([name], i) => `<button class="${i ? '' : 'main'}" data-do="helpAsk" data-v="${i}">${name}</button>`).join('')}${known ? `<button data-do="pickAsk">Open ${n.item.name || 'it'}</button>` : ''}</div>`;
}
export function drawAsks(list) {
  ui.asks = list;
  const html = list.map((n, i) => `<button data-do="ask" data-v="${i}">${n.short}</button>`).join('');
  const el = document.getElementById('asks');
  if (el.innerHTML !== html) el.innerHTML = html;
}
