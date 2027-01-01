// The picture behind the title: a wheat field above Sorchville at sunset, a line of fire along it, and him in front of it with a flame in his palm.
import { V3, camera, rand, clamp, time } from './core.js';
import { PLACES, heightAt } from './county.js'; import { flame, plume, endPlume } from './blaze.js'; import { add, T, light, fx } from './fx.js';
import { mkPose, copyPose } from './anim.js'; import { joint } from './limbs.js'; import { arm } from './satchel.js';
const { sin, cos, tan, atan, atan2, random } = Math, C = mkPose(), a = new V3(), b = new V3(), c = new V3(); let smoke = null, n = 0, fl = 0, em = 0;
export const stage = new V3();
/** he stands right of the middle, the words have the left */
export function titleCam(t) {
  const [x, z] = PLACES.title, y = heightAt(x, z), an = .35 + sin(t * .05) * .075, d = 3.15 + sin(t * .033) * .28; stage.set(x, y, z); camera.position.set(x + sin(an) * d, y + 1.5 + sin(t * .07) * .05, z - cos(an) * d); camera.up.set(0, 1, 0);
  const fov = 44, off = atan(clamp((camera.aspect - .9) / .8) * .37 * tan(fov * Math.PI / 360) * camera.aspect), yaw = atan2(x - camera.position.x, z - camera.position.z) + off; camera.lookAt(a.set(camera.position.x + sin(yaw) * 10, camera.position.y + .38, camera.position.z + cos(yaw) * 10)); if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
}
const along = (u, o) => { o.set(stage.x + u * 30 + 3, 0, stage.z + 10 + sin(u * 5) * 2.2 + random() * 1.8); o.y = heightAt(o.x, o.z); return o; };
const lick = at => { const p = along(random() * 2 - 1, a), h = rand(.8, 2.8); flame(p.x, p.y + .5, p.z, h, h * .62, rand(2.5, 5.5), { k: .9, order: random() < .6 ? 0 : 1, at }); };
/** P is the hero, geo the measures of his bones */
function palm(P, r) { const k = .5 + .5 * sin(time.real * .9); joint(r.geo, copyPose(C, P), 4, c); arm(r.geo, C, 1, c, [-.13, -.30 + k * .012, .35], [.34, .20, .92], [-.94, .30, .15], [-.55, -.82, -.1]); for (let i = 10; i < 14; i++) P.q[i].copy(C.q[i]); r.fist[1] = .13; }
export function tickTitle(dt, P) {
  P.p.copy(stage); P.v.set(0, 0, 0); P.yaw = PLACES.title[2]; P.ground = true; P.act = null; P.st = 'move'; P.also = palm; P.finish(dt); P.also = null;
  if (!smoke) { smoke = [-17, 6, 30].map((u, i) => plume(a.set(stage.x + u, heightAt(stage.x + u, stage.z + 11) + .6, stage.z + 11), { r: 2.2, H: 44 + i * 9, dens: .34, dark: .22, glow: .6, life: 15, old: 14 })); for (let i = 0; i < 64; i++) lick(-rand(0, 3)); }
  for (n += dt * 16; n > 1; n--) lick(0); for (const u of [-.55, -.15, .25, .62]) { along(u, a); a.y += 2.2; light(a, 52 + 14 * sin(time.real * 13 + u * 9) * sin(time.real * 7.3), 24); }
  if ((em += dt * 9) > 1) { em = 0; along(rand(-.7, .7), a); a.y += 1; fx.embers(a, 2, 1.4); }
  P.hand(1, a); a.y += .045; for (fl += dt * 26; fl > 1; fl--) { const s = random() * 40, k = rand(.8, 1.3), q = add(T.FLAME, a, b.set(0, .10, 0), { life: .36, s0: .085 * k, s1: .16 * k, drag: 1, buoy: .55, f0: s, f1: s + 15, rot: 0, spin: 0, fin: .2, turb: .18 }); if (q) { q.c[0] = 1.05; q.c[2] = .6; } } light(a.setY(a.y + .09), 5 + 1.6 * sin(time.real * 31) * sin(time.real * 17), 3.2, .07);
}
export function endTitle() { smoke?.forEach(endPlume); smoke = null; }
