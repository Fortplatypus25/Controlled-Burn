// Renderer, HDR pipeline (scene -> AO -> light shafts -> fire -> bloom -> grade), sun or moon with near and far shadows, height fog, many small lamps, shared material helpers
import { hypot } from './num.js';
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
export const camera = new THREE.PerspectiveCamera(62, 1, 0.16, 9000);
export const time = { t: 0, dt: 0, real: 0, real_dt: .016, scale: 1 };
export const noiseTex = { value: null };
export const FOG = new THREE.Color(.42, .40, .42);
scene.fog = new THREE.FogExp2(FOG, .001); // only switches fog on: the shader pieces below work it out from the height of the land

// ---------- light and air shared by every material ----------
/** points to the light in the sky: the sun, or the moon at night. day.js moves it */
export const SUN = new V3(-.82, .32, .47).normalize();
const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true;
const farNone = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType); farNone.compareFunction = THREE.LessEqualCompare; farNone.needsUpdate = true;
const noLamps = new THREE.DataTexture(new Uint32Array(4), 1, 1, THREE.RGBAIntegerFormat, THREE.UnsignedIntType); noLamps.internalFormat = 'RGBA32UI'; noLamps.needsUpdate = true;
const uv = (x, y, z) => ({ value: new V3(x, y, z) });
const noGI = new THREE.Data3DTexture(new Uint8Array(4), 1, 1, 1); noGI.needsUpdate = true;
/** uniforms that every material gets: light colours, haze, wide shadow map, hill shadows and the lamp grid */
export const shared = { uSun: { value: SUN }, uGlow: uv(-.82, .32, .47), uSunC: uv(5.4, 3.78, 2.32), uAmS: uv(1, 1.2, 1.4), uAmG: uv(.6, .47, .26), uAmW: uv(1.2, .7, .36), uHz0: uv(.30, .36, .45), uHz1: uv(.62, .50, .42), uHz2: uv(1.3, .8, .42), uMist: uv(.00026, .0022, .18),
  tHill: { value: white }, tFar: { value: farNone }, farM: { value: new THREE.Matrix4().makeScale(0, 0, 0) }, tLG: { value: noLamps }, tLD: { value: white }, uLG: { value: new THREE.Vector4(0, 0, 1 / 8, 0) }, uRm: { value: Array.from({ length: 16 }, () => new THREE.Vector4()) }, tGI: { value: noGI } };
/** haze over the whole county and mist that lies in the creek valley (the creek falls 12.6 m per km towards +z) */
export const AIR = `
#ifndef AIR_H
#define AIR_H
uniform vec3 uSun,uGlow,uHz0,uHz1,uHz2,uMist;
#define SUND uSun
vec3 hazeCol(vec3 d){float s=max(dot(d,uGlow)*.5+.5,0.);vec3 c=mix(uHz0,uHz1,s*s);c=mix(c,uHz2,pow(s,9.));return c*(1.-.25*max(d.y,0.));}
float layer(float y,float dy,float L,float k,float a){float t=dy*L*k;float e=a*exp(-max(y,0.)*k);return e*L*(abs(t)>1e-3?(1.-exp(-clamp(t,-30.,30.)))/t:1.-.5*t);}
vec4 airAt(vec3 cam,vec3 r){float L=max(length(r),1e-3);vec3 d=r/L;float o=layer(cam.y-40.,d.y,L,1./190.,uMist.x)+min(layer(cam.y+.0126*cam.z-34.,d.y+.0126*d.z,L,uMist.z,uMist.y),1.1);
 return vec4(hazeCol(d),1.-exp(-o));}
#endif
`;
/** lamps, fires and headlights: every 8 m square of ground near the camera knows the (up to 16) lights that reach it */
export const LAMPS = `
#ifndef LAMPS_H
#define LAMPS_H
uniform highp usampler2D tLG;uniform highp sampler2D tLD;uniform vec4 uLG;
uvec4 lampIds(vec3 w){vec2 g=(w.xz-uLG.xy)*uLG.z;if(uLG.w<.5||min(g.x,g.y)<0.||max(g.x,g.y)>=64.)return uvec4(0u);return texelFetch(tLG,ivec2(g),0);}
uint lampId(uvec4 i,int k){return i[k>>2]>>uint((k&3)*8)&255u;}
vec3 lamp(uint id,vec3 w,out vec3 L){vec4 a=texelFetch(tLD,ivec2(int(id),0),0);L=a.xyz-w;float d2=dot(L,L),r2=a.w*a.w,bx=1.;if(d2>=r2)return vec3(0.);if(a.w<0.){vec4 e=texelFetch(tLD,ivec2(int(id),3),0),g=texelFetch(tLD,ivec2(int(id),4),0);vec2 d=w.xz-e.xy,l=vec2(d.x*g.x-d.y*g.y,d.x*g.y+d.y*g.x),q=e.zw-abs(l);bx=clamp(min(q.x,q.y)*12.+.5,0.,1.)*(1.-step(l.x,g.z)*step(l.y,g.w));if(bx<=0.)return vec3(0.);}L/=max(sqrt(d2),.01);vec4 c=texelFetch(tLD,ivec2(int(id),1),0);float q=1.-d2*d2/(r2*r2);float at=q*q/(d2+.35)*bx;if(c.a>-1.5){vec4 s=texelFetch(tLD,ivec2(int(id),2),0);at*=smoothstep(c.a,s.a,dot(-L,s.xyz));}return c.rgb*at;}
/** light of all lamps on a matte surface; soft: how much also reaches the side that faces away */
vec3 lampLit(vec3 w,vec3 n,float soft){uvec4 i=lampIds(w);vec3 o=vec3(0.),L;for(int k=0;k<16;k++){uint id=lampId(i,k);if(id==0u)break;vec3 c=lamp(id,w,L);o+=c*max(dot(n,L)*(1.-soft)+soft,0.);}return o;}
#endif
`;
const SC = THREE.ShaderChunk;
SC.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vFog;\n#endif\n';
SC.fog_vertex = '#ifdef USE_FOG\nvFog=mvPosition.xyz*mat3(viewMatrix);\n#endif\n';
SC.fog_pars_fragment = '#ifdef USE_FOG\nvarying vec3 vFog;' + AIR + '#endif\n';
SC.fog_fragment = '#ifdef USE_FOG\n{vec4 fg=airAt(cameraPosition,vFog);gl_FragColor.rgb=mix(gl_FragColor.rgb,fg.rgb,fg.a);}\n#endif\n';
// The sun: a sharp shadow map round the player, a wide one that is only redrawn now and then, and hill shadows for the rest of the county
SC.shadowmap_pars_fragment += `
#if NUM_DIR_LIGHTS>0
uniform sampler2D tHill;uniform highp sampler2DShadow tFar;uniform mat4 farM;
/** a soft edge about 8 cm wide without any noise: nine filtered samples weighted like a tent */
float sunNear(highp sampler2DShadow m,vec2 sz,float bias,vec4 sc){vec3 c=sc.xyz/sc.w;c.z+=bias;if(c.z>1.||any(greaterThan(abs(c.xy-.5),vec2(.5))))return 1.;vec2 u=c.xy*sz,b=floor(u+.5),s=u+.5-b;b=(b-.5)/sz;vec2 w0=4.-3.*s,w2=1.+3.*s,o0=((3.-2.*s)/w0-2.)/sz,o1=((3.+s)/7.)/sz,o2=(s/w2+2.)/sz;
 float r=w0.y*(w0.x*texture(m,vec3(b+o0,c.z))+7.*texture(m,vec3(b+vec2(o1.x,o0.y),c.z))+w2.x*texture(m,vec3(b+vec2(o2.x,o0.y),c.z)));
 r+=7.*(w0.x*texture(m,vec3(b+vec2(o0.x,o1.y),c.z))+7.*texture(m,vec3(b+o1,c.z))+w2.x*texture(m,vec3(b+vec2(o2.x,o1.y),c.z)));
 r+=w2.y*(w0.x*texture(m,vec3(b+vec2(o0.x,o2.y),c.z))+7.*texture(m,vec3(b+vec2(o1.x,o2.y),c.z))+w2.x*texture(m,vec3(b+o2,c.z)));return r/144.;}
float sunVis(float n,vec4 sc,vec3 w){vec3 c=sc.xyz/sc.w;vec2 e=abs(c.xy-.5)*2.;float k=smoothstep(.84,.97,max(e.x,e.y));if(c.z>1.)k=1.;float f=1.;
 if(k>0.){vec3 q=(farM*vec4(w,1.)).xyz;e=abs(q.xy-.5)*2.;float o=max(e.x,e.y);if(o<1.&&q.z<1.){float a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832;vec2 r=vec2(cos(a),sin(a))*FAR_TEXEL;q.z-=.0009;
  f=(texture(tFar,vec3(q.xy+r,q.z))+texture(tFar,vec3(q.xy-r,q.z))+texture(tFar,vec3(q.xy+vec2(-r.y,r.x),q.z))+texture(tFar,vec3(q.xy+vec2(r.y,-r.x),q.z)))*.25;f=mix(f,1.,smoothstep(.88,.99,o));}}
 return mix(n,f,k)*smoothstep(.2,.8,texture2D(tHill,(w.xz+2048.)/4096.).r);}
#endif
`.replace(/FAR_TEXEL/g, '.0007');
SC.lights_fragment_begin = SC.lights_fragment_begin.replace(/directLight\.color \*= \( directLight\.visible && receiveShadow \) \? (getShadow\( directionalShadowMap[^;]*?\)) : 1\.0;/, 'directLight.color *= sunVis( receiveShadow ? sunNear( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowBias, vDirectionalShadowCoord[ i ] ) : 1.0, vDirectionalShadowCoord[ i ], cameraPosition - vViewPosition * mat3( viewMatrix ) );');
SC.lights_pars_begin += LAMPS;
// rooms: up to four boxes (middle and turn; half sizes and heights; share; slopes of the roof). Inside, the light of the sky is replaced by what the rays of gi.js found:
// the light that arrives at this point from the side it faces, and for polished things the light from the direction they mirror
SC.aomap_fragment += `
#ifdef STANDARD
{ vec3 rw = cameraPosition - vViewPosition * mat3( viewMatrix ); for ( int i = 0; i < 4; i ++ ) { vec4 a = uRm[ i * 4 ], b = uRm[ i * 4 + 1 ], c = uRm[ i * 4 + 3 ]; if ( b.x <= 0. || rw.y < b.z || rw.y > b.w ) continue; vec2 d = rw.xz - a.xy; vec3 lp = vec3( d.x * a.z - d.y * a.w, rw.y, d.x * a.w + d.y * a.z ); vec2 q = b.xy - abs( lp.xz );
 float e = smoothstep( -.05, .04, min( min( q.x, q.y ), min( c.x + c.y * abs( lp.x ), c.z + c.w * abs( lp.x ) ) - lp.y ) ); if ( e <= 0. ) continue;
 vec3 hs = vec3( b.x, ( b.w - b.z ) * .5, b.y ), wn = inverseTransformDirection( normal, viewMatrix ), ln = vec3( wn.x * a.z - wn.z * a.w, wn.y, wn.x * a.w + wn.z * a.z ); lp.y -= ( b.z + b.w ) * .5;
 #ifndef GI_AO
 #define GI_AO 1.
 #endif
 reflectedLight.indirectDiffuse = mix( reflectedLight.indirectDiffuse, giAt( i, ( lp + ln * .30 ) / hs * .5 + .5, ln ) * material.diffuseContribution * GI_AO, e );
 #ifdef USE_ENVMAP
 vec3 rr = inverseTransformDirection( reflect( - geometryViewDir, normal ), viewMatrix ); rr = normalize( vec3( rr.x * a.z - rr.z * a.w, rr.y, rr.x * a.w + rr.z * a.z ) ); vec3 far = ( sign( rr ) * hs - lp ) / ( abs( rr ) + 1e-4 ) * sign( rr ); float tr = max( min( far.x, min( far.y, far.z ) ), 0. );
 vec3 rc = giAt( i, ( lp + rr * tr * mix( .72, .35, material.roughness ) ) / hs * .5 + .5, rr ); reflectedLight.indirectSpecular = mix( reflectedLight.indirectSpecular, rc * ( material.specularColorBlended * material.dfg.x + material.specularF90 * material.dfg.y ) * GI_SO, e );
 #endif
 } }
#endif
`;
SC.aomap_pars_fragment += `
#ifdef STANDARD
uniform vec4 uRm[ 16 ];uniform highp sampler3D tGI;
#ifndef GI_SO
#define GI_SO 1.
#endif
vec3 giAt( int r, vec3 u, vec3 n ) { vec3 w = n * n, q = vec3( ( float( r ) * 20. + clamp( u.x * 20., .5, 19.5 ) ) / 80., clamp( u.y * 8., .5, 7.5 ) / 48., clamp( u.z, .025, .975 ) ); vec4 o = texture( tGI, q + vec3( 0., n.x > 0. ? 0. : 1. / 6., 0. ) ) * w.x + texture( tGI, q + vec3( 0., n.y > 0. ? 2. / 6. : 3. / 6., 0. ) ) * w.y + texture( tGI, q + vec3( 0., n.z > 0. ? 4. / 6. : 5. / 6., 0. ) ) * w.z; vec4 b = texture( tGI, q + vec3( 0., n.x > 0. ? 1. / 6. : 0., 0. ) ) * w.x + texture( tGI, q + vec3( 0., n.y > 0. ? 3. / 6. : 2. / 6., 0. ) ) * w.y + texture( tGI, q + vec3( 0., n.z > 0. ? 5. / 6. : 4. / 6., 0. ) ) * w.z; o += b * .3; return o.rgb / max( o.a, .02 ); }
#endif
`;
SC.lights_fragment_begin += `
#if defined( RE_Direct ) && ! defined( NO_LAMPS )
{ vec3 lw = cameraPosition - vViewPosition * mat3( viewMatrix ); uvec4 li = lampIds( lw ); for ( int k = 0; k < 16; k ++ ) { uint id = lampId( li, k ); if ( id == 0u ) break; vec3 ld; vec3 lc = lamp( id, lw, ld ); if ( lc.r + lc.g + lc.b < .0004 ) continue;
 directLight.direction = normalize( ( viewMatrix * vec4( ld, 0. ) ).xyz ); directLight.color = lc; directLight.visible = true; RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); } }
#endif
`;
/** Many graphics cards answer impossible sums (a power of a negative number, zero divided by zero) with "not a number". The glow and the blur would spread one
 *  such pixel over large parts of the picture and leave them black, so nothing may write one: broken() looks at the bits, because compilers like to drop isnan() */
export const SANE = `
#ifndef SANE_H
#define SANE_H
precision highp int;
bool broken(vec4 c){uvec4 e=floatBitsToUint(c)&uvec4(0x7f800000u);return e.x==0x7f800000u||e.y==0x7f800000u||e.z==0x7f800000u||e.w==0x7f800000u;}
bool broken(float x){return (floatBitsToUint(x)&0x7f800000u)==0x7f800000u;}
#endif
`;
const MAIN = /void\s+main\s*\(\s*(?:void\s*)?\)/;
/** for the shaders of fire, smoke and simulations with the outputs o and perhaps a second one: sound numbers only. colour: o is light and cover, not any kind of value */
export const sealed = (fs, second = '', colour = true) => fs.replace(MAIN, SANE + 'void paint()') + `\nvoid main(){paint();if(broken(o))o=vec4(0.);o=${colour ? 'clamp(o,vec4(0.),vec4(200.,200.,200.,1.))' : 'clamp(o,-6e4,6e4)'};${second ? `if(broken(${second}))${second}=vec4(0.);` : ''}}`;
/** light on smoke: n its bulge towards the light (world space), d the way the eye looks, open 0..1 how freely the light gets in. Times the colour of the smoke it is what reaches the eye.
 *  Light is thrown about inside smoke many times, so it also glows softly on the side away from the sun */
export const SMOKELIGHT = `
#ifndef SMOKELIGHT_H
#define SMOKELIGHT_H
uniform vec3 uSunC,uAmS;
vec3 smokeLight(vec3 n,vec3 d,vec3 sun,float open){float w=dot(n,sun)*.5+.5,f=max(dot(d,sun),0.);f*=f;f*=f;return .318*(uSunC*open*(.30+.62*w*w+.70*f*f)+uAmS*(.50+.25*n.y+.25*open));}
#endif
`;
shared.uSafe = { value: shared.uAmS.value }; // a broken pixel takes the colour of a dull surface under the sky
const seal = (m, s) => { if (m.isMeshDepthMaterial || m.isMeshDistanceMaterial || m.isRawShaderMaterial || !/gl_FragColor|<opaque_fragment>/.test(s.fragmentShader) || !MAIN.test(s.fragmentShader)) return; s.fragmentShader = s.fragmentShader.replace(MAIN, SANE + 'uniform vec3 uSafe;\nvoid paint()') + '\nvoid main(){paint();vec4 c=gl_FragColor;if(broken(c))c=vec4(uSafe*.06,1.);gl_FragColor=vec4(clamp(c.rgb,0.,200.),c.a);}'; };
{ // every material gets the shared light uniforms and the seal, also those that change their own shader
  const P = THREE.Material.prototype;
  Object.defineProperty(P, 'onBeforeCompile', { configurable: true, get() { return this._obc || base; }, set(f) { const w = function (s, r) { Object.assign(s.uniforms, shared); f.call(this, s, r); if (this._obc === w) seal(this, s); }; w.toString = () => f.toString(); this._obc = w; } });
  const base = function (s) { Object.assign(s.uniforms, shared); if (!this._obc) seal(this, s); }; base.toString = () => 'base';
}

export const quality = { level: 'high', scale: 1, auto: true };
const HF = THREE.HalfFloatType, L = THREE.LinearFilter;
const mkRT = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: HF, minFilter: L, magFilter: L, depthBuffer: false, ...o });
const sceneRT = mkRT({ depthBuffer: true, samples: 4 });
sceneRT.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
const aoRT = mkRT({ type: THREE.UnsignedByteType });
const fireRT = mkRT({ count: 2 });
const compRT = mkRT();
const airRT = mkRT();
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

// Light shafts: low sun through trees, barns and mist, walked through the wide shadow map at half size
const airMat = pass(linZ + AIR + `uniform highp sampler2D tDepth;uniform highp sampler2DShadow tFar;uniform mat4 farM,inv;uniform vec3 cam;uniform sampler2D tN;uniform float t;
void main(){float z=lz(texture2D(tDepth,vUv).r);vec4 p=inv*vec4(vUv*2.-1.,1.,1.);vec3 r=p.xyz/p.w-cam;vec3 d=normalize(r);float cosv=dot(d,fwd);float L=min(z/max(cosv,.05),230.);
 float s=max(dot(d,SUND),0.);float ph=.055+.55*pow(s,7.);float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));float o=0.;const float N=14.;
 for(float i=0.;i<N;i++){float a=(i+j)/N,b=a*a*L;vec3 w=cam+d*b;float dl=2.*a*L/N;vec3 q=(farM*vec4(w,1.)).xyz;float v=1.;if(all(lessThan(abs(q-.5),vec3(.5))))v=texture(tFar,vec3(q.xy,q.z-.0005));
  float y=w.y+.0126*w.z-33.;float n=texture2D(tN,w.xz*.006+vec2(t*.004,t*.0015)).r*texture2D(tN,w.xz*.021-vec2(t*.006,0.)+w.y*.02).g*4.;float dn=uMist.x*4.2+uMist.y*4.5*exp(-max(y,0.)*uMist.z*1.3)*n;o+=v*dn*dl;}
 gl_FragColor=vec4(uSunC*.23*(1.-exp(-o*ph*2.2)),1.);}`.replace('uniform vec3 cam;', 'uniform vec3 cam,fwd,uSunC;'),
  { tDepth: U(sceneRT.depthTexture), inv: U(new THREE.Matrix4()), cam: U(new V3()), fwd: U(new V3()), tN: noiseTex, t: U(0), near: U(.1), far: U(1), ...shared });

const compMat = pass(`uniform sampler2D tScene,tFire,tDist,tAO,tAir;uniform vec2 aoRes;uniform float useAO,useAir;
void main(){vec4 d4=texture2D(tDist,vUv);vec2 d=broken(d4)?vec2(0.):clamp(d4.xy,-.03,.03);vec2 u=vUv+d;
 vec4 f=texture2D(tFire,vUv+d*.35);if(broken(f))f=vec4(0.);f=clamp(f,vec4(0.),vec4(60.,60.,60.,1.));vec4 c4=texture2D(tScene,u);if(broken(c4))c4=vec4(uSafe*.06,1.);vec3 c=max(c4.rgb,0.);
 if(useAO>.5){vec2 e=1./aoRes;float a=0.;for(int x=0;x<4;x++)for(int y=0;y<4;y++)a+=texture2D(tAO,u+(vec2(x,y)-1.5)*e).r;a*=.0625;c*=mix(vec3(mix(1.,a,.9)),mix(vec3(1.),pow(vec3(a),vec3(.8,1.,1.08)),.42),smoothstep(1.3,1.7,c4.a));}
 if(useAir>.5){vec2 e=.75/aoRes;c+=(texture2D(tAir,u+e).rgb+texture2D(tAir,u-e).rgb+texture2D(tAir,u+vec2(e.x,-e.y)).rgb+texture2D(tAir,u+vec2(-e.x,e.y)).rgb)*.25;}
 if(broken(vec4(c,1.)))c=uSafe*.06;float pk=max(c.r,max(c.g,c.b));c*=min(1.,7./max(pk,1e-3));gl_FragColor=vec4(c*(1.-f.a)+f.rgb,1.);}`,
  { tScene: U(sceneRT.texture), tFire: U(fireRT.textures[0]), tDist: U(fireRT.textures[1]), tAO: U(aoRT.texture), aoRes: U(new THREE.Vector2()), useAO: U(1), tAir: U(airRT.texture), useAir: U(1) });

export const grade = { speed: U(0), hurt: U(0), flash: U(0), slow: U(0), exposure: U(1.05), dark: U(0) };
const finalMat = pass(`uniform sampler2D tIn,tEye;uniform float t,speed,hurt,flash,slow,exposure,aspect,dark;
vec3 aces(vec3 v){v=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*v;vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.432951)+.238081;return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/b),0.,1.);}
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){vec2 c=vUv-.5;float r=length(c*vec2(aspect*.62,1.));vec3 col=vec3(0.);float ca=.0012+.004*hurt+.0025*slow+.0016*speed;
 float amt=(speed*.055+flash*.02)*smoothstep(.12,.75,r);float j=h(gl_FragCoord.xy+t)*.16;
 for(int i=0;i<6;i++){float k=1.-amt*(float(i)/6.+j);vec2 u=.5+c*k;col+=vec3(texture2D(tIn,u+c*ca*r).r,texture2D(tIn,u).g,texture2D(tIn,u-c*ca*r).b);}col/=6.;float raw=dot(col,vec3(.2126,.7152,.0722));
 float ey=texelFetch(tEye,ivec2(0),0).r;if(broken(ey)||ey<=0.)ey=1.;col=max(col,0.)*exposure*ey;col*=1.-smoothstep(.35,1.05,r)*.62;col=aces(col);
 float l=dot(col,vec3(.2126,.7152,.0722));col=mix(col,vec3(l)*vec3(.74,.93,1.20),dark*smoothstep(.030,.004,raw)*.74);col=mix(col,mix(vec3(l)*vec3(.9,1.,1.12),col,.45),slow*.7);
 col=mix(vec3(l),col,1.10);col=mix(col*vec3(.94,1.0,1.07),col*vec3(1.03,1.,.96),smoothstep(.05,.6,l));
 col+=vec3(.55,.03,.0)*hurt*smoothstep(.25,.85,r);
 col=mix(col*12.92,1.055*pow(max(col,vec3(0.)),vec3(1./2.4))-.055,step(.0031308,col));
 col+=(h(gl_FragCoord.xy+fract(t)*91.)-.5)*.022;gl_FragColor=vec4(col,1.);}`,
  { tIn: U(compRT.texture), tEye: U(null), t: U(0), aspect: U(1), ...grade });

// the eye: the picture gets brighter in dark places and darker in bright ones, within limits, and takes a moment to do so
export const eye = { ref: .105, lo: .8, hi: 6.5, snap: 1 }; const eyeRT = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { type: HF, depthBuffer: false })); let eyeI = 0;
const eyeMat = pass(`uniform sampler2D tIn,tOld;uniform float exposure,ref,lo,hi,up,dn,j;void main(){float s=0.,w=0.;for(int y=0;y<9;y++)for(int x=0;x<12;x++){vec2 u=(vec2(x,y)+fract(vec2(j,j*1.618)+vec2(float(y)*.37,float(x)*.61)))/vec2(12.,9.);float l=clamp(dot(texture2D(tIn,u).rgb,vec3(.2126,.7152,.0722))*exposure,.0008,1.2),k=1.-1.3*dot(u-.5,u-.5);s+=log(l)*k;w+=k;}float m=exp(s/w),t=clamp(pow(ref/m,.86),lo,hi),o=texture2D(tOld,vec2(.5)).r;if(broken(t))t=clamp(1.,lo,hi);if(broken(o)||o<=0.)o=t;if(broken(m))m=ref;gl_FragColor=vec4(mix(o,t,t>o?up:dn),m,0.,1.);}`,
  { tIn: U(compRT.texture), tOld: U(null), exposure: grade.exposure, ref: U(.09), lo: U(1), hi: U(1), up: U(1), dn: U(1), j: U(0) });
function adapt() { const u = eyeMat.uniforms, a = eye.snap ? 1 : 0; u.tOld.value = eyeRT[eyeI].texture; eyeI ^= 1; u.ref.value = eye.ref; u.lo.value = eye.lo; u.hi.value = eye.hi; u.up.value = a || 1 - Math.exp(-time.real_dt * 1.1); u.dn.value = a || 1 - Math.exp(-time.real_dt * 2.4); u.j.value = a ? .5 : frame * .618034 % 1; eye.snap = 0; draw(eyeMat, eyeRT[eyeI]); finalMat.uniforms.tEye.value = eyeRT[eyeI].texture; }
export const fireHook = { march: null }; // set by the volumetric module
export const fireU = { tDepth: U(sceneRT.depthTexture), res: U(new THREE.Vector2()), near: U(.1), far: U(1), soft: U(1) };
// Subsurface scattering: skin pixels (alpha 2..3, the fraction is surface shine) are diffused along the screen, red furthest, stopping at depth edges
export const dbg = { ao: 1, air: 1, aoRT, sceneRT };
export const sss = { p: new THREE.Vector3(), on: true, reach: 4.2, d: 1e3 /* the nearest face of all other people */ }; const sssA = mkRT(), sssB = mkRT(); const _s = new THREE.Vector3();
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
let W = 0, H = 0;
export function resize() {
  const w = innerWidth, h = innerHeight, cap = { low: .75, high: 1, ultra: 1.5 }[quality.level], pr = Math.min(devicePixelRatio || 1, cap) * quality.scale;
  W = Math.max(320, Math.round(w * pr)); H = Math.max(180, Math.round(h * pr));
  renderer.setPixelRatio(1); renderer.setSize(W, H, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  const s = quality.level === 'low' ? 0 : 4; if (sceneRT.samples !== s) { sceneRT.samples = s; sceneRT.dispose(); }
  if (sceneRT.width !== W || sceneRT.height !== H) { // the depth texture must be rebuilt with the target, or the framebuffer is incomplete and the scene goes black
    sceneRT.dispose(); sceneRT.depthTexture.dispose(); sceneRT.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType); aoMat.uniforms.tDepth.value = airMat.uniforms.tDepth.value = fireU.tDepth.value = sceneRT.depthTexture; }
  sssA.setSize(W, H); sssB.setSize(W, H);
  sceneRT.setSize(W, H); compRT.setSize(W, H); aoRT.setSize(W >> 1, H >> 1); airRT.setSize(W >> 1, H >> 1); bloom.setSize(W, H);
  const f = quality.level === 'ultra' ? .75 : .5; fireRT.setSize(W * f | 0, H * f | 0);
}
let stale = false; /** asks for new sizes before the next picture is drawn. Setting the size of a canvas empties it, so doing it after the drawing would show a black picture */
export const resizeSoon = () => { stale = true; }; addEventListener('resize', resizeSoon);
const _d = new V3();
/** functions(camera) that run before a frame is drawn: terrain pages, plants, culling */
export const before = [];
const draw = (m, rt) => { quad.material = m; renderer.setRenderTarget(rt); renderer.render(quadScene, quadCam); };
let frame = 0;
export function renderFrame() {
  if (stale) { stale = false; resize(); } frame++; renderer.info.reset();
  camera.updateMatrixWorld(); scene.updateMatrixWorld();
  const hh = _s.copy(sss.p).sub(camera.position).length(), seen = hh < sss.reach && _s.dot(camera.getWorldDirection(_d)) > 0, hd = Math.min(seen ? hh : 1e3, sss.d), near = sss.on && quality.level !== 'low' && (sss.force || hd < sss.reach); over.f = near ? clamp((sss.reach - hd) / .8, sss.force ? 1 : 0) : 0;
  for (const f of before) f(camera);
  drawFarShadow();
  renderer.setRenderTarget(sceneRT); renderer.setClearColor(FOG, 1); renderer.clear(); for (const o of over.swap) o.visible = !near; renderer.render(scene, camera); for (const o of over.swap) o.visible = true;
  renderer.shadowMap.autoUpdate = true;
  const tan = Math.tan(camera.fov * Math.PI / 360);
  for (const u of [aoMat.uniforms, airMat.uniforms, fireU]) { u.near.value = camera.near; u.far.value = camera.far; }
  if (quality.level !== 'low') { aoMat.uniforms.res.value.set(W, H); aoMat.uniforms.tanF.value = tan; aoMat.uniforms.aspect.value = camera.aspect; draw(aoMat, aoRT); }
  const air = quality.level !== 'low' && dbg.air; compMat.uniforms.useAir.value = air ? 1 : 0; if (air) { const u = airMat.uniforms; u.inv.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse); u.cam.value.copy(camera.position); camera.getWorldDirection(u.fwd.value); u.t.value = time.t; draw(airMat, airRT); }
  compMat.uniforms.useAO.value = quality.level === 'low' ? 0 : dbg.ao; compMat.uniforms.aoRes.value.set(aoRT.width, aoRT.height);
  compMat.uniforms.tScene.value = near ? sssB.texture : sceneRT.texture;
  if (near) { const u = sssMat.uniforms, r = .0062 / (2 * tan); u.tDepth.value = sceneRT.depthTexture; u.near.value = camera.near; u.far.value = camera.far; u.k.value = r; u.first.value = 1; u.tIn.value = sceneRT.texture; u.dir.value.set(1 / camera.aspect, 0); draw(sssMat, sssA); u.first.value = 0; u.tIn.value = sssA.texture; u.dir.value.set(0, 1); draw(sssMat, sssB);
    if (!(frame % 30) || !over.lit) { over.lit = true; scene.traverse(o => o.isLight && o.layers.enable(over.layer)); }
    overU.tSD.value = sceneRT.depthTexture; overU.oN.value = camera.near; overU.oF.value = camera.far; overU.oA.value = over.f; renderer.shadowMap.autoUpdate = scene.matrixWorldAutoUpdate = false; camera.layers.set(over.layer); renderer.setRenderTarget(sssB); renderer.render(scene, camera); camera.layers.set(0); renderer.shadowMap.autoUpdate = scene.matrixWorldAutoUpdate = true; }
  fireU.res.value.set(fireRT.width, fireRT.height);
  renderer.setRenderTarget(fireRT); renderer.setClearColor(0, 0); renderer.clear(); fireHook.march?.(camera, sceneRT.depthTexture); renderer.render(fireScene, camera);
  draw(compMat, compRT); adapt(); bloom.render(renderer, null, compRT, 0, false);
  finalMat.uniforms.t.value = time.real % 100; finalMat.uniforms.aspect.value = camera.aspect; draw(finalMat, null);
}
// frame-time governor: trades resolution for smoothness
let acc = 0, n = 0, calm = 0, hold = 6; // hold: seconds of calm before it dares to sharpen the picture again, longer each time that was too much
export function governor(rawDt) {
  if (!quality.auto || rawDt > .4) return; acc += rawDt; n++; if (acc < 1.2) return;
  const ms = acc / n * 1000, s = quality.scale; calm = ms < 17.6 ? calm + acc : 0; acc = n = 0;
  if (ms > 21) { if (s > .5) quality.scale = Math.max(.5, Math.min(s - .07, s * Math.sqrt(17 / ms))); else if (ms > 24) fireHook.slow?.(); hold = Math.min(90, hold * 1.6); }
  else if (s < 1 && calm > (ms < 13 ? 4 : hold)) { quality.scale = Math.min(1, s + .1); calm = 0; }
  if (s !== quality.scale) stale = true;
}

// ---------- sun or moon ----------
export const sun = new THREE.DirectionalLight(new THREE.Color(1, .70, .43), 5.4), hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, .3); scene.add(hemi);
sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -.0004; sun.shadow.normalBias = .05; sun.shadow.radius = 2.2; sun.shadow.camera.layers.enable(3);
Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 300 }); scene.add(sun, sun.target);
// the wide shadow light is not part of the scene: its map is drawn by hand and read by sunVis()
export const sunFar = new THREE.DirectionalLight(); sunFar.castShadow = true; sunFar.shadow.mapSize.set(2048, 2048); sunFar.shadow.camera.layers.enable(4); Object.assign(sunFar.shadow.camera, { left: -280, right: 280, top: 280, bottom: -280, near: 1, far: 1100 }); sunFar.shadow.autoUpdate = false;
export const farShadow = { p: new V3(1e9, 0, 0), dirty: 0, age: 0, draws: 0 };
/** the two directions across the light */
export const sunX = new V3(), sunY = new V3(); const _q = new V3(), lastP = new V3();
export function sunMoved() { sunX.set(0, 1, 0).cross(SUN).normalize(); sunY.crossVectors(SUN, sunX); followSun(lastP); } sunX.set(0, 1, 0).cross(SUN).normalize(); sunY.crossVectors(SUN, sunX);
/** keeps the near shadow map on the player, in whole texels so edges stand still */
export function followSun(p) { if (p !== lastP) lastP.copy(p); const s = 68 / sun.shadow.mapSize.x * 4, a = Math.round(p.dot(sunX) / s) * s, b = Math.round(p.dot(sunY) / s) * s; _q.copy(p).addScaledVector(sunX, a - p.dot(sunX)).addScaledVector(sunY, b - p.dot(sunY)); sun.target.position.copy(_q); sun.position.copy(_q).addScaledVector(SUN, 170); }
const tiny = new THREE.WebGLRenderTarget(1, 1), hand = new THREE.Scene(); hand.onAfterRender = () => renderer.shadowMap.render([sunFar], scene, camera); // shadows can only be drawn while the renderer is busy with a scene
/** functions(middle) that run just before the wide shadow map is redrawn */
export const farHook = [];
/** redraws the wide shadow map when the view has moved on, or when something that throws a long shadow has changed */
export function drawFarShadow(force) {
  const f = farShadow, c = camera.position; f.age++; if (!(force || hypot(c.x - f.p.x, c.z - f.p.z) > 48 || f.dirty && f.age > 20)) return; f.p.copy(c); f.dirty = 0; f.age = 0; f.draws++;
  camera.getWorldDirection(_q); _q.y = 0; const g = new V3(Math.round((c.x + _q.x * 110) / 16) * 16, c.y, Math.round((c.z + _q.z * 110) / 16) * 16); sunFar.target.position.copy(g); sunFar.position.copy(g).addScaledVector(SUN, 560); sunFar.updateMatrixWorld(); sunFar.target.updateMatrixWorld(); sunFar.shadow.needsUpdate = true; for (const h of farHook) h(g);
  const au = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = true; renderer.setRenderTarget(tiny); renderer.render(hand, quadCam); renderer.shadowMap.autoUpdate = au; shared.tFar.value = sunFar.shadow.map.depthTexture; shared.farM.value.copy(sunFar.shadow.matrix);
}

// ---------- burnable materials: noise-driven charring with glowing edges ----------
export function burnable(mat, scale = 1) {
  const b = mat.userData.burn = { uBurn: U(0), uHeat: U(0), uGone: U(0), tNz: noiseTex, uT: U(0) };
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, b);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vBu;varying vec3 vBp;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvBu=uv*${scale.toFixed(2)};vBp=position;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vBu;varying vec3 vBp;uniform float uBurn,uHeat,uGone,uT;uniform sampler2D tNz;')
      .replace('#include <color_fragment>', `#include <color_fragment>
       vec3 bn=texture2D(tNz,vBu).rgb;float bN=bn.r*.3+bn.g*.45+bn.b*.25;float bV=clamp((bN-.25)*2.,0.,1.);
       if(uGone>0.&&bV<uGone*1.05)discard;
       float chr=smoothstep(bV-.04,bV+.10,uBurn*1.15)*smoothstep(0.,.03,uBurn);diffuseColor.rgb*=mix(1.,.05+.05*bn.b,chr);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.95,chr);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
       float fl=.65+.35*sin(uT*7.+bn.g*30.)*sin(uT*3.1+bn.r*20.);
       float ed=smoothstep(.055,.0,abs(bV-uBurn*1.15))*step(.01,uBurn);float vein=chr*smoothstep(.05,.0,abs(bn.b-.5))*smoothstep(.45,.75,bn.g);
       float rim2=uGone>0.?smoothstep(.10,.0,bV-uGone*1.05):0.;
       totalEmissiveRadiance+=(ed*.9+vein*.75*fl)*uHeat*vec3(1.9,.36,.035)+rim2*vec3(9.,2.2,.3);`);
  };
  mat.customProgramCacheKey = () => 'burn' + scale; return mat;
}
