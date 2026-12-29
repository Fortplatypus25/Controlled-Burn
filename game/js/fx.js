// Fire, smoke, sparks, scorch marks and fire lighting
import * as THREE from 'three';
import { scene, fireScene, camera, time, V3, rand, clamp, lerp, fireU, noiseTex, noMirror, quality } from './core.js';
import { covers, splat, beginSplats } from './volume.js';
export const T = { BURST: 0, FLAME: 1, SMOKE: 2, SPARK: 3, GLOW: 4, HAZE: 5, RING: 6, ASH: 7 };
const MAX = 2600, P = [], pool = [];
const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0]), 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
const bufs = ['aPos', 'aDat', 'aCol', 'aVel'].map(n => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(n, a); return a; });
export const flip = { tBurst: { value: null }, tFlame: { value: null }, tSmoke: { value: null } };
const mat = new THREE.RawShaderMaterial({
  glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, depthTest: true, uniforms: { ...fireU, ...flip, tN: noiseTex, t: { value: 0 } },
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
  vertexShader: `precision highp float;in vec3 position;in vec4 aPos,aDat,aCol,aVel;uniform mat4 viewMatrix,projectionMatrix;
out vec2 vU;out vec4 vD,vC;out float vZ;flat out float vSd;
void main(){vec4 v=viewMatrix*vec4(aPos.xyz,1.);vec2 q=position.xy;vU=q+.5;float ty=aDat.x;float s=aPos.w;
 if(ty>2.5&&ty<3.5){vec3 d=mat3(viewMatrix)*aVel.xyz;float l=length(d.xy);vec2 ax=l>.001?d.xy/l:vec2(0.,1.);vec2 pr=vec2(-ax.y,ax.x);v.xy+=ax*q.y*(s+l*.028)+pr*q.x*s;}
 else if(ty>5.5&&ty<6.5){vec3 n=normalize(aVel.xyz+1e-4);vec3 a=normalize(cross(n,abs(n.y)>.9?vec3(1.,0.,0.):vec3(0.,1.,0.)));vec3 b=cross(n,a);v=viewMatrix*vec4(aPos.xyz+(a*q.x+b*q.y)*s,1.);}
 else{float c=cos(aDat.z),n=sin(aDat.z);
  if(ty>.5&&ty<1.5){q.y+=.36;vec3 d=mat3(viewMatrix)*(vec3(0.,1.,0.)+aVel.xyz*.22);vec2 u=normalize(d.xy+vec2(0.,1e-3));q=vec2(u.y*q.x+u.x*q.y,-u.x*q.x+u.y*q.y);}
  else q=vec2(c*q.x-n*q.y,n*q.x+c*q.y);v.xy+=q*s;}
 vZ=-v.z;vD=aDat;vC=aCol;vSd=aVel.w;gl_Position=projectionMatrix*v;}`,
  fragmentShader: `precision highp float;precision highp sampler2D;in vec2 vU;in vec4 vD,vC;in float vZ;flat in float vSd;
layout(location=0) out vec4 o;layout(location=1) out vec4 dist;
uniform sampler2D tBurst,tFlame,tSmoke,tN,tDepth;uniform vec2 res;uniform float near,far,soft,t;
vec3 fb(sampler2D s,float f,vec2 u){f=clamp(f,0.,63.);float a=floor(f);float b=min(a+1.,63.);vec2 e=clamp(u,.004,.996);
 vec2 A=(vec2(mod(a,8.),7.-floor(a/8.))+e)/8.,B=(vec2(mod(b,8.),7.-floor(b/8.))+e)/8.;return mix(textureLod(s,A,0.).rgb,textureLod(s,B,0.).rgb,f-a);}
vec3 bb(float h){return vec3(1.,.40,.10)*vec3(pow(h,1.05),pow(h,1.75),pow(h,3.6));}
void main(){float ty=vD.x,fr=vD.y,al=vD.w;float fade=1.;
 if(soft>.5){float d=texture(tDepth,gl_FragCoord.xy/res).r;float z=near*far/(far-d*(far-near));fade=clamp((z-vZ)/(ty>2.5&&ty<3.5?.1:.7),0.,1.);if(z<vZ)discard;}
 fade*=smoothstep(.25,1.1,vZ);dist=vec4(0.);vec2 u=vU;
 if(ty<2.5){vec2 w=(texture(tN,u*.45+vSd+vec2(0.,-t*.35)).gb-.5)*(ty<1.5?.07:.03);u+=w*smoothstep(0.,.2,min(min(u.x,1.-u.x),min(u.y,1.-u.y)));
  if(ty>.5&&vSd>.5)u.x=1.-u.x;
  vec3 s=ty<.5?fb(tBurst,fr,u):ty<1.5?fb(tFlame,mod(fr,63.),u):fb(tSmoke,fr,u);
  float e=pow(s.r,1.55);vec3 em=bb(clamp(e*1.25,0.,1.3))*vC.x*smoothstep(.015,.16,e)*(ty<.5?4.6:ty<1.5?6.:0.);
  vec3 blue=vec3(.05,.16,.9)*vC.w;em+=blue*smoothstep(.45,.95,e)*5.;
  float a=s.g*(ty<.5?.95:ty<1.5?.55:.85);
  vec3 sm=mix(vec3(.010,.013,.018),vec3(.115,.125,.145),s.b)*vC.z+vec3(1.4,.42,.10)*vC.y*(1.15-s.b)*(.35+s.g);
  if(ty<1.5)sm*=.5;
  o=vec4((em+sm*a)*al*fade,a*al*fade);
  if(ty<1.5)dist=vec4((texture(tN,u*.6+vec2(vSd,-t*.9)).gb-.5)*s.g*al*fade*.016,0.,0.);}
 else if(ty<3.5){vec2 q=vU*2.-1.;float g=max(0.,1.-abs(q.x))*max(0.,1.-q.y*q.y);g*=g;o=vec4(bb(clamp(fr,0.,1.25))*g*vC.x*9.*al*fade,0.);}
 else if(ty<4.5){float r=length(vU*2.-1.);float g=max(0.,1.-r);o=vec4(vC.rgb*g*g*al*fade,0.);}
 else if(ty<5.5){float r=length(vU*2.-1.);float g=smoothstep(1.,.2,r);o=vec4(0.);dist=vec4((texture(tN,vU*.7+vec2(vSd,-t*.7)).gb-.5)*g*al*fade*.022,0.,0.);}
 else if(ty<6.5){vec2 q=vU*2.-1.;float r=length(q);float n=texture(tN,vec2(atan(q.y,q.x)*.318,r*.3-fr*.02+vSd)).g;float w=smoothstep(1.,.88,r)*smoothstep(.45-.2*n,.95,r);
  o=vec4(bb(clamp(w*1.1,0.,1.2))*w*vC.x*5.*al*fade,0.);dist=vec4(q*w*al*.05*vC.y,0.,0.);}
 else{float r=length(vU*2.-1.);float g=smoothstep(1.,.5,r);o=vec4(mix(vec3(.02),vec3(3.,.6,.08)*vC.x,clamp(fr,0.,1.))*g*al*fade,g*al*fade);}
}`});
const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; fireScene.add(mesh);
const mk = () => pool.pop() || { p: new V3(), v: new V3(), c: [1, 0, 1, 0] };
const smokeScale = () => quality.level === 'low' ? .55 : 1;
export function add(type, p, v, o) {
  if (P.length >= MAX - 1) return null; const a = mk(); a.type = type; a.p.copy(p); v ? a.v.copy(v) : a.v.set(0, 0, 0);
  a.age = 0; a.life = 1; a.s0 = 1; a.s1 = 2; a.rot = rand(6.28); a.spin = rand(-.6, .6); a.drag = 1.5; a.buoy = 0; a.a = 1; a.sd = Math.random(); a.f0 = 0; a.f1 = 63; a.fin = .06; a.heat = 1; a.bounce = 0; a.turb = 0; a.c[0] = 1; a.c[1] = 0; a.c[2] = 1; a.c[3] = 0; a.fol = null;
  Object.assign(a, o); a.vol = type < 3 && a.a > .15 && Math.max(a.s0, a.s1) >= .6 && covers(p); a.rad = o.rad || 0; a.wait = 0; P.push(a); return a;
}
const _v = new V3(), _w = new V3();
const jit = (p, r) => _w.set(p.x + rand(-r, r), p.y + rand(-r, r), p.z + rand(-r, r));
export const fx = {
  count: () => P.length,
  puff(p, v, size, life = .7, bright = 1, blue = 0) { const a = add(T.BURST, p, v, { life: life * rand(.8, 1.2), s0: size * .45, s1: size * rand(1.1, 1.5), drag: 3.2, buoy: 2.6, f0: rand(1, 5), f1: rand(26, 36), spin: rand(-1.5, 1.5) }); if (a) { a.c[0] = bright; a.c[3] = blue; } return a; },
  flame(p, v, size, life = .55, bright = 1, blue = 0) { const s = Math.random() * 40; const a = add(T.FLAME, p, v, { life: life * rand(.8, 1.25), s0: size * .65, s1: size * 1.1, drag: 2.5, buoy: 3.2, f0: s, f1: s + life * 40, rot: 0, spin: 0, fin: .22, turb: 1.2 }); if (a) { a.c[0] = bright; a.c[3] = blue; a.c[2] = .6; } return a; },
  smoke(p, v, size, life = 2.5, al = .5, glow = 0, dark = 1) { if (Math.random() > smokeScale()) return; const a = add(T.SMOKE, p, v, { life: life * rand(.8, 1.3), s0: size * .5, s1: size * rand(1.7, 2.4), drag: 1.1, buoy: 1.1, a: al, f0: rand(6, 14), f1: 60, spin: rand(-.35, .35), fin: .16, turb: .9 }); if (a) { a.c[2] = dark; a.c[1] = glow; a.glow = glow; } return a; },
  sparks(p, n, speed, dir, size = .035, life = .9) { for (let i = 0; i < n; i++) { _v.set(rand(-1, 1), rand(-.4, 1), rand(-1, 1)).normalize().multiplyScalar(speed * rand(.25, 1)); if (dir) _v.addScaledVector(dir, speed * rand(.3, 1)); add(T.SPARK, p, _v, { life: life * rand(.4, 1.4), s0: size * rand(.6, 1.4), s1: size * .3, drag: 1.1, buoy: -8.5, bounce: .4, fin: .01, turb: 2 }); } },
  embers(p, r, n = 1, up = 2) { for (let i = 0; i < n; i++) add(T.SPARK, jit(p, r), _v.set(rand(-.8, .8), rand(.4, up), rand(-.8, .8)), { life: rand(1, 3), s0: rand(.018, .04), s1: .01, drag: .6, buoy: 1.1, fin: .1, turb: 4 }); },
  ash(p, r, n) { for (let i = 0; i < n; i++) { const a = add(T.ASH, jit(p, r), _v.set(rand(-1, 1), rand(.5, 2.5), rand(-1, 1)), { life: rand(1.5, 4), s0: rand(.02, .06), s1: .01, drag: 1.4, buoy: .5, turb: 3 }); } },
  haze(p, size, al = 1) { add(T.HAZE, p, _v.set(0, 1.2, 0), { life: .8, s0: size, s1: size * 1.5, a: al, fin: .3 }); },
  glow(p, size, r, g, b, life = .12, al = 1) { const a = add(T.GLOW, p, null, { life, s0: size, s1: size * .6, a: al, fin: 0 }); if (a) { a.c[0] = r; a.c[1] = g; a.c[2] = b; } return a; },
  ring(p, n, size, life = .4, b = 1, warp = 1) { const a = add(T.RING, p, n, { life, s0: size * .2, s1: size, drag: 0, fin: 0, still: 1, rot: 0 }); if (a) { a.c[0] = b; a.c[1] = warp; } },
  explosion(p, r = 3, k = 1) {
    fx.glow(p, r * 2.6, 3.4 * k, 1.4 * k, .4 * k, .13); fx.ring(p, _v.set(0, 1, 0).clone(), r * 4.2, .42, .55, 1.4);
    for (let i = 0; i < 9 + r * 2; i++) { _v.set(rand(-1, 1), rand(-.3, 1.2), rand(-1, 1)).normalize().multiplyScalar(r * rand(1, 3.4)); const q = fx.puff(jit(p, r * .18), _v, r * rand(.75, 1.25), rand(.8, 1.3), 1); if (q) q.rad = r * 2.2; }
    for (let i = 0; i < 9; i++) { _v.set(rand(-1, 1), rand(.1, 1), rand(-1, 1)).multiplyScalar(r * 1.3); const q = fx.smoke(jit(p, r * .4), _v, r * rand(.9, 1.5), rand(2.4, 4), .6, .9, .7); if (q?.vol) q.wait = rand(.22, .42); }
    fx.sparks(p, 26 + r * 10 | 0, 7 + r * 3, null, .05, 1.3); fx.haze(p, r * 2.2, 1.5); light(p, 11 * r * k, 6 + r * 4.5, .45);
  },
};
// ---------- fire lights: a small pool shared by whoever is brightest near the camera ----------
const NL = 7, lights = [], timed = []; let req = [];
for (let i = 0; i < NL; i++) { const l = new THREE.PointLight(new THREE.Color(1, .42, .13), 0, 14, 1.8); scene.add(l); lights.push({ l, k: null, i: 0 }); }
const WARM = new THREE.Color(1, .42, .13);
export function light(p, i, r = 10, life = 0, col = WARM) { if (life) timed.push({ p: p.clone(), i, r, life, age: 0, col }); else req.push({ p: p.clone(), i, r, col }); }
export const lamps = [];
function tickLights(dt) {
  for (let i = timed.length; i--;) { const t = timed[i]; t.age += dt; if (t.age > t.life) { timed.splice(i, 1); continue; } const k = 1 - t.age / t.life; req.push({ p: t.p, i: t.i * k * k, r: t.r, col: t.col }); }
  for (const l of lamps) req.push(l);
  const c = camera.position; for (const r of req) r.w = r.i / (18 + r.p.distanceToSquared(c)) * (r.lamp ? .55 : 1); req.sort((a, b) => b.w - a.w);
  const top = req.slice(0, NL), free = []; // merge: keep each slot on the nearest wanted source so lights don't pop
  const used = new Set(); for (const s of lights) { let best = -1, bd = 9; top.forEach((r, i) => { if (used.has(i)) return; const d = r.p.distanceToSquared(s.l.position); if (d < bd) { bd = d; best = i; } }); if (best >= 0 && s.l.intensity > .01) { used.add(best); s.r = top[best]; } else { s.r = null; free.push(s); } }
  top.forEach((r, i) => { if (!used.has(i)) { const s = free.pop(); if (s) { s.r = r; s.l.position.copy(r.p); } } });
  for (const s of lights) { const r = s.r; if (!r) { s.l.intensity *= Math.exp(-14 * dt); continue; } s.l.position.lerp(r.p, .7); const f = r.lamp ? 1 : .78 + .22 * Math.sin(time.t * 23 + r.p.x) * Math.sin(time.t * 37 + r.p.z * 3); s.l.intensity = lerp(s.l.intensity, Math.min(r.i, 95) * f, 1 - Math.exp(-22 * dt)); s.l.distance = r.r; s.l.color.copy(r.col); }
  req = [];
}
// ---------- persistent fires (burning ground) ----------
export const fires = [];
export function groundFire(p, r = .8, life = 5) { if (fires.length > 26) fires.splice(fires[0].life > 1e6 ? 1 : 0, 1); const f = { p: p.clone(), r, life, age: 0, e: Math.random() }; fires.push(f); return f; }
function tickFires(dt) {
  for (let i = fires.length; i--;) { const f = fires[i]; f.age += dt; if (f.age > f.life) { fires.splice(i, 1); continue; } const k = clamp((f.life - f.age) / 1.5) * clamp(f.age * 4 + .3); f.e += dt * 13 * f.r;
    while (f.e > 1) { f.e--; const a = rand(6.28), q = Math.sqrt(Math.random()) * f.r; _w.set(f.p.x + Math.cos(a) * q, f.p.y + .02, f.p.z + Math.sin(a) * q); fx.flame(_w, _v.set(0, rand(.3, 1), 0), rand(.7, 1.25) * (.5 + f.r * .5) * k, .6); if (Math.random() < .12) fx.smoke(_w.setY(f.p.y + 1), _v.set(0, 1.5, 0), .9, 2.4, .28 * k, .6, .6); if (Math.random() < .2) fx.embers(f.p, f.r * .5, 1, 3); }
    light(_w.copy(f.p).setY(f.p.y + .9), 5.5 * k * f.r, 9);
  }
}
// ---------- scorch decals ----------
const ND = 72; let di = 0;
const dgeo = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1)); const dA = new THREE.InstancedBufferAttribute(new Float32Array(ND * 4), 4); dgeo.setAttribute('aD', dA); dgeo.instanceCount = ND;
const dmat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: { tN: noiseTex, t: { value: 0 } }, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  vertexShader: 'attribute vec4 aD;varying vec2 u;varying vec4 d;void main(){u=uv*2.-1.;d=aD;gl_Position=projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec2 u;varying vec4 d;uniform sampler2D tN;uniform float t;void main(){float age=t-d.x;if(d.y<=0.||age<0.)discard;float r=length(u);vec3 n=texture2D(tN,u*.22+d.z).rgb;vec3 m=texture2D(tN,u*.6+d.z*3.).rgb;
 float k=1.-smoothstep(.35,.98,r+(n.g-.5)*.9);float out_=1.-smoothstep(d.y*.7,d.y,age);float a=k*.86*out_;
 float heat=exp(-age*.42)*d.w;float cr=smoothstep(.13,.0,abs(m.b-.5))*smoothstep(.3,.7,m.g)+smoothstep(.75,1.,k)*exp(-age*2.2)*.8;
 float fl=.7+.3*sin(t*5.+n.r*40.);vec3 e=vec3(5.,1.15,.12)*cr*heat*k*fl;gl_FragColor=vec4(vec3(.006)*a+e*out_,a);}` });
const dec = new THREE.InstancedMesh(dgeo, dmat, ND); dec.frustumCulled = false; dec.renderOrder = 2; noMirror(dec); scene.add(dec);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _z = new V3(0, 0, 1);
export function scorch(p, n, size, life = 22, heat = 1) { _q.setFromUnitVectors(_z, n).multiply(_q2.setFromAxisAngle(_z, rand(6.28))); _m.compose(_w.copy(p).addScaledVector(n, .012 + (di % 9) * .0006), _q, _v.set(size, size, 1)); dec.setMatrixAt(di, _m); dA.setXYZW(di, time.t, life, Math.random(), heat); dec.instanceMatrix.needsUpdate = dA.needsUpdate = true; di = (di + 1) % ND; }
// ---------- light shafts / ambience ----------
let amb = 0;
function ambience(dt) { amb += dt; if (amb > .12) { amb = 0; const c = camera.position, a = rand(6.28), r = rand(4, 26); _w.set(c.x + Math.cos(a) * r, rand(.3, 9), c.z + Math.sin(a) * r); if (Math.random() < .55) fx.embers(_w, 1, 1, 1.5); if (Math.random() < .3) { _w.y = rand(.2, 1.2); const s = add(T.SMOKE, _w, _v.set(rand(-.4, .4), .02, rand(-.4, .4)), { life: 7, s0: 5, s1: 9, a: .085, fin: .4, f0: 20, f1: 50, drag: .1, spin: .04 }); if (s) s.c[2] = 1.3; } } }

// Large fire and smoke becomes a source in the 3D fluid grid instead of a sprite; the simulation carries it from there
const _f = new V3(); function feed(a, dt) { const s = lerp(a.s0, a.s1, .5); if (a.type === T.SMOKE) splat(a.p, s * (a.wait ? .27 : .42), .02, a.a * (a.wait ? .8 : 1.15), 1, _f.copy(a.v).setY(a.v.y + .6)); else if (a.type === T.FLAME) splat(a.p, s * .42, Math.min(1.35, .7 + a.c[0] * .45), .02, .9, _f.copy(a.v).setY(a.v.y + 1.1)); else splat(a.p, s * (a.rad ? .52 : .33), Math.min(1.75, .55 + a.c[0] * .75), .03, .55, a.v, a.rad); }
const order = []; const _c = new V3();
export function tickFx(dt) {
  mat.uniforms.t.value = dmat.uniforms.t.value = time.t; ambience(dt); tickFires(dt);
  camera.getWorldDirection(_c); const cp = camera.position;
  const act = lights.filter(s => s.l.intensity > 1 && !(s.r && s.r.lamp));
  beginSplats();
  for (let i = P.length; i--;) {
    const a = P[i]; a.age += dt; if (a.vol && a.age > (a.wait || 0)) { feed(a, dt); if (a.age > (a.wait || 0) + (a.type === T.BURST ? .15 : .19)) a.age = a.life; } if (a.age >= a.life) { P[i] = P[P.length - 1]; P.pop(); pool.push(a); continue; }
    if (!a.still) { const k = Math.exp(-a.drag * dt); a.v.multiplyScalar(k); a.v.y += a.buoy * dt; if (a.turb) { const q = a.turb * dt * 4, s = a.sd * 40; a.v.x += Math.sin(time.t * 3.1 + a.p.y * 1.7 + s) * q; a.v.z += Math.cos(time.t * 2.7 + a.p.y * 1.9 + s * 1.3) * q; } a.p.addScaledVector(a.v, dt); }
    if (a.bounce && a.p.y < .02 && a.v.y < 0) { a.p.y = .02; a.v.y *= -a.bounce; a.v.x *= .6; a.v.z *= .6; }
    a.rot += a.spin * dt; a.z = (a.p.x - cp.x) * _c.x + (a.p.y - cp.y) * _c.y + (a.p.z - cp.z) * _c.z;
    if (a.type === T.SMOKE && act.length && (a.age * 30 | 0) % 3 === 0) { let g = 0; for (const s of act) { const d = s.l.position.distanceToSquared(a.p); g += s.l.intensity / (12 + d * 2.5); } a.c[1] = lerp(a.c[1], Math.min(1.1, g * .5), .3); }
  }
  P.sort((a, b) => b.z - a.z); const [A, B, C, D] = bufs.map(b => b.array); let n = 0;
  for (const a of P) {
    if (a.vol || a.z < .1) continue; const k = a.age / a.life, e = a.type === T.RING ? 1 - (1 - k) ** 3 : a.type < 3 ? Math.sqrt(k) : k, i = n * 4; n++;
    A[i] = a.p.x; A[i + 1] = a.p.y; A[i + 2] = a.p.z; A[i + 3] = lerp(a.s0, a.s1, e);
    B[i] = a.type; B[i + 1] = a.type === T.SPARK ? 1.2 * (1 - k * .75) : a.type === T.ASH ? 1 - k * 2 : lerp(a.f0, a.f1, k); B[i + 2] = a.rot;
    B[i + 3] = a.a * clamp(k / Math.max(a.fin, 1e-3)) * clamp((1 - k) / (a.type === T.BURST ? .15 : a.type === T.SMOKE ? .6 : .45));
    C[i] = a.c[0]; C[i + 1] = a.c[1]; C[i + 2] = a.c[2]; C[i + 3] = a.c[3]; D[i] = a.v.x; D[i + 1] = a.v.y; D[i + 2] = a.v.z; D[i + 3] = a.sd;
  }
  for (const b of bufs) { b.clearUpdateRanges(); b.addUpdateRange(0, n * 4); b.needsUpdate = true; } geo.instanceCount = n; mesh.visible = n > 0; tickLights(dt);
}
