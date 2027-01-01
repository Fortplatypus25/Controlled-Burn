// How a relaxed body hangs together. The recordings give the large movements; this adds what they lack and what makes people look alive:
// feet that stay planted while the weight goes from one leg to the other, breathing, small steps when somebody turns on the spot, collarbones that follow
// the arms, wrists that swing after the forearm like loose pendulums, palms that face the thighs, and fingers that curl a little more from the index to the little finger.
import { hypot } from './num.js';
import * as THREE from 'three';
import { V3, clamp, lerp } from './core.js';
const { sin, cos, sqrt, abs, max, min, atan2, exp, PI, acos } = Math, Q = THREE.Quaternion, N = 20, PAR = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 3, 10, 11, 12, 0, 14, 15, 0, 17, 18];
const ARM = [[6, 7, 8, 9, 1], [10, 11, 12, 13, -1]], LEG = [[14, 15, 16, 1], [17, 18, 19, -1]]; // left, right
const m = new THREE.Matrix4(), A = new V3(), B = new V3(), C = new V3(), D = new V3(), F = new V3(), H = new V3(), K = new V3(), T = new V3(), U = new V3(), W = new V3(), X = new V3(1, 0, 0), Y = new V3(0, 1, 0), Z = new V3(0, 0, 1), qa = new Q(), qb = new Q(), qc = new Q(), qi = new Q(), E = new THREE.Euler(0, 0, 0, 'YXZ');
const eul = (o, y, p, r) => o.setFromEuler(E.set(p, y, r)), smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
/** bone that points along d and bends round the hinge h */
const armQ = (o, d, h, s) => o.setFromRotationMatrix(m.makeBasis(A.copy(d).multiplyScalar(s), B.copy(h).multiplyScalar(-s), C.crossVectors(h, d))), legQ = (o, d, h) => o.setFromRotationMatrix(m.makeBasis(h, B.copy(d).negate(), C.crossVectors(d, h)));
/** turns the resting arm of a model into the T-pose: every part points outwards, the elbow bends forwards, the thumb's side is in front.
 *  joints in the world: shoulder, elbow, wrist, middle, index and little knuckle; out: three rotations; returns how far the resting forearm is already turned inwards */
export function alignArm(s, sh, el, wr, mid, ix, li, out) {
  const d1 = el.clone().sub(sh).normalize(), d2 = wr.clone().sub(el).normalize(), h = new V3().crossVectors(d1, d2); if (h.length() < .10) { h.crossVectors(d1, Z); } h.normalize(); const h1 = h.clone().addScaledVector(d1, -h.dot(d1)).normalize(), h2 = h.clone().addScaledVector(d2, -h.dot(d2)).normalize(); armQ(out[0], d1, h1, s).invert(); armQ(out[1], d2, h2, s).invert();
  const d3 = mid.clone().sub(wr).normalize(), k = ix.clone().sub(li); k.addScaledVector(d3, -k.dot(d3)).normalize(); const x = d3.clone().multiplyScalar(s); out[2].setFromRotationMatrix(m.makeBasis(x, new V3().crossVectors(k, x), k)).invert();
  const t0 = new V3().crossVectors(h2, d2).normalize(), md = new V3().crossVectors(t0, d2).multiplyScalar(-s), k2 = k.clone().addScaledVector(d2, -k.dot(d2)).normalize(); return atan2(k2.dot(md), k2.dot(t0)); }
/** lengths and joints of a body in its T-pose. J: 20 joints as [x, y, z]; Al: what turns each rest bone into the T-pose */
export function geo(J, Al) { const off = J.slice(0, N).map((j, i) => i ? new V3(j[0] - J[PAR[i]][0], j[1] - J[PAR[i]][1], j[2] - J[PAR[i]][2]).applyQuaternion(Al[PAR[i]]) : new V3()); return { off, hip: new V3(...J[0]), th: off[15].length(), sn: off[16].length(), rho: .5, ank: (J[16][1] + J[19][1]) / 2, az: (J[16][2] + J[19][2]) / 2, ua: off[8].length(), fa: off[9].length() }; }
export const joint = (g, P, i, o) => { o.copy(g.hip).addScaledVector(P.o, g.hip.y); const c = []; for (let k = i; k > 0; k = PAR[k]) c.push(k); for (let j = c.length; j--;) o.add(D.copy(g.off[c[j]]).applyQuaternion(P.q[PAR[c[j]]])); return o; };

// ---------- standing ----------
/** ways to hold the arms: elbow out, upper arm forward, bend of the elbow; or a place for the wrist w [out, up, forward] from the middle of the hips, h where the fingers point, z the thumb's side, e the elbow, f how far the hand is closed */
const HOLDS = { hang: null, pocket: { w: [.150, .015, .050], h: [-.22, -.90, .34], z: [.10, .36, .93], e: [.75, -.1, -.65], f: .3 }, belt: { w: [.165, .055, .115], h: [-.62, -.62, .30], e: [.85, 0, -.5], f: .5 }, front: { w: [.052, -.045, .175], h: [-.62, -.72, .18], z: [-.66, .70, .12], e: [.8, -.1, -.35], f: .34 }, back: { w: [.066, .00, -.150], h: [-.78, -.58, .06], z: [-.55, .80, -.16], e: [.75, 0, -.5], f: .42 }, hip: { w: [.205, .085, -.005], h: [-.45, -.62, .55], e: [.95, .05, -.35], f: .45 } };
export class Stance {
  /** o: w half the distance of the feet, toe (radians), stoop, arms (names of HOLDS, first is the usual one), life (how much somebody fidgets) */
  constructor(g, r, o = {}) {
    this.g = g; this.r = r; this.w = (o.w ?? .088) * (.92 + r() * .18) * (g.th + g.sn) / .88; this.toe = o.toe ?? (.13 + r() * .10); this.stoop = o.stoop ?? r() * .03; this.arms = o.arms || ['hang']; this.life = o.life ?? 1; this.on = false; this.t = r() * 50; this.k = this.side = r() < .5 ? 1 : -1; this.kt = .7 + r() * .25; this.kv = 0; this.next = 2 + r() * 8; this.free = .03 + r() * .05; this.out = o.out ?? .15;
    this.f = [0, 1].map(() => ({ x: 0, z: 0, y: 0, yaw: 0, u: 1, fx: 0, fz: 0, fy: 0, fw: 0, tx: 0, tz: 0, ty: 0, tw: 0, T: .36, lift: .06 })); this.hold = [this.arms[0], this.arms[0]]; this.hn = 6 + r() * 14; this.aq = [0, 1].map(() => [new Q(), new Q(), new Q()]); this.cold = 2; this.fist = [.25, .25]; this.gz = [0, 0, 0, 0]; this.gn = 1; this.ph = r() * 6.28; this.br = 0;
  }
  /** how the arms are held from now on; one name or one for each side */
  arm(l, r = l) { this.hold[0] = l; this.hold[1] = r; this.hn = 1e9; }
  /** the feet start where the pose P (a step of a walk) has them */
  plant(P, R, ground) { const g = this.g, s = R.scale.x; for (let i = 0; i < 2; i++) { joint(g, P, LEG[i][2], W); W.multiplyScalar(s).applyQuaternion(R.quaternion).add(R.position); const f = this.f[i]; f.x = W.x; f.z = W.z; D.copy(Z).applyQuaternion(qa.copy(R.quaternion).multiply(P.q[LEG[i][2]])); f.yaw = atan2(D.x, D.z); f.y = ground ? ground(f.x, f.z, R.position.y) : R.position.y; f.u = 1; } this.on = true; this.cold = 2; }
  /** feet straight to their places */
  settle(R, ground) { for (let i = 0; i < 2; i++) { const f = this.f[i]; this.home(i, R, W); f.x = W.x; f.z = W.z; f.yaw = W.y; f.y = ground ? ground(f.x, f.z, R.position.y) : R.position.y; f.u = 1; } this.on = true; this.cold = 2; }
  home(i, R, o) { const sg = LEG[i][3], own = this.side * sg > 0, s = R.scale.x, yaw = 2 * atan2(R.quaternion.y, R.quaternion.w); o.set(sg * this.w * (own ? .86 : 1.14), 0, this.g.az + (own ? -.012 : this.free)).multiplyScalar(s).applyQuaternion(R.quaternion).add(R.position); o.y = yaw + sg * (own ? this.toe * .75 : this.toe * 1.5); return o; }
  step(i, R, ground, T, lift) { const f = this.f[i]; this.home(i, R, W); f.fx = f.x; f.fz = f.z; f.fy = f.y; f.fw = f.yaw; f.tx = W.x; f.tz = W.z; f.tw = f.yaw + (((W.y - f.yaw + PI) % (2 * PI) + 2 * PI) % (2 * PI) - PI); f.ty = ground ? ground(f.tx, f.tz, R.position.y) : R.position.y; f.u = 0; const d = hypot(f.tx - f.fx, f.tz - f.fz); f.T = T ?? .30 + d * .35; f.lift = lift ?? .035 + min(.06, d * .12); }
  /** fills P. o: {look: [yaw, pitch] or null, ground(x, z, y), arms: 0..1 how much of the arms is wanted, still} */
  pose(P, dt, R, o = {}) {
    const g = this.g, s = R.scale.x, f = this.f, ground = o.ground, r = this.r; this.t += dt; const t = this.t; if (!this.on || hypot(f[0].x - R.position.x, f[0].z - R.position.z) + hypot(f[1].x - R.position.x, f[1].z - R.position.z) > 2.6 * s) this.settle(R, ground); // somebody who was set down elsewhere leaves no feet behind
     qi.copy(R.quaternion).invert();
    // the weight goes to the other leg now and then; whoever stands easy lets that hip rise and the other knee give way
    this.next -= dt * this.life; const mv0 = f[0].u < 1, mv1 = f[1].u < 1, busy = mv0 || mv1; if (this.next < 0 && !busy) { this.side = -this.side; this.next = 5 + r() * 11; this.free = .015 + r() * .075; this.kt = .62 + r() * .34; if (r() < .6) this.want = this.side > 0 ? 1 : 0; }
    for (let i = 0; i < 2; i++) { const q = f[i]; if (q.u < 1) { q.u = min(1, q.u + dt / q.T); const e = smooth(q.u); q.x = lerp(q.fx, q.tx, e); q.z = lerp(q.fz, q.tz, e); q.y = lerp(q.fy, q.ty, e); q.yaw = lerp(q.fw, q.tw, e); } }
    if (!busy) { let bi = -1, be = 1; for (let i = 0; i < 2; i++) { this.home(i, R, W); const d = hypot(W.x - f[i].x, W.z - f[i].z), y = abs(((W.y - f[i].yaw + PI) % (2 * PI) + 2 * PI) % (2 * PI) - PI), e = max(d / (.17 * s), y / .62, abs(R.position.y - f[i].y) > .5 ? 2 : 0); if (e > be) { be = e; bi = i; } } if (bi >= 0) { this.step(bi, R, ground); this.side = LEG[1 - bi][3]; this.next = max(this.next, 2.5); } else if (this.want !== undefined && this.k * LEG[1 - this.want][3] > .35) { this.step(this.want, R, ground); this.want = undefined; } }
    const goal = mv0 ? -1 : mv1 ? 1 : this.side * this.kt, w0 = busy ? 11 : 3.1; this.kv += ((goal - this.k) * w0 * w0 - 2 * w0 * this.kv) * min(dt, .033); this.k = clamp(this.k + this.kv * min(dt, .033), -1.1, 1.1); const k = this.k;
    // ankles in the body's own space
    for (let i = 0; i < 2; i++) { const q = f[i], a = this['a' + i] ||= new V3(); a.set(q.x, q.y, q.z).sub(R.position).applyQuaternion(qi).divideScalar(s); q.gy = a.y; a.y += g.ank + (q.u < 1 ? sin(q.u * PI) * q.lift : 0); q.ly = q.yaw - 2 * atan2(R.quaternion.y, R.quaternion.w); }
    const L = this.a0, G = this.a1, sway = .006 * sin(t * .83 + this.ph) + .004 * sin(t * 1.97 + 1), swz = .007 * sin(t * .61 + this.ph * 2) + .004 * sin(t * 1.43), hx = (L.x + G.x) / 2 + k * (L.x - G.x) / 2 * .70 + sway, hz = (L.z + G.z) / 2 + k * (L.z - G.z) / 2 * .55 + g.hip.z - g.az + .006 + swz;
    const fy = (f[0].ly + f[1].ly) / 2, br = sin(t * 1.52 + this.ph), hip = P.q[0]; this.br = br * .014; eul(hip, fy * .35 + k * .06, .015, k * .058); let y = 1e9; const len = (g.th + g.sn) * .9986; for (let i = 0; i < 2; i++) { const a = i ? G : L; D.copy(g.off[LEG[i][0]]).applyQuaternion(hip); const dx = hx + D.x - a.x, dz = hz + D.z - a.z; y = min(y, a.y + sqrt(max(.01, len * len - dx * dx - dz * dz)) - D.y); } if (this.hy === undefined || this.cold) this.hy = y; this.hy += (y - this.hy) * (1 - exp(-22 * dt)); y = min(y, this.hy); H.set(hx, y, hz); P.o.copy(H).sub(g.hip).divideScalar(g.hip.y); P.l = 0; P.g = min(f[0].gy, f[1].gy);
    for (let i = 0; i < 2; i++) this.leg(P, i, H, i ? G : L, f[i]);
    // the spine curves back over the feet, the chest breathes
    const st = this.stoop, b = br * .010; eul(P.q[1], k * .035 + fy * .2, .010 + st * .45, k * .020); eul(P.q[2], k * .012 + fy * .08, .012 + st * .9 - b * .6, -k * .014); eul(P.q[3], -k * .018, .028 + st * 1.3 - b, -k * .026);
    // the eyes wander: head and neck follow slowly
    const z = this.gz; let ly, lp; if (o.look) { ly = o.look[0]; lp = o.look[1]; } else { this.gn -= dt; if (this.gn < 0) { const big = r() < .35 * this.life; this.gn = big ? 1.2 + r() * 2.5 : 1.8 + r() * 5; z[2] = big ? (r() - .5) * 1.3 : (r() - .5) * .25; z[3] = big ? (r() - .55) * .22 : (r() - .6) * .08; } ly = z[2]; lp = z[3]; } const hk = 1 - exp(-(o.look ? 6 : 3.4) * dt); z[0] += (ly - z[0]) * hk; z[1] += (lp - z[1]) * hk;
    eul(P.q[4], z[0] * .42, .035 + st * 1.5 - z[1] * .4, -k * .012 + z[0] * .02); eul(P.q[5], z[0], -.010 + st * .3 - z[1], k * .008 + z[0] * .05);
    // arms
    this.hn -= dt * this.life; if (this.hn < 0) { this.hn = 9 + r() * 20; const l = this.arms, n = l[r() * l.length | 0], one = r() < .5; if (n === 'hang' || n === 'front' || n === 'back') this.hold[0] = this.hold[1] = r() < .7 ? n : 'hang'; else { this.hold[0] = n; this.hold[1] = one ? 'hang' : n === 'hip' ? 'hang' : n; if (one && r() < .5) this.hold.reverse(); } }
    girdle(P, this.br); if (o.arms !== 0) for (let i = 0; i < 2; i++) this.reach(P, i, dt, H, k, t);
    this.cold = max(0, this.cold - 1); return P;
  }
  leg(P, i, H, a, f) {
    const g = this.g, [u, l, ft] = LEG[i], th = g.th, sn = g.sn; W.copy(g.off[u]).applyQuaternion(P.q[0]).add(H); U.copy(a).sub(W); const len = min(U.length(), (th + sn) * .9995); U.normalize(); const ky = f.ly * .8, ca = clamp((th * th + len * len - sn * sn) / (2 * th * len), -1, 1), sa = sqrt(1 - ca * ca); K.set(sin(ky), 0, cos(ky)); K.addScaledVector(U, -K.dot(U)).normalize(); T.crossVectors(K, U).normalize(); // hinge of the knee
    F.copy(U).multiplyScalar(ca).addScaledVector(K, sa); legQ(P.q[u], F, T); W.addScaledVector(F, th); F.copy(a).sub(W).normalize(); legQ(P.q[l], F, T); const u1 = f.u; eul(P.q[ft], f.ly, u1 < 1 ? .34 * sin(min(1, u1 * 1.7) * PI) - .16 * smooth((u1 - .55) / .3) * (1 - smooth((u1 - .88) / .12)) : 0, 0);
  }
  reach(P, i, dt, H, k, t) {
    const [cl, u, l, h, s] = ARM[i], g = this.g, n = this.hold[i], S = HOLDS[n], q = this.aq[i]; let f = .25;
    if (!S) { const lag = .035 * sin(t * .83 + this.ph - .9 + i) + .02 * sin(t * 1.43 + i * 2), out = this.out + .02 * sin(t * .5 + i) + k * s * -.035, sw = -.035 + lag + (i ? .03 : 0), fx = .27 + .06 * sin(t * .37 + i * 1.7 + this.ph); F.set(s * sin(out), -cos(out), sw).normalize(); U.set(s * (sin(out) * .55 - .045), -cos(fx), sin(fx) + sw).normalize(); T.crossVectors(F, U).normalize(); T.x -= 1.2; T.normalize(); T.addScaledVector(F, -T.dot(F)).normalize(); armQ(qa, F, T, s); T.addScaledVector(U, -T.dot(U)).normalize(); armQ(qb, U, T, s); qc.copy(qb); }
    else { f = S.f; joint(g, P, u, W); D.set(S.w[0] * s, S.w[1] + (n === 'front' || n === 'back' ? (i ? .022 : -.012) : 0), S.w[2] + (n === 'front' || n === 'back' ? (i ? .028 : 0) * (n === 'back' ? -1 : 1) : 0)).applyQuaternion(P.q[0]).add(H); U.copy(D).sub(W); const a = g.ua, b = g.fa, len = min(U.length(), (a + b) * .995); U.normalize(); const ca = clamp((a * a + len * len - b * b) / (2 * a * len), -1, 1), sa = sqrt(1 - ca * ca); K.set(S.e[0] * s, S.e[1], S.e[2]); K.addScaledVector(U, -K.dot(U)).normalize(); F.copy(U).multiplyScalar(ca).addScaledVector(K, sa); W.addScaledVector(F, a); U.copy(D).sub(W).normalize(); T.crossVectors(F, U).normalize(); armQ(qa, F, T, s); armQ(qb, U, T, s); K.set(S.h[0] * s, S.h[1], S.h[2]).normalize(); if (S.z) { D.set(S.z[0] * s, S.z[1], S.z[2]); T.crossVectors(K, D); } T.addScaledVector(K, -T.dot(K)).normalize(); armQ(qc, K, T, s); // the forearm takes half of the hand's turn
      T.set(0, 0, 1).applyQuaternion(qc).applyQuaternion(D4(K, U)); K.set(0, 0, 1).applyQuaternion(qb); const an = atan2(B.crossVectors(K, T).dot(U), K.dot(T)); qb.premultiply(qd.setFromAxisAngle(U, (an + s * g.rho) * .5)); }
    const w = this.cold ? 1 : 1 - exp(-4.2 * dt); q[0].slerp(qa, w); q[1].slerp(qb, w); q[2].slerp(qc, w); P.q[u].copy(q[0]); P.q[l].copy(q[1]); P.q[h].copy(q[2]); this.fist[i] += (f - this.fist[i]) * w;
  }
}
const qd = new Q(), D4 = (a, b) => qd.setFromUnitVectors(a, b), J1 = new V3();
/** puts hand i (0 left, 1 right) to a place. All in the space of the body's root: t the wrist, e where the elbow goes, h where the fingers point, z the thumb's side */
export function grasp(g, P, i, t, e, h, z) {
  const [, u, l, hd, s] = ARM[i]; J1.copy(t); joint(g, P, u, W); U.copy(J1).sub(W); const a = g.ua, b = g.fa, len = min(U.length(), (a + b) * .998); U.normalize(); const ca = clamp((a * a + len * len - b * b) / (2 * a * len), -1, 1), sa = sqrt(1 - ca * ca); K.copy(e); K.addScaledVector(U, -K.dot(U)).normalize(); F.copy(U).multiplyScalar(ca).addScaledVector(K, sa); W.addScaledVector(F, a); U.copy(J1).sub(W).normalize(); T.crossVectors(F, U).normalize(); armQ(P.q[u], F, T, s); armQ(qb, U, T, s);
  K.copy(h).normalize(); T.crossVectors(K, z); T.addScaledVector(K, -T.dot(K)).normalize(); armQ(P.q[hd], K, T, s); T.set(0, 0, 1).applyQuaternion(P.q[hd]).applyQuaternion(D4(K, U)); K.set(0, 0, 1).applyQuaternion(qb); const an = atan2(B.crossVectors(K, T).dot(U), K.dot(T)); P.q[l].copy(qb).premultiply(qd.setFromAxisAngle(U, (an + s * g.rho) * .5)); return P;
}
const J2 = new V3(), J3 = new V3(), J4 = new V3(), J5 = new V3();
/** both hands at a steering wheel. helm: [x, y, z, tilt in degrees] in the car, seat: the hips in the car, turn: how far the wheel is turned to the left */
export function holdWheel(g, P, helm, seat, turn, R = .195, only = 3) {
  const t = helm[3] * PI / 180, st = sin(t), ct = cos(t); for (let i = 0; i < 2; i++) { if (!(only & 1 << i)) continue; const a = (i ? PI - .30 : .30) - clamp(turn, -1.15, 1.15), c = cos(a), s = sin(a); // a: place on the rim, seen from the front of the car
    J5.set(c, s * ct, s * st); J4.set(0, -st, ct); J3.set(-s, c * ct, c * st).multiplyScalar(i ? -1 : 1); J2.set(helm[0], helm[1], helm[2]).addScaledVector(J5, R + .022).addScaledVector(J4, -.070).addScaledVector(J3, -.012); J2.x -= seat[0]; J2.y -= seat[1]; J2.z -= seat[2]; J2.add(g.hip); grasp(g, P, i, J2, J1.set(i ? -.55 : .55, -.95, -.15), J4.addScaledVector(J5, -.42).addScaledVector(J3, .12), J3); } return P;
}
/** collarbones: they sink when the arms hang and rise and come forward when the arms do */
export function girdle(P, up = 0) { qi.copy(P.q[3]).invert(); for (const [c, u, , , s] of ARM) { D.set(s, 0, 0).applyQuaternion(P.q[u]).applyQuaternion(qi); const e = Math.asin(clamp(D.y, -1, 1)); P.q[c].copy(P.q[3]).multiply(qa.setFromAxisAngle(Z, s * ((e < 0 ? e * .075 : e * .30) + up))).multiply(qb.setFromAxisAngle(Y, -s * .20 * clamp(D.z, -.4, 1))); } return P; }

// ---------- loose wrists ----------
export class Relax {
  constructor(g) { this.g = g; this.F = [new V3(), new V3()]; this.V = [new V3(), new V3()]; this.cold = 1; this.ext = [0, 0]; }
  /** k: how much of it the left and the right hand get; twist: how far the palms turn to where they rest by themselves (0 keeps the recording); run 0..1 */
  step(P, dt, kl = 1, kr = 1, twist = 1, run = 0, phi = lerp(.52, .20, run)) {
    const n = dt > .02 ? 2 : 1, h = dt / n; for (let i = 0; i < 2; i++) { const k = i ? kr : kl, [, u, l, hd, s] = ARM[i], v = this.F[i], w = this.V[i]; if (k <= 0) { this.ext[i] = 0; w.set(0, 0, 0); F.set(s, 0, 0).applyQuaternion(P.q[l]); v.copy(F); continue; }
      F.set(s, 0, 0).applyQuaternion(P.q[l]); U.set(s, 0, 0).applyQuaternion(P.q[u]); H.crossVectors(U, F); H.x -= .35; H.addScaledVector(F, -H.dot(F)).normalize(); T.crossVectors(H, F).normalize(); // the thumb's side when the forearm is at rest
      C.crossVectors(T, F).multiplyScalar(-s); K.copy(T).multiplyScalar(cos(phi)).addScaledVector(C, sin(phi)); if (twist < 1) { W.set(0, 0, 1).applyQuaternion(P.q[hd]); W.addScaledVector(F, -W.dot(F)).normalize(); K.lerp(W, 1 - twist); K.addScaledVector(F, -K.dot(F)).normalize(); }
      // the palm lies on the other side of the back of the hand: a loose hand bends towards it a little and hangs down
      D.crossVectors(K, F).multiplyScalar(-s); const dr = .20 * (1 - abs(F.y)) * (1 - .45 * run), bend = .16 - .10 * run; W.copy(F).addScaledVector(D, bend).addScaledVector(K, -.05); W.y -= dr; W.normalize();
      if (this.cold || dt > .2) { v.copy(W); w.set(0, 0, 0); } else { const wn = lerp(15.5, 23, run), z = lerp(.46, .6, run); for (let j = 0; j < n; j++) { w.addScaledVector(B.copy(W).sub(v), wn * wn * h).multiplyScalar(exp(-2 * z * wn * h)); v.addScaledVector(w, h); } v.normalize(); const c = v.dot(F), lim = .84; if (c < lim) { A.copy(v).addScaledVector(F, -c).normalize(); v.copy(F).multiplyScalar(lim).addScaledVector(A, sqrt(1 - lim * lim)); w.multiplyScalar(.5); } }
      this.ext[i] = -(v.dot(D) - bend); K.addScaledVector(v, -K.dot(v)).normalize(); qa.setFromRotationMatrix(m.makeBasis(A.copy(v).multiplyScalar(s), B.crossVectors(K, A), K)); // hand
      // half of the turn happens between elbow and wrist
      T.addScaledVector(F, -T.dot(F)).normalize(); const an = atan2(B.crossVectors(T, W.copy(K).addScaledVector(F, -K.dot(F)).normalize()).dot(F), T.dot(W)); W.copy(T).applyAxisAngle(F, (an + s * this.g.rho) * .5); qb.setFromRotationMatrix(m.makeBasis(A.copy(F).multiplyScalar(s), B.crossVectors(W, A), W)); P.q[l].slerp(qb, k * max(twist, .3)); P.q[hd].slerp(qa, k); }
    this.cold = 0; return P;
  }
}
/** somebody who runs faster than the recording takes longer strides: legs and arms swing further */
export function stride(P, k, ka = 1 + (k - 1) * .6) { if (abs(k - 1) < .01) return P; for (const [u, l, f] of LEG) { D.set(0, -1, 0).applyQuaternion(P.q[u]); const an = atan2(D.z, -D.y); qa.setFromAxisAngle(X, -an * (k - 1)); P.q[u].premultiply(qa); P.q[l].premultiply(qa); P.q[f].premultiply(qa); } for (const [, u, l, h, s] of ARM) { D.set(s, 0, 0).applyQuaternion(P.q[u]); const an = atan2(D.z, -D.y); qa.setFromAxisAngle(X, -clamp(an, -1, 1) * (ka - 1)); P.q[u].premultiply(qa); P.q[l].premultiply(qa); P.q[h].premultiply(qa); } return P; }

// ---------- feet on the ground ----------
/** does a foot carry weight at this moment of the stride? c: [landing, toe-off] as in the recordings */
const bears = (c, p, k) => { const m = (c[0] + c[1]) / 2, h = (c[1] - c[0]) / 2 * k; p -= Math.floor(p - m + .5); return abs(p - m) < h; };
/** k < 1: the faster somebody runs, the shorter a foot touches the ground */
export const weight = (clip, ph, out, k = 1) => { out[0] = bears(clip.c[0], ph, k) ? 1 : 0; out[1] = bears(clip.c[1], ph, k) ? 1 : 0; return out; };
/** leans the whole body over the feet: q turns the pose about the point on the ground below it */
export const tilt = (g, P, q) => { for (const x of P.q) x.premultiply(q); W.copy(P.o).multiplyScalar(g.hip.y).add(g.hip).applyQuaternion(q).sub(g.hip); P.o.copy(W).divideScalar(g.hip.y); return P; };
const ankle = (g, P, i, o) => { const [u, l, f] = LEG[i]; o.copy(g.off[u]).applyQuaternion(P.q[0]); o.add(D.copy(g.off[l]).applyQuaternion(P.q[u])).add(D.copy(g.off[f]).applyQuaternion(P.q[l])); return o.addScaledVector(P.o, g.hip.y).add(g.hip); };
/** keeps the foot that carries weight where it stands, gives every foot the height of its own ground, bends the toes when the heel rises */
export class Feet {
  constructor(g) { this.g = g; this.f = [0, 1].map(() => ({ on: false, x: 0, z: 0, dx: 0, dz: 0, gy: 0, gt: 0, n: 0, a: new V3(), b: new V3(), y: 0, lift: 0 })); this.toe = [0, 0]; this.gp = 0; this.cold = 2; this.py = 0; }
  reset() { for (const f of this.f) { f.on = false; f.dx = f.dz = 0; } this.cold = 2; }
  /** c: weight on the left and the right foot; ground(x, z, y): height of what they step on */
  solve(P, dt, R, c, ground) {
    const g = this.g, s = R.scale.x, rp = R.position, hip = g.hip.y; let base = 1e9; qi.copy(R.quaternion).invert();
    for (let i = 0; i < 2; i++) { const f = this.f[i], q = P.q[LEG[i][2]]; ankle(g, P, i, f.a); W.set(0, -g.ank, -.05).applyQuaternion(q).add(f.a); f.b.set(0, -g.ank, .12).applyQuaternion(q).add(f.a); f.y = min(W.y, f.b.y); base = min(base, f.y); }
    const up = max(0, P.l || 0) * hip - base;
    for (let i = 0; i < 2; i++) { const f = this.f[i]; W.copy(f.b).multiplyScalar(s).applyQuaternion(R.quaternion); const bx = rp.x + W.x, bz = rp.z + W.z, hold = c[i] > .5;
      if (hold) { if (!f.on) { f.on = true; if (this.cold) f.dx = f.dz = 0; f.x = bx + f.dx; f.z = bz + f.dz; f.n = 0; } f.dx = f.x - bx; f.dz = f.z - bz; if (f.dx * f.dx + f.dz * f.dz > .045 * s * s) { f.on = false; f.free = .16; } } else f.on = false;
      if (!f.on) { const e = exp(-13 * dt); f.dx *= e; f.dz *= e; } if (f.free > 0) f.free -= dt;
      if (ground && --f.n < 0) { f.n = hold ? 14 : 3; f.gt = clamp((ground(bx + f.dx, bz + f.dz, rp.y) - rp.y) / s, -.45, .45); } else if (!ground) f.gt = 0; f.gy = this.cold ? f.gt : f.gy + (f.gt - f.gy) * (1 - exp(-(hold ? 26 : 11) * dt)); f.lift = !f.on && hold ? min(.05, hypot(f.dx, f.dz) * .35) : 0; }
    const [L, N2] = this.f, lo = min(L.gy, N2.gy), gp = lo + (max(L.gy, N2.gy) - lo) * .25; this.gp = this.cold ? gp : this.gp + (gp - this.gp) * (1 - exp(-12 * dt)); let hy = g.hip.y + P.o.y * hip + up + this.gp, top = 1e9; const hx = g.hip.x + P.o.x * hip, hz = g.hip.z + P.o.z * hip, len = (g.th + g.sn) * .9992;
    for (let i = 0; i < 2; i++) { const f = this.f[i]; D.set(f.dx, 0, f.dz).applyQuaternion(qi).divideScalar(s); f.a.x += D.x; f.a.z += D.z; f.a.y += up + f.gy + f.lift; if (c[i] > .5) { D.copy(g.off[LEG[i][0]]).applyQuaternion(P.q[0]); const x = hx + D.x - f.a.x, z = hz + D.z - f.a.z; top = min(top, f.a.y + sqrt(max(.04, len * len - x * x - z * z)) - D.y); } }
    const py = min(0, top - hy); this.py = this.cold ? py : this.py + (py - this.py) * (1 - exp(-(py < this.py ? 30 : 9) * dt)); hy += this.py; P.o.y = (hy - g.hip.y) / hip; H.set(hx, hy, hz);
    for (let i = 0; i < 2; i++) { const [u, l, ft] = LEG[i], f = this.f[i], a = g.th, b = g.sn; W.copy(g.off[u]).applyQuaternion(P.q[0]).add(H); U.copy(f.a).sub(W); const n = clamp(U.length(), .25, (a + b) * .9996); U.normalize(); const ca = clamp((a * a + n * n - b * b) / (2 * a * n), -1, 1), sa = sqrt(1 - ca * ca); T.set(1, 0, 0).applyQuaternion(P.q[u]); T.addScaledVector(U, -T.dot(U)).normalize(); K.crossVectors(U, T);
      F.copy(U).multiplyScalar(ca).addScaledVector(K, sa); D.set(0, -1, 0).applyQuaternion(P.q[u]); P.q[u].premultiply(qa.setFromUnitVectors(D, F)); W.addScaledVector(F, a); F.copy(f.a).sub(W).normalize(); D.set(0, -1, 0).applyQuaternion(P.q[l]); P.q[l].premultiply(qa.setFromUnitVectors(D, F));
      D.set(0, 0, 1).applyQuaternion(P.q[ft]); const hb = max(0, f.b.y + up - (f.y + up > .03 ? .03 : 0)), t = clamp(-Math.asin(clamp(D.y, -1, 1)), 0, .95) * clamp(1.25 - hb / .05); this.toe[i] += (t - this.toe[i]) * (this.cold ? 1 : 1 - exp(-24 * dt)); }
    P.f = 1; this.cold = max(0, this.cold - 1); return P;
  }
}

// ---------- fingers ----------
/** bend of a finger's joints over the shape of the resting hand. n: 1 index .. 4 little; f: 0 open, .25 loose, .6 loose fist, 1 fist. Returns the knuckle; mid(n, f) the joints after it */
const T0 = [[-.24, -.22, -.20, -.18], [.05, .13, .21, .27], [.62, .70, .76, .80], [1.02, 1.07, 1.10, 1.10]], T1 = [[-.12, -.12, -.10, -.08], [.17, .21, .25, .28], [.86, .92, .96, .98], [1.50, 1.52, 1.50, 1.46]], at = (t, n, f) => f < .25 ? lerp(t[0][n], t[1][n], f * 4) : f < .6 ? lerp(t[1][n], t[2][n], (f - .25) / .35) : lerp(t[2][n], t[3][n], (f - .6) / .4);
export const knuckle = (n, f) => at(T0, n - 1, f), middle = (n, f) => at(T1, n - 1, f);
/** where the thumb's two parts point, for a left hand: x along the fingers, y back of the hand, z the thumb's side */
const TH = [[[.60, -.26, .75], [.72, -.20, .66]], [[.80, -.40, .45], [.93, -.33, .17]], [[.80, -.50, .33], [.86, -.48, -.14]], [[.78, -.58, .22], [.60, -.56, -.57]]].map(a => a.map(b => new V3(...b).normalize()));
export const thumb = (j, f, s, o) => { const i = f < .25 ? 0 : f < .6 ? 1 : 2, u = i === 0 ? f * 4 : i === 1 ? (f - .25) / .35 : (f - .6) / .4; o.lerpVectors(TH[i][j], TH[i + 1][j], clamp(u)).normalize(); o.x *= s; return o; };
