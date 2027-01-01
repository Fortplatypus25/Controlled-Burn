// Big fires, drawn by the graphics card alone: tongues of flame and columns of smoke whose whole life is worked out in the vertex shader from the moment they were lit.
// The processor only writes a few numbers when a flame starts or goes out, so a field, a barn and four houses can burn at the same time.
import { hypot } from './num.js';
import * as THREE from 'three';
import { fireScene, fireU, noiseTex, shared, AIR, V3, clamp, quality, camera, sealed, SMOKELIGHT } from './core.js';
import { flip } from './fx.js'; import { vol } from './volume.js'; import { wind } from './plants.js';
const U = v => ({ value: v });
export const blazeU = { T: U(0), uWind: U(new THREE.Vector2(1, .4)), uVo: U(new THREE.Vector4(0, 0, 0, 0)), uVs: U(new THREE.Vector4(1, 1, 1, 1)), uLod: U(1) };
const HEAD = `precision highp float;precision highp int;uniform mat4 viewMatrix,projectionMatrix;uniform vec3 cameraPosition;uniform float T,uLod;uniform vec2 uWind;uniform vec4 uVo,uVs;`;
const FRAG = `precision highp float;precision highp sampler2D;layout(location=0) out vec4 o;layout(location=1) out vec4 dist;uniform sampler2D tFlame,tSmoke,tN,tDepth;uniform vec2 res;uniform float near,far,soft,T;
vec3 fb(sampler2D s,float f,vec2 u){f=clamp(f,0.,63.);float a=floor(f);float b=min(a+1.,63.);vec2 e=clamp(u,.004,.996);
 vec2 A=(vec2(mod(a,8.),7.-floor(a/8.))+e)/8.,B=(vec2(mod(b,8.),7.-floor(b/8.))+e)/8.;return mix(textureLod(s,A,0.).rgb,textureLod(s,B,0.).rgb,f-a);}
vec3 bb(float h){return vec3(1.,.40,.10)*vec3(pow(h,1.05),pow(h,1.75),pow(h,3.6));}
float behind(float vz,float w){if(soft<.5)return 1.;float d=texture(tDepth,gl_FragCoord.xy/res).r;float z=near*far/(far-d*(far-near));if(z<vz)discard;return clamp((z-vz)/w,0.,1.);}\n`;
const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
const mat = (vs, fs, u) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide, uniforms: { ...fireU, ...flip, tN: noiseTex, ...shared, ...blazeU, ...u }, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation, vertexShader: HEAD + AIR + vs, fragmentShader: sealed(FRAG + fs, 'dist') });
// ---------- flames ----------
const NF = 4096, fg = quad(), aA = new THREE.InstancedBufferAttribute(new Float32Array(NF * 4), 4), aB = new THREE.InstancedBufferAttribute(new Float32Array(NF * 4).fill(-1e4), 4), aC = new THREE.InstancedBufferAttribute(new Float32Array(NF * 4), 4);
for (const [n, a] of [['aA', aA], ['aB', aB], ['aC', aC]]) { a.setUsage(THREE.DynamicDrawUsage); fg.setAttribute(n, a); } fg.instanceCount = 0;
// aA: x y z height | aB: lit at, burns for, seed, order (0 always drawn, 1 middle, 2 only close by) | aC: width, how far it lies down sideways x and z, brightness
const fm = mat(`in vec3 position;in vec4 aA,aB,aC;out vec2 vU;out vec3 vK;out vec4 vA;out float vZ;flat out float vS,vF;
void main(){vF=step(aC.w,0.);float age=T-aB.x,k=smoothstep(0.,1.1,age)*(1.-smoothstep(aB.y-2.2,aB.y,age));vec3 w=aA.xyz,c=cameraPosition-w;float d=length(c);float ord=aB.w,far1=smoothstep(26.*uLod,40.*uLod,d),far2=smoothstep(80.*uLod,120.*uLod,d);
 float keep=ord<.5?1.:ord<1.5?1.-far2:1.-far1;float s=ord<.5?1.+.22*far1+.45*far2:1.+.22*far1;vec3 q=(w+vec3(0.,aA.w*.4,0.)-uVo.xyz)/uVs.xyz;float inv=uVo.w*step(0.,min(q.x,min(q.y,q.z)))*step(max(q.x,max(q.y,q.z)),1.);vec2 e=min(q.xz,1.-q.xz);inv*=smoothstep(0.,.12,min(e.x,e.y));
 float sd=aB.z;k*=keep*(.80+.20*sin(T*(5.+sd*5.)+sd*50.)+.10*sin(T*13.+sd*91.));if(k<.03){gl_Position=vec4(2.,2.,2.,1.);return;}
 float h=aA.w*k*s;vec2 lean=aC.yz+uWind*(.20+.16*sin(T*1.7+w.x*.2+w.z*.13+sd*2.));vec3 up=normalize(vec3(lean.x,1.,lean.y)),dir=c/d;vec3 cu=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);up=normalize(mix(up,cu,smoothstep(.62,.96,abs(dir.y))));vec3 rt=normalize(cross(up,dir));
 w+=rt*position.x*aC.x*s*min(1.,.18+k)+up*(position.y-.07)*h*1.28;vec4 v=viewMatrix*vec4(w,1.);vZ=-v.z;vU=vec2(sd>.5?1.-position.x-.5:position.x+.5,position.y);vK=vec3(fract(T*(.52+.16*sd)+sd*7.)*63.,abs(aC.w)*(1.-.72*inv),k);vec4 a=airAt(cameraPosition,w-cameraPosition);vA=vec4(a.rgb,a.a);vS=sd;gl_Position=projectionMatrix*v;}`,
  `in vec2 vU;in vec3 vK;in vec4 vA;in float vZ;flat in float vS,vF;
void main(){float fade=behind(vZ,.55)*smoothstep(.35,1.4,vZ);if(vF>.5){float q=(vU.x-.5)*2.;fade*=smoothstep(.02,.26,vU.y-q*q*.42+(texture(tN,vec2(vU.x*.7+vS,T*.5)).r-.5)*.16);}vec2 u=vU;vec2 w=(texture(tN,vec2(u.x*.5+vS*3.,u.y*.4-T*.42)).gb-.5)*vec2(.16,.07)*smoothstep(0.,.35,u.y);u+=w*smoothstep(0.,.15,min(u.x,1.-u.x));u.x=(u.x-.5)*.62+.5;
 vec3 s=fb(tFlame,vK.x,u);float e=pow(s.r,1.35);e*=.75+.6*texture(tN,vec2(vU.x*.8+vS,vU.y*.5-T*.8)).r;vec3 em=bb(clamp(e*1.32,0.,1.25))*smoothstep(.015,.13,e)*5.4*vK.y;float a=s.g*.42;vec3 sm=mix(vec3(.010,.011,.013),vec3(.10,.09,.08),s.b)*.5+vec3(.7,.2,.04)*e;
 float edge=smoothstep(0.,.10,vU.x)*smoothstep(1.,.90,vU.x)*smoothstep(1.,.90,vU.y);fade*=edge;float al=a*fade;o=vec4((em*fade+sm*al)*(1.-vA.a)+vA.rgb*vA.a*al,al);dist=vec4((texture(tN,vU*.6+vec2(vS,-T*.9)).gb-.5)*s.g*fade*.012/(1.+vZ*.04),0.,0.);}`);
const flames = new THREE.Mesh(fg, fm); flames.frustumCulled = false; flames.renderOrder = 1; fireScene.add(flames);
const until = new Float32Array(NF).fill(-1e9), own = new Uint32Array(NF); let next = 0, top = 0, lo = 1e9, hi = -1, clock = 0;
const mark = i => { lo = Math.min(lo, i); hi = Math.max(hi, i); };
/** lights a tongue of flame: place, height, width, seconds. o: {lx, lz lean, k brightness, order, at start later, air: it hangs free, not on the ground}. Returns a handle for douse() */
export function flame(x, y, z, h, w, dur, o = {}) {
  let i = -1; for (let q = 0; q < 220; q++) { const j = (next + q) % NF; if (until[j] < clock) { i = j; break; } } if (i < 0) return 0; next = (i + 1) % NF; const A = aA.array, B = aB.array, C = aC.array, k = i * 4, t0 = clock + (o.at || 0);
  A[k] = x; A[k + 1] = y; A[k + 2] = z; A[k + 3] = h; B[k] = t0; B[k + 1] = dur; B[k + 2] = Math.random(); B[k + 3] = o.order || 0; C[k] = w; C[k + 1] = o.lx || 0; C[k + 2] = o.lz || 0; C[k + 3] = (o.k ?? 1) * (o.air ? -1 : 1); until[i] = t0 + dur; mark(i); top = Math.max(top, i + 1); own[i] = (own[i] + 1) & 0x7ffff; return (own[i] * NF + i) + 1;
}
/** puts a flame out within s seconds */
export function douse(id, s = 1.2) { if (!id) return; const i = (id - 1) % NF, u = Math.floor((id - 1) / NF); if (own[i] !== u || until[i] < clock) return; const k = i * 4, age = clock - aB.array[k], d = Math.max(age + s, 1.2); if (d < aB.array[k + 1]) { aB.array[k + 1] = d; until[i] = aB.array[k] + d; mark(i); } }
// ---------- smoke columns ----------
const NP = 40, PF = 44, P0 = [], P1 = [], P2 = []; for (let i = 0; i < NP; i++) { P0.push(new THREE.Vector4()); P1.push(new THREE.Vector4()); P2.push(new THREE.Vector4()); }
const sg = quad(); sg.instanceCount = 0; const sm = mat(`in vec3 position;uniform vec4 P0[${NP}],P1[${NP}],P2[${NP}];out vec2 vU;out vec4 vD,vA;out vec3 vL,vG;out float vZ;flat out float vS;
float h1(float n){return fract(sin(n*12.9898+4.1)*43758.5453);}
void main(){int p=gl_InstanceID/${PF},i=gl_InstanceID-p*${PF};vec4 a=P0[p],b=P1[p],c=P2[p];float life=c.z,x=T/life+float(i)/${PF}.,cy=floor(x),f=x-cy,born=T-f*life,r=h1(float(i)*3.7+cy*7.1+float(p)*17.),r2=h1(r*91.+3.);
 float on=smoothstep(c.x-.01,c.x+1.5,born)*(1.-smoothstep(c.y-1.,c.y+.01,born));float al=smoothstep(0.,.018,f)*(1.-smoothstep(.40,1.,f))*b.x*on;if(al<.004){gl_Position=vec4(2.,2.,2.,1.);return;}
 float H=b.w,sec=f*life;vec3 w=a.xyz+vec3((r-.5)*a.w*1.1,H*(1.-exp(-2.1*f*(.35+.65*smoothstep(0.,.14,f)))),(r2-.5)*a.w*1.1);w.xz+=uWind*sec*(.55+1.5*f)*c.w+vec2(sin(T*.13+w.y*.09+float(p)),cos(T*.11+w.y*.07+float(p)*2.))*f*f*H*.10+(vec2(r2,r)-.5)*f*H*.22;
 float s=a.w*(1.0+.6*r)+H*.30*pow(f,.8);vec3 d=w-cameraPosition;float an=(r-.5)*2.4+f*(r2-.5)*1.4,co=cos(an),si=sin(an);vec2 q=position.xy-vec2(0.,.5);q=vec2(co*q.x-si*q.y,si*q.x+co*q.y);vec4 v=viewMatrix*vec4(w,1.);v.xy+=q*s*1.7;vZ=-v.z;vU=position.xy+vec2(.5,0.);if(r>.5)vU.x=1.-vU.x;
 float dl=length(d);vD=vec4(4.+f*42.+r2*5.,al*smoothstep(.6,3.5,dl/max(s,.5))*smoothstep(5.,15.,dl)*mix(.42,1.,smoothstep(12.,70.,dl)) /* close by one sees through it, and never stands in the dark */,b.y,mix(.60,.84,f));vG=vec3(1.5,.40,.06)*b.z*exp(-f*16.)*(.8+.2*sin(T*9.+r*30.));vL=vec3(si,co,0.);vA=airAt(cameraPosition,d);vS=r;gl_Position=projectionMatrix*v;}`,
  `${SMOKELIGHT}uniform vec3 uSun;uniform mat4 viewMatrix;in vec2 vU;in vec4 vD,vA;in vec3 vL,vG;in float vZ;flat in float vS;
void main(){vec2 u=(vU-.5)*vD.w+vec2(.5,.52);u+=(texture(tN,vU*.42+vec2(vS,-T*.05)).gb-.5)*.11;vec3 s=fb(tSmoke,vD.x,u);float fine=texture(tN,vU*1.3+vec2(vS*3.,-T*.07)).r;float edge=smoothstep(0.,.16,vU.x)*smoothstep(1.,.84,vU.x)*smoothstep(0.,.16,vU.y)*smoothstep(1.,.84,vU.y);float a=clamp(s.g*1.9-.34*(1.-fine),0.,1.)*vD.y*edge*behind(vZ,2.6);if(a<.003)discard;
 vec2 q=vU*2.-1.;q.x*=vS>.5?-1.:1.;q=vec2(vL.y*q.x-vL.x*q.y,vL.x*q.x+vL.y*q.y);vec3 n=normalize(vec3(q,sqrt(max(.05,1.-dot(q,q))))),l=normalize((viewMatrix*vec4(uSun,0.)).xyz);float open=min(1.,(.34+.90*s.b)*(.70+.5*fine));
 vec3 al=mix(vec3(.66,.63,.59),vec3(.060,.056,.053),vD.z);vec3 c=al*smokeLight(n,vec3(0.,0.,-1.),l,open)*1.15+vG*(1.2-s.b)*(.4+s.g);o=vec4(mix(c,vA.rgb,vA.a)*a,a);dist=vec4(0.);}`, { P0: U(P0), P1: U(P1), P2: U(P2) });
const smokes = new THREE.Mesh(sg, sm); smokes.frustumCulled = false; smokes.renderOrder = 0; fireScene.add(smokes);
/** all columns of smoke; the nearest and thickest are drawn */
export const plumes = new Set();
/** r: width at the foot, H: how high it climbs, dens 0..1, dark 0..1, glow: fire under it. Change the fields as the fire grows; end(p) lets it drift off */
export function plume(p, o) { const q = { p: p.clone(), r: 1.4, H: 40, dens: .5, dark: .6, glow: 0, life: 16, wind: 1, t0: clock - (o.old || 0), t1: 1e9, ...o }; plumes.add(q); return q; }
export const endPlume = q => { if (q) q.t1 = Math.min(q.t1, clock); };
const order = [];
/** once a frame, before anything lights a flame */
export function tickBlaze(t) {
  clock = t; blazeU.T.value = t; blazeU.uWind.value.set(wind.x, wind.z).multiplyScalar(wind.k * 1.15); blazeU.uLod.value = quality.level === 'low' ? .55 : quality.level === 'ultra' ? 1.5 : 1; const on = vol.on && vol.ready; blazeU.uVo.value.set(vol.min.x, vol.min.y - 1, vol.min.z, on ? 1 : 0); if (on) blazeU.uVs.value.set(vol.size.x, vol.size.y + 1, vol.size.z, 1);
}
/** once a frame, after everything has been lit: hands the changes to the graphics card */
export function drawBlaze() {
  if (hi >= 0) { for (const a of [aA, aB, aC]) { a.addUpdateRange(lo * 4, (hi - lo + 1) * 4); a.needsUpdate = true; } lo = 1e9; hi = -1; } while (top > 0 && until[top - 1] < clock) top--; fg.instanceCount = top; flames.visible = top > 0;
  order.length = 0; const c = camera.position; for (const q of plumes) { if (clock > q.t1 + q.life) { plumes.delete(q); continue; } const d = hypot(q.p.x - c.x, q.p.z - c.z); if (d > (q.reach || 1900)) continue; q.w = q.H * (.3 + q.dens) / (d + 30); order.push(q); } order.sort((a, b) => b.w - a.w); const n = Math.min(order.length, quality.level === 'low' ? 18 : NP); order.length = n; order.sort((a, b) => (b.p.x - c.x) ** 2 + (b.p.z - c.z) ** 2 - (a.p.x - c.x) ** 2 - (a.p.z - c.z) ** 2);
  for (let i = 0; i < n; i++) { const q = order[i]; P0[i].set(q.p.x, q.p.y, q.p.z, q.r); P1[i].set(q.dens, q.dark, q.glow, q.H); P2[i].set(q.t0, q.t1, q.life, q.wind); } sg.instanceCount = n * PF;  smokes.visible = n > 0;
}
for (const a of [aA, aB, aC]) a.onUploadCallback = () => a.clearUpdateRanges();
export const blazeInfo = () => ({ flames: until.reduce((n, u) => n + (u > clock ? 1 : 0), 0), top, plumes: order.length }); void V3; void clamp;
