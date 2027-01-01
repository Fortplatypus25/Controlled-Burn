// Fire he takes in: tongues that leave the flames, wind round each other and run into his palms. Each is a ribbon that always faces the camera.
import * as THREE from 'three';
import { T, add, light } from './fx.js'; import { V3, rand, quality, fireScene, fireU, noiseTex, camera, sealed } from './core.js'; import { blazeU } from './blaze.js';
const NS = 16, NP = 24, LEN = .46, S = [], a = new V3(), b = new V3(), e = new V3(), q = new V3(), v = new V3(), w = new V3(), { sin, cos, min, max, sqrt, PI } = Math;
const pos = new THREE.BufferAttribute(new Float32Array(NS * NP * 6), 3), inf = new THREE.BufferAttribute(new Float32Array(NS * NP * 8), 4), geo = new THREE.BufferGeometry(), ix = []; for (const t of [pos, inf]) t.setUsage(THREE.DynamicDrawUsage);
for (let i = 0; i < NS; i++) for (let j = 0; j < NP - 1; j++) { const k = (i * NP + j) * 2; ix.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); } geo.setIndex(ix); geo.setAttribute('position', pos); geo.setAttribute('aI', inf);
const mat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...fireU, tN: noiseTex, T: blazeU.T }, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
  vertexShader: `precision highp float;uniform mat4 viewMatrix,projectionMatrix;in vec3 position;in vec4 aI;out vec4 vI;out float vZ;void main(){vec4 v=viewMatrix*vec4(position,1.);vZ=-v.z;vI=aI;gl_Position=projectionMatrix*v;}`,
  fragmentShader: sealed(`precision highp float;precision highp sampler2D;layout(location=0) out vec4 o;layout(location=1) out vec4 dist;uniform sampler2D tN,tDepth;uniform vec2 res;uniform float near,far,soft,T;in vec4 vI;in float vZ;
vec3 bb(float h){return vec3(1.,.40,.10)*vec3(pow(h,1.05),pow(h,1.75),pow(h,3.6));}
void main(){float f=smoothstep(.25,.9,vZ);if(soft>.5){float d=texture(tDepth,gl_FragCoord.xy/res).r;float z=near*far/(far-d*(far-near));if(z<vZ)discard;f*=clamp((z-vZ)/.25,0.,1.);}
 float x=vI.x,y=vI.y,s=vI.z,wob=(texture(tN,vec2(x*.8-T*1.1+s*5.,s)).g-.5)*.9*(1.-x*.5);y=(y+wob)/(1.-abs(wob)*.5);
 float n=texture(tN,vec2(x*1.9-T*1.7+s*7.,y*.20+s*3.)).r*.62+texture(tN,vec2(x*5.2-T*3.3-s*9.,y*.46+s)).r*.38;
 float body=max(0.,1.-y*y),env=smoothstep(0.,.62,x)*smoothstep(1.,.90,x);float h=clamp(body*env*1.62-(1.-n)*(1.62-.30*x),0.,1.05);
 vec3 em=bb(h)*smoothstep(.01,.14,h)*3.1*vI.w;float al=clamp(h*1.2,0.,.5)*f;o=vec4(em*f,al);dist=vec4((texture(tN,vec2(x,y*.3)+T*.4).gb-.5)*h*f*.01,0.,0.);}`, 'dist') });
const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 2; fireScene.add(mesh);
/** place of a strand at 0..1 of its way */
function at(s, H, u, o) {
  const k = u * u * (1.7 - .7 * u), bow = sin(PI * k), D = s.D, g = s.tw + u * s.turn; o.lerpVectors(s.o, H, k); w.subVectors(H, s.o).normalize(); v.set(-w.z, 0, w.x);
  const x = bow * (s.side * D * .10 + cos(g) * .26), y = bow * (s.lift * D * .07 + sin(g) * .26); o.x += v.x * x; o.z += v.z * x; o.y += y; return k;
}
/** P hero, from(out) gives a place in the flames, or null once he lets go: what is under way still arrives */
export function pull(P, dt, from) {
  const want = from ? quality.level === 'low' ? 10 : NS : 0; if (S.length < want && Math.random() < dt * 30) S.push({ o: new V3(), u: 9 }); if (!S.length) { mesh.visible = false; return; }
  for (let i = S.length; i--;) {
    const s = S[i]; if (s.u >= 1 + LEN) { if (!from || S.length > want) { S[i] = S[S.length - 1]; S.pop(); continue; } from(s.o); s.u = 0; s.h = Math.random() < .5 ? 0 : 1; s.side = rand(-1, 1); s.lift = rand(.3, 1.3); s.tw = rand(6.28); s.turn = rand(-8, 8); s.size = rand(.8, 1.3); s.sd = Math.random(); P.hand(s.h, b); s.D = s.o.distanceTo(b); s.sp = 1 / (.36 + s.D * .036) * rand(.85, 1.15); }
    const u0 = s.u; s.u += dt * s.sp; P.hand(s.h, b);
    if (s.u >= 1) { if (Math.random() < dt * 16) { const f = Math.random() * 40, r = add(T.FLAME, b, q.set(rand(-.4, .4), rand(.1, .5), rand(-.4, .4)), { life: rand(.16, .26), s0: .15, s1: .24, drag: 2, buoy: 2, f0: f, f1: f + 9, rot: 0, spin: 0, fin: .2, a: .8 }); if (r) r.c[2] = .4; } }
    else if (Math.random() < dt * 9) { at(s, b, u0, a); at(s, b, min(1, s.u), e); add(T.SPARK, e, q.subVectors(e, a).multiplyScalar(.7 / max(dt, 1e-3)), { life: rand(.25, .5), s0: .02, s1: .01, drag: .8, buoy: 1, turb: 2 }); }
  }
  const X = pos.array, I = inf.array, C = camera.position; let n = 0;
  for (const s of S) {
    P.hand(s.h, b); let px = 0, py = 0, pz = 0;
    for (let j = 0; j < NP; j++) {
      const x = j / (NP - 1), u = s.u - LEN * (1 - x), k = at(s, b, max(0, min(1, u)), e), i = (n * NP + j) * 2; if (!j) { at(s, b, max(0, min(.99, u)) + .01, a); px = a.x - e.x; py = a.y - e.y; pz = a.z - e.z; } else if (e.distanceToSquared(a) > 1e-7) { px = e.x - a.x; py = e.y - a.y; pz = e.z - a.z; }
      a.copy(e); q.set(px, py, pz).cross(w.copy(e).sub(C)).normalize(); const r = s.size * (.40 - .29 * k) * sqrt(max(0, sin(PI * min(1, .04 + x * .96) ** .8)));
      X[i * 3] = e.x + q.x * r; X[i * 3 + 1] = e.y + q.y * r; X[i * 3 + 2] = e.z + q.z * r; X[i * 3 + 3] = e.x - q.x * r; X[i * 3 + 4] = e.y - q.y * r; X[i * 3 + 5] = e.z - q.z * r;
      const on = u < 0 || u > 1 ? 0 : .75 + .5 * k; I[i * 4] = I[i * 4 + 4] = x; I[i * 4 + 1] = -1; I[i * 4 + 5] = 1; I[i * 4 + 2] = I[i * 4 + 6] = s.sd; I[i * 4 + 3] = I[i * 4 + 7] = on;
    }
    n++;
  }
  geo.setDrawRange(0, n * (NP - 1) * 6); pos.needsUpdate = inf.needsUpdate = true; mesh.visible = n > 0;
  for (let i = 0; i < 2; i++) { P.hand(i, b); light(b, 4 + 3 * Math.random(), 4); }
}
export const letGo = () => { S.length = 0; mesh.visible = false; };
