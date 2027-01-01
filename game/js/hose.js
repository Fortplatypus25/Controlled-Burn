// A fire hose: the line that lies on the ground where its man has walked, and the water that leaves the nozzle, bends in the air and breaks into spray.
import { hypot } from './num.js';
import * as THREE from 'three';
import { V3, clamp, lerp, rand, scene, camera, time, noiseTex, shared } from './core.js'; import { groundAt } from './land.js'; import { fx } from './fx.js';
const { sin, cos, max, min, sqrt, PI } = Math, a = new V3(), b = new V3(), c = new V3(), t0 = new V3(), n0 = new V3(), up = new V3(0, 1, 0), RINGS = 110, SIDES = 7, R = .028;
let lineMat = null;
export class Hose {
  constructor(from) { // from: the coupling on the truck
    this.from = from.clone(); this.trail = [from.clone(), new V3(from.x, groundAt(from.x, from.z, from.y + .5) + R, from.z)]; this.len = 0; this.dirty = 1; const n = (RINGS + 1) * (SIDES + 1), I = []; for (let i = 0; i < RINGS; i++) for (let j = 0; j < SIDES; j++) { const q = i * (SIDES + 1) + j; I.push(q, q + SIDES + 1, q + 1, q + 1, q + SIDES + 1, q + SIDES + 2); }
    const g = this.g = new THREE.BufferGeometry(); g.setIndex(I); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2).setUsage(THREE.DynamicDrawUsage));
    if (!lineMat) { lineMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(.40, .33, .21), roughness: .88, metalness: 0 }); const was = lineMat.onBeforeCompile; lineMat.onBeforeCompile = (s, r) => { was?.call(lineMat, s, r); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vHu;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvHu=uv;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vHu;').replace('#include <color_fragment>', '#include <color_fragment>\n{float w=sin(vHu.y*900.)*sin(vHu.x*88.);float d=fract(sin(floor(vHu.y*3.)*12.99)*43758.5);diffuseColor.rgb*=(.78+.22*w)*(.7+.4*d);float s=smoothstep(.06,.03,abs(vHu.x-.5));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.33,.05,.03),s*.8);}'); }; }
    this.m = new THREE.Mesh(g, lineMat); this.m.frustumCulled = false; this.m.castShadow = true; this.m.receiveShadow = true; scene.add(this.m); this.pts = [];
  }
  /** back: where the hose lies behind the man (at his feet), hand: the nozzle's end of the hose, dir: where the nozzle points */
  step(feet, hand, dir) {
    const T = this.trail, L = T[T.length - 1], d = hypot(feet.x - L.x, feet.z - L.z); if (d > .42) { T.push(new V3(feet.x, groundAt(feet.x, feet.z, feet.y + .6) + R, feet.z)); this.len += d; this.dirty = 1; }
    // walking back along it he gathers it up; and the line slowly pulls itself a bit straighter
    for (let i = 2; i < T.length - 5; i++) if ((T[i].x - feet.x) ** 2 + (T[i].z - feet.z) ** 2 < .5) { T.length = i + 1; this.dirty = 1; break; } for (let i = 2; i < T.length - 1; i++) { const p = T[i], q = T[i - 1], r = T[i + 1]; const x = (q.x + r.x) / 2 - p.x, z = (q.z + r.z) / 2 - p.z; if (x * x + z * z > .0025) { p.x += x * .03; p.z += z * .03; } }
    const P = this.pts; P.length = 0; for (const p of T) P.push(p); const F = P[P.length - 1]; a.set(feet.x, F.y, feet.z); P.push(a.clone().lerp(F, .4)); b.copy(hand).addScaledVector(dir, -.62); b.y = lerp(b.y, feet.y, .22); P.push(b.clone()); P.push(hand.clone().addScaledVector(dir, -.2)); P.push(hand.clone()); this.build(this.bend(P));
  }
  /** a hose full of water bends in wide curves: both ends (the coupling and the man's hands) are cut finer and eased, nothing goes below the ground */
  bend(P) {
    const n = P.length, O = [P[0]], lo = i => i < 5, hi = i => i > n - 8; for (let i = 1; i < n; i++) { const p = P[i - 1], q = P[i], l = p.distanceTo(q), m = lo(i) || hi(i) ? Math.ceil(l / .16) : 1; for (let j = 1; j <= m; j++) O.push(j === m ? q.clone() : p.clone().lerp(q, j / m)); }
    const L = O.length, g0 = P[1].y, g1 = P[Math.max(1, n - 5)].y; for (let k = 0; k < 14; k++) for (let i = 1; i < L - 3; i++) { if (i > 26 && i < L - 34) continue; const p = O[i], q = O[i - 1], r = O[i + 1]; p.x += ((q.x + r.x) / 2 - p.x) * .8; p.z += ((q.z + r.z) / 2 - p.z) * .8; p.y = max(p.y + ((q.y + r.y) / 2 - p.y) * .8, i <= 26 ? g0 : g1); } return O;
  }
  build(P) {
    const n = P.length, S = [0]; for (let i = 1; i < n; i++) S.push(S[i - 1] + P[i].distanceTo(P[i - 1])); const tot = S[n - 1], pos = this.g.attributes.position.array, nor = this.g.attributes.normal.array, uv = this.g.attributes.uv.array; let k = 0; n0.set(1, 0, 0);
    // most of the rings where it hangs from the hands, the rest along the ground
    for (let i = 0; i <= RINGS; i++) { const u = i / RINGS, s = u < .72 ? (tot - 2.4) * u / .72 : tot - 2.4 + 2.4 * (u - .72) / .28, ss = clamp(max(s, 0), 0, tot); while (k < n - 2 && S[k + 1] < ss) k++; const f = (ss - S[k]) / max(1e-4, S[k + 1] - S[k]), p0 = P[max(0, k - 1)], p1 = P[k], p2 = P[k + 1], p3 = P[min(n - 1, k + 2)]; const cr = (e, A, B, C, D) => .5 * (2 * B + (C - A) * e + (2 * A - 5 * B + 4 * C - D) * e * e + (3 * B - A - 3 * C + D) * e * e * e), dr = (e, A, B, C, D) => .5 * (C - A + 2 * (2 * A - 5 * B + 4 * C - D) * e + 3 * (3 * B - A - 3 * C + D) * e * e);
      a.set(cr(f, p0.x, p1.x, p2.x, p3.x), cr(f, p0.y, p1.y, p2.y, p3.y), cr(f, p0.z, p1.z, p2.z, p3.z)); t0.set(dr(f, p0.x, p1.x, p2.x, p3.x), dr(f, p0.y, p1.y, p2.y, p3.y), dr(f, p0.z, p1.z, p2.z, p3.z)); if (t0.lengthSq() < 1e-8) t0.set(0, 0, 1); t0.normalize(); n0.addScaledVector(t0, -n0.dot(t0)); if (n0.lengthSq() < 1e-6) n0.crossVectors(t0, up); n0.normalize(); b.crossVectors(t0, n0);
      for (let j = 0; j <= SIDES; j++) { const an = j / SIDES * 2 * PI, x = cos(an), y = sin(an), q = i * (SIDES + 1) + j, X = n0.x * x + b.x * y, Y = n0.y * x + b.y * y, Z = n0.z * x + b.z * y; pos[q * 3] = a.x + X * R; pos[q * 3 + 1] = a.y + Y * R; pos[q * 3 + 2] = a.z + Z * R; nor[q * 3] = X; nor[q * 3 + 1] = Y; nor[q * 3 + 2] = Z; uv[q * 2] = j / SIDES; uv[q * 2 + 1] = ss; } }
    this.g.attributes.position.needsUpdate = this.g.attributes.normal.needsUpdate = this.g.attributes.uv.needsUpdate = true;
  }
  dispose() { scene.remove(this.m); this.g.dispose(); }
}

// ---------- the water ----------
const N = 48, LAY = 3, DROPS = 260, SPLASH = 90, SPEED = 23, GR = 9.8; let geo = null, geoD = null;
function ribbon() { if (geo) return geo; const A = [], I = []; for (let l = 0; l < LAY; l++) for (let i = 0; i <= N; i++) for (const s of [-1, 1]) A.push(i / N, s, l); for (let l = 0; l < LAY; l++) for (let i = 0; i < N; i++) { const q = (l * (N + 1) + i) * 2; I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } geo = new THREE.BufferGeometry(); geo.setIndex(I); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(A), 3)); return geo; }
function dropGeo() { if (geoD) return geoD; const A = [], I = []; for (let i = 0; i < DROPS + SPLASH; i++) { const q = i * 4; for (const [x, y] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) A.push(x, y, i); I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } geoD = new THREE.BufferGeometry(); geoD.setIndex(I); geoD.setAttribute('position', new THREE.BufferAttribute(new Float32Array(A), 3)); return geoD; }
const HEAD = 'uniform vec3 uA,uV,uH;uniform float uT,uL,uOn,uSeed,uHit;uniform sampler2D tNz;varying vec4 vC;varying vec3 vW;';
// water has no colour of its own: it shows the light that comes through it from behind and the sky it mirrors
const LIT = 'uniform float uT,uSeed;uniform vec3 uSunC,uAmS,uSun,uAmG;uniform sampler2D tNz;varying vec4 vC;varying vec3 vW;vec3 lit(float a,float b){vec3 v=normalize(cameraPosition-vW);float d=max(0.,dot(-v,uSun)),fw=pow(d,10.)*1.5+d*d*.22;return uSunC*(.045+fw*.6)*(.3+1.*b)+(uAmS*.42+uAmG*.10)*(.35+.85*a);}';
// a solid column where it leaves the nozzle; it frays into threads, the threads into lumps and drops
const BODY_V = HEAD + 'varying float vR;void main(){float s=position.x*min(uOn,1.),t=s*uL;vec4 n=texture2D(tNz,vec2(t*.21-uT*.9+uSeed+position.z*.37,.31+uSeed*.1+position.z*.21))-.5;vec3 p=uA+uV*t+vec3(0.,-4.9,0.)*t*t;vec3 g=normalize(uV+vec3(0.,-9.8,0.)*t);p+=n.xyz*pow(max(s,0.),1.4)*vec3(.5,.36,.5);vec3 e=normalize(cameraPosition-p),d=normalize(cross(g,e));float a=(position.z-1.)*.8;vec3 q=normalize(cross(d,g));d=d*cos(a)+q*sin(a);float m=t*23.,w=.014+.0065*m+.0011*m*m;w=min(w,.46)*(1.+n.x*.8*s);vR=w;vC=vec4(s,position.y,m,position.z);vW=p;gl_Position=projectionMatrix*viewMatrix*vec4(p+d*w*position.y,1.);}';
const BODY_F = LIT + 'varying float vR;void main(){float s=vC.x,y=vC.y,m=vC.z,u=m*.17-uT*3.9+uSeed+vC.w*.31,Y=y*vR;vec4 a=texture2D(tNz,vec2(u*.55,Y*1.1+uSeed+vC.w*.27)),b=texture2D(tNz,vec2(u*1.7,Y*4.6+uSeed*3.)),c=texture2D(tNz,vec2(u*4.3,Y*13.+uSeed*7.));float n=a.r*.40+b.g*.38+c.b*.30,fray=smoothstep(.4,7.,m);float col=exp(-y*y*2.6)*smoothstep(1.,.55,abs(y));float th=smoothstep(mix(.10,.50,fray),mix(.62,.80,fray),n+(1.-abs(y))*.10);float al=col*mix(.55+.4*c.g,th,fray)*mix(.80,.36,smoothstep(1.,16.,m))*smoothstep(1.,.9,s);if(al<.004)discard;gl_FragColor=vec4(lit(a.g,b.r*.6+c.r*.7),al);}';
const DROP_V = HEAD + 'float R(float n){return fract(sin(n*12.9898+uSeed)*43758.5453);}void main(){float i=position.z,a=R(i),b=R(i+37.1),c=R(i+71.7),d=R(i+113.3),e=R(i+151.9);vec3 p,v;float al,r;if(i<' + DROPS + '.){float f=fract(uT/uL*(.86+.2*a)+b);f=.06+.94*f;float t=f*uL*min(uOn,1.);vec3 o=(vec3(a,c,d)-.5)*vec3(3.4,2.4,3.4)*smoothstep(0.,.7,f);v=uV*(1.-.10*e)+o;p=uA+v*t+vec3(0.,-4.9,0.)*t*t*(1.+.35*e);v.y-=9.8*t;al=smoothstep(.02,.25,f)*(.35+.5*e);r=mix(.005,.016,d*d);}else{float L=.35+.4*a,f=fract(uT/L+b),t=f*L;vec3 o=vec3(c-.5,0.,d-.5);v=normalize(vec3(o.x,.35+e,o.z))*(1.6+3.2*a)-uV*.05;p=uH+o*.5+v*t+vec3(0.,-4.9,0.)*t*t;v.y-=9.8*t;al=(1.-f)*.7*uHit;r=mix(.006,.017,c*c);}vec3 k=cameraPosition-p;float l=length(k);r=max(r,l*.0009);vec3 ax=normalize(v),sd=normalize(cross(ax,k/l));vC=vec4(position.x,position.y,al,a);vW=p;gl_Position=projectionMatrix*viewMatrix*vec4(p-ax*position.y*length(v)*.011+sd*r*position.x,1.);}';
const DROP_F = LIT + 'void main(){float y=vC.y,al=vC.z*(1.-vC.x*vC.x)*smoothstep(0.,.25,y)*smoothstep(1.,.4,y);if(al<.01)discard;gl_FragColor=vec4(lit(.5+.4*vC.w,.7),al);}';
export class Water {
  constructor() {
    const u = this.u = { uA: { value: new V3() }, uV: { value: new V3(0, 0, 1) }, uH: { value: new V3() }, uHit: { value: 0 }, uT: { value: 0 }, uL: { value: 1 }, uOn: { value: 0 }, uSeed: { value: Math.random() * 9 }, tNz: noiseTex, uSunC: shared.uSunC, uAmS: shared.uAmS, uSun: shared.uSun, uAmG: shared.uAmG }, o = { uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, defines: { NO_LAMPS: 1 } };
    this.m = new THREE.Mesh(ribbon(), new THREE.ShaderMaterial({ ...o, vertexShader: BODY_V, fragmentShader: BODY_F })); this.d = new THREE.Mesh(dropGeo(), new THREE.ShaderMaterial({ ...o, vertexShader: DROP_V, fragmentShader: DROP_F }));
    for (const m of [this.m, this.d]) { m.frustumCulled = false; m.renderOrder = 6; m.visible = false; scene.add(m); } this.on = 0; this.hit = new V3(); this.e = 0; this.dir = new V3(0, 0, 1);
  }
  /** direction in which the nozzle has to point so that the water comes down on q */
  static aim(p, q, o) { const x = hypot(q.x - p.x, q.z - p.z), y = q.y - p.y, v2 = SPEED * SPEED, D = v2 * v2 - GR * (GR * x * x + 2 * y * v2), t = D > 0 ? (v2 - sqrt(D)) / (GR * max(.1, x)) : 1, l = sqrt(1 + t * t); return o.set((q.x - p.x) / (x || 1) / l, t / l, (q.z - p.z) / (x || 1) / l); }
  /** p nozzle, dir where it points, q what it should reach */
  step(dt, p, dir, q, open) {
    this.on = clamp(this.on + (open ? dt * 2.4 : -dt * 4)); this.m.visible = this.d.visible = this.on > .01; if (!this.m.visible) return false; const u = this.u, x = hypot(q.x - p.x, q.z - p.z), h = hypot(dir.x, dir.z) || 1, T = max(.05, x / (SPEED * h)); u.uA.value.copy(p); u.uV.value.copy(dir).multiplyScalar(SPEED); u.uL.value = T; u.uOn.value = this.on; u.uT.value = time.t; this.hit.copy(p).addScaledVector(dir, SPEED * T); this.hit.y -= GR / 2 * T * T; u.uH.value.copy(this.hit); u.uHit.value = this.on > .95 ? 1 : 0; if (this.on < .95) return false;
    this.e += dt * 11; while (this.e > 1) { this.e--; a.set(this.hit.x + rand(-.5, .5), this.hit.y + rand(-.3, .4), this.hit.z + rand(-.5, .5)); b.set(rand(-1.4, 1.4) - dir.x * 1.4, rand(.3, 1.8), rand(-1.4, 1.4) - dir.z * 1.4); fx.smoke(a, b, rand(.6, 1.1), rand(.5, .9), .22, 0, 3.1); } return true;
  }
  dispose() { for (const m of [this.m, this.d]) { scene.remove(m); m.material.dispose(); } }
}
