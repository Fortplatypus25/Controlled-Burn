// The hero and his old red pickup: getting in and out, driving, the camera behind it, its lamps, and the garage it is found in again once it is lost.
import { hypot } from './num.js';
import * as THREE from 'three';
import { V3, clamp, lerp, damp, angDiff, rand, time, camera, grade, sss } from './core.js';
import { inp } from './input.js'; import { game, shake, say } from './state.js'; import { sfx, stop } from './audio.js';
import { stand, rouse, retire, beams, movers } from './autos.js'; import { PAVED } from './drive.js';
import { groundAt, heightAt, solids, waterAt, raycast } from './land.js'; import { world } from './place.js'; import { day } from './day.js'; import { glow } from './lamps.js';
import { PO } from './person.js'; import { A, mkPose, sampleAct, sampleClip, copyPose, blend, clips } from './anim.js'; import { holdWheel, girdle } from './limbs.js';
import { wade } from './plants.js'; import { fx, light } from './fx.js'; import { offer } from './offers.js';
const { sin, cos, abs, max, min, atan2, PI, sign } = Math, a = new V3(), b = new V3(), c3 = new V3(), d = new V3(), UP = new V3(0, 1, 0), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), eu = new THREE.Euler(0, 0, 0, 'YXZ'), t1 = mkPose(), smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); }, near = [];
const RED = [[.27, .012, .009], [.27, .012, .009], [.045, .026, .018]], LOOK = { col: RED, dust: .42, wear: .55, seed: .423, shift: 1, hp: 300 };
/** the truck itself; lamps: 0 as the day asks, 1 on, 2 off */
export const truck = { c: null, home: null, lost: false, lamps: 0, heard: 0, flip: null, found: 0 };
/** puts it into the garage beside the house */
export function parkTruck() {
  const g = world.by.garagehome?.[0]; if (!g) return; const y = g.rot * PI / 180, lx = 0, lz = .3, x = g.x + lx * cos(y) + lz * sin(y), z = g.z - lx * sin(y) + lz * cos(y); truck.home = new V3(x, heightAt(x, z), z); truck.yaw = y; fresh();
}
function fresh() {
  if (truck.c) retire(truck.c); const c = truck.c = stand('oldtruck', truck.home.x, truck.home.z, truck.yaw, LOOK); c.tough = .62; c.grip = 1.04; truck.lost = false; truck.flip = null; c.keep = null;
  c.onBoom = at => { const P = game.player; truck.lost = true; if (P.car === c) thrown(P, c, at); }; c.onFire = () => { if (game.player.car === c) say('Get out', 'The truck is burning'); };
}
export const driving = () => !!game.player?.car;
/** both seats and the ground beside the doors. side 1: the driver's */
const beside = (c, side, o, more = .56) => { c.world(side * (c.hw + more), .3, c.m.seats[0][2] + .12, o); o.y = groundAt(o.x, o.z, c.p.y + 1, .2); return o; };
function free(c, side, o) { beside(c, side, o); if (abs(o.y - c.p.y) > 1.5) return false; return !solids.near(o.x - .34, o.z - .34, o.x + .34, o.z + .34, near).some(s => s.car !== c && s.k !== 1 && !s.low && s.y1 > o.y + .5 && s.y0 < o.y + 1.6 && inBox(s, o.x, o.z, .30)); }
const inBox = (s, x, z, r) => { const dx = x - s.x, dz = z - s.z; if (s.k === 2) return hypot(dx, dz) < s.rad + r; return abs(dx * s.c - dz * s.s) < s.hx + r && abs(dx * s.s + dz * s.c) < s.hz + r; };
/** the blast throws him out of the cab */
function thrown(P, c, at) { leaveSeat(P); P.p.copy(c.world(0, 1.5, 0, a)); P.v.copy(c.v).multiplyScalar(.4).add(b.set(rand(-4, 4), 11, rand(-4, 4))); P.ground = false; P.air = true; P.inv = 0; P.hurt(34, at, 5); P.play(A.tumble, .8); }
function leaveSeat(P) { const c = P.car; P.car = null; P.ride = null; P.st = 'move'; P.t = 0; inp.drive = false; if (c?.D) { Object.assign(c.D, { driven: false, gas: 0, brake: 0, hand: 0, steer: 0 }); if (!c.gone) { c.open('doorL', c.dead ? c.opened('doorL') : 0); c.open('doorR', c.dead ? c.opened('doorR') : 0); c.lamps(c.dead ? -1 : 0, c.dead ? -1 : 0, 0, 0); } } P.rig.root.quaternion.setFromAxisAngle(UP, P.yaw); }

// ---------- what the player does in and around it; mixed into the player ----------
export const cab = {
  board(c, side) {
    beside(c, side, a); this.st = 'drive'; this.t = 0; this.act = null; this.fly = this.want = this.flaming = false; this.charge = 0; this.car = c; inp.drive = true; this.v.set(0, 0, 0); this.stun = 0;
    this.ride = { mode: 'in', t: 0, side, from: this.p.clone(), fy: this.yaw, out: a.clone(), k: 0, door: side > 0 ? 'doorL' : 'doorR', walk: clamp(this.p.distanceTo(a) / 4, .04, .55), idle: 9, roll: 0, snd: 0, slide: side > 0 ? 0 : .35 };
  },
  s_drive(dt) {
    const c = this.car, R = this.ride, s = c.m.seats[0], D = c.D; R.t += dt; if (c.gone) return leaveSeat(this);
    if (R.mode === 'in') {
      const t = R.t - R.walk; c.open(R.door, 1.10 * (smooth((t + .15) / .34) - smooth((t - .74) / .26))); R.k = smooth((t - .20) / .62); if (R.snd < 1 && t > -.10) { R.snd = 1; sfx.door(R.out, 1); } if (R.snd < 2 && t > .97) { R.snd = 2; sfx.door(R.out, 0); }
      if (t > 1.08 + R.slide) { R.mode = 'go'; R.t = 0; R.k = 1; c.open(R.door, 0); rouse(c); c.D.driven = true; sfx.starter(c); truck.found = 1; game.onDrive?.(c); }
    } else if (R.mode === 'out') { const t = R.t; c.open(R.door, 1.10 * (smooth(t / .26) - smooth((t - .74) / .28))); R.k = 1 - smooth((t - .16) / .56); if (R.snd < 1) { R.snd = 1; sfx.door(R.out, 1); } if (R.snd < 2 && t > .98) { R.snd = 2; sfx.door(R.out, 0); } beside(c, R.side, R.out); if (t > (hypot(inp.lx, inp.ly) > .3 ? .74 : 1.04)) { const y = this.yaw; this.p.copy(R.out); const door = R.door; leaveSeat(this); this.yaw = y; c.open(door, 0); return; } }
    else {
      const dead = c.dead || truck.lost, wet = waterAt(c.p.x, c.p.z) - c.p.y; let g = inp.gas - inp.brake; if (inp.gas > .1 && inp.brake > .1) g = -inp.brake; D.gas = dead ? 0 : g; D.brake = 0; D.hand = inp.h.jump ? 1 : 0; const want = -inp.lx; D.steer = inp.pad ? want : damp(D.steer, want, abs(want) < abs(D.steer) ? 11 : 6.5, dt); D.driven = true;
      if (inp.p.drain) { const on = lit(); truck.lamps = on ? 2 : 1; sfx.tick(); } if (inp.h.sprint && !dead) { if (!R.horn) R.hv = sfx.horn(c, 1); R.horn = true; if ((R.ht = (R.ht || 0) + dt) > 1.75) { R.ht = 0; R.hv = sfx.horn(c, 1); } if ((R.hn = (R.hn || 0) - dt) < 0) { R.hn = .5; game.noise?.(a.copy(c.p).addScaledVector(c.v, .5), 'horn', .6); } } else { if (R.horn) { stop(R.hv, .08); R.ht = 0; } R.horn = false; }
      if (wet > .3) { const k = min(1.2, wet); c.v.multiplyScalar(Math.exp(-k * 1.5 * dt)); if (c.v.length() > 2 && Math.random() < dt * 30) for (const w of c.wheels) fx.smoke(c.world(w.x, .3, w.z, a), b.set(rand(-1, 1), rand(1.5, 3), rand(-1, 1)).addScaledVector(c.v, .3), .7, .6, .3, 0, 3); if (wet > 1.05 && (R.wet = (R.wet || 0) + dt) > 1.6 && !truck.lost) { truck.lost = true; say('The engine drowned', 'It will be back in the garage'); } }
      if (inp.p.use || c.D.over > 1.5) this.alight(); else if (truck.lost && !c.fire && !c.dead && R.t > 1) offer('Climb out', 0, () => this.alight());
    }
    if (!this.car) return; c.world(s[0], 0, s[2], this.p); this.p.y = max(c.p.y, heightAt(this.p.x, this.p.z)); if (this.ride.mode === 'in') { const t = clamp(R.t / R.walk), m = smooth(t); this.p.lerpVectors(R.from, R.out, m).lerp(c.world(s[0], .1, s[2], a), R.k); } else if (R.mode === 'out') this.p.lerpVectors(R.out, c.world(s[0], .1, s[2], a), R.k); this.v.copy(c.v); this.ground = true; this.air = false;
    if (R.mode === 'go') this.yaw = c.yaw; else { const toDoor = atan2(c.p.x - R.out.x, c.p.z - R.out.z); this.yaw = R.mode === 'in' ? R.fy + angDiff(R.fy, lerp(0, 1, 0) + toDoor) * smooth(R.t / max(.1, R.walk)) : c.yaw + (R.side > 0 ? .9 : -.9) * (1 - R.k); }
  },
  /** out of the door, or a leap from the moving truck */
  alight() {
    const c = this.car, R = this.ride, sp = c.v.length(), over = (c.D?.up ?? 1) < .4; if (R.mode !== 'go') return;
    if (sp > 3.4 || over || c.fire > 0 && c.fire > c.fuse - 1.1) { const L = free(c, 1, a) ? 1 : free(c, -1, a) ? -1 : 0; this.p.copy(L ? a : c.world(0, 1.9, -.4, a)); const v = c.v.clone(); if (L) v.add(b.set(L * 3.2, 0, 0).applyQuaternion(c.q)); v.y = L ? 2.6 : 5; c.open(L < 0 ? 'doorR' : 'doorL', .9); const door = L < 0 ? 'doorR' : 'doorL'; leaveSeat(this); c.open(door, .9); this.v.copy(v).multiplyScalar(.86); this.ground = false; this.p.y += .12; if (sp > 3.4) { this.play(A.tumble, 1.1); this.inv = .25; if (sp > 9) { this.inv = 0; this.hurt((sp - 9) * 1.5, b.copy(this.p).sub(v), 0, true); } } return; }
    const L = free(c, 1, a) ? 1 : free(c, -1, a) ? -1 : 0; if (!L) { this.p.copy(c.world(0, c.h + .15, -.3, a)); leaveSeat(this); return; } R.mode = 'out'; R.t = 0; R.snd = 0; R.side = L; R.door = L > 0 ? 'doorL' : 'doorR'; R.out.copy(a); Object.assign(c.D, { gas: 0, brake: 1, hand: 1, driven: false, steer: 0 }); sfx.engineOff(c);
  },
  /** he can't go on: beside the truck, on the ground */
  fallOut() { const c = this.car; this.p.copy(free(c, 1, a) || free(c, -1, a) ? a : c.world(0, c.h + .2, 0, a)); leaveSeat(this); this.v.set(0, 0, 0); this.ground = false; },
  /** hit against the steering wheel */
  knock(n) { if (!this.car || n < 1) return; this.hurt(min(n, 40), a.copy(this.p).add(b.set(sin(this.yaw), 0, cos(this.yaw))), 0, true); },
  /** the pose in the cab; in place of finish() while he is in it */
  seated(dt) {
    const c = this.car, R = this.ride, r = this.rig, P = r.p, X = r.root, g = r.geo, s = c.m.seats[0], k = R.k, turn = clamp(c.d[42], -6, 6); sampleAct(PO.wheel, 0, t1); const D = c.D, side = D ? clamp((c.v.x * cos(c.yaw) - c.v.z * sin(c.yaw)) * .02 + (c.w.y * (D.vf || 0)) * .011, -.16, .16) : 0; R.roll = damp(R.roll, side, 5, dt); this.nod = damp(this.nod || 0, D ? clamp(((D.lv ?? D.vf) - D.vf) / max(dt, .004) * .010, -.12, .16) : 0, 5, dt); if (D) D.lv = D.vf;
    q0.setFromEuler(eu.set(this.nod, turn * .02, R.roll)); for (let i = 1; i < 6; i++) t1.q[i].premultiply(q1.identity().slerp(q0, min(1, i / 3))); q0.setFromEuler(eu.set(0, clamp(turn * .16 + (R.mode === 'go' && D && D.vf < -1 ? 0 : 0), -.5, .5), 0)); t1.q[5].premultiply(q0); t1.q[4].premultiply(q1.identity().slerp(q0, .4)); if (R.mode === 'go') { const f = clamp(D.gas); t1.q[18].premultiply(q0.setFromEuler(eu.set(-.08 * f, 0, 0))); t1.q[19].premultiply(q0.setFromEuler(eu.set(.12 * f, 0, 0))); }
    if (k > .02) { holdWheel(g, t1, c.m.helm, s, turn); girdle(t1); holdWheel(g, t1, c.m.helm, s, turn); }
    copyPose(P, sampleClip('stand', time.t / clips.stand.d, P)); const walking = R.mode === 'in' && R.t < R.walk + .12 && R.walk > .1; if (walking) { this.ph += dt * 1.3; const w = clips.walk; blend(P, sampleClip('walk', this.ph, this._pw ||= mkPose()), min(1, R.t * 8) * clamp((R.walk + .12 - R.t) / .15)); void w; } blend(P, t1, k);
    // from beside the door onto the seat, head low under the frame
    d.set(s[0], s[1], s[2]).sub(g.hip).applyQuaternion(c.q).add(c.p); q1.setFromAxisAngle(UP, this.yaw); const m = R.mode === 'in' ? smooth(R.t / R.walk) : 1; a.lerpVectors(R.mode === 'in' ? R.from : R.out, R.out, m); X.position.lerpVectors(a, d, k); X.position.y -= sin(k * PI) * .17; X.quaternion.copy(q1).slerp(c.q, k); if (k > 0 && k < 1) { q0.setFromEuler(eu.set(sin(k * PI) * .30, 0, 0)); for (let i = 1; i < 6; i++) P.q[i].premultiply(q1.identity().slerp(q0, min(1, i / 3))); }
    this.feet.reset(); this.legs.on = false; this.tw = this.mw = 0; this.lean = this.roll = 0; this.q.copy(X.quaternion); this.lyaw = this.yaw; this.lhs = 0; for (let i = 0; i < 2; i++) { r.fist[i] = damp(r.fist[i], k > .7 ? .80 : .3, 12, dt); r.toe[i] = damp(r.toe[i], 0, 9, dt); } r.life = time.t; r.apply(P); X.updateMatrixWorld(true); r.at('Spine2', a); this.wings.update(dt, false, a, this.q, 0); if (dt > 0) { const w = sin(time.t * 1.7) * .4 + sin(time.t * 4.1) * .2; this.cloth.step(dt, this.p, d.set(w * .5 * sin(c.yaw), 0, w * .5 * cos(c.yaw)), time.t, 0, 0); this.hair.lee = k; this.hair.step(dt, time.t, 0, 0, 1 - k * .85); this.hair.lee = 0; this.hair.detail(camera.position.distanceTo(this.p)); this.face.step(dt, .05); r.at('Head', sss.p); } this.glow = damp(this.glow || 0, 0, 2, dt); for (const u of this.U) { u.uT.value = time.t; u.uGone.value = this.gone; } this.rope.visible = false;
  },
  /** behind the truck; the mouse or stick looks round, and after a moment the view goes back behind it */
  chase(dt, rdt) {
    const c = this.car, R = this.ride, sp = hypot(c.v.x, c.v.z), D = c.D, vf = D?.vf || 0, moved = abs(inp.mx) + abs(inp.my) > .0006; R.idle = moved ? 0 : R.idle + rdt; if (inp.p.recenter) R.idle = 9; const w = sp > 3 && vf > 1 ? angDiff(c.yaw, atan2(c.v.x, c.v.z)) : 0, want = c.yaw + clamp(w, -.9, .9) * .55 + (D ? D.st * .14 * clamp(sp / 8) : 0);
    if (R.idle > 1.1 && (sp > 1.2 || R.mode !== 'go' || R.t < 1.2)) { const f = clamp((R.idle - 1.1) / .8); this.camYaw += angDiff(this.camYaw, want) * (1 - Math.exp(-(1.5 + min(2.6, sp * .16)) * f * rdt)); this.camP += (lerp(.15, .115, clamp(sp / 25)) - this.camP) * (1 - Math.exp(-1.6 * f * rdt)); } this.camP = clamp(this.camP, -.35, 1.2);
    const seat = R.mode === 'go' ? 1 : R.k, wantD = lerp(4.6, 5.9 + sp * .045, seat); this.camD = damp(this.camD, wantD, 3, rdt); c.world(0, 0, lerp(.1, -.25, seat), b); if (seat < 1) b.lerp(this.p, 1 - seat); this.cam.x = damp(this.cam.x, b.x, 30, rdt); this.cam.z = damp(this.cam.z, b.z, 30, rdt); this.cam.y = damp(this.cam.y, b.y, 9, rdt); if (this.cam.distanceToSquared(b) > 60) this.cam.copy(b);
    const cy = cos(this.camP), dir = c3.set(sin(this.camYaw) * cy, -sin(this.camP), cos(this.camYaw) * cy).clone(), f = b.copy(this.cam).setY(this.cam.y + lerp(1.58, 1.95, seat)), back = d.copy(dir).negate(); for (const s of c.solids) s.ghost = true; const h = raycast(f, back, this.camD + .4, .2); for (const s of c.solids) s.ghost = false; const L = h ? max(1.2, h.t - .2) : this.camD; this.cd = L < (this.cd ?? L) ? damp(this.cd, L, 20, rdt) : damp(this.cd ?? L, L, 3.5, rdt); camera.position.copy(f).addScaledVector(back, this.cd); const cg = heightAt(camera.position.x, camera.position.z) + .35; if (camera.position.y < cg) camera.position.y = cg;
    const rough = (D?.ground ? D.rough * .5 + .06 : 0) * clamp(sp / 24), k = game.shake * game.shake + rough * .05, t = time.real * 34; camera.position.x += sin(t * 1.1) * k * .15; camera.position.y += sin(t * 1.37 + 2) * k * .16; camera.up.set(0, 1, 0); camera.lookAt(a.copy(f).addScaledVector(dir, 20)); camera.rotateZ(sin(t * .9) * k * .03 + clamp(c.w.y * sp * .0011, -.03, .03)); const fov = 60 + clamp((sp - 4) / 28) * 17; if (abs(camera.fov - fov) > .05) { camera.fov = damp(camera.fov, fov, 3, rdt); camera.updateProjectionMatrix(); } grade.speed.value = damp(grade.speed.value, clamp((sp - 24) / 26), 4, rdt); this.rig.root.visible = this.cloth.group.visible = true;
  },
};
const lit = () => truck.lamps ? truck.lamps === 1 : day.lamps > .35;
/** once a frame */
export function tickTruck(dt) {
  const c = truck.c, P = game.player; if (!c || !P || dt <= 0) return; const D = c.D, mine = P.car === c, dist = c.p.distanceTo(P.p);
  if (truck.flip) turnOver(c, dt); if (mine && !c.dead) { const on = lit() && !truck.lost, br = D ? (D.gas < 0 && D.vf > 1 || D.hand || D.brake ? 1 : 0) : 0; c.lamps(on ? 1 : 0, on ? 1 : 0, br, D && D.gas < 0 && D.vf < .8 ? 4 : 0); if (D) { D.wheel = damp(D.wheel || 0, D.st * 4.4, 14, dt); c.steerTo(D.wheel); } if (on) { beams(c, 1); const h = c.m.helm; c.world(h[0], h[1] + .06, h[2] + .1, a); glow(a.x, a.y, a.z, 1.3, .16, .085, .03); } }
  if (dist < 40) for (const w of c.wheels) if (w.touch && D?.vf) wade(c.world(w.x, 0, w.z, a), c.v, .52, 1); if (mine && c.v.length() > 1) { c.world(0, 0, c.m.box[4] - .3, a); wade(a, c.v, 1.15, .93); }
  // near it: get in, or put it back on its wheels
  if (!mine && P.st === 'move' && P.ground && !P.dead && !truck.flip && !c.dead && dist < 5.5) { const v = c.v.length(), up = D ? D.up ?? 1 : 1; if (up < .55 && v < 1 && !c.fire) offer('Heave it back onto its wheels', dist - 1, () => { truck.flip = { t: 0, a: c.q.clone(), p: c.p.clone() }; sfx.geyser?.(c.p); for (let i = 0; i < 14; i++) fx.puff(a.set(c.p.x + rand(-1.5, 1.5), c.p.y + .1, c.p.z + rand(-1.5, 1.5)), b.set(rand(-2, 2), rand(3, 7), rand(-2, 2)), rand(.8, 1.4), .6); shake(.3); });
    else if (v < 2 && up >= .55 && !truck.lost) { const L = P.p.distanceTo(beside(c, 1, a)), W = P.p.distanceTo(beside(c, -1, a)), side = L < W || !free(c, -1, b) ? 1 : -1, m = min(L, W); if (m < 2.1) offer(c.fire ? 'Get in. It is burning!' : 'Drive', m, () => P.board(c, free(c, side, b) ? side : -side), c.world(side * (c.hw + .1), 1.12, c.m.seats[0][2] + .3, new V3())); } }
  // lost for good and nobody near: whole again in the garage
  if ((c.dead || truck.lost) && !mine) { const away = dist > 170, gd = P.p.distanceTo(truck.home), seen = gd < 70 && (camera.getWorldDirection(a), b.copy(truck.home).sub(camera.position).normalize().dot(a) > .3); if (away && !seen) { const first = c.dead; fresh(); void first; } }
}
/** a burst of fire under it turns the truck over */
function turnOver(c, dt) { const F = truck.flip; F.t += dt / 1.1; const k = smooth(F.t); eu.set(0, atan2(2 * (F.a.x * F.a.z + F.a.w * F.a.y), 1 - 2 * (F.a.x * F.a.x + F.a.y * F.a.y)), 0); q1.setFromEuler(eu); movers.delete(c); c.mode = 'park'; c.q.copy(F.a).slerp(q1, k); c.p.copy(F.p); c.p.y = lerp(F.p.y, groundAt(F.p.x, F.p.z, F.p.y + 1), k) + sin(k * PI) * .9; c.yaw = eu.y; if (Math.random() < dt * 30) fx.flame(a.set(c.p.x + rand(-1, 1), c.p.y, c.p.z + rand(-1, 1)), b.set(0, 1, 0), 1, .5); light(c.p, 14 * (1 - k), 9); c.sync(); c.moveSolids(); if (F.t >= 1) { truck.flip = null; c.settle(1); c.sync(); c.moveSolids(); rouse(c); c.v.set(0, 0, 0); c.w.set(0, 0, 0); c.D.up = 1; c.D.over = 0; sfx.crash?.(c.p, 2); } }
/** he wakes up at home or starts over: the truck waits there as well */
export function truckHome() { const P = game.player; if (P?.car) leaveSeat(P); if (truck.home) fresh(); }
export const cabInfo = () => ({ st: game.player.st, mode: game.player.ride?.mode, v: truck.c?.v.length(), hp: truck.c?.hp, lost: truck.lost });
