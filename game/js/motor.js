// What vehicles sound like. Every engine is a set of loops, one per stretch of its speed range, all cut from recordings of idling engines (tools/audio/motor.py).
// A gearbox that only exists here turns road speed and throttle into engine speed; tyres hum on asphalt, crunch on gravel and rustle through grass.
import { clamp, lerp, damp, camera, rand } from './core.js';
import { sound, sfx } from './audio.js'; import { traffic, loose } from './traffic.js'; import { movers } from './autos.js'; import { surfaceAt, PAVED } from './drive.js'; import { truck } from './truck.js'; import { game } from './state.js';
// loop names with the engine speed (turns a minute) each was made at, idle, shift up, gears: metres a second at 1000 turns
const SETS = {
  v8: { L: [['v8a', 605], ['v8b', 1080], ['v8c', 1920], ['v8d', 3240]], idle: 640, up: 3500, box: [2.7, 4.9, 8.4], g: 1 },
  four: { L: [['foura', 850], ['fourb', 1800], ['fourc', 3360]], idle: 870, up: 3900, box: [2.0, 3.7, 6.0, 8.2], g: .85 },
  diesel: { L: [['diesela', 780], ['dieselb', 1440], ['dieselc', 2580]], idle: 720, up: 2350, box: [1.6, 2.9, 4.9, 8.0, 12.2], g: 1 },
  tractor: { L: [['diesela', 780], ['dieselb', 1440], ['dieselc', 2580]], idle: 560, up: 1900, box: [2.4, 4.6], g: 1.1 },
};
const setOf = c => c.kind === 'tractor' ? SETS.tractor : c.m.mass > 4000 ? SETS.diesel : c.name === 'compact' || c.name === 'van' ? SETS.four : SETS.v8;
const GROUND = [['road', 1], ['gravel', 1.05], ['turf', .9]], kindOf = s => s === PAVED ? 0 : s === 3 || s === 10 || s === 11 || s === 4 || s === 7 ? 1 : 2;
function engine(c, dt, d) {
  const E = c.E ||= { key: [{}, {}, {}, {}], t: [{}, {}, {}], s: {}, h: {}, gear: 0, n: 0, load: 0, wait: 0, tone: .94 + (c.seed * 7.7 % 1) * .12 }, S = setOf(c), D = c.D, T = c.T, me = game.player?.car === c, on = c.mode === 'road' || me && game.player.ride?.mode !== 'in' || D?.driven && !c.dead; const v = c.mode === 'road' ? T.v : Math.abs(D?.vf ?? c.v.length());
  const gas = !on ? 0 : c.mode === 'road' ? clamp((T.acc + .25) / 1.5, -.2, 1) : D.gas > 0 && D.vf > -1 || D.gas < 0 && D.vf < .5 ? Math.abs(D.gas) : D.gas ? -.2 : 0;
  // which gear: later when he floors it, down again when the engine would labour
  const B = S.box; E.wait -= dt; const at = i => v / B[i] * 1000; if (E.wait < 0) { const up = lerp(S.up * .56, S.up, clamp(gas)); if (E.gear < B.length - 1 && at(E.gear) > up) { E.gear++; E.wait = .5; E.dip = .22; if (me && d < 30) sfx.shift(c); } else if (E.gear > 0 && at(E.gear) < Math.max(S.idle * 1.45, up * .40)) { E.gear--; E.wait = .5; } }
  const free = me && D && (D.flying || D.hand && gas > 0) ? 1 : 0, slip = clamp(gas) * 850 * clamp(1 - v / 11) + free * gas * 2300, want = Math.max(S.idle * (E.wob || 1), at(E.gear) + slip); E.dip = Math.max(0, (E.dip || 0) - dt); E.n = damp(E.n || want, Math.min(want, S.up * 1.22), want > E.n ? 5 : 3.4, dt); E.load = damp(E.load, gas * (E.dip > 0 ? .1 : 1), 9, dt); if (c.hp < c.max * .3) { E.wt = (E.wt || 0) - dt; if (E.wt < 0) { E.wt = rand(.08, .5); E.wob = rand(.72, 1.1); } }
  if (on && !(me && truck.lost) && c.fire < 3) {
    const L = S.L, n = E.n; let i = 0; while (i < L.length - 1 && n > L[i + 1][1]) i++; const k = i < L.length - 1 ? clamp(Math.log(n / L[i][1]) / Math.log(L[i + 1][1] / L[i][1])) : 0, g = S.g * (.62 + .5 * clamp(E.load) - .12 * clamp(-E.load * 5)) * (me ? .8 : 1); const say = (j, w) => w > .03 && sound(E.key[j], L[j][0], c.p, g * w, n / L[j][1] * E.tone, { v: c.v, y: .7, w: .35, far: me ? 6 : 1 });
    if (me || d < 26) { say(i, Math.cos(k * 1.571)); if (i < L.length - 1) say(i + 1, Math.sin(k * 1.571)); } else { E.lv = E.lv === undefined ? i : k > .62 && i < L.length - 1 ? i + 1 : k < .38 || E.lv < i ? i : E.lv; if (E.lv > i + 1) E.lv = i + 1; say(Math.min(E.lv, L.length - 1), 1); }
  }
  // tyres: only where they touch, louder with speed; rubber that slides screams on asphalt and tears on gravel
  const touch = D && c.mode !== 'road' ? (D.ground || 0) / Math.max(1, c.wheels.length) : 1; if (v > .8 && touch > 0 && d < 130) { const j = kindOf(c.mode === 'road' && d > 60 ? PAVED : D && c.mode !== 'road' ? D.surf ?? 13 : surfaceAt(c.p.x, c.p.z)), [n, r] = GROUND[j], h = j ? clamp(v / 13) ** .8 : clamp(v / 24) ** 1.35; sound(E.t[j], n, c.p, h * touch * (c.m.mass > 4000 ? 1.35 : 1) * (me ? .85 : 1.1), r * (.72 + v / 46), { v: c.v, y: .1, w: .2, far: me ? 4 : 1 }); const s = (D && c.mode !== 'road' ? D.slip || 0 : 0) * touch; if (s > .12 && v > 1.5) sound(E.s, j ? 'gravel' : 'skid', c.p, clamp(s * 1.1) * (j ? 1.2 : clamp(v / 6)), j ? 1.35 : .86 + clamp(v / 26) * .22, { v: c.v, y: .1, w: .5, far: me ? 4 : 1 }); }
  if (c.siren && !c.dead) sound(E.h, 'wail', c.p, c.siren === 2 ? .35 : 1, 1, { v: c.v, y: 2.6, w: 1, far: 3 });
}
const near = [];
export function tickMotors(dt) {
  const C = camera.position; near.length = 0; const add = c => { const d = c.p.distanceTo(C); if (d < (c.siren ? 900 : 190) && !c.gone) near.push([d, c]); }; for (const c of traffic) add(c); for (const c of loose) if (!traffic.has(c)) add(c); for (const c of movers) if (!loose.has(c) && !traffic.has(c)) add(c); const me = game.player?.car; if (me && !movers.has(me)) add(me); near.sort((a, b) => a[0] - b[0]);
  for (let i = 0; i < near.length && i < 6; i++) engine(near[i][1], dt, near[i][0]); for (let i = 6; i < near.length; i++) if (near[i][1].siren) engine(near[i][1], dt, near[i][0]);
}
