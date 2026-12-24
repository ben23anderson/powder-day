// The planning screen between winters: the season's goal, passes for the next one, and big projects while the lifts stand still.
import { state, openTrails, peaksOpen, peakPrice } from './resort.js';
import { BUILDINGS, spec } from './data.js';
import { fairPrice, RIDES } from './economy.js';
import { land, TALENTS } from './terrain.js';
import { stars, perkChoices, PERKS } from './events.js';
import { money, ui } from './ui.js';

const VISITS = 1.54;                 // days a pass holder comes in a winter
const PASSES = { low: ['Bargain', 0.7, 1.5], fair: ['Fair', 1, 1], high: ['Premium', 1.35, 0.5] };
const tidy = (n) => { const step = 10 ** Math.max(1, Math.floor(Math.log10(Math.max(10, n))) - 1); return Math.round(n / step) * step; };

// What each goal measures at the end of a winter.
const AIMS = {
  guests: { name: (n) => `Welcome ${n.toLocaleString('en-US')} guests over the winter`, have: () => state.season.guests, need: () => tidy(state.season.guests * 1.2) },
  best: { name: (n) => `Clear ${money(n)} in one day`, have: () => state.season.best, need: () => tidy(Math.max(20000, state.season.best * 1.25)) },
  runs: { name: (n) => `Have ${n} runs open`, have: () => openTrails().length, need: () => openTrails().length + 3 },
  peaks: { name: (n) => `Ski ${n} peaks`, have: () => peaksOpen(), need: () => Math.min(land.peaks.length, peaksOpen() + 1) },
  stars: { name: (n) => `Finish on ${n} stars`, have: () => stars(), need: () => Math.min(5, stars() + 1) }
};
export const aimText = () => (state.aim ? { name: AIMS[state.aim.key].name(state.aim.need), have: AIMS[state.aim.key].have(), need: state.aim.need, pay: state.aim.pay } : null);

/** @private Passes sold at a price, and what they bring in. */
function passes(k) {
  const [name, dear, keen] = PASSES[k], price = Math.round(fairPrice() * RIDES * VISITS * dear / 5) * 5, sold = tidy(state.bestGuests * 0.6 * keen);
  return { name, price, sold, cash: price * sold };
}
// The last evening of a winter: settle its goal, and lay out the choices for the next.
export function startSummer() {
  const pay = tidy(Math.max(40000, state.season.profit * 0.12)), met = state.aim && AIMS[state.aim.key].have() >= state.aim.need;
  const open = ['peaks', 'stars', 'guests', 'best', 'runs'].filter((k) => AIMS[k].need() > AIMS[k].have());
  state.summer = { aims: [0, 1, 2].map((i) => open[(state.season.no + i) % open.length]).map((key) => ({ key, need: AIMS[key].need(), pay })), aim: 0, pass: 'fair', was: state.aim && { ...aimText(), met } };
  if (met) { state.cash += state.aim.pay; state.aims++; }
}
// Opening day: passes are paid for and the goal is set.
export function endSummer() {
  const { sold, cash } = passes(state.summer.pass);
  state.cash += cash; state.pass = { sold }; state.aim = state.summer.aims[state.summer.aim]; state.summer = false;
}

export function summerHtml() {
  const s = state.season, m = state.summer, won = state.trophies.filter((t) => t.season === s.no).length, choice = (act, v, on, name, note) => `<button data-do="${act}" data-v="${v}" class="${on ? 'on' : ''}" aria-pressed="${on}">${name}<small>${note}</small></button>`;
  const sites = state.buildings.filter((b) => BUILDINGS[b.type].site && b.level < 3), sale = land.peaks.map((p, i) => i).filter((i) => !state.owned.includes(i));
  return `<div class="up"><h2>Winter ${s.no} is over</h2><p>${s.guests.toLocaleString('en-US')} guests, ${money(s.profit)} cleared, best day ${money(s.best)}. You finish on ${stars()} stars${won ? ` with ${won} new ${won === 1 ? 'trophy' : 'trophies'}` : ''}.${m.was ? ` Your goal was to ${m.was.name[0].toLowerCase()}${m.was.name.slice(1)}. ${m.was.met ? `You did it, and earned ${money(m.was.pay)}.` : 'You didn’t get there this time.'}` : ''}</p></div>
    <h3>Pick a bonus to keep for good</h3><div class="picks">${perkChoices().map((k) => choice('perk', k, ui.perk === k, PERKS[k].name, PERKS[k].note)).join('')}</div>
    <h3>Season passes</h3><p>Paid now. Holders come whatever the weather, and their rides are already paid for.</p><div class="picks">${Object.keys(PASSES).map((k) => { const p = passes(k); return choice('passFor', k, m.pass === k, `${p.name}, $${p.price}`, `${p.sold.toLocaleString('en-US')} sold, ${money(p.cash)} now`); }).join('')}</div>
    <h3>Goal for next winter</h3><div class="picks">${m.aims.map((a, i) => choice('aimFor', i, m.aim === i, AIMS[a.key].name(a.need), `Worth ${money(a.pay)}`)).join('')}</div>
    <h3>Summer projects</h3><p>Crews work all summer, so anything started now is ready on opening day.</p><div class="picks">${sites.map((b) => { const price = spec(b.type, b.level + 1).cost - spec(b.type, b.level).cost; return `<button data-do="fund" data-v="${state.buildings.indexOf(b)}" ${price > state.cash ? 'disabled' : ''}>${BUILDINGS[b.type].name}, next stage<small>${money(price)}</small></button>`; }).join('')}${sale.slice(0, 4).map((i) => `<button data-do="buyPeak" data-v="${i}" ${peakPrice(i) > state.cash ? 'disabled' : ''}>Buy ${land.peaks[i].name}<small>${money(peakPrice(i))}. ${TALENTS[land.peaks[i].talent].name}</small></button>`).join('')}${sites.length || sale.length ? '' : '<p>You own every peak, and no landmark is waiting.</p>'}</div>`;
}
