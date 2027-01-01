// What happens to vehicles: where they stand in the county, what blows, crashes, flames and blasts do to them, and how they come back once nobody looks.
import { hypot } from './num.js';
import * as THREE from 'three';
import { V3, clamp, lerp, rand, damp, time, camera, scene } from './core.js';
import { Car, cars, models, carB } from './cars.js'; import { move, setup, onHit, nearest, GRAV, surfaceAt, PAVED } from './drive.js';
import { land, heightAt, groundAt, solids, boxSolid, addSolid, delSolid } from './land.js';
import { hooks, addThing, dropThing, cellOf, wake, hurtProp, explode, chunks } from './world.js';
import { fx, light, groundFire, scorch } from './fx.js'; import { sfx } from './audio.js'; import { game, shake } from './state.js';
import { breakFence } from './fences.js'; import { world } from './place.js'; import { h11, glow } from './lamps.js'; import { rumble } from './input.js'; import { stir } from './leaves.js'; import { day } from './day.js';  import { wind } from './plants.js'; import { sources } from './folk.js';
const { sin, cos, abs, max, min, PI, atan2 } = Math, UP = new V3(0, 1, 0), a = new V3(), b = new V3(), d = new V3(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), m4 = new THREE.Matrix4(), one = new V3(1, 1, 1);
/** moving freely | damaged, hot or burning | standing about since the beginning */
export const movers = new Set(), hot = new Set(), parked = [];
const place = c => { const p = c.rec; c.world(0, c.h * .45, c.zm, p.m.position); cellOf(p); };
/** from now on the car can be hit, pushed, burned and blown up */
export function enlist(c) {
  const [hw, y0, z0, y1, z1] = c.m.box, p = c.rec = { car: c, it: { name: 'car', s: 1, m: { bb: [-hw, y0, z0, hw, y1, z1], info: {}, lights: [] }, solids: c.solids, M: c.M }, k: { kg: c.m.mass, hp: c.max, stuff: 'metal', hold: 0, fuel: 1 }, kind: 'barrel', s: min(2.8, c.m.len * .45), c: new V3(0, y1 * .45, c.zm), e: new V3(hw, y1 / 2, c.m.len / 2), m: { position: new V3(), quaternion: c.q }, b: null, hp: c.max, heat: 0, burn: .5, lit: false, dead: false, moved: false, em: 0, boom: 0, near: (v, o) => nearest(c, v, o) };
  c.solid(true, p); c.home ||= c.p.clone(); c.homeYaw ??= c.yaw; c.heat = 0; c.fire = 0; c.fuse = 0; c.char = c.d[16]; c.em = 0; c.t1 = 0; c.world(0, c.h * .45, c.zm, p.m.position); addThing(p); return c;
}
export function retire(c) { movers.delete(c); hot.delete(c); for (const w of loose.filter(w => w.c === c)) loose.splice(loose.indexOf(w), 1); if (c.rec) { c.rec.dead = true; dropThing(c.rec); } c.dispose(); }
/** wakes a standing or driving vehicle: from here on the laws of motion have it */
export function rouse(c) { if (c.mode === 'dyn' || c.m.kind === 'trailer' || c.gone) return c.mode === 'dyn'; const was = c.mode; setup(c); c.mode = 'dyn'; c.moved = true; c.D.still = 0; movers.add(c); if (was !== 'road') { c.v.set(0, 0, 0); c.w.set(0, 0, 0); } c.onRouse?.(was); return true; }

// ---------- being hit ----------
const mine = c => c === game.player?.car; let shown = 0;
/** dmg as for people; imp: change of speed for something of 15 kg; at: where */
export function hurtCar(c, dmg, imp, at, blast) {
  if (c.gone || c.boomT && time.t - c.boomT < .35) return; const P = game.player; nearest(c, at || P.mid, a); c.local(a, b); if (dmg > 5) c.dent(b, clamp(dmg * (blast ? .0035 : .006), .03, .30)); if (!c.dead) { c.hp -= dmg * (blast ? .95 : .85); c.rec.hp = c.hp; }
  if (imp) { const l = imp.length(), k = min(1.15, (blast ? 330 : 240) / c.m.mass); if (l * k > .35 && rouse(c)) { c.v.addScaledVector(imp, k); c.v.y += l * k * (blast ? .22 : .05); d.copy(a).sub(c.p).setY(0); c.w.y += clamp((d.z * imp.x - d.x * imp.z) * k * .10, -2.2, 2.2); if (blast) { c.w.x += rand(-.6, .6) * l * k * .3; c.w.z += rand(-.6, .6) * l * k * .3; } } }
  if (dmg > 13 && c.glass < 1) { c.glass = 1; sfx.glass?.(a, .5); } if (dmg > 44 && c.glass < 2) breakGlass(c); hot.add(c); c.onHurt?.(dmg, blast);
  if (c.hp <= 0 && !c.dead) { if (c.hp < -c.max * .35) c.fuse = c.fire > 0 ? min(c.fuse, c.fire + .25) : .25; if (!c.fire) ignite(c, c.fuse || 0); }
}
export function breakGlass(c) { if (c.glass >= 2) return; c.glass = 2; const n = c.m.seats?.[0] || [.4, .9, 0]; chunks(c.world(0, n[1] + .4, n[2] + .3, a), 9, 'glass', 0, 3.4, 1.3); sfx.glass?.(a, 1); }
export function ignite(c, fuse) { if (c.fire > 0 || c.dead) return; c.fire = .01; c.fuse = fuse || rand(7.5, 11); c.rec.lit = true; hot.add(c); sfx.ignite(c.p); c.onFire?.(); game.noise?.(c.p, 'fire', .5); }
/** the tank goes up: the car jumps, doors and bonnet fly open, wheels roll away */
export function explodeCar(c, who = null) {
  if (c.dead) return; const k = clamp(1750 / c.m.mass, .14, 1.15), big = c.m.mass > 4500 ? 1.7 : 1.3; c.dead = true; c.hp = 0; c.boomT = time.t; c.rec.lit = true; const at = c.world(0, .7, c.zm - .6).clone(); if (mine(c)) c.onBoom?.(at); explode(at, big, 1, who); chunks(at, 12, 'metal', .8, 11, 1.35, [c.d[0] * 2.2, c.d[1] * 2.2, c.d[2] * 2.2]); chunks(at, 7, 'scrap', .9, 8, 1); breakGlass(c); c.lamps(-1, -1, 0, 0); c.beacon = 0;
  if (rouse(c)) { c.v.y += rand(5.6, 7.4) * k; c.v.x += rand(-1.6, 1.6) * k; c.v.z += rand(-1.6, 1.6) * k; c.w.x += rand(1.2, 2.6) * (Math.random() < .5 ? -1 : 1) * k; c.w.z += rand(-1.5, 1.5) * k; c.w.y += rand(-1, 1) * k; }
  if (c.m.hinge?.hood) c.open('hood', rand(1, 1.75)); for (const n of ['doorL', 'doorR', 'doorL2', 'doorR2']) if (c.m.hinge?.[n.replace('R', 'L')] && Math.random() < .6) c.open(n, rand(.4, 1.25)); if (c.m.hinge?.trunk && c.name !== 'wagon' && Math.random() < .6) c.open('trunk', (c.m.kind === 'pickup' ? -1 : 1) * rand(.6, 1.4));
  for (let i = 0; i < 4; i++) c.dent({ x: rand(-1, 1) * c.hw, y: rand(.5, 1), z: rand(c.m.box[2], c.m.box[4]) * .8 }, rand(.14, .34)); for (const w of c.wheels) if (w.on && Math.random() < .34) flyOff(c, w, 5); c.fire = 30 + rand(12); c.t1 = 0; hot.add(c); const after = c.onDead; c.onDead = null; after?.(who); game.crime?.(at, 'car');
}
// ---------- wheels that come off roll on by themselves ----------
const loose = [];
function flyOff(c, w, up = 2) { if (!w.on || !w.it) return; w.on = false; w.touch = false; c.wheelAt(w, m4); const p = new V3().setFromMatrixPosition(m4), out = d.set(w.side, 0, 0).applyQuaternion(c.q); loose.push({ c, w, p, v: c.v.clone().addScaledVector(out, rand(2, 6)).add(b.set(rand(-1.5, 1.5), rand(.5, 1) * up, rand(-1.5, 1.5))), h: atan2(c.v.x + out.x * .4, c.v.z + out.z * .4), s: 0, lay: 0, t: 0 }); }
function tickLoose(dt) {
  for (let i = loose.length; i--;) { const o = loose[i], { p, v, w } = o; o.t += dt; if (o.lay >= 1 || !w.it) { loose.splice(i, 1); continue; } v.y -= 15 * dt; p.addScaledVector(v, dt); const g = groundAt(p.x, p.z, p.y, .1) + lerp(w.r, .11, o.lay), sp = hypot(v.x, v.z); if (p.y < g) { p.y = g; if (v.y < -1.4) { v.y *= -.42; sfx.knock('barrel', p, .25); } else v.y = 0; const f = Math.exp(-(.28 + (surfaceAt(p.x, p.z) === PAVED ? 0 : .5)) * dt); v.x *= f; v.z *= f; if (sp < 1.7) o.lay = min(1, o.lay + dt * (.5 + o.lay * 3)); }
    if (sp > .4) { const y = atan2(v.x, v.z); o.h += clamp(atan2(sin(y - o.h), cos(y - o.h)), -4 * dt, 4 * dt); } o.s += sp * dt / w.r; q0.setFromAxisAngle(UP, o.h); q1.setFromAxisAngle(b.set(0, 0, 1), o.lay * 1.45); q0.multiply(q1); q1.setFromAxisAngle(b.set(1, 0, 0), o.s); q0.multiply(q1); m4.compose(p, q0, one); w.world = [p.clone(), q0.clone()]; carB.body.setMatrixAt(w.it.id, m4); w.it.x = p.x; w.it.y = p.y; w.it.z = p.z; const k = ((p.z + 2048) / 64 | 0) * 64 + ((p.x + 2048) / 64 | 0); if (w.it.key !== k) carB.body.recell(w.it, k); }
}

// ---------- crashes ----------
onHit.wake = wake;
onHit.wakeCar = (c, by, sp) => { if (c.mode === 'dyn') return; if (c.mode === 'road' && sp < 1) return; rouse(c); };
onHit.bump = (c, p, sp) => { if (time.t - (p.bt || 0) < .15) return; p.bt = time.t; sfx.knock(p.kind, p.m.position, clamp(sp / 9, .15, 1.2)); if (sp > 4) hurtProp(p, sp * 2.4, null); if (sp > 7 && p.k.kg > 30) scar(c, p.m.position, sp * .12); };
onHit.fence = (c, e, sp) => { if (!breakFence(e)) return; nearest(c, b.set(c.p.x + sin(c.yaw) * 9, c.p.y + .6, c.p.z + cos(c.yaw) * 9), a); chunks(a, 6, 'wood', 0, min(7, 2 + sp * .4), .8); sfx.crack(a); if (sp > 8) { scar(c, a, .5); } if (mine(c)) { shake(.12, .3); rumble(.4, .3, 90); } game.noise?.(a, 'car', .4); };
const scar = (c, at, deep) => { c.local(at, b); const x = c.m.box; b.set(clamp(b.x, -c.hw, c.hw), clamp(b.y, x[1], x[3]), clamp(b.z, x[2], x[4])); c.dent(b, clamp(deep * .05, .02, .2)); };
onHit.crash = (c, at, n, dv, other) => {
  const near = at.distanceTo(camera.position); if (dv > 1 && time.t - (c.crT || 0) > .13 && near < 160) { c.crT = time.t; sfx.crash?.(at, dv); if (dv > 2) fx.sparks(at, min(26, dv * 3 | 0), 3 + dv * .5, d.copy(n).multiplyScalar(.6)); if (mine(c)) { shake(clamp(dv * .05, .06, .8), .8); rumble(clamp(dv / 9), clamp(dv / 6), 120 + dv * 14); } }
  // one crash is many small shoves within a few hundredths of a second: they count together
  const age = time.t - (c.hitT || -9), had = age < .5 ? c.hitV * Math.exp(-age * 3) : 0; c.hitT = time.t; dv = c.hitV = Math.sqrt(had * had + dv * dv + 1.2 * had * dv); if (dv < 2.1) return; at = d.copy(at); c.local(at, b); const x = c.m.box; b.set(clamp(b.x, -c.hw, c.hw), clamp(b.y, .5, x[3]), clamp(b.z, x[2], x[4])); const front = b.z > x[4] * .6; c.dent(b, clamp((dv - 1.4) * .025, .03, .42)); const cost = v => v > 2 ? (v - 2) * 3 + max(0, v - 6) ** 2 * .75 : 0, hurt = (cost(dv) - cost(had)) * (c.tough || 1); if (!c.dead) { c.hp -= hurt; c.rec.hp = c.hp; } hot.add(c); c.onHurt?.(hurt, false);
  if (dv > 5 && c.glass < 1) c.glass = 1; if (dv > 10.5) breakGlass(c); if (front && dv > 7 && c.m.hinge?.hood && !c.opened('hood')) c.open('hood', rand(.2, .75)); if (dv > 5) chunks(at, min(9, dv * .7 | 0), 'metal', .1, 3 + dv * .3, .8, [c.d[0] * 2.2, c.d[1] * 2.2, c.d[2] * 2.2]); if (front && dv > 4) { const l = c.m.lamps?.head?.length; if (l) chunks(at, 4, 'glass', 0, 3, .8); if (dv > 9 && c.d[12] >= 0) c.dim = max(c.dim || 0, dv > 14 ? 1 : .5); }
  if (dv > 12) for (const w of c.wheels) if (w.on && Math.random() < .2 && c.hp < c.max * .3) { flyOff(c, w, 2); break; } game.noise?.(at, 'car', clamp(dv / 9, .3, 1.2)); if (mine(c) && dv > 6) game.player.knock?.((dv - 5) * 1.6);
  if (c.hp <= 0 && !c.dead && !c.fire) ignite(c, rand(5, 8));
};
/** people in the way */
export function runOver(c) {
  const sp = hypot(c.v.x, c.v.z), [hw, , z0, y1, z1] = c.m.box, k = cos(c.yaw), s = sin(c.yaw), P = game.player, test = e => { const dx = e.p.x - c.p.x, dz = e.p.z - c.p.z; if (abs(dx) + abs(dz) > c.m.r * 2 + 3) return false; const lx = dx * k - dz * s, lz = dx * s + dz * k, dy = e.p.y - c.p.y; if (abs(lx) > hw + .26 || lz < z0 - .22 || lz > z1 + .22 || dy > y1 - .25 || dy < -1.7) return false; const ex = hw + .3 - abs(lx), f = lz > 0 ? z1 + .3 - lz : lz - z0 + .3; if (ex < f * .8 || sp < 2) b.set(k * (lx < 0 ? -1 : 1), 0, -s * (lx < 0 ? -1 : 1)); else b.set(s * (lz > 0 ? 1 : -1), 0, k * (lz > 0 ? 1 : -1)); a.copy(b).multiplyScalar(min(ex, f) + .02); return true; };
  for (const e of [...game.enemies]) { if (e.inCar || e.burn > 98 || !test(e)) continue; const go = c.v.x * b.x + c.v.z * b.z; if (sp < 2.4 || e.safe && !e.dead || go < 1 && !e.dead) { if (!e.dead) { e.p.x += a.x * .6; e.p.z += a.z * .6; } continue; } if (time.t - (e.carT || -9) < .7) continue; e.carT = time.t; const dir = new V3(c.v.x / sp + b.x * .35, 0, c.v.z / sp + b.z * .35).normalize(); if (e.dead) { e.push?.(dir.multiplyScalar(sp * .7).setY(sp * .18)); continue; } e.hit({ dmg: sp * sp * .5 + sp * 2.2, dir, kb: sp * .95, up: min(7, 1.2 + sp * .30), heat: 0, heavy: 1, car: c }); sfx.thump?.(e.p, sp / 10); c.v.multiplyScalar(.965); if (sp > 9) scar(c, e.p, sp * .16); if (mine(c)) { shake(.2, .5); rumble(.6, .4, 120); game.crime?.(e.p, 'person'); } }
  if (P && !P.car && !P.dead && P.gone < .5 && sp > 3.2 && test(P)) { const go = c.v.x * b.x + c.v.z * b.z; if (go > 1.5 && time.t - (P.carT || -9) > .8) { P.carT = time.t; a.copy(c.p); P.hurt(min(45, sp * sp * .11 + sp * 1.4), a, sp * .95); P.v.y = max(P.v.y, min(7, sp * .4)); P.ground = false; sfx.thump?.(P.p, sp / 10); } }
}

// ---------- smoke, fire, soot ----------
const engine = (c, o) => c.world(rand(-.45, .45) * c.hw, c.m.hinge?.hood ? c.m.hinge.hood[1] + .02 : c.h * .5, c.name === 'van' || c.name === 'bus' ? c.m.box[4] - .5 : (c.m.hinge?.hood?.[2] ?? c.m.box[4] - 1.2) + rand(.2, .9), o), cabin = (c, o) => { const z = c.m.box; return c.world(rand(-.75, .75) * c.hw, rand(.5, .95) * c.h, lerp(z[2] + .5, z[4] - .5, Math.random()), o); };
function tend(c, dt) {
  const p = c.rec, P = game.player, dist = c.p.distanceTo(camera.position), near = dist < 170, W = wind.k * 1.1; if (p.heat > 0) { if (!c.dead) c.heat += p.heat * .30 * min(1, 1900 / c.m.mass); p.heat = 0; c.t1 = 0; } if (!c.fire && !c.dead) c.heat = max(0, c.heat - dt * .05); if (c.heat >= 1 && !c.fire && !c.dead) ignite(c);
  const k = c.hp / c.max; c.em += dt;
  if (!c.dead) {
    if (!c.fire && k < .55 && near && c.em > (k < .28 ? .07 : .13)) { c.em = 0; engine(c, a); k < .28 ? fx.smoke(a, b.set(wind.x * W, 1.9, wind.z * W), .8, 2.6, .5, .05, .45) : fx.smoke(a, b.set(wind.x * W, 1.3, wind.z * W), .5, 1.6, .22, 0, 1.6); if (k < .16 && Math.random() < .4) fx.flame(a, b.set(0, .8, 0), .5, .4); }
    if (c.fire > 0) { c.fire += dt; const g = clamp(c.fire / 4), H = clamp(c.fire / c.fuse); if (c.char < .55 * H) set(c, .55 * H, .7 * g); if (near) { while (c.em > .035) { c.em -= .035; (Math.random() < .75 - .4 * H ? engine : cabin)(c, a); fx.flame(a, b.set(c.v.x * .4, rand(.5, 1.6), c.v.z * .4), rand(.7, 1.25) * (.6 + g * .7), .6, 1.05); if (Math.random() < .28) fx.smoke(a.setY(a.y + 1), b.set(wind.x * W, 2.4, wind.z * W), 1.2 + g, 3.4, .62, .4, .35); } } engine(c, a); light(a.setY(a.y + .9), 9 + 9 * g, 13); hooks.heat?.(c.p, 2.2, dt * .8); if (Math.random() < dt * 2.5) spread(c); if (c.fire > c.fuse) explodeCar(c, c.by || null); }
  } else {
    c.t1 += dt; const f = clamp(c.fire / 14); c.fire = max(0, c.fire - dt); if (c.char < 1 || c.d[17] > .001) set(c, min(1, max(c.char, .5) + dt * .2), c.fire > 4 ? 1 : max(0, c.d[17] - dt * .05));
    if (c.fire > 0) { if (near) { while (c.em > .03) { c.em -= .03; if (Math.random() > f * .9 + .1) continue; cabin(c, a); fx.flame(a, b.set(0, rand(.6, 1.8), 0), rand(.9, 1.6) * (.55 + .6 * f), .65, 1.05); if (Math.random() < .26) fx.smoke(a.setY(a.y + 1.2), b.set(wind.x * W, 2.8, wind.z * W), 1.9, 4.4, .72, .45, .28); if (Math.random() < .12) fx.embers(a, .6, 1, 4); } } c.world(0, 1.2, c.zm, a); light(a, 26 * f, 17); hooks.heat?.(c.p, 2.6, dt * f); if (Math.random() < dt * 2) spread(c); }
    else { p.lit = false; if (near && c.em > .5 && c.t1 < 90) { c.em = 0; cabin(c, a); fx.smoke(a, b.set(wind.x * W, 1.1, wind.z * W), .8, 3, .2, 0, .7); } if (c.t1 > 90) return false; }
  }
  return c.dead || c.fire > 0 || c.heat > 0 || k < .55 || p.heat > 0;
}
function set(c, char, glowing) { c.char = char; c.put(16, char, glowing); }
/** flames reach what stands beside it */
const NB = []; function spread(c) { for (const o of hooks.near?.(c.p.x, c.p.z, c.m.r + 1.4, NB) || []) if (o !== c.rec) { o.heat += o.car ? .10 : .22; hooks.warm?.(o); } }

/** headlamps on the road: near vehicles have two beams that melt into each other, far ones a single one. k: how bright */
export function beams(c, k = 1) {
  const L = c.m.lamps?.head; if (!L?.length || c.dead) return; const dist = c.p.distanceTo(camera.position); if (dist > 240) return; const l = L[0], hot = k * (1 - (c.dim || 0) * .5) * clamp((250 - dist) / 60); d.set(0, -.085, 1).normalize().applyQuaternion(c.q); const R = dist < 45 ? 38 : 30;
  if (dist < 45) for (const e of [1, -1]) { if (c.dim >= 1 && e > 0) continue; c.world(l[0] * e, l[1], l[2] + .12, a); glow(a.x, a.y, a.z, R, 5.2 * hot, 3.25 * hot, 1.62 * hot, d.x + cos(c.yaw) * e * .03, d.y, d.z - sin(c.yaw) * e * .03, .80, .965); } else { c.world(0, l[1], l[2] + .12, a); glow(a.x, a.y, a.z, R, 9 * hot, 5.6 * hot, 2.8 * hot, d.x, d.y, d.z, .80, .955); }
}

// ---------- once a frame ----------
let beat = 0; const PUFF = new V3();
function trail(c, dt) { // what the wheels throw up, and marks on the road
  const D = c.D, sp = hypot(c.v.x, c.v.z); c.dustT = (c.dustT || 0) - dt; if (sp < 3 && D.slip < .3 || c.dustT > 0) return; const far = c.p.distanceTo(camera.position); if (far > 140) return; c.dustT = far > 60 ? .09 : .035;
  for (const w of c.wheels) { if (!w.touch || w.front) continue; const off = w.u !== PAVED, s = off ? clamp(sp / 22) * (w.u === 3 || w.u === 10 || w.u === 4 ? 1 : .4) + w.skid * .5 : w.skid * .8; if (s < .08) continue; c.world(w.x, .12, w.z - w.r * .6, a); if (off) fx.smoke(a, PUFF.set(rand(-.6, .6) - c.v.x * .02, rand(.5, 1.3), rand(-.6, .6) - c.v.z * .02), .6 + s * .7, 1.3 + s, .16 + s * .17, 0, 2.2); else fx.smoke(a, PUFF.set(rand(-.5, .5), rand(.4, 1), rand(-.5, .5)), .55 + s * .5, 1.2, .12 + s * .2, 0, 2.6); }
  if (sp > 9 && surfaceAt(c.p.x, c.p.z) !== PAVED) stir(c.p, 2.6, 2.4, .5, c.v.x * .3, c.v.z * .3);
}
export function tickCars(dt) {
  beat++; const P = game.player, C = camera.position;
  for (const c of movers) { if (c.gone) { movers.delete(c); continue; } const far = c.p.distanceToSquared(C) > 62500 && !mine(c); if (far && c.dead) continue; const go = move(c, dt); c.sync(); c.moveSolids(); place(c); trail(c, dt); runOver(c); if (c.p.y < heightAt(c.p.x, c.p.z) - 8) { c.p.y = heightAt(c.p.x, c.p.z) + .5; c.v.set(0, 0, 0); } if (!go) { movers.delete(c); c.mode = 'park'; c.v.set(0, 0, 0); c.w.set(0, 0, 0); c.onRest?.(); } else if (!c.D.driven && !c.dead && c.D.over > 2.5 && !c.fire) { c.hp = min(c.hp, c.max * .12); hot.add(c); } }
  for (const c of hot) if (c.gone || !tend(c, dt)) hot.delete(c); tickLoose(dt);
  // far away everything is put back in order: one car at a time
  if (beat % 45 === 0) for (const c of parked) if ((c.moved || c.dead || c.hp < c.max) && !mine(c) && hypot(c.home.x - P.p.x, c.home.z - P.p.z) > 240 && hypot(c.p.x - P.p.x, c.p.z - P.p.z) > 240) { renew(c); break; }
}
/** the same car at its old place, whole again */
export function renew(c) { const i = parked.indexOf(c), o = c.o, n = c.name, h = c.home, y = c.homeYaw, keep = c.keep; retire(c); const k = stand(n, h.x, h.z, y, { ...o, seed: c.seed, y: undefined }); if (i >= 0) parked[i] = k; if (keep) { k.keep = keep; keep(k); } return k; }
export const stand = (name, x, z, yaw, o) => enlist(new Car(name, x, z, yaw, o));
hooks.car = (p, dmg, imp, at, blast) => hurtCar(p.car, dmg, imp, at, blast); hooks.warm = p => { if (p.car) hot.add(p.car); else p.warm?.(); };
/** somebody draws the fire out of it */
hooks.quench = (c, t) => { c.heat = 0; if (c.dead) c.fire = max(0, c.fire - t * 2); else if (c.fire > 0) { c.fire -= t * 1.6; if (c.fire <= 0) { c.fire = 0; c.rec.lit = false; c.hp = max(c.hp, c.max * .12); } } };
sources.push(add => { for (const c of hot) if (c.fire > 0) add(c.p, c.dead ? 15 : 13, 'fire', c.dead ? .4 : .5); for (const c of movers) { const sp = hypot(c.v.x, c.v.z); if (sp > 4.5) { c.ahead ||= new V3(); c.ahead.copy(c.p).addScaledVector(c.v, .55); add(c.ahead, 3 + sp * .42, 'car', .85); } } });

// ---------- the vehicles that stand about in the county ----------
const D2 = PI / 180;
export function placeCars() {
  const rn = k => h11(k * 1.913 + 4.1); let i = 0; const pick = (l, r) => l[r * l.length | 0];
  for (const c of land.C.cars) { i++; const r = rn(i), r2 = rn(i + 500), y = c.r * D2; let n = c.k, o = { seed: r * .97 + .01 };
    if (n === 'pickup' && r2 < .24) n = 'oldtruck'; else if (n === 'sedan' && r2 < .34) n = 'compact'; else if (n === 'wreck') { wreck(c, y, r, r2, i); continue; }
    if (n === 'oldtruck') o.col = [pick([[.05, .11, .10], [.42, .40, .33], [.09, .14, .20], [.10, .08, .06], [.33, .22, .10]], rn(i + 90))]; const farm = surfaceAt(c.x, c.z) !== PAVED; o.dust = farm ? .35 + rn(i + 7) * .6 : .08 + rn(i + 7) * .4; o.wear = (n === 'oldtruck' ? .45 : .12) + rn(i + 9) * rn(i + 10) * .75;
    const k = stand(n, c.x, c.z, y, o); parked.push(k); if (n === 'pickup' && r > .8) k.open('trunk', -1.5);
    if (n === 'semi' && r < 2) { const t = stand('trailer', c.x - sin(y) * 8.36, c.z - cos(y) * 8.36, y, { seed: rn(i + 3), dust: .5, wear: .4 }); parked.push(t); } }
  if (world.crash) { const { x, z } = world.crash, y = world.crash.yaw ?? .6, k = stand('sedan', x, z, y, { seed: .37, dust: .35, wear: .3 }); k.dent({ x: .55, y: .62, z: 2.5 }, .42); k.dent({ x: -.2, y: .7, z: 2.55 }, .3); k.dent({ x: .95, y: .7, z: 1.4 }, .24); k.glass = 1; k.open('hood', .55); k.open('doorL', .95); k.hp = k.max * .5; parked.push(k); }
}
function wreck(c, y, r, r2, i) { const n = ['sedan', 'wagon', 'compact', 'pickup', 'van', 'oldtruck', 'sedan'][r * 7 | 0], k = stand(n, c.x, c.z, y, { seed: r2, dust: .9 + r2 * .5, wear: 1 }); k.wreck = true; const gone = r2 < .45 ? 4 : r2 < .75 ? 2 : 1; k.wheels.forEach((w, j) => { if ((j + i) % 4 < gone) { if (w.it) { carB.body.take(w.it); w.it = null; } w.on = false; } }); const drop = gone === 4 ? k.wheels[0].r * .55 : gone > 1 ? .16 : .07; k.p.y -= drop; q0.setFromAxisAngle(b.set(0, 0, 1), (r - .5) * .09); k.q.multiply(q0); k.sync(); k.moveSolids();
  if (r2 < .3) set(k, .55 + r * .45, 0); k.glass = r < .3 ? 1 : 2; if (r2 > .5 && k.m.hinge?.hood) k.open('hood', .35 + r * .8); if (r > .5) k.open('doorL', .3 + r2 * .8); if (r > .7 && n !== 'wagon') k.open('trunk', (k.m.kind === 'pickup' ? -1 : 1) * (.5 + r2 * .8)); for (let j = 0; j < 3; j++) k.dent({ x: (h11(i * 3 + j) - .5) * 2, y: .4 + h11(i + j * 7) * .7, z: (h11(i * 5 + j * 3) - .5) * 4.4 }, .12 + h11(i * 9 + j) * .24); k.hp = k.max * .7; k.lamps(-1, -1, 0, 0); parked.push(k); }
export const autoInfo = () => ({ cars: cars.length, parked: parked.length, movers: movers.size, hot: hot.size, loose: loose.length });
