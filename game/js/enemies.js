// Enemy AI, hit reactions, burning and ragdolls
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { scene, V3, rand, clamp, lerp, damp, angDiff, time, burnable, camera } from './core.js';
import { fx, light, scorch } from './fx.js';
import { Rig, A, S, mkPose, sampleClip, sampleAct, blend, clips, Ragdoll, copyPose } from './anim.js';
import { moveCapsule, raycast, groundAt, heightAt, heatProps, hurtProp, props } from './world.js';
import { game, shake, pop, hitstop } from './state.js';
import { has } from './skills.js';
import { sfx } from './audio.js';
export const src = {};
export const KINDS = {
  grunt: { hp: 70, sp: 5.6, scale: 1, dmg: 11, reach: 2.1, tint: 0x8d949c, xp: 14, name: 'Trooper' },
  gunner: { hp: 55, sp: 4.6, scale: .98, dmg: 7, reach: 24, tint: 0x4f7486, xp: 16, gun: 1, name: 'Rifleman' },
  brute: { hp: 210, sp: 3.9, scale: 1.24, dmg: 22, reach: 3, tint: 0x9a4a30, xp: 45, armor: 1, name: 'Breaker' },
  boss: { hp: 720, sp: 4.6, scale: 1.52, dmg: 27, reach: 3.8, tint: 0x3a3d47, xp: 200, armor: 1, gun: 1, name: 'Warden' },
};
const a = new V3(), b = new V3(), c = new V3(), tmp = mkPose(), T1 = mkPose(), Yx = new V3(0, 1, 0), qq = new THREE.Quaternion();
let batonG, gunG, matK, matS; const box = (w, h, d, x, y, z, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; return o; };
function weapon(k) {
  matK ||= new THREE.MeshStandardMaterial({ color: 0x15181b, roughness: .42, metalness: .8 }); matS ||= new THREE.MeshStandardMaterial({ color: 0x223344, emissive: new THREE.Color(.25, 1.5, 3.2), emissiveIntensity: 1.6 }); const g = new THREE.Group();
  if (k.gun) g.add(box(.055, .09, .42, 0, .03, .12, matK), box(.03, .03, .34, 0, .045, .47, matK), box(.045, .16, .07, 0, -.07, .12, matK), box(.05, .1, .22, 0, 0, -.2, matK), box(.035, .05, .14, 0, .11, .1, matK), box(.012, .012, .02, 0, .115, .18, matS));
  else if (k.armor) { g.add(box(.06, .06, 1.15, 0, 0, .35, matK), box(.3, .3, .42, 0, 0, .92, matK), box(.31, .06, .3, 0, 0, .92, matS)); }
  else g.add(box(.045, .045, .3, 0, 0, 0, matK), box(.035, .035, .55, 0, 0, .4, matS), box(.06, .06, .05, 0, 0, .14, matK)); return g;
}
export class Enemy {
  constructor(kind, x, z, y) {
    this.kind = kind; const k = this.k = KINDS[kind]; const m = SkeletonUtils.clone(src.soldier); m.traverse(o => { if (o.isMesh) { const M = o.material.clone(); M.color.set(k.tint).multiplyScalar(/isor/.test(o.name) ? .3 : 1.25); M.roughness = /isor/.test(o.name) ? .15 : .62; M.metalness = /isor/.test(o.name) ? .3 : .22; if (/isor/.test(o.name)) { M.emissive.set(k.gun ? 0x1060ff : k.armor ? 0xff2a10 : 0x20a0ff); M.emissiveMap = null; M.emissiveIntensity = .55; } o.material = burnable(M, 2.2); } });
    this.rig = new Rig(m, { flip: true, scale: k.scale * rand(.97, 1.03) }); scene.add(this.rig.root); this.burnU = this.rig.meshes.map(q => q.material.userData.burn);
    this.w = weapon(k); this.w.scale.setScalar(k.scale); scene.add(this.w);
    this.p = new V3(x, y ?? groundAt(x, z, heightAt(x, z) + .6), z); this.v = new V3(); this.r = .38 * k.scale; this.h = 1.8 * k.scale; this.ground = true; this.yaw = rand(6.28); this.hp = this.max = k.hp; this.st = 'chase'; this.t = 0; this.ph = Math.random(); this.cool = rand(.4, 2); this.heat = 0; this.burn = 0; this.char = 0; this.guard = k.armor ? 60 * k.scale : 0; this.act = null; this.actT = 0; this.actW = 0; this.e = 0; this.strafe = Math.random() < .5 ? -1 : 1; this.flash = 0; this.show = 0; this.juggle = 0; this.dead = false; this.gone = 0; this.spawn = .5; this.apply(0, 0);
    fx.smoke(this.p.clone().setY(this.p.y + 1), null, 2, 1.6, .5);
  }
  get mid() { return this._m ||= new V3(), this._m.copy(this.p).setY(this.p.y + this.h * .55); }
  set(st, act, spd = 1) { this.st = st; this.t = 0; if (act !== undefined) { this.act = act; this.actT = 0; this.actS = spd; } }
  busy() { return this.st === 'wind' || this.st === 'aim' || this.st === 'shoot'; }
  /** o: {dmg, dir(V3), kb, up, heat, heavy, bounce, src} */
  hit(o) {
    if (this.dead) return 0; let dmg = o.dmg; if (this.burn > 0 && has('white')) dmg *= 1.4; const burning = this.burn > 0; if (this.guard > 0 && !burning) dmg *= .55; dmg *= rand(.92, 1.08);
    this.hp -= dmg; this.show = 3.5; this.flash = 1; this.heat += (o.heat || 0) / (this.k.armor ? 2.2 : 1); if (this.heat >= 1) this.ignite(4 + (o.heat || 0)); pop(b.copy(this.p).setY(this.p.y + this.h + .1), Math.round(dmg), o.heavy, burning ? '#8fd0ff' : o.heavy ? '#ffb45e' : '#fff');
    const K = this.k.armor ? .45 : 1, d = o.dir || a.set(0, 0, 0); if (this.k.armor) { this.guard -= dmg * (burning ? 1.8 : 1) + (o.heavy ? 14 : 0); }
    if (this.hp <= 0) { this.die(a.copy(d).multiplyScalar((o.kb || 3) * 1.15).setY((o.up || 2) * .8 + 1.5)); return dmg; }
    const open = !this.k.armor || this.guard <= 0; if (open) {
      if (o.up > 5 || this.st === 'air' || o.kb > 9) { this.v.set(d.x * o.kb * K, o.up !== undefined ? o.up * (this.k.armor ? .72 : 1) : 3.2, d.z * o.kb * K); if (this.st === 'air' && !(o.up < 0)) this.v.y = Math.max(this.v.y, 3.4); this.ground = false; this.p.y += .06; this.set('air', o.kb > 9 ? A.tumble : A.juggle); this.juggle++; this.slamFx = o.bounce; }
      else { this.v.x = d.x * (o.kb || 2) * K; this.v.z = d.z * (o.kb || 2) * K; this.set('stagger', Math.random() < .5 ? A.hitF : A.hitG, 1.1); this.stT = .42; }
      if (this.k.armor && this.guard <= 0 && this.st !== 'air') { this.stT = 1.6; if (this.guard > -900) { fx.sparks(this.mid, 24, 7); pop(b.copy(this.p).setY(this.p.y + this.h + .5), 'ARMOUR BROKEN', 1, '#ffd9a0'); this.guard = -1000; setTimeout(() => { if (!this.dead) this.guard = 60 * this.k.scale; }, 7000); } }
    } else sfx.clang(this.mid); return dmg;
  }
  ignite(t) { if (this.dead) return; if (this.burn <= 0) { sfx.ignite(this.p); fx.puff(this.mid, b.set(0, 2, 0), 1.7, .6); } this.burn = Math.max(this.burn, t); this.heat = 0; }
  die(v) {
    this.dead = true; this.st = 'dead'; this.t = 0; game.kills++; this.burnAtDeath = this.burn > 0; this.rag = new Ragdoll(this.rig, v, 7); scene.remove(this.w); game.onKill?.(this);
    if (this.burnAtDeath && has('chain')) { const p = this.mid.clone(); setTimeout(() => { fx.explosion(p, 2.1); sfx.boom(p, .7); game.blast(p, 4.4, 34, 9); }, 260); }
  }
  update(dt) {
    this.t += dt; this.flash = Math.max(0, this.flash - dt * 6); this.show -= dt; const P = game.player;
    if (this.dead) { const rp = this.rag.pos; this.p.set(rp.x, rp.y, rp.z); this.burnTick(dt, true); if (!this.fell && this.p.y - groundAt(this.p.x, this.p.z, this.p.y) < .45) { this.fell = 1; sfx.drop(this.p, 2); } this.rag.sync(); const t0 = this.burnAtDeath ? 2.6 : 4.2; if (this.t > t0) { this.gone += dt / 2.1; this.char = Math.max(this.char, clamp(this.gone * 1.6)); if (Math.random() < dt * 26) { this.rig.at(['Spine1', 'Hips', 'LeftLeg', 'RightLeg', 'LeftForeArm', 'RightForeArm'][Math.random() * 6 | 0], b); fx.ash(b, .15, 2); fx.embers(b, .15, 1, 2); } if (this.gone > 1) { this.dispose(); return false; } } this.uni(); return true; }
    if (this.burn > 0) { this.hp -= dt * (has('white') ? 13 : 8); if (this.hp <= 0) { this.die(b.set(rand(-1, 1), 1.5, rand(-1, 1))); return true; } } this.burnTick(dt); this.spawn -= dt;
    const dx = P.p.x - this.p.x, dz = P.p.z - this.p.z, dist = Math.hypot(dx, dz), dy = P.p.y - this.p.y, to = Math.atan2(dx, dz); let sp = 0, tx = 0, tz = 0; this.cool -= dt; const ally = !P.dead;
    switch (this.st) {
      case 'chase': {
        this.yaw += angDiff(this.yaw, to) * (1 - Math.exp(-7 * dt)); const want = this.k.gun && this.kind !== 'boss' ? 13 : this.cool > 0 ? this.k.reach + 1.9 : this.k.reach * .8; const panic = this.burn > 0 && !this.k.armor;
        if (panic) { sp = 5.5; const an = this.ph * 6.28 + time.t * 1.9 + this.strafe; tx = Math.sin(an); tz = Math.cos(an); if (this.act !== A.panic) { this.act = A.panic; this.actT = 0; this.actS = 1; } this.yaw = Math.atan2(tx, tz); break; } if (this.act === A.panic) this.act = null;
        if (dist > want + .5) { sp = this.k.sp * (dist > 14 ? 1.35 : 1); tx = dx / dist; tz = dz / dist; } else if (dist < want - 1.6) { sp = this.k.sp * .6; tx = -dx / dist; tz = -dz / dist; } else { sp = this.k.sp * .38; tx = dz / dist * this.strafe; tz = -dx / dist * this.strafe; if (Math.random() < dt * .4) this.strafe *= -1; }
        for (const e of game.enemies) if (e !== this && !e.dead) { const ex = this.p.x - e.p.x, ez = this.p.z - e.p.z, d = ex * ex + ez * ez; if (d < 4.4 && d > 1e-3) { tx += ex / d * 1.1; tz += ez / d * 1.1; } }
        a.set(tx, 0, tz).normalize(); if (sp && !raycast(b.copy(this.p).setY(this.p.y + .9), a, 1.4)) { } else if (sp) { const s = this.strafe; const ox = tx; tx = tx * .2 + tz * s; tz = tz * .2 - ox * s; if (Math.random() < dt * .5) this.strafe *= -1; if (this.ground && dy > 1 && Math.random() < dt * 1.2 && !P.air) { this.v.y = Math.min(17, 7 + dy * 1.1); this.ground = false; this.leap = 1; } }
        if (this.ground && dy > 2.5 && !P.air && P.ground && dist < 16 && Math.random() < dt * .5) { const T = .9 + dy * .035; this.v.y = (dy + 1 + 11 * T * T) / T; this.v.x = dx / T * .9; this.v.z = dz / T * .9; this.ground = false; this.p.y += .1; this.set('leap', S.rise); break; }
        if (this.cool <= 0 && ally && this.spawn <= 0) { const melee = game.enemies.filter(e => e.st === 'wind').length, guns = game.enemies.filter(e => e.st === 'aim' || e.st === 'shoot').length; const gun = this.k.gun && (this.kind !== 'boss' || dist > 8);
          if (gun) { if (dist < 34 && guns < 2 && !this.blocked(P)) { this.set('aim', A.rifle); sfx.aim(this); } else this.cool = .4; }
          else if (dist < this.k.reach + .7 && Math.abs(dy) < 1.7 && melee < 2 + (game.wave > 5 ? 1 : 0)) { this.big = this.k.armor && Math.random() < .6; this.set('wind', this.big ? A.bslam : A.swingB, this.k.armor ? .92 : 1); this.struck = false; sfx.windup(this, (this.big ? .97 : .73) / this.actS, this.big); } } break; }
      case 'leap': if (this.ground && this.t > .15) this.set('chase', null); break;
      case 'wind': { const hitT = (this.big ? .97 : .73) / this.actS; if (this.t < hitT - .12) this.yaw += angDiff(this.yaw, to) * (1 - Math.exp(-9 * dt)); if (this.t > hitT - .22 && this.t < hitT && dist > this.k.reach * .6) { sp = 6.5; tx = Math.sin(this.yaw); tz = Math.cos(this.yaw); } this.danger = !this.struck && hitT - this.t < .5 ? hitT - this.t : 0;
        if (this.t >= hitT && !this.struck) { this.struck = true; this.danger = 0; if (this.big) { a.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)).multiplyScalar(1.7 * this.k.scale).add(this.p); shake(.35); sfx.slam(a, .9); fx.ring(a.setY(a.y + .1), Yx, 9, .45, .15, 1.6); for (let i = 0; i < 10; i++) fx.smoke(a, b.set(rand(-5, 5), rand(.5, 2), rand(-5, 5)), .9, 1.3, .4, 0, 1.6); heatProps(a, 0, 0); for (const p of props) if (p.m.position.distanceTo(a) < 4) hurtProp(p, 12, b.copy(p.m.position).sub(a).setY(3).normalize().multiplyScalar(5)); if (dist < 5 && Math.abs(dy) < 1.2) P.hurt(this.k.dmg, a, 9); }
          else if (dist < this.k.reach + .45 && Math.abs(dy) < 1.6 && Math.abs(angDiff(this.yaw, to)) < 1.05) P.hurt(this.k.dmg, this.p, 5); }
        if (this.t > this.act.d / this.actS) { this.cool = rand(1.1, 2.6) * (this.kind === 'boss' ? .5 : 1); this.set('chase', null); } break; }
      case 'aim': { this.yaw += angDiff(this.yaw, to) * (1 - Math.exp(-10 * dt)); const T = 1.0; this.danger = T - this.t < .5 ? T - this.t : 0; this.muzzle(a); this.laser = clamp(this.t / T); if (this.t > T) { this.set('shoot'); this.n = this.kind === 'boss' ? 6 : 3; this.nx = 0; } if (this.blocked(P)) { this.cool = .6; this.set('chase', null); this.laser = this.danger = 0; } break; }
      case 'shoot': this.yaw += angDiff(this.yaw, to) * (1 - Math.exp(-5 * dt)); this.danger = 0; this.laser = 0; if (this.t > this.nx && this.n-- > 0) { this.nx = this.t + .11; this.shoot(P); } if (this.n <= 0 && this.t > this.nx + .3) { this.cool = rand(1.6, 3.2); this.set('chase', null); } break;
      case 'stagger': if (this.t > (this.stT || .4)) { this.cool = Math.max(this.cool, .35); this.set('chase', null); } break;
      case 'air': if (this.ground && this.t > .08) { const vy = -(this.c_vy || 0); if (this.slamFx) { this.slamFx = 0; const q = this.p.clone(); fx.explosion(q.setY(q.y + .3), 1.7); sfx.boom(q, .6); shake(.4); scorch(this.p, Yx, 4); game.blast(q, 3.6, 22, 7, this); if (this.dead) return true; this.v.y = 5.5; this.ground = false; this.p.y += .1; this.t = 0; break; } for (let i = 0; i < 5; i++) fx.smoke(this.p, b.set(rand(-2, 2), .6, rand(-2, 2)), .6, .9, .3, 0, 1.5); sfx.drop(this.p); this.v.multiplyScalar(.35); this.juggle = 0; this.set('down', A.down); } break;
      case 'down': if (this.t > A.down.d) { this.cool = .5; this.set('chase', null); } break;
      case 'held': if (this.t > .9) this.set('air', A.tumble); break;
    }
    if (this.st !== 'wind' && this.st !== 'aim') { this.danger = 0; if (this.st !== 'aim') this.laser = 0; }
    const g = this.st === 'air' ? (this.juggle < 9 ? 13 : 20) : 22; if (this.st !== 'held') { if (this.ground && this.st !== 'air') { const l = Math.hypot(tx, tz) || 1, k = this.st === 'stagger' || this.st === 'down' ? 5 : 11; this.v.x = damp(this.v.x, tx / l * sp, k, dt); this.v.z = damp(this.v.z, tz / l * sp, k, dt); } this.v.y -= g * dt; const vy = this.v.y; moveCapsule(this, dt); this.c_vy = vy; if (this.st === 'air' && this.wall && Math.hypot(this.v.x, this.v.z) < 5 && this.wasFast > 11) { this.wasFast = 0; sfx.drop(this.p, 5); shake(.2); fx.smoke(this.mid, null, 1.5, 1, .4, 0, 1.5); this.hp -= 14; pop(this.mid, 'WALL', 0, '#ffd9a0'); if (this.hp <= 0) { this.die(b.copy(this.wall).multiplyScalar(3).setY(2)); return true; } } this.wasFast = Math.hypot(this.v.x, this.v.z);
      if (this.st === 'air' && this.wasFast > 10) for (const e of game.enemies) if (e !== this && !e.dead && e.st !== 'air' && e.p.distanceToSquared(this.p) < 2.4) { e.hit({ dmg: 14, dir: b.copy(this.v).setY(0).normalize().clone(), kb: 10, up: 4, heat: this.burn > 0 ? 1 : .1 }); this.v.multiplyScalar(.7); } }
    this.apply(dt, Math.hypot(this.v.x, this.v.z)); this.uni(); return true;
  }
  blocked(P) { a.copy(this.mid).setY(this.p.y + this.h * .8); b.copy(P.mid).sub(a); const d = b.length(); return !!raycast(a, b.normalize(), d - .6); }
  muzzle(o) { return o.set(.02, .05, .7 * this.k.scale).applyQuaternion(this.w.quaternion).add(this.w.position); }
  shoot(P) { this.muzzle(a); b.copy(P.mid).addScaledVector(P.v, .06).add(c.set(rand(-.5, .5), rand(-.35, .35), rand(-.5, .5))).sub(a).normalize(); const w = raycast(a, b, 60); c.copy(P.mid).sub(a); const along = c.dot(b), off = c.addScaledVector(b, -along).length(), hit = along > 0 && along < (w ? w.t : 60) && off < .5; const d = hit ? along : w ? w.t : 60; fx.glow(a, 1.6, 4, 7, 12, .06); light(a, 14, 9, .06, new THREE.Color(.5, .8, 1)); const e = a.clone().addScaledVector(b, d); sfx.gun(a, e, hit, !!w); game.beams.push({ a: a.clone(), b: e, t: 0, life: .07 }); if (w && !hit) fx.sparks(e, 5, 4, w.n, .025, .4); if (hit) P.hurt(this.k.dmg, this.p, 1.5, true); }
  burnTick(dt, dead) {
    if (this.burn > 0) { this.burn -= dt; this.char = clamp(this.char + dt * .16); const k = clamp(this.burn / 1.2); this.e += dt * 34 * k; const bones = ['Spine2', 'Spine1', 'Hips', 'LeftForeArm', 'RightForeArm', 'LeftArm', 'RightArm', 'LeftLeg', 'RightLeg', 'LeftUpLeg', 'Head'];
      while (this.e > 1) { this.e--; this.rig.at(bones[Math.random() * bones.length | 0], b); b.x += rand(-.14, .14); b.y += rand(-.12, .1); b.z += rand(-.14, .14); const v = this.rag ? this.rag.b[1].velocity : this.v; fx.flame(b, c.set(v.x * .35, rand(.2, 1) + v.y * .3, v.z * .35), rand(.42, .95) * this.k.scale, .5, 1.05, has('white') ? 1 : 0); if (Math.random() < .10) fx.smoke(b.setY(b.y + .7), c.set(0, 1.5, 0), .7, 2.2, .34, .5, .5); if (Math.random() < .16) fx.embers(b, .2, 1, 3); }
      light(this.rig.at('Spine1', b).setY(b.y + .9), 5 * k, 9); if (!dead && has('spread')) for (const e of game.enemies) if (e !== this && !e.dead && e.burn <= 0 && e.p.distanceToSquared(this.p) < 6.5) e.heat += dt * .9, e.heat >= 1 && e.ignite(4); if (Math.random() < dt * 4) heatProps(this.p, 2, .15); }
    else { this.heat = Math.max(0, this.heat - dt * .08); if (this.char > .04 && Math.random() < dt * 3) fx.smoke(this.rig.at('Spine2', b), c.set(0, .8, 0), .35, 1.4, .2, 0, .8); }
    this.glowH = damp(this.glowH || 0, this.burn > 0 ? 1 : this.char > .05 ? .35 : 0, 2, dt);
  }
  uni() { for (const u of this.burnU) { u.uBurn.value = clamp(this.char * .85 + (this.burn > 0 ? .12 : 0)); u.uHeat.value = this.gone > 0 ? 1 : this.glowH || 0; u.uGone.value = this.gone; u.uRim.value = this.flash * .9 + clamp(this.heat) * .12; u.uT.value = time.t; } }
  apply(dt, sp) {
    const r = this.rig, P = r.p, run = clamp((sp - 2) / 3); this.ph += dt * (sp < .3 ? .4 : lerp(1.03 * sp / 1.7, 1.43 * sp / 5.2, run)); const mv = clamp(sp / 1.4); copyPose(P, this.k.gun ? A.rifle.k[0][1] : A.guard.k[0][1]); if (mv > 0) { sampleClip('walk', this.ph, tmp); if (run > 0) blend(tmp, sampleClip('run', this.ph, T1), run); if (this.k.gun) blend(tmp, A.rifle.k[0][1], .92, true); blend(P, tmp, mv); }
    if (this.act) { this.actT += dt * (this.actS || 1); if (this.act.k) sampleAct(this.act, this.actT, tmp, this.act === A.tumble || this.act === A.juggle || this.act === A.panic); else copyPose(tmp, this.act); this.actW = Math.min(1, this.actW + dt * 14); blend(P, tmp, this.actW, this.act === A.panic); } else this.actW = 0;
    r.root.position.copy(this.p); r.root.rotation.y = this.yaw; r.fist[0] = r.fist[1] = 1; r.apply(P); r.root.updateMatrixWorld(true);
    r.at('RightHand', this.w.position); qq.copy(r.root.quaternion).multiply(P.q[13]); const g = this.k.gun; if (g && this.act !== A.tumble && this.act !== A.down && this.act !== A.juggle && this.st !== 'stagger') { r.at('LeftHand', b).sub(this.w.position); if (this.st === 'aim' || this.st === 'shoot') b.copy(game.player.mid).sub(this.w.position); b.normalize(); this.w.quaternion.setFromUnitVectors(c.set(0, 0, 1), b); } else { b.set(-.25, 0, 1).normalize(); this.w.quaternion.copy(qq).multiply(new THREE.Quaternion().setFromUnitVectors(c.set(0, 0, 1), b)); } b.set(-.09 * this.k.scale, -.03, 0).applyQuaternion(qq); this.w.position.add(b);
  }
  dispose() { scene.remove(this.rig.root, this.w); this.rag?.dispose(); for (const m of this.rig.meshes) { m.material.dispose(); m.skeleton?.dispose?.(); } }
}
