// The help menu: keyboard shortcuts, and how quickly the view moves, turns and zooms.
import { $, ui } from './ui.js';
import { view } from './scene.js';
import { heard, volume } from './sound.js';

// What each key does, in the order the menu lists them. `keys` is what's printed; the letters themselves are matched in KEYS.
const LIST = [
  ['Tools', [['V', 'Select'], ['L', 'Lifts'], ['T', 'Runs'], ['B', 'Build'], ['P', 'Terrain park'], ['G', 'Trees'], ['M', 'Map views']]],
  ['Time', [['1 2 3', 'Normal, fast, fastest'], ['Space', 'Pause or resume'], ['N', 'Skip to evening, or open the next morning']]],
  ['Building', [['Enter', 'Build what you’ve placed'], ['Esc', 'Cancel, or open the menu'], [', .', 'Turn a building left or right'], ['Backspace', 'Take back the last point'], ['Z', 'Undo'], ['Shift Z', 'Redo']]],
  ['View', [['W A S D', 'Move. Arrow keys work too'], ['Q E', 'Turn'], ['R F', 'Tilt'], ['+ −', 'Zoom'], ['C', 'Face the mountain'], ['Home', 'See the whole mountain'], ['I', 'Show or hide the side panel'], ['J', 'Jump to today’s event'], ['U', 'Sound on or off'], ['H', 'Open or close this menu']]]
];
const TOOLS = { v: 'look', l: 'lift', t: 'trail', b: 'building', p: 'park', g: 'trees', m: 'views' }, SPEEDS = { 1: 1, 2: 3, 3: 8 };
const FEEL = [['pan', 'Moving', 'Dragging the ground, and W A S D'], ['turn', 'Turning and tilting', 'Right-drag, twisting two fingers, and Q E R F'], ['zoom', 'Zooming', 'Scroll wheel, trackpad, pinch, and +\u00a0−']];
const KEY = 'powder-day-v3-feel';
let before = null;                   // the speed to go back to when the menu closes

/** @private */
const word = (v) => (v === 1 ? 'Normal' : `${v.toFixed(1)}×`);
/** @private */
const slidersHtml = () => FEEL.map(([k, name, note]) => `<label><span>${name}<b id="feel_${k}">${word(view.controls.feel[k])}</b></span><small>${note}</small><input type="range" data-feel="${k}" min="0.3" max="2.5" step="0.1" value="${view.controls.feel[k]}"></label>`).join('');
/** @private */
function keep() { try { localStorage.setItem(KEY, JSON.stringify(view.controls.feel)); } catch { /* private browsing: it lasts until the page closes */ } }

/** @private */
const loudWord = () => (heard() ? `${Math.round(heard() * 100)}%` : 'Off');

export function openHelp() {
  const el = $('help');
  if (el.open) return el.close();
  el.innerHTML = `<div class="price"><h2>Controls and sound</h2><button class="x" data-do="help" aria-label="Close">×</button></div>
    <h3>Sound</h3><div class="feel"><label><span>Volume<b id="loud">${loudWord()}</b></span><small>Zoom in to hear what’s going on</small><input type="range" data-sound min="0" max="1" step="0.05" value="${heard()}"></label></div>
    <h3>Sensitivity</h3><div class="feel">${slidersHtml()}</div><button class="wide quiet" data-do="resetFeel">Back to normal</button>
    <h3>Keyboard shortcuts</h3><div class="keys">${LIST.map(([title, rows]) => `<section><b>${title}</b><dl>${rows.map(([keys, what]) => `<div><dt>${keys.split(' ').map((k) => `<kbd>${k}</kbd>`).join('')}</dt><dd>${what}</dd></div>`).join('')}</dl></section>`).join('')}</div>`;
  before = ui.speed; ui.speed = 0; ui.skip = false;
  view.controls.held.clear();
  el.showModal(); el.scrollTop = 0;
}
export function resetFeel() { Object.assign(view.controls.feel, { pan: 1, turn: 1, zoom: 1 }); keep(); document.querySelector('#help .feel').innerHTML = slidersHtml(); }

export function setupHelp(act, drawSpeed) {
  try { Object.assign(view.controls.feel, JSON.parse(localStorage.getItem(KEY))); } catch { /* keep the normal feel */ }
  const el = $('help');
  el.addEventListener('close', () => { ui.speed = before; drawSpeed(); });
  el.addEventListener('click', (e) => { if (e.target === el) el.close(); });       // a click outside the card
  el.addEventListener('input', (e) => { if ('sound' in e.target.dataset) { volume(+e.target.value); $('loud').textContent = loudWord(); } const k = e.target.dataset.feel; if (k) { view.controls.feel[k] = +e.target.value; $(`feel_${k}`).textContent = word(+e.target.value); keep(); } });
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || /intro|picking/.test(document.body.className) || (e.target.tagName === 'INPUT' && e.target.type === 'text')) return;
    const k = e.key.toLowerCase(), turn = { ',': 1, '.': -1 }[k];
    if (k === '?' || k === 'h') { if (!e.repeat) openHelp(); return; }
    if (el.open) return;
    if (turn && (ui.tool === 'building' || ui.pick?.kind === 'buildings')) return act.turn(turn);
    if (e.repeat) return;
    if (TOOLS[k]) act.tool(TOOLS[k]);
    else if (SPEEDS[k]) act.speed(SPEEDS[k]);
    else if (k === 'n') { if ($('report').hidden) act.speed('skip'); else act.morning(); }
    else if (k === 'z') { if (e.shiftKey) act.redo(); else act.undo(); }
    else if (k === 'c') act.north();
    else if (k === 'j') act.watch();
    else if (k === 'i') act.fold();
    else if (k === 'u') act.mute();
  });
}
