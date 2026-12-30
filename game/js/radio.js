// The old police scanner on the truck's dashboard: a tone, a tired voice, and the words below the picture. It can be heard in the cab and a few steps from it.
import { game } from './state.js'; import { truck } from './truck.js'; import { sfx } from './audio.js'; import { caption } from './talk.js'; import { time } from './core.js';
const queue = []; let busy = 0; export const scanner = { on: true, said: [] };
/** 0..1: how well he hears it */
export const heard = () => { const P = game.player, c = truck.c; if (!P || !c || c.gone || c.dead || truck.lost || !scanner.on) return 0; if (P.car === c) return 1; const d = P.p.distanceTo(c.p); return d < 8 ? 1 - d / 11 : 0; };
/** who: 'Dispatch', 'Engine One' ... first: with the tones before it. f: called when he has heard it */
export function radio(who, txt, o = {}) { queue.push({ who, txt, ...o, t: time.t }); if (queue.length > 6) queue.shift(); }
export const hushRadio = () => { queue.length = 0; busy = 0; };
export function tickRadio(dt) {
  busy -= dt; if (busy > 0 || !queue.length) return; const q = queue[0], k = heard(); if (time.t - q.t > (q.wait ?? 14)) { queue.shift(); q.miss?.(); return; } if (!k) return; queue.shift(); const c = truck.c, at = { f: c, y: 1.25, g: -2 + 4 * k };
  const life = 1.6 + q.txt.length * .062; busy = life + .5; if (q.tones) { sfx.paging(at); busy += 1.5; } const say = () => { sfx.scanner(at, q.take); caption(q.who, q.txt, life); if (q.txt.length > 60) game.later(life * .5, () => sfx.scanner(at)); }; q.tones ? game.later(1.5, say) : say(); scanner.said.push([q.who, q.txt]); if (scanner.said.length > 12) scanner.said.shift(); q.f?.();
}
