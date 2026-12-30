// Traffic: cars, farm trucks, a school bus, tractors and tractor-trailers that follow the roads of the county. They keep to the right, slow down for bends,
// take turns at crossings, obey the signal on Main Street, brake for whatever is in the way, and somebody sits behind the wheel of each one near the player.
import * as THREE from 'three';
import { V3, clamp, lerp, damp, rand, angDiff, time, camera, quality } from './core.js';
import { Car, models } from './cars.js'; import { stand, rouse, retire, beams, movers, runOver, parked } from './autos.js'; import { surfaceAt, PAVED } from './drive.js';
import { roads, nodes, HALFW, nearRoad, roadPoint, route } from './roads.js'; import { heightAt, groundAt } from './land.js'; import { day } from './day.js'; import { game, foes } from './state.js';
import { Person, pocket } from './person.js'; import { adopt, folk, events } from './folk.js'; import { nameOf, tell } from './talk.js'; import { sampleClip, clips, blend, mkPose } from './anim.js'; import { holdWheel, girdle } from './limbs.js';
import { h11 } from './lamps.js'; import { kitU } from './kit.js'; import { fx } from './fx.js'; import { sfx } from './audio.js'; import { wind } from './plants.js'; import { fires } from './fx.js'; import { cellOf } from './world.js';
const { sin, cos, abs, max, min, hypot, atan2, sqrt, PI, floor, ceil, sign } = Math, a = new V3(), b = new V3(), E3 = new THREE.Euler(0, 0, 0, 'YXZ'), fract = x => x - floor(x);
//               metres a second, metres to the right of the middle, rank at a crossing
const CLS = { hwy: [22, 1.85, 6], main: [9.4, 1.95, 5], county: [15.5, 1.55, 4], street: [8.4, 1.9, 3], back: [7.6, 1.75, 2], lane: [6, .35, 1], drive: [3.4, 0, 0] };
export const traffic = new Set(), loose = new Set(), trafficInfo = { n: 0, ms: 0 };

// ---------- the signal over Main Street: it changes by day and only blinks at night ----------
/** axis 'x' along Main Street, 'z' across it: 0 stop, 1 changing, 2 go, 3 blinking amber, 4 blinking red */
export function signal(axis) { if (day.h > 23 || day.h < 5) return axis === 'x' ? 3 : 4; const f = fract(kitU.uTk.value / 26); return axis === 'z' ? (f < .42 ? 2 : f < .48 ? 1 : 0) : f < .5 ? 0 : f < .92 ? 2 : f < .98 ? 1 : 0; }

// ---------- the way of one vehicle: points on its own side of the road, with the speed that fits each of them ----------
const edgeTo = (r, s) => { let n = null, d = 1; for (const q of r.nodes) if (abs(q.s - s) < d) { d = abs(q.s - s); n = q.n; } return n; }, rank = r => CLS[r.c][2], dirOf = e => e.s1 > e.s0 ? 1 : -1;
const deadEnd = e => e.to.e.length === 1 && !(abs(e.to.x) > 1900 || abs(e.to.z) > 1900);
function pick(e) { // where to at the end of a stretch: rather straight on and rather on the bigger road
  const n = e.to; if (!n) return null; const L = n.e.filter(q => !(q.r === e.r && dirOf(q) !== dirOf(e)) && rank(q.r) > 1 && !deadEnd(q)); if (!L.length) return null; const d0 = roadPoint(e.r, e.s1 - dirOf(e) * 4), k = dirOf(e); let sum = 0; const W = L.map(q => { const p = roadPoint(q.r, q.s0 + dirOf(q) * 4), j = dirOf(q), c = (d0.dx * p.dx + d0.dz * p.dz) * k * j, w = (1.2 + c) * (q.r.c === e.r.c ? 1.6 : 1) * (1 + rank(q.r) * .32) * (/^h|cou/.test(q.r.c) ? 1.5 : 1); sum += w; return w; }); let u = Math.random() * sum; for (let i = 0; i < L.length; i++) if ((u -= W[i]) < 0) return L[i]; return L[0];
}
export class Track {
  /** from where the front axle is now (x, z, heading) onto road r at s, dir +1 or -1 along it; legs: a given way instead of wandering */
  constructor(x, z, yaw, r, s, dir, legs = null, k = 1) { this.P = []; this.i = 0; this.legs = legs; this.end = false; this.k = k; this.put(x, z, sin(yaw), cos(yaw), 99); let e; if (legs) e = legs.shift(); else { let s1 = dir > 0 ? r.len : 0, to = null; for (const q of r.nodes) if ((q.s - s) * dir > 6 && (q.s - s1) * dir < .01) { s1 = q.s; to = q.n; } to ||= edgeTo(r, s1); e = { r, s0: s, s1, to }; } this.cur = e; this.trim = 8; this.after = legs ? legs.shift() || null : pick(e); this.grow(); }
  put(x, z, tx, tz, v, st) { const P = this.P, q = P[P.length - 1], s = q ? q.s + hypot(x - q.x, z - q.z) : 0; if (q && s - q.s < .05) { if (st) q.st = st; return q; } const p = { x, z, tx, tz, s, v, v0: v, st, r: this.cur?.r }; P.push(p); return p; }
  /** adds the next stretch of road */
  grow() {
    const e = this.cur; if (!e) { this.end = true; return false; } const { r } = e, k = dirOf(e), [spd, off] = CLS[r.c], n = this.after, L = abs(e.s1 - e.s0), same = n && n.r === r && dirOf(n) === k;
    let out = 0, turn = 0, others = 0, st = null; if (n && !same) { for (const q of e.to.e) if (q.r !== r) others = max(others, HALFW[q.r.c]); out = max(4.2, others + 2.4); const A = roadPoint(r, e.s1), B = roadPoint(n.r, n.s0), j = dirOf(n); turn = atan2(A.dx * k * B.dz * j - A.dz * k * B.dx * j, (A.dx * B.dx + A.dz * B.dz) * k * j); } else if (!n && e.to) out = 1;
    const h = L * .46, i0 = min(this.trim, h), i1 = min(out, h), a0 = e.s0 + k * i0, a1 = e.s1 - k * i1, m = max(1, ceil(abs(a1 - a0) / (r.c === 'hwy' ? 5 : 3.5)));
    const w = roadPoint(r, a0, k * off); if (this.trim) this.arc(w.x, w.z, w.dx * k, w.dz * k, spd); for (let i = 0; i <= m; i++) { const q = roadPoint(r, a0 + (a1 - a0) * i / m, k * off); this.put(q.x, q.z, q.dx * k, q.dz * k, spd * this.k); }
    const real = n && !same && e.to.e.filter(q => rank(q.r) > 0).length > 2; if (real) { const top = max(...e.to.e.map(q => rank(q.r))), town = e.to.x === 0 && e.to.z === 0; st = { n: e.to, minor: rank(r) < top && !town, sig: town ? (r.c === 'main' ? 'x' : 'z') : 0, turn, major: rank(r) === top, straight: abs(turn) < .5, r }; const p = this.P[this.P.length - 1]; p.st = st; st.s = p.s; if (st.minor) p.v = p.v0 = 2.4; }
    this.stop = st; this.trim = same ? 0 : i1; this.cur = n; this.after = n ? this.legs ? this.legs.shift() || null : pick(n) : null; if (!n) { this.P[this.P.length - 1].v = this.P[this.P.length - 1].v0 = 0; this.end = true; } this.speeds(); return true;
  }
  /** a round corner to the point x, z with the direction tx, tz */
  arc(x, z, tx, tz, v) { const A = this.P[this.P.length - 1], d = hypot(x - A.x, z - A.z); if (d < .6) return; const h = d * .40, x1 = A.x + A.tx * h, z1 = A.z + A.tz * h, x2 = x - tx * h, z2 = z - tz * h, n = max(2, ceil(d / 1.3)); for (let i = 1; i < n; i++) { const t = i / n, u = 1 - t, p = u * u * u, q = 3 * u * u * t, r = 3 * u * t * t, s = t * t * t, X = -3 * u * u * A.x + 3 * u * (u - 2 * t) * x1 + 3 * t * (2 * u - t) * x2 + 3 * t * t * x, Z = -3 * u * u * A.z + 3 * u * (u - 2 * t) * z1 + 3 * t * (2 * u - t) * z2 + 3 * t * t * z, l = hypot(X, Z) || 1; this.put(p * A.x + q * x1 + r * x2 + s * x, p * A.z + q * z1 + r * z2 + s * z, X / l, Z / l, v * this.k); } if (this.stop) this.stop.s2 = this.P[this.P.length - 1].s + 2; }
  /** bends take speed away, and brakes need their way before them */
  speeds() { const P = this.P; for (let i = max(1, this.i); i < P.length - 1; i++) { const p = P[i - 1], q = P[i + 1], w = abs(angDiff(atan2(p.tx, p.tz), atan2(q.tx, q.tz))), c = w / max(.5, q.s - p.s); P[i].v = min(P[i].v0, sqrt(2.3 / max(c, 1e-4))); } for (let i = P.length - 2; i >= this.i; i--) P[i].v = min(P[i].v, sqrt(P[i + 1].v ** 2 + 2 * 1.5 * (P[i + 1].s - P[i].s))); if (this.i > 40) { P.splice(0, this.i - 4); this.i = 4; } }
}
/** the shortest way over the roads as stretches a Track can follow. from, to: {r, s} */
export function way(from, to, cost) { const L = route(from, to, cost); if (!L) return null; for (const e of L) e.to = edgeTo(e.r, e.s1); return L; }

// ---------- vehicles that take part ----------
const DRIVERS = { oldtruck: ['farmer', 'hunter', 'farmhand'], pickup: ['farmhand', 'farmer', 'worker', 'hunter', 'mechanic'], sedan: ['shopkeeper', 'teacher', 'mother', 'oldlady', 'pastor', 'youngwoman'], wagon: ['mother', 'teacher', 'oldlady', 'shopkeeper'], compact: ['youngwoman', 'waitress', 'farmhand', 'teacher'], van: ['mechanic', 'worker', 'shopkeeper'], truck: ['worker', 'farmhand'], semi: ['worker', 'hunter'], bus: ['oldlady', 'teacher'], tractor: ['farmer', 'farmhand'], sheriff: ['deputy'], firetruck: ['fireman'] };
/** puts a vehicle onto the road and lets it drive. o: legs (else it wanders), k: how fast it likes to go */
export function enter(c, r, s, dir, o = {}) {
  const zs = c.wheels.map(w => w.z), T = c.T = { zf: max(...zs), zr: min(...zs), v: o.v ?? CLS[r.c][0] * .8, s: 0, k: o.k ?? rand(.86, 1.06), gap: 1e9, gv: 0, beat: Math.random() * .2, shift: 0, shiftTo: 0, wait: 0, acc: 0, st: 0, pitch: 0, roll: 0, sig: 0, lat: 0, pass: null, y: 0, pi: 0, rl: 0, fresh: 1, ...o }; const X = c.p.x + sin(c.yaw) * T.zf, Z = c.p.z + cos(c.yaw) * T.zf; T.way = new Track(X, Z, c.yaw, r, s, dir, o.legs || null, T.k * (o.fast || 1)); T.x = c.p.x + sin(c.yaw) * T.zr; T.z = c.p.z + cos(c.yaw) * T.zr; T.hx = c.yaw;
  c.mode = 'road'; c.onRouse = () => out(c); c.moved = true; movers.delete(c); traffic.add(c); if (!c.crew) c.crew = {}; return c;
}
/** no longer steered along the road: from here the driver only brakes */
function out(c) { traffic.delete(c); release(c); const T = c.T; c.D.driven = true; c.D.brake = c.tow ? .5 : 1; c.D.st = T.st; T.off = 0; loose.add(c); if (c.tow) { const t = c.tow; c.tow = null; t.master = null; } }
const release = c => { const T = c.T; if (T?.pass) { T.pass.n.locks?.delete(c); T.pass = null; } };
export function remove(c) { release(c); traffic.delete(c); loose.delete(c); if (c.tow) { retire(c.tow); c.tow = null; } for (const e of Object.values(c.crew || {})) if (e && e.inCar === c) vanish(e); retire(c); }
const vanish = e => { e.dispose(); const i = game.enemies.indexOf(e); if (i >= 0) game.enemies.splice(i, 1); };

// ---------- who sits inside ----------
const T2 = mkPose();
/** somebody in seat i of vehicle c; 0 is the driver */
export function sit(c, i, model, o = {}) {
  const seed = o.seed ?? floor((c.seed * 977 + i * 31) * 1000), e = new Person({ model, seed, x: c.p.x, z: c.p.z, y: c.p.y, yaw: c.yaw, st: 'fixed', k: { hp: 48, sp: 4.6, scale: 1, xp: 0, dmg: 6, reach: 1.9, name: 'Resident', ...o.k }, hat: /semi|truck|tractor/.test(c.name) ? undefined : o.hat, safe: o.safe }); e.name = nameOf(e.woman, h11(seed * .7), h11(seed * 1.9)); e.pockets = pocket(3, 22, { bar: .2, matches: .14, smokes: .1, apple: .1, jerky: .1 });
  e.inCar = c; e.seat = i; c.crew[i] = e; e.update = dt => ride(e, dt); e.hit = o => { e.hp -= (o.dmg || 0) * .4; if (e.hp <= 0 && !e.safe) thrownOut(e, o); return 0; }; e.ignite = () => {}; e.keepK = o.keep; game.enemies.push(e); ride(e, .016); return e;
}
function ride(e, dt) {
  const c = e.inCar, B = e.body, P = B.p, R = B.root, s = c.m.seats[min(e.seat, c.m.seats.length - 1)], sc = R.scale.x; e.age = (e.age || 0) + dt; if (c.gone) return false; const far = B.dist > 30; if (far && (e.skip = (e.skip || 0) + 1) % 3) { place(e, c, s, sc); return true; }
  sampleClip(e.seat ? 'seat' : 'drive', e.age / clips.drive.d * .6 + e.id * .37, P); if (!e.seat) { const h = c.m.helm, H = [s[0] + (h[0] - s[0]) / sc, s[1] + (h[1] - s[1]) / sc, s[2] + (h[2] - s[2]) / sc, h[3]], g = B.m.geo; const R0 = .195 / sc * (c.kind === 'bus' || c.kind === 'semi' || c.kind === 'fire' ? 1.2 : 1); holdWheel(g, P, H, s, clamp(c.d[42], -6, 6), R0); girdle(P, 0); holdWheel(g, P, H, s, clamp(c.d[42], -6, 6), R0); }
  const pl = game.player, d = pl ? pl.p.distanceTo(c.p) : 99, T = c.T, lk = B.lk; let ly = T ? clamp(T.st * .9, -.7, .7) : 0; if (e.eyes) ly = clamp(angDiff(c.yaw, atan2(e.eyes.x - c.p.x, e.eyes.z - c.p.z)), -1, 1); else if (d < 14 && T && T.v < 3) ly = clamp(angDiff(c.yaw, atan2(pl.p.x - c.p.x, pl.p.z - c.p.z)), -1, 1); else if (T?.pass && T.v < 5) ly = .7 * sin(e.age * 1.7); lk[0] = damp(lk[0], ly, 4, dt); lk[1] = damp(lk[1], 0, 4, dt); B.fist[0] = B.fist[1] = e.seat ? .3 : .8; B.fear = damp(B.fear || 0, e.fear || 0, 3, dt); if (e.sayT > 0) { e.sayT -= dt; B.talk = 1; } else B.talk = 0;
  place(e, c, s, sc); B.free = true; B.apply(P); e.uni(); return true;
}
function place(e, c, s, sc) { const g = e.body.m.geo, R = e.body.root; b.copy(g.hip).multiplyScalar(-sc); b.x += s[0]; b.y += s[1]; b.z += s[2]; b.applyQuaternion(c.q).add(c.p); R.position.copy(b); R.quaternion.copy(c.q); e.p.copy(b); e.v.copy(c.v); e.yaw = c.yaw; if (e.body.dist > 30) e.body.nudge?.(e.p); }
/** gets out beside the door and is one of the people from now on. m: watch, run, calm ... */
export function getOut(e, m = 'run', o = {}) {
  const c = e.inCar; if (!c) return e; const s = c.m.seats[min(e.seat, c.m.seats.length - 1)], sd = s[0] >= 0 ? 1 : -1; for (const k of [sd, -sd]) { c.world(k * (c.hw + .55), .4, s[2], a); a.y = groundAt(a.x, a.z, c.p.y + 1.2, .2); if (abs(a.y - c.p.y) < 1.4) break; } delete e.update; delete e.hit; delete e.ignite; e.inCar = null; if (c.crew) c.crew[e.seat] = null; c.left = true; e.p.copy(a); e.v.set(0, 0, 0); e.ground = true; e.yaw = atan2(a.x - c.p.x, a.z - c.p.z); e.body.free = false; e.st = 'live'; e.clip = null; e.fade = 0; e.legs.on = false; e.body.root.rotation.set(0, e.yaw, 0); if (!c.dead && (c.kind === 'car' || c.kind === 'pickup')) { const d = s[0] >= 0 ? 'doorL' : 'doorR'; if (s[2] > -.5) c.open(d, .95); } sfx.door(e.p, 1); if (o.raw) return e; adopt(e, m, o); return e;
}
function thrownOut(e, o) { const c = e.inCar; getOut(e, 'run', { raw: 1 }); adopt(e, 'run'); e.p.copy(c.world(e.seat ? -1 : 1, 1.5, 0, a)); e.st = 'live'; e.hp = 0; e.die(new V3(rand(-3, 3), 7, rand(-3, 3)).addScaledVector(c.v, .4), { ...o, fire: 1 }); }
function staff() { // the nearest few have somebody inside whom one can see
  const C = camera.position, L = [...traffic, ...loose].filter(c => !c.left && !c.dead).map(c => [c.p.distanceTo(C), c]).sort((p, q) => p[0] - q[0]); let n = 0, cap = quality.level === 'low' ? 3 : 6;
  for (const [d, c] of L) { const e = c.crew[0]; if (e && !c.keepCrew && (d > 74 || n >= cap + 2)) { vanish(e); c.crew[0] = null; if (c.crew[1] && !c.keepCrew) { vanish(c.crew[1]); c.crew[1] = null; } } else if (!e && d < 58 && n < cap) { const D = DRIVERS[c.name] || DRIVERS.sedan; sit(c, 0, c.pilot || D[h11(c.seed * 71) * D.length | 0]); n++; } if (c.crew[0]) n++; }
}

// ---------- what is in the way ----------
const OBS = []; function survey() {
  OBS.length = 0; const car = c => OBS.push({ c, x: c.p.x + sin(c.yaw) * c.zm, z: c.p.z + cos(c.yaw) * c.zm, yaw: c.yaw, w: c.hw, l: c.m.len / 2, vx: c.v.x, vz: c.v.z }); for (const c of traffic) { car(c); if (c.tow) car(c.tow); } for (const c of movers) if (c.mode !== 'road') car(c); for (const c of parked) if (c.moved && c.mode === 'park' && !c.wreck) car(c); for (const c of loose) if (c.mode === 'park') car(c);
  for (const e of game.enemies) if (!e.inCar && !e.gone && e.body.dist < 190) OBS.push({ e, x: e.p.x + e.v.x * .5, z: e.p.z + e.v.z * .5, yaw: 0, w: .3, l: .3, vx: 0, vz: 0, soft: e.dead ? 0 : .35 }); const P = game.player; if (P && !P.car && !P.dead && P.p.y - heightAt(P.p.x, P.p.z) < 2.4) OBS.push({ e: P, x: P.p.x + P.v.x * .3, z: P.p.z + P.v.z * .3, yaw: 0, w: .35, l: .35, vx: 0, vz: 0, soft: .35 }); if (P?.car && P.car.mode === 'park') car(P.car);
  for (const f of fires) if (f.r > .8) OBS.push({ fire: 1, x: f.p.x, z: f.p.z, yaw: 0, w: f.r, l: f.r, vx: 0, vz: 0, soft: 1 }); for (const f of blocks) f(OBS);
}
/** others can put things into the way: functions that push {x, z, yaw, w, l, vx, vz} */ export const blocks = [];
const near = (c, T, o, reach) => { // the nearest place of its way to o: [distance to its nose, to the right of the way, half width across]
  const P = T.way.P, X = c.p.x, Z = c.p.z, dx = o.x - X, dz = o.z - Z; if (dx * dx + dz * dz > (reach + 14) ** 2) return null; let bd = 1e9, bi = -1; for (let i = T.i0; i < P.length && P[i].s < T.s + reach + 6; i++) { const q = P[i], d = (o.x - q.x) ** 2 + (o.z - q.z) ** 2; if (d < bd) { bd = d; bi = i; } } if (bi < 0) return null; const q = P[bi], ex = o.x - q.x, ez = o.z - q.z, an = o.yaw - atan2(q.tx, q.tz), ca = abs(cos(an)), sa = abs(sin(an)); return { s: q.s + ex * q.tx + ez * q.tz, lat: -ex * q.tz + ez * q.tx, w: ca * o.w + sa * o.l, l: ca * o.l + sa * o.w, v: o.vx * q.tx + o.vz * q.tz }; };
function look(c, T) {
  const v = T.v, reach = clamp(9 + v * 1.7 + v * v * .24, 14, 96), nose = c.m.box[4] - T.zf, W = T.way, P = W.P; T.gap = 1e9; T.gv = 0; T.by = null; T.i0 = max(0, W.i - 1); let sir = null;
  for (const o of OBS) { if (o.c === c || o.c && o.c === c.tow) continue; const q = near(c, T, o, reach); if (o.c?.siren && !c.siren && c.p.distanceTo(o.c.p) < 75) sir = o.c; if (!q || q.s < T.s + nose * .3) continue; const side = q.lat - T.shiftTo; if (abs(side) - q.w - c.hw > (o.soft ?? .3) + (q.v < -2 ? -.15 : 0)) continue; const still = abs(q.v) < .5 && !traffic.has(o.c), g = q.s - q.l - (T.s + nose) - (still ? 3.4 : 0); if (g < T.gap) { T.gap = g; T.gv = max(0, q.v); T.by = o; T.bq = q; } }
  // the next crossing
  for (let i = T.i0; i < P.length && P[i].s < T.s + reach + 30; i++) { const st = P[i].st; if (!st) continue; const d = P[i].s - (T.s + nose); if (d < -1.4) continue; T.sig = abs(st.turn) > .5 && d < 46 ? (st.turn > 0 ? 2 : 1) : 0; if (T.pass === st || d > v * v / 3.4 + 12) break; if (go(c, T, st, d)) { if (T.pass) release(c); T.pass = st; (st.n.locks ||= new Map()).set(c, st); T.passT = time.t; } else if (d < T.gap) { T.gap = max(.05, d + .5); T.gv = 0; T.by = null; T.held = st; } break; }
  const st = T.pass; if (st && (T.s - (c.m.len + (c.tow ? 13 : 0)) + nose > (st.s2 || st.s + 12) || time.t - T.passT > 25)) { release(c); T.sig = 0; }
  // makes room for a siren; steers round what stands there for good
  T.yield = sir ? 1 : 0; const by = T.by, q = T.bq; if (v < .5 && T.gap < 6) T.wait += .13; else T.wait = max(0, T.wait - .06); if (by && T.wait > 1.5 && (by.e || by.c === game.player?.car) && time.t > (T.honk || 0)) { T.honk = time.t + rand(2.4, 6); Math.random() < .55 && c.m.mass < 4000 ? sfx.toot(c) : sfx.horn(c, .7 + .3 * h11(c.seed)); if (c.crew[0]) tell(c.crew[0], 'car', 1); }
  if (by && T.wait > (by.e ? 5 : 2.4) && !by.fire && !c.siren || by && c.siren && T.gap < 14 && v < 6) { const to = q.lat - q.w - c.hw - .75; if (to > -5.4 && !OBS.some(o => { if (o === by || o.c === c) return false; const n = near(c, T, o, 46); return n && n.s > T.s && abs(n.lat - to) < n.w + c.hw + .3 && (n.v < -1 || n.s < q.s + q.l + 8); })) { T.shiftTo = to; T.back = q.s + q.l + c.m.len * .6 + 3; T.wait = 0; } } if (T.back && T.s > T.back) { T.back = 0; T.shiftTo = 0; } if (!T.back) T.shiftTo = sir ? 1.1 : 0;
}
function go(c, T, st, d) { // may it cross?
  const L = st.n.locks; if (L) for (const [o, s] of L) { if (o === c || o.gone) { L.delete(o); continue; } if (s.r === st.r) continue; if (!(s.major && s.straight && st.major && st.straight)) return T.wait > 14; } if (c.siren) return true;
  if (st.sig) { const g = signal(st.sig); if (g === 0) return false; if (g === 1) return d < T.v * T.v / 7; if (g === 4 && d > 2.6) return false; } else if (st.minor) { if (d > 2.8) return false; } else return true;
  if (T.wait > 11) return true; const n = st.n, own = st.r; for (const o of OBS) { if (!o.c || o.c === c || o.c.tow === c) continue; const dx = n.x - o.x, dz = n.z - o.z, l = hypot(dx, dz), v = (o.vx * dx + o.vz * dz) / (l || 1); if (l > 90 || v < 1.5 || l / v > 4.6) continue; const T1 = o.c.T; if (T1 && traffic.has(o.c)) { const r1 = T1.road; if (r1 === own || st.sig && st.turn > -.5 && r1?.c === own.c) continue; } return false; } return true;
}

// ---------- one frame of one vehicle ----------
const hAt = (x, z, y, fine) => fine ? groundAt(x, z, y + .9, .05) : heightAt(x, z);
function ground(c, dt, T, fine, hitch) { // on its wheels, leaning a little when it brakes or turns
  const k = cos(c.yaw), s = sin(c.yaw), W = c.wheels, hx = W[0].x, { zf, zr } = T, g = (x, z) => hAt(c.p.x + x * k + z * s, c.p.z - x * s + z * k, T.y, fine), b0 = g(hx, zr), b1 = g(-hx, zr), r = (b0 + b1) / 2; let f, ro = b0 - b1; if (hitch !== undefined) f = hitch; else { const a0 = g(hx, zf), a1 = g(-hx, zf); f = (a0 + a1) / 2; ro = (ro + a0 - a1) / 2; } const y = lerp(r, f, -zr / (zf - zr || 1)), pi = -atan2(f - r, zf - zr || 1), rl = atan2(ro, 2 * hx), q = 1 - Math.exp(-14 * dt); if (T.fresh) { T.y = c.p.y = y; T.pi = pi; T.rl = rl; T.fresh = 0; } c.p.y = abs(y - c.p.y) > .6 ? y : c.p.y + (y - c.p.y) * min(1, q * 1.6); T.y = c.p.y; T.pi += (pi - T.pi) * q; T.rl += (rl - T.rl) * q; c.q.setFromEuler(E3.set(T.pi + T.pitch, c.yaw, T.rl + T.roll)); for (const w of W) { w.lift = w.z * T.pitch - w.x * T.roll; }
}
function drive(c, dt) {
  const T = c.T, W = T.way, P = W.P, dist = c.p.distanceTo(camera.position), nose = c.m.box[4] - T.zf; if ((T.beat -= dt) < 0) { T.beat += dist > 150 ? .25 : .13; if (T.beat < 0) T.beat = .13; look(c, T); } while (W.i < P.length - 2 && P[W.i + 1].s <= T.s) W.i++; let n = 0; while (!W.end && P[P.length - 1].s - T.s < 130 && n++ < 6) W.grow();
  const p = P[W.i], q = P[W.i + 1] || p, f = clamp((T.s - p.s) / (q.s - p.s || 1)), v0 = max(.01, lerp(p.v, q.v, f)) * (T.yield ? .45 : 1), A = c.m.mass > 4500 ? .95 : c.kind === 'tractor' ? .7 : 1.9, B = 2.6; const top = c.kind === 'tractor' ? 7.4 : c.m.mass > 7000 && !c.siren ? 20 : 99, vt = min(v0, top), v = T.v; if (T.gap < 1e8) T.gap -= (v - T.gv) * dt;
  let acc = v > vt ? max(-3.2, (vt - v) * 1.6) : A * (1 - (v / vt) ** 4); if (T.gap < 1e8) { const s = 1.9 + v * .95 + max(0, v * (v - T.gv) / (2 * sqrt(A * B))); acc = min(acc, A * (1 - (s / max(T.gap, .25)) ** 2)); if (T.gap < .4 && T.gv < .2) acc = min(acc, -6); } acc = clamp(acc, -7.5, A); T.v = max(0, v + acc * dt); if (T.v < .06 && acc <= 0) T.v = 0; T.acc = damp(T.acc, (T.v - v) / (dt || 1), 6, dt);
  T.s += T.v * dt; T.road = p.r || T.road; const L = T.zf - T.zr; T.shift += clamp(T.shiftTo - T.shift, -T.v * dt * .30, T.v * dt * .30); const g = clamp((T.s - p.s) / (q.s - p.s || 1)), tx = lerp(p.tx, q.tx, g), tz = lerp(p.tz, q.tz, g), X = lerp(p.x, q.x, g) - tz * T.shift, Z = lerp(p.z, q.z, g) + tx * T.shift; let dx = X - T.x, dz = Z - T.z; const l = hypot(dx, dz) || 1; dx /= l; dz /= l; T.x = X - dx * L; T.z = Z - dz * L; const yaw = atan2(dx, dz), wy = clamp(angDiff(c.yaw, yaw) / (dt || 1), -2, 2); T.lat = damp(T.lat, wy * T.v, 5, dt);
  c.yaw = yaw; c.p.x = T.x - dx * T.zr; c.p.z = T.z - dz * T.zr; const soft = c.m.mass > 4500 ? .006 : .010, off = dist < 90 && T.v > 1 ? surfaceAt(c.p.x, c.p.z) !== PAVED : false, rough = off ? sin(T.s * 2.1 + c.seed * 40) * sin(T.s * 1.27) * .007 * min(1, T.v / 7) : 0; T.pitch = damp(T.pitch, -T.acc * soft + rough, 7, dt); T.roll = damp(T.roll, T.lat * soft * .9 + rough, 7, dt); const st = clamp(angDiff(yaw, atan2(tx, tz)) + T.shift * 0, -.62, .62); T.st = damp(T.st, st, 12, dt); T.y = c.p.y;
  c.v.set(dx * T.v, 0, dz * T.v); c.w.set(0, wy, 0); const fine = dist < 70 || T.road?.bridge; const own = c.solids; for (const s of own) s.ghost = true; ground(c, dt, T, fine || dist < 160); for (const s of own) s.ghost = false; for (const w of c.wheels) { w.spin += T.v * dt / w.r; w.turn = T.st * w.front; } if (dist < 60) c.steerTo(T.st * 4.4);
  const on = lit(c), rev = T.sig; c.lamps(on ? 1 : 0, on ? 1 : 0, T.acc < -.5 || T.v < .2 ? 1 : 0, rev); if (on && dist < 240) beams(c, 1); c.sync(); if (dist < 200) c.moveSolids(); const rec = c.rec; if (rec) { c.world(0, c.h * .45, c.zm, rec.m.position); cellOf(rec); }
  if (T.v > 1.2 && dist < 90) runOver(c); if (off && dist < 110 && T.v > 4 && (T.dust = (T.dust || 0) - dt) < 0) { T.dust = .07; const e = Math.random() < .5 ? 1 : -1; fx.smoke(c.world(c.wheels[0].x * e, .1, T.zr - .3, a), b.set(rand(-.5, .5) + wind.x * wind.k * .5, rand(.4, 1.1), rand(-.5, .5) + wind.z * wind.k * .5), .8, 1.7, .16 + T.v * .006, 0, 2.2); }
  if (c.tow) trail(c, c.tow, dt, fine); if (W.end && T.v < .05 && P[P.length - 1].s - T.s < 2.5) { T.done = (T.done || 0) + dt; if (T.done > .3 && c.onArrive) { const f = c.onArrive; c.onArrive = null; f(c); } }
}
/** the trailer runs after its tractor */
function trail(c, t, dt, fine) { const T = t.T, h = c.m.hitch || [0, 1.17, -2.41], pin = t.m.pin || [0, 1.17, 5.95]; c.world(h[0], h[1], h[2], a); let dx = a.x - T.x, dz = a.z - T.z; const l = hypot(dx, dz) || 1, L = pin[2] - T.zr; dx /= l; dz /= l; T.x = a.x - dx * L; T.z = a.z - dz * L; t.yaw = atan2(dx, dz); t.p.x = a.x - dx * pin[2]; t.p.z = a.z - dz * pin[2]; const d = c.T; t.v.copy(c.v); for (const s of t.solids) s.ghost = true; ground2(t, a.y - pin[1], pin[2], dt, fine); for (const s of t.solids) s.ghost = false; for (const w of t.wheels) w.spin += d.v * dt / w.r; const o = c.d; t.lamps(0, o[13], o[14], o[15]); t.sync(); t.moveSolids(); if (t.rec) { t.world(0, t.h * .45, t.zm, t.rec.m.position); cellOf(t.rec); } }
function ground2(t, yf, zf, dt, fine) { const T = t.T, k = cos(t.yaw), s = sin(t.yaw), hx = t.wheels[0].x, zr = T.zr, g = x => hAt(t.p.x + x * k + zr * s, t.p.z - x * s + zr * k, t.p.y, fine), b0 = g(hx), b1 = g(-hx), r = (b0 + b1) / 2; t.p.y = lerp(r, yf, -zr / (zf - zr)); t.q.setFromEuler(E3.set(-atan2(yf - r, zf - zr), t.yaw, atan2(b0 - b1, 2 * hx) * .5)); }
/** headlamps come on one after the other when it gets dark, and in fog */
const lit = c => day.lamps > .16 + .3 * h11(c.seed * 13.7) || c.siren && day.lamps > .02;

// ---------- where they come from and where they go ----------
const LIMIT = { low: 8, high: 15, ultra: 22 }, KIND = [['pickup', 26], ['sedan', 26], ['wagon', 13], ['compact', 9], ['oldtruck', 7], ['van', 8], ['truck', 5], ['semi', 5], ['tractor', 3], ['sheriff', 2.4], ['bus', 0]]; let sT = 0, vT = 0, beat = 0; export const flow = { k: 1 };
function kindFor(r) { const h = day.h, L = KIND.map(([n, w]) => [n, n === 'semi' ? (r.c === 'hwy' ? w * 1.6 : 0) : n === 'tractor' ? (r.c === 'county' && h > 7 && h < 18 ? w * 3 : 0) : n === 'bus' ? (h > 6.7 && h < 8.3 || h > 14.5 && h < 16.3 ? 7 : 0) : n === 'sheriff' ? ([...traffic].some(c => c.name === 'sheriff') ? 0 : w) : w]); let u = Math.random() * L.reduce((s, q) => s + q[1], 0); for (const [n, w] of L) if ((u -= w) < 0) return n; return 'sedan'; }
const want = () => { const h = day.h, k = h > 6.5 && h < 9 ? 1.1 : h < 18.5 && h > 6.5 ? 1 : h < 21.5 && h > 5 ? .7 : .3; return Math.round((LIMIT[quality.level] || 15) * k * flow.k); };
const seen = (x, y, z, r) => { a.set(x, y + 1, z).sub(camera.position); const d = a.length(); if (d > r) return false; camera.getWorldDirection(b); return a.dot(b) > d * .30; };
/** one more vehicle somewhere out of sight, more often than not on its way towards the player. now: at the very beginning it may be anywhere */
function spawn(P, now) {
  for (let t = 0; t < 7; t++) {
    const an = rand(6.283), R = now ? rand(46, 330) : rand(165, 340), q = nearRoad(P.x + sin(an) * R, P.z + cos(an) * R, 70, r => rank(r) > 1); if (!q) continue; const { r } = q, d = hypot(q.x - P.x, q.z - P.z); if (d < (now ? 42 : 140) || d > 350 || rank(r) < 3 && Math.random() < .5 || !now && seen(q.x, q.y, q.z, 290)) continue; let dir = Math.random() < .5 ? 1 : -1; const to = (P.x - q.x) * q.dx + (P.z - q.z) * q.dz; if (Math.random() < .72) dir = to > 0 ? 1 : -1; if (q.s < 25 || q.s > r.len - 25) continue; const nx = r.nodes.filter(n => (n.s - q.s) * dir > 12); if (!nx.length) continue;
    const name = kindFor(r), o = roadPoint(r, q.s, dir * CLS[r.c][1]), yaw = atan2(o.dx * dir, o.dz * dir), gap = name === 'semi' ? 34 : 20; if ([...traffic].some(c => hypot(c.p.x - o.x, c.p.z - o.z) < gap) || [...movers].some(c => hypot(c.p.x - o.x, c.p.z - o.z) < 24)) continue; return launch(name, r, q.s, dir, o, yaw);
  } return null;
}
export function launch(name, r, s, dir, o, yaw, opt = {}) {
  const rural = r.c === 'county' ? .3 : 0, c = stand(name, o.x, o.z, yaw, { dust: .1 + rural + Math.random() * .4, wear: Math.random() * Math.random() * (name === 'oldtruck' ? 1.2 : .7), seed: Math.random() * .97 + .01, ...opt.look }); for (const s of c.solids) s.ghost = true; c.p.y = groundAt(o.x, o.z, o.y + 1.2, .05); for (const s of c.solids) s.ghost = false; enter(c, r, clamp(s + dir * 3, 1, r.len - 1), dir, opt); c.T.fresh = 1; c.T.y = c.p.y;
  if (name === 'semi') { const t = stand('trailer', o.x - sin(yaw) * 8.36, o.z - cos(yaw) * 8.36, yaw, { seed: Math.random(), dust: .4, wear: .4 }); c.tow = t; t.master = c; t.mode = 'road'; const zr = min(...t.wheels.map(w => w.z)); t.T = { zr, zf: max(...t.wheels.map(w => w.z)), x: t.p.x + sin(yaw) * zr, z: t.p.z + cos(yaw) * zr }; } return c;
}
/** a car that was only bumped finds back onto its lane */
function resume(c) { const q = nearRoad(c.p.x, c.p.z, 6, r => rank(r) > 1); if (!q) return false; const dir = sin(c.yaw) * q.dx + cos(c.yaw) * q.dz > 0 ? 1 : -1, T = c.T, X = c.p.x + sin(c.yaw) * T.zf; void X; loose.delete(c); movers.delete(c); const s = clamp(q.s + dir * (T.zf + 1), 1, q.r.len - 1); if (c.D) Object.assign(c.D, { driven: false, brake: 0, gas: 0 }); enter(c, q.r, s, dir, { v: 0 }); c.T.y = c.p.y; c.T.pi = 0; c.T.rl = 0; return true; }

// ---------- once a frame ----------
/** the driver of a car that was hit, shot at or set alight decides what to do */
function upset(c, dt) {
  const T = c.T, D = c.D, v = c.v.length(), e = c.crew[0], P = game.player; T.off += dt; if (c.dead) { for (const q of Object.values(c.crew)) if (q?.inCar === c) thrownOut(q, { dmg: 99 }); c.left = true; } if (D && !c.left) { D.driven = v > .5; D.brake = 1; } const hurt = c.hp < c.max * .72 || c.fire > 0 || c.D?.up < .5, bad = hurt || c.scare;
  if (!c.left && v < 2.2 && T.off > .6) { if (bad) { const m = c.hp < c.max * .4 || c.fire || c.scare ? 'run' : 'watch'; for (const q of Object.values(c.crew)) if (q?.inCar === c) { getOut(q, m); if (m === 'run') { q.fear = 1.8; (q.wp ||= new V3()).copy(c.p); q.why = { k: 'fire', p: c.p }; } tell(q, m === 'run' ? 'run' : 'car', 2); } c.left = true; } else if (T.off > 3.2 && v < .3) { if (e && T.off < 3.4) tell(e, 'car', 1); if (!resume(c)) { if (e) getOut(e, 'watch'); c.left = true; } return; } }
  const d = c.p.distanceTo(P.p); if (c.left && d > 235 || d > 420) remove(c);
}
/** something terrible close by: they don't wait in line for it */
const SCARE = new V3(); export function scareCars(p, r, w = 1) { for (const c of traffic) if (!c.siren && c.p.distanceTo(p) < r) { const T = c.T; SCARE.copy(p).sub(c.p); const front = SCARE.x * sin(c.yaw) + SCARE.z * cos(c.yaw) > 0; if (T.hurry) continue; if (front && SCARE.length() < r * .5 && w > .6 && T.v < 12) { c.scare = 1; rouse(c); } else { T.way.k *= 1.25; for (const p of T.way.P) { p.v0 *= 1.25; p.v *= 1.2; } T.hurry = 1; } } for (const c of loose) if (c.p.distanceTo(p) < r * .4) c.scare = 1; }
export function tickTraffic(dt, P) {
  if (dt <= 0 || !roads.length) return; const t0 = performance.now(); beat++; if (beat % 3 === 0 || !OBS.length) survey(); for (const v of events) if (!v.cars) { v.cars = 1; if (v.k === 'blast') scareCars(v.p, 34 + 26 * v.w, v.w); else if (v.k === 'shot') scareCars(v.p, 30, .9); } for (const c of [...traffic]) { if (c.gone) { traffic.delete(c); continue; } if (c.dead || c.fire > 0) { rouse(c); continue; } drive(c, dt); } for (const c of [...loose]) c.gone ? loose.delete(c) : upset(c, dt);
  if ((sT -= dt) < 0) { sT = .25; const n = [...traffic].filter(c => !c.keepCrew).length; for (const c of traffic) { if (c.keep || c.siren) continue; const d = hypot(c.p.x - P.x, c.p.z - P.z), T = c.T; if (d > 390 || d > 150 && T.way.end && T.v < .3 && !seen(c.p.x, c.p.y, c.p.z, 300) || abs(c.p.x) > 1950 || abs(c.p.z) > 1950 || n > want() + 2 && d > 220 && !seen(c.p.x, c.p.y, c.p.z, 320)) { remove(c); break; } } if (n < want()) spawn(P, false); } if ((vT -= dt) < 0) { vT = .22; staff(); }
  trafficInfo.n = traffic.size; trafficInfo.ms = lerp(trafficInfo.ms, performance.now() - t0, .05);
}
/** after a jump to another place the roads there are busy at once */
export function fillRoads(P) { for (const c of [...traffic, ...loose]) if (!c.keep) remove(c); for (let i = 0; i < want() * 3 && traffic.size < want(); i++) spawn(P, true); survey(); }
export function clearTraffic() { for (const c of [...traffic, ...loose]) remove(c); for (const n of nodes) n.locks = null; }
