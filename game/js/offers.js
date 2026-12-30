// "Press this to do that": whatever is near offers itself once a frame, and the closest offer is the one the button takes.
import { inp } from './input.js'; import { V3 } from './core.js';
let list = [], best = null, last = null, age = 0; const none = [];
/** text: what would happen, d: how far it is (smaller wins), f: does it, p: where the sign floats (or nothing: at the bottom of the screen), more: a second line, hold: seconds the button has to be held */
export function offer(text, d, f, p = null, more = '', hold = 0) { list.push({ text, d, f, p, more, hold }); }
export const offered = () => best;
/** once a frame, before anybody offers anything: does what was offered in the last frame if the button is pressed */
export function takeOffers(dt, free) {
  best = null; if (free) for (const o of list) if (!best || o.d < best.d) best = o; list = []; if (best && last && best.text === last) age += dt; else age = 0; last = best?.text || null; if (!best) return null; best.age = age;
  best.k = best.hold ? Math.min(1, (inp.h.use ? inp.heldT.use : 0) / best.hold) : 0; if (best.hold ? inp.h.use && !best.done && inp.heldT.use >= best.hold && !held : inp.p.use) { held = true; const f = best.f; best = null; f(); return f; } if (!inp.h.use) held = false; return null;
} let held = false;
export const clearOffers = () => { list = []; best = null; };
export const mark = () => new V3();
