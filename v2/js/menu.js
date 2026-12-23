// The main menu: carry on, saved resorts, and starting a new one by shaping a mountain and dropping the first lodge.
import { $, ui, money, toast } from './ui.js';
import { view, snapshot } from './scene.js';
import { state, save, rebuild, loadEmpty, loadResort } from './resort.js';
import { land, KINDS } from './terrain.js';
import { saves, newId, readSave, writeSave, setThumb, renameSave, deleteSave, copySave, parseSave, plain } from './saves.js';
import { baseProblem, foundVillage, suggestBase, offers, vertical } from './site.js';
import { ribbon, ring, wipe } from './draw.js';
import { STAGES, LAST, PLAZA } from './data.js';
import * as T from '../vendor/three.js';

const NAMES = ['Lodgepole Basin', 'Silver Fork', 'Tamarack', 'Blue Heron Mountain', 'Copper Hollow', 'Northwind', 'Larkspur', 'Timber Creek', 'Eagle Notch', 'Snowbell', 'Fox Meadow', 'Highline', 'Juniper Pass', 'Stillwater', 'Aspen Fork', 'Cold Spring'];
const SAMPLES = [['Season four', 'A busy ski area that has outgrown its lifts.', 1], ['Season ten', 'Five lifts, thirteen trails and the summit open.', 2]];
const LETTERS = { P: 'peak', T: 'twins', B: 'bowl', R: 'ridge' };
const SLIDERS = [['height', 'Height', 'Local hill', 'Big mountain'], ['steep', 'Slopes', 'Mellow', 'Steep'], ['trees', 'Trees', 'Open', 'Deep forest']];
const any = (list) => list[Math.floor(Math.random() * list.length)];
const seed = () => Math.floor(Math.random() * 36 ** 4);

let start, flyTo, draft, was = null, facts = '', turn = 0;
const mark = new T.Group();

export function setupMenu(fns) { ({ start, flyTo } = fns); view.scene.add(mark); }
export const inMenu = () => /\b(intro|picking)\b/.test(document.body.className);

// ------------------------------------------------------------ screens
/** @private */
const row = (act, name, note, cls = '') => `<button data-do="${act[0]}" data-v="${act[1] ?? ''}" class="${cls}">${name}${note ? `<small>${note}</small>` : ''}</button>`;
/** @private */
const about = (e) => `${STAGES[e.stage].name}, winter ${e.winter}, day ${e.day}. ${e.free ? 'Free build' : money(e.cash)}`;
/** @private The code that brings the same mountain back: its shape, three sliders and seed. */
const code = () => `${Object.keys(LETTERS).find((k) => LETTERS[k] === draft.kind)}${draft.height}${draft.steep}${draft.trees}-${draft.seed.toString(36).toUpperCase()}`;
/** @private */
const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 2 ? 'just now' : m < 60 ? `${m} minutes ago` : m < 1440 ? `${Math.round(m / 60)} hour${m < 90 ? '' : 's'} ago` : new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };

const SCREENS = {
  home() {
    const list = saves(), now = state.slot || ui.last, last = now ? list.find((e) => e.id === now) : list[0];
    return `<h1>Powder Day</h1><p>Every great ski town started with one lift. Pick a mountain and build yours.</p>
      <div class="starts">${last ? row(now ? ['closeMenu'] : ['open', last.id], now ? `Back to ${last.name}` : `Continue ${last.name}`, about(last), 'main') : ''}
      ${row(['screen', 'new'], 'New resort', 'Shape a mountain and choose where the first lodge goes.', last ? '' : 'main')}
      ${row(['screen', 'resorts'], 'Saved resorts', list.length ? `${list.length} saved in this browser` : 'Import one from a file or a code')}</div>
      <div class="pair">${row(['screen', 'samples'], 'Sample resorts', '', 'ghost')}${row(['help'], 'Controls and sound', '', 'ghost')}</div>`;
  },
  samples: () => `${head('Sample resorts')}<p>See Granite Ridge further along. Each opens as a new save, so your own resorts are safe.</p><div class="starts">${SAMPLES.map(([n, t, i]) => row(['sample', i], n, t)).join('')}</div>`,
  resorts() {
    const now = state.slot || ui.last;
    return `${head('Saved resorts')}<p>They save themselves in this browser as you play. Export one to keep a backup or move it to another device.</p>
      <div class="slots">${saves().map((e) => `<article>${e.thumb ? `<img src="${e.thumb}" alt="">` : '<i></i>'}<div><input type="text" value="${e.name}" maxlength="28" data-rename="${e.id}" aria-label="Resort name"><span>${about(e)}</span><span>${e.lifts} lift${e.lifts === 1 ? '' : 's'}, ${e.trails} trail${e.trails === 1 ? '' : 's'}. Saved ${ago(e.at)}</span></div>
        <div class="acts"><button class="go" data-do="${e.id === now ? 'closeMenu' : 'open'}" data-v="${e.id}">${e.id === now ? 'Back to it' : 'Open'}</button><button data-do="copyResort" data-v="${e.id}">Copy</button><button data-do="exportResort" data-v="${e.id}">Export</button><button data-do="deleteResort" data-v="${e.id}">${ui.sure === e.id ? 'Really delete?' : 'Delete'}</button></div></article>`).join('') || '<p>Nothing saved yet.</p>'}</div>
      <h3>Import a resort</h3><label class="file">Choose a file<input type="file" id="importFile" accept=".json,application/json"></label><input type="text" id="importCode" placeholder="Or paste a resort code and press Enter" aria-label="Resort code">`;
  },
  new() {
    const own = !!draft.kind;
    return `${head('New resort')}<label class="field">Name<input type="text" id="newName" maxlength="28" value="${draft.name}"></label>
      <h3>Mountain</h3><div class="acts">${Object.entries(KINDS).map(([k, n]) => pick('shape', k, n, draft.kind === k)).join('')}${pick('shape', '', 'Granite Ridge', !own)}</div>
      ${own ? `<div class="mix">${SLIDERS.map(([k, n, lo, hi]) => `<label><span>${n}</span><input type="range" min="0" max="9" step="1" value="${draft[k]}" data-land="${k}"><small><span>${lo}</span><span>${hi}</span></small></label>`).join('')}</div>
      <div class="pair"><button data-do="reshuffle" class="ghost">Another like this</button><button data-do="surprise" class="ghost">Surprise me</button></div>` : '<p>The original. It comes with one old chair and two runs, so you can open right away.</p>'}
      <div id="facts" role="status">${facts}</div>
      ${own ? `<label class="field">Mountain code<input type="text" id="landCode" maxlength="11" value="${code()}" spellcheck="false" autocapitalize="characters"></label>` : ''}
      <h3>Money</h3><div class="acts">${pick('mode', '', 'Career', !draft.free)}${pick('mode', 'free', 'Free build', draft.free)}</div><p>${draft.free ? 'Everything is unlocked and money never runs out.' : 'Start small. Finish each chapter’s goals to unlock more.'}</p>
      <div class="starts">${row([own ? 'choose' : 'granite'], own ? 'Choose your base' : 'Open Granite Ridge', own ? 'Next, pick where the first lodge goes.' : '', 'main')}</div>`;
  }
};
/** @private */
const head = (t) => `<button class="back" data-do="screen" data-v="home">‹ Menu</button><h2>${t}</h2>`;
/** @private */
const pick = (act, v, n, on) => `<button data-do="${act}" data-v="${v}" class="${on ? 'on' : ''}" aria-pressed="${on}">${n}</button>`;

export function drawMenu() { const top = $('intro').scrollTop; $('menu').innerHTML = SCREENS[ui.menu](); $('intro').scrollTop = top; }

// ------------------------------------------------------------ in and out
export function openMenu() {
  if (state.slot) { store(); setThumb(state.slot, snapshot()); was = { speed: ui.speed, pos: view.camera.position.clone(), at: view.controls.target.clone() }; }
  ui.speed = 0; ui.skip = false; ui.menu = 'home'; ui.sure = null;
  view.controls.held.clear();
  document.body.classList.add('intro');
  drawMenu(); $('intro').scrollTop = 0;
}
/** @private Save, and say so if the browser has no room left. */
export function store() { if (!save()) toast('This browser is out of space, so nothing new is being saved. Delete or export a resort from the menu.'); }

/** @private Show the mountain being designed behind the menu. It takes a second, so only the latest choice is drawn. */
async function preview() {
  const mine = ++turn;
  facts = 'Shaping the mountain…';
  if ($('facts')) $('facts').textContent = facts;
  await new Promise((r) => setTimeout(r, 160));
  if (mine !== turn || ui.menu !== 'new') return;
  ui.last ||= state.slot;
  ui.playing = false; ui.speed = 0; ui.pick = null;
  if (draft.kind) loadEmpty({ form: 2, kind: draft.kind, seed: draft.seed, height: draft.height / 9, steep: draft.steep / 9, trees: draft.trees / 9 }, draft.name, draft.free); else loadResort(0);
  view.preview(); state.hour = 11;              // the best light for looking round
  const mix = offers(), low = draft.kind ? suggestBase() : [PLAZA.x, PLAZA.z];
  draft.spot = low;
  facts = `<b>${land.peakName}</b>, ${Math.round(vertical(...low) * 3.281 / 10) * 10} ft of vertical<div class="split">${mix.map((n, i) => `<i style="flex:${n}" class="l${i}"></i>`).join('')}</div><span>● ${mix[0]}% easier</span><span>■ ${mix[1]}% intermediate</span><span>◆ ${mix[2]}% expert</span>`;
  if ($('facts')) $('facts').innerHTML = facts;
}

// ------------------------------------------------------------ dropping the first lodge
/** @private Try a spot. If it will do, the village appears there straight away. */
function tryBase(x, z) {
  const why = baseProblem(x, z);
  wipe(mark);
  if (why) mark.add(ribbon(ring({ x, z }, 85), 8, () => '#d93f12', 3));
  else { Object.assign(state, foundVillage(x, z)); rebuild(); view.shadowAge = 99; }
  drawPicker(why);
}
/** @private */
function drawPicker(why) {
  $('picker').innerHTML = `<div><b>Where should ${state.name} start?</b><p class="${why ? 'bad' : ''}">${why || 'Tap the mountain to move the lodge. It turns to face the slopes, and the road and parking follow.'}</p></div>
    <div class="acts"><button data-do="unchoose">Back</button><button data-do="suggest">Suggested spot</button><button class="go" data-do="found">Start here</button></div>`;
}
export const pickBase = (p) => tryBase(p.x, p.z);
/** @private */
function faceBase(dist, high = 0.45) { flyTo(PLAZA.x - 220 * Math.sin(PLAZA.rot), PLAZA.z - 220 * Math.cos(PLAZA.rot), dist, high, 0.12, PLAZA.rot); }

export const menuActs = {
  menu: openMenu,
  closeMenu() {
    if (!state.slot) return ui.last ? start(ui.last) : null;        // another mountain was being drawn, so load this one again
    document.body.classList.remove('intro'); ui.menu = null;
    if (was) { ui.speed = was.speed; view.camera.position.copy(was.pos); view.controls.target.copy(was.at); }
  },
  screen(v) {
    ui.menu = v; ui.sure = null;
    if (v === 'new' && !draft) { draft = { name: any(NAMES), free: false }; menuActs.surprise(); }
    drawMenu(); $('intro').scrollTop = 0;
    if (v === 'new' && state.slot !== null) preview();
  },
  open(v) { start(v); },
  sample(v) { start(+v); },
  granite() { start(0, { name: draft.name, free: draft.free }); draft = null; },
  mode(v) { draft.free = !!v; drawMenu(); },
  shape(v) { draft.kind = v || null; if (!v) draft.name = 'Granite Ridge'; else if (draft.name === 'Granite Ridge') draft.name = any(NAMES); drawMenu(); preview(); },
  reshuffle() { draft.seed = seed(); drawMenu(); preview(); },
  surprise() { Object.assign(draft, { kind: any(Object.keys(KINDS)), seed: seed(), height: 2 + Math.floor(Math.random() * 7), steep: 1 + Math.floor(Math.random() * 6), trees: 2 + Math.floor(Math.random() * 7) }); drawMenu(); preview(); },
  copyResort(v) { if (!copySave(v)) toast('This browser is out of space for another copy.'); drawMenu(); },
  deleteResort(v) {
    if (ui.sure !== v) { ui.sure = v; return drawMenu(); }
    ui.sure = null; deleteSave(v);
    if (state.slot === v) { state.slot = null; ui.playing = false; }
    if (ui.last === v) ui.last = null;
    drawMenu();
  },
  // A file where the browser allows it. Inside another page, downloads may be blocked, so copy the code instead.
  async exportResort(v) {
    const d = readSave(v), text = JSON.stringify(d);
    if (window.self === window.top) {
      const a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      a.href = url; a.download = `${d.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.powder-day.json`; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      return toast('Saved as a file.');
    }
    try { await navigator.clipboard.writeText(text); toast('Copied as a code. Paste it into “Import a resort” on another device.'); } catch { toast('This page can’t export here. Try the game in its own tab.'); }
  },
  choose() {
    if (!draft.spot || facts.startsWith('Shaping')) return toast('The mountain is still taking shape.');
    ui.menu = null; state.name = draft.name; state.free = draft.free;
    if (draft.free) Object.assign(state, { stage: LAST, cash: 1e9 }); else Object.assign(state, { stage: 0, cash: 215000 });
    document.body.classList.replace('intro', 'picking');
    tryBase(...draft.spot); faceBase(1150);
    $('picker').hidden = false;
  },
  suggest() { tryBase(...draft.spot); faceBase(1150); },
  unchoose() {
    wipe(mark); $('picker').hidden = true;
    Object.assign(state, { site: null, buildings: [] }); rebuild();
    document.body.classList.replace('picking', 'intro'); ui.menu = 'new'; drawMenu();
  },
  found() {
    wipe(mark); $('picker').hidden = true; document.body.classList.remove('picking'); draft = null;
    start();
  }
};

/** @private */
function takeIn(text) {
  const d = parseSave(text);
  if (!d) return toast('That isn’t a Powder Day resort.');
  if (!writeSave(newId(), d)) return toast('This browser is out of space for another resort.');
  toast(`${d.name} is in your saved resorts.`); drawMenu();
}
export function listenMenu() {
  $('intro').addEventListener('input', (e) => { if (e.target.id === 'newName') draft.name = plain(e.target.value).trim() || 'New resort'; });
  $('intro').addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.land) { draft[t.dataset.land] = +t.value; $('landCode').value = code(); preview(); }
    if (t.dataset.rename) { const n = plain(t.value).trim(); if (n) { renameSave(t.dataset.rename, n); if (state.slot === t.dataset.rename) { state.name = n; ui.renamed?.(); } } drawMenu(); }
    if (t.id === 'landCode') {
      const m = /^([PTBR])(\d)(\d)(\d)-([0-9A-Z]{1,5})$/.exec(t.value.trim().toUpperCase());
      if (m) { Object.assign(draft, { kind: LETTERS[m[1]], height: +m[2], steep: +m[3], trees: +m[4], seed: parseInt(m[5], 36) }); preview(); } else toast('That code doesn’t match a mountain.');
      drawMenu();
    }
    if (t.id === 'importFile' && t.files[0]) t.files[0].text().then(takeIn);
    if (t.id === 'importCode' && t.value.trim()) takeIn(t.value);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || $('help').open || !inMenu()) return;
    e.stopImmediatePropagation();
    if (document.body.classList.contains('picking')) menuActs.unchoose(); else if (ui.menu !== 'home') menuActs.screen('home'); else if (state.slot || ui.last) menuActs.closeMenu();
  }, true);
}
