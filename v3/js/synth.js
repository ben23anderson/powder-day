// Every sound in the game, worked out from scratch as samples, so there are no recordings to download.
// Each function takes a sample rate and returns one clip. The loops join up without a click.

/** @private Repeatable random numbers, so a clip is the same every time. */
const dice = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
/** @private A ringing filter tuned to one pitch: the shape of a mouth, or a piece of metal. */
function ring(freq, width, rate) {
  const r = Math.exp(-Math.PI * width / rate), a = 2 * r * Math.cos(2 * Math.PI * freq / rate), b = -r * r, g = (1 - r) * 1.6;
  let y1 = 0, y2 = 0;
  return (x) => { const y = x * g + a * y1 + b * y2; y2 = y1; y1 = y; return y; };
}
/** @private Bring a clip to an even loudness. */
function level(out, loud) {
  let sum = 0, top = 0;
  for (const v of out) sum += v * v;
  const k = loud / Math.sqrt(sum / out.length || 1);
  for (let i = 0; i < out.length; i++) { out[i] *= k; top = Math.max(top, Math.abs(out[i])); }
  if (top > 0.95) for (let i = 0; i < out.length; i++) out[i] *= 0.95 / top;
  return out;
}

export function hiss(rate) { const rnd = dice(7); return Float32Array.from({ length: rate * 3 }, () => rnd() * 2 - 1); }

// Vowels as the two loudest pitches of the mouth.
const VOWELS = [[730, 1090], [530, 1840], [390, 1990], [570, 840], [440, 1020], [640, 1190]];
/** @private One voiced sound, added into a loop that wraps round. */
function voice(out, rate, from, secs, pitch, bend, vowel, loud, breath, rnd) {
  const n = secs * rate | 0, start = from * rate | 0, a = ring(vowel[0], 90, rate), b = ring(vowel[1], 130, rate);
  let turn = 0;
  for (let i = 0; i < n; i++) {
    const k = i / n;
    turn += pitch * (1 + bend * Math.sin(k * Math.PI)) / rate; turn -= turn | 0;
    const x = (1 - 2 * turn) * (1 - breath) + (rnd() * 2 - 1) * breath;
    out[(start + i) % out.length] += (a(x) + b(x) * 0.7) * Math.min(1, k * 6, (1 - k) * 3) * loud;
  }
}
// A crowd talking all at once. Syllables come at the pace of speech, but never form words.
export function chatter(rate) {
  const rnd = dice(41), secs = 9, out = new Float32Array(secs * rate);
  for (let v = 0; v < 22; v++) {
    const pitch = v % 2 ? 95 + rnd() * 50 : 175 + rnd() * 70, loud = 0.35 + rnd() ** 2;
    for (let t = rnd() * secs, end = t + secs - 1; t < end; t += 0.4 + rnd() * 1.8) {
      for (let s = 3 + rnd() * 8 | 0; s > 0 && t < end; s--) {
        const d = 0.1 + rnd() * 0.15;
        voice(out, rate, t, d, pitch * (0.88 + rnd() * 0.3), 0.08, VOWELS[rnd() * VOWELS.length | 0], loud * (0.5 + rnd() * 0.5), 0.12, rnd);
        t += d * (0.95 + rnd() * 0.3);
      }
    }
  }
  return level(out, 0.13);
}
// Shouts and whoops over clapping.
export function cheer(rate) {
  const rnd = dice(97), secs = 7, out = new Float32Array(secs * rate);
  for (let v = 0; v < 34; v++) {
    const pitch = v % 3 ? 240 + rnd() * 130 : 380 + rnd() * 160;
    for (let t = rnd() * secs, end = t + secs - 1.4; t < end; t += 0.15 + rnd() * 0.9) {
      const d = 0.5 + rnd() * 0.9;
      voice(out, rate, t, d, pitch * (0.9 + rnd() * 0.25), 0.1 + rnd() * 0.25, VOWELS[[0, 5, 3][rnd() * 3 | 0]], 0.4 + rnd() * 0.6, 0.3, rnd);
      t += d;
    }
  }
  for (let v = 0; v < 26; v++) {
    const gap = 0.19 + rnd() * 0.09, hands = 1000 + rnd() * 1300;
    for (let t = rnd() * gap; t < secs - gap; t += gap * (0.92 + rnd() * 0.16)) {
      const f = ring(hands, 700, rate), start = t * rate | 0, n = rate * 0.03 | 0;
      for (let i = 0; i < n; i++) out[(start + i) % out.length] += f(rnd() * 2 - 1) * Math.exp(-i / rate / 0.006) * 0.8;
    }
  }
  return level(out, 0.16);
}
/** @private Struck metal or wood: a few pitches dying away, and the knock itself. */
function strike(rate, secs, parts, knock, seed) {
  const rnd = dice(seed), out = new Float32Array(secs * rate | 0);
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    out[i] = (rnd() * 2 - 1) * knock * Math.exp(-t / 0.008);
    for (const [f, loud, die] of parts) out[i] += Math.sin(2 * Math.PI * f * t) * loud * Math.exp(-t / die);
  }
  return out;
}
// A chair's grip running over a tower's wheels: two knocks close together.
export function clank(rate) {
  const one = strike(rate, 0.5, [[310, 0.5, 0.05], [742, 0.35, 0.09], [1287, 0.22, 0.12], [2130, 0.12, 0.07]], 0.5, 3), out = one.slice(), late = 0.085 * rate | 0;
  for (let i = late; i < out.length; i++) out[i] += one[i - late] * 0.7;
  return level(out, 0.1);
}
export const cowbell = (rate) => level(strike(rate, 0.45, [[587, 0.5, 0.11], [845, 0.5, 0.09], [1610, 0.2, 0.05], [2480, 0.12, 0.03]], 0.25, 5), 0.12);
export const knock = (rate) => level(strike(rate, 0.3, [[118, 0.8, 0.05], [205, 0.4, 0.04], [640, 0.12, 0.02]], 0.35, 9), 0.13);
export const door = (rate) => level(strike(rate, 0.35, [[72, 0.9, 0.06], [131, 0.4, 0.04]], 0.2, 11), 0.13);
// A car rolling past slowly over packed snow.
export function car(rate) {
  const rnd = dice(23), secs = 5, out = new Float32Array(secs * rate), body = ring(95, 60, rate), tyre = ring(900, 900, rate);
  let turn = 0, crunch = 0;
  for (let i = 0; i < out.length; i++) {
    const k = i / out.length, t = i / rate;
    turn += (34 + 14 * Math.sin(k * Math.PI)) / rate; turn -= turn | 0;
    if (rnd() < 90 / rate) crunch = 0.5 + rnd();
    crunch *= 1 - 260 / rate;
    out[i] = (body((1 - 2 * turn) + (rnd() - 0.5) * 0.5) * 1.1 + tyre(rnd() * 2 - 1) * (0.1 + crunch * 0.5)) * Math.sin(k * Math.PI) ** 2 * (0.9 + 0.1 * Math.sin(t * 9));
  }
  return level(out, 0.1);
}
// The band: four bars of drums, bass and chords.
export function band(rate) {
  const rnd = dice(61), beat = 0.5, out = new Float32Array(16 * beat * rate), ROOTS = [110, 87.31, 130.81, 98], CHORDS = [[1, 1.189, 1.498], [1, 1.26, 1.498], [1, 1.26, 1.498], [1, 1.26, 1.498]];
  const add = (at, secs, f) => { const s = at * rate | 0, n = secs * rate | 0; for (let i = 0; i < n; i++) out[(s + i) % out.length] += f(i / rate, i / n) * Math.min(1, i / 60, (n - i) / 60); };
  const saw = (f, t) => { const p = f * t; return 1 - 2 * (p - (p | 0)); }, soft = (f, t) => Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(4 * Math.PI * f * t);
  for (let b = 0; b < 16; b++) {
    const bar = b >> 2, root = ROOTS[bar];
    add(b * beat, 0.28, (t) => Math.sin(2 * Math.PI * (48 * t + 5 * (1 - Math.exp(-t * 30)))) * Math.exp(-t * 11) * 1.1);
    if (b % 2) add(b * beat, 0.2, (t) => (rnd() * 2 - 1) * Math.exp(-t * 22) * 0.45);
    for (const h of [0, 0.25]) {
      add(b * beat + h, 0.05, (t) => (rnd() * 2 - 1) * Math.exp(-t * 90) * 0.18);
      add(b * beat + h, 0.22, (t, k) => saw(root / 2, t) * (1 - k) * 0.28);
    }
    for (const c of CHORDS[bar]) add(b * beat + 0.25, 0.2, (t, k) => soft(root * 2 * c, t) * (1 - k) * 0.13);
  }
  // A tune over the top, in the scale every chord shares.
  [[0, 5], [1.5, 6], [2, 7], [3, 5], [4, 4], [6, 5], [7, 3], [8, 5], [9.5, 6], [10, 8], [11, 7], [12, 6], [14, 5], [15, 4]].forEach(([b, n]) => add(b * beat, 0.42, (t, k) => soft(220 * 2 ** ([0, 3, 5, 7, 10, 12, 15, 17, 19][n] / 12), t) * (1 - k) * 0.2));
  return level(out, 0.16);
}
