// The ground: a quadtree of tiles that gets coarser with distance, painted by a virtual texture.
// The virtual texture would be 524288 x 524288 texels (128 per metre over 4 km). Only the pages in view are kept: each is composed once from
// ground materials, field rows, roads, lots, fallen leaves and scorch marks, then stays in an atlas until something nearer needs its place.
import { hypot } from './num.js';
import * as THREE from 'three';
import { scene, camera, renderer, before, quality, noiseTex, clamp, V3 } from './core.js';
import { useHeights } from './day.js';
import { land, HALF, NV, file, heightAt, treesNear, creekAt, FOREST } from './land.js';
const U = v => ({ value: v }), sq = Math.sqrt, GL3 = THREE.GLSL3;
/** tall pictures with square tiles (in one or more columns) become one texture array on the graphics card. f: file, or list of [file, tiles, columns] */
export async function loadLayers(f, n, Q, srgb, cols = 1) {
  const L = Array.isArray(f) ? f : [[f, n, cols]], o = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }, got = L.map(a => file(a[0]).then(r => r.blob())), t = new THREE.DataArrayTexture(null, Q, Q, L.reduce((s, a) => s + a[1], 0)); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.source.dataReady = false; t.needsUpdate = true; renderer.initTexture(t); let at = 0; const gl = renderer.getContext(), st = renderer.state, px = (a, b) => st.pixelStorei ? st.pixelStorei(a, b) : gl.pixelStorei(a, b);
  for (let j = 0; j < L.length; j++) { const [, k, c] = L[j], full = await createImageBitmap(await got[j], o), q = full.width / c;
    for (let i = 0; i < k; i++) { const b = await createImageBitmap(full, i % c * q, (i / c | 0) * q, q, q, q === Q ? o : { ...o, resizeWidth: Q, resizeHeight: Q, resizeQuality: 'medium' }); st.bindTexture(gl.TEXTURE_2D_ARRAY, renderer.properties.get(t).__webglTexture); px(gl.UNPACK_FLIP_Y_WEBGL, false); px(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, at++, Q, Q, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); b.close(); } full.close(); }
  st.bindTexture(gl.TEXTURE_2D_ARRAY, renderer.properties.get(t).__webglTexture); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); t.source.dataReady = true; t.anisotropy = 4; return t;
}
// ---------- maps shared with plants, fires and people ----------
const zero = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); zero.needsUpdate = true;
export const maps = { tH: U(null), tUse: U(null), tNrm: U(null), tFP: U(null), tBurn: U(zero), tNz: noiseTex, tVA: U(null), tVB: U(null), tPT: U(null), vtR: U(7), vtA: U(1), uTime: U(0) };
export const HGLSL = `uniform highp sampler2D tH;float hAt(ivec2 p){return texelFetch(tH,clamp(p,ivec2(0),ivec2(2048)),0).r;}
float hLin(vec2 w){vec2 p=(w+2048.)*.5,f=fract(p);ivec2 i=ivec2(floor(p));float a=hAt(i),b=hAt(i+ivec2(1,0)),c=hAt(i+ivec2(0,1)),d=hAt(i+ivec2(1,1));return f.x+f.y<1.?a+(b-a)*f.x+(c-a)*f.y:d+(c-d)*(1.-f.x)+(b-d)*(1.-f.y);}\n`;
/** look up the virtual texture: a = root of the colour, b = normal x, normal z, roughness */
export const VTGLSL = `uniform sampler2D tVA,tVB,tPT;uniform float vtR,vtA;
void vtS(vec2 w,float l,vec2 dx,vec2 dy,out vec3 a,out vec4 b){ivec2 p=ivec2(floor(w/exp2(l)))&31;vec4 e=floor(texelFetch(tPT,ivec2(p.x+int(l)*32,p.y),0)*255.+.5);float s=exp2(e.z);vec2 uv=(e.xy*136.+4.+fract(w/s)*128.)/vtA;float k=128./(s*vtA);a=textureGrad(tVA,uv,dx*k,dy*k).rgb;b=textureGrad(tVB,uv,dx*k,dy*k);a*=a;}
void vt(vec3 wp,vec3 cam,out vec3 a,out vec4 b){vec2 w=clamp(wp.xz+2048.,.01,4095.99);vec2 dx=dFdx(wp.xz),dy=dFdy(wp.xz);float l=clamp(log2(max(distance(wp,cam),.01)/vtR),0.,12.);l=min(12.,max(l,min(l+1.,log2(max(max(dot(dx,dx),dot(dy,dy)),1e-9))*.5+4.)));float f=fract(l);l=floor(l);vtS(w,l,dx,dy,a,b);if(f>.75&&l<12.){vec3 a2;vec4 b2;vtS(w,l+1.,dx,dy,a2,b2);f=smoothstep(.75,1.,f);a=mix(a,a2,f);b=mix(b,b2,f);}}\n`;
const fsq = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));

// ---------- composing pages ----------
const PG = 128, SL = PG + 8, LV = 13, WN = 32;
const LAY = `precision highp sampler2DArray;precision highp usampler2D;uniform sampler2DArray gA,gB;uniform sampler2D tNz,tNrm,tFP;uniform usampler2D tUse;uniform vec3 pg;uniform float uTop;
struct M{vec3 c;float h;vec2 n;float r;};float TX;
M get(int i,float sz,vec2 w,vec3 tint){float l=log2(max(TX/sz*512.,1e-3));vec2 u=w/sz;vec4 a=textureLod(gA,vec3(u,i),l);vec3 b=textureLod(gB,vec3(u,i),l).xyz;b.xy=b.xy*2.-1.;b.y=-b.y;
 if(TX<4.&&i!=14){vec2 u2=vec2(.8*w.x+.6*w.y,-.6*w.x+.8*w.y)/(sz*1.27)+vec2(.37,.71);vec4 a2=textureLod(gA,vec3(u2,i),l);vec3 b2=textureLod(gB,vec3(u2,i),l).xyz;b2.xy=b2.xy*2.-1.;b2.y=-b2.y;b2.xy=vec2(.8*b2.x-.6*b2.y,.6*b2.x+.8*b2.y);
  float k=smoothstep(-.10,.10,(texture(tNz,w/(sz*6.7)).g+texture(tNz,w.yx/(sz*10.9)).r-1.)*1.7+(a2.a-a.a)*.35);a=mix(a,a2,k);b=mix(b,b2,k);}float fa=smoothstep(.035,.30,TX/sz);if(fa>0.)a=mix(a,textureLod(gA,vec3(.5,.5,i),9.),fa);b.xy*=1.-fa;return M(a.rgb*tint,a.a,b.xy,b.z+.06*fa);}
M bl(M a,M b,float t){float e=mix(.22,1.18,smoothstep(.010,.16,TX));float k=smoothstep(-e,e,t*(2.+2.*e)-1.-e+(b.h-a.h)*.8*(1.-abs(t*2.-1.)));return M(mix(a.c,b.c,k),mix(a.h,b.h,k),mix(a.n,b.n,k),mix(a.r,b.r,k));}
// two turned copies of the noise in sizes that never line up: no repeating pattern, however far one looks
vec3 nz(vec2 w,float s){w/=s;return clamp((texture(tNz,w).rgb+texture(tNz,vec2(.788*w.x-.616*w.y,.616*w.x+.788*w.y)*.618+.37).gbr-1.)*.76+.5,0.,1.);}
#define S smoothstep
uniform highp sampler2D tH;float hT(vec2 p){return texelFetch(tH,clamp(ivec2(p),ivec2(0),ivec2(2048)),0).r;}
/** above 0 in hollows, where it stays damp and green, below 0 on crests */
float damp(vec2 w){vec2 p=w*.5;float a=0.;for(int i=0;i<8;i++){float t=float(i)*.785398+.3;vec2 d=vec2(cos(t),sin(t));a+=hT(p+d*13.)+hT(p+d*34.);}a=a/16.-hT(p);return a/(abs(a)+1.1);}\n`;
const baseMat = new THREE.RawShaderMaterial({ glslVersion: GL3, depthTest: false, depthWrite: false, uniforms: { gA: U(null), gB: U(null), tNz: noiseTex, tNrm: maps.tNrm, tFP: maps.tFP, tUse: maps.tUse, tH: maps.tH, pg: U(new V3()), uTop: U(.1) },
  vertexShader: 'in vec3 position;out vec2 v;void main(){v=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: `precision highp float;in vec2 v;layout(location=0) out vec4 oA;layout(location=1) out vec4 oB;${LAY}
float rows(vec2 w,vec4 f,float sp,out vec2 g){vec2 a=vec2(f.x,-f.y);float q=dot(w-2048.,a)*6.28318/sp;float k=smoothstep(.45,.12,TX/sp)*smoothstep(.13,.022,TX);g=a*cos(q)*k;return sin(q)*k;}
float WET;
M turf(vec2 w,float d,float lush,float c){M r=get(1,2.7,w,vec3(.47,.50,.25));r=bl(r,get(3,2.3,w,vec3(.62,.55,.32)),S(.36,.80,d)*.92);r=bl(r,get(0,2.4,w,vec3(.36,.48,.235)),S(.62,.18,d)*lush);return bl(r,get(2,2.5,w,vec3(1.6,1.7,1.15)),S(.46,.80,c)*.7);}
M under(int t,vec2 w,vec4 f,float m,float n){vec2 g;float sp=t==6?.24:.76;float s=rows(w,f,sp,g);M r=get(6,2.4,w,vec3(.50,.47,.43));r.c*=1.+.22*s;r.h+=.25*s;r.n+=g*.42;if(t==5)r=bl(r,get(3,1.9,w,vec3(.46,.38,.23)),S(.36,.74,m+.10*s));if(t==14)r=bl(r,get(1,2.2,w,vec3(.45,.46,.20)),S(-.1,.7,s)*.8);if(t==6)r=bl(r,get(3,1.7,w,vec3(.56,.45,.25)),.42+.3*s);return r;}
M recipe(int t,vec2 w,vec4 f){vec3 a=nz(w,310.),b=nz(w,47.),c=nz(w,9.3),d=nz(w,2.3);float n=a.r*.6+b.g*.4,m=b.r*.5+c.g*.35+d.r*.15;vec2 g=vec2(0.);M r,q;float top=S(.40,1.1,TX/uTop);float dry=n*.55+m*.45-WET*.20;
 if(top>.01&&(t==5||t==6||t==14)){float sp=t==6?22.:.76,s=rows(w,f,sp,g);vec3 k=t==6?mix(vec3(.55,.415,.215),vec3(.72,.55,.30),m):t==5?mix(vec3(.25,.195,.105),vec3(.42,.335,.20),m):mix(vec3(.28,.22,.095),vec3(.40,.31,.145),m);if(t==6){float e=abs(abs(fract(dot(w-2048.,vec2(f.x,-f.y))/22.)-.5)*22.-.95);k*=1.-.5*S(.5,.1,e)*S(1.,.2,TX);}k*=mix(vec3(1.10,1.04,.92),vec3(.80,.90,.86),S(-.7,.7,WET))*(.80+.40*n);r=M(k*(1.+.12*s*float(t!=6)),.5,(c.rg-.5)*.5,.95);if(top>.99)return r;M o=r;float u=top;top=0.;r=under(t,w,f,m,n);return M(mix(r.c,o.c,u),r.h,mix(r.n,o.n,u),mix(r.r,o.r,u));}
 if(t==1){r=get(0,2.3,w,vec3(.38,.54,.26));q=get(1,2.6,w,vec3(.42,.50,.27));r=bl(r,q,S(.30,.74,m));return bl(r,get(3,2.4,w,vec3(.56,.53,.32)),S(.50,.86,dry)*.8);}
 if(t==2){r=get(4,2.1,w,vec3(.92,.80,.68));q=get(5,2.4,w,vec3(1.65,1.5,1.26));r=bl(r,q,S(.28,.70,m+WET*.1));return bl(r,get(2,2.6,w,vec3(1.1,1.2,.85)),S(.50,.80,n+WET*.12)*.75);}
 if(t==3){r=get(7,2.6,w,vec3(1.42,1.30,1.16));q=get(15,2.8,w,vec3(1.6,1.5,1.35));r=bl(r,q,S(.36,.70,m));return bl(r,get(3,2.4,w,vec3(.54,.48,.31)),S(.46,.78,c.r*.4+b.b*.4+d.g*.2)*.85);}
 if(t==5||t==14||t==6)return under(t,w,f,m,n);
 if(t==4){float s=rows(w,f,.76,g);r=get(6,2.4,w,mix(vec3(.70,.66,.62),vec3(.50,.49,.48),S(-.6,.6,WET+(m-.5))));r.c*=1.+.22*s;r.h+=.25*s;r.n+=g*.42;return r;}
 if(t==7){float s=rows(w,f,.38,g);r=get(6,2.4,w,vec3(.64,.58,.50));q=get(3,1.7,w,vec3(.74,.62,.37)*mix(1.12,.86,n));q.n+=g*.5;q.c*=1.+.16*s;r=bl(r,q,clamp(.62+.40*s+(m-.5)*.9,0.,1.));return bl(r,get(1,2.6,w,vec3(.46,.50,.24)),S(.60,.98,1.-dry)*.6);}
 if(t==8){float s=rows(w,f,4.2,g);r=get(1,2.4,w,vec3(.46,.52,.24));q=get(3,2.1,w,vec3(.60,.55,.31));r=bl(r,q,clamp(.34+.30*s+(dry-.5)*1.3,0.,1.));return bl(r,get(0,2.3,w,vec3(.36,.47,.23)),S(.50,.90,1.-dry)*.7);}
 if(t==9){r=turf(w,dry-.05,.85,c.g*.35+a.g*.45+d.b*.2);return bl(r,get(7,2.4,w,vec3(.86,.80,.68)),S(.60,.86,c.r*.35+b.b*.45+d.g*.2)*.55);}
 if(t==10){r=get(8,1.9,w,vec3(.50,.48,.45));q=get(15,2.6,w,vec3(1.95,1.85,1.65));return bl(r,q,S(.38,.74,m));}
 if(t==11){r=get(10,5.5,w,vec3(1.7,1.9,2.0));q=get(11,3.,w,vec3(1.5,1.4,1.5));return bl(r,q,S(.36,.70,m));}
 if(t==12){r=get(9,2.0,w,vec3(.72,.72,.70));q=get(6,2.4,w,vec3(.50,.50,.46));r=bl(r,q,S(.42,.74,m)*.9);r.r*=.62;return r;}
 if(t==13){r=get(12,2.6,w,vec3(.72));q=get(13,3.1,w,vec3(.50));return bl(r,q,S(.38,.70,m));}
 if(t==15){r=get(3,2.2,w,vec3(.60,.52,.29));q=get(2,2.4,w,vec3(1.65,1.75,1.2));return bl(r,q,S(.30,.72,m+WET*.15)*.85);}
 return turf(w,dry,.8,c.g*.35+a.g*.45+d.b*.2);}
void main(){TX=pg.z/128.;vec2 w=pg.xy+(v*136.-4.)*TX;w=clamp(w,.01,4095.9);WET=damp(w);vec3 e=nz(w,17.),e2=nz(w,2.9);float cl=max(1.,exp2(floor(log2(max(TX*.5,1.)))));vec2 p=w*.5/cl+((e.rg-.5)*2.6+(e2.gb-.5)*1.1)/cl;ivec2 i0=ivec2(floor(p));vec2 f=fract(p);
 vec3 X=vec3(.5*(1.-f.x)*(1.-f.x),.75-(f.x-.5)*(f.x-.5),.5*f.x*f.x),Y=vec3(.5*(1.-f.y)*(1.-f.y),.75-(f.y-.5)*(f.y-.5),.5*f.y*f.y);int T[9];int F[9];float W[9];
 for(int i=0;i<9;i++){ivec2 o=ivec2(i%3,i/3);uvec4 u=texelFetch(tUse,clamp((i0+o-1)*int(cl)+int(cl)/2,ivec2(0),ivec2(2047)),0);T[i]=int(u.r);F[i]=int(u.g);W[i]=X[o.x]*Y[o.y];}
 for(int i=0;i<9;i++)if(W[i]>0.)for(int j=i+1;j<9;j++)if(T[i]==T[j]&&F[i]==F[j]){W[i]+=W[j];W[j]=0.;}
 int a=0;for(int i=1;i<9;i++)if(W[i]>W[a])a=i;int b=a==0?1:0;for(int i=0;i<9;i++)if(i!=a&&W[i]>W[b])b=i;
 M m=recipe(T[a],w,texelFetch(tFP,ivec2(F[a],0),0));if(W[b]>.06){float t=W[b]/(W[a]+W[b]);m=bl(m,recipe(T[b],w,texelFetch(tFP,ivec2(F[b],0),0)),clamp(t+(e2.r-.5)*.35*S(.06,.3,t),0.,1.));}
 vec2 N=texture(tNrm,w/4096.).xy*2.-1.;float sl=length(N);if(sl>.40){M k=get(10,6.,w,vec3(1.55,1.7,1.75));m=bl(m,k,smoothstep(.46,.62,sl+(e.b-.5)*.12));}
 vec3 z=nz(w,620.),y=nz(w,83.),x=nz(w,193.);m.c*=mix(.80,1.20,z.g*.35+y.r*.35+x.b*.30);m.c*=mix(vec3(1.06,.98,.88),vec3(.95,1.02,1.04),clamp(z.b*.6+.2+WET*.22,0.,1.));float k=smoothstep(3.,.4,TX);oA=vec4(sqrt(clamp(m.c*(.82+.36*m.h*k+.18*(1.-k)),0.,1.)),1.);oB=vec4(clamp((N+m.n*.55*k)*.5+.5,0.,1.),m.r,1.);}` });
// roads, lots and dirt are strips and patches drawn over the base. k: kind, half width, length, seed
const overMat = new THREE.RawShaderMaterial({ glslVersion: GL3, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide, uniforms: baseMat.uniforms,
  vertexShader: 'in vec3 position;in vec2 uv;in vec4 k;out vec2 w,q;flat out vec4 K;uniform vec3 pg;void main(){w=position.xy;q=uv;K=k;vec2 p=((w-pg.xy)/pg.z*128.+4.)/136.;gl_Position=vec4(p*2.-1.,0.,1.);}',
  fragmentShader: `precision highp float;in vec2 w,q;flat in vec4 K;layout(location=0) out vec4 oA;layout(location=1) out vec4 oB;${LAY}
float sq(float x){return x*x;}
float band(float x,float c,float h){float a=max(TX*.7,.012);return smoothstep(h+a,h-a,abs(x-c))*min(1.,h*2./max(TX,h*2.));}
M asphalt(vec2 w,float worn){vec3 b=nz(w,31.),c=nz(w,6.1);M r=get(12,2.6,w,vec3(.62));M q=get(13,3.1,w,vec3(.46));r=bl(r,q,smoothstep(.42,.66,b.r*.6+c.g*.4+worn));r.r=mix(r.r,.72,.5);vec2 g=nz(w+c.rg*2.4,13.).rg;float sn=min(abs(g.r-.47),abs(g.g-.53)),lw=.0042+TX*.02;float sk=smoothstep(lw,lw*.45,sn)*min(1.,.05/max(TX,.05))*step(.38,b.b);r.c=mix(r.c,vec3(.016),sk*.85);r.r=mix(r.r,.42,sk);return r;}
void main(){TX=pg.z/128.;int t=int(K.x+.5);float x=q.x,y=q.y,hw=K.y,a=1.;vec3 b=nz(w,23.),c=nz(w,3.7);float n=(b.g-.5)*1.3+(c.r-.5)*.7;vec2 N=texture(tNrm,w/4096.).xy*2.-1.;M m;float paint=0.;vec3 pc=vec3(.72);
 if(t<=3){m=asphalt(w,(K.w-.5)*.25);float ax=abs(x);
  if(t==0){m.c*=1.-.16*exp(-sq((ax-1.85)/.55));float g=smoothstep(-.10,.10,ax-hw-.22+n*.18);M s=get(8,1.9,w,vec3(.50,.48,.46));s=bl(s,get(15,2.6,w,vec3(1.9,1.75,1.5)),smoothstep(.4,.65,b.r));m=bl(m,s,g);a=smoothstep(hw+2.0,hw+1.1,ax+n*.8);
   paint=max(band(ax,hw-.18,.055),0.);float d=band(x,.12,.055)+band(x,-.12,.055)*step(.55,fract(y/12.+.2));pc=vec3(.80,.80,.76);if(ax<.4){paint=clamp(d,0.,1.);pc=vec3(.82,.52,.07);}}
  else{m.c*=1.-.10*exp(-sq((ax-(t==1?2.6:1.7))/.6));m.c*=1.-.35*smoothstep(.5,.62,nz(w,4.3).b)*smoothstep(1.,0.,abs(ax-(t==1?5.8:hw-1.))) ;a=t==1?1.:smoothstep(hw+.05,hw-.10,ax+n*.10*float(t==3));
   if(t==1){float e=min(y,K.z-y);if(ax<.4&&e>9.){paint=band(x,.12,.055)+band(x,-.12,.055);pc=vec3(.82,.52,.07);}else if(e>5.4&&e<5.9&&ax<3.4)paint=1.;else if(e>1.6&&e<4.4&&ax<7.)paint=smoothstep(.62,.5,abs(fract(x/1.2)-.5)*2.);else if(e>13.&&ax>4.4){paint=band(mod(y,7.),3.5,.05)*step(ax,6.9);}}
   else if(t==2){float e=min(y,K.z-y);if(ax<.4&&e>12.){paint=band(x,0.,.06)*step(.6,fract(y/9.));pc=vec3(.82,.52,.07);}else if(e>5.4&&e<5.9&&ax<4.2)paint=1.;}}
  paint*=smoothstep(.30,.52,m.h*.35+c.g*.4+b.b*.35)*.85;m.c=mix(m.c,pc*(.8+.3*m.h),paint);m.r=mix(m.r,.6,paint);}
 else if(t==4||t==5||t==6){float ax=abs(x);if(t==4){m=get(15,2.8,w,vec3(2.7,2.55,2.35));M s=get(8,1.8,w,vec3(.62,.58,.52));m=bl(m,s,smoothstep(.35,.62,b.r*.4+c.g*.3+.35*smoothstep(.5,.0,abs(ax-1.45)*-1.+.35)+.25*smoothstep(1.,0.,ax)));float tr=exp(-sq((ax-1.35)/.32));m.c*=1.-.14*tr;m.n*=1.-.5*tr;a=smoothstep(hw+.7,hw-.35,ax+n*1.1);}
  else{m=get(7,2.6,w,vec3(1.75,1.6,1.42));m=bl(m,get(8,1.9,w,vec3(.60,.56,.50)),t==6?.45+n*.6:smoothstep(.5,.7,c.r)*.8);float tr=exp(-sq((ax-.85)/.42));a=max(tr*1.15,smoothstep(.35,.7,b.r+(c.g-.5)*.4)*.75)*smoothstep(hw+.5,hw-.4,ax+n*.8);if(t==6)a=smoothstep(hw+.25,hw-.3,ax+n*.55);}a=smoothstep(0.,1.,a);}
 else if(t>=7&&t<=9){vec2 e=vec2(hw,K.z)-abs(q);float d=min(e.x,e.y);if(t==7){m=asphalt(w,.1);a=smoothstep(-.05,.10,d+n*.22-.2);}else if(t==8){m=get(14,2.9,w,vec3(1.5,1.62,1.75));a=smoothstep(-.02,.05,d);vec2 j=abs(fract(w/3.6)-.5)*3.6;m.c*=1.-.5*max(band(j.x,1.8,.02),band(j.y,1.8,.02));}else{m=get(8,1.9,w,vec3(.55,.52,.48));m=bl(m,get(15,2.6,w,vec3(2.1,1.95,1.7)),smoothstep(.40,.62,b.r));a=smoothstep(-.3,1.2,d+n*2.2-.6);}
  {float o=smoothstep(.46,.78,nz(w,7.7).b*.55+c.g*.25+b.r*.2);m.c*=1.-(t==8?.30:.22)*o;m.c=mix(m.c,m.c*vec3(1.05,1.,.90),smoothstep(.4,.7,b.g)*.6);}}
 else if(t==10){m=M(vec3(.80,.80,.76),.5,vec2(0.),.6);a=smoothstep(hw+max(TX,.02),hw-.01,abs(x))*.75*smoothstep(.35,.55,c.g*.5+b.b*.5)*min(1.,hw*2./max(TX,.02));}
 else if(t==11){vec2 e=abs(q)-vec2(hw,K.z);float d=length(max(e,0.))+min(max(e.x,e.y),0.);m=get(7,2.4,w,vec3(1.15,1.05,.95));a=smoothstep(1.7,-.2,d+n*1.6)*.85;float ao=smoothstep(1.3,0.,d);m.c*=1.-.45*ao;if(d<0.)a=1.;}
 else if(t==12){m=get(14,2.6,w,vec3(1.45,1.55,1.65));float ax=abs(x);a=smoothstep(hw+.03,hw-.03,ax);m.c*=1.-.45*band(mod(y,1.5),.75,.018);}
 else if(t>=13&&t<=18){vec2 u=q/vec2(hw,K.z);float d=length(u),e=min(y,K.z-y);vec3 cc=nz(w+K.w*91.,2.3);
  if(t==13){m=M(vec3(.020,.018,.016),.30+.4*c.g,vec2(0.),.5);a=smoothstep(.95,.15,d+(cc.r-.5)*1.2)*.62*smoothstep(.22,.55,cc.g+(1.-d)*.4);}
  else if(t==14){vec2 f=vec2(hw,K.z)-abs(q)+(cc.rg-.5)*.10;float g=min(f.x,f.y);m=asphalt(w+vec2(50.,K.w*70.),-.4);m.c*=.60+.25*K.w;m.r=.74;m.c=mix(m.c,vec3(.013),smoothstep(.075,.035,g));a=smoothstep(0.,.03,g)*.96;}
  else if(t==15){m=M(vec3(.014,.013,.012),.6,vec2(0.),.5);a=smoothstep(.13,.06,abs(abs(x)-.74))*(.30+.5*c.g)*smoothstep(0.,3.,e)*K.w;}
  else if(t==16){m=get(7,2.2,w,vec3(.90,.80,.70));float r=abs(abs(x)-.80);a=smoothstep(.30,.10,r+n*.05)*.9*smoothstep(0.,2.,e);m.c*=.8;}
  else if(t==17){float f=1.-d+(b.g-.5)*.6+(c.r-.5)*.3;m=M(mix(vec3(.020,.018,.016),vec3(.22,.21,.20),smoothstep(.50,.72,c.g*.6+cc.b*.4)*.75),.95,vec2(0.),.4);a=smoothstep(0.,.10,f)*(.80+.2*c.b);}
  else{m=get(7,1.8,w,vec3(.55,.46,.38));m.r=mix(.95,.25,smoothstep(.48,.70,cc.g+.25*(1.-d)));a=smoothstep(1.,.5,d+(cc.r-.5)*.8)*.95;}}
 else{float d=length(q),s=K.z;vec3 cc=nz(w+s*7.,5.3);
  if(t==20){m=get(4,1.9,w,s<0.?vec3(1.30,.88,.56):mix(vec3(1.75,.98,.46),vec3(1.90,1.52,.50),s));a=smoothstep(0.,.14,(m.h-.5)*1.1+(c.r-.5)*.9+(cc.r-.5)*.8+.60-d*1.02)*.94;}
  else if(t==21){m=get(5,2.,w,vec3(1.6,1.25,.95));a=smoothstep(1.,.1,d+(cc.r-.5)*.7)*.8;}
  else{float r=d+(cc.g-.5)*.55+(c.r-.5)*.35;m=M(vec3(.013,.011,.010)*(1.+2.*c.b),.3,vec2(0.),.93);a=smoothstep(1.,.35,r)*K.w;m.c=mix(m.c,vec3(.16,.15,.14),smoothstep(.62,.74,c.g)*.5);}}
 float k=smoothstep(3.,.4,TX);if(a<.004)discard;a=clamp(a,0.,1.);oA=vec4(sqrt(clamp(m.c*(.82+.36*m.h),0.,1.)),a);oB=vec4(clamp((N+m.n*.5*k)*.5+.5,0.,1.),m.r,a);}` });

const vt = { rt: null, n: 0, tag: [], slot: [], sl: [], frame: 0, dirty: true, pt: null, ptT: null, want: [], budget: 6, made: 0, missing: 0, quad: null, over: new THREE.Scene(), base: new THREE.Scene(), cam: new THREE.Camera(), ch: [], all: null, dabs: null, scorch: [], bad: [] };
export const vtInfo = vt;
export function setupPages() { // called again when the quality level changes
  const n = { low: 16, high: 24, ultra: 30 }[quality.level], sz = n * SL; vt.budget = { low: 3, high: 5, ultra: 8 }[quality.level]; maps.vtR.value = { low: 3.6, high: 5.6, ultra: 7 }[quality.level]; const cr = { low: 36, high: 60, ultra: 84 }[quality.level]; uCrop.value.set(cr, cr * 1.47); baseMat.uniforms.uTop.value = cr * 1.5 / maps.vtR.value / 128; if (vt.n === n) return; vt.rt?.dispose(); vt.n = n;
  vt.rt = new THREE.WebGLRenderTarget(sz, sz, { count: 2, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); for (const t of vt.rt.textures) t.anisotropy = { low: 2, high: 8, ultra: 8 }[quality.level]; maps.tVA.value = vt.rt.textures[0]; maps.tVB.value = vt.rt.textures[1]; maps.vtA.value = sz;
  vt.sl = Array.from({ length: n * n }, (_, i) => ({ i, ax: i % n, ay: i / n | 0, l: -1, e: 0, used: 0 })); for (let l = 0; l < LV; l++) { vt.tag[l] = new Int32Array(WN * WN).fill(-1); vt.slot[l] = new Int32Array(WN * WN).fill(-1); }
  if (!vt.pt) { vt.pt = new Uint8Array(WN * LV * WN * 4); vt.ptT = new THREE.DataTexture(vt.pt, WN * LV, WN); vt.ptT.minFilter = vt.ptT.magFilter = THREE.NearestFilter; maps.tPT.value = vt.ptT; } vt.dirty = true;
}
function drawPage(s, l, px, pz) {
  const z = 2 ** l, x0 = px * z, y0 = pz * z, rt = vt.rt; baseMat.uniforms.pg.value.set(x0, y0, z); rt.viewport.set(s.ax * SL, s.ay * SL, SL, SL); rt.scissor.copy(rt.viewport); rt.scissorTest = true; renderer.setRenderTarget(rt); renderer.render(vt.base, vt.cam);
  const list = vt.over.children, m = z * 5 / 128 + .01; list.length = 0; if (z > 256) list.push(vt.all); else { const a = Math.max(0, (x0 - m) / 128 | 0), b = Math.max(0, (y0 - m) / 128 | 0), c = Math.min(31, (x0 + z + m) / 128 | 0), d = Math.min(31, (y0 + z + m) / 128 | 0); for (let j = b; j <= d; j++) for (let i = a; i <= c; i++) { const o = vt.ch[j * 32 + i]; if (o) list.push(o); } }
  if (l <= 7) { const D = vt.dabs, A = D.geometry.attributes.d.array, K = D.geometry.attributes.e.array, T = land.T; let n = 0; const put = (x, y, r, k, t, a) => { if (n >= 600) return; A[n * 3] = x; A[n * 3 + 1] = y; A[n * 3 + 2] = r; K[n * 4] = k; K[n * 4 + 1] = 1; K[n * 4 + 2] = t; K[n * 4 + 3] = a; n++; }; const e = m + 9.5;
    treesNear(x0 - HALF - e, y0 - HALF - e, x0 - HALF + z + e, y0 - HALF + z + e, i => { const k = T.k[i]; if (k === 6 || k === 7) return; put(T.x[i] + HALF, T.z[i] + HALF, (k === 3 || k === 4 ? 3 : k === 5 ? 3 : 7.2) * T.s[i], k === 3 || k === 4 ? 21 : 20, k === 2 ? 1 : k === 1 ? -1 : (T.v[i] & 63) / 160, 1); });
    for (const q of vt.scorch) if (q.x > x0 - q.r - m && q.x < x0 + z + q.r + m && q.z > y0 - q.r - m && q.z < y0 + z + q.r + m) put(q.x, q.z, q.r, 22, q.s, q.a); if (n) { D.geometry.instanceCount = n; D.geometry.attributes.d.needsUpdate = D.geometry.attributes.e.needsUpdate = true; list.push(D); } }
  if (list.length) renderer.render(vt.over, vt.cam); vt.made++;
}
/** a scorch mark: goes into the pages themselves, so it costs nothing afterwards */
export function scorchGround(x, z, r, a = .95) { const q = { x: x + HALF, z: z + HALF, r, s: Math.random() * 90, a }; vt.scorch.push(q); if (vt.scorch.length > 260) vt.scorch.shift(); vt.bad.push(q); }
const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), sp = new THREE.Sphere(); let alt = 0;
export const view = { fr, get alt() { return alt; } };
function pages(cam, all) {
  const cx = cam.position.x + HALF, cz = cam.position.z + HALF, R = maps.vtR.value, f = ++vt.frame; vt.want.length = 0;
  for (const q of vt.bad) for (const s of vt.sl) if (s.l >= 0 && s.l < 8) { const z = 2 ** s.l, t = vt.tag[s.l][s.e], x = (t & 4095) * z, y = (t >> 12) * z, m = q.r * 1.3 + z * .04; if (q.x > x - m && q.x < x + z + m && q.z > y - m && q.z < y + z + m) s.old = true; } vt.bad.length = 0;
  for (let l = LV - 1; l >= 0; l--) { const z = 2 ** l, r = R * z * (l < 12 ? 1.02 : 9), r2 = r * r - alt * alt, inner = l ? R * z * .25 * .87 : 0; if (r2 < 0) continue; const w = sq(r2), mx = 4096 / z - 1, T = vt.tag[l], S = vt.slot[l], a = Math.max(0, Math.floor((cx - w) / z), Math.floor(cx / z) - 15), c = Math.min(mx, Math.floor((cx + w) / z), Math.floor(cx / z) + 15), d = Math.min(mx, Math.floor((cz + w) / z), Math.floor(cz / z) + 15);
    for (let j = Math.max(0, Math.floor((cz - w) / z), Math.floor(cz / z) - 15); j <= d; j++) for (let i = a; i <= c; i++) { const nx = Math.max(i * z - cx, 0, cx - (i + 1) * z), nz = Math.max(j * z - cz, 0, cz - (j + 1) * z), q = nx * nx + nz * nz; if (q > r2) continue;
      if (l < 11) { const fx = Math.max(Math.abs(i * z - cx), Math.abs((i + 1) * z - cx)), fz = Math.max(Math.abs(j * z - cz), Math.abs((j + 1) * z - cz)); if (fx * fx + fz * fz + alt * alt < inner * inner) continue; const x = (i + .5) * z - HALF, y = (j + .5) * z - HALF; sp.center.set(x, heightAt(x, y), y); sp.radius = z * .75 + (l > 4 ? z * .3 : .5); if (!all && !fr.intersectsSphere(sp)) continue; }
      const e = (j & 31) * WN + (i & 31), t = j << 12 | i; if (T[e] === t) { const s = vt.sl[S[e]]; s.used = f; if (s.old) vt.want.push([l + 3, q, l, i, j, e, s]); } else vt.want.push([l, q, l, i, j, e, null]); } }
  vt.missing = vt.want.length; if (vt.missing) { vt.want.sort((a, b) => b[0] - a[0] || a[1] - b[1]); let n = all || (cam.jump ? 40 : vt.budget); const lru = [];
    for (const [, , l, i, j, e, old] of vt.want) { if (n-- <= 0) break; let s = old; if (!s) { const o = vt.slot[l][e]; if (o >= 0) s = vt.sl[o]; else { if (!lru.length) { for (const q of vt.sl) if (q.used < f) lru.push(q); lru.sort((a, b) => b.used - a.used); if (!lru.length) break; } do s = lru.pop(); while (s && s.used === f); if (!s) break; if (s.l >= 0) { vt.tag[s.l][s.e] = -1; vt.slot[s.l][s.e] = -1; } } }
      s.l = l; s.e = e; s.used = f; s.old = false; vt.tag[l][e] = j << 12 | i; vt.slot[l][e] = s.i; drawPage(s, l, i, j); vt.dirty = true; }
    renderer.setRenderTarget(null); }
  const k = Math.floor(cx) * 8192 + Math.floor(cz); if (vt.dirty || k !== vt.k) { vt.k = k; vt.dirty = false; const P = vt.pt, W4 = WN * LV * 4; // each entry points at its own page, or at the best coarser one that is ready
    for (let l = LV - 1; l >= 0; l--) { const z = 2 ** l, ox = Math.floor(cx / z) - 16, oz = Math.floor(cz / z) - 16, T = vt.tag[l], S = vt.slot[l]; for (let b = 0; b < WN; b++) { const j = oz + b, y = j & 31; for (let a = 0; a < WN; a++) { const i = ox + a, x = i & 31, e = y * WN + x, o = y * W4 + (l * WN + x) * 4; if (T[e] === (j << 12 | i) && i >= 0 && j >= 0) { const s = vt.sl[S[e]]; P[o] = s.ax; P[o + 1] = s.ay; P[o + 2] = l; } else if (l < LV - 1) { const u = ((j >> 1) & 31) * W4 + ((l + 1) * WN + ((i >> 1) & 31)) * 4; P[o] = P[u]; P[o + 1] = P[u + 1]; P[o + 2] = P[u + 2]; } P[o + 3] = 255; } } }
    vt.ptT.needsUpdate = true; }
}

// ---------- strips and patches from the county file ----------
const KIND = { hwy: 0, main: 1, street: 2, back: 3, county: 4, lane: 5, drive: 6 }, WID = { hwy: [3.7, 2.4], main: [7, 0], street: [4.5, .3], back: [4, .3], county: [3.1, .9], lane: [1.8, .8], drive: [1.6, .5] };
export const skirts = []; // {x,z,r,w,d} footprints with bare earth round them, filled in by the buildings
function buildOver() {
  const C = land.C, ch = Array.from({ length: 1024 }, () => ({ p: [], u: [], k: [], i: [] }));
  const quad = (P, Q, K) => { const x = (P[0][0] + P[2][0]) / 2 + HALF, z = (P[0][1] + P[2][1]) / 2 + HALF, r = Math.max(hypot(P[0][0] - P[2][0], P[0][1] - P[2][1]), hypot(P[1][0] - P[3][0], P[1][1] - P[3][1])) / 2; for (let j = Math.max(0, (z - r) / 128 | 0); j <= Math.min(31, (z + r) / 128 | 0); j++) for (let i = Math.max(0, (x - r) / 128 | 0); i <= Math.min(31, (x + r) / 128 | 0); i++) { const c = ch[j * 32 + i], n = c.p.length / 3; for (let a = 0; a < 4; a++) { c.p.push(P[a][0] + HALF, P[a][1] + HALF, 0); c.u.push(...Q[a]); c.k.push(...K); } c.i.push(n, n + 1, n + 2, n, n + 2, n + 3); } };
  const rect = (x, z, w, d, r, k, m = 0, seed = 0) => { const c = Math.cos(r), s = Math.sin(r), a = w / 2 + m, b = d / 2 + m, P = [[-a, -b], [a, -b], [a, b], [-a, b]]; quad(P.map(([u, v]) => [x + u * c + v * s, z - u * s + v * c]), P, [k, w / 2, d / 2, seed]); };
  const strip = (P, k, hw, ex, seed) => { const n = P.length, L = [0]; for (let i = 1; i < n; i++) L.push(L[i - 1] + hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const N = P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], l = hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; }), w = hw + ex;
    for (let i = 1; i < n; i++) { const a = P[i - 1], b = P[i], p = N[i - 1], q = N[i], m = Math.max(1, Math.ceil((L[i] - L[i - 1]) / 40)); for (let j = 0; j < m; j++) { const at = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], nt = t => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], A = at(j / m), B = at((j + 1) / m), E = nt(j / m), F = nt((j + 1) / m), l0 = L[i - 1] + (L[i] - L[i - 1]) * j / m, l1 = L[i - 1] + (L[i] - L[i - 1]) * (j + 1) / m;
      quad([[A[0] - E[0] * w, A[1] - E[1] * w], [B[0] - F[0] * w, B[1] - F[1] * w], [B[0] + F[0] * w, B[1] + F[1] * w], [A[0] + E[0] * w, A[1] + E[1] * w]], [[-w, l0], [-w, l1], [w, l1], [w, l0]], [k, hw, L[n - 1], seed]); } } };
  for (const s of skirts) rect(s.x, s.z, s.w, s.d, s.r, 11, 2.2);
  for (const l of C.lots) { const k = { asphalt: 7, concrete: 8, gravel: 9 }[l[5]]; rect(l[0], l[1], l[2], l[3], 0, k, .6); }
  for (const c of ['drive', 'lane', 'county', 'back', 'street', 'main', 'hwy']) C.roads.forEach((r, i) => { if (r.c === c) strip(r.p, KIND[c], WID[c][0], WID[c][1], (i * 37 % 100) / 100); });
  for (const [x, z, w, d, , , n] of C.lots) for (let r = 0; r < n; r++) { const zz = n === 1 ? z + d / 2 - 4 : z - d / 2 + 5 + r * (d - 10) / (n - 1); for (let a = -w / 2 + 3; a <= w / 2 - 3; a += 2.9) strip([[x + a, zz - 2.5], [x + a, zz + 2.5]], 10, .05, .05, 0); }
  for (const p of paths) strip(p, 12, p.w || .9, .1, 0);
  for (const m of marks) if (m.p) strip(m.p, m.k, m.hw || 1.1, .1, m.v ?? 1); else rect(m.x, m.z, m.w, m.d, m.r || 0, m.k, .3, m.v ?? .5);
  const geo = c => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(c.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(c.u, 2)); g.setAttribute('k', new THREE.Float32BufferAttribute(c.k, 4)); g.setIndex(c.i); const m = new THREE.Mesh(g, overMat); m.frustumCulled = false; return m; };
  vt.ch = ch.map(c => c.i.length ? geo(c) : null); const all = { p: [], u: [], k: [], i: [] }; for (const c of ch) { const n = all.p.length / 3; for (const k of ['p', 'u', 'k']) for (const v of c[k]) all[k].push(v); for (const v of c.i) all.i.push(v + n); } vt.all = geo(all);
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('d', new THREE.InstancedBufferAttribute(new Float32Array(1800), 3)); g.setAttribute('e', new THREE.InstancedBufferAttribute(new Float32Array(2400), 4));
  const m = overMat.clone(); m.uniforms = baseMat.uniforms; m.vertexShader = 'in vec3 position,d;in vec4 e;out vec2 w,q;flat out vec4 K;uniform vec3 pg;void main(){q=position.xy;w=d.xy+q*d.z;K=e;vec2 p=((w-pg.xy)/pg.z*128.+4.)/136.;gl_Position=vec4(p*2.-1.,0.,1.);}'; vt.dabs = new THREE.Mesh(g, m); vt.dabs.frustumCulled = false; vt.dabs.renderOrder = 1;
}
/** marks on the ground: {x, z, w, d, r (radians), k (13 oil, 14 tar patch, 17 burnt, 18 mud), v 0..1} or {p: [[x, z], ..], hw, k (15 skid marks, 16 ruts), v} */
export const marks = [];
export const paths = []; // concrete walks: arrays of [x,z], optional .w half width

// ---------- the mesh ----------
const QN = 16, LODS = 8, R0 = 155; let nodes, tile, far, minmax = [];
export const terrainMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
terrainMat.onBeforeCompile = s => { Object.assign(s.uniforms, maps);
  s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aN;varying vec3 vWp;varying float vCr;uniform float uAlt;uniform vec3 eye;uniform vec2 uCrop;uniform highp usampler2D tUse;uniform sampler2D tBurn;${HGLSL}
float cr1(ivec2 p){int t=int(texelFetch(tUse,clamp(p,ivec2(0),ivec2(2047)),0).r);return t==5?2.05:t==6?.80:t==14?.50:t==15?.34:0.;}
float crop(ivec2 p){float a=min(min(cr1(p),cr1(p-ivec2(1,0))),min(cr1(p-ivec2(0,1)),cr1(p-ivec2(1,1))));return a>0.?a*(1.-smoothstep(.1,.5,textureLod(tBurn,vec2(p)/2048.,0.).r)):0.;}`).replace('#include <begin_vertex>', `float cs=aN.z/${QN}.;vec2 g=position.xz;vec2 w0=aN.xy+g*cs;float dd=length(vec3(w0.x-eye.x,uAlt,w0.y-eye.z));float R=${R0}.*exp2(aN.w);float mk=clamp((dd/R-.8)*5.2,0.,1.);
   vec2 g2=g-mod(g,2.);ivec2 p0=ivec2((w0+2048.)*.5),p1=ivec2((aN.xy+g2*cs+2048.)*.5);vec2 w1=mix(w0,aN.xy+g2*cs,mk);float ck=smoothstep(uCrop.x,uCrop.y,dd);vec3 transformed=vec3(w1.x,mix(hAt(p0),hAt(p1),mk),w1.y);vCr=0.;if(ck>0.){vCr=mix(crop(p0),crop(p1),mk);transformed.y+=ck*vCr;}vWp=transformed;`);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp;varying float vCr;uniform sampler2D tBurn,tNz;uniform float uTime;vec3 vA;vec4 vB;vec2 vBurn;${VTGLSL}`)
    .replace('#include <map_fragment>', `vt(vWp,cameraPosition,vA,vB);vBurn=texture2D(tBurn,(vWp.xz+2048.)/4096.).rg;vec3 bn=texture2D(tNz,vWp.xz*.31).rgb;float ch=smoothstep(.12,.62,vBurn.r+(bn.g-.5)*.5*step(.02,vBurn.r));vec3 bc=mix(vec3(.014,.012,.011),vec3(.13,.12,.115),smoothstep(.55,.80,bn.r*.5+bn.b*.5)*.6);if(vCr>.02)vA*=mix(.30,1.,smoothstep(.1,1.6,vCr))*(1.+(texture2D(tNz,vec2((vWp.x+vWp.z)*.41,vCr*.11)).g-.5)*1.3*smoothstep(2.04,1.5,vCr));diffuseColor.rgb=mix(vA,bc,ch);`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(vB.b,.96,ch);').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor*=mix(.30,1.,smoothstep(.86,.55,vB.b))*(1.-.6*ch);material.specularColorBlended=material.specularColor;')
    .replace('#include <normal_fragment_maps>', 'vec2 nn=vB.xy*2.-1.;vec3 Nw=vec3(nn.x,sqrt(max(1.-dot(nn,nn),.05)),nn.y);float vg=smoothstep(-.004,.035,vA.g-vA.r*.95)*smoothstep(.70,.88,vB.b)*(1.-ch);Nw=normalize(Nw+vg*.62*vec3(SUND.x,0.,SUND.z));normal=normalize((viewMatrix*vec4(Nw,0.)).xyz);')
    .replace('#include <emissivemap_fragment>', `float em=vBurn.g*smoothstep(.50,.74,bn.b*.6+texture2D(tNz,vWp.xz*.083+uTime*.004).g*.6);totalEmissiveRadiance+=em*vec3(2.6,.50,.05)*(.7+.3*sin(uTime*5.+bn.r*40.));`);
  s.uniforms.uAlt = uAlt; s.uniforms.eye = eye; s.uniforms.uCrop = uCrop; };
terrainMat.customProgramCacheKey = () => 'terrain'; const uAlt = U(0), eye = U(new V3()), uCrop = U(new THREE.Vector2(46, 82));
function buildMesh() {
  const g = new THREE.InstancedBufferGeometry(), p = [], ix = []; for (let j = 0; j <= QN; j++) for (let i = 0; i <= QN; i++) p.push(i, 0, j); const v = (i, j) => j * (QN + 1) + i; for (let j = 0; j < QN; j++) for (let i = 0; i < QN; i++) ix.push(v(i, j), v(i, j + 1), v(i + 1, j), v(i + 1, j), v(i, j + 1), v(i + 1, j + 1));
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(ix); nodes = new THREE.InstancedBufferAttribute(new Float32Array(4 * 1400), 4); nodes.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aN', nodes); tile = new THREE.Mesh(g, terrainMat); tile.frustumCulled = false; tile.receiveShadow = true; tile.matrixAutoUpdate = false; tile.renderOrder = 5; scene.add(tile);
  const H = land.H; let n = 128, a = new Float32Array(n * n * 2); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let lo = 1e9, hi = -1e9; for (let y = j * 16; y <= j * 16 + 16; y++) for (let x = i * 16, o = y * NV + x; x <= i * 16 + 16; x++, o++) { const h = H[o]; if (h < lo) lo = h; if (h > hi) hi = h; } a[(j * n + i) * 2] = lo; a[(j * n + i) * 2 + 1] = hi; } minmax = [a];
  while (n > 1) { const m = n >> 1, b = new Float32Array(m * m * 2); for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { let lo = 1e9, hi = -1e9; for (let q = 0; q < 4; q++) { const o = ((j * 2 + (q >> 1)) * n + i * 2 + (q & 1)) * 2; lo = Math.min(lo, a[o]); hi = Math.max(hi, a[o + 1]); } b[(j * m + i) * 2] = lo; b[(j * m + i) * 2 + 1] = hi; } minmax.push(b); a = b; n = m; }
}
const bx = new THREE.Box3(); let nn = 0; export const tInfo = { nodes: 0 };
/** is a square of ground with things up to `up` metres high inside the view? */
export function seen(x0, z0, x1, z1, lo, hi) { bx.min.set(x0, lo, z0); bx.max.set(x1, hi, z1); return fr.intersectsBox(bx); }
export function heightRange(x0, z0, l) { const n = 128 >> l, i = clamp((x0 + HALF) / (32 << l) | 0, 0, n - 1), j = clamp((z0 + HALF) / (32 << l) | 0, 0, n - 1), o = (j * n + i) * 2; return [minmax[l][o], minmax[l][o + 1]]; }
function pick(l, i, j, cx, cz) { const s = 32 << l, x = i * s - HALF, z = j * s - HALF, o = (j * (128 >> l) + i) * 2, m = minmax[l]; bx.min.set(x, m[o], z); bx.max.set(x + s, m[o + 1], z + s); if (!fr.intersectsBox(bx)) return; const dx = Math.max(x - cx, 0, cx - x - s), dz = Math.max(z - cz, 0, cz - z - s);
  if (l === 0 || sq(dx * dx + dz * dz + alt * alt) > R0 * 2 ** (l - 1)) { if (nn < 1400) nodes.array.set([x, z, s, l], nn++ * 4); return; } const q = i * 2, r = j * 2, a = cx > x + s / 2 ? 1 : 0, b = cz > z + s / 2 ? 1 : 0; for (let k = 0; k < 4; k++) pick(l - 1, q + (k & 1 ^ a), r + (k >> 1 ^ b), cx, cz); }
export function updateTerrain(cam, all) {
  pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); fr.setFromProjectionMatrix(pm); const c = cam.position; alt = Math.max(0, c.y - heightAt(c.x, c.z)); uAlt.value = alt; eye.value.copy(c); nn = 0; pick(LODS - 1, 0, 0, c.x, c.z); tile.geometry.instanceCount = nn; nodes.clearUpdateRanges(); nodes.addUpdateRange(0, nn * 4); nodes.needsUpdate = true; tInfo.nodes = nn; pages(cam, all);
}
/** the hills beyond the county line, only ever seen through haze */
function buildFar() {
  const A = 160, R = [0, .012, .05, .12, .22, .36, .55, .8, 1], p = [], ix = [], col = [], edge = a => { const x = Math.sin(a), z = Math.cos(a), k = 2040 / Math.max(Math.abs(x), Math.abs(z)); return [x * k, z * k]; };
  const n = (a, r) => Math.sin(a * 5 + r * 3.1) * .5 + Math.sin(a * 11 - r * 5.3 + 1) * .3 + Math.sin(a * 23 + r * 9 + 2) * .2;
  R.forEach((t, j) => { for (let i = 0; i < A; i++) { const a = i / A * 6.28318, [ex, ez] = edge(a), k = 1 + t * 3.4, h = heightAt(ex, ez), m = 110 + 230 * (.5 + .5 * n(a, 0)) * (1 - .35 * Math.sin(a)), s = Math.min(1, t * 3.2); const y = j === 0 ? h - 7 : h + (m * (.55 + .45 * n(a * 1.7, t * 7)) - h * .4) * s * s * (3 - 2 * s) * (1 - Math.max(0, t - .75) * 1.6) - 3; p.push(ex * (j ? k : .985), y, ez * (j ? k : .985)); const g = .75 + .35 * n(a * 3, t * 11); col.push(.052 * g, .050 * g, .022 * g); } });
  for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < A; i++) { const a = j * A + i, b = j * A + (i + 1) % A; ix.push(a, a + A, b, b, a + A, b + A); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ix); g.computeVertexNormals(); far = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide })); far.frustumCulled = false; far.renderOrder = 6; scene.add(far);
}
function buildWater() {
  const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(.030, .034, .022), roughness: .07, metalness: 0, transparent: true, opacity: .84, depthWrite: true }); mat.onBeforeCompile = s => { s.uniforms.tNz = noiseTex; s.uniforms.uTime = maps.uTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWw=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWw;uniform sampler2D tNz;uniform float uTime;').replace('#include <normal_fragment_maps>', 'vec2 q=vWw.xz;vec2 wn=(texture2D(tNz,q*.11-vec2(0.,uTime*.045)).rg+texture2D(tNz,q*.27+vec2(uTime*.02,-uTime*.09)).gb-1.)*.34*exp(-length(vViewPosition)*.012);normal=normalize((viewMatrix*vec4(wn.x,1.,wn.y,0.)).xyz);'); }; mat.customProgramCacheKey = () => 'water';
  const p = [], ix = [], k = {}; let i = 0; for (let z = -2040; z <= 2040; z += 6, i++) { creekAt(z, k); const l = hypot(k.dx, k.dz), nx = k.dz / l, nz = -k.dx / l; p.push(k.x + nx * 7.5, k.y, z + nz * 7.5, k.x - nx * 7.5, k.y, z - nz * 7.5); if (i) { const a = i * 2 - 2; ix.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } }
  const P = land.C.pond, o = p.length / 3; p.push(P[0], P[3], P[1]); for (let a = 0; a <= 40; a++) p.push(P[0] + Math.sin(a / 20 * Math.PI) * 60, P[3], P[1] + Math.cos(a / 20 * Math.PI) * 60); for (let a = 0; a < 40; a++) ix.push(o, o + 1 + a, o + 2 + a);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.frustumCulled = false; m.renderOrder = 7; scene.add(m);
}
export async function buildTerrain() {
  const tex = (d, w, h, f, t, internal) => { const x = new THREE.DataTexture(d, w, h, f, t); x.minFilter = x.magFilter = THREE.NearestFilter; if (internal) x.internalFormat = internal; x.needsUpdate = true; return x; };
  maps.tH.value = tex(land.H, NV, NV, THREE.RedFormat, THREE.FloatType); const ug = new Uint8Array(2048 * 2048 * 2); for (let i = 0; i < 2048 * 2048; i++) { ug[i * 2] = land.USE[i]; ug[i * 2 + 1] = land.FLD[i]; } maps.tUse.value = tex(ug, 2048, 2048, THREE.RGIntegerFormat, THREE.UnsignedByteType, 'RG8UI');
  const fp = new Float32Array(1024); land.C.fields.forEach((f, i) => { if (!f) return; const r = f.r * Math.PI / 180; fp.set([Math.cos(r), Math.sin(r), f.v / 255, f.t], i * 4); }); maps.tFP.value = tex(fp, 256, 1, THREE.RGBAFormat, THREE.FloatType);
  useHeights(maps.tH);
  const Q = quality.level === 'low' ? 256 : 512, [a, b] = await Promise.all([loadLayers('ground_a.webp', 16, Q, true), loadLayers('ground_b.jpg', 16, Q, false)]); baseMat.uniforms.gA.value = a; baseMat.uniforms.gB.value = b;
  const nr = new THREE.WebGLRenderTarget(2048, 2048, { depthBuffer: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true }), nm = new THREE.ShaderMaterial({ depthTest: false, uniforms: { tH: maps.tH }, vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: HGLSL + 'void main(){ivec2 p=ivec2(gl_FragCoord.xy);float a=hAt(p),b=hAt(p+ivec2(1,0)),c=hAt(p+ivec2(0,1)),d=hAt(p+ivec2(1,1));vec3 n=normalize(vec3((a+c-b-d)*.5,2.,(a+b-c-d)*.5));gl_FragColor=vec4(n.xz*.5+.5,0.,1.);}' });
  const s = new THREE.Scene(), m = new THREE.Mesh(fsq, nm); m.frustumCulled = false; s.add(m); renderer.setRenderTarget(nr); renderer.render(s, vt.cam); renderer.setRenderTarget(null); maps.tNrm.value = nr.texture;
  const q = new THREE.Mesh(fsq, baseMat); q.frustumCulled = false; vt.base.add(q); buildOver(); setupPages(); buildMesh(); buildFar(); buildWater(); before.push(updateTerrain);
}
