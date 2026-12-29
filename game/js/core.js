// Renderer, HDR pipeline (scene -> AO -> fire -> bloom -> grade), sky, shared material helpers
import * as THREE from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
export const V3 = THREE.Vector3;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

export const canvas = document.getElementById('view');
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
renderer.toneMapping = THREE.NoToneMapping;
renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // the final shader encodes sRGB itself
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.autoClear = false;
renderer.info.autoReset = false;

export const scene = new THREE.Scene();       // solid world
export const fireScene = new THREE.Scene();   // particles, drawn after with soft depth
export const camera = new THREE.PerspectiveCamera(62, 1, 0.12, 900);
export const time = { t: 0, dt: 0, real: 0, scale: 1 };
export const noiseTex = { value: null };
export const FOG = new THREE.Color(0.060, 0.085, 0.115);
scene.fog = new THREE.FogExp2(FOG, 0.0062);

export const quality = { level: 'high', scale: 1, auto: true };
const HF = THREE.HalfFloatType, L = THREE.LinearFilter;
const mkRT = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: HF, minFilter: L, magFilter: L, depthBuffer: false, ...o });
const sceneRT = mkRT({ depthBuffer: true, samples: 4 });
sceneRT.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
const aoRT = mkRT({ type: THREE.UnsignedByteType });
const fireRT = mkRT({ count: 2 });
const compRT = mkRT();
export const reflRT = mkRT({ depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.34, 0.68, 1.15);

const quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)));
quad.frustumCulled = false; const quadScene = new THREE.Scene(); quadScene.add(quad); const quadCam = new THREE.Camera();
const pass = (fs, uniforms) => new THREE.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 vUv;\n' + fs });
const U = v => ({ value: v });
const linZ = `uniform float near,far;float lz(float d){return near*far/(far-d*(far-near));}\n`;

const aoMat = pass(linZ + `uniform sampler2D tDepth;uniform vec2 res;uniform float tanF,aspect;
vec3 P(vec2 u){u=(floor(u*res)+.5)/res;float z=lz(texture2D(tDepth,u).r);return vec3((u*2.-1.)*vec2(aspect,1.)*tanF*z,-z);}
void main(){vec2 vUv=(floor(vUv*res-.25)+.5)/res;vec3 p=P(vUv);if(-p.z>90.){gl_FragColor=vec4(1.);return;}
 vec2 e=1./res;vec3 a=P(vUv+vec2(e.x,0.))-p,a2=p-P(vUv-vec2(e.x,0.)),b=P(vUv+vec2(0.,e.y))-p,b2=p-P(vUv-vec2(0.,e.y));
 vec3 n=normalize(cross(abs(a.z)<abs(a2.z)?a:a2,abs(b.z)<abs(b2.z)?b:b2));
 vec2 c=mod(floor(gl_FragCoord.xy),4.);float kk=mod((c.x*4.+c.y)*7.,16.);float o=0.;float R=.75/(tanF*-p.z);
 for(int i=0;i<10;i++){float f=(float(i)+(kk+.5)/16.)/10.;float an=6.28319*fract((float(i)*16.+kk)*.618034);vec2 d=vec2(cos(an),sin(an))*f*min(R,.25)*.5;vec3 q=P(vUv+d/vec2(aspect,1.))-p;float l=length(q)+1e-4;
  o+=max(0.,dot(n,q)/l-.12)*smoothstep(1.3,.2,l);}
 gl_FragColor=vec4(clamp(1.-o*.26,0.,1.));}`,
  { tDepth: U(sceneRT.depthTexture), res: U(new THREE.Vector2()), tanF: U(1), aspect: U(1), near: U(.1), far: U(1) });

const compMat = pass(`uniform sampler2D tScene,tFire,tDist,tAO;uniform vec2 aoRes;uniform float useAO;
void main(){vec2 d=texture2D(tDist,vUv).xy;d=clamp(d,-.03,.03);vec2 u=vUv+d;
 vec4 f=texture2D(tFire,vUv+d*.35);if(!(f.a>=0.&&f.a<=1.01&&f.r>=0.&&f.g>=0.&&f.b>=0.))f=vec4(0.);vec4 c4=texture2D(tScene,u);vec3 c=c4.rgb;
 if(useAO>.5){vec2 e=1./aoRes;float a=0.;for(int x=0;x<4;x++)for(int y=0;y<4;y++)a+=texture2D(tAO,u+(vec2(x,y)-1.5)*e).r;a*=.0625;c*=mix(vec3(mix(1.,a,.9)),mix(vec3(1.),pow(vec3(a),vec3(.8,1.,1.08)),.42),smoothstep(1.3,1.7,c4.a));}
 float pk=max(c.r,max(c.g,c.b));c*=min(1.,7./max(pk,1e-3));gl_FragColor=vec4(c*(1.-clamp(f.a,0.,1.))+min(f.rgb,vec3(60.)),1.);}`,
  { tScene: U(sceneRT.texture), tFire: U(fireRT.textures[0]), tDist: U(fireRT.textures[1]), tAO: U(aoRT.texture), aoRes: U(new THREE.Vector2()), useAO: U(1) });

export const grade = { speed: U(0), hurt: U(0), flash: U(0), slow: U(0), exposure: U(1.6) };
const finalMat = pass(`uniform sampler2D tIn;uniform float t,speed,hurt,flash,slow,exposure,aspect;
vec3 aces(vec3 v){v=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*v;vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.432951)+.238081;return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/b),0.,1.);}
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){vec2 c=vUv-.5;float r=length(c*vec2(aspect*.62,1.));vec3 col=vec3(0.);float ca=.0012+.004*hurt+.0025*slow+.0016*speed;
 float amt=(speed*.055+flash*.02)*smoothstep(.12,.75,r);float j=h(gl_FragCoord.xy+t)*.16;
 for(int i=0;i<6;i++){float k=1.-amt*(float(i)/6.+j);vec2 u=.5+c*k;col+=vec3(texture2D(tIn,u+c*ca*r).r,texture2D(tIn,u).g,texture2D(tIn,u-c*ca*r).b);}col/=6.;
 col*=exposure;col*=1.-smoothstep(.35,1.05,r)*.62;col=aces(col);
 float l=dot(col,vec3(.2126,.7152,.0722));col=mix(col,mix(vec3(l)*vec3(.9,1.,1.12),col,.45),slow*.7);
 col=mix(vec3(l),col,1.10);col=mix(col*vec3(.94,1.0,1.07),col*vec3(1.03,1.,.96),smoothstep(.05,.6,l));
 col+=vec3(.55,.03,.0)*hurt*smoothstep(.25,.85,r);
 col=mix(col*12.92,1.055*pow(max(col,vec3(0.)),vec3(1./2.4))-.055,step(.0031308,col));
 col+=(h(gl_FragCoord.xy+fract(t)*91.)-.5)*.022;gl_FragColor=vec4(col,1.);}`,
  { tIn: U(compRT.texture), t: U(0), aspect: U(1), ...grade });

export const fireHook = { march: null }; // set by the volumetric module
export const fireU = { tDepth: U(sceneRT.depthTexture), res: U(new THREE.Vector2()), near: U(.1), far: U(1), soft: U(1) };
// Subsurface scattering: skin pixels (alpha 2..3, the fraction is surface shine) are diffused along the screen, red furthest, stopping at depth edges
export const dbg = { ao: 1, aoRT };
export const sss = { p: new THREE.Vector3(), on: true, reach: 4.2 }; const sssA = mkRT(), sssB = mkRT(); const _s = new THREE.Vector3();
const sssMat = pass(linZ + `uniform sampler2D tIn,tScene,tDepth;uniform vec2 dir;uniform float first,k;
void main(){vec4 s=texture2D(tScene,vUv);if(s.a<1.6){gl_FragColor=vec4(s.rgb,s.a);return;}
 float sf=clamp(s.a-2.,0.,1.);float z=lz(texture2D(tDepth,vUv).r);vec2 st=dir*k/z;vec3 sum=vec3(0.),w=vec3(0.);
 for(int i=-6;i<=6;i++){float x=float(i)/6.;x=sign(x)*x*x;vec2 u=vUv+st*x;vec4 q=texture2D(tIn,u);float d=lz(texture2D(tDepth,u).r)-z;float ok=step(1.6,q.a)*exp(-d*d*9000.);
  vec3 c=first>.5?q.rgb*(1.-clamp(q.a-2.,0.,1.)):q.rgb;float r2=x*x;vec3 g=.35*exp(-r2/vec3(.010,.006,.004))+.65*exp(-r2/vec3(.30,.055,.018));g*=ok*(abs(x)*2.+.06);sum+=c*g;w+=g;}
 vec3 o=sum/max(w,vec3(1e-4));if(first>.5){gl_FragColor=vec4(o,s.a);return;}gl_FragColor=vec4(mix(s.rgb*(1.-sf),o,vec3(.72,.56,.50))+s.rgb*sf,2.);}`,
  { tIn: U(null), tScene: U(sceneRT.texture), tDepth: U(null), dir: U(new THREE.Vector2()), first: U(1), k: U(1), near: U(.1), far: U(1) });
// Fine strands (brows, lashes, loose hair) are drawn after the skin pass with real blending, so thin hairs stay thin. They test depth by hand against the finished scene
export const over = { layer: 2, swap: [], f: 0 }, overU = { tSD: U(null), oN: U(.1), oF: U(1), oA: U(1) };
export function overlay(mat) { const f = mat.onBeforeCompile, k = mat.customProgramCacheKey?.() || ''; Object.assign(mat, { transparent: true, forceSinglePass: true /* the two-pass default flips the normals of back faces */, depthWrite: false, alphaTest: 0, alphaToCoverage: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  mat.onBeforeCompile = (s, r) => { f?.call(mat, s, r); Object.assign(s.uniforms, overU); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform highp sampler2D tSD;uniform float oN,oF,oA;float oz(float d){return oN*oF/(oF-d*(oF-oN));}').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif(oz(gl_FragCoord.z)>oz(texelFetch(tSD,ivec2(gl_FragCoord.xy),0).r)+.0012)discard;').replace('#include <opaque_fragment>', 'diffuseColor.a*=oA;\n#include <opaque_fragment>'); };
  mat.customProgramCacheKey = () => k + 'over'; return mat; }
export const reflU = { tRefl: U(reflRT.texture), reflM: U(new THREE.Matrix4()), reflOn: U(1) };
const mirror = new THREE.PerspectiveCamera(); const hideInMirror = []; export const noMirror = o => (hideInMirror.push(o), o);
let W = 0, H = 0;
export function resize() {
  const w = innerWidth, h = innerHeight, cap = { low: .75, high: 1, ultra: 1.5 }[quality.level], pr = Math.min(devicePixelRatio || 1, cap) * quality.scale;
  W = Math.max(320, Math.round(w * pr)); H = Math.max(180, Math.round(h * pr));
  renderer.setPixelRatio(1); renderer.setSize(W, H, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  const s = quality.level === 'low' ? 0 : 4; if (sceneRT.samples !== s) { sceneRT.samples = s; sceneRT.dispose(); }
  if (sceneRT.width !== W || sceneRT.height !== H) { // the depth texture must be rebuilt with the target, or the framebuffer is incomplete and the scene goes black
    sceneRT.dispose(); sceneRT.depthTexture.dispose(); sceneRT.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType); aoMat.uniforms.tDepth.value = fireU.tDepth.value = sceneRT.depthTexture; }
  sssA.setSize(W, H); sssB.setSize(W, H);
  sceneRT.setSize(W, H); compRT.setSize(W, H); aoRT.setSize(W >> 1, H >> 1); bloom.setSize(W, H);
  const f = quality.level === 'ultra' ? .75 : .5; fireRT.setSize(W * f | 0, H * f | 0);
  const m = quality.level === 'low' ? .25 : .5; reflRT.setSize(W * m | 0, H * m | 0);
}
addEventListener('resize', resize);
const bias = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1), _t = new V3(), _d = new V3();
const draw = (m, rt) => { quad.material = m; renderer.setRenderTarget(rt); renderer.render(quadScene, quadCam); };
let frame = 0;
export function renderFrame() {
  frame++; renderer.info.reset();
  camera.updateMatrixWorld(); scene.updateMatrixWorld();
  const hd = _s.copy(sss.p).sub(camera.position).length(), near = sss.on && quality.level !== 'low' && (sss.force || hd < sss.reach && _s.dot(camera.getWorldDirection(_d)) > 0); over.f = near ? clamp((sss.reach - hd) / .8, sss.force ? 1 : 0) : 0;
  if (camera.position.y > .05) { // mirrored view for wet ground
    camera.getWorldDirection(_d); mirror.position.copy(camera.position); mirror.position.y *= -1;
    _t.copy(camera.position).add(_d); _t.y *= -1; mirror.up.set(0, 1, 0); mirror.lookAt(_t);
    mirror.projectionMatrix.copy(camera.projectionMatrix); mirror.projectionMatrixInverse.copy(camera.projectionMatrixInverse); mirror.updateMatrixWorld();
    reflU.reflM.value.copy(bias).multiply(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse);
    const vis = hideInMirror.map(o => o.visible); hideInMirror.forEach(o => o.visible = false);
    renderer.setRenderTarget(reflRT); renderer.setClearColor(FOG, 1); renderer.clear(); renderer.render(scene, mirror);
    renderer.shadowMap.autoUpdate = false; fireHook.march?.(mirror, null); fireU.soft.value = 0; renderer.render(fireScene, mirror); fireU.soft.value = 1;
    hideInMirror.forEach((o, i) => o.visible = vis[i]);
  }
  renderer.setRenderTarget(sceneRT); renderer.setClearColor(FOG, 1); renderer.clear(); for (const o of over.swap) o.visible = !near; renderer.render(scene, camera); for (const o of over.swap) o.visible = true;
  renderer.shadowMap.autoUpdate = true;
  const tan = Math.tan(camera.fov * Math.PI / 360);
  for (const u of [aoMat.uniforms, fireU]) { u.near.value = camera.near; u.far.value = camera.far; }
  if (quality.level !== 'low') { aoMat.uniforms.res.value.set(W, H); aoMat.uniforms.tanF.value = tan; aoMat.uniforms.aspect.value = camera.aspect; draw(aoMat, aoRT); }
  compMat.uniforms.useAO.value = quality.level === 'low' ? 0 : dbg.ao; compMat.uniforms.aoRes.value.set(aoRT.width, aoRT.height);
  compMat.uniforms.tScene.value = near ? sssB.texture : sceneRT.texture;
  if (near) { const u = sssMat.uniforms, r = .0062 / (2 * tan); u.tDepth.value = sceneRT.depthTexture; u.near.value = camera.near; u.far.value = camera.far; u.k.value = r; u.first.value = 1; u.tIn.value = sceneRT.texture; u.dir.value.set(1 / camera.aspect, 0); draw(sssMat, sssA); u.first.value = 0; u.tIn.value = sssA.texture; u.dir.value.set(0, 1); draw(sssMat, sssB);
    if (!(frame % 30) || !over.lit) { over.lit = true; scene.traverse(o => o.isLight && o.layers.enable(over.layer)); }
    overU.tSD.value = sceneRT.depthTexture; overU.oN.value = camera.near; overU.oF.value = camera.far; overU.oA.value = over.f; renderer.shadowMap.autoUpdate = scene.matrixWorldAutoUpdate = false; camera.layers.set(over.layer); renderer.setRenderTarget(sssB); renderer.render(scene, camera); camera.layers.set(0); renderer.shadowMap.autoUpdate = scene.matrixWorldAutoUpdate = true; }
  fireU.res.value.set(fireRT.width, fireRT.height);
  renderer.setRenderTarget(fireRT); renderer.setClearColor(0, 0); renderer.clear(); fireHook.march?.(camera, sceneRT.depthTexture); renderer.render(fireScene, camera);
  draw(compMat, compRT); bloom.render(renderer, null, compRT, 0, false);
  finalMat.uniforms.t.value = time.real % 100; finalMat.uniforms.aspect.value = camera.aspect; draw(finalMat, null);
}
// frame-time governor: trades resolution for smoothness
let acc = 0, n = 0;
export function governor(rawDt) {
  if (!quality.auto || rawDt > .4) return; acc += rawDt; n++;
  if (acc > 1.2) { const ms = acc / n * 1000, s = quality.scale; if (s <= .5 && ms > 24) fireHook.slow?.(); if (ms > 21) quality.scale = Math.max(.5, s - (ms > 30 ? .15 : .07)); else if (ms < 13 && s < 1) quality.scale = Math.min(1, s + .05); if (s !== quality.scale) resize(); acc = n = 0; }
}

// ---------- sky ----------
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { tN: noiseTex, t: U(0), sun: U(new V3(-.62, .16, -.76).normalize()) },
  vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=(projectionMatrix*vec4(mat3(modelViewMatrix)*position,1.)).xyww;}',
  fragmentShader: `varying vec3 d;uniform sampler2D tN;uniform float t;uniform vec3 sun;
void main(){vec3 v=normalize(d);float h=max(v.y,0.);float s=max(dot(v,sun),0.);
 vec3 c=mix(vec3(.105,.135,.165),vec3(.012,.030,.062),pow(h,.42));
 float band=exp(-h*7.);c+=band*mix(vec3(.05,.06,.075),vec3(1.15,.36,.12),pow(s,2.4))*.75;c+=vec3(1.5,.55,.2)*pow(s,40.)*.7;
 vec2 p=v.xz/(h+.16);vec2 w=vec2(t*.0025,t*.001);float a=texture2D(tN,p*.045+w).r*.55+texture2D(tN,p*.11+w*1.6).g*.3+texture2D(tN,p*.31+w*2.).b*.15;
 float a2=texture2D(tN,(p+sun.xz*.35)*.045+w).r*.55+texture2D(tN,(p+sun.xz*.35)*.11+w*1.6).g*.3+.075;
 float cl=smoothstep(.44,.68,a)*smoothstep(.0,.16,h);float lit=clamp((a-a2)*3.+.45,0.,1.);
 vec3 cc=mix(vec3(.020,.028,.040),mix(vec3(.10,.115,.14),vec3(.95,.34,.15),pow(s*.5+.5,5.)*exp(-h*1.6)),lit);
 c=mix(c,cc,cl*.9);
 vec3 g=floor(v*190.);float st=fract(sin(dot(g,vec3(12.98,78.23,37.71)))*43758.5);c+=step(.9982,st)*(1.-cl)*smoothstep(.15,.5,h)*.5;
 gl_FragColor=vec4(c,1.);}` });
export const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), skyMat); sky.frustumCulled = false; sky.renderOrder = -10; sky.scale.setScalar(500);
scene.add(sky); export const skyTick = () => { skyMat.uniforms.t.value = time.t; };
export function bakeEnvironment() {
  const s = new THREE.Scene(), dome = new THREE.Mesh(sky.geometry, skyMat); dome.scale.setScalar(50); s.add(dome);
  const g = new THREE.Mesh(new THREE.CircleGeometry(60, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(.028, .032, .038) })); g.position.y = -1.5; s.add(g);
  for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283, h = 4 + (i * 7 % 9), m = new THREE.Mesh(new THREE.BoxGeometry(5, h, 3), new THREE.MeshBasicMaterial({ color: new THREE.Color(.02, .025, .032) })); m.position.set(Math.cos(a) * 26, h / 2 - 1.5, Math.sin(a) * 26); m.lookAt(0, m.position.y, 0); s.add(m);
    if (i % 3 == 0) { const l = new THREE.Mesh(new THREE.BoxGeometry(1.4, .7, .2), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 2.9, 1.3) })); l.position.copy(m.position).multiplyScalar(.9); l.position.y = 1.5 + i % 4; l.lookAt(0, l.position.y, 0); s.add(l); } }
  const p = new THREE.PMREMGenerator(renderer); scene.environment = p.fromScene(s, .02).texture; scene.environmentIntensity = 2.1; p.dispose(); renderer.setRenderTarget(null);
}
export const sun = new THREE.DirectionalLight(new THREE.Color(1, .62, .38), 4.6);
sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -.0004; sun.shadow.normalBias = .05; sun.shadow.radius = 2.5;
Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 1, far: 190 }); scene.add(sun, sun.target);
const sunDir = new V3(-.55, .62, -.58).normalize();
export function followSun(p) { const s = 76 / 2048 * 8; const x = Math.round(p.x / s) * s, z = Math.round(p.z / s) * s; sun.target.position.set(x, 0, z); sun.position.set(x, 0, z).addScaledVector(sunDir, 95); }
scene.add(new THREE.HemisphereLight(new THREE.Color(.38, .52, .72), new THREE.Color(.10, .085, .075), 1.5));

// ---------- burnable materials: noise-driven charring with glowing edges ----------
export function burnable(mat, scale = 1) {
  const b = mat.userData.burn = { uBurn: U(0), uHeat: U(0), uGone: U(0), uRim: U(0), tNz: noiseTex, uT: U(0) };
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, b);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vBu;varying vec3 vBp;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvBu=uv*${scale.toFixed(2)};vBp=position;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vBu;varying vec3 vBp;uniform float uBurn,uHeat,uGone,uRim,uT;uniform sampler2D tNz;')
      .replace('#include <color_fragment>', `#include <color_fragment>
       vec3 bn=texture2D(tNz,vBu).rgb;float bN=bn.r*.3+bn.g*.45+bn.b*.25;float bV=clamp((bN-.25)*2.,0.,1.);
       if(uGone>0.&&bV<uGone*1.05)discard;
       float chr=smoothstep(bV-.04,bV+.10,uBurn*1.15)*smoothstep(0.,.03,uBurn);diffuseColor.rgb*=mix(1.,.05+.05*bn.b,chr);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.95,chr);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
       float fl=.65+.35*sin(uT*7.+bn.g*30.)*sin(uT*3.1+bn.r*20.);
       float ed=smoothstep(.055,.0,abs(bV-uBurn*1.15))*step(.01,uBurn);float vein=chr*smoothstep(.05,.0,abs(bn.b-.5))*smoothstep(.45,.75,bn.g);
       float rim2=uGone>0.?smoothstep(.10,.0,bV-uGone*1.05):0.;
       totalEmissiveRadiance+=(ed*.9+vein*.75*fl)*uHeat*vec3(1.9,.36,.035)+rim2*vec3(9.,2.2,.3);
       totalEmissiveRadiance+=uRim*pow(1.-clamp(dot(normalize(vViewPosition),normalize(vNormal)),0.,1.),2.5)*vec3(5.,1.3,.25);`);
  };
  mat.customProgramCacheKey = () => 'burn' + scale; return mat;
}
