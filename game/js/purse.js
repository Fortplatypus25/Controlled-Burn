// His pockets: the money, the things he carries, and the small notices that tell what he has just gained. satchel.js draws the bag itself.
import { clamp, damp } from './core.js'; import { sfx } from './audio.js'; import { addXp, prog, save as saveSkills } from './skills.js'; import { game, say } from './state.js';
const { min, max, round, floor, abs } = Math;
/** n: name, d: what the satchel says about it, price in dollars, hp/heat: what it gives back, max: how many fit in, m: the thing in his hand, how: what he does with it, k: which side of the satchel */
export const ITEMS = {
  matches: { n: 'Box of matches', d: 'He strikes a fistful at once and breathes in the flare. Refills the fire in him.', price: .39, heat: 60, max: 12, m: 'it_matches', how: 'strike', k: 'fire' },
  bar: { n: 'Peanut bar', d: 'Chocolate, peanuts, and a lot of sugar.', price: .50, hp: 14, max: 10, m: 'it_bar', how: 'eat', k: 'food' },
  taffy: { n: 'Saltwater taffy', d: 'Candy from the jar by the register. Sticks to everything.', price: .35, hp: 9, heat: 4, max: 12, m: 'it_taffy', how: 'eat', k: 'food' },
  apple: { n: 'Hollis apple', d: 'From the orchard up the county road. Crisp and a little sour.', price: .25, hp: 11, max: 12, m: 'it_apple', how: 'eat', k: 'food' },
  jerky: { n: 'Beef jerky', d: 'Smoked over hickory at the Kessler place. Keeps forever.', price: 1.49, hp: 24, max: 8, m: 'it_jerky', how: 'eat', k: 'food' },
  bread: { n: 'Loaf of bread', d: 'Soft white bread. He eats it by the slice, dry.', price: 1.09, hp: 21, max: 5, m: 'it_bread', how: 'eat', k: 'food' },
  can: { n: 'Can of beans', d: 'He warms the can between his hands before he opens it.', price: .89, hp: 30, max: 8, m: 'it_can', how: 'eat', k: 'food' },
donut: { n: 'Glazed doughnut', d: 'From under the glass dome on the counter. Walnuts on top.', price: .65, hp: 26, max: 6, m: 'it_donut', how: 'eat', k: 'food' },
  soda: { n: 'Cola', d: 'Ice cold, out of the machine.', price: .60, hp: 10, heat: 5, max: 8, m: 'it_soda', how: 'drink', k: 'drink' },
  coffee: { n: 'Coffee to go', d: 'Black, and far too hot for anybody else.', price: .75, hp: 8, heat: 22, max: 4, m: 'it_coffee', how: 'drink', k: 'drink' },
  beer: { n: 'Bottle of beer', d: 'Takes the edge off the day.', price: .95, hp: 8, heat: 8, max: 6, m: 'it_beer', how: 'drink', k: 'drink' },
  band: { n: 'Bandage', d: 'Clean gauze and tape. Closes up what the fight opened.', price: 2.49, hp: 45, max: 6, m: 'it_band', how: 'wrap', k: 'med' },
  meds: { n: 'Painkillers', d: 'Two of these and the ribs stop complaining.', price: 4.29, hp: 70, max: 4, m: 'it_meds', how: 'eat', k: 'med' },
};
const ALIAS = { bandage: 'band', smokes: 'matches', candy: 'taffy' };
/** what the shops keep behind the counter */
export const STOCK = { gas: ['matches', 'bar', 'taffy', 'jerky', 'soda', 'coffee', 'beer', 'band'], drug: ['meds', 'band', 'taffy', 'bar', 'soda', 'matches'], hard: ['matches', 'band', 'jerky', 'soda'], grocery: ['bread', 'apple', 'can', 'jerky', 'taffy', 'soda', 'beer', 'matches'], diner: ['donut', 'coffee', 'soda', 'apple'], bar: ['beer', 'jerky', 'soda', 'matches'], bakery: ['donut', 'bread', 'coffee', 'taffy'], stop: ['matches', 'coffee', 'jerky', 'bar', 'can', 'soda', 'beer', 'meds'] };
const FRESH = { cash: 12.5, n: { matches: 2, apple: 1, bar: 1 }, held: null };
export const bag = { ...structuredClone(FRESH), shown: 12.5, flash: 0, dir: 0 };
const KEY = 'burn.bag'; let dirty = 0;
export function restoreBag() { try { const o = JSON.parse(localStorage.getItem(KEY)); if (!o || typeof o !== 'object') return; if (Number.isFinite(o.cash)) bag.cash = bag.shown = clamp(round(o.cash * 100) / 100, 0, 99999); if (o.n && typeof o.n === 'object') { bag.n = {}; for (const k in ITEMS) if (Number.isFinite(o.n[k]) && o.n[k] > 0) bag.n[k] = min(ITEMS[k].max, floor(o.n[k])); } } catch { } }
const store = () => { try { localStorage.setItem(KEY, JSON.stringify({ cash: bag.cash, n: bag.n })); } catch { } };
export const count = id => bag.n[id] || 0;
export const money = v => '$' + abs(v).toFixed(2);

// ---------- notices ----------
export const notes = [];
/** a line under the money. key: the same key adds to the line that is still there */
export function note(txt, why = '', kind = 'item', key = null, amount = 0) { const o = key && notes.find(n => n.key === key && n.t < 3.4); if (o) { o.sum += amount; o.txt = typeof txt === 'function' ? txt(o.sum) : txt; o.why = why; o.t = min(o.t, .25); return o; } const n = { txt: typeof txt === 'function' ? txt(amount) : txt, why, kind, key, sum: amount, t: 0 }; notes.push(n); if (notes.length > 6) notes.shift(); return n; }
export function earn(v, why = '') { v = round(v * 100) / 100; if (!(v > 0)) return; bag.cash = round((bag.cash + v) * 100) / 100; bag.flash = 1; bag.dir = 1; dirty = 1; sfx.coins?.(); note(s => '+' + money(s), why, 'cash', 'cash' + why, v); }
export function spend(v) { if (v > bag.cash + 1e-6) return false; bag.cash = round((bag.cash - v) * 100) / 100; bag.flash = 1; bag.dir = -1; dirty = 1; return true; }
/** puts something into the satchel; returns how many fitted in */
export function give(id, k = 1, why = '', quiet) { id = ALIAS[id] || id; const T = ITEMS[id]; if (!T) return 0; const had = count(id), n = min(k, T.max - had); if (n <= 0) { if (!quiet) note(T.n, 'The satchel is full of these', 'item', 'full' + id); return 0; } bag.n[id] = had + n; dirty = 1; if (!quiet) note(s => s > 1 ? `${T.n} ×${s}` : T.n, why, 'item', id + why, n); return n; }
export function take(id, k = 1) { const had = count(id); if (had < k) return false; bag.n[id] = had - k; if (!bag.n[id]) { delete bag.n[id]; if (bag.held === id) bag.held = null; } dirty = 1; return true; }
let part = 0;
/** experience for a deed. key: small amounts of the same thing run up in one line */
export function gain(xp, why = '', key = null) { part += xp; const n = floor(part); if (n < 1) return; part -= n; const up = addXp(n); dirty = 2; note(s => `+${s} XP`, why, 'xp', key || 'xp' + why, n); if (up) { say('Skill point earned', `Level ${prog.lvl}`); sfx.level(); } }
export function loseSome(f = .1) { const v = floor(bag.cash * f * 20) / 20; if (v > 0) { spend(v); note('−' + money(v), 'Lost on the way', 'cash'); } return v; }
export function freshBag() { Object.assign(bag, structuredClone(FRESH)); bag.shown = bag.cash; dirty = 1; }

let sT = 0;
/** money and notices in the top right corner. burn: draws a line in letters on fire */
export function drawPurse(g, dt, S, FONT, W, burn, rich) {
  if ((sT -= dt) < 0) { sT = 2; if (dirty) { store(); if (dirty > 1) saveSkills(); dirty = 0; } }
  const d = bag.cash - bag.shown; bag.shown = abs(d) < .006 ? bag.cash : bag.shown + d * (1 - Math.exp(-7 * dt)); bag.flash = max(0, bag.flash - dt * .8); const v = round(bag.shown * 100) / 100, big = floor(v).toLocaleString('en-US'), small = String(round((v - floor(v)) * 100) % 100).padStart(2, '0'), x1 = W - 30 * S, y = 52 * S; g.save(); g.textAlign = 'right'; g.globalAlpha = 1; if (rich) {
  // dollars large, cents small and raised with a line under them, as on a shop sign
  const s1 = 38 * S, s2 = 21 * S; g.font = `800 ${s2}px ${FONT}`; const w2 = g.measureText(small).width; burn(small, x1, y - s1 * .30, s2, .25 + .4 * (1 - bag.flash)); g.fillStyle = 'rgba(16,6,3,.85)'; g.fillRect(x1 - w2 - 1 * S, y - s1 * .30 + 5 * S, w2 + 2 * S, 4 * S); g.fillStyle = '#ffb45c'; g.fillRect(x1 - w2, y - s1 * .30 + 6 * S, w2, 2 * S); g.font = `800 ${s1}px ${FONT}`; burn('$' + big, x1 - w2 - 5 * S, y, s1, .25 + .4 * (1 - bag.flash)); }
  let yy = y + 34 * S; for (let i = notes.length; i--;) { const n = notes[i]; n.t += dt; if (n.t > 5) { notes.splice(i, 1); continue; } const a = clamp(n.t * 5) * clamp((5 - n.t) * 2), dx = (1 - clamp(n.t * 5)) ** 2 * 60 * S, s = 23 * S, w = s * .72; g.globalAlpha = a; g.font = `800 ${s}px ${FONT}`; const wa = g.measureText(n.txt).width; g.font = `600 ${w}px ${FONT}`; const wb = n.why ? g.measureText(n.why).width : 0, W1 = max(wa, wb), H = s * (n.why ? 1.75 : 1.05); const f = g.createLinearGradient(x1 - W1 - 60 * S, 0, x1 + 30 * S, 0); f.addColorStop(0, 'rgba(12,7,5,0)'); f.addColorStop(.35, 'rgba(12,7,5,.55)'); f.addColorStop(1, 'rgba(12,7,5,.12)'); g.fillStyle = f; g.fillRect(x1 - W1 - 60 * S + dx, yy - s * .95, W1 + 90 * S, H + s * .25);
    g.font = `800 ${s}px ${FONT}`; burn(n.txt, x1 + dx, yy, s, .15 + n.t * .12); if (n.why) { g.font = `600 ${w}px ${FONT}`; burn(n.why, x1 + dx, yy + s * .82, w, .5); } yy += (H + s * .42) * min(1, a * 1.4); }
  g.restore();
}
