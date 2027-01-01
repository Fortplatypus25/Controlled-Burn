// Explosions throw the hero: for as long as he flies and rolls his body is a chain of rigid parts in the physics engine, then he gets up from however he came to lie.
// Jump or dodge while he tumbles and he catches himself on a burst of fire.
import { hypot } from './num.js';
import * as THREE from 'three'; import { V3, clamp, damp, rand, time, camera, sss } from './core.js'; import { Ragdoll, A, clips, mkPose, sampleClip, copyPose, blend } from './anim.js';
import { groundAt, heightAt, raycast } from './land.js'; import { fx, light } from './fx.js'; import { sfx } from './audio.js'; import { inp } from './input.js'; import { shake } from './state.js'; import { stir } from './leaves.js'; import { pushStems } from './plants.js';
const { sin, cos, abs, max, atan2 } = Math, UP = new V3(0, 1, 0), a = new V3(), b = new V3(), c = new V3(), w = new V3(), q = new THREE.Quaternion(), t1 = mkPose(), RISE = { up_back: [2.3, .10], up_front: [2.1, .04] };
export const flung = {
  /** a blast wave reaches him. f 0..1: how near he is */
  blown(from, dmg, kb, f) {
    if (this.dead || this.st === 'ult' || this.st === 'step') return; a.copy(this.mid).sub(from); const l = a.length(); if (l > 1 && raycast(from, b.copy(a).divideScalar(l), l - .6)) f *= .35; if (this.car) { this.hurt(dmg * f, from, 0, true); return; } if (this.inv > 0) { this.hurt(dmg * f, from, 4); return; }
    const far = f > .24 && this.st !== 'thrown'; this.hurt(dmg * f ** .8, from, 5, far); if (!far) return; a.setY(0); if (a.lengthSq() < .01) a.set(sin(this.yaw), 0, cos(this.yaw)).negate(); a.normalize(); this.hurl(b.copy(this.v).multiplyScalar(.35).addScaledVector(a, 3 + kb * .55 * f).setY(2.7 + kb * .27 * f), w.crossVectors(UP, a).multiplyScalar(2 + 3.5 * f));
  },
  /** lets go of all muscles: velocity, spin */
  hurl(v, spin) {
    this.rag?.dispose(); this.st = 'thrown'; this.t = 0; this.act = null; this.mv = null; this.charge = 0; this.buf = null; this.fly = this.want = this.flaming = this.draining = false; this.tg = null; this.ground = false; this.still = this.fell = 0; this.up_ = null; this.inv = max(this.inv, .7); this.v.copy(v); const R = this.rag = new Ragdoll(this.rig, v, 1.5), o = R.b[1].position;
    if (spin) for (const p of R.b) { c.set(p.position.x - o.x, p.position.y - o.y, p.position.z - o.z); b.crossVectors(spin, c); p.velocity.x += b.x; p.velocity.y += b.y; p.velocity.z += b.z; p.angularVelocity.x += spin.x; p.angularVelocity.y += spin.y; p.angularVelocity.z += spin.z; }
  },
  s_thrown(dt) {
    const R = this.rag; if (R) {
      const v = R.b[1].velocity, h = R.b[0].position, floor = groundAt(h.x, h.z, h.y + .35); if (h.y < heightAt(h.x, h.z) - 1.5) { for (const p of R.b) p.position.y += heightAt(h.x, h.z) + .6 - h.y; } this.p.set(h.x, floor, h.z); this.v.set(v.x, v.y, v.z); const low = h.y - floor < .5, sp = this.v.length(); this.ground = low && abs(v.y) < 3; if (!low) this.p.y = max(floor, h.y - .9);
      if (low && !this.fell) { this.fell = 1; sfx.drop(this.p, 2); sfx.land(this, 7); shake(.3, .7); stir(this.p, 3, 3); pushStems(this.p, 1.6, 1.2); for (let i = 0; i < 7; i++) fx.smoke(b.set(this.p.x + rand(-.6, .6), this.p.y + .15, this.p.z + rand(-.6, .6)), c.set(rand(-1.5, 1.5) + v.x * .2, .5, rand(-1.5, 1.5) + v.z * .2), .8, 1.3, .3, 0, 1.3); } if (low && sp > 2.5 && Math.random() < dt * 14) fx.smoke(b.copy(this.p).setY(floor + .1), c.set(v.x * .2, .4, v.z * .2), .7, 1, .25, 0, 1.3);
      this.still = sp < .9 && low ? this.still + dt : 0; if (this.dead) return; if (this.t > .28 && (inp.p.jump || inp.p.dodge) && this.t < 3) return this.catchUp(); if (this.still > .18 || this.t > 4) this.gather(); return;
    }
    const U = this.up_; U.t += dt; this.v.set(0, 0, 0); this.ground = true; const m = U.t / U.d, go = m > .62 && (abs(inp.p.jump || 0) || this.wish(b).lengthSq() > .2 || inp.p.dodge || inp.p.light || inp.p.heavy); if (m >= 1 || go) this.upright();
  },
  /** out of the tumble with a burst of fire under his feet */
  catchUp() {
    const v = this.v.clone(); this.rag.dispose(); this.rag = null; this.p.y = groundAt(this.p.x, this.p.z, this.p.y + .5); this.yaw = hypot(v.x, v.z) > 1 ? atan2(-v.x, -v.z) : this.yaw; this.v.set(v.x * .55, 7.5, v.z * .55); this.st = 'move'; this.t = 0; this.ground = false; this.jumps = 1; this.inv = .35; this.feet.reset(); this.legs.on = false; this.play(A.tumble, 1.25); this.blastFeet?.(.8); light(this.mid, 18, 9, .3);
  },
  /** turns the pose he lies in into the first picture of getting up */
  gather() {
    const r = this.rig, P = r.p, X = r.root; this.rag.sync(); X.updateMatrixWorld(true); const hip = r.at('Hips', new V3()), head = r.at('Head', new V3()), up = a.set(0, 0, 1).applyQuaternion(P.q[2]).y > 0, name = up ? 'up_back' : 'up_front', was = copyPose(mkPose(), P); this.rag.dispose(); this.rag = null;
    sampleClip(name, RISE[name][1], t1); X.position.set(0, 0, 0); X.quaternion.identity(); r.apply(t1); X.updateMatrixWorld(true); const h1 = r.at('Head', a), h0 = r.at('Hips', b); this.yaw = atan2(head.x - hip.x, head.z - hip.z) - atan2(h1.x - h0.x, h1.z - h0.z); const s = sin(this.yaw), k = cos(this.yaw); this.p.set(hip.x - (h0.x * k + h0.z * s), 0, hip.z - (h0.z * k - h0.x * s)); this.p.y = groundAt(this.p.x, this.p.z, hip.y + .5);
    q.setFromAxisAngle(UP, -this.yaw); for (const p of was.q) p.premultiply(q); was.o.copy(hip).sub(this.p).applyQuaternion(q).sub(r.hp).divideScalar(r.hp.y); const C = clips[name]; this.up_ = { name, t: 0, d: C.d * (1 - RISE[name][1]) / RISE[name][0], from: was };
  },
  /** on his feet: the place he stands on becomes his own again */
  upright() { const P = this.rig.p, s = sin(this.yaw), k = cos(this.yaw), H = this.rig.hp.y, x = P.o.x * H, z = P.o.z * H; this.p.x += x * k + z * s; this.p.z += z * k - x * s; this.p.y = groundAt(this.p.x, this.p.z, this.p.y + .6); P.o.x = P.o.z = 0; copyPose(this.was ||= mkPose(), P); this.wasK = 1; this.up_ = null; this.st = 'move'; this.t = 0; this.mw = 1; this.legs.on = false; this.feet.reset(); },
  /** in place of finish() while he is flying, lying or getting up */
  limp(dt) {
    const r = this.rig, P = r.p, X = r.root, U = this.up_; for (let i = 0; i < 2; i++) { r.fist[i] = damp(r.fist[i], U ? .35 : .18, 9, dt); r.toe[i] = damp(r.toe[i], 0, 9, dt); } r.life = time.t;
    if (this.rag) { this.rag.sync(); this.q.copy(P.q[2]); } else if (U) { const g = RISE[U.name][1]; sampleClip(U.name, g + (1 - g) * clamp(U.t / U.d), P); const f = clamp(U.t / .42); if (f < 1) blend(P, U.from, 1 - f * f * (3 - 2 * f)); X.position.copy(this.p); X.quaternion.setFromAxisAngle(UP, this.yaw); this.q.copy(X.quaternion); r.apply(P); }
    X.updateMatrixWorld(true); this.feet.reset(); this.legs.on = false; this.tw = 0; this.lean = this.roll = 0; this.lyaw = this.yaw; this.lhs = 0; r.at('Spine2', a); this.wings.update(dt, false, a, this.q, 0);
    if (dt > 0) { this.cloth.step(dt, this.p, this.v, time.t, 0, 0); this.hair.step(dt, time.t, 0, 0, 1); this.hair.detail(camera.position.distanceTo(this.p)); this.face.step(dt, .3); r.at('Head', sss.p); } this.glow = damp(this.glow || 0, 0, 2, dt); for (const u of this.U) { u.uT.value = time.t; u.uGone.value = this.gone; } this.rope.visible = false;
  },
};
