import { clamp, time } from './core.js';
import { rumble } from './input.js';
export const game = { enemies: [], player: null, mode: 'title', shake: 0, stop: 0, slowT: 0, slowTo: .25, combo: 0, comboT: 0, score: 0, wave: 0, pops: [], texts: [], beams: [], shots: [], kills: 0, god: false };
/** those who want to hurt the player and still can */
export const foes = () => game.enemies.filter(e => e.foe && !e.dead);
export const shake = (a, r = a) => { game.shake = Math.min(1.1, game.shake + a); rumble(r, r * .7, 90 + r * 220); };
export const hitstop = s => { game.stop = Math.max(game.stop, s); };
export const slowmo = (t, to = .25) => { game.slowT = Math.max(game.slowT, t); game.slowTo = to; };
export const pop = (p, txt, big, col) => { if (game.pops.length > 40) game.pops.shift(); game.pops.push({ p: p.clone(), txt, big, col, t: 0, x: (Math.random() - .5) * 40 }); };
export const say = (name, sub) => { game.texts.push({ name, sub, t: 0 }); if (game.texts.length > 1) game.texts.shift(); };
