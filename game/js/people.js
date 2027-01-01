// Draws all people of the county with the hero's techniques: layered PBR cloth and skin, light scattered in skin and hair, faces that differ from person to person,
// skirts, coats and ponytails that swing. Bones, colours and faces live in textures, so everybody is drawn with two calls per pass.
import { hypot } from './num.js';
import * as THREE from 'three';
import { geo, alignArm, knuckle, middle, thumb } from './limbs.js';
import { V3, clamp, renderer, scene, camera, quality, noiseTex, sss, over, overlay, time } from './core.js';
import { mkPose, B as BONES } from './anim.js'; import { hairLight, LOCKS, STRANDS } from './hair.js'; import { wind } from './plants.js';
export const CAST = ['farmer', 'farmhand', 'shopkeeper', 'hunter', 'pastor', 'worker', 'mechanic', 'deputy', 'fireman', 'mother', 'waitress', 'oldlady', 'teacher', 'youngwoman', 'thug', 'thief', 'brute', 'boss'];
const ROWS = 72, TW = 256, PD = 240, FB = 40 /* bones with fingers, cloth and hair follow */, PAR = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 3, 10, 11, 12, 0, 14, 15, 0, 17, 18], NB = 20;
const U = v => ({ value: v }), bo = new Float32Array(TW * ROWS * 4), boT = new THREE.DataTexture(bo, TW, ROWS, THREE.RGBAFormat, THREE.FloatType); boT.needsUpdate = true;
export const models = new Map(), bodies = new Set(); const byRow = new Array(ROWS).fill(null), freeRows = Array.from({ length: ROWS }, (_, i) => ROWS - 1 - i);
export const uPe = { tBo: U(boT), tFa: U(null), tPC: U(null), tPN: U(null), tPD: U(null), tNz: noiseTex, uPt: U(0) };
export const peopleInfo = { n: 0, tris: 0, hair: 0, ms: 0 };
// ---------- faces: 22 ways a head can differ, stored on a lattice round it; every near person gets an own mixture ----------
const FX = 32, SL = 24; let FA = null;
async function loadFaces() {
  const b = await (await fetch('assets/people/faces.bin')).arrayBuffer(), dv = new DataView(b), L = dv.getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 8, L))), z = await unzip(new Uint8Array(b, 8 + L, dv.getUint32(4, true))), [nx, ny, nz] = h.n, A = new Int8Array(z.buffer);
  for (let i = 0; i < A.length; i++) if (i % nx) A[i] += A[i - 1]; const t = new THREE.Data3DTexture(new Uint8Array(FX * ny * nz * SL * 4).fill(128), FX, ny, nz * SL); t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; uPe.tFa.value = t; FA = { h, A, nx, ny, nz, t, own: new Array(SL).fill(null), mix: new Float32Array(nx * ny * nz * 3), out: new Uint8Array(FX * ny * nz * 4) };
}
const AMP = { jaw: 5, chinlong: 5, chinout: 4, cheeks: 5, bones: 3, noselong: 5, nosewide: 2.6, nosehump: 3.2, nosecurve: 2.4, eyesapart: 2.2, eyessize: 1, eyestilt: 1.4, brow: 3.6, mouthwide: 2.4, lips: 1.8, mouthhigh: 2.2, headwide: 6, headlong: 6, forehead: 6, ears: 6, heavy: 5, crooked: 1.6 }, FS = .024;
/** 22 numbers that make a face: the same seed always gives the same person */
export function faceOf(rnd, k = 1.6) { const w = {}; for (const n in AMP) { let g = 0; for (let i = 0; i < 6; i++) g += rnd(); w[n] = clamp((g - 3) * 1.414 * .62, -1.3, 1.3) * (n === 'eyessize' || n === 'eyesapart' ? 1.2 : k); } return w; }
function makeFace(b, slot) {
  const { h, A, nx, ny, nz, mix, out, t } = FA, n = nx * ny * nz, all = h.names; mix.fill(0); let cr = 0, ci = 0;
  for (let a = 0; a < all.length; a++) { const k = (b.face[all[a]] || 0) * AMP[all[a]] * .001 / h.max[a] * h.max[a] / 127; if (all[a] === 'crooked') { cr = k; ci = a; } if (!k) continue; const o = a * n * 3; for (let i = 0, m = n * 3; i < m; i++) mix[i] += A[o + i] * k; }
  const oc = ci * n * 3; for (let z = 0, q = 0; z < nz; z++) for (let y = 0; y < ny; y++) { const r = (z * ny + y) * nx; for (let i = 0; i < FX; i++, q += 4) { const s = i / (FX - 1) * 2 - 1, g = s < 0 ? -1 : 1, x = Math.abs(s) * (nx - 1), j = Math.min(x | 0, nx - 2), f = x - j, L = c => mix[c * n + r + j] * (1 - f) + mix[c * n + r + j + 1] * f, c = (A[oc + r + j] * (1 - f) + A[oc + r + j + 1] * f) * cr; out[q] = ((L(0) - c) * g + c) / FS * 127 + 128.5; out[q + 1] = L(1) / FS * 127 + 128.5; out[q + 2] = L(2) / FS * 127 + 128.5; out[q + 3] = 255; } }
  const gl = renderer.getContext(), st = renderer.state, id = renderer.properties.get(t).__webglTexture; if (!id) { t.image.data.set(out, slot * out.length); t.needsUpdate = true; return; } const px = (a, v) => st.pixelStorei ? st.pixelStorei(a, v) : gl.pixelStorei(a, v); st.activeTexture(gl.TEXTURE0); st.bindTexture(gl.TEXTURE_3D, id); px(gl.UNPACK_FLIP_Y_WEBGL, false); px(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); px(gl.UNPACK_ALIGNMENT, 4); gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, slot * nz, FX, ny, nz, gl.RGBA, gl.UNSIGNED_BYTE, out); st.unbindTexture();
}
// ---------- files ----------
const unzip = async a => new Uint8Array(await new Response(new Blob([a]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
async function loadModel(name, layer) {
  const b = await (await fetch(`assets/people/${name}.bin`)).arrayBuffer(), L = new DataView(b).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, L))), z = await unzip(new Uint8Array(b, 4 + L)); let o = 0;
  const get = (T, n, w = 0) => { const a = new T(z.buffer, o, n); o += a.byteLength + 3 & ~3; if (w) for (let i = w; i < n; i++) a[i] += a[i - w]; return a; }, nv = h.nv, p = get(Int16Array, nv * 4, 4), n = get(Int8Array, nv * 4, 4), u = get(Uint16Array, nv * 2, 2), bi = get(Uint8Array, nv * 4), bw = get(Uint8Array, nv * 4), m = get(Int8Array, nv * 12), ix = h.lod.map(c => get(Uint16Array, c, 1));
  const g = new THREE.BufferGeometry(), at = (g, k, a, s, nn = true) => g.setAttribute(k, new THREE.BufferAttribute(a, s, nn)), P = new Int16Array(nv * 3), F = [0, 1, 2].map(() => new Int8Array(nv * 4)); let ex = 0, ec = 0; for (let i = 0; i < nv; i++) { P[i * 3] = p[i * 4]; P[i * 3 + 1] = p[i * 4 + 1]; P[i * 3 + 2] = p[i * 4 + 2]; for (let k = 0; k < 3; k++) for (let c = 0; c < 4; c++) F[k][i * 4 + c] = m[i * 12 + k * 4 + c]; if ((m[i * 12 + 11] >> 3 & 15) === 13 && p[i * 4] > 0) { ex += p[i * 4] / 32767 * 1.3; ec++; } }
  for (let i = 0; i < nv; i++) bw[i * 4 + 3] = Math.max(0, n[i * 4 + 3]) * 2; at(g, 'position', P, 3); at(g, 'normal', n, 4); at(g, 'uv', u, 2); at(g, 'aB', bi, 4, false); at(g, 'aW', bw, 4); at(g, 'aF', F[0], 4); at(g, 'aL', F[1], 4); at(g, 'aT', F[2], 4); const I = new Uint32Array(ix.reduce((a, l) => a + l.length, 0)), lod = []; { let k = 0; for (const l of ix) { I.set(l, k); lod.push([k, l.length]); k += l.length; } } g.setIndex(new THREE.BufferAttribute(I, 1));
  const M = { name, layer, h, g, lod, ex: ec ? ex / ec : .032, k: (h.top - h.eye[1]) / .127 };
  if (h.hair) { // cards: two edges for every node; the order is mixed, brows and beards first, so that the first part of the list is a thinner version of the whole
    const H = h.hair, N = H.n, hp = get(Int16Array, N * 4, 4), hs = get(Int8Array, N * 4, 4), hn = get(Int8Array, N * 4, 4), ht = get(Int8Array, N * 4, 4), hb = get(Uint8Array, N * 4), hw = get(Uint8Array, N * 4), hm = get(Int8Array, N * 12), hc = get(Uint8Array, H.cards), V = N * 2, q = new THREE.BufferGeometry(), A = { p: new Int16Array(V * 3), u: new Uint16Array(V * 2), s: new Int8Array(V * 4), n: new Int8Array(V * 4), t: new Int8Array(V * 4), b: new Uint8Array(V * 4), w: new Uint8Array(V * 4), f: [0, 1, 2].map(() => new Int8Array(V * 4)) }, first = []; let j = 0;
    for (let c = 0; c < H.cards; c++) { first.push(j); let len = 0; for (let k = 1; k < hc[c]; k++) { const a = (j + k) * 4, e = a - 4; len += hypot(hp[a] - hp[e], hp[a + 1] - hp[e + 1], hp[a + 2] - hp[e + 2]); } const lq = clamp(Math.round(len / 32767 * 1.3 / .02), 0, 15), gr = hs[j * 4 + 3] >> 4 & 7, brow = gr === 3 && hp[j * 4 + 1] / 32767 * 1.3 + 1 > h.eye[1] - .004; let wd = 0; for (let k = 0; k < hc[c]; k++) { const a = (j + k) * 4; wd = Math.max(wd, hypot(hs[a], hs[a + 1], hs[a + 2]) / 127 * .05); } const cls = clamp(Math.round(((brow ? wd / .0009 : gr === 3 ? wd / .0010 : wd / .00145) - 3) / 1.5), 0, 7), rw = (Math.floor((ht[j * 4 + 3] * .5 + 63.5) / 8) & 15) + cls * 16 - 64; // length in steps of 2 cm; width gives the number of locks
      for (let k = 0; k < hc[c]; k++, j++) for (const e of [0, 1]) { const v = j * 2 + e, i4 = v * 4, a = j * 4, r = hs[a + 3], sg = e ? 1 : -1, lock = r & 7, fl = r >> 3 & 1; for (let x = 0; x < 3; x++) { A.p[v * 3 + x] = hp[a + x]; A.s[i4 + x] = hs[a + x] * sg; } A.s[i4 + 3] = (brow ? 7 : gr) | lq << 3; const lo = lock / 8 + .004, hi = (lock + 1) / 8 - .004; A.u[v * 2] = Math.round((e ^ fl ? hi : lo) * 65535); A.u[v * 2 + 1] = clamp(hp[a + 3] / 32767, 0, 1) * 65535; for (let x = 0; x < 4; x++) { A.n[i4 + x] = hn[a + x]; A.t[i4 + x] = x < 3 ? ht[a + x] : rw; A.b[i4 + x] = hb[a + x]; A.w[i4 + x] = x < 3 ? hw[a + x] : Math.max(0, hn[a + 3]) * 2; for (let y = 0; y < 3; y++) A.f[y][i4 + x] = hm[j * 12 + y * 4 + x]; } } }
    const sd = c => { const s = Math.sin(c * 12.9898 + 4.1) * 43758.5453; return s - Math.floor(s); }, pr = first.map((f, c) => [sd(c) * ((hs[f * 4 + 3] >> 4 & 7) === 3 ? .55 : 1), c]).sort((a, b) => a[0] - b[0]), X = [], pre = [0]; for (const [, c] of pr) { for (let k = 0; k < hc[c] - 1; k++) { const a = (first[c] + k) * 2; X.push(a, a + 1, a + 3, a, a + 3, a + 2); } pre.push(X.length); }
    at(q, 'position', A.p, 3); at(q, 'normal', A.n, 4); at(q, 'uv', A.u, 2); at(q, 'aB', A.b, 4, false); at(q, 'aW', A.w, 4); at(q, 'aF', A.f[0], 4); at(q, 'aL', A.f[1], 4); at(q, 'aT', A.f[2], 4); at(q, 'aS', A.s, 4); at(q, 'aG', A.t, 4); q.setIndex(new THREE.BufferAttribute(new Uint32Array(X), 1)); M.hg = q; M.pre = Uint32Array.from(pre); }
  // rest directions of the limbs against the T-pose; spl: how far the fingers are spread
  const spl = new Float32Array(h.bones.length), J = h.joints, bx = Object.fromEntries(h.bones.map((n, i) => [n, i])), nb = h.bones.length, Al = Array.from({ length: nb }, () => new THREE.Quaternion()), d = new V3(), D = (a, c, x, y) => { d.set(J[bx[c]][0] - J[bx[a]][0], J[bx[c]][1] - J[bx[a]][1], J[bx[c]][2] - J[bx[a]][2]).normalize(); Al[bx[a]].setFromUnitVectors(d, new V3(x, y, 0)); };
  let rho = 0; for (const [s, x] of [['Left', 1], ['Right', -1]]) { const V = n => new V3(...J[bx[s + n]]); rho += alignArm(x, V('Arm'), V('ForeArm'), V('Hand'), V('HandMiddle1'), V('HandIndex1'), V('HandLittle1'), ['Arm', 'ForeArm', 'Hand'].map(n => Al[bx[s + n]])) / 2; D(s + 'UpLeg', s + 'Leg', 0, -1); D(s + 'Leg', s + 'Foot', 0, -1); for (const n of ['Thumb', 'Index', 'Middle', 'Ring', 'Little']) for (const f of [n + 1, n + 2]) { const i = bx[s + 'Hand' + f], a = J[bx[s + 'Hand' + n + 1]], e = J[bx[s + 'Hand' + n + 2]]; Al[i].copy(Al[bx[s + 'Hand']]); d.set(e[0] - a[0], e[1] - a[1], e[2] - a[2]).applyQuaternion(Al[i]); spl[i] = Math.atan2(d.z, d.x * x) * x; if (n === 'Thumb') (M.td ||= [])[(x < 0 ? 2 : 0) + (f === n + 2 ? 1 : 0)] = d.clone().normalize(); } }
  Object.assign(M, { J, Al, spl, bx, nb, hip: new V3(...J[0]), order: BONES.map(n => bx[n]) }); M.geo = geo(J, Al); M.geo.rho = rho; if (M.order.some((v, i) => v !== i)) throw new Error('bone order ' + name); models.set(name, M); return M;
}
async function pictures(k, srgb, Q) {
  const o = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }, n = CAST.length, t = new THREE.DataArrayTexture(null, Q, Q, n); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.source.dataReady = false; t.needsUpdate = true; renderer.initTexture(t);
  const gl = renderer.getContext(), st = renderer.state, px = (a, b) => st.pixelStorei ? st.pixelStorei(a, b) : gl.pixelStorei(a, b), id = renderer.properties.get(t).__webglTexture;
  await Promise.all(CAST.map(async (nm, i) => { const f = await (await fetch(`assets/people/${nm}_${k}.webp`)).blob(), b = await createImageBitmap(f, Q === 1024 ? o : { ...o, resizeWidth: Q, resizeHeight: Q, resizeQuality: 'medium' }); st.activeTexture(gl.TEXTURE0); st.bindTexture(gl.TEXTURE_2D_ARRAY, id); px(gl.UNPACK_FLIP_Y_WEBGL, false); px(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, Q, Q, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); b.close(); }));
  st.bindTexture(gl.TEXTURE_2D_ARRAY, id); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); st.unbindTexture(); t.source.dataReady = true; t.anisotropy = 4; return t;
}
// ---------- shaders ----------
const VP = `uniform highp sampler2D tBo;uniform highp sampler3D tFa;attribute vec4 aB,aW,aF,aL,aT;
vec4 pd(int r,int i){return texelFetch(tBo,ivec2(${PD}+i,r),0);}
vec3 fld(vec3 q,float s){if(q.y<-1.95)return vec3(0.);vec3 u=vec3(.5+.5*sign(q.x)*pow(min(abs(q.x)/1.15,1.),.6897),clamp((q.y+1.95)/3.6,0.,1.),pow(clamp((q.z+2.3)/3.05,0.,1.),1.6129));return(texture(tFa,vec3(u.x*31./32.+.5/32.,u.y*55./56.+.5/56.,(s*32.+.5+u.z*31.)/${(32 * SL).toFixed(1)})).xyz*255.-128.5)*${(FS / 127).toFixed(8)};}
/** model space, then the own face, then the bones. hd: 1 for things that move as a whole with the eye */
void bend(int r,inout vec3 p,inout vec3 n,inout vec3 t,bool nrm){vec4 a=vec4(0.),b=vec4(0.),c=vec4(0.),wt=vec4(aW.xyz,1.-aW.x-aW.y-aW.z);for(int k=0;k<4;k++){float w=wt[k];if(w<.002)continue;int o=int(aB[k]+.5)*3;a+=w*texelFetch(tBo,ivec2(o,r),0);b+=w*texelFetch(tBo,ivec2(o+1,r),0);c+=w*texelFetch(tBo,ivec2(o+2,r),0);}vec4 q=vec4(p,1.);p=vec3(dot(a,q),dot(b,q),dot(c,q));if(nrm){n=vec3(dot(a.xyz,n),dot(b.xyz,n),dot(c.xyz,n));t=vec3(dot(a.xyz,t),dot(b.xyz,t),dot(c.xyz,t));}}
vec3 face(int r,vec3 p,inout vec3 n,bool nrm){vec4 e=pd(r,8),m=pd(r,0);if(m.y<0.||m.z<=0.||p.y<e.x-.2*e.z)return vec3(0.);float k=.1*e.z;vec3 q=(p-vec3(0.,e.xy))/k,d=fld(q,m.y);if(nrm){float h=.045;vec3 g=vec3(dot(fld(q+vec3(h,0.,0.),m.y),n),dot(fld(q+vec3(0.,h,0.),m.y),n),dot(fld(q+vec3(0.,0.,h),m.y),n))-dot(d,n);n=normalize(n-g*m.z/(h*.1));}return d*e.z*m.z;}
`;
const GONE = 'vec3(0.,-9e3,0.)';
/** body and clothes: position and normal in the world */
const BV = nrm => `int pr=int(getIndirectIndex(gl_DrawID));vec4 m0=pd(pr,0),m1=pd(pr,1),m6=pd(pr,6),m7=pd(pr,7);int ii=int(aT.w*127.+.5),ti=ii&7,kn=ii>>3,i2=int(aL.w*127.+.5),pt=i2>>5,fg=int(m1.a+.5);
vec3 fp=position*1.3+vec3(0.,1.,0.),fn=normal,ft=vec3(1.,0.,0.);vec3 rp=fp;vec4 mm=pd(pr,9);fp+=aF.xyz*(mm.x*pd(pr,5).a)+aL.xyz*(mm.x*pd(pr,4).a)+aT.xyz*(mm.x*m6.a);
if(kn==13){vec3 c=vec3(sign(fp.x)*m6.x,m6.yz),d=fp-c;float cy=cos(m7.x),sy=sin(m7.x),cx=cos(m7.y),sx=sin(m7.y);d=vec3(d.x*cy+d.z*sy,d.y,d.z*cy-d.x*sy);d=vec3(d.x,d.y*cx-d.z*sx,d.z*cx+d.y*sx);vec3 nn=vec3(fn.x*cy+fn.z*sy,fn.y,fn.z*cy-fn.x*sy);fn=vec3(nn.x,nn.y*cx-nn.z*sx,nn.z*cx+nn.y*sx);vec3 dm=fn;fp=c+d+face(pr,c,dm,false);}else fp+=face(pr,fp,fn,${nrm});
if(m7.z!=0.){float gy=(rp.y-1.06)/.17;fp+=fn*(m7.z*exp(-gy*gy)*step(abs(rp.x),.24));}
if(rp.y<.13&&abs(rp.x)<.45){vec4 tb=pd(pr,10);float a=(rp.x>0.?tb.x:tb.y)*smoothstep(tb.z-.03,tb.z+.028,rp.z);if(a>.01){float c=cos(a),s=sin(a),y=fp.y-tb.w,z=fp.z-tb.z;fp.yz=vec2(tb.w+y*c+z*s,tb.z+z*c-y*s);fn.yz=vec2(fn.y*c+fn.z*s,fn.z*c-fn.y*s);}}
bend(pr,fp,fn,ft,${nrm});if((pt==1&&(fg&1)!=0)||(pt==2&&(fg&2)!=0)||(pt==3&&(fg&8)!=0))fp=${GONE};
`;
const HV = nrm => `int pr=int(getIndirectIndex(gl_DrawID));vec4 m0=pd(pr,0),m1=pd(pr,1),mm=pd(pr,9);int gi=int(aS.w*127.+.5),gp=gi&7,fg=int(m1.a+.5);float clen=float(gi>>3)*.02;vec3 fp=position*1.3+vec3(0.,1.,0.);fp+=aF.xyz*(mm.y*pd(pr,5).a)+aL.xyz*(mm.y*pd(pr,4).a)+aT.xyz*(mm.y*pd(pr,6).a);
vec3 fn=normal/1.15,ft=aG.xyz,dm=fn;float sc=.025*(gp==3||gp==7?mix(1.,mm.w,.5):mm.w);fp+=face(pr,fp,dm,false)+aS.xyz*sc;
bend(pr,fp,fn,ft,true);if((gp>=4&&gp<7&&(fg&1)==0)||(gp==3&&(fg&4)!=0)||m0.w>.25)fp=${GONE};
`;
const FPARS = `flat in vec4 vA,vB;flat in vec3 vTi;in vec3 vRp;in vec2 vPu;in float vTh,vAo;uniform mediump sampler2DArray tPC,tPN,tPD;uniform sampler2D tNz;uniform float uPt;float gThin=0.,gCh=0.;bool gSk=false;vec4 gPn=vec4(.5),gDt=vec4(.5);vec3 gEm=vec3(0.);int gK=0;
mat3 pFrame(vec3 P,vec3 N,vec2 u){vec3 a=dFdx(P),b=dFdy(P);vec2 s=dFdx(u),t=dFdy(u);vec3 q=cross(b,N),p=cross(N,a),T=q*s.x+p*t.x,B=q*s.y+p*t.y;float d=max(dot(T,T),dot(B,B));float k=d==0.?0.:inversesqrt(d);return mat3(T*k,B*k,N);}
`;
//                    plain skin jersey denim flannel canvas tweed leather felt straw rubber metal mesh eye teeth lash
const KC = [0, .35, .8, .75, .7, .65, .8, .5, .8, .9, .5, .8, 1, 0, 0, 0], KN = [0, .38, .85, .9, .7, .7, 1, .55, .7, 1, .6, .7, 1, 0, 0, 0], KF = [0, .03, .5, .3, .7, .3, .75, .08, .9, .15, .05, 0, .2, 0, 0, 0], KR = [.7, 0, .86, .84, .9, .8, .92, .55, .95, .7, .7, .34, .8, .1, .35, .7];
const arr = (n, a) => `const float ${n}[16]=float[16](${a.map(x => x.toFixed(3)).join(',')});`;
const DIFF = 'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );';
function bodyMat() {
  const low = quality.level === 'low', m = new THREE[low ? 'MeshStandardMaterial' : 'MeshPhysicalMaterial'](low ? { side: THREE.DoubleSide, roughness: 1, metalness: 1 } : { roughness: 1, metalness: 1, side: THREE.DoubleSide, sheen: 1, sheenRoughness: .75, clearcoat: 1, clearcoatRoughness: .1, specularIntensity: .9 }); m.name = 'People'; const LP = THREE.ShaderChunk.lights_physical_pars_fragment; if (!LP.includes(DIFF)) throw new Error('Lighting code changed');
  m.onBeforeCompile = s => { Object.assign(s.uniforms, uPe); s.defines = { ...s.defines };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nflat out vec4 vA,vB;flat out vec3 vTi;out vec3 vRp;out vec2 vPu;out float vTh,vAo;\n' + VP).replace('#include <beginnormal_vertex>', BV('true') + `vec3 objectNormal=normalize(fn);vA=vec4(m0.x,float(kn),exp2(float(i2&31)*.25-4.),m0.w);vB=vec4(pd(pr,2).a,pd(pr,3).a,m7.w,pd(pr,8).a);vTi=ti==0?vec3(1.):pd(pr,ti).rgb;vRp=rp;vPu=uv;vTh=aF.w;vAo=aW.w;`).replace('#include <begin_vertex>', 'vec3 transformed=fp;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FPARS + arr('KC', KC) + arr('KN', KN) + arr('KF', KF))
      .replace('#include <lights_physical_pars_fragment>', LP.replace(DIFF, 'if(gSk){float nlR=dot(geometryNormal,directLight.direction);vec3 wr=vec3(.135,.085,.06);reflectedLight.directDiffuse+=directLight.color*pow(clamp((nlR+wr)/(1.+wr),0.,1.),vec3(1.15))*diffuseBRDF*(1.-F);float tb=pow(saturate(dot(geometryViewDir,-normalize(directLight.direction+geometryNormal*.25))),3.);reflectedLight.directDiffuse+=directLight.color*vec3(.42,.095,.04)*gThin*gThin*(tb*.42+.05*saturate(-nlR));}else ' + DIFF))
      .replace('#include <map_fragment>', `gK=int(vA.y+.5);vec4 pc=texture(tPC,vec3(vPu,vA.x));if(pc.a<(gK==15?.42:.5))discard;gPn=texture(tPN,vec3(vPu,vA.x));if(gK>0&&gK<13)gDt=texture(tPD,vec3(vPu*vA.z*25.,float(gK-1)));gSk=gK==1;
vec3 nz=texture2D(tNz,vRp.xy*1.7+vRp.z).rgb;float bV=clamp((nz.r*.3+nz.g*.45+nz.b*.25-.25)*2.,0.,1.);if(vA.w>0.){if(bV<vA.w*1.1-.05)discard;}gCh=smoothstep(bV-.05,bV+.12,vB.x*1.15)*smoothstep(0.,.03,vB.x);
vec3 al=pc.rgb*vTi*mix(1.,gDt.b*2.,KC[gK]);al*=mix(1.,.045+.05*nz.b,gCh);al=mix(al,vec3(.020,.017,.015),clamp(vB.z*(.35+1.1*nz.g),0.,.85)*(gK==13?0.:1.));if(gK>1&&gK<7)al*=.88;if(gK==13)al=mix(vec3(dot(al,vec3(.3,.59,.11))),al,.62)*.92;if(gK==15)al=al*.7+.012;diffuseColor.rgb=al;
{float ed=smoothstep(.06,0.,abs(bV-vB.x*1.15))*step(.01,vB.x),ve=gCh*smoothstep(.05,0.,abs(nz.b-.5))*smoothstep(.45,.75,nz.g);gEm=(ed*.9+ve*.75*(.65+.35*sin(uPt*7.+nz.g*30.)))*vB.y*vec3(1.9,.36,.035);}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=gK==13?.08:gPn.b+(gDt.a-.5)*.45*KC[gK];if(vB.w>0.&&gK!=13)roughnessFactor=mix(roughnessFactor,min(roughnessFactor,.22),vB.w);roughnessFactor=clamp(mix(roughnessFactor,.95,gCh),.05,1.);gThin=gSk?max(vTh,0.)*(1.-gCh):0.;`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gK==1?0.:clamp(vTh,0.,1.)*(1.-gCh);')
      .replace('#include <normal_fragment_maps>', `{vec2 q=(gPn.xy*2.-1.)*vec2(1.,-1.)+(gDt.xy*2.-1.)*KN[gK]*vec2(1.,1.);normal=normalize(pFrame(-vViewPosition,normal,vPu)*vec3(q*faceDirection,1.));}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=gEm;')
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
#ifdef USE_SHEEN
material.sheenColor=min(vec3(1.),sqrt(max(diffuseColor.rgb,0.))*.28+.02)*KF[gK]*(1.-gCh);material.sheenRoughness=.72;
#endif
#ifdef USE_CLEARCOAT
material.clearcoat=gK==13||gK==14?1.:gK==7?.18:gSk?.14:0.;material.clearcoatRoughness=gK==13?.03:gK==14?.12:.36;
#endif
if(gSk){material.specularF90=.8;}`)
      .replace('#include <aomap_fragment>', `{float ao=clamp(min(vAo,gPn.a),0.,1.);reflectedLight.indirectDiffuse*=gSk?pow(vec3(ao),vec3(.72,1.,1.12)):vec3(ao);
#ifdef USE_SHEEN
sheenSpecularIndirect*=ao;
#endif
#ifdef USE_CLEARCOAT
clearcoatSpecularIndirect*=mix(ao,1.,.3);
#endif
float so=clamp(pow(clamp(dot(geometryNormal,geometryViewDir),0.,1.)+ao,exp2(-16.*material.roughness-1.))-1.+ao,0.,1.);reflectedLight.indirectSpecular*=so;reflectedLight.directDiffuse*=mix(1.,ao,.35);reflectedLight.directSpecular*=mix(1.,ao,.5);}
#include <aomap_fragment>`)
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a=gSk?2.+clamp(dot(totalSpecular,vec3(.333))/max(dot(outgoingLight,vec3(.333)),1e-4),0.,1.):1.;'); };
  m.customProgramCacheKey = () => 'people' + quality.level; return m;
}
function hairMat(soft) {
  const m = new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide, roughness: .55, metalness: 0, specularIntensity: .35, ...(soft ? {} : { alphaTest: .42, alphaToCoverage: true }) }); m.name = 'PeopleHair';
  m.onBeforeCompile = s => { Object.assign(s.uniforms, uPe, STRANDS);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aS,aG;flat out vec4 vH,vB;out vec4 vK;out float vX;out vec3 vT,vBd;out vec2 vPu;\n' + VP).replace('#include <beginnormal_vertex>', HV('true') + 'vec3 objectNormal=normalize(fn+1e-4);{vec4 h=pd(pr,3);int q=int(round(aG.w*127.))+64;vH=vec4(gp==7?mix(h.rgb*.62,vec3(.030,.022,.016),.30):gp==3?h.rgb*.82:h.rgb,(float(q&15)+.5)/16.);vX=(fract(uv.x*8.)-.032)/.936;vB=vec4(pd(pr,2).a,h.a,pd(pr,7).w,clen);vK=vec4(aW.w,uv.y,3.+1.5*float(q>>4),mm.z);}vT=mat3(viewMatrix)*ft;vBd=mat3(viewMatrix)*fn;vPu=uv;').replace('#include <begin_vertex>', 'vec3 transformed=fp;').replace('#include <project_vertex>', '#include <project_vertex>\n{float l=length(mvPosition.xyz);vec4 q=projectionMatrix*vec4(mvPosition.xyz*(1.-(gp==3||gp==7?.0055:.002)/max(l,.05)),1.);gl_Position.z=q.z/q.w*gl_Position.w;}');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nflat in vec4 vH,vB;in vec4 vK;in float vX;in vec3 vT,vBd;in vec2 vPu;uniform sampler2D tStr,tNz;\n' + LOCKS).replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>' + hairLight)
      .replace('#include <map_fragment>', `vec4 st=texture2D(tStr,vPu);float rn=vH.a+floor(vPu.x*8.)*.0173,ln=max(vB.w,.012);vec3 lk=locks(vX,vK.y,vK.y*ln,ln,rn,floor(vK.z),vK.w);{vec2 hd=max(abs(dFdx(vPu)),abs(dFdy(vPu)))*vec2(2048.,1024.);float mp=max(0.,log2(max(hd.x,hd.y)));diffuseColor.a=clamp(st.a*(1.+.40*mp),0.,1.)*lk.x;}
{vec3 hc=vH.rgb;float v=vK.y,gy=dot(hc,vec3(.333)),tn=lk.y;diffuseColor.rgb=mix(hc*.45,hc*1.40,clamp(st.r*st.r*.50+.5+tn*.95+.14*smoothstep(.1,.9,v)-.12,0.,1.))*mix(.66,1.,smoothstep(0.,.22,v));diffuseColor.rgb*=mix(vec3(1.),vec3(1.05,1.,.92),clamp(tn*2.,0.,1.));float cz=clamp(vB.x*1.4,0.,1.);diffuseColor.rgb*=1.-.93*cz;diffuseColor.a*=1.-cz*step(.35,st.r*.6+vH.a*.4);}
gOcc=vK.x*mix(.42,1.,st.g);hA=vK.x/1.9;hBd=vBd;`)
      .replace('#include <normal_fragment_maps>', 'gT=normalize(vT);normal=normalize(vNormal);{vec3 sd=normalize(cross(normal,gT)+1e-5);gT=normalize(gT+normal*(st.r-.5)*.30+sd*(st.b-.5)*.10+normal*lk.y*.16);normal=normalize(normal+sd*((st.b*2.-1.)*.30+lk.z*.55));}gC=max(diffuseColor.rgb,vec3(1e-4));diffuseColor.rgb=pow(gC,vec3(.62));')
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse*=gOcc;
#ifdef USE_ENVMAP
{vec3 V=geometryViewDir,nh=normalize(V-gT*dot(V,gT));float gr=pow(max(1.-abs(dot(V,normalize(vNormal))),0.),2.);vec3 r1=getIBLRadiance(V,normalize(nh+gT*.10+normal*.35),.34),r2=getIBLRadiance(V,normalize(nh-gT*.16+normal*.5),.55);reflectedLight.indirectSpecular=(r1*(.055+.10*gr)+r2*pow(gC,vec3(.42))*.22)*gOcc*gOcc*mix(.45,1.25,st.r);}
#else
reflectedLight.indirectSpecular*=gOcc*gOcc*.6;
#endif
#include <aomap_fragment>`); }; m.customProgramCacheKey = () => 'peopleHair' + (soft ? 's' : ''); return soft ? overlay(m) : m;
}
function depthMat(hair) {
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); m.onBeforeCompile = s => { Object.assign(s.uniforms, uPe, STRANDS); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + (hair ? 'attribute vec4 aS,aG;out vec2 vPu;\n' : '') + VP).replace('#include <begin_vertex>', (hair ? HV('false') + 'vPu=uv;' : BV('false')) + 'vec3 transformed=fp;'); if (hair) s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nin vec2 vPu;uniform sampler2D tStr;').replace('#include <map_fragment>', 'if(texture2D(tStr,vPu).a<.5)discard;'); }; m.customProgramCacheKey = () => 'peopleDepth' + (hair ? 'h' : ''); return m;
}
// ---------- one mesh for all bodies, one for all hair ----------
const pm = new THREE.Matrix4(), fr = new THREE.Frustum(), LODS = [7, 20, 60, 240]; export const lodK = { value: 1 };
class Crowd extends THREE.BatchedMesh {
  constructor(v, i, mat, hair) { super(ROWS, v, i, mat); this.hair = hair; this.perObjectFrustumCulled = false; this.sortObjects = false; this.frustumCulled = false; this.castShadow = this.receiveShadow = true; }
  _updateDrawParameters(cam, geometry) {
    if (!geometry.index) { this._multiDrawCount = 0; return; } const S = this._multiDrawStarts, C = this._multiDrawCounts, ix = this._indirectTexture.image.data, GI = this._geometryInfo, by = geometry.index.array.BYTES_PER_ELEMENT, shadow = !cam.isPerspectiveCamera, soft = this.soft, pl = fr.planes; let n = 0, tris = 0; pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); fr.setFromProjectionMatrix(pm, cam.coordinateSystem, cam.reversedDepth);
    for (const b of bodies) { if (!b.on || b.hide) continue; const M = b.m, d = b.dist; if (this.hair && !M.hg || soft && d > sss.reach + .4 || shadow && d > 55) continue; const c = b.mid; let ok = true; for (let i = 0; i < 6; i++) { const p = pl[i]; if (p.normal.x * c.x + p.normal.y * c.y + p.normal.z * c.z + p.constant < -1.25) { ok = false; break; } } if (!ok) continue; let k = b.lod; if (shadow) k = Math.min(3, k + 1);
      if (this.hair) { if (k > 2 && d > 90) continue; const g = GI[M.hid], f = Math.floor(M.pre.length - 1) * (shadow ? [.4, .4, .25, .1][k] : b.hf), e = M.pre[Math.max(1, f | 0)]; S[n] = g.start * by; C[n] = e; tris += e; } else { const g = GI[M.gid], [o, c] = M.lod[k]; S[n] = (g.start + o) * by; C[n] = c; tris += c; } ix[n] = b.row; n++; }
    this._multiDrawCount = n; this._multiDrawBytesPerElement = by; this._indirectTexture.needsUpdate = true; if (!shadow && !soft) { if (this.hair) peopleInfo.hair = tris / 3; else { peopleInfo.tris = tris / 3; peopleInfo.drawn = n; } } }
}
let body, hair, fine;
export async function loadPeople() {
  const Q = quality.level === 'low' ? 512 : 1024, L = await Promise.all([...CAST.map((n, i) => loadModel(n, i)), pictures('c', true, Q).then(t => { uPe.tPC.value = t; }), pictures('n', false, Q).then(t => { uPe.tPN.value = t; }), loadFaces(), (await import('./terrain.js')).loadLayers([['../people/detail.webp', 12, 1]], 0, quality.level === 'low' ? 256 : 512, false).then(t => { uPe.tPD.value = t; t.anisotropy = 4; })]);
  const all = L.slice(0, CAST.length), id = new THREE.Matrix4(), mk = (key, mat, h) => { let v = 0, i = 0; for (const m of all) if (m[key]) { v += m[key].attributes.position.count; i += m[key].index.count; } const B = new Crowd(v + 8, i + 8, mat, h); for (const m of all) if (m[key]) { m[h ? 'hid' : 'gid'] = B.addGeometry(m[key]); m[key] = h ? true : null; } for (let r = 0; r < ROWS; r++) B.setMatrixAt(B.addInstance(0), id); B.customDepthMaterial = depthMat(h); B.name = h ? 'PeopleHair' : 'People'; scene.add(B); return B; };
  body = mk('g', bodyMat(), false); hair = mk('hg', hairMat(false), true); hair.renderOrder = 1;
  if (quality.level !== 'low') { fine = new Crowd(8, 8, hairMat(true), true); fine.addGeometry(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)).setIndex([0, 1, 2])); fine.soft = true; fine.geometry = hair.geometry; fine._geometryInfo = hair._geometryInfo; fine._matricesTexture = hair._matricesTexture; fine.castShadow = false; fine.layers.set(over.layer); fine.renderOrder = 2; scene.add(fine); }
}
// ---------- one person ----------
const Qt = THREE.Quaternion, qa = new Qt(), qb = new Qt(), qc = new Qt(), qr = new Qt(), va = new V3(), vb = new V3(), vc = new V3(), ZX = new V3(0, 0, 1), YX = new V3(0, 1, 0), XX = new V3(1, 0, 0), _e = new THREE.Euler(0, 0, 0, 'YXZ');
const CURL = { worker: 1, teacher: .1, oldlady: .55, farmhand: .15, youngwoman: .22 };
const lin = h => { const c = new THREE.Color('#' + h); return [c.r, c.g, c.b]; };
export const rng = s => { s = (s * 2654435761 ^ 0x9e3779b9) >>> 0; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const SKIN = ['ffffff', 'fbeee4', 'f4e2d4', 'fff6ee', 'f0dac8', 'e4c8ac', 'cfab88'], HAIRS = { grey: ['9c968c', 'b8b2a8', '7d766c', 'cfc9be', '8d8478'], dark: ['1a1614', '221c18', '2c2622'], any: ['4a3423', '2c211a', '6b4a2c', '7a5632', '3a2a1e', '9c7a4c', '5a3a22', '6e4226', '1f1a17', '5e4c3a'] };
const put4 = (i, a, b, c, d) => { bo[i] = a; bo[i + 1] = b; bo[i + 2] = c; bo[i + 3] = d; }, put3 = (i, v, d) => { bo[i] = v[0]; bo[i + 1] = v[1]; bo[i + 2] = v[2]; bo[i + 3] = d; };
export class Body {
  /** o: model, seed; hat, glasses, beard (false hides them), tints {n: 'rrggbb'}, height */
  constructor(o) {
    const M = this.m = models.get(o.model), r = rng(o.seed ?? Math.random() * 1e6 | 0), h = M.h; this.o = o; this.row = freeRows.pop(); this.on = this.row !== undefined; if (this.on) byRow[this.row] = this; bodies.add(this);
    this.root = new THREE.Object3D(); this.p = mkPose(); this.hp = M.hip.clone(); this.J = new Float32Array(M.nb * 3); this.Q = new Float32Array(M.nb * 4); this.fist = [.25, .25]; this.curl = [0, 0]; this.toe = [0, 0]; this.mid = new V3(); this.dist = 1e3; this.lod = 3; this.hf = 1; this.hw = 1; this.slot = -1; this.fw = 0; this.face = faceOf(r, o.faceK ?? 1.35); if (!h.male) for (const n of ['jaw', 'brow', 'nosehump', 'chinout', 'heavy']) this.face[n] *= .6;
    this.root.scale.setScalar(o.height || (.955 + r() * .085)); this.girth = o.girth ?? (r() < .45 ? 0 : (r() * r() * .045 - .006)); this.flags = (o.hat === false || o.hat === undefined && h.hats && r() < .18 ? 1 : 0) | (o.glasses === false || o.glasses === undefined && h.glasses && r() < .45 ? 2 : 0) | (o.beard === false ? 4 : 0) | (o.apron === false ? 8 : 0);
    const T = h.tints, pick = a => a[r() * a.length | 0], pair = pick([0, 1, 2, 3]); this.tint = [1, 2, 3, 4, 5].map(k => { const own = o.tints?.[k]; if (own) return lin(own); if (k === 5) { const l = T[5] || SKIN, base = lin(r() < .72 || T[5].length < 4 ? pick(l) : SKIN[4 + (r() * r() * 3 | 0)]); return base; } let l = T[k] || ['ffffff']; const q = r(); if (k === 3 && M.name !== 'worker' && M.name !== 'teacher' && q < .45) l = l.some(c => HAIRS.grey.includes(c)) ? HAIRS.grey : HAIRS.any; const c = lin(h.pair && k < 3 ? l[pair % l.length] : pick(l)), v = k === 3 ? .85 + r() * .3 : .86 + r() * .22; return c.map((x, i) => x * v * (1 + (i - 1) * (r() - .5) * .05)); });
    this.gone = 0; this.burn = 0; this.heat = 0; this.soot = 0; this.wet = 0; this.fear = 0; this.blink = 0; this.talk = 0; this.gaze = [0, 0]; this.bt = r() * 4; this.age = r() * 100; this.free = false; this.look = null; this.lk = [0, 0]; this.vel = new V3(); this.last = new V3(1e9, 0, 0); this.cold = 2;
    this.ch = h.chains.map(c => ({ c, n: c.b.length, p: new Float32Array((c.b.length + 1) * 3), o: new Float32Array((c.b.length + 1) * 3), len: c.b.map((b, i) => { const a = M.J[b], e = i + 1 < c.b.length ? M.J[c.b[i + 1]] : c.end; return hypot(a[0] - e[0], a[1] - e[1], a[2] - e[2]); }) })); this.info();
  }
  dispose() { bodies.delete(this); if (this.on) { byRow[this.row] = null; freeRows.push(this.row); this.on = false; } if (this.slot >= 0) { FA.own[this.slot] = null; this.slot = -1; } }
  /** colours, face and state for the shader */
  info() {
    if (!this.on) return; const M = this.m, h = M.h, o = (this.row * TW + PD) * 4, t = this.tint;
    put4(o, M.layer, this.slot, this.fw, this.gone); put3(o + 4, t[0], this.flags); put3(o + 8, t[1], this.burn); put3(o + 12, t[2], this.heat); put3(o + 16, t[3], this.blink); put3(o + 20, t[4], this.fear); put4(o + 24, M.ex, h.eye[1], h.eye[2], this.talk); put4(o + 28, this.gaze[0], this.gaze[1], this.girth, this.soot); put4(o + 32, h.eye[1], h.eye[2], M.k, this.wet); put4(o + 40, this.toe[0], this.toe[1], M.J[16][2] + .118, .016); put4(o + 36, h.mm, h.hair ? h.hair.hm : 0, CURL[M.name] ?? .12, this.hw);
  }
  /** pose -> places of all bones in the world */
  apply(P = this.p) {
    if (!this.on) return; const M = this.m, J = M.J, W = this.J, Q = this.Q, R = this.root, s = R.scale.x, rq = R.quaternion, rp = R.position, nb = M.nb, q = P.q;
    va.copy(M.hip).addScaledVector(P.o, M.hip.y).multiplyScalar(s).applyQuaternion(rq).add(rp); W[0] = va.x; W[1] = va.y; W[2] = va.z;
    for (let i = 0; i < NB; i++) { qa.copy(rq); if (i === 4 || i === 5) { const k = i === 4 ? .4 : 1; if (this.lk[0] || this.lk[1]) qa.multiply(qb.setFromEuler(_e.set(-this.lk[1] * k, this.lk[0] * k, 0))); } qa.multiply(q[i]).multiply(M.Al[i]); Q[i * 4] = qa.x; Q[i * 4 + 1] = qa.y; Q[i * 4 + 2] = qa.z; Q[i * 4 + 3] = qa.w; if (i) this.join(i, PAR[i], s); }
    // hands: the fingers close
    if (this.lod < 2) for (let sd = 0; sd < 2; sd++) { const x = sd ? -1 : 1, hb = sd ? 13 : 9, f = this.fist[sd]; qr.copy(rq).multiply(q[hb]); for (let k = 0; k < 10; k++) { const i = NB + sd * 10 + k, n = k >> 1; qa.copy(qr); if (!n) qa.multiply(qb.setFromUnitVectors(M.td[sd * 2 + k], thumb(k, f, x, va))); else qa.multiply(qb.setFromAxisAngle(ZX, -x * (knuckle(n, f) + (k % 2 ? middle(n, f) : 0) + this.curl[sd] + .03 * Math.sin(this.age * .7 + n * 1.9 + sd * 2)))).multiply(qb.setFromAxisAngle(YX, M.spl[i] * clamp(.62 + f * .4))); qa.multiply(M.Al[i]); Q[i * 4] = qa.x; Q[i * 4 + 1] = qa.y; Q[i * 4 + 2] = qa.z; Q[i * 4 + 3] = qa.w; this.join(i, M.h.par[i], s); } }
    else for (let i = NB; i < FB; i++) this.stiff(i, M.h.par[i], s);
    // the lowest sole meets the ground as in the recording
    if (!this.free && !P.f) { let lo = 1e9; for (const [i, k] of [[16, 0], [19, 0]]) { vb.set(0, -M.J[i][1], .13).applyQuaternion(qa.set(Q[i * 4], Q[i * 4 + 1], Q[i * 4 + 2], Q[i * 4 + 3])).multiplyScalar(s); lo = Math.min(lo, W[i * 3 + 1] + vb.y); vb.set(0, -M.J[i][1], -.06).applyQuaternion(qa).multiplyScalar(s); lo = Math.min(lo, W[i * 3 + 1] + vb.y); } const dy = rp.y + (P.g || 0) * s + Math.max(0, P.l || 0) * M.hip.y * s * .8 - lo; if (Math.abs(dy) < .5) for (let i = 0; i < FB; i++) W[i * 3 + 1] += dy; }
    this.mid.set(W[3], W[4], W[5]); (this.np || (this.np = new V3())).copy(rp);
  }
  /** moves the last pose along without bending a limb (people far away) */
  nudge(p) { const n = this.np || (this.np = new V3().copy(p)), x = p.x - n.x, y = p.y - n.y, z = p.z - n.z; if (x || y || z) { const W = this.J; for (let i = 0; i < W.length; i += 3) { W[i] += x; W[i + 1] += y; W[i + 2] += z; } this.mid.x += x; this.mid.y += y; this.mid.z += z; n.copy(p); } }
  join(i, p, s) { const J = this.m.J, W = this.J, Q = this.Q, x = (J[i][0] - J[p][0]) * s, y = (J[i][1] - J[p][1]) * s, z = (J[i][2] - J[p][2]) * s, a = Q[p * 4], b = Q[p * 4 + 1], c = Q[p * 4 + 2], w = Q[p * 4 + 3], tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); W[i * 3] = W[p * 3] + x + w * tx + b * tz - c * ty; W[i * 3 + 1] = W[p * 3 + 1] + y + w * ty + c * tx - a * tz; W[i * 3 + 2] = W[p * 3 + 2] + z + w * tz + a * ty - b * tx; }
  stiff(i, p, s) { const Q = this.Q; Q[i * 4] = Q[p * 4]; Q[i * 4 + 1] = Q[p * 4 + 1]; Q[i * 4 + 2] = Q[p * 4 + 2]; Q[i * 4 + 3] = Q[p * 4 + 3]; this.join(i, p, s); }
  at(n, out) { const i = typeof n === 'number' ? n : this.m.bx[n]; return out.set(this.J[i * 3], this.J[i * 3 + 1], this.J[i * 3 + 2]); }
  /** world matrix of what the hand holds: x along the fingers' knuckles, y out of the fist on the thumb's side */
  hand(right, out) { const i = right ? 13 : 9, j = this.m.bx[right ? 'RightHandMiddle1' : 'LeftHandMiddle1']; qa.copy(this.root.quaternion).multiply(this.p.q[i]); va.fromArray(this.J, i * 3); vb.fromArray(this.J, j * 3); va.lerp(vb, .82); va.add(vc.set(0, -.028 * this.root.scale.x, 0).applyQuaternion(qa)); return out.compose(va, qa, vc.setScalar(1)); }
  /** skirts, aprons, coat tails and ponytails hang, swing and blow in the wind */
  sway(dt) {
    const M = this.m, W = this.J, Q = this.Q, s = this.root.scale.x, J = M.J; const near = this.dist < 32 && dt > 0;
    for (const C of this.ch) { const { c, n, p, o, len } = C, cloth = c.k === 'cloth', b0 = c.b[0], par = M.h.par[b0]; this.stiff(b0, par, s); const r0 = b0 * 3; const q = qa.set(Q[par * 4], Q[par * 4 + 1], Q[par * 4 + 2], Q[par * 4 + 3]); p[0] = W[r0]; p[1] = W[r0 + 1]; p[2] = W[r0 + 2];
      const wx = wind.x * wind.k, wz = wind.z * wind.k, h = clamp(dt, .001, .033), dr = Math.exp(-(cloth ? 5.5 : 3.2) * h), gu = 1 + .6 * Math.sin(this.age * 1.7 + p[0]) + .3 * Math.sin(this.age * 4.1 + p[2] * 3);
      for (let k = 1; k <= n; k++) { const e = k < n ? J[c.b[k]] : c.end, a = J[b0], i = k * 3; // where it would hang on a stiff body; cloth also follows the thigh under it
        va.set(e[0] - a[0], e[1] - a[1], e[2] - a[2]).multiplyScalar(s).applyQuaternion(q); let gx = p[0] + va.x, gy = p[1] + va.y, gz = p[2] + va.z;
        if (cloth) { const lg = e[0] > .02 ? 14 : e[0] < -.02 ? 17 : -1, use = lg < 0 ? [14, 17] : [lg]; let x = 0, y = 0, z = 0; for (const l of use) { qb.set(Q[l * 4], Q[l * 4 + 1], Q[l * 4 + 2], Q[l * 4 + 3]); vb.set(e[0] - J[l][0], e[1] - J[l][1], e[2] - J[l][2]).multiplyScalar(s).applyQuaternion(qb); x += W[l * 3] + vb.x; y += W[l * 3 + 1] + vb.y; z += W[l * 3 + 2] + vb.z; } const u = .55; gx += (x / use.length - gx) * u; gy += (y / use.length - gy) * u; gz += (z / use.length - gz) * u; }
        if (!near || this.cold) { p[i] = o[i] = gx; p[i + 1] = o[i + 1] = gy; p[i + 2] = o[i + 2] = gz; continue; }
        const X = p[i], Y = p[i + 1], Z = p[i + 2], ks = 1 - Math.exp(-(cloth ? 26 : 13 - k * 2.5) * h), ex = cloth ? 1 : 1.5; p[i] += (X - o[i]) * dr + (wx * gu * 2.6 * ex) * h * h * k; p[i + 1] += (Y - o[i + 1]) * dr - 9.8 * h * h; p[i + 2] += (Z - o[i + 2]) * dr + (wz * gu * 2.6 * ex) * h * h * k; o[i] = X; o[i + 1] = Y; o[i + 2] = Z; p[i] += (gx - p[i]) * ks; p[i + 1] += (gy - p[i + 1]) * ks; p[i + 2] += (gz - p[i + 2]) * ks;
        if (cloth) { const rr = M.h.radii || [.1, .075, .05]; for (const [l, m2, r1, r2] of [[14, 15, rr[0], rr[1]], [17, 18, rr[0], rr[1]], [15, 16, rr[1], rr[2]], [18, 19, rr[1], rr[2]]]) { const ax = W[l * 3], ay = W[l * 3 + 1], az = W[l * 3 + 2], bx = W[m2 * 3] - ax, by = W[m2 * 3 + 1] - ay, bz = W[m2 * 3 + 2] - az; let t = ((p[i] - ax) * bx + (p[i + 1] - ay) * by + (p[i + 2] - az) * bz) / (bx * bx + by * by + bz * bz); if (t < -.1 || t > 1.05) continue; t = clamp(t); const dx = p[i] - ax - bx * t, dy = p[i + 1] - ay - by * t, dz = p[i + 2] - az - bz * t, r = (r1 + (r2 - r1) * t) * s + .012, d = hypot(dx, dy, dz); if (d < r && d > 1e-4) { const f = r / d - 1; p[i] += dx * f; p[i + 1] += dy * f; p[i + 2] += dz * f; } } }
        else { const ax = W[15], ay = W[16] + .07 * s, az = W[17] , dx = p[i] - ax, dy = p[i + 1] - ay, dz = p[i + 2] - az, r = .105 * s, d = hypot(dx, dy, dz); if (d < r && d > 1e-4) { const f = r / d - 1; p[i] += dx * f; p[i + 1] += dy * f; p[i + 2] += dz * f; } }
        const dx = p[i] - p[i - 3], dy = p[i + 1] - p[i - 2], dz = p[i + 2] - p[i - 1], f = len[k - 1] * s / (hypot(dx, dy, dz) + 1e-6); p[i] = p[i - 3] + dx * f; p[i + 1] = p[i - 2] + dy * f; p[i + 2] = p[i - 1] + dz * f; if (!(Math.abs(p[i] - gx) + Math.abs(p[i + 1] - gy) + Math.abs(p[i + 2] - gz) < 2)) { p[i] = o[i] = gx; p[i + 1] = o[i + 1] = gy; p[i + 2] = o[i + 2] = gz; } }
      for (let k = 0; k < n; k++) { const b = c.b[k], pb = k ? c.b[k - 1] : par, a = J[b], e = k + 1 < n ? J[c.b[k + 1]] : c.end; qb.set(Q[pb * 4], Q[pb * 4 + 1], Q[pb * 4 + 2], Q[pb * 4 + 3]); va.set(e[0] - a[0], e[1] - a[1], e[2] - a[2]).normalize().applyQuaternion(qb); vb.set(p[k * 3 + 3] - p[k * 3], p[k * 3 + 4] - p[k * 3 + 1], p[k * 3 + 5] - p[k * 3 + 2]).normalize(); qc.setFromUnitVectors(va, vb).multiply(qb); Q[b * 4] = qc.x; Q[b * 4 + 1] = qc.y; Q[b * 4 + 2] = qc.z; Q[b * 4 + 3] = qc.w; W[b * 3] = p[k * 3]; W[b * 3 + 1] = p[k * 3 + 1]; W[b * 3 + 2] = p[k * 3 + 2]; } }
    this.cold = Math.max(0, this.cold - 1);
  }
  /** bone matrices into the texture */
  write() {
    if (!this.on) return; const M = this.m, J = M.J, W = this.J, Q = this.Q, s = this.root.scale.x, nb = M.nb; let o = this.row * TW * 4; for (let i = 0; i < nb; i++, o += 12) { const x = Q[i * 4], y = Q[i * 4 + 1], z = Q[i * 4 + 2], w = Q[i * 4 + 3], a = (1 - 2 * (y * y + z * z)) * s, b = 2 * (x * y - z * w) * s, c = 2 * (x * z + y * w) * s, d = 2 * (x * y + z * w) * s, e = (1 - 2 * (x * x + z * z)) * s, f = 2 * (y * z - x * w) * s, g = 2 * (x * z - y * w) * s, h = 2 * (y * z + x * w) * s, k = (1 - 2 * (x * x + y * y)) * s, r = J[i]; bo[o] = a; bo[o + 1] = b; bo[o + 2] = c; bo[o + 3] = W[i * 3] - a * r[0] - b * r[1] - c * r[2]; bo[o + 4] = d; bo[o + 5] = e; bo[o + 6] = f; bo[o + 7] = W[i * 3 + 1] - d * r[0] - e * r[1] - f * r[2]; bo[o + 8] = g; bo[o + 9] = h; bo[o + 10] = k; bo[o + 11] = W[i * 3 + 2] - g * r[0] - h * r[1] - k * r[2]; }
  }
}
/** once per frame, after everybody has moved: detail levels, faces, eyelids, cloth, upload */
export function tickPeople(dt) {
  const t0 = performance.now(), c = camera.position, near = []; uPe.uPt.value = time.t; let face = 1e9; const q = lodK.value * ({ low: .6, high: 1, ultra: 1.5 }[quality.level]);
  for (const b of bodies) { if (!b.on) continue; const d = b.dist = hypot(b.mid.x - c.x, b.mid.y - c.y, b.mid.z - c.z); let k = 0; while (k < 3 && d > LODS[k] * q) k++; b.lod = k; b.hide = d > LODS[3] * q; const f = clamp((d - 4) / 30); b.hf = d < 4 ? 1 : d < 14 ? 1 - .55 * (d - 4) / 10 : d < 45 ? .45 - .33 * (d - 14) / 31 : .10; b.hw = d < 4 ? 1 : 1 / Math.sqrt(b.hf) * (1 + f * .25); if (d < 24 && !b.hide) near.push(b);
    b.age += dt; b.bt -= dt; if (b.bt < -.17) b.bt = Math.random() < .12 ? .1 : (b.fear > .4 ? 3 : 1.7) + Math.random() * 3.6; b.blink = b.shut || (b.bt < 0 ? Math.sin(Math.min(1, -b.bt / .17) ** .7 * Math.PI) : 0); if (b.ch.length && b.lod < 3) b.sway(dt); else if (b.ch.length) b.sway(0); if (d < sss.reach + 1) { face = Math.min(face, hypot(b.J[15] - c.x, b.J[16] + .1 - c.y, b.J[17] - c.z)); } b.write(); }
  near.sort((a, b) => a.dist - b.dist); let made = 0; near.length = Math.min(near.length, SL); for (const b of near) { if (b.slot < 0 && made < 1 && FA) { let s = FA.own.indexOf(null); if (s < 0) { let far = -1; for (let i = 0; i < SL; i++) { const o = FA.own[i]; if (!near.includes(o) && (far < 0 || o.dist > FA.own[far].dist)) far = i; } if (far >= 0) { FA.own[far].slot = -1; FA.own[far].fw = 0; s = far; } } if (s >= 0) { FA.own[s] = b; b.slot = s; b.fw = b.dist > 12 ? 0 : 1; makeFace(b, s); made++; } } if (b.slot >= 0) b.fw = Math.min(1, b.fw + dt * 1.6); }
  for (const b of bodies) if (b.on) b.info(); sss.d = face; boT.needsUpdate = true; peopleInfo.n = bodies.size; peopleInfo.ms = performance.now() - t0;
}
