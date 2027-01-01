// Real-time hair: 200 guide strands solved with position-based dynamics carry about 4,000 strand cards.
// Light is split the way it is in real hair fibres: a white reflection off the surface (R), light refracted through the strand (TT),
// light refracted, bounced inside and coloured by pigment (TRT), and soft scattering between neighbouring strands.
import { hypot } from './num.js';
import * as THREE from 'three'; import { V3, clamp, burnable, camera, over, overlay } from './core.js'; import { wind } from './plants.js'; import { gustAt } from './leaves.js';
let DATA = null, STR = null;
export async function loadHair() {
  const [b, t] = await Promise.all([fetch('./assets/hair.bin').then(r => { if (!r.ok) throw new Error('hair.bin'); return r.arrayBuffer(); }), new THREE.TextureLoader().loadAsync('assets/hero/strands.webp')]);
  t.anisotropy = 8; t.colorSpace = THREE.NoColorSpace; STR = STRANDS.tStr.value = t; const d = new DataView(b), nv = d.getUint32(4, true), ni = d.getUint32(8, true), ng = d.getUint32(12, true), np = d.getUint32(16, true); let o = 36; const take = (T, n) => { const a = new T(b, o, n); o += a.byteLength; return a; };
  DATA = { nv, ni, ng, np, lo: [20, 24, 28].map(i => d.getFloat32(i, true)), size: d.getFloat32(32, true), P: take(Uint16Array, nv * 3), U: take(Uint16Array, nv * 2), G: take(Float32Array, ng * np * 3), I: strips(take(Uint32Array, take(Uint32Array, 1)[0]), ni), N: take(Int8Array, nv * 4), T: take(Int8Array, nv * 4), W: take(Uint8Array, nv * 4) };
}
// cards are stored as (card number, rows) in shuffled order; row counts give each card's place in the vertex list
function strips(C, ni) { const rows = new Uint8Array(C.length), at = new Uint32Array(C.length + 1), I = new Uint32Array(ni); for (const c of C) rows[c & 65535] = c >> 16; for (let i = 0; i < rows.length; i++) at[i + 1] = at[i] + rows[i] * 2; let k = 0; for (const c of C) for (let j = 0, a = at[c & 65535]; j < (c >> 16) - 1; j++, a += 2) { I[k++] = a; I[k++] = a + 1; I[k++] = a + 3; I[k++] = a; I[k++] = a + 3; I[k++] = a + 2; } return I; }
/** the strand picture, shared by the hero and everybody else */
export const STRANDS = { tStr: { value: null } };
// Light in hair. Rays traced through the real cards (tools/people/hairocc.py) left two things at every point: how much light gets in from all sides and from which side most of it comes,
// so the share that reaches this strand from the lamp is hA + hBd.L. What is left of the light goes into four lobes: R off the surface, TT through the fibre, TRT bounced inside,
// and the light that was scattered by many strands, which takes on more colour the deeper it had to go.
/** A card is a ribbon; hair is not. This cuts it into single locks: each wanders, has its own length, starts at its own place and ends in a point.
    x 0..1 across, v 0..1 along the card, m metres from the root, n number of locks, cu 0 straight .. 1 curly; gives alpha, tone and side of the lock */
export const LOCKS = `
float hr1(vec2 p){return fract(sin(dot(p,vec2(41.73,289.31)))*4758.5453);}
vec3 locks(float x,float v,float m,float len,float rn,float n,float cu){
 float w=(sin(v*(4.+10.*cu)+rn*43.)+.6*sin(v*(9.+21.*cu)+rn*91.))*(.20+.42*cu)*smoothstep(0.,.3,v),k=x*n+w,fw=max(fwidth(k),1e-4),id=floor(k),f=k-id,a=hr1(vec2(id,rn*97.)),b=hr1(vec2(id+7.3,rn*53.)),e=min(id,n-1.-id);
 if(e<0.)return vec3(0.,0.,0.);float ed=clamp((e+.4)/1.8,0.,1.),L=1.-(.06+.40*b*b)-(1.-ed)*.22,g=mix(.04,.36,v)*(.35+1.3*a)+(1.-ed)*.10+smoothstep(L-.42,L,v)*(1.1-.2*a);
 float rag=min(.011,len*.26)*(a*a*.8+.2*b+(1.-ed)*.35);g+=1.-smoothstep(rag-.0016,rag+.0022,m);float p=1.-abs(2.*f-1.),s=fw*1.4+.05;
 float al=smoothstep(g-s,g+s,p);al=mix(al,clamp(1.05-g,0.,1.),smoothstep(.5,1.3,fw));return vec3(al,(a+.35*b)/1.35-.5,(2.*f-1.)*(1.-smoothstep(.6,1.4,fw)));}
`;
export const hairLight = `
vec3 gT=vec3(0.,1.,0.),gC=vec3(.1),hBd=vec3(0.);float gOcc=1.,hA=.5;
float hg(float b,float x){return exp(-.5*x*x/(b*b))/(2.50663*b);}
float hF(float c){c=1.-clamp(c,0.,1.);float c2=c*c;return .0465+.9535*c2*c2*c;}
void hairDirect(const in IncidentLight directLight,const in vec3 geometryPosition,const in vec3 geometryNormal,const in vec3 geometryViewDir,const in vec3 geometryClearcoatNormal,const in PhysicalMaterial material,inout ReflectedLight reflectedLight){
 vec3 L=directLight.direction,V=geometryViewDir,T=gT,N=geometryNormal;float sl=clamp(dot(T,L),-1.,1.),sv=clamp(dot(T,V),-1.,1.),vl=dot(V,L);
 float cd=max(.05,cos(.5*abs(asin(sv)-asin(sl))));vec3 Lp=L-sl*T,Vp=V-sv*T;float cp=dot(Lp,Vp)/sqrt(dot(Lp,Lp)*dot(Vp,Vp)+1e-4),ch=sqrt(clamp(.5+.5*cp,0.,1.));
 float tr=clamp(hA+dot(hBd,L),.012,1.),n=-log(tr),ip=1./(1.19/cd+.36*cd),r2=.115,sh=.035;vec3 S=vec3(0.);float lit=smoothstep(-.55,.35,dot(N,L))*tr*sqrt(tr);
 float sa=sin(-2.*sh),ca=cos(-2.*sh),sf=2.*sa*(ca*ch*sqrt(max(0.,1.-sv*sv))+sa*sv);
 S+=vec3(hg(r2*1.414*max(ch,.15),sl+sv-sf)*.25*ch*hF(sqrt(clamp(.5+.5*vl,0.,1.)))*1.6*lit);
 float h=ch*(1.+ip*(.6-.8*cp)),f=hF(cd*sqrt(clamp(1.-h*h,0.,1.)));vec3 tt=pow(gC,vec3(.5*sqrt(max(0.,1.-h*ip*h*ip))/cd));
 S+=hg(r2*.7,sl+sv-sh)*exp(-3.65*cp-3.98)*(1.-f)*(1.-f)*tt*pow(tr,1.15);
 f=hF(cd*.5);S+=hg(r2*2.,sl+sv-4.*sh)*(1.-f)*(1.-f)*f*exp(17.*cp-16.78)*pow(gC,vec3(.8/cd))*1.6*lit;
 float kd=1.-abs(sl);vec3 fn=normalize(mix(normalize(V-T*sv),N,.72));float nl=clamp((dot(fn,L)+.6)/2.56,0.,1.);
 S+=pow(gC,vec3(.5+.26*min(n,3.4)))*mix(nl,kd*nl*1.6,.4)*.3183*1.15*pow(tr,.62)*mix(.7,1.,gOcc);
 reflectedLight.directDiffuse+=directLight.color*S*mix(.6,1.,gOcc);}
#undef RE_Direct
#define RE_Direct hairDirect
`;
const BSDF = `
vec3 gT=vec3(0.,1.,0.),gC=vec3(.1);float gOcc=1.,gBack=1.;
// Light on its way to a strand: the skull stops it, and the hair in between absorbs it with thickness (both as ellipsoids around the head, in head radii). x: past the skull, y: thickness
vec2 headBlock(vec3 L){vec3 o=vHp,d=normalize((uHB*L)/vec3(.079,.104,.098));float b=dot(o,d),r2=dot(o,o),pp=sqrt(max(0.,r2-b*b)),q=b*b-r2+1.69;
 return vec2(mix(1.,smoothstep(.70,1.04,pp),smoothstep(.10,-.30,b)),max(0.,(q>0.?r2>1.69?b<0.?2.*sqrt(q):0.:sqrt(q)-b:0.)-.08));}
float hg(float b,float x){return exp(-.5*x*x/(b*b))/(2.50663*b);}
float hF(float c){c=1.-clamp(c,0.,1.);float c2=c*c;return .0465+.9535*c2*c2*c;}
void hairDirect(const in IncidentLight directLight,const in vec3 geometryPosition,const in vec3 geometryNormal,const in vec3 geometryViewDir,const in vec3 geometryClearcoatNormal,const in PhysicalMaterial material,inout ReflectedLight reflectedLight){
 vec3 L=directLight.direction,V=geometryViewDir,T=gT,N=geometryNormal;float sl=clamp(dot(T,L),-1.,1.),sv=clamp(dot(T,V),-1.,1.),vl=dot(V,L);
 float cd=max(.05,cos(.5*abs(asin(sv)-asin(sl))));vec3 Lp=L-sl*T,Vp=V-sv*T;float cp=dot(Lp,Vp)/sqrt(dot(Lp,Lp)*dot(Vp,Vp)+1e-4),ch=sqrt(clamp(.5+.5*cp,0.,1.));
 float ip=1./(1.19/cd+.36*cd),r2=.115,sh=.035;vec3 S=vec3(0.);vec2 hb=headBlock(L);float lit=smoothstep(-.35,.45,dot(N,L))*hb.x*exp(-3.*hb.y);
 float sa=sin(-2.*sh),ca=cos(-2.*sh),sf=2.*sa*(ca*ch*sqrt(max(0.,1.-sv*sv))+sa*sv);
 S+=vec3(hg(r2*1.414*max(ch,.15),sl+sv-sf)*.25*ch*hF(sqrt(clamp(.5+.5*vl,0.,1.)))*1.6*lit);
 float h=ch*(1.+ip*(.6-.8*cp)),f=hF(cd*sqrt(clamp(1.-h*h,0.,1.)));vec3 tt=pow(gC,vec3(.5*sqrt(max(0.,1.-h*ip*h*ip))/cd));
 S+=hg(r2*.7,sl+sv-sh)*exp(-3.65*cp-3.98)*(1.-f)*(1.-f)*tt*gBack*hb.x*exp(-2.3*hb.y);
 f=hF(cd*.5);S+=hg(r2*2.,sl+sv-4.*sh)*(1.-f)*(1.-f)*f*exp(17.*cp-16.78)*pow(gC,vec3(.8/cd))*1.6*lit;
 float kd=1.-abs(sl);vec3 fn=normalize(mix(normalize(V-T*sv),N,.72));float nl=clamp((dot(fn,L)+.6)/2.56,0.,1.);
 S+=pow(gC,vec3(.5+.30*min(hb.y,2.)))*mix(nl,kd*nl*1.6,.4)*.3183*1.05*gOcc*hb.x*exp(-1.3*hb.y);
 reflectedLight.directDiffuse+=directLight.color*S*mix(.45,1.,gOcc);}
#undef RE_Direct
#define RE_Direct hairDirect
`;
const VPAR = 'attribute vec4 aG,aT;uniform highp sampler2D tD;uniform float nP;\nvec3 gd(float g,float r){int a=int(floor(r));return mix(texelFetch(tD,ivec2(a,int(g+.5)),0).xyz,texelFetch(tD,ivec2(min(a+1,int(nP)-1),int(g+.5)),0).xyz,fract(r));}\n';
const VMOVE = 'float gr=uv.y*aT.w*(nP-1.);transformed+=mix(gd(aG.x,gr),gd(aG.y,gr),aG.z/255.);\n';
export class Hair {
  /** model must still be in its bind pose */
  constructor(model, head) {
    const D = DATA, { ng, np, nv } = D; model.updateMatrixWorld(true); this.head = head; this.D = D; this.M0 = head.matrixWorld.clone().invert().multiply(model.matrixWorld);
    this.tex = new THREE.DataTexture(this.out = new Float32Array(ng * np * 4), np, ng, THREE.RGBAFormat, THREE.FloatType); this.tex.needsUpdate = true; const uni = { tD: { value: this.tex }, nP: { value: np }, uHB: { value: new THREE.Matrix3() } }, mv = new THREE.Matrix4(), aim = (o, cam) => uni.uHB.value.setFromMatrix4(mv.multiplyMatrices(cam.matrixWorldInverse, o.matrixWorld)).transpose();
    const g = this.geo = new THREE.BufferGeometry(), A = (n, a, s, z) => g.setAttribute(n, new THREE.BufferAttribute(a, s, z)); A('position', D.P, 3, true); A('uv', D.U, 2, true); A('normal', D.N, 4, true); A('aT', D.T, 4, true); A('aG', D.W, 4, false); g.setIndex(new THREE.BufferAttribute(D.I, 1)); g.boundingSphere = new THREE.Sphere(new V3(.5, .5, .5), 2); this.ni = D.ni;
    const S = D.size, q = new THREE.Matrix4().makeScale(S, S, S).setPosition(...D.lo); this.size = S;
    const mk = (o, key) => { const m = new THREE.MeshPhysicalMaterial({ map: STR, side: THREE.DoubleSide, roughness: .55, metalness: 0, specularIntensity: .35, ...o }); m.name = 'Hair'; burnable(m, 3); const f = m.onBeforeCompile, k = m.customProgramCacheKey?.() || '';
      m.onBeforeCompile = (s, r) => { f.call(m, s, r); Object.assign(s.uniforms, uni); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vT;varying float vOc,vAl;varying float vRt;varying vec3 vHp;flat varying float vLk;' + VPAR).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VMOVE.replace('mix(', '(1./' + S.toFixed(6) + ')*mix(') + 'vT=normalize(mat3(modelViewMatrix)*aT.xyz);vOc=aG.w/255.;vAl=uv.y;vLk=aG.x;vRt=uv.y*aT.w;vHp=(transformed*' + S.toFixed(6) + '+vec3(' + D.lo.map(x => x.toFixed(6)) + ')-vec3(0.,1.728,-.012))/vec3(.079,.104,.098);');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vT;varying float vOc,vAl;varying float vRt;varying vec3 vHp;uniform mat3 uHB;flat varying float vLk;').replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>' + BSDF)
          .replace('#include <map_fragment>', `vec4 st=texture2D(map,vMapUv);vec2 hd=max(abs(dFdx(vMapUv)),abs(dFdy(vMapUv)))*vec2(2048.,1024.);diffuseColor.a=clamp(st.a*(1.+.40*max(0.,log2(max(hd.x,hd.y)))),0.,1.)*smoothstep(st.r*.034-.006,st.r*.034+.006,vRt+.002);
float lk=fract(sin(vLk*12.9898)*43758.5);diffuseColor.rgb=mix(vec3(.027,.0138,.0074),vec3(.110,.0540,.0262),st.r*st.r*.62+.18*lk+.20*smoothstep(.1,.9,vAl))*mix(.62,1.,smoothstep(0.,.22,vAl));gOcc=vOc*mix(.42,1.,st.g);gBack=vOc*vOc;`)
          .replace('#include <normal_fragment_maps>', 'gT=normalize(vT);normal=normalize(vNormal);vec3 sd=normalize(cross(normal,gT));gT=normalize(gT+normal*(st.r-.5)*.30+sd*(st.b-.5)*.10);normal=normalize(normal+sd*(st.b*2.-1.)*.35);gC=max(diffuseColor.rgb,vec3(1e-4));diffuseColor.rgb=pow(gC,vec3(.62));')
          .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse*=gOcc;
#ifdef USE_ENVMAP
 { // sky and street light mirrored along the strands: a clear lobe off the surface and a warmer one from inside the fibre
 vec3 V=geometryViewDir,nh=normalize(V-gT*dot(V,gT));float gr=pow(max(1.-abs(dot(V,normalize(vNormal))),0.),2.);
 vec3 r1=getIBLRadiance(V,normalize(nh+gT*.10+normal*.35),.34),r2=getIBLRadiance(V,normalize(nh-gT*.16+normal*.5),.55);
 reflectedLight.indirectSpecular=(r1*(.055+.10*gr)+r2*pow(gC,vec3(.42))*.22)*gOcc*gOcc*mix(.45,1.25,st.r);}
#else
 reflectedLight.indirectSpecular*=gOcc*gOcc*.6;
#endif
#include <aomap_fragment>
`); }; m.customProgramCacheKey = () => k + 'hair8' + key; return m; };
    const core = this.mesh = new THREE.Mesh(g, mk({ alphaTest: .42, alphaToCoverage: true }, 'C')), soft = this.soft = new THREE.Mesh(g, overlay(mk({}, 'F')));
    const dm = new THREE.MeshDepthMaterial({ map: STR, alphaTest: .5, side: THREE.DoubleSide }); dm.onBeforeCompile = s => { Object.assign(s.uniforms, uni); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VPAR).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VMOVE.replace('mix(', '(1./' + S.toFixed(6) + ')*mix(')); }; core.customDepthMaterial = dm;
    core.castShadow = core.receiveShadow = soft.receiveShadow = true; soft.renderOrder = 2; for (const m of [core, soft]) { m.name = 'Hair_'; m.matrixAutoUpdate = false; m.matrix.copy(this.M0).multiply(q); m.frustumCulled = false; head.add(m); } soft.layers.set(over.layer); this.mats = [core.material, soft.material];
    core.onBeforeShadow = () => { this.keep = g.drawRange.count; g.setDrawRange(0, Math.floor(Math.min(this.ni, this.keep) * .45 / 3) * 3); }; core.onAfterShadow = () => g.setDrawRange(0, this.keep);
    soft.onBeforeRender = (r, sc, cam) => aim(soft, cam); core.onBeforeRender = (r, sc, cam) => { aim(core, cam); this.keep2 = g.drawRange.count; core.material.alphaTest = cam === camera ? .42 + .30 * over.f : .42; if (cam !== camera) g.setDrawRange(0, Math.floor(Math.min(this.ni, this.keep2) * .4 / 3) * 3); }; core.onAfterRender = () => g.setDrawRange(0, this.keep2); // reflections need far fewer strands
    // guides
    const n = ng * np; this.p = new Float32Array(n * 3); this.o = new Float32Array(n * 3); this.T = new Float32Array(n * 3); this.len = new Float32Array(n); this.ell = new Float32Array(n); const G = D.G; for (let i = 0; i < n; i++) { if (i % np) this.len[i] = hypot(G[i * 3] - G[i * 3 - 3], G[i * 3 + 1] - G[i * 3 - 2], G[i * 3 + 2] - G[i * 3 - 1]); this.ell[i] = Math.min(1, this.eq(G[i * 3], G[i * 3 + 1], G[i * 3 + 2]) * .985); }
    this.nb = []; for (let a = 0; a < ng; a++) { const c = []; for (let b = 0; b < ng; b++) if (b !== a) c.push([hypot(G[a * np * 3] - G[b * np * 3], G[a * np * 3 + 1] - G[b * np * 3 + 1], G[a * np * 3 + 2] - G[b * np * 3 + 2]), b]); c.sort((x, y) => x[0] - y[0]); for (const [, b] of c.slice(0, 3)) if (a < b || !c) this.nb.push(a, b); }
    this.nd = new Float32Array(this.nb.length / 2 * np); for (let k = 0; k < this.nb.length; k += 2) for (let i = 0; i < np; i++) { const a = (this.nb[k] * np + i) * 3, b = (this.nb[k + 1] * np + i) * 3; this.nd[k / 2 * np + i] = hypot(G[a] - G[b], G[a + 1] - G[b + 1], G[a + 2] - G[b + 2]); }
    this.last = new V3(); this.hv = new V3(); this.ac = new V3(); this.cold = 1; this.H = new THREE.Matrix4(); this.Hi = new THREE.Matrix4();
  }
  eq(x, y, z) { return Math.sqrt((x / .079) ** 2 + ((y - 1.728) / .104) ** 2 + ((z + .012) / .098) ** 2); }
  detail(dist) { this.geo.setDrawRange(0, Math.floor(this.ni * clamp(1.25 - dist / 14, .4, 1) / 3) * 3); }
  /** open: 1 in the open air, 0 under a roof */
  step(dt, t, gust = 0, up = 0, open = 1) {
    const { p, o, T, len, ell, D } = this, { G, ng, np } = D, n = ng * np, H = this.H.multiplyMatrices(this.head.matrixWorld, this.M0), e = H.elements, hp = _a.setFromMatrixPosition(this.head.matrixWorld);
    for (let i = 0; i < n * 3; i += 3) { const x = G[i], y = G[i + 1], z = G[i + 2]; T[i] = e[0] * x + e[4] * y + e[8] * z + e[12]; T[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; T[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; }
    const mv = _b.copy(hp).sub(this.last); if (this.cold || mv.length() > 1.5 + 60 * dt) { p.set(T); o.set(T); this.hv.set(0, 0, 0); mv.set(0, 0, 0); this.ac.set(0, 0, 0); this.cold = 0; } this.last.copy(hp);
    for (let i = 0; i < n * 3; i += 3) { p[i] += mv.x; p[i + 1] += mv.y; p[i + 2] += mv.z; o[i] += mv.x; o[i + 1] += mv.y; o[i + 2] += mv.z; }
    // the head's own motion becomes inertia and head wind
    const v = _c.copy(mv).divideScalar(Math.max(dt, 1e-3)), a = this.ac; a.lerp(_d.copy(v).sub(this.hv).divideScalar(Math.max(dt, 1e-3)), 1 - Math.exp(-30 * dt)); if (a.length() > 45) a.setLength(45); this.hv.copy(v); const sp = v.length(), wk = Math.min(1.7, 21 / Math.max(sp, 1)), wn = (.12 + gustAt(hp.x, hp.z)) * 9 * wind.k * open, lee = 1 - .9 * (this.lee || 0), fx = -a.x * .55 - v.x * wk * lee + wind.x * wn, fy = clamp(-a.y * .5 - v.y * wk * lee * .8 + up, -45, 45), fz = -a.z * .55 - v.z * wk * lee + wind.z * wn, tb = .8 + wn * .16 + sp * .9 * lee + gust * 9; // lee: how much a windscreen keeps off
    const S = clamp(Math.round(dt * 75), 1, 4) | 0, h = dt / S, dr = Math.exp(-5 * h), nb = this.nb, hi = this.Hi.copy(H).invert().elements;
    for (let s = 0; s < S; s++) {
      for (let g = 0; g < ng; g++) { const ph = g * 1.7, wx = Math.sin(t * 7.3 + ph) + Math.sin(t * 13.1 + ph * 2.3) * .6, wy = Math.sin(t * 9.1 + ph * 1.3) * .6, wz = Math.cos(t * 8.3 + ph * .7) + Math.sin(t * 15.7 + ph) * .5;
        for (let i = 2; i < np; i++) { const j = (g * np + i) * 3, w = i / (np - 1), kg = 1 - Math.exp(-(95 * (1 - w) * (1 - w) + 9) * h), kl = 1 - Math.exp(-46 * h); let x = p[j], y = p[j + 1], z = p[j + 2]; const ox = x, oy = y, oz = z;
          x += (x - o[j]) * dr + (fx + wx * tb) * w * h * h; y += (y - o[j + 1]) * dr + (fy + wy * tb) * w * h * h; z += (z - o[j + 2]) * dr + (fz + wz * tb) * w * h * h; o[j] = ox; o[j + 1] = oy; o[j + 2] = oz;
          x += (T[j] - x) * kg; y += (T[j + 1] - y) * kg; z += (T[j + 2] - z) * kg; x += (p[j - 3] + T[j] - T[j - 3] - x) * kl; y += (p[j - 2] + T[j + 1] - T[j - 2] - y) * kl; z += (p[j - 1] + T[j + 2] - T[j - 1] - z) * kl; p[j] = x; p[j + 1] = y; p[j + 2] = z; } for (let q = g * np * 3, z = q + 6; q < z; q++) p[q] = T[q]; }
      // neighbouring locks keep their spacing, which holds the volume
      for (let k = 0; k < nb.length; k += 2) for (let i = 3; i < np; i++) { const A = (nb[k] * np + i) * 3, B = (nb[k + 1] * np + i) * 3, x = p[B] - p[A], y = p[B + 1] - p[A + 1], z = p[B + 2] - p[A + 2], l = hypot(x, y, z) + 1e-6, d = this.nd[k / 2 * np + i], q = l < d * .75 ? d * .75 : l > d * 1.4 + .004 ? d * 1.4 + .004 : 0; if (!q) continue; const f = (l - q) / l * .2; p[A] += x * f; p[A + 1] += y * f; p[A + 2] += z * f; p[B] -= x * f; p[B + 1] -= y * f; p[B + 2] -= z * f; }
      // fixed length, and never inside the head
      for (let g = 0; g < ng; g++) for (let i = 2; i < np; i++) { const m = g * np + i, j = m * 3; let x = p[j], y = p[j + 1], z = p[j + 2]; const X = hi[0] * x + hi[4] * y + hi[8] * z + hi[12], Y = hi[1] * x + hi[5] * y + hi[9] * z + hi[13], Z = hi[2] * x + hi[6] * y + hi[10] * z + hi[14], q = this.eq(X, Y, Z); if (q < ell[m]) { const f = ell[m] / Math.max(q, .05), a1 = X * f, b1 = 1.728 + (Y - 1.728) * f, c1 = -.012 + (Z + .012) * f; x = e[0] * a1 + e[4] * b1 + e[8] * c1 + e[12]; y = e[1] * a1 + e[5] * b1 + e[9] * c1 + e[13]; z = e[2] * a1 + e[6] * b1 + e[10] * c1 + e[14]; }
        const dx = x - p[j - 3], dy = y - p[j - 2], dz = z - p[j - 1], f = len[m] / (hypot(dx, dy, dz) + 1e-9); p[j] = p[j - 3] + dx * f; p[j + 1] = p[j - 2] + dy * f; p[j + 2] = p[j - 1] + dz * f; }
    }
    const O = this.out; let bad = 0; for (let i = 0, k = 0; i < n * 3; i += 3, k += 4) { const x = p[i] - T[i], y = p[i + 1] - T[i + 1], z = p[i + 2] - T[i + 2]; O[k] = hi[0] * x + hi[4] * y + hi[8] * z; O[k + 1] = hi[1] * x + hi[5] * y + hi[9] * z; O[k + 2] = hi[2] * x + hi[6] * y + hi[10] * z; if (!(Math.abs(x) + Math.abs(y) + Math.abs(z) < 1)) bad = 1; } if (bad) { O.fill(0); this.cold = 1; } this.tex.needsUpdate = true;
  }
}
const _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3();
