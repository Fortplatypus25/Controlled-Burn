// Real-time volumetric fire and smoke.
// A 3D fluid grid (velocity, pressure, heat, smoke) is solved on the GPU every frame, follows the player, collides with
// buildings, and is ray-marched with self-shadowing and light from the flames. The grid's horizontal slices are tiled in a 2D atlas.
import * as THREE from 'three';
import { renderer, camera, noiseTex, clamp, V3, time, shared, SANE, SMOKELIGHT } from './core.js'; import { solids, heightAt } from './land.js'; import { maps, HGLSL } from './terrain.js'; import { wind } from './plants.js';
const TIERS = { low: { n: [64, 32, 64], c: [8, 4], cell: .30, it: 6, steps: 26 }, high: { n: [112, 48, 112], c: [8, 6], cell: .20, it: 9, steps: 44 }, ultra: { n: [144, 64, 144], c: [8, 8], cell: .17, it: 14, steps: 72 } };
export const vol = { on: true, tier: 'high', ready: false, min: new V3(), size: new V3(), stepsDone: 0 };
let T, N, rt = {}, M = {}, noise3, frame = 0, lastKey = '', beat = 0, idle = 0; const org = [0, 0, 0], shift = new V3();
const U = v => ({ value: v }), HF = THREE.HalfFloatType;
const quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))); quad.frustumCulled = false; const qs = new THREE.Scene(); qs.add(quad); const qc = new THREE.Camera();
// ---- splats: one quad per grid slice touched ----
const MAXQ = 5200, sg = new THREE.InstancedBufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); sg.setIndex([0, 1, 2, 0, 2, 3]); const sa = ['a0', 'a1', 'a2'].map(n => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAXQ * 4), 4); a.setUsage(THREE.DynamicDrawUsage); sg.setAttribute(n, a); return a; }); const smesh = new THREE.Mesh(sg); smesh.frustumCulled = false; const ss = new THREE.Scene(); ss.add(smesh); let nq = 0;
const GLSL = () => `precision highp float;precision highp sampler2D;
${SANE}vec4 ok(vec4 c){return broken(c)?vec4(0.):c;}
const vec3 N=vec3(${N.join('.,')}.);const vec2 C=vec2(${T.c.join('.,')}.);
vec2 A(vec2 q,float y){return (vec2(mod(y,C.x),floor(y/C.x))*N.xz+q)/(C*N.xz);}
vec4 S(sampler2D t,vec3 p){float y=clamp(p.y-.5,0.,N.y-1.);float a=floor(y);vec2 q=clamp(p.xz,vec2(.5),N.xz-.5);return mix(textureLod(t,A(q,a),0.),textureLod(t,A(q,min(a+1.,N.y-1.)),0.),y-a);}
vec4 F(sampler2D t,vec3 p){vec3 c=clamp(p,vec3(.5),N-.5);return textureLod(t,A(c.xz,c.y-.5),0.);}
`;
const cellPos = 'vec2 tl=floor(gl_FragCoord.xy/N.xz);vec3 p=vec3(gl_FragCoord.x-tl.x*N.x,tl.y*C.x+tl.x+.5,gl_FragCoord.y-tl.y*N.z);\n';
const raw = (fs, u, extra = {}) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: u, depthTest: false, depthWrite: false, vertexShader: 'precision highp float;in vec3 position;out vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: GLSL() + fs, ...extra });
function build() {
  T = TIERS[vol.tier]; N = T.n; for (const k in rt) rt[k].dispose(); for (const k in M) M[k].dispose(); rt = {}; M = {};
  const w = N[0] * T.c[0], h = N[2] * T.c[1], mk = (f = THREE.RGBAFormat, filt = THREE.LinearFilter) => new THREE.WebGLRenderTarget(w, h, { type: HF, format: f, minFilter: filt, magFilter: filt, depthBuffer: false, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
  for (const k of ['v0', 'v1', 'd0', 'd1', 'curl', 'l0', 'l1']) rt[k] = mk(); for (const k of ['p0', 'p1', 'div', 'sol']) rt[k] = mk(THREE.RGBAFormat, k === 'sol' ? THREE.NearestFilter : THREE.LinearFilter);
  vol.size.set(N[0], N[1], N[2]).multiplyScalar(T.cell); const com = { tV: U(null), tD: U(null), tP: U(null), tS: U(null), tC: U(null), tDiv: U(null), tL: U(null), dt: U(0), sh: U(new V3()), t: U(0), org: U(new V3()), cell: U(T.cell), wd: U(new THREE.Vector2()) }; const u = o => Object.assign({}, com, o); M.com = { dispose() { }, u: com };
  // what is solid: the ground, walls and roofs in any direction, trunks and tanks
  M.sol = raw(`precision highp int;${HGLSL}uniform vec3 org;uniform float cell;uniform vec4 lo[64],hi[64],tn[64];uniform int nb;out vec4 o;void main(){${cellPos}vec3 w=org+p*cell;float s=w.y<hLin(w.xz)?1.:0.;
   for(int i=0;i<64;i++){if(i>=nb||s>.5)break;vec4 L=lo[i],H=hi[i],t=tn[i];vec2 d=w.xz-L.xy;vec2 q=vec2(d.x*t.x-d.y*t.y,d.x*t.y+d.y*t.x);if(t.z>1.5){if(dot(d,d)<L.z*L.z&&w.y>H.x&&w.y<H.y)s=1.;continue;}
    vec2 a=abs(q);if(a.x>L.z||a.y>L.w)continue;float top=H.y;if(t.z>.5)top=mix(H.y,H.z,t.w>.5?a.y/L.w:a.x/L.z);if(w.y>(t.z>.5?top-max(.35,cell*1.2):H.x)&&w.y<top)s=1.;}o=vec4(s);}`, u({ tH: maps.tH, lo: U(Array.from({ length: 64 }, () => new THREE.Vector4())), hi: U(Array.from({ length: 64 }, () => new THREE.Vector4())), tn: U(Array.from({ length: 64 }, () => new THREE.Vector4())), nb: U(0) }));
  M.curl = raw(`uniform sampler2D tV;out vec4 o;void main(){${cellPos}vec3 e=vec3(1.,0.,0.);vec3 a=F(tV,p+e.xyy).xyz-F(tV,p-e.xyy).xyz,b=F(tV,p+e.yxy).xyz-F(tV,p-e.yxy).xyz,c=F(tV,p+e.yyx).xyz-F(tV,p-e.yyx).xyz;vec3 w=.5*vec3(b.z-c.y,c.x-a.z,a.y-b.x);o=ok(vec4(w,length(w)));}`, u({}));
  // self-advection, buoyancy, vorticity confinement, turbulence
  M.vel = raw(`uniform sampler2D tV,tD,tS,tC;uniform float dt,t;uniform vec2 wd;uniform vec3 sh,org;out vec4 o;void main(){${cellPos}
   if(F(tS,p).r>.5){o=vec4(0.);return;}vec3 q=p+sh;vec3 v=S(tV,q).xyz;vec3 b=q-dt*v;v=S(tV,b).xyz;vec4 d=S(tD,b);
   vec3 e=vec3(1.,0.,0.);vec3 g=vec3(F(tC,q+e.xyy).w-F(tC,q-e.xyy).w,F(tC,q+e.yxy).w-F(tC,q-e.yxy).w,F(tC,q+e.yyx).w-F(tC,q-e.yyx).w);
   v+=dt*cross(g/(length(g)+.4),F(tC,q).xyz)*(9.+10.*min(d.r,1.));
   vec3 w=org+p*${T.cell.toFixed(3)};float a=min(1.,d.r*1.6+d.g*.5);v+=dt*a*${(2.2 / T.cell).toFixed(2)}*vec3(sin(w.y*2.6-t*6.1+w.z*1.9),0.,cos(w.y*2.3-t*5.3+w.x*2.1));
   v.xz+=dt*wd*min(1.,d.g*1.3+d.r*.4);v.y+=dt*(d.r*${(11 / T.cell).toFixed(1)}-d.g*${(.35 / T.cell).toFixed(2)});v*=exp(-dt*(.55+1.4*(1.-a)));
   vec3 k=step(vec3(1.5),p)*step(p,N-1.5);if(k.x*k.z<.5||p.y>N.y-1.5)v*=.6;if(any(lessThan(b,vec3(-1.)))||any(greaterThan(b,N+1.)))v=vec3(0.);
   o=ok(vec4(clamp(v,-190.,190.),0.));}`, u({}));
  M.div = raw(`uniform sampler2D tV,tS,tD;out vec4 o;vec3 V(vec3 q,vec3 c){return F(tS,q).r>.5||q.y<0.?vec3(0.):F(tV,q).xyz;}void main(){${cellPos}vec3 e=vec3(1.,0.,0.);float d=.5*(V(p+e.xyy,p).x-V(p-e.xyy,p).x+V(p+e.yxy,p).y-V(p-e.yxy,p).y+V(p+e.yyx,p).z-V(p-e.yyx,p).z);
   float T=F(tD,p).r;d-=max(0.,T-1.15)*5.;o=ok(vec4(clamp(d,-400.,400.)));}`, u({})); // burning gas expands
  M.jac = raw(`uniform sampler2D tP,tDiv,tS;out vec4 o;void main(){${cellPos}vec3 e=vec3(1.,0.,0.);float c=F(tP,p).r,s=0.;
   #define G(q) (F(tS,q).r>.5?c:F(tP,q).r)
   s=G(p+e.xyy)+G(p-e.xyy)+G(p+e.yyx)+G(p-e.yyx)+(p.y>N.y-1.?0.:G(p+e.yxy))+(p.y<1.?c:G(p-e.yxy));o=ok(vec4(clamp((s-F(tDiv,p).r)/6.,-8e3,8e3)));}`, u({}));
  M.move = raw(`uniform sampler2D tP;uniform vec3 sh;out vec4 o;void main(){${cellPos}vec3 q=p+sh;o=any(lessThan(q,vec3(0.)))||any(greaterThan(q,N))?vec4(0.):ok(F(tP,q))*.96;}`, u({}));
  M.proj = raw(`uniform sampler2D tP,tV,tS;out vec4 o;void main(){${cellPos}if(F(tS,p).r>.5){o=vec4(0.);return;}vec3 e=vec3(1.,0.,0.);float c=F(tP,p).r;
   #define G(q) (F(tS,q).r>.5?c:F(tP,q).r)
   vec3 v=F(tV,p).xyz-.5*vec3(G(p+e.xyy)-G(p-e.xyy),G(p+e.yxy)-G(p-e.yxy),G(p+e.yyx)-G(p-e.yyx));if(p.y<1.)v.y=max(v.y,0.);o=ok(vec4(clamp(v,-190.,190.),0.));}`, u({}));
  // heat burns down into smoke, both carried by the flow
  M.dye = raw(`uniform sampler2D tV,tD,tS;uniform float dt;uniform vec3 sh;out vec4 o;void main(){${cellPos}if(F(tS,p).r>.5){o=vec4(0.);return;}
   vec3 q=p+sh-dt*F(tV,p).xyz;if(any(lessThan(q,vec3(0.)))||any(greaterThan(q,N))){o=vec4(0.);return;}vec4 d=S(tD,q);
   vec3 e=vec3(1.,0.,0.);vec4 av=(F(tD,q+e.xyy)+F(tD,q-e.xyy)+F(tD,q+e.yyx)+F(tD,q-e.yyx))*.25;d+=clamp((d-av)*min(.1,dt*2.),-dt*.6,dt*.6)*step(.02,d.r+d.g); // counter numerical blur
   float T=max(d.r,0.);float c=dt*(.42+.85*T*T);float n=max(0.,T-c);float s=max(d.g,0.),f=max(0.,T-n)*.17*d.b*smoothstep(1.1,.3,T),pl=clamp((d.a+f*.42)/max(s+f,1e-3),0.,1.);s+=f;s*=exp(-dt*.66);s=max(0.,s-dt*.02);
   vec3 w=smoothstep(vec3(0.),vec3(4.),min(p,N-p));float ed=w.x*w.z*smoothstep(0.,5.,N.y-p.y);s=min(s,2.4);o=ok(vec4(min(n,2.2),s,clamp(d.b,0.,1.),s*pl)*mix(1.,ed,min(1.,dt*2.4)));}`, u({}));
  // light: sky/sun transmittance (r) and flame glow spreading through the smoke (g)
  M.light = raw(`uniform sampler2D tD,tL,tS;uniform vec3 sh,uSun;uniform float dt;out vec4 o;void main(){${cellPos}vec4 d=F(tD,p);float od=0.;vec3 L=normalize(vec3(uSun.x,max(uSun.y,.22),uSun.z));for(int i=1;i<6;i++){od+=S(tD,p+L*float(i*i)*.55).g*float(i)*.55;}
   vec3 e=vec3(2.,0.,0.),q=p+sh;float g=(S(tL,q+e.xyy).g+S(tL,q-e.xyy).g+S(tL,q+e.yxy).g+S(tL,q-e.yxy).g+S(tL,q+e.yyx).g+S(tL,q-e.yyx).g)/6.;float r=min(1.,dt*20.);g=mix(S(tL,q).g,g,r)*exp(-(d.g*.12+.046)*dt*20.)*(1.-F(tS,p).r)+d.r*d.r*.55*r;o=ok(vec4(exp(-od*${(T.cell * 1.7).toFixed(3)}),min(g,6.),0.,0.));}`, u({ uSun: shared.uSun }));
  // splat fire and smoke sources. pass 0 = heat/smoke, pass 1 = velocity
  const sv = `precision highp float;in vec3 position;in vec4 a0,a1,a2;out vec2 q;out vec4 b1,b2;out float dz;flat out vec4 bx;const vec3 N=vec3(${N.join('.,')}.);const vec2 C=vec2(${T.c.join('.,')}.);
   void main(){float sl=a2.w;vec2 tl=vec2(mod(sl,C.x),floor(sl/C.x));q=position.xy;dz=(sl+.5-a0.y)/a0.w;b1=a1;b2=a2;bx=vec4(tl*N.xz,(tl+1.)*N.xz);vec2 c=tl*N.xz+a0.xz+position.xy*a0.w;gl_Position=vec4(c/(C*N.xz)*2.-1.,0.,1.);}`;
  const sp = vel => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { tN: noiseTex, t: com.t, dt: com.dt }, vertexShader: sv, fragmentShader: `precision highp float;in vec2 q;in vec4 b1,b2;in float dz;flat in vec4 bx;uniform sampler2D tN;uniform float t,dt;out vec4 o;
   void main(){if(any(lessThan(gl_FragCoord.xy,bx.xy))||any(greaterThan(gl_FragCoord.xy,bx.zw)))discard;float r=length(vec3(q,dz));float n=texture(tN,q*.35+vec2(dz*.4+t*.7,b2.x*.07+t*.43)).g-.5;float k=smoothstep(1.,.25,r+n*.75);if(k<=0.)discard;
   ${vel ? 'vec3 out_=normalize(vec3(q.x,dz,q.y)+1e-4)*b1.w;o=vec4(clamp(b2.xyz+out_,-190.,190.),k*min(1.,dt*26.));' : 'float e=min(1.,k*1.4);o=vec4(b1.x,b1.y,fract(b1.z),b1.y*floor(b1.z)/32.)*e;'}}` });
  M.sd = sp(0); Object.assign(M.sd, { blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }); // max: smoke never snuffs out fire in the same cell
  M.sv = sp(1);
  // ray-march
  M.march = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { tD: com.tD, tL: com.tL, tN3: U(noise3 ||= makeNoise()), tDepth: U(null), iPV: U(new THREE.Matrix4()), cam: U(new V3()), lo: U(vol.min), sz: U(vol.size), t: com.t, near: U(.1), far: U(1), useD: U(1), steps: U(T.steps), fr: U(0), blue: U(0), fwd: U(new V3()), uSun: shared.uSun, uSunC: shared.uSunC, uAmS: shared.uAmS },
    vertexShader: 'precision highp float;in vec3 position;out vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: GLSL() + `precision highp sampler3D;in vec2 vUv;uniform sampler2D tD,tL,tDepth;uniform sampler3D tN3;uniform mat4 iPV;uniform vec3 cam,lo,sz,fwd,uSun;uniform float t,near,far,useD,steps,fr,blue;${SMOKELIGHT}
   layout(location=0) out vec4 o;layout(location=1) out vec4 dist;
   vec3 bb(float h){return vec3(1.,.42,.11)*vec3(pow(h,1.1),pow(h,2.),pow(h,3.7));}
   void main(){dist=vec4(0.);o=vec4(0.);vec4 f=iPV*vec4(vUv*2.-1.,1.,1.);vec3 rd=normalize(f.xyz/f.w-cam);vec3 a=(lo-cam)/rd,b=(lo+sz-cam)/rd;vec3 mn=min(a,b),mx=max(a,b);float t0=max(max(mn.x,mn.y),max(mn.z,.15)),t1=min(mx.x,min(mx.y,mx.z));
    if(useD>.5){float d=texture(tDepth,vUv).r;float z=near*far/(far-d*(far-near));t1=min(t1,z/max(.05,dot(rd,fwd)));}if(t1<=t0)discard;
    float st=${(T.cell * .85).toFixed(3)}*(steps<0.?2.2:1.);float big=st*2.5;float j=fract(52.9829189*fract(dot(gl_FragCoord.xy+fr*5.588,vec2(.06711056,.00583715))));if(steps<0.)j=.5+(j-.5)*.25;
    float s=t0+big*j;vec3 col=vec3(0.);float tr=1.,hz=0.;float ci=${(1 / T.cell).toFixed(4)};
    for(int i=0;i<120;i++){if(s>=t1||tr<.02)break;vec3 w=cam+rd*s;vec3 p=(w-lo)*ci;vec4 d=S(tD,p);float has_=d.r+d.g;
     if(has_<.012){s+=big;continue;}
     vec3 nw=texture(tN3,w*vec3(.17,.11,.17)-vec3(0.,t*.20,0.)).rgb-.5;vec3 n2=texture(tN3,w*vec3(.46,.24,.46)+nw*.16-vec3(0.,t*.62,0.)).rgb;
     vec4 e=S(tD,p+(nw*vec3(2.6,1.4,2.6)+(n2-.5)*1.6));float det=n2.r*.6+n2.g*.4;
     float T=max(0.,e.r-(det-.32)*.62*smoothstep(1.5,.1,e.r));float sm=max(0.,e.g-(det-.42)*.55*smoothstep(1.2,.1,e.g))*(1.-.85*smoothstep(.12,.6,T));
     float nf=smoothstep(.5,3.6,s);sm*=smoothstep(1.4,7.5,s);T*=mix(.4,1.,nf);vec4 L=S(tL,p);float kf=T*3.4*smoothstep(.10,.40,T);float ext=sm*1.35+kf;float ab=1.-exp(-ext*st);
     vec3 al=mix(vec3(.17,.155,.145),vec3(.80,.77,.73),clamp(e.a/max(e.g,.02),0.,1.));vec3 gl=vec3(.40,.115,.024)*L.g*(.5+.5*L.r);
     vec3 sc=(al*smokeLight(vec3(0.,1.,0.),rd,uSun,L.r)*1.3+gl)*(sm*1.35)/(ext+1e-4);
     vec3 em=bb(clamp(T*.80,0.,1.12))*2.5;em=mix(em,vec3(1.1,1.7,3.),blue*smoothstep(.85,1.3,T)*.8);
     col+=tr*(sc+em*kf/(ext+1e-4))*ab;tr*=1.-ab;hz+=T*st;s+=st;}
    float al=1.-tr,se=mix(.90,1.,min(1.,hz*3.));/* some of what is behind always shines through smoke */vec2 wob=texture(tN3,vec3(vUv*5.,t*.8)).rg-.5;dist=vec4(wob*min(hz,1.)*.020,0.,0.);o=vec4(col,al)*se;if(broken(o)){o=vec4(0.);dist=vec4(0.);}}` });
  // 4x4 filter that removes the ray-start dither without bleeding over silhouettes
  M.soft = raw(`in vec2 vUv;uniform sampler2D a,b,tDepth;uniform vec2 px;uniform float near,far;layout(location=0) out vec4 o;layout(location=1) out vec4 q;float Z(vec2 u){float d=textureLod(tDepth,u,0.).r;return near*far/(far-d*(far-near));}
   void main(){float z=Z(vUv),w=0.;o=vec4(0.);for(int x=0;x<4;x++)for(int y=0;y<4;y++){vec2 u=vUv+(vec2(x,y)-1.5)*px;float k=1./(.02+abs(Z(u)-z)/z);o+=textureLod(a,u,0.)*k;w+=k;}o=ok(o/max(w,1e-6));q=ok(textureLod(b,vUv,0.));}`, { a: U(null), b: U(null), tDepth: U(null), px: U(new THREE.Vector2()), near: U(.1), far: U(1) }, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  org[0] = NaN; vol.ready = true; clear();
}
function makeNoise() { // tileable 3-channel 3D value-noise fbm
  const n = 48, d = new Uint8Array(n * n * n * 4), lat = s => { const a = new Float32Array(s * s * s * 3); for (let i = 0; i < a.length; i++) a[i] = Math.random(); return a; }; const oct = [[6, lat(6), .5], [12, lat(12), .3], [24, lat(24), .2]]; const sm = x => x * x * (3 - 2 * x); let k = 0;
  for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = [0, 0, 0]; for (const [s, a, w] of oct) { const f = s / n, X = x * f, Y = y * f, Z = z * f, x0 = X | 0, y0 = Y | 0, z0 = Z | 0, u = sm(X - x0), q = sm(Y - y0), r = sm(Z - z0), x1 = (x0 + 1) % s, y1 = (y0 + 1) % s, z1 = (z0 + 1) % s; for (let c = 0; c < 3; c++) { const g = (i, j, l) => a[(l * s * s + j * s + i) * 3 + c]; const A = g(x0, y0, z0) * (1 - u) + g(x1, y0, z0) * u, B = g(x0, y1, z0) * (1 - u) + g(x1, y1, z0) * u, C = g(x0, y0, z1) * (1 - u) + g(x1, y0, z1) * u, D = g(x0, y1, z1) * (1 - u) + g(x1, y1, z1) * u; v[c] += w * ((A * (1 - q) + B * q) * (1 - r) + (C * (1 - q) + D * q) * r); } } for (let c = 0; c < 3; c++) d[k++] = clamp((v[c] - .5) * 1.9 + .5) * 255; k++; }
  const t = new THREE.Data3DTexture(d, n, n, n); t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.needsUpdate = true; return t;
}
const draw = (m, r) => { quad.material = m; renderer.setRenderTarget(r); renderer.render(qs, qc); };
function clear() { const c = new THREE.Color(); renderer.getClearColor(c); const a = renderer.getClearAlpha(); renderer.setClearColor(0, 0); for (const k in rt) { renderer.setRenderTarget(rt[k]); renderer.clear(); } renderer.setRenderTarget(null); renderer.setClearColor(c, a); }
const NEAR = []; const swap = (a, b) => { const t = rt[a]; rt[a] = rt[b]; rt[b] = t; };
export function setVolume(on, tier) { const ch = !vol.ready || tier !== vol.tier; vol.on = on && !!renderer.extensions.get('EXT_color_buffer_float'); vol.tier = tier; if (vol.on && ch) build(); else if (vol.on) clear(); }
export const covers = p => vol.on && vol.ready && p.x > vol.min.x + 1 && p.x < vol.min.x + vol.size.x - 1 && p.z > vol.min.z + 1 && p.z < vol.min.z + vol.size.z - 1 && p.y > vol.min.y - .3 && p.y < vol.min.y + vol.size.y - 1;
/** Queue a source for this frame. heat 0-1.6, smoke 0-1.5, soot = how smoky the flame burns, radial = outward speed (m/s), pale 0..1: dark smoke to white steam */
export function splat(p, r, heat, smoke, soot, v, radial = 0, pale = .35) {
  const k = 1 / T.cell, R = Math.max(r * k, 1.35), x = (p.x - vol.min.x) * k, y = (p.y - vol.min.y) * k, z = (p.z - vol.min.z) * k; if (!(x >= -R && z >= -R && x <= N[0] + R && z <= N[2] + R && heat + smoke + R < 1e4 && v.x + v.y + v.z < 1e5)) return; /* also turns away broken numbers */ const y0 = Math.max(0, Math.ceil(y - R - .5)), y1 = Math.min(N[1] - 1, Math.floor(y + R - .5)); const [A, B, C] = sa.map(a => a.array);
  for (let s = y0; s <= y1 && nq < MAXQ; s++) { const i = nq++ * 4; A[i] = x; A[i + 1] = y; A[i + 2] = z; A[i + 3] = R; B[i] = heat; B[i + 1] = smoke; B[i + 2] = Math.min(soot, .98) + Math.round(clamp(pale) * 32); B[i + 3] = radial * k; C[i] = v.x * k; C[i + 1] = v.y * k; C[i + 2] = v.z * k; C[i + 3] = s; }
}
export const beginSplats = () => { nq = 0; };
export function recenter(p, ahead) { // follow the player in whole cells
  if (!vol.on || !vol.ready) return; const c = T.cell, x = p.x + ahead.x, z = p.z + ahead.z, g = Math.min(heightAt(p.x, p.z), heightAt(x, z)), o = [Math.round(x / c - N[0] / 2), Math.round((p.y - g < vol.size.y * .55 ? g - c * 2 : p.y - vol.size.y * .3) / c), Math.round(z / c - N[2] / 2)]; if (Math.abs(o[1] - org[1]) < 3) o[1] = org[1]; const far = org[0] !== org[0] || Math.abs(o[0] - org[0]) > N[0] * .8 || Math.abs(o[2] - org[2]) > N[2] * .8 || Math.abs(o[1] - org[1]) > N[1] * .9; if (far) { shift.set(0, 0, 0); clear(); } else shift.set(o[0] - org[0], o[1] - org[1], o[2] - org[2]); org[0] = o[0]; org[1] = o[1]; org[2] = o[2]; vol.min.set(o[0] * c, o[1] * c, o[2] * c);
}
export function stepVolume(dt) {
  if (!vol.on || !vol.ready || dt <= 0) return; dt = Math.min(dt, 1 / 24); idle = nq ? 0 : idle + dt; if (idle > 9) { vol.stepsDone = 0; return; } vol.stepsDone++; frame++;
  const u = M.com.u, ac = renderer.autoClear, sm = renderer.shadowMap.autoUpdate; renderer.autoClear = false; renderer.shadowMap.autoUpdate = false; u.dt.value = dt; u.t.value = time.t % 600; u.sh.value.copy(shift); u.org.value.copy(vol.min); u.wd.value.set(wind.x, wind.z).multiplyScalar(2.6 * wind.k / T.cell);
  const key = org.join(); if (key !== lastKey || rt.sol.fresh === undefined || ++beat % 40 === 0) { lastKey = key; rt.sol.fresh = 1; const a = M.sol.uniforms, m = vol.min, s = vol.size, h = T.cell * .62; let n = 0; const L = solids.near(m.x, m.z, m.x + s.x, m.z + s.z, NEAR).filter(b => !b.ghost && b.y1 > m.y + .2 && b.y0 < m.y + s.y && (b.k || (b.y1 - b.y0) * Math.max(b.hx, b.hz) > .25)); if (L.length > 64) { const q = b => (b.y1 - b.y0) * Math.max(b.hx, b.hz); L.sort((a, b) => q(b) - q(a)); L.length = 64; }
    for (const b of L) { a.lo.value[n].set(b.x, b.z, Math.max(b.hx, h), Math.max(b.hz, h)); a.hi.value[n].set(b.y0, b.k === 1 ? Math.max(...b.prof.map(p => p[1])) : b.y1, b.k === 1 ? Math.min(b.prof[0][1], b.prof[b.prof.length - 1][1]) : 0, 0); a.tn.value[n++].set(b.c, b.s, b.k, b.ax || 0); } a.nb.value = n; draw(M.sol, rt.sol); }
  u.tS.value = rt.sol.texture; u.tV.value = rt.v0.texture; u.tD.value = rt.d0.texture; draw(M.curl, rt.curl); u.tC.value = rt.curl.texture; draw(M.vel, rt.v1); swap('v0', 'v1');
  sg.instanceCount = nq; if (nq) { for (const a of sa) { a.clearUpdateRanges(); a.addUpdateRange(0, nq * 4); a.needsUpdate = true; } smesh.material = M.sv; renderer.setRenderTarget(rt.v0); renderer.render(ss, qc); }
  u.tV.value = rt.v0.texture; draw(M.div, rt.div); u.tDiv.value = rt.div.texture; u.tP.value = rt.p0.texture; draw(M.move, rt.p1); swap('p0', 'p1'); for (let i = 0; i < T.it; i++) { u.tP.value = rt.p0.texture; draw(M.jac, rt.p1); swap('p0', 'p1'); } u.tP.value = rt.p0.texture; draw(M.proj, rt.v1); swap('v0', 'v1');
  u.tV.value = rt.v0.texture; draw(M.dye, rt.d1); swap('d0', 'd1'); if (nq) { smesh.material = M.sd; renderer.setRenderTarget(rt.d0); renderer.render(ss, qc); } u.tD.value = rt.d0.texture; u.tL.value = rt.l0.texture; draw(M.light, rt.l1); swap('l0', 'l1'); u.tL.value = rt.l0.texture; shift.set(0, 0, 0); renderer.setRenderTarget(null); renderer.autoClear = ac; renderer.shadowMap.autoUpdate = sm;
}
const _m = new THREE.Matrix4(); let soft = null;
/** Draw into the currently bound target. depth=null for the ground reflection. */
export function marchVolume(cam, depth, blue) { if (!vol.on || !vol.ready || !vol.stepsDone) return; const u = M.march.uniforms; u.tDepth.value = depth; u.useD.value = depth ? 1 : 0; u.steps.value = depth ? 1 : -1; u.iPV.value.copy(_m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)).invert(); u.cam.value.setFromMatrixPosition(cam.matrixWorld); cam.getWorldDirection(u.fwd.value); u.near.value = cam.near; u.far.value = cam.far; u.fr.value = frame % 64; u.blue.value = blue ? 1 : 0; quad.material = M.march;
  if (!depth) { renderer.render(qs, qc); return; }
  const out = renderer.getRenderTarget(); if (!soft) soft = new THREE.WebGLRenderTarget(4, 4, { type: HF, count: 2, depthBuffer: false }); if (soft.width !== out.width || soft.height !== out.height) soft.setSize(out.width, out.height);
  renderer.setRenderTarget(soft); renderer.clear(); renderer.render(qs, qc); const s = M.soft.uniforms; s.a.value = soft.textures[0]; s.b.value = soft.textures[1]; s.tDepth.value = depth; s.px.value.set(1 / out.width, 1 / out.height); s.near.value = cam.near; s.far.value = cam.far; quad.material = M.soft; renderer.setRenderTarget(out); renderer.render(qs, qc); }
