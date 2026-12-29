// City block, static collision, rigid-body props and heat spread
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { scene, V3, rand, clamp, noiseTex, burnable, reflU, noMirror, time, FOG } from './core.js';
import { fx, light, lamps, scorch, groundFire } from './fx.js';
import { sfx } from './audio.js';

const tl = new THREE.TextureLoader(); const A = './assets/';
export const load = (f, srgb, rep = true) => new Promise((ok, no) => tl.load(A + f, t => { if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; ok(t); }, undefined, () => no(new Error('Could not load ' + f))));
export const mats = {};
export async function loadMats(tick) {
  await Promise.all(['asphalt', 'concrete', 'brick', 'metal', 'wood', 'facade'].map(async n => { const [c, nn, r] = await Promise.all([load(n + '_c.jpg', 1), load(n + '_n.jpg'), load(n + '_r.jpg')]); tick();
    mats[n] = { map: c, normalMap: nn, roughnessMap: r, metalnessMap: r, metalness: 1, roughness: 1 }; }));
  mats.facade.emissiveMap = await load('facade_e.jpg', 1); mats.facade.emissive = new THREE.Color(1, 1, 1); mats.facade.emissiveIntensity = 2.6;
}
// Per-building variation + rain wetness + wall grime, all in world space
const weather = (m, o = {}) => { m.onBeforeCompile = s => { s.uniforms.tNz = noiseTex;
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;varying vec3 vWn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;vWn=mat3(modelMatrix)*normal;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;varying vec3 vWn;uniform sampler2D tNz;')
    .replace('#include <color_fragment>', `#include <color_fragment>
     vec3 gn=texture2D(tNz,(abs(vWn.y)>.5?vW.xz:vec2(vW.x+vW.z,vW.y))*.021).rgb;float base=(1.-smoothstep(0.,2.6,vW.y))*step(abs(vWn.y),.5);
     diffuseColor.rgb*=mix(.66,1.18,gn.r)*mix(1.,.62,base*gn.g*1.4);float up=step(.5,vWn.y);float wet=up*smoothstep(.42,.62,gn.r);diffuseColor.rgb*=mix(1.,.55,wet);`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.14,wet);')
    .replace('#include <normal_fragment_maps>', 'vec3 nG=normal;\n#include <normal_fragment_maps>\nnormal=normalize(mix(normal,nG,wet*.85));'); }; m.customProgramCacheKey = () => 'weather'; return m; };

export const solids = []; // axis-aligned boxes: {x0,y0,z0,x1,y1,z1}
export const phys = new CANNON.World({ gravity: new CANNON.Vec3(0, -18, 0) }); phys.broadphase = new CANNON.SAPBroadphase(phys); phys.allowSleep = true; phys.solver.iterations = 9;
phys.defaultContactMaterial.friction = .45; phys.defaultContactMaterial.restitution = .12;
export const G = { STATIC: 1, PROP: 2, RAG: 4, PLAYER: 8 };
const ground = new CANNON.Body({ mass: 0, shape: new CANNON.Plane(), collisionFilterGroup: G.STATIC, collisionFilterMask: -1 }); ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0); phys.addBody(ground);

const batches = {};
function quadPush(b, p, n, uv) { const o = b.p.length / 3; for (const q of p) b.p.push(...q); for (let i = 0; i < 4; i++) b.n.push(...n); for (const q of uv) b.u.push(...q); b.i.push(o, o + 1, o + 2, o, o + 2, o + 3); }
/** box by centre-bottom; uv = metres per texture tile */
export function box(mat, x, y, z, w, h, d, uv = 4, solid = true, topMat = null, off = 0) {
  const b = batches[mat] ||= { p: [], n: [], u: [], i: [] }, t = topMat ? (batches[topMat] ||= { p: [], n: [], u: [], i: [] }) : b;
  const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, y0 = y, y1 = y + h, s = 1 / uv, f = mat === 'facade';
  const W = f ? Math.max(1, Math.round(w * s * 4)) / 4 : w * s, D = f ? Math.max(1, Math.round(d * s * 4)) / 4 : d * s, H0 = off, H1 = off + (f ? Math.max(1, Math.round(h * s * 4)) / 4 : h * s);
  quadPush(b, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], [[off, H0], [off + W, H0], [off + W, H1], [off, H1]]);
  quadPush(b, [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1], [[off, H0], [off + W, H0], [off + W, H1], [off, H1]]);
  quadPush(b, [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0], [[off + .25, H0], [off + .25 + D, H0], [off + .25 + D, H1], [off + .25, H1]]);
  quadPush(b, [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], [[off + .25, H0], [off + .25 + D, H0], [off + .25 + D, H1], [off + .25, H1]]);
  const q = topMat ? .25 : s; quadPush(t, [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0], [[x0 * q, -z1 * q], [x1 * q, -z1 * q], [x1 * q, -z0 * q], [x0 * q, -z0 * q]]);
  if (y0 > .1) quadPush(b, [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], [[x0 * s, z0 * s], [x1 * s, z0 * s], [x1 * s, z1 * s], [x0 * s, z1 * s]]);
  if (solid) solidBox(x, y, z, w, h, d);
}
function solidBox(x, y, z, w, h, d) { const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, y0 = y, y1 = y + h;
  { solids.push({ x0, y0, z0, x1, y1, z1 }); const B = new CANNON.Body({ mass: 0, shape: new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, d / 2)), collisionFilterGroup: G.STATIC, collisionFilterMask: G.PROP | G.RAG }); B.position.set(x, y + h / 2, z); B.aabbNeedsUpdate = true; /* or its outline stays at the origin and things fall through */ phys.addBody(B); }
}
function building(x, z, w, d, h, mat, o = 0) {
  const uv = mat === 'facade' ? 13.6 : 5; box('concrete', x, 0, z, w + .5, 1.1, d + .5, 4, false); solidBox(x, 0, z, w, 1.1, d); box(mat, x, 1.1, z, w, h - 1.1, d, uv, true, 'concrete', o);
  box('concrete', x, h * .62, z, w + .6, .35, d + .6, 4, false); box('concrete', x, h - .5, z, w + .7, .5, d + .7, 4, false, null);
  const t = .35, ph = .9; for (const s of [-1, 1]) { box('concrete', x, h, z + s * (d / 2 - t / 2), w, ph, t, 4); box('concrete', x + s * (w / 2 - t / 2), h, z, t, ph, d - t * 2, 4); }
  const r = (a) => rand(-a, a); // rooftop machinery and stair hut
  box('brick', x + w * .22, h, z - d * .2, 3.4, 2.8, 3, 3); for (let i = 0; i < 2; i++) box('metal', x - w * .24 + r(1), h, z + d * (.24 - i * .42) + r(.6), 2.4, 1.3, 1.7, 2.4);
  box('metal', x - w * .05, h, z + d * .1, .35, 3.6, .35, 2, false); box('metal', x - w * .05, h + 3.6, z + d * .1, .9, .5, .9, 1.4, false);
  for (const s of [-1, 1]) if (h > 9) { for (let y = 5; y < h - 3; y += 4.2) box('metal', x + s * (w / 2 + .65), y, z + d * .22, 1.3, .12, 4.2, 2); }
}
export const lampPos = [];
export const ARENA = 58; export const BRAZIER = new V3(0, 3.5, 0);
export function buildCity() {
  // four blocks round a plaza; roofs step up so every height is reachable
  building(-34, -34, 24, 22, 17, 'facade'); building(-8, -38, 18, 15, 11, 'brick'); building(15, -37, 20, 16, 23, 'facade', .5); building(41, -33, 20, 22, 14, 'brick');
  building(-39, -5, 15, 22, 12, 'brick'); building(-37, 25, 18, 24, 21, 'facade', .25); building(40, -3, 16, 24, 26, 'facade', .75); building(38, 26, 20, 20, 13, 'brick');
  building(-10, 39, 22, 15, 15, 'facade', .5); building(15, 39, 19, 14, 10, 'brick');
  // plaza podium, stairs and monument
  box('concrete', 0, 0, 0, 13, .5, 13, 4); box('concrete', 0, .5, 0, 8, .5, 8, 4); box('concrete', 0, 1, 0, 2.6, 2.2, 2.6, 2.6);
  box('metal', -.55, 3.2, -.55, .55, 7.5, .55, 2.4); box('metal', .55, 3.2, .55, .55, 9.5, .55, 2.4); box('metal', .55, 3.2, -.55, .55, 5.5, .55, 2.4); box('metal', -.55, 3.2, .55, .55, 4, .55, 2.4); box('metal', 0, 3.2, 0, 1.3, .25, 1.3, 1.3);
  // elevated rail line crossing the square
  box('concrete', 0, 8.6, -19, 100, .9, 5.4, 5); for (const s of [-1, 1]) box('metal', 0, 9.5, -19 + s * 2.55, 100, .8, .14, 3); for (const x of [-45, -24, -6, 12, 30, 47]) { box('concrete', x, 0, -19, 1.6, 8.6, 1.6, 4); box('concrete', x, 7.5, -19, 2.6, 1.1, 5, 4, false); }
  for (const s of [-.8, .8]) box('metal', 0, 9.5, -19 + s, 100, .16, .12, 2, false);
  // tower crane: a high place to launch from
  box('metal', 23, 0, 19, 1.7, 32, 1.7, 1.7); box('metal', 12, 30.5, 19, 46, 1, 1, 1.6); box('concrete', 34, 28.2, 19, 3, 2.3, 2, 3); box('metal', -8, 21, 19, .12, 9.5, .12, 1, false); box('metal', -8, 20, 19, 1.6, 1, 1.6, 2);
  // kerbs, barriers, containers, dumpsters
  for (const [x, z, w, d] of [[-24, 9, 5, 32], [27, -4, 7, 24], [2, 29.4, 48, 4], [2, -27.6, 48, 5]]) box('concrete', x, 0, z, w, .16, d, 3);
  for (const [x, z, r] of [[-12, 13, 0], [-15.4, 13, 0], [11, -9, 1], [11, -12.6, 1], [13, 12, 0], [-13, -11, 1]]) { box('concrete', x, 0, z, r ? .7 : 3, .35, r ? 3 : .7, 3); box('concrete', x, .35, z, r ? .34 : 2.9, .7, r ? 2.9 : .34, 3); }
  for (const [x, z, r, y] of [[-20.5, -11, 0, 0], [-20.5, -8.2, 0, 0], [-19.6, -9.6, 0, 2.6], [20, 6, 1, 0]]) { box('metal', x, y, z, r ? 2.5 : 6.1, 2.6, r ? 6.1 : 2.5, 2.6); }
  for (const [x, z] of [[-27.5, 13], [27.5, 9], [5, -29.4], [-29.5, -21]]) { box('metal', x, .16, z, 2.2, 1.25, 1.2, 2.2); box('metal', x, 1.41, z, 2.3, .09, 1.3, 2.2, false); }
  for (const [x, z] of [[-20, 20], [20, -13], [-9, 27.6], [14, 27.6], [-21, -3], [25, 2], [-12, -26], [20, -26]]) { box('metal', x, 0, z, .17, 6.2, .17, 1); const s = Math.abs(x) > Math.abs(z) ? [-Math.sign(x), 0] : [0, -Math.sign(z)]; box('metal', x + s[0] * .8, 6.1, z + s[1] * .8, s[0] ? 1.8 : .12, .12, s[1] ? 1.8 : .12, 1, false); lampPos.push(new V3(x + s[0] * 1.6, 6.05, z + s[1] * 1.6)); }
  for (const s of [-1, 1]) { box('concrete', s * 56, 0, 0, 3, 7, 110, 5); box('concrete', 0, 0, s * 56, 110, 7, 3, 5); } // edge walls
  for (const [n, b] of Object.entries(batches)) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2)); g.setIndex(b.i);
    const m = new THREE.Mesh(g, weather(new THREE.MeshStandardMaterial({ ...mats[n], color: n === 'metal' ? 0x9fb0b8 : n === 'facade' ? 0xe8e4da : 0xffffff, normalScale: new THREE.Vector2(1.1, 1.1) }))); m.castShadow = m.receiveShadow = true; scene.add(m); }
  for (const p of lampPos) { const c = new THREE.Color(1, .72, .42); lamps.push({ p: p.clone().add(new V3(0, -.4, 0)), i: 24, r: 17, col: c, lamp: 1 }); }
  const bulb = new THREE.InstancedMesh(new THREE.BoxGeometry(.55, .1, .55), new THREE.MeshBasicMaterial({ color: new THREE.Color(14, 9, 4.6) }), lampPos.length); lampPos.forEach((p, i) => bulb.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, p.y, p.z))); scene.add(bulb);
  skyline(); wetGround();
}
function skyline() { // distant towers with lit windows
  const N = 120, g = new THREE.BoxGeometry(1, 1, 1); g.translate(0, .5, 0); const m = new THREE.MeshStandardMaterial({ color: 0x20262c, roughness: .8, emissive: 0xffffff, emissiveIntensity: 1.6 });
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wP;varying float wS;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwP=(instanceMatrix*vec4(position,1.)).xyz;wS=instanceMatrix[3].x*.37+instanceMatrix[3].z*.71;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 wP;varying float wS;').replace('#include <emissivemap_fragment>', 'vec2 q=vec2((wP.x+wP.z)*.42,wP.y*.31);vec2 c=floor(q),f=fract(q);float h=fract(sin(dot(c+floor(wS),vec2(12.98,78.23)))*43758.5);float fl=fract(sin(c.y*7.7+floor(wS))*917.3);float on=step(.74-.25*step(.8,fl),h)*step(.2,f.x)*step(f.x,.8)*step(.25,f.y)*step(f.y,.75);totalEmissiveRadiance*=on*mix(vec3(1.,.58,.26),vec3(.55,.8,1.),step(.93,h))*(.25+h*.6);'); };
  const I = new THREE.InstancedMesh(g, m, N), M = new THREE.Matrix4(); for (let i = 0; i < N; i++) { const a = i / N * 6.283 * 3 + rand(.1), r = 82 + (i % 3) * 38 + rand(18), w = rand(12, 24), h = rand(18, 44) + (i % 3) * 16 + (i % 11 === 0 ? 42 : 0); M.makeScale(w, h, rand(12, 24)).setPosition(Math.cos(a) * r, -1, Math.sin(a) * r); I.setMatrixAt(i, M); } I.frustumCulled = false; scene.add(I);
}
function wetGround() {
  const m = new THREE.MeshStandardMaterial({ ...mats.asphalt, color: new THREE.Color(2.6, 2.6, 2.7), normalScale: new THREE.Vector2(.5, .5) });
  m.onBeforeCompile = s => { Object.assign(s.uniforms, reflU, { tNz: noiseTex });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;varying vec4 vR;uniform mat4 reflM;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;vR=reflM*vec4(vW,1.);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;varying vec4 vR;uniform sampler2D tRefl,tNz;uniform float reflOn;')
      .replace('#include <color_fragment>', `#include <color_fragment>
       vec3 g1=texture2D(tNz,vW.xz*.017).rgb,g2=texture2D(tNz,vW.xz*.09).rgb;float pn=g1.r*.7+g2.g*.2+g2.b*.1;float damp_=smoothstep(.38,.56,pn);float pud=smoothstep(.55,.60,pn);
       vec2 a=abs(vW.xz);float ln=0.;float wear=smoothstep(.35,.6,g2.b*.6+g2.g*.4);
       ln+=step(abs(vW.z+13.),.09)*step(.45,fract(vW.x*.16));ln+=step(abs(abs(vW.x)-17.6),.07)*step(a.y,24.);
       ln+=step(abs(vW.z-20.5),1.6)*step(.5,fract(vW.x*.8))*step(a.x,15.);
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.36,.35,.32),clamp(ln,0.,1.)*wear*.8);diffuseColor.rgb*=mix(.75,1.25,g1.g);diffuseColor.rgb*=mix(1.,.5,damp_)*mix(1.,.55,pud);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(mix(roughnessFactor,.42,damp_),.05,pud);')
      .replace('#include <normal_fragment_maps>', 'vec3 nG=normal;\n#include <normal_fragment_maps>\nnormal=normalize(mix(normal,nG,max(damp_*.45,pud*.97)));')
      .replace('#include <opaque_fragment>', `vec3 vd=normalize(vViewPosition);float F=.045+.955*pow(1.-clamp(dot(vd,nG),0.,1.),5.);float w2=max(pud,damp_*.42);
       vec2 pert=(normal-nG).xy*.10+(g2.gb-.5)*.006;vec2 ru=vR.xy/vR.w+pert;float lod=mix(4.2,.4,pud);vec3 R=textureLod(tRefl,ru,lod).rgb;
       if(pud<.9){R=(R+textureLod(tRefl,ru+vec2(0.,.03),lod).rgb+textureLod(tRefl,ru-vec2(0.,.03),lod).rgb+textureLod(tRefl,ru+vec2(0.,.07),lod+.6).rgb)*.25;}
       outgoingLight=mix(outgoingLight,min(R,vec3(14.)),clamp(F*1.5+.06,0.,1.)*w2*reflOn);\n#include <opaque_fragment>`); };
  const g = new THREE.PlaneGeometry(420, 420).rotateX(-Math.PI / 2); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 84, uv.getY(i) * 84);
  const me = noMirror(new THREE.Mesh(g, m)); me.receiveShadow = true; scene.add(me);
}
// ---------- collision queries ----------
const inv = v => Math.abs(v) < 1e-6 ? 1e6 : 1 / v;
export function raycast(o, d, max, pad = 0) { // d normalised
  let best = max, hit = null; const ix = inv(d.x), iy = inv(d.y), iz = inv(d.z);
  for (const b of solids) { let a = (b.x0 - pad - o.x) * ix, c = (b.x1 + pad - o.x) * ix, t0 = Math.min(a, c), t1 = Math.max(a, c), ax = 0; a = (b.y0 - pad - o.y) * iy; c = (b.y1 + pad - o.y) * iy; let q = Math.min(a, c); if (q > t0) { t0 = q; ax = 1; } t1 = Math.min(t1, Math.max(a, c)); a = (b.z0 - pad - o.z) * iz; c = (b.z1 + pad - o.z) * iz; q = Math.min(a, c); if (q > t0) { t0 = q; ax = 2; } t1 = Math.min(t1, Math.max(a, c));
    if (t1 >= Math.max(t0, 0) && t0 < best && t0 > 0) { best = t0; hit = { t: t0, n: new V3(ax === 0 ? -Math.sign(d.x) : 0, ax === 1 ? -Math.sign(d.y) : 0, ax === 2 ? -Math.sign(d.z) : 0), b }; } }
  if (d.y < 0) { const t = (pad - o.y) / d.y; if (t > 0 && t < best) { best = t; hit = { t, n: new V3(0, 1, 0), b: null }; } }
  if (hit) hit.p = new V3().copy(o).addScaledVector(d, hit.t); return hit;
}
export function groundAt(x, z, y, r = .25) { let g = 0; for (const b of solids) if (b.y1 <= y + .5 && b.y1 > g && x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r) g = b.y1; return g; }
const STEP = .55;
/** Move an upright capsule. c: {p,v,r,h}. Fills c.ground, c.wall (normal), c.wallTop. */
export function moveCapsule(c, dt, usePropColl = true) {
  const n = Math.max(1, Math.ceil(c.v.length() * dt / .28)), s = dt / n; const was = c.ground; c.ground = false; c.wall = null;
  for (let k = 0; k < n; k++) {
    c.p.addScaledVector(c.v, s); const r = c.r, step = was || c.v.y <= .1 ? STEP : .12;
    const each = b => { if (c.p.x < b.x0 - r || c.p.x > b.x1 + r || c.p.z < b.z0 - r || c.p.z > b.z1 + r || c.p.y > b.y1 || c.p.y + c.h < b.y0) return;
      const cx = clamp(c.p.x, b.x0, b.x1), cz = clamp(c.p.z, b.z0, b.z1); let dx = c.p.x - cx, dz = c.p.z - cz, d = Math.hypot(dx, dz); if (d >= r) return;
      if (c.p.y >= b.y1 - step && c.v.y <= .5) { if (d < r * .8) { c.p.y = b.y1; if (c.v.y < 0) { c.vyHit = c.v.y; c.v.y = 0; } c.ground = true; } return; }
      if (c.p.y + c.h - b.y0 < .5 && c.v.y > 0) { c.p.y = b.y0 - c.h; c.v.y = 0; return; }
      if (d < 1e-4) { const e = [c.p.x - b.x0, b.x1 - c.p.x, c.p.z - b.z0, b.z1 - c.p.z], i = e.indexOf(Math.min(...e)); dx = i === 0 ? -1 : i === 1 ? 1 : 0; dz = i === 2 ? -1 : i === 3 ? 1 : 0; c.p.x += dx * (e[i] + r); c.p.z += dz * (e[i] + r); } else { dx /= d; dz /= d; c.p.x += dx * (r - d); c.p.z += dz * (r - d); }
      const vn = c.v.x * dx + c.v.z * dz; if (vn < 0) { c.v.x -= dx * vn; c.v.z -= dz * vn; } if (!b.prop) { const had = c.wall; c.wall = (had || new V3()).set(dx, 0, dz); c.wallTop = had ? Math.max(c.wallTop, b.y1) : b.y1; c.wallBot = b.y0; } };
    for (const b of solids) each(b); if (usePropColl) for (const p of props) if (!p.dead && p.aabb) each(p.aabb);
    if (c.p.y <= 0) { c.p.y = 0; if (c.v.y < 0) { c.vyHit = c.v.y; c.v.y = 0; } c.ground = true; }
    if (was && !c.ground && c.v.y <= 0) { const g = groundAt(c.p.x, c.p.z, c.p.y, .1); if (c.p.y - g < .35) { c.p.y = g; c.ground = true; } }
  }
  c.p.x = clamp(c.p.x, -53.5, 53.5); c.p.z = clamp(c.p.z, -53.5, 53.5);
}
// ---------- physics props ----------
export const props = []; const debris = []; let boxG, barG, barM, woodM, metM, chunkG;
export function initProps() {
  boxG = new RoundedBoxGeometry(1, 1, 1, 2, .035); barG = new THREE.LatheGeometry([[0, -.5], [.30, -.5], [.32, -.47], [.30, -.44], [.30, -.18], [.325, -.16], [.30, -.13], [.30, .13], [.325, .16], [.30, .18], [.30, .44], [.32, .47], [.30, .5], [.27, .47], [0, .47]].map(a => new THREE.Vector2(...a)), 22);
  woodM = () => burnable(new THREE.MeshStandardMaterial({ ...mats.wood, color: 0xffeedd }), .9); barM = () => burnable(new THREE.MeshStandardMaterial({ ...mats.metal, color: 0xd8301c }), .7); metM = new THREE.MeshStandardMaterial({ ...mats.concrete }); chunkG = new RoundedBoxGeometry(1, 1, 1, 1, .12); resetProps();
}
const _s = new V3();
export function addProp(kind, x, y, z, s = 1) {
  const crate = kind === 'crate', m = new THREE.Mesh(crate ? boxG : barG, crate ? woodM() : barM()); m.scale.setScalar(s); m.castShadow = m.receiveShadow = true; scene.add(m);
  const b = new CANNON.Body({ mass: crate ? 14 * s ** 3 : 16, shape: crate ? new CANNON.Box(new CANNON.Vec3(s / 2, s / 2, s / 2)) : new CANNON.Cylinder(.31, .31, 1, 10), collisionFilterGroup: G.PROP, collisionFilterMask: -1, linearDamping: .08, angularDamping: .2, allowSleep: true, sleepSpeedLimit: .3, sleepTimeLimit: .6 });
  b.position.set(x, y + s / 2, z); b.quaternion.setFromEuler(0, crate ? rand(-.25, .25) : 0, 0); phys.addBody(b); const p = { kind, m, b, s, hp: crate ? 40 : 18, heat: 0, burn: 0, lit: false, e: 0, aabb: { prop: 1 } }; b.addEventListener('collide', e => { const v = Math.abs(e.contact.getImpactVelocityAlongNormal()); if (v > 3) sfx.knock(kind, m.position, v / 14); if (v > 15) p.hitLater = Math.max(p.hitLater || 0, v * 1.6); }); props.push(p); return p;
}
export function resetProps() { for (const p of props) { scene.remove(p.m); phys.removeBody(p.b); p.m.material.dispose(); } props.length = 0;
  for (const [x, z, n] of [[-9, 9, 3], [10, 8, 2], [-17, 3, 3], [15, -4, 2], [-5, -11, 2], [7, 17, 3], [-22, 23, 2], [21, 24, 2]]) for (let i = 0; i < n; i++) addProp('crate', x + (i % 2) * 1.15, i > 1 ? 1.12 : .1, z + (i > 1 ? 0 : rand(-.3, .3)), 1.08);
  for (const [x, z] of [[-11, 10.5], [12, 9], [-15, -6], [9, -14], [18, 14], [-3, 21], [-18, 18], [3, -9.5], [17.5, 1], [-34, -34]]) addProp('barrel', x, x < -30 ? 17.1 : .1, z); }
export function heatProps(p, r, amt) { for (const o of props) { const d = o.m.position.distanceTo(p); if (d < r) o.heat += amt * (1 - d / r * .6); } }
export const hooks = { blast: null };
export function hurtProp(p, dmg, imp, at) { if (p.dead) return; p.hp -= dmg; if (imp) { p.b.wakeUp(); p.b.applyImpulse(new CANNON.Vec3(imp.x, imp.y, imp.z).scale(p.b.mass), new CANNON.Vec3(rand(-.2, .2), rand(.1, .3), rand(-.2, .2))); } if (p.hp <= 0) breakProp(p); }
function breakProp(p) { if (p.dead) return; p.dead = true; scene.remove(p.m); phys.removeBody(p.b); const c = p.m.position.clone(); p.m.material.dispose();
  if (p.kind === 'barrel') { fx.explosion(c, 3.2); scorch(new V3(c.x, groundAt(c.x, c.z, c.y) , c.z), new V3(0, 1, 0), 7); sfx.boom(c, 1); sfx.burstBarrel(c); for (let i = 0; i < 4; i++) { const a = rand(6.28), q = new V3(c.x + Math.cos(a) * rand(.5, 2.4), 0, c.z + Math.sin(a) * rand(.5, 2.4)); q.y = groundAt(q.x, q.z, c.y + .3); groundFire(q, rand(.6, 1.1), rand(4, 8)); } setTimeout(() => hooks.blast?.(c, 6, 60, 13), 60); chunks(c, 5, 'metal', p.burn, 9); }
  else { sfx.crack(c); chunks(c, 9, 'wood', Math.max(p.burn, p.lit ? .35 : 0), 4.5, p.s); if (p.lit) { fx.sparks(c, 30, 5); fx.embers(c, .5, 14, 3); fx.puff(c, new V3(0, 1, 0), 1.6); const q = c.clone(); q.y = groundAt(c.x, c.z, c.y); groundFire(q, .8, 5); sfx.ignite(c); } fx.smoke(c, null, 1.1, 1.4, .25); } }
export function chunks(c, n, kind, burn = 0, speed = 5, s = 1) {
  for (let i = 0; i < n; i++) { while (debris.length > 42) kill(debris[0]); const w = kind === 'wood', a = w ? [rand(.08, .2) * s, rand(.5, .95) * s, .07] : kind === 'metal' ? [rand(.15, .4), rand(.2, .5), .05] : [rand(.1, .32), rand(.08, .25), rand(.1, .3)];
    const m = new THREE.Mesh(chunkG, w ? woodM() : kind === 'metal' ? barM() : metM); m.scale.set(...a); m.castShadow = true; if (m.material.userData.burn) { m.material.userData.burn.uBurn.value = burn; m.material.userData.burn.uHeat.value = burn > 0 ? 1 : 0; }
    const b = new CANNON.Body({ mass: 2, shape: new CANNON.Box(new CANNON.Vec3(...a.map(v => v / 2))), collisionFilterGroup: G.PROP, collisionFilterMask: G.STATIC | G.PROP, angularDamping: .2, linearDamping: .05, sleepSpeedLimit: .4, sleepTimeLimit: .4 }); b.position.set(c.x + rand(-.4, .4) * s, c.y + rand(-.3, .4) * s, c.z + rand(-.4, .4) * s); b.quaternion.setFromEuler(rand(6), rand(6), rand(6)); b.velocity.set(rand(-1, 1) * speed, rand(.3, 1.3) * speed, rand(-1, 1) * speed); b.angularVelocity.set(rand(-9, 9), rand(-9, 9), rand(-9, 9)); phys.addBody(b); scene.add(m); debris.push({ m, b, age: 0, life: rand(6, 10), burn, a }); } }
function kill(d) { const i = debris.indexOf(d); if (i >= 0) debris.splice(i, 1); scene.remove(d.m); phys.removeBody(d.b); if (d.m.material !== metM) d.m.material.dispose(); }
const _p = new V3(), _u = new V3();
export function tickWorld(dt) {
  phys.step(1 / 60, dt, 3);
  for (let i = props.length; i--;) { const p = props[i]; if (p.hitLater && !p.dead) { const v = p.hitLater; p.hitLater = 0; hurtProp(p, v, null); } if (p.dead) { props.splice(i, 1); continue; } p.m.position.copy(p.b.position); p.m.quaternion.copy(p.b.quaternion); if (p.b.aabbNeedsUpdate) p.b.updateAABB(); const l = p.b.aabb.lowerBound, u = p.b.aabb.upperBound; Object.assign(p.aabb, { x0: l.x + .03, y0: l.y, z0: l.z + .03, x1: u.x - .03, y1: u.y - .01, z1: u.z - .03 });
    if (p.m.position.y < -5) { p.dead = true; scene.remove(p.m); phys.removeBody(p.b); continue; }
    if (!p.lit) { p.heat = Math.max(0, p.heat - dt * .12); if (p.heat > 1) { p.lit = true; sfx.ignite(p.m.position); } }
    const B = p.m.material.userData.burn; B.uT.value = time.t; if (!p.lit) { B.uBurn.value = Math.max(B.uBurn.value, p.heat * .12); continue; }
    p.burn += dt / (p.kind === 'crate' ? 11 : 2.6); B.uBurn.value = clamp(p.burn * 1.3); B.uHeat.value = 1; const k = clamp(p.burn * 6 + .25) * clamp((1.25 - p.burn) * 2.5);
    p.e += dt * 17 * k; while (p.e > 1) { p.e--; const s = p.s * .5; _p.set(rand(-s, s), rand(-.2, s), rand(-s, s)).applyQuaternion(p.m.quaternion).add(p.m.position); fx.flame(_p, _u.set(p.b.velocity.x * .5, rand(.4, 1.2) + p.b.velocity.y * .5, p.b.velocity.z * .5), rand(.8, 1.5) * p.s, .6, 1.05); if (Math.random() < .13) fx.smoke(_p.setY(_p.y + 1), _u.set(0, 1.6, 0), 1, 3, .42, .5, .5); if (Math.random() < .25) fx.embers(p.m.position, .5, 1, 4); }
    light(_p.copy(p.m.position).setY(p.m.position.y + 1.2), 9 * k, 11); for (const o of props) if (o !== p && !o.lit && o.m.position.distanceToSquared(p.m.position) < 3.4) o.heat += dt * .5 * k;
    if (p.burn > 1) breakProp(p); }
  for (const d of [...debris]) { d.age += dt; d.m.position.copy(d.b.position); d.m.quaternion.copy(d.b.quaternion); const B = d.m.material.userData.burn; if (B) { B.uT.value = time.t; B.uHeat.value = d.burn > 0 ? clamp(1.2 - d.age / d.life) : 0; if (d.burn > 0) { B.uBurn.value = clamp(d.burn + d.age / d.life * .7); if (Math.random() < dt * 7 * (1 - d.age / d.life)) fx.flame(d.m.position, _u.set(0, .5, 0), rand(.3, .6), .45); } B.uGone.value = clamp((d.age - d.life + 1.2) / 1.2); } else d.m.scale.set(...d.a).multiplyScalar(clamp((d.life - d.age) * 2)); if (d.age > d.life || d.m.position.y < -3) kill(d); }
}
export const lash = {}; // (kept for hooks)
