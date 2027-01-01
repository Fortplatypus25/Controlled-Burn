// Everybody who walks the county: one body moved by recorded movements, blows and burning, things in the hand, pockets, and the criminals' way of fighting
import { hypot } from './num.js';
import * as THREE from 'three';
import { V3, rand, clamp, lerp, damp, angDiff, time, camera } from './core.js';
import { fx, light, scorch } from './fx.js';
import { A, S, clips, mkPose, copyPose, blend, sampleClip, sampleAct, Ragdoll, pose } from './anim.js';
import { Body, models, rng } from './people.js';
import { Stance, Relax, Feet, girdle, stride, weight } from './limbs.js';
import { moveCapsule, raycast, groundAt, heightAt, heatProps, hurtProp, props } from './world.js';
import { place, remove, moveInst } from './kit.js';
import { game, shake, pop } from './state.js';
import { has } from './skills.js';
import { sfx } from './audio.js';
const { sin, cos, abs, max, min, atan2, PI } = Math, a = new V3(), b = new V3(), c = new V3(), d = new V3(), tmp = mkPose(), T1 = mkPose(), UP = new V3(0, 1, 0), Q = THREE.Quaternion, q1 = new Q(), q2 = new Q(), q3 = new Q(), m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), ONE = new V3(1, 1, 1);
const act = (d, ...k) => ({ k: k.map(([t, p]) => [t, pose(p)]), d });
const STAND = { ll: [.16, -.95, .28], ls: [.03, -1, -.14], rl: [.2, -.96, -.16], rs: [.03, -.95, -.34], o: [0, -.035, 0] };
/** more poses: pistol in both hands, one hand pointing, hands up, shotgun, fire hose, hands before the face */
export const PO = {
  pistol: act(1, [0, { ...STAND, t: [-.12, .05, 0], h: [.12, .02, 0], ra: [.10, -.10, 1], rf: [-.16, .06, 1], la: [.04, -.16, 1], lf: [-.40, .10, .95] }], [1, { ...STAND, t: [-.12, .06, 0], h: [.12, .02, 0], ra: [.10, -.09, 1], rf: [-.16, .07, 1], la: [.04, -.15, 1], lf: [-.40, .11, .95] }]),
  ready: act(1, [0, { ...STAND, t: [-.1, .08, 0], ra: [.28, -.85, .35], rf: [-.25, -.35, .9], la: [.25, -.85, .35], lf: [-.45, -.30, .8] }], [1, { ...STAND, t: [-.1, .09, 0], ra: [.28, -.85, .37], rf: [-.25, -.35, .9], la: [.25, -.85, .37], lf: [-.45, -.30, .8] }]),
  gun: act(1, [0, { ...STAND, t: [-.45, .05, 0], h: [.4, .1, 0], ra: [.45, -.5, .4], rf: [-.35, .25, .85], la: [-.05, -.15, .95], lf: [-.35, .12, .95] }], [1, { ...STAND, t: [-.45, .06, 0], h: [.4, .1, 0], ra: [.45, -.5, .4], rf: [-.35, .25, .85], la: [-.05, -.15, .95], lf: [-.35, .12, .95] }]),
  low: act(1, [0, { ...STAND, t: [-.2, .1, 0], ra: [.35, -.85, .05], rf: [-.35, -.2, .9], la: [.05, -.75, .6], lf: [-.55, -.25, .8] }], [1, { ...STAND, t: [-.2, .11, 0], ra: [.35, -.85, .05], rf: [-.35, -.2, .9], la: [.05, -.75, .62], lf: [-.55, -.25, .8] }]),
  up: act(1.6, [0, { ll: [.13, -1, .05], ls: [.02, -1, -.06], rl: [.13, -1, -.03], rs: [.02, -1, -.1], t: [0, -.06, 0], la: [.85, .25, .15], lf: [.12, 1, .12], ra: [.85, .25, .15], rf: [.12, 1, .12] }], [.8, { ll: [.13, -1, .05], ls: [.02, -1, -.06], rl: [.13, -1, -.03], rs: [.02, -1, -.1], t: [.05, -.04, 0], la: [.85, .2, .2], lf: [.16, 1, .16], ra: [.85, .22, .18], rf: [.08, 1, .14] }], [1.6, { ll: [.13, -1, .05], ls: [.02, -1, -.06], rl: [.13, -1, -.03], rs: [.02, -1, -.1], t: [0, -.06, 0], la: [.85, .25, .15], lf: [.12, 1, .12], ra: [.85, .25, .15], rf: [.12, 1, .12] }]),
  hose: act(1.2, [0, { ...STAND, t: [-.25, .12, 0], ra: [.35, -.9, -.05], rf: [-.35, -.02, .95], la: [.0, -.55, .8], lf: [-.45, .05, .9] }], [.6, { ...STAND, t: [-.22, .15, 0], ra: [.35, -.9, -.02], rf: [-.35, 0, .95], la: [.0, -.53, .8], lf: [-.45, .08, .9] }], [1.2, { ...STAND, t: [-.25, .12, 0], ra: [.35, -.9, -.05], rf: [-.35, -.02, .95], la: [.0, -.55, .8], lf: [-.45, .05, .9] }]),
  head: act(2.4, [0, { ...STAND, t: [.02, 0, 0], h: [-.08, 0, 0], la: [.72, .40, .34], lf: [-.66, .72, -.12], ra: [.72, .38, .36], rf: [-.66, .72, -.10] }], [1.2, { ...STAND, t: [-.02, .05, 0], h: [-.04, .06, 0], la: [.70, .36, .40], lf: [-.66, .72, -.06], ra: [.74, .42, .32], rf: [-.64, .74, -.14] }], [2.4, { ...STAND, t: [.02, 0, 0], h: [-.08, 0, 0], la: [.72, .40, .34], lf: [-.66, .72, -.12], ra: [.72, .38, .36], rf: [-.66, .72, -.10] }]),
  scared: act(.7, [0, { ...STAND, t: [.06, 0, 0], h: [.02, 0, 0], la: [.20, -.82, .46], lf: [-.34, .88, .30], ra: [.20, -.82, .46], rf: [-.30, .90, .30] }], [.35, { ...STAND, t: [.075, .012, 0], h: [.03, -.02, 0], la: [.19, -.82, .475], lf: [-.35, .88, .29], ra: [.21, -.82, .455], rf: [-.29, .90, .31] }], [.7, { ...STAND, t: [.06, 0, 0], h: [.02, 0, 0], la: [.20, -.82, .46], lf: [-.34, .88, .30], ra: [.20, -.82, .46], rf: [-.30, .90, .30] }]),
  point: act(2, [0, { ...STAND, t: [0, .16, 0], la: [.13, -1, .02], lf: [.04, -1, .16], ra: [.16, .02, 1], rf: [.02, .08, 1] }], [1, { ...STAND, t: [0, .18, 0], la: [.13, -1, .03], lf: [.04, -1, .17], ra: [.15, -.04, 1], rf: [.02, .02, 1] }], [2, { ...STAND, t: [0, .16, 0], la: [.13, -1, .02], lf: [.04, -1, .16], ra: [.16, .02, 1], rf: [.02, .08, 1] }]),
  shield: act(1, [0, { ...STAND, t: [.2, -.25, .05], h: [.35, .2, 0], la: [.35, .15, .9], lf: [-.8, .55, .35], ra: [.5, -.35, .75], rf: [-.55, .75, .3] }], [1, { ...STAND, t: [.2, -.27, .05], h: [.35, .2, 0], la: [.35, .18, .9], lf: [-.8, .55, .35], ra: [.5, -.35, .75], rf: [-.55, .77, .3] }]),
  wheel: act(1, [0, { t: [0, -.16, 0], la: [.10, -.55, .85], lf: [-.05, .15, 1], ra: [.10, -.55, .85], rf: [-.05, .15, 1], ll: [.12, -.18, 1], ls: [.02, -.85, .5], rl: [.12, -.18, 1], rs: [.02, -.85, .5] }], [1, { t: [0, -.16, 0], la: [.10, -.55, .85], lf: [-.05, .15, 1], ra: [.10, -.55, .85], rf: [-.05, .15, 1], ll: [.12, -.18, 1], ls: [.02, -.85, .5], rl: [.12, -.18, 1], rs: [.02, -.85, .5] }]),
};
/** how each of the 18 bodies walks and runs */
export const GAIT = { farmer: ['walk_s', 'jog'], farmhand: ['walk', 'run'], shopkeeper: ['walk_x', 'jog'], hunter: ['walk_b', 'run'], pastor: ['walk_o', 'jog'], worker: ['walk', 'run'], mechanic: ['walk', 'run'], deputy: ['walk_b', 'run'], fireman: ['walk_b', 'run'], mother: ['walk_w', 'flee'], waitress: ['walk_w', 'flee'], oldlady: ['walk_o', 'jog'], teacher: ['walk_w', 'flee'], youngwoman: ['walk_w', 'flee'], thug: ['walk', 'run'], thief: ['walk', 'run'], brute: ['walk_s', 'jog'], boss: ['walk_b', 'run'] };
/** and how they stand: what the arms like to do, half the distance of the feet, how bent the back is */
export const HABIT = { farmer: { arms: ['hang', 'pocket', 'hip'], w: .096, toe: .22, stoop: .045 }, farmhand: { arms: ['hang', 'pocket'] }, shopkeeper: { arms: ['hang', 'front', 'hip'], stoop: .02 }, hunter: { arms: ['hang', 'belt'], w: .098 }, pastor: { arms: ['front', 'back', 'hang'], stoop: .035, life: .7 }, worker: { arms: ['hang', 'pocket', 'hip'] }, mechanic: { arms: ['hang', 'hip', 'pocket'] }, deputy: { arms: ['belt', 'hang', 'hip'], w: .10, toe: .2 }, fireman: { arms: ['hang', 'back', 'hip'], w: .096 }, mother: { arms: ['hang', 'front', 'hip'], w: .072, toe: .1 }, waitress: { arms: ['hang', 'hip', 'front'], w: .068, toe: .1 }, oldlady: { arms: ['front', 'hang'], w: .078, toe: .12, stoop: .10, life: .6 }, teacher: { arms: ['front', 'hang'], w: .066, toe: .1 }, youngwoman: { arms: ['hang', 'pocket', 'hip'], w: .07, toe: .1 }, thug: { arms: ['hang', 'pocket'], w: .098 }, thief: { arms: ['pocket', 'hang'], stoop: .03 }, brute: { arms: ['hang', 'belt'], w: .115, toe: .24 }, boss: { arms: ['back', 'pocket', 'hip'], w: .098, life: .6 } };
/** gestures: the recording moves only the upper body, the feet stay where they stand */
const GEST = new Set(['talk', 'story', 'argue', 'laugh', 'phone', 'shrug', 'coffee', 'eat', 'smoke', 'pay', 'wave', 'hail', 'cry']), AHEAD = [0, 0], LOW = new Set(['seat', 'seated', 'rise', 'drive', 'lie', 'bed', 'up_front', 'up_back', 'up_side', 'duck', 'low', 'pick', 'lift', 'dodge']), near = (a, b, d) => a < b ? min(b, a + d) : max(b, a - d), onto = (x, z, y) => groundAt(x, z, y + .45);
const HEAVY = new Set([A.tumble, A.juggle, A.down]);
export const lying = p => p.act === A.down;

// ---------- things in the hand. [how, grip on the model, turn] : rod = in one fist, two = between both hands, gun = points at something, dn = hangs from the hand ----------
const HOLD = {
  s_bat: ['rod', .13], s_crowbar: ['rod', .10], s_sledge: ['rod', .28], s_axe: ['rod', .16], s_hammer: ['rod', .08], s_wrench: ['rod', .07], g_revolver: ['gun'], g_pistol: ['gun'], g_shotgun: ['gun', 2], g_nozzle: ['gun', 2], g_radio: ['up'], g_receiver: ['ear'], g_smoke: ['tip'],
  g_broom: ['two', 1.10], g_rake: ['two', .955], g_hoe: ['two', 1.03], g_shovel: ['two', .86], g_fork: ['two', .98], g_mop: ['two', 1.06], g_purse: ['dn'], g_bag: ['dn'], g_loot: ['dn'], s_bucket: ['dn', .36], s_jerry: ['dn', .44], s_lantern: ['dn', .29], g_torch: ['gun'], g_book: ['up'], g_clip: ['flat'], g_mug: ['up'], g_cash: ['flat'], g_paper: ['page'], g_rod: ['rod', .16],
};
/** the model stands in the hand like this: matrix hand -> thing */
const HM = {}; { const mk = (x, y, z, p = [0, 0, 0]) => new THREE.Matrix4().makeBasis(x, y, z).setPosition(...p), X = (x, y, z) => new V3(x, y, z).normalize();
  for (const s of [1, -1]) { // s: 1 left hand (fingers towards +x), -1 right hand. In the hand: x along the arm, y the back of the hand, z the thumb's side
    const y = X(s * .22, 0, 1), x = X(0, -1, 0), z = new V3().crossVectors(x, y); HM['rod' + s] = mk(x, y, z); HM['gun' + s] = mk(X(0, -s, 0), X(0, 0, 1), X(s, 0, 0)); HM['up' + s] = mk(X(0, -1, 0), X(s * .1, 0, 1), new V3().crossVectors(X(0, -1, 0), X(s * .1, 0, 1)), [s * .01, -.012, 0]);
    HM['ear' + s] = mk(X(0, -1, 0), X(-s * .2, 0, 1), new V3().crossVectors(X(0, -1, 0), X(-s * .2, 0, 1)), [0, -.02, 0]); HM['tip' + s] = mk(X(0, 0, 1), X(s, .5, .2), new V3().crossVectors(X(0, 0, 1), X(s, .5, .2)).normalize(), [s * .075, .010, .018]); HM['flat' + s] = mk(X(0, 0, 1), X(s, 0, 0), X(0, s, 0), [s * .06, -.03, 0]); HM['page' + s] = mk(X(0, 0, s), X(s, 0, 0), X(0, 1, 0), [s * .1, -.02, .2]); } }
// how far above its foot a thing is held
const GRIP = { it_beer: .075, it_bar: .03, it_jerky: .04, it_taffy: .035, it_bread: .03, it_matches: .035, it_donut: .03, it_apple: .035 };
export class Tool {
  constructor(name, right = true) { const h = HOLD[name] || (name.startsWith('it_') ? ['up'] : ['dn']); this.name = name; this.right = right; this.how = h[0]; this.g = h[1] || 0; this.it = place(name, 0, -900, 0, 0, { solid: 0, wear: rand(.3, .8), seed: Math.random() }); this.pos = new V3(); this.q = new Q(); this.off = false; this.M = new THREE.Matrix4(); }
  /** aim: a place the gun points at */
  tick(B, aim, s = 1) {
    if (this.off) return; const R = this.right, hs = R ? -1 : 1, i = R ? 13 : 9; let how = this.how;
    if (how === 'two' || (how === 'gun' && this.g === 2)) { B.hand(true, m1); a.setFromMatrixPosition(m1); B.hand(false, m2); b.setFromMatrixPosition(m2);
      if (how === 'two') { const hi = a.y > b.y ? a : b, lo = hi === a ? b : a; d.copy(lo).sub(hi); if (d.lengthSq() < .02) d.set(0, -1, 0); d.normalize(); if (d.y > -.25) d.setY(-.25).normalize(); const y0 = B.root.position.y + .015; let t = (lo.y - y0) / -d.y - this.g; t = clamp(t, -.25, .32); this.pos.copy(lo).addScaledVector(d, t); q1.setFromUnitVectors(UP, c.copy(d).negate()); // the head turns to where the person looks
        c.set(0, 0, 1).applyQuaternion(q1); const f = d.set(0, 0, 1).applyQuaternion(B.root.quaternion), y = q2.setFromAxisAngle(UP, 0); void y; const an = atan2(f.x, f.z) - atan2(c.x, c.z); this.q.copy(q1).multiply(q2.setFromAxisAngle(UP, an)); }
      else { if (aim) d.copy(aim).sub(a); else d.copy(b).sub(a); if (d.lengthSq() < 1e-4) d.set(0, 0, 1); this.pos.copy(this.name === 'g_nozzle' ? b : a); this.point(d.normalize()); } } // the front hand holds the nozzle, the other one the hose behind it
    else if (how === 'gun' && aim) { B.hand(R, m1); this.pos.setFromMatrixPosition(m1); this.point(d.copy(aim).sub(this.pos).normalize()); }
    else { B.hand(R, m1); if (how === 'dn') { this.pos.setFromMatrixPosition(m1); this.q.copy(B.root.quaternion).multiply(q1.setFromAxisAngle(UP, 1.45)); if (this.g) this.pos.y -= this.g * s; } else { m2.multiplyMatrices(m1, HM[(how === 'two' ? 'rod' : how) + hs]); m2.decompose(this.pos, this.q, c); if (how === 'rod') this.pos.addScaledVector(d.set(0, 1, 0).applyQuaternion(this.q), -this.g * s); else if (how === 'up') this.pos.addScaledVector(d.set(0, 1, 0).applyQuaternion(this.q), -(this.low ??= GRIP[this.name] ?? .4 * (this.it.m.bb?.[4] ?? .1)) * s); } }
    this.M.compose(this.pos, this.q, c.setScalar(s)); moveInst(this.it, this.M);
  }
  point(dir) { b.crossVectors(UP, dir).normalize(); c.crossVectors(dir, b); m1.makeBasis(b, c, dir); this.q.setFromRotationMatrix(m1); }
  /** where the shot leaves */
  muzzle(o) { return o.set(0, this.name === 'g_shotgun' ? .054 : .06, this.name === 'g_shotgun' ? .68 : this.name === 'g_nozzle' ? .18 : .17).applyQuaternion(this.q).add(this.pos); }
  /** falls to the ground and stays there */
  drop() { if (this.off) return; this.off = true; const y = groundAt(this.pos.x, this.pos.z, this.pos.y + .3) + .03; q1.setFromAxisAngle(UP, rand(6.28)); q2.setFromAxisAngle(b.set(1, 0, 0), PI / 2); this.M.compose(a.set(this.pos.x, y, this.pos.z), q1.multiply(q2), c.setScalar(1)); moveInst(this.it, this.M); }
  dispose() { if (this.it) remove(this.it); this.it = null; this.off = true; }
}

// ---------- everybody ----------
let serial = 0; export const crowd = new Set();
export class Person {
  constructor(o) {
    const M = models.get(o.model); this.o = o; this.id = ++serial; this.model = o.model; this.name = o.name || ''; this.kind = o.kind || 'folk'; this.k = o.k || { hp: 45, sp: 4.6, scale: 1, xp: 0, name: 'Resident' }; const s = this.k.scale || 1;
    this.body = new Body({ height: o.height ?? s * (.965 + Math.random() * .07), ...o, model: o.model }); this.rig = this.body; this.sc = this.body.root.scale.x; this.woman = !M.h.male; this.gait = o.gait || GAIT[o.model]; this.r = .33 * this.sc; this.h = (M.h.height || 1.78) * this.sc;
    this.p = new V3(o.x, o.y ?? groundAt(o.x, o.z, heightAt(o.x, o.z) + .6), o.z); this.v = new V3(); this.ground = true; this.yaw = o.yaw ?? rand(6.28); this.hp = this.max = this.k.hp; this.st = o.st || 'live'; this.t = 0; this.ph = Math.random(); this.cool = rand(.4, 2); this.heat = this.burn = this.char = 0; this.guard = this.k.armor ? 60 * s : 0;
    this.act = null; this.actT = this.actW = 0; this.actS = 1; this.clip = o.clip || null; this.cp = Math.random(); this.cs = 1; this.prev = mkPose(); this.fade = 0; this.e = 0; this.strafe = Math.random() < .5 ? -1 : 1; this.flash = 0; this.show = 0; this.juggle = 0; this.dead = false; this.gone = 0; this.spawn = .5; this.foe = !!o.foe; this.safe = !!o.safe; this.look = null; this.lw = 0; this.w = { x: 0, z: 0, sp: 0 }; const R = rng(o.seed ?? this.id * 7919); this.legs = new Stance(M.geo, R, { ...HABIT[o.model], ...(o.habit || {}) }); this.rx = new Relax(M.geo); this.feet = new Feet(M.geo); this.wt = [1, 1]; this.mv = this.run = 0; this.armk = .82 + R() * .34;
    this.tool = o.tool ? new Tool(o.tool, o.left !== true) : null; this.pockets = o.pockets || null; this.brain = o.brain || null; crowd.add(this); this.animate(0, 0); if (o.puff) fx.smoke(a.copy(this.p).setY(this.p.y + 1), null, 2, 1.6, .5);
  }
  get mid() { return this._m ||= new V3(), this._m.copy(this.p).setY(this.p.y + this.h * .55); }
  give(name, right = true) { this.tool?.dispose(); this.tool = name ? new Tool(name, right) : null; return this; }
  set(st, act, spd = 1) { this.st = st; this.t = 0; if (act !== undefined) { this.act = act; this.actT = 0; this.actS = spd; if (act) this.actW = 0; } }
  /** changes the calm movement (clip of recorded movement) with a soft cross-fade */
  do(name, speed = 1, phase) { name ||= null; if (this.clip === name) { this.cs = speed; return this; } copyPose(this.prev, this.body.p); this.fade = 1; this.clip = name; this.cs = speed; this.cp = phase ?? (!name || clips[name].k === 'once' ? 0 : Math.random()); return this; }
  get over() { return !this.clip || clips[this.clip].k === 'once' && this.cp >= 1; }
  play(an, sp = 1, upper = false) { this.act = an; this.actT = 0; this.actS = sp; this.actW = 0; this.actU = upper; }
  /** o: {dmg, dir(V3), kb, up, heat, heavy, bounce, by} */
  hit(o) {
    if (this.dead) return 0; if (this.safe) { this.onSafe?.(o); return 0; } let dmg = o.dmg; if (this.burn > 0 && has('white')) dmg *= 1.4; const burning = this.burn > 0; if (this.guard > 0 && !burning) dmg *= .55; dmg *= rand(.92, 1.08);
    this.hp -= dmg; this.show = 3.5; this.flash = 1; this.heat += (o.heat || 0) / (this.k.armor ? 2.2 : 1); if (this.heat >= 1) this.ignite(4 + (o.heat || 0)); pop(b.copy(this.p).setY(this.p.y + this.h + .1), Math.round(dmg), o.heavy, burning ? '#8fd0ff' : o.heavy ? '#ffb45e' : '#fff'); this.onHurt?.(o, dmg);
    const kk = this.k.armor ? .45 : 1, D = o.dir || a.set(0, 0, 0); if (this.k.armor) this.guard -= dmg * (burning ? 1.8 : 1) + (o.heavy ? 14 : 0);
    if (this.hp <= 0) { this.die(a.copy(D).multiplyScalar((o.kb || 3) * 1.15).setY((o.up || 2) * .8 + 1.5), o); return dmg; }
    const open = !this.k.armor || this.guard <= 0; if (open) {
      if (o.up > 5 || this.st === 'air' || o.kb > 9) { this.v.set(D.x * o.kb * kk, o.up !== undefined ? o.up * (this.k.armor ? .72 : 1) : 3.2, D.z * o.kb * kk); if (this.st === 'air' && !(o.up < 0)) this.v.y = max(this.v.y, 3.4); this.ground = false; this.p.y += .06; this.set('air', o.kb > 9 ? A.tumble : A.juggle); this.juggle++; this.slamFx = o.bounce; }
      else { this.v.x = D.x * (o.kb || 2) * kk; this.v.z = D.z * (o.kb || 2) * kk; this.set('stagger', Math.random() < .5 ? A.hitF : A.hitG, 1.1); this.stT = .42; }
      if (this.k.armor && this.guard <= 0 && this.st !== 'air') { this.stT = 1.6; if (this.guard > -900) { fx.sparks(this.mid, 16, 6); pop(b.copy(this.p).setY(this.p.y + this.h + .5), 'GUARD BROKEN', 1, '#ffd9a0'); this.guard = -1000; game.later(7, () => { if (!this.dead) this.guard = 60 * this.sc; }); } }
    } else sfx.clang(this.mid); return dmg;
  }
  ignite(t) { if (this.dead || this.safe) { this.heat = 0; return; } if (this.burn <= 0) { sfx.ignite(this.p); fx.puff(this.mid, b.set(0, 2, 0), 1.7, .6); this.onBurn?.(); } this.burn = max(this.burn, t); this.heat = 0; }
  die(v, o) {
    if (this.dead) return; this.dead = true; this.foe0 = this.foe; this.st = 'dead'; this.t = 0; this.burnAtDeath = this.burn > 0; const B = this.body; B.lk[0] = B.lk[1] = 0; B.free = true; B.shut = 0; this.still = 0; this.rag = new Ragdoll(B, v, 7); this.tool?.drop(); game.onKill?.(this, o); this.onDeath?.(o);
    if (this.burnAtDeath && has('chain')) { const p = this.mid.clone(); game.later(.26, () => { fx.explosion(p, 2.1); sfx.boom(p, .7); game.blast(p, 4.4, 34, 9); }); }
  }
  /** a push for somebody who lies on the ground */
  push(v) { if (!this.rag) this.rag = new Ragdoll(this.body, b.set(0, 0, 0), 2); this.rag.impulse(v); this.still = 0; }
  lie(dt) {
    const B = this.body; if (this.rag) { const rp = this.rag.pos; this.p.set(rp.x, rp.y, rp.z); if (!this.fell && this.p.y - groundAt(this.p.x, this.p.z, this.p.y) < .45) { this.fell = 1; sfx.drop(this.p, 2); } this.rag.sync(); const v = this.rag.b[1].velocity; this.still = v.x * v.x + v.y * v.y + v.z * v.z < .02 || this.rag.b[1].sleepState === 2 ? this.still + dt : 0; if (this.still > 1.2) { this.rag.dispose(); this.rag = null; } }
    this.burnTick(dt, true); B.shut = clamp(this.t * 2) * .92;
    // the body stays until nobody looks; those who burned fall to ash
    if (this.burnAtDeath && this.k.ash !== 0 && this.t > 9) { this.gone += dt / 3; if (Math.random() < dt * 22) { B.at(['Spine1', 'Hips', 'LeftLeg', 'RightLeg', 'LeftForeArm', 'RightForeArm'][Math.random() * 6 | 0], b); fx.ash(b, .15, 2); fx.embers(b, .15, 1, 2); } if (this.gone > 1) { this.dispose(); return false; } }
    if (this.t > (this.keep ?? 25)) { const dist = camera.position.distanceTo(this.p); a.copy(this.p).sub(camera.position).divideScalar(dist || 1); camera.getWorldDirection(b); if (dist > 90 || (a.dot(b) < .3 && dist > 6)) { this.dispose(); return false; } } this.uni(); return true;
  }
  update(dt) {
    this.t += dt; this.flash = max(0, this.flash - dt * 6); this.show -= dt; if (this.dead) return this.lie(dt);
    if (this.burn > 0) { this.hp -= dt * (has('white') ? 13 : 8) * (this.k.tough || 1); if (this.hp <= 0) { this.die(b.set(rand(-1, 1), 1.5, rand(-1, 1)), { fire: 1 }); return true; } } this.burnTick(dt); this.spawn -= dt; this.cool -= dt; const w = this.w; w.x = w.z = w.sp = 0;
    switch (this.st) {
      case 'leap': if (this.ground && this.t > .15) this.set('live', null); break;
      case 'stagger': if (this.t > (this.stT || .4)) { this.cool = max(this.cool, .35); this.set('live', null); } break;
      case 'air': if (this.ground && this.t > .08) { if (this.slamFx) { this.slamFx = 0; const q = this.p.clone(); fx.explosion(q.setY(q.y + .3), 1.7); sfx.boom(q, .6); shake(.4); scorch(this.p, UP, 4); game.blast(q, 3.6, 22, 7, this); if (this.dead) return true; this.v.y = 5.5; this.ground = false; this.p.y += .1; this.t = 0; break; } for (let i = 0; i < 5; i++) fx.smoke(this.p, b.set(rand(-2, 2), .6, rand(-2, 2)), .6, .9, .3, 0, 1.5); sfx.drop(this.p); this.v.multiplyScalar(.35); this.juggle = 0; this.set('down', A.down); } break;
      case 'down': if (this.t > A.down.d) { this.cool = .5; this.set('live', null); } break;
      case 'held': if (this.t > .9) this.set('air', A.tumble); break;
      case 'fixed': this.brain?.(this, dt, w); this.animate(dt, 0); this.uni(); return true; // sits, lies or is moved by a scene
      default: if (this.brain?.(this, dt, w) === false) return !this.disposed; if (this.disposed) return false; if (this.dead) return true;
    }
    if (this.st !== 'wind' && this.st !== 'aim') { this.danger = 0; this.laser = 0; }
    const g = this.st === 'air' ? (this.juggle < 9 ? 13 : 20) : 22; if (this.st !== 'held') { if (this.ground && this.st !== 'air') { const l = hypot(w.x, w.z) || 1, k = this.st === 'stagger' || this.st === 'down' ? 5 : this.foe ? 9 : w.sp < 2.3 ? 4.4 : 5.5; this.v.x = damp(this.v.x, w.x / l * w.sp, k, dt); this.v.z = damp(this.v.z, w.z / l * w.sp, k, dt); } this.v.y -= g * dt; if (this.far && this.ground && !w.sp && this.v.x * this.v.x + this.v.z * this.v.z < .01) this.v.set(0, 0, 0); else moveCapsule(this, dt);
      if (this.st === 'air' && this.wall && hypot(this.v.x, this.v.z) < 5 && this.wasFast > 11) { this.wasFast = 0; sfx.drop(this.p, 5); shake(.2); fx.smoke(this.mid, null, 1.5, 1, .4, 0, 1.5); this.hp -= 14; pop(this.mid, 'WALL', 0, '#ffd9a0'); if (this.hp <= 0) { this.die(b.copy(this.wall).multiplyScalar(3).setY(2), {}); return true; } } this.wasFast = hypot(this.v.x, this.v.z);
      if (this.st === 'air' && this.wasFast > 10) for (const e of game.enemies) if (e !== this && !e.dead && !e.car && e.st !== 'air' && e.p.distanceToSquared(this.p) < 2.4) { e.hit({ dmg: 14, dir: b.copy(this.v).setY(0).normalize().clone(), kb: 10, up: 4, heat: this.burn > 0 ? 1 : .1 }); this.v.multiplyScalar(.7); } }
    this.animate(dt, hypot(this.v.x, this.v.z)); this.uni(); return true;
  }
  /** turns towards a direction (yaw) */
  turn(to, k, dt) { this.yaw += angDiff(this.yaw, to) * (1 - Math.exp(-k * dt)); }
  /** keeps away from others and round what stands in the way */
  steer(w, dt, sep = 1.1) {
    for (const e of game.enemies) if (e !== this && !e.dead) { const x = this.p.x - e.p.x, z = this.p.z - e.p.z, q = x * x + z * z, R = e.car ? 9 : 2; if (q < R && q > 1e-3) { w.x += x / q * sep; w.z += z / q * sep; } }
    if (!w.sp) return; a.set(w.x, 0, w.z).normalize(); this.sT = (this.sT || 0) - dt; if (this.sT < 0) { this.sT = .12 + Math.random() * .06; const h = raycast(b.copy(this.p).setY(this.p.y + .7), a, .7 + w.sp * .28); if (h && abs(h.n.y) < .6) { if (!this.block) { const l = raycast(b, c.set(a.z * .8 + a.x * .6, 0, -a.x * .8 + a.z * .6), 2.4), r = raycast(b, d.set(-a.z * .8 + a.x * .6, 0, a.x * .8 + a.z * .6), 2.4); this.strafe = (l ? l.t : 3) > (r ? r.t : 3) ? 1 : -1; } this.block = .5; } } if (this.block > 0) { this.block -= dt; const s = this.strafe, x = w.x; w.x = w.x * .25 + w.z * s; w.z = w.z * .25 - x * s; } else this.block = 0;
  }
  burnTick(dt, dead) {
    if (this.burn > 0) { this.burn -= dt; this.char = clamp(this.char + dt * .12); const k = clamp(this.burn / 1.2); this.e += dt * 34 * k; const bones = ['Spine2', 'Spine1', 'Hips', 'LeftForeArm', 'RightForeArm', 'LeftArm', 'RightArm', 'LeftLeg', 'RightLeg', 'LeftUpLeg', 'Head'], S0 = this.sc;
      while (this.e > 1) { this.e--; this.body.at(bones[Math.random() * bones.length | 0], b); b.x += rand(-.14, .14); b.y += rand(-.12, .1); b.z += rand(-.14, .14); const v = this.rag ? this.rag.b[1].velocity : this.v; fx.flame(b, c.set(v.x * .35, rand(.2, 1) + v.y * .3, v.z * .35), rand(.42, .95) * S0, .5, 1.05, has('white') ? 1 : 0); if (Math.random() < .10) fx.smoke(b.setY(b.y + .7), c.set(0, 1.5, 0), .7, 2.2, .34, .5, .5); if (Math.random() < .16) fx.embers(b, .2, 1, 3); }
      light(this.body.at('Spine1', b).setY(b.y + .9), 5 * k, 9); if (!dead && has('spread')) for (const e of game.enemies) if (e !== this && e.foe && !e.dead && e.burn <= 0 && e.p.distanceToSquared(this.p) < 6.5) { e.heat += dt * .9; if (e.heat >= 1) e.ignite(4); } if (Math.random() < dt * 4) heatProps(this.p, 1.2, .15); }
    else { this.heat = max(0, this.heat - dt * .08); if (this.char > .04 && Math.random() < dt * 3 && this.t < 30) fx.smoke(this.body.at('Spine2', b), c.set(0, .8, 0), .35, 1.4, .2, 0, .8); }
    this.glowH = damp(this.glowH || 0, this.burn > 0 ? 1 : this.char > .05 ? .25 : 0, 2, dt);
  }
  uni() { const B = this.body; B.burn = clamp(this.char * .85 + (this.burn > 0 ? .12 : 0)); B.heat = this.gone > 0 ? 1 : this.glowH || 0; B.soot = clamp(this.char * 1.6); B.gone = this.gone; }
  animate(dt, sp) {
    const B = this.body, P = B.p, R = B.root; R.position.copy(this.p); R.rotation.y = this.yaw; this.age = (this.age || 0) + dt;
    // people far away move their limbs less often
    const D = B.dist; this.far = D > 55; if (dt > 0 && D > 38 && (this.skip = (this.skip || 0) + 1) % (D > 90 ? 4 : 2)) { this.lag = (this.lag || 0) + dt; B.nudge?.(this.p); return; } dt += this.lag || 0; this.lag = 0;
    const G = this.gait, X = this.legs, hip = B.m.hip.y * R.scale.x, W = clips[G[0]], U = clips[G[1]], vw = W.s * hip / W.d, vr = U.s * hip / U.d, heavy = this.act && HEAVY.has(this.act), run = this.run = near(this.run, clamp((sp - vw * 1.35) / max(vr * .92 - vw * 1.35, .4)), dt * 4), mv = heavy ? 0 : near(this.mv, clamp(sp / (vw * .62)), dt * (this.foe ? 6 : 4.4)), k = clips[this.clip], gest = GEST.has(this.clip), own = (!k || gest) && !heavy && !(this.stance && !this.stanceU), back = sin(this.yaw) * this.v.x + cos(this.yaw) * this.v.z < -.3 ? -1 : 1;
    if (k) { this.cp += dt / k.d * this.cs; if (k.k === 'once' && this.cp > 1) this.cp = 1; }
    // stands: feet on their places, the first step starts with the leg that carries nothing, the last one ends beside the other foot
    if (mv < 1) { if (own) { if (!X.on) { if (this.mv > 0) X.plant(P, R, onto); else X.settle(R, onto); } X.pose(P, dt, R, { ground: onto, look: this.look || gest ? AHEAD : null }); if (gest) blend(P, sampleClip(this.clip, this.cp, T1), 1, true); } else { X.on = false; if (k) sampleClip(this.clip, this.cp, P); else if (!this.stance) sampleClip('stand', this.cp, P); if (this.top) { this.tp = (this.tp || 0) + dt / clips[this.top].d; this.tw = damp(this.tw || 0, this.topOff ? 0 : 1, 3, dt); if (this.tw > .01) blend(P, sampleClip(this.top, this.tp, T1), this.tw, true); } } if (this.stance) blend(P, sampleAct(this.stance, this.age % this.stance.d, T1), 1, this.stanceU); if (this.fade > 0) { this.fade = max(0, this.fade - dt * 2.6); const f = this.fade; blend(P, this.prev, f * f * (3 - 2 * f)); } } else { X.on = false; this.fade = 0; }
    // walks and runs: with the speed both the length and the number of the steps grow
    if (mv > 0) { if (!this.mv && own) this.ph = X.k > 0 ? .20 : .70; const kw = clamp(Math.pow(sp / vw, .45), .6, 1.12), kr = sp > vr ? 1 / (.55 + .45 * vr / sp) : 1; this.ph += dt * back * lerp(sp / (W.s * hip * kw), sp / (U.s * hip * kr), run); sampleClip(G[0], this.ph, tmp); if (run > 0) blend(tmp, sampleClip(G[1], this.ph, T1), run); const kk = lerp(kw, kr, run); stride(tmp, kk, kk * lerp(this.armk, 1, run)); if (this.stance && this.carry !== 0) blend(tmp, sampleAct(this.stance, this.age % this.stance.d, T1), this.carry ?? .92, true); blend(P, tmp, mv); } this.mv = mv;
    if (this.act) { this.actT += dt * this.actS; if (this.act.k && typeof this.act.k !== 'string') sampleAct(this.act, this.actT, tmp, this.act === A.tumble || this.act === A.juggle || this.act === A.panic || this.act.loop); else copyPose(tmp, this.act); this.actW = min(1, this.actW + dt * 14); blend(P, tmp, this.actW, this.act === A.panic || this.actU); } else this.actW = 0;
    B.free = this.st === 'air' || this.st === 'held' || heavy;
    // feet: whichever carries weight stays where it is. People who sit or lie, fly or fall have no use for that
    P.f = 0; if (!B.free && !this.lies && D < 45 && !(k && LOW.has(this.clip) && mv < .5)) { const c = this.wt; if (mv > .5) weight(run > .5 ? U : W, this.ph, c); else if (own) { c[0] = X.f[0].u < 1 ? 0 : 1; c[1] = X.f[1].u < 1 ? 0 : 1; } else c[0] = c[1] = this.act || (k && k.k === 'gait') ? 0 : 1; this.feet.solve(P, dt, R, c, D < 30 ? onto : null); B.toe[0] = this.feet.toe[0]; B.toe[1] = this.feet.toe[1]; } else { this.feet.reset(); B.toe[0] = B.toe[1] = 0; }
    // eyes, neck and head follow what matters to them
    const L = this.look; let ly = 0, lp = 0; if (L && !this.act) { c.copy(L).sub(this.p); const an = angDiff(this.yaw, atan2(c.x, c.z)); if (abs(an) < 2.1) { ly = clamp(an, -1.05, 1.05); lp = clamp(atan2(c.y - this.h * .92, hypot(c.x, c.z)), -.6, .6); } } const lk = B.lk; lk[0] = damp(lk[0], ly, 5, dt); lk[1] = damp(lk[1], lp, 5, dt); B.gaze[0] = clamp(ly - lk[0], -.4, .4); B.gaze[1] = clamp(lp - lk[1], -.3, .3);
    // loose wrists and fingers; a hand that holds something is firm
    const T = this.tool, two = T && !T.off, both = two && (T.how === 'two' || T.g === 2), free = !this.act && !this.stance; if (!heavy) girdle(P, X.on ? X.br : 0);
    if (dt > 0) { const kk = i => two && (both || T.right === (i > 0)) || !free ? 0 : lerp(gest ? .75 : k ? .4 : X.hold[i] === 'hang' ? 1 : 0, 1, mv); this.rx.step(P, dt, kk(0), kk(1), lerp(gest ? .15 : k ? 0 : 1, 1, mv), run); }
    for (let i = 0; i < 2; i++) B.fist[i] = damp(B.fist[i], two && (both || T.right === (i > 0)) ? .92 : this.fists ? 1 : this.act ? .3 : lerp(gest ? .17 + .1 * sin(this.age * 1.3 + i * 2) : k ? .3 : X.fist[i], lerp(.27, .55, run), mv), 10, dt);
    if (two && T.how === 'gun') { const aim = this.aimAt; if (aim) { B.apply(P); B.hand(true, m1); d.copy(aim).sub(a.setFromMatrixPosition(m1)).normalize(); T.point(d); } else if (T.g !== 2 || !this.stance) T.q.copy(R.quaternion).multiply(q1.setFromAxisAngle(b.set(1, 0, 0), .9)); if (aim || T.g !== 2 || !this.stance) { q2.setFromRotationMatrix(HM['gun-1']).invert(); P.q[13].copy(q3.copy(R.quaternion).invert()).multiply(T.q).multiply(q2); } }
    B.apply(P); if (two) T.tick(B, this.aimAt || (T.how === 'gun' && T.g !== 2 ? a.copy(T.pos).addScaledVector(b.set(0, 0, 1).applyQuaternion(T.q), 3) : null), T.name.startsWith('s_') ? this.sc : 1);
  }
  blocked(P) { a.copy(this.mid).setY(this.p.y + this.h * .8); b.copy(P.mid).sub(a); const l = b.length(); const h = raycast(a, b.normalize(), l - .6); return !!h && h.b?.own !== P; }
  muzzle(o) { return this.tool ? this.tool.muzzle(o) : o.copy(this.mid); }
  shoot(P) {
    const n = this.tool?.name === 'g_shotgun' ? 6 : 1; this.muzzle(a); const wide = n > 1 ? .9 : .5; fx.glow(a, n > 1 ? 2.2 : 1.5, 7, 3.4, 1.0, .05); fx.sparks(a, 5, 5, b.copy(P.mid).sub(a).normalize(), .02, .6); fx.smoke(a, b.multiplyScalar(1.2), .35, 1.1, .3, 0, .9); light(a, 16, 9, .06, new THREE.Color(1, .62, .26));
    for (let i = 0; i < n; i++) { b.copy(P.mid).addScaledVector(P.v, .06).add(c.set(rand(-wide, wide), rand(-wide, wide) * .7, rand(-wide, wide))).sub(a).normalize(); const w = raycast(a, b, 60); c.copy(P.mid).sub(a); const along = c.dot(b), off = c.addScaledVector(b, -along).length(), hit = along > 0 && along < (w ? w.t : 60) && off < .5; const l = hit ? along : w ? w.t : 60, e = a.clone().addScaledVector(b, l); if (!i) sfx.gun(a, e, hit, !!w); game.beams.push({ a: a.clone(), b: e, t: 0, life: .05 }); if (w && !hit) fx.sparks(e, 4, 4, w.n, .02, .4); if (hit) P.hurt(this.k.dmg / (n > 1 ? 2.4 : 1), this.p, 1.5, true); } game.noise?.(this.p, 'shot', 1, this);
  }
  dispose() { if (this.disposed) return; this.disposed = true; crowd.delete(this); this.body.dispose(); this.tool?.dispose(); this.rag?.dispose(); this.rag = null; this.onGone?.(); }
}

// ---------- the criminals ----------
export const KINDS = {
  grunt: { models: ['thug', 'thief'], hp: 70, sp: 5.6, scale: 1, dmg: 11, reach: 2.1, xp: 14, name: 'Thug', arms: ['s_bat', 's_crowbar', 's_bat', 's_wrench'] },
  gunner: { models: ['thief', 'thug'], hp: 55, sp: 4.6, scale: .99, dmg: 7, reach: 24, xp: 16, gun: 1, name: 'Gunman', arms: ['g_pistol', 'g_revolver', 'g_shotgun'] },
  brute: { models: ['brute'], hp: 210, sp: 3.9, scale: 1.09, dmg: 22, reach: 2.8, xp: 45, armor: 1, name: 'Bruiser', arms: ['s_sledge', 's_axe'] },
  boss: { models: ['boss'], hp: 720, sp: 4.6, scale: 1.06, dmg: 24, reach: 2.9, xp: 200, armor: 1, gun: 1, name: 'Ace Calloway', arms: ['g_shotgun'] },
};
const pick = l => l[Math.random() * l.length | 0];
/** money and small things in somebody's pockets: [dollars, {item: number}] */
export const pocket = (lo, hi, items = {}) => { const o = { money: Math.round(rand(lo, hi) * 4) / 4, items: {} }; for (const [n, p] of Object.entries(items)) if (Math.random() < p) o.items[n] = 1; return o; };
export class Enemy extends Person {
  constructor(kind, x, z, y, o = {}) {
    const k = KINDS[kind], arm = o.tool ?? pick(k.arms); super({ x, z, y, kind, k, model: o.model || pick(k.models), foe: true, tool: arm, brain: fight, puff: o.puff ?? 1, pockets: pocket(k.xp * .5, k.xp * 1.6, { matches: .35, smokes: .3, bar: .2, jerky: .15, bandage: .12 }), ...o });
    this.keep = 14; this.arms();
  }
  arms() { const t = this.tool?.name; this.long = t === 'g_shotgun'; this.stance = this.k.gun || t?.startsWith('g_') ? (this.long ? PO.low : PO.ready) : A.guard; this.fists = true; }
}
/** how criminals fight: close in, circle, take turns, shoot from cover of distance, leap after somebody who flies */
export function fight(e, dt, w) {
  const P = game.player, k = e.k, dx = P.p.x - e.p.x, dz = P.p.z - e.p.z, dist = hypot(dx, dz) || .01, dy = P.p.y - e.p.y, to = atan2(dx, dz), armed = k.gun && e.tool && !e.tool.off; e.look = P.mid; const boss = e.kind === 'boss';
  if (e.st === 'live') {
    e.aimAt = null; e.turn(to, 7, dt); const want = armed && !boss ? 13 : e.cool > 0 ? k.reach + 1.9 : k.reach * .8; const panic = e.burn > 0 && !k.armor;
    if (panic) { w.sp = 5.5; const an = e.id * 2.1 + time.t * 1.9 * e.strafe; w.x = sin(an); w.z = cos(an); if (e.act !== A.panic) { e.act = A.panic; e.actT = 0; e.actS = 1; } e.yaw = atan2(w.x, w.z); return; } if (e.act === A.panic) e.act = null; if (!e.stance && e.arms) e.arms();
    if (dist > want + .5) { w.sp = k.sp * (dist > 14 ? 1.35 : 1); w.x = dx / dist; w.z = dz / dist; } else if (dist < want - 1.6) { w.sp = k.sp * .6; w.x = -dx / dist; w.z = -dz / dist; } else { w.sp = k.sp * .38; w.x = dz / dist * e.strafe; w.z = -dx / dist * e.strafe; if (Math.random() < dt * .4) e.strafe *= -1; }
    for (const q of game.enemies) if (q !== e && !q.dead) { const x = e.p.x - q.p.x, z = e.p.z - q.p.z, l = x * x + z * z; if (l < (q.car ? 12 : 4.4) && l > 1e-3) { w.x += x / l * 1.1; w.z += z / l * 1.1; } }
    a.set(w.x, 0, w.z).normalize(); if (w.sp && raycast(b.copy(e.p).setY(e.p.y + .9), a, 1.4)) { const s = e.strafe, x = w.x; w.x = w.x * .2 + w.z * s; w.z = w.z * .2 - x * s; if (Math.random() < dt * .5) e.strafe *= -1; if (e.ground && dy > 1 && Math.random() < dt * 1.2 && !P.air) { e.v.y = min(9, 5 + dy * .9); e.ground = false; } }
    if (e.ground && dy > 2.5 && dy < 5 && !P.air && P.ground && dist < 9 && Math.random() < dt * .4) { const T = .9 + dy * .035; e.v.y = min(11.5, (dy + 1 + 11 * T * T) / T); e.v.x = dx / T * .9; e.v.z = dz / T * .9; e.ground = false; e.p.y += .1; e.set('leap', S.rise); return; }
    if (e.cool <= 0 && !P.dead && e.spawn <= 0) { const foes = game.enemies.filter(q => q.foe && !q.dead), melee = foes.filter(q => q.st === 'wind').length, guns = foes.filter(q => q.st === 'aim' || q.st === 'shoot').length, gun = armed && (!boss || dist > 5);
      if (gun) { if (dist < 34 && guns < 2 && !e.blocked(P)) { e.set('aim', null); sfx.aim(e); } else e.cool = .4; }
      else if (dist < k.reach + .7 && abs(dy) < 1.7 && melee < 2 + (game.wave > 5 ? 1 : 0)) { e.big = k.armor && Math.random() < .6; e.set('wind', e.big ? A.bslam : A.swingB, k.armor ? .92 : 1); e.struck = false; sfx.windup(e, (e.big ? .97 : .73) / e.actS, e.big); } }
  } else if (e.st === 'wind') { const hitT = (e.big ? .97 : .73) / e.actS; if (e.t < hitT - .12) e.turn(to, 9, dt); if (e.t > hitT - .22 && e.t < hitT && dist > k.reach * .6) { w.sp = 6.5; w.x = sin(e.yaw); w.z = cos(e.yaw); } e.danger = !e.struck && hitT - e.t < .5 ? hitT - e.t : 0;
    if (e.t >= hitT && !e.struck) { e.struck = true; e.danger = 0; if (e.big) { a.set(sin(e.yaw), 0, cos(e.yaw)).multiplyScalar(1.7 * e.sc).add(e.p); shake(.35); sfx.slam(a, .9); fx.ring(a.setY(a.y + .1), UP, 7, .4, .12, 1.1); for (let i = 0; i < 12; i++) fx.smoke(a, b.set(rand(-5, 5), rand(.5, 2), rand(-5, 5)), .9, 1.3, .4, 0, 1.6); for (const p of props) if (p.m.position.distanceTo(a) < 4) hurtProp(p, 12, b.copy(p.m.position).sub(a).setY(3).normalize().multiplyScalar(5)); if (dist < 4.6 && abs(dy) < 1.2) P.hurt(k.dmg, a, 9); }
      else if (dist < k.reach + .45 && abs(dy) < 1.6 && abs(angDiff(e.yaw, to)) < 1.05) P.hurt(k.dmg, e.p, 5); }
    if (e.t > e.act.d / e.actS) { e.cool = rand(1.1, 2.6) * (boss ? .5 : 1); e.set('live', null); }
  } else if (e.st === 'aim') { e.stance = e.long ? PO.gun : PO.pistol; e.aimAt = (e.at_ ||= new V3()).copy(P.mid); e.turn(to, 10, dt); const T = 1.0; e.danger = T - e.t < .5 ? T - e.t : 0; e.laser = 0; if (e.t > T) { e.set('shoot'); e.n = e.long ? 1 : boss ? 6 : 3; e.nx = 0; } if (e.blocked(P)) { e.cool = .6; e.set('live', null); e.arms?.(); e.danger = 0; } }
  else if (e.st === 'shoot') { e.aimAt = (e.at_ ||= new V3()).copy(P.mid); e.turn(to, 5, dt); if (e.t > e.nx && e.n-- > 0) { e.nx = e.t + .24; e.shoot(P); e.kickT = 1; } if (e.n <= 0 && e.t > e.nx + .3) { e.cool = rand(1.6, 3.2); e.set('live', null); e.arms?.(); } }
}
