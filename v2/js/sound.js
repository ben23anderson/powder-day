// What you hear: wind, lifts, skiers, crowds, cars and the band, each louder the closer the view is to it.
import * as SYNTH from './synth.js';
import { state } from './resort.js';
import { clamp, heightAt } from './terrain.js';
import { PLAZA, LIFTS } from './data.js';
import { crowd } from './skiers.js';
import { condition } from './lenses.js';
import { live, standsFor } from './events.js';
import { ui, $ } from './ui.js';
import { view } from './scene.js';

const KEY = 'powder-day-sound', RATE = 24000, CLIPS = ['hiss', 'chatter', 'cheer', 'clank', 'cowbell', 'knock', 'door', 'car', 'band'];
const clips = {}, due = { clank: 0, car: 2, bell: 0 };
export const sound = { volume: 0.7, muted: false, ctx: null, now: {} };       // `now` is how loud each sound was last asked to be
let master, loops = null, wait = 0, joy = 0, seen = 0, wasOver = false;

/** @private A loop that keeps running, through a filter, to somewhere between the left and right ear. */
function loop(clip, type, freq, q = 0.7, speed = 1) {
  const { ctx } = sound, from = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain(), pan = ctx.createStereoPanner();
  from.buffer = clip; from.loop = true; from.playbackRate.value = speed;
  filter.type = type; filter.frequency.value = freq; filter.Q.value = q; gain.gain.value = 0;
  from.connect(filter).connect(gain).connect(pan).connect(master);
  from.start(0, Math.random() * clip.duration);
  return { filter, gain, pan };
}
/** @private */
function hum(freq) {
  const { ctx } = sound, gain = ctx.createGain(), pan = ctx.createStereoPanner(), low = ctx.createBiquadFilter();
  low.type = 'lowpass'; low.frequency.value = 420; gain.gain.value = 0;
  for (const [k, type, loud] of [[1, 'sawtooth', 0.35], [2.01, 'triangle', 0.5], [3.02, 'sine', 0.2]]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = freq * k; g.gain.value = loud; o.connect(g).connect(low); o.start(); }
  low.connect(gain).connect(pan).connect(master);
  return { gain, pan };
}
/** @private */
function once(name, loud, pan = 0, speed = 1) {
  if (!clips[name] || loud < 0.004) return;
  const { ctx } = sound, from = ctx.createBufferSource(), gain = ctx.createGain(), side = ctx.createStereoPanner();
  from.buffer = clips[name]; from.playbackRate.value = speed * (0.94 + Math.random() * 0.12); gain.gain.value = loud; side.pan.value = pan;
  from.connect(gain).connect(side).connect(master);
  from.start();
  sound.now[name] = loud;
}

/** @private Browsers only allow sound after a tap or a key. The clips are made one at a time, so nothing stutters. */
async function wake() {
  const { ctx } = sound;
  if (ctx) { if (ctx.state !== 'running' && !document.hidden) ctx.resume(); return; }
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  const c = sound.ctx = new Audio();
  master = c.createGain(); master.gain.value = 0;
  const limit = c.createDynamicsCompressor(); limit.threshold.value = -14; limit.ratio.value = 5;
  master.connect(limit).connect(c.destination);
  c.resume(); setVolume();
  for (const name of CLIPS) {
    await new Promise((go) => setTimeout(go, 40));
    const data = SYNTH[name](RATE), b = c.createBuffer(1, data.length, RATE);
    b.getChannelData(0).set(data); clips[name] = b;
  }
  loops = {
    wind: loop(clips.hiss, 'bandpass', 320, 0.9, 0.6), gust: loop(clips.hiss, 'bandpass', 900, 2.5, 0.8),
    carve: [0, 1, 2].map((i) => loop(clips.hiss, 'bandpass', 2600, 0.8, 0.9 + i * 0.1)), lift: [hum(58), hum(65)],
    chatter: loop(clips.chatter, 'lowpass', 2600), cheer: loop(clips.cheer, 'lowpass', 5000), band: loop(clips.band, 'lowpass', 6000),
    cat: loop(clips.hiss, 'lowpass', 110, 1.2, 0.7), motor: hum(41)
  };
}
/** @private */
function setVolume() { if (master) master.gain.setTargetAtTime(sound.muted ? 0 : sound.volume ** 1.5 * 1.9, sound.ctx.currentTime, 0.05); }
/** @private */
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ volume: sound.volume, muted: sound.muted })); } catch { /* it lasts until the page closes */ } };
export function volume(v) { sound.volume = v; sound.muted = v === 0; setVolume(); keep(); }
export function mute() { sound.muted = !sound.muted; if (!sound.muted && !sound.volume) sound.volume = 0.7; setVolume(); keep(); return sound.muted; }
export const heard = () => (sound.muted ? 0 : sound.volume);

export function setupSound() {
  try { Object.assign(sound, JSON.parse(localStorage.getItem(KEY))); } catch { /* start at the normal volume */ }
  for (const e of ['pointerup', 'touchend', 'keydown', 'click']) addEventListener(e, wake, { passive: true });
  document.addEventListener('visibilitychange', () => { if (sound.ctx) document.hidden ? sound.ctx.suspend() : sound.ctx.resume(); });
}
// Something was built.
export function thump() { if (sound.ctx) { once('knock', 0.5); setTimeout(() => once('knock', 0.4, 0, 1.15), 130); } }

// ------------------------------------------------------------ listening
/** @private How loud something is from here, and how far to one side. `reach` is where it falls to half. */
function from(x, z, reach, y = heightAt(x, z)) {
  const c = view.camera, dx = x - c.position.x, dy = y - c.position.y, dz = z - c.position.z, d = Math.hypot(dx, dy, dz) || 1, m = c.matrixWorld.elements;
  return { loud: 1 / (1 + (d / reach) ** 2), pan: clamp((dx * m[0] + dy * m[1] + dz * m[2]) / d, -1, 1) * 0.75, d };
}
/** @private */
function set(l, loud, pan = 0, name, ease = 0.15) {
  const t = sound.ctx.currentTime;
  l.gain.gain.setTargetAtTime(loud, t, ease); l.pan.pan.setTargetAtTime(pan, t, 0.15);
  if (name) sound.now[name] = loud;
}
/** @private The closest point on a lift's rope to the view. */
function nearRope(l) {
  const c = view.camera.position, k = clamp(((c.x - l.x0) * (l.x1 - l.x0) + (c.z - l.z0) * (l.z1 - l.z0)) / (l.len * l.len || 1), 0, 1);
  return from(l.x0 + (l.x1 - l.x0) * k, l.z0 + (l.z1 - l.z0) * k, 150);
}

// Several times a second is plenty: the sound card smooths what falls between. `cats` are the snowcats out tonight.
export function hear(dt, cats) {
  if (!loops || sound.ctx.state !== 'running' || (wait += dt) < 0.07) return;
  const step = wait, time = sound.ctx.currentTime, on = !state.night && !ui.skip && (ui.speed > 0 || $('help').open), quiet = on ? 1 : 0;
  wait = 0;
  // Wind, stronger up high and in a storm.
  const high = clamp((view.camera.position.y - 100) / 700, 0, 1), blow = (0.05 + high * 0.09) * (state.weather === 'snow' ? 1.8 : 1), gust = 0.5 + 0.5 * Math.sin(time * 0.31) * Math.sin(time * 0.13 + 1);
  set(loops.wind, blow * (0.6 + gust * 0.6), 0, 'wind', 0.6); set(loops.gust, blow * gust ** 2 * 0.3, Math.sin(time * 0.2) * 0.5, 'gust', 0.6);

  // The two nearest lifts, and a clank as each chair rolls over a tower.
  const lifts = state.lifts.filter((l) => l.open && l.chairs.length).map((l) => ({ l, ...nearRope(l) })).sort((a, b) => b.loud - a.loud);
  loops.lift.forEach((h, i) => set(h, lifts[i] && on ? lifts[i].loud * 0.16 : 0, lifts[i]?.pan, i ? '' : 'lift'));
  const near = lifts.find((q) => !LIFTS[q.l.type].surface);
  if (near && on && (due.clank -= step) < 0) {
    const def = LIFTS[near.l.type];
    due.clank = clamp((def.gap || 60) / def.speed / Math.max(1, ui.speed), 0.45, 5) * (0.9 + Math.random() * 0.2);
    once('clank', near.loud * 0.55, near.pan, def.cabin ? 0.7 : 1);
  }

  // The three nearest skiers. Edges bite hardest at the widest part of each turn, and worn snow sounds harder than powder.
  const c = view.camera.position, best = [];
  let square = 0, about = 0;
  for (const s of crowd.list) {
    if (s.mode === 'ski') {
      const d = (s.x - c.x) ** 2 + (s.y - c.y) ** 2 + (s.z - c.z) ** 2;
      if (d < 250000 && (best.length < 3 || d < best[2].d)) { best.push({ s, d }); best.sort((a, b) => a.d - b.d); best.length = Math.min(3, best.length); }
    } else if (s.mode !== 'ride') {
      if (Math.hypot(s.x - PLAZA.x, s.z - PLAZA.z) < PLAZA.r + 90) square++;
      if (Math.hypot(s.x - view.controls.target.x, s.z - view.controls.target.z) < 110) about++;
    }
  }
  loops.carve.forEach((v, i) => {
    const s = best[i]?.s;
    if (!s || !on) return set(v, 0, 0, i ? '' : 'carve');
    const p = from(s.x, s.z, 70, s.y), edge = Math.abs(Math.sin(ui.speed > 1 ? time * 3 + i * 2 : s.phase)), snow = condition(s.trail);
    v.filter.frequency.setTargetAtTime([1500, 2300, 2700, 3600][snow] || 2300, time, 0.1);
    set(v, p.loud * (0.08 + edge * edge * 0.42), p.pan, i ? '' : 'carve', 0.05);
  });

  // Talk in the village, or wherever people are standing about.
  const v1 = from(PLAZA.x, PLAZA.z, 300), v2 = from(view.controls.target.x, view.controls.target.z, 200), a = v1.loud * Math.min(1, Math.sqrt(square / 60)), b = v2.loud * Math.min(1, Math.sqrt(about / 60));
  set(loops.chatter, Math.max(a, b) * 0.9 * quiet, a > b ? v1.pan : v2.pan, 'chatter', 0.4);

  // The crowd at an event. Each finish sets them off, and the last one most of all.
  const v = state.event, there = v && on && live(), done = !!v?.over;
  if ((v?.board.length || 0) > seen) joy = Math.min(1.4, joy + 0.9);
  if (done && !wasOver) joy = 2.2;
  seen = v?.board.length || 0; wasOver = done;
  joy *= Math.exp(-step / 2.5);
  const at = !v ? null : v.trail ? standsFor(v.trail)[0] || { x: v.trail.line.at(-1)[0], z: v.trail.line.at(-1)[1] } : PLAZA, e = at && from(at.x, at.z, 320);
  set(loops.cheer, e && on && (there || joy > 0.05) ? e.loud * ((there ? 0.22 : 0) + joy * 0.6) : 0, e?.pan, 'cheer', 0.25);
  set(loops.band, there && v.kind === 'concert' ? e.loud * 0.8 : 0, e?.pan, 'band', 0.4);
  if (e) loops.band.filter.frequency.setTargetAtTime(clamp(7000 * e.loud, 350, 7000), time, 0.3);       // only the bass carries far
  if (there && v.trail && v.kind !== 'torch' && (due.bell -= step) < 0) { due.bell = 0.16 + Math.random() * (joy > 0.4 ? 0.25 : 1.6); once('cowbell', e.loud * 0.3, e.pan, 0.85 + Math.random() * 0.4); }

  // Cars come and go, mostly first thing and at the end of the day.
  const lots = state.buildings.filter((q) => q.type === 'parking'), h = state.hour;
  if (lots.length && on && view.cars.count && (due.car -= step) < 0) {
    const p = lots.map((q) => from(q.x, q.z, 260)).sort((q, r) => r.loud - q.loud)[0];
    due.car = (h < 11 || h > 15.4 ? 1.8 : 6) * (0.6 + Math.random());
    if (Math.random() < 0.65) once('car', p.loud * 0.9, p.pan, 0.85 + Math.random() * 0.35); else once('door', p.loud * 0.6, p.pan);
  }

  // Snowcats at night.
  const cat = state.night ? cats.map((q) => from(q.m.position.x, q.m.position.z, 240)).sort((q, r) => r.loud - q.loud)[0] : null;
  set(loops.cat, cat ? cat.loud * 0.5 : 0, cat?.pan, 'cat', 0.3); set(loops.motor, cat ? cat.loud * 0.3 : 0, cat?.pan, '', 0.3);
}
