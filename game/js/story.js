// The first morning in the barn house: he rolls out of bed, warms his hand, gets up and stretches. Then the way out to the truck in the garage and into town. And what happens when he is beaten out there.
import { hypot } from './num.js';
import { V3, clamp, lerp, angDiff, camera, time, eye } from './core.js'; import * as THREE from 'three'; import { game, say } from './state.js'; import { clips, sampleClip, mkPose, copyPose, blend } from './anim.js'; import { girdle, joint } from './limbs.js'; import { arm } from './satchel.js';
import { world } from './place.js'; import { groundAt, heightAt } from './land.js'; import { add, T, light } from './fx.js'; import { inp, label } from './input.js'; import { setHour, day } from './day.js'; import { truck } from './truck.js'; import { mark, setMark, clearMark } from './map.js';
import { crimes, clearCrimes } from './crimes.js'; import { law, settle } from './folk.js'; import { loseSome } from './purse.js'; import { arrive, clearSpot } from './county.js'; import { sfx, play, stop } from './audio.js'; import { inTown } from './zones.js';
const { sin, cos, min, max, PI, atan2, abs } = Math, sm = t => { t = clamp(t); return t * t * (3 - 2 * t); }, Y = new V3(0, 1, 0), q = new THREE.Quaternion(), ax = new V3(), a = new V3(), b = new V3(), c = new V3(), A = mkPose(), B = mkPose(), C = mkPose();
const KEY = 'burn.story'; export const story = { step: 0, t: 0, fade: 0, bars: 0, title: 0, seen: false }; try { story.seen = localStorage.getItem(KEY) === '1'; } catch { /* no storage: the hints simply come again */ }

// ---------- getting up ----------
/** left and right change places */
const swap = P => { const Q = P.q; for (const [i, j] of [[6, 10], [7, 11], [8, 12], [9, 13], [14, 17], [15, 18], [16, 19]]) { const t = Q[i]; Q[i] = Q[j]; Q[j] = t; } for (const r of Q) r.set(r.x, -r.y, -r.z, r.w); P.o.x *= -1; return P; };
/** turns a whole pose about the vertical: bones are kept as directions seen from the root */
const spin = (P, w) => { q.setFromAxisAngle(Y, w); for (const r of P.q) r.premultiply(q); P.o.applyQuaternion(q); return P; }, nod = (P, yaw, k) => { ax.set(cos(yaw), 0, -sin(yaw)); P.q[4].premultiply(q.setFromAxisAngle(ax, k * .5)); P.q[5].premultiply(q.setFromAxisAngle(ax, k)); };
const ROLL = 2.9, EDGE = 5.7, RISE = 9.1, REACH = 11.0, END = 15.4, BED = .62; // seconds
/** in metres of the house: [from s, camera, looks at, drifts by, field of view] */
const SHOTS = [[0, [-3.12, 1.62, -4.72], [-4.24, 1.26, -5.02], [-.10, -.05, -.05], 30], [3.7, [-1.05, 1.95, -2.15], [-4.0, 1.25, -4.5], [-.35, -.06, -.25], 47], [6.9, [-2.30, 1.42, -3.35], [-3.62, 1.42, -4.38], [-.12, .02, -.10], 38], [9.3, [-1.15, .92, -5.35], [-3.05, 1.62, -4.25], [-.12, .05, .08], 52]];
/** what is heard: [second, sound, where from the bed (along it, out into the room, up) or 'clock', louder by dB, pitch] */
const CUES = [[.12, 'alarm', 'clock', 2, 1], [1.9, 'bedcreak', [-.3, .1, .6], 3, 1], [2.3, 'rustle', [0, 0, .7], 2, .8], [3.1, 'bedcreak', [0, .3, .6], 6, .92], [4.3, 'rustle', [0, .3, .7], 1, .74], [5.2, 'bedcreak', [0, .5, .6], 5, 1.06], [5.5, 'stepwood', [.2, .8, 0], 2, .9], [5.75, 'stepwood', [-.1, .8, 0], 1, .86], [9.35, 'bedcreak', [0, .5, .6], 7, .88], [9.9, 'stepwood', [0, .9, 0], 4, .84], [12.2, 'rustle', [0, 1, 1.2], 0, .7]];
class Waking {
  constructor(P) { const H = world.by.barnhouse[0]; this.M = H.M; this.t = 0; this.P = P; this.floor = this.at(0, .5, 0).y; this.bed = this.at(-4.2, 0, -4.35).clone(); this.out = this.at(-3.0, 0, -4.35).sub(this.bed).setY(0).normalize().clone(); this.yaw = atan2(this.out.x, this.out.z); this.head = this.at(-4.2, 0, -5.35).sub(this.bed).setY(0).normalize().clone(); P.st = 'scene'; P.v.set(0, 0, 0); P.ground = true; P.air = false; P.act = null; P.cloth.reset?.(); this.was = new V3(); this.wq = new THREE.Quaternion(); this.cut = -1; this.cues = CUES.slice(); this.clock = this.at(-2.86, 1.2, -5.86).clone(); }
  at(x, y, z, o = c) { return o.set(x, y, z).applyMatrix4(this.M); }
  update(P, dt) {
    const t = this.t += dt; while (this.cues.length && this.cues[0][0] < t) { const [, n, w, g, y] = this.cues.shift(); if (w === 'clock') this.ring = play(n, { p: this.clock, g, y }); else play(n, { p: a.copy(this.bed).addScaledVector(this.head, -w[0]).addScaledVector(this.out, w[1]).setY(this.floor + w[2]).clone(), g, y }); }
    const r = P.rig, hip = r.hp.y, lie = atan2(this.head.z, -this.head.x); // in the recording his head points to -x
    sampleClip('lie', t / clips.lie.d * .7, A); let H = BED + .125; A.o.set(0, 0, 0); spin(A, lie); let x = 0;
    if (t > ROLL - .4) { const ph = .20 + (t - ROLL) / clips.bed.d * 1.08, w = sm((t - ROLL + .4) / 1.1), turn = sm((ph - .33) / .14), y = 1 + sampleClip('bed', ph, B).o.y, w0 = lie + PI - .707; swap(B); B.o.set(0, 0, 0); spin(B, w0 + angDiff(w0, this.yaw + .757) * turn); // mirrored: he rolls towards the room, not to the wall
      blend(A, B, w); H = lerp(H, BED + .045 - .055 * sm((ph - .22) / .07) + min(y * hip, .22), w); x = lerp(0, .60, sm((ph - .30) / .17)); }
    if (t > EDGE - .5) { const w = sm((t - EDGE + .5) / 1.15); sampleClip('seat', t / clips.seat.d * .5, B); B.o.set(0, 0, 0); spin(B, this.yaw); blend(A, B, w); H = lerp(H, .655, w); x = lerp(x, .62, w); }
    if (t > RISE) { const ph = (t - RISE) / clips.rise.d * 1.03, w = sm((t - RISE) / .3); sampleClip('rise', ph, B); const fy = hip * (1 + B.o.y) + .05 * (1 - clamp(ph)), fz = B.o.z * hip; B.o.set(0, 0, 0); spin(B, this.yaw); blend(A, B, w); H = lerp(H, fy, w); x = lerp(x, .62 + fz, w); }
    if (t > REACH) { const ph = (t - REACH) / clips.stretch.d * 1.35, w = sm((t - REACH) / .55); sampleClip('stretch', ph, B); const fy = hip * (1 + B.o.y); B.o.set(0, 0, 0); spin(B, this.yaw); blend(A, B, w); H = lerp(H, fy, w); }
    const p = b.copy(this.bed).addScaledVector(this.out, x); P.p.set(p.x, this.floor, p.z); P.yaw = this.yaw; A.o.set(0, H / hip - 1, 0);
    // a small flame in the palm, to see whether it was all a dream
    const f = sm((t - 6.5) / .6) * (1 - sm((t - 8.75) / .5)); if (f > 0) { nod(A, this.yaw, .34 * f); copyPose(C, A); joint(r.geo, C, 4, c); arm(r.geo, C, 1, c, [-.10, -.27, .37], [.30, .22, .93], [-.94, .30, .15], [-.55, -.82, -.1]); for (let i = 10; i < 14; i++) A.q[i].slerp(C.q[i], f); }
    girdle(A, 0); copyPose(r.p, A); r.root.position.copy(P.p); r.root.quaternion.identity(); r.fist[0] = lerp(r.fist[0], t < ROLL ? .25 : .32, 1 - Math.exp(-6 * dt)); r.fist[1] = lerp(r.fist[1], f > .5 ? .12 : t > 8.7 && t < 9.3 ? .9 : .32, 1 - Math.exp(-9 * dt)); r.toe[0] = r.toe[1] = 0; r.life = time.t; r.apply(r.p); r.root.updateMatrixWorld(true);
    if (f > .6 && t < 8.7) { P.hand(1, a); a.y += .045; this.fl = (this.fl || 0) + dt * 26; while (this.fl > 1) { this.fl--; const s = Math.random() * 40, k = f * (.8 + Math.random() * .5), q = add(T.FLAME, a, c.set(0, .10, 0), { life: .36, s0: .085 * k, s1: .16 * k, drag: 1, buoy: .55, f0: s, f1: s + 15, rot: 0, spin: 0, fin: .2, turb: .18 }); if (q) { q.c[0] = 1.05; q.c[2] = .6; } } light(a.setY(a.y + .09), 9 + 3 * sin(t * 31) * sin(t * 17), 3.2, .07); } if (t > 6.9 && !this.lit) { this.lit = 1; sfx.match?.(P); }
    P.cloth.step(dt, P.p, a.set(0, 0, 0), time.t, 0, 0); P.hair.step(dt, time.t, 0, 0, 0); P.hair.detail(.8); const nap = t < 2.2 ? 1 : 0; P.face.step(dt, nap ? .97 : lerp(.55, .05, sm((t - 2.2) / 3)) + (t > 2.6 && t < 2.85 ? .5 : 0)); r.at('Head', a);
    story.bars = sm(t / .4) * (1 - sm((t - END + 1.3) / 1.1)); story.fade = max(1 - sm((t - .5) / 1.7), this.skip ? sm(this.skip / .28) : 0); story.title = sm((t - 1.3) / .8) * (1 - sm((t - 5.4) / .8));
    if (this.skip) { this.skip += dt; if (this.skip > .34) { if (this.ring) stop(this.ring, .1); return this.end(P, true); } } else if (t > .9 && (inp.p.jump || inp.p.light || inp.p.use || inp.p.pause || inp.p.ok || inp.p.heavy)) this.skip = .001; if (t > END || t > REACH + .7 && hypot(inp.lx, inp.ly) > .5) this.end(P);
  }
  camera(P, rdt) {
    const t = this.t; let s = SHOTS[0], i = 0; SHOTS.forEach((S, k) => { if (t >= S[0]) { s = S; i = k; } }); const n = SHOTS[i + 1]?.[0] ?? END, u = (t - s[0]) / (n - s[0]), cam = this.at(s[1][0] + s[3][0] * u, s[1][1] + s[3][1] * u, s[1][2] + s[3][2] * u, a), to = this.at(...s[2], b); if (i === 3) { to.copy(P.p); to.y += 1.28; } const v = (sin(t * .9) + sin(t * 1.7 + 1)) * .004; cam.y += v; camera.up.set(0, 1, 0); camera.position.copy(cam); camera.lookAt(to); let fov = s[4];
    const k = sm((t - END + 1.5) / 1.45); if (k > 0 && !this.skip) { this.was.copy(camera.position); this.wq.copy(camera.quaternion); P.scene = null; P.camera(.016, rdt); P.scene = this; camera.position.lerpVectors(this.was, c.copy(camera.position), k); q.copy(camera.quaternion); camera.quaternion.copy(this.wq).slerp(q, k); fov = lerp(s[4], 62, k); } if (i !== this.cut) { this.cut = i; eye.snap = 1; } camera.fov = fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); P.rig.root.visible = P.cloth.group.visible = true;
  }
  end(P, cut) { const t = P.was ||= mkPose(); if (cut) { this.skip = 0; this.t = END; P.p.copy(this.bed).addScaledVector(this.out, .62 + .46).setY(this.floor); sampleClip('stand', 0, t); } else { copyPose(t, P.rig.p); spin(t, -this.yaw); } P.scene = null; game.scene = false; P.wasK = cut ? 0 : 1; P.st = 'move'; P.t = 0; P.yaw = this.yaw; P.camYaw = this.yaw + .25; P.camP = .12; P.cam.copy(P.p); story.bars = 0; story.fade = cut ? 1 : 0; story.out = cut ? 1 : 0; story.title = 0; if (cut) P.camera(.016, .016); next(1); }
}
/** he lies in bed: the scene begins */
export function wake() { const P = game.player; setHour(7.55); day.run = true; crimes.on = false; P.scene = new Waking(P); game.scene = true; story.step = 0; story.fade = 1; P.update(.001); P.camera(.016, .016); arrive(); }

// ---------- what to do first ----------
const TOWN = [-36, 3.5], keys = (...l) => l.map(x => `[${label(x)}]`).join(' ');
const STEPS = [null,
  { head: 'Your truck', txt: () => `It is in the garage across the yard. ${keys('move')} to walk, ${keys('sprint')} to run`, start() { const t = truck.c; if (t) setMark(t.p.x + 5.2, t.p.z, 'Your truck', { n: 'truck', hint: 1, r: 3.5 }); }, ok: P => P.car || truck.c && hypot(P.p.x - truck.c.p.x, P.p.z - truck.c.p.z) < 5.6 },
  { head: 'Your truck', txt: () => `Stand by the door and press ${keys('use')} to get in`, start() { clearMark(); }, ok: P => !!P.car },
  { head: 'Into town', txt: () => inp.pad ? `Follow the road on the map. ${inp.family === 'ps' ? '[R2] drives, [L2] brakes' : '[RT] drives, [LT] brakes'}, ${keys('jump')} is the handbrake, ${keys('drain')} the lights` : `Follow the road on the map. ${keys('fwd')} drives, ${keys('rev')} brakes, ${keys('jump')} is the handbrake, ${keys('drain')} the lights`, start() { setMark(...TOWN, 'Sorchville', { n: 'pin', hint: 1, r: 42 }); }, ok: P => inTown(P.p.x, P.p.z) && abs(P.p.z) < 60, quiet: 16 },
  { head: 'The scanner', txt: () => 'The old police scanner on the dashboard tells you where somebody needs help. It is marked on the map. Nobody in trouble can be hurt by your fire', start() { clearMark(); crimes.on = true; crimes.next = min(crimes.next, 2.5); say('Sorchville', 'Founded 1871'); }, ok: () => crimes.won + crimes.lost > 0 && crimes.list.every(c => c.st === 'over'), quiet: 15 },
  { head: 'Around here', txt: () => `Shops sell food and matches. ${keys('bag')} opens your satchel, ${keys('map')} the map. Food heals, matches fill your fire`, start() {}, ok: () => story.t > 14 }];
function next(n) { const k = story.seen ? 99 : n; story.step = k; story.t = 0; if (STEPS[k]) { STEPS[k].start?.(); } else { crimes.on = true; if (!story.seen) { story.seen = true; try { localStorage.setItem(KEY, '1'); } catch { /* ignore */ } } story.step = 0; } }
let porch = 0, seenOut = false;
/** the words on the scrap of paper at the bottom: [headline, text] or null. Also turns his eyes to the garage when he steps outside */
export function tickStory(dt) {
  const P = game.player; if (story.out > 0) { story.out -= dt * 3; story.fade = max(0, story.out); } if (P.scene || P.dead) return null; const S = STEPS[story.step]; if (!S) return null; story.t += dt; if (story.t > 240 && !crimes.on) crimes.on = true; if (S.ok(P)) { next(story.step + 1); return null; }
  if (story.step === 1) { const H = world.by.barnhouse[0], lx = b.copy(P.p).applyMatrix4(inv.copy(H.M).invert()).z; if (!seenOut && lx > 6.9) { seenOut = true; porch = 1.5; say('The garage', 'The door stands open'); } if (porch > 0) { porch -= dt; const t = truck.c.p, w = atan2(t.x - P.p.x, t.z - P.p.z); if (abs(inp.mx) < .002) P.camYaw += angDiff(P.camYaw, w) * (1 - Math.exp(-4.2 * dt)); } } return S.quiet && story.t > S.quiet ? null : [S.head, S.txt()];
} const inv = new THREE.Matrix4();
export const resetStory = () => { story.step = 0; story.fade = story.bars = story.title = story.out = 0; seenOut = false; porch = 0; if (game.player) game.player.scene = null; game.scene = false; };

// ---------- beaten ----------
/** in the open world it costs him some hours and some money */
export function fallen() { story.down = .001; }
export function tickFallen(dt) {
  if (!(story.down > 0)) return; const P = game.player; story.down += dt; story.fade = sm((story.down - 2.2) / .9); if (story.down < 3.4) return; story.down = 0; const town = hypot(P.p.x, P.p.z) < 620; loseSome(.1); clearCrimes(); law.lvl = law.t = law.v = 0; P.reset(); let x = -176.5, z = 944.6, w = PI / 2; if (town) { const s = world.shops.find(s => s.kind === 'drug'), o = s?.out?.[s.out.length - 1]; if (o) { const f = clearSpot(o[0], o[1], 0, 3, .6, 10) || [o[0], o[1]]; x = f[0]; z = f[1]; w = PI; } }
  P.p.set(x, groundAt(x, z, heightAt(x, z) + 1.2), z); P.v.set(0, 0, 0); P.cam.copy(P.p); P.yaw = P.camYaw = w; P.camP = .1; P.ground = true; settle(); setHour(day.h + 2.5); P.camera(.016, .016); arrive(); story.out = 1; story.fade = 1; say(town ? "Pickett's Drugs" : 'Home', town ? 'Somebody carried you to the pharmacy' : 'Somebody brought you home');
}
/** black bars, the place and the hour, and the dark between two pictures */
export function drawStory(g, w, h, S, font) {
  if (story.bars > 0) { const H = h * .105 * story.bars; g.fillStyle = '#000'; g.fillRect(0, 0, w, H); g.fillRect(0, h - H, w, H); } if (story.fade > 0) { g.globalAlpha = clamp(story.fade); g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.globalAlpha = 1; }
  if (story.title > 0) { g.globalAlpha = story.title; g.textAlign = 'left'; const x = w * .07, y = h * .80; g.lineJoin = 'round'; for (const [t, s, o, col] of [['Tallow County', 54, 0, '#ffe3b4'], ['October 1994, early in the morning', 26, 34, '#e7c592']]) { g.font = `800 ${s * S}px ${font}`; g.lineWidth = 5 * S; g.strokeStyle = '#0a0503b0'; g.strokeText(t, x, y + o * S); g.fillStyle = col; g.fillText(t, x, y + o * S); } g.globalAlpha = 1; }
}
