// Fire traversal: jet flight, phoenix wings, cinder step, flame slide and fire geyser
import { hypot } from './num.js';
import * as THREE from 'three';
import { scene, camera, V3, clamp, damp, rand, angDiff, noiseTex, time } from './core.js';
import { fx, light, scorch, groundFire } from './fx.js'; import { raycast, groundAt, heightAt, moveCapsule } from './land.js';
import { inp, rumble } from './input.js'; import { has } from './skills.js'; import { sfx } from './audio.js'; import { game, shake, say } from './state.js'; import { A } from './anim.js';
const a = new V3(), b = new V3(), c = new V3(), d = new V3(), UP = new V3(0, 1, 0);
// ---------- wings of fire ----------
export class Wings {
  constructor() {
    const P = [], UV = [], I = [], N = 28, M = 10; for (const s of [-1, 1]) { const o = P.length / 3; for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) { P.push(s, 0, 0); UV.push(i / N, j / M); } for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const q = o + i * (M + 1) + j; I.push(q, q + 1, q + M + 1, q + 1, q + M + 2, q + M + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I); this.u = { t: { value: 0 }, open: { value: 0 }, flap: { value: 0 }, tN: noiseTex };
    const m = this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: this.u,
      vertexShader: `uniform float t,open,flap;varying vec2 u;void main(){u=uv;float s=uv.x,k=position.x,o=open;float fl=flap+.06*sin(t*3.1);
 vec3 e=vec3(k*(.10+2.55*pow(s,.92)*(.25+.75*o)),.10+.62*sin(min(1.,s*2.1)*1.57)*(1.6-.6*o)-s*s*.35,-.16-.30*s+fl*s*s*1.5);float ch=mix(.75,1.75,smoothstep(0.,.55,s))*(1.-.35*smoothstep(.8,1.,s));
 vec3 f=normalize(vec3(k*(.05+.75*s*s),-1.,-.12-.25*s));vec3 p=e+f*uv.y*ch;p.z+=sin(uv.y*5.-t*7.+s*6.)*.05*uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
      fragmentShader: `uniform float t,open;uniform sampler2D tN;varying vec2 u;void main(){float s=u.x,v=u.y;float q=s*12.+v*.9;float fe=1.-abs(fract(q)-.5)*2.;float id=floor(q);
 vec3 n=texture2D(tN,vec2(s*.9+id*.13,v*.42-t*.55)).rgb,m=texture2D(tN,vec2(s*2.3,v*1.1-t*.9)).rgb;float len=.62+.38*sqrt(fe)+(fract(sin(id*7.1)*43.)-.5)*.16;
 float body=smoothstep(len,len-.42,v+(n.g-.5)*.95+(m.b-.5)*.25);float rib=smoothstep(.0,.55,fe);float a=body*mix(.45,1.,rib)*smoothstep(0.,.05,s)*smoothstep(1.,.93,s+(n.r-.5)*.1)*open;
 float h=clamp(1.15-v*1.05+(m.g-.5)*.9,0.,1.3);vec3 col=vec3(1.,.24,.030)*pow(h,1.2)*.95+vec3(1.,.55,.16)*pow(h,3.5)*.55;gl_FragColor=vec4(col*a*a,1.);}` })); m.frustumCulled = false; m.visible = false; m.renderOrder = 5; scene.add(m); this.o = 0; this.f = 0; }
  update(dt, on, pos, q, beat) { this.o = damp(this.o, on ? 1 : 0, on ? 9 : 12, dt); this.f = damp(this.f, beat, 14, dt); const v = this.m.visible = this.o > .03; if (!v) return; this.m.position.copy(pos); this.m.quaternion.copy(q); this.u.open.value = this.o; this.u.flap.value = this.f; this.u.t.value = time.t; }
  /** a point on a wing in world space */
  at(side, s, v, o) { return o.set(side * (.1 + 2.5 * s), .1 + .6 * Math.sin(Math.min(1, s * 2.1) * 1.57) - s * s * .35 - v * 1.4, -.2 - .3 * s).applyQuaternion(this.m.quaternion).add(this.m.position); }
}
const refill = P => { P.dashes = has('dash2') ? 2 : 1; P.jumps = 1; };
export const movement = {
  // ---------- jet flight ----------
  toggleFly() {
    if (this.want) { this.want = this.fly = false; return; } if (this.heat < 3 && !game.god) { sfx.empty(this); return; } if (this.st === 'wings') this.st = 'move'; this.want = true; this.fly = true; this.act = null; sfx.ignite(this.p); this.blastFeet(1.3);
    if (this.ground) { this.ground = false; this.air = true; this.coy = 0; this.p.y += .12; this.v.y = 8.5; } else this.v.y = Math.max(this.v.y, 1.5); refill(this);
  },
  flight(dt, w, m) {
    const v = this.v, h = inp.h, boost = h.sprint && m > .3 && has('after'), s = boost ? 34 : 17; if (!game.god) this.heat = Math.max(0, this.heat - dt * (boost ? 17 : m > .1 || h.jump ? 11 : 5) * (has('thrift') ? .5 : 1)); if (this.heat <= 0 && !game.god) { this.want = this.fly = false; return; }
    camera.getWorldDirection(d); const climb = h.jump ? 9 : m > .3 ? clamp(d.y * 1.5 + .12, -1, 1) * inp.ly * s * .62 : Math.sin(time.t * 2.2) * .35; v.x = damp(v.x, w.x * s, 2.8, dt); v.z = damp(v.z, w.z * s, 2.8, dt); v.y = damp(v.y, climb, 4, dt);
  },
  // ---------- phoenix wings: trade height for speed and speed for height ----------
  toggleWings() {
    if (this.st === 'wings') { this.st = 'move'; this.act = null; sfx.wingsShut(this); return; } const hs = hypot(this.v.x, this.v.z); this.want = this.fly = false; this.act = null; this.mv = null; this.st = 'wings'; this.t = 0; this.wh = hs > 4 ? Math.atan2(this.v.x, this.v.z) : this.camYaw; this.wpitch = 0; this.beat = 1; this.winged = new Map(); sfx.wingsOpen(this); refill(this);
    if (this.ground) { this.ground = false; this.air = true; this.coy = 0; this.p.y += .15; this.wlift = 13; this.ws = Math.max(12, hs); this.blastFeet(1.6); fx.ring(b.copy(this.p).setY(this.p.y + .1).clone(), UP, 5, .4, .5, 1.6); } else { this.ws = clamp(hypot(hs, this.v.y * .7), 12, 40); this.wlift = Math.max(3, this.v.y * .5); }
  },
  s_wings(dt) {
    const h = inp.h; this.camYaw -= inp.lx * 1.7 * dt; camera.getWorldDirection(d); const look = clamp(Math.asin(clamp(d.y, -1, 1)) + .07 - inp.ly * .30, -1.15, .85); const stall = this.ws < 9.5 && look > 0; this.wpitch = damp(this.wpitch, stall ? -.3 : look, 3.2, dt);
    const da = angDiff(this.wh, this.camYaw), mt = 2.5 * dt; this.wh += clamp(da * (1 - Math.exp(-5 * dt)), -mt, mt); const s = Math.sin(this.wpitch); this.ws = clamp(this.ws + (-30 * s - .012 * this.ws * this.ws + 1.6) * dt, 8.5, 42); this.beat = Math.max(0, (this.beat || 0) - dt * 2.6); this.wlift = damp(this.wlift || 0, 0, 1.8, dt);
    if (inp.p.jump) { if (this.spend(12)) { this.beat = 1; this.wlift = 9; this.ws = Math.min(42, this.ws + 6); sfx.beat(this); rumble(.3, .5, 110); for (const k of [-1, 1]) for (let i = 0; i < 7; i++) fx.puff(this.wings.at(k, rand(.3, 1), rand(1), b), a.set(rand(-1, 1), rand(-7, -3), rand(-1, 1)), rand(.6, 1.1), .5, 1.2); } }
    const cp = Math.cos(this.wpitch) * this.ws; this.v.set(Math.sin(this.wh) * cp, s * this.ws + this.wlift - 1, Math.cos(this.wh) * cp); if (this.p.y - heightAt(this.p.x, this.p.z) > 150) this.v.y = Math.min(this.v.y, 0); this.yaw = this.wh; moveCapsule(this, dt);
    this.we = (this.we || 0) + dt * (40 + this.ws * 1.6); while (this.we > 1) { this.we--; const k = Math.random() < .5 ? -1 : 1, t = rand(.35, 1); this.wings.at(k, t, rand(.3, 1), b); fx.puff(b, a.copy(this.v).multiplyScalar(.35).add(c.set(rand(-1, 1), rand(-1, .6), rand(-1, 1))), rand(.28, .6), rand(.25, .5), 1.2, .4); if (Math.random() < .22) fx.embers(b, .2, 1, 1); if (Math.random() < .06) fx.smoke(b, null, .7, 1.5, .2, .3, .5); } light(this.mid, 14, 12);
    if (has('phoenix')) for (const e of game.enemies) { if (e.dead || e.safe || (this.winged.get(e) || 0) > this.t) continue; if (e.mid.distanceToSquared(this.mid) < 6.5) { this.winged.set(e, this.t + 1); e.hit({ dmg: 22, dir: b.copy(this.v).setY(0).normalize().clone(), kb: 14, up: 9, heat: 1.1, heavy: 1 }); game.combo++; game.comboT = 3; fx.explosion(e.mid.clone(), 1); sfx.blow(e, { heavy: 1 }); sfx.boom(e.mid, .5); shake(.3, .7); } }
    if (this.ground) { this.st = 'move'; this.sprint = h.sprint; this.act = null; for (let i = 0; i < 8; i++) fx.puff(this.p, b.set(rand(-4, 4), rand(0, 2), rand(-4, 4)), .9, .5); if (this.ws > 24 && has('comet')) { this.y0 = this.p.y + 9; this.diveLand(); say('Comet Landing', ''); } else { sfx.land(this, 9); this.play(A.land, 1.5); } }
    else if (this.wall && this.t > .25) { const n = this.wall, into = -(Math.sin(this.wh) * n.x + Math.cos(this.wh) * n.z); if (into < .72 && !(h.sprint && has('wallrun'))) { b.set(Math.sin(this.wh) + n.x * (into + .12), 0, Math.cos(this.wh) + n.z * (into + .12)); this.wh = Math.atan2(b.x, b.z); this.ws *= Math.exp(-1.2 * dt); fx.sparks(this.mid, 1, 4); return; } this.st = 'move'; if (h.sprint && has('wallrun') && this.wallTop > this.p.y + 1.2) { this.st = 'wall'; this.t = 0; this.wn = this.wall.clone(); this.up = Math.abs(this.v.x * this.wn.x + this.v.z * this.wn.z) > this.ws * .7; } else this.v.set(this.wall.x * 5, 3, this.wall.z * 5); }
  },
  // ---------- cinder step: burn away here, re-form there ----------
  /** where Cinder Step would lead: onto the roof or ledge in view, through a window, or against a high wall */
  findMark() {
    if ((this.mk = (this.mk || 0) + 1) % 2) return; camera.getWorldDirection(d); const h = raycast(camera.position, d, 80), s = h?.b; if (!s || s.tree !== undefined || s.y1 - heightAt(h.p.x, h.p.z) < 1.5 || h.p.distanceTo(this.p) < 5) { this.zp = null; return; }
    if (this.mk % 20 < 2) this.roofed = !!raycast(this.mid, UP, 7); const z = this.zp ||= new V3(); if (h.n.y > .5) { z.copy(h.p); this.zTop = 1; return; } const x = h.p.x - h.n.x * .45, q = h.p.z - h.n.z * .45, top = groundAt(x, q, 1e9, .05);
    if (this.roofed || h.n.y < -.5) { z.copy(h.p).addScaledVector(h.n, .6); z.y = groundAt(z.x, z.z, Math.min(h.p.y, this.p.y + 3)); this.zTop = 1; } else if (top - h.p.y < 9 && top > h.p.y - .4) { z.set(x, top, q); this.zTop = 1; } else { z.copy(h.p).addScaledVector(h.n, .5); this.zTop = 0; }
  },
  step() {
    if (this.stepC > 0) return; const e = this.aimTarget(.09, 34); camera.getWorldDirection(d); const to = new V3(); let top = 0;
    if (e) { a.copy(e.p).sub(this.p).setY(0).normalize(); const back = !raycast(b.copy(e.mid), a, 2.2); to.copy(e.p).addScaledVector(a, back ? 1.6 : -1.6); top = e.p.y - groundAt(to.x, to.z, e.p.y + .3) < .4 ? 1 : 0; }
    else if (this.zp) { to.copy(this.zp); top = this.zTop; }
    else { const w = this.wish(b); if (w.lengthSq() < .1) w.set(Math.sin(this.camYaw), 0, Math.cos(this.camYaw)); w.normalize(); if (!this.ground) w.setY(clamp(d.y, -.5, .8)).normalize(); const h = raycast(a.copy(this.mid), w, 9.6, .35), l = h ? Math.max(0, h.t - .5) : 9; to.copy(this.p).addScaledVector(w, l); const g = groundAt(to.x, to.z, to.y + .3); if (to.y < g) to.y = g; if (this.ground && to.y - g < .5) { to.y = g; top = 1; } }
    if (!this.spend(8)) return; this.stepC = .32; this.st = 'step'; this.t = 0; this.zt = to; this.ztop = top; this.ze = e; this.v0 = hypot(this.v.x, this.v.z); this.act = null; this.mv = null; this.fly = false; this.charge = 0; sfx.stepOut(this); refill(this); rumble(.3, .6, 90); this.shed(26, 3);
  },
  shed(n, sp) { for (let i = 0; i < n; i++) { b.set(this.p.x + rand(-.3, .3), this.p.y + rand(.1, 1.75), this.p.z + rand(-.3, .3)); fx.puff(b, c.set(rand(-1, 1), rand(-.5, 1.4), rand(-1, 1)).multiplyScalar(sp), rand(.35, .8), .4, 1.2); if (i % 2) fx.embers(b, .2, 1, 2); } fx.smoke(this.mid, null, 1, 1.4, .35, .4, .8); light(this.mid, 26, 10, .22); },
  s_step(dt) {
    this.inv = .12; a.copy(this.zt).sub(this.p); const l = a.length(); if (l > .3) this.yaw = Math.atan2(a.x, a.z); if (this.t < .07) { this.v.multiplyScalar(.6); this.p.addScaledVector(this.v, dt); return; }
    const mv = Math.min(l, 90 * dt); a.divideScalar(l || 1); const k = Math.ceil(mv / .22); for (let i = 0; i < k; i++) { b.copy(this.p).addScaledVector(a, mv * i / k).add(c.set(rand(-.3, .3), rand(.4, 1.4), rand(-.3, .3))); fx.puff(b, d.copy(a).multiplyScalar(rand(1, 6)), rand(.35, .75), rand(.25, .5), 1.2); if (Math.random() < .5) fx.embers(b, .3, 1, 2); } light(this.mid, 26, 12); this.p.addScaledVector(a, mv);
    if (l - mv < .05 || this.t > 1.6) { this.p.copy(this.zt); this.st = 'move'; this.t = 0; this.arrive = .3; this.adir = a.clone().setY(0).normalize(); this.shed(20, 4); sfx.stepIn(this); if (this.ztop) { this.ground = true; this.v.set(a.x, 0, a.z).multiplyScalar(Math.min(this.v0, 10)); this.play(A.land, 1.7); } else { this.ground = false; this.v.set(a.x * 7, 3.5, a.z * 7); this.hang = .25; } const e = this.ze; if (e && !e.dead) { this.v.set(0, 0, 0); this.yaw = Math.atan2(e.p.x - this.p.x, e.p.z - this.p.z); this.sinceDodge = .05; }
      if (has('flash')) { const o = this.mid.clone(); fx.explosion(o, 1.7); fx.ring(o, UP, 6, .4, .7, 2); sfx.boom(o, .7); shake(.35, .8); game.blast(o, 3.6, 26, 9); if (this.ztop) scorch(this.p, UP, 4); } }
  },
  // ---------- flame slide ----------
  slide() { const w = this.wish(b); if (w.lengthSq() < .05) w.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); if (!this.spend(5)) return; this.sd = w.normalize().clone(); this.ss = clamp(hypot(this.v.x, this.v.z) * 1.15, has('slip') ? 20 : 16, 27); this.st = 'slide'; this.t = 0; this.act = null; this.mv = null; this.slid = new Set(); this.sf = 0; this.off = 0; sfx.slide(this); rumble(.2, .5, 100); },
  s_slide(dt) {
    const h = inp.h, w = this.wish(b); if (w.lengthSq() > .1) { const cur = Math.atan2(this.sd.x, this.sd.z), n = cur + clamp(angDiff(cur, Math.atan2(w.x, w.z)), -2.2 * dt, 2.2 * dt); this.sd.set(Math.sin(n), 0, Math.cos(n)); } this.ss -= dt * (has('slip') ? 4 : 8.5); this.yaw = Math.atan2(this.sd.x, this.sd.z); this.v.x = this.sd.x * this.ss; this.v.z = this.sd.z * this.ss; this.v.y -= 24 * dt; moveCapsule(this, dt); this.off = this.ground ? 0 : this.off + dt; shake(.04, .12);
    this.sf -= dt; if (this.sf < 0 && this.ground) { this.sf = .11; groundFire(b.copy(this.p).addScaledVector(this.sd, -.6), .5, 2.4); if (Math.random() < .4) scorch(b, UP, 1.6, 12, 1.4); } this.se = (this.se || 0) + dt * 85; while (this.se > 1) { this.se--; b.set(this.p.x + rand(-.35, .35), this.p.y + .12, this.p.z + rand(-.35, .35)).addScaledVector(this.sd, rand(-.4, .7)); fx.puff(b, c.copy(this.sd).multiplyScalar(this.ss * .25).add(d.set(rand(-2, 2), rand(.6, 3), rand(-2, 2))), rand(.4, .85), .42, 1.2); if (Math.random() < .3) fx.sparks(b, 1, 5, c.set(0, .6, 0)); } light(b.copy(this.p).setY(this.p.y + .4), 13, 9);
    for (const e of game.enemies) if (!e.dead && !e.safe && !this.slid.has(e) && Math.abs(e.p.y - this.p.y) < 1.5 && hypot(e.p.x - this.p.x, e.p.z - this.p.z) < 1.35 + e.r) { this.slid.add(e); e.hit({ dmg: 15, dir: this.sd.clone(), kb: 6, up: 8, heat: .65, heavy: 1 }); game.combo++; game.comboT = 3; this.ult = Math.min(100, this.ult + 1.6); sfx.blow(e, { heavy: 1 }); shake(.22, .6); fx.sparks(e.mid, 14, 7); }
    if (inp.p.jump) { this.st = 'move'; this.sprint = true; this.ground = true; if (has('slip')) { this.v.y = 14.5; this.v.x *= 1.15; this.v.z *= 1.15; this.ground = false; this.air = true; this.coy = 0; this.p.y += .08; this.blastFeet(1.6); say('Slipstream', ''); } else this.jump(); return; }
    if ((!h.slide && this.t > .28) || this.ss < 6 || this.off > .22 || this.wall) { this.st = 'move'; this.sprint = true; }
  },
  // ---------- fire geyser ----------
  geyser() {
    if (this.geyC > 0 || !this.spend(22)) return; this.geyC = .8; const gr = this.ground, o = this.p.clone(), g = groundAt(o.x, o.z, o.y); this.st = 'move'; this.want = this.fly = false; this.act = null; this.v.y = gr ? 24 : 20; this.v.x *= .6; this.v.z *= .6; this.ground = false; this.air = true; this.coy = 0; this.p.y += .08; refill(this); this.blastFeet(2); say('Fire Geyser', ''); sfx.geyser(o); shake(.45, 1); fx.ring(b.copy(o).setY(o.y + .15).clone(), UP, 7, .45, .6, 2.2); if (o.y - g < 1) { scorch(o.clone().setY(g), UP, 5); groundFire(o.clone().setY(g), 1, 3.5); }
    for (let i = 0; i < 34; i++) fx.puff(b.set(o.x + rand(-.6, .6), o.y + rand(0, 1.2), o.z + rand(-.6, .6)), c.set(rand(-1.6, 1.6), rand(7, 25), rand(-1.6, 1.6)), rand(.9, 1.9), rand(.5, .95), 1.2); for (let i = 1; i < 9; i++) game.later(i * .05, () => { for (let j = 0; j < 4; j++) fx.puff(b.set(o.x + rand(-.5, .5), o.y + rand(0, 1), o.z + rand(-.5, .5)), c.set(rand(-1.4, 1.4), rand(8, 20), rand(-1.4, 1.4)), rand(.8, 1.6), .7, 1.2); light(b.setY(o.y + 2), 24, 14); }); game.blast(o.clone().setY(o.y + .6), 3.8, 18, 3, null, 14, .8); if (has('twister')) this.twister(o.clone().setY(g));
  },
  twister(o) { let n = 0; const tick = () => { if (n++ > 80) return; let e = null, bd = 160; for (const q of game.enemies) if (!q.dead && q.foe) { const l = q.p.distanceToSquared(o); if (l < bd) { bd = l; e = q; } } if (e) { a.copy(e.p).sub(o).setY(0); const l = a.length(); if (l > .5) o.addScaledVector(a, Math.min(l, .17) / l); } const f = Math.min(1, n / 8, (82 - n) / 14); for (let i = 0; i < 6; i++) { const y = rand(5.5), an = n * .55 + y * 1.3 + i * 1.05, r = (.35 + y * .27) * f; b.set(o.x + Math.sin(an) * r, o.y + y, o.z + Math.cos(an) * r); fx.puff(b, c.set(Math.cos(an) * 6, 4, -Math.sin(an) * 6), rand(.5, 1.05) * (.6 + y * .1) * f, .4, 1.2); } if (n % 3 === 0) fx.embers(b, .5, 1, 2); light(b.set(o.x, o.y + 2, o.z), 20 * f, 13); if (n % 8 === 0) { game.blast(b.set(o.x, o.y + 1, o.z).clone(), 2.7, 7, 1.5, null, 9, .5); groundFire(o, .5, 1.4); sfx.twist(o); } game.later(.05, tick); }; tick(); },
};
